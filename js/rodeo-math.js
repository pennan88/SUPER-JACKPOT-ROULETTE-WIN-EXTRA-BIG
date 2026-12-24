// 🐂 OL' PAYOUT's maths, kept away from the 3D so `node scripts/check-rodeo.mjs` can ride it a few
// hundred thousand times: the multiplier, how wild the bull gets, and one tick of a ride.
//
// Why you can't farm it: every buck has a small chance of being one the cabinet *really means*, and
// no amount of leaning saves you from that one. The chance is set so that, whenever you jump off,
// (your chance of still being on) × (the multiplier) never beats RTP. Leaning well only stops you
// losing MORE. Like every casino game, but with hay.

export const CAP = 50; // ×50: warranty expired
export const WARMUP = 1.2; // seconds of revving before the first buck (the multiplier waits too)
export const CAP_T = 26; // seconds of bucking to reach ×50
export const RTP = 0.97; // the most even a flawless rider with perfect timing gets back, on average
export const BUCK_DUR = 0.35; // how long one buck shoves you
export const CONTROL = 1.7; // how fast leaning moves you (lean per second, at full lean)
export const DRIFT = 0.7; // the further off-centre you are, the faster you slide off (× s.slide: 🩳 superglue pants)
export const STAGES = ['BUCK MODE', 'SPIN CYCLE', 'DISCO'];
export const EIGHT = 8; // seconds of bucking for the trophy

const A = 0.03;
const B = (Math.log(CAP) - A * CAP_T) / CAP_T ** 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** Seconds since the first buck. */
export const bucking = (t) => Math.max(0, t - WARMUP);
/** The multiplier t seconds after climbing on: ×1.00 until the first buck, then faster and faster. */
export const multiplier = (t) => Math.min(CAP, Math.exp(A * bucking(t) + B * bucking(t) ** 2));
/** A new stage every 4 seconds: BUCK MODE, SPIN CYCLE, DISCO. */
export const stageAt = (t) => Math.min(STAGES.length - 1, Math.floor(bucking(t) / 4));
/** Bucks come quicker, with less warning, and harder (all still survivable if you lean right). */
export function difficulty(t) {
  const w = clamp(bucking(t) / 20, 0, 1);
  return { gap: 1.25 - 0.55 * w, warn: 0.7 - 0.3 * w, strength: 0.4 + 0.2 * w };
}

export const newRide = (rng = Math.random) => ({ t: 0, x: 0, luck: 1, next: WARMUP, dir: rng() < 0.5 ? -1 : 1, push: 0, shove: 0, over: null });

/** A buck is coming: its direction (-1 left, 1 right) during the warning, otherwise 0. */
export const warning = (s) => (!s.over && s.t >= s.next - difficulty(s.t).warn ? s.dir : 0);

/**
 * One tick. u: how you lean (-1 left … 1 right); x is your lean, |x| ≥ 1 and you're off.
 * Sets s.over to 'tilt' (a buck nobody survives), 'thrown' (leaned wrong) or 'cap' (×50).
 * Returns the buck that landed this tick ({ dir, tilt }), if one did.
 * tilts = false never rolls the dice (s.luck is then your chance of still being on): for the self-check.
 */
export function step(s, dt, u, rng = Math.random, tilts = true) {
  if (s.over) return null;
  s.t += dt;
  let landed = null;
  if (s.t >= s.next) {
    const d = difficulty(s.t);
    const following = s.t + d.gap * (0.8 + 0.4 * rng());
    // your chance of still riding by the next buck: never more than RTP / the multiplier by then
    const luck = Math.min(s.luck, RTP / multiplier(following));
    landed = { dir: s.dir, tilt: tilts && rng() < 1 - luck / s.luck };
    s.luck = luck;
    s.push = BUCK_DUR;
    s.shove = (s.dir * d.strength) / BUCK_DUR;
    s.next = following;
    s.dir = rng() < 0.5 ? -1 : 1;
    if (landed.tilt) {
      s.over = 'tilt';
      return landed;
    }
  }
  const shove = s.push > 0 ? s.shove : 0;
  s.push -= dt;
  s.x += (DRIFT * (s.slide ?? 1) * s.x + shove + CONTROL * clamp(u, -1, 1)) * dt;
  if (Math.abs(s.x) >= 1) s.over = 'thrown';
  else if (multiplier(s.t) >= CAP) s.over = 'cap';
  return landed;
}

/** Drunk riding: your lean arrives late (and from Wasted on, backwards). */
export const inputLag = (drunk) => drunk * 0.07;
export const flipped = (drunk) => drunk >= 4;
