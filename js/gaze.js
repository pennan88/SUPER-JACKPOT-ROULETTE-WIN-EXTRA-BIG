// 👀 The lights go down, one lamp's left, and it's on you: people look round. Each in their own time, for as
// long as there's something to see, and then they get on with it. (And a clap for a card that's nothing
// to shout about.) powerups3d.js says when ('levelshow', events.js); whoever has people that can move asks
// in here how far round each of them has got. Just numbers, no three.js: check-strolls.mjs has a look.
//
//   p.eyes = bystander()                  one each
//   notice(p.eyes, secs)                  they've seen it (a moment from now)
//   carryOn(p.eyes)                       it's over (…and they go back to what they were doing)
//   applaud(p.eyes, secs)                 👏
//   watching(p.eyes, dt)                  every frame → how much they're looking, 0 … 1 (p.eyes.clap: clapping)
//   headTo(avatar, off, k), clapping(avatar, t, k)   …and what that looks like, on top of any pose

const { PI, abs, exp, max, min, random, sin } = Math;
const secsNow = () => performance.now() / 1000;
const ease = (v, to, rate, dt) => (abs(to - v) < 0.002 ? to : v + (to - v) * (1 - exp(-dt * rate)));

export const NEAR = 110; // hall units: from further off it's just a light going out somewhere
export const bystander = () => ({ from: 0, till: 0, clapFrom: 0, clapTill: 0, k: 0, clap: 0 });
export function notice(e, secs, now = secsNow()) {
  e.from = now + 0.12 + random() * 0.8;
  e.till = max(e.from + 0.8, now + secs + random() * 0.8);
}
export function carryOn(e, now = secsNow()) {
  e.till = min(e.till, now + random() * 0.8);
}
export function applaud(e, secs, now = secsNow()) {
  e.clapFrom = now + 0.1 + random() * 0.35;
  e.clapTill = e.clapFrom + secs * (0.75 + random() * 0.4);
}
export function watching(e, dt, now = secsNow()) {
  e.k = ease(e.k, now > e.from && now < e.till ? 1 : 0, 5, dt);
  e.clap = ease(e.clap, now > e.clapFrom && now < e.clapTill ? 1 : 0, 9, dt);
  return e.k;
}
/** The n of them nearest you (and no further off than far). where(p): { x, z }. */
export const nearest = (list, me, n, where = (p) => p, far = NEAR) =>
  list
    .map((p) => ({ p, d: Math.hypot(where(p).x - me.x, where(p).z - me.z) }))
    .filter(({ d }) => d < far)
    .sort((a, b) => a.d - b.d)
    .slice(0, n)
    .map(({ p }) => p);

/** An angle, the short way round. */
const round = (a) => a - PI * 2 * Math.round(a / (PI * 2));
/** Their head goes round to `off` (from straight ahead of them), as far as a neck does. */
export function headTo(a, off, k) {
  const r = a.head.rotation;
  const y = max(-1.15, min(1.15, round(off)));
  r.set(r.x * (1 - k), r.y + (y - r.y) * k, r.z * (1 - k));
}
/** 👏 (an avatar's arms, whatever they were doing) */
export function clapping(a, t, k) {
  const c = abs(sin(t * 9)) * 0.35;
  for (const [arm, s] of [[a.armL, 1], [a.armR, -1]]) {
    const r = arm.g.rotation;
    r.set(r.x + (-1.25 - r.x) * k, r.y * (1 - k), r.z + (s * (0.55 - c) - r.z) * k);
  }
}
