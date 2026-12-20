// 🦹 DAVE'S BIG SCORE, the maths: the group chat that plans it, the crew's perks, and the three
// stages of the night (lasers, the vault dial, the getaway), kept away from the 3D so
// `node scripts/check-heist.mjs` can run the heist a few hundred times before Dave does it once.

// ---------- 💬 the plan (Messages) ----------
export const SPINS_NEEDED = 12; // he waits until you've played a while. he's patient. for Dave.
export const IGNORE_MS = 10 * 60e3; // left on read this long: "fine i asked Rob"
export const ROB_MS = 30 * 60e3; // Rob is unreliable. Dave comes back.
export const COOLDOWN = 24 * 3600e3; // one big score a day. even Dave has limits (this one).
const ORDER = ['pitch', 'grandma', 'marco', 'date', 'ready'];

export const newPlan = () => ({ step: 'idle', t: 0, next: 0, spins: 0, crew: {} });
/** Dave texts "bro. i have a plan 🦹". */
export const canPitch = (s, met, now) => met && s.step === 'idle' && s.spins >= SPINS_NEEDED && now >= s.next;
/** The step after this one (no date, no lookout). */
export function nextStep(step, dating) {
  let i = ORDER.indexOf(step) + 1;
  if (ORDER[i] === 'date' && !dating) i++;
  return ORDER[i] || 'ready';
}
/** He's been waiting on you too long. */
export const ignored = (s, now) => s.step !== 'idle' && now - s.t > IGNORE_MS;

/** What the crew brings to the night. */
export function perks(crew = {}) {
  return {
    laserSpeed: crew.marco ? 0.8 : 1, // Marco put the lasers on eco mode (for a kebab): slower beams, further apart
    heatPerHit: crew.date ? 18 : 25, // the lookout distracts the guard
    lives: 2 + (crew.grandma ? 1 : 0), // Grandma has done this before. Nobody asks.
  };
}

// ---------- 🔦 stage 1: the laser corridor ----------
export const CORRIDOR_T = 26; // seconds
export const X_MAX = 1.2; // how far left/right you can go
export const MOVE = 3.2; // how fast you sidestep (per second, keys)
export const ACT_T = 0.75; // a jump or a duck lasts this long
export const BEAM_SPEED = 9; // world units per second (× laserSpeed)
export const GAP = 0.9; // the gap in a laser wall
export const BEAMS = ['low', 'high', 'wall'];

/**
 * Beams in order of arrival: low (jump it), high (duck it), wall (find the gap as it slides).
 * speed: the lasers' speed (perks().laserSpeed). On Marco's eco mode they really are slower: more
 * time between beams, and the gaps in the walls slide slower (not just drawn that way).
 */
export function laserPlan(rng = Math.random, speed = 1) {
  const out = [];
  let at = 2.5;
  while (at < CORRIDOR_T - 1.2) {
    let kind = BEAMS[(rng() * 3) | 0];
    if (out.length >= 2 && out.at(-1).kind === kind && out.at(-2).kind === kind) kind = BEAMS[(BEAMS.indexOf(kind) + 1) % 3];
    out.push({ at, kind, w: (0.8 + rng() * 0.6) * speed, phase: rng() * Math.PI * 2, done: false });
    at += (1.7 + rng() * 0.6) / speed;
  }
  return out;
}
/** Where a laser wall's gap is at time t. */
export const gapX = (b, t) => Math.sin(t * b.w + b.phase) * 0.8;
/** How high your feet are mid-jump (0…1). */
export const jumpH = (c) => (c.act === 'jump' ? Math.sin(Math.PI * Math.min(1, c.actT / ACT_T)) : 0);
/** Did this beam get you, the moment it reached you? */
export function laserHit(b, c, t) {
  if (b.kind === 'low') return jumpH(c) < 0.4;
  if (b.kind === 'high') return c.act !== 'duck';
  return Math.abs(c.x - gapX(b, t)) > GAP / 2 - 0.12;
}

export const newCorridor = (rng = Math.random, speed = 1) => ({ t: 0, x: 0, act: null, actT: 0, beams: laserPlan(rng, speed), hits: 0 });
/**
 * One tick. u: sidestep (-1…1), or x: where your drag put you; act: 'jump' | 'duck' to start one.
 * Returns the beams that reached you this tick: [{ beam, hit }].
 */
export function corridorStep(c, dt, { u = 0, x = null, act = null } = {}) {
  c.t += dt;
  c.x = Math.max(-X_MAX, Math.min(X_MAX, x ?? c.x + u * MOVE * dt));
  if (act && !c.act) (c.act = act), (c.actT = 0);
  if (c.act && (c.actT += dt) >= ACT_T) c.act = null;
  const out = [];
  for (const b of c.beams) {
    if (b.done || c.t < b.at) continue;
    b.done = true;
    const hit = laserHit(b, c, c.t);
    if (hit) c.hits++;
    out.push({ beam: b, hit });
  }
  return out;
}

// ---------- 🔐 stage 2: the vault dial ----------
export const NUMS = 37; // a roulette wheel's worth. Dave insisted.
export const STEP = (Math.PI * 2) / NUMS;
export const HOLD = 0.6; // seconds on the right number before it locks in
export const DIAL_T = 35; // after this the alarm starts warming up
export const OVERTIME_HEAT = 6; // heat per second once you're slow
const mod = (n, m) => ((n % m) + m) % m;
/** The number under the pointer at dial angle a. */
export const numAt = (a) => mod(Math.round(a / STEP), NUMS);
/** Drunk hands: the dial drifts on its own (radians per second). */
export const drift = (t, drunk) => drunk * 0.22 * (Math.sin(t * 1.3) + 0.6 * Math.sin(t * 3.1 + 1));

export const newDial = (code) => ({ t: 0, a: 0, code, i: 0, hold: 0, last: numAt(0) });
/**
 * One tick: da is how far you turned it. Returns what you felt: 'tick' (a number went by), 'click'
 * (the right one), 'lock' (held long enough), 'open' (all three).
 */
export function dialStep(d, dt, da, drunk = 0) {
  d.t += dt;
  d.a += da + drift(d.t, drunk) * dt;
  const n = numAt(d.a);
  const ev = [];
  if (n !== d.last) ev.push(n === d.code[d.i] ? 'click' : 'tick');
  d.last = n;
  if (d.i < d.code.length && n === d.code[d.i]) {
    if ((d.hold += dt) >= HOLD) {
      d.i++;
      d.hold = 0;
      ev.push(d.i >= d.code.length ? 'open' : 'lock');
    }
  } else d.hold = 0;
  return ev;
}
/** The code is your last 3 roulette numbers (oldest first); missing ones are made up, and smudged. */
export function napkin(history, rng = Math.random) {
  const real = history.slice(0, 3).reverse();
  const code = [...real];
  while (code.length < 3) code.push((rng() * NUMS) | 0);
  // Dave's beer always lands on the last one, plus anything he made up
  const smudged = code.map((_, i) => i >= real.length || i === 2);
  return { code, smudged };
}

// ---------- 🛵 stage 3: the getaway ----------
export const GETAWAY_T = 28;
export const LANES = [-1.3, 0, 1.3];
export const SCOOT_SPEED = 12; // world units per second. Grandma's scooter, derestricted.
export const OBSTACLES = ['guard', 'waiter', 'sign'];

/** What's in the aisle: never all three lanes at once, closer together as you go. */
export function aislePlan(rng = Math.random) {
  const out = [];
  let at = 2;
  while (at < GETAWAY_T - 1) {
    const lane = (rng() * 3) | 0;
    out.push({ at, lane, kind: OBSTACLES[(rng() * 3) | 0], done: false });
    if (at > 8 && rng() < 0.35) out.push({ at, lane: (lane + 1 + ((rng() * 2) | 0)) % 3, kind: OBSTACLES[(rng() * 3) | 0], done: false });
    at += 1.5 - 0.6 * (at / GETAWAY_T) + rng() * 0.3;
  }
  return out;
}

export const newGetaway = (lives, rng = Math.random) => ({ t: 0, lane: 1, lives, obstacles: aislePlan(rng) });
/** One tick: returns the obstacles that reached you: [{ ob, hit }]. */
export function getawayStep(g, dt) {
  g.t += dt;
  const out = [];
  for (const ob of g.obstacles) {
    if (ob.done || g.t < ob.at) continue;
    ob.done = true;
    const hit = ob.lane === g.lane;
    if (hit) g.lives--;
    out.push({ ob, hit });
  }
  return out;
}

// ---------- 💰 the take ----------
export const LOOT_CAP = 5000;
/** Chips for a clean getaway: up to 10× a typical bet (at least $1,000, at most $5,000), by how clean. */
export function loot({ heat, lives, maxLives, typical }) {
  const cap = Math.max(1000, Math.min(LOOT_CAP, 10 * typical));
  const p = 0.35 + 0.35 * (1 - Math.min(100, heat) / 100) + 0.3 * (Math.max(0, lives) / maxLives);
  return Math.round((cap * p) / 10) * 10;
}
/** Dave's cut, "for expenses". He'll owe it to you. */
export const daveCut = (amount) => Math.round(amount * 0.1);
