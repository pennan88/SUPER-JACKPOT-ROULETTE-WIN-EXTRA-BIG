// Self-check for 🃏 the power-ups: node scripts/check-powerups.mjs
// First the rules: 46 cards, 100,000 draws (always three, always three different parts of the casino,
// the rarities as designed), your deck through a reload, the draws you're owed, the daily cap.
// Then the money: every game played with no cards and with every card at its highest rank. What the
// cards pay under the daily cap is counted apart ("cards"), and what's left ("game") may never be
// more than the game gives back without them. That's played with a cap nobody could reach, so every
// card is at work on every single round; then a few days at level 10, to see the cap hold.
// Seeded: the same every run. (A minute or two.)
import assert from 'node:assert/strict';
import {
  CARDS, RARITIES, GOLD_EVERY, ARREARS, HAND, cardById, textAt, fxAt, capFor, drawHand, createDeck, neighbours, rouletteCards, goldNext, rewind, regrip,
} from '../js/powerups-math.js';
import { ORDER, PRIZE_CAP } from '../js/dream-math.js';
import { freeSpinsFor, newSpots, playSpin } from '../js/rush-math.js';
import { newRide, step as ride1, multiplier, CAP as RIDE_CAP, RTP as RIDE_RTP } from '../js/rodeo-math.js';
import { rack, launchTo, launchPoint, simulate as throwBall, wobble, tremble, daveAim, daveLevel, nearestCup, DMIN } from '../js/pong-math.js';
import { makeField, newGoat, goatRunner, newRace, stepRace, simulate as race, board, ENTRY, purse, roomField, roomRace } from '../js/goat-math.js';
import { WEDGES, MYSTERY, pickWedge, openBox, prizeValue, offer } from '../js/gameshow-math.js';

// mulberry32: a tiny seeded RNG
function seeded(a) {
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pct = (x) => (x * 100).toFixed(1).padStart(6) + '%';
const usd = (x) => '$' + Math.round(x).toLocaleString('en-US');
const FULL = Object.fromEntries(CARDS.map((c) => [c.id, c.ranks]));
const full = (level, more = {}) => createDeck({ saved: { cards: FULL, upTo: level }, level: () => level, ...more });
const none = (level, more = {}) => createDeck({ saved: { cards: {}, upTo: level }, level: () => level, ...more });

// ---------- 📜 the cards ----------
assert.equal(CARDS.length, 46, '46 cards');
for (const k of ['id', 'name', 'prop', 'emoji']) assert.equal(new Set(CARDS.map((c) => c[k])).size, 46, `every card has its own ${k}`);
assert.deepEqual(Object.keys(RARITIES).map((r) => CARDS.filter((c) => c.rarity === r).length), [15, 12, 12, 7], 'bronze, silver, gold, jackpot');
for (const c of CARDS) {
  assert.ok(c.area && c.name && RARITIES[c.rarity], c.id);
  assert.ok(c.ranks === 1 || c.ranks === 3, c.id);
  for (const v of [c.text, ...Object.values(c.fx)]) assert.ok(!Array.isArray(v) || v.length === c.ranks, `${c.id}: a value for each rank`);
  for (let r = 1; r <= c.ranks; r++) assert.ok(textAt(c, r).length <= 90, `${c.id}: short enough to read on a card`);
  assert.ok([null, 'pay', 'book'].includes(c.cap));
  if (c.cap === 'book') assert.ok(fxAt(c, 1).worth > 0, `${c.id}: books something`);
}
assert.ok(Math.abs(Object.values(RARITIES).reduce((s, r) => s + r.odds, 0) - 1) < 1e-9);
assert.ok(neighbours(0, 32) && neighbours(0, 26) && neighbours(26, 0) && !neighbours(0, 15));

// ---------- 🎲 100,000 draws ----------
{
  const rng = seeded(46);
  const N = 100000;
  const n = { bronze: 0, silver: 0, gold: 0, jackpot: 0 };
  const seen = new Set();
  for (let i = 0; i < N; i++) {
    const hand = drawHand({ level: 1 + (i % 4), rng });
    assert.equal(hand.length, HAND);
    assert.equal(new Set(hand.map((c) => c.area)).size, HAND, 'three different parts of the casino');
    for (const c of hand) n[c.rarity]++, seen.add(c.id);
  }
  console.log('🎲 100,000 draws:', Object.entries(n).map(([k, v]) => `${k} ${pct(v / N / HAND)} (${Math.round(RARITIES[k].odds * 100)}%)`).join('  '));
  for (const k of Object.keys(n)) assert.ok(Math.abs(n[k] / N / HAND - RARITIES[k].odds) < 0.01, `${k} is within 1% of the design`);
  assert.ok(!seen.has('reload') && seen.size === 45, 'everything turns up, bar the one from the room nobody talks about');
  let secret = 0;
  for (let i = 0; i < 20000; i++) {
    const hand = drawHand({ level: GOLD_EVERY * (1 + (i % 9)), found: true, rng });
    assert.ok(hand.some((c) => c.rarity === 'gold' || c.rarity === 'jackpot'), 'every fifth level has a gold card or better');
    assert.equal(new Set(hand.map((c) => c.area)).size, HAND);
    secret += hand.some((c) => c.id === 'reload');
  }
  assert.ok(secret > 0, '…and that one too, once you have been in there');
}

// ---------- 🗃️ your deck ----------
{
  // a whole career: draw till there's nothing left. Never a card you've all of, never two from one area
  let disk = null;
  let level = 1;
  const rng = seeded(7);
  const load = () => createDeck({ saved: disk && JSON.parse(disk), save: (s) => (disk = JSON.stringify(s)), level: () => level, rng });
  let deck = load();
  assert.equal(deck.pending(), 0, 'a new player is owed nothing');
  const heard = [];
  deck.onPick((e) => heard.push(e.card.id));
  let picks = 0;
  let kept2 = 0;
  for (let i = 0; i < 200; i++) {
    level++;
    deck.levelUp(level);
    deck.levelUp(level); // (told twice: still one draw)
    if (deck.pending() !== 1) break;
    const before = deck.owned();
    const h = deck.draw();
    if (!h) break;
    const open = CARDS.filter((c) => !c.secret && (before[c.id] || 0) < c.ranks);
    assert.equal(h.cards.length, Math.min(HAND, open.length), 'three cards, as long as there are three');
    for (const c of h.cards) assert.ok((before[c.id] || 0) < c.ranks, `${c.id}: you have all of that one`);
    const areas = new Set(h.cards.map((c) => c.area)).size;
    assert.equal(areas, Math.min(h.cards.length, new Set(open.map((c) => c.area)).size), 'three different areas, as long as there are three');
    assert.deepEqual(deck.draw(), h, 'no second tries');
    assert.deepEqual((deck = load()).hand(), h, '…and none by reloading either');
    deck.onPick((e) => heard.push(e.card.id));
    assert.equal(deck.pick('nonsense'), null);
    if (h.keep === 2) kept2++;
    for (let k = 0; k < h.keep; k++) {
      const got = deck.pick(h.cards[k].id);
      assert.equal(got.rank, (before[got.card.id] || 0) + 1, 'a card you have goes up a rank');
      assert.equal(got.done, k === h.keep - 1);
      picks++;
      assert.equal(deck.pick(h.cards[k].id), null, 'the same card twice is no');
      deck = load();
      deck.onPick((e) => heard.push(e.card.id));
      assert.equal(deck.rank(got.card.id), got.rank, 'kept through a reload');
    }
    assert.equal(deck.hand(), null);
    assert.equal(deck.pending(), 0);
  }
  assert.equal(kept2, 1, '🦈 Card Shark: two cards, the once');
  assert.equal(heard.length, picks);
  assert.deepEqual(Object.keys(deck.owned()).length, 45, 'you can have them all');
  deck.levelUp(++level);
  assert.equal(deck.draw(), null, "nothing left to draw: no draw, and it doesn't hang");
  assert.equal(deck.pending(), 0);
  deck.find();
  deck.levelUp(++level);
  assert.deepEqual(load().draw().cards.map((c) => c.id), ['reload'], 'the secret card, on its own');
  console.log(`🗃️ a whole career: every card at its highest rank after ${picks} picks`);

  // several levels at once queue up, the next one first
  level = 9;
  const q = none(3);
  for (const l of [4, 5, 6]) q.levelUp(l);
  assert.equal(q.pending(), 3);
  for (const l of [4, 5, 6]) {
    const h = q.draw();
    assert.equal(h.level, l);
    q.pick(h.cards[0].id);
  }
  assert.equal(q.pending(), 0);
  // a draw of your own (the tester's) leaves the queue alone
  q.levelUp(7);
  const own = q.draw(30);
  assert.equal(own.level, 30);
  assert.equal(q.pending(), 2);
  q.pick(own.cards[2].id);
  assert.equal(q.draw().level, 7);

  // from before there were cards: five draws at most, and a pack of cards on the table till you take it
  for (const [l, owed] of [[1, 0], [2, 1], [4, 3], [6, 5], [7, 5], [60, 5]]) {
    let kept = null;
    const old = createDeck({ save: (s) => (kept = JSON.parse(JSON.stringify(s))), level: () => l });
    assert.equal(old.late(), owed, `level ${l}: ${owed} in arrears`);
    assert.ok(owed <= ARREARS);
    assert.equal(old.due(), 0, "they don't jump out at you");
    const again = createDeck({ saved: kept, level: () => l });
    assert.equal(again.pending(), owed, 'the same after a reload, not five more');
    again.takeLate();
    assert.equal(again.due(), owed);
    if (owed) assert.equal(again.draw().level, l - owed + 1);
  }
  // rubbish in the save: shrugged off
  for (const saved of [{}, [], 'x', 7, { cards: { rebate: 99, nope: 3, egg: -1 }, queue: 'x', late: [NaN], hand: { ids: ['nope'] }, day: 5, n: 3, at: null, upTo: 'a' }]) {
    const d = createDeck({ saved, level: () => 1 });
    assert.ok(d.rank('rebate') <= 3 && !d.has('nope') && !d.has('egg') && !d.hand() && d.capLeft() === 500);
  }
}

// ---------- 💵 the daily cap ----------
{
  let t = new Date(2026, 0, 5, 12).getTime();
  let level = 4;
  const d = createDeck({ saved: { cards: FULL, upTo: 4 }, level: () => level, now: () => t });
  assert.equal(d.cap(), 2000);
  assert.equal(d.money(700.9, 'rebate'), 700, 'whole dollars');
  assert.equal(d.money(0.5, 'rebate'), 0);
  assert.equal(d.money(-50, 'rebate'), 0);
  assert.equal(d.money(NaN, 'rebate'), 0);
  assert.equal(d.allow(1301, 'sleeve'), false, "a card that doesn't fit sits this one out");
  assert.equal(d.allow(300, 'sleeve'), true);
  assert.equal(d.money(5000, 'midas'), 1000, "what's left of it, and no more");
  assert.ok(d.resting('midas') && !d.resting('shoes'), 'a card that pays says so when the cap is reached');
  assert.equal(d.money(10, 'egg'), 0);
  assert.equal(d.allow(0.2, 'sleeve'), false);
  level = 5;
  assert.equal(d.capLeft(), 500, 'a level up is $500 more');
  t += 24 * 3600e3;
  assert.equal(d.capLeft(), 2500, 'a new day');
  assert.equal(none(3).money(100, 'rebate'), 0, 'only for a card you have');

  // every 6th, once a day, once an hour
  assert.deepEqual(Array.from({ length: 12 }, () => d.every('rebate')), [0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1].map(Boolean));
  assert.equal(none(3).every('rebate'), false);
  assert.ok(d.once('rewind') && !d.once('rewind') && d.once('secondchance'));
  t += 3600e3;
  assert.ok(!d.once('rewind') && d.once('secondchance'));
  t += 24 * 3600e3;
  assert.ok(d.once('rewind'));
  assert.equal(d.once('midas'), false, 'not a once-a-something card');
}

// ---------- 🎰 every game, with no cards and with all of them ----------
// staked, back (everything you got), cards (the part of it that's under the cap)
const book = () => ({ staked: 0, back: 0, cards: 0 });
const game = (b) => (b.back - b.cards) / b.staked;
const days = [];
const SKY = 1e7; // a level with no cap to speak of
/** tol: how much of the difference may be luck (0 where both play the very same rounds).
 *  skilled: a player so good the game loses to them as it is. The cards may not make that worse. */
function compare(name, without, withAll, { tol = 0, skilled = false } = {}) {
  const a = game(without);
  const b = game(withAll);
  console.log(`  ${name.padEnd(34)} no cards ${pct(a)}   all cards ${pct(b)}   + from the cards ${pct(withAll.cards / withAll.staked)}`);
  assert.ok(b <= a + tol, `${name}: the cards add ${pct(b - a)} outside the cap`);
  if (!skilled) assert.ok(a <= 1 && b <= 1, `${name}: over 100% outside the cap`);
}
/** A few days of it at level 10, with every card: the most they paid in a day. */
function capped(name, b) {
  days.push(`${name} ${usd(b.top)}`);
  assert.ok(b.top <= capFor(10), `${name}: the cards paid ${usd(b.top)} in a day, the cap is ${usd(capFor(10))}`);
}
/** A deck with a clock: how much its cards paid on its best day is kept. */
function player(cards, level, secs, b) {
  let t = new Date(2026, 0, 5).getTime();
  const make = cards ? full : none;
  const deck = make(level, { now: () => t, rng: seeded(5) });
  b.top = 0;
  return { deck, tick: () => ((b.top = Math.max(b.top, deck.paid())), (t += secs * 1000)) };
}
console.log('\n🎰 back per $ staked: the game itself, and what the cards would pay on top if there were no daily cap');

// ---------- 🎡 roulette ----------
{
  const straight = (n, amount) => ({ covers: [n], pays: 35, amount });
  const RED = [1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36];
  const SPREADS = {
    '🎡 roulette, red': [{ covers: RED, pays: 1, amount: 100 }],
    '🎡 roulette, one number': [straight(17, 100)],
    // the wheel's own neighbours: made for Near Miss
    '🎡 roulette, every other pocket': ORDER.filter((_, i) => i % 2 === 0).map((n) => straight(n, 25)),
    '🎡 roulette, a bit of all': [{ covers: RED, pays: 1, amount: 50 }, straight(0, 10), straight(8, 25), { covers: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], pays: 2, amount: 40 }],
  };
  for (const [name, bets] of Object.entries(SPREADS)) {
    const play = (cards, level = SKY, rounds = 4000) => {
      const b = book();
      const { deck, tick } = player(cards, level, 40, b);
      // (every number the same number of times: the house edge to the last cent, no luck in it)
      for (let i = 0; i < 37 * rounds; i++) {
        const n = (i * 14 + Math.floor(i / 37) * 5) % 37;
        const staked = bets.reduce((s, x) => s + x.amount, 0);
        const back = bets.reduce((s, x) => s + (x.covers.includes(n) ? x.amount * (x.pays + 1) : 0), 0);
        const gold = goldNext(deck);
        const got = rouletteCards(deck, n, bets);
        assert.equal(got.golden, gold, 'you see the golden ball before you know');
        let extra = got.paid.reduce((s, p) => s + p.amount, 0);
        const refunds = got.paid.filter((p) => p.id !== 'midas' && p.id !== 'goldball').reduce((s, p) => s + p.amount, 0);
        assert.ok(refunds <= Math.max(0, staked - back), 'never more back than you lost');
        extra += rewind(deck, staked - back, extra);
        assert.ok(back > staked || back + extra <= staked + (got.paid.find((p) => p.id === 'midas')?.amount ?? 0), 'a losing spin never turns into a win');
        b.staked += staked;
        b.back += back + extra;
        b.cards += extra;
        tick();
      }
      return b;
    };
    const base = play(false);
    assert.ok(Math.abs(game(base) - 36 / 37) < 1e-9);
    compare(name, base, play(true));
    capped(name, play(true, 10, 300));
  }
}

// ---------- 🐉 Dragon Rush ----------
// The same 150,000 rounds twice, each from its own seed: the only difference is the cards.
// (The odd round pays thousands of times the bet. A round counts for 2,000× at most here, or the whole
// answer would be whether one of those came up. So this says what the cards add to it, which is
// nothing; what the machine itself gives back, jackpots and all, is simulate-slots.mjs's business.)
{
  const BET = 100;
  const MOST = 2000;
  const warmGain = [];
  const play = (cards, level = SKY, rounds = 150000) => {
    const b = book();
    const { deck, tick } = player(cards, level, 5, b);
    const gift = deck.fx('dragongift')?.spins ?? 0;
    let dry = 0;
    let spins = 0; // towards the egg
    const own = seeded(99); // (what the cards do has its own luck)
    const bonus = (n, rng, extra) => {
      const spots = newSpots();
      let mine = 0;
      let theirs = 0;
      for (let left = n; left > 0; ) {
        left--;
        const r = playSpin({ bet: 1, spots, rng, free: true });
        mine += r.total;
        left += freeSpinsFor(r.pearls) + r.extraSpins;
      }
      for (let left = extra; left > 0; ) {
        left--;
        const r = playSpin({ bet: 1, spots, rng: own, free: true });
        theirs += r.total;
        left += freeSpinsFor(r.pearls) + r.extraSpins;
      }
      return [mine, theirs];
    };
    for (let i = 0; i < rounds; i++) {
      const rng = seeded(i * 7919 + 13);
      const spots = newSpots();
      let win = 0;
      let extra = 0;
      let had = false;
      // ✨ a ×2 spot in the middle, if there's room for it under the cap
      const w = deck.fx('warmspot');
      const warm = w && deck.every('warmspot') && deck.allow(w.worth * BET, 'warmspot');
      if (warm) spots[3][3] = w.spot;
      for (;;) {
        const r = playSpin({ bet: 1, spots, rng });
        win += r.total;
        const fs = freeSpinsFor(r.pearls) + r.extraSpins;
        if (fs) {
          const [mine, theirs] = bonus(fs, rng, deck.capLeft() > 0 ? gift : 0);
          win += mine;
          extra += deck.money(theirs * BET, 'dragongift');
          had = true;
          break;
        }
        if (!r.respin) break;
      }
      win = Math.min(win, MOST);
      if (warm) b.cards += Math.ceil(w.worth * BET), warmGain.push([i, win]);
      else if (!cards) warmGain.base ??= [], (warmGain.base[i] = win);
      // 🐲 150 dry spins, and the dragon feels bad
      dry = had ? 0 : dry + 1;
      const m = deck.fx('mercy');
      if (m && dry >= m.dry && deck.capLeft() > 0) {
        dry = 0;
        extra += deck.money(bonus(m.spins, own, 0)[0] * BET, 'mercy');
      }
      // 🥚 hatched: the day's first proper win, twice
      const e = deck.fx('egg');
      if (e && ++spins > e.hatch && win >= e.least && deck.capLeft() > 0 && deck.once('egg')) extra += deck.money(win * BET, 'egg');
      b.staked += BET;
      b.back += win * BET + extra;
      b.cards += extra;
      tick();
    }
    return b;
  };
  const base = play(false);
  const all = play(true);
  const gain = warmGain.reduce((s, [i, win]) => s + win - warmGain.base[i], 0) / warmGain.length;
  console.log(`     ✨ a warm spot's worth ${pct(gain)} of the bet, and ${pct(cardById('warmspot').fx.worth)} goes on the books`);
  compare('🐉 Dragon Rush, rounds to 2,000×', base, all, { tol: 0.002 });
  capped('🐉 Dragon Rush', play(true, 10, 40000));
}

// ---------- 🃏 blackjack ----------
// The best play there is, worked out card by card (an endless shoe's odds): against the card the
// dealer shows, or against both (the hole card's out of the sleeve).
{
  const RANKS = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
  const P = RANKS.map((r) => (r === 10 ? 4 : 1) / 13);
  const memo = (fn) => {
    const m = new Map();
    return (...a) => {
      const k = a.join();
      if (!m.has(k)) m.set(k, fn(...a));
      return m.get(k);
    };
  };
  // a total and whether there's an ace in it that still counts 11
  const add = (t, soft, r) => {
    t += r;
    let aces = soft + (r === 11 ? 1 : 0);
    while (t > 21 && aces) (t -= 10), aces--;
    return [t, aces ? 1 : 0];
  };
  // where the dealer ends up: [bust, 17, 18, 19, 20, 21]
  const dealer = memo((t, soft) => {
    const out = [0, 0, 0, 0, 0, 0];
    if (t >= 17) return (out[t > 21 ? 0 : t - 16] = 1), out;
    RANKS.forEach((r, i) => dealer(...add(t, soft, r)).forEach((p, k) => (out[k] += p * P[i])));
    return out;
  });
  // what he's up against: the card you see (no blackjack under it: he's peeked), or both
  const odds = memo((up, hole) => {
    if (hole) return dealer(...add(...add(0, 0, up), hole));
    const out = [0, 0, 0, 0, 0, 0];
    let sum = 0;
    RANKS.forEach((r, i) => {
      if (up + r === 21) return;
      sum += P[i];
      dealer(...add(...add(0, 0, up), r)).forEach((p, k) => (out[k] += p * P[i]));
    });
    return out.map((p) => p / sum);
  });
  const stand = memo((t, up, hole) => {
    if (t > 21) return -1;
    const d = odds(up, hole);
    let ev = d[0];
    for (let k = 1; k < 6; k++) ev += d[k] * Math.sign(t - (k + 16));
    return ev;
  });
  const on = (t, soft, up, hole, fn) => RANKS.reduce((s, r, i) => s + P[i] * fn(...add(t, soft, r), up, hole), 0);
  const play1 = memo((t, soft, up, hole) => (t > 21 ? -1 : Math.max(stand(t, up, hole), hit(t, soft, up, hole))));
  const hit = memo((t, soft, up, hole) => on(t, soft, up, hole, play1));
  const dbl = memo((t, soft, up, hole) => 2 * on(t, soft, up, hole, (v) => stand(v, up, hole)));
  const half = memo((r, up, hole) =>
    on(...add(0, 0, r), up, hole, (t, soft) => (r === 11 ? stand(t, up, hole) : Math.max(play1(t, soft, up, hole), dbl(t, soft, up, hole)))));
  const move = memo((t, soft, up, hole, two, pair) => {
    const m = { s: stand(t, up, hole), h: hit(t, soft, up, hole) };
    if (two) (m.d = dbl(t, soft, up, hole)), two === 2 && (m.r = -0.5);
    if (pair) m.p = 2 * half(pair, up, hole);
    return Object.keys(m).reduce((a, k) => (m[k] > m[a] ? k : a));
  });

  const MIN = 25;
  /** counter: bets big when the shoe's good, and never mind the pit boss. */
  function play(cards, counter, hands, seed, level = SKY) {
    const b = book();
    const rng = seeded(seed);
    const { deck, tick } = player(cards, level, 25, b);
    const sleeve = deck.fx('sleeve');
    const blind = deck.fx('blindeye');
    let shoe = [];
    let count = 0;
    let avg = 0;
    let suspicion = 0;
    const deal = () => {
      const r = shoe.pop();
      count += r <= 6 ? 1 : r >= 10 ? -1 : 0;
      return r;
    };
    for (let i = 0; i < hands; i++) {
      if (shoe.length < 78) {
        shoe = Array.from({ length: 312 }, (_, k) => RANKS[Math.min(8, k % 13)]).map((r, k) => (k % 13 === 12 ? 11 : r));
        for (let k = shoe.length - 1; k > 0; k--) {
          const j = Math.floor(rng() * (k + 1));
          [shoe[k], shoe[j]] = [shoe[j], shoe[k]];
        }
        count = 0;
      }
      const good = count / Math.max(1, shoe.length / 52) >= 2;
      let bet = counter ? (good ? MIN * 12 : MIN) : 100;
      if (avg && good && bet >= avg * 3) {
        // 🕶️ he looks the other way every other time, as long as that fits under the cap
        const looked = blind && deck.allow(blind.worth * bet, 'blindeye');
        if (looked) b.cards += Math.ceil(blind.worth * bet);
        suspicion += looked ? 1 / blind.times : 1;
      } else suspicion = Math.max(0, suspicion - 0.25);
      avg = avg ? avg * 0.8 + bet * 0.2 : bet;
      const me = [deal(), deal()];
      const up = deal();
      const hole = shoe.pop();
      const see = sleeve && deck.every('sleeve') && deck.allow(sleeve.worth * bet, 'sleeve') ? hole : 0;
      if (see) b.cards += Math.ceil(sleeve.worth * bet);
      let staked = bet;
      let back = 0;
      const bj = me[0] + me[1] === 21;
      const dbj = up + hole === 21;
      if (dbj || bj) back = bj && dbj ? bet : bj ? bet * 2.5 : 0;
      else {
        const todo = [me];
        const done = [];
        let quit = false;
        const split = [];
        while (todo.length) {
          const h = todo.pop();
          let stake = bet;
          for (;;) {
            let [t, soft] = h.reduce(([a, s], r) => add(a, s, r), [0, 0]);
            if (t >= 21) break;
            const was = split.includes(h);
            if (was && h[0] === 11 && h.length === 2) break; // (split aces: one card each)
            const m = h.length === 1 ? 'h' : move(t, soft, up, see, h.length === 2 ? (was ? 1 : 2) : 0, h.length === 2 && !was && h[0] === h[1] ? h[0] : 0);
            if (m === 's') break;
            if (m === 'r') {
              quit = true;
              break;
            }
            if (m === 'p') {
              const o = [h.pop()];
              split.push(h, o);
              todo.push(o);
              staked += bet;
              h.push(deal());
              o.push(deal());
              continue;
            }
            h.push(deal());
            if (m === 'd') {
              staked += bet;
              stake *= 2;
              break;
            }
          }
          done.push([h, stake]);
        }
        if (quit) back = bet / 2;
        else {
          let d = add(...add(0, 0, up), hole);
          if (done.some(([h]) => h.reduce(([a, s], r) => add(a, s, r), [0, 0])[0] <= 21)) while (d[0] < 17) d = add(...d, deal());
          let pushes = 0;
          for (const [h, stake] of done) {
            const t = h.reduce(([a, s], r) => add(a, s, r), [0, 0])[0];
            if (t > 21) continue;
            if (d[0] > 21 || t > d[0]) back += stake * 2;
            else if (t === d[0]) {
              back += stake;
              // ⚖️ every fifth push is a win
              if (deck.every('tiebreaker')) pushes += deck.money(stake, 'tiebreaker');
            }
          }
          back += pushes;
          b.cards += pushes;
        }
      }
      count += hole <= 6 ? 1 : hole >= 10 ? -1 : 0;
      if (back > staked && deck.has('midas')) {
        const gold = deck.money((back - staked) * deck.fx('midas').more, 'midas');
        back += gold;
        b.cards += gold;
      }
      b.staked += staked;
      b.back += back;
      tick();
      if (suspicion >= 3) {
        // walked back to roulette for 90 seconds: that's a few hands you don't play
        suspicion = 0;
      }
    }
    return b;
  }
  const N = 600000;
  compare('🃏 blackjack, by the book', play(false, false, N, 21), play(true, false, N, 21), { tol: 0.006 });
  capped('🃏 blackjack', play(true, false, 20000, 23, 10));
  compare('🃏 blackjack, counting cards', play(false, true, N, 22), play(true, true, N, 22), { tol: 0.008, skilled: true });
}

// ---------- 🐂 the bull ----------
{
  const DT = 1 / 60;
  // sees it `delay` s late, leans back to the middle, braces the wrong way now and then; jumps off at ×target
  const go = (cards, target, { delay = 0.22, slip = 0.06 }, rides, seed, level = SKY) => {
    const b = book();
    const rng = seeded(seed);
    const { deck, tick } = player(cards, level, 30, b);
    const BET = 100;
    const lag = Math.round(delay / DT);
    for (let i = 0; i < rides; i++) {
      const s = newRide(rng);
      s.slide = deck.fx('glue')?.slide;
      const seen = [];
      let wrong = 1;
      while (!s.over) {
        seen.push({ x: s.x, shove: s.push > 0 ? Math.sign(s.shove) : 0 });
        const v = seen[Math.max(0, seen.length - 1 - lag)];
        if (ride1(s, DT, -v.x * 4 - v.shove * wrong, rng)) wrong = rng() < slip ? -1 : 1;
        if (s.over) regrip(deck, s);
        if (multiplier(s.t) >= target) break;
      }
      const won = !s.over || s.over === 'cap' ? Math.min(RIDE_CAP, multiplier(s.t)) * BET : 0;
      const card = won && s.saved === 'tilt' ? deck.money(won, 'whisperer') : 0;
      b.staked += BET;
      b.back += s.saved === 'tilt' ? card : won;
      b.cards += card;
      tick();
    }
    return b;
  };
  for (const [who, bot] of Object.entries({ decent: {}, flawless: { delay: 0, slip: 0 } })) {
    for (const x of [1.5, 3]) {
      const n = 30000;
      const a = go(false, x, bot, n, 3);
      const c = go(true, x, bot, n, 4);
      // (superglue makes a decent rider a better one. It can't make anybody better than flawless)
      assert.ok(game(c) <= RIDE_RTP + 0.02, `${who} ×${x}: ${game(c)}`);
      compare(`🐂 the bull, ${who}, off at ×${x}`, a, c, { tol: 1 });
    }
  }
  capped('🐂 the bull', go(true, 3, {}, 10000, 5, 10));
}

// ---------- 🍺 beer pong ----------
{
  const drunk = (bac) => [1, 3, 5, 7].filter((t) => bac >= t).length;
  const rngBest = seeded(8);
  const known = new Map();
  // the sharp one: the aim that takes the most cups, bounces and all, shakes and all
  function sharp(cups, take, level) {
    const key = take + '|' + level + '|' + cups.map((c) => c.x.toFixed(3) + c.z.toFixed(3)).sort();
    if (known.has(key)) return known.get(key);
    const score = ([x, d], n) => {
      let s = 0;
      for (let i = 0; i < n; i++) {
        const t = tremble(level, rngBest);
        const r = throwBall(launchTo(1, x + t.x, d + t.dist), cups);
        if (r.sunk >= 0) s += r.bounces ? Math.min(take, cups.length) : 1;
      }
      return s / n;
    };
    const aims = cups.map((c) => [c.x, launchPoint(1).z - c.z]);
    for (let d = DMIN; d < 1.4; d += 0.05) for (const x of [-0.08, 0, 0.08]) aims.push([x, d]);
    const top = aims.map((a) => [score(a, 25), a]).sort((p, q) => q[0] - p[0]).slice(0, 4).map(([, a]) => [score(a, 100), a]).sort((p, q) => q[0] - p[0])[0][1];
    known.set(key, top);
    return top;
  }
  const play = (cards, sharpie, games, seed, level = SKY) => {
    const b = book();
    const rng = seeded(seed);
    const { deck, tick } = player(cards, level, 240, b);
    const BET = 100;
    for (let g = 0; g < games; g++) {
      const side = { you: rack(1), dave: rack(-1) };
      let bac = 0;
      let his = 0;
      const start = Math.floor(rng() * 3);
      const st = deck.fx('steady');
      let sway = 1;
      let asked = false;
      const king = deck.fx('bounce');
      let won = false;
      for (let yours = true, n = 0; n < 400; n++, yours = !yours) {
        const cups = yours ? side.dave : side.you;
        let r;
        let take = 2;
        if (yours) {
          const level = drunk(bac);
          // 🎯 a steady hand, from your first throw with something in you (pong.js steadyUp())
          if (st && level > 0 && !asked) {
            asked = true;
            if (deck.allow(st.worth * BET, 'steady')) (sway = st.sway), (b.cards += Math.ceil(st.worth * BET));
          }
          const room = king && deck.capLeft() >= king.worth * BET;
          const cup = cups[Math.floor(rng() * cups.length)];
          const [x, d] = sharpie ? sharp(cups, room ? king.cups : 2, level) : [cup.x, launchPoint(1).z - cup.z];
          const w = wobble(level, rng() * 100);
          const t = tremble(level, rng);
          const k = (sharpie ? 0.3 : 1) * sway; // (the sharp one waits for the reticle to come round)
          r = throwBall(launchTo(1, x + w.x * k + t.x, d + w.dist * k + t.dist), cups);
          // 🏓 a third cup, if there is one, and if it fits under the cap
          if (r.sunk >= 0 && r.bounces && king && cups.length > 2 && deck.allow(king.worth * BET, 'bounce')) (take = king.cups), (b.cards += Math.ceil(king.worth * BET));
        } else {
          const a = daveAim(cups, daveLevel(his, start), rng);
          r = throwBall(launchTo(-1, a.x, a.dist), cups);
        }
        if (r.sunk < 0) continue;
        const [hit] = cups.splice(r.sunk, 1);
        let q = 1;
        if (r.bounces) for (; q < take && cups.length; q++) cups.splice(nearestCup(cups, hit), 1);
        yours ? (his += q) : (bac += q);
        if (!cups.length) {
          won = yours;
          break;
        }
      }
      b.staked += BET;
      b.back += won ? BET * 2 : 0;
      tick();
    }
    return b;
  };
  const N = 3000;
  // (a game's all or nothing: ±3% is luck)
  compare('🍺 beer pong, a decent arm', play(false, false, N, 31), play(true, false, N, 32), { tol: 0.05 });
  capped('🍺 beer pong', play(true, false, 1000, 35, 10));
  compare('🍺 beer pong, a robot arm', play(false, true, N, 33), play(true, true, N, 34), { tol: 0.05, skilled: true });
}

// ---------- 🐐 the derby ----------
{
  const hay = cardById('hay').fx;
  const yell = cardById('stampede').fx;
  const cape = (r) => ({ ...r, hay: true, yell: yell.yell });
  const goat = (o) => goatRunner({ ...newGoat('Gary', 0, seeded(1)), energy: 100, happy: 100, hunger: 100, ...o });
  const GOATS = { rookie: goat({}), trained: goat({ speed: 60, stamina: 60, stub: 25 }), champion: goat({ speed: 95, stamina: 95, stub: 5 }) };
  const rng = seeded(77);
  // the bookie knows about the cards: no bet on the board is worth more than it costs, cheered or not
  for (const cards of [false, true]) {
    let worst = -Infinity;
    let sum = 0;
    let n = 0;
    for (const g of Object.values(GOATS)) {
      for (let f = 0; f < 4; f++) {
        const field = makeField(cards ? cape(g) : g, rng);
        const odds = board(field, 1500, rng);
        for (const auto of [null, 'cheer']) {
          const win = field.map(() => 0);
          const place = field.map(() => 0);
          const R = 4000;
          for (let i = 0; i < R; i++) {
            const o = race(field, rng, auto);
            win[o[0]]++, place[o[0]]++, place[o[1]]++;
          }
          field.forEach((_, i) => {
            for (const [hits, x] of [[win[i], odds[i].win], [place[i], odds[i].place]]) {
              const back = (hits / R) * x;
              // (how much of a good-looking bet is only luck in these races: 4 sigma of it)
              worst = Math.max(worst, back - 4 * x * Math.sqrt((hits / R) * (1 - hits / R) / R));
              sum += back;
              n++;
            }
          });
        }
      }
    }
    console.log(`  ${'🐐 the derby, bets'.padEnd(34)} ${cards ? 'all cards' : 'no cards '} ${pct(sum / n)} on average, the best bet on the board at least ${pct(worst)}`);
    assert.ok(worst < 1, `a bet on the board returns ${worst}`);
    assert.ok(sum / n < 0.95);
  }
  // the purse is your goat's wages (it can only race when it's rested): what the cards add to it is booked
  for (const [name, g] of Object.entries(GOATS)) {
    const purseOf = (more, auto, seed) => {
      const r = seeded(seed);
      let sum = 0;
      const R = 12000;
      for (let i = 0; i < R; i++) {
        const field = makeField({ ...g, ...more }, r);
        sum += purse(race(field, r, auto).indexOf(field.findIndex((x) => x.you)));
      }
      return sum / R - ENTRY;
    };
    const plain = purseOf({}, 'cheer', 5);
    const withHay = purseOf({ hay: true }, 'cheer', 5);
    const both = purseOf({ hay: true, yell: yell.yell }, 'cheer', 5);
    console.log(`     🏆 a ${name} goat earns ${plain.toFixed(0).padStart(4)} a race, ${withHay.toFixed(0).padStart(4)} on Golden Hay, ${both.toFixed(0).padStart(4)} in the cape too (${usd(hay.worth)} + ${usd(yell.worth)} booked)`);
    assert.ok(withHay - plain <= hay.worth + 3 && both - withHay <= yell.worth + 3, `${name}: more than what's booked`);
  }
  // nobody else's race changes: the room's runs to the same finish as ever
  const field = roomField(4321, [{ id: 1, owner: 'a', lane: 2, name: 'Gary', speed: 60, stamina: 60, stub: 30, hat: null, coat: '#fff', pep: 3 }], 1);
  assert.ok(field.every((r) => r.hay === undefined && r.yell === undefined), "👯 a friend's race has no cards in it");
  assert.deepEqual(roomRace(field, 99).order, roomRace(field.map((r) => ({ ...r })), 99).order);
  // 🌾 and the hay does what it says
  const r2 = seeded(3);
  let ate = 0;
  for (let i = 0; i < 400; i++) {
    const rc = newRace(makeField({ ...GOATS.champion, hay: true }, r2), r2);
    while (!rc.over) stepRace(rc, r2, 'cheer');
    ate += rc.events.some((e) => e.type === 'ribbon' && rc.runners[e.i].you);
  }
  assert.equal(ate, 0, 'Golden Hay: never the ribbon');
}

// ---------- 🎡 the show ----------
{
  const play = (cards) => {
    const b = book();
    const rng = seeded(61);
    const { deck, tick } = player(cards, SKY, 900, b);
    for (let i = 0; i < 300000; i++) {
      const stake = 200;
      let w;
      do w = pickWedge(rng);
      while (w.id === 'again');
      const prize = w.id === 'mystery' ? openBox(rng) : w;
      let back = w.id === 'bankrupt' ? 0 : prizeValue(prize, stake);
      if (back && !prize.cash) back = (back * 11) / 3; // (the briefcases, on average; Chip's offer is less)
      const card = w.id === 'bankrupt' && deck.capLeft() > 0 && deck.once('insurance') ? deck.money(stake, 'insurance') : 0;
      b.staked += stake;
      b.back += back + card;
      b.cards += card;
      tick();
    }
    return b;
  };
  assert.ok(offer(100) < 367 && WEDGES.length && MYSTERY.length);
  compare('🎡 Wheel of Misfortune', play(false), play(true));
}

// ---------- 🎁 the rest costs nothing to play: all of it is under the cap ----------
{
  const d = full(3); // $1,500 a day
  const extra = [
    d.money(5000 * d.fx('gloves').more, 'gloves'), // the best heist there is
    d.money(d.fx('lucid').prize - PRIZE_CAP, 'lucid'),
    d.money(d.fx('daveowes').max, 'daveowes'),
    d.money(2000 * d.fx('cookies').more, 'cookies'),
    d.money(d.fx('loyalty').pays, 'loyalty'),
  ];
  assert.deepEqual(extra, [1000, 500, 0, 0, 0], 'first come, first served, till the cap');
  assert.equal(d.paid(), d.cap());
  // everything that isn't capped can't bring in a chip
  assert.deepEqual(
    CARDS.filter((c) => !c.cap).map((c) => c.id).sort(),
    ['cab', 'chin', 'courage', 'darling', 'entourage', 'favourite', 'glue', 'goggles', 'hotstreak', 'learner', 'liver', 'party', 'pockets', 'rate', 'reload', 'shark', 'shoes', 'smooth', 'turbo', 'water', 'wildnight'],
    'a new card without a cap: does it really pay nothing?'
  );
}

console.log(`\n💵 the most the cards paid in a day at level 10 (the cap is ${usd(capFor(10))}):\n  ${days.join('\n  ')}`);
console.log('\n✅ Three cards, every time. The house still wins. You just look better losing.');
