// 🗺️ The casino map, in 3D, on your phone: a little diorama of the real floor (floorplan.js), the
// slot fields, the pits, the rotunda, the island bar and the doors to the Strip where they really stand, with every room off
// the hall on a glowing pad outside its archway. You're on it, as your own character, where you
// really are. Tap somewhere and you walk there along a glowing trail: the way you'll really walk it.
//
// It's built once (while the browser's idle, a piece at a time) and kept, and it's drawn on the
// phone's screen by the casino's renderer (screen3d.js): opening the Map builds nothing and makes no
// WebGL context. The whole diorama is a few dozen draws, not hundreds: every little model is
// merged into one mesh per kind of material (bake3d.js), its moving bits still moving.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildAvatar, animateAvatar, disposeAvatar } from './avatar.js';
import { buildDave } from './dave.js';
import { getRenderer, roomEnv } from './world.js';
import { screens, compileQuietly, prime } from './screen3d.js';
import { rig, unrig } from './bake3d.js';
import {
  HALL, ATRIUM, ATRIUM_COLUMN, ROTUNDA, ENTRANCE, atriumColumns, rotundaColumns, BANKS, CAROUSELS, MACHINE, bankXZ, bankHalf, ROULETTE, TABLES, KIDNEY, PIT, SIDE_PITS,
  CRAPS, CAGE, CAGE_FACE, BAR, LOUNGE, STAGE, SOFAS, SOFA, PRIZE, STATUE, FOUNTAIN, BELL_DESK, PALMS, DOOR_W, DOORS, VIP_ROOM,
} from './floorplan.js';

// the hall, turned a quarter so its long side runs up the phone: east (Dragon Rush) at the top,
// the south wall (blackjack, pong, the kitchen) down the right, the north wall down the left
const K = 15 / (HALL.x1 - HALL.x0); // map units per hall unit (the hall's 15 long, however big it is)
const toMap = (x, z, out = new THREE.Vector3()) => out.set(z * K, 0, -x * K);
const PAD_OUT = 1.35 / K; // how far out past its archway a room's pad sits (hall units)
const PAD_R = 0.95;
const ME_SCALE = 0.2; // your character, map-sized
// the whole thing, rooms and all, across and up the phone
const SPAN = { w: (HALL.z1 - HALL.z0 + 2 * PAD_OUT) * K + 2.05, d: (HALL.x1 - HALL.x0 + 2 * PAD_OUT) * K + 2.1 };
const VIEW = { yaw: 0, pitch: 1.0 };
const FOV = 45;
const MODEL_S = 0.55; // the rooms' little models, on their pads
const LABEL_H = 0.13; // a place's name tag: this much of the map's height (half of it), however far away
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ease = (t) => 1 - (1 - t) ** 3;
const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const backOut = (t) => 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2;

// ---------- little helpers ----------
const std = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...extra });
/** A material whose colour (or opacity) changes as it plays. */
const live = (m) => ((m.userData.live = true), m);
function mesh(geo, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  return m;
}
const box = (w, h, d, mat, x, y, z) => mesh(new THREE.BoxGeometry(w, h, d), mat, x, y, z);
const cyl = (rt, rb, h, mat, x, y, z, seg = 20) => mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat, x, y, z);

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// a loud casino carpet: burgundy, gold lattice, the odd cyan dot
const carpetTex = () => {
  const t = canvasTex(256, 256, (x) => {
    x.fillStyle = '#34091a';
    x.fillRect(0, 0, 256, 256);
    x.strokeStyle = 'rgba(232, 195, 90, 0.32)';
    x.lineWidth = 3;
    for (let i = -256; i <= 512; i += 64) {
      x.beginPath();
      x.moveTo(i, 0);
      x.lineTo(i + 256, 256);
      x.moveTo(i, 256);
      x.lineTo(i + 256, 0);
      x.stroke();
    }
    x.fillStyle = 'rgba(45, 224, 255, 0.4)';
    for (let i = 0; i < 4; i++) for (let j = 0; j < 5; j++) {
      x.beginPath();
      x.arc(i * 64, 32 + j * 64, 5, 0, 7);
      x.fill();
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(4, 4);
  return t;
};

let wheelT = null;
const wheelTex = () =>
  (wheelT ??= canvasTex(256, 256, (x) => {
    const n = 37;
    for (let i = 0; i < n; i++) {
      x.beginPath();
      x.moveTo(128, 128);
      x.arc(128, 128, 126, (i / n) * Math.PI * 2, ((i + 1) / n) * Math.PI * 2);
      x.fillStyle = i === 0 ? '#12a84e' : i % 2 ? '#c0182a' : '#161616';
      x.fill();
    }
    x.beginPath();
    x.arc(128, 128, 70, 0, 7);
    x.fillStyle = '#6b3514';
    x.fill();
    x.strokeStyle = '#e8c35a';
    x.lineWidth = 6;
    x.stroke();
  }));

const glowTex = () =>
  canvasTex(128, 128, (x) => {
    const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.35, 'rgba(255,255,255,0.45)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, 128, 128);
  });

// a beam of light: bright at the bottom, gone at the top
const beamTex = () =>
  canvasTex(8, 128, (x) => {
    const g = x.createLinearGradient(0, 0, 0, 128);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(1, 'rgba(255,255,255,0.9)');
    x.fillStyle = g;
    x.fillRect(0, 0, 8, 128);
  });

// ---------- the places ----------
const MODELS = {
  // 👗 a rail of frocks, and somebody made of plastic wearing the best one
  style() {
    const g = new THREE.Group();
    const brass = std(0xe8c35a, { metalness: 1, roughness: 0.25 });
    for (const x of [-0.95, 0.35]) g.add(cyl(0.035, 0.035, 1.3, brass, x, 0.65, -0.2, 8));
    const bar = cyl(0.03, 0.03, 1.36, brass, -0.3, 1.3, -0.2, 8);
    bar.rotation.z = Math.PI / 2;
    g.add(bar);
    [0xff7ac8, 0x4dc9ff, 0xffd23f, 0x8a2be2, 0xf4f0e8].forEach((c, i) => g.add(cyl(0.05, 0.19, 0.78, std(c), -0.8 + i * 0.25, 0.86, -0.2, 8)));
    const skin = std(0xf0e2d0, { roughness: 0.35 });
    const red = std(0xd8184a, { metalness: 0.3, roughness: 0.3 });
    g.add(cyl(0.36, 0.38, 0.1, brass, 0.85, 0.05, 0.25), cyl(0.05, 0.05, 0.6, brass, 0.85, 0.35, 0.25, 8));
    g.add(cyl(0.13, 0.34, 0.72, red, 0.85, 0.72, 0.25), cyl(0.2, 0.13, 0.36, red, 0.85, 1.25, 0.25), mesh(new THREE.SphereGeometry(0.15, 16, 12), skin, 0.85, 1.66, 0.25));
    return g;
  },
  roulette(u) {
    const g = new THREE.Group();
    const wood = std(0x5a2a12, { roughness: 0.45 });
    const gold = std(0xe8c35a, { metalness: 1, roughness: 0.25 });
    g.add(box(3.1, 0.34, 1.5, std(0x2a120a), 0, 0.17, 0));
    g.add(box(3.4, 0.2, 1.8, wood, 0, 0.44, 0));
    g.add(box(3.2, 0.06, 1.62, std(0x0f6b3a, { roughness: 0.9 }), 0, 0.56, 0));
    // the wheel, spinning, with its ball going the other way
    const bowl = cyl(0.74, 0.62, 0.24, wood, -1.0, 0.66, 0, 40);
    g.add(bowl);
    const disc = mesh(new THREE.CircleGeometry(0.62, 48), std(0xffffff, { map: wheelTex(), roughness: 0.4 }), -1.0, 0.79, 0);
    disc.rotation.x = -Math.PI / 2;
    g.add(disc);
    g.add(cyl(0.02, 0.1, 0.26, gold, -1.0, 0.9, 0, 12));
    const ball = mesh(new THREE.SphereGeometry(0.05, 12, 8), std(0xffffff, { roughness: 0.2 }), 0, 0.84, 0);
    g.add(ball);
    // chip stacks on the felt
    [[0.1, 0xc0182a, 5], [0.45, 0x1e5bd6, 8], [0.85, 0x161616, 3], [1.2, 0x12a84e, 6]].forEach(([x, c, n]) =>
      g.add(cyl(0.1, 0.1, n * 0.035, std(c, { roughness: 0.4 }), x, 0.59 + (n * 0.035) / 2, 0.2 - x * 0.2, 16))
    );
    u.push((dt, t) => {
      disc.rotation.z += dt * 1.6;
      ball.position.set(-1.0 + Math.cos(-t * 3.2) * 0.5, 0.84, Math.sin(-t * 3.2) * 0.5);
    });
    return g;
  },

  slots(u) {
    const g = new THREE.Group();
    const body = std(0x2a1640, { metalness: 0.6, roughness: 0.35 });
    const sevens = canvasTex(128, 96, (x) => {
      x.fillStyle = '#fff';
      x.fillRect(0, 0, 128, 96);
      x.font = '900 52px Georgia, serif';
      x.textAlign = 'center';
      x.textBaseline = 'middle';
      x.fillStyle = '#111';
      x.fillText('777', 64, 52);
    });
    for (let i = 0; i < 5; i++) {
      const x = -1.36 + i * 0.68;
      const cab = new THREE.Group();
      cab.position.set(x, 0, -Math.abs(x) * 0.3);
      cab.rotation.y = -x * 0.28;
      cab.add(box(0.6, 1.3, 0.55, body, 0, 0.65, 0));
      const screen = live(new THREE.MeshBasicMaterial({ map: sevens, color: 0xffffff }));
      cab.add(mesh(new THREE.PlaneGeometry(0.44, 0.34), screen, 0, 0.92, 0.28));
      const top = live(new THREE.MeshBasicMaterial({ color: 0xff2d9a }));
      cab.add(box(0.64, 0.22, 0.58, top, 0, 1.42, 0));
      cab.add(cyl(0.02, 0.02, 0.4, std(0xcccccc, { metalness: 1, roughness: 0.2 }), 0.34, 0.95, 0.05, 8));
      cab.add(mesh(new THREE.SphereGeometry(0.06, 12, 8), std(0xff2030), 0.34, 1.17, 0.05));
      g.add(cab);
      u.push((dt, t) => {
        screen.color.setHSL((t * 0.25 + i * 0.18) % 1, 1, 0.62);
        top.color.setHSL((t * 0.4 + i * 0.2) % 1, 1, Math.sin(t * 6 + i) > 0 ? 0.6 : 0.35);
      });
    }
    return g;
  },

};

// the blackjack table: cards dealt at every seat, and an ace spinning over the dealer's spot
MODELS.blackjack = (u) => {
  const g = new THREE.Group();
  const felt = std(0x0f6a3a, { roughness: 0.9 });
  const leather = std(0x2a120a, { roughness: 0.45 });
  // a half-moon table, the dealer's straight edge at the back
  const half = (r, h) => new THREE.CylinderGeometry(r, r, h, 40, 1, false, -Math.PI / 2, Math.PI);
  g.add(cyl(0.3, 0.42, 0.5, std(0x1a0a06), 0, 0.25, -0.3, 16));
  g.add(mesh(half(1.5, 0.16), leather, 0, 0.55, -0.35));
  g.add(mesh(half(1.36, 0.06), felt, 0, 0.64, -0.35));
  g.add(box(0.7, 0.06, 0.2, std(0x111111, { roughness: 0.3 }), 0, 0.69, -0.24)); // the chip tray
  g.add(box(0.24, 0.16, 0.34, std(0x7a1020, { roughness: 0.4 }), 0.8, 0.74, -0.18)); // the shoe
  const face = canvasTex(64, 88, (x) => {
    x.fillStyle = '#fff';
    x.fillRect(0, 0, 64, 88);
    x.fillStyle = '#c0182a';
    x.font = '900 34px Georgia, serif';
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.fillText('A♥', 32, 46);
  });
  const cardMat = new THREE.MeshStandardMaterial({ map: face, roughness: 0.5, side: THREE.DoubleSide });
  const cardGeo = new THREE.PlaneGeometry(0.16, 0.22);
  // two cards at each of five seats, and a stool in front of each
  for (let i = 0; i < 5; i++) {
    const a = -1.05 + i * 0.525;
    for (let k = 0; k < 2; k++) {
      const c = mesh(cardGeo, cardMat, Math.sin(a) * 0.95 + k * 0.07, 0.675 + k * 0.002, -0.35 + Math.cos(a) * 0.95 - k * 0.03);
      c.rotation.set(-Math.PI / 2, 0, -a + k * 0.2);
      g.add(c);
    }
    g.add(cyl(0.03, 0.03, 0.45, std(0xaaaaaa, { metalness: 1, roughness: 0.3 }), Math.sin(a) * 1.8, 0.22, -0.35 + Math.cos(a) * 1.8, 8));
    g.add(cyl(0.15, 0.13, 0.07, std(0x0f4f8a, { roughness: 0.5 }), Math.sin(a) * 1.8, 0.47, -0.35 + Math.cos(a) * 1.8, 16));
  }
  // an ace, spinning over the dealer's spot
  const tease = mesh(new THREE.PlaneGeometry(0.34, 0.47), cardMat, 0, 1.25, -0.3);
  g.add(tease);
  u.push((dt, t) => {
    tease.rotation.y += dt * 1.6;
    tease.position.y = 1.25 + Math.sin(t * 1.8) * 0.08;
  });
  return g;
};

// the mechanical bull: a slot cabinet on a piston, bucking away in a ring of hay
MODELS.rodeo = (u) => {
  const g = new THREE.Group();
  const hay = std(0xd9b44a, { roughness: 0.95 });
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + 0.45;
    const b = box(0.55, 0.3, 0.32, hay, Math.sin(a) * 1.22, 0.15, Math.cos(a) * 1.22);
    b.rotation.y = a;
    g.add(b);
  }
  const chrome = std(0xdddddd, { metalness: 1, roughness: 0.2 });
  g.add(cyl(0.85, 0.85, 0.1, std(0xb0202a, { roughness: 0.5 }), 0, 0.05, 0, 8)); // the crash mat
  g.add(cyl(0.08, 0.1, 0.5, chrome, 0, 0.35, 0, 12)); // the piston
  const bull = new THREE.Group();
  bull.position.y = 0.66;
  bull.add(box(0.42, 0.34, 0.9, std(0x2a1640, { metalness: 0.6, roughness: 0.35 }), 0, 0, 0));
  const lit = live(new THREE.MeshBasicMaterial({ color: 0xffa040 }));
  bull.add(box(0.36, 0.28, 0.28, lit, 0, 0.12, 0.5)); // its head: the cabinet's lit-up topper
  for (const side of [-1, 1]) {
    const horn = cyl(0, 0.05, 0.3, chrome, side * 0.25, 0.3, 0.52, 8);
    horn.rotation.z = -side * 1.0;
    bull.add(horn);
  }
  g.add(bull);
  u.push((dt, t) => {
    bull.rotation.x = Math.sin(t * 5) * 0.25;
    bull.rotation.y = Math.sin(t * 1.3) * 0.5;
    lit.color.setHSL((0.08 + t * 0.15) % 1, 1, 0.55);
  });
  return g;
};

// 🍺 beer pong: the long table, a triangle of red cups at each end, a ball looping over
MODELS.pong = (u) => {
  const g = new THREE.Group();
  g.add(box(2.8, 0.08, 1.1, std(0x161616, { roughness: 0.4 }), 0, 0.62, 0));
  for (const x of [-1.2, 1.2]) for (const z of [-0.42, 0.42]) g.add(cyl(0.04, 0.04, 0.6, std(0x888888, { metalness: 1, roughness: 0.3 }), x, 0.3, z, 8));
  const red = std(0xd0182a, { roughness: 0.45 });
  const geo = new THREE.CylinderGeometry(0.085, 0.06, 0.2, 14);
  for (const side of [-1, 1]) {
    for (let row = 0; row < 3; row++) {
      for (let i = 0; i <= row; i++) {
        const c = mesh(geo, red, side * (1.15 - row * 0.15), 0.76, (i - row / 2) * 0.18);
        g.add(c);
      }
    }
  }
  const ball = mesh(new THREE.SphereGeometry(0.05, 10, 8), std(0xffffff, { roughness: 0.3 }), 0, 0.9, 0);
  g.add(ball);
  u.push((dt, t) => {
    const k = (t * 0.6) % 1;
    ball.position.set(-1 + k * 2, 0.75 + Math.sin(k * Math.PI) * 0.8, Math.sin(t * 2) * 0.1);
  });
  return g;
};

// 🎡 the studio: the Wheel of Misfortune on its stage, turning
MODELS.studio = (u) => {
  const g = new THREE.Group();
  g.add(cyl(1.3, 1.4, 0.2, std(0x2a0e4a, { roughness: 0.5 }), 0, 0.1, 0, 32));
  const wheel = new THREE.Group();
  wheel.position.set(0, 1.25, -0.2);
  const face = mesh(new THREE.CircleGeometry(0.9, 40), std(0xffffff, { map: wheelTex(), roughness: 0.4 }));
  wheel.add(face);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.06, 8, 40), std(0xe8c35a, { metalness: 1, roughness: 0.25 }));
  wheel.add(rim);
  g.add(wheel);
  g.add(cyl(0.06, 0.08, 1.2, std(0x888888, { metalness: 1, roughness: 0.3 }), 0, 0.7, -0.3, 8));
  u.push((dt) => (face.rotation.z -= dt * 1.2));
  return g;
};

// 🛎️ the hotel: a bed, and in it, a traffic cone. Nobody knows why
MODELS.hotel = () => {
  const g = new THREE.Group();
  g.add(box(1.3, 0.35, 2.0, std(0x5a3a22, { roughness: 0.6 }), 0, 0.18, 0));
  g.add(box(1.24, 0.16, 1.9, std(0xf2efe6, { roughness: 0.9 }), 0, 0.43, 0.02));
  g.add(box(1.3, 0.9, 0.12, std(0x3a2416, { roughness: 0.5 }), 0, 0.6, -1.0));
  g.add(box(0.5, 0.1, 0.3, std(0xffffff, { roughness: 0.9 }), -0.3, 0.56, -0.7));
  g.add(box(0.5, 0.1, 0.3, std(0xffffff, { roughness: 0.9 }), 0.3, 0.56, -0.7));
  const cone = cyl(0, 0.2, 0.5, std(0xff6a10, { roughness: 0.6 }), 0.1, 0.76, 0.3, 16);
  g.add(cone);
  g.add(box(0.36, 0.05, 0.36, std(0xff6a10, { roughness: 0.6 }), 0.1, 0.53, 0.3));
  return g;
};

// 🚫 STAFF ONLY: a vault door, and a red light that won't stop
MODELS.heist = (u) => {
  const g = new THREE.Group();
  const steel = std(0x8a8f98, { metalness: 0.9, roughness: 0.35 });
  g.add(box(1.8, 1.6, 0.2, std(0x2a2a30, { roughness: 0.6 }), 0, 0.8, -0.3));
  const door = cyl(0.62, 0.62, 0.14, steel, 0, 0.8, -0.12, 32);
  door.rotation.x = Math.PI / 2;
  g.add(door);
  const wheelG = new THREE.Group();
  wheelG.position.set(0, 0.8, -0.02);
  for (let i = 0; i < 3; i++) {
    const spoke = box(0.8, 0.05, 0.05, steel, 0, 0, 0);
    spoke.rotation.z = (i * Math.PI) / 3;
    wheelG.add(spoke);
  }
  g.add(wheelG);
  const lamp = live(new THREE.MeshBasicMaterial({ color: 0xff2030 }));
  g.add(mesh(new THREE.SphereGeometry(0.1, 12, 8), lamp, 0, 1.75, -0.2));
  u.push((dt, t) => {
    wheelG.rotation.z = Math.sin(t * 0.8) * 0.6;
    lamp.color.setHSL(0, 1, Math.sin(t * 5) > 0 ? 0.55 : 0.18);
  });
  return g;
};

// 🍽️ the kitchen: a steel counter, the sink, and a stack of plates that never gets smaller
MODELS.kitchen = (u) => {
  const g = new THREE.Group();
  const steel = std(0xc8ccd2, { metalness: 0.9, roughness: 0.3 });
  g.add(box(2.2, 0.8, 0.9, steel, 0, 0.4, 0));
  g.add(box(0.7, 0.05, 0.5, std(0x2a2d33, { roughness: 0.3 }), -0.4, 0.81, 0));
  g.add(cyl(0.02, 0.02, 0.4, steel, -0.4, 1.0, -0.3, 8));
  const plates = new THREE.Group();
  const white = std(0xffffff, { roughness: 0.35 });
  for (let i = 0; i < 7; i++) plates.add(cyl(0.22, 0.18, 0.04, white, 0, i * 0.05, 0, 20));
  plates.position.set(0.55, 0.84, 0);
  g.add(plates);
  u.push((dt, t) => (plates.rotation.z = Math.sin(t * 3) * 0.04));
  return g;
};

/** A velvet rope on gold posts, all the way round a room that's closed (two meshes, not forty). */
function velvetRope(r, posts, gold, velvet) {
  const g = new THREE.Group();
  const at = (i) => new THREE.Vector3(Math.sin((i / posts) * Math.PI * 2) * r, 0.62, Math.cos((i / posts) * Math.PI * 2) * r);
  const metal = [];
  const cloth = [];
  for (let i = 0; i < posts; i++) {
    const p = at(i);
    metal.push(new THREE.CylinderGeometry(0.04, 0.06, 0.62, 10).translate(p.x, 0.31, p.z));
    metal.push(new THREE.SphereGeometry(0.07, 12, 8).translate(p.x, 0.66, p.z));
    const q = at(i + 1);
    const mid = p.clone().lerp(q, 0.5);
    mid.y -= 0.2; // it sags
    cloth.push(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(p, mid, q), 10, 0.025, 6));
  }
  g.add(new THREE.Mesh(mergeGeometries(metal), gold), new THREE.Mesh(mergeGeometries(cloth), velvet));
  metal.concat(cloth).forEach((x) => x.dispose());
  return g;
}

// ---------- the places' names: one mesh for all of them ----------
// Each name is a dark pill with a neon border, drawn into one texture together, always facing you
// and always the same size on the screen (readable however far back the map is).
const LABEL_VERT = /* glsl */ `
attribute vec2 corner;
attribute vec2 size;
attribute float alpha;
attribute float phase;
uniform float time;
uniform float height;
uniform float aspect;
varying vec2 vUv;
varying float vAlpha;
void main() {
  vec3 p = position;
  p.y += sin(time * 1.6 + phase) * 0.05;
  vec4 clip = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  clip.xy += corner * size * height * vec2(1.0 / aspect, 1.0) * clip.w;
  gl_Position = clip;
  vUv = uv;
  vAlpha = alpha;
}`;
const LABEL_FRAG = /* glsl */ `
uniform sampler2D map;
varying vec2 vUv;
varying float vAlpha;
void main() {
  vec4 c = texture2D(map, vUv);
  gl_FragColor = vec4(c.rgb, c.a * vAlpha);
  #include <colorspace_fragment>
}`;
function labels(list) {
  const font = '800 46px Inter, "Segoe UI Emoji", "Apple Color Emoji", sans-serif';
  const probe = document.createElement('canvas').getContext('2d');
  probe.font = font;
  const H = 84;
  const ws = list.map((l) => Math.ceil(probe.measureText(l.text).width) + 64);
  const W = Math.max(...ws);
  const map = canvasTex(W, H * list.length, (x) => {
    x.font = font;
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    list.forEach((l, i) => {
      const w = ws[i];
      const y = i * H;
      x.fillStyle = 'rgba(12, 6, 16, 0.88)';
      x.strokeStyle = l.color;
      x.lineWidth = 5;
      x.beginPath();
      x.roundRect(4, y + 4, w - 8, H - 8, 38);
      x.fill();
      x.stroke();
      x.fillStyle = '#fff';
      x.fillText(l.text, w / 2, y + H / 2 + 2);
    });
  });
  map.anisotropy = 1;
  const n = list.length;
  const pos = new Float32Array(n * 12);
  const corner = new Float32Array(n * 8);
  const size = new Float32Array(n * 8);
  const uv = new Float32Array(n * 8);
  const alpha = new Float32Array(n * 4);
  const phase = new Float32Array(n * 4);
  const index = [];
  list.forEach((l, i) => {
    const u1 = ws[i] / W;
    const v0 = 1 - ((i + 1) * H) / (H * n);
    const v1 = 1 - (i * H) / (H * n);
    [[-1, -1, 0, v0], [1, -1, u1, v0], [1, 1, u1, v1], [-1, 1, 0, v1]].forEach(([cx, cy, u, v], k) => {
      const j = i * 4 + k;
      pos.set([l.at.x, l.at.y, l.at.z], j * 3);
      corner.set([cx, cy], j * 2);
      size.set([(ws[i] / H) * 0.5, 0.5], j * 2);
      uv.set([u, v], j * 2);
      phase[j] = i;
    });
    index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('corner', new THREE.BufferAttribute(corner, 2));
  geo.setAttribute('size', new THREE.BufferAttribute(size, 2));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setAttribute('alpha', new THREE.BufferAttribute(alpha, 1));
  geo.setAttribute('phase', new THREE.BufferAttribute(phase, 1));
  geo.setIndex(index);
  const mat = new THREE.ShaderMaterial({
    uniforms: { map: { value: map }, time: { value: 0 }, height: { value: LABEL_H }, aspect: { value: 1 } },
    vertexShader: LABEL_VERT,
    fragmentShader: LABEL_FRAG,
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 10;
  /** How much of label i shows (0..1). */
  mesh.userData.show = (i, a) => {
    if (alpha[i * 4] === a) return;
    alpha.fill(a, i * 4, i * 4 + 4);
    geo.attributes.alpha.needsUpdate = true;
  };
  return mesh;
}

// ---------- the map ----------
const DOTS = 64;
const _dq = new THREE.Quaternion();
const _ds = new THREE.Vector3();
const _dm = new THREE.Matrix4();

export class CasinoMap {
  /**
   * places: [{ id, name, emoji, color, at?, dir? (a room: its archway, hall units, and the way it
   *   runs), spot? ([x, z]: somewhere on the floor, like the roulette table) }]
   * Made once; building() puts it together a piece at a time (each piece small enough for a spare
   * moment); mount() puts it on a screen, unmount() takes it off again.
   */
  constructor({ places }) {
    const s = (this.scene = new THREE.Scene());
    s.background = new THREE.Color(0x0c0610);
    s.fog = new THREE.Fog(0x0c0610, 30, 56);
    s.environment = roomEnv(getRenderer(), () => new RoomEnvironment()); // the casino's one reflection map
    s.add(new THREE.HemisphereLight(0xffe0f0, 0x200810, 0.8));
    const key = new THREE.DirectionalLight(0xfff0dd, 1.5);
    key.position.set(-4, 10, 6);
    s.add(key);
    this.exposure = 1.3;
    this.camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 120);
    this.fit = 24; // how far back the whole floor fits (see resize)
    this.updates = [];
    this.places = new Map();
    this.hits = [];
    this.view = { ...VIEW };
    this.home = toMap(0, -3); // (the middle of it all, rooms and all)
    this.target = this.home.clone();
    this.aim = this.target.clone();
    this.dist = this.fit;
    this.intro = 1;
    this.t = 0;
    this.selected = null;
    this.hovered = null;
    this.trip = null;
    this.ropeT = 0;
    this.bindPointer();
    this.steps = this.build(places);
  }

  /** The pieces, one at a time (for the browser's spare moments). */
  *building() {
    if (this.steps) yield* this.steps;
    this.steps = null;
  }
  /** All of it, now (if it's wanted before it's finished). */
  finish() {
    for (const _ of this.building());
  }
  /** Shaders compiled and everything drawn once, in the background: opening it is just showing it. */
  ready() {
    this.finish();
    return compileQuietly(this.scene, this.camera).then(() => prime(this.scene, this.camera));
  }

  *build(places) {
    const s = this.scene;
    this.glow = glowTex();
    this.buildFloor(places);
    yield;

    const shared = {
      gold: std(0xe8c35a, { metalness: 1, roughness: 0.25 }),
      velvet: std(0xa0102a, { roughness: 0.6 }),
      padMat: std(0x1a0a14, { roughness: 0.3, metalness: 0.4 }),
      padGeo: new THREE.CylinderGeometry(PAD_R, PAD_R + 0.05, 0.06, 40),
      ringGeo: new THREE.RingGeometry(PAD_R - 0.1, PAD_R, 56),
      haloGeo: new THREE.PlaneGeometry(PAD_R * 2.8, PAD_R * 2.8),
      hitGeo: new THREE.CylinderGeometry(PAD_R, PAD_R, 2.2, 12),
      hitMat: new THREE.MeshBasicMaterial({ visible: false }),
    };
    for (let i = 0; i < places.length; i++) {
      this.addPlace(places[i], i, shared);
      yield;
    }

    // the beacon over whatever you've picked
    const beamMat = (this.beamMat = new THREE.MeshBasicMaterial({ map: beamTex(), transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    this.beam = mesh(new THREE.CylinderGeometry(PAD_R * 0.85, PAD_R, 6, 32, 1, true), beamMat, 0, 3, 0);
    this.beam.visible = false;
    s.add(this.beam);

    // you (built when the map first goes on a screen: setLook)
    this.me = new THREE.Group();
    const arrow = (this.arrow = mesh(new THREE.ConeGeometry(0.16, 0.32, 4), new THREE.MeshBasicMaterial({ color: 0xffd23f }), 0, 1.3, 0));
    arrow.rotation.x = Math.PI;
    this.me.add(arrow);
    const pulseMat = (this.pulseMat = new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.pulse = mesh(new THREE.RingGeometry(0.26, 0.33, 40), pulseMat, 0, 0.09, 0);
    this.pulse.rotation.x = -Math.PI / 2;
    this.me.add(this.pulse);
    s.add(this.me);

    // Dave, hanging round the roulette table, obviously
    this.dave = buildDave();
    this.dave.root.scale.setScalar(ME_SCALE * 0.95);
    this.dave.root.updateMatrixWorld(true);
    const feet = new THREE.Box3().setFromObject(this.dave.root).min.y;
    const by = toMap(-38, 26);
    this.dave.root.position.set(by.x, 0.02 - feet, by.z);
    this.dave.root.rotation.y = 0.5;
    this.dave.armL.g.rotation.x = -2.2; // cheers 🍺
    rig(this.dave.root);
    s.add(this.dave.root);

    // the trail you walk along: one mesh, a dot per copy
    this.dotMat = new THREE.MeshBasicMaterial({ color: 0xffe27a, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    this.dots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.06, 8, 6), this.dotMat, DOTS);
    this.dots.frustumCulled = false;
    this.dots.visible = false;
    this.dotAt = Array.from({ length: DOTS }, () => new THREE.Vector3());
    s.add(this.dots);
    this.burstMat = new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    this.burst = mesh(new THREE.RingGeometry(0.4, 0.5, 48), this.burstMat, 0, 0.1, 0);
    this.burst.rotation.x = -Math.PI / 2;
    s.add(this.burst);

    this.buildAir();
    yield;

    // every place's name
    this.names = labels(places.map((p) => ({ text: `${p.emoji} ${p.name}`, color: p.color, at: this.places.get(p.id).centre.clone().setY(1.55) })));
    s.add(this.names);
    yield;

    // and the lot, a few meshes (not you, not Dave: you're rebuilt when your look changes, he has his own. The floor's one already)
    this.baked = rig(s, { keep: new Set([this.me, this.dave.root, this.beam, this.burst, ...this.fixtures]), coarse: true });
  }

  /** A place: its pad outside its archway (or round it, on the floor), its model, its rope. */
  addPlace(p, i, { gold, velvet, padMat, padGeo, ringGeo, haloGeo, hitGeo, hitMat }) {
    const s = this.scene;
    const color = new THREE.Color(p.color);
    const room = !!p.at;
    // a room's pad sits just out past its archway; anything else is where it stands on the floor
    const hall = room ? [p.at[0] + p.dir[0] * PAD_OUT, p.at[1] + p.dir[1] * PAD_OUT] : p.spot;
    const centre = toMap(hall[0], hall[1]);
    const root = new THREE.Group();
    root.position.copy(centre);
    const pop = new THREE.Group(); // pops up out of the floor on the way in
    root.add(pop);
    if (room) pop.add(mesh(padGeo, padMat, 0, 0.03, 0));
    const ringMat = live(new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.45 }));
    const ring = mesh(ringGeo, ringMat, 0, 0.07, 0);
    ring.rotation.x = -Math.PI / 2;
    if (!room) ring.scale.setScalar(1.25); // (round the whole table)
    pop.add(ring);
    const haloMat = live(new THREE.MeshBasicMaterial({ map: this.glow, color, transparent: true, opacity: 0.25, blending: THREE.AdditiveBlending, depthWrite: false }));
    const halo = mesh(haloGeo, haloMat, 0, 0.08, 0);
    halo.rotation.x = -Math.PI / 2;
    pop.add(halo);
    const model = MODELS[p.id]?.(this.updates);
    if (model) {
      model.scale.setScalar(MODEL_S);
      // a room's model faces back out through its archway, at the hall (and you)
      if (room) model.rotation.y = Math.atan2(-p.dir[1], p.dir[0]);
      pop.add(model);
    }
    const rope = room ? velvetRope(PAD_R + 0.05, 8, gold, velvet) : null;
    if (rope) {
      rope.scale.setScalar(0.8);
      rope.visible = false;
      pop.add(rope);
    }
    const hit = mesh(hitGeo, hitMat, 0, 1.1, 0);
    hit.userData.id = p.id;
    if (!room) hit.scale.set(1.25, 1, 1.25);
    root.add(hit);
    this.hits.push(hit);
    s.add(root);
    // where you stand when you're there: on the pad, a step back toward the hall
    const stand = room ? toMap(hall[0] - p.dir[0] * 7, hall[1] - p.dir[1] * 7) : toMap(0, ROULETTE.chairs[0][1] - 1);
    this.places.set(p.id, { ...p, i, room, hall, centre, root, pop, ringMat, haloMat, ring, rope, spot: stand });
  }

  /** The trail's dots, where they are, this big. */
  placeDots(scale) {
    for (let i = 0; i < DOTS; i++) {
      _ds.setScalar(scale(i));
      this.dots.setMatrixAt(i, _dm.compose(this.dotAt[i], _dq, _ds));
    }
    this.dots.instanceMatrix.needsUpdate = true;
  }

  /** The hall: its carpet, its walls (with a gap at every archway) and what stands on its floor. */
  buildFloor(places) {
    const s = this.scene;
    const a = toMap(HALL.x0, HALL.z0);
    const b = toMap(HALL.x1, HALL.z1);
    const x0 = Math.min(a.x, b.x);
    const x1 = Math.max(a.x, b.x);
    const z0 = Math.min(a.z, b.z);
    const z1 = Math.max(a.z, b.z);
    const w = x1 - x0;
    const d = z1 - z0;
    const carpet = carpetTex();
    carpet.repeat.set(w / 2.6, d / 2.6);
    const floor = mesh(new THREE.PlaneGeometry(w, d), std(0xffffff, { map: carpet, roughness: 0.95 }), (x0 + x1) / 2, 0, (z0 + z1) / 2);
    floor.rotation.x = -Math.PI / 2;
    s.add(floor);

    // the walls, low (so you see over them), a neon line along the top; gaps where the archways are
    const wall = std(0x1a0b12, { roughness: 0.7 });
    const neon = new THREE.MeshBasicMaterial({ color: 0xff2d9a });
    const H = 0.5;
    // (every archway in the hall, on the map or not: floorplan.js DOORS. The secret one's just wall)
    const doors = { n: [], s: [], e: [], w: [] };
    const wide = (side, c) => (side === 'n' && c === ENTRANCE.x ? ENTRANCE.w : DOOR_W);
    doors.n.push(ENTRANCE.x); // (…and the ones to the Strip)
    for (const [id, d] of Object.entries(DOORS)) if (id !== 'secret') doors[d.out].push(d.out === 'n' || d.out === 's' ? d.at[0] : d.at[1]);
    const run = (side, from, to, fixed, alongX = side === 'n' || side === 's') => {
      const cuts = doors[side].filter((c) => c > from && c < to).sort((p, q) => p - q);
      let at = from;
      for (const c of [...cuts, null]) {
        const end = c == null ? to : c - wide(side, c) / 2;
        if (end - at > 0.5) {
          const [ax, az, bx, bz] = alongX ? [at, fixed, end, fixed] : [fixed, at, fixed, end];
          const p = toMap(ax, az);
          const q = toMap(bx, bz);
          const len = Math.hypot(q.x - p.x, q.z - p.z);
          const along = Math.abs(q.x - p.x) > Math.abs(q.z - p.z);
          const g = mesh(new THREE.BoxGeometry(along ? len : 0.14, H, along ? 0.14 : len), wall, (p.x + q.x) / 2, H / 2, (p.z + q.z) / 2);
          s.add(g);
          s.add(mesh(new THREE.BoxGeometry(along ? len : 0.05, 0.04, along ? 0.05 : len), neon, (p.x + q.x) / 2, H + 0.02, (p.z + q.z) / 2));
        }
        if (c != null) at = c + wide(side, c) / 2;
      }
    };
    run('n', HALL.x0, HALL.x1, HALL.z0);
    run('s', HALL.x0, HALL.x1, HALL.z1);
    run('w', HALL.z0, HALL.z1, HALL.x0);
    run('e', HALL.z0, HALL.z1, HALL.x1);
    // 🍾 the VIP lounge's own two walls, out on the carpet in the south-west corner, its archway in the east one
    doors.lounge = [VIP_ROOM.door[1]];
    run('lounge', VIP_ROOM.x0, VIP_ROOM.x1, VIP_ROOM.z0, true);
    run('lounge', VIP_ROOM.z0, VIP_ROOM.z1, VIP_ROOM.x1, false);
    // a strip of carpet from each archway out to its room
    for (const p of places) {
      if (!p.at) continue;
      const q = toMap(p.at[0] + p.dir[0] * (PAD_OUT - PAD_R / K) * 0.5, p.at[1] + p.dir[1] * (PAD_OUT - PAD_R / K) * 0.5);
      const len = (PAD_OUT - PAD_R / K) * K + 0.1;
      const across = (DOOR_W - 4) * K;
      const strip = mesh(new THREE.PlaneGeometry(p.dir[1] ? len : across, p.dir[1] ? across : len).rotateX(-Math.PI / 2), std(new THREE.Color(p.color).multiplyScalar(0.35), { roughness: 0.9 }), q.x, 0.01, q.z);
      s.add(strip);
    }

    // what stands on it: every bank, table, column and palm of it, in one mesh (two with what glows),
    // their colours in their corners. (hall x runs up the map, hall z across it)
    const solid = [];
    const shiny = [];
    const put = (list, geo, color, x, y, z) => {
      const c = new THREE.Color(color);
      const p = toMap(x, z);
      const g = (geo.index ? geo.toNonIndexed() : geo).translate(p.x, y, p.z);
      const n = g.attributes.position.count;
      const rgb = new Float32Array(n * 3);
      for (let k = 0; k < n; k++) c.toArray(rgb, k * 3);
      g.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
      g.deleteAttribute('uv');
      list.push(g);
    };
    /** A block w × d hall units (x by z), h map units tall, standing at y. */
    const block = (list, color, x, z, w, d, h, y = 0) => put(list, new THREE.BoxGeometry(d * K, h, w * K), color, x, y + h / 2, z);
    const round = (list, color, x, z, r0, r1, h, y = 0, seg = 16) => put(list, new THREE.CylinderGeometry(r1 * K, r0 * K, h, seg), color, x, y + h / 2, z);

    // 🎰 the slot fields: a block a bank, its colour along the top, and the carousels
    for (const bank of BANKS) {
      const across = bank.sides === 2 ? 2 * (2.85 + MACHINE.back) : MACHINE.back + MACHINE.deck * 0.5;
      const mid = bank.sides === 2 ? bank.v : bank.v + (bank.face * (MACHINE.deck * 0.5 - MACHINE.back)) / 2;
      const [cx, cz] = bankXZ(bank, bank.u, mid);
      const [w, d] = bank.axis === 'x' ? [bankHalf(bank) * 2, across] : [across, bankHalf(bank) * 2];
      block(solid, 0x2a1640, cx, cz, w, d, 0.36);
      block(shiny, bank.color, cx, cz, bank.axis === 'x' ? w * 0.92 : w * 0.45, bank.axis === 'x' ? d * 0.45 : d * 0.92, 0.05, 0.36);
    }
    for (const car of CAROUSELS) {
      round(solid, 0x2a1640, car.x, car.z, car.r + MACHINE.back, car.r + MACHINE.back, 0.36, 0, 18);
      round(shiny, car.color, car.x, car.z, 6.6, 6.6, 0.16, 0.36, 18);
    }
    // 🃏 the pits: every table with its round side out to the players, a boss's podium in each; 🎲 craps
    for (const t of TABLES) {
      for (const [k, h, y, color] of [[0.5, 0.18, 0, 0x2a120a], [0.44, 0.03, 0.18, t.color[0]]]) {
        const half = new THREE.CylinderGeometry(KIDNEY.w * k * K, KIDNEY.w * k * K, h, 20, 1, false, -Math.PI / 2, Math.PI);
        // (its round side out along dir: in map terms, hall dir (dx, dz) → (dz, -dx))
        put(solid, half.rotateY(Math.atan2(t.dir[1], -t.dir[0])), color, t.x, y + h / 2, t.z);
      }
    }
    for (const [x, z] of [PIT.podium, ...SIDE_PITS.map((p) => p.podium)]) block(solid, 0x4a2412, x, z, 6.8, 4.2, 0.24);
    for (const [x, z] of CRAPS.at) {
      block(solid, 0x4a2412, x, z, CRAPS.w, CRAPS.d, 0.2);
      block(solid, 0x15864c, x, z, CRAPS.w - 3, CRAPS.d - 3, 0.02, 0.2);
    }
    // 🏛️ the stone avenues, the columns, the rotunda's ring in the middle of it all
    const stone = 0x8a8070;
    block(solid, stone, 0, (HALL.z0 + ROTUNDA.z - ROTUNDA.r) / 2, 24, ROTUNDA.z - ROTUNDA.r - HALL.z0, 0.012);
    for (const [ax, bx] of [[HALL.x0, ROTUNDA.x - ROTUNDA.r], [ROTUNDA.x + ROTUNDA.r, HALL.x1]]) block(solid, stone, (ax + bx) / 2, ROTUNDA.z, bx - ax, 22, 0.012);
    const marble = 0xe9e2d6;
    for (const [x, z] of atriumColumns()) block(solid, marble, x, z, ATRIUM_COLUMN * 2, ATRIUM_COLUMN * 2, 0.8);
    for (const [x, z] of rotundaColumns()) round(solid, marble, x, z, ROTUNDA.column, ROTUNDA.column, 1.05, 0, 14);
    for (const [r, y] of [[ROTUNDA.ring, 1.07], [ROTUNDA.ring + 4, 1.0]]) put(shiny, new THREE.TorusGeometry(r * K, 0.028, 6, 56).rotateX(Math.PI / 2), 0xffd36b, ROTUNDA.x, y, ROTUNDA.z);
    for (const [x, z] of PIT.columns) block(solid, marble, x, z, PIT.column * 2, PIT.column * 2, 0.4);
    // (the gallery: a gold line in the air round the atrium)
    const [ax, az] = [ATRIUM.x1 - ATRIUM.x0, ATRIUM.z1 - ATRIUM.z0];
    const [mx, mz] = [(ATRIUM.x0 + ATRIUM.x1) / 2, (ATRIUM.z0 + ATRIUM.z1) / 2];
    for (const z of [ATRIUM.z0, ATRIUM.z1]) block(shiny, 0xb8862a, mx, z, ax, 1.6, 0.04, 0.8);
    for (const x of [ATRIUM.x0, ATRIUM.x1]) block(shiny, 0xb8862a, x, mz, 1.6, az, 0.04, 0.8);
    // 🌃 the doors to the Strip, all lit up
    block(shiny, 0x5ad0ff, ENTRANCE.x, HALL.z0, ENTRANCE.w, 1.5, 0.62);
    block(shiny, 0xffe0a0, ENTRANCE.x, HALL.z0, ENTRANCE.w + 6, 5, 0.06, 0.62);
    // 💰 the cashier's cage, 🧳 the bell desk, 🍸 the island bar with its tower of bottles, the high-tops
    block(solid, 0xb8902e, CAGE.x, CAGE_FACE + CAGE.d / 2, CAGE.w, CAGE.d, 0.45);
    block(solid, 0x5a2a12, BELL_DESK[0], BELL_DESK[1], BELL_DESK[2], 5, 0.25);
    block(solid, 0x5a2a12, (BAR.x0 + BAR.x1) / 2, BAR.z, BAR.x1 - BAR.x0, BAR.deep * 2, 0.24);
    block(solid, 0x1a0b12, (BAR.x0 + BAR.x1) / 2, BAR.z, BAR.x1 - BAR.x0 - 8, BAR.deep * 2 - 8, 0.02, 0.24);
    block(shiny, 0x40e0ff, (BAR.x0 + BAR.x1) / 2, BAR.z, BAR.x1 - BAR.x0 - 22, 5, 0.5);
    for (const [x, z] of LOUNGE) round(solid, 0x7a1a30, x, z, 5, 5, 0.24);
    // 🛋️ the sofas, 🎹 the stage, 🚗 the car, 🐐 the goat, ⛲ the fountain (and his little brother on it), 🌴 the palms
    for (const [x, z, yaw] of SOFAS) block(solid, 0x8a0f24, x, z, Math.abs(Math.sin(yaw)) > 0.5 ? SOFA.d : SOFA.w, Math.abs(Math.sin(yaw)) > 0.5 ? SOFA.w : SOFA.d, 0.18);
    block(solid, 0x6a3e1c, STAGE.x, HALL.z1 - 1 - STAGE.d / 2, STAGE.w, STAGE.d, 0.12);
    block(shiny, 0xc88aff, STAGE.x, HALL.z1 - 1 - STAGE.d, STAGE.w, 1.4, 0.05, 0.1);
    round(solid, 0x15111c, PRIZE.x, PRIZE.z, PRIZE.r, PRIZE.r, 0.06, 0, 28);
    block(solid, 0xd8101e, PRIZE.x, PRIZE.z, 30, 13, 0.16, 0.06);
    block(solid, 0x1d2430, PRIZE.x + 1.5, PRIZE.z, 15, 10, 0.1, 0.22);
    round(solid, marble, STATUE.x, STATUE.z, STATUE.r, STATUE.r - 1, 0.16, 0, 20);
    round(solid, 0xe8c35a, STATUE.x, STATUE.z, 3.4, 1.6, 0.4, 0.16, 10);
    {
      const { x, z, r, stone, bowls } = FOUNTAIN;
      round(solid, 0x1d1a20, x, z, stone, stone, 0.03, 0, 32);
      round(solid, 0x2a262e, x, z, r, r, 0.13, 0.03, 28);
      round(shiny, 0x3ac8d8, x, z, r - 1.6, r - 1.6, 0.02, 0.15, 28);
      round(solid, marble, x, z, bowls[0][0], bowls[0][0], 0.06, 0.24, 20);
      round(solid, 0xe8c35a, x, z, 2.6, 1.2, 0.36, 0.26, 10);
    }
    for (const [x, z] of PALMS) round(solid, 0x2f8a3a, x, z, 6, 0.3, 0.5, 0.05, 7);
    this.fixtures = [
      new THREE.Mesh(mergeGeometries(solid, false), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.15 })),
      new THREE.Mesh(mergeGeometries(shiny, false), new THREE.MeshBasicMaterial({ vertexColors: true })),
    ];
    s.add(...this.fixtures);
    for (const g of [...solid, ...shiny]) g.dispose();
    this.span = { x0: x0 - 2, x1: x1 + 2, z0: z0 - 2, z1: z1 + 2 };
    this.hallBox = { x0: HALL.x0, x1: HALL.x1, z0: HALL.z0, z1: HALL.z1 };
  }

  buildAir() {
    const s = this.scene;
    // gold dust drifting up through the lights
    const n = 160;
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) pos.set([(Math.random() - 0.5) * SPAN.w, Math.random() * 5, (Math.random() - 0.5) * SPAN.d], i * 3);
    this.dust = new THREE.Points(
      new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(pos, 3)),
      new THREE.PointsMaterial({ map: this.glow, color: 0xffe0a0, size: 0.14, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    s.add(this.dust);
    // two searchlights sweeping the floor
    this.sweeps = [0xff2d9a, 0x2de0ff].map((c, i) => {
      const g = new THREE.Group();
      const geo = new THREE.ConeGeometry(1.8, 11, 32, 1, true);
      geo.translate(0, -5.5, 0); // tip at the lamp
      g.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.07, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })));
      g.position.set(i ? 6.5 : -6.5, 9, -8);
      s.add(g);
      return g;
    });
  }

  /**
   * Onto the phone's screen, in `box`. here(): the place you're at (an id, or null out on the floor).
   * you(): you on the floor ({ pos }). look: your character. dave: is he at the roulette table?
   * roped(id): is that room closed? onPick(id): you tapped a place.
   */
  mount(box, { here, you, look, dave = false, roped = () => false, onPick }) {
    this.finish();
    this.unmount();
    const c = screens.claim(box);
    if (!c) return;
    this.canvas = c;
    c.style.touchAction = 'none';
    c.style.cursor = 'grab';
    for (const [k, fn] of Object.entries(this.handlers)) c.addEventListener(k, fn);
    screens.add(this, c);
    Object.assign(this, { hereFn: here, youFn: you, roped, onPick });
    this.setLook(look);
    this.dave.root.visible = dave;
    // the camera swoops down from above on the way in
    this.intro = 0;
    this.view = { ...VIEW };
    this.lastDrag = null;
    this.selected = null;
    this.hovered = null;
    this.beam.visible = false;
    this.trip = null;
    this.dots.visible = false;
    this.burstT = null;
    this.burstMat.opacity = 0;
    this.arrived = null;
    this.placeMe(true);
    this.target.copy(this.home);
    this.ropeT = 0;
  }
  unmount() {
    const c = this.canvas;
    if (!c) return;
    this.canvas = null;
    for (const [k, fn] of Object.entries(this.handlers)) c.removeEventListener(k, fn);
    c.style.touchAction = c.style.cursor = '';
    screens.drop(this);
    this.trip = null;
  }

  /** You, on the map (only rebuilt when your look's changed). */
  setLook(look) {
    const key = JSON.stringify(look);
    if (key === this.lookKey) return;
    this.lookKey = key;
    unrig(this.avatar?.root);
    disposeAvatar(this.avatar);
    this.avatar = buildAvatar(look);
    this.avatar.root.scale.setScalar(ME_SCALE);
    this.avatar.root.position.y = 0;
    this.me.add(this.avatar.root);
    this.me.updateMatrixWorld(true);
    this.avatar.root.position.y = this.me.position.y - new THREE.Box3().setFromObject(this.avatar.root).min.y + 0.04;
    rig(this.avatar.root, { coarse: true }); // (you, map-sized: a few meshes)
  }

  /** Where you are: on the floor where you really are, or on the pad of the room you're in. */
  whereYouAre(out = new THREE.Vector3()) {
    const p = this.places.get(this.hereFn?.());
    if (p?.room) return out.copy(p.spot);
    const pos = this.youFn?.()?.pos;
    if (!pos) return out.copy(p?.spot ?? this.home);
    const h = this.hallBox;
    return toMap(clamp(pos.x, h.x0 + 2, h.x1 - 2), clamp(pos.z, h.z0 + 2, h.z1 - 2), out);
  }
  placeMe(snap = false) {
    const want = this.whereYouAre(_w);
    if (snap) this.me.position.set(want.x, 0, want.z);
    else this.me.position.lerp(want.setY(0), 0.2);
  }

  /** A point on your way (hall units) on the map: on the floor, or (past an archway) that room's pad. */
  wayPoint(p, out = new THREE.Vector3()) {
    const h = this.hallBox;
    if (p.x >= h.x0 && p.x <= h.x1 && p.z >= h.z0 && p.z <= h.z1) return toMap(p.x, p.z, out);
    let best = null;
    let bd = Infinity;
    for (const q of this.places.values()) {
      if (!q.room) continue;
      const d = Math.hypot(p.x - q.at[0], p.z - q.at[1]);
      if (d < bd) [best, bd] = [q, d];
    }
    return best ? out.copy(best.spot) : toMap(clamp(p.x, h.x0, h.x1), clamp(p.z, h.z0, h.z1), out);
  }

  // ---------- touch ----------
  bindPointer() {
    const ndc = (e) => {
      const el = this.canvas;
      return new THREE.Vector2((e.offsetX / el.clientWidth) * 2 - 1, -(e.offsetY / el.clientHeight) * 2 + 1);
    };
    const ray = new THREE.Raycaster();
    const pick = (e) => {
      ray.setFromCamera(ndc(e), this.camera);
      return ray.intersectObjects(this.hits, false)[0]?.object.userData.id || null;
    };
    let down = null;
    this.handlers = {
      pointerdown: (e) => {
        down = { x: e.clientX, y: e.clientY, yaw: this.view.yaw, pitch: this.view.pitch, moved: false };
        this.canvas?.setPointerCapture?.(e.pointerId);
      },
      pointermove: (e) => {
        if (down) {
          const dx = e.clientX - down.x;
          const dy = e.clientY - down.y;
          if (Math.hypot(dx, dy) > 6) down.moved = true;
          if (down.moved) {
            this.view.yaw = clamp(down.yaw - dx * 0.008, -1.1, 1.1);
            this.view.pitch = clamp(down.pitch + dy * 0.005, 0.6, 1.45);
            this.lastDrag = this.t;
          }
          return;
        }
        const id = pick(e);
        if (id !== this.hovered && this.canvas) {
          this.hovered = id;
          this.canvas.style.cursor = id ? 'pointer' : 'grab';
        }
      },
      pointerup: (e) => {
        if (down && !down.moved && !this.trip) {
          const id = pick(e);
          if (id) this.onPick?.(id);
        }
        down = null;
      },
      pointercancel: () => (down = null),
      pointerleave: () => (this.hovered = null),
    };
  }

  /** Light a place up and fly over to it (null: back to the whole floor). */
  select(id) {
    this.selected = id;
    const p = this.places.get(id);
    this.beam.visible = !!p;
    if (p) {
      this.beam.position.set(p.centre.x, 3, p.centre.z);
      this.beamMat.color.set(p.color);
      this.beamGrow = 0;
      p.pop.scale.setScalar(1.12); // a little bounce
    }
  }

  /**
   * Walk to a place along `way` (the real way there, hall units: [{ x, z }, …]), leaving a glowing
   * trail. done() once you get there.
   */
  travel(id, way, done) {
    const p = this.places.get(id);
    if (!p || this.trip) return;
    const pts = [this.me.position.clone().setY(0)];
    for (const q of way || []) {
      const m = this.wayPoint(q, new THREE.Vector3());
      if (m.distanceTo(pts[pts.length - 1]) > 0.15) pts.push(m);
    }
    if (p.spot.distanceTo(pts[pts.length - 1]) > 0.15) pts.push(p.spot.clone());
    if (pts.length < 2) pts.push(p.spot.clone().add(new THREE.Vector3(0.01, 0, 0)));
    const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
    const len = curve.getLength();
    this.trip = { curve, t: 0, dur: clamp(len / 6, 1.1, 3.2), done, id, len };
    this.dotAt.forEach((d, i) => d.copy(curve.getPointAt((i + 0.5) / DOTS)).setY(0.1));
    this.placeDots(() => 0.001);
    this.dots.visible = true;
    this.dotMat.opacity = 1;
    this.fadeDots = 0;
  }

  resize(w, h) {
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.names.material.uniforms.aspect.value = w / h;
    // back off until the whole floor fits across, and top to bottom
    const tan = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
    this.fit = clamp(Math.max((SPAN.w / 2 + 0.4) / (tan * this.camera.aspect), (SPAN.d / 2) * 0.92 / tan), 12, 40);
  }

  /** One frame (the phone's screen calls this, then draws the map). */
  tick(dt) {
    const c = this.canvas;
    if (c?.clientHeight && Math.abs(c.clientWidth / c.clientHeight - this.camera.aspect) > 1e-3) this.resize(c.clientWidth, c.clientHeight);
    const t = (this.t += dt);
    this.intro = Math.min(1, this.intro + dt / 1.7);
    const k = easeInOut(this.intro);

    this.updates.forEach((fn) => fn(dt, t));
    this.names.material.uniforms.time.value = t;

    // closed rooms get their rope (checked now and then, not every frame)
    if ((this.ropeT -= dt) <= 0) {
      this.ropeT = 0.5;
      for (const p of this.places.values()) if (p.rope) p.rope.visible = !!this.roped?.(p.id);
    }

    // pads: pop in on the way in; glow when hovered or picked
    for (const p of this.places.values()) {
      const local = clamp((this.intro * 1.7 - 0.25 - p.i * 0.08) / 0.55, 0, 1);
      const want = local >= 1 ? 1 : backOut(local);
      if (local < 1) p.pop.scale.setScalar(Math.max(0.001, want));
      else p.pop.scale.setScalar(THREE.MathUtils.lerp(p.pop.scale.x, 1, 1 - Math.exp(-dt * 8)));
      this.names.userData.show(p.i, local > 0.6 ? 1 : 0);
      const on = p.id === this.selected;
      const hot = on || p.id === this.hovered;
      const closed = p.rope?.visible;
      p.ringMat.opacity = on ? 0.75 + Math.sin(t * 6) * 0.25 : hot ? 0.85 : closed ? 0.22 : 0.45;
      p.haloMat.opacity = on ? 0.55 : hot ? 0.4 : closed ? 0.1 : 0.2;
    }
    if (this.beam.visible) {
      this.beamGrow = Math.min(1, this.beamGrow + dt * 2.5);
      this.beam.scale.set(1, ease(this.beamGrow), 1);
      this.beam.position.y = 3 * ease(this.beamGrow);
      this.beamMat.opacity = 0.35 + Math.sin(t * 3) * 0.1;
      this.beam.rotation.y += dt * 0.4;
    }

    // you: where you are, or walking the trail
    const a = this.avatar;
    if (a) animateAvatar(a, t);
    if (this.trip) {
      const trip = this.trip;
      trip.t = Math.min(1, trip.t + dt / trip.dur);
      const u = easeInOut(trip.t);
      const pos = trip.curve.getPointAt(u);
      const ahead = trip.curve.getTangentAt(Math.min(0.999, u + 0.001));
      this.me.position.set(pos.x, 0, pos.z);
      this.me.rotation.y = Math.atan2(ahead.x, ahead.z);
      if (a) {
        const step = t * 14;
        a.legs[0].rotation.x = Math.sin(step) * 0.7;
        a.legs[1].rotation.x = -Math.sin(step) * 0.7;
        a.armL.g.rotation.x = -Math.sin(step) * 0.6;
        a.armR.g.rotation.x = Math.sin(step) * 0.6;
        a.body.position.y = Math.abs(Math.sin(step)) * 0.12;
      }
      this.placeDots((i) => {
        const at = (i + 0.5) / DOTS;
        const s = at <= u + 0.02 ? 1 : clamp(1 - (at - u) * 4, 0.001, 1) * 0.5;
        return s * (1 + Math.sin(t * 8 - i * 0.6) * 0.25);
      });
      this.aim.set(pos.x, 0, pos.z);
      if (trip.t >= 1) {
        this.trip = null;
        a?.legs.forEach((l) => (l.rotation.x = 0));
        this.burst.position.set(pos.x, 0.1, pos.z);
        this.burstT = 0;
        this.fadeDots = 1;
        this.arrived = trip.id;
        setTimeout(() => trip.done?.(), 450);
      }
    } else {
      if (!this.arrived) this.placeMe();
      // turn back to face the camera
      this.me.rotation.y = THREE.MathUtils.lerp(this.me.rotation.y, this.view.yaw, 1 - Math.exp(-dt * 5));
      const p = this.places.get(this.selected);
      this.aim.copy(p ? p.centre : this.home);
    }
    this.arrow.position.y = 1.25 + Math.abs(Math.sin(t * 3)) * 0.2;
    this.arrow.rotation.y = t * 2;
    const ph = (t * 0.9) % 1;
    this.pulse.scale.setScalar(1 + ph * 2.2);
    this.pulseMat.opacity = 0.8 * (1 - ph);
    if (this.fadeDots) {
      this.fadeDots = Math.max(0, this.fadeDots - dt * 1.2);
      this.dotMat.opacity = this.fadeDots;
      if (!this.fadeDots) this.dots.visible = false;
    }
    if (this.burstT != null) {
      this.burstT += dt;
      const b = Math.min(1, this.burstT / 0.7);
      this.burst.scale.setScalar(1 + b * 3);
      this.burstMat.opacity = 1 - b;
      if (b >= 1) this.burstT = null;
    }
    if (this.dave.root.visible) {
      this.dave.body.rotation.z = Math.sin(t * 1.4) * 0.08;
      this.dave.armL.g.rotation.x = -2.2 + Math.sin(t * 2.3) * 0.25;
    }
    this.baked?.sync(); // (the slot screens, the bull's head, the pads' glow: their colours, into the merged mesh)

    // air
    const d = this.dust.geometry.attributes.position;
    for (let i = 0; i < d.count; i++) {
      let y = d.getY(i) + dt * 0.35;
      if (y > 5) y = 0;
      d.setY(i, y);
    }
    d.needsUpdate = true;
    this.sweeps.forEach((g, i) => g.rotation.set(0.55 + Math.sin(t * 0.5 + i * 2) * 0.25, 0, (i ? -1 : 1) * (0.5 + Math.sin(t * 0.37 + i) * 0.35)));

    // the camera: the intro swoop, then it follows what you're looking at, and sways a little
    const sp = this.span;
    this.aim.x = clamp(this.aim.x, sp.x0 + 3, sp.x1 - 3);
    this.aim.z = clamp(this.aim.z, sp.z0 + 4, sp.z1 - 4); // keep the floor filling the view
    this.target.lerp(this.aim, 1 - Math.exp(-dt * 3));
    const wantDist = this.selected || this.trip ? this.fit * 0.6 : this.fit;
    this.dist = THREE.MathUtils.lerp(this.dist, wantDist, 1 - Math.exp(-dt * 2.5));
    const idle = t - (this.lastDrag ?? -99) > 4;
    const sway = idle ? Math.sin(t * 0.25) * 0.1 : 0;
    const yaw = THREE.MathUtils.lerp(-0.9, this.view.yaw + sway, k);
    const pitch = THREE.MathUtils.lerp(1.52, this.view.pitch, k);
    const dist = THREE.MathUtils.lerp(44, this.dist, k);
    this.camera.position.set(
      this.target.x + Math.sin(yaw) * Math.cos(pitch) * dist,
      this.target.y + Math.sin(pitch) * dist,
      this.target.z + Math.cos(yaw) * Math.cos(pitch) * dist
    );
    this.camera.lookAt(this.target);
  }
}
const _w = new THREE.Vector3();
