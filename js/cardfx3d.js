// 🃏✨ "Your card just did that." When one of your power-ups does its job at a game it jumps out in front
// of you: the card itself flips up at the left of your view, its little thing pops off it and spins,
// gold sparks fly over from wherever it happened, and the dollars it paid hang under it in solid gold.
// Two and a bit seconds, and it's back in your pocket. (Every game has its own show in its own room as
// well: the wheel runs backwards, an egg hatches, Grandma's scooter breathes fire.)
//
//   acted('rebate', { amount: 50, line: 'Half your stake back', from: point })
//     from: where it happened, in the hall's own coordinates (world.js toWorld() for something in a room)
//   spent('rebate')     it would've paid, but today's card money is all paid out: it says so (once a day)
//
// It's drawn by the casino's one renderer, over the casino (world.js overHooks), like powerups.js
// does the draw. Built and its shaders compiled while nobody's looking; at most 13 draws, and none
// at all when nothing's up.

import * as THREE from 'three';
import { EYE_H, world, frameHooks, overHooks } from './world.js';
import { later, warm } from './props3d.js';
import { blockText } from './letters3d.js';
import { propShape } from './cardprops3d.js';
import { slotAt } from './cardhold.js';
import { CARDS, NUMERAL, RARITIES, cardById } from './powerups-math.js';
import * as powerups from './powerups.js';

const M = EYE_H / 1.7; // the hall's units in a metre
const DIST = 1.3; // metres from your nose
const SLOTS = 2; // this many at once; any more wait their turn (a third would be behind the table's console)
const CW = 0.19;
const CH = 0.285;
const IN = 0.42;
const HOLD = 2.5;
const OUT = 0.4;
const SPARKS = 150;
const AREAS = new Set(['Roulette', 'Dragon Rush', 'Blackjack', 'Rodeo', 'Beer pong', 'Heist', 'Goat derby', 'Game show', 'Bar', 'VIP', 'Dream', 'People', 'Money', 'Style', 'Bar fight', 'Happenings', 'Cards']);

const calm = () => document.body.classList.contains('reduce-motion');
const clamp01 = (t) => Math.min(1, Math.max(0, t));
const out3 = (t) => 1 - Math.pow(1 - clamp01(t), 3);
/** Up past where it's going, and back. */
const spring = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : 1 + 2.7 * Math.pow(t - 1, 3) + 1.7 * Math.pow(t - 1, 2));
const dollars = (n) => '$' + Math.round(n).toLocaleString('en-US');

let snd = null;
let L = null; // the layer, once it's built
let ready = false;
const queue = [];
const log = []; // the last few, for the console
const told = new Map(); // id → the day it told you the cap's reached

// ---------- 📣 what the games call ----------
/** Card `id` just did its thing. line: what it did, in a few words. amount: dollars it paid, if any. */
export function acted(id, { line = '', amount = 0, from = null, quiet = false } = {}) {
  const card = cardById(id);
  if (!card) return;
  log.push({ id, line, amount, at: new Date().toLocaleTimeString() });
  if (log.length > 40) log.shift();
  if (queue.length > 5) queue.shift(); // (it's been a very good minute)
  queue.push({ card, line, amount, from: from?.isVector3 ? from.clone() : null, quiet, rank: powerups.rank(id) });
}
/** It would have paid, but the cards have paid all they may today. Said once a day a card. */
export function spent(id) {
  const day = new Date().toDateString();
  if (!powerups.has(id) || told.get(id) === day) return;
  told.set(id, day);
  acted(id, { line: "Today's card money is all paid out", quiet: true });
}
/** Is one up, or about to be? (watch3d.js: your arm stays down, or it'd be behind it) */
export const showing = () => ready && (queue.length > 0 || L.slots.some((x) => x.on));
/** What a card's paid, shown: the amount, or that the cap's reached (0: nothing left under it). */
export const paidOut = (id, amount, more = {}) => (amount > 0 ? acted(id, { ...more, amount }) : powerups.resting(id) && spent(id));

/** From main.js, once there's a deck. */
export function startCardFx({ sound }) {
  snd = sound;
  frameHooks.push(tick);
  const go = () => later(build);
  addEventListener('sjr:ready', go, { once: true });
  setTimeout(go, 12000); // (no curtain, or it never said)
  powerups.onPick(({ card }) => later(() => face(card)));
  window.casino.powerups.acted = () => [...log].reverse(); // 🧪 what your cards did last, newest first
  window.casino.powerups.showOff = (id = 'rebate', amount = 50) => acted(id, { amount, line: 'Just showing off' });
}

// ---------- 🖌️ a card's face ----------
const faces = new Map(); // `id|rank` → texture
const shapes = new Map(); // prop → geometry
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
function put(x, s, cx, cy, size, font, color, max) {
  do x.font = font.replace('#', String(size));
  while (x.measureText(s).width > max && --size > 10);
  x.fillStyle = color;
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.fillText(s, cx, cy);
}
function face(card) {
  if (!shapes.has(card.prop)) shapes.set(card.prop, propShape(card.prop));
  const rank = powerups.rank(card.id) || 1;
  const key = `${card.id}|${rank}`;
  if (faces.has(key)) return faces.get(key);
  const [w, h] = [256, 384];
  const [c, x] = canvas(w, h);
  const { color } = RARITIES[card.rarity];
  const g = x.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#46202f');
  g.addColorStop(1, '#170910');
  x.fillStyle = g;
  x.fillRect(0, 0, w, h);
  x.strokeStyle = color;
  x.lineWidth = 7;
  x.beginPath();
  x.roundRect(11, 11, w - 22, h - 22, 16);
  x.stroke();
  const glow = x.createRadialGradient(w / 2, 150, 8, w / 2, 150, 92);
  glow.addColorStop(0, color);
  glow.addColorStop(1, 'rgba(0, 0, 0, 0.1)');
  x.fillStyle = glow;
  x.beginPath();
  x.arc(w / 2, 150, 92, 0, 7);
  x.fill();
  put(x, card.emoji, w / 2, 158, 104, '#px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif', '#fff', 200);
  put(x, card.name, w / 2, 288, 34, '900 #px Georgia, serif', '#fff4d6', w - 50);
  put(x, card.ranks > 1 ? NUMERAL[rank] : card.area.toUpperCase(), w / 2, 332, card.ranks > 1 ? 30 : 18, '800 #px Inter, system-ui, sans-serif', color, w - 60);
  const t = texture(c);
  faces.set(key, t);
  L?.w.renderer.initTexture(t);
  return t;
}

// ---------- 🎬 the layer ----------
function build() {
  const w = world();
  if (L || !w) return;
  const scene = new THREE.Scene();
  scene.environment = w.scene.environment; // (the hall's own: a new one's a whole new light to bake)
  scene.add(new THREE.HemisphereLight(0xffffff, 0x443333, 1.1));
  const root = new THREE.Group(); // (metres, from your eyes)
  root.scale.setScalar(M);
  scene.add(root);
  const key = new THREE.DirectionalLight(0xfff0d8, 1.9);
  key.position.set(0.4, 0.8, 1.4);
  root.add(key, key.target);
  const r = 0.014;
  const s = new THREE.Shape();
  const [a, b] = [CW / 2, CH / 2];
  s.moveTo(-a + r, -b).lineTo(a - r, -b).absarc(a - r, -b + r, r, -Math.PI / 2, 0);
  s.lineTo(a, b - r).absarc(a - r, b - r, r, 0, Math.PI / 2);
  s.lineTo(-a + r, b).absarc(-a + r, b - r, r, Math.PI / 2, Math.PI);
  s.lineTo(-a, -b + r).absarc(-a + r, -b + r, r, Math.PI, Math.PI * 1.5);
  const slab = new THREE.ExtrudeGeometry(s, { depth: 0.006, bevelSize: 0.003, bevelThickness: 0.003, bevelSegments: 2, curveSegments: 5 }).translate(0, 0, -0.003);
  const front = new THREE.ShapeGeometry(s, 5);
  const p = front.attributes.position;
  for (let i = 0; i < p.count; i++) front.attributes.uv.setXY(i, p.getX(i) / CW + 0.5, p.getY(i) / CH + 0.5);
  const sign = new THREE.PlaneGeometry(0.6, 0.075);
  const digits = blockText('0', { size: 0.075 }); // (a shape to compile with)
  const thing = propShape('');
  const blank = texture(canvas(4, 4)[0]);
  const slots = Array.from({ length: SLOTS }, () => {
    const g = new THREE.Group();
    const std = (o) => new THREE.MeshStandardMaterial({ transparent: true, ...o });
    const [sc, sx] = canvas(768, 96);
    const card = new THREE.Group();
    const edge = new THREE.Mesh(slab, std({ color: 0xffc93c, metalness: 1, roughness: 0.28 }));
    const pic = new THREE.Mesh(front, std({ map: blank, emissiveMap: blank, emissive: 0xffffff, emissiveIntensity: 0.45, roughness: 0.5 }));
    pic.position.z = 0.0065;
    card.add(edge, pic);
    const prop = new THREE.Mesh(thing, std({ vertexColors: true, roughness: 0.32, metalness: 0.25 }));
    const gold = new THREE.Mesh(digits, std({ color: 0xffc53a, metalness: 1, roughness: 0.22, emissive: 0x6a3c00, emissiveIntensity: 0.5 }));
    const words = new THREE.Mesh(sign, new THREE.MeshBasicMaterial({ map: texture(sc), transparent: true, depthWrite: false, toneMapped: false }));
    g.add(card, prop, gold, words);
    g.visible = false;
    root.add(g);
    return { g, card, edge, pic, prop, gold, words, sx, mats: [edge, pic, prop, gold, words].map((m) => m.material), on: null, t: 0 };
  });
  // the sparks: one mesh, one draw, however many there are
  const sparks = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1, 0), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }), SPARKS);
  sparks.frustumCulled = false;
  sparks.setColorAt(0, new THREE.Color(1, 1, 1));
  root.add(sparks);
  L = { w, scene, root, slots, sparks, bits: [], digits, thing, two: 0 };
  // (everything to look at for the compiler, then away it goes till it's wanted)
  for (const x of slots) x.g.visible = true;
  warm(scene, { target: scene, first: true }).then(() => {
    for (const x of slots) x.g.visible = !!x.on;
    sparks.count = 0;
    ready = true;
  });
  overHooks.push(draw);
  for (const c of CARDS) if (AREAS.has(c.area) && powerups.has(c.id)) later(() => face(c));
}

const _v = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _m = new THREE.Matrix4();
const _s = new THREE.Vector3();
const _c = new THREE.Color();

function up(slot, job) {
  // (over YOU DIED, too: whatever draws over the casino, this is drawn after it)
  overHooks.push(...overHooks.splice(overHooks.indexOf(draw), 1));
  const { card, line, amount, from, quiet } = job;
  slot.on = job;
  slot.t = 0;
  slot.pic.material.map = slot.pic.material.emissiveMap = face(card);
  slot.edge.material.color.set(RARITIES[card.rarity].color);
  slot.prop.geometry = shapes.get(card.prop);
  slot.gold.visible = amount > 0;
  if (slot.gold.geometry !== L.digits) slot.gold.geometry.dispose();
  slot.gold.geometry = amount > 0 ? blockText(`+${dollars(amount)}`, { size: 0.075, weight: 0.2, depth: 0.02, gap: 0.28 }) : L.digits;
  const x = slot.sx;
  x.clearRect(0, 0, 768, 96);
  if (line) {
    x.shadowColor = '#000';
    x.shadowBlur = 10;
    put(x, line, 384, 50, 46, '800 #px Inter, system-ui, sans-serif', quiet ? '#ffb0a0' : '#fff4d6', 740);
    x.shadowBlur = 0;
  }
  slot.words.material.map.needsUpdate = true;
  slot.g.visible = true;
  place(slot, L.slots.indexOf(slot));
  if (!quiet && !calm()) shower(slot, card, amount, from);
  play(card, amount, quiet);
}

function play(card, amount, quiet) {
  if (!snd) return;
  if (quiet) return [330, 262].forEach((f, i) => snd.blip(f, 0.16, 'triangle', 0.07, i * 0.12));
  // a card snapping over, a chord in its own colour, a glitter on top, and money if there was any
  snd.blip(1500, 0.02, 'square', 0.05);
  const chord = { bronze: [392, 494, 587], silver: [440, 554, 659], gold: [523, 659, 784, 1047], jackpot: [523, 659, 784, 1047, 1319] }[card.rarity];
  chord.forEach((f, i) => snd.blip(f, 0.34, 'triangle', 0.1, 0.05 + i * 0.055));
  for (let i = 0; i < 5; i++) snd.blip(2100 + i * 310, 0.09, 'sine', 0.035, 0.22 + i * 0.045);
  if (amount > 0) for (let i = 0; i < 4; i++) snd.blip(1180 + (i % 2) * 420, 0.05, 'triangle', 0.1, 0.42 + i * 0.07);
}

/** Sparks from where it happened to the card, and a burst off the card itself. */
function shower(slot, card, amount, from) {
  const col = RARITIES[card.rarity].color;
  const add = (o) => L.bits.length < SPARKS && L.bits.push(o);
  if (from) {
    aim(1);
    L.root.updateMatrixWorld(true);
    const a = L.root.worldToLocal(from.clone());
    // (something right behind you: they come from over your shoulder, not through your head)
    if (a.z > -0.4) a.set(Math.sign(a.x || 1) * 1.1, -0.5, -0.5);
    for (let i = 0; i < 34; i++) {
      const p = a.clone().add(_v.randomDirection().multiplyScalar(0.05 * a.length() * Math.random()));
      add({ a: p, b: slot.g.position, bend: new THREE.Vector3().randomDirection().multiplyScalar(0.25), t: -i * 0.012, life: 0.62, size: 0.007 + Math.random() * 0.008, col: i % 3 ? col : '#fff0b8', spin: Math.random() * 9 });
    }
  }
  const n = amount > 0 ? 46 : 32;
  for (let i = 0; i < n; i++) {
    const v = new THREE.Vector3().randomDirection().multiplyScalar(0.35 + Math.random() * 0.55);
    v.y += 0.25;
    add({ p: slot.g.position.clone(), v, t: from ? -0.4 : -0.12, life: 0.7 + Math.random() * 0.5, size: 0.006 + Math.random() * 0.01, col: i % 3 ? col : '#fff0b8', spin: Math.random() * 9 });
  }
}

/** Where slot i hangs: at the left of your view, the second one over the first (cardhold.js). */
function place(slot, i) {
  const { camera } = L.w;
  const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) * DIST;
  const wide = tan * camera.aspect;
  const { x, y, k } = slotAt(i, wide, tan, L.two);
  slot.k = k;
  slot.g.position.set(x, y, -DIST);
}

// it hangs in front of you and comes round with your head, a touch late (straight away if you like it calm)
function aim(k) {
  const { camera } = L.w;
  L.root.position.copy(camera.position);
  L.root.quaternion.slerp(camera.quaternion, k);
}

let was = false;
function tick(dt) {
  if (!ready) return;
  // (three cards to choose from come first; and with your eyes shut there's nobody to show)
  if (queue.length && !powerups.isOpen()) {
    const slot = L.slots.find((x) => !x.on);
    const last = L.slots.some((x) => x.on && x.t < 0.28); // (one after the other, not all at once)
    if (slot && !last) up(slot, queue.shift());
  }
  const live = L.slots.some((x) => x.on);
  if (!live && !L.bits.length) return void (was = false);
  aim(!was || calm() ? 1 : 1 - Math.exp(-dt * 9));
  was = true;
  const two = +!!L.slots[1].on;
  L.two += (two - L.two) * (calm() || !L.slots[0].on ? 1 : 1 - Math.exp(-dt * 12)); // (the first one moves down a bit for a second)
  L.slots.forEach((x, i) => x.on && pose(x, i, dt));
  glitter(dt);
}

function pose(x, i, dt) {
  x.t += dt;
  const { t } = x;
  const end = IN + HOLD;
  if (t > end + OUT) {
    x.on = null;
    x.g.visible = false;
    return;
  }
  place(x, i);
  const u = out3(t / IN);
  const o = clamp01((t - end) / OUT);
  const still = calm();
  const a = still ? Math.min(clamp01(t / 0.25), 1 - o) : clamp01(t * 8) * (1 - clamp01((o - 0.55) / 0.45));
  for (const m of x.mats) m.opacity = a;
  if (still) {
    x.g.scale.setScalar(x.k);
    x.card.position.set(0, 0, 0);
    x.card.rotation.set(0, 0.12, 0);
    x.prop.position.set(0.15, 0.12, 0.06);
    x.prop.rotation.set(0, -0.3, 0);
    x.prop.scale.setScalar(0.13);
    x.gold.scale.setScalar(1);
  } else {
    // up out of your pocket, over on its back and round to face you; and back down when it's done
    // (the top one from over your head: not through the one that's there)
    x.g.position.y += ((1 - u) * 0.55 + o * o * 0.8) * (i ? 1 : -1);
    x.g.scale.setScalar(x.k * (1 - o * 0.6));
    x.card.rotation.set(0, (1 - u) * -Math.PI * 1.5 + 0.12 + Math.sin(t * 1.7) * 0.07, (1 - u) * 0.5 + Math.sin(t * 1.3) * 0.02 - o * 0.6);
    // its little thing jumps off it
    const j = spring(clamp01((t - 0.3) / 0.45));
    x.prop.position.set(0.15 * j, 0.03 + 0.1 * j + Math.sin(t * 2.6) * 0.008, 0.02 + 0.06 * j);
    x.prop.rotation.set(0.12, t * 1.9 + (1 - j) * 5, 0);
    x.prop.scale.setScalar(Math.max(0.001, 0.14 * j));
    x.gold.scale.setScalar(Math.max(0.001, spring(clamp01((t - 0.42) / 0.36))));
  }
  x.gold.position.set(0, -CH / 2 - 0.05, 0.03);
  x.gold.rotation.y = still ? 0 : Math.sin(t * 2.1) * 0.16;
  x.words.position.set(0, -CH / 2 - (x.gold.visible ? 0.125 : 0.05), 0.02);
  x.words.material.opacity = Math.min(a, clamp01((t - 0.3) * 5));
}

function glitter(dt) {
  const { bits, sparks } = L;
  let n = 0;
  for (let i = bits.length - 1; i >= 0; i--) {
    const b = bits[i];
    b.t += dt;
    if (b.t >= b.life) {
      bits.splice(i, 1);
      continue;
    }
    if (b.t < 0) continue;
    const k = b.t / b.life;
    if (b.a) {
      const e = k * k * (3 - 2 * k);
      _v.lerpVectors(b.a, b.b, e).addScaledVector(b.bend, Math.sin(Math.PI * k));
    } else {
      b.v.y -= dt * 1.1;
      b.v.multiplyScalar(1 - dt * 1.4);
      _v.copy(b.p.addScaledVector(b.v, dt));
    }
    // (a twinkle, and gone; and nearly as big far away as up close, or you'd never see them leave)
    const size = b.size * Math.max(1, _v.length() * 0.55) * (b.a ? 1 : 1 - k * k) * (0.7 + 0.3 * Math.sin(b.t * 30 + b.spin));
    _m.compose(_v, _q.setFromEuler(_e.set(b.t * b.spin, b.spin, b.t * 5)), _s.setScalar(size));
    sparks.setMatrixAt(n, _m);
    sparks.setColorAt(n, _c.set(b.col));
    n++;
  }
  sparks.count = n;
  sparks.instanceMatrix.needsUpdate = sparks.instanceColor.needsUpdate = true;
}

function draw(r, camera) {
  if (!ready || !(L.sparks.count || L.slots.some((x) => x.on))) return;
  L.root.position.copy(camera.position);
  r.clearDepth(); // (in front of everything: it's in your hand, not behind the dealer)
  const exp = r.toneMappingExposure;
  const reset = r.info.autoReset;
  r.toneMappingExposure = 1;
  r.info.autoReset = false; // (the casino's draw counts stand: these add to them)
  r.render(L.scene, camera);
  r.toneMappingExposure = exp;
  r.info.autoReset = reset;
}
