// 🃏 POWER-UPS. Every level up lays three cards in front of you. Keep one: it's yours for good, and
// the other two are gone. This is the one place the rest of the casino asks about them:
//
//   has('liver')              do you have it?
//   rank('liver')             0–3
//   fx('liver')               its numbers at your rank ({ drinks: 2 }), or null
//   money(50, 'rebate')       what of that $50 it may pay you (all the cards share $500 × level a day):
//                             give the player exactly what comes back
//   allow(20, 'sleeve')       a card that tilts the game: is there room for $20 of it under the cap?
//   every('rebate')           count one: true every 10th/8th/6th time
//   once('rewind')            true if today's (this hour's) is still there, and that was it
//   onPick(fn)                fn({ card, rank }) when you keep one
//   deck()                    the whole deck, for powerups-math.js's rouletteCards(), regrip()…
//
// The cards, the odds and the cap are in powerups-math.js. In here is when: never in the middle of a
// spin, a hand, a ride or a phone call. They wait till you're done, and if something starts anyway
// they step aside and come back after. And what you see: a plain version, three real cards hanging
// in front of your eyes. The real show (powerups3d.js) plugs in with setShow().

import * as THREE from 'three';
import { EYE_H, world, frameHooks, overHooks, here, walkingIn } from './world.js';
import { addProp, hitSphere, later, warm } from './props3d.js';
import { emit } from './events.js';
import { TABLE_Y } from './layout.js';
import { CARDS, RARITIES, NUMERAL, cardById, createDeck, textAt } from './powerups-math.js';

const M = EYE_H / 1.7; // the hall's units in a metre
const MEDAL = 4100; // ms from the level up till its medal's out of your face (flair3d.js)
const GAP = 650; // …and between one draw and the next
const QUIET = 350; // nothing's going on for this long: now
const HEAD = 250; // …and they're painted from this long before they may come up (a level up: right away)

let D = null; // your deck
let E = null; // what main.js lent us: { levels, sound, toast, fp, free, stay, opened, trophyUp }
let show = null;
let state = 'idle'; // idle | open | taking
let hand = null; // what's in front of you: { level, keep, kept, cards: [{ card, rank, had, text, resting }] }
let soonest = 0;
let quietAt = 0;
let hovered = -1;

// ---------- what the casino asks (nothing breaks if it asks before there's a deck) ----------
export const has = (id) => D?.has(id) ?? false;
export const rank = (id) => D?.rank(id) ?? 0;
export const fx = (id) => D?.fx(id) ?? null;
export const money = (amount, id) => D?.money(amount, id) ?? 0;
export const allow = (worth, id) => D?.allow(worth, id) ?? false;
export const capLeft = () => D?.capLeft() ?? 0;
/** A card that pays, and today's cap is reached (it says so on the card). */
export const resting = (id) => D?.resting(id) ?? false;
export const every = (id) => D?.every(id) ?? false;
export const once = (id) => D?.once(id) ?? false;
export const canOnce = (id) => D?.canOnce(id) ?? false;
export const deck = () => D;
/** Draws waiting for you (the one in front of you included). */
export const pending = () => D?.pending() ?? 0;
const early = []; // (asked before the deck was there)
export const onPick = (fn) => (D ? D.onPick(fn) : void early.push(fn));

/** The cards are up: clicks and 1 2 3 are theirs. */
export const isOpen = () => state !== 'idle';
/** The cards are up, or about to be: whatever starts games by itself (AUTO) lets them go first. */
export const holding = () => isOpen() || (!!D && D.due() > 0 && !!E.free());
/** You've picked, and you're still reading the one you kept (AUTO needn't wait for that; a trophy does). */
export const inHand = () => !!show?.inHand?.();

/**
 * You levelled up: three cards, as soon as you've a hand free. True: the show has the level's medal in
 * it, so nobody else needs to do one. tell(): the news, once the cards are out of the way (or in a few
 * seconds anyway, if you're in the middle of something and they have to wait).
 */
export function levelUp(l, tell = null) {
  if (!D) return false;
  D.levelUp(l);
  const ours = !!show?.medal && D.due() > 0 && CARDS.some((c) => !c.secret && rank(c.id) < c.ranks);
  soonest = Math.max(soonest, performance.now() + (ours ? HEAD : MEDAL));
  if (ours && tell) news.push({ tell, by: performance.now() + PATIENCE });
  return ours;
}
const PATIENCE = 6000;
const news = []; // [{ tell, by }]

/** Deal now (level: as if you'd just reached that one). What's on the table already stays there. */
export function draw(level = null) {
  const h = D?.draw(level) ?? null;
  if (h) soonest = 0;
  return h;
}

/** Keep this one. Returns { card, rank, done }, or null if it isn't on the table. */
export function pick(id) {
  if (!D) return null;
  const i = hand && state === 'open' ? hand.cards.findIndex((c) => c.card.id === id) : -1;
  const got = D.pick(id);
  if (!got) return null;
  const { card } = got;
  // (the real show makes its own noise, and puts the card in your hand to read)
  if (i < 0 || !show.tells) {
    const chord = { bronze: [392, 523, 659], silver: [440, 587, 740], gold: [523, 659, 784, 1047], jackpot: [523, 659, 784, 1047, 1319, 1568] }[card.rarity];
    E.sound.boom?.(0.25);
    chord.forEach((f, k) => E.sound.blip(f, 0.22, 'triangle', 0.11, 0.05 + k * 0.08));
    E.toast(`${card.emoji} ${card.name}${card.ranks > 1 ? ' ' + NUMERAL[got.rank] : ''}: ${textAt(card, got.rank)}`);
  }
  emit('powerup', { id: card.id, rank: got.rank, rarity: card.rarity });
  soonest = performance.now() + GAP;
  if (i >= 0) {
    state = 'taking';
    hand.kept.push(id);
    show.take(i, got.done, () => {
      state = 'open';
      if (got.done) putAway();
    });
  }
  return got;
}

/** Another way of showing them: { prepare(hand, now), ready(hand), open(hand), at(x, y), hover(i), hurry(),
 *  settled(), take(i, done, then), hide(), tick(dt), and if it likes warmUp(), fits(), inHand() (you're still
 *  reading the one you kept), tells (it has its own sounds and says it all on the cards) and medal (it starts
 *  with the level's medal) }. plainShow() below is the
 *  one to copy; powerups3d.js is the one you see. */
export function setShow(s) {
  if (state !== 'idle') putAway();
  show = s;
}

const deal = (h) => ({
  ...h,
  cards: h.cards.map((card) => {
    const r = Math.min(card.ranks, rank(card.id) + 1);
    return { card, rank: r, had: rank(card.id), text: textAt(card, r), resting: resting(card.id) };
  }),
});

function putAway() {
  show?.hide();
  document.body.classList.remove('cards-up');
  state = 'idle';
  hand = null;
  hovered = -1;
  quietAt = 0;
}

// ---------- when ----------
let lookAt = 0;
function tick(dt) {
  const now = performance.now();
  if (state !== 'idle') {
    show.tick(dt);
    if (state === 'open') {
      if (now >= lookAt) {
        lookAt = now + 100;
        // (the ball went, the phone's out, the lights went out: they'll be back, the same three)
        // (and a phone turned on its side gets them laid out afresh)
        if (!E.stay() || show.fits?.() === false) return putAway();
      }
      const p = pointer();
      hoverOver(p ? show.at(p.x, p.y) : -1);
    }
    return;
  }
  if (now < lookAt) return;
  lookAt = now + (D.due() ? 30 : 100);
  if (here()?.id === 'secret') D.find(); // (you know about the gun now)
  if (news.length && ((!D.due() && now > soonest) || now > news[0].by)) news.shift().tell();
  if (!D.due() || now < soonest - HEAD || walkingIn()) return;
  const h = D.draw();
  if (!h) return void E.toast('🃏 You have every power-up there is. The casino is out of ideas.');
  if (E.free()) quietAt ||= now;
  else quietAt = 0;
  if (show.broken) show = plainShow(); // (you'll have your cards, whatever went wrong)
  // (painted and sent to the GPU while you finish what you're doing)
  if (!show.ready(h)) return void show.prepare(deal(h), !!quietAt);
  if (now < soonest || !quietAt || now - quietAt < QUIET) return;
  if (E.trophyUp?.()) return; // (🏆 one's in front of you: it gets its moment, and then it's you)
  hand = deal(h);
  state = 'open';
  document.body.classList.add('cards-up'); // (controls.js lists 1–3)
  E.opened?.();
  show.open(hand);
}

function hoverOver(i) {
  if (i === hovered) return;
  hovered = i;
  show.hover(i);
  if (i >= 0 && !show.tells) E.sound.blip(880 + i * 90, 0.03, 'sine', 0.035);
}
/** What the crosshair says about the card you're looking at. */
export function label() {
  const c = hand?.cards[hovered];
  if (!c || show.tells || state !== 'open' || hand.kept.includes(c.card.id)) return '';
  return `${c.card.emoji} <b>${c.card.name}</b> · click to keep it, or ${hovered + 1}`;
}

function choose(i) {
  if (state !== 'open') return;
  if (!show.settled()) return show.hurry(); // (still landing: a click hurries them, it doesn't pick blind)
  const c = hand.cards[i];
  if (c && !hand.kept.includes(c.card.id)) pick(c.card.id);
}

// ---------- 👆 your click, or 1 2 3 ----------
// They're caught on the way down, before the felt, a room's console or somebody's nose gets them.
const pointer = () => {
  const { fp } = E;
  const r = fp.dom.getBoundingClientRect();
  if (fp.locked) return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  return fp.touch ? null : fp.mouse;
};
let pressed = -1;
let ours = false; // this press is the cards': so is everything that comes of it (the click after the pointerup)…
let letGo = 0; // …for a moment
function onPointer(e) {
  if (e.type === 'pointerdown' || (letGo && performance.now() - letGo > 300)) (ours = false), (letGo = 0);
  if (!ours && (!isOpen() || !(e.target === E.fp.dom || e.target?.closest?.('.world-room')))) return;
  if (E.fp.locked && !e.fpCentred && e.target === E.fp.dom) return; // (fpcontrols.js sends it again, from the crosshair)
  if (e.type === 'pointerdown') {
    pressed = e.button === 0 ? show.at(e.clientX, e.clientY) : -1;
    // (a miss with a free mouse or a finger still grabs the mouse, or looks round)
    if (pressed < 0 && !E.fp.locked && e.target === E.fp.dom && show.settled()) return;
    ours = true;
  } else if (!ours && e.target === E.fp.dom && !E.fp.locked) return;
  e.stopImmediatePropagation();
  if (e.cancelable && e.type !== 'pointerdown') e.preventDefault();
  if (e.type !== 'pointerup') return;
  letGo = performance.now();
  if (e.button !== 0) return;
  E.sound.ensure?.();
  const i = show.at(e.clientX, e.clientY);
  if (!show.settled()) show.hurry();
  else if (i >= 0 && i === pressed) choose(i);
  pressed = -1;
}
// (you can still walk, get up, look at your phone and fold the controls away)
const YOURS = /^(Key[WASDTPFB]|Arrow\w+|Shift\w+|Escape|Tab|F\d+|Slash|Minus)$/;
function onKey(e) {
  if (!isOpen() || e.ctrlKey || e.metaKey || e.altKey) return;
  if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName) || document.activeElement?.isContentEditable) return;
  if (document.querySelector('dialog[open]') || document.body.classList.contains('phone-on')) return;
  const n = /^(?:Digit|Numpad)([1-3])$/.exec(e.code);
  if (!n && YOURS.test(e.code)) return;
  // (Space isn't a spin while you're choosing, and 2 isn't a chip)
  e.preventDefault();
  e.stopImmediatePropagation();
  if (e.repeat) return;
  E.sound.ensure?.();
  if (n) choose(n[1] - 1);
  else if (e.code === 'Space' || e.code === 'Enter') show.hurry();
}
// (first in line: this file's read before anything in the casino starts listening)
addEventListener('keydown', onKey, true);

// ---------- 🎬 up it goes ----------
/** Get the show ready behind the curtain (main.js). Resolves when it could go on. */
export const warmUp = () => show?.warmUp?.();

/**
 * @param free()  nothing's got you: the cards may come up
 * @param stay()  they may stay up (looser: somebody talking to you doesn't take them away)
 * @param opened()  they're coming up now
 * @param trophyUp()  there's a trophy in front of you: they come up after it
 */
export function startPowerups({ store, levels, sound, toast, fp, free, stay, opened, trophyUp }) {
  E = { levels, sound, toast, fp, free, stay, opened, trophyUp };
  D = createDeck({ saved: store.get('fr.powerups', null), save: (s) => store.set('fr.powerups', s), level: () => levels.level() });
  for (const fn of early.splice(0)) D.onPick(fn);
  show ??= plainShow();
  for (const type of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click']) addEventListener(type, onPointer, true);
  frameHooks.push(tick);
  // (a draw that was still waiting when you left: let the casino land first)
  soonest = performance.now() + 4000;
  const landed = () => {
    soonest = Math.max(soonest, performance.now() + 2500);
    show.warmUp?.();
    pack();
  };
  let up = false;
  const go = () => up || ((up = true), landed());
  addEventListener('sjr:ready', go, { once: true });
  setTimeout(go, 10000); // (no curtain, or it never said)
  (window.casino ??= {}).powerups = hook();
}

// ---------- 📦 a pack of cards on the edge of your table: the draws from before there were cards ----------
// (a player who's level 30 already is owed a few, but not all at once in the face on the way in)
function pack() {
  if (!D.late()) return;
  later(() => {
    const at = new THREE.Vector3(-10.1, TABLE_Y, 12.3);
    const g = new THREE.Group();
    const [c, x] = canvas(256, 384);
    back(x, 256, 384);
    x.fillStyle = '#2a0610';
    x.beginPath();
    x.arc(128, 192, 62, 0, 7);
    x.fill();
    text(x, String(D.late()), 128, 196, '900 84px Georgia, serif', '#ffd36a');
    const paper = new THREE.MeshStandardMaterial({ color: 0xf3ead6, roughness: 0.7 });
    const top = new THREE.MeshStandardMaterial({ map: texture(c), roughness: 0.45 });
    const box = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.42, 1.65), [paper, paper, top, paper, paper, paper]);
    box.position.y = 0.21;
    box.castShadow = true;
    g.add(box);
    g.position.copy(at);
    g.rotation.y = Math.atan2(-at.x, 17.2 - at.z); // (facing where you stand)
    const mid = at.clone().setY(TABLE_Y + 0.3);
    warm(g).then(() => {
      world().scene.add(g);
      const n = D.late();
      if (!n) return g.removeFromParent();
      E.toast(`🃏 ${n} power-up${n > 1 ? 's' : ''} from the levels you already have: there's a pack of cards on the edge of your table.`);
      const off = addProp({
        pick(ray) {
          const distance = here() ? null : hitSphere(ray, mid, 0.95);
          if (distance == null) return null;
          return {
            distance,
            label: `🃏 <b>${D.late()} power-up${D.late() > 1 ? 's' : ''}</b> · click to pick up the cards`,
            use() {
              if (!D.late()) return;
              D.takeLate();
              soonest = 0;
              off();
              g.removeFromParent();
              for (const m of [paper, top]) m.dispose();
              top.map.dispose();
              box.geometry.dispose();
              [330, 440, 550].forEach((f, i) => E.sound.blip(f, 0.05, 'triangle', 0.09, i * 0.05));
            },
          };
        },
      });
    });
  });
}

// ---------- 🖌️ painting ----------
// (by the CPU: a GPU canvas compiles shaders of its own for the gradients, on the frame you draw them)
function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d', { willReadFrequently: true })];
}
function texture(c) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
function text(x, s, cx, cy, font, color, max = 1e9) {
  x.font = font;
  let size = +/(\d+)px/.exec(font)[1];
  while (x.measureText(s).width > max && size > 14) x.font = font.replace(/\d+px/, `${(size -= 2)}px`);
  x.fillStyle = color;
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.fillText(s, cx, cy);
}
/** Words on as many lines as they need, centred on cy. */
function wrap(x, s, cx, cy, width, line, font, color) {
  x.font = font;
  const lines = [''];
  for (const w of s.split(' ')) {
    const t = lines[lines.length - 1] ? lines[lines.length - 1] + ' ' + w : w;
    if (x.measureText(t).width > width) lines.push(w);
    else lines[lines.length - 1] = t;
  }
  lines.forEach((l, i) => text(x, l, cx, cy + (i - (lines.length - 1) / 2) * line, font, color));
}
// the back: the casino's crimson check and a gold star
function back(x, w, h) {
  const q = w / 8;
  for (let i = 0; i * q < w; i++) for (let j = 0; j * q < h; j++) (x.fillStyle = (i + j) % 2 ? '#7a1230' : '#5a0c24'), x.fillRect(i * q, j * q, q, q);
  x.strokeStyle = '#ffd36a';
  x.lineWidth = w * 0.025;
  x.strokeRect(w * 0.06, w * 0.06, w * 0.88, h - w * 0.12);
  text(x, '★', w / 2, h / 2, `900 ${Math.round(w * 0.42)}px Georgia, serif`, '#ffd36a');
}
const TALL = [512, 768];
const WIDE = [800, 432];
function paintFace(c, i, tall) {
  const [w, h] = tall ? TALL : WIDE;
  const [cv, x] = canvas(w, h);
  const { card } = c;
  const { color, name } = RARITIES[card.rarity];
  const g = x.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#3a1a28');
  g.addColorStop(1, '#170910');
  x.fillStyle = g;
  x.fillRect(0, 0, w, h);
  x.strokeStyle = color;
  x.lineWidth = 10;
  x.beginPath();
  x.roundRect(18, 18, w - 36, h - 36, 26);
  x.stroke();
  // the picture, on a medallion lit in the card's own colour
  const [px, py, pr] = tall ? [w / 2, 226, 128] : [178, h / 2, 118];
  const glow = x.createRadialGradient(px, py, 10, px, py, pr);
  glow.addColorStop(0, color);
  glow.addColorStop(1, 'rgba(0, 0, 0, 0.25)');
  x.fillStyle = glow;
  x.beginPath();
  x.arc(px, py, pr, 0, 7);
  x.fill();
  x.lineWidth = 5;
  x.stroke();
  text(x, card.emoji, px, py + 8, `${Math.round(pr * 1.15)}px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif`, '#fff');
  // the words
  const cx = tall ? w / 2 : 536;
  const room = tall ? w - 84 : 440;
  const ys = tall ? [408, 462, 566, 698] : [92, 142, 236, 362];
  text(x, card.name, cx, ys[0], '900 50px Georgia, serif', '#fff4d6', room);
  text(x, `${name} · ${card.area}`.toUpperCase(), cx, ys[1], '800 24px Inter, system-ui, sans-serif', color, room);
  wrap(x, c.text, cx, ys[2], room, 38, '600 30px Inter, system-ui, sans-serif', '#f0e4d8');
  const foot = c.resting ? "Today's card money is all paid out" : card.ranks > 1 ? (c.had ? `${NUMERAL[c.had]}  →  ${NUMERAL[c.rank]}` : `Rank I of ${NUMERAL[card.ranks]}`) : 'One of a kind';
  text(x, foot, cx, ys[3], '800 26px Inter, system-ui, sans-serif', c.resting ? '#ff9a8a' : '#ffd36a', room);
  // which key it is
  x.fillStyle = color;
  x.beginPath();
  x.arc(62, 62, 27, 0, 7);
  x.fill();
  text(x, String(i + 1), 62, 64, '900 34px Inter, system-ui, sans-serif', '#1c0d14');
  return cv;
}

// ---------- 🎴 the plain show: three cards in front of your eyes ----------
// A little scene of its own, drawn by the casino's one renderer over the casino (world.js overHooks),
// the way flair3d.js does the medals. The cards hang where you were looking when they came: turn your
// head to look at one. (No more than a dozen draws, and nothing's drawn while there's nothing to see.)
const calm = () => document.body.classList.contains('reduce-motion');
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const ease = (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
const W = 0.42; // metres: a card stood up (lying down it's the other way round, near enough)
const H = 0.63;
const DIST = 1.25;

function plainShow() {
  let L = null; // the scene, once it's built
  let ready = false; // …and its shaders are
  let set = null; // the faces that are painted: { key, tall, tex: [], title }
  let jobs = 0; // (faces still being painted belong to the newest set only)
  let T = null; // what's playing: { t, tall, n, k, hover, taking }
  let taken = null;
  const ray = new THREE.Raycaster();
  const at2 = new THREE.Vector2();
  const eul = new THREE.Euler(0, 0, 0, 'YXZ');
  const isTall = () => world().camera.aspect > 0.85;
  const keyOf = (h) => `${h.level}|${h.cards.map((c) => (c.card ?? c).id)}|${isTall()}`;

  function build() {
    const w = world();
    const scene = new THREE.Scene();
    scene.environment = w.scene.environment; // (the hall's own: a new one is a whole new light to bake)
    scene.add(new THREE.HemisphereLight(0xffffff, 0x443333, 1.1));
    const root = new THREE.Group();
    root.rotation.order = 'YXZ';
    scene.add(root);
    const key = new THREE.DirectionalLight(0xfff0d8, 1.7);
    key.position.set(0.4, 0.8, 1.4);
    root.add(key, key.target);
    // a card: a thick gold-edged slab, a face and a back a hair off it
    const slab = (cw, ch) => {
      const r = 0.035;
      const s = new THREE.Shape();
      const [a, b] = [cw / 2, ch / 2];
      s.moveTo(-a + r, -b).lineTo(a - r, -b).absarc(a - r, -b + r, r, -Math.PI / 2, 0);
      s.lineTo(a, b - r).absarc(a - r, b - r, r, 0, Math.PI / 2);
      s.lineTo(-a + r, b).absarc(-a + r, b - r, r, Math.PI / 2, Math.PI);
      s.lineTo(-a, -b + r).absarc(-a + r, -b + r, r, Math.PI, Math.PI * 1.5);
      const body = new THREE.ExtrudeGeometry(s, { depth: 0.012, bevelSize: 0.006, bevelThickness: 0.005, bevelSegments: 3, curveSegments: 6 });
      body.translate(0, 0, -0.006);
      const face = new THREE.ShapeGeometry(s, 6);
      const p = face.attributes.position;
      for (let i = 0; i < p.count; i++) face.attributes.uv.setXY(i, p.getX(i) / cw + 0.5, p.getY(i) / ch + 0.5);
      return { body, face };
    };
    const geo = { tall: slab(W, H), wide: slab(0.7, 0.378) };
    const [bc, bx] = canvas(...TALL);
    back(bx, ...TALL);
    const backTex = texture(bc);
    const blank = texture(canvas(4, 4)[0]);
    const cards = [0, 1, 2].map(() => {
      const g = new THREE.Group();
      const edge = new THREE.Mesh(geo.tall.body, new THREE.MeshStandardMaterial({ color: 0xffc93c, metalness: 1, roughness: 0.28, transparent: true }));
      const front = new THREE.Mesh(geo.tall.face, new THREE.MeshStandardMaterial({ map: blank, emissiveMap: blank, emissive: 0xffffff, emissiveIntensity: 0.45, roughness: 0.5, transparent: true }));
      const rear = new THREE.Mesh(geo.tall.face, new THREE.MeshStandardMaterial({ map: backTex, emissiveMap: backTex, emissive: 0xffffff, emissiveIntensity: 0.25, roughness: 0.5, transparent: true }));
      front.position.z = 0.0125;
      rear.position.z = -0.0125;
      rear.rotation.y = Math.PI;
      g.add(edge, front, rear);
      root.add(g);
      return { g, edge, front, rear, mats: [edge.material, front.material, rear.material], up: 0 };
    });
    const title = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.16), new THREE.MeshBasicMaterial({ map: blank, transparent: true, depthWrite: false, toneMapped: false }));
    root.add(title);
    L = { w, scene, root, geo, blank, cards, title };
    // compiled in the background, and not drawn till they're ready
    warm(scene, { target: scene, first: true }).then(() => (ready = true));
    overHooks.push(over);
  }

  function dropSet() {
    if (!set) return;
    for (const t of [...set.tex, set.title]) t?.dispose();
    set = null;
  }

  /** Paint the faces, one an idle moment, and hand them to the GPU. Safe to ask again and again. */
  function prepare(h) {
    if (!L) return warmUp();
    const key = keyOf(h);
    if (set?.key === key || T) return;
    dropSet();
    const tall = isTall();
    const mine = (set = { key, tall, tex: [], title: null, done: false });
    const run = ++jobs;
    const { renderer } = L.w;
    const send = (cv) => {
      const t = texture(cv);
      renderer.initTexture(t);
      return t;
    };
    h.cards.forEach((c, i) => later(() => run === jobs && (mine.tex[i] = send(paintFace(c, i, tall)))));
    later(() => {
      if (run !== jobs) return;
      const [cv, x] = canvas(1024, 164);
      x.shadowColor = '#000';
      x.shadowBlur = 14;
      text(x, `LEVEL ${h.level}`, 512, 52, '900 76px Georgia, serif', '#ffd36a');
      const sub = h.keep > 1 ? '🦈 Card Shark: keep two.' : h.cards.length > 1 ? `Choose one. The other${h.cards.length > 2 ? ' two are' : ' is'} gone.` : 'The last one there is.';
      text(x, sub, 512, 128, '800 38px Inter, system-ui, sans-serif', '#fff4d6');
      mine.title = send(cv);
      mine.done = true;
    });
  }

  let asked = false;
  function warmUp() {
    if (asked) return;
    asked = true;
    later(build);
  }

  /** Where card i goes, in metres in front of you, and how big. */
  function place(i) {
    const { tall, n, k } = T;
    return tall ? [(i - (n - 1) / 2) * (W + 0.07) * k, -0.04 * k] : [0, ((n - 1) / 2 - i) * 0.41 * k - 0.05 * k];
  }

  function open(h) {
    const cam = world().camera;
    const tan = Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2) * DIST * 2; // (how much you see at that distance, in metres)
    const n = h.cards.length;
    const { tall } = set;
    // as big as fits: across for cards stood up, down for a phone held upright
    const k = tall ? Math.min(1.1, (tan * cam.aspect * 0.92) / (n * (W + 0.07)), (tan * 0.74) / H) : Math.min(1.3, (tan * cam.aspect * 0.92) / 0.7, (tan * 0.74) / (n * 0.41));
    T = { t: 0, tall, n, k, hover: -1, landed: false, played: 0 };
    taken = null;
    L.scene.environment = L.w.scene.environment;
    eul.setFromQuaternion(cam.quaternion, 'YXZ');
    L.root.rotation.set(clamp(eul.x, -0.75, 0.5), eul.y, 0);
    L.root.scale.setScalar(M);
    const shape = tall ? L.geo.tall : L.geo.wide;
    L.cards.forEach((c, i) => {
      const x = h.cards[i];
      c.g.visible = false;
      c.on = !!x && !h.kept.includes(x.card.id); // (🦈 the first of your two is in your pocket already)
      c.gone = 0;
      c.up = 0;
      if (!c.on) return;
      c.edge.geometry = shape.body;
      c.front.geometry = c.rear.geometry = shape.face;
      c.front.material.map = c.front.material.emissiveMap = set.tex[i];
      c.edge.material.color.set(RARITIES[x.card.rarity].color);
    });
    L.title.material.map = set.title;
    const wide = Math.min(1.25, tan * cam.aspect * 0.94);
    L.title.scale.set(wide, wide, 1);
    L.title.position.set(0, (tall ? (H / 2 + 0.06) * k : (n / 2) * 0.41 * k) + wide * 0.08, -DIST);
    pose(0);
  }

  const LAND = 0.5; // s a card's in the air, and the next one leaves this long after
  const NEXT = 0.16;
  const end = () => (T.n - 1) * NEXT + LAND;

  /** Everything where it should be, T.t seconds in. */
  function pose(dt) {
    const quiet = calm();
    L.cards.forEach((c, i) => {
      if (!c.on) return;
      const [x, y] = place(i);
      const f = clamp((T.t - i * NEXT) / LAND, 0, 1);
      const u = ease(f);
      c.up += ((T.hover === i && !taken ? 1 : 0) - c.up) * Math.min(1, dt * 14);
      let a = quiet ? f : clamp(f * 4, 0, 1);
      let [px, py, pz, s, ry, rz] = [x, y, -DIST + c.up * 0.1, T.k * (1 + c.up * 0.05), 0, 0];
      // thrown in from below, back first, and over it goes
      if (!quiet) (py += (1 - u) * -0.9), (px *= 0.3 + 0.7 * u), (ry = (1 - u) * -Math.PI), (rz = (1 - u) * (0.5 - i * 0.5));
      if (c.gone) {
        const g = clamp((T.t - c.gone) / 0.8, 0, 1);
        if (c.mine) {
          // yours: up to your nose, then down into your pocket
          const hit = ease(g / 0.35);
          const go = clamp((g - 0.45) / 0.55, 0, 1) ** 2;
          if (quiet) a = 1 - clamp((g - 0.5) * 2, 0, 1);
          else (px *= 1 - hit), (py = py * (1 - hit) - go * 0.95), (pz += hit * 0.28 - go * 0.1), (s *= 1 - go * 0.85), (rz = go * 0.6), (a = 1 - clamp((go - 0.7) / 0.3, 0, 1));
        } else {
          const d = clamp(g / 0.55, 0, 1);
          a = 1 - d;
          if (!quiet) (py -= d * d * 0.5), (rz = d * (i - 1 || 0.6) * -0.5), (pz -= d * 0.2);
        }
        if (g >= 1) c.on = false;
      }
      c.g.visible = c.on && a > 0.004;
      c.g.position.set(px, py, pz);
      c.g.rotation.set(0, ry, rz);
      c.g.scale.setScalar(s);
      for (const m of c.mats) m.opacity = a;
    });
    L.title.material.opacity = clamp((T.t - 0.2) / 0.4, 0, 1) * (taken?.done ? 1 - clamp((T.t - taken.at) / 0.3, 0, 1) : 1);
  }

  function tick(dt) {
    if (!T) return;
    T.t += dt;
    // each one lands with a tick, and the rarest is last
    while (T.played < T.n && T.t > T.played * NEXT + (calm() ? 0 : 0.1)) E.sound.blip(300 + T.played++ * 110, 0.07, 'triangle', 0.09);
    // they stay with you if you walk off, and come round if you turn right away from them
    const cam = world().camera;
    eul.setFromQuaternion(cam.quaternion, 'YXZ');
    const r = L.root.rotation;
    const off = THREE.MathUtils.euclideanModulo(eul.y - r.y + Math.PI, Math.PI * 2) - Math.PI;
    r.y += off - clamp(off, -0.6, 0.6);
    r.x += eul.x - r.x - clamp(eul.x - r.x, -0.4, 0.4);
    pose(dt);
    if (taken && T.t - taken.at >= 0.8) {
      const { then } = taken;
      taken = null;
      then();
    }
  }

  function over(r, camera) {
    if (!T) return;
    L.root.position.copy(camera.position);
    r.clearDepth(); // (in front of everything: they're in your hands, not behind a slot machine)
    const exp = r.toneMappingExposure;
    const reset = r.info.autoReset;
    r.toneMappingExposure = 1;
    r.info.autoReset = false; // (the casino's draw counts stand: these add to them)
    r.render(L.scene, camera);
    r.toneMappingExposure = exp;
    r.info.autoReset = reset;
  }

  return {
    warmUp,
    prepare,
    ready: (h) => ready && !!set?.done && set.key === keyOf(h),
    open,
    /** Which card's at this point on the screen (-1: none). */
    at(x, y) {
      if (!T || taken) return -1;
      const { camera } = world();
      const b = E.fp.dom.getBoundingClientRect();
      at2.set(((x - b.left) / b.width) * 2 - 1, -((y - b.top) / b.height) * 2 + 1);
      camera.updateMatrixWorld();
      ray.setFromCamera(at2, camera);
      L.root.position.copy(camera.position);
      L.root.updateMatrixWorld(true);
      return L.cards.findIndex((c) => c.on && !c.gone && ray.intersectObject(c.edge, false).length > 0);
    },
    hover: (i) => T && (T.hover = i),
    settled: () => !!T && T.t >= end() + 0.1,
    hurry: () => T && !taken && (T.t = Math.max(T.t, end())),
    /** Card i is the one. done: the others go; otherwise you get another go (🦈). */
    take(i, done, then) {
      taken = { at: T.t, done, then };
      L.cards.forEach((c, j) => {
        if (!c.on || c.gone || (j !== i && !done)) return;
        c.gone = T.t;
        c.mine = j === i;
      });
    },
    hide() {
      T = taken = null;
      if (!L) return;
      // (the faces stay for next time, if it's the same three: you were only interrupted)
      for (const c of L.cards) c.front.material.map = c.front.material.emissiveMap = L.blank;
      L.title.material.map = L.blank;
    },
    fits: () => !T || isTall() === T.tall,
    tick,
  };
}

// ---------- 🧪 from the console: casino.powerups ----------
function hook() {
  const about = (c) => ({ id: c.id, name: c.name, rarity: c.rarity, area: c.area, prop: c.prop, have: rank(c.id), ranks: c.ranks, text: textAt(c, rank(c.id) || 1) });
  const say = () => {
    const h = D.hand();
    return {
      level: E.levels.level(),
      open: isOpen(),
      settled: isOpen() && show.settled(),
      free: !!E.free(),
      pending: D.pending(),
      late: D.late(),
      hand: h && { level: h.level, cards: h.cards.map((c) => c.id), rarities: h.cards.map((c) => c.rarity), areas: h.cards.map((c) => c.area), keep: h.keep, kept: h.kept },
      owned: D.owned(),
      cap: D.cap(),
      paid: D.paid(),
      left: D.capLeft(),
    };
  };
  return {
    /** Every card there is, and what you have of it. */
    list: () => CARDS.map(about),
    /** What's going on: your level, what's on the table, what you have, the cap. */
    state: say,
    /** Go up to level n the normal way: the XP, the medals, a draw for every level. */
    level(n) {
      const { levels } = E;
      if (!(n > levels.level())) return `you're level ${levels.level()}: levels only go up`;
      let left = 500;
      while (levels.level() < n && left--) {
        const p = levels.progress();
        levels.bonus(p.need - p.into);
      }
      return say();
    },
    /** A draw, now (as soon as nothing's going on): draw(), draw(10), draw(10, ['egg', 'liver', 'shoes']). */
    draw(level = E.levels.level(), ids = null) {
      if (isOpen()) return 'there are three in front of you already';
      soonest = 0;
      const h = ids ? D.deal(ids, level) : draw(level);
      return h ? say() : 'nothing left to draw: you have them all';
    },
    /** Keep a card: its id, or 1, 2, 3. */
    pick(which) {
      const h = D.hand();
      const got = pick(typeof which === 'number' ? h?.cards[which - 1]?.id : which);
      return got ? { id: got.card.id, rank: got.rank, done: got.done } : 'not on the table';
    },
    /** Pick up the pack on the table's edge (the levels from before there were cards). */
    takeLate: () => (D.takeLate(), (soonest = 0), say()),
    /** Have a card, at this rank (0: hand it back): give('liver', 3). give('all') is all of them. */
    give(id, r = 3) {
      if (id === 'all') for (const c of CARDS) D.grant(c.id, r && c.ranks);
      else if (!cardById(id)) return 'no such card: casino.powerups.list()';
      else D.grant(id, r);
      return D.owned();
    },
    /** What a card may still pay you today (and it counts): money(300, 'rebate'). No chips change hands. */
    money: (amount, id) => money(amount, id),
    /** The next one's the one ("every 10th…"), and a once-a-day card's fresh again: due('sleeve'), due('egg'). */
    due(id) {
      if (!has(id)) return "you haven't got it: casino.powerups.give('" + id + "')";
      D.prime(id);
      return `${id}: due`;
    },
    /** Today's card money, nearly gone: leave(20) leaves $20 of it, leave() nothing. */
    leave: (left = 0) => (D.leave(left), say()),
    /** Start over: no cards, no draws waiting, nothing paid today. */
    reset: () => (isOpen() && putAway(), D.reset(), say()),
    /** The show itself (powerups3d.js): .freeze(1.7), .now(), .draws(), await .listen(). */
    show,
  };
}
