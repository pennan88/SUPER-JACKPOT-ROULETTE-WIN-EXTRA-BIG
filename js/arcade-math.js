// 🕹️ The arcade's maths, kept pure (no DOM, no three) so scripts/check-arcade.mjs can run it with
// plain node: how fast the Daves pop, who pops, what a round pays, and how a tower of chips topples.

// ---------- 👊 SPOT ME, BRO ----------
export const BONK = { entry: 20, secs: 30, fine: 5, grab: 5 }; // grab: what each Dave you miss "borrows" (on paper)

/** How hard it is t seconds in: a pop every `gap` seconds, each up for `up` seconds before he grabs. */
export function pace(t) {
  const k = Math.min(1, Math.max(0, t / BONK.secs));
  return { gap: 1.05 - 0.5 * k, up: 1.3 - 0.6 * k };
}

/** Who pops out of the slot machine (r: 0..1). Your date takes half of Grandma's turns, never Dave's. */
export function popKind(r, dating = false) {
  if (r < 0.03) return 'gold';
  if (r < 0.13) return dating && r >= 0.08 ? 'date' : 'grandma';
  return 'dave';
}

// Daves bonked → chips back. Average play (bonking about 60%) gets less than the $20 back; a great round doesn't.
export const PRIZES = [
  [33, 100],
  [30, 60],
  [27, 35],
  [24, 22],
  [20, 12],
  [15, 5],
];
export const prize = (score) => PRIZES.find(([s]) => score >= s)?.[1] || 0;

// ---------- 🗼 STACK THE HOUSE ----------
// (range: how far the chip rides either side of the tower, in chip widths)
export const STACK = { step: 0.2, cap: 10, sway: 2, kick: 4, range: 1.5 };

/** The cage pays this × your bet once `n` chips sit on the base chip. */
export const stackMult = (n) => Math.min(STACK.cap, Math.round((1 + STACK.step * n) * 10) / 10);

/** How fast the chip slides (chip widths a second): faster the higher you go. */
export const slideSpeed = (n) => 1.1 + 0.05 * n;

/** Seconds between your tap and the chip letting go, by how drunk you are (0..4). */
export const dropDelay = (level) => 0.08 * level;

/**
 * How close the tower is to falling: 0 is dead straight, 1 is over. `xs` are the chips' centres in chip
 * widths, base chip first. Real block-stacking rules: every chip has to hold up the balance point of
 * everything above it, so a lean that keeps going the same way adds up even if each drop was close.
 */
export function tilt(xs) {
  let worst = 0;
  let sum = 0;
  for (let k = xs.length - 1; k > 0; k--) {
    sum += xs[k];
    worst = Math.max(worst, Math.abs(sum / (xs.length - k) - xs[k - 1]) / 0.5);
  }
  return worst;
}

/** Toppled? The swing of the top (th) counts on top of the lean. */
export const toppled = (xs, th = 0) => tilt(xs) + Math.abs(th) * STACK.sway >= 1;

/**
 * The tower is a spring: th is how far the top has swung (chip widths), om how fast. Taller towers swing
 * slower and wider. `push` is an extra shove to om (a drop's kick, or the drinks).
 */
export function swayStep({ th, om }, dt, n, push = 0) {
  const w = 2 * Math.PI * (1.8 / Math.sqrt(1 + n / 8));
  om += push + (-w * w * th - 2 * 0.12 * w * om) * dt; // damping ratio 0.12: wobbly, but it settles
  return { th: th + om * dt, om };
}
