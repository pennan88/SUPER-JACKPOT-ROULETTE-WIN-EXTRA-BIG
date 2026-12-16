// 🎡 WHEEL OF MISFORTUNE, the maths: the wheel, the mystery box, the briefcases and Chip's offer.
// No 'three' in here, so scripts/check-gameshow.mjs can prove the studio keeps a little for itself.
//
// The wheel has 48 pegs, and every wedge is a whole number of pegs wide: a wedge's width IS its odds
// (no secretly-small wedges). Cash wedges (×2, ×3, ×5) pay straight away. Joke prizes (a goat,
// cookies, Dave's car, a smaller box) go to round 2, DEAL OR DAVE, where three Daves hold briefcases:
// ×10, ×1 and an IOU, of the joke prize's value. Chip offers a deal instead: the briefcases' average,
// minus the house's cut. (Cash pots never go in a briefcase: ×10 on a ×5 is how studios go bankrupt.)

export const PEGS = 48;
export const CASES = [10, 1, 0]; // ×10, ×1, an IOU from Dave
export const CUT = 0.2; // the house's cut of Chip's offer
export const EVERY = [720, 1080]; // seconds at a quiet roulette table between shows (12–18 minutes)
export const MIN_BALANCE = 200; // the producers only pick people with chips

// ---------- 🎡 the wheel, clockwise from the top ----------
// pot: the prize in stakes. flat: the prize in dollars (the goat is worth $1, whatever you paid).
// cash: paid on the spot. Everything else is a joke prize, and goes to DEAL OR DAVE.
const W = {
  bankrupt: { label: 'BANKRUPT', emoji: '💀', color: '#111', ink: '#fff' },
  goat: { label: 'A GOAT', emoji: '🐐', color: '#7bc96f', ink: '#123', flat: 1 },
  x2: { label: '×2', emoji: '💵', color: '#ffd23f', ink: '#3a1004', pot: 2, cash: true },
  x3: { label: '×3', emoji: '💰', color: '#ff9a3d', ink: '#3a1004', pot: 3, cash: true },
  x5: { label: '×5', emoji: '🤑', color: '#ff2d9a', ink: '#fff', pot: 5, cash: true },
  cookies: { label: "GRANDMA'S COOKIES", long: "A YEAR OF GRANDMA'S COOKIES", emoji: '🍪', color: '#c98a4b', ink: '#fff', pot: 0.6 },
  car: { label: "DAVE'S CAR", emoji: '🛒', color: '#4aa3ff', ink: '#fff', pot: 0.5 },
  again: { label: 'SPIN AGAIN', emoji: '🔁', color: '#fff4d6', ink: '#3a1004' },
  mystery: { label: 'MYSTERY BOX', emoji: '❓', color: '#8a4bff', ink: '#fff' },
};
export const WEDGES = [
  ['bankrupt', 5], ['goat', 4], ['x2', 2], ['cookies', 4], ['bankrupt', 5], ['again', 2], ['car', 4], ['x3', 1],
  ['mystery', 4], ['goat', 3], ['bankrupt', 5], ['x5', 1], ['cookies', 3], ['x2', 1], ['goat', 4],
].reduce((list, [id, pegs]) => {
  const start = list.length ? list[list.length - 1].end : 0;
  return [...list, { id, ...W[id], pegs, start, end: start + pegs }];
}, []);

// ---------- ❓ the mystery box ----------
export const MYSTERY = [
  { id: 'goat', label: 'ANOTHER GOAT', emoji: '🐐', weight: 4, flat: 1 },
  { id: 'box', label: 'A SLIGHTLY SMALLER BOX', emoji: '📦', weight: 3, pot: 0.5 },
  { id: 'x2', label: '×2 IN CASH', emoji: '💵', weight: 2, pot: 2, cash: true },
  { id: 'x4', label: '×4 IN CASH', emoji: '💰', weight: 1, pot: 4, cash: true },
];

const pickBy = (list, weight, rnd) => {
  let r = rnd() * list.reduce((s, x) => s + weight(x), 0);
  return list.find((x) => (r -= weight(x)) < 0) ?? list[list.length - 1];
};

/** Where the wheel stops: a wedge, by width. */
export const pickWedge = (rnd = Math.random) => pickBy(WEDGES, (w) => w.pegs, rnd);
/** Which wedge sits under the flapper at `pos` pegs (clockwise from the top of the wheel). */
export const wedgeAt = (pos) => {
  const p = ((pos % PEGS) + PEGS) % PEGS;
  return WEDGES.find((w) => p >= w.start && p < w.end);
};
export const openBox = (rnd = Math.random) => pickBy(MYSTERY, (m) => m.weight, rnd);

/** The buy-in: 10% of your chips, in fives, $20–$500. */
export const buyIn = (balance) => Math.max(20, Math.min(500, Math.round((balance * 0.1) / 5) * 5));
/** A prize's value in dollars (never under $1: even a goat is worth something). */
export const prizeValue = (prize, stake) => Math.max(1, prize.flat ?? Math.floor(stake * prize.pot));
/** Chip's offer for a joke prize: what the briefcases are worth on average, minus the house's cut. */
export const offer = (pot) => Math.max(1, Math.floor((pot * CASES.reduce((s, c) => s + c, 0)) / CASES.length * (1 - CUT)));
/** Shuffle the briefcases between the three Daves. */
export function shuffleCases(rnd = Math.random) {
  const c = [...CASES];
  for (let i = c.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [c[i], c[j]] = [c[j], c[i]];
  }
  return c;
}
/** Seconds at the table until the next show. */
export const nextDelay = (rnd = Math.random) => EVERY[0] + Math.floor(rnd() * (EVERY[1] - EVERY[0] + 1));

/**
 * What a whole show pays back per dollar staked, worked out exactly (no dice).
 * @param deal  take Chip's deal (true) or pick a briefcase (false) in round 2
 */
export function expectedReturn(stake, deal = false) {
  const r2 = (pot) => (deal ? offer(pot) : (pot * CASES.reduce((s, c) => s + c, 0)) / CASES.length);
  const pay = (prize) => (prize.cash ? prizeValue(prize, stake) : r2(prizeValue(prize, stake)));
  const boxTotal = MYSTERY.reduce((s, m) => s + m.weight, 0);
  const boxEv = MYSTERY.reduce((s, m) => s + (m.weight / boxTotal) * pay(m), 0);
  // SPIN AGAIN just spins again, so it drops out of the average
  const real = WEDGES.filter((w) => w.id !== 'again');
  const pegs = real.reduce((s, w) => s + w.pegs, 0);
  const ev = real.reduce((s, w) => s + (w.pegs / pegs) * (w.id === 'bankrupt' ? 0 : w.id === 'mystery' ? boxEv : pay(w)), 0);
  return ev / stake;
}
