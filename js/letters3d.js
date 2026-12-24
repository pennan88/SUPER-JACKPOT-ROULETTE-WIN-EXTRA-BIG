// 🔠 Letters you could stub a toe on. Signs built out of strokes: thick painted blocks with sides and a
// back, or bent glass tube for the neon. They're things in the room, so they read the right way round
// from the side they face, and from behind they look like the back of a sign, never like a mirror.
// Face one the other way by turning it round (rotation.y = Math.PI). Never with a negative scale.

import * as THREE from 'three';

const arc = (cx, cy, rx, ry, a0, a1, n = 8) =>
  Array.from({ length: n + 1 }, (_, i) => {
    const a = ((a0 + ((a1 - a0) * i) / n) * Math.PI) / 180;
    return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry];
  });
// every letter: how wide it is, and its strokes ([x, y] from its bottom left, a capital is 1 tall).
// Strokes run down the middle of the paint.
const GLYPHS = {
  A: [0.74, [[0, 0], [0.37, 1], [0.74, 0]], [[0.13, 0.34], [0.61, 0.34]]],
  B: [0.62, [[0, 0], [0, 1], [0.34, 1], ...arc(0.34, 0.76, 0.24, 0.24, 90, -90), [0, 0.52]], [[0.34, 0.52], ...arc(0.36, 0.26, 0.26, 0.26, 90, -90), [0, 0]]],
  C: [0.7, arc(0.37, 0.5, 0.37, 0.5, 48, 312, 14)],
  D: [0.68, [[0, 0], [0, 1], [0.24, 1], ...arc(0.24, 0.5, 0.44, 0.5, 90, -90, 12), [0, 0]]],
  E: [0.56, [[0.56, 1], [0, 1], [0, 0], [0.56, 0]], [[0, 0.52], [0.46, 0.52]]],
  F: [0.54, [[0.54, 1], [0, 1], [0, 0]], [[0, 0.52], [0.44, 0.52]]],
  G: [0.74, [...arc(0.37, 0.5, 0.37, 0.5, 48, 335, 14), [0.72, 0.46], [0.42, 0.46]]],
  H: [0.66, [[0, 0], [0, 1]], [[0.66, 0], [0.66, 1]], [[0, 0.52], [0.66, 0.52]]],
  I: [0.02, [[0.01, 0], [0.01, 1]]],
  J: [0.5, [[0.5, 1], [0.5, 0.25], ...arc(0.25, 0.25, 0.25, 0.25, 0, -170, 8)]],
  K: [0.62, [[0, 0], [0, 1]], [[0.6, 1], [0.02, 0.44]], [[0.2, 0.6], [0.62, 0]]],
  L: [0.52, [[0, 1], [0, 0], [0.52, 0]]],
  M: [0.84, [[0, 0], [0, 1], [0.42, 0.28], [0.84, 1], [0.84, 0]]],
  N: [0.68, [[0, 0], [0, 1], [0.68, 0], [0.68, 1]]],
  O: [0.78, [...arc(0.39, 0.5, 0.39, 0.5, 90, 450, 20)]],
  P: [0.6, [[0, 0], [0, 1], [0.32, 1], ...arc(0.32, 0.73, 0.28, 0.27, 90, -90), [0, 0.46]]],
  Q: [0.78, [...arc(0.39, 0.5, 0.39, 0.5, 90, 450, 20)], [[0.46, 0.26], [0.78, -0.04]]],
  R: [0.62, [[0, 0], [0, 1], [0.32, 1], ...arc(0.32, 0.74, 0.27, 0.26, 90, -90), [0, 0.48]], [[0.3, 0.48], [0.62, 0]]],
  S: [0.58, [...arc(0.29, 0.75, 0.28, 0.25, 30, 270, 10), ...arc(0.29, 0.25, 0.29, 0.25, 90, -150, 10)]],
  T: [0.66, [[0, 1], [0.66, 1]], [[0.33, 1], [0.33, 0]]],
  U: [0.66, [[0, 1], [0, 0.33], ...arc(0.33, 0.33, 0.33, 0.33, 180, 360, 10), [0.66, 1]]],
  V: [0.7, [[0, 1], [0.35, 0], [0.7, 1]]],
  W: [1, [[0, 1], [0.24, 0], [0.5, 0.78], [0.76, 0], [1, 1]]],
  X: [0.66, [[0, 0], [0.66, 1]], [[0, 1], [0.66, 0]]],
  Y: [0.68, [[0, 1], [0.34, 0.48], [0.68, 1]], [[0.34, 0.48], [0.34, 0]]],
  Z: [0.6, [[0, 1], [0.6, 1], [0, 0], [0.6, 0]]],
  0: [0.62, [...arc(0.31, 0.5, 0.31, 0.5, 90, 450, 18)]],
  1: [0.3, [[0, 0.78], [0.24, 1], [0.24, 0]]],
  2: [0.58, [...arc(0.29, 0.71, 0.28, 0.29, 160, -35, 9), [0, 0], [0.58, 0]]],
  3: [0.58, [...arc(0.28, 0.75, 0.26, 0.25, 150, -90, 9)], [...arc(0.28, 0.26, 0.29, 0.26, 90, -150, 9)]],
  4: [0.64, [[0.46, 0], [0.46, 1], [0, 0.3], [0.64, 0.3]]],
  5: [0.58, [[0.53, 1], [0.08, 1], [0.04, 0.55], ...arc(0.28, 0.32, 0.3, 0.32, 115, -150, 11)]],
  6: [0.6, [[0.46, 1], ...arc(0.44, 0.34, 0.43, 0.6, 118, 180, 5), ...arc(0.3, 0.31, 0.29, 0.31, 180, 540, 16)]],
  7: [0.56, [[0, 1], [0.56, 1], [0.18, 0]]],
  8: [0.58, [...arc(0.29, 0.75, 0.25, 0.25, 90, 450, 14)], [...arc(0.29, 0.26, 0.29, 0.26, 90, 450, 14)]],
  9: [0.6, [...arc(0.3, 0.69, 0.29, 0.31, 0, 360, 16), ...arc(0.16, 0.66, 0.43, 0.6, 0, -62, 5), [0.14, 0]]],
  "'": [0.06, [[0.05, 1], [0.01, 0.78]]],
  ',': [0.06, [[0.05, 0.05], [0, -0.17]]],
  '-': [0.36, [[0, 0.5], [0.36, 0.5]]],
  '?': [0.54, [...arc(0.27, 0.72, 0.26, 0.28, 165, -60, 10), [0.27, 0.32]], [[0.27, 0], [0.27, 0.03]]],
  '.': [0.02, [[0.01, 0], [0.01, 0.03]]],
  '!': [0.02, [[0.01, 0.32], [0.01, 1]], [[0.01, 0], [0.01, 0.03]]],
  '+': [0.46, [[0, 0.46], [0.46, 0.46]], [[0.23, 0.23], [0.23, 0.69]]],
  $: [0.58, [...arc(0.29, 0.7, 0.28, 0.2, 30, 270, 10), ...arc(0.29, 0.3, 0.29, 0.2, 90, -150, 10)], [[0.29, -0.08], [0.29, 1.08]]],
};

/** A line of text as strokes, centred on (0, 0): [[[x, y], …], …], capitals `size` tall. */
export function strokes(text, size = 1, gap = 0.26) {
  const out = [];
  let x = 0;
  for (const ch of String(text).toUpperCase()) {
    const g = GLYPHS[ch];
    if (!g) {
      x += 0.42; // (a space, or something nobody's taught us to write)
      continue;
    }
    for (const line of g.slice(1)) out.push(line.map(([px, py]) => [x + px, py]));
    x += g[0] + gap;
  }
  const w = x - gap;
  for (const l of out) for (const p of l) (p[0] = (p[0] - w / 2) * size), (p[1] = (p[1] - 0.5) * size);
  out.width = w * size;
  return out;
}

// a stroke's section: [sideways, forward, normal sideways, normal forward], round the outside, a pair
// of corners per face so its edges stay sharp (or a ring of them, for a tube)
const slabSection = (w, d) => {
  const [a, b] = [w / 2, d / 2];
  return [[-a, b, 0, 1], [a, b, 0, 1], [a, b, 1, 0], [a, -b, 1, 0], [a, -b, 0, -1], [-a, -b, 0, -1], [-a, -b, -1, 0], [-a, b, -1, 0]];
};
const tubeSection = (r, n = 8) =>
  Array.from({ length: n + 1 }, (_, i) => {
    const a = Math.PI / 2 - (i / n) * Math.PI * 2;
    return [Math.cos(a) * r, Math.sin(a) * r, Math.cos(a), Math.sin(a)];
  });

/** Run a section along every line (a [[x, y], …] each): one indexed geometry with normals and uvs. */
function sweep(lines, section, round, end) {
  const pos = [];
  const nor = [];
  const uv = [];
  const idx = [];
  const m = section.length;
  const step = round ? 1 : 2;
  for (const raw of lines) {
    // (no two points on top of each other: they've no direction)
    const l = raw.filter((p, i) => !i || Math.hypot(p[0] - raw[i - 1][0], p[1] - raw[i - 1][1]) > 1e-5);
    const n = l.length;
    if (n < 2) continue;
    const closed = n > 3 && Math.hypot(l[0][0] - l[n - 1][0], l[0][1] - l[n - 1][1]) < 1e-4;
    const dir = (i) => {
      const d = [l[i + 1][0] - l[i][0], l[i + 1][1] - l[i][1]];
      const k = Math.hypot(...d);
      return [d[0] / k, d[1] / k];
    };
    const base = pos.length / 3;
    for (let i = 0; i < n; i++) {
      const a = i ? dir(i - 1) : closed ? dir(n - 2) : dir(0);
      const b = i < n - 1 ? dir(i) : closed ? dir(0) : dir(n - 2);
      // mitred: the two directions' middle, longer at a sharp turn (not endlessly)
      let tx = a[0] + b[0];
      let ty = a[1] + b[1];
      const k = Math.hypot(tx, ty) || 1;
      (tx /= k), (ty /= k);
      const mitre = Math.min(1.9, 1 / Math.max(0.3, tx * b[0] + ty * b[1]));
      const [nx, ny] = [ty, -tx]; // (sideways: to the right of where it's going)
      // (open ends run on a little: square corners where two strokes meet)
      const e = closed ? 0 : i === 0 ? -end : i === n - 1 ? end : 0;
      for (const [s, f, ns, nf] of section) {
        pos.push(l[i][0] + nx * s * mitre + tx * e, l[i][1] + ny * s * mitre + ty * e, f);
        nor.push(nx * ns, ny * ns, nf);
        uv.push(0, 0);
      }
    }
    for (let i = 0; i < n - 1; i++) {
      for (let j = 0; j < m - 1; j += step) {
        const p = base + i * m + j;
        idx.push(p, p + 1, p + m, p + 1, p + m + 1, p + m);
      }
    }
    if (!closed) {
      // the two ends
      for (const [i, s] of [[0, -1], [n - 1, 1]]) {
        const d = i ? dir(n - 2) : dir(0);
        const c = pos.length / 3;
        for (let j = 0; j < m; j++) {
          const p = (base + i * m + j) * 3;
          pos.push(pos[p], pos[p + 1], pos[p + 2]);
          nor.push(d[0] * s, d[1] * s, 0);
          uv.push(0, 0);
        }
        for (let j = 1; j < m - 1; j++) s > 0 ? idx.push(c, c + j, c + j + 1) : idx.push(c, c + j + 1, c + j);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

/** Painted block letters, facing +z, centred on the origin. weight: how fat the strokes are. */
export const blockText = (text, { size = 1, weight = 0.2, depth = 0.1, gap = 0.3 } = {}) => sweep(strokes(text, size, gap), slabSection(weight * size, depth), false, (weight * size) / 2);

/** The same in bent glass tube: neon. */
export const neonText = (text, { size = 1, r = 0.03, gap = 0.3 } = {}) => sweep(strokes(text, size, gap), tubeSection(r), true, r * 0.6);

/** Any lines at all as tube (a border round a sign, a horseshoe). */
export const neonLines = (lines, r) => sweep(lines, tubeSection(r), true, r * 0.6);
