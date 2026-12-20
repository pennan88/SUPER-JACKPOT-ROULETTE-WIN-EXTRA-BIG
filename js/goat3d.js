// 🐐 The goat, in 3D: one chunky low-poly goat (horns, beard, judgemental sideways eyes) that wears
// tiny hats, plus the two places it lives: its pen on your phone, and the GOAT DERBY, a dirt track
// in the parking lot out back, a room of the casino you walk out to through its own archway.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Stage3D, texFrom } from './kitchen3d.js';
import { getRenderer } from './world.js';
import { screens, compileQuietly, prime } from './screen3d.js';
import { buildDave } from './dave.js';
import { distTo, EYE_H } from './world.js';
import { TRACK, LANES } from './goat-math.js';

const lerp = THREE.MathUtils.lerp;
const calm = () => document.body.classList.contains('reduce-motion');
const std = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.75, flatShading: true, ...extra });
function mesh(geo, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  return m;
}
const box = (w, h, d, mat, x, y, z) => mesh(new THREE.BoxGeometry(w, h, d), mat, x, y, z);
function paint(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  return c;
}

// ---------- painted parts, welded into one mesh (one draw call, not thirty) ----------
const C = new THREE.Color();
/** Paint every vertex of geo one colour (for a vertexColors material). */
function tint(geo, color) {
  C.set(color);
  const n = geo.attributes.position.count;
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) (a[i * 3] = C.r), (a[i * 3 + 1] = C.g), (a[i * 3 + 2] = C.b);
  geo.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return geo;
}
/** A painted box, turned (x, then z) and put in place. */
function pbox(w, h, d, color, x, y, z, rx = 0, rz = 0) {
  const g = new THREE.BoxGeometry(w, h, d);
  if (rx) g.rotateX(rx);
  if (rz) g.rotateZ(rz);
  return tint(g.translate(x, y, z), color);
}
/** The parts as one mesh. */
function weld(parts, mat) {
  const m = new THREE.Mesh(mergeGeometries(parts), mat);
  parts.forEach((p) => p.dispose());
  m.castShadow = m.receiveShadow = true;
  return m;
}
/** The material welded parts are painted with: their own colours, flat-shaded like the rest. */
export const paintMat = () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, flatShading: true });

// ---------- 🎩 what a goat can wear (wallet money, or earned) ----------
export const WEAR = {
  party: { emoji: '🥳', name: 'Party hat', price: 20 },
  shades: { emoji: '🕶️', name: 'Sunglasses', price: 40 },
  bell: { emoji: '🔔', name: 'A bell', price: 60 },
  tophat: { emoji: '🎩', name: 'Tiny top hat', price: 120 },
  cape: { emoji: '🦸', name: 'A cape', price: 200 },
  crown: { emoji: '👑', name: 'The Derby Crown', price: 0, earn: 3 }, // win 3 derbies
};

// (every hat is plain flat-shaded material, one-sided, like the rest of the goat: a new hat at the
// derby never needs a shader the room hasn't already got)
function buildWear(id, g) {
  const gold = std(0xe8c35a, { metalness: 1, roughness: 0.3 });
  const black = std(0x161616, { roughness: 0.4 });
  const top = g.hatSpot;
  if (id === 'party') {
    const c = mesh(new THREE.ConeGeometry(0.09, 0.22, 10), std(0xff5fa2), 0, 0.11, 0);
    c.add(mesh(new THREE.SphereGeometry(0.035, 8, 6), std(0xffd23f), 0, 0.12, 0));
    c.rotation.z = -0.15;
    top.add(c);
  } else if (id === 'tophat') {
    top.add(mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.02, 16), black, 0, 0.01, 0));
    top.add(mesh(new THREE.CylinderGeometry(0.08, 0.085, 0.17, 16), black, 0, 0.1, 0));
    top.add(mesh(new THREE.CylinderGeometry(0.086, 0.086, 0.035, 16), std(0xc0182a), 0, 0.04, 0));
  } else if (id === 'crown') {
    top.add(mesh(new THREE.CylinderGeometry(0.1, 0.09, 0.08, 8), gold, 0, 0.04, 0));
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      top.add(mesh(new THREE.ConeGeometry(0.025, 0.07, 4), gold, Math.cos(a) * 0.09, 0.11, Math.sin(a) * 0.09));
    }
  } else if (id === 'shades') {
    const lens = std(0x0a0a0a, { metalness: 0.6, roughness: 0.1 });
    for (const z of [-0.075, 0.075]) g.head.add(box(0.03, 0.06, 0.08, lens, 0.19, 0.06, z));
    g.head.add(box(0.02, 0.015, 0.24, lens, 0.19, 0.085, 0));
  } else if (id === 'bell') {
    const collar = mesh(new THREE.TorusGeometry(0.1, 0.018, 6, 16), std(0xc0182a), -0.06, -0.1, 0);
    collar.rotation.y = Math.PI / 2;
    g.head.add(collar);
    const b = mesh(new THREE.SphereGeometry(0.055, 10, 8), gold, 0.02, -0.2, 0);
    g.head.add(b);
    g.bell = b;
  } else if (id === 'cape') {
    const cape = new THREE.Group();
    cape.position.set(0.25, 0.85, 0);
    cape.add(box(0.62, 0.012, 0.5, std(0xc0182a), -0.31, 0, 0)); // (a thin slab: a cape has two sides)
    g.root.add(cape);
    g.cape = cape;
  }
}

/**
 * A goat, facing +x, standing on y = 0. Its body, head, each leg and its tail are one mesh apiece.
 * mat: the painted material to share (the derby's six goats share one); a new one if not.
 * @returns { root, body, head, legs, tail, hatSpot, saddle? }
 */
export function buildGoat({ coat = '#f2ede0', wear = null, saddle = null, number = 0, mat = null } = {}) {
  const paint3 = mat || paintMat();
  const fur = coat;
  const dark = 0x3a2a1a;
  const horn = 0xb8a98a;
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  body.add(weld([pbox(0.72, 0.36, 0.36, fur, 0, 0.64, 0), pbox(0.5, 0.06, 0.38, fur, 0, 0.84, 0)], paint3)); // a bit of a back
  const head = new THREE.Group();
  head.position.set(0.4, 0.88, 0);
  body.add(head);
  const face = [
    pbox(0.3, 0.22, 0.22, fur, 0.07, 0, 0),
    pbox(0.13, 0.13, 0.17, fur, 0.22, -0.05, 0), // the snout
    pbox(0.05, 0.03, 0.06, 0x2a1a14, 0.29, -0.06, 0), // nose
    pbox(0.07, 0.14, 0.05, dark, 0.22, -0.18, 0), // the beard
  ];
  for (const z of [-1, 1]) {
    face.push(tint(new THREE.ConeGeometry(0.035, 0.22, 6).rotateZ(0.55).translate(-0.04, 0.17, z * 0.06), horn));
    face.push(pbox(0.05, 0.03, 0.16, fur, -0.02, 0.06, z * 0.17, z * 0.5));
    face.push(pbox(0.03, 0.045, 0.02, 0xfff0b8, 0.13, 0.05, z * 0.112)); // eyes, sideways, judging you
    face.push(pbox(0.032, 0.012, 0.021, 0x111111, 0.13, 0.05, z * 0.113)); // the letterbox pupil
  }
  head.add(weld(face, paint3));
  const legs = [[0.26, -0.12], [0.26, 0.12], [-0.26, -0.12], [-0.26, 0.12]].map(([x, z]) => {
    const leg = new THREE.Group();
    leg.position.set(x, 0.5, z);
    leg.add(weld([pbox(0.08, 0.44, 0.08, fur, 0, -0.22, 0), pbox(0.09, 0.06, 0.09, dark, 0, -0.47, 0)], paint3)); // hooves
    body.add(leg);
    return leg;
  });
  const tail = mesh(tint(new THREE.BoxGeometry(0.1, 0.05, 0.05), fur), paint3, -0.4, 0.84, 0);
  tail.rotation.z = 0.6;
  body.add(tail);
  const hatSpot = new THREE.Group();
  hatSpot.position.set(0.02, 0.11, 0);
  head.add(hatSpot);
  const g = { root, body, head, legs, tail, hatSpot, bell: null, cape: null };
  if (saddle) {
    // the racing cloth, with a number on each side
    const tex = paint(128, 64, (x) => {
      x.fillStyle = saddle;
      x.fillRect(0, 0, 128, 64);
      x.fillStyle = '#111';
      x.font = '900 44px Arial, sans-serif';
      x.textAlign = 'center';
      x.textBaseline = 'middle';
      x.fillText(String(number), 64, 34);
    });
    const t = new THREE.CanvasTexture(tex);
    t.colorSpace = THREE.SRGBColorSpace;
    g.saddle = box(0.36, 0.2, 0.4, new THREE.MeshStandardMaterial({ map: t, roughness: 0.8 }), 0, 0.72, 0);
    g.cloth = saddle; // (its colour, for when it's just a speck across the casino)
    body.add(g.saddle);
  }
  if (wear) buildWear(wear, g);
  return g;
}

/**
 * Animate a goat. pose: 'idle' | 'run' | 'eat' | 'sleep' | 'hop' | 'proud'. speed: how fast it's running (0…1).
 */
export function animateGoat(g, t, pose = 'idle', speed = 1, seed = 0) {
  const q = calm() ? 0.35 : 1;
  const ph = t * (10 + 4 * speed) + seed;
  const legs = g.legs;
  g.body.rotation.set(0, 0, 0);
  g.body.position.set(0, 0, 0);
  g.head.rotation.set(0, 0, 0);
  if (pose === 'run') {
    legs.forEach((l, i) => (l.rotation.z = Math.sin(ph + (i < 2 ? 0 : Math.PI) + (i % 2) * 0.6) * 0.7 * speed));
    g.body.position.y = Math.abs(Math.sin(ph)) * 0.09 * q * speed;
    g.body.rotation.z = Math.sin(ph) * 0.06 * q;
    g.head.rotation.z = -0.15 + Math.sin(ph) * 0.1 * q;
    g.tail.rotation.z = 0.9 + Math.sin(ph * 2) * 0.3;
  } else if (pose === 'eat') {
    legs.forEach((l) => (l.rotation.z = 0));
    g.head.rotation.z = -0.75;
    g.head.position.y = 0.8;
    g.head.rotation.x = Math.sin(t * 9 + seed) * 0.08; // chew chew chew
  } else if (pose === 'sleep') {
    legs.forEach((l, i) => (l.rotation.z = i < 2 ? -1.4 : 1.4)); // folded up underneath
    g.body.position.y = -0.4;
    g.head.rotation.z = -0.35 + Math.sin(t * 1.5) * 0.03;
  } else if (pose === 'hop') {
    const k = Math.abs(Math.sin(t * 6 + seed));
    g.body.position.y = k * 0.35 * q;
    legs.forEach((l, i) => (l.rotation.z = (i < 2 ? -1 : 1) * k * 0.5));
    g.head.rotation.z = 0.25;
  } else {
    legs.forEach((l) => (l.rotation.z = 0));
    // idle: looks about, chews, and now and then stares straight down the camera
    g.head.rotation.y = Math.sin(t * 0.7 + seed) * 0.5 * (pose === 'proud' ? 0.3 : 1);
    g.head.rotation.z = (pose === 'proud' ? 0.3 : 0) + Math.sin(t * 7 + seed) * 0.015;
    g.body.position.y = Math.sin(t * 2 + seed) * 0.008;
  }
  if (pose !== 'eat') g.head.position.y = 0.88;
  g.tail.rotation.z = pose === 'run' ? g.tail.rotation.z : 0.6 + Math.sin(t * 8 + seed) * 0.25;
  if (g.cape) g.cape.rotation.z = pose === 'run' ? 0.5 + Math.sin(ph) * 0.15 * q : 1.3;
  if (g.bell) g.bell.rotation.x = Math.sin(t * (pose === 'run' ? 18 : 3)) * (pose === 'run' ? 0.5 : 0.1);
}

// ---------- 📱 the pen, on your phone ----------
export class GoatPen extends Stage3D {
  constructor(container, goat) {
    super(container, 34);
    const s = this.scene;
    this.renderer.shadowMap.enabled = true;
    s.background = new THREE.Color(0x8fd0ff);
    s.fog = new THREE.Fog(0x8fd0ff, 9, 22);
    s.add(new THREE.HemisphereLight(0xffffff, 0x5a7a2a, 1.1));
    const sun = new THREE.DirectionalLight(0xfff0c0, 2.2);
    sun.position.set(3, 6, 4);
    sun.castShadow = true;
    sun.shadow.mapSize.set(512, 512);
    s.add(sun);
    const grass = mesh(new THREE.CircleGeometry(8, 24), std(0x6cbf3c), 0, 0, 0);
    grass.rotation.x = -Math.PI / 2;
    s.add(grass);
    const straw = mesh(new THREE.CircleGeometry(1.1, 16), std(0xd4ad48), 0, 0.005, 0);
    straw.rotation.x = -Math.PI / 2;
    s.add(straw);
    // the fence, round the back
    const wood = std(0x9a6a3a);
    for (let i = 0; i < 9; i++) {
      const a = (i / 8 - 0.5) * 2.4;
      const x = Math.sin(a) * 2.6;
      const z = -Math.cos(a) * 2.6;
      s.add(box(0.1, 0.7, 0.1, wood, x, 0.35, z));
      if (i < 8) {
        const b = (((i + 0.5) / 8) - 0.5) * 2.4;
        const rail = box(0.06, 0.08, 2 * 2.6 * Math.sin(0.15), wood, Math.sin(b) * 2.6, 0.5, -Math.cos(b) * 2.6);
        rail.rotation.y = -b + Math.PI / 2;
        s.add(rail);
      }
    }
    s.add(box(0.8, 0.45, 0.5, std(0xd4ad48), -1.5, 0.22, -0.9)); // a hay bale
    // a bowl, and the casino chip it hasn't eaten yet
    s.add(mesh(new THREE.CylinderGeometry(0.22, 0.16, 0.12, 12), std(0x4a90d9), 1.3, 0.06, 0.4));
    this.zzz = [];
    this.set(goat);
    this.pose = 'idle';
    this.until = 0;
    this.camera.position.set(0, 1.25, 3.4);
    this.camera.lookAt(0, 0.6, 0);
  }

  /** Redress the goat (new hat, new coat). */
  set(goat) {
    if (this.goat) {
      this.scene.remove(this.goat.root);
      this.goat.root.traverse((o) => (o.geometry?.dispose(), o.material?.map?.dispose(), o.material?.dispose?.()));
    }
    this.goat = buildGoat({ coat: goat.coat, wear: goat.wear });
    this.goat.root.rotation.y = -0.5;
    this.scene.add(this.goat.root);
  }

  /** Something happened: 'eat' | 'hop' | 'run' for a moment, or 'sleep' until woken. */
  act(pose, secs = 1.6) {
    this.pose = pose;
    this.until = this.clock.elapsedTime + secs;
  }

  update(dt, t) {
    if (this.pose !== 'sleep' && this.pose !== 'idle' && t > this.until) this.pose = 'idle';
    animateGoat(this.goat, t, this.pose, 0.8);
    const r = this.goat.root;
    r.rotation.y = lerp(r.rotation.y, this.pose === 'run' ? -Math.PI / 2 + Math.sin(t * 2) * 0.2 : -0.5, 1 - Math.exp(-dt * 3));
    // Zzz, drifting up
    if (this.pose === 'sleep' && this.zzz.length < 3 && Math.random() < dt * 1.2) {
      const z = new THREE.Sprite(new THREE.SpriteMaterial({ map: zTex(), transparent: true, depthWrite: false }));
      z.position.set(0.3, 0.8, 0.1);
      z.scale.setScalar(0.22);
      this.scene.add(z);
      this.zzz.push(z);
    }
    this.zzz = this.zzz.filter((z) => {
      z.position.y += dt * 0.35;
      z.position.x += dt * 0.15;
      z.material.opacity -= dt * 0.4;
      if (z.material.opacity > 0 && this.pose === 'sleep') return true;
      this.scene.remove(z);
      z.material.dispose();
      return false;
    });
    this.camera.position.x = Math.sin(t * 0.25) * 0.4;
    this.camera.lookAt(0, 0.55, 0);
  }
}
/**
 * 📱 The pen, built once in the dark (`box`: on the phone's hidden copy of its screen) while the
 * browser's idle, a Zzz and all: its shaders compiled (the sun's shadow too) and everything drawn
 * once, then it's thrown away. The shaders stay, so the Goat app's first open has nothing left to
 * compile (the pen's built new each time it opens, and that's quick once they're ready).
 */
export function* warmGoatPen(box, goat) {
  if (!getRenderer() || !box?.closest?.('.ph-screen')) return; // (never a renderer of its own)
  const pen = new GoatPen(box, goat || {});
  screens.drop(pen); // (nobody's looking at it: the phone's screen needn't draw it)
  yield;
  const z = new THREE.Sprite(new THREE.SpriteMaterial({ map: zTex(), transparent: true, depthWrite: false }));
  z.position.set(0.3, 0.8, 0.1);
  z.scale.setScalar(0.22);
  pen.scene.add(z);
  yield compileQuietly(pen.scene, pen.camera).then(() => prime(pen.scene, pen.camera));
  pen.dispose();
}
let zCanvas = null;
function zTex() {
  zCanvas ||= paint(64, 64, (x) => {
    x.fillStyle = '#fff';
    x.strokeStyle = '#2a4a8a';
    x.lineWidth = 6;
    x.font = '900 52px Arial, sans-serif';
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.strokeText('Z', 32, 34);
    x.fillText('Z', 32, 34);
  });
  const t = new THREE.CanvasTexture(zCanvas);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ---------- 🏁 THE GOAT DERBY: the parking lot out back, a room of the casino ----------
// Room units are metres. You come in through the archway at (22, 0), in the lot's corner (the
// casino's back wall is z = 0, behind you), and the lot runs off to your left: a dirt track along
// x, the finish by the door and the start gate at the far end; on your side of it a rail with the
// bookie's counter in the middle (you bet there, and watch from there) and a little grandstand past
// it; across the track the standing-room crowd, the dumpsters, and the big screen the commentator's on.
// At the counter everything you need is down on it (the odds, propped up; your chips, by your hands)
// and the big screen's straight ahead over the track: nothing stands between you and the goats.
const U = 0.2; // metres of lot per metre of race (the race says 100 m; the lot has room for 20)
const LANE_W = 0.95;
const START = 2; // the start gate
const FINISH = START + TRACK * U;
const LANES_Z = -9.4; // the middle of the lanes
const NEAR_RAIL = -5.6;
const FAR_RAIL = -13.2;
const laneZ = (i, n) => LANES_Z + ((n - 1) / 2 - i) * LANE_W; // lane 1 is the one nearest you
/** Where things are (main.js builds the wing round `box`; derby.js pins its consoles at these). */
export const DERBY = {
  box: [-1, -15, 23, 0],
  doorAt: 22, // the archway's at this end of the lot, by Dragon Rush, and the lot runs off north behind the casino
  eye: 1.65,
  spot: [12, 0, -4.1], // the floor at your feet, at the bookie's counter
  board: [12, 1.135, -5.23], // the odds, a chalkboard propped up on the far side of the counter
  bar: [12, 1.07, -4.84], // chips and buttons, on the counter by your hands
  screen: [12.5, 1.95, -14.5], // the big screen across the track, straight ahead of the counter
  // the way in from the archway (main.js walkTo): along the back wall, then straight up to the
  // counter, so you get there facing the track and the big screen, not the grandstand's end
  walkIn: [[22, -1.2], [12, -1.2], [12, -2.6]],
  colliders: [
    { rect: [-1, -5.75, 23, -5.45] }, // the rail (you can't get on the track: the goats would eat you)
    { rect: [11.15, -5.5, 12.85, -4.66] }, // the counter
    { rect: [2.5, -5.45, 9.5, -4.95] }, // the folks stood at the rail
    { rect: [14.5, -5.45, 21.5, -3.4] }, // the grandstand
    { rect: [-1, -0.05, 21.05, 0.25] }, // past the casino the lot's back wall is all there is (the archway's 21.1 to 22.9)
  ],
};
// where your eyes rest at the counter: down at the odds and your chips, the big screen still in view
const BET_LOOK = new THREE.Vector3(DERBY.spot[0], 1.38, -5.1);
const CROWD_TMP = [new THREE.Matrix4(), new THREE.Quaternion(), new THREE.Vector3(), new THREE.Vector3(1, 1, 1)];
const BLANK = new THREE.Scene();
// past this far from the lot (out in the casino, hall units) it's drawn plainer: see isFar()
const NEAR_LOT = EYE_H * 2;
/** Run a generator to its end (a build that's allowed to take its time, done all at once). */
const finish = (it) => {
  let r;
  while (!(r = it.next()).done);
  return r.value;
};

export class DerbyTrack extends Stage3D {
  /** Just the bare room: the lot itself comes a piece at a time from build() (derby.js runs it between
   *  frames), and till it's all there the room's paused: not drawn, not ticked, not compiled. */
  constructor(container) {
    super(container, 60); // your own eyes, not a lens
    this.paused = true;
    // how tall you are: the casino's height in its units (your body stands on this floor), or a person's
    this.eye = this.wing?.eye ?? DERBY.eye;
    this.goats = [];
    this.tags = [];
    this.crowd = [];
    this.fresh = []; // textures painted but not on the graphics card yet (sent up a few at a time)
    this.focus = new THREE.Vector3(START, 0.5, LANES_Z);
    this.look = BET_LOOK.clone();
    this.want = new THREE.Vector3();
    this.watch = false; // true: your eyes are on the race, not the counter
    this.cheer = 0;
    this.placeCamera(0);
  }

  /** The whole lot, a piece at a time: every yield is a breather (a few ms of work each, never a
   *  freeze). field(): the goats to line up, asked for when it gets to them. Then build every bit of it
   *  at once with finish(), or slowly. */
  *build(field) {
    const s = this.scene;
    this.renderer.shadowMap.enabled = true;
    s.background = new THREE.Color(0x120a24);
    s.fog = new THREE.Fog(0x120a24, 18, 40);
    s.add(new THREE.HemisphereLight(0xb0c0ff, 0x302010, 0.9));
    const moon = new THREE.DirectionalLight(0xffe6c0, 1.7);
    moon.position.set(4, 14, 3);
    moon.target.position.set(12, 0, -9);
    moon.castShadow = true;
    moon.shadow.mapSize.set(1024, 1024);
    Object.assign(moon.shadow.camera, { left: -15, right: 15, top: 11, bottom: -11, near: 1, far: 45 });
    s.add(moon, moon.target);
    for (const x of [6, 18]) {
      const l = new THREE.PointLight(0xffd08a, 9, 12, 1.6);
      l.position.set(x, 3.5, LANES_Z);
      s.add(l);
    }
    this.flash = new THREE.PointLight(0xffffff, 0, 30);
    this.flash.position.set(FINISH - 1, 3, -6);
    s.add(this.flash);
    this.paint = paintMat(); // one material for every goat and everything plain (one shader)
    yield;
    yield* this.buildLot();
    this.buildCrowd();
    yield;
    // 🍺 Dave, by the dumpsters with a beer, waiting for his moment
    this.dave = buildDave();
    this.dave.root.scale.setScalar(0.5);
    s.add(this.dave.root);
    this.daveRun = null;
    this.daveRest();
    yield;
    // a name tag over every lane's goat (kept, and repainted for each race)
    for (let i = 0; i < LANES; i++) {
      const c = paint(256, 64, () => {});
      const tex = texFrom(c, this.renderer);
      const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
      tag.scale.set(0.9, 0.225, 1);
      tag.renderOrder = 10;
      tag.visible = false;
      s.add(tag);
      this.tags.push({ c, tex, tag });
    }
    yield;
    yield* this.lineUp(field());
    yield* this.upload();
    yield* this.compile();
    this.placeCamera(0);
  }

  /** Up to the graphics card, a texture at a time (not all of them on the first frame it's drawn). */
  *upload() {
    while (this.fresh.length) {
      const t = this.fresh.pop();
      try {
        this.renderer.initTexture(t);
      } catch {}
      yield;
    }
  }

  /** Every shader the lot needs, compiled while the browser's idle and one at a time: a yielded
   *  promise is a shader on its way, and the next waits till it's done (derby.js bitByBit). So the
   *  first look through the archway costs nothing, and nothing's left for the finish line either. */
  *compile() {
    const w = this.wing;
    const r = this.renderer;
    if (!w || !r.compileAsync) return;
    const things = [];
    this.scene.traverse((o) => o.material && things.push(o));
    for (const o of things) {
      const progs = r.info.programs;
      const n = progs?.length ?? 0;
      let ready = null;
      const was = r.clippingPlanes;
      try {
        // (an empty render sets the renderer up as the lot is drawn: its clipping planes are part of
        // a shader, world.js warm())
        r.clippingPlanes = w.planes;
        r.render(BLANK, w.rc);
        ready = r.compileAsync(o, w.rc, this.scene);
      } catch {
        ready = null;
      } finally {
        r.clippingPlanes = was;
      }
      // (most things share a shader that's already there: on to the next straight away)
      if (ready && (progs?.length ?? 0) > n) yield ready;
    }
    // all warm: world.js needn't compile the lot again the first time it's in view
    w.warmFor = this;
    w.warmReady = true;
  }

  /** A painted texture for the lot (kept on a list to be sent up to the graphics card in good time). */
  tex(canvas) {
    const t = texFrom(canvas, this.renderer);
    this.fresh.push(t);
    return t;
  }

  *buildLot() {
    const s = this.scene;
    const [x0, z0, x1, z1] = DERBY.box;
    const W = x1 - x0;
    const D = z1 - z0;
    // the parking lot: asphalt, faded bay lines, and a dirt track somebody dug with a shovel
    const asphalt = this.tex(paint(256, 256, (g) => {
      g.fillStyle = '#2c2c30';
      g.fillRect(0, 0, 256, 256);
      for (const [rgb, n] of [['255,255,255', 800], ['0,0,0', 800]]) {
        for (let i = 0; i < n; i++) {
          g.fillStyle = `rgba(${rgb}, ${((i % 12) / 100).toFixed(2)})`;
          g.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
        }
      }
    }));
    asphalt.wrapS = asphalt.wrapT = THREE.RepeatWrapping;
    asphalt.repeat.set(W / 4, D / 4);
    const lot = mesh(new THREE.PlaneGeometry(W, D), new THREE.MeshStandardMaterial({ map: asphalt, roughness: 0.95 }), (x0 + x1) / 2, 0, (z0 + z1) / 2);
    lot.rotation.x = -Math.PI / 2;
    lot.castShadow = false;
    s.add(lot);
    yield;
    const dirt = this.tex(paint(256, 128, (g) => {
      g.fillStyle = '#8a6236';
      g.fillRect(0, 0, 256, 128);
      for (let i = 0; i < 1200; i++) {
        g.fillStyle = `hsla(${26 + (i % 15)}, 45%, ${26 + (i % 31)}%, 0.7)`;
        g.fillRect(Math.random() * 256, Math.random() * 128, 3, 1 + Math.random() * 2);
      }
    }));
    dirt.wrapS = dirt.wrapT = THREE.RepeatWrapping;
    dirt.repeat.set(8, 2);
    const trackW = LANE_W * LANES + 0.5;
    const track = mesh(new THREE.PlaneGeometry(W - 1, trackW), new THREE.MeshStandardMaterial({ map: dirt, roughness: 1 }), (x0 + x1) / 2 + 0.5, 0.01, LANES_Z);
    track.rotation.x = -Math.PI / 2;
    track.castShadow = false;
    s.add(track);
    yield;
    // the checkered finish line
    const check = this.tex(paint(64, 256, (g) => {
      for (let y = 0; y < 16; y++) for (let x = 0; x < 4; x++) (g.fillStyle = (x + y) % 2 ? '#111' : '#fff'), g.fillRect(x * 16, y * 16, 16, 16);
    }));
    const fin = mesh(new THREE.PlaneGeometry(0.5, LANE_W * LANES), new THREE.MeshStandardMaterial({ map: check, roughness: 0.8 }), FINISH, 0.025, LANES_Z);
    fin.rotation.x = -Math.PI / 2;
    fin.castShadow = false;
    s.add(fin);
    // FINISH, on a board at the line facing the grandstand (chequered flags painted in: no emoji font
    // to wake up, that's slow the first time)
    const flag = (g, x0) => {
      for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) (g.fillStyle = (x + y) % 2 ? '#111' : '#fff'), g.fillRect(x0 + x * 14, 36 + y * 14, 14, 14);
    };
    const banner = this.tex(paint(512, 128, (g) => {
      g.fillStyle = '#c0182a';
      g.fillRect(0, 0, 512, 128);
      flag(g, 22);
      flag(g, 434);
      g.fillStyle = '#ffd23f';
      g.font = '900 72px Georgia, serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('FINISH', 256, 68);
    }));
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 0.55), new THREE.MeshBasicMaterial({ map: banner }));
    sign.position.set(FINISH, 2.05, LANES_Z - LANE_W * 3 - 0.25);
    s.add(sign);
    yield;
    // the back of the casino's neon sign, over the door you came in by (it's backwards: we're behind it).
    // The glow is a few fat strokes, not a blur (a blur that size takes a while to paint)
    const neon = this.tex(paint(512, 80, (g) => {
      g.fillStyle = '#000';
      g.fillRect(0, 0, 512, 80);
      g.font = '900 55px Georgia, serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.lineJoin = 'round';
      g.scale(-1, 1);
      for (const [w, a] of [[16, 0.12], [9, 0.25], [4, 0.5]]) {
        g.strokeStyle = `rgba(255, 45, 154, ${a})`;
        g.lineWidth = w;
        g.strokeText('CLUB JACKPOT', -256, 42);
      }
      g.fillStyle = '#ff7ac2';
      g.fillText('CLUB JACKPOT', -256, 42);
    }));
    const back = new THREE.Mesh(new THREE.PlaneGeometry(7, 1.1), new THREE.MeshBasicMaterial({ map: neon, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    back.position.set(11, 4.1, -0.15);
    back.rotation.y = Math.PI;
    s.add(back);
    // the big screen's name, over the screen across the track (the screen itself is the commentator's:
    // derby.js pins it there), turned to face the counter like the screen
    const [sx, , sz] = DERBY.screen;
    const face = Math.atan2(DERBY.spot[0] - sx, DERBY.spot[2] - sz);
    const head = this.tex(paint(512, 76, (g) => {
      g.fillStyle = '#160c28';
      g.fillRect(0, 0, 512, 76);
      g.strokeStyle = '#b8f07a';
      g.lineWidth = 4;
      g.strokeRect(2, 2, 508, 72);
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillStyle = '#d8ffa8';
      g.font = '900 34px Cinzel, Georgia, serif';
      g.fillText('GOAT DERBY', 256, 28);
      g.fillStyle = 'rgba(230, 255, 210, 0.75)';
      g.font = '600 15px Inter, system-ui, sans-serif';
      g.fillText('Parking lot B · unsanctioned since forever', 256, 57);
    }));
    const title = new THREE.Mesh(new THREE.PlaneGeometry(4.16, 0.62), new THREE.MeshBasicMaterial({ map: head }));
    title.position.set(sx, 3.36, sz - 0.05); // (just over the screen's frame)
    title.rotation.y = face;
    s.add(title);
    // the ribbon: tasty
    this.ribbon = box(0.03, 0.05, LANE_W * LANES + 0.3, std(0xff2d55, { emissive: 0x400010 }), FINISH + 0.05, 0.75, LANES_Z);
    s.add(this.ribbon);
    // the start bar (and the one plain material in here that's always here, so a hat needs no new shader)
    s.add(box(0.08, 0.08, LANE_W * LANES + 0.5, std(0xc0182a), START - 0.3, 0.8, LANES_Z));
    yield;

    // everything else plain is painted and welded into one mesh: rails, chalk, posts, the grandstand,
    // the counter, the dumpsters, the hay, the bulb strings' poles
    const p = [];
    const post = 0xe8e4d8;
    const wood = 0x7a5232;
    for (let i = 0; i <= LANES; i++) p.push(pbox(W - 1, 0.012, 0.04, 0xf4f0e0, (x0 + x1) / 2 + 0.5, 0.02, LANES_Z + (i - LANES / 2) * LANE_W)); // lane chalk
    for (let x = 1.5; x < x1 - 1; x += 2.6) p.push(pbox(0.1, 0.01, 2, 0xe8e8d8, x, 0.005, -1.4)); // parking bays
    for (const rz of [NEAR_RAIL, FAR_RAIL]) {
      // the white rails, each side of the track
      for (let x = x0 + 0.2; x <= x1; x += 2) p.push(pbox(0.08, 1.05, 0.08, post, x, 0.52, rz));
      p.push(pbox(W, 0.07, 0.06, post, (x0 + x1) / 2, 1.0, rz), pbox(W, 0.05, 0.05, post, (x0 + x1) / 2, 0.55, rz));
    }
    for (const z of [-1, 1]) {
      p.push(pbox(0.1, 1.7, 0.1, 0xdddddd, FINISH, 0.85, LANES_Z + z * (LANE_W * 3 + 0.2))); // finish posts
      p.push(pbox(0.08, 0.85, 0.08, 0xdddddd, START - 0.3, 0.42, LANES_Z + z * (LANE_W * 3 + 0.2))); // the start gate's
    }
    p.push(pbox(0.06, 2.3, 0.06, 0x333333, FINISH - 1.05, 1.15, LANES_Z - LANE_W * 3 - 0.27), pbox(0.06, 2.3, 0.06, 0x333333, FINISH + 1.05, 1.15, LANES_Z - LANE_W * 3 - 0.27));
    // the grandstand: three rows of planks past the counter
    for (const [a, b] of [[14.5, 21.5]]) {
      const cx = (a + b) / 2;
      const w = b - a;
      for (let k = 0; k < 3; k++) {
        const y = 0.45 * (k + 1);
        const z = -5.05 + k * 0.6;
        p.push(pbox(w, 0.06, 0.42, wood, cx, y, z)); // the seat
        p.push(pbox(w, y, 0.05, 0x4a3220, cx, y / 2, z + 0.22)); // and the riser behind it
      }
      for (const x of [a + 0.1, b - 0.1]) p.push(pbox(0.1, 1.9, 0.1, 0x4a3220, x, 0.95, -3.45));
      p.push(pbox(w, 0.06, 0.06, 0x4a3220, cx, 1.9, -3.45)); // a rail round the back
    }
    yield;
    // the bookie's counter, built into the rail: chalk, cash, a cigar burn (and a low chalk tray on
    // the far side for the chalkboard to lean on: flat, so the goats in the near lanes stay in view)
    p.push(pbox(1.6, 0.96, 0.72, 0x5a3a22, 12, 0.48, -5.08), pbox(1.72, 0.06, 0.84, 0x2a1a10, 12, 0.99, -5.08), pbox(0.62, 0.025, 0.08, 0xe8e4d8, 12, 1.032, -5.44));
    // the big screen's legs, across the track (its name's hung between them)
    const ax = Math.cos(face);
    const az = -Math.sin(face);
    for (const k of [-1, 1]) p.push(pbox(0.14, 3.6, 0.14, 0x222226, sx + k * 2.15 * ax, 1.8, sz + k * 2.15 * az - 0.15));
    // dumpsters, and hay for the athletes
    p.push(pbox(1.6, 1.1, 0.9, 0x2e6b3e, -0.1, 0.55, -14.4), pbox(1.6, 1.1, 0.9, 0x2e5a7b, 1.7, 0.55, -14.4));
    p.push(pbox(1.6, 0.1, 1.0, 0x1e4a2a, -0.1, 1.15, -14.4), pbox(1.6, 0.1, 1.0, 0x1e3a5a, 1.7, 1.15, -14.4));
    p.push(pbox(1.1, 0.8, 1.1, 0xd4ad48, 21.4, 0.4, -14.3), pbox(1.1, 0.8, 1.1, 0xd4ad48, 22.3, 0.4, -13.6), pbox(1.1, 0.8, 1.1, 0xc9a040, 21.8, 1.2, -14.0));
    // the bulb strings' poles, and the wire
    const strings = [-7.3, -11.5];
    for (const z of strings) for (const x of [0.4, 22.4]) p.push(pbox(0.12, 3.8, 0.12, 0x333333, x, 1.9, z));
    yield;
    s.add(weld(p, this.paint));
    yield;
    // a lime neon tube along the front of the counter (and the shader the consoles' glowing rims use,
    // room3d.js: compiled with the room, not the moment you walk up to the counter)
    const tube = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.03, 0.03), new THREE.MeshBasicMaterial({ color: 0xb8f07a, toneMapped: false }));
    tube.position.set(12, 0.92, -4.705);
    s.add(tube);
    // …and the consoles' dark slab behind the rim (room3d.js makes them as you walk in): never seen,
    // just here so its shader's compiled with the lot's, not on the frame you come through the archway
    const slab = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), new THREE.MeshStandardMaterial({ color: 0x120a10, roughness: 0.35, metalness: 0.6 }));
    slab.visible = false;
    s.add(slab);
    // the bulbs: one draw for all of them
    const n = 24;
    const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.07, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffe0a0 }), n * strings.length);
    const m4 = new THREE.Matrix4();
    let k = 0;
    for (const z of strings) {
      for (let i = 0; i < n; i++) {
        const u = i / (n - 1);
        bulbs.setMatrixAt(k++, m4.makeTranslation(0.4 + u * 22, 3.7 - Math.sin(u * Math.PI) * 0.5, z));
      }
    }
    bulbs.instanceMatrix.needsUpdate = true;
    s.add(bulbs);
  }

  // the crowd: cardboard-ish people, sat in the grandstand and stood along the rails, waving.
  // Bodies and heads are two instanced meshes (two draws for all of them)
  buildCrowd() {
    const spots = [];
    const rnd = (a, b) => a + Math.random() * (b - a);
    for (let x = 2.7; x < 9.3; x += rnd(0.55, 0.9)) spots.push([x, 0, rnd(-5.3, -5.15), false]); // at the rail, this side
    for (const [a, b] of [[14.5, 21.5]]) {
      for (let k = 0; k < 3; k++) {
        for (let x = a + 0.4; x < b - 0.3; x += rnd(0.9, 1.9)) if (Math.random() < 0.55) spots.push([x, 0.45 * (k + 1) + 0.03, -5.0 + k * 0.6, true]);
      }
    }
    for (let x = 0.6; x < 22.5; x += rnd(0.6, 1.1)) {
      // (nobody stands in front of the big screen: you'd see them through it. Nor in Dave's spot)
      if (Math.abs(x - DERBY.screen[0]) < 2.4 || (x > 3.2 && x < 3.8)) continue;
      spots.push([x, 0, rnd(-14.1, -13.6), false]);
    }
    const n = spots.length;
    this.crowd = spots.map(([x, y, z, sat]) => ({ x, y, z, sat, ph: Math.random() * 6, rate: 4 + Math.random() * 2, yaw: sat ? Math.PI + rnd(-0.3, 0.3) : rnd(-0.3, 0.3) }));
    const cols = [0x5a3a6a, 0x3a5a6a, 0x6a4a3a, 0x4a6a3a, 0x7a2a3a, 0x2a3a7a].map((c) => new THREE.Color(c));
    this.bodies = new THREE.InstancedMesh(new THREE.BoxGeometry(0.36, 0.7, 0.2), std(0xffffff), n);
    this.heads = new THREE.InstancedMesh(new THREE.SphereGeometry(0.15, 8, 6), std(0xe0ac69), n);
    for (let i = 0; i < n; i++) this.bodies.setColorAt(i, cols[i % cols.length]);
    this.bodies.instanceColor.needsUpdate = true;
    for (const m of [this.bodies, this.heads]) {
      m.frustumCulled = false; // (they move about: no stale bounding sphere)
      this.scene.add(m);
    }
    this.cheer = 0;
    this.poseCrowd(0);
  }

  poseCrowd(t) {
    const hype = calm() ? 0 : 0.04 + Math.min(1, this.cheer) * 0.12;
    const [m, q, v, one] = CROWD_TMP;
    this.crowd.forEach((p, i) => {
      const bob = Math.abs(Math.sin(t * p.rate + p.ph)) * hype;
      q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, p.yaw);
      // sat: just the top half shows over the plank; stood: the whole cardboard person
      this.bodies.setMatrixAt(i, m.compose(v.set(p.x, p.y + (p.sat ? 0.3 : 0.55) + bob, p.z), q, one));
      this.heads.setMatrixAt(i, m.compose(v.set(p.x, p.y + (p.sat ? 0.8 : 1.05) + bob, p.z), q, one));
    });
    this.bodies.instanceMatrix.needsUpdate = true;
    this.heads.instanceMatrix.needsUpdate = true;
  }

  daveRest() {
    const r = this.dave.root;
    r.visible = true;
    r.position.set(3.0, 0.75, -14.0);
    r.rotation.set(0, 0.4, 0); // facing the track, more or less
    this.dave.legs.forEach((l) => (l.rotation.x = 0));
    this.dave.armL.g.rotation.x = 0;
    this.dave.armR.g.rotation.x = -1.2; // the beer
  }

  /** The field's goats at the start gate, a goat at a time (yields between goats). */
  *lineUp(field) {
    for (const t of this.tags) t.tag.visible = false; // (till they're repainted for the new lot)
    for (const g of this.goats) {
      this.scene.remove(g.root);
      // (the shared paint stays: the next six goats are painted with it)
      g.root.traverse((o) => {
        o.geometry?.dispose();
        if (o.material && o.material !== this.paint) (o.material.map?.dispose(), o.material.dispose());
      });
    }
    const n = field.length;
    this.goats = [];
    for (const [i, r] of field.entries()) {
      yield;
      const g = buildGoat({ coat: r.coat, wear: r.wear || null, saddle: r.you ? '#ffffff' : r.color, number: i + 1, mat: this.paint });
      g.root.position.set(START, 0, laneZ(i, n));
      g.root.scale.setScalar(0.85);
      g.pose = 'idle';
      g.seed = i * 1.7;
      g.lunge = 0;
      g.wobble = 0;
      g.targetX = undefined;
      if (r.you) {
        // a big arrow over your goat, so you know which one to scream at
        const a = mesh(new THREE.ConeGeometry(0.14, 0.3, 4), std(0xffd23f, { emissive: 0x806000 }), 0, 1.75, 0);
        a.rotation.x = Math.PI;
        g.root.add(a);
        g.arrow = a;
      }
      if (g.saddle) this.fresh.push(g.saddle.material.map);
      g.root.visible = !this.far;
      this.scene.add(g.root);
      this.goats.push(g);
    }
    yield;
    // every goat's name over it: yours in gold, a friend's in their lane colour, the rest in white
    this.tags.forEach((t, i) => {
      const r = field[i];
      t.on = !!r;
      t.tag.visible = t.on && !this.far;
      if (!r) return;
      const x = t.c.getContext('2d');
      x.clearRect(0, 0, 256, 64);
      const label = `${i + 1} · ${r.you ? 'YOU' : r.owner ? `${r.owner}'s ${r.name}` : r.name}`;
      x.font = '800 30px Inter, system-ui, sans-serif';
      const w = Math.min(248, x.measureText(label).width + 28);
      x.fillStyle = r.you ? '#ffd23f' : r.owner ? r.color || '#ffffff' : 'rgba(20, 12, 32, 0.8)';
      x.beginPath();
      x.roundRect((256 - w) / 2, 8, w, 48, 24);
      x.fill();
      x.fillStyle = r.you || r.owner ? '#1a1020' : '#fff4d6';
      x.textAlign = 'center';
      x.textBaseline = 'middle';
      x.fillText(label, 128, 33, 232);
      t.tex.needsUpdate = true;
      this.fresh.push(t.tex);
    });
    this.ribbon.visible = true;
    yield;
    this.buildStatue();
  }

  /** Back to the start for the next one: the next race's six goats, a goat at a time (derby.js runs
   *  it between frames; reset() does it all at once, for a race that starts now). */
  *restart(field) {
    yield* this.lineUp(field);
    yield* this.upload();
    this.focus.set(START, 0.5, LANES_Z);
  }
  reset(field) {
    finish(this.restart(field));
  }

  // ---------- 🔭 seen from out in the casino ----------
  // From across the hall you see the lot through its archway, goats a few pixels tall: there the six
  // of them stand still as one painted statue (one draw, not seventy), Dave's gone for another beer,
  // the name tags are off and nothing in the lot casts a shadow it doesn't need to. Up at the archway
  // (or with a race on) it's all back, running about.
  /** The six goats as they stand now, in one mesh (their own paint, their hats in their colours). */
  buildStatue() {
    if (this.statue) {
      this.scene.remove(this.statue);
      this.statue.geometry?.dispose();
    }
    const parts = [];
    for (const g of this.goats) {
      g.root.updateMatrixWorld(true);
      g.root.traverse((o) => {
        const a = o.geometry?.attributes;
        // (every part's a plain indexed mesh with normals and uvs: they weld together)
        if (!o.isMesh || !o.geometry.index || !a.normal || !a.uv || Object.keys(a).length > 4) return;
        const geo = o.geometry.clone().applyMatrix4(o.matrixWorld);
        if (o.material !== this.paint) tint(geo, o === g.saddle ? g.cloth : o.material.color || 0xffffff);
        else if (!a.color) return;
        parts.push(geo);
      });
    }
    const merged = parts.length ? mergeGeometries(parts) : null;
    parts.forEach((p) => p.dispose());
    this.statue = merged ? new THREE.Mesh(merged, this.paint) : new THREE.Group();
    this.statue.castShadow = this.statue.receiveShadow = true;
    this.statue.visible = !!this.far;
    this.statueOld = false;
    this.scene.add(this.statue);
  }

  /** You're far off, out in the casino: draw it plain. */
  isFar() {
    const w = this.wing;
    return !!w && !w.inside && !(w.seat > 0) && !this.watch && !this.daveRun && distTo(w) > NEAR_LOT;
  }

  setFar(far) {
    this.far = far;
    if (far && this.statueOld) this.buildStatue(); // (the goats moved since: where they are now)
    if (this.statue) this.statue.visible = far;
    for (const g of this.goats) g.root.visible = !far;
    for (const t of this.tags) t.tag.visible = !far && !!t.on;
    if (this.dave) this.dave.root.visible = !far;
  }

  /** Show a race tick: race.runners' x and whether they're stopped. */
  show(race) {
    race.runners.forEach((r, i) => {
      const g = this.goats[i];
      g.targetX = START + r.x * U;
      g.pose = r.done !== null ? 'proud' : r.stop > 0 ? 'eat' : 'run';
      g.boost = r.boost > 0;
    });
    this.statueOld = true;
    if (race.order.length && this.ribbon.visible) this.ribbon.visible = false;
  }

  /** 💥 i headbutts j */
  butt(i, j) {
    const a = this.goats[i];
    const b = this.goats[j];
    a.lunge = 1;
    a.lungeDir = Math.sign(b.root.position.z - a.root.position.z);
    b.wobble = 1.2;
  }

  /** 🍺 Dave vaults the far rail, sprints across lane i to the near rail, and back to his beer */
  daveAcross(i) {
    const g = this.goats[i];
    this.daveRun = { t: 0, x: (g.targetX ?? g.root.position.x) + 0.8 };
  }

  /** The photo finish: a flash, and the crowd loses it. */
  snap() {
    this.flash.intensity = 120;
    this.cheer = 3;
  }

  /** Your eyes at the counter: on the board and the chips, or (watch) on the pack. */
  placeCamera(dt) {
    const [sx, sy, sz] = DERBY.spot;
    // (on the pack, a touch towards the big screen straight ahead, so the commentator's in view more)
    if (this.watch) this.want.set(lerp(this.focus.x + 0.8, sx, 0.15), 0.45, LANES_Z);
    else this.want.copy(BET_LOOK);
    // (off they go: your head's straight round to the start gate)
    this.look.lerp(this.want, dt ? 1 - Math.exp(-dt * (this.watch ? 5 : 3)) : 1);
    this.camera.position.set(sx, sy + this.eye, sz);
    this.camera.lookAt(this.look);
  }

  update(dt, t) {
    this.onTick?.(dt);
    const far = this.isFar();
    if (far !== this.far) this.setFar(far);
    if (!far) this.lively(dt, t);
    // the crowd bobs; more when something happens
    this.cheer = Math.max(0, this.cheer - dt);
    this.poseCrowd(t);
    this.flash.intensity = Math.max(0, this.flash.intensity - dt * 300);
    this.placeCamera(dt);
  }

  /** The goats, Dave and your eyes on the pack: only when you're near enough to see them. */
  lively(dt, t) {
    const n = this.goats.length;
    let lead = START;
    let sum = 0;
    this.goats.forEach((g, i) => {
      const p = g.root.position;
      if (g.targetX !== undefined) p.x = lerp(p.x, g.targetX, 1 - Math.exp(-dt * 12));
      lead = Math.max(lead, p.x);
      sum += p.x;
      g.lunge = Math.max(0, g.lunge - dt * 2.5);
      g.wobble = Math.max(0, g.wobble - dt);
      p.z = laneZ(i, n) + (g.lungeDir || 0) * Math.sin(g.lunge * Math.PI) * 0.4;
      animateGoat(g, t, g.pose || 'idle', g.boost ? 1 : 0.8, g.seed);
      g.root.rotation.z = g.wobble > 0 ? Math.sin(t * 25) * 0.25 * g.wobble : 0;
      if (g.arrow) g.arrow.position.y = 1.75 + Math.sin(t * 4) * (calm() ? 0.02 : 0.08);
      const tag = this.tags[i]?.tag;
      if (tag) tag.position.set(p.x, (g.arrow ? 2.2 : 1.45) * 0.85 + 0.1, p.z);
    });
    // 🍺 Dave, running across the track and back, arms everywhere
    if (this.daveRun) {
      const d = this.daveRun;
      d.t += dt / 1.4;
      const r = this.dave.root;
      const out = d.t < 1;
      r.position.set(d.x, 0.75, out ? lerp(FAR_RAIL + 0.3, NEAR_RAIL - 0.3, d.t) : lerp(NEAR_RAIL - 0.3, FAR_RAIL + 0.3, d.t - 1));
      r.rotation.y = out ? 0 : Math.PI;
      this.dave.legs.forEach((l, i) => (l.rotation.x = Math.sin(t * 16 + i * Math.PI) * 0.8));
      this.dave.armL.g.rotation.x = Math.sin(t * 16) * 1.2;
      this.dave.armR.g.rotation.x = -2.6;
      if (d.t >= 2) (this.daveRun = null), this.daveRest();
    }
    // your eyes follow the pack, a step ahead of the middle of it
    const mid = Math.min(FINISH, Math.max(START, (sum / Math.max(1, n)) * 0.4 + lead * 0.6));
    this.focus.x = lerp(this.focus.x, mid, 1 - Math.exp(-dt * 3));
  }

  dispose() {
    super.dispose();
    this.tags = [];
  }
}
