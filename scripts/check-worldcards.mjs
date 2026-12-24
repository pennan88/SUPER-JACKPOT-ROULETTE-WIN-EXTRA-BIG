// Self-check for 🃏🏨 the power-ups out in the casino: node scripts/check-worldcards.mjs
// The wild hour's clock, XP, the wallet, the dream, a fight and the golden gun, each with no card and
// with the card at every rank. No card has to be exactly the game it always was.
import assert from 'node:assert/strict';
import { cardById, fxAt, textAt, createDeck, capFor } from '../js/powerups-math.js';
import { createWildClock, SETTLE_IN, CLOUD, stormAt, stormFoot } from '../js/wild-math.js';
import { ATRIUM, ATRIUM_COLUMN, BAR, ROTUNDA, SIDE_PITS } from '../js/floorplan.js';
import { createLevels } from '../js/levels.js';
import { createWallet, dailyLimit, RATE } from '../js/wallet.js';
import { ORDER, PRIZE_CAP, prizeFor, stakeFor, capped } from '../js/dream-math.js';
import { BULLETS, GUN_BACK_MS, HP, COUNT, takeGun, gunState, fired, dropped, reloaded, hurt, healed, deathLines } from '../js/brawl-math.js';

const fx = (id, rank = 1) => fxAt(cardById(id), rank);
const ranks = (id) => Array.from({ length: cardById(id).ranks }, (_, i) => i + 1);
const shelf = () => {
  const kept = {};
  return { kept, get: (k, d) => (k in kept ? JSON.parse(kept[k]) : d), set: (k, v) => (kept[k] = JSON.stringify(v)) };
};

// ---------- 🌪️ one hour a day ----------
{
  let now = new Date('2026-05-01T12:00:00').getTime();
  let kept = null;
  const deck = createDeck({ save: (s) => (kept = JSON.parse(JSON.stringify(s))), level: () => 10, now: () => now });
  let left = null;
  const clock = (d = deck) => createWildClock({ saved: left, save: (s) => (left = s), start: () => d.once('wildnight') });
  const run = (c, secs, more = {}) => {
    const said = [];
    for (let i = 0; i < secs * 2; i++) {
      now += 500;
      const n = c.tick(0.5, { has: deck.has('wildnight'), secs: fx('wildnight').lasts / 1000, ...more });
      if (n) said.push(n);
    }
    return said;
  };
  let c = clock();
  assert.deepEqual(run(c, 600), [], 'no card, no wild night');
  assert.equal(c.on(), false);
  deck.grant('wildnight', 1);
  assert.deepEqual(run(c, 120, { free: false }), [], 'it waits till nothing has hold of you');
  assert.deepEqual(run(c, SETTLE_IN + 1), ['start']);
  assert.ok(c.on());
  run(c, 1200);
  // shut the laptop in the middle of it: what's left is still there, and it doesn't start a second one
  const before = c.left();
  now += 3 * 3600e3;
  c = clock(createDeck({ saved: kept, save: (s) => (kept = JSON.parse(JSON.stringify(s))), level: () => 10, now: () => now }));
  assert.ok(Math.abs(c.left() - before) <= 6, `a reload lost ${before - c.left()} s of it`);
  assert.deepEqual(run(c, 2500), ['end'], 'an hour, and then it is over');
  assert.deepEqual(run(c, 3600), [], 'once a day is once a day');
  now += 24 * 3600e3;
  assert.deepEqual(run(c, SETTLE_IN + 1), ['start'], 'and tomorrow again');
  assert.equal(fx('wildnight').lasts, 3600e3);
  assert.equal(fx('wildnight').times, 2);
}

// ---------- 🌪️ …and the storm's got a ceiling to hang from, all the way round ----------
{
  for (let t = 0; t < 200; t += 0.25) {
    const [x, z] = stormAt(t);
    const where = `at ${Math.round(x)}, ${Math.round(z)}`;
    const inside = Math.min(x - ATRIUM.x0, ATRIUM.x1 - x, z - ATRIUM.z0, ATRIUM.z1 - z);
    assert.ok(inside > CLOUD + ATRIUM_COLUMN, `the cloud's in a column or the gallery ${where}`);
    assert.ok(Math.hypot(x - ROTUNDA.x, z - ROTUNDA.z) > CLOUD + ROTUNDA.r, `the cloud's under the dome ${where}`);
    assert.ok(Math.hypot(x - stormAt(t + 0.25)[0], z - stormAt(t + 0.25)[1]) < 2, 'it wanders, it does not run');
    assert.ok(Math.abs(stormFoot(x, z) - stormFoot(...stormAt(t + 0.25))) < 2, 'it hops, it does not jump');
  }
  assert.equal(stormFoot(-140, 20), 24);
  // (the bar's sign is 33.4 over the carpet, the pits' 35.8)
  assert.equal(stormFoot(0, BAR.z - BAR.deep - 5), 38);
  for (const p of SIDE_PITS) assert.equal(stormFoot(p.x + 12, p.z), 38);
}

// ---------- ⭐ XP ----------
{
  const gain = (more) => {
    const l = createLevels({ store: shelf(), ...(more == null ? {} : { more: () => more }) });
    for (let i = 0; i < 100; i++) l.bonus(5);
    const { level } = l.progress();
    let xp = l.progress().into;
    for (let k = 1; k < level; k++) xp += 100 + 40 * (k - 1);
    return xp;
  };
  assert.equal(gain(null), 500);
  assert.equal(gain(0), 500, 'no card, no difference');
  for (const r of ranks('learner')) {
    const got = gain(fx('learner', r).xp);
    assert.ok(Math.abs(got - 500 * (1 + fx('learner', r).xp)) <= 1, `learner ${r}: ${got}`);
    assert.ok(textAt(cardById('learner'), r).includes(`${Math.round(fx('learner', r).xp * 100)}%`));
  }
}

// ---------- 👛 the wallet ----------
{
  const plain = createWallet({ store: shelf(), level: () => 3 });
  assert.equal(plain.limit(), dailyLimit(3));
  assert.equal(plain.rate(), RATE);
  assert.equal(plain.withdraw(99999), dailyLimit(3));
  assert.equal(plain.left(), 0);
  for (const r of ranks('pockets')) {
    const store = shelf();
    const w = createWallet({ store, level: () => 3, more: () => fx('pockets', r).more });
    const more = r * 100;
    assert.equal(w.limit(), dailyLimit(3) + more, `pockets ${r}`);
    assert.equal(w.withdraw(99999), dailyLimit(3) + more);
    assert.equal(w.withdraw(1), 0, 'and not a dollar more');
    assert.equal(createWallet({ store, level: () => 3 }).left(), 0, 'reloaded without the card: nothing left, not less than nothing');
    assert.ok(textAt(cardById('pockets'), r).includes(`$${more}`));
  }
  assert.equal(fx('rate').chips, 9);
}

// ---------- 🌀 the dream ----------
{
  const cap = fx('lucid').prize;
  assert.equal(cap, 2 * PRIZE_CAP);
  for (const n of ORDER) {
    if (!n) {
      assert.equal(prizeFor(n, cap), prizeFor(n), "the house's own number is the house's");
      continue;
    }
    assert.equal(prizeFor(n), Math.min(PRIZE_CAP, stakeFor(n) * 35), 'no card: 35 to 1, as ever');
    assert.ok(prizeFor(n, cap) <= cap && prizeFor(n, cap) > prizeFor(n));
    assert.equal(capped(n, cap), capped(n));
  }
}

// ---------- 🥊🔫 a fight ----------
{
  assert.deepEqual(takeGun(), { ammo: BULLETS });
  assert.deepEqual(fired({ ammo: 1 }, 1000), { back: 1000 + GUN_BACK_MS });
  const { shots, wait } = fx('reload');
  const back = GUN_BACK_MS * wait;
  let g = takeGun(shots);
  let n = 0;
  while (gunState(g, 0, shots).where === 'hand') (g = fired(g, 0, back)), n++;
  assert.equal(n, shots, `the drum held ${n}`);
  assert.equal(g.back, back);
  assert.equal(dropped(0, back).back, back);
  // the moment you keep it
  assert.deepEqual(reloaded({ ammo: 2 }, 0, { bullets: shots, back }), { ammo: 2 + shots - BULLETS });
  assert.deepEqual(reloaded({ back: 1000 }, 0, { bullets: shots, back }), { back: 1000 * wait });
  assert.equal(reloaded(null, 0, { bullets: shots, back }), null);
  // (and its words say nothing about where)
  assert.ok(!/room|wall|painting|secret|hidden|find|found/i.test(textAt(cardById('reload'), 1)));

  const punches = fx('chin').punches;
  assert.equal(punches, 5);
  for (const most of [HP, punches]) {
    let hp = most;
    let hits = 0;
    while (hp > 0) (hp = hurt(hp)), hits++;
    assert.equal(hits, most, `${hits} punches, not ${most}`);
    assert.equal(healed(0, 1e9, most), most);
    assert.ok(deathLines('Dave', 'punch', () => 0.999, most).join(' ').length > 10);
    assert.ok(COUNT[most]);
  }
}

// ---------- 💵 one pot for all of them, and it says so ----------
{
  let now = new Date('2026-05-01T12:00:00').getTime();
  let kept;
  const save = (s) => (kept = JSON.parse(JSON.stringify(s)));
  const deck = createDeck({ save, level: () => 2, now: () => now });
  const pays = ['cookies', 'daveowes', 'loyalty', 'lucid', 'midas'];
  for (const id of pays) {
    assert.equal(deck.money(100, id), 0, `${id} paid without the card`);
    assert.ok(cardById(id).cap, `${id} pays, and is not marked as one that does`);
    deck.grant(id, 1);
  }
  let got = 0;
  for (let i = 0; i < 100; i++) got += deck.money(70, pays[i % pays.length]);
  assert.equal(got, capFor(2));
  assert.ok(pays.every((id) => deck.resting(id)));
  assert.ok(createDeck({ saved: kept, level: () => 2, now: () => now }).resting('cookies'), 'a reload is not a new day');
  now += 24 * 3600e3;
  assert.ok(!deck.resting('cookies'));
}

console.log('✅ The wild hour is an hour, the cage counts right, and five punches is five. Without a card nothing has changed.');
