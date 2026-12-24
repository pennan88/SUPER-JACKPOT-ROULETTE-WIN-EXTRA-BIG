// 🎡🃏 What your power-ups do at the roulette table, and what you see of it:
//   🌕 Golden Ball     every 25th spin of yours the ball's solid gold, and it leaves a trail of it
//   🧲 Near Miss       a magnet drops over your number, one pocket from the ball, and pulls half home
//   🟢 Zero Hero       a green 0 climbs out of its pocket and hops off home with half of what you lost
//   🍀 Lucky Rebate    a clover grows out of the felt
//   🪦 Second Chance   your own tombstone comes up through the table, thinks better of it, and pays
//   ⏪ Rewind          after a losing spin there's an hourglass on the felt. Turn it over (click it, or
//                      U): the wheel and the ball really run backwards, and your chips come back
// The sums are powerups-math.js's (rouletteCards(), rewind()); the chips are main.js's. In a room with
// friends the ball lands where it lands for everybody: only your own chips and what you see change.

import * as THREE from 'three';
import { addProp, hitSphere, later, warm } from './props3d.js';
import { here } from './world.js';
import { TABLE_Y } from './layout.js';
import { STEP, DISC_Y, R_REST, TAU } from './ballphysics.js';
import { WHEEL_ORDER } from './wheel.js';
import { propShape } from './cardprops3d.js';
import { acted, spent } from './cardfx3d.js';
import * as powerups from './powerups.js';
import { goldNext, neighbours, rewind, rouletteCards } from './powerups-math.js';

const calm = () => document.body.classList.contains('reduce-motion');
const clamp01 = (t) => Math.min(1, Math.max(0, t));
const spring = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : 1 + 2.7 * Math.pow(t - 1, 3) + 1.7 * Math.pow(t - 1, 2));
const money = (n) => '$' + Math.round(n).toLocaleString('en-US');
const FELT = new THREE.Vector3(0, TABLE_Y, 5.7); // the clear strip between the wheel and the layout
const GLASS = new THREE.Vector3(6.1, TABLE_Y + 0.95, 5.5); // where the hourglass stands
const TRAIL = 90;
const SAYS = {
  rebate: 'Half your stake back',
  nearmiss: 'So close. Half that chip back',
  zerohero: 'Half of what you lost walks home',
  secondchance: 'You died. Have half of it back',
  goldball: 'Solid gold: your profit, twice',
  midas: '5% more, in gold',
};

/**
 * @param cash(amount, from, delay)  that many dollars of chips, from a point in the hall to your rack
 * @param undo({ n, amount, bets })  a spin's been taken back: the chips come home off the felt
 */
export function createRouletteCards({ wheel, sound, cash, undo }) {
  const { scene } = wheel;
  // ---------- 🧸 the things that turn up: one each, one material, made while nobody's looking ----------
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.34, metalness: 0.25 });
  const props = {};
  const NAMES = { nearmiss: 'magnet', zerohero: 'zero', rebate: 'clover', secondchance: 'tombstone', rewind: 'hourglass' };
  function prop(id) {
    if (props[id]) return props[id];
    const m = new THREE.Mesh(propShape(NAMES[id]), mat);
    m.castShadow = true;
    m.visible = false;
    scene.add(m);
    return (props[id] = m);
  }
  // 🌕 the trail: gold dust off the ball, one draw
  const dust = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1, 0), new THREE.MeshBasicMaterial({ color: 0xffc648, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }), TRAIL);
  dust.frustumCulled = false;
  dust.count = 0;
  const motes = [];
  later(() => {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(new THREE.BoxGeometry().setAttribute('color', new THREE.BufferAttribute(new Float32Array(72).fill(1), 3)), mat), dust);
    g.children[0].castShadow = true;
    warm(g).then(() => scene.add(dust));
  });
  const stock = () => {
    for (const id in NAMES) if (powerups.has(id) && !props[id]) later(() => prop(id));
  };
  addEventListener('sjr:ready', stock, { once: true });
  setTimeout(stock, 12000);
  powerups.onPick(stock);

  const plays = []; // { t, secs, step(u, t), end() }
  /** One of them does its bit: grows out of `at`, and step moves it from there. */
  function play(id, secs, delay, step) {
    const m = prop(id);
    for (let i = plays.length - 1; i >= 0; i--) if (plays[i].m === m) plays.splice(i, 1);
    plays.push({ m, t: -delay, secs, step });
  }
  const pocket = (n, y = 0) => {
    const a = WHEEL_ORDER.indexOf(n) * STEP + wheel.phi;
    return new THREE.Vector3(R_REST * Math.cos(a), DISC_Y + y, -R_REST * Math.sin(a));
  };

  // ---------- each one's little scene, and where its chips come from ----------
  const SCENES = {
    rebate(delay) {
      const at = FELT.clone().add(new THREE.Vector3(-2.6, 0, 0));
      play('rebate', 2.6, delay, (m, t, u) => {
        const s = spring(clamp01(t / 0.5)) * (1 - clamp01((u - 0.88) / 0.12));
        m.scale.setScalar(Math.max(0.001, 1.9 * s));
        m.position.copy(at).setY(at.y + 0.95 * s);
        m.rotation.set(0, calm() ? 0 : t * 2.4, 0);
      });
      return at.clone().setY(at.y + 0.9);
    },
    nearmiss(delay, n, bets) {
      const yours = bets.find((b) => b.covers.length === 1 && neighbours(b.covers[0], n))?.covers[0] ?? n;
      play('nearmiss', 2.8, delay, (m, t, u) => {
        // down over your number, tugging at the ball next door; it never quite comes
        const p = pocket(yours);
        const drop = 1 - Math.pow(1 - clamp01(t / 0.45), 3);
        const tug = calm() || t < 0.5 ? 0 : Math.max(0, Math.sin(t * 9)) * 0.12;
        const b = wheel.ball.position;
        m.scale.setScalar(1.35 * (1 - clamp01((u - 0.88) / 0.12)) + 0.001);
        m.position.set(p.x + (b.x - p.x) * tug, 0.95 + (1 - drop) * 2.4 - tug, p.z + (b.z - p.z) * tug);
        m.rotation.set(0, Math.atan2(17 - p.z, -p.x) - Math.PI / 2, calm() ? 0 : Math.sin(t * 22) * 0.05);
      });
      return pocket(yours, 0.6);
    },
    zerohero(delay) {
      const from = pocket(0, 0.5);
      const to = new THREE.Vector3(-5.6, TABLE_Y + 0.75, 12.9);
      play('zerohero', 2.7, delay, (m, t, u) => {
        // out of its pocket, and off home over the felt in five hops
        const k = calm() ? (u < 0.5 ? 0 : 1) : clamp01((t - 0.45) / 1.95);
        const hop = Math.abs(Math.sin(k * Math.PI * 5));
        m.position.lerpVectors(from, to, k);
        m.position.y += hop * 1.1 + 0.35;
        m.scale.set(1.6, 1.6 * (0.82 + hop * 0.24), 1.6).multiplyScalar(spring(clamp01(t / 0.4)) * (1 - clamp01((u - 0.92) / 0.08)) + 0.001);
        m.rotation.set(0, 0, calm() ? 0 : Math.sin(k * Math.PI * 5) * 0.22);
      });
      if (!calm()) for (let i = 0; i < 5; i++) sound.blip(300 + i * 70, 0.09, 'triangle', 0.08, delay + 0.45 + (i + 1) * 0.39);
      return from;
    },
    secondchance(delay) {
      const at = FELT.clone();
      play('secondchance', 3.3, delay, (m, t, u) => {
        const up = clamp01(t / 0.7);
        const shake = calm() || t < 0.7 || t > 1.5 ? 0 : Math.sin(t * 46) * 0.07;
        m.scale.setScalar(2.5);
        m.position.copy(at).setY(at.y - 1.5 + 2.75 * (1 - Math.pow(1 - up, 3)) - 2.9 * Math.pow(clamp01((u - 0.84) / 0.16), 2));
        m.rotation.set(0, 0, shake);
      });
      for (let i = 0; i < 4; i++) sound.blip(74 - i * 5, 0.22, 'sawtooth', 0.06, delay + i * 0.14);
      return at.clone().setY(at.y + 1.4);
    },
    goldball: () => wheel.ball.position.clone(),
    midas: () => FELT.clone(),
  };

  let last = null; // the losing spin you could still take back: { n, lost, already, bets }
  let glassUp = 0; // the hourglass, 0 (not there) … 1
  let turned = 0; // …and turned over (rad)
  let busy = false;

  /** The ball's about to go, and your chips are on this one. */
  function before() {
    last = null;
    if (wheel.golden) wheel.setGolden(false);
    const deck = powerups.deck();
    if (!deck || !goldNext(deck)) return;
    wheel.setGolden(true);
    wheel.flash(1);
    [784, 988, 1175, 1568].forEach((f, i) => sound.blip(f, 0.5, 'sine', 0.09, i * 0.07));
    acted('goldball', { line: 'This ball is solid gold. Win it', from: wheel.ball.position });
  }

  /** It's landed on n. bets: [{ key, covers, pays, amount }], net: how you did. What your cards pay, dollars. */
  function settled(n, bets, net) {
    const deck = powerups.deck();
    if (!deck || !bets.length) return 0;
    const capped = deck.capLeft() <= 0;
    const due = deck.has('rebate') && deck.count('rebate') === deck.fx('rebate').every - 1;
    const { golden, paid } = rouletteCards(deck, n, bets);
    let sum = 0;
    // (YOU DIED gets its say first)
    let delay = net < 0 ? 1.15 : 0.7;
    for (const { id, amount } of paid) {
      sum += amount;
      const at = SCENES[id]?.(delay, n, bets) ?? FELT.clone();
      cash(amount, at, (delay + 0.75) * 1000);
      setTimeout(() => acted(id, { amount, line: SAYS[id], from: at }), delay * 1000 + 250);
      delay += 0.55;
    }
    // (they'd have paid, but that's today's money gone: the card says so)
    if (capped && net < 0) {
      if (due) spent('rebate');
      if (n === 0) spent('zerohero');
      if (bets.some((b) => b.covers.length === 1 && neighbours(b.covers[0], n))) spent('nearmiss');
      if (deck.canOnce('secondchance')) spent('secondchance');
    } else if (capped && net > 0 && golden) spent('goldball');
    if (wheel.golden) setTimeout(() => wheel.setGolden(false), 5200);
    const lost = -net;
    if (lost - sum >= 1 && deck.canOnce('rewind')) {
      if (deck.capLeft() <= 0) spent('rewind');
      else {
        last = { n, lost, already: sum, bets };
        const mine = last;
        setTimeout(() => last === mine && acted('rewind', { line: 'Take it back? The hourglass, or U' }), (delay + 0.5) * 1000);
      }
    }
    return sum;
  }

  /** ⏪ Take it back. */
  async function takeBack() {
    if (!last || busy || wheel.anim) return false;
    const spin = last;
    const amount = rewind(powerups.deck(), spin.lost, spin.already);
    last = null;
    if (!amount) return spent('rewind'), false;
    busy = true;
    turned = 0;
    const secs = calm() ? 1.6 : 3;
    // the tape running back
    for (let i = 0; i < 30; i++) sound.blip(260 + 900 * Math.sin((i / 30) * Math.PI) + (i % 2) * 120, 0.05, 'sawtooth', 0.022, (i / 30) * secs);
    acted('rewind', { amount, line: 'That spin never happened', from: wheel.ball.position });
    undo({ ...spin, amount }); // (yours from this moment, whatever happens to the wheel)
    await wheel.rewind(secs * 1000);
    [1047, 1319, 1568].forEach((f, i) => sound.blip(f, 0.4, 'sine', 0.08, i * 0.08));
    busy = false;
    return true;
  }

  const offer = () => last && Math.min(last.lost - last.already, powerups.capLeft());
  addProp({
    pick(ray) {
      if (!last || busy || glassUp < 0.5) return null;
      const distance = hitSphere(ray, GLASS, 1.1);
      return distance == null ? null : { distance, label: `⏪ <b>Rewind</b> · take that spin back (${money(offer())}) · click, or U`, use: takeBack };
    },
  });
  addEventListener('keydown', (e) => {
    if (e.code !== 'KeyU' || e.repeat || e.ctrlKey || e.metaKey || e.altKey || !last || here() || wheel.fp.blocked()) return;
    if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName) || powerups.isOpen()) return;
    e.preventDefault();
    sound.ensure();
    takeBack();
  });

  const _m = new THREE.Matrix4();
  const _q = new THREE.Quaternion();
  const _s = new THREE.Vector3();
  wheel.onFrame((dt) => {
    for (let i = plays.length - 1; i >= 0; i--) {
      const p = plays[i];
      p.t += dt;
      p.m.visible = p.t >= 0 && p.t < p.secs;
      if (p.t >= p.secs) plays.splice(i, 1);
      else if (p.t >= 0) p.step(p.m, p.t, p.t / p.secs);
    }
    // ⏳
    const want = last || busy ? 1 : 0;
    if (want || glassUp > 0.01) {
      const m = prop('rewind');
      glassUp += (want - glassUp) * Math.min(1, dt * 7);
      if (busy) turned = Math.min(Math.PI, turned + dt * 5);
      m.visible = glassUp > 0.02;
      m.scale.setScalar(2.1 * glassUp);
      m.position.copy(GLASS).setY(TABLE_Y + 0.97 * glassUp + (busy && !calm() ? Math.sin(turned) * 0.7 : 0));
      m.rotation.set(0, calm() || busy ? 0 : Math.sin(performance.now() / 900) * 0.5, turned);
      if (!want && glassUp < 0.02) (m.visible = false), (glassUp = 0), (turned = 0);
    }
    // 🌕
    if (wheel.golden) {
      wheel.glow.intensity = Math.max(wheel.glow.intensity, 11 + Math.sin(performance.now() / 110) * 3);
      if (!calm() && (wheel.anim || Math.random() < 0.3)) for (let i = 0; i < 2 && motes.length < TRAIL; i++) motes.push({ p: wheel.ball.position.clone(), v: new THREE.Vector3().randomDirection().multiplyScalar(0.35).setY(0.3 + Math.random() * 0.5), t: 0, life: 0.5 + Math.random() * 0.6 });
    }
    if (!motes.length && !dust.count) return;
    let n = 0;
    for (let i = motes.length - 1; i >= 0; i--) {
      const b = motes[i];
      b.t += dt;
      if (b.t > b.life) {
        motes.splice(i, 1);
        continue;
      }
      b.p.addScaledVector(b.v, dt);
      dust.setMatrixAt(n++, _m.compose(b.p, _q.setFromAxisAngle(_s.set(0, 1, 0), (b.t * 9) % TAU), _s.setScalar(0.05 * (1 - b.t / b.life))));
    }
    dust.count = n;
    dust.instanceMatrix.needsUpdate = true;
  });

  return { before, settled, takeBack, canTakeBack: () => !!last };
}
