// Dev only: node scripts/check-rival.mjs, a quick self-check of Preston's bets and feud.
import assert from 'node:assert/strict';
import { HUMBLED, fresh, actFor, stake, duelStake, hisColour, outcome, feud } from '../js/rival-feud.js';

// 💰 stakes scale with your chips, in tens, within limits
assert.equal(stake(2000), 200);
assert.equal(stake(0), 10);
assert.equal(stake(1e9), 5000);
assert.equal(stake(1234) % 10, 0);
assert.equal(duelStake(1000), 400);
assert.equal(duelStake(99), 30);

// 🎨 he takes the other colour; black by default
assert.equal(hisColour(100, 0), 'black');
assert.equal(hisColour(0, 100), 'red');
assert.equal(hisColour(), 'black');
assert.equal(hisColour(50, 50), 'black');

// 🎡 who wins, and 0 is always his
assert.equal(outcome('black', 'black'), 'him');
assert.equal(outcome('black', 'red'), 'you');
assert.equal(outcome('red', 'green'), 'zero');
assert.equal(outcome('black', 'green'), 'zero');

// 🎭 the acts
assert.deepEqual([0, 4, 5, 9, 10, 99].map(actFor), [1, 1, 2, 2, 3, 3]);
let s = fresh();
for (let i = 0; i < 5; i++) s = feud(s, 'offer');
assert.equal(s.act, 2);
for (let i = 0; i < 5; i++) s = feud(s, 'offer');
assert.equal(s.act, 3);
// an offer that runs out (you said nothing, or spun the wheel instead) still moves the feud on
let q = fresh();
for (let i = 0; i < 5; i++) q = feud(q, 'lapse');
assert.equal(q.offers, 5);
assert.equal(q.act, 2);
assert.equal(feud({ ...fresh(), act: HUMBLED, offers: 12 }, 'lapse').act, HUMBLED);

// ⚔️ the duel: lose it and it's still on; win it and he's humbled for good
const before = s;
s = feud(s, { result: 'him', duel: true });
assert.equal(s.act, 3);
assert.deepEqual(s.record, { w: 0, l: 1 });
assert.equal(before.record.l, 0, 'feud() must not mutate the old state');
s = feud(s, { result: 'zero', duel: true });
assert.equal(s.act, 3);
assert.equal(s.record.l, 2);
s = feud(s, { result: 'you', duel: true });
assert.equal(s.act, HUMBLED);
assert.equal(s.ring, true);
assert.deepEqual(s.record, { w: 1, l: 2 });
// more offers never un-humble him
assert.equal(feud(s, 'offer').act, HUMBLED);
// a plain side bet doesn't end the feud
assert.equal(feud({ ...fresh(), act: 3 }, { result: 'you' }).act, 3);

console.log('✅ rival: all checks passed');
