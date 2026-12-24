// 🃏🏨 THE CARDS OUT IN THE CASINO: the power-ups that work away from the games. The bar, the VIP booth,
// the dream, Dave and Grandma, your wallet, your shoes, a bar fight, and one very wild hour a day.
//
// Everybody asks in here what their card's worth to them (it's powerups.js underneath, always), so the
// bar doesn't need to know what a card is. With no card every one of these says what it always was.
//
//   waterPrice()   $5, or nothing         punches()   how many it takes to drop you
//   cageRate()     $10 in chips for $1    pace()      how fast your feet are
//
// And startWorldCards() is the rest of it: what your cards look like when they're on all the time. Light
// under your shoes, a storm over the hall while it's wild, and a word when the whisky starts paying.
// (The three who follow you round: entourage3d.js. The frames on the wall: cardwall3d.js.)

import * as THREE from 'three';
import * as powerups from './powerups.js';
import { acted } from './cardfx3d.js';
import { frameHooks, here, world } from './world.js';
import { addProp, later, warm } from './props3d.js';
import { HALL } from './floorplan.js';
import { TABLE_Y } from './layout.js';
import { GROOVE } from './groove.js';
import { createWildClock } from './wild-math.js';
import { POOLS, pools, readyFloor, stamp } from './floorlights3d.js';
import { createStorm } from './storm3d.js';
import { geometry, looks, metal } from './powerups3d.js';
import { makeProp } from './powerprops.js';

const { fx, has } = powerups;
const calm = () => document.body.classList.contains('reduce-motion');

// ---------- 🍺 the bar ----------
export const waterPrice = () => fx('water')?.price ?? 5;
/** How much a glass takes off you. */
export const waterWorks = () => 2 * (fx('water')?.times ?? 1);
/** How many drinks past the last one you can take, and still be on your feet. */
export const spareDrinks = () => fx('liver')?.drinks ?? 0;
/** +XP on everything: ⭐, and 🥃 while you're Tipsy or Buzzed (booze: booze.js). */
export function xpMore(booze) {
  const { xp = 0 } = fx('learner') ?? {};
  const nip = fx('courage');
  return xp + (nip && brave(booze) ? nip.xp : 0);
}
const brave = (booze) => booze.level() === 1 || booze.level() === 2;

// ---------- 💵 money ----------
export const pocketMore = () => fx('pockets')?.more ?? 0;
export const cageRate = () => fx('rate')?.chips ?? 10;
/** What CabCab multiplies the fare by. */
export const surge = (usual) => fx('cab')?.surge ?? usual;

// ---------- 🥊 a bar fight ----------
export const punches = (usual) => fx('chin')?.punches ?? usual;
/** The Persuader: { bullets, back (ms) }. */
export const gunRules = (bullets, back) => ({ bullets: fx('reload')?.shots ?? bullets, back: back * (fx('reload')?.wait ?? 1) });

// ---------- 👟 your feet, 🪩 the party, 🌪️ the hour ----------
export const pace = () => fx('shoes')?.speed ?? 1;
/** How many times as long a bottle party goes on. */
export const partyTime = () => fx('party')?.times ?? 1;
let wild = null; // its clock (wild-math.js), once there's a casino
/** How often things happen: 1, or twice that for an hour a day. */
export const often = () => (wild?.on() ? fx('wildnight')?.times ?? 1 : 1);

let beatAt = -9; // when the band last told us the beat
/** The party's on, and this is the beat (vip.js, every frame of it): the hall joins in, if you've the card. */
export function dance(beat) {
  if (!has('party')) return;
  GROOVE.uBeat.value = beat;
  beatAt = performance.now();
}

let S = null; // what startWorldCards() was given
let treat = null; // 🍪
/** Grandma's been: there's one on the edge of the table for you. */
export function cookie() {
  if (!S || !has('cookies')) return;
  later(() => {
    treat ??= bake();
    treat.serve();
  });
}

/**
 * From main.js, once the deck's there and the hall's up.
 * @param free()  nothing's got hold of you (the wild hour waits for a good moment)
 * @param board   the LED board at the wheel (props3d.js)
 */
export function startWorldCards({ store, sound, toast, booze, board, free = () => true }) {
  const W = world();
  if (!W) return;
  S = { W, sound };
  W.fp.pace = pace;
  wild = createWildClock({ saved: store.get('fr.wildnight', null), save: (s) => store.set('fr.wildnight', s), start: () => powerups.once('wildnight') });

  // built while nobody's looking, and only what you've a card for
  let storm = null;
  let asked = false;
  const get = {
    shoes: () => later(readyFloor),
    party: () => later(readyFloor),
    wildnight: () => asked || ((asked = true), later(() => (storm = createStorm({ sound })))),
  };
  for (const id of Object.keys(get)) if (has(id)) get[id]();
  powerups.onPick(({ card }) => get[card.id]?.());

  // ---------- 👟 ----------
  const COLORS = ['#38d6ff', '#7a5cff', '#ff4fc3', '#ffb52e', '#4dff9a', '#ff5a4d'];
  const TUNE = [523, 587, 659, 784, 880, 1047, 880, 784, 659, 587];
  let foot = null;
  let steps = 0;
  function shoes() {
    const { fp } = W;
    const n = Math.floor(fp.bob / Math.PI);
    if (n === foot) return;
    const first = foot == null;
    foot = n;
    const speed = Math.hypot(fp.vel.x, fp.vel.z);
    if (first || speed < 6) return;
    if (!has('shoes')) return;
    readyFloor();
    const [dx, dz] = [fp.vel.x / speed, fp.vel.z / speed];
    const side = n % 2 ? 1 : -1;
    const color = COLORS[steps % COLORS.length];
    const still = calm();
    stamp(fp.pos.x - dz * side * 1.25 + dx * 1.2, fp.pos.z + dx * side * 1.25 + dz * 1.2, { turn: Math.atan2(dz, dx), color, bright: still ? 0.35 : 0.85, secs: still ? 2.2 : 1.5 });
    sound.blip(TUNE[steps++ % TUNE.length], 0.16, 'sine', 0.014);
  }

  // ---------- 🪩 ----------
  let level = 0;
  let told = false;
  const lights = Array.from({ length: POOLS }, (_, i) => ({ x: 0, z: 0, size: 0, color: new THREE.Color(), bright: 0, a: i * 2.4 }));
  function party(dt) {
    const on = performance.now() - beatAt < 400;
    level += ((on ? 1 : 0) - level) * Math.min(1, dt * 1.6);
    if (level < 0.004) {
      if (GROOVE.uGroove.value) (GROOVE.uGroove.value = 0), pools([]);
      level = 0;
      told = false;
      return;
    }
    const still = calm();
    GROOVE.uGroove.value = level * (still ? 0.35 : 1);
    if (on && !told) (told = true), readyFloor(), acted('party', { line: 'The whole hall dances' });
    // coloured pools, wandering over the carpet round wherever you are (in the hall: a room's got its own floor)
    if (here()) return pools([]);
    const beat = GROOVE.uBeat.value;
    const hit = Math.exp(-(beat - Math.floor(beat)) * 3);
    const [cx, cz] = [W.fp.pos.x * 0.75, W.fp.pos.z * 0.75];
    lights.forEach((p, i) => {
      p.a += dt * (still ? 0.08 : 0.3) * (i % 2 ? 1 : -1);
      const r = 22 + (i % 4) * 15;
      p.x = THREE.MathUtils.clamp(cx + Math.cos(p.a) * r * 1.4, HALL.x0 + 10, HALL.x1 - 10);
      p.z = THREE.MathUtils.clamp(cz + Math.sin(p.a * 1.3) * r, HALL.z0 + 10, HALL.z1 - 10);
      p.size = 19 + (i % 3) * 5;
      p.color.setHSL((i * 0.17 + (still ? 0 : Math.floor(beat / 2) * 0.11)) % 1, 1, 0.5);
      p.bright = level * (still ? 0.3 : 0.28 + 0.34 * hit * (i % 2 === Math.floor(beat) % 2 ? 1 : 0.3));
    });
    pools(lights);
  }

  // ---------- 🌪️ ----------
  const until = () => `${Math.max(1, Math.round(wild.left() / 60))} min`;
  function hour(dt) {
    const mine = has('wildnight');
    const news = wild.tick(dt, { has: mine, free: free(), secs: (fx('wildnight')?.lasts ?? 0) / 1000 });
    const on = mine && wild.on();
    if (on && !storm) get.wildnight();
    storm?.tick(dt, on);
    if (news === 'start') {
      storm?.roar();
      acted('wildnight', { line: 'One wild hour. Starting now.' });
      board?.show('wild', { top: 'STORM WARNING', big: 'WILD NIGHT', sub: 'EVERYTHING, TWICE AS OFTEN', color: '#c78bff', bg: '#12061c' }, 3, 9000);
      board?.say('🌪️ WILD NIGHT · FOR THE NEXT HOUR EVERYTHING HAPPENS TWICE AS OFTEN · MANAGEMENT IS HIDING', 24000, '#c78bff');
      toast('🌪️ WILD NIGHT! For one hour everything in here happens twice as often. Hold on to your hat.');
    } else if (news === 'end') {
      acted('wildnight', { line: "It's blown over. Same time tomorrow?", quiet: true });
      toast('🌤️ The wild hour has blown over. Until tomorrow.');
    }
  }

  // ---------- 🥃 ----------
  let brisk = 1;
  let was = null;
  function whisky(dt) {
    if ((brisk -= dt) > 0) return;
    brisk = 1;
    const on = has('courage') && brave(booze);
    if (on && was === false) acted('courage', { line: `+${Math.round(fx('courage').xp * 100)}% XP till it wears off` });
    was = on;
  }

  frameHooks.push((dt) => {
    shoes();
    party(dt);
    hour(dt);
    whisky(dt);
    treat?.tick(dt);
  });

  // 🧪 casino.wild() starts the hour now, casino.wild(20) one of 20 seconds, casino.wild(0) stops it
  window.casino.wild = (secs = null) => {
    if (!has('wildnight')) return "you haven't got it: casino.powerups.give('wildnight')";
    if (secs != null || !wild.on()) wild.set(secs ?? 3600), secs !== 0 && storm?.roar();
    return wild.on() ? `🌪️ ${until()} left, ×${often()}` : '🌤️ calm';
  };
  // (strike(5): it stays lit for five seconds. at(-110, 25): the storm hangs right there; at() lets it go)
  window.casino.wild.strike = (secs) => (storm ? (storm.strike(secs), '⚡') : 'no storm yet: casino.wild(300)');
  window.casino.wild.at = (x, z) => storm?.at(x, z) ?? 'no storm yet: casino.wild(300)';
  // 🧪 what every card out here is worth right now
  window.casino.worldcards = () => ({ water: waterPrice(), waterWorks: waterWorks(), spareDrinks: spareDrinks(), xpMore: xpMore(booze), pocketMore: pocketMore(), cageRate: cageRate(), surge: surge(4.8), punches: punches(3), gun: gunRules(3, 60), pace: pace(), partyTime: partyTime(), often: often(), wildLeft: Math.round(wild.left()) });
  window.casino.cookie = () => (has('cookies') ? (cookie(), '🍪') : "Grandma doesn't know you like that. (casino.powerups.give('cookies'))");
}

// ---------- 🍪 a real cookie, on the edge of your table ----------
const RAIL_TOP = TABLE_Y + 0.6; // the flat of the padded rail (scenery.js), a cookie wide
const COOKIE = 1.05; // how big she bakes them: this far across, a fifth of it thick
function bake() {
  const { W, sound } = S;
  const g = new THREE.Group();
  const it = new THREE.Mesh(geometry(makeProp('cookie')), metal(looks()));
  it.rotation.x = -Math.PI / 2;
  it.castShadow = false;
  g.add(it);
  // on the leather, to the right of where you rest your hand, this side of the ×2 button
  const home = new THREE.Vector3(5.4, RAIL_TOP + COOKIE * 0.1, 14.85);
  let state = 'none'; // none, there, eating
  let t = 0;
  let bites = 0;
  let ready = false;
  const at = new THREE.Vector3();
  warm(g).then(() => ((ready = true), W.scene.add(g)));
  g.visible = true;
  function crunch() {
    if (!sound.ctx || sound.muted) return;
    const a = sound.ctx;
    for (let i = 0; i < 4; i++) {
      const s = a.createBufferSource();
      s.buffer = sound.noiseBuf();
      const f = a.createBiquadFilter();
      f.type = 'highpass';
      f.frequency.value = 1400 + Math.random() * 1800;
      const v = a.createGain();
      const w = a.currentTime + i * 0.035 + Math.random() * 0.02;
      v.gain.setValueAtTime(0.16 * (1 - i * 0.18), w);
      v.gain.exponentialRampToValueAtTime(0.0001, w + 0.05);
      s.connect(f).connect(v).connect(sound.bus());
      s.start(w, Math.random() * 0.3);
      s.stop(w + 0.06);
    }
  }
  addProp({
    pick(ray) {
      if (state !== 'there' || here()) return null;
      // (the round of it and no more: there's a row of buttons right behind it)
      const { origin: o, direction: d } = ray.ray;
      const distance = d.y < -0.01 ? (g.position.y + COOKIE * 0.1 - o.y) / d.y : -1;
      if (!(distance > 0 && distance < ray.far) || Math.hypot(o.x + d.x * distance - g.position.x, o.z + d.z * distance - g.position.z) > COOKIE * 0.54) return null;
      return { distance, label: "🍪 <b>Grandma's cookie</b> · click to eat it", use: () => ((state = 'eating'), (t = 0), (bites = 0)) };
    },
  });
  return {
    serve() {
      state = 'there';
      t = 0;
    },
    tick(dt) {
      if (!ready) return;
      g.visible = state !== 'none';
      if (state === 'none') return;
      t += dt;
      if (state === 'there') {
        // (she puts it down; it doesn't fall)
        g.position.copy(home);
        g.position.y += Math.max(0, 0.7 - t * 1.6);
        g.quaternion.identity();
        g.scale.setScalar(COOKIE * Math.min(1, t * 5));
        return;
      }
      // up to your mouth, three bites, gone
      const { camera } = W;
      const k = Math.min(1, t / 0.45);
      at.set(0, -0.55, -2.1).applyQuaternion(camera.quaternion).add(camera.position);
      g.position.lerpVectors(home, at, k * k * (3 - 2 * k));
      g.quaternion.copy(camera.quaternion);
      it.rotation.x = -Math.PI / 2 * (1 - k) - 0.35 * k;
      const n = Math.floor((t - 0.45) / 0.42);
      if (n >= bites && t > 0.45) {
        bites = n + 1;
        crunch();
      }
      g.scale.setScalar(COOKIE * Math.max(0.001, 1 - bites * 0.3) * (1 - 0.35 * k));
      if (bites > 3) {
        state = 'none';
        it.rotation.x = -Math.PI / 2;
        sound.blip(196, 0.2, 'sine', 0.06, 0.1);
      }
    },
  };
}
