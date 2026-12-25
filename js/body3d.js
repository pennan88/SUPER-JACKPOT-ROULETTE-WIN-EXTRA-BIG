// 🧍 REAL PEOPLE: everybody in the casino (you, the dealers, your friends, Dave) is one of two bodies
// (Quaternius' Universal Base Characters, CC0) in clothes cut and hung for them, moved by real walks
// and real sitting about (his Universal Animation Library, CC0). See CREDITS.md.
//
// One person, one skinned mesh, one draw: the skin, the hair, the clothes, the hat and the chain are
// sewn into a single piece the moment they're built. One picture for everybody of the same body
// (greys, mostly): the colours ride along in the vertices, and so does how shiny each bit is.
//
// Everybody who poses people (the dealer dealing, Dave staggering, the bottle girls dancing) still
// turns the same simple puppet they always did: { root, body, head, armL, armR, legs } (avatar.js).
// Here the puppet's strings pull on a real skeleton: legs that swing become a walk with knees in it,
// arms that point somewhere get elbows, and whatever's left alone just breathes and shifts about.
// What's hung on the puppet (a tray on armR.g, steam on head) ends up in the real hand, on the real head.

import * as THREE from 'three';
import { surface } from './surface3d.js';
import { ALONG, BONES, ELBOW, FIST_AT, JOINTS, half, knuckles, whole } from './hand-rig.js';

const DIR = new URL('../assets/people/', import.meta.url);
export const EYE = 2.0; // (avatar units, from the hips: you3d.js AV_EYE and AV_SOLE, and every stool in the place)
export const SOLE = 1.53;
const HEAD_K = 1.14; // heads a touch bigger than life: faces read from across the table
const SEAT = 0.23; // sat down, the hip joints are this far over the seat
const OLD_HAND = 0.95; // how far down the puppet's straight arm its hand is

// ---------- fetching them ----------
let LIB = null; // { m, f, moves } once they're in
async function fetchPeople() {
  const get = (f) => fetch(new URL(f, DIR)).then((r) => (r.ok ? r : Promise.reject(new Error(`${f}: ${r.status}`))));
  const pic = async (f, srgb) => {
    const img = new Image();
    img.src = new URL(f, DIR).href;
    await img.decode();
    const t = new THREE.Texture(img);
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    t.needsUpdate = true;
    t.userData.shared = t.userData.keep = true;
    t.dispose = () => {}; // (everybody's wearing it: whoever's thrown away, it stays)
    return t;
  };
  const [meta, bin, hands, mc, mn, fc, fn] = await Promise.all([
    get('people.json').then((r) => r.json()),
    get('people.bin').then((r) => r.arrayBuffer()),
    get('hands.bin').then((r) => r.arrayBuffer()),
    pic('m.webp', true),
    pic('m_n.webp', false),
    pic('f.webp', true),
    pic('f_n.webp', false),
  ]);
  return [meta, bin, { m: [mc, mn], f: [fc, fn] }, hands];
}
/** The files, unpacked. (Also how scripts outside the browser get at them.) */
export function open(meta, bin, pics, hands) {
  const mv = meta.moves;
  LIB = { moves: { ...mv, data: new Int16Array(bin, mv.at, mv.n) }, hand: hands ? sculpture(hands) : LIB?.hand }; // (cut-tank.mjs does without them)
  for (const s of ['m', 'f']) LIB[s] = body(meta[s], bin, pics[s]);
  return LIB;
}
/** Are they in? (If not, avatar.js builds the old chunky people: nobody's ever missing.) */
export const ready = () => !!LIB;
// (who fetches them, and waits: the very end of this file, once everything in it exists)

// ---------- a little quaternion arithmetic, in flat arrays (no garbage: it's every person, every frame) ----------
const qmul = (o, i, a, j, b, k) => {
  const ax = a[j], ay = a[j + 1], az = a[j + 2], aw = a[j + 3];
  const bx = b[k], by = b[k + 1], bz = b[k + 2], bw = b[k + 3];
  o[i] = aw * bx + ax * bw + ay * bz - az * by;
  o[i + 1] = aw * by - ax * bz + ay * bw + az * bx;
  o[i + 2] = aw * bz + ax * by - ay * bx + az * bw;
  o[i + 3] = aw * bw - ax * bx - ay * by - az * bz;
};
const qrot = (o, i, q, j, x, y, z) => {
  const qx = q[j], qy = q[j + 1], qz = q[j + 2], qw = q[j + 3];
  const tx = 2 * (qy * z - qz * y), ty = 2 * (qz * x - qx * z), tz = 2 * (qx * y - qy * x);
  o[i] = x + qw * tx + qy * tz - qz * ty;
  o[i + 1] = y + qw * ty + qz * tx - qx * tz;
  o[i + 2] = z + qw * tz + qx * ty - qy * tx;
};
/** o = a → b, t of the way (near enough a slerp, and always the short way round). */
const qmix = (o, i, a, j, b, k, t) => {
  const s = a[j] * b[k] + a[j + 1] * b[k + 1] + a[j + 2] * b[k + 2] + a[j + 3] * b[k + 3] < 0 ? -t : t;
  const u = 1 - t;
  let x = a[j] * u + b[k] * s, y = a[j + 1] * u + b[k + 1] * s, z = a[j + 2] * u + b[k + 2] * s, w = a[j + 3] * u + b[k + 3] * s;
  const l = 1 / (Math.sqrt(x * x + y * y + z * z + w * w) || 1);
  o[i] = x * l; o[i + 1] = y * l; o[i + 2] = z * l; o[i + 3] = w * l;
};
const qeuler = (o, i, e, k = 1) => {
  const c1 = Math.cos((e.x * k) / 2), c2 = Math.cos((e.y * k) / 2), c3 = Math.cos((e.z * k) / 2);
  const s1 = Math.sin((e.x * k) / 2), s2 = Math.sin((e.y * k) / 2), s3 = Math.sin((e.z * k) / 2);
  o[i] = s1 * c2 * c3 + c1 * s2 * s3;
  o[i + 1] = c1 * s2 * c3 - s1 * c2 * s3;
  o[i + 2] = c1 * c2 * s3 + s1 * s2 * c3;
  o[i + 3] = c1 * c2 * c3 - s1 * s2 * s3;
};
const qaxis = (o, i, x, y, z, a) => {
  const s = Math.sin(a / 2);
  o[i] = x * s; o[i + 1] = y * s; o[i + 2] = z * s; o[i + 3] = Math.cos(a / 2);
};
/** The turn whose x and y axes are (a) and (b): both unit, square to each other. */
const qbasis = (o, i, ax, ay, az, bx, by, bz) => {
  const cx = ay * bz - az * by, cy = az * bx - ax * bz, cz = ax * by - ay * bx;
  const t = ax + by + cz;
  let x, y, z, w;
  if (t > 0) { const s = 0.5 / Math.sqrt(t + 1); w = 0.25 / s; x = (bz - cy) * s; y = (cx - az) * s; z = (ay - bx) * s; }
  else if (ax > by && ax > cz) { const s = 2 * Math.sqrt(1 + ax - by - cz); w = (bz - cy) / s; x = 0.25 * s; y = (bx + ay) / s; z = (cx + az) / s; }
  else if (by > cz) { const s = 2 * Math.sqrt(1 + by - ax - cz); w = (cx - az) / s; x = (bx + ay) / s; y = 0.25 * s; z = (cy + bz) / s; }
  else { const s = 2 * Math.sqrt(1 + cz - ax - by); w = (ay - bx) / s; x = (cx + az) / s; y = (cy + bz) / s; z = 0.25 * s; }
  o[i] = x; o[i + 1] = y; o[i + 2] = z; o[i + 3] = w;
};
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
/** 0 at a, 1 at b (either way round), eased in between. */
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// ---------- a body ----------
const isArm = (n) => /^(lowerarm|hand|index|middle|ring|pinky|thumb)_/.test(n);
const isLimb = (n) => isArm(n) || /^upperarm_/.test(n); // (all of it, from the shoulder: your own arms are a thing of their own, hands3d.js)
const isFinger = (n) => /^(index|middle|ring|pinky|thumb)_/.test(n);

function body(meta, bin, [map, normalMap]) {
  const names = meta.joints;
  const J = Object.fromEntries(names.map((n, i) => [n, i]));
  const headY = meta.bones.Head[1];
  const eyeY = headY + (meta.eye[1] - headY) * HEAD_K;
  const sole = -0.014;
  const U = (EYE + SOLE) / (eyeY - sole); // metres → avatar units: their eyes where yours are, soles on the floor
  const Y0 = -SOLE - sole * U;
  const at = ([x, y, z]) => [x * U, y * U + Y0, z * U];
  const rest = new Float32Array(names.length * 3);
  names.forEach((n, i) => rest.set(at(meta.bones[n]), i * 3));
  const B = {
    names, J, U, Y0, rest,
    meta, bin,
    parts: {},
    head: at(meta.bones.Head),
    // the middle of the skull, the eyes and the mouth, on the bigger head
    skull: null, eye: null, mouth: null,
    arm: names.map(isArm),
    limb: names.map(isLimb),
    finger: names.map(isFinger),
    sleeve: names.map((n) => (/^lowerarm/.test(n) ? 0.84 : /^upperarm/.test(n) ? 0.94 : 0)), // (their coats came out a size too big)
  };
  const onHead = (p) => p.map((v, i) => B.head[i] + (v - B.head[i]) * HEAD_K);
  B.skull = onHead(at(meta.skull));
  B.eye = onHead(at(meta.eye));
  B.mouth = onHead(at(meta.mouth));
  // which way each bone runs (its girth goes round that)
  const next = { pelvis: 'spine_01', spine_01: 'spine_02', spine_02: 'spine_03', spine_03: 'neck_01', neck_01: 'Head' };
  for (const s of ['l', 'r']) Object.assign(next, { [`clavicle_${s}`]: `upperarm_${s}`, [`upperarm_${s}`]: `lowerarm_${s}`, [`lowerarm_${s}`]: `hand_${s}`, [`thigh_${s}`]: `calf_${s}`, [`calf_${s}`]: `foot_${s}` });
  B.dir = names.map((n) => {
    if (!next[n]) return null;
    const v = [0, 1, 2].map((k) => rest[J[next[n]] * 3 + k] - rest[J[n] * 3 + k]);
    const l = Math.hypot(...v);
    return v.map((x) => x / l);
  });
  B.skeleton = bones(B);
  B.mat = cloth(map, normalMap); // (skinned)
  B.still = cloth(map, normalMap); // (the same, for the ones who never move: its own shader, so its own material)
  B.near = cloth(map, normalMap, 'near'); // (your own two arms, right under your nose)
  B.top = cloth(map, normalMap, 'top'); // (…and the shoulders they're on, when it's you looking down at them)
  B.own = cloth(map, normalMap, 'own'); // (…the same, on the rest of you, where a game wants you in one piece: opts.arms)
  return B;
}
// (a layer over a layer: a hair further out, so nothing pokes through)
const LIFT = { lapels: 0.016, shawl: 0.016, shirtfront: -0.02, tank: 0.014, tankrib: 0.016, pocket: -0.03, belt: 0.014, zip: 0.004, buttons: 0.006, collar: 0.004 };
/** Every loose edge of a piece of cloth (next: from which vertex to which), and which vertices are really the same one (id). */
function edges(P, I, n) {
  const at = new Map();
  const id = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    const k = `${Math.round(P[i * 3] * 500)},${Math.round(P[i * 3 + 1] * 500)},${Math.round(P[i * 3 + 2] * 500)}`;
    if (!at.has(k)) at.set(k, i);
    id[i] = at.get(k);
  }
  const next = new Map();
  const seen = new Set();
  for (let t = 0; t < I.length; t += 3) for (let e = 0; e < 3; e++) seen.add(id[I[t + e]] * 65536 + id[I[t + ((e + 1) % 3)]]);
  for (const k of seen) {
    const a = Math.floor(k / 65536), b = k % 65536;
    if (a !== b && !seen.has(b * 65536 + a)) next.set(a, b);
  }
  return { id, next };
}
/** Which way a triangle faces, as long as it's big. */
function across(P, a, b, c) {
  const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
  return [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
}
/** Is it a bit of edge folded back on itself? (Then it doesn't face where its corners say.) */
function folded(P, N, a, b, c) {
  const [x, y, z] = across(P, a, b, c);
  return x * (N[a] + N[b] + N[c]) + y * (N[a + 1] + N[b + 1] + N[c + 1]) + z * (N[a + 2] + N[b + 2] + N[c + 2]) < Math.hypot(x, y, z);
}
/** The turned-in edges came out facing the wrong way: a black line round every hem and cuff. Which way
 *  they really face is worked out from the cloth round about. */
function iron(P, N, I, n) {
  const { id } = edges(P, I, n), G = new Float32Array(n * 3);
  for (let t = 0; t < I.length; t += 3) {
    const n = across(P, I[t] * 3, I[t + 1] * 3, I[t + 2] * 3);
    for (let e = t; e < t + 3; e++) for (let k = 0; k < 3; k++) G[id[I[e]] * 3 + k] += n[k];
  }
  for (let i = 0; i < n; i++) {
    const o = id[i] * 3, l = Math.hypot(G[o], G[o + 1], G[o + 2]);
    if (l > 1e-9 && (G[o] * N[i * 3] + G[o + 1] * N[i * 3 + 1] + G[o + 2] * N[i * 3 + 2]) / l < 0.6) for (let k = 0; k < 3; k++) N[i * 3 + k] = G[o + k] / l;
  }
}
/** Straight hems: the edges of cloth that's been cut down to so few triangles come out ragged. Every
 *  loose edge (round the waist, each wrist, each ankle) is run through the sewing machine again. */
function hems(B, name, P, J, I, n) {
  const { id, next } = edges(P, I, n);
  const { rest, J: bone } = B;
  while (next.size) {
    const [first] = next.keys();
    const loop = [];
    for (let v = first; v !== undefined && loop.length < 400; ) {
      loop.push(v);
      const w = next.get(v);
      next.delete(v);
      v = w;
    }
    if (loop.length < 8) continue;
    // which end of them is it, and which way's that?
    const c = [0, 1, 2].map((k) => loop.reduce((sum, i) => sum + P[i * 3 + k], 0) / loop.length);
    const side = c[0] > 0 ? 'l' : 'r';
    let end;
    if (name === 'trousers') end = c[1] < -1 ? ['calf_', 'foot_'] : null;
    else if (Math.abs(c[0]) < 0.1) end = c[1] < rest[bone.spine_01 * 3 + 1] ? ['', ''] : null;
    else end = name === 'tee' || name === 'teeprint' ? ['upperarm_', 'lowerarm_'] : ['lowerarm_', 'hand_'];
    if (!end) continue;
    let d = [0, -1, 0];
    if (end[0]) {
      const a = bone[end[0] + side] * 3, b = bone[end[1] + side] * 3;
      d = [0, 1, 2].map((k) => rest[b + k] - rest[a + k]);
      const l = Math.hypot(...d);
      d = d.map((v) => v / l);
    }
    const along = (i) => P[i * 3] * d[0] + P[i * 3 + 1] * d[1] + P[i * 3 + 2] * d[2];
    const m = loop.length;
    let L = loop.map(along);
    for (let k = 0; k < 14; k++) L = L.map((v, i) => (L[(i + m - 1) % m] + 2 * v + L[(i + 1) % m]) / 4);
    if (name === 'trousers') L = L.map((v) => v + 0.05); // (long enough to break on the shoe)
    else if (end[0] === 'lowerarm_') L = L.map((v) => v + 0.06); // (…and cover the wrist)
    const at = new Map(loop.map((v, i) => [v, L[i]]));
    const far = Math.min(...L) - 0.05;
    for (let i = 0; i < n; i++) {
      const l = along(i);
      let to = at.get(id[i]);
      if (to === undefined) {
        // the cloth just above it doesn't hang out from under it either
        if (l < far || (end[0] && P[i * 3] * c[0] < 0)) continue;
        let best = 1e9;
        for (let k = 0; k < m; k++) {
          const v = loop[k] * 3;
          const q = (P[v] - P[i * 3]) ** 2 + (P[v + 1] - P[i * 3 + 1]) ** 2 + (P[v + 2] - P[i * 3 + 2]) ** 2;
          if (q < best) (best = q), (to = L[k] - 0.012);
        }
        if (l <= to || best > 0.06) continue;
      }
      for (let k = 0; k < 3; k++) P[i * 3 + k] += d[k] * (to - l);
    }
  }
}
/** Cloth hangs off a behind, it doesn't get in between. */
function seat(B, P, n) {
  const top = B.rest[B.J.spine_01 * 3 + 1] + 0.1;
  const back = [];
  for (let i = 0; i < n; i++) if (P[i * 3 + 1] < top && P[i * 3 + 2] < 0 && Math.abs(P[i * 3]) > 0.1 && Math.abs(P[i * 3]) < 0.3) back.push(P[i * 3 + 1], P[i * 3 + 2]);
  for (let i = 0; i < n; i++) {
    const x = Math.abs(P[i * 3]), y = P[i * 3 + 1];
    if (x > 0.2 || y > top || P[i * 3 + 2] > 0) continue;
    let z = 0;
    for (let k = 0; k < back.length; k += 2) if (Math.abs(back[k] - y) < 0.07 && back[k + 1] < z) z = back[k + 1];
    if (P[i * 3 + 2] > z) P[i * 3 + 2] += (z - P[i * 3 + 2]) * smooth(0.2, 0.1, x) * smooth(top, top - 0.15, y);
  }
}
/** 👕 A shirt's neckline goes all the way in to its collar: no gap between the two to see down. */
const NECKLINE = { tee: 'crew', teeprint: 'collar', sweater: 'stand' };
function neckline(B, collar, P, J, W, I, n) {
  const id = new Int32Array(n), at = new Map(), edges = new Map();
  for (let i = 0; i < n; i++) {
    const k = [0, 1, 2].map((c) => Math.round(P[i * 3 + c] * 2000)).join();
    id[i] = at.get(k) ?? (at.set(k, i), i);
  }
  for (let t = 0; t < I.length; t++) {
    const a = id[I[t]], b = id[I[t % 3 === 2 ? t - 2 : t + 1]], k = Math.min(a, b) * n + Math.max(a, b);
    edges.set(k, (edges.get(k) || 0) + 1);
  }
  const rim = new Set();
  for (const [k, c] of edges) if (c === 1) rim.add(Math.floor(k / n)).add(k % n);
  const low = B.rest[B.J.neck_01 * 3 + 1] - 0.35, C = collar.P;
  const from = P.slice();
  for (let i = 0; i < n; i++) {
    const v = id[i] * 3;
    if (!rim.has(id[i]) || from[v + 1] < low || Math.abs(from[v]) > 0.45) continue;
    let best = 0.16 ** 2, c = -1;
    for (let q = 0; q < collar.n; q++) {
      const d = (C[q * 3] - from[v]) ** 2 + (C[q * 3 + 1] - from[v + 1]) ** 2 + (C[q * 3 + 2] - from[v + 2]) ** 2;
      if (d < best) (best = d), (c = q);
    }
    if (c < 0) continue;
    for (let k = 0; k < 3; k++) P[i * 3 + k] = C[c * 3 + k];
    for (let k = 0; k < 4; k++) (J[i * 4 + k] = collar.J[c * 4 + k]), (W[i * 4 + k] = collar.W[c * 4 + k]);
  }
}
/** One of their parts (a head, a tee, a haircut), unpacked the first time somebody wears it. */
function part(B, name, lod) {
  const key = `${name}|${lod}`;
  const had = B.parts[key];
  if (had) return had;
  if (name === 'shoes') return (B.parts[key] = shoes(B, lod));
  const m = B.meta.parts[name][lod];
  const view = (T, [o, n]) => new T(B.bin, B.meta.base + o, n);
  if (m.sewn) return (B.parts[key] = { name, slot: m.slot, n: m.n, P: view(Float32Array, m.p), N: view(Float32Array, m.nrm), UV: view(Float32Array, m.uv), J: view(Uint8Array, m.j), W: view(Uint8Array, m.w), I: view(Uint16Array, m.i), X: null, join: null }); // (the tank top: see cutout)
  const p = view(Int16Array, m.p), nr = view(Int8Array, m.nrm), uv = view(Uint16Array, m.uv);
  const n = m.n;
  const P = new Float32Array(n * 3), N = new Float32Array(n * 3), UV = new Float32Array(n * 2);
  let J = view(Uint8Array, m.j), W = view(Uint8Array, m.w);
  const hd = B.J.Head;
  for (let i = 0; i < n; i++) {
    let x = (p[i * 3] / 10000) * B.U, y = (p[i * 3 + 1] / 10000) * B.U + B.Y0, z = (p[i * 3 + 2] / 10000) * B.U;
    let h = 0;
    for (let k = 0; k < 4; k++) if (J[i * 4 + k] === hd) h += W[i * 4 + k] / 255;
    h *= HEAD_K - 1;
    P[i * 3] = x + (x - B.head[0]) * h;
    P[i * 3 + 1] = y + (y - B.head[1]) * h;
    P[i * 3 + 2] = z + (z - B.head[2]) * h;
    const l = 1 / (Math.hypot(nr[i * 3], nr[i * 3 + 1], nr[i * 3 + 2]) || 1);
    for (let k = 0; k < 3; k++) N[i * 3 + k] = nr[i * 3 + k] * l;
    UV[i * 2] = uv[i * 2] / 65535;
    UV[i * 2 + 1] = uv[i * 2 + 1] / 65535;
  }
  const I = view(Uint16Array, m.i);
  if (/^(tee|teeprint|tank|sweater|jacket|trousers)$/.test(name)) hems(B, name, P, J, I, n);
  if (/^(tee|teeprint|sweater|jacket)$/.test(name)) seat(B, P, n);
  if (name === 'belt')
    // (hers came out tied round her elbows too: back in to the waist)
    for (let i = 0; i < n; i++) {
      const x = P[i * 3], z = P[i * 3 + 2] + 0.05;
      const s = Math.hypot(x / 0.4, z / 0.35);
      if (s > 1) (P[i * 3] = (x * (1 + (s - 1) * 0.06)) / s), (P[i * 3 + 2] = (z * (1 + (s - 1) * 0.06)) / s - 0.05);
    }
  if (name === 'teeprint')
    // 🌺 the print's laid on from the front (and the back), round the sides
    for (let i = 0; i < n; i++) {
      UV[i * 2] = 0.875 + clamp(P[i * 3] * (1 - P[i * 3 + 2] * 0.9) * 1.15, -0.99, 0.99) * 0.124;
      UV[i * 2 + 1] = 0.25 + clamp((P[i * 3 + 1] - 0.8) * 1.15, -0.99, 0.99) * 0.124;
    }
  const lift = LIFT[name] ?? (lod && /^h_(buzz|spiky|afro|ponytail)$/.test(name) ? 0.014 : 0); // (cropped hair from far off is so few triangles that the scalp came through)
  if (lift) for (let i = 0; i < n * 3; i++) P[i] += N[i] * lift;
  if (NECKLINE[name]) (J = J.slice()), (W = W.slice()), neckline(B, part(B, NECKLINE[name], lod), P, J, W, I, n);
  // where a forearm's joined to its hand (or a chest to its neck) it's not tucked in under anything,
  // or there'd be a slit there
  let join = null;
  const other = { forearms: 'hands', bust: 'head', shoulders: 'head' }[name];
  if (other) {
    const h = view(Int16Array, B.meta.parts[other][lod].p);
    const at = new Set();
    for (let i = 0; i < h.length; i += 3) at.add(`${h[i]},${h[i + 1]},${h[i + 2]}`);
    join = Uint8Array.from({ length: n }, (_, i) => +at.has(`${p[i * 3]},${p[i * 3 + 1]},${p[i * 3 + 2]}`));
  }
  if (!lod && !/^(head|bust|shoulders|forearms|hands|legs|trousers|shoes|eyes|brows|h_|shirtfront)/.test(name)) iron(P, N, I, n);
  return (B.parts[key] = { name, slot: m.slot, n, P, N, UV, J, W, I, X: m.x ? view(Uint8Array, m.x) : null, join });
}

/**
 * 🧳 Everybody's clothes, hair and hands, unpacked ahead of time: one bit per go (true: there's more).
 * So the first tux of the night isn't unpacked on the frame somebody walks in wearing it.
 */
let suitcase = null;
export function unpack() {
  if (!LIB) return false;
  suitcase ??= [LIB.m, LIB.f].flatMap((B) => Object.keys(B.meta.parts).flatMap((name) => [[B, name, 0], [B, name, 1]]).concat([[B, 'yours']]));
  if (suitcase.length) suitcase[0].length < 3 ? ownArms(suitcase.shift()[0]) : part(...suitcase.shift());
  return suitcase.length > 0;
}

// ---------- 🤲 your own two arms, up close ----------
/** hands.bin (scripts/make-hands.mjs), opened: one right hand and arm, in millimetres (hand-rig.js). */
function sculpture(buf) {
  const [n, ni] = new Uint32Array(buf, 0, 2);
  let at = 8;
  const next = (T, k) => { const a = new T(buf, at, k); at += a.byteLength; return a; };
  return { n, P: next(Int16Array, n * 3), U: next(Int16Array, n * 2), I: next(Uint16Array, ni), N: next(Int8Array, n * 3), C: next(Uint8Array, n * 3), J: next(Uint8Array, n * 4), W: next(Uint8Array, n * 4) };
}
/**
 * That, as this body's own two (the left one's the right one in a mirror), where its arms were cut. What
 * goes with it: rest (where every bone of it is: the body's own first, then BONES for each arm), arms
 * (for solve(): a hand of its own on the end of each) and thin (from the middle of the arm to each
 * knot of it: how it gets thicker or thinner).
 */
function ownArms(B) {
  if (B.yours) return B.yours;
  const S = B.skeleton.init(), H = LIB.hand, n = H.n, nj = B.names.length;
  const P = new Float32Array(n * 6), N = new Float32Array(n * 6), thin = new Float32Array(n * 6), X = new Float32Array(n * 2), J = new Uint8Array(n * 8), W = new Uint8Array(n * 8), I = new Uint32Array(H.I.length * 2);
  const rest = new Float32Array((nj + BONES * 2) * 3);
  rest.set(B.rest);
  const V = (a) => new THREE.Vector3().fromArray(a), at = (s) => V(B.rest.subarray(B.J[s] * 3, B.J[s] * 3 + 3));
  const big = ((B === LIB.f ? 0.9 : 1.03) * B.U) / 1000, wide = ((B === LIB.f ? 0.8 : 1.02) * B.U) / 1000;
  const arms = S.arms.map((A, i) => {
    const sh = at(`upperarm_${A.s}`), el = at(`lowerarm_${A.s}`), wr = V(A.wr);
    const along = V(A.h), f = wr.clone().sub(el), long = f.length() / -ELBOW;
    f.normalize();
    // (x along it, y to the thumb of a right hand, z out of the back of it. My left's y is the other way)
    const frame = (x) => { const z = V(A.palm).negate(); z.addScaledVector(x, -z.dot(x)).normalize(); return [x, new THREE.Vector3().crossVectors(z, x), z]; };
    const hand = frame(along), fore = frame(f), my = i ? -1 : 1;
    const put = (E, x, y, z, out) => out.set(0, 0, 0).addScaledVector(E[0], x).addScaledVector(E[1], y * my).addScaledVector(E[2], z);
    const a = new THREE.Vector3(), b = new THREE.Vector3(), o = n * i;
    for (let v = 0; v < n; v++) {
      const x = H.P[v * 3] / 64, y = H.P[v * 3 + 1] / 64, z = H.P[v * 3 + 2] / 64, t = smooth(-35, 20, x), u = smooth(15, -60, x);
      const g = big + (wide - big) * u, d = (o + v) * 3;
      const l = x < 0 ? x * long : x * big;
      put(fore, l, y * g, z * g, a).lerp(put(hand, l, y * g, z * g, b), t).add(wr).toArray(P, d);
      put(fore, 0, y * g * u, z * g * u, a).toArray(thin, d);
      put(fore, H.N[v * 3], H.N[v * 3 + 1], H.N[v * 3 + 2], a).lerp(put(hand, H.N[v * 3], H.N[v * 3 + 1], H.N[v * 3 + 2], b), t).normalize().toArray(N, d);
      X[o + v] = x;
      for (let k = 0; k < 4; k++) (J[(o + v) * 4 + k] = nj + BONES * i + H.J[v * 4 + k]), (W[(o + v) * 4 + k] = H.W[v * 4 + k]);
    }
    for (let t = 0; t < H.I.length; t += 3) {
      const q = H.I.length * i + t;
      (I[q] = o + H.I[t]), (I[q + 1] = o + H.I[t + (i ? 2 : 1)]), (I[q + 2] = o + H.I[t + (i ? 1 : 2)]);
    }
    const bone = (k, p) => p.toArray(rest, (nj + BONES * i + k) * 3);
    bone(0, sh);
    for (const k of [1, 2, 3, 4]) bone(k, el);
    for (const k of [5, 6]) bone(k, wr);
    const joint = ([x, y, z]) => put(hand, x * big, y * big, z * big, new THREE.Vector3()).add(wr);
    JOINTS.forEach((F, f) => { for (let k = 0; k < 3; k++) for (const h of [half, whole]) bone(h(f, k), joint(F[k])); });
    // (what turns a knuckle's own turn into this arm's)
    const m = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(...hand));
    return { ...A, f: f.toArray(), grip: joint(FIST_AT).toArray(), first: nj + BONES * i, my, turn: Float32Array.of(m.x, m.y, m.z, m.w), back: Float32Array.of(-m.x, -m.y, -m.z, m.w) };
  });
  // (nobody sees how far up a sleeve it goes, so it doesn't)
  const down = (x) => I.filter((_, i) => { const t = i - (i % 3); return Math.max(X[I[t]], X[I[t + 1]], X[I[t + 2]]) >= x; });
  return (B.yours = { n: n * 2, P, N, X, J, W, I: { bare: I, short: down(-332), long: down(-130) }, thin, rest, arms, bones: nj + BONES * 2 });
}
const KQ = new Float32Array(60);
const K4 = new Float32Array(16); // the bone before, this one, halfway, a knuckle's turn
/** Every bone of one of your own arms (solve() has just put the arm where it goes; fore: the forearm before and after it's turned). */
function layArm(p, A, how, M) {
  const R = p.yours.rest, F = A.first, up = A.up * 4, h = A.hand * 4, el = A.lo * 3, w = A.hand * 3, f = p.fore, i = A.side < 0 ? 0 : 8;
  put(M, F, Wq, up, Wp[A.up * 3], Wp[A.up * 3 + 1], Wp[A.up * 3 + 2], R);
  const at = (b, q, o, j) => put(M, F + b, q, o, Wp[j], Wp[j + 1], Wp[j + 2], R);
  qmix(K4, 0, Wq, up, f, i, 0.5);
  at(1, K4, 0, el);
  at(2, f, i, el);
  qmix(K4, 0, f, i, f, i + 4, 0.5);
  at(3, K4, 0, el);
  at(4, f, i + 4, el);
  qmix(K4, 0, f, i + 4, Wq, h, 0.5);
  at(5, K4, 0, w);
  at(6, Wq, h, w);
  knuckles(how, KQ);
  for (let n = 0; n < 5; n++) {
    for (let c = 0; c < 4; c++) K4[c] = Wq[h + c];
    let x = Wp[w], y = Wp[w + 1], z = Wp[w + 2], from = F + 6;
    for (let k = 0; k < 3; k++) {
      // where this knuckle's got to, on the end of the one before
      const j = F + whole(n, k);
      qrot(T3, 0, K4, 0, R[j * 3] - R[from * 3], R[j * 3 + 1] - R[from * 3 + 1], R[j * 3 + 2] - R[from * 3 + 2]);
      x += T3[0]; y += T3[1]; z += T3[2];
      const q = n * 12 + k * 4;
      // (its turn, for this hand: a left one's a right one in a mirror)
      K4[12] = KQ[q] * A.my; K4[13] = KQ[q + 1]; K4[14] = KQ[q + 2] * A.my; K4[15] = KQ[q + 3];
      qmul(K4, 12, A.turn, 0, K4, 12);
      qmul(K4, 12, K4, 12, A.back, 0);
      qmul(K4, 4, K4, 0, K4, 12);
      qmix(K4, 8, K4, 0, K4, 4, 0.5);
      put(M, F + half(n, k), K4, 8, x, y, z, R);
      put(M, j, K4, 4, x, y, z, R);
      for (let c = 0; c < 4; c++) K4[c] = K4[4 + c];
      from = j;
    }
  }
}

/** One line of what they're wearing (wardrobe()), cut to fit. */
function piece(B, lod, [name, , , o]) {
  const p = o.cut ? band(B, name, lod, ...o.cut) : part(B, name, lod);
  return o.bared ? bared(B, p, `${name}|${lod}|${o.cut}`) : p;
}

/** ✂️ Just the bit of a part between two heights, cut straight: a crop top out of a tank, shins out of legs. */
function band(B, name, lod, lo, hi) {
  const key = `${name}|${lod}|${lo.toFixed(3)}|${hi.toFixed(3)}`;
  return (B.parts[key] ??= scissors(part(B, name, lod), [(x, y) => y - lo, (x, y) => hi - y]));
}
/** Cut along a line, clean through the cloth: what's left is where every one of (lines) says 0 or more. */
function scissors(p, lines, curved) {
  const out = { P: [...p.P], N: [...p.N], UV: [...p.UV], J: [...p.J], W: [...p.W], X: p.X ? [...p.X] : null, join: p.join ? [...p.join] : null };
  const y = (i) => out.P[i * 3 + 1];
  const mid = new Map();
  const cut = (a, b, nr, side, line) => {
    // a new stitch where the scissors cross that edge
    const k = `${Math.min(a, b)},${Math.max(a, b)},${nr}`;
    if (mid.has(k)) return mid.get(k);
    if (y(a) > y(b)) [a, b] = [b, a]; // (always the same way along it: the bit above has to match the bit below)
    let t = side(a) / (side(a) - side(b));
    if (curved) {
      // (feeling for the line, it isn't straight)
      const at = (u) => line(...[0, 1, 2].map((k) => out.P[a * 3 + k] * (1 - u) + out.P[b * 3 + k] * u));
      const from = side(a) >= 0;
      let lo = 0, hi = 1;
      for (let k = 0; k < 12; k++) (t = (lo + hi) / 2), at(t) >= 0 === from ? (lo = t) : (hi = t);
    }
    const v = out.P.length / 3, near = t < 0.5 ? a : b;
    for (const [q, n] of [['P', 3], ['N', 3], ['UV', 2]]) for (let i = 0; i < n; i++) out[q].push(out[q][a * n + i] * (1 - t) + out[q][b * n + i] * t);
    if (curved) mix(out.J, out.W, v, [[out.J, out.W, a, 1 - t], [out.J, out.W, b, t]]);
    else for (let i = 0; i < 4; i++) out.J.push(out.J[near * 4 + i]), out.W.push(out.W[near * 4 + i]);
    out.X?.push(out.X[near]);
    out.join?.push(0);
    mid.set(k, v);
    return v;
  };
  const trim = (poly, line, nr) => {
    const side = (i) => line(out.P[i * 3], out.P[i * 3 + 1], out.P[i * 3 + 2]);
    const r = [];
    poly.forEach((a, i) => {
      const b = poly[(i + 1) % poly.length];
      const ia = side(a) >= 0, ib = side(b) >= 0;
      if (ia) r.push(a);
      if (ia !== ib) r.push(cut(a, b, nr, side, line));
    });
    return r;
  };
  const I = [];
  for (let t = 0; t < p.I.length; t += 3) {
    const poly = lines.reduce(trim, [p.I[t], p.I[t + 1], p.I[t + 2]]);
    for (let k = 2; k < poly.length; k++) I.push(poly[0], poly[k - 1], poly[k]);
  }
  // (only what's left of it)
  const map = new Map();
  for (const i of I) if (!map.has(i)) map.set(i, map.size);
  const pick = (T, a, n) => {
    const r = new T(map.size * n);
    for (const [i, o] of map) for (let k = 0; k < n; k++) r[o * n + k] = a[i * n + k];
    return r;
  };
  return { name: p.name, slot: p.slot, n: map.size, P: pick(Float32Array, out.P, 3), N: pick(Float32Array, out.N, 3), UV: pick(Float32Array, out.UV, 2), J: pick(Uint8Array, out.J, 4), W: pick(Uint8Array, out.W, 4), I: Uint16Array.from(I, (i) => map.get(i)), X: out.X ? pick(Uint8Array, out.X, 1) : null, join: out.join ? pick(Uint8Array, out.join, 1) : null };
}
/**
 * 🎽 A tank top's a tee with the sleeves and the collar cut out of it: how far in from its edge a spot is.
 * The cutting's done ahead of time (scripts/cut-tank.mjs: it cost 70 ms, on the frame somebody's date
 * was getting dressed): it's in people.bin as it comes. Change this, or the tee, and it wants cutting again.
 */
function cutout(B) {
  if (B.cutout) return B.cutout;
  const at = (n) => B.rest.subarray(B.J[n] * 3, B.J[n] * 3 + 3);
  const [sx, sy] = at('upperarm_l'), [, ny, nz] = at('neck_01');
  const pit = sy - 0.42;
  const armhole = (x, y) => sx * (0.68 + 0.26 * smooth(sy, pit, y)) + 4 * Math.max(0, pit - y) - Math.abs(x);
  const neck = (x, y, z) => (ny - 0.01 - 0.2 * smooth(nz + 0.02, nz + 0.16, z) - 0.05 * smooth(nz, nz - 0.1, z) + 0.2 * Math.abs(x / (sx * 0.45)) ** 3 - y) * 0.7;
  return (B.cutout = { armhole, neck, inside: (x, y, z) => Math.min(armhole(x, y), neck(x, y, z)) });
}
/** The skin that shows round a tank top, and a little under the edge of it: the rest can't poke through. */
function bared(B, p, key) {
  return (B.parts[`${key}|bared`] ??= scissors(p, [(...v) => 0.075 - cutout(B).inside(...v)], true));
}
/** Vertex v goes where a bit of each of these goes: [[joints, weights, which vertex, how much]]. */
function mix(J, W, v, from) {
  const by = new Map();
  for (const [j, w, i, k] of from) for (let c = i * 4; c < i * 4 + 4; c++) if (w[c] && k > 0) by.set(j[c], (by.get(j[c]) || 0) + w[c] * k);
  const top = [...by].sort((a, b) => b[1] - a[1]).slice(0, 4);
  const sum = top.reduce((s, q) => s + q[1], 0);
  let left = 255;
  for (let c = 3; c >= 0; c--) {
    const [j, w] = top[c] || [0, 0];
    const q = c ? Math.round((w / sum) * 255) : left;
    J[v * 4 + c] = j;
    W[v * 4 + c] = q;
    left -= q;
  }
}
/** Where a part starts and stops: [lowest, highest]. */
function span(B, name) {
  const { P } = part(B, name, 0);
  let lo = 9, hi = -9;
  for (let i = 1; i < P.length; i += 3) (lo = Math.min(lo, P[i])), (hi = Math.max(hi, P[i]));
  return [lo, hi];
}

/** 👟 Shoes: a sole, a heel and something laced over it (his people came barefoot). */
function shoes(B, lod) {
  const P = [], N = [], I = [], J = [], X = [];
  const across = lod ? 6 : 10; // (round the top of the foot)
  const long = lod ? 6 : 11;
  const base = -SOLE;
  for (const s of ['l', 'r']) {
    const foot = B.J[`foot_${s}`], ball = B.J[`ball_${s}`];
    const cx = B.rest[foot * 3], bx = B.rest[ball * 3], bz = B.rest[ball * 3 + 2];
    const heel = B.rest[foot * 3 + 2] - 0.17, toe = bz + 0.165;
    const k = B.rest[foot * 3 + 1] < -1.37 ? 0.9 : 1; // (hers are a size down)
    // from the heel to the toe: how wide, how high the top is, and which way the middle goes
    const at = (t) => {
      const z = heel + (toe - heel) * t;
      const round = Math.sqrt(Math.max(0, 1 - Math.max(0, (t - 0.8) / 0.2) ** 2.4)) * Math.sqrt(Math.max(0, 1 - Math.max(0, (0.14 - t) / 0.14) ** 2));
      const w = k * (0.098 + 0.032 * smooth(0.25, 0.7, t)) * round;
      const h = 0.25 - 0.125 * smooth(0.36, 0.74, t) - 0.045 * smooth(0.74, 1, t);
      return [cx + (bx - cx) * clamp((z - B.rest[foot * 3 + 2]) / (bz - B.rest[foot * 3 + 2]), -0.4, 1.4), z, w, h];
    };
    const joint = (t) => (heel + (toe - heel) * t > bz - 0.02 ? ball : foot);
    const strip = (ring, sole) => {
      const from = P.length / 3;
      const m = ring(0).length;
      for (let i = 0; i <= long; i++) {
        const t = (1 - Math.cos((i / long) * Math.PI)) / 2; // (more of them at the rounded ends)
        for (const p of ring(t)) P.push(...p), N.push(0, 0, 0), J.push(joint(t), 0, 0, 0), X.push(sole);
        if (i) for (let q = 0; q + 1 < m; q++) {
          const a = from + (i - 1) * m + q, b = a + m;
          I.push(a, a + 1, b, b, a + 1, b + 1);
        }
      }
    };
    // the upper, over the top from one side to the other
    strip((t) => {
      const [x, z, w, h] = at(t);
      return Array.from({ length: across + 1 }, (_, q) => {
        const a = (q / across) * Math.PI;
        const c = Math.cos(a), sn = Math.sin(a);
        return [x + w * Math.sign(c) * Math.abs(c) ** 0.7, base + 0.05 + (h - 0.05) * sn ** 0.75, z];
      });
    }, 0);
    // the sole, a lip wider all the way round
    strip((t) => {
      const [x, z0, w0] = at(t);
      const w = w0 > 1e-3 ? w0 + 0.014 : 0, z = z0 + (t - 0.5) * 0.028;
      const up = base + 0.062 + 0.012 * smooth(0.75, 1, t);
      return [[x - w * 0.96, up, z], [x - w, up - 0.008, z], [x - w, base, z], [x + w, base, z], [x + w, up - 0.008, z], [x + w * 0.96, up, z]];
    }, 255);
    strip((t) => {
      const [x, z0, w0] = at(t);
      const w = w0 > 1e-3 ? w0 + 0.014 : 0, z = z0 + (t - 0.5) * 0.028, up = base + 0.062 + 0.012 * smooth(0.75, 1, t);
      return [[x + w * 0.96, up, z], [x - w * 0.96, up, z]];
    }, 255);
  }
  // smooth it off
  const n = P.length / 3;
  for (let t = 0; t < I.length; t += 3) {
    const [a, b, c] = [I[t] * 3, I[t + 1] * 3, I[t + 2] * 3];
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    for (const o of [a, b, c]) (N[o] += x), (N[o + 1] += y), (N[o + 2] += z);
  }
  for (let i = 0; i < n; i++) {
    const l = Math.hypot(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]);
    if (l < 1e-9) N[i * 3 + 1] = 1;
    else for (let k = 0; k < 3; k++) N[i * 3 + k] /= l;
  }
  const UV = new Float32Array(n * 2), W = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) (UV[i * 2] = 0.984), (UV[i * 2 + 1] = 0.06), (W[i * 4] = 255);
  return { name: 'shoes', slot: 4, n, P: new Float32Array(P), N: new Float32Array(N), UV, J: new Uint8Array(J), W, I: new Uint16Array(I), X: new Uint8Array(X) };
}

/**
 * 🤲 What's in your own hands (and the hands) is nearer than anything else there is: its depth's squeezed
 * into the front tenth of the picture, so a wall you've got your nose against, or the room that's drawn
 * after the hall, never cuts your fingers off. (Among themselves they're still in front of and behind each other.)
 */
export const upFront = (vertexShader, much = '1.0') =>
  vertexShader.replace('#include <project_vertex>', `#include <project_vertex>\ngl_Position.z = mix(gl_Position.z, gl_Position.z * 0.1 - gl_Position.w * 0.9, ${much});`);

/** Everybody's one material: the page of cloth and skin, tinted by each vertex, as shiny as each vertex says. */
function cloth(map, normalMap, own = '') {
  const m = new THREE.MeshStandardMaterial({ map, normalMap, vertexColors: true, roughness: 1, metalness: 1 });
  surface(m, null, { rim: 1, people: true }); // (an edge of the light behind them, and skin that lets some in: surface3d.js)
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 finish;\nvarying vec2 vFinish;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFinish = finish;');
    if (own === 'near') s.vertexShader = upFront(s.vertexShader);
    // (your chest's as near as your arms are, or they'd be drawn in front of the shoulders they hang from.
    // From the hips down you're under the table like everybody else)
    if (own === 'top') s.vertexShader = upFront(s.vertexShader, 'smoothstep(0.15, 0.7, position.y)');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vFinish;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vFinish.x;')
      // (skin's never metal: that number's how thin it is, an ear or a fingertip. Two kinds of skin: SKIN, OWN_SKIN)
      .replace('#include <metalnessmap_fragment>', `bool isSkin = min(abs(vFinish.x - ${(SKIN / 255).toFixed(5)}), abs(vFinish.x - ${(OWN_SKIN / 255).toFixed(5)})) < 0.0015;
      float metalnessFactor = isSkin ? 0.0 : vFinish.y;`)
      .replace('#include <lights_physical_fragment>', `if (isSkin) { surfSkin = uSurf.x; surfThin = uSurf.x * vFinish.y; surfDeep = ${own ? '1.0' : '0.25'}; }
      #include <lights_physical_fragment>`);
    if (own) (s.vertexShader = s.vertexShader.replace('#include <project_vertex>', UP_SLEEVE)), (s.fragmentShader = ownSkin(s.fragmentShader));
  };
  m.customProgramCacheKey = () => (own ? `people-${own}` : 'people');
  m.userData.shared = true;
  m.dispose = () => {}; // (shared by everybody: see the pictures)
  return m;
}
/**
 * 💅 Your own skin isn't on the page with everybody's: where its place on it ought to be there's NAIL plus
 * how far this spot is from the middle of a fingernail (its edge is 1 away), so the nails are painted here,
 * sharp however near you hold them. And the hall's lamps are right over your hands: skin soaks a lot of
 * that up, instead of going white.
 */
const NAIL = 20;
/** How shiny skin is, as it's written down for every vertex: that's how the shader knows it when it sees it. (And your own hands', and ink.) */
const SKIN = 143, OWN_SKIN = 138;
/** …and the skin the tattoos are drawn on, on everybody's page. */
const PAGE_SKIN = '0.791, 0.672, 0.665';
/**
 * How much light comes through a bit of them from behind (0 … 255): their ears, the wings of their nose,
 * their fingers. p: a head or a pair of hands, as they were cut.
 */
function thinness(B, name, { P, J, W }, i) {
  if (name === 'hands') {
    let w = 0;
    for (let k = i * 4; k < i * 4 + 4; k++) if (B.finger[J[k]]) w += W[k];
    return w * 0.7;
  }
  const x = Math.abs(P[i * 3]), y = P[i * 3 + 1], z = P[i * 3 + 2];
  if (y < 1.84 || y > 2.06) return 0; // (the eyes are at 2, on everybody)
  return z < 0.05 ? 255 * smooth(0.165, 0.198, x) : 80 * smooth(0.225, 0.26, z) * smooth(0.09, 0.05, x) * smooth(1.99, 1.95, y);
}
/** An arm up a sleeve is always behind the cloth, however it's bent: it's where it is, only drawn as if it were a bit further off.
 *  (finish.y: from a half up, how far up the sleeve; under it, how thin your finger is there) */
const UP_SLEEVE = `#include <project_vertex>
  if (uv.x > 5.0) {
    vec4 further = projectionMatrix * vec4(mvPosition.xyz * (1.0 + max(0.0, finish.y * 2.0 - 1.0) * 0.12), 1.0);
    gl_Position.z = further.z / further.w * gl_Position.w;
    vFinish.y = finish.y < 0.5 ? finish.y * 2.0 : 0.0;
  }`;
const ownSkin = (frag) =>
  frag
    .replace('#include <map_fragment>', `
      bool skin = vMapUv.x > 5.0;
      float nail = 0.0;
      bool ink = !skin && abs(vFinish.x - ${(OWN_SKIN / 255).toFixed(5)}) < 0.0015;
      if (!skin) {
        vec4 page = texture2D(map, vMapUv);
        if (ink) {
          // (🖋️ your own tattoo: only what's inked. The skin it's drawn on isn't yours, so that's not there at all)
          page.rgb /= vec3(${PAGE_SKIN});
          float drawn = 1.0 - smoothstep(0.78, 0.94, min(page.r, min(page.g, page.b)));
          if (drawn <= 0.0) discard;
          page.rgb = mix(vec3(1.0), page.rgb, drawn);
        }
        diffuseColor *= page;
      }
      if (abs(vFinish.x - ${(SKIN / 255).toFixed(5)}) < 0.0015) diffuseColor.rgb *= 0.84; // (the skin the rest of you has: as brown as your hands)`)
    .replace('#include <color_fragment>', `#include <color_fragment>
      vec2 onNail = vMapUv - ${NAIL}.0;
      float edge = pow(pow(abs(onNail.x), 2.6) + pow(abs(onNail.y), 2.6), 1.0 / 2.6), fuzz = clamp(fwidth(edge), 0.02, 0.5);
      if (skin && edge < 2.0) {
        nail = 1.0 - smoothstep(1.0 - fuzz, 1.0 + fuzz, edge);
        float tip = smoothstep(0.66 - fuzz, 0.66 + fuzz, onNail.y), moon = smoothstep(-0.5, -0.8, onNail.y);
        diffuseColor.rgb *= 1.0 - 0.3 * smoothstep(1.3, 1.0, edge);
        vec3 pink = mix(diffuseColor.rgb * 1.3, vec3(0.78, 0.5, 0.42), 0.35);
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(pink, mix(pink, vec3(0.85, 0.74, 0.62), 0.6), max(tip, moon * 0.4)), nail);
      }`)
    .replace('float roughnessFactor = vFinish.x;', 'float roughnessFactor = mix(vFinish.x, min(vFinish.x, 0.3), nail);')
    .replace('#include <normal_fragment_maps>', `
      vec3 smoothNormal = normal;
      #include <normal_fragment_maps>
      if (skin) normal = smoothNormal;`)
    .replace('#include <opaque_fragment>', `
      if (skin || ink) {
        float most = max(outgoingLight.r, max(outgoingLight.g, outgoingLight.b));
        if (most > 0.26) outgoingLight *= (0.26 + 0.36 * (1.0 - exp((0.26 - most) / 0.5))) / most;
      }
      #include <opaque_fragment>`);

// ---------- getting dressed ----------
const rgb = (c, k = 1) => { const q = new THREE.Color(c); return [q.r * k, q.g * k, q.b * k]; };
const WHITE = [1, 1, 1];
const COTTON = [0.88, 0], SATIN = [0.42, 0], LEATHER = [0.36, 0.05], GOLD = [0.26, 1], SEQUIN = [0.3, 0.65], TOWEL = [1, 0], SHELL = [0.5, 0], CHROME = [0.25, 1];

/** Which of the two bodies: what they picked (look.sex), or a guess from the rest of them. */
export function sexOf(look) {
  if (look.sex === 'm' || look.sex === 'f') return look.sex;
  if (look.facial && look.facial !== 'none') return 'm';
  return ['long', 'bun', 'ponytail'].includes(look.hair) || look.top === 'sequin' ? 'f' : 'm';
}

const BARE = new Set(['tank', 'bathrobe']); // (no shirt round the neck)
/** Everything they've got on: [part, colour, finish, { cut: just the bit between these heights … }]. */
function wardrobe(look, opts, B) {
  const out = [];
  const on = (names, col, fin, o) => names.split(' ').forEach((n) => out.push([n, col, fin, o || {}]));
  const skin = rgb(look.skin, 1 / 0.72);
  const SK = [SKIN / 255, 0]; // (the shader knows it by this)
  const shirt = rgb(look.shirt);
  const belt = B.rest[B.J.pelvis * 3 + 1] + 0.05 * B.U;
  // (cut through the neck: what's under it is still there when your own head isn't)
  const nape = napeOf(B);
  on('head', skin, SK, { cut: [nape, 9] });
  on('head', skin, SK, { cut: [-9, nape], low: true });
  // (seen from inside it, there's only so much neck, and only if there's no shirt round it: see plug())
  if (opts.own && (opts.dress || BARE.has(look.top))) on('head', skin.map((v) => v * 0.78), SK, { cut: [-9, B.rest[B.J.neck_01 * 3 + 1] + 0.03], low: true, own: true, plain: true });
  on('hands', skin, SK);
  on('eyes', WHITE, [0.12, 0]);
  const hair = rgb(look.hairColor, 1.15);
  on('brows', hair.map((v) => v * 0.8), [0.7, 0]);
  let pants = rgb(look.pants), pf = COTTON;
  let shoes = rgb(look.shoes), sf = SATIN;
  // bare legs: from out of their shoes to just up under the hem (a knee can't poke through what isn't there)
  const ankle = 0.17 - SOLE;
  const shins = (hem, up = 0.3) => on('legs', skin, SK, { cut: [ankle, span(B, hem)[0] + up] });
  // …and a bare chest (she comes with a vest painted on: below the collarbone it's plain skin instead)
  const tan = skin.map((v) => v * 0.78);
  const bare = (from, inn, o) => {
    if (B !== LIB.f) return on('bust', skin, SK, { in: inn, ...o });
    const y = B.rest[B.J.spine_03 * 3 + 1] + 0.27;
    on('bust', skin, SK, { cut: [y, 9], in: inn, ...o });
    on('bust', tan, SK, { cut: [from, y], in: inn, plain: true, ...o });
  };
  const upperArms = (o) => {
    on('forearms', skin, SK);
    if (B !== LIB.f) return on('shoulders', skin, SK, o);
    const y = B.rest[B.J.spine_03 * 3 + 1] + 0.27;
    on('shoulders', skin, SK, { cut: [y, 9], ...o });
    on('shoulders', tan, SK, { cut: [-9, y], plain: true, ...o });
  };
  const suit = (col, fin, lapel, lf, coll = 'lapels') => {
    on('jacket', col, fin);
    on(coll, lapel, lf);
    on('shirtfront collar', WHITE.map(() => 0.92), COTTON);
    on('buttons', rgb('#0c0c0e'), SATIN);
  };
  switch (opts.dress || look.top) {
    case 'hawaiian':
      on('forearms shoulders', skin, SK, { in: 0.01, sleeve: 0.5 });
      on('teeprint', WHITE, COTTON);
      on('collar', rgb('#128a8a'), COTTON);
      break;
    case 'tux':
      suit(rgb('#141417'), [0.6, 0], rgb('#08080a'), [0.25, 0]);
      pants = rgb('#141417');
      shoes = rgb('#070708');
      sf = [0.15, 0];
      break;
    case 'goldsuit':
      suit(rgb('#e8c35a'), GOLD, rgb('#f6dc8a'), [0.16, 1]);
      pants = rgb('#e8c35a');
      pf = GOLD;
      break;
    case 'sequin':
      suit(rgb('#a25cf0'), SEQUIN, rgb('#2a0f40'), [0.3, 0], 'shawl');
      pants = rgb('#241034');
      break;
    case 'bathrobe':
      bare(-9);
      shins('robeskirt');
      // (it stops just inside the skirt, and there it goes where the belt goes, sat down and all)
      on('jacket', rgb('#f4f1e8'), TOWEL, { cut: [belt - 0.08, 9], tied: belt });
      on('shawl', rgb('#ebe5d6'), TOWEL, { cut: [belt - 0.08, 9], tied: belt });
      on('robeskirt', rgb('#f4f1e8'), TOWEL);
      on('belt', rgb('#d9cba6'), TOWEL);
      pants = null;
      shoes = rgb('#ffffff');
      sf = TOWEL;
      break;
    case 'hoodie':
      on('sweater hood', rgb('#6b5b95'), TOWEL);
      on('pocket', rgb('#5a4c80'), TOWEL);
      on('cords', WHITE, COTTON);
      break;
    case 'tracksuit':
      on('sweater stand', rgb('#c0182a'), SHELL);
      on('sleevestripe legstripe', WHITE, SHELL);
      on('zip', rgb('#dfe3e8'), CHROME);
      pants = rgb('#c0182a');
      pf = SHELL;
      break;
    case 'leather':
      on('jacket lapels', rgb('#1d1c1f'), LEATHER);
      on('shirtfront', shirt, COTTON);
      on('jzip', rgb('#cfd4d8'), CHROME);
      break;
    case 'tank':
      bare(-9, 0, { bared: true });
      upperArms({ bared: true });
      on('vest', shirt, COTTON);
      on('vestrib', shirt.map((v) => v * 0.75), COTTON);
      break;
    // 🍾 the bottle girls' three outfits (vip.js)
    case 'sequins':
    case 'gown': {
      const skirt = opts.dress === 'gown' ? 'gown' : 'minidress';
      const stuff = opts.dress === 'gown' ? SATIN : SEQUIN;
      bare(-9, 0.016);
      upperArms();
      shins(skirt, opts.dress === 'gown' ? 0.3 : 0.06);
      on('tank', shirt, stuff, { cut: [span(B, skirt)[1] - 0.04, 9] });
      on(skirt, shirt, stuff);
      pants = null;
      break;
    }
    case 'beach': {
      // a crop top, shorts, and the sun
      const y = (n) => B.rest[B.J[n] * 3 + 1];
      bare(y('spine_03') - 0.05, 0.012);
      upperArms();
      on('tank', tan, SK, { cut: [y('spine_01') - 0.12, y('spine_03') + 0.05], in: 0.012 });
      on('tank', shirt, SATIN, { cut: [y('spine_03') - 0.02, 9] });
      on('trousers', shirt.map((v) => v * 0.8), SATIN, { cut: [y('thigh_l') - 0.42, y('spine_01') - 0.02] });
      on('legs', skin, SK, { cut: [ankle, y('thigh_l') - 0.38], in: 0.006 });
      pants = null;
      break;
    }
    default:
      on('forearms shoulders', skin, SK, { in: 0.01, sleeve: 0.5 }); // (the back of an elbow's a bit of shoulder)
      on('tee', shirt, COTTON);
      on('crew', shirt.map((v) => v * 0.78), COTTON);
  }
  if (!out.some(([n]) => n === 'forearms')) on('forearms', skin, SK, { in: 0.03, cuff: true }); // (just inside the sleeve)
  if (pants) on('trousers', pants, pf);
  on('shoes', shoes, sf);
  const cut = opts.hair ?? look.hair;
  if (cut !== 'bald' && B.meta.parts[`h_${cut}`]) on(`h_${cut}`, hair, [0.55, 0]);
  if (['beard', 'mustache', 'goatee'].includes(look.facial)) on(`h_${look.facial}`, hair.map((v) => v * 0.9), [0.7, 0]);
  // (from your own eyes your chest and shoulders are plain smooth skin: painted muscles are for whoever's across the hall)
  if (opts.own)
    for (const w of out.filter(([n, , , o]) => (n === 'bust' || n === 'shoulders') && !o.plain && !o.sleeve)) {
      out.push([w[0], tan, SK, { ...w[3], plain: true, own: true }]);
      w[3].shy = true;
    }
  return out.filter(([n]) => B.meta.parts[n]);
}

// how thick everybody is: [upper arm, forearm, chest across, chest deep, thigh, calf, neck, belly]
const BUILD = {
  m: { slim: [0.72, 0.8, 0.84, 0.84, 0.84, 0.88, 0.84, 0], regular: [0.83, 0.88, 0.92, 0.93, 0.92, 0.95, 0.92, 0.03], big: [1.02, 1.0, 1.1, 1.14, 1.08, 1.04, 1.08, 0.26] },
  f: { slim: [0.92, 0.95, 0.95, 0.95, 0.93, 0.96, 0.96, 0], regular: [1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 0], big: [1.22, 1.12, 1.17, 1.2, 1.16, 1.08, 1.1, 0.16] },
};
// their face: a nudge here and there. [where, [dx, dy, dz], how far it reaches] in metres from the mouth or an eye
function mood(face, B) {
  const out = [];
  const U = B.U * HEAD_K;
  const [ex, ey, ez] = B.eye;
  const [, my, mz] = B.mouth;
  const put = (x, y, z, dx, dy, dz, r) => out.push([x, y, z, dx * U, dy * U, dz * U, 1 / (r * U) ** 2]);
  const corner = (s, up, out_ = 0.004) => put(s * 0.024 * U, my, mz - 0.012 * U, s * out_, up, -0.002, 0.013);
  const cheek = (s, up) => put(s * 0.034 * U, my + 0.03 * U, mz - 0.02 * U, s * 0.001, up, 0.003, 0.016);
  const brow = (s, up, r = 0.02) => put(s * ex, ey + 0.017 * U, ez, 0, up, 0, r);
  const lid = (s, down) => put(s * ex, ey + 0.009 * U, ez + 0.004 * U, 0, -down, 0.001, 0.0075);
  for (const s of [-1, 1]) {
    if (face === 'smirk') { if (s > 0) corner(s, 0.011, 0.006), cheek(s, 0.004), brow(s, 0.006); else brow(s, -0.001); }
    else if (face === 'shock') brow(s, 0.009, 0.024), corner(s, -0.002, -0.006), lid(s, -0.003);
    else if (face === 'sozzled') lid(s, 0.0055), corner(s, 0.0125, 0.008), cheek(s, 0.007), brow(s, s > 0 ? 0.006 : 0.001);
    else if (face === 'cool') lid(s, 0.0045), brow(s, -0.0015), corner(s, 0.002, 0.002);
    else corner(s, 0.0115, 0.007), cheek(s, 0.006), brow(s, 0.004), lid(s, 0.0012);
  }
  return out;
}

const OTHERS = /^(forearms|hands)$/; // (…that you see on everybody but yourself)
const SLEEVE_CUT = 0.34; // (how far down the upper arm your own arms start: armsOf())
const SCALP = new Set(['short', 'long', 'bun', 'ponytail', 'spiky']);
const HEADISH = /^(head|eyes|brows|h_|hood)/; // (what you'd see the inside of from your own eyes)
/** A little way up the neck. */
const napeOf = (B) => (B.rest[B.J.neck_01 * 3 + 1] * 0.5 + B.rest[B.J.Head * 3 + 1] * 0.5);

/** Which knots of a sleeve are the very edge of it (1: where a triangle's got nobody next to it), and which are next to those (2). */
function hemOf({ n, P, I }, armed) {
  const at = Int32Array.from({ length: n }, (_, v) => v), first = new Map(), sides = new Map();
  for (let v = 0; v < n; v++) {
    const k = [0, 1, 2].map((c) => Math.round(P[v * 3 + c] * 2000)).join();
    at[v] = first.get(k) ?? (first.set(k, v), v); // (two in the same spot are one: that's a seam, not a hem)
  }
  for (let t = 0; t < I.length; t++) {
    const a = at[I[t]], b = at[I[t % 3 === 2 ? t - 2 : t + 1]], k = Math.min(a, b) * n + Math.max(a, b);
    sides.set(k, (sides.get(k) || 0) + 1);
  }
  const edge = new Set();
  for (const [k, c] of sides) if (c === 1) edge.add(k % n), edge.add(Math.floor(k / n));
  const next = new Set();
  for (let t = 0; t < I.length; t += 3) {
    const q = [at[I[t]], at[I[t + 1]], at[I[t + 2]]];
    if (q.some((v) => edge.has(v) && armed(v))) q.forEach((v) => next.add(v));
  }
  return Uint8Array.from(at, (a, v) => (!armed(v) ? 0 : edge.has(a) ? 1 : next.has(a) ? 2 : 0));
}
/**
 * Sew a person together: one geometry, in the pose they were cut in. extra: hats, chains, bags…
 * [{ geo (rest pose, avatar units), color, finish, joint | null (rides on the nearest clothes), top }].
 * Both levels of detail are in it, one after the other; what's drawn is a range of its triangles:
 * [forearms | body | head] for up close, then the same again for further off.
 */
function* weaving(B, look, opts, extras) {
  const g = BUILD[B === LIB.f ? 'f' : 'm'][look.build] || BUILD.m.regular;
  const cfg = B.names.map((n) =>
    /^upperarm/.test(n) ? g[0] : /^lowerarm/.test(n) ? g[1] : /^thigh/.test(n) ? g[4] : /^(calf|foot|ball)/.test(n) ? g[5] : n === 'neck_01' ? g[6] : n === 'Head' || isArm(n) ? 1 : -1
  );
  const belly = g[7], by = B.rest[B.J.spine_01 * 3 + 1] + 0.02;
  const nudges = mood(look.face, B);
  const wear = wardrobe(look, opts, B);
  const robe = look.top === 'bathrobe' && !opts.dress;
  const suit = ['tux', 'goldsuit', 'sequin', 'leather'].includes(look.top);
  const cuffed = wear.some((w) => w[3].cuff);
  const covered = !BARE.has(look.top) && !opts.dress;
  const neckY = B.rest[B.J.neck_01 * 3 + 1], hipY = B.rest[B.J.pelvis * 3 + 1];
  const list = [];
  const on = (n) => (!opts.trunk || !/^(h_|eyes|brows|hands|forearms|shoes|legs|legstripe)/.test(n)) && (!opts.only || opts.only.test(n));
  for (const lod of opts.only ? [opts.near === false ? 1 : 0] : opts.trunk ? [0] : [0, 1]) for (const w of wear) if (on(w[0])) list.push([lod, w, piece(B, lod, w)]), yield;
  let nv = 0;
  for (const [, , p] of list) nv += p.n;
  for (const e of extras) nv += e.n = e.geo.attributes.position.count;
  const mine = opts.own ? ownArms(B) : null; // (your own arms and hands: not the ones everybody else has)
  if (opts.own) {
    nv += PLUG_N + mine.n;
    for (const [lod, w, p] of list) if (!lod && lined(w) && !OTHERS.test(w[0])) nv += p.n;
  }
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), col = new Float32Array(nv * 3);
  const fin = new Uint8Array(nv * 2), si = new Uint8Array(nv * 4), sw = new Uint8Array(nv * 4);
  const tris = [[], [], [], [], [], []]; // [lod][arms, body, head]
  // you, as you see yourself (no neck, no head): [the top of your sleeves, the rest of your arms, your body].
  // Your body's got the top of the sleeves on it too: whichever of the two you're looking at has them (armsOf())
  const own = opts.own ? [[], [], []] : null;
  let skin = null; // …and those arms' own triangles: [which, from which vertex on]
  let inside = Infinity; // (from which vertex on)
  const lining = []; // (…and what your clothes look like on the inside)
  const thatch = SCALP.has(opts.hair ?? look.hair);
  const stubble = look.facial === 'stubble' ? 0.5 : look.facial && look.facial !== 'none' ? 0.18 : 0;
  const hairC = rgb(look.hairColor, 0.8);
  // how far down the forearm that is: 0 at the elbow, 1 at the wrist
  const up = (P, v, from = 'lowerarm', to = 'hand') => {
    const s = P[v] > 0 ? 'l' : 'r', a = B.J[`${from}_${s}`] * 3, b = B.J[`${to}_${s}`] * 3, d = B.dir[a / 3], R = B.rest;
    return ((P[v] - R[a]) * d[0] + (P[v + 1] - R[a + 1]) * d[1] + (P[v + 2] - R[a + 2]) * d[2]) / Math.hypot(R[b] - R[a], R[b + 1] - R[a + 1], R[b + 2] - R[a + 2]);
  };
  // your own cuffs: everybody's hang down off a straight arm. Yours are round your wrists, wherever you put them
  const cuffs = {}, coat = own && list.find(([lod, [n]]) => !lod && (n === 'jacket' || n === 'sweater'))?.[2];
  if (coat)
    for (const s of 'lr') {
      const q = B.dir[B.J[`lowerarm_${s}`]], j = B.J[`hand_${s}`] * 3, a = new THREE.Vector3(...q).cross(new THREE.Vector3(0, 0, 1)).normalize(), b = new THREE.Vector3(...q).cross(a), v = new THREE.Vector3(), lo = [9, 9], hi = [-9, -9];
      const far = Float32Array.from({ length: coat.n }, (_, i) => (B.arm[coat.J[i * 4]] && coat.P[i * 3] > 0 === (s === 'l') ? up(coat.P, i * 3) : -9)), end = far.reduce((a, b) => Math.max(a, b));
      for (let i = 0; i < coat.n * 3; i += 3) {
        if (far[i / 3] < end - 0.09) continue;
        v.fromArray(coat.P, i).sub({ x: B.rest[j], y: B.rest[j + 1], z: B.rest[j + 2] });
        [a, b].forEach((e, k) => { const d = v.dot(e); (lo[k] = Math.min(lo[k], d)), (hi[k] = Math.max(hi[k], d)); });
      }
      if (hi[0] < lo[0]) continue;
      const e = [a, b].map((e, k) => e.multiplyScalar((lo[k] + hi[k]) / 2)), r = (hi[0] - lo[0] + hi[1] - lo[1]) / 4;
      cuffs[s] = { end: (end - 1.01) * Math.hypot(...[0, 1, 2].map((k) => B.rest[j + k] - B.rest[B.J[`lowerarm_${s}`] * 3 + k])), off: e[0].add(e[1]).toArray(), k: Math.min(1, (B === LIB.f ? 0.078 : 0.09) / r) };
    }
  let v0 = 0;
  const wide = B === LIB.f ? 0.13 : 0.2; // (how far out from the middle a neckline goes)
  let nearN = 0, torso = null; // (the detailed ones come first)
  const flush = []; // where his face is, for when it goes red
  for (const [lod, [name, c, f, o], p] of list) {
    const { P, N, UV, J, W, I, X, join } = p;
    const top = HEADISH.test(name) && !o.low;
    const onFace = name === 'head' || name === 'brows' || name === 'eyes' || name.startsWith('h_');
    const bib = name === 'head' && covered ? neckY - (suit ? 0.03 : 0.24) : -9; // (what's under the shirt stays under the shirt)
    const inset = o.in || 0;
    // (your own arms start a third of the way down from the shoulder, cut straight across. Nothing that's
    // half your chest: that's your body's)
    const isArmy = (v) => { let w = 0; for (let k = v * 4; k < v * 4 + 4; k++) if (B.limb[J[k]]) w += W[k]; return w; };
    const past = own && Uint8Array.from({ length: p.n }, (_, v) => { const w = isArmy(v); return w > 150 && up(P, v * 3, 'upperarm', 'lowerarm') > SLEEVE_CUT ? 2 : w > 24 ? 1 : 0; });
    const sleeve = name === 'jacket' || name === 'sweater' || name === 'sleevestripe';
    const hem = name === 'tee' && B !== LIB.f ? (p.hem ??= hemOf(p, (v) => isArmy(v) > 100 && up(P, v * 3, 'upperarm', 'lowerarm') > 0.5)) : null; // (his was cut with a bread knife)
    for (let i = 0; i < p.n; i++) {
      const a = i * 3, d = (v0 + i) * 3;
      const x = P[a], y = P[a + 1], z = P[a + 2];
      let dx = 0, dy = 0, dz = 0, arms = 0, hd = 0;
      for (let k = i * 4, e = k + 4; k < e; k++) {
        const w = W[k] / 255;
        if (!w) continue;
        const j = J[k];
        let s = cfg[j];
        if (B.arm[j] || s === g[0]) arms += w;
        if (sleeve && B.sleeve[j]) s = cfg[j] * (B.sleeve[j] + (1.04 - B.sleeve[j]) * smooth(0.8, 0.98, up(P, a))); // (…but the cuff goes round a hand)
        if (s === 1) { hd += w; continue; }
        const rx = x - B.rest[j * 3], ry = y - B.rest[j * 3 + 1], rz = z - B.rest[j * 3 + 2];
        if (s < 0) { dx += w * rx * (g[2] - 1) * (Math.abs(rx) > 0.34 ? 0.34 / Math.abs(rx) : 1); dz += w * rz * (g[3] - 1); }
        else {
          const q = B.dir[j];
          if (!q) { dx += w * rx * (s - 1) * 0.5; continue; }
          const l = rx * q[0] + ry * q[1] + rz * q[2];
          dx += w * (rx - q[0] * l) * (s - 1);
          dy += w * (ry - q[1] * l) * (s - 1);
          dz += w * (rz - q[2] * l) * (s - 1);
        }
      }
      let nx = N[a], ny = N[a + 1], nz = N[a + 2];
      let tuck = inset;
      if (name === 'head' && covered) tuck = (lod ? 0.055 : 0.035) * Math.max(smooth(neckY + (suit ? 0.03 : -0.02), neckY - (suit ? 0.05 : 0.2), y), z < -0.15 ? smooth(neckY + 0.12, neckY + 0.02, y) : 0, smooth(wide, wide + 0.07, Math.abs(x)) * smooth(neckY + 0.3, neckY + 0.15, y));
      else if (robe && (name === 'head' || name === 'bust')) tuck = 0.06 * Math.max(smooth(0.16, 0.34, Math.abs(x)) * smooth(neckY + 0.02, neckY - 0.14, y), smooth(0.08, 0.2, Math.abs(x)) * smooth(neckY - 0.12, neckY - 0.26, y)); // (all of it but what shows)
      else if (cuffed && (name === 'forearms' || name === 'hands')) tuck = 0.055 * smooth(0.92, 0.7, up(P, a)); // (thinner up the sleeve, both sides of the join alike)
      else if (o.own && name === 'shoulders') tuck = 0.05 * smooth(0.22, 0.42, up(P, a, 'upperarm', 'lowerarm')); // (in under your own arm, that starts there)
      else if (join?.[i] && (o.bared || name !== 'shoulders')) tuck = 0;
      else if (name === 'forearms' || (name === 'shoulders' && o.sleeve)) tuck = (tuck + (o.sleeve ? (lod ? 0.09 : 0.05) * smooth(0.62, 0.4, up(P, a, 'upperarm', 'lowerarm')) : 0)) * smooth(0.7, 0.5, up(P, a)); // (at the wrist it's as thick as the hand on it)
      else if (o.bared) tuck = 0.022 * smooth(0, 0.05, cutout(B).inside(x, y, z)); // (in under the edge of it)
      else if (name === 'trousers') tuck = 0.035 * smooth(hipY - 0.35, hipY - 0.05, y);
      if (tuck) (dx -= nx * tuck), (dy -= ny * tuck), (dz -= nz * tuck);
      if (belly && arms < 0.5 && hd < 0.5 && z > -0.02) {
        // a belly: it pushes out whatever's over it, and the light has to know
        const u = x / 0.36, t = (y - by) / (y < by ? 0.34 : 0.62);
        const b = belly * Math.exp(-u * u - t * t) * smooth(-0.02, 0.2, z);
        dz += b;
        nx += nz * b * 2 * u / 0.36;
        ny += nz * b * 2 * t / (y < by ? 0.34 : 0.62);
        const l = 1 / (Math.hypot(nx, ny, nz) || 1);
        nx *= l; ny *= l; nz *= l;
      }
      if (onFace)
        for (const q of nudges) {
          const r = ((x - q[0]) ** 2 + (y - q[1]) ** 2 + (z - q[2]) ** 2) * q[6];
          if (r > 5) continue;
          const e = Math.exp(-r);
          dx += q[3] * e; dy += q[4] * e; dz += q[5] * e;
        }
      if (own && name === 'collar') {
        // (looking down the inside of your own collar, it's a bit lighter in there)
        const l = Math.hypot(nx, (ny += 0.9), nz) || 1;
        nx /= l; ny /= l; nz /= l;
      }
      if (hem?.[i]) {
        // (straight across, both the edge of it and the fold it's sewn up with, and wide enough for the arm in it)
        const s = x > 0 ? 'l' : 'r', j = B.J[`upperarm_${s}`], q = B.dir[j], r = B.rest, e = B.J[`lowerarm_${s}`];
        const long = Math.hypot(r[e * 3] - r[j * 3], r[e * 3 + 1] - r[j * 3 + 1], r[e * 3 + 2] - r[j * 3 + 2]), u = up(P, a, 'upperarm', 'lowerarm') * long, m = (hem[i] > 1 ? 0.655 : 0.665) * long - u;
        const o = [x + dx - r[j * 3] - q[0] * u, y + dy - r[j * 3 + 1] - q[1] * u, z + dz - r[j * 3 + 2] - q[2] * u], w = Math.max(0, (hem[i] > 1 ? 0.098 : 0.09) * Math.max(1, g[0] / 0.83) / (Math.hypot(...o) || 1) - 1);
        dx += q[0] * m + o[0] * w; dy += q[1] * m + o[1] * w; dz += q[2] * m + o[2] * w;
      }
      const cuff = sleeve && arms > 0.5 && cuffs[x > 0 ? 'l' : 'r'];
      if (cuff) {
        const j = B.J[x > 0 ? 'hand_l' : 'hand_r'], q = B.dir[B.J[x > 0 ? 'lowerarm_l' : 'lowerarm_r']], r = B.rest, t = smooth(0.35, 0.85, up(P, a));
        if (t) {
          // (round it, close to it, and no further down it than your wrist)
          const ox = x + dx - r[j * 3], oy = y + dy - r[j * 3 + 1], oz = z + dz - r[j * 3 + 2], l = ox * q[0] + oy * q[1] + oz * q[2], c = cuff.off, k = cuff.k;
          dx += t * ((ox - q[0] * l) * (k - 1) - c[0] * k - q[0] * cuff.end);
          dy += t * ((oy - q[1] * l) * (k - 1) - c[1] * k - q[1] * cuff.end);
          dz += t * ((oz - q[2] * l) * (k - 1) - c[2] * k - q[2] * cuff.end);
        }
      }
      pos[d] = x + dx; pos[d + 1] = y + dy; pos[d + 2] = z + dz;
      nor[d] = nx; nor[d + 1] = ny; nor[d + 2] = nz;
      let m = X && name === 'head' ? (X[i] / 255) * stubble : 0;
      // (between two locks of hair there's more hair, not a bald head)
      if (thatch && name === 'head' && y > 1.95 && (y > 2.1 || Math.abs(x) < 0.15)) m = Math.max(m, smooth(0.02, 0.09, y - 2.06 - z * 0.9));
      for (let k = 0; k < 3; k++) col[d + k] = c[k] * (1 - m) + hairC[k] * m;
      // (a white sole on a dark shoe, a dark one on a white)
      if (X && name === 'shoes' && X[i] > 128) for (let k = 0; k < 3; k++) col[d + k] = c[0] + c[1] + c[2] > 1.2 ? c[k] * 0.55 : 0.3 + c[k] * 0.4;
    }
    if (o.plain) for (let i = v0; i < v0 + p.n; i++) (uv[i * 2] = 0.984), (uv[i * 2 + 1] = 0.06);
    else uv.set(UV, v0 * 2);
    si.set(J, v0 * 4);
    sw.set(W, v0 * 4);
    // (a short sleeve hangs off your upper arm, whatever your elbow's doing)
    if (name === 'tee') for (let k = 0; k < p.n * 4; k++) for (const x of 'lr') if (J[k] === B.J[`lowerarm_${x}`]) si[v0 * 4 + k] = B.J[`upperarm_${x}`];
    if (o.tied) tie(B, pos, si, sw, v0, p.n, o.tied);
    const r = Math.round(f[0] * 255), mt = Math.round(f[1] * 255);
    for (let i = v0; i < v0 + p.n; i++) (fin[i * 2] = r), (fin[i * 2 + 1] = mt);
    if (r === SKIN && !mt && (name === 'head' || name === 'hands')) for (let i = 0; i < p.n; i++) fin[(v0 + i) * 2 + 1] = thinness(B, name, p, i);
    if (name === 'head') flush.push([v0, p.n, c]);
    const sewn = own?.map((t) => t.length);
    const bins = [tris[lod * 3], tris[lod * 3 + 1], tris[lod * 3 + 2]];
    for (let t = 0; t < I.length; t += 3) {
      const a = I[t], b = I[t + 1], e = I[t + 2];
      if (o.cuff && [a, b, e].every((v) => up(P, v * 3) < 0.55)) continue;
      // (nor is there any arm up a short sleeve, or shoulder under a shirt, to poke out of it)
      if (o.sleeve && up(P, a * 3, 'upperarm', 'lowerarm') < o.sleeve && up(P, b * 3, 'upperarm', 'lowerarm') < o.sleeve && up(P, e * 3, 'upperarm', 'lowerarm') < o.sleeve) continue;
      // (shoulders, that is: ears are as far out as that too)
      if (bib > -9 && P[a * 3 + 1] < neckY + 0.15 && Math.min(Math.abs(P[a * 3]), Math.abs(P[b * 3]), Math.abs(P[e * 3])) > (B === LIB.f ? 0.16 : 0.29)) continue;
      if (name === 'shirtfront' && Math.min(Math.abs(P[a * 3]), Math.abs(P[b * 3]), Math.abs(P[e * 3])) > 0.2) continue; // (nor any shirt, under the arms of a jacket)
      if (P[a * 3 + 1] < bib && P[b * 3 + 1] < bib && P[e * 3 + 1] < bib) continue;
      const at = top ? 2 : B.arm[J[a * 4]] && B.arm[J[b * 4]] && B.arm[J[e * 4]] ? 0 : 1;
      if (!o.own) bins[at].push(v0 + a, v0 + b, v0 + e);
      if (own && !lod && at < 2 && !OTHERS.test(name) && !(name === 'shoulders' && o.sleeve) && (o.own || !(o.low || o.shy)) && !(name === 'shirtfront' && folded(P, N, a * 3, b * 3, e * 3))) {
        const t = [v0 + a, v0 + b, v0 + e], far = Math.min(past[a], past[b], past[e]);
        own[far > 1 ? 1 : 2].push(...t);
        if (far === 1) own[0].push(...t);
      }
    }
    if (own && !lod && lined([name, c, f, o]) && !OTHERS.test(name)) lining.push([v0, p.n, sewn, own.map((t) => t.length), p.slot]);
    v0 += p.n;
    if (!lod) nearN = v0;
    yield;
  }
  const worn = own?.[2].length;
  // the hat, the chain, the bag
  for (const e of extras) {
    const G = e.geo.attributes;
    pos.set(G.position.array.subarray(0, e.n * 3), v0 * 3);
    nor.set(G.normal.array.subarray(0, e.n * 3), v0 * 3);
    for (let i = 0; i < e.n; i++) {
      const v = v0 + i;
      if (e.decal && G.uv) (uv[v * 2] = e.decal[0] + G.uv.getX(i) * e.decal[2]), (uv[v * 2 + 1] = e.decal[1] + G.uv.getY(i) * e.decal[3]);
      else (uv[v * 2] = 0.984), (uv[v * 2 + 1] = 0.06);
      col.set(e.tint ? e.tint.subarray(i * 3, i * 3 + 3) : e.color, v * 3);
      fin[v * 2] = e.finish[0] * 255;
      fin[v * 2 + 1] = e.finish[1] * 255;
      if (e.wind) e.wind(v, pos, si, sw);
      else if (e.joint != null) (si[v * 4] = e.joint), (sw[v * 4] = 255);
      else ride((torso ??= torsoOf(B, pos, si, sw, nearN)), e, v, pos, si, sw);
    }
    const n = e.geo.index ? e.geo.index.count : e.n;
    for (let t = 0; t < n; t++) {
      const i = v0 + (e.geo.index ? e.geo.index.getX(t) : t);
      if (!e.wind) tris[e.top ? 2 : 1].push(i), tris[e.top ? 5 : 4].push(i);
      if (own && !e.top && !e.seen) own[e.wind ? 1 : 2].push(i); // (the ink goes where the arm goes)
    }
    v0 += e.n;
    yield; // (a lei's a lot of flowers)
  }
  if (own) {
    const shirt = ['shirtfront', 'collar', 'sweater', 'tee'].map((n) => wear.find((w) => w[0] === n)).find((w) => w && covered);
    yield;
    const P = plug(B, pos, si, sw, own[2].slice(0, worn), !covered);
    yield;
    const dye = (v, c, r, m) => { for (let k = 0; k < 3; k++) col[v * 3 + k] = c[k]; (uv[v * 2] = 0.984), (uv[v * 2 + 1] = 0.06), (fin[v * 2] = r), (fin[v * 2 + 1] = m); };
    const c = shirt ? shirt[1] : rgb(look.skin, 0.78 / 0.72), f = shirt ? shirt[2] : [(SKIN + 0.5) / 255, 0];
    pos.set(P.pos, v0 * 3);
    nor.set(P.nor, v0 * 3);
    si.set(P.J, v0 * 4);
    sw.set(P.W, v0 * 4);
    for (let i = 0; i < PLUG_N; i++) dye(v0 + i, c, f[0] * 255, f[1] * 255);
    for (const i of P.ix) own[2].push(v0 + i);
    v0 += PLUG_N;
    // 🤲 and your hands, on arms as thick as you are, thin enough up a sleeve that it goes round them
    const reg = BUILD[B === LIB.f ? 'f' : 'm'].regular, fore = g[1] / reg[1], uppr = g[0] / reg[0];
    const tone = rgb(look.skin, 0.8), short = !cuffed && covered;
    for (let i = 0; i < mine.n; i++) {
      const d = (v0 + i) * 3, x = mine.X[i], q = i % LIB.hand.n;
      const thick = (fore + (uppr - fore) * smooth(ELBOW + 50, ELBOW - 50, x)) * (1 - (cuffed ? 0.5 * smooth(-12, -50, x) : short ? 0.46 * smooth(ELBOW - 12, ELBOW - 84, x) : 0.4 * smooth(ELBOW - 130, ELBOW - 230, x) - 0.1 * smooth(ELBOW - 10, ELBOW - 90, x))) - 1;
      for (let k = 0; k < 3; k++) {
        pos[d + k] = mine.P[i * 3 + k] + mine.thin[i * 3 + k] * thick;
        nor[d + k] = mine.N[i * 3 + k];
        // (in gloves there's no pink in it, just how much light there is)
        col[d + k] = tone[k] * ((LIB.hand.C[q * 3 + (opts.gloves ? 1 : k)] / 255) * 1.2);
      }
      for (let k = 0; k < 2; k++) uv[(v0 + i) * 2 + k] = NAIL + (opts.gloves ? 8 : LIB.hand.U[q * 2 + k] / 4000);
      const up = cuffed ? smooth(-4, -18, x) : short ? smooth(-314, -330, x) : 0;
      // (light gets through a fingertip, and in between the fingers, where the sculpture's darkest: the blood shows there)
      const red = Math.max(smooth(72, 112, x), 0.75 * smooth(0.86, 0.5, (LIB.hand.C[q * 3 + 1] / 255) * 1.2) * smooth(-20, 10, x));
      (fin[(v0 + i) * 2] = opts.gloves ? 105 : OWN_SKIN), (fin[(v0 + i) * 2 + 1] = up > 0 ? 128 + 127 * up : opts.gloves ? 0 : 100 * red); // (it's not made of metal: that's how far up a sleeve it is, or how thin, see UP_SLEEVE)
    }
    si.set(mine.J, v0 * 4);
    sw.set(mine.W, v0 * 4);
    skin = [mine.I[cuffed ? 'long' : short ? 'short' : 'bare'], v0];
    v0 += mine.n;
    yield;
    // 🧵 clothes have an inside too: up a cuff or in behind a lapel there's cloth, not a hole
    inside = v0;
    for (const [from, n, a, b, slot] of lining) {
      for (const [q, k] of [[pos, 3], [nor, 3], [uv, 2], [col, 3], [fin, 2], [si, 4], [sw, 4]]) q.copyWithin(v0 * k, from * k, (from + n) * k);
      // (which way that faces is worked out from scratch: a turned-in edge has its back to where its front
      // was. And a bit more up than it does, so it's no darker in there than out here. Skin's lit the way
      // it is outside: a crease in your wrist, not a slit)
      if (!slot) {
        for (const k of [0, 1, 2]) for (let t = a[k]; t < b[k]; t += 3) own[k].push(own[k][t] - from + v0, own[k][t + 2] - from + v0, own[k][t + 1] - from + v0);
        v0 += n;
        continue;
      }
      nor.fill(0, v0 * 3, (v0 + n) * 3);
      for (const k of [0, 1, 2])
        for (let t = a[k]; t < b[k]; t += 3) {
          const v = [own[k][t] - from + v0, own[k][t + 2] - from + v0, own[k][t + 1] - from + v0], [x, y, z] = across(pos, v[0] * 3, v[1] * 3, v[2] * 3);
          own[k].push(...v);
          if (k) for (const i of v) (nor[i * 3] += x), (nor[i * 3 + 1] += y), (nor[i * 3 + 2] += z); // (0's are 2's all over again)
        }
      for (let i = v0 * 3; i < (v0 + n) * 3; i += 3) {
        const up = nor[i + 1] + Math.hypot(nor[i], nor[i + 1], nor[i + 2]) * 0.9, l = Math.hypot(nor[i], up, nor[i + 2]) || 1;
        (nor[i] /= l), (nor[i + 1] = up / l), (nor[i + 2] /= l);
      }
      v0 += n;
      yield;
    }
  }
  const cuts = [];
  const all = own ? [...tris, ...own] : tris;
  const ni = all.reduce((n, t) => n + t.length, skin ? skin[0].length : 0);
  const idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
  let i0 = 0;
  for (const t of all) {
    cuts.push(i0);
    idx.set(t, i0);
    i0 += t.length;
    if (own && t === own[1]) for (const i of skin[0]) idx[i0++] = skin[1] + i;
  }
  cuts.push(i0);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('finish', new THREE.BufferAttribute(fin, 2, true));
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
  geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4, true));
  geo.setIndex(new THREE.BufferAttribute(idx, 1));
  // (never worked out from the vertices: they're only where they were cut, not where they are)
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.45, 0), 2.7);
  geo.boundingBox = new THREE.Box3(new THREE.Vector3(-1, -SOLE, -0.7), new THREE.Vector3(1, 2.45, 0.7));
  return { geo, cuts, flush, inside, cuffed };
}
/** All of something that comes a bit at a time, now. */
function straight(bits) {
  for (;;) {
    const { done, value } = bits.next();
    if (done) return value;
  }
}
/** Which of its triangles: [from, to]. Near or far, with or without forearms (your phone's got them)
 *  and a head (your own: you're in it. Your own arms, all the way up, are drawn by armsOf(), unless you're whole). */
function drawn(cuts, lod, arms, head, whole = false) {
  if (!head && cuts.length > 7) return [cuts[whole ? 7 : 8], cuts[9]];
  const l = lod * 3;
  return [cuts[arms ? l : l + 1], cuts[head ? l + 3 : l + 2]];
}
/** Cloth held in by a belt: round there it goes with the hips, whatever the back's doing. */
function tie(B, pos, si, sw, v0, n, belt) {
  const hip = B.J.pelvis;
  for (let i = v0; i < v0 + n; i++) {
    const t = smooth(belt + 0.3, belt + 0.06, pos[i * 3 + 1]);
    if (!t || Math.abs(pos[i * 3]) > 0.52) continue; // (not the sleeves)
    const o = i * 4;
    let at = 0;
    for (let k = 0; k < 4; k++) {
      if (si[o + k] === hip && sw[o + k]) { at = k; break; }
      if (sw[o + k] < sw[o + at]) at = k;
    }
    if (si[o + at] !== hip) (si[o + at] = hip), (sw[o + at] = 0);
    let sum = 0;
    for (let k = 0; k < 4; k++) if (k !== at) sum += sw[o + k] = Math.round(sw[o + k] * (1 - t));
    sw[o + at] = 255 - sum;
  }
}

// 🧵 what needs an inside, for when you're in it: all of what you see of yourself, bar the shoes
const lined = ([name, , , o]) => name !== 'shoes' && !o.shy && (o.own || !(o.low || HEADISH.test(name)));
const PLUG = 32, SKIRT = [0.11, 0.07, 0.035, 0.012], DOME = 6, PLUG_N = PLUG * (SKIRT.length + DOME) + 1;
/**
 * 🧣 Looking down at yourself, there's no head on you, so there's a hole where the neck goes: this
 * closes it, a soft rise from the collar (or from the skin, if there's no collar) that you'd only
 * ever see as more of you. Its skirts are tucked in well under whatever you've got on, and every
 * stitch of them moves with the cloth it's under: sat down with your arms out it still fits.
 * body: the triangles you've got on.
 */
function plug(B, pos, si, sw, body, bare) {
  const cz = B.rest[B.J.neck_01 * 3 + 2] + 0.02;
  // whatever's up there and faces up, by where it is (seen from above, in squares)
  const T = [], CELL = 0.04, at = new Map();
  const cell = (v) => Math.floor(v / CELL);
  for (let i = 0; i < body.length; i += 3) {
    const a = body[i] * 3, b = body[i + 1] * 3, c = body[i + 2] * 3;
    if (Math.max(pos[a + 1], pos[b + 1], pos[c + 1]) < 1.1) continue;
    const det = (pos[b + 2] - pos[a + 2]) * (pos[c] - pos[a]) - (pos[b] - pos[a]) * (pos[c + 2] - pos[a + 2]);
    if (det < 1e-7) continue;
    for (let x = cell(Math.min(pos[a], pos[b], pos[c])); x <= cell(Math.max(pos[a], pos[b], pos[c])); x++)
      for (let z = cell(Math.min(pos[a + 2], pos[b + 2], pos[c + 2])); z <= cell(Math.max(pos[a + 2], pos[b + 2], pos[c + 2])); z++) {
        const k = x * 1000 + z;
        if (!at.has(k)) at.set(k, []);
        at.get(k).push(T.length);
      }
    T.push(a, b, c, det);
  }
  const hit = { y: -9, of: null };
  const top = (x, z) => {
    hit.y = -9;
    for (const i of at.get(cell(x) * 1000 + cell(z)) || []) {
      const a = T[i], b = T[i + 1], c = T[i + 2], d = T[i + 3];
      const u = ((z - pos[a + 2]) * (pos[c] - pos[a]) - (x - pos[a]) * (pos[c + 2] - pos[a + 2])) / d;
      const v = ((pos[b + 2] - pos[a + 2]) * (x - pos[a]) - (pos[b] - pos[a]) * (z - pos[a + 2])) / d;
      if (u < 0 || v < 0 || u + v > 1) continue;
      const y = pos[a + 1] + u * (pos[b + 1] - pos[a + 1]) + v * (pos[c + 1] - pos[a + 1]);
      if (y > hit.y) (hit.y = y), (hit.of = [[si, sw, a / 3, 1 - u - v], [si, sw, b / 3, u], [si, sw, c / 3, v]]);
    }
    return hit.y;
  };
  const P = new Float32Array(PLUG_N * 3), J = new Uint8Array(PLUG_N * 4), W = new Uint8Array(PLUG_N * 4), ix = [];
  const chest = [new Uint8Array([B.J.spine_03, 0, 0, 0]), new Uint8Array([255, 0, 0, 0]), 0];
  const S = SKIRT.length, R = [], H = [], of = [];
  const way = (i) => [Math.sin((i / PLUG) * Math.PI * 2), Math.cos((i / PLUG) * Math.PI * 2)];
  // all the way round: the highest of whatever's round your neck (cut across there, an edge at a time),
  // and in from there to where that stops, no lower (you'd be looking down the inside of your collar)
  const high = [];
  for (let t = 0; t < body.length; t += 3) if (Math.max(pos[body[t] * 3 + 1], pos[body[t + 1] * 3 + 1], pos[body[t + 2] * 3 + 1]) > 1) high.push(body[t], body[t + 1], body[t + 2]); // (your knees aren't)
  for (let i = 0; i < PLUG; i++) {
    const [s, c] = way(i);
    let best = -9;
    for (let t = 0; t < high.length; t += 3)
      for (let e = 0; e < 3; e++) {
        const a = high[t + e], b = high[t + ((e + 1) % 3)];
        if (Math.max(pos[a * 3 + 1], pos[b * 3 + 1]) <= best) continue;
        const qa = pos[a * 3] * c - (pos[a * 3 + 2] - cz) * s, qb = pos[b * 3] * c - (pos[b * 3 + 2] - cz) * s;
        if (qa > 0 === qb > 0) continue;
        const f = qa / (qa - qb), r = (pos[a * 3] + f * (pos[b * 3] - pos[a * 3])) * s + (pos[a * 3 + 2] + f * (pos[b * 3 + 2] - pos[a * 3 + 2]) - cz) * c;
        const y = pos[a * 3 + 1] + f * (pos[b * 3 + 1] - pos[a * 3 + 1]);
        if (r > 0.05 && r < 0.34 && y > best) (best = y), (R[i] = r), (of[i] = [[si, sw, a, 1 - f], [si, sw, b, f]]);
      }
    for (let r = R[i] - 0.01; r > 0.05 && top(s * r, cz + c * r) > best - 0.035; r -= 0.01) (R[i] = r), (of[i] = hit.of);
    H[i] = best;
  }
  const mean = H.reduce((a, b) => a + b, 0) / PLUG;
  for (let i = 0; i < PLUG; i++) {
    const [s, c] = way(i);
    const set = (ring, r, y, from) => {
      const v = ring * PLUG + i;
      (P[v * 3] = s * r), (P[v * 3 + 1] = y), (P[v * 3 + 2] = cz + c * r);
      mix(J, W, v, from);
    };
    for (let k = 0; k < DOME; k++) {
      const f = 1 - k / DOME;
      set(S + k, R[i] * f, H[i] * f * f + (mean + 0.045) * (1 - f * f) - 0.004, [...of[i].map(([a, b, v, w]) => [a, b, v, w * f]), [...chest, 1 - f]]);
    }
    // out under the cloth, further under it the further out (never coming up through it on the way, and
    // only as far as there's cloth to be under)
    let y = H[i] - 0.004, r = R[i], from = of[i];
    for (let k = S - 1; k >= 0; k--) {
      const to = R[i] + SKIRT[k], deep = 0.012 + SKIRT[k] * 0.35;
      let low = y - 0.004, end = to;
      for (let q = 1; q <= 8 && end === to; q++)
        for (const [s, c] of [way(i - 0.5), way(i + 0.5), way(i)]) {
          const t = q / 8;
          let h = top(s * (r + (to - r) * t), cz + c * (r + (to - r) * t));
          // (a shirt that stands off your back a bit: over the gap and in under the edge of it)
          for (let g = 0.01; bare && g < 0.08 && h < y - 0.25; g += 0.01) h = top(s * (r + (to - r) * t + g), cz + c * (r + (to - r) * t + g));
          if (h < y - 0.25) { end = r; break; }
          low = Math.min(low, (h - deep * t - y * (1 - t)) / t);
          from = hit.of;
        }
      if (end === r) low = y - 0.01;
      set(k, end, (y = low), from);
      r = end;
    }
  }
  P.set([0, mean + 0.041, cz], (PLUG_N - 1) * 3);
  mix(J, W, PLUG_N - 1, [[...chest, 1]]);
  for (let k = 1; k <= S + DOME; k++)
    for (let i = 0; i < PLUG; i++) {
      const a = (k - 1) * PLUG + i, b = (k - 1) * PLUG + ((i + 1) % PLUG);
      if (k === S + DOME) ix.push(a, b, PLUG_N - 1);
      else ix.push(a, b, a + PLUG, b, b + PLUG, a + PLUG);
    }
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(P, 3)).setIndex(ix);
  g.computeVertexNormals();
  return { pos: P, nor: g.attributes.normal.array, J, W, ix };
}
// a thing that lies on their clothes goes where the nearest bit of the torso goes
function ride(on, e, v, pos, si, sw) {
  const x = pos[v * 3], y = Math.max(pos[v * 3 + 1], e.low ?? -9), z = pos[v * 3 + 2];
  let best = 0, bd = 1e9;
  for (let i = 0; i < on.length; i += 4) {
    const dx = on[i] - x, dy = on[i + 1] - y, dz = on[i + 2] - z;
    const d = dx * dx + dy * dy + dz * dz;
    if (d < bd) (bd = d), (best = i);
  }
  best = on[best + 3];
  for (let k = 0; k < 4; k++) (si[v * 4 + k] = si[best * 4 + k]), (sw[v * 4 + k] = sw[best * 4 + k]);
}
/** The bits of them a thing can lie on: [x, y, z, which vertex], over and over. */
function torsoOf(B, pos, si, sw, n) {
  const torso = new Uint8Array(256);
  for (const j of ['spine_01', 'spine_02', 'spine_03', 'neck_01', 'pelvis', 'clavicle_l', 'clavicle_r']) torso[B.J[j]] = 1;
  const out = [];
  for (let i = 0; i < n; i += 2) {
    const o = i * 4;
    if (!torso[si[o]]) continue;
    // (not what's half on a leg or an arm: a cape's got no business swinging with either)
    let stray = false;
    for (let k = 1; k < 4; k++) if (sw[o + k] > 20 && !torso[si[o + k]]) stray = true;
    if (!stray) out.push(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2], i);
  }
  return new Float32Array(out);
}
/** The outside of their clothes, for laying things on: on(x, y, z, nx, ny, nz, out) is the point you
 *  land on coming in from out there along -n, `out` off the cloth (null: nothing there). */
function* shape(B, look, opts) {
  const W = yield* weaving(B, look, { ...opts, hair: 'bald', trunk: true, own: false, only: null }, []); // (only what a chain or a bag could lie on)
  const P = W.geo.attributes.position.array, J = W.geo.attributes.skinIndex.array, I = W.geo.index.array;
  const ok = new Set(['spine_01', 'spine_02', 'spine_03', 'neck_01', 'pelvis', 'clavicle_l', 'clavicle_r', 'upperarm_l', 'upperarm_r'].map((n) => B.J[n]));
  const T = [];
  for (let i = 0; i < W.cuts[3]; i += 3) if (ok.has(J[I[i] * 4]) || ok.has(J[I[i + 1] * 4])) T.push(I[i] * 3, I[i + 1] * 3, I[i + 2] * 3);
  W.geo.dispose();
  // (how low and how high each bit goes: most of them are nowhere near, and a chain asks a hundred times over)
  const lo = new Float32Array(T.length / 3), hi = new Float32Array(T.length / 3);
  for (let i = 0; i < lo.length; i++) {
    const a = P[T[i * 3] + 1], b = P[T[i * 3 + 1] + 1], c = P[T[i * 3 + 2] + 1];
    lo[i] = Math.min(a, b, c) - 1e-4;
    hi[i] = Math.max(a, b, c) + 1e-4;
  }
  const on = (x, y, z, nx, ny, nz, out = 0) => {
    const l = 1 / Math.hypot(nx, ny, nz);
    nx *= l; ny *= l; nz *= l;
    const ox = x + nx * 2, oy = y + ny * 2, oz = z + nz * 2;
    let best = 1e9;
    const low = Math.min(oy, oy - ny * 4), high = Math.max(oy, oy - ny * 4);
    for (let i = 0, k = 0; i < T.length; i += 3, k++) {
      if (hi[k] < low || lo[k] > high) continue;
      const a = T[i], b = T[i + 1], c = T[i + 2];
      const e1x = P[b] - P[a], e1y = P[b + 1] - P[a + 1], e1z = P[b + 2] - P[a + 2];
      const e2x = P[c] - P[a], e2y = P[c + 1] - P[a + 1], e2z = P[c + 2] - P[a + 2];
      const px = -(ny * e2z - nz * e2y), py = -(nz * e2x - nx * e2z), pz = -(nx * e2y - ny * e2x);
      const det = e1x * px + e1y * py + e1z * pz;
      if (det > -1e-9 && det < 1e-9) continue;
      const tx = ox - P[a], ty = oy - P[a + 1], tz = oz - P[a + 2];
      const u = (tx * px + ty * py + tz * pz) / det;
      if (u < 0 || u > 1) continue;
      const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x;
      const v = -(nx * qx + ny * qy + nz * qz) / det;
      if (v < 0 || u + v > 1) continue;
      const t = (e2x * qx + e2y * qy + e2z * qz) / det;
      if (t > 0 && t < best) best = t;
    }
    if (best > 1e8) return null;
    return new THREE.Vector3(ox - nx * (best - out), oy - ny * (best - out), oz - nz * (best - out));
  };
  const flat = (s) => (y, out = 0, x = 0) => on(x, y, 0, 0, 0, s, out)?.z ?? s * (0.25 + out);
  const collar = B.rest[B.J.neck_01 * 3 + 1] - 0.05;
  return { on, front: flat(1), behind: flat(-1), collar, waist: B.rest[B.J.spine_01 * 3 + 1], hips: B.rest[B.J.pelvis * 3 + 1], neckZ: B.rest[B.J.neck_01 * 3 + 2] };
}

// ---------- the skeleton ----------
function bones(B) {
  const mv = LIB?.moves ?? null;
  const S = { rest: B.rest };
  S.list = null;
  S.init = () => {
    if (S.list) return S;
    const m = mv ?? LIB.moves;
    S.list = m.bones.map((n) => B.J[n]);
    S.par = m.parents;
    const id = (S.id = Object.fromEntries(m.bones.map((n, i) => [n, i])));
    S.off = new Float32Array(m.bones.length * 3);
    m.bones.forEach((n, i) => {
      for (let k = 0; k < 3; k++) S.off[i * 3 + k] = B.rest[S.list[i] * 3 + k] - (S.par[i] < 0 ? 0 : B.rest[S.list[S.par[i]] * 3 + k]);
    });
    S.hip = B.rest[B.J.pelvis * 3 + 1] + SOLE; // how high their hips are, stood up
    const R = (n) => [0, 1, 2].map((k) => B.rest[B.J[n] * 3 + k]);
    // each arm: how long, which way its bones were cut, and its hand
    S.arms = ['r', 'l'].map((s) => {
      const sh = R(`upperarm_${s}`), el = R(`lowerarm_${s}`), wr = R(`hand_${s}`), mid = R(`middle_01_${s}`), idx = R(`index_01_${s}`), pk = R(`pinky_01_${s}`);
      const sub = (a, b) => a.map((v, i) => v - b[i]);
      const unit = (a) => { const l = Math.hypot(...a); return a.map((v) => v / l); };
      const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
      const u = unit(sub(el, sh)), f = unit(sub(wr, el));
      const q = new Float32Array(8);
      const nu = unit(cross(u, [0, 0, -1])), nf = unit(cross(f, [0, 0, -1]));
      qbasis(q, 0, ...u, ...nu);
      qbasis(q, 4, ...f, ...nf);
      for (const i of [0, 1, 2, 4, 5, 6]) q[i] = -q[i]; // (turned back: from how it was cut)
      const h = unit(sub(mid, wr));
      let palm = unit(cross(h, sub(idx, pk)));
      if (palm[1] > 0) palm = palm.map((v) => -v); // (cut with the palms facing down and in)
      const curl = unit(cross(h, palm)); // (turn about this and a finger closes on the palm)
      const grip = mid.map((v, i) => wr[i] + (v - wr[i]) * 0.85 + palm[i] * 0.05);
      const fingers = [];
      for (const [k, fn] of ['index', 'middle', 'ring', 'pinky', 'thumb'].entries()) for (let j = 1; j < 4; j++) { const n = `${fn}_0${j}_${s}`; if (B.J[n] != null) fingers.push({ j: B.J[n], f: k, k: j - 1, at: R(n), from: j === 1 ? wr : R(`${fn}_0${j - 1}_${s}`) }); }
      const side = s === 'l' ? 1 : -1;
      const pinkyward = cross(palm, h).reduce((d, v, i) => d + v * (pk[i] - idx[i]), 0) > 0 ? 1 : -1;
      const over = palm.map((v) => v * pinkyward); // (turn about this and a thumb goes across to the little finger)
      const hq = new Float32Array(4);
      qbasis(hq, 0, ...h, ...palm);
      for (let k = 0; k < 3; k++) hq[k] = -hq[k]; // (its hand, turned back too: see arm.point)
      return { s, side, hq, over, L1: Math.hypot(...sub(el, sh)), L2: Math.hypot(...sub(wr, el)), q, wr, grip, curl, palm, h, fingers, up: id[`upperarm_${s}`], lo: id[`lowerarm_${s}`], hand: id[`hand_${s}`] };
    });
    S.legs = ['r', 'l'].map((s) => ({ side: s === 'l' ? 1 : -1, th: id[`thigh_${s}`], ca: id[`calf_${s}`], fo: id[`foot_${s}`], ba: id[`ball_${s}`] }));
    return S;
  };
  return S;
}
// how closed each finger is [index, middle, ring, pinky, thumb], per knuckle
const HANDS = {
  relax: [0.28, 0.34, 0.4, 0.46, 0.12],
  grip: [1.05, 1.1, 1.15, 1.15, 0.5],
  fist: [1.45, 1.5, 1.5, 1.5, 1.1],
  flat: [0.06, 0.05, 0.07, 0.1, 0.05],
  peace: [0.02, 0.02, 1.5, 1.5, 0.8],
  thumb: [1.5, 1.5, 1.5, 1.5, -0.25],
  point: [0.03, 1.4, 1.5, 1.5, 0.6],
};

const N = 22;
const Lq = new Float32Array(N * 4); // each bone's own turn
const Wq = new Float32Array(N * 4); // …and where that leaves it, all told
const Wp = new Float32Array(N * 3);
const T4 = new Float32Array(16);
const T3 = new Float32Array(12);
const hipAt = new Float32Array(3);
const STILL = new Float32Array([0, 0, 0, 1]);
const inv32767 = 1 / 32767;

/** Mix a moment of one of the clips into Lq (w of the way), hips and all. */
function mixClip(mv, name, t, w, first) {
  const c = mv.clips[name];
  const d = mv.data;
  const f = (((t / c.dur) % 1) + 1) % 1 * c.n;
  const i0 = Math.floor(f) % c.n, i1 = (i0 + 1) % c.n, u = f - Math.floor(f);
  const S = N * 4 + 4;
  let a = c.at + i0 * S, b = c.at + i1 * S;
  for (let i = 0; i < N * 4; i += 4, a += 4, b += 4) {
    for (let k = 0; k < 4; k++) (T4[k] = d[a + k] * inv32767), (T4[4 + k] = d[b + k] * inv32767);
    if (first) qmix(Lq, i, T4, 0, T4, 4, u);
    else {
      qmix(T4, 8, T4, 0, T4, 4, u);
      qmix(Lq, i, Lq, i, T4, 8, w);
    }
  }
  for (let k = 0; k < 3; k++) {
    const p = (d[a + k] * (1 - u) + d[b + k] * u) / 10000;
    hipAt[k] = first ? p : hipAt[k] * (1 - w) + p * w;
  }
}

/** The bones, as three.js wants them (none of its own: the puppet's strings do the moving). */
const DUMMY = [];
class Bones extends THREE.Skeleton {
  constructor(n) {
    while (DUMMY.length < n) DUMMY.push(new THREE.Bone());
    super(DUMMY.slice(0, n), DUMMY.slice(0, n).map(() => new THREE.Matrix4()));
    this.fresh = true;
  }
  update() {
    if (this.fresh && this.boneTexture) (this.boneTexture.needsUpdate = true), (this.fresh = false);
  }
}
const put = (m, j, q, i, px, py, pz, R) => {
  // a turn (and where the bone's got to) about where it was cut
  const x = q[i], y = q[i + 1], z = q[i + 2], w = q[i + 3], o = j * 16;
  const a = 1 - 2 * (y * y + z * z), b = 2 * (x * y - z * w), c = 2 * (x * z + y * w);
  const d = 2 * (x * y + z * w), e = 1 - 2 * (x * x + z * z), f = 2 * (y * z - x * w);
  const g = 2 * (x * z - y * w), h = 2 * (y * z + x * w), k = 1 - 2 * (x * x + y * y);
  const rx = R[j * 3], ry = R[j * 3 + 1], rz = R[j * 3 + 2];
  m[o] = a; m[o + 1] = d; m[o + 2] = g; m[o + 3] = 0;
  m[o + 4] = b; m[o + 5] = e; m[o + 6] = h; m[o + 7] = 0;
  m[o + 8] = c; m[o + 9] = f; m[o + 10] = k; m[o + 11] = 0;
  m[o + 12] = px - (a * rx + b * ry + c * rz);
  m[o + 13] = py - (d * rx + e * ry + f * rz);
  m[o + 14] = pz - (g * rx + h * ry + k * rz);
  m[o + 15] = 1;
};

const _q = new THREE.Quaternion(), _qi = new THREE.Quaternion(), _v = new THREE.Vector3(), _s = new THREE.Vector3(), _e = new THREE.Quaternion();
const B4 = new Float32Array(4); // the puppet's body's turn
const C4 = new Float32Array(8);
const H4 = new Float32Array(8); // a hand, turned just so
const G4 = new Float32Array(8); // where a face is looking (a.gaze)

/** Pull the strings: from how the puppet's posed to where every bone is. */
function solve(a, now) {
  const p = a.person, B = p.B, S = B.skeleton, mv = LIB.moves, ARMS = p.yours || (p.mine && !a.head.visible) ? B.yours.arms : S.arms; // (looking down at yourself, your shoulders reach for what your hands do)
  const dt = p.t < 0 ? 0 : Math.min(0.1, Math.max(0, now - p.t));
  p.t = now;
  const time = now * p.rate + p.off;
  const l0 = a.legs[0].rotation, l1 = a.legs[1].rotation;

  // --- what are the legs up to? sat, astride something, walking, or just stood there
  const astride = Math.min(-l0.z, l1.z) > 0.5 || Math.min(l0.z, -l1.z) > 0.5 ? 1 : 0;
  const sit = Math.max(astride, smooth(0.45, 1.05, Math.min(-l0.x, -l1.x)));
  const s = (l0.x - l1.x) / 2; // (+: the first leg's behind)
  p.amp = Math.max(Math.abs(s), p.amp * Math.exp(-dt * 2.2));
  const walk = smooth(0.05, 0.24, p.amp) * (1 - sit) * (1 - smooth(0.2, 0.4, Math.abs(l0.z) + Math.abs(l1.z)));
  if (Math.abs(s - p.s) > 1e-4) p.rising = s > p.s;
  p.s = s;
  const run = a.run || 0;

  // --- the clip underneath it all
  mixClip(mv, 'idle', time, 1, true);
  // (his idea of standing about is a cowboy at noon: feet closer, arms down by their sides)
  for (let i = 0; i < 2; i++) {
    const L = S.legs[i], A = S.arms[i];
    for (const b of [L.th, L.ca]) qmix(Lq, b * 4, Lq, b * 4, STILL, 0, 0.62);
    qaxis(T4, 0, 0, 0, 1, A.side * -0.19);
    qmul(Lq, A.up * 4, T4, 0, Lq, A.up * 4);
  }
  if (p.talk > 0.01 && sit < 0.5) mixClip(mv, 'talk', time, p.talk, false);
  p.talk += ((a.talking ? 1 : 0) - p.talk) * Math.min(1, dt * 5);
  if (a.dance > 0.01) mixClip(mv, 'dance', a.beat ?? time, a.dance, false);
  if (walk > 0.01) {
    // in step with the puppet's legs, whoever's swinging them and however fast
    const u = Math.asin(clamp(s / (p.amp || 1), -1, 1));
    const ph = ((p.rising ? u : Math.PI - u) - Math.PI / 2) / (Math.PI * 2);
    const w = mv.clips.walk, j = mv.clips.jog;
    mixClip(mv, 'walk', (ph + w.back) * w.dur, walk * smooth(0, 0.5, p.amp + 0.15), false);
    if (run > 0.01) mixClip(mv, 'jog', (ph + j.back) * j.dur, run * walk, false);
  }
  if (sit > 0.01) mixClip(mv, p.talk > 0.5 ? 'sittalk' : 'sit', time, sit, false);

  // --- hips
  const body = a.body;
  B4[0] = body.quaternion.x; B4[1] = body.quaternion.y; B4[2] = body.quaternion.z; B4[3] = body.quaternion.w;
  const stand = hipAt[1] * S.hip - SOLE;
  const hy = stand * (1 - sit) + SEAT * sit;
  qrot(T3, 0, B4, 0, 0, 0.12, 0); // (it leans from the waist: the hips don't slide out from under it)
  Wp[0] = hipAt[0] * S.hip * (1 - sit) + body.position.x - T3[0];
  Wp[1] = hy + body.position.y * (1 - sit * 0.6);
  Wp[2] = B.rest[B.J.pelvis * 3 + 2] * (1 - sit) + body.position.z - T3[2] - sit * 0.02;

  // --- the head: some of the turn's in the neck
  const id = S.id;
  qeuler(T4, 0, a.head.rotation, 0.4);
  qmul(Lq, id.neck_01 * 4, T4, 0, Lq, id.neck_01 * 4);
  qeuler(T4, 0, a.head.rotation, 0.6);
  qmul(Lq, id.Head * 4, T4, 0, Lq, id.Head * 4);
  // (or it's looking right at something: a.gaze, [round, down] from straight ahead, whatever the clip's nodding at)
  const gaze = a.gaze;
  if (gaze) qaxis(G4, 0, 0, 1, 0, gaze[0]), qaxis(G4, 4, 1, 0, 0, gaze[1]), qmul(G4, 0, G4, 0, G4, 4);

  // --- the legs, if the puppet's put them somewhere (not just swinging: that's the walk's job)
  const PAR = S.par, OFF = S.off;
  for (let i = 0; i < 2; i++) {
    const L = S.legs[i], e = i ? l1 : l0;
    const k = Math.max(sit, smooth(0.08, 0.3, Math.max(Math.abs(e.x), Math.abs(e.z))) * (1 - walk));
    p.legK[i] = k;
    if (k < 0.01) continue;
    // the thigh the way it points (not quite level: stools are high), the shin hanging from it
    const x = e.x < -1 ? -1 + (e.x + 1) * 0.5 : e.x;
    qeuler(p.leg, i * 12, { x, y: e.y, z: e.z + (sit > 0.5 && !astride ? L.side * 0.1 : 0) });
    const bend = Math.max(0, -x) * (astride ? 0.8 : 1.02) + Math.abs(e.z) * (astride ? 0.3 : 0.15) + 0.04;
    qaxis(T4, 0, 1, 0, 0, bend);
    qmul(p.leg, i * 12 + 4, p.leg, i * 12, T4, 0);
    qaxis(T4, 0, 1, 0, 0, sit * 0.22 + 0.0);
    qmul(p.leg, i * 12 + 8, p.leg, i * 12 + 4, T4, 0);
  }

  // --- everything from the hips out
  for (let i = 0; i < N; i++) {
    const q = i * 4;
    if (PAR[i] < 0) qmul(Wq, q, B4, 0, Lq, q);
    else {
      const pq = PAR[i] * 4, pp = PAR[i] * 3;
      const leg = i === S.legs[0].th || i === S.legs[1].th;
      // (the legs hang from the hips, however the body leans)
      if (leg) qmul(Wq, q, Lq, 0, Lq, q);
      else qmul(Wq, q, Wq, pq, Lq, q);
      if (gaze && i === id.neck_01) qmix(Wq, q, Wq, q, G4, 0, 0.5); // (half of it's the neck's)
      else if (gaze && i === id.Head) for (let n = 0; n < 4; n++) Wq[q + n] = G4[n];
      qrot(T3, 0, Wq, pq, OFF[i * 3], OFF[i * 3 + 1], OFF[i * 3 + 2]);
      Wp[i * 3] = Wp[pp] + T3[0]; Wp[i * 3 + 1] = Wp[pp + 1] + T3[1]; Wp[i * 3 + 2] = Wp[pp + 2] + T3[2];
      for (let n = 0; n < 2; n++) {
        const L = S.legs[n], k = p.legK[n];
        if (k < 0.01) continue;
        const w = i === L.th ? 0 : i === L.ca ? 4 : i === L.fo ? 8 : -1;
        if (w >= 0) qmix(Wq, q, Wq, q, p.leg, n * 12 + w, k);
      }
    }
  }

  // --- the arms: where the puppet's hand would be is where theirs goes, with an elbow in it
  for (let i = 0; i < 2; i++) {
    const A = ARMS[i], arm = i ? a.armR : a.armL, e = arm.g.rotation;
    const holds = i === 0 && a.holding;
    const swing = Math.max(0, Math.abs(e.x) - 0.8 * walk);
    let k = smooth(0.2, 0.55, Math.hypot(swing, e.z * 1.1, e.y * 0.5));
    if (walk > 0.5 && Math.abs(e.z) < 0.3 && Math.abs(e.x) < 0.62) k = 0;
    let reach = arm.reach ?? 0;
    if (arm.at) k = 1; // (they've got hold of something: the hand's there, whatever the puppet's arm is doing)
    qeuler(C4, 0, e);
    qrot(T3, 0, C4, 0, 0, -1, 0);
    let dx = T3[0], dy = T3[1], dz = T3[2];
    if (holds && k < 1) {
      // a drink in it: held up in front, not dangled by the knee
      const u = 1 - k;
      dx += (0.1 * -A.side - dx) * u; dy += (-0.72 - dy) * u; dz += (0.66 - dz) * u;
      const l = 1 / Math.hypot(dx, dy, dz);
      dx *= l; dy *= l; dz *= l;
      reach = reach || 0.6 + 0.24 * k;
      k = 1;
    }
    p.armK[i] = k;
    const sh = A.up * 3;
    if (k > 0.01) {
      const cross = Math.max(0, -dx * A.side); // reaching over to the other side: arms folded
      if (!reach) reach = 0.985 - 0.13 * Math.max(0, Math.abs(dz)) - 0.26 * cross - 0.05 * Math.max(0, dy);
      const D = (A.L1 + A.L2) * clamp(reach, 0.3, 0.995);
      let tx, ty, tz;
      if (arm.point) {
        // which way the fingers point, and which way the palm faces
        const f = arm.point, m = arm.palm, l = 1 / Math.hypot(f[0], f[1], f[2]);
        const fx = f[0] * l, fy = f[1] * l, fz = f[2] * l, dot = m[0] * fx + m[1] * fy + m[2] * fz;
        const mx = m[0] - fx * dot, my = m[1] - fy * dot, mz = m[2] - fz * dot, ml = 1 / Math.hypot(mx, my, mz);
        qbasis(H4, 0, fx, fy, fz, mx * ml, my * ml, mz * ml);
        qmul(H4, 0, H4, 0, A.hq, 0);
      }
      if (arm.at) {
        // the middle of their fist on a spot (or, with no say in how the hand's turned, their wrist)
        T3[0] = T3[1] = T3[2] = 0;
        if (arm.point) qrot(T3, 0, H4, 0, A.grip[0] - A.wr[0], A.grip[1] - A.wr[1], A.grip[2] - A.wr[2]);
        tx = arm.at[0] - T3[0] - Wp[sh]; ty = arm.at[1] - T3[1] - Wp[sh + 1]; tz = arm.at[2] - T3[2] - Wp[sh + 2];
      } else if (arm.touch) {
        // a hand on something of theirs (the face, for a facepalm)
        qrot(T3, 0, Wq, id.Head * 4, arm.touch[0], arm.touch[1], arm.touch[2]);
        tx = Wp[id.Head * 3] + T3[0] - Wp[sh]; ty = Wp[id.Head * 3 + 1] + T3[1] - Wp[sh + 1]; tz = Wp[id.Head * 3 + 2] + T3[2] - Wp[sh + 2];
      } else {
        qrot(T3, 0, B4, 0, dx * D, dy * D, dz * D);
        tx = T3[0]; ty = T3[1]; tz = T3[2];
      }
      const d = clamp(Math.hypot(tx, ty, tz), 0.35, (A.L1 + A.L2) * 0.995);
      const il = 1 / Math.hypot(tx, ty, tz);
      tx *= il; ty *= il; tz *= il;
      // the elbow: down and back when the arm's low or out in front, out to the side when it's up
      const up = smooth(-0.1, 0.5, dy), pose = arm.elbow;
      const ex = pose ? pose[0] * A.side : A.side * (0.3 + 0.75 * up), ey = pose ? pose[1] : -0.75 + 0.55 * up, ez = pose ? pose[2] : -0.6 + 0.2 * up;
      qrot(T3, 3, B4, 0, ex, ey, ez);
      let px = T3[3], py = T3[4], pz = T3[5];
      const dot = px * tx + py * ty + pz * tz;
      px -= dot * tx; py -= dot * ty; pz -= dot * tz;
      const pl = 1 / (Math.hypot(px, py, pz) || 1);
      px *= pl; py *= pl; pz *= pl;
      const cs = clamp((A.L1 * A.L1 + d * d - A.L2 * A.L2) / (2 * A.L1 * d), -1, 1), sn = Math.sqrt(1 - cs * cs);
      const ux = tx * cs + px * sn, uy = ty * cs + py * sn, uz = tz * cs + pz * sn;
      let fx = (tx * d - ux * A.L1) / A.L2, fy = (ty * d - uy * A.L1) / A.L2, fz = (tz * d - uz * A.L1) / A.L2;
      const fl = 1 / Math.hypot(fx, fy, fz);
      fx *= fl; fy *= fl; fz *= fl;
      // the hinge they both bend round
      let nx = ty * pz - tz * py, ny = tz * px - tx * pz, nz = tx * py - ty * px;
      qbasis(T4, 0, ux, uy, uz, nx, ny, nz);
      qmul(T4, 8, T4, 0, A.q, 0);
      qbasis(T4, 0, fx, fy, fz, nx, ny, nz);
      qmul(T4, 12, T4, 0, A.q, 4);
      qmix(Wq, A.up * 4, Wq, A.up * 4, T4, 8, k);
      // palms down on a table (unless there's something in them), the forearm turning halfway
      const flat = holds || arm.grip || arm.touch ? 0 : smooth(0.35, 0.8, dz) * 1.15;
      let tw = arm.twist ?? flat * A.side;
      if (arm.point) {
        // (a hand turned on purpose turns the forearm along with it, or the wrist wrings like a towel)
        T4[0] = -T4[12]; T4[1] = -T4[13]; T4[2] = -T4[14]; T4[3] = T4[15];
        qmul(H4, 4, H4, 0, T4, 0);
        tw = 2 * Math.atan2(H4[4] * fx + H4[5] * fy + H4[6] * fz, H4[7]);
        if (tw > Math.PI) tw -= Math.PI * 2;
        else if (tw < -Math.PI) tw += Math.PI * 2;
      }
      qaxis(T4, 0, fx, fy, fz, tw * 0.65);
      qmul(T4, 4, T4, 0, T4, 12);
      qmix(Wq, A.lo * 4, Wq, A.lo * 4, T4, 4, k);
      qaxis(T4, 0, fx, fy, fz, tw);
      qmul(T4, 4, T4, 0, T4, 12);
      if (p.fore) for (let n = 0; n < 4; n++) (p.fore[i * 8 + n] = T4[12 + n]), (p.fore[i * 8 + 4 + n] = T4[4 + n]); // (layArm())
      if (arm.point) for (let n = 0; n < 4; n++) T4[4 + n] = H4[n];
      qmix(Wq, A.hand * 4, Wq, A.hand * 4, T4, 4, k);
      for (const [b, pr] of [[A.lo, A.up], [A.hand, A.lo]]) {
        qrot(T3, 0, Wq, pr * 4, OFF[b * 3], OFF[b * 3 + 1], OFF[b * 3 + 2]);
        for (let n = 0; n < 3; n++) Wp[b * 3 + n] = Wp[pr * 3 + n] + T3[n];
      }
    }
  }

  // --- out to the mesh: every bone's matrix, then the fingers
  const M = p.skel.boneMatrices, R = B.rest;
  for (let i = 0; i < N; i++) put(M, S.list[i], Wq, i * 4, Wp[i * 3], Wp[i * 3 + 1], Wp[i * 3 + 2], R);
  for (let i = 0; i < 2; i++) {
    const A = ARMS[i], arm = i ? a.armR : a.armL;
    const how = arm.fingers || HANDS[arm.hand2] || (arm.grip || (i === 0 && a.holding) || (i === 1 && a.phoneInHand) ? HANDS.grip : HANDS.relax);
    if (p.yours) {
      if (p.armK[i] < 0.99) for (let n = 0; n < 8; n++) p.fore[i * 8 + n] = Wq[A.lo * 4 + (n & 3)];
      layArm(p, A, how, M);
      if (!a.head.visible) continue; // (seen from outside, you've got everybody's hands)
    }
    const h = A.hand;
    const F = p.fq, Fp = p.fp;
    for (const f of A.fingers) {
      const thumb = f.f === 4;
      // (shut tight, it's the knuckles that do the most of it: a fist, not a claw)
      const shut = thumb ? 0 : smooth(1.1, 1.4, how[f.f]);
      const c = how[f.f] * (thumb ? 1 : f.k === 0 ? 0.8 + 0.3 * shut : f.k === 1 ? 1 + 0.15 * shut : 1 - 0.2 * shut);
      // (the thumb folds across the palm, the rest of them onto it)
      if (thumb) qaxis(T4, 0, A.h[0] * A.side, A.h[1] * A.side, A.h[2] * A.side, c * (f.k ? 0.5 : 0.35));
      else qaxis(T4, 0, A.curl[0], A.curl[1], A.curl[2], c);
      if (thumb && f.k && c > 0.25) {
        // (…and lies over them, when it's a fist)
        qaxis(T4, 4, A.over[0], A.over[1], A.over[2], (c - 0.25) * 0.95);
        qmul(T4, 0, T4, 4, T4, 0);
      }
      const src = f.k === 0;
      if (src) { qmul(F, 0, Wq, h * 4, T4, 0); qrot(T3, 0, Wq, h * 4, f.at[0] - f.from[0], f.at[1] - f.from[1], f.at[2] - f.from[2]); for (let n = 0; n < 3; n++) Fp[n] = Wp[h * 3 + n] + T3[n]; }
      else { qrot(T3, 0, F, 0, f.at[0] - f.from[0], f.at[1] - f.from[1], f.at[2] - f.from[2]); for (let n = 0; n < 3; n++) Fp[n] += T3[n]; qmul(F, 0, F, 0, T4, 0); }
      put(M, f.j, F, 0, Fp[0], Fp[1], Fp[2], R);
    }
  }
  p.skel.fresh = true;

  if (p.hands) for (let i = 0; i < 2; i++) p.hands[i](Wq, Wp, ARMS[i]); // (whoever wants to know where they've got to)

  // --- and what's hung on the puppet goes where the real head and hands are
  _qi.copy(body.quaternion).invert();
  _q.set(Wq[id.Head * 4], Wq[id.Head * 4 + 1], Wq[id.Head * 4 + 2], Wq[id.Head * 4 + 3]);
  _v.set(B.skull[0] - B.head[0], B.skull[1] - B.head[1], B.skull[2] - B.head[2]).applyQuaternion(_q);
  _v.x += Wp[id.Head * 3] - body.position.x; _v.y += Wp[id.Head * 3 + 1] - body.position.y; _v.z += Wp[id.Head * 3 + 2] - body.position.z;
  _v.applyQuaternion(_qi);
  a.head.matrix.compose(_v, _q.premultiply(_qi), _s.setScalar(HEAD_S));
  a.head.matrixWorldNeedsUpdate = true;
  for (let i = 0; i < 2; i++) {
    const A = ARMS[i], g = (i ? a.armR : a.armL).g;
    qrot(T3, 0, Wq, A.hand * 4, A.grip[0] - A.wr[0], A.grip[1] - A.wr[1], A.grip[2] - A.wr[2]);
    _v.set(Wp[A.hand * 3] + T3[0] - body.position.x, Wp[A.hand * 3 + 1] + T3[1] - body.position.y, Wp[A.hand * 3 + 2] + T3[2] - body.position.z).applyQuaternion(_qi);
    _e.copy(g.quaternion);
    _s.set(0, OLD_HAND, 0).applyQuaternion(_e);
    g.matrix.compose(_v.add(_s), _e, _s.setScalar(1));
    g.matrixWorldNeedsUpdate = true;
  }
  // (whatever they've got in their hand stays the right way up)
  if (a.held3) a.held3.quaternion.copy(a.armL.g.quaternion).invert();
}
export const HEAD_S = 0.52; // the puppet's head was that much bigger

// how each hat sits on a real head: wide, tall, deep, and how far down it's pulled
const HAT_FIT = {
  any: [0.48, 0.5, 0.59, -0.02],
  balaclava: [0.47, 0.62, 0.73, -0.045],
  cap: [0.5, 0.58, 0.6, -0.125],
  cowboy: [0.5, 0.52, 0.6, -0.085],
  tophat: [0.52, 0.5, 0.63, -0.085],
  sombrero: [0.52, 0.5, 0.62, -0.085],
  chef: [0.5, 0.5, 0.6, -0.06],
  crown: [0.51, 0.52, 0.61, -0.07],
  cone: [0.56, 0.52, 0.62, -0.06],
  party: [0.5, 0.55, 0.5, 0.005],
};
const clock = () => performance.now() / 1000;
const plainUpdate = THREE.Object3D.prototype.updateMatrixWorld;
const _c = new THREE.Vector3();

// hats, glasses and the like: things made for the old round head (0.42 across), fitted to this one.
// Plain solid bits are sewn into the person; the odd glowing or see-through one hangs on the head
const opaque = (m) => !m.transparent || m.opacity >= 0.6;
function collect(group, M, out, joint, top, low) {
  group.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(group.matrixWorld).invert();
  const m4 = new THREE.Matrix4();
  const left = [];
  group.traverse((o) => {
    if (!o.isMesh || !o.visible || o.material.visible === false) return;
    const m = o.material;
    if (!o.userData.decal && (Array.isArray(m) || !opaque(m) || m.map)) return void left.push(o);
    const geo = o.geometry.clone();
    if (!geo.attributes.normal) geo.computeVertexNormals();
    m4.multiplyMatrices(inv, o.matrixWorld).premultiply(M);
    geo.applyMatrix4(m4);
    if (m4.determinant() < 0) turnRound(geo);
    if (m.side === THREE.DoubleSide) bothSides(geo);
    const c = m.color.clone();
    if (m.emissive && m.emissiveIntensity) c.add(m.emissive.clone().multiplyScalar(m.emissiveIntensity));
    out.push({ geo, color: o.userData.decal ? WHITE : [c.r, c.g, c.b], finish: [m.roughness ?? 1, m.metalness ?? 0], joint, top, low, decal: o.userData.decal || null });
  });
  return left;
}
function turnRound(g) {
  if (!g.index) g.setIndex([...Array(g.attributes.position.count).keys()]);
  const a = g.index.array;
  for (let i = 0; i < a.length; i += 3) [a[i + 1], a[i + 2]] = [a[i + 2], a[i + 1]];
}
function bothSides(g) {
  const n = g.attributes.position.count;
  const ix = g.index ? [...g.index.array] : [...Array(n).keys()];
  for (const k of ['position', 'normal', 'uv']) {
    const at = g.attributes[k];
    if (!at) continue;
    const a = new Float32Array(at.array.length * 2);
    a.set(at.array);
    a.set(k === 'normal' ? at.array.map((v) => -v) : at.array, at.array.length);
    g.setAttribute(k, new THREE.BufferAttribute(a, at.itemSize));
  }
  const back = [];
  for (let i = 0; i < ix.length; i += 3) back.push(ix[i] + n, ix[i + 2] + n, ix[i + 1] + n);
  g.setIndex([...ix, ...back]);
}
/** A few plain bits as one still mesh in everybody's material (what's in their hand: one draw, not eight). */
function oneMesh(B, list) {
  let nv = 0;
  const ix = [];
  for (const e of list) {
    const n = e.geo.attributes.position.count;
    const I = e.geo.index;
    for (let i = 0; i < (I ? I.count : n); i++) ix.push(nv + (I ? I.getX(i) : i));
    nv += n;
  }
  const g = new THREE.BufferGeometry();
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), col = new Float32Array(nv * 3), fin = new Uint8Array(nv * 2);
  let v = 0;
  for (const e of list) {
    const G = e.geo.attributes, n = G.position.count;
    pos.set(G.position.array, v * 3);
    nor.set(G.normal.array, v * 3);
    for (let i = 0; i < n; i++, v++) {
      if (e.decal && G.uv) (uv[v * 2] = e.decal[0] + G.uv.getX(i) * e.decal[2]), (uv[v * 2 + 1] = e.decal[1] + G.uv.getY(i) * e.decal[3]);
      else (uv[v * 2] = 0.984), (uv[v * 2 + 1] = 0.06);
      col.set(e.color, v * 3);
      fin[v * 2] = e.finish[0] * 255;
      fin[v * 2 + 1] = e.finish[1] * 255;
    }
    e.geo.dispose();
  }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('finish', new THREE.BufferAttribute(fin, 2, true));
  g.setIndex(ix);
  return new THREE.Mesh(g, B.still);
}

/**
 * Somebody. look: avatar.js. kit: what avatar.js makes hats and glasses with:
 * { hat(id, group), glasses(id, group), neck(id, group, fit), back(id, group, fit), held(id, group), phone(look, arm), tattoo }.
 * opts.dress: one of the bottle girls' outfits. opts.looseHat: the hat's its own thing (it flies off).
 * opts.only: a RegExp: just these bits of them (their hair, their shoes: what's for sale in style3d.js), the detailed ones, or with near: false
 * the plainer ones.
 * opts.own: you, who'll be looking down at it with a.head switched off (nobody else is headless). Your
 * arms aren't on it then: they're armsOf()'s. opts.arms: they are, this once (on the bull). opts.gloves: black gloves.
 */
export const buildPerson = (look, opts, kit) => straight(personBits(look, opts, kit));
/** The same, a bit at a time: every `yield` is a good moment to go and draw a frame. (Changed your mind
 *  halfway? Just stop asking: nothing's gone to the GPU yet.) */
export function* personBits(look, opts, kit) {
  const sex = sexOf(look);
  const B = LIB[sex];
  B.skeleton.init();
  const root = new THREE.Group();
  const bodyG = new THREE.Group();
  const head = new THREE.Group();
  root.add(bodyG);
  bodyG.add(head);
  const arm = (x) => {
    const g = new THREE.Group();
    g.position.set(x, 1.3, 0); // (the puppet's shoulder. Where it really goes: solve())
    g.matrixAutoUpdate = false;
    const hand = new THREE.Group();
    hand.position.y = -OLD_HAND;
    g.add(hand);
    bodyG.add(g);
    return { g, hand };
  };
  const armL = arm(-0.62), armR = arm(0.62);
  head.position.y = 1.95;
  head.matrixAutoUpdate = false;
  const legs = [-0.24, 0.24].map((x) => {
    const g = new THREE.Group();
    g.position.x = x;
    root.add(g);
    return g;
  });

  const extras = [];
  const [sx, sy, sz] = B.skull;
  const hd = B.J.Head;
  const headRest = new THREE.Matrix4().makeScale(HEAD_S, HEAD_S, HEAD_S).setPosition(sx, sy, sz);
  const toHead = new THREE.Matrix4().copy(headRest).invert();
  const hang = (left, M, on) => {
    if (!left.length) return;
    for (const o of left) {
      o.updateMatrixWorld(true);
      const m = new THREE.Mesh(o.geometry, o.material);
      m.applyMatrix4(new THREE.Matrix4().multiplyMatrices(M, o.matrixWorld));
      m.renderOrder = o.renderOrder;
      on.add(m);
    }
  };
  // 🎩
  const cover = kit.covers.has(look.hat);
  const bulky = cover && ['long', 'bun', 'ponytail'].includes(look.hair);
  const hair = look.hat === 'balaclava' ? 'bald' : cover && !['long', 'ponytail', 'bald', 'buzz'].includes(look.hair) ? 'buzz' : look.hair;
  let hat = null;
  if (look.hat) {
    const g = new THREE.Group();
    kit.hat(look.hat, g);
    const k = bulky || look.hair === 'long' ? 1.07 : 1;
    const [w, h, d, y] = HAT_FIT[look.hat] || HAT_FIT.any;
    const H = HEAD_K / 1.08;
    const M = new THREE.Matrix4().makeScale(w * k * H, h * H, d * k * H).setPosition(sx, sy + y * H, sz - 0.015);
    if (opts.looseHat) {
      const on = [];
      const left = collect(g, new THREE.Matrix4(), on, hd, true);
      hat = new THREE.Group();
      hat.name = 'hat';
      if (on.length) hat.add(oneMesh(B, on));
      hang(left, new THREE.Matrix4(), hat);
      const inner = hat;
      hat = new THREE.Group();
      hat.add(inner);
      inner.matrixAutoUpdate = false;
      inner.matrix.multiplyMatrices(toHead, M).multiply(new THREE.Matrix4().makeTranslation(0, 0, 0));
      head.add(hat);
    } else hang(collect(g, M, extras, hd, true), new THREE.Matrix4().multiplyMatrices(toHead, M), head);
  }
  // 😎 the bridge on the nose, a lens over each eye
  if (look.glasses) {
    const g = new THREE.Group();
    kit.glasses(look.glasses, g);
    const k = B.eye[0] / 0.158;
    const M = new THREE.Matrix4().makeScale(k * 1.02, k * 1.02, 0.6).setPosition(0, B.eye[1] - 0.08 * k, B.mouth[2] + 0.022 - 0.4 * 0.6);
    hang(collect(g, M, extras, hd, true), new THREE.Matrix4().multiplyMatrices(toHead, M), head);
  }
  // ⛓️ 🎒 what lies on their chest, or their back
  if (look.neck || look.back || (look.top === 'tux' && !look.neck)) {
    const fit = yield* shape(B, look, opts);
    yield;
    const I4 = new THREE.Matrix4();
    const low = fit.waist + 0.1;
    const lay = (make, id, joint) => {
      const g = new THREE.Group();
      make(id, g, fit);
      hang(collect(g, I4, extras, joint, false, low), I4, bodyG);
    };
    if (look.neck || look.top === 'tux') lay(kit.neck, look.neck || 'blackbow', null), yield;
    if (look.back) lay(kit.back, look.back, look.back === 'cape' ? null : B.J.spine_03);
  }
  yield;
  // 🖋️ on the forearm if you can see it, on the neck if you can't
  const ink = kit.ink(look.tattoo);
  if (ink != null) {
    const t = tattoo(B, look, opts, ink);
    extras.push(t);
    // (…and once more, on the arm you see yourself)
    if (opts.own && !t.top) (t.seen = true), extras.push(tattoo(B, look, opts, ink, ownArms(B)));
  }

  const w = yield* weaving(B, look, { ...opts, hair }, extras);
  for (const e of extras) e.geo.dispose();
  const yours = opts.own && opts.arms ? ownArms(B) : null;
  const skel = new Bones(yours ? yours.bones : B.names.length);
  const mesh = new THREE.SkinnedMesh(w.geo, yours ? B.own : B.mat);
  mesh.name = 'person';
  mesh.bindMode = 'detached';
  mesh.bind(skel, new THREE.Matrix4());
  mesh.boundingSphere = w.geo.boundingSphere;
  mesh.boundingBox = w.geo.boundingBox;
  mesh.castShadow = true;
  mesh.raycast = (ray, hits) => poke(B, skel, mesh, ray, hits);
  root.add(mesh);

  const person = { B, sex, skel, mesh, cuffed: w.cuffed, cuts: w.cuts, flush: w.flush, inside: w.inside, t: -1, off: Math.random() * 50, rate: 0.92 + Math.random() * 0.16, amp: 0, s: 0, rising: true, talk: 0, legK: [0, 0], armK: [0, 0], leg: new Float32Array(24), fq: new Float32Array(4), fp: new Float32Array(3), far: 0, seen: 0, next: 0, lod: 0, mine: !!opts.own, yours, fore: yours && new Float32Array(16) };
  const a = { root, body: bodyG, head, armL, armR, legs, holding: !!look.held, phoneInHand: !!opts.phoneInHand, props: { peace: new THREE.Group(), thumb: new THREE.Group() }, person, hat, mesh };
  // (the emotes' fingers are real ones now: switching the old ones on closes the right hand of them)
  for (const [k, how] of [['peace', 'peace'], ['thumb', 'thumb']]) {
    let on = false;
    Object.defineProperty(a.props[k], 'visible', { get: () => on, set: (v) => { if (v) armL.hand2 = how; else if (armL.hand2 === how) armL.hand2 = null; on = v; } });
  }
  // 🍺 in their hand, the right way up
  if (look.held) {
    const g = new THREE.Group();
    kit.held(look.held, g);
    const on = [];
    const left = collect(g, new THREE.Matrix4().makeScale(0.8, 0.8, 0.8), on, 0, false);
    const h = (a.held3 = new THREE.Group());
    h.position.set(0, -OLD_HAND, 0);
    const lift = new THREE.Group();
    lift.position.set(0, 0.02, 0.05);
    if (on.length) lift.add(oneMesh(B, on));
    hang(left, new THREE.Matrix4().makeScale(0.8, 0.8, 0.8), lift);
    h.add(lift);
    armL.g.add(h);
  }
  if (opts.phoneInHand) kit.phone(look, armR.g);
  root.traverse((o) => o.isMesh && o !== mesh && (o.castShadow = false)); // (little things: every shadow's another draw)

  const range = () => {
    const [from, to] = drawn(person.cuts, person.lod, armL.g.visible || armR.g.visible, head.visible, !!yours);
    mesh.geometry.setDrawRange(from, to - from);
  };
  mesh.onBeforeRender = (r, s, cam) => {
    // how big they are on the screen, near enough: how far off, in people
    const e = mesh.matrixWorld.elements;
    _c.setFromMatrixPosition(cam.matrixWorld);
    const d = Math.hypot(_c.x - e[12], _c.y - e[13], _c.z - e[14]) / (Math.hypot(e[4], e[5], e[6]) || 1);
    person.far = d * (cam.isPerspectiveCamera ? Math.min(1.4, Math.tan((cam.fov * Math.PI) / 360) / 0.7) : 1);
    person.seen = performance.now();
    person.lod = person.far > (person.lod ? 11 : 12.5) ? 1 : 0;
    range();
  };
  root.updateMatrixWorld = function (force) {
    if (this.visible) {
      const now = clock();
      // up close, every frame. Across the hall, or out of sight, now and then
      if (now >= person.next || person.t < 0) {
        const f = performance.now() - person.seen > 400 ? 0.2 : person.far > 40 ? 0.066 : person.far > 20 ? 0.03 : 0;
        person.next = now + f * (0.85 + Math.random() * 0.3);
        solve(a, now);
      }
      range();
    }
    plainUpdate.call(this, force);
  };
  a.blush = (hex, k) => blush(a, hex, k);
  // (you, seen by yourself, or from outside: you3d.js)
  a.inside = (on) => (mesh.material = yours ? B.own : on ? B.top : B.mat);
  solve(a, 0); // (so their hands and head are somewhere, whoever asks before they're first drawn)
  person.t = -1;
  return a;
}

// 👉 clicked on, punched, shot at (and looked at: the crosshair asks every frame). A few sausages where
// the bones are now, not nine thousand triangles. [from, to, how thick]
const SAUSAGES = [
  ['pelvis', 'spine_02', 0.34], ['spine_02', 'spine_03', 0.34], ['spine_03', 'neck_01', 0.32], ['neck_01', 'Head', 0.16],
  ...['l', 'r'].flatMap((s) => [[`upperarm_${s}`, `lowerarm_${s}`, 0.15], [`lowerarm_${s}`, `hand_${s}`, 0.13], [`thigh_${s}`, `calf_${s}`, 0.21], [`calf_${s}`, `foot_${s}`, 0.17]]),
];
const _ray = new THREE.Ray(), _inv = new THREE.Matrix4(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _on = new THREE.Vector3();
function poke(B, skel, mesh, ray, hits) {
  _ray.copy(ray.ray).applyMatrix4(_inv.copy(mesh.matrixWorld).invert());
  if (_ray.distanceSqToPoint(_a.set(0, 0.45, 0)) > 7) return; // (nowhere near)
  const M = skel.boneMatrices;
  const now = (j, x, y, z, v) => {
    const o = j * 16;
    return v.set(M[o] * x + M[o + 4] * y + M[o + 8] * z + M[o + 12], M[o + 1] * x + M[o + 5] * y + M[o + 9] * z + M[o + 13], M[o + 2] * x + M[o + 6] * y + M[o + 10] * z + M[o + 14]);
  };
  const joint = (n, v) => now(B.J[n], B.rest[B.J[n] * 3], B.rest[B.J[n] * 3 + 1], B.rest[B.J[n] * 3 + 2], v);
  let best = 1e9;
  const test = (r) => {
    const d = _ray.distanceSqToSegment(_a, _b, _on);
    if (d < r * r) best = Math.min(best, Math.max(0, _on.distanceTo(_ray.origin) - Math.sqrt(r * r - d)));
  };
  for (const [p, q, r] of SAUSAGES) joint(p, _a), joint(q, _b), test(r);
  now(B.J.Head, ...B.skull, _a);
  _b.copy(_a).y += 0.08;
  test(0.27);
  if (best > 1e8) return;
  const point = _ray.at(best, new THREE.Vector3()).applyMatrix4(mesh.matrixWorld);
  const distance = point.distanceTo(ray.ray.origin);
  if (distance >= ray.near && distance <= ray.far) hits.push({ distance, point, object: mesh });
}

function tattoo(B, look, opts, ink, mine = null) {
  const bare = ['tshirt', 'hawaiian', 'tank', undefined].includes(look.top) || !!opts.dress;
  const g = BUILD[B === LIB.f ? 'f' : 'm'][look.build] || BUILD.m.regular;
  const R = (n) => new THREE.Vector3().fromArray(B.rest, B.J[n] * 3);
  let geo;
  let joint;
  const verts = mine ? { n: mine.n / 2, P: mine.P } : part(B, bare ? 'forearms' : 'head', 0);
  let wind = null;
  if (bare) {
    // round the outside of the left forearm (the hand your drink's in), where you see it yourself
    const a = R('lowerarm_r'), b = R('hand_r');
    joint = B.J.lowerarm_r;
    geo = wrap(verts, a.clone().lerp(b, 0.18), a.clone().lerp(b, 0.78), new THREE.Vector3(-0.35, 0.55, 0.75), 1.0, mine ? g[1] / BUILD[B === LIB.f ? 'f' : 'm'].regular[1] - 0.02 : g[1], a, b);
    // (your own forearm twists all the way down it, and the ink twists with it: the same sums as make-hands.mjs)
    const d = b.clone().sub(a), v = new THREE.Vector3(), first = B.names.length;
    if (mine) wind = (i, pos, si, sw) => {
      const x = ELBOW * (1 - v.fromArray(pos, i * 3).sub(a).dot(d) / d.lengthSq()), t = clamp((x + 205) / 165, 0, 1) * 2;
      [clamp(1 - t, 0, 1), 1 - Math.abs(1 - t), clamp(t - 1, 0, 1)].forEach((w, k) => ((si[i * 4 + k] = first + 2 + k), (sw[i * 4 + k] = Math.round(w * 255))));
    };
  } else {
    const n = R('neck_01'), h = R('Head');
    joint = B.J.neck_01;
    geo = wrap(verts, n.clone().lerp(h, 0.05), n.clone().lerp(h, 0.95), new THREE.Vector3(-1, 0, 0.35), 0.85, g[6], n, h);
  }
  // (your own arm's got a colour and a shine of its own: the ink has whatever's right under it. And on the
  // rest of you, from outside, it's lit like the skin round it: ownSkin())
  const tint = bare && mine ? under(geo, mine, rgb(look.skin, 0.8), opts.gloves) : null;
  return { geo, color: rgb(look.skin, 1 / 0.72), tint, finish: [((opts.own && !mine ? SKIN : OWN_SKIN) + 0.5) / 255, 0], joint, wind, top: !bare, decal: [ink * 0.125 + 0.002, 0.002, 0.121, 0.121] };
}
/** What your own arm (the first of the two) looks like under each corner of a patch on it: turns the patch's normals the arm's way, → its colours. */
function under(geo, { n, P, N }, tone, gloves) {
  const at = geo.attributes.position.array, nor = geo.attributes.normal.array, C = LIB.hand.C, tint = new Float32Array(at.length);
  for (let i = 0; i < at.length; i += 3) {
    let sum = 0, x = 0, y = 0, z = 0, r = 0, g = 0, b = 0;
    for (let v = 0; v < (n / 2) * 3; v += 3) {
      const d = (P[v] - at[i]) ** 2 + (P[v + 1] - at[i + 1]) ** 2 + (P[v + 2] - at[i + 2]) ** 2;
      if (d > 0.02) continue;
      const w = 1 / (d * d + 1e-7);
      sum += w;
      x += w * N[v]; y += w * N[v + 1]; z += w * N[v + 2];
      r += w * C[gloves ? v + 1 : v]; g += w * C[v + 1]; b += w * C[gloves ? v + 1 : v + 2];
    }
    const l = Math.hypot(x, y, z);
    if (l) (nor[i] = x / l), (nor[i + 1] = y / l), (nor[i + 2] = z / l);
    [r, g, b].forEach((c, k) => (tint[i + k] = tone[k] * (sum ? (c / sum / 255) * 1.2 : 1)));
  }
  return tint;
}
/** A patch of picture wrapped on a limb, just over the skin. */
function wrap(p, a, b, face, half, grow, j0, j1) {
  const ax = b.clone().sub(a);
  const L = ax.length();
  ax.normalize();
  const f = face.clone().addScaledVector(ax, -face.dot(ax)).normalize();
  const s = new THREE.Vector3().crossVectors(ax, f); // (round to the side)
  const jx = j1.clone().sub(j0).normalize();
  const nu = 8, nv = 6;
  const pos = [], uv = [], ix = [];
  const d = new THREE.Vector3(), c = new THREE.Vector3(), q = new THREE.Vector3(), t = new THREE.Vector3();
  for (let i = 0; i <= nv; i++)
    for (let k = 0; k <= nu; k++) {
      const an = (k / nu - 0.5) * 2 * half;
      d.copy(f).multiplyScalar(Math.cos(an)).addScaledVector(s, Math.sin(an));
      c.copy(a).addScaledVector(ax, (i / nv) * L);
      // how far out the skin is that way: from the points round about
      let sum = 0, ws = 0;
      for (let n = 0; n < p.n; n++) {
        q.fromArray(p.P, n * 3).sub(c);
        const al = q.dot(ax);
        if (Math.abs(al) > 0.14) continue;
        t.copy(q).addScaledVector(ax, -al);
        const r = t.length();
        const cs = t.dot(d) / (r || 1);
        if (cs < 0.6 || r > 0.4) continue;
        const w = Math.exp(-(al * al) / 0.004 - (1 - cs) * 14);
        sum += w * r;
        ws += w;
      }
      const r = ws ? sum / ws : 0.1;
      q.copy(c).addScaledVector(d, r + 0.004);
      // (thinned like the arm is)
      t.copy(q).sub(j0);
      const al = t.dot(jx);
      t.addScaledVector(jx, -al).multiplyScalar(grow + 0.02);
      q.copy(j0).addScaledVector(jx, al).add(t);
      pos.push(q.x, q.y, q.z);
      uv.push(k / nu, 1 - i / nv);
      if (i < nv && k < nu) {
        const o = i * (nu + 1) + k;
        ix.push(o, o + 1, o + nu + 1, o + 1, o + nu + 2, o + nu + 1);
      }
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(ix);
  g.computeVertexNormals();
  // (facing out, whichever arm it's on)
  const n = new THREE.Vector3().fromBufferAttribute(g.attributes.normal, 31);
  if (n.dot(f) < 0) turnRound(g), g.computeVertexNormals();
  return g;
}

/** 😡 Their face goes red (k: how much). */
function blush(a, color, k) {
  const p = a.person;
  if (Math.abs((p.red ?? 0) - k) < 0.02 && p.redTo === color) return;
  p.red = k;
  p.redTo = color;
  const to = rgb(color, 1 / 0.72);
  const at = p.mesh.geometry.attributes.color;
  for (const [from, n, c] of p.flush) for (let i = from; i < from + n; i++) at.setXYZ(i, c[0] + (to[0] - c[0]) * k, c[1] + (to[1] - c[1]) * k, c[2] + (to[2] - c[2]) * k);
  at.needsUpdate = true;
}

/** 👗 The same somebody in a different outfit (b: them, built in it): a wears it from here on. */
export function change(a, b) {
  if (!a.person || a.mesh.geometry === b.mesh.geometry) return;
  a.mesh.geometry = b.mesh.geometry;
  a.person.cuts = b.person.cuts;
  a.person.flush = b.person.flush;
  a.person.inside = b.person.inside;
}

/**
 * 🤲 Your own two arms, as you see them: the same arms, sleeves, skin and ink as (a)'s (you, built with
 * opts.own), but a puppet and a mesh of their own, so your hands can be up in front of your eyes while
 * the rest of you is wherever it is. { root, body, legs, armL (your right!), armR (your left) … , mesh }:
 * pose it like anybody else (arm.at, point, palm, elbow, fingers), then pull(rig, now). One draw.
 * rig.grip[i] / rig.wrist[i] (0: your right hand, 1: your left) are where a thing in that hand goes, and
 * a watch: see there. rig.show(down): are you looking down at yourself? Null for the chunky people.
 */
export function armsOf(a) {
  const p = a.person;
  if (!p || p.cuts.length < 10) return null;
  const B = p.B, yours = ownArms(B);
  const from = p.mesh.geometry;
  const geo = new THREE.BufferGeometry(); // (the very same numbers: nothing's copied, nothing goes up to the GPU twice)
  for (const k in from.attributes) geo.setAttribute(k, from.attributes[k]);
  geo.setIndex(from.index);
  // (looking down at yourself, the top of your sleeves is your shirt's: it knows what's in front of what)
  const show = (down) => geo.setDrawRange(p.cuts[down ? 7 : 6], p.cuts[8] - p.cuts[down ? 7 : 6]);
  show(false);
  geo.boundingSphere = from.boundingSphere;
  geo.boundingBox = from.boundingBox;
  const skel = new Bones(yours.bones);
  const mesh = new THREE.SkinnedMesh(geo, B.near);
  mesh.name = 'arms';
  mesh.bindMode = 'detached';
  mesh.bind(skel, new THREE.Matrix4());
  mesh.boundingSphere = geo.boundingSphere;
  mesh.boundingBox = geo.boundingBox;
  mesh.frustumCulled = false; // (they're always there)
  mesh.raycast = () => {};
  const root = new THREE.Group(), body = new THREE.Group(), head = new THREE.Group();
  head.visible = false;
  root.add(mesh);
  const arm = () => ({ g: new THREE.Group() });
  const person = { B, sex: p.sex, skel, mesh, t: -1, off: p.off, rate: p.rate, amp: 0, s: 0, rising: true, talk: 0, legK: [0, 0], armK: [0, 0], leg: new Float32Array(24), fq: new Float32Array(4), fp: new Float32Array(3), yours, fore: new Float32Array(16) };
  const rig = { root, body, head, show, cuffed: p.cuffed, // (long sleeves: a watch goes over the cuff)
    arms3: [p.cuts[6], p.cuts[8]], // (which of its triangles are your arms, sleeves and all)
    armL: arm(), armR: arm(), legs: [new THREE.Group(), new THREE.Group()], person, mesh };
  handsOf(rig);
  solve(rig, 0);
  person.t = -1;
  return rig;
}
/** Where things go in somebody's hands: a.grip[0] is their right one, [1] their left; a.wrist the same. */
export function handsOf(a) {
  if (a.grip) return a;
  const S = a.person.B.skeleton;
  // where a thing in each hand goes (grip: the middle of the fist; -z the way the fingers point, +y up out
  // of it past the thumb, +x to your right), and a watch (wrist: +y out of the back of it, -z to the hand)
  const hang = () => {
    const g = new THREE.Group();
    g.matrixAutoUpdate = false;
    a.root.add(g);
    return g;
  };
  const grip = [hang(), hang()], wrist = [hang(), hang()];
  const fore = a.person.fore && (a.fore = [hang(), hang()]); // (your own: the same as wrist, only on the forearm, whichever way the hand on it is bent)
  const axes = (fore ? a.person.yours : S).arms.map((A) => {
    const h = new THREE.Vector3(...A.h), m = new THREE.Vector3(...A.palm);
    m.addScaledVector(h, -m.dot(h)).normalize();
    const back = new THREE.Vector3().copy(m).negate();
    const z = new THREE.Vector3().copy(h).negate();
    const x = new THREE.Vector3().copy(m).multiplyScalar(A.side < 0 ? -1 : 1);
    const turn = (x, y, z) => new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
    const down = A.f && new THREE.Vector3(...A.f), out = down && back.clone().addScaledVector(down, -back.dot(down)).normalize();
    return {
      grip: turn(x, new THREE.Vector3().crossVectors(z, x), z),
      wrist: turn(new THREE.Vector3().crossVectors(back, z), back, z),
      fore: down && turn(new THREE.Vector3().crossVectors(down, out), out, down.clone().negate()),
    };
  });
  const one = new THREE.Vector3(1, 1, 1);
  a.grip = grip;
  a.wrist = wrist;
  a.person.hands = [0, 1].map((i) => (Wq, Wp, A) => {
    const o = A.hand * 4, w = A.hand * 3;
    _q.set(Wq[o], Wq[o + 1], Wq[o + 2], Wq[o + 3]);
    _v.set(A.grip[0] - A.wr[0], A.grip[1] - A.wr[1], A.grip[2] - A.wr[2]).applyQuaternion(_q);
    _v.x += Wp[w]; _v.y += Wp[w + 1]; _v.z += Wp[w + 2];
    grip[i].matrix.compose(_v, _e.copy(_q).multiply(axes[i].grip), one);
    // (a strap sits a finger up the arm from the joint, and turns with the hand)
    _v.set(Wp[w], Wp[w + 1], Wp[w + 2]);
    _s.set(-A.h[0] * 0.07, -A.h[1] * 0.07, -A.h[2] * 0.07).applyQuaternion(_q);
    wrist[i].matrix.compose(_v.add(_s), _e.copy(_q).multiply(axes[i].wrist), one);
    grip[i].matrixWorldNeedsUpdate = wrist[i].matrixWorldNeedsUpdate = true;
    if (!fore || !axes[i].fore) return;
    _q.fromArray(a.person.fore, i * 8 + 4);
    _s.set(A.f[0] * -0.07, A.f[1] * -0.07, A.f[2] * -0.07).applyQuaternion(_q);
    fore[i].matrix.compose(_v.set(Wp[w], Wp[w + 1], Wp[w + 2]).add(_s), _q.multiply(axes[i].fore), one);
    fore[i].matrixWorldNeedsUpdate = true;
  });
  return a;
}
/**
 * A strap round one of your own wrists (rig: armsOf(); i: 0 the right one, 1 the left), cut to fit: it's
 * measured on whatever's there, skin or a cuff, and sewn to the same bones just as that is. So it's on it
 * all the way round, however the wrist's bent. In the arms' own material (one draw, no new shader).
 * at: how far down the arm from the wrist, half: half as wide, thick, in avatar units; color, rough.
 * → { mesh (in rig.root already, gone with the arms), rise, tilt }: how far out of the middle of the arm,
 * and how much it leans, something `long` that lies on top of it. Over a cuff it's a flat band, inside
 * and all, that never touches what's in the sleeve, and there's root(e, w, to, lift) too: a spot in
 * the leather itself (or lift out from it), e along the arm and w to the side of the middle of its top,
 * as it is now (in rig.root).
 */
export function strapOn(rig, i, { at = -0.076, half = 0.033, thick = 0.013, long = 0.15, color = '#2a1510', rough = 0.62 } = {}) {
  const { person: p, mesh: { geometry: { attributes: G, index } } } = rig, A = p.yours.arms[i];
  const P = G.position.array, I = index.array, J = G.skinIndex.array, W = G.skinWeight.array;
  const f = A.f, k = A.palm.reduce((s, v, c) => s + v * f[c], 0), back = A.palm.map((v, c) => f[c] * k - v), up = back.map((v) => v / Math.hypot(...back));
  const side = [f[1] * up[2] - f[2] * up[1], f[2] * up[0] - f[0] * up[2], f[0] * up[1] - f[1] * up[0]];
  // everything that's round there: each triangle's corners, along the arm, to the side and out of the back
  const cloth = rig.cuffed, T = [], cut = new Map(); // (and which of them there are at x)
  for (let t = rig.arms3[0]; t < rig.arms3[1]; t += 3) {
    const o = I[t] * 3;
    if (Math.abs(P[o] - A.wr[0]) + Math.abs(P[o + 1] - A.wr[1]) + Math.abs(P[o + 2] - A.wr[2]) > 0.7) continue; // (nowhere near)
    const q = [t];
    for (let c = 0; c < 3; c++) {
      const v = I[t + c] * 3, x = P[v] - A.wr[0], y = P[v + 1] - A.wr[1], z = P[v + 2] - A.wr[2];
      const e = f[0] * x + f[1] * y + f[2] * z;
      if (e > 0.12 || e < at - long - 0.12) break;
      q.push(e, side[0] * x + side[1] * y + side[2] * z, up[0] * x + up[1] * y + up[2] * z);
      if (Math.hypot(q[c * 3 + 2], q[c * 3 + 3]) > 0.25) break;
    }
    if (q.length < 10 || Math.hypot(q[8], q[9]) > 0.25) continue;
    if (cloth && Math.max(Math.hypot(q[2], q[3]), Math.hypot(q[5], q[6]), Math.hypot(q[8], q[9])) < 0.06) continue; // (your arm, up the sleeve)
    T.push(q);
  }
  /** The outside of it, x along the arm and w to the side, going (c, s) out from there: how far, and which triangle, where. */
  const reach = (x, w, c, s) => {
    let far = 0, hit = null;
    if (!cut.has(x)) cut.set(x, T.filter((q) => Math.min(q[1], q[4], q[7]) <= x && Math.max(q[1], q[4], q[7]) >= x));
    for (const q of cut.get(x)) {
      const ax = q[1] - x, bx = q[4] - x, dx = q[7] - x;
      // (looking along it, every triangle's flat: is that spot in it?)
      const ay = (q[2] - w) * c - q[3] * s, by = (q[5] - w) * c - q[6] * s, dy = (q[8] - w) * c - q[9] * s;
      const u = bx * dy - by * dx, v = dx * ay - dy * ax, z = ax * by - ay * bx, all = u + v + z;
      if (!all || u / all < -1e-6 || v / all < -1e-6 || z / all < -1e-6) continue;
      const r = (u * ((q[2] - w) * s + q[3] * c) + v * ((q[5] - w) * s + q[6] * c) + z * ((q[8] - w) * s + q[9] * c)) / all;
      if (r > far) (far = r), (hit = [q[0], u / all, v / all, z / all]);
    }
    return [far, hit];
  };
  const band = cloth && over();
  const N = band ? band.N : 36, R = band ? BAND.length : 9, n = (N + 1) * R;
  const pos = new Float32Array(n * 3), si = new Uint8Array(n * 4), sw = new Uint8Array(n * 4), ix = [];
  const rows = Array.from({ length: R }, (_, r) => (r / (R - 1)) * 2 - 1);
  const got = !band && Array.from({ length: N }, (_, a) => rows.map((r) => reach(at + r * half, 0, Math.cos((a / N) * Math.PI * 2), Math.sin((a / N) * Math.PI * 2))));
  const sewn = (hits) => {
    const w = new Map();
    for (const h of hits) if (h) for (let j = 0; j < 3; j++) for (let v = I[h[0] + j] * 4, e = v + 4; v < e; v++) if (W[v]) w.set(J[v], (w.get(J[v]) || 0) + W[v] * h[1 + j]);
    const top = [...w].sort((a, b) => b[1] - a[1]).slice(0, 4), all = top.reduce((s, [, v]) => s + v, 0) || 1;
    let left = 255;
    return top.map(([j, v], q) => [j, q === top.length - 1 ? left : ((v = Math.floor((v / all) * 255)), (left -= v), v)]);
  };
  const same = band && [[sewn(band.hits)[0][0], 255]]; // (a cuff's all on the one bone, and so is this: it fits however you stand)
  for (let a = 0; a <= N; a++)
    for (let r = 0; r < R; r++) {
      const v = a * R + r, c = Math.cos((a / N) * Math.PI * 2), s = Math.sin((a / N) * Math.PI * 2);
      const e = band ? BAND[r][0] : rows[r];
      const out = band ? (BAND[r][1] < 0 ? band.fold[a % N] : band.off(a % N, e) + thick * BAND[r][1]) : got[a % N][r][0] + thick * (1.3 * Math.sqrt(1 - e ** 4) - 0.3); // (on skin, its edges go in under it)
      for (let j = 0; j < 3; j++) pos[v * 3 + j] = A.wr[j] + f[j] * (at + e * half) + (up[j] * c + side[j] * s) * out;
      (same || sewn([got[a % N][r][1]])).forEach(([j, w], q) => ((si[v * 4 + q] = j), (sw[v * 4 + q] = w)));
      const next = r < R - 1 ? v + 1 : band ? v + 1 - R : 0; // (a band goes back up its own inside)
      if (a < N && next) ix.push(v, v + R, next, next, v + R, next + R);
    }
  const geo = new THREE.BufferGeometry();
  const all = (k, of) => Float32Array.from({ length: n * k }, (_, j) => of[j % k]);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setIndex(ix);
  geo.computeVertexNormals();
  const nor = geo.attributes.normal.array;
  for (let r = 0; r < R; r++) for (let j = 0; j < 3; j++) nor[r * 3 + j] = nor[(N * R + r) * 3 + j] = nor[r * 3 + j] + nor[(N * R + r) * 3 + j]; // (where its ends meet)
  geo.setAttribute('uv', new THREE.BufferAttribute(all(2, [0.984, 0.06]), 2));
  geo.setAttribute('color', new THREE.BufferAttribute(all(3, rgb(color, 1)), 3));
  geo.setAttribute('finish', new THREE.BufferAttribute(Uint8Array.from(all(2, [rough * 255, 0])), 2, true));
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
  geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4, true));
  geo.boundingSphere = rig.mesh.geometry.boundingSphere;
  geo.boundingBox = rig.mesh.geometry.boundingBox;
  const mesh = new THREE.SkinnedMesh(geo, rig.mesh.material);
  mesh.name = 'strap';
  mesh.bindMode = 'detached';
  mesh.bind(p.skel, new THREE.Matrix4());
  mesh.boundingSphere = geo.boundingSphere;
  mesh.boundingBox = geo.boundingBox;
  mesh.frustumCulled = false;
  mesh.raycast = () => {};
  rig.root.add(mesh);
  (rig.extras ??= []).push(mesh);
  // what lies on top of it: from just short of the hand to as far up the arm as it's long
  const high = [0, 1, 2, 3, 4].map((q) => at + long * 0.35 - (long * q) / 4).map((x) => [x, Math.max(...[-0.03, 0, 0.03].map((w) => reach(x, w, 1, 0)[0]))]);
  const tilt = (high[4][1] - high[0][1]) / long;
  const root = band && ((e, w, to, lift = 0) => {
    const t = (Math.atan2(w, band.off(0, 0)) / (Math.PI * 2)) * N, a = Math.floor(t), k = t - a, x = e / half;
    const out = band.off((a + N) % N, x) * (1 - k) + band.off((a + 1 + N) % N, x) * k + thick * 0.5 + lift;
    const c = Math.cos((t / N) * Math.PI * 2) * out, s = Math.sin((t / N) * Math.PI * 2) * out, M = p.skel.boneMatrices, b = same[0][0] * 16;
    const [px, py, pz] = [0, 1, 2].map((j) => A.wr[j] + f[j] * (at + e) + up[j] * c + side[j] * s);
    return to.set(M[b] * px + M[b + 4] * py + M[b + 8] * pz + M[b + 12], M[b + 1] * px + M[b + 5] * py + M[b + 9] * pz + M[b + 13], M[b + 2] * px + M[b + 6] * py + M[b + 10] * pz + M[b + 14]);
  });
  return { mesh, tilt, rise: Math.max(...high.map(([x, d]) => d + (x + 0.07) * tilt)), root };
  /**
   * Pulled tight round a cuff: straight over its folds, never down into them, and flat from one edge to
   * the other. → { N, hits (which bits of the cuff), off(a, e): how far out the inside of it is, a round, e -1 … 1 across,
   * fold: …and the cloth under the middle of it }
   */
  function over() {
    const N = 72, X = 13, turn = (a) => (a / N) * Math.PI * 2, hits = [];
    // how far out it's got to be: a string round everything that's there, here and there across the strap…
    const tight = Array.from({ length: X }, (_, i) => {
      const x = at + ((i / (X - 1)) * 2 - 1) * half * 1.05, pts = [];
      for (const q of T)
        for (let c = 1; c < 10; c += 3) {
          const d = (c + 2) % 9 + 1, m = q[c] - x, n = q[d] - x; // (one corner, and the next one round)
          if (m > 0 === n > 0) continue;
          const k = m / (m - n);
          pts.push([q[c + 2] + (q[d + 2] - q[c + 2]) * k, q[c + 1] + (q[d + 1] - q[c + 1]) * k, q[0]]); // (out of the back, to the side)
        }
      pts.sort((m, n) => m[0] - n[0] || m[1] - n[1]);
      const string = (l) => {
        const h = [];
        for (const o of l) {
          while (h.length > 1 && (h.at(-1)[0] - h.at(-2)[0]) * (o[1] - h.at(-2)[1]) - (h.at(-1)[1] - h.at(-2)[1]) * (o[0] - h.at(-2)[0]) <= 0) h.pop();
          h.push(o);
        }
        return h.slice(0, -1);
      };
      const hull = [...string(pts), ...string(pts.reverse())];
      for (const [, , t] of hull) hits.push([t, 1 / 3, 1 / 3, 1 / 3]);
      return Array.from({ length: N * 4 }, (_, a) => {
        const c = Math.cos(turn(a / 4)), s = Math.sin(turn(a / 4));
        let far = 0;
        hull.forEach(([ax, ay], j) => {
          const [bx, by] = hull[(j + 1) % hull.length], m = c * ay - s * ax, n = c * by - s * bx;
          if (m > 0 === n > 0) return;
          const k = m / (m - n);
          far = Math.max(far, c * (ax + (bx - ax) * k) + s * (ay + (by - ay) * k));
        });
        return far;
      });
    });
    // …then straight across, over all of those, and no corners on the way round
    const mid = [], lean = [];
    const soft = (v, m) => v.map((_, a) => { let s = 0; for (let d = -m; d <= m; d++) s += v[(a + d + v.length) % v.length] * (m + 1 - Math.abs(d)); return s / (m + 1) ** 2; });
    const slope = soft(tight[0].map((d, a) => (tight[X - 1][a] - d) / 2), 12);
    const need = slope.map((k, a) => Math.max(...tight.map((t, q) => t[a] - k * ((q / (X - 1)) * 2 - 1))));
    for (let a = 0; a < N; a++) {
      let d = 0; // (the furthest it's got to be, from halfway to the last spot to halfway to the next)
      for (let j = -4; j <= 4; j++) d = Math.max(d, need[(a * 4 + j + N * 4) % (N * 4)]);
      mid.push(d);
      lean.push(slope[a * 4]);
    }
    const off = (a, e) => mid[a] + lean[a] * e + 0.0034;
    const under = Array.from({ length: N * 2 }, (_, a) => Math.max(...[-0.5, -0.25, 0, 0.25, 0.5].map((e) => reach(at + e * half, 0, Math.cos(turn(a / 2)), Math.sin(turn(a / 2)))[0])));
    const fold = mid.map((_, a) => {
      const d = Math.max(...[-2, -1, 0, 1, 2].map((j) => under[(a * 2 + j + N * 2) % (N * 2)])) + 0.0034;
      return Math.min(off(a, 0), d + (off(a, 0) - d) * 0.3); // (never all the way: it's not to come out up your sleeve)
    });
    return { N, hits, off, fold };
  }
}
/** A strap over a cuff, from one edge to the other and back along the inside: [how far across, how thick]. (-1: down in the folds, so you can't see through under it.) */
const BAND = [[-1, 0.4], [-0.95, 0.85], [-0.84, 1], [-0.3, 1], [0.3, 1], [0.84, 1], [0.95, 0.85], [1, 0.4], [0.97, 0], [0, -1], [-0.97, 0]];
/** Pull a rig's strings, now. */
export const pull = (rig, now) => solve(rig, now);
/** Done with them (you've changed): gone, along with whoever they were cut from. */
export function forgetArms(rig) {
  rig.person.skel.dispose();
  rig.mesh.geometry.dispose();
  for (const m of rig.extras ?? []) m.geometry.dispose();
}

/** Posed them just now, and want to know where their hand's got to? This, first. */
export function settle(a) {
  if (a.person) a.person.next = 0;
  a.root.updateMatrixWorld(true);
}

/**
 * Somebody who never moves (the staff out in the hall), as they stand: one still geometry in the
 * hall's own units, to be merged with everybody else's. Which body: a.person.sex (stillMaterial()).
 * near: the detailed one. bone(name) → a number: what each vertex belongs to, for the one part of
 * them that does move (the punters' playing arms).
 */
export function freeze(a, { near = false, arm = null } = {}) {
  settle(a);
  const p = a.person, g = p.mesh.geometry, G = g.attributes;
  const ix = g.index.array.subarray(...drawn(p.cuts, near ? 0 : 1, true, a.head.visible));
  const map = new Map();
  const idx = new Uint32Array(ix.length);
  for (let i = 0; i < ix.length; i++) {
    let v = map.get(ix[i]);
    if (v === undefined) map.set(ix[i], (v = map.size));
    idx[i] = v;
  }
  const n = map.size;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), col = new Float32Array(n * 3), fin = new Uint8Array(n * 2);
  const armW = arm ? new Float32Array(n) : null;
  const M = p.skel.boneMatrices, mw = p.mesh.matrixWorld;
  const nm = new THREE.Matrix3().getNormalMatrix(mw);
  const v = new THREE.Vector3(), q = new THREE.Vector3();
  const armJ = new Set(arm ? p.B.names.map((x, i) => (/^(upperarm|lowerarm|hand|index|middle|ring|pinky|thumb)/.test(x) && x.endsWith(arm) ? i : -1)) : []);
  for (const [i, o] of map) {
    let x = 0, y = 0, z = 0, nx = 0, ny = 0, nz = 0;
    v.fromBufferAttribute(G.position, i);
    q.fromBufferAttribute(G.normal, i);
    for (let k = 0; k < 4; k++) {
      const w = G.skinWeight.array[i * 4 + k] / 255, j = G.skinIndex.array[i * 4 + k], b = j * 16;
      if (!w) continue;
      if (armW && armJ.has(j)) armW[o] += w;
      x += w * (M[b] * v.x + M[b + 4] * v.y + M[b + 8] * v.z + M[b + 12]);
      y += w * (M[b + 1] * v.x + M[b + 5] * v.y + M[b + 9] * v.z + M[b + 13]);
      z += w * (M[b + 2] * v.x + M[b + 6] * v.y + M[b + 10] * v.z + M[b + 14]);
      nx += w * (M[b] * q.x + M[b + 4] * q.y + M[b + 8] * q.z);
      ny += w * (M[b + 1] * q.x + M[b + 5] * q.y + M[b + 9] * q.z);
      nz += w * (M[b + 2] * q.x + M[b + 6] * q.y + M[b + 10] * q.z);
    }
    v.set(x, y, z).applyMatrix4(mw).toArray(pos, o * 3);
    q.set(nx, ny, nz).applyMatrix3(nm).normalize().toArray(nor, o * 3);
    uv[o * 2] = G.uv.array[i * 2];
    uv[o * 2 + 1] = G.uv.array[i * 2 + 1];
    for (let k = 0; k < 3; k++) col[o * 3 + k] = G.color.array[i * 3 + k];
    fin[o * 2] = G.finish.array[i * 2];
    fin[o * 2 + 1] = G.finish.array[i * 2 + 1];
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  out.setAttribute('finish', new THREE.BufferAttribute(fin, 2, true));
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  if (armW) out.userData.arm = armW;
  // where that arm's shoulder is, for whoever moves it
  if (arm) {
    const j = p.B.J[`upperarm_${arm}`], r = p.B.rest, b = j * 16;
    out.userData.shoulder = new THREE.Vector3(M[b] * r[j * 3] + M[b + 4] * r[j * 3 + 1] + M[b + 8] * r[j * 3 + 2] + M[b + 12], M[b + 1] * r[j * 3] + M[b + 5] * r[j * 3 + 1] + M[b + 9] * r[j * 3 + 2] + M[b + 13], M[b + 2] * r[j * 3] + M[b + 6] * r[j * 3 + 1] + M[b + 10] * r[j * 3 + 2] + M[b + 14]).applyMatrix4(mw);
  }
  return out;
}
/** What a frozen person (or a held thing) is drawn in. moving: the skinned one. */
export const stillMaterial = (sex, moving = false) => (moving ? LIB[sex].mat : LIB[sex].still);

export { part, scissors, cutout, iron, mix, smooth }; // (the tailor's: scripts/cut-tank.mjs)

// ---------- 🚕 here they come ----------
// Everything that builds a person waits here, behind the loading curtain. Never for long, though: past
// that it's the chunky ones for this visit, and that's final (real ones turning up halfway through a
// night, next to chunky ones, would be worse). Last thing in the file: it needs all of the above.
if (typeof window !== 'undefined' && typeof Image !== 'undefined') {
  try {
    open(...(await Promise.race([fetchPeople(), new Promise((_, no) => setTimeout(() => no(new Error('too slow')), 20000))])));
  } catch (e) {
    LIB = null;
    console.warn('The real people are stuck in traffic, sending the chunky ones:', e?.message || e);
  }
}
