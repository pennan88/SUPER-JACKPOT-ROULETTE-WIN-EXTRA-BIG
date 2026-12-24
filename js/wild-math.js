// 🌪️ WILD NIGHT's clock: one hour a day, and it's a whole hour of YOU being here. It only runs while the
// casino does (shut the laptop and it waits), and it's kept: reload in the middle of it, or go home to
// bed, and what's left of it is still yours. (No three.js: scripts/check-worldcards.mjs runs this in node.)

import { ATRIUM, BAR, CRAPS, ROTUNDA, SIDE_PITS } from './floorplan.js';

export const SETTLE_IN = 25; // seconds you get to take your coat off before it kicks off
const SAVE_EVERY = 5;

/**
 * @param saved      what was in fr.wildnight: { left } (seconds)
 * @param save(s)    keep it
 * @param start()    today's: true once a day, and then it's used up (powerups.once)
 */
export function createWildClock({ saved = null, save = () => {}, start = () => false } = {}) {
  let left = Number.isFinite(saved?.left) ? Math.max(0, saved.left) : 0;
  let wait = 0;
  let since = 0;
  const put = () => ((since = 0), save({ left: Math.ceil(left) }));
  return {
    left: () => left,
    on: () => left > 0,
    /** dt: seconds gone by. has: you own the card. free: nothing's got hold of you. secs: how long it lasts.
     *  Says 'start' or 'end' on the tick it does. */
    tick(dt, { has, free = true, secs = 3600 }) {
      if (!has) return null; // (handed the card back? it waits with it)
      if (left > 0) {
        left = Math.max(0, left - dt);
        if (left > 0 && (since += dt) < SAVE_EVERY) return null;
        put();
        return left > 0 ? null : 'end';
      }
      if (!free || (wait += dt) < SETTLE_IN) return null;
      wait = 0; // (used up already? ask again in a bit: it might be past midnight by then)
      if (!start()) return null;
      left = secs;
      put();
      return 'start';
    },
    /** 🧪 set what's left of it. */
    set(secs) {
      left = Math.max(0, secs);
      put();
    },
  };
}

// ---------- where the storm goes (storm3d.js) ----------
/** How far out from its middle the cloud reaches. */
export const CLOUD = 22;
/** Round and round the atrium, two and a half minutes a lap: outside the rotunda (there's no ceiling to hang
 *  from under the dome), inside the columns and the gallery. t in seconds → [x, z] */
export function stormAt(t) {
  const a = t * 0.042;
  return [ROTUNDA.x + Math.sin(a) * 132, (ATRIUM.z0 + ATRIUM.z1) / 2 - 2.5 + Math.cos(a) * 82.5];
}
// what hangs lower than the ceiling: the signs over the pits and the craps, and the bar's roof [x, z, half w, half d]
const LOW = [
  ...SIDE_PITS.map((p) => [p.x, p.z, 11, 1]),
  [0, CRAPS.at[0][1] - 24, 9, 1],
  [(BAR.x0 + BAR.x1) / 2, BAR.z, (BAR.x1 - BAR.x0) / 2 + 1, BAR.deep],
];
/** How high over the carpet its tip hangs: over your hat, and it hops over a sign. */
export function stormFoot(x, z) {
  const near = Math.min(...LOW.map(([cx, cz, w, d]) => Math.hypot(Math.max(0, Math.abs(x - cx) - w), Math.max(0, Math.abs(z - cz) - d))));
  const k = Math.min(1, Math.max(0, (24 - near) / 16));
  return 24 + 14 * k * k * (3 - 2 * k);
}
