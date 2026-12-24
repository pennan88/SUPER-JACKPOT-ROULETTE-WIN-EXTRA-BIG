// 💥 The maths of a casino brawl (brawl.js): who your fist or your bullet finds, the golden gun's four
// bullets and its long way back to its stand, how many punches you can take, and what the casino says
// when you're dead. No three.js and no DOM: scripts/check-brawl.mjs checks it.

export const HP = 3; // punches you can take
export const REGEN_MS = 8000; // one comes back every this long
export const BULLETS = 4;
export const GUN_BACK_MS = 15 * 60 * 1000; // after its last bullet the gun's gone this long
export const DEAD_MS = 4500; // on the carpet, then up again at your spot at the table
export const SAFE_MS = 3000; // and nobody can touch you for a moment after that

// ---------- 👊 whose turn it is: right, left, right, left ----------
// One number goes round the room (online.js swing: it only ever goes up, and starts over at 1000), and
// it says which hand too: odd's a right, even's a left. A shot counts for two, so your fists keep their turn.
export const PUNCH_S = 0.3; // between one punch and the next (the room server won't take them faster than 0.25)
export const nextSwing = (n, shot = false) => (n + (shot ? 2 : 1)) % 1000;
/** Which hand punch number n was: 0 the right, 1 the left. */
export const sideOf = (n) => (n % 2 ? 0 : 1);
/** How many punches (or shots) somebody's thrown between two words from them. */
export function thrown(was, now, shots = false) {
  const n = (((now - was) % 1000) + 1000) % 1000;
  return shots ? Math.ceil(n / 2) : n;
}

// ---------- 🛡️ the block ----------
export const PARRY_MS = 280; // your arms went up this short a while before it landed: that's timing…
export const COUNTER_MS = 900; // …and for this long after, the one you throw back is a big one
/** What a hit does to somebody with their arms up (since `upAt`, or not: null) → 'hit' | 'block' | 'parry'.
 *  Arms stop a fist. They don't stop a bullet. */
export function outcome(kind, upAt, now) {
  if (kind !== 'punch' || upAt == null) return 'hit';
  return now - upAt <= PARRY_MS ? 'parry' : 'block';
}

/**
 * The nearest person a shot finds. o: where it's fired from, d: its direction (unit), both {x, y, z}.
 * people: [{ at: {x, y, z} (their hips), k (how big they are: an avatar unit in hall units) }].
 * Everybody's a standing cylinder, feet to the top of the head. → { i, dist } | null
 */
export function aimAt(o, d, people, far = Infinity) {
  const hh = d.x * d.x + d.z * d.z;
  if (hh < 1e-9) return null; // straight up or down: nobody's there
  let best = null;
  people.forEach((p, i) => {
    const t = ((p.at.x - o.x) * d.x + (p.at.z - o.z) * d.z) / hh;
    if (t < 0 || t > far) return;
    const side = Math.hypot(o.x + d.x * t - p.at.x, o.z + d.z * t - p.at.z);
    const y = o.y + d.y * t;
    if (side < 0.55 * p.k && y > p.at.y - 1.55 * p.k && y < p.at.y + 2.6 * p.k && (!best || t < best.dist)) best = { i, dist: t };
  });
  return best;
}

/** The person your fist finds: in reach and roughly in front of you. pos {x, z}, yaw (0 faces -z). → index | -1 */
export function punchAt(pos, yaw, people, reach, cone = 0.7) {
  const fx = -Math.sin(yaw);
  const fz = -Math.cos(yaw);
  let best = -1;
  let bestD = Infinity;
  people.forEach((p, i) => {
    const dx = p.at.x - pos.x;
    const dz = p.at.z - pos.z;
    const dist = Math.hypot(dx, dz);
    if (dist > reach + 0.55 * p.k || dist < 1e-6) return;
    if (Math.acos(Math.max(-1, Math.min(1, (dx * fx + dz * fz) / dist))) > cone) return;
    if (dist < bestD) (bestD = dist), (best = i);
  });
  return best;
}

// ---------- 🔫 the gun: on its stand, in your hand (with how many bullets), or gone for a while ----------
/** saved: what's in localStorage ({ ammo } in your hand, { back } gone till then, or nothing). */
export function gunState(saved, now, bullets = BULLETS) {
  if (saved?.back > now) return { where: 'gone', left: saved.back - now };
  if (saved?.ammo > 0) return { where: 'hand', ammo: Math.min(bullets, saved.ammo | 0) };
  return { where: 'stand' };
}
export const takeGun = (bullets = BULLETS) => ({ ammo: bullets });
/** One bullet fired: the last one sends it back where guns go. */
export function fired(saved, now, back = GUN_BACK_MS) {
  const ammo = (saved?.ammo | 0) - 1;
  return ammo > 0 ? { ammo } : { back: now + back };
}
/** Dropped it (you died with it): it's gone for the full wait, the same as an empty one. */
export const dropped = (now, back = GUN_BACK_MS) => ({ back: now + back });
/** 🔫 Golden Reload, the moment you keep it: the two extra are in the drum already, and half the wait that's left is gone. */
export function reloaded(saved, now, { bullets, back }) {
  if (saved?.back > now) return { back: now + ((saved.back - now) * back) / GUN_BACK_MS };
  if (saved?.ammo > 0) return { ammo: Math.min(bullets, saved.ammo + bullets - BULLETS) };
  return saved;
}

/** 14:59 */
export function clock(ms) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

// ---------- ❤️ you ----------
export const hurt = (hp, kind) => (kind === 'shot' ? 0 : Math.max(0, hp - 1));
/** hp after `ms` of nobody hitting you */
export const healed = (hp, ms, most = HP) => Math.min(most, hp + Math.floor(ms / REGEN_MS));

// ---------- 💀 what the casino says ----------
const pick = (a, rnd) => a[Math.floor(rnd() * a.length) % a.length];
const DEATH = {
  shot: [
    (n) => `${n} shot you. In a casino. With 400 cameras.`,
    (n) => `You've been shot by ${n}. The house still wins.`,
    (n) => `Cause of death: ${n} and a golden revolver.`,
    (n) => `${n} shot you. Your chips are fine. Your dignity is not.`,
    (n) => `RIP. ${n} shot you for absolutely no reason.`,
    (n) => `You died. ${n} did it. Your bar tab survived.`,
    (n) => `Shot by ${n}. Grandma says you had it coming.`,
  ],
  punch: [
    (n) => `${n} knocked you out. Grandma saw everything.`,
    (n, times) => `Out cold. ${n} punched you ${times} times and you just stood there.`,
    (n) => `${n} beat you up. The waiter didn't even look up.`,
    (n) => `K.O.! ${n} wins. Nobody bet on you.`,
    (n) => `You were punched to death by ${n}. That's not how punching works.`,
    (n) => `${n} folded you like a bad hand.`,
  ],
};
export const COUNT = { 3: 'three', 4: 'four', 5: 'five', 6: 'six' };
const UNDER = [
  'Respawning at the roulette table. The casino has a very generous resurrection policy.',
  'Your soul has been comped. Back to the table.',
  'Respawning. Please keep gambling.',
  "The ambulance is a golf cart. It's taking you back to the table.",
  'You get one free resurrection per night. This was it. (It was not.)',
];
/** → [the big line, the small one under it] */
export function deathLines(by, kind, rnd = Math.random, punches = HP) {
  return [pick(DEATH[kind === 'shot' ? 'shot' : 'punch'], rnd)(by || 'Somebody', COUNT[punches] ?? punches), pick(UNDER, rnd)];
}

/** What the people you hit say about it (the waiter, the regulars at blackjack). */
export const OUCH = {
  waiterPunch: ['OW! My tray!', "That's coming out of your tip.", 'Not the face! I model!', "I'm telling the union.", 'I carry DRINKS, man.'],
  waiterShot: ["I'm taking my break. FOREVER.", 'I QUIT! (again)', 'Worth it for the insurance.', 'Tell my tray I loved it.'],
  botPunch: ['Hey! I was on a streak!', 'PIT BOSS!!', 'Do that again and I split.', 'Ow, my aces.', 'Rude. Very rude.'],
  botShot: ["I'M OUT. THIS TABLE IS CURSED.", 'Cashing out. FOREVER.', 'Nope nope nope nope', "I'll come back when they're gone.", 'Not worth the comps!'],
};
export const say = (list, rnd = Math.random) => pick(list, rnd);
