// 👯 The room server: who's in a room, how they're doing, and the shared wheel's rounds.
// Plain node, no dependencies: `SECRET_CODE=… node server/rooms.mjs` (PORT, default 8080). The dev server mounts it too.
//
//   POST /rooms/CODE/enter            { t, secret } → { pass }, if the secret code is right (401 if not)
//   GET  /rooms/CODE/events?t=TOKEN&pass=PASS   server-sent events: `hello` { id }, then a `room` snapshot on every change,
//                                     and `chat` [messages]: the room's last 30 on connect, then each new one
//                                     (a snapshot: { phase, left, ago, round, n, players, feed, derby }; left and ago
//                                     are the ms to go and the ms gone in this phase, so a browser that's late to a
//                                     spin knows how far along the ball is. A 🤖 regular is a player with bot: true
//                                     and walk: null, or { seed, ms, ago } while they're off for a stroll round the
//                                     floor: js/others3d.js walks them, the same way in every browser)
//   POST /rooms/CODE/state           { t, name, chips, wallet, won, place, seat, bets, news, goat, look, pos }
//                                     (pos [x, y, z, yaw, 0 walking | 1 sat | 2 at a spot]: you, in the 3D casino)
//   POST /rooms/CODE/spin             { t }  "I'm ready": starts the countdown, or spins if everyone is
//   POST /rooms/CODE/derby            { t, goat: { name, speed, stamina, stub, hat, coat, pep } } enter (or update) your goat;
//                                     { t } just open the countdown (to bet); { t, leave: true } out of the queue
//   POST /rooms/CODE/chat             { t, text } say something to the room (kept in memory: the last 30, gone when the room empties)
//   POST /rooms/CODE/hit              { t, to, kind: 'punch' | 'shot' } 💥 you hit another player (js/brawl.js): everybody
//                                     gets a `hit` { from, to, kind } event, and the one it hit falls over in their own browser
//                                     (a regular too: everybody's browser knocks them over, and they've got something to say)
//   POST /rooms/CODE/bj               { t, act, seat?, amount? } 🃏 the room's blackjack table: act 'sit' (seat: a stool's
//                                     angle), 'leave', 'bet' (amount 5…100000), 'hit', 'stand', 'double', 'split', 'kick'
//                                     (seat: a regular's stool, between hands). The snapshot's `bj` is the table:
//                                     { phase: idle | bets | play | dealer | done, left, round, dealer: [cards] (the hole
//                                     card null till the dealer plays), turn: { seat, hand } | null,
//                                     seats: [{ seat, who: player id | null, npc: name | null, bet, hands: [{ cards, bet, done, result, pays }] }] }
//   POST /rooms/list                  { t, pass } → { rooms: [{ code, names, full }] }, newest first (the pass from any /enter)
//   GET  /healthz
//
// Money is whatever each browser says it is (it's fake, and it lives in their localStorage anyway).
// The only thing the server decides is the winning number and when the wheel spins, and for the 🏁 goat
// derby, the lanes, the seed and when the race starts (every browser runs the same race from the seed);
// and at 🃏 blackjack, the cards: the server deals, so a table is one shoe and one dealer for everybody.
// note: rooms live in memory, so run exactly one instance; players rejoin by themselves after a
// restart. Add a shared store (Redis) if one instance is ever not enough.

import http from 'node:http';
import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import { pathToFileURL } from 'node:url';

const MAX_ROOMS = 500;
const MAX_PLAYERS = 20;
const MAX_LISTED = 50; // note: the newest 50 rooms, no paging. Add it if there are ever more
const MAX_BODY = 16 * 1024;
const FEED = 20;
const CHAT = 30;
const CHAT_GAP = 500; // ms between two messages from one player
const SWING_GAP = 250; // ms between two punches (or shots) from one player
const BULLETS = 4; // js/brawl-math.js: four in the golden gun…
const GUN_MS = 15 * 60 * 1000; // …and one gun every 15 minutes
const PLACES = new Set(['roulette', 'slots', 'blackjack', 'rodeo', 'pong', 'heist', 'show']);
const GAMES = new Set(['roulette', 'slots', 'blackjack', 'rodeo', 'pong', 'arcade', 'show']);
const LANES = 6; // js/goat-math.js
const PEP_MAX = 4; // CHEER.max in js/goat-math.js
const HATS = new Set(['party', 'shades', 'bell', 'tophat', 'cape', 'crown']); // WEAR in js/goat3d.js

// ---------- nothing a browser sends is trusted as is ----------
const num = (v) => (Number.isFinite(v) ? Math.max(-1e15, Math.min(1e15, Math.round(v))) : 0);
const pocket = (v) => (Number.isInteger(v) && v >= 0 && v <= 36 ? v : null);
const cleanName = (v) => [...String(v ?? '').replace(/[\p{C}\s]+/gu, ' ').trim()].slice(0, 16).join('') || 'Nobody';
// 🚶 where you are in the 3D casino: [x, y, z, yaw, how] (the eyes, in the hall's units)
// how: 0 on your feet, 1 sat on a game's stool, 2 stood at a game's spot (the pong table's end)
const cleanPos = (v) => {
  if (!Array.isArray(v) || v.length !== 5 || !v.every(Number.isFinite)) return null;
  const [x, y, z, yaw, sit] = v;
  const r1 = (n, lim) => Math.round(Math.max(-lim, Math.min(lim, n)) * 10) / 10;
  return [r1(x, 2000), r1(y, 500), r1(z, 2000), Math.round(Math.max(-50, Math.min(50, yaw)) * 100) / 100, sit === 2 ? 2 : sit ? 1 : 0];
};
const cleanBets = (v) =>
  (Array.isArray(v) ? v : [])
    .slice(0, 160)
    .filter((b) => Array.isArray(b) && /^[a-z]{1,6}\d{0,2}(-\d{1,2})?$/.test(b[0]) && num(b[1]) > 0)
    .map(([key, amount]) => [key, num(amount)]);
// 🎲 what you're playing, so friends see it at your seat: your blackjack stool, cards and bet; Dragon
// Rush's grid; you on the bull (and coming off it). Small and plain: card codes, symbol ids, numbers
const SEATS = new Set([82, 60, 0, -60, -82]); // js/blackjack3d.js SEAT_ANGLES
const CARD = /^(10|[2-9AJQK])[SHDC]$/;
const list = (v, n) => (Array.isArray(v) ? v.slice(0, n) : []);
const unit = (v, lo = -1) => (Number.isFinite(v) ? Math.round(Math.max(lo, Math.min(1, v)) * 100) / 100 : 0);
const cleanGame = (g) => {
  if (g?.g === 'bj' && SEATS.has(g.seat))
    return { g: 'bj', seat: g.seat, bet: Math.max(0, num(g.bet)), hands: list(g.hands, 4).map((h) => list(h, 12).filter((c) => CARD.test(c))) };
  if (g?.g === 'slots') return { g: 'slots', grid: list(g.grid, 7).map((col) => list(col, 7).map((s) => (/^[a-z]{1,12}$/.test(s) ? s : 'jade'))), win: Math.max(0, num(g.win)) };
  if (g?.g === 'rodeo') return { g: 'rodeo', ride: g.ride === true, stage: Math.max(0, Math.min(2, num(g.stage))), lean: unit(g.lean), off: g.off === 1 || g.off === -1 ? g.off : 0 };
  return null;
};
// 🐐 goats: names as in js/goat-math.js cleanName (no markup characters, ever), stats 0…100
const goatName = (v) => String(v ?? '').replace(/[<>&"'`\\\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim().slice(0, 18).trim() || 'Goat';
const stat = (v) => (Number.isFinite(v) ? Math.max(0, Math.min(100, Math.round(v * 100) / 100)) : 0);
const cleanGoat = (g) => ({
  name: goatName(g.name),
  speed: stat(g.speed),
  stamina: stat(g.stamina),
  stub: stat(g.stub),
  hat: HATS.has(g.hat) ? g.hat : null,
  coat: typeof g.coat === 'string' && /^#[0-9a-f]{6}$/i.test(g.coat) ? g.coat : '#f2ede0',
  pep: Number.isInteger(g.pep) ? Math.max(0, Math.min(PEP_MAX, g.pep)) : 0,
});
const seed = () => randomInt(2 ** 32);
// 💬 chat: plain text (the browsers never put it in as markup), one line, 200 characters
const cleanText = (v) => [...String(v ?? '').replace(/[\p{C}\s]+/gu, ' ').trim()].slice(0, 200).join('');
// 🧑 how you look: short ids and colours only; each browser checks them against its own catalog
const LOOK = ['sex', 'skin', 'hair', 'hairColor', 'facial', 'face', 'shirt', 'build', 'pants', 'shoes', 'top', 'hat', 'glasses', 'neck', 'held', 'back', 'tattoo'];
const cleanLook = (v) =>
  v && typeof v === 'object' ? Object.fromEntries(LOOK.map((k) => [k, typeof v[k] === 'string' && /^#?[\w-]{1,24}$/.test(v[k]) ? v[k] : null])) : null;

// ---------- 🤖 the regulars: computer gamblers who never go home ----------
// Room code → who's in it: where they play, what they like to bet on (at the wheel), and their look (js/avatar.js).
export const REGULARS = {
  VEGAS: [
    { name: 'Grandma 🤖', place: 'roulette', likes: ['red', 'n17', 'n7', 'dozen2'], look: { skin: '#ffdbac', hair: 'bun', hairColor: '#d9d9d9', shirt: '#ff9ad0', neck: 'scarf', held: 'martini' } },
    { name: 'Big Tony 🤖', place: 'roulette', likes: ['black', 'high', 'n22', 'n35'], look: { skin: '#e0ac69', hairColor: '#1c120c', facial: 'stubble', build: 'big', top: 'tracksuit', glasses: 'aviators', neck: 'chain' } },
    { name: 'Lucky Linda 🤖', place: 'roulette', likes: ['odd', 'col1', 'n13', 'n0'], look: { skin: '#8d5524', hair: 'afro', hairColor: '#1c120c', top: 'sequin', glasses: 'stars', held: 'dice' } },
    { name: 'Marco 🤖', place: 'blackjack', look: { skin: '#f1c27d', hairColor: '#1c120c', facial: 'goatee', build: 'slim', top: 'tux', neck: 'bowtie' } },
    { name: 'Slot Susan 🤖', place: 'slots', look: { skin: '#ffdbac', hair: 'long', hairColor: '#c0182a', top: 'bathrobe', glasses: 'hearts' } },
  ],
  DAVES: [
    { name: 'Dave 🤖', place: 'roulette', likes: ['n17', 'n17', 'red', 'col3'], look: { skin: '#ffdbac', hairColor: '#b5651d', facial: 'beard', top: 'hawaiian', hat: 'davetie', held: 'beer' } },
    { name: 'Cone Guy 🤖', place: 'roulette', likes: ['even', 'low', 'dozen1', 'n8'], look: { skin: '#c68642', top: 'hoodie', hat: 'cone' } },
    { name: 'Cowboy Carl 🤖', place: 'rodeo', look: { skin: '#e0ac69', facial: 'mustache', top: 'leather', hat: 'cowboy', shoes: '#8a5a2b' } },
  ],
};
const SAYINGS = {
  won: ['I have a system.', 'DRINKS ARE ON ME (they are free)', 'Nobody tell my accountant.', 'This is basically a job now.', 'I can stop whenever I want. I want to win more first.'],
  lost: ['The wheel is broken.', 'It is only fake money. It is only fake money.', 'I was due. I AM due.', 'Does anyone have a spare mortgage?', 'That was my lucky number. Was.'],
  reply: ['Put it all on 17.', "Can't talk, winning it back.", 'Ha! Anyway, red is due.', 'That is what my ex said.', 'Beep boop. I mean: hello, fellow human.', 'Less typing, more betting.', 'Ask Dave. Actually, do not ask Dave.'],
  punch: ['OW. I am telling the pit boss.', 'Hey! I was on a streak!', 'Was that about the 17 thing?', 'I felt that in my system.', 'Rude. Also, nice form.'],
  shot: ['I am fine. It is only fake blood.', 'Tell my chips I loved them.', 'I will be back. I always come back.', 'That one is going on your tab.'],
};
const RED = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]); // js/wheel.js
/** What a chip on `key` comes back as when the ball lands on n (the bets the regulars make; js/main.js has them all). */
export function returns(key, n) {
  if (key === `n${n}`) return 36;
  if (!n) return 0;
  if (key === `dozen${Math.ceil(n / 12)}` || key === `col${((n - 1) % 3) + 1}`) return 3;
  return [RED.has(n) ? 'red' : 'black', n % 2 ? 'odd' : 'even', n > 18 ? 'high' : 'low'].includes(key) ? 2 : 0;
}

// ---------- 🃏 blackjack: one table, one shoe ----------
// Six decks, the dealer stands on all 17s, blackjack pays 3 to 2, double on any two, split once.
// No insurance, surrender or side bets at a shared table (keep it simple: your own table has them).
const BJ_ACTS = 20; // a second, per player
const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
// the regulars who play cards (js/blackjack.js REGULARS: every browser dresses them by name)
const BJ_REGULARS = [
  ['Crypto Kevin', [50, 100, 250, 500]],
  ['Grandma Edna', [5, 10, 25]],
  ['Big Tony', [100, 250, 500]],
  ['Tourist Tim', [10, 25, 50]],
  ['Lucky Linda', [25, 50, 100]],
  ['Chad', [100, 200, 500]],
  ['Sweaty Steve', [5, 10, 25]],
  ["Dave's cousin Rob", [25, 50, 100]],
  ['The Professor', [50, 100]],
  ['Party Pam', [25, 50, 100]],
];
const rankOf = (c) => c.slice(0, -1);
const cardValue = (c) => (rankOf(c) === 'A' ? 11 : 'JQK'.includes(rankOf(c)) || rankOf(c) === '10' ? 10 : +rankOf(c));
/** A hand's best total (aces as 11 till that busts) and whether an ace still counts 11. */
export function total(cards) {
  let t = 0;
  let aces = 0;
  for (const c of cards) {
    t += cardValue(c);
    if (rankOf(c) === 'A') aces++;
  }
  while (t > 21 && aces) (t -= 10), aces--;
  return { total: t, soft: aces > 0 };
}
const natural = (h) => !h.split && h.cards.length === 2 && total(h.cards).total === 21; // (21 after a split is just 21)
function newShoe() {
  const s = [];
  for (let d = 0; d < 6; d++) for (const suit of 'SHDC') for (const r of RANKS) s.push(r + suit);
  for (let i = s.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [s[i], s[j]] = [s[j], s[i]];
  }
  return s;
}

const hmac = (key, text) => createHmac('sha256', key).update(text).digest('hex');
const same = (a, b) => timingSafeEqual(Buffer.from(hmac('same', a)), Buffer.from(hmac('same', b)));
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));

/**
 * A (req, res) handler for everything under /rooms/.
 * @param secret  the code people need to play online (empty: anyone can)
 * @param betMs   how long everybody gets to bet once someone is ready
 * @param spinMs  how long a spin is given (the slowest ball takes 12s, then the chips move)
 * @param graceMs how long a dropped player keeps their place
 * @param derbyMs how long the derby queue stays open once someone's in it
 * @param raceMs  how long a race is given (most take 15–25s; the browsers finish it either way)
 * @param regulars rooms with computer gamblers in them, always open (REGULARS)
 * @param botMs   a second, to the regulars
 * @param bjBetMs / bjTurnMs / bjNpcMs / bjDealerMs / bjDoneMs  🃏 blackjack: the betting countdown, a
 *                player's turn (then they stand), a regular's think, a dealer's card, the results on the felt
 * @param bjShoe   () => a fresh shoe of card codes, dealt from the front (tests force one)
 * @param bjNpcs   how many regulars sit down with the first player (null: 0…4)
 */
export function createRooms({ secret = '', betMs = 15000, spinMs = 14000, graceMs = 8000, derbyMs = 20000, raceMs = 30000, regulars = {}, botMs = 1000, bjBetMs = 10000, bjTurnMs = 15000, bjNpcMs = 900, bjDealerMs = 700, bjDoneMs = 4000, bjShoe = newShoe, bjNpcs = null } = {}) {
  const rooms = new Map();
  let ids = 0;
  let rounds = Date.now(); // never repeats, even after a restart

  function snapshot(r) {
    return {
      phase: r.phase,
      left: r.phase === 'idle' ? 0 : Math.max(0, r.endsAt - Date.now()),
      ago: r.phase === 'idle' ? 0 : Math.max(0, Date.now() - r.since),
      round: r.round,
      n: r.n,
      players: [...r.players.values()].filter((p) => p.state).map((p) => ({ id: p.id, ready: p.ready, ...p.state, ...(p.bot && { bot: true, walk: strolling(p.bot) }) })),
      feed: r.feed,
      derby: {
        phase: r.derby.phase,
        left: r.derby.phase === 'idle' ? 0 : Math.max(0, r.derby.endsAt - Date.now()),
        deal: r.derby.deal, // the computer goats: public
        raceId: r.derby.raceId,
        seed: r.derby.seed, // how the race goes: only once it's started
        entrants: r.derby.phase === 'racing' ? r.derby.entrants : entries(r),
      },
      bj: {
        phase: r.bj.phase,
        left: r.bj.phase === 'idle' ? 0 : Math.max(0, r.bj.endsAt - Date.now()),
        round: r.bj.round,
        dealer: r.bj.hidden ? [r.bj.dealer[0], null] : r.bj.dealer, // the hole card's nobody's business yet
        turn: r.bj.turn,
        seats: [...r.bj.seats].map(([seat, s]) => ({ seat, who: s.who?.id ?? null, npc: s.npc?.name ?? null, bet: s.bet, hands: s.hands })),
      },
    };
  }
  const entries = (r) => [...r.players.values()].filter((p) => p.entry && p.state).map((p) => ({ id: p.id, owner: p.state.name, ...p.entry }));
  const send = (res, event, data) => {
    if (res.writableLength > 1e6) return res.destroy(); // stopped reading: they'll reconnect
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };
  // bursts of changes go out as one snapshot
  function changed(r) {
    r.flush ??= setTimeout(() => {
      r.flush = null;
      const data = snapshot(r);
      for (const p of r.players.values()) if (p.res) send(p.res, 'room', data);
    }, 100);
  }
  function news(r, p, item) {
    r.feed = [{ id: ++ids, name: p.state.name, ...item }, ...r.feed].slice(0, FEED);
  }

  // ---------- 🎡 rounds: idle → bets (a countdown) → spin → idle ----------
  function phase(r, name, ms, then) {
    clearTimeout(r.timer);
    r.phase = name;
    r.since = Date.now();
    r.endsAt = r.since + ms;
    if (then) r.timer = setTimeout(then, ms);
    changed(r);
  }
  function roll(r) {
    r.n = randomInt(37);
    r.round = ++rounds;
    for (const p of r.players.values()) p.ready = false;
    phase(r, 'spin', spinMs, () => {
      const { n } = r;
      r.n = null;
      phase(r, 'idle', 0);
      // (only the ones with chips down: one that's still deciding, or off for a stroll, carries on)
      for (const p of r.players.values()) if (p.bot?.likes && p.bot.bets.length) settle(r, p, n);
    });
  }
  function maybeRoll(r) {
    if (r.phase !== 'bets') return;
    const seated = [...r.players.values()].filter((p) => p.state?.seat);
    if (seated.length && seated.every((p) => p.ready)) roll(r);
  }

  // ---------- 🏁 the derby: idle → open (a countdown, the queue) → racing → idle ----------
  function derbyPhase(r, name, ms, then) {
    const d = r.derby;
    clearTimeout(d.timer);
    d.phase = name;
    d.endsAt = Date.now() + ms;
    if (then) d.timer = setTimeout(then, ms);
    changed(r);
  }
  function race(r) {
    const d = r.derby;
    d.entrants = entries(r); // frozen: whoever leaves now, their goat still runs
    d.seed = seed();
    d.raceId = ++rounds;
    for (const p of r.players.values()) p.entry = null;
    derbyPhase(r, 'racing', raceMs, () => {
      Object.assign(d, { entrants: [], seed: null, deal: seed() });
      derbyPhase(r, 'idle', 0);
    });
  }
  // no waiting for the clock once every goat in the room is in (and it's a race, not a solo)
  function maybeRace(r) {
    if (r.derby.phase !== 'open') return;
    const here = [...r.players.values()].filter((p) => p.state);
    if (here.filter((p) => p.entry).length >= 2 && here.every((p) => p.entry || !p.state.goat)) race(r);
  }
  function derby(r, p, b) {
    if (!p.state || r.derby.phase === 'racing') return 409; // say who you are first; and not mid-race
    if (b.leave === true) p.entry = null;
    else if (b.goat && typeof b.goat === 'object') {
      if (!p.entry) {
        const taken = new Set(entries(r).map((e) => e.lane));
        const free = [...Array(LANES).keys()].filter((l) => !taken.has(l));
        if (!free.length) return 409; // six goats is a race; seven is a stampede
        p.entry = { lane: free[randomInt(free.length)] };
      }
      Object.assign(p.entry, cleanGoat(b.goat)); // a pep talk is just entering again
    }
    if (r.derby.phase === 'idle' && b.leave !== true) derbyPhase(r, 'open', derbyMs, () => race(r));
    maybeRace(r);
    changed(r);
    return 204;
  }

  // ---------- 🃏 the blackjack table: idle → bets (a countdown) → play (turn by turn) → dealer → done → idle ----------
  // Seats are the stools' angles, dealt in SEATS order (the dealer's left first). A seat: who (a player),
  // or npc (a regular), the bet on it till the deal, and its hands
  function bjPhase(r, name, ms, then) {
    const t = r.bj;
    clearTimeout(t.timer);
    t.phase = name;
    t.endsAt = Date.now() + ms;
    t.timer = then ? setTimeout(then, ms) : null;
    changed(r);
  }
  const draw = (t) => (t.shoe.length ? t.shoe : (t.shoe = bjShoe())).shift();
  const humans = (t) => [...t.seats.values()].filter((s) => s.who);
  const seatOf = (t, p) => [...t.seats].find(([, s]) => s.who === p) || [];
  // nobody real at the table between hands: the regulars go home too (and come back with the next one)
  const tidy = (t) => t.phase === 'idle' && !humans(t).length && t.seats.clear();

  function bjSit(r, p, deg) {
    const t = r.bj;
    if (!SEATS.has(deg)) return 400;
    const s = t.seats.get(deg);
    if (seatOf(t, p)[1] || s?.who || s?.npc || s?.hands.length) return 409; // one stool each, and one person a stool
    if (!humans(t).length && ![...t.seats.values()].some((x) => x.npc)) {
      const free = [...SEATS].filter((d) => d !== deg && !t.seats.has(d));
      // 🤖 not the room's own regulars (Big Tony's at the wheel: he isn't at this table as well), and
      // a stool left over for one of them who plays cards (Marco: js/others3d.js sits him on it)
      const floor = [...r.players.values()].filter((q) => q.bot).map((q) => q.bot.name.replace(/🤖/gu, '').trim());
      const names = BJ_REGULARS.filter(([name]) => !floor.some((f) => f && (name === f || name.startsWith(f + ' '))));
      const cards = [...r.players.values()].filter((q) => q.bot?.place === 'blackjack').length;
      for (let n = Math.min(free.length - cards, names.length, bjNpcs ?? randomInt(5)); n > 0; n--) {
        const [d] = free.splice(randomInt(free.length), 1);
        const [[name, bets]] = names.splice(randomInt(names.length), 1);
        t.seats.set(d, { who: null, npc: { name, bets }, bet: 0, hands: [] });
      }
    }
    t.seats.set(deg, { who: p, npc: null, bet: 0, hands: [] });
    return 204;
  }
  // up off the stool (or gone home): mid-hand, they stand on what they've got and it plays out
  function bjLeave(r, p) {
    const t = r.bj;
    const [deg, s] = seatOf(t, p);
    if (!s) return 409;
    s.who = null;
    s.bet = 0;
    for (const h of s.hands) h.done = true;
    if (!s.hands.length) t.seats.delete(deg);
    if (t.turn?.seat === deg) bjNext(r);
    maybeDeal(r);
    tidy(t);
    return 204;
  }
  function bjBet(r, p, amount) {
    const t = r.bj;
    const [, s] = seatOf(t, p);
    if (!s || (t.phase !== 'idle' && t.phase !== 'bets')) return 409;
    if (!Number.isInteger(amount) || amount < 5 || amount > 100000) return 400;
    s.bet = amount;
    if (t.phase === 'idle') {
      for (const x of t.seats.values()) if (x.npc) x.bet = x.npc.bets[randomInt(x.npc.bets.length)];
      bjPhase(r, 'bets', bjBetMs, () => deal(r));
    }
    maybeDeal(r);
    return 204;
  }
  // every real player at the table has bet: no waiting for the clock. Nobody has any more: no round
  function maybeDeal(r) {
    const t = r.bj;
    if (t.phase !== 'bets') return;
    const hs = humans(t);
    if (!hs.some((s) => s.bet)) bjReset(r);
    else if (hs.every((s) => s.bet)) deal(r);
  }
  function deal(r) {
    const t = r.bj;
    const playing = [...SEATS].filter((d) => t.seats.get(d)?.bet > 0);
    if (!playing.some((d) => t.seats.get(d).who)) return bjReset(r);
    if (t.shoe.length < (6 * 52) / 4) t.shoe = bjShoe(); // three quarters through: a fresh shoe
    t.round = ++rounds;
    for (const d of playing) {
      const s = t.seats.get(d);
      s.hands = [{ cards: [], bet: s.bet, done: false, result: null, pays: null }];
      s.bet = 0;
    }
    t.dealer = [];
    // round the table twice, the dealer last each time (the second one face down)
    for (let i = 0; i < 2; i++) {
      for (const d of playing) t.seats.get(d).hands[0].cards.push(draw(t));
      t.dealer.push(draw(t));
    }
    t.hidden = true;
    for (const d of playing) for (const h of t.seats.get(d).hands) h.done = natural(h);
    if (cardValue(t.dealer[0]) >= 10 && natural({ cards: t.dealer })) return bjDealer(r); // the dealer peeks: blackjack, game over
    bjNext(r);
  }
  // whose turn it is: the first hand round the table that isn't done
  function bjNext(r) {
    const t = r.bj;
    for (const d of SEATS) {
      const s = t.seats.get(d);
      for (const [i, h] of (s?.hands ?? []).entries()) {
        if (h.done) continue;
        if (h.cards.length < 2) {
          h.cards.push(draw(t)); // a split hand gets its second card when its turn comes
          if (h.aces) h.done = true; // (split aces: one card each, and that's it)
        }
        if (total(h.cards).total >= 21) h.done = true;
        if (h.done) continue;
        t.turn = { seat: d, hand: i };
        // a player thinks till the clock runs out (then they stand); a regular just plays
        if (s.who) bjPhase(r, 'play', bjTurnMs, () => ((h.done = true), bjNext(r)));
        else bjPhase(r, 'play', bjNpcMs, () => npcMove(r, h));
        return;
      }
    }
    bjDealer(r);
  }
  // 🤖 the regulars hit till 17, and hit a soft 17
  function npcMove(r, h) {
    const v = total(h.cards);
    if (v.total < 17 || (v.total === 17 && v.soft)) h.cards.push(draw(r.bj));
    else h.done = true;
    bjNext(r);
  }
  function bjMove(r, p, act) {
    const t = r.bj;
    const s = t.seats.get(t.turn?.seat);
    if (t.phase !== 'play' || !s?.who || s.who !== p) return 409; // not your turn
    const h = s.hands[t.turn.hand];
    if (act === 'hit') h.cards.push(draw(t));
    else if (act === 'stand') h.done = true;
    else if (act === 'double') {
      if (h.cards.length !== 2) return 409;
      h.bet *= 2;
      h.cards.push(draw(t));
      h.done = true;
    } else {
      if (h.cards.length !== 2 || s.hands.length > 1 || cardValue(h.cards[0]) !== cardValue(h.cards[1])) return 409; // a pair, once
      const aces = rankOf(h.cards[0]) === 'A';
      s.hands = h.cards.map((c) => ({ cards: [c], bet: h.bet, done: false, result: null, pays: null, split: true, aces }));
    }
    bjNext(r);
    return 204;
  }
  function bjDealer(r) {
    const t = r.bj;
    t.turn = null;
    t.hidden = false;
    const n = t.dealer.length;
    // anybody still in it (not bust, not paid a blackjack already): the dealer draws to 17
    if ([...t.seats.values()].some((s) => s.hands.some((h) => total(h.cards).total <= 21 && !natural(h)))) while (total(t.dealer).total < 17) t.dealer.push(draw(t));
    bjPhase(r, 'dealer', bjDealerMs * (1 + t.dealer.length - n), () => bjSettle(r));
  }
  // pays: what a hand's bet comes back as (0 lost, 1 push, 2 won, 2.5 blackjack)
  function bjSettle(r) {
    const t = r.bj;
    const d = total(t.dealer).total;
    const dBJ = natural({ cards: t.dealer });
    for (const s of t.seats.values())
      for (const h of s.hands) {
        const v = total(h.cards).total;
        const bj = natural(h);
        [h.result, h.pays] = v > 21 ? ['bust', 0] : bj && !dBJ ? ['bj', 2.5] : dBJ && !bj ? ['lose', 0] : bj || v === d ? ['push', 1] : d > 21 || v > d ? ['win', 2] : ['lose', 0];
        h.done = true;
      }
    bjPhase(r, 'done', bjDoneMs, () => bjReset(r));
  }
  function bjReset(r) {
    const t = r.bj;
    for (const [d, s] of t.seats) {
      s.hands = [];
      s.bet = 0;
      if (!s.who && !s.npc) t.seats.delete(d);
    }
    Object.assign(t, { dealer: [], hidden: false, turn: null });
    bjPhase(r, 'idle', 0);
    tidy(t);
  }
  function bj(r, p, b) {
    if (!p.state) return 409; // say who you are first
    const now = Date.now();
    p.bjAt = (p.bjAt || []).filter((at) => now - at < 1000);
    if (p.bjAt.length >= BJ_ACTS) return 429;
    p.bjAt.push(now);
    const t = r.bj;
    let status = 400;
    if (b.act === 'sit') status = bjSit(r, p, b.seat);
    else if (b.act === 'leave') status = bjLeave(r, p);
    else if (b.act === 'bet') status = bjBet(r, p, b.amount);
    else if (['hit', 'stand', 'double', 'split'].includes(b.act)) status = bjMove(r, p, b.act);
    else if (b.act === 'kick') {
      // 💥 a regular got punched (js/brawl.js): they're off home, between hands
      const s = SEATS.has(b.seat) ? t.seats.get(b.seat) : null;
      status = !s?.npc ? 400 : s.hands.length ? 409 : (t.seats.delete(b.seat), maybeDeal(r), 204);
    }
    if (status === 204) changed(r);
    return status;
  }

  function drop(code, r, t) {
    const p = r.players.get(t);
    r.players.delete(t);
    if (p) bjLeave(r, p);
    if (!r.players.size) {
      clearTimeout(r.bj.timer);
      clearTimeout(r.derby.timer);
      clearTimeout(r.timer);
      clearTimeout(r.flush);
      rooms.delete(code);
      return;
    }
    if (p?.state) news(r, p, { type: 'left' });
    if ([...r.players.values()].every((q) => q.bot)) r.chat = []; // the regulars never leave, but the chat goes when the people do
    maybeRoll(r);
    maybeRace(r);
    changed(r);
  }

  // ---------- 🤖 the regulars ----------
  // They go through the same update() and ready() as everybody else, so a round with them in it is a
  // normal round: they're quick, you get the full countdown. All of it stops when the server sleeps.
  const soon = (from, to, fn) => setTimeout(fn, randomInt(from * botMs, to * botMs));
  function stake(b) {
    if (b.chips < 20) b.chips += 1000; // found the ATM
    const amount = Math.min(2500, Math.max(5, Math.round((b.chips * randomInt(2, 13)) / 500) * 5));
    b.chips -= amount;
    return amount;
  }
  function result(r, p, staked, back, n) {
    const net = back - staked;
    p.bot.chips += back;
    p.bot.won += net;
    update(r, p, { ...p.bot, news: Math.abs(net) >= 100 ? [{ game: p.bot.place, net, n }] : [] }); // small change isn't news
    if (Math.abs(net) >= 300 && !randomInt(4)) pipeUp(r, p, net > 0 ? SAYINGS.won : SAYINGS.lost);
  }
  // one at a time (your phone buzzes), and only if there's somebody to hear it
  function pipeUp(r, p, lines) {
    if (r.typing) return;
    r.typing = true;
    soon(2, 5, () => {
      r.typing = false;
      if ([...r.players.values()].some((q) => q.res)) say(r, p, lines[randomInt(lines.length)]);
    });
  }
  function bet(r, p) {
    const { likes } = p.bot;
    const keys = new Set(Array.from({ length: randomInt(1, 4) }, () => likes[randomInt(likes.length)]));
    p.bot.bets = [...keys].map((key) => [key, stake(p.bot)]);
    update(r, p, p.bot);
    ready(r, p);
  }
  function settle(r, p, n) {
    const { bets } = p.bot;
    p.bot.bets = [];
    result(r, p, bets.reduce((sum, [, a]) => sum + a, 0), bets.reduce((sum, [key, a]) => sum + a * returns(key, n), 0), n);
    soon(3, 9, () => (randomInt(4) ? bet(r, p) : stroll(r, p, bet)));
  }
  function play(r, p) {
    const staked = stake(p.bot);
    result(r, p, staked, randomInt(10) < 3 ? Math.round((staked * randomInt(15, 46)) / 10) : 0); // any machine, about 9% to the house
    soon(6, 20, () => (randomInt(5) ? play(r, p) : stroll(r, p, play)));
  }
  // 🚶 now and then one gets up between games: a drink at the bar, a look at the cashier, a peek at
  // the other tables, and back. Only ever with nothing on the table (so nobody's chips go walkabout),
  // and not at it meanwhile, so nobody waits for them. Where they go is the seed's business: every
  // browser walks them there the same way (js/others3d.js)
  function stroll(r, p, then) {
    p.bot.walk = { seed: randomInt(1e6), at: Date.now(), ms: randomInt(30, 51) * botMs };
    p.bot.seat = false;
    update(r, p, p.bot);
    setTimeout(() => {
      p.bot.walk = null;
      p.bot.seat = !!p.bot.likes;
      update(r, p, p.bot);
      then(r, p);
    }, p.bot.walk.ms);
  }
  // (sent as how long ago it started, not when: the server's clock isn't yours)
  const strolling = (b) => (b.walk ? { seed: b.walk.seed, ms: b.walk.ms, ago: Math.max(0, Date.now() - b.walk.at) } : null);
  for (const [code, people] of Object.entries(regulars)) {
    const r = open(code);
    for (const { name, place, likes, look } of people) {
      const p = seatFor(r, `🤖 ${name}`); // not a token anybody can send
      p.bot = { name, place, likes, look, seat: !!likes, chips: randomInt(8, 60) * 50, wallet: randomInt(100) * 25, won: 0, bets: [], walk: null };
      update(r, p, p.bot);
      soon(1, 5, () => (likes ? bet : play)(r, p));
    }
  }

  // ---------- http ----------
  function open(code) {
    const r = { players: new Map(), feed: [], chat: [], typing: false, phase: 'idle', since: 0, endsAt: 0, round: 0, n: null, timer: null, flush: null, derby: { phase: 'idle', endsAt: 0, deal: seed(), seed: null, raceId: 0, entrants: [], timer: null }, bj: { phase: 'idle', endsAt: 0, round: 0, shoe: [], dealer: [], hidden: false, turn: null, seats: new Map(), timer: null } };
    rooms.set(code, r);
    return r;
  }
  function seatFor(r, t) {
    const p = { id: ++ids, state: null, ready: false, entry: null, res: null, gone: null };
    r.players.set(t, p);
    return p;
  }
  function listen(req, res, code, t) {
    let r = rooms.get(code);
    if (!r) {
      if (rooms.size >= MAX_ROOMS) return reply(res, 503);
      r = open(code);
    }
    let p = r.players.get(t);
    if (!p) {
      if (r.players.size >= MAX_PLAYERS) return reply(res, 409);
      p = seatFor(r, t);
    }
    clearTimeout(p.gone);
    p.res?.end(); // the same player in a second tab: the newest one wins
    p.res = res;
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', 'X-Accel-Buffering': 'no' });
    res.write('retry: 2000\n\n');
    send(res, 'hello', { id: p.id });
    send(res, 'room', snapshot(r));
    send(res, 'chat', r.chat);
    const beat = setInterval(() => res.write(':\n\n'), 20000); // keeps proxies from hanging up
    res.on('close', () => {
      clearInterval(beat);
      if (p.res !== res) return;
      p.res = null;
      p.gone = setTimeout(() => drop(code, r, t), graceMs);
    });
  }

  function update(r, p, b) {
    const fresh = !p.state;
    p.state = {
      name: cleanName(b.name),
      chips: num(b.chips),
      wallet: num(b.wallet),
      won: num(b.won),
      place: PLACES.has(b.place) ? b.place : 'roulette',
      seat: b.seat === true,
      bets: cleanBets(b.bets),
      goat: b.goat === true, // has one: the derby waits for them
      pos: cleanPos(b.pos),
      look: cleanLook(b.look),
      gun: b.gun === true, // 🔫 holding the golden gun (others see it in their hand)
      down: b.down === true, // 💀 lying on the carpet
      swing: Number.isInteger(b.swing) && b.swing >= 0 ? b.swing % 1000 : 0, // 👊 punches thrown (a new one: they swing)
      block: b.block === true, // 🛡️ their arms are up (it's their own browser that says a punch didn't count)
      drunk: Number.isInteger(b.drunk) ? Math.min(4, Math.max(0, b.drunk)) : 0, // 🥴 0 sober … 4 wasted (others see them reel)
      game: cleanGame(b.game),
    };
    if (fresh) news(r, p, { type: 'joined' });
    for (const e of (Array.isArray(b.news) ? b.news : []).slice(0, 5)) {
      if (e?.game === 'derby' && Number.isInteger(e.place) && e.place >= 0 && e.place < LANES) news(r, p, { type: 'derby', goat: goatName(e.goat), place: e.place });
      if (GAMES.has(e?.game) && num(e.net)) news(r, p, { type: 'spin', game: e.game, net: num(e.net), n: pocket(e.n) });
    }
    maybeRoll(r); // the one everybody was waiting for may have walked off
    maybeRace(r);
    changed(r);
  }

  function chat(r, p, b) {
    const text = cleanText(b.text);
    if (!p.state || !text) return 400;
    if (Date.now() - (p.said || 0) < CHAT_GAP) return 429;
    p.said = Date.now();
    say(r, p, text);
    const bots = [...r.players.values()].filter((q) => q.bot);
    if (bots.length) pipeUp(r, bots[randomInt(bots.length)], SAYINGS.reply);
    return 204;
  }
  // 💥 a punch or a shot at another player: everybody hears it. Money doesn't move (the one it hit gets
  // their own bet back in their own browser); only so many shots, and only at someone who's really here
  // (a regular's always here: they never go home)
  function hit(r, p, b) {
    const kind = b.kind === 'shot' || b.kind === 'punch' ? b.kind : null;
    const q = [...r.players.values()].find((x) => x.id === b.to);
    if (!p.state || !kind || !q?.state || !(q.res || q.bot) || q === p) return 400;
    const now = Date.now();
    if (now - (p.swung || 0) < SWING_GAP) return 429;
    if (kind === 'shot') {
      p.shots = (p.shots || []).filter((at) => now - at < GUN_MS);
      if (p.shots.length >= BULLETS) return 429;
      p.shots.push(now);
    }
    p.swung = now;
    for (const x of r.players.values()) if (x.res) send(x.res, 'hit', { from: p.id, to: q.id, kind });
    if (q.bot) pipeUp(r, q, SAYINGS[kind]);
    return 204;
  }

  function say(r, p, text) {
    const m = { id: ++ids, from: p.id, name: p.state.name, text, at: Date.now() };
    r.chat = [...r.chat, m].slice(-CHAT);
    for (const q of r.players.values()) if (q.res) send(q.res, 'chat', [m]);
  }

  function ready(r, p) {
    if (!p.state || r.phase === 'spin' || p.ready) return;
    p.state.seat = true; // pressing SPIN is being at the table, even if that news is still on its way
    p.ready = true;
    if (r.phase === 'idle') phase(r, 'bets', betMs, () => roll(r));
    maybeRoll(r);
    changed(r);
  }

  // the pass is the secret code signed over your token: the code itself never ends up in a url (or a
  // log), there's nothing to remember here, and changing the code locks everybody out
  const passFor = (t) => hmac(`pass:${secret}`, t);
  // note: a wrong guess costs a second, not a lockout. Plenty for a decent code; add a limit per
  // address if anybody ever bothers guessing.
  async function enter(res, b) {
    if (typeof b?.t !== 'string' || !okToken(b.t)) return reply(res, 400);
    if (secret && !same(String(b.secret ?? '').trim(), secret)) {
      await wait(1000);
      return reply(res, 401);
    }
    res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ pass: passFor(b.t) }));
  }

  // only rooms with somebody in them right now, not the ones held for a player who dropped
  function list(res, b) {
    if (!okToken(b?.t)) return reply(res, 400);
    if (secret && !same(typeof b.pass === 'string' ? b.pass : '', passFor(b.t))) return reply(res, 401);
    const open = [...rooms]
      .map(([code, r]) => ({
        code,
        names: [...r.players.values()].filter((p) => (p.res || p.bot) && p.state).map((p) => p.state.name),
        full: r.players.size >= MAX_PLAYERS,
      }))
      .filter((r) => r.names.length)
      .slice(-MAX_LISTED)
      .reverse();
    res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ rooms: open }));
  }

  const okToken = (t) => typeof t === 'string' && /^[\w-]{16,64}$/.test(t);
  const reply = (res, status) => res.writeHead(status).end();

  async function handle(req, res) {
    res.setHeader('Access-Control-Allow-Origin', '*'); // no cookies, and the rest needs the code: any page may play
    const url = new URL(req.url, 'http://x');
    const listing = url.pathname === '/rooms/list';
    const [, code, what] = /^\/rooms\/([A-Z0-9]{4,8})\/(enter|events|state|spin|derby|chat|hit|bj)$/.exec(url.pathname) || [];
    if (!code && !listing) return reply(res, 404);

    if (what === 'events') {
      const t = url.searchParams.get('t');
      if (req.method !== 'GET' || !okToken(t)) return reply(res, 400);
      if (secret && !same(url.searchParams.get('pass') || '', passFor(t))) return reply(res, 401);
      return listen(req, res, code, t);
    }
    if (req.method !== 'POST') return reply(res, 405);
    let body = '';
    try {
      req.setEncoding('utf8');
      for await (const chunk of req) {
        body += chunk;
        if (body.length > MAX_BODY) return reply(res, 413);
      }
      body = JSON.parse(body);
    } catch {
      return res.headersSent || reply(res, 400);
    }
    if (listing) return list(res, body);
    if (what === 'enter') return enter(res, body);
    const r = rooms.get(code);
    const p = okToken(body?.t) && r?.players.get(body.t);
    if (!p) return reply(res, 410); // not listening (any more): the browser reconnects first
    if (what === 'derby') return reply(res, derby(r, p, body));
    if (what === 'chat') return reply(res, chat(r, p, body));
    if (what === 'hit') return reply(res, hit(r, p, body));
    if (what === 'bj') return reply(res, bj(r, p, body));
    if (what === 'state') update(r, p, body);
    else ready(r, p);
    reply(res, 204);
  }
  // whatever a request manages to break, it only breaks itself: an uncaught error would end every room
  return (req, res) => handle(req, res).catch(() => (res.headersSent ? res.destroy() : reply(res, 400)));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const secret = (process.env.SECRET_CODE || '').trim();
  if (!secret) {
    console.error('Set SECRET_CODE: the code people need to play online.');
    process.exit(1); // never open to the whole internet by accident
  }
  const rooms = createRooms({ secret, regulars: REGULARS });
  const port = process.env.PORT || 8080;
  const server = http.createServer((req, res) => (req.url === '/healthz' ? res.end('ok') : rooms(req, res)));
  server.listen(port, () => console.log(`👯 room server on :${port}`));
  // containers get SIGTERM on every deploy: hang up so players reconnect to the new one
  process.on('SIGTERM', () => {
    server.close(() => process.exit(0));
    server.closeAllConnections();
  });
}
