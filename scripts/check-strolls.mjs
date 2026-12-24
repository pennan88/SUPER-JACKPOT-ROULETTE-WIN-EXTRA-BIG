// Self-check for 🚶 the guests on their rounds: node scripts/check-strolls.mjs
// An hour of a busy floor in a few seconds: a dozen guests walking their rounds both ways, the waiter
// doing his laps, and you charging about in the middle of it. Nobody walks through anybody, nobody
// ends up in the furniture, nobody jumps, and nobody's left standing there all night.
import assert from 'node:assert/strict';
import { HALL, ROUNDS, DOORS, furnitureColliders, wallsideColliders, loungeWalls, makeRouter } from '../js/floorplan.js';
import { makeStrolls, along, APART, WALKERS, STRIDE } from '../js/strolls.js';
import { applaud, bystander, carryOn, clapping, headTo, nearest, notice, watching } from '../js/gaze.js';

// (the same dice every time: a check that fails now and then is no use to anybody)
let seed = 7;
const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);

const things = [...furnitureColliders(), ...wallsideColliders(), ...loungeWalls()];
const cells = new Map();
const CELL = 16;
for (const c of things) {
  const [cx, cz, hw, hd] = c.circle ? [c.circle[0], c.circle[1], c.circle[2], c.circle[2]] : c.rect;
  for (let i = Math.floor((cx - hw - 3) / CELL); i <= Math.floor((cx + hw + 3) / CELL); i++)
    for (let j = Math.floor((cz - hd - 3) / CELL); j <= Math.floor((cz + hd + 3) / CELL); j++) {
      const k = i * 1000 + j;
      cells.has(k) ? cells.get(k).push(c) : cells.set(k, [c]);
    }
}
/** how far (x, z) is from the furniture (3: far enough), as hall3d.js clearAt() */
function clear(x, z) {
  let best = 3;
  for (const c of cells.get(Math.floor(x / CELL) * 1000 + Math.floor(z / CELL)) ?? []) {
    const d = c.circle
      ? Math.hypot(x - c.circle[0], z - c.circle[1]) - c.circle[2]
      : Math.hypot(Math.max(Math.abs(x - c.rect[0]) - c.rect[2], 0), Math.max(Math.abs(z - c.rect[1]) - c.rect[3], 0));
    if (d < best) best = d;
  }
  return best;
}
const router = makeRouter(things, HALL);

// ---------- both lanes of every round are clear floor ----------
{
  const s = makeStrolls({ rounds: ROUNDS, you: () => ({ x: 1e6, z: 1e6 }) });
  s.lanes.forEach((both, r) => both.forEach((l, way) => {
    for (let u = 0; u < l.len; u += 0.5) {
      const [x, z] = along(l, u);
      assert.ok(clear(x, z) > 1.6, `round ${r}, ${way ? 'the other way' : 'its own way'}: clear at (${x.toFixed(1)}, ${z.toFixed(1)}): ${clear(x, z).toFixed(2)}`);
    }
  }));
}

/** Somebody walking from place to place down the aisles, `speed` units a second (you, or the waiter). */
function rambler(from, speed, next) {
  const p = { ...from };
  let path = [];
  let rest = 0;
  return {
    p,
    step(dt) {
      if ((rest -= dt) > 0) return;
      if (!path.length) {
        const to = next();
        if (to.rest) return void (rest = to.rest);
        path = router.route(p, to);
      }
      const q = path[0];
      const d = Math.hypot(q.x - p.x, q.z - p.z);
      const s = speed() * dt;
      if (d <= s) (p.x = q.x), (p.z = q.z), path.shift();
      else (p.x += ((q.x - p.x) / d) * s), (p.z += ((q.z - p.z) / d) * s);
    },
  };
}
const spot = () => {
  for (;;) {
    const p = { x: HALL.x0 + 8 + rnd() * (HALL.x1 - HALL.x0 - 16), z: HALL.z0 + 8 + rnd() * (HALL.z1 - HALL.z0 - 16) };
    if (clear(p.x, p.z) >= 3) return p;
  }
};

function night({ minutes, you = null, waiter = false, fps = 60 }) {
  const me = you ? rambler({ x: 0, z: 30 }, you.speed, you.next) : { p: { x: 1e6, z: 1e6 }, step() {} };
  const kitchen = { x: DOORS.kitchen.at[0], z: HALL.z1 - 6 };
  let out = false;
  const speeds = [15, 22, 30, 42];
  let pace = 15;
  const him = waiter ? rambler(kitchen, () => pace, () => ((out = !out), (pace = speeds[Math.floor(rnd() * 4)]), out ? spot() : kitchen)) : null;
  const s = makeStrolls({ rounds: ROUNDS, you: () => me.p, clear, movers: () => (him ? [{ key: 'him', x: him.p.x, z: him.p.z }] : []) });
  for (const [r, u, way] of WALKERS) for (let k = 0; k < 9; k++) if (s.add(r, (u + k * 0.11) % 1, way, STRIDE * (0.85 + rnd() * 0.3))) break;
  assert.equal(s.list.length, WALKERS.length, 'everybody has somewhere to start');
  const r = { near: 99, wall: 99, still: 0, jump: 0, walked: 0, you: 99, waiter: 0, waiterNear: 99, waiterMet: 0 };
  const still = s.list.map(() => 0);
  let close = false;
  const T = minutes * 60;
  for (let t = 0; t < T; ) {
    const dt = 1 / (fps * (0.6 + rnd() * 0.8));
    t += dt;
    me.step(dt);
    him?.step(dt);
    const was = s.list.map((w) => [w.x, w.z]);
    s.update(dt);
    let touching = false;
    s.list.forEach((w, i) => {
      const moved = Math.hypot(w.x - was[i][0], w.z - was[i][1]);
      r.walked += moved;
      r.jump = Math.max(r.jump, moved / dt);
      r.wall = Math.min(r.wall, clear(w.x, w.z));
      still[i] = moved < 0.4 * dt ? still[i] + dt : 0;
      if (still[i] > r.still) (r.still = still[i]), (r.where = [i, +w.x.toFixed(0), +w.z.toFixed(0), +t.toFixed(0)]);
      r.you = Math.min(r.you, Math.hypot(w.x - me.p.x, w.z - me.p.z));
      if (him) {
        const d = Math.hypot(w.x - him.p.x, w.z - him.p.z);
        r.waiterNear = Math.min(r.waiterNear, d);
        if (d < 2.2) touching = true;
      }
      for (let j = 0; j < i; j++) r.near = Math.min(r.near, Math.hypot(w.x - s.list[j].x, w.z - s.list[j].z));
    });
    if (touching && !close) r.waiter++;
    close = touching;
  }
  r.share = r.walked / (s.list.length * T * STRIDE);
  return r;
}
const show = (name, r) => console.log(`${name}: nearest two ${r.near.toFixed(2)}, furniture ${r.wall.toFixed(2)}, longest stood still ${r.still.toFixed(1)} s ${r.where}, fastest ${r.jump.toFixed(0)}/s, on the go ${(r.share * 100).toFixed(0)}%, nearest you ${r.you.toFixed(1)}, waiter bumped ${r.waiter} (${r.waiterNear.toFixed(1)})`);
function check(name, r, { share }) {
  if (process.argv.includes('--show')) show(name, r);
  assert.ok(r.near >= APART - 0.05, `${name}: nobody walks through anybody (${r.near.toFixed(2)})`);
  assert.ok(r.wall > 0.9, `${name}: nobody's in the furniture (${r.wall.toFixed(2)})`);
  assert.ok(r.still < 20, `${name}: nobody stands there for ever (${r.still.toFixed(1)} s at ${r.where})`);
  assert.ok(r.jump < 60, `${name}: nobody jumps (${r.jump.toFixed(0)} a second)`);
  assert.ok(r.share > share, `${name}: they do get about (${(r.share * 100).toFixed(0)}%)`);
}
check('a quiet night', night({ minutes: 30 }), { share: 0.85 });
check('the waiter on his laps', night({ minutes: 20, waiter: true }), { share: 0.8 });
check('you, all over the place', night({ minutes: 20, waiter: true, you: { speed: () => 26, next: () => (rnd() < 0.3 ? { rest: rnd() * 20 } : spot()) } }), { share: 0.7 });
// (you, stood in the middle of an avenue: they go round you, or turn back. They don't queue up all night)
{
  let there = false;
  check('you, in everybody’s way', night({ minutes: 10, you: { speed: () => 26, next: () => (there ? { rest: 1e9 } : ((there = true), { x: 0, z: 111 })) } }), { share: 0.7 });
}
check('a slow computer', night({ minutes: 10, waiter: true, fps: 14 }), { share: 0.7 });
// 👀 the lights go down for you: they stop for a look, each in their own time, and then they're off again
{
  const s = makeStrolls({ rounds: ROUNDS, you: () => ({ x: 1e6, z: 1e6 }), clear });
  for (const [r, u, way] of WALKERS) s.add(r, u, way, STRIDE);
  const eyes = s.list.map(bystander), dt = 1 / 60;
  let t = 100, near = 99;
  const run = (secs) => {
    for (const end = t + secs; t < end; t += dt) {
      s.list.forEach((w, i) => (w.halt = watching(eyes[i], dt, t) > 0.3));
      s.update(dt);
      s.list.forEach((w, i) => { for (let j = 0; j < i; j++) near = Math.min(near, Math.hypot(w.x - s.list[j].x, w.z - s.list[j].z)); });
    }
  };
  run(2);
  eyes.forEach((e) => notice(e, 30, t));
  assert.ok(new Set(eyes.map((e) => e.from)).size === eyes.length, 'not all at once');
  run(6);
  assert.ok(s.list.every((w) => w.halt && w.pace < 0.01), 'they stand and look');
  const lanes = s.list.map((w) => w.lane);
  run(8);
  assert.ok(s.list.every((w, i) => w.lane === lanes[i] && w.wait === 0), '…and nobody remembers something they forgot');
  eyes.forEach((e) => carryOn(e, t));
  run(3);
  assert.ok(eyes.every((e) => e.k === 0) && s.list.filter((w) => w.pace > 0.5).length > 8, 'and off they go');
  eyes.forEach((e) => notice(e, 1, t));
  run(5);
  assert.ok(eyes.every((e) => e.k === 0), '…by themselves, too, when nobody says it is over');
  const e = bystander();
  applaud(e, 1.5, t);
  let most = 0;
  for (const end = t + 4; t < end; t += dt) watching(e, dt, t), (most = Math.max(most, e.clap));
  assert.ok(most === 1 && e.clap === 0 && e.k === 0, 'a short clap');
  assert.ok(near >= APART - 0.05, 'and still nobody walks into anybody');
  const vec = () => ({ x: 0.1, y: 0.2, z: 0.3, set(x, y, z) { Object.assign(this, { x, y, z }); } });
  const a = { head: { rotation: vec() }, armL: { g: { rotation: vec() } }, armR: { g: { rotation: vec() } } };
  headTo(a, Math.PI * 2 + 0.5, 1);
  assert.ok(Math.abs(a.head.rotation.y - 0.5) < 1e-9 && a.head.rotation.x === 0, 'the short way round');
  headTo(a, 3, 1);
  assert.ok(a.head.rotation.y < 1.2, "nobody's an owl");
  clapping(a, 1, 1);
  assert.ok(Math.abs(a.armL.g.rotation.z + a.armR.g.rotation.z) < 1e-9 && Math.abs(a.armL.g.rotation.x + 1.25) < 1e-9, 'two hands, one clap');
  assert.deepEqual(nearest([{ x: 9, z: 0 }, { x: 1, z: 0 }, { x: 500, z: 0 }], { x: 0, z: 0 }, 2), [{ x: 1, z: 0 }, { x: 9, z: 0 }]);
}
console.log('strolls ok: a dozen guests, an hour and a half on their feet, and not one bump');
