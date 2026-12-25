// 🧍 YOU, in the casino: your own character (your style from the phone) under the camera. Look down
// and there you are: your shirt, your shoes, your hands. It walks when you walk and sits when you
// sit down at a game. Other people in your friends room are built the same way (others3d.js).

import * as THREE from 'three';
import { avatarBits, buildAvatar, disposeAvatar } from './avatar.js';
import { EYE_H, FLOOR, allWings, frameHooks, world, wingAt } from './world.js';
import { Arms, Fighter, compiled, flat, setHands } from './hands3d.js';
import { reel } from './drunk-math.js';
import { shadowHead } from './shadows3d.js';

/** 🎥 B: see yourself from behind (third person) while you walk about. Any game puts you back in your own eyes. */
export const view = { third: false };
const BACK = EYE_H * 0.95; // how far behind you the camera sits
const LIFT = EYE_H * 0.2;

// an avatar (avatar.js units): its eyes are this far over its hips (the root), its soles this far under
export const AV_EYE = 2.0;
export const AV_SOLE = 1.53;
/** Hall units per avatar unit: a person whose eyes are where yours are. */
export const AV_K = EYE_H / (AV_EYE + AV_SOLE);
export const SIT_LEGS = -1.35; // thighs out in front (the legs are one piece: Lego-style)

/** From a stroll to a jog, by how fast the feet are going (hall units a second). */
export const jog = (speed) => THREE.MathUtils.smoothstep(speed, 24, 40);

/** A person-sized avatar for the hall. head: false leaves off what you'd see from inside it. */
export const figure = (look, { head = true } = {}) => sized(buildAvatar(look, { own: !head }), head);
function sized(a, head) {
  a.root.scale.setScalar(AV_K);
  if (!a.person) a.root.traverse((o) => o.isMesh && (o.castShadow = true)); // (a real person's seen to that)
  if (!head) {
    // the neck, the hood, the collar: right under your eyes, you'd see their insides (back on in third person)
    a.top = [a.head, ...a.body.children.filter((m) => m !== a.head && m.position.y >= 1.45 && !m.isGroup)];
    for (const m of a.top) m.visible = false;
    a.inside?.(true);
    a.root.add(shadowHead()); // (your shadow's got a head on it all the same, and arms)
  }
  return a;
}

/**
 * Pose an avatar: walking (phase, how much), or sitting. root at the hips.
 * @param walk  0..1 how hard it's walking; run: 0..1 how much of a jog that is
 */
export function pose(a, t, { walk = 0, phase = 0, sit = 0, hands = 0, run = 0 }) {
  a.run = run;
  const swing = Math.sin(phase) * 0.7 * walk;
  a.body.position.y = Math.abs(Math.cos(phase)) * 0.06 * walk + Math.sin(t * 2) * 0.015 * (1 - walk);
  a.legs[0].rotation.x = THREE.MathUtils.lerp(swing, SIT_LEGS, sit);
  a.legs[1].rotation.x = THREE.MathUtils.lerp(-swing, SIT_LEGS, sit);
  // arms: swinging, or out in front of you (hands on the table)
  const out = Math.max(sit * 0.9, hands);
  a.armL.g.rotation.set(THREE.MathUtils.lerp(-swing * 0.8, -1.05, out), 0, THREE.MathUtils.lerp(-0.1, 0.25, out));
  a.armR.g.rotation.set(THREE.MathUtils.lerp(swing * 0.8, -1.05, out), 0, THREE.MathUtils.lerp(0.1, -0.25, out));
}

/**
 * 💥 Knocked about (brawl.js), on top of whatever posed them this frame: fall 0..1 lays them flat on
 * their back, wobble rocks them from a punch. k: avatar units → the root's (its scale).
 */
export function knockOver(root, fall, wobble, k) {
  root.rotation.order = 'YXZ'; // (so x tips them over backwards, whichever way they face)
  root.rotation.x = -fall * 1.5 - wobble * 0.5;
  root.position.y -= fall * 1.15 * k;
}

// 🛋️ sat down out in the hall, not at a game (the VIP booth's sofa, vip.js): () => 0 on your feet …
// 1 sat. Whoever sits you down has already put your eyes on the seat: the body sits under them
let lounging = () => 0;
export function setLounging(fn) {
  lounging = fn;
}

/**
 * Your body. look(): your current style (it's rebuilt when you change clothes).
 * hidden(): true while something else is you (the phone's selfie, the dream, an overlay).
 * ready(avatar): → a promise: anywhere else the new you is about to be drawn (the boutique's mirror).
 */
// is (x, z) inside a wall or a pillar (fpcontrols.js shapes; a stool or a table the camera just goes
// over), with a little room for the lens
function inside(c, p) {
  if (c.circle) return c.circle[2] >= 2.5 && Math.hypot(p.x - c.circle[0], p.z - c.circle[1]) < c.circle[2] + 0.8;
  const [cx, cz, hw, hd] = c.rect;
  return Math.min(hw, hd) <= 1.6 && Math.abs(p.x - cx) < hw + 0.8 && Math.abs(p.z - cz) < hd + 0.8;
}

// 🤲 where your hands lie when a game has you (hands3d.js). The rail at blackjack, the bookie's counter,
// the arcade's cabinets, your own knees at Dragon Rush: [out from the middle, down, ahead] of your eyes,
// in people (AV_K). null: that game's got hands of its own for you (the bull, beer pong)
const LIE = { blackjack: [0.62, -1.12, -1.12], derby: [0.6, -1.14, -1.08], arcade: [0.46, -1.02, -0.95], slots: [0.24, -1.4, -0.55], rodeo: null, pong: null };
const LAP = [0.24, -1.4, -0.55];
const NECK = { round: 1.2, up: 0.8, down: 0.7 }; // how far a head turns, tips back and nods (radians)
const ARM = ['at', 'point', 'palm', 'elbow', 'fingers']; // (where an arm's been told to go: body3d.js solve())
// 🎡 the roulette table's padded rail (scenery.js tableShape): the middle of it, and how high
export const RAIL = { cz: 4, hw: 11.6, hd: 10.85, r: 2.2, y: 0.4 };
/** The nearest bit of that rail to (x, z): [x, z]. */
function railAt(x, z) {
  const ix = RAIL.hw - RAIL.r, iz = RAIL.hd - RAIL.r;
  const qx = THREE.MathUtils.clamp(x, -ix, ix), qz = THREE.MathUtils.clamp(z - RAIL.cz, -iz, iz);
  const dx = x - qx, dz = z - RAIL.cz - qz, d = Math.hypot(dx, dz) || 1;
  return [qx + (dx / d) * RAIL.r, RAIL.cz + qz + (dz / d) * RAIL.r];
}

export function startBody({ look, hidden = () => false, ready = null }) {
  const W = world();
  const arms = new Arms(W.scene, AV_K); // 🤲 your hands, up in front of you
  setHands(arms);
  let onRail = false;
  let a = null;
  let lookKey = '';
  let phase = 0;
  let sit = 0;
  let running = 0;
  const last = new THREE.Vector3();
  const fwd = new THREE.Vector3();
  const tmp = new THREE.Vector3();
  const turned = new THREE.Quaternion();

  // New clothes (or a tattoo you woke up with): the new you is put together in a spare moment and
  // its shaders compiled in the background, and only then swapped in. The old you stands in till
  // then. (Built there and then, on the frame, it was a hitch right as you came round.)
  let making = '';
  let hurry = false; // (you're stood in front of a mirror, waiting: redress())
  function dress() {
    const l = look();
    const key = JSON.stringify(l);
    if (key === lookKey && a) return void (making = ''); // (and whatever was on its way isn't wanted)
    if (key === making) return;
    if (!a) {
      const b = figure(l, { head: false });
      const rig = Arms.of(b);
      wear(b, key, rig);
      // (your head's hidden till you press B: its shaders go in now, in the background, not on that frame)
      try {
        for (const inside of [false, true]) a.inside?.(inside), compiled(a.root, W.camera, W.scene, W.renderer).catch(() => {});
        if (rig) compiled(rig.root, W.camera, W.scene, W.renderer).catch(() => {});
      } catch {
        // (no compileAsync: it's compiled when it's first drawn)
      }
      return;
    }
    making = key;
    const later = window.requestIdleCallback ? (fn, timeout = 1000) => requestIdleCallback(fn, { timeout: hurry ? 60 : timeout }) : (fn) => setTimeout(fn, 30);
    // (a whole you is too much for one go: a few stitches now, a few the next time there's a moment.
    // Changed again meanwhile? Then nobody's waiting for this one)
    const bits = avatarBits(l, { own: true });
    const sew = () => {
      if (making !== key) return;
      const t0 = performance.now();
      let bit;
      do bit = bits.next();
      while (!bit.done && performance.now() - t0 < 6);
      if (!bit.done) return void later(sew, 150);
      const b = sized(bit.value, false);
      later(() => (making === key ? arm(b) : disposeAvatar(b)), 150);
    };
    later(sew);
    const arm = (b) => {
      const rig = Arms.of(b);
      const swap = () => {
        if (making !== key) return disposeAvatar(b), Arms.drop(rig); // (changed again meanwhile: that one's on its way)
        making = '';
        wear(b, key, rig);
      };
      try {
        Promise.all([b.root, ...(rig ? [rig.root] : [])].map((o) => compiled(o, W.camera, W.scene, W.renderer)))
          .then(() => ready?.(b))
          .then(swap, swap);
      } catch {
        swap(); // (no compileAsync: it's compiled when it's first drawn)
      }
    };
  }
  function wear(b, key, rig) {
    arms.also?.gun?.removeFromParent(); // (that's not yours to throw away with your old clothes)
    if (a) disposeAvatar(a);
    a = b;
    arms.wear(rig);
    arms.also = new Fighter(a);
    lookKey = key;
    hurry = false;
    W.scene.add(a.root);
  }
  dress();
  let checkT = 0;

  frameHooks.push((dt) => {
    if ((checkT -= dt) <= 0) {
      checkT = 1;
      dress(); // changed clothes on the phone?
    }
    const cam = W.camera;
    // which game has you, if any: on its stool you sit; anywhere else (the bull, a TV studio, the
    // pong table's own view) your body is somebody else's business
    const w = allWings().find((x) => x.seat > 0.02);
    if (w) view.third = false; // a game has you: your own eyes again
    const onStool = !!(w && w.seatSpot);
    const standing = !onStool || w.seatStand; // (a spot you stand at: the pong table, the bull's block)
    const sofa = w ? 0 : lounging();
    a.root.visible = !hidden() && (!w || onStool);
    if (!a.root.visible) return arms.tick(dt, cam, { shown: false });
    // phone out: your hands are the phone's (phone3d.js), so these two stay down out of the way
    const phoneUp = document.body.classList.contains('phone-on');
    cam.getWorldDirection(fwd);
    fwd.y = 0;
    if (fwd.lengthSq() < 1e-6) fwd.set(0, 0, -1);
    fwd.normalize();
    // the eyes are over the front of your chest, not the middle of it
    const yaw = Math.atan2(-fwd.x, -fwd.z);
    const p = cam.position;
    a.root.position.set(p.x - fwd.x * 0.3 * AV_K, p.y - AV_EYE * AV_K, p.z - fwd.z * 0.3 * AV_K);
    // standing: feet on the carpet, whatever the camera's bob is doing (on a sofa: under your eyes)
    if (standing && !sofa) a.root.position.y = FLOOR + AV_SOLE * AV_K;
    a.root.rotation.set(0, yaw + Math.PI, 0);
    // walking: how fast your feet are going
    const speed = dt > 0 ? tmp.copy(W.fp.pos).sub(last).setY(0).length() / dt : 0;
    last.copy(W.fp.pos);
    const walk = (onStool && w.seat > 0.5) || sofa > 0.5 ? 0 : Math.min(1, speed / 22);
    phase += dt * (3 + speed * 0.16) * (walk > 0.05 ? 1 : 0);
    sit += ((onStool && !standing && w.seat > 0.5 ? 1 : sofa) - sit) * Math.min(1, dt * 6);
    running += (jog(speed) - running) * Math.min(1, dt * 6); // (breaking into it, not switching to it)
    pose(a, performance.now() / 1000, { walk, phase, sit, run: running });

    // 🎥 third person: the camera steps back behind you (not through a wall), and there's your head
    const third = view.third && !w && !phoneUp && !W.fp.frozen;
    for (const m of a.top) m.visible = third;
    a.inside?.(!third);
    // 🤲 your arms: a pair of their own in your own eyes, the ones on your body from behind
    a.armL.g.visible = a.armR.g.visible = third || (!arms.rig && !phoneUp);
    arms.onTable = false;
    if (!third) {
      const has = w && w.seat > 0.3;
      if (has && LIE[w.id] !== null) lie(LIE[w.id] ?? LAP, w);
      else if (!w && sofa > 0.5) lie(LAP);
      else if (!w && arms.auto === 'guard' && !wingAt(p)) rest(p, yaw);
      arms.also.busy = true; // (your body's arms are where these are, for your shoulders' sake: put back when you press B)
      const own = has && LIE[w.id] === null && w.id !== 'pong'; // (you're holding on to a bull)
      arms.tick(dt, cam, { shown: (!phoneUp || !!arms.asked) && !own, walk, phase, run: running, you: a });
      if (!arms.rig) arms.also.tick(dt, { pose: /block|gun/.test(arms.auto) ? arms.auto : 'guard', gun: arms.gun3 }); // (the old round people)
      else arms.also.take(null); // (the gun's in these hands: the one you see from behind isn't left hanging off your body)
      return;
    }
    arms.tick(dt, cam, { shown: false });
    a.body.rotation.set(0, 0, 0);
    arms.also.bent = [0, 0];
    reel(a.root, W.fp.woozy?.reeling ?? 0, performance.now() / 1000, { sole: AV_SOLE * AV_K, walk }); // 🥴 (that's you, that is)
    arms.also.tick(dt, { pose: /block|gun/.test(arms.auto) ? arms.auto : null, gun: arms.gun3 });
    const room = wingAt(p);
    const solid = [...W.fp.colliders, ...(W.fp.extra?.() ?? [])];
    let back = 0;
    for (let d = 1; d <= BACK; d += 1) {
      tmp.set(p.x - fwd.x * d, 0, p.z - fwd.z * d);
      if (wingAt(tmp) !== room || solid.some((c) => inside(c, tmp))) break;
      back = d;
    }
    cam.position.addScaledVector(fwd, -back * 0.85);
    cam.position.y += LIFT * (back / BACK);
    cam.updateMatrixWorld();
  });

  /** Which way your eyes are, from the way your body's facing: [round, down], as far as a neck goes. */
  function gazing() {
    W.camera.getWorldDirection(tmp).applyQuaternion(turned.copy(a.root.quaternion).invert());
    const round = Math.hypot(tmp.x, tmp.z) < 1e-3 ? 0 : Math.atan2(tmp.x, tmp.z);
    return [THREE.MathUtils.clamp(round, -NECK.round, NECK.round), THREE.MathUtils.clamp(-Math.asin(THREE.MathUtils.clamp(tmp.y, -1, 1)), -NECK.up, NECK.down)];
  }

  /** Sat at a game: your hands on whatever's in front of you there, wherever you're looking. (Not one the
   *  game's got a use for just now: on Dragon Rush's lever, say.) */
  function lie([x, y, z], w = null) {
    const free = [0, 1].filter((i) => !arms.placed(i));
    if (!w?.gamePos) {
      for (const i of free) arms.rest(i, flat(i, i ? -x : x, y, z), { who: 'lie' });
      return;
    }
    // (the way the game faces, not the way your head's turned)
    tmp.set(0, 0, -1).applyQuaternion(w.gameQuat).applyQuaternion(w.q).setY(0).normalize();
    const [ax, az] = [tmp.x, tmp.z];
    const eye = tmp.copy(w.gamePos).applyMatrix4(w.M);
    for (const i of free) {
      const s = (i ? -x : x) * AV_K, f = -z * AV_K;
      arms.rest(i, flat(i, eye.x + ax * f - az * s, eye.y + y * AV_K, eye.z + az * f + ax * s, ax, az), { world: true, who: 'lie' });
    }
  }
  /** 🎡 Up at the roulette table, looking down at your bets: your hands are on the rail, off the felt. */
  function rest(p, yaw) {
    const [x, z] = railAt(p.x, p.z);
    const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz) || 1;
    const facing = (-Math.sin(yaw) * dx - Math.cos(yaw) * dz) / d;
    const down = W.fp.pitch;
    onRail = p.z > 0 && d < (onRail ? 4.6 : 3.9) && facing > (onRail ? 0.35 : 0.5) && down < (onRail ? -0.2 : -0.3);
    if (!onRail) return;
    arms.onTable = true;
    const ax = -Math.sin(yaw), az = -Math.cos(yaw);
    for (const i of [0, 1]) {
      const s = i ? -2.3 : 2.3;
      const [hx, hz] = railAt(p.x + ax * 1.9 - az * s, p.z + az * 1.9 + ax * s);
      arms.rest(i, flat(i, hx, RAIL.y, hz, ax, az), { world: true });
    }
  }

  return {
    get avatar() {
      return a;
    },
    /** 🤲 your hands (hands3d.js): .pose('watch'), .hold(thing), .play('drink'), .wrist */
    hands: arms,
    /**
     * 🪞 fn(you) with you as anybody else would see you (the boutique's mirror): your head on, and the arms
     * on your body instead of the two up in front of your eyes. They hang by your sides, and do what your
     * own do in a fight, and your face is turned where you're looking: look yourself in the eye and you do.
     * Back in your own eyes after that.
     */
    seen(fn, dt = 0) {
      if (a.head.visible) return fn(a); // (you're looking at yourself from behind already)
      const both = [a.armL, a.armR];
      const was = both.map((arm) => ARM.map((k) => arm[k]));
      const shown = both.map((arm) => arm.g.visible);
      const turn = a.body.rotation.clone();
      const skin = a.mesh?.material;
      try {
        for (const m of a.top) m.visible = true;
        for (const arm of both) arm.g.visible = true;
        a.inside?.(false);
        const f = arms.also;
        if (arms.rig) {
          for (const arm of both) for (const k of ARM) arm[k] = null;
          f.moves.forEach((m, i) => (m.t = arms.moves[i].t - dt)); // (the same punch, not the one from last week)
          f.kick = arms.kick;
          f.jolt = arms.jolt;
          f.bent = [0, 0];
          f.tick(dt, { pose: /block|gun/.test(arms.auto) ? arms.auto : null, gun: arms.gun3 });
        }
        a.gaze = gazing();
        if (a.person) a.person.next = 0;
        return fn(a);
      } finally {
        a.gaze = null;
        for (const m of a.top) m.visible = false;
        both.forEach((arm, i) => {
          arm.g.visible = shown[i];
          ARM.forEach((k, j) => (arm[k] = was[i][j]));
        });
        if (skin) a.mesh.material = skin;
        a.body.rotation.copy(turn);
        arms.also.busy = true;
        if (a.person) a.person.next = 0; // (your shoulders reach for other arms when it's you looking at them: body3d.js solve())
      }
    },
    /** You've just put something on (the boutique): don't wait for the next look at your clothes. */
    redress() {
      checkT = 0;
      hurry = true;
    },
  };
}
