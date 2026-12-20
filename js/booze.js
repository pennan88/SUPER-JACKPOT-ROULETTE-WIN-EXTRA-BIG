// 🍸 The drink stack: free drinks from the waiter, a tipsy-meter, and consequences.

import * as THREE from 'three';
import { world, frameHooks, sittingIn, standUp, FLOOR } from './world.js';

export const DRINKS = [
  { emoji: '🍸', name: 'Martini', abv: 1.5 },
  { emoji: '🍹', name: 'Tiki Punch', abv: 1.5 },
  { emoji: '🥂', name: 'Champagne', abv: 1 },
  { emoji: '🍺', name: 'Beer', abv: 1 },
  { emoji: '🍷', name: 'Red Wine', abv: 1 },
  { emoji: '🥃', name: 'Whiskey', abv: 2 },
  { emoji: '🧪', name: 'Mystery Blue Thing', abv: 3 },
];

// BAC thresholds → effect level 0..4
const LEVELS = [
  { at: 0, name: 'Sober', face: '😐', fx: 0, msg: '' },
  { at: 1, name: 'Tipsy', face: '🙂', fx: 1, msg: 'You feel lucky 🍀' },
  { at: 3, name: 'Buzzed', face: '😵‍💫', fx: 2, msg: 'Everything is blurry, but in a fun way' },
  { at: 5, name: 'Drunk', face: '🥴', fx: 3, msg: 'The numbers are dancing 💃' },
  { at: 7, name: 'Wasted', face: '🤪', fx: 4, msg: 'You ARE the house now' },
  { at: 9, name: 'LEGENDARY', face: '🦄', fx: 4, msg: 'Legendary. Nobody has ever seen this.' },
];
const BLACKOUT_AT = 10;
const SOBER_EVERY = 30_000; // one unit wears off every 30 s
const WATER_COST = 5;
const CAB_FARE = 20;
const OUT_S = 5.5; // how long you're down on the carpet

const levelOf = (bac) => [...LEVELS].reverse().find((l) => bac >= l.at);
const pick = (arr) => arr[(Math.random() * arr.length) | 0];

// passOut: () => bool, the drink that would put you on the carpet starts 🌀 the blackout dream instead
// (sometimes: api.dreamChance), false if the casino's busy
// wakeUp({ fare, settle, done }): in the casino, once you're down on the carpet you come round
//   somewhere real (main.js: the parking garage, parking3d.js). settle() takes the cab fare and
//   sobers you up; done() once you're up
export function createBar({ stage, store, sound, toast, getBalance, spend, passOut, wakeUp = null }) {
  // persisted, with the sobering-up that happened while you were away
  const saved = store.get('fr.booze', { bac: 0, drinks: [], t: Date.now() });
  let bac = Math.max(0, saved.bac - Math.floor((Date.now() - saved.t) / SOBER_EVERY));
  let drinks = bac > 0 ? saved.drinks.slice(-Math.ceil(bac)) : [];
  let current = levelOf(bac);
  let blackedOut = false;
  let outT = -1; // 💤 seconds you've been down on the carpet (-1: you're up)

  const hud = document.createElement('div');
  hud.className = 'bar-hud';
  hud.innerHTML = `
    <div class="bar-glasses"></div>
    <div class="bar-info"><b class="bar-count"></b><span class="bar-level"></span></div>
    <div class="bar-meter" title="Tipsy-meter™"><i></i><span class="bar-needle"></span></div>
    <button type="button" class="bar-water" title="Drinks are free. Water is not.">💧 Water $${WATER_COST}</button>`;
  stage.appendChild(hud);
  const glassesEl = hud.querySelector('.bar-glasses');

  const save = () => store.set('fr.booze', { bac, drinks, t: Date.now() });

  function renderGlasses(newest = false) {
    // pyramid: 4 on the bottom row, then 3, 2, 1
    const shown = drinks.slice(-10);
    const slots = [];
    for (let row = 0; row < 4; row++) for (let i = 0; i < 4 - row; i++) slots.push([row, i]);
    glassesEl.innerHTML = shown
      .map((d, i) => {
        const [row, col] = slots[i];
        const x = col * 26 + row * 13;
        const y = row * 24;
        const tilt = ((i * 37) % 21) - 10;
        const cls = newest && i === shown.length - 1 ? ' drop' : '';
        return `<span class="glass${cls}" style="left:${x}px;bottom:${y}px;--tilt:${tilt}deg">${d}</span>`;
      })
      .join('');
    if (drinks.length > 10) glassesEl.insertAdjacentHTML('beforeend', `<span class="glass-more">+${drinks.length - 10}</span>`);
  }

  function render(newest) {
    current = levelOf(bac);
    hud.querySelector('.bar-count').textContent = `${drinks.length ? drinks[drinks.length - 1] : '🍸'} × ${drinks.length}`;
    hud.querySelector('.bar-level').textContent = `${current.name} ${current.face}`;
    const pct = Math.min(100, (bac / BLACKOUT_AT) * 100);
    hud.querySelector('.bar-meter i').style.width = pct + '%';
    hud.querySelector('.bar-needle').style.left = pct + '%';
    hud.classList.toggle('empty', !drinks.length);
    for (let i = 0; i <= 4; i++) document.body.classList.toggle('drunk-' + i, current.fx === i && i > 0);
    document.body.style.setProperty('--drunk', current.fx);
    sound.setDrunk?.(current.fx); // music + effects go woozy too
    renderGlasses(newest);
  }

  function setBac(v, announce = true) {
    const before = levelOf(bac);
    bac = Math.max(0, v);
    if (bac === 0) drinks = [];
    const after = levelOf(bac);
    save();
    render();
    if (announce && after.at > before.at && after.msg) toast(`${after.face} ${after.name}! ${after.msg}`);
    if (bac >= BLACKOUT_AT) blackout();
  }

  /** A drink arrives (already flown in by the waiter). */
  function add(drink) {
    if (blackedOut) return;
    // 🌀 the one that would put you on the carpet: sometimes you pass out mid-sip and dream instead
    // (dream.js takes it from here). Only that one: Wasted and LEGENDARY are there to be reached
    if (bac + drink.abv >= BLACKOUT_AT && Math.random() < api.dreamChance && passOut?.()) return;
    drinks.push(drink.emoji);
    sound.clink();
    const before = levelOf(bac);
    bac += drink.abv;
    save();
    render(true);
    const after = levelOf(bac);
    if (after.at > before.at && after.msg) toast(`${after.face} ${after.name}! ${after.msg}`);
    else toast(`${drink.emoji} ${drink.name}! Cheers!`);
    if (bac >= BLACKOUT_AT) setTimeout(blackout, 900);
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
            bac = 0;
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
      bac = 0;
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
  // 😵‍💫 Buzzed and up: the room swims, your eyes going in and out of focus a little (your field of
  // view breathing). It used to be a blur pulsing over the casino's canvas: every size of blur it
  // went through was a new shader for the browser, and the first time round that held a frame up.
  // (Less motion: it holds still. The dream does its own swimming)
  let swim = 0;
  let swum = false;
  function woozy(dt) {
    const W = world();
    const cam = W.camera;
    const b = document.body.classList;
    const want = current.fx >= 2 && !b.contains('reduce-motion') && !b.contains('dream-world') ? (current.fx - 1) / 3 : 0;
    swim += (want - swim) * Math.min(1, dt * 0.7);
    if (swim < 0.002 && !want) {
      if (!swum) return;
      swum = false; // (back to plain eyes, once)
      swim = 0;
    } else swum = true;
    const t = performance.now() / 1000;
    const base = W.seatFov ?? W.baseFov;
    cam.fov = base * (1 + swim * (0.05 * Math.sin(t * 0.83) + 0.015 * Math.sin(t * 2.1 + 1)));
    cam.updateProjectionMatrix();
  }

  // down on the carpet, on your back, looking up at the ceiling (once the camera's set for the frame)
  if (world()) {
    frameHooks.push((dt) => {
      if (outT < 0) return void woozy(dt);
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

  hud.querySelector('.bar-water').addEventListener('click', () => {
    if (!bac) return toast('You are perfectly sober. Suspiciously sober.');
    if (getBalance() < WATER_COST) return toast(`Water costs $${WATER_COST}. Drinks are free. Welcome to Vegas.`);
    spend(WATER_COST);
    sound.blip(520, 0.2, 'sine', 0.12);
    sound.blip(390, 0.25, 'sine', 0.1, 0.1);
    toast(`💧 Hydration! (-$${WATER_COST}). Your liver thanks you.`);
    setBac(bac - 2, false);
  });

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
    target: () => {
      const r = glassesEl.getBoundingClientRect();
      return { x: r.left + 50, y: r.bottom - 20 - Math.min(3, Math.floor(drinks.length / 4)) * 24 };
    },
    /** How likely a drunk hand misses its spot. */
    missChance: () => [0, 0, 0.2, 0.33, 0.5][current.fx],
    blackedOut: () => blackedOut,
    /** 💤 lights out, right now (handy from the console) */
    blackout,
    pickDrink: () => pick(DRINKS),
  };
  return api;
}
