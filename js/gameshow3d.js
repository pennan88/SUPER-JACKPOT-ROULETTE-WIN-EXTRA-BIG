// 🎡 WHEEL OF MISFORTUNE, in 3D: Studio 7. A giant upright prize wheel with chunky pegs, a rubber
// flapper and chasing bulbs, sweeping studio lights, two bleachers of cardboard-cutout audience
// (cheaper than people, and they never ask for the bathroom), an APPLAUSE sign, a podium for you,
// and the host, Chip Chipperson, in sequins, with hair you could lose a microphone in.
// Round 2 brings on three Daves with briefcases. Sometimes a goat wanders through. It's live TV.

import * as THREE from 'three';
import { Stage3D, texFrom } from './kitchen3d.js';
import { buildAvatar, animateAvatar } from './avatar.js';
import { buildDave } from './dave.js';
import { WEDGES, PEGS } from './gameshow-math.js';

const lerp = THREE.MathUtils.lerp;
const TAU = Math.PI * 2;
const std = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...extra });
function mesh(geo, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  return m;
}
const box = (w, h, d, mat, x, y, z) => mesh(new THREE.BoxGeometry(w, h, d), mat, x, y, z);
function paint(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  return c;
}
const calm = () => document.body.classList.contains('reduce-motion');

const R = 1.9; // the wheel's radius
const HUB = new THREE.Vector3(0, 2.55, -0.6);
const MIN_TRAVEL = 60; // pegs: every spin goes round at least once and a quarter
const DECEL = 30; // pegs/s²: how a free wheel slows (the real stop is worked out to land on the prize)
const DAVE_X = [-1.7, 0, 1.7];
// Chip Chipperson: sequins, big blond hair, a mustache you could hang a coat on, and a gold mic
export const HOST_LOOK = { skin: '#e0ac69', hair: 'afro', hairColor: '#e8c46a', facial: 'mustache', face: 'grin', top: 'sequin', shirt: '#ff2d9a', pants: '#241034', shoes: '#e8c35a', held: 'mic', build: 'regular' };

export class Studio extends Stage3D {
  constructor(container, look) {
    super(container, 40);
    const s = this.scene;
    this.renderer.shadowMap.enabled = true;
    s.background = new THREE.Color(0x0a0620);
    s.fog = new THREE.Fog(0x0a0620, 12, 26);
    s.add(new THREE.HemisphereLight(0xc8b8ff, 0x1a0830, 0.5));
    const key = new THREE.SpotLight(0xfff4e0, 120, 22, 0.5, 0.5, 1.2);
    key.position.set(0, 9, 6);
    key.target.position.copy(HUB);
    key.castShadow = true;
    s.add(key, key.target);
    // the spotlight on you
    this.spot = new THREE.SpotLight(0xffffff, 60, 14, 0.28, 0.4, 1.2);
    this.spot.position.set(3.2, 8, 3);
    this.spot.target.position.set(3.2, 0, 1);
    s.add(this.spot, this.spot.target);
    // three coloured lights sweeping over the stage
    this.sweep = [0xff2d9a, 0x2de0ff, 0xffd23f].map((c, i) => {
      const l = new THREE.SpotLight(c, 70, 18, 0.32, 0.6, 1.3);
      l.position.set((i - 1) * 4, 7.5, 3);
      s.add(l, l.target);
      return l;
    });
    this.buildSet();
    this.buildWheel();
    this.buildAudience();

    this.host = buildAvatar(HOST_LOOK);
    this.host.root.scale.setScalar(0.85);
    this.host.root.position.set(-3, 1.46 * 0.85, 1);
    this.host.root.rotation.y = 0.45;
    s.add(this.host.root);
    this.me = buildAvatar(look);
    this.me.root.scale.setScalar(0.85);
    this.me.root.position.set(3.2, 1.46 * 0.85, 1.1);
    this.me.root.rotation.y = -0.45;
    s.add(this.me.root);

    this.theta = 0; // the wheel's turn, in pegs, clockwise
    this.spinning = null; // { v0, a, t, d, from, onTick, onDone }
    this.flap = 0;
    this.talking = false; // Chip's free arm waves when he talks
    this.mePose = null;
    this.crowd = 'idle'; // idle | cheer | boo
    this.goatWalk = null;
    this.daves = [];
    this.dropGeo = new THREE.SphereGeometry(0.04, 8, 6); // Dave's sweat, shared by every drop
    this.dropMat = new THREE.MeshStandardMaterial({ color: 0x9ad8ff, roughness: 0.1, transparent: true, opacity: 0.85 });
    this.focus = new THREE.Vector3(0, 2.2, 0);
    this.lookY = 2.2;
    this.bubble = null; // Chip's speech bubble (a DOM element), kept over his head
  }

  buildSet() {
    const s = this.scene;
    // a shiny black floor with neon rings
    const floorTex = texFrom(paint(512, 512, (g) => {
      g.fillStyle = '#120a24';
      g.fillRect(0, 0, 512, 512);
      for (let r = 40; r < 256; r += 36) {
        g.strokeStyle = r % 72 < 36 ? 'rgba(255, 45, 154, 0.6)' : 'rgba(45, 224, 255, 0.5)';
        g.lineWidth = 4;
        g.beginPath();
        g.arc(256, 256, r, 0, TAU);
        g.stroke();
      }
    }), this.renderer);
    const floor = mesh(new THREE.CircleGeometry(16, 64), new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.25, metalness: 0.4 }));
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    s.add(floor);
    // the back wall: a curtain of tinsel
    const tinsel = texFrom(paint(256, 256, (g) => {
      g.fillStyle = '#2a0f4a';
      g.fillRect(0, 0, 256, 256);
      for (let x = 0; x < 256; x += 3) {
        g.fillStyle = `hsla(${280 + Math.random() * 60}, 80%, ${30 + Math.random() * 40}%, 0.9)`;
        g.fillRect(x, 0, 2, 256);
      }
    }), this.renderer);
    tinsel.wrapS = THREE.RepeatWrapping;
    tinsel.repeat.set(6, 1);
    s.add(mesh(new THREE.PlaneGeometry(26, 9), new THREE.MeshStandardMaterial({ map: tinsel, metalness: 0.7, roughness: 0.35 }), 0, 4.5, -4));
    // your podium, with a name card that says what the producers call everyone
    const card = texFrom(paint(256, 128, (g) => {
      g.fillStyle = '#ffd23f';
      g.fillRect(0, 0, 256, 128);
      g.fillStyle = '#3a1004';
      g.font = '900 54px Georgia, serif';
      g.textAlign = 'center';
      g.fillText('YOU', 128, 86);
    }), this.renderer);
    const pod = std(0x8a4bff, { metalness: 0.5, roughness: 0.3 });
    const podium = box(1.1, 1.05, 0.7, [pod, pod, pod, pod, new THREE.MeshBasicMaterial({ map: card }), pod], 3.2, 0.52, 1.75);
    podium.castShadow = true;
    s.add(podium);
    // the APPLAUSE sign, which the audience obeys absolutely
    const sign = paint(512, 128, (g) => {
      g.fillStyle = '#300';
      g.fillRect(0, 0, 512, 128);
      g.strokeStyle = '#ff3c3c';
      g.lineWidth = 8;
      g.strokeRect(6, 6, 500, 116);
      g.fillStyle = '#ff5050';
      g.font = '900 78px Georgia, serif';
      g.textAlign = 'center';
      g.fillText('APPLAUSE', 256, 92);
    });
    this.signMat = new THREE.MeshStandardMaterial({ color: 0x331111, map: texFrom(sign, this.renderer), emissive: 0xffffff, emissiveMap: texFrom(sign, this.renderer), emissiveIntensity: 0.05 });
    const frame = std(0x111111, { metalness: 0.6 });
    s.add(box(2.0, 0.5, 0.12, [frame, frame, frame, frame, this.signMat, frame], -2.9, 4.35, -1.2));
  }

  buildWheel() {
    const s = this.scene;
    const gold = std(0xffc94a, { metalness: 1, roughness: 0.25 });
    // the stand: two legs and a base
    for (const side of [-1, 1]) {
      const leg = box(0.18, 2.8, 0.18, gold, side * 0.9, 1.15, -0.85);
      leg.rotation.z = side * 0.32;
      s.add(leg);
    }
    s.add(box(2.6, 0.18, 0.9, std(0x2a1640, { metalness: 0.5 }), 0, 0.09, -0.8));

    const face = texFrom(paint(1024, 1024, (g) => {
      const c = 512;
      const ang = (p) => -Math.PI / 2 + (p / PEGS) * TAU; // clockwise from the top
      for (const w of WEDGES) {
        g.beginPath();
        g.moveTo(c, c);
        g.arc(c, c, 510, ang(w.start), ang(w.end));
        g.closePath();
        g.fillStyle = w.color;
        g.fill();
        g.strokeStyle = '#ffe9a8';
        g.lineWidth = 6;
        g.stroke();
        // the label runs along the radius, from the hub outwards
        g.save();
        g.translate(c, c);
        g.rotate(ang((w.start + w.end) / 2));
        const across = ((w.pegs / PEGS) * TAU * 400) | 0; // how wide the wedge is, where the text sits
        const text = w.pegs > 1 ? `${w.label} ${w.emoji}` : w.label;
        let size = Math.min(54, across * 0.62);
        g.font = `900 ${size}px Georgia, serif`;
        while (g.measureText(text).width > 360 && size > 12) g.font = `900 ${(size -= 2)}px Georgia, serif`;
        g.fillStyle = w.ink;
        g.textAlign = 'right';
        g.textBaseline = 'middle';
        g.fillText(text, 490, 2);
        g.restore();
      }
    }), this.renderer);
    const wheel = (this.wheel = new THREE.Group());
    wheel.position.copy(HUB);
    s.add(wheel);
    const disc = mesh(new THREE.CircleGeometry(R, 96), new THREE.MeshStandardMaterial({ map: face, roughness: 0.4 }), 0, 0, 0.11); // just in front of the backing's face (0.1), or they z-fight
    wheel.add(disc);
    const back = mesh(new THREE.CylinderGeometry(R + 0.06, R + 0.06, 0.2, 64), std(0x3a1a5a, { metalness: 0.5 }));
    back.rotation.x = Math.PI / 2;
    wheel.add(back);
    wheel.add(mesh(new THREE.TorusGeometry(R + 0.04, 0.07, 10, 96), gold, 0, 0, 0.1));
    const hub = mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.16, 32), gold, 0, 0, 0.18);
    hub.rotation.x = Math.PI / 2;
    wheel.add(hub);
    // the pegs, one on every wedge line (and in between), right at the rim
    const pegGeo = new THREE.CylinderGeometry(0.035, 0.035, 0.22, 10);
    const chrome = std(0xeeeeee, { metalness: 1, roughness: 0.15 });
    for (let p = 0; p < PEGS; p++) {
      const a = (p / PEGS) * TAU;
      const peg = mesh(pegGeo, chrome, Math.sin(a) * (R - 0.08), Math.cos(a) * (R - 0.08), 0.2);
      peg.rotation.x = Math.PI / 2;
      wheel.add(peg);
    }
    // chasing bulbs round the rim (they don't spin with the wheel)
    this.bulbs = [];
    const bulbGeo = new THREE.SphereGeometry(0.07, 10, 8);
    for (let i = 0; i < 32; i++) {
      const a = (i / 32) * TAU;
      const m = new THREE.MeshStandardMaterial({ color: 0xfff0c0, emissive: 0xffd070, emissiveIntensity: 1 });
      const b = mesh(bulbGeo, m, HUB.x + Math.sin(a) * (R + 0.22), HUB.y + Math.cos(a) * (R + 0.22), HUB.z + 0.05);
      s.add(b);
      this.bulbs.push(m);
    }
    // the flapper: a red rubber tongue at the top, pivoting from above, slapped by every peg
    const flapper = (this.flapper = new THREE.Group());
    flapper.position.set(HUB.x, HUB.y + R + 0.3, HUB.z + 0.3);
    const tongue = mesh(new THREE.ConeGeometry(0.13, 0.5, 4), std(0xe01030, { roughness: 0.4 }), 0, -0.25, 0);
    tongue.rotation.x = Math.PI; // point down into the pegs
    flapper.add(tongue);
    flapper.add(mesh(new THREE.SphereGeometry(0.09, 12, 8), gold));
    s.add(flapper);
  }

  buildAudience() {
    const s = this.scene;
    const bleacher = std(0x241034, { metalness: 0.3 });
    this.fans = [];
    const shirts = ['#ff2d9a', '#2de0ff', '#ffd23f', '#7bc96f', '#ff9a3d', '#ffffff', '#8a4bff'];
    const skins = ['#ffdbac', '#f1c27d', '#e0ac69', '#c68642', '#8d5524'];
    for (const side of [-1, 1]) {
      for (let row = 0; row < 2; row++) {
        s.add(box(1.0, 0.4 + row * 0.5, 5.2, bleacher, side * (5.1 + row * 0.95), 0.2 + row * 0.25, 0.4));
        for (let i = 0; i < 5; i++) {
          // a cardboard cutout: a smiling person, painted on, with a stick at the back
          const tex = texFrom(paint(128, 192, (g) => {
            g.fillStyle = shirts[(Math.random() * shirts.length) | 0];
            g.beginPath();
            g.ellipse(64, 170, 52, 60, 0, Math.PI, 0);
            g.fill();
            g.fillStyle = skins[(Math.random() * skins.length) | 0];
            g.beginPath();
            g.arc(64, 72, 38, 0, TAU);
            g.fill();
            g.fillStyle = '#1c120c';
            g.fillRect(48, 62, 7, 9);
            g.fillRect(73, 62, 7, 9);
            g.lineWidth = 5;
            g.strokeStyle = '#7a1d1d';
            g.beginPath();
            g.arc(64, 82, 16, 0.15 * Math.PI, 0.85 * Math.PI);
            g.stroke();
          }), this.renderer);
          const cut = mesh(new THREE.PlaneGeometry(0.75, 1.12), new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.9 }));
          const fan = new THREE.Group();
          fan.position.set(side * (5.1 + row * 0.95), 0.95 + row * 0.5, -1.4 + i * 1.0);
          fan.rotation.y = -side * 1.1;
          cut.position.y = 0.3;
          fan.add(cut);
          s.add(fan);
          this.fans.push({ g: fan, y: fan.position.y, phase: Math.random() * TAU });
        }
      }
    }
  }

  // ---------- 🎡 the wheel ----------
  /** Your finger is on the wheel: it follows you (pegs, clockwise), ticking as it goes. */
  nudge(d, onTick) {
    if (this.spinning) return;
    const before = Math.floor(this.theta);
    this.theta += d;
    if (Math.floor(this.theta) !== before) (this.flap = 1), onTick?.(0.3);
  }

  /**
   * Let go at v0 pegs/s. It slows like a heavy wheel would, but the stopping point is worked out so
   * the flapper ends on `target` (pegs clockwise from the top of the wheel's face: the prize).
   */
  spin(v0, target, onTick, onDone) {
    const natural = Math.max(MIN_TRAVEL, (v0 * v0) / (2 * DECEL));
    // where the wheel must stop: the face's `target` under the flapper, i.e. theta ≡ -target
    const end0 = this.theta + natural;
    const want = (((-target - end0) % PEGS) + PEGS) % PEGS;
    const d = natural + want;
    this.spinning = { v0, a: (v0 * v0) / (2 * d), d, t: 0, from: this.theta, onTick, onDone };
  }

  // ---------- 🐐 the goat ----------
  goat(onBleat) {
    if (!this.goatMesh) {
      const g = (this.goatMesh = new THREE.Group());
      const fur = std(0xf2ede0, { roughness: 1 });
      const dark = std(0x3a2a1a);
      g.add(box(0.75, 0.38, 0.34, fur, 0, 0.62, 0));
      const head = (this.goatHead = new THREE.Group());
      head.position.set(0.42, 0.85, 0);
      head.add(box(0.3, 0.22, 0.2, fur, 0.08, 0, 0));
      head.add(box(0.08, 0.14, 0.05, dark, 0.2, -0.16, 0)); // the beard
      for (const z of [-0.07, 0.07]) {
        const horn = mesh(new THREE.ConeGeometry(0.035, 0.2, 6), dark, -0.02, 0.17, z);
        horn.rotation.z = 0.5;
        head.add(horn);
        head.add(box(0.03, 0.03, 0.03, dark, 0.14, 0.04, z * 1.2)); // eyes, sideways, judging you
      }
      g.add(head);
      this.goatLegs = [[-0.27, -0.11], [-0.27, 0.11], [0.27, -0.11], [0.27, 0.11]].map(([x, z]) => {
        const leg = new THREE.Group();
        leg.position.set(x, 0.45, z);
        leg.add(box(0.07, 0.45, 0.07, fur, 0, -0.22, 0));
        g.add(leg);
        return leg;
      });
      g.traverse((o) => o.isMesh && (o.castShadow = true));
      this.scene.add(g);
    }
    this.goatMesh.visible = true;
    this.goatMesh.position.set(-7, 0, 2.6);
    this.goatWalk = { paused: 0, bleated: false, onBleat };
  }

  // ---------- 💼 three Daves with briefcases ----------
  bringDaves() {
    this.daves.forEach((d) => this.scene.remove(d.a.root));
    this.daves = DAVE_X.map((x, i) => {
      const a = buildDave();
      a.root.scale.setScalar(0.6);
      a.root.position.set(8 + i * 1.5, 0.9, 2.2);
      a.mug.visible = false; // hands full: one briefcase each, by order of the producers
      const num = texFrom(paint(128, 96, (g) => {
        g.fillStyle = '#4a2a12';
        g.fillRect(0, 0, 128, 96);
        g.fillStyle = '#ffd23f';
        g.font = '900 64px Georgia, serif';
        g.textAlign = 'center';
        g.fillText(String(i + 1), 64, 72);
      }), this.renderer);
      const leather = std(0x4a2a12, { roughness: 0.5 });
      const brief = new THREE.Group();
      brief.add(box(0.62, 0.44, 0.16, [leather, leather, leather, leather, new THREE.MeshStandardMaterial({ map: num }), leather], 0, 0, 0));
      brief.add(mesh(new THREE.TorusGeometry(0.08, 0.02, 6, 12, Math.PI), std(0xffc94a, { metalness: 1 }), 0, 0.22, 0));
      brief.position.set(0, -1.32, 0.22);
      a.armR.g.add(brief);
      this.scene.add(a.root);
      return { a, x, brief, mood: 'nervous', sign: null, drops: [] };
    });
    this.daves.forEach((d, i) => {
      const from = d.a.root.position.x;
      this.tween(1.6 + i * 0.25, (k) => (d.a.root.position.x = lerp(from, d.x, 1 - (1 - k) ** 2)));
    });
  }

  /** Dave `i` opens his briefcase: ×10 (he dabs), ×1 (he shrugs) or an IOU (in his own handwriting). */
  openCase(i, value) {
    const d = this.daves[i];
    if (!d) return;
    const text = value === 0 ? 'IOU' : `×${value}`;
    const tex = texFrom(paint(256, 128, (g) => {
      g.fillStyle = value === 10 ? '#ffd23f' : value === 1 ? '#fff4d6' : '#f4f0e0';
      g.fillRect(0, 0, 256, 128);
      g.fillStyle = value === 0 ? '#2d5aa8' : '#3a1004';
      g.font = value === 0 ? 'italic 900 70px "Comic Sans MS", cursive' : '900 84px Georgia, serif';
      g.textAlign = 'center';
      g.fillText(text, 128, 96);
      if (!value) {
        g.font = 'italic 20px "Comic Sans MS", cursive';
        g.fillText('- Dave', 200, 120);
      }
    }), this.renderer);
    const sign = mesh(new THREE.PlaneGeometry(1.0, 0.5), new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }));
    sign.position.set(d.x, 2.75, 2.3);
    sign.scale.setScalar(0.01);
    this.scene.add(sign);
    d.sign = sign;
    this.tween(0.45, (k) => sign.scale.setScalar(Math.max(0.01, Math.sin(k * 2.2) * 1.15)));
    d.mood = value === 10 ? 'dab' : value === 1 ? 'shrug' : 'sorry';
  }

  // ---------- 🎬 every frame ----------
  update(dt, t) {
    // the wheel
    const sp = this.spinning;
    if (sp) {
      const T = sp.v0 / sp.a;
      sp.t = Math.min(T, sp.t + dt);
      const before = Math.floor(this.theta);
      this.theta = sp.from + sp.v0 * sp.t - 0.5 * sp.a * sp.t * sp.t;
      if (Math.floor(this.theta) !== before) {
        this.flap = 1;
        sp.onTick?.(1 - sp.t / T);
      }
      if (sp.t >= T) {
        this.spinning = null;
        sp.onDone?.();
      }
    }
    this.wheel.rotation.z = (-this.theta / PEGS) * TAU;
    this.flap = Math.max(0, this.flap - dt * 7);
    this.flapper.rotation.z = Math.sin(this.flap * Math.PI * 0.5) * 0.55;
    // bulbs chase (or just glow, for reduced motion)
    this.bulbs.forEach((m, i) => (m.emissiveIntensity = calm() ? 0.9 : (i + Math.floor(t * 8)) % 4 === 0 ? 1.6 : 0.35));
    this.sweep.forEach((l, i) => {
      const a = calm() ? i - 1 : Math.sin(t * 0.7 + i * 2.1) * 1.4;
      l.target.position.set(a * 2.2, 0, 1 + Math.cos(t * 0.5 + i) * (calm() ? 0 : 1.5));
    });

    // Chip: mic in his left hand, the right one never stops selling
    const h = this.host;
    animateAvatar(h, t);
    if (this.talking) h.armR.g.rotation.set(-0.4 + Math.sin(t * 5) * 0.25, 0, 0.5 + Math.sin(t * 3.3) * 0.35);
    h.armL.g.rotation.set(-1.25, 0, -0.35); // the mic, under the mustache
    if (this.talking) h.head.rotation.x = Math.sin(t * 14) * 0.04;
    // you
    animateAvatar(this.me, t, this.mePose ? { emote: this.mePose } : undefined);

    // the audience: bouncing on cue, or sinking with disappointment
    this.fans.forEach((f) => {
      const hop = this.crowd === 'cheer' ? Math.abs(Math.sin(t * (calm() ? 4 : 9) + f.phase)) * (calm() ? 0.08 : 0.22) : 0;
      f.g.position.y = lerp(f.g.position.y, f.y + hop - (this.crowd === 'boo' ? 0.2 : 0), 1 - Math.exp(-dt * 12));
      f.g.rotation.z = lerp(f.g.rotation.z, this.crowd === 'boo' ? Math.sin(f.phase) * 0.25 : 0, 1 - Math.exp(-dt * 5));
    });

    // the goat walks in, stops dead centre, bleats, and leaves when it feels like it
    const gw = this.goatWalk;
    if (gw) {
      const g = this.goatMesh;
      if (gw.paused > 0) gw.paused -= dt;
      else g.position.x += dt * 1.6;
      if (!gw.bleated && g.position.x >= 0) {
        gw.bleated = true;
        gw.paused = 1.6;
        gw.onBleat?.();
      }
      const walking = gw.paused <= 0;
      this.goatLegs.forEach((l, i) => (l.rotation.z = walking ? Math.sin(t * 10 + (i % 2) * Math.PI) * 0.4 : 0));
      this.goatHead.rotation.z = walking ? Math.sin(t * 5) * 0.08 : 0.3; // looks up at the camera
      if (g.position.x > 7.5) (g.visible = false), (this.goatWalk = null);
    }

    // the Daves
    this.daves.forEach((d, i) => {
      const a = d.a;
      a.body.rotation.z = Math.sin(t * 1.5 + i) * 0.04;
      a.armL.g.rotation.set(0, 0, 0);
      a.armR.g.rotation.set(-0.35, 0, 0.1);
      a.head.rotation.set(0, Math.sin(t * 0.8 + i) * 0.2, 0);
      a.headMat.color.setHex(d.mood === 'nervous' ? 0xf59a7d : 0xf1c27d);
      if (d.mood === 'dab') {
        a.armR.g.rotation.set(0, 0, 2.4);
        a.armL.g.rotation.set(-1.7, 0, -1.25);
        a.head.rotation.set(0.5, -0.3, 0.3);
      } else if (d.mood === 'shrug') {
        a.armL.g.rotation.set(0, 0, -0.7);
        a.armR.g.rotation.set(0, 0, 0.7);
      } else if (d.mood === 'sorry') a.head.rotation.set(0.45, 0, 0);
      // sweat: a drop now and then off a nervous Dave's forehead
      if (d.mood === 'nervous' && Math.random() < dt * 2.5) {
        const drop = mesh(this.dropGeo, this.dropMat);
        drop.position.set(a.root.position.x + (Math.random() - 0.5) * 0.3, 2.15, 2.45);
        this.scene.add(drop);
        const y0 = drop.position.y;
        this.tween(0.7, (k) => (drop.position.y = y0 - k * k * 1.4), () => this.scene.remove(drop));
      }
    });

    this.signMat.emissiveIntensity = lerp(this.signMat.emissiveIntensity, this.applause ? 1.4 : 0.05, 1 - Math.exp(-dt * 12));

    // the camera: on the wheel for round 1, down on the Daves for round 2; portrait phones step back
    const narrow = Math.max(0, 1.2 - this.camera.aspect) * 3;
    this.focus.y = lerp(this.focus.y, this.lookY, 1 - Math.exp(-dt * 2));
    this.camera.position.set(Math.sin(t * 0.25) * (calm() ? 0 : 0.3), 2.7 + narrow * 0.2, 8.6 + narrow);
    this.camera.lookAt(this.focus);

    // Chip's speech bubble rides over his head
    if (this.bubble) {
      const v = new THREE.Vector3();
      h.head.getWorldPosition(v);
      v.y += 0.75;
      v.project(this.camera);
      const w = this.container.clientWidth;
      const ht = this.container.clientHeight;
      const half = Math.min(150, w * 0.42);
      this.bubble.style.left = `${Math.max(half + 8, Math.min(w - half - 8, ((v.x + 1) / 2) * w))}px`;
      this.bubble.style.top = `${Math.max(120, ((1 - v.y) / 2) * ht)}px`;
    }
  }
}
