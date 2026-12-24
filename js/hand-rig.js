// 🖐️ What's inside your own two hands (the ones up in front of your eyes): where the knuckles are, and
// how each of them turns when a finger closes. The hand itself is sculpted round these numbers ahead of
// time (scripts/make-hands.mjs), and body3d.js moves it with them, so there's one set of them, here.
//
// A right hand, palm down, in millimetres from the middle of the wrist: x to the fingertips, y to the
// thumb's side, z out of the back of it. The left one's its mirror.

const rad = Math.PI / 180;
/** The fingers, as they're sculpted: spread a bit. at: the big knuckle, way: spread, long: each bone, r: how thick at each joint. */
export const FINGERS = [
  { at: [99, 23.5, 1], way: 9 * rad, long: [43, 26, 24], r: [10.6, 9.5, 8.4, 7.3] },
  { at: [103, 1, 3.5], way: 0.5 * rad, long: [47, 30, 25], r: [10.8, 9.7, 8.6, 7.5] },
  { at: [98, -20.5, 1], way: -8.5 * rad, long: [44, 28, 25], r: [10.2, 9.1, 8.1, 7.1] },
  { at: [89, -39, -4], way: -18 * rad, long: [35, 21, 22], r: [9.2, 8.1, 7.2, 6.3] },
];
/** …and the thumb: root, knuckle, joint, tip; and which way its nail faces. */
export const THUMB = { at: [[27, 20, -9], [62, 45, -17], [93, 61, -20], [121, 73, -22]], r: [15, 11.6, 10.4, 8.6], nail: [-0.42, 0.66, 0.62] };
/** Every joint: [finger][knuckle] → [x, y, z], and the tip after them. */
export const JOINTS = [
  ...FINGERS.map(({ at, way, long }) => {
    const c = Math.cos(way), s = Math.sin(way);
    let l = 0;
    return [0, ...long].map((d) => ((l += d), [at[0] + c * l, at[1] + s * l, at[2]]));
  }),
  THUMB.at,
];
export const ELBOW = -243; // (how far back the elbow is)
export const FIST_AT = [84, -2, -27]; // the middle of whatever you've got hold of

// the bones the sculpture's sewn to. Each joint of it has one that goes only half as far round as the
// finger does, or a bent knuckle would be squashed flat like a hose
//   0 upper arm · 1 elbow, half bent · 2 3 4 the forearm: not turned, half, all the way · 5 wrist, half bent
//   6 the hand · then for every finger's every knuckle: half, whole
export const BONES = 7 + 30;
export const half = (f, k) => 7 + f * 6 + k * 2;
export const whole = (f, k) => 8 + f * 6 + k * 2;

const qmul = (o, i, a, j, b, k) => {
  const ax = a[j], ay = a[j + 1], az = a[j + 2], aw = a[j + 3], bx = b[k], by = b[k + 1], bz = b[k + 2], bw = b[k + 3];
  o[i] = aw * bx + ax * bw + ay * bz - az * by;
  o[i + 1] = aw * by - ax * bz + ay * bw + az * bx;
  o[i + 2] = aw * bz + ax * by - ay * bx + az * bw;
  o[i + 3] = aw * bw - ax * bx - ay * by - az * bz;
};
const about = (o, i, x, y, z, a) => {
  const s = Math.sin(a / 2);
  o[i] = x * s; o[i + 1] = y * s; o[i + 2] = z * s; o[i + 3] = Math.cos(a / 2);
};
const A = new Float32Array(4), B = new Float32Array(4);
// the thumb's own three directions: along it, out of its nail, and what it bends about
const unit = (v) => { const l = Math.hypot(...v); return v.map((x) => x / l); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const along = unit([0, 1, 2].map((k) => THUMB.at[3][k] - THUMB.at[1][k]));
const dot = along.reduce((s, v, k) => s + v * THUMB.nail[k], 0);
export const NAIL = unit(THUMB.nail.map((v, k) => v - along[k] * dot));
export const HINGE = cross(NAIL, along);
export const ALONG = along;
// how the root of it swings (a turn: axis × angle), and how far the next two bend: lying alongside,
// round something, and shut over the fingers of a fist
const THUMBS = [
  { c: 0, root: [-0.05, 0, -0.14], bend: [0.05, 0.02] },
  { c: 0.5, root: [-0.48, 0.16, 0.03], bend: [0.27, 0.7] },
  { c: 1.05, root: [-0.27, 0.24, 0.09], bend: [0.86, 1.17] },
];

// a fist, shut tight: how far each finger's three knuckles go then (degrees). The tips lie along the
// palm, pressed into it, not dug in under the knuckles like a claw
const FISTS = [[83, 110, 76], [91, 107, 60], [88, 92, 52], [85, 91, 48]];

/**
 * How every knuckle turns, for a hand this far shut: how: [index, middle, ring, little, thumb], 0 flat …
 * 1.5 a fist. Into Q: a quaternion for each finger's three (index first, the thumb last), each one's turn
 * on top of the one before it.
 */
export function knuckles(how, Q) {
  for (let f = 0; f < 4; f++) {
    const F = FINGERS[f], c = how[f], shut = Math.max(0, Math.min(1, c / 1.4)), k = Math.max(0, Math.min(1, (c - 1.2) / 0.22)), tight = k * k * (3 - 2 * k);
    const [a, b, d] = [0.98, 1.14 + 0.16 * shut, 0.66 + 0.2 * shut].map((v, i) => c * v * (1 - tight) + FISTS[f][i] * rad * tight);
    // (flat they're a bit apart; shut they lie against each other, their tips drawn in to the middle of the palm)
    const way = [3.2, 0.3, -2.8, -7.5][f] * rad * (1 - shut) + [1.5, -0.5, -3, -7][f] * rad * shut;
    about(A, 0, 0, 0, 1, way - F.way);
    about(B, 0, -Math.sin(way), Math.cos(way), 0, a);
    qmul(Q, f * 12, B, 0, A, 0);
    const x = -Math.sin(F.way), y = Math.cos(F.way);
    about(Q, f * 12 + 4, x, y, 0, b);
    about(Q, f * 12 + 8, x, y, 0, d);
  }
  const c = Math.max(0, Math.min(1.05, how[4])), i = c < THUMBS[1].c ? 0 : 1, a = THUMBS[i], b = THUMBS[i + 1], t = (c - a.c) / (b.c - a.c);
  const r = [0, 1, 2].map((k) => a.root[k] + (b.root[k] - a.root[k]) * t), l = Math.hypot(...r) || 1;
  about(Q, 48, r[0] / l, r[1] / l, r[2] / l, l);
  for (const k of [0, 1]) about(Q, 52 + k * 4, ...HINGE, a.bend[k] + (b.bend[k] - a.bend[k]) * t);
  return Q;
}
/**
 * Where that leaves every bone of a hand that isn't going anywhere (its wrist at the origin): out[bone] =
 * [x, y, z, w, at…] for half() and whole(). (The sculptor's, and the check's: body3d.js does its own.)
 */
export function laid(how) {
  const Q = knuckles(how, new Float32Array(60)), out = [];
  for (let f = 0; f < 5; f++) {
    let q = new Float32Array([0, 0, 0, 1]), at = JOINTS[f][0];
    for (let k = 0; k < 3; k++) {
      const n = new Float32Array(4), h = new Float32Array(4);
      qmul(n, 0, q, 0, Q, f * 12 + k * 4);
      const s = q.reduce((d, v, i) => d + v * n[i], 0) < 0 ? -1 : 1;
      let l = 0;
      for (let i = 0; i < 4; i++) (h[i] = q[i] + n[i] * s), (l += h[i] * h[i]);
      for (let i = 0; i < 4; i++) h[i] /= Math.sqrt(l);
      out[half(f, k)] = { q: h, at, from: JOINTS[f][k] };
      out[whole(f, k)] = { q: n, at, from: JOINTS[f][k] };
      const d = turn(n, JOINTS[f][k + 1].map((v, i) => v - JOINTS[f][k][i]));
      at = at.map((v, i) => v + d[i]);
      q = n;
    }
    (out.tips ??= [])[f] = at;
  }
  return out;
}
/** v, turned by q. */
export function turn([x, y, z, w], [a, b, c]) {
  const tx = 2 * (y * c - z * b), ty = 2 * (z * a - x * c), tz = 2 * (x * b - y * a);
  return [a + w * tx + y * tz - z * ty, b + w * ty + z * tx - x * tz, c + w * tz + x * ty - y * tx];
}
