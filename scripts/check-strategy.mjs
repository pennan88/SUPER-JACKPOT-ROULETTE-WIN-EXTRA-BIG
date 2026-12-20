// Dev only: self-check for the 🔁 Martingale button and the 📚 strategy shelf.
//   node scripts/check-strategy.mjs
// Plays each system through a run of results and checks the bets it lays, plus the stop rules.
import assert from 'node:assert/strict';
import { SYSTEMS, TABLE_MAX, nextStep, stopReason, stepsToBroke, chance, total } from '../js/strategy.js';

const L = -1, W = 1, P = 0; // a spin's net, as far as the systems care
const obj = (bets) => Object.fromEntries(bets);

// the bets a system lays before the first spin, then after each result
function run(id, base, results) {
  let step = 0;
  const out = [obj(SYSTEMS[id].bets(base, step))];
  for (const net of results) {
    step = nextStep(step, net);
    out.push(obj(SYSTEMS[id].bets(base, step)));
  }
  return out;
}

const red10 = new Map([['red', 10]]);

// 🔁 Martingale: double after a loss, back to base after a win, a push changes nothing
assert.deepEqual(run('martingale', red10, [L, L, P, L, W, L]).map((b) => b.red), [10, 20, 40, 40, 80, 10, 20]);
// every bet on the felt doubles, not just one
assert.deepEqual(run('martingale', new Map([['n17', 5], ['odd', 10]]), [L, L])[2], { n17: 20, odd: 40 });

// 🔃 Reverse: double after a win, back to base after a loss
assert.deepEqual(run('reverse', red10, [W, W, W, L, W]).map((b) => b.red), [10, 20, 40, 80, 10, 20]);

// 🍺 Dave: whatever you bet, it's red now, and it doubles when it isn't red
assert.deepEqual(run('davesystem', new Map([['n17', 5], ['odd', 5]]), [L, L, W]), [{ red: 10 }, { red: 20 }, { red: 40 }, { red: 10 }]);

// 🎂 Grandma: the stake split over 6, 19 and 33, doubled after a loss
assert.deepEqual(run('grandma', new Map([['red', 30]]), [L, W]), [
  { n6: 10, n19: 10, n33: 10 },
  { n6: 20, n19: 20, n33: 20 },
  { n6: 10, n19: 10, n33: 10 },
]);
assert.deepEqual(run('grandma', new Map([['red', 1]]), [])[0], { n6: 1, n19: 1, n33: 1 }); // never a $0 chip

// 🐚 Fibonacci: 1, 1, 2, 3, 5, 8 × base after losses, and your uncle resets on a win
assert.deepEqual(run('fibonacci', red10, [L, L, L, L, L, W]).map((b) => b.red), [10, 10, 20, 30, 50, 80, 10]);

// the streak itself
assert.equal(nextStep(3, W), -1); // a win after losses starts a win streak
assert.equal(nextStep(-2, L), 1); // and a loss after wins a losing one
assert.equal(nextStep(-2, P), -2);

// 🛑 stop rules: over the table max, can't cover it, under the high-roller minimum
assert.equal(TABLE_MAX, 50000);
assert.equal(stopReason(51200, 1e9), 'max');
assert.equal(stopReason(50000, 50000), null);
assert.equal(stopReason(640, 600), 'broke');
assert.equal(stopReason(50, 1000, 100), 'min');
assert.equal(stopReason(100, 1000, 100), null);
// a $10 Martingale on red hits the pit boss after 13 losses in a row ($81,920 > $50,000)
const stakes = run('martingale', red10, Array(13).fill(L)).map((b) => b.red);
assert.equal(stakes.findIndex((s) => stopReason(s, 1e9) === 'max'), 13);
assert.equal(total(SYSTEMS.grandma.bets(new Map([['red', 30]]), 2)), 120); // ×4 after two losses

// 🌌 the heat-death meter
// (losses in a row the money survives: $10 + 20 + … + 320 = $630 lost, then $640 won't fit in $370)
assert.equal(stepsToBroke(1000, red10), 6);
assert.equal(stepsToBroke(1000, red10, SYSTEMS.martingale, 3), 3); // $80, 160, 320 fit; $640 doesn't
assert.equal(stepsToBroke(10, red10), 1); // one spin, then it's over
assert.equal(stepsToBroke(5, red10), 0);
// not everything doubles: Fibonacci $10, 10, 20, 30, 50, 80, 130, 210, 340 = $880, then $550 > $120
assert.equal(stepsToBroke(1000, red10, SYSTEMS.fibonacci), 9);
// Reverse drops back to the base after a loss: a hundred $10 losses
assert.equal(stepsToBroke(1000, red10, SYSTEMS.reverse, 0, 1000), 100);
// …but on a hot streak the first loss is the big one ($80, then $10s)
assert.equal(stepsToBroke(1000, red10, SYSTEMS.reverse, -3, 1000), 1 + 92);
assert.equal(stepsToBroke(1e9, red10, SYSTEMS.reverse), 99); // (we stop counting)
// Grandma: $30 split three ways, doubled: 30 + 60 + 120 + 240 + 480 = $930
assert.equal(stepsToBroke(1000, new Map([['red', 30]]), SYSTEMS.grandma), 5);
const covers = (key) => ({ red: [1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36], n1: [1], n6: [6], n19: [19], n33: [33] })[key];
assert.equal(chance(red10, covers), 18 / 37);
assert.equal(chance(new Map([['red', 5], ['n1', 5]]), covers), 18 / 37); // 1 is red: no extra chance
assert.equal(chance(SYSTEMS.grandma.bets(red10, 0), covers), 3 / 37);

console.log('✅ strategy: all systems and stop rules check out (the universe is still doomed)');
