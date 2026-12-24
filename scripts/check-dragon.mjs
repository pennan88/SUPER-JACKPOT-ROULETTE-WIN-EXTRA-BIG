// Self-check for 🐉 the big dragon over Dragon Rush's courtyard: node scripts/check-dragon.mjs
// Its whole loop, up in the sky, down behind the machine and everything in between, with its real carved
// head and all its links: it never goes through a wall, never into the machine, the wall lamps or
// anybody's hat, never between you and the reels, and you can see it in the sky from the archway.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { FLIGHT, FLOOR_Y, HALF, RIG, SEAT, flight, linkSize } from '../js/dragonplan.js';
import { DOORS } from '../js/floorplan.js';

// ---------- the carvings, out of their box (as js/treasure.js opens it) ----------
const raw = inflateSync(readFileSync(new URL('../assets/props/dragon-rush.bin', import.meta.url)));
const buf = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length);
const len = new DataView(buf).getUint32(0, true);
const { pieces } = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, len)));
function points(name) {
  const { n, p, k, lo } = pieces[name];
  const from = new Uint16Array(buf, 4 + len + p, n * 3);
  const out = Array.from({ length: n }, () => [0, 0, 0]);
  for (let a = 0; a < 3; a++) for (let i = 0, v = 0; i < n; i++) out[i][a] = lo[a] + ((v += from[a * n + i]) & 65535) * k;
  return out;
}
// (only its outside matters: whatever sticks out furthest, in a few hundred directions)
function hull(P) {
  const keep = new Set();
  for (let i = 0; i < 400; i++) {
    const y = 1 - (2 * i + 1) / 400;
    const r = Math.sqrt(1 - y * y);
    const d = [Math.cos(i * 2.39996) * r, y, Math.sin(i * 2.39996) * r];
    let best = 0;
    let far = -Infinity;
    P.forEach((p, j) => {
      const v = p[0] * d[0] + p[1] * d[1] + p[2] * d[2];
      if (v > far) (far = v), (best = j);
    });
    keep.add(best);
  }
  return [...keep].map((j) => P[j]);
}
const turnZ = (a) => ([x, y, z]) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a), z];
// (its mouth shut, and as wide open as it goes. The head's carved looking along +x: turned to look along +z)
const HEAD = hull([...points('head'), ...points('jaw'), ...points('jaw').map(turnZ(-0.35))]).map(([x, y, z]) => [-z * FLIGHT.head, y * FLIGHT.head, x * FLIGHT.head]);
const LINK = hull(points('link'));

const sub = (a, b) => a.map((v, i) => v - b[i]);
const norm = (a) => a.map((v) => v / Math.hypot(...a));
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** Points standing at `at`, looking at `to` (three.js's lookAt). */
function stand(P, at, to, k = [1, 1, 1]) {
  const z = norm(sub(to, at));
  const x = norm(cross([0, 1, 0], z));
  const y = cross(z, x);
  return P.map((p) => at.map((v, i) => v + x[i] * p[0] * k[0] + y[i] * p[1] * k[1] + z[i] * p[2] * k[2]));
}
/** Every point of it at phase t (slots3d.js updateDragon does the same). */
function* dragon(t, near) {
  yield ['head', stand(HEAD, flight(t + FLIGHT.lead, near), flight(t + FLIGHT.lead + 0.07, near))];
  for (let i = 0; i < FLIGHT.links; i++) {
    const r = linkSize(i);
    yield [`link ${i}`, stand(LINK, flight(t - i * FLIGHT.step, near), flight(t - (i - 1) * FLIGHT.step, near), [r, r, 1.02])];
  }
}

// ---------- what's in the courtyard, in its own units ----------
const [x0, z0, x1, z1] = DOORS.slots.box;
const unit = DOORS.slots.eye / 14.8; // one of the hall's units (js/decor3d.js wallRun builds the walls in those)
const wall = (1 + 0.7) * unit; // half a wall's thickness and its beam
const lamp = (1 + 0.3 + 1.5) * unit; // …and how far a lamp hangs out from the middle of it
const WALL_TOP = FLOOR_Y + 40 * unit;
const LAMPS = [FLOOR_Y + 18 * unit, FLOOR_Y + 21 * unit];
const HATS = FLOOR_Y + DOORS.slots.eye + 1.4; // (and the other machines are lower than that)
const MACHINE = { x: 4.45, y: 5.12, z: [-1.6, 2.2] }; // Dragon Rush: its roof, lanterns, lever and all
const EYE = SEAT.eye;

const room = { wall: Infinity, lamp: Infinity, hats: Infinity, machine: Infinity };
const least = (k, v) => (room[k] = Math.min(room[k], v));
const TURN = Math.PI * 2;
for (let n = 0; n <= 20; n++) {
  const near = n / 20;
  for (let s = 0; s < 180; s++) {
    const t = (s / 180) * TURN;
    let last = null;
    for (const [what, P] of dragon(t, near)) {
      const where = `${what}, near ${near}, phase ${t.toFixed(2)}`;
      for (const [x, y, z] of P) {
        // (inside all four walls whatever its height, so there's no wall top for it to cut through either)
        const gap = Math.min(x - x0, x1 - x, z - z0, z1 - z);
        least('wall', gap - wall);
        if (y > LAMPS[0] && y < LAMPS[1]) least('lamp', gap - lamp);
        least('hats', y - HATS);
        least('machine', Math.max(Math.abs(x) - MACHINE.x, y - MACHINE.y, MACHINE.z[0] - z, z - MACHINE.z[1]));
        // between your eyes and the reels? (anything behind them's behind the machine)
        if (z > 0 && z < EYE[2]) {
          const k = EYE[2] / (EYE[2] - z);
          const [bx, by] = [EYE[0] + (x - EYE[0]) * k, EYE[1] + (y - EYE[1]) * k];
          assert.ok(Math.abs(bx) > HALF || Math.abs(by - RIG.y) > HALF, `in front of the reels: ${where}`);
        }
      }
      assert.ok(room.wall > 0, `through a wall: ${where}`);
      assert.ok(room.lamp > 0, `into a wall lamp: ${where}`);
      assert.ok(room.hats > 0, `into somebody's hat: ${where}`);
      assert.ok(room.machine > 0.3, `into the machine: ${where}`);
      if (what !== 'head') {
        const i = +what.slice(5);
        const at = flight(t - i * FLIGHT.step, near);
        if (last) assert.ok(Math.hypot(...sub(at, last)) < 1.45, `a gap in its body: ${where}`);
        last = at;
      }
    }
  }
}

// ---------- and you can see it ----------
/** Where a point is in a view (-1…1 each way), or null behind it. */
function view([x, y, z], eye, pitch, fov, aspect) {
  const d = sub([x, y, z], eye);
  const f = -d[2] * Math.cos(pitch) + d[1] * Math.sin(pitch);
  if (f <= 0) return null;
  const k = Math.tan((fov / 2) * (Math.PI / 180));
  return [d[0] / f / k / aspect, (d[1] * Math.cos(pitch) + d[2] * Math.sin(pitch)) / f / k];
}
// from just inside the archway, looking straight ahead: all of its head against the sky
const DOOR = [0, FLOOR_Y + DOORS.slots.eye, z1 - 1];
let sky = 0;
for (let s = 0; s < 180; s++) {
  const [[, P]] = dragon((s / 180) * TURN, 0);
  sky += P.every((p) => {
    const v = view(p, DOOR, 0, 70, 1.4);
    const over = DOOR[1] + ((p[1] - DOOR[1]) * (DOOR[2] - z0)) / (DOOR[2] - p[2]);
    return v && Math.abs(v[0]) < 1 && Math.abs(v[1]) < 1 && over > WALL_TOP;
  });
}
assert.ok(sky / 180 > 0.2, `in the sky from the archway for a fifth of a loop (${sky / 180})`);
// sat at the machine, on a big win: some of it to be seen past the cabinet
const SEEN = Math.atan2(0.38 - EYE[1], EYE[2]);
let sat = 0;
for (let s = 0; s < 180; s++) {
  const t = (s / 180) * TURN;
  for (const [, P] of dragon(t, 1)) {
    const v = view(P.reduce((a, p) => a.map((q, i) => q + p[i] / P.length), [0, 0, 0]), EYE, SEEN, 71, 1.42);
    if (v && Math.abs(v[0]) < 1 && Math.abs(v[1]) < 1) {
      sat++;
      break;
    }
  }
}
const f = (v) => v.toFixed(2);
console.log(`🐉 clear of the walls by ${f(room.wall)}, the lamps ${f(room.lamp)}, hats ${f(room.hats)}, the machine ${f(room.machine)}; its head's in the sky from the archway ${Math.round(sky / 1.8)}% of a loop; in the seated view ${Math.round(sat / 1.8)}% of a low one`);
