// Dev only: sanity-check the happenings maths.   node scripts/check-happenings.mjs
// Weighted picks never repeat, the clock stays at 4–8 minutes, free money stays under the cap,
// and security only shows up when you get greedy.
import assert from 'node:assert/strict';
import { HAPPENINGS, EVERY, CAP, FEE, GREEDY, pickHappening, nextDelay, dropValue, securityBill } from '../js/happenings.js';

// 🎲 never the same twice in a row, and everything turns up roughly as often as its weight says
const seen = {};
let prev = null;
for (let i = 0; i < 60000; i++) {
  const h = pickHappening(prev);
  assert.notEqual(h.id, prev, 'same happening twice in a row');
  seen[h.id] = (seen[h.id] || 0) + 1;
  prev = h.id;
}
for (const h of HAPPENINGS) assert.ok(seen[h.id] > 4000, `${h.id} hardly ever happens (${seen[h.id]})`);
assert.ok(seen.fire > seen.pigeon, 'weights are ignored');
// edges of the random number: still a real, different happening
assert.equal(pickHappening('fire', () => 0).id, HAPPENINGS.find((h) => h.id !== 'fire').id);
assert.ok(pickHappening('pigeon', () => 0.999999).id !== 'pigeon');

// ⏱️ 4–8 minutes
assert.equal(nextDelay(() => 0), EVERY[0]);
assert.equal(nextDelay(() => 0.999999), EVERY[1]);
for (let i = 0; i < 1000; i++) {
  const d = nextDelay();
  assert.ok(d >= 240 && d <= 480 && Number.isInteger(d));
}

// 💰 chips off the floor never take a happening past its cap
let total = 0;
for (let i = 0; i < 100; i++) {
  const v = dropValue(total, 5, 25, 150);
  assert.ok(v >= 0 && v <= 25);
  total += v;
}
assert.equal(total, 150, 'blackout should stop paying at exactly its cap');
assert.equal(dropValue(0, 5, 20, CAP, () => 0), 5);
assert.equal(dropValue(0, 5, 20, CAP, () => 0.999999), 20);
assert.equal(dropValue(195, 5, 20), CAP - 195);
assert.equal(dropValue(CAP, 5, 20), 0);

// 🕴️ grab more than five and security takes it all back, plus the fee
assert.equal(securityBill(GREEDY, 80), 0);
assert.equal(securityBill(GREEDY + 1, 90), 90 + FEE);
assert.equal(securityBill(0, 0), 0);

console.log('✅ happenings: picks, clock, caps and security all check out', seen);
