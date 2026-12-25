// Self-check for 🚶 getting out of a room: node scripts/check-walks.mjs [--map]
// Walks you, with the casino's own first-person legs (fpcontrols.js), from every spot you can stand
// on in the beer pong room out to the hall, round the table, Dave, the bench and the bar stools, at
// a fast frame rate and a slow one. Then leans on everything in there from every side: nobody ends
// up in a wall, or on the wrong side of one. And a walk your keys can't stop always gets you there.
// Out in the hall: from your table to the fountain, up the avenue to the Strip and back, and out from
// between any table and its chairs, wherever in there you've been put.
// --map draws the room, and how long it takes to get out from where.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { HALL, DOOR_W, DOORS, BODY, footprint, spotIn, furnitureColliders, wallsideColliders, makeRouter, makeWayOut, FOUNTAIN, KIDNEY, TABLES } from '../js/floorplan.js';
import { IN_THE_WAY } from '../js/pong-math.js';

// three.js comes off a CDN in the browser: here, just the bits your legs use
const THREE = `
export class Vector3 {
  constructor(x = 0, y = 0, z = 0) { this.set(x, y, z); }
  set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
  clone() { return new Vector3(this.x, this.y, this.z); }
  copy(v) { return this.set(v.x, v.y, v.z); }
  length() { return Math.hypot(this.x, this.y, this.z); }
  lerp(v, k) { return this.set(this.x + (v.x - this.x) * k, this.y + (v.y - this.y) * k, this.z + (v.z - this.z) * k); }
}
export class Vector2 { constructor(x = 0, y = 0) { this.x = x; this.y = y; } }
`;
// (and there's no screen in here: nothing to aim at, no card to read)
const FAKE = {
  three: THREE,
  './world.js': 'export const canvasRect = () => ({ left: 0, top: 0, width: 1, height: 1 });',
  './paper3d.js': 'export const aimAt = () => {}, aimTag = () => {}, tentCard = () => {};',
};
registerHooks({
  resolve: (what, ctx, next) => (FAKE[what] ? { url: 'data:text/javascript,' + encodeURIComponent(FAKE[what]), shortCircuit: true } : next(what, ctx)),
});
const { FirstPerson } = await import('../js/fpcontrols.js');
const { Vector2, Vector3 } = await import('three');

// ---------- the room, as the casino puts it together ----------
const door = DOORS.pong;
const S = 14.8 / door.eye; // hall units to one of the room's
const DIR = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] }[door.out];
const [X0, Z0, X1, Z1] = footprint(door);
const box = (ax, az, bx, bz, r = 0.01) => ({ rect: [(ax + bx) / 2, (az + bz) / 2, Math.abs(bx - ax) / 2, Math.abs(bz - az) / 2, r] });
// (the room's things, as world.js roomColliders puts them in the hall)
const things = IN_THE_WAY.map((c) => {
  if (c.circle) return { circle: [...spotIn(door, c.circle[0], c.circle[1]), c.circle[2] * S] };
  return box(...spotIn(door, c.rect[0], c.rect[1]), ...spotIn(door, c.rect[2], c.rect[3]));
});
// (its walls, the hall's with the archway in it, its pillars and the portal's plinths: hall3d.js. The
// room runs off the south wall)
assert.equal(door.out, 's', 'the walls below are for a room off the south wall');
const [ax, az] = door.at;
const walls = [
  box(X0, Z1 - 1, X1, Z1 + 1),
  box(X0 - 1, Z0, X0 + 1, Z1),
  box(X1 - 1, Z0, X1 + 1, Z1),
  box(HALL.x0, az - 1, ax - DOOR_W / 2, az + 1), // (the archway's the only way through)
  box(ax + DOOR_W / 2, az - 1, HALL.x1, az + 1),
  ...[-1, 1].flatMap((s) => [
    { rect: [ax + s * (DOOR_W / 2 + 1.1), az, 1.1, 2.2, 0.01] },
    { rect: [ax + s * (DOOR_W / 2 + 3.9), az - 2.6, 1.8, 1.8, 0.2] },
  ]),
];
const hall = [...walls, ...wallsideColliders(), ...furnitureColliders()];

// you: the real legs, no screen
function you(x, z) {
  const fp = Object.create(FirstPerson.prototype);
  return Object.assign(fp, {
    colliders: hall, extra: () => things, bounds: 0, keys: new Set(), stick: new Vector2(), pos: new Vector3(x, 0, z), vel: new Vector3(),
    yaw: 0, pitch: 0, bob: 0, slow: 1, touch: false, blocked: () => false, syncBlocked: () => false, hoverCheck() {}, place() {}, onAim() {}, hint: null,
  });
}
const inRoom = (p) => p.x > X0 && p.x < X1 && p.z > Z0 && p.z < Z1;
// how far p is from the nearest of these (negative: inside it)
const gap = (p, list) => Math.min(...list.map((c) => {
  if (c.circle) return Math.hypot(p.x - c.circle[0], p.z - c.circle[1]) - c.circle[2];
  const [cx, cz, hw, hd, cr] = c.rect;
  return Math.hypot(Math.max(Math.abs(p.x - cx) - (hw - cr), 0), Math.max(Math.abs(p.z - cz) - (hd - cr), 0)) - cr;
}));
const near = [...walls, ...things];
// every spot you can stand on, a hand's width apart, right up against things too
const spots = [];
const [bx0, bz0, bx1, bz1] = door.box;
const GRID = 0.15;
for (let z = bz0 + GRID / 2; z < bz1; z += GRID)
  for (let x = bx0 + GRID / 2; x < bx1; x += GRID) {
    const [hx, hz] = spotIn(door, x, z);
    if (gap({ x: hx, z: hz }, near) >= BODY - 1e-6) spots.push({ x, z, hx, hz });
  }
assert.ok(spots.length > 1000, `room to walk about in there (${spots.length} spots)`);

// ---------- out of the door from every one of them ----------
const t0 = performance.now();
const way = makeWayOut({ at: door.at, dir: DIR }, [X0, Z0, X1, Z1], [...hall, ...things]);
way.prepare();
const prepMs = performance.now() - t0;
const routeTo = (p) => way.out(p).map(({ x, z }) => new Vector3(x, 0, z));
let slowest = 0;
let where = null;
const took = new Map();
for (const dt of [1 / 144, 1 / 60, 1 / 20]) {
  for (const s of spots) {
    const fp = you(s.hx, s.hz);
    fp.route = routeTo(fp.pos);
    const far = Math.hypot(s.hx - ax, s.hz - az);
    let t = 0;
    while (inRoom(fp.pos) && t < 8) {
      fp.update(dt);
      t += dt;
      assert.ok(gap(fp.pos, walls) > BODY - 0.05, `never into a wall on the way out (from ${s.x.toFixed(2)}, ${s.z.toFixed(2)})`);
    }
    took.set(s, Math.max(took.get(s) ?? 0, t));
    const extra = t - far / 42; // (over and above a straight run at it: 42 a second)
    if (t > slowest) [slowest, where] = [t, s];
    assert.ok(t < 8, `you get out from (${s.x.toFixed(2)}, ${s.z.toFixed(2)}) at ${Math.round(1 / dt)} fps`);
    assert.ok(extra < 1.5, `…without grinding along the furniture (${t.toFixed(1)} s from ${s.x.toFixed(2)}, ${s.z.toFixed(2)})`);
  }
}
if (process.argv.includes('--map')) {
  const at = new Map([...took].map(([s, t]) => [`${s.x.toFixed(2)},${s.z.toFixed(2)}`, t]));
  for (let z = bz0 + GRID / 2; z < bz1; z += GRID) {
    let row = `${z.toFixed(2).padStart(6)} `;
    for (let x = bx0 + GRID / 2; x < bx1; x += GRID) row += at.has(`${x.toFixed(2)},${z.toFixed(2)}`) ? Math.min(9, Math.floor(at.get(`${x.toFixed(2)},${z.toFixed(2)}`) * 4)) : '#';
    console.log(row);
  }
  console.log('(quarters of a second to the door)');
}

// ---------- nobody walks through the walls ----------
// Lean on everything from everywhere, every way, for a second and a half (a bar stool used to nudge
// you into the side wall, and the wall let you out at its far end: outdoors)
let leans = 0;
for (const dt of [1 / 144, 1 / 60, 1 / 20]) {
  for (let i = 0; i < spots.length; i += 3) {
    for (let a = (i % 5) * 0.1; a < Math.PI * 2; a += Math.PI / 6) {
      const fp = you(spots[i].hx, spots[i].hz);
      fp.yaw = a;
      fp.keys.add('KeyW').add('ShiftLeft');
      for (let t = 0; t < 1.5; t += dt) {
        fp.update(dt);
        const p = fp.pos;
        if (!(p.x > X0 && p.x < X1 && p.z < Z1 && gap(p, walls) > BODY - 0.05))
          assert.fail(`leaning ${a.toFixed(2)} from (${spots[i].x.toFixed(2)}, ${spots[i].z.toFixed(2)}) at ${Math.round(1 / dt)} fps put you in a wall (${p.x.toFixed(1)}, ${p.z.toFixed(1)})`);
        if (p.z < Z0) break; // (out of the door: fair enough)
      }
      leans++;
    }
  }
}

// ---------- a walk your keys can't stop always gets you there ----------
{
  const goal = new Vector3(ax, 0, az - 60);
  const arrived = (fp) => Math.hypot(fp.pos.x - goal.x, fp.pos.z - goal.z) < 4;
  const led = (route, tweak = () => {}) => {
    const fp = you(...spotIn(door, -2.15, 2.6));
    fp.escort(route, { id: 'x', there: () => arrived(fp), land: () => fp.pos.copy(goal) });
    fp.keys.add('KeyW').add('KeyA');
    tweak(fp);
    let t = 0;
    for (; t < 20 && fp.route; t += 1 / 60) fp.update(1 / 60);
    assert.ok(arrived(fp) && !fp.route && !fp.routeLock, 'you got there, and your legs are your own again');
    return t;
  };
  // through the back wall it can't be done: a few seconds of trying, and you're put there
  const t = led([new Vector3(ax, 0, Z1 + 40), new Vector3(ax, 0, Z1 + 80), goal.clone()]);
  assert.ok(t > 1 && t < 5, `stuck on the way: a few seconds, not one lot for every point (${t.toFixed(1)} s)`);
  led([new Vector3(...[ax, 0, az + 20])]); // the way runs out too soon
  led([goal.clone()], (fp) => (fp.frozen = true)); // sat down by something on the way
  // …and one nothing's wrong with just walks
  const fp = you(...spotIn(door, -2.15, 2.6));
  let landed = false;
  fp.escort([...routeTo(fp.pos), goal.clone()], { id: 'x', there: () => arrived(fp), land: () => (landed = true) });
  for (let s = 0; s < 6 && fp.route; s += 1 / 60) fp.update(1 / 60);
  assert.ok(arrived(fp) && !landed, 'the ordinary way gets you there on foot');
  // …all the way: from the spot by the high table to the STAFF ONLY door and in (Dave's big score)
  const to = DOORS.heist;
  const porch = { x: to.at[0], z: to.at[1] + 10 };
  const robber = you(...spotIn(door, -2.15, 2.6));
  const inVault = () => robber.pos.z < to.at[1] - 1;
  const across = makeRouter(hall, HALL).route({ x: ax, z: az - 10 }, porch).map(({ x, z }) => new Vector3(x, 0, z));
  robber.escort([...routeTo(robber.pos), ...across, new Vector3(to.at[0], 0, to.at[1]), new Vector3(to.at[0], 0, to.at[1] - 22)], { id: 'heist', there: inVault, land: () => assert.fail('walked there, not put there') });
  let s = 0;
  for (; s < 30 && !inVault(); s += 1 / 60) robber.update(1 / 60);
  assert.ok(s < 16, `from beer pong to the vault on foot (${s.toFixed(1)} s)`);
  // your room's being made ready (main.js venues): a hold is an empty walk, and it holds
  const held = you(ax, az - 60);
  held.route = [];
  held.routeLock = true;
  held.keys.add('KeyW');
  for (let s = 0; s < 6; s += 1 / 60) held.update(1 / 60);
  assert.ok(held.route && held.routeLock && held.pos.z === az - 60, 'told to wait, you wait');
}

// ---------- up the avenue, and out from behind a chair ----------
let lanes = 0;
let tight = 0;
{
  const out = [...wallsideColliders(), ...furnitureColliders()]; // (the hall's; its walls are a long way off)
  const walk = (x, z, yaw, secs, dt = 1 / 60, until = () => false) => {
    const fp = Object.assign(you(x, z), { colliders: out, extra: () => [], yaw });
    fp.keys.add('KeyW');
    let t = 0;
    for (; t < secs && !until(fp.pos); t += dt) fp.update(dt);
    return { p: fp.pos, t };
  };
  // from the poker table under the dome, straight at the fountain: nothing till you're at its brim
  const brim = FOUNTAIN.z + FOUNTAIN.r + BODY;
  const there = walk(0, -41, 0, 4);
  assert.ok(Math.abs(there.p.z - brim) < 0.1 && Math.abs(there.p.x) < 0.1, `from the poker table to the fountain (${there.p.x.toFixed(1)}, ${there.p.z.toFixed(1)})`);
  // …and from your own spot at the wheel, round the pit
  const spot = { x: FOUNTAIN.x, z: brim + 4 };
  const fp = Object.assign(you(0, 17.2), { colliders: out, extra: () => [] });
  fp.route = makeRouter(out, HALL).route(fp.pos, spot).map(({ x, z }) => new Vector3(x, 0, z));
  let s = 0;
  for (; s < 12 && fp.route; s += 1 / 60) fp.update(1 / 60);
  assert.ok(Math.hypot(fp.pos.x - spot.x, fp.pos.z - spot.z) < 4 && s < 6, `from the wheel to the fountain (${s.toFixed(1)} s)`);
  // every lane of the avenue, there and back: straight on, or round whatever it is, but never stood still
  // (bar dead on at the fountain: that's a fountain)
  for (let x = -18; x <= 18; x += 0.5) {
    if (!x) continue;
    for (const [z, yaw, end] of [[-50, 0, HALL.z0 + 4], [HALL.z0 + 4, Math.PI, -50]]) {
      const on = (p) => (yaw ? p.z >= end : p.z <= end);
      const { p, t } = walk(x, z, yaw, 16, 1 / 60, on);
      assert.ok(on(p), `up the avenue ${x} from the middle${yaw ? ', back from the doors' : ''}: stuck at (${p.x.toFixed(1)}, ${p.z.toFixed(1)}) after ${t.toFixed(0)} s`);
      lanes++;
    }
  }
  // put down anywhere between a table and its chairs (nobody walks in there): you're out in a step or
  // two, straight on or with a turn of your head. (The two tables either side of your wheel have a rope
  // and a stone post behind their end chairs, and no floor between: only the middle of those)
  for (const { id, x, z, dir: [dx, dz] } of TABLES)
    for (let r = KIDNEY.d - 1; r <= KIDNEY.chairR; r += 0.5)
      for (let deg = -60; deg <= 60; deg += 5) {
        if ((id === 'w' || id === 'e') && Math.abs(deg) > 40) continue;
        const a = Math.atan2(dx, dz) + (deg * Math.PI) / 180;
        const free = [0, 0.8, -0.8, 1.6, -1.6].some((turn) => {
          const { p } = walk(x + Math.sin(a) * r, z + Math.cos(a) * r, a + Math.PI + turn, 1);
          return Math.hypot(p.x - x, p.z - z) > KIDNEY.chairR + 3;
        });
        assert.ok(free, `stuck between the table at (${x}, ${z}) and its chairs (${r} out, ${deg}°)`);
        tight++;
      }
}

console.log(`walks ok: out of beer pong from all ${spots.length} spots (slowest ${slowest.toFixed(1)} s, from ${where.x.toFixed(2)}, ${where.z.toFixed(2)}; its map made in ${prepMs.toFixed(0)} ms), ${leans} leans on the furniture and nobody in a wall, and being walked always gets you there; ${lanes} walks along the avenue, and out from between table and chairs from ${tight} spots`);
