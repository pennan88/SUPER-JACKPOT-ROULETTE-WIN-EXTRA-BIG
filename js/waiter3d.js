// 🍸 The waiter, in the casino for real: a man in a tux with a tray of drinks who comes out of the
// kitchen every 30 seconds, walks the floor past wherever you're standing and goes back in. Same
// waiter as the old 2D one (drinks.js: his lines, his moods, the fake-out stop), now someone you can
// walk up to. Click him to snatch a drink off the tray; sometimes he throws you one on his way past.

import * as THREE from 'three';
import { buildAvatar, disposeAvatar } from './avatar.js';
import { throwDrink, WAITER_TALK } from './drinks.js';
import { knockOver } from './you3d.js';
import { OUCH, say as line } from './brawl-math.js';

const { LINES, CLICK_LINES, SNATCH_LINES, EMPTY_LINES, pickMode } = WAITER_TALK;
const pick = (a) => a[(Math.random() * a.length) | 0];
const S = 3.9; // his size: a head shorter than you
const ARM_UP = 2.5; // his right arm, up under the tray
// how fast each of his moods covers the floor (hall units a second)
const SPEED = { '': 15, sprint: 42, moon: 12, tiptoe: 7, skates: 30, fired: 9 };
const DRINKS = [0x9fdcff, 0xff7a3d, 0xff3d8b]; // martini, tiki, something pink

function buildWaiter() {
  const w = buildAvatar({ skin: '#f1c27d', hair: 'short', hairColor: '#1c120c', facial: 'mustache', face: 'grin', shirt: '#ffffff', top: 'tux', neck: 'bowtie', pants: '#111111', shoes: '#0a0a0a' });
  // the tray, held up on his right hand, and three drinks on it
  const tray = new THREE.Group();
  const metal = new THREE.MeshStandardMaterial({ color: 0xd9dde2, metalness: 0.9, roughness: 0.25 });
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.05, 28), metal);
  tray.add(plate);
  const glass = new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.35, roughness: 0.05 });
  const drinks = DRINKS.map((c, i) => {
    const g = new THREE.Group();
    const a = (i / 3) * Math.PI * 2;
    g.position.set(Math.cos(a) * 0.34, 0.03, Math.sin(a) * 0.34);
    const cup = new THREE.Mesh(i === 0 ? new THREE.ConeGeometry(0.17, 0.2, 16, 1, true) : new THREE.CylinderGeometry(0.1, 0.09, 0.34, 14, 1, true), glass);
    cup.position.y = i === 0 ? 0.32 : 0.17;
    if (i === 0) cup.rotation.x = Math.PI; // a martini glass: point down
    const juice = new THREE.Mesh(i === 0 ? new THREE.ConeGeometry(0.15, 0.16, 16) : new THREE.CylinderGeometry(0.088, 0.08, 0.26, 14), new THREE.MeshStandardMaterial({ color: c, roughness: 0.2, emissive: c, emissiveIntensity: 0.25 }));
    juice.position.y = i === 0 ? 0.33 : 0.14;
    if (i === 0) juice.rotation.x = Math.PI;
    g.add(cup, juice);
    if (i === 0) {
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.2, 6), glass);
      stem.position.y = 0.12;
      g.add(stem);
    }
    tray.add(g);
    return g;
  });
  tray.position.set(0, -1.25, 0);
  tray.rotation.z = -ARM_UP; // level, whatever his arm's doing
  w.armR.g.add(tray);
  // the cardboard box he leaves with, the day the new owner fires him
  const box = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.75, 0.8), new THREE.MeshStandardMaterial({ color: 0xa87a45, roughness: 0.95 }));
  box.position.set(0, 0.55, 0.75);
  box.visible = false;
  w.body.add(box);
  // a white towel over his left arm, for class
  const towel = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.55, 0.3), new THREE.MeshStandardMaterial({ color: 0xf6f6f6, roughness: 1 }));
  towel.position.set(0.05, -0.75, 0.05);
  w.armL.g.add(towel);
  w.root.scale.setScalar(S);
  Object.assign(w, { tray, drinks, box });
  return w;
}

/**
 * @param wheel   the hall (its scene, camera, renderer, per-frame hook, and you: wheel.fp)
 * @param route(from, to)  waypoints across the floor that stay clear of the tables and machines
 * @param door / home  where he comes out of the kitchen ([x, z]) and walks back in
 * @param floor   the hall's floor height; hall: its walls { x0, x1, z0, z1 }
 * The rest as startWaiter in drinks.js.
 */
export function startWaiter3d({ wheel, route, door, floor, hall, canWalk = () => true, onClink, pickDrink, getTarget, onDrink, onBusy = () => false }) {
  const w = buildWaiter();
  w.root.visible = false;
  wheel.scene.add(w.root);
  const FEET = floor + 1.46 * S;
  w.root.position.set(door[0], FEET, door[1]);

  const bubble = document.createElement('div');
  bubble.className = 'w3-bubble';
  document.body.appendChild(bubble);
  let bubbleT = 0;
  const say = (text) => {
    bubble.textContent = text;
    bubble.classList.remove('pop');
    void bubble.offsetWidth;
    bubble.classList.add('pop');
    bubbleT = 3.6;
  };

  let lap = null; // { path, i, speed, mode, pause, ... } while he's out on the floor
  let passes = 0;
  let served = 0;
  let tray = 3;
  let fired = false;
  let boxLap = false;
  let ko = null; // 💥 { kind, t }: somebody hit him (brawl.js)
  const timers = [];
  const later = (ms, fn) => timers.push(setTimeout(fn, ms));
  const v = new THREE.Vector3();
  const you = () => wheel.fp.pos;

  /** Where he is on screen (for the drink he throws): his tray, or his head. */
  function screenAt(y) {
    w.root.getWorldPosition(v);
    v.y += y;
    v.project(wheel.camera);
    const r = wheel.renderer.domElement.getBoundingClientRect();
    return { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height, behind: v.z > 1 };
  }

  /** Take a glass off the tray and throw it to you. */
  function hand() {
    if (!tray || onBusy()) return false;
    tray--;
    w.drinks[tray].visible = false;
    served++;
    const drink = pickDrink();
    const from = screenAt(S * 1.2);
    const at = from.behind ? { x: innerWidth / 2, y: innerHeight * 0.3 } : from;
    throwDrink(drink, at, getTarget(), () => onDrink(drink));
    onClink?.();
    return true;
  }

  // somewhere on the floor he can stand: not in a table, a machine or a wall
  function clear(x, z, r = 4) {
    if (x < hall.x0 + r || x > hall.x1 - r || z < hall.z0 + r || z > hall.z1 - r) return false;
    for (const c of wheel.fp.colliders) {
      if (c.circle) {
        const [cx, cz, cr] = c.circle;
        if (Math.hypot(x - cx, z - cz) < cr + r) return false;
      } else if (c.rect) {
        const [cx, cz, hw, hd] = c.rect;
        if (Math.abs(x - cx) < hw + r && Math.abs(z - cz) < hd + r) return false;
      }
    }
    return true;
  }
  // a clear spot a few steps from p, as near the direction `around` as there is (and not `not`)
  function spot(p, around, not = null) {
    for (const r of [8, 11, 15, 20]) {
      for (let k = 0; k < 19; k++) {
        const a = around + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.35;
        const x = p.x + Math.sin(a) * r;
        const z = p.z + Math.cos(a) * r;
        if (clear(x, z) && (!not || Math.hypot(x - not.x, z - not.z) > 10)) return new THREE.Vector3(x, 0, z);
      }
    }
    return null;
  }

  /** Off he goes: out of the kitchen, past you, back in. */
  function walk() {
    if (lap || document.hidden || !canWalk() || (fired && !boxLap)) return;
    const leaving = boxLap;
    boxLap = false;
    passes++;
    tray = leaving ? 0 : 3;
    w.drinks.forEach((d) => (d.visible = !leaving));
    w.tray.visible = !leaving;
    w.box.visible = leaving;
    const mode = leaving
      ? { cls: 'fired', line: () => pick(['I quit! (I was fired.)', 'Thirty seconds, every day. For YEARS.', 'Get your own drinks. 📦']) }
      : pickMode();
    // up to you (a clear spot beside you, on his side), on past you, and back to the kitchen
    const start = new THREE.Vector3(door[0], 0, door[1]);
    const me = you().clone().setY(0);
    const toward = Math.atan2(start.x - me.x, start.z - me.z);
    const near = spot(me, toward + 0.9) || spot(me, toward - 0.9);
    if (!near) return;
    const past = spot(me, toward + Math.PI - 0.7, near) || near;
    const out = route(start, near);
    const path = [...out, ...route(near, past), ...route(past, start)];
    lap = { path, i: 0, speed: SPEED[mode.cls] ?? 15, mode, nearAt: out.length - 1, pause: 0, hurry: 1, threw: false };
    w.root.position.set(start.x, FEET, start.z);
    // out of the door facing his first step (not however he was standing when he went back in)
    const first = path.find((q) => Math.hypot(q.x - start.x, q.z - start.z) > 0.5);
    if (first) w.root.rotation.y = Math.atan2(first.x - start.x, first.z - start.z);
    w.root.visible = true;
    say(!leaving && passes % 5 === 0 ? `Lap ${passes}! Drinks served: ${served} (mostly stolen)` : mode.line());
    onClink?.();
  }

  // the fake-out: he stops right by you… and (usually) leaves
  function stopBy() {
    lap.pause = 4.2;
    lap.facing = true;
    say('Can I get you anything? 🥂');
    onClink?.();
    const generous = Math.random() < 0.5;
    later(1400, () => lap && say('…just kidding 😂'));
    if (generous) later(2600, () => lap && hand() && say('…fine, here 🙄'));
  }

  function done() {
    lap = null;
    ko = null;
    w.root.rotation.x = 0;
    w.root.position.y = FEET;
    w.root.visible = false;
    bubble.classList.remove('pop');
    bubbleT = 0;
    timers.splice(0).forEach(clearTimeout);
  }

  // turn him smoothly towards a heading (the short way round), at the same pace whatever the frame rate
  function turnTo(want, rate, dt) {
    let turn = want - w.root.rotation.y;
    turn = Math.atan2(Math.sin(turn), Math.cos(turn));
    w.root.rotation.y += turn * (1 - Math.exp(-dt * rate));
  }

  wheel.onFrame((dt, t) => {
    if (bubbleT > 0 && (bubbleT -= dt) <= 0) bubble.classList.remove('pop');
    if (!lap) return;
    const p = w.root.position;
    let moving = false;
    if (lap.pause > 0) {
      lap.pause -= dt;
      if (lap.pause <= 0) lap.facing = false;
    } else {
      const to = lap.path[lap.i];
      const dx = to.x - p.x;
      const dz = to.z - p.z;
      const d = Math.hypot(dx, dz);
      const step = lap.speed * lap.hurry * dt;
      if (d <= step) {
        p.x = to.x;
        p.z = to.z;
        if (lap.i === lap.nearAt && lap.mode.stop) stopBy();
        if (++lap.i >= lap.path.length) return done();
      } else {
        p.x += (dx / d) * step;
        p.z += (dz / d) * step;
        // he faces where he's going (the avatar looks down +z). The 2D waiter's moonwalk flipped him
        // round here, but in 3D with his legs stepping forward that just read as walking backwards.
        turnTo(Math.atan2(dx, dz), 9, dt);
        moving = true;
      }
      // sometimes he just lobs one at you on the way past
      if (!lap.threw && !lap.mode.stop && lap.i >= lap.nearAt && Math.hypot(p.x - you().x, p.z - you().z) < 22) {
        lap.threw = true;
        if (Math.random() < 0.35) hand() && say(pick(['Catch! 🍹', 'Heads up! 🍸', 'Think fast! 🥃']));
        else if (Math.random() < 0.5) say(lap.mode.cls === 'fired' ? lap.mode.line() : pick(LINES));
      }
    }
    if (lap.facing) {
      // turned to you, tray out
      turnTo(Math.atan2(you().x - p.x, you().z - p.z), 6, dt);
    }
    // walk cycle: a waiter's glide on skates, a sprint, a tiptoe, a smooth-criminal lean
    const cls = lap.mode.cls;
    const rate = cls === 'sprint' ? 14 : cls === 'tiptoe' ? 5 : 8;
    const swing = moving && cls !== 'skates' ? Math.sin(t * rate) * (cls === 'sprint' ? 0.8 : cls === 'tiptoe' ? 0.25 : 0.5) : 0;
    w.legs[0].rotation.x = swing;
    w.legs[1].rotation.x = -swing;
    w.body.position.y = moving ? Math.abs(Math.sin(t * rate)) * (cls === 'tiptoe' ? 0.15 : 0.07) : 0;
    w.body.rotation.z = cls === 'skates' && moving ? Math.sin(t * 2.5) * 0.12 : 0;
    w.body.rotation.x = cls === 'moon' && moving ? 0.14 : 0; // leaning into it (positive x tips him forward)
    w.armR.g.rotation.set(0, 0, w.box.visible ? 0.2 : ARM_UP);
    // legs[0] is his right leg (he faces +z, so his right is -x): the left arm swings with it, forward
    // as it goes forward (negative x), like anyone walking
    w.armL.g.rotation.set(w.box.visible ? -1.2 : swing * 0.5, 0, -0.15);
    if (w.box.visible) w.armR.g.rotation.set(-1.2, 0, 0.15);
    // 💥 punched: a wobble. Shot: flat on his back a while, then up and off to the kitchen
    if (ko) {
      ko.t += dt;
      const fall = ko.kind === 'shot' ? Math.min(1, ko.t * 4) * THREE.MathUtils.clamp((3.4 - ko.t) * 3, 0, 1) : 0;
      w.root.position.y = FEET;
      knockOver(w.root, fall, ko.kind === 'punch' ? Math.sin(ko.t * 30) * Math.max(0, 0.5 - ko.t) : 0, S);
      if (ko.t > (ko.kind === 'shot' ? 3.8 : 0.6)) ko = null;
    }
    // his speech bubble rides over his head
    const s = screenAt(S * 1.45);
    const far = Math.hypot(p.x - you().x, p.z - you().z);
    bubble.style.transform = `translate(${s.x}px, ${s.y}px) translate(-50%, -100%)`;
    bubble.classList.toggle('off', s.behind || far > 140 || document.body.classList.contains('in-wing'));
  });

  /** A click (a ray from your eyes): did it hit him? */
  function pickAt(ray) {
    if (!lap) return null;
    const hit = ray.intersectObject(w.root, true)[0];
    if (!hit || hit.distance > 60) return null;
    return { waiter: true, distance: hit.distance };
  }
  /** 💥 brawl.js: him, while he's out on the floor and on his feet */
  function target() {
    return lap && !ko ? { name: 'The waiter', root: w.root, k: S, hit } : null;
  }
  function hit(kind) {
    if (!lap) return;
    ko = { kind, t: 0 };
    say(line(kind === 'shot' ? OUCH.waiterShot : OUCH.waiterPunch));
    onClink?.();
    if (kind !== 'shot') return void (lap.pause = Math.max(lap.pause, 0.6));
    // the drinks go everywhere; he lies there a bit, then it's straight back to the kitchen, fast
    tray = 0;
    w.drinks.forEach((d) => (d.visible = false));
    const p = w.root.position;
    const home = new THREE.Vector3(door[0], 0, door[1]);
    lap.path = [...route(new THREE.Vector3(p.x, 0, p.z), home), home];
    Object.assign(lap, { i: 0, pause: 3.4, hurry: 2.6, nearAt: -1, threw: true, facing: false });
  }

  /** You grabbed at his tray. */
  function snatch() {
    if (!lap) return;
    if (hand()) say(pick(SNATCH_LINES));
    else say(tray ? pick(CLICK_LINES) : pick(EMPTY_LINES));
    lap.hurry = Math.min(4, lap.hurry * 1.6);
  }

  // 🏛️ the new owner can fire him: one last lap carrying a cardboard box, then no more laps
  function staff(onDuty, box = false) {
    fired = !onDuty;
    boxLap = fired && box;
    const tryBox = () => boxLap && (lap || document.hidden || !canWalk() ? setTimeout(tryBox, 2000) : walk());
    tryBox();
  }

  setTimeout(walk, 8000);
  setInterval(walk, 30000);
  return { walk, staff, pick: pickAt, snatch, target, body: w.root, dispose: () => disposeAvatar(w) };
}
