// 🏛️ The building and its floor: the roulette hall's walls and ceiling, an open archway into every
// room off it (a neon sign over each, both ways), the rooms' own walls round them, and everything
// standing on the carpet. No portals: the archway is a hole in the wall, and the room is on the
// other side of it (see world.js).
//
// Dressed like the real thing (decor3d.js: photographed finishes, lit by a casino's HDRI) and laid out
// like one, and as big as one (floorplan.js): mahogany panelling to the dado rail, damask above,
// limestone pilasters with brass sconces, a coffered ceiling full of downlights. In from the Strip
// (strip3d.js) down a stone avenue to the atrium (atrium3d.js: the gallery, the dome, the big
// chandelier), and under it the pits: your roulette table with its croupier, twenty-odd more tables
// with their dealers, craps, the island bar. Out either side the slot fields, a stool at every
// machine and a progressive meter on every end cap; the cage, the live-music lounge, the VIP lounge.
// It's all merged into a few meshes by material (the staff too), and the couple of hundred people in
// it are crowd3d.js's: the whole floor is a few dozen draws.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { FLOOR, bringLater, roomColliders, here, world } from './world.js';
import {
  Kit, materialSet, tileUV, WAIN, wallRun, floorAndCeiling, chandelier, palm, stool, backBar, barCounter, credenza, frame,
  chair, kidneyTable, dFelt, podium, ropeLine, cage, highTop,
} from './decor3d.js';
import {
  HALL, DOOR_W, DOOR_H, ENTRANCE, BAR, barStools, PALMS, LOUNGE, CHANDELIERS, KEEP, CARD_WALL, ROULETTE, PIT, PIT_TABLES, SIDE_PITS, TABLES, KIDNEY, tableChairs, tableDealer,
  BANKS, CAROUSELS, MACHINE, bankXZ, machines, slotStools, CAGE, CAGE_FACE, wallsideColliders, VIP, VIP_ROOM, VIP_SERVICE, VIP_ROPES,
  ATRIUM, ROTUNDA, CRAPS, STAGE, SOFAS, SOFA, PRIZE, STATUE, BELL_DESK,
} from './floorplan.js';
import { buildAtrium, lowCeiling, BIG } from './atrium3d.js';
import { buildStrip } from './strip3d.js';
import { buildFountain } from './water3d.js';
import { reflects } from './reflect3d.js';
import { buildCrowd, buildWalkers, furnitureHerd, headcount, dressed, DEALERS, GUESTS } from './crowd3d.js';
import { galley, GALLEY_COLLIDERS } from './galley3d.js';
import { garage, car, GARAGE_COLLIDERS } from './parking3d.js';
import { DEFAULT_LOOK } from './avatar.js';
import { freeze, stillMaterial } from './body3d.js';
import { groove, standsAt } from './groove.js';
import { on } from './events.js';
import { applaud, bystander, carryOn, nearest, notice, watching } from './gaze.js';
import { furnish, instanced, placed } from './furniture3d.js';
import { bumpy } from './roomkit.js';
import { castKit, castMany, catchKit } from './shadows3d.js';
import { airIn, beams, smoke } from './shafts3d.js';

/** 🐐 The house's own golden goat, up on his hind legs, boxing, top hat and all: some twenty units of him. M: where his hooves are. */
function goat(kit, M) {
  const blob = (rx, ry, rz, px, py, pz, tilt = 0) => kit.add('gold', new THREE.SphereGeometry(1, 20, 14).scale(rx, ry, rz).rotateX(tilt).translate(px, py, pz), undefined, M);
  const limb = (ax, ay, az, bx, by, bz, ra, rb) => {
    const [p, q] = [new THREE.Vector3(ax, ay, az), new THREE.Vector3(bx, by, bz)];
    const len = p.distanceTo(q);
    const g = new THREE.CylinderGeometry(rb, ra, len, 12).translate(0, len / 2, 0);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), q.clone().sub(p).normalize())).translate(ax, ay, az);
    kit.add('gold', g, undefined, M);
    blob(rb * 1.08, rb * 1.08, rb * 1.08, bx, by, bz);
  };
  blob(2.2, 4.6, 2.3, 0, 8.4, 0, 0.42); // body, reared up
  blob(1.7, 2.2, 1.7, 0, 5.4, -1.5);
  limb(0, 11.2, 1.4, 0, 15.2, 3.0, 1.35, 0.95); // neck
  blob(1.05, 1.15, 1.9, 0, 16, 4.1, 0.35); // head
  blob(0.72, 0.72, 0.95, 0, 15.3, 5.7);
  kit.add('gold', new THREE.ConeGeometry(0.5, 2.3, 10).rotateX(Math.PI).translate(0, 13.5, 5.2), undefined, M); // the beard
  for (const e of [-1, 1]) {
    limb(e * 1.1, 5.2, -1.4, e * 1.3, 2.6, 0.2, 1.15, 0.6); // hind legs
    limb(e * 1.3, 2.6, 0.2, e * 1.3, 0.3, -1.1, 0.6, 0.45);
    limb(e * 1.1, 10.6, 1.8, e * 1.35, 10.4, 5, 0.75, 0.5); // …and the front ones, boxing
    limb(e * 1.35, 10.4, 5, e * 1.3, 8.1, 5.6, 0.5, 0.42);
    kit.add('gold', new THREE.TorusGeometry(2, 0.34, 8, 18, 2.3).rotateY(Math.PI / 2).rotateX(-1.15).translate(e * 0.75, 16.6, 1.9), undefined, M); // horns
    blob(1.1, 0.35, 0.55, e * 1.6, 16.1, 3.3);
  }
  kit.add('lacquer', new THREE.CylinderGeometry(1.15, 1.05, 2.4, 20).translate(0, 18.5, 4.1), undefined, M);
  kit.add('lacquer', new THREE.CylinderGeometry(1.9, 1.9, 0.22, 24).translate(0, 17.3, 4.1), undefined, M);
  kit.add('velvet', new THREE.CylinderGeometry(1.14, 1.12, 0.5, 20).translate(0, 17.7, 4.1), undefined, M);
}

// the hall: the roulette table sits in the middle of it (its centre is at z = 4)
export { HALL };
const T = 2; // wall thickness
const STAFF = 3.9; // the staff's size (the waiter's): a head shorter than you
const FELT_TOP = 8.2; // the pit tables' felt above the carpet (0.9 m)

// how each room off the hall is dressed (decor3d.js THEMES). The events' rooms get their walls and
// nothing on them: their own sets stand inside
const THEME_OF = { blackjack: 'casino', pong: 'bar', rodeo: 'saloon', slots: 'court', studio: 'plain', hotel: 'plain', heist: 'service', kitchen: 'tile', derby: 'service', parking: 'service', style: 'shell', secret: 'vip' };
// the hidden neon under each cornice: the room's own colour (the saloon and the yard have lanterns)
const COVE = { casino: true, plain: true, bar: true, vip: true };

/** a matrix: at (x, y, z), turned yaw (its +z then points along (sin yaw, cos yaw)) */
const at3 = (x, y, z, yaw = 0) => new THREE.Matrix4().makeRotationY(yaw).setPosition(x, y, z);

// ---------- 🖼️ the collection's cabinet ----------
/** Dark wood, gold and velvet, lit from the top: a cupboard with a marble top (the trophies stand on it),
 *  and over that the velvet the frames hang on. */
function cardCabinet(kit) {
  const m = frame(CARD_WALL.x, FLOOR, CARD_WALL.z, ...CARD_WALL.face);
  const { w, d } = CARD_WALL;
  const B = (key, bw, bh, bd, x, y, z, c) => kit.box(key, bw, bh, bd, x, y, z, c, m);
  // the cupboard
  B('wood', w, 5.9, d - 0.3, 0, 2.95, (d - 0.3) / 2);
  B('gold', w + 0.4, 0.22, d + 0.1, 0, 5.95, d / 2);
  B('marble', w + 0.6, 0.45, d + 0.3, 0, 6.28, d / 2 + 0.05);
  for (let i = 0; i < 6; i++) {
    const x = (i - 2.5) * (w / 6);
    B('panel', w / 6 - 0.7, 4.5, 0.12, x, 3.2, d - 0.27);
    B('gold', 0.16, 0.9, 0.2, x + (i % 2 ? -1 : 1) * (w / 12 - 0.75), 3.5, d - 0.15);
  }
  // the velvet, and the wood round it
  B('velvet', w - 0.6, 20.2, 0.5, 0, 16.4, 0.65);
  for (const s of [-1, 1]) {
    B('wood', 1.1, 21, 1.9, s * (w / 2 - 0.2), 16.8, 0.95);
    B('gold', 0.22, 20.2, 0.2, s * (w / 2 - 0.85), 16.5, 1.75);
  }
  B('gold', w - 1.4, 0.16, 0.3, 0, 8.75, 1);
  // the name of the place, and a light over the lot
  B('wood', w + 0.8, 2.3, 2.2, 0, 25.6, 1.1 - 0.35);
  B('gold', w + 1.4, 0.35, 2.9, 0, 26.95, 1.2);
  B('wood', w + 0.9, 0.7, 2.3, 0, 27.4, 1);
  B('lamp', w - 3, 0.16, 0.4, 0, 24.35, 2.05, 0xffe2b0);
  for (const x of [-9.6, -3.2, 3.2, 9.6]) kit.add('glow', new THREE.PlaneGeometry(11, 15).translate(x, 18.5, 0.95), 0xff9c50, m);
}

// ---------- 🪧 the signs ----------
function paintSign(g, x, y, w, h, text, color) {
  g.save();
  g.translate(x, y);
  g.beginPath();
  g.rect(0, 0, w, h);
  g.clip(); // (the glow stays on its own sign)
  g.fillStyle = '#120612';
  g.beginPath();
  g.roundRect(8, 8, w - 16, h - 16, 40);
  g.fill();
  g.lineWidth = 12;
  g.strokeStyle = color;
  g.shadowColor = color;
  g.shadowBlur = 30;
  g.stroke();
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = `900 ${Math.round(h * 0.46)}px Inter, system-ui, sans-serif`;
  g.fillStyle = '#fff8e8';
  g.shadowBlur = 40;
  g.fillText(text, w / 2, h * 0.54, w - 60);
  g.restore();
}

/**
 * Every neon sign in the hall, painted onto one canvas (two to a row) and drawn in one go. add() a
 * sign `width` wide (a quarter as tall), its face looking down +z of matrix m; both: it reads from
 * behind too (a sign hanging over an aisle).
 */
function signBoard() {
  const slots = new Map();
  const list = [];
  return {
    add(text, color, width, m, both = false) {
      const key = `${color}|${text}`;
      if (!slots.has(key)) slots.set(key, slots.size);
      list.push({ slot: slots.get(key), width, m: m.clone(), both });
    },
    build(scene) {
      const rows = Math.ceil(slots.size / 2);
      const c = document.createElement('canvas');
      c.width = 2048;
      c.height = rows * 256;
      const g = c.getContext('2d');
      for (const [key, i] of slots) {
        const cut = key.indexOf('|');
        paintSign(g, (i % 2) * 1024, ((i / 2) | 0) * 256, 1024, 256, key.slice(cut + 1), key.slice(0, cut));
      }
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 8;
      const geos = [];
      for (const s of list) {
        const col = s.slot % 2;
        const row = (s.slot / 2) | 0;
        for (const flip of s.both ? [false, true] : [false]) {
          const p = new THREE.PlaneGeometry(s.width, s.width / 4);
          const uv = p.attributes.uv;
          for (let i = 0; i < uv.count; i++) uv.setXY(i, (col + uv.getX(i)) / 2, 1 - (row + 1 - uv.getY(i)) / rows);
          if (flip) p.rotateY(Math.PI);
          geos.push(p.applyMatrix4(s.m));
        }
      }
      const mesh = new THREE.Mesh(mergeGeometries(geos), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, alphaTest: 0.5, fog: false }));
      geos.forEach((g) => g.dispose());
      mesh.matrixAutoUpdate = false;
      scene.add(mesh);
      return mesh;
    },
  };
}

// 💰 the progressive jackpot on every end cap, ticking up all night (one little canvas for the lot)
function progressive() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 160;
  const g = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const draw = (v) => {
    g.fillStyle = '#07040a';
    g.fillRect(0, 0, 512, 160);
    g.strokeStyle = '#d9ab52';
    g.lineWidth = 6;
    g.strokeRect(5, 5, 502, 150);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = '#ffd36b';
    g.font = '800 30px Inter, system-ui, sans-serif';
    g.fillText('★ PROGRESSIVE JACKPOT ★', 256, 38, 480);
    g.font = '700 72px "Courier New", monospace';
    g.shadowColor = '#ff2020';
    g.shadowBlur = 18;
    g.fillStyle = '#ff3a2a';
    g.fillText('$' + v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }), 256, 104, 486);
    g.shadowBlur = 0;
    tex.needsUpdate = true;
  };
  let shown = -1;
  draw(1234567.89);
  return {
    mat: new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }),
    // a few cents more every third of a second (nobody's won it since the place opened)
    tick(t) {
      const step = Math.floor(t * 3);
      if (step === shown) return;
      shown = step;
      draw(1234567.89 + step * 0.37);
    },
  };
}

// the carousel's sign drum: its words three times round
function drumTexture(text, color) {
  const c = document.createElement('canvas');
  c.width = 2048;
  c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#120612';
  g.fillRect(0, 0, 2048, 256);
  g.fillStyle = color;
  g.fillRect(0, 10, 2048, 10);
  g.fillRect(0, 236, 2048, 10);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = '900 140px Inter, system-ui, sans-serif';
  g.shadowColor = color;
  g.shadowBlur = 36;
  g.fillStyle = '#fff8e8';
  for (let i = 0; i < 3; i++) g.fillText(text, (i + 0.5) * (2048 / 3), 134, 2048 / 3 - 60);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

// ---------- 🟩 the pit tables' felts: printed per game, all on one canvas ----------
const FELT_PX = 64; // canvas pixels a unit
function paintFelt(g, oy, t) {
  const W = KIDNEY.w * FELT_PX;
  const H = KIDNEY.d * FELT_PX;
  const k = FELT_PX;
  g.save();
  g.translate(0, oy);
  g.beginPath();
  g.rect(0, 0, W, H);
  g.clip();
  // the dealer's at the top middle, the players round the bottom
  const bg = g.createRadialGradient(W / 2, 0, 40, W / 2, 0, W * 0.6);
  bg.addColorStop(0, t.color[0]);
  bg.addColorStop(1, t.color[1]);
  g.fillStyle = bg;
  g.fillRect(0, 0, W, H);
  const gold = '#e6bd66';
  g.strokeStyle = gold;
  g.fillStyle = gold;
  g.lineWidth = 4;
  g.beginPath();
  g.ellipse(W / 2, 0, (KIDNEY.w / 2 - 0.45) * k, (KIDNEY.d - 0.45) * k, 0, 0, Math.PI);
  g.stroke();
  // words round an arc about the dealer, reading the right way up from the players' seats
  const arcText = (text, R, size, weight = 800) => {
    g.font = `${weight} ${size}px Georgia, "Times New Roman", serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const r = R * k;
    const widths = [...text].map((ch) => g.measureText(ch).width);
    const total = widths.reduce((a, b) => a + b, 0);
    let a = -total / r / 2;
    [...text].forEach((ch, i) => {
      const mid = a + widths[i] / r / 2;
      g.save();
      g.translate(W / 2 + Math.sin(mid) * r, Math.cos(mid) * r);
      g.rotate(-mid);
      g.fillText(ch, 0, 0);
      g.restore();
      a += widths[i] / r;
    });
  };
  const seat = (deg, R) => {
    const a = (deg * Math.PI) / 180;
    return [W / 2 + Math.sin(a) * R * k, Math.cos(a) * R * k];
  };
  const ring = (x, y, r, label) => {
    g.lineWidth = 3;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.stroke();
    if (!label) return;
    g.font = `700 ${Math.round(r * 0.5)}px Georgia, serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(label, x, y);
  };
  if (t.felt === 'blackjack') {
    arcText('BLACKJACK PAYS 3 TO 2', 3.3, 40);
    arcText('Dealer must stand on 17 and draw to 16', 2.45, 22, 600);
    g.lineWidth = 2;
    for (const R of [3.95, 4.75]) {
      g.beginPath();
      g.arc(W / 2, 0, R * k, Math.PI * 0.22, Math.PI * 0.78);
      g.stroke();
    }
    arcText('INSURANCE PAYS 2 TO 1', 4.35, 24, 700);
    for (const deg of [-60, -30, 0, 30, 60]) ring(...seat(deg, 6.1), 38);
  } else if (t.felt === 'baccarat') {
    arcText('BACCARAT', 3.1, 62);
    arcText('BANKER PAYS 19 TO 20 · TIE PAYS 8 TO 1', 2.2, 20, 600);
    for (const deg of [-60, -30, 0, 30, 60]) {
      ring(...seat(deg, 4.6), 22, 'T');
      ring(...seat(deg, 5.6), 28, 'B');
      ring(...seat(deg, 6.7), 32, 'P');
    }
  } else {
    arcText('THREE CARD POKER', 3.2, 42);
    arcText('PAIR PLUS · ANTE BONUS · 6 CARD BONUS', 2.3, 20, 600);
    for (const deg of [-60, -30, 0, 30, 60]) {
      ring(...seat(deg, 4.7), 24, '+');
      ring(...seat(deg, 5.8), 30, 'ANTE');
      ring(...seat(deg, 6.9), 26, 'PLAY');
    }
  }
  g.restore();
}
function buildFelts(scene, list) {
  const W = KIDNEY.w * FELT_PX;
  const H = KIDNEY.d * FELT_PX;
  const c = document.createElement('canvas');
  c.width = W;
  // (every table of a game has the same felt: it's printed the once)
  const games = [...new Map(list.map(({ t }) => [t.felt + t.color, t])).entries()];
  c.height = H * games.length;
  const g = c.getContext('2d');
  games.forEach(([, t], i) => paintFelt(g, i * H, t));
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  const geos = list.map(({ t, m }) => {
    const i = games.findIndex(([k]) => k === t.felt + t.color);
    const f = dFelt(KIDNEY.w, KIDNEY.d);
    const uv = f.attributes.uv;
    for (let j = 0; j < uv.count; j++) uv.setY(j, 1 - (i + 1 - uv.getY(j)) / games.length);
    return f.applyMatrix4(m.clone().multiply(at3(0, FELT_TOP + 0.02, 0)));
  });
  // (the big table's own weave)
  const mesh = new THREE.Mesh(mergeGeometries(geos), bumpy(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95 }), 'carpet', [KIDNEY.w / 4, (KIDNEY.d / 4) * games.length], 0.22));
  geos.forEach((x) => x.dispose());
  mesh.receiveShadow = true;
  mesh.matrixAutoUpdate = false;
  scene.add(mesh);
}

// 🎲 the craps layout, the same both ends round (one picture, every table)
function crapsFelt() {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 400;
  const g = c.getContext('2d');
  const bg = g.createRadialGradient(512, 200, 60, 512, 200, 620);
  bg.addColorStop(0, '#16834b');
  bg.addColorStop(1, '#064024');
  g.fillStyle = bg;
  g.fillRect(0, 0, 1024, 400);
  g.strokeStyle = g.fillStyle = '#f0e2b8';
  g.lineWidth = 4;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const cell = (x, y, w, h, text, size) => {
    g.strokeRect(x, y, w, h);
    g.font = `800 ${size}px Georgia, serif`;
    g.fillText(text, x + w / 2, y + h / 2 + 2, w - 8);
  };
  for (const s of [0, 1]) {
    const o = s ? 584 : 20;
    ['4', '5', 'SIX', '8', 'NINE', '10'].forEach((n, i) => cell(o + 60 + i * 60, 20, 60, 90, n, 30));
    cell(o + 60, 110, 360, 70, 'COME', 46);
    cell(o + 60, 180, 360, 80, 'FIELD  2 · 3 · 4 · 9 · 10 · 11 · 12', 26);
    cell(o, 20, 60, 300, '', 10);
    cell(o, 320, 420, 60, 'PASS LINE', 38);
    cell(o + 60, 260, 360, 60, "DON'T PASS BAR", 28);
  }
  g.fillStyle = '#c9182b';
  g.fillRect(452, 20, 120, 60);
  g.fillStyle = '#f0e2b8';
  cell(452, 20, 120, 60, 'SEVEN', 28);
  cell(452, 80, 120, 180, 'HARD WAYS', 18);
  cell(452, 260, 120, 60, 'ANY CRAPS', 18);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

// ---------- 🧑‍💼 the staff ----------
// the croupier at your wheel, a dealer at every table, the pit boss, the cashier. They're working,
// not wandering: each one built as a character (avatar.js), posed, then baked into the hall by
// material along with the rest of them, so six people cost a handful of draws
const BOSS = { skin: '#c68642', hair: 'short', hairColor: '#d9d9d9', facial: 'beard', face: 'cool', top: 'tux', neck: 'necktie', build: 'big', pants: '#111111', shoes: '#0a0a0a' };
const CASHIER = { skin: '#ffdbac', hair: 'long', hairColor: '#6b4423', face: 'grin', top: 'tux', neck: 'bowtie', glasses: 'aviators', pants: '#111111', shoes: '#0a0a0a' };

// the hall's people (the croupier, the pit's dealers, the boss, the cashier, the punters at the pit
// tables) are scenery, baked where they stand into a handful of meshes for the lot. A plain colour
// rides in the vertices, so everybody's skin, hair and clothes are one draw a finish, not a draw a
// colour (and from over here a punter's patterned shirt is just its colour)
const qz = (v, step) => Math.round(v / step) * step;
let swatch = null;
function averageOf(tex) {
  const img = tex?.image;
  const out = new THREE.Color(0xffffff);
  if (!img?.width) return out;
  swatch ??= document.createElement('canvas');
  swatch.width = swatch.height = 8;
  const x = swatch.getContext('2d', { willReadFrequently: true });
  x.clearRect(0, 0, 8, 8);
  x.drawImage(img, 0, 0, 8, 8);
  const d = x.getImageData(0, 0, 8, 8).data;
  let r = 0;
  let g = 0;
  let b = 0;
  for (let i = 0; i < d.length; i += 4) (r += d[i]), (g += d[i + 1]), (b += d[i + 2]);
  const n = (d.length / 4) * 255;
  return out.setRGB(r / n, g / n, b / n, THREE.SRGBColorSpace);
}
// one part of a person, in the hall's coordinates, ready to merge: coloured per vertex (tint), or
// keeping its picture's uvs
function bakePart(o, tint) {
  const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
  for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && (tint || k !== 'uv')) g.deleteAttribute(k);
  if (!g.attributes.normal) g.computeVertexNormals();
  const n = g.attributes.position.count;
  if (tint) {
    const col = new Float32Array(n * 3);
    for (let i = 0; i < col.length; i += 3) tint.toArray(col, i);
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  } else if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
  g.morphAttributes = {};
  g.clearGroups();
  return g.applyMatrix4(o.matrixWorld);
}

let ARM_MAT = null; // the pit punters' playing arms (bakeStaff)
function bakeStaff(scene, people) {
  const buckets = new Map();
  const live = []; // the punters' right arms: bones of one skinned mesh, so they can play (hall update)
  const arms = { geos: [], bones: [], holders: [] };
  const crowd = {}; // real people (body3d.js): what's still, and what plays, by which body they have
  for (const p of people) {
    const own = (g) => standsAt(g, p.x, p.z); // (all of them on the same foot: groove.js)
    const a = dressed(p.look);
    // hands forward over the felt (or on the counter); the boss's at his sides
    const pose = p.arms ?? -0.75;
    a.armL.g.rotation.set(pose, 0, -0.12);
    a.armR.g.rotation.set(pose, 0, 0.12);
    a.head.rotation.x = p.nod ?? 0.14;
    a.root.scale.setScalar(STAFF);
    a.root.position.set(p.x, p.seated ? FLOOR + 6.7 : FLOOR + 1.53 * STAFF, p.z);
    a.root.rotation.y = p.yaw;
    a.legs.forEach((l) => (l.rotation.x = p.seated ? -1.35 : 0)); // (sat on a pit chair)
    a.root.updateMatrixWorld(true);
    if (a.person) {
      // a statue of them, set in with everybody else's. A punter's playing arm is a bone of its own,
      // turning at the shoulder: one draw for all who stand about, one for all who play (a body each)
      const c = (crowd[a.person.sex] ??= { still: [], play: [], bones: [new THREE.Bone()], holders: [] });
      const g = freeze(a, { near: !p.seated, arm: p.seated ? 'l' : null });
      if (p.seated) {
        const { arm, shoulder } = g.userData;
        const holder = new THREE.Object3D();
        holder.position.copy(shoulder);
        a.body.getWorldQuaternion(holder.quaternion);
        const bone = new THREE.Bone();
        bone.rotation.copy(a.armR.g.rotation);
        holder.add(bone);
        const si = new Uint16Array(arm.length * 4);
        const sw = new Float32Array(arm.length * 4);
        for (let v = 0; v < arm.length; v++) (si[v * 4] = c.bones.length), (sw[v * 4] = arm[v]), (sw[v * 4 + 1] = 1 - arm[v]); // (the rest of it's bone 0, which stays put)
        g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
        g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
        c.bones.push(bone);
        c.holders.push(holder);
        live.push({ arm: bone, base: pose, ph: Math.random() * 20, rate: 0.5 + Math.random() * 0.6, x: p.x, z: p.z, eyes: bystander() });
      }
      g.userData = {};
      (p.seated ? c.play : c.still).push(own(g));
      // (and the drink in their hand, if there's one)
      a.root.traverseVisible((o) => o.isMesh && !o.isSkinnedMesh && o.material.userData.shared && c.still.push(own(o.geometry.clone().applyMatrix4(o.matrixWorld))));
    } else if (p.seated) {
      // the playing arm comes off before the rest's baked: a bone where it was, and its sleeve and
      // hand go in with every other punter's arm (one draw for all of them, however many play)
      const arm = a.armR.g;
      const i = arms.bones.length;
      const holder = new THREE.Object3D();
      arm.parent.matrixWorld.decompose(holder.position, holder.quaternion, holder.scale);
      const bone = new THREE.Bone();
      bone.position.copy(arm.position);
      bone.quaternion.copy(arm.quaternion);
      bone.scale.copy(arm.scale);
      holder.add(bone);
      arm.traverseVisible((o) => {
        if (!o.isMesh || Array.isArray(o.material) || (o.material.map && o.material.transparent)) return;
        const m = o.material;
        const g = bakePart(o, m.map ? averageOf(m.map).multiply(m.color) : m.color);
        const n = g.attributes.position.count;
        const si = new Uint16Array(n * 4);
        const sw = new Float32Array(n * 4);
        for (let v = 0; v < n; v++) (si[v * 4] = i), (sw[v * 4] = 1);
        g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
        g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
        arms.geos.push(own(g));
      });
      arm.removeFromParent();
      arm.traverse((o) => o.geometry?.dispose());
      arms.bones.push(bone);
      arms.holders.push(holder);
      live.push({ arm: bone, base: pose, ph: Math.random() * 20, rate: 0.5 + Math.random() * 0.6, x: p.x, z: p.z, eyes: bystander() });
    }
    a.root.traverseVisible((o) => {
      if (!o.isMesh || Array.isArray(o.material) || o.isSkinnedMesh || o.material.userData.shared) return;
      const m = o.material;
      // (a punter's stubble is nothing at all from over here)
      if (p.seated && m.map && m.transparent) return;
      const tint = !m.map ? m.color : p.seated ? averageOf(m.map).multiply(m.color) : null;
      const key = tint
        ? ['vc', m.type, qz(m.roughness ?? 1, 0.25), qz(m.metalness ?? 0, 0.5), m.emissive?.getHexString(), m.emissiveIntensity, m.side, m.transparent, m.opacity].join('|')
        : [m.type, m.color?.getHexString(), m.emissive?.getHexString(), m.map.uuid, m.roughness, m.metalness, m.side, m.transparent, m.opacity].join('|');
      let b = buckets.get(key);
      if (!b) buckets.set(key, (b = { mat: m, tint: !!tint, geos: [] }));
      b.geos.push(own(bakePart(o, tint)));
    });
    if (!a.person) a.root.traverse((o) => o.geometry?.dispose());
  }
  for (const { mat, tint, geos } of buckets.values()) {
    const geo = mergeGeometries(geos, false);
    geos.forEach((g) => g.dispose());
    if (!geo) continue;
    geo.computeBoundingSphere();
    let m = mat;
    if (tint) {
      // (its colour's in the vertices now; a finish rounded off: nobody can tell 0.65 from 0.75 rough)
      m = mat.clone();
      m.map = null;
      m.color?.set(0xffffff);
      m.vertexColors = true;
      if (m.roughness !== undefined) m.roughness = qz(m.roughness, 0.25);
      if (m.metalness !== undefined) m.metalness = qz(m.metalness, 0.5);
    }
    const mesh = new THREE.Mesh(geo, groove(m));
    mesh.matrixAutoUpdate = false;
    scene.add(mesh);
  }
  for (const [sex, c] of Object.entries(crowd)) {
    if (c.still.length) {
      const geo = mergeGeometries(c.still, false);
      geo.computeBoundingSphere();
      const mesh = new THREE.Mesh(geo, groove(stillMaterial(sex))); // (🪩 they can dance: groove.js)
      mesh.matrixAutoUpdate = false;
      scene.add(mesh);
    }
    if (c.play.length) {
      const mesh = new THREE.SkinnedMesh(mergeGeometries(c.play, false), groove(stillMaterial(sex, true)));
      mesh.frustumCulled = false; // (spread round the pit, and moving)
      scene.add(mesh, c.bones[0], ...c.holders);
      for (const o of [mesh, c.bones[0], ...c.holders]) o.updateMatrixWorld(true);
      mesh.bind(new THREE.Skeleton(c.bones), mesh.matrixWorld);
    }
    for (const g of [...c.still, ...c.play]) g.dispose();
  }
  if (arms.geos.length) {
    const geo = mergeGeometries(arms.geos, false);
    arms.geos.forEach((g) => g.dispose());
    for (const h of arms.holders) scene.add(h), h.updateMatrixWorld(true);
    const mesh = new THREE.SkinnedMesh(geo, (ARM_MAT ??= groove(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 }))));
    mesh.frustumCulled = false; // (spread round the pit, and moving)
    scene.add(mesh);
    mesh.updateMatrixWorld(true);
    mesh.bind(new THREE.Skeleton(arms.bones), mesh.matrixWorld);
  }
  return live;
}

// 🧱 no real people this visit (body3d.js never came): a guest for the crowd (crowd3d.js) out of the
// chunky ones instead, all of them one mesh, its colours in its corners
let chunkyMat = null;
function chunky(a) {
  chunkyMat ??= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 });
  if (!a) return { material: chunkyMat };
  const parts = [];
  a.root.traverseVisible((o) => {
    if (!o.isMesh || Array.isArray(o.material) || (o.material.map && o.material.transparent)) return;
    parts.push(bakePart(o, o.material.map ? averageOf(o.material.map).multiply(o.material.color) : o.material.color));
  });
  const g = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  g.setIndex([...Array(g.attributes.position.count).keys()]);
  return { geometry: g, material: chunkyMat };
}

// 🃏 the regulars at the pit tables: scenery, playing their own hands (only the rooms' tables are yours)
const PUNTERS = [
  { skin: '#e0ac69', hairColor: '#1c120c', facial: 'stubble', build: 'big', top: 'tracksuit', neck: 'chain' },
  { skin: '#ffdbac', hair: 'bun', hairColor: '#d9d9d9', shirt: '#ff9ad0', neck: 'scarf' },
  { skin: '#8d5524', hair: 'afro', hairColor: '#1c120c', top: 'sequin', glasses: 'stars' },
  { skin: '#c68642', top: 'hoodie', shirt: '#3a6ea5' },
  { skin: '#e0ac69', facial: 'mustache', top: 'hawaiian', hat: 'cowboy' },
  { skin: '#ffdbac', hairColor: '#b5651d', facial: 'beard', top: 'bathrobe', glasses: 'aviators' },
  GUESTS[0],
  GUESTS[1],
  GUESTS[4],
];
const CHIP = [0xd62b2b, 0x1f9d4c, 0x161616, 0x7b3fbf, 0xf2f2f2];
function punters(kit) {
  const out = [];
  for (const t of PIT_TABLES)
    for (const [x, z, yaw] of tableChairs(t)) {
      if (Math.random() < 0.45) continue; // (some nights it's quiet)
      out.push({ x, z, yaw, look: { ...DEFAULT_LOOK, ...PUNTERS[Math.floor(Math.random() * PUNTERS.length)] }, seated: true, arms: -0.95, nod: 0.3 });
      stake(kit, t, x, z);
    }
  return out;
}
// their cards and their chips on the felt in front of them (towards the table's middle)
function stake(kit, t, x, z) {
  const ox = (x - t.x) / KIDNEY.chairR;
  const oz = (z - t.z) / KIDNEY.chairR;
  const y = FLOOR + FELT_TOP + 0.04;
  for (const i of [0, 1]) kit.box('lamp', 1.0, 0.05, 1.4, t.x + ox * 6.6 + oz * (i - 0.5) * 1.1, y + i * 0.03, t.z + oz * 6.6 - ox * (i - 0.5) * 1.1, 0xf6f2e6);
  const n = 2 + Math.floor(Math.random() * 6);
  kit.add('lamp', new THREE.CylinderGeometry(0.5, 0.5, n * 0.14, 14).translate(t.x + ox * 8.1, y + n * 0.07, t.z + oz * 8.1), CHIP[Math.floor(Math.random() * CHIP.length)]);
}

// a rectangle in a frame()'s own floor coordinates, as an axis-aligned collider in the hall's
const v = new THREE.Vector3();
function rectIn(m, x0, z0, x1, z1) {
  let ax = Infinity;
  let az = Infinity;
  let bx = -Infinity;
  let bz = -Infinity;
  for (const [x, z] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) {
    v.set(x, 0, z).applyMatrix4(m);
    ax = Math.min(ax, v.x);
    az = Math.min(az, v.z);
    bx = Math.max(bx, v.x);
    bz = Math.max(bz, v.z);
  }
  return { rect: [(ax + bx) / 2, (az + bz) / 2, (bx - ax) / 2, (bz - az) / 2, 0.01] };
}
const at = (m, x, z) => v.set(x, 0, z).applyMatrix4(m).clone();

// 🟥 the velvet rope across an archway you can't go through yet (world.js has its collider: 1.5 out
// into the hall). Brass posts and a sagging rope, in the archway's own frame; two draws, shared
let ROPE = null;
function ropeGeometry() {
  if (ROPE) return ROPE;
  const x = DOOR_W / 2 - 0.8;
  const z = T / 2 + 1.6;
  const post = (px) => [
    new THREE.CylinderGeometry(0.7, 0.85, 0.3, 16).translate(px, 0.15, z),
    new THREE.CylinderGeometry(0.16, 0.16, 8.4, 10).translate(px, 4.4, z),
    new THREE.SphereGeometry(0.34, 12, 8).translate(px, 8.7, z),
  ];
  const brass = mergeGeometries([...post(-x), ...post(x)]);
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-x, 8.3, z),
    new THREE.Vector3(-x * 0.5, 6.9, z),
    new THREE.Vector3(0, 6.5, z),
    new THREE.Vector3(x * 0.5, 6.9, z),
    new THREE.Vector3(x, 8.3, z),
  ]);
  ROPE = { brass, velvet: new THREE.TubeGeometry(curve, 32, 0.24, 8) };
  return ROPE;
}

// a pair of brass rods from a hanging thing up to the ceiling
function hangers(kit, x, y, z, ax, az, span, top = HALL.top) {
  for (const s of [-1, 1]) {
    const len = top - y;
    kit.add('gold', new THREE.CylinderGeometry(0.1, 0.1, len, 6).translate(x + ax * s * span, y + len / 2, z + az * s * span));
  }
}

// 🖼️ an oil painting of a goat in a top hat: the one that hangs over the secret room's door (brawl.js)
function goatPainting() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 320;
  const g = c.getContext('2d');
  const bg = g.createRadialGradient(128, 140, 20, 128, 160, 200);
  bg.addColorStop(0, '#3d4a2a');
  bg.addColorStop(1, '#141a0c');
  g.fillStyle = bg;
  g.fillRect(0, 0, 256, 320);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = '150px serif';
  g.fillText('🐐', 128, 175);
  g.font = '86px serif';
  g.fillText('🎩', 118, 78);
  g.fillStyle = '#c9a24a';
  g.fillRect(58, 276, 140, 30);
  g.fillStyle = '#2a1a08';
  g.font = '700 15px Georgia, serif';
  g.fillText('SIR GOATSWORTH, 1887', 128, 291);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// 🖼️ no archway, no sign: a bit of wall like any other (same paper, panelling and rails as the hall's),
// with a crooked painting on it. Its own meshes, not the kit's: brawl.js sinks it into the floor.
function secretPanel(g, w, mats) {
  const panel = new THREE.Group();
  const dw = w.door ?? DOOR_W;
  // (the hall's own paper and panelling, their uvs laid as the kit lays the wall's: it's not to stand out)
  const piece = (mat, h, y, d, z, key) => {
    const geo = new THREE.BoxGeometry(dw, h, d).translate(0, y + FLOOR, z);
    if (key) tileUV(geo, key);
    const m = new THREE.Mesh(geo.translate(0, -FLOOR, 0), mat);
    panel.add(m);
  };
  piece(mats.paper, DOOR_H, DOOR_H / 2, T, 0, 'paper');
  piece(mats.panel, WAIN, WAIN / 2, 0.35, T / 2 + 0.17, 'panel');
  piece(mats.wood, 1.3, 0.65, 0.6, T / 2 + 0.3, 'wood');
  piece(mats.gold, 0.6, WAIN + 0.15, 0.7, T / 2 + 0.35);
  const painting = new THREE.Group();
  const frame = new THREE.Mesh(new THREE.BoxGeometry(5.4, 6.6, 0.3), mats.gold);
  const art = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 5.8), new THREE.MeshStandardMaterial({ map: goatPainting(), roughness: 0.7 }));
  art.position.z = 0.16;
  painting.add(frame, art);
  painting.position.set(0, 14, T / 2 + 0.2);
  painting.rotation.z = 0.14; // crooked. somebody should really fix that
  panel.add(painting);
  g.add(panel);
  return { panel, painting, mats };
}

/**
 * @param scene the hall's scene
 * @param wings world.js wings, each with name, emoji, color for its sign
 * @returns { colliders, update(t) }  (the walls, the archways, the bar and the palms: the furniture's
 *   colliders are floorplan.js's, handed to you by scenery.js)
 */
export function buildHall(scene, wings) {
  const colliders = [];
  const kit = new Kit();
  const mats = materialSet();
  const signs = signBoard();
  const H = HALL.top - FLOOR;

  // ---------- the hall ----------
  // (a room built in the hall, like the 🕹️ arcade, stands on the carpet: no gap in the hall's wall for it)
  // (and the doors on to the Strip, a storey and a half of glass, are a gap in the north one)
  const side = (out) => [
    ...wings.filter((w) => w.out === out && !w.inHall).map((w) => [w.out === 'n' || w.out === 's' ? w.at[0] : w.at[1], w.door ?? DOOR_W]),
    ...(out === 'n' ? [[ENTRANCE.x, ENTRANCE.w, ENTRANCE.h]] : []),
  ];
  const hallWall = (ax, az, bx, bz, n, out) =>
    colliders.push(...wallRun(kit, { ax, az, bx, bz, floor: FLOOR, h: H, n, theme: 'casino', gaps: side(out), door: DOOR_H, cove: 0xff9a3c, keep: KEEP[out] }));
  hallWall(HALL.x0, HALL.z0, HALL.x1, HALL.z0, [0, 1], 'n');
  hallWall(HALL.x0, HALL.z1, HALL.x1, HALL.z1, [0, -1], 's');
  hallWall(HALL.x0, HALL.z0, HALL.x0, HALL.z1, [1, 0], 'w');
  hallWall(HALL.x1, HALL.z0, HALL.x1, HALL.z1, [-1, 0], 'e');

  // the ceilings: low and coffered all round, and the atrium in the middle of it (atrium3d.js: its
  // gallery, the dome, the avenues in stone on the floor)
  lowCeiling(scene, kit);
  const vaults = buildAtrium(scene, kit, mats, { signs, wings });
  // …and the Strip, through the glass
  const strip = buildStrip(scene, kit, mats, { signs, signBoard });
  // (and the warm halo every chandelier throws on the coffers round it)
  for (const [x, z, k, top] of CHANDELIERS) kit.add('glow', new THREE.PlaneGeometry(34 * k, 34 * k).rotateX(Math.PI / 2).translate(x, top - 0.15, z), 0xffb060);
  // the chandeliers over the pits, the avenue and the aisles (CHANDELIERS), and a stool at the
  // bar, the high-tops and every slot machine: the real ones, all of them, once they've come in
  // (furniture3d.js: see the end), behind the loading curtain
  const stools = []; // [x, z, size, yaw]
  let baize = null; // the craps tables' (fitFloor)

  // palms in brass planters, out of every aisle
  PALMS.forEach(([x, z], i) => palm(kit, x, FLOOR, z, 1, i + 3));

  // 🖼️ the collection: a cabinet for your power-ups' frames, and a shelf for your trophies (cardwall3d.js)
  cardCabinet(kit);

  // 🍸 the bar: an island, two back bars back to back down the middle, a counter all the way round, a
  // canopy with a line of light under it
  {
    const w = BAR.x1 - BAR.x0;
    const cx = (BAR.x0 + BAR.x1) / 2;
    const reach = BAR.deep - 2.9;
    // (one counter, not four: the long sides' marble, bumper and brass run right to the corners, and the
    // short ends fit in between them, edge to edge)
    const ends = w / 2 - 1.8;
    const LONG = { top: (ends + 2.2) * 2, lip: (ends + 2.85) * 2, rim: (ends + 2.3) * 2, foot: (ends + 2.42) * 2 };
    const SHORT = { top: (reach - 1.6) * 2, lip: (reach + 1.95) * 2, rim: (reach - 1.7) * 2, foot: (reach + 2.2) * 2 };
    for (const s of [-1, 1]) {
      backBar(kit, frame(cx, FLOOR, BAR.z + s * 0.1, 0, s), w - 22);
      barCounter(kit, frame(cx, FLOOR, BAR.z + s * reach, 0, s), w - 1, LONG);
      barCounter(kit, frame(cx + s * ends, FLOOR, BAR.z, s, 0), reach * 2 + 1, SHORT);
      signs.add('🍸 COCKTAILS', '#ff5ab4', 24, at3(cx, FLOOR + 30.4, BAR.z + s * (BAR.deep - 0.4), s > 0 ? 0 : Math.PI));
      for (const e of [-1, 1]) {
        kit.add('gold', new THREE.CylinderGeometry(0.4, 0.4, 16.4, 10).translate(cx + e * (w / 2 - 2), FLOOR + 18.6, BAR.z + s * (BAR.deep - 3)));
        kit.box('lamp', w - 1, 0.25, 0.3, cx, FLOOR + 26.4, BAR.z + s * (BAR.deep - 1.4), 0xff5ab4);
      }
    }
    kit.box('wood', w + 2, 2.4, BAR.deep * 2 - 1.6, cx, FLOOR + 27.9, BAR.z);
    kit.box('gold', w + 2.6, 0.4, BAR.deep * 2 - 1, cx, FLOOR + 26.7, BAR.z);
    kit.box('gold', w + 2.6, 0.4, BAR.deep * 2 - 1, cx, FLOOR + 29.2, BAR.z);
    kit.add('lamp', new THREE.PlaneGeometry(w - 12, BAR.deep * 2 - 14).rotateX(Math.PI / 2).translate(cx, FLOOR + 26.44, BAR.z), 0xd8944a);
    for (const [x, z, yaw] of barStools()) stools.push([x, z, 1, yaw]);
  }
  // …and the high-top tables, by the bar, the stage, the doors
  for (const [x, z] of LOUNGE) highTop(kit, x, FLOOR, z, stools);
  colliders.push(...wallsideColliders()); // (the bar, the palms and the collection)

  // ---------- the pit ----------
  // 🎡 your table's chairs (the table's scenery.js's, the croupier's below; no lamp hood over it: it's
  // under the biggest chandelier in town, and you'll want to look up)
  for (const [x, z, yaw] of ROULETTE.chairs) chair(kit, at3(x, FLOOR, z, yaw));
  // the other tables, yours and the side pits', each with its chairs and its pool of light
  const felts = [];
  for (const t of TABLES) {
    const [dx, dz] = t.dir;
    const m = frame(t.x, FLOOR, t.z, dx, dz);
    kidneyTable(kit, m, { w: KIDNEY.w, d: KIDNEY.d, top: FELT_TOP });
    felts.push({ t, m });
    for (const [x, z, yaw] of tableChairs(t)) chair(kit, at3(x, FLOOR, z, yaw));
    const cx = t.x + dx * (KIDNEY.d / 2);
    const cz = t.z + dz * (KIDNEY.d / 2);
    kit.add('glow', new THREE.PlaneGeometry(dx ? KIDNEY.d + 2 : KIDNEY.w, dx ? KIDNEY.w : KIDNEY.d + 2).rotateX(-Math.PI / 2).translate(cx, FLOOR + FELT_TOP + 0.08, cz), 0xffa860);
  }
  buildFelts(scene, felts);
  // the pit bosses' podiums, the side pits' ropes (yours, and its lamps, are the rotunda's: atrium3d.js)
  podium(kit, at3(PIT.podium[0], FLOOR, PIT.podium[1]));
  for (const p of SIDE_PITS) {
    podium(kit, at3(p.podium[0], FLOOR, p.podium[1]));
    for (const [[ax, az], [bx, bz]] of p.ropes) ropeLine(kit, ax, az, bx, bz, FLOOR);
    signs.add('♠ TABLE GAMES ♦', '#ffd36b', 22, at3(p.x, FLOOR + 33, p.z), true);
    hangers(kit, p.x, FLOOR + 35.75, p.z, 1, 0, 8, ATRIUM.top);
  }
  fitFloor();
  // ⛲ the fountain on the avenue, with a goat of its own on top (water3d.js)
  const fountain = buildFountain(scene, kit, mats, { goat });

  // ---------- 🎰 the slot banks ----------
  // (the machines themselves are scenery.js's, all drawn as instances: here's what they stand in)
  const meter = progressive();
  const meterGeos = [];
  for (const b of BANKS) {
    const two = b.sides === 2;
    const L = b.n * MACHINE.pitch;
    const [cx, cz] = bankXZ(b, b.u, b.v);
    // the bank's own frame: x along it, z across it
    const F = at3(cx, FLOOR, cz, b.axis === 'x' ? 0 : Math.PI / 2); // (+z across it: the way +v runs)
    const across = two ? 2 * (2.85 + MACHINE.back) + 0.3 : MACHINE.back * 2 + 0.4;
    const B = (key, w, h, d, x, y, z, c) => kit.box(key, w, h, d, x, y, z, c, F);
    for (const s of [-1, 1]) {
      // the end cap: black lacquer edged in the bank's neon, the meter on its face
      const ex = s * (L / 2 + MACHINE.cap / 2);
      const face = s * (L / 2 + MACHINE.cap + 0.03);
      B('lacquer', MACHINE.cap, 15.4, across, ex, 7.7, 0);
      B('gold', MACHINE.cap + 0.3, 0.6, across + 0.3, ex, 0.3, 0);
      for (const e of [-1, 1]) B('lamp', 0.22, 15, 0.22, face, 7.7, e * (across / 2 - 0.25), b.color);
      B('lamp', 0.22, 0.22, across - 0.3, face, 15.2, 0, b.color);
      const mw = across - 1.8;
      meterGeos.push(new THREE.PlaneGeometry(mw, mw / 3.2).rotateY((s * Math.PI) / 2).translate(face + s * 0.02, 11.4, 0).applyMatrix4(F));
    }
    const sw = Math.min(L - 3, 18);
    if (two) {
      // the spine between the backs, a brass rail on top, the bank's sign on it
      B('lacquer', L, 15.6, 0.5, 0, 7.8, 0);
      B('gold', L + MACHINE.cap * 2, 0.3, 1.0, 0, 15.75, 0);
      for (const e of [-1, 1]) B('lamp', L, 0.16, 0.16, 0, 15.5, e * 0.36, b.color); // (neon behind the machines' signs)
      signs.add(b.sign, b.color, sw, F.clone().multiply(at3(0, 16 + sw / 8, 0)), true);
    } else {
      // against the wall: the sign's on the wall over the machines
      const back = -b.face * (MACHINE.back + 0.35);
      signs.add(b.sign, b.color, sw, F.clone().multiply(at3(0, 17 + sw / 8, back, b.face > 0 ? 0 : Math.PI)));
    }
  }
  for (const c of CAROUSELS) {
    // the carousel's tower: a hexagon of lacquer the machines sit their backs against, a sign drum
    // going round on top of it (well, it doesn't go round: it's the sort that's lit all the way round)
    const r = (c.r - MACHINE.back) / Math.cos(Math.PI / c.n);
    kit.add('lacquer', new THREE.CylinderGeometry(r, r, 15.6, c.n).translate(c.x, FLOOR + 7.8, c.z));
    kit.add('gold', new THREE.CylinderGeometry(r + 0.4, r + 0.4, 0.4, c.n).translate(c.x, FLOOR + 15.8, c.z));
    for (const y of [16.2, 21.4]) kit.add('lamp', new THREE.TorusGeometry(6.7, 0.22, 6, 48).rotateX(Math.PI / 2).translate(c.x, FLOOR + y, c.z), c.color);
    kit.add('gold', new THREE.CylinderGeometry(6.8, 6.8, 0.5, 32).translate(c.x, FLOOR + 21.6, c.z));
    kit.add('gold', new THREE.ConeGeometry(1.4, 3.2, 12).translate(c.x, FLOOR + 23.4, c.z));
    kit.add('lamp', new THREE.SphereGeometry(0.7, 12, 8).translate(c.x, FLOOR + 25.4, c.z), c.color);
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(6.6, 6.6, 5, 48, 1, true), new THREE.MeshBasicMaterial({ map: drumTexture(c.sign, c.color), toneMapped: false }));
    drum.position.set(c.x, FLOOR + 18.8, c.z);
    scene.add(drum);
  }
  if (meterGeos.length) {
    const m = new THREE.Mesh(mergeGeometries(meterGeos), meter.mat);
    meterGeos.forEach((g) => g.dispose());
    m.matrixAutoUpdate = false;
    scene.add(m);
  }
  // a stool at every machine, square to it (slotStools() and machines() go round in the same order)
  const facing = machines();
  slotStools().forEach(([x, z], i) => stools.push([x, z, 0.7, facing[i]?.yaw ?? 0]));
  // "SLOTS", hung over the avenues where the fields start
  for (const s of [-1, 1]) {
    const x = s * (ATRIUM.x1 + 34);
    signs.add('🎰 SLOTS 🎰', '#ff4fa8', 24, at3(x, FLOOR + 33, -12, Math.PI / 2), true);
    hangers(kit, x, FLOOR + 36, -12, 0, 1, 8);
  }

  // ---------- 💰 the cashier's cage, in the north wall ----------
  {
    const m = frame(CAGE.x, FLOOR, CAGE_FACE, 0, 1);
    const [sy, sz] = cage(kit, m, CAGE.w, CAGE.d);
    signs.add('💰 CASHIER', '#ffd36b', 16, m.clone().multiply(at3(0, sy, sz)));
  }

  // ---------- 🧑‍💼 the staff ----------
  const staff = [
    { x: ROULETTE.croupier[0], z: ROULETTE.croupier[1], yaw: 0, look: DEALERS[0] },
    ...PIT_TABLES.map((t, i) => {
      const [x, z, yaw] = tableDealer(t);
      return { x, z, yaw, look: DEALERS[(i + 1) % DEALERS.length] };
    }),
    { x: PIT.boss[0], z: PIT.boss[1], yaw: 0, look: BOSS, arms: -0.2, nod: 0.05 },
    { x: CAGE.x, z: CAGE_FACE + 3.0, yaw: 0, look: CASHIER, arms: -0.9 },
  ];
  const pit = [...staff, ...punters(kit)];
  castMany('sat', pit.filter((p) => p.seated).map((p) => ({ ...p, y: FLOOR + 6.7 })));
  castMany('stood', pit.filter((p) => !p.seated));
  const playing = bakeStaff(scene, pit);
  // …and everybody else in tonight (crowd3d.js): at the machines, the tables, the bar, on the gallery
  const crowd = buildCrowd(scene, chunky);
  for (const t of SIDE_PITS.flatMap((p) => p.tables)) for (const [x, z] of tableChairs(t)) if (crowd.sit.some((p) => p.x === x && p.z === z)) stake(kit, t, x, z);

  // ---------- the archways, and the rooms' own walls ----------
  const archs = [];
  const secrets = {};
  const rope = ropeGeometry();
  // an archway: marble pillars either side on wooden plinths, gold capitals, a neon strip of the
  // room's colour up the inside, a gold lintel with a row of marquee bulbs along both faces, the
  // room's name over it. g: a group standing in the middle of it, its +z out into the hall
  // height: the room's (its own ceiling's a good deal lower than the hall's, some of them)
  function archway(g, { color, emoji, name, lit = true, pool = true, roped = true, height = H }) {
    const M = g.matrix;
    for (const sx of [-1, 1]) {
      const x = sx * (DOOR_W / 2 + 1.1);
      kit.box('marble', 2.2, DOOR_H, T + 2.4, x, DOOR_H / 2, 0, undefined, M);
      kit.box('wood', 2.9, 2.6, T + 3.0, x, 1.3, 0, undefined, M);
      kit.box('gold', 2.9, 0.9, T + 3.0, x, DOOR_H - 0.45, 0, undefined, M);
      kit.box('lamp', 0.25, DOOR_H, T + 2.6, sx * (DOOR_W / 2 + 0.05), DOOR_H / 2, 0, color, M);
    }
    kit.box('gold', DOOR_W + 4.4, 2.2, T + 2.4, 0, DOOR_H + 1, 0, undefined, M);
    kit.box('wood', DOOR_W + 5.4, 0.8, T + 3.2, 0, DOOR_H + 2.5, 0, undefined, M);
    for (let x = -(DOOR_W / 2 + 1.4); x <= DOOR_W / 2 + 1.41; x += (DOOR_W + 2.8) / 12) {
      for (const sz of [-1, 1]) kit.add('lamp', new THREE.SphereGeometry(0.34, 6, 4).translate(x, DOOR_H + 1, sz * (T / 2 + 1.25)), 0xfff1c8, M);
    }
    // the room's name over it, big and bright, on the hall side; the way back on the room side.
    // (between the portal's pillars, below, on a board flush with their fronts: all of it's there to
    // read, from the side too)
    const px = DOOR_W / 2 + 3.9; // (the pillars' middles)
    const sw = 2 * (px - 1.3) - 1.2;
    const sy = DOOR_H + 3.4 + sw / 8;
    kit.box('wood', sw + 0.8, sw / 4 + 0.4, 2.3, 0, sy, T / 2 + 1.15, undefined, M);
    signs.add(`${emoji} ${name}`, color, sw, M.clone().multiply(at3(0, sy, T / 2 + 2.4)));
    // (over the lintel if there's room for it under the ceiling, on it if there isn't)
    const room = Math.min(DOOR_W + 10, (height - DOOR_H - 3.8) * 4);
    if (room > 15) signs.add('🎰 CASINO FLOOR', '#ffd36b', room, M.clone().multiply(at3(0, DOOR_H + 3.4 + room / 8, -T / 2 - 1.3, Math.PI)));
    else signs.add('🎰 CASINO FLOOR', '#ffd36b', 12.5, M.clone().multiply(at3(0, DOOR_H + 1.4, -T / 2 - 1.75, Math.PI)));
    // on the hall's side it's a proper portal: a second pair of pillars standing out from the wall, a
    // gilded frame round the name, a lamp on each
    for (const sx of [-1, 1]) {
      const x = sx * px;
      kit.box('wood', 3.6, 3.4, 3.4, x, 1.7, T / 2 + 1.7, undefined, M);
      kit.box('marble', 2.6, DOOR_H + 9, 2.4, x, (DOOR_H + 9) / 2, T / 2 + 1.2, undefined, M);
      kit.box('gold', 3.4, 1.2, 3.2, x, DOOR_H + 9, T / 2 + 1.5, undefined, M);
      kit.add('gold', new THREE.CylinderGeometry(0.9, 0.35, 1.2, 12).translate(x, DOOR_H + 10.2, T / 2 + 1.5), undefined, M);
      kit.add('lamp', new THREE.SphereGeometry(1.15, 12, 9).translate(x, DOOR_H + 11.6, T / 2 + 1.5), 0xffe0a8, M);
      kit.add('glow', new THREE.PlaneGeometry(12, 12).translate(x, DOOR_H + 11.6, T / 2 + 0.4), 0xffa850, M);
      kit.box('lamp', 0.3, DOOR_H + 5, 0.3, x, (DOOR_H + 5) / 2 + 3.4, T / 2 + 2.5, color, M);
    }
    // (…and a cornice over the name, from the one pillar's capital to the other's)
    kit.box('wood', 2 * (px - 1.7), 1.3, 2.8, 0, sy + sw / 8 + 0.85, T / 2 + 1.4, undefined, M);
    kit.box('gold', 2 * (px - 1.3), 0.4, 3.2, 0, sy + sw / 8 + 1.7, T / 2 + 1.6, undefined, M);
    // the room's colour spilling out onto the carpet
    let glow = null;
    if (pool) {
      glow = new THREE.Mesh(
        new THREE.CircleGeometry(12, 32),
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false })
      );
      glow.rotation.x = -Math.PI / 2;
      glow.position.set(0, 0.24, 8);
      g.add(glow);
    }
    // (a real light only at the games' archways: every light in the hall costs every surface in it)
    const light = lit ? new THREE.PointLight(color, 140, 34, 1.6) : null;
    if (light) {
      light.position.set(0, DOOR_H * 0.7, 6);
      g.add(light);
    }
    // the rope, while you can't go in (world.js: w.blocked)
    let ropeG = null;
    if (roped) {
      ropeG = new THREE.Group();
      ropeG.add(new THREE.Mesh(rope.brass, mats.gold), new THREE.Mesh(rope.velvet, mats.velvet));
      ropeG.visible = false;
      g.add(ropeG);
    }
    return { pool: glow, light, rope: ropeG, ph: Math.random() * 6 };
  }
  for (const w of wings) {
    const [dx, dz] = w.dir; // into the room
    const px = -dz; // along the wall
    const pz = dx;
    const yaw = Math.atan2(-dx, -dz); // a sign facing the hall (+z of the sign points back at you)
    const g = new THREE.Group();
    g.position.set(w.at[0], FLOOR, w.at[1]);
    g.rotation.y = yaw;
    g.updateMatrix();
    scene.add(g);
    if (w.secret) secrets[w.id] = secretPanel(g, w, mats);
    else {
      archs.push({ w, ...archway(g, { color: w.color, emoji: w.emoji, name: w.name, lit: w.lit !== false, height: w.height }) });
      // pillars are solid (the pair standing out into the hall too)
      for (const sx of [-1, 1]) {
        const u = sx * (DOOR_W / 2 + 3.9);
        colliders.push({ rect: [w.at[0] + px * u - dx * 2.6, w.at[1] + pz * u - dz * 2.6, 1.8, 1.8, 0.2] });
        colliders.push({ rect: [w.at[0] + px * sx * (DOOR_W / 2 + 1.1), w.at[1] + pz * sx * (DOOR_W / 2 + 1.1), dx ? (T + 2.4) / 2 : 1.1, dx ? 1.1 : (T + 2.4) / 2, 0.01] });
      }
    }

    // the room's walls: round its box, its entrance side open where the archway is (that side's the
    // hall's own wall: the room only puts its facing on it)
    const b = w.box;
    const h = w.height ?? 46;
    const theme = THEME_OF[w.id] ?? 'plain';
    const cove = COVE[theme] ? w.color : null;
    const ent = w.out === 'n' ? b.max.z : w.out === 's' ? b.min.z : w.out === 'e' ? b.min.x : b.max.x;
    const far = w.out === 'n' ? b.min.z : w.out === 's' ? b.max.z : w.out === 'e' ? b.max.x : b.min.x;
    const cx = (b.min.x + b.max.x) / 2;
    const cz = (b.min.z + b.max.z) / 2;
    const wide = dz ? b.max.x - b.min.x : b.max.z - b.min.z; // across the room
    const mid = dz ? cx : cz;
    // what stands against the far wall (keeps the pilasters and lights clear of it)
    const props = theme === 'casino' ? 'credenza' : theme === 'saloon' ? 'backbar' : null;
    const keepFar = props || w.secret ? [[mid - 22, mid + 22]] : []; // (or the gun's name: secret3d.js)
    const run = (ax, az, bx, bz, n, opts = {}) => colliders.push(...wallRun(kit, { ax, az, bx, bz, floor: FLOOR, h, n, theme, cove, door: DOOR_H, ...opts }));
    const gap = [[dz ? w.at[0] : w.at[1], w.door ?? DOOR_W]];
    if (dz) {
      run(b.min.x, ent, b.max.x, ent, [0, dz], { gaps: gap, skin: !w.inHall });
      run(b.min.x, far, b.max.x, far, [0, -dz], { keep: keepFar });
      run(b.min.x, b.min.z, b.min.x, b.max.z, [1, 0]);
      run(b.max.x, b.min.z, b.max.x, b.max.z, [-1, 0]);
    } else {
      run(ent, b.min.z, ent, b.max.z, [dx, 0], { gaps: gap, skin: !w.inHall });
      run(far, b.min.z, far, b.max.z, [-dx, 0], { keep: keepFar });
      run(b.min.x, b.min.z, b.max.x, b.min.z, [0, 1]);
      run(b.min.x, b.max.z, b.max.x, b.max.z, [0, -1]);
    }
    floorAndCeiling(kit, { x0: b.min.x, z0: b.min.z, x1: b.max.x, z1: b.max.z, floor: FLOOR, h, theme, ceiling: w.ceiling !== false });
    // a room built in the hall: its walls are dressed on the hall's side too (bar any standing on the
    // hall's own wall), run on past the corners so they meet
    if (w.inHall) {
      const e = T / 2 + 0.3;
      const onHall = (x, z) => Math.abs(x - HALL.x0) < 3 || Math.abs(x - HALL.x1) < 3 || Math.abs(z - HALL.z0) < 3 || Math.abs(z - HALL.z1) < 3;
      const out = (ax, az, bx, bz, n, opts = {}) => {
        if (ax === bx ? onHall(ax, 1e9) : onHall(1e9, az)) return;
        const [a0, a1] = ax === bx ? [[ax, az - e], [bx, bz + e]] : [[ax - e, az], [bx + e, bz]];
        wallRun(kit, { ax: a0[0], az: a0[1], bx: a1[0], bz: a1[1], floor: FLOOR, h, n, theme: 'plain', door: DOOR_H, skin: true, ...opts });
      };
      out(b.min.x, b.min.z, b.max.x, b.min.z, [0, -1], b.min.z === ent ? { gaps: gap } : {});
      out(b.min.x, b.max.z, b.max.x, b.max.z, [0, 1], b.max.z === ent ? { gaps: gap } : {});
      out(b.min.x, b.min.z, b.min.x, b.max.z, [-1, 0], b.min.x === ent ? { gaps: gap } : {});
      out(b.max.x, b.min.z, b.max.x, b.max.z, [1, 0], b.max.x === ent ? { gaps: gap } : {});
    }

    // the far wall's furniture, in a frame standing on its face looking back at the archway
    if (props) {
      const fx = -dx;
      const fz = -dz;
      const Mf = frame(dz ? cx : far + fx * (T / 2), FLOOR, dz ? far + fz * (T / 2) : cz, fx, fz);
      const label = theme === 'saloon' ? ['🤠 SALOON', w.color] : [`${w.emoji} ${w.name}`, w.color];
      if (props === 'credenza') {
        // 🃏 the salon: a sideboard with two lamps under the room's sign, palms in the far corners
        credenza(kit, Mf, 30);
        colliders.push(rectIn(Mf, -15.5, 0, 15.5, 3.2));
        signs.add(...label, 26, Mf.clone().multiply(at3(0, 21, 0.3)));
        for (const sx of [-1, 1]) {
          const p = at(Mf, sx * (wide / 2 - 6), 6);
          palm(kit, p.x, FLOOR, p.z, 1, sx + 7);
          colliders.push({ circle: [p.x, p.z, 2.8] });
        }
      } else {
        // 🐂 the saloon: a back bar of whisky the length of the far wall
        backBar(kit, Mf, 40, { glow: 0x7a3a08 });
        colliders.push(rectIn(Mf, -20.6, 0, 20.6, 3.2));
        signs.add(...label, 26, Mf.clone().multiply(at3(0, 30, 0.3)));
      }
    }
    // what's in it whatever's going on (the kitchen's fitted out, the garage has cars in it)
    fitOut(w);
    // (no light of its own in here: the room's own scene brings its lights, and every light in
    // the hall's scene is paid for by every surface of the hall)
  }

  // ---------- 🍾 the VIP lounge, walled off in the south-west corner ----------
  // Its north and east walls stand on the carpet: red velvet, gold and sconces inside, the hall's
  // own panelling outside; velvet over the hall's walls behind it. One archway out onto the floor,
  // a red carpet and a rope line in front. Inside: a deep oxblood floor, its own bar, two
  // booths with mirrors over them, palms, a pink neon line under the cornice. (The booth you're shown
  // to, the dance floor and the disco ball are vip.js's.) All of it the hall's own finishes: not
  // one draw more.
  {
    const { x0, x1, z0, z1, door, bar, booths } = VIP_ROOM;
    const pink = 0xff3da0;
    const e = T / 2 + 0.3;
    const run = (o) => wallRun(kit, { floor: FLOOR, h: H, door: DOOR_H, ...o });
    colliders.push(...run({ ax: x0, az: z0, bx: x1, bz: z0, n: [0, 1], theme: 'vip', cove: pink }));
    colliders.push(...run({ ax: x1, az: z0, bx: x1, bz: z1, n: [-1, 0], theme: 'vip', cove: pink, gaps: [[door[1], DOOR_W]] }));
    run({ ax: x0, az: z0, bx: x1 + e, bz: z0, n: [0, -1], theme: 'casino', skin: true, cove: 0xff9a3c });
    run({ ax: x1, az: z0 - e, bx: x1, bz: z1, n: [1, 0], theme: 'casino', skin: true, cove: 0xff9a3c, gaps: [[door[1], DOOR_W]], keep: [[z1 - 8, z1]] });
    run({ ax: x0, az: z0, bx: x0, bz: z1, n: [1, 0], theme: 'vip', skin: true, cove: pink, keep: booths.map((z) => [z - 7, z + 7]) });
    run({ ax: x0, az: z1, bx: x1, bz: z1, n: [0, -1], theme: 'vip', skin: true, cove: pink, keep: [[bar.x0 - 2, bar.x1 + 2]] });
    // the floor: deep oxblood, the walls' buttoned leather laid flat (the same batch: not one draw
    // more). Matte, with the room's sheen turned down, so it stays dark from the sofa: polished
    // marble mirrored the ceiling into a white sheet, and shinier leather washed out dusty pink
    kit.add('leather', new THREE.PlaneGeometry(x1 - x0 - 2, z1 - z0 - 2).rotateX(-Math.PI / 2).translate((x0 + x1) / 2, FLOOR + 0.02, (z0 + z1) / 2));
    // the archway (its own neon's on the sign: no pool of light, no rope, it's always open to you)
    const g = new THREE.Group();
    g.position.set(x1, FLOOR, door[1]);
    g.rotation.y = Math.PI / 2; // (its +z out into the hall)
    g.updateMatrix();
    scene.add(g);
    archway(g, { color: '#ff3da0', emoji: '🍾', name: 'VIP LOUNGE', lit: false, pool: false, roped: false });
    for (const s of [-1, 1]) {
      colliders.push({ rect: [x1, door[1] + s * (DOOR_W / 2 + 1.1), (T + 2.4) / 2, 1.1, 0.01] });
      colliders.push({ rect: [x1 + 2.6, door[1] + s * (DOOR_W / 2 + 3.9), 1.8, 1.8, 0.2] });
    }
    // the red carpet, out through the archway, and the rope line either side of it
    kit.add('velvet', new THREE.PlaneGeometry(22, DOOR_W - 4).rotateX(-Math.PI / 2).translate(x1 + 3, FLOOR + 0.12, door[1]));
    for (const [[ax, az], [bx, bz]] of VIP_ROPES) ropeLine(kit, ax, az, bx, bz, FLOOR);
    // the lounge's bar against the back wall (they bring it to you: no stools)
    const cx = (bar.x0 + bar.x1) / 2;
    const face = VIP_SERVICE.face;
    backBar(kit, frame(cx, FLOOR, face, 0, -1), bar.x1 - bar.x0, { glow: 0x8a1450 });
    barCounter(kit, frame(cx, FLOOR, face - 10, 0, -1), bar.x1 - bar.x0 - 4);
    // (the lounge's one neon: just over the back bar's crown, so from the sofa it's all in view, over
    // the dancers' heads, even with the room swaying a bit)
    signs.add('🍾 BOTTLE SERVICE', '#ff3da0', 20, at3(cx, FLOOR + 29, face - 0.35, Math.PI));
    // two booths along the west wall: a velvet seat and its tall back, piped in gold, a mirror over
    // it, a marble table with a candle and a bottle on ice
    const bx = x0 + T / 2 + 0.3; // (the velvet's face)
    for (const z of booths) {
      kit.box('velvet', 5.2, 3.4, 12, bx + 2.6, FLOOR + 1.7, z);
      kit.box('velvet', 1.4, 9.6, 12.4, bx + 0.7, FLOOR + 4.8, z);
      kit.box('gold', 1.6, 0.3, 12.6, bx + 0.8, FLOOR + 9.75, z);
      for (const s of [-1, 1]) kit.box('velvet', 5.4, 5.2, 0.9, bx + 2.7, FLOOR + 2.6, z + s * 6.2);
      kit.box('gold', 0.3, 9, 11, bx + 0.15, FLOOR + 16, z);
      kit.box('mirror', 0.1, 8, 10, bx + 0.35, FLOOR + 16, z);
      kit.add('glow', new THREE.PlaneGeometry(16, 14).rotateY(Math.PI / 2).translate(bx + 0.5, FLOOR + 16, z), pink);
      const tx = x0 + 11;
      kit.add('gold', new THREE.CylinderGeometry(1.2, 1.4, 0.3, 18).translate(tx, FLOOR + 0.15, z));
      kit.add('gold', new THREE.CylinderGeometry(0.25, 0.25, 4.6, 8).translate(tx, FLOOR + 2.5, z));
      kit.add('marble', new THREE.CylinderGeometry(1.8, 1.8, 0.35, 24).translate(tx, FLOOR + 4.9, z));
      kit.add('lamp', new THREE.CylinderGeometry(0.3, 0.38, 0.8, 10).translate(tx + 0.6, FLOOR + 5.45, z - 0.6), 0xffc070);
      kit.add('mirror', new THREE.CylinderGeometry(0.55, 0.45, 1, 16).translate(tx - 0.4, FLOOR + 5.6, z + 0.5)); // the ice bucket
      kit.instance('bottle', tx - 0.4, FLOOR + 5.3, z + 0.5, { color: 0x1f4d2c });
    }
    // a soft pink wash on the floor round the dance floor (painted on, not a light; low, so it tints)
    const mx = VIP.x + Math.sin((VIP.face * Math.PI) / 180) * VIP.ahead;
    const mz = VIP.z + Math.cos((VIP.face * Math.PI) / 180) * VIP.ahead;
    kit.add('glow', new THREE.PlaneGeometry(40, 40).rotateX(-Math.PI / 2).translate(mx, FLOOR + 0.05, mz), 0x5a1040);
  }

  // ---------- 🍽️ 🅿️ the rooms that are only somewhere things happen to you, fitted out ----------
  // Between times they're real rooms, not boxes behind a door: the kitchen has its counters and its
  // range, the garage its cars. Built in the room's own units through its placement (w.M), into the
  // hall's own kit. (Whatever happens there brings its own scene: the sink, the cab.)
  function fitOut(w) {
    const M = w.M;
    if (w.id === 'kitchen') {
      // (the bench, the range, the fridge, the mop: galley3d.js)
      galley(kit, M);
      colliders.push(...roomColliders(w, GALLEY_COLLIDERS));
    } else if (w.id === 'parking') {
      // (metres: the cars nobody's moved, the pillars, the lines, the tubes: parking3d.js garage())
      const { paint, lamp, concrete } = garage();
      for (const geo of concrete) kit.add('concrete', geo, null, M);
      for (const [geo, hex] of paint) kit.add('paint', geo, hex, M);
      for (const [geo, hex] of lamp) kit.add('lamp', geo, hex, M);
      signs.add('🅿️ LEVEL P2 · YOU ARE HERE', '#3f8cff', 2.7, M.clone().multiply(at3(3.3, 2.5, -9.85)));
      colliders.push(...roomColliders(w, GARAGE_COLLIDERS));
    }
  }

  castKit(kit.parts); // (what of it stands on the floor, for the light over it: shadows3d.js)
  castMany('stool', stools.map(([x, z, k, yaw]) => ({ x, z, yaw, k })));
  const built = kit.build(scene, mats);
  const board = signs.build(scene);
  catchKit(built, mats, [baize]);
  // 🪞 what you see of it upside down in the fountain (reflect3d.js): the building and everything that
  // shines. Not what lies flat on the floor, nor the small stuff and the halos nobody'd miss
  const dull = new Set(['carpet', 'velvet', 'leather', 'planks', 'iron', 'trunk', 'barrel', 'concrete', 'steel', 'tile', 'quarry', 'hungceil', 'paint', 'bottle', 'slab', 'glow', 'drop'].flatMap((k) => (k in mats ? [mats[k]] : [])));
  reflects([...built.filter((m) => !dull.has(m.material)), board, ...vaults]);
  bringLater(inTheAir(), airIn); // (a moment after you've walked in: nobody waits behind the curtain for it)
  // 💡🪑 the chandeliers and the stools: the real ones (furniture3d.js), every one of a kind in one
  // draw or two (crowd3d.js: the far ones a good deal simpler); or, if they never come, our own
  // painted ones, built of the hall's own materials
  const lights = [...CHANDELIERS, [BIG.x, BIG.z, BIG.k, BIG.top]];
  furnish(
    scene,
    (props) => [
      ...furnitureHerd('chandelier', props.chandelier, lights.map(([x, z, k, top], i) => ({ x, y: top, z, yaw: i * 0.7, k })), { near: 110, cell: 0.7, r: 12, up: -9 }),
      ...furnitureHerd('stool', props.stool, stools.map(([x, z, k, yaw]) => ({ x, y: FLOOR, z, yaw, k })), { near: 45, cell: 0.8, r: 6, up: 4 }),
    ],
    () => {
      const own = new Kit();
      for (const [x, z, k, top] of lights) chandelier(own, x, top, z, k);
      for (const [x, z, k] of stools) stool(own, x, FLOOR, z, k);
      return own.build(new THREE.Group(), mats);
    }
  );
  // 🔦🌫️ the light you can see in the air (shafts3d.js): two draws, the whole hall's
  function inTheAir() {
    const { x: cx, z: cz, r: R } = ROTUNDA;
    const list = [];
    // down through the dome's windows, the way the shadows fall: in over the pit, gone well over its tables
    // (paler than the dome and clear at the sides: all that gold behind them swallows anything less)
    for (const [deg, r1, k] of [[12, 5, 0.155], [36, 6.5, 0.19], [57, 8, 0.22], [80, 6.5, 0.19], [103, 5, 0.155]]) {
      const a = (deg * Math.PI) / 180;
      const [x, z] = [cx + Math.cos(a) * (R - 2), cz + Math.sin(a) * (R - 2)];
      const down = 80;
      list.push({ from: [x, 88, z], to: [x - 0.3 * down, 88 - down, z - 0.46 * down], r0: 3.4, r1, color: 0xffdcaa, k, fade: 0.5, edge: 0.75 });
    }
    // …and through its eye, round the big chandelier
    list.push({ from: [cx, 126, cz], to: [cx, 24, cz], r0: 8.5, r1: 15, color: 0xffcf90, k: 0.08, fade: 0.6 });
    // a cone under every chandelier, out before it reaches anybody's cards
    // (the island bar's stops at its canopy)
    for (const [x, z, k, top] of CHANDELIERS) list.push({ from: [x, top - 9.5 * k, z], to: [x, FLOOR + (z === BAR.z ? 31 : 9), z], r0: 4.2 * k, r1: top > HALL.top ? 15 : 9, color: 0xffc27a, k: top > HALL.top ? 0.1 : 0.09, fade: 0.6, edge: 0.3 });
    // 🎹 the stage: her, him at the piano, and the bass
    const front = HALL.z1 - 1 - STAGE.d;
    for (const [from, to, r1, c, k] of [[-14, -2, 4.6, 0xc88aff, 0.075], [16, 9, 5.4, 0xffb060, 0.055], [-24, -16, 4.6, 0xff5ab0, 0.055]])
      list.push({ from: [STAGE.x + from, HALL.top - 1.5, front - 12], to: [STAGE.x + to, FLOOR + STAGE.h, front + (r1 > 5 ? 8 : 4)], r0: 0.6, r1, color: c, k, fade: 0.35 });
    // 🍾 the lounge: three over the dance floor
    const [dx, dz] = [VIP.x, VIP.z + VIP.ahead]; // (it faces +z)
    for (const [o, c] of [[-9, 0xff3da0], [0, 0xffb070], [9, 0x9a5aff]]) list.push({ from: [dx + o * 1.5, HALL.top - 1.5, dz + 5], to: [dx + o * 0.35, FLOOR, dz], r0: 0.5, r1: 4.2, color: c, k: 0.05, fade: 0.45 });
    // 🚗🐐 …and what's there to be looked at
    for (const s of [-1, 1]) list.push({ from: [PRIZE.x + s * 20, HALL.top - 1.5, PRIZE.z + 14], to: [PRIZE.x + s * 3, FLOOR + 2, PRIZE.z], r0: 0.7, r1: 8, color: 0xffe2c0, k: 0.05, fade: 0.4 });
    list.push({ from: [STATUE.x + 12, HALL.top - 1.5, STATUE.z + 15], to: [STATUE.x, FLOOR + 8, STATUE.z], r0: 0.6, r1: 6, color: 0xffd080, k: 0.055, fade: 0.35 });
    // low over the carpet where they drink: by the bar as it comes, violet by the stage, rose in the lounge
    // (by the bar in clear banks, with clean carpet in between: any more of it, or any warmer, and a red
    // carpet's a pink one. The other two have a coloured light on them and may spread out)
    const banks = [
      { x: (BAR.x0 + BAR.x1) / 2, z: BAR.z + 8, w: 96, d: 50, color: 0xffebf2, k: 0.13, torn: [0.5, 0.78] },
      { x: STAGE.x, z: 134, w: 62, d: 28, color: 0x7b31ff, k: 0.32 },
      { x: (VIP_ROOM.x0 + VIP_ROOM.x1) / 2, z: (VIP_ROOM.z0 + VIP_ROOM.z1) / 2, w: 29, d: 27, color: 0xff0f6d, k: 0.29 },
    ];
    return [beams(list, { haze: [170, 560], late: true }), smoke(banks, FLOOR, { late: true })];
  }
  const walkers = buildWalkers(scene, { you: () => world().fp.pos, clear: (x, z) => clearAt(x, z) });

  // ---------- 🎲 🛋️ 🎹 🚗 the rest of the floor: craps, the lounge, the car, the goat ----------
  function fitFloor() {
    // 🎲 the craps tables: a long mahogany tub with green baize in the bottom, a padded rail
    const { w: cw, d: cd } = CRAPS;
    const tops = [];
    for (const [x, z] of CRAPS.at) {
      const B = (key, w, h, d, px, y, pz, c) => kit.box(key, w, h, d, x + px, FLOOR + y, z + pz, c);
      B('iron', cw - 5, 0.9, cd - 4, 0, 0.45, 0);
      B('wood', cw - 3.4, 6, cd - 3, 0, 3.6, 0);
      B('gold', cw - 3, 0.3, cd - 2.6, 0, 6.4, 0);
      B('wood', cw, 1, cd, 0, 7.1, 0);
      for (const s of [-1, 1]) {
        B('wood', cw, 3, 0.8, 0, 8.6, s * (cd / 2 - 0.4));
        B('wood', 0.8, 3, cd - 1.6, s * (cw / 2 - 0.4), 8.6, 0);
        B('leather', cw + 0.8, 0.9, 1.7, 0, 10.3, s * (cd / 2 - 0.35));
        B('leather', 1.7, 0.9, cd, s * (cw / 2 - 0.35), 10.3, 0);
        // (everybody's chips along the rail)
        for (let i = 0; i < 9; i++) kit.add('paint', new THREE.CylinderGeometry(0.42, 0.42, 1.3, 10).rotateZ(Math.PI / 2).translate(x - 10 + i * 2.3, FLOOR + 11, z + s * (cd / 2 - 0.35)), CHIP[(i * 3 + (s > 0 ? 1 : 0)) % CHIP.length]);
      }
      tops.push(new THREE.PlaneGeometry(cw - 1.6, cd - 1.6).rotateX(-Math.PI / 2).translate(x, FLOOR + 7.66, z));
      kit.add('glow', new THREE.PlaneGeometry(cw, cd).rotateX(-Math.PI / 2).translate(x, FLOOR + 7.8, z), 0x6a4420);
      for (const [px, pz] of [[-6.2, 1.4], [-5.1, 1.0]]) B('lamp', 0.75, 0.75, 0.75, px, 8.05, pz, 0xe02030); // (six and a one)
      for (const [px, pz, n, c] of [[3, -2, 4, 0], [4.4, 1.8, 7, 1], [-3, -2.4, 3, 3], [8, 0.4, 5, 2]]) kit.add('paint', new THREE.CylinderGeometry(0.45, 0.45, n * 0.14, 12).translate(x + px, FLOOR + 7.68 + n * 0.07, z + pz), CHIP[c]);
    }
    baize = new THREE.Mesh(mergeGeometries(tops), bumpy(new THREE.MeshStandardMaterial({ map: crapsFelt(), roughness: 0.95 }), 'carpet', [6, 3], 0.22));
    tops.forEach((g) => g.dispose());
    baize.matrixAutoUpdate = false;
    scene.add(baize);
    signs.add('🎲 CRAPS', '#ff5a3c', 18, at3(0, FLOOR + 33, CRAPS.at[0][1] - 24), true);
    hangers(kit, 0, FLOOR + 35.2, CRAPS.at[0][1] - 24, 1, 0, 7, ATRIUM.top);

    // 🛋️ the sofas: buttoned velvet on brass feet, a low marble table with a candle in front
    for (const [x, z, yaw] of SOFAS) {
      const M = at3(x, FLOOR, z, yaw);
      const B = (key, w, h, d, px, y, pz, c) => kit.box(key, w, h, d, px, y, pz, c, M);
      const [w, d] = [SOFA.w, SOFA.d];
      B('velvet', w - 2, 1.9, d - 0.8, 0, 2.2, 0.2);
      for (const o of [-1, 0, 1]) B('velvet', (w - 2.6) / 3, 1.1, d - 1.6, (o * (w - 2.2)) / 3, 3.5, 0.6);
      B('velvet', w - 1, 5.6, 1.5, 0, 4.4, -d / 2 + 0.8);
      B('gold', w - 0.6, 0.2, 1.7, 0, 7.3, -d / 2 + 0.8);
      for (const s of [-1, 1]) {
        B('velvet', 1.5, 4.2, d, s * (w / 2 - 0.8), 3.3, 0);
        for (const f of [-1, 1]) B('gold', 0.5, 1.3, 0.5, s * (w / 2 - 1), 0.65, f * (d / 2 - 0.7));
      }
      const t = SOFA.table;
      kit.add('gold', new THREE.CylinderGeometry(1, 1.2, 0.3, 18).translate(0, 0.15, t), undefined, M);
      kit.add('gold', new THREE.CylinderGeometry(0.22, 0.22, 3.4, 8).translate(0, 1.9, t), undefined, M);
      kit.add('marble', new THREE.CylinderGeometry(2, 2, 0.35, 28).translate(0, 3.7, t), undefined, M);
      kit.add('lamp', new THREE.CylinderGeometry(0.3, 0.38, 0.8, 10).translate(0.5, 4.25, t), 0xffc070, M);
      kit.instance('bottle', -0.6, 3.88, t + 0.4, { color: 0x1f4d2c, m: M });
    }

    // 🎹 the stage: a boarded platform edged in light, a velvet curtain behind, a grand piano
    {
      const face = HALL.z1 - 1;
      const { x, w, d, h } = STAGE;
      const cz = face - d / 2;
      kit.box('planks', w, h, d, x, FLOOR + h / 2, cz);
      kit.box('gold', w + 0.4, 0.3, d + 0.2, x, FLOOR + h - 0.1, cz - 0.1);
      kit.box('lamp', w - 1, 0.22, 0.3, x, FLOOR + h - 0.7, face - d - 0.15, 0xffb050);
      // (the curtain: a pleat every unit and a half)
      for (let u = -w / 2 + 1; u < w / 2 - 0.5; u += 1.5) kit.add('velvet', new THREE.CylinderGeometry(0.95, 1.05, 31, 7).translate(x + u, FLOOR + h + 15.5, face - 1.1));
      kit.box('velvet', w + 1, 5, 2.6, x, FLOOR + h + 33, face - 1.5);
      kit.box('gold', w + 1.4, 0.5, 3, x, FLOOR + h + 30.4, face - 1.5);
      signs.add('🎹 LIVE TONIGHT', '#c88aff', 26, at3(x, FLOOR + 41, face - 3.1, Math.PI));
      const P = at3(x + 12, FLOOR + h, cz + 0.5, 0);
      const s = new THREE.Shape();
      s.moveTo(-6, -4.5);
      s.lineTo(-6, 4.5);
      s.bezierCurveTo(0, 5, 1, 0.6, 5, 0.4);
      s.bezierCurveTo(8, 0.2, 8, -4.5, 4.5, -4.5);
      s.closePath();
      const slab = (y, t, k = 1) => new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false, curveSegments: 10 }).scale(k, k, 1).rotateX(-Math.PI / 2).translate(0, y, 0);
      kit.add('lacquer', slab(6, 2.4), undefined, P);
      kit.add('gold', slab(8.4, 0.12, 0.97), undefined, P);
      kit.add('lacquer', slab(0, 0.3).rotateX(-0.6).translate(0, 9.6, 1.4), undefined, P); // the lid, up
      for (const [px, pz] of [[-5, -3.6], [-5, 3.6], [5, 2.6]]) kit.add('lacquer', new THREE.CylinderGeometry(0.4, 0.26, 6, 8).translate(px, 3, pz), undefined, P);
      kit.box('lacquer', 2.2, 0.8, 9, -7, 6.8, 0, undefined, P);
      kit.box('lamp', 1.5, 0.14, 8, -7.1, 7.27, 0, 0xfaf6ea, P);
      for (let i = 0; i < 18; i++) if (i % 7 !== 2 && i % 7 !== 6) kit.box('iron', 0.9, 0.2, 0.24, -6.8, 7.4, -3.8 + i * 0.44, undefined, P);
      kit.box('leather', 3, 0.8, 5, -10.6, 4.6, 0, undefined, P);
      for (const pz of [-2, 2]) kit.box('lacquer', 0.4, 4.3, 0.4, -10.6, 2.1, pz, undefined, P);
      // her microphone, the bass, a speaker at each end
      const mx = x - 2;
      const mz = face - d + 2;
      kit.add('iron', new THREE.CylinderGeometry(0.9, 1, 0.2, 14).translate(mx, FLOOR + h + 0.1, mz));
      kit.add('gold', new THREE.CylinderGeometry(0.09, 0.09, 11.6, 6).translate(mx, FLOOR + h + 5.9, mz));
      kit.add('iron', new THREE.SphereGeometry(0.36, 10, 8).translate(mx, FLOOR + h + 11.8, mz));
      const bass = at3(x - 16, FLOOR + h, face - 11.4, 0.2);
      for (const [r, y, ky] of [[2.1, 3, 1.1], [1.65, 6.2, 1.1]]) kit.add('wood', new THREE.SphereGeometry(r, 14, 10).scale(1, ky, 0.42).translate(0, y, 0), undefined, bass);
      kit.box('wood', 0.45, 8, 0.4, 0, 11, 0, undefined, bass);
      for (const e of [-1, 1]) {
        kit.box('iron', 4, 9, 3.4, x + e * (w / 2 - 3), FLOOR + h + 4.5, face - d + 2.6);
        for (const y of [2.6, 6.4]) kit.add('lacquer', new THREE.CylinderGeometry(1.4, 1.4, 0.2, 18).rotateX(Math.PI / 2).translate(x + e * (w / 2 - 3), FLOOR + h + y, face - d + 0.86));
      }
      // (a pool of light on whoever's singing)
      kit.add('glow', new THREE.PlaneGeometry(24, 18).rotateX(-Math.PI / 2).translate(mx, FLOOR + h + 0.15, mz + 3), 0xc070ff);
    }

    // 🧳 the bell desk: a panelled counter, a brass bell on it
    {
      const [x, z, w] = BELL_DESK;
      kit.box('panel', w, 9, 3.6, x, FLOOR + 4.5, z);
      kit.box('wood', w + 0.6, 0.9, 4.2, x, FLOOR + 0.45, z);
      kit.box('marble', w + 1, 0.5, 4.8, x, FLOOR + 9.3, z);
      kit.add('gold', new THREE.SphereGeometry(0.8, 14, 7, 0, Math.PI * 2, 0, Math.PI / 2).translate(x + 3.6, FLOOR + 9.6, z + 0.6));
      kit.add('lamp', new THREE.CylinderGeometry(0.7, 1.2, 1.7, 14).translate(x - 4.6, FLOOR + 13, z), 0xffe0b0);
      kit.add('gold', new THREE.CylinderGeometry(0.25, 0.6, 2.6, 10).translate(x - 4.6, FLOOR + 10.9, z));
      signs.add('🧳 CONCIERGE', '#ffc233', 14, at3(x, FLOOR + 26, HALL.z0 + 1.6));
    }

    // 🐐 the golden goat, up on his hind legs on a marble drum, top hat and all
    {
      const { x, z, r } = STATUE;
      const D = (key, r0, r1, y0, y1, c) => kit.add(key, new THREE.CylinderGeometry(r1, r0, y1 - y0, 32).translate(x, FLOOR + (y0 + y1) / 2, z), c);
      D('wood', r, r, 0, 1.4);
      D('marble', r - 1, r - 1.4, 1.4, 6.4);
      D('gold', r - 1, r - 0.9, 6.4, 7);
      kit.add('lamp', new THREE.TorusGeometry(r - 0.8, 0.18, 6, 40).rotateX(Math.PI / 2).translate(x, FLOOR + 1.7, z), 0xffc070);
      const M = at3(x, FLOOR + 7, z, 0.35); // (facing the doors' avenue, more or less)
      goat(kit, M);
      kit.add('glow', new THREE.PlaneGeometry(30, 30).rotateX(-Math.PI / 2).translate(x, FLOOR + 0.3, z), 0x8a5420);
    }

    // 🚗 WIN THIS CAR: its turntable, the ropes round it, the promise over it (the car's below: it turns)
    {
      const { x, z, r } = PRIZE;
      kit.add('lacquer', new THREE.CylinderGeometry(r - 1.4, r - 1.2, 1.6, 48).translate(x, FLOOR + 0.8, z));
      for (const [y, c] of [[1.5, 0xff3da0], [0.4, 0x4dc9ff]]) kit.add('lamp', new THREE.TorusGeometry(r - 1.25, 0.2, 6, 56).rotateX(Math.PI / 2).translate(x, FLOOR + y, z), c);
      signs.add('🚗 WIN THIS CAR', '#ff3da0', 22, at3(x, FLOOR + 32, z), true);
      hangers(kit, x, FLOOR + 34.7, z, 1, 0, 8);
      kit.add('glow', new THREE.PlaneGeometry(44, 44).rotateX(-Math.PI / 2).translate(x, FLOOR + 0.3, z), 0x8a3a6a);
    }
  }
  const prize = new THREE.Group();
  {
    // (the garage's own car, resprayed and waxed; it's a small one)
    const own = new Kit();
    const M = new THREE.Matrix4().makeScale(8, 8, 8);
    for (const [geo, hex] of car(0, 0, 0xd8101e)) own.add('paint', geo, hex, M);
    for (const s of [-1, 1]) own.box('lamp', 0.3, 1, 2.4, -2.12 * 8, 0.66 * 8, s * 0.62 * 8, 0xfff4d8);
    own.build(prize, { paint: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.16, metalness: 0.35, envMapIntensity: 1.5 }), lamp: mats.lamp });
    prize.children[0].castShadow = true; // (it turns: it's in the shadows that are drawn as you go)
    prize.position.set(PRIZE.x, FLOOR + 1.6, PRIZE.z);
    scene.add(prize);
  }

  // how far a spot on the floor is from anything standing on it (for the ones walking about: a rough
  // look round, off a list of what's near)
  const cells = new Map();
  const CELL = 16;
  let filed = 0;
  function clearAt(x, z) {
    const all = world().fp.colliders;
    if (filed !== all.length) {
      filed = all.length;
      cells.clear();
      for (const c of all) {
        const [cx, cz, hw, hd] = c.circle ? [c.circle[0], c.circle[1], c.circle[2], c.circle[2]] : c.rect;
        for (let i = Math.floor((cx - hw - 3) / CELL); i <= Math.floor((cx + hw + 3) / CELL); i++)
          for (let j = Math.floor((cz - hd - 3) / CELL); j <= Math.floor((cz + hd + 3) / CELL); j++) {
            const k = i * 1000 + j;
            cells.has(k) ? cells.get(k).push(c) : cells.set(k, [c]);
          }
      }
    }
    let best = 3;
    for (const c of cells.get(Math.floor(x / CELL) * 1000 + Math.floor(z / CELL)) ?? []) {
      const d = c.circle
        ? Math.hypot(x - c.circle[0], z - c.circle[1]) - c.circle[2]
        : Math.hypot(Math.max(Math.abs(x - c.rect[0]) - c.rect[2], 0), Math.max(Math.abs(z - c.rect[1]) - c.rect[3], 0));
      if (d < best) best = d;
    }
    return best;
  }

  // 🃏 the lights go down for a level up (powerups3d.js): the pit's punters near you leave their cards alone
  // (the rest of them's stone: only that arm moves), and up it goes for the card you take. Something to
  // cheer about, and they all throw their hands up
  let cheer = 0, hurrah = 0; // seconds of it left, and how far up they are (0 … 1)
  on('levelshow', ({ phase, secs }) => {
    if (phase === 'cheer') cheer = secs;
    else if (phase === 'over') for (const p of playing) carryOn(p.eyes);
    else for (const p of nearest(playing, world().fp.pos, phase === 'dim' ? 99 : 3)) phase === 'dim' ? notice(p.eyes, secs) : applaud(p.eyes, secs);
  });

  let was = 0;
  return {
    colliders,
    secrets,
    walkers,
    fountain, // ⛲ (startFountain(): main.js)
    /** who's drawn right now, and at what cost (for poking at from the console) */
    headcount,
    update(t) {
      const dt = Math.min(0.1, Math.max(0, t - was));
      was = t;
      const room = here();
      strip.update(t, !room || room.out === 's', world().fp.pos);
      if (!room || room.arch.distanceToPoint(world().fp.pos) < 60) {
        walkers.update(dt);
        prize.rotation.y = t * 0.16;
      }
      for (const a of archs) {
        const k = 0.85 + 0.15 * Math.sin(t * 2.2 + a.ph);
        a.pool.material.opacity = 0.16 + 0.08 * k;
        if (a.light) a.light.intensity = 120 + 40 * k;
        a.rope.visible = !!a.w.blocked;
      }
      meter.tick(t);
      // the punters: a tap on the felt for a card now and then, otherwise a hand by their chips
      cheer = Math.max(0, cheer - dt);
      hurrah += ((cheer > 0 ? 1 : 0) - hurrah) * (1 - Math.exp(-dt * 7));
      for (const p of playing) {
        const eyes = watching(p.eyes, dt);
        const up = Math.max(hurrah, p.eyes.clap * 0.6);
        const tap = Math.max(0, Math.sin(t * p.rate + p.ph)) ** 12 * (1 - eyes);
        const x = p.base + 0.25 - tap * 0.55 + Math.sin(t * 9 + p.ph) * tap * 0.12;
        p.arm.rotation.x = up < 0.004 ? x : x + (-2.15 + Math.sin(t * 10 + p.ph) * 0.28 - x) * up;
      }
    },
  };
}
