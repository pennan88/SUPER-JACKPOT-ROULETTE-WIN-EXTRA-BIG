// 🏁 THE GOAT DERBY: a dirt track somebody dug in the parking lot behind the casino. Six goats, six
// lanes, a bookie's counter, and a commentator (on the big screen) who has seen things. It's a room
// of the casino: you walk out through its archway, step up to the counter (click it, or F), bet chips
// on any goat to WIN or PLACE (top two), or enter your own goat (📱 → 🐐 Goat) and bet on it too.
// Then it's ~15–20 seconds of bobbing goats, snack breaks, headbutts, Dave, and the finish ribbon
// getting eaten, watched from the rail. CHEER your goat (Space, or the button) for a burst of speed:
// it costs Energy, and a cooldown.
// The race and the odds are worked out in goat-math.js (the board always keeps a house edge); the
// bookie does his 1 500–3 000 practice races in a back room of his own (goat-odds.js, a worker).
// 👯 In a room online, it's the ROOM's derby: friends queue their own goats (computer goats fill the
// other lanes), the room server picks the lanes, the start and a seed, and every browser runs the
// identical race from it. Cheering can't be shared live, so online it's a 🗣️ pep talk before the start.

import { DerbyTrack, DERBY, WEAR, OPEN } from './goat3d.js';
export { DERBY }; // (main.js: the way in, for the walk out to the lot)
import { celebrate, winLevel, fxActive } from './fx.js';
import { emit } from './events.js';
import { immerse } from './room3d.js';
import { behindCurtain, toWorld } from './world.js';
import { CardRoom } from './cardroom3d.js';
import { acted, spent } from './cardfx3d.js';
import * as powerups from './powerups.js';
import { makeField, goatRunner, newRace, stepRace, cheer, boardSteps, settle, refuses, purse, raceXp, seeded, roomField, roomRace, cleanName, cover, ENTRY, CHEER, RACE_COST, LANES, COATS, DT, TRACK, clamp } from './goat-math.js';

const money = (n) => '$' + Math.round(n).toLocaleString('en-US');
const pick = (a) => a[(Math.random() * a.length) | 0];
const CHIPS = [5, 25, 100, 500];
const ORD = ['1st', '2nd', '3rd', '4th', '5th', '6th'];
const RACE_WEAR = ['party', 'shades', 'bell', 'tophat', null, null, null, null];
const RACE_MS = 30000; // raceMs in server/rooms.mjs: how long the room gives a race
const ODDS_N = 1500; // races per board (twice that if somebody can be cheered on)
const cap = (s) => s[0].toUpperCase() + s.slice(1);

/** A room's derby, as the server sent it: checked, because it's other people's data. null: not usable. */
function cleanDerby(d) {
  if (!d || typeof d !== 'object' || !['idle', 'open', 'racing'].includes(d.phase)) return null;
  const int = (v) => (Number.isInteger(v) && v >= 0 ? v : 0);
  const lanes = new Set();
  const entrants = (Array.isArray(d.entrants) ? d.entrants : [])
    .filter((e) => e && Number.isInteger(e.lane) && e.lane >= 0 && e.lane < LANES && !lanes.has(e.lane) && lanes.add(e.lane))
    .map((e) => ({
      id: int(e.id),
      lane: e.lane,
      owner: cleanName(e.owner) || 'Somebody',
      name: cleanName(e.name) || 'A goat',
      speed: clamp(+e.speed || 0),
      stamina: clamp(+e.stamina || 0),
      stub: clamp(+e.stub || 0),
      hat: Object.hasOwn(WEAR, e.hat) ? e.hat : null,
      coat: /^#[0-9a-f]{6}$/i.test(e.coat) ? e.coat : COATS[0],
      pep: Math.min(CHEER.max, int(e.pep)),
    }));
  const seed = Number.isInteger(d.seed) ? d.seed : null;
  return { phase: d.phase === 'racing' && seed === null ? 'idle' : d.phase, left: clamp(+d.left || 0, 0, 60000), deal: int(d.deal), seed, raceId: int(d.raceId), entrants };
}

/** "Sam's Mr. Horns beat your Baaad Romance by a nose", if two friends' goats ran ('' if not). */
function rivalry(field, race, me) {
  const humans = race.order.filter((i) => field[i].pid !== undefined);
  if (humans.length < 2) return '';
  const a = humans[0];
  const b = me >= 0 && me !== a ? me : humans[1];
  const who = (i) => (i === me ? `your ${field[i].name}` : `${field[i].owner}'s ${field[i].name}`);
  const [ta, tb] = [race.runners[a].done, race.runners[b].done];
  const gap = ta === null || tb === null ? 99 : tb - ta;
  return `${cap(who(a))} beat ${who(b)} ${gap < 0.15 ? 'by a nose' : gap < 0.6 ? 'by a beard' : gap < 2 ? 'by a few lengths' : 'by a mile'}.`;
}

// ---------- 🧮 the bookie's sums, off the main thread ----------
// A worker does the practice races (goat-odds.js); if there's no worker to be had, the same sums are
// done a few milliseconds at a time between frames. Either way the casino never waits for them.
let worker = null; // null: not tried yet; false: none to be had
let jobs = 0;
const waiting = new Map(); // job id → { field, n, done }
function sliced(field, n, done) {
  const it = boardSteps(field, n);
  const step = () => {
    const t0 = performance.now();
    let r;
    while (!(r = it.next()).done) if (performance.now() - t0 > 6) return void setTimeout(step, 0);
    done(r.value);
  };
  setTimeout(step, 0);
}
function noWorker() {
  worker = false;
  for (const [, j] of waiting) sliced(j.field, j.n, j.done);
  waiting.clear();
}
/** The betting board for a field: a promise of [{ win, place }]. */
function priceAsync(field, n = ODDS_N) {
  return new Promise((done) => {
    if (worker === null) {
      try {
        worker = new Worker(new URL('./goat-odds.js', import.meta.url), { type: 'module' });
        worker.onmessage = (e) => {
          const j = waiting.get(e.data?.id);
          if (!j) return;
          waiting.delete(e.data.id);
          if (Array.isArray(e.data.odds)) j.done(e.data.odds);
          else sliced(j.field, j.n, j.done); // (it choked: do it here, slowly)
        };
        worker.onerror = (e) => {
          e.preventDefault?.();
          noWorker();
        };
      } catch {
        worker = false;
      }
    }
    if (!worker) return sliced(field, n, done);
    const id = ++jobs;
    // (plain data only: what goes to a worker is copied)
    const plain = field.map(({ name, speed, stamina, stub, cheers, you, hay, yell }) => ({ name, speed, stamina, stub, cheers: cheers || 0, you: !!you, hay: !!hay, yell: yell || 0 }));
    waiting.set(id, { field: plain, n, done });
    worker.postMessage({ id, field: plain, n });
  });
}

// ---------- 🧱 building the lot, a bit at a time ----------
// The lot goes up behind the loading curtain, in whatever gaps the other rooms leave (world.js
// prebuild() waits for it at the end). Anything after that (the next race's goats, or a lot the curtain
// couldn't wait for) is done while the browser's got nothing better to do: a few milliseconds at a go
// between frames, so standing at the roulette table you never feel it happen.
const soon = (fn) => (window.requestIdleCallback ? requestIdleCallback(fn, { timeout: 150 }) : setTimeout(fn, 16));
/** Run the generator `it` in small slices; done() once it's finished, unless alive() says stop.
 *  hurry(): ms a go if it can't wait for a quiet moment (0: it can). said(): what it yields. */
function bitByBit(it, alive, done, { hurry = () => 0, said = null } = {}) {
  const next = () => (hurry() ? setTimeout(go, 0) : soon(go));
  const go = (deadline) => {
    if (!alive()) return;
    const t0 = performance.now();
    // (an idle gap says how long it's got; squeezed in on a timeout, a few ms and no more)
    const budget = hurry() || (deadline?.timeRemaining && !deadline.didTimeout ? Math.max(3, Math.min(8, deadline.timeRemaining())) : 4);
    do {
      const r = it.next();
      if (r.done) return done();
      said?.(r.value);
    } while (performance.now() - t0 < budget);
    next();
  };
  next();
}

// ---------- 🎙️ the commentator ({a}, {b}: goats) ----------
const SAY = {
  intro: ["Good evening and welcome to the Goat Derby, live from parking lot B!", "Welcome back to the only sport sanctioned by nobody!", "It's a beautiful night for it. Somebody's car alarm is going off. Lovely."],
  go: ["AND THEY'RE OFF!", "THEY'RE OFF! Mostly! One of them is facing the wrong way!", "AND THEY'RE OFF! Well. Moving. Ish."],
  lead: ['{a} takes the lead!', "It's {a} out in front!", '{a} hits the front! Look at those hooves go!', 'And now {a}! {a} has found another gear!'],
  snack: ['{a} has stopped to eat something! Is that a parking ticket?', '{a} is having a snack. In the middle of a race. Respect.', '{a} found a hot dog. Race over for {a}, mentally.'],
  butt: ['OH! {a} headbutts {b}! Is that legal? Nobody knows the rules!', '{a} and {b} are settling an old score!', 'HEADBUTT! {b} did not see that coming. Nobody did.'],
  dave: ["Is that… DAVE? Somebody's run onto the track! It's Dave!", "A man in a tie is on the track! Security! He's holding a beer! He's fine!"],
  ribbon: ["{a} is EATING THE FINISH RIBBON! Three metres from the line!", "{a} stops… to eat the ribbon. A choice. A delicious choice."],
  cheer: ['The owner of {a} is SCREAMING! It seems to be working!', '{a} heard that! {a} is responding!', 'Listen to that crowd! (It is one person. It is you.)'],
  hay: ["{a} doesn't even LOOK at the ribbon! What are they feeding it?!", 'Straight through the ribbon! {a} is not hungry! {a} has had GOLDEN HAY!'],
  stampede: ['{a} HAS A CAPE AND IT IS NOT AFRAID TO USE IT!', 'STAMPEDE! From one goat! I didn\'t know that was possible!'],
  win: ['{a} WINS IT!', "IT'S {a}! WHAT A GOAT!", '{a} by a beard!'],
  photo: ['PHOTO FINISH! Get the camera! Somebody get Kevin with the camera!'],
  next: ["Next race! The bookie's taking bets. He's also taking a nap. Wake him up.", 'Clear the track! Fresh goats coming out! Get your bets in!', "Next race, folks. Somebody's swept the ribbon up. Somebody's eaten the broom.", "The track's been raked. By a goat. Bets at the counter!"],
};

/**
 * @param goat  the goat app (goat.js): get(), save(), raced(), bleat(), has()
 * @param onRace({ net, staked, multiple })  a race is over (XP, challenges, the loyalty card)
 * @param onOpen / onClose  on its own (not a room of the casino) the derby is a screen of its own
 */
export function createDerby({ sound, toast, getBalance, adjust, goat, gf, dave, online, onOpen, onClose, onRace }) {
  let el = null;
  let track = null;
  let view3d = null;
  let ready = false; // the lot's all built (till then it's going up a bit at a time: open())
  let held = false; // the casino's paused the room (your phone's out): it stays paused once it's built
  let stale = false; // the field changed while the goats were being built: line them up again
  let phase = 'bet'; // bet | race | finish (the photo) | done
  let field = [];
  let odds = null; // [{ win, place }] once the bookie is done
  let oddsJob = 0; // the field the bookie's working on (older answers are thrown away)
  let oddsReady = Promise.resolve();
  let bets = new Map(); // 'lane:win' | 'lane:place' → chips
  let chip = 25;
  let entered = false; // your goat is in the field
  let paid = true; // …and you paid its entry fee (online you might not have had it: SPEC 21 #7)
  let race = null;
  let acc = 0;
  let heard = 0; // events the commentator has already shouted about
  let leader = -1;
  let countdown = 0;
  let cheersUsed = 0;
  let props = null; // 🃏 the golden bale by your goat's stall (cardroom3d.js)
  let bale = null; // …and how to take it away again
  let baleOn = -1; // which lane it's at
  let timers = [];
  let met = false;
  let wasInside = false;
  let wanted = null; // { enterGoat }: what to do once you get here (the 🐐 Goat app sent you)
  let watchT = 0; // after a race your eyes stay on the finish a moment
  let hush = 0; // till then the commentator's still on his last line (performance.now())
  let lining = false; // the next race's goats are being led out (a goat at a time, between frames)
  let lineJob = 0; // (a newer field stops an older one being led out)
  let toteT = 0; // when the big screen's running order may next be redrawn (performance.now())
  // 👯 online
  let room = null; // the room's derby (cleanDerby), while you're in a room: null is single-player
  let myId = 0; // you, in the room
  let endsAt = 0; // when the room's countdown ends, on our clock
  let fieldKey = ''; // the room's field the board was drawn for
  let seenRace = 0;
  let shared = false; // the race on screen is the room's
  let rng = Math.random;
  let pep = 0; // pep talks given before this race
  const known = new Set(); // queue entries already announced
  let queueKey = ''; // what the 🐐 Goat app last showed of the queue

  const $ = (s) => el.querySelector(s);
  const later = (fn, ms) => timers.push(setTimeout(() => el && fn(), ms));
  const betTotal = () => [...bets.values()].reduce((a, b) => a + b, 0);
  const staked = () => betTotal() + (entered && paid ? ENTRY : 0);
  const mine = () => field.findIndex((r) => r.you);
  const nameOf = (i) => field[i]?.name || '?';
  /** a room of the casino (not a screen of its own) */
  const inCasino = () => !!track?.wing;
  /** you're out at the track (and it's all built) */
  const inside = () => !!el && ready && (!inCasino() || !!track.wing.inside);
  /** you're at the counter (or the race has you at the rail) */
  const atRail = () => !!el && ready && (!inCasino() || track.wing.seat > 0.5);
  /** mid-race (or the photo's being developed): you can't leave yet */
  const busy = () => !!el && (phase === 'race' || phase === 'finish');
  /** your eyes are up on the race (or still on the finish): the bookie's whipped the chalkboard away */
  const eyesUp = () => busy() || !!track?.watch;

  function say(text, ms = 2600) {
    const b = $('.gt-say');
    b.textContent = text; // goat names are text, never HTML
    b.classList.add('on');
    track?.screen.set({ say: text });
    hush = performance.now() + Math.min(ms, 2200);
    clearTimeout(say.t);
    // (on the big screen the last line stays up; on its own screen it fades)
    say.t = setTimeout(() => el && !inCasino() && b.classList.remove('on'), ms);
    if (inside()) for (let i = 0; i < Math.min(10, text.length / 8); i++) sound.blip(200 + Math.random() * 120, 0.04, 'square', 0.02, i * 0.08);
  }
  const line = (k, a, b) => pick(SAY[k]).replaceAll('{a}', nameOf(a)).replaceAll('{b}', nameOf(b));

  function banner(text, cls = '') {
    const b = $('.gt-banner');
    b.className = `gt-banner on ${cls}`;
    b.textContent = text;
    track?.screen.set({ banner: text, win: cls === 'win' });
    clearTimeout(banner.t);
    banner.t = setTimeout(() => {
      if (!el) return;
      b.classList.remove('on');
      track.screen.set({ banner: '' });
    }, 1600);
  }

  // ---------- 🐐 a new field, and the bookie's sums ----------
  const roomKey = () => JSON.stringify([room.deal, room.entrants.map((e) => [e.id, e.lane, e.name, e.speed, e.stamina, e.stub, e.hat, e.coat])]);
  // online, priced as if every friend's goat got the biggest pep talk (or none: whichever is better for the lane)
  const priced = () => (room ? field.map((r) => (r.pid !== undefined ? { ...r, cheers: CHEER.max } : r)) : field);

  /** Ask the bookie for this field's odds (the board says he's doing sums till he's done). */
  function reprice() {
    odds = null;
    const job = ++oddsJob;
    oddsReady = priceAsync(priced()).then((o) => {
      if (job !== oddsJob || !el) return;
      odds = o;
      render();
    });
  }

  // ---------- 🃏 your power-ups at the track ----------
  // Golden Hay and Stampede go on your own goat, in your own races (in a 👯 room it's everybody's race:
  // nobody's cards run in that one). The bookie prices them in, and they keep to today's card money.
  const onGoat = (i) => {
    const p = track?.over(i);
    return p && track.wing ? toWorld(track.wing, p) : null;
  };
  /** What your goat gets for the next race. */
  function goatCards() {
    const out = {};
    let left = powerups.capLeft();
    const hay = powerups.fx('hay');
    const cape = powerups.fx('stampede');
    if (hay) left >= hay.worth ? ((out.hay = true), (left -= hay.worth)) : spent('hay');
    if (cape) left >= cape.worth ? ((out.yell = cape.yell), (out.cape = true)) : spent('stampede');
    return out;
  }
  /** They're off: book what the cards on it are worth. false: today's money ran out since the odds went up. */
  function bookCards() {
    const r = field[mine()];
    if (!r || !(r.hay || r.yell)) return true;
    const cards = [r.hay && 'hay', r.yell && 'stampede'].filter(Boolean);
    if (powerups.capLeft() >= cards.reduce((a, id) => a + (powerups.fx(id)?.worth ?? Infinity), 0)) return cards.every((id) => powerups.allow(powerups.fx(id).worth, id));
    delete r.hay;
    delete r.yell;
    delete r.cape;
    Object.assign(r, goatCards());
    leadOut();
    reprice();
    render();
    return false;
  }
  /** 🌾 The bale's by your goat's stall till they're off. */
  function setBale() {
    const lane = track && ready && phase === 'bet' ? field.findIndex((r) => r.you && r.hay) : -1;
    if (lane === baleOn) return;
    bale?.();
    bale = null;
    baleOn = lane;
    if (lane < 0) return;
    props ??= new CardRoom(track);
    bale = props.swarm('haybale', {
      n: 1,
      path(i, t, o) {
        const g = track?.goats[lane]?.root.position;
        if (!g) return void o.scale.setScalar(0);
        o.position.set(g.x + 0.95, 0.3, g.z);
        o.rotation.y = 0.5;
        o.scale.setScalar(0.55);
      },
    });
  }
  // (kept one with your goat already at the gate? On it goes, and your bets are off: the odds aren't the same any more)
  powerups.onPick(({ card }) => {
    if (!['hay', 'stampede'].includes(card.id) || !el || phase !== 'bet' || !entered || room) return;
    const r = field[mine()];
    if (!r) return;
    Object.assign(r, goatCards());
    if (bets.size) toast("🃏 Your goat's got something new, so the bookie's giving your bets back and doing its odds again.");
    bets = new Map();
    if (ready) leadOut();
    else stale = true;
    reprice();
    render();
  });

  function drawField() {
    const old = field;
    if (room) {
      fieldKey = roomKey();
      entered = room.entrants.some((e) => e.id === myId);
      field = roomField(room.deal, room.entrants, myId);
      // a friend took a computer goat's lane: bets on that lane come back
      for (const k of [...bets.keys()]) if (old[k.split(':')[0]]?.name !== field[k.split(':')[0]].name) bets.delete(k);
    } else {
      const g = entered ? goat.get() : null;
      field = makeField(g ? { ...goatRunner(g), wear: g.wear, ...goatCards() } : null).map((r) => (r.you ? r : { ...r, wear: pick(RACE_WEAR) }));
      bets = new Map();
    }
  }

  function newField() {
    drawField();
    if (ready) leadOut();
    else stale = true; // (the goats are still being built: they're lined up again once they are)
    reprice();
    render();
  }

  /** The next six goats to the start gate, a goat at a time between frames (in the casino; on its
   *  own screen, all at once). START waits for them. */
  function leadOut() {
    const job = ++lineJob;
    if (!inCasino()) return void track.reset(field);
    const t = track;
    lining = true;
    bitByBit(t.restart(field), () => track === t && job === lineJob, () => {
      lining = false;
      render();
    });
  }
  /** …or right now (a race that's starting this moment) */
  function linedUp() {
    ++lineJob;
    lining = false;
    track.reset(field);
  }

  // ---------- 👯 the room's derby ----------
  /** Every room snapshot (null: not in a room, or it's not answering): single-player again. */
  function sync(raw, id) {
    const was = room;
    room = cleanDerby(raw);
    myId = id;
    if (!room) {
      if (was) (queueKey = ''), goat.refresh();
      if (was && el && phase === 'bet') (entered = false), newField();
      return;
    }
    endsAt = performance.now() + room.left;
    // somebody new in the queue: everybody in the room hears about it
    for (const e of room.phase === 'open' ? room.entrants : []) {
      const k = `${room.deal}:${e.id}`;
      if (known.has(k)) continue;
      known.add(k);
      if (e.id === myId) continue;
      toast(`🏁 ${e.owner} entered ${e.name} in the goat derby! ${Math.ceil(room.left / 1000)} s`);
      if (el && phase === 'bet') say(`New challenger! ${e.owner} brings ${e.name} to the line!`);
    }
    const q = JSON.stringify([room.phase, room.entrants]);
    const moved = q !== queueKey; // (most snapshots are just somebody's chips)
    if (moved) (queueKey = q), goat.refresh();
    if (room.phase === 'racing' && room.raceId !== seenRace) {
      seenRace = room.raceId;
      // out at the track: you watch it from the rail (the race walks you to it)
      if (inside() && (phase === 'bet' || phase === 'done') && room.left > RACE_MS - 3000) return go();
      // not at the track (or walked in late): just the result, once it's in
      if (!room.entrants.length) return;
      const f = roomField(room.deal, room.entrants, myId);
      const r = roomRace(f, room.seed);
      const me = f.findIndex((x) => x.you);
      setTimeout(() => toast(`🏁 Goat derby: ${r.order.slice(0, 3).map((i, k) => `${['🥇', '🥈', '🥉'][k]} ${f[i].name}`).join('   ')}. ${rivalry(f, r, me)}`), Math.max(0, r.t * 1000 + 3000 - (RACE_MS - room.left)));
      return;
    }
    if (el && phase === 'bet' && (roomKey() !== fieldKey || was === null)) newField();
    else if (moved) render();
  }

  // ask the room; a no is a full field or a race already running
  async function ask(body) {
    if ((await online()?.derby(body)) === false) toast(room?.phase === 'racing' ? '🏁 A race is already running. Next one!' : '🏁 The lanes are full (or the room isn\'t answering). Bet on a friend instead.');
  }
  const entry = (g) => {
    const r = goatRunner(g);
    return { goat: { name: g.name, speed: r.speed, stamina: r.stamina, stub: r.stub, hat: g.wear, coat: g.coat, pep } };
  };

  /** 🗣️ a pep talk: the bot cheers it during the race, the same in every browser. Costs Energy after. */
  function pepTalk() {
    const g = goat.get();
    if (!room || !entered || room.phase === 'racing') return;
    if (pep >= goatRunner(g).cheers) return toast(`🗣️ ${g.name} has heard enough. (More Energy, more pep talks.)`);
    pep++;
    ask(entry(g));
    goat.bleat(1.2);
    say(pick([`You whisper something to ${g.name}. It looks motivated. Or hungry.`, `"${g.name}, you are a GOAT." ${g.name} knows.`, `${g.name} nods. Goats can't nod. ${g.name} nods anyway.`]), 2200);
    render();
  }

  function enter() {
    if (phase !== 'bet') return;
    if (room) {
      if (room.phase === 'racing') return toast('🏁 A race is already running. Next one!');
      if (entered) return ask({ leave: true });
    }
    if (entered) {
      entered = false;
      return newField();
    }
    if (!goat.has()) return toast('🐐 You need a goat first. 📱 → 🐐 Goat. Earl has plenty.');
    const g = goat.get();
    const no = refuses(g);
    if (no) return toast(no === 'asleep' ? `😴 ${g.name} is asleep. Let it finish its nap.` : no === 'tired' ? `🥱 ${g.name} is too tired to race. Nap first.` : `😤 ${g.name} refuses to race. Feed it, pet it, say sorry.`);
    if (getBalance() < ENTRY) return toast(`The entry fee is ${money(ENTRY)} in chips.`);
    if (room) {
      pep = 0;
      return ask(entry(g));
    }
    entered = true;
    goat.bleat();
    newField();
  }

  // ---------- 🖥️ the board and the counter ----------
  // Just the bookie's balance, kept up with whatever you win or lose out in the casino (main.js
  // render()): the parking lot's set up behind the loading curtain, long before you walk out to it
  function showBalance() {
    if (!el) return;
    const b = $('.gt-bal');
    const text = money(getBalance());
    if (b && b.textContent !== text) b.textContent = text;
  }
  function render() {
    if (!el) return;
    // (in the casino the chalkboard's down on the counter while you watch: your eyes are up on the track)
    el.classList.toggle('gt-racing', eyesUp());
    tote(true);
    $('.gt-bal').textContent = money(getBalance());
    $('.gt-bet').textContent = money(staked());
    const rows = field.map((r, i) => {
      const o = odds?.[i];
      const w = bets.get(`${i}:win`) || 0;
      const p = bets.get(`${i}:place`) || 0;
      const off = o && phase === 'bet' ? '' : ' disabled';
      return `<div class="gt-lane${r.you ? ' you' : ''}">
        <i class="gt-sw" style="background:${r.color}">${i + 1}</i><b class="gt-who"></b>
        <button type="button" class="gt-odd" data-bet="${i}:win"${off}>${o ? `×${o.win.toFixed(1)}` : '…'}${w ? `<em>${money(w)}</em>` : ''}</button>
        <button type="button" class="gt-odd" data-bet="${i}:place"${off}>${o ? `×${o.place.toFixed(2)}` : '…'}${p ? `<em>${money(p)}</em>` : ''}</button>
      </div>`;
    });
    const brd = $('.gt-board');
    // (in the casino the board's a chalkboard by the counter: it stays up through the race, your tickets on it)
    brd.hidden = phase !== 'bet' && !inCasino();
    brd.innerHTML = `<div class="gt-bhead"><span>${odds ? "🏁 Tonight's field" : '🧮 The bookie is doing sums…'}</span><small>${odds ? 'WIN' : ''}</small><small>${odds ? 'PLACE' : ''}</small></div>${rows.join('')}`;
    brd.querySelectorAll('.gt-who').forEach((n, i) => (n.textContent = field[i].you ? `🐐 YOU · ${field[i].name}` : field[i].owner ? `👤 ${field[i].owner}'s ${field[i].name}` : field[i].name));
    $('.gt-chips').hidden = phase !== 'bet';
    $('.gt-chips').innerHTML = CHIPS.map((v) => `<button type="button" class="bj-chip pchip c${v}${chip === v ? ' gt-pick' : ''}" data-chip="${v}" aria-label="Bet ${money(v)} a tap">${v}</button>`).join('');
    const g = goat.has() ? goat.get() : null;
    const r = race?.runners[mine()];
    $('.gt-actions').innerHTML =
      phase === 'bet'
        ? `<button type="button" class="btn" data-act="clear"${bets.size ? '' : ' disabled'}>Clear</button>
           <button type="button" class="btn" data-act="enter">${entered ? '🐐 Scratch your goat' : `🐐 Enter your goat · ${money(ENTRY)}`}</button>
           ${room && entered ? `<button type="button" class="btn" data-act="pep">🗣️ Pep talk ×${pep}</button>` : ''}
           <button type="button" class="btn gold gt-go" data-act="go"${room ? (room.phase === 'idle' && odds ? '' : ' disabled') : staked() && odds && !lining ? '' : ' disabled'}>${room ? startText() : '🏁 START'}</button>`
        : phase === 'race' && shared
        ? '<button type="button" class="btn gold gt-go gt-cheer" data-act="cheer" title="Space">📣 SCREAM</button>'
        : phase === 'race' && entered
        ? `<button type="button" class="btn gold gt-go gt-cheer" data-act="cheer"${r && r.cheers > 0 && r.cool <= 0 && countdown <= 0 ? '' : ' disabled'} title="Space">📣 CHEER <b>×${r?.cheers ?? 0}</b></button>`
        : phase === 'done'
        ? '<button type="button" class="btn gold gt-go" data-act="next">🏁 Next race</button><button type="button" class="btn" data-act="leave">🚪 Back inside</button>'
        : '';
    // your goat's name goes in as text
    const scratch = $('.gt-actions [data-act="enter"]');
    if (scratch && g) scratch.textContent = room ? (entered ? `🐐 Take ${g.name} out` : `🏁 Race ${g.name} vs friends · ${money(ENTRY)}`) : entered ? `🐐 Scratch ${g.name}` : `🐐 Enter ${g.name} · ${money(ENTRY)}`;
  }
  /** 📺 The big screen's tote board, under the commentator: the field and its odds before a race, the
   *  running order during it (looked at twice a second or so), the placings after. */
  function tote(now = false) {
    if (!track || (!now && performance.now() < toteT)) return;
    toteT = performance.now() + 400;
    let head;
    let rows;
    if (phase === 'bet' || !race) {
      head = lining ? '🐐 The goats are coming out…' : odds ? '🏁 Next race · bets at the counter' : '🧮 The bookie is doing sums…';
      rows = field.map((r, i) => [i, odds && !lining ? `×${odds[i].win.toFixed(1)}` : '']);
    } else {
      const rs = race.runners;
      const rest = rs.map((r, i) => i).filter((i) => !race.order.includes(i)).sort((a, b) => rs[b].x - rs[a].x);
      const done = phase === 'done';
      head = done ? '🏆 Result' : countdown > 0 ? "🏁 They're under starter's orders" : '📺 Running order';
      rows = [...race.order, ...rest].map((i, k) => [i, done && k < 3 ? ['🥇', '🥈', '🥉'][k] : ORD[k]]);
    }
    track.screen.set({ head, rows: rows.map(([i, right]) => ({ n: i + 1, right, name: nameOf(i), color: field[i]?.color || '#fff', you: !!field[i]?.you })) });
  }

  const left = () => Math.max(0, Math.ceil((endsAt - performance.now()) / 1000));
  const startText = () => (room.phase === 'open' ? `🏁 Off in ${left()}s` : room.phase === 'racing' ? '🏁 Race running…' : '🏁 Start the countdown');

  // ---------- 🏁 the race ----------
  function start() {
    if (phase !== 'bet') return;
    if (!odds) return toast("🧮 The bookie's still doing his sums. Two seconds. He's counting on his fingers.");
    if (lining) return toast("🐐 They're still leading the goats out. One second. They're goats.");
    if (fxActive()) return toast('🎉 Let the party finish first. The goats can wait. (They cannot.)');
    const s = staked();
    if (!s) return toast('🏁 Bet on a goat, or enter your own. The goats do not run for free. Well, they do. You do not watch for free.');
    if (s > getBalance()) return toast("You can't bet chips you don't have. Not even on a goat.");
    if (entered && refuses(goat.get())) return toast(`😤 ${goat.get().name} has changed its mind. Scratch it, or sort it out.`);
    if (!bookCards()) return toast("🃏 The cards have paid all they may today, so the bookie's doing your goat's odds again. Two seconds.");
    paid = true;
    adjust(-s);
    shared = false;
    rng = Math.random;
    run();
  }

  /** 👯 the room's race starts: the final field, your stakes, and the seed everybody shares */
  function go() {
    const fresh = phase === 'done'; // the last race's goats are still at the finish
    if (fresh) bets = new Map();
    phase = 'bet';
    const old = field;
    field = roomField(room.deal, room.entrants, myId);
    entered = field.some((r) => r.you);
    if (fresh || roomKey() !== fieldKey) {
      fieldKey = roomKey();
      for (const k of [...bets.keys()]) if (old[k.split(':')[0]]?.name !== field[k.split(':')[0]].name) bets.delete(k);
      linedUp();
      reprice(); // (the tickets are settled at the finish: the sums are long done by then)
    } else if (lining) linedUp(); // (they were still being led out: the race is now)
    // the whole entry fee or none of it, then all your bets or none (never a part of either)
    const c = cover(getBalance(), betTotal(), entered);
    if (!c.bets && bets.size) (bets = new Map()), toast("🏁 You couldn't cover your tickets: the bookie tore them up.");
    paid = c.entry;
    if (entered && !paid) toast(`🐐 You're short of the ${money(ENTRY)} entry fee: ${field[mine()].name} runs for fun tonight, no prize money.`);
    if (c.total) adjust(-c.total);
    pep = field[mine()]?.cheers || 0;
    shared = true;
    rng = seeded(room.seed);
    run();
  }

  function run() {
    phase = 'race';
    race = newRace(field, rng);
    acc = 0;
    heard = 0;
    leader = -1;
    cheersUsed = shared ? pep : 0;
    countdown = 1.8;
    track.watch = true;
    render();
    say(pick(SAY.intro), 1800);
    [0, 0.6, 1.2].forEach((t, i) => sound.blip(i < 2 ? 660 : 1320, i < 2 ? 0.12 : 0.4, 'square', 0.06, t)); // beep, beep, BEEEP
    if (entered && gf.dating()) later(() => say(`Spotted in the stands: ${gf.name()} ${gf.emoji()}, with a sign that says GO ${field[mine()].name.toUpperCase()}!`, 2600), 4200);
  }

  // every frame, from the track (so pausing the room pauses the race)
  function tick(dt) {
    if (!el) return;
    if (inCasino()) {
      const now = inside();
      if (now && !wasInside) greet();
      wasInside = now;
    }
    if (watchT > 0 && (watchT -= dt) <= 0 && phase === 'done') track.watch = false;
    // eyes up on the race: the chalkboard (and the slab it's chalked on) is whipped away, out of your way.
    // (room3d.js puts the slab back after every frame it draws; this is before the next one)
    const up = eyesUp();
    if (up !== el.classList.contains('gt-racing')) el.classList.toggle('gt-racing', up);
    const board = up && view3d?.pins?.find((p) => p.sel === '.gt-board');
    if (board?.body) board.body.visible = false;
    if (phase === 'race') tote();
    setBale();
    if (phase === 'bet' && room) {
      const b = $('.gt-go');
      if (b && b.textContent !== startText()) b.textContent = startText();
    }
    if (phase !== 'race') return;
    if (countdown > 0) {
      countdown -= dt;
      if (countdown <= 0) (say(pick(SAY.go), 1600), banner('GO!'), track.show(race), cheerButton());
      return;
    }
    acc += dt;
    while (acc >= DT && !race.over) {
      acc -= DT;
      stepRace(race, rng, shared ? 'cheer' : null); // online, the pep talks are cheered by the bot
    }
    track.show(race);
    // the commentator catches up on what happened
    for (; heard < race.events.length; heard++) {
      const e = race.events[heard];
      if (e.type === 'cheer') {
        if (shared || Math.random() < 0.35) say(shared ? `${field[e.i].owner ? `${field[e.i].owner}'s pep talk kicks in!` : ''} ${line('cheer', e.i)}` : line('cheer', e.i), 1800);
        continue;
      }
      say(line(e.type, e.i, e.j));
      track.cheer = 1.5;
      if (e.type === 'hay') {
        acted('hay', { line: 'Straight past the ribbon', from: onGoat(e.i) });
        const at = track.over(e.i, 1.5);
        if (at) props?.pop('haybale', { at: at.clone().add({ x: 0.9, y: 0.2, z: 0 }), from: at, size: 0.55, secs: 2.2 });
        [523, 659, 784, 1047].forEach((f, i) => sound.blip(f, 0.12, 'triangle', 0.08, i * 0.07));
      }
      if (e.type === 'butt') {
        track.butt(e.i, e.j);
        sound.boom?.(0.25, 0.5);
      }
      if (e.type === 'dave') track.daveAcross(e.i);
      if (e.type === 'snack' || e.type === 'ribbon') sound.blip(300, 0.08, 'square', 0.04);
    }
    const lead = race.runners.reduce((a, r, i) => (r.done === null && (a < 0 || r.x > race.runners[a].x) ? i : a), -1);
    if (lead >= 0 && lead !== leader && race.t > 2.5 && performance.now() > hush) {
      leader = lead;
      say(line('lead', lead), 1800);
    }
    if (entered && !shared) cheerButton();
    if (race.over) finish();
  }

  // just the cheer button, every frame (not the whole counter)
  function cheerButton() {
    const b = $('.gt-cheer');
    const r = race?.runners[mine()];
    if (!b || !r || shared) return; // online it's 📣 SCREAM: no count, never runs out
    const off = !(r.cheers > 0 && r.cool <= 0 && countdown <= 0);
    if (b.disabled !== off) b.disabled = off;
    const n = b.querySelector('b');
    if (n && n.textContent !== `×${r.cheers}`) n.textContent = `×${r.cheers}`;
  }

  function doCheer() {
    if (phase !== 'race' || countdown > 0) return;
    if (shared) {
      // online, screaming is just screaming: the pep talk already did the work
      track.cheer = 1;
      [880, 1175].forEach((f, i) => sound.blip(f, 0.1, 'square', 0.06, i * 0.07));
      return banner('📣 AAAAAA!', 'win');
    }
    if (!entered || !cheer(race)) return;
    cheersUsed++;
    track.cheer = 1;
    const i = mine();
    if (field[i].yell) {
      // 🐐 Stampede: it hears you twice as well
      track.stampede(i);
      if (cheersUsed === 1) {
        acted('stampede', { line: 'It heard you. Twice', from: onGoat(i) });
        say(line('stampede', i), 2200);
      }
      sound.boom?.(0.35, 0.9);
      for (let k = 0; k < 8; k++) sound.blip(70 + (k % 2) * 18, 0.09, 'sine', 0.16, 0.05 + k * 0.09); // hooves
    }
    goat.bleat(1.3);
    [880, 1175].forEach((f, i) => sound.blip(f, 0.1, 'square', 0.06, i * 0.07));
    banner('📣 GO GO GO!', 'win');
    cheerButton();
  }

  function finish() {
    phase = 'finish';
    render();
    const order = race.order;
    const rs = race.runners;
    const [a, b] = order;
    const photo = rs[a].done !== null && rs[b].done !== null && rs[b].done - rs[a].done < 0.15;
    track.snap();
    if (photo) {
      // (on its own screen the picture goes black and white; in the casino the flash is enough)
      if (!inCasino()) el.classList.add('gt-photo');
      say(pick(SAY.photo), 1800);
      banner('📸 PHOTO FINISH', '');
      sound.blip(2400, 0.05, 'square', 0.08);
    }
    // (the tickets need the board: online it may have been redrawn as the race started)
    later(() => (odds ? results(order) : oddsReady.then(() => el && phase === 'finish' && results(order))), photo ? 2200 : 900);
  }

  function results(order) {
    phase = 'done';
    watchT = 2.5;
    el.classList.remove('gt-photo');
    const winnings = odds
      ? settle(order, [...bets].map(([k, amount]) => {
          const [lane, kind] = k.split(':');
          return { lane: +lane, kind, amount, odds: odds[+lane][kind] };
        }))
      : betTotal(); // (no board to be had at all: your tickets are refunded)
    const me = mine();
    const pos = entered ? order.indexOf(me) : -1;
    const prize = entered && paid ? purse(pos) : 0;
    const back = winnings + prize;
    const s = staked();
    const net = back - s;
    if (back) adjust(back);
    say(line('win', order[0]), 3000);
    banner(`🏆 ${field[order[0]].name}`, order[0] === me ? 'win' : '');
    [523, 659, 784].forEach((f, i) => sound.blip(f, 0.2, 'triangle', 0.08, i * 0.12));
    if (s > 0) onRace?.({ net, staked: s, multiple: back / s });

    if (entered) {
      const g = goat.get();
      g.energy = clamp(g.energy - RACE_COST.energy - cheersUsed * CHEER.cost, 5);
      g.hunger = clamp(g.hunger - RACE_COST.hunger, 5);
      g.happy = clamp(g.happy + (pos === 0 ? 15 : pos <= 2 ? 5 : -5), 5);
      g.xp += raceXp(pos);
      g.buff = null;
      goat.save();
      goat.raced(pos, cheersUsed, [10, 5, 2][pos] || 1);
      emit('goat', { type: 'race', pos });
      if (pos === 0) {
        emit('goat', { type: 'win' });
        goat.bleat(1.2);
        if (gf.dating()) later(() => (gf.nudge(4), toast(`💋 ${gf.name()} kisses ${g.name}. Then you. In that order.`)), 2600);
      }
      if (dave.met() && Math.random() < 0.35) {
        const m = pos === 0 ? pick(['bro ur goat is FAMOUS. can i borrow the goat', 'i bet $20 on ur goat. i owe u nothing now right', 'the goat owes me a drink']) : pick(['i bet $20 on ur goat. ur goat owes me $20', 'tell the goat i believe in it', 'can i borrow the goat. not for racing']);
        setTimeout(() => dave.text(m), 20000);
      }
    }
    const lines = order.slice(0, 3).map((i, k) => `${['🥇', '🥈', '🥉'][k]} ${field[i].name}`).join('   ');
    const feud = shared ? rivalry(field, race, me) : '';
    if (feud) later(() => say(feud, 3500), 3100);
    // the room hears about it from whoever owns the best-placed friend's goat (that's one browser)
    const best = shared ? order.find((i) => field[i].pid !== undefined) : undefined;
    if (best !== undefined && field[best].pid === myId) online()?.tell({ game: 'derby', place: order.indexOf(best), goat: field[best].name });
    toast(`${feud ? `${feud} ` : ''}${lines}${entered ? `. Your goat: ${ORD[pos]}${prize ? ` (+${money(prize)} prize)` : ''}` : ''}. ${back ? `You get ${money(back)} back.` : s ? 'Your tickets are now confetti.' : ''}`);
    if (net > 0) {
      sound.win?.(winLevel(net, s));
      celebrate({ net, level: winLevel(net, s), origin: { x: innerWidth / 2, y: innerHeight * 0.45 } });
    }
    render();
  }

  // ---------- 🎮 input ----------
  function onClick(e) {
    const t = e.target.closest('button');
    if (!t || !el) return;
    if (t.dataset.chip) {
      chip = +t.dataset.chip;
      sound.blip(900, 0.03, 'triangle', 0.05);
      return render();
    }
    if (t.dataset.bet && phase === 'bet' && odds) {
      if (staked() + chip > getBalance()) return toast("You can't bet chips you don't have. Not even on a goat.");
      bets.set(t.dataset.bet, (bets.get(t.dataset.bet) || 0) + chip);
      sound.chip();
      return render();
    }
    const act = t.dataset.act;
    if (act === 'clear') (bets = new Map()), render();
    else if (act === 'enter') enter();
    else if (act === 'go') room ? room.phase === 'idle' && ask({}) : start();
    else if (act === 'pep') pepTalk();
    else if (act === 'cheer') doCheer();
    else if (act === 'next') next();
    else if (act === 'leave') close();
  }

  function next() {
    if (phase !== 'done') return;
    phase = 'bet';
    race = null;
    shared = false;
    paid = true;
    watchT = 0;
    track.watch = false;
    say(pick(SAY.next), 2600); // (not the last race's winner up there all evening)
    if (room) {
      bets = new Map();
      newField(); // online, you enter again for every race
    } else {
      // your goat stays entered if it still wants to (and you can afford it)
      if (entered && (refuses(goat.get()) || getBalance() < ENTRY)) {
        entered = false;
        toast(`🐐 ${goat.get().name} is done for now. Feed it, let it nap, then come back.`);
      }
      newField();
    }
    if (wanted) takeWanted(); // (the 🐐 Goat app sent you mid-race: your goat's in this one)
  }

  /** Keys at the track: Space starts / cheers / next race, Enter next race. (P is your phone; in the
   *  casino F steps you up to the counter and back, and you walk out through the archway.) */
  function key(e) {
    if (!el) return;
    if (['phone-on', 'settings-on'].some((c) => document.body.classList.contains(c)) || document.querySelector('dialog[open]')) return;
    if (e.repeat) return;
    if (e.code === 'Space') {
      e.preventDefault();
      if (phase === 'race') doCheer();
      else if (!atRail()) return;
      else if (phase === 'bet') room ? room.phase === 'idle' && ask({}) : start();
      else next();
    } else if (e.code === 'Enter' && phase === 'done' && atRail()) next();
    else if (e.code === 'Escape' && !inCasino()) {
      e.preventDefault();
      if (phase === 'bet' || phase === 'done') close();
    }
  }

  /** What the keys and the mouse do right now, for the controls card in the corner. */
  function controls() {
    if (!el) return [];
    if (!atRail()) return [['Click / F', 'step up to the bookie'], ['WASD', 'walk round the lot']];
    if (phase === 'bet') return [['Click', 'the odds: bet · a chip: how much'], ['Space', room ? 'start the countdown' : 'start the race']];
    if (phase === 'race') return [['Space', shared ? 'scream' : entered ? 'cheer your goat' : 'hold your breath'], ['Mouse', 'look around']];
    if (phase === 'done') return [['Space / Enter', 'next race']];
    return [['Mouse', 'look around']];
  }

  // ---------- 🚶 out to the lot ----------
  /** The 🐐 Goat app sent you to race your goat: it's lined up in the next field. (Last race's
   *  goats still at the finish? On to the next race. One running? It waits for the next one.) */
  function takeWanted() {
    if (!wanted?.enterGoat) return void (wanted = null);
    if (phase === 'race') return; // (next() brings it back)
    wanted = null;
    if (phase === 'done') {
      const was = entered;
      next();
      if (!room && was && !entered) return; // (it's done for now: next() told you why)
    }
    if (!goat.has() || phase !== 'bet' || entered) return;
    if (room) return void later(enter, 300); // into the room's queue
    const g = goat.get();
    const no = refuses(g);
    if (!no && getBalance() >= ENTRY) {
      entered = true;
      newField();
      goat.bleat();
    } else later(() => toast(no ? `🐐 ${g.name} is ${no} and watching from the hay bales tonight. You can still bet.` : `🐐 Entering ${g.name} costs ${money(ENTRY)} in chips.`), 500);
  }

  /** You came out to the track (or it opened round you, on its own) */
  function greet() {
    if (!el) return;
    sound.blip(330, 0.1, 'triangle', 0.08);
    takeWanted();
    const how = inCasino() ? 'Step up to the bookie (click the counter, or F), ' : '';
    if (room && !met) later(() => say("👯 It's your room's derby tonight: race your goat against your friends' goats, and bet on any of them.", 4200), 700);
    else if (!met) later(() => say(`${how}tap the odds to bet: WIN pays if it wins, PLACE if it comes 1st or 2nd. Cheer your own goat with Space!`, 4200), 700);
    met = true;
  }

  /** Where the 🐐 Goat app is sending you: { enterGoat } once you're at the track. */
  function want(opts = {}) {
    wanted = { ...opts };
    if (el && inside()) greet();
  }

  /** Build the track. In the casino that's behind the loading curtain (or as you come near the archway):
   *  it goes up a bit at a time between frames (bitByBit), stays built, and you walk in; on its own
   *  it's a screen of its own, built and opened round you there and then. */
  function open({ enterGoat = false } = {}) {
    if (el) return enterGoat && want({ enterGoat });
    el = document.createElement('div');
    el.className = 'gt-room';
    // (.gt-screen: the big moments and the commentator, floating over a derby on its own. In the casino
    // they're on the big screen across the track, painted on it, and this is just for screen readers)
    el.innerHTML = `
      <div class="gt-stage"></div>
      <div class="gt-title"><b>🏁 GOAT DERBY</b><small>Parking lot B · unsanctioned since forever</small></div>
      <div class="gt-screen"><div class="gt-banner"></div><div class="gt-say" role="status"></div></div>
      <div class="gt-board"></div>
      <div class="gt-bottom">
        <div class="gt-bar">
          <div class="bj-money"><span>Balance <b class="gt-bal"></b></span><span>Bet <b class="gt-bet"></b></span></div>
          <div class="gt-chips"></div>
          <div class="gt-actions"></div>
        </div>
      </div>`;
    el.addEventListener('click', onClick);
    phase = 'bet';
    entered = false;
    shared = false;
    paid = true;
    race = null;
    ready = false;
    lining = false;
    if (enterGoat) wanted = { enterGoat };
    drawField();
    reprice(); // (the bookie gets going on the odds while the lot goes up)
    // (just the bare room, now: it's made in the casino's hands, world.js buildIn)
    const t = (track = new DerbyTrack($('.gt-stage')));
    t.onTick = tick;
    t.controls = controls; // (the controls card in the corner reads this)
    t.guestSeat = () => null; // 👯 the rail has room for everybody: a friend at it doesn't take your spot (others3d.js)
    const it = t.build(() => ((stale = false), field));
    if (!inCasino()) {
      // on its own: a screen over everything, opened round you (all of it, now: you asked for it)
      document.body.appendChild(el);
      document.body.classList.add('in-derby');
      while (!it.next().done);
      return built();
    }
    // Behind the curtain it goes up as fast as it can without holding anybody up, and it's opened with
    // everybody in it. Curtain's up already? It opens as soon as there's a track with goats on it, and
    // the crowd's let in when they're ready (goat3d.js people())
    let standing = false; // the place and the goats are there
    let rush = false; // the curtain's only waiting for us now
    let up;
    const wait = new Promise((res) => (up = res));
    t.goingUp = () => ((rush = true), wait);
    const enough = () => {
      if (!standing || t.opened || behindCurtain()) return;
      t.opened = true;
      built();
    };
    bitByBit(
      it,
      () => track === t && !!el,
      () => {
        standing = true;
        if (!t.opened) (t.opened = true), built();
        t.goingUp = null;
        up();
      },
      {
        hurry: () => (behindCurtain() ? (rush ? 16 : 9) : t.wing?.bound || t.wing?.inside ? 6 : 0),
        said: (v) => (v === OPEN && (standing = true), enough()),
      }
    );
  }

  /** The lot's all there: its consoles, its walls, its sums, and it's in the casino. */
  function built() {
    ready = true;
    if (stale) track.reset(field);
    view3d = immerse(track, el, {
      // 🚶 walk round the lot between races. To bet you step up to the bookie's counter (click it, or
      // F) and stand there; the race keeps you at the rail till the photo's in, F again steps you back
      walk: {
        floor: 0,
        eye: track.eye,
        speed: 1.5,
        run: 3.2,
        back: 1.4,
        bounds: { rect: [-1, -5.45, 23, 0] }, // (on its own: this side of the rail)
        colliders: DERBY.colliders,
        seat: { at: DERBY.spot, stand: true, label: '🏁 <b>Step up to the bookie</b>', busy: '🏁 The race is on! Stay and scream.' },
      },
      canWalk: () => phase === 'bet' || phase === 'done',
      onExit: () => close(),
      // F twice mid-race: you step back from the rail, and the goats run on without you (your tickets still count)
      quit: () => {},
      quitSay: 'the goats run on without you',
      state: () => `${phase}|${race ? Math.floor(race.t * 2) : 0}`,
      // all down on the counter, below where you look at the track (the odds propped up past your chips):
      // nothing of it in the way of the goats, or of the casino's own bars and cards round the edge of
      // your view. (The big screen's no console: it's painted, derbylot3d.js BigScreen)
      panels: [
        { sel: '.gt-board', at: DERBY.board, world: true, width: 0.54, px: 330, tilt: 1.05, seated: true, stand: false, glow: 0xb8f07a },
        { sel: '.gt-bottom', at: DERBY.bar, world: true, width: 0.74, px: 640, tilt: 1.05, seated: true, stand: false, glow: 0xb8f07a },
      ],
    });
    render();
    if (inCasino()) {
      say(pick(SAY.intro)); // (something on the big screen before anybody's out there)
      // (in the room's own clothes before it's in the page: no flash of a screen over the casino)
      document.body.appendChild(el);
      if (!held) track.resume(); // drawn from now on (its shaders compiled first: world.js warm())
    }
    requestAnimationFrame(() => el?.classList.add('on'));
    if (!inCasino()) {
      // on its own: a screen over everything, opened round you
      track.resume();
      onOpen?.();
      greet();
    }
  }

  /** You walked out through the archway: online, your goat leaves the queue with you. */
  function leave() {
    if (el && room && entered && phase === 'bet') ask({ leave: true });
  }

  function close(force = false) {
    if (!el || (busy() && !force)) return;
    if (room && entered && phase === 'bet') ask({ leave: true }); // walking off takes your goat out of the queue
    const dying = el;
    const t = track;
    const own = !inCasino();
    el = null;
    track = null; // (and a lot still going up stops going up: bitByBit)
    ready = false;
    lining = false;
    bale?.();
    bale = props = null;
    baleOn = -1;
    view3d?.dispose();
    view3d = null;
    oddsJob++; // (whatever the bookie's still working on, nobody's waiting for it)
    phase = 'bet';
    race = null;
    bets = new Map();
    entered = false;
    wanted = null;
    wasInside = false;
    timers.forEach(clearTimeout);
    timers = [];
    dying.classList.remove('on');
    setTimeout(() => {
      t?.dispose();
      dying.remove();
      document.body.classList.remove('in-derby');
      if (own) onClose?.();
    }, 350);
  }

  // 🧪 from the console (main.js hangs it on casino.derby): .field, .odds, .race; and with your goat in a
  // race, .lead() puts it in front, just before the ribbon somebody's bound to stop and eat. .screen:
  // what's on the big screen
  const test = {
    get field() {
      return field.map((r) => ({ ...r }));
    },
    get odds() {
      return odds;
    },
    get race() {
      return race;
    },
    get screen() {
      return track && { ...track.screen.on };
    },
    lead() {
      const r = race?.runners[mine()];
      if (!r || shared || phase !== 'race') return 'enter your goat and start a race of your own first';
      for (const o of race.runners) o.x = Math.min(o.x, TRACK - 12);
      r.x = TRACK - 9;
      race.ribbon = true;
      return `${r.name} is in front`;
    },
  };

  return {
    test,
    open,
    close,
    key,
    want,
    leave,
    isOpen: () => !!el,
    /** mid-race (or the results are coming in): you can't leave yet */
    busy,
    refresh: render,
    showBalance,
    sync,
    /** the room's queue, for the 🐐 Goat app: { phase, left, entrants } (null: not in a room) */
    queue: () => room && { phase: room.phase, left: left(), entrants: room.entrants },
    // (a lot that's still going up stays paused till it's done, then does what it was last told)
    pause: () => ((held = true), ready && track?.pause()),
    resume: () => ((held = false), ready && track?.resume()),
  };
}
