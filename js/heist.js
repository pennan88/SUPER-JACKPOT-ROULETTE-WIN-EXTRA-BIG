// 🦹 DAVE'S BIG SCORE: once you've met Dave and played a while, he texts "bro. i have a plan 🦹".
// Over a few texts you put a crew together (Grandma drives, Marco the courier is the inside man,
// your date keeps lookout), each with a perk on the night. Then the night itself, behind the door
// marked STAFF ONLY, from your own eyes: Dave hands you a balaclava (take it), 🔦 a laser corridor
// comes at you, 🔐 the vault dial (the code is your last 3 roulette numbers, on a napkin taped to the
// door, under a beer stain: grab the dial and turn it), and 🛵 the getaway down the casino aisle on
// the back of Grandma's scooter. The heat and the clock are on your watch. Get away clean and the
// loot is yours (minus Dave's cut, which he'll "owe" you), plus the balaclava. Get caught and
// security walks you out, roulette's off for a minute, and Dave? Dave always gets away.
// The maths, and the group chat's state machine, live in heist-math.js.

import { HeistScene } from './heist3d.js';
import { celebrate, winLevel, fxActive } from './fx.js';
import { emit, on } from './events.js';
import { acted, spent } from './cardfx3d.js';
import { toWorld } from './world.js';
import * as powerups from './powerups.js';
import * as M from './heist-math.js';

const money = (n) => '$' + Math.round(n).toLocaleString('en-US');
const pick = (a) => a[(Math.random() * a.length) | 0];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const LEFT = ['ArrowLeft', 'KeyA'];
const RIGHT = ['ArrowRight', 'KeyD'];
const UP = ['ArrowUp', 'KeyW', 'Space'];
const DOWN = ['ArrowDown', 'KeyS'];
const DRAG_PX = 90; // drag this far to sidestep one unit
const DIAL_KEYS = 1.4; // radians per second with the arrow keys
const BAN_MS = 60e3;
const NITRO = { secs: 3, times: 2.2 }; // 🛵 Grandma's Turbo: this long, this much faster (and nothing stops you)
const WALK_OUT = 12000; // how long the end stands there before you're let go anyway

// ---------- 💬 what Dave says in the group chat (it's just you and Dave. he calls it the group chat.) ----------
const ASK = {
  grandma: () => 'ok first we need a getaway driver. ur grandma. the scooter does 9mph downhill 🛵',
  marco: () => 'next: inside man. Marco. the food guy. he has been in every room in this casino. EVERY room',
  date: (n) => `last thing. we need a lookout. what about ${n}? 👀`,
  ready: () => 'ok. tonight. vault behind the slots. i have the code on a napkin. u ready? 🦹',
};
const ANSWER = {
  pitch: { in: 'YES. ok. ok ok ok. hear me out' },
  grandma: {
    yes: 'she said yes before i finished the sentence. she already owns a balaclava. didnt ask',
    no: 'fine. i will drive. ive had 4 beers so thats 4 reasons to go fast',
  },
  marco: {
    yes: 'marco says he can put the lasers on eco mode. for a kebab 🥙',
    no: 'ok. lasers on full power then. cool cool cool',
  },
  date: {
    yes: (n) => `${n} is in. ${n} has done this before?? we dont talk about it`,
    no: (n) => `${n} read that over ur shoulder. ${n} is NOT happy u didnt ask 💔`,
  },
};
const WAIT = ['ok but the vault isnt gonna rob itself. (i asked. it wont.)', 'take ur time. (please hurry)', 'grandma is idling the scooter. she says hurry up'];
const PERK_TEXT = {
  grandma: ['👵 Grandma', 'drives', '+1 life on the getaway'],
  marco: ['🛵 Marco', 'inside man', 'lasers on eco mode'],
  date: ['💋 {n}', 'lookout', 'hits draw less heat'],
};
// what your keys and mouse do, stage by stage (the controls card, top right)
const ROWS = {
  intro: [['Click', 'the balaclava Dave is holding out'], ['Enter', 'pull it on']],
  lasers: [['A D / ← →', 'sidestep · or drag'], ['W / Space', 'jump the low lasers · or swipe up'], ['S / ↓', 'duck the high ones · or swipe down']],
  dial: [['Drag', 'grab the dial and turn it'], ['A D / ← →', 'turn it'], ['Wheel', 'one number a click'], ['Hold', 'on the clunk till the lamp goes green']],
  getaway: [['A D / ← →', 'steer round them'], ['Swipe / tap', 'a side']],
  nitro: [['A D / ← →', 'steer round them'], ['Space / the red button', "Grandma's Turbo, once"], ['Swipe / tap', 'a side']],
  end: [['Click / Enter', 'walk out']],
};

/**
 * @param lastNumbers () => your recent roulette numbers, newest first (the vault code)
 * @param typicalBet  () => what you usually bet (the loot scales with it)
 * @param adjust      (delta) => chips in or out
 * @param isIdle      () => nothing going on at the table: Dave may text
 * @param canStart    () => nothing mid-spin, mid-hand or mid-fx: the night may begin
 * @param grantHat    () => add the balaclava to your owned items (true if it's new)
 * @param onOpen / onClose  only one 3D scene renders at a time
 * @param place  the door marked STAFF ONLY, a room of the casino (main.js venues): you walk over
 */
export function createHeist({ store, sound, toast, dave, gf, booze, look, lastNumbers, typicalBet, adjust, isIdle, canStart, grantHat, closePhone, onOpen, onClose, place = null }) {
  const plan = { ...M.newPlan(), ...store.get('fr.heist', {}) };
  const save = () => store.set('fr.heist', plan);
  let typing = false; // Dave is "typing": no answer chips for a sec
  let banUntil = 0;

  // ---------- 💬 the plan ----------
  on('spin', () => plan.step === 'idle' && plan.spins < M.SPINS_NEEDED && (plan.spins++, save()));

  function setStep(step) {
    plan.step = step;
    plan.t = Date.now();
    save();
  }
  function reset(wait) {
    plan.step = 'idle';
    plan.crew = {};
    plan.next = Date.now() + wait;
    plan.spins = 0;
    save();
  }
  /** Dave texts, one line after another, "typing" in between. */
  function say(lines) {
    lines = lines.filter(Boolean);
    typing = true;
    lines.forEach((m, i) =>
      setTimeout(() => {
        if (i === lines.length - 1) typing = false; // the answer chips come back with his last text
        dave.text(m);
      }, 1300 + i * 1700)
    );
  }

  function pitch() {
    setStep('pitch');
    say(['bro. i have a plan 🦹', 'the vault. behind the slots. i know the code. mostly. u in?']);
  }

  /** The answer chips under Dave's thread. */
  function chips() {
    if (typing || el) return [];
    const n = gf.name();
    return ({
      pitch: [['in', "i'm listening 👂"], ['no', 'dave. no.']],
      grandma: [['yes', "she's in 👵🛵"], ['no', 'leave grandma out of this']],
      marco: [['yes', 'get Marco in 🛵'], ['no', "we don't need Marco"]],
      date: [['yes', `${n} is in 💋`], ['no', `keep ${n} out of it`]],
      ready: [['go', "LET'S GO 🦹"], ['wait', 'not yet']],
    }[plan.step] || []).map(([id, m]) => ({ id, m }));
  }

  function answer(id) {
    const s = plan.step;
    const n = gf.name();
    plan.t = Date.now();
    save();
    if (s === 'pitch' && id === 'no') {
      reset(M.ROB_MS);
      return say(['fine i asked Rob']);
    }
    if (s === 'ready') {
      if (id === 'wait') return say([pick(WAIT)]);
      if (!canStart()) return say(['finish what ur doing first. i will wait. (5 mins max)']);
      typing = true;
      dave.text('🦹🦹🦹 see u there');
      return setTimeout(() => ((typing = false), canStart() ? start() : say(['ok finish that first. then we rob'])), 1200);
    }
    if (['grandma', 'marco', 'date'].includes(s)) plan.crew[s] = id === 'yes';
    if (s === 'date' && id === 'no') gf.nudge(-12);
    const a = ANSWER[s]?.[id];
    const next = M.nextStep(s, gf.dating());
    setStep(next);
    say([typeof a === 'function' ? a(n) : a, ASK[next](n)]);
  }
  dave.setStory({ chips, pick: answer });

  // he checks in now and then: is it time to pitch, or has he given up on you?
  setInterval(() => {
    const now = Date.now();
    if (el || typing) return;
    if (M.ignored(plan, now)) {
      reset(M.ROB_MS);
      if (isIdle()) dave.text('fine i asked Rob');
    } else if (M.canPitch(plan, dave.met(), now) && isIdle() && !dave.here()) pitch();
  }, 20000);

  // ---------- 🌃 the night ----------
  let el = null; // the night's input layer (see-through in the casino: the room is the screen)
  let scene = null;
  // arrive (being walked over) | intro (Dave, the balaclava) | wait (a beat, a blink) | ready (read
  // the instructions) | lasers | dial | getaway | over (just caught / just got away) | end (back at the door)
  let phase = 'arrive';
  let heat = 0;
  let perks = M.perks();
  let crew = {};
  let cor = null; // the corridor's maths
  let dl = null; // the dial's
  let gw = null; // the getaway's
  let keys = { l: false, r: false };
  let drag = null;
  let act = null; // a jump or duck, waiting for the next tick
  let spin = 0; // dial turn from dragging (or the mouse wheel), waiting for the next tick
  let ending = false;
  let boosts = 0; // 🛵 goes on the red button left
  let seen = 0; // 🥽 ghosts shown so far
  let night = 0; // which night it is: a timer from a night that's over does nothing

  const $ = (s) => el.querySelector(s);
  const letGo = () => ((keys = { l: false, r: false }), (drag = null), scene && (scene.lookFree = true));
  /** ms from now, if it's still the same night. */
  function after(ms, fn) {
    const n = night;
    setTimeout(() => n === night && el && fn(), ms);
  }
  const talk = (text, opts) => scene?.talk(text, opts);
  const banner = (text, cls) => scene?.banner(text, cls);

  function crewRows() {
    const n = gf.name();
    return Object.entries(PERK_TEXT).map(([id, [who, role, perk]]) => ({
      t: `${who.replace('{n}', n)} (${role}): ${crew[id] ? perk : id === 'date' && !gf.dating() ? 'single. no lookout' : 'not in'}`,
      ok: !!crew[id],
    }));
  }

  // ---------- 🃏 your power-ups on the night ----------
  /** Somewhere in front of you, in the hall's coordinates (for the cards' sparks). */
  const ahead = (y = -0.3) => {
    if (!scene?.wing) return null;
    const v = scene.camera.position.clone().set(0, y, -2).applyQuaternion(scene.camera.quaternion).add(scene.camera.position);
    return toWorld(scene.wing, v);
  };
  /** 🛵 THE RED BUTTON. */
  function nitro() {
    if (phase !== 'getaway' || boosts <= 0) return;
    boosts--;
    gw.boost = NITRO.secs;
    scene.boost(NITRO.secs);
    acted('turbo', { line: 'HOLD ON TO YOUR TEETH, DEAR', from: ahead(-0.6) });
    banner('NITRO! 🔥', 'good');
    sound.boom(0.4, 0.7);
    [90, 120, 160, 215, 290].forEach((f, i) => sound.blip(f, 0.5, 'sawtooth', 0.09, i * 0.11)); // it was never meant to do this
    sound.blip(1760, 1.6, 'triangle', 0.03, 0.4);
  }

  // ---------- 🦹 0: Dave, at the door ----------
  function intro() {
    phase = 'intro';
    talk(`midnight. behind the slots. i'm wearing two balaclavas in case one falls off${crew.marco ? '. marco put the lasers on eco mode' : ''}`);
    after(3200, () => phase === 'intro' && talk('here. put this on 🦹 (go on. take it)'));
  }

  /** You take the balaclava off him and pull it on. GO GO GO. */
  function gear() {
    if (phase !== 'intro') return;
    phase = 'wait';
    sound.blip(660, 0.08, 'triangle', 0.08);
    sound.blip(196, 0.3, 'sawtooth', 0.04, 0.1);
    scene.maskOn();
    scene.daveGo();
    talk('GO GO GO 🏃', { secs: 1.6 });
    after(1500, lasers);
  }

  // ---------- 🔦 1: the lasers ----------
  function lasers() {
    cor = M.newCorridor(Math.random, perks.laserSpeed); // (Marco's eco mode: slower, for real)
    scene.setCorridor(cor);
    scene.setMode('lasers');
    scene.setGoggles(powerups.has('goggles'));
    scene.setGloves(powerups.has('gloves'));
    // 🥽 a beep for every ghost, and the card itself for the first
    seen = 0;
    scene.onGhost = (b) => {
      sound.blip({ low: 520, high: 1040, wall: 780 }[b.kind], 0.05, 'sine', 0.05);
      if (!seen++) acted('goggles', { line: "Green's where the next one will be", from: ahead() });
    };
    phase = 'ready';
    talk(`📻 Dave: ${crew.marco ? 'marco says' : 'i read online'} the lasers are "basically decorative". jump the low ones, duck the high ones, find the gap in the walls`, { radio: true });
    after(3600, () => {
      phase = 'lasers';
      scene.running = true;
      scene.bubble.hide();
      banner('GO GO GO');
    });
  }

  function tickLasers(dt) {
    const x = drag ? clamp(drag.from + (drag.x - drag.x0) / DRAG_PX, -M.X_MAX, M.X_MAX) : null;
    const res = M.corridorStep(cor, dt, { u: keys.r - keys.l, x, act });
    act = null;
    for (const r of res) {
      if (r.hit) {
        heat += perks.heatPerHit;
        scene.hit();
        banner(pick(['ZAP! 🔴', 'BZZT!', 'OUCH. LASERS.']), 'bad');
        sound.blip(140, 0.3, 'sawtooth', 0.1);
        sound.blip(880, 0.15, 'square', 0.05, 0.05);
      } else sound.blip(600 + Math.random() * 200, 0.06, 'triangle', 0.04);
    }
    if (heat >= 100) return caught('The lasers win. They were not decorative.');
    if (cor.t >= M.CORRIDOR_T) vault();
  }

  // ---------- 🔐 2: the vault ----------
  function vault() {
    phase = 'wait';
    scene.running = false;
    const nap = M.napkin(lastNumbers());
    scene.blink(() => {
      scene.setMode('dial');
      scene.napkin(nap);
      dl = M.newDial(nap.code);
      scene.dialAngle = 0;
      phase = 'dial';
      talk(`📻 Dave: code's on the napkin. turn it till it goes clunk, then HOLD it${booze.level() >= 2 ? '. ur drunk. the dial knows' : ''}`, { radio: true, secs: 7 });
    });
  }

  function tickDial(dt) {
    const da = spin + (keys.l - keys.r) * DIAL_KEYS * dt;
    spin = 0;
    const was = dl.i;
    for (const e of M.dialStep(dl, dt, da, booze.level())) {
      if (e === 'tick') sound.blip(2400, 0.012, 'square', 0.025);
      else if (e === 'click') {
        // the feel: a deep clunk you can hear, and a little shake you can see
        sound.blip(150, 0.09, 'square', 0.16);
        sound.blip(75, 0.14, 'sine', 0.2);
        scene.click();
      } else {
        scene.lock(was);
        sound.boom(0.25);
        [784, 1046].forEach((f, i) => sound.blip(f, 0.12, 'triangle', 0.08, 0.1 + i * 0.08));
        banner(e === 'open' ? 'VAULT OPEN 💰' : `${was + 1} / 3`, 'good');
      }
    }
    scene.dialAngle = dl.a;
    if (dl.t > M.DIAL_T) heat += M.OVERTIME_HEAT * dt;
    if (heat >= 100) return caught('You took so long the night guard brought you a coffee. Then the police.');
    if (dl.i >= 3) {
      phase = 'wait';
      letGo();
      after(1300, getaway);
    }
  }

  // ---------- 🛵 3: the getaway ----------
  function getaway() {
    scene.blink(() => {
      gw = M.newGetaway(perks.lives);
      scene.maxLives = perks.lives;
      scene.setGetaway(gw);
      boosts = powerups.fx('turbo')?.boosts ?? 0;
      scene.setTurbo(boosts > 0);
      scene.setMode('getaway');
      phase = 'ready';
      talk(
        crew.grandma
          ? `👵 Grandma: hold on to your teeth, dear. Steer me round them. ${perks.lives} bumps and we're done`
          : `📻 Dave: ive had 4 beers. u steer. ${perks.lives} bumps and we're done`,
        { radio: true }
      );
      after(3400, () => {
        phase = 'getaway';
        scene.running = true;
        scene.bubble.hide();
        [523, 523].forEach((f, i) => sound.blip(f, 0.12, 'square', 0.07, i * 0.18)); // meep meep
      });
    });
  }

  function lane(d) {
    if (phase !== 'getaway') return;
    const l = clamp(gw.lane + d, 0, 2);
    if (l !== gw.lane) sound.blip(d < 0 ? 500 : 560, 0.05, 'triangle', 0.05);
    gw.lane = l;
  }

  function tickGetaway(dt) {
    // 🛵 on nitro you're faster, and whoever's in the way isn't for long
    const fast = gw.boost > 0;
    if (fast) gw.boost -= dt;
    for (const r of M.getawayStep(gw, fast ? dt * NITRO.times : dt)) {
      if (!r.hit) continue;
      r.ob.knocked = true;
      if (fast) {
        gw.lives++;
        sound.boom(0.25);
        banner(pick(['COMING THROUGH! 🔥', 'BEEP BEEP!', 'SORRY, DEAR!']), 'good');
        continue;
      }
      scene.hit();
      sound.boom(0.35);
      sound.blip(220, 0.25, 'sawtooth', 0.08);
      banner({ guard: 'GUARD! 💥', waiter: 'SORRY! 🍸', sign: 'IT WAS WET 🟨' }[r.ob.kind], 'bad');
      heat = Math.min(100, heat + 10);
    }
    if (gw.lives <= 0) return caught(`${crew.grandma ? 'Grandma' : 'Dave'} took one hit too many. The scooter's battery light came on.`);
    if (gw.t >= M.GETAWAY_T) success();
  }

  // ---------- 🏁 how it ends: back at the door, where it started ----------
  function success() {
    phase = 'over';
    scene.running = false;
    const typical = Math.max(25, typicalBet());
    const amount = M.loot({ heat, lives: gw.lives, maxLives: perks.lives, typical });
    const cut = M.daveCut(amount);
    adjust(amount - cut);
    // 🧤 Sticky Gloves: a fifth more came along (yours: Dave doesn't know about it)
    const stuck = powerups.has('gloves') ? powerups.money(amount * powerups.fx('gloves').more, 'gloves') : 0;
    if (stuck) {
      adjust(stuck);
      after(900, () => acted('gloves', { amount: stuck, line: 'It stuck to your gloves. Officer', from: ahead(-0.5) }));
    } else if (powerups.has('gloves')) spent('gloves');
    dave.owe(cut);
    const hat = grantHat();
    reset(M.COOLDOWN);
    emit('heist', { type: 'success', grandma: !!crew.grandma, amount });
    banner('CLEAN GETAWAY 💰', 'good');
    sound.cash();
    after(1800, () =>
      scene.blink(() => {
        scene.finish(true);
        scene.board('💰 CLEAN GETAWAY', [
          { t: `the take: ${money(amount)} in chips` },
          { t: `dave's cut: ${money(cut)} "for expenses" (he owes u)` },
          stuck && { t: `🧤 stuck to your gloves: ${money(stuck)}` },
          hat && { t: '🦹 the balaclava is yours (📱 Style)' },
          { t: 'next one: after dave has a nap' },
        ].filter(Boolean));
        talk('WE DID IT!!! i kept a bit for expenses. i owe u. obviously 🦹');
        phase = 'end';
        end.won = amount - cut + stuck;
        end.typical = typical;
        after(WALK_OUT, close);
      })
    );
    setTimeout(() => dave.text(pick(['WE DID IT!!! im in mexico. jk im at the bar. same bar', 'best night of my life. again. u have my shoes btw'])), 25000);
  }

  function caught(why) {
    if (phase === 'end' || phase === 'over') return;
    phase = 'over';
    letGo();
    scene.bust();
    banUntil = Date.now() + BAN_MS;
    reset(M.COOLDOWN);
    emit('heist', { type: 'caught', grandma: !!crew.grandma });
    banner('BUSTED 🚨', 'bad');
    [660, 520, 660, 520].forEach((f, i) => sound.blip(f, 0.22, 'square', 0.08, i * 0.24)); // nee-naw
    after(1600, () =>
      scene.blink(() => {
        scene.finish(false);
        scene.board('🚨 BUSTED', [{ t: why }, { t: 'no roulette for 60 seconds' }, { t: 'dave: away. obviously', ok: false }]);
        talk("Evening. Security. We'll walk you out by the balaclava.", { who: 'guard' });
        phase = 'end';
        after(WALK_OUT, close);
      })
    );
    setTimeout(() => dave.text('made it out thru the kitchen 💨 chef says hi. im banned from the kitchen again'), 30000);
  }
  /** What the end leaves you with, for the confetti once you're let go. */
  const end = { won: 0, typical: 0 };

  // ---------- 🎮 input: things in the room, the keys, a drag ----------
  function onDown(e) {
    if (!scene || e.button > 0) return;
    sound.ensure?.();
    if (phase === 'intro') {
      if (scene.clicks.at(e.clientX, e.clientY)?.id === 'balaclava') gear();
      return;
    }
    if (phase === 'end') return close();
    if (phase === 'getaway' && boosts > 0 && scene.clicks.at(e.clientX, e.clientY)?.id === 'nitro') return nitro();
    drag = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, last: e.clientX, from: cor?.x || 0, a: null };
    if (phase === 'dial') {
      // grab the dial and turn it round its middle (or, too near the middle to tell, side to side)
      const c = (drag.c = scene.dialScreen());
      if (Math.hypot(e.clientX - c.x, e.clientY - c.y) > 24) drag.a = Math.atan2(e.clientY - c.y, e.clientX - c.x);
    }
    scene.lookFree = false; // (your hands are busy: your eyes stay put)
    e.currentTarget.setPointerCapture?.(e.pointerId);
  }
  function onMove(e) {
    if (!scene) return;
    const hot = scene.aim(e.clientX, e.clientY);
    $('.hs-stage').style.cursor = hot ? 'pointer' : phase === 'dial' ? (drag ? 'grabbing' : 'grab') : phase === 'end' ? 'pointer' : '';
    if (drag?.id !== e.pointerId) return;
    if (phase === 'dial') {
      if (drag.a != null) {
        const a = Math.atan2(e.clientY - drag.c.y, e.clientX - drag.c.x);
        let d = a - drag.a;
        if (d > Math.PI) d -= Math.PI * 2;
        if (d < -Math.PI) d += Math.PI * 2;
        spin -= d; // round the way your hand goes (clockwise on the screen: clockwise on the door)
        drag.a = a;
      } else spin -= (e.clientX - drag.last) * 0.008; // drag right: clockwise
    }
    drag.last = drag.x = e.clientX;
  }
  function onUp(e) {
    if (drag?.id !== e.pointerId) return;
    const dx = e.clientX - drag.x0;
    const dy = e.clientY - drag.y0;
    drag = null;
    if (scene) scene.lookFree = true;
    if (phase === 'lasers' && Math.abs(dy) > 40 && Math.abs(dy) > Math.abs(dx)) act = dy < 0 ? 'jump' : 'duck';
    if (phase === 'getaway') {
      if (Math.abs(dx) > 30) lane(Math.sign(dx));
      else if (Math.abs(dy) < 15) lane(e.clientX < innerWidth / 2 ? -1 : 1); // a tap on either side
    }
  }
  // the mouse wheel turns the dial, a number a click
  function onWheel(e) {
    if (phase !== 'dial') return;
    e.preventDefault();
    spin += Math.sign(e.deltaY) * M.STEP;
  }

  /** Keys during the night: ←/→ (A/D) move, turn or steer, ↑/W/Space jump, ↓/S duck, Enter takes the balaclava / walks out. */
  function key(e) {
    if (!el || document.body.classList.contains('phone-on')) return;
    const k = e.code;
    if (phase === 'intro' || phase === 'end') {
      if (!e.repeat && (k === 'Enter' || k === 'Space' || (phase === 'end' && k === 'Escape'))) {
        e.preventDefault();
        if (phase === 'intro') gear();
        else close();
      }
      return;
    }
    const isL = LEFT.includes(k);
    if (isL || RIGHT.includes(k)) {
      e.preventDefault();
      if (phase === 'getaway') return !e.repeat && lane(isL ? -1 : 1);
      keys[isL ? 'l' : 'r'] = true;
    } else if (UP.includes(k) || DOWN.includes(k)) {
      e.preventDefault();
      if (phase === 'lasers' && !e.repeat) act = UP.includes(k) ? 'jump' : 'duck';
      if (phase === 'getaway' && !e.repeat && k === 'Space') nitro();
    }
  }
  function keyUp(e) {
    if (LEFT.includes(e.code)) keys.l = false;
    if (RIGHT.includes(e.code)) keys.r = false;
  }

  function tick(dt) {
    if (!el) return;
    if (phase === 'lasers') tickLasers(dt);
    else if (phase === 'dial') tickDial(dt);
    else if (phase === 'getaway') tickGetaway(dt);
    // the watch on your wrist
    const m = scene.mode;
    scene.heat = heat;
    scene.left = m === 'lasers' && cor ? M.CORRIDOR_T - cor.t : m === 'dial' && dl ? M.DIAL_T - dl.t : m === 'getaway' && gw ? M.GETAWAY_T - gw.t : null;
    scene.overtime = m === 'dial' && !!dl && dl.t > M.DIAL_T;
    scene.lives = m === 'getaway' && gw ? gw.lives : null;
  }

  // ---------- 🚪 open and close ----------
  function start(forceCrew) {
    if (el || fxActive()) return;
    closePhone?.();
    night++;
    crew = { ...(forceCrew || plan.crew) };
    perks = M.perks(crew);
    heat = 0;
    ending = false;
    cor = dl = gw = null;
    end.won = 0;
    // no screen of its own: a see-through layer that hears your mouse, over the room you're walked to
    el = document.createElement('div');
    el.className = 'hs';
    el.innerHTML = '<div class="hs-stage"></div>';
    document.body.appendChild(el);
    document.body.classList.add('in-heist');
    addEventListener('keyup', keyUp);
    addEventListener('blur', letGo);
    onOpen?.();
    const make = () => new HeistScene($('.hs-stage'), look(), crew, perks.laserSpeed);
    // (in the casino the vault's been set up since you walked in, behind the loading curtain: main.js venues)
    scene = place ? place.build(make, { spare: (s) => s instanceof HeistScene && s.adopt(look(), crew, perks.laserSpeed) }) : make();
    el.classList.toggle('world-event', !!scene.wing); // it's behind a real door now: no backdrop
    scene.onTick = tick;
    scene.controls = () => {
      const p = phase === 'ready' ? scene?.mode : phase;
      return el ? ROWS[p === 'getaway' && boosts > 0 ? 'nitro' : p] || null : null;
    };
    if (scene.wing) scene.wing.title = "🦹 Dave's Big Score";
    scene.board('THE CREW 🦹', crewRows());
    const st = $('.hs-stage');
    st.addEventListener('pointerdown', onDown);
    st.addEventListener('pointermove', onMove);
    st.addEventListener('pointerup', onUp);
    st.addEventListener('pointercancel', () => ((drag = null), scene && (scene.lookFree = true)));
    st.addEventListener('pointerleave', () => scene?.aim(null));
    st.addEventListener('wheel', onWheel, { passive: false });
    requestAnimationFrame(() => el?.classList.add('on'));
    phase = 'arrive';
    // (in the casino: once you've walked over to the door marked STAFF ONLY)
    const there = place && scene.wing ? place.ready() : Promise.resolve();
    const n = night;
    there.then(() => n === night && el && intro());
    sound.blip(196, 0.4, 'sawtooth', 0.05);
    sound.blip(147, 0.6, 'sawtooth', 0.05, 0.3);
  }

  function close() {
    if (!el || ending) return;
    ending = true;
    night++;
    const dying = el;
    const s = scene;
    const won = end.won;
    el = null;
    scene = null;
    removeEventListener('keyup', keyUp);
    removeEventListener('blur', letGo);
    letGo();
    if (s) {
      s.blinkThen = null; // (a fade that was on its way somewhere: it just fades back in)
      s.standHere();
      s.aim(null);
      s.busted = false; // (the alarm stops: it's just a corridor again)
      s.heat = 0;
      s.bubble.hide();
    }
    dying.classList.remove('on');
    setTimeout(() => {
      if (s && !place?.release(s)) s.dispose();
      dying.remove();
      document.body.classList.remove('in-heist');
      onClose?.();
      // the coins and confetti live on the casino floor, so they wait until you're back on it
      if (won > 0) setTimeout(() => celebrate({ net: won, level: winLevel(won, end.typical), origin: { x: innerWidth / 2, y: innerHeight * 0.4 } }), 100);
    }, 350);
  }

  // console: casino.heist() jumps straight to the night with a full crew; casino.heist('text') starts the group chat
  // casino.heist.skip() is straight on to the next part of it (lasers → dial → getaway → away clean)
  (window.casino ??= {}).heist = (what) => (what === 'text' ? pitch() : start({ grandma: true, marco: true, date: gf.dating() }));
  window.casino.heist.skip = () => {
    if (phase === 'intro') gear();
    else if (phase === 'lasers') cor.t = M.CORRIDOR_T;
    else if (phase === 'dial') dl.i = 3;
    else if (phase === 'getaway') gw.t = M.GETAWAY_T;
    else return `not now (${phase})`;
    return phase;
  };

  return {
    key,
    isOpen: () => !!el,
    pause: () => (scene?.pause(), letGo()),
    resume: () => scene?.resume(),
    /** seconds of roulette ban left after getting caught (0: none) */
    banned: () => Math.max(0, Math.ceil((banUntil - Date.now()) / 1000)),
  };
}
