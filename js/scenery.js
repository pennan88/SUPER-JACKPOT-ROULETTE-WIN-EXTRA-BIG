import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { drawLayout } from './layout.js';
import { texture, CARPET_TILE } from './decor3d.js';
import { HALL, machines, furnitureColliders } from './floorplan.js';

// The casino around the wheel: your roulette table (felt print with the betting layout in front
// of you, a padded rail, a wooden cabinet down to the carpet, chip stacks), the carpet, the slot
// machines on the floor (where they stand: floorplan.js; what they stand in: hall3d.js), coloured
// light pools, a spotlight beam with dust. Everything is procedural (canvas textures), no image files.

// One table: the wheel at the far end (the origin), the betting layout at your end. The felt's
// size and the wheel's spot are the game's (layout.js, table3d.js): the cabinet's built round them,
// square at your end and rounded round the wheel, like the real thing's wheel end
const TABLE_W = 22;
const TABLE_D = 20.5;
const TABLE_CZ = 4; // the table's centre; the wheel sits at z = 0
const TABLE_Y = -0.42;
const FLOOR_Y = -8;
const R_NEAR = 1.6; // the corners at your end…
const R_FAR = 8; // …and round the wheel

const rand = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[(Math.random() * arr.length) | 0];

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
}
function tex(c, renderer, { repeat, srgb = true } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = renderer.capabilities.getMaxAnisotropy();
  if (repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeat[0], repeat[1]);
  }
  return t;
}

// the table's outline, grown by `out` all round: near corners rn (your end, shape -y), far ones rf
// (the wheel's end, shape +y: it lies down as -z)
function tableShape(out, rn = R_NEAR, rf = R_FAR) {
  const w = TABLE_W / 2 + out;
  const d = TABLE_D / 2 + out;
  const n = rn + out;
  const f = rf + out;
  const s = new THREE.Shape();
  s.moveTo(-w + n, -d);
  s.lineTo(w - n, -d);
  s.absarc(w - n, -d + n, n, -Math.PI / 2, 0, false);
  s.lineTo(w, d - f);
  s.absarc(w - f, d - f, f, 0, Math.PI / 2, false);
  s.lineTo(-w + f, d);
  s.absarc(-w + f, d - f, f, Math.PI / 2, Math.PI, false);
  s.lineTo(-w, -d + n);
  s.absarc(-w + n, -d + n, n, Math.PI, Math.PI * 1.5, false);
  return s;
}

// ---------- textures ----------
// the felt's colours: classic green, red velvet for the high-roller table, and the rest for 🏛️ the owner
export const FELTS = {
  classic: ['#15864c', '#073d22'],
  highroller: ['#9a1832', '#3a0612'],
  royal: ['#1f56b8', '#0a1c48'],
  flamingo: ['#d2448a', '#4f0c2c'],
  midnight: ['#3a3a46', '#0b0b10'],
  aubergine: ['#6a2a9a', '#22093a'],
};

function feltTexture(renderer, style = 'classic') {
  const W = 2048;
  const H = Math.round((W * TABLE_D) / TABLE_W);
  const [c, g] = canvas(W, H);
  const k = W / TABLE_W; // px per world unit
  // canvas y runs toward you (+z); the wheel is at the world origin
  const px = (x, z) => [W / 2 + x * k, (z - TABLE_CZ + TABLE_D / 2) * k];
  const [cx, cy] = px(0, 0);

  const bg = g.createRadialGradient(W / 2, H / 2, 200, W / 2, H / 2, W * 0.75);
  bg.addColorStop(0, FELTS[style][0]);
  bg.addColorStop(1, FELTS[style][1]);
  g.fillStyle = bg;
  g.fillRect(0, 0, W, H);

  // felt fibres
  const img = g.getImageData(0, 0, W, H);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (Math.random() - 0.5) * 14;
    d[i] += n;
    d[i + 1] += n;
    d[i + 2] += n;
  }
  g.putImageData(img, 0, 0);

  const gold = g.createLinearGradient(0, 0, W, H);
  gold.addColorStop(0, '#f6d98a');
  gold.addColorStop(0.5, '#c9953a');
  gold.addColorStop(1, '#f6d98a');

  // printed gold rings with lettering around the wheel
  g.strokeStyle = gold;
  for (const [r, w] of [[5.05, 5], [5.15, 2], [5.95, 2], [6.05, 5]]) {
    g.lineWidth = w;
    g.beginPath();
    g.arc(cx, cy, r * k, 0, Math.PI * 2);
    g.stroke();
  }
  const text = 'SUPER JACKPOT ROULETTE ✦ WIN EXTRA BIG ✦ ';
  const full = text.repeat(2);
  g.fillStyle = gold;
  g.font = 'bold 50px Georgia, "Times New Roman", serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const r = 5.55 * k;
  const step = (Math.PI * 2) / full.length;
  [...full].forEach((ch, i) => {
    const a = i * step - Math.PI / 2;
    g.save();
    g.translate(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    g.rotate(a + Math.PI / 2);
    g.fillText(ch, 0, 0);
    g.restore();
  });

  // corner flourishes
  const star = (x, y, s) => {
    g.save();
    g.translate(x, y);
    g.beginPath();
    for (let i = 0; i < 16; i++) {
      const rr = i % 2 ? s * 0.38 : s;
      const a = (i / 16) * Math.PI * 2;
      g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    g.closePath();
    g.fill();
    g.restore();
  };
  const mx = 1.6 * k;
  const my = 1.6 * k;
  // (at your end: the wheel's end is rounded off)
  for (const [x, y] of [[mx, H - my], [W - mx, H - my]]) {
    star(x, y, 60);
    g.lineWidth = 3;
    g.beginPath();
    g.arc(x, y, 90, 0, Math.PI * 2);
    g.stroke();
  }
  // inset border line, following the table's own corners
  g.lineWidth = 4;
  g.beginPath();
  const rf = (R_FAR - 0.55) * k;
  const rn = Math.max(0, R_NEAR - 0.55) * k;
  g.roundRect(0.55 * k, 0.55 * k, W - 1.1 * k, H - 1.1 * k, [rf, rf, rn, rn]);
  g.stroke();

  // the betting layout, right in front of you
  drawLayout(g, px, k);

  return tex(c, renderer);
}

// the casino's carpet (decor3d.js): a dark wine ground, a navy trellis, small medallions
function carpetTexture(renderer, w, d) {
  const t = texture('carpet', { repeat: [w / CARPET_TILE, d / CARPET_TILE] });
  t.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return t;
}

function softDot() {
  const [c, g] = canvas(64, 64);
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.35, 'rgba(255,255,255,0.55)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

const CHIP_COLORS = ['#c9182b', '#13894a', '#1b1b1b', '#6b2fb3', '#e0b45c', '#1d5fd1'];

function chipSideTexture(color, renderer) {
  const [c, g] = canvas(256, 32);
  g.fillStyle = color;
  g.fillRect(0, 0, 256, 32);
  g.fillStyle = '#fff';
  for (let i = 0; i < 8; i++) g.fillRect(i * 32 + 8, 5, 14, 22);
  g.fillStyle = 'rgba(0,0,0,0.45)';
  g.fillRect(0, 0, 256, 2);
  g.fillRect(0, 30, 256, 2);
  return tex(c, renderer);
}
function chipTopTexture(color, renderer) {
  const [c, g] = canvas(128, 128);
  g.fillStyle = color;
  g.beginPath();
  g.arc(64, 64, 64, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#fff';
  for (let i = 0; i < 8; i++) {
    g.save();
    g.translate(64, 64);
    g.rotate((i / 8) * Math.PI * 2);
    g.fillRect(-7, -64, 14, 18);
    g.restore();
  }
  g.strokeStyle = 'rgba(255,255,255,0.8)';
  g.lineWidth = 3;
  g.setLineDash([6, 5]);
  g.beginPath();
  g.arc(64, 64, 36, 0, Math.PI * 2);
  g.stroke();
  return tex(c, renderer);
}

const SYMBOLS = [['7', '#ff2d55'], ['BAR', '#ffd23f'], ['$', '#3ef08a'], ['★', '#ffb000'], ['♦', '#4dc9ff'], ['7', '#ff2d55']];
function slotScreenTexture(renderer) {
  const [c, g] = canvas(256, 200);
  const bg = g.createLinearGradient(0, 0, 0, 200);
  bg.addColorStop(0, pick(['#2b0b4d', '#08244d', '#4d0b1f', '#0b3b2b']));
  bg.addColorStop(1, '#050208');
  g.fillStyle = bg;
  g.fillRect(0, 0, 256, 200);
  g.fillStyle = '#ffe28a';
  g.font = 'bold 24px Georgia, serif';
  g.textAlign = 'center';
  g.fillText(pick(['LUCKY 7s', 'GOLD RUSH', 'MEGA SPIN', 'DIAMOND', 'FIRE WIN']), 128, 30);
  for (let i = 0; i < 3; i++) {
    const x = 18 + i * 76;
    const reel = g.createLinearGradient(0, 50, 0, 170);
    reel.addColorStop(0, '#9a9a9a');
    reel.addColorStop(0.5, '#ffffff');
    reel.addColorStop(1, '#9a9a9a');
    g.fillStyle = reel;
    g.fillRect(x, 50, 68, 120);
    const [sym, col] = pick(SYMBOLS);
    g.fillStyle = col;
    g.font = `bold ${sym.length > 1 ? 26 : 56}px Georgia, serif`;
    g.textBaseline = 'middle';
    g.fillText(sym, x + 34, 112);
  }
  g.fillStyle = 'rgba(255,40,80,0.8)';
  g.fillRect(10, 109, 236, 3);
  return tex(c, renderer);
}
function slotTopperTexture(label, hue, renderer) {
  const [c, g] = canvas(256, 110);
  const bg = g.createLinearGradient(0, 0, 0, 110);
  bg.addColorStop(0, `hsl(${hue} 90% 55%)`);
  bg.addColorStop(1, `hsl(${hue} 90% 22%)`);
  g.fillStyle = bg;
  g.fillRect(0, 0, 256, 110);
  // marquee bulbs
  g.fillStyle = '#fff6c8';
  for (let i = 0; i < 16; i++) {
    g.beginPath();
    g.arc(8 + i * 16, 7, 4, 0, Math.PI * 2);
    g.arc(8 + i * 16, 103, 4, 0, Math.PI * 2);
    g.fill();
  }
  g.font = `900 ${label.length > 5 ? 38 : 54}px Georgia, serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineWidth = 6;
  g.strokeStyle = 'rgba(0,0,0,0.6)';
  g.strokeText(label, 128, 57);
  g.fillStyle = '#fffbe6';
  g.fillText(label, 128, 57);
  return tex(c, renderer);
}

// the button deck: a row of lit buttons, MAX BET and SPIN the biggest
let buttonsTex = null;
function slotButtonsTexture(renderer) {
  if (buttonsTex) return buttonsTex;
  const [c, g] = canvas(256, 64);
  g.fillStyle = '#100c16';
  g.fillRect(0, 0, 256, 64);
  [['#ffd23f', 14], ['#3fe0ff', 14], ['#3ef08a', 14], ['#ff2d55', 22], ['#ffffff', 26]].forEach(([col, r], i) => {
    const x = 26 + i * 50;
    g.fillStyle = col;
    g.shadowColor = col;
    g.shadowBlur = 10;
    g.beginPath();
    g.roundRect(x - r, 32 - 11, r * 2, 22, 6);
    g.fill();
  });
  return (buttonsTex = tex(c, renderer));
}
// the belly glass under the screen: the casino's name in gold on purple
let bellyTex = null;
function slotBellyTexture(renderer) {
  if (bellyTex) return bellyTex;
  const [c, g] = canvas(256, 154);
  const bg = g.createLinearGradient(0, 0, 0, 154);
  bg.addColorStop(0, '#2a0b40');
  bg.addColorStop(1, '#0c0414');
  g.fillStyle = bg;
  g.fillRect(0, 0, 256, 154);
  g.strokeStyle = '#d9ab52';
  g.lineWidth = 4;
  g.strokeRect(8, 8, 240, 138);
  g.fillStyle = '#ffd36b';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = '900 30px Georgia, serif';
  g.fillText('SUPER', 128, 52);
  g.fillText('JACKPOT', 128, 96);
  g.font = '700 16px Georgia, serif';
  g.fillText('★ WIN EXTRA BIG ★', 128, 128);
  return (bellyTex = tex(c, renderer));
}

// ---------- build ----------
/** The roulette hall's own things: your table, the carpet, the slot machines and the light on it all. */
export function buildScenery(scene, renderer) {
  const animated = { toppers: [], motes: null, beam: null };

  scene.background = new THREE.Color(0x0c0410);
  // (a breath of warm haze over the far walls, no more: a casino floor's lit wall to wall)
  scene.fog = new THREE.Fog(0x1c0e0c, 150, 420);

  // --- table top (felt) ---
  const feltGeo = new THREE.ShapeGeometry(tableShape(0), 24);
  const pos = feltGeo.attributes.position;
  const uv = feltGeo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    uv.setXY(i, (pos.getX(i) + TABLE_W / 2) / TABLE_W, (pos.getY(i) + TABLE_D / 2) / TABLE_D);
  }
  const felt = new THREE.Mesh(
    feltGeo,
    new THREE.MeshStandardMaterial({ map: feltTexture(renderer), roughness: 0.95 })
  );
  felt.rotation.x = -Math.PI / 2;
  felt.position.set(0, TABLE_Y, TABLE_CZ);
  felt.receiveShadow = true;
  scene.add(felt);
  animated.felt = felt;

  // --- the table: a padded leather rail, gold trim, a wooden apron, and a panelled cabinet right
  // down to the carpet (a real table stands on its cabinet, not on four sticks) ---
  const ring = (outer, inner) => {
    const s = tableShape(outer);
    s.holes.push(tableShape(inner));
    return s;
  };
  const extrude = (shape, depth, bevel, mat, y) => {
    const m = new THREE.Mesh(
      new THREE.ExtrudeGeometry(shape, {
        depth,
        bevelEnabled: bevel > 0,
        bevelThickness: bevel,
        bevelSize: bevel,
        bevelSegments: 5,
        curveSegments: 32,
      }),
      mat
    );
    m.rotation.x = -Math.PI / 2;
    m.position.set(0, y, TABLE_CZ);
    m.castShadow = m.receiveShadow = true;
    scene.add(m);
    return m;
  };
  const leather = new THREE.MeshStandardMaterial({ color: 0x4a0d14, roughness: 0.5, metalness: 0.05 });
  const gold = new THREE.MeshStandardMaterial({ color: 0xd9ab52, metalness: 1, roughness: 0.25 });
  const wood = new THREE.MeshStandardMaterial({ color: 0x3b1a0a, roughness: 0.4 });
  // (the cabinet's sides: a raised mahogany panel every metre or so, the hall's own panelling)
  const CAB = 4.95;
  const panelTex = texture('panel', { repeat: [1 / 10, 1 / CAB] });
  panelTex.offset.y = -1 / CAB; // (an extrusion's sides run v = 1 - depth: one panel, floor to apron)
  const panels = new THREE.MeshStandardMaterial({ map: panelTex, roughness: 0.42, metalness: 0.05 });
  const kick = new THREE.MeshStandardMaterial({ color: 0x0b0806, roughness: 0.6 });
  extrude(ring(1.1, 0.1), 0.3, 0.3, leather, TABLE_Y);
  extrude(ring(0.15, 0), 0.06, 0, gold, TABLE_Y);
  extrude(tableShape(1.3, R_NEAR + 0.2, R_FAR + 0.2), 1.4, 0.15, wood, TABLE_Y - 1.65); // (its top just under the felt)
  extrude(tableShape(-1.15, 0.8, R_FAR - 1.15), 0.25, 0, gold, TABLE_Y - 2.35);
  extrude(tableShape(-1.4, 0.6, R_FAR - 1.4), CAB, 0, panels, FLOOR_Y + 0.9);
  extrude(tableShape(-1.3, 0.6, R_FAR - 1.3), 0.25, 0, gold, FLOOR_Y + 0.9);
  extrude(tableShape(-1.9, 0.3, R_FAR - 1.9), 0.9, 0, kick, FLOOR_Y);

  // --- chip stacks on the felt ---
  const chipMats = CHIP_COLORS.map((col) => {
    const top = new THREE.MeshStandardMaterial({ map: chipTopTexture(col, renderer), roughness: 0.4 });
    return { col, top, side: chipSideTexture(col, renderer) };
  });
  const CHIP_H = 0.06;
  const CHIP_R = 0.3;
  const stack = (x, z, n, mi) => {
    const m = chipMats[mi];
    const side = m.side.clone();
    side.wrapS = side.wrapT = THREE.RepeatWrapping;
    side.repeat.set(3, n);
    side.needsUpdate = true;
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(CHIP_R, CHIP_R, CHIP_H * n, 40), [
      new THREE.MeshStandardMaterial({ map: side, roughness: 0.4 }),
      m.top,
      m.top,
    ]);
    mesh.position.set(x, TABLE_Y + (CHIP_H * n) / 2, z);
    mesh.rotation.y = rand(0, Math.PI * 2);
    mesh.castShadow = mesh.receiveShadow = true;
    scene.add(mesh);
  };
  [
    [-9.6, 3.3, 14, 0], [-8.95, 3.55, 9, 1], [-9.45, 4.0, 18, 4], [-8.8, 4.2, 6, 2],
    [9.5, 3.4, 16, 3], [8.9, 3.85, 10, 0], [9.7, 4.1, 7, 5],
    [-6.4, -3.9, 12, 2], [-5.8, -4.3, 8, 4],
    [6.3, -3.8, 13, 1], [5.7, -4.25, 5, 3], [6.6, -4.4, 15, 4],
  ].forEach(([x, z, n, mi]) => stack(x, z, n, mi));
  // a few loose chips lying about
  for (const [x, z, mi] of [[-4.6, 5.3, 1], [4.8, 5.2, 4], [-6.9, 0.2, 3], [7.0, -0.6, 0]]) {
    const m = chipMats[mi];
    const chip = new THREE.Mesh(new THREE.CylinderGeometry(CHIP_R, CHIP_R, CHIP_H, 40), [
      new THREE.MeshStandardMaterial({ map: m.side, roughness: 0.4 }), m.top, m.top,
    ]);
    chip.position.set(x, TABLE_Y + CHIP_H / 2, z);
    chip.rotation.y = rand(0, 6);
    chip.castShadow = true;
    scene.add(chip);
  }

  // --- carpet: the hall's, wall to wall (the rooms off it have their own) ---
  const fw = HALL.x1 - HALL.x0 + 2;
  const fd = HALL.z1 - HALL.z0 + 2;
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(fw, fd),
    new THREE.MeshStandardMaterial({ map: carpetTexture(renderer, fw, fd), color: 0xd0c0b8, roughness: 1 })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.set((HALL.x0 + HALL.x1) / 2, FLOOR_Y, (HALL.z0 + HALL.z1) / 2);
  floor.receiveShadow = true;
  scene.add(floor);

  // warm light pooling on the carpet under the pit, the aisles and the banks: glows painted on it,
  // not lights (a point light is paid for by every surface in the hall, every frame). All of them
  // one mesh, their colours in its vertices: one draw, not one a pool
  const poolDot = softDot();
  const pools = [
    [0xffa040, 0, -19, 80], [0xff9030, -48, -8, 64], [0xff9a40, 48, -8, 64], [0xffb050, 0, 38, 70],
    [0xff8a40, -80, -36, 56], [0xffa860, 80, -34, 56], [0xff9a50, 84, 30, 52], [0xffa050, -10, 45, 44], [0xffa050, -76, 28, 44],
  ].map(([col, x, z, s]) => {
    const g = new THREE.PlaneGeometry(s, s).rotateX(-Math.PI / 2).translate(x, FLOOR_Y + 0.04, z);
    const c = new THREE.Color(col);
    const rgb = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < rgb.length; i += 3) c.toArray(rgb, i);
    g.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
    return g;
  });
  scene.add(
    new THREE.Mesh(
      mergeGeometries(pools, false),
      new THREE.MeshBasicMaterial({ map: poolDot, vertexColors: true, transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false })
    )
  );
  pools.forEach((g) => g.dispose());
  // coloured rim lights on the table
  const rimL = new THREE.PointLight(0xff3d9a, 22, 22, 1.5);
  rimL.position.set(-10, 3, -6);
  const rimR = new THREE.PointLight(0x3dd8ff, 22, 22, 1.5);
  rimR.position.set(10, 3, -6);
  scene.add(rimL, rimR);

  // --- 🎰 the slot machines: every part of every machine drawn as one batch ---
  // (where they stand is floorplan.js's: in banks and a carousel; their end caps, spines, signs
  // and stools are hall3d.js's.) A machine's drawn in its own little units, its screen facing +z
  const S = 2.6; // …and ×2.6 is person-sized: 1.7 m to the top of its crown
  const spots = machines();
  const box = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
  const merge = (list) => {
    const g = mergeGeometries(list, false);
    list.forEach((x) => x.dispose());
    return g;
  };
  const parts = {
    cabinet: merge([box(2.4, 4.4, 2.0, 0, 2.2, 0), box(2.4, 1.05, 0.9, 0, 4.95, 0.45), box(2.6, 0.5, 2.3, 0, 0.25, 0)]),
    chrome: merge([box(2.2, 0.18, 0.6, 0, 2.1, 1.2), box(2.15, 1.75, 0.08, 0, 3.15, 0.98)]),
    deck: new THREE.BoxGeometry(2.3, 0.14, 0.75).rotateX(0.35).translate(0, 2.32, 1.28),
    buttons: new THREE.PlaneGeometry(2.0, 0.5).rotateX(-Math.PI / 2 + 0.35).translate(0, 2.41, 1.3),
    belly: new THREE.PlaneGeometry(2.0, 1.2).translate(0, 1.25, 1.01),
    screen: new THREE.PlaneGeometry(1.9, 1.5).translate(0, 3.15, 1.03), // (in front of its chrome bezel)
    topper: new THREE.PlaneGeometry(2.4, 1.05).translate(0, 4.95, 0.905),
    neon: merge([
      new THREE.CylinderGeometry(0.45, 0.45, 2.4, 16, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).translate(0, 5.47, 0.45),
      box(0.08, 4.4, 0.08, -1.2, 2.2, 1.0),
      box(0.08, 4.4, 0.08, 1.2, 2.2, 1.0),
    ]),
  };
  const TOPPERS = [['777', 0], ['JACKPOT', 45], ['WILD', 280], ['BONUS', 190], ['MEGA', 320], ['WIN!', 130]];
  const topperMats = TOPPERS.map(([label, hue]) => new THREE.MeshBasicMaterial({ map: slotTopperTexture(label, hue, renderer) }));
  const screenMats = Array.from({ length: 6 }, () => new THREE.MeshBasicMaterial({ map: slotScreenTexture(renderer) }));
  const belly = slotBellyTexture(renderer);
  const mats = {
    // (colours per machine: the instances carry them)
    cabinet: new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.7, roughness: 0.35 }),
    chrome: new THREE.MeshStandardMaterial({ color: 0xdddddd, metalness: 1, roughness: 0.2 }),
    deck: new THREE.MeshStandardMaterial({ color: 0x15121c, metalness: 0.4, roughness: 0.45 }),
    buttons: new THREE.MeshBasicMaterial({ map: slotButtonsTexture(renderer), toneMapped: false }),
    belly: new THREE.MeshStandardMaterial({ map: belly, emissive: 0xffffff, emissiveMap: belly, emissiveIntensity: 0.45, roughness: 0.3 }),
    neon: new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }),
  };
  const BODY = [0x1a1a24, 0x2a0f18, 0x101c2a].map((c) => new THREE.Color(c));
  const NEON = [0xff2d55, 0x2de0ff, 0xffc233, 0xb04dff].map((c) => new THREE.Color(c));
  const m4 = new THREE.Matrix4();
  const q4 = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const sc = new THREE.Vector3(S, S, S);
  const where = spots.map(({ x, z, yaw }) => m4.compose(new THREE.Vector3(x, FLOOR_Y, z), q4.setFromAxisAngle(up, yaw), sc).clone());
  const pickOf = spots.map(() => [(Math.random() * 6) | 0, (Math.random() * 6) | 0, (Math.random() * 3) | 0, (Math.random() * 4) | 0]);
  const batch = (geo, mat, list, color = null) => {
    if (!list.length) return;
    const im = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach((i, k) => {
      im.setMatrixAt(k, where[i]);
      if (color) im.setColorAt(k, color(i));
    });
    im.computeBoundingSphere();
    scene.add(im);
  };
  const all = spots.map((_, i) => i);
  batch(parts.cabinet, mats.cabinet, all, (i) => BODY[pickOf[i][2]]);
  batch(parts.chrome, mats.chrome, all);
  batch(parts.deck, mats.deck, all);
  batch(parts.buttons, mats.buttons, all);
  batch(parts.belly, mats.belly, all);
  batch(parts.neon, mats.neon, all, (i) => NEON[pickOf[i][3]]);
  screenMats.forEach((m, s) => batch(parts.screen, m, all.filter((i) => pickOf[i][0] === s)));
  topperMats.forEach((m, s) => batch(parts.topper, m, all.filter((i) => pickOf[i][1] === s)));
  animated.toppers = topperMats;
  // what a click finds: a plain box round each machine, never drawn (a raycast doesn't mind)
  const hitGeo = new THREE.BoxGeometry(2.6, 6, 2.6).translate(0, 3, 0.15);
  const hitMat = new THREE.MeshBasicMaterial();
  const slotMachines = where.map((m) => {
    const hit = new THREE.Mesh(hitGeo, hitMat);
    hit.matrixAutoUpdate = false;
    hit.matrix.copy(m);
    hit.matrixWorld.copy(m);
    hit.visible = false;
    scene.add(hit);
    return hit;
  });

  // --- spotlight beam over the wheel, with drifting dust ---
  const [bc, bg] = canvas(4, 128);
  const grad = bg.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0, 'rgba(255,240,200,0.9)');
  grad.addColorStop(1, 'rgba(255,240,200,0)');
  bg.fillStyle = grad;
  bg.fillRect(0, 0, 4, 128);
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.8, 6.2, 16, 48, 1, true),
    new THREE.MeshBasicMaterial({
      map: new THREE.CanvasTexture(bc),
      transparent: true,
      opacity: 0.1,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false,
    })
  );
  beam.position.y = 7.6;
  scene.add(beam);
  animated.beam = beam;

  const dot = softDot();
  const N = 260;
  const motePos = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    const h = rand(0, 14);
    const r = Math.sqrt(Math.random()) * (6 - h * 0.35);
    const a = rand(0, Math.PI * 2);
    motePos.set([Math.cos(a) * r, h, Math.sin(a) * r], i * 3);
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  const motes = new THREE.Points(
    moteGeo,
    new THREE.PointsMaterial({
      map: dot,
      color: 0xfff0c8,
      size: 0.09,
      transparent: true,
      opacity: 0.7,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  scene.add(motes);
  animated.motes = motes;

  // --- per-frame life ---
  const felts = {};
  let feltStyle = 'classic';
  return {
    /** what to click on the slot machines (click one to go play) */
    slotMachines,
    /** what you can't walk through: everything standing on the floor (floorplan.js) */
    colliders: furnitureColliders(),
    /** Swap the felt: any key of FELTS ('classic', 'highroller', …). */
    setFelt(style) {
      const f = animated.felt;
      if (!f || style === feltStyle || !FELTS[style]) return;
      felts[feltStyle] ??= f.material.map;
      f.material.map = felts[style] ??= feltTexture(renderer, style);
      f.material.needsUpdate = true;
      feltStyle = style;
    },
    update(t, dt) {
      animated.toppers.forEach((m, i) => {
        // marquee blink: mostly on, with a quick chase flicker
        const v = 0.75 + 0.25 * Math.sin(t * 6 + i * 1.3);
        m.color.setScalar(Math.sin(t * 1.7 + i) > 0.92 ? 0.35 : v);
      });
      animated.beam.material.opacity = 0.085 + 0.02 * Math.sin(t * 0.8);
      const p = animated.motes.geometry.attributes.position;
      for (let i = 0; i < p.count; i++) {
        let y = p.getY(i) + dt * 0.25;
        if (y > 14) y = 0;
        p.setY(i, y);
        p.setX(i, p.getX(i) + Math.sin(t * 0.3 + i) * dt * 0.05);
      }
      p.needsUpdate = true;
    },
  };
}
