// 🐂 OL' PAYOUT, in 3D: a sawdust ring, a wall of hay bales, a red crash mat, a mirror ball for DISCO,
// and the bull itself: a retired slot cabinet welded onto a piston, with reels down its flanks, the
// lever for a tail and two chrome horns. You ride it, as your own character, in a loaner cowboy hat.

import * as THREE from 'three';
import { Stage3D, texFrom } from './kitchen3d.js';
import { buildAvatar, animateAvatar } from './avatar.js';

const lerp = THREE.MathUtils.lerp;
const std = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...extra });
function mesh(geo, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  return m;
}
const box = (w, h, d, mat, x, y, z) => mesh(new THREE.BoxGeometry(w, h, d), mat, x, y, z);
const cyl = (rt, rb, h, mat, x, y, z, seg = 20) => mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat, x, y, z);
function paint(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  return c;
}
const calm = () => document.body.classList.contains('reduce-motion');

const PIVOT_Y = 1.25; // the top of the piston, where the bull rocks
const SCALE = 0.62; // you, bull-sized
const HAY_X = 3.3; // where you land when it throws you
const LIGHTS = [0xffa040, 0xff2d9a, 0x2de0ff];

export class RodeoRing extends Stage3D {
  constructor(container, look) {
    super(container, 42);
    const s = this.scene;
    this.renderer.shadowMap.enabled = true;
    s.background = new THREE.Color(0x140b06);
    s.fog = new THREE.Fog(0x140b06, 11, 24);
    s.add(new THREE.HemisphereLight(0xffe2b0, 0x2a1408, 0.55));
    const key = new THREE.SpotLight(0xfff0d0, 90, 20, 0.55, 0.5, 1.2);
    key.position.set(1.5, 8, 4);
    key.target.position.set(0, 1, 0);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    s.add(key, key.target);
    // party lights round the ring: warm for BUCK MODE, pink and cyan for SPIN CYCLE, everything for DISCO
    this.party = LIGHTS.map((c, i) => {
      const l = new THREE.PointLight(c, 10, 12, 1.5);
      const a = (i / 3) * Math.PI * 2;
      l.position.set(Math.sin(a) * 4, 3.4, Math.cos(a) * 3 - 1);
      s.add(l);
      return l;
    });
    this.buildRing();
    this.buildBull();
    this.me = buildAvatar({ ...look, hat: look.hat || 'cowboy' }); // a loaner hat, if you came without one
    this.me.root.scale.setScalar(SCALE);
    // shortcut: finds the hat where avatar.js's buildHat puts it (0.34 up the head); update if that moves
    this.hat = this.me.head.children.find((o) => o.isGroup && o.position.y === 0.34) || null;
    this.lean = 0;
    this.warn = 0;
    this.stage = 0;
    this.riding = false;
    this.kick = 0;
    this.kickDir = 0;
    this.mount();
    this.focus = new THREE.Vector3(0, 1.75, 0);
    this.onTick = null;
  }

  buildRing() {
    const s = this.scene;
    const dust = texFrom(paint(256, 256, (g) => {
      g.fillStyle = '#8a6236';
      g.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 1800; i++) {
        g.fillStyle = `hsla(${28 + Math.random() * 16}, 50%, ${28 + Math.random() * 36}%, 0.6)`;
        g.fillRect(Math.random() * 256, Math.random() * 256, 2, 1 + Math.random() * 2);
      }
    }), this.renderer);
    dust.wrapS = dust.wrapT = THREE.RepeatWrapping;
    dust.repeat.set(6, 6);
    const floor = new THREE.Mesh(new THREE.CircleGeometry(14, 48), new THREE.MeshStandardMaterial({ map: dust, roughness: 1 }));
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    s.add(floor);
    s.add(cyl(2.4, 2.5, 0.3, std(0xb0202a, { roughness: 0.45 }), 0, 0.15, 0, 8)); // the crash mat. it smells of regret.

    // hay: a wall of bales round the back and sides, stacked two high in places, and a soft pile each side
    const hayTex = texFrom(paint(128, 64, (g) => {
      g.fillStyle = '#d4ad48';
      g.fillRect(0, 0, 128, 64);
      for (let i = 0; i < 260; i++) {
        const x = Math.random() * 128;
        const y = Math.random() * 64;
        g.strokeStyle = `rgba(${120 + Math.random() * 100}, ${90 + Math.random() * 60}, 30, 0.7)`;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + Math.random() * 14 - 7, y + Math.random() * 4 - 2);
        g.stroke();
      }
      g.fillStyle = 'rgba(90, 50, 20, 0.8)'; // the twine
      g.fillRect(30, 0, 4, 64);
      g.fillRect(94, 0, 4, 64);
    }), this.renderer);
    const hay = new THREE.MeshStandardMaterial({ map: hayTex, roughness: 1 });
    const bale = new THREE.BoxGeometry(1.2, 0.6, 0.65);
    for (let i = 0; i < 13; i++) {
      const a = ((i / 12) * 2 - 1) * 1.95; // -110° … 110°, round the back
      for (let row = 0; row < (i % 3 === 1 ? 2 : 1); row++) {
        const b = mesh(bale, hay, Math.sin(a) * 4.6, 0.3 + row * 0.6, -Math.cos(a) * 4.6);
        b.rotation.y = -a + (row ? 0.2 : 0);
        s.add(b);
      }
    }
    for (const side of [-1, 1]) {
      const pile = mesh(new THREE.SphereGeometry(1, 16, 10), hay, side * HAY_X, 0, 0.6);
      pile.scale.set(1.15, 0.45, 0.95);
      s.add(pile);
    }
    // the mirror ball: hides in the rafters until DISCO
    this.ball = mesh(new THREE.IcosahedronGeometry(0.45, 1), std(0xffffff, { metalness: 1, roughness: 0.05, flatShading: true }), 0, 8, -0.6);
    s.add(this.ball);
  }

  buildBull() {
    const s = this.scene;
    const chrome = std(0xdddddd, { metalness: 1, roughness: 0.2 });
    s.add(cyl(0.7, 0.85, 0.35, std(0x222226, { metalness: 0.6, roughness: 0.4 }), 0, 0.47, 0, 24)); // the base
    s.add(cyl(0.16, 0.16, 0.8, chrome, 0, 0.9, 0, 16)); // the piston
    const b = (this.bull = new THREE.Group());
    b.position.y = PIVOT_Y;
    s.add(b);
    b.add(box(0.9, 0.75, 1.9, std(0x2a1640, { metalness: 0.6, roughness: 0.35 }), 0, 0.2, 0)); // the cabinet, on its side
    // the reels, down both flanks, still lit
    const reels = texFrom(paint(256, 96, (g) => {
      g.fillStyle = '#fff8e6';
      g.fillRect(0, 0, 256, 96);
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      ['7', 'BAR', '7'].forEach((sym, i) => {
        g.fillStyle = sym === '7' ? '#c0182a' : '#161616';
        g.font = `900 ${sym === '7' ? 64 : 34}px Georgia, serif`;
        g.fillText(sym, 43 + i * 85, 52);
        g.fillStyle = '#2a1640';
        if (i) g.fillRect(i * 85, 0, 3, 96);
      });
    }), this.renderer);
    const reelMat = new THREE.MeshStandardMaterial({ map: reels, emissive: 0xffffff, emissiveMap: reels, emissiveIntensity: 0.35 });
    for (const side of [-1, 1]) {
      const p = mesh(new THREE.PlaneGeometry(1.35, 0.5), reelMat, side * 0.452, 0.2, 0);
      p.rotation.y = (side * Math.PI) / 2;
      b.add(p);
    }
    // the head: the cabinet's lit-up topper, with glowing eyes, chrome horns, and opinions
    const head = (this.head = new THREE.Group());
    head.position.set(0, 0.45, 0.95);
    b.add(head);
    const sign = texFrom(paint(256, 160, (g) => {
      g.fillStyle = '#ffb020';
      g.fillRect(0, 0, 256, 160);
      g.fillStyle = '#3a1004';
      g.font = '900 46px Georgia, serif';
      g.textAlign = 'center';
      g.fillText("OL'", 128, 62);
      g.fillText('PAYOUT', 128, 118);
    }), this.renderer);
    const topper = std(0x2a1640, { metalness: 0.6, roughness: 0.35 });
    head.add(mesh(new THREE.BoxGeometry(0.8, 0.55, 0.5), [topper, topper, topper, topper, new THREE.MeshBasicMaterial({ map: sign }), topper], 0, 0, 0.1));
    this.eyes = new THREE.MeshStandardMaterial({ color: 0x220000, emissive: 0x801010 });
    for (const side of [-1, 1]) {
      head.add(mesh(new THREE.SphereGeometry(0.06, 12, 8), this.eyes, side * 0.3, 0.19, 0.36));
      const horn = mesh(new THREE.ConeGeometry(0.07, 0.45, 12), chrome, side * 0.46, 0.25, 0.1);
      horn.rotation.z = -side * 1.1;
      head.add(horn);
    }
    // the tail: the old lever, still hoping someone pulls it
    const lever = (this.lever = new THREE.Group());
    lever.position.set(0, 0.35, -0.95);
    lever.add(cyl(0.025, 0.025, 0.6, chrome, 0, 0.3, 0, 8));
    lever.add(mesh(new THREE.SphereGeometry(0.08, 12, 8), std(0xff2030, { roughness: 0.3 }), 0, 0.62, 0));
    b.add(lever);
    // the saddle, and the horn you hang on to
    const leather = std(0x6b3514, { roughness: 0.7 });
    b.add(box(0.95, 0.12, 0.7, leather, 0, 0.63, -0.1));
    b.add(cyl(0.05, 0.06, 0.2, leather, 0, 0.78, 0.22, 10));
    this.seat = new THREE.Group();
    this.seat.position.set(0, 0.69, -0.1);
    b.add(this.seat);
  }

  /** Back in the saddle, hat on. */
  mount() {
    const a = this.me;
    this.seat.add(a.root);
    a.root.position.set(0, 0.12, 0);
    a.root.rotation.set(0, 0, 0);
    a.legs.forEach((l, i) => l.rotation.set(-0.35, 0, i ? 0.95 : -0.95)); // astride the cabinet
    if (this.hat) {
      a.head.add(this.hat);
      this.hat.position.set(0, 0.34, 0);
      this.hat.rotation.set(0, 0, 0);
      this.hat.scale.setScalar(1);
    }
    this.seat.rotation.z = 0;
    this.lean = this.warn = this.kick = 0;
    this.pose = 'ride';
  }

  /** The motor starts. */
  start() {
    this.mount();
    this.riding = true;
    this.stage = 0;
  }

  /** A buck lands (big: the one that throws you no matter what). */
  buck(dir, big = false) {
    this.kick = 1;
    this.kickDir = dir;
    if (!calm()) this.shake = big ? 0.5 : 0.12;
  }

  /** Thrown: you flop into the hay one way, your hat goes somewhere else entirely. */
  throwOff(dir) {
    this.riding = false;
    this.pose = 'fly';
    const a = this.me;
    this.scene.attach(a.root);
    const from = a.root.position.clone();
    const to = new THREE.Vector3(dir * HAY_X, 0.72, 0.6);
    this.tween(0.9, (k) => {
      a.root.position.lerpVectors(from, to, k);
      a.root.position.y += Math.sin(k * Math.PI) * 2.2;
      a.root.rotation.set((-k * Math.PI) / 2, 0, -dir * k * Math.PI * 2); // a full cartwheel, landing on your back
    }, () => (this.pose = 'flop'));
    if (!this.hat) return;
    this.scene.attach(this.hat);
    const h0 = this.hat.position.clone();
    const h1 = new THREE.Vector3(dir * (HAY_X + 0.4), 0.05, 2.1); // in front of the hay, in plain view
    this.tween(1.5, (k) => {
      this.hat.position.lerpVectors(h0, h1, k);
      this.hat.position.y += Math.sin(k * Math.PI) * 3.4;
      this.hat.rotation.set(k * 9, k * 4, k * 6);
    }, () => this.hat.rotation.set(0, 0, 0.25));
  }

  /** Cashed out: a hop off the side, and a little flex. */
  jumpOff() {
    this.riding = false;
    this.pose = 'fly';
    const a = this.me;
    this.scene.attach(a.root);
    a.legs.forEach((l) => l.rotation.set(0, 0, 0));
    const from = a.root.position.clone();
    const r0 = a.root.rotation.clone();
    const to = new THREE.Vector3(2.0, 1.46 * SCALE, 1.9); // feet on the sawdust, just off the mat
    this.tween(0.6, (k) => {
      a.root.position.lerpVectors(from, to, k);
      a.root.position.y += Math.sin(k * Math.PI) * 1.0;
      a.root.rotation.set(lerp(r0.x, 0, k), lerp(r0.y, -0.35, k), lerp(r0.z, 0, k));
    }, () => (this.pose = 'proud'));
  }

  update(dt, t) {
    this.onTick?.(dt);
    // the bull: a gentle canter, a lurch with every buck, swinging round in SPIN CYCLE
    const b = this.bull;
    const on = this.riding ? 1 : 0;
    const pace = 5 + this.stage * 1.5;
    this.kick = Math.max(0, this.kick - dt * 2.8);
    const k = Math.sin(this.kick * Math.PI);
    b.rotation.x = on * Math.sin(t * pace) * 0.05 - k * 0.32;
    b.rotation.z = -this.kickDir * k * 0.22;
    const swing = on && this.stage >= 1 ? Math.sin(t * (this.stage >= 2 ? 2 : 1.3)) * 0.65 : 0;
    b.rotation.y = lerp(b.rotation.y, swing, 1 - Math.exp(-dt * 4));
    b.position.y = PIVOT_Y + on * Math.abs(Math.sin(t * pace)) * 0.04 + k * 0.14;
    // the tell: it looks the way it's about to throw you, eyes blazing
    this.head.rotation.y = lerp(this.head.rotation.y, this.warn * 0.4, 1 - Math.exp(-dt * 10));
    this.eyes.emissive.setHex(this.warn ? 0xff2a2a : 0x801010);
    this.lever.rotation.x = -0.5 + on * Math.sin(t * pace * 1.3) * 0.3;

    // you
    const a = this.me;
    if (this.pose === 'ride') {
      this.seat.rotation.z = lerp(this.seat.rotation.z, -this.lean * 0.7, 1 - Math.exp(-dt * 14));
      animateAvatar(a, t);
      a.armR.g.rotation.set(0, 0, 2.5 + Math.sin(t * (this.riding ? 10 : 3)) * 0.3); // YEE-HAW
      a.armL.g.rotation.set(-0.9, 0, 0.25); // white knuckles on the saddle horn
    } else if (this.pose === 'flop') {
      animateAvatar(a, t);
      a.armL.g.rotation.set(0, 0, -1.3); // starfished in the hay
      a.armR.g.rotation.set(0, 0, 1.3);
      a.legs.forEach((l, i) => l.rotation.set(0, 0, i ? 0.4 : -0.4));
    } else if (this.pose === 'proud') animateAvatar(a, t, { emote: 'flex' });

    // the lights (DISCO flashes on the beat, unless you asked for less motion)
    const disco = on && this.stage >= 2;
    this.ball.position.y = lerp(this.ball.position.y, disco ? 4.6 : 8, 1 - Math.exp(-dt * 2));
    this.ball.rotation.y += dt * (disco ? 1.5 : 0.2);
    this.party.forEach((l, i) => {
      if (disco) {
        l.color.setHSL((t * (calm() ? 0.04 : 0.4) + i / 3) % 1, 1, 0.55);
        l.intensity = calm() ? 14 : Math.sin(t * 8 + i * 2) > 0 ? 18 : 6;
      } else {
        l.color.setHex(on && this.stage >= 1 ? LIGHTS[1 + (i % 2)] : LIGHTS[0]);
        l.intensity = 10;
      }
    });

    // the camera drifts, leans in as it gets wild, and follows you off the bull; portrait phones get
    // it a step back and aimed lower, so the scene clears the controls at the bottom
    const zoom = on * this.stage * 0.35;
    const narrow = Math.max(0, 1 - this.camera.aspect) * 2.5;
    this.focus.x = lerp(this.focus.x, this.pose === 'ride' ? 0 : a.root.position.x * 0.6, 1 - Math.exp(-dt * 3));
    this.focus.y = 1.75 - narrow * 0.6;
    this.camera.position.set(this.focus.x + Math.sin(t * 0.3) * 0.4, 3.2 - zoom * 0.2 + narrow * 0.3, 6.6 - zoom + narrow);
    this.camera.lookAt(this.focus);
  }
}
