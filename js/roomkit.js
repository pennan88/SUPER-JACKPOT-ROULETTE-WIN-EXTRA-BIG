// 🧰 What the rooms off the hall share: the few helpers a room needs to wear the hall's finishes at its
// own scale, and to stand the hall's real furniture about. The materials, the light and the furniture
// are the hall's (decor3d.js, furniture3d.js): nothing in here loads or draws anything by itself.
//
// A room gets the furniture (pieces(), crowd()) in one go, as it's built: so it's compiled, sent over
// and looked round with the rest of the room, and nothing turns up late. A room that's full of it waits
// to be built till it's known whether it's coming (propsPending(): main.js, world.js). It comes or it
// doesn't for the hall and the rooms alike: if it doesn't, each builds its own, like it always did.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { WEARS, evenShine, finish, tileUV, materialSet } from './decor3d.js';
import { hallProps } from './furniture3d.js';
import { surface } from './surface3d.js';

/**
 * One of the casino's finishes for a room with units of its own. unit: one of the hall's units in the
 * room's (its eye height / 14.8). Wear it on geometry from tiled(), or in a Kit built in the room's
 * units: then a board's as wide in here as it is out there. rough / env / color: as finish()
 */
export const wear = (key, unit = 1, o = {}) => finish(key, { repeat: 1 / unit, ...o });

/** A room's own materialSet(), its finishes at the room's scale. more: { key: { rough, env, color } } */
export function roomSet(unit, keys, more = {}) {
  const mats = materialSet();
  for (const k of keys) mats[k] = wear(k, unit, more[k]);
  return mats;
}

/** Uvs for a finish from where the geometry actually is (move it into place first), so the pattern runs on. */
export const tiled = (key, geo) => tileUV(geo, key);

/**
 * A finish's bumps on a painted material: its fibres under a picture, its pores under a plain colour.
 * repeat: how many times across the material's own uvs
 */
export function bumpy(mat, key, repeat, amount = 0.5) {
  const f = finish(key, { repeat });
  mat.normalMap = f.normalMap;
  mat.normalScale.setScalar(amount);
  // (it wears like the real thing: half as much under a picture, that's got to be read. Bare metal's known for
  // what it is, and a big flat sheet of it says so itself: SHEET in surface3d.js)
  if (mat.metalness < 0.8) surface(mat, WEARS[key], { much: mat.map ? 0.5 : 1 });
  f.map.dispose();
  f.roughnessMap.dispose();
  f.dispose();
  // (a picture and bumps: then it can share the finishes' shader, one less to make on a first visit)
  return mat.map ? evenShine(mat) : mat;
}

/** Every picture a material can carry (a room that's thrown away lets go of them all). */
export const MAPS = ['map', 'normalMap', 'roughnessMap', 'aoMap', 'metalnessMap', 'emissiveMap', 'alphaMap', 'bumpMap'];

/** Roll a finish along (the corridor rushing past): u, v in the geometry's own uvs, every picture together. */
export function slide(m, u, v) {
  for (const t of new Set([m.map, m.normalMap, m.roughnessMap])) {
    if (!t) continue;
    t.offset.x = (t.offset.x + u * t.repeat.x) % 1;
    t.offset.y = (t.offset.y + v * t.repeat.y) % 1;
  }
}

/** Geometries (already where they go) as one mesh. */
export function welded(geos, mat) {
  const list = geos.every((g) => g.index) ? geos : geos.map((g) => (g.index ? g.toNonIndexed() : g));
  const geo = list.length === 1 ? list[0] : mergeGeometries(list, false);
  if (list.length > 1) for (const g of new Set([...geos, ...list])) g.dispose();
  geo.computeBoundingSphere();
  return new THREE.Mesh(geo, mat);
}

// ---------- 🪑 the hall's real furniture, in a room ----------
let props = null;
let pending = true;
hallProps() // (the hall's own promise: one file, one clock)
  .then((p) => (props = p), () => {}) // (never came: every room has its own to put up; furniture3d.js says so)
  .then(() => (pending = false));
/** Is it still on its way? (Then a room that wants it is better built in a moment: a wing's `wait`.) */
export const propsPending = () => pending;

// a prop's geometry as plain arrays (the file's are interleaved, and those won't merge)
const plains = new Map();
function plain(src) {
  let g = plains.get(src);
  if (g) return g;
  plains.set(src, (g = new THREE.BufferGeometry()));
  for (const [name, a] of Object.entries(src.attributes)) {
    const out = new Float32Array(a.count * a.itemSize);
    const get = ['getX', 'getY', 'getZ', 'getW'].slice(0, a.itemSize);
    for (let i = 0; i < a.count; i++) get.forEach((f, k) => (out[i * a.itemSize + k] = a[f](i)));
    g.setAttribute(name, new THREE.BufferAttribute(out, a.itemSize));
  }
  if (src.index) g.setIndex(Array.from(src.index.array));
  return g;
}

// a room's own copy of a prop's material: it can be thrown away with the room, and the hall's stays
// as it is. (The pictures' pixels are shared: a copy of one costs nothing on the graphics card)
function own(m) {
  const c = m.clone();
  c.toneMapped = m.toneMapped;
  c.onBeforeCompile = m.onBeforeCompile; // (a copy leaves these behind: the slots' polish, furniture3d.js)
  c.customProgramCacheKey = m.customProgramCacheKey;
  const had = new Map();
  for (const k of MAPS) {
    if (!m[k]) continue;
    if (!had.has(m[k])) {
      const t = m[k].clone();
      t.version = 1; // (something to send; not needsUpdate, that'd send the shared pixels all over again)
      had.set(m[k], t);
    }
    c[k] = had.get(m[k]);
  }
  return c;
}

// …and moved along its sheet of pictures (the slots' glass and signs: four or eight themes to a sheet)
function shifted(g, shift) {
  const uv = shift && g.attributes.uv;
  if (uv) for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) + shift[0], uv.getY(i) + shift[1]);
  return g;
}

/** Where a slot theme (its number in furniture3d.js THEMES) is on its sheet: its glass (0-3 are slotGlassA, 4-7 slotGlassB) and its lit sign. */
export const glassOf = (theme) => [(theme & 1) / 2, ((theme >> 1) & 1) / 2];
export const topperOf = (theme) => [(theme & 1) / 2, (theme >> 1) / 4];

/**
 * Furniture that just stands there: [[name, Matrix4, shift], …] (names: furniture3d.js hallProps();
 * shift: along its sheet, if it wears one) as one mesh per material, however many there are of
 * however many kinds. null if the models aren't here.
 */
export function pieces(list) {
  if (!props || !list.every(([name]) => props[name]?.length)) return null;
  const by = new Map(); // material → its geometries
  for (const [name, m, shift] of list) {
    for (const { geometry, material } of props[name]) {
      if (!by.has(material)) by.set(material, []);
      by.get(material).push(shifted(plain(geometry).clone(), shift).applyMatrix4(m));
    }
  }
  return [...by].map(([m, geos]) => welded(geos, own(m)));
}

/** Furniture that moves: n of a prop, an InstancedMesh per material (set their matrices yourself). null: no models. */
export function crowd(name, n, shift) {
  if (!props?.[name]?.length) return null;
  return props[name].map(({ geometry, material }) => new THREE.InstancedMesh(shifted(plain(geometry).clone(), shift), own(material), n));
}

/** The real slot cabinet's reel window, [its four corners] in the cabinet's own units, a hair in front of the glass. */
export const WINDOW = { w: 5.43, h: 3.25, at: [-0.022, 5.362, 1.56], tilt: -0.1756 };

const m4 = new THREE.Matrix4();
/** A box w × h × d centred on (x, y, z), turned, ready to be merged: its uvs are a finish's. */
export function slab(key, w, h, d, x, y, z, rx = 0, ry = 0, rz = 0) {
  const g = new THREE.BoxGeometry(w, h, d);
  tileUV(g, key); // (before it's turned: the grain runs with the board)
  if (rx || ry || rz) g.applyMatrix4(m4.makeRotationFromEuler(new THREE.Euler(rx, ry, rz)));
  return g.translate(x, y, z);
}
