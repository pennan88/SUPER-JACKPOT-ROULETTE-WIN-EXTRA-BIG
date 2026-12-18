// 🧍 YOU, in the casino: your own character (your style from the phone) under the camera. Look down
// and there you are: your shirt, your shoes, your hands. It walks when you walk and sits when you
// sit down at a game. Other people in your friends room are built the same way (others3d.js).

import * as THREE from 'three';
import { buildAvatar, disposeAvatar } from './avatar.js';
import { EYE_H, FLOOR, allWings, frameHooks, world } from './world.js';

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
    a.head.visible = false;
    // the neck, the hood, the collar: right under your eyes, you'd see their insides
    for (const m of a.body.children) if (m !== a.head && m.position.y >= 1.45 && !m.isGroup) m.visible = false;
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

/**
 * Your body. look(): your current style (it's rebuilt when you change clothes).
 * hidden(): true while something else is you (the phone's selfie, the dream, an overlay).
 */
export function startBody({ look, hidden = () => false }) {
  const W = world();
  let a = null;
  let lookKey = '';
  let phase = 0;
  let sit = 0;
  const last = new THREE.Vector3();
  const fwd = new THREE.Vector3();
  const tmp = new THREE.Vector3();

  function dress() {
    const l = look();
    const key = JSON.stringify(l);
    if (key === lookKey && a) return;
    lookKey = key;
    if (a) {
      W.scene.remove(a.root);
      disposeAvatar(a);
    }
    a = figure(l, { head: false });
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
    const onStool = !!(w && w.seatSpot);
    const standing = !onStool || w.seatStand; // (a spot you stand at: the pong table, the bull's block)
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
    // standing: feet on the carpet, whatever the camera's bob is doing
    if (standing) a.root.position.y = FLOOR + AV_SOLE * AV_K;
    a.root.rotation.y = yaw + Math.PI;
    // walking: how fast your feet are going
    const speed = dt > 0 ? tmp.copy(W.fp.pos).sub(last).setY(0).length() / dt : 0;
    last.copy(W.fp.pos);
    const walk = onStool && w.seat > 0.5 ? 0 : Math.min(1, speed / 22);
    phase += dt * (3 + speed * 0.16) * (walk > 0.05 ? 1 : 0);
    sit += ((onStool && !standing && w.seat > 0.5 ? 1 : 0) - sit) * Math.min(1, dt * 6);
    pose(a, performance.now() / 1000, { walk, phase, sit });
  });

  return {
    get avatar() {
      return a;
    },
  };
}
