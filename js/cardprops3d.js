// 🧸 The little solid thing that jumps out of a power-up card when it does its job at a game: a clover, a
// magnet, a tombstone, a goat in a cape. Each is one mesh, dyed in the wool (showkit3d.js), about 1
// across, centred on (0, 0, 0) and facing +z. By the name on the card (powerups-math.js: prop).

import * as THREE from 'three';
import { dye, dyedMesh, pad, words } from './showkit3d.js';
import { PROPS as THINGS, makeProp } from './powerprops.js';

const TAU = Math.PI * 2;
const HALF = Math.PI / 2;
const GOLD = '#ffc53a';
const STEEL = '#cfd6de';
const INK = '#17121c';

const ball = (r, x, y, z, c, sx = 1, sy = 1, sz = 1) => dye(new THREE.SphereGeometry(r, 18, 12).scale(sx, sy, sz).translate(x, y, z), c);
/** A rod or a disc, stood up (rx, rz: tipped over). r2: the top's radius. */
const rod = (r, h, x, y, z, c, rx = 0, rz = 0, r2 = r) => dye(new THREE.CylinderGeometry(r2, r, h, 18).rotateX(rx).rotateZ(rz).translate(x, y, z), c);
const box = (w, h, d, x, y, z, c, rz = 0, r = 0.03) => dye(pad(w, h, d, r).rotateZ(rz).translate(x, y, z), c);
const ring = (R, r, x, y, z, c, arc = TAU, turn = 0, rx = 0) => dye(new THREE.TorusGeometry(R, r, 10, 30, arc).rotateZ(turn).rotateX(rx).translate(x, y, z), c);
const cone = (r, h, x, y, z, c, rz = 0, rx = 0) => dye(new THREE.ConeGeometry(r, h, 14).rotateX(rx).rotateZ(rz).translate(x, y, z), c);
const both = (fn) => [-1, 1].flatMap(fn);

const PROPS = {
  clover: () => [
    ...[0, 1, 2, 3].flatMap((i) => {
      const a = (i / 4) * TAU + TAU / 8;
      return both((s) => ball(0.15, Math.cos(a) * 0.25 - Math.sin(a) * s * 0.09, 0.08 + Math.sin(a) * 0.25 + Math.cos(a) * s * 0.09, 0, s > 0 ? '#2fae4e' : '#279a44', 1, 1, 0.5));
    }),
    ball(0.07, 0, 0.08, 0.07, GOLD),
    ring(0.32, 0.028, 0.3, -0.2, 0, '#1d7a34', 1.1, Math.PI),
  ],
  magnet: () => [
    ring(0.27, 0.1, 0, 0.14, 0, '#d81f2e', Math.PI),
    ...both((s) => [rod(0.1, 0.26, s * 0.27, 0.01, 0, '#d81f2e'), rod(0.103, 0.16, s * 0.27, -0.2, 0, '#eef3f8')]),
  ],
  zero: () => [dye(new THREE.TorusGeometry(0.28, 0.105, 14, 36).scale(0.82, 1.25, 1), '#17a352'), dye(new THREE.TorusGeometry(0.28, 0.03, 8, 36).scale(0.82, 1.25, 1).translate(0, 0, 0.1), '#dfffe9')],
  tombstone: () => [
    box(0.56, 0.52, 0.18, 0, -0.1, 0, '#98a0a8', 0, 0.02),
    rod(0.28, 0.18, 0, 0.16, 0, '#98a0a8', HALF),
    box(0.82, 0.12, 0.42, 0, -0.42, 0, '#4d7a3a', 0, 0.05),
    words('RIP', { size: 0.17, color: INK, depth: 0.04 }).translate(0, 0.08, 0.1),
    ball(0.05, 0.27, -0.33, 0.14, '#ff5fa8'), ball(0.05, 0.36, -0.34, 0.08, '#ffd23f'),
  ],
  goldball: () => [ball(0.32, 0, 0, 0, GOLD), ...[0.5, -0.5].map((a) => dye(new THREE.TorusGeometry(0.43, 0.014, 8, 48).rotateX(HALF + a * 0.7).rotateZ(a), '#fff0b0'))],
  hourglass: () => [
    ...both((s) => [rod(0.32, 0.08, 0, s * 0.42, 0, '#9c6a2c'), dye(new THREE.ConeGeometry(0.23, 0.38, 20, 1).rotateX(s > 0 ? Math.PI : 0).translate(0, s * 0.19, 0), s > 0 ? '#bfe8ff' : '#ffd97a')]),
    ...[0, 1, 2].map((i) => rod(0.026, 0.8, Math.cos((i / 3) * TAU + HALF) * 0.27, 0, Math.sin((i / 3) * TAU + HALF) * 0.27, GOLD)),
  ],
  flame: () => [ball(0.26, 0, -0.17, 0, '#ff5a14'), cone(0.245, 0.62, 0, 0.18, 0, '#ff5a14'), cone(0.12, 0.36, -0.2, 0.1, 0.02, '#ff7a1a', 0.35), cone(0.1, 0.3, 0.2, 0.06, 0.02, '#ff7a1a', -0.4), ball(0.15, 0, -0.18, 0.15, '#ffd23f'), cone(0.14, 0.34, 0, 0, 0.14, '#ffd23f')],
  present: () => [
    box(0.6, 0.46, 0.5, 0, -0.12, 0, '#c81e3a', 0, 0.04), box(0.68, 0.14, 0.58, 0, 0.16, 0, '#e8304e', 0, 0.04),
    box(0.12, 0.64, 0.6, 0, -0.04, 0, GOLD, 0, 0.02), box(0.7, 0.05, 0.6, 0, -0.14, 0, GOLD, 0, 0.02),
    ...both((s) => dye(new THREE.TorusGeometry(0.1, 0.035, 8, 16).scale(1.3, 0.8, 1).rotateZ(s * -0.5).translate(s * 0.13, 0.31, 0), GOLD)),
  ],
  ember: () => [
    dye(new THREE.IcosahedronGeometry(0.27, 0), '#ff7a1a'),
    ...Array.from({ length: 8 }, (_, i) => cone(0.06, i % 2 ? 0.16 : 0.24, Math.cos((i / 8) * TAU) * 0.38, Math.sin((i / 8) * TAU) * 0.38, 0, i % 2 ? '#ffd23f' : '#ff9a2a', (i / 8) * TAU - HALF)),
    words('X2', { size: 0.2, color: '#fff6d8', depth: 0.06 }).translate(0, 0, 0.26),
  ],
  dragon: () => [
    ball(0.27, 0, 0.06, 0, '#c4202c', 1, 0.95, 0.95), ball(0.19, 0, -0.1, 0.24, '#d8343a', 1.05, 0.72, 1), box(0.3, 0.05, 0.26, 0, -0.24, 0.22, '#8c1420', 0, 0.02),
    ...both((s) => [
      cone(0.06, 0.36, s * 0.17, 0.4, -0.08, GOLD, s * -0.35), ball(0.07, s * 0.13, 0.15, 0.22, '#fff2b0'), ball(0.034, s * 0.13, 0.15, 0.285, INK),
      ball(0.032, s * 0.07, -0.03, 0.42, '#5a0a12'), cone(0.028, 0.09, s * 0.1, -0.2, 0.36, '#fff', 0, Math.PI), cone(0.07, 0.24, s * 0.33, 0.02, -0.06, GOLD, s * -1.3),
    ]),
    ...[0, 1, 2].map((i) => cone(0.05, 0.16, 0, 0.34 - i * 0.05, -0.1 - i * 0.11, GOLD, 0, -0.5 - i * 0.4)),
  ],
  egg: () => [
    ball(0.33, 0, 0, 0, '#b81f34', 1, 1.28, 1),
    ...Array.from({ length: 26 }, (_, i) => {
      const y = 1 - ((i + 0.5) / 26) * 2;
      const a = i * 2.39996;
      const r = Math.sqrt(1 - y * y);
      return ball(0.045, Math.cos(a) * r * 0.325, y * 0.415, Math.sin(a) * r * 0.325, i % 3 ? '#e8a52c' : '#ffd66a', 1, 1, 0.8);
    }),
  ],
  heart: () => [...both((s) => ball(0.2, s * 0.155, 0.11, 0, '#ff2d78', 1, 1, 0.75)), dye(new THREE.ConeGeometry(0.335, 0.5, 26).rotateX(Math.PI).scale(1, 1, 0.45).translate(0, -0.2, 0), '#ff2d78'), ball(0.05, -0.2, 0.2, 0.12, '#ffd6e6')],
  sunglasses: () => [
    ...both((s) => [rod(0.2, 0.06, s * 0.24, 0, 0, INK, HALF), rod(0.165, 0.075, s * 0.24, 0, 0, '#3a2c5c', HALF), box(0.05, 0.05, 0.5, s * 0.45, 0.09, -0.22, INK, 0, 0.015), ball(0.035, s * 0.24 - 0.06, 0.07, 0.03, '#d8ccff', 1.4, 0.7, 0.5)]),
    box(0.16, 0.05, 0.06, 0, 0.07, 0, GOLD, 0, 0.02),
  ],
  scales: () => [
    rod(0.2, 0.07, 0, -0.42, 0, GOLD), rod(0.03, 0.8, 0, -0.03, 0, GOLD), ball(0.06, 0, 0.4, 0, GOLD), rod(0.024, 0.8, 0, 0.32, 0, GOLD, 0, HALF),
    ...both((s) => [rod(0.01, 0.38, s * 0.33, 0.13, 0, STEEL, 0, s * 0.18), rod(0.01, 0.38, s * 0.45, 0.13, 0, STEEL, 0, s * -0.18), rod(0.09, 0.07, s * 0.39, -0.08, 0, GOLD, 0, 0, 0.19), rod(0.1, 0.05, s * 0.39, -0.02, 0, s > 0 ? '#c9182b' : '#13894a')]),
  ],
  mirror: () => [rod(0.32, 0.06, 0, 0.14, 0, GOLD, HALF), rod(0.265, 0.075, 0, 0.14, 0, '#dff4ff', HALF), rod(0.045, 0.42, 0, -0.34, 0, GOLD), ball(0.07, 0, -0.54, 0, GOLD), box(0.03, 0.3, 0.01, -0.08, 0.18, 0.042, '#ffffff', -0.6, 0.004), box(0.02, 0.2, 0.01, 0, 0.16, 0.042, '#ffffff', -0.6, 0.004)],
  pants: () => [box(0.56, 0.24, 0.28, 0, 0.2, 0, '#3565c8', 0, 0.06), ...both((s) => box(0.25, 0.4, 0.26, s * 0.16, -0.08, 0, '#3565c8', s * 0.08, 0.06)), box(0.58, 0.07, 0.3, 0, 0.32, 0, '#7a4a1e', 0, 0.02), box(0.1, 0.09, 0.04, 0, 0.32, 0.15, GOLD, 0, 0.01), ...[[-0.2, -0.36], [0.02, -0.4], [0.24, -0.35]].map(([x, y]) => ball(0.06, x, y, 0.06, '#c8f5a0', 0.7, 1.5, 0.7))],
  bullhead: () => [
    ball(0.25, 0, 0.04, 0, '#5b3622', 1, 1.1, 0.9), ball(0.17, 0, -0.22, 0.12, '#c49a78', 1.1, 0.8, 0.9), ring(0.09, 0.02, 0, -0.33, 0.2, GOLD),
    ...both((s) => [ring(0.2, 0.05, s * 0.32, 0.36, 0, '#efe6cc', 1.7, s > 0 ? -1.75 : Math.PI + 0.05), ball(0.05, s * 0.13, 0.1, 0.2, '#fff'), ball(0.028, s * 0.13, 0.1, 0.25, INK), ball(0.035, s * 0.07, -0.2, 0.27, INK), ball(0.1, s * 0.32, 0.1, -0.02, '#4a2a1a', 1.3, 0.5, 0.5)]),
  ],
  target: () => [[0.44, '#d8202e'], [0.33, '#fff6e6'], [0.22, '#d8202e'], [0.11, GOLD]].map(([r, c], i) => rod(r, 0.06, 0, 0, i * 0.03, c, HALF)),
  pongball: () => [ball(0.21, 0.22, 0.2, 0, '#fffaf0'), ...[[-0.42, 0.06], [-0.3, -0.16], [-0.17, -0.32], [-0.05, -0.16], [0.06, 0.02]].map(([x, y], i) => ball(0.03 + i * 0.008, x, y, 0, GOLD)), rod(0.17, 0.05, -0.17, -0.4, 0, '#d8202e')],
  goggles: () => [...both((s) => [rod(0.2, 0.26, s * 0.22, 0, 0.05, '#2b3038', HALF), rod(0.155, 0.28, s * 0.22, 0, 0.055, '#5cff7a', HALF)]), box(0.14, 0.1, 0.14, 0, 0.02, 0, '#444b55', 0, 0.02), box(0.94, 0.14, 0.05, 0, 0, -0.09, INK, 0, 0.02)],
  gloves: () => both((s) => [box(0.28, 0.3, 0.14, s * 0.22, -0.05, 0, '#22222c', s * -0.1, 0.05), box(0.3, 0.1, 0.17, s * 0.2, -0.25, 0, '#c81e3a', s * -0.1, 0.03), ...[0, 1, 2, 3].map((i) => box(0.06, 0.26 - Math.abs(i - 1.4) * 0.03, 0.09, s * 0.24 + (i - 1.5) * 0.072, 0.2, 0, '#22222c', s * -0.1, 0.028)), box(0.07, 0.2, 0.09, s * 0.05, 0.0, 0.03, '#22222c', s * 0.7, 0.03)]),
  scooter: () => [
    ...[-0.3, 0.3].map((x) => dye(new THREE.TorusGeometry(0.11, 0.05, 10, 20).translate(x, -0.3, 0), INK)), box(0.66, 0.09, 0.26, 0, -0.2, 0, '#d8202e', 0, 0.04),
    box(0.24, 0.08, 0.26, -0.2, 0.04, 0, '#2a2a34', 0, 0.03), box(0.07, 0.36, 0.26, -0.33, 0.2, 0, '#2a2a34', 0.12, 0.03), rod(0.03, 0.24, -0.2, -0.09, 0, STEEL), rod(0.026, 0.56, 0.27, 0.06, 0, STEEL, 0, 0.18), rod(0.022, 0.34, 0.22, 0.33, 0, INK, HALF),
    cone(0.1, 0.32, -0.56, -0.18, 0, '#ff7a1a', HALF), cone(0.055, 0.2, -0.5, -0.18, 0.04, '#ffe36a', HALF), ball(0.06, 0.2, 0.37, 0.05, '#ff1a2a'),
  ],
  haybale: () => [box(0.8, 0.46, 0.46, 0, 0, 0, '#ffcf3f', 0, 0.06), ...both((s) => box(0.05, 0.48, 0.48, s * 0.2, 0, 0, '#c81e3a', 0, 0.02)), ...Array.from({ length: 18 }, (_, i) => rod(0.009, 0.22, ((i * 0.618) % 1) * 0.8 - 0.4, 0.22 + ((i * 0.37) % 1) * 0.05, ((i * 0.83) % 1) * 0.4 - 0.2, i % 2 ? '#ffe892' : '#e0a51e', i * 1.7, 1 + i * 0.4))],
  goatcape: () => [
    ball(0.2, 0, -0.02, 0, '#f2ede0', 1.45, 0.95, 0.9), ball(0.14, 0.32, 0.2, 0, '#f2ede0', 1.2, 0.95, 0.9), cone(0.045, 0.16, 0.36, 0.05, 0, '#cbb893', Math.PI), ball(0.025, 0.4, 0.24, 0.11, INK),
    ...both((s) => [ring(0.12, 0.028, 0.2, 0.34, s * 0.06, '#6a5238', 1.8, 0.6), ...both((q) => rod(0.035, 0.3, q * 0.18, -0.3, s * 0.1, '#d8ceba'))]),
    dye(pad(0.62, 0.36, 0.05, 0.02).rotateX(-HALF + 0.25).rotateZ(-0.22).translate(-0.2, 0.2, 0), '#d8142e'), ring(0.13, 0.035, 0.2, 0.12, 0, GOLD, TAU, 0, HALF),
  ],
  television: () => [box(0.82, 0.58, 0.36, 0, -0.04, 0, '#8a4a22', 0, 0.06), box(0.54, 0.42, 0.04, -0.09, -0.04, 0.18, '#7fe0ff', 0, 0.06), ball(0.045, 0.3, 0.08, 0.19, GOLD), ball(0.045, 0.3, -0.06, 0.19, GOLD), ...both((s) => rod(0.014, 0.36, s * 0.13, 0.4, 0, STEEL, 0, s * -0.5)), ...both((s) => rod(0.03, 0.14, s * 0.28, -0.39, 0, INK))],
  umbrella: () => [
    ...Array.from({ length: 8 }, (_, i) => dye(new THREE.SphereGeometry(0.44, 5, 8, (i / 8) * TAU, TAU / 8, 0, HALF * 0.86).scale(1, 0.8, 1).translate(0, 0.02, 0), i % 2 ? '#fff4d6' : '#e01060')),

    rod(0.022, 0.86, 0, -0.04, 0, GOLD), ring(0.08, 0.024, 0.08, -0.46, 0, GOLD, Math.PI, Math.PI),
  ],
};
const COIN = () => [rod(0.36, 0.09, 0, 0, 0, GOLD, HALF), rod(0.29, 0.11, 0, 0, 0, '#ffe08a', HALF)];

/** Its shape (one geometry, colours in it). The ones out in the casino are the very things on the cards
 *  (powerprops.js); a name nobody's made anything for: a gold coin. */
export function propShape(name) {
  if (!PROPS[name] && THINGS[name]) {
    const { position, normal, color, index } = makeProp(name);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(position, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
    g.setAttribute('color', new THREE.BufferAttribute(color, 3));
    g.setIndex(new THREE.BufferAttribute(index, 1));
    return g;
  }
  const m = dyedMesh((PROPS[name] ?? COIN)(), null);
  return m.geometry;
}
export const PROP_NAMES = Object.keys(PROPS);
