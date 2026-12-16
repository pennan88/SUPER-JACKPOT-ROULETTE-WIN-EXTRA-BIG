// 📉 The maths behind $YOU on the fake stock exchange: % change, when the circuit breaker trips,
// and who makes the Leaderboard of Shame. No DOM, no three, so `node scripts/check-stonks.mjs` can
// check it.

export const MAX_POINTS = 200; // one per spin, then the oldest falls off the chart
export const SHAME_SIZE = 10;
export const CRASH_WINDOW = 10; // spins of memory the market has (more than most gamblers)

/** % change from `from` to `to` (0 if there was nothing to change from). */
export const pctChange = (from, to) => (from > 0 ? ((to - from) / from) * 100 : 0);

/** The chart, one more spin along. */
export const addPoint = (pts, balance, cap = MAX_POINTS) => [...pts, balance].slice(-cap);

/**
 * Did the latest spin just drop you under half the peak of the 10 spins before it?
 * Only the spin that crosses the line trips it, so lying on the floor afterwards doesn't keep crashing.
 * @returns { peak, pct } (pct: how far below the peak, in %), or null
 */
export function crash(pts, window = CRASH_WINDOW) {
  if (pts.length < 2) return null;
  const before = pts.slice(-window - 1, -1);
  const peak = Math.max(...before);
  const prev = before[before.length - 1];
  const now = pts[pts.length - 1];
  if (!(peak > 0 && prev >= peak / 2 && now < peak / 2)) return null;
  return { peak, pct: Math.round((1 - now / peak) * 100) };
}

/**
 * Put a loss on the Leaderboard of Shame (biggest first, 10 places). A tie stays behind the old
 * record: you have to *beat* your worst to be the Biggest Idiot.
 * @returns { list, rank } rank 1..10, or 0 if it wasn't shameful enough
 */
export function rankShame(list, entry, size = SHAME_SIZE) {
  const next = [...list, entry].sort((a, b) => b.loss - a.loss).slice(0, size);
  return { list: next, rank: next.indexOf(entry) + 1 };
}

/**
 * The chart line, as SVG polyline points in a w × h box. `top` stretches the scale up (to the
 * all-time high), so the glory days stay on screen.
 */
export function chartLine(pts, w, h, top = -Infinity) {
  if (!pts.length) return '';
  const p = pts.length > 1 ? pts : [pts[0], pts[0]];
  const lo = Math.min(...p);
  const hi = Math.max(top, ...p, lo + 1);
  const y = (v) => h - ((v - lo) / (hi - lo)) * h;
  return p.map((v, i) => `${((i / (p.length - 1)) * w).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
}
