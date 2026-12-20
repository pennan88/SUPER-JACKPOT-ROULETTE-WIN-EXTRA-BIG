// 📺 WATCH AN AD, GET $100 — only for the truly broke. Totally real sponsors.
// Sponsorship walks you back a couple of steps from your table (your feet are sponsored) and wheels
// a TV on an AV trolley in, right in front of you, and plays it. Skip and CLAIM are buttons on the
// screen: aim and click. Walking off isn't an option. Then the trolley squeaks off down the aisle
// and you get your feet back.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { addProp, later, warm, showsNew } from './props3d.js';

const pick = (arr) => arr[(Math.random() * arr.length) | 0];

const ADS = [
  {
    brand: 'HOT SINGLES 🎲',
    hero: '🎲',
    move: 'bounce',
    title: 'Hot singles in your area!',
    body: "They're dice. Single dice. Very close to you. Some of them are loaded.",
    cta: 'ROLL NOW',
    bg: ['#ff2d8a', '#7b2dff'],
  },
  {
    brand: 'WAITER ACADEMY™',
    hero: '🤵',
    move: 'walk',
    title: 'Learn to walk past tables. Professionally.',
    body: '100% of our graduates have never stopped at a table. Enrol today, never serve tomorrow.',
    cta: 'ENROL NOW',
    bg: ['#111111', '#3a3a3a'],
  },
  {
    brand: "GRANDMA'S COOKIES",
    hero: '🍪',
    move: 'spin',
    title: 'Grandma is worried about you.',
    body: 'Have a cookie. Call her. She saw your balance and she is not mad, just disappointed.',
    cta: 'CALL GRANDMA',
    bg: ['#f7b267', '#f25c54'],
  },
  {
    brand: 'WHEEL NFT CLUB',
    hero: '🖼️',
    move: 'bounce',
    title: 'Own a JPEG of a roulette wheel!',
    body: 'Only 0.5 ETH. It does not spin. It will spin in your heart. Right-click-save is theft (probably).',
    cta: 'MINT NOW',
    bg: ['#00d4a0', '#0066ff'],
  },
  {
    brand: 'DOWNLOADMOREMONEY.biz',
    hero: '💾',
    move: 'spin',
    title: 'Tired of being broke? DOWNLOAD MORE MONEY!',
    body: '100% legit.* Works on all devices.** Your bank will hate this one weird trick.***',
    fine: '*not legit **not a thing ***your bank is fine',
    cta: 'DOWNLOAD $$$',
    bg: ['#22c55e', '#065f46'],
  },
  {
    brand: 'FAKE MONEY INSURANCE CO.',
    hero: '🛡️',
    move: 'bounce',
    title: 'Protect your fake money with fake insurance.',
    body: 'Premiums from $0.00 (fake). Claims paid out in thoughts and prayers.',
    cta: 'GET A QUOTE',
    bg: ['#2563eb', '#1e1b4b'],
  },
  {
    brand: 'LUCKY SOCKS',
    hero: '🧦',
    move: 'spin',
    title: 'Scientifically* proven to land on red.',
    body: 'Wear them on your hands for double luck. Machine washable. Luck not included.',
    fine: '*not scientifically',
    cta: 'BUY 2 PAIRS',
    bg: ['#ef4444', '#7f1d1d'],
  },
];

const REWARD = 100;
const AD1 = 10_000; // "Ad 1 of 1"
const AD2 = 5_000; // "Ad 2 of 1" (surprise)
const REFUSALS = ['Ha. No.', 'Skipping forfeits your dignity', 'Nice try 😏', 'The sponsors are watching'];

// ---------- 🛒 the trolley (hall units: the carpet's at y = -8, your eyes 14.8 above it) ----------
const FLOOR = -8;
const EYE = 6.8;
const PARK = 6.2; // where the trolley pulls up: this far behind your spot at the table…
const STAND = 13.8; // …and where you watch it from (the screen's about 0.75 m from your nose)
const SPEED = 28;
const SW = 9; // the screen
const SH = 5.2;
const SCREEN_Y = 12.5; // its middle, above the carpet (a little under your eyes)
const TW = 640; // its canvas
const TH = 368;

function buildTrolley() {
  const g = new THREE.Group();
  const parts = [];
  for (const y of [2.4, 6.6]) parts.push(new THREE.BoxGeometry(6, 0.4, 3.2).translate(0, y, 0));
  for (const x of [-2.8, 2.8]) {
    for (const z of [-1.4, 1.4]) {
      parts.push(new THREE.CylinderGeometry(0.16, 0.16, 6, 8).translate(x, 3.9, z));
      parts.push(new THREE.CylinderGeometry(0.5, 0.5, 0.35, 12).rotateZ(Math.PI / 2).translate(x, 0.5, z)); // casters
    }
  }
  parts.push(new THREE.BoxGeometry(0.5, SCREEN_Y - 6.8, 0.5).translate(0, 6.8 + (SCREEN_Y - 6.8) / 2 - 1, -0.6)); // the mount
  parts.push(new THREE.BoxGeometry(SW + 0.5, SH + 0.5, 0.45).translate(0, SCREEN_Y, -0.3)); // the bezel
  parts.push(new THREE.BoxGeometry(3.4, 1.6, 2).translate(-1, 3.5, 0)); // a DVD player nobody's used since 2009
  const body = new THREE.Mesh(mergeGeometries(parts), new THREE.MeshStandardMaterial({ color: 0x1b1d24, metalness: 0.3, roughness: 0.55 }));
  // (no shadow: its shadow shader would be one more thing compiled on the frame it rolls in)
  g.add(body);

  const c = document.createElement('canvas');
  c.width = TW;
  c.height = TH;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(SW, SH), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
  screen.position.set(0, SCREEN_Y, -0.06);
  g.add(screen);

  // 🎊 confetti out of the screen at the end (one draw, however much of it there is)
  const N = 160;
  const col = new Float32Array(N * 3);
  const C = [0xffd84d, 0xff4d6d, 0x4dd2ff, 0x7dff6a, 0xc77dff, 0xffffff, 0xff9f1c].map((h) => new THREE.Color(h));
  for (let i = 0; i < N; i++) C[i % C.length].toArray(col, i * 3);
  const cg = new THREE.BufferGeometry();
  cg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
  cg.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const confetti = new THREE.Points(cg, new THREE.PointsMaterial({ size: 0.32, vertexColors: true, toneMapped: false }));
  confetti.frustumCulled = false;
  confetti.visible = false;
  g.add(confetti);

  g.visible = false;
  return { g, screen, tex, x: c.getContext('2d'), confetti, vel: Array.from({ length: N }, () => new THREE.Vector3()) };
}

// built (and its shaders compiled) before anyone's broke: the first ad doesn't freeze anything
let tv = null;
let cur = null; // the ad that's on
let hooked = false;
function hookUp(wheel) {
  if (hooked) return;
  hooked = true;
  wheel.onFrame((dt) => cur?.tick(dt));
}
/** Get the trolley ready in the background (main.js, once the casino's up). */
export function prepareAds(wheel) {
  hookUp(wheel);
  later(() => {
    if (tv) return;
    tv = buildTrolley();
    warm(tv.g).then(() => !tv.g.parent && wheel.scene.add(tv.g));
  });
}

// ---------- 🖌️ the screen ----------
function wrap(x, text, maxW) {
  const lines = [];
  let line = '';
  for (const w of text.split(' ')) {
    const t = line ? line + ' ' + w : w;
    if (x.measureText(t).width > maxW && line) {
      lines.push(line);
      line = w;
    } else line = t;
  }
  if (line) lines.push(line);
  return lines;
}
const SKIP = { x: 462, y: 292, w: 164, h: 44 }; // the buttons, in canvas pixels
const CLAIM = { x: TW / 2 - 150, y: 214, w: 300, h: 70 };
const inside = (r, px, py) => px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h;
const FONT = 'Inter, system-ui, sans-serif';
const EMOJI = '"Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif';

function paint(s, now) {
  const { x } = tv;
  const e = s.t0 ? now - s.t0 : 0;
  const ad = s.ad;
  const grd = x.createLinearGradient(0, 0, TW, TH);
  grd.addColorStop(0, ad.bg[0]);
  grd.addColorStop(1, ad.bg[1]);
  x.fillStyle = grd;
  x.fillRect(0, 0, TW, TH);
  x.textBaseline = 'middle';

  // along the top: AD 1 of 1 · your $100 in 12s
  x.fillStyle = 'rgba(0,0,0,0.55)';
  x.fillRect(0, 0, TW, 40);
  x.fillStyle = '#ffd23f';
  x.beginPath();
  x.roundRect(10, 8, 42, 24, 5);
  x.fill();
  x.fillStyle = '#111';
  x.font = `900 16px ${FONT}`;
  x.textAlign = 'center';
  x.fillText('AD', 31, 21);
  x.textAlign = 'left';
  x.font = `700 17px ${FONT}`;
  x.fillStyle = s.twist ? '#ff6b6b' : '#fff';
  x.fillText(s.twist ? '2 of 1' : '1 of 1', 62, 21);
  x.fillStyle = '#fff';
  x.fillText(`· Your $${REWARD} in ${Math.max(0, Math.ceil((s.total - e) / 1000))}s`, 118, 21);
  x.textAlign = 'right';
  x.fillStyle = Math.sin(now / 160) > 0 ? '#ff3040' : '#701018';
  x.fillText('● SPONSORED', TW - 12, 21);

  // the ad
  x.fillStyle = 'rgba(255,255,255,0.94)';
  x.beginPath();
  x.roundRect(22, 50, TW - 44, s.done ? 128 : 232, 18);
  x.fill();
  x.textAlign = 'center';
  x.fillStyle = '#666';
  x.font = `900 14px ${FONT}`;
  x.fillText(ad.brand.split('').join(' '), TW / 2, 66);
  // the hero: bouncing, spinning or walking, like it's 2004
  const k = (now % 100000) / 1000;
  x.save();
  x.translate(110 + (ad.move === 'walk' ? Math.sin(k * 1.7) * 30 : 0), (s.done ? 118 : 150) - (ad.move === 'bounce' ? Math.abs(Math.sin(k * 6)) * 18 : 0));
  if (ad.move === 'spin') x.rotate(k * 2.6);
  x.font = `${s.done ? 64 : 86}px ${EMOJI}`;
  x.fillText(ad.hero, 0, 4);
  x.restore();
  // NEW!
  x.save();
  x.translate(TW - 74, 84);
  x.rotate(0.25);
  const pop = 1 + Math.sin(k * 8) * 0.08;
  x.scale(pop, pop);
  x.fillStyle = '#ff2d2d';
  x.beginPath();
  x.arc(0, 0, 32, 0, Math.PI * 2);
  x.fill();
  x.fillStyle = '#fff';
  x.font = `900 18px ${FONT}`;
  x.fillText('NEW!', 0, 1);
  x.restore();
  x.fillStyle = '#111';
  x.textAlign = 'left';
  x.font = '900 25px Georgia, serif';
  let y = 98;
  for (const l of wrap(x, ad.title, TW - 290).slice(0, 2)) {
    x.fillText(l, 186, y);
    y += 29;
  }
  if (!s.done) {
    x.font = `17px ${FONT}`;
    x.fillStyle = '#333';
    y += 4;
    for (const l of wrap(x, ad.body, TW - 236).slice(0, 3)) {
      x.fillText(l, 186, y);
      y += 21;
    }
    x.fillStyle = '#111';
    x.beginPath();
    x.roundRect(186, 228, 300, 36, 18);
    x.fill();
    x.fillStyle = '#ffd23f';
    x.font = `900 15px ${FONT}`;
    x.textAlign = 'center';
    x.fillText(`${ad.cta} ☎ 1-800-NOT-REAL`, 336, 246);
    if (ad.fine) {
      x.fillStyle = '#888';
      x.font = `11px ${FONT}`;
      x.fillText(ad.fine, TW / 2, 272);
    }
    // the skip button: counts down, then refuses
    const ready = s.ready;
    x.fillStyle = ready ? (s.aim === 'skip' ? '#ffd23f' : '#fff') : 'rgba(0,0,0,0.7)';
    x.beginPath();
    x.roundRect(SKIP.x, SKIP.y, SKIP.w, SKIP.h, 8);
    x.fill();
    x.strokeStyle = 'rgba(255,255,255,0.6)';
    x.lineWidth = 2;
    x.stroke();
    x.fillStyle = ready ? '#111' : '#fff';
    x.font = `700 ${s.skipText.length > 16 ? 12 : 16}px ${FONT}`;
    x.fillText(s.skipText, SKIP.x + SKIP.w / 2, SKIP.y + SKIP.h / 2 + 1);
  } else {
    // payday
    x.fillStyle = '#fff';
    x.textAlign = 'center';
    x.font = `800 22px ${FONT}`;
    x.fillText('Thank you for your attention!', TW / 2, 196);
    x.fillStyle = s.aim === 'claim' ? '#7dff6a' : '#22c55e';
    x.beginPath();
    x.roundRect(CLAIM.x, CLAIM.y, CLAIM.w, CLAIM.h, 20);
    x.fill();
    x.lineWidth = 4;
    x.strokeStyle = '#fff';
    x.stroke();
    x.fillStyle = '#062a12';
    x.font = `900 32px ${FONT}`;
    x.fillText(`💵 CLAIM $${REWARD}`, TW / 2, CLAIM.y + CLAIM.h / 2 + 2);
    x.fillStyle = 'rgba(255,255,255,0.85)';
    x.font = `600 14px ${FONT}`;
    x.fillText('(aim at it and click)', TW / 2, CLAIM.y + CLAIM.h + 20);
  }
  // the progress bar
  x.fillStyle = 'rgba(0,0,0,0.45)';
  x.fillRect(0, TH - 8, TW, 8);
  x.fillStyle = '#ffd23f';
  x.fillRect(0, TH - 8, TW * Math.min(1, e / s.total), 8);
  tv.tex.needsUpdate = true;
}

/** An ad's on (or its trolley's still rolling off). */
export const adOn = () => !!cur;

/**
 * Wheel it in and play it. You're at your spot at the roulette table (main.js walks you there).
 * @param you        the first-person controller (the sponsors turn your head to the screen)
 * @param onReward(from, amount)  from: where the chips fly out of (the screen: a point in the hall)
 */
export function watchAd({ sound, music, wheel, you, toast, onReward }) {
  if (cur) return;
  hookUp(wheel);
  tv ??= buildTrolley();
  if (!tv.g.parent) wheel.scene.add(tv.g);
  const first = pick(ADS);
  const second = pick(ADS.filter((a) => a !== first));
  const total = AD1 + AD2;
  const s = { ad: first, t0: 0, total, twist: false, ready: false, n: 5, skipText: 'Skip ad in 5', done: false, paid: false, aim: null, phase: 'in', t: 0, confT: 0 };
  document.body.classList.add('ad-on'); // keeps the waiter, Dave and the PA away for a bit
  music?.duck(0.15, total / 1000 + 4);
  toast('📺 Sponsorship walks you back from the table and wheels your ad over. Please enjoy it. You have no choice.');
  for (let i = 0; i < 6; i++) sound.blip(2400 + (i % 2) * 300, 0.04, 'square', 0.02, i * 0.32); // squeak, squeak

  // Where it all goes, from your spot at the table (it faces the wheel): the trolley pulls up a few
  // steps behind it, and you're walked back past it to watch, so it's in front of you, where you're
  // looking already (no head swung round at a bit of the casino you've never looked at: that's a
  // freeze). It comes in from the aisle on your right.
  const home = you.home;
  const back = new THREE.Vector3(Math.sin(home.yaw), 0, Math.cos(home.yaw));
  const right = new THREE.Vector3(Math.cos(home.yaw), 0, -Math.sin(home.yaw));
  const at = (b, r) => new THREE.Vector3(home.pos.x, FLOOR, home.pos.z).addScaledVector(back, b).addScaledVector(right, r);
  const park = at(PARK, 0);
  const from = [at(PARK + 3.3, 46), at(PARK + 2.1, 20)];
  const stand = at(STAND, 0);
  const face = stand.clone();
  const LOOK = Math.atan2(SCREEN_Y - (EYE - FLOOR), STAND - PARK); // (your eyes on the middle of it)

  // The trolley waits round the corner, out of sight (and out of the shadows), till its shaders are
  // compiled. Usually that was done long ago, and off it goes straight away
  let ready = false;
  warm(tv.g, { first: true }).then(() => (ready = true));
  setTimeout(() => (ready = true), 12000); // (whatever happens, the sponsors get their ad)

  const g = tv.g;
  let path = [...from, park];
  let seg = 0;
  let segT = 0;
  g.position.copy(path[0]);
  g.visible = false;
  tv.confetti.visible = false;
  const segLen = (i) => path[i].distanceTo(path[i + 1]);

  // your feet are sponsored: no walking off (your head's still yours; Esc still lets go of the mouse)
  const block = (e) => {
    if (e.code === 'Escape') return;
    e.preventDefault();
    e.stopImmediatePropagation();
  };
  window.addEventListener('keydown', block, true);

  // ---------- the buttons on the screen: aim and click ----------
  const unprop = addProp({
    pick(r) {
      if (s.phase !== 'ad') return null;
      const h = r.intersectObject(tv.screen, false)[0];
      if (!h?.uv) return null;
      const px = h.uv.x * TW;
      const py = (1 - h.uv.y) * TH;
      if (s.done) {
        if (!inside(CLAIM, px, py)) return { distance: h.distance, label: '', use: () => {} };
        s.aim = 'claim';
        return { distance: h.distance, label: `💵 <b>Claim $${REWARD}</b> · click`, use: claim };
      }
      if (inside(SKIP, px, py)) {
        s.aim = 'skip';
        return { distance: h.distance, label: s.ready ? '⏭️ <b>Skip ad</b> · click' : `⏭️ ${s.skipText}`, use: skip };
      }
      return { distance: h.distance, label: `📺 <b>${s.ad.brand}</b> · ad ${s.twist ? '2' : '1'} of 1`, use: () => {} };
    },
  });
  function skip() {
    if (!s.ready) return;
    s.ready = false;
    s.n = 5;
    s.skipText = pick(REFUSALS);
    sound.blip(140, 0.25, 'sawtooth', 0.08);
  }
  function claim() {
    if (!s.done || s.paid) return;
    s.paid = true;
    unprop();
    window.removeEventListener('keydown', block, true);
    document.body.classList.remove('ad-on');
    onReward(tv.screen.getWorldPosition(new THREE.Vector3()), REWARD);
    // off it goes, back the way it came
    s.phase = 'out';
    path = [park, ...from.slice().reverse()];
    seg = 0;
    segT = 0;
  }

  const timers = [];
  function startAd() {
    s.phase = 'ad';
    s.t0 = performance.now();
    sound.cash();
    timers.push(
      setInterval(() => {
        if (s.ready || s.done) return;
        if (--s.n <= 0) {
          s.ready = true;
          s.skipText = 'Skip ad ▸▸';
        } else s.skipText = `Skip ad in ${s.n}`;
      }, 1000),
      // the plot twist
      setTimeout(() => {
        s.twist = true;
        s.ad = second;
        sound.cash();
      }, AD1),
      setTimeout(() => {
        s.done = true;
        sound.win(1);
        burst();
        toast(`📺 Thank you for your attention! Aim at 💵 CLAIM $${REWARD} on the screen and click.`);
      }, total)
    );
  }
  function burst() {
    const p = tv.confetti.geometry.attributes.position;
    for (let i = 0; i < tv.vel.length; i++) {
      p.setXYZ(i, (Math.random() - 0.5) * SW * 0.8, SCREEN_Y + (Math.random() - 0.5) * SH * 0.6, 0.4);
      tv.vel[i].set((Math.random() - 0.5) * 10, 6 + Math.random() * 12, 3 + Math.random() * 9);
    }
    p.needsUpdate = true;
    tv.confetti.visible = true;
    s.confT = 0;
  }

  // ---------- every frame ----------
  let paintT = 0;
  const yawTo = (p) => Math.atan2(face.x - p.x, face.z - p.z);
  // The sponsors move you about: back from the table, your head at the screen, home again after.
  // Only ever as far as bits of the casino you've already seen, though: a room you've never looked
  // at, swung into view, is a freeze (props3d.js showsNew). Short of that, you stay where you are.
  function steer(dt, to, aim) {
    const was = [you.pos.x, you.pos.z, you.yaw, you.pitch];
    const k = Math.min(1, dt * 3.5);
    if (to) {
      you.pos.x += (to.x - you.pos.x) * k;
      you.pos.z += (to.z - you.pos.z) * k;
    }
    if (aim) {
      // (the way your spot faces: the screen's straight ahead once you're back. Never round at it)
      let d = home.yaw - you.yaw;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      you.yaw += d * k;
      you.pitch += (LOOK - you.pitch) * k;
    }
    you.place();
    if (!showsNew(wheel.camera)) return;
    [you.pos.x, you.pos.z, you.yaw, you.pitch] = was;
    you.place();
  }
  const done = () => {
    timers.forEach((id) => (clearTimeout(id), clearInterval(id)));
    cur = null;
  };
  cur = {
    tick(dt) {
      if (!ready) return;
      s.t += dt;
      if (s.phase === 'gone') {
        // your feet back, and back to your spot at the table
        steer(dt, home.pos, false);
        if (Math.hypot(home.pos.x - you.pos.x, home.pos.z - you.pos.z) < 0.05 || s.t > s.goneT + 2) done();
        return;
      }
      g.visible = true; // (only now: nothing on it compiles on the frame it turns up)
      if (s.phase === 'in' || s.phase === 'out') {
        // down the aisle, screen first, a little wobbly (one caster's sticky. there's always one)
        segT += dt * SPEED;
        while (seg < path.length - 1 && segT >= segLen(seg)) segT -= segLen(seg++);
        if (seg >= path.length - 1) {
          g.position.copy(path[path.length - 1]);
          g.rotation.z = 0;
          if (s.phase === 'in') startAd();
          else {
            g.visible = false;
            s.phase = 'gone';
            s.goneT = s.t;
            return;
          }
        } else {
          g.position.lerpVectors(path[seg], path[seg + 1], segT / segLen(seg));
          g.rotation.z = Math.sin(s.t * 23) * 0.012;
        }
        g.rotation.y = yawTo(g.position);
      }
      // a couple of steps back to make room, eyes on where the screen pulls up (and once more as it starts)
      if (s.phase === 'in' || (s.phase === 'ad' && performance.now() - s.t0 < 900)) steer(dt, stand, true);
      // the trolley's off down the aisle: you can start back
      else if (s.phase === 'out' && seg >= 1) steer(dt, home.pos, false);
      // the screen, at 15 frames a second (it's a cheap TV)
      if (s.phase === 'ad' && (paintT -= dt) <= 0) {
        paintT = 1 / 15;
        paint(s, performance.now());
        s.aim = null;
      }
      // 🎊
      if (tv.confetti.visible) {
        s.confT += dt;
        const p = tv.confetti.geometry.attributes.position;
        for (let i = 0; i < tv.vel.length; i++) {
          const v = tv.vel[i];
          v.y -= 18 * dt;
          v.multiplyScalar(1 - dt * 0.8);
          p.setXYZ(i, p.getX(i) + v.x * dt, Math.max(0.1, p.getY(i) + v.y * dt), p.getZ(i) + v.z * dt);
        }
        p.needsUpdate = true;
        if (s.confT > 3.5) tv.confetti.visible = false;
      }
    },
  };
  paint(s, performance.now());
}
