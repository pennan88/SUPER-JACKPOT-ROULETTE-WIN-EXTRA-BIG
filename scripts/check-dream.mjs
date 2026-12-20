// Self-check for 🌀 THE BLACKOUT DREAM: node scripts/check-dream.mjs
// Rolls the ball around the planet-sized wheel: prizes stay small, the bowl drains into the ring,
// a ball left alone settles, the needles can't be tunnelled through, and fuzzing never escapes.
import assert from 'node:assert/strict';
import { ORDER, newDream, step, pocketAt, inRing, prizeFor, stakeFor, capped, heightAt, R_OUT, R_P0, R_P1, R_HUB, SLICE, SETTLE_T, PRIZE_CAP, HOUSE } from '../js/dream-math.js';

function seeded(a) {
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const DT = 1 / 60;

// ---------- 💸 prizes ----------
assert.equal(ORDER.length, 37);
assert.equal(new Set(ORDER).size, 37);
assert.equal(prizeFor(0), HOUSE);
for (let n = 1; n <= 36; n++) assert.ok(prizeFor(n) >= 35 && prizeFor(n) <= PRIZE_CAP, `prize ${n}`);
for (let n = 2; n <= 36; n++) assert.ok(prizeFor(n) >= prizeFor(n - 1), `prize ${n} shrank`);
assert.ok(prizeFor(36) > prizeFor(1));
// the cap really bites somewhere in 1-36 (it never used to), and only where it says it does
const top = Math.max(...Array.from({ length: 36 }, (_, i) => prizeFor(i + 1)));
assert.equal(top, PRIZE_CAP, 'the $500 cap never applies');
for (let n = 1; n <= 36; n++) assert.equal(capped(n), stakeFor(n) * 35 > PRIZE_CAP, `capped ${n}`);
assert.ok(capped(36) && !capped(1) && !capped(0));
// 0 is the house: it doesn't pay the most (it used to pay more than any number)
assert.ok(prizeFor(0) < top, 'zero pays the most');

// ---------- 🎡 the surface ----------
assert.equal(heightAt((R_P0 + R_P1) / 2), 0);
assert.ok(heightAt(R_OUT) > 0 && heightAt(R_HUB) > 0);

// every pocket is reachable by angle, and at the wheel's start pocket 0 sits just past angle 0
const seen = new Set();
for (let i = 0; i < 37; i++) {
  const a = (i + 0.5) * SLICE;
  seen.add(pocketAt({ x: Math.cos(a) * 5, z: Math.sin(a) * 5, wheel: 0 }));
}
assert.equal(seen.size, 37);
assert.equal(pocketAt({ x: Math.cos(SLICE / 2) * 5, z: Math.sin(SLICE / 2) * 5, wheel: 0 }), 0);

// ---------- 🎱 the bowl drains into the ring, and a ball left alone settles ----------
for (let seed = 1; seed <= 20; seed++) {
  const s = newDream(seeded(seed));
  for (let t = 0; t < 20 && s.settled == null; t += DT) step(s, DT);
  assert.ok(s.settled != null, `seed ${seed} never settled`);
  assert.ok(inRing(s), `seed ${seed} settled outside the ring`);
  assert.equal(s.settled, pocketAt(s));
}

// a ball parked mid-pocket, moving with the wheel, settles in about SETTLE_T and stays put
{
  const a = 10.5 * SLICE, r = 5.3;
  const s = { x: Math.cos(a) * r, z: Math.sin(a) * r, vx: 0, vz: 0, wheel: 0, t: 0, still: 0, settled: null };
  s.vx = -0.16 * s.z;
  s.vz = 0.16 * s.x;
  const want = pocketAt(s);
  let t = 0;
  while (s.settled == null && t < 5) (step(s, DT), (t += DT));
  assert.equal(s.settled, want);
  assert.ok(t < SETTLE_T + 0.3, `took ${t.toFixed(2)} s`);
}

// ---------- 🧶 the needles: shove sideways at full tilt, you stay in your pocket ----------
for (const dir of [1, -1]) {
  const a = 3.5 * SLICE, r = 5.3;
  const s = { x: Math.cos(a) * r, z: Math.sin(a) * r, vx: 0, vz: 0, wheel: 0, t: 0, still: 0, settled: null };
  const want = pocketAt(s);
  let bonked = 0;
  for (let t = 0; t < 3; t += 0.05) {
    const th = Math.atan2(s.z, s.x);
    bonked = Math.max(bonked, step(s, 0.05, -Math.sin(th) * dir, Math.cos(th) * dir)); // big frames too
    assert.equal(pocketAt(s), want, 'tunnelled through a knitting needle');
  }
  assert.ok(bonked > 0, 'never hit a needle');
}

// ---------- 🌀 drunk steering fuzz: never leaves the wheel, never goes NaN ----------
{
  const rng = seeded(42);
  const s = newDream(rng);
  let ix = 0, iz = 0;
  for (let i = 0; i < 60 * 120; i++) {
    if (i % 20 === 0) (ix = rng() * 2 - 1), (iz = rng() * 2 - 1);
    step(s, i % 7 ? DT : 0.05, ix, iz);
    const r = Math.hypot(s.x, s.z);
    assert.ok(Number.isFinite(r) && r >= R_HUB && r <= R_OUT + 1e-9, `escaped: r=${r}`);
  }
}

console.log('dream ok: prizes capped (and the cap bites), 0 is the house, bowl drains, ball settles, needles hold, fuzz contained');
