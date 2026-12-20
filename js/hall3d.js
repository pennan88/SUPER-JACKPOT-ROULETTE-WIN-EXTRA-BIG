// 🏛️ The building and its floor: the roulette hall's walls and ceiling, an open archway into every
// room off it (a neon sign over each, both ways), the rooms' own walls round them, and everything
// standing on the carpet. No portals: the archway is a hole in the wall, and the room is on the
// other side of it (see world.js).
//
// Dressed like the real thing (decor3d.js) and laid out like one (floorplan.js): mahogany panelling
// to the dado rail, damask above, marble pilasters with brass sconces, a coffered ceiling full of
// downlights, chandeliers over the aisles. In the middle, the table-games pit: your roulette table
// with its croupier, three more tables with their dealers and lamp hoods, the pit boss at his
// podium, velvet ropes between marble columns. Round it, slot banks with a stool at every machine
// and a progressive meter on every end cap, a carousel, the cashier's cage, the bar and its lounge.
// It's all merged into a few meshes by material (the staff too): the whole floor is a few dozen draws.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { FLOOR } from './world.js';
import {
  Kit, materialSet, texture, WAIN, wallRun, floorAndCeiling, beams, chandelier, palm, stool, backBar, barCounter, credenza, frame,
  chair, kidneyTable, dFelt, hood, column, podium, ropeLine, cage, highTop,
} from './decor3d.js';
import {
  HALL, BAR, PALMS, LOUNGE, CHANDELIERS, KEEP, ROULETTE, PIT, PIT_TABLES, KIDNEY, tableChairs, tableDealer,
  BANKS, CAROUSELS, MACHINE, bankXZ, slotStools, CAGE, CAGE_FACE, wallsideColliders,
} from './floorplan.js';
import { buildAvatar, DEFAULT_LOOK } from './avatar.js';

// the hall: the roulette table sits in the middle of it (its centre is at z = 4)
export { HALL };
const T = 2; // wall thickness
const DOOR_W = 16;
const DOOR_H = 22;
const STAFF = 3.9; // the staff's size (the waiter's): a head shorter than you
const FELT_TOP = 8.2; // the pit tables' felt above the carpet (0.9 m)

// how each room off the hall is dressed (decor3d.js THEMES). The events' rooms get their walls and
// nothing on them: their own sets stand inside
const THEME_OF = { blackjack: 'casino', pong: 'bar', rodeo: 'saloon', slots: 'court', studio: 'plain', hotel: 'plain', heist: 'service', kitchen: 'tile', derby: 'service', parking: 'service' };
// the hidden neon under each cornice: the room's own colour (the saloon and the yard have lanterns)
const COVE = { casino: true, plain: true, bar: true };

/** a matrix: at (x, y, z), turned yaw (its +z then points along (sin yaw, cos yaw)) */
const at3 = (x, y, z, yaw = 0) => new THREE.Matrix4().makeRotationY(yaw).setPosition(x, y, z);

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
  c.height = H * list.length;
  const g = c.getContext('2d');
  list.forEach(({ t }, i) => paintFelt(g, i * H, t));
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  const geos = list.map(({ m }, i) => {
    const f = dFelt(KIDNEY.w, KIDNEY.d);
    const uv = f.attributes.uv;
    for (let j = 0; j < uv.count; j++) uv.setY(j, 1 - (i + 1 - uv.getY(j)) / list.length);
    return f.applyMatrix4(m.clone().multiply(at3(0, FELT_TOP + 0.02, 0)));
  });
  const mesh = new THREE.Mesh(mergeGeometries(geos), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95 }));
  geos.forEach((x) => x.dispose());
  mesh.receiveShadow = true;
  mesh.matrixAutoUpdate = false;
  scene.add(mesh);
}

// ---------- 🧑‍💼 the staff ----------
// the croupier at your wheel, a dealer at every table, the pit boss, the cashier. They're working,
// not wandering: each one built as a character (avatar.js), posed, then baked into the hall by
// material along with the rest of them, so six people cost a handful of draws
const DEALERS = [
  { skin: '#e0ac69', hair: 'short', hairColor: '#1c120c', face: 'smirk', facial: 'mustache' },
  { skin: '#8d5524', hair: 'buzz', hairColor: '#1c120c', face: 'cool' },
  { skin: '#ffdbac', hair: 'ponytail', hairColor: '#b5651d', face: 'grin' },
  { skin: '#f1c27d', hair: 'bun', hairColor: '#1c120c', face: 'cool', build: 'slim' },
].map((l) => ({ top: 'tux', neck: 'bowtie', shirt: '#ffffff', pants: '#111111', shoes: '#0a0a0a', ...l }));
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
  for (const p of people) {
    const a = buildAvatar(p.look);
    // hands forward over the felt (or on the counter); the boss's at his sides
    const pose = p.arms ?? -0.75;
    a.armL.g.rotation.set(pose, 0, -0.12);
    a.armR.g.rotation.set(pose, 0, 0.12);
    a.head.rotation.x = p.nod ?? 0.14;
    a.root.scale.setScalar(STAFF);
    a.root.position.set(p.x, p.seated ? FLOOR + 6.7 : FLOOR + 1.53 * STAFF, p.z);
    a.root.rotation.y = p.yaw;
    if (p.seated) a.legs.forEach((l) => (l.rotation.x = -1.35)); // (sat on a pit chair)
    a.root.updateMatrixWorld(true);
    if (p.seated) {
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
        arms.geos.push(g);
      });
      arm.removeFromParent();
      arm.traverse((o) => o.geometry?.dispose());
      arms.bones.push(bone);
      arms.holders.push(holder);
      live.push({ arm: bone, base: pose, ph: Math.random() * 20, rate: 0.5 + Math.random() * 0.6 });
    }
    a.root.traverseVisible((o) => {
      if (!o.isMesh || Array.isArray(o.material)) return;
      const m = o.material;
      // (a punter's stubble is nothing at all from over here)
      if (p.seated && m.map && m.transparent) return;
      const tint = !m.map ? m.color : p.seated ? averageOf(m.map).multiply(m.color) : null;
      const key = tint
        ? ['vc', m.type, qz(m.roughness ?? 1, 0.25), qz(m.metalness ?? 0, 0.5), m.emissive?.getHexString(), m.emissiveIntensity, m.side, m.transparent, m.opacity].join('|')
        : [m.type, m.color?.getHexString(), m.emissive?.getHexString(), m.map.uuid, m.roughness, m.metalness, m.side, m.transparent, m.opacity].join('|');
      let b = buckets.get(key);
      if (!b) buckets.set(key, (b = { mat: m, tint: !!tint, geos: [] }));
      b.geos.push(bakePart(o, tint));
    });
    a.root.traverse((o) => o.geometry?.dispose());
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
    const mesh = new THREE.Mesh(geo, m);
    mesh.matrixAutoUpdate = false;
    scene.add(mesh);
  }
  if (arms.geos.length) {
    const geo = mergeGeometries(arms.geos, false);
    arms.geos.forEach((g) => g.dispose());
    for (const h of arms.holders) scene.add(h), h.updateMatrixWorld(true);
    const mesh = new THREE.SkinnedMesh(geo, (ARM_MAT ??= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 })));
    mesh.frustumCulled = false; // (spread round the pit, and moving)
    scene.add(mesh);
    mesh.updateMatrixWorld(true);
    mesh.bind(new THREE.Skeleton(arms.bones), mesh.matrixWorld);
  } else live.length = 0;
  return live;
}

// 🃏 the regulars at the pit tables: scenery, playing their own hands (only the rooms' tables are yours)
const PUNTERS = [
  { skin: '#e0ac69', hairColor: '#1c120c', facial: 'stubble', build: 'big', top: 'tracksuit', neck: 'chain' },
  { skin: '#ffdbac', hair: 'bun', hairColor: '#d9d9d9', shirt: '#ff9ad0', neck: 'scarf' },
  { skin: '#8d5524', hair: 'afro', hairColor: '#1c120c', top: 'sequin', glasses: 'stars' },
  { skin: '#f1c27d', hairColor: '#1c120c', facial: 'goatee', build: 'slim', top: 'tux', neck: 'bowtie' },
  { skin: '#c68642', top: 'hoodie', shirt: '#3a6ea5' },
  { skin: '#ffdbac', hair: 'long', hairColor: '#c0182a', top: 'leather', glasses: 'hearts' },
  { skin: '#e0ac69', facial: 'mustache', top: 'hawaiian', hat: 'cowboy' },
  { skin: '#ffdbac', hairColor: '#b5651d', facial: 'beard', top: 'bathrobe', glasses: 'aviators' },
];
const CHIP = [0xd62b2b, 0x1f9d4c, 0x161616, 0x7b3fbf, 0xf2f2f2];
function punters(kit) {
  const out = [];
  for (const t of PIT_TABLES)
    for (const [x, z, yaw] of tableChairs(t)) {
      if (Math.random() < 0.45) continue; // (some nights it's quiet)
      out.push({ x, z, yaw, look: { ...DEFAULT_LOOK, ...PUNTERS[Math.floor(Math.random() * PUNTERS.length)] }, seated: true, arms: -0.95, nod: 0.3 });
      // their cards and their chips on the felt in front of them (towards the table's middle)
      const ox = (x - t.x) / KIDNEY.chairR;
      const oz = (z - t.z) / KIDNEY.chairR;
      const y = FLOOR + FELT_TOP + 0.04;
      for (const i of [0, 1]) kit.box('lamp', 1.0, 0.05, 1.4, t.x + ox * 6.6 + oz * (i - 0.5) * 1.1, y + i * 0.03, t.z + oz * 6.6 - ox * (i - 0.5) * 1.1, 0xf6f2e6);
      const n = 2 + Math.floor(Math.random() * 6);
      kit.add('lamp', new THREE.CylinderGeometry(0.5, 0.5, n * 0.14, 14).translate(t.x + ox * 8.1, y + n * 0.07, t.z + oz * 8.1), CHIP[Math.floor(Math.random() * CHIP.length)]);
    }
  return out;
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
function hangers(kit, x, y, z, ax, az, span) {
  for (const s of [-1, 1]) {
    const len = HALL.top - y;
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
  const std = (map) => new THREE.MeshStandardMaterial({ map, roughness: 0.8, metalness: 0.05 });
  const piece = (mat, h, y, d, z) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(dw, h, d), mat);
    m.position.set(0, y, z);
    panel.add(m);
  };
  piece(std(texture('damask', { repeat: [dw / 16, DOOR_H / 16] })), DOOR_H, DOOR_H / 2, T, 0);
  piece(std(texture('panel', { repeat: [dw / 10, 1] })), WAIN, WAIN / 2, 0.35, T / 2 + 0.17);
  piece(mats.wood, 1.3, 0.65, 0.6, T / 2 + 0.3);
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
  return { panel, painting };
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
  const side = (out) => wings.filter((w) => w.out === out && !w.inHall).map((w) => [w.out === 'n' || w.out === 's' ? w.at[0] : w.at[1], w.door ?? DOOR_W]);
  const hallWall = (ax, az, bx, bz, n, out) =>
    colliders.push(...wallRun(kit, { ax, az, bx, bz, floor: FLOOR, h: H, n, theme: 'casino', gaps: side(out), door: DOOR_H, cove: 0xff9a3c, keep: KEEP[out] }));
  hallWall(HALL.x0, HALL.z0, HALL.x1, HALL.z0, [0, 1], 'n');
  hallWall(HALL.x0, HALL.z1, HALL.x1, HALL.z1, [0, -1], 's');
  hallWall(HALL.x0, HALL.z0, HALL.x0, HALL.z1, [1, 0], 'w');
  hallWall(HALL.x1, HALL.z0, HALL.x1, HALL.z1, [-1, 0], 'e');

  // the ceiling: coffered, dark wood beams with a gold line under each, a downlight in every coffer
  kit.add('coffer', new THREE.PlaneGeometry(HALL.x1 - HALL.x0 + T, HALL.z1 - HALL.z0 + T).rotateX(Math.PI / 2).translate((HALL.x0 + HALL.x1) / 2, HALL.top, (HALL.z0 + HALL.z1) / 2));
  beams(kit, { x0: HALL.x0, z0: HALL.z0, x1: HALL.x1, z1: HALL.z1, top: HALL.top, step: 16, ox: -96, oz: -64 });
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffe2a8, toneMapped: false });
  const bulbGeo = new THREE.CircleGeometry(0.9, 20);
  // (all of them in one draw)
  const spots = [];
  for (let x = HALL.x0 + 12; x < HALL.x1; x += 16) for (let z = HALL.z0 + 10; z < HALL.z1; z += 16) spots.push([x, z]);
  const bulbs = new THREE.InstancedMesh(bulbGeo, bulbMat, spots.length);
  const bm = new THREE.Object3D();
  bm.rotation.x = Math.PI / 2;
  spots.forEach(([x, z], i) => {
    bm.position.set(x, HALL.top - 0.05, z);
    bm.updateMatrix();
    bulbs.setMatrixAt(i, bm.matrix);
  });
  bulbs.computeBoundingSphere();
  scene.add(bulbs);
  // a big chandelier over the pit, smaller ones over the aisles
  for (const [x, z, k] of CHANDELIERS) chandelier(kit, x, HALL.top, z, k);

  // palms in brass planters, out of every aisle
  PALMS.forEach(([x, z], i) => palm(kit, x, FLOOR, z, 1, i + 3));

  // 🍸 the bar: back bar against the wall, the counter, six stools
  {
    const w = BAR.x1 - BAR.x0;
    const cx = (BAR.x0 + BAR.x1) / 2;
    const face = HALL.z1 - T / 2;
    backBar(kit, frame(cx, FLOOR, face, 0, -1), w);
    barCounter(kit, frame(cx, FLOOR, face - 10, 0, -1), w - 4);
    for (let x = BAR.x0 + 4; x <= BAR.x1 - 3.9; x += 5.2) stool(kit, x, FLOOR, face - 14.6);
    signs.add('🍸 COCKTAILS', '#ff5ab4', 22, at3(cx, FLOOR + 30, face - 0.35, Math.PI));
  }
  // …and its lounge: high-top tables between the bar and the floor
  for (const [x, z] of LOUNGE) highTop(kit, x, FLOOR, z);
  colliders.push(...wallsideColliders()); // (the bar and the palms)

  // ---------- the pit ----------
  // 🎡 your table's chairs and its lamp hood (the table's scenery.js's: the croupier's below)
  for (const [x, z, yaw] of ROULETTE.chairs) chair(kit, at3(x, FLOOR, z, yaw));
  hood(kit, 0, FLOOR + 23.6, 4, 21, 17, HALL.top);
  // the other tables, each with its chairs, its hood and its pool of light
  const felts = [];
  for (const t of PIT_TABLES) {
    const [dx, dz] = t.dir;
    const m = frame(t.x, FLOOR, t.z, dx, dz);
    kidneyTable(kit, m, { w: KIDNEY.w, d: KIDNEY.d, top: FELT_TOP });
    felts.push({ t, m });
    for (const [x, z, yaw] of tableChairs(t)) chair(kit, at3(x, FLOOR, z, yaw));
    const cx = t.x + dx * (KIDNEY.d / 2);
    const cz = t.z + dz * (KIDNEY.d / 2);
    hood(kit, cx, FLOOR + 24, cz, dx ? KIDNEY.d + 3 : KIDNEY.w + 2, dx ? KIDNEY.w + 2 : KIDNEY.d + 3, HALL.top);
    // (the hood's light on the felt)
    kit.add('glow', new THREE.PlaneGeometry(dx ? KIDNEY.d + 2 : KIDNEY.w, dx ? KIDNEY.w : KIDNEY.d + 2).rotateX(-Math.PI / 2).translate(cx, FLOOR + FELT_TOP + 0.08, cz), 0xffa860);
  }
  buildFelts(scene, felts);
  // the pit boss's podium, the columns at the pit's corners, the ropes between them and the tables
  podium(kit, at3(PIT.podium[0], FLOOR, PIT.podium[1]));
  for (const [x, z] of PIT.columns) column(kit, x, FLOOR, z, HALL.top, PIT.column * 2);
  for (const [[ax, az], [bx, bz]] of PIT.ropes) ropeLine(kit, ax, az, bx, bz, FLOOR);
  // "TABLE GAMES", hung over the aisles either side of the pit
  for (const s of [-1, 1]) {
    const x = s * 44;
    signs.add('♠ TABLE GAMES ♦', '#ffd36b', 22, at3(x, FLOOR + 33, -18.5, Math.PI / 2), true);
    hangers(kit, x, FLOOR + 35.75, -18.5, 0, 1, 8);
  }

  // ---------- 🎰 the slot banks ----------
  // (the machines themselves are scenery.js's, all drawn as instances: here's what they stand in)
  const meter = progressive();
  const meterGeos = [];
  for (const b of BANKS) {
    const two = b.sides === 2;
    const L = b.n * MACHINE.pitch;
    const [cx, cz] = bankXZ(b, b.u, b.v);
    // the bank's own frame: x along it, z across it
    const F = at3(cx, FLOOR, cz, b.axis === 'x' ? 0 : -Math.PI / 2);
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
  // a stool at every machine
  for (const [x, z] of slotStools()) stool(kit, x, FLOOR, z, 0.7);
  // "SLOTS", hung over the two big banks
  for (const id of ['nw', 'se']) {
    const b = BANKS.find((q) => q.id === id);
    const [x, z] = bankXZ(b, b.u, b.v);
    signs.add('🎰 SLOTS 🎰', '#ff4fa8', 20, at3(x, FLOOR + 33, z), true);
    hangers(kit, x, FLOOR + 35.5, z, 1, 0, 7);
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
  const playing = bakeStaff(scene, [...staff, ...punters(kit)]);

  // ---------- the archways, and the rooms' own walls ----------
  const archs = [];
  const secrets = {};
  const rope = ropeGeometry();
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
      const M = g.matrix;
      // marble pillars either side on wooden plinths, gold capitals, a neon strip of the room's colour
      // up the inside, a gold lintel with a row of marquee bulbs along both faces
      for (const sx of [-1, 1]) {
        const x = sx * (DOOR_W / 2 + 1.1);
        kit.box('marble', 2.2, DOOR_H + 2, T + 2.4, x, (DOOR_H + 2) / 2, 0, undefined, M);
        kit.box('wood', 2.9, 2.6, T + 3.0, x, 1.3, 0, undefined, M);
        kit.box('gold', 2.9, 0.9, T + 3.0, x, DOOR_H - 0.45, 0, undefined, M);
        kit.box('lamp', 0.25, DOOR_H, T + 2.6, sx * (DOOR_W / 2 + 0.05), DOOR_H / 2, 0, w.color, M);
      }
      kit.box('gold', DOOR_W + 4.4, 2.2, T + 2.4, 0, DOOR_H + 1, 0, undefined, M);
      kit.box('wood', DOOR_W + 5.4, 0.8, T + 3.2, 0, DOOR_H + 2.5, 0, undefined, M);
      for (let x = -(DOOR_W / 2 + 1.4); x <= DOOR_W / 2 + 1.41; x += (DOOR_W + 2.8) / 12) {
        for (const sz of [-1, 1]) kit.add('lamp', new THREE.SphereGeometry(0.3, 8, 6).translate(x, DOOR_H + 1, sz * (T / 2 + 1.25)), 0xfff1c8, M);
      }
      // the room's name over it, big and bright, on the hall side; the way back on the room side
      const sw = DOOR_W + 10;
      const sy = DOOR_H + 3.4 + sw / 8;
      signs.add(`${w.emoji} ${w.name}`, w.color, sw, M.clone().multiply(at3(0, sy, T / 2 + 1.3)));
      signs.add('🎰 CASINO FLOOR', '#ffd36b', sw, M.clone().multiply(at3(0, sy, -T / 2 - 1.3, Math.PI)));
      // the room's colour spilling out onto the carpet
      const pool = new THREE.Mesh(
        new THREE.CircleGeometry(9, 40),
        new THREE.MeshBasicMaterial({ color: w.color, transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false })
      );
      pool.rotation.x = -Math.PI / 2;
      pool.position.set(0, 0.04, 6);
      g.add(pool);
      // (a real light only at the games' archways: every light in the hall costs every surface in it)
      const light = w.lit === false ? null : new THREE.PointLight(w.color, 140, 34, 1.6);
      if (light) {
        light.position.set(0, DOOR_H * 0.7, 6);
        g.add(light);
      }
      // the rope, while you can't go in (world.js: w.blocked)
      const ropeG = new THREE.Group();
      ropeG.add(new THREE.Mesh(rope.brass, mats.gold), new THREE.Mesh(rope.velvet, mats.velvet));
      ropeG.visible = false;
      g.add(ropeG);
      archs.push({ w, pool, light, rope: ropeG, ph: Math.random() * 6 });
      // pillars are solid
      for (const sx of [-1, 1]) {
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
    const keepFar = props ? [[mid - 22, mid + 22]] : [];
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
    // (no light of its own in here: the room's own scene brings its lights, and every light in
    // the hall's scene is paid for by every surface of the hall)
  }

  kit.build(scene, mats);
  signs.build(scene);

  return {
    colliders,
    secrets,
    update(t) {
      for (const a of archs) {
        const k = 0.85 + 0.15 * Math.sin(t * 2.2 + a.ph);
        a.pool.material.opacity = 0.16 + 0.08 * k;
        if (a.light) a.light.intensity = 120 + 40 * k;
        a.rope.visible = !!a.w.blocked;
      }
      meter.tick(t);
      // the punters: a tap on the felt for a card now and then, otherwise a hand by their chips
      for (const p of playing) {
        const tap = Math.max(0, Math.sin(t * p.rate + p.ph)) ** 12;
        p.arm.rotation.x = p.base + 0.25 - tap * 0.55 + Math.sin(t * 9 + p.ph) * tap * 0.12;
      }
    },
  };
}
