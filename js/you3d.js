// 🧍 YOU, in the casino: your own character (your style from the phone) under the camera. Look down
// and there you are: your shirt, your shoes, your hands. It walks when you walk and sits when you
// sit down at a game. Other people in your friends room are built the same way (others3d.js).

import * as THREE from 'three';
import { buildAvatar, disposeAvatar } from './avatar.js';
import { EYE_H, FLOOR, allWings, frameHooks, world, wingAt } from './world.js';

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

/** A person-sized avatar for the hall. head: false leaves off what you'd see from inside it. */
export function figure(look, { head = true } = {}) {
  const a = buildAvatar(look);
  a.root.scale.setScalar(AV_K);
  a.root.traverse((o) => {
    if (o.isMesh) o.castShadow = true;
  });
  if (!head) {
    // the neck, the hood, the collar: right under your eyes, you'd see their insides (back on in third person)
    a.top = [a.head, ...a.body.children.filter((m) => m !== a.head && m.position.y >= 1.45 && !m.isGroup)];
    for (const m of a.top) m.visible = false;
  }
  return a;
}

/**
 * Pose an avatar: walking (phase, how much), or sitting. root at the hips.
 * @param walk  0..1 how hard it's walking
 */
export function pose(a, t, { walk = 0, phase = 0, sit = 0, hands = 0 }) {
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
 */
// is (x, z) inside a wall or a pillar (fpcontrols.js shapes; a stool or a table the camera just goes
// over), with a little room for the lens
function inside(c, p) {
  if (c.circle) return c.circle[2] >= 2.5 && Math.hypot(p.x - c.circle[0], p.z - c.circle[1]) < c.circle[2] + 0.8;
  const [cx, cz, hw, hd] = c.rect;
  return Math.min(hw, hd) <= 1.6 && Math.abs(p.x - cx) < hw + 0.8 && Math.abs(p.z - cz) < hd + 0.8;
}

export function startBody({ look, hidden = () => false }) {
  const W = world();
  let a = null;
  let lookKey = '';
  let phase = 0;
  let sit = 0;
  const last = new THREE.Vector3();
  const fwd = new THREE.Vector3();
  const tmp = new THREE.Vector3();

  // New clothes (or a tattoo you woke up with): the new you is put together in a spare moment and
  // its shaders compiled in the background, and only then swapped in. The old you stands in till
  // then. (Built there and then, on the frame, it was a hitch right as you came round.)
  let making = '';
  function dress() {
    const l = look();
    const key = JSON.stringify(l);
    if (key === lookKey && a) return void (making = ''); // (and whatever was on its way isn't wanted)
    if (key === making) return;
    if (!a) {
      wear(figure(l, { head: false }), key);
      // (your head's hidden till you press B: its shaders go in now, in the background, not on that frame)
      try {
        W.renderer.compileAsync(a.root, W.camera, W.scene).catch(() => {});
      } catch {
        // (no compileAsync: it's compiled when it's first drawn)
      }
      return;
    }
    making = key;
    const later = window.requestIdleCallback ? (fn) => requestIdleCallback(fn, { timeout: 1000 }) : (fn) => setTimeout(fn, 30);
    later(() => {
      if (making !== key) return;
      const b = figure(l, { head: false });
      const swap = () => {
        if (making !== key) return disposeAvatar(b); // (changed again meanwhile: that one's on its way)
        making = '';
        wear(b, key);
      };
      try {
        W.renderer.compileAsync(b.root, W.camera, W.scene).then(swap, swap);
      } catch {
        swap(); // (no compileAsync: it's compiled when it's first drawn)
      }
    });
  }
  function wear(b, key) {
    if (a) {
      W.scene.remove(a.root);
      disposeAvatar(a);
    }
    a = b;
    lookKey = key;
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
    if (!a.root.visible) return;
    // phone out: your hands are the phone's (phone3d.js), so these two stay down out of the way
    const phoneUp = document.body.classList.contains('phone-on');
    a.armL.g.visible = a.armR.g.visible = !phoneUp;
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
    a.root.rotation.y = yaw + Math.PI;
    // walking: how fast your feet are going
    const speed = dt > 0 ? tmp.copy(W.fp.pos).sub(last).setY(0).length() / dt : 0;
    last.copy(W.fp.pos);
    const walk = (onStool && w.seat > 0.5) || sofa > 0.5 ? 0 : Math.min(1, speed / 22);
    phase += dt * (3 + speed * 0.16) * (walk > 0.05 ? 1 : 0);
    sit += ((onStool && !standing && w.seat > 0.5 ? 1 : sofa) - sit) * Math.min(1, dt * 6);
    pose(a, performance.now() / 1000, { walk, phase, sit });

    // 🎥 third person: the camera steps back behind you (not through a wall), and there's your head
    const third = view.third && !w && !phoneUp && !W.fp.frozen;
    for (const m of a.top) m.visible = third;
    if (!third) return;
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

  return {
    get avatar() {
      return a;
    },
  };
}
