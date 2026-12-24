// 🍸 The drink stack: what you've ordered, a tipsy-meter, and consequences.
// (What it's like in there, your eyes, your feet and your hands, is drunk3d.js)

import * as THREE from 'three';
import { world, frameHooks, sittingIn, standUp, FLOOR } from './world.js';
import { spareDrinks, waterPrice, waterWorks } from './worldcards.js';
import { acted } from './cardfx3d.js';

// BAC thresholds → effect level 0..4
const LEVELS = [
  { at: 0, name: 'Sober', face: '😐', fx: 0, msg: '' },
  { at: 1, name: 'Tipsy', face: '🙂', fx: 1, msg: 'You feel lucky 🍀' },
  { at: 3, name: 'Buzzed', face: '😵‍💫', fx: 2, msg: 'Your feet have opinions of their own now' },
  { at: 5, name: 'Drunk', face: '🥴', fx: 3, msg: 'There are two of everything. Bet on both 💃' },
  { at: 7, name: 'Wasted', face: '🤪', fx: 4, msg: 'You ARE the house now' },
  { at: 9, name: 'LEGENDARY', face: '🦄', fx: 4, msg: 'Legendary. Nobody has ever seen this.' },
];
const BLACKOUT_AT = 10;
const SOBER_EVERY = 30_000; // one unit wears off every 30 s
const CAB_FARE = 20;
const OUT_S = 5.5; // how long you're down on the carpet

const levelOf = (bac) => [...LEVELS].reverse().find((l) => bac >= l.at);

// passOut: () => bool, the drink that would put you on the carpet starts 🌀 the blackout dream instead
// (sometimes: api.dreamChance), false if the casino's busy
// wakeUp({ fare, settle, done }): in the casino, once you're down on the carpet you come round
//   somewhere real (main.js: the parking garage, parking3d.js). settle() takes the cab fare and
//   sobers you up; done() once you're up
export function createBar({ store, sound, toast, getBalance, spend, passOut, wakeUp = null }) {
  // persisted, with the sobering-up that happened while you were away
  const saved = store.get('fr.booze', { bac: 0, drinks: [], t: Date.now() });
  let bac = Math.max(0, saved.bac - Math.floor((Date.now() - saved.t) / SOBER_EVERY));
  let drinks = bac > 0 ? saved.drinks.slice(-Math.ceil(bac)) : [];
  let current = levelOf(bac);
  let held = bac >= BLACKOUT_AT ? saved.held || 0 : 0; // 🍺 drinks past the last one that your iron liver's seen off
  let blackedOut = false;
  let at = null; // where the coaster is on your screen (main.js)
  let cure = null; // 🤕 (hangover.js) (yes) => is there a head that wants curing? yes: water does it
  let outT = -1; // 💤 seconds you've been down on the carpet (-1: you're up)

  const save = () => store.set('fr.booze', { bac, drinks, held, t: Date.now() });

  function render() {
    current = levelOf(bac);
    for (let i = 0; i <= 4; i++) document.body.classList.toggle('drunk-' + i, current.fx === i && i > 0);
    if (!world()) sound.setDrunk?.(current.fx); // music + effects go woozy too (in the casino it comes on slowly: drunk3d.js)
  }

  /** 🍺 Iron Liver: the drink that ought to floor you, and doesn't. false: there's none of that left in you. */
  function shrugOff() {
    const spare = spareDrinks();
    if (held >= spare) return false;
    held++;
    const left = spare - held;
    acted('liver', { line: left ? `Still standing. ${left} more in you` : 'Still standing. The next one floors you' });
    return true;
  }
  function setBac(v, announce = true) {
    const before = levelOf(bac);
    const up = v > bac;
    bac = Math.max(0, v);
    if (bac === 0) drinks = [];
    if (bac < BLACKOUT_AT) held = 0;
    const after = levelOf(bac);
    save();
    render();
    if (announce && after.at > before.at && after.msg) toast(`${after.face} ${after.name}! ${after.msg}`);
    if (up && bac >= BLACKOUT_AT && !shrugOff()) blackout(); // (on the way down it's only a matter of time)
  }

  /** A drink arrives (already flown in by the waiter). */
  function add(drink) {
    if (blackedOut) return;
    // 🌀 the one that would put you on the carpet: sometimes you pass out mid-sip and dream instead
    // (dream.js takes it from here). Only that one: Wasted and LEGENDARY are there to be reached
    const floored = bac + drink.abv >= BLACKOUT_AT && !shrugOff();
    if (floored && Math.random() < api.dreamChance && passOut?.()) return;
    drinks.push(drink.emoji);
    sound.clink();
    const before = levelOf(bac);
    bac += drink.abv;
    save();
    render();
    const after = levelOf(bac);
    if (after.at > before.at && after.msg) toast(`${after.face} ${after.name}! ${after.msg}`);
    else toast(`${drink.emoji} ${drink.name}! Cheers!`);
    if (floored) setTimeout(blackout, 900);
  }

  // 💤 Ten drinks in: lights out, right where you're standing. The room tips over and the carpet comes
  // up to meet you (through your own eyes, no curtain over the casino); security does the rest.
  function blackout() {
    if (blackedOut) return;
    blackedOut = true;
    outT = 0;
    document.body.classList.add('passed-out');
    sound.boom(0.6);
    toast('💤 Lights out. The carpet comes up to meet you.');
    if (wakeUp) {
      // in the casino: a moment flat out on the carpet, then your eyes close and you come round on
      // the concrete of the parking garage (main.js). You stop lying here as you get there
      setTimeout(() => {
        wakeUp({
          fare: CAB_FARE,
          settle: () => {
            outT = -1;
            document.body.classList.remove('passed-out');
            spend(Math.min(CAB_FARE, getBalance()));
            bac = held = 0;
            drinks = [];
            save();
            render();
          },
          done: () => (blackedOut = false),
        });
      }, 1600);
      return;
    }
    setTimeout(() => {
      const fare = Math.min(CAB_FARE, getBalance());
      spend(fare);
      bac = held = 0;
      drinks = [];
      save();
      render();
      toast(`🚕 You came round in the parking lot. Security walked you back in (you insisted). Cab fare: -$${fare}`);
    }, 2500);
    setTimeout(wake, OUT_S * 1000);
  }
  function wake() {
    if (outT < 0) return;
    outT = -1;
    document.body.classList.remove('passed-out');
    const W = world();
    if (W) {
      // back on your feet at your spot at the table, as if nothing happened (a lot happened)
      if (sittingIn()) standUp(true);
      W.fp.route = null;
      W.fp.goHome();
    }
    blackedOut = false;
    toast("😵 …the waiter says hi. He still didn't bring water.");
  }
  // Where you land: over backwards, a step or so behind where you stood, on clear carpet (not into the
  // table you were leaning on, nor a slot machine). Worked out once, as you start to go
  const fall = new THREE.Vector3();
  let lolls = 1; // (which way your head lolls)
  function clearance(x, z, list) {
    let best = Infinity;
    for (const c of list) {
      let d;
      if (c.circle) d = Math.hypot(x - c.circle[0], z - c.circle[1]) - c.circle[2];
      else if (c.rect) {
        const [cx, cz, hw, hd, cr = 0] = c.rect;
        d = Math.hypot(Math.max(Math.abs(x - cx) - (hw - cr), 0), Math.max(Math.abs(z - cz) - (hd - cr), 0)) - cr;
      } else continue;
      best = Math.min(best, d);
    }
    return best;
  }
  function planFall(cam, fp) {
    fall.set(0, 0, 0);
    lolls = Math.random() < 0.5 ? -1 : 1;
    const list = fp.extra ? [...fp.colliders, ...fp.extra()] : fp.colliders;
    const fwd = cam.getWorldDirection(new THREE.Vector3()).setY(0);
    if (fwd.lengthSq() < 1e-6) fwd.set(0, 0, -1);
    const back = Math.atan2(-fwd.x, -fwd.z);
    // straight back if there's room, else a bit to one side, else whichever way there's carpet
    for (const reach of [5, 3.5]) {
      for (const turn of [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.2, -2.2, Math.PI]) {
        const dx = Math.sin(back + turn) * reach;
        const dz = Math.cos(back + turn) * reach;
        let ok = true;
        for (let t = 0.25; t <= 1.001 && ok; t += 0.25) ok = clearance(cam.position.x + dx * t, cam.position.z + dz * t, list) > 2.6;
        if (ok) return void fall.set(dx, 0, dz);
      }
    }
  }
  // down on the carpet, on your back, looking up at the ceiling (once the camera's set for the frame)
  if (world()) {
    frameHooks.push((dt) => {
      if (outT < 0) return;
      const cam = world().camera;
      if (outT === 0) planFall(cam, world().fp);
      outT += dt;
      const down = THREE.MathUtils.smoothstep(outT, 0, 1);
      const up = THREE.MathUtils.smoothstep(outT, OUT_S - 0.7, OUT_S); // (eyes open as they lift you)
      const e = down * (1 - up);
      cam.position.addScaledVector(fall, e);
      cam.position.y = THREE.MathUtils.lerp(cam.position.y, FLOOR + 1.6, e);
      // (a lurch sideways on the way down, then flat out, head lolled over a little)
      const lurch = Math.sin(Math.min(1, outT / 0.9) * Math.PI) * 0.5;
      cam.rotation.x = THREE.MathUtils.lerp(cam.rotation.x, 1.15, e);
      cam.rotation.z += e * lolls * (0.3 + lurch + Math.sin(outT * 1.3) * 0.05);
      cam.updateMatrixWorld();
    });
  }

  // 💧 the one thing in here that's good for you. (The coaster on the table, or the 🍸 app on your phone)
  function water() {
    if (!bac && !cure?.()) return toast('You are perfectly sober. Suspiciously sober.');
    const price = waterPrice();
    if (getBalance() < price) return toast(`Water costs $${price}. And a lager's $8. Welcome to Vegas.`);
    if (price) spend(price);
    sound.blip(520, 0.2, 'sine', 0.12);
    sound.blip(390, 0.25, 'sine', 0.1, 0.1);
    toast(price ? `💧 Hydration! (-$${price}). Your liver thanks you.` : '💧 Hydration! On the house. Your liver is in tears.');
    if (!price) acted('water', { line: 'Free, and twice as wet', quiet: true });
    setBac(bac - waterWorks(), false);
    cure?.(true);
  }

  setInterval(() => bac > 0 && !blackedOut && setBac(Math.max(0, bac - 1), false), SOBER_EVERY);
  render();

  const api = {
    add,
    /** How likely the drink that would floor you starts 🌀 the dream instead (0..1: QA can pin it). */
    dreamChance: 0.5,
    level: () => current.fx,
    bac: () => bac,
    /** Food, sleep, a cab ride: take n units off (without the "you feel lucky" toasts). */
    sober: (n) => setBac(bac - n, false),
    count: () => drinks.length,
    /** Where a drink you're brought ends up (page px): on your coaster, or by your right hand. */
    target: () => at?.() ?? { x: innerWidth * 0.72, y: innerHeight * 0.8 },
    landsAt: (fn) => (at = fn),
    /** What you've had tonight, for whatever shows it: your watch, the coaster, the phone. */
    info: () => ({ count: drinks.length, last: drinks[drinks.length - 1] ?? '🍸', drinks: [...drinks], level: current.name, face: current.face, k: Math.min(1, bac / BLACKOUT_AT) }),
    water,
    curedBy: (fn) => (cure = fn),
    /** How likely a drunk hand misses its spot. */
    missChance: () => [0, 0, 0.2, 0.33, 0.5][current.fx],
    blackedOut: () => blackedOut,
    /** 💤 lights out, right now (handy from the console) */
    blackout,
  };
  return api;
}
