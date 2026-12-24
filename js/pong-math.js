// 🍺 BEER PONG's maths, kept away from the 3D so `node scripts/check-pong.mjs` can throw a few
// thousand balls without a GPU: the table, the racks, one whole flight of the ball (bounces, rims,
// plops), the drunk aim wobble, and how good Dave is at each stage of his evening.
//
// Units are metres and seconds. +z is your end of the table, -z is Dave's. A throw is aimed at a
// landing spot (x across, dist down the table, at cup-rim height) and the ball is then simulated
// for real, so a rimmer is a rimmer and a bounce is a bounce.

export const TABLE = { L: 2.44, W: 0.61, H: 0.76 }; // a regulation 8-foot table, sticky
export const CUP = { R: 0.046, H: 0.12, GAP: 0.095 }; // rim radius, height, centre to centre
export const BALL_R = 0.02;
export const G = 6.5; // gentler than Earth, so you can watch it fly (the back room has its own physics)
export const PITCH = 0.9; // every throw is a lob (~52°)
export const LAUNCH_Y = 1.1;
export const LAUNCH_BACK = 0.25; // how far behind the table edge the hand is
export const DMIN = 0.85; // shortest aim (lands mid-table, usually a bounce shot)
export const DMAX = 1.75; // longest aim (sails past the back row)
export const AIM_X = 0.32; // widest aim either side
const TOP = TABLE.H + CUP.H; // cup rim height
export const STAND_Z = TABLE.L / 2 + 0.36; // where you stand to play: your eyes, a hand's width off the end of the table

// ---------- the back room, as far as your shins are concerned ----------
// what stands about in it: kegs in the corner, a bench along the wall, a high table by the door
// (here and not with the rest of the room, so check-walks.mjs can walk you round it all)
export const KEGS = [[2.44, -1.96], [1.96, -1.99], [2.45, -1.48]];
export const KEG = { r: 0.2, h: 0.58 };
export const BENCH = { x: -2.42, z: 0.1, w: 0.38, len: 1.7, h: 0.46 };
export const HIGH = { x: -1.9, z: 3.05, r: 0.34, h: 1.06 };
export const STOOLS = [0.6, 2.7, 4.8].map((a) => [HIGH.x + Math.sin(a) * 0.62, HIGH.z + Math.cos(a) * 0.62]);
export const STUFF = [
  ...KEGS.map(([x, z]) => ({ circle: [x, z, KEG.r + 0.02] })),
  { rect: [BENCH.x - BENCH.w / 2, BENCH.z - BENCH.len / 2, BENCH.x + BENCH.w / 2, BENCH.z + BENCH.len / 2] },
  { circle: [HIGH.x, HIGH.z, HIGH.r] },
  ...STOOLS.map(([x, z]) => ({ circle: [x, z, 0.17] })),
];
/** The chalkboard you bet on, on its stand at your left hand, just off the corner of the table: [x, z]. */
export const BOARD_AT = [-0.47, STAND_Z - 0.95];
/** Everything you walk round in there: the table, Dave, the chalkboard, and all that (pong.js). */
export const IN_THE_WAY = [{ rect: [-0.36, -1.27, 0.36, 1.27] }, { circle: [0, -1.64, 0.3] }, { circle: [...BOARD_AT, 0.12] }, ...STUFF];
const DT = 1 / 240;
const SAMPLE = 4; // keep every 4th step: a 60 fps path to play back

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** Where the hand is. who: 1 is you (throwing toward -z), -1 is Dave. */
export const launchPoint = (who) => ({ x: 0, y: LAUNCH_Y, z: who * (TABLE.L / 2 + LAUNCH_BACK) });

/**
 * The cups at one end (side: -1 Dave's, 1 yours), apex toward the middle. Six is the triangle;
 * a re-rack of three is a tight little triangle at the back.
 */
export function rack(side, n = 6) {
  const back = side * (TABLE.L / 2 - 0.08);
  const row = CUP.GAP * Math.sin(Math.PI / 3);
  const rows = n === 6 ? [3, 2, 1] : n === 3 ? [2, 1] : [n];
  const cups = [];
  rows.forEach((count, r) => {
    for (let i = 0; i < count; i++) cups.push({ x: (i - (count - 1) / 2) * CUP.GAP, z: back - side * r * row });
  });
  return cups;
}

/** A bounce shot takes two cups (house rules): the one it went in, and this one, the nearest
 *  other cup to `hit` (an index into what's left once the hit one's gone). */
export const nearestCup = (cups, hit) =>
  cups.reduce((b, c, i) => (Math.hypot(c.x - hit.x, c.z - hit.z) < Math.hypot(cups[b].x - hit.x, cups[b].z - hit.z) ? i : b), 0);

/** Launch speed for a lob that comes down `dist` away and `drop` lower than it started. */
export function speedFor(dist, drop) {
  const c = Math.cos(PITCH);
  return Math.sqrt((G * dist * dist) / (2 * c * c * (dist * Math.tan(PITCH) + drop)));
}

/** A throw by `who` that would come down at rim height on (x, dist down the table). */
export function launchTo(who, x, dist) {
  const from = launchPoint(who);
  const hd = Math.hypot(x, dist);
  const s = speedFor(hd, LAUNCH_Y - TOP);
  const c = s * Math.cos(PITCH);
  return { from, v: { x: (x / hd) * c, y: s * Math.sin(PITCH), z: (-who * dist / hd) * c } };
}

/** Where an aim lands, in table coordinates (for the reticle). */
export const landing = (who, x, dist) => ({ x, y: TOP, z: launchPoint(who).z - who * dist });

/** Your drag (u: -1 left … 1 right, p: 0 … 1 pulled back) as an aim. Slingshot: pull left, it goes right. */
export const aimFromDrag = (u, p) => ({ x: -clamp(u, -1, 1) * AIM_X, dist: DMIN + clamp(p, 0, 1) * (DMAX - DMIN) });

/**
 * One whole flight. cups: [{ x, z }] (the rack being thrown at).
 * Returns { path: [[x, y, z], …] at 60 fps, sunk: cup index or -1, bounces, rims, hits: [{ i, kind }] }
 * where hits marks the path frames that went 'bounce' or 'rim' (for the sounds).
 */
export function simulate({ from, v }, cups) {
  const p = { ...from };
  const vel = { ...v };
  const path = [[p.x, p.y, p.z]];
  const hits = [];
  let bounces = 0;
  let rims = 0;
  let sunk = -1;
  for (let step = 1; step < 4 / DT; step++) {
    const prevY = p.y;
    vel.y -= G * DT;
    p.x += vel.x * DT;
    p.y += vel.y * DT;
    p.z += vel.z * DT;
    const frame = Math.ceil(step / SAMPLE);
    // the table (only where there's table)
    if (vel.y < 0 && p.y - BALL_R <= TABLE.H && prevY - BALL_R > TABLE.H - 0.01 && Math.abs(p.x) <= TABLE.W / 2 && Math.abs(p.z) <= TABLE.L / 2) {
      p.y = TABLE.H + BALL_R;
      vel.y *= -0.72;
      vel.x *= 0.85;
      vel.z *= 0.85;
      bounces++;
      hits.push({ i: frame, kind: 'bounce' });
      if (bounces >= 3 || vel.y < 0.25) break; // it's rolling now: the table keeps it
    }
    for (let c = 0; c < cups.length && sunk < 0; c++) {
      const dx = p.x - cups[c].x;
      const dz = p.z - cups[c].z;
      const d = Math.hypot(dx, dz) || 1e-9;
      // through the rim, inside it: PLOP
      if (prevY >= TOP && p.y < TOP && d < CUP.R - BALL_R * 0.3) sunk = c;
      else if (p.y > TOP - 0.03 && p.y < TOP + BALL_R) {
        // the rim: a circle at TOP. Bounce off the nearest point of it.
        const q = { x: cups[c].x + (dx / d) * CUP.R, y: TOP, z: cups[c].z + (dz / d) * CUP.R };
        const n = { x: p.x - q.x, y: p.y - q.y, z: p.z - q.z };
        const nd = Math.hypot(n.x, n.y, n.z);
        if (nd < BALL_R && nd > 1e-9) {
          n.x /= nd; n.y /= nd; n.z /= nd;
          const vn = vel.x * n.x + vel.y * n.y + vel.z * n.z;
          if (vn < 0) {
            vel.x -= 1.55 * vn * n.x;
            vel.y -= 1.55 * vn * n.y;
            vel.z -= 1.55 * vn * n.z;
            rims++;
            hits.push({ i: frame, kind: 'rim' });
          }
          p.x = q.x + n.x * BALL_R;
          p.y = q.y + n.y * BALL_R;
          p.z = q.z + n.z * BALL_R;
        }
      } else if (p.y < TOP - 0.03 && p.y > TABLE.H && d < CUP.R + BALL_R && d > CUP.R * 0.5) {
        // the side of a cup, from outside: knocked away
        const vr = (vel.x * dx + vel.z * dz) / d;
        if (vr < 0) {
          vel.x -= 1.5 * vr * (dx / d);
          vel.z -= 1.5 * vr * (dz / d);
          hits.push({ i: frame, kind: 'rim' });
        }
      }
    }
    if (step % SAMPLE === 0 || sunk >= 0) path.push([p.x, p.y, p.z]);
    if (sunk >= 0 || p.y < 0) break;
  }
  return { path, sunk, bounces, rims, hits };
}

// ---------- 🥴 your aim, drunk ----------
const WOBBLE = [0, 0.025, 0.05, 0.085, 0.13]; // metres the reticle wanders, per Tipsy-meter level
// and the shake on release (σ, m). Never zero: even sober, nobody is that good at beer pong,
// and a reticle you can just park on a cup would make this a 2× ATM.
const TREMBLE = [0.032, 0.035, 0.04, 0.047, 0.056];

/** The reticle's figure-8 at time t (a Lissajous: across once while down-and-back twice). */
export function wobble(level, t) {
  const a = WOBBLE[clamp(level | 0, 0, 4)];
  const w = 1.1 + level * 0.35; // drunker is faster, too
  return { x: a * Math.sin(w * t), dist: a * 0.8 * Math.sin(2 * w * t) };
}
/** Your hand, on release: a little random shake, worse the drunker you are. */
export function tremble(level, rng = Math.random) {
  const s = TREMBLE[clamp(level | 0, 0, 4)];
  return { x: gauss(rng) * s, dist: gauss(rng) * s };
}

// ---------- 🍺 Dave's evening ----------
// He gets better when tipsy, peaks ("I'm in the zone"), then falls apart ("…what zone").
export const DAVE_SIGMA = [0.06, 0.045, 0.028, 0.075, 0.14]; // landing error (m), by his level
/** Dave's level from what he'd had before you sat down plus the cups you've sunk. */
export const daveLevel = (drinks, start = 0) => clamp(Math.floor((start + drinks) / 2), 0, 4);

function gauss(rng) {
  const u = Math.max(1e-9, rng());
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rng());
}
/** Dave picks a cup (any cup, he's not fussy) and aims at it, more or less. */
export function daveAim(cups, level, rng = Math.random) {
  const cup = cups[(rng() * cups.length) | 0];
  const s = DAVE_SIGMA[clamp(level, 0, 4)];
  return { x: cup.x + gauss(rng) * s, dist: Math.abs(launchPoint(-1).z - cup.z) + gauss(rng) * s, cup };
}
