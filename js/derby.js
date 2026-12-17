// 🏁 THE GOAT DERBY: a dirt track somebody dug in the parking lot behind the casino. Six goats, six
// lanes, a betting board, and a commentator who has seen things. Bet chips on any goat to WIN or
// PLACE (top two), or enter your own goat (📱 → 🐐 Goat) and bet on it too. Then it's ~15–20 seconds
// of bobbing goats, snack breaks, headbutts, Dave, and the finish ribbon getting eaten. CHEER your
// goat (Space, or the button) for a burst of speed: it costs Energy, and a cooldown.
// The race and the odds are worked out in goat-math.js (the board always keeps a house edge).

import { DerbyTrack } from './goat3d.js';
import { celebrate, winLevel, fxActive } from './fx.js';
import { emit } from './events.js';
import { makeField, goatRunner, newRace, stepRace, cheer, board, settle, refuses, purse, raceXp, DT, ENTRY, CHEER, RACE_COST, clamp } from './goat-math.js';

const money = (n) => '$' + Math.round(n).toLocaleString('en-US');
const pick = (a) => a[(Math.random() * a.length) | 0];
const CHIPS = [5, 25, 100, 500];
const ORD = ['1st', '2nd', '3rd', '4th', '5th', '6th'];
const RACE_WEAR = ['party', 'shades', 'bell', 'tophat', null, null, null, null];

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
export function createDerby({ sound, toast, getBalance, adjust, goat, gf, dave, onOpen, onClose, onRace }) {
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
  function newField() {
    const g = entered ? goat.get() : null;
    field = makeField(g ? { ...goatRunner(g), wear: g.wear } : null).map((r) => (r.you ? r : { ...r, wear: pick(RACE_WEAR) }));
    odds = null;
    bets = new Map();
    if (track) track.reset(field);
    else track = new DerbyTrack($('.gt-stage'), field);
    track.onTick = tick;
    render();
    // let the board draw "the bookie is doing sums" first: the sums take a moment
    later(() => {
      odds = board(field);
      render();
    }, 60);
  }

  function enter() {
    if (phase !== 'bet') return;
    if (entered) {
      entered = false;
      return newField();
    }
    if (!goat.has()) return toast('🐐 You need a goat first. 📱 → 🐐 Goat. Earl has plenty.');
    const g = goat.get();
    const no = refuses(g);
    if (no) return toast(no === 'asleep' ? `😴 ${g.name} is asleep. Let it finish its nap.` : no === 'tired' ? `🥱 ${g.name} is too tired to race. Nap first.` : `😤 ${g.name} refuses to race. Feed it, pet it, say sorry.`);
    if (getBalance() < ENTRY) return toast(`The entry fee is ${money(ENTRY)} in chips.`);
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
    brd.querySelectorAll('.gt-who').forEach((n, i) => (n.textContent = (field[i].you ? '🐐 ' : '') + field[i].name));
    $('.gt-chips').hidden = phase !== 'bet';
    $('.gt-chips').innerHTML = CHIPS.map((v) => `<button type="button" class="bj-chip pchip c${v}${chip === v ? ' gt-pick' : ''}" data-chip="${v}" aria-label="Bet ${money(v)} a tap">${v}</button>`).join('');
    const g = goat.has() ? goat.get() : null;
    const r = race?.runners[mine()];
    $('.gt-actions').innerHTML =
      phase === 'bet'
        ? `<button type="button" class="btn" data-act="clear"${bets.size ? '' : ' disabled'}>Clear</button>
           <button type="button" class="btn" data-act="enter">${entered ? '🐐 Scratch your goat' : `🐐 Enter your goat · ${money(ENTRY)}`}</button>
           <button type="button" class="btn gold gt-go" data-act="go"${staked() && odds ? '' : ' disabled'}>🏁 START</button>`
        : phase === 'race' && entered
        ? `<button type="button" class="btn gold gt-go gt-cheer" data-act="cheer"${r && r.cheers > 0 && r.cool <= 0 && countdown <= 0 ? '' : ' disabled'} title="Space">📣 CHEER <b>×${r?.cheers ?? 0}</b></button>`
        : phase === 'done'
        ? '<button type="button" class="btn gold gt-go" data-act="next">🏁 Next race</button><button type="button" class="btn" data-act="leave">🚪 Back inside</button>'
        : '';
    // your goat's name goes in as text
    const scratch = $('.gt-actions [data-act="enter"]');
    if (scratch && g) scratch.textContent = entered ? `🐐 Scratch ${g.name}` : `🐐 Enter ${g.name} · ${money(ENTRY)}`;
  }

  // ---------- 🏁 the race ----------
  function start() {
    if (phase !== 'bet' || !odds || fxActive()) return;
    const s = staked();
    if (!s) return toast('🏁 Bet on a goat, or enter your own. The goats do not run for free. Well, they do. You do not watch for free.');
    if (s > getBalance()) return toast("You can't bet chips you don't have. Not even on a goat.");
    if (entered && refuses(goat.get())) return toast(`😤 ${goat.get().name} has changed its mind. Scratch it, or sort it out.`);
    adjust(-s);
    phase = 'race';
    race = newRace(field);
    acc = 0;
    heard = 0;
    leader = -1;
    cheersUsed = 0;
    countdown = 1.8;
    render();
    say(pick(SAY.intro), 1800);
    [0, 0.6, 1.2].forEach((t, i) => sound.blip(i < 2 ? 660 : 1320, i < 2 ? 0.12 : 0.4, 'square', 0.06, t)); // beep, beep, BEEEP
    if (entered && gf.dating()) later(() => say(`Spotted in the stands: ${gf.name()} ${gf.emoji()}, with a sign that says GO ${field[mine()].name.toUpperCase()}!`, 2600), 4200);
  }

  // every frame, from the track (so pausing the room pauses the race)
  function tick(dt) {
    if (phase !== 'race') return;
    if (countdown > 0) {
      countdown -= dt;
      if (countdown <= 0) (say(pick(SAY.go), 1600), banner('GO!'), track.show(race), cheerButton());
      return;
    }
    acc += dt;
    while (acc >= DT && !race.over) {
      acc -= DT;
      stepRace(race);
    }
    track.show(race);
    // the commentator catches up on what happened
    for (; heard < race.events.length; heard++) {
      const e = race.events[heard];
      if (e.type === 'cheer') {
        if (Math.random() < 0.35) say(line('cheer', e.i), 1800);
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
    if (entered) cheerButton();
    if (race.over) finish();
  }

  // just the cheer button, every frame (not the whole bar)
  function cheerButton() {
    const b = $('.gt-cheer');
    const r = race?.runners[mine()];
    if (!b || !r) return;
    const off = !(r.cheers > 0 && r.cool <= 0 && countdown <= 0);
    if (b.disabled !== off) b.disabled = off;
    const n = b.querySelector('b');
    if (n.textContent !== `×${r.cheers}`) n.textContent = `×${r.cheers}`;
  }

  function doCheer() {
    if (phase !== 'race' || !entered || countdown > 0) return;
    if (!cheer(race)) return;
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
    toast(`${lines}${entered ? `. Your goat: ${ORD[pos]}${prize ? ` (+${money(prize)} prize)` : ''}` : ''}. ${back ? `You get ${money(back)} back.` : 'Your tickets are now confetti.'}`);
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
    else if (act === 'go') start();
    else if (act === 'cheer') doCheer();
    else if (act === 'next') next();
    else if (act === 'leave') close();
  }

  function next() {
    if (phase !== 'done') return;
    phase = 'bet';
    race = null;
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
      else if (phase === 'bet') start();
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
    if (enterGoat && goat.has()) {
      const g = goat.get();
      const no = refuses(g);
      if (!no && getBalance() >= ENTRY) entered = true;
      else later(() => toast(no ? `🐐 ${g.name} is ${no} and watching from the hay bales tonight. You can still bet.` : `🐐 Entering ${g.name} costs ${money(ENTRY)} in chips.`), 500);
    }
    newField();
    requestAnimationFrame(() => el?.classList.add('on'));
    sound.blip(330, 0.1, 'triangle', 0.08);
    if (entered) goat.bleat();
    if (!met) later(() => say('Tap the odds to bet: WIN pays if it wins, PLACE if it comes 1st or 2nd. Cheer your own goat with Space!', 4200), 700);
    met = true;
  }

  function close(force = false) {
    if (!el || (busy() && !force)) return;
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
    pause: () => track?.pause(),
    resume: () => track?.resume(),
  };
}
