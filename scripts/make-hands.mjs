// 🤲 Sculpt your hands: node scripts/make-hands.mjs
// The people's own hands are fine from across the table, but yours are under your nose all night. So
// there's a right hand here (and an arm up past the elbow) made of soft lumps: a bone's a round cone,
// a knuckle's a ball, a muscle's an egg, all melted together. A net's thrown over it, pulled tight, and
// every knot's told which way is out, how much light gets in there when the hand's shut, and which bones
// it goes with. That's assets/people/hands.bin: do it again whenever something here, or js/hand-rig.js, changes.
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { BONES, ELBOW, FINGERS, JOINTS, NAIL, ALONG, HINGE, THUMB, half, laid, turn, whole } from '../js/hand-rig.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const ease = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const bump = (v, w) => Math.exp(-(v * v) / (w * w));
const melt = (a, b, k) => { const h = Math.max(0, k - Math.abs(a - b)) / k; return Math.min(a, b) - h * h * k * 0.25; };
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const ball = (p, [x, y, z], r) => Math.hypot(p[0] - x, p[1] - y, p[2] - z) - r;
/** A round cone: r1 thick at a, r2 at b. */
function cone(p, a, b, r1, r2) {
  const ba = sub(b, a), pa = sub(p, a), l2 = dot(ba, ba), rr = r1 - r2, a2 = l2 - rr * rr, il2 = 1 / l2;
  const y = dot(pa, ba), z = y - l2, q = [0, 1, 2].map((k) => pa[k] * l2 - ba[k] * y), x2 = dot(q, q), y2 = y * y * l2, z2 = z * z * l2;
  const k = Math.sign(rr) * rr * rr * x2;
  if (Math.sign(z) * a2 * z2 > k) return Math.sqrt(x2 + z2) * il2 - r2;
  if (Math.sign(y) * a2 * y2 < k) return Math.sqrt(x2 + y2) * il2 - r1;
  return (Math.sqrt(x2 * a2 * il2) + y * rr) * il2 - r1;
}
/** An egg (near enough), its own axes [x, y, z] turned `way` round the z one. */
function egg(p, at, [a, b, c], way = 0) {
  const d = sub(p, at), cs = Math.cos(way), sn = Math.sin(way), x = d[0] * cs + d[1] * sn, y = d[1] * cs - d[0] * sn, z = d[2];
  const k0 = Math.hypot(x / a, y / b, z / c), k1 = Math.hypot(x / (a * a), y / (b * b), z / (c * c));
  return k1 < 1e-9 ? -Math.min(a, b, c) : (k0 * (k0 - 1)) / k1;
}

// ---------- 💪 the arm: how wide and how deep, all the way up ----------
const ARM = [ // [x, wide, deep, which way its middle's off]
  [46, 12, 3, 0, 0], [28, 22, 11, 0, 0], [8, 27, 17.5, 0, 0], [-12, 28, 20, 0, 0], [-40, 29.5, 22.5, 0, 0], [-80, 34, 28, 0.5, -1], [-125, 40, 34, 1.5, -2], [-165, 43.5, 38, 2, -1.5], [-205, 43.5, 40, 1, 0], [ELBOW, 41, 40, 0, 0], [-285, 42.5, 43, 0, 0], [-340, 46, 47, 0, 0], [-400, 48, 49, 0, 0], [-500, 48, 49, 0, 0],
];
function girth(x) {
  let i = 1;
  while (i < ARM.length - 1 && x < ARM[i][0]) i++;
  const a = ARM[i - 1], b = ARM[i], c = ARM[Math.max(0, i - 2)], d = ARM[Math.min(ARM.length - 1, i + 1)], t = clamp((a[0] - x) / (a[0] - b[0]), 0, 1);
  // (a smooth line through all of them)
  return [1, 2, 3, 4].map((k) => {
    const ma = (b[k] - c[k]) / (c[0] - b[0] || 1e9) * (a[0] - b[0]), mb = (d[k] - a[k]) / (a[0] - d[0] || 1e9) * (a[0] - b[0]);
    const t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * a[k] + (t3 - 2 * t2 + t) * (c === a ? 0 : ma) + (-2 * t3 + 3 * t2) * b[k] + (t3 - t2) * (d === b ? 0 : mb);
  });
}
function arm(p) {
  const [a, b, oy, oz] = girth(p[0]), y = p[1] - oy, z = p[2] - oz;
  const k0 = Math.hypot(y / a, z / b), k1 = Math.hypot(y / (a * a), z / (b * b));
  let d = k1 < 1e-9 ? -Math.min(a, b) : (k0 * (k0 - 1)) / k1;
  d = Math.max(d, p[0] - 40) + 24 * ease(6, 40, p[0]); // (it peters out inside the palm)
  if (p[0] > -45) d = melt(d, ball(p, [-8, -20, 9.5], 9.5), 16); // (that knob on the outside of your wrist)
  // two cords on the inside of the wrist
  if (p[2] < 0 && p[0] < 20) for (const y0 of [2.5, -5]) d -= 0.6 * bump(p[1] - y0 + (p[0] + 40) * 0.02, 2.4) * ease(-110, -45, p[0]) * ease(18, -2, p[0]);
  // the elbow's point
  return melt(d, ball(p, [ELBOW + 4, -14, 26], 19), 18);
}

// ---------- ✋ the hand ----------
const E = FINGERS.map(({ way }) => ({ d: [Math.cos(way), Math.sin(way)] }));
/** Where p is along a finger: [how far from its big knuckle, how far to the thumb's side of it, how high]. */
const on = (f, p) => {
  const [x, y, z] = FINGERS[f].at, dx = p[0] - x, dy = p[1] - y, { d } = E[f];
  return [dx * d[0] + dy * d[1], dy * d[0] - dx * d[1], p[2] - z];
};
function finger(f, p) {
  const { long: [a, b, c], r } = FINGERS[f], [l, s, h] = on(f, p);
  if (l < -30 || Math.abs(s) > 40 || Math.abs(h) > 40) return 30;
  const q = [l, s * 0.97, h * 1.04], tip = a + b + c - r[3];
  let d = cone(q, [0, 0, -0.5], [a, 0, 0], r[0], r[1] * 0.97);
  d = melt(d, cone(q, [a, 0, 0], [a + b, 0, -0.4], r[1] * 0.95, r[2] * 0.95), 3);
  d = melt(d, cone(q, [a + b, 0, -0.4], [tip, 0, -1.2], r[2] * 0.95, r[3]), 3);
  // the joints are a bit wider than what's between them, and there's a soft pad under every bone
  d = melt(d, egg(q, [a, 0, 0.6], [r[1] * 1.3, r[1] * 1.02, r[1] * 1.0]), 6);
  d = melt(d, egg(q, [a + b, 0, 0], [r[2] * 1.2, r[2] * 1.02, r[2] * 0.99]), 5);
  d = melt(d, egg(q, [a * 0.62, 0, -3.4], [a * 0.3, r[0] * 0.8, r[0] * 0.8]), 5);
  d = melt(d, egg(q, [a + b * 0.5, 0, -2.6], [b * 0.36, r[1] * 0.82, r[1] * 0.82]), 4);
  d = melt(d, egg(q, [tip - 3.5, 0, -2.4], [9.5, r[3] * 0.98, r[3] * 0.9]), 4);
  // creases: under the joints, and wrinkles over them
  const under = ease(1, -4, h), over = ease(2, 6, h);
  d += under * (0.8 * bump(l - a, 2) + 0.6 * bump(l - a - b, 1.9) + 0.5 * bump(l - a * 0.5, 2));
  d += over * (0.34 * (bump(l - a + 2.6, 1.5) + bump(l - a - 2.8, 1.5)) + 0.3 * bump(l - a - b + 0.6, 1.6));
  // the bed the nail lies in: a dip all the way round it
  const n = nail(f, p);
  if (h > 0) d += 0.45 * bump(Math.hypot(n[0], n[1]) - 1.05, 0.13) * ease(1, 4, h) - 0.25 * ease(1, 0.7, Math.hypot(n[0], n[1]));
  return d;
}
const root = JOINTS[4];
/** The same along the thumb, from its knuckle: [along, across, out of the nail]. */
const onThumb = (p) => { const d = sub(p, root[1]); return [dot(d, ALONG), dot(d, HINGE), dot(d, NAIL)]; };
function thumb(p) {
  const r = THUMB.r;
  let d = cone(p, root[0], root[1], r[0], r[1]);
  d = melt(d, cone(p, root[1], root[2], r[1] * 0.98, r[2] * 0.95), 9);
  const [l, s, h] = onThumb(p), a = onThumb(root[2])[0], end = onThumb(root[3])[0], tip = end - r[3];
  const q = [l, s, h * 1.1];
  const [, s2, h2] = onThumb(root[2]);
  d = melt(d, cone(q, [a, s2, h2], [tip, 0, -1], r[2] * 0.95, r[3]), 3);
  d = melt(d, egg(q, [a + 0.5, s2, h2 + 0.5], [9, r[2] * 1.03, r[2] * 1.02]), 5);
  d = melt(d, egg(q, [tip - 6, 0, -2.6], [13, r[3] * 1.12, r[3] * 0.92]), 5);
  d = melt(d, ball(p, [root[1][0], root[1][1] + 0.6, root[1][2] + 0.8], r[1] * 0.98), 9);
  d += ease(1, -4, h) * 0.6 * bump(l - a, 2) + ease(2, 6, h) * 0.34 * (bump(l - a + 2.6, 1.5) + bump(l - a - 2.8, 1.5));
  const n = nail(4, p);
  if (h > 0) d += 0.5 * bump(Math.hypot(n[0], n[1]) - 1.05, 0.12) * ease(1, 4, h) - 0.25 * ease(1, 0.7, Math.hypot(n[0], n[1]));
  return d;
}
/** Where p is on that finger's nail: [across, along], its edge 1 from the middle. (body3d.js paints it by these.) */
function nail(f, p) {
  if (f === 4) { const [l, s] = onThumb(p), end = onThumb(root[3])[0]; return [s / 7.6, (l - (end - 8.6)) / 8.4]; }
  const { long: [a, b, c], r } = FINGERS[f], [l, s] = on(f, p);
  return [s / (r[3] * 0.83), (l - (a + b + c - 7.2)) / 6.9];
}
const BASE = [[13, 12, 0], [14, 3, 2.5], [13, -7, 1.5], [12, -16, -2]];
function palm(p) {
  let d = 1e9;
  for (let f = 0; f < 4; f++) {
    const at = FINGERS[f].at;
    d = melt(d, cone(p, BASE[f], [at[0] - 4, at[1], at[2] - 2.5], 13.5, [12.6, 12.8, 12.2, 11.2][f]), 12);
  }
  // the flesh at the root of the thumb, the edge of the hand, the pads under the fingers
  d = melt(d, egg(p, [47, 23, -13], [31, 17, 15.5], 0.5), 14);
  d = melt(d, egg(p, [47, -25, -10], [37, 13.5, 14.5], -0.2), 12);
  for (let f = 0; f < 4; f++) d = melt(d, egg(p, [FINGERS[f].at[0] - 5, FINGERS[f].at[1], FINGERS[f].at[2] - 11], [12, 10.5, 7.5]), 8);
  // …and what's between finger and finger, and finger and thumb
  for (let f = 0; f < 3; f++) {
    const a = FINGERS[f].at, b = FINGERS[f + 1].at;
    d = melt(d, cone(p, [a[0] + 12, a[1] - 5, a[2] - 4], [b[0] + 12, b[1] + 5, b[2] - 4], 7.6, 7.6), 9);
  }
  d = melt(d, cone(p, [46, 33, -10], [80, 26, -6], 9, 8), 18);
  // the cup of it, and its lines
  const under = ease(-4, -12, p[2]);
  d += under * 3.2 * bump(Math.hypot((p[0] - 62) / 26, (p[1] + 1) / 15), 1);
  const heart = p[0] - (86 + 3 * Math.sin((p[1] + 10) / 14)), life = Math.hypot(p[0] - 34, p[1] - 34) - 40, head = p[0] - (70 - (p[1] - 10) * -0.35);
  d += under * 0.6 * (bump(heart, 2.1) * ease(24, 14, p[1]) + bump(life, 2.1) * ease(20, 30, p[0]) * ease(28, 22, p[1]) + bump(head, 2) * ease(-28, -16, p[1]) * ease(28, 20, p[1]));
  // the back of it: the big knuckles, the dips between them, the cords running to them
  for (let f = 0; f < 4; f++) {
    const [x, y, z] = FINGERS[f].at;
    d = melt(d, egg(p, [x - 2, y, z + [1.6, 1.8, 1.4, 0.8][f]], [15, 10.6, [11, 11.4, 10.6, 9.2][f]]), 9);
    if (p[2] > 0) {
      const t = clamp((p[0] - 15) / (x - 15), 0, 1);
      d -= 0.75 * bump(p[1] - (BASE[f][1] * 0.8 * (1 - t) + y * t), 2.6) * ease(16, 45, p[0]) * ease(x + 2, x - 14, p[0]) * ease(2, 9, p[2]);
      if (f < 3) { const b = FINGERS[f + 1].at; d += 1.1 * bump(p[1] - (y + b[1]) / 2, 5) * bump(p[0] - (x + b[0]) / 2 + 1, 9) * ease(2, 9, p[2]); }
    }
  }
  return d;
}
export function hand(p) {
  let d = arm(p);
  if (p[0] < -40) return d;
  d = melt(d, palm(p), 20);
  d = melt(d, thumb(p), 9);
  let fingers = 1e9;
  for (let f = 0; f < 4; f++) fingers = Math.min(fingers, finger(f, p));
  return melt(d, fingers, 5);
}

// ---------- 🕸️ the net ----------
const FINE = 2.8; // (mm between one knot and the next)
function net() {
  const X = [], Y = [], Z = [];
  for (let x = -482; x < 214; x += x < -60 ? 10 : x < -24 ? 5 : FINE) X.push(x);
  for (let y = -84; y < 92; y += FINE) Y.push(y);
  for (let z = -56; z < 54; z += FINE) Z.push(z);
  const nx = X.length, ny = Y.length, nz = Z.length, D = new Float32Array(nx * ny * nz), id = (i, j, k) => (i * ny + j) * nz + k;
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) for (let k = 0; k < nz; k++) D[id(i, j, k)] = hand([X[i], Y[j], Z[k]]);
  const at = new Int32Array(nx * ny * nz).fill(-1), P = [], I = [];
  const out = (p, e = 0.35) => {
    const n = [0, 1, 2].map((k) => { const a = [...p], b = [...p]; a[k] += e; b[k] -= e; return hand(a) - hand(b); }), l = Math.hypot(...n) || 1;
    return n.map((v) => v / l);
  };
  for (let i = 0; i + 1 < nx; i++) for (let j = 0; j + 1 < ny; j++) for (let k = 0; k + 1 < nz; k++) {
    let sx = 0, sy = 0, sz = 0, n = 0;
    const c = (a, b, e) => D[id(i + a, j + b, k + e)];
    const edge = (a, b, e, ax) => {
      const q = [a, b, e], r = [a, b, e];
      r[ax] = 1;
      const u = c(...q), v = c(...r);
      if (u < 0 === v < 0) return;
      const t = u / (u - v), w = q.map((s, m) => s + (r[m] - s) * t);
      sx += w[0]; sy += w[1]; sz += w[2]; n++;
    };
    for (const [a, b] of [[0, 0], [0, 1], [1, 0], [1, 1]]) edge(0, a, b, 0), edge(a, 0, b, 1), edge(a, b, 0, 2);
    if (!n) continue;
    let p = [X[i] + (sx / n) * (X[i + 1] - X[i]), Y[j] + (sy / n) * (Y[j + 1] - Y[j]), Z[k] + (sz / n) * (Z[k + 1] - Z[k])];
    // (pulled tight onto it)
    for (let s = 0; s < 4; s++) { const d = hand(p), v = out(p); p = p.map((q, m) => q - v[m] * clamp(d, -1, 1) * 0.8); }
    at[id(i, j, k)] = P.length;
    P.push(p);
  }
  const quad = (a, b, c, d, flip) => {
    if ([a, b, c, d].some((v) => v < 0)) return; // (the far end of the arm: it's up a sleeve)
    if (flip) [b, d] = [d, b];
    // (across the shorter way)
    const l = (u, v) => Math.hypot(...sub(P[u], P[v]));
    if (l(a, c) < l(b, d)) I.push(a, b, c, a, c, d);
    else I.push(b, c, d, b, d, a);
  };
  for (let i = 1; i + 1 < nx; i++) for (let j = 1; j + 1 < ny; j++) for (let k = 1; k + 1 < nz; k++) {
    const u = D[id(i, j, k)] < 0;
    if (u !== D[id(i + 1, j, k)] < 0) quad(at[id(i, j - 1, k - 1)], at[id(i, j, k - 1)], at[id(i, j, k)], at[id(i, j - 1, k)], !u);
    if (u !== D[id(i, j + 1, k)] < 0) quad(at[id(i - 1, j, k - 1)], at[id(i - 1, j, k)], at[id(i, j, k)], at[id(i, j, k - 1)], !u);
    if (u !== D[id(i, j, k + 1)] < 0) quad(at[id(i - 1, j - 1, k)], at[id(i, j - 1, k)], at[id(i, j, k)], at[id(i - 1, j, k)], !u);
  }
  // (a loose knot belongs to nobody)
  const used = new Map();
  for (const v of I) if (!used.has(v)) used.set(v, used.size);
  const Q = [];
  for (const [v, n] of used) Q[n] = P[v];
  return { P: Q, N: Q.map((p) => out(p)), I: I.map((v) => used.get(v)) };
}

// ---------- 🦴 which bones each knot goes with ----------
/** Across a joint: before it, half of it, after it (v: how far past it, w: how long it takes). */
const bend = (v, w) => { const t = clamp(v / w, -1, 1) * 0.5 + 0.5, a = ease(0, 0.5, t), b = ease(0.5, 1, t); return [1 - a, a * (1 - b), b]; };
function sewn(p) {
  const w = new Float32Array(BONES);
  const x = p[0];
  // which finger is it? (between two of them, some of each)
  const near = [];
  for (let f = 0; f < 5; f++) near[f] = f < 4 ? finger(f, p) : thumb(p);
  const best = Math.min(...near), body = palm(p);
  const mine = near.map((d, f) => (d < 25 ? Math.exp(-Math.max(0, d - best) / (f < 4 ? 1.6 : 2.2)) : 0)), sum = mine.reduce((a, b) => a + b, 0) || 1;
  let hand = 1;
  if (x > 15)
    for (let f = 0; f < 5; f++) {
      const share = mine[f] / sum;
      if (share < 0.02) continue;
      let l, ends, long, wide;
      if (f < 4) {
        [l] = on(f, p);
        const [, , h] = on(f, p), { long: L } = FINGERS[f];
        ends = [0, L[0], L[0] + L[1]];
        // (the skin on the back of a knuckle goes round it tight, underneath it folds up softly further out)
        l -= ease(0, -9, h) * 7 * bump(l - 4, 22);
        wide = [h > 0 ? 8.5 : 12, 5.6, 4.8];
      } else {
        const m = onThumb(root[2])[0];
        // (its root's a different way round: along the bone in the hand)
        const d0 = unit(sub(root[1], root[0])), l0 = dot(sub(p, root[0]), d0), L0 = Math.hypot(...sub(root[1], root[0]));
        l = onThumb(p)[0];
        ends = [0, 0, m];
        const s0 = ease(-8, 26, l0) * ease(13, -1, thumbFlesh(p)), s1 = bend(l0 > L0 - 14 || l > 0 ? l : -20, 10), s2 = bend(l - m, 7);
        const g = share * s0;
        hand -= g;
        w[whole(4, 0)] += g * s1[0];
        w[half(4, 1)] += g * s1[1];
        w[whole(4, 1)] += g * s1[2] * s2[0];
        w[half(4, 2)] += g * s1[2] * s2[1];
        w[whole(4, 2)] += g * s1[2] * s2[2];
        continue;
      }
      const s = ends.map((e, k) => bend(l - e, wide[k]));
      const g = share * (body < best - 6 && l < 0 ? 0 : 1);
      hand -= g * (1 - s[0][0]);
      w[half(f, 0)] += g * s[0][1];
      w[whole(f, 0)] += g * s[0][2] * s[1][0];
      w[half(f, 1)] += g * s[0][2] * s[1][1];
      w[whole(f, 1)] += g * s[0][2] * s[1][2] * s[2][0];
      w[half(f, 2)] += g * s[0][2] * s[1][2] * s[2][1];
      w[whole(f, 2)] += g * s[0][2] * s[1][2] * s[2][2];
    }
  if (x < 40) {
    // the wrist, the turn of the forearm (a bit more of it the further down you go), the elbow
    const [fore, mid] = bend(x - 4, 24), [upper, elbow, lower] = bend(x - ELBOW, 34);
    const rest = 1 - fore - mid, t = clamp((x + 205) / 165, 0, 1) * 2;
    for (let i = 6; i < BONES; i++) w[i] *= rest;
    w[6] += hand * rest;
    w[5] += mid;
    w[0] += upper;
    w[1] += elbow;
    const f = fore - (1 - lower);
    w[2] += f * clamp(1 - t, 0, 1);
    w[3] += f * (1 - Math.abs(1 - t));
    w[4] += f * clamp(t - 1, 0, 1);
  } else w[6] += hand;
  const top = [...w].map((v, i) => [i, v]).sort((a, b) => b[1] - a[1]).slice(0, 4), s = top.reduce((q, [, v]) => q + v, 0);
  let left = 255;
  const J = [], W = [];
  for (let k = 3; k >= 0; k--) { const v = k ? Math.round((top[k][1] / s) * 255) : left; J[k] = v ? top[k][0] : 0; W[k] = v; left -= v; }
  return [J, W];
}
const unit = (v) => { const l = Math.hypot(...v); return v.map((x) => x / l); };
/** How far p is from the thumb and the flesh at its root. */
const thumbFlesh = (p) => Math.min(thumb(p), egg(p, [47, 23, -13], [31, 17, 15.5], 0.5));

/** Every knot where a hand this far shut puts it (its wrist, and the arm, staying where they are). */
export function posed({ P, N, J, W }, how) {
  const L = laid(how);
  const move = (p, n, i) => {
    const o = [0, 0, 0], m = [0, 0, 0];
    for (let k = 0; k < 4; k++) {
      const w = W[i][k] / 255, b = L[J[i][k]];
      if (!w) continue;
      const q = b ? turn(b.q, sub(p, b.from)).map((v, c) => v + b.at[c]) : p, r = b ? turn(b.q, n) : n;
      for (let c = 0; c < 3; c++) (o[c] += w * q[c]), (m[c] += w * r[c]);
    }
    return [o, unit(m)];
  };
  const out = P.map((p, i) => move(p, N[i], i));
  return { P: out.map((o) => o[0]), N: out.map((o) => o[1]) };
}
/** How much light gets in (0 … 1), hand shut like that: rays out of every knot, against the net itself. */
function light(M, how, rays = 48, far = 34) {
  const { P, N } = posed(M, how), CELL = 6, at = new Map(), key = (x, y, z) => ((x + 512) << 20) | ((y + 512) << 10) | (z + 512), c = (v) => Math.floor(v / CELL);
  const T = [];
  for (let t = 0; t < M.I.length; t += 3) {
    const v = [P[M.I[t]], P[M.I[t + 1]], P[M.I[t + 2]]];
    if (Math.max(v[0][0], v[1][0], v[2][0]) < -50) continue;
    const lo = [0, 1, 2].map((k) => c(Math.min(v[0][k], v[1][k], v[2][k]))), hi = [0, 1, 2].map((k) => c(Math.max(v[0][k], v[1][k], v[2][k])));
    for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) for (let z = lo[2]; z <= hi[2]; z++) { const k = key(x, y, z); at.has(k) ? at.get(k).push(T.length) : at.set(k, [T.length]); }
    T.push(v);
  }
  const seen = new Int32Array(T.length).fill(-1);
  let ray = 0;
  const hit = (o, d) => {
    ray++;
    let best = far;
    for (let s = 0; s < far; s += CELL * 0.5) {
      const l = at.get(key(c(o[0] + d[0] * s), c(o[1] + d[1] * s), c(o[2] + d[2] * s)));
      if (l) for (const t of l) {
        if (seen[t] === ray) continue;
        seen[t] = ray;
        const [a, b, e] = T[t], u = sub(b, a), v = sub(e, a), h = [d[1] * v[2] - d[2] * v[1], d[2] * v[0] - d[0] * v[2], d[0] * v[1] - d[1] * v[0]], det = dot(u, h);
        if (Math.abs(det) < 1e-9) continue;
        const q = sub(o, a), m = dot(q, h) / det;
        if (m < 0 || m > 1) continue;
        const r = [q[1] * u[2] - q[2] * u[1], q[2] * u[0] - q[0] * u[2], q[0] * u[1] - q[1] * u[0]], n = dot(d, r) / det;
        if (n < 0 || m + n > 1) continue;
        const f = dot(v, r) / det;
        if (f > 0.05 && f < best) best = f;
      }
      if (best < s) break;
    }
    return best;
  };
  const dirs = Array.from({ length: rays }, (_, i) => { const z = 1 - (i + 0.5) / rays, a = i * 2.39996, r = Math.sqrt(1 - z * z); return [r * Math.cos(a), r * Math.sin(a), z]; });
  return P.map((p, i) => {
    if (p[0] < -45) return 1;
    const n = N[i], a = Math.abs(n[0]) < 0.8 ? [1, 0, 0] : [0, 1, 0], u = unit([n[1] * a[2] - n[2] * a[1], n[2] * a[0] - n[0] * a[2], n[0] * a[1] - n[1] * a[0]]), v = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]];
    const o = p.map((s, k) => s + n[k] * 0.9);
    let sum = 0, all = 0;
    for (const d of dirs) { all += d[2]; sum += d[2] * (hit(o, [0, 1, 2].map((k) => u[k] * d[0] + v[k] * d[1] + n[k] * d[2])) / far) ** 0.7; }
    return sum / all;
  });
}
/** How it's tinted, where: [r, g, b] times whatever colour your skin is. */
function blush(p, n) {
  let c = [1, 1, 1];
  const tint = (t, k) => (c = c.map((v, i) => v * (1 + (t[i] - 1) * k)));
  const under = ease(0.25, -0.6, n[2]) * ease(-10, 30, p[0]);
  tint([1.06, 0.93, 0.92], under);
  for (let f = 0; f < 4; f++) {
    const [l, s, h] = on(f, p), { long: [a, b, e] } = FINGERS[f];
    if (Math.abs(s) > 13) continue;
    if (h > 0) tint([0.98, 0.8, 0.76], 0.75 * bump(l - a, 7) + 0.5 * bump(l - a - b, 5) + 0.55 * bump(l + 1, 9));
    tint([1.02, 0.84, 0.82], 0.7 * ease(a + b + e * 0.35, a + b + e, l));
    if (h < 0) tint([0.84, 0.68, 0.64], 0.55 * (bump(l - a, 1.7) + bump(l - a - b, 1.6) + bump(l - a * 0.5, 1.7)));
  }
  const [l, s, h] = onThumb(p), a = onThumb(root[2])[0];
  if (thumb(p) < 1.5 && l > 5) {
    if (h > 0) tint([0.98, 0.82, 0.78], 0.7 * bump(l - a, 7));
    tint([1.02, 0.84, 0.82], 0.7 * ease(a + 12, a + 27, l));
  }
  return c;
}

export function sculpt() {
  const M = net();
  const S = M.P.map(sewn);
  M.J = S.map((s) => s[0]);
  M.W = S.map((s) => s[1]);
  const open = light(M, [0.25, 0.28, 0.3, 0.33, 0.2]), shut = light(M, [1.15, 1.2, 1.25, 1.25, 0.8]);
  M.C = M.P.map((p, i) => {
    const l = open[i] * 0.45 + shut[i] * 0.55, k = 0.3 + 0.7 * l, t = blush(p, M.N[i]);
    return [t[0] * k ** 0.8, t[1] * k ** 1.15, t[2] * k ** 1.25].map((v) => clamp(v, 0, 1.2));
  });
  // where it is on a nail (8, 8: nowhere near one)
  M.U = M.P.map((p, i) => {
    const d = [0, 1, 2, 3].map((f) => finger(f, p)).concat(thumb(p)), f = d.indexOf(Math.min(...d));
    const n = f < 4 ? on(f, p) : onThumb(p), u = nail(f, p), up = f < 4 ? M.N[i][2] : dot(M.N[i], NAIL);
    if (u[1] < -3 || p[0] < 60) return [8, 8];
    // (round underneath it's further off than it looks)
    return up < 0.1 || n[2] < 0 ? [(u[0] < 0 ? -1 : 1) * (Math.abs(u[0]) + 1.5), u[1]] : u;
  });
  return M;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const t = Date.now(), M = sculpt(), n = M.P.length;
  const pos = new Int16Array(n * 3), nor = new Int8Array(n * 3), col = new Uint8Array(n * 3), uv = new Int16Array(n * 2), J = new Uint8Array(n * 4), W = new Uint8Array(n * 4), I = Uint16Array.from(M.I);
  M.P.forEach((p, i) => {
    for (let k = 0; k < 3; k++) (pos[i * 3 + k] = Math.round(p[k] * 64)), (nor[i * 3 + k] = Math.round(M.N[i][k] * 127)), (col[i * 3 + k] = Math.round((M.C[i][k] / 1.2) * 255));
    for (let k = 0; k < 2; k++) uv[i * 2 + k] = Math.round(clamp(M.U[i][k], -8, 8) * 4000);
    J.set(M.J[i], i * 4);
    W.set(M.W[i], i * 4);
  });
  // (how many, then all of it in a row, the wide ones first)
  const head = Uint32Array.of(n, I.length), out = Buffer.concat([head, pos, uv, I, nor, col, J, W].map((a) => Buffer.from(a.buffer, a.byteOffset, a.byteLength)));
  writeFileSync(new URL('../assets/people/hands.bin', import.meta.url), out);
  console.log(`🤲 one hand: ${n} knots, ${I.length / 3} triangles, ${(out.length / 1024) | 0} kB, ${((Date.now() - t) / 1000).toFixed(1)} s`);
}
