// Self-check for 🦹 DAVE'S BIG SCORE: node scripts/check-heist.mjs
// Walks the group chat through every answer, runs the laser corridor with a perfect bot (never hit)
// and a statue (hit plenty), cracks the vault sober and Wasted, drives the getaway, and checks the
// take never beats the cap. Seeded: the same every run.
import assert from 'node:assert/strict';
import * as H from '../js/heist-math.js';

function seeded(a) {
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const DT = 1 / 60;

// ---------- 💬 the plan ----------
const s = H.newPlan();
assert.equal(H.canPitch(s, true, 0), false, 'not before you have played a while');
s.spins = H.SPINS_NEEDED;
assert.equal(H.canPitch(s, false, 0), false, 'not before you have met Dave');
assert.equal(H.canPitch(s, true, 0), true);
assert.equal(H.nextStep('pitch', false), 'grandma');
assert.equal(H.nextStep('marco', false), 'ready', 'no date, no lookout');
assert.equal(H.nextStep('marco', true), 'date');
assert.equal(H.nextStep('date', true), 'ready');
assert.equal(H.nextStep('ready', true), 'ready');
s.step = 'grandma';
s.t = 1000;
assert.equal(H.ignored(s, 1000 + H.IGNORE_MS - 1), false);
assert.equal(H.ignored(s, 1000 + H.IGNORE_MS + 1), true, 'fine i asked Rob');
s.next = 5000;
s.step = 'idle';
assert.equal(H.canPitch(s, true, 4999), false, 'cooldown');
assert.equal(H.ignored(s, 1e12), false, 'nobody ignores an idle Dave');
assert.equal(H.perks({}).lives, 2);
assert.equal(H.perks({ grandma: true }).lives, 3, "Grandma's extra life");
assert.ok(H.perks({ marco: true }).laserSpeed < 1);
assert.ok(H.perks({ date: true }).heatPerHit < H.perks({}).heatPerHit);

// ---------- 🔦 lasers ----------
for (let seed = 1; seed <= 200; seed++) {
  const rng = seeded(seed);
  const plan = H.laserPlan(rng);
  assert.ok(plan.length >= 9 && plan.length <= 14, `about a dozen beams (${plan.length})`);
  for (let i = 1; i < plan.length; i++) assert.ok(plan[i].at - plan[i - 1].at >= 1.7 - 1e-9, 'room to breathe between beams');
  for (let i = 2; i < plan.length; i++) assert.ok(!(plan[i].kind === plan[i - 1].kind && plan[i].kind === plan[i - 2].kind), 'never three of a kind in a row');

  // the perfect bot: jumps and ducks just in time, and stands in the gap of every wall
  const c = H.newCorridor(seeded(seed));
  let hits = 0;
  while (c.t < H.CORRIDOR_T) {
    const next = c.beams.find((b) => !b.done);
    let act = null;
    let x = 0;
    if (next) {
      const lead = next.at - c.t;
      if (next.kind === 'low' && lead <= H.ACT_T / 2) act = 'jump';
      if (next.kind === 'high' && lead <= 0.3) act = 'duck';
      if (next.kind === 'wall') x = H.gapX(next, c.t + DT);
    }
    hits += H.corridorStep(c, DT, { x, act }).filter((r) => r.hit).length;
  }
  assert.equal(hits, 0, `the perfect bot gets through clean (seed ${seed})`);
  assert.ok(c.beams.every((b) => b.done), 'every beam reached you');

  // the statue: stands in the middle and hopes
  const st = H.newCorridor(seeded(seed));
  while (st.t < H.CORRIDOR_T) H.corridorStep(st, DT);
  assert.ok(st.hits >= plan.filter((b) => b.kind !== 'wall').length, 'standing still gets you lasered');
}
// 🛵 Marco's eco mode is real: slower walls, more room between beams, and still beatable
for (let seed = 1; seed <= 100; seed++) {
  const base = H.laserPlan(seeded(seed));
  const eco = H.laserPlan(seeded(seed), H.perks({ marco: true }).laserSpeed);
  for (let i = 1; i < eco.length; i++) assert.ok(eco[i].at - eco[i - 1].at >= 1.7 / 0.8 - 1e-9, 'eco mode: more room between beams');
  assert.ok(eco[0].w < base[0].w, 'eco mode: the wall gaps slide slower');
  const c = H.newCorridor(seeded(seed), 0.8);
  let hits = 0;
  while (c.t < H.CORRIDOR_T) {
    const next = c.beams.find((b) => !b.done);
    let act = null;
    let x = 0;
    if (next) {
      const lead = next.at - c.t;
      if (next.kind === 'low' && lead <= H.ACT_T / 2) act = 'jump';
      if (next.kind === 'high' && lead <= 0.3) act = 'duck';
      if (next.kind === 'wall') x = H.gapX(next, c.t + DT);
    }
    hits += H.corridorStep(c, DT, { x, act }).filter((r) => r.hit).length;
  }
  assert.equal(hits, 0, `eco mode: the perfect bot still gets through clean (seed ${seed})`);
}
assert.equal(H.newCorridor().x, 0);
const edge = H.newCorridor();
H.corridorStep(edge, 5, { u: 1 });
assert.equal(edge.x, H.X_MAX, 'the corridor has walls');

// ---------- 🔐 the dial ----------
assert.equal(H.numAt(0), 0);
assert.equal(H.numAt(H.STEP * 17), 17);
assert.equal(H.numAt(-H.STEP), 36, 'it wraps');
assert.equal(H.numAt(H.STEP * 37), 0);
// a steady hand: turn to each number, hold, done in well under the time limit
function crack(code, drunk) {
  const d = H.newDial(code);
  const felt = [];
  while (d.t < 60 && d.i < 3) {
    const want = code[d.i] * H.STEP;
    // turn towards the target, counter-steering the drift you can feel
    let err = want - d.a;
    err -= Math.round(err / (Math.PI * 2)) * Math.PI * 2;
    const da = Math.max(-0.08, Math.min(0.08, err)) - H.drift(d.t + DT, drunk) * DT;
    felt.push(...H.dialStep(d, DT, da, drunk));
  }
  return { d, felt };
}
for (const drunk of [0, 4]) {
  const { d, felt } = crack([17, 4, 33], drunk);
  assert.equal(d.i, 3, `cracked at drunk ${drunk}`);
  assert.ok(d.t < H.DIAL_T, `in time (${d.t.toFixed(1)}s)`);
  assert.ok(felt.includes('click') && felt.includes('tick'));
  assert.deepEqual(felt.filter((e) => e === 'lock' || e === 'open'), ['lock', 'lock', 'open']);
}
// let go of the dial while drunk and it wanders off on its own
const loose = H.newDial([0, 0, 0]);
for (let i = 0; i < 300; i++) H.dialStep(loose, DT, 0, 4);
assert.notEqual(loose.a, 0, 'drunk dials drift');
const sober = H.newDial([5, 5, 5]);
for (let i = 0; i < 300; i++) H.dialStep(sober, DT, 0, 0);
assert.equal(sober.a, 0, 'sober dials stay put');
// the napkin
assert.deepEqual(H.napkin([9, 22, 31, 4]).code, [31, 22, 9], 'your last 3 numbers, oldest first');
assert.deepEqual(H.napkin([9, 22, 31]).smudged, [false, false, true], 'the beer lands on the last one');
const fresh = H.napkin([], seeded(3));
assert.ok(fresh.code.length === 3 && fresh.smudged.every(Boolean), 'no history: Dave made it all up');

// ---------- 🛵 the getaway ----------
for (let seed = 1; seed <= 200; seed++) {
  const plan = H.aislePlan(seeded(seed));
  const byTime = new Map();
  plan.forEach((o) => byTime.set(o.at, [...(byTime.get(o.at) || []), o.lane]));
  for (const lanes of byTime.values()) assert.ok(new Set(lanes).size === lanes.length && lanes.length < 3, 'always a free lane');
  // the bot steers into a free lane in time
  const g = H.newGetaway(2, seeded(seed));
  while (g.t < H.GETAWAY_T) {
    const next = g.obstacles.find((o) => !o.done);
    if (next) {
      const blocked = g.obstacles.filter((o) => o.at === next.at).map((o) => o.lane);
      if (blocked.includes(g.lane)) g.lane = [0, 1, 2].find((l) => !blocked.includes(l));
    }
    H.getawayStep(g, DT);
  }
  assert.equal(g.lives, 2, 'a good driver keeps every life');
  const lazy = H.newGetaway(3, seeded(seed));
  while (lazy.t < H.GETAWAY_T) H.getawayStep(lazy, DT);
  assert.ok(lazy.lives < 3, 'driving in a straight line hits something');
}

// ---------- 💰 the take ----------
assert.equal(H.loot({ heat: 0, lives: 3, maxLives: 3, typical: 10000 }), H.LOOT_CAP, 'a flawless night hits the cap');
assert.equal(H.loot({ heat: 0, lives: 2, maxLives: 2, typical: 25 }), 1000, 'small bets still get $1,000');
assert.ok(H.loot({ heat: 99, lives: 1, maxLives: 3, typical: 300 }) < H.loot({ heat: 0, lives: 3, maxLives: 3, typical: 300 }));
for (let i = 0; i < 1000; i++) {
  const v = H.loot({ heat: i % 101, lives: i % 4, maxLives: 3, typical: i * 13 });
  assert.ok(v > 0 && v <= H.LOOT_CAP && v % 10 === 0);
}
assert.equal(H.daveCut(1000), 100);

console.log('🦹 heist: all checks passed. Dave got away, as usual.');
