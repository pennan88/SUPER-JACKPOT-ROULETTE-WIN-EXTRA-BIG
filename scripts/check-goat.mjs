// Self-check for 🐐 RAISE THE GOAT and the GOAT DERBY: node scripts/check-goat.mjs
// Needs, food, training and the race maths: stats stay in bounds, a week away doesn't hurt more than
// two days, training helps but never makes a sure thing, and every bet on the board has a house edge
// (checked against many more races than the board itself runs). Seeded: the same every run.
import assert from 'node:assert/strict';
import {
  newGoat, decay, mood, refuses, feed, pet, nap, train, trainGain, canTrain, goatLevel, cleanName, FOODS, DRILLS, NEED_FLOOR, AWAY_CAP_H,
  makeField, goatRunner, newRace, stepRace, cheer, simulate, chances, board, price, settle, purse, raceXp, TRACK, EDGE, LANES, MAX_ODDS, CHEER, RACE_COST,
  seeded, roomField, roomRace, boardSteps, cover, ENTRY,
} from '../js/goat-math.js';
const rng = seeded(42);
const H = 3.6e6;
const inBounds = (g) => ['hunger', 'happy', 'energy', 'speed', 'stamina', 'stub'].every((k) => g[k] >= 0 && g[k] <= 100);

// ---------- names ----------
assert.equal(cleanName('  <b>Gary</b> & "co"  '), 'bGary/b co');
assert.ok(cleanName('x'.repeat(99)).length <= 18, 'names are short');
assert.ok(newGoat('', 0, rng).name.length > 0, 'an empty name gets a random one');

// ---------- needs: they drift, are clamped, and a week away counts as two days ----------
{
  const g = newGoat('Gary', 0, rng);
  decay(g, 2 * H);
  assert.ok(g.hunger < 80 && g.happy < 80 && g.energy > 89, 'hungrier and grumpier, but rested, after 2 hours');
  const week = decay(newGoat('a', 0, rng), 7 * 24 * H);
  const two = decay(newGoat('b', 0, rng), AWAY_CAP_H * H);
  assert.deepEqual([week.hunger, week.happy, week.energy], [two.hunger, two.happy, two.energy], 'a week away is capped');
  assert.equal(week.hunger, NEED_FLOOR, "goats can't die, they just get grumpy");
  assert.equal(mood(week), 'grumpy');
  assert.equal(refuses(week, week.t), 'grumpy', 'a grumpy goat refuses to race');
  assert.ok(inBounds(week));
}

// ---------- food, petting, naps, training: always in bounds ----------
{
  const g = newGoat('Gary', 0, rng);
  for (let i = 0; i < 2000; i++) {
    const r = rng();
    if (r < 0.3) feed(g, Object.keys(FOODS)[Math.floor(rng() * 5)]);
    else if (r < 0.4) pet(g, i * 30000);
    else if (r < 0.45) nap(g, 0);
    else train(g, Object.keys(DRILLS)[Math.floor(rng() * 3)], rng());
    assert.ok(inBounds(g), `stats are clamped (step ${i})`);
  }
  const s = newGoat('s', 0, rng);
  assert.ok(pet(s, 100000) && !pet(s, 101000), 'petting has diminishing returns');
  nap(s, 0);
  assert.equal(refuses(s, 1000), 'asleep');
  assert.ok(!canTrain(s, 1000), 'no training in your sleep');
  // the chip it eats sometimes comes back as a bigger chip, but never pays on average
  const c = FOODS.chip;
  assert.ok(c.lucky.p * c.lucky.pays < c.price, 'feeding it chips is not an investment');
}
assert.ok(trainGain(20, 1) > trainGain(20, 0), 'a good session beats a bad one');
assert.ok(trainGain(90, 1) < trainGain(20, 1), 'diminishing returns');
assert.ok(trainGain(99.9, 1) < 0.1 && trainGain(0.1, 1, -1) < 0.1);
assert.deepEqual([goatLevel(0), goatLevel(39), goatLevel(40), goatLevel(160)], [1, 1, 2, 3]);
assert.ok(raceXp(0) > raceXp(1) && raceXp(1) > raceXp(5) && raceXp(5) === 20);
assert.deepEqual([purse(0) > purse(1), purse(2)], [true, 0]);

// ---------- the race ----------
{
  const field = makeField(goatRunner(newGoat('Gary', 0, rng)), rng);
  assert.equal(field.length, LANES);
  assert.equal(field.filter((r) => r.you).length, 1);
  assert.equal(makeField(null, rng).length, LANES);
  let t = 0;
  for (let k = 0; k < 300; k++) {
    const r = newRace(makeField(null, rng), rng);
    while (!r.over) stepRace(r, rng);
    assert.deepEqual([...r.order].sort(), [0, 1, 2, 3, 4, 5], 'everyone is placed, once');
    for (let i = 1; i < r.order.length; i++) {
      const a = r.runners[r.order[i - 1]].done;
      const b = r.runners[r.order[i]].done;
      if (a !== null && b !== null) assert.ok(a <= b, 'first past the post wins');
    }
    t += r.t;
  }
  t /= 300;
  assert.ok(t > 12 && t < 25, `a race takes about 15–25 s (${t.toFixed(1)})`);
  // cheering: limited, with a cooldown
  const me = { ...goatRunner(newGoat('m', 0, rng)), cheers: 2 };
  const r = newRace([me, ...makeField(null, rng).slice(1)], rng);
  assert.ok(cheer(r) && !cheer(r), 'cooldown');
  for (let i = 0; i < 30; i++) stepRace(r, rng);
  assert.ok(cheer(r) && (r.runners[0].cool = 0, !cheer(r)), 'out of cheers');
  assert.equal(goatRunner({ ...newGoat('t', 0, rng), energy: RACE_COST.energy }).cheers, 0, 'no energy, no cheers');
  assert.ok(goatRunner({ ...newGoat('t', 0, rng), energy: 100 }).cheers <= CHEER.max);
}

// ---------- 👯 online: the same seed and entrants are the same race, in every browser ----------
{
  const entrants = [
    { id: 7, owner: 'Sam', lane: 2, name: 'Mr. Horns', speed: 70, stamina: 55, stub: 30, hat: 'crown', coat: '#2b2622', pep: 3 },
    { id: 9, owner: 'You', lane: 5, name: 'Baaad Romance', speed: 60, stamina: 70, stub: 20, hat: null, coat: '#f2ede0', pep: 0 },
  ];
  const a = roomField(1234, entrants, 7);
  const b = roomField(1234, entrants, 9); // whose browser it is changes nothing but `you`
  assert.deepEqual(a.map((r) => r.name), b.map((r) => r.name));
  assert.deepEqual([a[2].name, a[2].owner, a[5].pid, a[2].you, b[2].you], ['Mr. Horns', 'Sam', 9, true, false]);
  assert.equal(a.length, LANES);
  const run = (f, s) => {
    const r = roomRace(f, s);
    return JSON.stringify([r.order, r.events, r.runners.map((x) => [x.x, x.done, x.cheers])]);
  };
  assert.equal(run(a, 99), run(b, 99), 'same seed, same entrants: the identical race');
  assert.equal(run(a, 99), run(roomField(1234, entrants), 99));
  assert.ok(roomRace(a, 99).events.some((e) => e.type === 'cheer' && e.i === 2), 'the pep talk is cheered');
  const winners = new Set();
  for (let s = 0; s < 40; s++) winners.add(roomRace(a, s).order[0]);
  assert.ok(winners.size > 1, 'different seeds, different races');
  assert.notDeepEqual(roomField(1, []).map((r) => r.name), roomField(2, []).map((r) => r.name));
}

// ---------- your goat: training helps, but it's never a sure thing ----------
function winRate(stats, fields = 200, per = 30) {
  let w = 0;
  for (let f = 0; f < fields; f++) {
    const g = { ...newGoat('g', 0, rng), ...stats, energy: 100, happy: 90, hunger: 90 };
    const field = makeField(goatRunner(g), rng);
    w += chances(field, per, rng, 'cheer').win[field.findIndex((r) => r.you)];
  }
  return w / fields;
}
const rookie = winRate({});
const decent = winRate({ speed: 60, stamina: 60, stub: 25 });
const champ = winRate({ speed: 100, stamina: 100, stub: 0 });
console.log(`your goat wins: rookie ${(rookie * 100).toFixed(1)}%, trained ${(decent * 100).toFixed(1)}%, maxed ${(champ * 100).toFixed(1)}%`);
assert.ok(rookie < decent && decent < champ, 'training raises the win rate');
assert.ok(rookie > 0.005, 'a rookie still has a chance');
assert.ok(champ < 0.9, 'never a sure thing');

// ---------- the board: every bet has a house edge ----------
assert.ok(price(0.5, 800) <= (1 - EDGE) / 0.5);
assert.ok(price(0, 800) <= MAX_ODDS && price(1, 800) >= 1.1);
let worst = 0;
let edgeSum = 0;
let edgeN = 0;
for (let k = 0; k < 12; k++) {
  const withMe = k % 2 === 0;
  const mine = withMe ? goatRunner({ ...newGoat('g', 0, rng), speed: rng() * 100, stamina: rng() * 100, stub: rng() * 100, energy: 100 }) : null;
  const field = makeField(mine, rng);
  const b = board(field, 800, rng);
  const truth = chances(field, 10000, rng); // your goat not cheered
  const cheered = withMe ? chances(field, 10000, rng, 'cheer') : truth;
  field.forEach((r, i) => {
    // whatever you do with your goat, the best you can get on any lane is still under 1
    const pw = Math.max(truth.win[i], cheered.win[i]);
    const pp = Math.max(truth.place[i], cheered.place[i]);
    for (const ev of [pw * b[i].win, pp * b[i].place]) {
      worst = Math.max(worst, ev);
      edgeSum += ev;
      edgeN++;
    }
  });
}
console.log(`board: worst bet returns ${(worst * 100).toFixed(1)}%, average ${((edgeSum / edgeN) * 100).toFixed(1)}%`);
assert.ok(worst < 1, 'no bet on the board beats the house');
assert.equal(settle([2, 0, 1], [{ lane: 2, kind: 'win', amount: 10, odds: 3.5 }, { lane: 0, kind: 'place', amount: 10, odds: 1.5 }, { lane: 1, kind: 'win', amount: 10, odds: 9 }]), 35 + 15);

// the board, a race at a time (the worker / the time-sliced bookie): the very same odds
{
  const field = makeField(goatRunner(newGoat('g', 0, rng)), rng);
  const it = boardSteps(field, 300, seeded(5));
  let r;
  let steps = 0;
  while (!(r = it.next()).done) steps++;
  assert.deepEqual(r.value, board(field, 300, seeded(5)), 'sliced or not, the same board');
  assert.ok(steps >= 300, 'it yields between races');
}
// 👯 the room's race starts: the entry fee is paid in full or not at all, never in part
assert.deepEqual(cover(ENTRY - 1, 0, true), { entry: false, bets: false, total: 0 }, 'short of the fee: it runs for fun, unpaid');
assert.deepEqual(cover(ENTRY, 25, true), { entry: true, bets: false, total: ENTRY }, 'the fee first, then the bets (all or none)');
assert.deepEqual(cover(ENTRY + 25, 25, true), { entry: true, bets: true, total: ENTRY + 25 });
assert.deepEqual(cover(30, 25, false), { entry: false, bets: true, total: 25 });
assert.deepEqual(cover(20, 25, false), { entry: false, bets: false, total: 0 });
for (let k = 0; k < 500; k++) {
  const bal = Math.floor(rng() * 200);
  const c = cover(bal, Math.floor(rng() * 150), rng() < 0.5);
  assert.ok(c.total <= bal, 'never more than you have');
}

console.log('✓ goat maths OK');
