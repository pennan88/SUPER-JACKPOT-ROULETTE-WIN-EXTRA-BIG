// 📉 Self-check for the fake stock exchange maths: node scripts/check-stonks.mjs
import assert from 'node:assert/strict';
import { pctChange, addPoint, crash, rankShame, chartLine, MAX_POINTS, SHAME_SIZE } from '../js/stonks-math.js';

// % change
assert.equal(pctChange(1000, 876), -12.4);
assert.equal(pctChange(100, 150), 50);
assert.equal(pctChange(0, 500), 0); // from nothing: no division by zero

// the chart keeps the last 200 spins
let pts = [];
for (let i = 0; i < MAX_POINTS + 50; i++) pts = addPoint(pts, i);
assert.equal(pts.length, MAX_POINTS);
assert.equal(pts[0], 50);
assert.equal(pts.at(-1), MAX_POINTS + 49);

// the circuit breaker: under half the peak of the 10 spins before
assert.equal(crash([1000]), null);
assert.deepEqual(crash([1000, 400]), { peak: 1000, pct: 60 });
assert.equal(crash([1000, 500]), null); // exactly half is fine
assert.equal(crash([1000, 400, 300]), null); // already down there: no second crash
assert.deepEqual(crash([1000, 400, 900, 300]), { peak: 1000, pct: 70 }); // climbed back, fell through again
// the peak 10 spins back still counts; 11 spins back it's forgotten
assert.deepEqual(crash([5000, 4000, ...Array(8).fill(3000), 2000]), { peak: 5000, pct: 60 });
assert.equal(crash([5000, 4000, ...Array(9).fill(3000), 2000]), null);
assert.deepEqual(crash([1000, ...Array(9).fill(600), 400]), { peak: 1000, pct: 60 });
assert.equal(crash([0, 0]), null); // broke stays broke, quietly

// the Leaderboard of Shame
let board = [];
let r;
for (const loss of [50, 500, 20]) ({ list: board, rank: r } = rankShame(board, { loss }));
assert.deepEqual(board.map((s) => s.loss), [500, 50, 20]);
assert.equal(r, 3);
r = rankShame(board, { loss: 500 }).rank;
assert.equal(r, 2, 'a tie does not take #1');
r = rankShame(board, { loss: 501 }).rank;
assert.equal(r, 1);
for (let i = 0; i < 20; i++) board = rankShame(board, { loss: 100 + i }).list;
assert.equal(board.length, SHAME_SIZE);
assert.equal(rankShame(board, { loss: 1 }).rank, 0, 'too small to be shameful');
assert.equal(board[0].loss, 500);

// the chart line
assert.equal(chartLine([], 300, 140), '');
assert.equal(chartLine([100], 300, 140), '0.0,140.0 300.0,140.0'); // one point: a flat line
assert.equal(chartLine([0, 100], 100, 50), '0.0,50.0 100.0,0.0');
assert.equal(chartLine([0, 100], 100, 50, 200), '0.0,50.0 100.0,25.0'); // the all-time high sets the top

console.log('📉 stonks: all checks passed');
