// 🃏 POWER-UPS, the maths: every card there is, how three of them are drawn when you level up, the
// deck you keep, and the daily cap on what the cards may pay. No DOM, no three, so
// `node scripts/check-powerups.mjs` can draw a few hundred thousand hands and play every game with
// and without them. The casino's side (when you get to pick, and the cards in front of you) is
// powerups.js, and that's the one to ask from a game: has(id), rank(id), fx(id), money(amount, id).

import { ORDER } from './dream-math.js';

const HOUR = 3600e3;

// ---------- 🎴 how rare ----------
// odds: the chance of each card in a draw being that rare (they add up to 1)
export const RARITIES = {
  bronze: { name: 'Bronze', color: '#d08a4e', odds: 0.55 },
  silver: { name: 'Silver', color: '#cfd9e6', odds: 0.28 },
  gold: { name: 'Gold', color: '#ffc93c', odds: 0.13 },
  jackpot: { name: 'Jackpot', color: '#ff4fd8', odds: 0.04 },
};
const RARE = Object.keys(RARITIES); // common → rare
export const GOLD_EVERY = 5; // every fifth level has a gold card (or better) in it
export const HAND = 3; // three cards. always three.
export const ARREARS = 5; // levels you had before there were cards: this many draws, at most
export const CAP_PER_LEVEL = 500; // $ a day, times your level: all the cards' money together
export const capFor = (level) => CAP_PER_LEVEL * Math.max(1, level);

// ---------- 📜 the cards ----------
// prop:  the little 3D thing on the card (powerups' art draws it by this name)
// ranks: how many times you can draw it (I, II, III). text and fx may be a list, one per rank
// fx:    the numbers its game asks for: fx(id) hands them over at your rank. every: each nth time
//        (deck.every counts them); per: once per 'day' or this many ms (deck.once)
// cap:   how it keeps to the daily cap, for every card that can bring money in:
//        'pay'  what the card gives you goes through money(), and only what comes back is paid
//        'book' the card tilts the game itself, so what that's worth on average (fx.worth × the
//               stake; for the goat, dollars a race) is taken off the cap first: allow(). No room
//               left today and it sits this one out
//        So outside the cap no card adds a cent (scripts/check-powerups.mjs plays it all and checks).
const c = (id, emoji, name, area, rarity, prop, text, fx = {}, more = {}) => ({ id, emoji, name, area, rarity, prop, text, fx, ranks: 1, cap: null, ...more });
const PAY = { cap: 'pay' };
const BOOK = { cap: 'book' };
export const CARDS = [
  // 🎡 roulette (rouletteCards() below does the sums for all of these but the last two)
  c('rebate', '🍀', 'Lucky Rebate', 'Roulette', 'bronze', 'clover', ['Every 10th losing spin gives half your stake back.', 'Every 8th losing spin gives half your stake back.', 'Every 6th losing spin gives half your stake back.'], { every: [10, 8, 6], share: 0.5 }, { ranks: 3, ...PAY }),
  c('nearmiss', '🧲', 'Near Miss', 'Roulette', 'silver', 'magnet', 'Ball lands right next to your number? Half that chip comes back.', { share: 0.5 }, PAY),
  c('zerohero', '🟢', 'Zero Hero', 'Roulette', 'silver', 'zero', 'When 0 hits, half of what you lost walks home.', { share: 0.5 }, PAY),
  c('secondchance', '🪦', 'Second Chance', 'Roulette', 'gold', 'tombstone', 'Once an hour, YOU DIED hands half of it back.', { share: 0.5, per: HOUR }, PAY),
  c('goldball', '🌕', 'Golden Ball', 'Roulette', 'jackpot', 'goldball', 'Every 25th spin the ball is solid gold. Win it and the profit doubles.', { every: 25 }, PAY),
  c('rewind', '⏪', 'Rewind', 'Roulette', 'jackpot', 'hourglass', 'Once a day: take a spin back. The wheel really runs backwards.', { per: 'day' }, PAY),
  c('hotstreak', '🔥', 'Hot Streak', 'Roulette', 'gold', 'flame', "You're ON FIRE after two wins, not three.", { wins: 2 }),
  // 🐉 Dragon Rush. Gift: its spins come last in the bonus, and everything won once the bonus's own
  // spins have run out is the card's. Mercy: the whole bonus is. Egg: hatches after `hatch` spins,
  // then doubles the first win of the day of at least `least` × the bet
  c('dragongift', '🎁', "Dragon's Gift", 'Dragon Rush', 'bronze', 'present', ['+1 free spin every time the bonus lands.', '+2 free spins every time the bonus lands.', '+3 free spins every time the bonus lands.'], { spins: [1, 2, 3] }, { ranks: 3, ...PAY }),
  c('warmspot', '✨', 'Warm Spot', 'Dragon Rush', 'silver', 'ember', 'Every 5th spin starts with a ×2 spot already lit.', { every: 5, spot: 2, worth: 0.2 }, BOOK),
  c('mercy', '🐲', "Dragon's Mercy", 'Dragon Rush', 'gold', 'dragon', '150 spins with no bonus? The dragon feels bad. Free spins.', { dry: 150, spins: 10 }, PAY),
  c('egg', '🥚', "Dragon's Egg", 'Dragon Rush', 'jackpot', 'egg', 'An egg moves in next to your machine. Keep spinning. Something hatches.', { hatch: 200, per: 'day', least: 2 }, PAY),
  // 🃏 blackjack. Sleeve: the hole card's shown once insurance is over (or insurance is a gift)
  c('darling', '💝', "Dealer's Darling", 'Blackjack', 'bronze', 'heart', 'Tip the dealer once, stay the favourite twice as long.', { times: 2 }),
  c('blindeye', '🕶️', 'Blind Eye', 'Blackjack', 'silver', 'sunglasses', 'The pit boss needs twice as long to notice your maths.', { times: 2, worth: 0.02 }, BOOK),
  c('tiebreaker', '⚖️', 'Tie Breaker', 'Blackjack', 'silver', 'scales', 'Every 5th push is a win. The dealer hates it.', { every: 5 }, PAY),
  c('sleeve', '🪞', 'Loose Sleeve', 'Blackjack', 'gold', 'mirror', "Every 10th hand, the dealer's hidden card catches the light.", { every: 10, worth: 0.2 }, BOOK),
  // 🍺 the bar, the VIP booth, the dream
  c('liver', '🍺', 'Iron Liver', 'Bar', 'bronze', 'beer', ['One more drink before the carpet.', 'Two more drinks before the carpet.', 'Three more drinks before the carpet.'], { drinks: [1, 2, 3] }, { ranks: 3 }),
  c('water', '💧', 'Water Is Free', 'Bar', 'bronze', 'waterglass', 'Water costs nothing and works twice as well.', { price: 0, times: 2 }),
  c('courage', '🥃', 'Liquid Courage', 'Bar', 'silver', 'whiskey', 'Tipsy or Buzzed: +15% XP. Drunk: good luck.', { xp: 0.15 }),
  c('party', '🪩', 'Life of the Party', 'VIP', 'gold', 'discoball', 'Bottle parties last 50% longer and the whole hall dances.', { times: 1.5 }),
  // (the dream's prize past its usual $500 is the card's)
  c('lucid', '🌀', 'Lucid Dreamer', 'Dream', 'gold', 'spiral', 'The blackout dream is yours: the dream chip pays up to double.', { prize: 1000 }, PAY),
  // 🐂 the bull. Whisperer: regrip() below. Caught on a buck nobody survives ('tilt'), the rest of
  // that ride is the card's: whatever it pays goes through money()
  c('glue', '🩳', 'Superglue Pants', 'Rodeo', 'bronze', 'pants', ['You slide off the bull 10% slower.', 'You slide off the bull 20% slower.', 'You slide off the bull 30% slower.'], { slide: [0.9, 0.8, 0.7] }, { ranks: 3 }),
  c('whisperer', '🐂', 'Bull Whisperer', 'Rodeo', 'gold', 'bullhead', 'Falling? Grab the handlebar once more. Once per ride.', { grabs: 1 }, PAY),
  // 🍺 beer pong. Steady: worth is per game, of the stake. Bounce: per third cup taken
  c('steady', '🎯', 'Steady Hand', 'Beer pong', 'bronze', 'target', ["Your aim sways 15% less once you've had a drink.", "Your aim sways 30% less once you've had a drink.", "Your aim sways 45% less once you've had a drink."], { sway: [0.85, 0.7, 0.55], worth: [0.1, 0.18, 0.26] }, { ranks: 3, ...BOOK }),
  c('bounce', '🏓', 'Bounce King', 'Beer pong', 'silver', 'pongball', 'Bounce shots take three cups. Dave calls it cheating.', { cups: 3, worth: 0.25 }, BOOK),
  // 🦹 the heist (gloves: the extra 20% is the card's)
  c('goggles', '🥽', 'Night Goggles', 'Heist', 'bronze', 'goggles', 'You see where the next laser will be.'),
  c('gloves', '🧤', 'Sticky Gloves', 'Heist', 'silver', 'gloves', '20% more falls into the bag.', { more: 0.2 }, PAY),
  c('turbo', '🛵', "Grandma's Turbo", 'Heist', 'gold', 'scooter', 'The mobility scooter has a red button now. Once per getaway.', { boosts: 1 }),
  // 🐐 the derby: set `hay` / `yell` on your runner (goat-math.js), and the bookie prices it in. Your
  // goat's purse is another matter: worth is dollars a race, booked when it's entered
  c('hay', '🌾', 'Golden Hay', 'Goat derby', 'silver', 'haybale', 'Your goat never stops to eat the finish ribbon.', { worth: 15 }, BOOK),
  c('stampede', '🐐', 'Stampede', 'Goat derby', 'gold', 'goatcape', 'Your goat gets a cape. Screaming works twice as well.', { yell: 2, worth: 45 }, BOOK),
  // 🎡 the show
  c('favourite', '📺', 'Audience Favourite', 'Game show', 'bronze', 'television', 'The producers keep picking you.', { wait: 0.6 }),
  c('insurance', '☂️', 'Bankrupt Insurance', 'Game show', 'gold', 'umbrella', 'Your first BANKRUPT of the day gives the buy-in back.', { per: 'day' }, PAY),
  // 🚶 people
  c('smooth', '💋', 'Smooth Talker', 'People', 'bronze', 'lips', ['Your lines land 10% more often. Still awful lines.', 'Your lines land 20% more often. Still awful lines.', 'Your lines land 30% more often. Still awful lines.'], { luck: [0.1, 0.2, 0.3] }, { ranks: 3 }),
  c('cookies', '🍪', "Grandma's Interest", 'People', 'bronze', 'cookie', 'Grandma gives your chips back with 10%, and a cookie.', { more: 0.1 }, PAY),
  c('daveowes', '🤝', 'Dave Pays Back', 'People', 'silver', 'iou', 'Once a day, Dave actually pays you. With a story.', { per: 'day', min: 50, max: 500 }, PAY),
  c('entourage', '😎', 'Entourage', 'People', 'jackpot', 'velvetrope', 'A bodyguard and two fans follow you round the casino.', { fans: 2 }),
  // 💵 money (loyalty: wallet dollars, straight off the cap)
  c('pockets', '👖', 'Deep Pockets', 'Money', 'bronze', 'wallet', ['Cash out $100 more a day.', 'Cash out $200 more a day.', 'Cash out $300 more a day.'], { more: [100, 200, 300] }, { ranks: 3 }),
  c('cab', '🚕', 'No Surge', 'Money', 'bronze', 'taxi', 'CabCab without the 4.8× surge. Kevin is confused.', { surge: 1 }),
  c('learner', '⭐', 'Fast Learner', 'Money', 'silver', 'gradcap', ['+5% XP on everything.', '+10% XP on everything.', '+15% XP on everything.'], { xp: [0.05, 0.1, 0.15] }, { ranks: 3 }),
  c('loyalty', '🎟️', 'Loyalty Fraud', 'Money', 'silver', 'stampcard', 'A full loyalty card finally pays: $50. Tell no one.', { pays: 50 }, PAY),
  c('rate', '💱', 'Friend at the Cage', 'Money', 'gold', 'cashcage', '$9 in chips is $1 in the wallet, not $10.', { chips: 9 }),
  // 👑 the rest
  c('midas', '👑', 'Midas Touch', 'Style', 'jackpot', 'crown', 'Every chip you place turns to gold. Wins on them pay 5% more.', { more: 0.05 }, PAY),
  c('shoes', '👟', 'Moonwalk Shoes', 'Style', 'bronze', 'sneaker', 'Walk 20% faster with light under your feet.', { speed: 1.2 }),
  c('chin', '🥊', 'Iron Chin', 'Bar fight', 'bronze', 'boxingglove', 'It takes five punches to drop you, not three.', { punches: 5 }),
  c('reload', '🔫', 'Golden Reload', 'Bar fight', 'gold', 'goldgun', 'The Golden Persuader holds six and comes back in half the time.', { shots: 6, wait: 0.5 }, { secret: true }), // (secret: not drawn, or spoken of, till you've found its room)
  c('wildnight', '🌪️', 'Wild Night', 'Happenings', 'jackpot', 'tornado', 'One hour a day, everything happens twice as often.', { per: 'day', lasts: HOUR, times: 2 }),
  c('shark', '🦈', 'Card Shark', 'Cards', 'jackpot', 'sharkfin', 'Next level up, keep two cards instead of one.', { keep: 2 }),
];
const BY_ID = new Map(CARDS.map((x) => [x.id, x]));
export const cardById = (id) => BY_ID.get(id) ?? null;
const atRank = (v, rank) => (Array.isArray(v) ? v[Math.min(v.length, Math.max(1, rank)) - 1] : v);
/** What the card says at this rank. */
export const textAt = (card, rank = 1) => atRank(card.text, rank);
/** The card's numbers at this rank. */
export const fxAt = (card, rank = 1) => Object.fromEntries(Object.entries(card.fx).map(([k, v]) => [k, atRank(v, rank)]));
export const NUMERAL = ['', 'I', 'II', 'III'];

export const rand01 = () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;

// ---------- 🎲 the draw ----------
/**
 * Three cards from three different parts of the casino, the rarest last (it's turned over last).
 * Never one you've got all of. Once you've nearly everything and there aren't three parts left, two
 * may share one; with fewer than three cards left, it's what's left.
 * @param owned  { id: rank }
 * @param found  you've been in the room nobody talks about (the secret card may turn up)
 */
export function drawHand({ owned = {}, level = 1, found = false, rng = rand01 } = {}) {
  const hand = [];
  const left = (rarity) => {
    const open = CARDS.filter((x) => x.rarity === rarity && (owned[x.id] || 0) < x.ranks && (found || !x.secret) && !hand.includes(x));
    return { fresh: open.filter((x) => !hand.some((h) => h.area === x.area)), open };
  };
  const roll = () => {
    let r = rng();
    return RARE.findLast((k) => (r -= RARITIES[k].odds) < 0) ?? 'bronze';
  };
  const lucky = () => hand.some((x) => RARE.indexOf(x.rarity) >= 2);
  while (hand.length < HAND) {
    // every fifth level: no gold by the last card, so that's what it is
    let want = roll();
    if (hand.length === HAND - 1 && level % GOLD_EVERY === 0 && !lucky() && RARE.indexOf(want) < 2) want = 'gold';
    // none of those left: the nearest there is, a rarer one first
    const i = RARE.indexOf(want);
    const near = RARE.map((k, j) => [Math.abs(j - i) - (j > i ? 0.5 : 0), k]).sort((a, b) => a[0] - b[0]).map(([, k]) => left(k));
    const pool = near.find((p) => p.fresh.length)?.fresh ?? near.find((p) => p.open.length)?.open;
    if (!pool) break;
    hand.push(pool[Math.floor(rng() * pool.length)]);
  }
  return hand.sort((a, b) => RARE.indexOf(a.rarity) - RARE.indexOf(b.rarity));
}

// ---------- 🗃️ your deck ----------
const dayOf = (t) => new Date(t).toDateString();
/**
 * The cards you've kept, the draws you're owed, and what the cards have paid today.
 * @param saved  what was in fr.powerups (null: you're from before there were cards, or brand new)
 * @param save(state)  keep it
 * @param level()  your level now
 */
export function createDeck({ saved = null, save = () => {}, level = () => 1, now = Date.now, rng = rand01 } = {}) {
  const int = (v) => (Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);
  const levelsIn = (list) => (Array.isArray(list) ? list.map(int).filter(Boolean) : []);
  const s = {
    cards: {}, // id → rank
    queue: levelsIn(saved?.queue), // levels with a draw to come, the next one first
    late: levelsIn(saved?.late).slice(0, ARREARS), // …and the ones from before there were cards (the little deck on the table)
    hand: null, // on the table now: { level, ids, keep, kept, queued }
    upTo: int(saved?.upTo), // the last level that's had its draw put in the queue
    keep: saved?.keep === 2 ? 2 : 1, // 🦈 how many you keep next time
    found: !!saved?.found, // you've been in the secret room
    day: saved?.day?.date ? { date: String(saved.day.date), paid: int(saved.day.paid) } : { date: '', paid: 0 },
    n: { ...saved?.n }, // counters for "every 10th…"
    at: { ...saved?.at }, // when the once-a-something ones were last used
  };
  for (const [id, r] of Object.entries(saved?.cards ?? {})) if (BY_ID.has(id) && int(r)) s.cards[id] = Math.min(int(r), BY_ID.get(id).ranks);
  const h = saved?.hand;
  if (Array.isArray(h?.ids) && h.ids.length && h.ids.every((id) => BY_ID.has(id))) {
    s.hand = { level: int(h.level) || 1, ids: h.ids.slice(0, HAND), keep: h.keep === 2 ? 2 : 1, kept: (h.kept ?? []).filter((id) => h.ids.includes(id)), queued: !!h.queued };
  }
  const put = () => save(s);
  const subs = new Set();

  // levels this deck hasn't heard of: a player from before the cards (five draws at most, however
  // high they've climbed), or one that slipped through
  {
    const l = level();
    for (let k = Math.max(s.upTo || 1, l - ARREARS) + 1; k <= l && s.late.length < ARREARS; k++) s.late.push(k);
    if (l !== s.upTo) (s.upTo = l), put(); // (lower than it was: you started over. The cards are yours to keep)
  }

  const rank = (id) => s.cards[id] || 0;
  const has = (id) => rank(id) > 0;
  const fx = (id) => (has(id) ? fxAt(BY_ID.get(id), rank(id)) : null);

  // ---------- 💵 the daily cap ----------
  const paid = () => (s.day.date === dayOf(now()) ? s.day.paid : 0);
  const cap = () => capFor(level());
  const capLeft = () => Math.max(0, cap() - paid());
  const book = (v) => {
    s.day = { date: dayOf(now()), paid: paid() + v };
    put();
    return v;
  };

  return {
    has,
    rank,
    fx,
    /** Everything you've kept: { id: rank }. */
    owned: () => ({ ...s.cards }),

    // ---------- draws ----------
    /** You levelled up: that's a draw. */
    levelUp(l) {
      if (l <= s.upTo) return;
      s.upTo = l;
      s.queue.push(l);
      put();
    },
    /** Draws to come, the one on the table included, and the late ones you haven't picked up yet. */
    pending: () => s.queue.length + s.late.length + (s.hand && !s.hand.queued ? 1 : 0),
    /** The draws that open by themselves (not the little deck of late ones). */
    due: () => s.queue.length + (s.hand && !s.hand.queued ? 1 : 0),
    late: () => s.late.length,
    /** The little deck's picked up: its draws join the queue. */
    takeLate() {
      s.queue.push(...s.late.splice(0));
      put();
    },
    /** The three on the table: { level, cards, keep, kept }, or null. */
    hand: () => s.hand && { level: s.hand.level, cards: s.hand.ids.map((id) => BY_ID.get(id)), keep: s.hand.keep, kept: [...s.hand.kept] },
    /** Deal (the next level in the queue, or any level you like). What's on the table already stays: no
     *  second tries, not even by reloading. Null: you've got every card there is. */
    draw(l = null) {
      if (!s.hand) {
        const queued = l == null || l === s.queue[0];
        const lvl = l ?? s.queue[0] ?? level();
        const cards = drawHand({ owned: s.cards, level: lvl, found: s.found, rng });
        if (!cards.length) s.queue.length = s.late.length = 0;
        else {
          s.hand = { level: lvl, ids: cards.map((x) => x.id), keep: Math.min(s.keep, cards.length), kept: [], queued: queued && s.queue.length > 0 };
          s.keep = 1;
        }
        put();
      }
      return this.hand();
    },
    /** Keep one of the three. Returns { card, rank, done } (done: the others are gone), or null. */
    pick(id) {
      const t = s.hand;
      if (!t || !t.ids.includes(id) || t.kept.includes(id)) return null;
      const card = BY_ID.get(id);
      s.cards[id] = Math.min(card.ranks, rank(id) + 1);
      t.kept.push(id);
      const done = t.kept.length >= t.keep;
      if (done) {
        if (t.queued) s.queue.shift();
        s.hand = null;
      }
      if (id === 'shark') s.keep = card.fx.keep;
      put();
      const got = { card, rank: s.cards[id], done };
      for (const fn of subs) fn(got);
      return got;
    },
    /** fn({ card, rank, done }) whenever a card's kept. Returns a function that stops it. */
    onPick(fn) {
      subs.add(fn);
      return () => subs.delete(fn);
    },
    // ---------- for whoever's testing (window.casino.powerups) ----------
    /** Put these very cards on the table. */
    deal(ids, l = level()) {
      const ok = [...new Set(ids)].filter((id) => BY_ID.has(id)).slice(0, HAND);
      if (ok.length) (s.hand = { level: l, ids: ok, keep: Math.min(s.keep, ok.length), kept: [], queued: false }), (s.keep = 1), put();
      return this.hand();
    },
    /** Have this card at this rank (0: hand it back). */
    grant(id, r = 1) {
      const card = BY_ID.get(id);
      if (!card) return 0;
      if (r > 0) s.cards[id] = Math.min(card.ranks, Math.floor(r));
      else delete s.cards[id];
      put();
      return rank(id);
    },
    /** No cards, no draws, nothing paid today: a new deck. */
    reset() {
      Object.assign(s, { cards: {}, queue: [], late: [], hand: null, upTo: level(), keep: 1, day: { date: '', paid: 0 }, n: {}, at: {} });
      put();
    },
    /** You've been in the room nobody talks about. */
    find() {
      if (!s.found) (s.found = true), put();
    },

    // ---------- money ----------
    cap,
    capLeft,
    paid,
    /** What of `amount` this card may pay you: all of it, or what's left of today's cap. It's on the
     *  books from then on, so give the player exactly what comes back. */
    money: (amount, id) => (has(id) && amount >= 1 ? book(Math.min(Math.floor(amount), capLeft())) : 0),
    /** A card that tilts the game: does what it's worth fit under today's cap? (all of it, or no) */
    allow(worth, id) {
      const v = Math.ceil(worth);
      if (!has(id) || v > capLeft() || capLeft() <= 0) return false;
      book(v);
      return true;
    },
    /** It pays, and today it's paid all it may: say so on the card. */
    resting: (id) => !!BY_ID.get(id)?.cap && capLeft() <= 0,

    // ---------- "every 10th…" and "once a day" ----------
    /** Count one; true every fx.every-th time. */
    every(id) {
      const n = fx(id)?.every;
      if (!n) return false;
      s.n[id] = ((s.n[id] || 0) + 1) % n;
      put();
      return s.n[id] === 0;
    },
    /** How many it's counted towards the next one. */
    count: (id) => s.n[id] || 0,
    /** 🧪 (the console) It's due: the next one's the one, and a once-a-day card hasn't been used. */
    prime(id) {
      if (fx(id)?.every) s.n[id] = fx(id).every - 1;
      delete s.at[id];
      put();
    },
    /** 🧪 (the console) The cards have paid so much today that this is all that's left. */
    leave(left = 0) {
      if (capLeft() > left) book(capLeft() - left);
    },
    canOnce(id) {
      const per = fx(id)?.per;
      const t = s.at[id];
      if (!per) return false;
      return t == null || (per === 'day' ? dayOf(t) !== dayOf(now()) : now() - t >= per || now() < t);
    },
    /** True (and that's it used) if this once-a-something card is ready. */
    once(id) {
      if (!this.canOnce(id)) return false;
      s.at[id] = now();
      put();
      return true;
    },
  };
}

// ---------- 🎡 roulette: what your cards make of a spin ----------
/** Are these two pockets next to each other on the wheel? */
export function neighbours(a, b) {
  const d = Math.abs(ORDER.indexOf(a) - ORDER.indexOf(b));
  return d === 1 || d === ORDER.length - 1;
}
/**
 * Call it once per spin of yours, when it's settled. bets: [{ covers, pays, amount }].
 * Returns { golden, paid: [{ id, amount }] }: what each card pays on top (through the cap already).
 * However many of them feel sorry for you, a spin never gives back more than you lost on it.
 * (golden: this was a golden ball. Ask goldNext() before the spin to paint it. Rewind is yours to
 * press, so it's not in here: rewind() below.)
 */
export function rouletteCards(deck, n, bets) {
  const golden = deck.every('goldball');
  const paid = [];
  const pay = (id, amount) => {
    const v = deck.money(amount, id);
    if (v > 0) paid.push({ id, amount: v });
    return v;
  };
  let staked = 0;
  let won = 0; // what the winning chips paid, on top of themselves
  let back = 0;
  for (const b of bets) {
    staked += b.amount;
    if (!b.covers.includes(n)) continue;
    won += b.amount * b.pays;
    back += b.amount * (b.pays + 1);
  }
  const net = back - staked;
  if (won && deck.has('midas')) pay('midas', won * deck.fx('midas').more);
  if (net > 0 && golden) pay('goldball', net);
  if (net < 0) {
    let lost = -net;
    const refund = (id, amount) => (lost -= pay(id, Math.min(lost, amount)));
    if (deck.every('rebate')) refund('rebate', staked * deck.fx('rebate').share);
    if (n === 0 && deck.has('zerohero')) refund('zerohero', -net * deck.fx('zerohero').share);
    if (deck.has('nearmiss')) {
      const near = bets.filter((b) => b.covers.length === 1 && neighbours(b.covers[0], n));
      refund('nearmiss', near.reduce((sum, b) => sum + b.amount, 0) * deck.fx('nearmiss').share);
    }
    if (lost >= 1 && deck.capLeft() > 0 && deck.once('secondchance')) refund('secondchance', -net * deck.fx('secondchance').share);
  }
  return { golden, paid };
}
/** The next ball's the golden one. */
export const goldNext = (deck) => deck.has('goldball') && deck.count('goldball') === deck.fx('goldball').every - 1;
/** ⏪ Take a losing spin back: what comes home of `lost`, less what your other cards gave you already
 *  (0: used today, or nothing left under the cap, and then it isn't used up). */
export const rewind = (deck, lost, already = 0) => (lost - already >= 1 && deck.capLeft() > 0 && deck.once('rewind') ? deck.money(lost - already, 'rewind') : 0);

// ---------- 🐂 the bull ----------
/** Bull Whisperer: you were off (ride.over), and you've got hold of the handlebar again. Once a ride.
 *  Returns true if you're back on; ride.saved is then what threw you ('tilt': the payout's the card's). */
export function regrip(deck, ride) {
  if (!deck.has('whisperer') || ride.saved || (ride.over !== 'thrown' && ride.over !== 'tilt')) return false;
  if (ride.over === 'tilt' && deck.capLeft() <= 0) return false; // (it'd be a ride for nothing)
  ride.saved = ride.over;
  ride.over = null;
  ride.x = 0;
  ride.push = 0;
  return true;
}
