// 🌀 THE BLACKOUT DREAM: already Wasted and you take one more? You slump onto the felt, the casino
// swims and stretches and folds away, and you fall out of a purple-gold sky onto a roulette wheel
// the size of a planet. You are the ball, and you see it from inside: roll (WASD), look round (the
// mouse), bounce off Grandma's knitting needles, and settle into a pocket before the countdown ends.
// It pays dream money: 35× a dream chip, capped at $500, once per real day (0 means you dreamt you
// were the house, and the house keeps most of it). The waiter comes over for once and offers you a
// drink. Taking it wakes you up, obviously. Then: white, and the hotel room the morning after.
//
// It's the casino's own renderer that draws the dream (world.js takeScreen), on the whole window.
// The dream's built a piece at a time while you're passing out, its shaders compiled in the
// background; under the white at the end, the hotel you wake up in is got ready a bit at a time
// and the casino's first frame back is drawn a piece a frame (primeWorld) before your eyes open:
// no second canvas, no freeze on the way in or out.

import * as THREE from 'three';
import { DreamScene } from './dream3d.js';
import { emit } from './events.js';
import * as powerups from './powerups.js';
import { paidOut } from './cardfx3d.js';
import { drawPaper, dreamCross, tagAt, bigCard } from './paper3d.js';
import { frameHooks, takeScreen, primeWorld, getRenderer, world, wingById, allWings } from './world.js';
import { DREAM_S, RED, PRIZE_CAP, prizeFor, stakeFor, capped, oddsFor, pocketAt } from './dream-math.js';

const money = (n) => '$' + Math.round(n).toLocaleString('en-US');
const today = () => new Date().toDateString();
const clamp1 = (v) => Math.max(-1, Math.min(1, v));
const STICK_PX = 60; // touch: drag your thumb this far for full tilt
const LOOK = 0.0022; // the mouse, grabbed: the same as on the casino floor
const DRAG_LOOK = 0.006; // a drag (touch, or a mouse the browser won't let us grab)
const OFFER_MS = 7000; // how long the waiter waits (a personal record)
const WARP_MS = 1700; // the casino swims away while the dream's put together behind your eyelids
const BUILD_MAX_MS = 4500; // shaders still not ready after this? dream anyway: better a hitch than never
const MOVE = { KeyW: [0, 1], ArrowUp: [0, 1], KeyS: [0, -1], ArrowDown: [0, -1], KeyA: [-1, 0], KeyD: [1, 0] };
const TURN = { ArrowLeft: -1, KeyQ: -1, ArrowRight: 1, KeyE: 1 };
const CHIMES = [392, 440, 523, 587, 659, 784]; // G major pentatonic, played underwater
const COMPILE_MAX_MS = 8000; // the hotel's shaders on a cold start: worth waiting for, under the white, but not forever
const SLICE_MS = 6; // the morning's GPU chores: this much a task
const REST_MAX_MS = 1200; // …and this long at most for the rest of the casino's
const PRIME_MAX_MS = 1500; // the casino's first frame, a piece a frame: done by now, whatever's left
const colour = (n) => (n === 0 ? '🟢' : RED.has(n) ? '🔴' : '⚫');
const BLANK = new THREE.Scene();
const NO_PLANES = [];
const HOLD = () => {}; // the white's up: nothing drawn, nothing moves

/**
 * @param isIdle    () => bool: nothing else going on (never mid-spin, never over fx, never in a room)
 * @param hangover  { wakeUpNow, whenDone }: you wake up in the hotel room
 * @param give      (amount, from) => void: dream money, flown to your rack once you're up
 * @param look      () => your character (the waiter borrows your face shape, it's a dream)
 */
export function createDream({ store, sound, toast, booze, hangover, give, isIdle, look }) {
  let el = null;
  let scene = null;
  let phase = 'off'; // warp | fall | play | end | waking
  let left = 0;
  let clock = -1; // …as it says on its tag
  let drone = 0;
  let offerTimer = 0;
  let prize = 0; // tonight's dream money, paid once you're out of the hotel room
  let more = 0; // 🌀 …how much of that's your card's doing
  let lucid = false; // …and whether it had a say at all
  let closed = false; // your eyes are shut (the iris has closed on the casino)
  let compiled = false; // the dream's shaders are ready
  let warpHook = null;
  const keys = new Set();
  let drag = null; // looking round by dragging: { id, lx, ly, moved, touch }
  let stick = null; // touch: the left of the screen is a stick to roll with: { id, x0, y0, x, y }
  const timers = [];
  const later = (ms, fn) => timers.push(setTimeout(fn, ms));
  const $ = (s) => el.querySelector(s);
  const stage = () => el?.querySelector('.dm-stage');
  const locked = () => !!el && document.pointerLockElement === stage();
  const touchy = matchMedia('(pointer: coarse)').matches;

  // ---------- 🕹️ rolling and looking ----------
  function steer() {
    if (!scene) return;
    let x = 0, y = 0, turn = 0;
    keys.forEach((k) => {
      if (MOVE[k]) (x += MOVE[k][0]), (y += MOVE[k][1]);
      if (TURN[k]) turn += TURN[k];
    });
    if (stick) (x += stick.x), (y += stick.y);
    const len = Math.hypot(x, y);
    if (len > 1) (x /= len), (y /= len);
    scene.steer(x, y, clamp1(turn));
  }
  // the casino doesn't hear your keys while you're asleep (Space would spin the wheel). Key-ups
  // still get through (bar Space's), so nothing pressed before you passed out stays held down
  const onKey = (e) => {
    const down = e.type === 'keydown';
    if (down || e.code === 'Space') e.stopPropagation();
    const ours = e.code in MOVE || e.code in TURN;
    if (ours || e.code === 'Space' || e.code === 'KeyF') e.preventDefault();
    if (down && e.code === 'KeyF' && !e.repeat) takeDrink();
    if (!ours) return;
    down ? keys.add(e.code) : keys.delete(e.code);
    steer();
  };
  const onBlur = () => (keys.clear(), (drag = stick = null), steer());
  const awake = () => phase === 'fall' || phase === 'play' || phase === 'end';

  // the canvas point under a screen point, -1..1 each way
  function ndc(cx, cy) {
    const r = getRenderer().domElement.getBoundingClientRect();
    return [((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1];
  }
  // clicking (or tapping) the waiter takes the drink
  function tryPick(x, y) {
    if (phase !== 'play' || !scene?.pick(x, y)) return false;
    takeDrink();
    return true;
  }
  const onDown = (e) => {
    if (!awake()) return;
    const st = e.currentTarget;
    if (e.pointerType === 'mouse') {
      if (e.button !== 0) return;
      if (locked()) return void tryPick(0, 0); // the crosshair's in the middle
      if (tryPick(...ndc(e.clientX, e.clientY))) return;
      drag = { id: e.pointerId, lx: e.clientX, ly: e.clientY, moved: 0 };
      st.setPointerCapture?.(e.pointerId);
      // grab the mouse: looking round is just moving it, like on the casino floor
      try {
        st.requestPointerLock?.()?.catch?.(() => {});
      } catch {}
      return;
    }
    // touch: your left thumb rolls you, the rest of the screen is your eyes
    if (!stick && e.clientX < innerWidth * 0.4) stick = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: 0, y: 0 };
    else if (!drag) drag = { id: e.pointerId, lx: e.clientX, ly: e.clientY, moved: 0, touch: true };
    else return;
    st.setPointerCapture?.(e.pointerId);
  };
  const onMove = (e) => {
    if (stick && e.pointerId === stick.id) {
      stick.x = clamp1((e.clientX - stick.x0) / STICK_PX);
      stick.y = clamp1(-(e.clientY - stick.y0) / STICK_PX);
      return steer();
    }
    if (!drag || e.pointerId !== drag.id || locked()) return;
    if (e.pointerType === 'mouse' && !e.buttons) return void (drag = null);
    const dx = e.clientX - drag.lx, dy = e.clientY - drag.ly;
    drag.lx = e.clientX;
    drag.ly = e.clientY;
    drag.moved += Math.abs(dx) + Math.abs(dy);
    scene?.look(dx * DRAG_LOOK, dy * DRAG_LOOK);
  };
  const onUp = (e) => {
    if (stick && e.pointerId === stick.id) {
      stick = null;
      return steer();
    }
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag;
    drag = null;
    if (d.touch && d.moved < 10) tryPick(...ndc(e.clientX, e.clientY)); // a tap
  };
  const onMouse = (e) => locked() && scene?.look(e.movementX * LOOK, e.movementY * LOOK);
  const onLock = () => el?.classList.toggle('locked', locked());

  function listen(on) {
    const add = on ? 'addEventListener' : 'removeEventListener';
    window[add]('keydown', onKey, true);
    window[add]('keyup', onKey, true);
    window[add]('blur', onBlur);
    document[add]('mousemove', onMouse);
    document[add]('pointerlockchange', onLock);
  }

  // ---------- 🏷️ what there is to read (tags in the dream itself: paper3d.js) ----------
  // 🌀 Lucid Dreamer: twice the odds and twice the cap. What's over the usual comes out of what your
  // cards may still pay today
  const dreamCap = () => powerups.fx('lucid')?.prize ?? PRIZE_CAP;
  const extraFor = (n) => prizeFor(n, dreamCap()) - prizeFor(n);
  function hud(n) {
    if (!el || n == null) return;
    const free = store.get('fr.dream', '') !== today();
    const what = n === 0 ? 'you, but the house: it keeps most of it' : `dream chip ${money(stakeFor(n))} × ${oddsFor(dreamCap())}${capped(n, dreamCap()) ? ', capped' : ''}`;
    tagAt('dream-pocket', `<b>${colour(n)} ${n}</b>  ${what} · <em>${free ? money(prizeFor(n) + Math.min(extraFor(n), powerups.capLeft())) : 'already spent today'}</em>`, { y: -0.76, k: 0.04, dream: true });
  }

  /** Pass out. Returns false (and you just keep drinking) if anything else is going on. */
  function start() {
    const W = world();
    const r = getRenderer();
    if (el || !W || !r || !isIdle()) return false;
    try {
      scene = new DreamScene(r, { env: W.scene.environment, look: look?.() || {}, hall: W });
    } catch (e) {
      console.warn('🌀 no dream tonight', e);
      scene = null;
      return false;
    }
    phase = 'warp';
    closed = compiled = false;
    el = document.createElement('div');
    el.className = 'dm';
    el.innerHTML = `
      <div class="dm-stage"></div>
      <div class="dm-tunnel"><b>…</b></div>
      <div class="dm-white"></div>`;
    document.body.appendChild(el);
    // asleep counts as "the morning after" for everyone who checks (Dave, the waiter, the phone)
    document.body.classList.add('dreaming', 'hangover-on');
    const st = stage();
    st.addEventListener('pointerdown', onDown);
    st.addEventListener('pointermove', onMove);
    st.addEventListener('pointerup', onUp);
    st.addEventListener('pointercancel', onUp);
    st.addEventListener('contextmenu', (e) => e.preventDefault());
    listen(true);
    sound.blip(220, 1.6, 'sine', 0.12);
    sound.blip(110, 2.4, 'sine', 0.12, 0.5);
    requestAnimationFrame(() => el?.classList.add('closing'));

    // 🌊 the casino swims: you slump towards the felt and the room stretches away from you
    const t0 = performance.now();
    warpHook = () => warp((performance.now() - t0) / 1000);
    frameHooks.push(warpHook);
    // meanwhile the dream is put together a piece per task (never a whole dream in one frame)
    setTimeout(buildMore, 0);
    later(WARP_MS, () => ((closed = true), dreamIn()));
    later(WARP_MS + BUILD_MAX_MS, () => ((compiled = true), dreamIn()));
    return true;
  }

  function warp(t) {
    const W = world();
    const cam = W.camera;
    const k = Math.min(1, t / (WARP_MS / 1000));
    const e = k * k * (3 - 2 * k);
    const calm = document.body.classList.contains('reduce-motion');
    // (you slump, you don't fall through the floor: a casino seen from under the table, or from a
    // fish-eye, is a lot of things drawn for the first time, and that's a hitch on the way down)
    cam.position.y -= 1.4 * e;
    cam.rotation.x += (-0.85 - cam.rotation.x) * e;
    if (!calm) {
      cam.rotation.z += 0.5 * e * e;
      cam.rotation.y += Math.sin(t * 2.6) * 0.08 * e;
    }
    cam.fov = W.baseFov + (calm ? 6 : 18) * e * e;
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
  }
  function unwarp() {
    if (!warpHook) return;
    const i = frameHooks.indexOf(warpHook);
    if (i >= 0) frameHooks.splice(i, 1);
    warpHook = null;
    const W = world();
    W.camera.fov = W.baseFov;
    W.camera.updateProjectionMatrix();
  }

  function buildMore() {
    if (phase !== 'warp' || !scene) return;
    let more;
    try {
      more = scene.buildNext();
    } catch (e) {
      console.warn('🌀 the dream fell apart', e);
      return bail();
    }
    if (more) return void setTimeout(buildMore, 0);
    scene.ready().then(() => ((compiled = true), dreamIn()));
  }

  // eyes shut, dream built, shaders ready: the casino hands its eyes over
  function dreamIn() {
    if (phase !== 'warp' || !closed || !compiled || !scene?.built) return;
    unwarp();
    phase = 'fall';
    document.body.classList.add('dream-world');
    scene.onLanded = landed;
    scene.onTick = tick;
    scene.onPocket = (n) => (hud(n), sound.blip(1200 + n * 20, 0.04, 'sine', 0.03));
    scene.onBonk = (v) => sound.blip(1700 + Math.random() * 500, 0.05, 'triangle', Math.min(0.14, 0.03 + v * 0.015));
    scene.onOffer = offer;
    scene.start();
    const s = scene;
    let broke = false;
    takeScreen((dt) => {
      if (broke) return;
      try {
        s.frame(dt);
        drawPaper(getRenderer(), s.camera, true); // (what there is to read in a dream: tags, and the crosshair)
      } catch (e) {
        // a nightmare: you wake up instead (once, not a warning every frame)
        broke = true;
        console.warn('🌀 the dream broke', e);
        bail();
      }
    });
    el.classList.add('open');
    sound.blip(55, 5, 'triangle', 0.08);
    drone = setInterval(() => {
      const f = CHIMES[(Math.random() * CHIMES.length) | 0];
      sound.blip(f, 2.6, 'sine', 0.04);
      if (Math.random() < 0.35) sound.blip(f / 4, 4, 'triangle', 0.05);
    }, 1300);
  }

  function landed() {
    phase = 'play';
    left = DREAM_S;
    clock = -1;
    el.classList.add('playing');
    dreamCross(true);
    tagAt('dream-hint', touchy ? 'You are the ball. <b>Left thumb</b> rolls · <b>drag</b> to look · stop in a pocket to settle' : 'You are the ball. <b>WASD</b> roll · <b>mouse</b> looks (click to grab it) · stop in a pocket to settle', { y: -0.88, k: 0.032, dream: true });
    sound.blip(180, 0.25, 'sine', 0.15);
    sound.blip(120, 0.3, 'sine', 0.1, 0.12);
    hud(pocketAt(scene.state));
  }

  function tick(dt) {
    if (phase !== 'play') return;
    left -= dt;
    const shown = Math.max(0, Math.ceil(left));
    if (clock !== shown) {
      clock = shown;
      tagAt('dream-time', `⏳ <b>${shown}</b>`, { y: -0.62, k: shown <= 5 ? 0.075 : 0.055, px: 40, dream: true });
      if (shown <= 5 && shown > 0) sound.blip(660, 0.5, 'sine', 0.05);
    }
    const s = scene.state;
    if (s.settled != null) end(s.settled, true);
    else if (left <= 0) end(pocketAt(s), false); // the dream decides for you
  }

  // ---------- 🤵 the waiter, for once ----------
  function offer() {
    if (phase !== 'play') return;
    tagAt('dream-offer', `🍸 The waiter's brought you a drink. ${touchy ? '<b>Tap him</b>' : '<b>F</b>, or <b>click him</b>,'} to take it`, { y: -0.48, k: 0.036, dream: true });
    sound.clink();
    offerTimer = setTimeout(() => {
      if (!el || phase !== 'play') return;
      tagAt('dream-offer', '');
      scene.waiterOffers(false);
    }, OFFER_MS);
  }
  function takeDrink() {
    if (phase !== 'play' || !scene?.offering) return;
    sound.clink();
    scene.waiterOffers(false);
    end(null, false);
  }

  // ---------- 💤 the end of the dream ----------
  function end(n, settled) {
    phase = 'end';
    clearTimeout(offerTimer);
    keys.clear();
    stick = null;
    scene.steer(0, 0, 0);
    tagAt('dream-offer', '');
    prize = more = 0;
    lucid = false;
    let card;
    if (n == null) {
      card = { head: '🍸 You took the drink.', text: 'You drank in your sleep. That woke you right up.' };
    } else {
      scene.finish(n);
      const free = store.get('fr.dream', '') !== today();
      if (free) {
        prize = prizeFor(n);
        more = powerups.money(extraFor(n), 'lucid');
        lucid = extraFor(n) > 0;
        prize += more;
        store.set('fr.dream', today());
      }
      const how = n === 0
        ? 'You dreamt you were the house. The house keeps most of it.'
        : `Straight up. ${money(stakeFor(n))} dream chip, paid ${oddsFor(dreamCap())}×${capped(n, dreamCap()) ? ' (the pit boss capped it)' : ''}.${lucid && more < extraFor(n) ? " Today's card money is all paid out, though." : ''}`;
      card = {
        head: `${colour(n)} ${n}${settled ? '' : ' (the dream picked)'}`,
        text: how,
        foot: prize ? `+${money(prize)}` : 'Dream money only spends once a day.',
      };
      sound.cash();
      if (prize) sound.win(1);
    }
    for (const id of ['time', 'pocket', 'hint']) tagAt('dream-' + id, '');
    dreamCross(false);
    bigCard('dream', card, { dream: true });
    emit('dream', { pocket: n, prize, settled });
    later(3400, () => el?.classList.add('white'));
    later(4800, wake);
  }

  // something broke while the dream was being put together: you just wake up instead
  function bail() {
    prize = more = 0;
    lucid = false;
    el?.classList.add('white');
    later(1400, wake);
  }

  function wake() {
    if (!el || phase === 'waking') return;
    phase = 'waking';
    for (const id of ['time', 'pocket', 'hint', 'offer']) tagAt('dream-' + id, '');
    dreamCross(false);
    bigCard('dream', null);
    clearInterval(drone);
    clearTimeout(offerTimer);
    listen(false);
    if (locked()) document.exitPointerLock?.();
    keys.clear();
    drag = stick = null;
    unwarp();
    // the white's all there is now: the dream stops drawing, and the casino waits a moment longer
    takeScreen(HOLD);
    const drinks = booze.count();
    booze.sober(99); // you slept it off. mostly.
    // the hotel room's put together under the white (hangover-on stays: the morning has it)
    hangover.wakeUpNow({ drinks }, 'left');
    const owed = prize;
    const [gold, mine] = [more, lucid];
    if (owed) hangover.whenDone(() => (give(owed, { x: innerWidth / 2, y: innerHeight / 2 }), toast(`🌀 Dream money: +${money(owed)}. Nobody can explain it.`), mine && paidOut('lucid', gold, { line: 'You drove that dream' })));
    const dying = el;
    setTimeout(() => {
      try {
        scene?.dispose();
      } catch {}
      scene = null;
      // (the casino's canvas goes back to its own size now, while nobody's looking)
      document.body.classList.remove('dreaming', 'dream-world');
      morning(wingById('hotel'))
        .catch((e) => console.warn('🌅 the morning skipped a step', e))
        .then(() => eyesOpen(dying));
    }, 0);
  }

  // 🌅 everything the casino's first look at the morning would cost, paid under the white a bit at a
  // time: the hotel's shaders compiled (as it's seen from the hall and from your bed), their first
  // use, the pictures up on the GPU; then the casino's first frame, a piece a frame (primeWorld)
  async function morning(w) {
    const r = getRenderer();
    const W = world();
    if (!r || !W) return;
    const t0 = performance.now();
    if (w?.room?.scene) {
      await Promise.race([Promise.all([compileFor(r, w, w.planes), compileFor(r, w, NO_PLANES)]), wait(COMPILE_MAX_MS)]);
      await settleGPU(r, [w.room.scene], t0 + COMPILE_MAX_MS + 1000);
    }
    // (and the hall: a picture that changed while you slept. The other rooms, only their shaders'
    // first use: their pictures go up when you first walk in, as they always have)
    await settleGPU(r, [W.scene], performance.now() + REST_MAX_MS);
    const rooms = allWings().filter((x) => x !== w && x.room?.scene && !x.room.paused).map((x) => x.room.scene);
    await settleGPU(r, rooms, performance.now() + REST_MAX_MS, false);
  }
  const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));

  // a room's shaders compiled in the background, as it'll be drawn (those clipping planes): a task
  // of its own, not the one the room was built in
  function compileFor(r, w, planes) {
    return new Promise((ok) =>
      setTimeout(() => {
        const room = w.room;
        if (!room?.scene) return ok();
        try {
          r.clippingPlanes = planes;
          r.render(BLANK, w.rc); // (an empty draw sets the renderer up with those planes)
          r.compileAsync(room.scene, w.rc).then(ok, ok);
        } catch {
          ok();
        } finally {
          r.clippingPlanes = NO_PLANES;
        }
      }, 0)
    );
  }

  // A scene's GPU side, before anyone looks at it: its pictures uploaded, and each of its shader
  // programs asked what's in it (three does that the first time a program's used: a dozen
  // programs is a dozen waits, all in that one frame). A few at a time, a short task each; a
  // program that's still compiling waits its turn (asked now, it'd hold everything up till it's done)
  function settleGPU(r, scenes, until, pics = true) {
    const jobs = [];
    const seen = new Set();
    const tex = (t) => pics && t?.isTexture && !t.isRenderTargetTexture && !t.isVideoTexture && !seen.has(t) && (seen.add(t), jobs.push(t));
    try {
      for (const s of scenes)
        s.traverse((o) => {
          for (const m of [].concat(o.material || [])) {
            if (!m || seen.has(m)) continue;
            seen.add(m);
            for (const k in m) tex(m[k]);
            if (m.uniforms) for (const k in m.uniforms) tex(m.uniforms[k]?.value);
            const progs = r.properties.get(m).programs;
            if (progs) for (const p of progs.values()) if (!seen.has(p)) seen.add(p), jobs.push(p);
          }
        });
    } catch (e) {
      console.warn('🌅 the morning skipped a step', e);
      return Promise.resolve();
    }
    return new Promise((done) => {
      const run = () => {
        const t0 = performance.now();
        let stuck = 0;
        while (jobs.length && stuck < jobs.length && performance.now() - t0 < SLICE_MS) {
          const j = jobs.shift();
          try {
            if (j.isTexture) r.initTexture(j);
            else if (j.isReady?.() === false) {
              jobs.push(j); // still compiling: later
              stuck++;
              continue;
            } else j.getUniforms?.();
          } catch {}
          stuck = 0;
        }
        if (!jobs.length || performance.now() > until) return done();
        setTimeout(run, stuck ? 30 : 0);
      };
      setTimeout(run, 0);
    });
  }

  // the casino's first frame, a piece a frame, still under the white; then your eyes open
  function eyesOpen(dying) {
    let step = 0;
    const t0 = performance.now();
    takeScreen((dt) => {
      let more = false;
      try {
        more = primeWorld(step++, dt) && performance.now() - t0 < PRIME_MAX_MS;
      } catch (e) {
        console.warn('🌅 the morning came all at once', e);
      }
      if (more) return;
      takeScreen(null);
      el = null;
      phase = 'off';
      timers.splice(0).forEach(clearTimeout);
      dying.classList.add('waking');
      setTimeout(() => dying.remove(), 1400);
    });
  }

  return { start, active: () => !!el };
}
