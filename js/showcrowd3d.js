// 👏 The studio audience: real people (body3d.js) in real seats, and there are fifty-odd of them for
// about what it costs to draw a dozen. They clap when the APPLAUSE sign says so, jump up when you win,
// gasp when the wheel's cruel, laugh at the goat, hold signs, eat popcorn, and look at whatever's going on.
//
// Fourteen of them get dressed. Everything an audience does (CLIPS) is acted out once by one man and one
// woman, and written down bone by bone in a picture. After that the graphics card does all the moving:
// everybody only says which bit of the picture they're at, and which way they're looking.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildAvatar, disposeAvatar } from './avatar.js';
import { ready, settle, stillMaterial, EYE, SOLE } from './body3d.js';
import { blockText } from './letters3d.js';
import { pad } from './showkit3d.js';

const TAU = Math.PI * 2;
const sin = Math.sin;
const calm = () => document.body.classList.contains('reduce-motion');
const smooth = (k) => k * k * (3 - 2 * k);

/** The studio's units to one of a person's own (its eyes are 2.9 up, and so are yours). */
export const PERSON = 2.9 / (EYE + SOLE);
export const SEAT_H = 0.87; // how high the seats are, in the studio's units
const HIPS = 0.23; // (somebody's middle over what they're sat on, in their own units)
const SAT = SEAT_H / PERSON + HIPS; // their middle over the floor, sat down…
const UP = SOLE - SAT; // …and how much further up it is once they're on their feet

// ---------- 🎭 everything an audience does ----------
const hand = (arm, at, point, palm, how = 'relax', elbow = null) => Object.assign(arm, { at, point, palm, hand2: how, elbow });
const both = (a, fn) => [[a.armL, -1], [a.armR, 1]].forEach(([arm, s]) => fn(arm, s));
/** A board held by its two bottom corners: its middle at y, z, leant back by tilt. (SIGN_AT: where it is in their hands.) */
const board = (a, y, z, tilt, roll = 0) => {
  const up = [-sin(roll), Math.cos(tilt) * Math.cos(roll), -sin(tilt)];
  const across = [Math.cos(roll), sin(roll), 0];
  both(a, (arm, s) => hand(arm, [across[0] * s * 0.5 + up[0] * -0.24, y + across[1] * s * 0.5 + up[1] * -0.24, z + up[2] * -0.24], up, across.map((v) => -v * s), 'grip', [0.6, -1, -0.2]));
};
// n frames over dur seconds, round and round (u: 0…1, how far through). stand: up out of the seat
export const CLIPS = {
  lap: { n: 12, dur: 5, pose: (a, u) => { a.head.rotation.z = sin(u * TAU) * 0.04; a.body.rotation.x = 0.02 + sin(u * TAU) * 0.012; } },
  fold: { n: 10, dur: 4.4, pose: (a, u) => {
    a.body.rotation.x = -0.05 + sin(u * TAU) * 0.012;
    hand(a.armL, [0.2, 0.74, 0.34], [1, 0.12, 0.05], [0, -0.35, -1], 'relax', [0.7, -1, 0.1]);
    hand(a.armR, [-0.16, 0.86, 0.42], [-1, 0.1, -0.1], [0, -0.35, -1], 'relax', [0.7, -1, 0.1]);
    a.head.rotation.z = -0.06;
  } },
  chin: { n: 10, dur: 4.8, pose: (a, u) => {
    a.body.rotation.x = 0.2 + sin(u * TAU) * 0.015;
    a.head.rotation.set(-0.12, 0, 0.07);
    hand(a.armR, [0.13, 1.24, 0.64], [-0.5, 0.75, -0.3], [-0.5, 0, -1], 'fist', [0.2, -1, 0.3]);
    hand(a.armL, [0.12, 0.56, 0.5], [1, 0, 0.1], [0, -1, 0], 'relax', [0.8, -0.6, 0]);
  } },
  // the wheel's nearly there: on the edge of their seats
  tense: { n: 8, dur: 0.9, pose: (a, u) => {
    a.body.rotation.x = 0.3;
    a.head.rotation.x = -0.24 + sin(u * TAU) * 0.012;
    both(a, (arm, s) => hand(arm, [s * 0.05, 1.12 + sin(u * TAU) * 0.012, 0.72], [-s * 0.3, 0.9, 0.1], [-s, 0, -0.3], 'fist', [0.6, -1, 0.1]));
  } },
  clap: { n: 8, dur: 0.44, pose: (a, u) => {
    const open = 0.5 - 0.5 * Math.cos(u * TAU);
    a.body.rotation.x = 0.05 + open * 0.015;
    both(a, (arm, s) => hand(arm, [s * (0.05 + 0.2 * open), 0.98 + (s > 0 ? 0.03 : -0.02), 0.62], [-s * (0.25 - open * 0.2), 0.62, 0.66], [-s, 0.1, -0.1], 'flat', [0.8, -1, -0.2]));
  } },
  laugh: { n: 12, dur: 1.1, pose: (a, u) => {
    const k = sin(u * TAU);
    a.body.rotation.x = 0.06 + 0.13 * k;
    a.body.position.y = Math.abs(sin(u * TAU * 2)) * 0.03;
    a.head.rotation.x = -0.26 + 0.14 * k + sin(u * TAU * 3) * 0.03;
    a.head.rotation.z = 0.06;
    hand(a.armL, [0.02, 0.64, 0.42], [1, 0.1, 0.1], [0, 0, -1], 'relax', [0.9, -0.8, 0]); // (it hurts)
    hand(a.armR, [0.27, 0.52 + Math.max(0, k) * 0.3, 0.75], [-0.1, 0, 1], [0, -1, 0], 'flat', [0.8, -0.4, -0.4]); // (a knee, slapped)
  } },
  gasp: { n: 6, dur: 0.7, pose: (a, u) => {
    a.body.rotation.x = -0.1 + sin(u * TAU) * 0.01;
    a.head.rotation.x = -0.05 + sin(u * TAU) * 0.012;
    both(a, (arm, s) => hand(arm, [s * 0.27, 1.5, 0.27], [-s * 0.25, 1, -0.15], [-s, -0.1, -0.35], 'flat', [0.75, -0.8, 0.3]));
  } },
  boo: { n: 10, dur: 0.9, pose: (a, u) => {
    a.body.rotation.x = 0.16;
    a.head.rotation.set(-0.1, sin(u * TAU) * 0.13, 0);
    hand(a.armR, [0.5, 1.12 + sin(u * TAU) * 0.1, 0.78], [-0.85, 0, 0.5], [0.3, 0, 1], 'thumb', [0.9, -0.6, 0]);
    hand(a.armL, [-0.17, 1.4, 0.5], [0.2, 0.95, 0.15], [1, -0.1, -0.3], 'flat', [0.9, -0.5, 0.2]);
  } },
  cheer: { n: 12, dur: 0.62, stand: true, pose: (a, u) => {
    const k = Math.abs(sin(u * Math.PI));
    a.body.position.y = k * 0.1;
    a.body.rotation.x = -0.06;
    a.head.rotation.x = -0.16;
    both(a, (arm, s) => hand(arm, [s * (0.46 - k * 0.06), 2.3 + k * 0.26, 0.18], [-s * 0.1, 1, 0.05], [-s * 0.3, 0, 1], 'fist', [1, 0, 0.1]));
  } },
  ovation: { n: 8, dur: 0.4, stand: true, pose: (a, u) => {
    const open = 0.5 - 0.5 * Math.cos(u * TAU);
    a.body.position.y = open * 0.025;
    a.body.rotation.x = 0.03;
    both(a, (arm, s) => hand(arm, [s * (0.05 + 0.24 * open), 1.5 + (s > 0 ? 0.03 : -0.02), 0.62], [-s * (0.2 - open * 0.15), 0.9, 0.35], [-s, 0.1, -0.1], 'flat', [0.9, -0.8, 0]));
  } },
  signSit: { n: 8, dur: 4, pose: (a, u) => board(a, 0.86 + sin(u * TAU) * 0.012, 0.74, 0.25) },
  signUp: { n: 10, dur: 0.8, stand: true, pose: (a, u) => {
    a.body.position.y = Math.abs(sin(u * Math.PI)) * 0.07;
    a.head.rotation.x = -0.05;
    board(a, 2.52 + a.body.position.y, 0.3, 0.05, sin(u * TAU) * 0.09);
  } },
  foamSit: { n: 8, dur: 4, pose: (a, u) => hand(a.armR, [0.36, 0.6, 0.72], [-0.1, 0.55 + sin(u * TAU) * 0.03, 0.8], [0, -0.8, 0.55], 'fist', [0.5, -1, -0.3]) },
  foamUp: { n: 12, dur: 0.9, stand: true, pose: (a, u) => {
    a.body.position.y = Math.abs(sin(u * TAU)) * 0.06;
    a.head.rotation.x = -0.12;
    const w = sin(u * TAU);
    hand(a.armR, [0.46 + w * 0.16, 2.2, 0.25], [w * 0.45, 1, 0.1], [0, 0, 1], 'fist', [1, 0, 0]);
    hand(a.armL, [-0.46, 1.4 + Math.abs(w) * 0.12, 0.5], [0, 1, 0.2], [1, 0, 0], 'fist', [0.9, -0.8, 0]);
  } },
  snack: { n: 16, dur: 3.4, pose: (a, u) => {
    // out of the tub, into the mouth, eyes on the wheel
    const k = u < 0.25 ? 0 : u < 0.45 ? smooth((u - 0.25) / 0.2) : u < 0.65 ? 1 : 1 - smooth((u - 0.65) / 0.35);
    tub(a, 0.62, 0.56);
    hand(a.armR, [0.02 + 0.06 * k, 0.95 + 0.52 * k, 0.56 - 0.1 * k], [-0.5, -0.8 + 1.4 * k, 0.1 - 0.3 * k], [-0.2, -0.4, -1], 'grip', [0.8, -0.7, 0]);
  } },
  snackUp: { n: 10, dur: 0.7, pose: (a, u) => {
    a.body.position.y = Math.abs(sin(u * TAU)) * 0.04;
    tub(a, 0.72, 0.56);
    hand(a.armR, [0.5, 2.0 + Math.abs(sin(u * TAU)) * 0.2, 0.2], [0, 1, 0], [-0.3, 0, 1], 'fist', [1, 0, 0]);
  } },
};
const tub = (a, y, z) => hand(a.armL, [-0.2, y, z], [0.75, 0, 0.65], [0.6, 0, -0.8], 'grip', [0.7, -1, -0.2]);
let FRAMES = 0;
for (const c of Object.values(CLIPS)) (c.at = FRAMES), (FRAMES += c.n);

// what each of them does about it, whatever they've got in their hands
const DO = {
  plain: { watch: ['lap', 'fold', 'chin', 'lap'], tense: ['tense', 'chin', 'tense'], clap: ['clap'], cheer: ['cheer', 'ovation', 'cheer'], laugh: ['laugh', 'laugh', 'clap'], gasp: ['gasp', 'gasp', 'tense'], boo: ['boo', 'fold', 'boo', 'gasp'] },
  sign: { watch: ['signSit'], cheer: ['signUp'], clap: ['signUp', 'signSit'] },
  foam: { watch: ['foamSit'], cheer: ['foamUp'], clap: ['foamUp'], laugh: ['foamSit'] },
  snack: { watch: ['snack'], cheer: ['snackUp'], clap: ['snackUp', 'snack'] },
};

// ---------- 🧍 who came ----------
// (what's this blue is whatever top they like, what's this pink is their trousers: see dress())
const TOP = '#00ffff';
const LEG = '#ff00ff';
const CAST = [
  { sex: 'f', skin: '#f1c27d', hair: 'long', hairColor: '#b5651d', top: 'tshirt', shirt: TOP, pants: LEG, shoes: '#f4f4f4' },
  { sex: 'm', skin: '#e0ac69', hair: 'short', hairColor: '#1c120c', facial: 'stubble', top: 'tshirt', shirt: TOP, pants: LEG, shoes: '#8a5a2b', build: 'regular' },
  { sex: 'f', skin: '#5c3a1e', hair: 'afro', hairColor: '#1c120c', top: 'leather', shirt: TOP, pants: LEG, shoes: '#0a0a0a' },
  { sex: 'm', skin: '#8d5524', hair: 'buzz', hairColor: '#1c120c', facial: 'goatee', top: 'hawaiian', pants: LEG, shoes: '#8a5a2b', build: 'big' },
  { sex: 'f', skin: '#ffdbac', hair: 'bun', hairColor: '#d9d9d9', top: 'tshirt', shirt: TOP, pants: LEG, shoes: '#c0182a', build: 'big' },
  { sex: 'm', skin: '#ffdbac', hair: 'bald', facial: 'mustache', hairColor: '#d9d9d9', top: 'tux', pants: '#1f1f24', shoes: '#0a0a0a', build: 'regular' },
  { sex: 'f', skin: '#c68642', hair: 'ponytail', hairColor: '#1c120c', top: 'tank', shirt: TOP, pants: LEG, shoes: '#f4f4f4' },
  { sex: 'm', skin: '#f1c27d', hair: 'long', hairColor: '#6b4423', facial: 'beard', top: 'hoodie', pants: LEG, shoes: '#f4f4f4', hat: 'beanie', build: 'big' },
  { sex: 'f', skin: '#ffdbac', hair: 'short', hairColor: '#e8c46a', top: 'hoodie', pants: LEG, shoes: '#f4f4f4' },
  { sex: 'm', skin: '#c68642', hair: 'short', hairColor: '#1c120c', facial: 'mustache', top: 'tshirt', shirt: TOP, pants: LEG, shoes: '#f4f4f4', hat: 'cap', build: 'slim' },
  { sex: 'f', skin: '#e0ac69', hair: 'long', hairColor: '#1c120c', top: 'sequin', pants: LEG, shoes: '#e8c35a' },
  { sex: 'm', skin: '#5c3a1e', hair: 'afro', hairColor: '#1c120c', facial: 'none', top: 'tshirt', shirt: TOP, pants: LEG, shoes: '#c0182a', build: 'slim' },
  { sex: 'f', skin: '#8d5524', hair: 'long', hairColor: '#6b2a1a', top: 'tshirt', shirt: TOP, pants: LEG, shoes: '#8a5a2b', build: 'regular' },
  { sex: 'm', skin: '#f1c27d', hair: 'spiky', hairColor: '#e8c46a', facial: 'none', top: 'leather', shirt: TOP, pants: LEG, shoes: '#0a0a0a', build: 'regular' },
];
const TOPS = ['#c0182a', '#f2efe6', '#2d5aa8', '#e0a81c', '#2e8b3e', '#33333a', '#e2701e', '#6a3a9a', '#18a0a0', '#d8588e', '#7fb0dc', '#8b1c2c'];
const LEGS = ['#2f4a78', '#1f1f24', '#7a5a3a', '#c9b28a', '#46566a', '#3a3f34', '#5b7fb0'];
// the signs they made at home: [board, paint, a line each]
const SIGNS = [
  ['#ffd23f', '#3a1004', 'SPIN', 'IT!'],
  ['#ff2d9a', '#fff4d6', 'I LOVE', 'CHIP'],
  ['#fff4d6', '#c0182a', 'HI', 'MOM'],
  ['#2de0ff', '#10204a', 'WIN A', 'GOAT'],
  ['#7bc96f', '#10260c', 'GO', 'DAVE 2'],
  ['#8a4bff', '#ffd23f', 'BIG', 'MONEY'],
];

const PLAIN = [0.984, 0.06]; // (a bit of the people's picture with nothing on it)
/** The bits in their hands, in the same cloth as they are: a geometry in its own colour. */
function dyed(g, color, rough = 0.7, metal = 0) {
  const c = new THREE.Color(color);
  const n = g.attributes.position.count;
  const col = new Float32Array(n * 3);
  const uv = new Float32Array(n * 2);
  const fin = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) c.toArray(col, i * 3), uv.set(PLAIN, i * 2), fin.set([rough * 255, metal * 255, 0, 0], i * 4);
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', g.attributes.position);
  out.setAttribute('normal', g.attributes.normal);
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  out.setAttribute('finish', new THREE.BufferAttribute(fin, 4, true));
  out.setIndex([...g.index.array]);
  return out;
}
const SIGN = { w: 1.2, h: 0.78, d: 0.05 };
const PROPS = {
  sign: { clip: 'signSit', bone: 'hand_r', arm: 'armL', make: (i) => {
    const [paint, ink, ...lines] = SIGNS[i % SIGNS.length];
    const words = lines.map((l, k) => {
      const g = blockText(l, { size: 0.24, weight: 0.21, depth: 0.05, gap: 0.3 });
      g.computeBoundingBox();
      const w = g.boundingBox.max.x - g.boundingBox.min.x;
      if (w > SIGN.w - 0.14) g.scale((SIGN.w - 0.14) / w, 1, 1);
      return dyed(g.translate(0, 0.16 - k * 0.32, SIGN.d / 2 + 0.02), ink, 0.45);
    });
    // (its middle is where board() says it is)
    const M = new THREE.Matrix4().makeRotationX(-0.25).setPosition(0, 0.86, 0.74);
    return [dyed(pad(SIGN.w, SIGN.h, SIGN.d, 0.02), paint, 0.85), ...words].map((g) => g.applyMatrix4(M));
  } },
  foam: { clip: 'foamSit', bone: 'hand_l', arm: 'armR', make: (i) => {
    const c = ['#ffd23f', '#ff2d9a', '#2de0ff'][i % 3];
    const M = new THREE.Matrix4().makeBasis(new THREE.Vector3(1, 0, 0), new THREE.Vector3(-0.1, 0.55, 0.8).normalize(), new THREE.Vector3(1, 0, 0).cross(new THREE.Vector3(-0.1, 0.55, 0.8).normalize())).setPosition(0.36, 0.6, 0.72);
    return [
      dyed(pad(0.48, 0.44, 0.22, 0.09).translate(0, 0.06, 0), c, 0.95), // the palm
      dyed(pad(0.19, 0.74, 0.18, 0.08).translate(-0.14, 0.5, 0), c, 0.95), // the finger
      dyed(pad(0.16, 0.3, 0.16, 0.07).rotateZ(0.75).translate(-0.32, 0.12, 0), c, 0.95), // the thumb
      ...[0.02, 0.15].map((x) => dyed(pad(0.15, 0.2, 0.2, 0.07).translate(x, 0.27, 0.04), c, 0.95)), // knuckles
      dyed(blockText('1', { size: 0.24, weight: 0.24, depth: 0.04 }).translate(0.02, 0.05, 0.12), '#10204a', 0.6),
    ].map((g) => g.applyMatrix4(M));
  } },
  snack: { clip: 'snack', bone: 'hand_r', arm: 'armL', make: () => {
    const out = [];
    for (let i = 0; i < 12; i++) out.push(dyed(new THREE.CylinderGeometry(0.2, 0.15, 0.36, 2, 1, true, (i / 12) * TAU, TAU / 12), i % 2 ? '#f4f0e6' : '#c0182a', 0.6));
    out.push(dyed(new THREE.CylinderGeometry(0.15, 0.15, 0.02, 12), '#f4f0e6').translate(0, -0.17, 0));
    let s = 7;
    const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 26; i++) {
      const a = r() * TAU;
      const d = Math.sqrt(r()) * 0.17;
      out.push(dyed(new THREE.SphereGeometry(0.035 + r() * 0.02, 6, 4), i % 3 ? '#fff0c0' : '#ffd98a', 0.9).translate(Math.cos(a) * d, 0.17 + (0.17 - d) * 0.45 * r(), Math.sin(a) * d));
    }
    return out.map((g) => g.translate(-0.02, 0.68, 0.7));
  } },
};

// ---------- 📸 the picture with everybody's moves in it ----------
const LIB = { m: null, f: null }; // each body's: { moves (the picture), neck, J, mat, held: { prop: the hand's matrix, inside out } }
const looks = []; // CAST, dressed, twice: [close up, from across the room], each { geo's attributes, sex }
const props = new Map(); // 'sign2f' → attributes

const relax = (a) => {
  for (const arm of [a.armL, a.armR]) {
    arm.at = arm.point = arm.palm = arm.elbow = arm.reach = arm.touch = arm.twist = arm.hand2 = null;
    arm.g.rotation.set(0, 0, 0);
  }
  a.body.position.set(0, 0, 0);
  a.body.rotation.set(0, 0, 0);
  a.head.rotation.set(0, 0, 0);
};
/** One clip, u of the way through, on a real puppet. */
export function act(a, clip, u) {
  relax(a);
  a.legs.forEach((l, i) => l.rotation.set(clip.stand ? 0 : -1.35, 0, clip.stand ? (i ? 1 : -1) * 0.04 : 0));
  a.person.rate = 0;
  a.person.off = 0.4;
  clip.pose(a, u);
  settle(a);
}
function* bake(sex) {
  const a = buildAvatar({ ...CAST.find((c) => c.sex === sex), shirt: '#ffffff', pants: '#ffffff' });
  yield;
  const { B, skel } = a.person;
  const n = B.names.length;
  const data = new Float32Array(n * 3 * 4 * FRAMES);
  const held = {};
  const M = new THREE.Matrix4();
  for (const [name, c] of Object.entries(CLIPS)) {
    for (let f = 0; f < c.n; f++) {
      act(a, c, f / c.n);
      const m = skel.boneMatrices;
      if (!f) for (const [p, d] of Object.entries(PROPS)) if (d.clip === name) held[p] = new THREE.Matrix4().copy(M.fromArray(m, B.J[d.bone] * 16)).invert();
      for (let j = 0; j < n; j++) {
        for (let r = 0; r < 3; r++) {
          const o = ((c.at + f) * n * 3 + j * 3 + r) * 4;
          for (let k = 0; k < 4; k++) data[o + k] = m[j * 16 + k * 4 + r];
          if (c.stand) data[o + 3] += r === 1 ? UP : r === 2 ? 0.42 : 0; // (up, and a step forward: out of the seat)
        }
      }
      if (f % 4 === 3) yield;
    }
    yield;
  }
  const moves = new THREE.DataTexture(data, n * 3, FRAMES, THREE.RGBAFormat, THREE.FloatType);
  moves.needsUpdate = true;
  moves.dispose = () => {}; // (every show's audience is out of the same picture)
  const r = B.rest;
  const j = B.J.neck_01 * 3;
  LIB[sex] = { moves, data, joints: n, J: B.J, held, neck: new THREE.Vector3(r[j], r[j + 1], r[j + 2]) };
  LIB[sex].mat = material(sex);
  disposeAvatar(a);
}

/** One of the cast, dressed: every stitch of them for the seats you can walk up to, and the simpler cut
 *  (half the triangles, and you'd see where) for the ones further back. */
function* dress(look) {
  const a = buildAvatar(look);
  yield;
  const near = tailor(a, 0);
  yield;
  looks.push([near, tailor(a, 1)]);
  disposeAvatar(a);
}
/** What's drawn of somebody (lod 0: close up, 1: from across a room), as they were cut, with who moves what. */
function tailor(a, lod) {
  const { cuts, B, sex } = a.person;
  const g = a.mesh.geometry;
  const G = g.attributes;
  const ix = g.index.array.subarray(cuts[lod * 3], cuts[lod * 3 + 3]);
  const map = new Map();
  const idx = new Uint16Array(ix.length);
  for (let i = 0; i < ix.length; i++) {
    let v = map.get(ix[i]);
    if (v === undefined) map.set(ix[i], (v = map.size));
    idx[i] = v;
  }
  const n = map.size;
  const out = { sex, index: new THREE.BufferAttribute(idx, 1) };
  const take = (T, name, size) => {
    const src = G[name].array;
    const w = G[name].itemSize;
    const to = new T(n * size);
    for (const [i, o] of map) for (let k = 0; k < w; k++) to[o * size + k] = src[i * w + k];
    return to;
  };
  const col = take(Float32Array, 'color', 3);
  const fin = take(Uint8Array, 'finish', 4);
  const si = take(Uint8Array, 'skinIndex', 4);
  const sw = take(Uint8Array, 'skinWeight', 4);
  for (let i = 0; i < n; i++) {
    // what they get to pick the colour of: half: the top, all the way: the trousers. The dye comes out, the shading stays
    const [r, gr, b] = [col[i * 3], col[i * 3 + 1], col[i * 3 + 2]];
    if (b >= 0.2 && !(r > 0.01 && gr > 0.01) && Math.abs(b - Math.max(r, gr)) < 0.02) {
      fin[i * 4 + 2] = r > gr ? 255 : 128;
      col.fill(b, i * 3, i * 3 + 3);
    }
    // and how much of it goes along when they turn to look
    let h = 0;
    for (let k = 0; k < 4; k++) h += sw[i * 4 + k] * (si[i * 4 + k] === B.J.Head ? 1 : si[i * 4 + k] === B.J.neck_01 ? 0.45 : 0);
    fin[i * 4 + 3] = Math.min(255, Math.round(h));
  }
  out.position = new THREE.BufferAttribute(take(Float32Array, 'position', 3), 3);
  out.normal = new THREE.BufferAttribute(take(Float32Array, 'normal', 3), 3);
  out.uv = new THREE.BufferAttribute(take(Float32Array, 'uv', 2), 2);
  out.color = new THREE.BufferAttribute(col, 3);
  out.finish = new THREE.BufferAttribute(fin, 4, true);
  out.skinIndex = new THREE.BufferAttribute(si, 4);
  out.skinWeight = new THREE.BufferAttribute(sw, 4, true);
  return out;
}
/** Something in their hand: cut so that it's in it, whatever that hand's doing. */
function prop(kind, i, sex) {
  const key = `${kind}${kind === 'snack' ? '' : i}${sex}`;
  if (!props.has(key)) {
    const d = PROPS[kind];
    const list = d.make(i);
    const g = mergeGeometries(list, false);
    g.applyMatrix4(LIB[sex].held[kind]);
    const n = g.attributes.position.count;
    const si = new Uint8Array(n * 4);
    const sw = new Uint8Array(n * 4);
    for (let k = 0; k < n; k++) (si[k * 4] = LIB[sex].J[d.bone]), (sw[k * 4] = 255);
    props.set(key, { sex, index: g.index, ...g.attributes, skinIndex: new THREE.BufferAttribute(si, 4), skinWeight: new THREE.BufferAttribute(sw, 4, true) });
  }
  return props.get(key);
}

/** The people's own material, with the moves out of the picture. */
function material(sex) {
  const base = stillMaterial(sex);
  const m = base.clone();
  const uniforms = { uMoves: { value: LIB[sex].moves }, uNeck: { value: LIB[sex].neck } };
  m.onBeforeCompile = (s, r) => {
    base.onBeforeCompile(s, r);
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader
      .replace('attribute vec2 finish;', 'attribute vec4 finish;')
      .replace('vFinish = finish;', 'vFinish = finish.xy;')
      .replace('#include <common>', `#include <common>
uniform highp sampler2D uMoves;
uniform vec3 uNeck;
attribute vec4 skinIndex;
attribute vec4 skinWeight;
attribute vec4 act; // which two frames (a + 256 b), how far from one to the other, and the head: round, up
attribute vec3 tintTop;
attribute vec3 tintLegs;
vec4 fanRow(int r, int a, int b) {
  vec4 o = vec4(0.0);
  for (int k = 0; k < 4; k++) {
    float w = skinWeight[k];
    if (w <= 0.0) continue;
    int x = int(skinIndex[k] + 0.5) * 3 + r;
    o += w * mix(texelFetch(uMoves, ivec2(x, a), 0), texelFetch(uMoves, ivec2(x, b), 0), act.y);
  }
  return o;
}
vec3 fanLook(vec3 p, float turn, float nod) {
  float s = sin(nod);
  float c = cos(nod);
  p = vec3(p.x, p.y * c - p.z * s, p.y * s + p.z * c);
  s = sin(turn);
  c = cos(turn);
  return vec3(p.x * c + p.z * s, p.y, p.z * c - p.x * s);
}`)
      .replace('#include <beginnormal_vertex>', `int fanB = int(act.x / 256.0);
int fanA = int(act.x + 0.5) - fanB * 256;
vec4 fanX = fanRow(0, fanA, fanB);
vec4 fanY = fanRow(1, fanA, fanB);
vec4 fanZ = fanRow(2, fanA, fanB);
vec3 objectNormal = fanLook(normal, act.z * finish.w, act.w * finish.w);
objectNormal = vec3(dot(fanX.xyz, objectNormal), dot(fanY.xyz, objectNormal), dot(fanZ.xyz, objectNormal));`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vec4 fanP = vec4(uNeck + fanLook(position - uNeck, act.z * finish.w, act.w * finish.w), 1.0);
transformed = vec3(dot(fanX, fanP), dot(fanY, fanP), dot(fanZ, fanP));
vColor.rgb *= finish.z > 0.75 ? tintLegs : finish.z > 0.25 ? tintTop : vec3(1.0);`);
  };
  m.customProgramCacheKey = () => 'studio audience';
  m.dispose = () => {};
  m.userData = { shared: true };
  return m;
}

/** Everybody there is, dressed and rehearsed, a bit at a time (once a visit: every studio shares them). */
let going = null;
function* castAll() {
  if (!LIB.f) yield* bake('f');
  if (!LIB.m) yield* bake('m');
  while (looks.length < CAST.length) {
    yield* dress(CAST[looks.length]);
    yield;
  }
}
export function castStep() {
  if (!ready()) return true; // (the real people never turned up: nobody's better than cardboard)
  going ??= castAll();
  return going.next().done;
}
// (early, in idle moments, so there's nothing left to do by the time a studio's wanted)
const later = (fn) => (window.requestIdleCallback ? requestIdleCallback(fn, { timeout: 1500 }) : setTimeout(() => fn(null), 60));
function rehearse(dl) {
  if (!ready()) return;
  const t0 = performance.now();
  while (!castStep()) if (performance.now() - t0 > 4 || (dl && !dl.didTimeout && dl.timeRemaining() < 6)) return void later(rehearse);
}
if (typeof window !== 'undefined') later(rehearse);

const SHARED = ['position', 'normal', 'uv', 'color', 'finish', 'skinIndex', 'skinWeight'];
const RATE = { watch: 0.8, tense: 0.3, clap: 0.55, cheer: 0.45, laugh: 0.7, gasp: 0.3, boo: 0.8 }; // how long the slowest of them takes to catch on

/**
 * The audience of one studio. seats: [{ x, y, z, yaw, close }], the floor at their feet (close: you can
 * get right up to them, so they're drawn properly). Then every frame:
 * update(dt, { mood, at }): how they feel about it (watch, tense, clap, cheer, laugh, gasp, boo) and
 * what they're looking at (a Vector3).
 */
export class Audience {
  constructor(parent, seats, seed = 11) {
    this.parent = parent;
    this.meshes = [];
    this.batches = [];
    this.people = [];
    this.mood = 'watch';
    if (!ready()) return;
    let s = seed;
    const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const bins = new Map();
    const bin = (key, src) => bins.get(key) ?? bins.set(key, { src, list: [] }).get(key);
    let signs = 0;
    let foams = 0;
    seats.forEach((p, i) => {
      // (five along and the next one's somebody else: no twins next to each other, or in front)
      const n = (i * 5 + ((i / CAST.length) | 0) * 3) % CAST.length;
      const look = looks[n][p.close ? 0 : 1];
      const kind = p.kind ?? 'plain';
      const who = {
        kind, i, x: p.x, y: p.y + (SAT + UP * 0.5 + 0.9) * PERSON, z: p.z, yaw: p.yaw,
        clip: null, from: 0, blend: 1, t: rnd() * 9, rate: 0.86 + rnd() * 0.3, next: null, wait: 0,
        turn: 0, nod: 0, quick: 2.5 + rnd() * 4, off: (rnd() - 0.5) * 0.24, bored: 4 + rnd() * 20, aside: 0, pick: (rnd() * 12) | 0,
        k: PERSON * (0.95 + rnd() * 0.09),
        top: new THREE.Color(TOPS[(rnd() * TOPS.length) | 0]), legs: new THREE.Color(LEGS[(rnd() * LEGS.length) | 0]),
        seat: p.y + SEAT_H,
      };
      who.clip = this.choose(who, 'watch');
      this.people.push(who);
      bin(`look${n}${p.close ? 'close' : ''}`, look).list.push(who);
      if (kind !== 'plain') {
        const which = kind === 'sign' ? signs++ : kind === 'foam' ? foams++ : 0;
        const src = prop(kind, which, look.sex);
        bin(`${kind}${kind === 'snack' ? '' : which}${look.sex}`, src).list.push(who);
      }
    });
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const v = new THREE.Vector3();
    const k3 = new THREE.Vector3();
    for (const { src, list } of bins.values()) {
      const n = list.length;
      const geo = new THREE.BufferGeometry();
      geo.setIndex(src.index);
      for (const k of SHARED) geo.setAttribute(k, src[k]);
      const own = (name, size) => {
        const a = new THREE.InstancedBufferAttribute(new Float32Array(n * size), size);
        geo.setAttribute(name, a);
        return a;
      };
      const moves = own('act', 4).setUsage(THREE.DynamicDrawUsage);
      const top = own('tintTop', 3);
      const legs = own('tintLegs', 3);
      geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 3);
      const mesh = new THREE.InstancedMesh(geo, LIB[src.sex].mat, n);
      list.forEach((p, i) => {
        mesh.setMatrixAt(i, m4.compose(v.set(p.x, p.seat + HIPS * p.k, p.z), q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, p.yaw), k3.setScalar(p.k)));
        p.top.toArray(top.array, i * 3);
        p.legs.toArray(legs.array, i * 3);
      });
      mesh.name = 'audience';
      mesh.frustumCulled = false; // (they're all round you)
      mesh.raycast = () => {};
      parent.add(mesh);
      this.meshes.push(mesh);
      this.batches.push({ list, moves });
    }
    this.update(0, { mood: 'watch', at: new THREE.Vector3() });
  }

  choose(p, mood) {
    const d = DO[p.kind];
    const list = d[mood] ?? d.watch;
    return CLIPS[list[p.pick % list.length]];
  }

  update(dt, { mood = 'watch', at }) {
    const slow = calm();
    if (mood !== this.mood) {
      this.mood = mood;
      for (const p of this.people) {
        const c = this.choose(p, slow && mood === 'cheer' ? 'clap' : mood);
        p.next = c === p.clip ? null : c;
        p.wait = Math.random() * RATE[mood];
      }
    }
    for (const p of this.people) {
      if (p.next && (p.wait -= dt) <= 0 && p.blend >= 1) {
        // (from however they're sat now, into it)
        p.from = this.frame(p);
        p.blend = 0;
        p.clip = p.next;
        p.next = null;
        p.t = p.clip.n > 9 && p.clip.dur > 2 ? 0 : Math.random() * p.clip.dur;
        p.start = this.frame(p);
      }
      if (p.blend < 1) p.blend = Math.min(1, p.blend + dt / (p.clip.stand ? 0.36 : 0.28));
      else p.t += dt * p.rate * (slow ? 0.45 : 1);
      // their eyes: on it, in their own time. Now and then they look at whoever they came with instead
      if ((p.bored -= dt) < 0) {
        p.aside = p.aside || mood !== 'watch' ? 0 : (p.i % 2 ? 1 : -1) * 0.9;
        p.bored = p.aside ? 0.8 + Math.random() * 1.6 : 7 + Math.random() * 22;
      }
      const dx = at.x - p.x;
      const dz = at.z - p.z;
      let to = Math.atan2(dx, dz) - p.yaw;
      to -= Math.round(to / TAU) * TAU;
      to = Math.max(-1.15, Math.min(1.15, to + p.off + p.aside));
      const nod = Math.max(-0.35, Math.min(0.4, Math.atan2(p.y - at.y, Math.hypot(dx, dz)) * 0.7));
      const k = 1 - Math.exp(-dt * p.quick);
      p.turn += (to - p.turn) * k;
      p.nod += (nod - p.nod) * k;
    }
    for (const { list, moves } of this.batches) {
      const a = moves.array;
      list.forEach((p, i) => {
        const o = i * 4;
        if (p.blend < 1) {
          a[o] = p.from + p.start * 256;
          a[o + 1] = smooth(p.blend);
        } else {
          const c = p.clip;
          const f = ((p.t / c.dur) % 1) * c.n;
          const n = f | 0;
          a[o] = c.at + n + (c.at + ((n + 1) % c.n)) * 256;
          a[o + 1] = f - n;
        }
        a[o + 2] = p.turn;
        a[o + 3] = p.nod;
      });
      moves.needsUpdate = true;
    }
  }
  /** The frame somebody's (nearly) at. */
  frame(p) {
    if (p.blend < 1) return p.blend < 0.5 ? p.from : p.start;
    const c = p.clip;
    return c.at + (((p.t / c.dur) % 1) * c.n | 0);
  }

  /** The moves, sent to the graphics card before anybody has to wait for them. */
  send(renderer) {
    for (const l of [LIB.m, LIB.f]) if (l) renderer.initTexture?.(l.moves);
  }

  /** Home time. (What they're made of stays: it's the next show's audience too.) */
  dispose() {
    for (const m of this.meshes) {
      m.removeFromParent();
      for (const k of SHARED) m.geometry.deleteAttribute(k);
      m.geometry.setIndex(null);
      m.geometry.dispose();
      m.dispose();
    }
    this.meshes = [];
    this.batches = [];
    this.people = [];
  }
}
export const crowdLib = LIB; // (who moves how: for the test bench)
