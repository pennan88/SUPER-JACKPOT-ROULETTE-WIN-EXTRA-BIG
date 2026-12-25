import * as THREE from 'three';
import { RouletteWheel, colorOf, RED } from './wheel.js';
import { celebrate, youDied, winLevel, fxActive, dismissFx, setWinFlair } from './fx.js';
import { LobbyMusic } from './music.js';
import { moodFor } from './songbook.js';
import { VIP_ROOM } from './floorplan.js';
import { startWaiter } from './drinks.js';
import { createBar } from './booze.js';
import { watchAd, prepareAds, adOn } from './ads.js';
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
import { CATALOG, warmDressingRoom } from './avatar.js';
import { unpack } from './body3d.js';
import { createGoals, PERKS, BOOTH_DISCOUNT } from './goals.js';
import { emit, on } from './events.js';
import { createPerkDecor } from './perks3d.js';
import { createRoadmap } from './roadmap.js';
import { createMap } from './map.js';
import { createBank } from './bank.js';
import { createArcade } from './arcade.js';
import { ARCADE_BOX, ARCADE_WALK_IN } from './arcade3d.js';
import { createStyle } from './style.js';
import { createBlackjack } from './blackjack.js';
import { createRodeo } from './rodeo.js';
import { createPong } from './pong.js';
import { createHeist } from './heist.js';
import { createTableLife } from './tablelife.js';
import { createRouletteCards } from './roulettecards.js';
import { acted, startCardFx } from './cardfx3d.js';
import { createGirlfriend, WHO } from './girlfriend.js';
import { createNight } from './night.js';
import { createMartingale } from './strategy.js';
import { createHappenings } from './happenings.js';
import { createHappenings3d } from './happenings3d.js';
import { initProps, pickProp, createBoard, warm, warmHall, later } from './props3d.js';
import { ParkingScene, buildParkingSet, warmParkingSet } from './parking3d.js';
import { createStonks } from './stonks.js';
import { createRival } from './rival.js';
import { createHouse } from './house.js';
import { createDrunkDial } from './drunkdial.js';
import { createDream } from './dream.js';
import { createGameShow } from './gameshow.js';
import { createTable3d } from './table3d.js';
import { change, chipsFor, short } from './chips.js';
import { createOnline } from './online.js';
import { createGoat } from './goat.js';
import { createReels } from './reels.js';
import { createDerby, DERBY } from './derby.js';
import { initWorld, walkingIn, addWing, here, wingById, allWings, doorway, buildIn, toWorld, roomColliders, inWorld, canvasRect, FLOOR, EYE_H } from './world.js';
import { detach, moveIn, prebuild, prebuildReport, askHall } from './world.js';
import { Studio, SOLID as STUDIO_SOLID } from './gameshow3d.js';
import { HeistScene } from './heist3d.js';
import { HangoverScene } from './hangover3d.js';
import { DishScene } from './kitchen3d.js';
import { dressed, lightName } from './decor3d.js';
import { buildHall, HALL } from './hall3d.js';
import { shadowLevel, switchShadows } from './shadows3d.js';
import { airLevel, airThere, switchAir } from './shafts3d.js';
import { furnished } from './furniture3d.js';
import { propsPending } from './roomkit.js';
import { treasurePending } from './treasure.js';
import { makeRouter, makeWayOut, DOORS } from './floorplan.js';
import { startWaiter3d } from './waiter3d.js';
import { seatPick, sitDown, nearestSeat, standUp, sittingIn, heldBy, gameOn, stuck } from './world.js';
import { startBrawl, SECRET } from './brawl.js';
import { startBody, view } from './you3d.js';
import { initControls } from './controls.js';
import { isRegular, startOthers, whereAmI } from './others3d.js';
import { startPeople } from './people3d.js';
import * as powerups from './powerups.js';
import * as cardsOut from './worldcards.js';
import { createShow } from './powerups3d.js';
import { startEntourage } from './entourage3d.js';
import { startCardWall } from './cardwall3d.js';
import { startFountain } from './water3d.js';
import { startDrunk } from './drunk3d.js';
import { notice, forget, readyPaper } from './paper3d.js';
import { startWatch } from './watch3d.js';
import { createFixtures } from './fixtures3d.js';
import { createDrinksApp } from './drinksapp.js';
import { SPOTS } from './blackjack3d.js';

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
const levels = createLevels({ store, more: () => cardsOut.xpMore(booze), onGain: (xp) => gainedXp(xp), onLevelUp: (l) => levelledUp(l) });
// 📰 what happened tonight, for tomorrow morning's paper
const night = createNight({ store });
const wallet = createWallet({ store, level: () => levels.level(), more: cardsOut.pocketMore, rate: cardsOut.cageRate });
let prog = levels.progress(); // { level, into, need }: how far it is to the next one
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
let arcade = null;         // 🕹️ the arcade's two cabinets, likewise
let style = null;          // 👗 the boutique, likewise
let online = null;         // 👯 the room you share with friends, likewise
let brawl = null;          // 💥 V punches; a golden gun somewhere (brawl.js)
let drunk3d = null;        // 🥴 what the drinks do to your eyes, your feet and your hands (drunk3d.js)
let people = null;         // 🚶 Dave, your date, Preston and Marco, who walk up to you (people3d.js)
let phone = null;          // 📱 likewise (phone.js): what you're told comes up on it if it's in your hand
let vip = null;            // 🍾 the drinks menu and the VIP booth (vip.js), likewise
let watching = false;      // the shared wheel is spinning and you have nothing riding on it
let ballOut = false;       // 👯 the room's ball is rolling (wherever you are): no more bets till it drops
let ballOutT = 0;
let spinLabel = 'SPIN';    // what the SPIN button built into the table says
let show = null;           // 🎡 Wheel of Misfortune, the game show that takes over the casino
let derby = null;          // 🏁 the goat derby in the parking lot out back, a room like the rest

// only one 3D room renders at a time: the phone, settings etc. pause whichever room you're in
// (it's all one casino, drawn together: world.js)
function pause3dRooms() {
  wheel.pause();
  blackjack?.pause();
  rodeo?.pause();
  pong?.pause();
  if (!derby?.busy()) derby?.pause(); // (a race runs on while you text: luck doesn't wait)
  heist?.pause();
}
function resume3dRooms() {
  blackjack?.resume();
  rodeo?.resume();
  pong?.resume();
  derby?.resume();
  if (heist?.isOpen()) heist.resume();
  wheel.resume();
}

const $ = (id) => document.getElementById(id);
const money = (n) =>
  (n < 0 ? '-' : '') + '$' + Math.abs(n).toLocaleString('en-US', { maximumFractionDigits: 0 });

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
    // …and your head going under for a moment, and coming up again (hush(): drunk3d.js)
    const under = (this.under = c.createBiquadFilter());
    under.type = 'lowpass';
    under.frequency.value = 20000;

    const echo = c.createDelay(1);
    echo.delayTime.value = 0.29;
    const feedback = c.createGain();
    feedback.gain.value = 0.42;
    this.echoSend = c.createGain();
    this.echoSend.gain.value = 0;

    input.connect(warble).connect(drive).connect(muffle).connect(under).connect(c.destination);
    under.connect(this.echoSend).connect(echo).connect(feedback).connect(echo);
    echo.connect(c.destination);
    this.setDrunk(this.drunkLevel || 0);
  },
  /** level: 0 … 4, and anywhere in between (it comes on slowly, and wears off the same way) */
  setDrunk(level) {
    this.drunkLevel = level;
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const i = Math.min(3, Math.floor(level));
    const at = (a) => a[i] + (a[i + 1] - a[i]) * (level - i);
    //               sober   tipsy   buzzed  drunk   wasted
    const wob = at([0,     0.0012, 0.003,  0.0055, 0.009]);
    const cut = 20000 * Math.pow(10, -at([0, 0.347, 0.62, 0.8, 1])); // (20000, 9000, 4800, 3200, 2000 Hz)
    const wet = at([0,     0.06,   0.14,   0.24,   0.36]);
    const crunch = Math.round(at([0, 0, 0, 8, 30]) / 4) * 4; // (in steps: every one's a new curve)
    this.wobA.gain.setTargetAtTime(wob, t, 0.4);
    this.wobB.gain.setTargetAtTime(wob * 0.45, t, 0.4);
    this.muffle.frequency.setTargetAtTime(cut, t, 0.4);
    this.echoSend.gain.setTargetAtTime(wet, t, 0.4);
    if (crunch === this.crunch) return;
    this.crunch = crunch;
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
  /** 🥴 Everything goes woolly for a moment, and comes back: k 0 (you can hear) … 1 (under water). */
  hush(k) {
    if (this.ctx) this.under.frequency.setTargetAtTime(20000 * Math.pow(0.025, k), this.ctx.currentTime, 0.12);
  },
  /** *hic* */
  hic() {
    if (this.muted) return;
    const c = this.ensure();
    const t = c.currentTime;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(230, t);
    o.frequency.exponentialRampToValueAtTime(620, t + 0.07);
    o.frequency.exponentialRampToValueAtTime(410, t + 0.13);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.2, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
    o.connect(g).connect(this.bus());
    o.start(t);
    o.stop(t + 0.16);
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
// What your rack holds: not the fewest chips (that's one lonely stack of 100s), but a real
// player's rack, a few of every smaller colour kept back as change and the rest in big ones.
// A big chip you can just afford gets one (if that still leaves some change), and it always adds
// up to exactly what you've got.
const KEEP = { 1: 5, 5: 4, 25: 4, 100: 4, 500: 2 };
function countsOf(amount) {
  const m = {};
  let a = Math.floor(Math.max(0, amount));
  DESC.forEach((c, i) => {
    let keep = 0;
    for (let j = i + 1; j < DESC.length; j++) keep += KEEP[DESC[j]] * DESC[j];
    let n = c === 1 ? a : Math.floor(Math.max(0, a - keep) / c);
    if (!n && a - c >= keep / 4) n = 1;
    m[c] = n;
    a -= n * c;
  });
  return m;
}
// Split an amount into at most `max` flying chips (the last one carries any remainder)
function pieces(amount, max = 6) {
  const b = change(amount, max + 1);
  if (b.length <= max) return b.map((v) => ({ value: v, denom: v }));
  const head = b.slice(0, max - 1).map((v) => ({ value: v, denom: v }));
  head.push({ value: Math.floor(amount) - head.reduce((s, p) => s + p.value, 0), denom: b[max - 1] });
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
  const chips = chipsFor(amt, 7).reverse(); // biggest chip on top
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
  document.querySelectorAll('main').forEach((el) => {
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
table = createTable3d({ wheel, has: (k) => k in BETS, buttons: TABLE_BUTTONS, gilded: () => powerups.has('midas') });
// ---------- 🏛️ one big casino: the rooms are wings off this hall, through open archways ----------
// Each room is the same 3D room it always was, built into the casino where its archway is
// (world.js), the moment you get near it, and put away when you're far off. You walk in.
initWorld({ renderer: wheel.renderer, camera: wheel.camera, scene: wheel.scene, fp: wheel.fp });
wheel.fp.setHint(); // (there's somewhere to put the click-to-play card now)
// 📟 the LED board at the wheel end of the table (the stonks ticker, TRADING HALTED, ON FIRE, the PA),
// and the things that turn up in the hall for a moment, clickable where they are (props3d.js)
initProps(wheel);
later(function more() {
  if (unpack()) later(more); // 🧳 (everybody's wardrobe, a sock at a time while nothing else is going on)
});
const led = createBoard(wheel.scene, { floor: FLOOR });
wheel.onFrame((dt, t) => led.update(dt, t));
// 🏷️ the plates on the tables, your coaster, the ticker along the gallery and the casino's name in lights
const nights = {}; // how tonight's gone, game by game
let onReels = 0; // what this pull of the machine cost you, while they're turning
let bonusBuy = 0; // 💸 …and a bonus you bought there, till its first spin's landed
// ⌚ what the round you're in has cost you so far, less what's come back, game by game. Your watch counts
// it as yours till the round's settled (every game says so with a 'spin'), so whatever's paid out in the
// middle, the dial moves once, by just what the round won or lost you. (Never saved, never given back:
// that's `stake`'s business, further down)
const riding = {};
const settled = { n: 0, game: '' }; // how many rounds have been, and what the last one was
const wager = (game) => (delta) => {
  riding[game] = (riding[game] || 0) - delta;
  balance += delta;
  render();
};
const worth = () => {
  let w = balance + totalBets();
  for (const game in riding) w += riding[game];
  return w;
};
on('spin', (e) => {
  nights[e.game] = (nights[e.game] || 0) + (e.net || 0);
  riding[e.game] = 0;
  settled.n++;
  settled.game = e.game;
});
const fixtures = createFixtures({
  board: led,
  sums: (game) => (game === 'roulette' ? { on: totalBets(), night: session } : { on: game === 'slots' ? onReels : stake[game] || 0, night: nights[game] || 0 }),
  seatTurn: () => SPOTS.myRot(),
  drinks: () => ({ ...booze.info(), tab: tab.says() }),
  // (the glass of water's what you want when you've had a few; sober, it's whoever's paying)
  onCoaster: () => (booze.bac() || document.body.classList.contains('hungover') ? booze.water() : tab.total() && tab.says() ? tab.pay() : vip.open()),
  coasterLabel: () => (booze.bac() || document.body.classList.contains('hungover') ? `💧 <b>Water</b> · click: ${cardsOut.waterPrice() ? `$${cardsOut.waterPrice()}` : "it's free"}, and you feel better` : tab.says() ? `🧾 <b>Your tab: ${tab.says()}</b> · click to settle up` : '🍸 <b>Your coaster</b> · click for the drinks menu'),
  onTicker: () => phone.open('stonks'),
});
document.body.classList.add('world');
// a room's own body class says "a room is open"; out here what matters is whether you're IN it
const quietly = (cls, fn) => {
  const r = fn();
  document.body.classList.remove(cls);
  return r;
};
// (where each archway is, and how big the room behind it: floorplan.js DOORS)
const WINGS = [
  {
    id: 'blackjack', name: 'BLACKJACK', emoji: '🃏', color: '#3fa9ff', ...DOORS.blackjack, floor: -1.34, height: 46,
    open: () => quietly('in-blackjack', () => blackjack?.open()), close: () => blackjack?.close(true), isOpen: () => !!blackjack?.isOpen(), busy: () => !!blackjack?.busy(),
  },
  {
    id: 'pong', name: 'BEER PONG', emoji: '🍺', color: '#ffd23f', ...DOORS.pong, floor: 0, height: 30,
    open: () => quietly('in-pong', () => pong?.open()), close: () => pong?.close(true), isOpen: () => !!pong?.isOpen(), busy: () => !!pong?.busy(),
  },
  {
    id: 'rodeo', name: "OL' PAYOUT", emoji: '🐂', color: '#ffa040', ...DOORS.rodeo, floor: 0, height: 46, floorColor: 0x2a170b,
    open: () => quietly('in-rodeo', () => rodeo?.open()), close: () => rodeo?.close(true), isOpen: () => !!rodeo?.isOpen(), busy: () => !!rodeo?.busy(),
  },
  {
    // an open-air courtyard under Dragon Rush's own sky
    id: 'slots', name: 'DRAGON RUSH', emoji: '🐉', color: '#ff2d9a', ...DOORS.slots, floor: -4.6, height: 40, clip: 'near', ceiling: false, floorColor: 0x2a0c22,
    wait: () => propsPending() || treasurePending(), // (it's got the hall's machines and stools in it, and its own carved cabinet: not built till they're in, or it's known they're not coming)
    open: () => slots?.wake(), close: () => slots?.sleep(), isOpen: () => !!slots?.awake(), busy: () => !!slots?.busy(),
    enter: () => slots?.show({ quick: true }), leave: () => slots?.hide({ quick: true, force: true }),
  },
  {
    // 👗 the boutique, just in off the Strip (floorplan.js DOORS.style: ten metres by eight, in the hall's
    // own units, the floor at 0): your style, in a shop you walk round (style.js, style3d.js)
    id: 'style', name: 'STYLE', emoji: '👗', color: '#ff7ac8', ...DOORS.style, floor: 0, height: 38, lit: false,
    open: () => style?.open(), close: () => style?.close(), isOpen: () => !!style?.isOpen(), busy: () => false,
    enter: () => style?.enter(), leave: () => style?.leave(), // (what you haven't paid for stays in the shop)
  },
  {
    // 🏁 the parking lot out back, through the east wall's north end: the track, the grandstand, the
    // bookie (goat3d.js DERBY: the room's layout, in metres). The archway's at the lot's end, so the lot
    // runs off north behind the casino, clear of Dragon Rush and everything else
    id: 'derby', name: 'GOAT DERBY', title: '🏁 Goat Derby', emoji: '🐐', color: '#b8f07a', ...DOORS.derby, doorAt: DERBY.doorAt, floor: 0, box: DERBY.box, height: 46, ceiling: false,
    lit: false, // (no light of its own in the archway: every light in the hall costs every surface in it; the lot has its own bulbs)
    open: () => quietly('in-derby', () => derby?.open()), close: () => derby?.close(true), isOpen: () => !!derby?.isOpen(), busy: () => !!derby?.busy(),
    leave: () => derby?.leave(), // (online, walking off takes your goat out of the queue)
    walkIn: DERBY.walkIn, // (along the back wall, then up to the counter face on: the track and the big screen straight ahead)
  },
  {
    // 🕹️ a neon room off the west wall, past the slots (floorplan.js ARCADE), two cabinets in it
    // (arcade.js, arcade3d.js). Its units are the hall's (eye: EYE_H). No light at its archway: the
    // cabinets glow by themselves
    id: 'arcade', name: 'ARCADE', emoji: '🕹️', title: '🕹️ Arcade', color: '#8cff3a', ...DOORS.arcade, eye: EYE_H, floor: 0, box: ARCADE_BOX, height: 34, lit: false,
    open: () => arcade?.open(), close: () => arcade?.close(), isOpen: () => !!arcade?.isOpen(), busy: () => !!arcade?.busy(),
    walkIn: ARCADE_WALK_IN, // (well in past the archway: both cabinets in front of you)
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
    name: 'WHEEL OF MISFORTUNE', emoji: '🎡', color: '#b04dff', ...DOORS.studio, floor: 0,
    closed: '📺 Closed set. The producers come and find you, not the other way round.',
    hold: "🎬 Wait there, says the producer. They're still plugging the wheel in.",
    idle: () => new Studio(document.createElement('div'), settings.look()),
    colliders: STUDIO_SOLID, // the wheel, Chip, your podium, the cameras, the front row
  },
  hotel: {
    name: 'HOTEL', emoji: '🛎️', color: '#ffc233', ...DOORS.hotel, floor: 0, height: 30,
    closed: "🛎️ Guests only. You'll get a room eventually, whether you want one or not.",
    wake: [3.4, -1.6], // where you get up: off the foot of the bed, the room in front of you (not a wall)
    colliders: [{ rect: [-4.1, 0.7, 4.1, 6.1] }, { rect: [1.7, 0.6, 3.3, 2] }],
  },
  heist: {
    name: 'STAFF ONLY', emoji: '🚫', color: '#ff3040', ...DOORS.heist, floor: 0, height: 28,
    closed: '🚫 Staff only. Dave says he "knows a guy". Wait for his text.',
    hold: '🦹 Dave: "not yet. act natural. ok more natural than that"',
    colliders: [{ circle: [-0.8, -2.1, 0.55] }], // Dave's crew board, on its easel
  },
  // 🅿️ where you come round after drinking past the end of the meter (parking3d.js). Not drawn on
  // its own when you're in it (solo: false): the hall's concrete is its walls
  parking: {
    name: 'PARKING', emoji: '🅿️', color: '#3f8cff', ...DOORS.parking, floor: 0, height: 27, solo: false,
    closed: "🅿️ Valet only. (Have one drink too many and you'll get the tour anyway.)",
    wake: [1.25, -3.0], // beside the cab (parking3d.js WAKE)
    colliders: [{ rect: [2.7, 3.7, 7.2, 5.7] }, { rect: [2.7, -1.5, 7.2, 0.5] }, { rect: [2.7, -4.1, 7.2, -2.1] }, { rect: [2.7, -9.4, 7.5, -7.2] }, { circle: [2.4, -1.8, 0.4] }, { circle: [2.4, -7, 0.4] }],
  },
  kitchen: {
    name: 'KITCHEN', emoji: '🍽️', color: '#40e0a0', ...DOORS.kitchen, floor: -4, height: 30,
    closed: "🍽️ Staff only. (Run up a tab you can't pay and they'll make an exception.)",
    colliders: [{ rect: [-7, -4.5, 7, 4.7] }],
  },
};
const HOLD_MS = 8000; // the longest you're kept waiting for an event's room before you're walked over anyway
const place = {};
for (const [id, cfg] of Object.entries(VENUES)) place[id] = venue(id, cfg);

function venue(id, cfg) {
  let scene = null;
  let set = null; // the room as it is between events (the studio's set): built once, then only put away
  // the event's own scenes, built ahead of time behind the loading curtain (world.js prebuild) and
  // waiting in the wings: the event takes one instead of building its own as you're walked there
  const spares = [];
  let live = false;
  let warming = null; // the scene you'll wake up in, while it's made ready to be seen
  const solid = () => (w.colliders = roomColliders(w, cfg.colliders || []));
  // your feet stay put while the room's made ready (no steps to walk, and your keys can't stop it)
  let feet = null;
  const letGo = () => {
    if (feet && wheel.fp.route === feet) {
      wheel.fp.route = null;
      wheel.fp.routeLock = false;
    }
    feet = null;
  };
  /** An event's scene that isn't ready to be seen yet (heist3d.js Primer): you wait where you are till
   *  it is, HOLD_MS at most, or you'd walk into an empty room and it'd turn up round you. */
  const primed = (s) =>
    new Promise((res) => {
      const t0 = performance.now();
      let told = !cfg.hold;
      const t = setInterval(() => {
        const ms = performance.now() - t0;
        if (s.primed !== false || warming !== s || ms > HOLD_MS) return void (clearInterval(t), res());
        if (!told && ms > 500) (told = true), toast(cfg.hold);
      }, 50);
    });
  const drop = () => {
    const s = scene;
    scene = null;
    // (the set's kept for next time: building it again as you walked back froze the casino; the
    // rest go, keeping their shaders for the next one)
    if (s && s === set) detach(s);
    else if (s?.retire) s.retire();
    else s?.dispose();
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
    // a scene made ahead of time that an event can take (it has adopt()): kept
    stock: (s) => !!s.adopt && !!spares.push(s),
    open: () => {
      if (scene || !cfg.idle) return;
      if (set) moveIn(w, set);
      else set = cfg.idle();
      scene = set;
      solid();
    },
    close: () => !live && drop(),
    isOpen: () => !!scene,
    busy: () => live,
    // it's got you, so whatever's being made ready for later waits till it's over (world.js eventFor).
    // Not the garage: coming round in there is when the way back in gets made ready
    event: () => live && cfg.solo !== false,
    gate: () => (live || w.inside ? '' : cfg.closed),
    onBlocked: (why) => toast(why),
    enter: () => setAllIn(false),
    forceSeat: () => live && !warming && scene?.primed !== false, // (your eyes go in once there's something to see)
    focus: () => live && !warming && cfg.solo !== false,
  });
  return {
    /** The event's scene, built here (whatever was standing here goes); off you go to it.
     *  spare(s): true if a scene built ahead of time will do (it's adopted it): that one's used.
     *  warm: it's readied first (Stage3D.warmUp: its shaders, its pictures, a look round it, a bit at
     *  a time, and not drawn meanwhile), and only then are you taken there, so your first look at it
     *  doesn't freeze the casino. (Eyes shut meanwhile: hangover.js. The waiter's on his way: tab.js) */
    build(make, { wake = false, warm = wake, spare = null } = {}) {
      drop();
      live = true;
      warming = null;
      const i = spare ? spares.findIndex((s) => spare(s)) : -1;
      if (i >= 0) {
        const s = spares.splice(i, 1)[0];
        moveIn(w, s, !!s.changed); // (anything new in it gets its shaders seen to before it's drawn)
        scene = s;
      } else scene = buildIn(id, make);
      solid();
      const you = wheel.fp;
      const go = () => {
        if (wake && cfg.wake) {
          // you didn't walk here. nobody knows how you got here. least of all you.
          you.pos.copy(toWorld(w, new THREE.Vector3(cfg.wake[0], cfg.floor, cfg.wake[1]))).setY(0);
          you.yaw = Math.atan2(-w.dir[0], -w.dir[1]); // facing into the room
          you.pitch = 0;
          you.route = null;
        } else if (here() !== w) walkTo(id, true);
      };
      const warms = warm && !!scene.warmUp;
      if (!warms && scene.primed !== false) {
        go();
        return scene;
      }
      const s = (warming = scene);
      const ready = () => {
        if (warming !== s) return; // (it was over before you got there)
        warming = null;
        letGo();
        go();
      };
      if (!warms) {
        you.route = feet = [];
        you.routeLock = true;
      }
      (warms ? s.warmUp(!wake) : primed(s)).then(ready, ready);
      return scene;
    },
    /** Resolves once you're in the scene's view (straight away, if it isn't built in the casino). */
    ready: () =>
      new Promise((done) => {
        const t = setInterval(() => (!live || !scene?.wing || (!warming && w.seat >= 0.999)) && (clearInterval(t), done()), 100);
      }),
    /** It's over: the room stays as it is until you've walked off. False: not ours, dispose it yourself. */
    release(s) {
      if (!s || s !== scene) return false;
      live = false;
      if (warming === s) warming = null; // (you never got there)
      letGo();
      // (still being walked over here? Nothing to be walked to now: you're let go where you stand)
      if (wheel.fp.escorted()?.id === id) (wheel.fp.route = null), (wheel.fp.routeLock = false);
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
askHall(); // (its shaders: the GPU can be getting on with them while the rest of this file runs)

let sitThere = null; // { w, at, until }: F on the way in, waiting to sit you down at the end of the walk (takeSeat)
let walkLater = null; // { id, until }: a walk you asked for while an event still had you (walkTo)
const WALK_WAIT_MS = 20000; // ...and how long it waits for the event to let go of you
const eventHasYou = () => wheel.fp.frozen || allWings().some((w) => w.forceSeat?.());

/** Walk somewhere by yourself (the Map, clicking the slot machines, being led off by the producers):
 *  out of the room you're in, round the floor, in through that room's archway. 'roulette' walks you
 *  back to your spot. lock: your keys can't stop it (you're being walked, not walking). */
function walkTo(id, lock = false) {
  const to = id === 'roulette' ? null : wingById(id);
  if (to && to === here()) return; // already there
  const you = wheel.fp;
  // sat at a game (or stood at the bookie's): you get up first. Mid-round it says so, and you stay
  // (being walked, you're not asked)
  const held = heldBy();
  if (held && standUp(lock) === null) return toast(`${held.seatBusy || '⏳ A round is on.'} Finish it first (or F twice to leave anyway).`);
  // (you're on your feet now: your legs work this frame, not the next, or the walk is forgotten)
  if (held) you.frozen = false;
  // something that happened to you still has your eyes (the hotel, the show, as it wraps up): a
  // walk asked for now would be dropped on the spot, so it waits, and off you go once it lets go
  walkLater = null;
  if (!lock && !held && eventHasYou()) {
    walkLater = { id, until: performance.now() + WALK_WAIT_MS };
    return;
  }
  sitThere = null;
  const route = routeFor(id);
  if (!route) return;
  if (lock) return escort(id, to, route);
  you.route = route;
  you.routeLock = false;
}
/** Being walked: whatever gets in the way, you end up where you were being taken, just inside the
 *  room's archway (or at your spot at the table), and your legs are your own again. */
function escort(id, to, route) {
  const you = wheel.fp;
  you.escort(route, {
    id,
    there: () => (to ? here() === to : !here() && you.pos.distanceTo(you.home.pos) < 4),
    land: () => {
      if (!to) return you.goHome();
      you.pos.copy(doorway(to, 6));
      you.yaw = Math.atan2(-to.dir[0], -to.dir[1]); // facing into the room
      you.pitch = 0;
    },
  });
}
wheel.onFrame(() => {
  if (!walkLater || eventHasYou() || wheel.fp.blocked()) return;
  const { id, until } = walkLater;
  walkLater = null;
  if (performance.now() < until) walkTo(id);
});
/** The way there (hall units), or null if you're there already: the Map draws it before you walk it. */
function routeFor(id) {
  const you = wheel.fp;
  const to = id === 'roulette' ? null : wingById(id);
  const from = here();
  if (to && to === from) return null;
  const route = [];
  // out of the room you're in, round what's standing in it, and a few steps into the hall
  if (from) route.push(...wayOut(from).out(you.pos).map(({ x, z }) => new THREE.Vector3(x, 0, z)));
  const p = from ? doorway(from, -10) : you.pos.clone();
  const q = to ? doorway(to, -10) : you.home.pos.clone();
  route.push(...floorRoute(p, q));
  if (to) route.push(doorway(to, 0), ...(to.walkIn ? to.walkIn.map((p) => inRoom(to, p)) : [arrival(to)]));
  return route;
}

// a spot in a room ([x, z], its own units) on the hall's floor
function inRoom(w, [x, z]) {
  return toWorld(w, new THREE.Vector3(x, w.floor, z)).setY(0);
}

/** Where a walk into a room ends: right up to its stool or spot, if it has one (a step short of it,
 *  on the door's side, so F sits you straight down), or a few steps in past the archway. A room can
 *  say the way in itself (walkIn: [[x, z], …], its own units): you come up to it face on. */
function arrival(w, at = w.seatSpot) {
  if (w.walkIn) return inRoom(w, w.walkIn[w.walkIn.length - 1]);
  const door = doorway(w, 22);
  if (!at || !w.room) return door;
  const spot = toWorld(w, at).setY(door.y);
  const back = door.clone().sub(spot);
  const d = back.length();
  return d < EYE_H * 1.3 ? door : spot.add(back.multiplyScalar((EYE_H * 1.3) / d));
}

/** The way across the hall from p to q (waypoints, ending at q) down the aisles: round the pit,
 *  between the slot banks, never through a table, a stool or a rope (floorplan.js finds it, over
 *  everything you can't walk through). (You, walking somewhere; the waiter, on his rounds.) */
const router = makeRouter(wheel.fp.colliders, HALL);
// (its map of the floor's made while the browser's idle, not the first time somebody walks)
const whenIdle = window.requestIdleCallback || ((fn) => setTimeout(fn, 1500));
whenIdle(() => router.prepare());
// …and each room has a map of its own, for walking out of it round the furniture. Made while the
// browser's idle too, one room at a time, and again if what's standing in it changes
const waysOut = new Map(); // room → { things, n, way, ready }
function wayOut(w) {
  const all = wheel.fp.colliders;
  let e = waysOut.get(w);
  if (!e || e.things !== w.colliders || e.n !== all.length) {
    const { min, max } = w.box;
    e = { things: w.colliders, n: all.length, way: makeWayOut(w, [min.x, min.z, max.x, max.z], [...all, ...w.colliders]), ready: false };
    waysOut.set(w, e);
  }
  return e.way;
}
let wayT = 0;
let wayAsked = false;
wheel.onFrame((dt) => {
  if ((wayT -= dt) > 0 || wayAsked || walkingIn()) return;
  wayT = 0.3;
  const w = allWings().find((x) => x.room && (wayOut(x), !waysOut.get(x).ready));
  if (!w) return;
  wayAsked = true;
  whenIdle(() => {
    wayAsked = false;
    wayOut(w).prepare();
    waysOut.get(w).ready = true;
  });
});
function floorRoute(p, q) {
  return router.route(p, q).map(({ x, z }) => new THREE.Vector3(x, 0, z));
}
window.casino ??= {};
window.casino.you = wheel.fp; // you, on the floor (handy from the console)
window.casino.go = (id) => walkTo(id); // and off to a room, on foot
window.casino.here = () => here()?.id ?? 'roulette';
window.casino.wings = () => allWings(); // (for poking at from the console)
window.casino.crowd = () => hall.headcount(); // how many guests (and machines, and stools) are being drawn right now, and how finely
// 🎱 casino.ball.last: what the last ball did ({ target, landed, nudged, planMs, worker }).
// casino.ball.squeeze(): the next ball gets no time to hunt for its run, so it's nudged onto the number
// casino.ball.next(17): the next ball of your own lands on 17 (for testing)
let nextBall = null;
window.casino.ball = { get last() { return wheel.lastSpin; }, squeeze: () => (wheel.squeeze = true), next: (n) => (nextBall = Number.isInteger(n) && n >= 0 && n <= 36 ? n : null) };
window.casino.prebuilt = () => prebuildReport(); // what was built behind the loading curtain, and how long it took
window.casino.light = () => lightName(); // 'casino' (the HDRI) or 'studio' (it didn't come in time)
// 🌗🔦 casino.fxLight.shadows(false) / .fog(false): the soft shadows, the light in the air, off (true: on; nothing: the other
// way). They hand back the level it comes to; casino.fxLight.state() is both, and how far the hall's
// light in the air has come up (0..1: it's not there yet when you walk in)
window.casino.fxLight = { shadows: switchShadows, fog: switchAir, state: () => ({ shadows: shadowLevel(), fog: airLevel(), there: airThere() }) };
// 🪙 your rack: casino.rack() is what you hold and what's stacked on the rail, casino.rack.add(2500)
// has the cashier drop some more chips in
window.casino.rack = () => ({ balance, shown: shown.bank, counts: countsOf(shown.bank), ...table.rackDrawn() });
window.casino.rack.add = (n) => (deposit(Math.max(1, Math.floor(n) || 0)), 'chips on their way to your rack');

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
const FP_BLOCKERS = ['phone-on', 'bonus-active', 'kitchen-on', 'hangover-on', 'in-heist', 'in-show', 'dreaming', 'bw-dying', 'passed-out'];
wheel.fp.blocked = () =>
  document.documentElement.classList.contains('ld-on') ||
  !!document.querySelector('dialog[open]') ||
  // (an event that walks you to it has you until you're there: then its scene has the screen)
  (FP_BLOCKERS.some((c) => document.body.classList.contains(c)) && !(wheel.fp.route && wheel.fp.routeLock));

/** What a ray hits: a bet, a chip stack, a table button or a slot machine. */
function pickWorld(ray) {
  const bw = brawl?.pick(ray); // the crooked painting, the gun on its stand
  if (bw) return bw;
  const vm = vip?.pick(ray); // 🍾 the menu in your hands (over everything), the cards on the tables, the booth
  const pp = people?.pick(ray); // someone stood talking to you (and their answers, in their bubble)
  // (their bubble's drawn over everything, bar the menu you're holding up)
  if (pp?.bubble && !(vm && vm.distance < pp.distance)) return pp;
  // (a click on the menu in front of Dave is the menu's, not his nose; someone stood in front of
  // the card on a table is theirs)
  if (vm && !(pp && pp.distance < vm.distance)) return vm;
  if (here()) return pp || style?.pick(ray) || seatPick(ray); // in a room: its consoles take the clicks (and there's the stool)
  const pr = pickProp(ray); // something that's turned up in the hall: the ad's TV, a pigeon, chips on the carpet…
  if (pr && !(pp && pp.distance < pr.distance)) return pr; // (unless someone's stood in front of it)
  const wt = waiter.pick?.(ray); // the waiter, if he's walking past (he's in front of the rest)
  if (wt) return wt;
  const t = table.pick(ray);
  // (someone stood across the felt from you: the felt's in front of them)
  if (t && t.distance < 30 && !(pp && pp.distance < t.distance)) return t;
  if (pp) return pp;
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
  if (hit.waiter) return '🍸 <b>The waiter</b> · click for the drinks menu';
  if (hit.people) return people.label(hit);
  if (hit.vip) return hit.label;
  if (hit.brawl) return hit.label;
  if (hit.style) return hit.label;
  if (hit.prop) return hit.prop.label;
  if (hit.sit && hit.takenBy) return `${hit.sit.seatStand ? '🧍' : '🪑'} <b>Taken</b> · ${escHtml(hit.takenBy)} is playing${hit.spot?.key != null ? ' · 👊 V to change that' : ''}`;
  if (hit.sit) return `${hit.sit.seatLabel || (hit.sit.seatStand ? '🧍 <b>Step up</b>' : '🪑 <b>Sit down</b>')} · click, or F`;
  return '';
}
wheel.fp.onAim = (ray) => {
  // 🃏 three cards in front of you: nothing behind them is a bet
  if (powerups.isOpen()) return drunk3d?.aim(false), table.setAim(null, []), wheel.fp.setLabel(powerups.label());
  // 🔫 the gun's out: everything's a target, nothing's a bet
  if (ray && brawl?.armed()) return drunk3d?.aim(true), table.setAim(null, []), wheel.fp.setLabel(brawl.aimLabel(ray));
  const hit = ray && pickWorld(ray);
  drunk3d?.aim(usable(hit)); // (🥴 seeing double, the thing you're looking at still comes clear)
  table.setAim(hit && (hit.bet || hit.chip || hit.button) ? hit : null, hit?.bet ? BETS[hit.bet].covers : []);
  wheel.fp.setLabel(aimLabel(hit));
};
// something a click does something with (somebody just stood about with nothing to ask you isn't)
const usable = (hit) => !!hit && !(hit.people && !hit.person.ask && !hit.person.spec.onClick);
// 👊 As the button goes down. Left: on nothing you can use, it's a punch (or a bullet, with the gun out).
// Right: your arms go up, for as long as you hold it; at the table it's still your own chips back
wheel.fp.onPress = (ray, button) => {
  if (powerups.isOpen()) return false; // (three cards up in front of you: nobody's boxing just now)
  if (!brawl || (vip?.isOpen() && !brawl.armed())) return false; // (your hands are full: that's the 🍾 menu)
  sound.ensure();
  if (button === 0) {
    if (brawl.armed()) return brawl.fire(ray), true;
    if (!brawl.fists() || usable(pickWorld(ray))) return false;
    return brawl.punch(), true;
  }
  if (!brawl.fists() || pickWorld(ray)?.bet) return false;
  return brawl.guard(true);
};
wheel.fp.onLetGo = () => brawl?.guard(false);
wheel.fp.onPick = (ray, button, finger) => {
  sound.ensure();
  if (powerups.isOpen()) return; // (a click past the cards)
  if (button === 0 && brawl?.armed()) return brawl.fire(ray);
  const hit = pickWorld(ray);
  // (no grabbing the mouse here: then it's a click, not a press, that's a punch. A tap never is: 👊 is)
  if (!usable(hit)) return void (button === 0 && !finger && !vip?.isOpen() && brawl?.fists() && brawl.punch());
  if (button === 0 && !hit.vip && booze.level() >= 2 && !me3d?.hands.holding()) me3d?.hands.play('use'); // 🥴 (a hand goes out for it, late, and a bit to the left)
  if (hit.brawl) return button === 0 && brawl.use(hit);
  if (hit.people) return people.click(hit, button);
  if (hit.vip) return button === 0 && vip.use(hit);
  if (hit.style) return button === 0 && style.use(hit); // 👗 on it goes
  if (hit.prop) return button === 0 && hit.prop.use();
  if (hit.bet) return button === 2 ? removeBet(hit.bet) : button === 0 && betClick(hit.bet);
  if (button !== 0) return;
  if (hit.chip) return selectChip(hit.chip);
  if (hit.button) {
    table.pressButton(hit.button);
    return $(hit.button).click();
  }
  if (hit.slots) return walkTo('slots');
  if (hit.waiter) return waiter.flag();
  if (hit.sit) return takeSeat(hit.sit, hit.spot);
};
// 🪑 F: sit down on the stool in front of you, or get up off it (⛲ or, at the fountain, a chip in the water)
addEventListener('keydown', (e) => {
  if (e.code !== 'KeyF' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
  if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName)) return;
  if (document.body.classList.contains('phone-on') || document.querySelector('dialog[open]')) return;
  if (getUp()) return;
  const w = here();
  if (w?.seatSpot && w.seat === 0) takeSeat(w);
  else if (!w && !wheel.fp.blocked()) fountain?.wish();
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
// the stools (or spots) of a room: { at, taken, key } (blackjack has five: room.seats; the rest, the one)
const seatsOf = (w) => w.room?.seats?.() ?? [{ at: w.seatSpot, taken: w.takenBy, key: null }];
// aimed: the stool you clicked on (that very one, or a word on who's on it). F (aimed is null) takes
// the nearest free one: right there, or over you go and sit when you get there; only a full table's a no
function takeSeat(w, aimed = null) {
  const spot = aimed ?? nearestSeat(w);
  const icon = w.seatStand ? '🧍' : '🪑';
  // 👯 one seat, one person: a friend in your room is on it (others3d.js says who), or a regular is
  if (aimed?.taken) return toast(`${icon} Taken: ${aimed.taken} is playing. ${aimed.key != null ? 'Find a free stool, or persuade them (V).' : 'Wait for them to get up.'}`);
  if (spot && !spot.taken && sitDown(w, spot)) return toast(w.seatStand ? '🧍 F · step back' : '🪑 F · stand up');
  // in the room but not there yet (still walking in), or the one by you is somebody's: over you go
  // to the nearest free one, and down you sit when you get there
  if (w.room && here() === w && (!spot || spot.taken)) {
    const you = wheel.fp.pos;
    const all = seatsOf(w);
    const free = all
      .filter((s) => !s.taken && s.at)
      .map((s) => [toWorld(w, s.at).distanceTo(you), s])
      .sort((a, b) => a[0] - b[0])[0]?.[1];
    if (!free) return toast(`${icon} Taken: ${all.length > 1 ? 'every stool' : `${spot?.taken || w.takenBy || 'somebody'} is playing`}. Wait for somebody to get up.`);
    sitThere = { w, key: free.key, at: arrival(w, free.at), until: performance.now() + 10000 };
    wheel.fp.route = [sitThere.at];
    wheel.fp.routeLock = false;
    return;
  }
  toast(w.seatStand ? '🧍 Walk up to it first' : '🪑 Walk up to the stool first');
}
wheel.onFrame(() => sitThere && sitOnArrival());
function sitOnArrival() {
  const s = sitThere;
  if (!s || wheel.fp.route) return;
  sitThere = null;
  // (only if the walk got you there: if you took over and went elsewhere, you meant it)
  const p = wheel.fp.pos;
  // (the very stool you were walking to: still free?)
  const spot = seatsOf(s.w).find((x) => x.key === s.key);
  if (performance.now() < s.until && Math.hypot(p.x - s.at.x, p.z - s.at.z) < EYE_H * 0.8 && sitDown(s.w, spot)) toast(s.w.seatStand ? '🧍 F · step back' : '🪑 F · stand up');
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
// …and the way out's on the controls card (top right) the whole time a game has you, with
// whatever else your keys and mouse do right now (controls.js)
initControls(wheel.fp);
// Esc with the mouse grabbed: the browser lets go of the mouse and keeps the key to itself, so
// fpcontrols.js tells us. Sat at a game, that's getting up (mid-round, the first one asks)
wheel.fp.onEscape = () => {
  if (vip?.escape()) return; // (the 🍾 menu in your hands goes down first)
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
  if (show?.isOpen()) return show.key(e);
  // the keys go to the room you're standing in (Escape doesn't shut it round you: walk out. Sat at its
  // game, Escape gets you up, the same as F)
  const room = here()?.id;
  if (room && e.code === 'Escape') {
    // (not the Esc that let go of the mouse: fpcontrols.js already got you up for that one, onEscape)
    const mouseEsc = wheel.fp.locked || performance.now() - (wheel.fp.unlockedAt || -1e9) < 200;
    if (!e.repeat && !mouseEsc && !document.querySelector('dialog[open]') && !vip?.isOpen() && getUp()) e.preventDefault();
    return;
  }
  if (room === 'blackjack') return blackjack.key(e);
  if (room === 'rodeo') return rodeo.key(e);
  if (room === 'pong') return pong.key(e);
  if (room === 'arcade') return arcade?.key(e);
  if (room === 'derby') return derby.key(e);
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
  roll(nextBall ?? randomNumber());
  nextBall = null;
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
  if (document.hidden || !tableIdle(bets.size > 0, true)) { // (with chips down, your phone can be out; 🃏 power-ups step aside for the ball)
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
  if (!watching) cardTable.before(); // 🃏 (every 25th ball's a gold one)
  hideResult();
  render();

  // (the run's worked out in a worker: no frame waits for it. And the ball always ends on n,
  // even when no run that lands there turns up in time: wheel.spin nudges the closest one)
  await wheel.spin(n, budgetMs, late);
  ballOut = false;
  const result = n;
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
  const down = [...bets].map(([key, amount]) => ({ key, amount, covers: BETS[key].covers, pays: BETS[key].pays }));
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
          onLand: () => { addSpot(key, p.value); sound.chip(); if (powerups.has('midas')) ting(); },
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
  cardTable.settled(n, down, net); // 🃏 (what your power-ups pay on top is theirs: the spin's still won or lost)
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

const RESULT_MS = 6000; // how long the result card stays up
function showResult(n, net, returned, even = 'Push — you broke even') {
  const c = colorOf(n);
  const head = `${c}${n ? ' · ' + (n % 2 ? 'odd' : 'even') : ''}`.toUpperCase();
  const text = net > 0 ? `You win ${money(net)}` : net < 0 ? (returned ? `Back ${money(returned)} · net ${money(net)}` : `You lose ${money(-net)}`) : even;
  const tone = net > 0 ? 'win' : net < 0 ? 'lose' : '';
  // the croupier calls it, on a card beside the wheel and on the board behind it, and that's that: it
  // doesn't hang about in the corner of your eye for the rest of the night (the number's on the board
  // with the last few, and lit on the felt, till the next spin)
  announce(`${n} ${c}. ${text}`);
  if (!phone?.note(`${n} ${c}. ${text}`)) notice(text, { ball: { n, color: c }, head, tone, ms: RESULT_MS });
  led.show('result', { top: head, big: `${n} · ${text}`, sub: '', color: net > 0 ? '#3ef08a' : net < 0 ? '#ff4d5e' : '#ffd36b' }, 2, RESULT_MS);
}
function hideResult() {
  forget();
  led.hide('result');
}

// ---------- render ----------
function render() {
  renderProgress();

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

  // the last few numbers, on the board by the wheel, as any table has them
  const dot = (n) => `${{ red: '🔴', black: '⚫', green: '🟢' }[colorOf(n)]}${n}`;
  const last = history.slice(0, 5).map(dot).join('  ');
  if (last !== render.last) {
    render.last = last;
    last ? led.show('numbers', { top: 'LAST NUMBERS', big: last, sub: history.slice(5, 14).map(dot).join('  '), color: '#ffd36b' }, 0.4) : led.hide('numbers');
  }

  renderSpinBtn();
  $('undoBtn').disabled = spinning || !actions.length;
  $('clearBtn').disabled = spinning || !bets.size;
  $('rebetBtn').disabled = spinning || !lastBets;
  $('doubleBtn').disabled = spinning || !bets.size;
  board.classList.toggle('locked', spinning);
  $('allInBtn').disabled = !allIn && (spinning || balance < 1);
  // completely broke, $0 and nothing on the felt: the board by the wheel has an offer for you
  const broke = balance === 0 && !bets.size && !spinning;
  if (broke !== render.broke) {
    render.broke = broke;
    broke ? led.show('ad', { top: '📺 A WORD FROM OUR SPONSORS', big: 'WATCH AN AD: +$100', sub: 'click this board', color: '#6df0a4', click: { label: '📺 <b>Watch a totally real ad</b> · click: +$100', use: () => startAd() } }, 3) : led.hide('ad');
  }
  slots?.refresh();
  // (the rooms off the hall are built behind the loading curtain, consoles and all: their balances
  // keep up with what you win and lose out here, not just with what you did in there)
  blackjack?.showBalance();
  pong?.showBalance();
  rodeo?.showBalance();
  derby?.showBalance();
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
// A slip of card flips up beside the wheel (paper3d.js). With your phone in your hand, that's where
// you're looking: it comes up on its screen instead.
function announce(msg) {
  const t = $('toast');
  if (t.textContent !== msg) t.textContent = msg;
}
/** 👑 Solid gold, by the sound of it (Midas Touch). */
function ting() {
  sound.blip(2349, 0.28, 'sine', 0.035, 0.03);
  sound.blip(3520, 0.4, 'sine', 0.02, 0.05);
}
function toast(msg) {
  announce(msg);
  if (!phone?.note(msg)) notice(msg);
}

// ---------- sound effects and music (switches in 📱 Settings) ----------
function setMuted(on) {
  sound.muted = on;
  store.set('fr.muted', on);
}
// (the band plays what fits where you are: songbook.js says what goes where)
const music = new LobbyMusic(() => sound.ensure(), () => sound.bus(), () => moodFor({ room: here()?.id, body: document.body.classList, pos: wheel.fp.pos, lounge: VIP_ROOM }));
(window.casino ??= {}).music = music; // casino.music.song, .voices; .book('rodeo') plays any mood out in the hall, .book(null) stops it
let musicOn = store.get('fr.music', true);
function setMusic(on) {
  musicOn = on;
  store.set('fr.music', on);
  on ? music.start() : music.stop();
}
// Browsers only allow audio after a user gesture, so start on the first one. The loading screen
// swallows its own key presses, so it sends `sjr:enter` from inside the gesture instead. Walking in,
// the sound's switched on there and then (still inside your key press or click: some browsers want
// that), and the band strikes up once the curtain's gone: setting the band up on the very moment you
// walked in was a hitch you could see.
const kickoff = (e) => {
  // (a click on the curtain itself: it says when you've walked in)
  if (e?.type !== 'sjr:enter' && document.documentElement.classList.contains('ld-on')) return;
  removeEventListener('pointerdown', kickoff);
  removeEventListener('keydown', kickoff);
  removeEventListener('sjr:enter', kickoff);
  if (!musicOn) return;
  if (e?.type !== 'sjr:enter') return void music.start();
  sound.ensure();
  setTimeout(() => musicOn && music.start(), 1300);
};
addEventListener('pointerdown', kickoff);
addEventListener('keydown', kickoff);
addEventListener('sjr:enter', kickoff);

// ---------- 💳 fake funds (paid for in the 🏦 Bank app on your phone) ----------
const phonePocket = () => ({ x: innerWidth * 0.62, y: innerHeight * 0.94 }); // (where your phone lives)
function deposit(amount) {
  balance += amount;
  // once the phone is away, the cashier's chips fly into your rack
  pieces(amount, 10).forEach((p, i) =>
    fly(phonePocket, rackPoint(p.denom), p.denom, {
      delay: 1950 + i * 90,
      onLand: () => { addBank(p.value); sound.chip(); },
    })
  );
  render();
}

function resetBalance() {
  if (spinning) return false;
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

// ---------- 🍸 drinks (you order them; nobody walks up with one) ----------
const booze = createBar({
  store,
  sound,
  toast,
  getBalance: () => balance,
  spend: (v) => {
    balance -= v;
    render();
  },
  passOut: () => dream.start(), // 🌀 created below, with the morning after it wakes you into
  wakeUp: inWorld() ? (o) => comeRound(o) : null, // 🅿️ past the end of the meter: the parking garage (below)
});
// in the casino he's a real waiter on the floor, out of the kitchen and back (waiter3d.js)
const waiter = (inWorld() ? startWaiter3d : startWaiter)({
  stage: document.querySelector('.stage'),
  wheel,
  route: floorRoute,
  door: [doorway(place.kitchen.wing, 4).x, doorway(place.kitchen.wing, 4).z],
  floor: FLOOR,
  hall: HALL,
  canWalk: () => !fxActive() && !document.body.classList.contains('bonus-active') && !['ad-on', 'vip-party-on', 'kitchen-on', 'hangover-on', 'phone-on', 'in-wing', 'in-heist', 'in-show', 'in-derby'].some((c) => document.body.classList.contains(c)),
  onClink: () => sound.clink(),
  onFlag: () => vip?.open(), // (you flagged him down: the 🍾 menu, in your hands)
  onBusy: booze.blackedOut,
});

hall.walkers.mind(waiter.body); // (the guests on their rounds get out of his way)

// ---------- 🧾 the bar tab (and the sink, for when you can't pay it) ----------
const tab = createTab({
  store,
  sound,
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
  place: inWorld() ? place.kitchen : null, // the till and the sink are real ones, round the back
  isBusy: () =>
    spinning || fxActive() || !!document.querySelector('dialog[open]') ||
    ['vip-party-on', 'bonus-active', 'hangover-on', 'phone-on', 'in-wing', 'in-heist', 'in-show', 'in-derby'].some((c) => document.body.classList.contains(c)),
});

// chips off your rack, flying to someone on screen (Dave, Grandma, a UFO), and back again
// (in a room off the hall your rack's back at the table: they come out of, and go into, your pocket)
const pocket = (denom) => (here() ? () => wheel.overShoulder() : rackPoint(denom));
function takeChips(amount, to) {
  if (spinning || balance < amount) return false;
  balance -= amount;
  pieces(amount, 4).forEach((p, i) =>
    fly(pocket(p.denom), to, p.denom, { delay: i * 90, fade: true, onStart: () => addBank(-p.value) })
  );
  sound.chip();
  render();
  return true;
}
function giveChips(amount, from) {
  balance += amount;
  fly(from, pocket(1), 1, { onLand: () => { addBank(amount); sound.cash(); } });
  render();
}

// nothing else is going on at the roulette table: anyone (Dave, a rival, an incident) may drop by
function tableIdle(ignorePhone = false, ignoreCards = false) {
  return (
    (ignoreCards || !powerups.isOpen()) && !spinning && !fxActive() && !here() && !document.querySelector('dialog[open]') &&
    !['vip-party-on', 'bonus-active', 'ad-on', 'kitchen-on', 'hangover-on', 'in-wing', 'in-heist', 'in-show', 'in-derby'].some((c) => document.body.classList.contains(c)) &&
    (ignorePhone || !document.body.classList.contains('phone-on'))
  );
}

// nothing's got you right now, wherever you're stood (out in the hall, or in a room between
// rounds): Dave, your date, Preston or Marco may walk up for a word
function freeToTalk(ignorePhone = false) {
  const w = here();
  return (
    !powerups.isOpen() && !spinning && !fxActive() && !document.querySelector('dialog[open]') &&
    !['vip-party-on', 'bonus-active', 'kitchen-on', 'hangover-on', 'in-heist', 'in-show', 'in-derby', 'dreaming'].some((c) => document.body.classList.contains(c)) &&
    !(w && (gameOn(w) || w.forceSeat?.())) &&
    (ignorePhone || !document.body.classList.contains('phone-on'))
  );
}
// 🚶 the people who come and find you, as real people on the floor (they step away while
// something's whisked you off: the show, the heist, the dream, the morning after, the sink)
people = startPeople({
  route: floorRoute,
  blocked: () =>
    ['in-heist', 'in-show', 'dreaming', 'hangover-on', 'kitchen-on'].some((c) => document.body.classList.contains(c)) ||
    allWings().some((w) => w.room && w.focus?.()),
});
(window.casino ??= {}).people = people; // casino.people.list(), casino.people.answer(1)
// 🥴 what the drinks do to your eyes, your feet and your hands (drunk3d.js)
drunk3d = inWorld() ? startDrunk({ booze, sound, toast, people, waiter, others: () => others3d?.targets() ?? [] }) : null;
window.casino.drunk = drunk3d; // casino.drunk.level(3), .free(), .stumble(), .hic(), .blink(), .lost(), .state(), await .gpu()

// ---------- 🍺 Dave (he remembers you) ----------
const dave = createDave({
  people,
  store,
  sound,
  toast,
  booze,
  getBalance: () => balance,
  // he takes the chips you lend him. he's good for it.
  borrow: takeChips,
  repay: giveChips,
  // (an angry Dave doesn't care that your phone is out: he closes it and comes over anyway)
  isIdle: freeToTalk,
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

// ---------- 🅿️ past the end of the meter: you come round in the parking garage ----------
// (booze.js: one drink past Wasted, with the casino too busy for the dream.) Your eyes close; when
// they open you're on the concrete of level P2 next to a cab, $20 lighter. The garage's set is
// built and its shaders compiled while nobody's passed out yet, so coming round never freezes.
let parkingSet = null;
if (inWorld()) {
  later(() => {
    if (parkingSet) return;
    parkingSet = buildParkingSet();
    warmParkingSet(parkingSet, place.parking.wing.planes, place.parking.wing.rc);
  });
}
function comeRound({ settle, done }) {
  // your eyelids (drunk3d.js); if they're not ready yet, the lights just go out
  const eyes = wheel.renderer.domElement.style;
  if (!drunk3d?.shut(true, 1.4)) {
    eyes.transition = 'filter 1.4s ease-in';
    eyes.filter = 'brightness(0)';
  }
  setTimeout(() => {
    if (heldBy()) standUp(true); // (whatever you were playing, you weren't any more)
    parkingSet ??= buildParkingSet();
    const scene = place.parking.build(() => new ParkingScene(document.createElement('div'), parkingSet), { wake: true });
    settle();
    // eyes open once the garage is readied and you're in it (and never stuck in the dark: 12 s at most)
    const nap = (ms) => new Promise((ok) => setTimeout(ok, ms));
    Promise.race([place.parking.ready(), nap(12000)]).then(() => {
      warmHall(); // (the way back in, past rooms you may not have seen yet: ready before you're up)
      drunk3d?.shut(false, 2.6);
      eyes.transition = 'filter 2.6s ease-out';
      eyes.filter = '';
      setTimeout(() => (eyes.transition = ''), 2700);
      toast("💤 You wake up in the parking garage. Level P2. Cab fare: -$20. The waiter says hi. He still didn't bring water.");
      setTimeout(() => place.parking.release(scene), 4300);
      setTimeout(done, 4500);
    });
  }, 1600);
}
(window.casino ??= {}).parking = () => (comeRound({ settle: () => {}, done: () => {} }), 'lights out… (no fare: this one is on the house)');

// ---------- 📱 your style, the store and the settings: apps on your phone ----------
const prefs = {
  banners: store.get('fr.pref.banners', true),
  reduceMotion: store.get('fr.pref.motion', false),
};
document.body.classList.toggle('reduce-motion', prefs.reduceMotion);
// your win style, flying out over every win (roulette and slots)
const flair = createFlair();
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
const baseFelt = () => (goals.perk('highroller') ? 'highroller' : 'classic');
// (the felt's The House's call when you own it: house.felt() picks the owner's, else the perks')
const decor = createPerkDecor(wheel, { felt: () => (house ? house.felt() : wheel.scenery.setFelt?.(baseFelt())) });
// the high-roller table and whale mode: a minimum bet, more XP, and the look
const perkMin = () => (goals.perk('whale') ? 1000 : goals.perk('highroller') ? 100 : 0);
const perkMult = () => (goals.perk('whale') ? 2 : goals.perk('highroller') ? 1.5 : 1);
function applyPerks() {
  const hr = goals.perk('highroller');
  const whale = goals.perk('whale');
  decor.set({ highroller: hr, whale });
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
  // 👗 clothes are done in the shop: your phone knows the way there
  boutique: inWorld() ? { go: () => (travelBlocked('style') ? toast(travelBlocked('style')) : travelTo('style')), blocked: () => travelBlocked('style'), inside: () => here()?.id === 'style' } : null,
  prefs: [
    { id: 'sfx', label: '🔊 Sound effects', desc: 'Chips, spins, dings, Dave.', get: () => !sound.muted, set: (on) => setMuted(!on) },
    { id: 'music', label: '🎵 Music', desc: 'The house band: the hall, every room, and your bottle-party songs.', get: () => musicOn, set: (on) => setMusic(on) },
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
      desc: 'No screen shake, drunken stumbling, double vision or walking head-bob.',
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
  busy: () => spinning || fxActive() || powerups.holding(), // (🃏 AUTO lets you pick your card first)
  idle: tableIdle,
  minBet: perkMin,
  covers: (key) => BETS[key].covers,
  system: () => settings.look().strategy,
  toast,
  sound,
});

function renderProgress() {
  prog = levels.progress(); // (the ring round your watch)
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
  deposit,
  reset: resetBalance,
  startBalance: START_BALANCE,
  canWatchAd: () => canWatchAd(),
  watchAd: () => startAd(),
  // chips → wallet money, up to today's limit: the bills fly into the wallet card
  cashOut(want, toEl) {
    // (the wallet won't let you spend it till the bills land: wallet.landed below)
    const n = wallet.withdraw(Math.min(want, Math.floor(balance / wallet.rate())), true);
    if (!n) return 0;
    const chips = n * wallet.rate();
    balance -= chips;
    render();
    sound.cash();
    emit('cashout', { amount: n });
    flair.cashOut({
      fromEl: { getBoundingClientRect: () => new DOMRect(innerWidth * 0.1, innerHeight * 0.4, 40, 40) }, // (your watch's side)
      toEl,
      amount: chips,
      onDone: () => {
        wallet.landed(n);
        renderProgress();
        refreshApps();
        sound.chip();
        toEl?.animate([{ scale: 1 }, { scale: 1.08 }, { scale: 1 }], { duration: 350, easing: 'ease-out' });
      },
    });
    // 💱 the good rate, and 👖 past what anybody else gets in a day
    if (wallet.rate() < RATE) acted('rate', { line: `${money(n)} for ${money(chips)}, not ${money(n * RATE)}` });
    if (cardsOut.pocketMore() && wallet.limit() - wallet.left() > dailyLimit(levels.level())) acted('pockets', { line: 'Past the limit. Not yours' });
    toast(`👛 ${money(chips)} in chips swapped for ${money(n)} in your wallet. The store is open.`);
    return n;
  },
});
// you're broke: the Bank app gets a badge, and your pocket buzzes
function nudgeBank() {
  bank.nudge();
  phone?.badge();
  phone?.buzz();
}

// every bet: a little XP. No fuss: the ring round your watch's dial creeps on
function gainedXp() {
  renderProgress();
}

// a new level: a medal, a fanfare, and whatever it unlocked
function levelledUp(l) {
  const unlocked = CATALOG.filter((c) => c.price > 0 && itemLevel(c) === l);
  const perk = PERKS.find((p) => p.level === l);
  emit('level', { level: l });
  const tell = () => {
    const names = unlocked.slice(0, 3).map((c) => `${c.emoji} ${c.name}`).join(', ');
    toast(
      `⭐ Level ${l}! You can cash out ${money(wallet.limit(l))} a day now.` +
        (unlocked.length ? ` Unlocked: ${names}${unlocked.length > 3 ? ` +${unlocked.length - 3} more` : ''}.` : '') +
        (perk ? ` New perk: ${perk.emoji} ${perk.name} (📱 → 🏆 Goals).` : '')
    );
  };
  // 🃏 three cards, never in the middle of a game. The medal's part of that show (powerups3d.js); once
  // you have every card there is, it's just the medal
  const cards = powerups.levelUp(l, tell);
  setTimeout(() => {
    if (!cards) {
      flair.levelUp(l);
      [523, 659, 784, 1047].forEach((f, i) => sound.blip(f, 0.2, 'triangle', 0.12, i * 0.1));
      tell();
    }
    refreshApps();
    applyPerks();
  }, 1200);
}

// ---------- 📱 your phone (and Marco, who delivers food to wherever you are) ----------
const courier = createCourier({ people, dave, tip: takeChips, toast });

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
  board: led,
  warm,
});
// 🔥 three wins in a row, as far as the announcer knows (for poking at from the console)
window.casino.fire = () => (life.onSpin(1), life.onSpin(1), life.onSpin(1), "🔥 YOU'RE ON FIRE in 1.6 s");

// ---------- 🎡🃏 your power-ups at the roulette table: a gold ball, a magnet, a wheel that runs backwards ----------
const cardTable = createRouletteCards({
  wheel,
  sound,
  cash: cardCash,
  // ⏪ that spin's taken back: the chips come up off the wheel, over the bets they were on, and home
  undo: ({ n, amount, bets: was }) => {
    const lost = was.filter((b) => !b.covers.includes(n));
    balance += amount;
    session += amount;
    pieces(amount, 10).forEach((p, i) => {
      const cell = cells[lost[i % lost.length].key];
      fly(dealerPoint, cell, p.denom, { delay: 500 + i * 90 });
      fly(cell, rackPoint(p.denom), p.denom, { delay: 1250 + i * 90, onLand: () => { addBank(p.value); sound.chip(); } });
    });
    clearHighlights();
    hideResult();
    // (the room's wheel stopped there for everybody: its number stays on your board)
    if (!online?.shared() && history[0] === n) {
      history.shift();
      store.set('fr.history', history);
    }
    render();
  },
});
window.casino.roulette = { rewind: () => cardTable.takeBack() }; // (and casino.ball.next(17): where the next one lands)
/** Chips from a power-up: out of `from` (a point in the hall), into your rack. */
function cardCash(amount, from, delay = 0) {
  balance += amount;
  session += amount;
  pieces(amount, 6).forEach((p, i) => fly(from, rackPoint(p.denom), p.denom, { delay: delay + i * 80, onLand: () => { addBank(p.value); sound.chip(); } }));
}

// ---------- 📢 happenings: fire drills, DJ Mild Sauce, blackouts, happy hour, a pigeon ----------
const happen = createHappenings({
  often: cardsOut.often, // 🌪️ (Wild Night)
  hall: createHappenings3d({ wheel, board: led, spotPos: (key) => table.spotPos(key), you: wheel.fp, route: floorRoute, roomAt: (x, z) => router.distAt(x, z), exits: () => allWings().filter((w) => !w.secret).map((w) => ({ out: doorway(w, -4), in: doorway(w, 8) })) }),
  you: wheel.fp,
  spinning: () => !!wheel.anim,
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
  openDrinks: () => vip.open(),
});

// the morning after: the paper (then a fresh night), your hotel room, and whoever you married
function morningInfo() {
  const paper = night.headlines();
  night.reset();
  return { paper, hotel: settings.look().hotel, spouse: gf.atHome() };
}
// ---------- 💋 your date (win a couple of spins and someone comes over) ----------
const gf = createGirlfriend({
  people,
  isIdle: freeToTalk,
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
  people,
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
  isIdle: freeToTalk,
  phone: () => phone,
  banned: () => house?.banned('preston'),
});

// ---------- 🏛️ The House: buy Club Jackpot 1% at a time, then run it ----------
house = createHouse({
  store,
  sound,
  toast,
  sign: fixtures.name,
  getBalance: () => balance,
  take: takeChips,
  give: giveChips,
  isIdle: tableIdle,
  phone: () => phone,
  waiter,
  setFelt: (s) => wheel.scenery.setFelt?.(s),
  baseFelt,
  dave,
});
// ---------- 🌀 the blackout dream (one drink past Wasted) ----------
// (drawn by the casino's own renderer instead of the casino, world.js takeScreen: nothing to pause)
const dream = createDream({
  store,
  sound,
  toast,
  booze,
  hangover,
  give: giveChips,
  isIdle: tableIdle,
  look: () => settings.look(),
});
(window.casino ??= {}).dream = () => dream.start();
// (and the rest of a bad night, from the console: wake up in the hotel; a tab you can't pay)
window.casino.waiter = waiter; // .walk() sends him round now
// 🧍 you: look down, there's your body (in whatever you're wearing)
// (out cold on the carpet, 💤 booze.js, your eyes are down where your legs would be: no body to see)
const me3d = inWorld() ? startBody({ look: () => settings.wearing(), ready: (a) => style?.ready(a), hidden: () => ['dreaming', 'passed-out'].some((c) => document.body.classList.contains(c)) }) : null;
window.casino.me3d = me3d;
window.casino.hands = me3d?.hands; // 🤲 .pose('watch'), .play('drink'), .punch(0): hands3d.js
window.casino.booze = booze;
// ⌚ and on your left wrist, what you're worth (Tab: have a look. On a touch screen: ⌚)
const watch = inWorld() ? startWatch({ state: () => ({ balance, worth: worth(), rounds: settled.n, game: settled.game, level: prog.level, into: prog.into / prog.need, drunk: booze.level() }), tell: toast }) : null;
window.casino.watch = () => watch?.look();
if (watch && matchMedia('(pointer: coarse)').matches) {
  const b = Object.assign(document.createElement('button'), { type: 'button', className: 'bw-btn watch-btn', textContent: '⌚', ariaLabel: 'Look at your watch: your chips and your level' });
  b.addEventListener('click', watch.look);
  document.body.appendChild(b);
}
// (a drink lands on your coaster, if you can see it from here)
booze.landsAt(() => {
  const v = fixtures.coasterAt();
  const r = v && !here() && canvasRect();
  return r ? { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height } : null;
});
window.casino.morning = () => hangover.wakeUpNow({ drinks: 9 }, 'left');
window.casino.kitchen = () => (tab.add({ id: 'tower', name: 'Champagne tower', emoji: '🍾', price: 99999 }), tab.settle());

phone = createPhone({
  gf,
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
  // the phone's in your hand in the casino, which carries on round you: luck doesn't wait for you to
  // finish texting, but games of skill (the bull, beer pong, the heist) do
  pause3d: () => (rodeo?.pause(), pong?.pause(), heist?.isOpen() && heist.pause()),
  resume3d: () => (rodeo?.resume(), pong?.resume(), heist?.isOpen() && heist.resume()),
  warmUp: [() => warmDressingRoom(settings.look(), goals.trophies())], // (your Style app's turntable and your trophies, built while you're not looking)
  // always, unless you're unconscious, elbow deep in dishes, or watching an ad
  canOpen: () => !document.querySelector('dialog[open]') && !['bonus-active', 'kitchen-on', 'hangover-on', 'passed-out', 'bw-dying'].some((c) => document.body.classList.contains(c)),
  roomVisible: () => true, // it's all one casino: whatever room you're in is on screen
  bannersOn: () => prefs.banners,
  room: () => online?.chat(),
  // 👊 on your feet, with nothing but the phone in the way: V and the right button put it away and get on with it
  fight: {
    able: () => !!brawl && !wheel.fp.frozen && !allWings().some((w) => w.seat > 0.02) && !FP_BLOCKERS.some((c) => c !== 'phone-on' && document.body.classList.contains(c)),
    punch: () => brawl.punch(),
    block: () => wheel.fp.stillHolding(),
  },
});

window.casino.phone = phone; // 📱 .open(), .close(), .handset().u

// ---------- 📱 drunk dialing, beer goggles and the regrets (your phone, unsupervised) ----------
const drunkdial = createDrunkDial({ store, sound, toast, booze, dave, gf, settings, phone: () => phone });

// ---------- 🍾 drinks menu + VIP bottle service: a menu in your hands, the VIP lounge in the corner ----------
vip = createVip({
  wheel,
  route: floorRoute,
  waiter, // (he brings what you order)
  tab,
  onDave: () => dave.meet('party'),
  onGames: () => openPong(),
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
window.casino.vip = vip; // .open(), .order('lager' | 'pete' | 'moet' | 'dom' | 'spudz'), .pop(), .end()

// ---------- 🎰 SLOTS (DING DING DING) ----------
const onTheReels = wager('slots');
slots = buildIn('slots', () => createSlots({
  host: document.querySelector('main'),
  sound,
  music,
  toast,
  getBalance: () => balance,
  // (loose: on top of what the reels paid, from the baby dragon. Yours there and then)
  adjust: (delta, loose = false) => {
    if (loose) return void ((balance += delta), render());
    if (delta < 0) onReels = -delta; // (paid for: it's on the table from here till onBet says how it went)
    onTheReels(delta);
  },
  // (free: a free spin, staked nothing: everything it won is profit)
  onBet: (outcome, stake, multiple, free = false) => {
    levels.bet(outcome, stake, multiple);
    if (outcome === 'placed') return void (bonusBuy = stake); // (a bonus: it rides on the first of its spins)
    onReels = 0;
    nights.slots = (nights.slots || 0) - bonusBuy;
    bonusBuy = 0;
    emit('spin', { game: 'slots', net: stake * multiple - (free ? 0 : stake), staked: free ? 0 : stake, multiple, free });
  },
  onOpen: () => setAllIn(false),
  onClose: () => {},
}));
// 💥 what's riding on the game you're at, between taking your bet and settling it: if somebody knocks
// you off your stool mid-hand (brawl.js), knockedOut() gives it back
const stake = {};
const atStake = (game) => {
  const ride = wager(game);
  // (loose: nothing to do with the bet, a tip or a fiver from Grandma. Yours, or gone, there and then)
  return (delta, loose = false) => {
    if (loose) return void ((balance += delta), render());
    stake[game] = Math.max(0, (stake[game] || 0) - delta);
    ride(delta);
  };
};
// ---------- 🃏 BLACKJACK, with a very smug dealer ----------
blackjack = createBlackjack({
  sound,
  toast,
  getBalance: () => balance,
  adjust: atStake('blackjack'),
  onOpen: () => {},
  onClose: () => {},
  booze,
  highLimit: () => goals.perk('highlimit'),
  online: () => online, // 👯 in a room, the room's server deals (online.js onBj → sync)
  // 🤖 your room's regulars, out on the floor (Big Tony at the wheel isn't at this table as well)
  regulars: () => (online ? online.others().filter(isRegular).map((o) => o.name) : []),
  // 🚨 counted out: the pit boss walks you back to roulette himself (the rope's up behind you: travelBlocked)
  escorted: () => {
    if (here()?.id !== 'blackjack') return;
    const w = wingById('blackjack');
    if (w) w.told = performance.now() + 12000; // (you've just been told: the rope keeps quiet as you're walked past it)
    standUp();
    setTimeout(() => walkTo('roulette', true), 300); // (once you're off the stool and your legs are yours)
  },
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
  adjust: atStake('rodeo'),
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
window.casino.rodeo.next = (how) => rodeo.next(how); // 🧪 'tilt' or 'throw': how the bull gets you
// ---------- 🍺 BEER PONG VS DAVE, in the bar's back room (🍾 Drinks → 🍺 Bar games) ----------
pong = createPong({
  sound,
  toast,
  store,
  booze,
  getBalance: () => balance,
  adjust: atStake('pong'),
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
  toast('🍺 Dave racked up in the back room. Through the yellow archway, past the bar behind you.');
}
(window.casino ??= {}).pong = openPong;
window.casino.pong.next = (how) => pong.next(how); // 🧪 'bounce': your next throw does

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
  take: (amount, to) => takeChips(amount, to) && ((riding.show = amount), true), // (your buy-in: in play till the credits)
  give: (amount, from) => ((riding.show = (riding.show || 0) - amount), giveChips(amount, from)),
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
  adjust: wager('derby'),
  // (only if it's ever a screen of its own, outside the casino: the casino waits behind it)
  onOpen: () => {
    setAllIn(false);
    wheel.pause();
  },
  onClose: () => wheel.resume(),
  onRace: ({ net, staked, multiple }) => {
    levels.bet(net > 0 ? 'win' : net < 0 ? 'loss' : 'push', staked, multiple);
    emit('spin', { game: 'derby', net, staked, multiple });
    if (balance < 1) emit('broke');
  },
});
// out through the east wall to the parking lot (the 🐐 Goat app sends you, your goat with you)
function openDerby(opts) {
  phone.close();
  if (here()?.id === 'derby') return derby.want(opts);
  if (blackjack.busy() || rodeo.busy() || pong.busy() || slots.busy() || show.isOpen() || heist?.isOpen()) return toast('Finish what you started first. The goats will wait. (They will not. They are goats.)');
  const why = travelBlocked('derby');
  if (why) return toast(why);
  derby.want(opts);
  walkTo('derby');
}
(window.casino ??= {}).derby = () => openDerby({ enterGoat: true });
Object.defineProperties(window.casino.derby, Object.getOwnPropertyDescriptors(derby.test)); // 🧪 .field, .odds, .race, .lead()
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
    id === 'blackjack' && blackjack.banned() ? `🚨 The pit boss is watching the door. No blackjack for ${blackjack.banned()}s.` :
    ['blackjack', 'rodeo', 'pong', 'derby', 'arcade'].includes(id) && spinning ? 'Hold on, the ball is still rolling! 🎡' :
    ['blackjack', 'rodeo', 'pong', 'derby', 'arcade'].includes(id) && bets.size ? 'Take your chips off the roulette table first. 🃏' :
    ''
  );
}
// Pick a place on the map and the phone drops away while you walk there (any key takes over).
function travelTo(id) {
  phone.close();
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
  canStart: () => !spinning && !fxActive() && !document.querySelector('dialog[open]') && !slots.busy() && !blackjack.busy() && !rodeo.busy() && !pong.busy() && !arcade?.busy() && !derby.busy() && !show.isOpen(),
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
  board: led,
  store,
  sound,
  toast,
  booze,
  dave,
  gf,
  wallet,
  levels,
  phone: () => phone,
  getBalance: () => balance,
  // the circuit breaker waits: never mid-spin, mid-hand, over YOU DIED or with ALL IN armed
  canHalt: () => !spinning && !allIn && !fxActive() && !slots.busy() && !blackjack.busy() && !rodeo.busy() && !pong.busy() && !arcade?.busy() && !derby.busy() && !heist.isOpen() && !show.isOpen(),
});

// ---------- 🃏 power-ups: three cards at every level up, keep one ----------
// They wait for the ball, the hand, the ride, the phone: whatever you're in the middle of
const handsFree = () => {
  const w = here();
  return (
    !spinning && !ballOut && !allIn && !fxActive() && !slots.busy() && !slots.asking() && !blackjack.busy() && !rodeo.busy() && !pong.busy() && !arcade?.busy() && !derby.busy() && !heist.isOpen() && !show.isOpen() &&
    !(w && ((gameOn(w) && !slots.pausing()) || w.forceSeat?.())) && !wheel.fp.blocked() && !wheel.fp.routeLock &&
    !['vip-party-on', 'ad-on', 'in-derby', 'in-heist', 'in-show', 'dreaming'].some((c) => document.body.classList.contains(c))
  );
};
powerups.setShow(createShow({ sound, music, fp: wheel.fp }));
powerups.startPowerups({
  store,
  levels,
  sound,
  toast,
  fp: wheel.fp,
  stay: handsFree,
  // (and not over somebody's question, the drinks menu, or while you're being walked somewhere)
  free: () => handsFree() && !wheel.fp.route && !vip?.isOpen() && !brawl?.armed() && !document.body.classList.contains('people-asking'),
  opened: () => (view.third = false),
  trophyUp: flair.trophyUp, // (one or the other in front of you, never both)
}); // casino.powerups.list(), .level(12), .draw(), .state()
startCardFx({ sound }); // ✨ and when one does its job, you see it: .acted(), .showOff('rebate', 50)
// 🃏🏨 …and the ones that work out in the casino: casino.worldcards(), casino.wild(60), casino.cookie()
cardsOut.startWorldCards({ store, sound, toast, booze, board: led, free: handsFree });
const entourage = inWorld() ? startEntourage({ route: floorRoute }) : null; // 😎 casino.entourage.list()
const cardWall = inWorld() ? startCardWall({ sound, trophies: goals.trophies }) : null; // 🖼️ casino.collection.state(), .show('shoes')
window.casino.entourage = entourage;
window.casino.collection = cardWall;
powerups.onPick(({ card }) => {
  if (card.id === 'midas') later(() => table.regild());
  later(refreshApps); // (📱 Goals has your deck in it)
});
if (powerups.has('midas')) later(() => table.regild());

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
  board: led,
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
    drunk: booze.level(), // 🥴 (they see you reel)
    game: blackjack.shared?.() ?? slots.shared?.() ?? rodeo.shared?.() ?? null, // 🎲 what friends see you playing
  }),
  onRound: sharedRound,
  onTick: renderSpinBtn,
  cellOf: (key) => (Object.hasOwn(cells, key) ? cells[key] : null),
  onGhosts: (list) => table?.setGhosts(list),
  onDerby: (d, id) => derby.sync(d, id),
  onBj: (t, id) => blackjack.sync(t, id), // 🃏 one table, one shoe, everybody's cards
});
// 👯 and everybody else in your room, walking round the casino too (the 🤖 regulars as well, off
// for a stroll now and then: down the aisles, like you)
// (and keeps you off a stool, a cabinet or a bull a friend's already on: wing.takenBy)
const others3d = inWorld() ? startOthers({ others: online.others, colorOf: online.colorOf, myId: online.myId, route: floorRoute }) : null;
// ⛲ the fountain, and the mirror under it: casino.water.stand('n'), .toss(), .on(false), .caustics(false), .reflection(false), .state()
// (after your friends: they've taken their step by the time the mirror looks at them)
const fountain = inWorld()
  ? startFountain({
      fountain: hall.fountain,
      sound,
      toast,
      you: me3d,
      // (a dollar, and never a cent back: it's a wish, not a bet)
      pay: () => {
        if (balance < 1) return false;
        balance -= 1;
        render();
        if (balance < 1 && !bets.size) emit('broke');
        return true;
      },
      onFrame: (fn) => wheel.onFrame(fn),
    })
  : null;
window.casino.water = fountain;

// ---------- 💥 BAR FIGHT: a click (or V) punches whoever's in front of you; a golden gun waits behind a painting ----------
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
  if (id in stake) riding[id] = 0; // (that round's over, and your watch knows it. The reels, the goats and the arcade settle theirs)
  const game = WINGS.find((w) => w.id === id);
  if (game && id !== 'slots' && id !== 'derby' && game.busy()) game.close(); // mid-hand, mid-ride: it's off
  else if (id === 'derby' && game.busy()) standUp(true); // (off the rail: the goats run on, your tickets still count)
  else if (sittingIn()) standUp();
  if (!spinning && bets.size) $('clearBtn').click(); // your chips off the felt, back in your pocket
}
if (inWorld()) {
  brawl = startBrawl({
    store,
    sound,
    toast,
    hall: hall.secrets.secret,
    onDie: knockedOut,
    onGuard: () => online.tell(), // 🛡️ (your friends see your arms go up now, not in half a second)
    knock: (id, kind) => others3d?.knock(id, kind),
    // everybody you could hit: friends in your room, the waiter, the regulars at blackjack, and
    // whoever's walked up to you (Dave, your date, Preston, Marco), and the tailor in the boutique
    people: () => [
      ...(others3d?.targets() ?? []).map((p) => ({ ...p, hit: (kind) => (others3d.knock(p.id, kind), online.hit(p.id, kind)) })),
      ...[waiter.target?.()].filter(Boolean),
      ...(people?.targets() ?? []),
      ...(entourage?.targets() ?? []),
      ...(vip?.people() ?? []),
      ...(blackjack?.people?.() ?? []),
      ...(style?.people() ?? []),
    ],
  });
  on('hit', (h) => (others3d?.swung(h.from), brawl.heard(h)));
  window.casino.brawl = brawl;
}

// ---------- 🕹️ THE ARCADE: two cabinets in a little room by the cage (its wing's in WINGS, up the top) ----------
// chips in and out like the slots room. No round starts while the ball's out (SPEC bug 11)
arcade = createArcade({
  sound,
  toast,
  levels,
  booze,
  dave,
  gf,
  getBalance: () => balance,
  adjust: wager('arcade'),
  rolling: () => (spinning || ballOut ? 'Hold on, the ball is still rolling! 🎡' : ''),
  go: () => travelTo('arcade'),
  blocked: travelBlocked,
});

// ---------- 👗 THE BOUTIQUE: your style is a room (its wing's in WINGS, up the top) ----------
// (after your body: the mirror in there wants it posed)
style = createStyle({ settings, sound, toast, levels, me: () => me3d });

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
    you: () => wheel.fp.pos, // where you are on the floor (the map's you is there too)
    route: routeFor, // the way you'd walk, drawn on the map first
    go: travelTo,
    // the games say why not (a hand on, a ball rolling); the rooms where things happen have a rope
    blocked: (id) => travelBlocked(id) || (wingById(id)?.gate?.() ?? ''),
    look: () => settings.look(),
    daveMet: () => dave.met(),
  }),
  // 🕹️ the arcade's cabinets are on the floor now: the app walks you over to them
  arcade.app,
  bank.app,
  rival.app,
  house.app,
  goat.app,
  createReels({ store, sound, toast, room: () => online?.chat() }),
  createDrinksApp({ booze, tab, vip, phone: () => phone, balance: () => balance, sore: () => document.body.classList.contains('hungover') }),
  drunkdial.app,
  settings.app('settings'),
].forEach((app) => phone.add(app));

// ---------- 📺 watch an ad for $100 (broke players only) ----------
// on a TV on a trolley, wheeled up to your table (ads.js): you're walked back there first
const canWatchAd = () => balance === 0 && !bets.size && !spinning;
if (inWorld()) prepareAds(wheel);
let adWalk = null;
/** The sponsors' man wheels it over (from the board by the wheel, or the 🏦 Bank app). */
function startAd() {
  if (!canWatchAd()) return toast('Ads are only for the truly broke. Come back at $0.');
  if (adOn() || adWalk) return;
  if (heldBy()) return toast('📺 Get up from the game first (F). The ad is by the roulette table.');
  setAllIn(false);
  const you = wheel.fp;
  if (here() || you.pos.distanceTo(you.home.pos) > 3) {
    toast('📺 A man from Sponsorship waves you back to your table. Your ad is ready.');
    walkTo('roulette', true);
    adWalk = setInterval(() => {
      if (you.route) return;
      clearInterval(adWalk);
      adWalk = null;
      if (canWatchAd() && !here()) playAd();
    }, 200);
  } else playAd();
}
function playAd() {
  watchAd({
    sound,
    music,
    wheel,
    you: wheel.fp,
    toast,
    onReward: (from, amount) => {
      balance += amount;
      pieces(amount, 8).forEach((p, i) =>
        fly(from, rackPoint(p.denom), p.denom, { delay: i * 80, onLand: () => { addBank(p.value); sound.chip(); } })
      );
      render();
      toast(`+${money(amount)} from our totally real sponsors 📺`);
    },
  });
}
(window.casino ??= {}).ad = () => (balance === 0 && !bets.size ? (startAd(), 'rolling in') : 'Ads are only for the truly broke: casino.broke() first');
window.casino.broke = () => {
  if (spinning) return 'wait for the ball';
  for (const k of [...bets.keys()]) removeBet(k);
  balance = 0;
  render();
  emit('broke');
  return 'broke. 📺 casino.ad()';
};

render();
askHall(); // (and whoever's moved into the hall since: the table's buttons, the waiter, the regulars)
// 🎰 Tell the loading screen (js/loader.js) the casino's ready, once the first frame is on screen and
// every room off the hall is built behind the curtain, its shaders compiled (walking into a room the
// first time used to freeze you for a second or two). The curtain waits for it, up to a point: a new
// player's browser has no shaders saved yet, so by CURTAIN it lifts anyway (once the hall you're
// stood in has had its look round: CURTAIN_HARD at the latest, or as soon after that as its furniture's
// in), nothing more's started, and each room that wasn't done is done as you come up to it (a room's
// not drawn till it's ready). The events
// get their scenes made ahead of time too (the venues keep the ones they can use; the hotel's is a
// rehearsal, so the real one finds its shaders ready).
const stage = () => document.createElement('div');
const SAMPLE_BILL = [
  { kind: 'title', text: 'CLUB JACKPOT' },
  { kind: 'center', text: 'TABLE 7 · SEAT YOU' },
  { kind: 'sep' },
  { kind: 'row', text: '🍾 Champagne tower', value: '$99,999' },
  { kind: 'sep' },
  { kind: 'total', text: 'TOTAL', value: '$99,999' },
  { kind: 'small', text: 'THANK YOU, COME AGAIN' },
  { kind: 'barcode' },
];
const EVENTS = [
  ['kitchen', () => new DishScene(stage(), { receipt: { rows: SAMPLE_BILL } })], // (the till and the sink: the whole kitchen)
  // (both build the rest of themselves a slice at a time, heist3d.js Primer: here it's all built now,
  // so it's all warmed. The lasers aren't up till Dave's plan is, but a hidden pair waits in the corridor)
  ['heist', () => {
    const h = new HeistScene(stage(), settings.look(), { grandma: true, marco: true, date: true });
    h.finishJobs();
    return h;
  }],
  ['studio', () => {
    const s = new Studio(stage(), settings.look()); // the show's own (the set's for between shows)
    s.finishJobs();
    return s;
  }],
  // (the fanciest room, with the paper and the spouse in it: every kind of thing the morning has)
  ['hotel', () =>
    new HangoverScene(stage(), {
      texts: [],
      headlines: ['LOCAL GENIUS BETS IT ALL ON RED', 'It was black', 'Dave: "no comment"'],
      hotel: 'tiger',
      spouse: { look: settings.look() },
    })],
];
const CURTAIN = 8000; // ms after the page started loading: the curtain lifts by then whatever's left
const CURTAIN_HARD = 8800; // …bar the hall's own look round, which gets till this (and its furniture, which it waits for)
requestAnimationFrame(() => {
  dispatchEvent(new Event('sjr:building')); // (the curtain knows we're alive and waits)
  prebuild({
    rehearse: EVENTS,
    first: { 'hall furniture': furnished }, // (the chandeliers, the slot cabinets, the stools: furniture3d.js)
    // (the photographed carpet, wood and stone, and the light: decor3d.js)
    light: (ms) => dressed(wheel.renderer, wheel.scene.environment, ms),
    also: {
      'a few drinks': () => drunk3d?.warm(), // (seeing double: its shader, so the first drink never freezes)
      'cards and signs': () => readyPaper(), // (whatever the casino has to tell you: paper3d.js)
      'floor map': () => router.prepare(), // (the walks round the floor: was left for an idle moment)
      'fountain': () => fountain?.warm(), // (its reflections, drawn once: water3d.js)
      'level-up show': () => powerups.warmUp(), // (its cards, its lights and every bit of confetti)
    },
    until: Math.max(CURTAIN, performance.now() + 300), // (a slow start still gets a moment)
    hard: Math.max(CURTAIN_HARD, performance.now() + 1000),
    progress: (f) => dispatchEvent(new CustomEvent('sjr:progress', { detail: f })),
  })
    .catch((e) => console.warn('prebuild', e))
    .then(() => {
      dispatchEvent(new Event('sjr:ready'));
      powerups.warmUp(); // (if there wasn't time for it: a bit at a time from here, well before you level up)
    });
});
