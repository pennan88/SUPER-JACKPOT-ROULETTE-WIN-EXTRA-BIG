// 🍾 VIP BOTTLE SERVICE, in the casino for real. A leather menu stands on your table (and on the bar,
// and in the VIP booth): click it, or 🍾 Drinks, and it opens in your hands, cover and all. Bar
// drinks go on your tab and the waiter actually brings them (a first); bottles are paid up front.
// Order a big enough bottle and you're shown to the VIP booth in the corner by the bar and sat down
// on the velvet: the bottle girls come out from behind the bar with sparklers blazing and dance on
// the little floor in front of you to the band's club mix, the disco ball turns, and sometimes Dave
// turns up. Nothing here covers the casino: it all happens in it.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildAvatar, disposeAvatar } from './avatar.js';
import { knockOver, setLounging, AV_EYE, AV_K } from './you3d.js';
import { flyToYou } from './waiter3d.js';
import { frameHooks, here, sittingIn, wingById, FLOOR } from './world.js';
import { VIP, vipPoint, HALL } from './floorplan.js';
import { TABLE_Y } from './layout.js';

// crew: how many bottle girls carry it in (none: the waiter brings it, like a drink)
export const MENU = [
  {
    title: '🍸 At the bar',
    items: [
      { id: 'lager', emoji: '🍺', name: 'Warm-ish Lager', desc: 'Poured at 4 pm. Served whenever.', price: 8, abv: 1 },
      { id: 'red', emoji: '🍷', name: 'House Red', desc: 'Vintage: last Tuesday.', price: 14, abv: 1 },
      { id: 'martini', emoji: '🍸', name: 'Dirty Martini', desc: 'Shaken, stirred, then dropped.', price: 18, abv: 1.5 },
      { id: 'tiki', emoji: '🍹', name: 'Tiki Punch', desc: 'The umbrella is the best part. Keep it.', price: 22, abv: 1.5 },
      { id: 'blue', emoji: '🧪', name: 'Mystery Blue Thing', desc: 'Not even the bartender knows.', price: 49, abv: 3 },
      { id: 'whiskey', emoji: '🥃', name: '25-Year Whiskey', desc: 'Aged 25 years. The ice, 25 minutes.', price: 120, abv: 2 },
    ],
  },
  {
    title: '🍾 Bottle service',
    items: [
      { id: 'pete', emoji: '🍾', name: "Bubbly Pete's Sparkling", desc: 'Champagne-shaped. Legally distinct.', price: 180, abv: 2 },
      { id: 'moet', emoji: '🍾', name: 'Moët & Chandelier', desc: 'Two bottle girls, two sparklers, the VIP booth.', price: 2500, abv: 3, crew: 2 },
      { id: 'dom', emoji: '🍾', name: 'Dom Pérignope', desc: 'Four bottle girls. The whole club turns around.', price: 10000, abv: 3, crew: 4 },
      { id: 'spudz', emoji: '🍾', name: 'Ace of Spudz GOLD 15L', desc: 'The entire crew, dressed how you like. Confetti.', price: 50000, abv: 4, crew: 6, gold: true },
    ],
  },
];
const ITEMS = MENU.flatMap((s) => s.items);
const BOTTLES = new Set(MENU[1].items.map((i) => i.id));

// What the crew wears for the gold bottle. The cheaper bottles always get the sequins.
export const OUTFITS = [
  { id: 'sequin', emoji: '🪩', name: 'Sequin Classic', desc: 'Sparkly mini dresses', price: 0 },
  { id: 'party', emoji: '👗', name: 'Satin Party Dress', desc: 'Silk, floor length, made to twirl', price: 5000 },
  { id: 'bikini', emoji: '👙', name: 'Beach Club Bikini', desc: 'Pool party at the casino', price: 10000 },
];

// 🎵 what they dance to: the house band (music.js), no outside DJ. Both tempos are exact, so the
// dancers are always on the beat.
const SONGS = [
  { id: 'slots', name: '🐉 Dragon Disco', desc: 'The club mix. Four on the floor, 126 BPM', bpm: 126 },
  { id: 'lobby', name: '🎺 The lobby big band', desc: 'Swing, 132 BPM. Classy. Allegedly', bpm: 132 },
];
const PARTY_S = { 2: 48, 4: 62, 6: 80 }; // how long the crew dance (seconds), by crew size

// the crew: dress colour, skin, hair
const CREW = [
  { dress: '#ff2d9a', skin: '#f1c27d', hair: 'long', hairColor: '#1c120c' },
  { dress: '#e0b45c', skin: '#ffdbac', hair: 'ponytail', hairColor: '#e8c46a' },
  { dress: '#2de0ff', skin: '#8d5524', hair: 'bun', hairColor: '#1c120c' },
  { dress: '#b066ff', skin: '#c68642', hair: 'long', hairColor: '#0c0c0c' },
  { dress: '#ff5a3d', skin: '#e0ac69', hair: 'ponytail', hairColor: '#b5651d' },
  { dress: '#5ee08f', skin: '#f1c27d', hair: 'afro', hairColor: '#3b2314' },
];
// where they dance, out on the floor in front of the sofa: [across (- your left, + your right), out
// from the spot you're shown to], hall units, by crew size. Far enough out that from the sofa you
// see the whole of them, heels to sparklers; a shoulder's width apart; the back row in the gaps
const SPOTS = {
  2: [[-2.6, 10.5], [2.6, 10.5]],
  4: [[-7.2, 10.5], [-2.4, 10], [2.4, 10], [7.2, 10.5]],
  6: [[-7.2, 10.5], [-2.4, 10], [2.4, 10], [7.2, 10.5], [-4.8, 14.5], [4.8, 14.5]],
};
const FACE = VIP.face; // the way the sofa faces: the dance floor, the bar and the corner beyond
const SEAT_EYE = FLOOR + 4 + AV_EYE * AV_K; // your eyes, sat on the velvet (your hips on the seat)
const SIT_PITCH = -0.18; // and where they go: the dancers, all of them
const HALL_END = 90; // the far end of the hall from the booth (east): you're never swung round past it
const S_G = 3.6; // a bottle girl (heels included)
const S_D = 4.0; // Dave
const WALK = 13; // how fast they walk (hall units a second)
// behind the bar, where they come out from, and the gap at its east end
const BACKSTAGE = new THREE.Vector3(-80, 0, 53.5);
const BAR_END = new THREE.Vector3(-56, 0, 53.5);
const BAR_OUT = new THREE.Vector3(-56, 0, 49.5);
const DAVE_IN = new THREE.Vector3(-96.5, 0, 0); // Dave: from the bull ring, of course
const DAVE_LINES = [
  'I love you guys!!', '*hic*', 'Is this the Macarena?', 'Watch this move!', "My wife thinks I'm at a conference",
  'Who ordered this?? ME! 🍾', 'One more song!!', "Guys. GUYS. I'm the high roller now", 'Where are my shoes',
];

const money = (n) => '$' + n.toLocaleString('en-US');
const pick = (arr) => arr[(Math.random() * arr.length) | 0];
const rad = THREE.MathUtils.degToRad;
const ease = (t) => t * t * (3 - 2 * t);
const toward = (v, want, step) => (v < want ? Math.min(want, v + step) : Math.max(want, v - step));
const idle = window.requestIdleCallback ? (fn) => requestIdleCallback(fn, { timeout: 3000 }) : (fn) => setTimeout(fn, 300);
const at3 = ([x, z], y = 0) => new THREE.Vector3(x, y, z);
// 🛋️ the booth, in the hall's units: P the spot you're shown to, F the way the sofa faces, SEAT
// where your eyes end up once you're sat back on it, MID the middle of the dance floor
const P = new THREE.Vector3(VIP.x, 0, VIP.z);
const F = new THREE.Vector3(Math.sin(rad(FACE)), 0, Math.cos(rad(FACE)));
const RIGHT = new THREE.Vector3(-F.z, 0, F.x);
/** A spot on the floor in front of the sofa: `across` to your right, `out` ahead of P. */
const inFront = (across, out) => P.clone().addScaledVector(F, out).addScaledVector(RIGHT, across);
const SEAT = inFront(0, -VIP.seat);
const MID = inFront(0, VIP.ahead);
const APPROACH = at3(vipPoint(...VIP.approach)); // (the last few steps in start here)

// ---------- 🖋️ the paper: two parchment pages, a leather cover, the little cards on the tables ----------
const PW = 768;
const PH = 1024;
const PAGE_W = 2.1;
const PAGE_H = 2.8;
const INK = '#2b1a0c';
const WINE = '#8a1426';
const SERIF = 'Georgia, "Times New Roman", serif';

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
}
function texOf(c) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
let paper = null; // the parchment itself, speckles and all: drawn once, copied under every page
function parchment(g) {
  if (!paper) {
    const [c, p] = makeCanvas(PW, PH);
    const gr = p.createRadialGradient(PW / 2, PH / 2, 120, PW / 2, PH / 2, PH * 0.75);
    gr.addColorStop(0, '#f8efd6');
    gr.addColorStop(1, '#e0c995');
    p.fillStyle = gr;
    p.fillRect(0, 0, PW, PH);
    for (let i = 0; i < 1400; i++) {
      p.fillStyle = `rgba(110,70,20,${(Math.random() * 0.07).toFixed(3)})`;
      p.fillRect(Math.random() * PW, Math.random() * PH, 1 + Math.random() * 2, 1 + Math.random() * 2);
    }
    p.strokeStyle = 'rgba(138,20,38,0.55)';
    p.lineWidth = 3;
    p.strokeRect(26, 26, PW - 52, PH - 52);
    p.lineWidth = 1.5;
    p.strokeRect(36, 36, PW - 72, PH - 72);
    paper = c;
  }
  g.drawImage(paper, 0, 0);
}
function text(g, s, x, y, font, color = INK, align = 'left') {
  g.font = font;
  g.fillStyle = color;
  g.textAlign = align;
  g.textBaseline = 'alphabetic';
  g.fillText(s, x, y);
  return g.measureText(s).width;
}
function header(g, s, y) {
  const w = text(g, s, PW / 2, y, `700 32px ${SERIF}`, WINE, 'center');
  g.strokeStyle = 'rgba(138,20,38,0.45)';
  g.lineWidth = 2;
  for (const s2 of [-1, 1]) {
    g.beginPath();
    g.moveTo(PW / 2 + s2 * (w / 2 + 18), y - 10);
    g.lineTo(PW / 2 + s2 * (w / 2 + 120), y - 10);
    g.stroke();
  }
}
function leather(g, w, h) {
  const gr = g.createLinearGradient(0, 0, w, h);
  gr.addColorStop(0, '#5a0f1c');
  gr.addColorStop(1, '#2a050c');
  g.fillStyle = gr;
  g.fillRect(0, 0, w, h);
  for (let i = 0; i < 900; i++) {
    g.fillStyle = `rgba(0,0,0,${(Math.random() * 0.18).toFixed(3)})`;
    g.fillRect(Math.random() * w, Math.random() * h, 2, 2);
  }
  g.strokeStyle = '#d9ab52';
  g.lineWidth = Math.max(3, w / 90);
  g.strokeRect(w * 0.05, h * 0.04, w * 0.9, h * 0.92);
}
/** The front cover: Club Jackpot, gold on oxblood. */
function crestCanvas() {
  const [c, g] = makeCanvas(PW, PH);
  leather(g, PW, PH);
  text(g, '♠ ♥ ♣ ♦', PW / 2, 300, `40px ${SERIF}`, '#e8c35a', 'center');
  text(g, 'Club', PW / 2, 430, `italic 700 96px ${SERIF}`, '#e8c35a', 'center');
  text(g, 'Jackpot', PW / 2, 540, `italic 700 96px ${SERIF}`, '#e8c35a', 'center');
  g.fillStyle = '#d9ab52';
  g.fillRect(PW / 2 - 150, 585, 300, 3);
  text(g, 'Drinks & Bottle Service', PW / 2, 650, `700 34px ${SERIF}`, '#f3dca0', 'center');
  text(g, 'est. last Tuesday', PW / 2, 700, `italic 26px ${SERIF}`, '#c9a35a', 'center');
  text(g, 'click to open', PW / 2, 900, `italic 26px ${SERIF}`, 'rgba(243,220,160,0.7)', 'center');
  return c;
}
/** The little card standing on the tables. */
function tentCanvas() {
  const [c, g] = makeCanvas(256, 340);
  leather(g, 256, 340);
  text(g, '🍾', 128, 130, '84px serif', '#fff', 'center');
  text(g, 'DRINKS', 128, 205, `700 44px ${SERIF}`, '#e8c35a', 'center');
  text(g, '& bottle service', 128, 245, `italic 22px ${SERIF}`, '#f3dca0', 'center');
  text(g, 'click me', 128, 300, `italic 20px ${SERIF}`, 'rgba(243,220,160,0.6)', 'center');
  return c;
}
/** The booth's neon. */
function signCanvas() {
  const [c, g] = makeCanvas(512, 176);
  g.fillStyle = '#0b0408';
  g.fillRect(0, 0, 512, 176);
  g.shadowColor = '#ff3da0';
  g.shadowBlur = 24;
  text(g, 'VIP', 256, 112, `900 108px ${SERIF}`, '#ffd0ea', 'center');
  g.shadowBlur = 12;
  g.shadowColor = '#ffd23f';
  text(g, '🍾 BOTTLE SERVICE 🍾', 256, 158, '700 28px Inter, system-ui, sans-serif', '#ffe08a', 'center');
  return c;
}
/** A card standing on a table: two leaning panels, the same picture on both. */
function tentGeometry(w, h) {
  const t = 0.24;
  const front = new THREE.PlaneGeometry(w, h).rotateX(-t).translate(0, (h / 2) * Math.cos(t), (h / 2) * Math.sin(t));
  const back = front.clone().rotateY(Math.PI);
  return mergeGeometries([front, back]);
}

/**
 * @param wheel     the hall (scene, camera, renderer, fp: you)
 * @param route(p, q)  a way across the floor (main.js floorRoute)
 * @param waiter    waiter3d.js: he brings what you order (order(), prop())
 * @param button    the 🍾 Drinks button in the top bar: opens the menu in your hands
 * @param sound     the shared sound object (blip, clink, cash, boom, muted)
 * @param music     the band (music.js: setSong, start, playing, ctx, nextBar)
 * @param musicOn   () => bool, whether the player wants music at all
 * @param booze     the bar (add, level, blackedOut)
 * @param getBalance / spend  wallet
 * @param onBroke   () => void, nudge the player towards the fake cashier
 * @param tab       the bar tab: bar drinks go on it (bottles never do)
 * @param onDave    () => void, Dave crashed the party (he'll remember you)
 * @param onBuy(price, bottle)  you ordered something (XP)
 * @param discount(bottle)      0..1 off (the VIP booth perk on bottles, happy hour on everything)
 * @param onGames   () => void, 🍺 Bar games: off to the back room
 */
export function createVip({ wheel, route, waiter, button, sound, music, musicOn, toast, booze, getBalance, spend, onBroke, tab, onDave, onBuy, discount, onGames }) {
  const scene = wheel.scene;
  const fp = wheel.fp;
  const priceOf = (it) => Math.round(it.price * (1 - (discount?.(BOTTLES.has(it.id)) || 0)));
  const priced = (it) => ({ ...it, price: priceOf(it) });

  // ================= the menu: on the tables, and in your hands =================
  const leatherMat = new THREE.MeshStandardMaterial({ color: 0x3e0a14, roughness: 0.55 });
  const tentTex = texOf(tentCanvas());
  const tentMat = new THREE.MeshStandardMaterial({ map: tentTex, roughness: 0.55 });
  const tents = [];
  function tent(x, y, z, yaw, k = 1) {
    const m = new THREE.Mesh(tentGeometry(1.5 * k, 2 * k), tentMat);
    m.position.set(x, y, z);
    m.rotation.y = yaw;
    scene.add(m);
    tents.push(m);
    return m;
  }
  // on your roulette table, on the bare felt right of the layout, turned to face your spot
  tent(10.1, TABLE_Y, 12.4, Math.atan2(0 - 10.1, 17.2 - 12.4));
  // on the bar counter, facing the floor
  tent(-71, FLOOR + 10.62, 48, Math.PI, 1.5);

  // the open menu: a back cover, the right page, and a cover on a hinge whose inside is the left page
  const book = new THREE.Group();
  book.visible = false;
  scene.add(book);
  const base = new THREE.Mesh(new THREE.BoxGeometry(PAGE_W * 2 + 0.3, PAGE_H + 0.2, 0.05), leatherMat);
  base.position.z = -0.05;
  book.add(base);
  const [rc, rg] = makeCanvas(PW, PH);
  const [lc, lg] = makeCanvas(PW, PH);
  const rightTex = texOf(rc);
  const leftTex = texOf(lc);
  const pageGeo = new THREE.PlaneGeometry(PAGE_W, PAGE_H);
  const right = new THREE.Mesh(pageGeo, new THREE.MeshBasicMaterial({ map: rightTex, toneMapped: false }));
  right.position.set(PAGE_W / 2 + 0.02, 0, 0);
  book.add(right);
  const hinge = new THREE.Group();
  hinge.position.z = 0.03;
  book.add(hinge);
  const coverBox = new THREE.Mesh(new THREE.BoxGeometry(PAGE_W + 0.12, PAGE_H + 0.14, 0.04), leatherMat);
  coverBox.position.set(PAGE_W / 2 + 0.06, 0, 0.022);
  hinge.add(coverBox);
  const crestTex = texOf(crestCanvas());
  const front = new THREE.Mesh(new THREE.PlaneGeometry(PAGE_W + 0.1, PAGE_H + 0.12), new THREE.MeshStandardMaterial({ map: crestTex, roughness: 0.5 }));
  front.position.set(PAGE_W / 2 + 0.06, 0, 0.044);
  hinge.add(front);
  const left = new THREE.Mesh(pageGeo, new THREE.MeshBasicMaterial({ map: leftTex, toneMapped: false }));
  left.rotation.y = Math.PI; // (it faces the right page while the menu's shut, and you once it's open)
  left.position.set(PAGE_W / 2 + 0.02, 0, -0.003);
  hinge.add(left);
  // what you're pointing at lights up
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: 0xffc84a, transparent: true, opacity: 0.22, depthWrite: false, toneMapped: false }));
  glow.visible = false;
  glow.raycast = () => {}; // (the crosshair goes through it, to the page)
  right.add(glow);

  const M = { open: false, show: 0, cover: 0, page: 'menu', at: new THREE.Vector3(), eye: new THREE.Vector3(), away: 0, look: 0, pitch: 0, aimed: false, hover: null };
  const boxes = { left: [], right: [] }; // what's where on each page (canvas px): { x, y, w, h, act, id, label }
  let order = null; // the bottle waiting for its song
  let song = 'slots';
  let outfit = 'sequin';
  const extra = () => (order?.gold ? OUTFITS.find((o) => o.id === outfit).price : 0);

  function priceLabel(g, it, xr, y, dim) {
    const p = priceOf(it);
    let w = text(g, money(p), xr, y, `700 30px ${SERIF}`, dim ? '#6b5a48' : WINE, 'right');
    if (p < it.price) {
      // the VIP booth's price, with the old one crossed out
      const ow = text(g, money(it.price), xr - w - 14, y, `24px ${SERIF}`, '#7a6a58', 'right');
      g.fillStyle = '#7a6a58';
      g.fillRect(xr - w - 14 - ow, y - 9, ow, 2);
      w += ow + 14;
    }
    return w;
  }
  function itemRow(g, list, it, y, h) {
    const bal = getBalance();
    const p = priceOf(it);
    const dim = (it.crew || BOTTLES.has(it.id) || !tab) && p > bal;
    g.globalAlpha = dim ? 0.45 : 1;
    text(g, it.emoji, 62, y + 46, '44px serif', '#000');
    const nw = text(g, it.name, 124, y + 40, `700 29px ${SERIF}`);
    const pw = priceLabel(g, it, 708, y + 40, dim);
    // the dotted leader from the name to the price
    g.fillStyle = 'rgba(43,26,12,0.5)';
    for (let x = 124 + nw + 10; x < 708 - pw - 10; x += 9) g.fillRect(x, y + 36, 3, 3);
    text(g, it.desc, 124, y + 74, `italic 22px ${SERIF}`, '#4a3622');
    if (it.crew) text(g, `💃 ×${it.crew} bottle girls · 🎵 the band · 🛋️ the VIP booth`, 124, y + 108, `700 20px ${SERIF}`, '#9a6a1c');
    g.globalAlpha = 1;
    const label = `${it.emoji} <b>${it.name}</b> · ${money(p)}${BOTTLES.has(it.id) ? ' · paid up front' : tab ? ' · on your tab 🧾' : ''}${dim ? ' · <s>you can\'t afford it</s>' : ''}`;
    list.push({ x: 44, y, w: 680, h, act: 'item', id: it.id, label });
  }
  function button3d(g, list, x, y, w, h, s, act, id, label, { fill = '#5a0f1c', ink = '#f3dca0', size = 28 } = {}) {
    g.fillStyle = fill;
    g.beginPath();
    if (g.roundRect) g.roundRect(x, y, w, h, 14);
    else g.rect(x, y, w, h);
    g.fill();
    g.strokeStyle = '#d9ab52';
    g.lineWidth = 2;
    g.stroke();
    text(g, s, x + w / 2, y + h / 2 + size * 0.36, `700 ${size}px ${SERIF}`, ink, 'center');
    list.push({ x, y, w, h, act, id, label });
  }

  /** The left page: what's at the bar (on your tab). */
  function drawLeft() {
    const g = lg;
    const list = (boxes.left = []);
    parchment(g);
    text(g, 'Carte des Boissons', PW / 2, 108, `italic 700 52px ${SERIF}`, WINE, 'center');
    text(g, tab ? 'Bar drinks go on your tab 🧾. The waiter brings them.' : 'The waiter brings them. Eventually.', PW / 2, 156, `italic 22px ${SERIF}`, INK, 'center');
    text(g, "Bottles are paid up front. We've met people like you.", PW / 2, 186, `italic 22px ${SERIF}`, INK, 'center');
    header(g, '🍸 At the bar', 246);
    MENU[0].items.forEach((it, i) => itemRow(g, list, it, 268 + i * 98, 94));
    if (onGames) button3d(g, list, 84, 878, 600, 74, '🍺 Bar games · beer pong vs Dave', 'games', '', '🍺 <b>Bar games</b> · beer pong vs Dave in the back room');
    leftTex.needsUpdate = true;
  }
  /** The right page: bottle service, or the DJ's slip for the bottle you picked. */
  function drawRight() {
    const g = rg;
    const list = (boxes.right = []);
    parchment(g);
    if (M.page === 'slip' && order) {
      const gold = order.gold;
      text(g, 'DJ Request', PW / 2, 100, `italic 700 50px ${SERIF}`, WINE, 'center');
      text(g, `${order.emoji} ${order.name} · ${money(order.price)}`, PW / 2, 150, `700 28px ${SERIF}`, INK, 'center');
      let y = 192;
      if (gold) {
        header(g, 'Dress the crew', y + 26);
        y += 46;
        for (const o of OUTFITS) {
          const on = o.id === outfit;
          if (on) {
            g.fillStyle = 'rgba(217,171,82,0.28)';
            g.fillRect(48, y, 672, 70);
          }
          text(g, `${on ? '✓ ' : ''}${o.emoji} ${o.name}`, 70, y + 32, `700 27px ${SERIF}`);
          text(g, o.desc, 70, y + 60, `italic 20px ${SERIF}`, '#4a3622');
          text(g, o.price ? '+' + money(o.price) : 'included', 700, y + 40, `700 26px ${SERIF}`, WINE, 'right');
          list.push({ x: 44, y, w: 680, h: 70, act: 'outfit', id: o.id, label: `${o.emoji} <b>${o.name}</b> · ${o.price ? '+' + money(o.price) : 'included'}` });
          y += 76;
        }
        y += 10;
      }
      header(g, 'Which song do they dance to?', y + 26);
      y += 46;
      for (const s of SONGS) {
        const on = s.id === song;
        if (on) {
          g.fillStyle = 'rgba(217,171,82,0.28)';
          g.fillRect(48, y, 672, 78);
        }
        text(g, `${on ? '✓ ' : ''}${s.name}`, 70, y + 36, `700 28px ${SERIF}`);
        text(g, s.desc, 70, y + 66, `italic 21px ${SERIF}`, '#4a3622');
        list.push({ x: 44, y, w: 680, h: 78, act: 'song', id: s.id, label: `🎵 <b>${s.name}</b> · ${s.desc}` });
        y += 86;
      }
      if (!musicOn()) text(g, '(your music is off: they dance to the band in their heads)', PW / 2, y + 22, `italic 19px ${SERIF}`, '#6b5a48', 'center');
      const total = order.price + extra();
      button3d(g, list, 84, PH - 236, 600, 96, `🍾 Pop it! ${money(total)}`, 'pop', '', `🍾 <b>Pop it!</b> · ${money(total)}, paid now · off to the VIP booth`, { fill: '#c99a3a', ink: '#2a1606', size: 38 });
      button3d(g, list, 164, PH - 120, 440, 60, '← back to the menu', 'back', '', '← back to the menu', { size: 24 });
    } else {
      header(g, '🍾 Bottle service', 104);
      MENU[1].items.forEach((it, i) => itemRow(g, list, it, 128 + i * 162, 150));
      text(g, 'Bottles are paid up front, and never go on the tab.', PW / 2, 812, `italic 21px ${SERIF}`, INK, 'center');
      text(g, "$2,500 and up: bottle girls, sparklers, the band's best and the VIP booth.", PW / 2, 842, `italic 21px ${SERIF}`, INK, 'center');
      text(g, 'Play money only. Drink water in real life. 💧', PW / 2, 872, `italic 21px ${SERIF}`, '#6b5a48', 'center');
    }
    button3d(g, list, PW - 196, 40, 150, 50, '✕ close', 'close', '', '✕ <b>Close the menu</b> (or Esc)', { size: 22 });
    shownRight = M.page;
    rightTex.needsUpdate = true;
  }
  // what the pages say depends on your balance, the discounts and the tab: redrawn (and sent to the
  // GPU again) only when one of those changed, so picking the menu up is just picking it up
  let drawn = '';
  let shownRight = ''; // (the bottles, or a DJ slip you walked off from)
  const pageKey = () => ITEMS.map((it) => priceOf(it) + (priceOf(it) > getBalance() ? '!' : '')).join() + (tab ? 't' : '') + (musicOn() ? 'm' : '');
  function drawPages() {
    const key = pageKey();
    if (key === drawn && shownRight === 'menu' && M.page === 'menu') return;
    drawn = key;
    drawLeft();
    drawRight();
  }
  // (the pages are drawn and sent to the GPU while nothing's going on, one at a time, not the first
  // time you open it)
  idle(() => {
    drawPages();
    const jobs = [leftTex, rightTex, crestTex, tentTex, signTex];
    const next = () => {
      wheel.renderer.initTexture?.(jobs.shift());
      if (jobs.length) return idle(next);
      // and its shaders, before it's ever in your hands (it's hidden, but compile() goes through it)
      const r = wheel.renderer;
      if (r.compileAsync) idle(() => r.compileAsync(book, wheel.camera, scene).catch(() => {}));
    };
    idle(next);
  });

  function setHover(box, page) {
    M.hover = box;
    glow.visible = !!box;
    if (!box) return;
    if (glow.parent !== page) page.add(glow);
    glow.scale.set((box.w / PW) * PAGE_W, (box.h / PH) * PAGE_H, 1);
    glow.position.set(((box.x + box.w / 2) / PW - 0.5) * PAGE_W, (0.5 - (box.y + box.h / 2) / PH) * PAGE_H, 0.004);
  }

  /** The menu, up in your hands (in front of wherever you're looking from: your spot, a stool, a sofa). */
  function openMenu() {
    if (M.open) return;
    const cam = wheel.camera;
    cam.updateMatrixWorld();
    M.eye.setFromMatrixPosition(cam.matrixWorld);
    const dir = cam.getWorldDirection(new THREE.Vector3());
    dir.y = 0;
    if (dir.lengthSq() < 1e-4) dir.set(-Math.sin(fp.yaw), 0, -Math.cos(fp.yaw));
    dir.normalize();
    const AHEAD = 4.3;
    const DROP = 1.35;
    M.at.copy(M.eye).addScaledVector(dir, AHEAD);
    M.at.y -= DROP;
    book.position.copy(M.at);
    book.rotation.set(0, Math.atan2(-dir.x, -dir.z), 0, 'YXZ'); // (its pages towards your eyes)
    book.rotation.x = -0.42; // (tipped back, like you're holding it)
    M.pitch = -Math.atan2(DROP, AHEAD);
    M.look = 0.45;
    M.open = true;
    M.away = 0;
    M.page = 'menu';
    order = null;
    drawPages();
    sound.clink();
    sound.blip(180, 0.18, 'triangle', 0.06, 0.3);
    sound.blip(330, 0.12, 'sine', 0.05, 0.42);
  }
  function closeMenu() {
    if (!M.open) return;
    M.open = false;
    setHover(null);
    sound.blip(260, 0.08, 'triangle', 0.08);
  }
  button.addEventListener('click', () => (M.open ? closeMenu() : openMenu()));
  // Esc: off the DJ slip, then the menu goes down. true if it was ours (main.js: then it doesn't get
  // you up off your stool too). The Esc that lets go of the mouse can come twice: once is enough
  let escAt = -1e9;
  function escape() {
    if (!M.open) return false;
    const now = performance.now();
    if (now - escAt < 250) return true;
    escAt = now;
    if (M.page === 'slip') {
      M.page = 'menu';
      order = null;
      drawRight();
    } else closeMenu();
    return true;
  }
  addEventListener('keydown', (e) => e.code === 'Escape' && escape());

  function canAfford(it, plus = 0) {
    if (booze.blackedOut()) {
      toast("You're out cold. The bar is closed to you. 💤");
      return false;
    }
    if (it.price + plus > getBalance()) {
      toast(pick([
        `Declined. That's ${money(it.price + plus)} and you have ${money(getBalance())}.`,
        'The bouncer looked at your balance and laughed. 🕴️',
        'Card declined. Your fake card needs more fake money.',
      ]));
      onBroke?.();
      return false;
    }
    return true;
  }

  /** You picked something off the menu. */
  function choose(id) {
    const it = priced(ITEMS.find((x) => x.id === id));
    if (booze.blackedOut()) return toast("You're out cold. The bar is closed to you. 💤");
    if (!BOTTLES.has(it.id)) {
      // 🍸 at the bar: on the tab, and the waiter brings it
      if (tab) {
        if (!tab.canOrder()) return;
        tab.add(it);
      } else {
        if (!canAfford(it)) return;
        spend(it.price);
      }
      onBuy?.(it.price, false);
      closeMenu();
      return deliver(it, { onTab: !!tab });
    }
    if (!canAfford(it)) return;
    if (!it.crew) {
      // 🍾 Bubbly Pete's: a bottle, so it's paid up front like every bottle (never the tab)
      spend(it.price);
      onBuy?.(it.price, true);
      sound.cash();
      closeMenu();
      return deliver(it, { bottle: true });
    }
    if (party) return toast('🎉 The party is still going! One crew at a time.');
    order = it;
    song = musicOn() ? 'slots' : 'lobby';
    outfit = 'sequin';
    M.page = 'slip';
    drawRight();
    warmCrew(); // (normally long since done)
    sound.blip(900, 0.05, 'triangle', 0.08);
  }

  /** It's on its way to you: the waiter brings it, or (no waiter for you right now) a runner does. */
  function deliver(it, opts) {
    const drink = { emoji: it.emoji, name: it.name, abv: it.abv };
    const land = () => booze.add(drink);
    sound.clink();
    const tabNote = opts.onTab ? ' (on your tab 🧾)' : '';
    if (waiter?.order?.(drink, land, opts)) return toast(`${it.emoji} ${it.name}: ordered${tabNote}. The waiter's on his way. Actually on his way.`);
    toast(`${it.emoji} ${it.name}${tabNote}: somebody from the bar runs it over.`);
    const obj = waiter?.prop?.(opts.bottle ? 'bottle' : 'glass', (Math.random() * 3) | 0);
    if (!obj) return land();
    const cam = wheel.camera;
    const from = new THREE.Vector3().setFromMatrixPosition(cam.matrixWorld);
    const dir = cam.getWorldDirection(new THREE.Vector3()).setY(0).normalize();
    from.addScaledVector(dir, 6).add(new THREE.Vector3(-dir.z * 5, -2, dir.x * 5));
    flyToYou(obj, from, land);
  }

  function pop() {
    if (!order) return;
    if (party) return toast('🎉 The party is still going! One crew at a time.');
    const plus = extra();
    if (!canAfford(order, plus)) return;
    const it = order;
    const cost = it.price + plus;
    order = null;
    spend(cost);
    onBuy?.(cost, true);
    sound.cash();
    closeMenu();
    startParty(it, SONGS.find((s) => s.id === song) || SONGS[0], it.gold ? outfit : 'sequin');
  }

  // ================= 🛋️ the VIP booth, in the corner by the bar =================
  const lounge = new THREE.Group(); // (at the spot you're shown to, on the carpet)
  lounge.position.set(VIP.x, FLOOR, VIP.z);
  scene.add(lounge);
  const velvet = new THREE.MeshStandardMaterial({ color: 0x6a0c22, roughness: 0.85 });
  const gold = new THREE.MeshStandardMaterial({ color: 0xd9ab52, metalness: 1, roughness: 0.25 });
  const lacquer = new THREE.MeshStandardMaterial({ color: 0x0d0a0d, roughness: 0.14, metalness: 0.5 });
  const sector = (r0, r1, from, to) => {
    const s = new THREE.Shape();
    s.absarc(0, 0, r1, rad(from - 90), rad(to - 90), false);
    s.absarc(0, 0, r0, rad(to - 90), rad(from - 90), true);
    return s;
  };
  // (a shape on the floor, lifted `depth`: x stays x, the shape's y runs to -z)
  const slab = (shape, depth, y = 0, bevel = 0.25) =>
    new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 28 }).rotateX(-Math.PI / 2).translate(0, y, 0);
  const local = (q) => new THREE.Vector3(q.x - VIP.x, 0, q.z - VIP.z);
  const mid = local(MID);
  const TOP = 5.2; // the side table's marble top, over the carpet
  const side = local(at3(vipPoint(...VIP.side)));
  {
    const { from, to } = VIP.sofa;
    // the dance floor: black glass, a ring of LEDs round it
    lounge.add(new THREE.Mesh(new THREE.CircleGeometry(VIP.r, 56).rotateX(-Math.PI / 2).translate(mid.x, 0.06, mid.z), lacquer));
    // the sofa, curled round behind you: a deep velvet seat and a tall curved back, piped in gold
    lounge.add(new THREE.Mesh(mergeGeometries([slab(sector(2.6, 6.3, from - 3, to + 3), 3.2), slab(sector(5.9, 6.8, from - 3, to + 3), 9.4)]), velvet));
    lounge.add(new THREE.Mesh(slab(sector(5.8, 6.9, from - 3.5, to + 3.5), 0.3, 9.7, 0.08), gold));
    // the side table at your right hand: a brass pedestal, a marble top, the ice bucket (and what's in it)
    const tableGeo = mergeGeometries([
      new THREE.CylinderGeometry(1.1, 1.3, 0.3, 20).translate(side.x, 0.15, side.z),
      new THREE.CylinderGeometry(0.28, 0.28, TOP - 0.5, 10).translate(side.x, (TOP - 0.5) / 2 + 0.2, side.z),
    ]);
    lounge.add(new THREE.Mesh(tableGeo, gold));
    lounge.add(new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 0.35, 28).translate(side.x, TOP - 0.17, side.z), new THREE.MeshStandardMaterial({ color: 0xf2efe8, roughness: 0.25 })));
  }
  // what's on the table, as you see it from the sofa: the bucket on the left, the menu on the right
  const toTable = side.clone().sub(local(SEAT)).setY(0).normalize(); // (the sofa → the table)
  const across = new THREE.Vector3(-toTable.z, 0, toTable.x); // (to the right, looking at it)
  {
    const m = side.clone().addScaledVector(across, 0.65).addScaledVector(toTable, -0.25);
    tent(VIP.x + m.x, FLOOR + TOP, VIP.z + m.z, Math.atan2(-toTable.x, -toTable.z), 0.75); // (facing the sofa)
  }
  // the ice bucket and its bottle: the party's over when you pull it out
  const bucket = new THREE.Group();
  {
    bucket.position.copy(side).addScaledVector(across, -0.55).setY(TOP);
    const steel = new THREE.MeshStandardMaterial({ color: 0xd9dde2, metalness: 1, roughness: 0.2 });
    const pail = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.48, 1.1, 20), steel);
    pail.position.y = 0.55;
    const bottle = new THREE.Mesh(
      mergeGeometries([new THREE.CylinderGeometry(0.22, 0.24, 1.3, 14).translate(0, 0.65, 0), new THREE.CylinderGeometry(0.08, 0.14, 0.5, 10).translate(0, 1.5, 0)]),
      new THREE.MeshStandardMaterial({ color: 0x1f4d2c, metalness: 0.4, roughness: 0.25 })
    );
    bottle.position.set(0.08, 0.5, 0);
    bottle.rotation.z = -0.32;
    bucket.add(pail, bottle);
  }
  lounge.add(bucket);
  // the neon, hung from the ceiling over the far side of the dance floor, facing the sofa
  const signTex = texOf(signCanvas());
  {
    const g = new THREE.Group();
    g.position.copy(F).multiplyScalar(VIP.ahead + VIP.r + 1.5);
    g.rotation.y = Math.atan2(-F.x, -F.z);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(10, 3.44), new THREE.MeshBasicMaterial({ map: signTex, toneMapped: false }));
    sign.position.y = 21;
    const top = HALL.top - FLOOR;
    const chains = mergeGeometries([-3.6, 3.6].map((x) => new THREE.CylinderGeometry(0.06, 0.06, top - 22.7, 5).translate(x, (top + 22.7) / 2, 0)));
    g.add(sign, new THREE.Mesh(chains, gold));
    lounge.add(g);
  }
  const led = new THREE.Mesh(new THREE.RingGeometry(VIP.r, VIP.r + 0.32, 80).rotateX(-Math.PI / 2).translate(mid.x, 0.09, mid.z), new THREE.MeshBasicMaterial({ color: 0xff3da0, toneMapped: false }));
  lounge.add(led);
  // 🪩 the disco ball over the middle of the floor, and the lights that only come on for a party
  const BALL = new THREE.Vector3(mid.x, 28, mid.z);
  const ball = new THREE.Mesh(new THREE.IcosahedronGeometry(1.8, 2), new THREE.MeshStandardMaterial({ color: 0xe8e8f0, metalness: 1, roughness: 0.12, flatShading: true, emissive: 0x1a1420 }));
  ball.position.copy(BALL);
  lounge.add(ball);
  lounge.add(new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, HALL.top - FLOOR - BALL.y - 1.8, 5).translate(BALL.x, (HALL.top - FLOOR + BALL.y + 1.8) / 2, BALL.z), gold));
  const beams = [0xff3da0, 0x3df0ff, 0xffd23f].map((c, i) => {
    const pivot = new THREE.Group();
    pivot.position.copy(mid).addScaledVector(RIGHT, (i - 1) * 3).setY(HALL.top - FLOOR - 2);
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(5.2, 46, 24, 1, true).translate(0, -23, 0),
      new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.11, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })
    );
    pivot.add(cone);
    pivot.visible = false;
    lounge.add(pivot);
    return pivot;
  });
  // 🎊 confetti, for the gold bottle
  const CONF = 360;
  const confGeo = new THREE.BufferGeometry();
  const confPos = new Float32Array(CONF * 3);
  const confCol = new Float32Array(CONF * 3);
  const palette = [0xffd23f, 0xff3da0, 0x3df0ff, 0xffffff, 0x5ee08f].map((c) => new THREE.Color(c));
  for (let i = 0; i < CONF; i++) {
    const c = palette[i % palette.length];
    confCol.set([c.r, c.g, c.b], i * 3);
  }
  confGeo.setAttribute('position', new THREE.BufferAttribute(confPos, 3));
  confGeo.setAttribute('color', new THREE.BufferAttribute(confCol, 3));
  const confetti = new THREE.Points(confGeo, new THREE.PointsMaterial({ size: 0.42, vertexColors: true, toneMapped: false }));
  confetti.visible = false;
  confetti.frustumCulled = false;
  lounge.add(confetti);
  function scatter(i, top = false) {
    const a = Math.random() * Math.PI * 2;
    const r = Math.sqrt(Math.random()) * (VIP.r + 2);
    confPos[i * 3] = Math.sin(a) * r + mid.x;
    confPos[i * 3 + 1] = top ? 44 + Math.random() * 6 : Math.random() * 44;
    confPos[i * 3 + 2] = Math.cos(a) * r + mid.z;
  }

  // ================= 💃 the crew (and Dave), built while nothing's going on =================
  const people = new THREE.Group(); // (in the hall's own coordinates)
  scene.add(people);
  const crew = [];
  let dave = null;
  function noShadows(root) {
    root.traverse((o) => o.isMesh && (o.castShadow = false));
  }
  function buildGirl(i) {
    const L = CREW[i];
    const a = buildAvatar({ skin: L.skin, hair: L.hair, hairColor: L.hairColor, facial: 'none', face: i % 2 ? 'smirk' : 'grin', top: 'tank', shirt: L.dress, pants: L.skin, shoes: '#111111', build: 'slim' });
    const torso = a.body.children[0];
    const dressMat = torso.material;
    const skinMat = new THREE.MeshStandardMaterial({ color: L.skin, roughness: 0.65 });
    const shade = new THREE.MeshStandardMaterial({ color: new THREE.Color(L.dress).multiplyScalar(0.75), roughness: 0.35, metalness: 0.2 });
    const part = (geo, mat, y, sz = 0.66) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.y = y;
      m.scale.z = sz;
      a.body.add(m);
      return m;
    };
    const parts = {
      sequin: [part(new THREE.CylinderGeometry(0.47, 0.72, 0.62, 22), dressMat, -0.1, 0.72)],
      party: [part(new THREE.CylinderGeometry(0.47, 1.05, 1.3, 26), dressMat, -0.44, 0.75)],
      bikini: [
        part(new THREE.CylinderGeometry(0.535, 0.53, 0.22, 22), shade, 1.0, 0.66),
        part(new THREE.CylinderGeometry(0.46, 0.43, 0.24, 22), shade, 0.1, 0.75),
      ],
    };
    // sunglasses for the beach club
    const shades = new THREE.Mesh(
      mergeGeometries([-0.15, 0.15].map((x) => new THREE.SphereGeometry(0.11, 10, 8).scale(1, 0.7, 0.4).translate(x, 0.08, 0.39))),
      new THREE.MeshStandardMaterial({ color: 0x0a0a0a, roughness: 0.1, metalness: 0.6 })
    );
    a.head.add(shades);
    parts.bikini.push(shades);
    // the bottle, held up high, and its sparkler (in the body's frame: it stays upright, arm or no arm)
    const bottle = new THREE.Group();
    const glassMat = new THREE.MeshStandardMaterial({ color: 0x1f4d2c, metalness: 0.4, roughness: 0.25 });
    bottle.add(new THREE.Mesh(mergeGeometries([new THREE.CylinderGeometry(0.09, 0.1, 0.38, 12).translate(0, 0.19, 0), new THREE.CylinderGeometry(0.035, 0.06, 0.16, 8).translate(0, 0.46, 0)]), glassMat));
    const sparkMat = new THREE.MeshBasicMaterial({ color: 0xfff1a8, toneMapped: false });
    const rays = [];
    for (let k = 0; k < 8; k++) {
      const t = (k / 8) * Math.PI * 2;
      rays.push(new THREE.BoxGeometry(0.014, 0.2, 0.014).rotateZ(t).translate(Math.sin(-t) * 0.1, Math.cos(t) * 0.1, (k % 2) * 0.03));
    }
    rays.push(new THREE.SphereGeometry(0.06, 8, 6));
    const spark = new THREE.Mesh(mergeGeometries(rays), sparkMat);
    spark.position.y = 0.62;
    bottle.add(spark);
    a.body.add(bottle);
    a.root.scale.setScalar(S_G);
    a.root.visible = false;
    noShadows(a.root);
    people.add(a.root);
    const shoulder = new THREE.Vector3(-(0.1 + 0.52 * 0.84), 1.3, 0); // (the left arm's pivot, slim build)
    return { a, torso, dressMat, skinMat, parts, bottle, glassMat, spark, shoulder, state: 'gone', path: [], k: 0, delay: 0, spot: new THREE.Vector3(), yaw: 0 };
  }
  function buildDave() {
    const a = buildAvatar({ skin: '#f1c27d', hair: 'spiky', hairColor: '#6b4423', facial: 'stubble', face: 'grin', top: 'tshirt', shirt: '#dce8f6', pants: '#2d3340', shoes: '#5a3418', hat: 'davetie', held: 'beer', build: 'big' });
    a.root.scale.setScalar(S_D);
    a.root.visible = false;
    noShadows(a.root);
    people.add(a.root);
    return { a, state: 'gone', path: [], k: 0, fallT: 0, fallFor: 0, spot: new THREE.Vector3(), line: 0 };
  }
  // one of them per idle moment, then everybody's shaders in the background: nobody gets built (or
  // compiled) on the frame the party starts
  let warming = false;
  let warmed = false;
  function warmCrew() {
    if (warming) return;
    warming = true;
    const jobs = [...CREW.map((_, i) => () => crew.push(buildGirl(i))), () => (dave = buildDave())];
    // (a party waiting on them: one a frame, not one an idle moment. Still never all on one frame)
    const soon = (fn) => (party ? setTimeout(fn, 16) : idle(fn));
    const next = () => {
      if (jobs.length) {
        jobs.shift()();
        return soon(next);
      }
      const r = wheel.renderer;
      const compile = (root) => (r.compileAsync ? r.compileAsync(root, wheel.camera, scene) : Promise.resolve());
      // (the hidden ones too: compile() goes through everything, seen or not)
      Promise.all([compile(people), compile(lounge), compile(book)])
        .catch(() => {})
        .then(() => {
          warmed = true;
          // …and their pictures (faces, prints) sent to the GPU, one an idle moment: the first frame
          // they walk out from behind the bar has nothing left to upload but the shapes
          const maps = new Set();
          people.traverse((o) => o.material && [o.material].flat().forEach((m) => m.map && maps.add(m.map)));
          const left = [...maps];
          const send = () => {
            if (!left.length) return warmHall();
            r.initTexture?.(left.shift());
            soon(send);
          };
          soon(send);
        });
    };
    idle(next);
  }
  // …then the hall's own shaders, a few at a time while nothing's going on: the bar and the corner
  // you're shown to (and anything else you've not looked at yet) are ready before you're ever walked
  // over there, not compiled on the frame you first see them. One thing per material: the rest of
  // its kind share the program
  // …and after the hall, the two rooms you walk past on the way over (the cards and the bull, seen
  // through their archways as you go): their shaders too, as they're drawn in there (their lights,
  // their clipping), or the escorted walk is the moment the GPU first hears of them
  const PASSED = ['blackjack', 'rodeo'];
  const NONE = [];
  const blank = new THREE.Scene();
  // what makes the same material a different shader: instanced, skinned, dots, its paint, extra uvs…
  const kindOf = (o) => {
    const at = o.geometry?.attributes ?? {};
    const mo = o.geometry?.morphAttributes ?? {};
    return (
      (o.isInstancedMesh ? 'i' + (o.instanceColor ? 'c' : '') : '') +
      (o.isBatchedMesh ? 'b' : '') +
      (o.isSkinnedMesh ? 's' : '') +
      (o.isPoints ? 'p' : '') +
      (o.isLine ? 'l' : '') +
      (at.color ? 'c' + at.color.itemSize : '') +
      (at.uv1 ? 'u1' : '') +
      (at.uv2 ? 'u2' : '') +
      (at.uv3 ? 'u3' : '') +
      (at.tangent ? 't' : '') +
      (mo.position ? 'mp' + mo.position.length : '') +
      (mo.normal ? 'mn' : '') +
      (mo.color ? 'mc' : '')
    );
  };
  let hallWarming = false;
  function warmHall() {
    const r = wheel.renderer;
    if (hallWarming || !r.compile) return;
    hallWarming = true;
    const seen = new Set();
    const todo = []; // [thing, its wing (null: the hall)]
    const queue = (root, w) =>
      root.traverse((o) => {
        if (!o.material) return;
        const kind = kindOf(o) + (w ? '@' + w.id : '');
        for (const m of [o.material].flat()) {
          if (seen.has(m.uuid + kind)) continue;
          seen.add(m.uuid + kind);
          todo.push([o, w]);
        }
      });
    queue(scene, null);
    // a room's only there once it's been built (one at a time, in the background): looked for now
    // and then, and looked over once more a little later (a room puts out the odd thing as it settles)
    const looked = new Map(); // wing → [the room it had, times looked]
    const lookAround = () => {
      for (const id of PASSED) {
        const w = wingById(id);
        const room = w?.room;
        if (!room?.scene || !w.rc || !w.planes) continue;
        const was = looked.get(w);
        if (was && was[0] === room && was[1] >= 3) continue;
        const n = was && was[0] === room ? was[1] + 1 : 1;
        looked.set(w, [room, n]);
        queue(room.scene, w);
      }
    };
    lookAround();
    // once the GPU says a shader's done, it's used for the first time here, in a quiet moment (that
    // first use asks the GPU about it and waits for the answer: better now than mid-walk). Only with
    // a GPU that can be asked without waiting; otherwise it's left as it was
    const canAsk = !!r.extensions?.has?.('KHR_parallel_shader_compile');
    const props = r.properties;
    const waiting = new Map(); // program → since when
    const used = new WeakSet();
    const noteProgs = (o) => {
      if (!canAsk) return;
      for (const m of [o.material].flat()) for (const p of props.get(m).programs?.values() ?? []) if (!used.has(p) && !waiting.has(p)) waiting.set(p, performance.now());
    };
    const firstUses = (until) => {
      for (const [p, t0] of waiting) {
        const now = performance.now();
        if (now > until) return;
        // (thrown away meanwhile, or a GPU that never says: left to be done the old way)
        if (!p.program || !(p.usedTimes > 0) || now - t0 > 20000) waiting.delete(p);
        else if (p.isReady?.() ?? true) {
          waiting.delete(p);
          used.add(p);
          p.getUniforms();
          p.getAttributes();
        }
      }
    };
    const ric = window.requestIdleCallback;
    const later = (fn) => (ric ? ric(fn, { timeout: 4000 }) : setTimeout(fn, 200));
    let rounds = 0;
    const step = (dl) => {
      const until = performance.now() + Math.min(6, dl?.timeRemaining?.() ?? 6);
      const reset = r.info.autoReset;
      const planes = r.clippingPlanes;
      const target = r.getRenderTarget();
      let as; // whose setup the renderer has right now (undefined: nobody's yet)
      try {
        r.info.autoReset = false; // (the casino's draw counts stand)
        if (target) r.setRenderTarget(null);
        while (todo.length && performance.now() < until) {
          const [o, w] = todo.shift();
          if (w && !w.room?.scene) continue; // (put away meanwhile)
          // an empty draw first: the renderer's set up as that place is drawn (its clipping planes
          // are part of every shader in there)
          if (as !== w) {
            as = w;
            r.clippingPlanes = w ? w.planes : NONE;
            r.render(blank, w ? w.rc : wheel.camera);
          }
          r.compile(o, w ? w.rc : wheel.camera, w ? w.room.scene : scene);
          noteProgs(o);
        }
        // (and only in a moment nothing new was sent off: asking now would wait behind those)
        if (as === undefined) firstUses(until);
      } catch {
        // (not ours to fix here: it'll compile the old way, when it's drawn)
      } finally {
        r.clippingPlanes = planes;
        if (target) r.setRenderTarget(target);
        r.info.autoReset = reset;
      }
      if (todo.length || waiting.size) return later(step);
      // all done for now: the rooms that weren't built yet (or that have since been) are looked in
      // on every couple of seconds, for the first few minutes
      if (++rounds > 90) return;
      setTimeout(() => {
        lookAround();
        later(step);
      }, 2000);
    };
    later(step);
  }
  setTimeout(warmCrew, 7000);
  setTimeout(warmHall, 15000); // (the crew taking their time: the hall and the rooms don't wait on them)
  function ensureCrew() {
    while (crew.length < CREW.length) crew.push(buildGirl(crew.length));
    if (!dave) dave = buildDave();
  }
  function dress(g, isGold, outfitId) {
    for (const [id, list] of Object.entries(g.parts)) for (const m of list) m.visible = id === outfitId;
    g.torso.material = outfitId === 'bikini' ? g.skinMat : g.dressMat;
    g.dressMat.metalness = outfitId === 'sequin' ? 0.55 : 0.12;
    g.dressMat.roughness = outfitId === 'sequin' ? 0.3 : 0.4;
    g.glassMat.color.set(isGold ? 0xe8c35a : 0x1f4d2c);
    g.glassMat.metalness = isGold ? 0.9 : 0.4;
    g.bottle.visible = true;
  }

  // ---------- speech bubbles (the waiter's kind) ----------
  const bubbles = [0, 1].map(() => {
    const el = document.createElement('div');
    el.className = 'w3-bubble';
    document.body.appendChild(el);
    return { el, t: 0, who: null, h: 0 };
  });
  function say(b, who, h, s) {
    const bb = bubbles[b];
    bb.el.textContent = s;
    bb.el.classList.remove('pop');
    void bb.el.offsetWidth;
    bb.el.classList.add('pop');
    Object.assign(bb, { t: 2.8, who, h });
  }
  let rect = null;
  let rectT = 0;
  const pv = new THREE.Vector3();
  function placeBubbles(dt) {
    if ((rectT -= dt) <= 0) {
      rect = wheel.renderer.domElement.getBoundingClientRect();
      rectT = 1;
    }
    for (const b of bubbles) {
      if (b.t <= 0) continue;
      if ((b.t -= dt) <= 0) {
        b.el.classList.remove('pop');
        continue;
      }
      b.who.getWorldPosition(pv);
      pv.y += b.h;
      const far = pv.distanceTo(wheel.camera.position);
      pv.project(wheel.camera);
      b.el.style.transform = `translate(${rect.left + ((pv.x + 1) / 2) * rect.width}px, ${rect.top + ((1 - pv.y) / 2) * rect.height}px) translate(-50%, -100%)`;
      b.el.classList.toggle('off', pv.z > 1 || far > 110 || (here() && !sittingIn()));
    }
  }

  // ================= 🎉 the party =================
  let party = null;
  let lane = null; // the way from the end of the bar onto the dance floor
  const flat = (p) => new THREE.Vector3(p.x, 0, p.z);
  // nothing you'd walk into within r of p (the things fpcontrols.js keeps you out of)
  function clearAt(p, r) {
    for (const c of fp.extra ? [...fp.colliders, ...fp.extra()] : fp.colliders) {
      if (c.circle && Math.hypot(p.x - c.circle[0], p.z - c.circle[1]) < c.circle[2] + r) return false;
      if (c.rect && Math.abs(p.x - c.rect[0]) < c.rect[2] + r && Math.abs(p.z - c.rect[1]) < c.rect[3] + r) return false;
    }
    return true;
  }

  function startParty(it, tune, outfitId) {
    const n = it.crew;
    party = { it, tune, t: 0, until: PARTY_S[n] || 50, ended: false, arrived: false, daveAt: -1, gold: !!it.gold, extraColliders: [], outfitId, crewOut: false };
    // the crew were built (and their shaders compiled) in idle time long ago. Unless you were very
    // quick: then they're still doing their make-up, and come out the moment they're ready
    warmCrew();
    if (warmed) crewOut();
    // 🍺 Dave might turn up. The drunker you are, the likelier.
    if (Math.random() < Math.min(0.75, 0.35 + booze.level() * 0.1)) party.daveAt = 9 + Math.random() * 6;
    // the band plays the club mix (if you've got music on at all)
    party.prevSong = music.song;
    if (musicOn()) {
      music.setSong(tune.id);
      if (!music.playing) music.start();
    }
    beams.forEach((b) => (b.visible = true));
    if (party.gold) {
      for (let i = 0; i < CONF; i++) scatter(i, true);
      confGeo.attributes.position.needsUpdate = true;
    }
    // and you: shown to your booth (unless you're sat at a game, or in a room: it'll keep)
    // (once you're there you're sat down on the velvet: see the sofa, further down)
    stoodUp = false;
    if (!here() && !sittingIn()) {
      // (setting off west, if you're out east of it: a turn on the spot the other way is a look right
      // down the hall, rooms and all. Then round to the way in, and straight in to the sofa)
      const from = flat(fp.pos);
      const step = from.clone().add(new THREE.Vector3(-3.5, 0, 0.8));
      const lead = from.x > P.x + 10 && clearAt(step, 1.6);
      // (already stood at it, ordering off the booth's own menu: you just sit down)
      if (from.distanceTo(P) > 4) {
        fp.route = [...(lead ? [step] : []), ...route(lead ? step : from, APPROACH), P.clone()];
        fp.routeLock = false;
      }
      toast(`🍾 ${it.name}! This way to your booth, high roller. The bottle girls are on their way 💃`);
    } else toast(`🍾 ${it.name}! Your booth's ready in the VIP lounge, by the bar. The crew's on the way 💃`);
    sound.blip(1400, 0.05, 'square', 0.18);
    sound.blip(700, 0.12, 'triangle', 0.12, 0.05);
    // (they bump into you, and you into them)
    party.extraColliders = [];
    const prev = fp.extra;
    party.prevExtra = prev;
    fp.extra = () => [...(prev?.() ?? []), ...(party?.extraColliders ?? [])];
  }

  /** Out they come, one by one from behind the bar, down the lane to their spots. */
  function crewOut() {
    const p = party;
    p.crewOut = true;
    ensureCrew(); // (a no-op by now, bar the odd straggler)
    const spots = SPOTS[p.it.crew] || SPOTS[2];
    crew.forEach((g) => {
      g.state = 'gone';
      g.a.root.visible = false;
    });
    // (one way from the bar onto the dance floor, worked out once: they all walk it, then step out to
    // their spots. It ends in the middle of the floor, well out in front of you: nobody walks into you)
    lane ??= route(BAR_OUT, MID);
    spots.forEach(([across, out], i) => {
      const g = crew[i];
      dress(g, p.gold, p.outfitId);
      g.spot.copy(inFront(across, out));
      g.path = [BAR_END.clone(), ...lane.map((q) => q.clone()), g.spot.clone()];
      g.k = 0;
      g.delay = 0.9 + i * 0.6;
      g.state = 'in';
      g.a.root.position.set(BACKSTAGE.x, FLOOR + 1.46 * S_G, BACKSTAGE.z);
      g.a.root.rotation.set(0, Math.PI / 2, 0);
    });
  }

  function endParty() {
    if (!party || party.ended) return;
    party.ended = true;
    const it = party.it;
    // the lead girl hands you the bottle on her way out
    const lead = crew.find((g) => g.state === 'dance') || crew.find((g) => g.state === 'in');
    if (lead) {
      say(0, lead.a.head, 0.9 * S_G, pick(['For you, high roller 💋', 'Your bottle! Drink responsibly 😉', 'Same time tomorrow? 🍾']));
      lead.bottle.getWorldPosition(pv);
      const obj = lead.bottle.clone();
      obj.children[1]?.removeFromParent(); // (the sparkler's out)
      obj.scale.setScalar(S_G);
      lead.bottle.visible = false;
      flyToYou(obj, pv, () => booze.add({ emoji: '🍾', name: it.name, abv: it.abv }), { dur: 1 });
    } else booze.add({ emoji: '🍾', name: it.name, abv: it.abv });
    crew.forEach((g, i) => {
      if (g.state === 'gone') return;
      g.path = [...lane.slice().reverse().map((q) => q.clone()), BAR_OUT.clone(), BAR_END.clone(), BACKSTAGE.clone()];
      g.k = 0;
      g.delay = 0.6 + i * 0.25;
      g.state = 'out';
    });
    if (dave && dave.state !== 'gone') {
      say(1, dave.a.head, 0.9 * S_D, pick(['Wait for meee!', 'Best. Night. Ever.', 'Can I get a ride?']));
      dave.path = [...route(flat(dave.a.root.position), DAVE_IN)];
      dave.k = 0;
      dave.state = 'out';
    }
    // and the band goes back to what it was playing
    const was = party.prevSong || 'lobby';
    setTimeout(() => (!party || party.ended) && music.setSong(was), 1800);
  }
  function wrapUp() {
    const hadDave = !!party.daveCame;
    beams.forEach((b) => (b.visible = false));
    confetti.visible = false;
    fp.extra = party.prevExtra;
    party = null;
    toast(hadDave ? 'Dave has been escorted home. What a night. 🚕' : pick(['What a night. 🥂', 'The bottle girls say goodnight 💋', 'Legend. Absolute legend. 👑']));
  }

  function daveCrashes() {
    party.daveCame = true;
    const d = dave;
    // (at the back of the floor on your left, where there's room: the wall's on the right)
    d.spot.copy(inFront(-9.5 - Math.random(), 14 + Math.random()));
    d.path = route(DAVE_IN, d.spot);
    d.k = 0;
    d.fallFor = 0;
    d.state = 'in';
    d.line = 3;
    d.a.root.position.set(DAVE_IN.x, FLOOR + 1.46 * S_D, DAVE_IN.z);
    d.a.root.rotation.set(0, Math.PI / 2, 0);
    d.a.root.visible = true;
    say(1, d.a.head, 0.9 * S_D, pick(['WOOOOOO! 🍺', 'Ladies!! 🕺', "Is this the VIP?? I'm VIP now"]));
    sound.blip(220, 0.25, 'sawtooth', 0.05);
    onDave?.();
  }
  function stumble(line, long = false) {
    if (!dave || dave.state === 'gone' || dave.fallFor > 0) return;
    say(1, dave.a.head, 0.9 * S_D, line);
    dave.fallT = 0;
    dave.fallFor = long ? 3.4 : 1.7;
    sound.boom?.(0.25);
  }

  // walk someone along their path; true once they're there
  function stepPath(p, a, dt, speed, feet) {
    const pos = a.root.position;
    pos.y = feet;
    while (p.k < p.path.length) {
      const to = p.path[p.k];
      const dx = to.x - pos.x;
      const dz = to.z - pos.z;
      const d = Math.hypot(dx, dz);
      const step = speed * dt;
      if (d <= step) {
        pos.x = to.x;
        pos.z = to.z;
        p.k++;
        continue;
      }
      pos.x += (dx / d) * step;
      pos.z += (dz / d) * step;
      turn(a.root, Math.atan2(dx, dz), 9, dt);
      return false;
    }
    return true;
  }
  function turn(o, want, rate, dt) {
    let d = want - o.rotation.y;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    o.rotation.y += d * (1 - Math.exp(-dt * rate));
  }
  // the bottle, held up in her left hand (θ: how far the arm's raised, from hanging down)
  function holdUp(g, th) {
    g.a.armL.g.rotation.set(0, 0, -th);
    g.bottle.position.set(g.shoulder.x - Math.sin(th) * 0.98, g.shoulder.y - Math.cos(th) * 0.98 + 0.05, 0.05);
  }
  function walkPose(g, t) {
    const s = Math.sin(t * 9 + g.k);
    g.a.legs[0].rotation.x = s * 0.45;
    g.a.legs[1].rotation.x = -s * 0.45;
    g.a.body.position.y = Math.abs(s) * 0.05;
    g.a.body.rotation.z = 0;
    g.a.armR.g.rotation.set(-s * 0.35, 0, 0.12);
    holdUp(g, 2.5);
  }
  // 💃 the routine: eight counts, bottles up on every beat, hips side to side, a twirl on the eight
  function dancePose(g, b, i) {
    const fl = Math.floor(b);
    const f = b - fl;
    const count = ((fl % 8) + 8) % 8;
    const pump = Math.exp(-f * 5);
    const sway = Math.sin(b * Math.PI);
    g.a.body.rotation.z = sway * 0.13;
    g.a.body.position.y = -Math.abs(Math.sin(b * Math.PI)) * 0.07;
    g.a.legs[0].rotation.x = Math.max(0, sway) * -0.3;
    g.a.legs[1].rotation.x = Math.min(0, sway) * 0.3;
    g.a.head.rotation.x = pump * 0.12;
    holdUp(g, 2.75 - pump * 0.4);
    // the other hand: on the hip for four, up in the air for four
    if (count < 4) g.a.armR.g.rotation.set(0.25, 0, 0.55);
    else g.a.armR.g.rotation.set(0, 0, 2.3 + Math.sin(b * Math.PI * 2 + i) * 0.25);
    // face you (or the booth, if you've wandered off), and spin on the eight
    const me = wheel.camera.position; // (your eyes: on the sofa, that's where you're sat)
    const near = Math.hypot(me.x - g.spot.x, me.z - g.spot.z) < 30;
    const want = near ? Math.atan2(me.x - g.spot.x, me.z - g.spot.z) : Math.atan2(SEAT.x - g.spot.x, SEAT.z - g.spot.z);
    g.yaw += Math.atan2(Math.sin(want - g.yaw), Math.cos(want - g.yaw)) * 0.15;
    g.a.root.rotation.y = g.yaw + (count === 7 ? ease(f) * Math.PI * 2 : 0);
  }
  // 🍺 Dave dances to a completely different song (about 0.7 of theirs, and not on the beat)
  function davePose(dt) {
    const d = dave;
    const a = d.a;
    const tt = party.t * (party.tune.bpm / 60) * 0.71;
    if (d.fallFor > 0) {
      // flat on his back, then up again (he's fine. he's FINE)
      d.fallT += dt;
      const left = d.fallFor - d.fallT;
      knockOver(a.root, Math.min(1, d.fallT * 3, Math.max(0, left) * 3), 0, S_D);
      if (left <= 0) d.fallFor = 0;
      return;
    }
    a.root.rotation.x = 0;
    a.body.rotation.z = Math.sin(tt * Math.PI) * 0.28;
    a.body.position.y = Math.abs(Math.sin(tt * Math.PI * 2)) * 0.1;
    a.armL.g.rotation.set(-0.4 + Math.sin(tt * 3.1) * 0.5, 0, -1.2 - Math.sin(tt * 2.3) * 0.9);
    a.armR.g.rotation.set(Math.sin(tt * 2.7) * 0.6, 0, 1.6 + Math.sin(tt * 3.7) * 1.0);
    a.legs[0].rotation.x = Math.sin(tt * Math.PI) * 0.5;
    a.legs[1].rotation.x = -Math.sin(tt * Math.PI) * 0.3;
    a.head.rotation.set(Math.sin(tt * 4) * 0.2, Math.sin(tt * 1.3) * 0.4, Math.sin(tt * 2) * 0.2);
    const me = wheel.camera.position;
    turn(a.root, Math.atan2(me.x - d.spot.x, me.z - d.spot.z) + Math.sin(tt) * 0.6, 3, dt);
  }

  /** The beat they dance to: the band's own bar lines when it's playing their song, a clock if not. */
  function beatNow() {
    const bpm = party.tune.bpm;
    if (music.playing && music.ctx && music.song === party.tune.id && music.nextBar != null) return ((music.ctx.currentTime - music.nextBar) * bpm) / 60;
    return (party.t * bpm) / 60;
  }

  function partyFrame(dt) {
    const p = party;
    p.t += dt;
    const b = beatNow();
    // (still getting ready backstage: out they come once they're built and compiled, or once they're
    // built and 6 s have gone by, whatever the shaders say. The party clock waits for them)
    if (!p.crewOut && !p.ended) {
      if (warmed || (p.t > 6 && crew.length === CREW.length && dave)) crewOut();
      else p.until += dt;
    }
    let arrived = 0;
    let out = 0;
    p.extraColliders.length = 0;
    for (let i = 0; i < crew.length; i++) {
      const g = crew[i];
      if (g.state === 'gone') continue;
      // (one by one out from behind the bar: she's not there till it's her turn)
      if (g.state === 'in' && g.delay > 0) {
        g.delay -= dt;
        g.a.root.visible = false;
        continue;
      }
      g.a.root.visible = true;
      g.spark.scale.setScalar(0.7 + Math.random() * 0.6);
      g.spark.rotation.z += dt * 9;
      g.spark.visible = !p.ended || g.state !== 'out';
      if (g.state === 'in') {
        walkPose(g, p.t);
        if (stepPath(g, g.a, dt, WALK, FLOOR + 1.46 * S_G)) {
          g.state = 'dance';
          g.yaw = g.a.root.rotation.y;
        }
      } else if (g.state === 'dance') {
        dancePose(g, b, i);
        arrived++;
      } else if (g.state === 'out') {
        if (g.delay > 0) {
          // (one more eight before she goes)
          g.delay -= dt;
          dancePose(g, b, i);
          out++;
          continue;
        }
        walkPose(g, p.t);
        if (stepPath(g, g.a, dt, WALK * 1.1, FLOOR + 1.46 * S_G)) {
          g.state = 'gone';
          g.a.root.visible = false;
        } else out++;
      }
      const pos = g.a.root.position;
      p.extraColliders.push({ circle: [pos.x, pos.z, 1.5] });
    }
    // everybody's here: the crew say hello, the gold bottle gets its confetti
    if (!p.arrived && arrived && arrived === crew.filter((g) => g.state !== 'gone').length) {
      p.arrived = true;
      const lead = crew.find((g) => g.state === 'dance');
      say(0, lead.a.head, 0.9 * S_G, pick(['Bottle service! 🍾', 'Who ordered the good stuff? 💋', 'VIP coming through! ✨']));
      sound.clink();
      if (p.gold) confetti.visible = true;
    }
    // Dave
    if (dave) {
      if (!p.ended && p.daveAt > 0 && p.t > p.daveAt && dave.state === 'gone') {
        p.daveAt = -1;
        daveCrashes();
      }
      if (dave.state !== 'gone') {
        const a = dave.a;
        if (dave.state === 'in' || dave.state === 'out') {
          a.root.rotation.x = 0;
          const s = Math.sin(p.t * 8);
          // three steps forward, one to the side: walking is hard
          a.legs[0].rotation.x = s * 0.5;
          a.legs[1].rotation.x = -s * 0.5;
          a.body.rotation.z = Math.sin(p.t * 3) * 0.2;
          const there = stepPath(dave, a, dt, WALK * 0.7, FLOOR + 1.46 * S_D);
          if (there && dave.state === 'in') dave.state = 'dance';
          else if (there) {
            dave.state = 'gone';
            a.root.visible = false;
          } else out++;
        } else {
          a.root.position.y = FLOOR + 1.46 * S_D;
          davePose(dt);
          if ((dave.line -= dt) <= 0) {
            dave.line = 5 + Math.random() * 4;
            const l = pick(DAVE_LINES);
            say(1, a.head, 0.9 * S_D, l);
            if (l === 'Watch this move!') setTimeout(() => party && !party.ended && stumble('…I meant to do that'), 1300);
          }
        }
        p.extraColliders.push({ circle: [a.root.position.x, a.root.position.z, 1.8] });
      }
    }
    // the lights: the ball turns, the beams sweep, the floor flashes on the beat
    const k = Math.exp(-(b - Math.floor(b)) * 4);
    ball.rotation.y += dt * 0.9;
    beams.forEach((bm, i) => {
      bm.rotation.z = Math.sin(p.t * 0.7 + i * 2.1) * 0.38;
      bm.rotation.x = Math.cos(p.t * 0.55 + i * 1.3) * 0.3;
    });
    led.material.color.setHSL((Math.floor(b) * 0.13) % 1, 1, 0.45 + k * 0.2);
    if (confetti.visible) {
      for (let i = 0; i < CONF; i++) {
        confPos[i * 3 + 1] -= dt * (4 + (i % 7));
        confPos[i * 3] += Math.sin(p.t * 2 + i) * dt * 0.6;
        if (confPos[i * 3 + 1] < 0.2) (p.ended ? (confPos[i * 3 + 1] = -50) : scatter(i, true));
      }
      confGeo.attributes.position.needsUpdate = true;
    }
    if (!p.ended && p.t > p.until) endParty();
    if (p.ended && !out && crew.every((g) => g.state === 'gone') && (!dave || dave.state === 'gone')) {
      led.material.color.set(0xff3da0);
      wrapUp();
    }
  }

  // ================= 🛋️ you, on the sofa =================
  // Shown in during a party (or you walked up and stood still in front of it), you sit back on the
  // velvet: your eyes go down and back onto the seat, turned to the dance floor, and you3d.js sits
  // your body under them. Walk off and you get up (and you don't plonk straight back down: not till
  // you've stepped away and come back). Party over: up you get.
  let sofa = 0; // 0 on your feet … 1 sat
  let sat = false;
  let stoodUp = false;
  let turnLeft = 0; // (how much further round you've to turn, radians)
  let turnT = 0;
  setLounging(() => sofa);
  // round to face the dance floor: the short way, unless that swings your eyes past the far end of
  // the hall (east: Dragon Rush's archway and the rest), then the long way, past the bar
  function turnToFloor() {
    const deg = THREE.MathUtils.radToDeg;
    let d = Math.atan2(Math.sin(rad(FACE + 180) - fp.yaw), Math.cos(rad(FACE + 180) - fp.yaw));
    const facing = deg(fp.yaw) - 180; // (deg round from +z, like the floor plan's)
    const s = Math.sign(d);
    const past = ((((HALL_END - facing) * s) % 360) + 360) % 360;
    if (past > 0 && past < Math.abs(deg(d))) d -= s * Math.PI * 2;
    turnLeft = d;
    turnT = 0.8 + Math.abs(d) / 3.5;
  }
  function sofaFrame(dt) {
    const d = Math.hypot(fp.pos.x - P.x, fp.pos.z - P.z);
    const can = !!party && !here() && !sittingIn() && !booze.blackedOut() && !fp.route;
    const walking = (fp.vel?.length() ?? 0) > 2.5;
    if (d > 5) stoodUp = false;
    if (sat && (!can || walking)) {
      sat = false;
      stoodUp = !!party; // (the party's still on: you've just got up for a wander)
    } else if (!sat && can && !stoodUp && d < 4 && !walking) {
      sat = true;
      turnToFloor();
      if (!party.welcomed) {
        party.welcomed = true;
        toast("🛋️ Welcome to the VIP booth. Sit back. Click the ice bucket when you've had enough.");
      }
    }
    if (sat) {
      // (shuffle into the middle of the seat)
      const k = Math.min(1, dt * 4);
      fp.pos.x += (P.x - fp.pos.x) * k;
      fp.pos.z += (P.z - fp.pos.z) * k;
    }
    if (turnT > 0) {
      // turned to the dance floor, eyes on the dancers: all of them, heels to sparklers
      turnT -= dt;
      const step = Math.sign(turnLeft) * Math.min(Math.abs(turnLeft) * Math.min(1, dt * 5), dt * 3.5);
      fp.yaw += step;
      turnLeft -= step;
      fp.pitch += (SIT_PITCH - fp.pitch) * Math.min(1, dt * 4);
    }
    sofa = toward(sofa, sat ? 1 : 0, dt / (sat ? 0.8 : 0.45));
    if (sofa <= 0) return;
    // the camera's where you're stood (fpcontrols.js put it there): down and back onto the seat
    const e = ease(sofa);
    const cam = wheel.camera;
    cam.position.x += (SEAT.x - cam.position.x) * e;
    cam.position.z += (SEAT.z - cam.position.z) * e;
    cam.position.y += (SEAT_EYE - cam.position.y) * e;
    cam.updateMatrixWorld();
  }
  // (first of everybody's: your body, the people looking at you, all go by where your eyes are)
  frameHooks.unshift((dt) => sofaFrame(Math.min(dt, 0.1)));

  // ================= every frame (once the camera's where it'll be drawn from) =================
  frameHooks.push((dt) => {
    dt = Math.min(dt, 0.1);
    // the menu: up into your hands, the cover swinging open; down and away when you're done
    M.show = toward(M.show, M.open ? 1 : 0, dt / 0.28);
    M.cover = toward(M.cover, M.open && M.show > 0.85 ? 1 : 0, dt / 0.5);
    book.visible = M.show > 0;
    if (book.visible) {
      const e = ease(M.show);
      book.position.copy(M.at);
      book.position.y -= (1 - e) * 1.6;
      book.scale.setScalar(0.65 + 0.35 * e);
      hinge.rotation.y = -Math.PI * ease(M.cover);
    }
    if (M.open) {
      // your eyes go to it as it comes up (just the once)
      if (M.look > 0) {
        M.look -= dt;
        fp.pitch += (M.pitch - fp.pitch) * Math.min(1, dt * 7);
      }
      // walked off, or looked well away: you put it down
      const cam = wheel.camera;
      pv.setFromMatrixPosition(cam.matrixWorld);
      const moved = pv.distanceTo(M.eye);
      const dir = cam.getWorldDirection(new THREE.Vector3());
      const to = M.at.clone().sub(pv).normalize();
      M.away = moved > 6 || dir.dot(to) < 0.2 ? M.away + dt : 0;
      if (M.away > 0.5) closeMenu();
      if (!M.aimed) setHover(null);
    }
    M.aimed = false;
    if (party) partyFrame(dt);
    else ball.rotation.y += dt * 0.08;
    placeBubbles(dt);
  });

  // ================= what the crosshair's on =================
  const hitList = [];
  function clickables() {
    hitList.length = 0;
    // (in a room off the hall, only the menu in your hands: the hall's things are through its walls)
    if (!here()) {
      for (const t of tents) hitList.push(t);
      hitList.push(bucket);
      if (dave && dave.state === 'dance') hitList.push(dave.a.root);
    }
    if (book.visible) hitList.push(front, left, right, base, coverBox);
    return hitList;
  }
  /** How far along the ray the nearest of ours is (Infinity: none), touching nothing. */
  function nearest(ray) {
    if (!clickables().length) return Infinity;
    const hit = ray.intersectObjects(hitList, true)[0];
    if (!hit) return Infinity;
    // (as far off as pickAt takes them: past that, the click's somebody else's)
    const o = hit.object;
    const far = o === bucket || o.parent === bucket ? 20 : tents.includes(o) ? 28 : 40;
    return hit.distance <= far ? hit.distance : Infinity;
  }
  function pickAt(ray) {
    if (!clickables().length) return null;
    const hit = ray.intersectObjects(hitList, true)[0];
    if (!hit || hit.distance > 40) return null;
    const o = hit.object;
    if (o.parent === bucket || o === bucket) {
      if (hit.distance > 20) return null;
      return party && !party.ended
        ? { vip: true, act: 'end', distance: hit.distance, label: '🍾 <b>End the party</b> · pull the bottle out of the ice (click)' }
        : { vip: true, act: 'open', distance: hit.distance, label: '🛋️ <b>The VIP booth</b> · click for the menu' };
    }
    if (tents.includes(o)) {
      if (hit.distance > 28) return null;
      return { vip: true, act: 'open', distance: hit.distance, label: '🍾 <b>Drinks menu</b> · click to order (bar drinks on your tab, bottles up front)' };
    }
    if (dave && isDave(o)) return { vip: true, act: 'dave', distance: hit.distance, label: '🍺 <b>Dave</b> · nobody invited Dave · click' };
    // the menu in your hands: nothing under it gets clicked by mistake
    M.aimed = true;
    if (o === front) return { vip: true, act: 'cover', distance: hit.distance, label: M.cover < 0.5 ? '🍾 <b>Open the menu</b>' : '' };
    const page = o === right ? 'right' : o === left ? 'left' : null;
    if (!page || M.cover < 0.95 || !hit.uv) {
      setHover(null);
      return { vip: true, act: 'none', distance: hit.distance, label: '' };
    }
    const px = hit.uv.x * PW;
    const py = (1 - hit.uv.y) * PH;
    const box = boxes[page].find((q) => px >= q.x && px <= q.x + q.w && py >= q.y && py <= q.y + q.h);
    setHover(box || null, o);
    return box ? { vip: true, act: box.act, id: box.id, distance: hit.distance, label: box.label } : { vip: true, act: 'none', distance: hit.distance, label: '' };
  }
  function isDave(o) {
    for (let p = o; p; p = p.parent) if (p === dave.a.root) return true;
    return false;
  }
  /** A click on what pickAt found. */
  function use(hit) {
    switch (hit.act) {
      case 'open':
        return openMenu();
      case 'cover':
        return void (M.cover = Math.max(M.cover, 0.02));
      case 'item':
        return choose(hit.id);
      case 'games':
        closeMenu();
        return void setTimeout(() => onGames?.(), 350);
      case 'close':
        return closeMenu();
      case 'song':
        song = hit.id;
        sound.blip(1200, 0.04, 'triangle', 0.08);
        return drawRight();
      case 'outfit':
        outfit = hit.id;
        sound.blip(1200, 0.04, 'triangle', 0.08);
        return drawRight();
      case 'back':
        M.page = 'menu';
        order = null;
        return drawRight();
      case 'pop':
        return pop();
      case 'end':
        toast('🛑 The bottle comes out of the ice. Party\'s over!');
        return endParty();
      case 'dave':
        return stumble(pick(["I'm fine!! I'm FINE 🙃", 'Who put the floor there', 'Nobody saw that']));
    }
  }

  return {
    pick: pickAt,
    nearest,
    use,
    /** 🍾 the menu, from the console: casino.vip.open() */
    open: openMenu,
    close: closeMenu,
    escape,
    /** order by id (as if you'd clicked it on the menu): 'lager', 'pete', 'moet', 'dom', 'spudz' */
    order: (id) => {
      openMenu();
      M.cover = 1;
      choose(id);
    },
    pop,
    end: endParty,
    isOpen: () => M.open,
    isPartying: () => !!party,
    /** 💥 brawl.js: Dave, while he's crashing your party */
    people: () => (dave && party && dave.state === 'dance' && dave.fallFor <= 0 ? [{ name: 'Dave', root: dave.a.root, k: S_D, hit: (kind) => stumble(kind === 'shot' ? 'OW! It was a JOKE, man 🍺' : 'Hey! HEY! Not the face', kind === 'shot') }] : []),
    refresh: () => M.open && drawPages(),
    dispose: () => [...crew.map((g) => g.a), dave?.a].forEach((a) => a && disposeAvatar(a)),
  };
}
