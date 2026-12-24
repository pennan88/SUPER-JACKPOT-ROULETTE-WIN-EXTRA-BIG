// 💥 Self-check for the brawl's maths: node scripts/check-brawl.mjs
import assert from 'node:assert/strict';
import { aimAt, punchAt, gunState, takeGun, fired, dropped, clock, hurt, healed, deathLines, HP, BULLETS, GUN_BACK_MS, REGEN_MS, PUNCH_S, PARRY_MS, nextSwing, sideOf, thrown, outcome } from '../js/brawl-math.js';

const k = 4; // a person: about 4 units a leg, hips 6 up
const at = (x, z, y = 6) => ({ at: { x, y, z }, k });
const eye = { x: 0, y: 14, z: 0 };
const fwd = { x: 0, y: 0, z: -1 };

// the shot finds whoever's in front, the nearest first; misses past someone's shoulder
const people = [at(0, -40), at(0, -20), at(30, -20)];
assert.deepEqual(aimAt(eye, fwd, people), { i: 1, dist: 20 });
assert.equal(aimAt(eye, { x: 0, y: 0, z: 1 }, people), null); // behind you
assert.equal(aimAt({ x: 3, y: 14, z: 0 }, fwd, people), null); // 3 to the side: past them
assert.equal(aimAt(eye, fwd, people, 15), null); // out of range
// over their heads, and down at their feet
const up = Math.SQRT1_2;
assert.equal(aimAt(eye, { x: 0, y: up, z: -up }, people), null);
assert.equal(aimAt(eye, { x: 0, y: -0.33, z: -0.944 }, people)?.i, 1); // at their knees: still them
assert.equal(aimAt(eye, { x: 0, y: -1, z: 0 }, people), null); // straight down: nobody
// a sat person in a room can be smaller or bigger: k scales them
assert.equal(aimAt(eye, fwd, [{ at: { x: 3, y: 6, z: -20 }, k: 8 }])?.i, 0);

// the fist: in reach, in front, nearest
assert.equal(punchAt({ x: 0, z: 0 }, 0, people, 25), 1);
assert.equal(punchAt({ x: 0, z: 0 }, 0, people, 10), -1); // too far
assert.equal(punchAt({ x: 0, z: 0 }, Math.PI, people, 25), -1); // they're behind you
assert.equal(punchAt({ x: 30, z: 0 }, 0, people, 25), 2);

// the gun: on its stand, four bullets, gone for a long while after the last one
const t0 = 1_000_000;
assert.deepEqual(gunState(null, t0), { where: 'stand' });
let g = takeGun();
assert.deepEqual(gunState(g, t0), { where: 'hand', ammo: BULLETS });
for (let i = 1; i < BULLETS; i++) {
  g = fired(g, t0);
  assert.equal(gunState(g, t0).ammo, BULLETS - i);
}
g = fired(g, t0);
assert.deepEqual(gunState(g, t0), { where: 'gone', left: GUN_BACK_MS });
assert.deepEqual(gunState(g, t0 + GUN_BACK_MS - 1).where, 'gone');
assert.deepEqual(gunState(g, t0 + GUN_BACK_MS), { where: 'stand' });
assert.deepEqual(gunState(dropped(t0), t0 + 1).where, 'gone');
assert.deepEqual(gunState({ ammo: 99 }, t0), { where: 'hand', ammo: BULLETS }); // a hand-edited save: still four
assert.equal(clock(GUN_BACK_MS), '15:00');
assert.equal(clock(61_001), '1:02');
assert.equal(clock(-5), '0:00');

// you: three punches, or one bullet
assert.equal(hurt(HP, 'punch'), HP - 1);
assert.equal(hurt(1, 'punch'), 0);
assert.equal(hurt(0, 'punch'), 0);
assert.equal(hurt(HP, 'shot'), 0);
assert.equal(healed(1, REGEN_MS - 1), 1);
assert.equal(healed(1, REGEN_MS * 5), HP);

// 👊 right, left, right, left, for ever: past the thousandth, and whatever you shot in between
{
  let n = 0, want = 0;
  for (let i = 0; i < 2500; i++) {
    if (i % 7 === 3) {
      const m = nextSwing(n, true);
      assert.equal(thrown(n, m, true), 1); // one shot's one bang
      n = m;
    }
    const m = nextSwing(n);
    assert.ok(m >= 0 && m < 1000 && m !== n);
    assert.equal(thrown(n, m), 1);
    assert.equal(sideOf(m), want, `punch ${i}`);
    n = m;
    want = 1 - want;
  }
}
assert.equal(thrown(998, 1), 3); // round the corner
assert.equal(thrown(4, 5, true), 1); // (somebody on the old version: their shots count for one)
assert.ok(PUNCH_S * 1000 > 250); // (server/rooms.mjs SWING_GAP)

// 🛡️ arms up stop a fist, not a bullet; just in time is better than all day
assert.equal(outcome('punch', null, 5000), 'hit');
assert.equal(outcome('punch', 5000 - PARRY_MS, 5000), 'parry');
assert.equal(outcome('punch', 5000 - PARRY_MS - 1, 5000), 'block');
assert.equal(outcome('punch', 0, 5000), 'block'); // (up since the very beginning)
assert.equal(outcome('shot', 4990, 5000), 'hit');

// something stupid, with their name in it
for (let i = 0; i < 20; i++) {
  const r = () => i / 20;
  const [big, small] = deathLines('Bo', i % 2 ? 'shot' : 'punch', r);
  assert.ok(big.includes('Bo') && small.length > 10, big);
}
assert.ok(deathLines('', 'shot')[0].includes('Somebody'));

console.log('brawl ok');
