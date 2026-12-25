// 🍾 VIP BOTTLE SERVICE, in the casino for real. A leather menu stands on your table (and on the bar,
// and in the VIP booth): click it, or 🍾 Drinks, and it opens in your hands, cover and all. Bar
// drinks go on your tab and the waiter actually brings them (a first); bottles are paid up front.
// Order a big enough bottle and you're shown into the VIP lounge (its own room in the corner by
// the bar, floorplan.js VIP_ROOM) and sat down on the velvet: the bottle girls come out from behind
// the lounge's bar with sparklers blazing and dance on the floor in front of you, the disco ball turns,
// and sometimes Dave turns up. Nothing here covers the casino: it all happens in it.
//
// What they dance to is up to you, on the DJ's slip in the menu: one of the house band's tunes
// (songbook.js SETLIST: point at one for a taste), a YouTube video (youtube.js, up on the big screen over
// the bar: vipscreen.js), or a song off your own computer (ownsong.js). They keep the beat to all three.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildAvatar, disposeAvatar } from './avatar.js';
import { ready, change } from './body3d.js';
import { knockOver, setLounging, AV_EYE, AV_K } from './you3d.js';
import { flyToYou } from './waiter3d.js';
import { hands } from './hands3d.js';
import { speech } from './paper3d.js';
import { frameHooks, here, sittingIn, wingById, doorway, readyInHall, few, kindOf, FLOOR } from './world.js';
import { myTurn, roomToMake, leaveLine, handedOver } from './compile.js';
import { VIP, vipPoint, HALL, BAR_CARD, VIP_ROOM, VIP_SERVICE } from './floorplan.js';
import { TABLE_Y } from './layout.js';
import { finish, tileUV } from './decor3d.js';
import { castStill } from './shadows3d.js';
import { SETLIST, nameOf, tempoOf } from './songbook.js';
import { Taps, fold } from './beat.js';
import { OwnSong, clock } from './ownsong.js';
import { PRESETS, Tube, loadYouTube, parseYouTube, searchUrl } from './youtube.js';
import { createVipScreen } from './vipscreen.js';
import { dance, partyTime } from './worldcards.js';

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

// each outfit, as body3d.js has it on the rail
const DRESS = { sequin: 'sequins', party: 'gown', bikini: 'beach' };
// What the crew wears for the gold bottle. The cheaper bottles always get the sequins.
export const OUTFITS = [
  { id: 'sequin', emoji: '🪩', name: 'Sequin Classic', desc: 'Sparkly mini dresses', price: 0 },
  { id: 'party', emoji: '👗', name: 'Satin Party Dress', desc: 'Silk, floor length, made to twirl', price: 5000 },
  { id: 'bikini', emoji: '👙', name: 'Beach Club Bikini', desc: 'Pool party at the casino', price: 10000 },
];

// 🎵 what the house band (music.js) will play. The tempos are exact, so the dancers are always on the beat
const SONGS = SETLIST.map((s) => ({ ...s, name: nameOf(s.id), bpm: tempoOf(s.id) }));
const tuneOf = (id) => SONGS.find((s) => s.id === id) ?? SONGS[1];
const PARTY_S = { 2: 48, 4: 62, 6: 80 }; // how long the crew dance (seconds), by crew size
const OWN_S = 8 * 60; // …and to a song of your own: till it's over, or this long, whichever's first
const ANY_BPM = 124; // a video nobody's tapped along to yet: most things are about that
// what you asked the DJ for last time, and the tempos you've tapped or typed (by video)
const KEPT = 'fr.vipSong';
function recall() {
  const o = { src: 'house', tune: 'dragon', video: null, file: '', beats: {} };
  try {
    const was = JSON.parse(localStorage.getItem(KEPT)) ?? {};
    if (SONGS.some((s) => s.id === was.tune)) o.tune = was.tune;
    if (typeof was.file === 'string') o.file = was.file.slice(0, 120);
    if (was.beats && typeof was.beats === 'object') {
      for (const [id, b] of Object.entries(was.beats).slice(-40)) if (fold(+b?.bpm)) o.beats[id] = { bpm: +b.bpm, first: +b.first || 0 };
    }
    const v = parseYouTube(was.video?.id);
    if (v) o.video = { id: v.id, start: +was.video.start || 0, title: String(was.video.title ?? '').slice(0, 120), bpm: fold(+was.video.bpm) || ANY_BPM, first: +was.video.first || 0 };
    if (was.src === 'file' ? o.file : was.src === 'youtube' && o.video) o.src = was.src;
  } catch {
    // (nothing kept, or nothing sensible: the house band it is)
  }
  return o;
}
const escHtml = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`); // (a video's title, in the crosshair's label: that's markup)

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
// the way out of the lounge from the booth (its archway, and the casino beyond it): you're never
// swung round past it (degrees round from +z, like the floor plan's)
const HALL_END = THREE.MathUtils.radToDeg(Math.atan2(VIP_ROOM.door[0] - VIP.x, VIP_ROOM.door[1] - VIP.z));
const S_G = 3.6; // a bottle girl (heels included)
const S_D = 4.0; // Dave
const WALK = 13; // how fast they walk (hall units a second)
// behind the lounge's own bar, where they come out from, the gap at its end, a step out from it
const BACKSTAGE = new THREE.Vector3(VIP_SERVICE.back[0], 0, VIP_SERVICE.back[1]);
const BAR_END = new THREE.Vector3(VIP_SERVICE.end[0], 0, VIP_SERVICE.end[1]);
const BAR_OUT = new THREE.Vector3(VIP_SERVICE.out[0], 0, VIP_SERVICE.out[1]);
// Dave: from the bull ring, of course (just out of its archway)
const daveIn = () => {
  const w = wingById('rodeo');
  return w ? doorway(w, -3.5) : new THREE.Vector3(HALL.x0 + 3.5, 0, 0);
};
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
/** …as big as fits in w. */
function fitted(g, s, x, y, w, size, { style = '700', color = INK, align = 'left', least = 15 } = {}) {
  do g.font = `${style} ${size}px ${SERIF}`;
  while (g.measureText(s).width > w && --size > least);
  if (g.measureText(s).width > w) {
    while (s.length > 4 && g.measureText(s + '…').width > w) s = s.slice(0, -1);
    s += '…';
  }
  return text(g, s, x, y, g.font, color, align);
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
 * @param sound     the shared sound object (blip, clink, cash, boom, muted)
 * @param music     the band (music.js: book, taste, guest, inHall, start, playing, song, ctx, nextBar)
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
export function createVip({ wheel, route, waiter, sound, music, musicOn, toast, booze, getBalance, spend, onBroke, tab, onDave, onBuy, discount, onGames }) {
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
  tent(BAR_CARD[0], FLOOR + 10.62, BAR_CARD[1], BAR_CARD[2], 1.5);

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
  const right = new THREE.Mesh(pageGeo, new THREE.MeshBasicMaterial({ userData: { shine: 0 }, map: rightTex, toneMapped: false }));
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
  const left = new THREE.Mesh(pageGeo, new THREE.MeshBasicMaterial({ userData: { shine: 0 }, map: leftTex, toneMapped: false }));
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
  let outfit = 'sequin';
  // 🎵 the DJ's slip: what's been asked for (src: 'house', 'youtube' or 'file', and which), and which of
  // the three lists the left page is showing
  const ask = recall();
  let list3 = ask.src;
  const own = new OwnSong(sound); // 💿
  let ytText = ''; // what's written on the YouTube line
  let ytDown = false; // (it couldn't be reached just now)
  const keep = () => {
    try {
      const ids = Object.keys(ask.beats);
      for (const id of ids.slice(0, Math.max(0, ids.length - 40))) delete ask.beats[id];
      localStorage.setItem(KEPT, JSON.stringify(ask));
    } catch {
      // (no room, or not allowed: he'll have forgotten by tomorrow)
    }
  };
  const videoName = (v) => v.title || `youtu.be/${v.id}`;
  /** What's been picked: { ok, name, more } (not ok: why there's nothing to pop to yet). */
  function picked() {
    if (ask.src === 'youtube') return { ok: true, name: `📺 ${videoName(ask.video)}`, more: `YouTube, on the big screen · ${Math.round(ask.video.bpm)} BPM` };
    if (ask.src === 'file') {
      if (own.state === 'none') return { ok: false, name: `💿 ${ask.file}`, more: 'Hand it to the DJ again (left page)', why: '💿 The DJ gave your file back. Pick it again, or pick another song.' };
      if (own.state === 'bad') return { ok: false, name: `💿 ${own.name}`, more: own.why, why: `💿 ${own.why}. Pick another song.` };
      return { ok: true, name: `💿 ${own.name}`, more: own.buffer ? `${clock(own.duration)} · ${own.state === 'ready' ? Math.round(own.grid.bpm) + ' BPM' : 'finding the beat…'}` : 'putting it on the decks…' };
    }
    const t = tuneOf(ask.tune);
    return { ok: true, name: `${t.emoji} ${t.name}`, more: `the house band · ${t.kind} · ${t.bpm} BPM` };
  }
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
    if (it.crew) text(g, `💃 ×${it.crew} bottle girls · 🎵 your song · 🛋️ the VIP booth`, 124, y + 108, `700 20px ${SERIF}`, '#9a6a1c');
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

  // ---------- 🎵 the DJ's list ----------
  /** The left page while you're filling in the slip: the band's tunes, YouTube, or your own file. */
  function drawSongs() {
    const g = lg;
    const list = (boxes.left = []);
    parchment(g);
    text(g, 'What do they dance to?', PW / 2, 100, `italic 700 46px ${SERIF}`, WINE, 'center');
    [['house', '🎹 House band'], ['youtube', '📺 YouTube'], ['file', '💿 Your file']].forEach(([id, s], i) => {
      const on = id === list3;
      button3d(g, list, 50 + i * 226, 126, 216, 58, s, 'list', id, s, { size: 24, ...(on ? { fill: '#c99a3a', ink: '#2a1606' } : {}) });
    });
    const lit = (y, h, x = 48, w = 672) => {
      g.fillStyle = 'rgba(217,171,82,0.3)';
      g.fillRect(x, y, w, h);
    };
    if (list3 === 'house') {
      SONGS.forEach((s, i) => {
        const y = 206 + i * 86;
        const on = ask.src === 'house' && s.id === ask.tune;
        if (on) lit(y, 80);
        text(g, s.emoji, 64, y + 52, '40px serif', '#000');
        fitted(g, (on ? '✓ ' : '') + s.name, 126, y + 38, 440, 29);
        text(g, s.kind, 126, y + 66, `italic 21px ${SERIF}`, '#4a3622');
        text(g, `${s.bpm} BPM`, 704, y + 48, `700 24px ${SERIF}`, WINE, 'right');
        list.push({ x: 44, y, w: 680, h: 80, act: 'tune', id: s.id, label: `${s.emoji} <b>${s.name}</b> · ${s.kind}` });
      });
      text(g, musicOn() ? 'Point at one, and the band gives you a taste.' : '(your music is off: 📱 Settings puts it back on)', PW / 2, 936, `italic 23px ${SERIF}`, '#6b5a48', 'center');
    } else if (list3 === 'youtube') {
      // the line to write on
      const on = writing === 'link';
      g.fillStyle = on ? '#fffaf0' : 'rgba(255,250,235,0.65)';
      g.fillRect(52, 204, 664, 64);
      g.strokeStyle = on ? WINE : 'rgba(43,26,12,0.5)';
      g.lineWidth = on ? 4 : 2;
      g.strokeRect(52, 204, 664, 64);
      if (ytText || on) {
        // (the end of it, if it's long: that's the bit you're writing)
        let s = ytText;
        g.font = `26px ${SERIF}`;
        while (g.measureText(s).width > 620) s = s.slice(1);
        const w = text(g, s, 68, 245, `26px ${SERIF}`);
        if (on) {
          g.fillStyle = WINE;
          g.fillRect(70 + w, 218, 3, 36);
        }
      } else text(g, 'Paste a link, or write what to look for', 68, 245, `italic 25px ${SERIF}`, '#7a6a58');
      list.push({ x: 52, y: 204, w: 664, h: 64, act: 'write', id: 'link', label: '✍️ <b>A YouTube link, or a song to look for</b> · click, then write (or Ctrl+V)' });
      const link = parseYouTube(ytText);
      if (ytText.trim() && !link) button3d(g, list, 52, 278, 664, 50, '🔎 Look for it on YouTube (a new tab)', 'search', '', '🔎 <b>Look for it on YouTube</b> · opens a new tab. Copy the link of the one you like, and paste it here', { size: 23 });
      else text(g, link ? '✓ That\'s a video. The DJ has it.' : 'It plays on the big screen over the bar.', PW / 2, 312, `italic 23px ${SERIF}`, link ? '#2c6a2c' : '#4a3622', 'center');
      header(g, 'The DJ knows these', 368);
      PRESETS.forEach((v, i) => {
        const wide = i === PRESETS.length - 1;
        const x = wide ? 216 : 48 + (i % 2) * 340;
        const y = 388 + (i >> 1) * 76;
        const sel = ask.src === 'youtube' && ask.video.id === v.id;
        if (sel) lit(y, 70, x, 332);
        fitted(g, (sel ? '✓ ' : '') + v.name, x + 14, y + 32, 304, 25);
        fitted(g, `${v.by} · ${v.bpm} BPM`, x + 14, y + 58, 304, 20, { style: 'italic', color: '#4a3622' });
        list.push({ x, y, w: 332, h: 70, act: 'video', id: v.id, label: `📺 <b>${v.name}</b> · ${v.by}` });
      });
      if (ytDown) text(g, "📡 YouTube can't be reached from here right now.", PW / 2, 800, `700 23px ${SERIF}`, WINE, 'center');
      else if (ask.src === 'youtube') fitted(g, `✓ ${videoName(ask.video)}`, PW / 2, 800, 640, 25, { align: 'center' });
      if (ask.src === 'youtube') {
        const b = writing === 'bpm' ? `${bpmText}|` : Math.round(ask.video.bpm);
        button3d(g, list, 84, 822, 60, 60, '−', 'bpm', -1, '🥁 A bit slower', { size: 34 });
        button3d(g, list, 154, 822, 460, 60, `🥁 ${b} BPM`, 'write', 'bpm', '🥁 <b>How fast it goes</b> · click, then type it. Or tap M along with it at the party', { size: 28, ...(writing === 'bpm' ? { fill: '#fffaf0', ink: WINE } : {}) });
        button3d(g, list, 624, 822, 60, 60, '+', 'bpm', 1, '🥁 A bit faster', { size: 34 });
      }
      text(g, 'No idea? Tap M to the beat once it plays,', PW / 2, 918, `italic 22px ${SERIF}`, '#6b5a48', 'center');
      text(g, 'and the girls fall in with you.', PW / 2, 946, `italic 22px ${SERIF}`, '#6b5a48', 'center');
    } else {
      button3d(g, list, 84, 220, 600, 92, '💿 Pick a song off your computer', 'file', '', '💿 <b>Pick a song</b> off your computer (mp3, m4a, ogg, wav, flac…)', { size: 30 });
      text(g, "It's played right here. Nobody gets a copy:", PW / 2, 356, `italic 23px ${SERIF}`, '#4a3622', 'center');
      text(g, 'it never leaves your computer.', PW / 2, 386, `italic 23px ${SERIF}`, '#4a3622', 'center');
      const have = own.state !== 'none';
      if (have || ask.file) {
        const sel = ask.src === 'file';
        if (sel) lit(430, 130);
        fitted(g, (sel && have ? '✓ ' : '') + (have ? own.name : ask.file), PW / 2, 482, 630, 34, { align: 'center' });
        const p = own.state === 'bad' ? own.why
          : own.state === 'reading' ? 'putting it on the decks…'
            : own.state === 'listening' ? `${clock(own.duration)} · finding the beat…`
              : have ? `${clock(own.duration)} · ${own.grid.bpm.toFixed(1).replace('.0', '')} BPM${own.found ? '' : ' (a guess: tap M at the party)'}`
                : 'The DJ gave it back last time. Pick it again.';
        fitted(g, p, PW / 2, 530, 630, 25, { style: 'italic', align: 'center', color: own.state === 'bad' ? WINE : '#4a3622' });
        list.push({ x: 48, y: 430, w: 672, h: 130, act: have ? 'mine' : 'file', id: '', label: `💿 <b>${escHtml(have ? own.name : ask.file)}</b>` });
        if (own.state === 'ready') {
          text(g, 'Are they dancing too fast, or half asleep?', PW / 2, 620, `italic 23px ${SERIF}`, '#4a3622', 'center');
          button3d(g, list, 134, 644, 240, 60, '🐢 half as fast', 'retime', 0.5, '🐢 Half as many steps to it', { size: 25 });
          button3d(g, list, 394, 644, 240, 60, '🐇 twice as fast', 'retime', 2, '🐇 Twice as many steps to it', { size: 25 });
        }
      }
      if (!musicOn()) text(g, '(your music is off: 📱 Settings puts it back on)', PW / 2, 936, `italic 22px ${SERIF}`, '#6b5a48', 'center');
    }
    shownLeft = 'slip';
    leftTex.needsUpdate = true;
  }

  // ✍️ writing on the page: the letters go to a text box nobody sees (so pasting, a phone's keyboard and
  // every alphabet there is all work), and the page shows what's in it
  let writing = null; // 'link', 'bpm', or not
  let bpmText = '';
  const pen = document.createElement('input');
  pen.type = 'text';
  pen.className = 'vip-pen';
  pen.maxLength = 300;
  pen.autocomplete = 'off';
  pen.spellcheck = false;
  pen.tabIndex = -1;
  pen.setAttribute('aria-label', "The DJ's slip: a YouTube link, or a song to look for");
  document.body.appendChild(pen);
  function write(what) {
    writing = what;
    bpmText = '';
    pen.inputMode = what === 'bpm' ? 'numeric' : 'text';
    pen.value = what === 'bpm' ? '' : ytText;
    pen.focus({ preventScroll: true });
    redraw('left');
  }
  function penDown() {
    if (!writing) return;
    writing = null;
    pen.blur();
    if (M.page === 'slip') redraw('left');
  }
  function wrote() {
    if (M.page === 'slip') redraw('left'); // (the page you're writing on goes first)
    if (writing === 'bpm') {
      bpmText = pen.value = pen.value.replace(/\D/g, '').slice(0, 3);
      if (+bpmText >= 40 && +bpmText <= 240) setTempo(+bpmText);
    } else if (writing === 'link') {
      ytText = pen.value;
      const v = parseYouTube(ytText);
      if (v) askVideo(v);
    }
  }
  pen.addEventListener('input', wrote);
  pen.addEventListener('blur', penDown);
  for (const type of ['keydown', 'keyup', 'keypress']) {
    pen.addEventListener(type, (e) => {
      e.stopPropagation(); // (you're writing: W isn't a step forward)
      if (type !== 'keydown' || (e.code !== 'Escape' && e.key !== 'Enter')) return;
      escAt = performance.now();
      const look = e.key === 'Enter' && writing === 'link' && ytText.trim() && !parseYouTube(ytText);
      penDown();
      if (look) search();
    });
  }
  // (pasted without clicking the line first: that's where it goes all the same)
  document.addEventListener('paste', (e) => {
    if (!M.open || M.page !== 'slip' || list3 !== 'youtube' || e.target === pen || /INPUT|TEXTAREA/.test(document.activeElement?.tagName)) return;
    const s = e.clipboardData?.getData('text')?.trim();
    if (!s) return;
    ytText = s.slice(0, 300);
    redraw('left');
    const v = parseYouTube(ytText);
    if (v) askVideo(v);
  });

  /** That video. What's known about it (its name, its tempo) comes along. */
  function askVideo(v) {
    const known = PRESETS.find((p) => p.id === v.id);
    const b = ask.beats[v.id];
    const same = ask.video?.id === v.id;
    ask.video = {
      id: v.id,
      start: v.start ?? 0,
      title: known ? `${known.by} – ${known.name}` : same ? ask.video.title : '',
      bpm: fold(+v.bpm) || b?.bpm || known?.bpm || ANY_BPM,
      first: b?.first ?? 0,
    };
    ask.src = 'youtube';
    keep();
    // (the player's fetched now, so it's there when the bottle pops)
    loadYouTube().then(
      () => (ytDown = false),
      () => {
        ytDown = true;
        if (M.page === 'slip') redraw('left');
      }
    );
    if (M.page === 'slip') redraw('right');
  }
  function setTempo(bpm, first = ask.video.first) {
    bpm = fold(bpm);
    if (!bpm || !ask.video) return;
    ask.video.bpm = bpm;
    ask.video.first = first;
    delete ask.beats[ask.video.id]; // (the newest last: the oldest are forgotten first)
    ask.beats[ask.video.id] = { bpm, first };
    keep();
    if (M.page === 'slip') redraw('right');
  }
  function search() {
    const s = ytText.trim();
    if (!s) return;
    window.open(searchUrl(s), '_blank', 'noopener');
    toast('🔎 Copy the link of the one you like, come back, and paste it here (Ctrl+V).');
  }
  // 💿 the file: the computer's own window to pick it in, then straight to the DJ
  const drawer = document.createElement('input');
  drawer.type = 'file';
  drawer.accept = 'audio/*,.mp3,.m4a,.aac,.ogg,.oga,.opus,.wav,.flac,.webm';
  drawer.hidden = true;
  document.body.appendChild(drawer);
  let rummaging = false; // (its Esc isn't ours)
  const rummaged = () => setTimeout(() => (rummaging = false), 400);
  drawer.addEventListener('cancel', rummaged);
  drawer.addEventListener('change', () => {
    rummaged();
    const f = drawer.files[0];
    drawer.value = '';
    if (f) askFile(f);
  });
  function askFile(f) {
    ask.src = 'file';
    const job = own.load(f, () => {
      if (own.state !== 'bad') ask.file = own.name.slice(0, 120);
      if (own.state === 'reading') keep();
      if (M.page === 'slip') redraw('left', 'right');
    });
    return job;
  }

  /** The left page: what's at the bar (on your tab). */
  function drawLeft() {
    if (M.page === 'slip' && order) return drawSongs();
    const g = lg;
    const list = (boxes.left = []);
    parchment(g);
    text(g, 'Carte des Boissons', PW / 2, 108, `italic 700 52px ${SERIF}`, WINE, 'center');
    text(g, tab ? 'Bar drinks go on your tab 🧾. The waiter brings them.' : 'The waiter brings them. Eventually.', PW / 2, 156, `italic 22px ${SERIF}`, INK, 'center');
    text(g, "Bottles are paid up front. We've met people like you.", PW / 2, 186, `italic 22px ${SERIF}`, INK, 'center');
    header(g, '🍸 At the bar', 246);
    MENU[0].items.forEach((it, i) => itemRow(g, list, it, 268 + i * 98, 94));
    if (onGames) button3d(g, list, 84, 878, 600, 74, '🍺 Bar games · beer pong vs Dave', 'games', '', '🍺 <b>Bar games</b> · beer pong vs Dave in the back room');
    shownLeft = 'menu';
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
      header(g, 'They dance to', y + 26);
      const p = picked();
      fitted(g, p.name, PW / 2, y + 92, 640, 36, { align: 'center' });
      fitted(g, p.more, PW / 2, y + 130, 640, 24, { style: 'italic', align: 'center', color: p.ok ? '#4a3622' : WINE });
      text(g, '← any song you like, on the left page', PW / 2, y + 176, `italic 21px ${SERIF}`, '#6b5a48', 'center');
      if (!musicOn()) text(g, '(your music is off: they dance to it in their heads)', PW / 2, y + 208, `italic 20px ${SERIF}`, '#6b5a48', 'center');
      const total = order.price + extra();
      button3d(g, list, 84, PH - 236, 600, 96, `🍾 Pop it! ${money(total)}`, 'pop', '', `🍾 <b>Pop it!</b> · ${money(total)}, paid now · off to the VIP booth`, { fill: '#c99a3a', ink: '#2a1606', size: 38 });
      button3d(g, list, 164, PH - 120, 440, 60, '← back to the menu', 'back', '', '← back to the menu', { size: 24 });
    } else {
      header(g, '🍾 Bottle service', 104);
      MENU[1].items.forEach((it, i) => itemRow(g, list, it, 128 + i * 162, 150));
      text(g, 'Bottles are paid up front, and never go on the tab.', PW / 2, 812, `italic 21px ${SERIF}`, INK, 'center');
      text(g, '$2,500 and up: bottle girls, sparklers, any song you like and the VIP booth.', PW / 2, 842, `italic 21px ${SERIF}`, INK, 'center');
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
  let shownLeft = '';
  const pageKey = () => ITEMS.map((it) => priceOf(it) + (priceOf(it) > getBalance() ? '!' : '')).join() + (tab ? 't' : '') + (musicOn() ? 'm' : '');
  function drawPages() {
    const key = pageKey();
    if (!waiting.length && key === drawn && shownRight === 'menu' && shownLeft === 'menu' && M.page === 'menu') return;
    drawn = key;
    redraw('right', 'left');
  }
  // ✍️ one page a frame: drawing one and sending it to the GPU is most of what a frame can spare, so
  // two at once was a hitch. redraw() puts them in line (the one you're acting on first), and the next
  // frame about to be drawn takes one. It's drawn as things are by then, not as they were when it was
  // asked for; what was on it can't be clicked meanwhile. Shut the menu first, and it keeps till you open it
  const waiting = [];
  function redraw(...pages) {
    if (!M.open) return;
    for (const p of pages) {
      boxes[p] = [];
      if (!waiting.includes(p)) waiting.push(p);
    }
  }
  function nextPage() {
    if (!M.open || !waiting.length) return;
    const p = waiting.shift();
    if (p === 'left') drawLeft();
    else drawRight();
    wheel.renderer.initTexture?.(p === 'left' ? leftTex : rightTex); // (now, even if you're looking away: never both when you look back)
  }
  // …and the slip's lettering, a line or a row at a time on a scrap of paper nobody sees: the first
  // time a letter (or a 🐉) is drawn at a size it has to be made, and that's not for the frame you order on
  function lettering() {
    const p = picked();
    return [
      [[`italic 700 46px ${SERIF}`, 'What do they dance to?'], [`italic 23px ${SERIF}`, 'Point at one, and the band gives you a taste.']],
      [[`700 24px ${SERIF}`, '🎹 House band 📺 YouTube 💿 Your file ← back to the menu']],
      ...SONGS.map((o) => [['40px serif', o.emoji], [`700 29px ${SERIF}`, `✓ ${o.name}`], [`italic 21px ${SERIF}`, o.kind], [`700 24px ${SERIF}`, `${o.bpm} BPM`]]),
      [[`italic 700 50px ${SERIF}`, 'DJ Request'], [`700 32px ${SERIF}`, 'Dress the crew · They dance to']],
      ...ITEMS.filter((it) => it.crew).map((it) => [[`700 28px ${SERIF}`, `${it.emoji} ${it.name} · ${money(it.price)}`]]),
      ...OUTFITS.map((o) => [[`700 27px ${SERIF}`, `✓ ${o.emoji} ${o.name}`], [`italic 20px ${SERIF}`, o.desc], [`700 26px ${SERIF}`, o.price ? '+' + money(o.price) : 'included']]),
      [[`700 36px ${SERIF}`, p.name], [`italic 24px ${SERIF}`, p.more], [`italic 21px ${SERIF}`, '← any song you like, on the left page']],
      [[`700 38px ${SERIF}`, '🍾 Pop it! $0123456789,']],
      ...PRESETS.map((v) => [[`700 25px ${SERIF}`, `✓ ${v.name}`], [`italic 20px ${SERIF}`, `${v.by} · ${v.bpm} BPM`]]),
      [[`700 28px ${SERIF}`, '🥁 0123456789 BPM'], [`700 30px ${SERIF}`, '💿 Pick a song off your computer']],
    ];
  }
  // (the pages are drawn and sent to the GPU while nothing's going on, one at a time, not the first
  // time you open it)
  {
    const r = wheel.renderer;
    const send = (tex) => r.initTexture?.(tex);
    // (you've already got it open? Then it's being drawn as it is)
    const first = (shown, draw, tex) => {
      if (!M.open && !shown()) {
        drawn ||= pageKey();
        draw();
      }
      send(tex);
    };
    const jobs = [
      () => first(() => shownLeft, drawLeft, leftTex),
      () => first(() => shownRight, drawRight, rightTex),
      () => send(crestTex),
      () => send(tentTex),
      // and its shaders, before it's ever in your hands (it's hidden, but compile() goes through it)
      () => void readyInHall([book], 'the menu').catch(() => {}),
      () => {
        const [c, g] = makeCanvas(PW, 64);
        const scrap = texOf(c);
        for (const row of lettering()) {
          jobs.push(() => {
            for (const [font, s] of row) text(g, s, 8, 48, font);
            scrap.needsUpdate = true;
            send(scrap); // (sent, or the browser might never get round to drawing it)
          });
        }
        jobs.push(() => scrap.dispose());
      },
    ];
    const next = () => {
      jobs.shift()();
      if (jobs.length) idle(next);
    };
    idle(next);
  }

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
    penDown();
    M.open = false;
    setHover(null);
    sample(null);
    sound.blip(260, 0.08, 'triangle', 0.08);
  }
  // Esc: off the DJ slip, then the menu goes down. true if it was ours (main.js: then it doesn't get
  // you up off your stool too). The Esc that lets go of the mouse can come twice: once is enough
  let escAt = -1e9;
  function escape() {
    if (rummaging) return true; // (that was the file window's)
    if (!M.open) return false;
    const now = performance.now();
    if (now - escAt < 250) return true;
    escAt = now;
    if (writing) penDown();
    else if (M.page === 'slip') offSlip();
    else closeMenu();
    return true;
  }
  /** Off the DJ's slip, back to the bottles. */
  function offSlip() {
    penDown();
    sample(null);
    M.page = 'menu';
    order = null;
    redraw('right', 'left');
  }
  // 👂 a taste of what you're pointing at (not of everything you brush past on the way down the list)
  let tasting = null; // the tune you're pointing at
  let tasteT = 0;
  let clicked = false; // (picked, not just pointed at: it plays on, wherever you point. A finger doesn't point at all)
  function sample(id, now = false) {
    if (id === tasting && !now) return;
    clicked = now;
    if (id == null && tasting != null) music.taste(null);
    tasting = id;
    tasteT = id == null ? 0 : now ? 0.001 : 0.28;
  }
  function sampleFrame(dt) {
    const h = M.hover;
    if (h?.act === 'tune' && M.open && M.page === 'slip') sample(h.id);
    else if (!clicked) sample(null);
    if (tasteT <= 0 || (tasteT -= dt) > 0) return;
    if (musicOn()) music.taste(tasting, tuneOf(tasting).from);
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
    list3 = ask.src;
    outfit = 'sequin';
    M.page = 'slip';
    redraw('right', 'left');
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
    const what = picked();
    if (!what.ok) return toast(what.why);
    const plus = extra();
    if (!canAfford(order, plus)) return;
    const it = order;
    const cost = it.price + plus;
    order = null;
    spend(cost);
    onBuy?.(cost, true);
    sound.cash();
    closeMenu();
    startParty(it, it.gold ? outfit : 'sequin');
  }

  // ================= 🛋️ the VIP booth, in the corner past the bar =================
  const lounge = new THREE.Group(); // (at the spot you're shown to, on the carpet)
  lounge.position.set(VIP.x, FLOOR, VIP.z);
  scene.add(lounge);
  const velvet = finish('velvet', { color: 0xc8b8c0 }); // (the lounge's own velvet, a shade deeper than its walls)
  const gold = new THREE.MeshStandardMaterial({ color: 0xd9ab52, metalness: 1, roughness: 0.25 });
  // (smoked, not mirrored: any shinier and the ceiling's lights pool on it in a white blob)
  const lacquer = new THREE.MeshStandardMaterial({ color: 0x0d0a0d, roughness: 0.38, metalness: 0.5, envMapIntensity: 0.35 });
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
    const sofa = tileUV(mergeGeometries([slab(sector(2.6, 6.3, from - 3, to + 3), 3.2), slab(sector(5.9, 6.8, from - 3, to + 3), 9.4)]), 'velvet');
    lounge.add(new THREE.Mesh(sofa, velvet));
    castStill(sofa.clone().translate(VIP.x, FLOOR, VIP.z)); // (its shadow: shadows3d.js)
    lounge.add(new THREE.Mesh(slab(sector(5.8, 6.9, from - 3.5, to + 3.5), 0.3, 9.7, 0.08), gold));
    // the side table at your right hand: a brass pedestal, a marble top, the ice bucket (and what's in it)
    const tableGeo = mergeGeometries([
      new THREE.CylinderGeometry(1.1, 1.3, 0.3, 20).translate(side.x, 0.15, side.z),
      new THREE.CylinderGeometry(0.28, 0.28, TOP - 0.5, 10).translate(side.x, (TOP - 0.5) / 2 + 0.2, side.z),
    ]);
    lounge.add(new THREE.Mesh(tableGeo, gold));
    lounge.add(new THREE.Mesh(tileUV(new THREE.CylinderGeometry(1.5, 1.5, 0.35, 28).translate(side.x, TOP - 0.17, side.z), 'marble'), finish('marble')));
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
  // 🥁 a little drum pad at the front of the table, out for a song of your own: tap the beat on it (or M)
  const pad = new THREE.Group();
  pad.position.copy(side).addScaledVector(toTable, -0.98).setY(TOP);
  pad.visible = false;
  lounge.add(pad);
  // 📺 the big screen, over the bar's shelves (just under the neon, seen from the sofa)
  const screen = createVipScreen({ wheel, parent: lounge, gold, at: new THREE.Vector3((VIP_ROOM.bar.x0 + VIP_ROOM.bar.x1) / 2 - VIP.x, 24.8, VIP_SERVICE.face - 2.2 - VIP.z) });
  const tube = new Tube(screen.host);
  // (the lounge's one neon, 🍾 BOTTLE SERVICE, is up on the back wall over its bar: hall3d.js. Nothing
  // hangs in front of it, so from the sofa you read all of it over the dancers' heads)
  const led = new THREE.Mesh(new THREE.RingGeometry(VIP.r, VIP.r + 0.32, 80).rotateX(-Math.PI / 2).translate(mid.x, 0.09, mid.z), new THREE.MeshBasicMaterial({ color: 0xff3da0, toneMapped: false }));
  lounge.add(led);
  pad.add(new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.44, 0.16, 24).translate(0, 0.08, 0), lacquer));
  const skin = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.05, 24).translate(0, 0.18, 0), led.material); // (it flashes with the floor)
  pad.add(skin);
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
    const look = { sex: 'f', skin: L.skin, hair: L.hair, hairColor: L.hairColor, facial: 'none', face: i % 2 ? 'smirk' : 'grin', top: 'tank', shirt: L.dress, pants: L.skin, shoes: '#111111', build: 'slim' };
    const real = ready();
    const a = buildAvatar(look, real ? { dress: DRESS.sequin } : {});
    const torso = a.body.children[0];
    const dressMat = torso.material; // (the chunky ones', when the real people didn't load)
    const skinMat = new THREE.MeshStandardMaterial({ color: L.skin, roughness: 0.65 });
    const shade = new THREE.MeshStandardMaterial({ color: new THREE.Color(L.dress).multiplyScalar(0.75), roughness: 0.35, metalness: 0.2 });
    const part = (geo, mat, y, sz = 0.66) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.y = y;
      m.scale.z = sz;
      a.body.add(m);
      return m;
    };
    const parts = real ? {} : {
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
    if (!real) {
      a.head.add(shades);
      parts.bikini.push(shades);
    }
    // the bottle, held up high, and its sparkler (in the body's frame: it stays upright, arm or no arm)
    const bottle = new THREE.Group();
    const glassMat = new THREE.MeshStandardMaterial({ color: 0x1f4d2c, metalness: 0.4, roughness: 0.25 });
    bottle.userData.grip = 0.42; // (by the neck: hands3d.js)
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
    a.armL.grip = true;
    return { a, look, torso, dressMat, skinMat, parts, bottle, glassMat, spark, shoulder, state: 'gone', path: [], k: 0, delay: 0, spot: new THREE.Vector3(), yaw: 0 };
  }
  function buildDave() {
    const a = buildAvatar({ skin: '#f1c27d', hair: 'spiky', hairColor: '#6b4423', facial: 'stubble', face: 'sozzled', top: 'tshirt', shirt: '#dce8f6', pants: '#2d3340', shoes: '#5a3418', hat: 'davetie', held: 'beer', build: 'big' });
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
      // (the hidden ones too, a shader at a time, in the one line for the GPU: compile.js. A party that's
      // waiting for them goes first)
      readyInHall([people, lounge, book], 'the crew', () => (party ? 3 : 1))
        .catch(() => {})
        .then(() => {
          warmed = true;
          // …and their pictures (faces, prints) sent to the GPU, one an idle moment: the first frame
          // they walk out from behind the bar has nothing left to upload but the shapes
          const maps = new Set();
          people.traverse((o) => o.material && [o.material].flat().forEach((m) => m.map && maps.add(m.map)));
          const left = [...maps];
          if (!party) nowPlaying({ src: 'house', tune: tuneOf(ask.tune) }); // (its lettering, drawn the once before it's needed)
          screen.warm();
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
    // (once the GPU says a shader's done somebody has to ask it about it: compile.js does, in a quiet
    // moment, when there's nothing else in hand. And all of this stands in its line, one at a time)
    const ric = window.requestIdleCallback;
    const later = (fn) => (ric ? ric(fn, { timeout: 4000 }) : setTimeout(fn, 200));
    let rounds = 0;
    const step = (dl) => {
      const rank = party ? 2 : 1; // (you're being walked past them)
      if (todo.length && !(myTurn(todo, rank) && roomToMake(rank))) return void setTimeout(() => later(step), 60);
      const until = performance.now() + Math.min(6, dl?.timeRemaining?.() ?? 6);
      const reset = r.info.autoReset;
      const planes = r.clippingPlanes;
      const target = r.getRenderTarget();
      let as; // whose setup the renderer has right now (undefined: nobody's yet)
      try {
        r.info.autoReset = false; // (the casino's draw counts stand)
        if (target) r.setRenderTarget(null);
        while (todo.length && performance.now() < until && roomToMake(rank)) {
          const [o, w] = todo.shift();
          if (w && !w.room?.scene) continue; // (put away meanwhile)
          // an empty draw first: the renderer's set up as that place is drawn (its clipping planes
          // are part of every shader in there)
          if (as !== w) {
            as = w;
            r.clippingPlanes = w ? w.planes : NONE;
            r.render(blank, w ? w.rc : wheel.camera);
          }
          r.compile(few([o]), w ? w.rc : wheel.camera, w ? w.room.scene : scene); // (just this: what hangs off it has its own go)
        }
        if (as !== undefined) handedOver(r);
      } catch {
        // (not ours to fix here: it'll compile the old way, when it's drawn)
      } finally {
        r.clippingPlanes = planes;
        if (target) r.setRenderTarget(target);
        r.info.autoReset = reset;
      }
      if (todo.length) return later(step);
      leaveLine(todo);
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
  /** What a girl looks like in that outfit (sewn the first time she wears it, kept in her wardrobe). */
  function sewn(g, id) {
    return ((g.wardrobe ??= { sequin: { ...g.a, mesh: { geometry: g.a.mesh.geometry }, person: { ...g.a.person } } })[id] ??= buildAvatar({ ...g.look, glasses: id === 'bikini' ? 'aviators' : null }, { dress: DRESS[id] }));
  }
  function dress(g, isGold, outfitId) {
    if (g.a.person) change(g.a, sewn(g, outfitId));
    for (const [id, list] of Object.entries(g.parts)) for (const m of list) m.visible = id === outfitId;
    if (!g.a.person) {
      g.torso.material = outfitId === 'bikini' ? g.skinMat : g.dressMat;
      g.dressMat.metalness = outfitId === 'sequin' ? 0.55 : 0.12;
      g.dressMat.roughness = outfitId === 'sequin' ? 0.3 : 0.4;
    }
    g.glassMat.color.set(isGold ? 0xe8c35a : 0x1f4d2c);
    g.glassMat.metalness = isGold ? 0.9 : 0.4;
    g.bottle.visible = true;
  }

  const pv = new THREE.Vector3();
  // ---------- speech bubbles (the waiter's kind) ----------
  const bubbles = [0, 1].map(() => {
    const bb = { who: null, h: 0 };
    bb.talk = speech((v) => {
      if (here() && !sittingIn()) return false;
      bb.who.getWorldPosition(v);
      v.y += bb.h;
      return v.distanceTo(wheel.camera.position) < 110;
    });
    return bb;
  });
  function say(b, who, h, s) {
    Object.assign(bubbles[b], { who, h }).talk.say(s, 2.8);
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

  // ---------- 🎵 the song ----------
  /** What the big screen says about it. */
  function nowPlaying(p) {
    if (p.src === 'house') screen.say('The house band plays', `${p.tune.emoji} ${p.tune.name}`, `${p.tune.kind} · ${p.tune.bpm} BPM`);
    else if (p.src === 'file') screen.say('💿 By request', own.name, own.buffer ? clock(own.duration) : 'putting it on the decks…');
    else screen.say('📺 By request', videoName(p.video), 'any second now…');
  }
  /** On it goes: the band strikes up, or sits down and lets yours play. */
  function strikeUp(p) {
    music.taste(null);
    music.guest = p.src !== 'house';
    // your song's booked whatever happens: with the music off, the band sits this one out, but switch it
    // on halfway through (📱 Settings) and it's your song they strike up, not the lounge's
    music.book(p.src === 'house' ? p.tune.id : null);
    if (musicOn() && !music.playing) music.start();
    p.barAt = null;
    p.until = p.t + (p.src === 'house' ? (PARTY_S[p.it.crew] || 50) * partyTime() : OWN_S);
    p.bpm = p.src === 'house' ? p.tune.bpm : p.src === 'youtube' ? p.video.bpm : ANY_BPM;
    p.taps = new Taps();
    p.vol = -1;
    pad.visible = p.src !== 'house';
    nowPlaying(p);
    screen.roll(true);
    if (p.src !== 'youtube') return;
    tube.volume(0);
    tube.play(p.video, {
      onFail: (why) => fallBack(p, why),
      onEnd: () => party === p && songDone(p),
      onTitle: (s) => {
        if (ask.video?.id !== p.video.id) return;
        ask.video.title = p.video.title = s.slice(0, 120);
        keep();
      },
    });
  }
  /** It isn't happening (no YouTube, a file that won't play): the house band to the rescue. */
  function fallBack(p, why) {
    if (party !== p || p.ended || p.src === 'house') return;
    if (p.src === 'youtube') ytDown = /reached/.test(why);
    hushSong();
    p.src = 'house';
    strikeUp(p);
    screen.say('📺 No signal', why, `the house band has this: ${p.tune.emoji} ${p.tune.name}`, true);
    p.signAt = p.t + 9;
    const lead = crew.find((g) => g.state === 'dance');
    if (lead) say(0, lead.a.head, 0.9 * S_G, 'No signal, babe. The band has got this 🎺');
    else toast(`📺 ${why}. The house band steps in with ${p.tune.name}.`);
  }
  function hushSong() {
    tube.stop();
    own.stop();
    screen.video(false);
    pad.visible = false;
  }
  /** That was the song. Party over, unless you're the 🪩 Life of it: then there's an encore, half as long
   *  again. (Your own file from the top; a video's hard to get back, so the band takes that one. When it's
   *  the band's own party they just play longer in the first place.) */
  function songDone(p) {
    const more = p.src === 'house' || p.encore ? 0 : partyTime() - 1;
    if (more <= 0) return endParty();
    p.encore = true;
    const secs = p.t * more;
    if (p.src === 'file' && own.buffer) {
      if (own.over) own.play(music.ducker ?? sound.bus()), (p.vol = -1);
    } else {
      hushSong();
      p.src = 'house';
      strikeUp(p);
    }
    p.until = p.t + secs;
    const lead = crew.find((g) => g.state === 'dance');
    if (lead) say(0, lead.a.head, 0.9 * S_G, 'ENCORE! Nobody goes home yet 🪩');
  }
  /** The party's over: your song off, and the band back to what it was playing. */
  function songOver(p) {
    if (p.songOver) return;
    p.songOver = true;
    hushSong();
    screen.roll(false);
    music.guest = false;
    music.book(null);
  }
  /** Every frame of the party: your song started when it's ready, as loud as it should be, and over when it's over. */
  function songFrame(p, dt) {
    if (p.signAt && p.t > p.signAt) {
      p.signAt = 0;
      nowPlaying(p);
    }
    if (p.src === 'house' || p.songOver) return;
    // (you hear it where you'd hear the band: out in the hall and in here, not in the rooms, and not
    // with the music switched off. The last couple of seconds, it fades)
    const vol = music.inHall ? Math.max(0, 1 - (p.ended ? (p.t - p.endedAt) / 1.6 : 0)) : 0;
    if (p.src === 'file') {
      if (own.playing) {
        p.bpm = own.grid.bpm;
        if (own.over) return songDone(p);
      } else if (p.started) return endParty();
      else if (own.state === 'bad' || own.state === 'none') return fallBack(p, own.why || 'That file has gone missing');
      else if (own.buffer) {
        p.started = true;
        own.play(music.ducker ?? sound.bus(), PARTY_S[p.it.crew] || 50);
        nowPlaying(p);
      }
      if (own.playing && Math.abs(vol - p.vol) > 0.02) own.volume((p.vol = vol), p.ended ? 0.1 : 0.25);
      return;
    }
    tube.tick(dt);
    if (p.src !== 'youtube') return; // (that was the last straw: fallBack)
    p.bpm = p.video.bpm;
    tube.volume(vol * 85);
    screen.video(tube.ready);
    if (tube.state === 'waiting' && !p.nudged) {
      p.nudged = true;
      toast('📺 The browser wants a click first: click the big screen.');
    }
    if (tube.state === 'playing' && !p.tip) {
      p.tip = true;
      if (!ask.beats[p.video.id]) toast('🥁 Tap M to the beat a few times, and the girls fall in with you.');
    }
  }
  /** 👏 One tap, on the pad or on M: after a few, that's the beat. */
  let hitT = 0;
  function tapBeat() {
    const p = party;
    if (!p || p.ended || p.src === 'house') return;
    hitT = 0.12;
    sound.blip(170, 0.06, 'sine', 0.12);
    const t = songTime(p);
    if (t == null) return;
    const found = p.taps.tap(t);
    if (!found) return;
    if (p.src === 'file') {
      own.grid = { bpm: found.bpm, first: found.first, bar: 0, beats: null };
      own.found = own.tapped = true;
    } else {
      Object.assign(p.video, found);
      if (ask.video?.id === p.video.id) setTempo(found.bpm, found.first);
    }
    if (p.taps.count === 4) toast(`🥁 Got it: ${Math.round(found.bpm)} BPM.`);
  }
  // (M, as in music, is the drum's for as long as your song's on. T's your phone, here like anywhere)
  addEventListener(
    'keydown',
    (e) => {
      if (e.code !== 'KeyM' || e.ctrlKey || e.metaKey || e.altKey || !party || party.ended || party.src === 'house') return;
      if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName) || document.querySelector('dialog[open]') || document.body.classList.contains('phone-on')) return;
      e.stopImmediatePropagation();
      if (!e.repeat) tapBeat();
    },
    true
  );

  function startParty(it, outfitId) {
    const n = it.crew;
    party = { it, src: ask.src, tune: tuneOf(ask.tune), video: ask.video && { ...ask.video }, t: 0, beat: 0, barAt: null, barBeat: 0, until: (PARTY_S[n] || 50) * partyTime(), ended: false, endedAt: 0, arrived: false, daveAt: -1, gold: !!it.gold, extraColliders: [], outfitId, crewOut: false };
    // the crew were built (and their shaders compiled) in idle time long ago. Unless you were very
    // quick: then they're still doing their make-up, and come out the moment they're ready
    warmCrew();
    if (warmed) crewOut();
    // 🍺 Dave might turn up. The drunker you are, the likelier.
    if (Math.random() < Math.min(0.75, 0.35 + booze.level() * 0.1)) party.daveAt = 9 + Math.random() * 6;
    strikeUp(party);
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
    } else toast(`🍾 ${it.name}! Your booth's ready in the VIP lounge. The crew's on the way 💃`);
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
      g.a.root.position.set(BACKSTAGE.x, FLOOR + 1.53 * S_G, BACKSTAGE.z);
      g.a.root.rotation.set(0, Math.PI / 2, 0);
    });
  }

  function endParty() {
    if (!party || party.ended) return;
    const p = party;
    p.ended = true;
    p.endedAt = p.t;
    const it = p.it;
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
      dave.path = [...route(flat(dave.a.root.position), daveIn())];
      dave.k = 0;
      dave.state = 'out';
    }
    // and the band goes back to what it was playing
    setTimeout(() => songOver(p), 1800);
  }
  function wrapUp() {
    const hadDave = !!party.daveCame;
    songOver(party);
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
    const DAVE_IN = daveIn();
    d.path = route(DAVE_IN, d.spot);
    d.k = 0;
    d.fallFor = 0;
    d.state = 'in';
    d.line = 3;
    d.a.root.position.set(DAVE_IN.x, FLOOR + 1.53 * S_D, DAVE_IN.z);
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
    if (g.a.person) {
      // (where her hand really is, elbow and all: found as she was last posed, so a frame behind)
      g.bottle.position.set(0, -0.95, 0).applyMatrix4(g.a.armL.g.matrix);
      g.bottle.position.y -= 0.12; // (by the middle of it)
      return;
    }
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
    const tt = party.t * (party.bpm / 60) * 0.71;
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

  // how long after it's played you hear it (a pair of wireless headphones can be a fifth of a second)
  let late = 0;
  function lag() {
    const c = sound.ctx;
    const l = Math.min(0.35, (c && (c.outputLatency || c.baseLatency)) || 0);
    late += (l - late) * (Math.abs(l - late) > 0.05 ? 1 : 0.02);
    return late + 0.02; // (and the wobble in the casino's sound takes a moment too: main.js buildDrunkBus)
  }
  /** How far into your own song you're hearing, seconds (null: it hasn't started). */
  function songTime(p) {
    if (p.src === 'youtube') return tube.at;
    return p.src === 'file' && own.playing ? own.time - lag() : null;
  }
  /** The beat they dance to, counted right through the party: your song's own (its file's been listened to,
   *  or you've tapped it), or off the band's own bar lines when it's playing their song, a clock if not. (The band only tells us its latest bar line, and that moves on
   *  every bar: so we keep count of which beat it was, or nobody would ever get to eight.) */
  function beatNow(dt) {
    const p = party;
    const bps = p.bpm / 60;
    if (p.src !== 'house') {
      const t = songTime(p);
      if (t == null) return (p.beat += dt * bps);
      const b = p.src === 'file' ? own.beat(t) : (t - p.video.first) * bps;
      // (the four-count nearest to where they'd got to: a new tempo, or a jump, never sends them spinning)
      return (p.beat = b + Math.round((p.beat - b) / 4) * 4);
    }
    const line = music.playing && music.ctx && music.song === p.tune.id ? music.nextBar : null;
    if (line == null) {
      p.barAt = null;
      return (p.beat += dt * bps);
    }
    const now = music.ctx.currentTime - lag();
    if (line !== p.barAt) {
      // a new bar line: the four-count nearest to where they'd got to (the band's just come in, or
      // come back from another room? They fall in with it)
      const due = p.barAt == null ? p.beat + (line - now) * bps : p.barBeat + (line - p.barAt) * bps;
      p.barBeat = Math.round(due / 4) * 4;
      p.barAt = line;
    }
    return (p.beat = p.barBeat + (now - line) * bps);
  }

  function partyFrame(dt) {
    const p = party;
    p.t += dt;
    songFrame(p, dt);
    const b = beatNow(dt);
    screen.tick(dt, b);
    if (!p.ended) dance(b); // (🪩 the card: and the whole hall with them)
    if (hitT > 0) hitT -= dt;
    skin.position.y = hitT > 0 ? -0.04 : 0;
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
        if (stepPath(g, g.a, dt, WALK, FLOOR + 1.53 * S_G)) {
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
        if (stepPath(g, g.a, dt, WALK * 1.1, FLOOR + 1.53 * S_G)) {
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
          const there = stepPath(dave, a, dt, WALK * 0.7, FLOOR + 1.53 * S_D);
          if (there && dave.state === 'in') dave.state = 'dance';
          else if (there) {
            dave.state = 'gone';
            a.root.visible = false;
          } else out++;
        } else {
          a.root.position.y = FLOOR + 1.53 * S_D;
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
    if (!p.ended && p.t > p.until) songDone(p);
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

  /** Your hands, either side of it. */
  function holdMenu() {
    const c = Math.cos(book.rotation.y), s = Math.sin(book.rotation.y);
    for (const side of [1, -1]) {
      const turn = (x, y, z) => [x * side * c + z * s, y, z * c - x * side * s];
      book.updateWorldMatrix(true, false);
      const at = book.localToWorld(new THREE.Vector3(side * (PAGE_W + 0.25), -0.75, 0.1));
      hands()?.rest(side > 0 ? 'right' : 'left', { at, point: turn(-0.3, 0.9, -0.45), palm: turn(-0.9, 0, -0.35), elbow: [0.6, -1, 0], fingers: [0.55, 0.6, 0.65, 0.7, 0.3] }, { world: true, rate: 12 });
    }
  }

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
      if (M.open) holdMenu();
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
    sampleFrame(dt);
    nextPage();
    if (party) partyFrame(dt);
    else {
      ball.rotation.y += dt * 0.08;
      if (screen.down) screen.tick(dt, 0);
    }
  });

  // ================= what the crosshair's on =================
  const hitList = [];
  function clickables() {
    hitList.length = 0;
    // (in a room off the hall, only the menu in your hands: the hall's things are through its walls)
    if (!here()) {
      for (const t of tents) hitList.push(t);
      hitList.push(bucket);
      if (pad.visible) hitList.push(pad);
      if (party && tube.state === 'waiting') hitList.push(screen.mesh);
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
    const far = o === bucket || o.parent === bucket || o.parent === pad ? 20 : tents.includes(o) ? 28 : o === screen.mesh ? 90 : 40;
    return hit.distance <= far ? hit.distance : Infinity;
  }
  function pickAt(ray) {
    if (!clickables().length) return null;
    const hit = ray.intersectObjects(hitList, true)[0];
    if (!hit) return null;
    const o = hit.object;
    if (o === screen.mesh) return hit.distance > 90 ? null : { vip: true, act: 'kick', distance: hit.distance, label: '▶️ <b>The big screen</b> · click to start your video' };
    if (hit.distance > 40) return null;
    if (o.parent === pad) return hit.distance > 20 ? null : { vip: true, act: 'tap', distance: hit.distance, label: `🥁 <b>Tap the beat</b> (or M) · ${Math.round(party?.bpm ?? 0)} BPM` };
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
    // (being written afresh: nothing on it to click this very moment, and what was lit stays lit)
    if (waiting.includes(page)) return { vip: true, act: 'none', distance: hit.distance, label: M.hover?.label ?? '' };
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
      case 'list':
        penDown();
        sample(null);
        list3 = hit.id;
        sound.blip(900, 0.04, 'triangle', 0.07);
        return redraw('left');
      case 'tune':
        ask.src = 'house';
        ask.tune = hit.id;
        keep();
        sample(hit.id, true);
        return redraw('left', 'right');
      case 'video':
        redraw('left'); // (first: it's the page you clicked)
        askVideo(PRESETS.find((v) => v.id === hit.id));
        return sound.blip(1200, 0.04, 'triangle', 0.08);
      case 'write':
        sound.blip(1500, 0.03, 'triangle', 0.05);
        return write(hit.id);
      case 'search':
        return search();
      case 'bpm':
        redraw('left');
        return setTempo(Math.round(ask.video.bpm) + hit.id);
      case 'file':
        rummaging = true;
        // (it can say nothing at all when it's shut without picking: the next click in here means it's gone)
        addEventListener('pointerdown', rummaged, { once: true, capture: true });
        return drawer.click();
      case 'mine':
        ask.src = 'file';
        keep();
        sound.blip(1200, 0.04, 'triangle', 0.08);
        return redraw('left', 'right');
      case 'retime':
        own.retime(hit.id);
        sound.blip(1200, 0.04, 'triangle', 0.08);
        return redraw('left', 'right');
      case 'tap':
        return tapBeat();
      case 'kick':
        return tube.kick();
      case 'outfit':
        outfit = hit.id;
        // (they get changed out the back while you're still paying: one of them a spare moment)
        if (ready()) crew.forEach((g) => idle(() => sewn(g, hit.id)));
        sound.blip(1200, 0.04, 'triangle', 0.08);
        return redraw('right');
      case 'back':
        return offSlip();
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
    /** 🎵 what they'll dance to, from the console: song({ house: 'heavy' }), song({ youtube: link, bpm }),
     *  song({ file: aFile }) (a promise: read, and its beat found), or song() to see what's picked */
    song(o) {
      const now = () => ({ src: ask.src, ...picked(), tune: ask.tune, video: ask.video, file: { name: own.name, state: own.state, why: own.why, grid: own.grid } });
      const done = () => {
        list3 = ask.src;
        if (M.page === 'slip') redraw('left', 'right');
        return now();
      };
      if (!o) return now();
      if (o.file && !party) return askFile(o.file).then(done);
      const v = o.youtube && parseYouTube(o.youtube);
      if (v) askVideo({ ...v, bpm: o.bpm });
      else if (SONGS.some((s) => s.id === o.house)) {
        ask.src = 'house';
        ask.tune = o.house;
        keep();
      }
      return done();
    },
    /** 🥁 the beat they're on right now, and when the next one's played (`next`, on `ctx`'s clock: the
     *  sound's; you hear it `lag` seconds later, and that's when they move) */
    beat() {
      const p = party;
      if (!p) return null;
      const ctx = sound.ctx?.currentTime ?? 0;
      const line = music.song === p.tune.id ? music.nextBar : null;
      const next = p.src === 'file' ? (own.playing ? own.nextBeat() : null)
        : p.src === 'house' && line != null ? line - Math.floor(((line - ctx) * p.bpm) / 60) * (60 / p.bpm) : null;
      return { src: p.src, bpm: p.bpm, beat: p.beat, ctx, next, lag: lag(), at: songTime(p), video: tube.state };
    },
    tap: tapBeat,
    screen,
    isOpen: () => M.open,
    isPartying: () => !!party,
    /** 💥 brawl.js: Dave, while he's crashing your party */
    people: () => (dave && party && dave.state === 'dance' && dave.fallFor <= 0 ? [{ name: 'Dave', root: dave.a.root, k: S_D, hit: (kind) => stumble(kind === 'shot' ? 'OW! It was a JOKE, man 🍺' : 'Hey! HEY! Not the face', kind === 'shot') }] : []),
    refresh: () => M.open && drawPages(),
    dispose: () => [...crew.map((g) => g.a), dave?.a].forEach((a) => a && disposeAvatar(a)),
  };
}
