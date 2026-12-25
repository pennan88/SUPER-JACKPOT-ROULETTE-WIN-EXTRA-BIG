// 🐐 The goat itself. One goat is one skinned mesh: a body modelled as one smooth lump of muscle, real
// legs with knees that bend the right way, cloven hooves, ridged horns, a beard, sideways eyes (still
// judging you), and a coat of fur you can see the hairs in. Its racing silks, its hat and its bell are
// sewn into the same mesh, so a goat costs one draw however dressed up it is.
//
// The body is only modelled once (goatReady(), or the first buildGoat()): every goat after that gets a
// copy with its own coat, its own horns and ears, and its own bones. The fur is thin shells of the body
// drawn over each other with most of each cut away, more of them the closer you get.

import * as THREE from 'three';
import { strokes } from './letters3d.js';
import { surface } from './surface3d.js';

const calm = () => document.body.classList.contains('reduce-motion');
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth = (a, b, v) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const mix = (a, b, t) => a + (b - a) * t;

// ---------- 🎩 what a goat can wear (wallet money, or earned) ----------
export const WEAR = {
  party: { emoji: '🥳', name: 'Party hat', price: 20 },
  shades: { emoji: '🕶️', name: 'Sunglasses', price: 40 },
  bell: { emoji: '🔔', name: 'A bell', price: 60 },
  tophat: { emoji: '🎩', name: 'Tiny top hat', price: 120 },
  cape: { emoji: '🦸', name: 'A cape', price: 200 },
  crown: { emoji: '👑', name: 'The Derby Crown', price: 0, earn: 3 }, // win 3 derbies
};

// ---------- 🦴 the bones ----------
// a goat faces +x and stands on y = 0, a metre long; its left side is -z
const BONES = [];
const J = {};
const bone = (name, parent, x, y, z = 0) => {
  J[name] = BONES.length;
  BONES.push({ name, parent: parent == null ? -1 : J[parent], at: [x, y, z] });
};
bone('body', null, -0.04, 0.68);
bone('chest', 'body', 0.06, 0.7);
bone('hip', 'body', -0.15, 0.72);
bone('neck1', 'chest', 0.26, 0.75);
bone('neck2', 'neck1', 0.385, 0.91);
bone('head', 'neck2', 0.49, 1.035);
bone('jaw', 'head', 0.545, 1.0);
bone('earL', 'head', 0.5, 1.085, -0.055);
bone('earR', 'head', 0.5, 1.085, 0.055);
bone('beard', 'jaw', 0.675, 0.91);
bone('tail', 'hip', -0.42, 0.8);
bone('bell', 'neck2', 0.45, 0.875);
bone('cape1', 'chest', 0.14, 0.89);
bone('cape2', 'cape1', -0.1, 0.89);
for (const [s, z] of [['L', -1], ['R', 1]]) {
  bone('f1' + s, 'chest', 0.2, 0.7, z * 0.095);
  bone('f2' + s, 'f1' + s, 0.165, 0.505, z * 0.1);
  bone('f3' + s, 'f2' + s, 0.186, 0.285, z * 0.095);
  bone('f4' + s, 'f3' + s, 0.183, 0.1, z * 0.095);
  bone('h1' + s, 'hip', -0.27, 0.7, z * 0.085);
  bone('h2' + s, 'h1' + s, -0.195, 0.52, z * 0.105);
  bone('h3' + s, 'h2' + s, -0.345, 0.315, z * 0.095);
  bone('h4' + s, 'h3' + s, -0.318, 0.1, z * 0.095);
}
const LOCAL = BONES.map((b) => (b.parent < 0 ? b.at : b.at.map((v, k) => v - BONES[b.parent].at[k])));
const INVERSE = BONES.map((b) => new THREE.Matrix4().makeTranslation(-b.at[0], -b.at[1], -b.at[2]));

// ---------- 🗿 the muscle: round-ended lumps, melted together ----------
// each: a → b, how fat at each end, how flat (z squashed), the bone it hangs on (a name, or 'spine':
// whichever of hip, body and chest is nearest), and how softly it melts into its neighbours
const L = (a, b, ra, rb, kz, on, k = 0.03) => {
  const d = [b[0] - a[0], b[1] - a[1], (b[2] - a[2]) / kz];
  return { a, b, ra, rb, kz, on, k, d, inv: 1 / (d[0] * d[0] + d[1] * d[1] + d[2] * d[2]), z0: a[2] / kz };
};
const TRUNK = [
  L([-0.17, 0.665, 0], [0.13, 0.675, 0], 0.155, 0.165, 0.86, 'spine', 0.05),
  L([-0.16, 0.625, 0], [0.04, 0.615, 0], 0.15, 0.15, 0.94, 'spine', 0.05), // the belly: all that ribbon
  L([0.1, 0.665, 0], [0.24, 0.69, 0], 0.17, 0.145, 0.76, 'spine', 0.05),
  L([-0.2, 0.735, 0], [-0.345, 0.735, 0], 0.115, 0.09, 0.95, 'hip', 0.05),
  L([-0.05, 0.795, 0], [0.19, 0.81, 0], 0.05, 0.06, 0.7, 'spine', 0.05),
  L([0.27, 0.6, 0], [0.31, 0.68, 0], 0.07, 0.085, 0.8, 'chest', 0.05),
  L([0.23, 0.75, 0], [0.385, 0.91, 0], 0.12, 0.078, 0.66, 'neck1', 0.05),
  L([0.385, 0.91, 0], [0.5, 1.045, 0], 0.076, 0.062, 0.78, 'neck2', 0.04),
  // a front leg
  L([0.165, 0.76, 0.075], [0.235, 0.61, 0.098], 0.062, 0.06, 0.55, 'f1', 0.035),
  L([0.235, 0.61, 0.095], [0.165, 0.505, 0.1], 0.056, 0.044, 0.8, 'f1', 0.03),
  L([0.165, 0.505, 0.1], [0.186, 0.3, 0.095], 0.043, 0.0245, 0.88, 'f2', 0.02),
  L([0.188, 0.297, 0.095], [0.188, 0.272, 0.095], 0.0285, 0.0265, 0.95, 'f3', 0.012),
  L([0.185, 0.27, 0.095], [0.183, 0.11, 0.095], 0.0205, 0.0185, 1, 'f3', 0.012),
  L([0.182, 0.104, 0.095], [0.206, 0.052, 0.095], 0.0245, 0.0225, 1, 'f4', 0.012),
  // a hind leg
  L([-0.275, 0.7, 0.07], [-0.2, 0.53, 0.103], 0.105, 0.056, 0.62, 'h1', 0.035),
  L([-0.355, 0.69, 0.055], [-0.325, 0.55, 0.088], 0.07, 0.045, 0.75, 'h1', 0.035),
  L([-0.198, 0.525, 0.105], [-0.335, 0.335, 0.095], 0.054, 0.0255, 0.8, 'h2', 0.025),
  L([-0.354, 0.332, 0.095], [-0.338, 0.29, 0.095], 0.0235, 0.026, 0.95, 'h3', 0.014),
  L([-0.34, 0.29, 0.095], [-0.319, 0.11, 0.095], 0.022, 0.0195, 1, 'h3', 0.012),
  L([-0.319, 0.104, 0.095], [-0.293, 0.052, 0.095], 0.0255, 0.0235, 1, 'h4', 0.012),
];
const SKULL = [
  L([0.435, 0.97, 0], [0.5, 1.045, 0], 0.07, 0.062, 0.78, 'neck2', 0.03),
  L([0.49, 1.055, 0], [0.55, 1.055, 0], 0.062, 0.058, 0.86, 'head', 0.03),
  L([0.55, 1.062, 0], [0.67, 0.982, 0], 0.045, 0.031, 0.84, 'head', 0.025),
  L([0.665, 0.972, 0], [0.712, 0.943, 0], 0.036, 0.0325, 0.92, 'head', 0.018),
  L([0.71, 0.934, 0], [0.718, 0.928, 0], 0.027, 0.0255, 1.12, 'head', 0.014), // the lips
  L([0.545, 1.0, 0], [0.68, 0.922, 0], 0.046, 0.0265, 0.74, 'jaw', 0.02),
  L([0.69, 0.914, 0], [0.697, 0.91, 0], 0.021, 0.0195, 1, 'jaw', 0.012), // the chin
  L([0.535, 1.015, 0.03], [0.57, 1.0, 0.03], 0.034, 0.024, 0.7, 'head', 0.02), // the cheeks
  L([0.553, 1.083, 0.04], [0.592, 1.063, 0.041], 0.018, 0.014, 0.8, 'head', 0.016), // the brow
];
/** How far (x, y, z) is from the lumps (minus: inside). out: each lump's own distance, if you want them. */
function dist(lumps, x, y, z, out = null) {
  z = Math.abs(z);
  let d = 9;
  for (let i = 0; i < lumps.length; i++) {
    const l = lumps[i];
    const px = x - l.a[0];
    const py = y - l.a[1];
    const pz = z / l.kz - l.z0;
    const [dx, dy, dz] = l.d;
    let t = (px * dx + py * dy + pz * dz) * l.inv;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const ex = px - dx * t;
    const ey = py - dy * t;
    const ez = pz - dz * t;
    const e = (Math.sqrt(ex * ex + ey * ey + ez * ez) - (l.ra + (l.rb - l.ra) * t)) * l.kz;
    if (out) out[i] = e;
    const h = Math.max(l.k - Math.abs(d - e), 0) / l.k;
    d = Math.min(d, e) - h * h * l.k * 0.25;
  }
  return d;
}
const _g = [0, 0, 0];
function grad(lumps, x, y, z) {
  const e = 0.004;
  const gx = dist(lumps, x + e, y, z) - dist(lumps, x - e, y, z);
  const gy = dist(lumps, x, y + e, z) - dist(lumps, x, y - e, z);
  const gz = dist(lumps, x, y, z + e) - dist(lumps, x, y, z - e);
  const l = Math.hypot(gx, gy, gz) || 1;
  _g[0] = gx / l;
  _g[1] = gy / l;
  _g[2] = gz / l;
  return Math.max(0.3, l / (2 * e));
}

const near = new Float32Array(32);
const share = new Float32Array(BONES.length);
/** Which bones (x, y, z) hangs on, the four that matter: into si, sw at i. */
function hang(lumps, x, y, z, si, sw, i) {
  const d = dist(lumps, x, y, z, near);
  let best = 9;
  for (let k = 0; k < lumps.length; k++) best = Math.min(best, near[k]);
  best = Math.min(best, d);
  share.fill(0);
  const side = z < 0 ? 'L' : 'R';
  for (let k = 0; k < lumps.length; k++) {
    const w = Math.exp((best - near[k]) / 0.013);
    if (w < 0.01) continue;
    const on = lumps[k].on;
    if (on === 'spine') {
      const c = smooth(-0.02, 0.12, x);
      const h = 1 - smooth(-0.24, -0.08, x);
      share[J.chest] += w * c;
      share[J.hip] += w * h;
      share[J.body] += w * Math.max(0, 1 - c - h);
    } else share[J[/^[fh]\d$/.test(on) ? on + side : on]] += w;
  }
  put4(share, si, sw, i);
}
function put4(w, si, sw, i) {
  let sum = 0;
  for (let k = 0; k < 4; k++) {
    let b = 0;
    for (let j = 1; j < w.length; j++) if (w[j] > w[b]) b = j;
    si[i * 4 + k] = b;
    sw[i * 4 + k] = w[b];
    sum += w[b];
    w[b] = 0;
  }
  for (let k = 0; k < 4; k++) sw[i * 4 + k] /= sum;
}

/** The lumps' skin as a mesh (surface nets: a point in every cell the surface runs through). */
function* skin(lumps, [x0, y0, x1, y1, zMax], h) {
  const nx = Math.ceil((x1 - x0) / h) + 1;
  const ny = Math.ceil((y1 - y0) / h) + 1;
  const half = Math.ceil(zMax / h);
  const nz = half * 2 + 1;
  // the distances, on a grid. It's the same both sides, and nowhere near the surface it doesn't matter
  const F = new Float32Array(nx * ny * nz);
  const at = (i, j, k) => (k * ny + j) * nx + i;
  const B = 4;
  const reach = B * h * 0.87 + 0.02;
  for (let bk = 0; bk <= half; bk += B) for (let bj = 0; bj < ny; bj += B) {
   yield;
   for (let bi = 0; bi < nx; bi += B) {
    const c = dist(lumps, x0 + (bi + 1.5) * h, y0 + (bj + 1.5) * h, (bk + 1.5) * h);
    const far = Math.abs(c) > reach * 1.35;
    for (let k = bk; k < Math.min(bk + B, half + 1); k++) for (let j = bj; j < Math.min(bj + B, ny); j++) for (let i = bi; i < Math.min(bi + B, nx); i++) {
      F[at(i, j, half + k)] = F[at(i, j, half - k)] = far ? c : dist(lumps, x0 + i * h, y0 + j * h, k * h);
    }
   }
  }
  const cell = new Int32Array(nx * ny * nz).fill(-1);
  const pos = [];
  const quads = [];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    if (!i && !j) yield;
    let mask = 0;
    let n = 0;
    let sx = 0;
    let sy = 0;
    let sz = 0;
    for (let c = 0; c < 8; c++) if (F[at(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2))] < 0) mask |= 1 << c;
    if (!mask || mask === 255) continue;
    for (let c = 0; c < 8; c++) for (const b of [1, 2, 4]) {
      if (c & b || !(mask >> c & 1) === !(mask >> (c | b) & 1)) continue;
      const f0 = F[at(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2))];
      const d = c | b;
      const t = f0 / (f0 - F[at(i + (d & 1), j + ((d >> 1) & 1), k + (d >> 2))]);
      sx += (c & 1) + (b === 1 ? t : 0);
      sy += ((c >> 1) & 1) + (b === 2 ? t : 0);
      sz += (c >> 2) + (b === 4 ? t : 0);
      n++;
    }
    let x = x0 + (i + sx / n) * h;
    let y = y0 + (j + sy / n) * h;
    let z = (k - half + sz / n) * h;
    // (and pulled onto the real surface)
    const e = dist(lumps, x, y, z);
    const l = grad(lumps, x, y, z);
    x -= (_g[0] * e) / l;
    y -= (_g[1] * e) / l;
    z -= (_g[2] * e) / l;
    cell[at(i, j, k)] = pos.length / 3;
    pos.push(x, y, z);
  }
  // a quad round every edge the surface crosses
  const S = [1, nx, nx * ny];
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const o = at(i, j, k);
    for (let a = 0; a < 3; a++) {
      const inA = F[o] < 0;
      if (inA === F[o + S[a]] < 0) continue;
      const u = S[(a + 1) % 3];
      const v = S[(a + 2) % 3];
      const q = [cell[o], cell[o - u], cell[o - u - v], cell[o - v]];
      if (q.some((c) => c < 0)) continue;
      quads.push(inA ? q : q.reverse());
    }
  }
  return { pos, quads };
}

// ---------- 🧵 sewing ----------
/** Vertices as they're made. r: how rough (over 1: metal, that much over 1 rough). tip: where a hair ends. */
class Sew {
  constructor() {
    Object.assign(this, { pos: [], nor: [], col: [], fur: [], tip: [], si: [], sw: [], idx: [], n: 0 });
  }
  vert(p, n, c, r, w, tip = null, u = 0, v = 0) {
    this.pos.push(p[0], p[1], p[2]);
    this.nor.push(n[0], n[1], n[2]);
    this.col.push(c[0], c[1], c[2]);
    this.fur.push(u, v, r);
    tip ? this.tip.push(tip[0], tip[1], tip[2]) : this.tip.push(0, 0, 0);
    // w: a bone's number, or [[bone, how much], …]
    if (typeof w === 'number') this.si.push(w, 0, 0, 0), this.sw.push(1, 0, 0, 0);
    else for (let k = 0; k < 4; k++) this.si.push(w[k]?.[0] ?? 0), this.sw.push(w[k]?.[1] ?? 0);
    return this.n++;
  }
  /** Any three.js geometry, moved by m. */
  add(geo, m, c, r, w) {
    const p = geo.attributes.position;
    const q = geo.attributes.normal;
    const nm = new THREE.Matrix3().getNormalMatrix(m);
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    const base = this.n;
    for (let i = 0; i < p.count; i++) {
      a.fromBufferAttribute(p, i).applyMatrix4(m);
      b.fromBufferAttribute(q, i).applyMatrix3(nm).normalize();
      this.vert(a.toArray(), b.toArray(), c, r, w);
    }
    if (geo.index) for (const i of geo.index.array) this.idx.push(base + i);
    else for (let i = 0; i < p.count; i++) this.idx.push(base + i);
    geo.dispose();
  }
  /**
   * A tube through rings: { c: middle, a, b: its two half-axes (vectors: a × b points along the tube),
   * w: bones, col, tip: hair at angle t }. Closed at both ends.
   */
  loft(rings, seg, r) {
    const base = this.n;
    const m = rings.length;
    const P = rings.map(({ c, a, b, bulge }) => Array.from({ length: seg + 1 }, (_, j) => {
      const t = (j / seg) * Math.PI * 2;
      const k = bulge ? bulge(t) : 1;
      return [0, 1, 2].map((i) => c[i] + (a[i] * Math.cos(t) + b[i] * Math.sin(t)) * k);
    }));
    let v = 0;
    rings.forEach((R, i) => {
      if (i) v += Math.hypot(...R.c.map((x, k) => x - rings[i - 1].c[k]));
      const girth = Math.hypot(...R.a) + Math.hypot(...R.b);
      for (let j = 0; j <= seg; j++) {
        const s = P[i][(j + 1) % seg];
        const q = P[i][(j + seg - 1) % seg];
        const e = P[Math.min(m - 1, i + 1)][j];
        const f = P[Math.max(0, i - 1)][j];
        let n = cross(sub(s, q), sub(e, f));
        const l = Math.hypot(...n);
        n = l > 1e-9 ? n.map((x) => x / l) : unit(sub(P[i][j], R.c));
        const t = (j / seg) * Math.PI * 2;
        this.vert(P[i][j], n, typeof R.col === 'function' ? R.col(t, n) : R.col, r, R.w, R.tip ? R.tip(t, n) : null, ((j / seg) * girth * 3.1) / TILE, v / TILE);
      }
    });
    const row = seg + 1;
    for (let i = 0; i < m - 1; i++) for (let j = 0; j < seg; j++) {
      const o = base + i * row + j;
      this.idx.push(o, o + 1, o + row, o + 1, o + row + 1, o + row);
    }
    for (const [i, s] of [[0, -1], [m - 1, 1]]) {
      const R = rings[i];
      const n = unit(cross(R.a, R.b)).map((x) => x * s);
      const c = this.vert(R.c, n, typeof R.col === 'function' ? R.col(0, n) : R.col, r, R.w, R.tip ? R.tip(0, n) : null);
      for (let j = 0; j < seg; j++) s > 0 ? this.idx.push(c, base + i * row + j, base + i * row + j + 1) : this.idx.push(c, base + i * row + j + 1, base + i * row + j);
    }
  }
  /** A sheet of cloth: points[i][j], both sides and its hems, `thick` through. col(i, j), w(i, j). */
  sheet(points, normals, thick, col, r, w) {
    const ni = points.length;
    const nj = points[0].length;
    const base = this.n;
    for (const side of [1, -1]) {
      for (let i = 0; i < ni; i++) for (let j = 0; j < nj; j++) {
        const n = normals[i][j];
        const p = points[i][j].map((x, k) => x + (side > 0 ? 0 : -n[k] * thick));
        this.vert(p, n.map((x) => x * side), col(i, j), r, w(i, j, p));
      }
    }
    const at = (s, i, j) => base + s * ni * nj + i * nj + j;
    // (which way round it goes: from its own first corner)
    const [a, b, c] = [points[0][0], points[1][0], points[0][1]];
    const flip = dot(cross(sub(b, a), sub(c, a)), normals[0][0]) < 0;
    const quad = (p, q, s, t, f) => (f ? this.idx.push(p, s, q, p, t, s) : this.idx.push(p, q, s, p, s, t));
    for (let i = 0; i < ni - 1; i++) for (let j = 0; j < nj - 1; j++) {
      quad(at(0, i, j), at(0, i + 1, j), at(0, i + 1, j + 1), at(0, i, j + 1), flip);
      quad(at(1, i, j), at(1, i + 1, j), at(1, i + 1, j + 1), at(1, i, j + 1), !flip);
    }
    for (let i = 0; i < ni - 1; i++) {
      quad(at(0, i + 1, 0), at(0, i, 0), at(1, i, 0), at(1, i + 1, 0), flip);
      quad(at(0, i, nj - 1), at(0, i + 1, nj - 1), at(1, i + 1, nj - 1), at(1, i, nj - 1), flip);
    }
    for (let j = 0; j < nj - 1; j++) {
      quad(at(0, 0, j), at(0, 0, j + 1), at(1, 0, j + 1), at(1, 0, j), flip);
      quad(at(0, ni - 1, j + 1), at(0, ni - 1, j), at(1, ni - 1, j), at(1, ni - 1, j + 1), flip);
    }
  }
}
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (v) => {
  const l = Math.hypot(...v) || 1;
  return v.map((x) => x / l);
};
const plus = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];

const TILE = 0.2; // metres of goat to one repeat of the hairs
/** How long the hair is here, and which way it's been combed: where a hair's end is from its root. */
function hair(x, y, z, n, part) {
  let len;
  let comb;
  if (part === 'head') {
    const muzzle = smooth(0.6, 0.7, x);
    len = mix(0.0085, 0.001, muzzle);
    len = mix(len, 0.03, smooth(1.09, 1.12, y) * smooth(0.6, 0.54, x) * smooth(0.05, 0.02, Math.abs(z))); // the fringe
    len = mix(len, 0.02, 1 - smooth(0.47, 0.53, x));
    comb = [-0.8, -0.35, 0];
  } else {
    const leg = Math.abs(z) > 0.045 && y < 0.5;
    const neck = smooth(0.26, 0.38, x) * smooth(0.7, 0.8, y);
    len = mix(0.0055, 0.019, smooth(0.28, 0.56, y));
    if (!leg) {
      len = mix(0.036, len, smooth(0.5, 0.62, y)); // the skirts, along the belly
      len = mix(len, 0.03, smooth(-0.28, -0.4, x) * smooth(0.5, 0.6, y)); // the breeches
      len = mix(len, 0.027, smooth(0.8, 0.86, y) * smooth(0.2, 0, x)); // the ridge down its back
      len = mix(len, 0.024, neck);
      len = mix(len, 0.038, neck * smooth(0.2, -0.5, n[1]) * smooth(0, 0.6, n[0])); // the throat
    }
    comb = leg ? [-0.12, -1, 0] : neck > 0.5 ? [-0.5, -0.85, 0] : [-0.75, -0.66, 0];
  }
  // (combed along the skin, never into it)
  const c = unit(plus(comb, n, -dot(comb, n)));
  return [0, 1, 2].map((k) => n[k] * len * 0.62 + c[k] * len * 0.72);
}

// ---------- the body, once ----------
let CORE = null;
function* modelBody() {
  const S = { pos: [], nor: [], fur: [], tip: [], si: [], sw: [], idx: [], part: [] };
  let n = 0;
  for (const [part, lumps, box, h] of [
    ['body', TRUNK, [-0.5, 0.0, 0.62, 1.16, 0.2], 0.022],
    ['head', SKULL, [0.34, 0.85, 0.78, 1.16, 0.09], 0.0128],
  ]) {
    const { pos, quads } = yield* skin(lumps, box, h);
    yield;
    const N = pos.length / 3;
    const nor = new Float32Array(pos.length);
    const si = new Uint8Array(N * 4);
    const sw = new Float32Array(N * 4);
    for (let i = 0; i < N; i++) {
      if (i % 400 === 399) yield;
      const [x, y, z] = [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]];
      grad(lumps, x, y, z);
      nor.set(_g, i * 3);
      hang(lumps, x, y, z, si, sw, i);
    }
    yield;
    // laid out flat for the hairs from whichever side it faces most: a vertex where two sides meet is there twice
    const made = new Map();
    const get = (v, a) => {
      const key = v * 3 + a;
      let o = made.get(key);
      if (o !== undefined) return o;
      made.set(key, (o = n++));
      const p = [pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]];
      const q = [nor[v * 3], nor[v * 3 + 1], nor[v * 3 + 2]];
      S.pos.push(...p);
      S.nor.push(...q);
      const uv = a === 0 ? [p[2], p[1]] : a === 1 ? [p[2], p[0]] : [p[0] * 0.66 - p[1] * 0.75, p[0] * 0.75 + p[1] * 0.66];
      S.fur.push(uv[0] / TILE, uv[1] / TILE, 0.95);
      S.tip.push(...hair(...p, q, part));
      for (let k = 0; k < 4; k++) S.si.push(si[v * 4 + k]), S.sw.push(sw[v * 4 + k]);
      S.part.push(part === 'head' ? 1 : 0);
      return o;
    };
    for (const [i, q] of quads.entries()) {
      if (i % 900 === 899) yield;
      const f = [0, 1, 2].map((k) => Math.abs(q.reduce((s, v) => s + nor[v * 3 + k], 0)));
      const a = f[2] > f[1] && f[2] > f[0] ? 2 : f[1] > f[0] ? 1 : 0;
      const [A, B, C, D] = q.map((v) => get(v, a));
      S.idx.push(A, B, C, A, C, D);
    }
    yield;
  }
  CORE = { n, pos: new Float32Array(S.pos), nor: new Float32Array(S.nor), fur: new Float32Array(S.fur), tip: new Float32Array(S.tip), si: new Uint8Array(S.si), sw: new Float32Array(S.sw), idx: S.idx, part: S.part };
}
/** Model the body ahead of time, a few milliseconds a go (a generator: yields between them). */
export function* goatReady() {
  if (!CORE) yield* modelBody();
  goatMaterial();
}

// ---------- 🖌️ the fur's material: one for every goat there'll ever be ----------
/** A patch of hairs from above, how tall each is: little tapering tufts, every which way, and it tiles. */
function hairs(size = 128) {
  const h = new Uint8Array(size * size);
  let s = 7;
  const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  for (let i = 0; i < 2100; i++) {
    const cx = rnd() * size;
    const cy = rnd() * size;
    const top = 110 + rnd() * 145;
    const w = 1.15 + rnd() * 0.85;
    const l = 3.5 + rnd() * 4.5;
    const lean = (rnd() - 0.5) * 0.6;
    for (let y = -8; y <= 8; y++) for (let x = -5; x <= 5; x++) {
      const d = Math.hypot((x - y * lean) / w, y / l);
      if (d >= 1) continue;
      const o = ((Math.floor(cy + y) + size) % size) * size + ((Math.floor(cx + x) + size) % size);
      h[o] = Math.max(h[o], top * (1 - d * d * 0.85));
    }
  }
  const t = new THREE.DataTexture(h, size, size, THREE.RedFormat, THREE.UnsignedByteType);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}
let MAT = null;
/** What every goat is drawn in. It's never thrown away: whoever tidies a room up can call dispose() all day. */
export function goatMaterial() {
  if (MAT) return MAT;
  const noise = hairs();
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1, envMapIntensity: 0.7 });
  surface(m, null, { rim: 1.6 }); // (the light behind it catches in its coat)
  m.userData.shared = true;
  m.userData.noise = noise;
  m.onBeforeCompile = (s) => {
    s.uniforms.uHairs = { value: noise };
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>
attribute float shell;
attribute vec3 fur;
attribute vec3 tip;
varying vec4 vFur;
varying float vShell;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
float hairLen = length(tip);
vFur = vec4(fur, hairLen);
vShell = shell;
transformed += tip * shell;
transformed.y -= hairLen * 0.35 * shell * shell;`)
      // (no hair here: this shell's got nothing to draw)
      .replace('#include <project_vertex>', `#include <project_vertex>
if (shell > 0.0 && hairLen < 0.0001) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
uniform sampler2D uHairs;
varying vec4 vFur;
varying float vShell;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
if (vFur.w > 0.0015) {
  float hairTop = texture2D(uHairs, vFur.xy).r * (0.62 + 0.6 * texture2D(uHairs, vFur.xy * 0.23 + 0.4).r);
  if (vShell > 0.0 && hairTop < vShell * 0.8) discard;
  float deep = min(1.0, vFur.w * 45.0);
  diffuseColor.rgb *= mix(1.0, vShell > 0.0 ? 0.62 + 0.55 * vShell : 0.5 + 0.4 * hairTop, deep);
} else if (vShell > 0.0) discard;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vFur.z > 1.0 ? vFur.z - 1.0 : vFur.z;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vFur.z > 1.0 ? 1.0 : 0.0;');
  };
  m.customProgramCacheKey = () => 'goat';
  m.dispose = () => {};
  return (MAT = m);
}
// the shells, in the order they're missed the most: the first few of them always make a whole coat
const SHELLS = new Float32Array([0, 0.5, 0.95, 0.25, 0.72, 0.38, 0.12, 0.84, 0.6, 0.31, 0.44, 0.66, 0.19, 0.78]);
const _v = new THREE.Vector3();
const _w = new THREE.Vector3();
/** How many shells a goat gets, from how far off it is in lengths of goat. */
function dressForDistance(renderer, scene, camera) {
  const e = this.matrixWorld.elements;
  _v.setFromMatrixPosition(this.matrixWorld);
  const d = _v.distanceTo(_w.setFromMatrixPosition(camera.matrixWorld));
  // (its size in the world, and the world's in the camera's: a room of the casino's drawn bigger than it's built)
  const size = Math.hypot(e[0], e[1], e[2]) * Math.hypot(...camera.matrixWorldInverse.elements.slice(0, 3));
  const far = (d * Math.hypot(...camera.matrixWorldInverse.elements.slice(0, 3))) / (size || 1);
  this.geometry.instanceCount = far < 2.4 ? 14 : far < 4.5 ? 9 : far < 7 ? 6 : far < 14 ? 4 : 2;
}
function justTheGoat() {
  this.geometry.instanceCount = 1; // (a hair's shadow is nobody's business)
}

// ---------- 🎨 breeds ----------
const lin = (hex) => {
  const c = new THREE.Color(hex);
  return [c.r, c.g, c.b];
};
const blend = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
// lumpy noise: smooth, -1…1 or so, the same for the same goat
const lumps3 = (x, y, z, s) => Math.sin(x * 7.1 + s) * Math.cos(y * 8.3 - s * 1.7) + 0.6 * Math.sin(z * 11 + x * 9.7 + s * 2.3) * Math.cos(y * 5.1 + s);
const hash = (s) => {
  let h = 2166136261;
  for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return (h >>> 0) / 4294967296;
};
/** What kind of goat a coat makes: its points, its ears, its horns, its beard. */
function breedOf(coat, seed) {
  const base = lin(coat);
  const lum = base[0] * 0.3 + base[1] * 0.59 + base[2] * 0.11;
  const warm = base[0] - base[2];
  const black = [0.018, 0.015, 0.014];
  const white = [0.8, 0.76, 0.68];
  const pink = [0.55, 0.3, 0.26];
  const markings = Math.floor(seed * 4); // 0, 1: none to speak of; 2: a white belt; 3: patches
  if (lum > 0.6) return { base, legs: blend(base, [0.6, 0.48, 0.34], 0.35), muzzle: pink, belly: base, stripe: null, face: null, ears: 'up', horns: 0.8, horn: [0.42, 0.34, 0.24], beard: 1.35, patch: markings === 3 ? [0.32, 0.17, 0.08] : null, belt: null }; // cream, a Saanen
  if (lum < 0.06) return { base, legs: markings < 2 ? white : base, muzzle: markings < 2 ? white : [0.05, 0.04, 0.04], belly: blend(base, [0.12, 0.09, 0.07], 0.5), stripe: null, face: white, ears: 'up', horns: 1.15, horn: [0.13, 0.11, 0.1], beard: 1, patch: markings === 3 ? white : null, belt: markings === 2 ? white : null }; // black, white socks
  if (warm > 0.3) return { base, legs: blend(base, white, 0.55), muzzle: [0.3, 0.17, 0.12], belly: blend(base, white, 0.75), stripe: blend(base, [0.2, 0.08, 0.03], 0.55), face: null, ears: 'down', horns: 0.7, horn: [0.3, 0.23, 0.16], beard: 0.7, patch: markings >= 2 ? white : null, belt: null }; // tan, long ears: a Nubian
  if (warm > 0.09) return { base, legs: black, muzzle: black, belly: blend(base, black, 0.7), stripe: black, face: black, ears: 'up', horns: 1.3, horn: [0.2, 0.16, 0.12], beard: 1.1, patch: null, belt: markings === 2 ? white : null }; // brown with black points, an Alpine
  return { base, legs: blend(base, black, 0.8), muzzle: blend(base, white, 0.6), belly: blend(base, [0.2, 0.18, 0.17], 0.5), stripe: blend(base, black, 0.7), face: blend(base, black, 0.45), ears: 'out', horns: 0.95, horn: [0.22, 0.2, 0.18], beard: 1.2, patch: markings === 3 ? white : null, belt: null }; // grey, a pygmy with opinions
}
/** The colour of the coat at a point. */
function coatAt(b, seed, x, y, z, ny, isHead) {
  let c = b.base;
  const az = Math.abs(z);
  if (isHead) {
    // the face: dark (or white) bands from the eyes to the mouth, or a blaze; a muzzle of its own
    if (b.face) {
      const light = b.face[0] > 0.5;
      const band = light ? smooth(0.026, 0.012, az) * smooth(0.5, 0.58, x) : smooth(0.02, 0.034, az) * smooth(0.5, 0.56, x) * smooth(0.98, 1.02, y + (0.7 - x) * 0.4);
      c = blend(c, b.face, band * 0.95);
    }
    c = blend(c, b.muzzle, smooth(0.655, 0.695, x - (y - 0.95) * 0.35) * 0.9);
  } else {
    c = blend(b.belly, c, smooth(0.5, 0.6, y + lumps3(x, 0, z, seed * 9) * 0.02));
    if (b.stripe) c = blend(c, b.stripe, smooth(0.03, 0.012, az) * smooth(0.6, 0.9, ny) * smooth(0.36, 0.3, x));
    if (y < 0.52 && az > 0.04) c = blend(b.legs, c, smooth(0.24, 0.4, y + lumps3(x * 3, 0, z * 2, seed * 5) * 0.02));
    if (b.belt) c = blend(c, b.belt, smooth(0.02, -0.01, Math.abs(x + 0.03 + lumps3(0, y, z, seed) * 0.02) - 0.11));
  }
  if (b.patch) c = blend(c, b.patch, smooth(0.25, 0.4, lumps3(x * 1.1, y * 1.2, z * 0.9, 3 + seed * 40)));
  const k = 1 + lumps3(x * 4, y * 4, z * 4, seed * 7) * 0.07;
  return [c[0] * k, c[1] * k, c[2] * k];
}

// ---------- 🐐 the rest of it ----------
const M4 = (x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) =>
  new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
const furTip = (len, comb) => (t, n) => {
  const c = unit(plus(comb, n, -dot(comb, n)));
  return [0, 1, 2].map((k) => n[k] * len * 0.5 + c[k] * len * 0.85);
};

function headgear(S, b) {
  for (const s of [-1, 1]) {
    // horns: ridged, swept back and apart
    const rings = [];
    const len = 0.19 * b.horns;
    const N = 17;
    for (let i = 0; i <= N; i++) {
      const u = i / N;
      const a = 1.25 + u * 1.25 * b.horns; // (up, then over backwards)
      const c = i ? plus(rings[i - 1].c, [Math.cos(a) * (len / N), Math.sin(a) * (len / N), s * (0.1 + u * 0.5) * (len / N)]) : [0.512, 1.1, s * 0.026];
      const along = unit([Math.cos(a), Math.sin(a), s * (0.1 + u * 0.5)]);
      const side = unit(cross(along, [0, 0, 1]));
      const out = cross(along, side);
      const fat = 0.0185 * (1 - u * 0.86) * (0.75 + 0.25 * b.horns) * (1 + (i % 2 ? 0.1 : -0.02) * (1 - u));
      rings.push({ c, a: side.map((x) => x * fat * 1.25), b: out.map((x) => x * fat * 0.85), w: J.head, col: b.horn.map((x) => x * (i % 2 ? 1.12 : 0.8) * (1.15 - u * 0.5)) });
    }
    S.loft(rings, 8, 0.5);
    // ears: a leaf each, pink inside
    const ear = J[s < 0 ? 'earL' : 'earR'];
    const [L0, dir, wide] = b.ears === 'down' ? [0.19, unit([0.12, -1, s * 0.36]), 0.034] : b.ears === 'out' ? [0.115, unit([-0.12, 0.08, s]), 0.026] : [0.125, unit([-0.1, 0.42, s]), 0.025];
    const front = unit(cross(cross(dir, [1, 0.25, 0]), dir));
    const up = cross(dir, front); // (dir = front × up)
    const leaf = [];
    for (let i = 0; i <= 7; i++) {
      const u = i / 7;
      const w = wide * Math.sin(Math.PI * Math.min(0.97, 0.16 + u * 0.82)) ** 0.8;
      const c = plus([0.5, 1.078, s * 0.045], dir, L0 * u);
      const droop = b.ears === 'down' ? 0 : 0.03 * u * u;
      leaf.push({ c: [c[0], c[1] - droop, c[2]], a: up.map((x) => x * w), b: front.map((x) => -x * 0.0065 * (1.2 - u)), w: ear, tip: furTip(0.007, dir),
        col: (t) => blend(b.stripe && u > 0.6 ? b.stripe : b.base, [0.5, 0.26, 0.22], smooth(-0.5, -0.95, Math.sin(t)) * 0.8) });
    }
    S.loft(leaf, 10, 0.8);
    // eyes, sideways, judging you: amber, with the letterbox slot
    const eye = [0.584, 1.042, s * 0.042];
    const look = unit([0.34, 0.03, s]);
    S.add(new THREE.SphereGeometry(0.0168, 16, 12), M4(...eye), b.base[0] < 0.1 ? [0.75, 0.4, 0.05] : [0.7, 0.45, 0.12], 0.12, J.head);
    const turn = new THREE.Matrix4().makeBasis(new THREE.Vector3(...unit(cross([0, 1, 0], look))), new THREE.Vector3(...unit(cross(look, cross([0, 1, 0], look)))), new THREE.Vector3(...look));
    const slot = new THREE.SphereGeometry(1, 10, 6);
    S.add(slot, turn.clone().setPosition(...plus(eye, look, 0.0118)).multiply(new THREE.Matrix4().makeScale(0.0105, 0.0042, 0.0058)), [0.004, 0.003, 0.003], 0.08, J.head);
    // its lids: half shut, always
    S.add(new THREE.SphereGeometry(0.0186, 14, 5, 0, Math.PI * 2, 0, 1.2), turn.clone().setPosition(...eye).multiply(M4(0, 0, 0, -0.12)), b.base.map((x) => x * 0.5), 0.8, J.head);
    // nostrils
    S.add(new THREE.SphereGeometry(1, 8, 6), M4(0.7355, 0.9525, s * 0.0135, 0, s * 0.5, -0.7, 0.0075, 0.0038, 0.0055), [0.02, 0.008, 0.008], 0.35, J.head);
    // hooves: two toes apiece
    for (const [leg, x] of [['f4', 0.213], ['h4', -0.286]]) {
      for (const toe of [-1, 1]) {
        const z = s * 0.095 + toe * 0.0145;
        const ring = (cx, cy, lx, lz) => ({ c: [cx, cy, z], a: [0, 0, lz], b: [lx, 0, 0], w: J[leg + (s < 0 ? 'L' : 'R')], col: [0.045, 0.034, 0.028] });
        S.loft([ring(x - 0.004, 0.058, 0.017, 0.0105), ring(x + 0.002, 0.045, 0.0235, 0.0135), ring(x + 0.01, 0.003, 0.031, 0.0145), ring(x + 0.01, 0, 0.029, 0.013)], 10, 0.42);
      }
    }
  }
  // the mouth: a line you can't argue with, all the way round
  const lips = [];
  for (let i = 0; i <= 22; i++) {
    const t = mix(-1, 1, i / 22);
    const z = Math.sin(t * 1.5);
    const x = mix(0.632, 0.7, Math.min(1, (1 - Math.abs(t)) * 2.2));
    const p = cast(SKULL, [x, 0.9235 + (0.72 - x) * 0.36 + smooth(0.75, 1, Math.abs(t)) * 0.004, 0], unit([Math.cos(t * 1.5) * smooth(1, 0.55, Math.abs(t)), 0, z]));
    lips.push({ c: plus(p, unit(sub(p, [x, p[1], 0])), 0.0012), w: [[J.head, 0.5], [J.jaw, 0.5]], col: [0.03, 0.013, 0.012] });
  }
  lips.forEach((R, i) => {
    const d = unit(sub(lips[Math.min(22, i + 1)].c, lips[Math.max(0, i - 1)].c));
    const u = unit(cross([0, 1, 0], d));
    R.a = u.map((v) => v * 0.0016);
    R.b = cross(d, u).map((v) => v * 0.0019);
  });
  S.loft(lips, 5, 0.6);
  // the beard: a dozen locks of it, no two the same
  const locks = 13;
  for (let k = 0; k < locks; k++) {
    const a = k * 2.4;
    const out = Math.sqrt(k / locks);
    const [ox, oz] = [Math.cos(a) * out, Math.sin(a) * out];
    const l = (0.07 + 0.055 * (1 - out * 0.7) + 0.012 * Math.sin(k * 5)) * b.beard;
    const B = [];
    for (let i = 0; i <= 5; i++) {
      const u = i / 5;
      const f = 0.0075 * (1 - u ** 1.5 * 0.92);
      B.push({ c: [0.672 + ox * 0.013 * (1 - u * 0.3) - u * u * 0.024 - Math.sin(u * 5 + k) * 0.002, 0.914 + ox * 0.004 - u * l, oz * 0.0105 * (1 + u * 0.35 * Math.sin(k * 3)) + Math.sin(u * 4 + k * 2) * 0.0025], a: [0, 0, f * 0.8], b: [f, 0, 0], w: J.beard, col: blend(b.base, b.base[0] < 0.1 ? [0.06, 0.05, 0.05] : b.stripe || [0.7, 0.66, 0.6], 0.5).map((x) => x * (0.62 + 0.4 * ((k * 0.37) % 1) + u * 0.2)) });
    }
    S.loft(B, 6, 0.8);
  }

  // and the tail: up, always up
  const T = [];
  const col = b.stripe || b.base;
  for (let i = 0; i <= 5; i++) {
    const u = i / 5;
    const f = 0.021 * Math.sin(Math.PI * (0.28 + u * 0.68)) + 0.003;
    const d = unit([-0.62 + u * 0.2, 0.78, 0]);
    T.push({ c: [-0.415 - u * 0.055, 0.795 + u * 0.095, 0], a: [0, 0, f * 1.15], b: [d[1] * f, -d[0] * f, 0].map((x) => x), w: J.tail, col: blend(col, b.belly, 0.3), tip: furTip(0.026, [-0.5, 0.75, 0]) });
  }
  for (const r of T) r.b = r.b.map((x) => -x); // (the right way out)
  S.loft(T, 8, 0.85);
}

/** From the point c, straight out along d: where the skin is. */
function cast(lumps, c, d, max = 0.4) {
  let t = 0;
  for (let i = 0; i < 40 && t < max; i++) {
    const e = dist(lumps, c[0] + d[0] * t, c[1] + d[1] * t, c[2] + d[2] * t);
    if (e > -0.0008) break;
    t += Math.max(0.001, -e * 0.9);
  }
  return plus(c, d, t);
}
const _si = new Uint8Array(4);
const _sw = new Float32Array(4);
const hangOn = (lumps, p) => {
  hang(lumps, p[0], p[1], p[2], _si, _sw, 0);
  return [0, 1, 2, 3].map((k) => [_si[k], _sw[k]]);
};
/** A strap round it: middle c, square to `along`, `wide` along it, standing `off` out from the skin. */
function strap(S, lumps, c, along, wide, off, col, r, w = null, seg = 26) {
  const u = unit(cross(along, [0, 0, 1]));
  const v = [0, 0, 1];
  const P = [[], []];
  const N = [[], []];
  for (const [i, k] of [[0, -0.5], [1, 0.5]]) {
    for (let j = 0; j <= seg; j++) {
      const t = (j / seg) * Math.PI * 2;
      const d = plus(u.map((x) => x * Math.cos(t)), v, Math.sin(t));
      P[i].push(plus(cast(lumps, plus(c, along, k * wide), d), d, off));
      N[i].push(d);
    }
  }
  S.sheet(P, N, 0.004, () => col, r, (i, j, p) => w ?? hangOn(lumps, p));
}

/** The racing cloth and its number, embroidered on both flanks, the girth, and the head collar. */
function silks(S, colour, number) {
  const c = lin(colour);
  const trim = c[0] + c[1] + c[2] > 1.9 ? [0.62, 0.02, 0.06] : [0.88, 0.86, 0.8];
  const X0 = -0.165;
  const X1 = 0.135;
  const DOWN = 2.02; // (how far round it comes: radians from the backbone)
  // the cloth over the back at x, t radians round (+: its right side), `off` clear of the hair
  const on = (x, t, off) => {
    const d = [0, Math.cos(t), Math.sin(t)];
    const flare = smooth(1.3, DOWN, Math.abs(t)) * 0.014;
    const p = cast(TRUNK, [x, 0.665, 0], d);
    grad(TRUNK, ...p);
    return [plus(p, _g, off + flare), [..._g]];
  };
  // (a line of points either side of the braid round its edge, so that's a clean line)
  const us = [0, 0.07, 0.085, 0.24, 0.42, 0.58, 0.76, 0.915, 0.93, 1];
  const vs = [0, 0.035, 0.042, ...Array.from({ length: 21 }, (_, j) => mix(0.08, 0.92, j / 20)), 0.958, 0.965, 1];
  const ni = us.length;
  const nj = vs.length;
  const P = [];
  const N = [];
  for (let i = 0; i < ni; i++) {
    const row = Array.from({ length: nj }, (_, j) => on(mix(X0, X1, us[i]), mix(-DOWN, DOWN, vs[j]), 0.021));
    P.push(row.map((r) => r[0]));
    N.push(row.map((r) => r[1]));
  }
  const edge = (i, j) => us[i] < 0.08 || us[i] > 0.92 || vs[j] < 0.04 || vs[j] > 0.96;
  S.sheet(P, N, 0.007, (i, j) => (edge(i, j) ? trim : c), 0.5, (i, j, p) => hangOn(TRUNK, p));
  // the number: thick black thread, the right way round on either side
  const size = 0.135;
  for (const s of [-1, 1]) {
    for (const line of strokes(number, size, 0.2)) {
      const l = [];
      line.forEach((p, i) => {
        if (i) for (let k = 1; k < 3; k++) l.push([mix(line[i - 1][0], p[0], k / 3), mix(line[i - 1][1], p[1], k / 3)]);
        l.push(p);
      });
      const W = 0.0135;
      const rows = l.map((p, i) => {
        const a = l[Math.max(0, i - 1)];
        const b = l[Math.min(l.length - 1, i + 1)];
        const d = unit([b[0] - a[0], b[1] - a[1], 0]);
        return [-1, 0, 1].map((k) => {
          const x = p[0] + d[1] * W * k + d[0] * (i ? (i === l.length - 1 ? W * 0.9 : 0) : -W * 0.9);
          const y = p[1] - d[0] * W * k + d[1] * (i ? (i === l.length - 1 ? W * 0.9 : 0) : -W * 0.9);
          return on(-0.015 + s * x, s * (1.36 - y / 0.17), 0.0275);
        });
      });
      S.sheet(rows.map((r) => r.map((q) => q[0])), rows.map((r) => r.map((q) => q[1])), 0.006, () => [0.012, 0.012, 0.016], 0.55, (i, j, p) => hangOn(TRUNK, p));
    }
  }
  strap(S, TRUNK, [0.075, 0.665, 0], [1, 0, 0], 0.036, 0.013, trim, 0.6);
  const leather = [0.12, 0.035, 0.02];
  strap(S, SKULL, [0.645, 0.965, 0], unit([0.8, -0.55, 0]), 0.013, 0.005, leather, 0.45, J.head, 20);
  strap(S, SKULL, [0.515, 1.045, 0], unit([0.86, 0.5, 0]), 0.012, 0.0135, leather, 0.45, J.head, 20);
}

const GOLD = [0.83, 0.55, 0.16];
function dressUp(S, id) {
  // on top of its head, just in front of the horns, tipped forward a touch
  const hat = (m) => M4(0.547, 1.112, 0, 0, 0, -0.32).multiply(m);
  if (id === 'party') {
    S.add(new THREE.CylinderGeometry(0.0015, 0.047, 0.165, 20, 6), hat(M4(0, 0.079, 0)), [0.9, 0.09, 0.3], 0.4, J.head);
    for (const [y, r, c] of [[0.02, 0.0425, [0.95, 0.62, 0.04]], [0.066, 0.0295, [0.05, 0.55, 0.8]], [0.11, 0.0165, [0.95, 0.62, 0.04]]]) S.add(new THREE.TorusGeometry(r, 0.0042, 6, 20), hat(M4(0, y, 0, Math.PI / 2)), c, 0.4, J.head);
    for (let i = 0; i < 16; i++) {
      // (the pompom: a handful of paper strips)
      const a = i * 2.4;
      const y = 1 - (i / 15) * 1.7;
      const q = Math.sqrt(Math.max(0, 1 - y * y));
      S.add(new THREE.ConeGeometry(0.005, 0.026, 4), hat(new THREE.Matrix4().compose(new THREE.Vector3(Math.cos(a) * q * 0.011, 0.163 + y * 0.011, Math.sin(a) * q * 0.011), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(Math.cos(a) * q, y, Math.sin(a) * q).normalize()), new THREE.Vector3(1, 1, 1))), [0.95, 0.75, 0.1], 0.5, J.head);
    }
  } else if (id === 'tophat') {
    const felt = [0.012, 0.012, 0.015];
    const P = [[0, 0.004], [0.052, 0.004], [0.078, 0.0085], [0.0805, 0.0125], [0.078, 0.014], [0.053, 0.0095], [0.047, 0.02], [0.0465, 0.07], [0.051, 0.112], [0.05, 0.1155], [0, 0.117]].map((p) => new THREE.Vector2(...p));
    S.add(new THREE.LatheGeometry(P, 26), hat(M4(0, 0, 0)), felt, 0.32, J.head);
    S.add(new THREE.CylinderGeometry(0.0482, 0.0486, 0.022, 26, 1, true), hat(M4(0, 0.026, 0)), [0.5, 0.012, 0.03], 0.35, J.head);
  } else if (id === 'crown') {
    const at = (m) => M4(0.522, 1.107, 0, 0, 0, -0.16).multiply(m);
    S.add(new THREE.CylinderGeometry(0.0665, 0.061, 0.034, 28, 1, true), at(M4(0, 0.017, 0)), GOLD, 1.22, J.head);
    S.add(new THREE.CylinderGeometry(0.0625, 0.058, 0.034, 28, 1, true).scale(-1, 1, 1), at(M4(0, 0.017, 0)), [0.4, 0.01, 0.03], 0.8, J.head);
    for (const y of [0.002, 0.032]) S.add(new THREE.TorusGeometry(y > 0.01 ? 0.0655 : 0.061, 0.0036, 6, 28), at(M4(0, y, 0, Math.PI / 2)), GOLD, 1.18, J.head);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.2;
      const [x, z] = [Math.cos(a), Math.sin(a)];
      S.add(new THREE.ConeGeometry(0.0125, 0.034, 5), at(M4(x * 0.0655, 0.048, z * 0.0655)), GOLD, 1.2, J.head);
      S.add(new THREE.SphereGeometry(0.0055, 8, 6), at(M4(x * 0.0655, 0.068, z * 0.0655)), GOLD, 1.15, J.head);
      S.add(new THREE.OctahedronGeometry(0.0062), at(M4(x * 0.0655, 0.017, z * 0.0655)), i % 2 ? [0.7, 0.01, 0.04] : [0.02, 0.12, 0.6], 0.08, J.head);
    }
  } else if (id === 'shades') {
    const dark = [0.008, 0.008, 0.011];
    for (const s of [-1, 1]) {
      const look = unit([0.4, 0.1, s]);
      const x = unit(cross([0, 1, 0], look));
      const m = new THREE.Matrix4().makeBasis(new THREE.Vector3(...x), new THREE.Vector3(...cross(look, x)), new THREE.Vector3(...look)).setPosition(...plus([0.583, 1.041, s * 0.0415], look, 0.0205));
      S.add(new THREE.SphereGeometry(1, 16, 10), m.clone().multiply(new THREE.Matrix4().makeScale(0.031, 0.0225, 0.005)), dark, 0.06, J.head);
      S.add(new THREE.TorusGeometry(1, 0.1, 6, 22), m.clone().multiply(new THREE.Matrix4().makeScale(0.031, 0.0225, 0.022)), GOLD, 1.2, J.head);
      // an arm back to the ear, and half the bridge
      for (const [p, q] of [[[0.56, 1.05, s * 0.063], [0.5, 1.075, s * 0.066]], [[0.606, 1.055, s * 0.05], [0.625, 1.073, 0]]]) {
        const d = sub(q, p);
        const l = Math.hypot(...d);
        S.add(new THREE.CylinderGeometry(0.0028, 0.0028, l, 6), new THREE.Matrix4().compose(new THREE.Vector3(...plus(p, d, 0.5)), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...unit(d))), new THREE.Vector3(1, 1, 1)), GOLD, 1.2, J.head);
      }
    }
  } else if (id === 'bell') {
    strap(S, TRUNK, [0.405, 0.93, 0], unit([0.65, 0.76, 0]), 0.022, 0.02, [0.45, 0.012, 0.03], 0.5, [[J.neck2, 0.7], [J.neck1, 0.3]]);
    const P = [[0.004, 0], [0.013, -0.004], [0.0175, -0.016], [0.0205, -0.036], [0.028, -0.047], [0.0285, -0.05], [0.0255, -0.049], [0.017, -0.034], [0.012, -0.01], [0, -0.008]].map((p) => new THREE.Vector2(...p)).reverse();
    S.add(new THREE.LatheGeometry(P, 18), M4(0.474, 0.868, 0), GOLD, 1.2, J.bell);
    S.add(new THREE.TorusGeometry(0.007, 0.0022, 6, 12), M4(0.474, 0.873, 0), GOLD, 1.25, J.bell);
    S.add(new THREE.SphereGeometry(0.0075, 8, 6), M4(0.474, 0.817, 0), GOLD, 1.3, J.bell);
  } else if (id === 'cape') {
    const P = [];
    const N = [];
    const us = [0, 0.09, 0.18, 0.27, 0.36, 0.45, 0.54, 0.63, 0.72, 0.81, 0.89, 0.935, 0.945, 1];
    const vs = [0, 0.03, 0.036, ...Array.from({ length: 11 }, (_, j) => mix(0.1, 0.9, j / 10)), 0.964, 0.97, 1];
    for (const u of us) {
      const x = 0.235 - u * 0.66;
      const wide = mix(0.75, 1.28, smooth(0, 0.5, u));
      const row = [];
      const nr = [];
      for (const v of vs) {
        const t = mix(-wide, wide, v);
        const d = [0, Math.cos(t), Math.sin(t)];
        const p = cast(TRUNK, [Math.max(-0.3, x), 0.68, 0], d);
        const fold = Math.cos(v * 25) * 0.007 * u;
        row.push([x, p[1] + (0.035 + fold) * d[1] + smooth(0.75, 1, u) * 0.01, p[2] + (0.035 + fold) * d[2]]);
        nr.push(d);
      }
      P.push(row);
      N.push(nr);
    }
    const red = [0.55, 0.008, 0.035];
    S.sheet(P, N, 0.005, (i, j) => (vs[j] < 0.034 || vs[j] > 0.966 || us[i] > 0.94 ? [0.8, 0.5, 0.1] : red), 0.55, (i) => {
      const u = us[i];
      const b = smooth(0.12, 0.45, u);
      const c = smooth(0.45, 0.95, u);
      return [[J.chest, 1 - b], [J.cape1, b * (1 - c)], [J.cape2, b * c]];
    });
    strap(S, TRUNK, [0.29, 0.79, 0], unit([0.6, 0.8, 0]), 0.018, 0.024, GOLD, 0.5, [[J.neck1, 0.6], [J.chest, 0.4]]);
  }
}

/**
 * A goat, facing +x, standing on y = 0, about a metre to the top of its horns.
 * coat: any colour (it decides what breed it is, too); wear: a WEAR id; saddle: its silks' colour, and
 * the number on them; cape: a cape on top of whatever it's wearing (🃏 Stampede); name: two goats of a coat with different names aren't marked the same.
 * @returns { root, mesh, bones, … } for animateGoat()
 */
export function buildGoat({ coat = '#f2ede0', wear = null, cape = false, saddle = null, number = 0, name = '' } = {}) {
  for (const it = modelBody(); !CORE && !it.next().done; ); // (nobody warmed it up: all in one go)
  const seed = hash(name || coat);
  const b = breedOf(coat, seed);
  const S = new Sew();
  headgear(S, b);
  if (saddle) silks(S, saddle, number || 1);
  if (wear) dressUp(S, wear);
  if (cape && wear !== 'cape') dressUp(S, 'cape');
  const C = CORE;
  const n = C.n + S.n;
  const both = (T, a, c, size, norm) => {
    const out = new T(n * size);
    out.set(a);
    out.set(c, C.n * size);
    return new THREE.BufferAttribute(out, size, norm);
  };
  const col = new Float32Array(C.n * 3);
  for (let i = 0; i < C.n; i++) col.set(coatAt(b, seed, C.pos[i * 3], C.pos[i * 3 + 1], C.pos[i * 3 + 2], C.nor[i * 3 + 1], C.part[i]), i * 3);
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', both(Float32Array, C.pos, S.pos, 3));
  g.setAttribute('normal', both(Float32Array, C.nor, S.nor, 3));
  g.setAttribute('color', both(Float32Array, col, S.col, 3));
  g.setAttribute('fur', both(Float32Array, C.fur, S.fur, 3));
  g.setAttribute('tip', both(Float32Array, C.tip, S.tip, 3));
  g.setAttribute('skinIndex', both(Uint8Array, C.si, S.si, 4));
  g.setAttribute('skinWeight', both(Float32Array, C.sw, S.sw, 4));
  g.setAttribute('shell', new THREE.InstancedBufferAttribute(SHELLS, 1));
  const idx = new Uint16Array(C.idx.length + S.idx.length);
  idx.set(C.idx);
  for (let i = 0; i < S.idx.length; i++) idx[C.idx.length + i] = S.idx[i] + C.n;
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.instanceCount = 4;
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0.1, 0.6, 0), 1.1);

  const root = new THREE.Group();
  const bones = BONES.map((d, i) => {
    const o = new THREE.Bone();
    o.position.set(...LOCAL[i]);
    return o;
  });
  BONES.forEach((d, i) => (d.parent < 0 ? root : bones[d.parent]).add(bones[i]));
  const mesh = new THREE.SkinnedMesh(g, goatMaterial());
  mesh.bind(new THREE.Skeleton(bones, INVERSE), new THREE.Matrix4());
  mesh.boundingSphere = g.boundingSphere.clone(); // (roomy: it's never cut off mid-leap)
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.onBeforeRender = dressForDistance;
  mesh.onBeforeShadow = justTheGoat;
  mesh.raycast = () => {};
  root.add(mesh);
  const goat = { root, mesh, bones, wear, saddle, P: new Float32Array(POSE), from: new Float32Array(POSE), pose: null, blend: 1, at: null, gait: seed };
  animateGoat(goat, 0, 'idle', 1, seed * 9);
  return goat;
}
/** A goat that's done for the day: its mesh and its bones (the material's everybody's). */
export function disposeGoat(g) {
  g.root.removeFromParent();
  g.mesh.geometry.dispose();
  g.mesh.skeleton.dispose();
}

// ---------- 🏃 how it moves ----------
// A pose is a turn for every bone (x, y, z), and where the body is on top of that (x, y, z)
const POSE = BONES.length * 3 + 3;
const LIFT = BONES.length * 3;
const N = new Float32Array(POSE);
const LEGS = [['f', 'L'], ['f', 'R'], ['h', 'L'], ['h', 'R']];
const JOINT = LEGS.map(([l, s]) => [1, 2, 3, 4].map((k) => J[l + k + s]));
const turn = (b, z, y = 0, x = 0) => {
  N[b * 3] += x;
  N[b * 3 + 1] += y;
  N[b * 3 + 2] += z;
};
/** One leg, by its joints (+: forward). */
const leg = (i, a, b, c, d) => {
  const j = JOINT[i];
  N[j[0] * 3 + 2] = a;
  N[j[1] * 3 + 2] = b;
  N[j[2] * 3 + 2] = c;
  N[j[3] * 3 + 2] = d;
};
/** A leg at u of its stride (0…1): on the ground for the first `down` of it, going back; then folded up and swung forward. */
function stride(i, u, down, reach, fold) {
  u -= Math.floor(u);
  const back = u < down;
  const k = back ? u / down : (u - down) / (1 - down);
  const swing = back ? mix(reach, -reach, k) : -reach * Math.cos(k * Math.PI);
  const f = back ? 0 : Math.sin(k * Math.PI) * fold;
  const late = back ? 0 : Math.sin(Math.min(1, k * 1.35) * Math.PI) * fold; // (the hoof comes up first)
  if (i < 2) leg(i, swing + f * 0.45, f * 0.35 - (back ? swing * 0.1 : 0), -late * 1.5, back ? -swing * 0.5 + 0.1 : -late * 0.9);
  else leg(i, swing * 0.85 + f * 0.6 + 0.04, -f * 0.95, f * 1.05 + swing * 0.2, back ? -swing * 0.5 : -late * 0.8);
}
/** How far the lowest hoof is off the floor (or through it), posed like this. */
function lowest() {
  const q = [J.body, J.chest, J.hip].map((b) => N[b * 3 + 2]);
  let low = 9;
  for (let i = 0; i < 4; i++) {
    const mid = i < 2 ? J.chest : J.hip;
    let a = q[0];
    let x = BONES[0].at[0];
    let y = BONES[0].at[1];
    const chain = [mid, ...JOINT[i]];
    for (let k = 0; k < chain.length; k++) {
      const [lx, ly] = LOCAL[chain[k]];
      x += lx * Math.cos(a) - ly * Math.sin(a);
      y += lx * Math.sin(a) + ly * Math.cos(a);
      a += N[chain[k] * 3 + 2];
    }
    // (the hoof: its toe and its heel)
    for (const hx of [0.05, -0.012]) low = Math.min(low, y + hx * Math.sin(a) - 0.1 * Math.cos(a));
  }
  return low;
}
const NECK = [J.neck1, J.neck2, J.head];
const neck = (a, b, c) => NECK.forEach((j, i) => (N[j * 3 + 2] = [a, b, c][i]));

/**
 * Animate a goat. pose: 'idle' | 'run' | 'trot' | 'eat' | 'sleep' | 'hop' | 'proud' | 'butt' | 'stumble'.
 * speed: how fast it's running (0…1). It eases from one pose into the next by itself.
 */
export function animateGoat(g, t, pose = 'idle', speed = 1, seed = 0) {
  const q = calm() ? 0.35 : 1;
  const dt = g.at === null ? 0 : clamp(t - g.at, 0, 0.1);
  g.at = t;
  if (pose !== g.pose) {
    g.from.set(g.P);
    g.blend = g.pose === null ? 1 : 0;
    g.slow = pose === 'sleep' || g.pose === 'sleep' ? 0.7 : 0.24;
    g.pose = pose;
  }
  g.blend = Math.min(1, g.blend + dt / (g.slow || 0.24));
  N.fill(0);
  const s = Math.sin;
  const breath = s(t * 2.1 + seed);
  const flick = Math.max(0, s(t * 1.3 + seed * 3) - 0.86) * 7; // (an ear, now and then)
  let floor = true;
  let up = 0;
  if (pose === 'run' || pose === 'trot') {
    const gallop = pose === 'run';
    g.gait += dt * (gallop ? 1.75 + 0.85 * speed : 1.6 + 0.5 * speed);
    const u = g.gait;
    const w = u * Math.PI * 2;
    if (gallop) {
      const r = 0.36 + 0.2 * speed;
      stride(2, u, 0.36, r, 1);
      stride(3, u + 0.11, 0.36, r, 1);
      stride(0, u + 0.46, 0.34, r, 1);
      stride(1, u + 0.58, 0.34, r, 1);
      // the back folds and unfolds, the head pumps against it
      const bend = s(w + 0.7);
      turn(J.body, s(w - 1.9) * 0.075 * q);
      turn(J.hip, bend * 0.15);
      turn(J.chest, -bend * 0.07);
      neck(-0.3 + s(w + 2.4) * 0.1 * q, 0.02 + s(w + 2.4) * 0.05, 0.2 - s(w + 2.4) * 0.08 * q);
      up = (0.5 + 0.5 * s(w - 2.6)) * 0.055 * q * speed;
    } else {
      const r = 0.3;
      stride(0, u, 0.5, r, 0.8);
      stride(3, u + 0.02, 0.5, r, 0.8);
      stride(1, u + 0.5, 0.5, r, 0.8);
      stride(2, u + 0.52, 0.5, r, 0.8);
      neck(-0.05 + s(w * 2) * 0.03 * q, 0, 0.05);
      up = Math.abs(s(w)) * 0.02 * q;
      turn(J.body, 0, 0, s(w) * 0.025);
    }
    turn(J.tail, 0.1 + s(w * 2) * 0.2, 0, s(w) * 0.3);
    for (const [j, k] of [[J.earL, -1], [J.earR, 1]]) turn(j, 0, k * (0.55 + s(w) * 0.12) * (gallop ? 1 : 0.5), k * s(w) * 0.2);
    turn(J.beard, -0.55 + s(w + 1) * 0.25);
    turn(J.jaw, gallop ? -0.1 - 0.05 * s(w) : 0);
    turn(J.bell, s(w) * 0.6, 0, s(w * 0.5) * 0.5);
    turn(J.cape1, -0.22 - s(w + 0.5) * 0.08 * q);
    turn(J.cape2, -0.14 - s(w - 0.6) * 0.16 * q);
  } else if (pose === 'eat') {
    const chew = s(t * 9 + seed);
    leg(0, 0.42, -0.02, 0, -0.26);
    leg(1, 0.0, 0.02, 0, 0.1);
    leg(2, -0.02, 0, 0.02, 0);
    leg(3, 0.05, -0.05, 0.02, 0);
    turn(J.chest, -0.13);
    neck(-1.36 + s(t * 1.1 + seed) * 0.03, -0.66, 1.12 + chew * 0.02);
    turn(J.neck1, 0, s(t * 0.8 + seed) * 0.1);
    turn(J.jaw, -0.1 + chew * 0.08, chew * 0.12);
    turn(J.beard, 0.9 + chew * 0.1);
    turn(J.tail, s(t * 8 + seed) * 0.12, 0, s(t * 9 + seed) * 0.5);
    for (const [j, k] of [[J.earL, -1], [J.earR, 1]]) turn(j, 0, 0, k * (0.2 + flick * 0.3));
    turn(J.bell, 1);
  } else if (pose === 'sleep') {
    // folded up underneath, chin on the straw
    floor = false;
    up = -0.415 + breath * 0.004;
    leg(0, 0.95, -2.35, -0.3, -0.5);
    leg(1, 0.85, -2.3, -0.35, -0.5);
    leg(2, 1.12, -1.3, 1.62, 0.1);
    leg(3, 1.05, -1.28, 1.6, 0.1);
    turn(J.chest, 0.03 + breath * 0.012);
    neck(-0.72, -0.32, 0.5 + breath * 0.012);
    turn(J.neck1, 0, 0.35);
    turn(J.neck2, 0, 0.3);
    turn(J.tail, -0.6);
    for (const [j, k] of [[J.earL, -1], [J.earR, 1]]) turn(j, 0, 0, k * (0.35 + flick * 0.4));
    turn(J.beard, 0.7);
  } else if (pose === 'hop') {
    const k = Math.abs(s(t * 6 + seed));
    const land = 1 - smooth(0, 0.35, k);
    up = k * 0.34 * q;
    turn(J.body, s(t * 6 + seed) * 0.14 * q);
    for (let i = 0; i < 4; i++) i < 2 ? leg(i, 0.5 * k + land * 0.12, 0.2 * k - land * 0.2, -1.3 * k, -0.5 * k) : leg(i, 0.35 * k + land * 0.2, -0.9 * k - land * 0.35, 0.8 * k + land * 0.2, -0.4 * k);
    neck(0.1, 0.06, 0.12);
    turn(J.jaw, -0.18 * k);
    turn(J.tail, 0, 0, s(t * 14) * 0.5);
    turn(J.cape1, -0.3 * k);
    turn(J.cape2, -0.35 * k);
    for (const [j, c] of [[J.earL, -1], [J.earR, 1]]) turn(j, 0, 0, -c * k * 0.5);
  } else if (pose === 'butt') {
    // head down, shoulders behind it
    leg(0, -0.42, 0.05, 0, 0.3);
    leg(1, 0.5, -0.1, 0, -0.35);
    leg(2, -0.5, 0.1, 0.12, 0.25);
    leg(3, -0.35, 0.1, 0.1, 0.15);
    turn(J.body, 0.02);
    turn(J.chest, -0.16);
    neck(-0.8, -0.55, -0.15);
    turn(J.tail, 0.35);
  } else if (pose === 'stumble') {
    // legs every which way, till it remembers how many it has
    const w = t * 13 + seed;
    leg(0, 0.45 + s(w) * 0.2, -0.3, -0.5 - s(w) * 0.4, 0.2);
    leg(1, -0.35 + s(w + 2) * 0.25, 0.1, -0.2, 0.2);
    leg(2, 0.4 + s(w + 1) * 0.2, -0.5, 0.35, 0);
    leg(3, -0.3 + s(w + 3) * 0.2, 0, 0.1, 0.1);
    turn(J.body, -0.17 + s(w * 0.7) * 0.07 * q, 0, s(w * 0.6) * 0.2 * q);
    neck(0.05 + s(w * 0.8) * 0.15 * q, 0.05, 0.1);
    turn(J.neck1, 0, s(w * 0.5) * 0.3);
    turn(J.jaw, -0.25);
    for (const [j, k] of [[J.earL, -1], [J.earR, 1]]) turn(j, 0, 0, -k * 0.5 * s(w));
  } else {
    const proud = pose === 'proud';
    // weight on this leg, then that one
    const shift = s(t * 0.37 + seed);
    leg(0, 0.03 + shift * 0.04, 0, 0, -0.03 - shift * 0.04);
    leg(1, -0.05 + shift * 0.03, 0, 0, 0.05 - shift * 0.03);
    leg(2, -0.04, 0, 0, 0.04);
    leg(3, 0.1 + shift * 0.03, -0.08, 0, -0.02);
    turn(J.chest, breath * 0.012);
    // looks about, chews, and now and then stares straight at you
    const look = Math.sin(t * 0.7 + seed) * 0.6 + Math.sin(t * 0.31 + seed * 2) * 0.35;
    const k = proud ? 0.3 : 0.75;
    neck(proud ? 0.2 : 0.02, proud ? 0.12 : 0.03, proud ? 0.02 : s(t * 0.5 + seed) * 0.05);
    turn(J.neck1, 0, look * 0.25 * k);
    turn(J.neck2, 0, look * 0.35 * k);
    turn(J.head, 0, look * 0.4 * k);
    const chewing = proud ? 0 : smooth(-0.2, 0.2, s(t * 0.45 + seed));
    turn(J.jaw, (-0.05 + s(t * 7 + seed) * 0.05) * chewing, s(t * 7 + seed + 1) * 0.12 * chewing);
    turn(J.tail, s(t * 8 + seed) * 0.08, 0, s(t * 8 + seed) * (proud ? 0.6 : 0.3));
    turn(J.beard, s(t * 1.7 + seed) * 0.06);
    turn(J.earL, 0, 0, -flick * 0.5);
    turn(J.earR, 0, 0, Math.max(0, s(t * 1.7 + seed * 5) - 0.86) * 3);
    turn(J.cape2, s(t * 1.6 + seed) * 0.03);
  }
  // hooves on the floor, whatever the legs are up to (bar when it's jumping)
  N[LIFT + 1] = up - (floor ? lowest() : 0);
  g.up = Math.max(0, up); // (how far off the ground it is: what's under it gets fainter)
  const k = smooth(0, 1, g.blend);
  for (let i = 0; i < POSE; i++) g.P[i] = k < 1 ? mix(g.from[i], N[i], k) : N[i];
  for (let i = 0; i < BONES.length; i++) g.bones[i].rotation.set(g.P[i * 3], g.P[i * 3 + 1], g.P[i * 3 + 2]);
  const [bx, by, bz] = LOCAL[0];
  g.bones[0].position.set(bx + g.P[LIFT], by + g.P[LIFT + 1], bz + g.P[LIFT + 2]);
}
