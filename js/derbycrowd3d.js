// 🙌 The people at the Goat Derby: real ones (body3d.js), dressed for the races, a beer in one hand and
// a ticket in the other. There are sixty-odd of them and they cost about as much as three.
//
// Fourteen of them are built, posed three ways (waiting, getting into it, out of their minds) and
// photographed in the round: a still mesh each, with where every bit of them goes in the other two
// poses. Everybody in the crowd is one of those with their own colours on. All the moving is done on the
// graphics card: who's cheering, how hard, who's jumping, and which way they're all looking.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildAvatar, disposeAvatar } from './avatar.js';
import { ready, freeze, stillMaterial, EYE, SOLE } from './body3d.js';

/** Metres to one of a person's own units (their eyes 1.65 m up, like yours). */
export const PERSON = 1.65 / (EYE + SOLE);
const HIPS = 0.23; // (their hips over what they're sat on, in those units)
const SEAT = 0.45;

// who comes to a thing like this. sat: they've a seat (and get up off it when it matters)
// (what's this blue is whatever top they like, what's this pink is their trousers: see together())
const TOP = '#00ffff';
const LEG = '#ff00ff';
const LOOKS = [
  { look: { sex: 'm', skin: '#e0ac69', hair: 'short', hairColor: '#1c120c', facial: 'stubble', top: 'tshirt', shirt: TOP, pants: LEG, shoes: '#f4f4f4', hat: 'cap', build: 'regular' }, beer: true, ticket: true },
  { look: { sex: 'f', skin: '#f1c27d', hair: 'ponytail', hairColor: '#b5651d', top: 'tank', shirt: TOP, pants: LEG, shoes: '#c0182a', glasses: 'aviators' }, ticket: true },
  { look: { sex: 'm', skin: '#8d5524', hair: 'buzz', hairColor: '#1c120c', facial: 'goatee', top: 'hawaiian', pants: LEG, shoes: '#8a5a2b', hat: 'cowboy', build: 'big' }, beer: true, ticket: true },
  { look: { sex: 'f', skin: '#c68642', hair: 'long', hairColor: '#1c120c', top: 'leather', pants: LEG, shoes: '#0a0a0a' }, beer: true },
  { look: { sex: 'm', skin: '#ffdbac', hair: 'bald', facial: 'mustache', hairColor: '#d9d9d9', top: 'tux', pants: '#1f1f24', shoes: '#0a0a0a', hat: 'tophat', build: 'regular' }, ticket: true },
  { look: { sex: 'f', skin: '#5c3a1e', hair: 'afro', hairColor: '#1c120c', top: 'tshirt', shirt: TOP, pants: LEG, shoes: '#f4f4f4', neck: 'lei' }, beer: true, ticket: true },
  { look: { sex: 'm', skin: '#f1c27d', hair: 'long', hairColor: '#6b4423', facial: 'beard', top: 'hoodie', pants: LEG, shoes: '#f4f4f4', hat: 'beanie', build: 'big' }, beer: true },
  { look: { sex: 'm', skin: '#c68642', hair: 'short', hairColor: '#1c120c', facial: 'mustache', top: 'tank', shirt: TOP, pants: LEG, shoes: '#8a5a2b', hat: 'sombrero', build: 'big' }, beer: true, ticket: true },
  { look: { sex: 'f', skin: '#ffdbac', hair: 'long', hairColor: '#e8c46a', top: 'tshirt', shirt: TOP, pants: LEG, shoes: '#f4f4f4', hat: 'party', glasses: 'stars' }, beer: true, ticket: true },
  { sat: true, look: { sex: 'f', skin: '#ffdbac', hair: 'bun', hairColor: '#e8c46a', top: 'tshirt', shirt: TOP, pants: LEG, shoes: '#c0182a', glasses: 'hearts' }, ticket: true },
  { sat: true, look: { sex: 'm', skin: '#c68642', hair: 'short', hairColor: '#1c120c', facial: 'beard', top: 'tank', shirt: TOP, pants: LEG, shoes: '#f4f4f4', build: 'slim' }, beer: true, ticket: true },
  { sat: true, look: { sex: 'm', skin: '#ffdbac', hair: 'spiky', hairColor: '#b5651d', facial: 'none', top: 'tracksuit', pants: '#c0182a', shoes: '#f4f4f4', neck: 'chain' }, beer: true },
  { sat: true, look: { sex: 'f', skin: '#8d5524', hair: 'long', hairColor: '#1c120c', top: 'sequin', pants: LEG, shoes: '#e8c35a', hat: 'cowboy' }, ticket: true },
  { sat: true, look: { sex: 'm', skin: '#e0ac69', hair: 'short', hairColor: '#d9d9d9', facial: 'mustache', top: 'tshirt', shirt: TOP, pants: LEG, shoes: '#8a5a2b', hat: 'cap', build: 'big' }, beer: true, ticket: true },
];
// arms: [shoulder x, z] for the left and the right; lean: from the hips; nod: the head
const POSES = [
  { L: [-0.95, -0.1], R: [-0.8, 0.14], lean: 0.03, nod: 0.04 },
  { L: [-1.35, -0.3], R: [-2.3, 0.32], lean: 0.12, nod: -0.02 },
  { L: [-2.75, -0.42], R: [-2.95, 0.38], lean: -0.05, nod: -0.16 },
];
const TOPS = ['#c0182a', '#f2efe6', '#2d5aa8', '#e0a81c', '#2e8b3e', '#1f1f24', '#e2701e', '#6a3a9a', '#18a0a0', '#d8588e', '#7fb0dc', '#8b1c2c'].map((c) => new THREE.Color(c));
const LEGS = ['#2f4a78', '#1f1f24', '#7a5a3a', '#c9b28a', '#46566a', '#3a3f34', '#5b7fb0'].map((c) => new THREE.Color(c));

const PLAIN = [0.984, 0.06]; // (a bit of the people's picture with nothing on it)
/** A betting slip, in the hand whose bone is `name`. */
function slip(a) {
  const { B, skel } = a.person;
  const m = new THREE.Matrix4().fromArray(skel.boneMatrices, B.J.hand_l * 16);
  const r = B.rest;
  const [h, k] = [B.J.hand_l * 3, B.J.middle_01_l * 3];
  const palm = new THREE.Vector3(r[k], r[k + 1], r[k + 2]).applyMatrix4(m);
  const wrist = new THREE.Vector3(r[h], r[h + 1], r[h + 2]).applyMatrix4(m);
  const up = palm.clone().sub(wrist).normalize();
  const g = new THREE.BoxGeometry(0.17, 0.3, 0.008);
  const side = new THREE.Vector3(1, 0, 0).addScaledVector(up, -up.x).normalize();
  g.applyMatrix4(new THREE.Matrix4().makeBasis(side, up, side.clone().cross(up)).setPosition(palm.addScaledVector(up, 0.2)));
  g.applyMatrix4(a.mesh.matrixWorld);
  const n = g.attributes.position.count;
  const fill = (vals, T = Float32Array, norm = false) => {
    const o = new T(n * vals.length);
    for (let i = 0; i < n; i++) o.set(vals, i * vals.length);
    return new THREE.BufferAttribute(o, vals.length, norm);
  };
  g.setAttribute('uv', fill(PLAIN));
  g.setAttribute('color', fill([0.9, 0.84, 0.6]));
  g.setAttribute('finish', fill([230, 0], Uint8Array, true));
  return g;
}

/** One of them, as they stand in a pose: everything on them and in their hands, in metres. */
function snapshot(a, d, i) {
  const p = POSES[i];
  a.armL.g.rotation.set(p.L[0], 0, p.L[1]);
  a.armR.g.rotation.set(p.R[0], 0, p.R[1]);
  a.body.rotation.x = p.lean;
  a.head.rotation.x = p.nod;
  const sat = d.sat && i < 2;
  a.legs.forEach((l, k) => l.rotation.set(sat ? -1.35 : 0, 0, sat ? 0 : (k ? 1 : -1) * 0.05));
  a.root.scale.setScalar(PERSON);
  a.root.position.set(0, sat ? SEAT + HIPS * PERSON : SOLE * PERSON, sat ? -0.36 : 0);
  if (d.sat && !sat) a.root.position.z = -0.1;
  a.root.updateMatrixWorld(true);
  const parts = [freeze(a)];
  a.root.updateMatrixWorld(true);
  a.root.traverseVisible((o) => {
    if (!o.isMesh || o.isSkinnedMesh || !o.material.userData.shared) return;
    const g = new THREE.BufferGeometry();
    for (const k of ['position', 'normal', 'uv', 'color', 'finish']) g.setAttribute(k, o.geometry.attributes[k].clone());
    g.setIndex(o.geometry.index ? [...o.geometry.index.array] : [...Array(g.attributes.position.count).keys()]);
    parts.push(g.applyMatrix4(o.matrixWorld));
  });
  if (d.ticket) parts.push(slip(a));
  for (const g of parts) g.userData = {};
  const g = parts.length > 1 ? mergeGeometries(parts, false) : parts[0];
  if (parts.length > 1) parts.forEach((x) => x.dispose());
  return g;
}

/** The three snapshots as one geometry (the first is what it's made of). coarse: melted down to about
 *  a third of the triangles, for the ones on the far side of the track. */
function together([A, B, C], coarse) {
  const src = A.attributes;
  const n = src.position.count;
  let keep = null; // new vertex → old one
  let index = A.index.array;
  if (coarse) {
    const at = new Map();
    const to = new Int32Array(n);
    keep = [];
    const cell = 0.036;
    for (let i = 0; i < n; i++) {
      const c = src.color;
      const y = src.position.getY(i);
      const h = y > 1.42 ? cell * 0.75 : cell; // (faces keep a little more of themselves)
      // (where it is, what colour, how shiny, which bit of the picture: all in the one number)
      let key = (Math.round(src.position.getX(i) / h) + 64) * 128 + Math.round(y / h);
      key = key * 128 + Math.round(src.position.getZ(i) / h) + 64;
      for (const v of [c.getX(i) * 5, c.getY(i) * 5, c.getZ(i) * 5, src.finish.getX(i) * 4, src.uv.getX(i) * 5, src.uv.getY(i) * 5]) key = key * 16 + (Math.round(v) & 15);
      let k = at.get(key);
      if (k === undefined) at.set(key, (k = keep.push(i) - 1));
      to[i] = k;
    }
    const idx = [];
    for (let i = 0; i < index.length; i += 3) {
      const [a, b, c] = [to[index[i]], to[index[i + 1]], to[index[i + 2]]];
      if (a !== b && b !== c && a !== c) idx.push(a, b, c);
    }
    index = new Uint16Array(idx);
  }
  const N = keep ? keep.length : n;
  const take = (a, w = a.itemSize) => {
    const out = new Float32Array(N * w);
    for (let i = 0; i < N; i++) for (let k = 0; k < a.itemSize; k++) out[i * w + k] = a.getComponent(keep ? keep[i] : i, k);
    return out;
  };
  const g = new THREE.BufferGeometry();
  const put = (name, arr, size) => g.setAttribute(name, new THREE.BufferAttribute(arr, size));
  put('position', take(src.position), 3);
  put('normal', take(src.normal), 3);
  put('uv', take(src.uv), 2);
  put('color', take(src.color), 3);
  put('finish', take(src.finish), 2);
  put('posB', take(B.attributes.position), 3);
  put('posC', take(C.attributes.position), 3);
  // what they get to pick the colour of: 1 the top, 2 the trousers. The dye comes out, the shading stays
  const nor = take(C.attributes.normal, 4);
  const { color } = g.attributes;
  for (let i = 0; i < N; i++) {
    const [r, gr, b] = [color.getX(i), color.getY(i), color.getZ(i)];
    if (b < 0.2 || (r > 0.01 && gr > 0.01)) continue;
    if (Math.abs(b - Math.max(r, gr)) > 0.02) continue;
    nor[i * 4 + 3] = r > gr ? 2 : 1;
    color.setXYZ(i, b, b, b);
  }
  put('norC', nor, 4);
  g.setIndex(new THREE.BufferAttribute(N < 65536 && !(index instanceof Uint16Array) ? new Uint16Array(index) : index, 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 1.6);
  return g;
}

// everybody's moves, in one place
const MOVES = `
attribute vec3 posB;
attribute vec3 posC;
attribute vec4 norC;
attribute vec3 tintTop;
attribute vec3 tintLegs;
attribute vec4 mood;
uniform float uTime;
uniform vec4 uRace;
uniform vec2 uFocus;
vec2 crowdPose(out float turn, out float hop) {
  vec3 at = instanceMatrix[3].xyz;
  vec2 to = uFocus - at.xz;
  // how worked up: the whole place is, and more so with the pack going past right in front
  float close = exp(-to.x * to.x * 0.12) * uRace.y;
  float e = clamp(uRace.x * (0.75 + 0.5 * mood.z) + close * 0.75 + mood.z * 0.12 - 0.05, 0.0, 1.25);
  float beat = sin(uTime * mood.y + mood.x);
  float slow = sin(uTime * 0.43 + mood.x * 2.7) * sin(uTime * 0.19 + mood.x);
  float k = e * 1.75 + (0.1 + 0.42 * e) * beat * uRace.z + 0.35 * max(0.0, slow) * uRace.z;
  float up = smoothstep(1.0, 1.7, k) * mood.w;
  hop = up * abs(beat) * 0.13 * uRace.z;
  // their eyes on the pack
  vec2 d = vec2(dot(instanceMatrix[0].xz, to), dot(instanceMatrix[2].xz, to));
  turn = clamp(atan(d.x, d.y), -1.15, 1.15) * (0.35 + 0.65 * uRace.y) + slow * 0.25 * (1.0 - uRace.y);
  k = min(clamp(k, 0.0, 2.0), 1.0 + mood.w);
  return vec2(min(k, 1.0), max(k - 1.0, 0.0));
}
vec3 crowdTurn(vec3 p, float a) {
  float s = sin(a);
  float c = cos(a);
  return vec3(p.x * c + p.z * s, p.y, p.z * c - p.x * s);
}`;
/** What the crowd's drawn in: the people's own material, plus all of the above. */
function crowdMaterial(sex, uniforms) {
  const base = stillMaterial(sex);
  const m = base.clone();
  m.onBeforeCompile = (s, r) => {
    base.onBeforeCompile(s, r);
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>${MOVES}`)
      .replace('#include <beginnormal_vertex>', `float crowdAngle;
float crowdHop;
vec2 crowdK = crowdPose(crowdAngle, crowdHop);
vec3 crowdP = mix(mix(position, posB, crowdK.x), posC, crowdK.y);
float crowdHigh = crowdP.y;
// (from the hips up: the shoulders go half the way, the head goes all of it)
float crowdA = crowdAngle * (0.4 * smoothstep(0.75, 1.3, crowdHigh) + 0.6 * smoothstep(1.4, 1.52, crowdHigh) * step(length(crowdP.xz - vec2(0.0, crowdP.z * 0.5)), 0.24));
vec3 objectNormal = crowdTurn(normalize(mix(normal, norC.xyz, 0.5 * (crowdK.x + crowdK.y))), crowdA);`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
transformed = crowdTurn(crowdP, crowdA);
transformed.y += crowdHop;
vColor.rgb *= norC.w > 1.5 ? tintLegs : norC.w > 0.5 ? tintTop : vec3(1.0);`);
  };
  m.customProgramCacheKey = () => 'derby crowd';
  m.dispose = () => {};
  m.userData = { shared: true };
  return m;
}
const MATS = {}; // (one per body, kept: every visit's crowd is drawn in the same two)
const UNIFORMS = {
  uTime: { value: 0 },
  uRace: { value: new THREE.Vector4(0, 0, 1, 0) }, // how worked up the place is, is there a race on, how much anybody moves at all
  uFocus: { value: new THREE.Vector2() }, // where the pack is
};

/**
 * The crowd. spots: [{ x, y, z, yaw, sat, up, far }]: feet at (x, y, z), facing yaw (0: +z). sat: on a
 * seat 0.45 high behind them; up: 0 keeps them in it whatever happens; far: across the track.
 * build() is a generator (one person's worth of work between yields); then call update() every frame.
 */
export class DerbyCrowd {
  constructor(parent) {
    this.parent = parent;
    this.meshes = [];
    this.hype = 0;
    this.count = 0;
  }

  *build(spots, seed = 5) {
    // (body3d.js holds the whole game back till the real people are in, or have been given up on: by the
    // time anybody builds a crowd that's settled. If they never came, nobody's better than cardboard)
    if (!ready()) return;
    let s = seed;
    const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
    // share the spots out: nobody stood next to their own twin
    const bins = new Map();
    const next = { true: 0, false: 0 };
    for (const p of spots) {
      const fit = LOOKS.map((d, i) => i).filter((i) => !!LOOKS[i].sat === !!p.sat);
      const i = fit[(next[!!p.sat] += p.sat ? 2 : 4) % fit.length];
      const key = `${i}${p.far ? 'far' : ''}`;
      if (!bins.has(key)) bins.set(key, { d: LOOKS[i], i, far: !!p.far, at: [] });
      bins.get(key).at.push(p);
    }
    const made = new Map(); // look → its three snapshots (near and far share them)
    const list = [...bins.values()].sort((a, b) => a.i - b.i);
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const v = new THREE.Vector3();
    const k3 = new THREE.Vector3();
    for (const [n, bin] of list.entries()) {
      if (!made.has(bin.i)) {
        const a = buildAvatar({ ...bin.d.look, held: bin.d.beer ? 'beer' : null });
        yield;
        const shots = [];
        for (let i = 0; i < 3; i++) {
          shots.push(snapshot(a, bin.d, i));
          yield;
        }
        made.set(bin.i, { shots, sex: a.person.sex });
        disposeAvatar(a);
      }
      const { shots, sex } = made.get(bin.i);
      const geo = together(shots, bin.far);
      if (list[n + 1]?.i !== bin.i) shots.forEach((g) => g.dispose());
      yield;
      const N = bin.at.length;
      const mesh = new THREE.InstancedMesh(geo, (MATS[sex] ??= crowdMaterial(sex, UNIFORMS)), N);
      const top = new Float32Array(N * 3);
      const legs = new Float32Array(N * 3);
      const mood = new Float32Array(N * 4);
      bin.at.forEach((p, i) => {
        const k = 0.95 + rnd() * 0.1;
        mesh.setMatrixAt(i, m4.compose(v.set(p.x, p.y, p.z), q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, p.yaw), k3.setScalar(k)));
        TOPS[Math.floor(rnd() * TOPS.length)].toArray(top, i * 3);
        LEGS[Math.floor(rnd() * LEGS.length)].toArray(legs, i * 3);
        mood.set([rnd() * 6.28, 4.5 + rnd() * 3, rnd(), p.up ?? 1], i * 4);
      });
      geo.setAttribute('tintTop', new THREE.InstancedBufferAttribute(top, 3));
      geo.setAttribute('tintLegs', new THREE.InstancedBufferAttribute(legs, 3));
      geo.setAttribute('mood', new THREE.InstancedBufferAttribute(mood, 4));
      mesh.frustumCulled = false; // (they're spread all down the track)
      mesh.receiveShadow = !bin.far;
      mesh.raycast = () => {};
      this.parent.add(mesh);
      this.meshes.push(mesh);
      this.count += N;
      yield;
    }
    // their shadows: a simple shape each, that's in nothing but the light's picture of the place
    const near = spots.filter((p) => !p.far);
    const shape = new THREE.LatheGeometry([[0, 0], [0.16, 0.02], [0.15, 0.7], [0.2, 0.95], [0.22, 1.35], [0.07, 1.47], [0.11, 1.62], [0, 1.76]].map((p) => new THREE.Vector2(...p)), 8);
    this.shade = new THREE.InstancedMesh(shape, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }), near.length);
    near.forEach((p, i) => this.shade.setMatrixAt(i, m4.compose(v.set(p.x, p.y, p.z - (p.sat ? Math.cos(p.yaw) * 0.3 : 0)), q.identity(), k3.set(1, p.sat ? 0.78 : 1, 1))));
    this.shade.castShadow = true;
    this.shade.frustumCulled = false;
    this.shade.raycast = () => {};
    this.parent.add(this.shade);
  }

  /** hype: 0 (waiting) … 1 (it's the finish); racing: 0 … 1; x, z: where the pack is; still: reduce-motion. */
  update(t, { hype, racing, x, z, still = false }) {
    UNIFORMS.uTime.value = t;
    UNIFORMS.uRace.value.set(hype, racing, still ? 0.12 : 1, 0);
    UNIFORMS.uFocus.value.set(x, z);
  }
}
