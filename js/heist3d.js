// 🦹 DAVE'S BIG SCORE, in 3D, from your own eyes (through a balaclava). Three sets in one scene, far
// enough apart that the fog hides each from the others, and you're in each in turn: the service
// corridor behind the STAFF ONLY door (Dave hands you a balaclava, then the red lasers come at you),
// the vault door with its roulette-numbered dial (Dave's napkin taped beside it), and the aisle out
// past the slots, riding pillion on Grandma's mobility scooter round security, the waiter and one
// extremely committed wet-floor sign. Everything you touch is in the room, nothing's a button on the
// screen: the heat and the clock are on the watch on your wrist, and Dave talks in a speech bubble.
// (The bits every event room needs, the studio too, are up top: words in the room, things you can
// click, and warming the shaders up before you walk in.)

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Stage3D, texFrom } from './kitchen3d.js';
import { buildAvatar, DEFAULT_LOOK } from './avatar.js';
import { buildDave } from './dave.js';
import { getRenderer, world, toWorld } from './world.js';
import { BEAM_SPEED, GAP, gapX, jumpH, ACT_T, STEP, NUMS, LANES, SCOOT_SPEED } from './heist-math.js';

const lerp = THREE.MathUtils.lerp;
const ease = (dt, k) => 1 - Math.exp(-dt * k);
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const calm = () => document.body.classList.contains('reduce-motion');
const std = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...extra });
const TAU = Math.PI * 2;
const FONT = 'Inter, system-ui, sans-serif';
function mesh(geo, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  return m;
}
// someone who's not in it after all: out of the scene, and their bits off the GPU
// (their materials stay: the shaders they made are the same everybody else's are drawn with)
function forget(root) {
  root.removeFromParent();
  root.traverse((o) => {
    o.geometry?.dispose();
    [].concat(o.material || []).forEach((m) => m.map?.dispose());
  });
}

// ============================================================ 🧰 what every event room uses

// (painted by the CPU: a graphics-card canvas has the card build shaders of its own for its words
// and glows the first time, and the casino's next frame waits behind that: the crew board at
// midnight, every speech bubble. One painted in memory just goes up as a texture)
export function paint(w, h, draw = () => {}) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d', { willReadFrequently: true }), w, h);
  return c;
}
function rounded(g, x, y, w, h, r) {
  g.beginPath();
  if (g.roundRect) g.roundRect(x, y, w, h, r);
  else g.rect(x, y, w, h);
}
/** Text broken into lines no wider than maxW (at the context's font). */
function wrap(g, text, maxW) {
  const out = [];
  for (const para of String(text).split('\n')) {
    let line = '';
    for (const word of para.split(/\s+/)) {
      const t = line ? `${line} ${word}` : word;
      if (line && g.measureText(t).width > maxW) {
        out.push(line);
        line = word;
      } else line = t;
    }
    out.push(line);
  }
  return out;
}

const INK = { good: '#8affb0', bad: '#ff8a9a', win: '#ffdf7a', lose: '#ff8a9a' };
const fwd = new THREE.Vector3();
const side = new THREE.Vector3();
const rel = new THREE.Vector3();
const up = new THREE.Vector3();
/**
 * 💬 Words in the room itself: a speech bubble (or a big shouty banner) on a sprite, so it always
 * faces you. It hangs over someone's head (follow), or stays where it was put (at). The picture's
 * only repainted when the words change. However far away the speaker is, it's sized to be read:
 * px wide on the screen, or frac of the view's width if that's more (never off the edge).
 */
export class Bubble {
  constructor(stage, { px = 360, frac = 0.34, banner = false } = {}) {
    const c = (this.canvas = paint(banner ? 1024 : 768, banner ? 256 : 384));
    this.tex = new THREE.CanvasTexture(c);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.SpriteMaterial({ map: this.tex, transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false });
    this.sprite = new THREE.Sprite(mat);
    this.sprite.center.set(0.5, banner ? 0.5 : 0); // a bubble hangs off the tip of its tail
    this.sprite.renderOrder = 30;
    this.sprite.visible = false;
    this.stage = stage;
    this.banner = banner;
    this.px = px;
    this.frac = frac;
    this.aspect = c.height / c.width;
    this.fill = 1; // how much of the picture, from the bottom up, is bubble (the rest is see-through)
    this.follow = null;
    this.lift = 0;
    this.life = 0;
    this.pop = 1;
    this.text = null;
  }

  /** Say it. cls (banners): 'good' | 'bad' | 'win' | 'lose'. secs: how long it stays (0: till the next one). */
  show(text, { cls = '', secs = 0, follow = null, at = null, lift = 0 } = {}) {
    if (text !== this.text || cls !== this.cls) {
      this.text = text;
      this.cls = cls;
      if (this.banner) this.paintBanner(text, cls);
      else this.paintBubble(text);
    }
    this.follow = follow;
    this.lift = lift;
    if (at) this.sprite.position.copy(at);
    this.life = secs;
    this.pop = 0;
    this.sprite.visible = true;
    this.update(0);
  }
  hide() {
    this.sprite.visible = false;
    this.follow = null;
  }
  get on() {
    return this.sprite.visible;
  }

  paintBubble(text) {
    const c = this.canvas;
    const g = c.getContext('2d');
    const W = c.width;
    const H = c.height;
    const TAIL = 30;
    g.clearRect(0, 0, W, H);
    // big letters: it's shrunk only for a speech that wouldn't fit otherwise
    let size = 44;
    let lines;
    for (;;) {
      g.font = `700 ${size}px ${FONT}`;
      lines = wrap(g, text, W - 90);
      if (lines.length * size * 1.25 + 40 <= H - TAIL - 6 || size <= 28) break;
      size -= 2;
    }
    const lh = size * 1.25;
    lines = lines.slice(0, Math.floor((H - TAIL - 46) / lh));
    const w = Math.min(W - 8, Math.max(...lines.map((l) => g.measureText(l).width)) + 60);
    const h = lines.length * lh + 36;
    this.fill = (h + TAIL) / H;
    const x = (W - w) / 2;
    const y = H - TAIL - h;
    g.fillStyle = '#ffffff';
    rounded(g, x, y, w, h, 30);
    g.fill();
    g.beginPath();
    g.moveTo(W / 2 - 20, y + h - 2);
    g.lineTo(W / 2, H - 2);
    g.lineTo(W / 2 + 20, y + h - 2);
    g.fill();
    g.fillStyle = '#1a1030';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    lines.forEach((l, i) => g.fillText(l, W / 2, y + 18 + lh * (i + 0.5)));
    this.tex.needsUpdate = true;
  }

  paintBanner(text, cls) {
    const c = this.canvas;
    const g = c.getContext('2d');
    const W = c.width;
    const H = c.height;
    g.clearRect(0, 0, W, H);
    let size = 120;
    g.font = `900 ${size}px Cinzel, Georgia, serif`;
    while (g.measureText(text).width > W - 60 && size > 30) g.font = `900 ${(size -= 6)}px Cinzel, Georgia, serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    g.lineWidth = size * 0.14;
    g.strokeStyle = 'rgba(0, 0, 0, 0.85)';
    g.strokeText(text, W / 2, H / 2);
    g.shadowColor = cls === 'good' ? 'rgba(40, 255, 120, 0.7)' : cls === 'win' ? 'rgba(255, 210, 63, 0.8)' : 'rgba(255, 40, 80, 0.75)';
    g.shadowBlur = 24;
    g.fillStyle = INK[cls] || '#fff4d6';
    g.fillText(text, W / 2, H / 2);
    g.shadowBlur = 0;
    this.tex.needsUpdate = true;
  }

  /** Each frame, once the room's camera is where it'll be drawn from. */
  update(dt) {
    const s = this.sprite;
    if (!s.visible) return;
    if (this.follow) {
      this.follow.getWorldPosition(s.position);
      s.position.y += this.lift;
    }
    // how wide it has to be, out there, to be `px` wide on the screen
    const st = this.stage;
    const cam = st.camera;
    const el = st.renderer.domElement;
    const vw = el.clientWidth || innerWidth;
    const vh = el.clientHeight || innerHeight;
    fwd.set(0, 0, -1).applyQuaternion(cam.quaternion);
    side.set(1, 0, 0).applyQuaternion(cam.quaternion);
    rel.copy(s.position).sub(cam.position);
    const d = Math.max(0.3, rel.dot(fwd));
    const tan = Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2);
    const px = Math.min(vw * 0.92, Math.max(this.px, vw * this.frac));
    const w = (px / vh) * 2 * d * tan;
    // never off the side of the screen: it slides along (its tail still points about right)
    const half = d * tan * (vw / vh) * 0.97;
    const x = rel.dot(side);
    const over = Math.max(0, x + w / 2 - half) - Math.max(0, -half - (x - w / 2));
    s.center.x = THREE.MathUtils.clamp(0.5 + over / w, 0.1, 0.9);
    if (!this.banner) {
      // nor off the top: it comes down in front of whoever's talking
      const top = rel.dot(up.set(0, 1, 0).applyQuaternion(cam.quaternion)) + w * this.aspect * this.fill;
      s.center.y = THREE.MathUtils.clamp((top - d * tan * 0.96) / (w * this.aspect), 0, this.fill * 0.6);
    }
    // it pops in, a touch too big, and settles
    this.pop = Math.min(1, this.pop + dt * 5);
    // (the casino draws a room scaled up to the hall's size, but a sprite's size isn't scaled with
    // it: without the wing's scale a bubble comes out a sixth of the size it should be)
    const k = (calm() ? 1 : 0.7 + 0.3 * this.pop + Math.sin(this.pop * Math.PI) * 0.12) * (st.wing?.s ?? 1);
    s.scale.set(w * k, w * this.aspect * k, 1);
    if (this.life > 0 && (this.life -= dt) <= 0) this.hide();
  }
}

const shown = (o) => {
  for (; o; o = o.parent) if (!o.visible) return false;
  return true;
};
/**
 * 🖱️ The things in a room you can touch: the mouse (or a finger) points, and a ray from the room's own
 * camera finds what's under it. In the casino that camera is the one the room was just drawn with,
 * so what you click is what you see.
 */
export class Clickables {
  constructor(stage) {
    this.stage = stage;
    this.list = [];
    this.ray = new THREE.Raycaster();
    this.v = new THREE.Vector2();
  }
  add(obj, id) {
    obj.userData.click = id;
    this.list.push(obj);
    return obj;
  }
  /** The pointer, in the camera's terms (-1…1), over the canvas the room's drawn on. */
  ndc(x, y, out = this.v) {
    const r = this.stage.renderer.domElement.getBoundingClientRect();
    return out.set(((x - r.left) / Math.max(1, r.width)) * 2 - 1, -((y - r.top) / Math.max(1, r.height)) * 2 + 1);
  }
  /** What's under the pointer: { id, obj, point } or null. */
  at(x, y) {
    const live = this.list.filter(shown);
    if (!live.length) return null;
    this.ray.setFromCamera(this.ndc(x, y), this.stage.camera);
    for (const hit of this.ray.intersectObjects(live, true)) {
      if (!shown(hit.object)) continue;
      let o = hit.object;
      while (o && o.userData.click == null) o = o.parent;
      if (o) return { id: o.userData.click, obj: o, point: hit.point };
    }
    return null;
  }
}

// ---------- 🔥 getting an event room ready to be seen, in idle moments ----------
// The casino draws a room two ways: through its archway (clipped to its walls) and, once an event has
// you, all of it with nothing clipped. Those are different shaders. A shader the GPU hasn't finished
// is a freeze on the first frame that draws it (the whole frame waits), and so is the first time
// three asks the GPU about one it has finished. So a room is built a slice at a time, its pictures
// are sent to the GPU one by one, both sets of shaders go off to be compiled in the background (a
// few at a time), and each is used once, in an idle moment, once the GPU says it's done. Until then
// room.primed is false, and world.js doesn't draw the room at all (you'd see an empty room for a
// moment at worst, never a frozen one).
const NO_PLANES = [];
const ONE_PLANE = [new THREE.Plane()];
const blank = new THREE.Scene();
const primedProgs = new WeakSet(); // linked and used once: drawing with these costs nothing
const matsOf = (o) => (!o.material ? [] : Array.isArray(o.material) ? o.material : [o.material]);
const MAPS = ['map', 'emissiveMap', 'alphaMap', 'roughnessMap', 'metalnessMap', 'normalMap', 'bumpMap'];
const idle = (fn) => (window.requestIdleCallback ? requestIdleCallback(fn, { timeout: 120 }) : setTimeout(() => fn(null), 16));
const SLICE = 6; // ms of work in one go, at most (a long task is 50)

export class Primer {
  constructor(stage) {
    this.stage = stage;
    this.r = stage.wing ? getRenderer() : null;
    this.jobs = []; // the building, a slice at a time (a job that returns true wants another go)
    this.todo = null; // then the pictures and the shaders, one small step each
    this.waiting = new Map(); // programs the GPU's still linking → since when
    this.cam = new THREE.PerspectiveCamera();
    this.off = false;
    this.queued = false;
    stage.primed = false;
  }

  /** Something to build before it's ready. */
  add(...fns) {
    this.jobs.push(...fns);
  }

  /** Off it goes, in idle moments. On its own (not in the casino) there's nothing to wait for: all of it now. */
  start() {
    if (!this.r?.compile) {
      this.finish();
      this.stage.primed = true;
      this.stage.onPrimed?.();
      return;
    }
    this.next();
  }

  /** Whatever's left of the building, right now (it's needed this instant). */
  finish() {
    while (this.jobs.length) if (this.jobs[0]() !== true) this.jobs.shift();
  }

  stop() {
    this.off = true;
  }

  next(wait = 0) {
    if (this.queued || this.off || this.stage.primed) return;
    this.queued = true;
    const go = () => idle((dl) => ((this.queued = false), this.next(this.work(dl))));
    if (wait) setTimeout(go, wait);
    else go();
  }

  /** A slice of it. What comes back: how long to leave the GPU be before the next (ms). */
  work(dl) {
    if (this.off || this.stage.primed) return 0;
    const t0 = performance.now();
    const more = () => performance.now() - t0 < SLICE && (!dl || dl.didTimeout || dl.timeRemaining() > 1);
    // 1. the building
    while (this.jobs.length) {
      if (this.jobs[0]() !== true) this.jobs.shift();
      if (!more()) return 0;
    }
    // 2. its pictures, then its shaders (a few new ones at a time: the GPU's queue stays short)
    if (!this.todo) this.plan();
    // (and a breather after each few: the GPU gets on with them before anything asks it a question)
    let fresh = 0;
    while (this.todo.length && fresh < 3) {
      fresh += this.todo.shift()() || 0;
      if (!more()) break;
    }
    if (this.todo.length || fresh) return fresh * 30;
    // 3. the GPU's answers: each program used once, as soon as it's done
    const now = performance.now();
    for (const [p, since] of this.waiting) {
      if (!p.program || p.usedTimes <= 0 || primedProgs.has(p)) {
        this.waiting.delete(p);
        continue;
      }
      // (a GPU that never says: after a good while it's simply asked)
      if (p.isReady && !p.isReady() && now - since < 10000) continue;
      const t1 = performance.now();
      p.getUniforms();
      p.getAttributes();
      primedProgs.add(p);
      this.waiting.delete(p);
      if (performance.now() - t1 > 4 || !more()) return 0; // (that one took a while: the rest next time)
    }
    if (this.waiting.size) return 40;
    this.stage.primed = true;
    this.stage.onPrimed?.();
    return 0;
  }

  plan() {
    const { scene } = this.stage;
    const r = this.r;
    const todo = (this.todo = []);
    const maps = new Set();
    scene.traverse((o) => matsOf(o).forEach((m) => MAPS.forEach((k) => m[k]?.isTexture && maps.add(m[k]))));
    for (const t of maps) todo.push(() => (r.initTexture(t), 0));
    // the shaders, a piece of the room at a time; lights are counted from the whole room (a piece
    // with a light inside would be counted twice: then it's the whole room in one go)
    let lit = false;
    for (const c of scene.children) if (!c.isLight) c.traverse((o) => (lit ||= !!o.isLight));
    const parts = lit ? [scene] : scene.children.filter((c) => !c.isLight);
    for (const planes of [this.stage.wing.planes, NO_PLANES]) for (const o of parts) todo.push(() => this.compile(o, planes));
  }

  /** One piece's shaders, as they'll be drawn with these clipping planes. How many were new. */
  compile(obj, planes) {
    const r = this.r;
    const before = r.info.programs?.length ?? 0;
    const was = r.clippingPlanes;
    const auto = r.info.autoReset;
    r.info.autoReset = false;
    try {
      // an empty render sets the renderer up with these planes (they're part of a shader)
      r.clippingPlanes = ONE_PLANE;
      r.render(blank, this.cam);
      r.clippingPlanes = planes;
      r.render(blank, this.cam);
      r.compile(obj, this.cam, this.stage.scene);
    } catch {
    } finally {
      r.clippingPlanes = was;
      r.info.autoReset = auto;
    }
    const now = performance.now();
    obj.traverse((o) =>
      matsOf(o).forEach((m) => {
        for (const p of r.properties.get(m).programs?.values() ?? []) if (!primedProgs.has(p) && !this.waiting.has(p)) this.waiting.set(p, now);
      })
    );
    return Math.max(0, (r.info.programs?.length ?? 0) - before); // (one let go meanwhile: none new)
  }
}

/**
 * The room's being cleared away: its materials go a little later than the rest, so their shaders are
 * still there for whatever's built next (the show's studio replacing the one you peeked at, the next
 * heist) and it's ready in a moment, with nothing to compile.
 */
export function keepShaders(stage, ms = 30000) {
  if (!stage.wing) return;
  const mats = new Set();
  stage.scene.traverse((o) => {
    if (!o.material) return;
    matsOf(o).forEach((m) => mats.add(m));
    o.material = null; // (so the room's own clear-up leaves them be)
  });
  setTimeout(() => mats.forEach((m) => (MAPS.forEach((k) => m[k]?.dispose?.()), m.dispose())), ms);
}

/**
 * It's over: your feet go where your eyes were (in the room's units), facing what you were looking at,
 * so gliding back out of the scene's view is barely a step, and you're standing in the room.
 */
export function standAt(stage, eye, look) {
  const W = world();
  const w = stage.wing;
  if (!W?.fp || !w) return;
  const fp = W.fp;
  const p = toWorld(w, new THREE.Vector3(eye.x, w.floor, eye.z));
  const q = toWorld(w, new THREE.Vector3(look.x, w.floor, look.z));
  fp.pos.set(p.x, 0, p.z);
  fp.vel?.set(0, 0, 0);
  fp.route = null;
  fp.yaw = Math.atan2(-(q.x - p.x), -(q.z - p.z));
  fp.pitch = 0;
}

// ============================================================ 🦹 the heist

const EYE = 1.7; // your eyes, in this room's units (the wing's own eye height: no jump as you glide in)
const VAULT_X = 60; // the sets
const AISLE_X = 120;
const DAVE_S = 0.42; // Dave, you-sized
const DAVE_FEET = 1.53 * DAVE_S;
const GUY_S = 0.5; // security and the waiter
const FEET = 1.53 * GUY_S;
const LOW_Y = 0.3; // jump these
const HIGH_Y = 1.45; // duck these
const DUCK = 0.8; // how far your eyes drop when you duck
const START = new THREE.Vector3(0, EYE, 0.8); // just inside the STAFF ONLY door, where Dave meets you
const DIAL = new THREE.Vector3(VAULT_X, 1.35, -0.42);
const AT_DIAL = new THREE.Vector3(VAULT_X, EYE, 1.25);
const REDS = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
const ZERO = new THREE.Vector2();
export const GRANDMA = { ...DEFAULT_LOOK, skin: '#f1c27d', hair: 'bun', hairColor: '#d9d9d9', face: 'grin', top: 'bathrobe', shirt: '#b8a0d8', glasses: 'monocle', build: 'slim', hat: 'balaclava' };
const GUARD = { ...DEFAULT_LOOK, skin: '#8d5524', hair: 'buzz', top: 'tux', shirt: '#1f1f24', glasses: 'shutters', hat: 'cap', face: 'cool', build: 'big' };
const WAITER = { ...DEFAULT_LOOK, skin: '#e0ac69', hair: 'short', hairColor: '#1c120c', facial: 'mustache', top: 'tux', neck: 'bowtie', face: 'shock' };

export class HeistScene extends Stage3D {
  /** look: your character (unused: you're behind your own eyes); crew: { grandma, marco, date }; laserSpeed from the crew's perks. */
  constructor(container, look, crew, laserSpeed = 1) {
    super(container, 62);
    const s = this.scene;
    s.background = new THREE.Color(0x07070c);
    s.fog = new THREE.Fog(0x07070c, 10, 30);
    s.add(new THREE.HemisphereLight(0xc8d0ff, 0x201018, 0.9));
    this.alarm = new THREE.PointLight(0xff2030, 0, 30, 1.2); // follows your eyes, louder with heat
    s.add(this.alarm);
    this.laserSpeed = laserSpeed;
    this.crew = crew;
    this.mode = 'intro';
    this.heat = 0; // what the watch says (heist.js keeps these current)
    this.left = null;
    this.lives = null;
    this.maxLives = 3;
    this.overtime = false;
    this.running = false; // the corridor (or the aisle) rushing at you: once it's GO
    this.busted = false;
    this.masked = false; // the balaclava's on
    this.c = null; // the corridor's maths (heist-math.js), set by heist.js
    this.g = null; // the getaway's
    this.dialAngle = 0;
    this.pointer = null; // where the mouse is: your eyes drift that way, a little
    this.pt = new THREE.Vector2();
    this.lookFree = true;
    this.lk = new THREE.Vector2();
    this.roll = 0;
    this.hot = null; // what the mouse is over
    this.focus = new THREE.Vector3();
    this.tmp = new THREE.Vector3();
    this.base = this.renderer.toneMappingExposure ?? 1;
    this.fade = 1;
    this.fading = 0;
    this.blinkThen = null;
    this.clicks = new Clickables(this);
    this.pool = { guard: [], waiter: [], sign: [] }; // what's in the way on the getaway (buildAisle)
    // where Dave meets you now; the rest a slice at a time while you're walked over (Primer)
    this.buildCorridor();
    this.buildIntro();
    this.bubble = new Bubble(this, { px: 360, frac: 0.34 });
    this.shout = new Bubble(this, { px: 460, frac: 0.5, banner: true });
    s.add(this.bubble.sprite, this.shout.sprite);
    this.setMode('intro');
    this.primer = new Primer(this);
    this.primer.add(() => this.buildVault(), () => this.buildAisle(), () => this.buildHud());
    for (let i = 0; i < 5; i++) this.primer.add(() => this.addToPool('guard'), () => this.addToPool('waiter'));
    this.primer.start();
  }

  /** Everything not built yet, now (it's needed this instant). */
  finishJobs() {
    this.primer.finish();
  }

  // keep: retired (world.js prebuild's rehearsal), its materials stay for good, shaders and all
  dispose(keep = false) {
    this.primer.stop();
    if (!keep) keepShaders(this);
    super.dispose(keep);
  }

  /** A heist set up ahead of time (behind the loading curtain, main.js venues) made ready for
   *  tonight: Grandma on the scooter (or not) as the crew says. Your look doesn't matter: you're
   *  behind your own eyes. Once. */
  adopt(look, crew, laserSpeed = 1) {
    if (this.adopted) return false;
    this.adopted = true;
    this.laserSpeed = laserSpeed;
    this.changed = false;
    this.crew = crew;
    // (no scooter yet: the aisle's still to be built, and it'll read the crew then)
    if (this.scooter && !!crew.grandma !== !!this.granny) {
      if (this.granny) {
        forget(this.granny.root);
        this.granny = null;
      } else {
        this.seatGranny();
        // she's new in here: her shaders got ready before the room's seen again (Primer)
        this.changed = true;
        this.primer.stop();
        this.primer = new Primer(this);
        this.primer.start();
      }
    }
    return true;
  }

  // ---------- 🔦 the corridor ----------
  buildCorridor() {
    const s = this.scene;
    const tiles = texFrom(paint(128, 128, (g) => {
      g.fillStyle = '#1c1c24';
      g.fillRect(0, 0, 128, 128);
      g.fillStyle = '#26262f';
      g.fillRect(2, 2, 60, 60);
      g.fillRect(66, 66, 60, 60);
    }), this.renderer);
    tiles.wrapS = tiles.wrapT = THREE.RepeatWrapping;
    tiles.repeat.set(2, 20);
    this.tiles = tiles;
    const floor = mesh(new THREE.PlaneGeometry(4, 40), new THREE.MeshStandardMaterial({ map: tiles, roughness: 0.3, metalness: 0.4 }), 0, 0, -14);
    floor.rotation.x = -Math.PI / 2;
    s.add(floor);
    const wall = std(0x2a2430, { roughness: 0.4, metalness: 0.2 });
    const wallGeo = new THREE.PlaneGeometry(40, 3.2);
    for (const side of [-1, 1]) {
      const w = mesh(wallGeo, wall, side * 2, 1.6, -14);
      w.rotation.y = (-side * Math.PI) / 2;
      s.add(w);
    }
    const ceiling = mesh(new THREE.PlaneGeometry(4, 40), std(0x141218, { roughness: 0.9 }), 0, 3.2, -14);
    ceiling.rotation.x = Math.PI / 2;
    s.add(ceiling);
    // ceiling strip lights, rushing past
    this.strips = [];
    const glow = new THREE.MeshBasicMaterial({ color: 0xcfe0ff });
    const stripGeo = new THREE.BoxGeometry(1.2, 0.05, 0.4);
    for (let i = 0; i < 10; i++) {
      const l = mesh(stripGeo, glow, 0, 3.15, -i * 4);
      s.add(l);
      this.strips.push(l);
    }
    // the lasers: a thin hot core in a soft red glow. One shape each, shared by every beam
    this.beamMat = new THREE.MeshBasicMaterial({ color: 0xff2030 });
    this.glowMat = new THREE.MeshBasicMaterial({ color: 0xff2030, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false });
    const core = new THREE.CylinderGeometry(0.025, 0.025, 1, 6);
    const halo = new THREE.CylinderGeometry(0.09, 0.09, 1, 8);
    this.bar = { core, halo }; // across the corridor (stretched to length)
    // a block of eight upright ones, 0.3 apart: half a laser wall, in one piece
    const block = (geo) => mergeGeometries(Array.from({ length: 8 }, (_, i) => geo.clone().scale(1, 3, 1).translate(i * 0.3, 1.5, 0)));
    this.block = { core: block(core), halo: block(halo) };
    this.beams = new THREE.Group();
    s.add(this.beams);
    // (never seen: they're here so the lasers' shaders are got ready with the rest)
    for (const sample of [this.laserBar(), this.laserBlock()]) {
      sample.visible = false;
      s.add(sample);
    }
  }

  laserBar(len = 4) {
    const g = new THREE.Group();
    for (const [geo, mat] of [[this.bar.core, this.beamMat], [this.bar.halo, this.glowMat]]) {
      const m = new THREE.Mesh(geo, mat);
      m.rotation.z = Math.PI / 2;
      m.scale.y = len;
      g.add(m);
    }
    return g;
  }
  laserBlock() {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(this.block.core, this.beamMat), new THREE.Mesh(this.block.halo, this.glowMat));
    return g;
  }

  /** heist.js hands over the corridor's maths: a beam for every planned one. */
  setCorridor(c) {
    this.c = c;
    this.beams.clear();
    for (const b of c.beams) {
      const g = new THREE.Group();
      if (b.kind === 'wall') {
        // two blocks of upright lasers, with the gap between them sliding left and right
        g.userData.blocks = [this.laserBlock(), this.laserBlock()];
        g.add(...g.userData.blocks);
      } else {
        const l = this.laserBar(4);
        l.position.y = b.kind === 'low' ? LOW_Y : HIGH_Y;
        g.add(l);
      }
      g.userData.beam = b;
      g.visible = false;
      this.beams.add(g);
    }
  }

  // ---------- 🦹 Dave, the crew board, and your balaclava ----------
  buildIntro() {
    const s = this.scene;
    const d = (this.dave = buildDave());
    d.root.scale.setScalar(DAVE_S);
    d.mug.visible = false; // (both hands busy tonight)
    // two balaclavas, in case one falls off
    const knit = (this.knit = std(0x1b1b20, { roughness: 1 }));
    const cap = mesh(new THREE.SphereGeometry(0.47, 18, 14), knit, 0, 0.04, 0);
    cap.scale.set(1, 1.15, 1);
    const slit = mesh(new THREE.BoxGeometry(0.4, 0.11, 0.06), std(0xf1c27d, { roughness: 0.65 }), 0, 0.08, 0.44);
    const peep = std(0x1a1a1a);
    for (const x of [-0.11, 0.11]) slit.add(mesh(new THREE.BoxGeometry(0.07, 0.04, 0.02), peep, x, 0, 0.03));
    const spare = mesh(new THREE.TorusGeometry(0.3, 0.1, 8, 20), knit, 0, 0.52, 0);
    spare.rotation.x = Math.PI / 2;
    d.head.add(cap, slit, spare);
    // the one he's holding out to you
    const held = (this.held = new THREE.Group());
    this.heldMat = std(0x1b1b20, { roughness: 1, emissive: 0xffc04a, emissiveIntensity: 0 });
    const sock = mesh(new THREE.SphereGeometry(0.3, 16, 12), this.heldMat);
    sock.scale.set(1, 1.3, 0.75);
    held.add(sock);
    for (const x of [-0.1, 0.1]) held.add(mesh(new THREE.BoxGeometry(0.12, 0.05, 0.05), std(0x4a4a52), x, 0.06, 0.22));
    held.position.set(0, -1.2, 0.05);
    d.armL.g.add(held);
    this.clicks.add(held, 'balaclava');

    // the crew board, on an easel: Dave's handwriting, Dave's spelling
    this.boardCanvas = paint(512, 384);
    this.boardTex = texFrom(this.boardCanvas, this.renderer);
    const easel = (this.easel = new THREE.Group());
    easel.position.set(-0.8, 0, -2.1);
    easel.rotation.y = 0.3;
    const wood = std(0x6b4a2a, { roughness: 0.9 });
    const legGeo = new THREE.BoxGeometry(0.04, 1.5, 0.04);
    for (const x of [-0.42, 0.42]) easel.add(mesh(legGeo, wood, x, 0.75, 0));
    const back = mesh(legGeo, wood, 0, 0.72, -0.28);
    back.rotation.x = -0.35;
    easel.add(back);
    easel.add(mesh(new THREE.BoxGeometry(1.16, 0.88, 0.04), std(0x9aa3ad, { metalness: 0.6, roughness: 0.4 }), 0, 1.45, 0.02));
    easel.add(mesh(new THREE.PlaneGeometry(1.1, 0.82), new THREE.MeshStandardMaterial({ map: this.boardTex, roughness: 0.5 }), 0, 1.45, 0.045));
    s.add(easel);
    this.daveAs('intro');
  }

  /** Write on the crew board: a title, and lines ({ t, ok }: ok false is crossed out). */
  board(title, rows = []) {
    const g = this.boardCanvas.getContext('2d');
    g.fillStyle = '#f4f4ef';
    g.fillRect(0, 0, 512, 384);
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    g.fillStyle = '#c0182a';
    let size = 44;
    g.font = `700 ${size}px "Comic Sans MS", "Segoe Print", cursive`;
    while (g.measureText(title).width > 470 && size > 20) g.font = `700 ${(size -= 3)}px "Comic Sans MS", "Segoe Print", cursive`;
    g.fillText(title, 22, 44);
    let y = 104;
    for (const r of rows) {
      g.font = '700 25px "Comic Sans MS", "Segoe Print", cursive';
      const lines = wrap(g, r.t, 470).slice(0, 2);
      g.fillStyle = r.ok === false ? '#8a8a8a' : '#1a2a6a';
      for (const l of lines) {
        g.fillText(l, 22, y);
        if (r.ok === false) {
          g.strokeStyle = '#c0182a';
          g.lineWidth = 3;
          g.beginPath();
          g.moveTo(18, y + 2);
          g.lineTo(26 + g.measureText(l).width, y - 2);
          g.stroke();
        }
        y += 32;
      }
      y += 10;
      if (y > 370) break;
    }
    this.boardTex.needsUpdate = true;
  }

  /** Where Dave is and what he's doing: 'intro' (handing you a balaclava), 'win' (dabbing), 'driver',
   *  'runner' (away up the aisle with the other bag) or 'gone' (he always gets away). */
  daveAs(role) {
    const d = this.dave;
    this.daveRole = role;
    this.daveRun = null;
    d.root.removeFromParent();
    d.root.visible = role !== 'gone';
    d.root.rotation.set(0, 0, 0);
    d.body.rotation.set(0, 0, 0);
    d.body.position.y = 0;
    d.head.rotation.set(0, 0, 0);
    d.legs.forEach((l) => l.rotation.set(0, 0, 0));
    d.armL.g.rotation.set(0, 0, 0);
    d.armR.g.rotation.set(0, 0, 0);
    this.held.visible = role === 'intro';
    if (role === 'driver') {
      this.scooter.add(d.root);
      d.root.position.set(0, 0.66, -0.15);
      d.root.rotation.y = Math.PI;
      d.legs.forEach((l) => l.rotation.set(-1.4, 0, 0));
      return;
    }
    this.scene.add(d.root);
    if (role === 'runner') {
      d.root.position.set(AISLE_X, DAVE_FEET, -9);
      d.root.rotation.y = Math.PI;
    } else d.root.position.set(0.38, DAVE_FEET, -1.5);
  }

  /** GO GO GO: he's off down the corridor, and that's the last you'll see of him for a while. */
  daveGo() {
    this.held.visible = false;
    this.daveRun = 0;
  }

  animDave(dt, t) {
    const d = this.dave;
    if (!d.root.visible) return;
    const role = this.daveRole;
    if (this.daveRun != null) {
      const k = (this.daveRun += dt);
      d.root.rotation.y = lerp(d.root.rotation.y, Math.PI, ease(dt, 12));
      d.root.position.z = -1.5 - Math.max(0, k - 0.25) * 6;
      const pace = Math.sin(t * 16);
      d.legs[0].rotation.x = pace * 0.9;
      d.legs[1].rotation.x = -pace * 0.9;
      d.armL.g.rotation.set(-pace * 0.9, 0, 0);
      d.armR.g.rotation.set(pace * 0.9, 0, 0);
      if (k > 2.2) (d.root.visible = false), (this.daveRun = null);
      return;
    }
    if (role === 'intro' || role === 'win') {
      d.body.rotation.z = Math.sin(t * 1.5) * 0.04;
      d.head.rotation.set(this.bubble.on && this.bubble.follow ? Math.sin(t * 14) * 0.05 : 0, Math.sin(t * 0.7) * 0.15, 0);
      if (role === 'intro') {
        d.armL.g.rotation.set(-1.35 + Math.sin(t * 2) * 0.05, 0, 0.12); // here. put this on.
        d.armR.g.rotation.set(-0.2, 0, 0.15);
        this.heldMat.emissiveIntensity = this.hot === 'balaclava' ? 0.45 : calm() ? 0.12 : 0.08 + 0.08 * Math.sin(t * 4);
      } else {
        // the dab. he's been practising
        d.armR.g.rotation.set(0, 0, 2.4);
        d.armL.g.rotation.set(-1.7, 0, -1.25);
        d.head.rotation.set(0.5, -0.3, 0.3);
      }
    } else if (role === 'driver') {
      d.armL.g.rotation.set(-1.2, 0, 0.2);
      d.armR.g.rotation.set(-1.2, 0, -0.2);
      d.head.rotation.z = Math.sin(t * 3) * 0.1;
    }
  }

  // ---------- 🔐 the vault ----------
  buildVault() {
    const s = this.scene;
    const X = VAULT_X;
    const steel = std(0x9aa3ad, { metalness: 0.9, roughness: 0.3 });
    const bright = std(0xd8dde2, { metalness: 1, roughness: 0.2 });
    s.add(mesh(new THREE.BoxGeometry(10, 5, 0.5), std(0x3a3540, { roughness: 0.8 }), X, 2.5, -0.95));
    const floor = mesh(new THREE.PlaneGeometry(10, 8), std(0x26262c, { roughness: 0.9 }), X, 0, 3);
    floor.rotation.x = -Math.PI / 2;
    s.add(floor);
    const door = mesh(new THREE.CylinderGeometry(1.25, 1.25, 0.3, 48), steel, X, 1.35, -0.6);
    door.rotation.x = Math.PI / 2;
    s.add(door);
    s.add(mesh(new THREE.TorusGeometry(1.25, 0.05, 8, 64), bright, X, 1.35, -0.45));
    const boltGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.08, 12);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      const bolt = mesh(boltGeo, bright, X + Math.cos(a) * 1.08, 1.35 + Math.sin(a) * 1.08, -0.43);
      bolt.rotation.x = Math.PI / 2;
      s.add(bolt);
    }
    // the big spoked handle, which does nothing until the dial says so
    const handle = new THREE.Group();
    handle.position.set(X + 0.72, 1.35, -0.38);
    handle.add(mesh(new THREE.TorusGeometry(0.2, 0.025, 8, 32), bright));
    for (let i = 0; i < 3; i++) {
      const spoke = mesh(new THREE.BoxGeometry(0.4, 0.03, 0.03), bright);
      spoke.rotation.z = (i / 3) * Math.PI;
      handle.add(spoke);
    }
    s.add(handle);
    // the dial: roulette numbers round the edge (red, black, and one green zero)
    const face = texFrom(paint(512, 512, (g) => {
      g.fillStyle = '#16161a';
      g.beginPath();
      g.arc(256, 256, 256, 0, TAU);
      g.fill();
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = '800 30px Georgia, serif';
      for (let n = 0; n < NUMS; n++) {
        const a = n * STEP - Math.PI / 2; // n sits n steps clockwise of the top: turn the dial n steps anticlockwise to bring it up
        g.save();
        g.translate(256 + Math.cos(a) * 215, 256 + Math.sin(a) * 215);
        g.rotate(a + Math.PI / 2);
        g.fillStyle = n === 0 ? '#2ecc71' : REDS.has(n) ? '#ff4a5a' : '#f2f2f2';
        g.fillText(String(n), 0, 0);
        g.restore();
        g.strokeStyle = 'rgba(255,255,255,0.5)';
        g.lineWidth = 3;
        g.beginPath();
        g.moveTo(256 + Math.cos(a) * 248, 256 + Math.sin(a) * 248);
        g.lineTo(256 + Math.cos(a) * 236, 256 + Math.sin(a) * 236);
        g.stroke();
      }
      const grad = g.createRadialGradient(256, 236, 10, 256, 256, 170);
      grad.addColorStop(0, '#d8dde2');
      grad.addColorStop(1, '#5a636c');
      g.fillStyle = grad;
      g.beginPath();
      g.arc(256, 256, 170, 0, TAU);
      g.fill();
      g.fillStyle = '#16161a';
      g.font = '900 34px Georgia, serif';
      g.fillText('CLUB', 256, 236);
      g.fillText('JACKPOT', 256, 276);
    }), this.renderer);
    s.add(mesh(new THREE.RingGeometry(0.34, 0.41, 48), std(0x2a2a30, { metalness: 0.8, roughness: 0.3 }), X, DIAL.y, DIAL.z - 0.01));
    this.dial = new THREE.Group();
    this.dial.position.copy(DIAL);
    this.dial.add(mesh(new THREE.CircleGeometry(0.34, 64), new THREE.MeshStandardMaterial({ map: face, roughness: 0.35, metalness: 0.3 })));
    const knob = mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.08, 24), std(0x2a2a30, { metalness: 0.8, roughness: 0.3 }), 0, 0, 0.04);
    knob.rotation.x = Math.PI / 2;
    this.dial.add(knob);
    s.add(this.dial);
    this.clicks.add(this.dial, 'dial');
    const pointer = mesh(new THREE.ConeGeometry(0.035, 0.08, 3), std(0xffd34d, { metalness: 1, roughness: 0.25, emissive: 0x553300 }), X, DIAL.y + 0.38, DIAL.z + 0.02);
    pointer.rotation.z = Math.PI;
    s.add(pointer);
    // three lamps over the dial: one goes green per number
    const lampGeo = new THREE.SphereGeometry(0.045, 14, 10);
    this.lamps = [-0.15, 0, 0.15].map((x) => {
      const m = std(0x400a0a, { emissive: 0xff2020, emissiveIntensity: 0.6 });
      s.add(mesh(lampGeo, m, X + x, 1.84, -0.42));
      return m;
    });
    // Dave's napkin, taped up beside it (heist.js writes the code on it)
    this.napCanvas = paint(256, 192);
    this.napTex = texFrom(this.napCanvas, this.renderer);
    const nap = mesh(new THREE.PlaneGeometry(0.42, 0.32), new THREE.MeshStandardMaterial({ map: this.napTex, roughness: 1 }), X - 0.7, 1.42, -0.43);
    nap.rotation.z = 0.1;
    s.add(nap);
    const spot = new THREE.SpotLight(0xfff0d0, 30, 9, 0.7, 0.5, 1.2);
    spot.position.set(X + 0.6, 3.2, 2.4);
    spot.target.position.set(X, 1.35, -0.45);
    s.add(spot, spot.target);
  }

  /** The napkin: the code, oldest first, and Dave's beer over whatever he wasn't sure of. */
  napkin(nap) {
    const g = this.napCanvas.getContext('2d');
    g.fillStyle = '#f6f1e4';
    g.fillRect(0, 0, 256, 192);
    g.strokeStyle = 'rgba(0, 0, 0, 0.08)';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(128, 0);
    g.lineTo(128, 192);
    g.moveTo(0, 96);
    g.lineTo(256, 96);
    g.stroke();
    g.fillStyle = '#2a2a2a';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = '700 22px "Comic Sans MS", "Segoe Print", cursive';
    g.fillText('THE CODE (mostly)', 128, 32);
    nap.code.forEach((n, i) => {
      const x = 48 + i * 80;
      if (nap.smudged[i]) {
        // the beer got this one
        g.fillStyle = 'rgba(176, 120, 40, 0.55)';
        g.beginPath();
        g.ellipse(x, 112, 34, 28, 0.3, 0, TAU);
        g.fill();
        g.fillStyle = 'rgba(42, 42, 42, 0.5)';
        g.font = '700 46px "Comic Sans MS", "Segoe Print", cursive';
        g.fillText('?', x, 114);
      } else {
        g.fillStyle = '#2a2a2a';
        g.font = '700 48px "Comic Sans MS", "Segoe Print", cursive';
        g.fillText(String(n), x, 114);
      }
    });
    g.font = '700 18px "Comic Sans MS", "Segoe Print", cursive';
    g.fillStyle = '#2a2a2a';
    g.fillText('ur last 3 numbers. - D', 128, 170);
    this.napTex.needsUpdate = true;
  }

  /** Where the dial's middle is on the screen (heist.js turns it round that point). */
  dialScreen() {
    const v = this.tmp.copy(DIAL).project(this.camera);
    const r = this.renderer.domElement.getBoundingClientRect();
    return { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height };
  }

  // ---------- 🛵 the aisle ----------
  buildAisle() {
    const s = this.scene;
    const carpet = texFrom(paint(128, 128, (g) => {
      g.fillStyle = '#5a0f1e';
      g.fillRect(0, 0, 128, 128);
      g.strokeStyle = '#d4a43a';
      g.lineWidth = 4;
      g.beginPath();
      g.arc(64, 64, 34, 0, TAU);
      g.stroke();
      g.fillStyle = '#1b6b6b';
      for (const [x, y] of [[0, 0], [128, 0], [0, 128], [128, 128], [64, 64]]) {
        g.beginPath();
        g.arc(x, y, 14, 0, TAU);
        g.fill();
      }
    }), this.renderer);
    carpet.wrapS = carpet.wrapT = THREE.RepeatWrapping;
    carpet.repeat.set(3, 24);
    this.carpet = carpet;
    const floor = mesh(new THREE.PlaneGeometry(6, 48), new THREE.MeshStandardMaterial({ map: carpet, roughness: 1 }), AISLE_X, 0, -18);
    floor.rotation.x = -Math.PI / 2;
    s.add(floor);
    // slot machines down both sides, rushing past, still flashing at nobody
    this.slots = [];
    const cab = std(0x2a1640, { metalness: 0.6, roughness: 0.35 });
    const cabGeo = new THREE.BoxGeometry(0.9, 1.9, 0.8);
    const screenGeo = new THREE.PlaneGeometry(0.62, 0.5);
    for (let i = 0; i < 16; i++) {
      const side = i % 2 ? 1 : -1;
      const g = new THREE.Group();
      g.add(mesh(cabGeo, cab, 0, 0.95, 0));
      const screen = std(0x000000, { emissive: new THREE.Color().setHSL(Math.random(), 1, 0.5), emissiveIntensity: 1.2 });
      const sc = mesh(screenGeo, screen, -side * 0.451, 1.3, 0);
      sc.rotation.y = (-side * Math.PI) / 2;
      g.add(sc);
      g.position.set(AISLE_X + side * 3.4, 0, -Math.floor(i / 2) * 3);
      s.add(g);
      this.slots.push({ g, screen });
    }
    const top = new THREE.PointLight(0xffd8a0, 30, 16, 1.2);
    top.position.set(AISLE_X, 5, 1);
    s.add(top);

    // the getaway vehicle: a red mobility scooter with a basket (for the loot), and a seat for two. ish.
    const sc = (this.scooter = new THREE.Group());
    sc.position.set(AISLE_X, 0, 0);
    const red = std(0xc0182a, { metalness: 0.4, roughness: 0.35 });
    const black = std(0x16161a, { roughness: 0.8 });
    sc.add(mesh(new THREE.BoxGeometry(0.7, 0.18, 1.5), red, 0, 0.28, 0));
    sc.add(mesh(new THREE.BoxGeometry(0.55, 0.12, 0.85), black, 0, 0.5, 0.2)); // the seat
    const wheelGeo = new THREE.CylinderGeometry(0.16, 0.16, 0.1, 16);
    for (const [x, z] of [[-0.32, 0.55], [0.32, 0.55], [-0.32, -0.55], [0.32, -0.55]]) {
      const w = mesh(wheelGeo, black, x, 0.16, z);
      w.rotation.z = Math.PI / 2;
      sc.add(w);
    }
    sc.add(mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.9, 8), black, 0, 0.75, -0.62));
    sc.add(mesh(new THREE.BoxGeometry(0.7, 0.05, 0.05), black, 0, 1.2, -0.62));
    sc.add(mesh(new THREE.BoxGeometry(0.5, 0.3, 0.35), std(0xd9b25a, { roughness: 1 }), 0, 1.0, -0.85)); // the basket
    this.bag = mesh(new THREE.SphereGeometry(0.2, 12, 10), std(0x8a6a3a, { roughness: 1 }), 0, 1.25, -0.85);
    sc.add(this.bag);
    this.flag = mesh(new THREE.PlaneGeometry(0.3, 0.2), new THREE.MeshBasicMaterial({ color: 0xff7a1a, side: THREE.DoubleSide }), 0.12, 1.9, 0.7);
    sc.add(this.flag, mesh(new THREE.CylinderGeometry(0.01, 0.01, 1.2, 4), black, 0, 1.4, 0.7));
    s.add(sc);
    if (this.crew.grandma) this.seatGranny();
    // what's in the way: a few of each, reused as the aisle rushes past. The signs now; security and
    // the waiters a frame at a time while you're busy with the lasers (they're people: they take a while)
    const sign = texFrom(paint(128, 160, (g) => {
      g.fillStyle = '#ffd400';
      g.fillRect(0, 0, 128, 160);
      g.fillStyle = '#111';
      g.font = '900 54px sans-serif';
      g.textAlign = 'center';
      g.fillText('⚠', 64, 66);
      g.font = '900 22px sans-serif';
      g.fillText('WET', 64, 108);
      g.fillText('FLOOR', 64, 138);
    }), this.renderer);
    const signMat = new THREE.MeshStandardMaterial({ map: sign, side: THREE.DoubleSide, roughness: 0.5 });
    const signGeo = new THREE.PlaneGeometry(0.6, 0.85);
    this.make = {
      guard: () => {
        const a = buildAvatar(GUARD);
        a.root.scale.setScalar(GUY_S);
        a.root.position.y = FEET;
        a.armL.g.rotation.set(0, 0, -1.2); // arms out: you shall not pass
        a.armR.g.rotation.set(0, 0, 1.2);
        a.root.userData.av = a;
        return a.root;
      },
      waiter: () => {
        const a = buildAvatar(WAITER);
        a.root.scale.setScalar(GUY_S);
        a.root.position.y = FEET;
        a.armL.g.rotation.set(-1.5, 0, 0);
        const tray = mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.04, 20), std(0xd8dde2, { metalness: 1, roughness: 0.2 }), 0, -1, 0.3);
        tray.add(mesh(new THREE.CylinderGeometry(0.07, 0.05, 0.3, 10), std(0xffbe3c, { transparent: true, opacity: 0.8 }), 0.1, 0.17, 0));
        a.armL.g.add(tray);
        return a.root;
      },
      sign: () => {
        const g = new THREE.Group();
        for (const side of [-1, 1]) {
          const p = mesh(signGeo, signMat, 0, 0.4, side * 0.14);
          p.rotation.x = side * 0.3;
          g.add(p);
        }
        return g;
      },
    };
    for (let i = 0; i < 5; i++) this.addToPool('sign');
  }

  /** One more of something in the way (security and the waiters are people: one per slice, see Primer). */
  addToPool(kind) {
    const o = this.make[kind]();
    o.visible = false;
    this.scene.add(o);
    this.pool[kind].push(o);
  }

  /** The driver: Grandma (in her own balaclava), or, if you left her out of it, Dave (daveAs). */
  seatGranny() {
    const gran = (this.granny = buildAvatar(GRANDMA));
    gran.root.scale.setScalar(0.42);
    gran.root.rotation.y = Math.PI;
    gran.root.position.set(0, 0.66, -0.15);
    gran.legs.forEach((l) => l.rotation.set(-1.4, 0, 0));
    gran.armL.g.rotation.set(-1.2, 0, 0.2);
    gran.armR.g.rotation.set(-1.2, 0, -0.2);
    this.scooter.add(gran.root);
  }

  /** heist.js hands over the getaway's maths: each obstacle gets a body from the pool. */
  setGetaway(g) {
    this.finishJobs(); // (long since built, unless something went very slowly)
    this.g = g;
    const n = { guard: 0, waiter: 0, sign: 0 };
    for (const ob of g.obstacles) {
      const list = this.pool[ob.kind];
      ob.obj = list[n[ob.kind]++ % list.length];
    }
  }

  // ---------- ⌚ your wrist, and the balaclava you're looking through ----------
  buildHud() {
    const h = (this.hud = new THREE.Group());
    h.visible = false;
    // (drawn over everything, last: after the lasers' glow too)
    const over = { depthTest: false, depthWrite: false, transparent: true };
    // your left arm, in black (heists have a dress code), with Dave's watch on it: the heat and the clock
    this.sleeve = mesh(new THREE.CylinderGeometry(0.5, 0.56, 1, 14), std(0x1b1b20, { roughness: 1, ...over }));
    this.glove = mesh(new THREE.SphereGeometry(0.5, 14, 10), std(0x101014, { roughness: 0.8, ...over }));
    this.glove.scale.set(0.8, 1.1, 0.6);
    this.watchCanvas = paint(256, 168);
    this.watchTex = texFrom(this.watchCanvas, this.renderer);
    this.watch = new THREE.Group();
    this.watch.add(mesh(new THREE.BoxGeometry(1.12, 0.8, 0.16), std(0x2a2a30, { metalness: 0.8, roughness: 0.35, ...over })));
    const face = mesh(new THREE.PlaneGeometry(1, 0.66), new THREE.MeshBasicMaterial({ map: this.watchTex, toneMapped: false, ...over }), 0, 0, 0.09);
    this.watch.add(face);
    this.sleeve.renderOrder = 20;
    this.glove.renderOrder = 21;
    this.watch.children[0].renderOrder = 22;
    face.renderOrder = 23;
    // the balaclava: a soft dark edge round everything you see
    const mask = paint(256, 256, (g) => {
      g.fillStyle = '#121216';
      g.fillRect(0, 0, 256, 256);
      g.strokeStyle = 'rgba(255, 255, 255, 0.05)';
      g.lineWidth = 2;
      for (let y = 0; y < 256; y += 6) {
        g.beginPath();
        g.moveTo(0, y);
        g.lineTo(256, y + 3);
        g.stroke();
      }
      g.globalCompositeOperation = 'destination-out';
      const grad = g.createRadialGradient(128, 128, 0, 128, 128, 128);
      grad.addColorStop(0, 'rgba(0,0,0,1)');
      grad.addColorStop(0.72, 'rgba(0,0,0,1)');
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      g.setTransform(1.3, 0, 0, 1, -38.4, 0); // a wide eye-slot
      g.fillStyle = grad;
      g.fillRect(0, 0, 256, 256);
    });
    this.mask = mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: texFrom(mask, this.renderer), opacity: 0.9, toneMapped: false, fog: false, ...over }));
    this.mask.renderOrder = 19; // (under your arm: the watch has to be readable)
    h.add(this.sleeve, this.glove, this.watch, this.mask);
    this.scene.add(h);
  }

  /** Your arm and the balaclava, kept where your eyes are (sized to the view, whatever the window). */
  placeHud(t) {
    const h = this.hud;
    if (!h) return; // (not built yet)
    h.visible = this.masked && (this.mode === 'lasers' || this.mode === 'dial' || this.mode === 'getaway');
    if (!h.visible) return;
    const cam = this.camera;
    h.position.copy(cam.position);
    h.quaternion.copy(cam.quaternion);
    const tan = Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2);
    const D = 0.5;
    const hh = D * tan;
    const hw = hh * cam.aspect;
    const sz = hh * 0.42;
    const wx = -hw + sz * 0.95;
    const wy = -hh + sz * 0.72;
    this.watch.position.set(wx, wy, -D);
    this.watch.scale.setScalar(sz);
    this.watch.rotation.set(0.2, 0.3, 0.1);
    // the arm comes up from below the corner to the watch, and the glove carries on past it
    const dx = 0.6;
    const dy = 0.8;
    const L = sz * 3;
    this.sleeve.position.set(wx - (dx * L) / 2 - dx * sz * 0.3, wy - (dy * L) / 2 - dy * sz * 0.3, -D - 0.02);
    this.sleeve.scale.set(sz * 0.5, L, sz * 0.5);
    this.sleeve.rotation.set(0, 0, -0.64);
    this.glove.position.set(wx + dx * sz * 0.75, wy + dy * sz * 0.75, -D - 0.01);
    this.glove.scale.set(sz * 0.42, sz * 0.55, sz * 0.32);
    this.glove.rotation.set(0, 0, -0.64);
    const md = 0.15;
    this.mask.position.set(0, 0, -md);
    this.mask.scale.set(2 * md * tan * cam.aspect * 1.08, 2 * md * tan * 1.08, 1);
    this.paintWatch(t);
  }

  paintWatch(t) {
    const hot = this.heat >= 60 && !calm() && Math.sin(t * 12) > 0;
    const left = this.left == null ? null : Math.ceil(Math.max(0, this.left));
    const sig = `${Math.round(this.heat)}|${left}|${this.lives}|${this.overtime}|${hot}`;
    if (sig === this.watchSig) return;
    this.watchSig = sig;
    const g = this.watchCanvas.getContext('2d');
    const W = 256;
    g.fillStyle = '#07070c';
    g.fillRect(0, 0, W, 168);
    g.textBaseline = 'middle';
    g.textAlign = 'left';
    g.fillStyle = hot ? '#ff4050' : '#ffb020';
    g.font = `800 24px ${FONT}`;
    g.fillText('🚨 HEAT', 14, 26);
    g.fillStyle = 'rgba(255, 255, 255, 0.15)';
    rounded(g, 14, 46, 228, 20, 10);
    g.fill();
    const grad = g.createLinearGradient(14, 0, 242, 0);
    grad.addColorStop(0, '#ffb020');
    grad.addColorStop(1, '#ff2030');
    g.fillStyle = grad;
    rounded(g, 14, 46, Math.max(20, 228 * clamp01(this.heat / 100)), 20, 10);
    g.fill();
    g.textAlign = 'center';
    g.fillStyle = this.overtime ? '#ff4050' : '#ffffff';
    g.font = this.overtime ? `800 34px ${FONT}` : `800 50px ${FONT}`;
    g.fillText(this.overtime ? '⏰ ALARM' : left == null ? '--' : `${left}s`, W / 2, 106);
    if (this.lives != null) {
      g.font = `22px ${FONT}`;
      g.fillText('❤️'.repeat(Math.max(0, this.lives)) + '🖤'.repeat(Math.max(0, this.maxLives - this.lives)), W / 2, 148);
    }
    this.watchTex.needsUpdate = true;
  }

  // ---------- 🎬 cues from heist.js ----------
  setMode(mode) {
    if (mode !== 'intro') this.primer?.finish(); // (all built long ago: this is just in case)
    this.mode = mode;
    this.beams.visible = mode === 'lasers';
    // Dave's crew board is by the door, for the plan and the debrief: not in the way of the run
    this.easel.visible = mode === 'intro' || mode === 'end';
    this.running = false;
    this.px = 0;
    this.cz = START.z; // (you step up to the start line: no jump from where Dave met you)
    this.bubble.hide();
    if (mode === 'getaway') {
      this.daveAs(this.crew.grandma ? 'runner' : 'driver');
      this.scooter.position.x = AISLE_X + LANES[1];
      this.scooter.rotation.z = 0;
    }
  }

  /** Eyes shut, the set changes, eyes open: a fade to black, then(), and back. */
  blink(then) {
    this.blinkThen = then;
    this.fading = -1;
  }
  stepFade(dt) {
    if (this.fading < 0) {
      this.fade = Math.max(0, this.fade - dt / 0.3);
      if (this.fade === 0) {
        const f = this.blinkThen;
        this.blinkThen = null;
        this.fading = 1;
        f?.();
      }
    } else if (this.fading > 0) {
      this.fade = Math.min(1, this.fade + dt / 0.45);
      if (this.fade === 1) this.fading = 0;
    } else return;
    this.renderer.toneMappingExposure = this.base * this.fade;
  }

  /**
   * Someone says something. who: 'dave' (over his head, if he's here), 'guard', or radio: true for
   * Dave on the walkie-talkie (or Grandma over her shoulder): the words hang in front of you.
   */
  talk(text, { secs = 0, radio = false, who = 'dave' } = {}) {
    const head = who === 'guard' ? this.pool.guard[0]?.userData.av?.head : this.dave.head;
    const follow = !radio && head && shown(head) ? head : null;
    if (follow) return this.bubble.show(text, { secs, follow, lift: who === 'guard' ? 0.42 : 0.33 });
    const at =
      this.mode === 'dial' ? this.tmp.set(VAULT_X, 1.95, -0.3) :
      this.mode === 'getaway' ? this.tmp.set(AISLE_X, 2.25, -3.5) :
      this.tmp.set(0, 2.35, -3.2);
    this.bubble.show(text, { secs, at });
  }

  /** Big words in front of you: GO GO GO, ZAP!, VAULT OPEN. */
  banner(text, cls = '') {
    const cam = this.camera;
    const at = this.tmp.set(0, 0.32, -2.4).applyQuaternion(cam.quaternion).add(cam.position);
    this.shout.show(text, { cls, secs: 1.4, at });
  }

  /** The balaclava goes on. */
  maskOn() {
    this.masked = true;
  }

  /** A laser got you, or you hit something: flash and shake. */
  hit() {
    this.flash = 1;
    if (!calm()) this.jolt = 0.3;
  }

  /** The dial found the right number: a tiny shake, as if something heavy moved inside. */
  click() {
    if (!calm()) this.jolt = Math.max(this.jolt || 0, 0.08);
    this.nudge = 1;
  }

  /** A lamp goes green. */
  lock(i) {
    this.lamps[i]?.emissive.setHex(0x20ff60);
    this.lamps[i]?.color.setHex(0x0a400a);
    if (!calm()) this.jolt = 0.2;
  }

  /** Caught: red and blue lights, and everything stops. */
  bust() {
    this.busted = true;
    this.running = false;
  }

  /** It's over, and you're back at the door where it started. won: Dave's still here, dabbing;
   *  caught: he isn't (obviously), and security is. The balaclava's off. */
  finish(won) {
    this.setMode('end');
    this.masked = false;
    this.daveAs(won ? 'win' : 'gone');
    const guard = !won && this.pool.guard[0];
    if (guard) {
      guard.visible = true;
      guard.position.set(0.3, FEET, -1.4);
      guard.rotation.set(0, 0, 0);
      const a = guard.userData.av;
      a.armL.g.rotation.set(-1.3, 0, 0.9); // arms folded. he's been waiting
      a.armR.g.rotation.set(-1.3, 0, -0.9);
    }
  }

  /** Let go: you're on your feet just inside the door, where Dave met you. */
  standHere() {
    standAt(this, START, this.tmp.set(0, 0, -3));
  }

  /** The mouse moved (null: it left): what it's over, and where your eyes drift. */
  aim(x, y) {
    if (x == null) {
      this.pointer = null;
      this.hot = null;
      return null;
    }
    this.pointer = this.clicks.ndc(x, y, this.pt);
    this.hot = this.mode === 'intro' && this.held.visible ? this.clicks.at(x, y)?.id ?? null : null;
    return this.hot;
  }

  // ---------- 🎞️ every frame ----------
  update(dt, t) {
    this.onTick?.(dt);
    this.flash = Math.max(0, (this.flash || 0) - dt * 2.5);
    this.nudge = Math.max(0, (this.nudge || 0) - dt * 6);
    // the alarm: a red glow that throbs harder with the heat (and blue too, once you're caught)
    const throb = calm() ? 0.6 : 0.5 + 0.5 * Math.sin(t * (this.busted ? 10 : 6));
    this.alarm.intensity = this.flash * 12 + (this.heat / 100) * 8 * throb + (this.busted ? 8 : 0);
    if (this.busted) this.alarm.color.setHex(Math.sin(t * 10) > 0 || calm() ? 0xff2030 : 0x2050ff);

    this.animDave(dt, t);
    if (this.mode === 'lasers') this.stepLasers(dt, t);
    else if (this.mode === 'dial') this.stepDial(dt);
    else if (this.mode === 'getaway') this.stepGetaway(dt, t);
    else {
      this.camera.position.copy(START);
      this.focus.set(0, 1.3, -3);
      this.roll = 0;
    }
    const cam = this.camera;
    // a jolt (a laser, a guard, the dial going clunk): shaken here, so your arm and the balaclava shake with you
    if (this.jolt > 0) {
      this.jolt = Math.max(0, this.jolt - dt);
      const j = this.jolt * 0.15;
      cam.position.x += (Math.random() - 0.5) * 2 * j;
      cam.position.y += (Math.random() - 0.5) * 2 * j;
    }
    cam.lookAt(this.focus);
    // your eyes drift toward the mouse, a little (not while your hands are busy)
    this.lk.lerp(this.pointer && this.lookFree && !calm() ? this.pointer : ZERO, ease(dt, 4));
    cam.rotateY(-this.lk.x * 0.14);
    cam.rotateX(this.lk.y * 0.09);
    if (this.roll) cam.rotateZ(this.roll);
    this.alarm.position.copy(cam.position);
    this.placeHud(t);
    this.bubble.update(dt);
    this.shout.update(dt);
    this.stepFade(dt);
  }

  stepLasers(dt, t) {
    const c = this.c;
    const speed = BEAM_SPEED * this.laserSpeed;
    const run = this.running && !this.busted ? 1 : 0;
    this.tiles.offset.y += dt * 2.2 * run * this.laserSpeed;
    for (const l of this.strips) {
      l.position.z += dt * speed * run;
      if (l.position.z > 4) l.position.z -= 40;
    }
    let y = EYE;
    let duck = 0;
    if (c) {
      // you: sidestep, jump, duck, and run like your deposit depends on it
      this.px = lerp(this.px, c.x, ease(dt, 22));
      const k = c.act ? Math.min(1, c.actT / ACT_T) : 0;
      duck = c.act === 'duck' ? Math.sin(Math.PI * k) : 0;
      y = EYE + jumpH(c) * 0.9 - duck * DUCK;
      // the beams, coming at you
      for (const g of this.beams.children) {
        const b = g.userData.beam;
        const z = -(b.at - c.t) * speed;
        g.visible = z > -32 && z < 3;
        if (!g.visible) continue;
        g.position.z = z;
        if (b.kind === 'wall') {
          const gx = gapX(b, c.t);
          const [L, R] = g.userData.blocks;
          L.position.x = gx - GAP / 2 - 2.1;
          R.position.x = gx + GAP / 2;
        }
      }
    }
    const x = this.px;
    const bob = calm() ? 0 : Math.abs(Math.sin(t * 7)) * 0.05 * run * (c?.act ? 0.2 : 1);
    this.cz = lerp(this.cz, 0, ease(dt, 2.5));
    this.camera.position.set(x, y + bob, this.cz);
    this.focus.set(x * 0.7, y - 0.25 - duck * 0.2, -10);
    this.roll = calm() ? 0 : ((c?.x ?? 0) - x) * 0.12; // leaning into the sidestep
  }

  stepDial(dt) {
    this.camera.position.copy(AT_DIAL);
    this.focus.set(VAULT_X, 1.45, DIAL.z);
    this.roll = 0;
    this.dial.rotation.z = lerp(this.dial.rotation.z, this.dialAngle, ease(dt, 25));
    this.dial.position.z = DIAL.z + this.nudge * 0.015;
  }

  stepGetaway(dt, t) {
    const g = this.g;
    const go = this.running && !this.busted ? 1 : 0;
    this.carpet.offset.y += dt * 2 * go;
    for (const sl of this.slots) {
      sl.g.position.z += dt * SCOOT_SPEED * go;
      if (sl.g.position.z > 4) sl.g.position.z -= 24;
      sl.screen.emissive.setHSL((t * 0.3 + sl.g.position.z * 0.05) % 1, 1, 0.5);
    }
    const sc = this.scooter;
    if (g) {
      const x = AISLE_X + LANES[g.lane];
      const lean = (x - sc.position.x) * 0.25;
      sc.position.x = lerp(sc.position.x, x, ease(dt, 10));
      sc.rotation.z = lerp(sc.rotation.z, -lean, ease(dt, 10)) + (this.flash ? Math.sin(t * 40) * 0.08 * this.flash : 0);
      sc.position.y = Math.abs(Math.sin(t * 18)) * 0.02 * go;
      for (const ob of g.obstacles) {
        const o = ob.obj;
        const z = -(ob.at - g.t) * SCOOT_SPEED;
        if (z < -26 || z > 4) {
          if (o.userData.ob === ob) o.visible = false;
          continue;
        }
        o.userData.ob = ob;
        o.visible = true;
        const y0 = ob.kind === 'sign' ? 0 : FEET;
        if (!ob.knocked) {
          o.position.set(AISLE_X + LANES[ob.lane], y0, z);
          o.rotation.x = 0;
        } else {
          // sent flying: up, over, and somewhere into the slots
          ob.fly = (ob.fly || 0) + dt;
          o.position.set(AISLE_X + LANES[ob.lane] + ob.fly * 4 * (ob.lane === 0 ? -1 : 1), y0 + Math.sin(Math.min(1, ob.fly) * Math.PI) * 2, z);
          o.rotation.x = ob.fly * 8;
        }
      }
      if (this.daveRole === 'runner') {
        // Dave, sprinting ahead with the other bag, pulling away. of course he is.
        const r = this.dave;
        const pace = Math.sin(t * 16);
        r.root.position.z = -9 - g.t * 0.15;
        r.root.position.x = AISLE_X + Math.sin(t * 0.7) * 0.8;
        r.legs[0].rotation.x = pace * 0.9;
        r.legs[1].rotation.x = -pace * 0.9;
        r.armR.g.rotation.x = -pace * 0.9;
        r.body.position.y = Math.abs(pace) * 0.15;
      }
    }
    this.flag.rotation.y = Math.sin(t * 9) * 0.5;
    if (this.granny) this.granny.head.rotation.z = Math.sin(t * 3) * 0.1;
    // you, riding pillion, leaning out past the driver to see where you're going
    const bump = calm() ? 0 : Math.abs(Math.sin(t * 18)) * 0.015 * go;
    this.camera.position.set(sc.position.x + 0.34, 1.6 + bump, 0.5);
    this.focus.set(sc.position.x + 0.14, 0.95, -9);
    this.roll = calm() ? 0 : sc.rotation.z * 0.8;
  }
}
