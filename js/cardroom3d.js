// 🃏🎪 What a power-up card leaves in the game's own room: a real thing that pops up where it happened,
// hangs about, and goes. (The card itself jumping out at you is cardfx3d.js; this is the set of brass
// scales that lands on the blackjack table while it does.)
//
//   const props = new CardRoom(stage);                  stage: any room built on Stage3D (kitchen3d.js)
//   props.prep('scales');                               its shader and shape, ready before it's needed
//   props.pop('scales', { at, size: 0.5, secs: 2.4 })   up it comes, round it goes, and away
//   props.swarm('heart', { n: 7, size: 0.1, path })     several of them for as long as you like; returns stop()
//
// The props are the cards' own (cardprops3d.js): one mesh each, one material between them.
// And they're only decoration: if one of them can't be made, it isn't there, and the game goes on.

import * as THREE from 'three';
import { propShape } from './cardprops3d.js';

const calm = () => document.body.classList.contains('reduce-motion');
const clamp01 = (t) => Math.min(1, Math.max(0, t));
const spring = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : 1 + 2.7 * Math.pow(t - 1, 3) + 1.7 * Math.pow(t - 1, 2));
const shapes = new Map();
const shape = (name) => shapes.get(name) ?? shapes.set(name, propShape(name)).get(name);
const lost = (name, e) => console.warn(`card prop: no ${name} tonight`, e);

export class CardRoom {
  constructor(stage) {
    this.stage = stage;
    this.mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.2 });
    this.ready = new Map(); // what's been through the compiler → a promise
    this.swarms = new Set();
    this.t = 0;
    (stage.afterUpdate ??= []).push((dt) => this.update(dt));
  }
  /** Compile it (alone: `n` 0; as a swarm of n) with nobody looking. Never throws: a prop can't stop a game. */
  prep(name, n = 0) {
    const key = n ? 'swarm' : 'one'; // (whatever the shape, it's the same shader)
    try {
      const geo = shape(name);
      if (!this.ready.has(key)) {
        const g = new THREE.Group();
        g.add(n ? new THREE.InstancedMesh(geo, this.mat, n) : new THREE.Mesh(geo, this.mat));
        const job = typeof this.stage.ready === 'function' ? this.stage.ready(g) : null;
        this.ready.set(key, Promise.resolve(job).catch(() => {}));
      }
    } catch (e) {
      lost(name, e);
    }
    return this.ready.get(key) ?? Promise.resolve();
  }
  /**
   * One of them. at: where (the room's own units); from: where it starts; spin: turns; face: which way
   * it ends up looking; move(mesh, u): your own ideas about how it moves. Resolves when it's gone (or
   * never came).
   */
  pop(name, how) {
    return this.show(name, how).catch((e) => lost(name, e));
  }
  async show(name, { at, from = null, size = 0.5, secs = 2.4, spin = 1, face = 0, rise = 0.12, move = null } = {}) {
    await this.prep(name);
    const { stage } = this;
    const m = new THREE.Mesh(shape(name), this.mat);
    m.position.copy(from ?? at);
    m.scale.setScalar(0.001);
    stage.scene.add(m);
    const still = calm();
    return new Promise((res) =>
      stage.tween(
        secs,
        (u) => {
          const s = u * secs;
          const k = clamp01(s / 0.45);
          const out = clamp01((s - secs + 0.35) / 0.35);
          m.scale.setScalar(Math.max(0.001, size * (still ? k : spring(k)) * (1 - out * out)));
          if (from) m.position.lerpVectors(from, at, 1 - Math.pow(1 - clamp01(s / 0.6), 3));
          else m.position.copy(at);
          if (!still) {
            m.position.y += Math.sin(clamp01(s / 0.6) * Math.PI) * rise + Math.sin(s * 2.2) * rise * 0.12;
            m.rotation.y = face + (1 - Math.pow(1 - clamp01(s / 1.1), 3)) * spin * Math.PI * 2 + Math.sin(s * 1.6) * 0.12;
          } else m.rotation.y = face;
          move?.(m, u);
        },
        () => {
          m.removeFromParent();
          res();
        }
      )
    );
  }
  /** n of them at once, each on its own way: path(i, t, dummy) puts one where it goes (scale 0: not there). */
  swarm(name, { n = 7, path }) {
    const s = { stopped: false, mesh: null, path, n };
    this.prep(name, n).then(() => {
      if (s.stopped) return;
      s.mesh = new THREE.InstancedMesh(shape(name), this.mat, n);
      s.mesh.frustumCulled = false;
      this.stage.scene.add(s.mesh);
      this.swarms.add(s);
      this.update(0);
    }).catch((e) => {
      s.mesh?.removeFromParent();
      this.swarms.delete(s);
      lost(name, e);
    });
    return () => {
      s.stopped = true;
      s.mesh?.removeFromParent();
      s.mesh?.dispose();
      this.swarms.delete(s);
    };
  }
  update(dt) {
    this.t += dt;
    const d = (this.dummy ??= new THREE.Object3D());
    for (const s of this.swarms) {
      for (let i = 0; i < s.n; i++) {
        d.position.set(0, 0, 0);
        d.rotation.set(0, 0, 0);
        d.scale.setScalar(1);
        s.path(i, this.t, d);
        d.scale.setScalar(Math.max(0.0001, d.scale.x));
        d.updateMatrix();
        s.mesh.setMatrixAt(i, d.matrix);
      }
      s.mesh.instanceMatrix.needsUpdate = true;
    }
  }
}
