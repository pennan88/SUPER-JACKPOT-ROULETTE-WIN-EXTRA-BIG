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
import { Arms } from './hands3d.js';
import { getRenderer, world, toWorld, walkingIn, behindCurtain, lookOver, lotsOf, few, noteAsked } from './world.js';
import { myTurn, roomToMake, leaveLine, handedOver, isNew } from './compile.js';
import { bumpy, crowd, glassOf, slide, tiled, topperOf, wear, welded, WINDOW } from './roomkit.js';
import { BONES, JOINTS, whole } from './hand-rig.js';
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
// Asking the GPU anything waits for all it's been handed so far, not just the one you're asking
// about: compile.js does the asking, in quiet moments. And the first draw with it costs something
// too, so the room's had one look round (world.js lookOver, a few things at a time, into a pixel
// nobody sees) before it's called ready: all of a heist drawn for the first time in one frame was the
// casino stopping dead as you arrived. A room nobody's near (the heist, waiting in the wings) still
// gets ready while you're about the hall, but at a stroll, and everybody getting something ready
// stands in the one line (compile.js myTurn). The one that's about to happen to you goes first.
const NO_PLANES = [];
const ONE_PLANE = [new THREE.Plane()];
const blank = new THREE.Scene();
const matsOf = (o) => (!o.material ? [] : Array.isArray(o.material) ? o.material : [o.material]);
const MAPS = ['map', 'emissiveMap', 'alphaMap', 'roughnessMap', 'metalnessMap', 'normalMap', 'aoMap', 'bumpMap'];
const idle = (fn) => (window.requestIdleCallback ? requestIdleCallback(fn, { timeout: 120 }) : setTimeout(() => fn(null), 16));
const SLICE = 6; // ms of work in one go, at most (a long task is 50)
// how fast it goes. lot: new shaders asked for in one go · hand: how many the GPU has in hand at once,
// the ones still to be asked about too (how many it's *making* is compile.js roomToMake's to say) ·
// rest: ms it's left alone after a lot · poll: ms between looks at how it's doing · patient: never
// asked anything in a moment the browser hadn't got to spare, however long that takes
const STROLL = { rank: 0, lot: 1, hand: 2, rest: 60, poll: 60, patient: true }; // (in the wings)
const WALK = { rank: 2, lot: 2, hand: 4, rest: 30, poll: 40 }; // (you're near it)
const RUN = { rank: 3, lot: 3, hand: 16, rest: 8, poll: 8 }; // (it's on: you're on your way in)
const SHOWTIME = 20000; // ms an event waits for its room, at most: then it's drawn, ready or not
const titleUp = () => document.documentElement.classList.contains('ld-on'); // (you've not walked in yet)

export class Primer {
  constructor(stage) {
    this.stage = stage;
    this.r = stage.wing ? getRenderer() : null;
    this.jobs = []; // the building, a slice at a time (a job that returns true wants another go)
    this.todo = null; // then the pictures and the shaders, one small step each
    this.waiting = new Set(); // programs still being made, or not asked about yet (compile.js)
    this.looked = false; // it's had its look round…
    this.looking = false; // …or it's having it now
    this.due = 0; // since when what happens in here has been on (0: it isn't)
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
    leaveLine(this);
  }

  /** Somebody's left the room for good: a fresh list, without them (what's done already is quick). */
  replan() {
    this.todo = null;
    this.looked = false;
  }

  /** The casino's been round the whole room itself (behind the loading curtain, world.js): it's ready. */
  seen() {
    if (this.off || this.stage.primed || this.jobs.length) return;
    this.ready();
  }

  ready() {
    leaveLine(this);
    this.stage.primed = true;
    this.stage.onPrimed?.();
  }

  /** How fast to go: what happens in it is on, or you're near it, or it's just waiting in the wings.
   *  null: not now (behind the loading curtain its shaders are the casino's job, and till you've
   *  walked in the GPU's to have nothing in hand but that). */
  pace() {
    const w = this.stage.wing;
    if (behindCurtain() || !w) return null;
    if (w.room === this.stage) {
      if (w.busy?.()) return RUN;
      if (w.near || w.inside || w.seat > 0) return WALK;
    }
    return titleUp() ? null : STROLL;
  }

  // (wait: ms, or a promise)
  next(wait = 0) {
    if (this.queued || this.off || this.stage.primed) return;
    this.queued = true;
    const go = () =>
      idle((dl) => {
        this.queued = false;
        let rest = 0;
        try {
          rest = this.work(dl);
        } catch (e) {
          // (one step that won't isn't the end of it: an event would wait at the door for ever)
          console.warn('getting a room ready', e);
          this.jobs.shift();
        }
        this.next(rest);
      });
    if (wait?.then) wait.then(go, go);
    else if (wait) setTimeout(go, wait);
    else go();
  }

  /** A slice of it. What comes back: how long to leave the GPU be before the next (ms, or a promise). */
  work(dl) {
    if (this.off || this.stage.primed) return 0;
    if (walkingIn()) return 100; // (you've only just walked in: in a moment)
    const t0 = performance.now();
    const more = () => performance.now() - t0 < SLICE && (!dl || dl.didTimeout || dl.timeRemaining() > 1);
    // 1. the building
    while (this.jobs.length) {
      if (this.jobs[0]() !== true) this.jobs.shift();
      if (!more()) return 0;
    }
    const pace = this.pace();
    this.due = pace === RUN ? this.due || t0 : 0;
    if (this.due && t0 - this.due > SHOWTIME) return this.ready(), 0;
    if (this.looking) return 50; // (the casino's going round it: that stands in the line itself)
    if (!pace || !myTurn(this, pace.rank)) return pace === RUN ? 50 : 250;
    if (pace.patient && dl?.didTimeout) return pace.rest; // (no moment to spare: it'll keep)
    // 2. its pictures, then its shaders (the next few once the GPU's done with these: its queue stays short)
    if (!this.todo) this.plan();
    if (this.todo.length) {
      if (this.inHand() >= pace.hand) return pace.poll;
      let fresh = 0;
      while (this.todo.length && fresh < pace.lot) {
        if (this.todo[0].makes && !roomToMake(pace.rank)) return pace.poll; // (enough in the making)
        fresh += this.todo.shift()() || 0;
        if (!more()) break;
      }
      return fresh || pace.patient ? pace.rest : 0;
    }
    // 3. the GPU's answers (compile.js asks for them)
    if (this.inHand()) return pace.poll;
    // 4. one look round it, both ways it's drawn: every shader's used once, every mesh sent over
    if (!this.looked) {
      this.looking = true;
      leaveLine(this);
      const look = () => lookOver(this.stage.wing, this.stage, () => !this.off && !this.stage.disposed);
      const done = () => {
        this.looking = false;
        this.looked = true;
      };
      // (one that was cut short, as the curtain lifted, say, gets another go)
      look().then((whole) => whole || this.off || look()).then(done, done);
      return 50;
    }
    this.ready();
    return 0;
  }

  /** How many shaders the GPU's still at, or that nobody's asked about yet. */
  inHand() {
    for (const p of this.waiting) if (!p.program || !isNew(this.r, p)) this.waiting.delete(p);
    return this.waiting.size;
  }

  plan() {
    const { scene } = this.stage;
    const r = this.r;
    const todo = (this.todo = []);
    const maps = new Set();
    scene.traverse((o) => matsOf(o).forEach((m) => MAPS.forEach((k) => m[k]?.isTexture && maps.add(m[k]))));
    for (const t of maps) todo.push(() => (r.initTexture(t), 0));
    // the shaders, one new material at a time (the lights are counted from the whole room)
    const things = [];
    scene.traverse((o) => o.material && things.push(o));
    const lots = lotsOf(things, 1).map(few);
    for (const planes of [this.stage.wing.planes, NO_PLANES]) for (const lot of lots) todo.push(Object.assign(() => this.compile(lot, planes), { makes: true }));
  }

  /** A few things' shaders, as they'll be drawn with these clipping planes. How many were new. */
  compile(lot, planes) {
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
      r.compile(lot, this.cam, this.stage.scene);
      lot.traverse((o) => noteAsked(o, this.stage.scene, planes.length));
    } catch {
    } finally {
      r.clippingPlanes = was;
      r.info.autoReset = auto;
    }
    lot.traverse((o) =>
      matsOf(o).forEach((m) => {
        for (const p of r.properties.get(m).programs?.values() ?? []) if (isNew(r, p)) this.waiting.add(p);
      })
    );
    handedOver(r);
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
const BLACK = 0x17171c; // the leather your gloves are made of
const YOU = EYE / 3.53; // your size in here (your eyes are 3.53 over your soles: you3d.js)
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _m = new THREE.Matrix4();
const ARM_UP = [0.6, 0.8, -0.12], ARM_LOW = [1, -0.15, -0.12]; // which way your left arm points: up in the corner, or low and across you
const FEET = 1.53 * GUY_S;
const LOW_Y = 0.3; // jump these
const HIGH_Y = 1.45; // duck these
const HALL_K = EYE / 14.8; // one of the hall's units in here (for its finishes)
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
    this.hemi = new THREE.HemisphereLight(0xc8d0ff, 0x201018, 0.9);
    s.add(this.hemi);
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
    this.tmpM = new THREE.Matrix4();
    this.tmpC = new THREE.Color();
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
    this.primer.add(() => this.buildVault(), () => this.buildAisle(), () => this.buildHud(), () => this.buildArms());
    for (let i = 0; i < 5; i++) this.primer.add(() => this.addToPool('guard'), () => this.addToPool('waiter'));
    this.primer.start();
  }

  /** Everything not built yet, now (it's needed this instant). */
  finishJobs() {
    this.primer.finish();
  }
  /** The casino's looked round all of it behind the loading curtain (world.js): nothing left to get ready. */
  warmed() {
    this.primer.seen();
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
        this.primer.replan(); // (she's not to be got ready any more)
      } else {
        this.seatGranny();
        // she's new in here: her shaders got ready before the room's seen again (Primer)
        this.changed = true;
        const { jobs } = this.primer;
        this.primer.stop();
        this.primer = new Primer(this);
        this.primer.add(...jobs); // (whatever was still to be built still is)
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
    // (waxed lino over a concrete slab: the slab shows through in the shine)
    this.tiles = bumpy(new THREE.MeshStandardMaterial({ map: tiles, roughness: 0.3, metalness: 0.4 }), 'concrete', [1.4, 14], 0.5);
    const floor = mesh(new THREE.PlaneGeometry(4, 40), this.tiles, 0, 0, -14);
    floor.rotation.x = -Math.PI / 2;
    s.add(floor);
    // walls and ceiling: the building's bare concrete, in one piece. Its uvs run down the corridor
    // on every side (u: metres towards you), so the lot can roll past together when you run
    const shell = [-1, 1].map((side) => new THREE.PlaneGeometry(40, 3.2).rotateY((-side * Math.PI) / 2).translate(side * 2, 1.6, -14));
    shell.push(new THREE.PlaneGeometry(4, 40).rotateX(Math.PI / 2).translate(0, 3.2, -14));
    for (const g of shell) {
      const p = g.attributes.position;
      const up = Math.abs(g.attributes.normal.getY(0)) > 0.5;
      for (let i = 0; i < p.count; i++) g.attributes.uv.setXY(i, -p.getZ(i), up ? p.getX(i) : p.getY(i));
    }
    this.walls = wear('concrete', 24 * HALL_K, { rough: 0.6, color: 0xa79ab4 }); // (24 of the hall's units a repeat)
    s.add(welded(shell, this.walls));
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
    this.beamMat = new THREE.MeshBasicMaterial({ userData: { shine: 3 }, color: 0xff2030 });
    this.glowMat = new THREE.MeshBasicMaterial({ color: 0xff2030, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false });
    const core = new THREE.CylinderGeometry(0.025, 0.025, 1, 6);
    const halo = new THREE.CylinderGeometry(0.09, 0.09, 1, 8);
    this.bar = { core, halo }; // across the corridor (stretched to length)
    // a block of eight upright ones, 0.3 apart: half a laser wall, in one piece
    const block = (geo) => mergeGeometries(Array.from({ length: 8 }, (_, i) => geo.clone().scale(1, 3, 1).translate(i * 0.3, 1.5, 0)));
    this.block = { core: block(core), halo: block(halo) };
    this.beams = new THREE.Group();
    s.add(this.beams);
    this.buildGhost();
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

  /** 🥽 Night Goggles: a green ghost of the next laser, right where you'll meet it. */
  buildGhost() {
    this.ghostMat = new THREE.MeshBasicMaterial({ userData: { shine: 3 }, color: 0x30ff80 });
    this.ghostGlow = new THREE.MeshBasicMaterial({ color: 0x20ff60, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false });
    const g = (this.ghost = new THREE.Group());
    g.visible = false;
    // a dashed bar across for the low and high ones
    const dash = (geo) => mergeGeometries(Array.from({ length: 9 }, (_, i) => geo.clone().rotateZ(Math.PI / 2).scale(0.26, 1, 1).translate((i - 4) * 0.44, 0, 0)));
    this.ghostBar = new THREE.Group();
    this.ghostBar.add(new THREE.Mesh(dash(this.bar.core), this.ghostMat), new THREE.Mesh(dash(this.bar.halo), this.ghostGlow));
    // for a wall: the two posts its gap will be between, and a mat on the floor to stand on
    this.ghostGate = new THREE.Group();
    const gate = (geo) => mergeGeometries([-1, 1].map((s) => geo.clone().scale(1.2, 2.6, 1.2).translate(s * (GAP / 2), 1.3, 0)));
    this.ghostGate.add(new THREE.Mesh(gate(this.bar.core), this.ghostMat), new THREE.Mesh(gate(this.bar.halo), this.ghostGlow));
    this.ghostGate.add(new THREE.Mesh(new THREE.PlaneGeometry(GAP - 0.1, 1.3).rotateX(-Math.PI / 2).translate(0, 0.02, 0), this.ghostGlow));
    g.add(this.ghostBar, this.ghostGate);
    this.scene.add(g);
  }
  /** The goggles go on (or don't): everything's a bit green in there. */
  setGoggles(on) {
    this.goggles = on;
    this.hemi.color.setHex(on ? 0x9affb4 : 0xc8d0ff);
    this.mask?.material.color.setHex(on ? 0x4dff8a : 0xffffff);
    if (!on) this.ghost.visible = false;
  }
  stepGhost(c, t) {
    const b = this.goggles && this.running && !this.busted ? c.beams.find((x) => !x.done) : null;
    const left = b ? b.at - c.t : 9;
    this.ghost.visible = left < 2.6;
    if (!this.ghost.visible) return;
    const wall = b.kind === 'wall';
    this.ghostGate.visible = wall;
    this.ghostBar.visible = !wall;
    if (wall) this.ghostGate.position.x = gapX(b, b.at);
    else this.ghostBar.position.y = b.kind === 'low' ? LOW_Y : HIGH_Y;
    this.ghost.position.z = -1.7 - Math.max(0, left - 0.4) * 0.5; // (it closes in as the real one does)
    this.ghostGlow.opacity = 0.22 + (calm() ? 0.1 : 0.14 * Math.sin(t * (6 + 8 / Math.max(0.4, left))));
    if (b !== this.ghosted) (this.ghosted = b), this.onGhost?.(b);
  }

  /** 🧤 Sticky Gloves: yours are yellow, and there are chips stuck to them already. */
  setGloves(on) {
    this.sticky = on;
    if (this.bag) this.bag.scale.setScalar(on ? 1.35 : 1);
    const G = this.gloved;
    if (!G) return; // (no arms yet: buildArms() asks again)
    if (G.gold !== on) {
      // (the same leather in another dye: every fold of it stays as light or as dark as it was)
      const c = new THREE.Color(0xe8a800), k = new THREE.Color(BLACK);
      const dye = on ? [c.r / k.r, c.g / k.g, c.b / k.b] : [1, 1, 1];
      let o = 0;
      for (const i of G.at) G.color.setXYZ(i, G.was[o++] * dye[0], G.was[o++] * dye[1], G.was[o++] * dye[2]);
      G.color.needsUpdate = true;
      G.gold = on;
    }
    if (on) this.glue ??= this.buildGlue();
    if (this.glue) this.glue.visible = on;
  }
  /**
   * 🪙 The chips on your left glove (the hand your watch is on, where you'll see them): two on the back
   * of it, two on the fingers. Each is sewn to the very bones the glove is under it, so whatever your
   * hand does, it's stuck. All four are one draw, in what your arms are drawn in: no shader of their own.
   */
  buildGlue() {
    const { rig } = this.arms, { mesh: arm, person } = rig, g = arm.geometry.attributes, A = person.yours.arms[1];
    const joint = (b) => new THREE.Vector3().fromArray(person.yours.rest, (A.first + b) * 3);
    const mm = joint(6).distanceTo(joint(whole(0, 0))) / Math.hypot(...JOINTS[0][0]); // (what a millimetre of hand is)
    const up = new THREE.Vector3(...A.h), back = new THREE.Vector3(...A.palm).negate();
    back.addScaledVector(up, -back.dot(up)).normalize();
    // the back of that glove, laid out flat, the way it was sewn
    // (plain numbers: there are twenty thousand of them, and a frame's waiting)
    const P = g.position.array, M = g.normal.array, S = g.skinIndex.array, skin = [];
    for (const i of this.gloved.at) {
      const j = S[i * 4] - A.first, d = i * 3;
      if (j >= 0 && j < BONES && M[d] * back.x + M[d + 1] * back.y + M[d + 2] * back.z > 0.35) skin.push(i);
    }
    const pos = [], nor = [], col = [], si = [], sw = [], R = 14 * mm, N = 24;
    const v = new THREE.Vector3();
    for (const [from, to, t, body, spot] of [
      [6, whole(0, 0), 0.68, 0xd62b2b, 0xf4f0e6],
      [6, whole(2, 0), 0.46, 0x1f9d4c, 0xf4f0e6],
      [whole(0, 0), whole(0, 1), 0.55, 0x7b3fbf, 0xf4f0e6],
      [whole(2, 0), whole(2, 1), 0.55, 0xf2f2f2, 0x24408e],
    ]) {
      const c = joint(from).lerp(joint(to), t);
      // the bit right under it (as seen from straight above), and everything round about
      const near = [], n = new THREE.Vector3();
      let on = skin[0], best = Infinity;
      for (const i of skin) {
        const dx = P[i * 3] - c.x, dy = P[i * 3 + 1] - c.y, dz = P[i * 3 + 2] - c.z, h = dx * back.x + dy * back.y + dz * back.z;
        const d = dx * dx + dy * dy + dz * dz - h * h;
        if (d < best) (best = d), (on = i);
        if (d < (R * 0.65) ** 2) near.push(i), (n.x += M[i * 3]), (n.y += M[i * 3 + 1]), (n.z += M[i * 3 + 2]);
      }
      // flat on all that: which way it faces, and its highest bit
      if (n.lengthSq() < 1e-6) n.copy(back);
      n.normalize();
      const at = new THREE.Vector3().fromArray(P, on * 3);
      let high = 0;
      for (const i of near) high = Math.max(high, (P[i * 3] - at.x) * n.x + (P[i * 3 + 1] - at.y) * n.y + (P[i * 3 + 2] - at.z) * n.z);
      const x = new THREE.Vector3().copy(up).addScaledVector(n, -up.dot(n)).normalize(), z = new THREE.Vector3().crossVectors(x, n);
      const J = S.subarray(on * 4, on * 4 + 4), W = g.skinWeight.array.subarray(on * 4, on * 4 + 4);
      const put = (a, r, h, m, c) => {
        v.copy(at).addScaledVector(n, high + h * mm).addScaledVector(x, Math.cos(a) * r).addScaledVector(z, Math.sin(a) * r);
        pos.push(v.x, v.y, v.z), nor.push(m.x, m.y, m.z), col.push(c.r, c.g, c.b), si.push(...J), sw.push(...W);
      };
      const one = new THREE.Color(body), two = new THREE.Color(spot), mid = one.clone().lerp(two, 0.2), under = n.clone().negate();
      const TOP = 2.6, LOW = -1.6, IN = 0.6;
      for (let i = 0; i < N; i++) {
        const a = (i / N) * TAU, b = ((i + 1) / N) * TAU, c = i % 4 ? one : two; // (six pale stripes over the edge, like the ones on the tables)
        const na = v.clone().set(0, 0, 0).addScaledVector(x, Math.cos(a)).addScaledVector(z, Math.sin(a)), nb = na.clone().set(0, 0, 0).addScaledVector(x, Math.cos(b)).addScaledVector(z, Math.sin(b));
        for (const q of [[a, R, LOW, na, c], [a, R, TOP, na, c], [b, R, TOP, nb, c], [a, R, LOW, na, c], [b, R, TOP, nb, c], [b, R, LOW, nb, c]]) put(...q);
        for (const q of [[a, R, TOP, n, c], [a, R * IN, TOP, n, c], [b, R * IN, TOP, n, c], [a, R, TOP, n, c], [b, R * IN, TOP, n, c], [b, R, TOP, n, c]]) put(...q);
        for (const q of [[a, R * IN, TOP, n, mid], [0, 0, TOP, n, mid], [b, R * IN, TOP, n, mid]]) put(...q);
        for (const q of [[a, R, LOW, under, c], [b, R, LOW, under, c], [0, 0, LOW, under, c]]) put(...q);
      }
    }
    const geo = new THREE.BufferGeometry(), count = pos.length / 3;
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(Array.from({ length: count * 2 }, (_, i) => (i % 2 ? 0.06 : 0.984)), 2)); // (the plain corner of everybody's page of cloth)
    geo.setAttribute('finish', new THREE.BufferAttribute(new Uint8Array(count * 2).map((_, i) => (i % 2 ? 0 : 100)), 2, true));
    geo.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint8Array(si), 4));
    geo.setAttribute('skinWeight', new THREE.BufferAttribute(new Uint8Array(sw), 4, true));
    geo.boundingSphere = arm.geometry.boundingSphere;
    geo.boundingBox = arm.geometry.boundingBox;
    const m = new THREE.SkinnedMesh(geo, arm.material);
    m.bindMode = 'detached';
    m.bind(person.skel, new THREE.Matrix4());
    m.boundingSphere = geo.boundingSphere;
    m.boundingBox = geo.boundingBox;
    m.frustumCulled = false;
    m.raycast = () => {};
    m.renderOrder = 21; // (after the glove, before the watch)
    rig.root.add(m);
    return m;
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
    const d = (this.dave = buildDave({ hat: 'balaclava' }));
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
    if (d.person) (spare.position.y = 0.47), d.head.add(spare); // (he's got his on: the other's rolled up on top)
    else d.head.add(cap, slit, spare);
    // the one he's holding out to you
    const held = (this.held = new THREE.Group());
    this.heldMat = std(0x1b1b20, { roughness: 1, emissive: 0xffc04a, emissiveIntensity: 0 });
    const sock = mesh(new THREE.SphereGeometry(0.3, 16, 12), this.heldMat);
    sock.scale.set(1, 1.3, 0.75);
    held.add(sock);
    for (const x of [-0.1, 0.1]) held.add(mesh(new THREE.BoxGeometry(0.12, 0.05, 0.05), std(0x4a4a52), x, 0.06, 0.22));
    held.position.set(0, d.person ? -1.12 : -1.2, 0.05);
    d.armL.g.add(held);
    d.armL.grip = true;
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
    // the wall it's set in, and the floor: poured concrete, thick as Dave
    const pour = [new THREE.BoxGeometry(10, 5, 0.5).translate(X, 2.5, -0.95), new THREE.PlaneGeometry(10, 8).rotateX(-Math.PI / 2).translate(X, 0, 3)];
    s.add(welded(pour.map((g) => tiled('concrete', g)), wear('concrete', HALL_K, { color: 0xc4bccc })));
    const door = mesh(new THREE.CylinderGeometry(1.25, 1.25, 0.3, 48), steel, X, 1.35, -0.6);
    door.rotation.x = Math.PI / 2;
    s.add(door);
    // everything bright on it, in one piece: the rim, two stepped rings, a dozen bolts…
    const shiny = [[1.25, 0.05], [0.95, 0.02], [0.52, 0.02]].map(([r, w]) => new THREE.TorusGeometry(r, w, 8, 64).translate(X, 1.35, -0.45));
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      shiny.push(new THREE.CylinderGeometry(0.055, 0.055, 0.08, 12).rotateX(Math.PI / 2).translate(X + Math.cos(a) * 1.08, 1.35 + Math.sin(a) * 1.08, -0.43));
    }
    // …and the big spoked handle, which does nothing until the dial says so
    shiny.push(new THREE.TorusGeometry(0.2, 0.025, 8, 32).translate(X + 0.72, 1.35, -0.38));
    for (let i = 0; i < 3; i++) shiny.push(new THREE.BoxGeometry(0.4, 0.03, 0.03).rotateZ((i / 3) * Math.PI).translate(X + 0.72, 1.35, -0.38));
    s.add(welded(shiny, bright));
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
    this.nap = nap;
    s.add(nap);
    const spot = new THREE.SpotLight(0xfff0d0, 30, 9, 0.7, 0.5, 1.2);
    spot.position.set(X + 0.6, 3.2, 2.4);
    spot.target.position.set(X, 1.35, -0.45);
    s.add(spot, spot.target);
  }

  /** Where the napkin's taped: beside the dial, or in a narrow window (a phone held up) in under it on the
   *  left, all of it on the screen and between the numbers and your watch. */
  tapeNapkin() {
    const cam = this.camera;
    const half = Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2) * cam.aspect * 1.68; // (how far you see to the side, at the door)
    let x = 0.7, y = 1.42;
    if (half < 0.96) {
      x = half - 0.24;
      const near = x - 0.225; // (its corner by the dial: just clear of the rim)
      y = DIAL.y - Math.sqrt(Math.max(0, 0.43 ** 2 - near * near)) - 0.18;
    }
    this.nap.position.set(VAULT_X - x, y, -0.43);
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
    // (the hall's own carpet, at a scooter's idea of scale: uvs in metres, a repeat's two of them)
    this.carpet = wear('carpet', 2);
    const floorGeo = new THREE.PlaneGeometry(6, 48);
    for (let i = 0, uv = floorGeo.attributes.uv; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 6, uv.getY(i) * 48);
    const floor = mesh(floorGeo, this.carpet, AISLE_X, 0, -18);
    floor.rotation.x = -Math.PI / 2;
    s.add(floor);
    // slot machines down both sides, rushing past, still flashing at nobody
    // (the hall's real cabinets: all sixteen are one draw a finish, and their screens one more)
    const K = 0.135; // (a cabinet's 15.3 of its own units tall, sign and all: a bit over a person's height)
    const N = 16;
    this.slots = Array.from({ length: N }, (_, i) => {
      const side = i % 2 ? 1 : -1;
      return { x: AISLE_X + side * 3.4, z: -Math.floor(i / 2) * 3, yaw: (-side * Math.PI) / 2 };
    });
    // (all of them SUPER JACKPOT, glass and sign: nobody's going to be reading them)
    const real = [crowd('slot', N), crowd('slotGlassB', N, glassOf(7)), crowd('slotTopper', N, topperOf(7))];
    const cabs = real.every(Boolean) ? real.flat() : [new THREE.InstancedMesh(new THREE.BoxGeometry(5.6, 12.8, 5).translate(0, 6.4, -1.05), std(0x2a1640, { metalness: 0.6, roughness: 0.35 }), N)];
    const screens = new THREE.InstancedMesh(new THREE.PlaneGeometry(WINDOW.w, WINDOW.h).rotateX(WINDOW.tilt).translate(...WINDOW.at), new THREE.MeshBasicMaterial(), N);
    this.slotRow = { k: K, all: [...cabs, screens], screens };
    this.rollSlots(0);
    for (const im of this.slotRow.all) {
      im.frustumCulled = false; // (they roll past: bounds worked out once would go stale)
      s.add(im);
    }
    const top = new THREE.PointLight(0xffd8a0, 30, 16, 1.2);
    top.position.set(AISLE_X, 5, 1);
    s.add(top);

    // the getaway vehicle: a red mobility scooter with a basket (for the loot), and a seat for two. ish.
    const sc = (this.scooter = new THREE.Group());
    sc.position.set(AISLE_X, 0, 0);
    const red = std(0xc0182a, { metalness: 0.4, roughness: 0.35 });
    const black = bumpy(std(0x16161a, { roughness: 0.7 }), 'leather', 2);
    sc.add(mesh(new THREE.BoxGeometry(0.7, 0.18, 1.5), red, 0, 0.28, 0));
    // everything black on it, in one piece: the seat, the wheels, the steering column, the flag's pole
    sc.add(welded([
      new THREE.BoxGeometry(0.55, 0.12, 0.85).translate(0, 0.5, 0.2),
      ...[[-0.32, 0.55], [0.32, 0.55], [-0.32, -0.55], [0.32, -0.55]].map(([x, z]) => new THREE.CylinderGeometry(0.16, 0.16, 0.1, 16).rotateZ(Math.PI / 2).translate(x, 0.16, z)),
      new THREE.CylinderGeometry(0.04, 0.04, 0.9, 8).translate(0, 0.75, -0.62),
      new THREE.BoxGeometry(0.7, 0.05, 0.05).translate(0, 1.2, -0.62),
      new THREE.CylinderGeometry(0.01, 0.01, 1.2, 4).translate(0, 1.4, 0.7),
    ], black));
    sc.add(mesh(new THREE.BoxGeometry(0.5, 0.3, 0.35), std(0xd9b25a, { roughness: 1 }), 0, 1.0, -0.85)); // the basket
    this.bag = mesh(new THREE.SphereGeometry(0.2, 12, 10), std(0x8a6a3a, { roughness: 1 }), 0, 1.25, -0.85);
    sc.add(this.bag);
    this.flag = mesh(new THREE.PlaneGeometry(0.3, 0.2), new THREE.MeshBasicMaterial({ color: 0xff7a1a, side: THREE.DoubleSide }), 0.12, 1.9, 0.7);
    sc.add(this.flag);
    this.buildTurbo();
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
        a.armL.hand2 = 'flat';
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

  // ---------- 🛵🔥 Grandma's Turbo: two chrome stacks, and a red button ----------
  buildTurbo() {
    const g = (this.turbo = new THREE.Group());
    g.visible = false;
    const chrome = std(0xdde2e8, { metalness: 1, roughness: 0.16 });
    const pipes = [];
    for (const x of [-0.56, 0.56]) {
      pipes.push(new THREE.CylinderGeometry(0.055, 0.055, 0.7, 14).translate(x, 0.72, -0.95));
      pipes.push(new THREE.CylinderGeometry(0.085, 0.055, 0.14, 14).translate(x, 1.12, -0.95));
      pipes.push(new THREE.CylinderGeometry(0.04, 0.04, 0.3, 10).rotateZ(Math.PI / 2).translate(x * 0.76, 0.42, -0.95));
    }
    pipes.push(new THREE.CylinderGeometry(0.095, 0.11, 0.06, 20).translate(0.44, 1.24, -0.6)); // what the button's on
    g.add(mesh(mergeGeometries(pipes), chrome));
    this.redMat = std(0xff1020, { emissive: 0xff0010, emissiveIntensity: 0.8, roughness: 0.25 });
    this.red = mesh(new THREE.SphereGeometry(0.08, 18, 10, 0, TAU, 0, Math.PI / 2), this.redMat, 0.44, 1.265, -0.6);
    // (a finger's easier on something bigger than the button)
    const pad = mesh(new THREE.BoxGeometry(0.4, 0.34, 0.3), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }), 0.44, 1.3, -0.6);
    g.add(this.red, this.clicks.add(pad, 'nitro'));
    this.scooter.add(g);
    // the fire: soft puffs, blue at the pipe, then yellow inside and orange outside, red and gone well
    // before they get to you. (They cover each other, they don't add up: that way lies solid white)
    const N = 70;
    const puff = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.3, depthWrite: false, toneMapped: false });
    puff.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vSoft;').replace('#include <project_vertex>', `#include <project_vertex>
        mat3 puffM = mat3(instanceMatrix);
        vec3 out3 = normalMatrix * (puffM * (normal / vec3(dot(puffM[0], puffM[0]), dot(puffM[1], puffM[1]), dot(puffM[2], puffM[2]))));
        vSoft = abs(dot(normalize(out3), normalize(mvPosition.xyz)));`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vSoft;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.a *= smoothstep(0.05, 0.85, vSoft);');
    };
    puff.customProgramCacheKey = () => 'nitro';
    this.fire = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 2), puff, N);
    this.fire.frustumCulled = false;
    this.fire.visible = false;
    this.fire.setColorAt(0, new THREE.Color(1, 1, 1));
    // (the first lot's the outside of the flames, the rest's the heart of them, drawn on top)
    this.puffs = Array.from({ length: N }, (_, i) => ({ t: (i * 0.618) % 1, side: i % 2 ? 1 : -1, a: i * 2.4, r: 0.7 + ((i * 7) % 10) / 18, heart: i >= N * 0.55 }));
    this.mouths = [new THREE.Vector3(), new THREE.Vector3()];
    this.scene.add(this.fire);
    this.nitro = 0;
    this.burn = 0;
  }
  /** ready: the button's there to be pressed. */
  setTurbo(on, ready = on) {
    this.turbo.visible = on;
    this.armed = ready;
  }
  /** The button: down it goes, and off you go for `secs`. */
  boost(secs) {
    this.armed = false;
    this.nitro = secs;
    if (!calm()) this.jolt = 0.4;
  }
  stepTurbo(dt, t) {
    if (!this.turbo?.visible) return 0;
    this.nitro = Math.max(0, this.nitro - dt);
    this.burn = lerp(this.burn, this.nitro > 0 ? 1 : 0, ease(dt, this.nitro > 0 ? 12 : 5));
    this.red.position.y = lerp(this.red.position.y, this.armed ? 1.265 : 1.235, ease(dt, 20));
    this.redMat.emissiveIntensity = this.armed ? (calm() ? 1.2 : 1.1 + 0.9 * Math.sin(t * 7)) : 0.15;
    // a lick of flame at the stacks while it's armed, the full thing while it burns
    const k = Math.max(this.burn, this.armed && this.running ? 0.12 : 0);
    this.fire.visible = k > 0.02;
    if (!this.fire.visible) return this.burn;
    // (out of the pipes wherever the scooter's got them: it's up on its back wheels)
    const sc = this.scooter, b = this.burn;
    this.mouths.forEach((m, i) => m.set(i ? 0.56 : -0.56, 1.2, -0.95).applyEuler(sc.rotation).add(sc.position));
    this.puffs.forEach((p, i) => {
      p.t += dt * (1.6 + p.r * 1.3);
      if (p.t > 1) p.t -= Math.floor(p.t);
      const u = p.t;
      // back and out to the side, half a metre and no more: it never gets as far as your face, and what's
      // ahead of you is over the top of it
      const wide = u * (p.heart ? 0.03 : 0.07) * (0.4 + 0.6 * b);
      this.tmp.copy(this.mouths[p.side > 0 ? 1 : 0]);
      this.tmp.x += p.side * u * 0.3 * b + Math.sin(p.a + t * 9) * wide;
      this.tmp.y += u * (0.16 - 0.04 * b) + Math.cos(p.a + t * 7) * wide * 0.7;
      this.tmp.z += u * 0.5 * b;
      const full = Math.sin((0.2 + 0.8 * Math.pow(u, 0.7)) * Math.PI); // (thin at the pipe, fat in the middle, nothing at the end)
      const size = Math.max(0.0005, (p.heart ? 0.045 : 0.085) * p.r * full * Math.min(1, k * 1.6 + 0.2));
      this.tmpM.makeScale(size * (1 + 0.5 * b), size, size * (1 + 0.9 * b)).setPosition(this.tmp);
      this.fire.setMatrixAt(i, this.tmpM);
      const c = this.tmpC;
      if (u < 0.1) c.setRGB(0.4, 0.6, 1);
      else if (p.heart) c.setRGB(1, 0.62 - 0.4 * u, 0.12 * (1 - u));
      else c.setRGB(1 - 0.45 * u * u, 0.26 * (1 - 0.8 * u), 0.025);
      this.fire.setColorAt(i, c);
    });
    this.fire.instanceMatrix.needsUpdate = true;
    this.fire.instanceColor.needsUpdate = true;
    return this.burn;
  }

  /** The aisle's machines, dt further along, their screens going round the colours. */
  rollSlots(dt, t = 0) {
    const { k, all, screens } = this.slotRow;
    this.slots.forEach((sl, i) => {
      sl.z += dt * SCOOT_SPEED;
      if (sl.z > 4) sl.z -= 24;
      this.tmpM.makeRotationY(sl.yaw).scale(this.tmp.setScalar(k)).setPosition(sl.x, 0, sl.z);
      for (const im of all) im.setMatrixAt(i, this.tmpM);
      screens.setColorAt(i, this.tmpC.setHSL((((t * 0.3 + sl.z * 0.05) % 1) + 1) % 1, 1, 0.5));
    });
    for (const im of all) im.instanceMatrix.needsUpdate = true;
    screens.instanceColor.needsUpdate = true;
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
    // Dave's watch, for your left wrist (buildArms): the heat and the clock
    this.watchCanvas = paint(256, 168);
    this.watchTex = texFrom(this.watchCanvas, this.renderer);
    this.watch = new THREE.Group();
    this.watch.add(mesh(new THREE.BoxGeometry(1.12, 0.8, 0.16), std(0x2a2a30, { metalness: 0.8, roughness: 0.35, ...over })));
    const face = mesh(new THREE.PlaneGeometry(1, 0.66), new THREE.MeshBasicMaterial({ map: this.watchTex, toneMapped: false, ...over }), 0, 0, 0.09);
    this.watch.add(face);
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
    h.add(this.watch, this.mask);
    this.scene.add(h);
  }

  /** Your own two arms (hands3d.js), in black leather and black gloves: heists have a dress code. */
  buildArms() {
    const rig = Arms.of(buildAvatar({ ...DEFAULT_LOOK, top: 'leather', skin: `#${BLACK.toString(16)}` }, { own: true, gloves: true }));
    if (!rig) return;
    // (drawn after the balaclava's edge, or you'd be looking for your own wrist through the wool)
    const m = rig.mesh.material, over = m.clone();
    over.onBeforeCompile = m.onBeforeCompile;
    over.customProgramCacheKey = m.customProgramCacheKey;
    over.transparent = true;
    rig.mesh.material = over;
    rig.mesh.renderOrder = 20;
    this.arms = new Arms(this.scene, YOU);
    this.arms.wear(rig);
    // (which bits of them are glove: what's hand isn't on the page of cloth with the sleeves, it's way off
    // the edge of it, see NAIL in body3d.js. And what colour each bit of it was, to put it back)
    const g = rig.mesh.geometry, { color, uv } = g.attributes, { start, count } = g.drawRange;
    const at = new Set();
    for (const i of g.index.array.subarray(start, start + count)) if (uv.array[i * 2] > 5) at.add(i);
    const was = new Float32Array(at.size * 3);
    let o = 0;
    for (const i of at) (was[o++] = color.getX(i)), (was[o++] = color.getY(i)), (was[o++] = color.getZ(i));
    this.gloved = { color, at, was, gold: false };
    // the watch goes on the wrist: its face out of the back of it, the right way up when your arm is
    this.arms.wrist.add(this.watch);
    this.watch.position.set(0, 0.1, 0); // (on the sleeve: a leather cuff's in the way of anything else)
    this.strap(ARM_UP);
    this.watch.scale.setScalar(0.17);
    if (this.sticky) this.setGloves(true);
  }
  /** The watch the right way up, with that arm pointing this way (across, up). */
  strap(way) {
    if (this.strapped === way) return;
    this.strapped = way;
    const [c, s] = way, l = Math.hypot(c, s);
    _m.makeBasis(_a.set(s / l, 0, -c / l), _b.set(-c / l, 0, -s / l), _c.set(0, 1, 0));
    this.watch.quaternion.setFromRotationMatrix(_m);
  }
  /** Where they are: the watch up in the corner, where you can read it, and the other one busy. */
  moveArms(dt) {
    const a = this.arms;
    if (!a) return;
    const cam = this.camera, on = this.hud.visible;
    cam.updateMatrixWorld();
    if (on) {
      const tan = Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2), D = 0.36;
      const put = (which, x, y, z, point, palm, fingers) =>
        a.rest(which, { at: _a.set(x, y, z).applyMatrix4(cam.matrixWorld), point: _b.fromArray(point).transformDirection(cam.matrixWorld), palm: _c.fromArray(palm).transformDirection(cam.matrixWorld), elbow: [0.8, -1, -0.3], fingers }, { world: true, rate: 14 });
      const w = Math.min(D * tan * cam.aspect, 0.3);
      const dial = this.mode === 'dial', way = dial ? ARM_LOW : ARM_UP;
      // (at the dial that arm's low and across you: the napkin and the numbers are what you're here to read)
      if (dial) put('left', 0.19 - Math.min(D * tan * cam.aspect * 0.91, 0.3), 0.07 + (tan - 0.6) * 0.07 - D * tan, -D - 0.03, way, [0, 0.1, -1], [1.1, 1.15, 1.2, 1.25, 0.8]);
      else put('left', -w + 0.145, -D * tan + 0.195, -D - 0.03, way, [0, 0.1, -1], [1.1, 1.15, 1.2, 1.25, 0.8]);
      this.strap(way);
      if (dial) {
        // the other hand's up by the dial, going round with it, and under the numbers, not over them
        const s = Math.sin(this.dial.rotation.z * 2) * 0.55;
        put('right', Math.min(w - 0.02, 0.17), -0.17 - (tan - 0.6) * 0.08, -0.52, [-0.25, 0.45, -1], [-Math.cos(s), -Math.sin(s) - 0.25, -0.2], [0.55, 0.6, 0.68, 0.75, 0.5]);
      }
    }
    a.tick(dt, cam, { shown: on });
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
    if (!this.arms) {
      // (nobody's arms came in time: the watch is on its own, in the corner)
      const hh = D * tan, sz = hh * 0.42;
      this.watch.position.set(-hh * cam.aspect + sz * 0.95, -hh + sz * 0.72, -D);
      this.watch.scale.setScalar(sz);
    }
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
    this.ghost.visible = false;
    if (this.fire) this.fire.visible = false;
    if (mode === 'getaway') {
      this.scooter.rotation.x = 0;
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
    this.setGoggles(false);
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
    this.hot = (this.mode === 'intro' && this.held.visible) || (this.mode === 'getaway' && this.armed) ? this.clicks.at(x, y)?.id ?? null : null;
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
    const drift = this.mode === 'dial' ? 0.15 : 1; // (they're on the numbers there: they hardly wander)
    cam.rotateY(-this.lk.x * 0.14 * drift);
    cam.rotateX(this.lk.y * 0.09 * drift);
    if (this.roll) cam.rotateZ(this.roll);
    this.alarm.position.copy(cam.position);
    this.placeHud(t);
    this.moveArms(dt);
    this.bubble.update(dt);
    this.shout.update(dt);
    this.stepFade(dt);
  }

  stepLasers(dt, t) {
    const c = this.c;
    const speed = BEAM_SPEED * this.laserSpeed;
    const run = this.running && !this.busted ? 1 : 0;
    const rush = dt * 2.2 * run * this.laserSpeed; // (tiles a second: they're two metres each)
    slide(this.tiles, 0, rush / 20);
    slide(this.walls, rush * 2, 0);
    for (const l of this.strips) {
      l.position.z += dt * speed * run;
      if (l.position.z > 4) l.position.z -= 40;
    }
    let y = EYE;
    let duck = 0;
    if (c) this.stepGhost(c, t);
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
    this.tapeNapkin();
  }

  stepGetaway(dt, t) {
    const g = this.g;
    const go = this.running && !this.busted ? 1 : 0;
    const burn = this.stepTurbo(dt, t);
    const fast = go * (1 + 1.2 * burn);
    slide(this.carpet, 0, dt * 4 * fast); // (four metres a second)
    this.rollSlots(dt * fast, t);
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
    // (on nitro you're hanging on, half a seat further back)
    const rattle = calm() ? 0 : burn * 0.012;
    this.camera.position.set(sc.position.x + 0.34 + Math.sin(t * 61) * rattle, 1.6 + bump + Math.sin(t * 47) * rattle + burn * 0.04, 0.5 + burn * 0.28);
    if (!calm()) sc.rotation.x = lerp(sc.rotation.x, burn * 0.1, ease(dt, 6)); // a wheelie. at her age
    this.focus.set(sc.position.x + 0.14, 0.95, -9);
    this.roll = calm() ? 0 : sc.rotation.z * 0.8;
  }
}
