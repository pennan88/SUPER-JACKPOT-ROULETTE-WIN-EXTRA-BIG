// 🥚🐲 Who's moved in next to Dragon Rush: the egg you get with a power-up card, on its own little
// heap of coins on a stand left of the cabinet. A light comes on round the stand for every so many spins; it
// glows, it rocks, it cracks, and then there's a baby dragon. She sits up there and watches your
// reels, and once a day she flies over to a good win and breathes it twice the size. (Also in here:
// the present the Dragon's Gift card drops on your bonus.)
// Everything she's made of came with the machine (treasure.js), so she costs no new shaders.

import * as THREE from 'three';
import { FLOOR_Y, SEAT } from './dragonplan.js';
import { carved, finish, finished } from './treasure.js';
import { propShape } from './cardprops3d.js';
import { roomColliders } from './world.js';
import { warm } from './props3d.js';

const AT = [-4.4, FLOOR_Y, 0.95]; // the stand
const TOP = 3.75; // …and its height
const BEADS = 20;
const LINKS = 15;
const GAP = 0.135; // from one bit of her to the next
const UP = new THREE.Vector3(0, 1, 0);
const calm = () => document.body.classList.contains('reduce-motion');
const clamp01 = (t) => Math.min(1, Math.max(0, t));
const smooth = (t) => t * t * (3 - 2 * t);

export class DragonPet {
  /** @param machine  the DragonRush3D she lives by */
  constructor(machine) {
    this.m = machine;
    this.k = 0; // how far along the egg is (0..1)
    this.baby = false;
    this.group = null;
    this.t = 0;
    this.cry = 0; // her mouth: open, closing
    this.gifts = [];
    (machine.afterUpdate ??= []).push((dt) => this.update(dt));
  }
  get here() {
    return !!this.group?.visible;
  }

  build() {
    if (this.group) return;
    const { scene } = this.m;
    const g = (this.group = new THREE.Group());
    g.position.set(...AT);
    g.rotation.y = Math.atan2(SEAT.eye[0] - AT[0], SEAT.eye[2] - AT[2]) * 0.8; // (turned to your stool)
    // the stand: black lacquer with gold rings
    const lacquer = new THREE.MeshStandardMaterial({ color: 0x3a050a, roughness: 0.14 });
    const gold = new THREE.MeshStandardMaterial({ color: 0xd9a04c, metalness: 1, roughness: 0.27 });
    const turned = (pts, mat) => g.add(new THREE.Mesh(new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), 36), mat));
    turned([[0, 0], [0.72, 0], [0.72, 0.16], [0.5, 0.3], [0.3, 0.7], [0.24, 1.5], [0.27, 2.6], [0.42, 3.3], [0.66, 3.55], [0.7, TOP], [0, TOP]], lacquer);
    for (const [r, y, w] of [[0.72, 0.16, 0.035], [0.27, 0.95, 0.03], [0.28, 2.6, 0.035], [0.7, TOP, 0.04]]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(r, w, 8, 40).rotateX(Math.PI / 2), gold);
      ring.position.y = y;
      g.add(ring);
    }
    // the lights round it: how long till it hatches
    this.beads = new THREE.InstancedMesh(new THREE.SphereGeometry(0.045, 10, 8), new THREE.MeshBasicMaterial({ toneMapped: false }), BEADS);
    const at = new THREE.Matrix4();
    for (let i = 0; i < BEADS; i++) {
      // (from the front round to the front: the first one's lit where you can see it)
      const a = ((i + 0.5) / BEADS) * Math.PI * 2;
      this.beads.setMatrixAt(i, at.makeTranslation(Math.sin(a) * 0.71, TOP - 0.13, Math.cos(a) * 0.71));
      this.beads.setColorAt(i, new THREE.Color(0.05, 0.02, 0.02));
    }
    g.add(this.beads);
    // a nest of coins
    const nest = new THREE.InstancedMesh(carved('coin'), finish(), 54);
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    for (let i = 0; i < 54; i++) {
      const a = i * 2.39996;
      const r = 0.2 + 0.42 * Math.sqrt((i % 27) / 27);
      const lift = 0.05 + (i > 26 ? 0.07 : 0) + (r > 0.42 ? 0.06 : 0);
      nest.setMatrixAt(i, at.compose(new THREE.Vector3(Math.sin(a) * r, TOP + lift, Math.cos(a) * r), q.setFromEuler(e.set(Math.sin(i * 3.1) * 0.5, a, Math.cos(i * 1.7) * 0.5)), new THREE.Vector3(1, 1, 1)));
    }
    nest.computeBoundingSphere();
    g.add(nest);
    // the egg, whole and cracked
    this.shell = finish();
    this.egg = new THREE.Group();
    this.egg.position.y = TOP + 0.12;
    this.whole = new THREE.Mesh(carved('j:egg'), this.shell);
    this.cracked = new THREE.Mesh(carved('j:egg1'), this.shell);
    for (const m of [this.whole, this.cracked]) {
      m.position.y = 0.41 * 1.7;
      m.scale.setScalar(1.7);
      this.egg.add(m);
    }
    this.cracked.visible = false;
    g.add(this.egg);

    // 🐲 her: the big one's head and scales, very small. (Not in the stand's group: she flies.)
    this.her = new THREE.Group();
    this.skin = finish();
    this.head = new THREE.Group();
    this.head.add(new THREE.Mesh(carved('head'), this.skin), new THREE.Mesh(carved('jaw'), this.skin));
    this.head.scale.setScalar(0.72); // (all head, the way they are at that age)
    this.body = new THREE.InstancedMesh(carved('link'), finish(), LINKS);
    this.body.frustumCulled = false;
    // two wings she hasn't grown into
    const s = new THREE.Shape();
    s.moveTo(0, 0).quadraticCurveTo(0.12, 0.34, 0.5, 0.42).quadraticCurveTo(0.42, 0.28, 0.46, 0.17).quadraticCurveTo(0.34, 0.16, 0.32, 0.03).quadraticCurveTo(0.2, 0.06, 0.13, -0.05).lineTo(0, 0);
    const web = finished(new THREE.ExtrudeGeometry(s, { depth: 0.012, bevelEnabled: false, curveSegments: 5 }), { c: [0.75, 0.06, 0.02], r: 0.35, e: 0.12 });
    this.wings = [1, -1].map((side) => {
      const w = new THREE.Group();
      const m = new THREE.Mesh(web, this.skin);
      if (side < 0) m.rotation.y = Math.PI;
      w.add(m);
      this.her.add(w);
      return w;
    });
    this.her.add(this.head, this.body);
    this.p = Array.from({ length: LINKS + 1 }, () => new THREE.Vector3());
    this.look = new THREE.Vector3(0, 0, 1);

    // 🎁
    this.box = new THREE.Mesh(propShape('present'), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.34, metalness: 0.25 }));
    this.box.scale.setScalar(0.95);

    g.updateMatrixWorld(true);
    this.home = new THREE.Vector3(0, TOP, 0).applyMatrix4(g.matrixWorld);
    this.sit(1);
    // (all of it to the compiler first, then into the room)
    const all = new THREE.Group();
    all.add(g, this.her, this.box);
    const wing = this.m.wing;
    warm(all, { target: scene, planes: wing?.planes, camera: this.m.camera }).then(() => {
      g.visible = this.her.visible = this.box.visible = false;
      scene.add(g, this.her, this.box);
      this.ready = true;
      this.show();
    });
  }

  /** How it's getting on. on: you have the card; k: 0 (just moved in) … 1 (hatched). */
  set(on, k) {
    this.on = on;
    this.k = clamp01(k);
    if (on) this.build();
    if (this.ready) this.show();
  }
  show() {
    const { on, k } = this;
    if (on && !this.solid && this.m.wing) {
      this.solid = true;
      (this.m.wing.colliders ??= []).push(...roomColliders(this.m.wing, [{ circle: [AT[0], AT[2], 0.75] }]));
    }
    this.group.visible = !!on;
    if (!on) return void (this.her.visible = false);
    this.baby = k >= 1 && !this.hatching;
    this.her.visible = this.baby || !!this.out;
    this.egg.visible = !this.baby && !this.out;
    this.cracked.visible = k >= 0.75;
    this.whole.visible = !this.cracked.visible;
    const lit = Math.round(k * BEADS);
    for (let i = 0; i < BEADS; i++) this.beads.setColorAt(i, i < lit ? (this._on ??= new THREE.Color(1.6, 0.7, 0.16)) : (this._off ??= new THREE.Color(0.05, 0.02, 0.02)));
    this.beads.instanceColor.needsUpdate = true;
  }

  /** Sparks where they belong (they're the machine's, and it has units of its own). */
  spark(p, color, n, power = 1) {
    this.m.burst(this.m.rig.worldToLocal(p.clone()), color, n, power);
  }

  /** One more spin: it stirs. */
  stir() {
    this.rock = 1;
  }

  /** 🐣 Here she comes. */
  async hatch() {
    if (!this.ready) return;
    this.hatching = true;
    const p = this.home.clone().setY(this.home.y + 0.8);
    this.whole.visible = false;
    this.cracked.visible = true;
    const secs = calm() ? 500 : 2100;
    let next = 0;
    await this.m.tween(secs, (u) => {
      this.shaking = u;
      this.shell.userData.u.uGlow.value = 1 + u * 5;
      if (u > next) (next += 0.16), this.spark(p, '#ffb020', 8, 0.6), this.m.kick(0.05 + u * 0.1);
    });
    this.shaking = 0;
    this.out = 0.001;
    this.egg.visible = false;
    this.her.visible = true;
    this.cry = 1;
    this.spark(p, '#ff5a2a', 46, 1.5);
    this.spark(p, '#ffe08a', 40, 1.1);
    this.m.kick(0.4);
    await this.m.tween(calm() ? 300 : 1100, (u) => (this.out = u));
    this.out = 0;
    this.hatching = false;
    this.show();
  }

  /** ✨ She's off to the reels to breathe on a win. Resolves at the moment it's twice the size. */
  treat() {
    if (!this.ready || !this.baby || this.flying) return this.m.wait(300);
    if (calm()) {
      this.cry = 1;
      return this.m.wait(300);
    }
    const from = this.home.clone().add(new THREE.Vector3(0, 0.95, 0));
    // out over the deck, along the glass from one side to the other, and home over the top
    const way = new THREE.CatmullRomCurve3([from, new THREE.Vector3(-3.5, 1.9, 2.5), new THREE.Vector3(-1.5, 1.3, 2.3), new THREE.Vector3(0.6, 0.55, 2.2), new THREE.Vector3(1.9, 1.35, 2.2), new THREE.Vector3(0.5, 2.5, 2.4), new THREE.Vector3(-2.6, 2.6, 2.2), from.clone()]);
    this.flying = true;
    let hot = false;
    return new Promise((res) => {
      this.m
        .tween(3600, (u) => {
          const e = smooth(u);
          way.getPointAt(Math.min(1, e), this.p[0]);
          way.getTangentAt(Math.min(0.999, e), this.look);
          const fire = u > 0.24 && u < 0.62;
          if (fire) {
            this.cry = 1;
            this.look.lerp(this._in ??= new THREE.Vector3(0, -0.25, -1), 0.75).normalize(); // (she turns to the glass to do it)
            const p = this.p[0].clone().addScaledVector(this.look, 0.55);
            this.spark(p, Math.random() < 0.5 ? '#ff7a1a' : '#ffd23f', 5, 0.75);
          }
          if (!hot && u > 0.45) {
            hot = true;
            this.m.flash(new THREE.Vector3(0, 0, 0), '#ffb020', 7);
            this.m.kick(0.3);
            res();
          }
        })
        .then(() => {
          this.flying = false;
          this.settle = 1; // (and she wriggles back into her nest)
          res();
        });
    });
  }

  /** 🎁 A present for your bonus: down it comes, a bounce, and it bursts. */
  async gift() {
    this.build();
    const { box } = this;
    if (!this.ready) return;
    box.visible = true;
    const still = calm();
    await this.m.tween(still ? 700 : 1250, (u) => {
      // (three bounces, each one half the last)
      const f = u < 0.4 ? 1 - (u / 0.4) ** 2 : u < 0.72 ? 0.22 * (1 - ((u - 0.56) / 0.16) ** 2) : 0;
      box.position.set(0, 0.2 + (still ? 0 : f * 3.6), 2.0);
      box.rotation.set(0.1, still ? 0.3 : u * 5, u > 0.72 && !still ? Math.sin(u * 90) * 0.08 : 0);
      box.scale.setScalar(0.95 * (u > 0.72 ? 1 + (u - 0.72) * 0.8 : 1));
    });
    box.visible = false;
    for (const [c, n] of [['#ffd23f', 40], ['#ff3d6a', 26], ['#ffffff', 14]]) this.spark(box.position, c, n, 1.2);
    this.m.kick(0.25);
  }

  /** Her body where it lies when she's at home: curled up round the coins. */
  curl(i, out) {
    const a = -0.35 + i * 0.36;
    const r = i < 2 ? 0.16 + i * 0.12 : 0.44 - i * 0.004;
    const y = i === 0 ? 0.92 : i === 1 ? 0.72 : i === 2 ? 0.5 : Math.max(0.2, 0.4 - (i - 3) * 0.05);
    return out.set(Math.sin(a) * r, y, Math.cos(a) * r).applyAxisAngle(UP, this.group.rotation.y).add(this.home);
  }
  sit(k) {
    const v = (this._v ??= new THREE.Vector3());
    for (let i = 0; i <= LINKS; i++) this.p[i].lerp(this.curl(i, v), k);
  }

  update(dt) {
    if (!this.ready || !this.on) return;
    const t = (this.t += dt);
    const still = calm();
    if (this.egg.visible) {
      // the warmer it gets, the more it glows and the oftener it rocks
      const k = this.k;
      this.rock = Math.max(0, (this.rock ?? 0) - dt * 1.1);
      const beat = Math.pow(Math.max(0, Math.sin(t * (1.2 + k * 2.4))), 6);
      const jolt = still ? 0 : (this.rock * Math.sin(t * 19) * 0.09 + (k > 0.5 ? beat * 0.05 * k * Math.sin(t * 27) : 0)) + (this.shaking ? Math.sin(t * 46) * 0.12 * this.shaking : 0);
      this.egg.rotation.set(jolt * 0.6, 0.3, jolt);
      if (!this.shaking) this.shell.userData.u.uGlow.value = 0.7 + k * 1.3 + beat * (0.4 + k * 1.6);
    }
    if (!this.her.visible) return;
    const { p } = this;
    const v = (this._v ??= new THREE.Vector3());
    if (this.flying) {
      // each bit of her follows the one in front
      for (let i = 1; i <= LINKS; i++) {
        v.subVectors(p[i], p[i - 1]);
        const d = v.length() || 1;
        p[i].copy(p[i - 1]).addScaledVector(v, GAP / d);
      }
    } else {
      this.sit(this.settle > 0 ? 1 - Math.exp(-dt * 6) : 1);
      this.settle = Math.max(0, (this.settle ?? 0) - dt);
      if (!still) p[0].y += Math.sin(t * 1.7) * 0.02;
      // at home she looks at you, and at the reels when they're going
      const eye = (this._eye ??= new THREE.Vector3());
      if (this.m.cab.spinning || Math.sin(t * 0.37) > 0.75) eye.set(0, 0.7, 0.6);
      else eye.set(...SEAT.eye);
      this.look.lerp(eye.sub(p[0]).normalize(), 1 - Math.exp(-dt * 5)).normalize();
      if (!still && Math.random() < dt * 0.12) this.cry = 0.6;
    }
    const grow = this.out || 1;
    const m = (this._m ??= new THREE.Matrix4());
    const q = (this._q ??= new THREE.Quaternion());
    const s = (this._s ??= new THREE.Vector3());
    for (let i = 0; i < LINKS; i++) {
      m.lookAt(p[i], p[i + 1], UP);
      const r = (0.115 * Math.pow(1 - i / LINKS, 0.7) + 0.018) * (i === 0 ? 0.85 : 1) * grow;
      m.compose(v.lerpVectors(p[i], p[i + 1], 0.5), q.setFromRotationMatrix(m), s.set(r, r, GAP * 0.72 * grow));
      this.body.setMatrixAt(i, m);
    }
    this.body.instanceMatrix.needsUpdate = true;
    this.head.position.copy(p[0]).addScaledVector(this.look, 0.1);
    m.lookAt(v.copy(p[0]).add(this.look), p[0], UP);
    this.head.quaternion.setFromRotationMatrix(m).multiply((this._side ??= new THREE.Quaternion().setFromAxisAngle(UP, -Math.PI / 2)));
    this.head.scale.setScalar(0.72 * grow);
    this.cry = Math.max(0, this.cry - dt * 1.6);
    this.head.children[1].rotation.z = -0.05 - 0.4 * Math.min(1, this.cry * 2);
    this.skin.userData.u.uGlow.value = 1.3 + this.cry * 3;
    // her wings: folded at home, going like mad in the air
    m.lookAt(p[2], p[4], UP);
    q.setFromRotationMatrix(m);
    const flap = this.flying ? Math.sin(t * 34) * 0.75 : still ? 0.5 : 0.62 + Math.sin(t * 2.1) * 0.06 + this.cry * Math.sin(t * 30) * 0.3;
    this.wings.forEach((w, i) => {
      w.position.copy(p[3]).setY(p[3].y + 0.07 * grow);
      w.quaternion.copy(q);
      w.rotateZ((i ? -1 : 1) * flap);
      w.scale.setScalar(grow * 1.15);
    });
  }
}
