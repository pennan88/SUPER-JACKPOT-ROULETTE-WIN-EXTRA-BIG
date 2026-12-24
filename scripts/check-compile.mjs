// 🧵 The one line for the GPU (js/compile.js), with a pretend GPU that takes its time over every shader:
// never too many in the making at once, what's happening to you first, what's for later only once
// an event's over, and a shader that never gets done holds nobody up for ever.
//   node scripts/check-compile.mjs

import assert from 'node:assert/strict';

globalThis.window = globalThis;
Object.defineProperty(globalThis, 'navigator', { value: { hardwareConcurrency: 6 }, configurable: true });
const { patient, minding, toMake, inTurn, quietTurn, pressing, myTurn, leaveLine, handedOver, inTheMaking, roomToMake, notYet, gpuFree } = await import('../js/compile.js');

const nap = (ms) => new Promise((ok) => setTimeout(ok, ms));
const state = { curtain: false, event: 0 };
minding(() => state.curtain, () => false, () => state.event && performance.now() - state.event + 1);

// ---------- a pretend GPU ----------
const all = [];
const props = new Map();
const gl = { SIGNALED: 1, fenceSync: () => ({}), getSyncParameter: () => 1, deleteSync() {}, flush() {} };
const r = patient({
  properties: { get: (m) => props.get(m) ?? (props.set(m, { programs: new Map() }), props.get(m)) },
  extensions: { get: () => ({}) },
  getContext: () => gl,
  compile(what) {
    const mats = new Set();
    what.traverse(({ material: m }) => {
      const p = { program: {}, at: performance.now() + m.takes, isReady: () => performance.now() >= p.at, getUniforms() {}, getAttributes() {} };
      all.push(p);
      r.properties.get(m).programs.set('it', p);
      mats.add(m);
    });
    return mats;
  },
  compileAsync() {},
});
const atIt = () => all.filter((p) => !p.isReady()).length;
let most = 0;
const make = (takes) => {
  const job = r.compileAsync({ traverse: (f) => f({ material: { takes } }) }, null);
  handedOver(r);
  most = Math.max(most, atIt());
  return job;
};
async function lots(n, takes, who, rank) {
  const jobs = [];
  for (let i = 0; i < n; i++) {
    await toMake(who, () => rank);
    jobs.push(make(takes));
  }
  await Promise.all(jobs);
  leaveLine(who);
  return performance.now();
}

// 1. how many at once
for (const [rank, cap] of [[1, 1], [1.5, 2], [2, 2], [3, 3], [4, 3]]) {
  most = 0;
  await lots(8, 40, `rank ${rank}`, rank);
  assert.equal(most, cap, `rank ${rank}: ${cap} in the making at once`);
}

// 2. everybody at once: still no more than that, and what's happening to you is done first
most = 0;
const [apps, hall, kitchen] = await Promise.all([lots(6, 40, 'the apps', 1), lots(6, 40, 'the hall', 1.5), lots(12, 40, 'the kitchen', 3)]);
assert.ok(most <= 3, `three at once, whoever asks (${most})`);
assert.ok(kitchen < hall && hall < apps, 'the kitchen, then the hall, then the apps');

// 3. what's for later waits till the event's over, and so does the hall while you're only just there
state.event = performance.now();
let over = false;
const waiting = lots(1, 5, 'an app', 1).then(() => (over = true));
assert.equal(myTurn('the hall', 1.5), false, 'the hall waits while you are only just arriving');
await lots(3, 20, 'the heist', 3);
await nap(300);
assert.equal(over, false, 'the app waits for the event');
state.event = performance.now() - 30000;
await nap(20);
assert.equal(myTurn('the hall', 1.5), true, 'the hall gets on with it once you have settled in');
assert.equal(roomToMake(1.5), true);
leaveLine('the hall');
await nap(150);
assert.equal(over, false, 'the app still waits');
state.event = 0;
await waiting;

// 4. behind the curtain: flat out
state.curtain = true;
for (let i = 0; i < 10; i++) assert.equal(roomToMake(1), true), make(50);
assert.ok(atIt() >= 9, 'no cap behind the curtain');
state.curtain = false;
assert.equal(roomToMake(3), false, '…and what it left counts once it lifts');
await nap(80);
assert.equal(inTheMaking(), 0);

// 5. one that never gets done
make(1e9);
assert.equal(roomToMake(1), false);
const t0 = performance.now();
await lots(2, 20, 'the next one', 1);
const waited = performance.now() - t0;
assert.ok(waited > 3000 && waited < 7000, `a stuck one is given up on (${Math.round(waited)} ms)`);

// 6. one that's thrown away while it's being made
make(1e9);
all.at(-1).program = undefined;
await nap(10);
assert.equal(inTheMaking(), 0, 'thrown away: not counted');

// 7. a browser with its hands full: a quiet moment only every second and a half. Whoever's waiting for one
// keeps their place in the line, and gets all their turns before the next one's
const quiet = globalThis.requestIdleCallback;
const never = [];
globalThis.requestIdleCallback = (fn) => setTimeout(() => fn({ didTimeout: true, timeRemaining: () => 0 }), 1500);
let rivalAt = 0;
const goes = [];
let rival = null;
for (let i = 0; i < 3; i++) {
  await quietTurn('the medals', () => 1, { makes: () => true, wait: 2000 });
  goes.push(performance.now());
  make(20);
  rival ??= inTurn('the apps', () => 1).then(() => (rivalAt = performance.now()));
  assert.equal(rivalAt, 0, 'nobody else at the same rank gets in between');
}
leaveLine('the medals');
await rival;
leaveLine('the apps');
assert.ok(rivalAt > goes[2], 'the apps come after');
// …and it isn't waited for any longer than you said (twice that, if the browser doesn't keep to it)
let t1 = performance.now();
for (let i = 0; i < 3; i++) await quietTurn('the medals', () => 1);
assert.ok(performance.now() - t1 < 2500, `three goes in ${Math.round(performance.now() - t1)} ms`);
// what's happening to you doesn't wait for one at all, not even if it only starts while you're waiting
t1 = performance.now();
let rank = 1;
setTimeout(() => (rank = 3.5), 100);
await quietTurn('the medals', () => rank, { wait: 2000 });
assert.ok(performance.now() - t1 < 400, 'a win on: now');
leaveLine('the medals');

// 8. …and what you're looking at has its shaders asked about without one, too
globalThis.requestIdleCallback = (fn) => never.push(fn);
await nap(1700); // (whoever was still waiting for one the old way has had it)
let seen = false;
const app = make(20).then(() => (seen = true));
await nap(300);
assert.equal(seen, false, 'nobody looking: it waits for a quiet moment');
const spare = setInterval(() => never.splice(0).forEach((fn) => fn({ didTimeout: false, timeRemaining: () => 10 })), 10);
await app;
clearInterval(spare);
seen = false;
const map = make(20).then(() => (seen = true));
const look = setInterval(() => pressing(r), 16);
await Promise.race([map, nap(1000)]);
clearInterval(look);
assert.equal(seen, true, 'on the screen in your hand: straight away');
globalThis.requestIdleCallback = quiet;

// 9. made isn't ready: a card (powerups3d.js) isn't drawn till its shader's been asked about as well
await nap(350); // (nobody looking at anything any more)
const card = { takes: 20 };
globalThis.requestIdleCallback = (fn) => never.push(fn);
r.compile({ traverse: (f) => f({ material: card }) }, null);
await nap(60);
assert.ok(all.at(-1).isReady() && notYet(r, card), 'made, but nobody has asked: not yet');
state.curtain = true;
assert.equal(notYet(r, card), false, '…though behind the curtain made will do');
state.curtain = false;
const ask = setInterval(() => never.splice(0).forEach((fn) => fn({ didTimeout: false, timeRemaining: () => 10 })), 10);
await nap(300);
clearInterval(ask);
assert.equal(notYet(r, card), false, 'asked: ready');
globalThis.requestIdleCallback = quiet;

// 10. the GPU's through what it was handed, or it isn't: whoever wants to can look
const { getSyncParameter } = gl;
gl.getSyncParameter = () => 0;
handedOver(r);
assert.equal(gpuFree(), false, 'still at it');
gl.getSyncParameter = getSyncParameter;
assert.equal(gpuFree(), true, 'through it');

console.log('✅ one line for the GPU: never too many at once, the event first, nobody waits for ever');
process.exit(0);
