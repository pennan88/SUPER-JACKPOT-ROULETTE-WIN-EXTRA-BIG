// Self-check for 🗺️ the casino floor plan: node scripts/check-floor.mjs [--map]
// Nothing on the floor stands in another thing or in an archway's way, the pit's roped off, and
// you can walk (and the waiter can) from your spot at the roulette table to every archway and
// from every archway to every other one, keeping clear of everything. --map draws it.
import assert from 'node:assert/strict';
import { HALL, DOOR_W, furnitureColliders, wallsideColliders, makeRouter, machines, slotStools, ROULETTE, VIP, ARCADE } from '../js/floorplan.js';

// the archways (main.js WINGS and VENUES): [id, x, z, out, 'hall' for a room built in the hall]
const ARCHES = [
  ['blackjack', -45, 60, 's'],
  ['pong', 22, 60, 's'],
  ['kitchen', 60, 60, 's'],
  ['rodeo', -100, 0, 'w'],
  ['slots', 100, -4, 'e'],
  ['derby', 100, -56, 'e'],
  ['arcade', ARCADE.at[0], ARCADE.at[1], ARCADE.out, 'hall'], // (a room built in the hall, on the carpet: no gap in the hall's wall)
  ['studio', -50, -66, 'n'],
  ['hotel', 26, -66, 'n'],
  ['heist', 74, -66, 'n'],
  ['parking', 100, 48, 'e'],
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
  const on = (o) => ARCHES.filter((a) => a[3] === o && !a[4]).map((a) => (o === 'n' || o === 's' ? a[1] : a[2]));
  run('x', HALL.z0, HALL.x0, HALL.x1, on('n'));
  run('x', HALL.z1, HALL.x0, HALL.x1, on('s'));
  run('z', HALL.x0, HALL.z0, HALL.z1, on('w'));
  run('z', HALL.x1, HALL.z0, HALL.z1, on('e'));
  // 🕹️ the arcade's own walls, standing in the hall (hall3d.js builds them round its box), its archway in the west one
  run('x', ARCADE.z0, ARCADE.x0, ARCADE.x1, []);
  run('x', ARCADE.z1, ARCADE.x0, ARCADE.x1, []);
  run('z', ARCADE.x0, ARCADE.z0, ARCADE.z1, [ARCADE.at[1]]);
  run('z', ARCADE.x1, ARCADE.z0, ARCADE.z1, []);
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

// ---------- 🕹️ the arcade's room stands clear of everything else on the floor ----------
for (let x = ARCADE.x0 - 1; x <= ARCADE.x1 + 1.01; x += 0.5) {
  for (let z = ARCADE.z0; z <= ARCADE.z1 + 1.01; z += 0.5) {
    assert.ok(gap({ x, z }, [...furniture, ...wallsideColliders()]) > 0, `the arcade's room is clear of the floor's furniture (${x.toFixed(1)}, ${z.toFixed(1)})`);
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
// 🍾 the VIP booth: room to stand in it, and a way there (you get walked there for bottle service)
const booth = { x: VIP.x, z: VIP.z };
assert.ok(gap(booth) > 1.1, 'room to stand in the VIP booth');
check(home, booth, 'you → the VIP booth');
check(booth, doorway(ARCHES[3], -10), 'the VIP booth → rodeo');
// (you're walked in past the approach spot, then straight in to the sofa: room for that last stretch)
const approach = { x: VIP.x + Math.sin((VIP.approach[0] * Math.PI) / 180) * VIP.approach[1], z: VIP.z + Math.cos((VIP.approach[0] * Math.PI) / 180) * VIP.approach[1] };
check(home, approach, 'you → the VIP booth (the way in)');
for (let t = 0; t <= 1; t += 0.05) {
  const q = { x: approach.x + (booth.x - approach.x) * t, z: approach.z + (booth.z - approach.z) * t };
  assert.ok(gap(q) > 1.1, `the last steps into the VIP booth are clear (${q.x.toFixed(1)}, ${q.z.toFixed(1)})`);
}
// …a dance floor in front of the sofa with nothing on it, and a way onto it from the end of the bar
// (where the bottle girls come out)
const face = (VIP.face * Math.PI) / 180;
const danceFloor = { x: VIP.x + Math.sin(face) * VIP.ahead, z: VIP.z + Math.cos(face) * VIP.ahead };
assert.ok(gap(danceFloor) > VIP.r, 'the dance floor is clear');
check({ x: -56, z: 49.5 }, danceFloor, 'the bar → the dance floor');
// …and from the sofa you see the dancers and the corner, never an archway: a room's first look costs
// a moment, and you're not to be sat staring at one (56°: half a wide screen's view, and a bit)
const seatAt = { x: VIP.x - Math.sin(face) * VIP.seat, z: VIP.z - Math.cos(face) * VIP.seat };
for (const [id, x, z, out] of ARCHES) {
  const [dx] = DIR[out];
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const cx = x + sx * (dx ? 2 : DOOR_W / 2 + 2);
      const cz = z + sz * (dx ? DOOR_W / 2 + 2 : 2);
      let off = Math.atan2(cx - seatAt.x, cz - seatAt.z) - face;
      off = Math.abs(Math.atan2(Math.sin(off), Math.cos(off)));
      assert.ok(off > (56 * Math.PI) / 180, `the ${id} archway is out of sight from the VIP sofa (${((off * 180) / Math.PI).toFixed(0)}°)`);
    }
  }
}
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
