// Self-check for the 🕹️ arcade's maths: node scripts/check-arcade.mjs
// Spot Me, Bro's payout table (average play loses, a great round wins) and Stack the House's topple maths.
import assert from 'node:assert/strict';
import { BONK, PRIZES, STACK, pace, popKind, prize, stackMult, tilt, toppled, swayStep, dropDelay, slideSpeed } from '../js/arcade-math.js';

// a seeded random, so the check says the same thing every time
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

// ---------- 👊 SPOT ME, BRO ----------
assert.equal(prize(0), 0);
assert.equal(prize(1000), PRIZES[0][1]);
for (let s = 1; s < 40; s++) assert.ok(prize(s) >= prize(s - 1), `more Daves never pays less (${s})`);
assert.ok(pace(BONK.secs).gap < pace(0).gap && pace(BONK.secs).up < pace(0).up, 'it speeds up');
assert.deepEqual(pace(99), pace(BONK.secs), 'and stops speeding up at the bell');

const counts = { dave: 0, gold: 0, grandma: 0, date: 0 };
for (let i = 0; i < 1e5; i++) counts[popKind(rnd(), false)]++;
assert.equal(counts.date, 0, 'no date if you are single');
assert.ok(counts.gold > 0 && counts.gold < counts.grandma && counts.grandma < counts.dave, 'golden Dave is rare');
let davesSingle = 0;
let davesTaken = 0;
for (let i = 0; i < 1e4; i++) {
  const r = i / 1e4;
  davesSingle += popKind(r, false) !== 'grandma';
  davesTaken += !['grandma', 'date'].includes(popKind(r, true));
}
assert.equal(davesSingle, davesTaken, 'being taken costs Grandma turns, not Daves');

// a player who bonks each Dave with probability `skill` (a bit better early, a bit worse once it's fast)
function meanPrize(skill, rounds = 20000) {
  let total = 0;
  for (let i = 0; i < rounds; i++) {
    let t = 0;
    let score = 0;
    for (;;) {
      const p = pace(t);
      t += p.gap;
      if (t >= BONK.secs) break;
      if (popKind(rnd()) !== 'grandma' && rnd() < skill + 0.25 * (p.up - 1)) score++;
    }
    total += prize(score);
  }
  return total / rounds;
}
const avg = meanPrize(0.6);
const great = meanPrize(0.9);
assert.ok(avg < BONK.entry * 0.8, `average play returns less than the entry ($${avg.toFixed(2)} of $${BONK.entry})`);
assert.ok(great > BONK.entry * 2, `a great round feels rewarding ($${great.toFixed(2)})`);

// ---------- 🗼 STACK THE HOUSE ----------
assert.equal(stackMult(0), 1);
assert.equal(stackMult(1), 1.2);
assert.equal(stackMult(5), 2);
assert.equal(stackMult(45), 10);
assert.equal(stackMult(500), 10, 'capped at ×10');

assert.equal(tilt([0]), 0);
assert.equal(tilt([0, 0, 0, 0]), 0, 'a straight tower stands');
assert.ok(!toppled([0, 0.3]), 'a bit off-centre lands');
assert.ok(toppled([0, 0.6]), 'past the edge falls');
const drift = (step, n) => Array.from({ length: n + 1 }, (_, i) => i * step);
assert.ok(!toppled(drift(0.1, 4)), 'a small lean holds for a while');
assert.ok(toppled(drift(0.1, 12)), 'the same lean, kept up, brings it down');
assert.ok(!toppled(Array.from({ length: 30 }, (_, i) => (i % 2 ? 0.15 : -0.15))), 'leaning back and forth holds');
assert.ok(!toppled([0, 0.3], 0) && toppled([0, 0.3], 0.3), 'a big swing tips a leaning tower');

// the spring: a kick swings it, then it settles; taller towers swing slower (so further)
let s = swayStep({ th: 0, om: 0 }, 1 / 60, 5, 1);
let peak = 0;
for (let i = 0; i < 60 * 8; i++) {
  s = swayStep(s, 1 / 60, 5);
  peak = Math.max(peak, Math.abs(s.th));
}
assert.ok(peak > 0.02, 'a kick makes it sway');
assert.ok(Math.abs(s.th) < peak * 0.05, 'and it settles down');
const swing = (n) => {
  let st = swayStep({ th: 0, om: 0 }, 1 / 60, n, 1);
  let m = 0;
  for (let i = 0; i < 120; i++) m = Math.max(m, Math.abs((st = swayStep(st, 1 / 60, n)).th));
  return m;
};
assert.ok(swing(30) > swing(2), 'taller towers swing wider');
assert.ok(dropDelay(0) === 0 && dropDelay(4) > dropDelay(1), 'drinks slow your hand');
// the swing is part of the game, not decoration: a drop that would stand on a still tower comes down
// once its own kick sets it swinging (SPEC bug 11: with reduced motion on, it used to just stand)
{
  const xs = [0, 0.4];
  assert.ok(!toppled(xs, 0), 'it would stand, if nothing moved');
  let st = { th: 0, om: (xs[1] - xs[0]) * STACK.kick };
  let fell = false;
  for (let i = 0; i < 120 && !fell; i++) fell = toppled(xs, (st = swayStep(st, 1 / 60, 1)).th);
  assert.ok(fell, 'but its own kick brings it down');
}
assert.ok(slideSpeed(30) > slideSpeed(0), 'the chip slides faster up high');

console.log(`arcade ok · Spot Me, Bro pays $${avg.toFixed(2)} on average play, $${great.toFixed(2)} on a great round (entry $${BONK.entry})`);
