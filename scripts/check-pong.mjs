// Self-check for 🍺 BEER PONG VS DAVE: node scripts/check-pong.mjs
// Throws at every cup, looks for bounce shots and rimmers, makes sure the drunk wobble draws a
// figure-8, and lets Dave throw a few thousand times at each level of his evening. Seeded.
import assert from 'node:assert/strict';
import { rack, launchTo, simulate, aimFromDrag, landing, wobble, tremble, daveAim, daveLevel, nearestCup, DAVE_SIGMA, DMIN, DMAX, CUP, TABLE, launchPoint } from '../js/pong-math.js';

function seeded(a) {
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const throwAt = (who, cups, x, dist) => simulate(launchTo(who, x, dist), cups);

// ---------- the racks ----------
const dave = rack(-1);
const you = rack(1);
assert.equal(dave.length, 6);
assert.equal(rack(-1, 3).length, 3);
assert.ok(dave.every((c) => c.z < 0 && Math.abs(c.z) < TABLE.L / 2) && you.every((c) => c.z > 0), 'each rack on its own end');
for (const r of [dave, rack(-1, 3)])
  for (let i = 0; i < r.length; i++)
    for (let j = i + 1; j < r.length; j++) assert.ok(Math.hypot(r[i].x - r[j].x, r[i].z - r[j].z) >= CUP.GAP - 1e-9, 'cups never overlap');

// ---------- dead centre always drops, from both ends ----------
for (const [who, cups] of [[1, dave], [-1, you]])
  cups.forEach((c, i) => {
    const r = throwAt(who, cups, c.x, Math.abs(launchPoint(who).z - c.z));
    assert.equal(r.sunk, i, `a perfect throw sinks cup ${i}`);
    assert.equal(r.bounces, 0, 'and goes straight in');
  });
assert.equal(throwAt(1, dave, 0.5, 1.3).sunk, -1, 'way wide misses');
assert.equal(throwAt(1, [], 0, 1.3).sunk, -1, 'no cups, no plop');
const air = throwAt(1, dave, 0, DMAX);
assert.equal(air.sunk, -1, 'full power sails over the back row');
assert.ok(air.path.at(-1)[1] < 0.1, 'and lands on the sticky floor');

// ---------- bounce shots and rimmers exist ----------
let bounceSinks = 0;
let rimmers = 0;
let rimIns = 0;
for (let d = DMIN; d < DMAX; d += 0.004)
  for (let x = -0.12; x <= 0.12; x += 0.006) {
    const r = throwAt(1, dave, x, d);
    if (r.sunk >= 0 && r.bounces) bounceSinks++;
    if (r.rims) rimmers++;
    if (r.rims && r.sunk >= 0) rimIns++;
  }
assert.ok(bounceSinks > 0, 'a bounce shot can go in (that is 2 cups, house rules)');
assert.ok(rimmers > 50, 'balls rattle round rims');
assert.ok(rimIns > 0, 'and some rattle in');
// …and the second cup a bounce takes is the nearest one to the cup it went in (as the game does)
{
  const left = rack(-1);
  const [hit] = left.splice(0, 1); // the back-left corner
  const near = left[nearestCup(left, hit)];
  assert.ok(left.every((c) => Math.hypot(c.x - hit.x, c.z - hit.z) >= Math.hypot(near.x - hit.x, near.z - hit.z) - 1e-12), 'the nearest cup goes too');
  assert.ok(Math.hypot(near.x - hit.x, near.z - hit.z) < CUP.GAP + 1e-9, 'a neighbour, not the far corner');
}

// ---------- your aim ----------
assert.deepEqual(aimFromDrag(0, 0), { x: -0, dist: DMIN });
assert.equal(aimFromDrag(1, 1).dist, DMAX);
assert.ok(aimFromDrag(1, 0.5).x < 0, 'slingshot: pull right, it goes left');
const spot = landing(1, 0, 1.3);
assert.ok(Math.abs(spot.z - (launchPoint(1).z - 1.3)) < 1e-9);
assert.ok(!wobble(0, 3.7).x && !wobble(0, 3.7).dist, 'sober hands are steady');
const amp = (lvl) => Math.max(...Array.from({ length: 400 }, (_, i) => Math.abs(wobble(lvl, i / 40).x)));
for (let l = 1; l <= 4; l++) assert.ok(amp(l) > amp(l - 1), 'drunker wobbles wider');
// a figure-8: half a sweep across later, x has flipped and the down-and-back has come round again
const w = 1.1 + 3 * 0.35;
const a0 = wobble(3, 0.4);
const a1 = wobble(3, 0.4 + Math.PI / w);
assert.ok(Math.abs(a0.x + a1.x) < 1e-9 && Math.abs(a0.dist - a1.dist) < 1e-9, 'figure-8');
const rng0 = seeded(7);
const spread = (lvl) => Math.sqrt(Array.from({ length: 4000 }, () => tremble(lvl, rng0).x ** 2).reduce((x, y) => x + y) / 4000);
assert.ok(spread(0) > 0.02, 'even sober, nobody is that good');
assert.ok(spread(4) > spread(0) * 1.4, 'the shakes get worse');

// ---------- Dave: better tipsy, best in the zone, then terrible ----------
assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 20].map((n) => daveLevel(n)), [0, 0, 1, 1, 2, 2, 3, 4]);
assert.equal(daveLevel(6, 2), 4);
const rng = seeded(42);
const rate = DAVE_SIGMA.map((_, lvl) => {
  let hit = 0;
  const N = 3000;
  for (let i = 0; i < N; i++) {
    const a = daveAim(you, lvl, rng);
    if (throwAt(-1, you, a.x, a.dist).sunk >= 0) hit++;
  }
  return hit / N;
});
console.log('Dave hit rate by level:', rate.map((r) => (r * 100).toFixed(0) + '%').join(' · '));
assert.ok(rate[1] > rate[0] && rate[2] > rate[1], 'a few beers help');
assert.ok(rate[3] < rate[2] && rate[4] < rate[3], 'a few more do not');
assert.ok(rate[2] > 0.3 && rate[2] < 0.8, 'in the zone: dangerous, not perfect');
assert.ok(rate[4] < 0.2, 'wasted Dave is mostly hitting the wall');

// ---------- whole games: a bot that parks the reticle on a cup but can't time the wobble ----------
// You drink a pong beer per cup lost (Tipsy-meter levels at 1/3/5/7 drinks), Dave per cup sunk.
const tipsy = (bac) => [1, 3, 5, 7].filter((t) => bac >= t).length;
function game(rng) {
  const c = { you: rack(1), dave: rack(-1) };
  let bac = 0;
  let dd = 0;
  const ds = (rng() * 3) | 0;
  let turn = 1;
  for (let n = 0; n < 400; n++) {
    const target = turn === 1 ? c.dave : c.you;
    let r;
    if (turn === 1) {
      const cup = target[(rng() * target.length) | 0];
      const w = wobble(tipsy(bac), rng() * 100);
      const t = tremble(tipsy(bac), rng);
      r = throwAt(1, target, cup.x + w.x + t.x, launchPoint(1).z - cup.z + w.dist + t.dist);
    } else {
      const a = daveAim(target, daveLevel(dd, ds), rng);
      r = throwAt(-1, target, a.x, a.dist);
    }
    if (r.sunk >= 0) {
      const k = r.bounces && target.length > 1 ? 2 : 1;
      const [hit] = target.splice(r.sunk, 1);
      if (k === 2) target.splice(nearestCup(target, hit), 1); // (the nearest one, like the game)
      turn === 1 ? (dd += k) : (bac += k);
      if (!target.length) return turn === 1;
    }
    turn = -turn;
  }
  return false;
}
let wins = 0;
const GAMES = 1500;
for (let i = 0; i < GAMES; i++) wins += game(rng);
console.log(`a steady-aiming bot beats Dave ${((wins / GAMES) * 100).toFixed(0)}% of the time (2× pays, so 50% is even)`);
assert.ok(wins / GAMES > 0.3 && wins / GAMES < 0.55, 'a fair fight: Dave is beatable, not an ATM');

console.log('🍺 beer pong: all checks passed');
