// 🧸 The little things on the power-up cards: a clover, a magnet, a goat's cape, forty-six of them.
// Modelled right here out of lathes, tubes and slabs (no files to fetch, nothing to download), each one
// welded into a single mesh: every vertex knows its own colour and how shiny it is, so a card's whole
// object is one draw. The cards' own frames, the level medal and the big gold letters over them are
// made with the same tools.
//
// No three in here and no DOM: a mesh is plain arrays, so scripts/check-powershow.mjs can build every
// one of them and look for holes. powerups3d.js makes them into something you can see.
//
// x is to your right, y up, z towards you.

const { PI, cos, sin, hypot, max, min, sqrt, abs } = Math;
const TAU = PI * 2;
const CREASE = cos(0.72); // (an edge sharper than this is an edge; anything softer is round)

// ---------- 🔨 the tools ----------
// each makes { p, n, i }: corners, which way they face, triangles
const mesh = () => ({ p: [], n: [], i: [] });
const unit2 = (x, y) => { const l = hypot(x, y) || 1; return [x / l, y / l]; };

/** Which way each end of each step of a line faces: smooth along a curve, sharp round a corner. */
function facing(pts, closed, out) {
  const m = pts.length, edges = closed ? m : m - 1;
  const e = [];
  for (let k = 0; k < edges; k++) {
    const a = pts[k], b = pts[(k + 1) % m];
    e.push(out(b[0] - a[0], b[1] - a[1]));
  }
  const join = (a, b) => (a && b && a[0] * b[0] + a[1] * b[1] > CREASE ? unit2(a[0] + b[0], a[1] + b[1]) : null);
  return e.map((n, k) => [
    join(e[k - 1] ?? (closed ? e[edges - 1] : null), n) ?? n,
    join(n, e[k + 1] ?? (closed ? e[0] : null)) ?? n,
  ]);
}

/** Turned on a lathe: [[radius, y], …] from the bottom up, round the y axis (or a slice of the way). */
export function turn(line, { seg = 24, from = 0, arc = TAU } = {}) {
  const g = mesh();
  const f = facing(line, false, (dr, dy) => unit2(dy, -dr));
  for (let k = 0; k < line.length - 1; k++) {
    const at = g.p.length / 3;
    for (const [end, [r, y]] of [line[k], line[k + 1]].entries()) {
      const [nr, ny] = f[k][end];
      for (let j = 0; j <= seg; j++) {
        const a = from + (arc * j) / seg;
        g.p.push(r * cos(a), y, r * sin(a));
        g.n.push(nr * cos(a), ny, nr * sin(a));
      }
    }
    for (let j = 0; j < seg; j++) {
      const a = at + j, b = a + seg + 1;
      if (line[k][0] > 1e-6) g.i.push(a, a + 1, b);
      if (line[k + 1][0] > 1e-6) g.i.push(b, a + 1, b + 1);
    }
  }
  return g;
}
export const ball = (r = 0.5, seg = 20) => turn(Array.from({ length: (seg >> 1) + 1 }, (_, k, a = (k / (seg >> 1) - 0.5) * PI) => [max(0, r * cos(a)), r * sin(a)]), { seg });
/** A cylinder with its edges taken off (or a cone: two radii), standing on y = 0. */
export const drum = (r, h, { top = r, soft = 0.02, seg = 24 } = {}) => {
  const s = min(soft, r * 0.5 || 1, top * 0.5 || 1, h * 0.4);
  return turn([[0, 0], [max(0, r - s), 0], [r, s], [top, h - s], [max(0, top - s), h], [0, h]], { seg });
};

/** Triangles for the inside of an outline, whatever its shape (it may not cross itself). */
function fill(poly) {
  const out = [], v = poly.map((_, i) => i);
  const cross = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  let stuck = 0;
  while (v.length > 3 && stuck < v.length) {
    const n = v.length;
    const [ia, ib, ic] = [v[n - 1], v[0], v[1]];
    const [a, b, c] = [poly[ia], poly[ib], poly[ic]];
    const flat = cross(a, b, c);
    const ear = flat > 1e-12 && !v.slice(2, n - 1).some((k) => cross(a, b, poly[k]) >= 0 && cross(b, c, poly[k]) >= 0 && cross(c, a, poly[k]) >= 0);
    if (ear || abs(flat) <= 1e-12) {
      if (ear) out.push(ia, ib, ic);
      v.shift();
      stuck = 0;
    } else {
      v.push(v.shift());
      stuck++;
    }
  }
  if (v.length === 3) out.push(...v);
  return out;
}
const area = (o) => o.reduce((s, a, i, l, b = l[(i + 1) % l.length]) => s + a[0] * b[1] - b[0] * a[1], 0);

/** A moulding all the way round an outline. section: [[how far in, z], …], from the back to the front. */
export function sweep(outline, section, { closed = false } = {}) {
  const g = mesh();
  const o = area(outline) < 0 ? [...outline].reverse() : outline;
  const m = o.length;
  const face = facing(o, true, (dx, dy) => unit2(dy, -dx));
  const f = facing(section, closed, (di, dz) => unit2(dz, di));
  const edge = o.map((a, k, l, b = l[(k + 1) % m]) => unit2(b[1] - a[1], a[0] - b[0]));
  const mitre = o.map((_, k) => {
    const a = edge[(k + m - 1) % m], b = edge[k];
    const d = max(0.3, 1 + a[0] * b[0] + a[1] * b[1]);
    return [(a[0] + b[0]) / d, (a[1] + b[1]) / d];
  });
  const ns = section.length, rings = closed ? ns : ns - 1;
  for (let k = 0; k < m; k++) for (let s = 0; s < rings; s++) {
    const at = g.p.length / 3;
    for (const [side, q] of [k, (k + 1) % m].entries()) for (const [end, S] of [section[s], section[(s + 1) % ns]].entries()) {
      const [no, nz] = f[s][end], [fx, fy] = face[k][side];
      g.p.push(o[q][0] - mitre[q][0] * S[0], o[q][1] - mitre[q][1] * S[0], S[1]);
      g.n.push(fx * no, fy * no, nz);
    }
    g.i.push(at, at + 2, at + 1, at + 1, at + 2, at + 3);
  }
  g.at = (inset) => o.map((p, k) => [p[0] - mitre[k][0] * inset, p[1] - mitre[k][1] * inset]);
  return g;
}
/** A slab cut out along an outline, its edges rounded off. */
export function slab(outline, depth, soft = 0.02) {
  const s = min(soft, depth / 2), d = depth / 2;
  const g = sweep(outline, [[s, -d], [s * 0.3, -d + s * 0.3], [0, -d + s], [0, d - s], [s * 0.3, d - s * 0.3], [s, d]]);
  const lid = g.at(s), tris = fill(lid);
  for (const z of [-1, 1]) {
    const at = g.p.length / 3;
    for (const [x, y] of lid) g.p.push(x, y, d * z), g.n.push(0, 0, z);
    for (const t of tris) g.i.push(at + t);
  }
  return g;
}

/** A cushion with that outline: thickest in the middle, thin at the edge (a heart, a leaf, a scale). */
export function cushion(outline, depth, rings = 6) {
  const g = mesh(), o = area(outline) < 0 ? [...outline].reverse() : outline, m = o.length;
  const face = o.map((_, k) => { const a = o[(k + m - 1) % m], b = o[(k + 1) % m]; return unit2(b[1] - a[1], a[0] - b[0]); });
  const size = max(...o.map(([x, y]) => hypot(x, y)));
  for (const way of [1, -1]) {
    const at = g.p.length / 3;
    for (let r = 0; r <= rings; r++) {
      const a = (r / rings) * (PI / 2), s = cos(a), z = (sin(a) * depth) / 2;
      o.forEach(([x, y], k) => {
        const n = nrm([face[k][0] * s * depth, face[k][1] * s * depth, sin(a) * size * 2 * way]);
        g.p.push(x * s, y * s, z * way);
        g.n.push(...n);
      });
    }
    for (let r = 0; r < rings; r++) for (let k = 0; k < m; k++) {
      const a = at + r * m + k, b = at + r * m + ((k + 1) % m);
      g.i.push(a, b, a + m);
      if (r < rings - 1) g.i.push(a + m, b, b + m);
    }
  }
  return g;
}
/** One little flat square, facing you (a mirror ball's tile, a taxi's checks). */
const square = (w, h) => ({ p: [-w / 2, -h / 2, 0, w / 2, -h / 2, 0, w / 2, h / 2, 0, -w / 2, h / 2, 0], n: [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], i: [0, 1, 2, 0, 2, 3] });

/** A line through the points, bent smooth. */
function bend(pts, steps, closed) {
  if (steps <= 1) return pts;
  const n = pts.length, out = [], at = (i) => (closed ? pts[(i + n) % n] : pts[min(n - 1, max(0, i))]);
  for (let i = 0; i < (closed ? n : n - 1); i++) for (let k = 0; k < steps; k++) {
    const t = k / steps, [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    out.push([0, 1, 2].map((q) => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t ** 3)));
  }
  if (!closed) out.push(at(n - 1));
  return out;
}
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const nrm = (a) => { const l = hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
/**
 * A tube along the points ([x, y, z?]). r: its radius, or r(t) along it (a horn, a tail). flat: how thick
 * it is towards you, of its width, for one lying in the picture (letters, ribbons). Its ends are round.
 */
export function tube(points, r, { seg = 10, steps = 6, closed = false, flat = 0 } = {}) {
  const g = mesh();
  const line = bend(points.map(([x, y, z = 0]) => [x, y, z]), steps, closed), n = line.length;
  const R = typeof r === 'function' ? r : () => r;
  let up = flat ? [0, 0, 1] : null;
  const ring = (c, rad, along, dir, lean) => {
    const side = nrm(crs(dir, up));
    const over = flat ? up : nrm(crs(side, dir));
    if (!flat) up = over;
    for (let j = 0; j <= seg; j++) {
      const a = (j / seg) * TAU, u = cos(a), v = sin(a);
      const k = [0, 1, 2].map((q) => side[q] * u + over[q] * v);
      const w = flat ? [0, 1, 2].map((q) => side[q] * u + over[q] * v * flat) : k;
      for (let q = 0; q < 3; q++) g.p.push(c[q] + dir[q] * along + w[q] * rad);
      const nn = nrm([0, 1, 2].map((q) => k[q] * cos(lean) + dir[q] * sin(lean)));
      g.n.push(...nn);
    }
  };
  let rings = 0;
  const cap = (c, rad, dir, way) => {
    for (const a of way < 0 ? [PI / 2, PI / 4] : [PI / 4, PI / 2]) ring(c, rad * max(0.001, cos(a)), way * rad * sin(a) * (flat ? 0.5 : 1), dir, way * a), rings++;
  };
  for (let i = 0; i < n + (closed ? 1 : 0); i++) {
    const k = i % n;
    const dir = nrm(sub(closed ? line[(k + 1) % n] : line[min(n - 1, k + 1)], closed ? line[(k + n - 1) % n] : line[max(0, k - 1)]));
    up ??= abs(dir[2]) < 0.9 ? [0, 0, 1] : [0, 1, 0];
    const rad = max(0.0005, R(i / (closed ? n : n - 1)));
    if (!closed && !i) cap(line[k], rad, dir, -1);
    ring(line[k], rad, 0, dir, 0);
    rings++;
    if (!closed && i === n - 1) cap(line[k], rad, dir, 1);
  }
  for (let i = 0; i < rings - 1; i++) for (let j = 0; j < seg; j++) {
    const a = i * (seg + 1) + j, b = a + seg + 1;
    g.i.push(a, a + 1, b, b, a + 1, b + 1);
  }
  return g;
}
/** Points round (a bit of) a circle. */
export const arc = (x, y, r, a = 0, b = TAU, n = 24, ry = r) => Array.from({ length: n }, (_, k, t = a + ((b - a) * k) / (abs(b - a) > TAU - 1e-6 ? n : n - 1)) => [x + r * cos(t), y + ry * sin(t)]);
/** A rectangle with round corners. */
export const plate = (w, h, r = 0.05, n = 5) => [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]].flatMap(([sx, sy, q]) => arc(sx * (w / 2 - r), sy * (h / 2 - r), r, (q * PI) / 2, ((q + 1) * PI) / 2, n));
export const block = (w, h, d, r = 0.04) => slab(plate(w, h, min(r, w / 2.01, h / 2.01), 4), d, min(r, d / 2) * 0.8);
export const starry = (points, r, inner) => Array.from({ length: points * 2 }, (_, k, a = (k / (points * 2)) * TAU + PI / 2, q = k % 2 ? inner : r) => [q * cos(a), q * sin(a)]);
const hoop = (R, r, o = {}) => tube(arc(0, 0, R, o.a ?? 0, o.b ?? TAU, o.n ?? 28), r, { steps: 1, seg: o.seg ?? 10, closed: o.b == null, flat: o.flat ?? 0 });

const linear = (v) => (v < 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const rgb = (c) => [1, 3, 5].map((k) => linear(parseInt(c.slice(k, k + 2), 16) / 255));

/** Something being put together. add(geometry, [colour, rough, metal, glow, alpha], at, turned, size). */
export class Kit {
  constructor() {
    this.parts = [];
  }
  add(g, mat, at = [0, 0, 0], rot = [0, 0, 0], size = 1) {
    this.parts.push({ g, mat, at, rot, size: typeof size === 'number' ? [size, size, size] : size });
    return this;
  }
  /** The same thing again on the other side (x). */
  both(g, mat, at, rot = [0, 0, 0], size = 1) {
    const s = typeof size === 'number' ? [size, size, size] : size;
    return this.add(g, mat, at, rot, s).add(g, mat, [-at[0], at[1], at[2]], [rot[0], -rot[1], -rot[2]], [-s[0], s[1], s[2]]);
  }
  /**
   * All of it as one mesh: { position, normal, color, finish, index } (finish: rough, metal, glow, alpha).
   * fit: moved to the middle and made this big (at most this wide and tall). What you can see through
   * comes last, so what's behind it is there already.
   */
  weld(fit = 0) {
    const list = [...this.parts].sort((a, b) => (b.mat[4] ?? 1) - (a.mat[4] ?? 1));
    let nv = 0, ni = 0;
    for (const { g } of list) (nv += g.p.length / 3), (ni += g.i.length);
    const position = new Float32Array(nv * 3), normal = new Float32Array(nv * 3), color = new Float32Array(nv * 3), finish = new Uint8Array(nv * 4), index = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    let v = 0, k = 0;
    for (const { g, mat, at, rot, size } of list) {
      const [cx, sx, cy, sy, cz, sz] = rot.flatMap((a) => [cos(a), sin(a)]);
      const c = rgb(mat[0]), fin = [mat[1], mat[2], mat[3] ?? 0, mat[4] ?? 1].map((q) => Math.round(q * 255));
      const n = g.p.length / 3, [ax, ay, az] = size;
      // (turned about z, then y, then x: the way three's 'XYZ' does it)
      const put = (to, j, x, y, z) => {
        const X = x * cz - y * sz, Y = x * sz + y * cz, Z = z * cy - X * sy;
        to[j] = X * cy + z * sy;
        to[j + 1] = Y * cx - Z * sx;
        to[j + 2] = Y * sx + Z * cx;
      };
      for (let j = 0; j < n * 3; j += 3) {
        const o = v * 3 + j;
        put(position, o, g.p[j] * ax, g.p[j + 1] * ay, g.p[j + 2] * az);
        put(normal, o, g.n[j] / ax, g.n[j + 1] / ay, g.n[j + 2] / az);
        let l = hypot(normal[o], normal[o + 1], normal[o + 2]);
        if (l < 1e-6) l = normal[o + 2] = 1; // (an edge with nothing to it: never a black speck, though)
        for (let a = 0; a < 3; a++) {
          const w = (position[o + a] += at[a]);
          normal[o + a] /= l;
          color[o + a] = c[a];
          if (w < lo[a]) lo[a] = w;
          if (w > hi[a]) hi[a] = w;
        }
        for (let a = 0; a < 4; a++) finish[(v + j / 3) * 4 + a] = fin[a];
      }
      // (whichever way round it was made, the outside's the outside)
      const P = position, N = normal;
      for (let t = 0; t < g.i.length; t += 3) {
        const A = (v + g.i[t]) * 3, B = (v + g.i[t + 1]) * 3, D = (v + g.i[t + 2]) * 3;
        const ux = P[B] - P[A], uy = P[B + 1] - P[A + 1], uz = P[B + 2] - P[A + 2], wx = P[D] - P[A], wy = P[D + 1] - P[A + 1], wz = P[D + 2] - P[A + 2];
        const s = (uy * wz - uz * wy) * (N[A] + N[B] + N[D]) + (uz * wx - ux * wz) * (N[A + 1] + N[B + 1] + N[D + 1]) + (ux * wy - uy * wx) * (N[A + 2] + N[B + 2] + N[D + 2]);
        index[k++] = A / 3;
        index[k++] = (s < 0 ? D : B) / 3;
        index[k++] = (s < 0 ? B : D) / 3;
      }
      v += n;
    }
    if (fit) {
      const s = fit / max(hi[0] - lo[0], hi[1] - lo[1], (hi[2] - lo[2]) * 0.8);
      for (let j = 0; j < position.length; j++) position[j] = (position[j] - (lo[j % 3] + hi[j % 3]) / 2) * s;
    }
    return { position, normal, color, finish, index };
  }
}

// ---------- 🎨 what they're made of ----------
const GOLD = ['#ffbe45', 0.2, 1], OLDGOLD = ['#c98a2a', 0.34, 1], SILVER = ['#dfe6ee', 0.22, 1], CHROME = ['#eef2f6', 0.1, 1], STEEL = ['#8d97a3', 0.36, 1], BRONZE = ['#b8703a', 0.32, 1];
const BLACK = ['#141418', 0.42, 0], RUBBER = ['#1c1c20', 0.8, 0], WHITE = ['#f4f1ea', 0.42, 0], CREAM = ['#ecdcb8', 0.6, 0], RED = ['#c8182c', 0.3, 0.1], WOOD = ['#7a4422', 0.55, 0], LEATHER = ['#6b3a1e', 0.52, 0], GREEN = ['#1f8f3c', 0.38, 0], PINK = ['#ff6f9f', 0.35, 0];
const GLASS = ['#dff2ff', 0.05, 0, 0, 0.26];
const glow = (c, g = 0.9) => [c, 0.5, 0, g];
const see = (c, a) => [c, 0.06, 0, 0.04, a];

const lean = (g, a) => ({ p: g.p.flatMap((_, j, p) => (j % 3 ? [] : [p[j], p[j + 1] * cos(a) - p[j + 2] * sin(a), p[j + 1] * sin(a) + p[j + 2] * cos(a)])), n: g.n.flatMap((_, j, n) => (j % 3 ? [] : [n[j], -sin(a), cos(a)])), i: g.i });
const heart = (n = 40) => Array.from({ length: n }, (_, k, t = (k / n) * TAU) => [16 * sin(t) ** 3 / 17, (13 * cos(t) - 5 * cos(2 * t) - 2 * cos(3 * t) - cos(4 * t)) / 17]);
const tear = (n = 26, k = 0.62) => Array.from({ length: n }, (_, i, t = (i / n) * TAU) => [k * sin(t) * sin(t / 2) ** 1.4, -cos(t)]);
// (a sheet that hangs: rows of points, both sides of it)
function cloth(rows) {
  const g = mesh(), nr = rows.length, nc = rows[0].length;
  for (const way of [1, -1]) {
    const at = g.p.length / 3;
    rows.forEach((row, r) => row.forEach((p, c) => {
      // (where a whole row's one point, the top of an umbrella: the next row knows which way's round)
      const wide = [row, rows[r + 1] ?? rows[r - 1]].map((q) => sub(q[min(nc - 1, c + 1)], q[max(0, c - 1)]));
      const u = hypot(...wide[0]) > 1e-6 ? wide[0] : wide[1], v = sub(rows[min(nr - 1, r + 1)][c], rows[max(0, r - 1)][c]);
      const n = nrm(crs(u, v)).map((q) => q * way);
      g.p.push(p[0] + n[0] * 0.012, p[1] + n[1] * 0.012, p[2] + n[2] * 0.012);
      g.n.push(...n);
    }));
    for (let r = 0; r < nr - 1; r++) for (let c = 0; c < nc - 1; c++) {
      const a = at + r * nc + c;
      g.i.push(a, a + 1, a + nc, a + nc, a + 1, a + nc + 1);
    }
  }
  return g;
}
const grid = (nr, nc, fn) => Array.from({ length: nr }, (_, r) => Array.from({ length: nc }, (_, c) => fn(r / (nr - 1), c / (nc - 1))));

// ---------- 🧸 the things ----------
// make(k): put it together. act: what it does when you look at it (powerups3d.js ACTS). turn: which way
// it sits on the card, so you see its best side.
export const PROPS = {
  clover: { act: 'twirl', turn: [0.15, -0.3, 0.1], make(k) {
    const leaf = cushion(heart(36), 0.42);
    for (let q = 0; q < 4; q++) {
      const a = q * (PI / 2) + PI / 4;
      k.add(leaf, q % 2 ? GREEN : ['#28a549', 0.36, 0], [0.47 * cos(a), 0.47 * sin(a), 0], [0.18 * sin(a), -0.18 * cos(a), a - PI / 2], 0.44);
      k.add(tube([[0.05 * cos(a), 0.05 * sin(a), 0.07], [0.74 * cos(a), 0.74 * sin(a), 0.085]], (t) => 0.022 * (1.1 - t)), ['#8be08f', 0.5, 0]);
    }
    k.add(tube([[0, 0, 0], [0.06, -0.5, 0.02], [0.3, -0.98, 0.05]], (t) => 0.045 + t * 0.02), ['#1c7a35', 0.45, 0]);
    k.add(ball(0.07), GOLD, [0, 0, 0.08]);
  } },
  magnet: { act: 'pull', turn: [0.1, -0.45, 0.25], make(k) {
    const leg = 0.52;
    k.add(tube([...arc(0, 0, 0.42, 0, PI, 18).map(([x, y]) => [x, y])], 0.17, { steps: 1, seg: 18 }), RED);
    for (const s of [-1, 1]) {
      k.add(drum(0.17, leg, { soft: 0.01 }), RED, [0.42 * s, -leg, 0]);
      k.add(drum(0.176, 0.26, { soft: 0.03 }), CHROME, [0.42 * s, -leg - 0.24, 0]);
      for (let j = 0; j < 3; j++) k.add(tube([[0, 0], [0.07, -0.1], [-0.04, -0.13], [0.05, -0.27]], 0.02, { steps: 1, seg: 6 }), glow('#ffe066'), [(0.3 + j * 0.13) * s, -0.86, (j - 1) * 0.09]);
    }
    k.add(ball(0.13), GOLD, [0, -0.98, 0.02]);
  } },
  zero: { act: 'spin', turn: [0.3, -0.3, 0], make(k) {
    // the zero's own pocket: a green chip with a gold nought standing on it
    k.add(turn([[0, -0.1], [0.92, -0.1], [1, -0.06], [1, 0.06], [0.92, 0.1], [0, 0.1]], { seg: 40 }), ['#0b8a3e', 0.35, 0], [0, 0, 0], [PI / 2, 0, 0]);
    for (let j = 0; j < 8; j++) k.add(block(0.2, 0.17, 0.225, 0.03), WHITE, [0.92 * cos((j * TAU) / 8), 0.92 * sin((j * TAU) / 8), 0], [0, 0, (j * TAU) / 8 + PI / 2]);
    for (const z of [0.105, -0.105]) k.add(hoop(0.74, 0.03), GOLD, [0, 0, z]);
    k.add(tube(arc(0, 0, 0.3, 0, TAU, 28, 0.44), 0.105, { steps: 1, closed: true, seg: 14 }), GOLD, [0, 0, 0.16]);
  } },
  tombstone: { act: 'rise', turn: [0.12, -0.35, 0], make(k) {
    const st = ['#8f9499', 0.82, 0];
    k.add(slab([[-0.45, -0.7], [0.45, -0.7], ...arc(0, 0.15, 0.45, 0, PI, 16)], 0.24, 0.05), st);
    k.add(sweep([[-0.45, -0.7], [0.45, -0.7], ...arc(0, 0.15, 0.45, 0, PI, 16)], [[0.06, 0.115], [0.075, 0.14], [0.1, 0.14], [0.115, 0.115]]), ['#a9aeb3', 0.7, 0]);
    // R.I.P., chiselled out in gold
    write(k, 'RIP', { w: 0.52, at: [0, 0.22, 0.13], mat: GOLD, thick: 0.13 });
    k.add(tube([[-0.22, 0.02], [0.22, 0.02]], 0.018, { steps: 1 }), GOLD, [0, 0, 0.13]).add(tube([[-0.16, -0.12], [0.16, -0.12]], 0.018, { steps: 1 }), GOLD, [0, 0, 0.13]);
    k.add(drum(0.78, 0.18, { soft: 0.12 }), ['#3b2a1c', 0.95, 0], [0, -0.82, 0], [0, 0, 0], [1, 1, 0.62]);
    for (let j = 0; j < 11; j++) k.add(tube([[0, 0], [0.03, 0.1], [0.08, 0.2]], (t) => 0.028 * (1 - t)), GREEN, [-0.6 + j * 0.12, -0.68, 0.24 + 0.09 * sin(j * 5)], [0.2, j, 0]);
    k.add(tube([[0, 0], [0, 0.3]], 0.016), GREEN, [0.38, -0.66, 0.34], [0, 0, 0.2]).add(ball(0.075, 12), ['#ff4a6a', 0.45, 0.0], [0.32, -0.35, 0.34]);
  } },
  goldball: { act: 'roll', turn: [0, 0, 0], make(k) {
    k.add(ball(0.62, 40), GOLD, [0, 0.12, 0]);
    k.add(turn([[0.42, -0.62], [0.72, -0.62], [0.74, -0.52], [0.55, -0.42], [0.5, -0.36], [0.44, -0.36]], { seg: 36 }), WOOD);
    k.add(turn([[0.52, -0.43], [0.56, -0.41], [0.53, -0.37]], { seg: 36 }), OLDGOLD);
    for (let j = 0; j < 8; j++) k.add(slab(starry(4, 0.13, 0.03), 0.03, 0.01), glow('#fff0b0'), [0.92 * cos(j * 0.785), 0.12 + 0.86 * sin(j * 0.785), -0.12], [0, 0, 0], 0.6 + (j % 2) * 0.6);
  } },
  hourglass: { act: 'flip', turn: [0.1, -0.4, 0.12], make(k) {
    const sand = ['#ffcf5a', 0.75, 0, 0.18];
    for (const s of [-1, 1]) {
      k.add(turn([[0, -0.07], [0.5, -0.07], [0.56, -0.02], [0.56, 0.03], [0.48, 0.07], [0, 0.07]], { seg: 30 }), GOLD, [0, 0.86 * s, 0]);
      k.add(ball(0.09, 14), GOLD, [0, 0.98 * s, 0]);
    }
    for (let j = 0; j < 4; j++) k.add(turn([[0.035, -0.8], [0.06, -0.6], [0.035, -0.4], [0.055, 0], [0.035, 0.4], [0.06, 0.6], [0.035, 0.8]], { seg: 10 }), OLDGOLD, [0.45 * cos(j * PI / 2 + PI / 4), 0, 0.45 * sin(j * PI / 2 + PI / 4)]);
    k.add(turn([[0, 0.05], [0.05, 0.06], [0.26, 0.36], [0.27, 0.42], [0, 0.38]], { seg: 24 }), sand).add(turn([[0, -0.78], [0.33, -0.78], [0.31, -0.66], [0, -0.42]], { seg: 24 }), sand).add(drum(0.014, 0.6, { seg: 8 }), sand, [0, -0.5, 0]);
    k.add(turn([[0.34, -0.79], [0.37, -0.55], [0.24, -0.22], [0.05, 0], [0.24, 0.22], [0.37, 0.55], [0.34, 0.79]], { seg: 28 }), GLASS);
  } },
  flame: { act: 'flicker', turn: [0, -0.2, 0], make(k) {
    // tongues, the hot ones inside
    const tongue = (s, lean, h) => turn(Array.from({ length: 13 }, (_, i, t = i / 12) => [s * sin(PI * t ** 0.62) ** 1.1 * (1 - t * 0.35), t * h]), { seg: 18 });
    k.add(tongue(0.52, 0, 1.7), ['#ff3d10', 0.6, 0, 0.55], [0, -0.85, 0], [0, 0, 0], [1, 1, 0.8]);
    k.both(tongue(0.3, 0, 1.05), ['#ff6a14', 0.6, 0, 0.65], [0.34, -0.8, 0.06], [0, 0, -0.32]);
    k.add(tongue(0.36, 0, 1.15), ['#ffa01c', 0.6, 0, 0.85], [0.02, -0.83, 0.2], [0.03, 0, 0.05]);
    k.add(tongue(0.22, 0, 0.72), ['#fff0a0', 0.6, 0, 1], [0, -0.81, 0.37]);
    for (const [x, y, s] of [[0.42, 0.55, 0.05], [-0.36, 0.72, 0.04], [0.2, 0.92, 0.035], [-0.55, 0.35, 0.035]]) k.add(ball(s, 8), glow('#ffb84a', 1), [x, y, 0.1]);
    for (const a of [0.35, -0.35]) k.add(tube([[-0.55, 0], [0.55, 0]], 0.11, { steps: 1, seg: 12 }), WOOD, [0, -0.88, 0.05], [0, a, a * 0.3]);
  } },
  present: { act: 'hop', turn: [0.35, -0.55, 0], make(k) {
    const paper = ['#b01030', 0.32, 0.15];
    k.add(block(1, 0.78, 1, 0.05), paper, [0, -0.2, 0]).add(block(1.1, 0.22, 1.1, 0.05), ['#d0203c', 0.3, 0.15], [0, 0.26, 0]);
    k.add(block(0.2, 1.01, 1.12, 0.02), GOLD, [0, -0.08, 0]).add(block(1.12, 1.01, 0.2, 0.02), GOLD, [0, -0.08, 0]);
    k.both(tube([[0, 0], [0.28, 0.32, 0.05], [0.55, 0.28, 0.1], [0.42, 0.06, 0.06]], 0.085, { closed: true, flat: 1.6 }), GOLD, [0.02, 0.42, 0]);
    k.add(ball(0.13), OLDGOLD, [0.02, 0.46, 0]);
    // (a dragon tied it: there's a scale left in the bow)
    k.add(slab(tear(20), 0.2, 0.08), ['#13a36b', 0.25, 0.5], [0.34, 0.12, 0.6], [0.2, 0.4, 2.6], 0.17);
  } },
  ember: { act: 'pulse', turn: [0.2, -0.3, 0], make(k) {
    // a coal, cracked, with the fire still in it
    const pts = 9;
    k.add(ball(0.42, 14), glow('#ff7a18', 1));
    for (let j = 0; j < 22; j++) {
      const y = 1 - ((j + 0.5) / 22) * 2, a = j * 2.39996, r = sqrt(1 - y * y);
      k.add(lean(slab(arc(0, 0, 0.2, 0, TAU, 5 + (j % 3)), 0.2, 0.05), -Math.asin(y)), ['#241a18', 0.9, 0], [0.42 * r * cos(a), 0.42 * y, 0.42 * r * sin(a)], [0, Math.atan2(cos(a), sin(a)), 0], 0.78);
    }
    for (let j = 0; j < pts; j++) k.add(slab(starry(4, 0.12, 0.03), 0.04, 0.012), glow('#ffd070', 1), [0.75 * cos(j * 0.698), 0.72 * sin(j * 0.698), 0.05 * (j % 3)], [0, 0, j], 0.45 + (j % 3) * 0.35);
  } },
  dragon: { act: 'nod', turn: [0.1, -0.7, 0], make(k) {
    // the head: long in the jaw, horns swept back, one eye on you
    const sc = ['#0f9a63', 0.3, 0.35], dk = ['#0a6a47', 0.36, 0.35], iv = ['#f3e3b8', 0.35, 0];
    k.add(ball(0.42, 24), sc, [0, 0.12, -0.12], [0, 0, 0], [0.92, 0.88, 1.1]);
    k.add(tube([[0, 0.08, 0.1], [0, 0.04, 0.5], [0, -0.02, 0.86]], (t) => 0.32 - t * 0.12, { seg: 16 }), sc);
    k.add(tube([[0, -0.2, 0.05], [0, -0.27, 0.45], [0, -0.26, 0.76]], (t) => 0.23 - t * 0.1, { seg: 14 }), dk);
    k.both(ball(0.1, 14), dk, [0.1, 0.12, 0.98]).both(ball(0.035, 8), glow('#ff8a2a'), [0.115, 0.14, 1.065]);
    k.both(ball(0.115, 16), glow('#ffd23a', 0.7), [0.3, 0.26, 0.22]).both(ball(0.05, 10), BLACK, [0.375, 0.27, 0.3], [0, 0, 0], [0.7, 1.7, 0.9]);
    k.both(tube([[0.18, 0.4, 0.34], [0.36, 0.42, 0.18], [0.4, 0.36, -0.05]], 0.06), dk, [0, 0, 0]);
    k.both(tube([[0.2, 0.4, -0.2], [0.34, 0.72, -0.5], [0.42, 0.82, -0.95], [0.36, 1.05, -1.2]], (t) => 0.1 * (1 - t * 0.95), { seg: 12 }), GOLD, [0, 0, 0]);
    k.both(slab([[0, -0.1], [0.42, 0.18], [0.3, -0.02], [0.45, -0.1], [0.26, -0.16], [0.3, -0.3], [0, -0.2]], 0.05, 0.02), ['#e0483c', 0.4, 0.1], [0.32, 0.02, -0.25], [0, 0.6, 0]);
    for (let j = 0; j < 6; j++) k.add(slab([[-0.1, 0], [0.1, 0], [-0.06, 0.26 - j * 0.02]], 0.06, 0.02), GOLD, [0, 0.48 - j * 0.05 - (j > 3 ? 0.06 : 0), 0.1 - j * 0.16], [0, PI / 2, 0]);
    for (let j = 0; j < 4; j++) k.both(turn([[0, -0.12], [0.032, 0], [0, 0.01]], { seg: 8 }), iv, [0.17 - j * 0.02, -0.11, 0.45 + j * 0.13]);
    k.add(tube([[0, 0.05, -0.3], [0.02, -0.3, -0.55], [0.0, -0.75, -0.42]], (t) => 0.36 + t * 0.06, { seg: 16 }), sc);
  } },
  egg: { act: 'wobble', turn: [0.1, -0.3, 0.06], make(k) {
    const shell = Array.from({ length: 19 }, (_, i, t = i / 18) => [0.56 * sin(PI * t) ** 0.86 * (1.12 - t * 0.34), -0.72 + t * 1.55]);
    k.add(turn(shell, { seg: 34 }), ['#1d8f86', 0.24, 0.4]);
    // scales in rows, gold on the tips
    for (let r = 0; r < 7; r++) for (let j = 0; j < 12; j++) {
      const t = 0.16 + r * 0.105, a = ((j + (r % 2) / 2) / 12) * TAU, q = 0.56 * sin(PI * t) ** 0.86 * (1.12 - t * 0.34) + 0.005;
      k.add(cushion(tear(12, 0.7), 0.34, 3), (r + j) % 5 ? ['#27b3a2', 0.26, 0.45] : GOLD, [q * cos(a), -0.72 + t * 1.55, q * sin(a)], [0, PI / 2 - a, 0], 0.118);
    }
    // it's started
    k.add(tube([[-0.2, 0.42, 0.42], [-0.08, 0.3, 0.52], [-0.02, 0.44, 0.47], [0.1, 0.26, 0.55], [0.17, 0.38, 0.49], [0.27, 0.2, 0.52]], 0.028, { steps: 1, seg: 6 }), glow('#ffdc6a', 1), [0, 0, 0.05]);
    for (let j = 0; j < 26; j++) k.add(tube([[-0.4, 0, 0], [0, 0.06, 0.03], [0.4, -0.02, 0]], 0.026, { seg: 5, steps: 3 }), j % 3 ? ['#d8a848', 0.8, 0] : ['#a87c2c', 0.85, 0], [0.42 * cos(j * 2.4), -0.72 + (j % 5) * 0.035, 0.42 * sin(j * 2.4)], [0.2 * sin(j), -j * 2.4 + PI / 2, 0.25 * sin(j * 3)]);
  } },
  heart: { act: 'beat', turn: [0.05, -0.35, 0], make(k) {
    k.add(cushion(heart(56), 0.9, 10), ['#e0123c', 0.12, 0.25]);
    k.add(sweep(heart(48), [[-0.01, -0.06], [-0.06, -0.03], [-0.06, 0.03], [-0.01, 0.06]]), GOLD);
    k.add(tube(arc(-0.46, 0.4, 0.26, 1.7, 3.3, 9), (t) => 0.035 * sin(PI * t) + 0.004, { steps: 1 }), glow('#ffd8e0', 0.7), [0, 0, 0.37]);
    k.add(slab(starry(5, 0.2, 0.085), 0.08, 0.03), GOLD, [0, 0, 0.46]);
  } },
  sunglasses: { act: 'slide', turn: [0.12, -0.35, 0], make(k) {
    const lens = [...arc(-0.18, 0.16, 0.2, PI / 2, PI, 6), ...arc(0, -0.08, 0.38, PI, TAU, 14, 0.36), ...arc(0.2, 0.18, 0.18, 0, PI / 2, 6)];
    k.both(slab(lens, 0.07, 0.03), ['#0a0a10', 0.05, 0.6], [0.47, 0, 0], [0, 0.1, 0]);
    k.both(sweep(lens, [[0.02, -0.06], [-0.05, -0.05], [-0.05, 0.05], [0.02, 0.06]]), GOLD, [0.47, 0, 0], [0, 0.1, 0]);
    k.add(tube([[-0.12, 0.16, 0], [0, 0.24, 0.03], [0.12, 0.16, 0]], 0.04), GOLD).add(tube([[-0.2, 0.33, 0], [0.2, 0.33, 0]], 0.03), GOLD);
    k.both(tube([[0.84, 0.2, 0], [0.92, 0.2, -0.2], [0.9, 0.18, -0.9], [0.86, -0.06, -1.15]], (t) => 0.035 + t * 0.03), BLACK, [0, 0, 0]);
    k.both(tube([[0.33, 0.16], [0.52, -0.1]], 0.012, { steps: 1 }), glow('#cfe4ff', 0.5), [0, 0, 0.045]);
  } },
  scales: { act: 'tip', turn: [0.1, -0.3, 0], make(k) {
    k.add(turn([[0, -0.9], [0.46, -0.9], [0.46, -0.82], [0.2, -0.72], [0.06, -0.62], [0.045, 0.5], [0.08, 0.56], [0.045, 0.62], [0, 0.78]], { seg: 24 }), GOLD);
    k.add(tube([[-0.82, 0.38], [-0.4, 0.56], [0, 0.54], [0.4, 0.58], [0.82, 0.66]], (t) => 0.035 + 0.03 * sin(PI * t)), GOLD).add(ball(0.09), OLDGOLD, [0, 0.55, 0.04]);
    for (const [x, y, n] of [[-0.82, 0.38, 3], [0.82, 0.66, 1]]) {
      for (let j = 0; j < 3; j++) k.add(tube([[0, 0, 0], [0.3 * cos(j * 2.094 + 0.5), -0.72, 0.3 * sin(j * 2.094 + 0.5)]], 0.01, { steps: 1, seg: 5 }), OLDGOLD, [x, y, 0]);
      k.add(turn([[0, -0.86], [0.2, -0.83], [0.34, -0.72], [0.36, -0.72], [0.22, -0.86], [0, -0.9]], { seg: 24 }), GOLD, [x, y, 0]);
      for (let j = 0; j < n; j++) k.add(drum(0.17, 0.07, { soft: 0.015 }), [['#c8182c', '#1f8f3c', '#23252e'][j], 0.4, 0], [x + 0.03 * j, y - 0.83 + j * 0.072, 0]);
    }
  } },
  mirror: { act: 'glance', turn: [0.05, -0.35, -0.2], make(k) {
    k.add(slab(arc(0, 0.3, 0.52, 0, TAU, 36, 0.6), 0.05, 0.02), ['#e6f2ff', 0.02, 1]);
    k.add(sweep(arc(0, 0.3, 0.52, 0, TAU, 36, 0.6), [[0.03, -0.06], [-0.05, -0.08], [-0.1, 0], [-0.05, 0.08], [0.03, 0.05]]), GOLD);
    for (let j = 0; j < 12; j++) k.add(ball(0.045, 10), OLDGOLD, [0.62 * cos(j * TAU / 12), 0.3 + 0.7 * sin(j * TAU / 12), 0.02]);
    k.add(turn([[0, -1.1], [0.09, -1.06], [0.1, -0.98], [0.055, -0.9], [0.075, -0.65], [0.05, -0.45], [0.1, -0.38], [0, -0.32]], { seg: 16 }), GOLD);
    k.add(slab(starry(4, 0.2, 0.035), 0.02, 0.008), glow('#ffffff', 1), [0.2, 0.55, 0.06]);
    // (the dealer's ace, seen from behind)
    k.add(block(0.34, 0.48, 0.02, 0.03), WHITE, [-0.12, 0.2, 0.05], [0, 0, 0.18]).add(slab(heart(20), 0.02, 0.005), RED, [-0.12, 0.2, 0.065], [0, 0, 0.18], 0.1);
  } },
  beer: { act: 'cheers', turn: [0.15, -0.35, 0], make(k) {
    k.add(drum(0.4, 1.0, { top: 0.44, soft: 0.04, seg: 30 }), ['#f0a01c', 0.12, 0, 0.32], [0, -0.68, 0]);
    for (let j = 0; j < 10; j++) k.add(tube([[0, -0.6], [0, 0.3]], 0.05, { steps: 1, seg: 8 }), see('#fff2d8', 0.3), [0.43 * cos(j * TAU / 10), 0, 0.43 * sin(j * TAU / 10)]);
    const foam = ['#fffaf0', 0.85, 0, 0.08];
    for (let j = 0; j < 12; j++) k.add(ball(0.15 + 0.03 * sin(j * 5), 12), foam, [0.33 * cos(j * TAU / 12), 0.42 + 0.04 * sin(j * 3), 0.33 * sin(j * TAU / 12)]);
    k.add(ball(0.3, 16), foam, [0, 0.46, 0]).add(tube([[0.3, 0.4, 0.32], [0.33, 0.15, 0.36], [0.32, -0.02, 0.35]], (t) => 0.075 - t * 0.02), foam);
    k.add(tube([[0.42, 0.22], [0.78, 0.2], [0.84, -0.12], [0.74, -0.42], [0.42, -0.46]], 0.075, { seg: 14 }), see('#fff6e4', 0.62));
    k.add(turn([[0.4, -0.74], [0.49, -0.74], [0.49, -0.6], [0.47, 0.44], [0.5, 0.5], [0.45, 0.52]], { seg: 30 }), GLASS);
  } },
  waterglass: { act: 'slosh', turn: [0.2, -0.3, 0], make(k) {
    k.add(drum(0.36, 1.0, { top: 0.44, soft: 0.05, seg: 30 }), see('#4ab4ff', 0.62), [0, -0.72, 0]);
    for (const [x, y, z, r] of [[-0.12, 0.2, 0.08, 0.5], [0.16, 0.14, -0.04, 1.1], [0.02, -0.08, 0.14, 2]]) k.add(block(0.28, 0.28, 0.28, 0.05), see('#e8f8ff', 0.6), [x, y, z], [r, r * 0.7, r * 0.3]);
    k.add(turn([[0.02, -0.02], [0.27, -0.02], [0.3, 0.02], [0.27, 0.05], [0, 0.05]], { seg: 20 }), ['#ffd83a', 0.5, 0, 0.1], [0.42, 0.62, 0], [1.3, 0, 0.5]);
    k.add(tube([[-0.05, -0.55, 0.05], [-0.22, 0.75, -0.05], [-0.42, 0.95, -0.05]], 0.035), PINK);
    k.add(turn([[0, -0.82], [0.4, -0.82], [0.42, -0.78], [0.5, 0.6], [0.47, 0.6], [0.4, -0.74], [0, -0.74]], { seg: 32 }), GLASS);
  } },
  whiskey: { act: 'slosh', turn: [0.25, -0.4, 0], make(k) {
    k.add(drum(0.52, 0.4, { soft: 0.06, seg: 28 }), ['#c8620e', 0.08, 0, 0.3, 0.86], [0, -0.5, 0]);
    k.add(block(0.42, 0.42, 0.42, 0.06), see('#f4fbff', 0.5), [0.08, -0.12, 0.05], [0.5, 0.7, 0.25]);
    for (let j = 0; j < 12; j++) k.add(slab([[-0.11, -0.3], [0.11, -0.3], [0.11, 0.02], [0, 0.16], [-0.11, 0.02]], 0.07, 0.03), see('#ffffff', 0.32), [0.59 * cos(j * TAU / 12), -0.25, 0.59 * sin(j * TAU / 12)], [0, PI / 2 - j * TAU / 12, 0]);
    k.add(turn([[0, -0.66], [0.55, -0.66], [0.6, -0.6], [0.63, 0.45], [0.66, 0.48], [0.61, 0.5], [0.57, -0.48], [0, -0.52]], { seg: 34 }), GLASS);
    k.add(tube([[-0.62, 0.72, 0.0], [0.05, 0.6, 0.18], [0.72, 0.5, 0.3]], 0.085, { seg: 12 }), LEATHER, [0, 0.02, 0]).add(ball(0.09, 12), glow('#ff7a2a', 1), [0.74, 0.515, 0.305]).add(hoop(0.09, 0.02, { n: 14 }), GOLD, [-0.3, 0.68, 0.1], [0, 1.35, 0]);
  } },
  discoball: { act: 'spin', turn: [0.15, 0, 0.08], make(k) {
    const tile = square(0.118, 0.106);
    k.add(ball(0.605, 28), ['#2a2d36', 0.5, 0.6]);
    for (let r = 1; r < 14; r++) {
      const e = (r / 14 - 0.5) * PI, n = max(4, Math.round(28 * cos(e)));
      for (let j = 0; j < n; j++) {
        const a = (j / n) * TAU, h = (r * 7 + j * 3) % 11;
        k.add(tile, h === 0 ? ['#ff7ad8', 0.08, 1, 0.35] : h === 4 ? ['#7ad8ff', 0.08, 1, 0.35] : h === 7 ? ['#ffe07a', 0.08, 1, 0.3] : ['#eef3ff', 0.06, 1], [0.618 * cos(e) * sin(a), 0.618 * sin(e), 0.618 * cos(e) * cos(a)], [0, a, 0]);
        // (leant back with the ball it's stuck on)
        const g = k.parts.at(-1);
        g.g = lean(tile, -e);
      }
    }
    k.add(drum(0.13, 0.14), GOLD, [0, 0.58, 0]).add(hoop(0.07, 0.022, { n: 16 }), GOLD, [0, 0.78, 0]).add(tube([[0, 0.84], [0, 1.02]], 0.015), STEEL);
  } },
  spiral: { act: 'swirl', turn: [0.1, -0.25, 0], make(k) {
    for (const [o, c, d] of [[0, '#8a4dff', 1], [TAU / 3, '#38c8ff', 0.9], [(2 * TAU) / 3, '#ff5fd0', 0.8]]) {
      k.add(tube(Array.from({ length: 34 }, (_, i, t = i / 33, a = o + t * TAU * 1.35) => [(0.06 + t * 0.92) * cos(a), (0.06 + t * 0.92) * sin(a), 0.42 - t * 0.55]), (t) => 0.035 + 0.085 * sin(PI * min(1, t * 1.1)) , { steps: 1, seg: 12 }), [c, 0.25, 0.3, 0.55]);
    }
    k.add(ball(0.14, 18), glow('#ffffff', 1), [0, 0, 0.42]);
    for (let j = 0; j < 8; j++) k.add(slab(starry(5, 0.09, 0.04), 0.04, 0.012), GOLD, [0.92 * cos(j * 0.785 + 0.3), 0.92 * sin(j * 0.785 + 0.3), 0.12], [0, 0, j], 0.6 + (j % 3) * 0.3);
  } },
  pants: { act: 'stretch', turn: [0.08, -0.3, 0], make(k) {
    const cl = ['#e8472c', 0.72, 0], dk = ['#b02c18', 0.75, 0];
    // shorts, with something on the seat
    k.add(turn([[0.5, 0.5], [0.52, 0.42], [0.58, 0.1], [0.6, -0.12], [0.2, -0.2]].reverse(), { seg: 28 }), cl, [0, 0, 0], [0, 0, 0], [1, 1, 0.62]);
    k.both(turn([[0.29, -0.72], [0.35, -0.72], [0.355, -0.62], [0.33, -0.2], [0.3, 0.05]], { seg: 24 }), cl, [0.29, 0, 0], [0, 0, 0.1], [1, 1, 0.9]);
    k.both(turn([[0.34, -0.73], [0.375, -0.72], [0.375, -0.62], [0.35, -0.61]], { seg: 24 }), WHITE, [0.29, 0, 0], [0, 0, 0.1], [1, 1, 0.9]);
    k.add(turn([[0.47, 0.4], [0.535, 0.41], [0.53, 0.55], [0.46, 0.55]], { seg: 28 }), WHITE, [0, 0, 0], [0, 0, 0], [1, 1, 0.62]);
    k.add(turn([[0, 0.42], [0.47, 0.44]], { seg: 24 }), dk, [0, 0, 0], [0, 0, 0], [1, 1, 0.62]);
    k.add(tube([[-0.05, 0.44, 0.36], [-0.13, 0.25, 0.39], [-0.1, 0.12, 0.4]], 0.022), WHITE).add(tube([[0.05, 0.44, 0.36], [0.12, 0.27, 0.39], [0.16, 0.16, 0.4]], 0.022), WHITE);
    const goo = ['#fff3a0', 0.08, 0, 0.12, 0.9];
    for (const [x, l] of [[-0.42, 0.34], [-0.14, 0.5], [0.12, 0.28], [0.4, 0.46]]) k.add(tube([[x, -0.62, 0.3], [x * 1.04, -0.62 - l * 0.5, 0.31], [x * 1.05, -0.62 - l, 0.3]], (t) => 0.05 + 0.04 * abs(t - 0.5) ** 1.4 * 2), goo).add(ball(0.075, 12), goo, [x * 1.05, -0.64 - l, 0.3]);
  } },
  bullhead: { act: 'nod', turn: [0.12, -0.45, 0], make(k) {
    const fur = ['#5b2d17', 0.8, 0], dk = ['#3a1a0c', 0.85, 0], nose = ['#e79a92', 0.4, 0];
    k.add(ball(0.46, 24), fur, [0, 0.16, 0], [0, 0, 0], [0.95, 1.05, 0.85]);
    k.add(tube([[0, 0.05, 0.12], [0, -0.3, 0.32], [0, -0.52, 0.4]], (t) => 0.37 - t * 0.07, { seg: 18 }), fur);
    k.add(ball(0.33, 20), nose, [0, -0.52, 0.42], [0.3, 0, 0], [1.02, 0.72, 0.72]);
    k.both(ball(0.065, 12), BLACK, [0.14, -0.46, 0.65], [0, 0, 0], [1, 0.8, 0.6]);
    k.add(hoop(0.15, 0.03), GOLD, [0, -0.7, 0.66], [0.25, 0, 0]);
    k.both(ball(0.085, 14), WHITE, [0.27, 0.16, 0.34]).both(ball(0.045, 10), BLACK, [0.285, 0.15, 0.41]);
    k.both(tube([[0.12, 0.33, 0.41], [0.38, 0.24, 0.36]], 0.05), dk, [0, 0, 0]);
    k.both(tube([[0.3, 0.42, 0], [0.72, 0.42, 0.04], [0.98, 0.66, 0.1], [0.94, 1.0, 0.16]], (t) => 0.13 * (1 - t * 0.92), { seg: 14 }), ['#f0e2c0', 0.32, 0], [0, 0, 0]);
    k.both(slab(tear(18, 0.5), 0.2, 0.09), fur, [0.62, 0.22, -0.05], [0.2, 0.3, 1.75], 0.24);
    for (let j = 0; j < 9; j++) k.add(tube([[0, 0.12, 0], [0.04 * sin(j * 3), -0.02, 0.1], [0.05 * sin(j * 5), -0.17, 0.09]], (t) => 0.06 * (1.1 - t)), dk, [(j - 4) * 0.055, 0.5 + 0.03 * sin(j * 4), 0.24]);
  } },
  target: { act: 'thunk', turn: [0.08, -0.55, 0], make(k) {
    const rings = [[0.92, '#f4f1ea'], [0.74, '#c8182c'], [0.55, '#f4f1ea'], [0.37, '#c8182c'], [0.18, '#ffc93c']];
    rings.forEach(([r, c], j) => k.add(turn([[0, 0], [r, 0], [r, 0.05], [r - 0.02, 0.07], [0, 0.07]], { seg: 40 }), [c, 0.55, 0], [0, 0, j * 0.03 - 0.1], [PI / 2, 0, 0]));
    k.add(hoop(0.93, 0.055, { n: 40 }), WOOD, [0, 0, -0.06]);
    // one in the middle
    k.add(tube([[0, 0, 0.02], [0.02, 0.05, 0.3]], (t) => 0.012 + t * 0.03), CHROME).add(tube([[0.02, 0.05, 0.3], [0.04, 0.11, 0.62]], 0.045, { seg: 12 }), GOLD).add(tube([[0.04, 0.11, 0.6], [0.06, 0.16, 0.88]], 0.02), BLACK);
    for (let j = 0; j < 4; j++) k.add(slab([[0, 0], [0.3, 0], [0.36, 0.17], [0.08, 0.14]], 0.015, 0.005), j % 2 ? RED : WHITE, [0.055, 0.145, 0.8], [j * PI / 2, PI * 0.5 + 0.18, 0], 0.95);
  } },
  pongball: { act: 'bounce', turn: [0.2, -0.3, 0], make(k) {
    const cup = ['#d2122a', 0.32, 0];
    k.add(turn([[0, -0.85], [0.33, -0.85], [0.36, -0.8], [0.4, -0.5], [0.41, -0.48], [0.5, 0.12], [0.54, 0.14], [0.54, 0.2], [0.49, 0.2], [0.45, 0.12], [0.33, -0.78], [0, -0.78]], { seg: 34 }), cup);
    k.add(turn([[0, 0.02], [0.45, 0.02]], { seg: 30 }), ['#f0b030', 0.15, 0, 0.1]);
    k.add(ball(0.24, 26), ['#ffffff', 0.35, 0, 0.12], [0.14, 0.72, 0.1]).add(hoop(0.241, 0.006, { n: 30, seg: 6 }), ['#c9c9c9', 0.5, 0], [0.14, 0.72, 0.1], [1.2, 0.4, 0]);
    for (const [x, y, s] of [[-0.56, 0.35, 0.8], [-0.36, 0.62, 0.6], [-0.14, 0.76, 0.42]]) k.add(ball(0.09, 12), ['#ffffff', 0.5, 0, 0.3, 0.4], [x, y, 0], [0, 0, 0], s);
    for (let j = 0; j < 6; j++) k.add(ball(0.045, 10), ['#f0b030', 0.1, 0, 0.2], [0.3 * cos(j * 1.05), 0.24 + 0.06 * sin(j * 4), 0.3 * sin(j * 1.05)]);
  } },
  goggles: { act: 'scan', turn: [0.1, -0.4, 0], make(k) {
    k.add(slab([...arc(0.5, 0, 0.42, -PI / 2, PI / 2, 12), ...arc(-0.5, 0, 0.42, PI / 2, PI * 1.5, 12)], 0.3, 0.12), ['#23302a', 0.6, 0]);
    k.both(turn([[0.2, 0.0], [0.33, 0], [0.33, 0.4], [0.29, 0.44], [0.25, 0.44], [0.25, 0.3]], { seg: 26 }), ['#1a211d', 0.45, 0.3], [0.44, 0, 0.1], [PI / 2, 0, 0]);
    k.both(turn([[0.25, 0.4], [0.31, 0.45], [0.34, 0.41]], { seg: 26 }), STEEL, [0.44, 0, 0.1], [PI / 2, 0, 0]);
    k.both(ball(0.26, 22), ['#37ff6a', 0.08, 0, 0.75], [0.44, 0, 0.38], [0, 0, 0], [1, 1, 0.42]);
    k.add(block(0.28, 0.2, 0.3, 0.05), STEEL, [0, 0.33, 0.1]).add(ball(0.06, 10), glow('#ff3a2a', 1), [0, 0.35, 0.26]);
    k.both(tube([[0.9, 0, -0.05], [1.02, 0, -0.4], [0.7, 0, -0.85], [0, 0, -1.0]], 0.15, { seg: 12 }), RUBBER, [0, 0, 0], [0, 0, 0], [1, 1, 1]);
  } },
  gloves: { act: 'grab', turn: [0.1, -0.25, 0], make(k) {
    const bl = ['#1d2230', 0.5, 0], pad = ['#ff9a2a', 0.18, 0, 0.12];
    const hand = (s, x, rz) => {
      const put = (g, m, at, r = [0, 0, 0], z = 1) => { const c = cos(rz), n = sin(rz); k.add(g, m, [x + (at[0] * s * c - at[1] * n), at[0] * s * n + at[1] * c, at[2]], [r[0], r[1] * s, rz + r[2] * s], [z * s, z, z]); };
      put(slab(plate(0.52, 0.56, 0.16), 0.22, 0.1), bl, [0, 0, 0]);
      [[-0.19, 0.42, 0.12], [-0.065, 0.5, 0.03], [0.065, 0.47, -0.05], [0.19, 0.36, -0.14]].forEach(([fx, h, a]) => {
        put(tube([[fx, 0.2, 0], [fx - a * 0.6, 0.24 + h * 0.55, 0.02], [fx - a, 0.24 + h, 0.1]], 0.07, { seg: 10 }), bl, [0, 0, 0]);
        put(ball(0.052, 10), pad, [fx - a, 0.24 + h - 0.02, 0.15]);
      });
      put(tube([[-0.2, -0.08, 0.02], [-0.42, 0.08, 0.06], [-0.46, 0.3, 0.12]], 0.08, { seg: 10 }), bl, [0, 0, 0]);
      put(ball(0.058, 10), pad, [-0.46, 0.3, 0.18]);
      put(slab(plate(0.34, 0.3, 0.1), 0.06, 0.025), pad, [0, 0, 0.11]);
      put(turn([[0.2, -0.56], [0.25, -0.56], [0.23, -0.4], [0.24, -0.24]], { seg: 18 }), RED, [0, 0, 0]);
    };
    hand(1, 0.42, -0.2);
    hand(-1, -0.42, 0.2);
    k.add(block(0.3, 0.16, 0.05, 0.02), ['#3d9a50', 0.6, 0], [0, 0.72, 0.18], [0.3, 0, 0.5]).add(drum(0.1, 0.03), GOLD, [0.02, 0.98, 0.2], [1.2, 0, 0.3]);
  } },
  scooter: { act: 'rev', turn: [0.12, 0.6, 0], make(k) {
    const body = ['#c01830', 0.2, 0.3];
    // the mobility scooter, in profile, front to the right
    const wheel = (x, r) => { for (const z of [-0.3, 0.3]) k.add(hoop(r * 0.72, r * 0.3, { n: 24 }), RUBBER, [x, -0.62 + r * 0.02, z]).add(drum(r * 0.55, 0.12), CHROME, [x, -0.62, z - 0.06], [PI / 2, 0, 0]); };
    wheel(-0.52, 0.26);
    wheel(0.66, 0.22);
    k.add(slab([[-0.85, -0.5], [0.62, -0.52], [0.7, -0.4], [-0.1, -0.38], [-0.28, -0.12], [-0.86, -0.1]], 0.52, 0.06), body);
    k.add(slab([[0.44, -0.42], [0.72, -0.42], [0.62, 0.34], [0.5, 0.36]], 0.3, 0.06), body);
    k.add(tube([[0.54, 0.3, 0], [0.44, 0.58, 0]], 0.04), CHROME).add(tube([[0.42, 0.56, -0.34], [0.46, 0.62, 0], [0.42, 0.56, 0.34]], 0.04), BLACK);
    k.add(block(0.6, 0.16, 0.5, 0.06), LEATHER, [-0.5, 0.0, 0]).add(block(0.16, 0.6, 0.48, 0.06), LEATHER, [-0.82, 0.3, 0], [0, 0, 0.14]);
    k.add(ball(0.11, 16), glow('#fff3c0', 1), [0.66, 0.16, 0], [0, 0, 0], [0.7, 1, 1]);
    // the basket, and the button
    k.add(block(0.3, 0.24, 0.42, 0.03), ['#c79a5a', 0.8, 0], [0.86, 0.36, 0]).add(ball(0.11, 12), ['#ff86b0', 0.9, 0], [0.84, 0.52, 0.06]);
    k.add(drum(0.09, 0.06), CHROME, [0.47, 0.62, 0.12]).add(drum(0.065, 0.07), glow('#ff2020', 0.9), [0.47, 0.67, 0.12]);
    for (const [y, l] of [[-0.3, 0.4], [-0.42, 0.3]]) k.add(turn([[0.02, 0], [0.09, 0.14], [0.055, 0.3], [0, l]], { seg: 12 }), glow('#ff8a1a', 0.95), [-0.9, y, 0.1], [0, 0, PI / 2]);
  } },
  haybale: { act: 'hop', turn: [0.3, -0.6, 0], make(k) {
    const st = [['#e8bc45', 0.75, 0.15, 0.05], ['#c8952c', 0.8, 0.1], ['#ffdb70', 0.6, 0.35, 0.06]];
    k.add(block(1.3, 0.72, 0.8, 0.08), st[1]);
    for (let j = 0; j < 90; j++) {
      const f = j % 3, u = ((j * 0.618) % 1) * 2 - 1, v = ((j * 0.3247) % 1) * 2 - 1, a = 0.35 * sin(j * 7);
      const at = f === 0 ? [u * 0.56, v * 0.3, 0.41] : f === 1 ? [u * 0.56, 0.37, v * 0.34] : [0.66, v * 0.3, u * 0.34];
      k.add(tube([[-0.15, 0, 0], [0.02, 0.02, 0.02], [0.16, -0.01, 0.045]], 0.018, { seg: 5, steps: 2 }), st[j % 3], at, f === 0 ? [0, 0, a] : f === 1 ? [-PI / 2, 0, a] : [0, PI / 2, a]);
    }
    for (const x of [-0.32, 0.32]) k.add(sweep(plate(0.76, 0.84, 0.08), [[-0.03, -0.035], [-0.03, 0.035], [0.02, 0.035], [0.02, -0.035]], { closed: true }), RED, [x, 0, 0], [0, PI / 2, PI / 2]);
    k.add(slab(starry(5, 0.2, 0.085), 0.1, 0.03), GOLD, [0, 0.06, 0.46]);
  } },
  goatcape: { act: 'fly', turn: [0.08, 0.55, 0], make(k) {
    const fur = ['#f2ece0', 0.85, 0], dk = ['#b9ab96', 0.85, 0];
    k.add(tube([[-0.42, 0, 0], [0, 0.03, 0], [0.34, 0.04, 0]], (t) => 0.27 + 0.03 * sin(PI * t), { seg: 18 }), fur);
    k.add(tube([[0.38, 0.12, 0], [0.56, 0.4, 0], [0.68, 0.56, 0]], (t) => 0.18 - t * 0.04), fur);
    k.add(tube([[0.62, 0.62, 0], [0.86, 0.54, 0], [0.98, 0.46, 0]], (t) => 0.165 - t * 0.055, { seg: 14 }), fur);
    k.add(ball(0.06, 10), PINK, [1.08, 0.47, 0]).add(tube([[0.9, 0.38, 0], [0.88, 0.22, 0], [0.92, 0.1, 0]], (t) => 0.05 * (1.05 - t)), dk);
    for (const z of [-1, 1]) {
      k.add(tube([[0.6, 0.74, 0.08 * z], [0.52, 0.98, 0.12 * z], [0.32, 1.08, 0.16 * z], [0.18, 0.98, 0.18 * z]], (t) => 0.055 * (1 - t * 0.85)), ['#7c6a52', 0.4, 0]);
      k.add(ball(0.035, 8), BLACK, [0.8, 0.66, 0.13 * z]).add(slab(tear(14, 0.5), 0.14, 0.06), dk, [0.58, 0.64, 0.24 * z], [0.7 * z, 0, 2.2], 0.16);
      k.add(tube([[0.3, -0.1, 0.15 * z], [0.5 + 0.08 * z, -0.42, 0.16 * z], [0.44 + 0.2 * z, -0.72, 0.16 * z]], (t) => 0.075 - t * 0.025), fur).add(ball(0.06, 10), BLACK, [0.44 + 0.2 * z, -0.76, 0.16 * z]);
      k.add(tube([[-0.42, -0.08, 0.15 * z], [-0.5 - 0.1 * z, -0.4, 0.16 * z], [-0.62 + 0.14 * z, -0.7, 0.16 * z]], (t) => 0.09 - t * 0.04), fur).add(ball(0.06, 10), BLACK, [-0.62 + 0.14 * z, -0.74, 0.16 * z]);
    }
    k.add(cloth(grid(9, 9, (v, u) => [0.42 - v * 1.35, 0.3 + v * 0.42 + 0.09 * sin(v * 7 + u * 2) - abs(u - 0.5) * 0.28 * (1 - v * 0.5), (u - 0.5) * (0.5 + v * 0.75)])), ['#d5122e', 0.55, 0.05]);
    k.add(tube(arc(0, 0, 0.215, 0, TAU, 20), 0.035, { steps: 1, closed: true }), GOLD, [0.46, 0.2, 0], [PI / 2 + 0.2, 0.9, 0]);
  } },
  television: { act: 'flicker', turn: [0.12, -0.4, 0], make(k) {
    k.add(block(1.5, 1.05, 0.72, 0.14), WOOD, [0, 0, -0.1]);
    k.add(sweep(plate(1.02, 0.8, 0.16), [[0.03, 0.02], [-0.02, 0.09], [-0.07, 0.09], [-0.1, 0.0]]), GOLD, [-0.15, 0, 0.26]);
    k.add(slab(plate(1.0, 0.78, 0.18), 0.1, 0.05), ['#3a8cff', 0.1, 0, 0.55], [-0.15, 0, 0.27]);
    k.add(slab(starry(5, 0.3, 0.125), 0.06, 0.02), glow('#ffe23a', 1), [-0.15, -0.01, 0.35]);
    for (const [y, r] of [[0.28, 0.095], [0.02, 0.095]]) k.add(drum(r, 0.1), GOLD, [0.58, y, 0.25], [PI / 2, 0, 0]).add(block(0.03, r * 1.7, 0.04, 0.01), BLACK, [0.58, y, 0.36], [0, 0, y * 5]);
    for (let j = 0; j < 4; j++) k.add(tube([[0.48, 0], [0.68, 0]], 0.014, { steps: 1, seg: 6 }), BLACK, [0, -0.2 - j * 0.07, 0.27]);
    k.both(tube([[0.03, 0.5, -0.1], [0.42, 1.02, -0.14]], 0.018), CHROME, [0, 0, 0]).both(ball(0.045, 10), CHROME, [0.42, 1.02, -0.14]).add(ball(0.12, 14), BLACK, [0, 0.52, -0.1], [0, 0, 0], [1, 0.6, 1]);
    k.both(tube([[0.5, -0.5, 0.05], [0.62, -0.78, 0.12]], (t) => 0.05 - t * 0.02), WOOD, [0, 0, 0]);
  } },
  umbrella: { act: 'twirl', turn: [0.25, -0.3, 0.25], make(k) {
    // eight panels, red and white, and the rain's no trouble
    for (let j = 0; j < 8; j++) {
      const a0 = (j / 8) * TAU;
      k.add(cloth(grid(7, 5, (v, u) => { const a = a0 + (u * TAU) / 8, e = v * 1.35, dip = 1 - 0.07 * v * sin(PI * u); return [0.95 * sin(e) * cos(a) * dip, 0.1 + 0.72 * cos(e) - 0.05 * v * (1 - sin(PI * u)), 0.95 * sin(e) * sin(a) * dip]; })), j % 2 ? WHITE : ['#d5122e', 0.45, 0]);
      k.add(ball(0.03, 8), GOLD, [0.93 * cos(a0), 0.2, 0.93 * sin(a0)]);
    }
    k.add(tube([[0, 0.8, 0], [0, -0.7, 0], [0.04, -0.9, 0], [0.18, -0.96, 0], [0.28, -0.84, 0]], 0.035), CHROME).add(tube([[0, -0.62, 0], [0.0, -0.78, 0], [0.06, -0.93, 0], [0.18, -0.97, 0], [0.28, -0.84, 0]], 0.058), WOOD).add(turn([[0.06, 0.78], [0.03, 0.86], [0, 0.98]], { seg: 12 }), GOLD);
  } },
  lips: { act: 'kiss', turn: [0.05, -0.3, 0], make(k) {
    const red = ['#e00a34', 0.12, 0.1];
    k.add(tube([[-0.82, 0.02, 0], [-0.45, 0.26, 0.12], [-0.16, 0.38, 0.2], [0, 0.29, 0.21], [0.16, 0.38, 0.2], [0.45, 0.26, 0.12], [0.82, 0.02, 0]], (t) => 0.03 + 0.15 * sin(PI * t) ** 0.7, { seg: 16 }), red);
    k.add(tube([[-0.8, 0.0, 0], [-0.42, -0.24, 0.12], [0, -0.35, 0.22], [0.42, -0.24, 0.12], [0.8, 0.0, 0]], (t) => 0.03 + 0.2 * sin(PI * t) ** 0.8, { seg: 16 }), red);
    k.add(slab([...arc(0, 0.04, 0.6, 0, PI, 16, 0.2), ...arc(0, 0.04, 0.6, PI, TAU, 16, 0.16)], 0.08, 0.03), BLACK, [0, 0, 0.03]);
    for (let j = -2; j <= 2; j++) k.add(block(0.15, 0.15, 0.09, 0.04), WHITE, [j * 0.155, 0.12 - abs(j) * 0.015, 0.1]);
    k.add(tube([[-0.3, -0.27, 0.36], [-0.12, -0.32, 0.41]], 0.02), glow('#ffd8e0', 0.6));
    k.add(cushion(heart(24), 0.7, 5), PINK, [0.7, 0.6, 0.1], [0, 0, -0.3], 0.19).add(cushion(heart(24), 0.7, 5), PINK, [0.92, 0.28, 0.1], [0, 0, -0.4], 0.11);
  } },
  cookie: { act: 'bite', turn: [0.45, -0.3, 0], make(k) {
    const o = [...arc(0, 0, 0.8, 0.95, TAU + 0.35, 34)];
    // (Grandma's: somebody's been at it already)
    const bite = [...arc(0.62, 0.62, 0.2, -0.95, -2.2, 5), ...arc(0.42, 0.72, 0.17, -1.0, -3.0, 5)];
    k.add(slab([...o, ...bite.filter(([x, y]) => hypot(x, y) < 0.76)], 0.26, 0.11), ['#c98a45', 0.88, 0]);
    for (let j = 0; j < 15; j++) {
      const a = j * 2.4, r = 0.68 * sqrt((j + 0.6) / 15);
      if (r * cos(a) > 0.28 && r * sin(a) > 0.28) continue;
      k.add(ball(0.09, 10), ['#3a1c0e', 0.4, 0], [r * cos(a), r * sin(a), 0.12], [j, j, 0], [1, 0.8, 0.62]);
      k.add(ball(0.055, 8), ['#dba25c', 0.9, 0], [r * cos(a + 0.4), r * sin(a + 0.4), 0.12], [0, 0, 0], [1.3, 1, 0.45]);
    }
    for (const [x, y] of [[0.62, 0.5], [0.76, 0.7], [0.5, 0.78]]) k.add(ball(0.04, 6), ['#c98a45', 0.9, 0], [x, y, 0.05]);
  } },
  iou: { act: 'wave', turn: [0.08, -0.3, 0.08], make(k) {
    // a napkin, signed Dave
    k.add(cloth(grid(9, 9, (v, u) => [(u - 0.5) * 1.5, (0.5 - v) * 1.1, 0.09 * sin(u * 5 + v * 2) + (v > 0.85 && u > 0.7 ? 0.14 * (u - 0.7) * 3 : 0)])), ['#f6efdf', 0.9, 0]);
    write(k, 'IOU', { w: 0.95, at: [0, 0.16, 0.12], mat: ['#1b3fa8', 0.4, 0], thick: 0.15, deep: 0.4 });
    k.add(tube([[-0.5, -0.26, 0.1], [-0.36, -0.14, 0.12], [-0.3, -0.34, 0.12], [-0.14, -0.2, 0.11], [0, -0.32, 0.08], [0.16, -0.2, 0.06], [0.4, -0.28, 0.07]], 0.018, { seg: 6 }), ['#1b3fa8', 0.4, 0], [0, 0, 0.03]);
    k.add(tube([[0.32, -0.42, 0.18], [0.72, 0.1, 0.36]], 0.05, { seg: 12, steps: 1 }), ['#1d4fd0', 0.25, 0]).add(turn([[0, -0.12], [0.05, 0], [0, 0.01]], { seg: 10 }), GOLD, [0.305, -0.44, 0.173], [0.3, 0, -0.65]);
    k.add(hoop(0.26, 0.02, { n: 30, flat: 0.4 }), ['#8a5a2a', 0.8, 0, 0, 0.55], [0.4, 0.28, 0.1]);
    k.add(drum(0.2, 0.06), GOLD, [-0.58, -0.42, 0.12], [1.2, 0, 0.2]);
  } },
  velvetrope: { act: 'swing', turn: [0.12, -0.3, 0], make(k) {
    for (const x of [-0.72, 0.72]) k.add(turn([[0, -0.85], [0.28, -0.85], [0.28, -0.79], [0.1, -0.72], [0.05, -0.66], [0.045, 0.42], [0.1, 0.46], [0.1, 0.54], [0.05, 0.58], [0.12, 0.68], [0.1, 0.78], [0, 0.82]], { seg: 24 }), GOLD, [x, 0, 0]);
    k.add(tube([[-0.62, 0.46, 0.04], [-0.38, 0.08, 0.1], [0, -0.08, 0.12], [0.38, 0.08, 0.1], [0.62, 0.46, 0.04]], 0.085, { seg: 14, steps: 8 }), ['#a80c28', 0.85, 0]);
    k.both(tube([[0.62, 0.46, 0.04], [0.55, 0.36, 0.055]], 0.1), GOLD, [0, 0, 0]);
    // VIPs only: the shades on the middle of it
    k.both(slab([...arc(0, 0, 0.17, PI, TAU, 12), [0.17, 0.09], [-0.17, 0.09]], 0.05, 0.02), ['#0a0a10', 0.05, 0.5], [0.2, 0.42, 0.1]).add(tube([[-0.4, 0.5], [0.4, 0.5]], 0.028, { steps: 1 }), BLACK, [0, 0, 0.1]);
    k.add(slab(starry(5, 0.17, 0.07), 0.08, 0.03), GOLD, [0, 0.82, 0.05]);
  } },
  wallet: { act: 'open', turn: [0.25, -0.4, 0.05], make(k) {
    for (let j = 0; j < 4; j++) k.add(block(1.05, 0.52, 0.022, 0.02), [['#58a868', '#6cba7a', '#4c9a5c', '#7ac688'][j], 0.7, 0], [0.04 * j - 0.04, 0.32 + j * 0.05, -0.02 - j * 0.045], [0, 0, 0.05 - j * 0.04]);
    k.add(block(1.3, 0.86, 0.1, 0.08), LEATHER, [0, 0, 0.1]).add(block(1.3, 0.92, 0.1, 0.08), ['#562c14', 0.55, 0], [0, 0.03, -0.24]).add(block(1.28, 0.12, 0.4, 0.05), LEATHER, [0, -0.4, -0.07]);
    k.add(sweep(plate(1.18, 0.74, 0.06), [[0, 0], [0.008, 0.012], [0.016, 0]]), ['#e0b070', 0.7, 0], [0, 0, 0.152]);
    k.add(slab(starry(5, 0.17, 0.07), 0.05, 0.02), GOLD, [0, 0.02, 0.17]).add(drum(0.13, 0.04), GOLD, [0.5, -0.5, 0.24], [1.3, 0, 0.2]).add(drum(0.13, 0.04), GOLD, [0.28, -0.52, 0.3], [1.45, 0, -0.2]);
  } },
  taxi: { act: 'drive', turn: [0.18, 0.55, 0], make(k) {
    const y = ['#ffc014', 0.18, 0.15];
    k.add(slab([[-1, -0.3], [1, -0.3], [1.02, -0.06], [0.92, 0.06], [0.5, 0.11], [-0.86, 0.12], [-1, 0.02]], 0.82, 0.09), y);
    k.add(slab([[-0.66, 0.08], [0.46, 0.08], [0.22, 0.46], [-0.42, 0.48]], 0.7, 0.07), y).add(slab([[-0.55, 0.12], [0.36, 0.12], [0.18, 0.41], [-0.38, 0.42]], 0.72, 0.01), ['#16202c', 0.06, 0.3]).add(block(0.05, 0.34, 0.735, 0.01), y, [-0.1, 0.27, 0]);
    for (const x of [-0.58, 0.58]) for (const z of [-0.4, 0.4]) k.add(hoop(0.14, 0.07, { n: 20 }), RUBBER, [x, -0.3, z]).add(drum(0.1, 0.09), CHROME, [x, -0.3, z - 0.045], [PI / 2, 0, 0]);
    for (const z of [-1, 1]) for (let j = 0; j < 12; j++) for (const q of [0, 1]) k.add(square(0.076, 0.076), (j + q) % 2 ? BLACK : WHITE, [-0.45 + j * 0.076, -0.08 + q * 0.076, 0.418 * z], [0, z < 0 ? PI : 0, 0]);
    k.add(block(0.36, 0.15, 0.2, 0.04), ['#fff6d0', 0.4, 0, 0.75], [-0.1, 0.57, 0]);
    for (const z of [-0.28, 0.28]) k.add(ball(0.085, 12), glow('#fffbe0', 1), [1.0, -0.06, z], [0, 0, 0], [0.4, 1, 1]).add(ball(0.06, 10), glow('#ff2a2a', 0.8), [-1.0, -0.04, z], [0, 0, 0], [0.4, 1, 1]);
    k.add(tube([[1.02, -0.24, -0.42], [1.07, -0.24, 0], [1.02, -0.24, 0.42]], 0.045), CHROME);
  } },
  gradcap: { act: 'toss', turn: [0.35, -0.4, 0.08], make(k) {
    const bk = ['#17171f', 0.7, 0];
    k.add(slab(plate(1.3, 1.3, 0.03), 0.07, 0.02), bk, [0, 0.12, 0], [PI / 2, 0, PI / 4]);
    k.add(turn([[0.38, -0.35], [0.46, -0.35], [0.44, 0.1], [0, 0.1]], { seg: 28 }), bk).add(turn([[0.462, -0.35], [0.475, -0.33], [0.468, -0.22], [0.455, -0.21]], { seg: 28 }), GOLD);
    k.add(drum(0.06, 0.06), GOLD, [0, 0.15, 0]).add(tube([[0, 0.19, 0], [0.4, 0.18, 0.28], [0.68, 0.15, 0.48], [0.74, -0.05, 0.52], [0.74, -0.3, 0.52]], 0.022), GOLD);
    for (let j = 0; j < 9; j++) k.add(tube([[0, 0, 0], [0.05 * cos(j * 0.7), -0.28, 0.05 * sin(j * 0.7)]], 0.02, { seg: 5, steps: 1 }), GOLD, [0.74, -0.3, 0.52]);
    k.add(ball(0.06, 10), OLDGOLD, [0.74, -0.3, 0.52]).add(slab(starry(5, 0.2, 0.09), 0.09, 0.03), glow('#ffd23a', 0.5), [-0.72, 0.42, 0.2], [0, 0.3, 0.2]).add(slab(starry(5, 0.13, 0.06), 0.07, 0.02), glow('#ffd23a', 0.5), [-0.45, 0.68, 0.1]);
  } },
  stampcard: { act: 'stamp', turn: [0.3, -0.35, 0.05], make(k) {
    k.add(block(1.5, 0.95, 0.04, 0.07), CREAM, [0, -0.2, 0]).add(block(1.5, 0.2, 0.05, 0.02), ['#8a1030', 0.5, 0], [0, 0.14, 0.002]);
    for (let j = 0; j < 10; j++) {
      const x = -0.56 + (j % 5) * 0.28, y = -0.16 - (j > 4) * 0.27;
      k.add(hoop(0.095, 0.012, { n: 20, seg: 6 }), ['#8a1030', 0.6, 0], [x, y, 0.028]).add(slab(starry(5, 0.075, 0.033), 0.035, 0.01), ['#d01030', 0.4, 0], [x, y, 0.03], [0, 0, j * 0.7]);
    }
    // the stamp, just leaving
    k.add(block(0.5, 0.12, 0.34, 0.04), WOOD, [0.28, 0.42, 0.42], [0.5, 0.2, -0.25]).add(block(0.46, 0.05, 0.3, 0.02), ['#c01028', 0.55, 0], [0.255, 0.34, 0.375], [0.5, 0.2, -0.25]).add(turn([[0.07, 0], [0.05, 0.16], [0.13, 0.32], [0.1, 0.44], [0, 0.47]], { seg: 18 }), WOOD, [0.3, 0.46, 0.44], [0.5, 0, -0.25]);
  } },
  cashcage: { act: 'rattle', turn: [0.15, -0.35, 0], make(k) {
    k.add(block(1.3, 0.16, 0.6, 0.04), WOOD, [0, -0.7, 0]).add(slab([...arc(0, 0.2, 0.62, 0, PI, 18), [-0.62, -0.62], [0.62, -0.62]], 0.05, 0.02), ['#2a1620', 0.8, 0], [0, 0, -0.24]);
    k.add(tube([[-0.6, -0.62], [-0.6, 0.2], ...arc(0, 0.2, 0.6, PI, 0, 14), [0.6, -0.62]], 0.055, { steps: 1, seg: 12 }), GOLD, [0, 0, 0.18]);
    for (let j = -3; j <= 3; j++) k.add(tube([[j * 0.16, j === 0 || abs(j) === 1 ? -0.28 : -0.62], [j * 0.16, 0.2 + sqrt(0.36 - (j * 0.16) ** 2)]], 0.022, { steps: 1, seg: 8 }), GOLD, [0, 0, 0.18]);
    k.add(tube([[-0.6, 0.18], [0.6, 0.18]], 0.03, { steps: 1 }), GOLD, [0, 0, 0.18]).add(tube([[-0.28, -0.6], [-0.28, -0.34], [0, -0.2], [0.28, -0.34], [0.28, -0.6]], 0.035), GOLD, [0, 0, 0.19]);
    for (let j = 0; j < 5; j++) k.add(drum(0.13, 0.06, { soft: 0.012 }), j % 2 ? RED : GREEN, [-0.1 + 0.01 * j, -0.62 + j * 0.062, 0.1]).add(drum(0.13, 0.06, { soft: 0.012 }), ['#23252e', 0.4, 0], [0.17, -0.62 + min(j, 2) * 0.062, 0.16]);
    k.add(block(0.4, 0.2, 0.06, 0.02), ['#4c9a5c', 0.7, 0], [-0.42, -0.56, 0.32], [-0.7, 0.3, 0]).add(slab(starry(5, 0.16, 0.07), 0.07, 0.02), GOLD, [0, 0.92, 0.18]);
  } },
  crown: { act: 'spin', turn: [0.22, -0.25, 0.08], make(k) {
    k.add(turn([[0.56, -0.5], [0.64, -0.5], [0.66, -0.44], [0.63, -0.38], [0.65, -0.2], [0.6, -0.2], [0.55, -0.44]], { seg: 40 }), GOLD);
    for (let j = 0; j < 8; j++) {
      const a = (j / 8) * TAU, b = j % 2, h = b ? 0.5 : 0.86;
      k.add(slab([[-0.25, -0.24], [0.25, -0.24], [0.06, h * 0.55], [0, h], [-0.06, h * 0.55]], 0.06, 0.025), GOLD, [0.62 * sin(a), 0, 0.62 * cos(a)], [0.12 * cos(a), a, 0]);
      k.add(ball(0.075, 12), b ? CHROME : ['#e01040', 0.05, 0.2, 0.25], [0.66 * sin(a), h + 0.02, 0.66 * cos(a)]);
      k.add(ball(0.07, 12), b ? ['#1a6cff', 0.05, 0.2, 0.25] : ['#18b45a', 0.05, 0.2, 0.22], [0.66 * sin(a), -0.29, 0.66 * cos(a)], [0, a, 0], [1.1, 0.9, 0.6]);
    }
    k.add(ball(0.56, 24), ['#8a0f35', 0.9, 0], [0, -0.2, 0], [0, 0, 0], [1, 0.8, 1]);
  } },
  sneaker: { act: 'moonwalk', turn: [0.15, 0.45, 0], make(k) {
    const up = ['#f6f6fb', 0.4, 0];
    const side = [[-0.8, -0.3], [0.86, -0.3], [0.98, -0.16], [0.86, 0.02], [0.5, 0.1], [0.16, 0.34], [-0.06, 0.56], [-0.3, 0.52], [-0.5, 0.42], [-0.72, 0.56], [-0.84, 0.3]];
    k.add(slab(side, 0.52, 0.16), up);
    k.add(slab([[-0.9, -0.52], [0.86, -0.52], [1.04, -0.4], [1.04, -0.26], [-0.9, -0.26], [-0.94, -0.4]], 0.6, 0.07), ['#ffffff', 0.5, 0, 0.1]).add(slab([[-0.88, -0.6], [0.84, -0.6], [1.02, -0.5], [-0.92, -0.5]], 0.56, 0.02), glow('#4affff', 1));
    k.add(tube([[-0.02, 0.56, 0], [-0.2, 0.66, 0], [-0.32, 0.5, 0]], 0.1), ['#ff4fd8', 0.5, 0]);
    for (let j = 0; j < 4; j++) k.add(tube([[0, 0, -0.17], [0.03, 0.05, 0], [0, 0, 0.17]], 0.028), ['#ff4fd8', 0.5, 0], [0.52 - j * 0.15, 0.13 + j * 0.105, 0]);
    for (const z of [-1, 1]) k.add(tube([[-0.5, 0.2, 0], [-0.3, -0.08, 0.01], [0.05, -0.1, 0.01], [0.5, 0.1, -0.03]], (t) => 0.06 * (1.1 - t)), ['#7a3cff', 0.3, 0.2, 0.2], [0, 0, 0.265 * z], [0, 0, 0], [1, 1, z]);
    for (let j = 0; j < 3; j++) k.add(tube([[-1.05 - j * 0.03, 0], [-1.45 + j * 0.1, 0]], (t) => 0.03 * (1 - t)), glow('#4affff', 0.8), [0, 0.2 - j * 0.24, 0]);
  } },
  boxingglove: { act: 'jab', turn: [0.1, -0.5, -0.15], make(k) {
    const red = ['#c60f24', 0.22, 0.05];
    k.add(ball(0.56, 28), red, [0.02, 0.28, 0], [0, 0, -0.1], [1, 0.98, 0.86]);
    k.add(ball(0.46, 24), red, [0, -0.06, 0.02], [0, 0, 0], [0.98, 1, 0.86]);
    k.add(tube([[-0.4, -0.1, 0.18], [-0.56, 0.18, 0.24], [-0.42, 0.42, 0.34]], (t) => 0.17 - t * 0.02, { seg: 14 }), red);
    k.add(turn([[0.33, -0.92], [0.4, -0.92], [0.42, -0.86], [0.38, -0.45], [0.36, -0.3]], { seg: 28 }), WHITE).add(turn([[0.415, -0.8], [0.43, -0.78], [0.415, -0.62], [0.395, -0.6]], { seg: 28 }), red).add(turn([[0, -0.86], [0.34, -0.86]], { seg: 20 }), ['#3a0a10', 0.9, 0]);
    k.add(tube([[-0.38, 0.06, 0.4], [0, -0.0, 0.52], [0.38, 0.08, 0.36]], 0.016), ['#7a0814', 0.5, 0]);
    k.add(slab(starry(5, 0.17, 0.07), 0.05, 0.02), GOLD, [0.08, 0.3, 0.5], [-0.05, 0.12, 0.1]);
    for (let j = 0; j < 4; j++) k.add(tube([[-0.13, 0, 0], [0.13, 0.07, 0]], 0.018, { steps: 1 }), WHITE, [0, -0.42 + j * 0.09, 0.43 - j * 0.0]);
  } },
  goldgun: { act: 'cock', turn: [0.06, -0.35, 0.12], make(k) {
    // the Golden Persuader's little sister, barrel to the left
    k.add(tube([[0.1, 0.32], [-0.95, 0.32]], 0.095, { steps: 1, seg: 18 }), GOLD).add(tube([[0.1, 0.17], [-0.72, 0.17]], 0.05, { steps: 1, seg: 12 }), GOLD).add(drum(0.055, 0.03, { seg: 16 }), BLACK, [-1.035, 0.32, 0], [0, 0, PI / 2]);
    k.add(slab([[-0.9, 0.4], [-0.72, 0.4], [-0.84, 0.52]], 0.05, 0.015), GOLD);
    k.add(turn([[0, -0.24], [0.2, -0.24], [0.23, -0.2], [0.23, 0.2], [0.2, 0.24], [0, 0.24]], { seg: 24 }), OLDGOLD, [0.14, 0.24, 0], [0, 0, PI / 2]);
    for (let j = 0; j < 6; j++) k.add(tube([[-0.2, 0.2 * cos(j * PI / 3), 0.2 * sin(j * PI / 3)], [0.1, 0.2 * cos(j * PI / 3), 0.2 * sin(j * PI / 3)]], 0.045, { steps: 1 }), GOLD, [0.13, 0.24, 0]);
    k.add(slab([[-0.14, 0.44], [0.5, 0.46], [0.6, 0.3], [0.46, -0.02], [-0.12, 0.0], [-0.14, 0.08], [0.32, 0.08], [0.32, 0.4], [-0.14, 0.4]], 0.17, 0.05), GOLD);
    k.add(slab([[0.36, 0.1], [0.58, 0.28], [0.72, 0.0], [0.86, -0.5], [0.76, -0.62], [0.56, -0.58], [0.46, -0.2]], 0.24, 0.1), ['#f3ead0', 0.3, 0]).add(drum(0.05, 0.27), GOLD, [0.62, -0.2, -0.135], [PI / 2, 0, 0]);
    k.add(tube([[0.02, 0.0], [0.06, -0.2], [0.26, -0.24], [0.42, -0.08]], 0.028), GOLD).add(tube([[0.24, 0.02], [0.2, -0.08], [0.24, -0.16]], 0.026), OLDGOLD).add(tube([[0.52, 0.42], [0.66, 0.54], [0.78, 0.52]], (t) => 0.05 - t * 0.01), OLDGOLD);
  } },
  tornado: { act: 'swirl', turn: [0.12, 0, 0.06], make(k) {
    const c = [['#9fb0c8', 0.6, 0, 0.08, 0.94], ['#c4d0e2', 0.55, 0, 0.1, 0.94], ['#7f8fa8', 0.65, 0, 0.05, 0.94]];
    for (let j = 0; j < 10; j++) {
      const t = j / 9, r = 0.1 + t ** 1.35 * 0.72;
      k.add(tube(arc(0, 0, r, j * 0.7, j * 0.7 + TAU * 0.92, 26), (q) => (0.055 + t * 0.075) * (0.35 + 0.65 * sin(PI * q)), { steps: 1, seg: 10 }), c[j % 3], [0.12 * sin(t * 5), -0.9 + t * 1.7, 0], [PI / 2 + 0.12 * sin(j), 0.1 * cos(j * 2), 0]);
    }
    // what it's picked up so far
    k.add(drum(0.13, 0.05), RED, [0.66, 0.1, 0.3], [0.9, 0.3, 0.5]).add(drum(0.13, 0.05), GOLD, [-0.52, -0.25, 0.35], [1.2, 0, -0.5]).add(block(0.24, 0.34, 0.02, 0.03), WHITE, [-0.74, 0.32, 0.2], [0.2, 0.5, 0.5]).add(slab(heart(18), 0.03, 0.01), RED, [-0.735, 0.32, 0.215], [0.2, 0.5, 0.5], 0.07);
    k.add(block(0.18, 0.18, 0.18, 0.03), WHITE, [0.42, -0.42, 0.25], [0.6, 0.7, 0.2]).add(tube([[0.1, 0.95, 0.5], [0.24, 0.72, 0.55], [0.12, 0.7, 0.56], [0.26, 0.42, 0.6]], 0.03, { steps: 1, seg: 6 }), glow('#ffe95a', 1));
    k.add(drum(0.5, 0.08, { soft: 0.04 }), ['#6b5a48', 0.95, 0], [0, -1.02, 0]);
  } },
  sharkfin: { act: 'circle', turn: [0.12, -0.5, 0], make(k) {
    const sea = ['#0f7fc4', 0.08, 0.1, 0.12, 0.86];
    k.add(slab([[-0.5, -0.5], [0.52, -0.5], [0.36, -0.16], [0.36, 0.2], [0.46, 0.62], [0.12, 0.46], [-0.2, 0.05]].reverse(), 0.17, 0.08), ['#5d6f80', 0.34, 0.1]);
    for (let j = 0; j < 3; j++) k.add(tube([[-0.02 + j * 0.13, -0.3, 0.09], [0.0 + j * 0.13, -0.1, 0.09]], 0.012, { steps: 1 }), ['#3c4a58', 0.5, 0]);
    // the water it comes out of
    k.add(turn([[0, -0.72], [0.86, -0.72], [0.94, -0.62], [0.9, -0.5], [0.7, -0.44], [0.45, -0.48], [0.2, -0.45], [0, -0.47]], { seg: 40 }), sea);
    for (const [r, y] of [[0.62, -0.44], [0.8, -0.47]]) k.add(hoop(r, 0.022, { n: 36, seg: 6 }), ['#e6f6ff', 0.4, 0, 0.2], [0, y, 0], [PI / 2, 0, 0]);
    for (let j = 0; j < 9; j++) k.add(ball(0.05 + 0.02 * (j % 3), 8), ['#eefaff', 0.2, 0, 0.25], [-0.55 + 0.05 * j * cos(j), -0.38 + 0.1 * abs(sin(j * 2)), 0.16 * sin(j * 3)]);
    // …with an ace up it
    k.add(block(0.42, 0.6, 0.025, 0.05), WHITE, [-0.62, 0.06, 0.12], [0.1, 0.35, 0.35]).add(slab(heart(20), 0.03, 0.008), RED, [-0.615, 0.06, 0.138], [0.1, 0.35, 0.35], 0.12);
  } },
};
export const propNames = Object.keys(PROPS);
/** One of them, welded, a unit across: { position, normal, color, finish, index }. */
export function makeProp(name) {
  const k = new Kit();
  PROPS[name].make(k);
  return k.weld(1);
}

// ---------- 🔤 big gold letters ----------
// Drawn with one fat brush, a letter a metre tall. Only the ones we need: LEVEL, the digits, and what's
// written on a gravestone and on Dave's napkin.
const ABC = {
  L: [0.52, [[0, 1], [0, 0]], [[0, 0], [0.52, 0]]],
  E: [0.52, [[0, 1], [0, 0]], [[0, 1], [0.52, 1]], [[0, 0.52], [0.42, 0.52]], [[0, 0], [0.52, 0]]],
  V: [0.72, [[0, 1], [0.36, 0]], [[0.36, 0], [0.72, 1]]],
  R: [0.56, [[0, 1], [0, 0]], [[0, 1], [0.3, 1], [0.54, 0.76], [0.3, 0.5], [0, 0.5]], [[0.28, 0.5], [0.56, 0]]],
  I: [0.1, [[0.05, 1], [0.05, 0]]],
  P: [0.56, [[0, 1], [0, 0]], [[0, 1], [0.3, 1], [0.56, 0.74], [0.3, 0.46], [0, 0.46]]],
  O: [0.72, arc(0.36, 0.5, 0.36, 0, TAU, 20, 0.5)],
  U: [0.62, [[0, 1], [0, 0.32], [0.09, 0.06], [0.31, 0], [0.53, 0.06], [0.62, 0.32], [0.62, 1]]],
  0: [0.6, arc(0.3, 0.5, 0.3, 0, TAU, 20, 0.5)],
  1: [0.34, [[0.02, 0.78], [0.24, 1]], [[0.24, 1], [0.24, 0]]],
  2: [0.58, [[0.03, 0.76], [0.12, 0.95], [0.3, 1], [0.5, 0.92], [0.55, 0.72], [0.42, 0.45], [0.2, 0.2], [0, 0]], [[0, 0], [0.58, 0]]],
  3: [0.56, [[0.02, 0.88], [0.25, 1], [0.5, 0.86], [0.46, 0.6], [0.2, 0.53]], [[0.2, 0.53], [0.5, 0.45], [0.56, 0.24], [0.42, 0.04], [0.2, 0], [0, 0.14]]],
  4: [0.62, [[0.44, 1], [0, 0.3]], [[0, 0.3], [0.62, 0.3]], [[0.44, 1], [0.44, 0]]],
  5: [0.56, [[0.5, 1], [0.08, 1]], [[0.08, 1], [0.04, 0.56]], [[0.04, 0.56], [0.28, 0.64], [0.52, 0.52], [0.56, 0.3], [0.44, 0.06], [0.2, 0], [0, 0.12]]],
  6: [0.58, [[0.48, 0.95], [0.28, 1], [0.08, 0.76], [0, 0.4], [0.06, 0.1], [0.28, 0], [0.52, 0.1], [0.58, 0.32], [0.48, 0.54], [0.28, 0.6], [0.05, 0.46]]],
  7: [0.56, [[0, 1], [0.56, 1]], [[0.56, 1], [0.18, 0]]],
  8: [0.58, arc(0.29, 0.77, 0.23, 0, TAU, 16), arc(0.29, 0.27, 0.29, 0, TAU, 18, 0.27)],
  9: [0.58, [[0.1, 0.05], [0.3, 0], [0.5, 0.24], [0.58, 0.6], [0.52, 0.9], [0.3, 1], [0.06, 0.9], [0, 0.68], [0.1, 0.46], [0.3, 0.4], [0.53, 0.54]]],
};
/** Letters onto a kit, in the middle of `at`: w wide (or h tall), thick: the brush, deep: towards you, of that. */
export function write(k, word, { w = 0, h = 0, at = [0, 0, 0], mat = GOLD, thick = 0.17, deep = 1.15 } = {}) {
  const GAP = 0.24;
  const wide = [...word].reduce((s, c) => s + (c === ' ' ? 0.36 : ABC[c][0] + GAP), -GAP);
  const s = h || w / (wide + thick);
  let x = -wide / 2;
  for (const c of word) {
    if (c === ' ') { x += 0.36; continue; }
    const [cw, ...strokes] = ABC[c];
    for (const line of strokes) {
      const loop = line.length > 14;
      k.add(tube(line, thick / 2, { seg: 12, steps: loop || line.length === 2 ? 1 : 5, closed: loop, flat: deep }), mat, [at[0] + x * s, at[1] - 0.5 * s, at[2]], [0, 0, 0], s);
    }
    x += cw + GAP;
  }
  return wide * s;
}

// ---------- 🃏 the card itself (metres: 42 × 63 cm stood up, the biggest cards you've ever held) ----------
// win: the window, [x, y, wide, high]. key: the number on it. Then the words, all [y, how high, how wide] round
// `mid`: clear of the window's frame, the edge and the twirls in the corners (check-powershow.mjs has a look)
export const TALL = { w: 0.42, h: 0.63, win: [0, 0.137, 0.3, 0.262], key: [0, -0.311], mid: 0, name: [-0.052, 0.03, 0.336], area: [-0.093, 0.014, 0.336], rule: -0.116, text: [-0.18, 0.108, 0.336], foot: [-0.25, 0.015, 0.31] };
export const WIDE = { w: 0.7, h: 0.34, win: [-0.208, 0.004, 0.236, 0.272], key: [0.312, 0.13], mid: 0.122, name: [0.088, 0.028, 0.35], area: [0.052, 0.014, 0.35], rule: 0.033, text: [-0.039, 0.116, 0.35], foot: [-0.115, 0.015, 0.29] };
export const DEEP = 0.1; // how far the picture goes back into the card
const METAL = { bronze: BRONZE, silver: SILVER, gold: GOLD, jackpot: ['#ff58d2', 0.16, 0.85, 0.12] };
const BEHIND = 0.996; // (see-through by a hair: that's how a card's metal says "I'm on the back", powerups3d.js metal())
const GEM = { bronze: ['#ff9a4a', 0.06, 0.1, 0.25], silver: ['#bfe4ff', 0.04, 0.1, 0.3], gold: ['#ffe27a', 0.04, 0.1, 0.35], jackpot: ['#ff7ae4', 0.04, 0.1, 0.6] };

/**
 * How far open the hole behind the picture can be (0 … 1) with your eyes at (x, y, z), in the card's own
 * metres: as deep as it is from the front, and shallower the more edge-on you see it, or its floor
 * would stick out from behind the card. Nothing at all from the back.
 */
export function openAt({ w, h, win }, x, y, z) {
  if (z <= 0) return 0;
  let deep = DEEP;
  for (const [eye, half, mid, size] of [[x, w / 2, win[0], win[2]], [y, h / 2, win[1], win[3]]]) {
    const over = abs(eye) - half, side = eye < 0 ? -1 : 1;
    // (the floor's edge on your side of the hole, seen past the card's edge on that side)
    if (over > 0) deep = min(deep, ((half - side * mid - size / 2) * 0.85 * z) / over);
  }
  return max(0, deep / DEEP);
}

/** Everything on a card that's metal: the gold edge, the window's frame in the card's own colour, the
 *  corners, the star on its back and its number. One mesh. */
export function cardFrame(shape, rarity, number) {
  const k = new Kit(), { w, h } = shape, m = METAL[rarity], gem = GEM[rarity];
  const edge = plate(w, h, 0.034, 8);
  k.add(sweep(edge, [[0.02, -0.0105], [0.016, -0.0135], [0.006, -0.0135], [0.0015, -0.0105], [0, -0.006], [0, 0.006], [0.0015, 0.0115], [0.006, 0.015], [0.011, 0.0135], [0.0145, 0.0155], [0.019, 0.0145], [0.022, 0.0095]]), GOLD);
  k.add(sweep(plate(w - 0.052, h - 0.052, 0.018, 5), [[0, 0.009], [0.0012, 0.0125], [0.0035, 0.0125], [0.0047, 0.009]]), m);
  // the window
  const [wx, wy, ww, wh] = shape.win;
  k.add(sweep(plate(ww + 0.026, wh + 0.026, 0.03, 7), [[0, 0.009], [0.001, 0.0165], [0.005, 0.0195], [0.0095, 0.0175], [0.012, 0.0195], [0.0165, 0.017], [0.02, 0.004]]), m, [wx, wy, 0]);
  k.add(sweep(plate(ww + 0.034, wh + 0.034, 0.034, 7), [[0, 0.009], [0.0015, 0.0135], [0.0045, 0.009]]), GOLD, [wx, wy, 0]);
  for (const x of [-1, 1]) for (const y of [-1, 1]) {
    // the window's own corners, and the card's
    k.add(slab(starry(4, 0.021, 0.0085), 0.012, 0.004), GOLD, [wx + x * (ww / 2 + 0.004), wy + y * (wh / 2 + 0.004), 0.018], [0, 0, PI / 4]);
    k.add(ball(0.0062, 12), gem, [wx + x * (ww / 2 + 0.004), wy + y * (wh / 2 + 0.004), 0.0245]);
    const cx = x * (w / 2 - 0.045), cy = y * (h / 2 - 0.045);
    if (abs(cx - wx) < ww / 2 && abs(cy - wy) < wh / 2) continue; // (a card lying down: that corner's the picture's)
    k.add(tube([[cx, cy - y * 0.03], [cx + x * 0.004, cy - y * 0.008], [cx + x * 0.012, cy + y * 0.012], [cx - x * 0.008, cy + y * 0.004], [cx - x * 0.03, cy]], (t) => 0.0016 + 0.0016 * sin(PI * t), { seg: 7, steps: 4 }), m, [0, 0, 0.0105]);
  }
  // how rare: that many stones along the top of the window
  const stones = { bronze: 1, silver: 2, gold: 3, jackpot: 5 }[rarity];
  for (let j = 0; j < stones; j++) {
    const x = wx + (j - (stones - 1) / 2) * 0.026, big = 0.0085 + (j === (stones - 1) / 2 ? 0.0025 : 0);
    k.add(turn([[big * 1.35, 0], [big * 1.5, 0.003], [big * 1.1, 0.006]], { seg: 14 }), GOLD, [x, wy + wh / 2 + 0.005, 0.014], [PI / 2, 0, 0]).add(ball(big, 14), gem, [x, wy + wh / 2 + 0.005, 0.0205], [0, 0, 0], [1, 1, 0.7]);
  }
  // a rule under the name
  const { mid, rule } = shape, half = shape.name[2] * 0.42;
  k.add(tube([[-half, 0], [0, 0], [half, 0]], (t) => 0.0004 + 0.0018 * sin(PI * t), { seg: 6 }), GOLD, [mid, rule, 0.0098]).add(slab(starry(4, 0.0085, 0.0035), 0.005, 0.0018), gem, [mid, rule, 0.0112]);
  // the key that keeps it
  const [kx, ky] = shape.key;
  k.add(turn([[0, 0], [0.024, 0], [0.0265, 0.003], [0.0265, 0.009], [0.023, 0.0125], [0.0205, 0.011], [0, 0.011]], { seg: 28 }), GOLD, [kx, ky, 0.0085], [PI / 2, 0, 0]).add(turn([[0, 0.0108], [0.0202, 0.0112]], { seg: 24 }), ['#2a0a18', 0.3, 0.1], [kx, ky, 0.0088], [PI / 2, 0, 0]);
  write(k, String(number), { h: 0.022, at: [kx, ky, 0.021], mat: ['#ffe9a8', 0.25, 0.8, 0.3], thick: 0.2, deep: 0.8 });
  // the back: a star you could cut yourself on (only there from behind: the window's a real hole, and
  // from the front you'd be looking at the wrong side of it)
  const s = min(w, h), rear = [GOLD[0], GOLD[1], GOLD[2], 0, BEHIND];
  k.add(slab(starry(5, s * 0.24, s * 0.098), 0.014, 0.006), rear, [0, 0, -0.012], [0, PI, 0]).add(hoop(s * 0.31, 0.005, { n: 44, seg: 8 }), rear, [0, 0, -0.011]);
  return k.weld();
}

/** The front (or the back) between the metal: a flat bit to paint on, with a real hole in it for the
 *  picture and four walls and a floor behind that. { position, normal, uv, box, index }; box: 1 in the hole. */
export function cardFace(shape, hole) {
  const { w, h, win } = shape, z = hole ? 0.0095 : -0.0105, e = 0.011;
  const [x0, x1, y0, y1] = [-w / 2 + e, w / 2 - e, -h / 2 + e, h / 2 - e];
  const position = [], normal = [], uv = [], box = [], index = [];
  const quad = (pts, n, b) => {
    const at = position.length / 3;
    for (const p of pts) position.push(...p), normal.push(...n), uv.push((hole ? 1 : -1) * p[0] / w + 0.5, p[1] / h + 0.5), box.push(b);
    index.push(at, at + 1, at + 2, at, at + 2, at + 3);
  };
  const flat = (a, b, c, d) => quad(hole ? [[a, c, z], [b, c, z], [b, d, z], [a, d, z]] : [[b, c, z], [a, c, z], [a, d, z], [b, d, z]], [0, 0, hole ? 1 : -1], 0);
  if (!hole) flat(x0, x1, y0, y1);
  else {
    const [a, b, c, d] = [win[0] - win[2] / 2, win[0] + win[2] / 2, win[1] - win[3] / 2, win[1] + win[3] / 2], q = -DEEP;
    flat(x0, a, y0, y1);
    flat(b, x1, y0, y1);
    flat(a, b, y0, c);
    flat(a, b, d, y1);
    quad([[a, c, q], [b, c, q], [b, d, q], [a, d, q]], [0, 0, 1], 1);
    quad([[a, c, z], [a, c, q], [a, d, q], [a, d, z]], [1, 0, 0], 1);
    quad([[b, c, q], [b, c, z], [b, d, z], [b, d, q]], [-1, 0, 0], 1);
    quad([[a, c, z], [b, c, z], [b, c, q], [a, c, q]], [0, 1, 0], 1);
    quad([[a, d, q], [b, d, q], [b, d, z], [a, d, z]], [0, -1, 0], 1);
  }
  return { position: new Float32Array(position), normal: new Float32Array(normal), uv: new Float32Array(uv), box: new Float32Array(box), index: new Uint16Array(index) };
}

/** A third of the level medal (it comes apart into three), its middle at 0, facing you. */
export function medalShard() {
  const k = new Kit(), third = TAU / 3;
  // (a lathe turns round y: laid on its back, so the front of it's you)
  k.add(turn([[0, -0.05], [0.8, -0.05], [0.9, -0.09], [1, -0.05], [1, 0.05], [0.9, 0.1], [0.82, 0.05], [0.66, 0.05], [0.63, 0.08], [0.6, 0.05], [0, 0.07]], { seg: 20, arc: third }), GOLD, [0, 0, 0], [PI / 2, 0, 0]);
  for (const a of [0, third]) k.add(slab([[0, -0.05], [1, -0.05], [1, 0.05], [0, 0.07]], 0.012, 0.002), ['#ffe9a0', 0.4, 0.6, 0.5], [0, 0, 0], [PI / 2, a ? -a : 0, 0]);
  for (let j = 0; j < 5; j++) {
    const a = -third * ((j + 0.5) / 5);
    k.add(slab(tear(14, 0.5), 0.24, 0.1), OLDGOLD, [0.74 * cos(a), 0.74 * sin(a), 0.08], [0, 0, a + 0.5], 0.085).add(ball(0.028, 8), GEM.jackpot, [0.9 * cos(a), 0.9 * sin(a), 0.1]);
  }
  return k.weld();
}

// ---------- 🎭 what they do when you look at them ----------
// act(o, t, k): o is where it sits ({ x, y, z: of its own size; rx, ry, rz; s }), t the seconds since you
// looked, k how much you're looking (0 … 1). They start from standing still and they never quite stop.
const hop = (t, every) => abs(sin((t * PI) / every));
export const ACTS = {
  twirl: (o, t, k) => ((o.ry += k * t * 1.7), (o.rz += k * 0.12 * sin(t * 2.2))),
  spin: (o, t, k) => (o.ry += k * t * 1.5),
  pull: (o, t, k) => ((o.x += k * 0.07 * sin(t * 3)), (o.rz += k * 0.16 * sin(t * 3 + 0.5)), (o.y -= k * 0.05 * hop(t, 0.35))),
  rise: (o, t, k) => ((o.y += k * (0.1 * min(1, t * 2) + 0.02 * sin(t * 2))), (o.ry += k * 0.35 * sin(t * 1.3))),
  roll: (o, t, k) => ((o.x += k * 0.12 * sin(t * 1.8)), (o.ry += k * 0.7 * sin(t * 1.8)), (o.rz -= k * 0.14 * sin(t * 1.8))),
  flip: (o, t, k) => { const c = (t * 0.45) % 1, u = min(1, c * 2.4); o.rz += k * PI * (Math.floor(t * 0.45) + u * u * (3 - 2 * u)); },
  flicker: (o, t, k) => ((o.s *= 1 + k * (0.03 * sin(t * 17) + 0.03 * sin(t * 29))), (o.rz += k * 0.05 * sin(t * 11)), (o.ry += k * 0.4 * sin(t))),
  hop: (o, t, k) => ((o.y += k * 0.13 * hop(t, 0.5)), (o.rz += k * 0.1 * sin((t * PI) / 0.5)), (o.ry += k * 0.4 * sin(t * 0.9))),
  pulse: (o, t, k) => ((o.s *= 1 + k * 0.07 * sin(t * 4)), (o.ry += k * t * 0.6)),
  nod: (o, t, k) => ((o.rx += k * 0.22 * sin(t * 3.2)), (o.ry += k * 0.35 * sin(t * 1.1))),
  wobble: (o, t, k) => ((o.rz += k * 0.2 * sin(t * 13) * max(0, sin(t * 2.4))), (o.y += k * 0.03 * max(0, sin(t * 2.4)))),
  beat: (o, t, k) => { const b = (t * 1.25) % 1; o.s *= 1 + k * 0.14 * (Math.exp(-b * 9) + 0.6 * Math.exp(-(((b - 0.24) * 14) ** 2))); o.ry += k * 0.3 * sin(t * 1.2); },
  slide: (o, t, k) => ((o.y -= k * 0.08 * (0.5 - 0.5 * cos(min(PI * 2, t * 2.4)))), (o.rx += k * 0.24 * sin(t * 1.4)), (o.ry += k * 0.4 * sin(t * 0.9))),
  tip: (o, t, k) => ((o.rz += k * 0.2 * sin(t * 1.9)), (o.ry += k * 0.4 * sin(t * 0.7))),
  glance: (o, t, k) => ((o.ry += k * 0.9 * sin(t * 1.5)), (o.rz += k * 0.08 * sin(t * 2.1))),
  cheers: (o, t, k) => ((o.rz += k * -0.28 * max(0, sin(t * 2.6))), (o.y += k * 0.08 * max(0, sin(t * 2.6))), (o.ry += k * 0.25 * sin(t))),
  slosh: (o, t, k) => ((o.rz += k * 0.13 * sin(t * 3.4)), (o.rx += k * 0.08 * cos(t * 3.4)), (o.ry += k * 0.4 * sin(t * 0.8))),
  swirl: (o, t, k) => ((o.rz -= k * t * 2.1), (o.s *= 1 + k * 0.05 * sin(t * 2.5))),
  stretch: (o, t, k) => ((o.y += k * 0.09 * sin(t * 2.4)), (o.s *= 1 + k * 0.07 * sin(t * 4.8)), (o.ry += k * 0.5 * sin(t * 1.1))),
  thunk: (o, t, k) => ((o.rz += k * 0.09 * Math.exp(-((t * 0.7) % 1) * 5) * sin(t * 46)), (o.ry += k * 0.35 * sin(t * 1.2))),
  bounce: (o, t, k) => ((o.y += k * 0.16 * hop(t, 0.42) - k * 0.04), (o.ry += k * 0.4 * sin(t))),
  scan: (o, t, k) => ((o.ry += k * 0.75 * sin(t * 1.7)), (o.rx += k * 0.12 * sin(t * 0.9))),
  grab: (o, t, k) => ((o.z += k * 0.12 * max(0, sin(t * 3))), (o.y += k * 0.05 * sin(t * 3)), (o.rx += k * 0.2 * sin(t * 3))),
  rev: (o, t, k) => ((o.x += k * (0.012 * sin(t * 61) + 0.07 * sin(t * 1.6))), (o.rz += k * 0.14 * max(0, sin(t * 1.6))), (o.y += k * 0.008 * sin(t * 73))),
  fly: (o, t, k) => ((o.y += k * 0.09 * sin(t * 2.3)), (o.rz += k * 0.16 * sin(t * 2.3 + 0.8)), (o.x += k * 0.05 * sin(t * 1.1)), (o.ry += k * 0.3 * sin(t * 0.8))),
  kiss: (o, t, k) => { const b = max(0, sin(t * 2.6)) ** 3; o.z += k * 0.24 * b; o.s *= 1 - k * 0.1 * b; o.ry += k * 0.25 * sin(t); },
  bite: (o, t, k) => ((o.rz += k * 0.35 * sin(t * 1.5)), (o.ry += k * 0.5 * sin(t * 1.1))),
  wave: (o, t, k) => ((o.rz += k * 0.14 * sin(t * 3.1)), (o.rx += k * 0.18 * sin(t * 2.3)), (o.ry += k * 0.4 * sin(t * 1.2))),
  swing: (o, t, k) => ((o.rz += k * 0.1 * sin(t * 2.4)), (o.ry += k * 0.5 * sin(t * 1.2))),
  open: (o, t, k) => ((o.rx += k * 0.22 * sin(t * 2.2)), (o.ry += k * 0.45 * sin(t * 1.1)), (o.y += k * 0.04 * hop(t, 0.7))),
  drive: (o, t, k) => ((o.x += k * 0.12 * sin(t * 1.4)), (o.ry += k * 0.5 * sin(t * 1.4 + 0.9)), (o.y += k * 0.012 * sin(t * 31))),
  toss: (o, t, k) => { const c = (t * 0.55) % 1, u = min(1, c * 1.7); o.y += k * 0.22 * sin(PI * u); o.rx += k * TAU * u * u * (3 - 2 * u); o.ry += k * 0.3 * sin(t); },
  stamp: (o, t, k) => ((o.z += k * 0.06 * sin(t * 5)), (o.rx += k * 0.12 * sin(t * 5)), (o.ry += k * 0.4 * sin(t * 1.1))),
  rattle: (o, t, k) => ((o.rz += k * 0.07 * sin(t * 31) * max(0, sin(t * 2.7))), (o.ry += k * 0.5 * sin(t * 1.1))),
  moonwalk: (o, t, k) => ((o.x += k * 0.14 * sin(t * 1.8)), (o.rz += k * 0.12 * max(0, sin(t * 7))), (o.ry += k * 0.25 * sin(t * 1.8))),
  jab: (o, t, k) => { const c = (t * 1.3) % 1; o.z += k * 0.34 * Math.exp(-(((c - 0.18) * 11) ** 2)); o.rz += k * 0.16 * sin(t * 4); },
  cock: (o, t, k) => { const c = (t * 0.42) % 1, u = min(1, c * 2); o.rz += k * TAU * u * u * (3 - 2 * u); o.ry += k * 0.25 * sin(t); },
  circle: (o, t, k) => ((o.x += k * 0.12 * sin(t * 1.7)), (o.z += k * 0.08 * cos(t * 1.7)), (o.ry += k * 0.6 * cos(t * 1.7)), (o.y += k * 0.025 * sin(t * 3.4))),
};
