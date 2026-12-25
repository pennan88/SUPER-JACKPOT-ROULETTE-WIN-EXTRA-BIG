// 🃏 BLACKJACK: a room of its own, dealt by a very smug dealer, with other players who come and go.
// Six decks, blackjack pays 3 to 2, the dealer stands on all 17s, double on any two cards, split,
// surrender, insurance, up to three hands at once, side bets (Perfect Pairs, 21+3), tipping,
// a hot/cold table, a high-limit table… and a pit boss who doesn't like card counters.

import { SHOWS } from './felt.js';
import { BlackjackTable, SPOTS, SEAT_ANGLES, MAX_HANDS, MY_STOOL, stoolAt } from './blackjack3d.js';
import { DEFAULT_LOOK, BASE } from './avatar.js';
import { celebrate, winLevel } from './fx.js';
import { emit, on } from './events.js';
import { immerse } from './room3d.js';
import { inWorld, toWorld } from './world.js';
import { CardRoom } from './cardroom3d.js';
import { acted, paidOut, spent } from './cardfx3d.js';
import * as powerups from './powerups.js';
import { OUCH, say as line } from './brawl-math.js';

const money = (n) => '$' + Math.round(n).toLocaleString('en-US');
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`); // friends' names
const pick = (a) => a[(Math.random() * a.length) | 0];

const DECKS = 6;
const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const SUITS = ['S', 'H', 'D', 'C'];
const TABLES = {
  classic: { chips: [5, 25, 100, 500, 1000], min: 5, side: [0, 5, 25, 100], tip: 5, botBet: 1, name: 'BLACKJACK', sub: '$5 minimum · no maximum · pays 3 to 2', dealer: 'The Dealer' },
  highlimit: { chips: [100, 500, 1000], min: 500, side: [0, 100, 250, 500], tip: 50, botBet: 10, name: 'HIGH LIMIT', sub: '$500 minimum · no maximum · Madame Vivienne dealing', dealer: 'Madame Vivienne' },
};
const BAN_MS = 90_000; // escorted out: no blackjack for a bit
const BOSS_DOOR = { x: 8, z: 3.6 };
const BOSS_SPOT = { x: 2.55, z: 2.05 };

// ---------- the rules ----------
const rankValue = (r) => (r === 'A' ? 11 : 'JQK'.includes(r) || r === '10' ? 10 : +r);
export function handValue(cards) {
  let total = 0;
  let aces = 0;
  for (const c of cards) {
    total += rankValue(c.rank);
    if (c.rank === 'A') aces++;
  }
  while (total > 21 && aces) {
    total -= 10;
    aces--;
  }
  return { total, soft: aces > 0 };
}
const isBlackjack = (cards) => cards.length === 2 && handValue(cards).total === 21;
// Hi-Lo: 2–6 are +1, 10s and aces are −1 (the pit boss keeps this count too)
const hiLo = (c) => (rankValue(c.rank) <= 6 ? 1 : rankValue(c.rank) >= 10 ? -1 : 0);

function newShoe() {
  const shoe = [];
  for (let d = 0; d < DECKS; d++) for (const suit of SUITS) for (const rank of RANKS) shoe.push({ rank, suit });
  for (let i = shoe.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shoe[i], shoe[j]] = [shoe[j], shoe[i]];
  }
  return shoe;
}

// ---------- side bets ----------
const isRed = (c) => c.suit === 'H' || c.suit === 'D';
/** Perfect Pairs on your first two cards: [name, pays] or null. */
export function perfectPairs([a, b]) {
  if (a.rank !== b.rank) return null;
  if (a.suit === b.suit) return ['PERFECT PAIR', 25];
  if (isRed(a) === isRed(b)) return ['COLOURED PAIR', 12];
  return ['MIXED PAIR', 5];
}
const ORDER = (r) => RANKS.indexOf(r) + 1; // A=1 … K=13
/** 21+3: your two cards + the dealer's up card as a three-card poker hand. */
export function twentyOnePlus3(cards) {
  const flush = cards.every((c) => c.suit === cards[0].suit);
  const ranks = cards.map((c) => ORDER(c.rank)).sort((x, y) => x - y);
  const trips = ranks[0] === ranks[2];
  const run = (r) => r[1] === r[0] + 1 && r[2] === r[1] + 1;
  const straight = run(ranks) || (ranks[0] === 1 && run([ranks[1], ranks[2], 14])); // A-2-3 or Q-K-A
  if (trips && flush) return ['SUITED TRIPS', 100];
  if (straight && flush) return ['STRAIGHT FLUSH', 40];
  if (trips) return ['THREE OF A KIND', 30];
  if (straight) return ['STRAIGHT', 10];
  if (flush) return ['FLUSH', 5];
  return null;
}

// ---------- the dealer's mouth ----------
const QUIPS = {
  welcome: ['Welcome. Try not to cry on the felt.', 'Ah, fresh money. I mean, a fresh face.', 'Sit, sit. The house has missed you.'],
  deal: ['Cards are coming.', 'Good luck. You will need it.', "Let's see how this goes wrong."],
  hit: ['Bold.', 'Another? Sure.', 'Living dangerously.', 'If you say so.'],
  stand: ['Standing on that? Brave.', 'Interesting choice.', 'Fine. My turn.'],
  double: ['Feeling brave?', 'Double or nothing. Mostly nothing.', 'Ooh, a high roller.'],
  split: ['Two hands, twice the disappointment.', 'Splitting. How ambitious.', 'Now you can lose in stereo.'],
  surrender: ['Walking away? Wise. Rare, but wise.', 'Half is better than nothing. Barely.', 'Retreat! A classic.'],
  insurance: ['Insurance? Against what, exactly?', 'Would you like to insure your insurance?'],
  bust: ['Oof. So close to twenty-one, and yet.', 'Bust. Happens to the best. Mostly to you.', 'Twenty-two is not a lucky number.', 'The cards have spoken.'],
  playerBJ: ["Blackjack. Beginner's luck, obviously.", 'Hmph. Enjoy it while it lasts.', "I'll allow it."],
  dealerBJ: ['Would you look at that. Blackjack.', 'Natural. Like my talent.', 'The house always wins. Well, mostly.'],
  dealerBust: ['...The cards are sticky today.', "That's never happened before. Ever.", 'I let you have that one.'],
  win: ['Fine. Take your chips.', "Enjoy it. It won't last.", 'Congratulations, I suppose.'],
  lose: ['Better luck next time. There is always a next time.', 'Thank you for your donation.', 'The house thanks you.'],
  push: ['Nobody wins. My favourite.', 'A tie. How thrilling.', 'Push. Your money lives to lose another day.'],
  shuffle: ['Fresh shoe. Everybody look away.', 'Shuffling. No, I am not counting. Are you?'],
  join: ['Oh good, another one.', 'Welcome. Wallet out, please.', 'A new victim. I mean, player.'],
  side: ['A side bet. How very optimistic.', 'The side bets. Where hope goes to retire.'],
  sideWin: ['Hm. The side bet. Lucky.', "Don't get used to it."],
  tip: ['Oh! How generous. I may like you after all.', 'Thank you, friend. The cards will be kind. Maybe.', 'A tip! You are my favourite now.'],
  stiffed: ['A big win and not a penny for me. Noted.', 'No tip? After that? I will remember this.', 'Wow. Just... wow. Enjoy MY money.'],
  hot: ['The table is heating up. Suspicious.', "Everybody's winning. I hate it."],
  cold: ['Ah, a cold table. My favourite weather.', 'Brrr. Feel that? That is the house winning.'],
};
// once you've tipped, the dealer is a delight (for a few hands)
const NICE = {
  deal: ['Here you go, friend. Good luck!', 'Cards for my favourite player.'],
  hit: ['Go on, you can do it!', 'Good luck on this one!'],
  stand: ['Solid choice.', 'Smart. Let me see what I can do.'],
  bust: ['Ah, unlucky! Next one is yours.', 'So close! Chin up.'],
  lose: ["You'll get me next time, I'm sure.", 'Tough one. I almost feel bad.'],
  win: ['Well played! Truly.', 'Beautiful! Enjoy it.'],
  playerBJ: ['Blackjack! Wonderful!', 'Look at that! Well done!'],
  dealerBJ: ['Ah, sorry friend. Blackjack. It happens.'],
  push: ['A tie. At least nobody lost!'],
};

// ---------- the other players ----------
// style: basic = roughly by the book, reckless = hits and doubles too much,
// grandma = always hits on 16, nervous = stands far too early
const REGULARS = [
  { name: 'Crypto Kevin', style: 'reckless', bets: [50, 100, 250, 500], look: { top: 'hoodie', glasses: 'shutters', hair: 'spiky', hairColor: '#e8c46a' }, lines: { hi: 'gm gm. Wen blackjack?', win: 'To the moon! 🚀', lose: "It's a dip. I'm buying the dip.", bust: 'Diamond hands... bust hands.', bye: 'Gotta check my portfolio. brb forever.' } },
  { name: 'Grandma Edna', style: 'grandma', bets: [5, 10, 25], look: { hair: 'bun', hairColor: '#d9d9d9', top: 'bathrobe', glasses: 'monocle', build: 'slim', face: 'grin' }, lines: { hi: 'Hello dears. Is this the bingo?', win: 'Ooh! Bingo!', lose: 'Back in my day the cards were nicer.', bust: 'Grandma always hits on 16.', bye: 'Time for my programme. Toodles!' } },
  { name: 'Big Tony', style: 'basic', bets: [100, 250, 500], look: { build: 'big', top: 'leather', neck: 'chain', hair: 'bald', facial: 'stubble', glasses: 'aviators', face: 'cool' }, lines: { hi: "Deal me in. Tony don't lose.", win: 'Tony told you.', lose: 'This dealer and me? We gonna talk.', bust: 'Fuhgeddaboudit.', bye: 'I got a guy to see about a thing.' } },
  { name: 'Tourist Tim', style: 'basic', bets: [10, 25, 50], look: { top: 'hawaiian', hat: 'cap', neck: 'lei', face: 'shock' }, lines: { hi: 'Is this where you win the car?', win: 'Wait, I WON? Honey!!', lose: 'Is that... bad?', bust: 'What does bust mean?', bye: 'Our tour bus is leaving!' } },
  { name: 'Lucky Linda', style: 'basic', bets: [25, 50, 100], look: { hair: 'long', hairColor: '#c0182a', top: 'sequin', glasses: 'stars', build: 'slim' }, lines: { hi: 'I brought my lucky rabbit foot. And a spare.', win: 'Luck is a skill, darling.', lose: 'The rabbit foot is on a break.', bust: 'I blame the lighting.', bye: 'Kisses! Off to the slots.' } },
  { name: 'Chad', style: 'reckless', bets: [100, 200, 500], look: { top: 'tank', build: 'big', hat: 'cap', glasses: 'aviators', hair: 'buzz', shirt: '#dce8f6' }, lines: { hi: 'Yo. I only double.', win: "LET'S GOOO", lose: 'Bro. Bro.', bust: 'Bro that card was rigged.', bye: 'Gym time. Later, nerds.' } },
  { name: 'Sweaty Steve', style: 'nervous', bets: [5, 10, 25], look: { top: 'tshirt', shirt: '#ff9ad0', hair: 'short', facial: 'mustache', face: 'shock' }, lines: { hi: 'Just one hand. Just one.', win: 'Oh thank god. Okay. Okay.', lose: "That was the rent. That's fine.", bust: 'Why did I hit? WHY DID I HIT?', bye: 'I should... go. I should go.' } },
  { name: "Dave's cousin Rob", style: 'reckless', bets: [25, 50, 100], look: { top: 'hawaiian', hair: 'mohawk', facial: 'goatee', hat: 'cowboy' }, lines: { hi: 'Dave says hi. Dave says you owe him.', win: 'Wait till Dave hears.', lose: "Dave's gonna laugh at me.", bust: 'Runs in the family.', bye: 'Gotta go find Dave.' } },
  { name: 'The Professor', style: 'basic', bets: [50, 100], look: { top: 'tux', neck: 'bowtie', glasses: 'monocle', hair: 'bald', facial: 'beard', hairColor: '#d9d9d9' }, lines: { hi: 'Statistically, I am already ahead.', win: 'As the models predicted.', lose: 'An outlier. Noted.', bust: 'The variance is... considerable.', bye: 'I have a lecture on probability. Ironic.' } },
  { name: 'Party Pam', style: 'reckless', bets: [25, 50, 100], look: { hair: 'ponytail', hairColor: '#ff9ad0', top: 'tank', hat: 'party', glasses: 'hearts', shirt: '#2de0ff' }, lines: { hi: 'Is this the party table? It is now!', win: 'WOOOO! Shots!', lose: 'Whatever! More shots!', bust: 'Oopsie!', bye: 'The club is calling me!' } },
];
const BOT_TALK = {
  hit: ['Hit me!', 'One more.', 'Card, please.', 'Gimme.'],
  stand: ["I'll stay.", 'Good for me.', 'Stand.', "I'm good."],
  double: ['Double down, baby!', 'Double!', 'All in. Well, double.'],
  bj: ['BLACKJACK!', 'Natural, baby!', 'Twenty-one! Pay me!'],
  // about you
  bustCard: ["Whoa, you're hitting that? Against a", "Hey! That's the dealer's bust card! He's showing a"],
  tookIt: ['See?! You took his bust card!', 'That was HIS card! You took it!', 'Unbelievable. You took the bust card.'],
  cheer: ['Nice hand!', 'Teach me your ways!', 'Now THAT is how you play!', 'Legend.'],
  clap: ['Blackjack! Nice!', 'Ooh, a natural!', '👏👏👏'],
  rookie: ['Oof. Rookie.', 'Happens to all of us.', 'Ouch.'],
  hot: ['This table is ON FIRE! 🔥', "We're all getting rich!", 'Nobody leave! The table is hot!'],
  drunk: ['Is it just me or are the cards spinning?', 'I love you guys. I love this table.', 'Who ordered all these drinks? Me? Nice.', 'Wait, which ones are my cards?'],
};

const PIT_BOSS_LOOK = { top: 'leather', neck: 'necktie', hair: 'bald', facial: 'stubble', glasses: 'shutters', face: 'cool', build: 'big', pants: '#1f1f24', shoes: '#0a0a0a' };
const bossLook = () => ({ ...DEFAULT_LOOK, skin: pick(BASE.skin), ...PIT_BOSS_LOOK });

/**
 * @param onOpen / onClose   only one 3D room renders at a time
 * @param adjust(delta, loose)  chips in or out. loose: nothing to do with the bet (a tip, a present)
 * @param onRound({ net, staked, multiple, mult })  a round is over (XP, challenges, the loyalty card)
 * @param booze       how drunk you are: a drunk table's a chatty table ({ level() })
 * @param highLimit() is the high-limit perk switched on?
 * @param escorted()  🚨 the pit boss is walking you out of the room (in the casino: the rope goes up
 *                    across the archway while banned() says so)
 * @param regulars()  🤖 the names of your 👯 room's regulars (others3d.js): they're not at this table too
 * @param online()    the 👯 room (online.js), if you're in one: then the room's server deals (sync)
 */
export function createBlackjack({ sound, toast, getBalance, adjust, onOpen, onClose, onRound, booze, highLimit, escorted, regulars = () => [], online = () => null }) {
  let el = null;
  let table = null;
  let view3d = null; // 🎥 first person, and the controls as a console on the table (room3d.js)
  let T = TABLES.classic;
  let shoe = newShoe();
  let count = 0; // the running Hi-Lo count
  let phase = 'bet'; // bet | deal | insurance | play | bots | dealer | escort
  // a table shut mid-hand (you got knocked off your stool: brawl.js) stops dealing right there: the
  // round's waits never come back, instead of playing on at a table that isn't there
  let life = 0;
  const wait = (ms) => {
    const at = life;
    return new Promise((r) => setTimeout(() => at === life && r(), ms));
  };
  let bet = 0; // per hand
  let nHands = 1;
  let side = { pairs: 0, trips: 0 };
  let lastBet = 25;
  let hands = []; // yours: { cards, entries, bet, done, doubled, fromSplit, fromAces, surrendered }
  let active = 0;
  let dealer = { cards: [], entries: [], hole: null };
  let insurance = 0;
  let sideStaked = 0;
  let sideBack = 0;
  let churnTimer = 0;
  let round = 0;
  let mood = 0; // > 0 after a tip: a nice dealer. < 0 after you stiff him.
  let lastTip = -99;
  let heat = 0; // -5 … +5: a cold or hot table
  let tookBust = false;
  let avgBet = 0;
  let suspicion = 0;
  let bannedUntil = 0;
  let visitors = []; // the pit boss: { kind, name, t3, bubble, tag }
  // 🃏 your power-ups at this table
  let props = null; // the things they leave on it (cardroom3d.js)
  let hearts = null; // 💝 he likes you: stop()
  let adored = 0; // …for this many more hands
  let peekDue = false; // 🪞 the tenth hand: his sleeve catches
  let rigged = null; // 🧪 casino.blackjack.rig(): the next hand's cards
  let walkedAway = false; // you got up mid-hand: you stand on what you've got, and the dealer plays it out
  const seats = SEAT_ANGLES.map((deg) => ({ deg, bot: null }));
  // 🪑 the stool you're on (the middle one till you pick another: setSeat). In the casino you're only
  // on it once you've sat down; till then any regular can have it
  let myDeg = 0;
  const sat = () => !table?.wing || table.wing.sitting || table.wing.seat > 0.5;

  // ---------- 👯 a 👯 room's table: the room server deals (server/rooms.mjs), this is the view of it ----------
  // Everybody at it sees the same shoe, the same dealer and the same regulars; each plays their own
  // stool. The cards come in as snapshots (sync) and are dealt onto the felt as they appear. Money's
  // still yours: a hand costs what's bet on it when it's dealt, and pays bet × pays when it's settled.
  let net = null; // the room's table, as last sent (null: not in a room)
  let netId = 0; // which player in the room is you
  let netMode = false; // the table that's open is the room's (decided as you walk in)
  let netEnds = 0; // when its clock runs out, on ours
  let netIn = 0; // the round your chips went down for (-1: the next deal): only that one costs or pays
  let netPaid = 0; // …what its hands have cost you so far
  let netSettled = 0; // the last round paid out
  let netForfeit = 0; // a round you were knocked out of (main.js gave the bet back)
  let netTimer = 0;
  let netSitAt = -1e9; // when we last asked for a stool (and when we last got up)
  let netLeaveAt = -1e9;
  let netBusy = false; // dealing what's new
  let netDirty = false;
  let netSeen = false; // the regulars already there are just there; later ones walk in
  let netFriends = []; // friends' cards, for the totals over them
  let netActs = '';
  let shown = { round: 0, cards: new Map(), stacks: new Map(), swept: 0 }; // what's on the felt
  const netRegs = new Map(); // 🤖 the floor's card-playing regulars on a stool nobody's dealt to: id → { deg, seen }
  const send = (act, extra) => online()?.bj?.(act, extra) ?? Promise.resolve(false);
  const toCard = (c) => ({ rank: c.slice(0, -1), suit: c.slice(-1) });
  const mySeat = () => net?.seats.find((s) => s.who === netId && netId);
  const myLive = () => !!mySeat()?.hands.length && net.phase !== 'done';
  const myTurn = () => (net?.phase === 'play' && net.turn && mySeat()?.seat === net.turn.seat ? mySeat().hands[net.turn.hand] : null);
  const friendName = (id) => online()?.others?.().find((p) => p.id === id)?.name || 'A friend';
  const netBetting = () => !!mySeat() && (net.phase === 'idle' || net.phase === 'bets') && !mySeat().bet;
  const resultText = (hs) => {
    const won = hs.reduce((a, h) => a + h.bet * (h.pays - 1), 0);
    return hs.every((h) => h.result === 'bust') ? 'BUST' : won > 0 ? `+${money(won)}` : won < 0 ? `−${money(-won)}` : 'PUSH';
  };

  /** The room's table, from online.js (null: not in a room). Pays out even with the table shut. */
  function sync(t, id) {
    net = t && Array.isArray(t.seats) && Array.isArray(t.dealer) ? t : null;
    netId = id || 0;
    if (!net) return;
    netEnds = performance.now() + (t.left || 0);
    const me = mySeat();
    if (me?.bet && (t.phase === 'idle' || t.phase === 'bets')) (netIn = -1), (netPaid = 0); // your chips are down: the next deal is yours (the last hand's cost is history)
    if (me?.hands.length) {
      if (netIn === -1) (netIn = t.round), (netPaid = 0);
      if (netIn === t.round) {
        const cost = me.hands.reduce((a, h) => a + h.bet, 0);
        if (cost > netPaid) adjust(-(cost - netPaid)), (netPaid = cost);
        if (t.phase === 'done' && netSettled !== t.round) {
          netSettled = t.round;
          if (netForfeit !== t.round) payOut(me.hands, netPaid);
          walkedAway = false;
        }
      }
    }
    relink(); // (just walked into a room with the table open, or out of one)
    if (!netMode || !table) return;
    netSeats();
    netDirty = true;
    netApply();
    render();
  }

  // ---------- 🃏 your power-ups at the table ----------
  const inRoom = (v) => (table?.wing ? toWorld(table.wing, v) : null);
  /** Their shaders, while nobody's looking (only the ones you have). */
  function prepCards() {
    if (!table) return;
    props ??= new CardRoom(table);
    if (powerups.has('darling')) props.prep('heart', 7);
    if (['tiebreaker', 'sleeve', 'blindeye'].some(powerups.has)) props.prep('scales');
  }
  powerups.onPick(() => setTimeout(prepCards, 1500));
  /** ⚖️ These hands pushed. Every fifth one ever is a win: what that pays, and which. */
  function tieBreaker(pushed) {
    const out = [];
    for (const h of pushed) {
      if (!powerups.every('tiebreaker')) continue;
      const amount = powerups.money(h.bet, 'tiebreaker');
      if (amount) out.push({ h, amount });
      else spent('tiebreaker');
    }
    return out;
  }
  function tieBroken(won) {
    const amount = won.reduce((a, w) => a + w.amount, 0);
    if (!amount) return 0;
    adjust(amount);
    if (!el) return amount;
    const at = SPOTS.shows('scales');
    acted('tiebreaker', { amount, line: 'Fifth push. That one was a win', from: inRoom(at) });
    props?.pop('scales', { at, size: SHOWS.scales[3], secs: 3, spin: 1, face: SPOTS.myRot() });
    [659, 784, 988, 1319].forEach((f, i) => sound.blip(f, 0.16, 'triangle', 0.09, i * 0.09)); // ding-a-ling
    table.gesture('facepalm', 2.6);
    table.talk('dealer', 'A tie is a TIE. …Fine.', 2600);
    return amount;
  }
  /** 👑 Your chips are gold: what you came out ahead by pays 5% more. */
  function goldPays(net) {
    if (!(net > 0) || !powerups.has('midas')) return;
    const amount = powerups.money(net * powerups.fx('midas').more, 'midas');
    if (amount) adjust(amount);
    if (el) paidOut('midas', amount, { line: '5% more, in gold', from: inRoom(SPOTS.by(0, 0.3, 0)) });
  }
  const gild = () => table?.gild(powerups.has('midas'));
  powerups.onPick(({ card }) => card.id === 'midas' && setTimeout(gild, 1500));
  /** 💝 The hearts round the dealer's head, for as long as your tip's still working. */
  function fancy() {
    const on = !!table && adored > 0 && powerups.has('darling');
    if (on && !hearts && props) {
      hearts = props.swarm('heart', {
        n: 7,
        path(i, t, o) {
          const still = document.body.classList.contains('reduce-motion');
          const u = still ? (i + 0.5) / 7 : (t * 0.16 + i / 7) % 1;
          const a = i * 2.4 + (still ? 0 : t * 0.5);
          o.position.set(Math.sin(a) * 0.62, 0.15 + u * 1.35, -2.3 + Math.cos(a) * 0.3);
          o.rotation.y = Math.sin(t * 2 + i) * 0.5;
          o.scale.setScalar(0.15 * Math.sin(u * Math.PI) * Math.min(1, adored / 2));
        },
      });
    } else if (!on && hearts) hearts = hearts();
  }
  /** 🪞 His sleeve's a bit loose: the hidden card, for as long as he doesn't notice. */
  async function sleeve() {
    const hole = dealer.hole;
    if (!peekDue || !hole || !hands.length || hands.every((h) => isBlackjack(h.cards))) return;
    peekDue = false;
    if (!powerups.allow(powerups.fx('sleeve').worth * hands.reduce((a, h) => a + h.bet, 0), 'sleeve')) return spent('sleeve');
    const at = SPOTS.dealer(1);
    acted('sleeve', { line: `Psst. He's got ${/^(8|A)$/.test(hole.rank) ? 'an' : 'a'} ${hole.rank === 'A' ? 'ACE' : { J: 'JACK', Q: 'QUEEN', K: 'KING' }[hole.rank] || hole.rank} down there`, from: inRoom(at.clone().add({ x: 0, y: 0.3, z: 0 })) });
    props?.pop('mirror', { at: at.clone().add({ x: 0.62, y: 0.32, z: 0.1 }), size: 0.42, secs: 2.8, face: SPOTS.myRot() - 0.5 });
    [2637, 3136, 3951].forEach((f, i) => sound.blip(f, 0.22, 'sine', 0.05, i * 0.07)); // a glint
    await table.peek(dealer.entries[1]);
  }

  function payOut(list, staked) {
    const back = Math.floor(list.reduce((a, h) => a + h.bet * h.pays, 0));
    if (back) adjust(back);
    const tied = tieBroken(tieBreaker(list.filter((h) => h.result === 'push')));
    adored = Math.max(0, adored - 1);
    fancy();
    const won = back - staked;
    goldPays(won);
    list.forEach((h) => {
      if (h.result === 'bj') emit('blackjack', { type: 'natural' });
      if (h.pays >= 2 && h.cards.length >= 5) emit('blackjack', { type: 'charlie' });
    });
    onRound?.({ net: won, staked, multiple: back / staked, mult: T === TABLES.highlimit ? 1.5 : 1 });
    if (!el) return;
    if (won > 0) {
      banner(list.some((h) => h.result === 'bj') ? `BLACKJACK! +${money(won)}` : `YOU WIN ${money(won)}`, 'win');
      const level = winLevel(won, staked);
      celebrate({ net: won, level, origin: { x: innerWidth / 2, y: innerHeight * 0.55 } });
      sound.win(level);
      say('win');
    } else if (won === 0 && tied) {
      banner(`TIE BREAKER! +${money(tied)}`, 'win');
    } else if (won < 0) {
      banner(list.every((h) => h.result === 'bust') ? 'BUST' : 'DEALER WINS', 'lose');
      say('lose');
    } else {
      banner('PUSH', '');
      say('push');
    }
  }

  // who's on which stool: the regulars as the table's own people, friends' cards for their totals
  // (their avatars are others3d.js's: guestSeat puts them on their stool), and yours
  function netSeats() {
    const t = net;
    if (!t || !table) return;
    netFriends = [];
    let walkIns = netSeen ? 1 : seats.length; // (the ones who turn up later: one at a time, never a crowd on one frame)
    for (const seat of seats) {
      const s = t.seats.find((x) => x.seat === seat.deg);
      if (seat.bot && !seat.bot.leaving && seat.bot.name !== s?.npc) leave(seat);
      if (s?.npc && !seat.bot && walkIns-- > 0) join(seat, netSeen, REGULARS.find((r) => r.name === s.npc));
      const cards = (s?.hands ?? []).flatMap((h) => h.cards.map(toCard));
      const result = t.phase === 'done' && s?.hands.length ? resultText(s.hands) : '';
      const turn = t.turn?.seat === seat.deg;
      if (seat.bot && !seat.bot.leaving) Object.assign(seat.bot, { hand: cards.length ? { cards, doubled: false } : null, turn, result });
      else if (s?.who && s.who !== netId && cards.length) netFriends.push({ deg: seat.deg, cards, result, turn });
    }
    netSeen = true;
    const me = mySeat();
    hands = (me?.hands ?? []).map((h) => ({ cards: h.cards.map(toCard), entries: [], bet: h.bet, fromSplit: !!h.split, doubled: false }));
    dealer = { cards: t.dealer.filter(Boolean).map(toCard), entries: [], hole: null };
  }

  // deal what's new onto the felt, one card at a time (a burst of snapshots: the latest one wins)
  async function netApply() {
    if (netBusy || !table) return;
    netBusy = true;
    const at = life;
    try {
      while (netDirty && at === life && table) {
        netDirty = false;
        await netDraw(at);
      }
    } finally {
      if (at === life) netBusy = false; // (one bad snapshot never stops the dealing for good)
    }
  }
  async function netDraw(at) {
    const t = net;
    if (!t) return;
    const me = mySeat();
    // the chips: on every stool's circle (yours: your own), swept off when the hand's paid
    const done = t.phase === 'done';
    if (done && shown.swept !== t.round) {
      shown.swept = t.round;
      for (const s of t.seats) {
        if (s === me) s.hands.forEach((h, i) => table.sweepStack('bet' + i, h.pays > 0));
        else table.sweepStack('nb' + s.seat, s.hands.some((h) => h.pays > 0));
      }
      if (me?.hands.length) setTimeout(() => el && sound.chip(), 300);
    }
    const want = new Map();
    for (const s of t.seats) {
      if (s === me) {
        if (!done) s.hands.forEach((h, i) => want.set('bet' + i, [h.bet, SPOTS.bet(i, s.hands.length)]));
      } else if (s.bet || (s.hands.length && !done)) want.set('nb' + s.seat, [s.bet || s.hands.reduce((a, h) => a + h.bet, 0), SPOTS.seatBet(s.seat)]);
    }
    for (const [k, [amount, to]] of want) {
      const sig = `${amount}|${to.x.toFixed(2)}|${to.z.toFixed(2)}`;
      if (shown.stacks.get(k) !== sig) table.setStack(k, amount, to), shown.stacks.set(k, sig);
    }
    for (const k of [...shown.stacks.keys()]) if (!want.has(k)) (done || table.removeStack(k)), shown.stacks.delete(k);
    // your own pile: what you bet, till it's dealt; then the next one, ready to go
    if (me?.hands.length) table.removeStack('pending'), (bet = 0);
    else if (me?.bet && me.bet !== bet) table.setStack('pending', (bet = me.bet), SPOTS.bet(0, 1));
    else if (me && !me.bet && !bet && t.phase === 'idle' && (bet = Math.min(lastBet, Math.floor(getBalance())))) table.setStack('pending', bet, SPOTS.bet(0, 1));

    // the cards: last hand's off to the discard pile first
    const any = t.dealer.length || t.seats.some((s) => s.hands.length);
    if (shown.cards.size && (!any || t.round !== shown.round)) {
      shown.cards.clear();
      await table.clearCards();
      if (at !== life) return;
    }
    if (t.round !== shown.round && any && chatty(0.3)) say('deal');
    shown.round = t.round;
    // round the table like a deal: first cards first, the dealer last each time
    const seq = t.dealer.map((code, i) => ({ key: 'd' + i, code, i, o: 9, to: SPOTS.dealer(i), rot: 0 }));
    for (const s of t.seats) {
      const count = {};
      let k = 0;
      s.hands.forEach((h, hi) =>
        h.cards.forEach((code, i) => {
          count[code] = (count[code] || 0) + 1;
          const to = s === me ? SPOTS.hand(hi, s.hands.length, i) : SPOTS.seatCard(s.seat, k++ + hi * 0.6);
          seq.push({ key: `${s.seat}:${code}#${count[code]}`, code, i, o: SEAT_ANGLES.indexOf(s.seat), to, rot: s === me ? SPOTS.myRot() : SPOTS.seatRot(s.seat) });
        })
      );
    }
    seq.sort((a, b) => a.i - b.i || a.o - b.o);
    for (const c of seq) {
      if (at !== life || !table) return;
      const had = shown.cards.get(c.key);
      if (!had) {
        cardSnap();
        // (the hole card: face down, and nobody's told what it is till the dealer turns it over)
        const entry = await table.deal(toCard(c.code || 'AS'), c.to, !!c.code, c.rot);
        shown.cards.set(c.key, { code: c.code, to: c.to, entry });
        renderTotals();
      } else if (c.code && !had.code) {
        // (every card's its own shape cut from the one card sheet: the hole card becomes the real one)
        had.entry.mesh.geometry = table.cardGeo(toCard(c.code));
        had.code = c.code;
        cardSnap();
        await table.flip(had.entry);
      } else if (!had.to.equals(c.to)) {
        had.to = c.to;
        await table.move(had.entry, c.to); // (a split: the pair slides apart)
      }
    }
  }

  // twice a second: the clock on the rail, the regulars coming and going, and your stool: up off it
  // (F, or a punch) is up from the table; sat on it and the dealer's forgotten you (a dropped
  // connection) is sat down again
  function netWatch() {
    if (!netMode || !table || !net) return;
    const me = mySeat();
    const sitting = !!table.wing?.sitting;
    const now = performance.now();
    if (me && !sitting && now - netLeaveAt > 2000) {
      netLeaveAt = now;
      send('leave');
    } else if (!me && sitting && now - netSitAt > 3000) sitNet(myDeg);
    netSeats();
    render();
  }
  function sitNet(deg) {
    netSitAt = performance.now();
    send('sit', { seat: deg }).then((ok) => {
      if (ok || mySeat() || !table?.wing?.sitting) return;
      toast('🪑 Somebody beat you to that stool.');
      table.wing.sitting = false;
    });
  }
  const mineAt = (seat) => seat.deg === myDeg && sat();

  // 👯 which room's table this is (0: your own). The table's opened behind the loading curtain, long
  // before you're in a room, and you can walk into a room (or out of one) with it open: then it turns
  // into the room's table, or back into yours. Between hands only: a hand that's half dealt plays out
  // first, and a dropped connection gets a moment to come back before the room's table goes.
  let linked = 0;
  let linkLost = 0;
  let linkTimer = 0;
  const linkWanted = () => (table?.wing && net && netId && online()?.myId?.() === netId ? netId : 0);
  function relink() {
    if (!el || !table) return;
    const want = linkWanted();
    if (want === linked) return void (linkLost = 0);
    if (linked && !want) {
      const now = performance.now();
      if (!linkLost) linkLost = now;
      if (now - linkLost < 2500) return;
    }
    if (!linked && phase !== 'bet') return; // (your own hand first: the next one's the room's)
    linkLost = 0;
    if (linked) unlink();
    if (want) toNet(want);
    else toSolo();
  }
  // the felt, bare: no cards, no chips, nobody's totals
  function clearFelt() {
    for (const k of [...guests.keys()]) guestGone(k);
    table.clearCards();
    for (const k of [...table.stacks.keys()]) table.removeStack(k);
    hands = [];
    dealer = { cards: [], entries: [], hole: null };
    netFriends = [];
    walkedAway = false;
    netActs = '';
    $('.bj-extras').innerHTML = ''; // (the rail's buttons are the new table's)
  }
  // everybody at the table gets up and goes (the new table's people walk in after)
  const everybodyUp = () => seats.forEach((s) => s.bot && leave(s));
  // the room's table's gone: a hand of yours it never got to pay out, you get the chips back for
  function unlink() {
    // (only a hand that was really dealt and charged: a bet still waiting for the deal never cost you a thing)
    if (netIn > 0 && netPaid && netSettled !== netIn && netForfeit !== netIn) {
      adjust(netPaid);
      netForfeit = netIn;
      toast('🃏 The room\'s table packed up mid-hand: your chips came back.');
    }
    if (mySeat()) send('leave');
    clearInterval(netTimer);
    life++; // (whatever it was dealing stops right there)
    netMode = false;
    netBusy = false;
    netDirty = false;
    netIn = 0;
    netPaid = 0;
    netRegs.clear();
    linked = 0;
  }
  function toNet(id) {
    clearFelt();
    everybodyUp();
    side = { pairs: 0, trips: 0 }; // (no side bets at a room's table)
    nHands = 1;
    bet = 0;
    phase = 'bet';
    linked = id;
    netMode = true;
    netSeen = true; // (its people walk in, one by one)
    shown = { round: 0, cards: new Map(), stacks: new Map(), swept: 0 };
    netRegs.clear();
    netTimer = setInterval(netWatch, 500);
    sync(net, netId);
  }
  function toSolo() {
    clearFelt();
    everybodyUp();
    phase = 'bet';
    bet = Math.min(lastBet, Math.floor(getBalance()));
    if (bet) table.setStack('pending', bet, SPOTS.bet(0, 1));
    render();
    // a regular or two of your own wanders over once the room's lot have gone
    setTimeout(() => el && !netMode && churn(0, 0.5), 2600);
  }

  const $ = (s) => el.querySelector(s);
  const seated = () => seats.map((s) => s.bot).filter((b) => b && b.ready && !b.leaving);
  const inHand = () => seated().filter((b) => b.hand);
  const rightOf = () => inHand().filter((b) => b.deg > myDeg).sort((a, b) => b.deg - a.deg); // dealt before you
  const leftOf = () => inHand().filter((b) => b.deg < myDeg).sort((a, b) => b.deg - a.deg); // after you
  const drunk = () => booze?.level?.() || 0;
  const hot = () => heat >= 3;

  // 💬 what people say is a speech bubble in the room (blackjack3d.js), where you'll see it sat down
  function say(kind, extra = '') {
    if (!el || !table) return;
    table.talk('dealer', extra || pick(mood > 0 && NICE[kind] ? NICE[kind] : QUIPS[kind]), 2800);
  }

  function botSay(bot, text, ms = 2400) {
    if (!el || !table || !bot?.t3) return;
    table.talk(bot.t3, text, ms);
  }
  // someone at the table pipes up (a drunk table is a chatty table)
  const chatty = (p) => Math.random() < Math.min(0.95, p * (1 + drunk() * 0.4));
  const someone = (pref) => {
    const list = seated();
    return list.find((b) => b.style === pref) || pick(list);
  };

  // the big news (BUST, BLACKJACK!) pops up over the middle of the table
  const banner = (text, cls = '') => table?.banner(text, cls);

  const cardSnap = () => {
    sound.blip(2600, 0.02, 'square', 0.04);
    sound.blip(900, 0.03, 'triangle', 0.05, 0.01);
  };

  function draw() {
    if (shoe.length < 15) {
      shoe = newShoe();
      count = 0;
    }
    return shoe.pop();
  }

  // ---------- the other players come and go ----------
  // (at a room's table everybody sees the regular with the same face)
  const randomLook = (base) => ({ ...DEFAULT_LOOK, skin: netMode ? BASE.skin[[...base.name].reduce((a, c) => a + c.codePointAt(0), 0) % BASE.skin.length] : pick(BASE.skin), ...base.look });
  // 🤖 somebody who's out on the floor already (your 👯 room's regulars: Big Tony at the wheel) isn't
  // at this table as well. regulars(): their names ("Big Tony 🤖"); "Grandma" is Grandma Edna
  function elsewhere(name) {
    let names = [];
    try {
      names = regulars() || [];
    } catch {
      names = [];
    }
    return names.some((n) => {
      const r = String(n).replace(/🤖/gu, '').trim();
      return !!r && (name === r || name.startsWith(r + ' '));
    });
  }

  function join(seat, walkIn = true, chosen = null) {
    if (!table || seat.bot || isGuests(seat) || mineAt(seat)) return;
    // (at your own table there's always a stool left for you: four others at most, like it's always been)
    if (!chosen && seats.filter((s) => s.bot && !s.bot.leaving).length + guests.size >= SEAT_ANGLES.length - 1) return;
    const used = new Set(seats.map((s) => s.bot?.name));
    const who = chosen || pick(REGULARS.filter((r) => !used.has(r.name) && !elsewhere(r.name)));
    if (!who) return;
    const bot = { ...who, deg: seat.deg, ready: !walkIn, rounds: 0, hand: null, result: '' };
    bot.t3 = table.addBot(randomLook(who), seat.deg, walkIn, who.name);
    seat.bot = bot;
    if (walkIn) {
      const check = () => {
        if (!table) return;
        if (bot.t3.walk) return setTimeout(check, 200);
        bot.ready = true;
        botSay(bot, who.lines.hi, 3000);
        if (Math.random() < 0.5) setTimeout(() => say('join'), 1400);
        renderTotals();
      };
      check();
    }
  }

  function leave(seat) {
    const bot = seat.bot;
    if (!bot || bot.leaving) return;
    bot.leaving = true;
    botSay(bot, bot.lines.bye, 2200);
    setTimeout(() => {
      if (!table) return;
      table.removeBot(bot.t3).then(() => {
        if (seat.bot === bot) seat.bot = null;
      });
    }, 900);
  }

  // ---------- 👯 friends in your room (others3d.js) sit down here too ----------
  // Every browser deals its own game, so a friend's stool (the gold one) is the same stool as yours.
  // At your table they get one of the other players' stools instead: a free one if there is one;
  // otherwise whoever's on it gets up as soon as they're not in a hand (the friend waits behind
  // the stool till then). No regular sits down on a friend's stool.
  // 🎲 A friend whose browser says which stool they're on (game.seat) gets that very stool, with
  // their cards and their bet on the felt in front of it.
  const guests = new Map(); // friend → { seat, seen, name, shown }
  const isGuests = (seat) => [...guests.values()].some((g) => g.seat === seat);
  function guestSeat(key, game = null, name = 'A friend', regular = false) {
    if (!table) return null; // (closing)
    if (netMode) {
      // at a room's table the dealer knows who's on which stool
      const s = net?.seats.find((x) => x.who === key);
      if (s || !regular || !net) return s ? { ...table.seatFor(s.seat), free: true } : null;
      // 🤖 a regular off the floor who plays cards (Marco): a stool the dealer's got nobody on, the
      // same one in every browser; somebody sits down on it and he shifts along
      const now = performance.now();
      for (const [k, r] of netRegs) if (now - r.seen > 2000) netRegs.delete(k);
      const used = new Set(net.seats.map((x) => x.seat));
      if (sat()) used.add(myDeg);
      let r = netRegs.get(key);
      if (r && used.has(r.deg)) netRegs.delete(key), (r = null);
      if (!r) {
        const deg = [-82, 82, -60, 60, 0].find((d) => !used.has(d) && ![...netRegs.values()].some((x) => x.deg === d));
        if (deg === undefined) return null; // (a full table: he's off having a look round)
        netRegs.set(key, (r = { deg }));
      }
      r.seen = now;
      r.name = name;
      return { ...table.seatFor(r.deg), free: true };
    }
    const now = performance.now();
    for (const [k, g] of guests) if (now - g.seen > 2000) guestGone(k); // gone without a word
    let g = guests.get(key);
    const want = game?.g === 'bj' ? seats.find((s) => s.deg === game.seat) : null;
    if (want && mineAt(want)) return null; // (both on the one stool in the same breath: drawn beside you)
    if (want && g && g.seat !== want) guestGone(key), (g = null);
    if (!g && want) guests.set(key, (g = { seat: want, seen: now }));
    if (!g) {
      const open = seats.filter((s) => !isGuests(s) && !mineAt(s)); // (not the stool you're on)
      const seat = open.find((s) => !s.bot) || open.find((s) => s.bot.leaving) || open.find((s) => phase === 'bet' || !s.bot.hand) || open[0];
      if (!seat) return null; // more friends than stools
      guests.set(key, (g = { seat, seen: now }));
    }
    g.seen = now;
    g.name = name;
    showGuest(g, game?.g === 'bj' ? game : null);
    const b = g.seat.bot;
    if (b && b.ready && !b.leaving && phase === 'bet') leave(g.seat);
    return { ...table.seatFor(g.seat.deg), free: !b };
  }

  // their cards and their chips, as their own browser has them (redrawn only when they change)
  function showGuest(g, game) {
    const key = game ? JSON.stringify([game.bet, game.hands]) : '';
    if (key === g.shown) return;
    g.shown = key;
    const deg = g.seat.deg;
    table.setStack('friend' + deg, game?.bet || 0, SPOTS.seatBet(deg));
    table.showCards?.('friend' + deg, (game?.hands || []).flat().slice(0, 8), deg);
  }
  function guestGone(key) {
    const g = guests.get(key);
    if (g && table) showGuest(g, null);
    guests.delete(key);
  }

  // 🪑 the stools, for walking up and sitting on one (world.js seatPick): who's on each
  const seatList = () =>
    netMode
      ? seats.map((s) => {
          const x = net?.seats.find((y) => y.seat === s.deg);
          const reg = [...netRegs.values()].find((r) => r.deg === s.deg);
          return { at: stoolAt(s.deg), key: s.deg, taken: x && (x.who !== netId || !netId) ? x.npc || (x.who ? friendName(x.who) : 'Somebody') : reg?.name || null };
        })
      : seats.map((s) => ({
      at: stoolAt(s.deg),
      key: s.deg,
      taken: (s.bot && !s.bot.leaving && s.bot.name) || [...guests.values()].find((g) => g.seat === s)?.name || null,
    }));
  /** You sat down on the stool at `deg`: your eyes, cards, chips and the rail's console move there. */
  function setSeat(deg) {
    if (netMode) sitNet(deg);
    if (!table || deg === myDeg) return;
    myDeg = deg;
    table.setSeat(deg);
    const rail = view3d?.pins?.find((p) => p.sel === '.bj-bar');
    if (rail?.world) {
      const v = stoolAt(deg);
      const r = (deg * Math.PI) / 180;
      // (the middle stool's console sits 0.86 in front of it: the same, turned to face this one)
      rail.at = [v.x - Math.sin(r) * 0.86, -0.27, v.z - Math.cos(r) * 0.86];
      view3d.reanchor();
    }
    if (bet && phase === 'bet') table.setStack('pending', bet, SPOTS.bet(0, 1));
    render();
  }
  /** 🎲 what your friends see you playing: your stool, your cards, your chips */
  const shared = () =>
    el && !netMode && table?.wing && sat() && (table.wing.sitting || table.wing.seat > 0.5)
      ? { g: 'bj', seat: myDeg, bet: phase === 'bet' ? bet : hands.reduce((a, h) => a + h.bet, 0), hands: hands.map((h) => h.cards.map((c) => c.rank + c.suit)) }
      : null;

  /** Between hands: someone might leave, someone might sit down. */
  function churn(pLeave = 0.22, pJoin = 0.35) {
    if (!table || phase !== 'bet' || netMode) return; // (a room's regulars are the room's)
    for (const seat of seats) {
      const b = seat.bot;
      if (b && b.ready && !b.leaving && elsewhere(b.name)) leave(seat); // (they're wanted out on the floor)
      else if (b && b.ready && !b.leaving && b.rounds >= 2 && Math.random() < pLeave) leave(seat);
      else if (!b && Math.random() < pJoin) join(seat);
    }
  }

  // ---------- the pit boss: you've been counting cards ----------
  async function escort() {
    if (!table) return;
    phase = 'escort';
    render();
    const t3 = table.addPerson(bossLook(), BOSS_DOOR, BOSS_SPOT, 0, { name: 'Pit Boss', cls: 'boss' });
    const v = { kind: 'boss', name: 'Pit Boss', t3 };
    visitors.push(v);
    say('', 'Uh oh.');
    await t3.arrived;
    if (!table) return;
    sound.blip(220, 0.4, 'sawtooth', 0.08);
    botSay(v, 'Evening. Lovely maths you have been doing tonight.', 3200);
    const snitch = someone('basic');
    if (snitch) setTimeout(() => botSay(snitch, 'I knew it. Counter.', 2400), 1200);
    await wait(3400);
    if (!table) return;
    botSay(v, 'The roulette table misses you. Let me walk you over.', 3200);
    table.gesture('wave', 3);
    say('', 'Bye bye now. 👋');
    await wait(3000);
    if (!table) return;
    emit('blackjack', { type: 'counted' });
    bannedUntil = Date.now() + BAN_MS;
    toast('🚨 The pit boss walked you back to roulette. No blackjack for 90 seconds. (Were you counting cards?)');
    // on its own, the table just goes. In the casino it stays where it is: he walks you out, and
    // the rope's up across the archway till the 90 seconds are up (main.js gate: no nagging toasts
    // from the other end of the casino, just the reason, at the rope)
    if (!table.wing) return close(true);
    phase = 'bet';
    render();
    table.sendAway(t3, BOSS_DOOR).then(() => (visitors = visitors.filter((x) => x !== v)));
    escorted?.();
  }

  // ---------- rendering the HTML chrome ----------
  // Just the balance on the rail, kept up with whatever you win or lose out in the casino (main.js
  // render()): the table's set up behind the loading curtain, and the rail held the old figure till
  // you sat down
  function showBalance() {
    if (!el) return;
    const b = $('.bj-bal');
    const text = money(getBalance());
    if (b && b.textContent !== text) b.textContent = text;
  }
  function render() {
    if (!el) return;
    if (netMode) return renderNet();
    $('.bj-bal').textContent = money(getBalance());
    const inPlay = hands.reduce((a, h) => a + h.bet, 0);
    $('.bj-bet').textContent = phase === 'bet' ? `${money(bet)}${nHands > 1 ? ` ×${nHands}` : ''}` : money(inPlay);
    const acts = $('.bj-actions');
    $('.bj-chips').hidden = phase !== 'bet';
    $('.bj-extras').hidden = phase !== 'bet';
    if (phase === 'bet') {
      $('.bj-extras').innerHTML = `
        <button type="button" class="bj-pill" data-hands title="How many hands you play at once">✋ ${nHands} hand${nHands > 1 ? 's' : ''}</button>
        <button type="button" class="bj-pill${side.pairs ? ' on' : ''}" data-side="pairs" title="Perfect Pairs: mixed pair 5×, coloured pair 12×, perfect pair 25×">Pairs ${side.pairs ? money(side.pairs) : 'off'}</button>
        <button type="button" class="bj-pill${side.trips ? ' on' : ''}" data-side="trips" title="21+3: flush 5×, straight 10×, three of a kind 30×, straight flush 40×, suited trips 100×">21+3 ${side.trips ? money(side.trips) : 'off'}</button>
        <button type="button" class="bj-pill tip" data-tip title="Tip the dealer. He'll be nicer. For a while.">💝 Tip ${money(T.tip)}</button>`;
      acts.innerHTML = `
        <button type="button" class="btn" data-act="clear" ${bet ? '' : 'disabled'}>Clear</button>
        <button type="button" class="btn" data-act="rebet" ${lastBet && lastBet * nHands <= getBalance() ? '' : 'disabled'}>Rebet ${money(lastBet)}</button>
        <button type="button" class="btn gold bj-deal" data-act="deal" ${bet ? '' : 'disabled'}>DEAL</button>`;
    } else if (phase === 'insurance') {
      const cost = Math.floor(inPlay / 2);
      acts.innerHTML = `<span class="bj-q">Insurance for ${money(cost)}?</span>
        <button type="button" class="btn" data-act="insNo">No thanks</button>
        <button type="button" class="btn gold" data-act="insYes" ${getBalance() >= cost ? '' : 'disabled'}>Insure</button>`;
    } else if (phase === 'play') {
      const h = hands[active];
      const fresh = h.cards.length === 2;
      const canDouble = fresh && getBalance() >= h.bet;
      const canSplit = hands.length < MAX_HANDS && fresh && !h.fromSplit && rankValue(h.cards[0].rank) === rankValue(h.cards[1].rank) && getBalance() >= h.bet;
      const canSurrender = fresh && !h.fromSplit;
      acts.innerHTML = `
        <button type="button" class="btn bj-hit" data-act="hit" title="H">Hit</button>
        <button type="button" class="btn bj-stand" data-act="stand" title="S">Stand</button>
        <button type="button" class="btn" data-act="double" title="D" ${canDouble ? '' : 'disabled'}>Double</button>
        <button type="button" class="btn" data-act="split" title="X" ${canSplit ? '' : 'disabled'}>Split</button>
        <button type="button" class="btn" data-act="surrender" title="R" ${canSurrender ? '' : 'disabled'}>Surrender</button>`;
    } else {
      const turn = phase === 'bots' ? 'Other players…' : phase === 'dealer' ? "Dealer's turn…" : phase === 'escort' ? '🚨 …' : '…';
      acts.innerHTML = `<span class="bj-q">${turn}</span>`;
    }
    renderHeat();
    renderTotals();
    playItOut();
  }

  // the rail at a room's table: your chips and DEAL, your moves on your turn, or who it's waiting for
  function renderNet() {
    const t = net;
    const me = mySeat();
    $('.bj-bal').textContent = money(getBalance());
    $('.bj-bet').textContent = money(me?.hands.reduce((a, h) => a + h.bet, 0) || me?.bet || bet);
    const betting = netBetting();
    $('.bj-chips').hidden = !betting;
    $('.bj-extras').hidden = !betting;
    const h = myTurn();
    const turn = t?.turn && t.seats.find((s) => s.seat === t.turn.seat);
    const who = (s) => esc(s?.npc || (s?.who ? friendName(s.who) : 'the dealer'));
    const clock = '<b class="bj-clock"></b>';
    let html;
    if (!t) html = '<span class="bj-q">📡 Finding the dealer…</span>';
    else if (!me) html = '<span class="bj-q">🪑 Pulling up a stool…</span>';
    else if (betting)
      html = `<button type="button" class="btn" data-act="clear" ${bet ? '' : 'disabled'}>Clear</button>
        <button type="button" class="btn" data-act="rebet" ${lastBet && lastBet <= getBalance() ? '' : 'disabled'}>Rebet ${money(lastBet)}</button>
        <button type="button" class="btn gold bj-deal" data-act="deal" ${bet ? '' : 'disabled'}>DEAL</button>${t.phase === 'bets' ? clock : ''}`;
    else if (t.phase === 'bets') {
      const late = t.seats.filter((s) => s.who && s !== me && !s.bet).map((s) => esc(friendName(s.who)));
      html = `<span class="bj-q">✓ You're in · waiting for ${late.join(', ') || 'the dealer'} ${clock}</span>`;
    } else if (h) {
      const two = h.cards.length === 2;
      const canSplit = two && me.hands.length === 1 && rankValue(toCard(h.cards[0]).rank) === rankValue(toCard(h.cards[1]).rank) && getBalance() >= h.bet;
      html = `<button type="button" class="btn bj-hit" data-act="hit" title="H">Hit</button>
        <button type="button" class="btn bj-stand" data-act="stand" title="S">Stand</button>
        <button type="button" class="btn" data-act="double" title="D" ${two && getBalance() >= h.bet ? '' : 'disabled'}>Double</button>
        <button type="button" class="btn" data-act="split" title="X" ${canSplit ? '' : 'disabled'}>Split</button>${clock}`;
    } else if (t.phase === 'play') html = `<span class="bj-q">Waiting for ${who(turn)}… ${clock}</span>`;
    else html = `<span class="bj-q">${t.phase === 'dealer' ? "Dealer's turn…" : t.phase === 'done' ? 'Next hand in a moment…' : 'Place your bet'}</span>`;
    // (only when it changes: a button swapped under your finger is a click lost)
    if (html !== netActs) $('.bj-actions').innerHTML = netActs = html;
    if (betting && !$('.bj-extras').childElementCount) $('.bj-extras').innerHTML = `<button type="button" class="bj-pill tip" data-tip title="Tip the dealer. He'll be nicer. For a while.">💝 Tip ${money(T.tip)}</button>`;
    const c = el.querySelector('.bj-clock');
    if (c) c.textContent = ` ${Math.max(0, Math.ceil((netEnds - performance.now()) / 1000))}s`;
    renderHeat();
    renderTotals();
  }

  // ---------- you got up mid-hand (world.js standUp): you stand, no insurance, the round plays out ----------
  function walkAway() {
    // (at a room's table getting up is leaving the stool: the dealer stands your hands for you)
    if (netMode) return (walkedAway = true), toast('🃏 You got up mid-hand: you stand on what you have, and the dealer plays it out.');
    if (!el || phase === 'bet' || phase === 'escort') return;
    walkedAway = true;
    toast('🃏 You got up mid-hand: you stand on what you have, and the dealer plays it out.');
    playItOut();
  }
  function playItOut() {
    if (!walkedAway) return;
    // (a beat later, so the dealer's not dealing round you at the speed of light)
    if (phase === 'play') setTimeout(() => walkedAway && phase === 'play' && stand(), 350);
    else if (phase === 'insurance') setTimeout(() => walkedAway && phase === 'insurance' && afterInsurance(), 350);
  }

  function renderHeat() {
    const h = $('.bj-heat');
    const n = Math.abs(heat);
    h.className = `bj-heat ${heat > 0 ? 'hot' : heat < 0 ? 'cold' : ''}`;
    h.textContent = heat >= 3 ? '🔥 HOT TABLE · ×1.5 XP' : heat <= -3 ? '❄️ COLD TABLE' : `${heat > 0 ? '🔥' : heat < 0 ? '❄️' : '🌡️'} ${'▮'.repeat(n)}${'▯'.repeat(5 - n)}`;
    table?.setHeat(heat);
  }

  function totalText(cards, hideHole, fromSplit = false) {
    if (!cards.length) return '';
    const shown = hideHole ? cards.filter((c) => c !== dealer.hole) : cards;
    if (!hideHole && !fromSplit && isBlackjack(cards)) return 'BLACKJACK'; // after a split, it's just 21
    const v = handValue(shown);
    if (v.total > 21) return 'BUST';
    return v.soft && v.total < 21 && !hideHole ? `${v.total - 10} / ${v.total}` : String(v.total);
  }

  // the hands' totals, on little signs on the felt by the cards (blackjack3d.js)
  function renderTotals() {
    if (!el || !table) return;
    const items = [];
    const near = (v, dz) => v.add({ x: 0, y: 0.1, z: dz });
    if (dealer.cards.length) items.push({ key: 'dealer', text: totalText(dealer.cards, !!dealer.hole), at: near(SPOTS.dealer(Math.max(0, dealer.cards.length - 1) / 2), -0.55) });
    hands.forEach((h, i) => {
      if (!h.cards.length) return;
      const text = h.surrendered ? 'SURRENDER' : totalText(h.cards, false, h.fromSplit) + (h.doubled ? ' ×2' : '');
      items.push({ key: 'h' + i, text, at: SPOTS.tag(i, hands.length, h.cards.length), on: phase === 'play' && i === active && hands.length > 1 });
    });
    for (const f of netFriends) items.push({ key: 'f' + f.deg, text: f.result || totalText(f.cards, false), at: SPOTS.seatTag(f.deg, f.cards.length), on: f.turn, small: true });
    for (const b of seated()) {
      if (!b.hand?.cards.length) continue;
      const text = b.result || totalText(b.hand.cards, false) + (b.hand.doubled ? ' ×2' : '');
      items.push({ key: 'b' + b.deg, text, at: SPOTS.seatTag(b.deg, b.hand.cards.length), on: b.turn, small: true });
    }
    for (const it of items) it.cls = it.text === 'BUST' || it.text.startsWith('−') || it.text === 'SURRENDER' ? 'bust' : it.text === 'BLACKJACK' || it.text.startsWith('+') ? 'bj' : '';
    table.setTotals(items);
  }

  // ---------- dealing ----------
  // target: 'dealer', your hand's index, or a bot
  async function dealTo(target, faceUp = true) {
    const card = draw();
    const fix = (target === 'dealer' ? rigged?.dealer : target === 0 ? rigged?.me : null)?.shift();
    if (fix) card.rank = fix;
    if (faceUp) count += hiLo(card);
    let to;
    let rot = 0;
    if (target === 'dealer') {
      to = SPOTS.dealer(dealer.cards.length);
      dealer.cards.push(card);
    } else if (typeof target === 'number') {
      const h = hands[target];
      to = SPOTS.hand(target, hands.length, h.cards.length);
      rot = SPOTS.myRot();
      h.cards.push(card);
    } else {
      to = SPOTS.seatCard(target.deg, target.hand.cards.length);
      rot = SPOTS.seatRot(target.deg);
      target.hand.cards.push(card);
    }
    cardSnap();
    const entry = await table.deal(card, to, faceUp, rot);
    if (target === 'dealer') {
      dealer.entries.push(entry);
      if (!faceUp) dealer.hole = card;
    } else if (typeof target === 'number') hands[target].entries.push(entry);
    renderTotals();
    return card;
  }

  /** After a split: slide every hand's cards and chips to their new spots. */
  async function relayout() {
    const n = hands.length;
    for (let k = 0; k < MAX_HANDS; k++) table.removeStack('bet' + k);
    hands.forEach((h, i) => table.setStack('bet' + i, h.bet, SPOTS.bet(i, n)));
    await Promise.all(hands.flatMap((h, i) => h.entries.map((e, j) => table.move(e, SPOTS.hand(i, n, j)))));
  }

  /** 🕶️ How suspicious a big bet at just the right moment is. (Blind Eye: half as much) */
  function lookedAway(staked) {
    const e = powerups.fx('blindeye');
    if (!e) return 1;
    if (!powerups.allow(e.worth * staked, 'blindeye')) return spent('blindeye'), 1;
    const at = SPOTS.shows('sunglasses');
    acted('blindeye', { line: 'The pit boss was looking the other way', from: inRoom(at) });
    props?.pop('sunglasses', { at, from: at.clone().add({ x: 0, y: 1.2, z: 0 }), size: SHOWS.sunglasses[3], secs: 2.8, face: SPOTS.myRot() });
    [440, 415, 392].forEach((f, i) => sound.blip(f, 0.16, 'sine', 0.08, i * 0.13)); // (whistling, casually)
    return 1 / e.times;
  }

  // ---------- a round ----------
  async function startRound() {
    if (phase !== 'bet' || !bet) return;
    if (Date.now() < bannedUntil) return toast('🚨 The pit boss is watching. No more hands for you tonight. Well, for a bit.');
    const total = bet * nHands + side.pairs + side.trips;
    if (bet < T.min) return toast(`This table's minimum is ${money(T.min)} a hand.`);
    if (total > getBalance()) return toast(`That's ${money(total)} and you have ${money(getBalance())}. The dealer can count, unfortunately.`);
    lastBet = bet;
    round++;
    // the pit boss's maths: a big bet just when the count is high?
    const trueCount = count / Math.max(1, shoe.length / 52);
    const totalMain = bet * nHands;
    if (avgBet && trueCount >= 2 && totalMain >= avgBet * 3) suspicion += lookedAway(totalMain);
    else suspicion = Math.max(0, suspicion - 0.25);
    avgBet = avgBet ? avgBet * 0.8 + totalMain * 0.2 : totalMain;
    // (a tenth hand that's over before you play it keeps the look for the next one)
    if (powerups.every('sleeve')) peekDue = true;

    adjust(-total);
    phase = 'deal';
    await table.clearCards();
    if (shoe.length < DECKS * 52 * 0.25) {
      shoe = newShoe();
      count = 0;
      say('shuffle');
      await wait(700);
    }
    hands = Array.from({ length: nHands }, () => ({ cards: [], entries: [], bet, done: false, doubled: false }));
    dealer = { cards: [], entries: [], hole: null };
    insurance = 0;
    tookBust = false;
    active = 0;
    sideStaked = side.pairs + side.trips;
    sideBack = 0;
    hands.forEach((h, i) => table.setStack('bet' + i, bet, SPOTS.bet(i, nHands)));
    if (side.pairs) table.setStack('side-pairs', side.pairs, SPOTS.side('pairs', false, nHands));
    if (side.trips) table.setStack('side-trips', side.trips, SPOTS.side('trips', false, nHands));
    if (sideStaked && chatty(0.3)) say('side');
    // everyone else puts their chips down
    for (const b of seated()) {
      b.result = '';
      b.turn = false;
      b.hand = { cards: [], bet: pick(b.bets) * T.botBet, doubled: false };
      table.setStack('bot' + b.deg, b.hand.bet, SPOTS.seatBet(b.deg));
    }
    sound.chip();
    bet = 0;
    render();
    if (!sideStaked && chatty(0.3)) say('deal');
    // round the table from the dealer's left, twice, the dealer last (second card face down)
    for (let pass = 0; pass < 2; pass++) {
      for (const b of rightOf()) {
        await dealTo(b);
        await wait(70);
      }
      for (let i = 0; i < hands.length; i++) {
        await dealTo(i);
        await wait(70);
      }
      for (const b of leftOf()) {
        await dealTo(b);
        await wait(70);
      }
      await dealTo('dealer', pass === 0);
      await wait(120);
    }
    await wait(150);
    await settleSideBets();

    // an ace showing: insurance? (only you get asked; the others never take it)
    if (dealer.cards[0].rank === 'A' && !hands.every((h) => isBlackjack(h.cards))) {
      phase = 'insurance';
      say('insurance');
      render();
      return; // insYes / insNo carry on
    }
    await afterInsurance();
  }

  async function settleSideBets() {
    if (!sideStaked) return;
    const mine = hands[0].cards;
    const results = [];
    if (side.pairs) results.push(['pairs', side.pairs, perfectPairs(mine)]);
    if (side.trips) results.push(['trips', side.trips, twentyOnePlus3([...mine, dealer.cards[0]])]);
    for (const [kind, amt, hit] of results) {
      if (!hit) continue;
      const win = amt * hit[1];
      sideBack += win + amt;
      table.setStack('sidepay-' + kind, win, SPOTS.side(kind, true, hands.length));
      banner(`${hit[0]}! ×${hit[1]}`, 'win');
      sound.win(hit[1] >= 25 ? 2 : 1);
      say('sideWin');
      emit('blackjack', { type: 'sidebet' });
      if (hit[0] === 'PERFECT PAIR') emit('blackjack', { type: 'perfect' });
      await wait(900);
    }
    await Promise.all(results.flatMap(([kind, , hit]) => [table.sweepStack('side-' + kind, !!hit), table.sweepStack('sidepay-' + kind, true)]));
    if (sideBack) adjust(sideBack);
  }

  async function afterInsurance() {
    phase = 'deal';
    render();
    const up = rankValue(dealer.cards[0].rank);
    // the dealer peeks with an ace or a ten showing
    if ((up === 11 || up === 10) && isBlackjack(dealer.cards)) {
      await revealHole();
      table.gesture('dab', 3);
      say('dealerBJ');
      return settle();
    }
    if (insurance) toast(`🛡️ No blackjack. Your ${money(insurance)} insurance is gone. As predicted.`);
    await sleeve();
    await playBots(rightOf());
    return yourTurn();
  }

  /** Your hands, one after another (a blackjack plays itself). */
  async function yourTurn() {
    let clapped = false;
    while (active < hands.length && isBlackjack(hands[active].cards) && !hands[active].fromSplit) {
      if (!clapped) {
        clapped = true;
        table.gesture('facepalm', 3);
        say('playerBJ');
        banner('BLACKJACK!', 'win');
        clap();
      }
      hands[active].done = true;
      active++;
      await wait(700);
    }
    if (active >= hands.length) return afterYou();
    phase = 'play';
    render();
  }

  // 🃏 your lights go down at the table (powerups3d.js): they all look at you, and clap for what you take. You
  // turned over something good: the dealer's allowed one thumb
  on('levelshow', ({ phase, secs }) => {
    if (!table) return;
    if (phase !== 'cheer') return table.watchYou(phase, secs);
    clap();
    table.gesture('thumbsup', secs);
  });
  function clap() {
    for (const b of seated()) {
      if (!chatty(0.45)) continue;
      table.botGesture(b.t3, 'wave', 2);
      botSay(b, pick(BOT_TALK.clap), 1800);
    }
  }

  // ---------- the bots play ----------
  function botMove(b) {
    const cards = b.hand.cards;
    const v = handValue(cards);
    const up = rankValue(dealer.cards[0].rank);
    if (v.total >= 21) return 'stand';
    if (cards.length === 2 && (v.total === 11 || (v.total === 10 && up < 10))) return b.style === 'nervous' ? 'hit' : 'double';
    if (b.style === 'reckless') {
      if (cards.length === 2 && v.total >= 9 && v.total <= 11) return 'double';
      if (v.total < 18 && Math.random() < 0.35) return 'hit';
    }
    if (b.style === 'grandma' && v.total === 16) return 'hit';
    if (b.style === 'nervous') return v.total < 12 ? 'hit' : 'stand';
    if (v.soft) return v.total <= 17 || (v.total === 18 && up >= 9) ? 'hit' : 'stand';
    if (v.total <= 11) return 'hit';
    if (v.total === 12) return up >= 4 && up <= 6 ? 'stand' : 'hit';
    if (v.total <= 16) return up >= 7 ? 'hit' : 'stand';
    return 'stand';
  }

  async function playBots(list) {
    if (!list.length) return;
    const was = phase;
    phase = 'bots';
    render();
    for (const b of list) {
      if (!table) return;
      b.turn = true;
      renderTotals();
      await wait(350);
      if (isBlackjack(b.hand.cards)) {
        botSay(b, pick(BOT_TALK.bj));
        table.botGesture(b.t3, 'dab', 2.5);
        await wait(700);
      } else {
        for (let guard = 0; guard < 8; guard++) {
          const move = botMove(b);
          if (move === 'stand') {
            if (chatty(0.4)) botSay(b, pick(drunk() >= 3 && Math.random() < 0.4 ? BOT_TALK.drunk : BOT_TALK.stand), 1600);
            await wait(350);
            break;
          }
          botSay(b, pick(move === 'double' ? BOT_TALK.double : BOT_TALK.hit), 1500);
          await wait(420);
          if (move === 'double') {
            b.hand.bet *= 2;
            b.hand.doubled = true;
            table.setStack('bot' + b.deg, b.hand.bet, SPOTS.seatBet(b.deg));
            sound.chip();
            await dealTo(b);
            break;
          }
          await dealTo(b);
          if (handValue(b.hand.cards).total > 21) break;
        }
        if (handValue(b.hand.cards).total > 21) {
          botSay(b, b.lines.bust);
          table.botGesture(b.t3, 'facepalm', 2.4);
          if (Math.random() < 0.5) say('bust');
          await wait(600);
        }
      }
      b.turn = false;
      renderTotals();
    }
    phase = was;
  }

  async function revealHole() {
    const entry = dealer.entries[1];
    if (!entry || entry.faceUp) return;
    cardSnap();
    await table.flip(entry);
    if (dealer.hole) count += hiLo(dealer.hole);
    dealer.hole = null;
    renderTotals();
  }

  // ---------- your hand(s) ----------
  async function nextHand() {
    hands[active].done = true;
    active++;
    while (active < hands.length) {
      // a split hand gets its second card when its turn comes
      if (hands[active].cards.length < 2) {
        await dealTo(active);
        if (hands[active].fromAces) {
          hands[active].done = true;
          active++;
          continue;
        }
      }
      if (handValue(hands[active].cards).total === 21) {
        hands[active].done = true;
        active++;
        continue;
      }
      phase = 'play';
      render();
      return;
    }
    return afterYou();
  }

  async function afterYou() {
    await playBots(leftOf());
    return dealerTurn();
  }

  async function hit() {
    if (phase !== 'play') return;
    phase = 'deal';
    render();
    // hitting a stiff hand while the dealer shows a bust card? the table has opinions
    const before = handValue(hands[active].cards).total;
    const up = rankValue(dealer.cards[0].rank);
    if (before >= 12 && before <= 16 && up >= 2 && up <= 6 && hands[active].cards.length === 2) {
      tookBust = true;
      const who = someone('basic');
      if (who && chatty(0.7)) botSay(who, `${pick(BOT_TALK.bustCard)} ${dealer.cards[0].rank}?!`, 2600);
    } else if (chatty(0.3)) say('hit');
    await dealTo(active);
    const v = handValue(hands[active].cards);
    phase = 'play';
    if (v.total > 21) {
      sound.blip(180, 0.25, 'sawtooth', 0.08);
      banner('BUST', 'lose');
      table.gesture('thumbsup', 2.4);
      say('bust');
      const who = someone();
      if (who && chatty(0.35)) setTimeout(() => botSay(who, pick(BOT_TALK.rookie), 1800), 700);
      await wait(500);
      return nextHand();
    }
    if (v.total === 21) return nextHand();
    render();
  }

  async function stand() {
    if (phase !== 'play') return;
    if (handValue(hands[active].cards).total < 13 && Math.random() < 0.6) say('stand');
    phase = 'deal';
    return nextHand();
  }

  async function double() {
    const h = hands[active];
    if (phase !== 'play' || h.cards.length !== 2 || getBalance() < h.bet) return;
    adjust(-h.bet);
    h.bet *= 2;
    h.doubled = true;
    table.setStack('bet' + active, h.bet, SPOTS.bet(active, hands.length));
    sound.chip();
    say('double');
    phase = 'deal';
    render();
    await dealTo(active);
    if (handValue(h.cards).total > 21) {
      banner('BUST', 'lose');
      table.gesture('thumbsup', 2.4);
      say('bust');
      await wait(500);
    }
    return nextHand();
  }

  async function split() {
    const h = hands[active];
    if (phase !== 'play' || hands.length >= MAX_HANDS || h.cards.length !== 2 || h.fromSplit || rankValue(h.cards[0].rank) !== rankValue(h.cards[1].rank) || getBalance() < h.bet) return;
    adjust(-h.bet);
    phase = 'deal';
    const aces = h.cards[0].rank === 'A';
    const half = (i) => ({ cards: [h.cards[i]], entries: [h.entries[i]], bet: h.bet, done: false, doubled: false, fromSplit: true, fromAces: aces });
    hands.splice(active, 1, half(0), half(1));
    say('split');
    emit('blackjack', { type: 'split' });
    sound.chip();
    render();
    await relayout();
    await dealTo(active);
    // split aces get one card each, and that's it
    if (aces || handValue(hands[active].cards).total === 21) return nextHand();
    phase = 'play';
    render();
  }

  async function surrender() {
    const h = hands[active];
    if (phase !== 'play' || h.cards.length !== 2 || h.fromSplit) return;
    h.surrendered = true;
    say('surrender');
    sound.blip(400, 0.15, 'triangle', 0.06);
    phase = 'deal';
    renderTotals();
    return nextHand();
  }

  // ---------- the dealer, and paying out ----------
  async function dealerTurn() {
    phase = 'dealer';
    render();
    await wait(300);
    await revealHole();
    const alive = (h) => !h.surrendered && handValue(h.cards).total <= 21 && !(isBlackjack(h.cards) && !h.fromSplit);
    const live = hands.some(alive) || inHand().some((b) => alive(b.hand));
    if (live) {
      while (handValue(dealer.cards).total < 17) {
        await wait(450);
        await dealTo('dealer');
      }
      if (handValue(dealer.cards).total > 21) {
        banner('DEALER BUSTS', 'win');
        say('dealerBust');
      }
    }
    await wait(350);
    settle();
  }

  /** 'bj' | 'win' | 'push' | 'lose' | 'surrender' for one hand against the dealer */
  function outcome(h) {
    if (h.surrendered) return 'surrender';
    const d = handValue(dealer.cards).total;
    const dBJ = isBlackjack(dealer.cards);
    const v = handValue(h.cards).total;
    const pBJ = isBlackjack(h.cards) && !h.fromSplit;
    if (v > 21) return 'lose';
    if (pBJ && !dBJ) return 'bj';
    if (dBJ && !pBJ) return 'lose';
    if (pBJ && dBJ) return 'push';
    if (d > 21 || v > d) return 'win';
    if (v === d) return 'push';
    return 'lose';
  }
  const paid = (res, stake) => (res === 'bj' ? stake * 2.5 : res === 'win' ? stake * 2 : res === 'push' ? stake : res === 'surrender' ? stake / 2 : 0);

  async function settle() {
    phase = 'dealer';
    const dBJ = isBlackjack(dealer.cards);
    let staked = insurance + sideStaked;
    let returned = (dBJ && insurance ? insurance * 3 : 0) + sideBack;
    const results = hands.map((h, i) => {
      staked += h.bet;
      const res = outcome(h);
      const back = paid(res, h.bet);
      returned += back;
      return { res, back, h, i };
    });
    returned = Math.floor(returned);
    const net = returned - staked;
    const ties = tieBreaker(results.filter((r) => r.res === 'push').map((r) => r.h)); // ⚖️
    const botResults = inHand().map((b) => {
      const res = outcome(b.hand);
      return { b, res, back: Math.floor(paid(res, b.hand.bet)) };
    });

    // the dealer pays winners next to their bet, then it all slides to its owner (or the tray)
    const wins = (r) => r.res === 'win' || r.res === 'bj';
    for (const r of results) if (wins(r)) table.setStack('pay' + r.i, Math.floor(r.back - r.h.bet), SPOTS.pay(r.i, hands.length));
    for (const r of botResults) if (wins(r)) table.setStack('botpay' + r.b.deg, r.back - r.b.hand.bet, SPOTS.seatPay(r.b.deg));
    for (const { h, amount } of ties) table.setStack('pay' + hands.indexOf(h), amount, SPOTS.pay(hands.indexOf(h), hands.length));
    const tied = tieBroken(ties);
    if (tied || [...results, ...botResults].some(wins)) sound.chip();
    await wait(tied ? 1500 : [...results, ...botResults].some(wins) ? 650 : 250);
    await Promise.all([
      ...results.flatMap((r) => [table.sweepStack('bet' + r.i, r.res !== 'lose'), table.sweepStack('pay' + r.i, true)]),
      ...botResults.flatMap((r) => [table.sweepStack('bot' + r.b.deg, r.res !== 'lose'), table.sweepStack('botpay' + r.b.deg, true)]),
    ]);
    const mainBack = returned - sideBack; // the side bets were paid when they landed
    if (mainBack) adjust(mainBack);
    goldPays(net);

    // the others react
    for (const r of botResults) {
      const n = r.back - r.b.hand.bet;
      r.b.result = r.res === 'push' ? 'PUSH' : n > 0 ? `+${money(n)}` : handValue(r.b.hand.cards).total > 21 ? 'BUST' : `−${money(-n)}`;
      r.b.rounds++;
      if (chatty(0.5) && handValue(r.b.hand.cards).total <= 21) {
        if (wins(r)) {
          botSay(r.b, r.b.lines.win);
          table.botGesture(r.b.t3, r.res === 'bj' ? 'dab' : 'flex', 2.4);
        } else if (r.res === 'lose') {
          botSay(r.b, r.b.lines.lose);
          table.botGesture(r.b.t3, 'facepalm', 2.2);
        }
      }
    }
    // …and at you: you took the dealer's bust card, and the dealer made his hand
    if (tookBust && handValue(dealer.cards).total <= 21) {
      const losers = botResults.filter((r) => r.res === 'lose');
      const who = (losers.find((r) => r.b.style === 'basic') || losers[0])?.b;
      if (who) setTimeout(() => botSay(who, pick(BOT_TALK.tookIt), 2600), 900);
    }

    // and you: what just happened, in words
    const any = (x) => results.some((r) => r.res === x);
    const big = net >= Math.max(100, (staked - sideStaked) * 1.5);
    if (net > 0) {
      banner(any('bj') ? `BLACKJACK! +${money(net)}` : `YOU WIN ${money(net)}`, 'win');
      if (!any('bj') && handValue(dealer.cards).total <= 21) say('win');
      const level = winLevel(net, staked);
      celebrate({ net, level, origin: { x: innerWidth / 2, y: innerHeight * 0.55 } });
      sound.win(level);
      if (big) {
        const fan = someone();
        if (fan) setTimeout(() => botSay(fan, pick(BOT_TALK.cheer), 2200), 500);
        // Grandma is proud of you
        const gran = seated().find((b) => b.style === 'grandma');
        if (gran && Math.random() < 0.6) {
          setTimeout(() => {
            if (!el) return;
            botSay(gran, 'Here, dear. Buy yourself something nice. 👵', 2800);
            adjust(5, true);
            toast('👵 Grandma Edna slid you $5.');
          }, 1500);
        }
        // no tip after a win like that? the dealer notices
        if (mood <= 0 && round - lastTip > 3 * (powerups.fx('darling')?.times ?? 1)) {
          setTimeout(() => say('stiffed'), 2200);
          mood = Math.min(mood, 0) - 2;
        }
      }
    } else if (net < 0) {
      const allBust = hands.every((h) => handValue(h.cards).total > 21);
      banner(any('surrender') && results.length === 1 ? 'SURRENDERED' : results.every((r) => r.res === 'lose') ? (allBust ? 'BUST' : 'DEALER WINS') : `NET ${money(net)}`, 'lose');
      if (!dBJ && !allBust && !any('surrender')) say('lose');
    } else if (tied) banner(`TIE BREAKER! +${money(tied)}`, 'win');
    else {
      banner('PUSH', '');
      say('push');
    }

    // the table heats up (or cools down)
    const before = heat;
    heat = Math.max(-5, Math.min(5, heat + Math.sign(net)));
    if (heat >= 3 && before < 3) {
      setTimeout(() => say('hot'), 2400);
      for (const b of seated()) {
        table.botGesture(b.t3, 'wave', 2.4);
        if (chatty(0.5)) botSay(b, pick(BOT_TALK.hot), 2400);
      }
    } else if (heat <= -3 && before > -3) setTimeout(() => say('cold'), 2400);
    // the dealer's mood fades
    mood += mood > 0 ? -1 : mood < 0 ? 1 : 0;
    adored = Math.max(0, adored - 1);
    fancy();

    // the rest of the casino wants to know
    results.forEach((r) => {
      if (r.res === 'bj') emit('blackjack', { type: 'natural' });
      if (wins(r) && r.h.doubled) emit('blackjack', { type: 'double' });
      if (wins(r) && r.h.cards.length >= 5) emit('blackjack', { type: 'charlie' });
    });
    onRound?.({ net, staked, multiple: returned / staked, mult: (hot() ? 1.5 : 1) * (T === TABLES.highlimit ? 1.5 : 1) });

    phase = 'bet';
    walkedAway = false;
    bet = Math.max(0, Math.min(lastBet, Math.floor((getBalance() - side.pairs - side.trips) / nHands)));
    if (bet) table?.setStack('pending', bet, SPOTS.bet(0, 1));
    render();
    // the pit boss has been watching
    if (suspicion >= 3) {
      suspicion = 0;
      setTimeout(() => el && phase === 'bet' && !netMode && escort(), 1800);
      return;
    }
    setTimeout(() => churn(), 2600);
  }

  // ---------- input ----------
  async function tip() {
    if (getBalance() < T.tip) return toast("You can't even afford to tip. The dealer understands. Barely.");
    adjust(-T.tip, true); // (spent, not staked)
    lastTip = round;
    // 💝 Dealer's Darling: he remembers it for twice as long
    const fond = powerups.fx('darling');
    mood = Math.max(mood, 0) + 3 * (fond?.times ?? 1);
    if (fond) {
      adored = mood;
      acted('darling', { line: `His favourite for ${mood} hands`, from: inRoom(SPOTS.tip().add({ x: -0.55, y: 1.1, z: -1.05 })) });
      [784, 988, 1175].forEach((f, i) => sound.blip(f, 0.3, 'sine', 0.07, i * 0.12));
      fancy();
    }
    table.setStack('tip', T.tip, SPOTS.tip());
    sound.chip();
    say('tip');
    table.gesture('peace', 2);
    emit('blackjack', { type: 'tip' });
    render();
    await wait(600);
    table?.sweepStack('tip', false);
  }

  function onClick(e) {
    const t = e.target.closest('button');
    if (!t || !el) return;
    if (phase === 'bet') {
      if (t.dataset.chip) {
        const v = +t.dataset.chip;
        if ((bet + v) * nHands + side.pairs + side.trips > getBalance()) return toast("You can't bet chips you don't have. Even here.");
        bet += v;
        sound.chip();
        table.setStack('pending', bet, SPOTS.bet(0, 1));
        return render();
      }
      if (t.dataset.hands != null) {
        nHands = (nHands % MAX_HANDS) + 1;
        sound.blip(1000, 0.04, 'triangle', 0.06);
        return render();
      }
      if (t.dataset.side) {
        const k = t.dataset.side;
        const opts = T.side;
        side[k] = opts[(opts.indexOf(side[k]) + 1) % opts.length] || 0;
        sound.chip();
        return render();
      }
      if (t.dataset.tip != null) return tip();
    }
    const act = t.dataset.act;
    if (netMode && act && act !== 'clear' && act !== 'rebet') {
      // at a room's table: it's the dealer's to say (sync deals it, and takes and pays the money)
      const h = myTurn();
      if (act === 'deal') {
        if (!bet || !netBetting()) return;
        if (Date.now() < bannedUntil) return toast('🚨 The pit boss is watching. No more hands for you tonight. Well, for a bit.');
        if (bet < T.min) return toast(`This table's minimum is ${money(T.min)} a hand.`);
        if (bet > getBalance()) return toast(`That's ${money(bet)} and you have ${money(getBalance())}. The dealer can count, unfortunately.`);
        lastBet = bet;
        netIn = -1;
        netPaid = 0; // (the last hand's paid for and done)
        sound.chip();
        send('bet', { amount: bet }).then((ok) => ok || ((netIn = 0), toast('🃏 Too late for that one: next hand.')));
      } else if (h && ['hit', 'stand', 'double', 'split'].includes(act)) {
        if ((act === 'double' || act === 'split') && getBalance() < h.bet) return toast("You can't bet chips you don't have. Even here.");
        if (act !== 'stand') sound.chip();
        send(act);
      }
      return;
    }
    if (act === 'clear') {
      bet = 0;
      table.removeStack('pending');
      render();
    } else if (act === 'rebet') {
      bet = Math.min(lastBet, Math.floor(getBalance() / nHands));
      table.setStack('pending', bet, SPOTS.bet(0, 1));
      sound.chip();
      render();
    } else if (act === 'deal') {
      table.removeStack('pending');
      startRound();
    } else if (act === 'hit') hit();
    else if (act === 'stand') stand();
    else if (act === 'double') double();
    else if (act === 'split') split();
    else if (act === 'surrender') surrender();
    else if (act === 'insYes' || act === 'insNo') {
      if (act === 'insYes') {
        insurance = Math.floor(hands.reduce((a, h) => a + h.bet, 0) / 2);
        adjust(-insurance);
        sound.chip();
      }
      afterInsurance();
    }
  }

  /** What your keys and mouse do at the table right now, for the controls card in the corner (controls.js). */
  function controls() {
    const w = table?.wing;
    if (!el) return [];
    if (w && !(w.inside && w.seat > 0.5))
      return [
        ['WASD', 'walk round the table · Shift runs'],
        ['Click / F', 'sit on a free stool (V: make one free)'],
        ['Mouse', 'look around'],
      ];
    const ph = netMode ? (myTurn() ? 'play' : netBetting() ? 'bet' : 'wait') : phase; // (a room's table: where you are in its round)
    if (ph === 'bet')
      return [
        ['Click', 'a chip on the rail: add it to your bet'],
        ['Click', 'hands · side bets · tip · Clear · Rebet'],
        ['Space', 'DEAL'],
        ['Mouse', 'look along the rail'],
      ];
    if (ph === 'insurance') return [['Click', 'Insure, or No thanks'], ['Mouse', 'look along the rail']];
    if (ph === 'play')
      return [
        ['H', 'hit'],
        ['S / Space', 'stand'],
        ['D', 'double'],
        ['X', 'split'],
        ['R', 'surrender'],
        ['Click', 'or the buttons on the rail'],
      ];
    return [['Wait', ph === 'dealer' ? "the dealer's turn" : ph === 'bots' ? 'the others are playing' : 'the cards are coming'], ['Mouse', 'look around the table']];
  }

  /** Keys at the table: H hit, S stand, D double, X split, R surrender, Space/Enter deal, Esc leave. (P is your phone.) */
  function key(e) {
    if (!el || e.repeat) return;
    if (['phone-on', 'settings-on'].some((c) => document.body.classList.contains(c)) || document.querySelector('dialog[open]')) return;
    const k = e.code;
    const press = (act) => $(`[data-act="${act}"]:not(:disabled)`)?.click();
    if (k === 'Escape') {
      e.preventDefault();
      if (phase === 'bet') close();
    } else if (k === 'Space' || k === 'Enter') {
      e.preventDefault();
      if (netMode) press($('[data-act="deal"]') ? 'deal' : 'stand');
      else if (phase === 'bet') press('deal');
      else if (phase === 'play') press('stand');
    } else if (k === 'KeyH') press('hit');
    else if (k === 'KeyS') press('stand');
    else if (k === 'KeyD') press('double');
    else if (k === 'KeyX') press('split');
    else if (k === 'KeyR') press('surrender');
  }

  // ---------- the room ----------
  function open() {
    if (el) return;
    // banned: in the casino the rope at the archway says so (main.js gate), so not a word here
    if (Date.now() < bannedUntil) return inWorld() ? undefined : toast(`🚨 The pit boss is still watching the door. Try again in ${Math.ceil((bannedUntil - Date.now()) / 1000)} seconds.`);
    T = highLimit?.() ? TABLES.highlimit : TABLES.classic;
    el = document.createElement('div');
    el.className = `bj${T === TABLES.highlimit ? ' high-limit' : ''}`;
    el.innerHTML = `
      <div class="bj-stage"></div>
      <div class="bj-title"><b>🂡 ${T.name}</b><small>${T.sub}</small><span class="bj-heat"></span></div>
      <div class="bj-bar">
        <div class="bj-money"><span>Balance <b class="bj-bal"></b></span><span>Bet <b class="bj-bet"></b></span></div>
        <div class="bj-chips">${T.chips.map((v) => `<button type="button" class="bj-chip pchip c${v}" data-chip="${v}" aria-label="Add ${money(v)}">${v >= 1000 ? v / 1000 + 'K' : v}</button>`).join('')}</div>
        <div class="bj-extras"></div>
        <div class="bj-actions"></div>
      </div>`;
    document.body.appendChild(el);
    document.body.classList.add('in-blackjack');
    onOpen?.();
    table = new BlackjackTable($('.bj-stage'), { highLimit: T === TABLES.highlimit, min: T.min, dealerName: T.dealer });
    // 👯 a friend sat at this table in their own game: which stool they're on in yours (others3d.js)
    table.guestSeat = guestSeat;
    table.guestGone = guestGone;
    table.seats = seatList; // 🪑 sit on whichever stool's free (world.js)
    table.takeSeat = setSeat;
    myDeg = 0;
    props = null;
    hearts = null;
    peekDue = false;
    prepCards();
    if (powerups.has('midas')) gild();
    fancy();
    table.controls = controls; // (the controls card in the corner reads this)
    // 👯 in a room, this is the room's table: its server deals, and its regulars sit here (sync). Not
    // in one yet (it's opened behind the loading curtain): relink() turns it into the room's later
    linked = linkWanted();
    linkLost = 0;
    netMode = !!linked;
    netSeen = false;
    netActs = '';
    shown = { round: 0, cards: new Map(), stacks: new Map(), swept: 0 };
    netRegs.clear();
    // 👔 everyone who might walk up later, tried on while the browser's idle: their shaders are
    // ready before they are (the pit boss first)
    table.wardrobe([bossLook(), ...REGULARS.map(randomLook)]);
    view3d = immerse(table, el, {
      // 🚶 walk up to the table and sit on the free stool (the gold one): the game's view is you, sat
      // there, and the table's controls are built into the rail in front of you
      walk: { floor: -1.34, eye: 4.3, speed: 5, run: 10.5, back: 3, bounds: { circle: [0, 0, 10.8] }, colliders: [{ circle: [0, -1.9, 3.95] }], seat: MY_STOOL.toArray() },
      canWalk: () => (netMode ? !myLive() : phase === 'bet'),
      onExit: () => close(),
      // F twice mid-hand: you get up, standing on your hand (world.js standUp)
      quit: () => walkAway(),
      quitSay: 'you stand on your hand',
      state: () => (netMode ? `${net?.phase}|${net?.round}|${JSON.stringify(net?.turn)}|${hands.map((h) => h.cards.length)}` : `${phase}|${active}|${hands.map((h) => h.cards.length)}|${dealer.cards.length}`),
      panels: [
        // (in the casino: a touch screen set into the rail, there once you're sat down)
        table.wing
          ? { sel: '.bj-bar', at: [0, -0.27, 1.8], world: true, width: 1.4, px: 860, tilt: 0.95, stand: false, seated: true, glow: 0xe8c35a }
          : { sel: '.bj-bar', at: [0, -0.62, 2.55], width: 2.15, px: 860, tilt: 0.55, glow: 0xe8c35a },
        table.wing
          ? { sel: '.bj-title', at: [2.7, 1.55, -2.3], world: true, width: 1.5, px: 300, tilt: -0.05, stand: false, glow: 0xe8c35a }
          : { sel: '.bj-title', at: [1.75, 1.3, 4.4], width: 1.5, px: 300, tilt: -0.05, turn: -0.25, stand: false, glow: 0xe8c35a },
      ],
    });
    el.addEventListener('click', onClick);
    requestAnimationFrame(() => el?.classList.add('on'));
    phase = 'bet';
    walkedAway = false;
    hands = [];
    dealer = { cards: [], entries: [], hole: null };
    visitors = [];
    side = { pairs: 0, trips: 0 };
    heat = 0;
    // a couple of regulars are already sitting there
    // (or nobody: some nights it's just you and the dealer)
    const n = netMode ? 0 : Math.floor(Math.random() * 5);
    [...seats].sort(() => Math.random() - 0.5).slice(0, n).forEach((s) => join(s, false));
    lastBet = Math.max(lastBet, T.min);
    bet = Math.min(lastBet, Math.floor(getBalance()));
    if (bet) table.setStack('pending', bet, SPOTS.bet(0, 1));
    render();
    setTimeout(() => say('welcome'), 700);
    // while you think about your bet, people wander in and out
    churnTimer = setInterval(() => churn(0.12, 0.18), 9000);
    if (netMode) {
      netTimer = setInterval(netWatch, 500);
      sync(net, netId); // (whatever's on the felt already)
    }
    linkTimer = setInterval(relink, 500); // (a room joined or left with the table open)
    sound.blip(660, 0.08, 'triangle', 0.08);
  }

  function close(force = false) {
    if (!el || (!force && (netMode ? myLive() : phase !== 'bet'))) return;
    if (netMode) {
      // knocked off mid-hand (main.js gives the bet back): that hand's not yours to be paid for any more
      if (myLive() && !walkedAway) netForfeit = net.round;
      if (mySeat()) send('leave');
      clearInterval(netTimer);
      netMode = false;
      netBusy = false;
      netFriends = [];
    }
    clearInterval(linkTimer);
    linked = 0;
    linkLost = 0;
    const dying = el;
    const t = table;
    life++;
    el = null;
    table = null;
    view3d?.dispose();
    view3d = null;
    phase = 'bet';
    walkedAway = false;
    clearInterval(churnTimer);
    visitors = [];
    seats.forEach((s) => (s.bot = null));
    guests.clear();
    dying.classList.remove('on');
    setTimeout(() => {
      t?.dispose();
      dying.remove();
      document.body.classList.remove('in-blackjack');
      onClose?.();
    }, 350);
  }

  // 🧪 from the console: casino.blackjack.suspect() and the pit boss comes over at the end of your
  // next hand (or this one), as if you'd been counting; .phase and .table to look at
  (window.casino ??= {}).blackjack = {
    suspect: () => ((suspicion = Math.max(suspicion, 3.25)), 'The pit boss is watching. Finish a hand.'),
    // the next hand you're dealt: rig('push'), 'ace' (insurance), 'bj' (yours), 'plain' (16 against a ten and a 7).
    // Not at a 👯 room's table: its server deals
    rig: (kind = 'push') => {
      const [me, d] = { push: [['K', '9'], ['10', '9']], ace: [['10', '6'], ['A', '7']], bj: [['A', 'K'], ['9', '9']], plain: [['10', '6'], ['10', '7']] }[kind] ?? [];
      rigged = me ? { me: [...me], dealer: [...d] } : null;
      return rigged ? `next hand: you ${me}, him ${d}` : 'nothing rigged';
    },
    // as if you'd been counting: the shoe's hot, and you've been betting the minimum (Blind Eye: bet big now)
    counted: () => ((count = 30), (avgBet = T.min), 'Bet at least ' + money(T.min * 3)),
    get cards() {
      return { mood, suspicion, count, avgBet, peekDue };
    },
    get phase() {
      return phase;
    },
    get table() {
      return table;
    },
  };

  return {
    open,
    close,
    key,
    isOpen: () => !!el,
    /** 🚨 seconds left of the pit boss's ban (0: you're welcome back) */
    banned: () => Math.max(0, Math.ceil((bannedUntil - Date.now()) / 1000)),
    /** mid-hand (or being walked out): you can't leave yet */
    busy: () => !!el && (netMode ? myLive() : phase !== 'bet'),
    /** 👯 the room's table (online.js): null when you're not in a room */
    sync,
    refresh: render,
    showBalance,
    shared,
    /** 💥 brawl.js: the regulars sat here between hands. Punched, they're cross; shot at, they're gone */
    people: () =>
      table?.wing && (netMode ? net?.phase === 'idle' || net?.phase === 'bets' : phase === 'bet')
        ? seats
            .filter((s) => s.bot?.t3 && !s.bot.t3.coming && !s.bot.leaving) // (coming: not through the door yet)
            .map((s) => ({
              name: s.bot.name,
              root: s.bot.t3.a.root,
              wing: table.wing,
              k: s.bot.t3.a.root.scale.x,
              hit(kind) {
                const bot = s.bot;
                if (!bot || bot.leaving) return;
                // shot at, or punched: either way they've had enough of this table, and the stool's free
                if (netMode) send('kick', { seat: s.deg }); // (everybody's table: everybody sees them go)
                leave(s);
                botSay(bot, line(kind === 'shot' ? OUCH.botShot : OUCH.botPunch), 2400);
              },
            }))
        : [],
    /** the phone or settings opened over the table: stop drawing it */
    pause: () => table?.pause(),
    resume: () => table?.resume(),
  };
}
