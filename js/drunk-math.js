// 🥴 What a few drinks do to a pair of feet, as plain numbers (no three, no page): how far gone you
// are, a walk that wanders off and corrects itself, a view that turns up a moment after the mouse.
// drunk3d.js does it to you, others3d.js and you3d.js to the body everybody sees.
// scripts/check-drunk.mjs walks it to a door, four sheets to the wind, and makes sure it gets there.

export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

/** Units of drink where each level starts (booze.js LEVELS): sober, tipsy, buzzed, drunk, wasted. */
export const LEVEL_AT = [0, 1, 3, 5, 7];
/** How far gone you are, 0 … 4, without the steps: halfway between tipsy and buzzed is 1.5. */
export function depth(bac) {
  if (!(bac > 0)) return 0;
  for (let i = 1; i < LEVEL_AT.length; i++) if (bac < LEVEL_AT[i]) return i - 1 + (bac - LEVEL_AT[i - 1]) / (LEVEL_AT[i] - LEVEL_AT[i - 1]);
  return LEVEL_AT.length - 1;
}
/** How much of level n's own tricks you've got at depth k: they come in over the stretch before it. */
export const gate = (n, k) => smooth(n - 0.8, n, k);

export const ROLL = 0.025; // radians (1.43 degrees): the horizon never tips further than this, whatever happens

/** Something that wanders about between -1 and 1 and never quite repeats itself (never one sine: that's a boat). */
export const wander = (t, seed = 0) =>
  0.5 * Math.sin(t * 0.71 + seed * 1.7) + 0.3 * Math.sin(t * 1.93 + seed * 4.1 + 2 * Math.sin(t * 0.37 + seed)) + 0.2 * Math.sin(t * 3.17 + seed * 2.3);

/**
 * 👀 Your view, a beat behind your eyes. Most of every turn is there at once (it always answers); the
 * rest of it swings in after, a little past, and settles. x: how far off the view still is.
 */
export class Lag {
  constructor(max = 0.22) {
    this.x = 0;
    this.v = 0;
    this.max = max;
  }
  turned(by, share) {
    this.x = clamp(this.x - by * share, -this.max, this.max);
  }
  step(dt, w = 9, z = 0.7) {
    for (let left = Math.min(dt, 0.1); left > 1e-6; ) {
      const h = Math.min(left, 0.01);
      left -= h;
      this.v += (-w * w * this.x - 2 * z * w * this.v) * h;
      this.x += this.v * h;
    }
    if (Math.abs(this.x) < 1e-5 && Math.abs(this.v) < 1e-4) this.x = this.v = 0;
    return this.x;
  }
}

/**
 * 🚶 Walking, more or less in the direction you meant: straight for a bit, off to one side, then you
 * notice and steer back to the line you were on. angle: radians off it right now.
 */
export class Drift {
  constructor(rnd = Math.random) {
    this.rnd = rnd;
    this.angle = 0;
    this.off = 0; // how far off your line you've ended up, sideways
    this.phase = 'straight';
    this.t = 0.6;
    this.side = rnd() < 0.5 ? -1 : 1;
    this.k = 1;
  }
  /** speed: how fast your feet are going. most: the furthest off it gets, in radians. */
  step(dt, speed, most) {
    if (speed < 2 || most <= 0) {
      this.angle *= Math.exp(-dt * 6);
      this.off *= Math.exp(-dt * 2); // (stood still, wherever you are is where you meant to be)
      return this.angle;
    }
    this.t -= dt;
    if (this.phase === 'fix' && this.off * this.side <= 0) this.t = 0; // (back on it)
    if (this.t <= 0) {
      const r = this.rnd();
      if (this.phase === 'straight') {
        this.side = this.rnd() < 0.72 ? -this.side : this.side;
        this.k = 0.55 + 0.45 * this.rnd();
        (this.phase = 'off'), (this.t = 0.7 + 0.7 * r);
      } else if (this.phase === 'off') (this.phase = 'fix'), (this.t = 1.6);
      else (this.phase = 'straight'), (this.t = 0.3 + 1.0 * r);
    }
    const want = this.phase === 'off' ? this.side * most * this.k : this.phase === 'fix' ? -this.side * most * 0.8 : 0;
    this.angle += (want - this.angle) * (1 - Math.exp(-dt * (this.phase === 'off' ? 2.4 : 5)));
    this.off += Math.sin(this.angle) * speed * dt;
    return this.angle;
  }
}

// ---------- 🤚 something to hold on to ----------
/** The nearest bit of a wall, a pillar or a table (fpcontrols.js colliders) to (x, z), and which way it is: { x, z, nx, nz, d }. */
export function nearest(c, x, z) {
  let px, pz;
  if (c.circle) {
    const [cx, cz, r] = c.circle;
    const d = Math.hypot(x - cx, z - cz) || 1;
    px = cx + ((x - cx) / d) * r;
    pz = cz + ((z - cz) / d) * r;
  } else {
    const [cx, cz, hw, hd, cr = 0] = c.rect;
    const qx = clamp(x - cx, -(hw - cr), hw - cr), qz = clamp(z - cz, -(hd - cr), hd - cr);
    const dx = x - cx - qx, dz = z - cz - qz, d = Math.hypot(dx, dz) || 1;
    px = cx + qx + (dx / d) * cr;
    pz = cz + qz + (dz / d) * cr;
  }
  const d = Math.hypot(px - x, pz - z);
  return { x: px, z: pz, nx: (px - x) / (d || 1), nz: (pz - z) / (d || 1), d };
}

/** Where a spot is in the picture: [x, y] from -1 to 1 (0, 0: the crosshair), and how far off. eye: { x, y, z, yaw, pitch, wide, tall }. */
export function seenAt(eye, x, y, z) {
  const dx = x - eye.x, dy = y - eye.y, dz = z - eye.z;
  const s = Math.sin(eye.yaw), c = Math.cos(eye.yaw), sp = Math.sin(eye.pitch), cp = Math.cos(eye.pitch);
  const on = -s * dx - c * dz, out = c * dx - s * dz;
  const deep = on * cp + dy * sp;
  return [out / (deep * eye.wide), (dy * cp - on * sp) / (deep * eye.tall), deep];
}

const REACH = 4.5; // how far out from under your eyes a hand gets (hall units: a good half metre)
/** How far you'd have to look down for something `on` ahead of you, at height `top`, to be well inside the picture. */
export const dipFor = (eye, on, top) => clamp(eye.pitch + Math.atan2(eye.y - top, Math.max(on, 0.5)) - Math.atan(0.7 * eye.tall), 0, 0.8);
/**
 * 🤚 Where your hand lands on it so that you see it land. On a wall: out to your side and under the
 * crosshair, whatever the distance (so the closer the wall, the higher the hand); a wall beside you, on
 * ahead along it. On a table (top: how high its rail is): the bit of rail you'd have to look down the
 * least for, and dip: how far down that is. side: which hand, if it's straight ahead (1: the right).
 * Null: it's out of reach. { x, y, z, nx, nz, side, dip }
 */
export function brace(c, eye, side = 1, top = null) {
  const n = nearest(c, eye.x, eye.z);
  const s = Math.sin(eye.yaw), k = Math.cos(eye.yaw);
  const on = (x, z) => -s * (x - eye.x) - k * (z - eye.z), out = (x, z) => k * (x - eye.x) - s * (z - eye.z);
  if (top == null) {
    const lat = out(n.x, n.z);
    if (Math.abs(lat) > n.d * 0.3) side = Math.sign(lat);
    // (a hand's a big thing with your nose up against it: that much further out, off the crosshair)
    const a = side * clamp(0.16 + 0.5 / (n.d * eye.wide), 0.34, 0.68) * eye.wide;
    let dx = -s + k * a, dz = -k - s * a; // (that way, along the floor)
    const l = Math.hypot(dx, dz);
    (dx /= l), (dz /= l);
    const into = dx * n.nx + dz * n.nz;
    let far = into > 0.05 ? n.d / into : Infinity;
    let x = eye.x + dx * far, z = eye.z + dz * far;
    if (far > REACH) {
      // (looking along it: as far along as your arm goes)
      let tx = -n.nz, tz = n.nx;
      if (tx * dx + tz * dz < 0) (tx = -tx), (tz = -tz);
      const t = Math.sqrt(Math.max(0, REACH * REACH - n.d * n.d));
      x = n.x + tx * t;
      z = n.z + tz * t;
    }
    const p = nearest(c, x - n.nx * 0.01, z - n.nz * 0.01); // (…and there's still wall there)
    const f = Math.max(0.6, on(p.x, p.z));
    const y = eye.y + clamp(f * Math.tan(eye.pitch - Math.atan(0.42 * eye.tall)), -3.4, 0.9);
    // (a wall you'd have to turn round for, or the end of one: you'd only be waving at it)
    const [sx] = seenAt(eye, p.x, y, p.z);
    return on(p.x, p.z) < 0.4 || Math.abs(sx) > 0.88 ? null : { x: p.x, y, z: p.z, nx: n.nx, nz: n.nz, side, dip: 0 };
  }
  let best = null, least = Infinity;
  for (let t = -4; t <= 4; t += 0.5) {
    const p = nearest(c, n.x - n.nx * 0.01 - n.nz * t, n.z - n.nz * 0.01 + n.nx * t);
    const x = p.x + p.nx * 0.7, z = p.z + p.nz * 0.7; // (the middle of the padding)
    const f = on(x, z), r = Math.hypot(x - eye.x, z - eye.z);
    if (f < 0.8 || r > REACH + 1.2) continue;
    const dip = dipFor(eye, f, top);
    const [sx] = seenAt({ ...eye, pitch: eye.pitch - dip }, x, top, z);
    const off = Math.abs(sx);
    const cost = dip + Math.max(0, off - 0.6) * 5 + Math.max(0, 0.22 - off) * 1.5 + Math.max(0, r - REACH) * 0.5 + (sx * side < 0 ? 0.6 : 0);
    if (cost < least) (least = cost), (best = { x, y: top, z, nx: p.nx, nz: p.nz, side: sx < 0 ? -1 : 1, dip });
  }
  return best;
}

/** Long lurching steps: your pace over one step (bob: fpcontrols.js), 1 on average. a: how lurching. */
export const lurch = (bob, a) => 1 + a * (Math.abs(Math.sin(bob)) * (Math.PI / 2) - 1);

/**
 * 🧍 A body on its feet, reeling: it tips about over its own shoes (they stay where they are).
 * root: at the hips, `sole` over the floor. k: 0 … 4 how drunk. seed: so two of them don't do it in step.
 */
export function reel(root, k, t, { sole, walk = 0, sit = 0, seed = 0 }) {
  root.rotation.order = 'YXZ';
  const a = (smooth(0.6, 2, k) * 0.03 + smooth(2, 4, k) * 0.11) * (1 - 0.75 * sit) * (1 + 0.35 * walk);
  const z = a > 0 ? wander(t * (1 + 0.5 * walk), seed) * a : 0;
  root.rotation.z = z;
  if (!z || sit > 0.5) return z;
  const slip = Math.sin(z) * sole;
  root.position.x -= Math.cos(root.rotation.y) * slip;
  root.position.z += Math.sin(root.rotation.y) * slip;
  return z;
}

/**
 * 👀 Somebody watching you reel past. g: their { on, x, y } (x, y: their head's turn, and it's changed in
 * place). k: 0 … 4 how drunk you look. off: how far round you are from the way they face. far: how far
 * away, in eye heights. Buzzed or drunk, they have a laugh; wasted, they shake their heads.
 */
export function gawp(g, k, dt, t, { off, far }) {
  const a = Math.atan2(Math.sin(off), Math.cos(off));
  // (nobody screws their head right round for it; and once they're looking they look a bit longer)
  const see = k > 1.5 && far < (g.on > 0.5 ? 4.5 : 3.8) && Math.abs(a) < (g.on > 0.5 ? 2 : 1.7);
  g.on += ((see ? 1 : 0) - g.on) * (1 - Math.exp(-dt * 3));
  if (g.on < 0.002) return (g.on = g.x = g.y = 0), g;
  const worry = smooth(3.2, 3.8, k);
  const now = smooth(0.1, 0.5, Math.sin(t * 0.6)); // (on and off: it's not that funny)
  const ha = now * (1 - worry), tut = now * worry;
  const y = (see ? clamp(a, -1.1, 1.1) : 0) + tut * 0.16 * Math.sin(t * 4.2);
  const x = ha * (-0.14 + 0.07 * Math.sin(t * 15)) + tut * 0.1;
  const e = 1 - Math.exp(-dt * 7);
  g.y += (y * g.on - g.y) * e;
  g.x += (x * g.on - g.x) * (1 - Math.exp(-dt * 20));
  return g;
}
