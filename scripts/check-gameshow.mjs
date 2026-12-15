// Self-check for 🎡 WHEEL OF MISFORTUNE: node scripts/check-gameshow.mjs
// Works out what a show pays back exactly (case-pickers and deal-takers), then plays a million seeded
// shows the way gameshow.js does to make sure the sums and the dice agree. The studio must win, a little.
import assert from 'node:assert/strict';
import { WEDGES, PEGS, MYSTERY, CASES, pickWedge, wedgeAt, openBox, buyIn, prizeValue, offer, shuffleCases, expectedReturn, nextDelay, EVERY } from '../js/gameshow-math.js';

function seeded(a) {
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- 🎡 the wheel ----------
assert.equal(WEDGES[WEDGES.length - 1].end, PEGS, 'the wedges fill the wheel exactly');
for (const w of WEDGES) assert.ok(w.pegs >= 1 && Number.isInteger(w.pegs), `${w.id} is a whole number of pegs`);
for (const w of WEDGES) for (let p = w.start; p < w.end; p += 0.25) assert.equal(wedgeAt(p), w, `peg ${p} is ${w.id}`);
assert.equal(wedgeAt(-0.5), WEDGES[WEDGES.length - 1], 'the wheel wraps round');
for (const id of ['bankrupt', 'goat', 'x2', 'x3', 'x5', 'cookies', 'car', 'again', 'mystery']) assert.ok(WEDGES.some((w) => w.id === id), `there is a ${id} wedge`);

// ---------- 💵 money bits ----------
assert.equal(buyIn(0), 20);
assert.equal(buyIn(2000), 200);
assert.equal(buyIn(1e9), 500);
assert.equal(prizeValue(WEDGES.find((w) => w.id === 'goat'), 500), 1, 'a goat is worth $1, whatever you paid');
assert.ok(offer(100) < (100 * CASES.reduce((s, c) => s + c, 0)) / CASES.length, "Chip's offer is under the briefcases' average");
const rnd = seeded(7);
for (let i = 0; i < 200; i++) assert.deepEqual([...shuffleCases(rnd)].sort((a, b) => a - b), [...CASES].sort((a, b) => a - b));
for (let i = 0; i < 200; i++) {
  const d = nextDelay(rnd);
  assert.ok(d >= EVERY[0] && d <= EVERY[1]);
}

// ---------- 📈 the house edge, exactly ----------
for (const stake of [20, 50, 100, 250, 500]) {
  const pick = expectedReturn(stake, false);
  const deal = expectedReturn(stake, true);
  assert.ok(pick < 0.99 && pick > 0.85, `picking a briefcase returns ${pick.toFixed(4)} at $${stake}`);
  assert.ok(deal < pick && deal > 0.7, `the deal returns ${deal.toFixed(4)} at $${stake}`);
}

// ---------- 🎲 a million shows, the way gameshow.js plays them ----------
function show(stake, deal, rnd) {
  let w;
  do w = pickWedge(rnd);
  while (w.id === 'again');
  if (w.id === 'bankrupt') return 0;
  const prize = w.id === 'mystery' ? openBox(rnd) : w;
  const pot = prizeValue(prize, stake);
  if (prize.cash) return pot;
  return deal ? offer(pot) : pot * shuffleCases(rnd)[Math.floor(rnd() * 3)];
}
const r = seeded(42);
for (const deal of [false, true]) {
  const N = 500000;
  let back = 0;
  for (let i = 0; i < N; i++) back += show(100, deal, r);
  const rtp = back / (N * 100);
  assert.ok(Math.abs(rtp - expectedReturn(100, deal)) < 0.015, `simulated ${rtp.toFixed(4)} vs exact ${expectedReturn(100, deal).toFixed(4)}`);
}
const hits = Object.fromEntries(MYSTERY.map((m) => [m.id, 0]));
for (let i = 0; i < 100000; i++) hits[openBox(r).id]++;
const total = MYSTERY.reduce((s, m) => s + m.weight, 0);
for (const m of MYSTERY) assert.ok(Math.abs(hits[m.id] / 100000 - m.weight / total) < 0.01, `the box gives ${m.id} as often as it says`);

console.log(`🎡 Wheel of Misfortune OK: returns ${(expectedReturn(100) * 100).toFixed(1)}% picking a briefcase, ${(expectedReturn(100, true) * 100).toFixed(1)}% taking the deal ($100 stake).`);
