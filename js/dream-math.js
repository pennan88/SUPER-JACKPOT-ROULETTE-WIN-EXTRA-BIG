// 🌀 THE BLACKOUT DREAM's maths, kept away from the 3D so `node scripts/check-dream.mjs` can roll it:
// you are the ball, on a roulette wheel the size of a planet. The bowl slopes down to the pocket
// ring, the cone in the middle slopes back out, the frets (Grandma's knitting needles) bounce you,
// and the ring's felt drags you along with the spinning wheel until you settle. Then: dream money.
//
// Units are "dream metres": the whole wheel is 10 across the radius. The camera does the rest.

// European single-zero order, clockwise from above (same as wheel.js, which needs 'three')
export const ORDER = [
  0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10,
  5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26,
];
export const RED = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);

// ---------- 🎡 the wheel ----------
export const R_OUT = 10; // the gold rim
export const R_P1 = 6.2; // outer edge of the pocket ring
export const R_P0 = 4.4; // inner edge of the pocket ring (the cone starts here)
export const R_HUB = 1.6; // the turret: nobody rolls through a turret
export const BALL = 0.3;
export const FRET = 0.06; // half a knitting needle
export const SLICE = (Math.PI * 2) / ORDER.length;
export const OMEGA = 0.16; // the wheel's lazy spin, rad/s (clockwise from above, like the real one)
const BOWL_SLOPE = 0.45;
const CONE_SLOPE = 0.6;

// ---------- 🎱 the ball (you) ----------
export const STEER = 10; // full tilt beats the bowl's slope, so you can always climb back out
const G_BOWL = 6;
const G_CONE = 8;
const DRAG = 0.4; // rolling on polished wood, per second
const FELT = 2.5; // the pocket ring's felt drags you towards the wheel's own speed, per second
const VMAX = 14;
const BOUNCE = 0.6;
export const SETTLE_V = 0.6; // slower than this (relative to the wheel) counts as sitting still…
export const SETTLE_T = 1.2; // …for this long, and the pocket is yours
export const DREAM_S = 25; // the dreamy countdown

// ---------- 💸 dream money ----------
// The chip grows with the number fast enough that the pit boss's cap really bites (26 and up all
// pay the $500), and 0 is the house: it keeps most of the money, even in your dreams.
export const PRIZE_CAP = 500;
export const HOUSE = 100; // 0: you dreamt you were the house
/** A dream chip on your number: bigger numbers, bigger chip (dreams work like that). */
export const stakeFor = (n) => 2 + Math.floor(n / 2);
/** Straight-up pays 35×, capped, because even dreams have a pit boss. */
export const prizeFor = (n, cap = PRIZE_CAP) => (n === 0 ? HOUSE : Math.min(cap, stakeFor(n) * oddsFor(cap)));
/** The cap took some of it (the HUD owns up to it). */
export const capped = (n, cap = PRIZE_CAP) => n !== 0 && stakeFor(n) * oddsFor(cap) > cap;
/** A pit boss who looks the other way (🌀 Lucid Dreamer: twice the cap) pays you twice the odds as well. */
export const oddsFor = (cap = PRIZE_CAP) => (35 * cap) / PRIZE_CAP;

const TAU = Math.PI * 2;
const wrapPi = (a) => a - TAU * Math.round(a / TAU);
const wrapTau = (a) => ((a % TAU) + TAU) % TAU;

/** How high the wheel's surface is at radius r (the 3D draws it, the ball rides on it). */
export function heightAt(r) {
  if (r > R_P1) return (r - R_P1) * BOWL_SLOPE;
  if (r < R_P0) return (R_P0 - r) * CONE_SLOPE;
  return 0;
}

/** You land on the bowl at a random spot near the rim, already rolling. */
export function newDream(rng = Math.random) {
  const a = rng() * TAU;
  const r = R_OUT - 1.2;
  return { x: Math.cos(a) * r, z: Math.sin(a) * r, vx: -Math.sin(a) * 4, vz: Math.cos(a) * 4, wheel: 0, t: 0, still: 0, settled: null };
}

/** The number under the ball (anywhere on the wheel: it's the pocket you'd fall into). */
export function pocketAt(s) {
  const phi = wrapTau(Math.atan2(s.z, s.x) - s.wheel);
  return ORDER[Math.floor(phi / SLICE) % ORDER.length];
}

export const inRing = (s) => {
  const r = Math.hypot(s.x, s.z);
  return r >= R_P0 && r <= R_P1;
};

/**
 * One frame. (ix, iz): steering, each -1..1, in world x/z. Returns how hard you hit something (0 = no
 * bonk) so the 3D can clack. Sub-stepped, so even a full-tilt ball can't tunnel through a needle.
 */
export function step(s, dt, ix = 0, iz = 0) {
  const n = Math.max(1, Math.ceil(dt / 0.01));
  let bonk = 0;
  for (let i = 0; i < n; i++) bonk = Math.max(bonk, sub(s, dt / n, ix, iz));
  s.t += dt;
  return bonk;
}

function sub(s, dt, ix, iz) {
  let r = Math.hypot(s.x, s.z) || 1e-6;
  let nx = s.x / r, nz = s.z / r; // outward
  const tx = -nz, tz = nx; // clockwise from above (increasing angle)
  let ax = ix * STEER, az = iz * STEER;
  if (r > R_P1) (ax -= nx * G_BOWL), (az -= nz * G_BOWL);
  else if (r < R_P0) (ax += nx * G_CONE), (az += nz * G_CONE);
  s.vx += ax * dt;
  s.vz += az * dt;
  if (r >= R_P0 && r <= R_P1) {
    // the felt carries you round with the wheel
    const k = Math.min(1, FELT * dt);
    s.vx += (OMEGA * r * tx - s.vx) * k;
    s.vz += (OMEGA * r * tz - s.vz) * k;
  } else {
    const k = Math.max(0, 1 - DRAG * dt);
    s.vx *= k;
    s.vz *= k;
  }
  const sp = Math.hypot(s.vx, s.vz);
  if (sp > VMAX) (s.vx *= VMAX / sp), (s.vz *= VMAX / sp);
  s.x += s.vx * dt;
  s.z += s.vz * dt;
  s.wheel += OMEGA * dt;

  let bonk = 0;
  r = Math.hypot(s.x, s.z) || 1e-6;
  nx = s.x / r;
  nz = s.z / r;
  // the gold rim and the turret: walls
  const lo = R_HUB + BALL, hi = R_OUT - BALL;
  if (r > hi || r < lo) {
    const wall = r > hi ? hi : lo;
    const vr = s.vx * nx + s.vz * nz;
    if ((r > hi && vr > 0) || (r < lo && vr < 0)) {
      bonk = Math.abs(vr);
      s.vx -= (1 + BOUNCE) * vr * nx;
      s.vz -= (1 + BOUNCE) * vr * nz;
    }
    s.x = nx * wall;
    s.z = nz * wall;
    r = wall;
  }
  // the knitting needles: radial walls that spin with the wheel, only across the pocket ring
  if (r >= R_P0 && r <= R_P1) {
    const phi = Math.atan2(s.z, s.x) - s.wheel;
    const k = Math.round(phi / SLICE);
    const d = r * wrapPi(phi - k * SLICE); // sideways distance to the nearest needle
    const gap = FRET + BALL;
    if (Math.abs(d) < gap) {
      const side = d < 0 ? -1 : 1;
      const a = s.wheel + k * SLICE + (side * gap) / r;
      s.x = Math.cos(a) * r;
      s.z = Math.sin(a) * r;
      const ux = Math.cos(a), uz = Math.sin(a), vx = -uz, vz = ux;
      const vr = s.vx * ux + s.vz * uz;
      let vt = s.vx * vx + s.vz * vz - OMEGA * r; // relative to the spinning needle
      if (vt * side < 0) {
        bonk = Math.max(bonk, Math.abs(vt));
        vt = -vt * BOUNCE;
      }
      vt += OMEGA * r;
      s.vx = vr * ux + vt * vx;
      s.vz = vr * uz + vt * vz;
    }
  }
  // settling: still (as far as the wheel is concerned) inside the ring
  if (s.settled == null) {
    const rel = Math.hypot(s.vx - OMEGA * -s.z, s.vz - OMEGA * s.x);
    s.still = r >= R_P0 && r <= R_P1 && rel < SETTLE_V ? s.still + dt : 0;
    if (s.still >= SETTLE_T) s.settled = pocketAt(s);
  }
  return bonk;
}
