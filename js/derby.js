// 🏁 THE GOAT DERBY: a dirt track somebody dug in the parking lot behind the casino. Six goats, six
// lanes, a betting board, and a commentator who has seen things. Bet chips on any goat to WIN or
// PLACE (top two), or enter your own goat (📱 → 🐐 Goat) and bet on it too. Then it's ~15–20 seconds
// of bobbing goats, snack breaks, headbutts, Dave, and the finish ribbon getting eaten. CHEER your
// goat (Space, or the button) for a burst of speed: it costs Energy, and a cooldown.
// The race and the odds are worked out in goat-math.js (the board always keeps a house edge).
// 👯 In a room online, it's the ROOM's derby: friends queue their own goats (computer goats fill the
// other lanes), the room server picks the lanes, the start and a seed, and every browser runs the
// identical race from it. Cheering can't be shared live, so online it's a 🗣️ pep talk before the start.

import { DerbyTrack, WEAR } from './goat3d.js';
import { celebrate, winLevel, fxActive } from './fx.js';
import { emit } from './events.js';
import { makeField, goatRunner, newRace, stepRace, cheer, board, settle, refuses, purse, raceXp, seeded, roomField, roomRace, cleanName, DT, ENTRY, CHEER, RACE_COST, LANES, COATS, clamp } from './goat-math.js';

const money = (n) => '$' + Math.round(n).toLocaleString('en-US');
const pick = (a) => a[(Math.random() * a.length) | 0];
const CHIPS = [5, 25, 100, 500];
const ORD = ['1st', '2nd', '3rd', '4th', '5th', '6th'];
const RACE_WEAR = ['party', 'shades', 'bell', 'tophat', null, null, null, null];
const RACE_MS = 30000; // raceMs in server/rooms.mjs: how long the room gives a race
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
  win: ['{a} WINS IT!', "IT'S {a}! WHAT A GOAT!", '{a} by a beard!'],
  photo: ['PHOTO FINISH! Get the camera! Somebody get Kevin with the camera!'],
};

/**
 * @param goat  the goat app (goat.js): get(), save(), raced(), bleat(), has()
 * @param onRace({ net, staked, multiple })  a race is over (XP, challenges, the loyalty card)
 * @param onOpen / onClose  only one 3D room renders at a time
 */
export function createDerby({ sound, toast, getBalance, adjust, goat, gf, dave, online, onOpen, onClose, onRace }) {
  let el = null;
  let track = null;
  let phase = 'bet'; // bet | race | finish (the photo) | done
  let field = [];
  let odds = null; // [{ win, place }] once the bookie is done
  let bets = new Map(); // 'lane:win' | 'lane:place' → chips
  let chip = 25;
  let entered = false; // your goat is in the field
  let race = null;
  let acc = 0;
  let heard = 0; // events the commentator has already shouted about
  let leader = -1;
  let countdown = 0;
  let cheersUsed = 0;
  let timers = [];
  let met = false;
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
  const staked = () => [...bets.values()].reduce((a, b) => a + b, 0) + (entered ? ENTRY : 0);
  const mine = () => field.findIndex((r) => r.you);
  const nameOf = (i) => field[i]?.name || '?';
  /** mid-race (or the photo's being developed): you can't leave yet */
  const busy = () => !!el && (phase === 'race' || phase === 'finish');

  function say(text, ms = 2600) {
    const b = $('.gt-say');
    b.textContent = text; // goat names are text, never HTML
    b.classList.add('on');
    clearTimeout(say.t);
    say.t = setTimeout(() => b.classList.remove('on'), ms);
    for (let i = 0; i < Math.min(10, text.length / 8); i++) sound.blip(200 + Math.random() * 120, 0.04, 'square', 0.02, i * 0.08);
  }
  const line = (k, a, b) => pick(SAY[k]).replaceAll('{a}', nameOf(a)).replaceAll('{b}', nameOf(b));

  function banner(text, cls = '') {
    const b = $('.gt-banner');
    b.className = `gt-banner on ${cls}`;
    b.textContent = text;
    clearTimeout(banner.t);
    banner.t = setTimeout(() => b.classList.remove('on'), 1600);
  }

  // ---------- 🐐 a new field, and the bookie's sums ----------
  const roomKey = () => JSON.stringify([room.deal, room.entrants.map((e) => [e.id, e.lane, e.name, e.speed, e.stamina, e.stub, e.hat, e.coat])]);
  // online, priced as if every friend's goat got the biggest pep talk (or none: whichever is better for the lane)
  const price = () => board(room ? field.map((r) => (r.pid !== undefined ? { ...r, cheers: CHEER.max } : r)) : field);

  function newField() {
    const old = field;
    if (room) {
      fieldKey = roomKey();
      entered = room.entrants.some((e) => e.id === myId);
      field = roomField(room.deal, room.entrants, myId);
      // a friend took a computer goat's lane: bets on that lane come back
      for (const k of [...bets.keys()]) if (old[k.split(':')[0]]?.name !== field[k.split(':')[0]].name) bets.delete(k);
    } else {
      const g = entered ? goat.get() : null;
      field = makeField(g ? { ...goatRunner(g), wear: g.wear } : null).map((r) => (r.you ? r : { ...r, wear: pick(RACE_WEAR) }));
      bets = new Map();
    }
    odds = null;
    if (track) track.reset(field);
    else track = new DerbyTrack($('.gt-stage'), field);
    track.onTick = tick;
    render();
    // let the board draw "the bookie is doing sums" first: the sums take a moment
    later(() => {
      odds = price();
      render();
    }, 60);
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
      if (el && (phase === 'bet' || phase === 'done') && room.left > RACE_MS - 3000) return go();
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

  // ---------- 🖥️ the board and the bar ----------
  function render() {
    if (!el) return;
    $('.gt-bal').textContent = money(getBalance());
    $('.gt-bet').textContent = money(staked());
    const rows = field.map((r, i) => {
      const o = odds?.[i];
      const w = bets.get(`${i}:win`) || 0;
      const p = bets.get(`${i}:place`) || 0;
      return `<div class="gt-lane${r.you ? ' you' : ''}">
        <i class="gt-sw" style="background:${r.color}">${i + 1}</i><b class="gt-who"></b>
        <button type="button" class="gt-odd" data-bet="${i}:win"${o ? '' : ' disabled'}>${o ? `×${o.win.toFixed(1)}` : '…'}${w ? `<em>${money(w)}</em>` : ''}</button>
        <button type="button" class="gt-odd" data-bet="${i}:place"${o ? '' : ' disabled'}>${o ? `×${o.place.toFixed(2)}` : '…'}${p ? `<em>${money(p)}</em>` : ''}</button>
      </div>`;
    });
    const brd = $('.gt-board');
    brd.hidden = phase !== 'bet';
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
           <button type="button" class="btn gold gt-go" data-act="go"${room ? (room.phase === 'idle' && odds ? '' : ' disabled') : staked() && odds ? '' : ' disabled'}>${room ? startText() : '🏁 START'}</button>`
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
  const left = () => Math.max(0, Math.ceil((endsAt - performance.now()) / 1000));
  const startText = () => (room.phase === 'open' ? `🏁 Off in ${left()}s` : room.phase === 'racing' ? '🏁 Race running…' : '🏁 Start the countdown');

  // ---------- 🏁 the race ----------
  function start() {
    if (phase !== 'bet' || !odds || fxActive()) return;
    const s = staked();
    if (!s) return toast('🏁 Bet on a goat, or enter your own. The goats do not run for free. Well, they do. You do not watch for free.');
    if (s > getBalance()) return toast("You can't bet chips you don't have. Not even on a goat.");
    if (entered && refuses(goat.get())) return toast(`😤 ${goat.get().name} has changed its mind. Scratch it, or sort it out.`);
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
      odds = null;
      track.reset(field);
    }
    odds ??= price();
    if (staked() > getBalance()) bets = new Map(); // can't cover the bets: just the goat runs
    adjust(-Math.min(staked(), getBalance()));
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
    render();
    say(pick(SAY.intro), 1800);
    [0, 0.6, 1.2].forEach((t, i) => sound.blip(i < 2 ? 660 : 1320, i < 2 ? 0.12 : 0.4, 'square', 0.06, t)); // beep, beep, BEEEP
    if (entered && gf.dating()) later(() => say(`Spotted in the stands: ${gf.name()} ${gf.emoji()}, with a sign that says GO ${field[mine()].name.toUpperCase()}!`, 2600), 4200);
  }

  // every frame, from the track (so pausing the room pauses the race)
  function tick(dt) {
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
      if (e.type === 'butt') (track.butt(e.i, e.j), sound.boom?.(0.25, 0.5));
      if (e.type === 'dave') track.daveAcross(e.i);
      if (e.type === 'snack' || e.type === 'ribbon') sound.blip(300, 0.08, 'square', 0.04);
    }
    const lead = race.runners.reduce((a, r, i) => (r.done === null && (a < 0 || r.x > race.runners[a].x) ? i : a), -1);
    if (lead >= 0 && lead !== leader && race.t > 2.5) {
      leader = lead;
      if (!$('.gt-say').classList.contains('on')) say(line('lead', lead), 1800);
    }
    if (entered && !shared) cheerButton();
    if (race.over) finish();
  }

  // just the cheer button, every frame (not the whole bar)
  function cheerButton() {
    const b = $('.gt-cheer');
    const r = race?.runners[mine()];
    if (!b || !r || shared) return; // online it's 📣 SCREAM: no count, never runs out
    const off = !(r.cheers > 0 && r.cool <= 0 && countdown <= 0);
    if (b.disabled !== off) b.disabled = off;
    const n = b.querySelector('b');
    if (n.textContent !== `×${r.cheers}`) n.textContent = `×${r.cheers}`;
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
      el.classList.add('gt-photo');
      say(pick(SAY.photo), 1800);
      banner('📸 PHOTO FINISH', '');
      sound.blip(2400, 0.05, 'square', 0.08);
    }
    later(() => results(order), photo ? 2200 : 900);
  }

  function results(order) {
    phase = 'done';
    el.classList.remove('gt-photo');
    const winnings = settle(order, [...bets].map(([k, amount]) => {
      const [lane, kind] = k.split(':');
      return { lane: +lane, kind, amount, odds: odds[+lane][kind] };
    }));
    const me = mine();
    const pos = entered ? order.indexOf(me) : -1;
    const prize = entered ? purse(pos) : 0;
    const back = winnings + prize;
    const s = staked();
    const net = back - s;
    if (back) adjust(back);
    say(line('win', order[0]), 3000);
    banner(`🏆 ${field[order[0]].name}`, order[0] === me ? 'win' : '');
    [523, 659, 784].forEach((f, i) => sound.blip(f, 0.2, 'triangle', 0.08, i * 0.12));
    onRace?.({ net, staked: s, multiple: back / s });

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
    toast(`${feud ? `${feud} ` : ''}${lines}${entered ? `. Your goat: ${ORD[pos]}${prize ? ` (+${money(prize)} prize)` : ''}` : ''}. ${back ? `You get ${money(back)} back.` : 'Your tickets are now confetti.'}`);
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
    if (room) {
      bets = new Map();
      return newField(); // online, you enter again for every race
    }
    // your goat stays entered if it still wants to (and you can afford it)
    if (entered && (refuses(goat.get()) || getBalance() < ENTRY)) {
      entered = false;
      toast(`🐐 ${goat.get().name} is done for now. Feed it, let it nap, then come back.`);
    }
    newField();
  }

  /** Keys at the track: Space starts / cheers, Enter next race, Esc leaves. (P is your phone.) */
  function key(e) {
    if (!el) return;
    if (['phone-on', 'settings-on'].some((c) => document.body.classList.contains(c)) || document.querySelector('dialog[open]')) return;
    if (e.repeat) return;
    if (e.code === 'Space') {
      e.preventDefault();
      if (phase === 'race') doCheer();
      else if (phase === 'bet') room ? room.phase === 'idle' && ask({}) : start();
      else next();
    } else if (e.code === 'Enter' && phase === 'done') next();
    else if (e.code === 'Escape') {
      e.preventDefault();
      if (phase === 'bet' || phase === 'done') close();
    }
  }

  // ---------- 🚪 out the back door ----------
  function fitTop() {
    if (el) el.style.top = `${Math.max(0, document.querySelector('.topbar')?.getBoundingClientRect().bottom || 0)}px`;
  }

  function open({ enterGoat = false } = {}) {
    if (el) return;
    el = document.createElement('div');
    el.className = 'gt-room';
    el.innerHTML = `
      <div class="gt-stage"></div>
      <div class="gt-title"><b>🏁 GOAT DERBY</b><small>Parking lot B · unsanctioned since forever</small></div>
      <div class="gt-say" role="status"></div>
      <div class="gt-banner"></div>
      <div class="gt-board"></div>
      <div class="gt-bottom">
        <div class="gt-bar">
          <div class="bj-money"><span>Balance <b class="gt-bal"></b></span><span>Bet <b class="gt-bet"></b></span></div>
          <div class="gt-chips"></div>
          <div class="gt-actions"></div>
        </div>
      </div>`;
    document.body.appendChild(el);
    document.body.classList.add('in-derby');
    fitTop();
    addEventListener('resize', fitTop);
    el.addEventListener('click', onClick);
    onOpen?.();
    phase = 'bet';
    entered = false;
    shared = false;
    if (enterGoat && goat.has() && room) later(enter, 300); // into the room's queue
    else if (enterGoat && goat.has()) {
      const g = goat.get();
      const no = refuses(g);
      if (!no && getBalance() >= ENTRY) entered = true;
      else later(() => toast(no ? `🐐 ${g.name} is ${no} and watching from the hay bales tonight. You can still bet.` : `🐐 Entering ${g.name} costs ${money(ENTRY)} in chips.`), 500);
    }
    newField();
    requestAnimationFrame(() => el?.classList.add('on'));
    sound.blip(330, 0.1, 'triangle', 0.08);
    if (entered) goat.bleat();
    if (room && !met) later(() => say("👯 It's your room's derby tonight: race your goat against your friends' goats, and bet on any of them.", 4200), 700);
    else if (!met) later(() => say('Tap the odds to bet: WIN pays if it wins, PLACE if it comes 1st or 2nd. Cheer your own goat with Space!', 4200), 700);
    met = true;
  }

  function close(force = false) {
    if (!el || (busy() && !force)) return;
    if (room && entered && phase === 'bet') ask({ leave: true }); // walking off takes your goat out of the queue
    const dying = el;
    const t = track;
    el = null;
    track = null;
    phase = 'bet';
    race = null;
    bets = new Map();
    entered = false;
    timers.forEach(clearTimeout);
    timers = [];
    removeEventListener('resize', fitTop);
    dying.classList.remove('on');
    setTimeout(() => {
      t?.dispose();
      dying.remove();
      document.body.classList.remove('in-derby');
      onClose?.();
    }, 350);
  }

  return {
    open,
    close,
    key,
    isOpen: () => !!el,
    /** mid-race (or the results are coming in): you can't leave yet */
    busy,
    refresh: render,
    sync,
    /** the room's queue, for the 🐐 Goat app: { phase, left, entrants } (null: not in a room) */
    queue: () => room && { phase: room.phase, left: left(), entrants: room.entrants },
    pause: () => track?.pause(),
    resume: () => track?.resume(),
  };
}
