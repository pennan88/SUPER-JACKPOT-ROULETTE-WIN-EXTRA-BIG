// 🗿 Just the head, please. Dave's, Grandma's, your date's (or an arm of Dave's),
// off the real people (body3d.js): for the places they turn up without the rest of them, popping out
// of a slot machine in the arcade (arcade3d.js) or drifting past the moon (dream3d.js).
//
// Each is a still geometry in everybody's own material: no pictures and no shaders of its own.
// If the real people never came, there's a moulded one, like a face off a fairground stall.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildAvatar, disposeAvatar } from './avatar.js';
import { freeze, ready, stillMaterial } from './body3d.js';
import { buildDave } from './dave.js';

const NECK = 1.47; // (avatar units, from the hips: a collar's worth of shirt comes along)
const HIGH = 2.0; // …and about where their eyes are

// each is made once and kept: getting somebody dressed is the slow part (scale the mesh, not the geometry)
const shelf = new Map();
const made = (key, make) => shelf.get(key) ?? (shelf.set(key, make()), shelf.get(key));
/** Have these ready before anybody asks, one every time the browser's got a moment: bust()'s arguments, or 'arm'. then(): they all are. */
export function warmBusts(list, then = null) {
  const idle = (fn) => (window.requestIdleCallback ? requestIdleCallback(fn) : setTimeout(fn, 400));
  const next = () => {
    const it = list.shift();
    if (!it) return void then?.();
    try {
      it === 'arm' ? reachingArm() : bust(...it);
    } catch (e) {
      console.warn('busts', e);
    }
    idle(next);
  };
  idle(next);
}

/** Only the triangles with every corner in: keep(x, y, z) */
function snip(g, keep) {
  const P = g.attributes.position;
  const map = new Map();
  const idx = [];
  const ok = Uint8Array.from({ length: P.count }, (_, i) => (keep(P.getX(i), P.getY(i), P.getZ(i), i) ? 1 : 0));
  const at = (i) => map.get(i) ?? (map.set(i, map.size), map.size - 1);
  for (let i = 0; i < g.index.count; i += 3) {
    const t = [g.index.getX(i), g.index.getX(i + 1), g.index.getX(i + 2)];
    if (t.every((v) => ok[v])) idx.push(...t.map(at));
  }
  const out = new THREE.BufferGeometry();
  for (const [name, a] of Object.entries(g.attributes)) {
    const arr = new a.array.constructor(map.size * a.itemSize);
    for (const [from, to] of map) for (let k = 0; k < a.itemSize; k++) arr[to * a.itemSize + k] = a.array[from * a.itemSize + k];
    out.setAttribute(name, new THREE.BufferAttribute(arr, a.itemSize, a.normalized));
  }
  out.setIndex(idx);
  g.dispose();
  return out;
}

// at the origin, arms down, looking straight ahead
function still(a) {
  a.root.scale.setScalar(1);
  a.root.position.set(0, 0, 0);
  a.root.rotation.set(0, 0, 0);
  a.head.rotation.set(0, 0, 0);
}

/**
 * A head: { geometry, material }, facing +z, its eyes about level with the origin, about a unit tall
 * from the collar to the top of the hair. gilt: cast in gold.
 */
export function bust(look, { gilt = false } = {}) {
  return made(JSON.stringify([look, gilt]), () => cast(look, gilt));
}
function cast(look, gilt) {
  if (!ready()) return { geometry: moulded(look, gilt), material: plain() };
  const a = look === 'dave' ? buildDave() : buildAvatar({ ...look, held: null, back: null });
  still(a);
  const g = snip(freeze(a, { near: true }), (x, y, z) => y > NECK + Math.max(0, Math.hypot(x, z * 0.8) - 0.2) * 0.9).translate(0, -HIGH, 0);
  g.scale(1.1, 1.1, 1.1);
  if (gilt) {
    const { color, finish } = g.attributes;
    for (let i = 0; i < color.count; i++) {
      // (the shadows of his stubble stay: it's a good likeness)
      const l = Math.min(1, 0.55 + 0.75 * (color.getX(i) * 0.4 + color.getY(i) * 0.45 + color.getZ(i) * 0.15));
      color.setXYZ(i, 1.15 * l, 0.72 * l, 0.2 * l);
      finish.setXY(i, 0.28, 0.9);
    }
  }
  const material = stillMaterial(a.person.sex);
  disposeAvatar(a);
  return done({ geometry: g, material });
}

/** An arm of Dave's, sleeve and all, reaching straight up (its wrist at the origin, its palm to -x), in avatar units. */
export const reachingArm = () => made('arm', stretch);
function stretch() {
  if (!ready()) {
    const hand = [new THREE.SphereGeometry(0.16, 14, 10).scale(0.5, 1.1, 0.9).translate(0, 0.1, 0), new THREE.CylinderGeometry(0.1, 0.14, 0.9, 12).translate(0, -0.4, 0)];
    for (let i = 0; i < 4; i++) hand.push(new THREE.CapsuleGeometry(0.035, 0.2, 3, 6).translate(0, 0.32, -0.1 + i * 0.065));
    return done({ geometry: tinted(hand.map((g) => [g, 0xf1c27d])), material: plain() });
  }
  const a = buildDave();
  still(a);
  // (straight out to the side first, as if there's a chip over there; then the lot's stood on end)
  a.armR.g.rotation.set(0, 0, Math.PI / 2);
  Object.assign(a.armR, { hand2: 'flat', at: [1.5, 1.3, 0.05], point: [1, 0, 0], palm: [0, -1, 0], elbow: [0, -0.2, -1] });
  const g = freeze(a, { near: true, arm: 'l' });
  const w = g.userData.arm;
  const from = g.userData.shoulder.x + 0.1;
  g.userData = {};
  const p = g.attributes.position;
  let tip = 0;
  for (let i = 0; i < p.count; i++) if (w[i] > 0.5) tip = Math.max(tip, p.getX(i));
  const geometry = snip(g, (x, y, z, i) => w[i] > 0.5 && x > from);
  geometry.computeBoundingBox();
  const c = geometry.boundingBox.getCenter(new THREE.Vector3());
  geometry.translate(0.32 - tip, -c.y, -c.z).rotateZ(Math.PI / 2).rotateY(Math.PI);
  const material = stillMaterial(a.person.sex);
  disposeAvatar(a);
  return done({ geometry, material });
}
const done = (b) => (b.geometry.computeBoundingSphere(), b.geometry.computeBoundingBox(), b);

// ---------- 🎪 the moulded ones ----------
let paint = null;
const plain = () => (paint ??= Object.assign(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4 }), { dispose() {}, userData: { shared: true, keep: true } }));
function tinted(list) {
  const c = new THREE.Color();
  const parts = list.map(([g, hex]) => {
    c.set(hex);
    const n = g.attributes.position.count;
    return g.setAttribute('color', new THREE.BufferAttribute(Float32Array.from({ length: n * 3 }, (_, i) => [c.r, c.g, c.b][i % 3]), 3));
  });
  const g = mergeGeometries(parts, false);
  parts.forEach((x) => x.dispose());
  return g;
}
function moulded(look, gilt) {
  const l = look === 'dave' ? { skin: '#f1c27d', hairColor: '#6b4423', facial: 'stubble', hat: 'davetie' } : look;
  const of = (c) => (gilt ? 0xd9a53a : c);
  const ball = (r, x, y, z, c, [sx, sy, sz] = [1, 1, 1]) => [new THREE.SphereGeometry(r, 20, 14).scale(sx, sy, sz).translate(x, y, z), of(c)];
  const skin = l.skin ?? '#f1c27d';
  const hair = l.hairColor ?? '#3a2a1a';
  const list = [ball(0.45, 0, 0, 0, skin, [0.92, 1.08, 0.95]), ball(0.46, 0, 0.12, -0.07, hair, [0.97, 1, 0.98]), ball(0.09, 0, -0.06, 0.44, skin), ball(0.09, 0, -0.24, 0.38, '#8a2a2a', [1.5, 0.35, 0.5])];
  for (const s of [-1, 1]) list.push(ball(0.085, s * 0.16, 0.06, 0.37, '#ffffff'), ball(0.045, s * 0.16, 0.06, 0.44, '#20180f'), ball(0.1, s * 0.42, -0.02, 0, skin, [0.4, 1, 0.8]));
  if (l.hair === 'bun') list.push(ball(0.2, 0, 0.6, -0.1, hair));
  if (l.facial) list.push(ball(0.3, 0, -0.32, 0.12, hair, [1.1, 0.7, 1]));
  if (l.hat === 'davetie') list.push([new THREE.TorusGeometry(0.45, 0.05, 8, 28).rotateX(Math.PI / 2 + 0.1).translate(0, 0.2, -0.02), of('#c0182a')]);
  return done({ geometry: tinted(list) }).geometry;
}
