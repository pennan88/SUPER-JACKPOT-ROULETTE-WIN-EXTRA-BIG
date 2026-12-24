// 🐐 Where the goats live: the pen on your phone, and THE GOAT DERBY, a dirt track in the parking lot out
// back, a room of the casino you walk out to through its own archway. The goats themselves are
// goatbody3d.js, the lot they run in is derbylot3d.js, and everybody shouting at them is derbycrowd3d.js.

import * as THREE from 'three';
import { Stage3D, texFrom } from './kitchen3d.js';
import { getRenderer, distTo, bringIn, EYE_H } from './world.js';
import { screens, compileQuietly, prime } from './screen3d.js';
import { buildDave } from './dave.js';
import { buildAvatar, animateAvatar, disposeAvatar } from './avatar.js';
import { Kit, materialSet } from './decor3d.js';
import { TRACK, LANES } from './goat-math.js';
import { WEAR, buildGoat, animateGoat, disposeGoat, goatReady } from './goatbody3d.js';
import { DerbyCrowd, PERSON } from './derbycrowd3d.js';
import { buildVenue, BigScreen, Dust, Shade, TRACK_Y, LOT } from './derbylot3d.js';
import { blockText } from './letters3d.js';

export { WEAR, buildGoat, animateGoat, disposeGoat, goatReady };

const lerp = THREE.MathUtils.lerp;
const calm = () => document.body.classList.contains('reduce-motion');
function paint(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  return c;
}

// ---------- 📱 the pen, on your phone ----------
/** The paddock: a bit of grass, straw to sleep on, a fence, a trough, and a shed that leans. */
function* paddock(k) {
  const wood = [0x9a6a3a, 0x8a5c30, 0xa67643];
  const post = (r, a, b, c) => {
    const p = new THREE.Vector3(...a);
    const d = new THREE.Vector3(...b).sub(p);
    const l = d.length();
    k.add('paint', new THREE.CylinderGeometry(r * 0.92, r, l, 9).applyMatrix4(new THREE.Matrix4().compose(p.addScaledVector(d, 0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), new THREE.Vector3(1, 1, 1))), c);
  };
  // the grass, a different green wherever you look
  k.add('paint', new THREE.CircleGeometry(9, 48).rotateX(-Math.PI / 2), 0x5a9a34);
  for (let i = 0; i < 26; i++) {
    const a = i * 2.4;
    const r = 0.9 + ((i * 0.618) % 1) * 5;
    k.add('paint', new THREE.CircleGeometry(0.35 + (i % 4) * 0.2, 18).rotateX(-Math.PI / 2).scale(1.5, 1, 1).translate(Math.cos(a) * r, 0.004 + i * 0.0004, Math.sin(a) * r), [0x64a63a, 0x528f2f, 0x6cae42][i % 3]);
  }
  for (let i = 0; i < 190; i++) {
    const a = i * 2.39996;
    const r = 1.2 + Math.sqrt(i / 190) * 3.4;
    const [x, z] = [Math.cos(a) * r, Math.sin(a) * r];
    for (let j = 0; j < 3; j++) k.add('paint', new THREE.ConeGeometry(0.011, 0.09 + ((i * 7 + j * 3) % 5) * 0.018, 3).rotateZ((j - 1) * 0.35).rotateY(i + j).translate(x + (j - 1) * 0.02, 0.05, z), [0x5fa336, 0x7bbd4a, 0x4b8a2b][(i + j) % 3]);
  }
  yield;
  // straw: a heap of actual straws
  for (let i = 0; i < 360; i++) {
    const a = i * 2.39996;
    const r = Math.sqrt(i / 360) * 1.05;
    k.add('paint', new THREE.CylinderGeometry(0.0065, 0.0065, 0.2 + (i % 5) * 0.03, 3).rotateZ(Math.PI / 2 + ((i % 7) - 3) * 0.05).rotateY(i * 1.7).translate(Math.cos(a) * r, 0.017 + (1 - r) * 0.012 + (i % 6) * 0.002, Math.sin(a) * r), [0xd9b455, 0xc79f3f, 0xe6c774][i % 3]);
  }
  yield;
  // the fence, round the back
  const at = (i) => {
    const a = (i / 8 - 0.5) * 2.4;
    return [Math.sin(a) * 2.7, -Math.cos(a) * 2.7];
  };
  for (let i = 0; i < 9; i++) {
    const [x, z] = at(i);
    post(0.05, [x, 0, z], [x + ((i % 3) - 1) * 0.015, 0.86, z], wood[i % 3]);
    if (i === 8) break;
    const [x1, z1] = at(i + 1);
    for (const [y, j] of [[0.34, 0], [0.66, 1]]) post(0.03, [x, y, z], [x1, y + ((i + j) % 2 ? 0.02 : -0.015), z1], wood[(i + j + 1) % 3]);
  }
  // hay, for later
  for (const [x, y, z, r] of [[-1.62, 0.21, -1.0, 0.35], [-1.5, 0.6, -1.1, 0.2]]) {
    const b = new THREE.BoxGeometry(0.85, 0.4, 0.46, 8, 4, 4);
    const p = b.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const n = 1 + Math.sin(p.getX(i) * 41 + p.getY(i) * 23) * Math.cos(p.getZ(i) * 37 + p.getX(i) * 11) * 0.03;
      p.setXYZ(i, p.getX(i) * n, p.getY(i) * n, p.getZ(i) * n);
    }
    b.computeVertexNormals();
    k.add('paint', b.rotateY(r).translate(x, y, z), 0xd1ab4c);
  }
  // the water bowl, and the casino chip it hasn't eaten yet
  const bowl = [[0, 0], [0.17, 0], [0.215, 0.05], [0.23, 0.13], [0.215, 0.13], [0.2, 0.1], [0.15, 0.015], [0, 0.015]].map((p) => new THREE.Vector2(...p));
  k.add('paint', new THREE.LatheGeometry(bowl, 26).translate(1.3, 0.004, 0.4), 0x3f7fc4);
  k.add('paint', new THREE.CircleGeometry(0.2, 22).rotateX(-Math.PI / 2).translate(1.3, 0.095, 0.4), 0x9ccbe6);
  k.add('paint', new THREE.CylinderGeometry(0.055, 0.055, 0.013, 20).rotateX(0.12).translate(0.92, 0.022, 0.72), 0xb01522);
  for (let i = 0; i < 6; i++) k.add('paint', new THREE.BoxGeometry(0.02, 0.0142, 0.012).translate(0.049, 0, 0).rotateY((i * Math.PI) / 3).rotateX(0.12).translate(0.92, 0.022, 0.72), 0xffffff);
  // the shed
  for (let i = 0; i < 9; i++) k.box('paint', 0.2, 1.3 + (i % 3) * 0.02, 0.05, 1.05 + i * 0.21, 0.65, -3.4 - i * 0.04, [0xa23c28, 0x93341f, 0xad4530][i % 3]);
  k.add('paint', new THREE.BoxGeometry(2.3, 0.07, 1.3).rotateX(0.3).rotateY(0.19).translate(1.9, 1.42, -3.75), 0x4a4650);
  k.add('paint', new THREE.BoxGeometry(0.62, 0.92, 0.04).rotateY(0.19).translate(1.9, 0.46, -3.53), 0x1d1210);
}
let PADDOCK = null; // (built once: the pen's put up again every time the app's opened)
function* paddockReady() {
  if (PADDOCK) return;
  const k = new Kit();
  yield* paddock(k);
  yield;
  const mats = { paint: materialSet().paint };
  const box = new THREE.Group();
  const [m] = k.build(box, mats);
  PADDOCK = m.geometry;
  mats.paint.dispose();
}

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
    finish(paddockReady());
    const ground = new THREE.Mesh(PADDOCK.clone(), materialSet().paint);
    ground.castShadow = ground.receiveShadow = true;
    s.add(ground);
    this.zzz = [];
    this.set(goat);
    this.pose = 'idle';
    this.until = 0;
    this.camera.position.set(0, 1.25, 3.4);
    this.camera.lookAt(0, 0.6, 0);
  }

  /** Redress the goat (new hat, new coat). */
  set(goat) {
    if (this.goat) disposeGoat(this.goat);
    this.goat = buildGoat({ coat: goat.coat, wear: goat.wear, name: goat.name });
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
    if (this.pose === 'sleep' && this.zzz.length < 3 && Math.random() < dt * 1.2) this.zzz.push(this.snore());
    this.zzz = this.zzz.filter((z) => {
      z.position.y += dt * 0.3;
      z.position.x += dt * 0.12;
      z.rotation.set(0, Math.sin(t * 1.5 + z.position.y * 3) * 0.4, -0.15);
      z.life -= dt * 0.4;
      z.scale.setScalar(Math.max(0.01, Math.min(1, z.life * 2.2, (1 - z.life) * 5)));
      if (z.life > 0 && this.pose === 'sleep') return true;
      z.removeFromParent();
      z.geometry.dispose();
      return false;
    });
    this.camera.position.x = Math.sin(t * 0.25) * 0.4;
    this.camera.lookAt(0, 0.55, 0);
  }

  /** A Z, on its way up. (A real one: it's got a back.) */
  snore() {
    this.zMat ??= new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x3a4a7a, roughness: 0.5 });
    const z = new THREE.Mesh(blockText('Z', { size: 0.15, weight: 0.24, depth: 0.045 }), this.zMat);
    z.position.set(0.5, 0.62, 0.35);
    z.life = 1;
    this.scene.add(z);
    return z;
  }

  dispose(keepShaders) {
    if (this.goat) disposeGoat(this.goat);
    super.dispose(keepShaders);
    if (!keepShaders) this.zMat?.dispose();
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
  yield* goatReady();
  yield* paddockReady();
  yield;
  const pen = new GoatPen(box, goat || {});
  screens.drop(pen); // (nobody's looking at it: the phone's screen needn't draw it)
  yield;
  pen.snore();
  yield compileQuietly(pen.scene, pen.camera).then(() => prime(pen.scene, pen.camera));
  pen.dispose();
}

// ---------- 🏁 THE GOAT DERBY: the parking lot out back, a room of the casino ----------
// Room units are metres. You come in through the archway at (22, 0), in the lot's corner (the
// casino's back wall is z = 0, behind you), and the lot runs off to your left: a dirt track along
// x, the finish by the door and the start gate at the far end; on your side of it a rail with the
// bookie's counter in the middle (you bet there, and watch from there) and a grandstand past it;
// across the track the standing-room crowd, the dumpsters, and the big screen the commentator's on
// (derbylot3d.js BigScreen; derby.js says what's on it).
// At the counter everything you need is down on it (the odds, propped up; your chips, by your hands)
// and the big screen's straight ahead over the track: nothing stands between you and the goats.
const U = 0.2; // metres of lot per metre of race (the race says 100 m; the lot has room for 20)
const { laneW: LANE_W, start: START, lanesZ: LANES_Z, near: NEAR_RAIL, far: FAR_RAIL, stand: STAND } = LOT;
const FINISH = START + TRACK * U;
const GOAT = 0.85; // (how big a goat is: up to your hip)
const laneZ = (i, n) => LANES_Z + ((n - 1) / 2 - i) * LANE_W; // lane 1 is the one nearest you
/** Where things are (main.js builds the wing round `box`; derby.js pins its consoles at these). */
export const DERBY = {
  box: LOT.box,
  doorAt: 22, // the archway's at this end of the lot, by Dragon Rush, and the lot runs off north behind the casino
  eye: 1.65,
  spot: [12, 0, -4.1], // the floor at your feet, at the bookie's counter
  board: [12, 1.135, -5.23], // the odds, a chalkboard propped up on the far side of the counter
  bar: [12, 1.07, -4.84], // chips and buttons, on the counter by your hands
  screen: [LOT.screen[0], LOT.screenY, LOT.screen[1]], // the big screen across the track, straight ahead of the counter
  // the way in from the archway (main.js walkTo): along the back wall, then straight up to the
  // counter, so you get there facing the track and the big screen, not the grandstand's end
  walkIn: [[22, -1.2], [12, -1.2], [12, -2.6]],
  colliders: [
    { rect: [-1, -5.75, 23, -5.45] }, // the rail (you can't get on the track: the goats would eat you)
    { rect: [11.15, -5.5, 12.85, -4.66] }, // the counter
    { rect: [1.9, -5.45, 8.4, -4.6] }, // the folks stood at the rail
    { rect: [STAND.x0 - 0.1, -5.45, STAND.x1 + 0.1, -2.3] }, // the grandstand
    { rect: [LOT.bookie[0] - 0.28, LOT.bookie[1] - 0.28, LOT.bookie[0] + 0.28, LOT.bookie[1] + 0.28] }, // the bookie (he bites)
    { rect: [-1, -0.05, 21.05, 0.25] }, // past the casino the lot's back wall is all there is (the archway's 21.1 to 22.9)
  ],
};
// where your eyes rest at the counter: down at the odds and your chips, the big screen still in view
const BET_LOOK = new THREE.Vector3(DERBY.spot[0], 1.38, -5.1);
/** What build() says once there's a derby to look at (the people are still on their way). */
export const OPEN = Symbol('open');
// past this far from the lot (out in the casino, hall units) it's drawn plainer: see isFar()
const NEAR_LOT = EYE_H * 2;
/** Run a generator to its end (a build that's allowed to take its time, done all at once). */
function finish(it) {
  let r;
  while (!(r = it.next()).done);
  return r.value;
}

/** Everybody who's turned up: at the rail, in the stand, and two deep on the cheap side. */
function spectators() {
  const out = [];
  let s = 11;
  const rnd = (a = 0, b = 1) => a + (((s = (s * 16807) % 2147483647) - 1) / 2147483646) * (b - a);
  // (this side of the track they stop well short of the counter: you've paid to see the start gate too)
  for (let x = 2.2; x < 8; x += rnd(0.6, 0.86)) out.push({ x, y: 0, z: rnd(-5.12, -4.95), yaw: Math.PI + rnd(-0.12, 0.12), sat: false });
  for (let r = 0; r < STAND.rows; r++) {
    for (let x = STAND.x0 + 0.42; x < STAND.x1 - 0.3; x += rnd(0.62, 0.78)) {
      if (rnd() < 0.2) continue; // (gone for chips)
      // (the front row stays sat, whatever happens: you're trying to watch a race here)
      out.push({ x, y: r * STAND.up, z: STAND.z + r * STAND.back - 0.36, yaw: Math.PI + rnd(-0.1, 0.1), sat: true, up: r ? 1 : 0 });
    }
  }
  for (const [z, from] of [[-13.72, 0.5], [-14.28, 0.85]]) {
    for (let x = from; x < 22.4; x += rnd(0.62, 0.98)) {
      // (nobody stands in front of the big screen, on the hay, in the bins, or where Dave stands)
      if (Math.abs(x - DERBY.screen[0]) < 2.7 || Math.abs(x - 3) < 0.62) continue;
      if (z < -14 && (x < 2.9 || x > 20.2 || Math.abs(x - 9.35) < 0.85)) continue;
      out.push({ x, y: 0, z: z + rnd(-0.08, 0.08), yaw: rnd(-0.15, 0.15), sat: false, far: true });
    }
  }
  return out;
}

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
    this.fresh = []; // textures painted but not on the graphics card yet (sent up a few at a time)
    this.screen = new BigScreen((c) => this.tex(c)); // 📺 (hung up in build(); it can be told what's on before that)
    this.focus = new THREE.Vector3(START, 0.5, LANES_Z);
    this.look = BET_LOOK.clone();
    this.want = new THREE.Vector3();
    this.watch = false; // true: your eyes are on the race, not the counter
    this.cheer = 0;
    this.heat = 0; // how much of a race is on (eased, 0…1)
    this.placeCamera(0);
  }

  /** The whole lot, a piece at a time: every yield is a breather (a few ms of work each, never a
   *  freeze). The place and its goats first: then it says OPEN, and if you're already on your way out
   *  there it's drawn from then on (derby.js sets `opened`) and the people turn up when they're ready.
   *  Behind the loading curtain nobody's in that much of a hurry, and it all opens at once.
   *  field(): the goats to line up, asked for when it gets to them. */
  *build(field) {
    const s = this.scene;
    this.renderer.shadowMap.enabled = true;
    s.background = new THREE.Color(0x120a24);
    s.fog = new THREE.Fog(0x120a24, 18, 40);
    s.add(new THREE.HemisphereLight(0xb0c0ff, 0x302010, 0.95));
    const moon = new THREE.DirectionalLight(0xffe6c0, 1.8);
    moon.position.set(4, 14, 3);
    moon.target.position.set(12, 0, -9);
    moon.castShadow = true;
    moon.shadow.mapSize.set(1024, 1024);
    moon.shadow.bias = -0.0006;
    moon.shadow.normalBias = 0.02;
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
    yield;
    this.lot = yield* buildVenue(s, { send: (t) => this.fresh.push(t), tex: (c) => this.tex(c) });
    this.ribbon = this.lot.ribbon;
    this.screen.hang(s, this.lot.screenAt);
    // …and the consoles' dark slab behind the rim (room3d.js makes them as you walk in): never seen,
    // just here so its shader's compiled with the lot's, not on the frame you come through the archway
    const slab = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), new THREE.MeshStandardMaterial({ color: 0x120a10, roughness: 0.35, metalness: 0.6 }));
    slab.visible = false;
    s.add(slab);
    // (and the glowing rim's own)
    const rim = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), new THREE.MeshBasicMaterial({ color: 0xb8f07a, toneMapped: false }));
    rim.visible = false;
    s.add(rim);
    this.shade = new Shade(s, LANES);
    this.dust = new Dust(s);
    yield;
    yield* goatReady();
    yield;
    // a pennant for every lane's goat, its name on both sides (kept, and repainted for each race)
    const pole = new THREE.CylinderGeometry(0.0085, 0.011, 0.86, 8).translate(0, -0.3, 0);
    const flag = new THREE.BoxGeometry(0.8, 0.2, 0.016);
    const steel = new THREE.MeshStandardMaterial({ color: 0xe8e4d8, roughness: 0.5 });
    for (let i = 0; i < LANES; i++) {
      const c = paint(256, 64, () => {});
      const tex = this.tex(c);
      const tag = new THREE.Group();
      const cloth = new THREE.Mesh(flag, new THREE.MeshBasicMaterial({ map: tex }));
      tag.add(cloth, new THREE.Mesh(pole, steel));
      tag.visible = false;
      s.add(tag);
      this.tags.push({ c, tex, tag });
    }
    yield;
    yield* this.lineUp(field());
    yield* this.upload();
    this.placeCamera(0);
    yield OPEN;
    yield* this.people();
  }

  /** Everybody else: the crowd, Dave and the bookie. */
  *people() {
    const crew = new THREE.Group();
    const crowd = new DerbyCrowd(crew);
    yield* crowd.build(spectators());
    yield;
    // 🍺 Dave, by the dumpsters with a beer, waiting for his moment
    const dave = buildDave();
    dave.root.scale.setScalar(0.5);
    crew.add(dave.root);
    yield;
    // 💵 the bookie: at your elbow, watching your hands
    const bookie = buildAvatar({ sex: 'm', skin: '#e0ac69', hair: 'short', hairColor: '#d9d9d9', facial: 'mustache', face: 'smirk', top: 'tux', pants: '#1f1f24', shoes: '#0a0a0a', hat: 'cap', glasses: 'aviators', build: 'big', held: 'moneybag' });
    bookie.root.scale.setScalar(PERSON);
    bookie.root.position.set(LOT.bookie[0], 1.53 * PERSON, LOT.bookie[1]);
    bookie.root.rotation.y = -1.6;
    bookie.root.traverse((o) => o.isMesh && (o.castShadow = true));
    crew.add(bookie.root);
    yield;
    Object.assign(this, { crowd, dave, bookie, daveRun: null });
    this.daveRest();
    for (const p of [dave, bookie]) p.root.visible = !this.far;
    // (the lot's open and you might be stood in it: they're shown once the graphics card's met them)
    if (this.opened && this.wing) bringIn(this.wing, this, [crew]);
    else this.scene.add(crew);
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

  /** A painted texture for the lot (kept on a list to be sent up to the graphics card in good time). */
  tex(canvas) {
    const t = texFrom(canvas, this.renderer);
    this.fresh.push(t);
    return t;
  }

  daveRest() {
    const r = this.dave.root;
    r.visible = true;
    r.position.set(3.0, 0.765, -13.85);
    r.rotation.set(0, 0.4, 0); // facing the track, more or less
    this.dave.legs.forEach((l) => (l.rotation.x = 0));
    this.dave.armL.g.rotation.x = 0;
    this.dave.armR.g.rotation.x = -1.2; // the beer
  }

  /** The field's goats at the start gate, a goat at a time (yields between goats). */
  *lineUp(field) {
    for (const t of this.tags) t.tag.visible = false; // (till they're repainted for the new lot)
    // (last race's go out the back. Any that's down to run again, or was already led out when the race
    // got called early, just walks round to its new stall: nobody has to groom it twice)
    this.leaving = [...(this.leaving || []), ...this.goats];
    for (const g of this.leaving) g.root.visible = false;
    const n = field.length;
    this.goats = [];
    // a stall for each of them
    if (this.gate?.n !== n) {
      for (const m of [this.gate?.gate, this.gate?.bar]) m?.removeFromParent(), m?.geometry.dispose();
      this.gate = { n, ...this.lot.startGate(n) };
      this.scene.add(this.gate.gate, this.gate.bar);
      yield;
    }
    this.gate.open = 0;
    this.gate.bar.position.y = this.gate.down;
    for (const [i, r] of field.entries()) {
      const key = [r.coat, r.wear || '', r.cape ? 'cape' : '', r.you ? 'you' : r.color, i, r.name].join('|');
      const again = this.leaving.findIndex((g) => g.key === key);
      if (again < 0) yield;
      const g = again < 0 ? buildGoat({ coat: r.coat, wear: r.wear || null, cape: !!r.cape, saddle: r.you ? '#ffffff' : r.color, number: i + 1, name: r.name }) : this.leaving.splice(again, 1)[0];
      g.key = key;
      g.root.position.set(START, TRACK_Y, laneZ(i, n));
      g.root.scale.setScalar(GOAT);
      g.does = 'idle';
      g.seed = i * 1.7;
      g.boost = false;
      g.lunge = 0;
      g.lungeDir = 0;
      g.wobble = 0;
      g.dust = 0;
      g.pace = 0;
      g.targetX = undefined;
      g.root.rotation.y = 0;
      if (r.you && !g.arrow) {
        // a big arrow over your goat, so you know which one to scream at
        const a = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.28, 24), new THREE.MeshStandardMaterial({ color: 0xffd23f, emissive: 0x806000, roughness: 0.4 }));
        a.rotation.x = Math.PI;
        a.position.y = 2;
        g.root.add(a);
        g.arrow = a;
      }
      g.mesh.castShadow = !this.far;
      g.root.visible = true;
      this.scene.add(g.root);
      this.goats.push(g);
    }
    this.sendOff();
    this.shadows();
    yield;
    // every goat's name on its pennant: yours in gold, a friend's in their lane colour, the rest in ink
    this.tags.forEach((t, i) => {
      const r = field[i];
      t.on = !!r;
      t.tag.visible = t.on && !this.far;
      if (!r) return;
      const x = t.c.getContext('2d');
      const label = `${i + 1} · ${r.you ? 'YOU' : r.owner ? `${r.owner}'s ${r.name}` : r.name}`;
      const back = r.you ? '#ffd23f' : r.owner ? r.color || '#ffffff' : '#1c1230';
      const ink = r.you || r.owner ? '#1a1020' : '#fff4d6';
      x.fillStyle = back;
      x.fillRect(0, 0, 256, 64);
      x.strokeStyle = r.you || r.owner ? '#1a1020' : r.color || '#ffd23f';
      x.lineWidth = 6;
      x.strokeRect(3, 3, 250, 58);
      x.fillStyle = ink;
      x.font = '800 30px Inter, system-ui, sans-serif';
      x.textAlign = 'center';
      x.textBaseline = 'middle';
      x.fillText(label, 128, 34, 236);
      t.tex.needsUpdate = true;
      this.fresh.push(t.tex);
    });
    this.ribbon.visible = true;
  }

  /** The dark on the dirt under each of them. */
  shadows() {
    this.goats.forEach((g, i) => this.shade.set(i, g.root.position.x - 0.04, g.root.position.z, g.root.rotation.y, (g.up || 0) * GOAT));
    this.shade.done(this.goats.length);
  }

  /** The ones that aren't running any more. (Off to a farm. A real one. Dave checked.) */
  sendOff() {
    for (const g of this.leaving || []) {
      g.arrow?.geometry.dispose();
      g.arrow?.material.dispose();
      disposeGoat(g);
    }
    this.leaving = [];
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
  // From across the hall you see the lot through its archway, goats a few pixels tall: there they stand
  // still (goatbody3d.js draws less and less of their fur by itself), Dave's gone for another beer, and
  // the pennants are in. Up at the archway (or with a race on) it's all back, running about.
  /** You're far off, out in the casino: draw it plain. */
  isFar() {
    const w = this.wing;
    return !!w && !w.inside && !(w.seat > 0) && !this.watch && !this.daveRun && distTo(w) > NEAR_LOT;
  }

  setFar(far) {
    this.far = far;
    for (const g of this.goats) g.mesh.castShadow = !far;
    for (const t of this.tags) t.tag.visible = !far && !!t.on;
    for (const p of [this.dave, this.bookie]) if (p) p.root.visible = !far;
  }

  /** Show a race tick: race.runners' x and whether they're stopped. */
  show(race) {
    race.runners.forEach((r, i) => {
      const g = this.goats[i];
      g.targetX = START + r.x * U;
      g.does = r.done !== null ? 'proud' : r.stop > 0 ? 'eat' : 'run';
      g.boost = r.boost > 0;
    });
    this.gate.open = 1;
    if (race.order.length && this.ribbon.visible) {
      this.ribbon.visible = false;
      if (!calm()) this.dust.party();
    }
  }

  /** 🐐 Stampede: the ground shakes. Dust off all four hooves of goat i, and the crowd's on its feet. */
  stampede(i) {
    const p = this.goats[i]?.root.position;
    if (!p) return;
    this.cheer = 3;
    if (calm()) return;
    this.shake = Math.max(this.shake || 0, 0.25);
    for (let k = 0; k < 5; k++) setTimeout(() => this.goats[i] && this.dust.hoof(p.x - 0.35, p.z + (k % 2 ? 0.12 : -0.12), true), k * 130);
  }
  /** Where goat i is, a bit over its back. */
  over(i, up = 1.1) {
    const g = this.goats[i];
    return g ? g.root.position.clone().setY(up) : null;
  }

  /** 💥 i headbutts j */
  butt(i, j) {
    const a = this.goats[i];
    const b = this.goats[j];
    a.lunge = 1;
    a.lungeDir = Math.sign(b.root.position.z - a.root.position.z);
    b.wobble = 1.2;
    for (const g of [a, b]) this.dust.hoof(g.root.position.x, (g.root.position.z * 2 + a.root.position.z + b.root.position.z) / 4, true);
  }

  /** 🍺 Dave vaults the far rail, sprints across lane i to the near rail, and back to his beer */
  daveAcross(i) {
    const g = this.goats[i];
    g.wobble = 0.8; // (it's as surprised as you are)
    this.dust.hoof(g.root.position.x + 0.15, g.root.position.z, true);
    if (!this.dave) return; // (he's still parking)
    this.daveRun = { t: 0, x: (g.targetX ?? g.root.position.x) + 0.8 };
  }

  /** The photo finish: a flash, and the crowd loses it. */
  snap() {
    this.flash.intensity = 120;
    this.cheer = 4;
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
    this.screen.update();
    const far = this.isFar();
    if (far !== this.far) this.setFar(far);
    if (!far) this.lively(dt, t);
    // the crowd: chatting, then on its feet, then out of its mind
    this.cheer = Math.max(0, this.cheer - dt);
    const racing = this.goats.some((g) => g.does === 'run' && g.targetX !== undefined);
    this.heat = lerp(this.heat, racing ? 1 : 0, 1 - Math.exp(-dt * 1.5));
    const near = Math.max(0, (this.focus.x - START) / (FINISH - START)); // (louder the closer it gets)
    this.crowd?.update(t, { hype: Math.min(1, this.cheer * 0.6 + this.heat * (0.12 + near * 0.35)), racing: this.heat, x: this.focus.x, z: LANES_Z, still: calm() });
    this.flash.intensity = Math.max(0, this.flash.intensity - dt * 300);
    this.placeCamera(dt);
  }

  /** The goats, Dave and your eyes on the pack: only when you're near enough to see them. */
  lively(dt, t) {
    const n = this.goats.length;
    const cam = this.camera.position;
    let lead = START;
    let sum = 0;
    this.goats.forEach((g, i) => {
      const p = g.root.position;
      const x0 = p.x;
      if (g.targetX !== undefined) p.x = lerp(p.x, g.targetX, 1 - Math.exp(-dt * 12));
      lead = Math.max(lead, p.x);
      sum += p.x;
      const v = dt > 0 ? (p.x - x0) / dt : 0;
      const was = g.pace;
      g.pace = lerp(g.pace, v, 1 - Math.exp(-dt * 7));
      g.lunge = Math.max(0, g.lunge - dt * 2.5);
      g.wobble = Math.max(0, g.wobble - dt);
      p.z = laneZ(i, n) + (g.lungeDir || 0) * Math.sin(g.lunge * Math.PI) * 0.4;
      g.root.rotation.y = -(g.lungeDir || 0) * Math.sin(g.lunge * Math.PI) * 0.7;
      // (stopped by a shoulder, or by Dave: that's not lunch. Pulling up, or just getting going: a trot)
      let pose = g.does;
      if (g.lunge > 0.25) pose = 'butt';
      else if (g.wobble > 0 && pose !== 'proud') pose = 'stumble';
      else if (pose === 'run' && g.pace < 0.75) pose = 'trot';
      else if (pose === 'proud' && g.pace > 0.35) pose = 'trot';
      animateGoat(g, t, pose, g.boost ? 1 : 0.75, g.seed);
      // hooves in the dirt
      if (g.pace > 0.4 || g.wobble > 0.3) {
        g.dust += dt * (12 + g.pace * 7) * (calm() ? 0.3 : 1);
        while (g.dust > 1) (g.dust -= 1), this.dust.hoof(p.x - 0.34, p.z);
      }
      if (was > 0.8 && g.pace <= 0.8) this.dust.hoof(p.x + 0.2, p.z, true); // (brakes)
      if (g.arrow) {
        g.arrow.position.y = 2 + Math.sin(t * 4) * (calm() ? 0.02 : 0.08);
        g.arrow.rotation.y = t * 1.5;
      }
      const tag = this.tags[i]?.tag;
      if (tag) {
        // stood up behind its saddle, turned your way, whipping about at a gallop
        tag.position.set(p.x - 0.2, 1.36 + g.bones[0].position.y * GOAT - 0.58, p.z);
        tag.rotation.set(0, THREE.MathUtils.clamp(Math.atan2(cam.x - p.x, cam.z - p.z), -1.25, 1.25), Math.min(0.2, g.pace * 0.1) + Math.sin(t * 9 + i) * 0.025 * Math.min(1, g.pace));
      }
    });
    this.shadows();
    // the gate
    const bar = this.gate?.bar;
    if (bar) bar.position.y = lerp(bar.position.y, this.gate.open ? this.gate.up : this.gate.down, 1 - Math.exp(-dt * 14));
    this.dust.update(dt);
    // the bookie: one eye on you, one on the leader
    if (this.bookie) {
      animateAvatar(this.bookie, t);
      const to = this.heat > 0.4 ? Math.atan2(this.focus.x - LOT.bookie[0], LANES_Z - LOT.bookie[1]) : Math.atan2(cam.x - LOT.bookie[0], cam.z - LOT.bookie[1]);
      const d = Math.atan2(Math.sin(to - this.bookie.root.rotation.y), Math.cos(to - this.bookie.root.rotation.y));
      this.bookie.root.rotation.y += d * (1 - Math.exp(-dt * 2.5));
    }
    // 🍺 Dave, running across the track and back, arms everywhere
    if (this.daveRun) {
      const d = this.daveRun;
      d.t += dt / 1.4;
      const r = this.dave.root;
      const out = d.t < 1;
      r.position.set(d.x, 0.765, out ? lerp(FAR_RAIL + 0.3, NEAR_RAIL - 0.3, d.t) : lerp(NEAR_RAIL - 0.3, FAR_RAIL + 0.3, d.t - 1));
      r.rotation.y = out ? 0 : Math.PI;
      this.dave.legs.forEach((l, i) => (l.rotation.x = Math.sin(t * 16 + i * Math.PI) * 0.8));
      this.dave.armL.g.rotation.x = Math.sin(t * 16) * 1.2;
      this.dave.armR.g.rotation.x = -2.6;
      if (Math.random() < dt * 14) this.dust.hoof(r.position.x + 0.2, r.position.z);
      if (d.t >= 2) (this.daveRun = null), this.daveRest();
    }
    // your eyes follow the pack, a step ahead of the middle of it
    const mid = Math.min(FINISH, Math.max(START, (sum / Math.max(1, n)) * 0.4 + lead * 0.6));
    this.focus.x = lerp(this.focus.x, mid, 1 - Math.exp(-dt * 3));
  }

  dispose(keepShaders) {
    this.leaving = [...(this.leaving || []), ...this.goats];
    this.sendOff();
    if (this.bookie) disposeAvatar(this.bookie);
    super.dispose(keepShaders);
    this.goats = [];
    this.tags = [];
  }
}
