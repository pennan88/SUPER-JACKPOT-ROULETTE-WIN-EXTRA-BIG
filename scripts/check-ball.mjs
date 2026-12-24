// Self-check for the 🎱 roulette ball: node scripts/check-ball.mjs
// The ball always ends in the pocket that gets paid: a run that lands there, or (out of time) the
// closest miss nudged onto it without the ball's path in the bowl changing at all. The planner works
// in slices (so it can share a thread), and the worker answers what it's asked. Seeded: the same every run.
import assert from 'node:assert/strict';
import {
  N, STEP, FPS, R_OUT, LAUNCH_T, simulate, planner, planSpin, nudge, nudgeCost, wheelAt, wheelPhase,
} from '../js/ballphysics.js';

function seeded(a) {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rng = seeded(7);
const pocketOf = (rel) => ((Math.round(rel / STEP) % N) + N) % N;
const lastRel = (plan) => plan.frames[plan.frames.length - 3];
const base = () => ({ phi0: rng() * 6.28, idle: 0.3, rel0: Math.floor(rng() * N) * STEP, rand: rng });

// ---------- a plan ends where it says, on the pocket asked for ----------
for (let pocket = 0; pocket < N; pocket++) {
  const plan = planSpin({ ...base(), pocket, budgetMs: 4000 });
  assert.ok(plan, 'a plan turns up');
  assert.equal(plan.pocket, pocket, 'lands on the pocket asked for');
  assert.equal(pocketOf(plan.endRel), pocket, 'endRel is in that pocket');
  assert.ok(Math.abs(lastRel(plan) - plan.endRel) < 1e-9, 'the last frame is the resting spot');
  assert.ok(plan.T >= 6 && plan.T <= 12.6, 'a run of the usual length');
}

// ---------- nudge: the wheel takes the extra turn, the ball's path in the bowl doesn't move ----------
let nudged = 0;
for (let k = 0; k < 40; k++) {
  const o = base();
  const sim = simulate({ ...o, omega0: 2.4 + rng() * 0.6, launch: 7.5 + rng() * 2.5 });
  if (!sim.ok) continue;
  for (const want of [(sim.pocket + 1) % N, (sim.pocket + N - 1) % N, (sim.pocket + 18) % N, sim.pocket]) {
    const nd = nudgeCost(sim, want);
    if (!nd) continue;
    const plan = nudge(sim, want, nd);
    nudged++;
    assert.equal(plan.pocket, want);
    assert.equal(pocketOf(plan.endRel), want, 'the nudged run ends in the pocket asked for');
    assert.equal(pocketOf(lastRel(plan)), want, '...and so does its last frame');
    assert.notEqual(plan.frames, sim.frames, 'the original run is left alone');
    const d = nd.m * STEP;
    const n = sim.frames.length / 3;
    for (let i = 0; i < n; i++) {
      const t = i / FPS;
      const was = wheelAt(sim.phi0, sim.omega0, sim.idle, t).phi + sim.frames[i * 3];
      const now = wheelPhase(plan, t).phi + plan.frames[i * 3];
      assert.ok(Math.abs(was - now) < 1e-9, 'the ball is exactly where it was in the bowl');
      const extra = plan.frames[i * 3] - sim.frames[i * 3];
      // anywhere the ball could touch the rotor, the wheel is a whole number of pockets round
      if (sim.frames[i * 3 + 1] <= R_OUT + 0.03 || t < LAUNCH_T) {
        assert.ok(Math.abs(extra) < 1e-9 || Math.abs(extra - d) < 1e-9, 'never half a pocket out while on the rotor');
      }
    }
    assert.ok(plan.nudge.t0 >= LAUNCH_T - 1e-9 && plan.nudge.t1 - plan.nudge.t0 >= 1, 'the turn is spread over a second or more');
  }
}
assert.ok(nudged > 50, `enough runs to nudge (${nudged})`);

// ---------- out of budget: still the pocket asked for (SPEC 21, bug 2) ----------
for (let pocket = 0; pocket < N; pocket++) {
  const plan = planSpin({ ...base(), pocket, budgetMs: 0 });
  assert.equal(plan.pocket, pocket, 'no time at all and the ball still lands on the number');
  assert.equal(pocketOf(lastRel(plan)), pocket);
}
{
  // with the usual solo budget a nudge (when one's needed) is next to nothing on the wheel
  const costs = [];
  for (let k = 0; k < 12; k++) {
    const o = { ...base(), pocket: Math.floor(rng() * N) };
    const step = planner({ ...o, budgetMs: 250 });
    const plan = step();
    if (plan.nudge) costs.push(Math.abs(plan.nudge.d) / (plan.nudge.t1 - plan.nudge.t0));
  }
  assert.ok(costs.every((c) => c < 0.5), 'a nudge barely changes the wheel speed');
}

// ---------- slices: the planner gives the thread back ----------
{
  // (one lucky ball can land within the first millisecond, a dozen in a row never do)
  let slices = 0;
  for (let pocket = 0; pocket < 12; pocket++) {
    const step = planner({ ...base(), pocket, budgetMs: 4000 });
    let plan;
    while ((plan = step(1)) === undefined) slices++;
    assert.equal(plan.pocket, pocket);
  }
  assert.ok(slices > 0, 'a 1 ms slice hands back before the job is done');
}

// ---------- the worker answers, on target, and a newer ask always gets its answer ----------
{
  const got = [];
  globalThis.self = { postMessage: (msg, transfer) => got.push({ msg, transfer }) };
  await import('../js/ballworker.js');
  const ask = (id, pocket) => self.onmessage({ data: { id, opts: { ...base(), rand: undefined, pocket, budgetMs: 250 } } });
  ask(1, 17);
  ask(2, 0);
  ask(3, 32);
  const t0 = Date.now();
  while (!got.some((g) => g.msg.id === 3) && Date.now() - t0 < 20000) await new Promise((r) => setTimeout(r, 5));
  const last = got.find((g) => g.msg.id === 3);
  assert.ok(last, 'the latest ask is answered');
  for (const { msg, transfer } of got) {
    const want = { 1: 17, 2: 0, 3: 32 }[msg.id];
    assert.equal(msg.plan.pocket, want, 'the worker plans the pocket it was asked for');
    assert.equal(transfer.length, 2, 'frames go over by transfer');
  }
  assert.equal(new Set(got.map((g) => g.msg.id)).size, got.length, 'one answer per ask at most');
}

console.log(`check-ball: ok (${nudged} nudges checked)`);
