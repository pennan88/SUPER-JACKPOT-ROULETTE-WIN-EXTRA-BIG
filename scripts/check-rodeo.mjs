// Self-check for 🐂 OL' PAYOUT: node scripts/check-rodeo.mjs
// Rides the bull with a few bots (flawless, decent, a statue, and a sniper who jumps the instant
// before every buck) at every cash-out target, and asserts nobody gets back more than they bet.
// Instead of rolling the "tilt" dice it weighs each cash-out by the exact chance of still being on
// (the ride's own s.luck), so even ×50 has no sampling noise. Seeded: the same every run.
import assert from 'node:assert/strict';
import { newRide, step, multiplier, stageAt, difficulty, CAP, CAP_T, WARMUP, RTP, CONTROL, BUCK_DUR } from '../js/rodeo-math.js';

// mulberry32: a tiny seeded RNG
function seeded(a) {
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- the curve ----------
assert.equal(multiplier(0), 1);
assert.equal(multiplier(WARMUP), 1, 'nothing climbs before the first buck');
for (let t = 0; t < 40; t += 0.05) assert.ok(multiplier(t + 0.05) >= multiplier(t), 'the multiplier never goes down');
assert.ok(Math.abs(multiplier(WARMUP + CAP_T) - CAP) < 1e-9, `×${CAP} after ${CAP_T}s of bucking`);
assert.equal(multiplier(999), CAP, 'capped: warranty expired');
assert.deepEqual([stageAt(WARMUP + 1), stageAt(WARMUP + 5), stageAt(WARMUP + 9), stageAt(WARMUP + 99)], [0, 1, 2, 2]);
// every regular buck can be leaned out of, so only the tilt bucks are pure luck
assert.ok(difficulty(999).strength / BUCK_DUR <= CONTROL + 0.02, 'the hardest buck is still survivable');

// ---------- the bots ----------
const DT = 1 / 60;
// sees the world `delay` seconds late, leans against the shove and back to the middle;
// `slip` is its chance per buck of bracing the wrong way. Returns what it got back (× stake),
// weighted by its chance of not having been tilted off on the way.
function ride(target, { delay = 0, gain = 4, slip = 0, still = false, sniper = false }, rng, tilts = false) {
  const s = newRide(rng);
  const seen = [];
  const lag = Math.round(delay / DT);
  let wrong = 1;
  while (!s.over) {
    seen.push({ x: s.x, shove: s.push > 0 ? Math.sign(s.shove) : 0 });
    const v = seen[Math.max(0, seen.length - 1 - lag)];
    const u = still ? 0 : -v.x * gain - v.shove * wrong;
    if (step(s, DT, u, rng, tilts)) wrong = rng() < slip ? -1 : 1;
    const m = multiplier(s.t);
    const jump = sniper ? m >= target && s.next - s.t < DT * 1.5 : m >= target;
    if (!s.over && jump) return m * (tilts ? 1 : s.luck);
  }
  return s.over === 'cap' ? CAP * (tilts ? 1 : s.luck) : 0;
}

function rtp(target, bot, n, seed, tilts = false) {
  const rng = seeded(seed);
  let back = 0;
  for (let i = 0; i < n; i++) back += ride(target, bot, rng, tilts);
  return back / n;
}

const N = 20000;
const TARGETS = [1.1, 1.5, 2, 3, 5, 10, 20, CAP];
const BOTS = {
  flawless: { delay: 0 },
  sniper: { delay: 0, sniper: true },
  decent: { delay: 0.22, slip: 0.06 },
  statue: { still: true },
};
const table = {};
for (const [name, bot] of Object.entries(BOTS)) {
  table[name] = TARGETS.map((x, i) => rtp(x, bot, name === 'statue' ? 2000 : N, 1000 + i));
  console.log(name.padEnd(9), TARGETS.map((x, i) => `×${x}: ${table[name][i].toFixed(3)}`).join('  '));
}

// the weighting is honest: really rolling the dice gives the same answer (where it isn't too noisy)
const rolled = rtp(2, BOTS.decent, 60000, 7, true);
const weighed = rtp(2, BOTS.decent, 60000, 8);
console.log(`decent ×2, dice rolled: ${rolled.toFixed(3)} vs weighed: ${weighed.toFixed(3)}`);
assert.ok(Math.abs(rolled - weighed) < 0.025, 'rolling the dice agrees with the weighting');

TARGETS.forEach((x, i) => {
  // nobody beats the house, whatever they aim for, however good their timing
  for (const name of Object.keys(BOTS)) assert.ok(table[name][i] < 1, `${name} riding to ×${x} returns ${table[name][i]}`);
  // perfect timing gets exactly the advertised RTP, never more
  assert.ok(table.sniper[i] <= RTP + 1e-9 && table.sniper[i] > RTP - 0.01, `sniper ×${x}: ${table.sniper[i]}`);
});
// decent play lands around 0.9–0.95 at sensible targets…
const best = Math.max(...table.decent.slice(0, 5));
assert.ok(best > 0.88 && best < 0.96, `decent play's best return is ${best}`);
// …and sitting still gets you thrown, fast
assert.ok(Math.max(...table.statue) < 0.3, 'not leaning at all should not pay');
console.log("✅ OL' PAYOUT is not farmable. Yeehaw.");
