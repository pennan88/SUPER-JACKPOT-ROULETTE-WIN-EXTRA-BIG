// 📢 HAPPENINGS: the casino comes alive around the roulette table. Every 4–8 minutes at the table
// (when nothing else is going on) the PA goes ding-dong and something happens: a fire drill, a
// celebrity, a blackout, happy hour, a high roller's tower of chips falling over, or a pigeon.
// It's all DOM overlays on the wheel's stage, and the free money is capped at ~$200 a happening.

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
const reduced = () => document.body.classList.contains('reduce-motion');

/**
 * @param stage        the wheel's stage: every happening is an overlay on it
 * @param isIdle(ignorePhone)  nothing else is going on at the roulette table
 * @param give(amount, point) / take(amount, point)  chips to and from your rack
 * @param bet(key)     your selected chip on a spot (false if it couldn't)
 * @param hits(key, n) whether that spot wins when the ball lands on n
 * @param openPhone(app)
 */
export function createHappenings({ stage, sound, toast, booze, isIdle, getBalance, give, take, bet, hits, openPhone }) {
  let left = nextDelay(); // seconds at the table until the next one
  let last = null;
  let busy = null; // the happening on screen right now
  let stay = 0; // 🔥 roulette spins left at ×2 XP
  let dj = null; // ⭐ the spot you copied, until the next spin
  let pigeon = null; // 🐦 sitting on the wheel
  let happyUntil = 0; // 🍹

  // ---------- 🧱 bits ----------
  const add = (tag, cls, html = '') => {
    const e = document.createElement(tag);
    if (tag === 'button') e.type = 'button';
    e.className = cls;
    e.innerHTML = html;
    stage.appendChild(e);
    return e;
  };
  const centre = (el) => {
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  };
  // where the chips fly home from: the tap (a keyboard "click" has no position)
  const at = (e) => (e?.clientX ? { x: e.clientX, y: e.clientY } : centre(stage));
  const coo = () => {
    sound.blip(340, 0.16, 'sine', 0.09);
    sound.blip(270, 0.28, 'sine', 0.08, 0.14);
  };

  function done(choice) {
    emit('happening', { type: busy, choice });
    busy = null;
  }

  /** A choice card. Ignore it for 30 s and it goes away by itself ('ignored'). */
  function card(h, text, choices, then) {
    const c = add('div', 'hp-card', `<b class="hp-who">${h.emoji} ${h.title}</b><p>${text}</p>
      <div class="hp-choices">${choices.map(([id, label]) => `<button type="button" class="btn" data-choice="${id}">${label}</button>`).join('')}</div>`);
    const answer = (id, e) => {
      clearTimeout(timer);
      c.remove();
      sound.blip(900, 0.05, 'triangle', 0.08);
      then(id, e);
    };
    const timer = setTimeout(() => answer('ignored'), 30000);
    c.addEventListener('click', (e) => {
      const b = e.target.closest('[data-choice]');
      if (b) answer(b.dataset.choice, e);
    });
  }

  /** A chip lying on the stage that nobody's watching. Tap it (pointerdown: it may be rolling). */
  function chip(x, y, onTap) {
    const c = add('button', `hp-chip fly-chip c${pick([5, 25, 100])}`);
    c.setAttribute('aria-label', 'A chip nobody is watching');
    c.style.left = x + '%';
    c.style.top = y + '%';
    c.addEventListener('pointerdown', (e) => {
      c.remove();
      onTap(e);
    });
    return c;
  }

  // ---------- 🔥 fire drill ----------
  function fire(h) {
    const light = add('div', 'hp-alarm');
    for (let i = 0; i < 10; i++) sound.blip(i % 2 ? 740 : 988, 0.2, 'square', 0.04, i * 0.25);
    card(h, 'Everyone is heading for the exits. Somebody left a pile of chips on the next table…', [
      ['evacuate', '🚪 Evacuate'],
      ['stay', '🎡 Stay and keep spinning <small>×2 XP for 3 spins</small>'],
      ['pocket', '🤏 Pocket the abandoned chips'],
    ], (choice, e) => {
      light.remove();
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
        give(amount, at(e));
        toast(`🤏 +${money(amount)}. Nobody saw. …👵 Grandma saw that. She's not angry, just disappointed.`);
      }
      done(choice);
    });
  }

  // ---------- ⭐ DJ Mild Sauce ----------
  function celebrity(h) {
    const [key, label, line] = pick(DJ_SPOTS);
    const guy = add('div', 'hp-sprite hp-dj', '😎<small>DJ Mild Sauce</small>');
    document.querySelector(`#board [data-key="${key}"]`)?.insertAdjacentHTML('beforeend', '<span class="hp-dj-mark" title="DJ Mild Sauce bet here">⭐</span>');
    sound.chip();
    card(h, `He drops a chip on <b>${label}</b>. "${line}"`, [
      ['copy', `🪙 Copy his bet <small>×2 XP if ${label} hits</small>`],
      ['selfie', '🤳 Ask for a selfie'],
    ], (choice) => {
      if (choice === 'copy' && bet(key)) {
        dj = key;
        toast(`⭐ You put a chip on ${label} too. DJ Mild Sauce nods. Mildly.`);
      }
      if (choice === 'selfie') {
        toast('🤳 DJ Mild Sauce: "Get my good side. They\'re both pretty mild."');
        setTimeout(() => openPhone('camera'), 700);
      }
      setTimeout(() => guy.remove(), 2000);
      done(choice);
    });
  }

  // ---------- 💡 blackout ----------
  function blackout() {
    const dim = add('div', 'hp-dim');
    sound.blip(110, 0.5, 'sawtooth', 0.07);
    let total = 0;
    const chips = Array.from({ length: 10 }, () =>
      chip(8 + Math.random() * 80, 18 + Math.random() * 62, (e) => {
        const v = dropValue(total, 5, 25, 150);
        total += v;
        give(v, at(e));
        if (total >= 150) end();
      })
    );
    const timer = setTimeout(end, 12000);
    function end() {
      if (!dim.isConnected) return;
      clearTimeout(timer);
      dim.remove();
      chips.forEach((c) => c.remove());
      sound.blip(660, 0.15, 'triangle', 0.08);
      toast(total ? `💡 The lights are back. You "found" ${money(total)} on the floor. Finders keepers.` : '💡 The lights are back. You just sat there in the dark. Respect.');
      done(total ? 'pocketed' : 'sat');
    }
  }

  // ---------- 🍹 happy hour ----------
  function happyHour() {
    happyUntil = Date.now() + 60000;
    let ordered = false;
    const pill = add('button', 'hp-happy');
    pill.addEventListener('click', () => {
      ordered = true;
      document.getElementById('drinksBtn')?.click();
    });
    const tick = () => {
      const s = Math.ceil((happyUntil - Date.now()) / 1000);
      if (s > 0) return void (pill.innerHTML = `🍹 Half-price drinks <b>${(s / 60) | 0}:${String(s % 60).padStart(2, '0')}</b>`);
      clearInterval(timer);
      pill.remove();
      happyUntil = 0;
      toast('🍹 Happy hour is over. Prices are back to "Vegas".');
      done(ordered ? 'menu' : 'missed');
    };
    const timer = setInterval(tick, 250);
    tick();
  }

  // ---------- 💰 someone else's stack ----------
  function stack() {
    sound.boom(0.3);
    for (let i = 0; i < 12; i++) sound.blip(1100 + Math.random() * 700, 0.05, 'triangle', 0.08, 0.1 + i * 0.06);
    const owner = add('div', 'hp-sprite hp-roller', '🤵<small>High roller</small>');
    const w = stage.clientWidth;
    let grabbed = 0;
    let total = 0;
    for (let i = 0; i < 14; i++) {
      const c = chip(-8, 25 + Math.random() * 55, (e) => {
        grabbed++;
        const v = dropValue(total, 5, 20);
        total += v;
        give(v, at(e));
      });
      c.animate(
        [{ transform: 'none' }, { transform: `translateX(${w + 120}px) rotate(${reduced() ? 0 : 1080}deg)` }],
        { duration: 2200 + Math.random() * 1600, delay: i * 120, easing: 'cubic-bezier(0.2, 0.6, 0.4, 1)', fill: 'both' }
      ).onfinish = () => c.remove();
    }
    setTimeout(() => {
      owner.remove();
      const bill = securityBill(grabbed, total);
      if (!bill) {
        toast(grabbed ? `💰 You pocketed ${grabbed} chip${grabbed > 1 ? 's' : ''} (${money(total)}). The high roller didn't notice. Probably.` : '💰 You watched them roll by. Honest. Boring, but honest.');
        return done(grabbed ? 'pocketed' : 'honest');
      }
      const guard = add('div', 'hp-sprite hp-guard', '🕴️<small>Security</small>');
      toast(`🕴️ Security: "Those aren't yours, champ." All ${money(total)} goes back, plus a ${money(FEE)} handling fee.`);
      // if the ball is rolling, he waits for it
      const collect = () => {
        const amount = Math.min(getBalance(), bill);
        if (amount > 0 && !take(amount, centre(guard))) return setTimeout(collect, 1000);
        setTimeout(() => guard.remove(), 1500);
      };
      setTimeout(collect, 900);
      done('caught');
    }, 4500);
  }

  // ---------- 🐦 the pigeon ----------
  function pigeonLands() {
    const p = (pigeon = add('button', 'hp-sprite hp-pigeon', '🐦'));
    p.setAttribute('aria-label', 'Shoo the pigeon');
    p.title = 'Shoo!';
    coo();
    p.addEventListener('click', () => flyOff('shoo'));
  }
  function flyOff(choice) {
    if (!pigeon) return;
    const p = pigeon;
    pigeon = null;
    p.classList.add('away');
    for (let i = 0; i < 4; i++) sound.blip(1300, 0.04, 'triangle', 0.05, i * 0.07); // flap flap
    setTimeout(() => p.remove(), 900);
    toast(choice === 'shoo' ? '🐦 Shoo! The pigeon leaves, deeply offended.' : '🐦 The pigeon rode the whole spin, then left without tipping.');
    done(choice);
  }

  // ---------- ⏱️ the PA, and the clock ----------
  const RUN = { fire, dj: celebrity, blackout, happy: happyHour, stack, pigeon: pigeonLands };
  function start(h) {
    busy = last = h.id;
    left = nextDelay();
    sound.blip(659, 0.7, 'sine', 0.14); // ding…
    sound.blip(523, 1.1, 'sine', 0.14, 0.45); // …dong
    const b = add('div', 'hp-banner', `<small>📢 Ding-dong. Attention, guests…</small>${h.say}`);
    setTimeout(() => b.remove(), 5000);
    setTimeout(() => RUN[h.id](h), 1200);
  }
  // only time spent at a quiet roulette table counts
  setInterval(() => {
    if (busy || document.hidden || !isIdle(true)) return;
    if (--left <= 0 && isIdle()) start(pickHappening(last));
  }, 1000);

  on('spin', (e) => {
    if (e.game !== 'roulette') return;
    stay = Math.max(0, stay - 1);
    if (dj && hits(dj, e.n)) setTimeout(() => toast('⭐ DJ Mild Sauce: "Told you. Mildly." ×2 XP'), 2400);
    dj = null;
    document.querySelectorAll('.hp-dj-mark').forEach((m) => m.remove());
    if (pigeon) setTimeout(() => flyOff('ride'), 1800);
  });

  (window.casino ??= {}).happening = (id) => {
    if (busy) return `Busy with ${busy}. One thing at a time.`;
    const h = HAPPENINGS.find((x) => x.id === id) || pickHappening(last);
    start(h);
    return h.id;
  };

  return {
    /** ×2 XP while you stay through a fire drill, and ×2 if DJ Mild Sauce's spot (that you copied) hits */
    xpMult: (n) => (stay > 0 ? 2 : 1) * (dj && hits(dj, n) ? 2 : 1),
    /** 🍹 half off during happy hour */
    discount: () => (Date.now() < happyUntil ? 0.5 : 0),
    /** the ball clacked off a diamond: a pigeon on the wheel takes the ride */
    clack() {
      if (!pigeon) return;
      pigeon.classList.add('riding');
      coo();
    },
  };
}
