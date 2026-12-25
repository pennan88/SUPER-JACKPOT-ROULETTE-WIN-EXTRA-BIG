// Self-check for 🗺️ the casino floor plan: node scripts/check-floor.mjs [--map]
// Nothing on the floor stands in another thing or in an archway's way, the pit's roped off, every
// room has its own stretch of wall and its own patch of ground behind it, and you can walk (and the
// waiter can) from your spot at the roulette table to every archway and from every archway to every
// other one, keeping clear of everything. The 🍾 VIP lounge is a room with walls and one way in.
// Up the avenue from the rotunda to the Strip, whatever stops you is something you can see.
// --map draws it.
import assert from 'node:assert/strict';
import {
  HALL, DOOR_W, DOORS, footprint, furnitureColliders, wallsideColliders, loungeWalls, makeRouter, machines, slotStools,
  ROULETTE, VIP, VIP_ROOM, VIP_SERVICE, CAGE, BAR, KEEP, HANGOUTS, BAR_SPOT, BY_HIGHTOP, SLOTS_SIDE, CAGE_SPOT,
  ATRIUM, ROTUNDA, ENTRANCE, TABLES, PALMS, ROUNDS, CHATS, chatSpots, barStools, atriumColumns, rotundaColumns,
  PIT, CRAPS, crapsCrew, crapsRail, goRound, pushOut, stepAside, FOUNTAIN, BODY, KIDNEY, PIT_TABLES, tableChairs, DOORMEN, LOUNGE, ATRIUM_COLUMN,
} from '../js/floorplan.js';

const DIR = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] };
// the archways you walk through (main.js WINGS and VENUES): [id, x, z, out]. (The secret room's is a
// bit of wall till you find it: it's in the wall, but nobody walks there)
const ARCHES = Object.entries(DOORS)
  .filter(([id]) => id !== 'secret')
  .map(([id, d]) => [id, d.at[0], d.at[1], d.out]);
// …and the VIP lounge's, in its own wall out on the carpet
const LOUNGE_DOOR = ['vip', VIP_ROOM.door[0], VIP_ROOM.door[1], 'w'];
const doorway = ([, x, z, out], into) => ({ x: x + DIR[out][0] * into, z: z + DIR[out][1] * into });
const doorOf = (id) => ARCHES.find((a) => a[0] === id);

// the hall's walls, with a gap at every archway and its marble pillars (hall3d.js, decor3d.js wallRun)
function walls() {
  const out = [];
  const T = 2;
  const run = (along, fixed, a, b, gaps) => {
    let u = a;
    for (const [c, w] of gaps.sort((p, q) => p[0] - q[0])) {
      const g0 = c - w / 2;
      if (g0 > u) out.push(along === 'x' ? { rect: [(u + g0) / 2, fixed, (g0 - u) / 2, T / 2, 0.01] } : { rect: [fixed, (u + g0) / 2, T / 2, (g0 - u) / 2, 0.01] });
      u = c + w / 2;
    }
    if (u < b) out.push(along === 'x' ? { rect: [(u + b) / 2, fixed, (b - u) / 2, T / 2, 0.01] } : { rect: [fixed, (u + b) / 2, T / 2, (b - u) / 2, 0.01] });
  };
  const on = (o) => ARCHES.filter((a) => a[3] === o).map((a) => [o === 'n' || o === 's' ? a[1] : a[2], DOOR_W]);
  run('x', HALL.z0, HALL.x0, HALL.x1, [...on('n'), [ENTRANCE.x, ENTRANCE.w]]);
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
  // 🍾 the VIP lounge's own walls, on the carpet
  out.push(...loungeWalls());
  return out;
}

const furniture = furnitureColliders();
const wallList = walls();
const all = [...wallList, ...wallsideColliders(), ...furniture];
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

// ---------- it's BIG ----------
// (it was 300 by 180, and it felt like it)
const area = (HALL.x1 - HALL.x0) * (HALL.z1 - HALL.z0);
assert.ok(area >= 4 * 300 * 180, `four times the floor it was, and more (${area})`);
const EYE_H = 14.8;
const metres = (units) => (units / EYE_H) * 1.65;
assert.ok(metres(ATRIUM.top + 8) >= 8 && metres(ATRIUM.top + 8) <= 10, `the atrium's 8 to 10 metres high (${metres(ATRIUM.top + 8).toFixed(1)})`);
assert.ok(ATRIUM.gallery.floor > HALL.top && ATRIUM.top - ATRIUM.gallery.floor > 20, 'the gallery stands on the ceiling below it, with room to stand up');
assert.ok(ROTUNDA.x - ROTUNDA.r > ATRIUM.x0 && ROTUNDA.x + ROTUNDA.r < ATRIUM.x1 && ROTUNDA.z - ROTUNDA.r > ATRIUM.z0 && ROTUNDA.z + ROTUNDA.r < ATRIUM.z1, 'the dome stands on the atrium');
// …and big never means empty: the widest open floor's the avenue in from the Strip
{
  const things = [...wallList, ...wallsideColliders(), ...furniture];
  let widest = 0;
  let where = null;
  for (let x = HALL.x0 + 4; x < HALL.x1; x += 4)
    for (let z = HALL.z0 + 4; z < HALL.z1; z += 4) {
      const g = gap({ x, z }, things);
      if (g > widest) [widest, where] = [g, [x, z]];
    }
  assert.ok(widest < 32, `no deserts (${widest.toFixed(0)} from anything at ${where})`);
}

// ---------- every room has its own stretch of wall, and its own ground behind it ----------
// (the archways' pillars stand DOOR_W / 2 + 2.2 out from the middle; the portal's a good 32 wide)
const EDGE = DOOR_W / 2 + 2.2;
const along = ([, x, z, o]) => (o === 'n' || o === 's' ? x : z);
const wallEnds = { n: [HALL.x0, HALL.x1], s: [HALL.x0, HALL.x1], w: [HALL.z0, HALL.z1], e: [HALL.z0, HALL.z1] };
for (const o of ['n', 's', 'e', 'w']) {
  const list = ARCHES.filter((a) => a[3] === o).sort((p, q) => along(p) - along(q));
  const [lo, hi] = wallEnds[o];
  list.forEach((a, i) => {
    // a proper bit of wall either side (three metres and more), and never jammed into a corner
    if (i > 0) assert.ok(along(a) - along(list[i - 1]) - 2 * EDGE >= 26, `${list[i - 1][0]} and ${a[0]} have wall between them (${(along(a) - along(list[i - 1]) - 2 * EDGE).toFixed(1)})`);
    assert.ok(along(a) - EDGE - lo >= 22 && hi - along(a) - EDGE >= 22, `${a[0]}'s archway isn't in a corner`);
  });
}
// …and a room's archway is never round the corner from another's, close enough to share it
for (const a of ARCHES) {
  for (const b of ARCHES) {
    if (a === b || a[3] === b[3]) continue;
    assert.ok(Math.hypot(a[1] - b[1], a[2] - b[2]) > 50, `${a[0]} and ${b[0]} aren't round a corner from each other`);
  }
}
// the cage and the bar stand on wall of their own too, clear of every archway
for (const a of ARCHES) {
  if (a[3] === 'n') assert.ok(Math.abs(a[1] - CAGE.x) - CAGE.w / 2 - EDGE >= 12, `the cage stands clear of ${a[0]}'s archway`);
  if (a[3] === 'n') assert.ok(Math.abs(a[1] - ENTRANCE.x) - ENTRANCE.w / 2 - EDGE >= 26, `the way in off the Strip stands clear of ${a[0]}'s archway`);
}
assert.ok(CAGE.x - CAGE.w / 2 - ENTRANCE.x - ENTRANCE.w / 2 >= 12, 'the cage stands clear of the doors');
// the bar's an island: you can walk right round it, stools and all
for (const [x, z] of [[BAR.x0 - 8, BAR.z], [BAR.x1 + 8, BAR.z], [0, BAR.z - 22], [0, BAR.z + 22]]) assert.ok(gap({ x, z }) > 1.7, `a way round the bar at (${x}, ${z})`);
assert.ok(barStools().length >= 12, 'somewhere to sit at it');

// ⛲ the fountain: on the avenue in from the Strip, and you go round it, never through it
{
  const { x, z, r, stone } = FOUNTAIN;
  assert.ok(gap({ x, z }) < 0, 'nobody wades through the fountain');
  let from = null;
  for (let i = 0; i <= 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const p = { x: x + Math.cos(a) * (r + 5), z: z + Math.sin(a) * (r + 5) };
    assert.ok(gap(p) > 3, `room to stand by the fountain at (${p.x.toFixed(1)}, ${p.z.toFixed(1)}): ${gap(p).toFixed(1)}`);
    if (from) assert.ok(router.seen(from, p), 'and to walk all the way round it');
    from = p;
  }
  assert.ok(gap({ x, z }, [...furniture, ...wallList].filter((c) => c.circle?.[0] !== x || c.circle?.[1] !== z)) > stone, 'nothing stands on its polished stone');
}
// 👻 nothing on the avenue you can't see: from the poker table under the dome to the Strip's doors,
// wherever something stops you there's a thing drawn there (hall3d.js, atrium3d.js, decor3d.js: as wide
// as it is at the foot), and you don't walk through any of those either
{
  const [x0, x1, z0, z1] = [-40, 40, HALL.z0 + 1, -34];
  const seen = [];
  const round = (what, x, z, r) => seen.push([what, x, z, r, r, r]);
  const square = (what, x, z, hw, hd = hw) => seen.push([what, x, z, hw, hd, 0]);
  round('the fountain', FOUNTAIN.x, FOUNTAIN.z, FOUNTAIN.r);
  for (const [x, z] of rotundaColumns()) round('a column', x, z, ROTUNDA.column + 1.3);
  for (const [x, z] of atriumColumns()) square('a square column', x, z, ATRIUM_COLUMN + 0.6);
  for (const [x, z] of PALMS) round('a palm', x, z, 2.4);
  for (const [x, z] of LOUNGE) round('a high-top and its stools', x, z, 5);
  for (const [x, z] of [...DOORMEN, ...CHATS.flatMap(chatSpots)]) round('somebody', x, z, 1.5);
  for (const t of PIT_TABLES) {
    square('a pit table', t.x + (t.dir[0] * KIDNEY.d) / 2, t.z + (t.dir[1] * KIDNEY.d) / 2, (t.dir[0] ? KIDNEY.d : KIDNEY.w) / 2 + 0.6, (t.dir[0] ? KIDNEY.w : KIDNEY.d) / 2 + 0.6);
    for (const [x, z] of tableChairs(t)) round('its chair', x, z, 1.7);
  }
  for (const [x, z] of PIT.columns) square("the pit's corner", x, z, PIT.column + 0.3);
  // (a rope's posts and its velvet)
  for (const [[ax, az], [bx, bz]] of PIT.ropes) for (let i = 0; i <= 20; i++) round('a rope', ax + ((bx - ax) * i) / 20, az + ((bz - az) * i) / 20, 0.5);
  for (const at of CRAPS.at) {
    square('a craps table', ...at, CRAPS.w / 2, CRAPS.d / 2);
    for (const [x, z] of [...crapsCrew(at), ...crapsRail(at)]) round('somebody at the craps', x, z, 1.5);
  }
  square('the glass', ENTRANCE.x, HALL.z0, ENTRANCE.w / 2, 1);
  square('the wall', 0, HALL.z0, HALL.x1, 1);
  const nearest = (p) => {
    let best = [Infinity, null];
    for (const [what, x, z, hw, hd, r] of seen) {
      const d = Math.hypot(Math.max(Math.abs(p.x - x) - hw + r, 0), Math.max(Math.abs(p.z - z) - hd + r, 0)) - r;
      if (d < best[0]) best = [d, what];
    }
    return best;
  };
  // everywhere you can get to on foot, from the middle of it
  const C = 0.5;
  const nx = Math.round((x1 - x0) / C) + 1;
  const nz = Math.round((z1 - z0) / C) + 1;
  const spot = (k) => ({ x: x0 + (k % nx) * C, z: z0 + Math.floor(k / nx) * C });
  const free = Uint8Array.from({ length: nx * nz }, (_, k) => gap(spot(k)) >= BODY - 1e-6);
  const been = new Uint8Array(nx * nz);
  const start = Math.round((-52 - z0) / C) * nx + Math.round(-x0 / C);
  assert.ok(free[start], 'room to stand between the poker table and the fountain');
  const stack = [start];
  been[start] = 1;
  while (stack.length) {
    const k = stack.pop();
    const i = k % nx;
    const p = spot(k);
    const [off, what] = nearest(p);
    assert.ok(off > BODY - 0.9, `you don't walk through ${what} at (${p.x}, ${p.z})`);
    for (const [di, q] of [[-1, k - 1], [1, k + 1], [0, k - nx], [0, k + nx]]) {
      if (i + di < 0 || i + di >= nx || q < 0 || q >= nx * nz || been[q]) continue;
      // (an arm's length: any further off and you've been stopped by nothing)
      if (!free[q]) assert.ok(off < BODY + 1.4, `something you can't see is in the way at (${p.x}, ${p.z}): the nearest thing there is ${what}, ${off.toFixed(1)} off`);
      else (been[q] = 1), stack.push(q);
    }
  }
  assert.ok(been[Math.round((HALL.z0 + 4 - z0) / C) * nx + Math.round(-x0 / C)], 'up the avenue, round the fountain, to the doors');
}
// 👗 the boutique's place: ten metres by eight, a few steps from the doors
{
  const [x0, z0, x1, z1] = footprint(DOORS.style);
  assert.ok(x1 - x0 >= 90 && z1 - z0 >= 70, 'the boutique has the room it was promised');
  assert.ok(Math.hypot(DOORS.style.at[0] - ENTRANCE.x, DOORS.style.at[1] - HALL.z0) < 150, "…and it's near the way in");
}
// rooms behind the walls: each one wholly outside the hall, behind its own wall, and none of them
// overlapping another (their walls would show through each other's)
const rooms = Object.entries(DOORS).map(([id, d]) => [id, footprint(d), d.out]);
for (const [id, [x0, z0, x1, z1], o] of rooms) {
  const out = { n: z1 <= HALL.z0 + 0.01, s: z0 >= HALL.z1 - 0.01, e: x0 >= HALL.x1 - 0.01, w: x1 <= HALL.x0 + 0.01 }[o];
  assert.ok(out, `${id}'s room is behind the hall's wall`);
}
for (let i = 0; i < rooms.length; i++) {
  for (let j = i + 1; j < rooms.length; j++) {
    const [a, A] = rooms[i];
    const [b, B] = rooms[j];
    const apart = A[2] <= B[0] + 0.5 || B[2] <= A[0] + 0.5 || A[3] <= B[1] + 0.5 || B[3] <= A[1] + 0.5;
    assert.ok(apart, `${a} and ${b} don't overlap behind the walls`);
  }
}
// a proper kitchen, not a cupboard: 4 m across and more, as deep
{
  const [x0, z0, x1, z1] = footprint(DOORS.kitchen);
  assert.ok(x1 - x0 >= 36 && z1 - z0 >= 36, 'the kitchen is a real room');
}
// the pilasters and sconces keep off what stands against the walls
for (const [o, list] of Object.entries(KEEP)) for (const [a, b] of list) assert.ok(b > a, `KEEP.${o} runs the right way`);

// ---------- nothing in an archway's way ----------
for (const a of [...ARCHES, LOUNGE_DOOR]) {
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
for (const m of machines()) assert.ok(gap(m, wallList) > 2.5, `machine at (${m.x.toFixed(1)}, ${m.z.toFixed(1)}) clear of the walls`);
for (const [x, z] of slotStools()) assert.ok(gap({ x, z }, wallList) > 2, `stool at (${x.toFixed(1)}, ${z.toFixed(1)}) clear of the walls`);
assert.ok(machines().length >= 250, 'a proper slot floor');
assert.ok(TABLES.length >= 16, 'and proper pits');
for (const [x, z] of PALMS) assert.ok(gap({ x, z }, [...furniture, ...wallList]) > 2, `the palm at (${x}, ${z}) has room for its pot`);
// nothing stands in anything else: the columns, the stools, the people stood about
{
  const own = (list, r, what) => list.forEach(([x, z]) => {
    const rest = all.filter((c) => !(c.circle ? Math.hypot(c.circle[0] - x, c.circle[1] - z) < 0.01 : Math.hypot(c.rect[0] - x, c.rect[1] - z) < 0.01));
    assert.ok(gap({ x, z }, rest) > r, `${what} at (${x.toFixed(1)}, ${z.toFixed(1)}) stands clear (${gap({ x, z }, rest).toFixed(1)})`);
  });
  own(atriumColumns(), 4, 'the column');
  own(rotundaColumns(), 4, 'the rotunda column');
  own(CHATS.flatMap((g) => chatSpots(g)), 1.7, 'the guest');
}
// 🚶 the guests on their rounds never walk into anything (and have room to step round you)
for (const round of ROUNDS) {
  round.forEach((a, i) => {
    const b = round[(i + 1) % round.length];
    const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]));
    for (let k = 0; k <= n; k++) {
      const p = { x: a[0] + ((b[0] - a[0]) * k) / n, z: a[1] + ((b[1] - a[1]) * k) / n };
      assert.ok(gap(p) > 2.5, `a round is clear at (${p.x.toFixed(1)}, ${p.z.toFixed(1)}): ${gap(p).toFixed(1)}`);
    }
  });
}
// (and none of it in the VIP lounge)
const inLounge = (x, z) => x > VIP_ROOM.x0 && x < VIP_ROOM.x1 && z > VIP_ROOM.z0 && z < VIP_ROOM.z1;
for (const m of machines()) assert.ok(!inLounge(m.x, m.z), 'no slot machines in the VIP lounge');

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
let farthest = 0;
for (const a of ARCHES) {
  farthest = Math.max(farthest, check(home, doorway(a, -10), `you → ${a[0]}`));
  longest = Math.max(longest, farthest);
  check(doorway(a, -10), home, `${a[0]} → you`);
  for (const b of ARCHES) if (a !== b) longest = Math.max(longest, check(doorway(a, -10), doorway(b, -10), `${a[0]} → ${b[0]}`));
}
// where people hang about and stroll to (others3d.js, dave.js, girlfriend.js): clear floor, and a way there
for (const [x, z, lx, lz] of HANGOUTS) {
  assert.ok(gap({ x, z }) > 2, `a regular can stand at (${x}, ${z})`);
  assert.ok(Math.hypot(lx - x, lz - z) > 4, 'they stand back from what they look at');
  check(home, { x, z }, `you → the hangout at (${x}, ${z})`);
}
for (const [x, z] of [BAR_SPOT, BY_HIGHTOP, SLOTS_SIDE, CAGE_SPOT]) {
  assert.ok(gap({ x, z }) > 2, `somebody can wait at (${x}, ${z})`);
  check(home, { x, z }, `you → (${x}, ${z})`);
}
// the waiter, out of the kitchen door (just inside it) and back
const kitchenDoor = doorway(doorOf('kitchen'), 4);
check(kitchenDoor, home, 'waiter → you');
check(home, kitchenDoor, 'you → kitchen door');

// ---------- 🍾 the VIP lounge ----------
// a room: walls all round, and the only way in is its archway (from outside, the router takes you in
// through it: it never finds a gap anywhere else)
const booth = { x: VIP.x, z: VIP.z };
assert.ok(inLounge(booth.x, booth.z), 'the booth is in the lounge');
assert.ok(VIP_ROOM.x1 - VIP_ROOM.x0 >= 54 && VIP_ROOM.z1 - VIP_ROOM.z0 >= 50, 'the lounge is a proper size (6 m by 5.5 m and more)');
{
  const route = router.route(home, booth);
  const at = (p) => Math.abs(p.x - VIP_ROOM.x1) < 1e-6;
  // where the way in crosses the lounge's east wall: through the archway, nowhere else
  let prev = home;
  for (const p of route) {
    if ((prev.x - VIP_ROOM.x1) * (p.x - VIP_ROOM.x1) < 0 || at(p)) {
      const t = (VIP_ROOM.x1 - prev.x) / (p.x - prev.x || 1e-9);
      const z = prev.z + (p.z - prev.z) * t;
      assert.ok(Math.abs(z - VIP_ROOM.door[1]) < DOOR_W / 2, `in through the lounge's archway (crossing at z ${z.toFixed(1)})`);
    }
    prev = p;
  }
}
assert.ok(gap(booth) > 1.1, 'room to stand in the VIP booth');
check(home, booth, 'you → the VIP booth');
check(booth, doorway(doorOf('rodeo'), -10), 'the VIP booth → rodeo');
check(doorway(doorOf('rodeo'), -3.5), booth, 'Dave, from the bull ring → the booth');
check(kitchenDoor, booth, 'waiter → the VIP booth');
for (const a of ARCHES) longest = Math.max(longest, check(doorway(a, -10), booth, `${a[0]} → the VIP booth`));
// (you're walked in past the approach spot, then straight in to the sofa: room for that last stretch)
const approach = { x: VIP.x + Math.sin((VIP.approach[0] * Math.PI) / 180) * VIP.approach[1], z: VIP.z + Math.cos((VIP.approach[0] * Math.PI) / 180) * VIP.approach[1] };
check(home, approach, 'you → the VIP booth (the way in)');
for (let t = 0; t <= 1; t += 0.05) {
  const q = { x: approach.x + (booth.x - approach.x) * t, z: approach.z + (booth.z - approach.z) * t };
  assert.ok(gap(q) > 1.1, `the last steps into the VIP booth are clear (${q.x.toFixed(1)}, ${q.z.toFixed(1)})`);
}
// …a dance floor in front of the sofa with nothing on it, and a way onto it from behind the lounge's
// bar (where the bottle girls come out)
const face = (VIP.face * Math.PI) / 180;
const danceFloor = { x: VIP.x + Math.sin(face) * VIP.ahead, z: VIP.z + Math.cos(face) * VIP.ahead };
assert.ok(inLounge(danceFloor.x, danceFloor.z), 'the dance floor is in the lounge');
assert.ok(gap(danceFloor) > VIP.r, 'the dance floor is clear');
const [ox, oz] = VIP_SERVICE.out;
const [ex, ez] = VIP_SERVICE.end;
assert.ok(gap({ x: ex, z: ez }) > 1, 'room at the end of the lounge bar');
check({ x: ox, z: oz }, danceFloor, 'the lounge bar → the dance floor');
// …and from the sofa you see the dancers and the lounge, never a room's archway: a room's first look
// costs a moment, and you're not to be sat staring at one (56°: half a wide screen's view, and a
// bit). The lounge's walls hide the rest of the casino; only what's through its archway shows
const seatAt = { x: VIP.x - Math.sin(face) * VIP.seat, z: VIP.z - Math.cos(face) * VIP.seat };
const throughDoor = (p) => {
  const t = (VIP_ROOM.x1 - seatAt.x) / (p.x - seatAt.x);
  if (!(t > 0 && t < 1)) return false;
  const z = seatAt.z + (p.z - seatAt.z) * t;
  return Math.abs(z - VIP_ROOM.door[1]) < DOOR_W / 2;
};
let seen = 0;
for (const [id, x, z, out] of ARCHES) {
  const [dx] = DIR[out];
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const c = { x: x + sx * (dx ? 2 : DOOR_W / 2 + 2), z: z + sz * (dx ? DOOR_W / 2 + 2 : 2) };
      if (!throughDoor(c)) continue;
      seen++;
      let off = Math.atan2(c.x - seatAt.x, c.z - seatAt.z) - face;
      off = Math.abs(Math.atan2(Math.sin(off), Math.cos(off)));
      assert.ok(off > (56 * Math.PI) / 180, `the ${id} archway is out of sight from the VIP sofa (${((off * 180) / Math.PI).toFixed(0)}°)`);
    }
  }
}
// (the lounge's own archway is off to the side, not ahead of you)
{
  const [dx, dz] = [VIP_ROOM.door[0] - seatAt.x, VIP_ROOM.door[1] - seatAt.z];
  let off = Math.atan2(dx, dz) - face;
  off = Math.abs(Math.atan2(Math.sin(off), Math.cos(off)));
  assert.ok(off > (56 * Math.PI) / 180, 'the lounge archway is off to the side from the sofa');
}
// (fpcontrols.js: you run at 42 a second. From your seat to any room: fifteen seconds at the most)
const RUN = 42;
assert.ok(farthest / RUN <= 15, `from the table to any room in fifteen seconds (${(farthest / RUN).toFixed(1)})`);
assert.ok(longest < 900, `no silly detours (${longest.toFixed(0)})`);

// ---------- 🧍 two of you on the one spot ----------
// (others3d.js: a friend stood where you are is drawn beside you. Never in you, never in a chair or
// over the felt, and never hopping about: their own browser says where they are twice a second)
{
  const things = furnitureColliders();
  let about = things; // (or nothing at all: out on the bare carpet)
  const clear = (q) => pushOut(pushOut(q, about), about);
  const me = { x: 0, z: 17.2 }; // (wheel.js: where everybody starts)
  /** They walk (place(t): { x, z, yaw }), you walk (mine(t)), for so long: how near do they get, how fast do they go? */
  const walk = (place, mine, secs, dt = 1 / 60) => {
    let held = null, at = null, said = null, near = Infinity, hops = 0, top = 0, last = null;
    for (let t = 0; t < secs; t += dt) {
      const you = mine(t);
      if (!said || Math.floor(t * 2) !== Math.floor((t - dt) * 2)) said = place(t);
      const to = { x: said.x + Math.sin(said.yaw) * 1.26, z: said.z + Math.cos(said.yaw) * 1.26 };
      const was = held;
      held = stepAside(to, you, said.yaw, held, clear);
      if (!was !== !held) hops++; // (in your way, or out of it again)
      if (!at) at = { ...to };
      else for (const k of ['x', 'z']) at[k] += (to[k] - at[k]) * (1 - Math.exp(-dt * 5));
      goRound(at, you, to, dt);
      near = Math.min(near, Math.hypot(at.x - you.x, at.z - you.z));
      if (last) top = Math.max(top, Math.hypot(at.x - last.x, at.z - last.z) / dt);
      last = { ...at };
    }
    return { at, near, hops, top };
  };
  const still = () => me;
  const both = walk(() => ({ x: 0, z: 17.2, yaw: 0 }), still, 3);
  assert.ok(both.near > 5 && both.hops === 1, 'stood where you are: beside you, and they stay there');
  assert.ok(both.at.x > 5 && both.at.z > 16.6, `to your right, off the felt (${both.at.x.toFixed(1)}, ${both.at.z.toFixed(1)})`);
  for (const [x, z] of ROULETTE.chairs) assert.ok(Math.hypot(both.at.x - x, both.at.z - z) > 2.9, 'and not in a chair');
  // looking about: they don't swing round you with it
  const looks = walk((t) => ({ x: 0, z: 17.2, yaw: Math.sin(t) * 2.5 }), still, 12);
  assert.ok(looks.hops === 1 && looks.near > 5 && looks.top < 12, `looking about (${looks.top.toFixed(1)})`);
  // right at the limit, a hair in and out of it
  const edge = walk((t) => ({ x: 30 + 6.7 + 0.3 * Math.sin(t * 9), z: 60, yaw: 0 }), () => ({ x: 30, z: 60 }), 10);
  assert.ok(edge.hops <= 1, `at the edge of it (${edge.hops})`);
  // slowly past and through you, every way, at the table and out on the floor; and you through them
  for (const spot of [me, { x: 30, z: 60 }]) {
    about = spot === me ? things : [];
    for (let i = 0; i < 16; i++)
      for (const off of [-4, -1, 0, 0.01, 2, 5]) {
        const a = (i / 16) * Math.PI * 2, v = 8;
        const on = (t) => ({ x: spot.x - Math.sin(a) * (v * t - 24) + Math.cos(a) * off, z: spot.z - Math.cos(a) * (v * t - 24) - Math.sin(a) * off, yaw: a });
        // (nobody walks through the table itself: the ones that would only have to stay out of you)
        let free = true;
        for (let t = 0; t < 6; t += 0.1) {
          const p = on(t), q = clear({ x: p.x, z: p.z });
          if (Math.hypot(q.x - p.x, q.z - p.z) > 0.01) free = false;
        }
        for (const [who, w] of [['them through you', walk(on, () => spot, 6)], ['you through them', walk(() => ({ ...spot, yaw: 1 }), on, 6)]])
          assert.ok(w.near > 5 && w.hops <= 2 && (!free || w.top < 75), `${who} (${i}, ${off}): ${JSON.stringify(w)}`);
      }
  }
}

// ---------- the map ----------
if (process.argv.includes('--map')) {
  const rows = [];
  for (let z = HALL.z0; z < HALL.z1; z += 5) {
    let row = '';
    for (let x = HALL.x0; x < HALL.x1; x += 2.5) {
      const p = { x, z };
      const g = gap(p);
      row += Math.hypot(x - home.x, z - home.z) < 1.5 ? '@' : Math.hypot(x - booth.x, z - booth.z) < 1.5 ? 'V' : g < 0 ? '#' : g < 1.7 ? '+' : ' ';
    }
    rows.push(row);
  }
  console.log(rows.join('\n'));
}

console.log(`floor plan ok: ${area} square units, ${machines().length} machines, ${TABLES.length} tables, ${furniture.length} things in the way, ${ARCHES.length} archways each on its own stretch of wall, every one reachable (longest walk ${longest.toFixed(0)}, from your seat ${(farthest / RUN).toFixed(1)} s at a run), the VIP lounge walled in (${seen} archway corners glimpsed through its door, all off to the side)`);
