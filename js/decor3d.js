// 🏨 The casino's furnishings: carpet, damask wallpaper, mahogany panelling, coffered ceilings,
// brass, marble, chandeliers, palms, the bar. Painted once (canvases, made the first time anybody
// asks for them, then kept) and built into a handful of merged meshes, so a whole room of trim
// costs a few draw calls instead of a few hundred.
//
// Sizes are in the hall's units (hall3d.js: your eyes are 14.8 above the carpet, so 1 unit is about
// 11 cm). A room in its own units can still use it all: build it in hall units inside a scaled group.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const TAU = Math.PI * 2;
export const WAIN = 10; // the wood panelling, floor to dado rail (about a metre)
export const CARPET_TILE = 36; // one repeat of the carpet: four medallions across, about 4 m

// ---------- the paintings (canvases, made once) ----------
// a seeded random, so the carpet's the same pattern every visit
function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
}

const PAINT = {
  // 🟥 casino carpet: busy on purpose (it hides the spilled drinks and keeps you from looking down
  // at your watch), and small: a medallion about half a metre across in a gold-edged navy trellis,
  // on a dark wine ground. Quiet colours: from eye height it's a texture, not a row of dinner plates
  carpet: [512, 512, (g, W, H) => {
    const r = rng(7);
    g.fillStyle = '#22060c';
    g.fillRect(0, 0, W, H);
    // the weave
    for (let i = 0; i < 16000; i++) {
      g.fillStyle = r() < 0.62 ? 'rgba(0,0,0,0.26)' : 'rgba(255,170,110,0.045)';
      g.fillRect(r() * W, r() * H, 2, 2);
    }
    const C = 128;
    const diag = (off, width, style) => {
      g.strokeStyle = style;
      g.lineWidth = width;
      g.beginPath();
      for (let i = -W; i <= W * 2; i += C) {
        g.moveTo(i + off, 0);
        g.lineTo(i + off + H, H);
        g.moveTo(i + off, 0);
        g.lineTo(i + off - H, H);
      }
      g.stroke();
    };
    diag(0, 10, '#0d1430');
    diag(-6, 1.5, 'rgba(170,126,58,0.5)');
    diag(6, 1.5, 'rgba(170,126,58,0.5)');
    // the medallions, in the diamonds between the bands (drawn wrapped, so the tile repeats clean)
    const medallion = (x, y, alt) => {
      g.fillStyle = alt ? '#0f2a2e' : '#141a3a';
      g.beginPath();
      g.arc(x, y, 26, 0, TAU);
      g.fill();
      g.strokeStyle = '#8a6a30';
      g.lineWidth = 2.5;
      g.stroke();
      g.lineWidth = 1;
      g.beginPath();
      g.arc(x, y, 19, 0, TAU);
      g.stroke();
      g.fillStyle = alt ? '#4a1222' : '#553818';
      for (let p = 0; p < 8; p++) {
        g.save();
        g.translate(x, y);
        g.rotate((p / 8) * TAU);
        g.beginPath();
        g.ellipse(0, -10, 3.4, 7.5, 0, 0, TAU);
        g.fill();
        g.restore();
      }
      g.fillStyle = '#9a7a38';
      g.beginPath();
      g.arc(x, y, 3.5, 0, TAU);
      g.fill();
      // a ring of little gold dots round it
      g.fillStyle = 'rgba(150,114,50,0.8)';
      for (let p = 0; p < 12; p++) {
        g.beginPath();
        g.arc(x + Math.cos((p / 12) * TAU) * 33, y + Math.sin((p / 12) * TAU) * 33, 1.7, 0, TAU);
        g.fill();
      }
    };
    const star = (x, y, s) => {
      g.fillStyle = '#86682e';
      g.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU;
        const rr = i % 2 ? s * 0.32 : s;
        g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
      }
      g.fill();
    };
    for (let ox = -W; ox <= W; ox += W)
      for (let oy = -H; oy <= H; oy += H)
        for (let a = 0; a < 4; a++)
          for (let b = 0; b < 4; b++) {
            medallion(ox + 64 + a * C, oy + b * C, (a + b) % 2);
            medallion(ox + a * C, oy + 64 + b * C, (a + b + 1) % 2);
            star(ox + a * C, oy + b * C, 8);
            star(ox + 64 + a * C, oy + 64 + b * C, 8);
          }
  }],
  // 🟫 damask wallpaper: wine red, a gold ogee lattice and a fleur in every cell
  damask: [256, 256, (g, W, H) => {
    const bg = g.createLinearGradient(0, 0, W, 0);
    bg.addColorStop(0, '#3e0c1a');
    bg.addColorStop(0.5, '#4c1020');
    bg.addColorStop(1, '#3e0c1a');
    g.fillStyle = bg;
    g.fillRect(0, 0, W, H);
    g.strokeStyle = 'rgba(214,170,90,0.32)';
    g.fillStyle = 'rgba(214,170,90,0.26)';
    g.lineWidth = 3;
    for (let ox = 0; ox <= W; ox += 128)
      for (let oy = 0; oy <= H; oy += 128) {
        // the ogee: S-curves from cell corner to cell corner
        g.beginPath();
        g.moveTo(ox, oy - 64);
        g.bezierCurveTo(ox + 40, oy - 40, ox + 24, oy - 10, ox + 64, oy);
        g.bezierCurveTo(ox + 24, oy + 10, ox + 40, oy + 40, ox, oy + 64);
        g.bezierCurveTo(ox - 40, oy + 40, ox - 24, oy + 10, ox - 64, oy);
        g.bezierCurveTo(ox - 24, oy - 10, ox - 40, oy - 40, ox, oy - 64);
        g.stroke();
        // the fleur in the middle of the next cell over
        const fx = ox + 64;
        const fy = oy + 64;
        g.beginPath();
        g.ellipse(fx, fy - 10, 5, 16, 0, 0, TAU);
        g.ellipse(fx - 11, fy + 2, 4, 11, -0.9, 0, TAU);
        g.ellipse(fx + 11, fy + 2, 4, 11, 0.9, 0, TAU);
        g.fill();
        g.fillRect(fx - 9, fy + 12, 18, 3);
      }
  }],
  // 🪵 mahogany wainscot: one raised panel per tile, with a thin gold inlay
  panel: [256, 256, (g, W, H) => {
    const r = rng(3);
    g.fillStyle = '#3a170a';
    g.fillRect(0, 0, W, H);
    for (let i = 0; i < 120; i++) {
      g.strokeStyle = r() < 0.6 ? `rgba(15,5,0,${0.2 + r() * 0.25})` : `rgba(140,70,35,${0.08 + r() * 0.1})`;
      g.lineWidth = 1 + r() * 1.5;
      const y = r() * H;
      g.beginPath();
      g.moveTo(0, y);
      for (let x = 0; x <= W; x += 32) g.lineTo(x, y + Math.sin(x * 0.03 + i) * 3);
      g.stroke();
    }
    const p = g.createLinearGradient(0, 30, 0, 226);
    p.addColorStop(0, 'rgba(120,55,25,0.5)');
    p.addColorStop(1, 'rgba(60,25,10,0.3)');
    g.fillStyle = p;
    g.fillRect(30, 30, 196, 196);
    g.lineWidth = 5;
    g.strokeStyle = 'rgba(255,205,160,0.22)'; // the bevel catching the light
    g.beginPath();
    g.moveTo(30, 226);
    g.lineTo(30, 30);
    g.lineTo(226, 30);
    g.stroke();
    g.strokeStyle = 'rgba(0,0,0,0.5)';
    g.beginPath();
    g.moveTo(226, 30);
    g.lineTo(226, 226);
    g.lineTo(30, 226);
    g.stroke();
    g.strokeStyle = 'rgba(217,171,82,0.55)';
    g.lineWidth = 2;
    g.strokeRect(46, 46, 164, 164);
  }],
  // 🪵 boards: the saloon's walls, the sports bar's floor
  planks: [256, 256, (g, W, H) => {
    const r = rng(11);
    const n = 4;
    const bw = W / n;
    for (let i = 0; i < n; i++) {
      g.fillStyle = `hsl(${22 + r() * 8}, ${45 + r() * 15}%, ${18 + r() * 9}%)`;
      g.fillRect(i * bw, 0, bw, H);
      for (let k = 0; k < 26; k++) {
        g.strokeStyle = r() < 0.5 ? 'rgba(0,0,0,0.25)' : 'rgba(255,190,120,0.08)';
        g.lineWidth = 1;
        const x = i * bw + r() * bw;
        g.beginPath();
        g.moveTo(x, 0);
        g.bezierCurveTo(x + r() * 6 - 3, H * 0.3, x + r() * 6 - 3, H * 0.7, x + r() * 4 - 2, H);
        g.stroke();
      }
      g.fillStyle = 'rgba(0,0,0,0.6)';
      g.fillRect(i * bw, 0, 3, H);
      // a butt joint somewhere along each board, and its nails
      const j = r() * H;
      g.fillRect(i * bw, j, bw, 2);
      g.fillStyle = 'rgba(20,12,8,0.9)';
      for (const y of [j - 6, j + 8]) for (const x of [i * bw + 10, (i + 1) * bw - 10]) g.fillRect(x, (y + H) % H, 3, 3);
    }
  }],
  // 🧱 the sports bar's brick
  brick: [256, 256, (g, W, H) => {
    const r = rng(5);
    g.fillStyle = '#2a2220';
    g.fillRect(0, 0, W, H);
    for (let y = 0; y < H; y += 32)
      for (let x = (y / 32) % 2 ? -32 : 0; x < W; x += 64) {
        g.fillStyle = `hsl(${6 + r() * 14}, ${38 + r() * 18}%, ${17 + r() * 12}%)`;
        g.fillRect(x + 2, y + 2, 60, 28);
        g.fillStyle = `rgba(0,0,0,${r() * 0.25})`;
        g.fillRect(x + 2, y + 2 + r() * 20, 60, 8);
      }
  }],
  // 🏛️ a coffer of the ceiling: wood surround, gold edge, a warm recessed downlight in the middle
  coffer: [256, 256, (g, W, H) => {
    g.fillStyle = '#2a120a';
    g.fillRect(0, 0, W, H);
    const rec = g.createRadialGradient(128, 128, 10, 128, 128, 140);
    // (warm plaster in the recess, not a black hole: the light from the lamp washes it)
    rec.addColorStop(0, '#7a4630');
    rec.addColorStop(1, '#2c1610');
    g.fillStyle = rec;
    g.fillRect(22, 22, 212, 212);
    g.strokeStyle = '#c9953f';
    g.lineWidth = 4;
    g.strokeRect(22, 22, 212, 212);
    g.strokeStyle = 'rgba(217,171,82,0.35)';
    g.lineWidth = 2;
    g.strokeRect(42, 42, 172, 172);
    g.fillStyle = '#b8873a';
    g.beginPath();
    g.arc(128, 128, 22, 0, TAU);
    g.fill();
    g.fillStyle = '#fff1d0';
    g.beginPath();
    g.arc(128, 128, 15, 0, TAU);
    g.fill();
  }],
  // …and what of it glows: the lamp and the light it throws round the recess
  cofferGlow: [256, 256, (g) => {
    g.fillStyle = '#000';
    g.fillRect(0, 0, 256, 256);
    const halo = g.createRadialGradient(128, 128, 14, 128, 128, 110);
    halo.addColorStop(0, 'rgba(255,200,140,0.7)');
    halo.addColorStop(1, 'rgba(255,200,140,0)');
    g.fillStyle = halo;
    g.fillRect(0, 0, 256, 256);
    g.fillStyle = '#fff';
    g.beginPath();
    g.arc(128, 128, 15, 0, TAU);
    g.fill();
  }],
  // ⚫ black marble, grey and gold veins: the pilasters, the bar top
  marble: [256, 256, (g, W, H) => {
    const r = rng(19);
    g.fillStyle = '#141216';
    g.fillRect(0, 0, W, H);
    for (let i = 0; i < 22; i++) {
      g.strokeStyle = i % 5 === 0 ? 'rgba(217,171,82,0.45)' : `rgba(220,215,205,${0.1 + r() * 0.2})`;
      g.lineWidth = 0.6 + r() * 1.8;
      let x = r() * W;
      let y = 0;
      g.beginPath();
      g.moveTo(x, y);
      while (y < H) {
        x += r() * 30 - 15;
        y += 10 + r() * 20;
        g.lineTo(x, y);
      }
      g.stroke();
    }
  }],
  // 🏯 warm stone blocks: Dragon Rush's courtyard walls
  stone: [256, 256, (g, W, H) => {
    const r = rng(23);
    g.fillStyle = '#2a1814';
    g.fillRect(0, 0, W, H);
    for (let y = 0; y < H; y += 64)
      for (let x = (y / 64) % 2 ? -64 : 0; x < W; x += 128) {
        g.fillStyle = `hsl(${10 + r() * 14}, ${22 + r() * 12}%, ${22 + r() * 10}%)`;
        g.fillRect(x + 3, y + 3, 122, 58);
        for (let k = 0; k < 40; k++) {
          g.fillStyle = `rgba(0,0,0,${r() * 0.15})`;
          g.fillRect(x + 3 + r() * 118, y + 3 + r() * 54, 4, 4);
        }
      }
  }],
  // ⬜ the kitchen's subway tile
  tile: [256, 256, (g, W, H) => {
    g.fillStyle = '#9aa0a2';
    g.fillRect(0, 0, W, H);
    for (let y = 0; y < H; y += 32)
      for (let x = (y / 32) % 2 ? -32 : 0; x < W; x += 64) {
        const t = g.createLinearGradient(0, y, 0, y + 30);
        t.addColorStop(0, '#f4f6f4');
        t.addColorStop(1, '#d8dcda');
        g.fillStyle = t;
        g.fillRect(x + 2, y + 2, 60, 28);
      }
  }],
  // 🚫 staff only: bare painted block
  concrete: [256, 256, (g, W, H) => {
    const r = rng(29);
    g.fillStyle = '#4a4a50';
    g.fillRect(0, 0, W, H);
    for (let i = 0; i < 3000; i++) {
      g.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '255,255,255'},${r() * 0.06})`;
      g.fillRect(r() * W, r() * H, 3, 3);
    }
    g.fillStyle = 'rgba(0,0,0,0.25)';
    for (let y = 0; y < H; y += 64) g.fillRect(0, y, W, 2);
    for (let x = 0; x < W; x += 128) g.fillRect(x, 0, 2, H);
  }],
  // a soft round glow (sconces on the wall, lamp light pooling)
  glow: [64, 64, (g) => {
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.3, 'rgba(255,255,255,0.5)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 64, 64);
  }],
};

const canvases = new Map();
/** The painted canvas called `name` (painted the first time it's asked for). */
export function painted(name) {
  let c = canvases.get(name);
  if (!c) {
    const [w, h, draw] = PAINT[name];
    c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    draw(c.getContext('2d'), w, h);
    canvases.set(name, c);
  }
  return c;
}
/** A fresh texture of a painting (its own: the room that owns it can throw it away). */
export function texture(name, { repeat = null } = {}) {
  const t = new THREE.CanvasTexture(painted(name));
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8; // (three clamps it to what the GPU can do)
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (repeat) t.repeat.set(repeat[0], repeat[1]);
  return t;
}

// ---------- the materials ----------
const std = (o) => new THREE.MeshStandardMaterial(o);
const MAKE = {
  paper: () => std({ map: texture('damask'), roughness: 0.85, metalness: 0.05 }),
  panel: () => std({ map: texture('panel'), roughness: 0.42, metalness: 0.05 }),
  wood: () => std({ color: 0x2a1209, roughness: 0.38, metalness: 0.05 }),
  gold: () => std({ color: 0xd9ab52, metalness: 1, roughness: 0.28 }),
  iron: () => std({ color: 0x1c1714, metalness: 0.6, roughness: 0.5 }),
  marble: () => std({ map: texture('marble'), roughness: 0.16, metalness: 0.1 }),
  leather: () => std({ color: 0x5a0f1c, roughness: 0.5 }),
  velvet: () => std({ color: 0x8a0f24, roughness: 0.8 }),
  planks: () => std({ map: texture('planks'), roughness: 0.75 }),
  rafters: () => std({ map: texture('planks'), color: 0x9a8070, roughness: 0.85 }),
  brick: () => std({ map: texture('brick'), roughness: 0.95 }),
  stone: () => std({ map: texture('stone'), roughness: 0.9 }),
  tile: () => std({ map: texture('tile'), roughness: 0.25 }),
  concrete: () => std({ map: texture('concrete'), roughness: 0.95 }),
  carpet: () => std({ map: texture('carpet'), color: 0xd8c8c0, roughness: 1 }),
  coffer: () => std({ map: texture('coffer'), emissiveMap: texture('cofferGlow'), emissive: 0xffd9a8, emissiveIntensity: 1.1, roughness: 0.7 }),
  mirror: () => std({ color: 0x2c2428, metalness: 1, roughness: 0.1 }),
  trunk: () => std({ color: 0x4a3420, roughness: 0.9 }),
  barrel: () => std({ color: 0x6a3e1c, roughness: 0.7 }),
  leaf: () => std({ color: 0x2c6a2a, roughness: 0.6 }),
  // the slot banks' black lacquer: end caps, spines, the carousel's tower
  lacquer: () => std({ color: 0x15111c, metalness: 0.55, roughness: 0.28 }),
  // painted things in many colours, lit like anything else (chips in a tray): colour per vertex
  paint: () => std({ vertexColors: true, roughness: 0.45 }),
  // things that shine by themselves: bulbs, neon, lamp shades (their colour is per vertex)
  lamp: () => new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
  // the light they throw: soft additive glows painted on walls, under shelves
  glow: () => new THREE.MeshBasicMaterial({ map: texture('glow'), vertexColors: true, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }),
  // instanced
  bottle: () => std({ roughness: 0.1, metalness: 0.25 }),
  drop: () => std({ color: 0xfff6e0, emissive: 0xffd890, emissiveIntensity: 0.8, metalness: 0.2, roughness: 0.05 }),
};
const COLORED = new Set(['lamp', 'glow', 'paint']);
// how many units one repeat of each painting covers: [u, v, u offset, v offset]
const UV = {
  paper: [16, 16],
  panel: [10, WAIN, 0, -8], // (one raised panel a metre wide, floor to rail: the hall's carpet is at y = -8)
  planks: [12, 12],
  rafters: [12, 12],
  brick: [14, 14],
  stone: [18, 18],
  tile: [6, 6],
  concrete: [24, 24],
  carpet: [CARPET_TILE, CARPET_TILE], // (a medallion about half a metre across)
  coffer: [16, 16, -96, -64], // (lined up with the hall's grid of downlights)
  marble: [10, 10],
};
const INSTANCE = {
  bottle: () => {
    const body = new THREE.CylinderGeometry(0.3, 0.36, 1.9, 8).translate(0, 0.95, 0);
    const neck = new THREE.CylinderGeometry(0.1, 0.22, 0.9, 8).translate(0, 2.3, 0);
    return mergeGeometries([body, neck]);
  },
  drop: () => new THREE.OctahedronGeometry(0.32, 0),
};

/**
 * A set of the casino's materials, each made the first time it's used. One set per scene that owns
 * them (a room that's thrown away disposes its own; the hall's are never thrown away).
 */
export function materialSet() {
  const made = {};
  return new Proxy(made, { get: (o, k) => (o[k] ??= MAKE[k]?.()) });
}

// UVs from where each face actually is, so patterns run on across pieces and never stretch
function worldUV(geo, [su, sv, ou = 0, ov = 0]) {
  const p = geo.attributes.position;
  const n = geo.attributes.normal;
  const uv = geo.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i));
    const ay = Math.abs(n.getY(i));
    const az = Math.abs(n.getZ(i));
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    if (ay >= ax && ay >= az) uv.setXY(i, (x - ou) / su, (z - ov) / sv);
    else if (ax >= az) uv.setXY(i, (z - ou) / su, (y - ov) / sv);
    else uv.setXY(i, (x - ou) / su, (y - ov) / sv);
  }
  uv.needsUpdate = true;
}

const m4 = new THREE.Matrix4();
const q4 = new THREE.Quaternion();
const s4 = new THREE.Vector3();
const p4 = new THREE.Vector3();
const e4 = new THREE.Euler();

/**
 * A pile of static pieces, sorted by material and merged: build() turns it into one mesh per
 * material (and one InstancedMesh per kind of instanced thing).
 */
export class Kit {
  constructor() {
    this.parts = {};
    this.inst = {};
  }
  /** Add a geometry (in place: it's the kit's now). color: for the glowing ones. m: a Matrix4 first. */
  add(key, geo, color, m) {
    if (m) geo.applyMatrix4(m);
    if (!geo.index) geo.setIndex([...Array(geo.attributes.position.count).keys()]);
    if (UV[key]) worldUV(geo, UV[key]);
    if (COLORED.has(key)) {
      const c = new THREE.Color(color ?? 0xffffff);
      const n = geo.attributes.position.count;
      const a = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
      geo.setAttribute('color', new THREE.BufferAttribute(a, 3));
    }
    (this.parts[key] ??= []).push(geo);
    return geo;
  }
  /** A box w × h × d centred on (x, y, z) (then through m, if given). */
  box(key, w, h, d, x, y, z, color, m) {
    return this.add(key, new THREE.BoxGeometry(w, h, d).translate(x, y, z), color, m);
  }
  /** One of an instanced kind ('bottle', 'drop') at a position, turn and scale. */
  instance(key, x, y, z, { ry = 0, sx = 1, sy = 1, sz = 1, color = null, m = null } = {}) {
    m4.compose(p4.set(x, y, z), q4.setFromEuler(e4.set(0, ry, 0)), s4.set(sx, sy, sz));
    if (m) m4.premultiply(m);
    (this.inst[key] ??= []).push({ matrix: m4.clone(), color });
  }
  /** Into the scene: one mesh per material. mats: a materialSet(). */
  build(parent, mats) {
    const out = [];
    for (const [key, list] of Object.entries(this.parts)) {
      const geo = list.length === 1 ? list[0] : mergeGeometries(list, false);
      if (!geo) continue;
      if (list.length > 1) list.forEach((g) => g.dispose());
      geo.computeBoundingSphere();
      const m = new THREE.Mesh(geo, mats[key]);
      m.matrixAutoUpdate = false;
      m.updateMatrix();
      parent.add(m);
      out.push(m);
    }
    for (const [key, list] of Object.entries(this.inst)) {
      const im = new THREE.InstancedMesh(INSTANCE[key](), mats[key], list.length);
      const c = new THREE.Color();
      list.forEach((it, i) => {
        im.setMatrixAt(i, it.matrix);
        if (it.color != null) im.setColorAt(i, c.set(it.color));
      });
      im.computeBoundingSphere();
      parent.add(im);
      out.push(im);
    }
    this.parts = {};
    this.inst = {};
    return out;
  }
}

/** A frame on the floor: origin at (x, floor, z), its +z turned to point along (fx, fz). */
export function frame(x, floor, z, fx, fz) {
  return new THREE.Matrix4().makeRotationY(Math.atan2(fx, fz)).setPosition(x, floor, z);
}

// ---------- walls ----------
/**
 * How each kind of room is dressed.
 * upper/lower: the wall above and below the dado rail · base: the skirting · trim: the rail ·
 * crown: a moulded cornice · pilasters / posts: between the bays · lights: 'sconce' | 'lantern' ·
 * floor / ceil: what's underfoot and overhead (rooms) · beams: rafters across the ceiling
 */
export const THEMES = {
  casino: { upper: 'paper', lower: 'panel', base: 'wood', trim: 'gold', crown: true, pilasters: true, lights: 'sconce', floor: 'carpet', ceil: 'coffer' },
  plain: { upper: 'paper', lower: 'panel', base: 'wood', trim: 'gold', crown: true, floor: 'carpet', ceil: 'coffer' },
  bar: { upper: 'brick', lower: 'planks', base: 'wood', trim: 'wood', floor: 'planks', ceil: 'rafters', beams: true },
  saloon: { upper: 'planks', lower: 'panel', base: 'wood', trim: 'wood', posts: true, lights: 'lantern', floor: 'planks', ceil: 'rafters', beams: true },
  court: { upper: 'stone', lower: 'stone', base: 'wood', trim: 'gold', lights: 'lantern', floor: 'stone', ceil: 'rafters' },
  service: { upper: 'concrete', base: 'wood', floor: 'concrete', ceil: 'concrete' },
  tile: { upper: 'tile', base: 'wood', trim: 'wood', floor: 'tile', ceil: 'concrete' },
};
const T = 2; // a wall's thickness

/**
 * One straight run of wall (along x or z) from (ax, az) to (bx, bz), dressed on the side facing
 * n = [nx, nz] (into its room).
 * @param gaps  [[centre, width]] archways through it (the wall carries on over them from `door` up)
 * @param skin  another wall already stands on this line (the hall's): just a facing on our side
 * @param cove  a colour for the hidden neon under the cornice (null: none)
 * @param keep  [[from, to]] stretches along it to keep clear of pilasters and lights (a bar's there)
 * @returns colliders ({ rect }) for its solid parts
 */
export function wallRun(kit, { ax, az, bx, bz, floor, h, n, theme, gaps = [], door = 22, skin = false, cove = null, keep = [] }) {
  const th = THEMES[theme] || THEMES.plain;
  const alongX = Math.abs(bx - ax) > Math.abs(bz - az);
  const a = alongX ? Math.min(ax, bx) : Math.min(az, bz);
  const b = alongX ? Math.max(ax, bx) : Math.max(az, bz);
  const fixed = alongX ? az : ax;
  const nn = Math.sign(alongX ? n[1] : n[0]) || 1;
  const colliders = [];
  const F = T / 2 + (skin ? 0.3 : 0); // where the dressing starts: the wall's face
  // a slab along the wall: u0..u1 along it, y0..y1 up it, from `off` out to off + depth
  const slab = (key, u0, u1, y0, y1, off, depth, color) => {
    if (u1 - u0 < 0.01 || y1 - y0 < 0.01) return;
    const c = fixed + nn * (off + depth / 2);
    const cu = (u0 + u1) / 2;
    const cy = floor + (y0 + y1) / 2;
    if (alongX) kit.box(key, u1 - u0, y1 - y0, depth, cu, cy, c, color);
    else kit.box(key, depth, y1 - y0, u1 - u0, c, cy, cu, color);
  };
  // a soft glow painted on the wall at u, y
  const glowAt = (u, y, size, color) => {
    const g = new THREE.PlaneGeometry(size, size);
    const nx = alongX ? 0 : nn;
    const nz = alongX ? nn : 0;
    g.rotateY(Math.atan2(nx, nz));
    const c = fixed + nn * (F + 0.12);
    g.translate(alongX ? u : c, floor + y, alongX ? c : u);
    kit.add('glow', g, color);
  };
  const core = (u0, u1, y0, y1) => (skin ? slab(th.upper, u0, u1, y0, y1, T / 2, 0.3) : slab(th.upper, u0, u1, y0, y1, -T / 2, T));
  const top = (u0, u1) => {
    if (th.crown) {
      slab('wood', u0, u1, h - 2.4, h - 0.3, F, 1.3);
      slab(th.trim || 'gold', u0, u1, h - 2.9, h - 2.4, F, 1.55);
    } else slab('wood', u0, u1, h - 1.4, h, F, 0.7);
    if (cove != null) slab('lamp', u0, u1, h - (th.crown ? 3.35 : 1.75), h - (th.crown ? 3.05 : 1.45), F, 0.3, cove);
  };

  const segment = (u0, u1) => {
    core(u0, u1, 0, h);
    if (th.lower && th.lower !== th.upper) slab(th.lower, u0, u1, 0, WAIN, F, 0.35);
    if (th.base) slab(th.base, u0, u1, 0, 1.3, F, 0.6);
    if (th.trim) slab(th.trim, u0, u1, WAIN - 0.15, WAIN + 0.45, F, 0.7);
    top(u0, u1);
    // the bays: pilasters (or plain posts), and a light in the middle of each bay
    const len = u1 - u0;
    if (len < 12) return;
    const count = Math.max(0, Math.floor((len - 14) / 26) + 1);
    const spots = [];
    for (let i = 0; i < count; i++) spots.push(count === 1 ? (u0 + u1) / 2 : u0 + 7 + ((len - 14) * i) / (count - 1));
    const clear = (u, r) => !keep.some(([k0, k1]) => u + r > k0 && u - r < k1);
    for (const p of spots) {
      if (!clear(p, 2)) continue;
      if (th.pilasters) {
        slab('wood', p - 1.7, p + 1.7, 0, 2.6, F, 1.25);
        slab('gold', p - 1.4, p + 1.4, 2.6, 3.0, F, 0.95);
        slab('marble', p - 1.25, p + 1.25, 3.0, h - 4.3, F, 0.85);
        slab('gold', p - 1.7, p + 1.7, h - 4.3, h - 3.2, F, 1.35);
      } else if (th.posts) {
        slab('wood', p - 1.1, p + 1.1, 0, h, F, 1.1);
      }
    }
    if (!th.lights) return;
    const bays = spots.length > 1 ? spots.slice(1).map((p, i) => (p + spots[i]) / 2) : [(u0 + u1) / 2];
    if (spots.length > 1 && len > 40) bays.push(u0 + 3.5, u1 - 3.5); // (no dark ends)
    for (const m of bays) {
      if (!clear(m, 1.5) || m < u0 + 2 || m > u1 - 2) continue;
      if (th.lights === 'sconce') {
        slab('gold', m - 0.55, m + 0.55, 17.4, 20.4, F, 0.25);
        slab('gold', m - 0.12, m + 0.12, 18.6, 19.6, F, 0.95);
        slab('lamp', m - 0.75, m + 0.75, 19.5, 21.3, F + 0.35, 1.1, 0xffd49a);
        glowAt(m, 20.4, 10, 0xffa850);
      } else {
        slab('iron', m - 0.1, m + 0.1, 20.6, 21, F, 0.9);
        slab('iron', m - 0.75, m + 0.75, 20.3, 20.8, F + 0.3, 1.5);
        slab('lamp', m - 0.5, m + 0.5, 18.4, 20.3, F + 0.55, 0.95, 0xffa040);
        slab('iron', m - 0.7, m + 0.7, 18.0, 18.4, F + 0.35, 1.35);
        glowAt(m, 19.4, 11, 0xff8a30);
      }
    }
  };

  let u = a;
  for (const [c, w] of [...gaps].sort((p, q) => p[0] - q[0])) {
    const g0 = Math.max(a, c - w / 2);
    const g1 = Math.min(b, c + w / 2);
    if (g0 > u) {
      segment(u, g0);
      if (!skin) colliders.push(rectAlong(alongX, u, g0, fixed));
    }
    // over the archway
    core(g0, g1, door, h);
    if (h - door > 4) top(g0, g1);
    u = g1;
  }
  if (u < b) {
    segment(u, b);
    if (!skin) colliders.push(rectAlong(alongX, u, b, fixed));
  }
  return colliders;
}
const rectAlong = (alongX, u0, u1, fixed) => {
  const c = (u0 + u1) / 2;
  const l = (u1 - u0) / 2;
  return { rect: alongX ? [c, fixed, l, T / 2, 0.01] : [fixed, c, T / 2, l, 0.01] };
};

/** A room's floor and ceiling (the room's own floor, where it has one, sits a hair above). */
export function floorAndCeiling(kit, { x0, z0, x1, z1, floor, h, theme, ceiling = true }) {
  const th = THEMES[theme] || THEMES.plain;
  const w = x1 - x0;
  const d = z1 - z0;
  const cx = (x0 + x1) / 2;
  const cz = (z0 + z1) / 2;
  if (th.floor) kit.add(th.floor, new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2).translate(cx, floor - 0.06, cz));
  if (!ceiling || !th.ceil) return;
  kit.add(th.ceil, new THREE.PlaneGeometry(w, d).rotateX(Math.PI / 2).translate(cx, floor + h, cz));
  if (th.beams) beams(kit, { x0, z0, x1, z1, top: floor + h, step: 20, key: 'wood', w: 1.8, d: 2.6, gold: false });
}

/** A grid of beams under a ceiling, every `step` (x and z), with a gold line along their undersides. */
export function beams(kit, { x0, z0, x1, z1, top, step, key = 'wood', w = 1.4, d = 2.2, gold = true, ox = x0, oz = z0 }) {
  for (let x = ox + Math.ceil((x0 - ox) / step) * step; x <= x1 + 0.01; x += step) {
    if (x <= x0 + 0.5 || x >= x1 - 0.5) continue;
    kit.box(key, w, d, z1 - z0, x, top - d / 2, (z0 + z1) / 2);
    if (gold) kit.box('gold', w * 0.35, 0.15, z1 - z0, x, top - d - 0.07, (z0 + z1) / 2);
  }
  for (let z = oz + Math.ceil((z0 - oz) / step) * step; z <= z1 + 0.01; z += step) {
    if (z <= z0 + 0.5 || z >= z1 - 0.5) continue;
    kit.box(key, x1 - x0, d * 0.92, w, (x0 + x1) / 2, top - d * 0.46, z);
    if (gold) kit.box('gold', x1 - x0, 0.15, w * 0.35, (x0 + x1) / 2, top - d * 0.92 - 0.07, z);
  }
}

// ---------- the furniture (hall units; m: a frame() to put it where it goes) ----------
/** A crystal chandelier hanging from `top` over (x, z): gold rings, candle bulbs, crystal drops. */
export function chandelier(kit, x, top, z, k = 1) {
  kit.add('gold', new THREE.CylinderGeometry(0.12 * k, 0.12 * k, 5 * k, 8).translate(x, top - 2.5 * k, z));
  kit.add('gold', new THREE.CylinderGeometry(1.2 * k, 0.2 * k, 0.8 * k, 16).translate(x, top - 0.4 * k, z)); // the ceiling rose
  for (const [r, y] of [[7, -9], [4.6, -6.8], [2.4, -4.8]]) {
    kit.add('gold', new THREE.TorusGeometry(r * k, 0.18 * k, 6, 48).rotateX(Math.PI / 2).translate(x, top + y * k, z));
    // arms from the stem out to the ring
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU + 0.4;
      kit.add('gold', new THREE.CylinderGeometry(0.07 * k, 0.07 * k, r * k, 6).rotateZ(Math.PI / 2).rotateY(-a).translate(x + Math.cos(a) * r * k * 0.5, top + y * k, z + Math.sin(a) * r * k * 0.5));
    }
    const n = Math.round(r * 4);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU;
      const px = x + Math.cos(a) * r * k;
      const pz = z + Math.sin(a) * r * k;
      kit.instance('drop', px, top + (y - 0.9) * k, pz, { sx: k, sy: 2 * k, sz: k });
      if (i % 2 === 0) kit.add('lamp', new THREE.SphereGeometry(0.3 * k, 8, 6).translate(px, top + (y + 0.4) * k, pz), 0xfff0c8);
    }
  }
  kit.add('gold', new THREE.CylinderGeometry(0.1 * k, 0.1 * k, 6 * k, 8).translate(x, top - 7.5 * k, z)); // the stem
  kit.add('lamp', new THREE.SphereGeometry(0.9 * k, 12, 10).translate(x, top - 10.3 * k, z), 0xffe6b0);
}

/** A potted palm in a brass planter. */
export function palm(kit, x, floor, z, k = 1, seed = 1) {
  const r = rng(seed);
  kit.add('gold', new THREE.CylinderGeometry(2.2 * k, 1.6 * k, 4.6 * k, 16).translate(x, floor + 2.3 * k, z));
  kit.add('gold', new THREE.TorusGeometry(2.2 * k, 0.2 * k, 6, 24).rotateX(Math.PI / 2).translate(x, floor + 4.6 * k, z));
  kit.add('trunk', new THREE.CylinderGeometry(0.35 * k, 0.6 * k, 11 * k, 8).translate(x, floor + 10 * k, z));
  for (const [n, tilt, len] of [[9, 1.25, 9], [6, 0.7, 7]]) {
    for (let i = 0; i < n; i++) {
      const g = new THREE.ConeGeometry(1.3 * k, len * k, 4, 1).scale(1, 1, 0.2).translate(0, (len / 2) * k, 0);
      g.rotateX(tilt + r() * 0.3);
      g.rotateY((i / n) * TAU + r() * 0.4);
      kit.add('leaf', g.translate(x, floor + 15.3 * k, z));
    }
  }
}

/** A bar stool: brass pole and foot ring, a red leather seat. */
export function stool(kit, x, floor, z, k = 1) {
  kit.add('gold', new THREE.CylinderGeometry(1.3 * k, 1.5 * k, 0.3 * k, 16).translate(x, floor + 0.15 * k, z));
  kit.add('gold', new THREE.CylinderGeometry(0.22 * k, 0.22 * k, 7.4 * k, 8).translate(x, floor + 3.9 * k, z));
  kit.add('gold', new THREE.TorusGeometry(1.0 * k, 0.1 * k, 6, 20).rotateX(Math.PI / 2).translate(x, floor + 2.8 * k, z));
  kit.add('leather', new THREE.CylinderGeometry(1.5 * k, 1.35 * k, 0.9 * k, 18).translate(x, floor + 8 * k, z));
}

const BOTTLES = [0x7a4a12, 0x1f5a2a, 0xd8d0c0, 0x2a3f8a, 0x8a1424, 0xb8862a, 0x3a1a08];
/** The back bar: a cabinet, a mirror, three lit shelves of bottles. m: frame() at the wall's face, +z into the room. */
export function backBar(kit, m, width, { glow = 0x6a3a10 } = {}) {
  const r = rng(Math.round(width * 7));
  const B = (key, w, h, d, x, y, z, c) => kit.box(key, w, h, d, x, y, z, c, m);
  B('panel', width, 9, 2.6, 0, 4.5, 1.3);
  B('marble', width + 0.6, 0.5, 3.0, 0, 9.25, 1.5);
  B('mirror', width - 1, 14, 0.2, 0, 17.5, 0.1);
  B('wood', width + 1, 1.4, 1.2, 0, 25.2, 0.6);
  B('gold', width + 1.1, 0.3, 1.3, 0, 24.4, 0.65);
  for (const sx of [-1, 1]) B('wood', 0.9, 16, 1.9, sx * (width / 2 - 0.2), 17.3, 0.95);
  for (const y of [12.5, 16.5, 20.5]) {
    B('wood', width - 1, 0.35, 1.5, 0, y, 0.95);
    B('lamp', width - 1.4, 0.12, 0.12, 0, y - 0.25, 1.62, 0xffc070);
    for (let x = -width / 2 + 1.3; x < width / 2 - 1.2; x += 0.95 + r() * 0.3) {
      kit.instance('bottle', x, y + 0.18, 0.95, { sy: 0.85 + r() * 0.35, ry: r() * 6, color: BOTTLES[(r() * BOTTLES.length) | 0], m });
    }
  }
  const g = new THREE.PlaneGeometry(width - 1.2, 14).translate(0, 17.5, 0.3);
  kit.add('glow', g, glow, m);
}

/** The bar's counter: panelled front, marble top, a leather bumper and a brass foot rail. m: +z towards the drinkers. */
export function barCounter(kit, m, width) {
  const B = (key, w, h, d, x, y, z) => kit.box(key, w, h, d, x, y, z, undefined, m);
  B('wood', width, 1.2, 2.6, 0, 0.6, 0);
  B('panel', width, 8.8, 2.4, 0, 5.6, 0);
  B('marble', width + 1, 0.6, 3.8, 0, 10.3, 0.3);
  B('leather', width + 1, 0.9, 0.9, 0, 10.2, 2.4);
  B('gold', width + 1.2, 0.18, 4.0, 0, 9.95, 0.3);
  kit.add('gold', new THREE.CylinderGeometry(0.22, 0.22, width - 1, 10).rotateZ(Math.PI / 2).translate(0, 1.6, 2.2), undefined, m);
  for (let x = -width / 2 + 1; x <= width / 2 - 1; x += 6) kit.add('gold', new THREE.CylinderGeometry(0.12, 0.12, 1.2, 6).rotateX(Math.PI / 2).translate(x, 1.6, 1.6), undefined, m);
}

/** A sideboard against a wall: wood, panelled doors, a marble top and two lamps on it. m: +z into the room. */
export function credenza(kit, m, width) {
  const B = (key, w, h, d, x, y, z, c) => kit.box(key, w, h, d, x, y, z, c, m);
  B('wood', width, 7, 2.6, 0, 3.5, 1.3);
  B('panel', width - 0.8, 5.4, 0.1, 0, 3.8, 2.62);
  B('gold', width + 0.5, 0.25, 3.1, 0, 7.05, 1.4);
  B('marble', width + 0.4, 0.45, 3.0, 0, 7.4, 1.4);
  for (const sx of [-1, 1]) {
    const x = sx * (width / 2 - 3);
    kit.add('gold', new THREE.CylinderGeometry(0.35, 0.7, 2.6, 12).translate(x, 8.9, 1.4), undefined, m);
    kit.add('lamp', new THREE.CylinderGeometry(1.0, 1.5, 2.2, 16).translate(x, 11.2, 1.4), 0xffe0b0, m);
    kit.add('glow', new THREE.PlaneGeometry(9, 9).translate(x, 11.2, 0.15), 0xff9a40, m);
  }
}

// ---------- the casino floor (hall3d.js, floorplan.js) ----------
/** A table chair: brass pedestal and foot ring, a padded seat at 0.74 m, a low padded back.
 *  m: frame() at its feet, +z the way you face sat in it (at the table). */
export function chair(kit, m) {
  const G = (geo) => kit.add('gold', geo, undefined, m);
  G(new THREE.CylinderGeometry(1.4, 1.6, 0.3, 16).translate(0, 0.15, 0));
  G(new THREE.CylinderGeometry(0.26, 0.26, 5.3, 8).translate(0, 2.95, 0));
  G(new THREE.TorusGeometry(1.2, 0.1, 6, 20).rotateX(Math.PI / 2).translate(0, 2.5, 0.25));
  kit.box('wood', 3.4, 0.45, 3.3, 0, 5.7, 0, undefined, m);
  kit.box('leather', 3.2, 0.75, 3.1, 0, 6.25, 0.05, undefined, m);
  kit.box('wood', 3.4, 4.4, 0.45, 0, 8.4, -1.5, undefined, m);
  kit.box('leather', 3.0, 3.4, 0.45, 0, 8.6, -1.15, undefined, m);
}

// the outline of a blackjack-style table: the dealer's straight edge along x, the arc out to +z
// (in shape coordinates, which lie down as -z: so the arc's drawn at -y)
function dShape(rx, rz, n = 32) {
  const s = new THREE.Shape();
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI;
    const x = -Math.cos(a) * rx;
    const y = -Math.sin(a) * rz;
    if (i === 0) s.moveTo(x, y);
    else s.lineTo(x, y);
  }
  s.closePath();
  return s;
}
/** The felt of a blackjack-style table, as a flat shape (uv 0..1 over w × d, v = 1 at the dealer). */
export function dFelt(w, d) {
  const g = new THREE.ShapeGeometry(dShape(w / 2, d), 32);
  const p = g.attributes.position;
  const uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) + w / 2) / w, 1 + p.getY(i) / d);
  return g.rotateX(-Math.PI / 2);
}
/**
 * A blackjack-style table, all but its felt (that's printed per game: dFelt()). The dealer's side
 * along x at z = 0, the players' arc out to +z, w across and d deep, the felt `top` above the floor.
 * A padded rail round the arc, a wooden apron, a cabinet base, the dealer's chip tray, a card shoe
 * and a little lit limit sign. m: frame() at the floor.
 */
export function kidneyTable(kit, m, { w = 16, d = 8, top = 7.6 } = {}) {
  const lay = (shape, depth, y) =>
    new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 4 }).rotateX(-Math.PI / 2).translate(0, y, 0);
  kit.add('iron', lay(dShape(w / 2 - 2.6, d - 2.6), 0.9, 0), undefined, m); // the kick
  kit.add('wood', lay(dShape(w / 2 - 2, d - 2), top - 2.3, 0.9), undefined, m); // the cabinet
  kit.add('gold', lay(dShape(w / 2 - 1.85, d - 1.85), 0.25, top - 1.65), undefined, m);
  kit.add('wood', lay(dShape(w / 2 + 0.6, d + 0.6), 1.35, top - 1.4), undefined, m); // the apron
  // the padded rail, round the arc
  const pts = [];
  for (let i = 0; i <= 24; i++) {
    const a = (i / 24) * Math.PI;
    pts.push(new THREE.Vector3(-Math.cos(a) * (w / 2 + 0.2), top + 0.25, Math.sin(a) * (d + 0.2)));
  }
  kit.add('leather', new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.6, 8), undefined, m);
  // the dealer's edge, the chip tray with its stacks, the shoe, the limit sign
  kit.box('wood', w + 1.4, 1.1, 1.5, 0, top - 0.35, -0.55, undefined, m);
  kit.box('gold', w + 1.4, 0.12, 0.25, 0, top + 0.26, 0.12, undefined, m);
  kit.box('iron', 6.2, 0.3, 1.7, 0, top + 0.12, 1.15, undefined, m);
  const CHIPS = [0xc9182b, 0x13894a, 0x1b1b1b, 0x6b2fb3, 0xe0b45c, 0xe9e9e9];
  for (let i = 0; i < 6; i++) {
    for (const z of [0.72, 1.55]) {
      const h = 0.35 + ((i * 7 + z * 10) % 5) * 0.08;
      kit.add('paint', new THREE.CylinderGeometry(0.33, 0.33, h, 10).translate(-2.4 + i * 0.96, top + 0.27 + h / 2, z), CHIPS[i], m);
    }
  }
  kit.box('iron', 1.3, 1.0, 2.1, w / 2 - 2.6, top + 0.5, 1.4, undefined, m);
  kit.add('gold', new THREE.CylinderGeometry(0.07, 0.07, 1.6, 6).translate(-(w / 2 - 1.4), top + 0.8, 0.5), undefined, m);
  kit.box('lamp', 1.8, 1.1, 0.16, -(w / 2 - 1.4), top + 2.0, 0.5, 0xffe2a0, m);
}

/** A lamp hood over a table: a wooden canopy with a gold lip and a warm light panel under it,
 *  hung on two brass rods. (x, z) its middle, y its underside; w along x, d along z. */
export function hood(kit, x, y, z, w, d, ceiling) {
  kit.box('wood', w, 1.8, d, x, y + 0.9, z);
  kit.box('gold', w + 0.4, 0.35, d + 0.4, x, y + 0.17, z);
  kit.add('lamp', new THREE.PlaneGeometry(w - 1.4, d - 1.4).rotateX(Math.PI / 2).translate(x, y - 0.03, z), 0xffe6b8);
  const long = w >= d;
  for (const s of [-1, 1]) {
    const len = ceiling - y - 1.8;
    kit.add('gold', new THREE.CylinderGeometry(0.12, 0.12, len, 6).translate(long ? x + s * (w / 2 - 1.5) : x, y + 1.8 + len / 2, long ? z : z + s * (d / 2 - 1.5)));
  }
}

/** A square marble column, floor to ceiling: a wooden plinth, gold bands, a mirrored band at eye
 *  height (casinos love a mirror), a gilded capital with a warm uplight under it. */
export function column(kit, x, floor, z, top, s = 4.4) {
  const H = top - floor;
  const B = (key, w, y0, y1, c) => kit.box(key, w, y1 - y0, w, x, floor + (y0 + y1) / 2, z, c);
  B('wood', s + 1.2, 0, 2.6);
  B('gold', s + 0.7, 2.6, 3.0);
  B('marble', s, 3.0, 11.6);
  B('gold', s + 0.3, 11.6, 12.0);
  B('mirror', s + 0.15, 12.0, 19.0);
  B('gold', s + 0.3, 19.0, 19.4);
  B('marble', s, 19.4, H - 5.2);
  B('lamp', s + 0.5, H - 5.2, H - 4.9, 0xffd8a0);
  B('gold', s + 1.0, H - 4.9, H - 3.8);
  B('wood', s + 1.8, H - 3.8, H);
  // the uplight's wash, on each face
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU;
    const g = new THREE.PlaneGeometry(s * 1.6, 9).rotateY(a).translate(x + Math.sin(a) * (s / 2 + 0.05), floor + H - 9, z + Math.cos(a) * (s / 2 + 0.05));
    kit.add('glow', g, 0xffa850);
  }
}

/** The pit boss's podium: a wooden desk, a marble top, his screen and a little brass lamp.
 *  m: frame() at its feet, +z away from him (towards the tables he's watching). */
export function podium(kit, m) {
  const B = (key, w, h, d, x, y, z, c) => kit.box(key, w, h, d, x, y, z, c, m);
  B('wood', 6.4, 9.6, 3.6, 0, 4.8, 0);
  B('panel', 5.8, 7.4, 0.1, 0, 5.0, 1.82);
  B('gold', 6.8, 0.25, 4.0, 0, 9.72, 0);
  B('marble', 6.8, 0.45, 4.0, 0, 10.05, 0);
  B('iron', 0.35, 1.0, 0.35, -1.4, 10.8, -0.6);
  B('iron', 2.7, 1.9, 0.22, -1.4, 12.2, -0.6);
  kit.add('lamp', new THREE.PlaneGeometry(2.4, 1.6).rotateY(Math.PI).translate(-1.4, 12.2, -0.72), 0x7ac0ff, m);
  kit.add('gold', new THREE.CylinderGeometry(0.1, 0.25, 2.0, 8).translate(2.1, 11.3, 0.4), undefined, m);
  kit.add('lamp', new THREE.CylinderGeometry(0.4, 0.75, 0.8, 12).translate(2.1, 12.5, 0.4), 0xffe0a8, m);
}

/** Brass stanchions every metre or so from (ax, az) to (bx, bz), a velvet rope sagging between. */
export function ropeLine(kit, ax, az, bx, bz, floor) {
  const n = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / 8));
  for (let i = 0; i <= n; i++) {
    const x = ax + ((bx - ax) * i) / n;
    const z = az + ((bz - az) * i) / n;
    kit.add('gold', new THREE.CylinderGeometry(0.6, 0.75, 0.3, 14).translate(x, floor + 0.15, z));
    kit.add('gold', new THREE.CylinderGeometry(0.14, 0.14, 8.2, 8).translate(x, floor + 4.3, z));
    kit.add('gold', new THREE.SphereGeometry(0.3, 10, 8).translate(x, floor + 8.6, z));
    if (i === n) break;
    const x2 = ax + ((bx - ax) * (i + 1)) / n;
    const z2 = az + ((bz - az) * (i + 1)) / n;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(x, floor + 8.2, z),
      new THREE.Vector3((x + x2) / 2, floor + 6.7, (z + z2) / 2),
      new THREE.Vector3(x2, floor + 8.2, z2),
    ]);
    kit.add('velvet', new THREE.TubeGeometry(curve, 12, 0.2, 6));
  }
}

/**
 * 💰 The cashier's cage, set into a wall: a panelled counter with a marble top and three windows,
 * brass bars up to a lintel (the caller hangs the sign on it), panelled sides and a roof, a back
 * counter inside, lit warm against the wall. m: frame() at the wall's face, +z out into the hall.
 * @returns the sign's spot on the lintel's face, frame coordinates [y, z]
 */
export function cage(kit, m, w, d) {
  const B = (key, bw, bh, bd, x, y, z, c) => kit.box(key, bw, bh, bd, x, y, z, c, m);
  const front = d - 1.3;
  B('panel', w, 9.4, 2.6, 0, 4.7, front);
  B('wood', w + 0.4, 1.2, 2.8, 0, 0.6, front + 0.1);
  B('gold', w + 0.6, 0.2, 3.3, 0, 9.5, front + 0.1);
  B('marble', w + 0.6, 0.5, 3.3, 0, 9.85, front + 0.1);
  // the bars, and three windows in them
  const wins = [-w / 3, 0, w / 3];
  for (let x = -w / 2 + 0.6; x <= w / 2 - 0.5; x += 0.9) {
    if (wins.some((c) => Math.abs(x - c) < 2.1)) continue;
    kit.add('gold', new THREE.CylinderGeometry(0.08, 0.08, 10.6, 6).translate(x, 15.4, front - 0.5), undefined, m);
  }
  for (const c of wins) {
    B('gold', 4.3, 0.35, 0.5, c, 17.6, front - 0.5);
    for (const s of [-1, 1]) B('gold', 0.35, 7.6, 0.5, c + s * 2.1, 13.9, front - 0.5);
  }
  B('gold', w + 0.4, 0.45, 0.6, 0, 20.6, front - 0.5);
  B('wood', w + 1.6, 4.4, 1.6, 0, 23.1, front - 0.3);
  B('gold', w + 1.8, 0.35, 1.8, 0, 20.95, front - 0.3);
  for (const s of [-1, 1]) B('panel', 1.2, 25.3, d, s * (w / 2 + 0.6), 12.65, d / 2);
  B('wood', w + 2.4, 0.8, d + 0.4, 0, 25.7, d / 2);
  // inside: the back counter, and the lamps over the windows washing the wall
  B('iron', w - 2, 7, 1.8, 0, 3.5, 1.2);
  for (const c of wins) B('lamp', 2.6, 0.25, 0.8, c, 19.9, front - 1.6, 0xffe2b0);
  kit.add('glow', new THREE.PlaneGeometry(w - 1, 13).translate(0, 15, 0.25), 0xffb060, m);
  return [23.1, front - 0.3 + 0.82];
}

/** A high-top cocktail table: a brass pedestal, a round marble top at bar height, three bar stools. */
export function highTop(kit, x, floor, z) {
  kit.add('gold', new THREE.CylinderGeometry(1.6, 1.8, 0.3, 18).translate(x, floor + 0.15, z));
  kit.add('gold', new THREE.CylinderGeometry(0.3, 0.3, 9.2, 8).translate(x, floor + 4.8, z));
  kit.add('marble', new THREE.CylinderGeometry(2.7, 2.7, 0.4, 24).translate(x, floor + 9.6, z));
  kit.add('gold', new THREE.TorusGeometry(2.7, 0.12, 6, 32).rotateX(Math.PI / 2).translate(x, floor + 9.6, z));
  kit.add('lamp', new THREE.CylinderGeometry(0.35, 0.45, 0.9, 10).translate(x, floor + 10.25, z), 0xffc070); // a candle in a glass
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU + 0.5;
    stool(kit, x + Math.sin(a) * 3.7, floor, z + Math.cos(a) * 3.7);
  }
}
