// 📢 HAPPENINGS: the casino comes alive around the roulette table. Every 4–8 minutes at the table
// (when nothing else is going on) the PA goes ding-dong and something happens: a fire drill, a
// celebrity, a blackout, happy hour, a high roller's tower of chips falling over, or a pigeon.
// It all happens in the hall, at your table (happenings3d.js builds what you see): you answer by
// doing things, not by pressing buttons on a card. The free money is capped at ~$200 a happening.
// (No three.js up here: scripts/check-happenings.mjs runs the maths below in node.)

import { emit, on } from './events.js';

// ---------- 🎲 what can happen ----------
export const HAPPENINGS = [
  { id: 'fire', emoji: '🔥', title: 'Fire drill', weight: 3, say: 'This is a fire drill. Please make your way calmly to the nearest exit. Calmly. CALMLY.' },
  { id: 'dj', emoji: '⭐', title: 'Celebrity sighting', weight: 3, say: 'Please give a warm, but not too warm, welcome to… DJ MILD SAUCE!' },
  { id: 'blackout', emoji: '💡', title: 'Blackout', weight: 2, say: 'We are having a small power situation. Please do not pick anything up off the floor.' },
  { id: 'happy', emoji: '🍹', title: 'Happy hour', weight: 3, say: "It's happy hour! Every drink is half price for the next 60 seconds. Starting… now." },
  { id: 'stack', emoji: '💰', title: "Someone else's stack", weight: 2, say: 'Would the owner of a very tall stack of chips please… oh. Oh no.' },
  { id: 'pigeon', emoji: '🐦', title: 'Pigeon', weight: 2, say: 'A pigeon has entered the building. Please do not feed, tip or bet against the pigeon.' },
];
export const EVERY = [240, 480]; // seconds at the table between happenings
export const CAP = 200; // the most free money one happening hands out
export const FEE = 25; // security's "handling fee"
export const GREEDY = 5; // grab more chips than this and security walks over

/** A weighted pick, never the same as last time. */
export function pickHappening(prev, rnd = Math.random) {
  const pool = HAPPENINGS.filter((h) => h.id !== prev);
  let r = rnd() * pool.reduce((s, h) => s + h.weight, 0);
  return pool.find((h) => (r -= h.weight) < 0) ?? pool[pool.length - 1];
}
/** Seconds at the table until the next one. */
export const nextDelay = (rnd = Math.random) => EVERY[0] + Math.floor(rnd() * (EVERY[1] - EVERY[0] + 1));
/** One chip off the floor, worth $lo–hi, but never past the happening's cap. */
export const dropValue = (total, lo, hi, cap = CAP, rnd = Math.random) =>
  Math.max(0, Math.min(cap - total, lo + Math.floor(rnd() * (hi - lo + 1))));
/** Got greedy? Security takes back everything you grabbed, plus the fee. */
export const securityBill = (grabbed, total) => (grabbed > GREEDY ? total + FEE : 0);

// ---------- ⭐ DJ Mild Sauce's spots, and what he says about them ----------
const DJ_SPOTS = [
  ['red', 'RED', 'Red. Like my sauce. Medium-mild.'],
  ['black', 'BLACK', 'Black. Like my sunglasses. Indoors.'],
  ['odd', 'ODD', 'Odd. Like my last set.'],
  ['n0', '0', 'Zero. Same as my hot takes.'],
  ['n7', '7', 'Seven. The mildest number.'],
  ['n17', '17', "Seventeen. That's my age in DJ years."],
];
const pick = (a) => a[(Math.random() * a.length) | 0];
const money = (n) => '$' + n.toLocaleString('en-US');
const ANSWER_S = 30; // a happening you ignore goes away by itself

/**
 * @param hall         what you see (happenings3d.js): the people, the chips, the board, the lights
 * @param you          the first-person controller (did you walk off? that's evacuating)
 * @param spinning()   the ball's rolling (you stayed through the fire drill)
 * @param isIdle(ignorePhone)  nothing else is going on at the roulette table
 * @param give(amount, from) / take(amount, to)  chips to and from your rack (from / to: a point in the hall)
 * @param bet(key)     your selected chip on a spot (false if it couldn't)
 * @param hits(key, n) whether that spot wins when the ball lands on n
 * @param openPhone(app)
 * @param often()      how much faster the clock runs right now (🌪️ Wild Night: 2)
 */
export function createHappenings({ hall, you, spinning, sound, toast, booze, isIdle, getBalance, give, take, bet, hits, openPhone, openDrinks, often = () => 1 }) {
  const board = hall.board;
  let left = nextDelay(); // seconds at the table until the next one
  let last = null;
  let busy = null; // the happening that's on right now
  let stay = 0; // 🔥 roulette spins left at ×2 XP
  let dj = null; // ⭐ the spot you copied, until the next spin
  let mark = null; // ⭐ his chip on the felt
  let pigeon = false; // 🐦 sitting on the wheel
  let happyUntil = 0; // 🍹

  const coo = () => {
    sound.blip(340, 0.16, 'sine', 0.09);
    sound.blip(270, 0.28, 'sine', 0.08, 0.14);
  };
  function done(choice) {
    emit('happening', { type: busy, choice });
    busy = null;
    document.body.classList.remove('happening-on');
    board.hide('hp');
  }
  /** What you can do about it: after the PA's said its bit, and along the board's ticker. */
  function hint(text) {
    setTimeout(() => toast(text), 1600);
    setTimeout(() => board.say(text.toUpperCase(), 16000, '#7fe3ff'), 9000);
  }
  /** Ignore it for 30 s and it goes away by itself ('ignored'). Returns answer(choice, …), once. */
  function answers(then) {
    let over = false;
    const timer = setTimeout(() => answer('ignored'), ANSWER_S * 1000);
    function answer(...a) {
      if (over) return;
      over = true;
      clearTimeout(timer);
      if (a[0] !== 'ignored') sound.blip(900, 0.05, 'triangle', 0.08);
      then(...a);
    }
    return answer;
  }

  // ---------- 🔥 fire drill: the hall goes red. Walk away, keep spinning, or take the chips ----------
  function fire(h) {
    hall.alarm(true);
    for (let i = 0; i < 10; i++) sound.blip(i % 2 ? 740 : 988, 0.2, 'square', 0.04, i * 0.25);
    board.show('hp', { top: '🔥 FIRE DRILL 🔥', big: 'PLEASE EVACUATE', sub: '🚪 walk away · 🎡 spin to stay · 🤏 those chips…', color: '#ff4d3d', bg: '#1a0302', flash: true }, 4);
    hint("🔥 Everyone's heading for the exits. 🚪 Walk away to evacuate · 🎡 spin to stay (×2 XP for 3 spins) · 🤏 or click the glowing pile of chips somebody left by the wheel.");
    const from = you.pos.clone();
    const watch = setInterval(() => {
      if (you.pos.distanceTo(from) > 22) answer('evacuate');
      else if (spinning()) answer('stay');
    }, 250);
    const siren = setInterval(() => {
      for (let i = 0; i < 4; i++) sound.blip(i % 2 ? 740 : 988, 0.2, 'square', 0.025, i * 0.25);
    }, 4000);
    hall.showPile((at) => answer('pocket', at));
    const answer = answers((choice, at) => {
      clearInterval(watch);
      clearInterval(siren);
      hall.alarm(false);
      hall.hidePile();
      if (choice === 'evacuate') toast('🚪 You file out calmly. It was a drill. You file back in. Thrilling.');
      if (choice === 'stay') {
        stay = 3;
        if (Math.random() < 0.3) {
          booze.sober(2);
          toast('💦 The sprinklers go off. You are soaked, and a little more sober. Still ×2 XP for 3 spins.');
        } else toast('🎡 Just you, the wheel and the alarm. ×2 XP for your next 3 spins.');
      }
      if (choice === 'pocket') {
        const amount = 50 + Math.floor(Math.random() * 101);
        give(amount, at);
        toast(`🤏 +${money(amount)}. Nobody saw. …👵 Grandma saw that. She's not angry, just disappointed.`);
      }
      if (choice === 'ignored') toast('🔥 The alarm stops. Nobody evacuated. Nobody ever does.');
      done(choice);
    });
  }

  // ---------- ⭐ DJ Mild Sauce climbs on the table and puts a chip down ----------
  function celebrity(h) {
    const [key, label, line] = pick(DJ_SPOTS);
    board.show('hp', { top: '⭐ CELEBRITY SIGHTING ⭐', big: 'DJ MILD SAUCE', sub: `on ${label}: "${line}"`, color: '#ffd23f', bg: '#100a00' }, 4);
    let unselfie = null;
    const guy = hall.person('dj', hall.spots.dj, () => {
      sound.chip();
      mark?.remove();
      mark = hall.djMark(key, () => answer('copy'));
      toast(`⭐ DJ Mild Sauce drops a chip on ${label}. "${line}" 🪙 Click his ⭐ chip to copy it (×2 XP if ${label} hits) · 🤳 click him for a selfie.`);
      unselfie = hall.selfie(guy, () => answer('selfie'));
    });
    const answer = answers((choice) => {
      unselfie?.();
      mark?.done();
      if (choice === 'copy' && bet(key)) {
        dj = key;
        toast(`⭐ You put a chip on ${label} too. DJ Mild Sauce nods. Mildly.`);
      }
      if (choice === 'selfie') {
        toast('🤳 DJ Mild Sauce: "Get my good side. They\'re both pretty mild."');
        setTimeout(() => openPhone('camera'), 700);
      }
      guy.wave = true;
      setTimeout(() => guy.leave(), choice === 'selfie' ? 6000 : 2000);
      done(choice);
    });
  }

  // ---------- 💡 blackout: chips glowing on the carpet ----------
  function blackout() {
    hall.lights(true);
    sound.blip(110, 0.5, 'sawtooth', 0.07);
    board.show('hp', { top: '💡 A SMALL POWER SITUATION', big: 'BLACKOUT', sub: 'please do not pick anything up off the floor', color: '#8fb8ff', bg: '#01020a' }, 4);
    setTimeout(() => toast('💡 The lights go out. Chips are glowing all over your table, and on the carpet round you. Nobody can see you.'), 1400);
    let total = 0;
    hall.scatter((at) => {
      const v = dropValue(total, 5, 25, 150);
      total += v;
      if (v) give(v, at);
      sound.blip(1300, 0.05, 'triangle', 0.06);
      if (total >= 150) end();
    });
    const timer = setTimeout(end, 12000);
    let over = false;
    function end() {
      if (over) return;
      over = true;
      clearTimeout(timer);
      hall.lights(false);
      hall.unscatter();
      sound.blip(660, 0.15, 'triangle', 0.08);
      toast(total ? `💡 The lights are back. You "found" ${money(total)} on the floor. Finders keepers.` : '💡 The lights are back. You just stood there in the dark. Respect.');
      done(total ? 'pocketed' : 'sat');
    }
  }

  // ---------- 🍹 happy hour: half price, counting down on the board ----------
  function happyHour() {
    happyUntil = Date.now() + 60000;
    let ordered = false;
    board.clickable({
      label: '🍹 <b>Happy hour</b> · click for the drinks menu',
      use: () => {
        ordered = true;
        openDrinks?.();
      },
    });
    hint('🍹 Happy hour! Every drink is half price for 60 seconds. Click the board by the wheel for the drinks menu.');
    const tick = () => {
      const s = Math.ceil((happyUntil - Date.now()) / 1000);
      if (s > 0) return void board.show('hp', { top: '🍹 HAPPY HOUR 🍹', big: `HALF PRICE ${(s / 60) | 0}:${String(s % 60).padStart(2, '0')}`, sub: 'every drink · click this board for the menu', color: '#ff5fa2', bg: '#14020c' }, 4);
      clearInterval(timer);
      board.clickable(null);
      happyUntil = 0;
      toast('🍹 Happy hour is over. Prices are back to "Vegas".');
      done(ordered ? 'menu' : 'missed');
    };
    const timer = setInterval(tick, 250);
    tick();
  }

  // ---------- 💰 someone else's stack: his tower falls over, and the chips roll past you ----------
  function stack() {
    board.show('hp', { top: "💰 SOMEBODY ELSE'S STACK", big: 'OH NO', sub: 'it was a very tall stack of chips', color: '#ffd23f', bg: '#0c0800' }, 4);
    hall.towerUp();
    let grabbed = 0;
    let total = 0;
    const owner = hall.person('roller', hall.spots.roller, () => {
      // he leans on it. of course he leans on it
      setTimeout(() => {
        sound.boom(0.3);
        for (let i = 0; i < 12; i++) sound.blip(1100 + Math.random() * 700, 0.05, 'triangle', 0.08, 0.1 + i * 0.06);
        hall.towerDown((at) => {
          grabbed++;
          const v = dropValue(total, 5, 20);
          total += v;
          if (v) give(v, at);
        });
        toast("💰 TIMBER. 14 of the high roller's chips are rolling past you across the felt. Click to grab them. Or don't. Security's around.");
      }, 500);
      setTimeout(settle, 6500);
    });
    function settle() {
      owner.leave();
      const bill = securityBill(grabbed, total);
      if (!bill) {
        toast(grabbed ? `💰 You pocketed ${grabbed} chip${grabbed > 1 ? 's' : ''} (${money(total)}). The high roller didn't notice. Probably.` : '💰 You watched them roll by. Honest. Boring, but honest.');
        return done(grabbed ? 'pocketed' : 'honest');
      }
      toast(`🕴️ Security: "Those aren't yours, champ." All ${money(total)} goes back, plus a ${money(FEE)} handling fee.`);
      const guard = hall.person('guard', hall.spots.guard, () => {
        // if the ball is rolling, he waits for it
        const collect = () => {
          const amount = Math.min(getBalance(), bill);
          if (amount > 0 && !take(amount, guard.chest())) return setTimeout(collect, 1000);
          setTimeout(() => guard.leave(), 1500);
        };
        setTimeout(collect, 600);
      });
      done('caught');
    }
  }

  // ---------- 🐦 the pigeon: it lands on the wheel ----------
  function pigeonLands() {
    pigeon = true;
    hall.pigeonLand(() => flyOff('shoo'));
    setTimeout(coo, 1700);
    board.show('hp', { top: '🐦 A PIGEON HAS ENTERED THE BUILDING', big: 'DO NOT FEED', sub: 'do not tip or bet against the pigeon', color: '#c9d3e6', bg: '#04060a' }, 4);
    hint('🐦 A pigeon has landed on the wheel. Click it to shoo it. Or leave it, and it rides the next spin.');
  }
  function flyOff(choice) {
    if (!pigeon) return;
    pigeon = false;
    hall.pigeonAway();
    for (let i = 0; i < 4; i++) sound.blip(1300, 0.04, 'triangle', 0.05, i * 0.07); // flap flap
    toast(choice === 'shoo' ? '🐦 Shoo! The pigeon leaves, deeply offended.' : '🐦 The pigeon rode the whole spin, then left without tipping.');
    done(choice);
  }

  // ---------- ⏱️ the PA, and the clock ----------
  const RUN = { fire, dj: celebrity, blackout, happy: happyHour, stack, pigeon: pigeonLands };
  function start(h) {
    busy = last = h.id;
    left = nextDelay();
    document.body.classList.add('happening-on'); // (the game show's producers wait for it)
    sound.blip(659, 0.7, 'sine', 0.14); // ding…
    sound.blip(523, 1.1, 'sine', 0.14, 0.45); // …dong
    toast(`📢 Ding-dong. Attention, guests… ${h.say}`);
    board.say(`📢 DING-DONG · ATTENTION, GUESTS · ${h.say.toUpperCase()}`, 9000);
    board.show('hp', { top: '📢 DING-DONG · ATTENTION, GUESTS', big: `${h.emoji} ${h.title.toUpperCase()}`, sub: '', color: '#ffb347' }, 4);
    setTimeout(() => RUN[h.id](h), 1200);
  }
  // only time spent at a quiet roulette table counts
  setInterval(() => {
    if (busy || document.hidden || !isIdle(true)) return;
    if ((left -= often()) <= 0 && isIdle()) start(pickHappening(last));
  }, 1000);

  on('spin', (e) => {
    if (e.game !== 'roulette') return;
    stay = Math.max(0, stay - 1);
    if (dj && hits(dj, e.n)) setTimeout(() => toast('⭐ DJ Mild Sauce: "Told you. Mildly." ×2 XP'), 2400);
    dj = null;
    mark?.remove();
    mark = null;
    if (pigeon) setTimeout(() => flyOff('ride'), 1800);
  });

  (window.casino ??= {}).happening = (id) => {
    if (busy) return `Busy with ${busy}. One thing at a time.`;
    const h = HAPPENINGS.find((x) => x.id === id) || pickHappening(last);
    start(h);
    return h.id;
  };

  window.casino.happening.next = () => Math.ceil(Math.max(0, left) / often()); // quiet seconds at the table till then

  return {
    /** ×2 XP while you stay through a fire drill, and ×2 if DJ Mild Sauce's spot (that you copied) hits */
    xpMult: (n) => (stay > 0 ? 2 : 1) * (dj && hits(dj, n) ? 2 : 1),
    /** 🍹 half off during happy hour */
    discount: () => (Date.now() < happyUntil ? 0.5 : 0),
    /** the ball clacked off a diamond: a pigeon on the wheel takes the ride */
    clack() {
      if (!pigeon) return;
      hall.pigeonRide();
      coo();
    },
  };
}
