// 🕹️ ARCADE, an app on your phone: two quick skill games, playable from any room.
//   👊 SPOT ME, BRO: $20 for 30 seconds of whack-a-Dave. Daves pop out of nine tiny slot machines asking
//      to borrow money; bonk them before they grab. Don't bonk Grandma. Don't bonk your date.
//   🗼 STACK THE HOUSE: a chip slides over a tower, tap to drop it. +0.2× a chip, up to ×10. Push it to
//      the cage before it topples (drinking makes it sway, and your hand slow).
// DOM and emoji only. The maths (payouts, the topple) is in arcade-math.js, checked by scripts/check-arcade.mjs.

import { emit } from './events.js';
import { BONK, PRIZES, pace, popKind, prize, STACK, stackMult, slideSpeed, dropDelay, toppled, swayStep } from './arcade-math.js';

const money = (n) => '$' + Math.round(n).toLocaleString('en-US');
const pick = (a) => a[(Math.random() * a.length) | 0];
const calm = () => document.body.classList.contains('reduce-motion');

const ASKS = ['Pay you back Tuesday', 'Spot me a twenty, bro?', 'I have a system, I just need', 'Bro. Bro. Listen. Bro.', 'Can I borrow five bucks', "I'm good for it, I swear"];
const GRABS = ['Thanks bro! 💸', 'Love you man 🍺', 'Tuesday! 👍', 'Put it on my tab'];
const GRANDMA_HI = ['Stop gambling, sweetie', 'Have you eaten?', 'Call your mother'];
const GRANDMA = ['You bonked Grandma. She is 84.', 'She was bringing you a cookie. 🍪', 'Grandma fines you for "attitude".', 'She has your number now. And your mother\'s.'];
const DATE_HI = ['Hi babe! 👋', 'Surprise! 😘', 'Win me something!'];
const DATE = (n) => [`You bonked ${n}. On date night.`, `${n} will be bringing this up for years.`, `That was ${n}. Why were they in a slot machine? Why did you bonk them?`];
const FACE = { dave: '🧔', gold: '🧔', grandma: '👵', date: '😘' };
const STACK_BETS = [10, 25, 100, 500];
const COLORS = ['c25', 'c5', 'c100', 'c500', 'c1000', 'c1'];
const DRUNK = ['😐 sober, steady hands', '🙂 tipsy: a little wobble', '😵‍💫 buzzed: wobbly', '🥴 drunk: very wobbly', '🤪 wasted: good luck'];
const W = 64; // a chip, in phone pixels
const CH = 11; // how much taller each chip makes the tower
const RANGE = 1.5; // how far the chip slides either side, in chip widths

/**
 * @param getBalance  () => chips in your rack
 * @param adjust      (delta) => chips in or out (like the slots room)
 * @param dave        the Daves you miss go on his tab: owed(), owe(amount)
 * @param gf          your date (if you have one) pops up too. Don't.
 */
export function createArcade({ sound, toast, levels, booze, dave, gf, getBalance, adjust }) {
  let view = null;
  let header = null;
  let page = 'home'; // home · bonk · stack
  let bonk = null; // a round of Spot Me, Bro
  let stack = null; // a tower in progress
  let bet = 25;
  let line = ''; // what just happened, under the game

  const q = (s) => view?.querySelector(s);
  const sub = (title, small) => `<div class="ph-head"><button type="button" class="ph-back" data-ar="home" aria-label="Back">‹</button><div><b>${title}</b><small>${small}</small></div></div>`;
  const owed = () => `🍺 Dave owes you <b>${money(dave.owed())}</b>`;

  // ---------- 📄 the pages ----------
  const PAGES = {
    home: () => `${header('Arcade', 'skill games · chips in, chips out')}
      <div class="ph-scroll ar">
        <button type="button" class="ar-card bonk" data-ar="bonk"><span>👊</span><b>SPOT ME, BRO</b><small>Daves pop out of slot machines asking to borrow money. Bonk them first. ${money(BONK.entry)} · ${BONK.secs} seconds.</small></button>
        <button type="button" class="ar-card tower" data-ar="stack"><span>🗼</span><b>STACK THE HOUSE</b><small>Drop chips on a wobbly tower: +${STACK.step}× a chip, up to ×${STACK.cap}. Push it to the cage before it falls.</small></button>
        <p class="ar-owed">${owed()}</p>
        <p class="ar-foot">Skill games! The house still has an edge. It's called "you".</p>
      </div>`,
    bonk: () => `${sub('👊 Spot Me, Bro', `${money(BONK.entry)} a round · bonk Daves, not Grandma`)}
      <div class="ar-game">
        <div class="ar-hud"><span class="ar-time">⏱ ${BONK.secs}</span><span class="ar-score">👊 0</span><span class="ar-debt"></span></div>
        <div class="ar-grid">${Array.from({ length: 9 }, (_, i) => `<button type="button" class="ar-hole" data-hole="${i}" aria-label="Slot machine ${i + 1}"><i class="ar-pop"></i><em class="ar-say"></em><span class="ar-cab"><b>7 7 7</b></span></button>`).join('')}</div>
        <p class="ar-line"></p>
        <button type="button" class="btn gold wide ar-go" data-bonkgo></button>
        <p class="ar-prizes">${PRIZES.map(([s, p]) => `<span>${s}+ 👊 <b>${money(p)}</b></span>`).join('')}</p>
      </div>`,
    stack: () => `${sub('🗼 Stack the House', `+${STACK.step}× a chip · up to ×${STACK.cap}`)}
      <div class="ar-game">
        <div class="ar-hud"><span class="ar-mult"></span><span class="ar-pot"></span><span class="ar-drunk"></span></div>
        <button type="button" class="ar-stage" data-drop aria-label="Drop the chip">
          <i class="ar-slider pchip"></i>
          <span class="ar-cam"><span class="ar-tower"></span></span>
          <span class="ar-felt"></span>
        </button>
        <p class="ar-line"></p>
        <div class="ar-bets">${STACK_BETS.map((b) => `<button type="button" class="st-chip" data-bet="${b}">${money(b)}</button>`).join('')}</div>
        <button type="button" class="btn gold wide ar-go" data-stackgo></button>
      </div>`,
  };

  function show(p) {
    walkAway();
    line = '';
    page = p;
    if (!view) return;
    view.innerHTML = PAGES[p]();
    paint();
  }

  // the numbers and buttons, in place (the games keep running underneath)
  function paint() {
    if (!view) return;
    const bal = getBalance();
    if (q('.ar-line')) q('.ar-line').textContent = line;
    if (page === 'bonk') {
      const go = q('.ar-go');
      go.disabled = !!bonk || bal < BONK.entry;
      go.textContent = bonk ? '👊 BONK THE DAVES' : bal < BONK.entry ? `You need ${money(BONK.entry)} in chips` : `Play · ${money(BONK.entry)}`;
      if (bonk) q('.ar-score').textContent = `👊 ${bonk.score}`; // (the final score stays up after the bell)
      q('.ar-debt').innerHTML = owed();
    } else if (page === 'stack') {
      const n = stack ? stack.xs.length - 1 : 0;
      q('.ar-mult').textContent = `×${stackMult(n).toFixed(1)}`;
      q('.ar-pot').textContent = stack ? `${money(stack.bet)} on it` : 'pick a bet';
      q('.ar-drunk').textContent = DRUNK[booze.level()] || DRUNK[4];
      view.querySelectorAll('[data-bet]').forEach((b) => {
        b.classList.toggle('on', +b.dataset.bet === bet);
        b.disabled = !!stack || +b.dataset.bet > bal;
      });
      const go = q('.ar-go');
      go.disabled = !stack && bal < bet;
      go.textContent = stack ? `🏦 Push to cage · ${money(stack.bet * stackMult(n))}` : bal < bet ? `You need ${money(bet)} in chips` : `Stack · ${money(bet)}`;
      q('.ar-slider').className = `ar-slider pchip ${COLORS[(n + 1) % COLORS.length]}`;
      q('.ar-stage').classList.toggle('live', !!stack);
    }
  }

  // one round, settled: XP and the spin event, like every other game in the casino
  function settle(staked, back) {
    const net = back - staked;
    const multiple = Math.max(0, back) / staked;
    levels.bet(net > 0 ? 'win' : net < 0 ? 'loss' : 'push', staked, multiple);
    emit('spin', { game: 'arcade', net, staked, multiple });
    if (getBalance() < 1) emit('broke');
  }

  // the phone went away (or you went back) mid-game: settle it, never just swallow the chips
  function walkAway() {
    if (bonk) endBonk(true);
    if (stack) cage('away');
  }

  // ---------- 👊 SPOT ME, BRO ----------
  const secs = () => (performance.now() - bonk.t0) / 1000;
  const hole = (i) => q(`[data-hole="${i}"]`);
  function later(fn, ms) {
    const r = bonk;
    const id = setTimeout(() => {
      r.timers.delete(id);
      fn();
    }, ms);
    r.timers.add(id);
    return id;
  }

  function startBonk() {
    if (bonk || getBalance() < BONK.entry) return;
    adjust(-BONK.entry);
    sound.chip();
    bonk = { t0: performance.now(), score: 0, gold: 0, fines: 0, timers: new Set(), up: new Map() };
    line = 'Here come the Daves…';
    paint();
    later(spawn, 500);
    clock();
  }

  function clock() {
    const left = BONK.secs - secs();
    if (left <= 0) return endBonk();
    if (q('.ar-time')) q('.ar-time').textContent = `⏱ ${Math.ceil(left)}`;
    later(clock, 200);
  }

  // someone pops out of a free slot machine; it gets quicker as the round goes on
  function spawn() {
    const t = secs();
    if (t >= BONK.secs) return;
    const { gap, up } = pace(t);
    const free = [...Array(9).keys()].filter((i) => !bonk.up.has(i));
    if (free.length) {
      const i = pick(free);
      const kind = popKind(Math.random(), gf.dating());
      const pop = { kind, ask: pick(ASKS) };
      bonk.up.set(i, pop);
      pop.timer = later(() => grab(i, pop), up * 1000);
      const el = hole(i);
      if (el) {
        const badge = { dave: '🍺', gold: '✨', grandma: '🍪', date: gf.emoji() }[kind];
        el.querySelector('.ar-pop').innerHTML = `${FACE[kind]}<small>${badge}</small>`;
        el.querySelector('.ar-say').textContent = { dave: pop.ask + '…', gold: 'Paying you back!', grandma: pick(GRANDMA_HI), date: pick(DATE_HI) }[kind];
        el.className = `ar-hole up k-${kind}`;
      }
      sound.blip(kind === 'gold' ? 1500 : 820, 0.04, 'sine', 0.04);
    }
    later(spawn, gap * 1000);
  }

  // back down the hole, with a last word; the machine needs a moment before the next one
  function down(i, said, cls) {
    bonk.up.set(i, null);
    later(() => bonk.up.delete(i), 380);
    const el = hole(i);
    if (!el) return;
    el.className = `ar-hole ${cls}`;
    el.querySelector('.ar-say').textContent = said;
    setTimeout(() => !el.classList.contains('up') && (el.querySelector('.ar-say').textContent = ''), 750);
  }

  // too slow: he grabs
  function grab(i, pop) {
    if (bonk?.up.get(i) !== pop) return;
    if (pop.kind === 'dave') {
      dave.owe(BONK.grab);
      down(i, pick(GRABS), 'grabbed');
      sound.blip(660, 0.05, 'triangle', 0.06);
      sound.blip(440, 0.09, 'triangle', 0.06, 0.05);
      if (q('.ar-debt')) q('.ar-debt').innerHTML = owed();
    } else down(i, pop.kind === 'gold' ? 'Moment\'s gone. 🤷' : '', 'gone');
  }

  function hit(i) {
    const pop = bonk.up.get(i);
    if (!pop) return sound.blip(300, 0.03, 'square', 0.03); // an empty machine: clunk
    clearTimeout(pop.timer);
    bonk.timers.delete(pop.timer);
    sound.blip(170, 0.12, 'square', 0.12);
    sound.blip(85, 0.16, 'sine', 0.16);
    if (pop.kind === 'dave') {
      bonk.score++;
      down(i, pop.ask.slice(0, Math.round(pop.ask.length * 0.75)) + '— BONK', 'bonked');
    } else if (pop.kind === 'gold') {
      // true to form: he pays back exactly one dollar
      bonk.score++;
      bonk.gold++;
      adjust(1);
      dave.owe(-1);
      sound.cash();
      line = '✨ Golden Dave paid you back $1! Frame it.';
      down(i, "Here's $1. We're even-ish.", 'bonked');
    } else if (pop.kind === 'grandma') {
      const fine = Math.min(BONK.fine, getBalance());
      adjust(-fine);
      bonk.fines += fine;
      line = `${pick(GRANDMA)} −${money(fine)}`;
      down(i, 'OW! My hip! 👵', 'bonked oops');
    } else {
      gf.nudge(-3);
      line = `${pick(DATE(gf.name()))} ❤️ −3`;
      down(i, 'OW?! 😢', 'bonked oops');
    }
    paint();
  }

  function endBonk(early = false) {
    const r = bonk;
    r.timers.forEach(clearTimeout);
    const won = prize(r.score);
    if (won) adjust(won);
    bonk = null;
    settle(BONK.entry, won + r.gold - r.fines);
    const s = `${r.score} Dave${r.score === 1 ? '' : 's'} bonked`;
    line =
      won >= BONK.entry ? `🏆 ${s}! ${money(won)} back. They'll be talking about this at the bar.` :
      won ? `${s}: ${money(won)} back. Dave owes you ${money(dave.owed())}. He's good for it.` :
      `${s}. Nothing back. The Daves thank you for your business.`;
    if (won >= BONK.entry) sound.cash();
    else [440, 330, 220].forEach((f, k) => sound.blip(f, 0.14, 'triangle', 0.07, k * 0.1));
    if (early) toast(`👊 Spot Me, Bro, cut short: ${s}${won ? `, ${money(won)} back` : ''}.`);
    view?.querySelectorAll('.ar-hole').forEach((el) => (el.className = 'ar-hole'));
    if (q('.ar-time')) q('.ar-time').textContent = '⏱ 0';
    paint();
  }

  // ---------- 🗼 STACK THE HOUSE ----------
  function startStack() {
    if (stack || getBalance() < bet) return;
    adjust(-bet);
    sound.chip();
    stack = { bet, xs: [0], th: 0, om: 0, pos: -RANGE, dir: 1, drop: null, last: performance.now() };
    line = 'Tap to drop. Push it to the cage before it falls.';
    q('.ar-stage')?.classList.remove('fell');
    if (q('.ar-tower')) q('.ar-tower').innerHTML = '';
    addChip(0, false);
    paint();
    stack.raf = requestAnimationFrame(frame);
  }

  function frame(now) {
    const s = stack;
    if (!s) return;
    const dt = Math.min(0.05, (now - s.last) / 1000);
    s.last = now;
    const n = s.xs.length - 1;
    // the chip slides back and forth…
    s.pos += s.dir * slideSpeed(n) * dt;
    if (Math.abs(s.pos) > RANGE) {
      s.pos = Math.sign(s.pos) * RANGE;
      s.dir = -s.dir;
    }
    // …and lets go after your tap (a little late, if you've been drinking)
    if (s.drop != null && (s.drop -= dt) <= 0) {
      s.drop = null;
      if (!place(s.pos)) return;
    }
    // the tower is a spring, and every drink shoves it
    if (!calm()) {
      const lvl = booze.level();
      Object.assign(s, swayStep(s, dt, n, lvl ? (Math.random() * 2 - 1) * lvl * 0.35 * Math.sqrt(dt) : 0));
      if (toppled(s.xs, s.th)) return topple();
    }
    draw();
    s.raf = requestAnimationFrame(frame);
  }

  // how far down to slide the tower so its top stays in view
  const camY = (n) => Math.max(0, 28 + n * CH + 18 - ((q('.ar-stage')?.clientHeight || 420) - 120));

  function draw() {
    const s = stack;
    const n = s.xs.length - 1;
    const sl = q('.ar-slider');
    if (!sl) return;
    const y = camY(n); // (measure before writing styles: no layout thrash every frame)
    sl.style.transform = `translateX(${s.pos * W}px)`;
    q('.ar-cam').style.transform = `translateY(${y}px)`;
    const deg = (Math.atan2(s.th * W, Math.max(3, n) * CH) * 180) / Math.PI;
    q('.ar-tower').style.transform = `rotate(${Math.max(-15, Math.min(15, deg))}deg)`;
  }

  function addChip(i, falling) {
    const tower = q('.ar-tower');
    if (!tower) return;
    const c = document.createElement('i');
    c.className = `pchip ${COLORS[i % COLORS.length]}`;
    c.style.left = `${stack.xs[i] * W - W / 2}px`;
    c.style.bottom = `${i * CH}px`;
    tower.appendChild(c);
    if (falling && !calm()) {
      // from the slider (34px under the top of the stage) down to its spot on the tower
      const fall = Math.max(0, q('.ar-stage').clientHeight - 34 - (28 + i * CH - camY(i)));
      c.animate([{ transform: `translateY(-${fall}px)` }, { transform: 'none' }], { duration: 160, easing: 'ease-in' });
    }
  }

  /** Drop the chip at x. False if that was the end of the tower. */
  function place(x) {
    const s = stack;
    const d = x - s.xs[s.xs.length - 1];
    s.xs.push(x);
    const n = s.xs.length - 1;
    if (!calm()) s.om += d * STACK.kick; // off-centre drops start it swinging
    addChip(n, true);
    sound.blip(600 + 12 * n, 0.05, 'triangle', 0.1, 0.15);
    if (toppled(s.xs, s.th)) topple();
    else if (stackMult(n) >= STACK.cap) cage('cap');
    else paint();
    return !!stack;
  }

  function topple() {
    const s = stack;
    stack = null;
    cancelAnimationFrame(s.raf);
    settle(s.bet, 0);
    sound.blip(140, 0.5, 'sawtooth', 0.12, 0.15);
    sound.blip(80, 0.7, 'square', 0.08, 0.25);
    line = `💥 TIMBER! ${money(s.bet)} gone. Dave pocketed two chips "for safekeeping".`;
    scatter();
    paint();
  }

  // the chips go everywhere, and a familiar hand helps itself to the top two
  function scatter() {
    const stage = q('.ar-stage');
    if (!stage) return;
    const chips = [...stage.querySelectorAll('.ar-tower .pchip')];
    if (calm()) return chips.forEach((c) => c.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 400, fill: 'forwards' }));
    stage.classList.add('fell');
    const snatched = chips.splice(-2);
    chips.forEach((c, k) => {
      const dx = (Math.random() < 0.5 ? -1 : 1) * (120 + Math.random() * 260);
      const dy = -80 - Math.random() * 320;
      c.animate(
        [{ transform: 'none' }, { transform: `translate(${dx * 0.6}px, ${dy}px) rotate(${dx}deg)`, offset: 0.45 }, { transform: `translate(${dx}px, ${300 + Math.random() * 300}px) rotate(${dx * 2}deg)`, opacity: 0.2 }],
        { duration: 1100 + Math.random() * 500, delay: 160 + k * 8, easing: 'ease-out', fill: 'forwards' }
      );
    });
    const tower = stage.querySelector('.ar-tower');
    const hand = document.createElement('i');
    hand.className = 'ar-hand';
    hand.textContent = '🤚';
    hand.style.bottom = `${(snatched[0] ? parseFloat(snatched[0].style.bottom) : 0) - 6}px`;
    tower.appendChild(hand);
    const off = 280;
    hand.animate([{ transform: `translateX(${off}px)` }, { transform: 'translateX(24px)', offset: 0.45 }, { transform: 'translateX(24px)', offset: 0.55 }, { transform: `translateX(${off}px)` }], { duration: 1100, delay: 250, easing: 'ease-in-out', fill: 'forwards' });
    snatched.forEach((c) => c.animate([{ transform: 'none' }, { transform: 'none', offset: 0.55 }, { transform: `translateX(${off}px)` }], { duration: 1100, delay: 250, easing: 'ease-in-out', fill: 'forwards' }));
  }

  /** Push it to the cage: your bet × the tower. why: 'cap' (×10 reached) or 'away' (the phone closed). */
  function cage(why) {
    const s = stack;
    stack = null;
    cancelAnimationFrame(s.raf);
    const n = s.xs.length - 1;
    const m = stackMult(n);
    const back = Math.round(s.bet * m);
    adjust(back);
    settle(s.bet, back);
    sound.cash();
    line =
      why === 'cap' ? `🗼 ×${STACK.cap}! The tower touched the ceiling. ${money(back)} to the cage.` :
      n ? `🏦 Pushed to the cage at ×${m}: ${money(back)}. The pit boss is impressed. Slightly.` :
      'Cold feet? Stake back, no harm done.';
    if (why === 'away') toast(`🗼 You walked away from the tower: ${money(back)} pushed to the cage (×${m}).`);
    const chips = view?.querySelectorAll('.ar-tower .pchip') || [];
    chips.forEach((c, k) => c.animate([{ transform: 'none' }, { transform: 'translateX(260px)', opacity: 0 }], { duration: calm() ? 1 : 500, delay: calm() ? 0 : k * 12, easing: 'ease-in', fill: 'forwards' }));
    paint();
  }

  return {
    id: 'arcade',
    label: 'Arcade',
    emoji: '🕹️',
    html(h) {
      header = h;
      return PAGES[page]();
    },
    mount(v) {
      view = v;
      paint();
    },
    unmount() {
      walkAway();
      view = null;
    },
    click(t) {
      const d = t.dataset;
      if (d.ar) show(d.ar);
      else if (d.hole) bonk && hit(+d.hole);
      else if (d.bonkgo != null) startBonk();
      else if (d.drop != null) stack && stack.drop == null && (stack.drop = dropDelay(booze.level()));
      else if (d.bet) {
        bet = +d.bet;
        sound.blip(1200, 0.04, 'triangle', 0.07);
        paint();
      } else if (d.stackgo != null) stack ? cage() : startStack();
      else return false;
      return true;
    },
  };
}
