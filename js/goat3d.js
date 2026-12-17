// 🐐 The goat, in 3D: one chunky low-poly goat (horns, beard, judgemental sideways eyes) that wears
// tiny hats, plus the two places it lives: its pen on your phone, and the GOAT DERBY, a dirt track
// out back in the casino's parking lot, under a string of bulbs and the back of the neon sign.

import * as THREE from 'three';
import { Stage3D, texFrom } from './kitchen3d.js';
import { buildDave } from './dave.js';
import { TRACK } from './goat-math.js';

const lerp = THREE.MathUtils.lerp;
const calm = () => document.body.classList.contains('reduce-motion');
const std = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.75, flatShading: true, ...extra });
function mesh(geo, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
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

// ---------- 🎩 what a goat can wear (wallet money, or earned) ----------
export const WEAR = {
  party: { emoji: '🥳', name: 'Party hat', price: 20 },
  shades: { emoji: '🕶️', name: 'Sunglasses', price: 40 },
  bell: { emoji: '🔔', name: 'A bell', price: 60 },
  tophat: { emoji: '🎩', name: 'Tiny top hat', price: 120 },
  cape: { emoji: '🦸', name: 'A cape', price: 200 },
  crown: { emoji: '👑', name: 'The Derby Crown', price: 0, earn: 3 }, // win 3 derbies
};

function buildWear(id, g) {
  const gold = std(0xe8c35a, { metalness: 1, roughness: 0.25, flatShading: false });
  const black = std(0x161616, { roughness: 0.4 });
  const top = g.hatSpot;
  if (id === 'party') {
    const c = mesh(new THREE.ConeGeometry(0.09, 0.22, 10), std(0xff5fa2), 0, 0.11, 0);
    c.add(mesh(new THREE.SphereGeometry(0.035, 8, 6), std(0xffd23f), 0, 0.12, 0));
    c.rotation.z = -0.15;
    top.add(c);
  } else if (id === 'tophat') {
    top.add(mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.02, 16), black, 0, 0.01, 0));
    top.add(mesh(new THREE.CylinderGeometry(0.08, 0.085, 0.17, 16), black, 0, 0.1, 0));
    top.add(mesh(new THREE.CylinderGeometry(0.086, 0.086, 0.035, 16), std(0xc0182a), 0, 0.04, 0));
  } else if (id === 'crown') {
    top.add(mesh(new THREE.CylinderGeometry(0.1, 0.09, 0.08, 8, 1, true), gold, 0, 0.04, 0));
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      top.add(mesh(new THREE.ConeGeometry(0.025, 0.07, 4), gold, Math.cos(a) * 0.09, 0.11, Math.sin(a) * 0.09));
    }
  } else if (id === 'shades') {
    const lens = std(0x0a0a0a, { metalness: 0.6, roughness: 0.1 });
    for (const z of [-0.075, 0.075]) g.head.add(box(0.03, 0.06, 0.08, lens, 0.19, 0.06, z));
    g.head.add(box(0.02, 0.015, 0.24, lens, 0.19, 0.085, 0));
  } else if (id === 'bell') {
    const collar = mesh(new THREE.TorusGeometry(0.1, 0.018, 6, 16), std(0xc0182a), -0.06, -0.1, 0);
    collar.rotation.y = Math.PI / 2;
    g.head.add(collar);
    const b = mesh(new THREE.SphereGeometry(0.055, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.6), gold, 0.02, -0.2, 0);
    g.head.add(b);
    g.bell = b;
  } else if (id === 'cape') {
    const cape = new THREE.Group();
    cape.position.set(0.25, 0.85, 0);
    const cloth = mesh(new THREE.PlaneGeometry(0.62, 0.5, 4, 1), std(0xc0182a, { side: THREE.DoubleSide, flatShading: false }), -0.31, 0, 0);
    cloth.rotation.x = Math.PI / 2;
    cape.add(cloth);
    g.root.add(cape);
    g.cape = cape;
  }
}

/**
 * A goat, facing +x, standing on y = 0.
 * @returns { root, body, head, legs, tail, hatSpot, saddle? }
 */
export function buildGoat({ coat = '#f2ede0', wear = null, saddle = null, number = 0 } = {}) {
  const fur = std(new THREE.Color(coat));
  const dark = std(0x3a2a1a);
  const horn = std(0xb8a98a, { roughness: 0.5 });
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  body.add(box(0.72, 0.36, 0.36, fur, 0, 0.64, 0));
  body.add(box(0.5, 0.06, 0.38, fur, 0, 0.84, 0)); // a bit of a back
  const head = new THREE.Group();
  head.position.set(0.4, 0.88, 0);
  body.add(head);
  head.add(box(0.3, 0.22, 0.22, fur, 0.07, 0, 0));
  head.add(box(0.13, 0.13, 0.17, fur, 0.22, -0.05, 0)); // the snout
  head.add(box(0.05, 0.03, 0.06, std(0x2a1a14), 0.29, -0.06, 0)); // nose
  head.add(box(0.07, 0.14, 0.05, dark, 0.22, -0.18, 0)); // the beard
  for (const z of [-1, 1]) {
    const h = mesh(new THREE.ConeGeometry(0.035, 0.22, 6), horn, -0.04, 0.17, z * 0.06);
    h.rotation.z = 0.55;
    head.add(h);
    const ear = box(0.05, 0.03, 0.16, fur, -0.02, 0.06, z * 0.17);
    ear.rotation.x = z * 0.5;
    head.add(ear);
    head.add(box(0.03, 0.045, 0.02, std(0xffe9a8, { emissive: 0x332200 }), 0.13, 0.05, z * 0.112)); // eyes, sideways, judging you
    head.add(box(0.032, 0.012, 0.021, std(0x111111), 0.13, 0.05, z * 0.113)); // the letterbox pupil
  }
  const legs = [[0.26, -0.12], [0.26, 0.12], [-0.26, -0.12], [-0.26, 0.12]].map(([x, z]) => {
    const leg = new THREE.Group();
    leg.position.set(x, 0.5, z);
    leg.add(box(0.08, 0.44, 0.08, fur, 0, -0.22, 0));
    leg.add(box(0.09, 0.06, 0.09, dark, 0, -0.47, 0)); // hooves
    body.add(leg);
    return leg;
  });
  const tail = box(0.1, 0.05, 0.05, fur, -0.4, 0.84, 0);
  tail.rotation.z = 0.6;
  body.add(tail);
  const hatSpot = new THREE.Group();
  hatSpot.position.set(0.02, 0.11, 0);
  head.add(hatSpot);
  const g = { root, body, head, legs, tail, hatSpot, bell: null, cape: null };
  if (saddle) {
    // the racing cloth, with a number on each side
    const tex = paint(128, 64, (x) => {
      x.fillStyle = saddle;
      x.fillRect(0, 0, 128, 64);
      x.fillStyle = '#111';
      x.font = '900 44px Arial, sans-serif';
      x.textAlign = 'center';
      x.textBaseline = 'middle';
      x.fillText(String(number), 64, 34);
    });
    const t = new THREE.CanvasTexture(tex);
    t.colorSpace = THREE.SRGBColorSpace;
    body.add(box(0.36, 0.2, 0.4, new THREE.MeshStandardMaterial({ map: t, roughness: 0.8 }), 0, 0.72, 0));
  }
  if (wear) buildWear(wear, g);
  return g;
}

/**
 * Animate a goat. pose: 'idle' | 'run' | 'eat' | 'sleep' | 'hop' | 'proud'. speed: how fast it's running (0…1).
 */
export function animateGoat(g, t, pose = 'idle', speed = 1, seed = 0) {
  const q = calm() ? 0.35 : 1;
  const ph = t * (10 + 4 * speed) + seed;
  const legs = g.legs;
  g.body.rotation.set(0, 0, 0);
  g.body.position.set(0, 0, 0);
  g.head.rotation.set(0, 0, 0);
  if (pose === 'run') {
    legs.forEach((l, i) => (l.rotation.z = Math.sin(ph + (i < 2 ? 0 : Math.PI) + (i % 2) * 0.6) * 0.7 * speed));
    g.body.position.y = Math.abs(Math.sin(ph)) * 0.09 * q * speed;
    g.body.rotation.z = Math.sin(ph) * 0.06 * q;
    g.head.rotation.z = -0.15 + Math.sin(ph) * 0.1 * q;
    g.tail.rotation.z = 0.9 + Math.sin(ph * 2) * 0.3;
  } else if (pose === 'eat') {
    legs.forEach((l) => (l.rotation.z = 0));
    g.head.rotation.z = -0.75;
    g.head.position.y = 0.8;
    g.head.rotation.x = Math.sin(t * 9 + seed) * 0.08; // chew chew chew
  } else if (pose === 'sleep') {
    legs.forEach((l, i) => (l.rotation.z = i < 2 ? -1.4 : 1.4)); // folded up underneath
    g.body.position.y = -0.4;
    g.head.rotation.z = -0.35 + Math.sin(t * 1.5) * 0.03;
  } else if (pose === 'hop') {
    const k = Math.abs(Math.sin(t * 6 + seed));
    g.body.position.y = k * 0.35 * q;
    legs.forEach((l, i) => (l.rotation.z = (i < 2 ? -1 : 1) * k * 0.5));
    g.head.rotation.z = 0.25;
  } else {
    legs.forEach((l) => (l.rotation.z = 0));
    // idle: looks about, chews, and now and then stares straight down the camera
    g.head.rotation.y = Math.sin(t * 0.7 + seed) * 0.5 * (pose === 'proud' ? 0.3 : 1);
    g.head.rotation.z = (pose === 'proud' ? 0.3 : 0) + Math.sin(t * 7 + seed) * 0.015;
    g.body.position.y = Math.sin(t * 2 + seed) * 0.008;
  }
  if (pose !== 'eat') g.head.position.y = 0.88;
  g.tail.rotation.z = pose === 'run' ? g.tail.rotation.z : 0.6 + Math.sin(t * 8 + seed) * 0.25;
  if (g.cape) g.cape.rotation.z = pose === 'run' ? 0.5 + Math.sin(ph) * 0.15 * q : 1.3;
  if (g.bell) g.bell.rotation.x = Math.sin(t * (pose === 'run' ? 18 : 3)) * (pose === 'run' ? 0.5 : 0.1);
}

// ---------- 📱 the pen, on your phone ----------
export class GoatPen extends Stage3D {
  constructor(container, goat) {
    super(container, 34);
    const s = this.scene;
    this.renderer.shadowMap.enabled = true;
    s.background = new THREE.Color(0x8fd0ff);
    s.fog = new THREE.Fog(0x8fd0ff, 9, 22);
    s.add(new THREE.HemisphereLight(0xffffff, 0x5a7a2a, 1.1));
    const sun = new THREE.DirectionalLight(0xfff0c0, 2.2);
    sun.position.set(3, 6, 4);
    sun.castShadow = true;
    sun.shadow.mapSize.set(512, 512);
    s.add(sun);
    const grass = mesh(new THREE.CircleGeometry(8, 24), std(0x6cbf3c), 0, 0, 0);
    grass.rotation.x = -Math.PI / 2;
    s.add(grass);
    const straw = mesh(new THREE.CircleGeometry(1.1, 16), std(0xd4ad48), 0, 0.005, 0);
    straw.rotation.x = -Math.PI / 2;
    s.add(straw);
    // the fence, round the back
    const wood = std(0x9a6a3a);
    for (let i = 0; i < 9; i++) {
      const a = (i / 8 - 0.5) * 2.4;
      const x = Math.sin(a) * 2.6;
      const z = -Math.cos(a) * 2.6;
      s.add(box(0.1, 0.7, 0.1, wood, x, 0.35, z));
      if (i < 8) {
        const b = (((i + 0.5) / 8) - 0.5) * 2.4;
        const rail = box(0.06, 0.08, 2 * 2.6 * Math.sin(0.15), wood, Math.sin(b) * 2.6, 0.5, -Math.cos(b) * 2.6);
        rail.rotation.y = -b + Math.PI / 2;
        s.add(rail);
      }
    }
    s.add(box(0.8, 0.45, 0.5, std(0xd4ad48), -1.5, 0.22, -0.9)); // a hay bale
    // a bowl, and the casino chip it hasn't eaten yet
    s.add(mesh(new THREE.CylinderGeometry(0.22, 0.16, 0.12, 12), std(0x4a90d9), 1.3, 0.06, 0.4));
    this.zzz = [];
    this.set(goat);
    this.pose = 'idle';
    this.until = 0;
    this.camera.position.set(0, 1.25, 3.4);
    this.camera.lookAt(0, 0.6, 0);
  }

  /** Redress the goat (new hat, new coat). */
  set(goat) {
    if (this.goat) {
      this.scene.remove(this.goat.root);
      this.goat.root.traverse((o) => (o.geometry?.dispose(), o.material?.map?.dispose(), o.material?.dispose?.()));
    }
    this.goat = buildGoat({ coat: goat.coat, wear: goat.wear });
    this.goat.root.rotation.y = -0.5;
    this.scene.add(this.goat.root);
  }

  /** Something happened: 'eat' | 'hop' | 'run' for a moment, or 'sleep' until woken. */
  act(pose, secs = 1.6) {
    this.pose = pose;
    this.until = this.clock.elapsedTime + secs;
  }

  update(dt, t) {
    if (this.pose !== 'sleep' && this.pose !== 'idle' && t > this.until) this.pose = 'idle';
    animateGoat(this.goat, t, this.pose, 0.8);
    const r = this.goat.root;
    r.rotation.y = lerp(r.rotation.y, this.pose === 'run' ? -Math.PI / 2 + Math.sin(t * 2) * 0.2 : -0.5, 1 - Math.exp(-dt * 3));
    // Zzz, drifting up
    if (this.pose === 'sleep' && this.zzz.length < 3 && Math.random() < dt * 1.2) {
      const z = new THREE.Sprite(new THREE.SpriteMaterial({ map: zTex(), transparent: true, depthWrite: false }));
      z.position.set(0.3, 0.8, 0.1);
      z.scale.setScalar(0.22);
      this.scene.add(z);
      this.zzz.push(z);
    }
    this.zzz = this.zzz.filter((z) => {
      z.position.y += dt * 0.35;
      z.position.x += dt * 0.15;
      z.material.opacity -= dt * 0.4;
      if (z.material.opacity > 0 && this.pose === 'sleep') return true;
      this.scene.remove(z);
      z.material.dispose();
      return false;
    });
    this.camera.position.x = Math.sin(t * 0.25) * 0.4;
    this.camera.lookAt(0, 0.55, 0);
  }
}
let zCanvas = null;
function zTex() {
  zCanvas ||= paint(64, 64, (x) => {
    x.fillStyle = '#fff';
    x.strokeStyle = '#2a4a8a';
    x.lineWidth = 6;
    x.font = '900 52px Arial, sans-serif';
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.strokeText('Z', 32, 34);
    x.fillText('Z', 32, 34);
  });
  const t = new THREE.CanvasTexture(zCanvas);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ---------- 🏁 THE GOAT DERBY: the track out back ----------
const U = 0.2; // world units per metre of track
const LANE_W = 0.95;
const X0 = -(TRACK * U) / 2; // the start
const laneZ = (i, n) => (i - (n - 1) / 2) * LANE_W;

export class DerbyTrack extends Stage3D {
  /** field: [{ name, color, coat, you, wear }] */
  constructor(container, field) {
    super(container, 40);
    const s = this.scene;
    this.renderer.shadowMap.enabled = true;
    s.background = new THREE.Color(0x1a1030);
    s.fog = new THREE.Fog(0x1a1030, 16, 40);
    s.add(new THREE.HemisphereLight(0xb0c0ff, 0x302010, 0.8));
    const moon = new THREE.DirectionalLight(0xffe6c0, 1.8);
    moon.position.set(-6, 12, 8);
    moon.castShadow = true;
    moon.shadow.mapSize.set(1024, 1024);
    Object.assign(moon.shadow.camera, { left: -14, right: 14, top: 8, bottom: -8 });
    s.add(moon);
    this.buildLot();
    this.flash = new THREE.PointLight(0xffffff, 0, 30);
    s.add(this.flash);
    this.dave = null;
    this.daveRun = null;
    this.setField(field);
    this.focus = new THREE.Vector3(X0, 0.5, 0);
    this.camera.position.set(X0 - 2, 3, 7);
  }

  buildLot() {
    const s = this.scene;
    // the parking lot: asphalt, faded lines, a dirt track somebody dug with a shovel
    const asphalt = texFrom(paint(256, 256, (g) => {
      g.fillStyle = '#2c2c30';
      g.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 2200; i++) {
        g.fillStyle = `rgba(${Math.random() < 0.5 ? '255,255,255' : '0,0,0'}, ${Math.random() * 0.12})`;
        g.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
      }
    }), this.renderer);
    asphalt.wrapS = asphalt.wrapT = THREE.RepeatWrapping;
    asphalt.repeat.set(10, 6);
    const lot = mesh(new THREE.PlaneGeometry(60, 34), new THREE.MeshStandardMaterial({ map: asphalt, roughness: 0.95 }), 0, 0, 0);
    lot.rotation.x = -Math.PI / 2;
    s.add(lot);
    for (let i = -8; i <= 8; i++) s.add(box(0.12, 0.01, 2.4, std(0xe8e8d8), i * 3, 0.005, 9)); // parking bays
    const dirt = texFrom(paint(256, 128, (g) => {
      g.fillStyle = '#8a6236';
      g.fillRect(0, 0, 256, 128);
      for (let i = 0; i < 1400; i++) {
        g.fillStyle = `hsla(${26 + Math.random() * 14}, 45%, ${26 + Math.random() * 30}%, 0.7)`;
        g.fillRect(Math.random() * 256, Math.random() * 128, 3, 1 + Math.random() * 2);
      }
    }), this.renderer);
    dirt.wrapS = dirt.wrapT = THREE.RepeatWrapping;
    dirt.repeat.set(8, 2);
    const w = TRACK * U + 6;
    const track = mesh(new THREE.PlaneGeometry(w, LANE_W * 6 + 0.4), new THREE.MeshStandardMaterial({ map: dirt, roughness: 1 }), 0, 0.01, 0);
    track.rotation.x = -Math.PI / 2;
    s.add(track);
    for (let i = 0; i <= 6; i++) s.add(box(w, 0.012, 0.04, std(0xf4f0e0), 0, 0.02, (i - 3) * LANE_W)); // lane chalk
    // the start gate and the checkered finish
    const check = texFrom(paint(64, 256, (g) => {
      for (let y = 0; y < 16; y++) for (let x = 0; x < 4; x++) (g.fillStyle = (x + y) % 2 ? '#111' : '#fff'), g.fillRect(x * 16, y * 16, 16, 16);
    }), this.renderer);
    const fin = mesh(new THREE.PlaneGeometry(0.5, LANE_W * 6), new THREE.MeshStandardMaterial({ map: check, roughness: 0.8 }), -X0, 0.025, 0);
    fin.rotation.x = -Math.PI / 2;
    s.add(fin);
    const post = std(0xdddddd, { metalness: 0.7, roughness: 0.3 });
    for (const z of [-1, 1]) {
      s.add(box(0.1, 1.6, 0.1, post, -X0, 0.8, z * (LANE_W * 3 + 0.2)));
      s.add(box(0.08, 0.8, 0.08, post, X0 - 0.3, 0.4, z * (LANE_W * 3 + 0.2)));
    }
    s.add(box(0.08, 0.08, LANE_W * 6 + 0.5, std(0xc0182a), X0 - 0.3, 0.8, 0)); // the start bar
    const banner = texFrom(paint(512, 96, (g) => {
      g.fillStyle = '#c0182a';
      g.fillRect(0, 0, 512, 96);
      g.fillStyle = '#ffd23f';
      g.font = '900 64px Georgia, serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('🏁 FINISH 🏁', 256, 52);
    }), this.renderer);
    const sign = mesh(new THREE.PlaneGeometry(LANE_W * 6 + 0.4, 0.5), new THREE.MeshBasicMaterial({ map: banner, side: THREE.DoubleSide }), -X0, 1.75, 0);
    sign.rotation.y = Math.PI / 2;
    s.add(sign);
    // the ribbon: tasty
    this.ribbon = box(0.03, 0.05, LANE_W * 6 + 0.3, std(0xff2d55, { emissive: 0x400010 }), -X0 + 0.05, 0.75, 0);
    s.add(this.ribbon);

    // the back of the casino: a wall, the neon sign seen from behind (backwards), dumpsters, bulbs
    const wall = mesh(new THREE.PlaneGeometry(60, 9), std(0x3a2a3a, { flatShading: false }), 0, 4.5, -6);
    s.add(wall);
    const neon = texFrom(paint(1024, 160, (g) => {
      g.fillStyle = '#000';
      g.fillRect(0, 0, 1024, 160);
      g.font = '900 110px Georgia, serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.shadowColor = '#ff2d9a';
      g.shadowBlur = 30;
      g.fillStyle = '#ff7ac2';
      g.save();
      g.scale(-1, 1); // we're behind it
      g.fillText('CLUB JACKPOT', -512, 84);
      g.restore();
    }), this.renderer);
    s.add(mesh(new THREE.PlaneGeometry(14, 2.2), new THREE.MeshBasicMaterial({ map: neon, transparent: true, blending: THREE.AdditiveBlending }), 0, 6.3, -5.9));
    const pink = new THREE.PointLight(0xff2d9a, 25, 14, 1.4);
    pink.position.set(0, 6, -4.5);
    s.add(pink);
    s.add(box(1.8, 1.1, 1, std(0x2e6b3e), -9, 0.55, -4.8), box(1.8, 1.1, 1, std(0x2e5a7b), -6.8, 0.55, -4.8)); // dumpsters
    s.add(box(1.2, 0.9, 1.2, std(0xd4ad48), 8, 0.45, -4)); // hay, for the athletes
    s.add(box(1.2, 0.9, 1.2, std(0xd4ad48), 9.3, 0.45, -4.2));
    const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffe0a0 });
    for (let i = 0; i < 26; i++) {
      const x = -13 + i;
      s.add(mesh(new THREE.SphereGeometry(0.07, 8, 6), bulbMat, x, 3.6 - Math.sin((i % 6) / 5 * Math.PI) * 0.4, -3.5));
    }
    for (const x of [-8, 0, 8]) {
      const l = new THREE.PointLight(0xffd08a, 12, 10, 1.6);
      l.position.set(x, 3.4, -2.5);
      s.add(l);
    }
    // a crowd: cardboard-ish silhouettes on the far side, waving
    this.crowd = [];
    const cm = [0x5a3a6a, 0x3a5a6a, 0x6a4a3a, 0x4a6a3a].map((c) => std(c));
    for (let i = 0; i < 22; i++) {
      const p = new THREE.Group();
      p.position.set(-11 + i + Math.random() * 0.5, 0, -4 + Math.random() * 0.6);
      p.add(box(0.36, 0.7, 0.2, cm[i % 4], 0, 0.55, 0));
      p.add(mesh(new THREE.SphereGeometry(0.16, 8, 6), std(0xe0ac69), 0, 1.05, 0));
      this.scene.add(p);
      this.crowd.push(p);
    }
    this.cheer = 0;
  }

  setField(field) {
    (this.goats || []).forEach((g) => this.scene.remove(g.root));
    this.goats = field.map((r, i) => {
      const g = buildGoat({ coat: r.coat, wear: r.wear || null, saddle: r.you ? '#ffffff' : r.color, number: i + 1 });
      g.root.position.set(X0, 0, laneZ(i, field.length));
      g.root.scale.setScalar(0.85);
      g.pose = 'idle';
      g.seed = i * 1.7;
      g.lunge = 0;
      g.wobble = 0;
      if (r.you) {
        // a big arrow over your goat, so you know which one to scream at
        const a = mesh(new THREE.ConeGeometry(0.14, 0.3, 4), new THREE.MeshBasicMaterial({ color: 0xffd23f }), 0, 1.75, 0);
        a.rotation.x = Math.PI;
        g.root.add(a);
        g.arrow = a;
      }
      // a name tag over every player's goat, so you can tell whose is whose (computer goats go nameless)
      if (r.you || r.owner) {
        const c = document.createElement('canvas');
        c.width = 256;
        c.height = 64;
        const x = c.getContext('2d');
        const label = r.you ? 'YOU' : r.owner;
        x.font = '800 34px Inter, system-ui, sans-serif';
        const w = Math.min(248, x.measureText(label).width + 28);
        x.fillStyle = r.you ? '#ffd23f' : r.color || '#ffffff';
        x.beginPath();
        x.roundRect((256 - w) / 2, 8, w, 48, 24);
        x.fill();
        x.fillStyle = '#1a1020';
        x.textAlign = 'center';
        x.textBaseline = 'middle';
        x.fillText(label, 128, 33, 236);
        const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: texFrom(c, this.renderer), depthTest: false, transparent: true }));
        tag.scale.set(1.2, 0.3, 1);
        tag.position.y = r.you ? 2.15 : 1.75;
        tag.renderOrder = 10;
        g.root.add(tag);
      }
      this.scene.add(g.root);
      return g;
    });
    this.ribbon.visible = true;
    this.over = false;
    this.photo = 0;
  }

  /** Show a race tick: race.runners' x and whether they're stopped. */
  show(race) {
    race.runners.forEach((r, i) => {
      const g = this.goats[i];
      g.targetX = X0 + r.x * U;
      g.pose = r.done !== null ? 'proud' : r.stop > 0 ? 'eat' : 'run';
      g.boost = r.boost > 0;
    });
    if (race.order.length && this.ribbon.visible) this.ribbon.visible = false;
  }

  /** 💥 i headbutts j */
  butt(i, j) {
    const a = this.goats[i];
    const b = this.goats[j];
    a.lunge = 1;
    a.lungeDir = Math.sign(b.root.position.z - a.root.position.z);
    b.wobble = 1.2;
    if (!calm()) this.shake = 0.25;
  }

  /** 🍺 Dave sprints across lane i */
  daveAcross(i) {
    if (!this.dave) {
      this.dave = buildDave();
      this.dave.root.scale.setScalar(0.5);
      this.scene.add(this.dave.root);
    }
    const g = this.goats[i];
    this.daveRun = { t: 0, x: (g.targetX ?? g.root.position.x) + 0.8 };
    this.dave.root.visible = true;
  }

  /** The photo finish: a flash, and the crowd loses it. */
  snap() {
    this.flash.position.set(-X0 + 1, 3, 3);
    this.flash.intensity = 120;
    this.cheer = 3;
  }

  /** Back to the start for the next one. */
  reset(field) {
    this.setField(field);
    this.focus.set(X0, 0.5, 0);
  }

  update(dt, t) {
    this.onTick?.(dt);
    const n = this.goats.length;
    let lead = X0;
    let sum = 0;
    this.goats.forEach((g, i) => {
      const p = g.root.position;
      if (g.targetX !== undefined) p.x = lerp(p.x, g.targetX, 1 - Math.exp(-dt * 12));
      lead = Math.max(lead, p.x);
      sum += p.x;
      g.lunge = Math.max(0, g.lunge - dt * 2.5);
      g.wobble = Math.max(0, g.wobble - dt);
      p.z = laneZ(i, n) + (g.lungeDir || 0) * Math.sin(g.lunge * Math.PI) * 0.4;
      animateGoat(g, t, g.pose || 'idle', g.boost ? 1 : 0.8, g.seed);
      g.root.rotation.z = g.wobble > 0 ? Math.sin(t * 25) * 0.25 * g.wobble : 0;
      if (g.arrow) g.arrow.position.y = 1.75 + Math.sin(t * 4) * (calm() ? 0.02 : 0.08);
    });
    // 🍺 Dave, running across the track, arms everywhere
    if (this.daveRun) {
      const d = this.daveRun;
      d.t += dt / 2;
      const r = this.dave.root;
      r.position.set(d.x, 0.75, lerp(5, -5, d.t));
      r.rotation.y = Math.PI;
      this.dave.legs.forEach((l, i) => (l.rotation.x = Math.sin(t * 16 + i * Math.PI) * 0.8));
      this.dave.armL.g.rotation.x = Math.sin(t * 16) * 1.2;
      this.dave.armR.g.rotation.x = -2.6;
      if (d.t >= 1) (this.daveRun = null), (r.visible = false);
    }
    // the crowd bobs; more when something happens
    this.cheer = Math.max(0, this.cheer - dt);
    const hype = calm() ? 0 : 0.04 + Math.min(1, this.cheer) * 0.12;
    this.crowd.forEach((p, i) => (p.position.y = Math.abs(Math.sin(t * (4 + (i % 3)) + i)) * hype));
    this.flash.intensity = Math.max(0, this.flash.intensity - dt * 300);

    // the camera rides alongside the pack, a step ahead of the middle; portrait phones step back
    const mid = Math.min(-X0, Math.max(X0, (sum / n) * 0.4 + lead * 0.6));
    this.focus.x = lerp(this.focus.x, mid, 1 - Math.exp(-dt * 3));
    const narrow = Math.max(0, 1 - this.camera.aspect) * 4;
    this.camera.position.set(this.focus.x - 1.5, 2.6 + narrow * 0.5, 6.2 + narrow);
    this.camera.lookAt(this.focus.x + 0.6, 0.4, 0);
  }
}
