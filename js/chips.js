// 🪙 How an amount of money looks as chips: which ones, and in how many low piles side by side. One set
// of rules for every table (blackjack3d.js, table3d.js, main.js), so $13,525 is the same handful
// everywhere, and never a tower with your cards behind it. Only sums (scripts/check-chips.mjs does them all again).
//
// - Few chips, high ones: the casino has them up to $500 trillion. (Nobody's that rich. Somebody will be.)
// - What's on the felt is what you bet, to the dollar, as long as that fits. If it doesn't, the small
//   change goes: the nearest amount that does, never far enough off to see.
// - A lot of money has to look it: five million's not one lonely chip, it's changed down into a proper heap.

// [what it's worth, its colour, the ink on it, and what's stamped into the gold one (👑)]
const K = 1e3, M = 1e6, B = 1e9, T = 1e12;
export const KINDS = [
  [1, '#f2f2f2', '#222', '#6b4a08'],
  [5, '#d62b2b', '#fff', '#b81a1a'],
  [25, '#1f9d4c', '#fff', '#0f6b30'],
  [100, '#161616', '#fff', '#161616'],
  [500, '#7b3fbf', '#fff', '#5f2a9c'],
  [K, '#e8a321', '#fff', '#3a2600'],
  [5 * K, '#1d78e0', '#fff', '#0d4a9a'], // blue
  [25 * K, '#f0559c', '#fff', '#a81560'], // pink
  [100 * K, '#19c3c0', '#06302f', '#04615f'], // turquoise
  [500 * K, '#7a4524', '#ffe7b0', '#5a2c10'], // brown
  [M, '#f4e9c8', '#8a1024', '#8a1024'], // ivory, red ink
  [5 * M, '#18285e', '#ffd86a', '#18285e'], // midnight blue, gold ink
  [25 * M, '#b6e03a', '#22300a', '#48600a'], // lime
  [100 * M, '#6b0f2b', '#ffd86a', '#6b0f2b'], // burgundy
  [500 * M, '#a9b4c4', '#1b2230', '#3b4658'], // silver
  [B, '#ff6a1f', '#fff', '#a83a04'], // orange
  [5 * B, '#0f5c4c', '#ffd86a', '#0f5c4c'],
  [25 * B, '#d9b8ff', '#3a1466', '#5f2a9c'],
  [100 * B, '#3a3f4a', '#7dffb0', '#2a2e36'],
  [500 * B, '#ffd23f', '#7a0f1f', '#7a0f1f'],
  [T, '#ffffff', '#c0182a', '#c0182a'],
  [5 * T, '#0a0a0a', '#ffd23f', '#0a0a0a'],
  [25 * T, '#ff2d9a', '#fff6a0', '#a8005c'],
  [100 * T, '#2de0ff', '#0a2a5e', '#0a4a7e'],
  [500 * T, '#e8c35a', '#5a0f1f', '#5a0f1f'],
].map(([v, color, ink, stamp]) => ({ v, color, ink, stamp }));
export const VALUES = KINDS.map((k) => k.v);
/** Which kind a chip is (its place on the sheets). */
export const kindOf = (v) => Math.max(0, VALUES.indexOf(v));

/** $13,525 → '13.5k', $5,000,000 → '5M': on a chip, or on the sign over a pile of them. */
export function short(n) {
  for (const [size, unit] of [[T, 'T'], [B, 'B'], [M, 'M'], [K, 'k']]) if (n >= size) return (n / size).toFixed(n % size ? 1 : 0).replace('.0', '') + unit;
  return String(n);
}

/** The fewest chips that make an amount, biggest first, `most` of them at the very most (the rest's left off). */
export function change(amount, most = 40) {
  const out = [];
  let a = Math.floor(amount) || 0;
  for (let i = VALUES.length - 1; i >= 0; i--) while (a >= VALUES[i] && out.length < most) out.push(VALUES[i]), (a -= VALUES[i]);
  return out;
}
export const worth = (chips) => chips.reduce((a, v) => a + v, 0);

// how many chips it takes, at the least, for that much money to look like it
const heavy = (a) => (a >= M ? 12 : a >= 100 * K ? 7 : a >= 25 * K ? 6 : a >= 5 * K ? 5 : 0);

/** An amount as chips on the felt, biggest first, no more than `most` of them. */
export function chipsFor(amount, most = 12) {
  const a = Math.floor(amount) || 0;
  if (a < 1 || most < 1) return [];
  let out = change(a, most + 1);
  if (out.length > most) {
    // too many: without the small change (to the nearest $5, $25, $100… whatever fits first)
    out = change(a, most);
    for (const v of VALUES) {
      const near = change(Math.round(a / v) * v, most + 1);
      if (near.length > most) continue;
      if (Math.abs(worth(near) - a) <= a - worth(out)) out = near;
      break;
    }
  }
  // …and too few for that much: the biggest one that'll still fit is changed down, again and again
  while (out.length < Math.min(most, heavy(a))) {
    const i = out.findIndex((v, k) => v !== out[k + 1] && v >= a / 100 && out.length - 1 + v / VALUES[kindOf(v) - 1] <= most);
    if (i < 0) break;
    const less = VALUES[kindOf(out[i]) - 1];
    out.splice(i, 1, ...Array(out[i] / less).fill(less));
    out.sort((p, q) => q - p);
  }
  return out;
}

const LOW = 3; // chips in a pile, before another's started next to it
/**
 * An amount in piles. `ways`: where they may stand, for one pile, for two, for three…: [[{ x, z, most }], …]
 * (most: how many chips high that one may be). → [{ x, z, chips }], every pile's chips bottom first.
 */
export function heap(amount, ways) {
  const room = (w) => w.reduce((n, p) => n + p.most, 0);
  if (!ways.some(room)) ways = [[{ ...ways[0][0], most: 1 }]]; // (no room at all: one, flat on the felt)
  const chips = chipsFor(amount, Math.max(...ways.map(room)));
  if (!chips.length) return [];
  const fits = ways.filter((w) => room(w) >= chips.length);
  const way = fits.find((w) => chips.length <= LOW * w.length) ?? fits[fits.length - 1];
  // as level as they'll go…
  const high = way.map(() => 0);
  for (let n = chips.length; n > 0; n--) {
    let at = -1;
    way.forEach((p, i) => high[i] < p.most && (at < 0 || high[i] < high[at]) && (at = i));
    high[at]++;
  }
  // …the big money in the first of them
  let from = 0;
  return way.map((p, i) => ({ x: p.x, z: p.z, chips: chips.slice(from, (from += high[i])) })).filter((p) => p.chips.length);
}
