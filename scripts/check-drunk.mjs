// Self-check for 🥴 being drunk (drunk-math.js): node scripts/check-drunk.mjs
import assert from 'node:assert/strict';
import { depth, gate, wander, Lag, Drift, lurch, nearest, seenAt, brace, reel, gawp, LEVEL_AT, ROLL } from '../js/drunk-math.js';

// a seeded coin, so it's the same bad night every time
const dice = (s) => () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);

// ---------- how far gone ----------
LEVEL_AT.forEach((at, i) => assert.equal(depth(at), i));
assert.equal(depth(2), 1.5);
assert.equal(depth(40), 4);
assert.equal(depth(-1), 0);
for (let b = 0, last = 0; b < 10; b += 0.1) assert.ok(depth(b) >= last), (last = depth(b)); // (never less drunk for another drink)
for (const n of [1, 2, 3, 4]) {
  assert.equal(gate(n, n), 1);
  assert.equal(gate(n, n - 1), 0); // each level's tricks are its own
}
assert.ok(ROLL < (1.5 * Math.PI) / 180);
for (let t = 0; t < 500; t += 0.1) assert.ok(Math.abs(wander(t, 3)) <= 1);

// ---------- your view, a beat behind ----------
for (const [w, z] of [[9, 0.75], [6.5, 0.5]]) {
  const l = new Lag();
  l.turned(0.4, 0.5);
  assert.ok(Math.abs(l.x) <= 0.22 && l.x < 0);
  let past = 0;
  for (let i = 0; i < 90; i++) past = Math.max(past, l.step(1 / 60, w, z));
  assert.ok(past > 0 && past < 0.05, `a little past it (${past})`);
  assert.ok(Math.abs(l.x) < 0.003, 'and settled within a second and a half');
  l.turned(9, 0.5);
  l.step(5);
  assert.ok(Math.abs(l.x) < 1, 'a long frame never flings it');
}

// ---------- walking: off the line, and back on it ----------
for (const fps of [30, 144])
  for (let s = 1; s <= 20; s++) {
    const d = new Drift(dice(s));
    let x = 0, most = 0, left = 0, right = 0;
    for (let t = 0; t < 40; t += 1 / fps) {
      const a = d.step(1 / fps, 24, 0.28);
      assert.ok(Math.abs(a) <= 0.281);
      x += Math.sin(a) * 24 / fps;
      most = Math.max(most, Math.abs(x));
      left = Math.min(left, x);
      right = Math.max(right, x);
    }
    assert.ok(most > 1.5, `it does wander (${most})`);
    assert.ok(most < 16, `and never far (${most})`);
    assert.ok(right - left > 2);
  }
// …and with nobody steering but the map, wasted, it still gets to the door (fpcontrols.js: a point
// counts within 2.5, and it's given up on after 2.5 s of getting no nearer)
for (let s = 1; s <= 200; s++) {
  const d = new Drift(dice(s));
  const p = { x: 0, z: 0 }, v = { x: 0, z: 0 }, door = { x: 70, z: 90 };
  const dt = 1 / 60;
  let bob = 0, t = 0, best = Infinity, stuck = 0;
  for (; t < 20; t += dt) {
    const dx = door.x - p.x, dz = door.z - p.z, dist = Math.hypot(dx, dz);
    if (dist < 2.5) break;
    if (dist < best - 0.5) (best = dist), (stuck = 0);
    else assert.ok((stuck += dt) < 2.5, 'never gives up on it');
    const sp = Math.min(42, Math.max(9.6, dist * 3)) * lurch(bob, 0.4);
    const a = d.step(dt, Math.hypot(v.x, v.z), 0.28 * Math.min(1, dist / 20));
    const wx = (dx / dist) * sp, wz = (dz / dist) * sp, e = 1 - Math.exp(-dt * 10);
    v.x += (wx * Math.cos(a) - wz * Math.sin(a) - v.x) * e;
    v.z += (wx * Math.sin(a) + wz * Math.cos(a) - v.z) * e;
    p.x += v.x * dt;
    p.z += v.z * dt;
    bob += Math.hypot(v.x, v.z) * dt * 0.26 * 0.75;
  }
  assert.ok(t < 8, `there in ${t.toFixed(1)} s`);
}
let pace = 0;
for (let i = 0; i < 1000; i++) pace += lurch((i / 1000) * Math.PI, 0.4) / 1000;
assert.ok(Math.abs(pace - 1) < 0.01, 'long steps, but no slower for it');

// ---------- a hand put out: on the wall or the rail, and where you see it land ----------
{
  const wall = { rect: [0, -1, 40, 1, 0.01] }, table = { rect: [0, 4, 12.5, 11.6, 3] };
  const tall = Math.tan((35 * Math.PI) / 180);
  const look = (x, z, yaw, pitch, y = 5.95) => ({ x, y, z, yaw, pitch, tall, wide: tall * 1.94 });
  const sees = (eye, b, name) => {
    assert.ok(b, `${name}: something to hold on to`);
    const [x, y, deep] = seenAt({ ...eye, pitch: eye.pitch - b.dip }, b.x, b.y, b.z);
    assert.ok(deep > 0 && Math.abs(x) < 0.9 && y > -0.8 && y < 0.3, `${name}: in the picture (${x.toFixed(2)}, ${y.toFixed(2)})`);
    return [x, y];
  };
  for (const side of [1, -1]) {
    let low = 0;
    for (const d of [1.1, 1.6, 2.9]) {
      const eye = look(0, d, 0, 0), b = brace(wall, eye, side);
      const [x] = sees(eye, b, `a wall ${d} ahead`);
      assert.ok(x * side > 0.25, 'on its own side, clear of the crosshair');
      assert.ok(Math.abs(nearest(wall, eye.x, eye.z).d - d) < 0.01 && Math.abs(b.z) < 0.02, 'on the wall, not in it');
      assert.ok(eye.y - b.y > low, 'the closer the wall, the higher the hand');
      low = eye.y - b.y;
    }
    sees(look(0, 1.6, 0, -0.35), brace(wall, look(0, 1.6, 0, -0.35), side), 'looking down a bit');
    for (const d of [1.1, 2.5]) for (const yaw of [1.2, 1.57]) {
      const eye = look(0, d, yaw * side, 0), b = brace(wall, eye, 1);
      assert.equal(b.side, side, 'the hand on that side');
      sees(eye, b, `a wall ${d} beside you`);
    }
    for (const [x, z, yaw, pitch] of [[0, 17.5, 0.3, 0], [0, 18.5, 1, -0.1], [3, 16.7, 0, 0], [16, 8, 1.2, 0]]) {
      const eye = look(x, z, yaw, pitch), b = brace(table, eye, side, 0.4);
      sees(eye, b, `the rail from ${x}, ${z}`);
      assert.ok(b.dip < 0.81, 'a look down, not a nosedive');
    }
  }
  assert.equal(brace(wall, look(0, 4.8, 1.4, 0), 1), null, 'too far off to the side: air');
}

// ---------- the body everybody sees: tips over its own shoes ----------
const man = () => ({ rotation: { x: 0, y: 0.7, z: 0, order: 'XYZ' }, position: { x: 5, y: 0, z: 5 } });
for (let t = 0; t < 60; t += 0.05) {
  const m = man();
  const z = reel(m, 4, t, { sole: 6.4, walk: 1 });
  assert.ok(Math.abs(z) < 0.2);
  // where the shoes are: straight down the leg from the hips
  const side = Math.sin(z) * 6.4;
  assert.ok(Math.hypot(m.position.x + Math.cos(0.7) * side - 5, m.position.z - Math.sin(0.7) * side - 5) < 1e-9, 'the shoes stay put');
}
const sober = man();
reel(sober, 0, 12, { sole: 6.4 });
assert.deepEqual([sober.rotation.z, sober.position.x, sober.position.z], [0, 5, 5]);

// ---------- the regulars, watching ----------
const watch = (k, at, secs = 4) => {
  const g = { on: 0, x: 0, y: 0 };
  for (let t = 0; t < secs; t += 1 / 60) {
    const y = g.y;
    gawp(g, k, 1 / 60, t, at);
    assert.ok(Math.abs(g.y - y) < 0.15 && Math.abs(g.y) < 1.3 && Math.abs(g.x) < 0.25, 'no necks broken');
  }
  return g;
};
assert.ok(watch(3, { off: 0.8, far: 2 }).y > 0.6, 'they look round at you');
assert.ok(watch(3, { off: 0.8 - 2 * Math.PI, far: 2 }).y > 0.6, '…the short way');
for (const [k, at] of [[0, { off: 0.8, far: 2 }], [3, { off: 0.8, far: 9 }], [3, { off: 3, far: 2 }]]) assert.deepEqual(watch(k, at), { on: 0, x: 0, y: 0 });

console.log('drunk: ok');
