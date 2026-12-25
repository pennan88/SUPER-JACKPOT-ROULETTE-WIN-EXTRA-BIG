// 🪞 One mirror for the whole casino: the fountain's water, the polished stone round it and the
// glass in the boutique (style3d.js) all have their pictures taken here.
//
// - photograph(): draws a scene into a small picture of its own and leaves the renderer exactly as it found
//   it. pictureFrame() makes the picture: three.js takes a target marked as a headset's for a screen, the
//   same tone and colours, so everything in it is drawn with the very shaders it's already drawn with.
//   Nothing to compile, nothing to switch.
// - lying(): a flat thing you see yourself in, lying down (water, stone). Your eyes go as far under it as
//   they're over it and look back up; the near side of the picture is cut off along the surface itself, so
//   what stands on it meets its own feet. There's one camera for all of them and it takes a picture every
//   other frame, or every frame while you're on the move or somebody's walking on the stone (never two in
//   one): with water and stone both in front of you they take turns. A picture remembers where it was taken
//   from, so an old one still fits the floor. It doesn't fit somebody who's walked on since: with anybody
//   on the move on the stone, or right beside it, the stone goes first and its picture's never more than a
//   frame old. (You stood still: the water gets every fourth. It's only waves.)
// - Only what's worth seeing upside down is in it (reflects(), HERDS): the building, its gold and its lamps,
//   the people near by, you. Half the size of the screen at most, no shadows drawn again. Nothing in view: nothing drawn.

import * as THREE from 'three';
import { behindCurtain, frameHooks, here, walkingIn, world } from './world.js';
import { notYet, stillAtIt } from './compile.js';
import { onQuality } from './quality.js';

export const MIRROR = 9; // (the layer of everything that's in the reflection. The casino's own camera isn't on it)
const MOST = 52; // draws a picture, at most (what's over that stays out: the people furthest off)
const NO_PLANES = [];

// ---------- 📸 a picture of its own ----------
/** Something to draw a reflection into. blur: with its smaller and smaller copies (for stone that's not quite a mirror);
 *  samples: how smooth its edges are. */
export function pictureFrame({ blur = false, samples = 4 } = {}) {
  const rt = new THREE.WebGLRenderTarget(64, 64, { samples, type: THREE.UnsignedByteType, colorSpace: THREE.SRGBColorSpace });
  rt.isXRRenderTarget = true;
  rt.texture.internalFormat = 'RGBA8';
  if (blur) {
    rt.texture.generateMipmaps = true;
    rt.texture.minFilter = THREE.LinearMipmapLinearFilter;
  }
  return rt;
}
const size = new THREE.Vector2();
/** As big as `k` of the screen, never more than most. */
export function fitFrame(r, rt, k, mostW, mostH) {
  r.getDrawingBufferSize(size);
  const w = Math.max(64, Math.min(mostW, Math.round(size.x * k)));
  const h = Math.max(64, Math.min(mostH, Math.round(size.y * k)));
  if (rt.width !== w || rt.height !== h) rt.setSize(w, h);
}
const clearWas = new THREE.Color();
/** Draw scene, as cam sees it, into rt. planes: what cuts it off (a room's); exposure: the room's. */
export function photograph(r, rt, scene, cam, { planes = NO_PLANES, exposure = null, back = 0x0c0508 } = {}) {
  const was = { target: r.getRenderTarget(), planes: r.clippingPlanes, exp: r.toneMappingExposure, auto: r.shadowMap.autoUpdate, need: r.shadowMap.needsUpdate };
  const cut = r.getScissorTest();
  const alpha = r.getClearAlpha();
  r.getClearColor(clearWas);
  try {
    r.setScissorTest(false);
    r.setRenderTarget(rt);
    r.clippingPlanes = planes;
    r.toneMappingExposure = exposure ?? was.exp;
    r.shadowMap.autoUpdate = r.shadowMap.needsUpdate = false;
    r.setClearColor(back, 1);
    r.clear();
    r.render(scene, cam);
  } finally {
    r.setRenderTarget(was.target);
    r.setScissorTest(cut);
    r.setClearColor(clearWas, alpha);
    r.clippingPlanes = was.planes;
    r.toneMappingExposure = was.exp;
    r.shadowMap.autoUpdate = was.auto;
    r.shadowMap.needsUpdate = was.need;
  }
}

/** For a shader that shows one of these pictures. shown(c): what's in it, as this shader has to hand it over
 *  (the picture's got the screen's colours already. If the casino's ever drawn in raw light, it's turned back). */
export const SHOWN = /* glsl */ `
vec3 shown(vec3 c) {
#ifdef TONE_MAPPING
  return c;
#else
  c = pow(c, vec3(2.2));
  return c * 0.72 / max(1.06 - c, 0.06);
#endif
}`;

// ---------- 🎭 who's in it ----------
/** These are in the reflection from now on (things in the hall's scene; not see-through shaders of their own). */
export const reflects = (list) => [].concat(list).forEach((o) => o?.layers.enable(MIRROR));
const herds = []; // fn(planes, left, ready) → draws: crowd3d.js, the people and the chandeliers near the fountain
export const inReflection = (fn) => herds.push(fn);

// ---------- 🌊 flat things you see yourself in ----------
const surfaces = [];
let on = true; // casino.water.reflection(false)
let level = 2;
onQuality((n) => (level = n));

/**
 * @param y       how high it lies
 * @param seen(frustum, eye) how much it's worth just now: 0 (not in view, or too far) … 1
 * @param outline [[x, z], …] round the whole of it, in order: nothing outside that is drawn
 * @param k       how big its picture is, of the screen's
 * @param calm    how often it wants a new one while you're stood still, next to the others (1: as often as any)
 * @param trod    people walk on it: it goes first while they do (one of these is enough for any casino)
 * @returns what its shader needs: { map, matrix, k: { value } } (k: how much of the picture to show, 0 … 1: with
 *          none of it, the shader does its own cheap best), drawn: how many pictures so far
 */
export function lying({ name, y, seen, outline, blur = false, k = 0.5, calm = 1, trod = false }) {
  const rt = pictureFrame({ blur, samples: 2 });
  const s = {
    name, y, seen, outline, rt, size: k, calm, trod, eye: new THREE.Vector3(), way: new THREE.Vector3(), worth: 0, owed: 0, age: 1e9, drawn: 0, draws: 0,
    map: { value: rt.texture }, matrix: { value: new THREE.Matrix4() }, k: { value: 0 },
  };
  // (its middle, and how far out it goes)
  const [xs, zs] = [0, 1].map((i) => outline.map((p) => p[i]));
  s.mid = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...zs) + Math.max(...zs)) / 2];
  s.r = Math.max(...outline.map(([x, z]) => Math.hypot(x - s.mid[0], z - s.mid[1])));
  surfaces.push(s);
  return s;
}

const eye = new THREE.Vector3();
const way = new THREE.Vector3(); // (…and which way you're looking)
const frustum = new THREE.Frustum();
const pv = new THREE.Matrix4();
const cam = new THREE.PerspectiveCamera();
cam.matrixAutoUpdate = cam.matrixWorldAutoUpdate = false;
cam.layers.set(MIRROR);
const plane = new THREE.Plane();
const clip = new THREE.Vector4();
const q = new THREE.Vector4();
const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3();
const HALF = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
const sides = Array.from({ length: 4 }, () => new THREE.Vector4());

/** The camera, under the floor: s's plane, seen by your reflection. */
function stand(s, camera) {
  // (your eyes, mirrored. Turned over like that your right hand's a left one: it's flipped back, and the
  // picture comes out the other way round. The matrix that finds a spot in it knows that)
  camera.matrixWorld.extractBasis(X, Y, Z);
  X.y *= -1, Y.y *= -1, Z.y *= -1;
  cam.matrix.makeBasis(X.negate(), Y, Z).setPosition(eye.x, 2 * s.y - eye.y, eye.z);
  cam.matrixWorld.copy(cam.matrix);
  cam.matrixWorldInverse.copy(cam.matrix).invert();
  cam.near = camera.near;
  cam.far = camera.far;
  const P = cam.projectionMatrix.copy(camera.projectionMatrix);
  const e = P.elements;
  e[8] *= -1;
  s.matrix.value.copy(HALF).multiply(pv.multiplyMatrices(P, cam.matrixWorldInverse));
  // (the sides of what it sees, for the people: left, right, bottom, top)
  const m = pv.elements;
  for (let i = 0; i < 4; i++) {
    const k = i % 2 ? -1 : 1;
    const c = i >> 1;
    const p = sides[i].set(m[3] + k * m[c], m[7] + k * m[4 + c], m[11] + k * m[8 + c], m[15] + k * m[12 + c]);
    p.multiplyScalar(1 / (Math.hypot(p.x, p.y, p.z) || 1));
  }
  // …and the front of the picture laid along the surface: nothing under it gets in (Eric Lengyel's trick)
  plane.normal.set(0, 1, 0);
  plane.constant = -s.y;
  plane.applyMatrix4(cam.matrixWorldInverse);
  clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
  q.set((Math.sign(clip.x) + e[8]) / e[0], (Math.sign(clip.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
  clip.multiplyScalar(2 / clip.dot(q));
  e[2] = clip.x;
  e[6] = clip.y;
  e[10] = clip.z + 1;
  e[14] = clip.w;
  cam.projectionMatrixInverse.copy(P).invert();
}
/** Just the bit of the picture the surface is in is drawn at all. */
const CLOSE = 0.05;
const last = new THREE.Vector4();
function crop(s) {
  let [x0, y0, x1, y1] = [1, 1, 0, 0];
  const add = (x, y, w) => {
    x0 = Math.min(x0, x / w);
    x1 = Math.max(x1, x / w);
    y0 = Math.min(y0, y / w);
    y1 = Math.max(y1, y / w);
  };
  const n = s.outline.length;
  for (let i = -1; i < n; i++) {
    const [x, z] = s.outline[(i + n) % n];
    q.set(x, s.y, z, 1).applyMatrix4(s.matrix.value);
    if (i >= 0) {
      if (q.w >= CLOSE) add(q.x, q.y, q.w);
      if (q.w >= CLOSE !== last.w >= CLOSE) {
        // (you're stood on it: some of it's behind you. Up to there, then, and no further)
        const t = (CLOSE - last.w) / (q.w - last.w);
        add(last.x + (q.x - last.x) * t, last.y + (q.y - last.y) * t, CLOSE);
      }
    }
    last.copy(q);
  }
  // (a bit over: waves bend what you see, the blur reaches round, and you may be turning)
  const [w, h] = [s.rt.width, s.rt.height];
  const a = Math.max(0, Math.floor((x0 - 0.05) * w));
  const b = Math.max(0, Math.floor((y0 - 0.05) * h));
  const c = Math.min(w, Math.ceil((x1 + 0.05) * w));
  const d = Math.min(h, Math.ceil((y1 + 0.05) * h));
  s.rt.scissor.set(a, b, Math.max(1, c - a), Math.max(1, d - b));
  s.rt.scissorTest = true;
  return c > a && d > b;
}

// every lamp in the hall has to be in there with the rest: one short, and it's another shader for everything
const lamplight = (scene) => scene.traverse((o) => o.isLight && o.layers.enable(MIRROR));

/** Has this been drawn in the casino already? The mirror's never the first to ask for a shader: that'd be a freeze. */
const ready = (mat) => [].concat(mat).every((m) => world().renderer.properties.get(m).programs?.size && !notYet(world().renderer, m));
const drawn = []; // whoever's been let in for this picture
function letIn(root, left) {
  const parts = [];
  root.traverseVisible((o) => {
    if (o.isMesh && !o.material?.isShaderMaterial && o.layers.mask && ready(o.material)) parts.push(o);
  });
  if (parts.length > left) return 0; // (all of them or none: nobody goes for a walk without their legs)
  for (const o of parts) o.layers.enable(MIRROR), drawn.push(o);
  return parts.length;
}

let me = null; // you3d.js: .seen(fn) puts your head on you for a moment
let company = () => []; // who's about, near a spot: [Object3D]
const stood = new WeakMap(); // …and where each of them was in the last picture of what they walk on (theirs to keep: the list's a new one every so often)
const BESIDE = 6; // this near the edge of it, your feet are as good as on it
/** Has somebody walked on, there or right beside it, since s's picture was taken? */
function trodden(s) {
  for (const o of company()) {
    if (!o.visible || Math.hypot(o.position.x - s.mid[0], o.position.z - s.mid[1]) > s.r + BESIDE) continue;
    const at = stood.get(o);
    if (!at || at.distanceToSquared(o.position) > 4e-6) return true;
  }
  return false;
}
function remember() {
  for (const o of company()) {
    const at = stood.get(o);
    if (at) at.copy(o.position);
    else stood.set(o, o.position.clone());
  }
}
function draw(s, dt) {
  const W = world();
  const r = W.renderer;
  const scene = W.scene;
  s.eye.copy(eye);
  s.way.copy(way);
  stand(s, W.camera);
  fitFrame(r, s.rt, s.size, 1280, 720);
  if (!crop(s) && primed) return;
  lamplight(scene);
  const before = r.info.render.calls;
  const reset = r.info.autoReset;
  let left = MOST - fixed;
  const go = () => {
    // (the ones who are stood there first: that's most of them, and cheap. Then whoever's walking by)
    for (const fn of herds) left -= fn(sides, left, ready);
    for (const o of company()) left -= letIn(o, left);
    try {
      r.info.autoReset = false; // (the casino's draw counts stand: these add to them)
      photograph(r, s.rt, scene, cam);
      s.draws = r.info.render.calls - before;
    } finally {
      r.info.autoReset = reset;
      for (const o of drawn) o.layers.disable(MIRROR);
      drawn.length = 0;
      for (const fn of herds) fn(null);
    }
  };
  const you = me?.avatar;
  if (you?.root.visible && Math.hypot(you.root.position.x - s.mid[0], you.root.position.z - s.mid[1]) < s.r + 40)
    me.seen((a) => {
      left -= letIn(a.root, left);
      go();
    }, dt);
  else go();
  if (s.trod) remember();
  s.drawn++;
  s.age = 0;
}
let fixed = 0; // how many draws the building itself is

let primed = false;
let frame = 0;
let shot = -9; // the frame the last picture was taken on
/** You've walked or turned since its picture was taken: enough that you'd see it lag. */
const moved = (s) => s.eye.distanceToSquared(eye) > 0.02 || s.way.dot(way) < 0.9992;
function look(camera) {
  eye.setFromMatrixPosition(camera.matrixWorld);
  way.setFromMatrixColumn(camera.matrixWorld, 2);
}
const busy = () => !!here() || document.body.classList.contains('dreaming');
function tick(dt) {
  const W = world();
  frame++;
  const { camera } = W;
  look(camera);
  frustum.setFromProjectionMatrix(pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  const off = !on || level < 2 || !primed || behindCurtain() || busy();
  let hurry = false;
  let first = null; // the one somebody's walking on
  for (const s of surfaces) {
    s.worth = off || eye.y < s.y + 0.6 ? 0 : s.seen(frustum, eye);
    s.age++;
    hurry ||= s.worth > 0 && moved(s);
    if (s.trod && s.worth && trodden(s)) first = s;
  }
  // (stood still, every other frame's plenty, however close you are; a good way off it is on the move too.
  // Not with somebody walking on it, though: their feet would leave their reflection behind)
  let next = null;
  for (const s of surfaces) {
    s.owed = s.worth ? s.owed + (hurry ? 1 : s.calm) * (0.15 + s.worth) : 0;
    const wait = first && s !== first && !hurry && s.age < 4; // (you're stood still: the rest can spare it the frames)
    if (s.worth && !wait && (s.worth > 0.45 || s.age > 1) && (!next || s.owed > next.owed)) next = s;
  }
  if (first?.age > 1) next = first; // (it sat out the last one: nobody else gets two in a row)
  if (next && (hurry || first || frame - shot > 1)) {
    next.owed = 0;
    shot = frame;
    draw(next, dt);
  }
  // it comes up as you come near, and goes again: nothing ever pops
  for (const s of surfaces) {
    const to = s.worth && s.age < 20 ? Math.min(1, s.worth * 4) : 0;
    const k = s.k.value + THREE.MathUtils.clamp(to - s.k.value, -dt * 2.5, dt * 2.5);
    s.k.value = k < 0.004 ? 0 : k;
  }
  if (!primed && frame % 60 === 0 && !behindCurtain() && !walkingIn(4000) && !busy() && !stillAtIt(W.renderer)) prime();
}
/** Everything in the mirror once, out of sight: its pictures made, its things sent over. Behind the curtain if
 *  there's time for it, or in a quiet moment once you're in (till then nothing's reflected). */
export function prime() {
  if (primed || !world() || !surfaces.length) return;
  const still = [];
  world().scene.traverse((o) => o.isMesh && o.layers.isEnabled(MIRROR) && !o.name.endsWith('(reflected)') && still.push(o));
  if (!still.every((o) => ready(o.material))) return; // (not everything's been drawn yet: later, then)
  fixed = still.length;
  look(world().camera);
  for (const s of surfaces) draw(s, 0);
  primed = true;
}

/** @param you you3d.js's  @param people() → [Object3D]: whoever's walking about near by, nearest first */
export function startReflections({ you, people }) {
  me = you;
  company = people;
  frameHooks.push(tick);
}
export const reflections = {
  on(v = !on) {
    on = !!v;
    return on;
  },
  /** What each of them cost last time, and how much of it's showing. */
  state: () => ({ on, level, primed, building: fixed, surfaces: surfaces.map((s) => ({ name: s.name, showing: +s.k.value.toFixed(2), pictures: s.drawn, draws: s.draws, size: `${s.rt.width}x${s.rt.height}` })) }),
};
