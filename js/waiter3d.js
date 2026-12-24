// 🍸 The waiter, in the casino for real: a man in a tux with a tray of drinks who comes out of the
// kitchen every 30 seconds, does a round of the floor with somebody else's drinks, and goes back in:
// never up to you, and he never offers you a thing. Same waiter as the old 2D one (drinks.js: his
// lines, his moods), now someone you can walk up to. Click him and you've flagged him down: here's the
// 🍾 menu. Order off it and, for once in his life, he comes straight to you with it.

import * as THREE from 'three';
import { buildAvatar, disposeAvatar } from './avatar.js';
import { WAITER_TALK } from './drinks.js';
import { knockOver } from './you3d.js';
import { OUCH, say as line } from './brawl-math.js';
import { world, frameHooks } from './world.js';
import { fuse, hands } from './hands3d.js';
import { speech } from './paper3d.js';

const { LINES, CLICK_LINES, pickMode } = WAITER_TALK;
const pick = (a) => a[(Math.random() * a.length) | 0];
const S = 3.9; // his size: a head shorter than you
const ARM_UP = 2.5; // his right arm, up under the tray
// how fast each of his moods covers the floor (hall units a second)
const SPEED = { '': 15, sprint: 42, moon: 12, tiptoe: 7, skates: 30, fired: 9, deliver: 22 };
const DRINKS = [0xd9791f, 0xff8a3d, 0xff3d8b]; // an old fashioned, tiki, something pink
const BERTH = 22; // on his rounds he keeps this far from you (hall units)
const ORDER_MS = 30000; // an order he hasn't brought by now, a runner brings instead
const SERVED = ['Your {d}. Enjoy 🍸', 'One {d}, as ordered. Miracles happen.', '{d}! Coming through! …Here.', "Your {d}. Don't tell table 7."];
const SERVED_MANY = ['{n} drinks! Somebody\'s thirsty 🍸', '{n} drinks. I counted. Twice.', 'Your order, all {n} of it. Pace yourself.'];
const TAB_LINE = ["It's on your tab 🧾", 'On the tab. Naturally.', "I've put it on your tab 🧾"];

// ---------- ✨ things flying into your hand (a glass off his tray, the bottle girl's bottle) ----------
// Not across the screen: through the casino, an arc from where it was to just below your eyes.
const flights = [];
let hooked = false;
const _eye = new THREE.Vector3();
const _fwd = new THREE.Vector3();
const _to = new THREE.Vector3();
function landFlight(f) {
  if (f.done) return;
  f.done = true;
  clearTimeout(f.timer);
  f.obj.removeFromParent();
  flights.splice(flights.indexOf(f), 1);
  hands()?.sip(f.obj); // (you catch it, and down it goes)
  f.onLand();
}
function stepFlights(dt) {
  if (!flights.length) return;
  const cam = world().camera;
  for (const f of [...flights]) {
    f.t += dt / f.dur;
    if (f.t >= 1) {
      landFlight(f);
      continue;
    }
    // your hand: a little ahead of your eyes, low and to the right (wherever you've turned since)
    _eye.setFromMatrixPosition(cam.matrixWorld);
    cam.getWorldDirection(_fwd);
    _fwd.y = 0;
    if (_fwd.lengthSq() < 1e-4) _fwd.set(0, 0, -1);
    _fwd.normalize();
    _to.copy(_eye).addScaledVector(_fwd, 2.6);
    _to.x += -_fwd.z * 0.9;
    _to.z += _fwd.x * 0.9;
    _to.y -= 1.7;
    const e = f.t * f.t * (3 - 2 * f.t);
    f.obj.position.lerpVectors(f.from, _to, e);
    f.obj.position.y += Math.sin(Math.PI * f.t) * f.arc;
    f.obj.rotation.set(f.t * Math.PI * 2 * f.spin, f.t * 2, 0);
  }
}
/**
 * obj flies from `from` (a world point) into your hand, then onLand(). It's added to the hall's scene
 * for the trip and taken out again (its geometry and materials stay whoever's they were).
 */
export function flyToYou(obj, from, onLand, { dur = 0.8, spin = 1 } = {}) {
  const W = world();
  if (!W) return void onLand();
  if (!hooked) {
    hooked = true;
    frameHooks.push(stepFlights);
  }
  obj.position.copy(from);
  W.scene.add(obj);
  const dist = from.distanceTo(W.camera.position);
  hands()?.ready(obj, W.camera, W.scene, W.renderer); // (it'll be in your hand in a moment)
  const f = { obj, from: from.clone(), t: 0, dur: dur + Math.min(0.6, dist / 120), spin, arc: 1.5 + Math.min(8, dist * 0.12), onLand, done: false };
  flights.push(f);
  f.timer = setTimeout(() => landFlight(f), f.dur * 1000 + 700); // (a hidden tab draws no frames)
}

let crystal = null;
/** 🥃 A drink you'd know anywhere: a glass with a thick bottom and a rim to it, not quite full, ice in it and
 *  a slice of something on the side. short: a tumbler (the others are tall). As big as your hand goes round. */
function pour(color, short) {
  crystal ??= new THREE.MeshStandardMaterial({ color: 0xe9f3f6, transparent: true, opacity: 0.3, roughness: 0.04, metalness: 0.1, side: THREE.DoubleSide, depthWrite: false });
  const h = short ? 0.2 : 0.3, r = short ? 0.092 : 0.078, foot = r * 0.86, full = h * (short ? 0.62 : 0.8);
  const at = (y) => foot + ((r - foot) * y) / h; // (how wide it is up there)
  const wall = (pts) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), 28);
  const g = new THREE.Group();
  const cup = new THREE.Mesh(wall([[0.001, 0], [foot - 0.008, 0], [foot, 0.008], [r, h - 0.004], [r - 0.004, h], [r - 0.009, h - 0.004], [at(0.032) - 0.01, 0.036], [0.001, 0.03]]), crystal);
  const wet = new THREE.Color(color), deep = wet.clone().multiplyScalar(0.6), ice = new THREE.Color(0xdfeef2).lerp(wet, 0.35);
  const cube = (x, y, z, t) => new THREE.BoxGeometry(0.052, 0.052, 0.052).rotateX(t).rotateY(t * 2.3).translate(x, y, z);
  const inside = fuse([
    [new THREE.CylinderGeometry(at(full) - 0.012, at(full) - 0.012, 0.004, 28).translate(0, full, 0), wet, 0.08, 0],
    [new THREE.CylinderGeometry(at(full) - 0.012, at(0.036) - 0.012, full - 0.036, 28, 1, true).translate(0, full / 2 + 0.018, 0), deep.lerp(wet, 0.6), 0.15, 0],
    [cube(-0.024, full + 0.006, 0.016, 0.5), ice, 0.1, 0],
    [cube(0.026, full + 0.002, -0.018, 1.2), ice, 0.1, 0],
    // the rim catches the light, all the way round
    [new THREE.TorusGeometry(r - 0.004, 0.0032, 6, 36).rotateX(Math.PI / 2).translate(0, h, 0), 0xf4fbff, 0.1, 0],
    // …and the slice, over the edge of it
    [new THREE.CylinderGeometry(0.048, 0.048, 0.01, 20).rotateX(Math.PI / 2).translate(r * 0.8, h + 0.018, 0), short ? 0xf0912a : 0xf2d531, 0.6, 0],
    [new THREE.CylinderGeometry(0.041, 0.041, 0.012, 20).rotateX(Math.PI / 2).translate(r * 0.8, h + 0.018, 0), short ? 0xffc06a : 0xfbf0a0, 0.4, 0],
  ]);
  g.add(inside, cup);
  g.userData.grip = h * 0.42; // (how far up your hand goes round it)
  return g;
}
function buildWaiter() {
  const w = buildAvatar({ skin: '#f1c27d', hair: 'short', hairColor: '#1c120c', facial: 'mustache', face: 'grin', shirt: '#ffffff', top: 'tux', neck: 'bowtie', pants: '#111111', shoes: '#0a0a0a' });
  // the tray, held up on his right hand, and three drinks on it
  const tray = new THREE.Group();
  const metal = new THREE.MeshStandardMaterial({ color: 0xd9dde2, metalness: 0.9, roughness: 0.25 });
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.05, 28), metal);
  tray.add(plate);
  const drinks = DRINKS.map((c, i) => {
    const g = pour(c, i === 0);
    const a = (i / 3) * Math.PI * 2;
    g.position.set(Math.cos(a) * 0.34, 0.03, Math.sin(a) * 0.34);
    tray.add(g);
    return g;
  });
  // 🍾 a bottle, for when somebody ordered one off the menu (bottle service: he can carry a small one)
  const bottle = new THREE.Group();
  const green = new THREE.MeshStandardMaterial({ color: 0x1f4d2c, metalness: 0.4, roughness: 0.25 });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.42, 14), green);
  body.position.y = 0.21;
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.07, 0.2, 10), green);
  neck.position.y = 0.52;
  const foil = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.08, 10), new THREE.MeshStandardMaterial({ color: 0xe8c35a, metalness: 1, roughness: 0.3 }));
  foil.position.y = 0.64;
  bottle.add(body, neck, foil);
  bottle.userData.grip = 0.46; // (by the neck)
  bottle.position.set(-0.05, 0.03, -0.1);
  bottle.visible = false;
  tray.add(bottle);
  tray.position.set(0, w.person ? -1.16 : -1.25, 0); // (on his fingertips)
  w.armR.hand2 = 'flat';
  tray.rotation.z = -ARM_UP; // level, whatever his arm's doing
  w.armR.g.add(tray);
  // the cardboard box he leaves with, the day the new owner fires him
  const box = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.75, 0.8), new THREE.MeshStandardMaterial({ color: 0xa87a45, roughness: 0.95 }));
  box.position.set(0, w.person ? 0.86 : 0.55, w.person ? 0.86 : 0.75);
  box.visible = false;
  w.body.add(box);
  // a white towel over his left arm, for class
  const towel = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.55, 0.3), new THREE.MeshStandardMaterial({ color: 0xf6f6f6, roughness: 1 }));
  towel.position.set(0.05, w.person ? -0.68 : -0.75, w.person ? 0 : 0.05);
  w.armL.g.add(towel);
  w.root.scale.setScalar(S);
  Object.assign(w, { tray, drinks, bottle, box });
  return w;
}

/**
 * @param wheel   the hall (its scene, camera, renderer, per-frame hook, and you: wheel.fp)
 * @param route(from, to)  waypoints across the floor that stay clear of the tables and machines
 * @param door    where he comes out of the kitchen ([x, z]) and walks back in
 * @param floor   the hall's floor height; hall: its walls { x0, x1, z0, z1 }
 * @param canWalk () => bool: whether he can go out on the floor now (not while you're in a room)
 * @param onFlag  () => void: you flagged him down (the drinks menu, please)
 * @param onBusy  () => bool: you're out cold, nothing gets caught
 */
export function startWaiter3d({ wheel, route, door, floor, hall, canWalk = () => true, onClink, onFlag, onBusy = () => false }) {
  const w = buildWaiter();
  w.root.visible = false;
  wheel.scene.add(w.root);
  const FEET = floor + 1.53 * S;
  w.root.position.set(door[0], FEET, door[1]);

  const talk = speech((v) => {
    const p = w.root.position;
    v.set(p.x, p.y + S * 1.45, p.z);
    return !!lap && Math.hypot(p.x - you().x, p.z - you().z) < 140 && !document.body.classList.contains('in-wing');
  });
  let bubbleT = 0;
  const say = (text) => {
    talk.say(text, 3.6);
    bubbleT = 3.6;
  };

  let lap = null; // { path, i, speed, mode, pause, ... } while he's out on the floor
  let passes = 0;
  let served = 0;
  let tray = 3;
  let fired = false;
  let boxLap = false;
  let ko = null; // 💥 { kind, t }: somebody hit him (brawl.js)
  let orders = []; // 🍾 what you ordered off the menu, on its way: { drink, onLand, bottle, onTab, t }
  const timers = [];
  const later = (ms, fn) => timers.push(setTimeout(fn, ms));
  const v = new THREE.Vector3();
  const you = () => wheel.fp.pos;
  const home = () => new THREE.Vector3(door[0], 0, door[1]);
  const flat = (p) => new THREE.Vector3(p.x, 0, p.z);

  /** A glass (or the bottle) off his tray, for throwing: the same meshes, at his size. */
  function prop(kind = 'glass', i = 0) {
    const o = (kind === 'bottle' ? w.bottle : w.drinks[i % 3]).clone();
    o.visible = true;
    o.scale.setScalar(S);
    return o;
  }

  // the tray shows what he's carrying: three drinks for somebody else on his rounds, or your order
  function setTray() {
    if (lap?.deliver || orders.length) {
      const glasses = orders.filter((o) => !o.bottle).length;
      w.drinks.forEach((d, i) => (d.visible = i < Math.min(3, glasses)));
      w.bottle.visible = orders.some((o) => o.bottle);
    } else {
      w.drinks.forEach((d, i) => (d.visible = i < tray));
      w.bottle.visible = false;
    }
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
    for (const r of [8, 11, 15, 20, 26]) {
      for (let k = 0; k < 19; k++) {
        const a = around + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.35;
        const x = p.x + Math.sin(a) * r;
        const z = p.z + Math.cos(a) * r;
        if (clear(x, z) && (!not || Math.hypot(x - not.x, z - not.z) > 10)) return new THREE.Vector3(x, 0, z);
      }
    }
    return null;
  }
  // the way to you, stopping `short` before you: for when there's no clear spot beside you at all
  // (you're wedged in somewhere). He still comes as close as the aisles go, he just doesn't skip it
  function upTo(from, me, short = 8) {
    const path = route(from, me);
    const pts = [from, ...path];
    let k = pts.length - 1;
    while (k > 0 && pts[k].distanceTo(me) < short) k--;
    if (k === pts.length - 1) return { path, near: path[path.length - 1] };
    const a = pts[k];
    const b = pts[k + 1];
    // along a→b to the point `short` from you
    let lo = 0;
    let hi = 1;
    for (let n = 0; n < 16; n++) {
      const m = (lo + hi) / 2;
      if (a.clone().lerp(b, m).distanceTo(me) > short) lo = m;
      else hi = m;
    }
    const near = a.clone().lerp(b, lo);
    return { path: [...path.slice(0, k), near], near };
  }
  /** Out from `from` to beside you, on past you, back to the kitchen. */
  function plan(from) {
    const me = flat(you());
    const toward = Math.atan2(from.x - me.x, from.z - me.z);
    let near = spot(me, toward + 0.9) || spot(me, toward - 0.9);
    let out;
    if (near) out = route(from, near);
    else ({ path: out, near } = upTo(from, me));
    const past = spot(me, toward + Math.PI - 0.7, near) || near;
    const back = route(past, home());
    return { path: [...out, ...(past === near ? [] : route(near, past)), ...back], nearAt: Math.max(0, out.length - 1) };
  }

  /** A round of the floor: a few places out there and back, well clear of you the whole way. null: there
   *  isn't one just now (you're stood by the kitchen door, say). */
  function rounds(from) {
    const me = you();
    const clearOf = (a, b) => {
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const t = Math.min(1, Math.max(0, ((me.x - a.x) * dx + (me.z - a.z) * dz) / (dx * dx + dz * dz || 1)));
      return Math.hypot(a.x + dx * t - me.x, a.z + dz * t - me.z) > BERTH;
    };
    const far = (path, a) => path.every((q, i) => clearOf(i ? path[i - 1] : a, q));
    const path = [];
    let at = from;
    for (let n = 0, tries = 0; n < 3 && tries < 14; tries++) {
      const q = new THREE.Vector3(hall.x0 + Math.random() * (hall.x1 - hall.x0), 0, hall.z0 + Math.random() * (hall.z1 - hall.z0));
      const d = q.distanceTo(at);
      if (d < 30 || d > 110 || !clear(q.x, q.z)) continue;
      const leg = route(at, q);
      const back = route(q, home());
      if (!leg.length || !back.length || !far(leg, at) || !far(back, q)) continue;
      path.push(...leg);
      at = q;
      n++;
    }
    return path.length ? { path: [...path, ...route(at, home())], nearAt: Math.max(0, path.length - 1) } : null;
  }

  /** Off he goes: out of the kitchen, round the floor, back in. deliver: to you, with what you ordered. */
  function walk(deliver = false) {
    if (lap || document.hidden || !canWalk()) return;
    deliver = deliver || orders.length > 0;
    if (!deliver && fired && !boxLap) return;
    const leaving = !deliver && boxLap;
    // the way first, then the lap: a lap he can't plan isn't one he's lost (nor his farewell)
    const start = home();
    // (the day he's fired he comes by to say so. Otherwise: only ever with something you asked for)
    const way = leaving || deliver ? plan(start) : rounds(start);
    if (!way?.path.length) return;
    const { path, nearAt } = way;
    if (leaving) boxLap = false;
    passes++;
    tray = leaving || deliver ? 0 : 3;
    w.tray.visible = !leaving;
    w.box.visible = leaving;
    const mode = leaving
      ? { cls: 'fired', line: () => pick(['I quit! (I was fired.)', 'Thirty seconds, every day. For YEARS.', 'Get your own drinks. 📦']) }
      : deliver
        ? { cls: 'deliver', line: () => pick(['Your order! Coming right up 🍸', 'Order for the high roller!', 'Hot tray! Your drinks!']) }
        : pickMode();
    lap = { path, i: 0, speed: SPEED[mode.cls] ?? 15, mode, nearAt, pause: 0, hurry: 1, spoke: false, deliver, tries: 0 };
    setTray();
    w.root.position.set(start.x, FEET, start.z);
    // out of the door facing his first step (not however he was standing when he went back in)
    const first = path.find((q) => Math.hypot(q.x - start.x, q.z - start.z) > 0.5);
    if (first) w.root.rotation.y = Math.atan2(first.x - start.x, first.z - start.z);
    w.root.visible = true;
    say(!leaving && !deliver && passes % 5 === 0 ? `Lap ${passes}! Drinks served: ${served}. My feet hurt.` : mode.line());
    onClink?.();
  }

  /** You ordered while he was out: he turns round and brings it (on his way back in, after). */
  function divert() {
    const p = flat(w.root.position);
    const { path, nearAt } = plan(p);
    Object.assign(lap, { path, i: 0, nearAt, deliver: true, spoke: true, facing: false, pause: Math.min(lap.pause, 0.3), tries: 0 });
    if (lap.mode.cls !== 'fired') {
      lap.mode = { cls: 'deliver', line: () => 'Your order!' };
      lap.speed = SPEED.deliver;
    }
    tray = 0;
    setTray();
    say(pick(['Oh! An order! For me? 😳', 'Somebody actually ordered. Coming!', 'Order up! On my way!']));
  }

  /** Hand one order over: off the tray, into your hand. */
  function give(o, from) {
    if (!orders.includes(o)) return; // (a runner got there first)
    orders = orders.filter((x) => x !== o);
    if (from) from.getWorldPosition(v);
    else v.set(you().x + 4, 4, you().z - 4);
    const obj = o.bottle ? prop('bottle') : prop('glass', served++);
    flyToYou(obj, v, () => o.onLand());
    onClink?.();
  }

  // he's by you with your order: is it still you he's by? (you might have wandered off)
  function serve() {
    const far = Math.hypot(w.root.position.x - you().x, w.root.position.z - you().z);
    if (far > 26 && !canWalk()) {
      // you've gone in somewhere he doesn't go: somebody from the bar takes it in to you
      say('…fine, I\'ll send a runner. 🏃');
      lap.deliver = false;
      orders.slice().forEach((o) => give(o, null));
      setTray();
      return false;
    }
    if (far > 26 && lap.tries < 3) {
      lap.tries++;
      const p = flat(w.root.position);
      const { path, nearAt } = plan(p);
      Object.assign(lap, { path, i: 0, nearAt });
      say(pick(['Sir? SIR! Your drink!', 'Stop walking away from your drink!', 'Wait up! 🏃']));
      return true;
    }
    lap.pause = 1.4 + Math.min(4, orders.length) * 0.5;
    lap.facing = true;
    lap.deliver = false;
    const mine = orders.slice();
    if (!mine.length) return;
    if (onBusy()) {
      say("You've had enough, pal. I'll drink it. 🥂");
      orders = [];
      return setTray();
    }
    const d = mine[0].drink;
    let text = mine.length > 1 ? pick(SERVED_MANY).replace('{n}', mine.length) : pick(SERVED).replace('{d}', d.name);
    if (mine.some((o) => o.onTab)) text += ' ' + pick(TAB_LINE);
    say(text);
    mine.forEach((o, i) =>
      later(450 + i * 420, () => {
        const g = o.bottle ? w.bottle : w.drinks[i % 3];
        give(o, g);
        g.visible = false;
      })
    );
  }

  function done() {
    lap = null;
    ko = null;
    w.root.rotation.x = 0;
    w.root.position.y = FEET;
    w.root.visible = false;
    talk.hush();
    bubbleT = 0;
    timers.splice(0).forEach(clearTimeout);
    // something still on order (he got shot on the way, say): straight back out with it
    if (orders.length) setTimeout(() => walk(true), 1500);
  }

  // turn him smoothly towards a heading (the short way round), at the same pace whatever the frame rate
  function turnTo(want, rate, dt) {
    let turn = want - w.root.rotation.y;
    turn = Math.atan2(Math.sin(turn), Math.cos(turn));
    w.root.rotation.y += turn * (1 - Math.exp(-dt * rate));
  }

  // 🏃 orders nobody's brought in time (he's stuck, fired, you're in a room): a runner from the bar
  setInterval(() => {
    const now = Date.now();
    for (const o of orders.filter((x) => now - x.t > ORDER_MS)) give(o, null);
    if (lap && !orders.length) setTray();
  }, 1000);

  wheel.onFrame((dt, t) => {
    bubbleT -= dt;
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
        let after = false; // (serve() sent him after you again: a new way, from here)
        if (lap.i === lap.nearAt && lap.deliver) after = serve();
        if (!after && ++lap.i >= lap.path.length) return done();
      } else {
        p.x += (dx / d) * step;
        p.z += (dz / d) * step;
        // he faces where he's going (the avatar looks down +z). The 2D waiter's moonwalk flipped him
        // round here, but in 3D with his legs stepping forward that just read as walking backwards.
        turnTo(Math.atan2(dx, dz), 9, dt);
        moving = true;
      }
      // somewhere along the way he has something to say (to nobody in particular)
      if (!lap.spoke && !lap.deliver && lap.i >= lap.nearAt) {
        lap.spoke = true;
        if (Math.random() < 0.5) say(lap.mode.cls === 'fired' ? lap.mode.line() : pick(LINES));
      }
    }
    if (lap.facing) {
      // turned to you, tray out
      turnTo(Math.atan2(you().x - p.x, you().z - p.z), 6, dt);
    }
    // walk cycle: a waiter's glide on skates, a sprint, a tiptoe, a smooth-criminal lean
    const cls = lap.mode.cls;
    const rate = cls === 'sprint' ? 14 : cls === 'tiptoe' ? 5 : cls === 'deliver' ? 11 : 8;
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
  /** 🥴 drunk3d.js: he's got an opinion, if he's near enough for you to hear it. False: he isn't. */
  function remark(text) {
    if (!lap || ko || bubbleT > 0 || flat(you()).distanceTo(flat(w.root.position)) > 40) return false;
    say(text);
    return true;
  }
  function hit(kind) {
    if (!lap) return;
    ko = { kind, t: 0 };
    say(line(kind === 'shot' ? OUCH.waiterShot : OUCH.waiterPunch));
    onClink?.();
    if (kind !== 'shot') return void (lap.pause = Math.max(lap.pause, 0.6));
    // the drinks go everywhere; he lies there a bit, then it's straight back to the kitchen, fast
    // (your order he'll bring again: done() sends him back out with it)
    tray = 0;
    w.drinks.forEach((d) => (d.visible = false));
    w.bottle.visible = false;
    const p = w.root.position;
    lap.path = [...route(new THREE.Vector3(p.x, 0, p.z), home()), home()];
    Object.assign(lap, { i: 0, pause: 3.4, hurry: 2.6, nearAt: -1, spoke: true, facing: false, deliver: false });
  }

  /** You flagged him down: he stops a moment, and the menu's yours. */
  function flag() {
    if (!lap || ko) return;
    if (lap.deliver) return say(pick(["Hands off! It's YOUR order 🙄", 'Patience! I am literally bringing it to you.']));
    if (fired) return say(lap.mode.line());
    lap.pause = Math.max(lap.pause, 2);
    lap.facing = true;
    say(pick(CLICK_LINES));
    onFlag?.();
  }

  /**
   * 🍾 You ordered off the menu: he brings it to you (onLand() once it's in your hand). false: he
   * can't (he's been fired, or you're somewhere he doesn't go): the menu sends a runner instead.
   */
  function order(drink, onLand, { bottle = false, onTab = false } = {}) {
    if (fired || (!lap && (!canWalk() || document.hidden))) return false;
    orders.push({ drink, onLand, bottle, onTab, t: Date.now() });
    if (!lap) walk(true);
    else if (!lap.deliver && !ko) divert();
    setTray();
    return true;
  }

  // 🏛️ the new owner can fire him: one last lap carrying a cardboard box, then no more laps
  function staff(onDuty, box = false) {
    fired = !onDuty;
    boxLap = fired && box;
    const tryBox = () => boxLap && (lap || document.hidden || !canWalk() ? setTimeout(tryBox, 2000) : (walk(), boxLap && setTimeout(tryBox, 2000)));
    tryBox();
  }

  setTimeout(walk, 8000);
  setInterval(walk, 30000);
  return { walk, staff, order, prop, pick: pickAt, flag, target, remark, body: w.root, busy: () => orders.length > 0, dispose: () => disposeAvatar(w) };
}
