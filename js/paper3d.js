// 🎴 Nothing's written on the glass. Whatever the casino has to tell you is a thing you can see: a
// card the pit boss flicks up beside you, a brass tag on what you're looking at, a laminated card
// with your keys on it, what somebody's saying in a bubble over their head.
//
// They're real things (cut out of card, thick, lit, turned a little), a hand's length from your eyes,
// drawn by the casino's one renderer straight after the casino (world.js overHooks, like flair3d.js):
// no page over the 3D, so nothing's laid out when your money changes. Each is one mesh, one draw, and
// there's nothing drawn at all while there's nothing to say.
//
// Where they go: never along the top, never over the wheel or the bets. At your spot at the roulette
// table that leaves the two sides of the wheel (portrait: the strip of rail under your chips).

import * as THREE from 'three';
import { world, overHooks, canvasRect, sittingIn } from './world.js';
import { warm } from './props3d.js';

const calm = () => document.body.classList.contains('reduce-motion') || !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const clamp = THREE.MathUtils.clamp;
const SANS = 'Inter, "Segoe UI Emoji", system-ui, sans-serif';
const CAPS = 'Cinzel, Georgia, serif';
const GOLD = '#c79a45';
const INK = '#21150c';

// ---------- ✂️ cut out of card ----------
const geos = new Map();
/**
 * A card, 1 high and `w` wide, its face at z = 0. of: how wide the whole picture is (a tag shows the
 * middle of it). tail: how far down a speech bubble's tail reaches. Its edge is the colour of the
 * picture's top left corner (which the rounded corner cuts off), so it's all one mesh.
 */
function cut(w, { r = 0.09, d = 0.03, of = w, tail = 0 } = {}) {
  const key = [w, r, d, of, tail].map((n) => n.toFixed(3)).join();
  let g = geos.get(key);
  if (g) return g;
  const x = w / 2, y = 0.5;
  const s = new THREE.Shape();
  s.moveTo(-x + r, -y);
  if (tail) {
    const t = Math.min(0.13, x * 0.4);
    s.lineTo(-t, -y);
    s.lineTo(0, -y - tail);
    s.lineTo(t, -y);
  }
  s.lineTo(x - r, -y);
  s.absarc(x - r, -y + r, r, -Math.PI / 2, 0, false);
  s.lineTo(x, y - r);
  s.absarc(x - r, y - r, r, 0, Math.PI / 2, false);
  s.lineTo(-x + r, y);
  s.absarc(-x + r, y - r, r, Math.PI / 2, Math.PI, false);
  s.lineTo(-x, -y + r);
  s.absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5, false);
  const b = d * 0.35;
  g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 2, curveSegments: 6 });
  g.translate(0, 0, -d - b);
  const { position: p, normal: n, uv } = g.attributes;
  for (let i = 0; i < p.count; i++) {
    if (n.getZ(i) > 0.9) uv.setXY(i, p.getX(i) / of + 0.5, clamp(p.getY(i) + 0.5, 0.01, 1));
    else uv.setXY(i, 0.002, 0.998);
  }
  geos.set(key, g);
  return g;
}

// ---------- 🖋️ what's written on them ----------
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0', middot: '·', hellip: '…', times: '×' };
const plain = (s) => s.replace(/&(#x?[\da-f]+|\w+);/gi, (m, e) => (e[0] !== '#' ? ENT[e] ?? m : String.fromCodePoint(/^#x/i.test(e) ? parseInt(e.slice(2), 16) : +e.slice(1))));
/** A line of the little markup labels are written in (<b>, <em>, <s>) → [{ t, k }]. */
export function runsOf(html) {
  const out = [];
  const inside = [];
  for (const p of String(html).split(/(<\/?[a-z][^>]*>)/i)) {
    if (!p) continue;
    if (/^<\/?[a-z]/i.test(p)) p[1] === '/' ? inside.pop() : /^<(br|img|i\s)/i.test(p) || inside.push(/^<(\w+)/.exec(p)[1].toLowerCase());
    else out.push({ t: plain(p), k: inside[inside.length - 1] || '' });
  }
  return out;
}
/**
 * A text, ready to be laid out at any size: every word's measured once, at size `at` (font(at): that
 * font), and after that it's sums. A font at a new size is a new font to the browser, and trying on
 * twenty of them is a frame you'd feel. → (size, maxW) => { lines, wide: the longest of them }
 */
export function ruler(g, text, font, at) {
  g.font = font(at);
  const gap = g.measureText(' ').width;
  const known = new Map();
  const words = String(text).split(/\s+/);
  for (const w of words) if (!known.has(w)) known.set(w, g.measureText(w).width);
  return (size, maxW) => {
    const k = size / at;
    const lines = [];
    let line = '';
    let long = 0;
    let wide = 0;
    const done = () => (lines.push(line), (wide = Math.max(wide, long)));
    for (const word of words) {
      const w = known.get(word) * k;
      if (line && long + gap * k + w > maxW) done(), (line = word), (long = w);
      else (long = line ? long + gap * k + w : w), (line = line ? line + ' ' + word : word);
    }
    if (line) done();
    return { lines, wide };
  };
}
/** On as many lines as it needs, in the font g has now. */
export const wrap = (g, text, maxW) => ruler(g, text, () => g.font, 1)(1, maxW).lines;
/** Text, as big as it'll go in w × h, its middle at cy. Returns how tall it came out. */
export function fit(g, text, x, cy, w, h, { max = 60, min = 14, weight = 600, font = SANS, color = INK, align = 'left', lead = 1.2 } = {}) {
  const at = (n) => `${weight} ${n}px ${font}`;
  const lay = ruler(g, text, at, max);
  let lines, wide, size = max;
  for (; ; size -= 2) {
    ({ lines, wide } = lay(size, w));
    if (size <= min || (lines.length * size * lead <= h && wide <= w)) break;
  }
  if (size !== max) g.font = at(size);
  g.fillStyle = color;
  g.textAlign = align;
  g.textBaseline = 'middle';
  const top = cy - ((lines.length - 1) * size * lead) / 2;
  lines.forEach((l, i) => g.fillText(l, x, top + i * size * lead + size * 0.04, w));
  return lines.length * size * lead;
}
/** The card itself: its colour, a gold rule round it, and (the corner nobody sees) its edge. */
export function stock(g, W, H, { bg = '#f6eedb', bg2 = '#e6d8b8', edge = '#cdb98c', rule = GOLD, inset = 11, r = 22 } = {}) {
  const gr = g.createLinearGradient(0, 0, W * 0.3, H);
  gr.addColorStop(0, bg);
  gr.addColorStop(1, bg2);
  g.fillStyle = gr;
  g.fillRect(0, 0, W, H);
  if (rule) {
    g.strokeStyle = rule;
    g.lineWidth = 3;
    g.beginPath();
    g.roundRect(inset, inset, W - inset * 2, H - inset * 2, Math.max(4, r - inset * 0.4));
    g.stroke();
  }
  g.fillStyle = edge;
  g.fillRect(0, 0, 8, 8);
}

// ---------- 🎬 where they're drawn ----------
let S = null;
/** The little stage they stand on: your own eyes' camera, the hall's reflections, one lamp. */
function stage() {
  if (S) return S;
  const W = world();
  if (!W) return null;
  const scene = new THREE.Scene();
  scene.environment = W.scene.environment;
  scene.add(new THREE.HemisphereLight(0xfff6e6, 0x5a4636, 1.7));
  const key = new THREE.DirectionalLight(0xfff0d8, 1.7);
  key.position.set(-0.5, 1, 1.1);
  scene.add(key);
  S = { W, scene, eye: new THREE.PerspectiveCamera(70, 1, 0.05, 20), sheets: [], t: 0, last: 0, tall: 0.7, aspect: 1.78, px: 900 };
  overHooks.push((r, camera) => drawPaper(r, camera));
  // (painted before the lettering had arrived? Again, in the right one)
  lettering().then(() => {
    tent?.redo();
    if (keys) keys.says = '';
  });
  return S;
}
/** Once the letters the casino's signs are painted in are here (a canvas doesn't wait for them). */
export const lettering = () => Promise.all([`800 20px ${CAPS}`, `900 20px ${CAPS}`, `600 20px ${SANS}`, `800 20px ${SANS}`].map((f) => document.fonts?.load(f))).catch(() => {});

/** One card. Say what's on it with paint(fn), where it goes with put(), and show() or hide() it. */
export class Sheet {
  /** a: how wide it is for its height. ch: its picture's height, px. dream: it's one of the dream's. */
  constructor({ a = 3, ch = 256, r = 0.09, d = 0.03, rough = 0.72, glow = 0.3, dream = false, still = false } = {}) {
    this.o = { r, d };
    this.a = a;
    this.on = false;
    this.k = 0; // 0: put away … 1: up
    this.dream = dream;
    this.still = still; // (it doesn't sway: a tag that follows your eyes)
    this.turn = [0, 0]; // turned a bit: [up and down, side to side]
    this.at = [0, 0]; // on your view, -1 … 1 each way
    this.size = 0.13; // its height, out of the view's
    this.dist = 1;
    this.until = 0;
    this.folded = false; // put away for a moment, to come up again somewhere else
    this.ready = false;
    const st = stage();
    if (!st) return;
    this.c = document.createElement('canvas');
    this.c.height = ch;
    this.c.width = Math.round(ch * a);
    this.g = this.c.getContext('2d', { willReadFrequently: true });
    this.tex = new THREE.CanvasTexture(this.c);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    this.tex.anisotropy = 4;
    this.mat = new THREE.MeshStandardMaterial({ map: this.tex, emissiveMap: this.tex, emissive: 0xffffff, emissiveIntensity: glow, roughness: rough, envMapIntensity: 0.55 });
    this.mesh = new THREE.Mesh(cut(a, this.o), this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    st.scene.add(this.mesh);
    st.sheets.push(this);
    // (they're all made the same way, so there's one shader between them, and it's ready long before
    // anybody has anything to say)
    warm(this.mesh, { target: st.scene, camera: st.eye, first: true }).then(() => (this.ready = true));
  }
  /** Another shape: a wide for its height, its picture ch px high. */
  shape(a, ch = this.c?.height, more = {}) {
    if (!this.mesh) return this;
    const cw = Math.round(ch * a);
    if (cw !== this.c.width || ch !== this.c.height) {
      this.c.width = cw;
      this.c.height = ch;
      this.tex.dispose(); // (the GPU keeps a picture's size: a new one, then)
    }
    this.a = a;
    this.mesh.geometry = cut(a, { ...this.o, ...more });
    return this;
  }
  /** Only the middle of the picture, w wide (a tag as long as what's on it). */
  crop(w) {
    if (!this.mesh) return;
    this.wide = w;
    this.mesh.geometry = cut(w, { ...this.o, of: this.a });
  }
  paint(fn) {
    if (!this.mesh) return this;
    fn(this.g, this.c.width, this.c.height);
    this.tex.needsUpdate = true;
    return this;
  }
  put(nx, ny, size = this.size, { dist = this.dist, turn = this.turn } = {}) {
    this.at[0] = nx;
    this.at[1] = ny;
    this.size = size;
    this.dist = dist;
    this.turn = turn;
    return this;
  }
  show(ms = 0) {
    this.on = true;
    this.until = ms ? performance.now() + ms : 0;
    return this;
  }
  hide() {
    this.on = false;
    return this;
  }
  /** Half as wide as it is on your view (-1 … 1), at this size. */
  half(size = this.size) {
    return (size * (this.wide ?? this.a)) / (S?.aspect || 1.78);
  }
  step(dt, now) {
    if (this.until && now > this.until) (this.on = false), (this.until = 0);
    const up = this.on && this.ready && !this.folded;
    this.k = this.still || calm() ? +up : clamp(this.k + (up ? dt * 5 : -dt * 6), 0, 1);
    const m = this.mesh;
    m.visible = this.k > 0;
    if (!m.visible) return;
    const { tall, aspect, t } = S;
    // (up it flips, a hair too far, and settles)
    const e = 1 - (1 - this.k) ** 3 * Math.cos(this.k * 5);
    const s = this.size * 2 * tall * this.dist;
    const sway = this.still || calm() ? 0 : 1;
    m.position.set(this.at[0] * tall * aspect * this.dist, this.at[1] * tall * this.dist - (1 - e) * s * 0.7, -this.dist);
    m.scale.setScalar(s);
    m.rotation.set(this.turn[0] - (1 - e) * 1.25 + Math.sin(t * 1.1 + this.at[0] * 9) * 0.012 * sway, this.turn[1] + Math.sin(t * 0.8) * 0.014 * sway, (this.lean || 0) + Math.sin(t * 0.7 + 1) * 0.004 * sway);
  }
}

// ---------- 🎯 the crosshair: a brass ring with a bead in it ----------
let cross = null;
function crosshair() {
  if (cross || !stage()) return cross;
  const g = new THREE.TorusGeometry(0.5, 0.085, 8, 36);
  const bead = new THREE.SphereGeometry(0.14, 12, 8);
  const mat = new THREE.MeshStandardMaterial({ color: 0xf2cf7a, metalness: 0.75, roughness: 0.28, emissive: 0xffc64a, emissiveIntensity: 0.4 });
  const m = new THREE.Mesh(g, mat);
  m.add(new THREE.Mesh(bead, mat));
  m.visible = false;
  S.scene.add(m);
  cross = { m, ready: false, dream: false };
  warm(m, { target: S.scene, camera: S.eye, first: true }).then(() => (cross.ready = true));
  return cross;
}
/** The dream has a crosshair of its own (you're a ball in it, but you still look at things). */
export const dreamCross = (on) => crosshair() && (cross.dream = on);
const crossOn = (dreaming) => {
  if (dreaming) return cross.dream;
  const c = document.body.classList;
  return c.contains('fp-locked') && !c.contains('fp-blocked') && !c.contains('fp-hand') && !c.contains('bw-dying');
};

// ---------- 🩸 a wash of colour over your eyes (hit in a fight, a glass too many) ----------
let wash = null;
function washer() {
  if (wash || !stage()) return wash;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d', { willReadFrequently: true });
  const gr = g.createRadialGradient(64, 64, 20, 64, 64, 90);
  gr.addColorStop(0, 'rgba(255,255,255,0)');
  gr.addColorStop(1, 'rgba(255,255,255,1)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 128, 128);
  const mat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, opacity: 0, depthWrite: false, toneMapped: false });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
  m.visible = false;
  m.frustumCulled = false;
  S.scene.add(m);
  wash = { m, mat, ready: false, hit: 0, keep: 0, k: 0, color: [new THREE.Color(0xc80014), new THREE.Color(0xff78be)] };
  warm(m, { target: S.scene, camera: S.eye, first: true }).then(() => (wash.ready = true));
  return wash;
}
/** 🩸 for a moment: somebody hit you. */
export const hurtWash = () => washer() && (wash.hit = 1);
/** 🥽 rose-tinted, for as long as it's on (0 … 1). */
export const roseWash = (k) => washer() && (wash.keep = k);

/** Once whatever's behind them is drawn: all of it, over that. dreaming: the dream's own (dream.js). */
export function drawPaper(r, camera, dreaming = false) {
  if (!S) return;
  const now = performance.now();
  const dt = Math.min(0.1, (now - S.last) / 1000);
  S.last = now;
  S.t += dt;
  S.tall = Math.tan((camera.fov * Math.PI) / 360);
  S.aspect = camera.aspect;
  S.px = canvasRect(r.domElement).height || 900;
  dreaming ? placeTags(true) : arrange(dt);
  let n = 0;
  for (const s of S.sheets) {
    if (s.dream !== dreaming) s.mesh.visible = false;
    else s.step(dt, now), (n += s.mesh.visible);
  }
  if (cross) {
    cross.m.visible = cross.ready && crossOn(dreaming);
    n += cross.m.visible;
    cross.m.position.set(0, 0, -0.95);
    cross.m.scale.setScalar((17 / S.px) * 2 * S.tall * 0.95);
  }
  if (wash) {
    wash.hit = Math.max(0, wash.hit - dt / 0.6);
    wash.k += ((dreaming ? 0 : wash.keep) - wash.k) * Math.min(1, dt * 2);
    const hit = wash.hit > 0 && !dreaming;
    wash.mat.opacity = hit ? wash.hit * 0.75 : wash.k * 0.3;
    wash.mat.color.copy(wash.color[hit ? 0 : 1]);
    wash.m.visible = wash.ready && wash.mat.opacity > 0.01;
    n += wash.m.visible;
    wash.m.position.set(0, 0, -5);
    wash.m.scale.set(S.tall * S.aspect * 5, S.tall * 5, 1);
  }
  if (!n) return;
  S.eye.fov = camera.fov;
  S.eye.aspect = camera.aspect;
  S.eye.updateProjectionMatrix();
  const exp = r.toneMappingExposure;
  const reset = r.info.autoReset;
  const wipes = r.autoClear;
  r.autoClear = false; // (over what's there, not instead of it)
  r.setRenderTarget(null);
  r.clearDepth(); // (in front of everything: a wall a hand's length off can't cut a card in half)
  r.toneMappingExposure = 1;
  r.info.autoReset = false; // (the casino's draw counts stand: these add to them)
  r.render(S.scene, S.eye);
  r.toneMappingExposure = exp;
  r.info.autoReset = reset;
  r.autoClear = wipes;
}

// ---------- 📐 where everything goes ----------
let sideways = true; // a wide window (or a phone on its side), not a phone held up
const portrait = () => S.aspect < 1.15;
/** A card's height out of the view's: k of it, but never under px pixels (a phone on its side). */
const atLeast = (k, px) => Math.max(k, px / S.px);
/** On your right: all of it on your view (and on a phone on its side, beside the buttons under your thumb). */
const right = (s, size) => {
  const half = s.half(size), col = column();
  if (!col) return 1 - 0.02 - half;
  // (it's turned towards you, so that side of it's nearer, and wider than it's drawn flat)
  return (1 - (2 * col) / (S.px * S.aspect)) * (1 - half * S.tall * S.aspect * 0.16) - half;
};
// 👍 a phone on its side has its buttons one above the other down the right (style.css, the same words
// there): how much of that side is theirs, px. Measured when your window changes, not every frame
const thumbs = globalThis.matchMedia?.('(pointer: coarse) and (orientation: landscape) and (max-height: 500px)');
let theirs = 0; // (0: nobody's looked yet)
let looked = 0;
let edge = 0; // where the casino's right edge was then: it gets there a moment after your window does, and then it's measured again
globalThis.addEventListener?.('resize', () => (theirs = looked = 0));
function column() {
  if (!thumbs?.matches) return 0;
  const { right } = canvasRect(S.W.renderer.domElement); // (kept: it's no layout, asking)
  if (right !== edge) (edge = right), (theirs = looked = 0);
  if (!theirs && performance.now() > looked) {
    looked = performance.now() + 1000; // (they're all put away? Have another look in a bit)
    for (const b of document.querySelectorAll('.phone-btn, .bw-btn')) {
      const r = b.getBoundingClientRect();
      if (r.width) theirs = Math.max(theirs, edge - r.left + 8);
    }
  }
  return theirs || 76;
}

function arrange(dt) {
  if (sideways === portrait()) {
    sideways = !sideways;
    for (const s of [...slips, tent]) if (s?.redo) s.redo();
  }
  // the slips: the newest at the front; a second one's just behind it, a step up
  const size = noteSize();
  for (const s of slips) {
    const back = s !== slips[0];
    const [spot, one] = noteSpot();
    if (back && one) s.hide();
    const x = sideways ? right(s, size) : 0;
    underDial(s, dt);
    const y = s.low ? UNDER_DIAL : spot + (back ? size * 2.1 : 0);
    const e = Math.min(1, dt * 9);
    if (s.k <= 0) s.put(x, y);
    else if (sideways || !back) (s.at[0] += (x - s.at[0]) * e), (s.at[1] += (y - s.at[1]) * e); // (only room for one? The old one folds away where it is)
    s.size = size;
    s.dist = back ? 1.04 : 1;
    s.turn = sideways ? [-0.05, -0.13] : [-0.12, 0];
  }
  // (something else has the screen, or there's something in your hands: the little things step aside)
  const c = document.body.classList;
  const away = c.contains('fp-blocked') || c.contains('phone-on');
  if (tent) {
    const up = tent.wants && !away && !c.contains('fp-locked') && !c.contains('fp-hand') && !leftTaken && (sideways || !slips.some((s) => s.on));
    tent.on = up;
    const big = sideways ? atLeast(0.13, 88) : size;
    tent.put(sideways ? tent.half(big) - 0.98 : 0, sideways ? 0.3 : -0.57, big, { turn: sideways ? [-0.05, 0.13] : [-0.12, 0] });
  }
  if (keys) keys.on = keys.wants && !(slips.some((s) => s.on) && sideways && sittingIn()?.id !== 'slots'); // (news goes where it is: it's back in a moment)
  if (keys?.on) {
    const k = Math.min(0.42, atLeast(0.34, 250));
    keys.put(right(keys, k), 0.1 + k, k, { dist: 1.12, turn: [-0.04, -0.14] });
  }
  if (tag) tag.on = tag.wants && !away && !leftTaken;
  if (tag?.on) {
    const k = atLeast(0.034, 29);
    const w = tag.half(k);
    const [x, y] = mouseAt ?? [0, 0];
    const down = y > -0.8 ? y - k - 44 / S.px : y + k + 40 / S.px;
    tag.put(clamp(x, -1 + w, 1 - w), down, k, { dist: 0.9 });
  }
  for (const b of bubbles) b.place();
  placeTags(false);
}
/** How high up news goes, and whether there's only room for one. (Sat at something, your window taller
 *  than it's wide: over the machine, not on its buttons. Dragon Rush has a screen where it'd go.) */
const noteSpot = () => {
  const at = sittingIn()?.id;
  return !sideways ? [at ? 0.55 : -0.57, true] : at === 'slots' ? [-0.44, true] : [0.3, false];
};
/**
 * ⌚ A phone held up, you're sat at something and your watch comes up: the dial's right where the news
 * goes. So the news goes under it. A slip that's up already never slides across the dial: it folds away
 * and flips up again down there (none of that comes off its time), and there it stays till it's done.
 */
function underDial(s, dt) {
  if (sideways || !sittingIn()) return void (s.low = s.folded = false);
  if (!dialUp) {
    s.folded = false;
    if (s.k <= 0) s.low = false;
  } else if (s.k <= 0) {
    s.low = true;
    // (the dial's still on its way up, right past there: after it. Bad news doesn't wait)
    s.folded = performance.now() - dialUp < DIAL_RISE && s.msg?.tone !== 'lose';
  } else if (!s.low) s.until && s.until - performance.now() < 600 ? s.hide() : (s.folded = true); // (as good as done? Then that's it)
  if (s.folded && s.until) s.until += dt * 1000;
}
const noteSize = () => {
  const col = column();
  // (a phone on its side: as big as it'll go between the wheel, in the middle, and the buttons)
  if (col && sideways) return clamp((S.px * (S.aspect / 2 - 0.2) - col - 6) / 3.47, 44, 88) / S.px;
  return sideways ? atLeast(0.13, 88) : atLeast(0.062, 50);
};
const noteShape = () => (sideways ? 3.1 : clamp((0.92 * S.aspect) / noteSize(), 3, 7));

/** What's up, as boxes on the page (px): somebody talking to you keeps their bubble out from under them. */
export function paperBoxes() {
  if (!S) return [];
  const c = canvasRect(S.W.renderer.domElement);
  return [...slips, tent, keys]
    .filter((s) => s?.k > 0)
    .map((s) => {
      const w = (s.half() * c.width) / 2, h = (s.size * c.height) / 2;
      const x = c.left + ((s.at[0] + 1) / 2) * c.width, y = c.top + ((1 - s.at[1]) / 2) * c.height;
      return [x - w, y - h, x + w, y + h];
    });
}
let leftTaken = false;
let dialUp = 0; // when your arm started up for a glance at it (0: it's down)
const UNDER_DIAL = 0.312; // how high up a slip goes then: between the dial (its bottom edge's at 0.39) and the dealer's total and the big WIN (up to 0.23)
const DIAL_RISE = 260; // ms till the dial's past there (hands3d.js P.glance)
/** ⌚ Your watch is up: the click-to-play card on that side waits, and so does the tag on what you're looking
 *  at. glance: it's up at the side of your view (not in the middle: that's a proper look). */
export const leaveLeft = (on, glance = false) => {
  leftTaken = on;
  if (glance !== dialUp > 0) dialUp = glance ? performance.now() : 0;
};

// ---------- 🎴 a slip of card: news ----------
const EMOJI = /^((?:\p{Regional_Indicator}{2}|\p{Extended_Pictographic}[\ufe0f\u{1f3fb}-\u{1f3ff}]*(?:\u200d\p{Extended_Pictographic}[\ufe0f\u{1f3fb}-\u{1f3ff}]*)*))\s*/u;
const BALL = { red: '#b3122a', black: '#17151a', green: '#0f7a3f' };
const TONE = { win: '#0d7a3e', lose: '#a3121f' };
const slips = []; // the two there are, the newest first
function paintSlip(s) {
  const { text, ball, head, tone } = s.msg;
  s.shape(noteShape(), 224);
  s.paint((g, W, H) => {
    stock(g, W, H);
    let x = 34;
    const said = EMOJI.exec(text);
    let line = text;
    if (ball) {
      // the ball that came up, in the pocket's colour
      const r = H * 0.3;
      g.fillStyle = BALL[ball.color] ?? INK;
      g.beginPath();
      g.arc(x + r, H / 2, r, 0, Math.PI * 2);
      g.fill();
      g.lineWidth = 5;
      g.strokeStyle = GOLD;
      g.stroke();
      g.fillStyle = '#fff8e6';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = `900 ${Math.round(r * 1.1)}px ${SANS}`;
      g.fillText(ball.n, x + r, H / 2 + 4);
      x += r * 2 + 26;
    } else if (said) {
      line = text.slice(said[0].length);
      const r = H * (W / H > 5 ? 0.42 : 0.34);
      g.font = `${Math.round(r)}px ${SANS}`;
      g.fillStyle = INK;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(said[1], x + r * 0.55, H / 2 + 4, r * 1.3);
      x += r * 1.25 + 16;
    }
    const w = W - x - 32;
    if (head) {
      fit(g, head, x, H * 0.27, w, H * 0.2, { max: 32, weight: 800, font: CAPS, color: '#7a5a1e' });
      fit(g, line, x, H * 0.6, w, H * 0.5, { max: 62, weight: 800, color: TONE[tone] ?? INK });
    } else fit(g, line, x, H / 2, w, H - 44, { max: 48, min: 20, weight: 650, color: TONE[tone] ?? INK });
  });
}
function deck() {
  while (slips.length < 2) {
    const s = new Sheet({ a: 3.1, ch: 224 });
    s.redo = () => s.msg && paintSlip(s);
    s.put(0.8, 0.3);
    slips.push(s);
  }
}
/**
 * News: a slip of card flips up beside the wheel for as long as it takes to read. A second one goes in
 * front of the first. ball { n, color }, head, tone ('win' | 'lose'): how the croupier calls a number.
 */
export function notice(text, { ms = 0, ...more } = {}) {
  if (!stage()) return;
  const msg = { text: String(text ?? ''), ...more };
  if (!msg.text) return;
  ms ||= clamp(1700 + msg.text.length * 42, 2800, 7000);
  deck();
  // (said twice in a row: it's the same slip, a bit longer)
  if (slips[0].on && slips[0].msg?.text === msg.text) return void slips[0].show(ms);
  const s = slips.pop();
  slips.unshift(s);
  s.msg = msg;
  s.k = 0;
  paintSlip(s);
  s.show(ms);
}
/** Whatever number was called: never mind it (the board's been cleared). */
export function forget() {
  for (const s of slips) if (s.msg?.ball) s.hide();
}

// ---------- 🪧 the little tent card: how to get going ----------
let tent = null;
/** big: what to do. small: a line under it. null: put it away. */
export function tentCard(big, small = '') {
  if (!big) return void (tent && (tent.wants = false));
  if (!stage()) return;
  if (!tent) {
    tent = new Sheet({ a: 3.1, ch: 224 });
    tent.redo = () => tent.says && paintTent();
  }
  tent.wants = true;
  const says = big + '|' + small;
  if (tent.says === says) return;
  tent.says = says;
  paintTent();
}
function paintTent() {
  const [big, small] = tent.says.split('|');
  tent.shape(noteShape(), 224);
  tent.paint((g, W, H) => {
    stock(g, W, H, { bg: '#4a0d1a', bg2: '#2a060e', edge: '#5a1422' });
    fit(g, big, W / 2, small ? H * 0.38 : H / 2, W - 56, H * (small ? 0.44 : 0.72), { max: 46, weight: 800, font: CAPS, color: '#ffe2a0', align: 'center' });
    if (small) fit(g, small, W / 2, H * 0.74, W - 60, H * 0.26, { max: 30, weight: 600, color: '#f0dcc0', align: 'center' });
  });
}

// ---------- 🏷️ the brass tag on what you're looking at ----------
let tag = null;
let mouseAt = null;
const TAG_H = 64;
const TAG_W = 14; // (for its height)
const TAG_INK = { b: '#ffd98a', em: '#6df0a4', s: '#a79a8c' };
/** html: a line with <b>, <em> and <s> in it ('' : nothing there). */
export function aimTag(html) {
  if (!html) return void (tag && (tag.wants = false));
  if (!stage()) return;
  tag ??= new Sheet({ a: TAG_W, ch: TAG_H, r: 0.3, d: 0.1, rough: 0.4, still: true });
  tag.wants = true;
  if (tag.says === html) return;
  tag.says = html;
  paintTag(tag, html);
}
function paintTag(s, html) {
  const runs = runsOf(html);
  const g = s.g;
  let size = 34;
  let w = 0;
  const measure = () => {
    w = 0;
    for (const u of runs) (g.font = `${u.k === 'b' ? 800 : 600} ${size}px ${SANS}`), (w += u.w = g.measureText(u.t).width);
    return w;
  };
  while (measure() > TAG_W * TAG_H - 60 && size > 16) size -= 2;
  s.crop(clamp(Math.ceil(((w + 56) / TAG_H) * 4) / 4, 1.5, TAG_W)); // (quarters: a handful of lengths, cut once each)
  s.paint((g, W, H) => {
    g.fillStyle = '#17100d';
    g.fillRect(0, 0, W, H);
    g.fillStyle = '#c79a45';
    g.fillRect(0, 0, W, 3);
    g.fillRect(0, H - 3, W, 3);
    g.fillRect(0, 0, 8, 8);
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    let x = (W - w) / 2;
    for (const u of runs) {
      g.font = `${u.k === 'b' ? 800 : 600} ${size}px ${SANS}`;
      g.fillStyle = TAG_INK[u.k] ?? '#fff4d6';
      g.fillText(u.t, x, H / 2 + 2);
      x += u.w;
    }
  });
}
/** Where the free mouse is on your view ([-1 … 1, -1 … 1]; null: it's grabbed, the tag's by the crosshair). */
export function aimAt(p) {
  crosshair();
  mouseAt = p;
}

// ---------- 🔖 little tags along the bottom of your view: your bullets, your hearts, a dream's clock ----------
const tags = new Map();
/**
 * id: which one. says: what's on it (<b>, <em>, <s>; '' puts it away). y: how high (-1 … 1), k: its
 * height (out of the view's), px: never smaller than this, dream: it's one of the dream's.
 */
export function tagAt(id, says, { y = -0.86, k = 0.036, px = 28, dream = false } = {}) {
  let s = tags.get(id);
  if (!says) return void s?.hide();
  if (!stage()) return;
  if (!s) {
    s = new Sheet({ a: TAG_W, ch: TAG_H, r: 0.3, d: 0.1, rough: 0.4, still: true, dream });
    tags.set(id, s);
  }
  s.on = true;
  s.spot = [y, k, px];
  if (s.says === says) return;
  s.says = says;
  paintTag(s, says);
}
function placeTags(dreaming) {
  for (const s of tags.values()) {
    if (!s.on || s.dream !== dreaming) continue;
    const [y, k, px] = s.spot;
    // (a long one in a narrow window: as wide as there's room for)
    const size = Math.min(atLeast(k, px), (0.96 * S.aspect) / (s.wide ?? s.a));
    s.put(0, y, size, { dist: 0.9 });
  }
}

// ---------- 🪦 a card to stop and look at, in the middle: how it ended ----------
const bigs = {};
/** which: 'dead' | 'dream' … card: { head, text, foot, stone } or null (away with it). */
export function bigCard(which, card, { dream = false } = {}) {
  if (!card) return void bigs[which]?.hide();
  if (!stage()) return;
  const s = (bigs[which] ??= new Sheet({ a: 2.1, ch: 400, r: 0.07, d: 0.05, dream }));
  s.paint((g, W, H) => {
    const ink = card.stone ? '#e9e4da' : INK;
    stock(g, W, H, card.stone ? { bg: '#6d6a68', bg2: '#3c3a3b', edge: '#55524f', rule: '#8f8b86', inset: 16 } : { inset: 16 });
    fit(g, card.head, W / 2, H * 0.27, W - 90, H * 0.26, { max: 72, weight: 900, font: CAPS, color: card.stone ? '#fff6e6' : '#7a1526', align: 'center' });
    fit(g, card.text, W / 2, H * (card.foot ? 0.55 : 0.64), W - 100, H * (card.foot ? 0.26 : 0.4), { max: 38, weight: 600, color: ink, align: 'center' });
    if (card.foot) fit(g, card.foot, W / 2, H * 0.82, W - 100, H * 0.16, { max: 46, weight: 800, color: card.stone ? '#ffd98a' : '#0d7a3e', align: 'center' });
  });
  s.k = 0;
  s.put(0, 0.02, Math.min(0.24, (0.9 * S.aspect) / 2.1), { dist: 1.02 });
  s.show();
}

// ---------- ⌨️ the laminated card with your keys on it ----------
let keys = null;
/** card: { title, rows: [[key, what]], out: [key, what] | null } (controls.js), or null: away with it. */
export function keyCard(card) {
  if (!card) return void (keys && (keys.wants = false));
  if (!stage()) return;
  keys ??= new Sheet({ a: 0.98, ch: 640, r: 0.035, d: 0.012, rough: 0.3 });
  keys.wants = true;
  const says = JSON.stringify(card);
  if (keys.says === says) return;
  keys.says = says;
  keys.paint((g, W, H) => {
    stock(g, W, H, { bg: '#fbf7ec', bg2: '#ece2ca', edge: '#e6dcc4', inset: 14 });
    fit(g, card.title, W / 2, 54, W - 80, 46, { max: 36, weight: 800, font: CAPS, color: '#7a1526', align: 'center' });
    g.fillStyle = GOLD;
    g.fillRect(60, 86, W - 120, 2);
    const rows = [...card.rows, ...(card.out ? [card.out] : [])];
    const lh = Math.min(56, (H - 116 - 52) / rows.length);
    const capSize = Math.min(25, lh * 0.5);
    let kw = 0;
    g.font = `800 ${capSize}px ${SANS}`;
    const caps = rows.map(([k]) => String(k).split(' / '));
    const wide = caps.map((c) => c.reduce((s, k) => s + Math.max(capSize * 1.5, g.measureText(k).width + 18) + 8, -8));
    kw = Math.min(W * 0.46, Math.max(...wide));
    rows.forEach(([, what], i) => {
      const y = 104 + lh * (i + 0.5);
      let x = 40 + kw - Math.min(kw, wide[i]);
      for (const k of caps[i]) {
        g.font = `800 ${capSize}px ${SANS}`;
        const w = Math.max(capSize * 1.5, g.measureText(k).width + 18);
        const h = lh * 0.74;
        g.fillStyle = '#8f8064';
        g.beginPath();
        g.roundRect(x, y - h / 2 + 3, w, h, 7);
        g.fill();
        g.fillStyle = '#fffdf6';
        g.strokeStyle = '#8f8064';
        g.lineWidth = 2;
        g.beginPath();
        g.roundRect(x, y - h / 2, w, h, 7);
        g.fill();
        g.stroke();
        g.fillStyle = INK;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(k, x + w / 2, y + 1, w - 6);
        x += w + 8;
      }
      const last = card.out && i === rows.length - 1;
      fit(g, what, 40 + kw + 18, y, W - kw - 40 - 18 - 34, lh, { max: Math.min(27, lh * 0.56), min: 13, weight: last ? 800 : 600, color: last ? '#7a1526' : INK, lead: 1.02 });
    });
    fit(g, card.foot || '? puts this card away · it’s in your phone’s Settings too', W / 2, H - 32, W - 70, 26, { max: 20, weight: 600, color: '#86734f', align: 'center' });
  });
}

// ---------- 💬 what somebody's saying, over their head ----------
const bubbles = [];
const _p = new THREE.Vector3();
/** where(v): puts the spot over their head in v (the hall's units). false: you can't see them. */
export function speech(where) {
  const b = {
    t: 0,
    sheet: null,
    /** They say it, for so many seconds. */
    say(text, secs = 3) {
      if (!stage() || !text) return;
      const s = (b.sheet ??= new Sheet({ a: 2, ch: 128, r: 0.2, d: 0.05, glow: 0.42, still: true }));
      const F = 34;
      s.g.font = `700 ${F}px ${SANS}`;
      const lines = wrap(s.g, text, 430);
      const w = Math.max(90, ...lines.map((l) => s.g.measureText(l).width)) + 56;
      const h = lines.length * F * 1.2 + 40;
      b.tail = 26 / h;
      b.h = h;
      s.shape(w / h, Math.round(h), { r: Math.min(0.42, 26 / h), d: 7 / h, tail: b.tail });
      s.paint((g, W, H) => {
        g.fillStyle = '#fffaf0';
        g.fillRect(0, 0, W, H);
        g.fillStyle = INK;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.font = `700 ${F}px ${SANS}`;
        lines.forEach((l, i) => g.fillText(l, W / 2, H / 2 + (i - (lines.length - 1) / 2) * F * 1.2 + 2));
        g.fillStyle = '#e9dcc0';
        g.fillRect(0, 0, 8, 8);
      });
      b.until = performance.now() + secs * 1000;
    },
    hush: () => (b.until = 0),
    place() {
      const s = b.sheet;
      if (!s) return;
      const cam = S.W.camera;
      const seen = performance.now() < b.until && where(_p) !== false;
      let far = 0;
      if (seen) {
        far = _p.distanceTo(cam.position);
        _p.project(cam);
      }
      s.on = seen && _p.z < 1 && Math.abs(_p.x) < 1.25 && Math.abs(_p.y) < 1.4;
      if (!s.on) return;
      // (as big as it reads: it hardly shrinks with them, or you'd need glasses)
      const size = ((b.h * 0.5) / S.px) * clamp(34 / far, 0.72, 1.2) * clamp(S.px / 800, 0.85, 1.5);
      const w = s.half(size);
      s.put(clamp(_p.x, -1 + w, 1 - w), clamp(_p.y + size * (1 + b.tail * 2), -0.9 + size, 0.88 - size), size, { dist: 2 });
    },
  };
  bubbles.push(b);
  return b;
}

/** Everything that might be wanted in a hurry, made and got ready now (main.js, behind the curtain). */
export function readyPaper() {
  if (!stage()) return;
  crosshair();
  washer();
  deck();
}
