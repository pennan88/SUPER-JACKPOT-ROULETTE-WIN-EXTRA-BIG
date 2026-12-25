// ✨ Wins, YOU DIED, medals and trophies, in the casino itself. Coins and confetti fly round you,
// the WIN banner hangs in the air in front of your eyes, your level medal spins up where you can
// see it, and when you lose it all the lights go down: YOU DIED. All of it is drawn by the
// casino's one renderer, straight after the casino (world.js overHooks), from your own eyes: no
// second canvas, and nothing drawn at all while nothing's happening. Every shader in here is
// compiled and checked in idle time, and anything that isn't ready yet waits rather than freeze you.
// Your win style (hearts, rubber chickens, tiny Daves, dollar bills, fireworks) flies out of
// the same place, and so do the cash-out wallet, trophies, the loyalty card, dates and the wedding.

import * as THREE from 'three';
import { buildTrophy, disposeTree } from './trophies3d.js';
import { buildAvatar, animateAvatar, disposeAvatar } from './avatar.js';
import { buildDave } from './dave.js';
import { EYE_H, world, allWings, gameOn, frameHooks, overHooks, canvas as worldCanvas, walkingIn, lotsOf, few } from './world.js';
import { glowing } from './picture3d.js';
import { quietTurn, roomToMake, leaveLine, handedOver, isNew, pressing } from './compile.js';

const M = EYE_H / 1.7; // the hall's units in a metre (your eyes are 1.7 m up)
const rand = (a, b) => a + Math.random() * (b - a);
const pick = (list) => list[(Math.random() * list.length) | 0];
const clamp01 = (t) => Math.min(1, Math.max(0, t));
const ease = (t) => 1 - Math.pow(1 - clamp01(t), 3);
const lerp = (a, b, t) => a + (b - a) * t;
// a slam: past where it's going, then back
const slam = (t) => {
  const u = clamp01(t) - 1;
  return 1 + 2.7 * u * u * u + 1.7 * u * u;
};
const calm = () => document.body.classList.contains('reduce-motion');
const money = (n) => '$' + Math.abs(Math.round(n)).toLocaleString('en-US');

// ---------- painted textures ----------
// (painted by the CPU: a GPU canvas has the GPU compile shaders of its own for the glows and the
// gradients, the first time, right in the middle of your first win)
const ctx2d = (c) => c.getContext('2d', { willReadFrequently: true });
function paint(w, h, fn) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  fn(ctx2d(c), w, h);
  return c;
}
function canvasTex(c) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
// a soft round glow: sparks, the gold flash, the dark halo behind the banner
const glowCanvas = (n) =>
  paint(n, n, (x) => {
    const g = x.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.35, 'rgba(255,255,255,0.55)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, n, n);
  });
// the spinning light rays behind a win
const raysCanvas = () =>
  paint(512, 512, (x) => {
    x.translate(256, 256);
    x.fillStyle = 'rgba(255, 214, 110, 0.55)';
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2;
      x.beginPath();
      x.moveTo(0, 0);
      x.arc(0, 0, 256, a, a + 0.12);
      x.fill();
    }
    x.globalCompositeOperation = 'destination-in';
    const g = x.createRadialGradient(0, 0, 0, 0, 0, 256);
    g.addColorStop(0, '#000');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g;
    x.fillRect(-256, -256, 512, 512);
  });
// the black band YOU DIED sits on
const bandCanvas = () =>
  paint(4, 256, (x) => {
    const g = x.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(0.22, 'rgba(0,0,0,0.82)');
    g.addColorStop(0.5, 'rgba(0,0,0,0.88)');
    g.addColorStop(0.78, 'rgba(0,0,0,0.82)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, 4, 256);
  });
// a gold casino coin, for the cap of every coin that flies
const coinCanvas = () =>
  paint(128, 128, (g) => {
    const r = 60;
    g.translate(64, 64);
    const grd = g.createLinearGradient(-r, -r, r, r);
    grd.addColorStop(0, '#fff6c2');
    grd.addColorStop(0.45, '#f2c14e');
    grd.addColorStop(1, '#a8701a');
    g.fillStyle = grd;
    g.beginPath();
    g.arc(0, 0, r, 0, Math.PI * 2);
    g.fill();
    g.lineWidth = 6;
    g.strokeStyle = '#7a4c0c';
    g.stroke();
    g.beginPath();
    g.arc(0, 0, r * 0.62, 0, Math.PI * 2);
    g.strokeStyle = 'rgba(122,76,12,0.6)';
    g.stroke();
    g.fillStyle = '#7a4c0c';
    g.font = `bold ${r}px Georgia, serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('$', 0, 3);
  });
const billCanvas = () =>
  paint(256, 110, (x) => {
    x.fillStyle = '#85bb65';
    x.fillRect(0, 0, 256, 110);
    x.strokeStyle = '#2e5a1c';
    x.lineWidth = 6;
    x.strokeRect(6, 6, 244, 98);
    x.fillStyle = '#2e5a1c';
    x.beginPath();
    x.arc(128, 55, 30, 0, 7);
    x.fill();
    x.fillStyle = '#85bb65';
    x.font = 'bold 44px Georgia, serif';
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.fillText('$', 128, 57);
    x.fillStyle = '#2e5a1c';
    x.font = 'bold 26px Georgia, serif';
    x.fillText('100', 40, 30);
    x.fillText('100', 216, 82);
  });

// ---------- the little things that fly ----------
// (white where the colour comes per piece: `tint`)
function heart() {
  const s = new THREE.Shape();
  s.moveTo(0, -1);
  s.bezierCurveTo(1.3, -0.2, 1.2, 1, 0.5, 1);
  s.bezierCurveTo(0.2, 1, 0, 0.7, 0, 0.5);
  s.bezierCurveTo(0, 0.7, -0.2, 1, -0.5, 1);
  s.bezierCurveTo(-1.2, 1, -1.3, -0.2, 0, -1);
  const geo = new THREE.ExtrudeGeometry(s, { depth: 0.35, bevelEnabled: true, bevelSize: 0.12, bevelThickness: 0.12, bevelSegments: 3 });
  geo.center();
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3, metalness: 0.1 }));
  m.userData.tint = true;
  return m;
}
const HEART_COLORS = [0xff2d6a, 0xff5fa2, 0xe0142c];

function chicken() {
  const g = new THREE.Group();
  const yellow = new THREE.MeshStandardMaterial({ color: 0xffd23f, roughness: 0.35 });
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.9, 14, 10), yellow);
  body.scale.set(1, 0.8, 1.3);
  g.add(body);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.5, 12, 10), yellow);
  head.position.set(0, 1, 0.8);
  g.add(head);
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.5, 8), new THREE.MeshStandardMaterial({ color: 0xff7a1a }));
  beak.rotation.x = Math.PI / 2;
  beak.position.set(0, 0.95, 1.35);
  g.add(beak);
  const comb = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.4, 0.5), new THREE.MeshStandardMaterial({ color: 0xe0142c }));
  comb.position.set(0, 1.55, 0.75);
  g.add(comb);
  return g;
}

function daveHead() {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.SphereGeometry(1, 18, 14), new THREE.MeshStandardMaterial({ color: 0xf1c27d, roughness: 0.6 })));
  const band = new THREE.Mesh(new THREE.TorusGeometry(1.02, 0.12, 8, 24), new THREE.MeshStandardMaterial({ color: 0xc0182a }));
  band.rotation.x = Math.PI / 2 - 0.2;
  band.position.y = 0.45;
  g.add(band);
  const dark = new THREE.MeshStandardMaterial({ color: 0x1a1a1a });
  for (const x of [-0.35, 0.35]) {
    const eye = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.07, 0.05), dark);
    eye.position.set(x, 0.18, 0.93);
    g.add(eye);
  }
  const grin = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.07, 8, 16, Math.PI), new THREE.MeshStandardMaterial({ color: 0x7a1d1d }));
  grin.rotation.z = Math.PI;
  grin.position.set(0, -0.3, 0.9);
  g.add(grin);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), new THREE.MeshStandardMaterial({ color: 0xe0706a }));
  nose.position.set(0, -0.02, 1);
  g.add(nose);
  return g;
}

function coinBit(face) {
  const gold = new THREE.MeshStandardMaterial({ color: 0xf2c14e, metalness: 1, roughness: 0.3 });
  const cap = new THREE.MeshStandardMaterial({ map: face, metalness: 0.7, roughness: 0.35 });
  return new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.14, 24), [gold, cap, cap]);
}
function confettiBit() {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 2), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.45, metalness: 0.25, side: THREE.DoubleSide }));
  m.userData.tint = true;
  return m;
}
const CONFETTI = [0xffd84d, 0xff4d6d, 0x4dd2ff, 0x7dff6a, 0xc77dff, 0xffffff, 0xff9f1c];

// a leather wallet, open like a book: bills fly into it, then it snaps shut
function walletMesh() {
  const g = new THREE.Group();
  const leather = new THREE.MeshStandardMaterial({ color: 0x6b3a1e, roughness: 0.55 });
  const inside = new THREE.MeshStandardMaterial({ color: 0x3d1f0f, roughness: 0.8 });
  const gold = new THREE.MeshStandardMaterial({ color: 0xffd23f, metalness: 1, roughness: 0.25 });
  const back = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.7, 0.14), [leather, leather, leather, leather, inside, leather]);
  g.add(back);
  // the pocket the bills slide into
  const pocket = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.9, 0.05), inside);
  pocket.position.set(0, -0.35, 0.1);
  g.add(pocket);
  // the front half swings on the bottom edge
  const hinge = new THREE.Group();
  hinge.position.set(0, -0.85, 0.07);
  g.add(hinge);
  const front = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.7, 0.14), [leather, leather, leather, leather, leather, inside]);
  front.position.set(0, 0.85, 0.07);
  hinge.add(front);
  const snap = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.06, 20), gold);
  snap.rotation.x = Math.PI / 2;
  snap.position.set(0, 0.55, 0.08);
  front.add(snap);
  // stitching, in gold thread (one long stitch: twenty little ones were twenty draw calls)
  const stitch = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.02, 0.02), gold);
  stitch.position.set(0, 0.72, 0.075);
  front.add(stitch);
  hinge.rotation.x = 1.35; // open, lying towards you
  return { g, hinge };
}

// a gold medal with your new level on it
function medal(level) {
  const tex = canvasTex(
    paint(256, 256, (x) => {
      const grd = x.createRadialGradient(110, 100, 10, 128, 128, 128);
      grd.addColorStop(0, '#fff2b0');
      grd.addColorStop(0.6, '#e0b45c');
      grd.addColorStop(1, '#8a5a12');
      x.fillStyle = grd;
      x.fillRect(0, 0, 256, 256);
      x.strokeStyle = '#7a4d0c';
      x.lineWidth = 8;
      x.beginPath();
      x.arc(128, 128, 104, 0, 7);
      x.stroke();
      x.fillStyle = '#5a3606';
      x.textAlign = 'center';
      x.textBaseline = 'middle';
      x.font = 'bold 30px Georgia, serif';
      x.fillText('LEVEL', 128, 70);
      x.font = `bold ${level > 99 ? 80 : 110}px Georgia, serif`;
      x.fillText(String(level), 128, 150);
    })
  );
  // a cylinder cap maps its texture sideways once the disc faces you: turn it upright
  tex.center.set(0.5, 0.5);
  tex.rotation = Math.PI / 2;
  const gold = new THREE.MeshStandardMaterial({ color: 0xe0b45c, metalness: 1, roughness: 0.25 });
  const face = new THREE.MeshStandardMaterial({ map: tex, metalness: 0.6, roughness: 0.35 });
  const g = new THREE.Group();
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.16, 48), [gold, face, face]);
  disc.rotation.x = Math.PI / 2;
  g.add(disc);
  g.add(new THREE.Mesh(new THREE.TorusGeometry(1, 0.08, 10, 48), gold));
  // the ribbon
  const red = new THREE.MeshStandardMaterial({ color: 0xc0182a, roughness: 0.5, side: THREE.DoubleSide });
  for (const side of [-1, 1]) {
    const r = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 1.5), red);
    r.position.set(side * 0.32, 1.55, -0.1);
    r.rotation.z = side * 0.35;
    g.add(r);
  }
  return g;
}

// the loyalty card: 10 stars, then a big red REDEEMED, then the prize on the back
function cardTexture(side) {
  return canvasTex(
    paint(512, 320, (x) => {
      const grd = x.createLinearGradient(0, 0, 512, 320);
      grd.addColorStop(0, side === 'back' ? '#2a0d14' : '#fff4d6');
      grd.addColorStop(1, side === 'back' ? '#5a1424' : '#f0d58a');
      x.fillStyle = grd;
      x.fillRect(0, 0, 512, 320);
      x.textAlign = 'center';
      x.textBaseline = 'middle';
      if (side === 'back') {
        x.fillStyle = '#ffe9a8';
        x.font = 'bold 30px Georgia, serif';
        x.fillText('YOUR PRIZE:', 256, 110);
        x.font = 'bold 64px Georgia, serif';
        x.fillText('NOTHING', 256, 180);
        x.font = 'italic 22px Georgia, serif';
        x.fillText('Thank you for your loyalty.', 256, 250);
        return;
      }
      x.fillStyle = '#5a1424';
      x.font = 'bold 30px Georgia, serif';
      x.fillText('CLUB JACKPOT REWARDS', 256, 48);
      for (let i = 0; i < 10; i++) {
        const cx = 76 + (i % 5) * 90;
        const cy = 130 + Math.floor(i / 5) * 90;
        x.strokeStyle = '#5a1424';
        x.lineWidth = 4;
        x.beginPath();
        x.arc(cx, cy, 32, 0, 7);
        x.stroke();
        x.fillStyle = '#c0182a';
        x.font = 'bold 40px Georgia, serif';
        x.fillText('★', cx, cy + 2);
      }
      if (side === 'redeemed') {
        x.save();
        x.translate(256, 175);
        x.rotate(-0.2);
        x.strokeStyle = 'rgba(200, 16, 40, 0.9)';
        x.lineWidth = 10;
        x.strokeRect(-200, -52, 400, 104);
        x.fillStyle = 'rgba(200, 16, 40, 0.9)';
        x.font = 'bold 72px Georgia, serif';
        x.fillText('REDEEMED', 0, 4);
        x.restore();
      }
    })
  );
}

function rubberStamp() {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: 0x7a4a24, roughness: 0.5 });
  const handle = new THREE.Mesh(new THREE.SphereGeometry(0.35, 20, 14), wood);
  handle.position.y = 1.5;
  handle.scale.set(1, 0.8, 1);
  g.add(handle);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 0.9, 16), wood);
  neck.position.y = 0.95;
  g.add(neck);
  const block = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.35, 0.7), wood);
  block.position.y = 0.35;
  g.add(block);
  const rubber = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.1, 0.62), new THREE.MeshStandardMaterial({ color: 0xc0182a, roughness: 0.7 }));
  rubber.position.y = 0.12;
  g.add(rubber);
  return g;
}

// ---------- 💋 dates and a wedding ----------
const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.5, ...o });

/** Something on the table, depending on the date. */
function dateProp(kind) {
  const g = new THREE.Group();
  if (kind === 'bottle') {
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 0.7, 16), std(0x0f3d1e, { metalness: 0.3, roughness: 0.15 }));
    b.position.y = 0.35;
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.1, 0.28, 12), std(0xe8c35a, { metalness: 1, roughness: 0.3 }));
    neck.position.y = 0.82;
    const bucket = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.24, 0.4, 20, 1, true), std(0xd8dde3, { metalness: 1, roughness: 0.2, side: THREE.DoubleSide }));
    bucket.position.y = 0.2;
    g.add(b, neck, bucket);
  } else if (kind === 'pasta') {
    const bowl = new THREE.Mesh(new THREE.SphereGeometry(0.3, 20, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), std(0xffffff, { side: THREE.DoubleSide }));
    bowl.position.y = 0.3;
    const pasta = new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), std(0xf2c14e, { roughness: 0.8 }));
    pasta.position.y = 0.2;
    g.add(bowl, pasta);
  } else if (kind === 'kebab') {
    const wrap = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.6, 16), std(0xe8c79a, { roughness: 0.9 }));
    wrap.rotation.z = Math.PI;
    wrap.position.y = 0.34;
    const filling = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 8), std(0x8a3a1a, { roughness: 0.9 }));
    filling.position.y = 0.66;
    g.add(wrap, filling);
  } else {
    // a tiny Dragon Rush cabinet
    const cab = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.7, 0.3), std(0xb0106a));
    cab.position.y = 0.35;
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.26), new THREE.MeshBasicMaterial({ color: 0xffd23f }));
    screen.position.set(0, 0.46, 0.151);
    g.add(cab, screen);
  }
  return g;
}

// (no real light in it: a new light would change every shader here, and compile them all again)
function candle() {
  const g = new THREE.Group();
  const wax = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.3, 12), std(0xfff4d6, { emissive: 0x553311 }));
  wax.position.y = 0.15;
  const flame = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffb347 }));
  flame.scale.y = 1.8;
  flame.position.y = 0.36;
  g.add(wax, flame);
  g.userData.flame = flame;
  return g;
}

// ---------- swarms: dozens of one thing, one draw call per part ----------
const STRIDE = 16; // x y z, vx vy vz, rx ry rz, spin xyz, life, max, size, phase
const IDENTITY = new THREE.Matrix4();
const WHITE = new THREE.Color(1, 1, 1);
const _m = new THREE.Matrix4();
const _m2 = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _c = new THREE.Color();

class Swarm {
  constructor(template, max, { gravity = 4, drag = 0.3, fall = 0, flutter = 0, spin = 7 } = {}) {
    Object.assign(this, { max, gravity, drag, fall, flutter, spin, n: 0, tint: null });
    this.d = new Float32Array(max * STRIDE);
    this.group = new THREE.Group();
    this.parts = [];
    this.template = template;
    template.updateMatrixWorld(true);
    template.traverse((o) => {
      if (!o.isMesh) return;
      const mesh = new THREE.InstancedMesh(o.geometry, o.material, max);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.frustumCulled = false;
      mesh.count = 0;
      mesh.visible = false;
      if (o.userData.tint) {
        mesh.setColorAt(0, WHITE);
        mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
        this.tint = mesh.instanceColor;
      }
      this.parts.push({ mesh, local: o.matrixWorld.clone(), plain: o.matrixWorld.equals(IDENTITY) });
      this.group.add(mesh);
    });
  }
  /** One more, at p (hall units) going v (hall units / s), size in metres, life in seconds. */
  add(p, v, size, life, color) {
    if (this.n >= this.max) return; // a jackpot throws hundreds: past this many, nobody can tell
    const i = this.n++;
    const d = this.d;
    const o = i * STRIDE;
    const s = this.spin;
    d[o] = p.x;
    d[o + 1] = p.y;
    d[o + 2] = p.z;
    d[o + 3] = v.x;
    d[o + 4] = v.y;
    d[o + 5] = v.z;
    d[o + 6] = rand(0, 6.3);
    d[o + 7] = rand(0, 6.3);
    d[o + 8] = rand(0, 6.3);
    d[o + 9] = rand(-s, s);
    d[o + 10] = rand(-s, s);
    d[o + 11] = rand(-s, s);
    d[o + 12] = d[o + 13] = life;
    d[o + 14] = size;
    d[o + 15] = rand(0, 6.3);
    if (this.tint) {
      const c = color == null ? WHITE : _c.setHex(color);
      this.tint.setXYZ(i, c.r, c.g, c.b);
    }
  }
  step(dt, t) {
    const d = this.d;
    const g = this.gravity * M * dt;
    const k = Math.exp(-this.drag * dt);
    const fall = this.fall * M;
    const fl = this.flutter * M;
    const col = this.tint?.array;
    let n = 0;
    for (let i = 0; i < this.n; i++) {
      const o = i * STRIDE;
      if ((d[o + 12] -= dt) <= 0) continue;
      d[o + 3] *= k;
      d[o + 4] = d[o + 4] * k - g;
      d[o + 5] *= k;
      if (fall && d[o + 4] < -fall) d[o + 4] = -fall; // confetti flutters, it doesn't drop
      d[o] += (d[o + 3] + (fl && Math.sin(t * 3 + d[o + 15]) * fl)) * dt;
      d[o + 1] += d[o + 4] * dt;
      d[o + 2] += (d[o + 5] + (fl && Math.cos(t * 2.3 + d[o + 15]) * fl * 0.6)) * dt;
      d[o + 6] += d[o + 9] * dt;
      d[o + 7] += d[o + 10] * dt;
      d[o + 8] += d[o + 11] * dt;
      if (n !== i) {
        d.copyWithin(n * STRIDE, o, o + STRIDE);
        if (col) col.copyWithin(n * 3, i * 3, i * 3 + 3);
      }
      n++;
    }
    this.n = n;
    for (let i = 0; i < n; i++) {
      const o = i * STRIDE;
      const life = d[o + 12];
      // pops in, and shrinks away at the end of its life
      const k2 = Math.min(1, life / 0.45, (d[o + 13] - life) / 0.08 + 0.3);
      _p.set(d[o], d[o + 1], d[o + 2]);
      _q.setFromEuler(_e.set(d[o + 6], d[o + 7], d[o + 8]));
      _s.setScalar(d[o + 14] * M * k2);
      _m.compose(_p, _q, _s);
      for (const part of this.parts) part.mesh.setMatrixAt(i, part.plain ? _m : _m2.multiplyMatrices(_m, part.local));
    }
    for (const part of this.parts) {
      part.mesh.count = n;
      part.mesh.visible = n > 0;
      if (n) part.mesh.instanceMatrix.needsUpdate = true;
    }
    if (this.tint && n) this.tint.needsUpdate = true;
  }
}

// ---------- sparks: fireworks and embers, one draw call for all of them ----------
const SP = 13; // x y z, vx vy vz, life, max, gravity, drag, r g b
class Sparks {
  constructor(max, map) {
    this.max = max;
    this.n = 0;
    this.d = new Float32Array(max * SP);
    const geo = new THREE.BufferGeometry();
    this.pos = new THREE.BufferAttribute(new Float32Array(max * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.col = new THREE.BufferAttribute(new Float32Array(max * 3), 3).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('position', this.pos);
    geo.setAttribute('color', this.col);
    geo.setDrawRange(0, 0);
    this.points = new THREE.Points(
      geo,
      new THREE.PointsMaterial({ size: 0.06 * M, map, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })
    );
    this.points.frustumCulled = false;
    this.points.visible = false;
  }
  add(p, v, color, life, gravity = 0.9, drag = 0.9) {
    if (this.n >= this.max) return;
    const o = this.n++ * SP;
    const d = this.d;
    _c.setHex(color);
    d.set([p.x, p.y, p.z, v.x, v.y, v.z, life, life, gravity * M, drag, _c.r, _c.g, _c.b], o);
  }
  step(dt) {
    const d = this.d;
    const pa = this.pos.array;
    const ca = this.col.array;
    let n = 0;
    for (let i = 0; i < this.n; i++) {
      const o = i * SP;
      if ((d[o + 6] -= dt) <= 0) continue;
      const k = Math.exp(-d[o + 9] * dt);
      d[o + 3] *= k;
      d[o + 4] = d[o + 4] * k - d[o + 8] * dt;
      d[o + 5] *= k;
      d[o] += d[o + 3] * dt;
      d[o + 1] += d[o + 4] * dt;
      d[o + 2] += d[o + 5] * dt;
      if (n !== i) d.copyWithin(n * SP, o, o + SP);
      // they burn out (additive: darker is fainter)
      const f = Math.pow(d[n * SP + 6] / d[n * SP + 7], 1.5);
      pa[n * 3] = d[n * SP];
      pa[n * 3 + 1] = d[n * SP + 1];
      pa[n * 3 + 2] = d[n * SP + 2];
      ca[n * 3] = d[n * SP + 10] * f;
      ca[n * 3 + 1] = d[n * SP + 11] * f;
      ca[n * 3 + 2] = d[n * SP + 12] * f;
      n++;
    }
    this.n = n;
    this.points.geometry.setDrawRange(0, n);
    this.points.visible = n > 0;
    if (n) this.pos.needsUpdate = this.col.needsUpdate = true;
  }
}

// ---------- the layer: one scene of effects, drawn over the casino from your eyes ----------
let L = null;
const _o = new THREE.Vector3();
const _v = new THREE.Vector3();
const _t = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

function layer() {
  if (L) return L;
  const W = world();
  if (!W) return null;
  const scene = new THREE.Scene();
  // the hall's own reflections (made once already: a new one would compile a whole PMREM)
  scene.environment = W.scene.environment;
  scene.add(new THREE.HemisphereLight(0xffffff, 0x333333, 0.9));
  // things that stay put in front of your eyes (the banner, YOU DIED) hang off your head
  const head = new THREE.Group();
  head.matrixAutoUpdate = false;
  scene.add(head);
  // the key light comes from just behind you, so whatever's in front of you is lit for you
  const key = new THREE.DirectionalLight(0xffffff, 1.6);
  key.position.set(0.3, 0.8, 1);
  head.add(key, key.target);
  const tex = {
    glow: canvasTex(glowCanvas(256)),
    dot: canvasTex(glowCanvas(64)),
    rays: canvasTex(raysCanvas()),
    band: canvasTex(bandCanvas()),
    coin: canvasTex(coinCanvas()),
    bill: canvasTex(billCanvas()),
  };
  const billGeo = new THREE.PlaneGeometry(2.4, 1.03);
  const billMat = new THREE.MeshStandardMaterial({ map: tex.bill, side: THREE.DoubleSide, roughness: 0.8 });
  const swarms = {
    coins: new Swarm(coinBit(tex.coin), 700, { gravity: 4.2, drag: 0.35, spin: 9 }),
    confetti: new Swarm(confettiBit(), 900, { gravity: 3.2, drag: 2.4, fall: 0.7, flutter: 0.22, spin: 10 }),
    heartsfx: new Swarm(heart(), 90, { gravity: 3, drag: 0.4, spin: 5 }),
    chickens: new Swarm(chicken(), 70, { gravity: 3, drag: 0.4, spin: 6 }),
    daves: new Swarm(daveHead(), 70, { gravity: 3, drag: 0.4, spin: 6 }),
    money: new Swarm(new THREE.Mesh(billGeo, billMat), 100, { gravity: 0.9, drag: 1.6, fall: 0.45, flutter: 0.4, spin: 2.5 }),
  };
  for (const s of Object.values(swarms)) scene.add(s.group);
  const sparks = new Sparks(1600, tex.dot);
  scene.add(sparks.points);
  L = {
    W,
    r: W.renderer,
    scene,
    head,
    tex,
    billGeo,
    billMat,
    swarms,
    sparks,
    shows: [], // what's playing: fn(dt) → false when it's over
    later: [], // { t, fn }: on the effects' own clock
    t: 0,
    live: false,
    askedFor: -1e9, // when something was last waiting to go up (stage)
    cam: { pos: new THREE.Vector3(), quat: new THREE.Quaternion(), fwd: new THREE.Vector3(), up: new THREE.Vector3(), right: new THREE.Vector3(), flatF: new THREE.Vector3(), flatR: new THREE.Vector3() },
    off: new THREE.Vector3(), // the camera nudge this frame (metres: right, up, back) and its roll
    roll: 0,
    moved: null,
    blank: new THREE.Scene(),
    heads: 0, // a WIN banner or YOU DIED is up: medals and trophies keep out of the words' way
    held: [], // what sits this frame out (its shaders aren't ready yet)
  };
  frameHooks.unshift(tick); // (before your body: when your knees go, your hands and your watch go with you)
  overHooks.push(draw);
  return L;
}

const busy = () => {
  const l = L;
  if (l.shows.length || l.later.length || l.sparks.n) return true;
  for (const k in l.swarms) if (l.swarms[k].n) return true;
  return false;
};

/** Where your eyes are and which way they look, right now. */
function basis() {
  const c = L.cam;
  const cam = L.W.camera;
  c.pos.copy(cam.position);
  c.quat.copy(cam.quaternion);
  c.fwd.set(0, 0, -1).applyQuaternion(c.quat);
  c.up.set(0, 1, 0).applyQuaternion(c.quat);
  c.right.set(1, 0, 0).applyQuaternion(c.quat);
  c.flatF.set(c.fwd.x, 0, c.fwd.z);
  if (c.flatF.lengthSq() < 1e-6) c.flatF.set(0, 0, -1);
  c.flatF.normalize();
  c.flatR.set(-c.flatF.z, 0, c.flatF.x);
}

/** A point `dist` metres out from your eyes, through (nx, ny) on your view (-1..1). */
function ndcPoint(nx, ny, dist, out = new THREE.Vector3()) {
  const cam = L.W.camera;
  out.set(nx, ny, 0.5).unproject(cam).sub(cam.position).normalize();
  return out.multiplyScalar(dist * M).add(cam.position);
}
/** The same, through a point on the screen (CSS pixels): where a win "is". */
function screenPoint(x, y, dist, out = new THREE.Vector3()) {
  const r = worldCanvas()?.getBoundingClientRect();
  const nx = r?.width ? ((x - r.left) / r.width) * 2 - 1 : 0;
  const ny = r?.height ? -((y - r.top) / r.height) * 2 + 1 : 0;
  return ndcPoint(THREE.MathUtils.clamp(nx, -1, 1), THREE.MathUtils.clamp(ny, -1, 1), dist, out);
}
/** A point on your view, in your head's own frame (metres): for things that stay put on screen. */
function headPoint(nx, ny, dist, out = new THREE.Vector3()) {
  const cam = L.W.camera;
  const tan = Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2);
  return out.set(nx * dist * tan * cam.aspect, ny * dist * tan, -dist);
}
const elNdc = (el) => {
  const r = el?.getBoundingClientRect?.();
  const c = worldCanvas()?.getBoundingClientRect();
  if (!r?.width || !c?.width) return [0.85, 0.9];
  return [((r.left + r.width / 2 - c.left) / c.width) * 2 - 1, -((r.top + r.height / 2 - c.top) / c.height) * 2 + 1];
};
/** How wide your view is, in metres, `dist` metres out. */
const viewWidth = (dist) => {
  const cam = L.W.camera;
  return 2 * dist * Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2) * cam.aspect;
};

const later = (t, fn) => L.later.push({ t, fn });
/** `rate` a second for `dur` seconds. */
function emit(rate, dur, fn) {
  let t = 0;
  let acc = 0;
  L.shows.push((dt) => {
    t += dt;
    acc += dt * rate;
    while (acc >= 1) {
      acc -= 1;
      fn();
    }
    return t < dur;
  });
}

/** Every frame, once the camera's placed (before the casino's drawn): move everything on. */
function tick(dt) {
  const l = L;
  l.live = busy();
  if (!l.live) return;
  l.t += dt;
  basis();
  l.off.set(0, 0, 0);
  l.roll = 0;
  for (let i = l.later.length - 1; i >= 0; i--) {
    const it = l.later[i];
    if ((it.t -= dt) > 0) continue;
    l.later.splice(i, 1);
    it.fn();
  }
  for (let i = l.shows.length - 1; i >= 0; i--) if (!l.shows[i](dt)) l.shows.splice(i, 1);
  for (const k in l.swarms) l.swarms[k].step(dt, l.t);
  l.sparks.step(dt);
  // a shake, or your knees going: nudge the camera for this frame only (draw() puts it back)
  if (l.off.lengthSq() || l.roll) {
    const cam = l.W.camera;
    const c = l.cam;
    const delta = _v.set(0, 0, 0).addScaledVector(c.right, l.off.x * M).addScaledVector(c.up, l.off.y * M).addScaledVector(c.fwd, -l.off.z * M);
    const roll = new THREE.Quaternion().setFromAxisAngle(_t.set(0, 0, 1), l.roll);
    cam.position.add(delta);
    cam.quaternion.multiply(roll);
    cam.updateMatrixWorld();
    l.moved = { delta: delta.clone(), roll: roll.invert() };
  }
}

/** Once the casino's drawn: the effects, over it all, in the same canvas. */
function draw(r, camera) {
  const l = L;
  if (l.live) {
    l.head.matrix.copy(camera.matrixWorld);
    l.head.matrixWorldNeedsUpdate = true;
    // anything whose shaders aren't compiled and checked yet sits this frame out (it's in a frame
    // or two later) rather than have you wait while the GPU finishes them: on a new player's first
    // win, that was a freeze
    const held = l.held;
    l.scene.traverseVisible((o) => o.material && !drawable(o) && held.push(o));
    for (const o of held) o.visible = false;
    r.clearDepth(); // in front of everything: you can't lose your win behind a slot machine
    const exp = r.toneMappingExposure;
    const reset = r.info.autoReset;
    r.toneMappingExposure = 1;
    r.info.autoReset = false; // (the casino's draw counts stand: these add to them)
    r.render(l.scene, camera);
    r.toneMappingExposure = exp;
    r.info.autoReset = reset;
    for (const o of held) o.visible = true;
    held.length = 0;
  }
  if (l.moved) {
    camera.position.sub(l.moved.delta);
    camera.quaternion.multiply(l.moved.roll);
    camera.updateMatrixWorld();
    l.moved = null;
  }
}

// ---------- shaders: compiled, linked and checked while you're idle, never on the frame you win ----------
// A shader the GPU's never seen gets compiled in the background (KHR_parallel_shader_compile), exactly
// as it'll be drawn: this scene, its lights, the hall's reflections, no clipping planes. Once the GPU
// says it's done, compile.js asks about it (that question waits for the GPU, so it's asked in a quiet
// moment, or a few milliseconds' worth at a time if you're looking). Only then is anything that uses it
// drawn: until it is, it sits out (see draw()). The programs stay: a medal that's thrown away gives back
// its own material, and the next medal finds its shaders waiting.
// All of it stands in the one line for the GPU (compile.js): what's on right now ahead of nearly
// everybody, what every win has next, the odds and ends last.
const NO_PLANES = [];
const primed = new WeakSet(); // programs linked and used once: drawing with them costs nothing
const okMats = new WeakSet(); // materials whose every program is primed
const waiting = new Map(); // programs the GPU's still working on → since when
const asked = new WeakSet(); // things already sent off to be compiled
// how much of a hurry (compile.js myTurn): on right now (a room getting ready round you can wait a moment
// for it, the screen in your hand can't) · every win and level-up has it (before the rest of the hall:
// it's a handful) · a wallet, a trophy, a wedding
const LIVE = 3.5;
const COMMON = 1.6;
const LATER = 1;
const NEVER = 30000; // ms: a GPU that hasn't said it's done with one by then never will
const jobs = []; // small bits of the warm-up, { fn, makes, rank }, a few per quiet moment
const hot = []; // …and what an effect that's on is waiting for: these first
let primedN = 0;
let pumping = false;
let polling = 0; // when the next look at the ones being made is due (0: none is)
let pollTimer = 0;
const nap = (ms) => new Promise((ok) => setTimeout(ok, ms));
const mats = (o) => (!o.material ? [] : Array.isArray(o.material) ? o.material : [o.material]);
const programsOf = (m) => L.r.properties.get(m).programs?.values() ?? [];
const alive = (p) => !!p.program && p.usedTimes > 0; // (one that's been thrown away is never asked about)

/** One more small job. makes: it has a shader made (so there's got to be room for it). now: it's for
 *  something that's on. */
function want(fn, { makes = false, rank = LATER, now = false } = {}) {
  const job = { fn, makes, rank };
  if (now) hot.push(job);
  else {
    const at = jobs.findIndex((j) => j.rank < rank);
    jobs.splice(at < 0 ? jobs.length : at, 0, job);
  }
  if (!pumping) pump();
}
const nextJob = () => hot[0] ?? jobs[0];
// something's on, or it would be if its shaders were in (stage)
const isOn = () => !!L && (L.live || performance.now() - L.askedFor < 300);
const hurry = () => (hot.length ? (isOn() ? LIVE : COMMON) : jobs[0]?.rank ?? LATER);
async function pump() {
  pumping = true;
  while (nextJob()) {
    // (you've just walked in from behind the loading curtain: the GPU's busy showing you the casino)
    if (walkingIn()) {
      await nap(100);
      continue;
    }
    const dl = await quietTurn(jobs, hurry, { makes: () => !!nextJob()?.makes });
    if (walkingIn()) continue;
    const t0 = performance.now();
    // a few small jobs a go, and stop while there's still time left: never a long one
    const spare = () => performance.now() - t0 < ((dl?.timeRemaining?.() ?? 0) > 5 ? 8 : 4);
    do {
      try {
        (hot.shift() ?? jobs.shift()).fn();
      } catch {}
    } while (nextJob() && spare() && (!nextJob().makes || roomToMake(hurry())));
    if (L) handedOver(L.r);
    await nap(8); // (a breath: the next go's in another frame, or near enough)
  }
  pumping = false;
  leaveLine(jobs);
}

/** Get `obj`'s shaders going, all of it, one shader a job (a trophy's a handful of them). */
function compileParts(obj, rank) {
  const parts = [];
  obj.traverse((o) => o.material && parts.push(o));
  for (const lot of lotsOf(parts, 1)) want(() => compileNow(few(lot)), { makes: true, rank });
}
/** Get `obj`'s shaders going (straight away, in the background): nothing's drawn, nothing waits. */
function compileNow(obj) {
  const l = L;
  if (!l) return;
  const r = l.r;
  const cam = l.W.camera;
  const was = r.info.autoReset;
  const planes = r.clippingPlanes;
  const target = r.getRenderTarget();
  const hidden = [];
  obj.traverse((o) => o.visible || (hidden.push(o), (o.visible = true)));
  r.info.autoReset = false;
  try {
    // an empty render first: the renderer's set up as the effects are drawn (the screen, no planes)
    if (target) r.setRenderTarget(null);
    r.clippingPlanes = NO_PLANES;
    r.render(l.blank, cam);
    r.compile(obj, cam, l.scene);
    obj.traverse((o) => {
      for (const m of mats(o)) for (const p of programsOf(m)) if (!primed.has(p) && !waiting.has(p)) waiting.set(p, performance.now());
    });
  } catch {
  } finally {
    for (const o of hidden) o.visible = false;
    r.clippingPlanes = planes;
    if (target) r.setRenderTarget(target);
    r.info.autoReset = was;
  }
  pollSoon(20);
}
function pollSoon(ms) {
  const at = performance.now() + ms;
  if (!waiting.size || (polling && polling <= at)) return;
  clearTimeout(pollTimer);
  polling = at;
  pollTimer = setTimeout(poll, ms);
}
// which programs are made, and asked about? (Looking never waits, so this stands in no line.) Compile.js does
// the asking: told to get on with it while something's on
function poll() {
  polling = 0;
  const now = performance.now();
  if (isOn()) pressing(L.r);
  for (const [p, t0] of waiting) {
    if (!alive(p)) waiting.delete(p);
    else if (!p.isReady || p.isReady()) isNew(L.r, p) || firstUse(p);
    // (a GPU that never says: after a long while it's asked straight out, but only while nothing's
    // showing, so it's never in the middle of a win)
    else if (now - t0 > NEVER && !isOn()) firstUse(p);
  }
  pollSoon(isOn() ? 16 : 100);
}
function firstUse(p) {
  waiting.delete(p);
  if (primed.has(p)) return;
  p.getUniforms(); // (asked already: this just finds the answer)
  p.getAttributes();
  primed.add(p);
  primedN++;
}
function matOk(m) {
  if (okMats.has(m)) return true;
  let n = 0;
  for (const p of programsOf(m)) {
    if (!primed.has(p)) return false;
    n++;
  }
  if (n) okMats.add(m);
  return n > 0;
}
/** Can this be drawn without a freeze? If not, its shaders are sent off to get ready. */
function drawable(o) {
  let ok = true;
  for (const m of mats(o)) if (!matOk(m)) ok = false;
  if (!ok && !asked.has(o)) {
    asked.add(o);
    want(() => compileNow(o), { makes: true, now: true });
  }
  return ok;
}
function allDrawable(obj) {
  let ok = true;
  obj.traverse((o) => {
    for (const m of mats(o)) if (!matOk(m)) ok = false;
  });
  return ok;
}

const plateMat = (map, o = {}) => new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false, ...o });
const PLANE = new THREE.PlaneGeometry(1, 1);

// the titles a banner can have (fx.js says which), painted and sent to the GPU in idle time too
let titleList = [];
export const fxTitles = (list) => (titleList = list);

let warmed = false;
function warmUp() {
  if (warmed) return;
  warmed = true;
  const common = { rank: COMMON };
  const shader = { rank: COMMON, makes: true };
  want(() => {
    const l = layer();
    if (!l) return void setTimeout(() => ((warmed = false), warmUp()), 2000); // (no casino yet)
    for (const t of Object.values(l.tex)) want(() => l.r.initTexture(t), common);
    // the swarms and sparks first (every win has them), as they are: these very meshes
    want(() => compileNow(l.sparks.points), shader);
    for (const s of Object.values(l.swarms)) for (const p of s.parts) want(() => compileNow(p.mesh), shader);
    // the banner's and YOU DIED's plates
    want(() => compileNow(new THREE.Mesh(PLANE, plateMat(l.tex.glow))), shader);
    want(() => compileNow(new THREE.Mesh(PLANE, plateMat(null, { color: 0x000000 }))), shader);
    // then one of every set piece (they're thrown away; their shaders stay). Your level's medal comes
    // round soonest, so it goes with the ones above
    const pieces = [
      () => walletMesh().g,
      () => rubberStamp(),
      () => buildTrophy('cup', 'gold'),
      () => dateProp('bottle'),
      () => candle(),
      () => buildDave().root,
      () => new THREE.Mesh(new THREE.BoxGeometry(1, 1, 0.04), [std(0xe0b45c), std(0xffffff, { map: l.tex.glow })]),
      () => new THREE.Mesh(l.billGeo, l.billMat),
    ];
    // (built in one job, compiled in the next: each a small one)
    want(() => compileParts(medal(1), COMMON), common);
    for (const make of pieces) want(() => compileParts(make(), LATER));
    // and the words, once the font's in (a title painted in the stand-in font would stay that way)
    const fonts = document.fonts?.load ? Promise.all([document.fonts.load(TITLE_FONT), document.fonts.load(DIED_FONT)]) : Promise.resolve();
    fonts
      .catch(() => {})
      .then(() => {
        titleList.forEach((text, level) => want(() => l.r.initTexture(titleFor(text, level).tex), common));
        titleList.forEach((text, level) => level >= 3 && want(() => l.r.initTexture(haloFor(titleFor(text, level))), common));
        want(() => l.r.initTexture(diedTitle()), common);
      });
  }, common);
}

// ---------- the classic: coins and confetti ----------
function spray(o, count, power) {
  const l = L;
  const c = l.cam;
  for (let i = 0; i < count; i++) {
    const a = rand(-1.25, 1.25);
    const sp = rand(1.1, 3.1) * power * M;
    _v.copy(UP).multiplyScalar(Math.cos(a) * sp).addScaledVector(c.flatR, Math.sin(a) * sp).addScaledVector(c.flatF, rand(-0.45, 0.2) * sp);
    _t.copy(o).addScaledVector(c.flatR, rand(-0.04, 0.04) * M);
    if (Math.random() < 0.55) l.swarms.coins.add(_t, _v, rand(0.03, 0.048), rand(2.2, 3.6));
    else l.swarms.confetti.add(_t, _v, rand(0.009, 0.015), rand(2.4, 3.8), pick(CONFETTI));
  }
}
// up out of the bottom corners of your view
function fountain(dir, level) {
  emit(40 + level * 25, 1.2 + level * 0.5, () => {
    const c = L.cam;
    ndcPoint(dir * 0.97, -1, 1.5, _o);
    const a = rand(0.15, 0.55);
    const sp = rand(2.8, 4) * M;
    _v.copy(UP).multiplyScalar(Math.cos(a) * sp).addScaledVector(c.flatR, -dir * Math.sin(a) * sp).addScaledVector(c.flatF, rand(0, 0.25) * sp);
    if (Math.random() < 0.5) L.swarms.coins.add(_o, _v, rand(0.03, 0.048), rand(2, 3));
    else L.swarms.confetti.add(_o, _v, rand(0.009, 0.015), rand(2.4, 3.4), pick(CONFETTI));
  });
}
// somewhere over your head, a little way out in front
function rainPoint(out) {
  const c = L.cam;
  return out.copy(c.pos).addScaledVector(c.flatF, rand(0.4, 2.6) * M).addScaledVector(c.flatR, rand(-1.6, 1.6) * M).addScaledVector(UP, rand(1.05, 1.5) * M);
}

function firework(p, color, scale = 1) {
  const s = L.sparks;
  for (let i = 0; i < 90; i++) {
    _v.randomDirection().multiplyScalar(rand(0.6, 1.9) * scale * M);
    s.add(p, _v, color, rand(1.2, 1.7), 0.9 * scale);
  }
}

/** A gentle shove of your view: the bigger the win, the harder (none if motion's turned down). */
function shake(level) {
  if (calm()) return;
  const amp = [0.006, 0.012, 0.02, 0.03][level] ?? 0.012;
  const dur = [0.45, 0.7, 1, 1.4][level] ?? 0.7;
  let t = 0;
  L.shows.push((dt) => {
    t += dt;
    const k = Math.pow(1 - clamp01(t / dur), 2) * amp;
    L.off.x += Math.sin(t * 53) * k;
    L.off.y += Math.sin(t * 41 + 1.3) * k * 0.7;
    L.roll += Math.sin(t * 29) * k * 0.25;
    return t < dur;
  });
}

// ---------- the WIN banner, hanging in the air in front of you ----------
const TITLE_FONT = '900 190px Cinzel';
function titleArt(text, level) {
  const H = 300;
  const px = 190;
  const pad = 34;
  const gap = 6;
  const font = `900 ${px}px Cinzel, Georgia, serif`;
  const probe = ctx2d(document.createElement('canvas'));
  probe.font = font;
  const chars = [...text];
  const ws = chars.map((ch) => (ch === ' ' ? px * 0.35 : probe.measureText(ch).width));
  const W = Math.ceil(ws.reduce((a, b) => a + b, 0) + gap * (chars.length - 1) + pad * 2);
  const cells = [];
  const at = []; // where each letter starts
  const c = paint(W, H, (x) => {
    x.font = font;
    x.textBaseline = 'middle';
    x.lineJoin = 'round';
    const grd = x.createLinearGradient(0, H * 0.18, 0, H * 0.82);
    const stops = level >= 3 ? ['#ffffff', '#ffe07a', '#ff7a1a', '#c2185b'] : ['#fffbe0', '#ffe07a', '#e0a526', '#a86a0c'];
    [0, 0.33, 0.62, 1].forEach((s, i) => grd.addColorStop(s, stops[i]));
    let cx = pad;
    chars.forEach((ch, i) => {
      const y = H / 2 + 6;
      if (ch !== ' ') {
        // a deep drop shadow, a warm glow round a dark rim, then the gold
        x.fillStyle = '#6b3d05';
        x.fillText(ch, cx, y + 9);
        x.shadowColor = 'rgba(255, 190, 60, 0.85)';
        x.shadowBlur = 26;
        x.strokeStyle = '#4a2a03';
        x.lineWidth = 10;
        x.strokeText(ch, cx, y);
        x.shadowBlur = 0;
        x.fillStyle = grd;
        x.fillText(ch, cx, y);
      }
      at.push(cx);
      cells.push([i ? cx - gap / 2 : 0, i === chars.length - 1 ? W : cx + ws[i] + gap / 2]);
      cx += ws[i] + gap;
    });
  });
  return { tex: canvasTex(c), cells, at, chars, W, H };
}
// ✨ the light a JACKPOT! throws round itself. (It hangs in front of the casino's picture, not in it, so the
// picture's own glow can't: picture3d.js.) Just the words, out of focus, on a small sheet
const HALO = { pad: 130, k: 0.25 }; // how far it reaches past the title's canvas, and how small it's painted
function haloFor(art) {
  if (art.halo) return art.halo;
  const { pad, k } = HALO;
  const c = paint(Math.ceil((art.W + pad * 2) * k), Math.ceil((art.H + pad * 2) * k), (x, w) => {
    x.scale(k, k);
    x.font = TITLE_FONT + ', Georgia, serif';
    x.textBaseline = 'middle';
    // (only the shadows: the words themselves are off the edge of the sheet)
    x.shadowOffsetX = w * 2;
    for (const [color, blur] of [['rgba(255, 120, 30, 0.9)', 30], ['rgba(255, 170, 70, 0.75)', 13]]) {
      x.shadowColor = color;
      x.shadowBlur = blur;
      art.chars.forEach((ch, i) => ch !== ' ' && x.fillText(ch, art.at[i] + pad - (w * 2) / k, art.H / 2 + 6 + pad));
    }
  });
  return (art.halo = canvasTex(c));
}
// a title's painted once and kept (WIN, BIG WIN, MEGA WIN, JACKPOT!: painted while you're idle)
const titles = new Map();
function titleFor(text, level) {
  const key = text + (level >= 3 ? ' *' : '');
  let art = titles.get(key);
  if (!art) {
    art = titleArt(text, level);
    // (one painted before the font's in gets painted again next time, and thrown away after)
    if (titles.size < 12 && document.fonts?.check?.(TITLE_FONT) !== false) titles.set(key, art);
    else art.temp = true;
  }
  return art;
}

function amountArt() {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 180;
  const x = ctx2d(c);
  const tex = canvasTex(c);
  let shown = null;
  return {
    tex,
    set(text) {
      if (text === shown) return;
      shown = text;
      x.clearRect(0, 0, 1024, 180);
      let px = 120;
      x.font = `800 ${px}px Inter, system-ui, sans-serif`;
      const w = x.measureText(text).width;
      if (w > 960) {
        px = Math.floor((px * 960) / w);
        x.font = `800 ${px}px Inter, system-ui, sans-serif`;
      }
      x.textAlign = 'center';
      x.textBaseline = 'middle';
      x.shadowColor = 'rgba(94, 224, 143, 0.9)';
      x.shadowBlur = 24;
      x.fillStyle = '#0a5a2c';
      x.fillText(text, 512, 96);
      x.shadowBlur = 0;
      x.fillStyle = '#ffffff';
      x.fillText(text, 512, 90);
      tex.needsUpdate = true;
    },
  };
}

function banner(level, net, title, countMs) {
  const l = L;
  const root = new THREE.Group();
  const inner = new THREE.Group();
  root.add(inner);
  const own = []; // geometries and textures made just for this one
  const plate = (map, w, h, o) => {
    const m = new THREE.Mesh(PLANE, plateMat(map, o));
    m.scale.set(w, h, 1);
    inner.add(m);
    return m;
  };
  // a dark halo behind, so it reads over the brightest slot machine; the rays; a gold flash
  const dim = plate(l.tex.glow, 5.6, 3, { color: 0x000000 });
  dim.position.z = -0.4;
  const rays = plate(l.tex.rays, 4.6, 4.6, { blending: THREE.AdditiveBlending });
  rays.position.z = -0.3;
  const flash = plate(l.tex.glow, 5.4, 5.4, { color: 0xffe9a0, blending: THREE.AdditiveBlending });
  flash.position.z = -0.2;
  // the title, a letter at a time (so each one can bounce)
  const art = titleFor(title, level);
  if (art.temp) own.push(art.tex);
  const hM = level ? 0.75 : 0.55; // metres: the title's canvas height (its letters, about a third of it)
  const titleY = 0.16;
  const per = hM / art.H;
  // (a jackpot's lit up: the glow's behind the letters, and follows the same dial as every other glow)
  let halo = null;
  if (level >= 3) {
    halo = plate(haloFor(art), (art.W + HALO.pad * 2) * per, (art.H + HALO.pad * 2) * per, { blending: THREE.AdditiveBlending });
    halo.position.set(0, titleY, -0.1);
    if (art.temp) own.push(art.halo);
  }
  const letters = [];
  art.chars.forEach((ch, i) => {
    if (ch === ' ') return;
    const [a, b] = art.cells[i];
    const geo = new THREE.PlaneGeometry((b - a) * per, hM);
    const uv = geo.attributes.uv;
    for (let k = 0; k < uv.count; k++) uv.setX(k, (a + uv.getX(k) * (b - a)) / art.W);
    own.push(geo);
    const m = new THREE.Mesh(geo, plateMat(art.tex));
    m.position.set(((a + b) / 2 - art.W / 2) * per, titleY, 0);
    m.userData.i = i;
    inner.add(m);
    letters.push(m);
  });
  const amount = amountArt();
  own.push(amount.tex);
  amount.set('+$0');
  const amtH = level ? 0.3 : 0.24;
  const amt = plate(amount.tex, (amtH * 1024) / 180, amtH);
  amt.position.y = level ? -0.3 : -0.24;
  const width = Math.max(art.W * per, (amtH * 1024) / 180 * 0.8);
  l.head.add(root);
  compileNow(root); // (its shaders were made in idle time: this just finds them)
  l.heads++;

  const D = 2.2;
  let t = 0;
  let outT = -1;
  let counted = -1;
  let painted = -1;
  const period = level >= 3 ? 1 : 1.8;
  l.shows.push((dt) => {
    t += dt;
    if (outT >= 0) outT += dt;
    const fade = outT >= 0 ? 1 - clamp01(outT / 0.6) : 1;
    // always fits across your view, whatever the window's shape
    const fit = Math.min(1, (viewWidth(D) * 0.9) / width);
    root.position.set(0, 0.04 * M, -D * M);
    root.scale.setScalar(M * fit);
    const u = t / 0.55;
    inner.scale.setScalar(lerp(3.2, 1, slam(u)));
    dim.material.opacity = 0.55 * clamp01(t / 0.2) * fade;
    rays.material.opacity = (level ? 0.85 : 0.45) * clamp01(t / 0.6) * fade;
    rays.rotation.z -= (dt * Math.PI * 2) / (level >= 2 ? 4 : 8);
    flash.material.opacity = (level ? 1 : 0.6) * Math.max(0, 1 - t / 1.1) * fade;
    if (halo) {
      halo.visible = glowing();
      halo.material.opacity = (0.8 + 0.12 * Math.sin(t * 3.4)) * clamp01(t / 0.5) * fade;
    }
    for (const m of letters) {
      const i = m.userData.i;
      const ph = t - i * (level >= 3 ? 0.05 : 0.07);
      const b = ph > 0 ? 0.5 - 0.5 * Math.cos((ph / period) * Math.PI * 2) : 0;
      m.position.y = titleY + b * 0.04;
      m.scale.setScalar(1 + b * 0.06);
      m.material.opacity = clamp01(u / 0.6) * fade;
      // a jackpot's letters shimmer through the colours
      if (level >= 3) m.material.color.setHSL((t * 0.8 + i * 0.07) % 1, 0.75, 0.82);
    }
    const cu = Math.min(1, (t * 1000) / countMs);
    // the count, 25 times a second is plenty (each one's a fresh picture for the GPU)
    if (cu >= 1 || t - painted >= 0.04) {
      painted = t;
      amount.set('+' + money(net * (1 - Math.pow(1 - cu, 3))));
    }
    if (cu >= 1 && counted < 0) counted = t;
    const pop = counted >= 0 ? Math.sin(clamp01((t - counted) / 0.35) * Math.PI) * 0.25 : 0;
    amt.scale.set(((amtH * 1024) / 180) * (1 + pop), amtH * (1 + pop), 1);
    amt.material.opacity = clamp01(u / 0.6) * fade;
    if (outT < 0.6) return true;
    l.heads--;
    root.removeFromParent();
    root.traverse((o) => o.material?.dispose());
    for (const x of own) x.dispose();
    return false;
  });
  return { finish: () => outT < 0 && (outT = 0) };
}

/** 🎉 A win: the banner in front of you, coins and confetti round you, a shove. */
export function fxCelebrate({ net, level, origin, title, countMs }) {
  const l = layer();
  if (!l) return { finish() {} };
  basis();
  const o = screenPoint(origin?.x ?? innerWidth / 2, origin?.y ?? innerHeight * 0.35, 1.8, new THREE.Vector3());
  spray(o, 70 + level * 70, 1 + level * 0.15);
  if (level >= 1) {
    fountain(-1, level);
    fountain(1, level);
  }
  if (level >= 2) {
    later(0.45, () => spray(ndcPoint(-0.5, 0.1, 1.8, new THREE.Vector3()), 60, 1.1));
    later(0.8, () => spray(ndcPoint(0.5, 0.1, 1.8, new THREE.Vector3()), 60, 1.1));
  }
  // a jackpot: it rains coins, all round you
  if (level >= 3) emit(90, 3.5, () => L.swarms.coins.add(rainPoint(_o), _v.set(0, -rand(0.3, 1.2) * M, 0), rand(0.03, 0.048), rand(2.6, 3.4)));
  shake(level);
  return banner(level, net, title, countMs);
}

/** A coin and confetti burst from a point on the screen. */
export function fxConfetti(x, y, count, power) {
  if (!layer()) return;
  basis();
  spray(screenPoint(x, y, 1.8, new THREE.Vector3()), count, power);
}

// ---------- YOU DIED ----------
function textArt(text, { font, color, glow, stroke, w, h, spacing = 0 }) {
  return canvasTex(
    paint(w, h, (x) => {
      x.font = font;
      x.textAlign = 'center';
      x.textBaseline = 'middle';
      if ('letterSpacing' in x) x.letterSpacing = `${spacing}px`;
      // a long line shrinks to fit rather than run off the ends
      const fit = Math.min(1, (w * 0.94) / Math.max(1, x.measureText(text).width));
      if (fit < 1) {
        x.translate(w / 2, h / 2);
        x.scale(fit, fit);
        x.translate(-w / 2, -h / 2);
      }
      if (stroke) {
        // a dark rim: it reads on the brightest felt
        x.lineJoin = 'round';
        x.lineWidth = 8;
        x.strokeStyle = stroke;
        x.strokeText(text, w / 2, h / 2);
      }
      if (glow) {
        x.shadowColor = glow;
        x.shadowBlur = 22;
      }
      x.fillStyle = color;
      x.fillText(text, w / 2, h / 2);
    })
  );
}
const DIED_FONT = '400 170px Cinzel';
let died = null;
// YOU DIED itself is painted once (in idle time) and kept; only the line under it is new each time
const diedTitle = () =>
  (died ??= textArt('YOU DIED', { font: '400 170px Cinzel, "Times New Roman", serif', color: '#a4161a', glow: 'rgba(164, 22, 26, 0.6)', w: 1400, h: 260, spacing: 10 }));

/** 💀 The lights go down, your knees go, and it's written across your eyes. */
export function fxDied({ line }) {
  const l = layer();
  if (!l) return { finish() {} };
  basis();
  const root = new THREE.Group();
  root.scale.setScalar(M);
  l.head.add(root);
  const D = 1.5;
  const TW = 2; // metres: how wide the words' canvas is, out there
  // the casino darkens (drawn first among these, so the words stay bright)
  const dim = new THREE.Mesh(PLANE, plateMat(null, { color: 0x000000, opacity: 0 }));
  dim.renderOrder = -2;
  dim.position.z = -0.3;
  const band = new THREE.Mesh(PLANE, plateMat(l.tex.band, { opacity: 0 }));
  band.renderOrder = -1;
  band.position.z = -D;
  const title = new THREE.Mesh(PLANE, plateMat(diedTitle(), { opacity: 0 }));
  title.position.set(0, 0.03, -D);
  const subTex = textArt(line.toUpperCase(), { font: '800 38px Cinzel, serif', color: '#f6ead6', stroke: 'rgba(8, 2, 2, 0.92)', w: 1400, h: 90, spacing: 7 });
  const sub = new THREE.Mesh(PLANE, plateMat(subTex, { opacity: 0 }));
  sub.position.set(0, -0.2, -D);
  root.add(dim, band, title, sub);
  compileNow(root); // (its shaders were made in idle time: this just finds them)
  l.heads++;
  // embers drifting up in the dark
  emit(22, 3.6, () => {
    const c = L.cam;
    _o.copy(c.pos).addScaledVector(c.flatF, rand(0.9, 2.4) * M).addScaledVector(c.flatR, rand(-1.3, 1.3) * M).addScaledVector(UP, rand(-1, -0.35) * M);
    _v.copy(UP).multiplyScalar(rand(0.12, 0.35) * M).addScaledVector(c.flatR, rand(-0.06, 0.06) * M);
    L.sparks.add(_o, _v, pick([0xff3b1a, 0xff7a1a, 0xa4161a]), rand(2.4, 3.4), -0.03, 0.2);
  });
  let t = 0;
  let outT = -1;
  l.shows.push((dt) => {
    t += dt;
    if (outT >= 0) outT += dt;
    const fade = outT >= 0 ? 1 - clamp01(outT / 0.6) : 1;
    const cam = l.W.camera;
    const tan = Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2);
    // the dark covers all you can see; the band runs right across
    dim.scale.set(2 * 0.3 * tan * cam.aspect * 1.3, 2 * 0.3 * tan * 1.3, 1);
    dim.material.opacity = 0.35 * ease(t / 1.6) * fade;
    band.scale.set(viewWidth(D) * 1.15, 0.74, 1);
    band.material.opacity = ease((t - 0.1) / 1) * fade;
    const fit = Math.min(1, (viewWidth(D) * 0.92) / (TW * 1.08));
    const k = ease((t - 0.35) / 4.2);
    const s = fit * lerp(0.94, 1.08, k);
    title.scale.set(TW * s, ((TW * 260) / 1400) * s, 1);
    title.material.opacity = clamp01((t - 0.35) / 1.47) * fade;
    sub.scale.set(TW * fit, ((TW * 90) / 1400) * fit, 1);
    sub.material.opacity = ease((t - 1.6) / 1.2) * fade;
    // your knees go, and the room tips a little
    if (!calm()) {
      const e = ease(t / 1.6) * fade;
      L.off.y -= 0.07 * e;
      L.roll += 0.03 * e;
    }
    if (outT < 0.6) return true;
    l.heads--;
    root.removeFromParent();
    root.traverse((o) => o.material?.dispose());
    subTex.dispose();
    return false;
  });
  return { finish: () => outT < 0 && (outT = 0) };
}

// ---------- set pieces: something held up in front of you, following your gaze lazily ----------
function present(obj, dist, up = 0) {
  const g = new THREE.Group();
  g.add(obj);
  L.scene.add(g);
  const p = { g, dist, up, init: false, a: 0, k: 1 };
  follow(p, 0);
  return p;
}
/** Hold `obj` up in front of you once its shaders are ready (straight away if they were warmed), and
 *  once when() says so. */
function stage(obj, dist, up, start, when = () => true) {
  compileNow(obj); // (known shaders: found at once; a new one, an avatar's outfit say, starts compiling)
  const t0 = performance.now();
  const go = () => {
    // (and if the GPU's slow, it goes up anyway after a while: draw() keeps back what isn't ready)
    if (!allDrawable(obj) && performance.now() - t0 < 5000) {
      L.askedFor = performance.now();
      pollSoon(16);
      return void setTimeout(go, 40);
    }
    if (!when()) return void setTimeout(go, 120);
    basis();
    start(present(obj, dist, up));
  };
  go();
}
// While a WIN banner or YOU DIED is up, a set piece keeps out of the words' way: smaller, down in
// the bottom right of your view. Once they've gone it drifts back to the middle.
const ASIDE = { x: 0.66, y: -0.6, k: 0.55 };
function follow(p, dt) {
  if (p.aside && standBeside(p, dt)) return;
  const c = L.cam;
  const cam = L.W.camera;
  const first = !p.init;
  // (on its way out it stays where it is: p.hold)
  if (!p.hold) p.a = first ? +(L.heads > 0) : lerp(p.a, +(L.heads > 0), 1 - Math.exp(-dt * 5));
  const tan = Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2);
  const side = p.a * ASIDE.x * p.dist * tan * cam.aspect;
  const up = lerp(p.up, ASIDE.y * p.dist * tan, p.a);
  p.k = lerp(1, ASIDE.k, p.a);
  _t.copy(c.pos).addScaledVector(c.fwd, p.dist * M).addScaledVector(c.up, up * M).addScaledVector(c.right, side * M);
  const k = first ? 1 : 1 - Math.exp(-dt * 6);
  p.init = true;
  p.g.position.lerp(_t, k);
  p.g.quaternion.slerp(c.quat, k);
  p.g.scale.setScalar(p.k);
}
// 🎰 Sat at a machine that fills your view (Dragon Rush), a trophy stands somewhere it's in nobody's way
// (room.spare): never on the reels, a bonus screen, a button or what you've won.
const seatEye = new THREE.Vector3();
const seatQuat = new THREE.Quaternion();
const unturn = new THREE.Quaternion();
/** Its reels are going, or there's a bonus screen or a win on its glass (that stays up a while after they've stopped). */
const showing = (w) => gameOn(w) || w.room.onGlass;
/** That machine, if one's got you (or you got up, and it's still showing you something). */
const machine = () => allWings().find((w) => w.room?.spare && w.inside && w.gamePos && (w.seat > 0.02 || showing(w)));
/** Is all of this in view? (x, y) from the stool, a metre ahead; r, h: half as wide and as high as it is. */
function inView(x, y, r, h) {
  const cam = L.W.camera;
  const tall = Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2) * 0.985;
  for (const i of [-1, 1])
    for (const j of [-1, 1]) {
      _v.set(x + i * r, y + j * h, -1).applyQuaternion(seatQuat).applyQuaternion(unturn);
      if (_v.z > -0.1 || Math.abs(_v.x / _v.z) > tall * cam.aspect || Math.abs(_v.y / _v.z) > tall) return false;
    }
  return true;
}
/** Where there's room for one just now, as big as it'll go: { on (which spot), x, y, k (how big) }, or null. */
function beside(w, only = null) {
  seatQuat.copy(w.q).multiply(w.gameQuat);
  unturn.copy(L.W.camera.quaternion).invert();
  const spots = only ? [only] : w.room.spare;
  // (the first one with room for a proper one; a small one's better than none)
  for (const [most, least] of [[0.85, 0.5], [0.45, 0.3]])
    for (const on of spots)
      for (let k = most; k > least - 0.01; k -= 0.05) {
        // (off to the side, it's nearer than it looks: it takes up more of your view)
        const r = 0.125 * k * (1 + 0.5 * Math.abs(on.at[0]));
        const h = 0.14 * k * (1 + 0.6 * Math.abs(on.at[1]));
        const x = on.at[0] + on.grow[0] * r;
        const y = on.at[1] + on.grow[1] * h;
        if (inView(x, y, r, h)) return { on, x, y, k };
      }
  return null;
}
/** Nothing in a trophy's way? (Sitting down, looking right round behind you, on foot while it's still playing, or its glass is lit up: in a moment.) */
function roomForOne() {
  const w = machine();
  return !w || (w.seat > 0.98 && !!beside(w));
}
/** Keep it there while the machine has you. False: it hasn't, so it's in front of you as ever. */
function standBeside(p, dt) {
  const w = machine();
  if (!w) return false;
  // (you got up while it was there? It stays put till the machine's done, not across the glass after you)
  const up = w.seat < 0.5;
  if (up && !(p.spot && showing(w))) return false;
  const first = !p.init;
  // (look round and it stays by the machine, in the spot it went up in: it never crosses the glass)
  const at = up ? p.spot : beside(w, p.spot?.on) ?? p.spot;
  if (!at) return false;
  p.spot = at;
  seatQuat.copy(w.q).multiply(w.gameQuat);
  _t.set(at.x, at.y, -1).multiplyScalar(p.dist * M).applyQuaternion(seatQuat).add(seatEye.copy(w.gamePos).applyMatrix4(w.M));
  const k = first ? 1 : 1 - Math.exp(-dt * 6);
  p.init = true;
  p.a = 0;
  p.k = lerp(p.k, at.k, k);
  p.g.position.lerp(_t, k);
  p.g.quaternion.slerp(L.cam.quat, k);
  p.g.scale.setScalar(p.k);
  return true;
}
// somewhere round it, on your view's plane (metres)
const around = (g, rx, ry) => {
  const c = L.cam;
  return new THREE.Vector3().copy(g.getWorldPosition(_t)).addScaledVector(c.right, rand(-rx, rx) * M).addScaledVector(c.up, rand(-ry, ry) * M);
};

export function createFlair() {
  /** Throw a burst of your style from (x, y) on screen (or from `at` in the world). level 0..3 = WIN .. JACKPOT. */
  function burst(style, { x = innerWidth / 2, y = innerHeight * 0.4 } = {}, level = 1, at = null) {
    const l = layer();
    if (!l) return;
    basis();
    const c = l.cam;
    const o = at ? new THREE.Vector3().copy(at) : screenPoint(x, y, 1.8, new THREE.Vector3());
    const n = 14 + level * 10;
    if (style === 'fireworks') {
      const cols = [0xff2d9a, 0x2de0ff, 0xffd23f, 0x5ee08f, 0xb066ff];
      for (let i = 0; i < 3 + level * 2; i++) later(i * 0.26, () => firework(ndcPoint(rand(-0.7, 0.7), rand(0, 0.75), rand(2.6, 4)), cols[i % cols.length]));
    } else if (style === 'money') {
      // it's raining money, all round you
      for (let i = 0; i < n + 10; i++) {
        _v.copy(c.flatR).multiplyScalar(rand(-0.3, 0.3) * M).addScaledVector(UP, -rand(0.1, 0.5) * M);
        l.swarms.money.add(rainPoint(_o), _v, rand(0.05, 0.07), rand(3.4, 4.6));
      }
    } else {
      const s = l.swarms[style];
      if (!s) return;
      for (let i = 0; i < n; i++) {
        const a = rand(Math.PI * 0.15, Math.PI * 0.85);
        const sp = rand(1.6, 3.2) * M;
        const side = Math.random() < 0.5 ? -1 : 1;
        _v.copy(c.flatR).multiplyScalar(Math.cos(a) * sp * side).addScaledVector(UP, Math.sin(a) * sp).addScaledVector(c.flatF, rand(-0.35, 0.2) * sp);
        s.add(o, _v, rand(0.04, 0.065), rand(2.2, 3.2), style === 'heartsfx' ? pick(HEART_COLORS) : null);
      }
    }
  }

  /** 👛 Bills fly from `fromEl` into a wallet in front of you, which snaps shut and flies off to `toEl`. */
  function cashOut({ fromEl, toEl, amount, onDone }) {
    const l = layer();
    if (!l) return void onDone?.();
    basis();
    // all of it stays put in front of your eyes: it's going from one thing on your screen to another
    const root = new THREE.Group();
    root.scale.setScalar(M);
    l.head.add(root);
    const { g, hinge } = walletMesh();
    const unit = 0.075; // metres per wallet unit: about 18 cm across
    const home = new THREE.Vector3(0, -0.02, -0.9);
    g.position.copy(home);
    g.rotation.set(0.25, -0.35, 0);
    g.scale.setScalar(0.001);
    root.add(g);
    compileNow(root);
    const from = headPoint(...elNdc(fromEl), 0.8);
    const nBills = Math.min(12, 3 + Math.round(Math.log10(Math.max(1, amount)) * 3));
    const flying = [];
    const tClose = 0.35 + nBills * 0.09 + 0.6;
    const tFly = tClose + 0.45;
    let t = 0;
    l.shows.push((dt) => {
      t += dt;
      // pop in
      const pop = Math.min(1, t / 0.35);
      g.scale.setScalar(unit * ease(pop) * (1 + Math.sin(pop * Math.PI) * 0.12) + 0.0001);
      g.rotation.y = -0.35 + Math.sin(t * 2) * 0.08;
      // bills, one after another
      while (flying.length < nBills && t > 0.35 + flying.length * 0.09) {
        const b = new THREE.Mesh(l.billGeo, l.billMat);
        b.position.copy(from);
        root.add(b);
        flying.push({ b, t0: t, spin: rand(-1, 1) });
      }
      for (const f of flying) {
        if (!f.b.parent) continue;
        const k = (t - f.t0) / 0.55;
        const e = ease(k);
        f.b.position.lerpVectors(from, home, e);
        f.b.position.y += unit * 0.2 * e + Math.sin(e * Math.PI) * 0.1;
        f.b.rotation.set(0.3, 0, f.spin * (1 - e) * 3);
        f.b.scale.setScalar(unit * lerp(0.55, 0.4, e));
        if (k >= 1) f.b.removeFromParent();
      }
      // snap shut
      hinge.rotation.x = lerp(1.35, 0, ease((t - tClose) / 0.22));
      // then off to your wallet
      if (t > tFly) {
        const to = headPoint(...elNdc(toEl), 0.8, _o);
        const k = ease((t - tFly) / 0.5);
        g.position.lerpVectors(home, to, k);
        g.scale.setScalar(unit * lerp(1, 0.25, k));
        g.rotation.y += dt * 8 * k;
      }
      if (t <= tFly + 0.5) return true;
      onDone?.();
      root.removeFromParent();
      for (const f of flying) f.b.removeFromParent();
      disposeTree(g);
      return false;
    });
  }

  const cups = []; // trophies waiting their turn
  let cupUp = false; // (there's one up, or waiting to go up)
  let standing = false; // …and this is only while you can see it
  /**
   * 🏆 A new trophy spins up in front of you, glints, and heads off to your shelf. Several at once? One
   * after the other, each with its moment. when(): anything else it should wait for. onUp(): there it is.
   */
  function trophy(kind, tier, { when, onUp } = {}) {
    cups.push({ kind, tier, when, onUp });
    if (!cupUp) nextCup();
  }
  function nextCup() {
    const cup = cups.shift();
    cupUp = !!cup;
    if (!cup) return;
    const l = layer();
    if (!l) return void (cup.onUp?.(), nextCup()); // (no casino to show it in: the news, at least)
    const { kind, tier } = cup;
    basis();
    const g = new THREE.Group();
    const tr = buildTrophy(kind, tier);
    tr.position.y = -0.35;
    g.add(tr);
    g.rotation.x = 0.15;
    g.scale.setScalar(0.001);
    const size = 0.5 * M; // a trophy about 40 cm tall
    const when = () => (cup.when?.() ?? true) && roomForOne();
    stage(g, 1.5, 0.05, (p) => {
      p.aside = true;
      p.init = false; // (straight to its spot: no flying in across the reels)
      follow(p, 0);
      cup.onUp?.();
      standing = true;
      // (beside a machine: small ones, that stay by it)
      for (let i = 0; i < 2; i++) later(0.3 + i * 0.25, () => (p.spot ? firework(around(p.g, 0.06, 0.1), [0xffd23f, 0xfff2b0][i], 0.2) : firework(around(p.g, 0.45 * p.k, 0.25 * p.k), [0xffd23f, 0xfff2b0][i], 0.6 * p.k)));
      let k = 0;
      l.shows.push((dt) => {
        k += dt;
        follow(p, dt);
        const inK = ease(k / 0.5);
        const out = k > 2.6 ? ease((k - 2.6) / 0.45) : 0;
        g.scale.setScalar(size * inK * (1 - out) + 0.001);
        g.rotation.y += dt * (1.2 + (1 - inK) * 10);
        // (off up to your shelf; or, tucked in the corner under a banner, off down out of its way; or,
        // beside a machine, away from the machine)
        const way = p.spot?.on.grow;
        if (out) p.hold ??= way ? way[1] * 0.4 : p.a > 0.5 ? -0.3 : 0.4;
        g.position.set(out * (way ? way[0] : 1) * 0.9 * M, (Math.sin(k * 2) * 0.01 + out * (p.hold ?? 0)) * M, 0);
        if (k <= 3.05) return true;
        p.g.removeFromParent();
        disposeTree(g);
        standing = false;
        nextCup();
        return false;
      });
    }, when);
  }

  /** 🎟️ Your loyalty card, held up in front of you: stamped REDEEMED, then flipped to show the prize. */
  function stampCard(onDone) {
    const l = layer();
    if (!l) return void onDone?.();
    basis();
    const size = 0.1 * M; // the card's about 32 cm across: a big novelty one
    const front = cardTexture('front');
    const redeemed = cardTexture('redeemed');
    const back = cardTexture('back');
    const edge = new THREE.MeshStandardMaterial({ color: 0xe0b45c, metalness: 0.6, roughness: 0.3 });
    // matte card stock (a shiny finish washes the print out)
    const faceMat = new THREE.MeshStandardMaterial({ map: front, roughness: 0.9, envMapIntensity: 0.25 });
    const backMat = new THREE.MeshStandardMaterial({ map: back, roughness: 0.9, envMapIntensity: 0.25 });
    const card = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2, 0.04), [edge, edge, edge, edge, faceMat, backMat]);
    const g = new THREE.Group();
    g.add(card);
    const stamp = rubberStamp();
    stamp.rotation.x = Math.PI / 2; // stands on the card, facing you
    stamp.position.set(0.2, 0, 3);
    g.add(stamp);
    g.rotation.set(-0.35, 0, 0);
    g.scale.setScalar(0.001);
    let k = 0;
    let slammed = false;
    let told = false;
    stage(g, 0.8, -0.03, (p) => l.shows.push((dt) => {
      k += dt;
      follow(p, dt);
      // fly in with a spin
      const inK = ease(k / 0.5);
      g.scale.setScalar(size * inK + 0.001);
      g.rotation.z = (1 - inK) * -1.2;
      g.position.x = 0;
      // the stamp comes down... SLAM
      if (k > 0.7 && k < 1.3) {
        const d = (k - 0.7) / 0.35;
        stamp.position.z = d < 1 ? lerp(3, 0.05, d * d) : lerp(0.05, 3, ease((k - 1.05) / 0.25));
        if (d >= 1 && !slammed) {
          slammed = true;
          faceMat.map = redeemed;
          faceMat.needsUpdate = true;
        }
      }
      if (k >= 1.3) stamp.visible = false;
      if (slammed && k < 1.4) g.position.x = Math.sin(k * 90) * 0.006 * M * (1.4 - k) * 10;
      // flip over to the prize
      if (k > 1.9) g.rotation.y = Math.PI * ease((k - 1.9) / 0.6);
      if (k > 2.6 && !told) {
        told = true;
        onDone?.();
      }
      // and away
      const out = k > 4.2 ? ease((k - 4.2) / 0.45) : 0;
      if (out) {
        g.scale.setScalar(size * (1 - out) + 0.001);
        g.position.y = -out * 0.25 * M;
        g.rotation.z = out * 1.5;
      }
      if (k <= 4.7) return true;
      p.g.removeFromParent();
      disposeTree(g);
      redeemed.dispose();
      front.dispose();
      return false;
    }));
  }

  // a couple (and maybe a scene around them)
  function couple({ me, them }) {
    const g = new THREE.Group();
    const a = buildAvatar(me);
    const b = buildAvatar(them);
    a.root.position.set(-1.35, 0, 0);
    a.root.rotation.y = Math.PI / 2 - 0.35; // facing each other, a little towards you
    b.root.position.set(1.35, 0, 0);
    b.root.rotation.y = -Math.PI / 2 + 0.35;
    g.add(a.root, b.root);
    return { g, a, b };
  }
  // the little scene appears in the air in front of you, like a memory you'll never get back
  function showScene(g, { secs, tick, onDone, cleanup }) {
    const l = layer();
    if (!l) {
      cleanup();
      disposeTree(g);
      return void onDone?.();
    }
    const size = 0.3 * M; // an avatar's about 60 cm tall in it
    g.rotation.x = 0.28;
    g.scale.setScalar(0.001);
    // (its outfits might be new to the GPU: compiled first, in the background, then shown)
    stage(g, 2.6, -0.3, (p) => {
      let k = 0;
      l.shows.push((dt) => {
        k += dt;
        follow(p, dt);
        const inK = ease(k / 0.5);
        const out = k > secs - 0.45 ? ease((k - (secs - 0.45)) / 0.45) : 0;
        g.scale.setScalar(size * inK * (1 - out) + 0.001);
        g.rotation.y = Math.sin(k * 0.6) * 0.18;
        tick(k, g);
        if (k <= secs) return true;
        p.g.removeFromParent();
        cleanup();
        disposeTree(g);
        onDone?.();
        return false;
      });
    });
  }
  const at = (g, y) => g.localToWorld(new THREE.Vector3(0, y, 0));

  /** 💌 A date: the two of you at a candlelit table, with whatever the date was. */
  function date({ me, them, prop }, onDone) {
    const { g, a, b } = couple({ me, them });
    const table = new THREE.Group();
    const top = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.0, 0.08, 32), std(0xf4ecdc));
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.3, 1.3, 12), std(0x2a1a10));
    leg.position.y = -0.68;
    table.add(top, leg);
    const c = candle();
    c.position.set(-0.35, 0.04, -0.2);
    const pr = dateProp(prop);
    pr.position.set(0.25, 0.04, 0.1);
    table.add(c, pr);
    table.position.y = 0.05;
    g.add(table);
    let hearted = false;
    showScene(g, {
      secs: 4.6,
      tick: (k) => {
        const t = k + 10;
        animateAvatar(a, t, { emote: k > 1.4 && k < 3.4 ? 'wave' : null });
        animateAvatar(b, t + 1.3, { emote: k > 1.1 && k < 3.8 ? 'peace' : null });
        c.userData.flame.scale.set(1 + Math.sin(k * 30) * 0.15, 1.8 + Math.sin(k * 23) * 0.3, 1);
        if (!hearted && k > 1.2) {
          hearted = true;
          burst('heartsfx', {}, 1, at(g, 1.6));
        }
      },
      onDone,
      cleanup: () => (disposeAvatar(a), disposeAvatar(b)),
    });
  }

  /** 💍 A Vegas wedding: a flower arch, the two of you, and Dave, who wasn't invited. */
  function wedding({ me, them }, onDone) {
    const { g, a, b } = couple({ me, them });
    const white = std(0xffffff);
    const arch = new THREE.Mesh(new THREE.TorusGeometry(2.3, 0.1, 10, 40, Math.PI), white);
    arch.position.set(0, 0.2, -0.6);
    g.add(arch);
    // the flowers: one mesh, many spheres would be 15 draw calls
    const flowers = new THREE.InstancedMesh(new THREE.SphereGeometry(0.16, 10, 8), std(0xffffff), 15);
    for (let i = 0; i <= 14; i++) {
      const ang = (i / 14) * Math.PI;
      _m.makeTranslation(Math.cos(ang) * 2.3, 0.2 + Math.sin(ang) * 2.3, -0.6);
      flowers.setMatrixAt(i, _m);
      flowers.setColorAt(i, _c.setHex([0xff8fb5, 0xffffff, 0xff3b6b][i % 3]));
    }
    g.add(flowers);
    for (const x of [-2.3, 2.3]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 1.6, 12), white);
      post.position.set(x, -0.6, -0.6);
      g.add(post);
    }
    const aisle = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 4), std(0xc0182a, { side: THREE.DoubleSide }));
    aisle.rotation.x = -Math.PI / 2;
    aisle.position.set(0, -1.38, 0.8);
    g.add(aisle);
    // the best man. nobody asked him.
    const dave = buildDave();
    dave.root.scale.setScalar(0.85);
    dave.root.position.set(3.4, -0.1, 0.4);
    dave.root.rotation.y = -0.6;
    g.add(dave.root);
    // the sign over the arch
    const signTex = canvasTex(
      paint(1024, 220, (x) => {
        x.textAlign = 'center';
        x.textBaseline = 'middle';
        x.shadowColor = '#ff3d00';
        x.shadowBlur = 24;
        x.fillStyle = '#fff3b0';
        x.font = '900 92px Cinzel, Georgia, serif';
        x.fillText('💍 JUST MARRIED', 512, 82);
        x.shadowBlur = 8;
        x.fillStyle = '#ffd6a0';
        x.font = '600 34px Cinzel, Georgia, serif';
        x.fillText('Vegas style · best man: Dave (uninvited)', 512, 176);
      })
    );
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(6, (6 * 220) / 1024), plateMat(signTex, { opacity: 0 }));
    sign.position.set(0, 3.25, -0.5);
    g.add(sign);
    let shown = false;
    showScene(g, {
      secs: 6.2,
      tick: (k) => {
        const t = k + 10;
        // lean in for the kiss
        a.root.position.x = -1.35 + clamp01((k - 1.6) / 0.8) * 0.55;
        b.root.position.x = 1.35 - clamp01((k - 1.6) / 0.8) * 0.55;
        animateAvatar(a, t, { emote: k > 3 ? 'wave' : null });
        animateAvatar(b, t + 0.7, { emote: k > 3 ? 'wave' : null });
        dave.armR.g.rotation.x = -2.4 + Math.sin(k * 8) * 0.3; // CHEERS 🍺
        sign.material.opacity = clamp01((k - 2.4) / 0.3) * clamp01((5 - k) / 0.5);
        if (!shown && k > 2.4) {
          shown = true;
          burst('heartsfx', {}, 2, at(g, 1.6));
          burst('fireworks', {}, 2);
        }
      },
      onDone,
      cleanup: () => (disposeAvatar(a), disposeAvatar(b), flowers.dispose()),
    });
  }

  /** ⭐ A gold medal with your new level spins up in front of you. */
  function levelUp(level) {
    const l = layer();
    if (!l) return;
    basis();
    const g = medal(level);
    g.scale.setScalar(0.001);
    const size = 0.2 * M; // the medal's radius
    const cols = [0xffd23f, 0xfff2b0, 0xff9a3c];
    stage(g, 1.5, 0.1, (p) => {
      // (round the medal wherever it is: in the corner under a banner, a smaller pop)
      for (let i = 0; i < 3; i++) later(0.25 + i * 0.22, () => firework(around(p.g, 0.5 * p.k, 0.3 * p.k), cols[i], 0.6 * p.k));
      let t = 0;
      l.shows.push((dt) => {
        t += dt;
        follow(p, dt);
        const inK = ease(t / 0.5);
        const out = t > 2.4 ? ease((t - 2.4) / 0.4) : 0;
        g.scale.setScalar(size * inK * (1 - out) + 0.001);
        // spin in fast, settle facing you with a little wobble, then float up and away (or, from
        // the corner under a banner, down and away: never up through its words)
        g.rotation.y = (1 - inK) * Math.PI * 4 + Math.sin(t * 3) * 0.25 * inK;
        if (out) p.hold ??= p.a > 0.5 ? -0.3 : 0.35;
        g.position.y = (Math.sin(t * 2.2) * 0.012 + out * (p.hold ?? 0)) * M;
        if (t <= 2.8) return true;
        p.g.removeFromParent();
        disposeTree(g);
        return false;
      });
    });
  }

  // the shaders get compiled, a bit at a time, while you're still behind the loading curtain (once
  // the casino's first frame is up, so they don't hold that up), not on your first win or level-up
  addEventListener('sjr:ready', warmUp, { once: true });
  setTimeout(warmUp, 8000); // (no curtain: standalone, or it never said)

  /** How the warm-up's going: queued jobs, programs the GPU's still on, programs ready to draw. */
  const shaders = () => ({ queued: jobs.length + hot.length, linking: waiting.size, ready: primedN, done: warmed && !!L && !pumping && !waiting.size });

  const api = { burst, cashOut, levelUp, trophy, trophyUp: () => standing, stampCard, date, wedding, shaders };
  // (for poking at from the console: casino.flair.levelUp(12), casino.flair.trophy('cup', 'gold'),
  // casino.flair.shaders())
  (window.casino ??= {}).flair = api;
  return api;
}
