import * as THREE from 'three';
import { RouletteWheel, colorOf, RED } from './wheel.js';
import { celebrate, youDied, winLevel, fxActive, dismissFx, setWinFlair } from './fx.js';
import { LobbyMusic } from './music.js';
import { startWaiter } from './drinks.js';
import { createBar } from './booze.js';
import { watchAd } from './ads.js';
import { createSlots } from './slots.js';
import { createVip } from './vip.js';
import { createTab } from './tab.js';
import { createDave } from './dave.js';
import { createHangover } from './hangover.js';
import { createSettings } from './settings.js';
import { createCourier } from './courier.js';
import { createPhone } from './phone.js';
import { createFlair } from './flair3d.js';
import { createLevels, itemLevel } from './levels.js';
import { createWallet, dailyLimit, RATE } from './wallet.js';
import { CATALOG } from './avatar.js';
import { createGoals, PERKS, BOOTH_DISCOUNT } from './goals.js';
import { emit, on } from './events.js';
import { createPerkDecor } from './perks3d.js';
import { createRoadmap } from './roadmap.js';
import { createMap } from './map.js';
import { createBank } from './bank.js';
import { createArcade } from './arcade.js';
import { createBlackjack } from './blackjack.js';
import { createRodeo } from './rodeo.js';
import { createPong } from './pong.js';
import { createHeist } from './heist.js';
import { createTableLife } from './tablelife.js';
import { createGirlfriend, WHO } from './girlfriend.js';
import { createNight } from './night.js';
import { createMartingale } from './strategy.js';
import { createHappenings } from './happenings.js';
import { createStonks } from './stonks.js';
import { createRival } from './rival.js';
import { createHouse } from './house.js';
import { createDrunkDial } from './drunkdial.js';
import { createDream } from './dream.js';
import { createGameShow } from './gameshow.js';
import { createTable3d } from './table3d.js';
import { createOnline } from './online.js';
import { createGoat } from './goat.js';
import { createReels } from './reels.js';
import { createDerby } from './derby.js';
import { initWorld, addWing, here, wingById, allWings, doorway, buildIn, toWorld, roomColliders, inWorld, FLOOR, EYE_H } from './world.js';
import { Studio } from './gameshow3d.js';
import { buildHall, HALL } from './hall3d.js';
import { makeRouter } from './floorplan.js';
import { startWaiter3d } from './waiter3d.js';
import { seatPick, sitDown, nearestSeat, standUp, sittingIn, heldBy, gameOn, stuck } from './world.js';
import { startBrawl, SECRET } from './brawl.js';
import { startBody, view } from './you3d.js';
import { initControls } from './controls.js';
import { startOthers, whereAmI } from './others3d.js';

const rand = (a, b) => a + Math.random() * (b - a);

// ---------- persistence ----------
const store = {
  get(k, d) {
    try {
      const v = localStorage.getItem(k);
      return v == null ? d : JSON.parse(v);
    } catch {
      return d;
    }
  },
  set(k, v) {
    try {
      localStorage.setItem(k, JSON.stringify(v));
    } catch {}
  },
};

const START_BALANCE = 1000;
const CHIPS = [1, 5, 25, 100, 500, 1000];

let balance = store.get('fr.balance', START_BALANCE);
let history = store.get('fr.history', []);
let session = 0;

// ---------- ⭐ levels, and 👛 the wallet (the only money the store takes) ----------
const levels = createLevels({ store, onGain: (xp) => gainedXp(xp), onLevelUp: (l) => levelledUp(l) });
// 📰 what happened tonight, for tomorrow morning's paper
const night = createNight({ store });
const wallet = createWallet({ store, level: () => levels.level() });
let pendingCash = 0; // cashed out, but still flying into the wallet
let bets = new Map();      // betKey -> amount
let actions = [];          // undo stack: { key, amount }
let lastBets = null;
let chipValue = 25;
let spinning = false;
let slots = null;          // the slot machine room, created further down
let blackjack = null;      // the blackjack room, likewise
let rodeo = null;          // 🐂 the mechanical bull, likewise
let pong = null;           // 🍺 beer pong in the back room, likewise
let heist = null;          // 🦹 Dave's big score, likewise
let online = null;         // 👯 the room you share with friends, likewise
let brawl = null;          // 💥 V punches; a golden gun somewhere (brawl.js)
let watching = false;      // the shared wheel is spinning and you have nothing riding on it
let ballOut = false;       // 👯 the room's ball is rolling (wherever you are): no more bets till it drops
let ballOutT = 0;
let spinLabel = 'SPIN';    // what the SPIN button built into the table says
let show = null;           // 🎡 Wheel of Misfortune, the game show that takes over the casino
let derby = null;          // 🏁 the goat derby out back, a 3D room like the bull

// only one 3D room renders at a time: the phone, settings etc. pause whichever room you're in
// (it's all one casino, drawn together: world.js)
function pause3dRooms() {
  wheel.pause();
  blackjack?.pause();
  rodeo?.pause();
  pong?.pause();
  derby?.pause();
  heist?.pause();
}
function resume3dRooms() {
  blackjack?.resume();
  rodeo?.resume();
  pong?.resume();
  if (heist?.isOpen()) heist.resume();
  // (the goat derby is still a screen of its own on top of the casino: the casino waits behind it)
  if (derby?.isOpen()) derby.resume();
  else wheel.resume();
}

const $ = (id) => document.getElementById(id);
const money = (n) =>
  (n < 0 ? '-' : '') + '$' + Math.abs(n).toLocaleString('en-US', { maximumFractionDigits: 0 });
const short = (n) => (n >= 1000 ? (n / 1000).toFixed(n % 1000 ? 1 : 0).replace('.0', '') + 'k' : String(n));

// ---------- sound ----------
const sound = {
  ctx: null,
  muted: store.get('fr.muted', false),
  ensure() {
    if (!this.ctx) {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      this.buildDrunkBus();
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
    return this.ctx;
  },
  /** Everything (effects + music) goes through here, so being drunk warps it all. */
  bus() {
    this.ensure();
    return this.master;
  },
  // input → wobbling delay (pitch warble) → drive → muffle → out, plus a swimmy echo send
  buildDrunkBus() {
    const c = this.ctx;
    const input = (this.master = c.createGain());
    const warble = c.createDelay(0.1);
    warble.delayTime.value = 0.02;
    const lfoA = c.createOscillator();
    const lfoB = c.createOscillator();
    lfoA.frequency.value = 0.37;
    lfoB.frequency.value = 0.93;
    this.wobA = c.createGain();
    this.wobB = c.createGain();
    this.wobA.gain.value = this.wobB.gain.value = 0;
    lfoA.connect(this.wobA).connect(warble.delayTime);
    lfoB.connect(this.wobB).connect(warble.delayTime);
    lfoA.start();
    lfoB.start();

    const drive = (this.drive = c.createWaveShaper());
    drive.oversample = '2x';
    const muffle = (this.muffle = c.createBiquadFilter());
    muffle.type = 'lowpass';
    muffle.frequency.value = 20000;
    muffle.Q.value = 0.9;

    const echo = c.createDelay(1);
    echo.delayTime.value = 0.29;
    const feedback = c.createGain();
    feedback.gain.value = 0.42;
    this.echoSend = c.createGain();
    this.echoSend.gain.value = 0;

    input.connect(warble).connect(drive).connect(muffle).connect(c.destination);
    muffle.connect(this.echoSend).connect(echo).connect(feedback).connect(echo);
    echo.connect(c.destination);
    this.setDrunk(this.drunkLevel || 0);
  },
  setDrunk(level) {
    this.drunkLevel = level;
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    //            sober   tipsy   buzzed  drunk   wasted
    const wob =   [0,     0.0012, 0.003,  0.0055, 0.009][level];
    const cut =   [20000, 9000,   4200,   2200,   1300][level];
    const wet =   [0,     0.06,   0.14,   0.24,   0.36][level];
    const crunch = [0,    0,      0,      8,      30][level];
    this.wobA.gain.setTargetAtTime(wob, t, 0.4);
    this.wobB.gain.setTargetAtTime(wob * 0.45, t, 0.4);
    this.muffle.frequency.setTargetAtTime(cut, t, 0.4);
    this.echoSend.gain.setTargetAtTime(wet, t, 0.4);
    if (crunch) {
      const curve = new Float32Array(1024);
      for (let i = 0; i < curve.length; i++) {
        const x = (i / (curve.length - 1)) * 2 - 1;
        curve[i] = ((1 + crunch / 10) * x) / (1 + (crunch / 10) * Math.abs(x));
      }
      this.drive.curve = curve;
    } else {
      this.drive.curve = null;
    }
  },
  blip(freq, dur, type = 'sine', vol = 0.2, delay = 0) {
    if (this.muted) return;
    const c = this.ensure();
    const t = c.currentTime + delay;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.bus());
    o.start(t);
    o.stop(t + dur);
  },
  tick(v) { this.blip(2200 + Math.random() * 800, 0.025, 'square', 0.03 + 0.05 * v); },
  chip() { this.blip(1100, 0.05, 'triangle', 0.15); this.blip(1600, 0.04, 'triangle', 0.08, 0.02); },
  win(level = 0) {
    // rising arpeggio, then a held major chord; bigger wins go higher and ring longer
    const notes = [523, 659, 784, 1047, 1319, 1568].slice(0, 4 + level);
    notes.forEach((f, i) => this.blip(f, 0.25, 'triangle', 0.16, i * 0.09));
    const end = notes.length * 0.09;
    [523, 659, 784, 1047].forEach((f) => this.blip(f * (level >= 2 ? 2 : 1), 1 + level * 0.4, 'triangle', 0.09, end));
    for (let i = 0; i < 6 + level * 8; i++) this.blip(rand(2200, 3600), 0.12, 'sine', 0.05, end + i * 0.07);
    if (level >= 2) this.boom(0.35);
  },
  // Continuous ball-on-wood roll: filtered noise whose level, pitch and wobble follow the ball speed.
  roll: null,
  noiseBuf() {
    const c = this.ensure();
    if (!this._noise) {
      this._noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
      const d = this._noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    return this._noise;
  },
  rollUpdate(speed, trackPos) {
    const on = speed > 0 && !this.muted;
    if (!this.roll) {
      if (!on) return;
      const c = this.ensure();
      const src = c.createBufferSource();
      src.buffer = this.noiseBuf();
      src.loop = true;
      // bright "whirr" of the ball on the polished track
      const bp = c.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = 1.4;
      const whirr = c.createGain();
      whirr.gain.value = 0;
      // low rumble through the wooden bowl
      const lp = c.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 160;
      const rumble = c.createGain();
      rumble.gain.value = 0;
      // wobble once per lap, as the ball passes you
      const wob = c.createGain();
      const lfo = c.createOscillator();
      const lfoDepth = c.createGain();
      lfoDepth.gain.value = 0.35;
      lfo.connect(lfoDepth).connect(wob.gain);
      src.connect(bp).connect(whirr).connect(wob);
      src.connect(lp).connect(rumble).connect(wob);
      wob.connect(this.bus());
      src.start();
      lfo.start();
      this.roll = { c, src, lfo, bp, whirr, rumble };
    }
    const { c, bp, whirr, rumble, lfo } = this.roll;
    const t = c.currentTime;
    const s = on ? speed : 0;
    whirr.gain.setTargetAtTime(on ? 0.025 + 0.13 * s * (0.5 + 0.5 * trackPos) : 0, t, 0.06);
    rumble.gain.setTargetAtTime(on ? 0.15 + 0.3 * s : 0, t, 0.08);
    bp.frequency.setTargetAtTime(500 + 2600 * s * (0.6 + 0.4 * trackPos), t, 0.08);
    lfo.frequency.setTargetAtTime(1 + 4 * s, t, 0.1);
    if (!on) {
      const r = this.roll;
      this.roll = null;
      setTimeout(() => { r.src.stop(); r.lfo.stop(); }, 400);
    }
  },
  clack() {
    // wooden "tock" as the ball hits a diamond deflector
    if (this.muted) return;
    const c = this.ensure();
    const t = c.currentTime;
    const src = c.createBufferSource();
    src.buffer = this.noiseBuf();
    const bp = c.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1500;
    bp.Q.value = 3;
    const g = c.createGain();
    g.gain.setValueAtTime(0.5, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
    src.connect(bp).connect(g).connect(this.bus());
    src.start(t, Math.random(), 0.1);
    this.blip(820, 0.06, 'sine', 0.2);
    this.blip(1250, 0.05, 'triangle', 0.1, 0.09);
  },
  squeak(v = 1) {
    // 🐔 a rubber chicken, squeezed: a nasal "eeek" that bends up, then sags
    if (this.muted) return;
    const c = this.ensure();
    const t = c.currentTime;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = 'square';
    o.frequency.setValueAtTime(900, t);
    o.frequency.exponentialRampToValueAtTime(2000 + Math.random() * 600, t + 0.05);
    o.frequency.exponentialRampToValueAtTime(1300, t + 0.16);
    g.gain.setValueAtTime(0.06 * v, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
    o.connect(g).connect(this.bus());
    o.start(t);
    o.stop(t + 0.19);
  },
  boom(vol = 0.5, delay = 0) {
    if (this.muted) return;
    const c = this.ensure();
    const t = c.currentTime + delay;
    const o = c.createOscillator();
    const g = c.createGain();
    o.frequency.setValueAtTime(120, t);
    o.frequency.exponentialRampToValueAtTime(30, t + 1.2);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.6);
    o.connect(g).connect(this.bus());
    o.start(t);
    o.stop(t + 1.6);
  },
  died() {
    // deep impact followed by a slow, mournful drone
    if (this.muted) return;
    this.boom(0.7);
    const c = this.ensure();
    const t = c.currentTime + 0.15;
    [[73.4, 'sawtooth', 0.05], [110, 'triangle', 0.08], [87.3, 'sine', 0.1]].forEach(([f, type, vol]) => {
      const o = c.createOscillator();
      const g = c.createGain();
      const lp = c.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 600;
      o.type = type;
      o.frequency.setValueAtTime(f, t);
      o.frequency.linearRampToValueAtTime(f * 0.94, t + 3.5);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + 0.9);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 3.8);
      o.connect(lp).connect(g).connect(this.bus());
      o.start(t);
      o.stop(t + 3.9);
    });
  },
  cash() { [880, 1320, 1760].forEach((f, i) => this.blip(f, 0.15, 'sine', 0.15, i * 0.07)); },
  clink() { [2637, 3136, 2349].forEach((f, i) => this.blip(f, 0.22, 'sine', 0.05, i * 0.06)); },
  armed() {
    // two-tone alarm as the ALL IN button is armed
    for (let i = 0; i < 4; i++) this.blip(i % 2 ? 660 : 880, 0.14, 'square', 0.07, i * 0.15);
  },
  allIn() {
    // rising whoosh into a big impact
    if (this.muted) return;
    const c = this.ensure();
    const t = c.currentTime;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(120, t);
    o.frequency.exponentialRampToValueAtTime(1400, t + 0.45);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.09, t + 0.4);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
    o.connect(g).connect(this.bus());
    o.start(t);
    o.stop(t + 0.52);
    this.boom(0.8, 0.45);
    [262, 330, 392, 523].forEach((f) => this.blip(f, 0.9, 'sawtooth', 0.04, 0.45));
  },
};

// ---------- bet definitions ----------
const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const ALL = range(1, 36);
const BETS = {};
for (let n = 0; n <= 36; n++) BETS['n' + n] = { label: String(n), covers: [n], pays: 35 };
Object.assign(BETS, {
  low:    { label: '1 to 18',  covers: range(1, 18), pays: 1 },
  high:   { label: '19 to 36', covers: range(19, 36), pays: 1 },
  even:   { label: 'EVEN',     covers: ALL.filter((n) => n % 2 === 0), pays: 1 },
  odd:    { label: 'ODD',      covers: ALL.filter((n) => n % 2 === 1), pays: 1 },
  red:    { label: 'RED',      covers: ALL.filter((n) => RED.has(n)), pays: 1 },
  black:  { label: 'BLACK',    covers: ALL.filter((n) => !RED.has(n)), pays: 1 },
  dozen1: { label: '1st 12',   covers: range(1, 12), pays: 2 },
  dozen2: { label: '2nd 12',   covers: range(13, 24), pays: 2 },
  dozen3: { label: '3rd 12',   covers: range(25, 36), pays: 2 },
  col1:   { label: '2 to 1',   covers: ALL.filter((n) => n % 3 === 1), pays: 2 },
  col2:   { label: '2 to 1',   covers: ALL.filter((n) => n % 3 === 2), pays: 2 },
  col3:   { label: '2 to 1',   covers: ALL.filter((n) => n % 3 === 0), pays: 2 },
});
// Inside bets on the lines. Board rows run 3-6-9… (top) to 1-4-7… (bottom),
// so n's upper neighbour is n+1 and its right-hand neighbour is n+3.
const split = (a, b) => (BETS[`s${a}-${b}`] = { label: `Split ${a}/${b}`, covers: [a, b], pays: 17 });
for (let n = 1; n <= 36; n++) {
  if (n <= 33) split(n, n + 3);
  if (n % 3 !== 0) split(n, n + 1);
  if (n % 3 !== 0 && n <= 33) {
    BETS['c' + n] = { label: `Corner ${n}/${n + 1}/${n + 3}/${n + 4}`, covers: [n, n + 1, n + 3, n + 4], pays: 8 };
  }
}
[1, 2, 3].forEach((n) => split(0, n));
// Streets (a column of three) and six-lines (two neighbouring columns), keyed by their lowest number
for (let n = 1; n <= 34; n += 3) {
  BETS['st' + n] = { label: `Street ${n}–${n + 2}`, covers: range(n, n + 2), pays: 11 };
  if (n <= 31) BETS['sl' + n] = { label: `Six line ${n}–${n + 5}`, covers: range(n, n + 5), pays: 5 };
}

// ---------- board ----------
const board = $('board');
const cells = {};

// Each cell gets two grid placements: the wide landscape table (--col/--row) and the
// portrait phone table (--vcol/--vrow), where 0 sits on top and numbers run down in rows of three.
function addCell(key, [col, row], [vcol, vrow], cls = '') {
  const el = document.createElement('button');
  el.type = 'button';
  el.className = 'cell ' + cls;
  el.dataset.key = key;
  el.style.setProperty('--col', col);
  el.style.setProperty('--row', row);
  el.style.setProperty('--vcol', vcol);
  el.style.setProperty('--vrow', vrow);
  el.innerHTML = `<span class="label">${BETS[key].label}</span><span class="stack"></span>`;
  board.appendChild(el);
  cells[key] = el;
}

addCell('n0', ['1', '1 / 4'], ['3 / 6', '1'], 'num green zero');
for (let n = 1; n <= 36; n++) {
  addCell(
    'n' + n,
    [String(Math.ceil(n / 3) + 1), String(3 - ((n - 1) % 3))],
    [String(3 + ((n - 1) % 3)), String(1 + Math.ceil(n / 3))],
    'num ' + colorOf(n)
  );
}
addCell('col3', ['14', '1'], ['5', '14'], 'outside');
addCell('col2', ['14', '2'], ['4', '14'], 'outside');
addCell('col1', ['14', '3'], ['3', '14'], 'outside');
[1, 2, 3].forEach((k) =>
  addCell('dozen' + k, [`${4 * k - 2} / ${4 * k + 2}`, '4'], ['2', `${4 * k - 2} / span 4`], 'outside side')
);
['low', 'even', 'red', 'black', 'odd', 'high'].forEach((k, i) =>
  addCell(
    k,
    [`${2 + 2 * i} / ${4 + 2 * i}`, '5'],
    ['1', `${2 + 2 * i} / span 2`],
    'outside side ' + (k === 'red' || k === 'black' ? 'swatch ' + k : '')
  )
);
cells.red.querySelector('.label').innerHTML = '<i class="diamond red"></i>';
cells.black.querySelector('.label').innerHTML = '<i class="diamond black"></i>';

// Hotspots sitting on the lines of a number cell (right edge, top edge, top-right corner, left edge)
function addHotspot(key, n, where) {
  const el = document.createElement('span');
  el.className = 'hot ' + where;
  el.dataset.key = key;
  el.innerHTML = '<span class="stack"></span>';
  cells['n' + n].appendChild(el);
  cells[key] = el;
}
for (let n = 1; n <= 36; n++) {
  if (n <= 33) addHotspot(`s${n}-${n + 3}`, n, 'edge-r');
  if (n % 3 !== 0) addHotspot(`s${n}-${n + 1}`, n, 'edge-t');
  if (BETS['c' + n]) addHotspot('c' + n, n, 'corner');
}
[1, 2, 3].forEach((n) => addHotspot(`s0-${n}`, n, 'edge-l'));
// Streets / six-lines sit on the bottom edge of the bottom row (1, 4, 7 …)
for (let n = 1; n <= 34; n += 3) {
  addHotspot('st' + n, n, 'edge-b');
  if (BETS['sl' + n]) addHotspot('sl' + n, n, 'corner-b');
}

const betTarget = (e) => e.target.closest('[data-key]');
board.addEventListener('click', (e) => {
  const t = betTarget(e);
  if (t) betClick(t.dataset.key);
});
// A click on a bet: on the (hidden) board, or on the felt in 3D
function betClick(key) {
  // a drunk hand doesn't always land where it aimed
  if (!spinning && Math.random() < booze.missChance()) {
    const missed = drunkMiss(key);
    if (missed !== key) {
      key = missed;
      toast(`*hic* ${BETS[key].label}… close enough 🥴`);
    }
  }
  if (allIn) return goAllIn(key);
  let amount = chipValue;
  if (booze.level() >= 3 && Math.random() < 0.25) {
    const up = CHIPS[CHIPS.indexOf(chipValue) + 1];
    if (up && up <= balance) {
      amount = up;
      toast(`Big spender! You meant ${money(up)}, right? 🥴`);
    }
  }
  placeBet(key, amount);
}
// Where a wobbly chip ends up: a neighbouring number, or some other even-money bet
function drunkMiss(key) {
  const b = BETS[key];
  if (b.covers.length > 6) return pick(['red', 'black', 'odd', 'even', 'low', 'high'].filter((k) => k !== key));
  const n = b.covers[0];
  const near = n === 0 ? [1, 2, 3] : [n - 3, n + 3, n % 3 !== 0 ? n + 1 : n - 1, n % 3 !== 1 ? n - 1 : n + 1].filter((v) => v >= 1 && v <= 36);
  return 'n' + pick(near);
}
const pick = (arr) => arr[(Math.random() * arr.length) | 0];
board.addEventListener('contextmenu', (e) => {
  const t = betTarget(e);
  if (!t) return;
  e.preventDefault();
  removeBet(t.dataset.key);
});
board.addEventListener('mouseover', (e) => {
  const t = betTarget(e);
  board.querySelectorAll('.covered').forEach((c) => c.classList.remove('covered'));
  if (t && BETS[t.dataset.key].covers.length > 1) {
    BETS[t.dataset.key].covers.forEach((n) => cells['n' + n].classList.add('covered'));
  }
});
board.addEventListener('mouseleave', () =>
  board.querySelectorAll('.covered').forEach((c) => c.classList.remove('covered'))
);

// ---------- chips: rack, spot stacks, flying chips ----------
// What is *drawn* can lag the real state while chips are in the air; once nothing
// is flying, render() snaps the drawing back to the real balance and bets.
const shown = { bank: balance, spots: new Map() };
let inflight = 0;

const DESC = [...CHIPS].reverse();
function breakdown(amount) {
  const out = [];
  let a = Math.floor(amount);
  for (const c of DESC) while (a >= c) { out.push(c); a -= c; }
  return out;
}
function countsOf(amount) {
  const m = {};
  let a = Math.floor(Math.max(0, amount));
  for (const c of DESC) { m[c] = Math.floor(a / c); a -= m[c] * c; }
  return m;
}
// Split an amount into at most `max` flying chips (the last one carries any remainder)
function pieces(amount, max = 6) {
  const b = breakdown(amount);
  if (b.length <= max) return b.map((v) => ({ value: v, denom: v }));
  const head = b.slice(0, max - 1).map((v) => ({ value: v, denom: v }));
  head.push({ value: b.slice(max - 1).reduce((s, v) => s + v, 0), denom: b[max - 1] });
  return head;
}

// Rack: one column per denomination, doubling as the chip picker
const rackCols = {};
const RACK_VISIBLE = 14;
CHIPS.forEach((v) => {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'rack-col';
  b.dataset.value = v;
  b.innerHTML = `<span class="rack-stack"></span><span class="rack-count"></span>`;
  b.addEventListener('click', () => selectChip(v));
  $('rackCols').appendChild(b);
  rackCols[v] = b;
});

function selectChip(v) {
  if (chipValue === v) return;
  chipValue = v;
  renderRack();
  sound.chip();
}
let table = null; // 🪙 the table in 3D (table3d.js), made with the wheel further down

function renderRack() {
  const counts = countsOf(shown.bank);
  table?.setRack(counts, chipValue, balance);
  CHIPS.forEach((v) => {
    const col = rackCols[v];
    const vis = Math.min(counts[v], RACK_VISIBLE);
    const stack = col.querySelector('.rack-stack');
    if (stack.childElementCount !== vis) {
      stack.innerHTML = Array.from({ length: vis }, (_, i) => `<i class="pchip c${v}" style="--i:${i}"></i>`).join('');
    }
    col.querySelector('.rack-count').innerHTML = `<b>${short(v)}</b>×${counts[v]}`;
    col.classList.toggle('active', v === chipValue);
    col.classList.toggle('empty', v > balance);
    col.title = `${money(v)} chips: ${counts[v]}`;
  });
  $('rackTotal').textContent = money(shown.bank);
}

function renderSpot(key) {
  const amt = shown.spots.get(key) || 0;
  table?.setSpot(key, amt);
  const stack = cells[key].querySelector('.stack');
  if (amt <= 0) {
    stack.innerHTML = '';
    return;
  }
  const chips = breakdown(amt).slice(0, 7).reverse(); // biggest chip on top
  stack.innerHTML =
    chips.map((c, i) => `<i class="schip c${c}" style="--i:${i}"></i>`).join('') +
    `<span class="stack-label" style="--n:${chips.length - 1}">${short(amt)}</span>`;
}
function addSpot(key, v) {
  shown.spots.set(key, (shown.spots.get(key) || 0) + v);
  renderSpot(key);
}
function addBank(v) {
  shown.bank += v;
  renderRack();
}

// Where things are, in the room: a bet's spot on the felt, your rack, the wheel, or anything
// else on screen (Dave's bubble, the phone button…), found on the felt under that screen point.
const rackPoint = (v) => () => table.rackTop(v);
const dealerPoint = () => table.dealer();
function resolvePoint(p) {
  if (typeof p === 'function') return resolvePoint(p());
  if (p?.isVector3) return p;
  if (p instanceof Element) {
    const key = p.dataset?.key;
    if (key && cells[key] === p) return table.spotPos(key);
    const r = p.getBoundingClientRect();
    // something off-screen or hidden: it comes from (or goes to) just over your shoulder
    if (!r.width && !r.height) return wheel.overShoulder();
    return wheel.screenToTable(r.left + r.width / 2, r.top + r.height / 2);
  }
  if (p && typeof p.x === 'number') return wheel.screenToTable(p.x, p.y);
  return wheel.overShoulder();
}

/** Throw one chip through the air from `from` to `to` (spots, elements, points or getters). */
function fly(from, to, denom, { delay = 0, onStart, onLand, fade = false } = {}) {
  inflight++;
  setTimeout(() => {
    onStart?.();
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      onLand?.();
      if (--inflight === 0) render();
    };
    table.fly(resolvePoint(from), resolvePoint(to), denom, { fade }).then(finish);
    setTimeout(finish, 1600); // in case the room isn't drawing (you're on your phone, in another room)
  }, delay);
}

/** Chips leave the rack and land on a betting spot. */
function throwToSpot(key, amount, delay = 0, maxChips = 6) {
  addBank(-amount);
  pieces(amount, maxChips).forEach((p, i) =>
    fly(rackPoint(p.denom)(), cells[key], p.denom, {
      delay: delay + i * 70,
      onLand: () => {
        addSpot(key, p.value);
        sound.chip();
      },
    })
  );
}
/** Chips on a spot go back to the rack. */
function returnToRack(key, amount, delay = 0) {
  pieces(amount).forEach((p, i) =>
    fly(cells[key], rackPoint(p.denom), p.denom, {
      delay: delay + i * 60,
      onStart: () => addSpot(key, -p.value),
      onLand: () => {
        addBank(p.value);
        sound.chip();
      },
    })
  );
}

// ---------- betting actions ----------
const totalBets = () => [...bets.values()].reduce((a, b) => a + b, 0);

function clearHighlights() {
  board.querySelectorAll('.winner, .won, .lost').forEach((c) => c.classList.remove('winner', 'won', 'lost'));
}

function placeBet(key, amount = chipValue, record = true, delay = 0, maxChips = 6) {
  if (spinning) return false;
  if (ballOut) {
    toast("🎡 No more bets! The room's ball is rolling. Chips down after it drops ride the next one.");
    return false;
  }
  if (balance < amount) {
    toast('Not enough balance: add some fake funds in the 📱 🏦 Bank');
    nudgeBank();
    return false;
  }
  clearHighlights();
  balance -= amount;
  bets.set(key, (bets.get(key) || 0) + amount);
  if (record) actions.push({ key, amount });
  throwToSpot(key, amount, delay, maxChips);
  render();
  return true;
}

function removeBet(key) {
  if (spinning || !bets.has(key)) return;
  const amt = bets.get(key);
  balance += amt;
  bets.delete(key);
  actions = actions.filter((a) => a.key !== key);
  returnToRack(key, amt);
  render();
}

$('undoBtn').addEventListener('click', () => {
  if (spinning || !actions.length) return;
  const { key, amount } = actions.pop();
  const left = bets.get(key) - amount;
  left > 0 ? bets.set(key, left) : bets.delete(key);
  balance += amount;
  returnToRack(key, amount);
  render();
});

$('clearBtn').addEventListener('click', () => {
  if (spinning) return;
  [...bets.entries()].forEach(([key, amt], i) => returnToRack(key, amt, i * 50));
  balance += totalBets();
  bets.clear();
  actions = [];
  render();
});

$('rebetBtn').addEventListener('click', () => {
  if (spinning || !lastBets) return;
  const need = [...lastBets.values()].reduce((a, b) => a + b, 0);
  if (need > balance) return toast(`Rebet needs ${money(need)} — you have ${money(balance)}`);
  [...lastBets.entries()].forEach(([key, amt], i) => placeBet(key, amt, true, i * 90));
});

// ---------- ALL IN ----------
let allIn = false;
function setAllIn(on) {
  allIn = on;
  const b = $('allInBtn');
  b.classList.toggle('armed', on);
  b.setAttribute('aria-pressed', String(on));
  board.classList.toggle('allin-armed', on);
  table?.setMarks({ armed: on });
  b.disabled = !on && (spinning || balance < 1);
}
$('allInBtn').addEventListener('click', () => {
  if (spinning) return;
  if (allIn) return setAllIn(false);
  if (balance < 1) return toast('Nothing left to go all in with — add some fake funds');
  setAllIn(true);
  sound.armed();
  toast(`ALL IN armed — your next spot gets all ${money(balance)}`);
});
function goAllIn(key) {
  const amount = balance;
  setAllIn(false);
  if (amount < 1) return;
  placeBet(key, amount, true, 0, 12);
  sound.allIn();
  document.querySelectorAll('header, main').forEach((el) => {
    el.classList.remove('shake-2');
    void el.offsetWidth;
    el.classList.add('shake-2');
    setTimeout(() => el.classList.remove('shake-2'), 1000);
  });
  toast(`ALL IN! ${money(amount)} on ${BETS[key].label}`);
}

$('doubleBtn').addEventListener('click', () => {
  if (spinning || !bets.size) return;
  const need = totalBets();
  if (need > balance) return toast(`Doubling needs another ${money(need)}`);
  [...bets.entries()].forEach(([key, amt], i) => placeBet(key, amt, true, i * 90));
});

// ---------- spin ----------
const wheel = new RouletteWheel($('wheel'), {
  // in 🐔 chicken mode the knocks squeak instead (chickenMode is defined with the store, further down)
  onTick: (v) => (chickenMode() ? sound.squeak(0.25 + 0.5 * v) : sound.tick(v)),
  onRoll: (speed, trackPos) => sound.rollUpdate(speed, trackPos),
  onClack: () => {
    chickenMode() ? sound.squeak() : sound.clack();
    happen.clack();
  },
});
// Frames stop while the tab is hidden, so don't leave the roll droning
document.addEventListener('visibilitychange', () => document.hidden && sound.rollUpdate(0, 0));

// ---------- 🚶 first person: the table in 3D, and doors to the other rooms ----------
// The DOM board, rack and buttons still exist (hidden): they hold the rules and the state.
// What you see and click is the felt, the rack and the buttons on the table in front of you.
const TABLE_BUTTONS = [
  { id: 'allInBtn', label: 'ALL IN', x: -2.0, w: 1.1, round: true, color: '#c0182a', tip: '☢️ ALL IN: your next spot gets everything (G)' },
  { id: 'undoBtn', label: 'UNDO', x: 2.05, w: 1.1, color: '#3a3f4a', tip: 'Undo the last chip (Z)' },
  { id: 'clearBtn', label: 'CLEAR', x: 3.3, w: 1.1, color: '#3a3f4a', tip: 'Take every chip back (C)' },
  { id: 'rebetBtn', label: 'REBET', x: 4.55, w: 1.1, color: '#2d5f9a', tip: 'Same again (R)' },
  { id: 'doubleBtn', label: '×2', x: 5.8, w: 1.1, color: '#2d5f9a', tip: 'Double everything on the table (X)' },
  { id: 'mgBtn', label: '🔁 MARTINGALE', x: 7.1, w: 1.25, color: '#6b2fb3', tip: '🔁 The Martingale button' },
  { id: 'mgAutoBtn', label: 'AUTO', x: 8.35, w: 0.9, color: '#6b2fb3', tip: 'Let the system spin by itself' },
  { id: 'spinBtn', label: 'SPIN', x: 0, w: 2.2, color: '#13894a', tip: 'SPIN (Space)' },
];
table = createTable3d({ wheel, has: (k) => k in BETS, buttons: TABLE_BUTTONS });
// ---------- 🏛️ one big casino: the rooms are wings off this hall, through open archways ----------
// Each room is the same 3D room it always was, built into the casino where its archway is
// (world.js), the moment you get near it, and put away when you're far off. You walk in.
initWorld({ renderer: wheel.renderer, camera: wheel.camera, scene: wheel.scene, fp: wheel.fp });
document.body.classList.add('world');
// a room's own body class says "a room is open"; out here what matters is whether you're IN it
const quietly = (cls, fn) => {
  const r = fn();
  document.body.classList.remove(cls);
  return r;
};
const WINGS = [
  {
    id: 'blackjack', name: 'BLACKJACK', emoji: '🃏', color: '#3fa9ff', at: [-45, 60], out: 's', eye: 2.35, floor: -1.34, box: [-8, -8, 8, 8], height: 46,
    open: () => quietly('in-blackjack', () => blackjack?.open()), close: () => blackjack?.close(true), isOpen: () => !!blackjack?.isOpen(), busy: () => !!blackjack?.busy(),
  },
  {
    id: 'pong', name: 'BEER PONG', emoji: '🍺', color: '#ffd23f', at: [22, 60], out: 's', eye: 1.65, floor: 0, box: [-1.7, -2.4, 1.7, 5], height: 30,
    open: () => quietly('in-pong', () => pong?.open()), close: () => pong?.close(true), isOpen: () => !!pong?.isOpen(), busy: () => !!pong?.busy(),
  },
  {
    id: 'rodeo', name: "OL' PAYOUT", emoji: '🐂', color: '#ffa040', at: [-100, 0], out: 'w', eye: 2.1, floor: 0, box: [-8.5, -8.5, 8.5, 8.5], height: 46, floorColor: 0x2a170b,
    open: () => quietly('in-rodeo', () => rodeo?.open()), close: () => rodeo?.close(true), isOpen: () => !!rodeo?.isOpen(), busy: () => !!rodeo?.busy(),
  },
  {
    // an open-air courtyard under Dragon Rush's own sky
    id: 'slots', name: 'DRAGON RUSH', emoji: '🐉', color: '#ff2d9a', at: [100, -4], out: 'e', eye: 7, floor: -4.6, box: [-20, -10, 20, 32], height: 40, clip: 'near', ceiling: false, floorColor: 0x2a0c22,
    open: () => slots?.wake(), close: () => slots?.sleep(), isOpen: () => !!slots?.awake(), busy: () => !!slots?.busy(),
    enter: () => slots?.show({ quick: true }), leave: () => slots?.hide({ quick: true, force: true }),
  },
];
for (const w of WINGS) {
  addWing({
    gate: () => travelBlocked(w.id), // the rope's up across the archway: and why
    onBlocked: (why) => toast(why),
    ...w,
    enter: () => {
      setAllIn(false);
      w.enter?.();
    },
  });
}

// ---------- 🎬 the places things happen to you: the studio, the vault, the hotel, the kitchen ----------
// Real rooms off the hall like the games, roped off until something happens there. Then its scene
// is built in that room and you're walked in (or, the morning after, you wake up in it); once
// you're through the archway your eyes glide into the scene and it's all you see. When it's over
// you're standing in the room, and it stays as it was until you've wandered off.
const VENUES = {
  // the studio's set is there between shows too: you can look in past the rope
  studio: {
    name: 'WHEEL OF MISFORTUNE', emoji: '🎡', color: '#b04dff', at: [-50, -66], out: 'n', eye: 2.9, floor: 0, box: [-9, -4.2, 9, 10],
    closed: '📺 Closed set. The producers come and find you, not the other way round.',
    idle: () => new Studio(document.createElement('div'), settings.look()),
    colliders: [{ circle: [0, -0.6, 2.6] }, { circle: [-3, 1, 0.5] }],
  },
  hotel: {
    name: 'HOTEL', emoji: '🛎️', color: '#ffc233', at: [26, -66], out: 'n', eye: 3.4, floor: 0, box: [-5.9, -8.4, 5.9, 7.4], height: 30, ceiling: false,
    closed: "🛎️ Guests only. You'll get a room eventually, whether you want one or not.",
    wake: [4.9, 2.6], // where you get up, beside the bed
    colliders: [{ rect: [-4.1, 0.7, 4.1, 6.1] }, { rect: [1.7, 0.6, 3.3, 2] }],
  },
  heist: {
    name: 'STAFF ONLY', emoji: '🚫', color: '#ff3040', at: [74, -66], out: 'n', eye: 1.7, floor: 0, box: [-2, -20, 2, 6], height: 28,
    closed: '🚫 Staff only. Dave says he "knows a guy". Wait for his text.',
  },
  kitchen: {
    name: 'KITCHEN', emoji: '🍽️', color: '#40e0a0', at: [60, 60], out: 's', eye: 6.8, floor: -4, box: [-7.5, -4.5, 7.5, 9], height: 30,
    closed: "🍽️ Staff only. (Run up a tab you can't pay and they'll make an exception.)",
    colliders: [{ rect: [-7, -4.5, 7, 4.7] }],
  },
};
const place = {};
for (const [id, cfg] of Object.entries(VENUES)) place[id] = venue(id, cfg);

function venue(id, cfg) {
  let scene = null;
  let live = false;
  const solid = () => (w.colliders = roomColliders(w, cfg.colliders || []));
  const drop = () => {
    const s = scene;
    scene = null;
    s?.dispose();
  };
  const w = addWing({
    id,
    ...cfg,
    peek: !!cfg.idle,
    // what happened here is cleared away once you've wandered off (and it's only built near it)
    closeFar: true,
    noPrebuild: true,
    lit: false, // dark until something's on (hall3d.js)
    tell: 5, // a word at the rope, not every time you walk past
    open: () => {
      if (scene || !cfg.idle) return;
      scene = cfg.idle();
      solid();
    },
    close: () => !live && drop(),
    isOpen: () => !!scene,
    busy: () => live,
    gate: () => (live || w.inside ? '' : cfg.closed),
    onBlocked: (why) => toast(why),
    enter: () => setAllIn(false),
    forceSeat: () => live,
    focus: () => live,
  });
  return {
    /** The event's scene, built here (whatever was standing here goes); off you go to it. */
    build(make, { wake = false } = {}) {
      drop();
      live = true;
      scene = buildIn(id, make);
      solid();
      const you = wheel.fp;
      if (wake && cfg.wake) {
        // you didn't walk here. nobody knows how you got here. least of all you.
        you.pos.copy(toWorld(w, new THREE.Vector3(cfg.wake[0], cfg.floor, cfg.wake[1]))).setY(0);
        you.yaw = Math.atan2(-w.dir[0], -w.dir[1]); // facing into the room
        you.pitch = 0;
        you.route = null;
      } else if (here() !== w) walkTo(id, true);
      return scene;
    },
    /** Resolves once you're in the scene's view (straight away, if it isn't built in the casino). */
    ready: () =>
      new Promise((done) => {
        const t = setInterval(() => (!live || !scene?.wing || w.seat >= 0.999) && (clearInterval(t), done()), 100);
      }),
    /** It's over: the room stays as it is until you've walked off. False: not ours, dispose it yourself. */
    release(s) {
      if (!s || s !== scene) return false;
      live = false;
      // the scene's lines back to the event (its HUD, its sounds) go quiet; it just stands there now
      for (const k of Object.keys(s)) if (/^on[A-Z]/.test(k) && typeof s[k] === 'function') s[k] = null;
      if (!w.inside) drop(); // you never got there: nothing to come back to
      return true;
    },
    wing: w,
  };
}

// 🖼️ and one room with no archway and no sign (brawl.js): the wall's down only once you've found it
addWing({ ...SECRET, gate: () => brawl?.gate() ?? '🖼️', onBlocked: () => {} });
const hall = buildHall(wheel.scene, allWings());
wheel.fp.colliders.push(...hall.colliders);
wheel.onFrame((dt, t) => hall.update(t));

/** Walk somewhere by yourself (the Map, clicking the slot machines, being led off by the producers):
 *  out of the room you're in, round the floor, in through that room's archway. 'roulette' walks you
 *  back to your spot. lock: your keys can't stop it (you're being walked, not walking). */
function walkTo(id, lock = false) {
  const you = wheel.fp;
  const to = id === 'roulette' ? null : wingById(id);
  const from = here();
  if (to && to === from) return; // already there
  const route = [];
  // out of the room you're in: to just inside its archway, then a few steps into the hall
  if (from) route.push(doorway(from, 6), doorway(from, -10));
  const p = from ? doorway(from, -10) : you.pos.clone();
  const q = to ? doorway(to, -10) : you.home.pos.clone();
  route.push(...floorRoute(p, q));
  if (to) route.push(doorway(to, 0), arrival(to));
  you.route = route;
  you.routeLock = lock;
}

/** Where a walk into a room ends: right up to its stool or spot, if it has one (a step short of it,
 *  on the door's side, so F sits you straight down), or a few steps in past the archway. */
function arrival(w) {
  const door = doorway(w, 22);
  if (!w.seatSpot || !w.room) return door;
  const spot = toWorld(w, w.seatSpot).setY(door.y);
  const back = door.clone().sub(spot);
  const d = back.length();
  return d < EYE_H * 1.3 ? door : spot.add(back.multiplyScalar((EYE_H * 1.3) / d));
}

/** The way across the hall from p to q (waypoints, ending at q) down the aisles: round the pit,
 *  between the slot banks, never through a table, a stool or a rope (floorplan.js finds it, over
 *  everything you can't walk through). (You, walking somewhere; the waiter, on his rounds.) */
const router = makeRouter(wheel.fp.colliders, HALL);
// (its map of the floor's made while the browser's idle, not the first time somebody walks)
(window.requestIdleCallback || ((fn) => setTimeout(fn, 1500)))(() => router.prepare());
function floorRoute(p, q) {
  return router.route(p, q).map(({ x, z }) => new THREE.Vector3(x, 0, z));
}
window.casino ??= {};
window.casino.you = wheel.fp; // you, on the floor (handy from the console)
window.casino.go = (id) => walkTo(id); // and off to a room, on foot
window.casino.here = () => here()?.id ?? 'roulette';
window.casino.wings = () => allWings(); // (for poking at from the console)

// the buttons on the table copy the hidden DOM ones (other modules change those too)
let btnPoll = 0;
wheel.onFrame((dt) => {
  if ((btnPoll -= dt) > 0) return;
  btnPoll = 0.12;
  for (const b of TABLE_BUTTONS) {
    const el = $(b.id);
    const text = el.textContent.trim().replace(/\s+/g, ' ');
    table.setButton(b.id, {
      disabled: el.disabled,
      hidden: el.hidden,
      pressed: el.getAttribute('aria-pressed') === 'true',
      label: b.id === 'allInBtn' ? 'ALL IN' : b.id === 'spinBtn' ? spinLabel : text.toUpperCase() || b.label,
    });
  }
});

// something else has the screen: no walking, and the mouse is let go
// (the rooms off the hall don't: you walk about in them the same as out here)
const FP_BLOCKERS = ['phone-on', 'bonus-active', 'kitchen-on', 'hangover-on', 'in-heist', 'in-show', 'dreaming', 'bw-dying'];
wheel.fp.blocked = () =>
  document.documentElement.classList.contains('ld-on') ||
  !!document.querySelector('dialog[open]') ||
  // (an event that walks you to it has you until you're there: then its scene has the screen)
  (FP_BLOCKERS.some((c) => document.body.classList.contains(c)) && !(wheel.fp.route && wheel.fp.routeLock));
// 📱 on your phone and nothing else: the mouse is your finger, but WASD (and Q / E) still walk you
// about. Texting and walking, like everybody does
wheel.fp.legsFree = () =>
  document.body.classList.contains('phone-on') &&
  !document.documentElement.classList.contains('ld-on') &&
  !document.querySelector('dialog[open]') &&
  !FP_BLOCKERS.some((c) => c !== 'phone-on' && document.body.classList.contains(c));

/** What a ray hits: a bet, a chip stack, a table button or a slot machine. */
function pickWorld(ray) {
  const bw = brawl?.pick(ray); // the crooked painting, the gun on its stand
  if (bw) return bw;
  if (here()) return seatPick(ray); // in a room: its consoles take the clicks (and there's the stool)
  const wt = waiter.pick?.(ray); // the waiter, if he's walking past (he's in front of the rest)
  if (wt) return wt;
  const t = table.pick(ray);
  if (t && t.distance < 30) return t;
  const far = ray.far;
  ray.far = 16;
  const s = ray.intersectObjects(wheel.scenery.slotMachines, true)[0];
  ray.far = far;
  return s ? { slots: true, distance: s.distance } : null;
}
function aimLabel(hit) {
  if (!hit) return '';
  if (hit.bet) {
    const b = BETS[hit.bet];
    const on = bets.get(hit.bet);
    if (allIn) return `☢️ ALL IN on <b>${b.label}</b> · pays ${b.pays}:1`;
    return `<b>${b.label}</b> · pays ${b.pays}:1${on ? ` · <em>${money(on)} on it</em>` : ` · click: ${money(chipValue)}`}`;
  }
  if (hit.chip) return `Bet with <b>${money(hit.chip)}</b> chips`;
  if (hit.button) {
    const b = TABLE_BUTTONS.find((x) => x.id === hit.button);
    return $(hit.button).disabled ? `<s>${b.tip}</s>` : b.tip;
  }
  if (hit.slots) return '🐉 <b>Dragon Rush</b> · through the east archway · click to walk there';
  if (hit.waiter) return '🍸 <b>The waiter</b> · click to snatch a drink off his tray';
  if (hit.brawl) return hit.label;
  if (hit.sit && hit.takenBy) return `${hit.sit.seatStand ? '🧍' : '🪑'} <b>Taken</b> · ${escHtml(hit.takenBy)} is playing${hit.spot?.key != null ? ' · 👊 V to change that' : ''}`;
  if (hit.sit) return `${hit.sit.seatLabel || (hit.sit.seatStand ? '🧍 <b>Step up</b>' : '🪑 <b>Sit down</b>')} · click, or F`;
  return '';
}
wheel.fp.onAim = (ray) => {
  // 🔫 the gun's out: everything's a target, nothing's a bet
  if (ray && brawl?.armed()) return table.setAim(null, []), wheel.fp.setLabel(brawl.aimLabel(ray));
  const hit = ray && pickWorld(ray);
  table.setAim(hit && (hit.bet || hit.chip || hit.button) ? hit : null, hit?.bet ? BETS[hit.bet].covers : []);
  wheel.fp.setLabel(aimLabel(hit));
};
wheel.fp.onPick = (ray, button) => {
  sound.ensure();
  if (button === 0 && brawl?.armed()) return brawl.fire(ray);
  const hit = pickWorld(ray);
  if (!hit) return;
  if (hit.brawl) return button === 0 && brawl.use(hit);
  if (hit.bet) return button === 2 ? removeBet(hit.bet) : button === 0 && betClick(hit.bet);
  if (button !== 0) return;
  if (hit.chip) return selectChip(hit.chip);
  if (hit.button) {
    table.pressButton(hit.button);
    return $(hit.button).click();
  }
  if (hit.slots) return walkTo('slots');
  if (hit.waiter) return waiter.snatch();
  if (hit.sit) return takeSeat(hit.sit, hit.spot);
};
// 🪑 F: sit down on the stool in front of you, or get up off it
addEventListener('keydown', (e) => {
  if (e.code !== 'KeyF' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
  if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName)) return;
  if (document.body.classList.contains('phone-on') || document.querySelector('dialog[open]')) return;
  if (getUp()) return;
  const w = here();
  if (w?.seatSpot && w.seat === 0) takeSeat(w);
});
// 🎥 B (or the 🎥 button on a touch screen): see yourself from behind. Any game puts you back in your eyes
function thirdPerson() {
  if (!inWorld()) return;
  view.third = !view.third;
  toast(view.third ? '🎥 Third person · B for your own eyes again' : '👀 Your own eyes');
}
addEventListener('keydown', (e) => {
  if (e.code !== 'KeyB' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
  if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName) || document.querySelector('dialog[open]')) return;
  thirdPerson();
});
if (inWorld() && matchMedia('(pointer: coarse)').matches) {
  const cam = Object.assign(document.createElement('button'), { type: 'button', className: 'bw-btn bw-cam', textContent: '🎥', ariaLabel: 'See yourself' });
  cam.addEventListener('click', thirdPerson);
  document.body.appendChild(cam);
}
// a friend's name, in the crosshair's label (that's markup)
const escHtml = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
function takeSeat(w, spot = nearestSeat(w)) {
  // 👯 one seat, one person: a friend in your room is on it (others3d.js says who), or a regular is
  if (spot?.taken) return toast(`${w.seatStand ? '🧍' : '🪑'} Taken: ${spot.taken} is playing. ${spot.key != null ? 'Find a free stool, or persuade them (V).' : 'Wait for them to get up.'}`);
  if (!sitDown(w, spot)) return toast(w.seatStand ? '🧍 Walk up to it first' : '🪑 Walk up to the stool first');
  toast(w.seatStand ? '🧍 F · step back' : '🪑 F · stand up');
}
// 🚶 Getting up (F, or Esc). You can always walk away from a game, like a real table: between rounds
// straight away; mid-round, press it again to mean it (the game says what it costs you: world.js
// standUp). If a game's gone quiet on you for a long while, once is enough. false: nothing has you.
let leaveAsked = 0;
function getUp() {
  const w = heldBy();
  if (!w) return false;
  const sure = performance.now() < leaveAsked;
  const r = standUp(sure);
  if (r === null) {
    leaveAsked = performance.now() + 4000;
    toast(`${w.seatBusy || '⏳ A round is on.'} Press F (or Esc) again to leave anyway${w.quitSay ? ` (${w.quitSay})` : ''}.`);
  } else leaveAsked = 0;
  return true;
}
// …and the way out's on the controls card (bottom right) the whole time a game has you, with
// whatever else your keys and mouse do right now (controls.js)
initControls(wheel.fp);
// Esc with the mouse grabbed: the browser lets go of the mouse and keeps the key to itself, so
// fpcontrols.js tells us. Sat at a game, that's getting up (mid-round, the first one asks)
wheel.fp.onEscape = () => {
  if (!document.querySelector('dialog[open]')) getUp();
};
// scroll to change chip
wheel.renderer.domElement.addEventListener(
  'wheel',
  (e) => {
    if (wheel.fp.blocked()) return;
    e.preventDefault();
    const i = CHIPS.indexOf(chipValue) + (e.deltaY > 0 ? -1 : 1);
    if (CHIPS[i]) selectChip(CHIPS[i]);
  },
  { passive: false }
);


function randomNumber() {
  // unbiased 0..36 using the crypto RNG
  const buf = new Uint32Array(1);
  const limit = Math.floor(0xffffffff / 37) * 37;
  do crypto.getRandomValues(buf);
  while (buf[0] >= limit);
  return buf[0] % 37;
}

$('spinBtn').addEventListener('click', spin);
document.addEventListener('keydown', (e) => {
  if (e.code === 'Escape' && allIn) return setAllIn(false);
  if ((e.code === 'Space' || e.code === 'Escape') && fxActive()) {
    e.preventDefault();
    return dismissFx();
  }
  if (heist?.isOpen()) return heist.key(e);
  if (derby?.isOpen()) return derby.key(e);
  if (show?.isOpen()) return show.key(e);
  // the keys go to the room you're standing in (Escape doesn't shut it round you: walk out. Sat at its
  // game, Escape gets you up, the same as F)
  const room = here()?.id;
  if (room && e.code === 'Escape') {
    // (not the Esc that let go of the mouse: fpcontrols.js already got you up for that one, onEscape)
    const mouseEsc = wheel.fp.locked || performance.now() - (wheel.fp.unlockedAt || -1e9) < 200;
    if (!e.repeat && !mouseEsc && !document.querySelector('dialog[open]') && getUp()) e.preventDefault();
    return;
  }
  if (room === 'blackjack') return blackjack.key(e);
  if (room === 'rodeo') return rodeo.key(e);
  if (room === 'pong') return pong.key(e);
  if (room === 'slots') {
    // at Dragon Rush: Space pulls the lever
    if (e.code === 'Space' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) {
      e.preventDefault();
      slots.spin(true);
    }
    return;
  }
  if (room) return;
  if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) return;
  if (e.code === 'Space') {
    e.preventDefault();
    table.pressButton('spinBtn');
    spin();
    return;
  }
  // the table's buttons and your rack, from the keyboard (you're probably walking with WASD)
  if (wheel.fp.blocked() || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
  const btn = { KeyZ: 'undoBtn', KeyC: 'clearBtn', KeyR: 'rebetBtn', KeyX: 'doubleBtn', KeyG: 'allInBtn' }[e.code];
  if (btn) {
    table.pressButton(btn);
    $(btn).click();
    return;
  }
  const d = /^Digit([1-6])$/.exec(e.code);
  if (d) selectChip(CHIPS[d[1] - 1]);
});

// why you can't spin right now (null if you can)
function cantSpin() {
  if (stonks.halted()) return '📉 TRADING HALTED. The circuit breaker needs 3 seconds. So do you.';
  if (heist?.banned()) return `🚨 Security has your photo. No roulette for ${heist.banned()}s. (Dave is fine, thanks for asking.)`;
  if (!bets.size) return 'Place a bet first';
  const min = perkMin();
  if (totalBets() < min) return `${goals.perk('whale') ? '🐋 Whale mode' : '🎩 The high-roller table'}: minimum ${money(min)} a spin. You have ${money(totalBets())} down.`;
  return null;
}

function spin() {
  if (spinning) return;
  if (ballOut) return toast("🎡 The room's ball is rolling. Next round in a moment.");
  const why = cantSpin();
  if (why) return toast(why);
  sound.ensure();
  setAllIn(false);
  // 👯 in a room there's one wheel and it's the room's: SPIN joins its round (or starts the
  // countdown), never a second ball of your own. sharedRound() is next
  if (online.shared()) return online.ready();
  roll(randomNumber());
}

// 👯 the room's wheel: the room server picked n, and the one wheel in the hall spins to it for
// everybody in the room, wherever they are. At the table your chips ride it (if they were down
// before the ball went); anywhere else you see it spin from where you are, and they wait for you.
// late: the ball went that long ago (a slow connection, or you walked in mid-spin): catch up
function sharedRound(n, { late = 0, ride = true } = {}) {
  if (spinning) return; // (a spin of your own from before you joined the room: it finishes first)
  ballOut = true;
  clearTimeout(ballOutT);
  ballOutT = setTimeout(() => ((ballOut = false), render()), 16000); // (whatever happens to the wheel meanwhile)
  if (document.hidden || !tableIdle(bets.size > 0)) { // (with chips down, your phone can be out)
    if (bets.size) toast('👯 The shared wheel spun without you. Your chips stayed put.');
    return watchFromAfar(n, late);
  }
  const why = !bets.size ? null : !ride ? '👯 That ball was already rolling when you got here. Your chips ride the next one.' : cantSpin();
  if (why) toast(why);
  watching = !bets.size || !!why;
  roll(n, 4000, late); // a slow phone may need a while to find a run that really ends on n
}

// the room's ball, seen from across the hall (or from another room): the wheel spins and the
// number goes up on the board, but nothing of yours is on it and nothing here waits for it
let afar = 0;
async function watchFromAfar(n, late) {
  const my = ++afar;
  // (a shorter search for the run than at the table: nobody's chips ride on this one. And in
  // another room you see it through the archway, but you don't hear it)
  await wheel.spin(n, 1000, late, () => !!here());
  if (my !== afar || spinning) return; // (you left the room and spun one of your own meanwhile)
  ballOut = false;
  clearHighlights();
  cells['n' + n].classList.add('winner');
  remember(n);
  render();
}

async function roll(n, budgetMs, late = 0) {
  afar++;
  setAllIn(false);
  spinning = true;
  wheel.resume(); // it was paused if your phone is out
  if (!watching) lastBets = new Map(bets);
  hideResult();
  render();

  const landed = await wheel.spin(n, budgetMs, late);
  ballOut = false;
  const result = budgetMs ? n : landed; // at the shared table the server's number is the number
  if (!watching) return settle(result);
  clearHighlights();
  cells['n' + result].classList.add('winner');
  remember(result);
  showResult(result, 0, 0, 'You watched');
  watching = spinning = false;
  render();
}

function remember(n) {
  history.unshift(n);
  history = history.slice(0, 18);
  store.set('fr.history', history);
}

function settle(n) {
  const staked = totalBets();
  const straight = bets.has('n' + n);
  const labels = [...bets.keys()].map((k) => BETS[k].label);
  let returned = 0;
  [...bets.entries()].forEach(([key, amt], k) => {
    const win = BETS[key].covers.includes(n);
    cells[key].classList.add(win ? 'won' : 'lost');
    if (win) {
      // dealer pays out onto the spot, then the whole stack comes home to the rack
      const payout = amt * BETS[key].pays;
      returned += amt + payout;
      pieces(payout, 5).forEach((p, i) =>
        fly(dealerPoint, cells[key], p.denom, {
          delay: 300 + k * 90 + i * 80,
          onLand: () => { addSpot(key, p.value); sound.chip(); },
        })
      );
      pieces(amt + payout, 8).forEach((p, i) =>
        fly(cells[key], rackPoint(p.denom), p.denom, {
          delay: 1500 + k * 90 + i * 70,
          onStart: () => addSpot(key, -p.value),
          onLand: () => { addBank(p.value); sound.chip(); },
        })
      );
    } else {
      // losing chips are swept off to the wheel
      pieces(amt, 5).forEach((p, i) =>
        fly(cells[key], dealerPoint, p.denom, {
          delay: 600 + k * 60 + i * 60,
          onStart: () => addSpot(key, -p.value),
          fade: true,
        })
      );
    }
  });
  bets.clear();
  actions = [];
  cells['n' + n].classList.add('winner');
  const net = returned - staked;
  balance += returned;
  session += net;
  levels.bet(net > 0 ? 'win' : net < 0 ? 'loss' : 'push', staked, returned / staked, perkMult() * life.xpMult() * happen.xpMult(n));
  emit('spin', { game: 'roulette', net, staked, multiple: returned / staked, straight, n, labels, balance, drunk: booze.level() });
  life.onSpin(net);
  remember(n);

  showResult(n, net, returned);
  if (phone.isOpen()) toast(`🎡 ${n} ${colorOf(n)}. ${net > 0 ? `You win ${money(net)}` : net < 0 ? `You lose ${money(-net)}` : 'You broke even'}.`);
  dave.onSpin(net);
  if (net > 0) {
    const level = winLevel(net, staked);
    celebrate({ net, level, origin: { x: innerWidth / 2, y: innerHeight * 0.4 } });
    wheel.flash(level);
    sound.win(level);
    music.duck(0.35, 2 + level);
  } else if (net < 0) {
    setTimeout(() => {
      youDied({ lost: -net, broke: balance < 1 });
      sound.died();
      music.duck(0, 4);
    }, 350);
  }

  setTimeout(() => {
    spinning = false;
    render();
    if (balance < 1) {
      emit('broke');
      toast('Out of chips! Watch an ad for $100, or top up with a fake card in the 📱 🏦 Bank 📺');
      nudgeBank();
    }
  }, 1800);
  render();
}

function showResult(n, net, returned, even = 'Push — you broke even') {
  const el = $('result');
  const c = colorOf(n);
  const text =
    net > 0 ? `<span>You win <b>${money(net)}</b></span>` :
    net < 0 ? (returned ? `<span>Back ${money(returned)} · net <b>${money(net)}</b></span>` : `<span>You lose <b>${money(-net)}</b></span>`) :
    `<span>${even}</span>`;
  el.className = 'result show ' + (net > 0 ? 'win' : net < 0 ? 'lose' : '');
  el.innerHTML = `<div class="ball-num ${c}">${n}</div>
    <div class="result-text"><small>${c.toUpperCase()}${n ? ' · ' + (n % 2 ? 'ODD' : 'EVEN') : ''}</small>${text}</div>`;
}
function hideResult() {
  $('result').className = 'result';
}

// ---------- render ----------
function render() {
  $('balance').textContent = money(balance);
  $('onTable').textContent = money(totalBets());
  renderProgress();
  const s = $('session');
  s.textContent = (session > 0 ? '+' : '') + money(session);
  s.className = session > 0 ? 'pos' : session < 0 ? 'neg' : '';

  if (!inflight) {
    shown.bank = balance;
    shown.spots = new Map(bets);
  }
  for (const key in cells) {
    const amt = bets.get(key);
    renderSpot(key);
    cells[key].title = amt
      ? `${BETS[key].label}: ${money(amt)} (pays ${BETS[key].pays}:1)`
      : `${BETS[key].label} — pays ${BETS[key].pays}:1`;
  }

  // winners, losers and the number that came up, on the felt
  const marked = (cls) => new Set(Object.keys(cells).filter((k) => cells[k].classList.contains(cls)));
  table?.setMarks({ winner: [...marked('winner')][0] || null, won: marked('won'), lost: marked('lost'), armed: allIn });

  $('history').innerHTML = history
    .map((n, i) => `<span class="h ${colorOf(n)}${i === 0 ? ' latest' : ''}">${n}</span>`)
    .join('');

  renderSpinBtn();
  $('undoBtn').disabled = spinning || !actions.length;
  $('clearBtn').disabled = spinning || !bets.size;
  $('rebetBtn').disabled = spinning || !lastBets;
  $('doubleBtn').disabled = spinning || !bets.size;
  board.classList.toggle('locked', spinning);
  $('allInBtn').disabled = !allIn && (spinning || balance < 1);
  // only shown when you're completely broke: $0 and nothing on the felt
  $('adBtn').hidden = !(balance === 0 && !bets.size && !spinning);
  slots?.refresh();
  renderRack();

  // Stakes still on the felt count as yours until the wheel is spun
  store.set('fr.balance', spinning && !watching ? balance : balance + totalBets());
}
// (and the same on the button built into the table: spinLabel)
function renderSpinBtn() {
  const { text, label, off } =
    spinning || ballOut ? { text: 'No more bets…', label: 'NO MORE BETS', off: true } :
    online?.shared() ? online.button() :
    { text: 'SPIN', label: 'SPIN', off: false };
  spinLabel = label;
  $('spinBtn').disabled = off || !bets.size;
  if ($('spinBtn').textContent !== text) $('spinBtn').textContent = text;
}

// ---------- toast ----------
let toastTimer;
function toast(msg) {
  const t = $('toast');
  t.textContent = msg;
  // It's a popover, so it lives in the top layer. Re-showing it puts it back on top of any
  // modal dialog (like the drinks menu) that opened after it, instead of behind the backdrop.
  if (t.showPopover) {
    try {
      if (t.matches(':popover-open')) t.hidePopover();
      t.showPopover();
    } catch {}
  }
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2600);
}

// ---------- sound effects and lobby music (switches in 📱 Settings) ----------
function setMuted(on) {
  sound.muted = on;
  store.set('fr.muted', on);
}
const music = new LobbyMusic(() => sound.ensure(), () => sound.bus());
let musicOn = store.get('fr.music', true);
function setMusic(on) {
  musicOn = on;
  store.set('fr.music', on);
  on ? music.start() : music.stop();
}
// Browsers only allow audio after a user gesture, so start on the first one. The loading screen
// swallows its own key presses, so it sends `sjr:enter` from inside the gesture instead.
const kickoff = () => {
  if (musicOn) music.start();
  removeEventListener('pointerdown', kickoff);
  removeEventListener('keydown', kickoff);
  removeEventListener('sjr:enter', kickoff);
};
addEventListener('pointerdown', kickoff);
addEventListener('keydown', kickoff);
addEventListener('sjr:enter', kickoff);

// ---------- 💳 fake funds (paid for in the 🏦 Bank app on your phone) ----------
function deposit(amount) {
  balance += amount;
  // once the phone is away, the cashier's chips fly into your rack
  pieces(amount, 10).forEach((p, i) =>
    fly($('phoneBtn'), rackPoint(p.denom), p.denom, {
      delay: 1950 + i * 90,
      onLand: () => { addBank(p.value); sound.chip(); },
    })
  );
  render();
}

function resetBalance() {
  if (spinning) return false;
  if (!confirm(`Reset balance to ${money(START_BALANCE)} and clear history?`)) return false;
  bets.clear();
  actions = [];
  lastBets = null;
  balance = START_BALANCE;
  session = 0;
  history = [];
  store.set('fr.history', history);
  clearHighlights();
  hideResult();
  render();
  return true;
}

// ---------- 🍸 free drinks (not for you) ----------
const booze = createBar({
  stage: document.querySelector('.stage'),
  store,
  sound,
  toast,
  getBalance: () => balance,
  spend: (v) => {
    balance -= v;
    render();
  },
  passOut: () => dream.start(), // 🌀 created below, with the morning after it wakes you into
});
// in the casino he's a real waiter on the floor, out of the kitchen and back (waiter3d.js)
const waiter = (inWorld() ? startWaiter3d : startWaiter)({
  stage: document.querySelector('.stage'),
  wheel,
  route: floorRoute,
  door: [doorway(place.kitchen.wing, 4).x, doorway(place.kitchen.wing, 4).z],
  floor: FLOOR,
  hall: HALL,
  canWalk: () => !fxActive() && !document.body.classList.contains('bonus-active') && !['vip-party-on', 'kitchen-on', 'hangover-on', 'in-wing', 'in-heist', 'in-show', 'in-derby'].some((c) => document.body.classList.contains(c)),
  onClink: () => sound.clink(),
  pickDrink: booze.pickDrink,
  getTarget: booze.target,
  onDrink: booze.add,
  onBusy: booze.blackedOut,
});

// ---------- 🧾 the bar tab (and the sink, for when you can't pay it) ----------
const tab = createTab({
  store,
  sound,
  music,
  toast,
  booze,
  getBalance: () => balance,
  spend: (v) => {
    balance -= v;
    render();
  },
  earn: (v) => {
    balance += v;
    render();
  },
  pause3d: () => pause3dRooms(),
  resume3d: () => resume3dRooms(),
  place: inWorld() ? place.kitchen : null, // the sink's a real one, round the back
  isBusy: () =>
    spinning || fxActive() || !!document.querySelector('dialog[open]') ||
    ['vip-party-on', 'bonus-active', 'hangover-on', 'phone-on', 'in-wing', 'in-heist', 'in-show', 'in-derby'].some((c) => document.body.classList.contains(c)),
});

// chips off your rack, flying to someone on screen (Dave, Grandma, a UFO), and back again
function takeChips(amount, to) {
  if (spinning || balance < amount) return false;
  balance -= amount;
  pieces(amount, 4).forEach((p, i) =>
    fly(rackPoint(p.denom), to, p.denom, { delay: i * 90, fade: true, onStart: () => addBank(-p.value) })
  );
  sound.chip();
  render();
  return true;
}
function giveChips(amount, from) {
  balance += amount;
  fly(from, rackPoint(1), 1, { onLand: () => { addBank(amount); sound.cash(); } });
  render();
}

// nothing else is going on at the roulette table: anyone (Dave, a rival, an incident) may drop by
function tableIdle(ignorePhone = false) {
  return (
    !spinning && !fxActive() && !here() && !document.querySelector('dialog[open]') &&
    !['vip-party-on', 'bonus-active', 'kitchen-on', 'hangover-on', 'in-wing', 'in-heist', 'in-show', 'in-derby'].some((c) => document.body.classList.contains(c)) &&
    (ignorePhone || !document.body.classList.contains('phone-on'))
  );
}

// ---------- 🍺 Dave (he remembers you) ----------
const dave = createDave({
  wheel,
  stage: document.querySelector('.stage'),
  store,
  sound,
  toast,
  booze,
  getBalance: () => balance,
  // he takes chips straight off your rack. he's good for it.
  borrow: takeChips,
  repay: giveChips,
  // (an angry Dave doesn't care that your phone is out: he closes it and comes over anyway)
  isIdle: tableIdle,
  onSpill: () => {
    document.body.classList.add('sticky-table');
    clearTimeout(stickyTimer);
    stickyTimer = setTimeout(() => document.body.classList.remove('sticky-table'), 40000);
  },
});
let stickyTimer = null;

// ---------- 🤕 the morning after ----------
const hangover = createHangover({
  store,
  sound,
  toast,
  booze,
  dave,
  getBalance: () => balance,
  spend: (v) => {
    balance -= v;
    render();
  },
  // the morning happens in the casino's hotel: whatever the dream put to sleep wakes up with you
  pause3d: () => (inWorld() ? resume3dRooms() : pause3dRooms()),
  resume3d: () => resume3dRooms(),
  place: inWorld() ? place.hotel : null,
  morning: () => morningInfo(),
  regrets: (card) => drunkdial.morning(card), // 📱 last night's texts, created further down
  setLoud: (on) => {
    if (!sound.ctx) return;
    sound.master.gain.setTargetAtTime(on ? 1.9 : 1, sound.ctx.currentTime, 0.3);
  },
});

// ---------- 📱 your style, the store and the settings: apps on your phone ----------
const prefs = {
  banners: store.get('fr.pref.banners', true),
  reduceMotion: store.get('fr.pref.motion', false),
};
document.body.classList.toggle('reduce-motion', prefs.reduceMotion);
// your win style, flying out over every win (roulette and slots)
const flair = createFlair();
let phone = null; // created further down; the store plays ringtones through it
let house = null; // 🏛️ created further down too; the owner's felt beats the perks' felt

// ---------- 🏆 daily challenges, achievements, the loyalty card, level perks ----------
const goals = createGoals({
  store,
  levels,
  wallet,
  toast,
  sound,
  flair,
  onChange: () => {
    refreshApps();
    renderProgress();
  },
  onPerks: () => applyPerks(),
});
const decor = createPerkDecor(wheel);
// the high-roller table and whale mode: a minimum bet, more XP, and the look
const perkMin = () => (goals.perk('whale') ? 1000 : goals.perk('highroller') ? 100 : 0);
const perkMult = () => (goals.perk('whale') ? 2 : goals.perk('highroller') ? 1.5 : 1);
function applyPerks() {
  const hr = goals.perk('highroller');
  const whale = goals.perk('whale');
  decor.set({ highroller: hr, whale });
  house?.felt();
  document.body.classList.toggle('high-roller', hr);
  document.body.classList.toggle('whale-mode', whale);
}
applyPerks();

const settings = createSettings({
  preview: {
    tone: (id) => phone?.playTone(id),
    win: (id) => id !== 'classic' ? flair.burst(id, { x: innerWidth * 0.35, y: innerHeight * 0.45 }, 2) : toast('🪙 The classic: coins and confetti, like always.'),
  },
  store,
  sound,
  toast,
  wallet,
  levels,
  goals,
  openApp: (id) => phone?.open(id),
  prefs: [
    { id: 'sfx', label: '🔊 Sound effects', desc: 'Chips, spins, dings, Dave.', get: () => !sound.muted, set: (on) => setMuted(!on) },
    { id: 'music', label: '🎵 Lobby music', desc: 'The big band, and your bottle-party songs.', get: () => musicOn, set: (on) => setMusic(on) },
    {
      id: 'banners',
      label: "📱 Dave's text banners",
      desc: 'Pop-ups when Dave texts. His texts still land on your phone.',
      get: () => prefs.banners,
      set: (on) => {
        prefs.banners = on;
        store.set('fr.pref.banners', on);
      },
    },
    {
      id: 'dating',
      label: '💋 Who you date',
      desc: 'Girlfriend, boyfriend or partner: changes the names, looks and words.',
      options: WHO,
      get: () => store.get('fr.gf.who', 'her'),
      set: (v) => {
        store.set('fr.gf.who', v);
        gf?.restyle();
      },
    },
    {
      id: 'motion',
      label: '🌀 Reduce motion',
      desc: 'No screen shake, drunk swaying or walking head-bob.',
      get: () => prefs.reduceMotion,
      set: (on) => {
        prefs.reduceMotion = on;
        store.set('fr.pref.motion', on);
        document.body.classList.toggle('reduce-motion', on);
      },
    },
  ],
});
// the wallet or your level changed: redraw whichever app is showing
function refreshApps() {
  settings.refresh();
  phone?.refresh('bank');
}

setWinFlair(({ level, origin }) => {
  const style = settings.look().winFx;
  if (style && style !== 'classic') flair.burst(style, origin, level);
});

// ---------- 🔁 the Martingale button (📚 systems from the store) and 🐔 chicken mode ----------
const chickenMode = () => settings.look().ball === 'chickenball';
wheel.setChicken(chickenMode());
settings.onChange(() => wheel.setChicken(chickenMode()));
createMartingale({
  placeBet,
  spin,
  getBets: () => bets,
  getLast: () => lastBets,
  getBalance: () => balance,
  busy: () => spinning || fxActive(),
  idle: tableIdle,
  minBet: perkMin,
  covers: (key) => BETS[key].covers,
  system: () => settings.look().strategy,
  toast,
  sound,
});

function renderProgress() {
  $('walletAmt').textContent = money(wallet.cash() - pendingCash);
  const p = levels.progress();
  const chip = $('lvlChip');
  chip.querySelector('b').textContent = p.level;
  chip.style.setProperty('--p', (p.into / p.need).toFixed(3));
  chip.title = `Level ${p.level} · ${p.into} / ${p.need} XP to level ${p.level + 1}. Tap for your goals.`;
}

// ---------- 🏦 JackpotBank, on your phone: cash out chips to your wallet, add (fake) funds ----------
const bank = createBank({
  sound,
  toast,
  wallet,
  levels,
  phone: () => phone,
  getBalance: () => balance,
  onTable: totalBets,
  pending: () => pendingCash,
  deposit,
  reset: resetBalance,
  startBalance: START_BALANCE,
  // chips → wallet money, up to today's limit: the bills fly into the wallet card
  cashOut(want, toEl) {
    const n = wallet.withdraw(Math.min(want, Math.floor(balance / RATE)));
    if (!n) return 0;
    balance -= n * RATE;
    pendingCash += n;
    render();
    sound.cash();
    emit('cashout', { amount: n });
    const to = toEl || $('walletBtn');
    flair.cashOut({
      fromEl: $('balance'),
      toEl: to,
      amount: n * RATE,
      onDone: () => {
        pendingCash -= n;
        renderProgress();
        refreshApps();
        sound.chip();
        to.animate([{ scale: 1 }, { scale: 1.08 }, { scale: 1 }], { duration: 350, easing: 'ease-out' });
      },
    });
    toast(`👛 ${money(n * RATE)} in chips swapped for ${money(n)} in your wallet. The store is open.`);
    return n;
  },
});
// you're broke: the Bank app gets a badge, and the phone button a nudge
function nudgeBank() {
  bank.nudge();
  const b = $('phoneBtn');
  b.classList.remove('pulse');
  void b.offsetWidth;
  b.classList.add('pulse');
}
$('walletBtn').addEventListener('click', () => phone.open('bank'));
$('lvlChip').addEventListener('click', () => phone.open('goals'));

// every bet: a little +XP by your level
function gainedXp(xp) {
  renderProgress();
  const r = $('lvlChip').getBoundingClientRect();
  if (!r.width) return;
  const f = document.createElement('div');
  f.className = 'xp-float';
  f.textContent = `+${xp} XP`;
  f.style.left = `${r.left + r.width / 2}px`;
  f.style.top = `${r.bottom + 2}px`;
  document.body.appendChild(f);
  f.animate(
    [
      { opacity: 0, transform: 'translate(-50%, 0)' },
      { opacity: 1, transform: 'translate(-50%, 6px)', offset: 0.2 },
      { opacity: 0, transform: 'translate(-50%, 26px)' },
    ],
    { duration: 1400, easing: 'ease-out' }
  ).onfinish = () => f.remove();
}

// a new level: a medal, a fanfare, and whatever it unlocked
function levelledUp(l) {
  const unlocked = CATALOG.filter((c) => c.price > 0 && itemLevel(c) === l);
  const perk = PERKS.find((p) => p.level === l);
  emit('level', { level: l });
  setTimeout(() => {
    flair.levelUp(l);
    [523, 659, 784, 1047].forEach((f, i) => sound.blip(f, 0.2, 'triangle', 0.12, i * 0.1));
    const names = unlocked.slice(0, 3).map((c) => `${c.emoji} ${c.name}`).join(', ');
    toast(
      `⭐ Level ${l}! You can cash out ${money(dailyLimit(l))} a day now.` +
        (unlocked.length ? ` Unlocked: ${names}${unlocked.length > 3 ? ` +${unlocked.length - 3} more` : ''}.` : '') +
        (perk ? ` New perk: ${perk.emoji} ${perk.name} (📱 → 🏆 Goals).` : '')
    );
    refreshApps();
    applyPerks();
  }, 1200);
}

// ---------- 📱 your phone (and Marco, who delivers food to roulette tables) ----------
const courier = createCourier({ wheel, dave });

// ---------- 🧓🔥🛸 Grandma, being on fire, and the occasional UFO ----------
const life = createTableLife({
  wheel,
  store,
  toast,
  sound,
  getBalance: () => balance,
  take: takeChips,
  give: giveChips,
  onUfo: (amount) => emit('ufo', { amount }),
  onGrandma: (amount) => emit('grandma', { amount }),
});

// ---------- 📢 happenings: fire drills, DJ Mild Sauce, blackouts, happy hour, a pigeon ----------
const happen = createHappenings({
  stage: document.querySelector('.stage'),
  sound,
  toast,
  booze,
  isIdle: tableIdle,
  getBalance: () => balance,
  give: giveChips,
  take: takeChips,
  bet: (key) => placeBet(key),
  hits: (key, n) => BETS[key].covers.includes(n),
  openPhone: (app) => phone.open(app),
});

// the morning after: the paper (then a fresh night), your hotel room, and whoever you married
function morningInfo() {
  const paper = night.headlines();
  night.reset();
  return { paper, hotel: settings.look().hotel, spouse: gf.atHome() };
}
// ---------- 💋 your date (win a couple of spins and someone comes over) ----------
const gf = createGirlfriend({
  wheel,
  store,
  sound,
  toast,
  booze,
  flair,
  wallet,
  look: () => settings.look(),
  level: () => levels.level(),
  getBalance: () => balance,
  // dates are paid in chips
  spend: (v) => {
    if (spinning || balance < v) return false;
    balance -= v;
    render();
    return true;
  },
});

// ---------- 🎩 Preston Goldworth III (old money, new hair, bets against you on purpose) ----------
const rival = createRival({
  wheel,
  stage: document.querySelector('.stage'),
  store,
  sound,
  toast,
  gf,
  dave,
  look: () => settings.look(),
  getBalance: () => balance,
  // he takes the other colour: what's on the felt now, or what you just spun on
  myBets: () => (bets.size ? bets : lastBets) || new Map(),
  take: takeChips,
  give: giveChips,
  isIdle: tableIdle,
  phone: () => phone,
  banned: () => house?.banned('preston'),
});

// ---------- 🏛️ The House: buy Club Jackpot 1% at a time, then run it ----------
house = createHouse({
  store,
  sound,
  toast,
  stage: document.querySelector('.stage'),
  getBalance: () => balance,
  take: takeChips,
  give: giveChips,
  isIdle: tableIdle,
  phone: () => phone,
  waiter,
  setFelt: (s) => wheel.scenery.setFelt?.(s),
  baseFelt: () => (goals.perk('highroller') ? 'highroller' : 'classic'),
  dave,
});
// ---------- 🌀 the blackout dream (one drink past Wasted) ----------
const dream = createDream({
  store,
  sound,
  music,
  toast,
  booze,
  hangover,
  give: giveChips,
  isIdle: tableIdle,
  pause3d: () => pause3dRooms(),
  look: () => settings.look(),
});
(window.casino ??= {}).dream = () => dream.start();
// (and the rest of a bad night, from the console: wake up in the hotel; a tab you can't pay)
window.casino.waiter = waiter; // .walk() sends him round now
// 🧍 you: look down, there's your body (in whatever you're wearing)
const me3d = inWorld() ? startBody({ look: () => settings.look(), hidden: () => document.body.classList.contains('dreaming') }) : null;
window.casino.me3d = me3d;
window.casino.booze = booze;
window.casino.morning = () => hangover.wakeUpNow({ drinks: 9 }, 'left');
window.casino.kitchen = () => (tab.add({ id: 'tower', name: 'Champagne tower', emoji: '🍾', price: 99999 }), tab.settle());

phone = createPhone({
  gf,
  button: $('phoneBtn'),
  store,
  sound,
  toast,
  booze,
  dave,
  hangover,
  settings,
  courier,
  getBalance: () => balance,
  spend: (v) => {
    balance -= v;
    render();
  },
  // the casino doesn't stop for your phone: the wheel spins, the bull bucks, the waiter walks on.
  // (your hands are on the phone, so the games just don't hear you: their keys check phone-on)
  pause3d: () => {},
  resume3d: () => {},
  // always, unless you're unconscious, elbow deep in dishes, or watching an ad
  canOpen: () => !document.querySelector('dialog[open]') && !['bonus-active', 'kitchen-on', 'hangover-on'].some((c) => document.body.classList.contains(c)),
  roomVisible: () => !derby?.isOpen(), // it's all one casino: whatever room you're in is on screen (bar the derby, for now)
  bannersOn: () => prefs.banners,
  room: () => online?.chat(),
});

// ---------- 📱 drunk dialing, beer goggles and the regrets (your phone, unsupervised) ----------
const drunkdial = createDrunkDial({ stage: document.querySelector('.stage'), store, sound, toast, booze, dave, gf, settings, phone: () => phone });

// ---------- 🍾 drinks menu + VIP bottle service ----------
createVip({
  tab,
  onDave: () => dave.meet('party'),
  onGames: () => openPong(),
  button: $('drinksBtn'),
  sound,
  music,
  musicOn: () => musicOn,
  toast,
  booze,
  getBalance: () => balance,
  spend: (v) => {
    balance -= v;
    render();
  },
  onBroke: () => nudgeBank(),
  onBuy: (price, bottle) => {
    levels.drink(price, bottle);
    emit('drink', { price, bottle });
  },
  // the booth's 20% off bottles, or happy hour's half off everything, whichever is better
  discount: (bottle) => Math.max(bottle && goals.perk('booth') ? BOOTH_DISCOUNT : 0, happen.discount()),
});

// ---------- 🎰 SLOTS (DING DING DING) ----------
slots = buildIn('slots', () => createSlots({
  host: document.querySelector('main'),
  sound,
  music,
  toast,
  getBalance: () => balance,
  adjust: (delta) => {
    balance += delta;
    render();
  },
  onBet: (outcome, stake, multiple) => {
    levels.bet(outcome, stake, multiple);
    if (outcome !== 'placed') emit('spin', { game: 'slots', net: stake * multiple - stake, staked: stake, multiple });
  },
  onOpen: () => setAllIn(false),
  onClose: () => {},
}));
// 💥 what's riding on the game you're at, between taking your bet and settling it: if somebody knocks
// you off your stool mid-hand (brawl.js), knockedOut() gives it back
const stake = {};
const atStake = (game, apply) => (delta) => {
  stake[game] = Math.max(0, (stake[game] || 0) - delta);
  apply(delta);
};
// ---------- 🃏 BLACKJACK, with a very smug dealer ----------
blackjack = createBlackjack({
  sound,
  toast,
  getBalance: () => balance,
  adjust: atStake('blackjack', (delta) => {
    balance += delta;
    render();
  }),
  onOpen: () => {},
  onClose: () => {},
  booze,
  highLimit: () => goals.perk('highlimit'),
  online: () => online, // 👯 in a room, the room's server deals (online.js onBj → sync)
  onRound: ({ net, staked, multiple, mult }) => {
    stake.blackjack = 0;
    levels.bet(net > 0 ? 'win' : net < 0 ? 'loss' : 'push', staked, multiple, mult);
    emit('spin', { game: 'blackjack', net, staked, multiple });
    if (balance < 1) emit('broke');
  },
});
// ---------- 🐂 OL' PAYOUT, the mechanical bull (formerly a slot machine) ----------
rodeo = createRodeo({
  sound,
  toast,
  booze,
  look: () => settings.look(),
  getBalance: () => balance,
  adjust: atStake('rodeo', (delta) => {
    balance += delta;
    render();
  }),
  onOpen: () => {},
  onClose: () => {},
  onRide: ({ net, staked, multiple }) => {
    stake.rodeo = 0;
    levels.bet(net > 0 ? 'win' : net < 0 ? 'loss' : 'push', staked, multiple);
    emit('spin', { game: 'rodeo', net, staked, multiple });
    if (balance < 1) emit('broke');
  },
});
(window.casino ??= {}).rodeo = () => travelTo('rodeo');
// ---------- 🍺 BEER PONG VS DAVE, in the bar's back room (🍾 Drinks → 🍺 Bar games) ----------
pong = createPong({
  sound,
  toast,
  store,
  booze,
  getBalance: () => balance,
  adjust: atStake('pong', (delta) => {
    balance += delta;
    render();
  }),
  onOpen: () => {},
  onClose: () => {},
  onGame: ({ net, staked, multiple }) => {
    stake.pong = 0;
    levels.bet(net > 0 ? 'win' : 'loss', staked, multiple);
    emit('spin', { game: 'pong', net, staked, multiple });
    if (balance < 1) emit('broke');
  },
});
function openPong() {
  if (here()?.id === 'pong') return;
  if (blackjack.busy() || rodeo.busy() || slots.busy() || derby.busy() || show.isOpen() || heist?.isOpen()) return toast('Finish what you started first. Dave can wait. Dave is always waiting.');
  walkTo('pong'); // he's in the back room: off you go
  toast('🍺 Dave racked up in the back room. Through the yellow archway, behind the table.');
}
(window.casino ??= {}).pong = openPong;

// ---------- 🎡 WHEEL OF MISFORTUNE: now and then the producers pick you out of the audience ----------
show = createGameShow({
  sound,
  toast,
  music,
  booze,
  levels,
  look: () => settings.look(),
  daveMet: () => dave.met(),
  getBalance: () => balance,
  take: takeChips,
  give: giveChips,
  isIdle: tableIdle,
  place: inWorld() ? place.studio : null, // come on down! (to the studio, past the slot machines)
  onOpen: () => {
    setAllIn(false);
    if (!inWorld()) setTimeout(() => show.isOpen() && wheel.pause(), 400);
  },
  onClose: () => wheel.resume(),
  onGoat: () => goat.adopt(null, 'show'),
});

// ---------- 🐐 RAISE THE GOAT (📱 → 🐐 Goat) and 🏁 THE GOAT DERBY out back ----------
const goat = createGoat({
  store,
  sound,
  toast,
  phone: () => phone,
  take: takeChips,
  give: giveChips,
  wallet,
  onWallet: () => render(),
  dave,
  openDerby: () => openDerby({ enterGoat: true }),
  queue: () => derby?.queue(),
});
derby = createDerby({
  sound,
  toast,
  goat,
  gf,
  dave,
  online: () => online,
  getBalance: () => balance,
  adjust: (delta) => {
    balance += delta;
    render();
  },
  onOpen: () => {
    setAllIn(false);
    setTimeout(() => derby.isOpen() && wheel.pause(), 400);
  },
  onClose: () => !blackjack.isOpen() && !rodeo.isOpen() && !slots.isOpen() && wheel.resume(),
  onRace: ({ net, staked, multiple }) => {
    levels.bet(net > 0 ? 'win' : net < 0 ? 'loss' : 'push', staked, multiple);
    emit('spin', { game: 'derby', net, staked, multiple });
    if (balance < 1) emit('broke');
  },
});
function openDerby(opts) {
  if (derby.isOpen()) return phone.close();
  if (spinning || fxActive()) return toast('Hold on, the ball is still rolling! 🎡');
  if (bets.size) return toast('Take your chips off the roulette table first. 🏁');
  if (blackjack.busy() || rodeo.busy() || pong.busy() || slots.busy() || show.isOpen() || heist?.isOpen()) return toast('Finish what you started first. The goats will wait. (They will not. They are goats.)');
  travelTo('roulette'); // out of whatever room you're in, and out the back door
  derby.open(opts);
}
(window.casino ??= {}).derby = () => openDerby({ enterGoat: true });
window.casino.goat = () => {
  goat.adopt(null, 'console');
  phone.open('goat');
  return `🐐 ${goat.get().name}, reporting for duty.`;
};

// ---------- 🗺️ getting around: the Map on your phone ----------
// Why you can't go to a room right now ('' if you can): for the Map, and the doors on the floor
function travelBlocked(id) {
  return (
    blackjack.busy() ? '🃏 Finish your hand first!' :
    rodeo.busy() ? '🐂 Hang on. Literally.' :
    pong.busy() ? '🍺 Finish the game. Dave is watching your cups.' :
    derby.busy() ? '🏁 The race is on! Stay and scream.' :
    show.isOpen() ? "📺 You're on live TV! Stay where the cameras can see you." :
    heist?.isOpen() ? '🦹 You are in the middle of a robbery.' :
    slots.busy() ? '🐉 Let the reels finish first!' :
    ['blackjack', 'rodeo', 'pong'].includes(id) && spinning ? 'Hold on, the ball is still rolling! 🎡' :
    ['blackjack', 'rodeo', 'pong'].includes(id) && bets.size ? 'Take your chips off the roulette table first. 🃏' :
    ''
  );
}
// Pick a place on the map and the phone drops away while you walk there (any key takes over).
function travelTo(id) {
  phone.close();
  if (derby.isOpen()) derby.close();
  walkTo(id);
}

// ---------- 🦹 DAVE'S BIG SCORE (he texts you the plan; the night is full screen) ----------
heist = createHeist({
  store,
  sound,
  toast,
  dave,
  gf,
  booze,
  look: () => settings.look(),
  lastNumbers: () => history,
  typicalBet: () => [...(lastBets || new Map()).values()].reduce((a, b) => a + b, 0),
  adjust: (delta) => {
    balance += delta;
    render();
  },
  isIdle: tableIdle,
  canStart: () => !spinning && !fxActive() && !document.querySelector('dialog[open]') && !slots.busy() && !blackjack.busy() && !rodeo.busy() && !pong.busy() && !derby.busy() && !show.isOpen(),
  grantHat: () => settings.grant('balaclava'),
  closePhone: () => phone.close(),
  // midnight, the door marked STAFF ONLY: you walk over there, wherever your phone was
  place: inWorld() ? place.heist : null,
  onOpen: () => {
    phone.close();
    setAllIn(false);
    if (!inWorld()) setTimeout(() => heist.isOpen() && wheel.pause(), 400);
  },
  onClose: () => wheel.resume(),
});

// ---------- 📉 $YOU on the fake stock exchange (and the Leaderboard of Shame) ----------
const stonks = createStonks({
  bar: document.querySelector('.topbar'),
  store,
  sound,
  booze,
  dave,
  gf,
  wallet,
  levels,
  phone: () => phone,
  getBalance: () => balance,
  // the circuit breaker waits: never mid-spin, mid-hand, over YOU DIED or with ALL IN armed
  canHalt: () => !spinning && !allIn && !fxActive() && !slots.busy() && !blackjack.busy() && !rodeo.busy() && !pong.busy() && !derby.busy() && !heist.isOpen() && !show.isOpen(),
});

// ---------- 👯 friends: a room with a live leaderboard and a shared wheel ----------
const whereNow = () =>
  heist.isOpen() ? 'heist' :
  show.isOpen() ? 'show' :
  // in the casino a room is open as you come near it: where you are is the room you're stood in
  inWorld() ? ({ blackjack: 'blackjack', rodeo: 'rodeo', pong: 'pong', slots: 'slots' }[here()?.id] ?? 'roulette') :
  pong.isOpen() ? 'pong' :
  blackjack.isOpen() ? 'blackjack' :
  rodeo.isOpen() ? 'rodeo' :
  slots.isOpen() ? 'slots' : 'roulette';
online = createOnline({
  bar: $('onlineBar'),
  store,
  sound,
  toast,
  phone: () => phone,
  look: () => settings.look(),
  state: () => ({
    chips: balance + totalBets(),
    wallet: wallet.cash(),
    place: whereNow(),
    here: whereNow() === 'roulette' && !document.hidden && (bets.size > 0 || !document.body.classList.contains('phone-on')),
    bets: [...bets],
    goat: goat.has(),
    // 🚶 where you are in the casino (others3d.js, on their screens)
    ...(inWorld() ? whereAmI(settings.look()) : {}),
    ...(brawl?.state() ?? {}), // 🔫 the gun in your hand, 💀 you on the carpet
    phone: !!phone?.isOpen(), // 📱 head down, thumb going (others3d.js)
    game: blackjack.shared?.() ?? slots.shared?.() ?? rodeo.shared?.() ?? null, // 🎲 what friends see you playing
  }),
  onRound: sharedRound,
  onTick: renderSpinBtn,
  cellOf: (key) => (Object.hasOwn(cells, key) ? cells[key] : null),
  onGhosts: (list) => table?.setGhosts(list),
  onDerby: (d, id) => derby.sync(d, id),
  onBj: (t, id) => blackjack.sync(t, id), // 🃏 one table, one shoe, everybody's cards
});
// 👯 and everybody else in your room, walking round the casino too
// (and keeps you off a stool, a cabinet or a bull a friend's already on: wing.takenBy)
const others3d = inWorld() ? startOthers({ others: online.others, colorOf: online.colorOf, myId: online.myId }) : null;

// ---------- 💥 BAR FIGHT: V punches whoever's in front of you; a golden gun waits behind a painting ----------
/** You're on the carpet: off whatever you were playing, with what you'd bet on it given back. */
function knockedOut() {
  phone?.close?.();
  const id = here()?.id;
  if (stake[id] > 0) {
    balance += stake[id];
    toast(`💸 Your ${money(stake[id])} bet came back to you. The dealer saw the whole thing.`);
    stake[id] = 0;
    render();
  }
  const game = WINGS.find((w) => w.id === id);
  if (game && id !== 'slots' && game.busy()) game.close(); // mid-hand, mid-ride: it's off
  else if (sittingIn()) standUp();
  if (!spinning && bets.size) $('clearBtn').click(); // your chips off the felt, back in your pocket
}
if (inWorld()) {
  brawl = startBrawl({
    store,
    sound,
    toast,
    look: () => settings.look(),
    hall: hall.secrets.secret,
    onDie: knockedOut,
    knock: (id, kind) => others3d?.knock(id, kind),
    // everybody you could hit: friends in your room, the waiter, the regulars at blackjack
    people: () => [
      ...(others3d?.targets() ?? []).map((p) => ({ ...p, hit: (kind) => (others3d.knock(p.id, kind), online.hit(p.id, kind)) })),
      ...[waiter.target?.()].filter(Boolean),
      ...(blackjack?.people?.() ?? []),
    ],
  });
  on('hit', (h) => (others3d?.swung(h.from), brawl.heard(h)));
  window.casino.brawl = brawl;
}

// every app on the phone (the grid, in order; dock apps sit along the bottom)
[
  settings.app('style'),
  settings.app('store'),
  settings.app('goals'),
  stonks.app,
  online.app,
  createRoadmap({ store, sound }),
  createMap({
    sound,
    toast,
    here: () => here()?.id ?? 'roulette',
    go: travelTo,
    blocked: travelBlocked,
    look: () => settings.look(),
    daveMet: () => dave.met(),
  }),
  // 🕹️ two skill games, from any room: chips in and out like the slots room
  createArcade({
    sound,
    toast,
    levels,
    booze,
    dave,
    gf,
    getBalance: () => balance,
    adjust: (delta) => {
      balance += delta;
      render();
    },
  }),
  bank.app,
  rival.app,
  house.app,
  goat.app,
  createReels({ store, sound, toast, room: () => online?.chat() }),
  settings.app('settings'),
].forEach((app) => phone.add(app));

// ---------- 📺 watch an ad for $100 (broke players only) ----------
const canWatchAd = () => balance === 0 && !bets.size && !spinning;
$('adBtn').addEventListener('click', () => {
  if (!canWatchAd()) return toast('Ads are only for the truly broke. Come back at $0.');
  setAllIn(false);
  watchAd({
    sound,
    music,
    onReward: (from, amount) => {
      balance += amount;
      pieces(amount, 8).forEach((p, i) =>
        fly(from, rackPoint(p.denom), p.denom, { delay: i * 80, onLand: () => { addBank(p.value); sound.chip(); } })
      );
      render();
      toast(`+${money(amount)} from our totally real sponsors 📺`);
    },
  });
});

render();
// 🎰 Tell the loading screen (js/loader.js) the table is built, once the first frame is on screen.
requestAnimationFrame(() => dispatchEvent(new Event('sjr:ready')));
