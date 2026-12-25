// 🧑‍🤝‍🧑 A full house: a few hundred guests and staff on a floor this size, and it still flies.
//
// Nobody can tell two hundred people at slot machines apart, so there are a couple of dozen of them:
// real people (body3d.js), dressed, posed and baked once each into a statue, then stood all over the
// place as instances. The same goes for what they sit on and at (furniture3d.js): the cabinets, the
// stools, the chandeliers.
//
// A Herd is a lot of the same thing with a few levels of detail. Every frame it looks at where your
// eyes are and hands the GPU just the ones in front of you, each at the detail you'd notice from
// there: all of it up close, a few hundred triangles at the far end of the hall (crumbs()).
//
// …and the ones who are on their way somewhere (floorplan.js ROUNDS) really walk, round each other
// (strolls.js), and step out of your way when you come charging through.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { FLOOR, frameHooks, world, behindCurtain, walkingIn } from './world.js';
import { MIRROR, inReflection } from './reflect3d.js';
import { buildAvatar, DEFAULT_LOOK } from './avatar.js';
import { freeze, stillMaterial } from './body3d.js';
import { groove } from './groove.js';
import { makeStrolls, WALKERS, STRIDE } from './strolls.js';
import { on } from './events.js';
import { applaud, bystander, carryOn, clapping, headTo, nearest, notice, watching } from './gaze.js';
import { castMany, shadowLevel } from './shadows3d.js';
import {
  HALL, ATRIUM, DOORMEN, BELLMAN, BAR, STAGE, SOFAS, LOUNGE, CRAPS, CHATS, ROUNDS, SIDE_PITS, CAGE, CAGE_FACE,
  FRIENDS_BANK, tableChairs, tableDealer, crapsCrew, crapsRail, chatSpots, barStools, machines, slotStools,
} from './floorplan.js';

const TAU = Math.PI * 2;
const PERSON = 3.9; // a person's size in the hall (hall3d.js STAFF)
const STAND = 1.53 * PERSON; // hips over the carpet, stood up…
const CHAIR = 6.7; // …on a table chair…
const STOOL = 6.0; // …on a slot stool…
const SOFA = 4.7; // …and sunk into a sofa

// ---------- 🍞 the same thing in fewer triangles ----------
/**
 * A coarser copy of a geometry: everything within a little cube (cell across) becomes one point.
 * Its colours and its spot on the picture stay each corner's own, so no seam opens and nobody's
 * shirt runs into their trousers; it's only the shape that gets blocky.
 */
export function crumbs(geo, cell) {
  const P = geo.attributes.position;
  const names = Object.keys(geo.attributes).filter((k) => k !== 'position' && k !== 'normal');
  const uv = geo.attributes.uv;
  const n = P.count;
  const cells = new Map(); // a cube → its number
  const cube = new Int32Array(n);
  const sums = [];
  for (let i = 0; i < n; i++) {
    const key = Math.round(P.getX(i) / cell) * 73856093 + Math.round(P.getY(i) / cell) * 19349663 + Math.round(P.getZ(i) / cell) * 83492791;
    let c = cells.get(key);
    if (c === undefined) cells.set(key, (c = cells.size)), sums.push(0, 0, 0, 0);
    cube[i] = c;
    sums[c * 4] += P.getX(i);
    sums[c * 4 + 1] += P.getY(i);
    sums[c * 4 + 2] += P.getZ(i);
    sums[c * 4 + 3]++;
  }
  // a corner is its cube and (where there's a picture) which bit of the picture
  const keep = new Map();
  const from = [];
  const of = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    const key = uv ? cube[i] * 1024 + (Math.floor(uv.getX(i) * 16) & 31) * 32 + (Math.floor(uv.getY(i) * 16) & 31) : cube[i];
    let k = keep.get(key);
    if (k === undefined) keep.set(key, (k = from.length)), from.push(i);
    of[i] = k;
  }
  const src = geo.index?.array;
  const idx = [];
  const had = new Set();
  const m = src ? src.length : n;
  for (let t = 0; t < m; t += 3) {
    const [a, b, c] = src ? [src[t], src[t + 1], src[t + 2]] : [t, t + 1, t + 2];
    const [x, y, z] = [cube[a], cube[b], cube[c]];
    if (x === y || y === z || z === x) continue; // (it's gone)
    const lo = Math.min(x, y, z);
    const key = x === lo ? `${x},${y},${z}` : y === lo ? `${y},${z},${x}` : `${z},${x},${y}`;
    if (had.has(key)) continue;
    had.add(key);
    idx.push(of[a], of[b], of[c]);
  }
  const out = new THREE.BufferGeometry();
  const pos = new Float32Array(from.length * 3);
  from.forEach((i, k) => {
    const c = cube[i] * 4;
    for (let q = 0; q < 3; q++) pos[k * 3 + q] = sums[c + q] / sums[c + 3];
  });
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  for (const name of names) {
    const A = geo.attributes[name];
    const arr = new (A.isInterleavedBufferAttribute ? Float32Array : A.array.constructor)(from.length * A.itemSize);
    const flat = A.isInterleavedBufferAttribute;
    from.forEach((i, k) => {
      for (let q = 0; q < A.itemSize; q++) arr[k * A.itemSize + q] = flat ? A.getComponent(i, q) : A.array[i * A.itemSize + q];
    });
    out.setAttribute(name, new THREE.BufferAttribute(arr, A.itemSize, flat ? false : A.normalized));
  }
  out.setIndex(idx);
  out.computeVertexNormals();
  return out;
}

// ---------- 🐑 the herd ----------
const herds = [];
const planes = Array.from({ length: 4 }, () => new THREE.Vector4());
const pv = new THREE.Matrix4();
const eye = new THREE.Vector3();

/** A lot of the same thing, drawn only where you're looking and only as well as you can see it. */
export class Herd {
  /**
   * @param levels [{ parts: [{ geometry, material }], to }] finest first; `to`: from no further off than this
   * @param items  [{ x, y, z, yaw, k }] where they all are
   * @param r, up  how big one is: a ball this big, its middle this far up
   * @param sway   how much they shift from foot to foot (0: they're furniture)
   */
  constructor(name, levels, items, { r = 9, up = 7, sway = 0 } = {}) {
    this.items = items;
    this.r = r;
    this.up = up;
    this.sway = sway;
    this.ph = items.map(() => Math.random() * TAU);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const Y = new THREE.Vector3(0, 1, 0);
    this.home = new Float32Array(items.length * 16);
    items.forEach((o, i) => {
      const k = o.k ?? 1;
      m.compose(new THREE.Vector3(o.x, o.y, o.z), q.setFromAxisAngle(Y, o.yaw ?? 0), new THREE.Vector3(k, k, k)).toArray(this.home, i * 16);
    });
    this.levels = levels.map(({ parts, to = Infinity }) => {
      const at = new THREE.InstancedBufferAttribute(new Float32Array(this.home), 16);
      at.setUsage(THREE.DynamicDrawUsage);
      const ball = new THREE.Sphere(new THREE.Vector3(), 1e4);
      const meshes = parts.map(({ geometry, material }) => {
        const im = new THREE.InstancedMesh(geometry, material, items.length);
        im.instanceMatrix = at; // (one list of places for all the parts of it)
        im.boundingSphere = ball;
        im.count = 1; // (so its shape goes over to the GPU behind the curtain)
        im.matrixAutoUpdate = false;
        im.name = name;
        return im;
      });
      return { to: to * to, at, ball, meshes, n: 0 };
    });
    this.meshes = this.levels.flatMap((l) => l.meshes);
    herds.push(this);
  }
  look(t) {
    const { items, home, r, up, sway, levels } = this;
    for (const l of levels) (l.n = 0), (l.x0 = l.z0 = l.y0 = Infinity), (l.x1 = l.z1 = l.y1 = -Infinity);
    next: for (let i = 0; i < items.length; i++) {
      const o = items[i];
      const y = o.y + up * (o.k ?? 1);
      const R = r * (o.k ?? 1);
      for (const p of planes) if (p.x * o.x + p.y * y + p.z * o.z + p.w < -R) continue next;
      const d = (o.x - eye.x) ** 2 + (y - eye.y) ** 2 + (o.z - eye.z) ** 2;
      const l = levels.find((v) => d < v.to);
      if (!l) continue;
      const a = l.at.array;
      const j = l.n++ * 16;
      for (let q = 0; q < 16; q++) a[j + q] = home[i * 16 + q];
      if (sway && d < 16000) {
        // (from the feet up: a bit to the side, a bit back and forth, never two the same)
        const p = this.ph[i];
        a[j + 4] += Math.sin(t * 0.7 + p) * sway;
        a[j + 6] += Math.sin(t * 0.47 + p * 1.7) * sway;
      }
      l.x0 = Math.min(l.x0, o.x - R);
      l.x1 = Math.max(l.x1, o.x + R);
      l.y0 = Math.min(l.y0, y - R);
      l.y1 = Math.max(l.y1, y + R);
      l.z0 = Math.min(l.z0, o.z - R);
      l.z1 = Math.max(l.z1, o.z + R);
    }
    const least = behindCurtain() ? 1 : 0;
    for (const l of levels) {
      for (const m of l.meshes) m.count = Math.max(l.n, least);
      if (!l.n) continue;
      l.at.needsUpdate = true;
      l.ball.center.set((l.x0 + l.x1) / 2, (l.y0 + l.y1) / 2, (l.z0 + l.z1) / 2);
      l.ball.radius = Math.hypot(l.x1 - l.x0, l.y1 - l.y0, l.z1 - l.z0) / 2;
    }
  }
}

let clock = 0;
/** Every herd has a look at where your eyes are (once your camera's where it'll be drawn from). */
function round(dt) {
  clock += dt;
  const cam = world()?.camera;
  if (!cam || !herds.length) return;
  eye.setFromMatrixPosition(cam.matrixWorld);
  pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
  const e = pv.elements;
  // the sides of what you can see (left, right, bottom, top)
  for (let i = 0; i < 4; i++) {
    const s = i % 2 ? -1 : 1;
    const c = i >> 1;
    const p = planes[i].set(e[3] + s * e[c], e[7] + s * e[4 + c], e[11] + s * e[8 + c], e[15] + s * e[12 + c]);
    p.multiplyScalar(1 / (Math.hypot(p.x, p.y, p.z) || 1));
  }
  for (const h of herds) h.look(clock);
}
frameHooks.push(round);

// ---------- 🪞 …and upside down, in the fountain and the stone round it ----------
// (What's over your head or behind you isn't handed to the GPU, but it's in the water all right. So whoever's
// near enough to be in it has a second lot of places, which only the mirror's camera sees: reflect3d.js)
const twins = new Map(); // a herd → { near: [which of them], at, meshes }, or null: none of them's near
function twinOf(h, x, z, reach) {
  const near = h.items.flatMap((o, i) => (Math.hypot(o.x - x, o.z - z) < reach ? [i] : []));
  if (!near.length) return null;
  const at = new THREE.InstancedBufferAttribute(new Float32Array(near.length * 16), 16);
  at.setUsage(THREE.DynamicDrawUsage);
  // (people as they are from that far off; furniture, hung way up over it all, at its simplest)
  const l = (h.sway && h.levels.find((v) => v.to > reach * reach)) || h.levels[h.levels.length - 1];
  const meshes = l.meshes.map((m) => {
    const im = new THREE.InstancedMesh(m.geometry, m.material, near.length);
    im.instanceMatrix = at;
    im.boundingSphere = l.ball;
    im.frustumCulled = false; // (each of them's looked at below)
    im.matrixAutoUpdate = false;
    im.visible = false;
    im.name = `${m.name} (reflected)`;
    im.layers.set(MIRROR);
    return im;
  });
  return { near, at, meshes };
}
/** Everybody within `reach` of (x, z) is in the reflection from now on. */
export function reflectHerds(scene, x, z, reach) {
  inReflection((sides, left, ready) => {
    if (!sides) {
      for (const t of twins.values()) if (t) for (const m of t.meshes) m.visible = false;
      return 0;
    }
    let n = 0;
    for (const h of herds) {
      if (!twins.has(h)) {
        const t = twinOf(h, x, z, reach);
        twins.set(h, t);
        if (t) scene.add(...t.meshes);
      }
      const t = twins.get(h);
      if (!t || n + t.meshes.length > left || !t.meshes.every((m) => ready(m.material))) continue;
      let k = 0;
      for (const i of t.near) {
        const o = h.items[i];
        const y = o.y + h.up * (o.k ?? 1);
        const R = h.r * (o.k ?? 1);
        if (sides.some((p) => p.x * o.x + p.y * y + p.z * o.z + p.w < -R)) continue;
        for (let q = 0; q < 16; q++) t.at.array[k * 16 + q] = h.home[i * 16 + q];
        k++;
      }
      if (!k) continue;
      t.at.needsUpdate = true;
      for (const m of t.meshes) (m.count = k), (m.visible = true);
      n += t.meshes.length;
    }
    return n;
  });
}

/** For poking at from the console: how many of each are drawn right now, and in how many triangles. */
export const headcount = () =>
  herds.map((h) => ({
    name: h.meshes[0]?.name,
    of: h.items.length,
    drawn: h.levels.map((l) => l.n),
    tris: Math.round(h.levels.reduce((s, l) => s + l.n * l.meshes.reduce((q, m) => q + (m.geometry.index?.count ?? m.geometry.attributes.position.count) / 3, 0), 0)),
  }));

/** Furniture as a herd: the real thing near by, crumbs of it further off. parts: furniture3d.js's. */
export function furnitureHerd(name, parts, items, { near = 80, cell = 0.6, ...o } = {}) {
  if (!parts?.length) throw new Error(`no ${name}`);
  if (!items.length) return [];
  const far = parts.map(({ geometry, material }) => ({ geometry: crumbs(geometry, cell), material })).filter(({ geometry }) => geometry.index.count);
  return new Herd(name, [{ parts, to: near }, { parts: far }], items, o).meshes;
}

// ---------- 👗 who's in tonight ----------
const SKIN = { a: '#ffdbac', b: '#f1c27d', c: '#e0ac69', d: '#c68642', e: '#8d5524' };
export const GUESTS = [
  { skin: SKIN.a, hair: 'long', hairColor: '#c0182a', top: 'sequin' },
  { skin: SKIN.c, hair: 'short', hairColor: '#1c120c', top: 'tux', facial: 'stubble', pants: '#111111', shoes: '#0a0a0a' },
  { skin: SKIN.e, hair: 'bun', hairColor: '#1c120c', top: 'sequin' },
  { skin: SKIN.b, hair: 'short', hairColor: '#6b4423', top: 'hawaiian', facial: 'mustache' },
  { skin: SKIN.d, hair: 'ponytail', hairColor: '#1c120c', top: 'leather' },
  { skin: SKIN.a, hair: 'buzz', hairColor: '#b5651d', top: 'leather', facial: 'beard', build: 'big' },
  { skin: SKIN.b, hair: 'long', hairColor: '#e8c878', top: 'tank', shirt: '#101014' },
  { skin: SKIN.d, hair: 'short', hairColor: '#1c120c', top: 'goldsuit', glasses: 'aviators' },
  { skin: SKIN.c, hair: 'bun', hairColor: '#6b4423', shirt: '#b01838' },
  { skin: SKIN.a, hair: 'short', hairColor: '#d9d9d9', top: 'tux', neck: 'bowtie', build: 'big', pants: '#111111', shoes: '#0a0a0a' },
  { skin: SKIN.e, hair: 'afro', hairColor: '#1c120c', top: 'hoodie', shirt: '#2a3a6a' },
  { skin: SKIN.a, hair: 'long', hairColor: '#1c120c', top: 'tux', pants: '#111111', shoes: '#0a0a0a' },
];
/** …and who's dealing (the first one's the croupier at your wheel: hall3d.js). */
export const DEALERS = [
  { skin: SKIN.c, hair: 'short', hairColor: '#1c120c', face: 'smirk', facial: 'mustache' },
  { skin: SKIN.e, hair: 'buzz', hairColor: '#1c120c', face: 'cool' },
  { skin: SKIN.a, hair: 'ponytail', hairColor: '#b5651d', face: 'grin' },
  { skin: SKIN.b, hair: 'bun', hairColor: '#1c120c', face: 'cool', build: 'slim' },
].map((l) => ({ top: 'tux', neck: 'bowtie', shirt: '#ffffff', pants: '#111111', shoes: '#0a0a0a', ...l }));

// getting somebody dressed is the slow part, so it's done once a look, however many places they turn up in
const wardrobe = new Map();
/** Somebody to pose and take a statue of (freeze()), and put back: the same one next time you ask. */
export function dressed(look) {
  look = { ...DEFAULT_LOOK, ...look };
  const key = JSON.stringify(look);
  const a = wardrobe.get(key) ?? buildAvatar(look);
  if (a.person) wardrobe.set(key, a); // (the chunky ones get taken apart: hall3d.js)
  return a;
}

// how they hold themselves: [arms, elbow out, head, sat down, a drink in their hand]
const POSES = {
  sit: { arms: [-0.95, -0.85], out: 0.12, nod: 0.24, sat: true },
  chat: { arms: [-0.75, -0.12], out: 0.1, nod: 0.04, held: 'cocktail' },
  listen: { arms: [-0.2, -0.32], out: 0.14, nod: 0.0 },
  rail: { arms: [-0.82, -0.78], out: 0.24, nod: 0.38 },
  deal: { arms: [-0.75, -0.68], out: 0.12, nod: 0.14 },
};
// who does what: a statue each (GUESTS by number; the staff only ever deal)
const CAST = {
  sit: [0, 1, 2, 3, 4, 5, 8, 9, 10],
  chat: [6, 7, 11],
  listen: [1, 2, 9, 5],
  rail: [0, 3, 4, 1, 8, 10],
  deal: [1, 2, 3],
};

const pick = (list) => list[Math.floor(Math.random() * list.length)];

/**
 * Where everybody goes tonight: { sit, chat, listen, rail, deal } → [{ x, y, z, yaw }] (y: hips over
 * the carpet for the ones sat down, else their feet). Just numbers, off the floor plan. (The pit in the
 * middle has its own people: hall3d.js. So has the bank by the dragon: others3d.js sits your friends there.)
 */
export function whereabouts() {
  const out = { sit: [], chat: [], listen: [], rail: [], deal: [] };
  const sit = (x, z, yaw, hips) => out.sit.push({ x, y: FLOOR + hips, z, yaw });
  const stand = (kind, x, z, yaw, y = FLOOR) => out[kind].push({ x, y, z, yaw });
  // 🎰 a third of the stools, in twos and threes more often than not
  const at = machines();
  let warm = false;
  slotStools().forEach(([x, z], i) => {
    if (at[i].bank === FRIENDS_BANK) return;
    warm = Math.random() < (warm ? 0.52 : 0.26);
    if (warm) sit(x, z, at[i].yaw + Math.PI, STOOL);
  });
  // 🃏 the side pits
  for (const p of SIDE_PITS) {
    stand('listen', ...p.boss, 0);
    for (const t of p.tables) {
      stand('deal', ...tableDealer(t));
      for (const [x, z, yaw] of tableChairs(t)) if (Math.random() < 0.62) sit(x, z, yaw, CHAIR);
    }
  }
  // 🎲 craps: the loud end of the room
  for (const c of CRAPS.at) {
    for (const s of crapsCrew(c)) stand('deal', ...s);
    for (const s of crapsRail(c)) if (Math.random() < 0.85) stand(Math.random() < 0.7 ? 'rail' : 'chat', ...s);
  }
  // 🍸 the bar, the high-tops, the sofas
  for (const [x, z, yaw] of barStools()) if (Math.random() < 0.6) sit(x, z, yaw, 8.4);
  for (const [i, x] of [-18, 2, 20].entries()) stand('deal', x, BAR.z + (i % 2 ? 6.4 : -6.4), i % 2 ? 0 : Math.PI);
  for (const [x, z] of LOUNGE)
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * TAU + 0.5; // (decor3d.js highTop's stools)
      if (Math.random() < 0.6) sit(x + Math.sin(a) * 3.7, z + Math.cos(a) * 3.7, a + Math.PI, 8.4);
    }
  for (const [x, z, yaw] of SOFAS)
    for (const o of [-4.4, 0.2, 4.6]) if (Math.random() < 0.6) sit(x + Math.cos(yaw) * o + Math.sin(yaw) * 0.6, z - Math.sin(yaw) * o + Math.cos(yaw) * 0.6, yaw, SOFA);
  // 🧍 stood about, talking
  for (const g of CHATS) chatSpots(g).forEach(([x, z, yaw], i) => stand(i % 2 ? 'listen' : 'chat', x, z, yaw));
  // 🚪 the doormen, 🧳 the bell desk, 💰 two more windows at the cage
  for (const s of DOORMEN) stand('listen', ...s);
  stand('deal', ...BELLMAN);
  for (const s of [-1, 1]) stand('deal', CAGE.x + (s * CAGE.w) / 3, CAGE_FACE + 3, 0);
  // 🎤 the band: her at the microphone, him at the piano, and somebody on the double bass
  sit(STAGE.x + 1.4, HALL.z1 - 0.5 - STAGE.d / 2, Math.PI / 2, STAGE.h + 5.3);
  stand('chat', STAGE.x - 2, HALL.z1 - 1 - STAGE.d + 4, Math.PI, FLOOR + STAGE.h);
  stand('listen', STAGE.x - 16, HALL.z1 - 9, Math.PI, FLOOR + STAGE.h);
  // 🏛️ and all along the gallery's rail, looking down at you
  const G = ATRIUM.gallery.floor;
  const lean = (x, z, yaw) => stand(Math.random() < 0.8 ? 'rail' : 'chat', x, z, yaw, G);
  const along = (a, b, fn) => {
    for (let u = a + 6 + Math.random() * 6; u < b - 5; u += Math.random() < 0.5 ? 5.2 : 13 + Math.random() * 16) fn(u);
  };
  along(ATRIUM.x0, ATRIUM.x1, (x) => lean(x, ATRIUM.z0 - 2.9, 0));
  along(ATRIUM.x0, ATRIUM.x1, (x) => lean(x, ATRIUM.z1 + 2.9, Math.PI));
  along(ATRIUM.z0, ATRIUM.z1, (z) => lean(ATRIUM.x0 - 2.9, z, Math.PI / 2));
  along(ATRIUM.z0, ATRIUM.z1, (z) => lean(ATRIUM.x1 + 2.9, z, -Math.PI / 2));
  return out;
}

const moves = {};
/** What a guest's made of: the statues' own stuff, but it can dance (🪩 groove.js). One each for him and her. */
const dancing = (sex) => (moves[sex] ??= groove(stillMaterial(sex)));

/** Somebody in a pose, as a statue at the origin: → { geometry(near), material }. */
function statue(a, pose, bake) {
  // (whoever wore them last left them how they liked: turned to face a pit table (hall3d.js
  // bakeStaff), say. It's all put back first, or half the floor sits with its back to its machine)
  const set = () => {
    a.root.rotation.set(0, 0, 0);
    a.armL.g.rotation.set(pose.arms[0], 0, -pose.out);
    a.armR.g.rotation.set(pose.arms[1], 0, pose.out);
    a.head.rotation.set(pose.nod, 0, 0);
    a.legs.forEach((l) => l.rotation.set(pose.sat ? -1.35 : 0, 0, 0));
    a.root.scale.setScalar(PERSON);
    a.root.position.set(0, pose.sat ? 0 : STAND, 0);
    a.root.updateMatrixWorld(true);
  };
  return {
    geometry(near) {
      set();
      if (!a.person) return bake(a); // (the chunky ones: hall3d.js)
      const list = [freeze(a, { near })];
      list[0].userData = {};
      // (and the drink in their hand)
      a.root.traverseVisible((o) => o.isMesh && !o.isSkinnedMesh && o.material.userData.shared && list.push(o.geometry.clone().applyMatrix4(o.matrixWorld)));
      const g = list.length > 1 ? mergeGeometries(list, false) : null;
      if (!g) return list[0];
      list.forEach((x) => x.dispose());
      return g;
    },
    material: () => (a.person ? dancing(a.person.sex) : null),
  };
}

const idle = (fn) => (window.requestIdleCallback ? requestIdleCallback(fn, { timeout: 3000 }) : setTimeout(fn, 300));

/**
 * Everybody on the floor who isn't anybody in particular. bake(avatar): a chunky one (no real people
 * this visit) as { geometry, material }.
 */
export function buildCrowd(scene, bake) {
  const at = whereabouts();
  // (their shadows: drawn once, from a few simple shapes. The herds only ever hold who's in front of you)
  castMany('sat', at.sit);
  castMany('stood', [...at.chat, ...at.listen, ...at.rail, ...at.deal]);
  const finer = []; // the close-up of each, made once there's a moment to spare
  for (const [kind, who] of Object.entries(CAST)) {
    const lots = who.map(() => []);
    // (round and round, never the same one twice in a row)
    let last = -1;
    for (const p of at[kind]) {
      let w = Math.floor(Math.random() * who.length);
      if (w === last) w = (w + 1) % who.length;
      lots[(last = w)].push(p);
    }
    who.forEach((n, i) => {
      if (!lots[i].length) return;
      const pose = POSES[kind];
      const s = statue(dressed({ ...(kind === 'deal' ? DEALERS : GUESTS)[n], ...(pose.held ? { held: pose.held } : {}) }), pose, (a) => bake(a).geometry);
      const material = s.material() ?? bake(null).material;
      const mid = s.geometry(false);
      const h = new Herd(
        `guests ${kind}`,
        [
          { parts: [{ geometry: mid, material }], to: 50 },
          { parts: [{ geometry: crumbs(mid, 0.42), material }], to: 115 },
          { parts: [{ geometry: crumbs(mid, 1), material }] },
        ],
        lots[i],
        { r: 8.5, up: pose.sat ? 2 : 7.5, sway: pose.sat ? 0.012 : 0.02 }
      );
      // right next to you they're worth twice the triangles (level 0, once it's made)
      finer.push(() => (h.levels[0].meshes[0].geometry = s.geometry(true)));
      scene.add(...h.meshes);
    });
  }
  const more = () => {
    if (behindCurtain() || walkingIn(4000)) return void setTimeout(() => idle(more), 1000);
    finer.shift()?.();
    if (finer.length) setTimeout(() => idle(more), 120);
    else wardrobe.clear(); // (everybody's stood where they'll stand)
  };
  setTimeout(() => idle(more), 5000);
  return at;
}

// ---------- 🚶 the ones on their way somewhere ----------
/**
 * The guests on their rounds. One's dressed at a time, when there's a moment to spare, once you're in
 * (they come in off the Strip and out of the rooms: nobody sees them turn up). you(): where you are;
 * clear(x, z): how far from the furniture that is. Where they go and who gives way: strolls.js.
 */
export function buildWalkers(scene, { you, clear = () => 99 }) {
  const busy = []; // others about the floor who don't look where they're going (mind())
  const strolls = makeStrolls({
    rounds: ROUNDS,
    you,
    clear,
    movers: () => busy.filter((o) => o.visible).map((o) => ({ key: o, x: o.position.x, z: o.position.z })),
  });
  const out = [];
  const waiting = [...WALKERS];
  const next = () => {
    if (behindCurtain() || walkingIn(3000)) return void setTimeout(() => idle(next), 700);
    const w = waiting.shift();
    if (!w) return;
    const [r, u, way, who] = w;
    // (not in front of your eyes, nor on top of somebody)
    const [x, z] = strolls.start(r, u, way);
    const p = you();
    const s = Math.hypot(x - p.x, z - p.z) < 70 ? null : strolls.add(r, u, way, STRIDE * (0.85 + Math.random() * 0.3));
    if (!s) waiting.push([r, (u + 0.37) % 1, way, who]);
    else {
      const a = buildAvatar({ ...DEFAULT_LOOK, ...GUESTS[who] });
      a.root.scale.setScalar(PERSON);
      a.root.traverse((o) => (o.castShadow = false));
      a.root.position.set(x, FLOOR + STAND, z);
      scene.add(a.root);
      out.push({ a, s, yaw: null, ph: Math.random() * 6, eyes: bystander(), body: a.person?.mesh });
    }
    if (waiting.length) setTimeout(() => idle(next), 350);
  };
  setTimeout(() => idle(next), 2500);
  // 🃏 the lights go down for you (powerups3d.js): the ones near you stop and look, and clap
  on('levelshow', ({ phase, secs }) => {
    if (phase === 'over') for (const w of out) carryOn(w.eyes);
    else for (const w of nearest(out, you(), phase === 'dim' ? 99 : 2, (o) => o.s)) phase === 'dim' ? notice(w.eyes, secs) : applaud(w.eyes, secs);
  });

  return {
    list: out,
    /** Somebody else who's about (the waiter: his avatar's root). They get out of his way, too. */
    mind: (root) => root && busy.push(root),
    update(dt) {
      strolls.update(dt);
      const p = you();
      for (const w of out) {
        const { a, s } = w;
        const [, , fx, fz] = s.on;
        const [ox, oz] = [p.x - s.x, p.z - s.z];
        const eyes = watching(w.eyes, dt);
        s.halt = eyes > 0.3;
        const yaw = s.halt ? Math.atan2(ox, oz) : Math.atan2(fx, fz);
        w.yaw ??= yaw;
        const turn = Math.atan2(Math.sin(yaw - w.yaw), Math.cos(yaw - w.yaw));
        w.yaw += turn * Math.min(1, dt * 4);
        w.ph += dt * s.pace * (3 + s.v * 0.16);
        const swing = Math.sin(w.ph) * s.pace;
        a.root.position.set(s.x, FLOOR + STAND + Math.abs(Math.cos(w.ph)) * 0.12 * s.pace, s.z);
        // (a shadow of their own as far as the near picture goes: one more draw each, so not from across the hall)
        if (w.body) w.body.castShadow = shadowLevel() > 0 && Math.hypot(ox, oz) < 50;
        a.root.rotation.y = w.yaw;
        a.legs[0].rotation.x = swing * 0.5;
        a.legs[1].rotation.x = -swing * 0.5;
        a.armL.g.rotation.x = -swing * 0.38 - 0.06;
        a.armR.g.rotation.x = swing * 0.38 - 0.06;
        // (they look at you as you go by: it's you, off the big table)
        const ahead = ox * fx + oz * fz;
        const see = Math.hypot(ox, oz) < 24 && ahead > 0 ? THREE.MathUtils.clamp(Math.atan2(ox * fz - oz * fx, ahead), -0.8, 0.8) : 0;
        if (eyes > 0) headTo(a, Math.atan2(ox, oz) - w.yaw, eyes);
        else a.head.rotation.y += (see - a.head.rotation.y) * Math.min(1, dt * 3);
        if (w.eyes.clap > 0) clapping(a, performance.now() / 1000 + w.ph, w.eyes.clap);
      }
    },
  };
}
