// 🔨 Woodcarving tools for scripts/carve-dragon-rush.mjs: turned, swept, cut and sculpted shapes, the
// light that gets into their corners, and the box they're shipped in. Plain node, nothing to install.

import { deflateSync } from 'node:zlib';

export const V = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  mul: (a, k) => [a[0] * k, a[1] * k, a[2] * k],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  len: (a) => Math.hypot(a[0], a[1], a[2]),
  norm: (a) => V.mul(a, 1 / (V.len(a) || 1)),
  mix: (a, b, t) => a.map((v, i) => v + (b[i] - v) * t),
};
export const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const step = (a, b, x) => ((x = clamp((x - a) / (b - a))), x * x * (3 - 2 * x));
const TAU = Math.PI * 2;
/** The same dice every time: the machine comes out identical however often it's carved. */
export function dice(seed) {
  return () => ((seed = (seed * 16807) % 2147483647), seed / 2147483647);
}

// ---------- placing: 3×4 matrices, as functions ----------
export const move = (x, y, z) => (p) => [p[0] + x, p[1] + y, p[2] + z];
export const size = (x, y = x, z = x) => (p) => [p[0] * x, p[1] * y, p[2] * z];
export const turn = (axis, a) => {
  const c = Math.cos(a);
  const s = Math.sin(a);
  const [i, j] = axis === 'x' ? [1, 2] : axis === 'y' ? [2, 0] : [0, 1];
  return (p) => {
    const q = [...p];
    q[i] = p[i] * c - p[j] * s;
    q[j] = p[i] * s + p[j] * c;
    return q;
  };
};
/** One after another: chain(a, b)(p) = b(a(p)). */
export const chain = (...fs) => (p) => fs.reduce((q, f) => f(q), p);

// ---------- shapes: { P: points, I: triangles (three indices each), UV?, N? } ----------
export const join = (...shapes) => {
  const out = { P: [], I: [] };
  for (const s of shapes.flat()) {
    const n = out.P.length;
    out.P.push(...s.P);
    out.I.push(...s.I.map((i) => i + n));
  }
  return out;
};
export function place(s, f) {
  const P = s.P.map(f);
  // (a mirror turns it inside out: turn it back)
  const o = f([0, 0, 0]);
  const [x, y, z] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map((v) => V.sub(f(v), o));
  const flip = V.dot(V.cross(x, y), z) < 0;
  const I = flip ? s.I.map((_, i) => s.I[i - (i % 3) + [0, 2, 1][i % 3]]) : s.I;
  const out = { ...s, P, I };
  if (s.N) {
    const w = (n) => V.norm(V.add(V.add(V.mul(V.cross(y, z), n[0]), V.mul(V.cross(z, x), n[1])), V.mul(V.cross(x, y), n[2])));
    out.N = s.N.map((n) => (flip ? V.mul(w(n), -1) : w(n)));
  }
  return out;
}
/** Rings of points sewn into a skin. rings: [[p, …], …] all as long; shut: the rings are closed loops. */
export function skin(rings, { shut = true, loop = false, caps = false, uv = null } = {}) {
  const P = [];
  const UV = uv ? [] : null;
  const I = [];
  const m = rings[0].length;
  const w = shut && uv ? m + 1 : m; // (a picture going round needs its seam twice)
  rings.forEach((r, i) => {
    for (let j = 0; j < w; j++) {
      P.push(r[j % m]);
      UV?.push(uv(i, j / m));
    }
  });
  const R = rings.length;
  for (let i = 0; i < (loop ? R : R - 1); i++)
    for (let j = 0; j < (shut ? m : m - 1); j++) {
      const a = i * w + j;
      const b = i * w + (shut && !uv ? (j + 1) % m : j + 1);
      const c = ((i + 1) % R) * w + j;
      const d = c - a + b;
      I.push(a, b, d, a, d, c);
    }
  if (caps && !loop)
    for (const [i, flip] of [[0, 1], [R - 1, 0]]) {
      const n = P.length;
      const mid = V.mul(rings[i].reduce(V.add), 1 / m);
      P.push(mid, ...rings[i]);
      UV?.push(uv(i, 0), ...rings[i].map((_, j) => uv(i, j / m)));
      for (let j = 0; j < m; j++) flip ? I.push(n, n + 1 + ((j + 1) % m), n + 1 + j) : I.push(n, n + 1 + j, n + 1 + ((j + 1) % m));
    }
  return { P, I, ...(UV && { UV }) };
}
/** Turned on a lathe round y: profile [[r, y], …] from the bottom up. wave(a, i): the radius × that. */
export const lathe = (profile, n = 24, wave = null) =>
  skin(profile.map(([r, y], i) => Array.from({ length: n }, (_, j) => {
    const a = (j / n) * TAU;
    const k = r * (wave ? wave(a, i) : 1);
    return [Math.sin(a) * k, y, Math.cos(a) * k];
  })));
/** A section [[side, up], …] (anticlockwise, seen from the end) swept along points [{ p, up, k }]. */
export function sweep(path, section, { loop = false, caps = true, uv = null } = {}) {
  const n = path.length;
  let v = 0;
  const along = [];
  const rings = path.map((q, i) => {
    const a = path[loop ? (i + n - 1) % n : Math.max(0, i - 1)].p;
    const b = path[loop ? (i + 1) % n : Math.min(n - 1, i + 1)].p;
    const t = V.norm(V.sub(b, a));
    const s = V.norm(V.cross(q.up, t));
    const u = V.cross(t, s);
    if (i) v += V.len(V.sub(q.p, path[i - 1].p));
    along.push(v);
    const k = q.k ?? 1;
    const [kx, ky] = Array.isArray(k) ? k : [k, k];
    const sec = typeof section === 'function' ? section(i / (n - 1), i) : section;
    return sec.map(([x, y]) => V.add(q.p, V.add(V.mul(s, x * kx), V.mul(u, y * ky))));
  });
  return skin(rings, { loop, caps, uv: uv && ((i, u) => uv(along[i], u, along[n - 1])) });
}
export const circle = (r, n = 10) => Array.from({ length: n }, (_, i) => [Math.cos((i / n) * TAU) * r, Math.sin((i / n) * TAU) * r]);
/** A smooth line through points, n steps a stretch: [{ p, … }] with any other numbers in them blended too. */
export function curve(pts, n = 8) {
  const out = [];
  const at = (i) => pts[clamp(i, 0, pts.length - 1)];
  const cat = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
  for (let i = 0; i < pts.length - 1; i++)
    for (let k = 0; k < n + (i === pts.length - 2); k++) {
      const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
      out.push(b.map((_, j) => cat(a[j], b[j], c[j], d[j], k / n)));
    }
  return out;
}
/** A tapering horn, claw, whisker or lock of hair through points, thickest at the start. */
export function horn(pts, r, { n = 6, sides = 7, flat = 1, up = [0, 1, 0.01], tip = 0.04, belly = 0 } = {}) {
  const line = curve(pts, n);
  return sweep(
    line.map((p, i) => {
      const t = i / (line.length - 1);
      const k = r * Math.max(tip, (1 - t) ** 0.8 * (1 + belly * Math.sin(t * Math.PI)));
      return { p, up, k: [k, k * flat] };
    }),
    circle(1, sides)
  );
}
export function ball(r, n = 16, m = 10) {
  return lathe(Array.from({ length: m + 1 }, (_, i) => [Math.max(1e-4, Math.sin((i / m) * Math.PI)) * r, -Math.cos((i / m) * Math.PI) * r]), n);
}
/** A box with its edges rounded off. seg: how many steps round an edge. */
export function box(w, h, d, r = 0.03, seg = 2) {
  const H = [w / 2, h / 2, d / 2];
  r = Math.min(r, ...H);
  // (where to stop along an edge so that, pushed out from the inner box, it goes round in even steps)
  const line = (half) => {
    const q = Array.from({ length: seg + 1 }, (_, i) => half - r + r * Math.tan((i / seg) * (Math.PI / 4)));
    return [...[...q].reverse().map((v) => -v), ...q];
  };
  const out = [];
  for (let ax = 0; ax < 3; ax++)
    for (const s of [-1, 1]) {
      const [i, j] = [(ax + 1) % 3, (ax + 2) % 3];
      const A = line(H[i]);
      const B = line(H[j]);
      const rings = A.map((a) => B.map((b) => {
        // (out from the inner box, r in every direction: a rounded edge)
        const q = [0, 0, 0];
        q[ax] = s * H[ax];
        q[i] = a;
        q[j] = b;
        const c = q.map((v, k) => clamp(v, -(H[k] - r), H[k] - r));
        const e = V.sub(q, c);
        return V.add(c, V.mul(V.norm(e), r));
      }));
      const f = skin(rings, { shut: false });
      if (s > 0) f.I = f.I.map((_, k) => f.I[k - (k % 3) + [0, 2, 1][k % 3]]);
      out.push(f);
    }
  return join(out);
}
/** The outline of a rounded rectangle, anticlockwise from the right: [[x, y, nx, ny], …]. */
export function rounded(w, h, r, seg = 6) {
  const out = [];
  for (const [sx, sy, a0] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]])
    for (let i = 0; i <= seg; i++) {
      const a = (a0 + i / seg) * (Math.PI / 2);
      out.push([sx * (w / 2 - r) + Math.cos(a) * r, sy * (h / 2 - r) + Math.sin(a) * r, Math.cos(a), Math.sin(a)]);
    }
  return out;
}
/** A moulding round an outline: profile [[out, z], …]. fill: the last ring closed over into a panel. */
export function frame(outline, profile, fill = false) {
  const rings = profile.map(([o, z]) => outline.map(([x, y, nx, ny]) => [x + nx * o, y + ny * o, z]));
  const s = skin(rings);
  if (fill) {
    const n = s.P.length;
    const last = rings[rings.length - 1];
    s.P.push(V.mul(last.reduce(V.add), 1 / last.length), ...last);
    for (let j = 0; j < last.length; j++) s.I.push(n, n + 1 + j, n + 1 + ((j + 1) % last.length));
  }
  return s;
}

// ---------- sculpting: a shape given as how far any point is from its surface ----------
export const S = {
  ball: (c, r) => (p) => Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]) - r,
  egg: (c, r) => (p) => {
    const q = [0, 1, 2].map((i) => (p[i] - c[i]) / r[i]);
    const g = [0, 1, 2].map((i) => (p[i] - c[i]) / (r[i] * r[i]));
    const k0 = V.len(q);
    return (k0 * (k0 - 1)) / (V.len(g) || 1e-6);
  },
  box: (c, h, r) => (p) => {
    const q = [0, 1, 2].map((i) => Math.abs(p[i] - c[i]) - h[i] + r);
    return Math.hypot(Math.max(q[0], 0), Math.max(q[1], 0), Math.max(q[2], 0)) + Math.min(Math.max(...q), 0) - r;
  },
  rod: (a, b, ra, rb = ra) => (p) => {
    const d = V.sub(b, a);
    const t = clamp(V.dot(V.sub(p, a), d) / V.dot(d, d));
    return V.len(V.sub(p, V.add(a, V.mul(d, t)))) - (ra + (rb - ra) * t);
  },
  /** both sides at once */
  twin: (f) => (p) => f([p[0], p[1], Math.abs(p[2])]),
  melt: (k, ...fs) => (p) => fs.reduce((d, f) => {
    const e = f(p);
    const h = Math.max(k - Math.abs(d - e), 0) / k;
    return Math.min(d, e) - (h * h * k) / 4;
  }, 1e3),
  cut: (k, a, b) => (p) => {
    const d = a(p);
    const e = -b(p);
    const h = Math.max(k - Math.abs(d - e), 0) / k;
    return Math.max(d, e) + (h * h * k) / 4;
  },
};
/** The skin of a sculpture (surface nets), whittled down to about `tris` triangles. */
export function sculpt(f, [lo, hi], res, tris) {
  const n = [0, 1, 2].map((i) => Math.ceil((hi[i] - lo[i]) / res) + 2);
  const at = (i, j, k) => [lo[0] + (i - 0.5) * res, lo[1] + (j - 0.5) * res, lo[2] + (k - 0.5) * res];
  const id = (i, j, k) => i + n[0] * (j + n[1] * k);
  const F = new Float32Array(n[0] * n[1] * n[2]);
  for (let k = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++) F[id(i, j, k)] = f(at(i, j, k));
  const grad = (p, e = res * 0.35) => V.norm([0, 1, 2].map((a) => {
    const q = [...p];
    const r = [...p];
    q[a] += e;
    r[a] -= e;
    return f(q) - f(r);
  }));
  const P = [];
  const cell = new Int32Array(F.length).fill(-1);
  for (let k = 0; k < n[2] - 1; k++) for (let j = 0; j < n[1] - 1; j++) for (let i = 0; i < n[0] - 1; i++) {
    let c = 0;
    let s = [0, 0, 0];
    for (let a = 0; a < 3; a++) for (const u of [0, 1]) for (const v of [0, 1]) {
      const o = [0, 0, 0];
      o[(a + 1) % 3] = u;
      o[(a + 2) % 3] = v;
      const e = [...o];
      e[a] = 1;
      const d0 = F[id(i + o[0], j + o[1], k + o[2])];
      const d1 = F[id(i + e[0], j + e[1], k + e[2])];
      if (d0 < 0 === d1 < 0) continue;
      s = V.add(s, V.mix(at(i + o[0], j + o[1], k + o[2]), at(i + e[0], j + e[1], k + e[2]), d0 / (d0 - d1)));
      c++;
    }
    if (!c) continue;
    let p = V.mul(s, 1 / c);
    for (let t = 0; t < 2; t++) p = V.sub(p, V.mul(grad(p), clamp(f(p), -res, res)));
    cell[id(i, j, k)] = P.length;
    P.push(p);
  }
  const I = [];
  for (let k = 1; k < n[2] - 1; k++) for (let j = 1; j < n[1] - 1; j++) for (let i = 1; i < n[0] - 1; i++)
    for (let a = 0; a < 3; a++) {
      const o = [i, j, k];
      const e = [i, j, k];
      e[a]++;
      const d0 = F[id(...o)] < 0;
      if (d0 === F[id(...e)] < 0) continue;
      const q = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([u, v]) => {
        const c = [i, j, k];
        c[(a + 1) % 3] -= u;
        c[(a + 2) % 3] -= v;
        return cell[id(...c)];
      });
      if (!d0) q.reverse();
      I.push(q[0], q[1], q[2], q[0], q[2], q[3]);
    }
  const m = tris ? whittle({ P, I }, tris) : { P, I };
  m.N = m.P.map((p) => grad(p));
  return m;
}
/** Fewer triangles, the same shape: the edges that matter least go first (quadric error). */
export function whittle({ P, I }, want) {
  P = P.map((p) => [...p]);
  let T = [];
  for (let i = 0; i < I.length; i += 3) T.push([I[i], I[i + 1], I[i + 2]]);
  const Q = P.map(() => new Float64Array(10));
  for (const t of T) {
    const n = V.cross(V.sub(P[t[1]], P[t[0]]), V.sub(P[t[2]], P[t[0]]));
    const A = V.len(n);
    if (!A) continue;
    const [a, b, c] = V.mul(n, 1 / A);
    const d = -V.dot([a, b, c], P[t[0]]);
    const q = [a * a, a * b, a * c, a * d, b * b, b * c, b * d, c * c, c * d, d * d];
    for (const v of t) for (let i = 0; i < 10; i++) Q[v][i] += q[i] * A;
  }
  const err = (q, [x, y, z]) => q[0] * x * x + 2 * q[1] * x * y + 2 * q[2] * x * z + 2 * q[3] * x + q[4] * y * y + 2 * q[5] * y * z + 2 * q[6] * y + q[7] * z * z + 2 * q[8] * z + q[9];
  while (T.length > want) {
    const of = P.map(() => []);
    T.forEach((t, i) => t.forEach((v) => of[v].push(i)));
    const E = [];
    const seen = new Set();
    for (const t of T) for (let i = 0; i < 3; i++) {
      const a = Math.min(t[i], t[(i + 1) % 3]);
      const b = Math.max(t[i], t[(i + 1) % 3]);
      const key = a * P.length + b;
      if (seen.has(key)) continue;
      seen.add(key);
      const q = Q[a].map((v, j) => v + Q[b][j]);
      let best = null;
      for (const p of [P[a], P[b], V.mix(P[a], P[b], 0.5)]) {
        const e = err(q, p) + V.dot(V.sub(P[a], P[b]), V.sub(P[a], P[b])) * 1e-7;
        if (!best || e < best.e) best = { e, p };
      }
      E.push({ a, b, ...best });
    }
    E.sort((x, y) => x.e - y.e);
    const used = new Uint8Array(P.length);
    const to = P.map((_, i) => i);
    let gone = 0;
    const cap = Math.max(1, Math.min(T.length - want, T.length * 0.12) / 2);
    for (const { a, b, p } of E) {
      if (gone >= cap) break;
      if (used[a] || used[b]) continue;
      // (nothing's to fold over)
      const ok = [a, b].every((v) => of[v].every((i) => {
        const t = T[i];
        if (t.includes(a) && t.includes(b)) return true;
        const n0 = V.cross(V.sub(P[t[1]], P[t[0]]), V.sub(P[t[2]], P[t[0]]));
        const m = t.map((x) => (x === v ? p : P[x]));
        const n1 = V.cross(V.sub(m[1], m[0]), V.sub(m[2], m[0]));
        return V.dot(n0, n1) > 0.25 * V.len(n0) * V.len(n1);
      }));
      if (!ok) continue;
      for (const v of [a, b]) for (const i of of[v]) for (const x of T[i]) used[x] = 1;
      P[a] = p;
      for (let i = 0; i < 10; i++) Q[a][i] += Q[b][i];
      to[b] = a;
      gone++;
    }
    if (!gone) break;
    T = T.map((t) => t.map((v) => to[v])).filter(([a, b, c]) => a !== b && b !== c && a !== c);
  }
  const map = new Map();
  const out = { P: [], I: [] };
  for (const v of T.flat()) {
    if (!map.has(v)) map.set(v, out.P.push(P[v]) - 1);
    out.I.push(map.get(v));
  }
  return out;
}

// ---------- finishing: shapes + what they're made of → something to draw ----------
/** A thing being put together: add(shape, stuff). stuff: { c: colour (linear), m: metal, r: rough,
 *  g: gem (0 none, 0.35 mother-of-pearl, 0.7 jade, 1 cut stone), e: glow, crease: °, tint(p, n) → c }. */
export class Piece {
  constructor(name) {
    Object.assign(this, { name, P: [], N: [], C: [], S: [], UV: [], I: [], uv: false });
  }
  add(shape, { c = [1, 1, 1], m = 0, r = 0.5, g = 0, e = 0, crease = 42, tint = null } = {}) {
    const { P, I } = shape;
    const base = this.P.length;
    const put = (p, n, uv) => {
      const t = tint ? tint(p, n) : null;
      this.P.push(p);
      this.N.push(n);
      this.C.push(t?.c ?? (Array.isArray(t) ? t : c));
      this.S.push([m, t?.r ?? r, g, t?.e ?? e]);
      this.UV.push(uv || [0, 0]);
      return this.P.length - 1;
    };
    if (shape.UV) this.uv = true;
    if (shape.N) {
      P.forEach((p, i) => put(p, shape.N[i], shape.UV?.[i]));
      this.I.push(...I.map((i) => i + base));
      return this;
    }
    // normals: smooth across anything flatter than `crease`, sharp over the rest
    const key = (p) => p.map((v) => Math.round(v * 2e4)).join();
    const weld = new Map();
    const w = P.map((p) => {
      const k = key(p);
      if (!weld.has(k)) weld.set(k, weld.size);
      return weld.get(k);
    });
    const of = Array.from({ length: weld.size }, () => []);
    const faces = [];
    for (let i = 0; i < I.length; i += 3) {
      const t = [I[i], I[i + 1], I[i + 2]];
      const x = V.cross(V.sub(P[t[1]], P[t[0]]), V.sub(P[t[2]], P[t[0]]));
      if (V.len(x) < 1e-12) continue;
      const f = { t, x, n: V.norm(x) };
      faces.push(f);
      for (const v of t) of[w[v]].push(f);
    }
    const lim = Math.cos((crease * Math.PI) / 180);
    const made = new Map();
    for (const f of faces)
      for (const v of f.t) {
        let n = [0, 0, 0];
        for (const o of of[w[v]]) if (o === f || V.dot(o.n, f.n) > lim) n = V.add(n, o.x);
        n = V.norm(n);
        const k = `${w[v]}:${n.map((q) => Math.round(q * 300)).join()}:${shape.UV ? shape.UV[v].map((q) => q.toFixed(4)).join() : ''}`;
        if (!made.has(k)) made.set(k, put(P[v], n, shape.UV?.[v]));
        this.I.push(made.get(k));
      }
    return this;
  }
}

/** Light in the corners: how much of the sky each point sees past everything in `scene` (rays). */
export function shade(pieces, scene, { reach = 1, rays = 64, floor = null } = {}) {
  const T = [];
  for (const s of scene) for (let i = 0; i < s.I.length; i += 3) T.push([s.P[s.I[i]], s.P[s.I[i + 1]], s.P[s.I[i + 2]]]);
  const tree = (list) => {
    const lo = [1e9, 1e9, 1e9];
    const hi = [-1e9, -1e9, -1e9];
    for (const t of list) for (const p of t) for (let a = 0; a < 3; a++) (lo[a] = Math.min(lo[a], p[a])), (hi[a] = Math.max(hi[a], p[a]));
    if (list.length <= 4) return { lo, hi, list };
    const ax = [0, 1, 2].reduce((m, a) => (hi[a] - lo[a] > hi[m] - lo[m] ? a : m), 0);
    list.sort((a, b) => a[0][ax] + a[1][ax] + a[2][ax] - b[0][ax] - b[1][ax] - b[2][ax]);
    const h = list.length >> 1;
    return { lo, hi, a: tree(list.slice(0, h)), b: tree(list.slice(h)) };
  };
  const root = tree(T);
  const hit = (n, o, d, inv, far) => {
    let t0 = 0;
    let t1 = far;
    for (let a = 0; a < 3; a++) {
      let x = (n.lo[a] - o[a]) * inv[a];
      let y = (n.hi[a] - o[a]) * inv[a];
      if (x > y) [x, y] = [y, x];
      if (x > t0) t0 = x;
      if (y < t1) t1 = y;
      if (t0 > t1) return far;
    }
    if (!n.list) return hit(n.b, o, d, inv, hit(n.a, o, d, inv, far));
    for (const [A, B, C] of n.list) {
      const e1 = V.sub(B, A);
      const e2 = V.sub(C, A);
      const p = V.cross(d, e2);
      const det = V.dot(e1, p);
      if (Math.abs(det) < 1e-12) continue;
      const s = V.sub(o, A);
      const u = V.dot(s, p) / det;
      if (u < 0 || u > 1) continue;
      const q = V.cross(s, e1);
      const v = V.dot(d, q) / det;
      if (v < 0 || u + v > 1) continue;
      const t = V.dot(e2, q) / det;
      if (t > 1e-5 && t < far) far = t;
    }
    return far;
  };
  const dirs = Array.from({ length: rays }, (_, i) => {
    const u = (i + 0.5) / rays;
    const a = i * 2.399963;
    return [Math.cos(a) * Math.sqrt(u), Math.sin(a) * Math.sqrt(u), Math.sqrt(1 - u)];
  });
  for (const s of pieces) {
    s.AO = s.P.map((p, i) => {
      const n = s.N[i];
      const t = V.norm(V.cross(Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], n));
      const b = V.cross(n, t);
      const o = V.add(p, V.mul(n, reach * 0.004));
      let sum = 0;
      for (const d of dirs) {
        const w = V.add(V.add(V.mul(t, d[0]), V.mul(b, d[1])), V.mul(n, d[2]));
        let far = hit(root, o, w, w.map((v) => 1 / (v || 1e-9)), reach);
        if (floor !== null && w[1] < 0) far = Math.min(far, (floor - o[1]) / w[1]);
        sum += clamp(far / reach) ** 0.7;
      }
      return sum / rays;
    });
  }
}

/** Everything in one file: a line of JSON saying what's where, then the numbers themselves. */
export function pack(pieces, more = {}) {
  const bits = [];
  let at = 0;
  const put = (a) => {
    const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength);
    const pad = (4 - (b.length % 4)) % 4;
    const o = at;
    bits.push(b, Buffer.alloc(pad));
    at += b.length + pad;
    return o;
  };
  const meta = { ...more, pieces: {} };
  for (const s of pieces) {
    const n = s.P.length;
    if (n > 65535) throw new Error(`${s.name}: ${n} points, 65535 at the most`);
    const lo = [0, 1, 2].map((a) => Math.min(...s.P.map((p) => p[a])));
    const hi = [0, 1, 2].map((a) => Math.max(...s.P.map((p) => p[a])));
    const k = Math.max(...[0, 1, 2].map((a) => hi[a] - lo[a])) / 65535 || 1;
    const m = { n, i: s.I.length, lo: lo.map((v) => +v.toFixed(5)), k: +k.toExponential(6) };
    // (each number as the step from the one before it, axis by axis: small steps squeeze better)
    const steps = (rows, w, type) => {
      const out = new type(rows.length * w);
      for (let a = 0; a < w; a++) for (let i = 0; i < rows.length; i++) out[a * rows.length + i] = rows[i][a] - (i ? rows[i - 1][a] : 0);
      return out;
    };
    m.p = put(steps(s.P.map((p) => p.map((v, a) => clamp(Math.round((v - lo[a]) / k), 0, 65535))), 3, Uint16Array));
    // (which way each point faces, folded flat onto a square: two numbers, not three)
    m.nm = put(steps(s.N.map((v) => {
      const l = Math.abs(v[0]) + Math.abs(v[1]) + Math.abs(v[2]) || 1;
      let [x, y] = [v[0] / l, v[1] / l];
      if (v[2] < 0) [x, y] = [(1 - Math.abs(y)) * (x < 0 ? -1 : 1), (1 - Math.abs(x)) * (y < 0 ? -1 : 1)];
      return [Math.round(x * 2047) + 2047, Math.round(y * 2047) + 2047];
    }), 2, Uint16Array));
    // (colours as their square roots: that's where the eye wants the steps; the fourth is the light in the corners)
    m.c = put(steps(s.C.map((c, i) => [...c.map((v) => Math.round(Math.sqrt(clamp(v)) * 255)), Math.round(clamp(s.AO?.[i] ?? 1) * 63) * 4]), 4, Uint8Array));
    m.s = put(steps(s.S.map((v) => v.map((q) => Math.round(clamp(q) * 255))), 4, Uint8Array));
    if (s.uv) m.uv = put(steps(s.UV.map((v) => v.map((q) => Math.round(q * 256))), 2, Int32Array));
    m.ix = put(steps(s.I.map((v) => [v]), 1, Uint16Array));
    meta.pieces[s.name] = m;
  }
  let head = JSON.stringify(meta);
  head += ' '.repeat((4 - ((Buffer.byteLength(head) + 4) % 4)) % 4);
  const len = Buffer.alloc(4);
  len.writeUInt32LE(Buffer.byteLength(head));
  return deflateSync(Buffer.concat([len, Buffer.from(head), ...bits]), { level: 9 });
}
