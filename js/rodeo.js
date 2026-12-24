// 🐂 OL' PAYOUT: a room of its own, with a mechanical bull welded out of a retired slot cabinet.
// Like a real one: you pay at the operator's booth (the console's built into its counter), climb on,
// and ride it through your own eyes. Afterwards you pick yourself up out of the hay and walk off.
// Crash-game tension, but you decide when it ends: pick a bet, climb on, and the multiplier climbs
// from ×1.00 while the bull lurches. The lean gauge warns you of each buck a beat early: lean against
// it (drag the ring, or move the grabbed mouse in the casino, or ←/→ or A/D). JUMP OFF (Space) cashes out at the current multiplier; fall off
// and the hay keeps your stake (and your hat). Every 4 seconds it gets wilder (BUCK MODE, SPIN CYCLE,
// DISCO), and at ×50 the warranty expires. Drinks make your leaning late; Wasted makes it backwards.
// The maths, and why you can't farm it, live in rodeo-math.js.

import * as THREE from 'three';
import { RodeoRing, RING_COLLIDERS, EYE, BOOTH_EYE, booth } from './rodeo3d.js';
import { celebrate, winLevel, fxActive } from './fx.js';
import { emit } from './events.js';
import { immerse } from './room3d.js';
import { inWorld, here, world, toLocal, toWorld } from './world.js';
import { acted, spent } from './cardfx3d.js';
import * as powerups from './powerups.js';
import { regrip } from './powerups-math.js';
import { newRide, step, warning, multiplier, stageAt, bucking, inputLag, flipped, STAGES, CAP, EIGHT, WARMUP } from './rodeo-math.js';

const money = (n) => '$' + Math.round(n).toLocaleString('en-US');
const pick = (a) => a[(Math.random() * a.length) | 0];
const clamp1 = (v) => Math.max(-1, Math.min(1, v));
const LOCK_PX = 110; // with the mouse grabbed: move it this far sideways to lean all the way
const CHIPS = [5, 25, 100, 500, 1000];
const DRAG_PX = 70; // drag this far to lean all the way
const AFTER_MS = 2800; // lying in the hay and getting up (or flexing) before you can walk again
const REACH = 1.6; // how near the booth's counter you have to be to pay (room units)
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
  let thrown = { dir: 0, until: 0 }; // (friends see you go flying for a couple of seconds)
  let view3d = null; // 🎥 first person, with the controls on a rail-side console (room3d.js)
  let phase = 'bet'; // bet | ride | done
  let bet = 0;
  let lastBet = 25;
  let ride = null; // the maths (rodeo-math.js)
  let stage = -1;
  let eight = false;
  let warned = 0;
  let jump = false;
  let rig = ''; // 🧪 casino.rodeo.next('tilt'): what the next buck does
  let keys = { l: false, r: false };
  let drag = null; // { x0, u, id }
  let mouseLean = 0; // the grabbed mouse (in the casino), -1 … 1: it's your lean, no dragging needed
  let lagged = []; // [time, lean]: what your hands did, waiting for your brain to catch up
  let doneTimer = 0;
  let met = false;
  let faceAfter = null; // { n, yaw, pitch }: which way you face once the casino's handed you back your feet

  const $ = (s) => el.querySelector(s);
  const drunk = () => booze?.level?.() || 0;
  const letGo = () => ((keys = { l: false, r: false }), (drag = null), (mouseLean = 0));

  function banner(text, cls = '') {
    // in the casino it's up on the bull's own dashboard, right in front of you (not words over the
    // screen: and their big glow was a new blur for the browser to make, mid-ride)
    ring?.flash(text, cls);
    if (ring?.wing) return;
    const b = $('.rd-banner');
    b.className = `rd-banner on ${cls}`;
    b.textContent = text;
    clearTimeout(banner.t);
    banner.t = setTimeout(() => b.classList.remove('on'), 1500);
  }

  // ---------- 🖥️ the bar and the gauge ----------
  // Just the balance on the booth, kept up with whatever you win or lose out in the casino (main.js
  // render()): the ring's built behind the loading curtain, long before you walk in
  function showBalance() {
    if (!el) return;
    const b = $('.rd-bal');
    const text = money(getBalance());
    if (b && b.textContent !== text) b.textContent = text;
  }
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
    // the bull's own dashboard, right in front of you as you ride (rodeo3d.js)
    if (ring) ring.readout = { m, cash: Math.floor(bet * m), text: phase === 'ride' && ride.t < WARMUP ? 'Hold on…' : '' };
  }

  // ---------- 👀 where you are ----------
  // your eyes, in the ring's own units: { pos, quat }
  function eyes() {
    const W = ring?.wing && world();
    if (W) {
      const pos = toLocal(ring.wing, W.camera.position);
      const quat = ring.wing.q.clone().invert().multiply(W.camera.quaternion);
      return { pos, quat };
    }
    const me = view3d?.me;
    if (!me?.ready) return null;
    return { pos: me.pos.clone(), quat: new THREE.Quaternion().setFromEuler(new THREE.Euler(me.pitch, me.yaw, 0, 'YXZ')) };
  }
  // standing at the booth's counter (you pay where the operator can see you)
  function atBooth() {
    const e = eyes();
    return !e || Math.hypot(e.pos.x - BOOTH_EYE.x, e.pos.z - BOOTH_EYE.z) < REACH;
  }

  // the ride's over: your own two feet, where you landed (in the hay, or the sawdust), facing the bull
  function landHere() {
    const L = ring.landing;
    if (!L) return;
    const f = new THREE.Vector3(0, 0, -1).applyQuaternion(L.quat);
    const pitch = Math.asin(THREE.MathUtils.clamp(f.y, -1, 1));
    const W = ring.wing && world();
    // (you got up and walked off before it was over: you're not lying in the hay, you're wherever you went)
    if (W && !(ring.wing.inside && ring.wing.seat > 0.5)) return;
    if (W) {
      const p = toWorld(ring.wing, L.pos);
      W.fp.pos.x = p.x;
      W.fp.pos.z = p.z;
      W.fp.vel.set(0, 0, 0);
      f.applyQuaternion(ring.wing.q);
      // (the casino turns your head back the way it was when you climbed on, the frame it lets you
      // go: so it's turned towards the bull the frame after)
      faceAfter = { n: 2, yaw: Math.atan2(-f.x, -f.z), pitch };
    } else if (view3d?.me) {
      view3d.me.pos.set(L.pos.x, EYE, L.pos.z);
      view3d.me.vel.set(0, 0, 0);
      view3d.me.yaw = Math.atan2(-f.x, -f.z);
      view3d.me.pitch = pitch;
    }
  }

  /** Where the bull is, in the hall's coordinates (for your cards' sparks). */
  const onBull = () => (ring?.wing ? toWorld(ring.wing, new THREE.Vector3(0, 2.1, 0.3)) : null);

  // ---------- 🐂 the ride ----------
  function start() {
    if (phase !== 'bet' || fxActive()) return;
    // 👯 a friend on the bull: one rider at a time (others3d.js)
    if (ring?.wing?.takenBy) return toast(`🐂 Taken: ${ring.wing.takenBy} is on the bull. Wait your turn.`);
    if (!bet) return toast('Pick a bet first. The bull does not ride for free.');
    if (bet > getBalance()) return toast("You can't bet chips you don't have. Not even on a bull.");
    if (!atBooth()) return toast('🐂 Pay at the booth first: the operator wants to see your face.');
    adjust(-bet);
    lastBet = bet;
    ride = newRide();
    // 🩳 Superglue Pants: you slide slower
    const glue = powerups.fx('glue');
    if (glue) {
      ride.slide = glue.slide;
      ring.setGlue(powerups.rank('glue'));
      acted('glue', { line: `${Math.round((1 - glue.slide) * 100)}% stickier than denim`, from: onBull() });
      sound.blip(190, 0.22, 'sawtooth', 0.05, 1.2); // squelch
      sound.blip(120, 0.2, 'sine', 0.14, 1.32);
    } else ring.setGlue(0);
    phase = 'ride';
    stage = -1;
    eight = false;
    warned = 0;
    jump = false;
    lagged = [];
    mouseLean = 0;
    ring.start(eyes()); // from where you're standing, round to the mounting block and up
    el.classList.remove('disco');
    [110, 147, 196].forEach((f, i) => sound.blip(f, 0.25, 'sawtooth', 0.05, i * 0.3)); // the motor revs
    if (flipped(drunk())) toast('🥴 Left is a social construct. (Your controls are backwards.)');
    else if (drunk() >= 2) toast('🍸 *hic* Your leaning is running a little late tonight.');
    render();
  }

  // runs every frame from the 3D ring, so pausing the room pauses the ride too
  function tick(dt) {
    if (faceAfter && --faceAfter.n <= 0) {
      const fp = world()?.fp;
      if (fp) [fp.yaw, fp.pitch] = [faceAfter.yaw, faceAfter.pitch];
      faceAfter = null;
    }
    if (phase !== 'ride') return;
    if (ring.climbing || ring.saving) return hud(); // the motor waits till you're on (or back on: 🐂 regrip)
    const d = drunk();
    // (the grabbed mouse leans you, and you come back upright by yourself once you stop pushing)
    mouseLean *= Math.exp(-dt * 0.9);
    // (a drag that the grabbed mouse cut short never hears its button come up: it's over)
    if (drag && document.pointerLockElement) drag = null;
    let raw = drag ? drag.u : clamp1(keys.r - keys.l + mouseLean);
    if (flipped(d)) raw = -raw;
    lagged.push([ride.t, raw]);
    const due = ride.t - inputLag(d);
    while (lagged.length > 1 && lagged[1][0] <= due) lagged.shift();
    if (rig === 'tilt') ride.luck = 1e6; // (a buck nobody survives)
    const landed = step(ride, dt, lagged[0][0] <= due ? lagged[0][1] : 0);
    if (landed) rig = '';
    if (rig === 'throw' && bucking(ride.t) > 0.5) (ride.over = 'thrown'), (rig = '');
    if (landed) {
      ring.buck(landed.dir, landed.tilt);
      sound.blip(70, 0.18, 'square', 0.12);
      sound.blip(1200 + stage * 300, 0.06, 'triangle', 0.05, 0.04); // still a slot machine at heart: ding
    }
    // 🐂 Bull Whisperer: falling, and you grab the handlebar once more
    const side = ride.over === 'tilt' ? Math.sign(ride.shove) || 1 : Math.sign(ride.x) || 1;
    if (ride.over && ride.over !== 'cap' && regrip(powerups.deck() ?? { has: () => false }, ride)) {
      ring.regrip(side);
      jump = false;
      lagged = [];
      letGo();
      ring.lean = 0;
      warned = 0;
      acted('whisperer', { line: ride.saved === 'tilt' ? 'Still on! What it pays now is card money' : 'Falling? Not today', from: onBull() });
      banner('GOTCHA! 🤠', 'win');
      [220, 294, 370, 440, 587].forEach((f, i) => sound.blip(f, 0.14, 'sawtooth', 0.05, 0.35 + i * 0.09)); // up, up, up
      sound.blip(82, 0.5, 'sine', 0.16); // …says the bull
      return hud();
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
    const due = Math.floor(bet * m);
    // (saved from a buck nobody survives: the whole payout's the card's, so it keeps to today's cap)
    const byCard = due > 0 && ride.saved === 'tilt';
    const back = byCard ? powerups.money(due, 'whisperer') : due;
    if (byCard && back) acted('whisperer', { amount: back, line: back < due ? "All that's left under today's cap" : 'The bull says sorry', from: onBull() });
    if (byCard && back < due) spent('whisperer');
    const net = back - bet;
    ring.warn = 0;
    if (back) adjust(back);
    onRide?.({ net, staked: bet, multiple: back / bet });
    if (kind === 'thrown' || kind === 'tilt') {
      thrown = { dir: kind === 'tilt' ? Math.sign(ride.shove) || 1 : Math.sign(ride.x) || 1, until: performance.now() + 2500 };
      ring.throwOff(thrown.dir);
      emit('rodeo', { type: 'thrown' });
      banner(kind === 'tilt' ? 'TILT!' : 'THROWN!', 'lose');
      toast(pick(SAY[kind]));
      [900, 700, 520, 380, 260].forEach((f, i) => sound.blip(f, 0.1, 'triangle', 0.09, i * 0.08)); // wheeee
      sound.boom(0.4, 0.75); // flump
    } else {
      ring.jumpOff();
      banner(`×${m.toFixed(2)}`, 'win');
      toast(`${pick(SAY[kind === 'cap' ? 'cap' : 'cashed'])} ${money(back)} back.`);
      if (back) sound.cash();
      if (net > 0) celebrate({ net, level: winLevel(net, bet), origin: { x: innerWidth / 2, y: innerHeight * 0.45 } });
    }
    render();
    doneTimer = setTimeout(() => {
      if (!el) return;
      phase = 'bet';
      ride = null;
      bet = Math.min(lastBet, Math.floor(getBalance()));
      landHere();
      ring.release();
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
  // 🖱️ the casino keeps the mouse grabbed: on the bull, its sideways movement is your lean
  // (room.wantsMouse below tells the casino it's not your head right now)
  const onLockMove = (e) => {
    if (phase !== 'ride' || !document.pointerLockElement || !ring?.wing) return;
    mouseLean = clamp1(mouseLean + (e.movementX || 0) / LOCK_PX);
  };

  /** What your keys and mouse do right now, for the controls card in the corner (controls.js). */
  function controls() {
    if (!el) return [];
    if (phase === 'ride')
      return [
        ['Mouse ← →', 'lean against the bucks'],
        ['A / D', 'or lean with the keys'],
        ['Space', 'JUMP OFF: cash out now'],
      ];
    if (phase === 'done') return [['Mouse', 'look around'], ['Wait', 'back on your feet in a moment']];
    if (atBooth())
      return [
        ['Click', 'chips on the counter, then CLIMB ON'],
        ['Space', 'climb on'],
        ['WASD', 'walk round the ring'],
        ['Mouse', 'look around'],
      ];
    return [
      ['WASD', 'walk round the ring · Shift runs'],
      ['Booth', 'pay at the counter to ride'],
      ['Mouse', 'look around'],
    ];
  }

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
      if (phase === 'bet' && !atBooth()) return; // (you pay at the booth, the way you would for a real one)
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
    addEventListener('keyup', keyUp);
    addEventListener('blur', letGo);
    document.addEventListener('mousemove', onLockMove);
    onOpen?.();
    ring = new RodeoRing($('.rd-stage'), look());
    ring.onTick = tick;
    // in the casino: on the bull the mouse is your lean, not your head; and the card says what's what
    ring.wantsMouse = () => phase === 'ride';
    ring.controls = controls;
    // the hay wall round the back of the ring, the bull, and the soft piles you land in
    view3d = immerse(ring, el, {
      // 🚶 walk round the ring between rides. You pay at the booth (its console's set into the
      // counter); climbing on puts you in the saddle, seeing through your own eyes
      walk: { floor: 0, eye: EYE, speed: 3, run: 6.5, back: 1.8, bounds: { circle: [0, 0, 10.5] }, colliders: RING_COLLIDERS },
      canWalk: () => phase === 'bet',
      onExit: () => close(),
      // F twice mid-ride: you jump off, at whatever the multiplier says (world.js standUp)
      quit: () => cashOut(),
      quitSay: 'you jump off',
      state: () => `${phase}|${ride ? Math.floor(ride.t * 2) : ''}|${ring?.climbing ? 1 : 0}`,
      panels: [
        { sel: '.rd-bottom', at: booth(0, 1.37, 0.12).toArray(), world: true, width: 0.95, px: 640, tilt: 0.85, stand: false, glow: 0xffa040 },
        { sel: '.rd-title', at: booth(0, 2.72, -0.2).toArray(), world: true, width: 1.1, px: 330, tilt: -0.05, stand: false, glow: 0xffa040 },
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
    // the how-to, once: when you're in the ring (in the casino it's built as you come near, not in)
    if (!met) {
      met = true;
      const hint = () => {
        if (!el) return (met = false);
        if (inWorld() && here()?.id !== 'rodeo') return setTimeout(hint, 500);
        toast(`🐂 Pay at the booth, climb on, lean against the bucks (${inWorld() ? 'move the mouse' : 'drag'}, or ←/→). Space jumps off before it throws you.`);
      };
      setTimeout(hint, 700);
    }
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
    faceAfter = null;
    clearTimeout(doneTimer);
    removeEventListener('keyup', keyUp);
    removeEventListener('blur', letGo);
    document.removeEventListener('mousemove', onLockMove);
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
    showBalance,
    /** 🎲 what friends see: you on the bull (rodeo3d.js watch), how hard it's going, you flying off it */
    shared: () => {
      if (!ring) return null;
      const off = performance.now() < thrown.until ? thrown.dir : 0;
      const ride = ring.riding || ring.climbing;
      return ride || off ? { g: 'rodeo', ride, stage: ring.stage, lean: ring.lean, off } : null;
    },
    /** 🧪 casino.rodeo().next('tilt' | 'throw'): the next buck's one nobody survives, or you slide off half a second in */
    next: (how = 'tilt') => ((rig = how), `next: ${how}`),
    get ride() {
      return ride && { ...ride };
    },
    /** the phone or settings opened over the ring: stop drawing it (and the ride with it) */
    pause: () => (ring?.pause(), letGo()),
    resume: () => ring?.resume(),
  };
}
