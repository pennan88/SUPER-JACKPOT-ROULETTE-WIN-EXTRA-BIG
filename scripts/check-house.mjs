// 🏛️ Self-check for BECOME THE HOUSE maths: node scripts/check-house.mjs
import assert from 'node:assert/strict';
import { OWN, DROP_TO, sharePrice, costBetween, dividend, DIVIDEND_CAP, defendCost, cashBribe, boardVote, cleanName } from '../js/house-math.js';

// every share pricier than the last
assert.equal(sharePrice(0), 1000);
for (let k = 1; k < OWN; k++) assert.ok(sharePrice(k) > sharePrice(k - 1), `share ${k} should cost more`);
// the full 51% is a long-term goal: $250k–$1M
const total = costBetween(0);
assert.ok(total >= 250_000 && total <= 1_000_000, `51% costs ${total}`);
assert.equal(costBetween(OWN), 0);
assert.equal(costBetween(0, 2), sharePrice(0) + sharePrice(1));

// the dividend: scales with shares and greed, capped, never beats playing
assert.equal(dividend(0), 0);
assert.equal(dividend(1), 2);
assert.ok(dividend(OWN, 'greedy') > dividend(OWN) && dividend(OWN) > dividend(OWN, 'generous'));
assert.ok(dividend(100, 'greedy') <= DIVIDEND_CAP);
assert.equal(dividend(10, 'nonsense'), dividend(10)); // an unknown edge is just standard
// at the greediest it takes well over a day of minutes to earn the casino back
assert.ok(total / dividend(OWN, 'greedy') > 60 * 24, 'dividends should never pay for the casino quickly');

// the takeover: defending is cheaper than losing and rebuying; two envelopes cost less than defending
assert.ok(defendCost() < costBetween(DROP_TO, OWN));
assert.ok(2 * cashBribe() < defendCost());
assert.ok(defendCost() > 0 && cashBribe() > 0);

// the board vote: 2 of 3
assert.deepEqual(boardVote(['cash', 'cash', 'gift'], [0.9, 0.9, 0.9]), { votes: [true, true, false], won: true, cost: 2 * cashBribe() });
assert.equal(boardVote(['gift', 'gift', 'gift'], [0.1, 0.2, 0.9]).won, true);
assert.equal(boardVote(['gift', 'gift', 'cash'], [0.6, 0.7, 0]).won, false);
assert.equal(boardVote(['gift', 'gift', 'gift'], [0.5, 0.5, 0.5]).cost, 0);

// your name on the sign
assert.equal(cleanName('  Big   Dave  '), 'Big Dave');
assert.equal(cleanName('<script>alert(1)</script>'), 'scriptalert(1)/script');
assert.equal(cleanName('x'.repeat(40)).length, 28);
assert.equal(cleanName(null), '');
assert.equal(cleanName('a\u0000b\nc'), 'abc');

console.log(`🏛️ house: all checks passed (51% costs $${total.toLocaleString('en-US')})`);
