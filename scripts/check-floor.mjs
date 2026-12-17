// Self-check for 🗺️ the casino floor plan: node scripts/check-floor.mjs [--map]
// Nothing on the floor stands in another thing or in an archway's way, the pit's roped off, and
// you can walk (and the waiter can) from your spot at the roulette table to every archway and
// from every archway to every other one, keeping clear of everything. --map draws it.
import assert from 'node:assert/strict';
import { HALL, DOOR_W, furnitureColliders, wallsideColliders, makeRouter, machines, slotStools, ROULETTE } from '../js/floorplan.js';

// the archways (main.js WINGS and VENUES): [id, x, z, out]
const ARCHES = [
  ['blackjack', -45, 60, 's'],
  ['pong', 22, 60, 's'],
  ['kitchen', 60, 60, 's'],
  ['rodeo', -100, 0, 'w'],
  ['slots', 100, -4, 'e'],
  ['studio', -50, -66, 'n'],
  ['hotel', 26, -66, 'n'],
  ['heist', 74, -66, 'n'],
];
const DIR = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] };
const doorway = ([, x, z, out], into) => ({ x: x + DIR[out][0] * into, z: z + DIR[out][1] * into });

// the hall's walls, with a gap at every archway and its marble pillars (hall3d.js, decor3d.js wallRun)
function walls() {
  const out = [];
  const T = 2;
  const run = (along, fixed, a, b, gaps) => {
    let u = a;
    for (const c of gaps.sort((p, q) => p - q)) {
      const g0 = c - DOOR_W / 2;
      if (g0 > u) out.push(along === 'x' ? { rect: [(u + g0) / 2, fixed, (g0 - u) / 2, T / 2, 0.01] } : { rect: [fixed, (u + g0) / 2, T / 2, (g0 - u) / 2, 0.01] });
      u = c + DOOR_W / 2;
    }
    if (u < b) out.push(along === 'x' ? { rect: [(u + b) / 2, fixed, (b - u) / 2, T / 2, 0.01] } : { rect: [fixed, (u + b) / 2, T / 2, (b - u) / 2, 0.01] });
  };
  const on = (o) => ARCHES.filter((a) => a[3] === o).map((a) => (o === 'n' || o === 's' ? a[1] : a[2]));
  run('x', HALL.z0, HALL.x0, HALL.x1, on('n'));
  run('x', HALL.z1, HALL.x0, HALL.x1, on('s'));
  run('z', HALL.x0, HALL.z0, HALL.z1, on('w'));
  run('z', HALL.x1, HALL.z0, HALL.z1, on('e'));
  for (const [, x, z, o] of ARCHES) {
    const [dx] = DIR[o];
    for (const s of [-1, 1]) {
      const p = s * (DOOR_W / 2 + 1.1);
      out.push({ rect: [dx ? x : x + p, dx ? z + p : z, dx ? (T + 2.4) / 2 : 1.1, dx ? 1.1 : (T + 2.4) / 2, 0.01] });
    }
  }
  return out;
}

const furniture = furnitureColliders();
const all = [...walls(), ...wallsideColliders(), ...furniture];
const router = makeRouter(all, HALL);

// how far p is from the nearest thing in the way (negative: inside it)
function gap(p, list = all) {
  let best = Infinity;
  for (const c of list) {
    let d;
    if (c.circle) d = Math.hypot(p.x - c.circle[0], p.z - c.circle[1]) - c.circle[2];
    else {
      const [cx, cz, hw, hd, cr = 0] = c.rect;
      d = Math.hypot(Math.max(Math.abs(p.x - cx) - (hw - cr), 0), Math.max(Math.abs(p.z - cz) - (hd - cr), 0)) - cr;
    }
    best = Math.min(best, d);
  }
  return best;
}

// ---------- nothing in an archway's way ----------
for (const a of ARCHES) {
  for (let into = -1; into >= -14; into -= 1) {
    for (let s = -DOOR_W / 2 + 1.5; s <= DOOR_W / 2 - 1.5; s += 1) {
      const d = doorway(a, into);
      const [dx, dz] = DIR[a[3]];
      const p = { x: d.x + -dz * s, z: d.z + dx * s };
      assert.ok(gap(p, [...furniture, ...wallsideColliders()]) > 0.5, `the way into ${a[0]} is clear (${p.x.toFixed(1)}, ${p.z.toFixed(1)})`);
    }
  }
}

// ---------- the machines and stools stand inside the hall, clear of the walls ----------
const wallList = walls();
for (const m of machines()) assert.ok(gap(m, wallList) > 2.5, `machine at (${m.x.toFixed(1)}, ${m.z.toFixed(1)}) clear of the walls`);
for (const [x, z] of slotStools()) assert.ok(gap({ x, z }, wallList) > 2, `stool at (${x.toFixed(1)}, ${z.toFixed(1)}) clear of the walls`);
assert.ok(machines().length >= 30, 'a proper slot floor');

// ---------- your spot at the table is free, and the pit's roped off ----------
const home = { x: 0, z: 17.2 };
assert.ok(gap(home) > 1.1, 'room to stand at the roulette table');
for (const [x, z] of ROULETTE.chairs) assert.ok(Math.hypot(x - home.x, z - home.z) > 4, 'the chairs leave you your spot');
const pitInside = { x: 0, z: -14 }; // between the podium and the croupier
// (no way in: the router gives up and just points you straight at it, through the ropes)
const r0 = router.route(home, pitInside);
assert.ok(r0.length === 1 && !router.seen(home, pitInside), 'the pit is roped off');
const walked = (route, from) => {
  let prev = from;
  let len = 0;
  for (const p of route) {
    len += Math.hypot(p.x - prev.x, p.z - prev.z);
    prev = p;
  }
  return len;
};

// ---------- every archway reachable, from your spot and from every other archway ----------
// (the route's every leg checked against the real colliders: at least your width clear of them)
function check(from, to, label) {
  const route = router.route(from, to);
  assert.ok(route.length > 0, `${label}: a way`);
  let prev = from;
  for (const p of route) {
    const n = Math.max(1, Math.ceil(Math.hypot(p.x - prev.x, p.z - prev.z) / 0.5));
    for (let i = 1; i < n; i++) {
      const q = { x: prev.x + ((p.x - prev.x) * i) / n, z: prev.z + ((p.z - prev.z) * i) / n };
      // (the ends may be in an archway or right by a table: the middle has to be clear)
      const g = gap(q);
      assert.ok(g > 1.1, `${label}: clear at (${q.x.toFixed(1)}, ${q.z.toFixed(1)}), ${g.toFixed(2)} from something`);
    }
    prev = p;
  }
  const last = route[route.length - 1];
  assert.ok(Math.hypot(last.x - to.x, last.z - to.z) < 0.01, `${label}: ends where it should`);
  return walked(route, from);
}
let longest = 0;
for (const a of ARCHES) {
  longest = Math.max(longest, check(home, doorway(a, -10), `you → ${a[0]}`));
  check(doorway(a, -10), home, `${a[0]} → you`);
  for (const b of ARCHES) if (a !== b) longest = Math.max(longest, check(doorway(a, -10), doorway(b, -10), `${a[0]} → ${b[0]}`));
}
// the waiter, out of the kitchen door (just inside it) and back
const kitchenDoor = doorway(ARCHES[2], 4);
check(kitchenDoor, home, 'waiter → you');
check(home, kitchenDoor, 'you → kitchen door');
assert.ok(longest < 420, 'no silly detours');

// ---------- the map ----------
if (process.argv.includes('--map')) {
  const rows = [];
  for (let z = HALL.z0; z < HALL.z1; z += 2.5) {
    let row = '';
    for (let x = HALL.x0; x < HALL.x1; x += 1.25) {
      const p = { x, z };
      const g = gap(p);
      row += Math.hypot(x - home.x, z - home.z) < 1.5 ? '@' : g < 0 ? '#' : g < 1.7 ? '+' : ' ';
    }
    rows.push(row);
  }
  console.log(rows.join('\n'));
}

console.log(`floor plan ok: ${machines().length} machines, ${furniture.length} things in the way, every archway reachable (longest walk ${longest.toFixed(0)})`);
