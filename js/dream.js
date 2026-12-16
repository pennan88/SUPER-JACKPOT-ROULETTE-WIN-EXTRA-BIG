// 🌀 THE BLACKOUT DREAM: already Wasted and you take one more? The screen tunnels to black, and you
// fall through a purple-gold sky onto a roulette wheel the size of a planet. You are the ball. Steer
// (drag, or arrows / WASD), bounce off Grandma's knitting needles, and settle into a pocket before the
// countdown ends: it pays dream money (straight-up 35× of a dream chip, once per real day; 0 means you
// dreamt you were the house). The waiter stops for once and offers you a drink. Taking it wakes you
// up, obviously. Then: white, and the hotel room the morning after.

import { DreamScene } from './dream3d.js';
import { emit } from './events.js';
import { DREAM_S, RED, prizeFor, stakeFor, pocketAt } from './dream-math.js';

const money = (n) => '$' + Math.round(n).toLocaleString('en-US');
const today = () => new Date().toDateString();
const clamp1 = (v) => Math.max(-1, Math.min(1, v));
const DRAG_PX = 70; // drag this far for full tilt
const OFFER_MS = 7000; // how long the waiter waits (a personal record)
const KEYS = { ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0], ArrowUp: [0, 1], KeyW: [0, 1], ArrowDown: [0, -1], KeyS: [0, -1] };
const CHIMES = [392, 440, 523, 587, 659, 784]; // G major pentatonic, played underwater
const colour = (n) => (n === 0 ? '🟢' : RED.has(n) ? '🔴' : '⚫');

/**
 * @param isIdle    () => bool: nothing else going on (never mid-spin, never over fx)
 * @param hangover  { wakeUpNow, whenDone }: you wake up in the hotel room
 * @param give      (amount, from) => void: dream money, flown to your rack once you're up
 * @param look      () => your character (the waiter borrows your face shape, it's a dream)
 */
export function createDream({ store, sound, music, toast, booze, hangover, give, isIdle, pause3d, look }) {
  let el = null;
  let scene = null;
  let phase = 'off'; // tunnel | fall | play | end
  let left = 0;
  let drag = null;
  const keys = new Set();
  let drone = 0;
  let offerTimer = 0;
  let prize = 0; // tonight's dream money, paid once you're out of the hotel room
  const timers = [];
  const later = (ms, fn) => timers.push(setTimeout(fn, ms));
  const $ = (s) => el.querySelector(s);

  // ---------- 🕹️ steering ----------
  function steer() {
    if (!scene) return;
    let x = 0, y = 0;
    if (drag) [x, y] = [drag.x, drag.y];
    else keys.forEach((k) => ((x += KEYS[k][0]), (y += KEYS[k][1])));
    const len = Math.hypot(x, y);
    if (len > 1) (x /= len), (y /= len);
    scene.steer(x, y);
  }
  const onDown = (e) => {
    drag = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: 0, y: 0 };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const onMove = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    drag.x = clamp1((e.clientX - drag.x0) / DRAG_PX);
    drag.y = clamp1(-(e.clientY - drag.y0) / DRAG_PX);
    steer();
  };
  const onUp = () => ((drag = null), steer());
  // the casino doesn't hear your keys while you're asleep (Space would spin the wheel)
  const onKey = (e) => {
    e.stopPropagation();
    if (e.code in KEYS || e.code === 'Space') e.preventDefault();
    if (!(e.code in KEYS)) return;
    e.type === 'keydown' ? keys.add(e.code) : keys.delete(e.code);
    steer();
  };
  const onBlur = () => (keys.clear(), (drag = null), steer());

  // ---------- 🖥️ the HUD ----------
  function hud(n) {
    if (!el || n == null) return;
    const free = store.get('fr.dream', '') !== today();
    $('.dm-pocket').innerHTML =
      `<b>${colour(n)} ${n}</b> <span>${n === 0 ? 'you, but the house' : `dream chip ${money(stakeFor(n))} × 35`} · <i>${free ? money(prizeFor(n)) : 'already spent today'}</i></span>`;
  }

  /** Pass out. Returns false (and you just keep drinking) if anything else is going on. */
  function start() {
    if (el || !isIdle()) return false;
    phase = 'tunnel';
    el = document.createElement('div');
    el.className = 'dm';
    el.innerHTML = `
      <div class="dm-stage"></div>
      <div class="dm-hud">
        <div class="dm-title"><b>🌀 THE BLACKOUT DREAM</b><small>You are the ball. Pick a pocket.</small></div>
        <div class="dm-time"></div>
        <div class="dm-bottom">
          <button type="button" class="btn gold dm-take" hidden>🍸 Take the drink</button>
          <div class="dm-pocket"></div>
          <div class="dm-hint">Drag, or ←↑→↓ / WASD to roll · let go in a pocket to settle</div>
        </div>
        <div class="dm-card" hidden></div>
      </div>
      <div class="dm-tunnel"><b>…</b></div>
      <div class="dm-white"></div>`;
    document.body.appendChild(el);
    // asleep counts as "the morning after" for everyone who checks (Dave, the waiter, the phone)
    document.body.classList.add('dreaming', 'hangover-on');
    addEventListener('keydown', onKey, true);
    addEventListener('keyup', onKey, true);
    addEventListener('blur', onBlur);
    music.duck(0.3, 60);
    sound.blip(220, 1.6, 'sine', 0.12);
    sound.blip(110, 2.4, 'sine', 0.12, 0.5);
    requestAnimationFrame(() => el?.classList.add('closing'));

    later(1700, () => {
      pause3d();
      scene = new DreamScene($('.dm-stage'), look?.() || {});
      scene.onLanded = landed;
      scene.onTick = tick;
      scene.onPocket = (n) => (hud(n), sound.blip(1200 + n * 20, 0.04, 'sine', 0.03));
      scene.onBonk = (v) => sound.blip(1700 + Math.random() * 500, 0.05, 'triangle', Math.min(0.14, 0.03 + v * 0.015));
      scene.onOffer = offer;
      const st = $('.dm-stage');
      st.addEventListener('pointerdown', onDown);
      st.addEventListener('pointermove', onMove);
      st.addEventListener('pointerup', onUp);
      st.addEventListener('pointercancel', onUp);
      $('.dm-take').addEventListener('click', takeDrink);
      el.classList.add('open');
      phase = 'fall';
      sound.blip(55, 5, 'triangle', 0.08);
      drone = setInterval(() => {
        const f = CHIMES[(Math.random() * CHIMES.length) | 0];
        sound.blip(f, 2.6, 'sine', 0.04);
        if (Math.random() < 0.35) sound.blip(f / 4, 4, 'triangle', 0.05);
      }, 1300);
    });
    return true;
  }

  function landed() {
    phase = 'play';
    left = DREAM_S;
    el.classList.add('playing');
    sound.blip(180, 0.25, 'sine', 0.15);
    sound.blip(120, 0.3, 'sine', 0.1, 0.12);
    hud(pocketAt(scene.state));
  }

  function tick(dt) {
    if (phase !== 'play') return;
    left -= dt;
    const t = $('.dm-time');
    const shown = Math.max(0, Math.ceil(left));
    if (t.textContent !== String(shown)) {
      t.textContent = shown;
      t.classList.toggle('low', shown <= 5);
      if (shown <= 5 && shown > 0) sound.blip(660, 0.5, 'sine', 0.05);
    }
    const s = scene.state;
    if (s.settled != null) end(s.settled, true);
    else if (left <= 0) end(pocketAt(s), false); // the dream decides for you
  }

  // ---------- 🤵 the waiter, for once ----------
  function offer() {
    if (phase !== 'play') return;
    $('.dm-take').hidden = false;
    sound.clink();
    offerTimer = setTimeout(() => {
      if (!el || phase !== 'play') return;
      $('.dm-take').hidden = true;
      scene.waiterOffers(false);
    }, OFFER_MS);
  }
  function takeDrink() {
    if (phase !== 'play') return;
    sound.clink();
    scene.waiterOffers(false);
    end(null, false);
  }

  // ---------- 💤 the end of the dream ----------
  function end(n, settled) {
    phase = 'end';
    clearTimeout(offerTimer);
    scene.steer(0, 0);
    $('.dm-take').hidden = true;
    prize = 0;
    let line;
    if (n == null) {
      line = '<h3>🍸 You took the drink.</h3><p>You drank in your sleep. That woke you right up.</p>';
    } else {
      scene.finish(n);
      const free = store.get('fr.dream', '') !== today();
      if (free) {
        prize = prizeFor(n);
        store.set('fr.dream', today());
      }
      line = `<h3>${colour(n)} ${n}${settled ? '' : ' <small>(the dream picked)</small>'}</h3>
        <p>${n === 0 ? 'You dreamt you were the house. The house always wins.' : `Straight up. ${money(stakeFor(n))} dream chip, paid 35×.`}</p>
        <b class="dm-prize">${prize ? `+${money(prize)}` : 'Dream money only spends once a day.'}</b>`;
      sound.cash();
      if (prize) sound.win(1);
    }
    const card = $('.dm-card');
    card.innerHTML = line;
    card.hidden = false;
    emit('dream', { pocket: n, prize, settled });
    later(3400, () => el.classList.add('white'));
    later(4800, wake);
  }

  function wake() {
    clearInterval(drone);
    removeEventListener('keydown', onKey, true);
    removeEventListener('keyup', onKey, true);
    removeEventListener('blur', onBlur);
    keys.clear();
    drag = null;
    scene?.dispose();
    scene = null;
    const drinks = booze.count();
    booze.sober(99); // you slept it off. mostly.
    document.body.classList.remove('dreaming');
    music.duck(1, 0);
    // the hotel room fades in under the white, which then lifts (hangover-on stays: the morning has it)
    hangover.wakeUpNow({ drinks }, 'left');
    const owed = prize;
    if (owed) hangover.whenDone(() => (give(owed, { x: innerWidth / 2, y: innerHeight / 2 }), toast(`🌀 Dream money: +${money(owed)}. Nobody can explain it.`)));
    const dying = el;
    el = null;
    phase = 'off';
    timers.splice(0).forEach(clearTimeout);
    dying.classList.add('waking');
    setTimeout(() => dying.remove(), 1400);
  }

  return { start, active: () => !!el };
}
