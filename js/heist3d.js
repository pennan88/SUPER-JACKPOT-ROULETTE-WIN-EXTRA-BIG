// 🦹 DAVE'S BIG SCORE, in 3D: three sets in one scene, side by side, and the camera hops between
// them. A marble service corridor full of red lasers (you, in a balaclava, running), the vault door
// with its roulette-numbered dial, and the aisle out past the slots, where Grandma's mobility
// scooter weaves round security, the waiter and one extremely committed wet-floor sign.

import * as THREE from 'three';
import { Stage3D, texFrom } from './kitchen3d.js';
import { buildAvatar, animateAvatar, DEFAULT_LOOK } from './avatar.js';
import { buildDave } from './dave.js';
import { BEAM_SPEED, gapX, jumpH, ACT_T, STEP, NUMS, LANES, SCOOT_SPEED } from './heist-math.js';

const lerp = THREE.MathUtils.lerp;
const ease = (dt, k) => 1 - Math.exp(-dt * k);
const calm = () => document.body.classList.contains('reduce-motion');
const std = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...extra });
function mesh(geo, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  return m;
}
function paint(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  return c;
}

const VAULT_X = 60; // the sets, far enough apart that the fog hides each from the others
const AISLE_X = 120;
const SCALE = 0.5; // you, corridor-sized
const FEET = 1.53 * SCALE; // root height that puts your shoes on the floor
const LOW_Y = 0.3;
const HIGH_Y = 1.4;
const REDS = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
export const GRANDMA = { ...DEFAULT_LOOK, skin: '#f1c27d', hair: 'bun', hairColor: '#d9d9d9', face: 'grin', top: 'bathrobe', shirt: '#b8a0d8', glasses: 'monocle', build: 'slim', hat: 'balaclava' };
const GUARD = { ...DEFAULT_LOOK, skin: '#8d5524', hair: 'buzz', top: 'tux', shirt: '#1f1f24', glasses: 'shutters', hat: 'cap', face: 'cool', build: 'big' };
const WAITER = { ...DEFAULT_LOOK, skin: '#e0ac69', hair: 'short', hairColor: '#1c120c', facial: 'mustache', top: 'tux', neck: 'bowtie', face: 'shock' };

export class HeistScene extends Stage3D {
  /** look: your character; crew: { grandma, marco, date }; laserSpeed from the crew's perks. */
  constructor(container, look, crew, laserSpeed = 1) {
    super(container, 55);
    const s = this.scene;
    s.background = new THREE.Color(0x07070c);
    s.fog = new THREE.Fog(0x07070c, 10, 30);
    s.add(new THREE.HemisphereLight(0xc8d0ff, 0x201018, 0.9));
    this.alarm = new THREE.PointLight(0xff2030, 0, 30, 1.2); // follows the camera, louder with heat
    s.add(this.alarm);
    this.laserSpeed = laserSpeed;
    this.crew = crew;
    this.mode = 'lasers';
    this.heat = 0;
    this.busted = false;
    this.me = buildAvatar({ ...look, hat: 'balaclava', held: null, back: null });
    this.me.root.scale.setScalar(SCALE);
    this.me.root.rotation.y = Math.PI; // running away from the camera
    this.buildCorridor();
    this.buildVault();
    this.buildAisle();
    this.c = null; // the corridor's maths (heist-math.js), set by heist.js
    this.g = null; // the getaway's
    this.dialAngle = 0;
    this.locked = 0;
    this.focus = new THREE.Vector3();
    this.setMode('lasers');
  }

  // ---------- 🔦 the corridor ----------
  buildCorridor() {
    const s = this.scene;
    const tiles = texFrom(paint(128, 128, (g) => {
      g.fillStyle = '#1c1c24';
      g.fillRect(0, 0, 128, 128);
      g.fillStyle = '#26262f';
      g.fillRect(2, 2, 60, 60);
      g.fillRect(66, 66, 60, 60);
    }), this.renderer);
    tiles.wrapS = tiles.wrapT = THREE.RepeatWrapping;
    tiles.repeat.set(2, 20);
    this.tiles = tiles;
    const floor = mesh(new THREE.PlaneGeometry(4, 40), new THREE.MeshStandardMaterial({ map: tiles, roughness: 0.3, metalness: 0.4 }), 0, 0, -14);
    floor.rotation.x = -Math.PI / 2;
    s.add(floor);
    const wall = std(0x2a2430, { roughness: 0.4, metalness: 0.2 });
    for (const side of [-1, 1]) {
      const w = mesh(new THREE.PlaneGeometry(40, 3.2), wall, side * 2, 1.6, -14);
      w.rotation.y = (-side * Math.PI) / 2;
      s.add(w);
    }
    // ceiling strip lights, rushing past
    this.strips = [];
    const glow = new THREE.MeshBasicMaterial({ color: 0xcfe0ff });
    for (let i = 0; i < 10; i++) {
      const l = mesh(new THREE.BoxGeometry(1.2, 0.05, 0.4), glow, 0, 3.1, -i * 4);
      s.add(l);
      this.strips.push(l);
    }
    this.beamMat = new THREE.MeshBasicMaterial({ color: 0xff2030 });
    this.glowMat = new THREE.MeshBasicMaterial({ color: 0xff2030, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false });
    this.beams = new THREE.Group();
    s.add(this.beams);
  }

  /** One laser: a thin hot core in a soft red glow, lying along x (rotate it for a wall). */
  laser(len) {
    const g = new THREE.Group();
    const core = mesh(new THREE.CylinderGeometry(0.025, 0.025, len, 6), this.beamMat);
    const halo = mesh(new THREE.CylinderGeometry(0.09, 0.09, len, 8), this.glowMat);
    core.rotation.z = halo.rotation.z = Math.PI / 2;
    g.add(core, halo);
    return g;
  }

  /** heist.js hands over the corridor's maths: a 3D beam for every planned one. */
  setCorridor(c) {
    this.c = c;
    this.beams.clear();
    for (const b of c.beams) {
      const g = new THREE.Group();
      if (b.kind === 'wall') {
        // two blocks of vertical lasers, with the gap between them sliding left and right
        g.userData.blocks = [-1, 1].map(() => {
          const block = new THREE.Group();
          for (let i = 0; i < 8; i++) {
            const l = this.laser(3);
            l.rotation.z = Math.PI / 2;
            l.position.set(i * 0.3, 1.5, 0);
            block.add(l);
          }
          g.add(block);
          return block;
        });
      } else {
        const l = this.laser(4);
        l.position.y = b.kind === 'low' ? LOW_Y : HIGH_Y;
        g.add(l);
      }
      g.userData.beam = b;
      this.beams.add(g);
    }
  }

  // ---------- 🔐 the vault ----------
  buildVault() {
    const s = this.scene;
    const steel = std(0x9aa3ad, { metalness: 0.9, roughness: 0.3 });
    const back = mesh(new THREE.BoxGeometry(14, 9, 0.5), std(0x3a3540, { roughness: 0.8 }), VAULT_X, 3, -1);
    s.add(back);
    const door = mesh(new THREE.CylinderGeometry(2.4, 2.4, 0.5, 48), steel, VAULT_X, 2.6, -0.5);
    door.rotation.x = Math.PI / 2;
    s.add(door);
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const bolt = mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.1, 12), std(0xd8dde2, { metalness: 1, roughness: 0.2 }), VAULT_X + Math.cos(a) * 2.15, 2.6 + Math.sin(a) * 2.15, -0.2);
      bolt.rotation.x = Math.PI / 2;
      s.add(bolt);
    }
    // the dial: roulette numbers round the edge (red, black, and one green zero)
    const face = texFrom(paint(512, 512, (g) => {
      g.fillStyle = '#16161a';
      g.beginPath();
      g.arc(256, 256, 256, 0, Math.PI * 2);
      g.fill();
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = '800 30px Georgia, serif';
      for (let n = 0; n < NUMS; n++) {
        const a = n * STEP - Math.PI / 2; // n sits n steps clockwise of the top: turn the dial n steps anticlockwise to bring it up
        g.save();
        g.translate(256 + Math.cos(a) * 215, 256 + Math.sin(a) * 215);
        g.rotate(a + Math.PI / 2);
        g.fillStyle = n === 0 ? '#2ecc71' : REDS.has(n) ? '#ff4a5a' : '#f2f2f2';
        g.fillText(String(n), 0, 0);
        g.restore();
        g.strokeStyle = 'rgba(255,255,255,0.5)';
        g.lineWidth = 3;
        g.beginPath();
        g.moveTo(256 + Math.cos(a) * 248, 256 + Math.sin(a) * 248);
        g.lineTo(256 + Math.cos(a) * 236, 256 + Math.sin(a) * 236);
        g.stroke();
      }
      const grad = g.createRadialGradient(256, 236, 10, 256, 256, 170);
      grad.addColorStop(0, '#d8dde2');
      grad.addColorStop(1, '#5a636c');
      g.fillStyle = grad;
      g.beginPath();
      g.arc(256, 256, 170, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#16161a';
      g.font = '900 34px Georgia, serif';
      g.fillText('CLUB', 256, 236);
      g.fillText('JACKPOT', 256, 276);
    }), this.renderer);
    this.dial = new THREE.Group();
    this.dial.position.set(VAULT_X, 2.6, 0.03);
    this.dial.add(mesh(new THREE.CircleGeometry(1.1, 64), new THREE.MeshStandardMaterial({ map: face, roughness: 0.35, metalness: 0.3 })));
    const knob = mesh(new THREE.CylinderGeometry(0.28, 0.32, 0.3, 24), std(0x2a2a30, { metalness: 0.8, roughness: 0.3 }), 0, 0, 0.15);
    knob.rotation.x = Math.PI / 2;
    this.dial.add(knob);
    s.add(this.dial);
    const pointer = mesh(new THREE.ConeGeometry(0.11, 0.26, 3), std(0xffd34d, { metalness: 1, roughness: 0.25, emissive: 0x553300 }), VAULT_X, 3.82, 0.08);
    pointer.rotation.z = Math.PI;
    s.add(pointer);
    // three lamps over the door: one goes green per number
    this.lamps = [-0.6, 0, 0.6].map((x) => {
      const m = std(0x400a0a, { emissive: 0xff2020, emissiveIntensity: 0.6 });
      s.add(mesh(new THREE.SphereGeometry(0.16, 16, 12), m, VAULT_X + x, 5.4, -0.6));
      return m;
    });
    const spot = new THREE.SpotLight(0xfff0d0, 60, 14, 0.6, 0.5, 1.2);
    spot.position.set(VAULT_X + 1, 6, 5);
    spot.target.position.set(VAULT_X, 2.6, 0);
    s.add(spot, spot.target);
  }

  // ---------- 🛵 the aisle ----------
  buildAisle() {
    const s = this.scene;
    const carpet = texFrom(paint(128, 128, (g) => {
      g.fillStyle = '#5a0f1e';
      g.fillRect(0, 0, 128, 128);
      g.strokeStyle = '#d4a43a';
      g.lineWidth = 4;
      g.beginPath();
      g.arc(64, 64, 34, 0, Math.PI * 2);
      g.stroke();
      g.fillStyle = '#1b6b6b';
      for (const [x, y] of [[0, 0], [128, 0], [0, 128], [128, 128], [64, 64]]) {
        g.beginPath();
        g.arc(x, y, 14, 0, Math.PI * 2);
        g.fill();
      }
    }), this.renderer);
    carpet.wrapS = carpet.wrapT = THREE.RepeatWrapping;
    carpet.repeat.set(3, 24);
    this.carpet = carpet;
    const floor = mesh(new THREE.PlaneGeometry(6, 48), new THREE.MeshStandardMaterial({ map: carpet, roughness: 1 }), AISLE_X, 0, -18);
    floor.rotation.x = -Math.PI / 2;
    s.add(floor);
    // slot machines down both sides, rushing past, still flashing at nobody
    this.slots = [];
    const cab = std(0x2a1640, { metalness: 0.6, roughness: 0.35 });
    for (let i = 0; i < 16; i++) {
      const side = i % 2 ? 1 : -1;
      const g = new THREE.Group();
      g.add(mesh(new THREE.BoxGeometry(0.9, 1.9, 0.8), cab, 0, 0.95, 0));
      const screen = std(0x000000, { emissive: new THREE.Color().setHSL(Math.random(), 1, 0.5), emissiveIntensity: 1.2 });
      const sc = mesh(new THREE.PlaneGeometry(0.62, 0.5), screen, -side * 0.451, 1.3, 0);
      sc.rotation.y = (-side * Math.PI) / 2;
      g.add(sc);
      g.position.set(AISLE_X + side * 3.4, 0, -Math.floor(i / 2) * 3);
      s.add(g);
      this.slots.push({ g, screen });
    }
    const top = new THREE.PointLight(0xffd8a0, 30, 16, 1.2);
    top.position.set(AISLE_X, 5, 1);
    s.add(top);

    // the getaway vehicle: a red mobility scooter with a basket (for the loot)
    const sc = (this.scooter = new THREE.Group());
    sc.position.set(AISLE_X, 0, 0);
    const red = std(0xc0182a, { metalness: 0.4, roughness: 0.35 });
    const black = std(0x16161a, { roughness: 0.8 });
    sc.add(mesh(new THREE.BoxGeometry(0.7, 0.18, 1.5), red, 0, 0.28, 0));
    for (const [x, z] of [[-0.32, 0.55], [0.32, 0.55], [-0.32, -0.55], [0.32, -0.55]]) {
      const w = mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.1, 16), black, x, 0.16, z);
      w.rotation.z = Math.PI / 2;
      sc.add(w);
    }
    sc.add(mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.9, 8), black, 0, 0.75, -0.62));
    sc.add(mesh(new THREE.BoxGeometry(0.7, 0.05, 0.05), black, 0, 1.2, -0.62));
    sc.add(mesh(new THREE.BoxGeometry(0.5, 0.3, 0.35), std(0xd9b25a, { roughness: 1 }), 0, 1.0, -0.85)); // the basket
    this.bag = mesh(new THREE.SphereGeometry(0.2, 12, 10), std(0x8a6a3a, { roughness: 1 }), 0, 1.25, -0.85);
    sc.add(this.bag);
    this.flag = mesh(new THREE.PlaneGeometry(0.3, 0.2), new THREE.MeshBasicMaterial({ color: 0xff7a1a, side: THREE.DoubleSide }), 0.12, 1.9, 0.7);
    sc.add(this.flag, mesh(new THREE.CylinderGeometry(0.01, 0.01, 1.2, 4), black, 0, 1.4, 0.7));
    s.add(sc);
    // the driver: Grandma (in her own balaclava), or, if you left her out of it, Dave
    this.driver = this.crew.grandma ? buildAvatar(GRANDMA) : buildDave();
    this.driver.root.scale.setScalar(this.crew.grandma ? 0.42 : 0.36);
    this.driver.root.rotation.y = Math.PI;
    this.driver.root.position.set(0, 0.95, -0.15);
    this.driver.legs.forEach((l) => l.rotation.set(-1.4, 0, 0));
    sc.add(this.driver.root);
    // and Dave, if Grandma's driving, sprinting ahead with the other bag. he always gets away.
    if (this.crew.grandma) {
      this.runner = buildDave();
      this.runner.root.scale.setScalar(0.4);
      this.runner.root.rotation.y = Math.PI;
      this.runner.root.position.set(AISLE_X, 0.7, -9);
      s.add(this.runner.root);
    }
    // what's in the way: a few of each, reused as the aisle rushes past
    const sign = texFrom(paint(128, 160, (g) => {
      g.fillStyle = '#ffd400';
      g.fillRect(0, 0, 128, 160);
      g.fillStyle = '#111';
      g.font = '900 54px sans-serif';
      g.textAlign = 'center';
      g.fillText('⚠', 64, 66);
      g.font = '900 22px sans-serif';
      g.fillText('WET', 64, 108);
      g.fillText('FLOOR', 64, 138);
    }), this.renderer);
    const signMat = new THREE.MeshStandardMaterial({ map: sign, side: THREE.DoubleSide, roughness: 0.5 });
    const make = {
      guard: () => {
        const a = buildAvatar(GUARD);
        a.root.scale.setScalar(0.5);
        a.root.position.y = FEET;
        a.armL.g.rotation.set(0, 0, -1.2); // arms out: you shall not pass
        a.armR.g.rotation.set(0, 0, 1.2);
        return a.root;
      },
      waiter: () => {
        const a = buildAvatar(WAITER);
        a.root.scale.setScalar(0.5);
        a.root.position.y = FEET;
        a.armL.g.rotation.set(-1.5, 0, 0);
        const tray = mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.04, 20), std(0xd8dde2, { metalness: 1, roughness: 0.2 }), 0, -1, 0.3);
        tray.add(mesh(new THREE.CylinderGeometry(0.07, 0.05, 0.3, 10), std(0xffbe3c, { transparent: true, opacity: 0.8 }), 0.1, 0.17, 0));
        a.armL.g.add(tray);
        return a.root;
      },
      sign: () => {
        const g = new THREE.Group();
        for (const side of [-1, 1]) {
          const p = mesh(new THREE.PlaneGeometry(0.6, 0.85), signMat, 0, 0.4, side * 0.14);
          p.rotation.x = side * 0.3;
          g.add(p);
        }
        return g;
      },
    };
    this.pool = {};
    for (const kind of Object.keys(make)) {
      this.pool[kind] = Array.from({ length: 5 }, () => {
        const o = make[kind]();
        o.visible = false;
        s.add(o);
        return o;
      });
    }
  }

  /** heist.js hands over the getaway's maths: each obstacle gets a body from the pool. */
  setGetaway(g) {
    this.g = g;
    const n = { guard: 0, waiter: 0, sign: 0 };
    for (const ob of g.obstacles) ob.obj = this.pool[ob.kind][n[ob.kind]++ % 5];
  }

  // ---------- 🎬 cues from heist.js ----------
  setMode(mode) {
    this.mode = mode;
    this.beams.visible = mode === 'lasers';
    if (mode === 'lasers') {
      this.scene.add(this.me.root);
      this.me.root.position.set(0, FEET, 0);
    } else if (mode === 'getaway') {
      this.scooter.add(this.me.root); // riding pillion, holding on for dear life
      this.me.root.position.set(0, 0.92, 0.35);
      this.me.root.rotation.set(0, Math.PI, 0);
      this.me.root.scale.setScalar(0.4);
      this.me.legs.forEach((l) => l.rotation.set(-1.4, 0, 0));
      this.me.body.rotation.set(0, 0, 0);
    }
  }

  /** A laser got you, or you hit something: flash and shake. */
  hit() {
    this.flash = 1;
    if (!calm()) this.shake = 0.35;
  }

  /** The dial found the right number: a tiny shake, as if something heavy moved inside. */
  click() {
    if (!calm()) this.shake = Math.max(this.shake, 0.12);
    this.nudge = 1;
  }

  /** A lamp goes green. */
  lock(i) {
    this.lamps[i]?.emissive.setHex(0x20ff60);
    this.lamps[i]?.color.setHex(0x0a400a);
    if (!calm()) this.shake = 0.25;
  }

  /** Caught: red and blue lights, and everything stops. */
  bust() {
    this.busted = true;
  }

  update(dt, t) {
    this.onTick?.(dt);
    const a = this.me;
    this.flash = Math.max(0, (this.flash || 0) - dt * 2.5);
    this.nudge = Math.max(0, (this.nudge || 0) - dt * 6);
    // the alarm: a red glow that throbs harder with the heat (and blue too, once you're caught)
    const throb = calm() ? 0.6 : 0.5 + 0.5 * Math.sin(t * (this.busted ? 10 : 6));
    this.alarm.intensity = this.flash * 40 + (this.heat / 100) * 25 * throb + (this.busted ? 30 : 0);
    if (this.busted) this.alarm.color.setHex(Math.sin(t * 10) > 0 || calm() ? 0xff2030 : 0x2050ff);

    if (this.mode === 'lasers') {
      const c = this.c;
      const run = this.busted ? 0 : 1;
      this.tiles.offset.y += dt * 2.2 * run;
      for (const l of this.strips) {
        l.position.z += dt * 9 * run;
        if (l.position.z > 4) l.position.z -= 40;
      }
      if (c) {
        // you: sidestep, jump, duck, and run like your deposit depends on it
        a.root.position.x = lerp(a.root.position.x, c.x, ease(dt, 18));
        const k = c.act ? Math.min(1, c.actT / ACT_T) : 0;
        const duck = c.act === 'duck' ? Math.sin(Math.PI * k) : 0;
        a.root.position.y = FEET + jumpH(c) * 0.9 - duck * 0.5;
        a.body.rotation.x = duck * 1.1;
        const stride = Math.sin(t * 14) * 0.8 * run * (c.act ? 0.3 : 1);
        a.legs[0].rotation.x = stride;
        a.legs[1].rotation.x = -stride;
        a.armL.g.rotation.set(-stride * 0.8, 0, -0.1);
        a.armR.g.rotation.set(stride * 0.8, 0, 0.1);
        a.head.rotation.set(0, 0, 0);
        // the beams, coming at you
        for (const g of this.beams.children) {
          const b = g.userData.beam;
          const z = -(b.at - c.t) * BEAM_SPEED * this.laserSpeed;
          g.visible = z > -32 && z < 3;
          if (!g.visible) continue;
          g.position.z = z;
          if (b.kind === 'wall') {
            const gx = gapX(b, c.t);
            const [L, R] = g.userData.blocks;
            L.position.x = gx - 0.45 - 2.1;
            R.position.x = gx + 0.45;
          }
        }
      }
      this.focus.set(a.root.position.x * 0.5, 1.2, -6);
      this.camera.position.set(a.root.position.x * 0.6, 2.4, 4.2 + Math.max(0, 1 - this.camera.aspect) * 1.5);
    } else if (this.mode === 'dial') {
      this.dial.rotation.z = lerp(this.dial.rotation.z, this.dialAngle, ease(dt, 25));
      this.dial.position.z = 0.03 + this.nudge * 0.04;
      this.focus.set(VAULT_X, 2.9, 0);
      this.camera.position.set(VAULT_X + Math.sin(t * 0.3) * 0.15, 3.0, 5.6 + Math.max(0, 1 - this.camera.aspect) * 3);
    } else if (this.mode === 'getaway') {
      const g = this.g;
      const go = this.busted ? 0 : 1;
      this.carpet.offset.y += dt * 2 * go;
      for (const sl of this.slots) {
        sl.g.position.z += dt * SCOOT_SPEED * go;
        if (sl.g.position.z > 4) sl.g.position.z -= 24;
        sl.screen.emissive.setHSL((t * 0.3 + sl.g.position.z * 0.05) % 1, 1, 0.5);
      }
      if (g) {
        const x = AISLE_X + LANES[g.lane];
        const sc = this.scooter;
        const lean = (x - sc.position.x) * 0.25;
        sc.position.x = lerp(sc.position.x, x, ease(dt, 10));
        sc.rotation.z = lerp(sc.rotation.z, -lean, ease(dt, 10)) + (this.flash ? Math.sin(t * 40) * 0.08 * this.flash : 0);
        sc.position.y = Math.abs(Math.sin(t * 18)) * 0.02 * go;
        this.flag.rotation.y = Math.sin(t * 9) * 0.5;
        this.driver.head.rotation.z = Math.sin(t * 3) * 0.1;
        a.armL.g.rotation.set(-1.2, 0, 0.3); // hanging on
        a.armR.g.rotation.set(-0.2, 0, 2.6 + Math.sin(t * 12) * 0.3); // and waving the other one, for some reason
        for (const ob of g.obstacles) {
          const o = ob.obj;
          const z = -(ob.at - g.t) * SCOOT_SPEED;
          if (z < -26 || z > 4) {
            if (o.userData.ob === ob) o.visible = false;
            continue;
          }
          o.userData.ob = ob;
          o.visible = true;
          if (!ob.knocked) {
            o.position.set(AISLE_X + LANES[ob.lane], ob.kind === 'sign' ? 0 : FEET, z);
            o.rotation.x = 0;
          }
          else {
            // sent flying: up, over, and somewhere into the slots
            ob.fly = (ob.fly || 0) + dt;
            o.position.set(AISLE_X + LANES[ob.lane] + ob.fly * 4 * (ob.lane === 0 ? -1 : 1), (ob.kind === 'sign' ? 0 : FEET) + Math.sin(Math.min(1, ob.fly) * Math.PI) * 2, z);
            o.rotation.x = ob.fly * 8;
          }
        }
        if (this.runner) {
          const r = this.runner;
          const pace = Math.sin(t * 16);
          r.root.position.z = -9 - g.t * 0.15; // pulling away. of course he is.
          r.root.position.x = AISLE_X + Math.sin(t * 0.7) * 0.8;
          r.legs[0].rotation.x = pace * 0.9;
          r.legs[1].rotation.x = -pace * 0.9;
          r.armR.g.rotation.x = -pace * 0.9;
          r.body.position.y = Math.abs(pace) * 0.15;
        }
      }
      const sx = this.scooter.position.x;
      this.focus.set(sx * 0.6 + AISLE_X * 0.4, 0.9, -5);
      this.camera.position.set(sx * 0.5 + AISLE_X * 0.5, 2.8, 5 + Math.max(0, 1 - this.camera.aspect) * 2.5);
    }
    this.alarm.position.copy(this.camera.position);
    this.camera.lookAt(this.focus);
  }
}
