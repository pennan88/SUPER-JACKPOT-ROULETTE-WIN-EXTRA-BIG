// 👊 YOUR OWN TWO HANDS: always there, down at the bottom of your view, loosely up like somebody who's
// been in a casino bar before. They're really yours (body3d.js armsOf(): your skin, your sleeves, your
// ink), on arms with elbows in them. They breathe, they swing when you walk, they trail the mouse a
// little; at the roulette table and sat at a game they lie on the rail, out of the way of your bets.
//
// Everything anybody does with their hands is in here once, as poses and moves, and three lots of
// people use it: you in your own eyes (Arms), and you from behind and your friends (Fighter).
//
// For whoever wants to put something in them (the phone, a watch, a drink), hands() is all there is:
//   hands().pose('phone')          hold them like that till you say otherwise (null: as you were). See P
//   hands().hold(obj, { hand })    it's in that hand ('right' | 'left') from now on (null: let go of it)
//   hands().play('drink')          one go of something: see MOVES, and punch() for the fists
//   hands().wrist                  a spot on the back of your left wrist: hang a watch on it
//   hands().rest('right', where)   that hand's yours to put somewhere, every frame you ask (beer pong;
//                                  { first: true }: whoever else is asking, as with the level-up cards)
//
// Units: an avatar's (you3d.js AV_K of the hall's: your eyes are 2.0 over your hips). A pose is written
// for the RIGHT hand as you see it: x to the right, y up, -z ahead of your eyes; the left's its mirror.

import * as THREE from 'three';
import { armsOf, forgetArms, handsOf, pull, upFront } from './body3d.js';
import { surface } from './surface3d.js';

const calm = () => document.body.classList.contains('reduce-motion') || !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const clamp = THREE.MathUtils.clamp;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const FIGHTING = /block|gun|holster/; // (Arms.auto: nothing else gets your hands while it's one of these)
const RIGHT = 0, LEFT = 1; // (body3d.js: grip[0] is the right hand, on the puppet's armL)
const armOf = (a, i) => (i ? a.armR : a.armL);

// ---------- 🥊 the poses ----------
// at: where the middle of the fist goes · point: where the fingers (the knuckles, in a fist) point ·
// palm: which way the palm faces · elbow: [out, up, ahead] · fingers: how shut each one is, [index,
// middle, ring, little, thumb] · fit 0: stays put however narrow the window is
const ROUND = [0.98, 0.98, 0.96, 0.86, 0.16]; // …round a glass (AROUND: where the middle of it is, from the middle of a fist)
const AROUND = [-0.07, 0.07];
const FIST = [1.42, 1.46, 1.48, 1.48, 1.05], LOOSE = [1.3, 1.36, 1.4, 1.42, 0.98], OPEN = [0.18, 0.2, 0.24, 0.3, 0.1];
const TRIGGER = [0.68, 1.05, 1.12, 1.18, 0.62]; // …round the grip of a gun
const h = (at, point, palm, elbow, fingers, fit = 1) => ({ at, point, palm, elbow, fingers, fit });
// ⌚ your left arm up so the watch's face is at (x, y) of your view, z ahead of your eyes, turned to them:
// x and y are out of how wide and tall what you see is (view()). The fist goes wherever that puts it
const upright = (w, t) => w < t * 1.15; // (a phone held up, a tall window)
const facing = (x, y, z, tilt, elbow, turned) => h([x * z, y * z, -z], [1, tilt, turned * x], [turned * x, turned * y, -1], elbow, LOOSE, 0);
const P = {
  // low and easy, thumbs up: ready when you are
  guard: { r: h([0.28, -0.32, -0.68], [-0.2, 0.75, -0.7], [-0.85, 0.05, 0.5], [0.5, -1, -0.25], LOOSE), rate: 11 },
  // 🛡️ both forearms up in front of your face (and a gap to see through)
  block: { r: h([0.15, 0.0, -0.5], [-0.16, 1, -0.2], [-0.9, -0.1, 0.42], [0.3, -1, 0.2], FIST, 0), rate: 34 },
  // out of sight, down by your sides
  down: { r: h([0.4, -1.02, -0.2], [0, -0.5, -0.8], [-1, 0, 0], [0.4, -0.6, -1], LOOSE, 0), rate: 12 },
  // 🔫 the right one round the grip from behind, a finger on the trigger; the left one round the right one
  gun: {
    r: h([0.09, -0.2, -0.84], [0.38, 0, -1], [-1, 0, -0.38], [0.55, -1, -0.1], TRIGGER, 0),
    l: h([0.068, -0.215, -0.84], [0.42, 0.12, -1], [1, 0, 0.42], [0.7, -1, -0.1], [0.98, 1.02, 1.08, 1.12, 0.35], 0), rate: 15,
  },
  // …going in and out from behind your back
  holster: { r: h([0.5, -0.98, 0.02], [0, -1, -0.3], [-1, 0, 0], [0.6, -0.3, -1], TRIGGER, 0), l: null, rate: 15 },
  // 🍸 a glass in your right hand, the other one still ready
  glass: { r: h([0.27, -0.27, -0.7], [-0.45, 0.1, -1], [-1, 0, 0.45], [0.6, -1, -0.1], ROUND), l: null, rate: 12 },
  // …put down, out of sight
  empty: { r: h([0.42, -0.95, -0.35], [-0.1, -0.4, -1], [-0.9, -0.3, 0.2], [0.6, -1, -0.4], ROUND, 0), l: null, rate: 9 },
  // 📱 something flat in your right hand, facing you
  phone: { r: h([0.12, -0.17, -0.6], [-0.28, 1, -0.2], [-0.25, 0.2, 1], [0.35, -1, 0.05], [0.42, 0.5, 0.58, 0.66, 0.2], 0), l: null, rate: 12 },
  // ⌚ a look at your watch: the left forearm across in front of you, the back of the wrist to your face
  // (just under the middle: over whatever console you're sat at. view: whatever shape the window is)
  watch: { r: null, l: { view: (w, t) => (upright(w, t) ? facing(-w + 0.3, -0.21 * t, 0.42, 0.16, [0.9, -0.5, 0.1], 1) : facing(-0.13, -0.17, 0.45, 0.16, [0.9, -0.5, 0.1], 1)) }, rate: 12 },
  // …and just a glance at it: up at the side of your view, all of the dial in it, your knuckles short of
  // the wheel (which starts 0.27 left of the middle; in a tall window they go over the top of it instead).
  // Less room, and your arm's further out, so it's smaller
  glance: {
    r: null,
    l: {
      bent: true, // (that wrist is: the watch clear of it, and your shoulder further in, or your sleeve's in front of the dial)
      view(w, t) {
        if (upright(w, t)) return facing(-w + 0.29, 0.6 * t, 0.52, 0.24, [2, 0.3, -0.2], 0.8);
        const z = clamp(0.52 / (w - 0.33), 0.6, 0.8);
        return facing(Math.max(-w + 0.19 / z, -0.34 - 0.42 / z), 0.27, z, 0.24, [2, 0.1, -0.4], 0.8);
      },
    },
    rate: 13,
  },
};
const flipped = (q) => q && h([-q.at[0], q.at[1], q.at[2]], [-q.point[0], q.point[1], q.point[2]], [-q.palm[0], q.palm[1], q.palm[2]], q.elbow, q.fingers, q.fit);
for (const p of Object.values(P)) p.l = p.l === undefined ? flipped(p.r) : p.l;
export const POSES = Object.keys(P);

// ---------- 👊 the punches ----------
// pulled back, there, and on through; how far your shoulder goes in after it, and the turn in it
const MOVES = {
  straight: {
    wind: h([0.36, -0.31, -0.44], [-0.14, 0.24, -1], [-1, -0.2, 0], [0.7, -0.9, -0.5], FIST),
    // (the arm nearly straight, and the fist in line with it: knuckles first)
    hit: h([0.06, -0.09, -1.36], [-0.42, 0.42, -0.8], [-0.35, -1, 0], [0.8, -0.7, 0], FIST),
    end: h([0.02, -0.12, -1.33], [-0.46, 0.4, -0.8], [-0.3, -1, 0], [0.8, -0.7, 0], FIST),
    lean: 0.16, turn: 0.42,
  },
  hook: {
    wind: h([0.6, -0.24, -0.52], [-0.3, 0.12, -1], [-1, -0.3, 0], [1, -0.4, -0.5], FIST),
    hit: h([0.03, -0.07, -0.98], [-1, 0.28, -0.7], [0, -1, 0], [1, 0.1, 0], FIST),
    end: h([-0.26, -0.1, -0.84], [-1, 0.2, -0.3], [0, -1, 0.1], [1, 0.1, 0], FIST),
    lean: 0.24, turn: 0.62,
  },
  uppercut: {
    wind: h([0.2, -0.7, -0.55], [-0.1, 0.5, -1], [-0.4, 0.6, 0.6], [0.4, -1, -0.6], FIST),
    // (its thumb's side to you, and the back of it to the outside)
    hit: h([0.035, -0.02, -0.92], [-0.2, 1, -0.2], [-1, 0, 0.25], [0.35, -1, 0.1], FIST),
    end: h([0.0, 0.16, -0.8], [-0.22, 1, 0], [-1, 0, 0.35], [0.35, -1, 0.1], FIST),
    lean: 0.26, turn: 0.4,
  },
  // 👉 a poke at a button, a door, a sign
  use: {
    wind: h([0.22, -0.3, -0.7], [-0.2, 0.2, -1], [-0.6, -1, 0], [0.5, -1, 0], [0.2, 1.2, 1.3, 1.35, 0.6]),
    hit: h([0.09, -0.16, -0.98], [-0.2, 0.25, -1], [-0.3, -1, 0], [0.5, -1, 0], [0.04, 1.35, 1.45, 1.45, 0.7]),
    end: h([0.1, -0.18, -0.93], [-0.2, 0.25, -1], [-0.3, -1, 0], [0.5, -1, 0], [0.1, 1.3, 1.4, 1.4, 0.7]),
    lean: 0.12, turn: 0.1, times: [0.07, 0.16, 0.2, 0.42],
  },
  // 🔫 the gun, off its cushion
  grab: {
    wind: h([0.24, -0.3, -0.75], [-0.1, 0.1, -1], [-1, 0, 0], [0.5, -1, 0], OPEN),
    hit: h([0.07, -0.08, -1.08], [-0.05, 0, -1], [-1, 0, 0], [0.5, -1, 0], OPEN),
    end: h([0.08, -0.1, -1.0], [0.3, 0.1, -1], [-1, 0, -0.3], [0.5, -1, 0], TRIGGER),
    lean: 0.25, turn: 0.15, times: [0.09, 0.22, 0.32, 0.52],
  },
  // 🍸 down it goes: up to your mouth, tipped, and back
  drink: {
    wind: h([0.2, -0.2, -0.52], [-0.7, 0.1, -0.7], [-0.7, -0.1, 0.7], [0.8, -0.8, 0], ROUND),
    hit: h([0.07, -0.1, -0.36], [-1, -0.1, -0.1], [0, -0.7, 0.7], [1, -0.6, 0], ROUND),
    end: h([0.03, -0.08, -0.33], [-1, -0.05, -0.1], [0, -0.95, 0.3], [1, -0.4, 0], ROUND),
    lean: 0, turn: 0, times: [0.22, 0.45, 1.0, 1.35],
  },
};
const TIMES = [0.055, 0.12, 0.185, 0.36]; // s: wound up, landed, followed through, back
export const IMPACT = TIMES[1]; // s from the click to somebody's nose
const COMBO = ['straight', 'straight', 'hook', 'uppercut']; // one, two, hook, uppercut
/** How the nth punch of a combo goes. */
export const comboMove = (n) => COMBO[n % COMBO.length];
const MOVE = Object.fromEntries(Object.entries(MOVES).map(([k, m]) => [k, [m, { ...m, wind: flipped(m.wind), hit: flipped(m.hit), end: flipped(m.end) }]]));

// a hand, as it is this frame: { at, point, palm, elbow (THREE.Vector3), fingers }
const hand = () => ({ at: new THREE.Vector3(), point: new THREE.Vector3(0, 0, -1), palm: new THREE.Vector3(0, -1, 0), elbow: new THREE.Vector3(0.5, -1, 0), fingers: [0, 0, 0, 0, 0] });
const VS = ['at', 'point', 'palm', 'elbow'];
const set = (o, q) => { for (const k of VS) q[k].isVector3 ? o[k].copy(q[k]) : o[k].fromArray(q[k]); for (let i = 0; i < 5; i++) o.fingers[i] = q.fingers[i]; return o; };
const mix = (o, q, t) => { for (const k of VS) o[k].lerp(q[k], t); for (let i = 0; i < 5; i++) o.fingers[i] += (q.fingers[i] - o.fingers[i]) * t; return o; };

/** One hand's goes at things: a punch, a poke, a sip. */
class Move {
  constructor() {
    this.t = 1e9;
    this.m = null;
    this.tmp = hand();
    this.path = hand();
    this.off = new THREE.Vector3(); // how far wide of it you are (🥴 Arms.loose)
  }
  start(name, side, heavy = 0) {
    this.off.set(0, 0, 0);
    this.m = MOVE[name][side];
    this.name = name;
    this.heavy = heavy;
    this.T = this.m.times ?? TIMES;
    this.t = 0;
  }
  get on() {
    return !!this.m && this.t < this.T[3];
  }
  /** How far into it your shoulder is (0 … 1). */
  get k() {
    if (!this.on) return 0;
    const [a, b, c, d] = this.T;
    return smooth(a * 0.5, b, this.t) * (1 - smooth(c, d, this.t));
  }
  /** Move `out` (a hand, in whatever space `to` turns a pose into) along with it. */
  apply(out, to) {
    if (!this.on) return;
    const { m, t, path, tmp, off, T: [a, b, c, d] } = this;
    const aim = (q) => (set(tmp, q), tmp.at.add(off), to(tmp));
    set(path, aim(m.wind));
    if (this.heavy && t < b) path.at.lerp(out.at, -0.25 * this.heavy); // (a real haymaker's drawn back further)
    if (t < a) return void mix(out, path, smooth(0, a, t));
    // out of there like a spring, on through, and back where it lives
    const snap = clamp((t - a) / (b - a), 0, 1);
    mix(path, aim(m.hit), 1 - (1 - snap) ** 2);
    if (t > b) mix(path, aim(m.end), smooth(b, c, t));
    mix(out, path, 1 - smooth(c, d, t));
  }
}

// ---------- 🪞 things made for holding ----------
const NO_PLANES = [], blank = new THREE.Scene();
/** compileAsync() for something in the hall's own scene, which nothing cuts bits off. (How many clipping
 *  planes there are is part of a shader, and three goes by the last thing it drew: a room, as likely as
 *  not, with six. So an empty scene's drawn first, with none.) */
export function compiled(obj, camera, scene, renderer) {
  const planes = renderer.clippingPlanes, target = renderer.getRenderTarget(), reset = renderer.info.autoReset;
  try {
    renderer.info.autoReset = false; // (the casino's draw counts stand)
    renderer.setRenderTarget(null);
    renderer.clippingPlanes = NO_PLANES;
    renderer.render(blank, camera);
    return renderer.compileAsync(obj, camera, scene);
  } finally {
    renderer.info.autoReset = reset;
    renderer.clippingPlanes = planes;
    renderer.setRenderTarget(target);
  }
}
const nearer = new WeakMap(); // a material → the same, right under your nose
/** The same thing, drawn in front of any wall (body3d.js upFront): for what's in your hand. */
export function near(obj) {
  const swap = (m) => {
    let n = nearer.get(m);
    if (n) return n;
    n = m.clone();
    const was = m.onBeforeCompile, key = m.customProgramCacheKey();
    n.onBeforeCompile = (s, r) => {
      was.call(n, s, r);
      s.vertexShader = upFront(s.vertexShader);
    };
    n.customProgramCacheKey = () => `${key}|near`;
    nearer.set(m, n);
    nearer.set(n, n); // (it's as near as it gets: pick a thing up twice and it isn't done twice, shader and all)
    return n;
  };
  obj.traverse((o) => {
    if (o.material) o.material = Array.isArray(o.material) ? o.material.map(swap) : swap(o.material);
    o.frustumCulled = false;
  });
  return obj;
}
let solid = null;
/** Metal, ivory and leather in one go: each vertex knows its own colour and how shiny it is. */
function solidMat() {
  if (solid) return solid;
  solid = surface(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1 }), 'none');
  solid.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 finish;\nvarying vec2 vFinish;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFinish = finish;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vFinish;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vFinish.x;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vFinish.y;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vColor * vFinish.y * 0.1;'); // (gold glows a bit, wherever you take it)
  };
  solid.customProgramCacheKey = () => 'hand-solid';
  solid.userData.shared = true;
  solid.dispose = () => {}; // (everybody's gun is made of it)
  return solid;
}
/** Lots of bits as one mesh, one draw: [[geometry, colour, roughness, metalness], …] (the geometries are used up). */
export function fuse(parts) {
  let nv = 0, ni = 0;
  for (const [g] of parts) (nv += g.attributes.position.count), (ni += g.index ? g.index.count : g.attributes.position.count);
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), col = new Float32Array(nv * 3), fin = new Uint8Array(nv * 2), ix = new Uint32Array(ni);
  const c = new THREE.Color();
  let v = 0, i = 0;
  for (const [g, color, rough, metal] of parts) {
    const n = g.attributes.position.count, I = g.index;
    pos.set(g.attributes.position.array, v * 3);
    nor.set(g.attributes.normal.array, v * 3);
    c.set(color);
    for (let k = v; k < v + n; k++) (col[k * 3] = c.r), (col[k * 3 + 1] = c.g), (col[k * 3 + 2] = c.b), (fin[k * 2] = rough * 255), (fin[k * 2 + 1] = metal * 255);
    for (let k = 0; k < (I ? I.count : n); k++) ix[i++] = v + (I ? I.getX(k) : k);
    v += n;
    g.dispose();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('finish', new THREE.BufferAttribute(fin, 2, true));
  geo.setIndex(new THREE.BufferAttribute(ix, 1));
  return new THREE.Mesh(geo, solidMat());
}

// ---------- 🤲 yours, in your own eyes ----------
const _q = new THREE.Quaternion(), _qi = new THREE.Quaternion(), _hq = new THREE.Quaternion(), _yq = new THREE.Quaternion(), _cq = new THREE.Quaternion(), _v = new THREE.Vector3(), _f = new THREE.Vector3();
const _eq = new THREE.Quaternion(), _wq = new THREE.Quaternion(), _m = new THREE.Matrix4(), _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3();
const _e = new THREE.Euler(0, 0, 0, 'YXZ');
const TURN = new THREE.Quaternion(0, 1, 0, 0); // (an avatar faces +z, you look down -z)
const SHORT = 0.01; // (your fist can be this far short of where the watch wants it: the strap gives that much)
const SQUARE = 0.32; // (how far round the idle clip has one shoulder ahead of the other)
const EYE_UP = 2.0, EYE_FWD = 0.3; // your eyes, over your hips and ahead of them (you3d.js)

export class Arms {
  /** scene: whose they are drawn in. k: an avatar unit, in that scene's. */
  constructor(scene, k) {
    this.scene = scene;
    this.k = k;
    this.rig = null;
    this.cur = [set(hand(), P.guard.r), set(hand(), P.guard.l)]; // where they are, as you see them
    this.out = [hand(), hand()];
    this.lying = [0, 1].map(() => ({ q: hand(), s: 0, asked: 0, firm: 0, world: false, rate: 7, lean: 0, leant: 0, who: '', was: '', from: hand(), last: hand(), slide: 0 })); // put somewhere by somebody (rest())
    this.moves = [new Move(), new Move()];
    this.asked = null; // pose()
    this.auto = 'guard'; // what they're up to when nobody's said (brawl.js: the block, the gun)
    this.onTable = false; // they're lying on the roulette table: a click there's a bet, never a punch (you3d.js)
    this.also = null; // the same moves on the rest of you, for when you see yourself from behind (a Fighter)
    this.sips = null; // a drink on its way down
    this.gun3 = null; // 🔫 the gun, for your hand as seen from behind (brawl.js)
    this.held = [null, null];
    this.wristAt = new THREE.Group(); // (always the same one, whatever arms you've got on)
    this.worn = null; // …and how it sits on your arm: { up, tilt, clear, moved(where it is now) } (watch3d.js). Null: it goes with the hand
    this.bent = 0; // 0 … 1: your wrist's well bent under it (P.glance), so it's come up off your arm a bit
    this.dial = 0.1; // how far out of the middle of your wrist the watch's face is (watch3d.js)
    this.eyed = 0; // 0 … 1: you're looking at it, so your arm goes with your eyes, not your shoulders
    this.hike = 0; // how far your shoulders have come up after that arm (reachFor())…
    this.hikeTo = new THREE.Vector3(0, 1, 0); // …and which way that is
    this.lag = { yaw: 0, pitch: 0, on: false };
    this.kick = 0; // a gun going off
    this.jolt = 0; // a punch caught on your forearms
    this.loose = 0; // 🥴 0 … 1: they get there late, wander about and miss a bit (drunk3d.js). Never your punches
    this.hop = 0; // (…and a hiccup)
    this.bobs = { x: 0, y: 0, z: [0, 0] };
    this.lean = 0;
    this.shown = false;
    this.tmp = hand();
    this.look = { yaw: 0, pitch: 0 };
    this.t = 0;
  }

  // ---------- getting them on ----------
  /** The arms off somebody (built with opts.own): not worn yet, so their shaders can be got ready first. */
  static of(avatar) {
    return armsOf(avatar);
  }
  static drop(rig) {
    if (rig) forgetArms(rig);
  }
  wear(rig) {
    if (this.rig) {
      this.scene.remove(this.rig.root);
      forgetArms(this.rig);
    }
    this.rig = rig;
    if (!rig) return;
    rig.root.scale.setScalar(this.k);
    rig.root.visible = this.shown;
    this.scene.add(rig.root);
    for (const i of [0, 1]) if (this.held[i]) rig.grip[i].add(this.held[i].obj);
    rig.wrist[LEFT].add(this.wristAt);
  }

  // ---------- what you can do with them ----------
  /** Hold them like that (a name out of P) till it's null again. */
  pose(name = null) {
    if (name && !P[name]) return console.warn('hands: no such pose:', name);
    this.asked = name;
  }
  /**
   * It's in your hand, till hold(null). Its origin is the middle of your fist: -z the way your fingers
   * point, +y up past your thumb, +x to your right. size: how many avatar units one of its own is.
   * plain: leave its materials alone (it's drawn with everything else, and a wall can cut it off).
   * lent: only for as long as somebody's putting that hand somewhere (rest()), or it's mid-move.
   */
  hold(obj, { hand = 'right', at = [0, 0, 0], turn = [0, 0, 0], size = 1, plain = false, lent = false } = {}) {
    const i = hand === 'left' ? LEFT : RIGHT;
    this.held[i]?.obj.removeFromParent();
    this.held[i] = null;
    if (!obj) return;
    if (!plain) near(obj);
    obj.position.fromArray(at);
    obj.rotation.set(...turn);
    obj.scale.setScalar(size);
    this.held[i] = { obj, lent };
    this.rig?.grip[i].add(obj);
  }
  holding(hand = 'right') {
    return this.held[hand === 'left' ? LEFT : RIGHT]?.obj ?? null;
  }
  /** One go of something (a key of MOVES: 'use', 'grab', 'drink'), with that hand. */
  play(name, hand = 'right') {
    if (!MOVES[name]) return console.warn('hands: no such move:', name);
    const m = this.moves[hand === 'left' ? LEFT : RIGHT];
    m.start(name, hand === 'left' ? LEFT : RIGHT);
    if (!(this.loose > 0.2) || calm()) return;
    m.t = -0.2 * this.loose;
    if (name !== 'drink') m.off.set(Math.random() - 0.5, Math.random() - 0.6, 0).multiplyScalar(0.24 * this.loose); // (you never miss your own mouth)
  }
  /** 👊 side: 0 the right, 1 the left. heavy: 0 … 1, how much behind it. */
  punch(side, name = 'straight', heavy = 0) {
    this.drop();
    this.moves[side].start(name, side, heavy);
    this.also?.punch(side, name, heavy);
  }
  /** 🔫 it went off */
  recoil() {
    this.kick = 1;
    this.also?.recoil();
  }
  /** 🛡️ something landed on them */
  thud(k = 1) {
    this.jolt = k;
    this.also?.thud();
  }
  /** Something's about to be in them for the first time: its shaders are got ready in the background now,
   *  not on the frame you get it. */
  ready(obj, camera, scene, renderer) {
    try {
      compiled(near(obj.clone()), camera, scene, renderer).catch(() => {});
    } catch {
      // (no compileAsync: it's compiled when it's first drawn)
    }
  }
  /** 🍸 A drink's landed in your hand (obj, at the size it is in the hall): down it goes, and the glass is gone. */
  sip(obj) {
    if (!this.shown || this.held[RIGHT]) return false;
    const size = obj.scale.x / this.k;
    this.hold(obj, { size, at: [AROUND[0], -(obj.userData.grip ?? 0.16) * size, AROUND[1]] });
    this.sips = { t: 0, on: false };
    return true;
  }
  /** (…or you needed that hand for something) */
  drop() {
    if (!this.sips) return;
    this.sips = null;
    this.hold(null);
    if (this.moves[RIGHT].name === 'drink') this.moves[RIGHT].t = 1e9;
  }
  /**
   * That hand's somewhere of your choosing, this frame: { at, point, palm, elbow, fingers } (ask every
   * frame; stop asking and it goes back to what it was doing). world: `at` is a spot in the scene and the
   * directions are its too. Otherwise it's ahead of your eyes, but level, and turning with your body.
   * first: this goes before anybody who asks without it (the table's rail doesn't get that hand meanwhile).
   * lean: how far your shoulders go in after it (or back from it, under 0). who: whose idea it is (from
   * one's to another's it moves over, it doesn't jump). eyes: it goes up and down with them as well, so
   * it's at the same spot on your view wherever you look (something you're holding up to read).
   */
  rest(which, q, { world = false, eyes = false, rate = 7, first = false, lean = 0, who = 'game' } = {}) {
    const l = this.lying[which === 'left' || which === LEFT ? LEFT : RIGHT];
    if (first) l.firm = 2;
    else if (l.firm > 0) return;
    for (const k of VS) if (q[k]) q[k].isVector3 ? l.q[k].copy(q[k]) : l.q[k].fromArray(q[k]);
    if (q.fingers) for (let i = 0; i < 5; i++) l.q.fingers[i] = q.fingers[i];
    l.world = world;
    l.eyes = eyes;
    l.rate = rate;
    l.lean = lean;
    l.who = who;
    l.asked = 2;
  }
  /** Has somebody put that hand somewhere already, this frame? */
  placed(which) {
    return this.lying[which === 'left' || which === LEFT ? LEFT : RIGHT].asked === 2;
  }
  /** Where the back of your left wrist is (a group: +y out of it, -z to the hand). It's yours to hang a watch on. */
  get wrist() {
    return this.wristAt;
  }

  /**
   * A watch is strapped to your forearm: bend your wrist and it stays put, flat on the arm. But when it's
   * up for you to read it's square to your eyes, like the back of the hand (P.watch, P.glance), and then
   * it's turned that way on its strap. (And if your wrist's well bent for that, `clear` of your arm.)
   */
  strapped() {
    const { fore, wrist, grip } = this.rig, g = this.wristAt;
    if (!this.worn || !fore) return;
    _m.copy(wrist[LEFT].matrix).invert().multiply(fore[LEFT].matrix);
    g.quaternion.setFromRotationMatrix(_m).multiply(_wq.setFromAxisAngle(_x.set(1, 0, 0), -Math.atan(this.worn.tilt)));
    g.position.set(0, this.worn.up, 0).applyMatrix4(_m);
    if (this.eyed) this.square(g, wrist, grip);
    if (!this.worn.moved) return;
    g.updateMatrix();
    this.worn.moved(_m.multiplyMatrices(wrist[LEFT].matrix, g.matrix));
  }
  /** …up for you to read: the watch turned to your eyes, and its face where they are. */
  square(g, wrist, grip) {
    g.quaternion.slerp(_wq.set(0, 0, 0, 1), this.eyed);
    // (your arm's only so long: in a narrow window your fist doesn't get all the way there. The face does)
    _z.fromArray(armOf(this.rig, LEFT).at).sub(_v.setFromMatrixPosition(grip[LEFT].matrix));
    _z.add(_v.set(0, this.worn.clear * this.bent, 0).applyMatrix4(wrist[LEFT].matrix));
    g.position.lerp(_z.applyMatrix4(_m.copy(wrist[LEFT].matrix).invert()), this.eyed);
  }

  /**
   * In a tall window the watch goes high up, and sat down your shoulders are low: a straight arm doesn't
   * get there, and the watch would be up in the air by itself with its strap left behind on your arm. So
   * your shoulder comes up after it, by as much as your fist was short of it last frame. e: how quickly.
   */
  reachFor(on, e) {
    if (!on) return void (this.hike = this.hike * (1 - e) < 0.002 ? 0 : this.hike * (1 - e));
    _z.fromArray(armOf(this.rig, LEFT).at).sub(_v.setFromMatrixPosition(this.rig.grip[LEFT].matrix));
    const short = _z.length();
    if (short > SHORT / 2) this.hikeTo.lerp(_z.divideScalar(short), e).normalize();
    this.hike = Math.max(0, this.hike + (short - SHORT) * e);
  }

  /** A left hand whose `at` is where the watch's face goes → the same hand, with its fist where that puts it. */
  byDial(o, lift) {
    const { grip, wrist } = this.rig;
    // (the face, as seen from the middle of the fist: the hand's all one piece, so it's always the same)
    _v.set(0, this.dial + lift, 0).applyMatrix4(wrist[LEFT].matrix).applyMatrix4(_m.copy(grip[LEFT].matrix).invert());
    _z.copy(o.point).normalize().negate();
    _x.copy(o.palm).addScaledVector(_z, -o.palm.dot(_z)).normalize();
    o.at.addScaledVector(_x, -_v.x).addScaledVector(_y.crossVectors(_z, _x), -_v.y).addScaledVector(_z, -_v.z);
  }

  // ---------- every frame ----------
  /**
   * cam: the camera, where it'll be drawn from. shown: are they there at all. walk / phase / run: your
   * feet (you3d.js). you: your avatar, if it's there (your shoulders are its shoulders, when you look down).
   */
  tick(dt, cam, { shown = true, walk = 0, phase = 0, run = 0, you = null } = {}) {
    const rig = this.rig;
    this.shown = shown && !!rig;
    if (rig) rig.root.visible = this.shown;
    for (const m of this.moves) m.t += dt;
    this.kick = Math.max(0, this.kick - dt * 5.5);
    this.jolt = Math.max(0, this.jolt - dt * 4.5);
    this.hop = Math.max(0, this.hop - dt * 3.2);
    this.t += dt;
    if (this.sips) this.sipping(dt);
    for (const i of [0, 1]) if (this.held[i]?.lent && !(this.lying[i].asked > 0) && !this.moves[i].on) this.hold(null, { hand: i ? 'left' : 'right' });
    if (!this.shown) {
      for (const l of this.lying) (l.asked = l.s = l.leant = 0), (l.was = '');
      this.lag.on = false;
      this.eyed = this.bent = this.hike = 0;
      return;
    }
    const still = calm() ? 0.15 : 1;
    const K = this.k;

    // which way you're looking (however your head's tilted)
    cam.getWorldDirection(_f);
    const pitch = Math.asin(clamp(_f.y, -1, 1));
    const yaw = Math.abs(_f.y) > 0.999 ? this.look.yaw : Math.atan2(-_f.x, -_f.z);
    const L = this.lag;
    const far = Math.atan2(Math.sin(yaw - L.yaw), Math.cos(yaw - L.yaw));
    if (!L.on || Math.abs(far) > 1.2) (L.on = true), (L.yaw = yaw), (L.pitch = pitch); // (a taxi, not a turn)
    else {
      const e = 1 - Math.exp(-dt * 13 * (1 - 0.62 * this.loose));
      L.yaw += far * e;
      L.pitch += (pitch - L.pitch) * e;
    }
    this.look.yaw = yaw;
    this.look.pitch = pitch;
    // the hands: with your eyes, a beat behind. Looking right down they don't come all the way with you,
    // so you see them, and your shoes past them
    const dy = clamp(Math.atan2(Math.sin(L.yaw - yaw), Math.cos(L.yaw - yaw)), -0.3, 0.3) * 0.4 * still;
    const dp = clamp(L.pitch - pitch, -0.3, 0.3) * 0.35 * still;
    const low = pitch < -0.45 ? -0.45 + (pitch + 0.45) * 0.35 : pitch;
    _hq.setFromEuler(_e.set(low + dp, yaw + dy, 0));
    _yq.setFromEuler(_e.set(0, yaw, 0));

    // --- where your shoulders are: under your eyes, and going with them; looking down at yourself,
    // they're your body's own (the rest of you's right there)
    const down = smooth(-0.3, -1.0, pitch);
    const s0 = this.moves[0].k, s1 = this.moves[1].k;
    const lent = this.lying.map((l) => (l.leant += ((l.asked > 0 ? l.lean : 0) - l.leant) * (1 - Math.exp(-dt * Math.min(l.rate, 14)))));
    const into = Math.max(s0 * (this.moves[0].m?.lean ?? 0), s1 * (this.moves[1].m?.lean ?? 0), ...lent) + Math.min(0, ...lent);
    const twist = s0 * (this.moves[0].m?.turn ?? 0) - s1 * (this.moves[1].m?.turn ?? 0);
    const lying = Math.max(this.lying[0].s, this.lying[1].s);
    const reach = 0.2 * lying; // (hands on a table: you lean in a bit, all of you)
    const name = this.asked ?? (this.sips && !FIGHTING.test(this.auto) ? (this.sips.t < 1.7 ? 'glass' : 'empty') : this.auto);
    const want = P[name];
    this.eyed += ((want.l?.view ? 1 : 0) - this.eyed) * (1 - Math.exp(-dt * want.rate));
    if (this.eyed < 0.002) this.eyed = 0;
    this.bent += ((want.l?.bent ? 1 : 0) - this.bent) * (1 - Math.exp(-dt * want.rate));
    const lean = (0.42 + into) * (1 - down) + reach * down + 0.25 * this.eyed + 0.2 * this.bent; // (an arm held out needs a shoulder behind it)
    _q.setFromEuler(_e.set(pitch * (1 - down) * (1 - lying * 0.6), yaw + twist * (1 - down), 0)).multiply(TURN);
    const root = rig.root;
    root.quaternion.copy(_q);
    root.position.copy(cam.position).sub(_v.set(0, EYE_UP * K, EYE_FWD * K).applyQuaternion(_q));
    _v.set(_f.x, _f.y * (1 - down), _f.z).normalize();
    root.position.addScaledVector(_v, lean * K);
    if (this.hike) root.position.addScaledVector(_v.copy(this.hikeTo).applyQuaternion(_q), this.hike * K);
    if (you) {
      root.position.y += (you.root.position.y - (cam.position.y - EYE_UP * K)) * down;
      you.root.position.addScaledVector(_v.set(0, 0, -1).applyQuaternion(_yq), reach * K);
      // (you stand square to what you're looking at, not side on like a cowboy)
      // (and all of you turns into a punch, if you're looking down at yourself throwing it)
      you.body.rotation.set(into * 0.4 * down, SQUARE * clamp(1 + you.legs[0].rotation.x + you.legs[1].rotation.x, 0, 1) + twist * down, 0);
      rig.body.quaternion.copy(you.body.quaternion);
      // (…and they stand, sit and walk the way the rest of you does)
      for (const i of [0, 1]) rig.legs[i].rotation.copy(you.legs[i].rotation);
      rig.body.position.copy(you.body.position);
      rig.run = you.run;
      // (and the bit of shoulder you've still got on goes where the arm on it goes)
      for (const i of [0, 1]) for (const k of ['at', 'point', 'palm', 'elbow']) armOf(you, i)[k] = armOf(rig, i)[k];
    }
    rig.show(!!you && down > 0.6);
    _qi.copy(root.quaternion).invert();

    this.eyes = cam.position;

    // --- how they're held
    const tall = Math.tan((cam.fov * Math.PI) / 360), wide = tall * cam.aspect;
    const fx = clamp(wide / 0.95, 0.62, 1.08), fy = 1 + clamp(tall / 0.7 - 1, 0, 1) * 0.55;
    const b = this.bobs;
    const swing = walk * (1 + run * 0.9) * still;
    b.x = Math.sin(phase) * 0.014 * swing;
    b.y = (Math.sin(this.t * 1.75) * 0.0075 * (1 - walk * 0.6) + Math.abs(Math.cos(phase)) * -0.02 * swing) * (still < 1 ? 0.4 : 1);
    b.z[0] = Math.sin(phase) * 0.045 * swing;
    b.z[1] = -b.z[0];
    const steady = name === 'gun' || want.l?.view ? 0.35 : name === 'block' ? 0.2 : 1;
    // (the arm with the watch on it: exactly where you're looking, however far down that is)
    if (this.eyed) _eq.copy(_hq).slerp(cam.quaternion, this.eyed);
    const jx = still * this.jolt * Math.sin(this.t * 70) * 0.018, jz = this.jolt * 0.12;

    for (const i of [0, 1]) {
      const c = this.cur[i], o = this.out[i], tmp = this.tmp;
      const mine = i ? want.l : want.r;
      const p = mine ?? (i ? P.guard.l : P.guard.r);
      set(tmp, p.view ? p.view(wide, tall) : p);
      if (p.view) this.byDial(tmp, p.bent && this.worn ? this.worn.clear : 0);
      else if (p.fit) (tmp.at.x *= fx), (tmp.at.y *= fy);
      mix(c, tmp, 1 - Math.exp(-dt * want.rate));
      set(o, c);
      o.at.x += b.x * steady + jx;
      o.at.y += b.y * steady;
      o.at.z += b.z[i] * steady + jz;
      if (this.loose || this.hop) {
        // each one off on a little wander of its own, and up they go with a *hic*
        const u = this.t * 0.8 + i * 40, w = this.loose * steady * still;
        o.at.x += w * 0.045 * (Math.sin(u) + 0.6 * Math.sin(u * 2.7 + 1));
        o.at.y += w * 0.03 * (Math.sin(u * 1.3 + 2) + 0.5 * Math.sin(u * 3.1)) - w * 0.02 + 0.11 * still * Math.sin(Math.min(1, this.hop * 1.4) * Math.PI);
      }
      if (this.kick) {
        const r = this.kick * this.kick;
        o.at.y += r * 0.07;
        o.at.z += r * 0.11;
        o.point.y += r * 0.55;
        if (i === RIGHT) o.fingers[0] += 0.4 * smooth(0.5, 1, this.kick);
      }
      const eyes = i === LEFT && this.eyed ? _eq : _hq;
      this.local(o, eyes);

      // lying on something (or in somebody else's hands)
      const l = this.lying[i];
      const taken = mine && (this.asked || this.sips || FIGHTING.test(this.auto)); // (that one's got something better to do)
      l.s += ((l.asked > 0 && !taken ? 1 : 0) - l.s) * (1 - Math.exp(-dt * (p.view ? want.rate : l.rate)));
      if (l.asked > 0) l.asked--;
      if (l.firm > 0) l.firm--;
      if (l.s > 0.002) {
        const q = l.world ? this.fromWorld(set(tmp, l.q)) : this.local(set(tmp, l.q), l.eyes ? cam.getWorldQuaternion(_cq) : _yq);
        if (l.who !== l.was) {
          l.slide = l.was ? 1 : 0; // (off the lever and back in your lap, say)
          l.was = l.who;
          set(l.from, l.last);
        }
        if ((l.slide *= Math.exp(-dt * l.rate)) > 0.005) mix(q, l.from, l.slide);
        set(l.last, q);
        mix(o, q, l.s);
      } else (l.s = 0), (l.was = '');

      this.moves[i].apply(o, (q) => this.local(q, _hq));

      const arm = armOf(rig, i);
      arm.at = o.at.toArray(arm.at || []);
      arm.point = o.point.toArray(arm.point || []);
      arm.palm = o.palm.toArray(arm.palm || []);
      arm.elbow = o.elbow.toArray(arm.elbow || []);
      arm.fingers = o.fingers;
    }
    pull(rig, performance.now() / 1000);
    this.reachFor(want.l?.bent && upright(wide, tall), 1 - Math.exp(-dt * want.rate * 2));
    this.strapped();
    root.updateMatrixWorld(true);
  }
  sipping(dt) {
    const s = this.sips;
    s.t += dt;
    if (FIGHTING.test(this.auto) || this.asked) return this.drop();
    if (!s.on && s.t > 0.3) (s.on = true), this.play('drink');
    if (s.t > 2.0) this.drop();
  }
  /** A hand as you see it (turned by q about your eyes) → your shoulders' own space. */
  local(o, q) {
    o.at.applyQuaternion(q).multiplyScalar(this.k).add(this.eyes);
    o.point.applyQuaternion(q);
    o.palm.applyQuaternion(q);
    return this.fromWorld(o);
  }
  fromWorld(o) {
    o.at.sub(this.rig.root.position).applyQuaternion(_qi).divideScalar(this.k);
    o.point.applyQuaternion(_qi);
    o.palm.applyQuaternion(_qi);
    return o;
  }
}

// ---------- 🥊 the same moves on anybody (your friends, and you from behind) ----------
const HANG = [h([-0.42, 0.42, 0.1], [0, -1, 0.15], [1, 0, 0], [0.3, -0.4, -1], LOOSE), h([0.42, 0.42, 0.1], [0, -1, 0.15], [-1, 0, 0], [0.3, -0.4, -1], LOOSE)];
/** A pose as they'd see it → their own body's space. */
const onBody = (o) => {
  o.at.set(-o.at.x, EYE_UP + o.at.y, EYE_FWD * 0.6 - o.at.z);
  o.point.set(-o.point.x, o.point.y, -o.point.z);
  o.palm.set(-o.palm.x, o.palm.y, -o.palm.z);
  return o;
};
export class Fighter {
  constructor(a) {
    this.a = a;
    this.k = 0; // 0: their arms are their own business … 1: they're fighting
    this.cur = [set(hand(), HANG[0]), set(hand(), HANG[1])];
    this.out = hand();
    this.tmp = hand();
    this.moves = [new Move(), new Move()];
    this.kick = 0;
    this.jolt = 0;
    this.gun = null;
    this.bent = [0, 0]; // how far this has leant them over, on top of whatever else has
  }
  punch(side, name = 'straight', heavy = 0) {
    this.moves[side].start(name, side, heavy);
  }
  recoil() {
    this.kick = 1;
  }
  thud() {
    this.jolt = 1;
  }
  /** This gun's in their hand now (null: none is). */
  take(gun) {
    const { a } = this;
    if (gun !== this.gun) {
      this.gun?.removeFromParent();
      this.gun = gun;
      if (gun && a.person) handsOf(a).grip[RIGHT].add(gun);
      else if (gun) a.armL.g.add(gun), gun.position.set(0, -1.02, 0.08), (gun.rotation.x = -Math.PI / 2);
    }
    if (a.held3 && !!gun !== !!this.putDown) a.held3.visible = !(this.putDown = !!gun); // (they've put their drink down for this)
  }
  /** Every frame, after whatever posed them (you3d.js pose()). pose: 'block', 'gun', or null. gun: the thing itself. */
  tick(dt, { pose = null, gun = null } = {}) {
    const { a, moves } = this;
    for (const m of moves) m.t += dt;
    this.kick = Math.max(0, this.kick - dt * 5);
    this.jolt = Math.max(0, this.jolt - dt * 4.5);
    const swinging = moves[0].on || moves[1].on;
    const on = pose || swinging;
    this.k = on ? Math.min(1, this.k + dt * 11) : Math.max(0, this.k - dt * 5);
    this.take(gun);
    const s0 = moves[0].k, s1 = moves[1].k;
    // (the shoulder goes in after the fist)
    const y = s0 * 0.45 - s1 * 0.45, x = Math.max(s0, s1) * 0.16;
    a.body.rotation.y += y - this.bent[0];
    a.body.rotation.x += x - this.bent[1];
    this.bent = [y, x];
    if (!a.person) return this.chunky(pose);
    if (!this.k && !on) {
      if (this.busy) for (const i of [0, 1]) { const arm = armOf(a, i); arm.at = arm.point = arm.palm = arm.elbow = arm.fingers = null; }
      this.busy = false;
      return;
    }
    this.busy = true;
    const want = P[pose] ?? P.guard, k = smooth(0, 1, this.k);
    for (const i of [0, 1]) {
      const o = set(this.out, HANG[i]);
      // (one jab from somebody with their hands in their pockets only takes the one arm)
      const part = pose || moves[i].on ? k : k * 0.5;
      const q = (i ? want.l : want.r) ?? (i ? P.guard.l : P.guard.r);
      mix(this.cur[i], onBody(set(this.tmp, q)), 1 - Math.exp(-dt * want.rate));
      mix(o, this.cur[i], part);
      if (this.kick) (o.at.y += this.kick ** 2 * 0.12), (o.at.z -= this.kick ** 2 * 0.1), (o.point.y += this.kick ** 2 * 0.7);
      if (this.jolt) o.at.z -= this.jolt * 0.1;
      moves[i].apply(o, onBody);
      const arm = armOf(a, i);
      arm.at = o.at.toArray(arm.at || []);
      arm.point = o.point.toArray(arm.point || []);
      arm.palm = o.palm.toArray(arm.palm || []);
      arm.elbow = o.elbow.toArray(arm.elbow || []);
      arm.fingers = o.fingers.slice();
    }
  }
  /** (the old round people, if the real ones never turned up: one stiff arm at a time) */
  chunky(pose) {
    const { a, moves } = this;
    for (const i of [0, 1]) {
      const g = armOf(a, i).g;
      if (moves[i].on) g.rotation.x = -1.55 * moves[i].k;
      else if (pose === 'block') g.rotation.set(-2.1, 0, i ? -0.4 : 0.4);
      else if (pose === 'gun' && !i) g.rotation.x = -1.45 - this.kick * 0.6;
      else if (pose === 'guard') g.rotation.set(-1.15, 0, i ? -0.2 : 0.2);
    }
  }
}

// ---------- hands() ----------
let mine = null;
/** Your hands, once you're in the casino (you3d.js puts them on). Null before that, and outside it. */
export const hands = () => mine;
export const setHands = (a) => (mine = a);

// ---------- 🪑 where they lie ----------
const FLAT = [0.22, 0.26, 0.3, 0.34, 0.15];
/** A hand (0 the right, 1 the left) laid flat, palm down, at (x, y, z), its fingers ahead ([ax, az]) and in a bit. */
export const flat = (i, x, y, z, ax = 0, az = -1) => {
  const s = i === LEFT ? -0.25 : 0.25;
  // (ahead: [ax, az]; to the right of that: [-az, ax])
  return { at: [x, y, z], point: [ax + az * s, -0.05, az - ax * s], palm: [0, -1, 0], elbow: [1, -0.5, -0.4], fingers: FLAT };
};
