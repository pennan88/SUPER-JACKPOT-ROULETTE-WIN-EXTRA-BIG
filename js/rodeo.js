// 🐂 OL' PAYOUT: a room of its own, with a mechanical bull welded out of a retired slot cabinet.
// Crash-game tension, but you decide when it ends: pick a bet, climb on, and the multiplier climbs
// from ×1.00 while the bull lurches. The lean gauge warns you of each buck a beat early: lean against
// it (drag the ring, or ←/→ or A/D). JUMP OFF (Space) cashes out at the current multiplier; fall off
// and the hay keeps your stake (and your hat). Every 4 seconds it gets wilder (BUCK MODE, SPIN CYCLE,
// DISCO), and at ×50 the warranty expires. Drinks make your leaning late; Wasted makes it backwards.
// The maths, and why you can't farm it, live in rodeo-math.js.

import { RodeoRing } from './rodeo3d.js';
import { celebrate, winLevel, fxActive } from './fx.js';
import { emit } from './events.js';
import { immerse } from './room3d.js';
import { newRide, step, warning, multiplier, stageAt, bucking, inputLag, flipped, STAGES, CAP, EIGHT, WARMUP } from './rodeo-math.js';

const money = (n) => '$' + Math.round(n).toLocaleString('en-US');
const pick = (a) => a[(Math.random() * a.length) | 0];
const clamp1 = (v) => Math.max(-1, Math.min(1, v));
const CHIPS = [5, 25, 100, 500, 1000];
const DRAG_PX = 70; // drag this far to lean all the way
const AFTER_MS = 2800; // lying in the hay (or flexing) before the next ride
const LEFT = ['ArrowLeft', 'KeyA'];
const RIGHT = ['ArrowRight', 'KeyD'];

// ---------- 💬 what the bull's speaker says (it used to say JACKPOT) ----------
const SAY = {
  thrown: ['Into the hay you go. 🌾', 'The bull thanks you for your donation.', 'Gravity: still undefeated.', 'You leaned. Just not the right way.'],
  tilt: ['TILT! That buck was personal.', 'That one was not in the manual.', 'The cabinet remembers you from the slots floor.'],
  cashed: ['Dismounted with dignity. Mostly. 🤠', 'YEEHAW (responsibly).', 'You and the bull part as friends.', 'Off before it got ideas. Smart.'],
  cap: ['×50! WARRANTY EXPIRED. The bull needs a lie-down. 🔧'],
};

/**
 * @param onOpen / onClose  only one 3D room renders at a time
 * @param onRide({ net, staked, multiple })  a ride is over (XP, challenges, the loyalty card)
 * @param booze  { level() }: drinks make your leaning late, then backwards
 * @param look   () => your character, who does the riding
 */
export function createRodeo({ sound, toast, getBalance, adjust, onOpen, onClose, onRide, booze, look }) {
  let el = null;
  let ring = null;
  let view3d = null; // 🎥 first person, with the controls on a rail-side console (room3d.js)
  let phase = 'bet'; // bet | ride | done
  let bet = 0;
  let lastBet = 25;
  let ride = null; // the maths (rodeo-math.js)
  let stage = -1;
  let eight = false;
  let warned = 0;
  let jump = false;
  let keys = { l: false, r: false };
  let drag = null; // { x0, u, id }
  let lagged = []; // [time, lean]: what your hands did, waiting for your brain to catch up
  let doneTimer = 0;
  let met = false;

  const $ = (s) => el.querySelector(s);
  const drunk = () => booze?.level?.() || 0;
  const letGo = () => ((keys = { l: false, r: false }), (drag = null));

  function banner(text, cls = '') {
    const b = $('.rd-banner');
    b.className = `rd-banner on ${cls}`;
    b.textContent = text;
    clearTimeout(banner.t);
    banner.t = setTimeout(() => b.classList.remove('on'), 1500);
  }

  // ---------- 🖥️ the bar and the gauge ----------
  function render() {
    if (!el) return;
    $('.rd-bal').textContent = money(getBalance());
    $('.rd-bet').textContent = money(bet);
    $('.rd-chips').hidden = phase !== 'bet';
    $('.rd-actions').innerHTML =
      phase === 'bet'
        ? `<button type="button" class="btn" data-act="clear" ${bet ? '' : 'disabled'}>Clear</button>
           <button type="button" class="btn" data-act="rebet" ${lastBet <= getBalance() ? '' : 'disabled'}>Rebet ${money(lastBet)}</button>
           <button type="button" class="btn gold rd-go" data-act="ride" ${bet ? '' : 'disabled'}>🤠 CLIMB ON</button>`
        : phase === 'ride'
        ? '<button type="button" class="btn gold rd-go" data-act="jump" title="Space">JUMP OFF <b class="rd-cash"></b></button>'
        : '';
    hud();
  }

  function hud() {
    const on = phase !== 'bet' && ride;
    const m = !on ? 1 : ride.over === 'cap' ? CAP : multiplier(ride.t);
    const w = phase === 'ride' ? warning(ride) : 0;
    $('.rd-mult').textContent = `×${m.toFixed(2)}`;
    $('.rd-time').textContent = `⏱ ${on ? bucking(ride.t).toFixed(1) : '0.0'}s`;
    $('.rd-needle').style.left = `${50 + (on ? clamp1(ride.x) : 0) * 50}%`;
    $('.rd-gauge').className = `rd-gauge${w ? (w > 0 ? ' warn-r' : ' warn-l') : ''}`;
    // a buck to the right means lean left, and vice versa
    $('.rd-phase').textContent =
      phase === 'bet' ? 'Pick a bet, climb on' : phase === 'done' ? '' : w > 0 ? '◀ LEAN LEFT' : w < 0 ? 'LEAN RIGHT ▶' : ride.t < WARMUP ? 'Hold on…' : STAGES[stage] || '';
    const cash = $('.rd-cash');
    if (cash) cash.textContent = money(Math.floor(bet * m));
  }

  // ---------- 🐂 the ride ----------
  function start() {
    if (phase !== 'bet' || fxActive()) return;
    if (!bet) return toast('Pick a bet first. The bull does not ride for free.');
    if (bet > getBalance()) return toast("You can't bet chips you don't have. Not even on a bull.");
    adjust(-bet);
    lastBet = bet;
    ride = newRide();
    phase = 'ride';
    stage = -1;
    eight = false;
    warned = 0;
    jump = false;
    lagged = [];
    ring.start();
    el.classList.remove('disco');
    [110, 147, 196].forEach((f, i) => sound.blip(f, 0.25, 'sawtooth', 0.05, i * 0.3)); // the motor revs
    if (flipped(drunk())) toast('🥴 Left is a social construct. (Your controls are backwards.)');
    else if (drunk() >= 2) toast('🍸 *hic* Your leaning is running a little late tonight.');
    render();
  }

  // runs every frame from the 3D ring, so pausing the room pauses the ride too
  function tick(dt) {
    if (phase !== 'ride') return;
    const d = drunk();
    let raw = drag ? drag.u : keys.r - keys.l;
    if (flipped(d)) raw = -raw;
    lagged.push([ride.t, raw]);
    const due = ride.t - inputLag(d);
    while (lagged.length > 1 && lagged[1][0] <= due) lagged.shift();
    const landed = step(ride, dt, lagged[0][0] <= due ? lagged[0][1] : 0);
    if (landed) {
      ring.buck(landed.dir, landed.tilt);
      sound.blip(70, 0.18, 'square', 0.12);
      sound.blip(1200 + stage * 300, 0.06, 'triangle', 0.05, 0.04); // still a slot machine at heart: ding
    }
    // the bull goes first: a jump in the same frame as a fatal buck is a jump too late
    if (ride.over) return finish(ride.over);
    if (jump) return finish('jump');
    const w = warning(ride);
    if (w && w !== warned) sound.blip(990, 0.05, 'square', 0.05);
    warned = w;
    const st = stageAt(ride.t);
    if (bucking(ride.t) > 0 && st !== stage) {
      stage = ring.stage = st;
      el.classList.toggle('disco', st >= 2);
      banner(STAGES[st]);
      [523, 659, 784].forEach((f, i) => sound.blip(f * (1 + st * 0.25), 0.12, 'triangle', 0.07, i * 0.07));
    }
    if (!eight && bucking(ride.t) >= EIGHT) {
      eight = true;
      emit('rodeo', { type: 'eight' });
      setTimeout(() => el && banner('8 SECONDS! 🤠', 'win'), 900); // DISCO starts at 8s too: let it have its moment
      [2093, 2637].forEach((f, i) => sound.blip(f, 0.6, 'sine', 0.12, i * 0.15)); // the bell
    }
    ring.lean = ride.x;
    ring.warn = w;
    hud();
  }

  function cashOut() {
    if (phase === 'ride') jump = true; // the next tick, after the bull has had its say
  }

  function finish(kind) {
    phase = 'done';
    const m = kind === 'cap' ? CAP : kind === 'jump' ? multiplier(ride.t) : 0;
    const back = Math.floor(bet * m);
    const net = back - bet;
    ring.warn = 0;
    if (back) adjust(back);
    onRide?.({ net, staked: bet, multiple: back / bet });
    if (!back) {
      ring.throwOff(kind === 'tilt' ? Math.sign(ride.shove) : Math.sign(ride.x) || 1);
      emit('rodeo', { type: 'thrown' });
      banner(kind === 'tilt' ? 'TILT!' : 'THROWN!', 'lose');
      toast(pick(SAY[kind]));
      [900, 700, 520, 380, 260].forEach((f, i) => sound.blip(f, 0.1, 'triangle', 0.09, i * 0.08)); // wheeee
      sound.boom(0.4, 0.75); // flump
    } else {
      ring.jumpOff();
      banner(`×${m.toFixed(2)}`, 'win');
      toast(`${pick(SAY[kind === 'cap' ? 'cap' : 'cashed'])} ${money(back)} back.`);
      sound.cash();
      if (net > 0) celebrate({ net, level: winLevel(net, bet), origin: { x: innerWidth / 2, y: innerHeight * 0.45 } });
    }
    render();
    doneTimer = setTimeout(() => {
      if (!el) return;
      phase = 'bet';
      ride = null;
      bet = Math.min(lastBet, Math.floor(getBalance()));
      ring.mount();
      render();
    }, AFTER_MS);
  }

  // ---------- 🎮 input ----------
  function onClick(e) {
    const t = e.target.closest('button');
    if (!t || !el) return;
    if (t.dataset.chip && phase === 'bet') {
      const v = +t.dataset.chip;
      if (bet + v > getBalance()) return toast("You can't bet chips you don't have. Not even on a bull.");
      bet += v;
      sound.chip();
      return render();
    }
    const act = t.dataset.act;
    if (act === 'clear') bet = 0;
    else if (act === 'rebet') bet = Math.min(lastBet, Math.floor(getBalance()));
    else if (act === 'ride') return start();
    else if (act === 'jump') return cashOut();
    render();
  }

  function onDown(e) {
    if (phase !== 'ride') return;
    drag = { x0: e.clientX, u: 0, id: e.pointerId };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  }
  const onMove = (e) => drag?.id === e.pointerId && (drag.u = clamp1((e.clientX - drag.x0) / DRAG_PX));
  const onUp = (e) => drag?.id === e.pointerId && (drag = null);

  /** Keys in the ring: ←/→ or A/D lean, Space/Enter climbs on or jumps off, Esc leaves. (P is your phone.) */
  function key(e) {
    if (!el) return;
    if (['phone-on', 'settings-on'].some((c) => document.body.classList.contains(c)) || document.querySelector('dialog[open]')) return;
    const k = e.code;
    if (LEFT.includes(k) || RIGHT.includes(k)) {
      e.preventDefault();
      keys[LEFT.includes(k) ? 'l' : 'r'] = true;
    } else if (e.repeat) return;
    else if (k === 'Space' || k === 'Enter') {
      e.preventDefault();
      phase === 'bet' ? start() : cashOut();
    } else if (k === 'Escape') {
      e.preventDefault();
      if (phase === 'bet') close();
    }
  }
  function keyUp(e) {
    if (LEFT.includes(e.code)) keys.l = false;
    if (RIGHT.includes(e.code)) keys.r = false;
  }

  // ---------- 🚪 the room ----------
  function fitTop() {
    // the top bar stays: phone, wallet and drinks work from the ring too
    if (el) el.style.top = `${Math.max(0, document.querySelector('.topbar')?.getBoundingClientRect().bottom || 0)}px`;
  }

  function open() {
    if (el) return;
    el = document.createElement('div');
    el.className = 'rd';
    el.innerHTML = `
      <div class="rd-stage"></div>
      <div class="rd-title"><b>🐂 OL' PAYOUT</b><small>Formerly a slot machine · warranty void past ×${CAP}</small></div>
      <div class="rd-banner"></div>
      <div class="rd-bottom">
        <div class="rd-hud">
          <div class="rd-top"><span class="rd-time"></span><b class="rd-mult"></b><span class="rd-phase"></span></div>
          <div class="rd-gauge"><i class="rd-needle"></i></div>
        </div>
        <div class="rd-bar">
          <div class="bj-money"><span>Balance <b class="rd-bal"></b></span><span>Bet <b class="rd-bet"></b></span></div>
          <div class="rd-chips">${CHIPS.map((v) => `<button type="button" class="bj-chip pchip c${v}" data-chip="${v}" aria-label="Add ${money(v)}">${v >= 1000 ? v / 1000 + 'K' : v}</button>`).join('')}</div>
          <div class="rd-actions"></div>
        </div>
      </div>`;
    document.body.appendChild(el);
    document.body.classList.add('in-rodeo');
    fitTop();
    addEventListener('resize', fitTop);
    addEventListener('keyup', keyUp);
    addEventListener('blur', letGo);
    onOpen?.();
    ring = new RodeoRing($('.rd-stage'), look());
    ring.onTick = tick;
    // the hay wall round the back of the ring, the bull, and the soft piles you land in
    const hay = Array.from({ length: 13 }, (_, i) => {
      const a = ((i / 12) * 2 - 1) * 1.95;
      return { circle: [Math.sin(a) * 4.6, -Math.cos(a) * 4.6, 0.7] };
    });
    view3d = immerse(ring, el, {
      // 🚶 walk round the ring between rides; climbing on puts you on the bull's camera
      walk: { floor: 0, eye: 2.4, speed: 3, run: 6.5, back: 1.8, bounds: { circle: [0, 0, 10.5] }, colliders: [{ circle: [0, 0, 1.3] }, { circle: [-3.3, 0.6, 1] }, { circle: [3.3, 0.6, 1] }, ...hay] },
      canWalk: () => phase === 'bet',
      onExit: () => close(),
      panels: [
        { sel: '.rd-bottom', at: [0, -0.72, 2.7], width: 1.75, px: 640, tilt: 0.5, glow: 0xffa040 },
        { sel: '.rd-title', at: [2.1, 1.25, 4.6], width: 1.6, px: 330, tilt: -0.05, turn: -0.3, stand: false, glow: 0xffa040 },
      ],
    });
    const st = $('.rd-stage');
    st.addEventListener('pointerdown', onDown);
    st.addEventListener('pointermove', onMove);
    st.addEventListener('pointerup', onUp);
    st.addEventListener('pointercancel', onUp);
    el.addEventListener('click', onClick);
    requestAnimationFrame(() => el?.classList.add('on'));
    phase = 'bet';
    bet = Math.min(lastBet, Math.floor(getBalance()));
    render();
    sound.blip(330, 0.1, 'triangle', 0.08);
    sound.blip(440, 0.12, 'triangle', 0.08, 0.1);
    if (!met) setTimeout(() => el && toast("🐂 Lean against the bucks (drag, or ←/→). Jump off before it throws you. Simple."), 700);
    met = true;
  }

  function close(force = false) {
    if (!el || (phase !== 'bet' && !force)) return;
    const dying = el;
    const r = ring;
    el = null;
    ring = null;
    view3d?.dispose();
    view3d = null;
    phase = 'bet';
    ride = null;
    clearTimeout(doneTimer);
    removeEventListener('resize', fitTop);
    removeEventListener('keyup', keyUp);
    removeEventListener('blur', letGo);
    letGo();
    dying.classList.remove('on');
    setTimeout(() => {
      r?.dispose();
      dying.remove();
      document.body.classList.remove('in-rodeo');
      onClose?.();
    }, 350);
  }

  return {
    open,
    close,
    key,
    isOpen: () => !!el,
    /** on the bull (or lying in the hay): you can't leave yet */
    busy: () => !!el && phase !== 'bet',
    refresh: render,
    /** the phone or settings opened over the ring: stop drawing it (and the ride with it) */
    pause: () => (ring?.pause(), letGo()),
    resume: () => ring?.resume(),
  };
}
