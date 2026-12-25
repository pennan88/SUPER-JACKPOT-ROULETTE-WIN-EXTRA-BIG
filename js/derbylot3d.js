// 🏟️ The lot the Goat Derby's run in: a dirt track, turf either side of it, white running rails, a
// grandstand with a striped roof, floodlights, a bookie's counter, and signs you can read from both
// sides, because they're letters standing in the room (letters3d.js) and not pictures of letters.
// goat3d.js runs the place (DerbyTrack); this is what it's made of, and the dust they kick up.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { Kit, finish } from './decor3d.js';
import { roomSet } from './roomkit.js';
import { blockText, neonText, neonLines } from './letters3d.js';
import { fit, lettering } from './paper3d.js';
import { LANES } from './goat-math.js';

// where everything is (goat3d.js DERBY has the picture in words): metres
export const LOT = {
  box: [-1, -15, 23, 0],
  laneW: 0.95,
  start: 2, // the start gate
  finish: 22,
  lanesZ: -9.4, // the middle of the lanes
  near: -5.6, // the rails
  far: -13.2,
  counter: [12, -5.08],
  screen: [12.5, -14.5], // (its picture's 4 × 2, its middle this high up:)
  screenY: 1.95,
  // the grandstand: four rows of planks, the seats' height and depth going up
  stand: { x0: 15.2, x1: 20.8, z: -4.98, back: 0.74, up: 0.42, rows: 4, seat: 0.45 },
  bookie: [13.8, -3.45],
};
const UNIT = 1.65 / 14.8; // (one of the hall's units: the finishes are laid at the hall's own scale)
const H = Math.PI / 2;

// colours, for the painted things
const WHITE = 0xf3f0e6;
const RED = 0xb01522;
const GOLD = 0xf2b632;
const INK = 0x15131a;
const STEEL = 0x3b3f46;
const STRAW = 0xc9a24a;
const GREEN = 0x9be05a;

const rod = (r, a, b, seg = 8) => {
  const p = new THREE.Vector3(...a);
  const d = new THREE.Vector3(...b).sub(p);
  const l = d.length();
  return new THREE.CylinderGeometry(r, r, l, seg).applyMatrix4(new THREE.Matrix4().compose(p.addScaledVector(d, 0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), new THREE.Vector3(1, 1, 1)));
};
const at = (x, y, z, ry = 0, rx = 0) => new THREE.Matrix4().makeRotationY(ry).multiply(new THREE.Matrix4().makeRotationX(rx)).setPosition(x, y, z);
/** A square lattice girder from a to b (both [x, y, z]), s across. */
function truss(k, key, a, b, s, color) {
  const A = new THREE.Vector3(...a);
  const d = new THREE.Vector3(...b).sub(A);
  const l = d.length();
  d.normalize();
  const u = Math.abs(d.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
  const v = new THREE.Vector3().crossVectors(d, u).normalize();
  const c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([p, q]) => A.clone().addScaledVector(u, (p * s) / 2).addScaledVector(v, (q * s) / 2));
  const on = (i, t) => c[i % 4].clone().addScaledVector(d, t).toArray();
  for (let i = 0; i < 4; i++) k.add(key, rod(s * 0.075, on(i, 0), on(i, l), 6), color);
  const n = Math.max(1, Math.round(l / (s * 1.25)));
  for (let i = 0; i < 4; i++) for (let j = 0; j < n; j++) k.add(key, rod(s * 0.042, on(i + (j % 2), (l * j) / n), on(i + 1 - (j % 2), (l * (j + 1)) / n), 4), color);
}
/** Black and white squares, stood on a face: n × m of them, s across, centred on m4 (+z out). */
function chequers(k, n, m, s, m4) {
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) k.add('paint', new THREE.BoxGeometry(s, s, 0.012).translate((i - (n - 1) / 2) * s, (j - (m - 1) / 2) * s, 0), (i + j) % 2 ? INK : WHITE, m4);
}

// ---------- the ground ----------
function canvas(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  return c;
}
/** Lumpy noise that tiles, S × S of it, 0…1: `f` lumps across to start with, then finer and finer ones. */
const S = 256;
function lumpy(f, octaves, seed) {
  let s = seed;
  const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  const out = new Float32Array(S * S);
  let sum = 0;
  for (let o = 0, k = 1; o < octaves; o++, f *= 2, k *= 0.55) {
    const at = Float32Array.from({ length: f * f }, rnd);
    sum += k;
    for (let y = 0; y < S; y++) {
      const v = (y / S) * f;
      const j = v | 0;
      const b = (v - j) ** 2 * (3 - 2 * (v - j));
      const [r0, r1] = [j * f, ((j + 1) % f) * f];
      for (let x = 0; x < S; x++) {
        const u = (x / S) * f;
        const i = u | 0;
        const a = (u - i) ** 2 * (3 - 2 * (u - i));
        const n = (i + 1) % f;
        const p = at[r0 + i] + (at[r0 + n] - at[r0 + i]) * a;
        out[y * S + x] += (p + (at[r1 + i] + (at[r1 + n] - at[r1 + i]) * a - p) * b) * k;
      }
    }
  }
  for (let i = 0; i < out.length; i++) out[i] = Math.min(1, Math.max(0, (out[i] / sum - 0.5) * 1.7 + 0.5));
  return out;
}
/**
 * Dirt with a day's racing in it: damp bits and dry bits, clods, what's left of this morning's rake,
 * and hoofprints, two toes to each. It's dug first (how high it is, everywhere) and painted after, so
 * the light catches every clod: → { map, normalMap }, TILE metres of track to a picture.
 */
const TILE = [6, 3];
export function* dirtPicture() {
  const W = 1024;
  const Hh = 512;
  const big = lumpy(4, 5, 11);
  yield;
  const fine = lumpy(24, 3, 77);
  yield;
  const high = new Float32Array(W * Hh); // (how high, in pixels, or near enough)
  const damp = new Float32Array(W * Hh);
  for (let y = 0; y < Hh; y++) {
    if (y % 128 === 127) yield;
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      // (the same lumps from three places at three sizes: nobody finds the seam)
      const a = big[((y >> 1) & 255) * S + ((x >> 2) & 255)];
      const b = big[((y + 90) & 255) * S + ((x + 40) & 255)];
      const c = fine[(y & 255) * S + (x & 255)];
      // the rake's been over it, hours ago: a bent line here and there, and most of it trodden flat
      const left = Math.max(0, big[((y >> 1) + 128 & 255) * S + ((x >> 2) + 77 & 255)] - 0.55) * 1.6;
      const rake = Math.sin(((y + a * 70 + b * 9) * Math.PI) / 8) * left;
      high[i] = a * 5 + b * 3.4 + c * 2.1 + rake * 0.7;
      damp[i] = a * 0.62 + b * 0.38;
    }
  }
  yield;
  let s = 5;
  const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  /** Something r across, pressed in (or dropped on) at x, y: f(u, v) says how high, in its own space. */
  const stamp = (x, y, r, turn, f) => {
    const [c, n] = [Math.cos(turn), Math.sin(turn)];
    for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
      const o = ((Math.round(y) + j + Hh) % Hh) * W + ((Math.round(x) + i + W) % W);
      f(o, i * c + j * n, j * c - i * n);
    }
  };
  // clods: kicked up, landed, stayed (and crumbled a bit)
  for (let k = 0; k < 1700; k++) {
    const r = 1.3 + rnd() ** 4 * 5;
    const q = 0.6 + rnd() * 0.4;
    stamp(rnd() * W, rnd() * Hh, Math.ceil(r), rnd() * 3, (o, u, v) => {
      const d = 1 - (u * u + (v * v) / (q * q)) / (r * r) + (fine[(o * 7 + (o >> 10) * 91) & 65535] - 0.6) * 1.5;
      if (d > 0) (high[o] += Math.sqrt(d) * r * 0.75), (damp[o] -= d * 0.1);
    });
  }
  yield;
  // hooves: all going the same way, more or less
  for (let k = 0; k < 210; k++) {
    const deep = 0.5 + rnd() * 0.5;
    stamp(rnd() * W, rnd() * Hh, 11, (rnd() - 0.5) * 0.8, (o, u, v) => {
      const w = (Math.abs(v) - 2.7) / (2.1 - u * 0.1);
      const d = 1 - (u * u) / 46 - w * w;
      if (d > 0) (high[o] -= Math.min(1, d * 2) * 3.4 * deep), (damp[o] += Math.min(1, d * 2) * 0.3 * deep);
      else if (d > -1.1) high[o] += (1.1 + d) * 0.9 * deep; // (what it squeezed out)
    });
  }
  yield;
  const map = new Uint8Array(W * Hh * 4);
  const bumps = new Uint8Array(W * Hh * 4);
  const DRY = [134, 118, 100];
  const WET = [66, 55, 46];
  for (let y = 0; y < Hh; y++) {
    if (y % 128 === 127) yield;
    const [up, down] = [((y + Hh - 1) % Hh) * W, ((y + 1) % Hh) * W];
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      const dx = high[y * W + ((x + 1) & 1023)] - high[y * W + ((x + 1023) & 1023)];
      const dy = high[down + x] - high[up + x];
      // (dry on top, dark in the dips, and a grain of every colour)
      const g = fine[((y * 3) & 255) * S + ((x * 3 + 31) & 255)];
      const t = Math.min(1, Math.max(0, 1.12 - damp[i] * 1.15 + (g - 0.5) * 0.24 - (dx + dy) * 0.022));
      const o = i * 4;
      for (let k = 0; k < 3; k++) map[o + k] = WET[k] + (DRY[k] - WET[k]) * t;
      map[o + 3] = bumps[o + 3] = 255;
      const l = 127 / Math.sqrt(dx * dx * 0.16 + dy * dy * 0.16 + 1);
      bumps[o] = 128 - dx * 0.4 * l;
      bumps[o + 1] = 128 - dy * 0.4 * l;
      bumps[o + 2] = 128 + l;
    }
  }
  const out = {};
  for (const [name, d] of [['map', map], ['normalMap', bumps]]) {
    const t = (out[name] = new THREE.DataTexture(d, W, Hh));
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = 8;
    if (name === 'map') t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
  }
  return out;
}
// How high the ground is, everywhere. (The casino's own floor carries on underneath, not a centimetre
// down: nothing here dips under LOW, or you'd see concrete through the dirt.)
const LOW = 0.003;
const roll = (x, z, seed) => Math.sin(x * 2.3 + seed) * Math.cos(z * 3.1 - seed) * 0.5 + Math.sin(x * 5.7 - z * 4.3 + seed * 2) * 0.3 + Math.sin(x * 11.3 + z * 9.1) * 0.2; // (-1…1)
/** The dirt: trodden level under the finish line. */
const dirtY = (x, z) => LOW + 0.008 * (1 + roll(x, z, 3) * Math.min(1, Math.max(0, Math.abs(x - LOT.finish) - 0.35) * 1.4));
/** The turf: it comes down to meet the tarmac at the rails. */
const turfY = (x, z) => LOW + 0.012 * (1 + roll(x, z, 8)) * Math.min(1, Math.max(0, Math.min(LOT.near + 0.02 - z, z - LOT.far) * 5));
/** Where a hoof on the track is, near enough. */
export const TRACK_Y = LOW + 0.008;

/** A patch of ground, y(x, z) high, its uvs in metres / tile. */
function ground(x0, z0, x1, z1, step, tile, y = () => 0) {
  const [w, d] = [x1 - x0, z1 - z0];
  const g = new THREE.PlaneGeometry(w, d, Math.max(1, Math.round(w / step)), Math.max(1, Math.round(d / step))).rotateX(-H).translate((x0 + x1) / 2, 0, (z0 + z1) / 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const z = p.getZ(i);
    p.setY(i, y(x, z));
    g.attributes.uv.setXY(i, x / tile[0], z / tile[1]);
  }
  g.computeVertexNormals();
  return g;
}

/**
 * The whole lot, into `scene`, a bit at a time (every yield is a breather).
 * send(texture): called with every picture that has to go up to the graphics card; tex(canvas): a
 * texture of a painting (sent too).
 * @returns { ribbon, gate(n), bar, bookie: where he stands }
 */
export function* buildVenue(scene, { send, tex }) {
  const { box: [x0, z0, x1, z1], laneW, start, finish: line, lanesZ, near, far } = LOT;
  const mats = roomSet(UNIT, ['planks', 'wood'], { planks: { rough: 0.8 } });
  const own = (m) => {
    for (const t of new Set([m.map, m.normalMap, m.roughnessMap])) if (t) send(t);
    return m;
  };
  for (const key of ['planks', 'wood']) own(mats[key]);
  const add = (geo, mat, cast = false) => {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = cast;
    m.receiveShadow = true;
    m.matrixAutoUpdate = false;
    scene.add(m);
    return m;
  };
  yield;

  // ---- underfoot: tarmac, a photograph of concrete with the lights turned down on it
  const tarmac = own(finish('concrete', { repeat: 1, rough: 0.94, color: [0.42, 0.42, 0.46] }));
  // (a bit further than you see, under the edge of the turf)
  add(ground(x0, near - 0.15, x1, z1, 24, [2.6, 2.6]), tarmac);
  add(ground(x0, z0, x1, far + 0.15, 24, [2.6, 2.6]), tarmac);
  // the track
  const half = (laneW * LANES) / 2 + 0.3;
  const picture = yield* dirtPicture();
  yield;
  const dirt = finish('concrete', { repeat: 1, rough: 1, env: 0.35 }); // (matt: nobody's polished it)
  for (const k of ['map', 'normalMap']) dirt[k].dispose(), (dirt[k] = picture[k]);
  dirt.normalScale.setScalar(1.1);
  own(dirt);
  // (it carries on under the edge of the turf, so there's no gap to look down)
  add(ground(x0, lanesZ - half - 0.12, x1, lanesZ + half + 0.12, 0.21, TILE, dirtY), dirt);
  yield;
  // turf, either side of it
  const lawn = tex(canvas(256, 256, (g) => {
    g.fillStyle = '#2f4f1d';
    g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 2600; i++) {
      g.fillStyle = `hsla(${78 + (i % 28)}, ${38 + (i % 22)}%, ${13 + (i % 21)}%, 0.7)`;
      g.fillRect(Math.random() * 256, Math.random() * 256, 1.5, 3 + Math.random() * 5);
    }
  }));
  lawn.wrapS = lawn.wrapT = THREE.RepeatWrapping;
  const turf = finish('concrete', { repeat: 1, rough: 0.95 });
  turf.map.dispose();
  turf.map = lawn;
  own(turf);
  const verges = [[lanesZ + half, near + 0.02], [far, lanesZ - half]];
  for (const [a, b] of verges) add(ground(x0, a, x1, b, 0.22, [1.1, 1.1], turfY), turf);
  yield;
  // …with real blades of it along the edges
  const blades = [];
  for (let i = 0; i < 6; i++) {
    const a = i * 1.05 + 0.3;
    const h = 0.07 + (i % 3) * 0.025;
    const g = new THREE.BufferGeometry();
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const w = 0.006;
    const o = 0.02 + (i % 2) * 0.02;
    g.setAttribute('position', new THREE.Float32BufferAttribute([c * 0.01 - s * w, 0, s * 0.01 + c * w, c * 0.01 + s * w, 0, s * 0.01 - c * w, c * o - s * w * 0.6, h * 0.6, s * o + c * w * 0.6, c * o + s * w * 0.6, h * 0.6, s * o - c * w * 0.6, c * o * 2.4, h, s * o * 2.4], 3));
    // (lit like the ground they grow out of, whichever way they lean)
    g.setAttribute('normal', new THREE.Float32BufferAttribute(Array(5).fill([c * 0.3, 0.9, s * 0.3]).flat(), 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array(10).fill(0), 2));
    g.setIndex([0, 1, 2, 1, 3, 2, 2, 3, 4, 1, 0, 2, 3, 1, 2, 3, 2, 4]); // (seen from both sides)
    blades.push(g);
  }
  const tufts = new Kit();
  blades.forEach((g, i) => tufts.add('paint', g, [0x3f6b22, 0x57852c, 0x2f5a1c][i % 3]));
  const [one] = tufts.build(new THREE.Group(), mats);
  const many = 760;
  const grass = new THREE.InstancedMesh(one.geometry, mats.paint, many);
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  for (let i = 0; i < many; i++) {
    const [a, b] = verges[i % 3 ? 0 : 1];
    // (thickest where the mower can't get: along the dirt, and under the rail)
    const u = Math.random();
    const z = Math.random() < 0.6 ? (Math.random() < 0.5 ? a + u * 0.12 : b - u * 0.14) : a + u * (b - a);
    const x = x0 + Math.random() * (x1 - x0);
    grass.setMatrixAt(i, m4.compose(new THREE.Vector3(x, turfY(x, z) - 0.003, z), q.setFromEuler(e.set(0, Math.random() * 6, 0)), new THREE.Vector3().setScalar(0.7 + Math.random() * 0.8)));
  }
  grass.receiveShadow = true;
  grass.frustumCulled = false;
  grass.raycast = () => {};
  scene.add(grass);
  yield;

  const k = new Kit();
  // the chalk: lanes, and parking bays nobody can park in
  // (the lanes lie on the dirt, up and down with it, a bit trodden in)
  for (let i = 0; i <= LANES; i++) for (let x = x0 + 1; x < line - 0.3; x += 1.5) {
    const z = lanesZ + (i - LANES / 2) * laneW;
    const g = new THREE.PlaneGeometry(1.46, 0.032, 14, 1).rotateX(-H).translate(Math.min(x + 0.75, line - 0.98), 0, z);
    const p = g.attributes.position;
    for (let j = 0; j < p.count; j++) {
      const [u, v] = [p.getX(j), p.getZ(j)];
      p.setXYZ(j, u, dirtY(u, v) + 0.005, v + Math.sin(u * 23 + v * 40) * 0.003 + Math.sin(u * 61 + i) * 0.002);
    }
    k.add('paint', g, i % 2 ? 0xcfc6b0 : 0xc4baa2);
  }
  for (let x = 1.5; x < 14.5; x += 2.6) k.box('paint', 0.1, 0.006, 1.9, x, 0.004, -1.35, 0xb9b8ae);
  // the finish line: chequered, right across
  for (let i = 0; i < 4; i++) for (let j = 0; j < 40; j++) k.box('paint', 0.14, 0.014, (laneW * LANES) / 40, line + (i - 1.5) * 0.14, 0.007, lanesZ + ((j - 19.5) * laneW * LANES) / 40, (i + j) % 2 ? INK : WHITE);
  yield;

  // ---- the running rails: white, round, on legs that lean out of the way
  for (const [z, out] of [[near, 1], [far, -1]]) {
    for (let x = x0 + 0.4; x <= x1; x += 2.03) {
      k.add('paint', rod(0.032, [x, 0, z + out * 0.1], [x, 0.96, z], 10), WHITE);
      k.add('paint', new THREE.CylinderGeometry(0.06, 0.075, 0.03, 12).translate(x, 0.015, z + out * 0.1), 0xb8b6ac);
    }
    k.add('paint', rod(0.046, [x0, 1.0, z], [x1, 1.0, z], 14), WHITE);
    k.add('paint', rod(0.026, [x0, 0.56, z + out * 0.04], [x1, 0.56, z + out * 0.04], 10), WHITE);
  }
  yield;

  // ---- the finish: a gantry over the line you can read coming and going…
  const [g0, g1] = [lanesZ + half + 0.18, lanesZ - half - 0.18];
  for (const z of [g0, g1]) {
    truss(k, 'paint', [line, 0, z], [line, 3.75, z], 0.2, STEEL);
    k.box('paint', 0.42, 0.05, 0.42, line, 0.025, z, STEEL);
  }
  truss(k, 'paint', [line, 3.62, g0], [line, 3.62, g1], 0.2, STEEL);
  const wide = Math.abs(g0 - g1) - 0.3;
  k.box('paint', 0.07, 0.72, wide, line, 3.06, lanesZ, RED);
  for (const y of [-0.375, 0.375]) k.box('paint', 0.11, 0.045, wide + 0.05, line, 3.06 + y, lanesZ, GOLD);
  for (const s of [-1, 1]) {
    // (a sign each way: this one's turned round, not flipped)
    const face = new THREE.Matrix4().makeRotationY(s * H).setPosition(line + s * 0.055, 3.06, lanesZ);
    k.add('paint', blockText('FINISH', { size: 0.46, weight: 0.21, depth: 0.05, gap: 0.42 }), GOLD, face);
    for (const o of [-1, 1]) chequers(k, 7, 4, 0.17, new THREE.Matrix4().makeRotationY(s * H).multiply(new THREE.Matrix4().makeTranslation(o * (wide / 2 - 0.62), 0, 0)).premultiply(new THREE.Matrix4().makeTranslation(line + s * 0.036, 3.06, lanesZ)));
  }
  yield;
  // …and a board hung on the far rail, with one face for the grandstand and one for the cheap side
  const bx = line - 1.75;
  k.box('paint', 2.5, 0.5, 0.05, bx, 0.74, far + 0.1, RED);
  for (const y of [-0.26, 0.26]) k.box('paint', 2.54, 0.035, 0.08, bx, 0.74 + y, far + 0.1, GOLD);
  for (const s of [1, -1]) {
    k.add('paint', blockText('FINISH', { size: 0.3, weight: 0.22, depth: 0.035, gap: 0.42 }), GOLD, at(bx, 0.74, far + 0.1 + s * 0.04, s > 0 ? 0 : Math.PI));
    for (const o of [-1, 1]) chequers(k, 3, 4, 0.115, at(bx + o * 1.05, 0.74, far + 0.1 + s * 0.026, s > 0 ? 0 : Math.PI));
  }
  yield;

  // ---- the big screen across the track, hung in a frame of its own under its name, all of it turned
  // to face the counter (what's on it: BigScreen, down below)
  const [sx, sz] = LOT.screen;
  const face = Math.atan2(LOT.counter[0] - sx, -4.1 - sz);
  const S = at(sx, 0, sz, face);
  const sc = new Kit();
  for (const s of [-1, 1]) {
    truss(sc, 'paint', [s * 2.24, 0, -0.16], [s * 2.24, 4.12, -0.16], 0.22, STEEL);
    sc.box('paint', 0.5, 0.06, 0.6, s * 2.24, 0.03, -0.16, STEEL);
  }
  truss(sc, 'paint', [-2.24, 4.12, -0.16], [2.24, 4.12, -0.16], 0.22, STEEL);
  sc.box('paint', 4.2, 0.82, 0.09, 0, 3.52, -0.13, 0x1a0f2c);
  sc.add('paint', blockText('GOAT DERBY', { size: 0.4, weight: 0.2, depth: 0.07, gap: 0.36 }), 0xe6ffc4, at(0, 3.61, -0.05));
  sc.add('paint', blockText('PARKING LOT B - UNSANCTIONED SINCE FOREVER', { size: 0.085, weight: 0.17, depth: 0.02, gap: 0.42 }), 0xaebf98, at(0, 3.235, -0.075));
  sc.add('lamp', neonLines([[[-2.06, -0.37], [2.06, -0.37], [2.06, 0.37], [-2.06, 0.37], [-2.06, -0.37]]], 0.017), GREEN, at(0, 3.52, -0.07));
  // the set itself: a dark slab with a glowing rim
  for (const [key, w, h, d, z, c] of [['paint', 4.22, 2.22, 0.145, -0.091, 0x120a10], ['lamp', 4.27, 2.27, 0.073, -0.136, GREEN]]) sc.add(key, new RoundedBoxGeometry(w, h, d, 4, 0.036).translate(0, LOT.screenY, z), c);
  // (its back's a sign's back)
  sc.box('paint', 4.3, 2.75, 0.05, 0, 1.78, -0.2, 0x121016);
  for (const [key, list] of Object.entries(sc.parts)) for (const g of list) (k.parts[key] ??= []).push(g.applyMatrix4(S));
  yield;

  // ---- the counter: planks, a brass rail, and everything a bookie needs. The middle's kept clear
  const [cx, cz] = LOT.counter;
  k.box('planks', 1.56, 0.92, 0.66, cx, 0.46, cz);
  for (const x of [-0.79, 0.79]) for (const z of [-0.34, 0.34]) k.box('wood', 0.08, 0.95, 0.08, cx + x, 0.475, cz + z);
  k.box('wood', 1.66, 0.1, 0.74, cx, 0.05, cz);
  k.box('wood', 1.74, 0.055, 0.84, cx, 0.992, cz);
  k.box('paint', 0.62, 0.025, 0.08, cx, 1.032, -5.44, 0xe8e4d8);
  k.add('gold', rod(0.018, [cx - 0.8, 0.2, cz + 0.46], [cx + 0.8, 0.2, cz + 0.46], 10));
  for (const x of [-0.62, 0.62]) k.add('gold', rod(0.012, [cx + x, 0.2, cz + 0.46], [cx + x, 0.2, cz + 0.32], 8));
  k.add('paint', blockText('NO CREDIT', { size: 0.13, weight: 0.2, depth: 0.02, gap: 0.36 }), GOLD, at(cx, 0.52, cz + 0.342));
  k.add('paint', blockText('BETS', { size: 0.34, weight: 0.21, depth: 0.03, gap: 0.4 }), GOLD, at(cx, 0.5, cz - 0.345, Math.PI));
  // the cash tin (shut, as far as you know), a roll of tickets, his beer, and an ashtray
  k.box('paint', 0.2, 0.1, 0.15, cx - 0.72, 1.07, cz - 0.24, 0x1f4d38);
  k.box('gold', 0.05, 0.015, 0.02, cx - 0.72, 1.125, cz - 0.24);
  k.add('paint', new THREE.CylinderGeometry(0.055, 0.055, 0.04, 20).rotateX(H).translate(cx + 0.74, 1.077, cz - 0.27), 0xe9d9a0);
  k.box('paint', 0.04, 0.004, 0.13, cx + 0.79, 1.024, cz - 0.2, 0xe9d9a0);
  k.add('paint', new THREE.CylinderGeometry(0.036, 0.03, 0.115, 16).translate(cx + 0.78, 1.077, cz + 0.05), 0xc98a1e);
  k.add('paint', new THREE.CylinderGeometry(0.038, 0.037, 0.028, 16).translate(cx + 0.78, 1.143, cz + 0.05), 0xfff6e0);
  k.add('iron', new THREE.CylinderGeometry(0.055, 0.042, 0.022, 18).translate(cx - 0.76, 1.031, cz + 0.02));
  k.add('paint', rod(0.0075, [cx - 0.79, 1.05, cz + 0.03], [cx - 0.72, 1.043, cz + 0.0], 8), 0x5a3320);
  k.add('lamp', neonLines([[[-0.8, 0], [0.8, 0]]], 0.011), GREEN, at(cx, 0.93, cz + 0.38));
  yield;

  yield* grandstand(k);
  yield* clutter(k, x0, x1);

  // ---- the club's neon, on the casino's back wall behind you: tubes, facing the lot
  const club = at(11, 4.02, -0.2, Math.PI);
  for (const [r, c, dz] of [[0.026, 0xffd0ea, 0.012], [0.04, 0xff2d9a, 0]]) k.add('lamp', neonText('CLUB JACKPOT', { size: 0.62, r, gap: 0.36 }), c, club.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, dz + 0.004)));
  k.add('lamp', neonLines([[[-3.7, 0], [3.7, 0]]], 0.022), 0x36c8ff, club.clone().multiply(new THREE.Matrix4().makeTranslation(0, -0.52, 0)));
  for (const s of [-1, 0, 1]) k.add('glow', new THREE.PlaneGeometry(4.6, 2.6), 0xff2d9a, club.clone().multiply(new THREE.Matrix4().makeTranslation(s * 2.4, 0, -0.03)));
  for (let x = -3.2; x < 3.4; x += 1.28) k.add('iron', rod(0.01, [11 - x, 4.02, -0.2], [11 - x, 4.02, -0.05], 5));
  yield;

  // ---- light: floodlights up on poles, and strings of bulbs down each side of the track
  // (from the counter every pole stands between two signs, never in front of one)
  for (const [x, z] of [[-0.55, -14.6], [8.6, -14.75], [19.75, -14.75], [22.55, -14.6]]) {
    k.add('paint', new THREE.CylinderGeometry(0.05, 0.085, 4.5, 12).translate(x, 2.25, z), STEEL);
    k.box('paint', 0.3, 0.06, 0.3, x, 0.03, z, STEEL);
    const m = at(x, 4.55, z + 0.08, Math.atan2(11 - x, 14), 0.42);
    k.box('paint', 1.02, 0.52, 0.05, 0, 0, -0.05, STEEL, m);
    for (const u of [-0.25, 0.25]) for (const v of [-0.125, 0.125]) {
      k.add('paint', new THREE.CylinderGeometry(0.115, 0.075, 0.13, 16, 1, true).rotateX(H).translate(u, v, 0.02), 0x8d9197, m);
      k.add('bulb', new THREE.SphereGeometry(0.1, 14, 8).scale(1, 1, 0.4).translate(u, v, 0.055), 0xfff2d6, m);
    }
    k.add('glow', new THREE.PlaneGeometry(2.6, 2.2), 0xffdca0, m.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, 0.15)));
  }
  yield;
  // (what each string hangs between. The near one's tied to the grandstand's roof: no pole in your way)
  const roof = LOT.stand;
  const strings = [
    [[0.2, 3.75, -6.05, 1], [6.82, 3.75, -6.05, 1], [roof.x0, 4.36, -5.36], [roof.x1, 4.36, -5.36]],
    // (up over the big screen's name, from the counter: hardly any slack in that one)
    [[0.2, 3.75, -12.8, 1], [9.65, 4.12, -12.8, 1, 0.12], [14.9, 4.12, -12.8, 1], [21.5, 3.75, -12.8, 1]],
  ];
  const n = 8; // (bulbs between one and the next)
  const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.052, 12, 8).scale(1, 1.25, 1), mats.bulb, n * 6);
  bulbs.geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(bulbs.geometry.attributes.position.count * 3).fill(1), 3));
  const warm = [0xffd58a, 0xffc060, 0xffe2b0].map((c) => new THREE.Color(c));
  let i = 0;
  for (const s of strings) {
    for (const [x, y, z, pole] of s) if (pole) k.add('paint', rod(0.028, [x, 0, z], [x, y + 0.12, z], 8), STEEL);
    for (let h = 0; h < 3; h++) {
      const on = (u) => [0, 1, 2].map((c) => s[h][c] + (s[h + 1][c] - s[h][c]) * u - (c === 1 ? Math.sin(u * Math.PI) * (s[h][4] ?? 0.4) : 0));
      for (let j = 0; j < 14; j++) k.add('iron', rod(0.006, on(j / 14), on((j + 1) / 14), 4));
      for (let j = 0; j < n; j++) {
        const [x, y, z] = on((j + 0.5) / n);
        k.add('iron', new THREE.CylinderGeometry(0.018, 0.022, 0.05, 8).translate(x, y - 0.03, z));
        bulbs.setMatrixAt(i, m4.makeTranslation(x, y - 0.1, z));
        bulbs.setColorAt(i, warm[i++ % 3]);
      }
    }
  }
  bulbs.frustumCulled = false;
  scene.add(bulbs);
  yield;

  // all of it, one mesh per finish
  const cast = new Set(['paint', 'planks', 'wood']);
  for (const [key, list] of Object.entries(k.parts)) {
    const one2 = new Kit();
    one2.parts[key] = list;
    const [m] = one2.build(scene, mats);
    m.castShadow = cast.has(key);
    m.receiveShadow = key !== 'lamp' && key !== 'bulb' && key !== 'glow';
    yield;
  }

  // ---- the bits that move: the start gate's bar, and the ribbon (tasty)
  const satin = new THREE.MeshStandardMaterial({ color: 0xff2d55, emissive: 0x500014, roughness: 0.35 });
  const tape = [];
  const L = laneW * LANES + 0.5;
  for (let j = 0; j <= 30; j++) tape.push([((j / 30) - 0.5) * L, 0.75 - Math.sin((j / 30) * Math.PI) * 0.07 + Math.sin(j * 1.9) * 0.006]);
  const band = new THREE.PlaneGeometry(L, 0.075, 30, 1);
  for (let j = 0; j <= 30; j++) for (const r of [0, 1]) band.attributes.position.setXYZ(r * 31 + j, tape[j][0], tape[j][1] + (r ? -0.037 : 0.037), Math.sin(j * 0.8) * 0.02);
  band.computeVertexNormals();
  satin.side = THREE.DoubleSide;
  const ribbon = new THREE.Mesh(band, satin);
  ribbon.position.set(line + 0.02, 0, lanesZ);
  ribbon.rotation.y = H;
  ribbon.castShadow = true;
  scene.add(ribbon);
  yield;
  return { ribbon, mats, screenAt: S, startGate: (lanes) => startGate(lanes, mats) };
}

// ---------- 📺 the big screen's picture ----------
const SW = 800; // its picture, px (it's 4 m of screen, 10 m away)
const SH = 400;
const SANS = 'Inter, "Segoe UI Emoji", system-ui, sans-serif';
const REDRAW = 500; // ms: twice a second at the most, whatever's going on out there
/**
 * What's on the big screen: the big moments, over the commentator's last line, over the tote board.
 * It's a picture on the screen itself, so whatever's nearer you (a goat, the controls card) is in
 * front of it. set() says what's on; it's drawn on the next frame that's due one.
 */
export class BigScreen {
  /** tex: makes a texture of a canvas (goat3d.js) */
  constructor(tex) {
    this.on = { banner: '', win: false, say: '', head: '', rows: [] }; // rows: [{ n, color, name, right, you }]
    this.c = canvas(SW, SH, () => {});
    this.g = this.c.getContext('2d', { willReadFrequently: true });
    this.tex = tex(this.c);
    this.stale = false;
    this.next = 0; // when it may be drawn again (performance.now())
    this.draw();
    lettering().then(() => (this.stale = true)); // (the proper letters might only just have got here)
  }
  /** Up on its frame (where: the frame's own matrix, from buildVenue). */
  hang(scene, where) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(4, 2), new THREE.MeshBasicMaterial({ map: this.tex, toneMapped: false, fog: false }));
    m.matrixAutoUpdate = false;
    m.matrix.copy(where).multiply(new THREE.Matrix4().makeTranslation(0, LOT.screenY, 0));
    scene.add(m);
  }
  set(what) {
    for (const [k, v] of Object.entries(what)) {
      if (JSON.stringify(v) === JSON.stringify(this.on[k])) continue;
      this.on[k] = v;
      this.stale = true;
    }
  }
  /** Every frame: anything new on it? */
  update() {
    const now = performance.now();
    if (!this.stale || now < this.next) return;
    this.next = now + REDRAW;
    this.stale = false;
    this.draw();
  }
  draw() {
    const { g, on } = this;
    g.fillStyle = '#120a10';
    g.fillRect(0, 0, SW, SH);
    if (on.banner) {
      g.shadowColor = 'rgba(184, 240, 122, 0.6)';
      g.shadowBlur = 16;
      fit(g, on.banner, SW / 2, 48, SW - 40, 72, { max: 62, min: 30, weight: 900, font: 'Cinzel, Georgia, serif', color: on.win ? '#ffdf7a' : '#fff4d6', align: 'center', lead: 1.1 });
      g.shadowColor = 'transparent';
      g.shadowBlur = 0;
    }
    if (on.say) {
      g.fillStyle = '#fff8e6';
      g.beginPath();
      g.roundRect(18, 90, SW - 36, 118, 24);
      g.fill();
      fit(g, `🎙️ ${on.say}`, 42, 149, SW - 84, 104, { max: 36, min: 18, weight: 800, color: '#1a1030' });
    }
    g.textBaseline = 'middle';
    g.textAlign = 'left';
    g.font = `800 22px ${SANS}`;
    g.fillStyle = '#b8f07a';
    g.fillText(on.head.toUpperCase(), 20, 232, SW - 40);
    on.rows.forEach((r, i) => {
      const x = i % 2 ? 412 : 20;
      const y = 272 + (i >> 1) * 48;
      const w = 368;
      g.fillStyle = r.color;
      g.beginPath();
      g.roundRect(x, y - 19, 38, 38, 10);
      g.fill();
      g.textAlign = 'center';
      g.font = `800 22px ${SANS}`;
      g.fillStyle = '#111';
      g.fillText(r.n, x + 19, y + 1);
      g.textAlign = 'right';
      g.font = `800 28px ${SANS}`;
      g.fillStyle = '#ffdf7a';
      g.fillText(r.right, x + w, y + 1);
      const room = w - 50 - (r.right ? g.measureText(r.right).width + 14 : 0);
      // (a long name comes down a size, then it's squeezed: all of it's on there)
      g.textAlign = 'left';
      g.font = `800 30px ${SANS}`;
      if (g.measureText(r.name).width > room) g.font = `800 25px ${SANS}`;
      g.fillStyle = r.you ? '#ffd23f' : '#f4f8ee';
      g.fillText(r.name, x + 50, y + 1, room);
    });
    this.tex.needsUpdate = true;
  }
}

/** The start gate for so many lanes: a stall each, the lane's number over it, and the bar in front. */
function startGate(n, mats) {
  const { start, laneW, lanesZ } = LOT;
  const k = new Kit();
  const w = n * laneW;
  const [back, front] = [start - 0.72, start + 0.92];
  for (let i = 0; i <= n; i++) {
    const z = lanesZ + (i - n / 2) * laneW;
    for (const x of [back, front]) k.add('paint', rod(0.026, [x, 0, z], [x, 1.82, z], 10), 0x2e6b3e);
    k.add('paint', rod(0.022, [back, 0.5, z], [front, 0.5, z], 8), WHITE);
    k.add('paint', rod(0.022, [back, 0.86, z], [front, 0.86, z], 8), WHITE);
    k.add('paint', rod(0.02, [back, 1.82, z], [front, 1.82, z], 8), 0x2e6b3e);
  }
  k.box('paint', 0.07, 0.3, w + 0.1, front, 1.95, lanesZ, 0x1d4a2a);
  k.box('paint', 0.05, 0.1, w + 0.1, back, 1.82, lanesZ, 0x1d4a2a);
  for (let i = 0; i < n; i++) k.add('paint', blockText(String(i + 1), { size: 0.2, weight: 0.22, depth: 0.03 }), GOLD, new THREE.Matrix4().makeRotationY(H).setPosition(front + 0.05, 1.95, lanesZ + ((n - 1) / 2 - i) * laneW));
  const [gate] = k.build(new THREE.Group(), mats);
  gate.castShadow = gate.receiveShadow = true;
  const b = new Kit();
  for (let i = 0; i < n * 4; i++) b.add('paint', rod(0.03, [0, 0, (i / (n * 4) - 0.5) * w], [0, 0, ((i + 1) / (n * 4) - 0.5) * w], 10), i % 2 ? RED : WHITE);
  const [bar] = b.build(new THREE.Group(), mats);
  bar.matrixAutoUpdate = true;
  bar.position.set(front + 0.03, 0.72, lanesZ);
  bar.castShadow = true;
  return { gate, bar, down: 0.72, up: 1.74 };
}

// ---------- the grandstand ----------
function* grandstand(k) {
  const { x0, x1, z, back, up, rows, seat } = LOT.stand;
  const w = x1 - x0;
  const cx = (x0 + x1) / 2;
  const end = z + back * (rows - 1) + 0.34; // (its back)
  for (let r = 0; r < rows; r++) {
    const y = r * up;
    const zr = z + r * back;
    // the boards you put your feet on, the riser, and the bench
    if (r) {
      k.box('planks', w, 0.05, back, cx, y - 0.025, zr - 0.36 + 0.02);
      k.box('planks', w, up, 0.03, cx, y - up / 2 - 0.02, zr - 0.36 - back / 2 + 0.03);
    }
    k.box('wood', w - 0.1, 0.045, 0.3, cx, y + seat - 0.022, zr);
    for (let x = x0 + 0.3; x <= x1 - 0.2; x += 1.25) k.box('paint', 0.05, seat - 0.045, 0.22, x, y + (seat - 0.045) / 2, zr, STEEL);
  }
  k.box('planks', w, 0.04, 0.5, cx, (rows - 1) * up - 0.02, end - 0.2);
  yield;
  // its sides and its back: boards on a frame
  const top = (rows - 1) * up + 1.02;
  for (const x of [x0, x1]) {
    for (let r = 1; r < rows; r++) k.box('planks', 0.04, r * up, back, x, (r * up) / 2, z + r * back - 0.34);
    k.add('paint', rod(0.024, [x, 0.98, z - 0.4], [x, 0.98 + (rows - 1) * up, end], 10), GOLD);
    for (let r = 0; r <= rows; r++) {
      const zz = Math.min(end, z - 0.4 + r * back);
      k.add('paint', rod(0.02, [x, Math.max(0, (r - 0.5) * up), zz], [x, 0.98 + ((zz - z + 0.4) / (end - z + 0.4)) * (rows - 1) * up, zz], 8), GOLD);
    }
  }
  k.box('planks', w + 0.04, top, 0.05, cx, top / 2, end);
  k.box('wood', w + 0.12, 0.07, 0.12, cx, top, end);
  yield;
  // the roof: red and white canvas out over their heads, on steel, with a frill
  const [ry0, ry1, rz] = [3.86, 4.42, z - 0.35];
  for (let i = 0; i < 5; i++) {
    const x = x0 + 0.04 + ((w - 0.08) * i) / 4;
    k.add('paint', rod(0.042, [x, 0, end + 0.06], [x, ry0 - 0.03, end + 0.06], 12), STEEL);
    k.add('paint', rod(0.03, [x, ry0 - 0.05, end + 0.06], [x, ry1 - 0.05, rz], 10), STEEL);
    k.add('paint', rod(0.022, [x, ry0 - 0.85, end + 0.05], [x, ry0 + 0.2, end - 1.05], 8), STEEL);
  }
  const strips = 14;
  const pitch = Math.atan2(ry1 - ry0, end - rz);
  const run = Math.hypot(ry1 - ry0, end - rz) + 0.12;
  for (let i = 0; i < strips; i++) {
    const s = (w + 0.3) / strips;
    const x = x0 - 0.15 + (i + 0.5) * s;
    const c = i % 2 ? WHITE : RED;
    const sheet = new THREE.BoxGeometry(s, 0.02, run);
    k.add('paint', sheet, c, new THREE.Matrix4().makeRotationX(pitch).setPosition(x, (ry0 + ry1) / 2, (end + rz) / 2));
    // the frill, front and back
    for (const [zz, yy, d] of [[rz - 0.07, ry1 - 0.12, 0.012], [end + 0.09, ry0 - 0.14, 0.012]]) {
      k.box('paint', s, 0.2, d, x, yy, zz, c);
      k.add('paint', new THREE.CylinderGeometry(s / 2, s / 2, d, 12, 1, false, 0, Math.PI).rotateX(H).rotateZ(-H).translate(x, yy - 0.1, zz), c);
    }
  }
  yield;
  // its name, on the side you walk up to
  k.box('paint', 3.7, 0.62, 0.05, cx, 2.92, end + 0.12, 0x1a0f2c);
  for (const y of [-0.32, 0.32]) k.box('paint', 3.76, 0.04, 0.08, cx, 2.92 + y, end + 0.12, GOLD);
  k.add('paint', blockText('GOAT DERBY', { size: 0.34, weight: 0.21, depth: 0.05, gap: 0.36 }), 0xe6ffc4, at(cx, 2.92, end + 0.165));
  // bunting under the roof
  const flags = [RED, GOLD, 0x2d5aa8, WHITE, 0x2e8b3e];
  for (let i = 0; i < 26; i++) {
    const u = (i + 0.5) / 26;
    const y = ry1 - 0.38 - Math.sin(u * Math.PI * 2) ** 2 * 0.14;
    k.add('paint', new THREE.CylinderGeometry(0.075, 0.075, 0.006, 3).rotateX(H).scale(1, 1.3, 1).translate(x0 + u * w, y, rz + 0.02), flags[i % 5]);
  }
  yield;
}

// ---------- what's been left lying about ----------
function* clutter(k, x0, x1) {
  // dumpsters, the right side of the track to put them (the wrong side of the lot)
  for (const [x, c, lid] of [[-0.05, 0x2e6b3e, 0x1b4527], [1.75, 0x2b5877, 0x193a52]]) {
    const z = -14.4;
    const g = new THREE.BoxGeometry(1.56, 0.86, 0.86);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) if (p.getY(i) < 0) p.setX(i, p.getX(i) * 0.9), p.setZ(i, p.getZ(i) * 0.8);
    g.computeVertexNormals();
    k.add('paint', g.translate(x, 0.6, z), c);
    k.box('paint', 1.66, 0.07, 0.96, x, 1.05, z, c);
    for (const s of [-1, 1]) {
      k.add('paint', new THREE.BoxGeometry(0.76, 0.05, 0.98).rotateX(-0.09).translate(x + s * 0.4, 1.13, z), lid);
      k.box('paint', 0.1, 0.16, 0.5, x + s * 0.83, 0.82, z, STEEL);
      for (const zz of [-0.3, 0.3]) k.add('iron', new THREE.CylinderGeometry(0.075, 0.075, 0.05, 14).rotateZ(H).translate(x + s * 0.6, 0.075, z + zz));
    }
    for (let i = -2; i <= 2; i++) k.box('paint', 0.05, 0.74, 0.04, x + i * 0.32, 0.62, z + 0.41, lid);
  }
  yield;
  // hay for the athletes: tied up tight, bristling
  const bale = (x, y, z, ry, c) => {
    const g = new THREE.BoxGeometry(1.0, 0.46, 0.5, 10, 5, 5);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const [a, b, d] = [p.getX(i), p.getY(i), p.getZ(i)];
      const n = Math.sin(a * 41 + b * 23) * Math.cos(d * 37 - b * 31 + a * 11);
      const tie = 1 - 0.045 * Math.exp(-((Math.abs(a) - 0.24) ** 2) * 700);
      p.setXYZ(i, a * (1 + n * 0.014), b * (1 + n * 0.035) * tie, d * (1 + n * 0.035) * tie);
    }
    g.computeVertexNormals();
    const m = at(x, y + 0.24, z, ry);
    k.add('paint', g, c, m);
    for (const s of [-0.24, 0.24]) k.add('paint', neonLines([[[-0.245, -0.222], [0.245, -0.222], [0.245, 0.222], [-0.245, 0.222], [-0.245, -0.222]]], 0.006).rotateY(H).translate(s, 0, 0), 0xb0381f, m);
    for (let i = 0; i < 26; i++) {
      const u = (i * 0.618) % 1;
      const v = (i * 0.377) % 1;
      const f = i % 3 ? [u - 0.5, 0.23, v * 0.5 - 0.25] : [u - 0.5, v * 0.44 - 0.22, 0.25];
      k.add('paint', rod(0.0035, f, [f[0] + (v - 0.5) * 0.12, f[1] + 0.03 + u * 0.03, f[2] + (u - 0.4) * 0.1], 3), 0xe2c37a, m);
    }
  };
  bale(20.9, 0, -14.35, 0.1, STRAW);
  bale(22.0, 0, -14.3, -0.2, 0xbf9740);
  yield;
  bale(21.4, 0.47, -14.36, 0.06, 0xd2ad55);
  bale(9.35, 0, -14.45, 0.15, STRAW);
  yield;
  // boards along the back, and what the sponsors paid for
  for (const [a, b] of [[2.75, 9.9], [15.1, 20.2]]) {
    k.box('planks', b - a, 2.0, 0.06, (a + b) / 2, 1.0, -14.86);
    k.box('wood', b - a + 0.06, 0.08, 0.12, (a + b) / 2, 2.02, -14.86);
  }
  for (const [text, x, w, c, ink] of [["DAVE'S KEBAB", 6.3, 3.5, 0x1f4d38, 0xffe9b0], ['NO REFUNDS', 17.6, 3.0, 0xe9e2cd, 0xa01422]]) {
    k.box('paint', w, 0.6, 0.05, x, 2.42, -14.84, c);
    k.add('paint', blockText(text, { size: 0.27, weight: 0.2, depth: 0.04, gap: 0.36 }), ink, at(x, 2.42, -14.8));
    for (const s of [-1, 1]) k.add('paint', rod(0.02, [x + s * w * 0.42, 1.95, -14.9], [x + s * w * 0.42, 2.7, -14.9], 6), STEEL);
  }
  // (cones, because it's still a parking lot, whatever anybody says)
  for (const [x, z] of [[14.6, -0.8], [9.6, -0.7], [0.4, -2.2]]) {
    k.box('paint', 0.3, 0.03, 0.3, x, 0.015, z, 0xd8531a);
    k.add('paint', new THREE.CylinderGeometry(0.025, 0.105, 0.42, 16).translate(x, 0.24, z), 0xe8601f);
    k.add('paint', new THREE.CylinderGeometry(0.0555, 0.0745, 0.1, 16).scale(1.03, 1, 1.03).translate(x, 0.27, z), WHITE);
  }
  yield;
}

// ---------- 💨 dust, and confetti ----------
const PUFFS = 560; // (dust…
const PAPER = 380; // …and confetti, each with room of its own: the dust never eats the party)
const ALL = PUFFS + PAPER;
const DUST = [0.78, 0.66, 0.5]; // (a good deal paler than the track: it's the dry stuff that flies)
/** Everything that floats: hoof dust while they run, confetti when somebody wins. One draw. */
export class Dust {
  constructor(parent) {
    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(ALL * 3).fill(-50);
    this.col = new Float32Array(ALL * 4);
    this.size = new Float32Array(ALL * 2); // (how big; and a bit of paper's turn, 0 for dust)
    this.list = Array.from({ length: ALL }, () => ({ life: 0 }));
    this.next = 0;
    this.nextPaper = 0;
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('big', new THREE.BufferAttribute(this.size, 2).setUsage(THREE.DynamicDrawUsage));
    // a soft round lump, a bit uneven
    const N = 32;
    const d = new Uint8Array(N * N * 4);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const [u, v] = [(x + 0.5) / N - 0.5, (y + 0.5) / N - 0.5];
      const r = Math.hypot(u, v) * 2 + Math.sin(Math.atan2(v, u) * 5) * 0.06;
      d.set([255, 255, 255, 255 * Math.max(0, 1 - r) ** 1.2], (y * N + x) * 4);
    }
    const map = new THREE.DataTexture(d, N, N);
    map.magFilter = THREE.LinearFilter;
    map.needsUpdate = true;
    const m = new THREE.PointsMaterial({ map, size: 1, vertexColors: true, transparent: true, depthWrite: false });
    m.onBeforeCompile = (s) => {
      // (each its own size, in metres, however big the room's been drawn and however wide your eyes
      // are: three leaves the lens out of it, and they all came out little more than half the size)
      s.vertexShader = s.vertexShader
        .replace('uniform float size;', 'uniform float size;\nattribute vec2 big;\nvarying float vTurn;')
        .replace('gl_PointSize = size;', `vTurn = big.y;
	float across = big.x * length(modelViewMatrix[0].xyz);
	gl_PointSize = size * across * projectionMatrix[1][1];
	// (a puff's round, not a plate: its near side's in front of the bit of ground it's sat on)
	vec4 front = projectionMatrix * (mvPosition + vec4(0.0, 0.0, across * 0.25, 0.0));
	if (big.y == 0.0 && front.w > 0.0) gl_Position.z = front.z / front.w * gl_Position.w;`);
      // (confetti's paper: square corners, and it flashes as it tumbles)
      s.fragmentShader = s.fragmentShader
        .replace('uniform float opacity;', 'uniform float opacity;\nvarying float vTurn;')
        .replace('#include <map_particle_fragment>', `if (vTurn > 0.0) {
  float tilt = abs(cos(vTurn * 1.7));
  vec2 p = gl_PointCoord - 0.5;
  p = vec2(p.x * cos(vTurn) - p.y * sin(vTurn), p.x * sin(vTurn) + p.y * cos(vTurn));
  if (abs(p.x) > 0.36 || abs(p.y) > 0.08 + 0.24 * tilt) discard;
  diffuseColor.rgb *= 0.6 + 0.5 * tilt;
} else {
#include <map_particle_fragment>
}`);
    };
    m.customProgramCacheKey = () => 'derby dust';
    this.points = new THREE.Points(g, m);
    this.points.frustumCulled = false;
    this.points.raycast = () => {};
    this.points.renderOrder = 3;
    parent.add(this.points);
    this.busy = false;
  }
  puff(x, y, z, o) {
    const i = o.turn ? PUFFS + (this.nextPaper = (this.nextPaper + 1) % PAPER) : (this.next = (this.next + 1) % PUFFS);
    const p = this.list[i];
    Object.assign(p, { x, y, z, vx: 0, vy: 0, vz: 0, fall: 0, drag: 2.2, from: 0.1, to: 0.5, alpha: 0.3, c: DUST, turn: 0, spin: 0, ...o });
    p.life = p.full = o.life;
    this.busy = true;
  }
  /** A hoof coming down at x, z. hard: a skid, a stumble, a pair of horns: up it all goes. */
  hoof(x, z, hard = false) {
    const r = Math.random;
    const n = !hard ? 1 : document.body.classList.contains('reduce-motion') ? 4 : 16;
    for (let i = 0; i < n; i++) {
      const k = 0.86 + r() * 0.22;
      const a = r() * 6.28;
      const out = hard ? 0.5 + r() * 1.3 : 0;
      // (low, and behind it: the number on its side is what you've got money on)
      this.puff(x + (r() - 0.5) * 0.2, 0.07, z + (r() - 0.5) * 0.26, {
        vx: -0.25 - r() * 0.45 + Math.cos(a) * out,
        vy: 0.2 + r() * (hard ? 0.95 : 0.35),
        vz: (r() - 0.5) * 0.3 + Math.sin(a) * out * 0.6,
        from: hard ? 0.26 : 0.2,
        to: (hard ? 0.76 : 0.6) + r() * 0.36,
        alpha: hard ? 0.68 : 0.56,
        life: 1.2 + r() * (hard ? 1.1 : 0.8),
        c: DUST.map((v) => v * k),
      });
    }
  }
  /** Confetti off the gantry: over the line, over the goats, and a good bit of it your way. */
  party() {
    const cs = [[1, 0.06, 0.12], [1, 0.62, 0.05], [0.12, 0.5, 1], [1, 1, 0.94], [0.3, 0.85, 0.2], [1, 0.25, 0.65]];
    const r = Math.random;
    for (let i = 0; i < PAPER; i++)
      this.puff(LOT.finish + (r() - 0.6) * 0.8, 2.6 + r() * 0.9, LOT.lanesZ + (r() - 0.5) * 6, { vx: -r() * 3.4, vy: 0.4 + r() * 2.2, vz: (r() - 0.4) * 1.8, fall: 1.6, drag: 0.8, from: 0.15 + r() * 0.07, to: 0.17, alpha: 6, life: 3.2 + r() * 2.2, c: cs[i % 6], turn: 0.1 + r() * 6, spin: 3 + r() * 6 });
  }
  update(dt) {
    if (!this.busy) return;
    this.busy = false;
    for (let i = 0; i < ALL; i++) {
      const p = this.list[i];
      if (p.life <= 0) {
        if (this.size[i * 2]) (this.size[i * 2] = 0), (this.pos[i * 3 + 1] = -50), (this.col[i * 4 + 3] = 0);
        continue;
      }
      this.busy = true;
      p.life -= dt;
      const u = 1 - Math.max(0, p.life) / p.full;
      const slow = Math.exp(-dt * p.drag);
      p.vx *= slow;
      p.vz *= slow;
      p.vy = p.vy * slow - p.fall * dt;
      p.x += p.vx * dt;
      p.y = Math.max(0.035, p.y + p.vy * dt);
      p.z += p.vz * dt;
      if (p.turn) p.y > 0.035 ? (p.turn += p.spin * dt) : (p.vx = p.vz = 0); // (down: that's where it stays)
      const big = p.from + (p.to - p.from) * Math.sqrt(u);
      this.pos.set([p.x, p.turn ? p.y : Math.max(p.y, big * 0.32), p.z], i * 3); // (it sits on the track, not in it)
      this.size[i * 2] = big;
      this.size[i * 2 + 1] = p.turn;
      this.col.set([...p.c, Math.min(1, p.alpha * (1 - u) * Math.min(1, u * 9 + 0.3))], i * 4);
    }
    for (const a of ['position', 'color', 'big']) this.points.geometry.attributes[a].needsUpdate = true;
  }
}

/** The dark under a goat: a soft blob on the dirt for each of them, all in one draw. */
export class Shade {
  constructor(parent, n) {
    const N = 32;
    const d = new Uint8Array(N * N * 4);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const r = Math.min(1, Math.max(0, Math.hypot((x + 0.5) / N - 0.5, (y + 0.5) / N - 0.5) * 2.5 - 0.25));
      d[(y * N + x) * 4 + 3] = 255 * (1 - r * r * (3 - 2 * r));
    }
    const map = new THREE.DataTexture(d, N, N);
    map.magFilter = THREE.LinearFilter;
    map.needsUpdate = true;
    this.how = new Float32Array(n * 4); // (black, and how much of it)
    const g = new THREE.PlaneGeometry(1, 1).rotateX(-H);
    g.setAttribute('color', new THREE.InstancedBufferAttribute(this.how, 4).setUsage(THREE.DynamicDrawUsage));
    this.mesh = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ map, vertexColors: true, transparent: true, depthWrite: false, fog: false }), n);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.raycast = () => {};
    this.mesh.renderOrder = 1; // (on the dirt, under the dust)
    this.mesh.count = 0;
    parent.add(this.mesh);
    this.m = new THREE.Matrix4();
  }
  /** Goat i's at x, z, turned yaw, `up` off the ground: the higher, the fainter and the wider. */
  set(i, x, z, yaw, up) {
    const k = 1 + up * 1.6;
    this.m.makeRotationY(yaw).scale(new THREE.Vector3(1.32 * k, 1, 0.66 * k)).setPosition(x, TRACK_Y + 0.013, z);
    this.mesh.setMatrixAt(i, this.m);
    this.how[i * 4 + 3] = 0.8 * Math.max(0.3, 1 - up * 6);
  }
  /** So many of them, as they were just put. */
  done(n) {
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.geometry.attributes.color.needsUpdate = true;
  }
}
