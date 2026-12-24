// 🐉 Carve the Dragon Rush cabinet: node scripts/carve-dragon-rush.mjs
// Every bit of the machine's lacquer, gold, jade and dragon, and every jewel on its reels, is carved
// here, once, and packed into assets/props/dragon-rush.bin (dragoncab.js opens it). The soft shadows
// in the corners are worked out here too: that's the slow part, and nobody should wait for it at the
// casino's door. All our own work, all numbers: change one, run it again.
// The measurements it shares with the game are in js/dragonplan.js.
import { writeFileSync } from 'node:fs';
import { BELLY, COLUMN, DECK, FLOOR_Y, HALF, HEAD, KEYS, LEVER, PEARL, PLAQUE, RIG, SIDES, STRIP, deckAt } from '../js/dragonplan.js';
import { Piece, S, V, ball, box, chain, circle, clamp, curve, dice, frame, horn, join, lathe, move, pack, place, rounded, sculpt, shade, size, skin, step, sweep, turn } from './carving.mjs';

const TAU = Math.PI * 2;
const rnd = dice(888);

// ---------- what it's made of ----------
const GOLD = { c: [0.86, 0.5, 0.15], m: 1, r: 0.2 };
const BRUSHED = { c: [0.76, 0.42, 0.12], m: 1, r: 0.36 };
const OLD = { c: [0.5, 0.25, 0.07], m: 1, r: 0.42 };
const BLACK = { c: [0.007, 0.004, 0.006], r: 0.07 };
const OXBLOOD = { c: [0.13, 0.004, 0.008], r: 0.09 };
const JADE = { c: [0.02, 0.3, 0.13], r: 0.12, g: 0.7 };
const SILK = { c: [0.42, 0.012, 0.02], r: 0.72 };
const IVORY = { c: [0.86, 0.74, 0.55], r: 0.22 };
const INK = { c: [0.012, 0.01, 0.012], r: 0.25 };

// ---------------------------------------------------------------- 🐲 the dragon
// Its head, looking along +x: skull, snout and brow sculpted, the rest set into it. The jaw's its own
// piece, so it can roar.
const skull = S.cut(
  0.03,
  S.cut(
    0.025,
    S.twin(
      S.melt(
        0.09,
        S.egg([-0.14, 0.05, 0], [0.27, 0.2, 0.19]),
        S.box([0.24, 0.015, 0], [0.27, 0.075, 0.115], 0.06),
        S.egg([0.47, 0.05, 0.03], [0.1, 0.085, 0.1]),
        S.rod([0.02, 0.1, 0], [0.42, 0.11, 0], 0.05, 0.035),
        S.rod([-0.22, 0.2, 0.17], [0.12, 0.185, 0.115], 0.05, 0.055),
        S.rod([0.12, 0.185, 0.115], [0.2, 0.14, 0.1], 0.045, 0.02),
        S.egg([-0.12, -0.05, 0.15], [0.16, 0.11, 0.07]),
        S.rod([-0.02, -0.075, 0.13], [0.3, -0.055, 0.125], 0.03, 0.028),
        S.rod([0.3, -0.055, 0.125], [0.52, -0.02, 0.09], 0.028, 0.026),
        S.ball([0.52, 0.09, 0.075], 0.048)
      )
    ),
    S.twin(S.ball([0.075, 0.105, 0.165], 0.066))
  ),
  S.melt(0.03, S.twin(S.ball([0.57, 0.082, 0.078], 0.028)), S.box([0.22, -0.13, 0], [0.4, 0.055, 0.08], 0.03))
);
const chin = S.twin(
  S.melt(
    0.06,
    S.rod([-0.16, -0.1, 0.12], [0.16, -0.16, 0.09], 0.05, 0.04),
    S.rod([0.16, -0.16, 0.09], [0.4, -0.13, 0.04], 0.04, 0.045),
    S.box([0.14, -0.17, 0], [0.24, 0.022, 0.09], 0.02),
    S.egg([0.41, -0.125, 0], [0.06, 0.05, 0.07])
  )
);
const both = (f) => [f(1), f(-1)];
const flame = (at, dir, len, r, bend = 0.35, sides = 6) => {
  const side = V.norm(V.cross(dir, [0.2, 1, 0.1]));
  const up = V.cross(side, dir);
  const p = (t, b) => V.add(at, V.add(V.mul(dir, len * t), V.mul(up, len * b)));
  return horn([p(0, 0), p(0.35, -bend * 0.35), p(0.7, 0.02), p(1, bend)], r, { n: 4, sides, flat: 0.55, up: side, belly: 0.6 });
};
function dragonHead(k = 1, fine = 1) {
  const top = new Piece('head');
  const jaw = new Piece('jaw');
  const P = chain(size(k));
  const add = (to, s, m) => to.add(place(s, P), m);
  // (the gold's bright where hands and centuries have rubbed it, dark in the folds: worn() below)
  add(top, sculpt(skull, [[-0.5, -0.25, -0.32], [0.68, 0.34, 0.32]], fine > 0.5 ? 0.018 : 0.03, Math.round(4200 * fine)), GOLD);
  add(jaw, sculpt(chin, [[-0.3, -0.3, -0.25], [0.55, 0.0, 0.25]], fine > 0.5 ? 0.017 : 0.03, Math.round(1300 * fine)), GOLD);
  const n = fine > 0.5 ? 1 : 0;
  for (const s of [1, -1]) {
    // horns: back and up, with a fork; ears; the eye
    add(top, horn([[-0.2, 0.2, 0.1 * s], [-0.36, 0.36, 0.17 * s], [-0.56, 0.44, 0.2 * s], [-0.82, 0.62, 0.17 * s]], 0.052, { n: 4 + 2 * n, sides: 6 + 2 * n }), { ...IVORY, tint: (p) => V.mix([0.75, 0.4, 0.12], IVORY.c, step(-0.25 * k, -0.6 * k, p[0])) });
    add(top, horn([[-0.44, 0.41, 0.18 * s], [-0.5, 0.54, 0.24 * s], [-0.62, 0.66, 0.27 * s]], 0.032, { n: 3 + n, sides: 5 + 2 * n }), IVORY);
    add(top, horn([[-0.26, 0.12, 0.17 * s], [-0.36, 0.15, 0.27 * s], [-0.5, 0.2, 0.33 * s]], 0.055, { n: 3 + n, sides: 6, flat: 0.45, up: [0, 0, 1], belly: 0.5 }), JADE);
    add(top, place(ball(0.052, 14, 9), move(0.075, 0.108, 0.152 * s)), { c: [1, 0.32, 0.04], r: 0.05, g: 1, e: 1, tint: (p) => (Math.abs(p[0] / k - 0.095) < 0.013 && Math.abs(p[1] / k - 0.108) < 0.04 ? { c: [0.02, 0, 0], e: 0 } : null) });
    // whiskers
    add(top, horn([[0.5, 0.04, 0.12 * s], [0.6, 0.0, 0.24 * s], [0.5, -0.14, 0.38 * s], [0.24, -0.16, 0.5 * s], [0.02, 0.0, 0.58 * s], [-0.12, 0.14, 0.56 * s]], 0.017, { n: 3 + 2 * n, sides: 5, tip: 0.15 }), GOLD);
    // teeth: the fangs and the row behind them
    for (const [x, z, h] of [[0.5, 0.07, 0.1], [0.41, 0.1, 0.055], [0.34, 0.105, 0.05], [0.27, 0.11, 0.05], [0.2, 0.112, 0.045], [0.13, 0.115, 0.045]].slice(0, n ? 6 : 2))
      add(top, horn([[x, -0.045, z * s], [x + 0.005, -0.045 - h * 0.6, z * s], [x - 0.015, -0.045 - h, z * s * 0.96]], 0.019, { n: 2, sides: 5 }), IVORY);
    for (const [x, z, h] of [[0.43, 0.055, 0.1], [0.35, 0.075, 0.05], [0.27, 0.085, 0.045], [0.19, 0.095, 0.045]].slice(0, n ? 4 : 1))
      add(jaw, horn([[x, -0.125, z * s], [x + 0.01, -0.125 + h * 0.6, z * s], [x - 0.01, -0.125 + h, z * s]], 0.017, { n: 2, sides: 5 }), IVORY);
    // the mane: locks of flame streaming back off the cheeks and the crown, their tips dipped in jade
    const locks = n ? 13 : 6;
    for (let i = 0; i < locks; i++) {
      const a = -1.15 + (2.5 * i) / (locks - 1);
      const at = [-0.2 - 0.05 * Math.cos(a), 0.03 + 0.17 * Math.sin(a), 0.165 * Math.cos(a * 0.75) * s];
      const d = V.norm([-1, 0.5 * Math.sin(a), 0.75 * Math.cos(a) * s]);
      const len = 0.3 + 0.12 * Math.sin(i * 2.3);
      add(top, flame(at, d, len, 0.048, 0.3 + 0.15 * Math.sin(i * 1.7), 5 + n), { ...GOLD, tint: (p) => V.mix(GOLD.c, [0.05, 0.36, 0.17], step(0.5, 1, V.len(V.sub(V.mul(p, 1 / k), at)) / len)) });
    }
    for (let i = 0; i < (n ? 5 : 2); i++) add(jaw, flame([0.2 - i * 0.085, -0.17, 0.06 * s], V.norm([-0.55, -1, 0.25 * s]), 0.2 + 0.05 * (i % 2), 0.034, 0.35, 5), GOLD);
  }
  // the crest between the horns, the tongue
  for (let i = 0; i < (n ? 5 : 2); i++) add(top, flame([0.0 - i * 0.075, 0.215 + 0.012 * i, 0], V.norm([-0.75, 0.8, 0]), 0.17 + 0.03 * i, 0.034, 0.3, 5), GOLD);
  add(jaw, horn([[-0.05, -0.13, 0], [0.18, -0.115, 0], [0.36, -0.07, 0], [0.5, -0.085, 0.01], [0.56, -0.04, 0.02]], 0.055, { n: 4, sides: 7, flat: 0.3, tip: 0.1 }), { c: [0.5, 0.01, 0.02], r: 0.2 });
  return [top, jaw];
}

// Its body: tail at the pearl, over the right-hand column and down it, along under the window, up the
// left-hand column and over to the head: once round the whole frame
const HELIX = 0.36;
const spine = [];
{
  const { x: cx, z: cz } = COLUMN;
  const yT = 2.55;
  const yB = -0.82;
  const turns = 2.5;
  const coil = (s, up) => {
    const N = 74;
    const a0 = s < 0 ? 0.35 * Math.PI : 0.65 * Math.PI;
    const out = [];
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      const a = a0 - s * turns * TAU * t - s * 0.35 * t;
      const y = yT + (yB - yT) * t;
      const d = [Math.cos(a), 0, Math.sin(a)];
      out.push({ p: [s * cx + d[0] * HELIX, y, cz + d[2] * HELIX], up: V.norm([d[0], 0.25, d[2]]) });
    }
    return up ? out.reverse() : out;
  };
  const run = (pts) => curve(pts, 9).map((p) => ({ p, up: V.norm([0, 0.8, 0.75]) }));
  const right = coil(1);
  const left = coil(-1, true);
  const [r0, l1] = [right[0].p, left[left.length - 1].p];
  const [r1, l0] = [right[right.length - 1].p, left[0].p];
  spine.push(...run([[0.92, 3.18, 0.62], [1.12, 2.92, 0.66], [1.5, 2.88, 0.64], [1.85, 3.06, 0.58], V.add(r0, [0.0, 0.32, 0.12]), r0]).slice(0, -1));
  spine.push(...right);
  spine.push(...run([r1, V.add(r1, [-0.25, -0.3, 0.12]), [1.45, -1.27, 0.5], [0.75, -1.15, 0.5], [0, -1.26, 0.5], [-0.75, -1.15, 0.5], [-1.45, -1.27, 0.5], V.add(l0, [0.25, -0.3, 0.12]), l0]).slice(1, -1));
  spine.push(...left);
  spine.push(...run([l1, V.add(l1, [0.0, 0.32, 0.12]), [-1.75, 3.1, 0.52], [-1.3, 2.86, 0.55], [-0.95, 2.86, 0.62], HEAD.at]).slice(1));
  // (evened out: a step every 6 cm-ish, and the back never twists in a jump)
  const even = [];
  let left_ = 0;
  for (let i = 0; i < spine.length - 1; i++) {
    const a = spine[i];
    const b = spine[i + 1];
    const L = V.len(V.sub(b.p, a.p));
    for (; left_ < L; left_ += 0.065) even.push({ p: V.mix(a.p, b.p, left_ / L), up: V.norm(V.mix(a.up, b.up, left_ / L)) });
    left_ -= L;
  }
  for (let k = 0; k < 6; k++)
    for (let i = 1; i < even.length - 1; i++) {
      even[i].p = V.mix(even[i].p, V.mul(V.add(even[i - 1].p, even[i + 1].p), 0.5), 0.5);
      even[i].up = V.norm(V.add(V.add(even[i - 1].up, even[i + 1].up), even[i].up));
    }
  spine.splice(0, spine.length, ...even);
}
const girth = (t) => 0.142 * (0.13 + 0.87 * step(0, 0.3, t)) * (1 - 0.12 * step(0.9, 1, t));
function dragonBody() {
  const D = new Piece('dragon');
  const N = spine.length;
  // (a round back, a flatter belly)
  const sec = circle(1, 14).map(([x, y]) => [x, y < 0 ? y * 0.86 : y]);
  D.add(sweep(spine.map((q, i) => ({ ...q, k: girth(i / (N - 1)) })), sec, { uv: (v, u) => [u, v] }), {
    ...GOLD,
    r: 0.27,
    crease: 80,
  });
  const at = (i) => {
    const q = spine[i];
    const t = V.norm(V.sub(spine[Math.min(N - 1, i + 1)].p, spine[Math.max(0, i - 1)].p));
    const s = V.norm(V.cross(q.up, t));
    return { p: q.p, t, s, u: V.cross(t, s), r: girth(i / (N - 1)) };
  };
  // the fins down its back: every one a little flame leaning at the tail
  for (let i = 5; i < N - 4; i += 2) {
    const { p, t, u, r } = at(i);
    const d = V.norm(V.add(u, V.mul(t, -0.75)));
    const top = V.add(p, V.mul(u, r * 2));
    if (Math.abs(top[0]) < HALF + 0.14 && Math.abs(top[1] - RIG.y) < HALF + 0.14) continue; // (not across the reels)
    const f = horn([V.add(p, V.mul(u, r * 0.8)), V.add(p, V.add(V.mul(u, r * 1.25), V.mul(t, -0.01))), V.add(V.add(p, V.mul(u, r)), V.mul(d, r * 0.95))], r * 0.42, { n: 2, sides: 4, flat: 0.3, up: V.cross(t, u) });
    D.add(f, { ...GOLD, r: 0.38, crease: 60 });
  }
  // the brush at the end of its tail
  for (let i = 0; i < 7; i++) {
    const { p, t, u, s } = at(2);
    const a = (i - 3) * 0.42;
    D.add(flame(p, V.norm(V.add(V.mul(t, -1), V.add(V.mul(u, Math.sin(a) * 0.9), V.mul(s, Math.cos(i * 2) * 0.3)))), 0.34 - Math.abs(a) * 0.09, 0.036, 0.3), { ...GOLD, r: 0.18 });
  }
  // four legs, each with its claws over a corner of the reels' frame
  const legs = [[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([sx, sy]) => {
    const foot = [sx * (HALF + 0.1), RIG.y + sy * (HALF + 0.05), 0.36];
    // (the hip: the nearest bit of the body out past that corner)
    const from = [sx * 2.0, foot[1] + sy * 0.1 - 0.12, 0.45];
    let best = 0;
    spine.forEach((q, i) => (V.len(V.sub(q.p, from)) < V.len(V.sub(spine[best].p, from)) ? (best = i) : 0));
    return { sx, sy, foot, hip: spine[best].p };
  });
  for (const { sx, sy, foot, hip } of legs) {
    const knee = V.add(V.mix(hip, foot, 0.5), [sx * 0.07, sy * 0.1 + 0.05, 0.2]);
    const line = curve([hip, V.mix(hip, knee, 0.6), knee, V.mix(knee, foot, 0.6), V.add(foot, [0, 0, 0.05])], 4);
    D.add(sweep(line.map((p, i) => ({ p, up: [0, 0.2, 1], k: 0.095 - 0.05 * (i / (line.length - 1)) })), circle(1, 9)), { ...GOLD, crease: 80 });
    // a flame off the elbow, the paw, the claws
    for (let i = 0; i < 3; i++) D.add(flame(knee, V.norm([sx * (0.8 - i * 0.2), sy * 0.25 + i * 0.35, 0.35]), 0.2 - i * 0.03, 0.03, 0.3), { ...GOLD, r: 0.18 });
    D.add(place(ball(0.062, 10, 7), chain(size(1, 1, 0.7), move(...V.add(foot, [0, 0, 0.055])))), { ...GOLD, crease: 80 });
    for (let i = 0; i < 4; i++) {
      const a = Math.atan2(-sy, -sx) + (i - 1.5) * 0.52;
      const d = [Math.cos(a), Math.sin(a), 0];
      D.add(horn([V.add(foot, [d[0] * 0.03, d[1] * 0.03, 0.07]), V.add(foot, [d[0] * 0.1, d[1] * 0.1, 0.1]), V.add(foot, [d[0] * 0.155, d[1] * 0.155, 0.055])], 0.03, { n: 2, sides: 6, tip: 0.5 }), { ...GOLD, crease: 80 });
      D.add(horn([V.add(foot, [d[0] * 0.15, d[1] * 0.15, 0.06]), V.add(foot, [d[0] * 0.185, d[1] * 0.185, 0.035]), V.add(foot, [d[0] * 0.2, d[1] * 0.2, -0.03])], 0.02, { n: 2, sides: 5 }), { ...IVORY });
    }
  }
  return D;
}

// ---------------------------------------------------------------- the cabinet
const at = (...fs) => (s) => place(s, chain(...fs));
const onDeck = (x, v, h = 0) => chain(turn('x', -(Math.PI / 2 - DECK.a)), move(...deckAt(x, v, h))); // z up off the deck, y up its slope
/** A flat lacquer panel in a thin gold frame, facing +z. */
const panel = (w, h, r = 0.05) => [frame(rounded(w, h, r, 4), [[0.03, -0.01], [0.034, 0.014], [0.02, 0.024], [0.0, 0.014], [-0.006, 0.0]]), frame(rounded(w, h, r, 4), [[-0.004, 0.001], [-0.05, 0.002]], true)];
/** An auspicious cloud: a gold scroll in relief, curling round itself. */
const cloud = (r, turns = 1.6, w = 0.03) => {
  const pts = Array.from({ length: 26 }, (_, i) => {
    const t = i / 25;
    const a = t * turns * TAU;
    const k = r * (1 - 0.82 * t);
    return { p: [Math.cos(a) * k, Math.sin(a) * k, 0.012 + 0.02 * t], up: [0, 0, 1], k: [w * (1 - 0.45 * t), w * 0.8] };
  });
  return sweep(pts, circle(1, 6));
};
const ribbon = (pts, w, n = [0, 0, 1], loop = false) => {
  // (a flat strip of light: u runs along it, so the light can too)
  const N = pts.length;
  let L = 0;
  const s = [0];
  for (let i = 1; i < N + (loop ? 1 : 0); i++) s.push((L += V.len(V.sub(pts[i % N], pts[i - 1]))));
  const P = [];
  const UV = [];
  const I = [];
  for (let i = 0; i < s.length; i++) {
    const a = pts[loop ? (i + N - 1) % N : Math.max(0, i - 1)];
    const b = pts[loop ? (i + 1) % N : Math.min(N - 1, i + 1)];
    const side = V.mul(V.norm(V.cross(n, V.sub(b, a))), w / 2);
    P.push(V.sub(pts[i % N], side), V.add(pts[i % N], side));
    UV.push([s[i] / L, 0], [s[i] / L, 1]);
    if (i) I.push(2 * i - 2, 2 * i, 2 * i - 1, 2 * i - 1, 2 * i, 2 * i + 1);
  }
  const f = V.dot(V.cross(V.sub(P[I[1]], P[I[0]]), V.sub(P[I[2]], P[I[0]])), n) < 0;
  return { P, UV, I: f ? I.map((_, i) => I[i - (i % 3) + [0, 2, 1][i % 3]]) : I };
};

function cabinet() {
  const C = new Piece('cabinet');
  const L = new Piece('leds');
  const led = (s, id) => {
    s.UV = s.UV.map(([u]) => [u, id]);
    L.add(s, { e: 1 });
  };
  const put = (m, s, ...fs) => [s].flat().forEach((q) => C.add(fs.length ? place(q, chain(...fs)) : q, m));

  // ---- the reels' frame: a well of black lacquer, a fat gold moulding with a string of beads in it
  const win = rounded(2 * HALF, 2 * HALF, 0.07, 5);
  const mid = move(0, RIG.y, 0);
  put(BLACK, frame(win, [[0.05, 0.19], [0.012, 0.19], [0.0, 0.17], [0.0, 0.02], [0.3, -0.3], [0.3, -0.42]]), mid);
  put(GOLD, frame(win, [[0.3, 0.0], [0.3, 0.17], [0.285, 0.2], [0.25, 0.215], [0.225, 0.2], [0.21, 0.175], [0.19, 0.175], [0.175, 0.205], [0.14, 0.25], [0.1, 0.262], [0.07, 0.25], [0.055, 0.22], [0.05, 0.185]]), mid);
  for (let i = 0, n = 150, pts = win; i < n; i++) {
    // (beads, evenly spaced along the moulding)
    const per = 8 * HALF;
    let d = (i / n) * per;
    const line = [...pts, pts[0]].map(([x, y, nx, ny]) => [x + nx * 0.2, y + ny * 0.2, 0.182]);
    const tot = line.slice(1).reduce((s, p, j) => s + V.len(V.sub(p, line[j])), 0);
    d *= tot / per;
    for (let j = 1; j < line.length; j++) {
      const l = V.len(V.sub(line[j], line[j - 1]));
      if (d <= l) {
        put(GOLD, place(ball(0.021, 6, 4), move(...V.mix(line[j - 1], line[j], d / (l || 1)))), mid);
        break;
      }
      d -= l;
    }
  }
  const off = (o, z) => rounded(2 * HALF, 2 * HALF, 0.07, 6).map(([x, y, nx, ny]) => [x + nx * o, y + ny * o + RIG.y, z]);
  led(ribbon(off(0.345, 0.165), 0.032, [0, 0, 1], true), 0);
  // the oxblood surround it all sits in, with a thin gold line round the outside
  put(OXBLOOD, frame(win, [[0.5, -0.1], [0.5, 0.1], [0.47, 0.13], [0.4, 0.15], [0.36, 0.15], [0.355, 0.13], [0.33, 0.13], [0.325, 0.15], [0.29, 0.15]]), mid);
  put(GOLD, frame(win, [[0.455, 0.12], [0.45, 0.145], [0.435, 0.155], [0.42, 0.145], [0.415, 0.13]]), mid);
  // the back: solid all the way round (walk round it and it's a cabinet, not a stage set)
  put(BLACK, box(5.0, 4.6, 0.75, 0.08, 3), move(0, 0.82, -0.8));
  put(OXBLOOD, panel(4.2, 3.8)[1], turn('y', Math.PI), move(0, 0.8, -1.179));
  put(BRUSHED, panel(4.2, 3.8)[0], turn('y', Math.PI), move(0, 0.8, -1.179));
  for (const s of [-1, 1]) {
    const f = [turn('y', (s * Math.PI) / 2), move(s * 2.503, 0.8, -0.8)];
    const [g, p] = panel(0.44, 3.8, 0.04);
    put(BRUSHED, g, ...f);
    put(OXBLOOD, p, ...f);
  }

  // ---- the columns the dragon's wound round
  for (const s of [-1, 1]) {
    const H = COLUMN.y1 - COLUMN.y0;
    const f = [move(s * COLUMN.x, COLUMN.y0, COLUMN.z)];
    const r = COLUMN.r;
    put(OXBLOOD, lathe([[r, 0.2], [r * 1.03, H * 0.4], [r * 0.94, H - 0.2]], 28), ...f);
    const foot = [[0.27, 0], [0.27, 0.05], [0.255, 0.07], [0.235, 0.075], [0.235, 0.1], [0.245, 0.12], [0.225, 0.16], [0.185, 0.19], [0.175, 0.21], [0.185, 0.23], [0.17, 0.25], [r, 0.25]];
    put(GOLD, lathe(foot, 28), ...f);
    put(GOLD, lathe(foot.map(([a, y]) => [a, H - y]).reverse(), 28), ...f);
    for (const y of [0.42, H - 0.42]) put(GOLD, lathe([[r, y - 0.02], [r + 0.022, y - 0.012], [r + 0.022, y + 0.012], [r, y + 0.02]], 24), ...f);
  }

  // ---- the brow over the reels, with clouds carved on it, and the pearl's cradle
  put(BLACK, box(5.2, 0.7, 0.62, 0.06, 3), move(0, 2.98 + 0.12, -0.12));
  for (const y of [2.79, 3.4]) put(GOLD, box(5.26, 0.05, 0.68, 0.022, 2), move(0, y, -0.12));
  for (const s of [-1, 1]) {
    for (const [x, y, r, d] of [[2.32, 3.12, 0.17, 1], [2.02, 3.02, 0.11, -1], [1.32, 3.2, 0.13, 1], [1.08, 3.12, 0.085, -1], [0.72, 3.22, 0.1, 1]]) put(BRUSHED, cloud(r), size(s * d, 1, 1), move(s * x, y, 0.195));
    // a jade disc at each end of it
    put(JADE, lathe([[0.05, -0.02], [0.11, -0.02], [0.115, 0.02], [0.05, 0.02]], 20), turn('x', Math.PI / 2), move(s * 1.68, 3.1, 0.2));
  }
  for (let i = 0; i < 9; i++) {
    // (fire, licking up round it)
    const a = -0.3 + (i / 8) * (Math.PI + 0.6);
    const d = [Math.cos(a), Math.sin(a), 0];
    const from = V.add(PEARL, V.add(V.mul(d, 0.155), [0, 0, -0.06]));
    const len = 0.15 + 0.1 * Math.max(0, Math.sin(a)) + 0.03 * (i % 2);
    put({ c: [1, 0.3, 0.03], m: 0.5, r: 0.25, tint: (p) => { const t = clamp(V.len(V.sub(p, from)) / len); return { c: V.mix([0.85, 0.24, 0.02], [0.55, 0.01, 0.004], t), e: 0.5 * (1 - 0.35 * t) }; } }, flame(from, V.norm(V.add(d, [0, 0.9, -0.1])), len, 0.045, (i % 2 ? 1 : -1) * 0.25));
  }
  put(GOLD, horn([[PEARL[0], PEARL[1] - 0.12, PEARL[2] - 0.1], [PEARL[0], PEARL[1] - 0.2, 0.6], [PEARL[0], PEARL[1] - 0.05, 0.1]], 0.06, { n: 4, sides: 8, tip: 0.8 }));

  roof(put);
  belly(put, led);
  deck(put, led);

  // ---- the two glasses either side: slim black blades in a gold edge, light all the way round
  for (const [i, k] of ['left', 'right'].entries()) {
    const { at: p, w, h, yaw } = SIDES[k];
    const f = [turn('y', yaw), move(...p)];
    const o = rounded(w, h, 0.09, 5);
    put(BLACK, frame(o, [[-0.03, -0.13], [0.06, -0.13], [0.085, -0.105], [0.085, -0.03], [0.07, -0.005], [0.05, 0.0]]), ...f);
    put(BLACK, frame(rounded(w + 0.1, h + 0.1, 0.12, 5), [[0, -0.1], [-0.04, -0.13]], true), size(1, 1, -1), move(0, 0, -0.26), ...f);
    put(GOLD, frame(o, [[0.055, -0.01], [0.055, 0.02], [0.04, 0.034], [0.02, 0.03], [0.008, 0.012], [0.0, -0.02]]), ...f);
    led(place(ribbon(o.map(([x, y, a, b]) => [x + a * 0.072, y + b * 0.072, 0.0015]), 0.018, [0, 0, 1], true), chain(...f)), 1 + i);
    // …on two gold arms off the column
    const s = Math.sign(p[0]);
    for (const y of [1.5, -0.35]) put(GOLD, horn([[s * COLUMN.x, y, 0.02], [s * 2.62, y - 0.05, 0.05], [s * 2.9, y, 0.22]], 0.045, { n: 4, sides: 8, tip: 0.9 }));
  }

  // ---- the lever's housing, on the right-hand end of the deck: a lacquered drum with gold cheeks,
  // on a bracket off the cabinet, a slot for the arm to swing in
  {
    const [x, y, z] = LEVER.at;
    const drum = (r0, r1, w) => place(lathe([[r0, -w / 2], [r1 - 0.02, -w / 2], [r1, -w / 2 + 0.02], [r1, w / 2 - 0.02], [r1 - 0.02, w / 2], [r0, w / 2]], 40), turn('z', Math.PI / 2));
    for (const s of [-1, 1]) {
      put(OXBLOOD, drum(0.001, 0.34, 0.14), move(x + s * 0.12, y, z));
      put(GOLD, drum(0.29, 0.365, 0.05), move(x + s * 0.2, y, z));
      put(GOLD, place(lathe([[0.14, 0], [0.13, 0.03], [0.09, 0.035], [0.08, 0.06], [0.001, 0.075]], 24), turn('z', (-s * Math.PI) / 2)), move(x + s * 0.19, y, z));
      put(JADE, ball(0.05, 12, 8), move(x + s * 0.26, y, z));
    }
    put(BLACK, box(0.62, 0.5, 0.62, 0.08, 3), move(x - 0.05, y - 0.42, z - 0.05));
    put(GOLD, box(0.66, 0.05, 0.66, 0.02, 2), move(x - 0.05, y - 0.2, z - 0.05));
    put(BLACK, box(0.8, 0.3, 0.5, 0.08, 2), move(x - 0.55, y - 0.86, z - 0.1));
    put(BLACK, box(0.4, 0.6, 0.5, 0.08, 2), move(x - 0.05, y - 0.72, z - 0.05));
  }
  return [C, L];
}

// A pagoda roof in black-glazed tiles, gold at the eaves, its corners swept up
function roof(put) {
  const Y = 3.42;
  const HX = 3.75;
  const HZ = 1.25;
  const lift = (x) => 0.42 * Math.abs(x / HX) ** 4;
  // (v: 0 at the eave, 1 at the ridge: steep at the top, flattening out)
  const slope = (x, v, dir) => {
    const inset = v * 0.95;
    const X = x * (1 - inset / HX);
    return [X, Y + lift(x) * (1 - v) ** 2 + 1.02 * (0.42 * v + 0.58 * v * v), dir * (HZ * (1 - v) + 0.06) - 0.12];
  };
  for (const dir of [1, -1]) {
    const n = 46;
    const rings = Array.from({ length: 9 }, (_, i) => Array.from({ length: n * 2 + 1 }, (_, j) => slope(-HX + (j / (n * 2)) * 2 * HX, i / 8, dir)));
    const f = skin(dir > 0 ? rings : rings.map((r) => [...r].reverse()), { shut: false });
    put({ ...BLACK, r: 0.16, crease: 70 }, f);
    // the round tiles running down it, each with a gold end
    for (let j = 0; j <= n; j += 1.5) {
      const x = -HX + (j / n) * 2 * HX;
      const line = Array.from({ length: 7 }, (_, i) => ({ p: V.add(slope(x, i / 6, dir), [0, 0.02, 0]), up: [0, 0.6, dir * 0.8] }));
      put({ ...OXBLOOD, r: 0.14, crease: 70 }, sweep(line, circle(0.045, 7)));
      const [a, b, c] = slope(x, 0, dir);
      put(GOLD, place(lathe([[0.001, 0.03], [0.03, 0.026], [0.034, 0.012], [0.056, 0.012], [0.058, -0.02]].reverse(), 10), chain(turn('x', (dir * Math.PI) / 2), move(a, b + 0.02, c + dir * 0.02))));
    }
    // the eave's gold edge
    const edge = Array.from({ length: 41 }, (_, i) => ({ p: V.add(slope(-HX + (i / 40) * 2 * HX, 0, dir), [0, -0.05, 0]), up: [0, 1, 0] }));
    put(GOLD, sweep(edge, [[-0.035, -0.05], [0.035, -0.05], [0.045, 0.03], [-0.045, 0.03]], {}));
  }
  // underneath: the rafters' lacquer
  const under = (dir) => Array.from({ length: 25 }, (_, j) => V.add(slope(-HX + (j / 24) * 2 * HX, 0, dir), [0, -0.07, -dir * 0.02]));
  put({ ...OXBLOOD, crease: 70 }, skin([under(-1), under(1)].map((r) => r), { shut: false }));
  // the gable ends, the ridge and its flames, a dragon-tail curl on each corner
  for (const s of [-1, 1]) {
    const e = (dir) => Array.from({ length: 9 }, (_, i) => slope(s * HX, i / 8, dir));
    put({ ...OXBLOOD, crease: 70 }, skin(s > 0 ? [e(1), e(-1)] : [e(-1), e(1)], { shut: false }));
    for (const dir of [1, -1]) {
      const c = slope(s * HX, 0, dir);
      const hip = Array.from({ length: 9 }, (_, i) => slope(s * HX, 1 - i / 8, dir)).map((p) => V.add(p, [0, 0.03, 0]));
      put(GOLD, sweep([...hip, V.add(c, [s * 0.14, 0.12, dir * 0.06]), V.add(c, [s * 0.24, 0.27, dir * 0.08]), V.add(c, [s * 0.24, 0.42, dir * 0.06]), V.add(c, [s * 0.15, 0.46, dir * 0.04])].map((p, i) => ({ p, up: [0, 1, 0.01], k: i < 9 ? 1 : 1 - (i - 8) * 0.2 })), circle(0.06, 8)), );
    }
    const top = Y + 1.02;
    put(GOLD, horn([[s * 2.7, top, -0.12], [s * 2.95, top + 0.12, -0.12], [s * 3.02, top + 0.4, -0.12], [s * 2.8, top + 0.56, -0.12], [s * 2.62, top + 0.44, -0.12]], 0.1, { n: 5, sides: 8, up: [0, 0, 1] }));
    for (let i = 0; i < 3; i++) put(GOLD, flame([s * (2.5 - i * 0.22), top + 0.1, -0.12], V.norm([s * 0.3, 1, 0]), 0.26 - i * 0.05, 0.05, 0.3));
  }
  put(GOLD, box(5.7, 0.16, 0.2, 0.05, 3), move(0, Y + 1.05, -0.12));
  put(OXBLOOD, box(5.5, 0.16, 0.13, 0.03, 2), move(0, Y + 1.18, -0.12));
  put(GOLD, box(5.6, 0.05, 0.18, 0.02, 2), move(0, Y + 1.28, -0.12));
  put(JADE, ball(0.15, 20, 12), move(0, Y + 1.52, -0.12));
  put(GOLD, lathe([[0.2, 0], [0.16, 0.05], [0.09, 0.09], [0.11, 0.13], [0.1, 0.15]], 20), move(0, Y + 1.29, -0.12));
  // the name over the eaves: a gold-edged board for the lit sign
  const { at: p, w, h, tilt } = PLAQUE;
  const f = [turn('x', -tilt), move(...p)];
  put(GOLD, frame(rounded(w, h, 0.08, 4), [[0.07, -0.1], [0.07, 0.03], [0.05, 0.05], [0.02, 0.045], [0.0, 0.02], [0.0, -0.01]]), ...f);
  put(BLACK, box(w + 0.08, h + 0.08, 0.3, 0.04, 2), move(0, 0, -0.17), ...f);
}

// Everything under the deck: the body, the lit belly glass, the plinth
function belly(put, led) {
  const top = -2.0; // (under the front of the deck)
  const H = top - FLOOR_Y;
  const W = 6.0;
  const D = 2.0;
  const z = 0.1;
  put(BLACK, box(W, H, D, 0.1, 4), move(0, FLOOR_Y + H / 2, z));
  put(BLACK, box(W - 0.1, 0.72, 1.42, 0.06, 3), move(0, -1.78, -0.21)); // (and up behind it, to the reels)
  for (const [w, h, d, y] of [[W + 0.36, 0.16, D + 0.34, 0.08], [W + 0.22, 0.1, D + 0.2, 0.2]]) put(BRUSHED, box(w, h, d, 0.04, 2), move(0, FLOOR_Y + y, z));
  led(ribbon(Array.from({ length: 30 }, (_, i) => [-W / 2 + 0.1 + (i / 29) * (W - 0.2), FLOOR_Y + 0.3, z + D / 2 + 0.03]), 0.035, V.norm([0, 0.5, 1])), 3);
  // fluted gold corners
  for (const s of [-1, 1])
    for (const e of [-1, 1]) {
      const wave = (a) => 1 - 0.09 * Math.abs(Math.sin(a * 6)) ** 0.6;
      put(BRUSHED, lathe([[0.13, 0.25], [0.13, H - 0.25]], 48, wave), move(s * (W / 2 - 0.05), FLOOR_Y, z + e * (D / 2 - 0.05)));
      for (const y of [0.25, H - 0.25]) put(GOLD, lathe([[0.13, -0.05], [0.17, -0.04], [0.175, 0], [0.17, 0.04], [0.13, 0.05]], 20), move(s * (W / 2 - 0.05), FLOOR_Y + y, z + e * (D / 2 - 0.05)));
    }
  // the glass, dead centre and low enough to clear the deck from where you stand
  const { at: p, w, h } = BELLY;
  put(GOLD, frame(rounded(w, h, 0.12, 5), [[0.1, -0.12], [0.1, 0.02], [0.075, 0.05], [0.035, 0.05], [0.01, 0.025], [0.0, -0.03]]), move(...p));
  led(ribbon(rounded(w, h, 0.12, 6).map(([x, y, a, b]) => [x + a * 0.14 + p[0], y + b * 0.14 + p[1], z + D / 2 + 0.006]), 0.03, [0, 0, 1], true), 4);
  for (const s of [-1, 1]) {
    // a long panel either side of it, with a jade roundel
    const f = [move(s * 2.4, p[1], z + D / 2 + 0.004)];
    const [g, q] = panel(0.62, 1.5, 0.06);
    put(GOLD, g, ...f);
    put(OXBLOOD, q, ...f);
    put(JADE, lathe([[0.07, -0.02], [0.17, -0.02], [0.18, 0.0], [0.17, 0.03], [0.07, 0.03], [0.06, 0]], 24), turn('x', Math.PI / 2), ...f, move(0, 0, 0.02));
    for (const e of [-1, 1]) put(BRUSHED, cloud(0.14), size(s, e, 1), move(0, e * 0.42, 0), ...f);
    // and the ends of the cabinet
    const g2 = [turn('y', (s * Math.PI) / 2), move(s * (W / 2 + 0.002), FLOOR_Y + H / 2 + 0.1, z)];
    const [a, b] = panel(1.4, 1.8, 0.08);
    put(BRUSHED, a, ...g2);
    put(OXBLOOD, b, ...g2);
    put(GOLD, cloud(0.42, 1.9, 0.05), size(s, 1, 1), ...g2);
    put(JADE, ball(0.09, 14, 8), size(1, 1, 0.5), ...g2);
  }
}

// The deck: black lacquer with a line of gold let into it, a well for the display, a ring for every button
function deck(put, led) {
  const { d, w } = DECK;
  const T = 0.3;
  put(BLACK, box(w, d, T, 0.05, 3), onDeck(0, d / 2, -T / 2));
  // (what it stands on: down to the body)
  put(BLACK, box(w - 0.3, 0.4, 1.0, 0.06, 2), move(0, -2.04, 0.75));
  const line = (hw, hh, r, o) => frame(rounded(hw, hh, r, 5), [[0.012, -0.004], [0.01, 0.007], [0.0, 0.009], [-0.01, 0.007], [-0.012, -0.004]].map(([a, b]) => [a + o, b]));
  put(GOLD, line(w - 0.24, d - 0.2, 0.09, 0), onDeck(0, d / 2 + 0.005));
  // the display's surround, and a thin light under it
  put(GOLD, frame(rounded(STRIP.w, STRIP.h, 0.07, 5), [[0.055, -0.01], [0.055, 0.03], [0.035, 0.045], [0.012, 0.035], [0.0, 0.004]]), onDeck(STRIP.x, STRIP.v));
  led(place(ribbon(Array.from({ length: 24 }, (_, i) => [-w / 2 + 0.25 + (i / 23) * (w - 0.5), 0, 0.008]), 0.022), onDeck(0, 0.645)), 5);
  for (const k of KEYS) {
    const o = k.r ? rounded(2 * k.r, 2 * k.r, k.r - 1e-4, k.id === 'spin' ? 12 : 8) : rounded(k.w, k.h, 0.09, 5);
    const big = k.id === 'spin' ? 1.7 : 1;
    put(GOLD, frame(o, [[0.05 * big, -0.01], [0.05 * big, 0.03], [0.036 * big, 0.05 * big], [0.018 * big, 0.052 * big], [0.008, 0.035], [0.008, -0.01]]), onDeck(k.x, k.v));
    if (k.id === 'spin') for (let i = 0; i < 28; i++) put(GOLD, ball(0.017, 6, 4), move(Math.cos((i / 28) * TAU) * (k.r + 0.115), Math.sin((i / 28) * TAU) * (k.r + 0.115), 0.012), onDeck(k.x, k.v));
  }
  // jade let into the corners
  for (const s of [-1, 1]) put(JADE, ball(0.05, 12, 6), size(1, 1, 0.45), onDeck(s * (w / 2 - 0.2), STRIP.v));
  // gold cheeks at the ends
  for (const s of [-1, 1]) put(GOLD, box(0.07, d + 0.02, T + 0.06, 0.03, 2), onDeck(s * (w / 2 + 0.02), d / 2, -T / 2 + 0.01));
}
/** The armrest: buttoned oxblood leather, along the edge nearest you. */
function armrest() {
  const A = new Piece('leather');
  const N = 90;
  const W = DECK.w - 0.02;
  const mid = deckAt(0, DECK.d + 0.07, -0.05);
  const path = Array.from({ length: N + 1 }, (_, i) => {
    const t = i / N;
    const x = -W / 2 + t * W;
    // (pinched at every seam, and round at the ends)
    const seam = Math.abs(((t * 8 + 0.5) % 1) - 0.5) * 2;
    const end = Math.sqrt(Math.max(0.02, 1 - Math.max(0, Math.abs(x) - (W / 2 - 0.14)) ** 2 / 0.0196));
    return { p: [x, mid[1], mid[2]], up: [0, Math.cos(DECK.a), Math.sin(DECK.a)], k: (0.9 + 0.1 * step(0, 0.16, seam)) * end };
  });
  A.add(sweep(path, circle(1, 18).map(([x, y]) => [x * 0.2, y * 0.15]), { uv: (v, u) => [v * 1.2, u * 1.2] }), { c: [0.055, 0.004, 0.006], r: 0.4, crease: 80 });
  return A;
}

// ---------------------------------------------------------------- things that move
function lantern() {
  const L = new Piece('lantern');
  // (hung from 0: a chain, a cap, a silk body with twelve ribs lit from inside, a tassel)
  for (let i = 0; i < 6; i++) L.add(place(lathe([[0.02, -0.03], [0.028, 0], [0.02, 0.03]], 6), chain(size(1, 1.1, 0.5), turn('y', (i % 2) * 1.57), move(0, -0.05 - i * 0.075, 0))), GOLD);
  const cap = [[0.02, 0.09], [0.05, 0.085], [0.07, 0.05], [0.15, 0.03], [0.2, 0.0], [0.2, -0.03], [0.17, -0.04]].reverse();
  L.add(place(lathe(cap, 24), move(0, -0.56, 0)), GOLD);
  const body = Array.from({ length: 15 }, (_, i) => {
    const t = i / 14;
    return [0.16 + 0.19 * Math.sin(t * Math.PI) ** 0.75, -1.18 + t * 0.6];
  });
  L.add(lathe(body, 48, (a) => 1 - 0.07 * (1 - Math.abs(Math.sin(a * 6)) ** 0.5)), {
    ...SILK,
    crease: 60,
    tint: (p) => {
      const h = Math.exp(-(((p[1] + 0.92) / 0.2) ** 2));
      return { c: V.mix([0.75, 0.02, 0.012], [1, 0.22, 0.03], h), e: 0.28 + 0.6 * h };
    },
  });
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU;
    L.add(sweep(body.map(([r, y]) => ({ p: [Math.sin(a) * r * 0.945, y, Math.cos(a) * r * 0.945], up: [Math.sin(a), 0, Math.cos(a)] })), circle(0.011, 5)), GOLD);
  }
  L.add(place(lathe(cap.map(([r, y]) => [r, -y]).reverse(), 24), move(0, -1.2, 0)), GOLD);
  L.add(place(ball(0.05, 14, 8), move(0, -1.34, 0)), JADE);
  tassel(L, [0, -1.38, 0], 0.42, 0.06);
  return L;
}
function tassel(to, p, len, r) {
  to.add(place(lathe([[0.4, -0.35], [1, -0.22], [1, -0.1], [0.5, 0]].map(([a, y]) => [a * r * 0.7, y * r * 2.4]), 14), move(...p)), GOLD);
  to.add(place(lathe([[r * 1.15, -len], [r * 1.02, -len * 0.6], [r * 0.7, -r * 0.7]], 44, (a, i) => 1 + (0.1 + 0.05 * (i === 0)) * Math.sin(a * 22)), move(...p)), { ...SILK, crease: 30 });
}
function pearl() {
  const P = new Piece('pearl');
  P.add(ball(0.165, 32, 20), { c: [0.62, 0.55, 0.52], r: 0.1, g: 0.35, e: 0.1, crease: 90 });
  return P;
}
/** A cut stone: the table on top (+z), facets down to the girdle, points under it. at(a) → [x, y] of its outline. */
function cutStone(at, n, { table = 0.55, crown = 0.2, deep = 0.34, belt = 0.05, mid = 0.79 } = {}) {
  const ring = (m, o, k, z) => Array.from({ length: m }, (_, i) => {
    const [x, y] = at(((i + o) / m) * TAU);
    return [x * k, y * k, z];
  });
  const P = [];
  const I = [];
  const add = (r) => ((P.push(...r)), P.length - r.length);
  const c = add([[0, 0, crown]]);
  const t = add(ring(n, 0, table, crown));
  const m = add(ring(n, 0.5, mid, crown * 0.62));
  const g = add(ring(2 * n, 0, 1, belt / 2));
  const h = add(ring(2 * n, 0, 1, -belt / 2));
  const p = add([[0, 0, -deep]]);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const g0 = g + 2 * i;
    const g1 = g + 2 * i + 1;
    const g2 = g + ((2 * i + 2) % (2 * n));
    I.push(c, t + i, t + j, t + i, m + i, t + j, t + j, m + i, m + j, m + i, g0, g1, m + i, g1, g2, m + i, g2, m + j);
    // (the kite between two middles: down to the girdle)
    I.push(...[]);
  }
  for (let i = 0; i < 2 * n; i++) {
    const j = (i + 1) % (2 * n);
    I.push(g + i, h + i, h + j, g + i, h + j, g + j, h + i, p, h + j);
  }
  // (the first ring's kites start at t: patch the triangle each corner leaves)
  for (let i = 0; i < n; i++) I.push(t + i, m + ((i + n - 1) % n), g + 2 * i, t + i, g + 2 * i, m + i);
  return { P, I };
}
/** A gold setting round a stone: a rounded rim and claws holding it. */
function setting(to, at, n, { r = 0.03, out = 0.02, z = -0.03, claws = 8, m = GOLD } = {}) {
  const N = n;
  const pts = Array.from({ length: N }, (_, i) => {
    const [x, y] = at((i / N) * TAU);
    const l = Math.hypot(x, y);
    return { p: [x * (1 + out / l), y * (1 + out / l), z], up: [0, 0, 1] };
  });
  to.add(sweep(pts, circle(1, 8).map(([x, y]) => [x * r, y * r * 1.5]), { loop: true }), { ...m, crease: 70 });
  for (let i = 0; i < claws; i++) {
    const [x, y] = at(((i + 0.5) / claws) * TAU);
    to.add(horn([[x * 1.05, y * 1.05, z], [x * 1.02, y * 1.02, 0.05], [x * 0.9, y * 0.9, 0.085]], 0.026, { n: 3, sides: 6, tip: 0.7 }), { ...m, crease: 70 });
  }
}
function lever() {
  const L = new Piece('lever');
  const h = LEVER.arm;
  L.add(place(lathe([[0.1, -0.045], [0.16, -0.045], [0.16, 0.045], [0.1, 0.045]], 24), turn('z', Math.PI / 2)), BRUSHED);
  L.add(lathe([[0.075, 0.1], [0.07, 0.2], [0.05, 0.26], [0.046, h * 0.55], [0.04, h - 0.32], [0.06, h - 0.28], [0.06, h - 0.25], [0.045, h - 0.22], [0.075, h - 0.17], [0.11, h - 0.12], [0.1, h - 0.1]], 20), GOLD);
  L.add(lathe([[0.056, 0.34], [0.062, 0.36], [0.062, h * 0.5], [0.056, h * 0.52]], 20), { ...OXBLOOD, crease: 60 });
  // the jewel: a ruby cut all over, in five gold claws
  const R = LEVER.ball;
  const rings = 7;
  const m = 12;
  const P = [[0, -R, 0]];
  const I = [];
  for (let i = 1; i < rings; i++) for (let j = 0; j < m; j++) {
    const a = (i / rings) * Math.PI;
    const b = ((j + (i % 2) / 2) / m) * TAU;
    P.push([Math.sin(b) * Math.sin(a) * R, -Math.cos(a) * R, Math.cos(b) * Math.sin(a) * R]);
  }
  P.push([0, R, 0]);
  const id = (i, j) => 1 + (i - 1) * m + (((j % m) + m) % m);
  for (let j = 0; j < m; j++) {
    I.push(0, id(1, j + 1), id(1, j), P.length - 1, id(rings - 1, j), id(rings - 1, j + 1));
    for (let i = 1; i < rings - 1; i++) i % 2 ? I.push(id(i, j), id(i, j + 1), id(i + 1, j), id(i, j), id(i + 1, j), id(i + 1, j - 1)) : I.push(id(i, j), id(i + 1, j + 1), id(i + 1, j), id(i, j), id(i, j + 1), id(i + 1, j + 1));
  }
  L.add(place({ P, I }, move(0, h, 0)), { c: [0.75, 0.005, 0.03], r: 0.03, g: 1, e: 0.12, crease: 0 });
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU;
    const q = (k, y) => [Math.sin(a) * k, h + y, Math.cos(a) * k];
    L.add(horn([q(0.08, -0.17), q(R * 0.98, -0.07), q(R * 1.05, 0.02), q(R * 0.92, 0.1)], 0.024, { n: 3, sides: 6, tip: 0.6 }), GOLD);
  }
  return L;
}
/** One link of the dragon that flies over the courtyard: a length of scaly body with its fin (along +z). */
function link() {
  const D = new Piece('link');
  D.add(sweep([-0.8, -0.4, 0, 0.4, 0.8].map((z) => ({ p: [0, 0, z], up: [0, 1, 0], k: 1 - Math.abs(z) * 0.06 })), circle(1, 14), { uv: (v, u) => [u, v / 7] }), { ...GOLD, r: 0.3, crease: 80 });
  D.add(horn([[0, 0.8, 0.2], [0, 1.4, 0.0], [0, 1.95, -0.7]], 0.42, { n: 3, sides: 5, flat: 0.3, up: [1, 0, 0] }), GOLD);
  return D;
}
function coin() {
  const C = new Piece('coin');
  // (an old Chinese one: round, with a square hole)
  const o = rounded(0.36, 0.36, 0.17, 5);
  const hole = o.map(([x, y]) => {
    const a = Math.atan2(y, x);
    const k = 0.045 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a)));
    return [Math.cos(a) * k, Math.sin(a) * k];
  });
  const ring = (k, z) => o.map(([x, y]) => [x * k, y * k, z]);
  const sq = (k, z) => hole.map(([x, y]) => [x * k, y * k, z]);
  C.add(skin([sq(1, -0.012), sq(1.35, -0.02), sq(1.4, -0.012), ring(0.84, -0.012), ring(0.88, -0.022), ring(1, -0.018), ring(1, 0.018), ring(0.88, 0.022), ring(0.84, 0.012), sq(1.4, 0.012), sq(1.35, 0.02), sq(1, 0.012), sq(1, -0.012)]), GOLD);
  return C;
}

// ---------------------------------------------------------------- 💎 the jewels on the reels
// (in the reels' own units: a cell is 1 across. Each one's then centred and sized to its cell)
const headBits = dragonHead(1, 0.2);
function jewels() {
  const out = {};
  const J = (id) => (out[id] = new Piece('j:' + id));
  const extra = (id, name) => (out[`${id}/${name}`] = new Piece(`j:${id}/${name}`));
  const round = (r, p = 2) => (a) => {
    const c = Math.cos(a);
    const s = Math.sin(a);
    const k = r / (Math.abs(c) ** p + Math.abs(s) ** p) ** (1 / p);
    return [c * k, s * k];
  };
  // 💎 sapphire: a big cushion cut
  {
    const at = round(0.38, 3);
    const j = J('sapph');
    j.add(cutStone(at, 8, { table: 0.52, crown: 0.24 }), { c: [0.012, 0.09, 0.95], r: 0.02, g: 1, e: 0.05, crease: 0 });
    setting(j, at, 48);
  }
  // 🔮 amethyst: a tall six-sided one
  {
    const at = (a) => {
      const k = Math.cos(Math.PI / 6) / Math.cos((((a % (Math.PI / 3)) + Math.PI / 3) % (Math.PI / 3)) - Math.PI / 6);
      return [Math.sin(a) * 0.33 * k, Math.cos(a) * 0.43 * k].reverse().reverse();
    };
    const ccw = (a) => at(-a);
    const j = J('amethyst');
    j.add(cutStone(ccw, 6, { table: 0.5, crown: 0.25, mid: 0.76 }), { c: [0.34, 0.02, 0.85], r: 0.02, g: 1, e: 0.05, crease: 0 });
    setting(j, ccw, 48, { claws: 6 });
  }
  // 🟢 a jade ring, clouds carved round it, gold in the middle
  {
    const j = J('jade');
    const n = 64;
    const prof = [[0.185, -0.05], [0.2, -0.075], [0.3, -0.085], [0.385, -0.07], [0.42, -0.02], [0.42, 0.02], [0.385, 0.07], [0.35, 0.082], [0.3, 0.07], [0.25, 0.082], [0.2, 0.075], [0.185, 0.05], [0.185, -0.05]];
    j.add(place(lathe(prof, n), turn('x', Math.PI / 2)), { ...JADE, crease: 80 });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      j.add(place(cloud(0.052, 1.3, 0.017), chain(turn('z', a), move(Math.cos(a) * 0.3, Math.sin(a) * 0.3, 0.066))), { ...JADE, c: [0.06, 0.45, 0.2] });
    }
    j.add(place(lathe([[0.12, -0.05], [0.18, -0.06], [0.195, -0.03], [0.195, 0.07], [0.18, 0.09], [0.15, 0.085], [0.125, 0.06], [0.12, -0.05]], 40), turn('x', Math.PI / 2)), GOLD);
  }
  // 🧡 an amber heart
  {
    const heart = (a) => {
      // (its outline, by angle from the middle: found by walking the real curve)
      const pts = heart.pts ||= Array.from({ length: 720 }, (_, i) => {
        const t = (i / 720) * TAU;
        return [0.0262 * 16 * Math.sin(t) ** 3, 0.0262 * (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) + 0.05];
      });
      const [c, s] = [Math.cos(a), Math.sin(a)];
      let best = pts[0];
      let d = -2;
      for (const p of pts) {
        const q = (p[0] * c + p[1] * s) / Math.hypot(...p);
        if (q > d) (d = q), (best = p);
      }
      return best;
    };
    const at = (a) => heart(a + Math.PI / 2);
    const j = J('amber');
    j.add(cutStone(at, 12, { table: 0.5, crown: 0.24, mid: 0.76 }), { c: [1, 0.2, 0.006], r: 0.02, g: 1, e: 0.07, crease: 0 });
    setting(j, at, 72, { claws: 6 });
  }
  // 🏮 a lantern, lit
  {
    const j = J('lantern');
    const body = Array.from({ length: 13 }, (_, i) => [0.15 + 0.2 * Math.sin((i / 12) * Math.PI) ** 0.75, -0.26 + (i / 12) * 0.52]);
    j.add(lathe(body, 40, (a) => 1 - 0.08 * (1 - Math.abs(Math.sin(a * 5)) ** 0.5)), {
      ...SILK,
      r: 0.35,
      crease: 60,
      tint: (p) => {
        const h = Math.exp(-((p[1] / 0.17) ** 2)) * step(-0.1, 0.3, p[2]);
        return { c: V.mix([0.7, 0.012, 0.01], [1, 0.16, 0.02], h), e: 0.16 + 0.42 * h };
      },
    });
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * TAU;
      j.add(sweep(body.map(([r, y]) => ({ p: [Math.sin(a) * r * 0.935, y, Math.cos(a) * r * 0.935], up: [Math.sin(a), 0, Math.cos(a)] })), circle(0.012, 5)), GOLD);
    }
    for (const s of [1, -1]) j.add(place(lathe([[0.18, -0.02], [0.2, 0.0], [0.19, 0.03], [0.12, 0.05], [0.07, 0.09], [0.001, 0.095]], 24), chain(size(1, s, 1), move(0, s * 0.265, 0))), GOLD);
    j.add(place(lathe([[0.02, -0.03], [0.05, 0], [0.02, 0.03]], 12), chain(size(0.9, 1.3, 0.5), move(0, 0.4, 0))), GOLD);
    tassel(j, [0, -0.355, 0], 0.16, 0.05);
  }
  // 🪙 a gold ingot: a little boat with a dome in it
  {
    const j = J('ingot');
    const f = S.melt(
      0.05,
      S.cut(0.03, S.egg([0, 0.12, 0], [0.4, 0.36, 0.25]), S.melt(0.02, S.egg([0, 0.36, 0], [0.47, 0.31, 0.6]), S.box([0, 0.6, 0], [1, 0.36, 1], 0.01))),
      S.egg([0, 0.06, 0], [0.19, 0.17, 0.16])
    );
    j.add(place(sculpt(f, [[-0.45, -0.28, -0.3], [0.45, 0.3, 0.3]], 0.02, 1500), turn('x', 0.32)), { ...GOLD, r: 0.13 });
    j.add(place(cloud(0.085, 1.5, 0.018), chain(move(0, -0.13, 0.222), turn('x', 0.32 - 0.35))), { ...GOLD, r: 0.3 });
  }
  // 🐲 the dragon: its head in gold on red enamel, in a roped rim
  const medal = (id, field, gold, rim = GOLD) => {
    const j = J(id);
    j.add(place(lathe([[0.001, 0.05], [0.2, 0.045], [0.34, 0.02], [0.37, 0.03]].reverse(), 40), turn('x', Math.PI / 2)), { ...field, crease: 80 });
    j.add(place(lathe([[0.36, -0.05], [0.42, -0.06], [0.435, 0], [0.43, 0.05], [0.405, 0.085], [0.375, 0.08], [0.36, 0.04]], 48), turn('x', Math.PI / 2)), { ...rim, crease: 70 });
    for (let i = 0; i < 28; i++) {
      const a = (i / 28) * TAU;
      j.add(place(ball(0.021, 5, 3), move(Math.cos(a) * 0.402, Math.sin(a) * 0.402, 0.088)), rim);
    }
    // (turned to look at you, over its shoulder)
    const f = chain(turn('y', -0.5), size(0.56), move(0.075, -0.055, 0.17));
    for (const [i, h] of headBits.entries()) {
      const s = { P: h.P, I: h.I, N: h.N };
      const g = place(s, chain(i ? chain(move(0.12, 0.09, 0), turn('z', -0.26), move(-0.12, -0.09, 0)) : (p) => p, f));
      const base = j.P.length;
      g.P.forEach((p, k) => {
        j.P.push(p);
        j.N.push(g.N[k]);
        const isGold = h.S[k][0] > 0.5;
        j.C.push(isGold ? gold.c : h.C[k]);
        j.S.push(isGold ? [gold.m ?? 0, gold.r, gold.g ?? 0, gold.e ?? 0] : h.S[k]);
        j.UV.push([0, 0]);
      });
      j.I.push(...g.I.map((v) => v + base));
    }
  };
  medal('dragon', { c: [0.38, 0.004, 0.012], r: 0.08, e: 0.04 }, { ...GOLD, r: 0.18 });
  medal('wild', { c: [0.3, 0.13, 0.02], m: 1, r: 0.4 }, { ...JADE, c: [0.03, 0.46, 0.2], e: 0.16 });
  // 🔥 the flaming pearl
  {
    const j = J('pearl');
    j.add(place(ball(0.25, 32, 20), move(0, -0.09, 0)), { c: [0.6, 0.52, 0.52], r: 0.09, g: 0.35, e: 0.06, crease: 90 });
    for (let i = 0; i < 11; i++) {
      const a = -0.35 + (i / 10) * (Math.PI + 0.7);
      const d = [Math.cos(a), Math.sin(a), 0];
      const len = 0.2 + 0.16 * Math.sin(a) ** 2 + 0.05 * (i % 2);
      const p0 = V.add([0, -0.09, -0.06], V.mul(d, 0.235));
      j.add(flame(p0, V.norm(V.add(d, [d[0] > 0 ? 0.25 : -0.25, 0.75, 0])), len, 0.062, (i % 2 ? 1 : -1) * 0.25), { c: [0.8, 0.2, 0.02], m: 0.5, r: 0.3, tint: (p) => { const t = clamp(V.len(V.sub(p, p0)) / len); return { c: V.mix([0.85, 0.24, 0.02], [0.55, 0.01, 0.004], t), e: 0.5 * (1 - 0.35 * t) }; } });
    }
    j.add(place(lathe([[0.1, -0.02], [0.2, 0.0], [0.23, 0.05], [0.21, 0.06]], 24), move(0, -0.36, 0)), GOLD);
  }

  // ---- ✨ the markers
  // 🧧 a red envelope, a gold seal on it
  {
    const j = J('envelope');
    j.add(box(0.58, 0.8, 0.1, 0.035, 3), { c: [0.5, 0.006, 0.012], r: 0.2 });
    j.add(frame(rounded(0.5, 0.72, 0.03, 3), [[0.0, 0.048], [0.0, 0.056], [-0.014, 0.056], [-0.014, 0.048]]), GOLD);
    j.add(sweep([[-0.25, 0.33, 0.052], [0, 0.03, 0.062], [0.25, 0.33, 0.052]].map((p) => ({ p, up: [0, 0, 1] })), circle(0.014, 6)), GOLD);
    j.add(place(lathe([[0.17, 0.045], [0.17, 0.075], [0.15, 0.085], [0.14, 0.075], [0.001, 0.075]], 32), chain(turn('x', Math.PI / 2), move(0, -0.08, 0))), GOLD);
    j.add(place(cloud(0.1, 1.5, 0.02), move(0, -0.08, 0.07)), { c: [0.5, 0.006, 0.012], r: 0.2 });
  }
  // 🥠 a fortune cookie, the fortune sticking out
  {
    const j = J('cookie');
    // (a round wafer folded in half and bent over the rim of a cup: two horns, a fold along the top, a mouth)
    const f = S.cut(
      0.025,
      S.melt(0.05, ...both((s) => S.rod([s * 0.06, 0.14, 0], [s * 0.3, -0.13, 0.02], 0.2, 0.15)), S.rod([0, 0.2, -0.14], [0, 0.2, 0.14], 0.1)),
      S.melt(0.02, S.rod([0, -0.24, -0.4], [0, -0.24, 0.4], 0.15), S.rod([-0.34, -0.1, 0.25], [-0.05, 0.13, 0.27], 0.05), S.rod([0.34, -0.1, 0.25], [0.05, 0.13, 0.27], 0.05))
    );
    j.add(sculpt(f, [[-0.5, -0.36, -0.3], [0.5, 0.36, 0.3]], 0.02, 1700), { c: [0.5, 0.2, 0.04], r: 0.3, tint: (p) => V.mix([0.56, 0.25, 0.06], [0.24, 0.06, 0.01], step(0.12, 0.3, Math.abs(p[0]) * 0.55 + Math.max(0, -p[1]) * 0.6)) });
    const strip = Array.from({ length: 9 }, (_, i) => ({ p: [0.02 + i * 0.052, -0.16 - 0.03 * Math.sin(i * 0.7) - i * 0.012, 0.13 + 0.05 * Math.sin(i * 0.5)], up: [0, 0.1, 1] }));
    j.add(sweep(strip, [[-0.045, -0.004], [0.045, -0.004], [0.045, 0.004], [-0.045, 0.004]]), { c: [0.55, 0.5, 0.4], r: 0.7 });
    j.add(sweep(strip.slice(2, 8).map((q) => ({ ...q, p: V.add(q.p, [0, 0, 0.005]) })), [[-0.012, -0.002], [0.012, -0.002], [0.012, 0.002], [-0.012, 0.002]]), { c: [0.5, 0.01, 0.02], r: 0.6 });
  }
  // 🔔 a gong in its frame (the gong's its own piece: it swings)
  {
    const j = J('gong');
    for (const s of [-1, 1]) {
      j.add(place(lathe([[0.06, 0], [0.06, 0.04], [0.035, 0.06], [0.032, 0.74], [0.045, 0.78], [0.02, 0.84]], 14), move(s * 0.36, -0.42, -0.04)), { ...OXBLOOD, c: [0.3, 0.006, 0.012] });
      j.add(horn([[s * 0.3, 0.33, -0.04], [s * 0.43, 0.34, -0.04], [s * 0.49, 0.42, -0.04]], 0.04, { n: 3, sides: 6, tip: 0.4 }), GOLD);
    }
    j.add(place(box(0.76, 0.07, 0.07, 0.025, 2), move(0, 0.33, -0.04)), { ...OXBLOOD, c: [0.3, 0.006, 0.012] });
    j.add(place(box(0.8, 0.05, 0.08, 0.02, 2), move(0, -0.4, -0.04)), GOLD);
    const g = extra('gong', 'swing');
    g.add(place(lathe([[0.27, -0.04], [0.285, 0], [0.27, 0.03], [0.24, 0.022], [0.17, 0.025], [0.16, 0.04], [0.12, 0.045], [0.1, 0.075], [0.05, 0.095], [0.001, 0.1]], 40), chain(turn('x', Math.PI / 2), move(0, -0.33, 0))), { ...GOLD, crease: 60 });
    for (const s of [-1, 1]) g.add(sweep([{ p: [s * 0.13, 0.0, 0], up: [0, 0, 1] }, { p: [s * 0.16, -0.12, 0], up: [0, 0, 1] }], circle(0.012, 5)), SILK);
  }
  // 🧨 a firecracker, its fuse lit
  {
    const j = J('firecracker');
    const f = chain(turn('z', -0.42));
    j.add(place(lathe([[0.001, -0.33], [0.15, -0.33], [0.165, -0.31], [0.165, 0.29], [0.15, 0.31], [0.001, 0.31]], 26), f), { c: [0.62, 0.006, 0.012], r: 0.22 });
    for (const y of [-0.27, -0.21, 0.19, 0.25]) j.add(place(lathe([[0.164, -0.02], [0.176, -0.014], [0.176, 0.014], [0.164, 0.02]], 26), chain(move(0, y, 0), f)), GOLD);
    j.add(place(cloud(0.11, 1.6, 0.022), chain(move(0, 0, 0.15), f)), GOLD);
    j.add(place(lathe([[0.1, 0], [0.08, 0.04], [0.03, 0.06], [0.001, 0.06]], 18), chain(move(0, 0.31, 0), f)), GOLD);
    j.add(place(horn([[0, 0.34, 0], [0.02, 0.42, 0.01], [0.07, 0.46, 0.02], [0.13, 0.45, 0.03]], 0.018, { n: 4, sides: 6, tip: 0.8 }), f), { c: [0.4, 0.28, 0.14], r: 0.85 });
    j.add(place(ball(0.03, 8, 6), chain(move(0.135, 0.45, 0.03), f)), { c: [1, 0.55, 0.12], e: 1, r: 0.5 });
  }
  // 🥚 a dragon's egg: red enamel in a net of gold, a stone at every knot; and the same one, coming apart
  for (const cracked of [false, true]) {
    const j = J(cracked ? 'egg1' : 'egg');
    const R = (y) => 0.31 * Math.sqrt(Math.max(0, 1 - (y / 0.41) ** 2)) * (1 - 0.32 * y);
    const at = (a, y, up = 0) => [Math.sin(a) * (R(y) + up), y, Math.cos(a) * (R(y) + up)];
    const zig = (a) => 0.07 + 0.075 * (Math.abs((((a / TAU) * 7) % 1) - 0.5) * 4 - 1);
    const lid = cracked ? chain(move(0, -0.07, 0), turn('z', -0.24), move(0.03, 0.145, 0)) : (p) => p;
    const E = { c: [0.4, 0.005, 0.012], r: 0.07, crease: 80 };
    const n = 42;
    const shell = (from, to, m) => skin(Array.from({ length: m + 1 }, (_, i) => Array.from({ length: n }, (_, k) => {
      const a = (k / n) * TAU;
      const [y0, y1] = [from(a), to(a)];
      // (round over the ends: as many rings there as anywhere)
      const y = y0 + ((y1 - y0) * i) / m;
      return at(a, y);
    })), { caps: false });
    const ends = (y) => () => y;
    if (cracked) {
      j.add(shell(ends(-0.409), zig, 9), E);
      j.add(place(shell(zig, ends(0.409), 9), lid), E);
      // what's in there's hot
      j.add(place(ball(1, 24, 14), chain(size(0.26, 0.34, 0.26))), { c: [1, 0.36, 0.05], e: 1, r: 0.6, crease: 80 });
      const edge = (f) => sweep(Array.from({ length: n }, (_, k) => ({ p: f(at((k / n) * TAU, zig((k / n) * TAU))), up: [Math.sin((k / n) * TAU), 0, Math.cos((k / n) * TAU)] })), circle(0.011, 4), { loop: true });
      for (const f of [(p) => p, lid]) j.add(edge(f), { ...GOLD, crease: 100 });
    } else j.add(shell(ends(-0.409), ends(0.409), 18), E);
    // the net: eight gold wires each way round
    for (const d of [1, -1])
      for (let i = 0; i < 6; i++) {
        const wire = (y0, y1, f) => {
          const pts = [];
          for (let k = 0; k <= 12; k++) {
            const y = y0 + ((y1 - y0) * k) / 12;
            const a = (i / 6) * TAU + d * (y + 0.41) * 2.55;
            if (cracked && (f === lid ? y < zig(((a % TAU) + TAU) % TAU) : y > zig(((a % TAU) + TAU) % TAU))) continue;
            pts.push({ p: f(at(a, y, 0.004)), up: [Math.sin(a), 0, Math.cos(a)] });
          }
          if (pts.length > 1) j.add(sweep(pts, circle(0.012, 4), { caps: false }), { ...GOLD, crease: 100 });
        };
        if (cracked) wire(-0.38, 0.2, (p) => p), wire(-0.05, 0.39, lid);
        else wire(-0.39, 0.395, (p) => p);
      }
    for (let r = 0; r < 4; r++)
      for (let i = 0; i < 6; i++) {
        const y = -0.41 + ((r + 0.5) * TAU) / 12 / 2.55;
        const a = ((i + (r % 2 ? 0 : 0.5)) / 6) * TAU;
        if (Math.abs(y) < 0.36 && !(cracked && Math.abs(y - 0.07) < 0.13)) j.add(place(ball(0.022, 6, 4), chain(move(...at(a, y, 0.006)))), { ...GOLD, r: 0.12 });
      }
    for (let i = 0; i < 7; i++) j.add(flame([Math.cos((i / 7) * TAU) * 0.13, -0.42, Math.sin((i / 7) * TAU) * 0.13], V.norm([Math.cos((i / 7) * TAU), 0.55, Math.sin((i / 7) * TAU)]), 0.24, 0.045, 0.3), GOLD);
    j.add(place(ball(0.035, 10, 7), chain(move(0, 0.425, 0), lid)), GOLD);
  }
  // 🪁 a kite: lacquered silk panes on a gold frame; its tail's a piece of its own
  {
    const j = J('kite');
    const T = [0, 0.42];
    const R = [0.34, 0.1];
    const B = [0, -0.36];
    const L = [-0.34, 0.1];
    const O = [0, 0.1];
    for (const [a, b, c] of [[T, L, [0.6, 0.008, 0.014]], [L, B, [0.02, 0.12, 0.6]], [B, R, [0.85, 0.35, 0.03]], [R, T, [0.02, 0.36, 0.16]]]) {
      const q = (p, z) => [...p, z];
      j.add({ P: [q(O, 0.05), q(a, 0), q(b, 0), q(O, 0.03), q(b, -0.02), q(a, -0.02)], I: [0, 1, 2, 3, 4, 5] }, { c, r: 0.22, e: 0.06, crease: 1 });
    }
    for (const [a, b] of [[T, B], [L, R], [T, R], [R, B], [B, L], [L, T]]) j.add(sweep([{ p: [...a, 0.012], up: [0, 0, 1] }, { p: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, a === T && b === B || a === L ? 0.055 : 0.012], up: [0, 0, 1] }, { p: [...b, 0.012], up: [0, 0, 1] }], circle(0.013, 6)), GOLD);
    const t = extra('kite', 'tail');
    const line = curve([[0, 0, 0], [0.06, -0.1, 0.01], [-0.02, -0.2, 0.0], [0.05, -0.3, 0.02]], 5);
    t.add(sweep(line.map((p) => ({ p, up: [0, 0, 1] })), circle(0.009, 5)), GOLD);
    for (const [i, c] of [[4, [0.85, 0.35, 0.03]], [9, [0.6, 0.008, 0.014]], [14, [0.02, 0.12, 0.6]]]) for (const s of [-1, 1]) t.add(place(ball(0.04, 8, 6), chain(size(1.5, 0.8, 0.5), move(line[i][0] + s * 0.055, line[i][1], line[i][2]))), { c, r: 0.25 });
  }
  // 🐱 the lucky cat, in porcelain (the paw's its own piece: it waves)
  {
    const j = J('cat');
    const f = S.twinX = S.melt(
      0.045,
      S.egg([0, -0.2, 0], [0.25, 0.23, 0.2]),
      S.egg([0, 0.13, 0.02], [0.245, 0.2, 0.19]),
      ...both((s) => S.rod([s * 0.15, 0.25, 0], [s * 0.18, 0.37, 0], 0.075, 0.018)),
      ...both((s) => S.egg([s * 0.12, -0.38, 0.12], [0.085, 0.05, 0.1])),
      S.egg([-0.17, -0.12, 0.13], [0.06, 0.1, 0.07])
    );
    j.add(sculpt(f, [[-0.32, -0.46, -0.26], [0.32, 0.42, 0.28]], 0.021, 1700), { c: [0.58, 0.53, 0.47], r: 0.12, tint: (p) => (p[1] > 0.27 && Math.abs(p[0]) > 0.1 && p[2] > 0.02 ? [0.8, 0.12, 0.12] : null) });
    for (const s of [-1, 1]) {
      j.add(sweep(Array.from({ length: 7 }, (_, i) => ({ p: [s * 0.095 + Math.cos((i / 6) * Math.PI) * 0.042, 0.14 + Math.sin((i / 6) * Math.PI) * 0.032, 0.196 - 0.012 * Math.abs(i - 3) * 0.3], up: [0, 0, 1] })), circle(0.011, 5)), INK);
      for (const y of [0.02, -0.02]) j.add(sweep([{ p: [s * 0.12, 0.07 + y * 0.6, 0.18], up: [0, 0, 1] }, { p: [s * 0.24, 0.07 + y * 1.8, 0.12], up: [0, 0, 1] }], circle(0.006, 4)), INK);
    }
    j.add(place(ball(0.022, 8, 6), chain(size(1.3, 0.9, 0.7), move(0, 0.085, 0.212))), { c: [0.75, 0.05, 0.08], r: 0.2 });
    j.add(place(lathe([[0.205, -0.03], [0.225, 0], [0.205, 0.03]], 30), chain(size(1, 1, 0.88), move(0, -0.03, 0.005))), { c: [0.55, 0.006, 0.014], r: 0.25 });
    j.add(place(ball(0.05, 14, 9), move(0, -0.07, 0.2)), GOLD);
    j.add(place(lathe([[0.001, 0.02], [0.09, 0.02], [0.105, 0.03], [0.11, 0.0], [0.09, -0.01]].reverse(), 24), chain(size(0.85, 1, 1.2), turn('x', Math.PI / 2), move(-0.03, -0.24, 0.2))), GOLD);
    const p = extra('cat', 'paw');
    p.add(sculpt(S.melt(0.04, S.rod([0, 0, 0], [0.015, 0.22, 0.02], 0.06, 0.055), S.egg([0.01, 0.27, 0.03], [0.075, 0.07, 0.07])), [[-0.1, -0.08, -0.08], [0.11, 0.36, 0.12]], 0.022, 320), { c: [0.58, 0.53, 0.47], r: 0.12 });
    p.add(place(lathe([[0.056, -0.018], [0.068, 0], [0.056, 0.018]], 16), move(0.01, 0.15, 0.012)), GOLD);
  }
  // 🌕 the full moon, craters and all, on a wisp of cloud
  {
    const j = J('moon');
    const pits = Array.from({ length: 22 }, () => ({ d: V.norm([rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 1.4 - 0.4]), r: 0.05 + 0.12 * rnd() ** 2 }));
    const f = (p) => {
      const l = V.len(p) || 1e-6;
      let h = 0;
      for (const c of pits) {
        const a = V.len(V.sub(V.mul(p, 1 / l), c.d));
        h += a < c.r ? -0.05 * c.r * 3 * (1 - (a / c.r) ** 2) : 0.03 * c.r * Math.exp(-(((a - c.r) / 0.04) ** 2));
      }
      return l - 0.36 - h;
    };
    j.add(sculpt(f, [[-0.42, -0.42, -0.42], [0.42, 0.42, 0.42]], 0.021, 2600), { c: [0.6, 0.4, 0.16], r: 0.6, tint: (p) => { const k = step(0.335, 0.366, V.len(p)); return { c: V.mix([0.34, 0.15, 0.035], [0.62, 0.42, 0.18], k), e: 0.12 + 0.2 * k }; } });
    for (const [x, y, r, d] of [[-0.2, -0.27, 0.12, 1], [0.02, -0.32, 0.1, -1], [0.24, -0.25, 0.11, -1], [0.36, -0.3, 0.07, 1]]) j.add(place(cloud(r, 1.5, 0.028), chain(size(d, 1, 1), move(x, y, 0.33 - Math.abs(x) * 0.35))), GOLD);
  }
  // 🐼 the panda, fast asleep
  {
    const j = J('panda');
    const f = S.melt(0.03, S.egg([0, -0.02, 0], [0.37, 0.31, 0.28]), ...both((s) => S.egg([s * 0.27, 0.25, -0.03], [0.11, 0.11, 0.07])), S.egg([0, -0.12, 0.2], [0.13, 0.09, 0.11]), ...both((s) => S.egg([s * 0.2, -0.1, 0.12], [0.14, 0.13, 0.13])));
    j.add(sculpt(f, [[-0.44, -0.38, -0.34], [0.44, 0.4, 0.36]], 0.022, 2200), {
      c: [0.56, 0.52, 0.47],
      r: 0.16,
      tint: (p) => {
        const e = Math.min(...[-1, 1].map((s) => Math.hypot((p[0] - s * 0.145 - s * (p[1] - 0.03) * -0.5) / 0.09, (p[1] - 0.025) / 0.082)));
        return p[2] > 0 && e < 1 ? INK.c : (p[1] > 0.19 && Math.abs(p[0]) > 0.17 && Math.hypot(Math.abs(p[0]) - 0.27, p[1] - 0.25) < 0.125 ? INK.c : null);
      },
    });
    for (const s of [-1, 1]) j.add(sweep(Array.from({ length: 6 }, (_, i) => ({ p: [s * 0.14 + (i / 5 - 0.5) * 0.085, 0.022 - Math.sin((i / 5) * Math.PI) * 0.024, 0.262], up: [0, 0, 1] })), circle(0.009, 5)), { c: [0.85, 0.8, 0.72], r: 0.4 });
    j.add(place(ball(0.04, 10, 7), chain(size(1.3, 0.85, 0.8), move(0, -0.075, 0.305))), INK);
    j.add(place(horn([[-0.32, -0.27, 0.2], [0, -0.3, 0.32], [0.34, -0.22, 0.22]], 0.03, { n: 4, sides: 8, tip: 0.8 }), (p) => p), { ...JADE });
    for (const [x, a] of [[0.26, 0.9], [0.32, 0.4], [-0.26, 2.4]]) j.add(flame([x, -0.25, 0.25], V.norm([Math.cos(a), Math.sin(a), 0.2]), 0.16, 0.03, 0.2), JADE);
  }
  // 🧾 the tax inspector: a scroll with a stamp on it, in a bowler
  {
    const j = J('taxman');
    const W = 0.27;
    const pts = [[-0.2, -0.4, 0.03], [-0.26, -0.4, 0.07], [-0.24, -0.34, 0.11], [0.0, -0.3, 0.06]];
    const side = curve([[0, -0.36, 0.1], [0, -0.42, 0.05], [0, -0.38, 0], [0, -0.28, 0.03], [0, 0, 0.06], [0, 0.2, 0.04], [0, 0.27, 0.0], [0, 0.25, -0.05]], 5);
    void pts;
    j.add(sweep(side.map((p) => ({ p, up: [0, p[1] < -0.36 ? -0.3 : 0.05, 1] })), [[-W, -0.006], [W, -0.006], [W, 0.006], [-W, 0.006]]), { c: [0.52, 0.44, 0.31], r: 0.6, crease: 50 });
    for (let i = 0; i < 4; i++) j.add(place(box(0.38 - 0.1 * (i % 2), 0.022, 0.012, 0.004, 1), move(-0.03 * (i % 2), 0.12 - i * 0.075, 0.064)), INK);
    j.add(place(frame(rounded(0.24, 0.11, 0.02, 3), [[0.0, 0], [0.0, 0.014], [-0.02, 0.014], [-0.02, 0]]), chain(turn('z', 0.25), move(0.08, -0.22, 0.052))), { c: [0.55, 0.008, 0.02], r: 0.4 });
    const hat = chain(turn('z', 0.16), move(0, 0.25, 0.02));
    j.add(place(lathe([[0.001, 0.0], [0.27, 0.0], [0.3, 0.02], [0.285, 0.035], [0.2, 0.02], [0.195, 0.09], [0.18, 0.15], [0.12, 0.2], [0.001, 0.215]], 32), hat), { c: [0.012, 0.011, 0.014], r: 0.3, crease: 60 });
    j.add(place(lathe([[0.2, 0.022], [0.206, 0.03], [0.203, 0.062], [0.197, 0.068]], 32), hat), { c: [0.02, 0.2, 0.09], r: 0.3 });
    j.add(place(sweep(Array.from({ length: 17 }, (_, i) => ({ p: [Math.cos((i / 16) * TAU) * 0.055, Math.sin((i / 16) * TAU) * 0.055, 0], up: [0, 0, 1] })), circle(0.009, 5)), move(0.1, 0.13, 0.09)), GOLD);
  }

  // every one of them into the middle of its cell, and just as big in it as the next
  const FIT = 0.84;
  const size_ = { gong: 0.88, pearl: 0.9, lantern: 0.9 };
  const at = {};
  for (const id of Object.keys(out).filter((k) => !k.includes('/'))) {
    const main = out[id];
    const more = Object.keys(out).filter((k) => k.startsWith(id + '/'));
    const hang = { swing: [0, 0.31, 0], tail: [0, -0.36, 0], paw: [0.21, -0.08, 0.08] };
    const all = [...main.P, ...more.flatMap((k) => out[k].P.map((p) => V.add(p, hang[k.split('/')[1]])))];
    const lo = [0, 1, 2].map((a) => Math.min(...all.map((p) => p[a])));
    const hi = [0, 1, 2].map((a) => Math.max(...all.map((p) => p[a])));
    const mid = V.mul(V.add(lo, hi), 0.5);
    const k = (size_[id] ?? FIT) / Math.max(hi[0] - lo[0], hi[1] - lo[1]);
    main.P = main.P.map((p) => V.mul(V.sub(p, mid), k));
    for (const m of more) {
      out[m].P = out[m].P.map((p) => V.mul(p, k));
      at[m] = V.mul(V.sub(hang[m.split('/')[1]], mid), k).map((v) => +v.toFixed(4));
    }
  }
  return [Object.values(out), at];
}

// ---------------------------------------------------------------- carve it, light it, pack it
const t0 = performance.now();
const rays = process.argv.includes('--quick') ? 14 : 72; // (--quick: coarse corners, for trying things out)
const [head, jaw] = dragonHead(HEAD.k);
const body = dragonBody();
const [cab, leds] = cabinet();
const rest = armrest();
const small = [lantern(), pearl(), lever(), link(), coin()];
const [gems, hang] = jewels();
// (the head throws its shadow on the cabinet where it is, and is shaded by what's round it there)
const seat = chain(turn('y', -HEAD.yaw), move(...HEAD.at));
const headThere = [head, jaw].map((h) => {
  const s = place(h, seat);
  return Object.assign(new Piece(h.name), { P: s.P, N: s.N, I: s.I });
});
shade([cab, body, rest, ...headThere], [cab, body, rest, ...headThere], { reach: 0.9, rays, floor: FLOOR_Y });
// (a fin's root is inside the body: no light at all in there, and it'd bleed up the fin as soot)
for (const b of [body, ...headThere]) b.AO = b.AO.map((a) => 0.34 + 0.66 * a);
head.AO = headThere[0].AO;
jaw.AO = headThere[1].AO;
for (const s of small) shade([s], [s], { reach: 0.4, rays });
for (const s of gems) shade([s], [s], { reach: 0.3, rays });
// gold that's been handled: rubbed bright where it sticks out, old and brown down in the folds
for (const s of [cab, body, head, jaw, ...small, ...gems])
  s.C = s.C.map((c, i) => {
    if (s.S[i][0] < 0.5) return c;
    const a = s.AO[i];
    s.S[i][1] = clamp(s.S[i][1] + 0.22 * (1 - step(0.25, 0.8, a)));
    return V.mix(OLD.c.map((v, k) => v * c[k] * 1.1), c, step(0.12, 0.72, a));
  });
const file = pack([cab, body, head, jaw, leds, rest, ...small, ...gems], { hang });
writeFileSync(new URL('../assets/props/dragon-rush.bin', import.meta.url), file);
for (const s of [cab, body, head, jaw, leds, rest, ...small, ...gems]) console.log(s.name.padEnd(18), String(s.P.length).padStart(6), 'points', String(s.I.length / 3).padStart(6), 'triangles');
console.log(`assets/props/dragon-rush.bin: ${(file.length / 1024).toFixed(0)} kB in ${((performance.now() - t0) / 1000).toFixed(1)} s`);
