// 🍽️ What's in the casino's kitchen whatever's going on: a steel bench down one wall with the prep
// half done, the range down the other with its burners lit and the hood over it, a fridge somebody
// ought to defrost, and the mop bucket. The hall builds it into its own furnishings (hall3d.js, a
// decor3d.js Kit), so it's a steel mesh and a few more pieces of what's there already.
// (The sink at the far end brings itself, when you can't pay: kitchen3d.js DishScene.)
//
// Units: the sink's: the floor's at y = -4, the counters' tops at 0, your eyes at 2.8. The sink's
// against the far wall (z = -4.5), the archway's in the near one (z = 21.5), the walls' faces are at
// x = ±9.64 and the ceiling's at 9.79.

import * as THREE from 'three';

const TAU = Math.PI * 2;
const FLOOR = -4;
const WALL = 9.64;
const TOP = 9.79;

/** Where you can't walk: the bench, the range, the fridge, the bucket. */
export const GALLEY_COLLIDERS = [{ rect: [-9.7, 5.9, -7.3, 19.1] }, { rect: [7.1, 6.9, 9.7, 15.1] }, { rect: [7.1, 15.9, 9.7, 20.1] }, { circle: [-6.4, 19.4, 0.8] }];

/** Fit the kitchen out. kit: the hall's; M: the kitchen's units to the hall's. */
export function galley(kit, M) {
  // (paint: a colour each. steel, iron, wood, gold: what they are)
  const add = (key, geo, c) => kit.add(key, geo, c, M);
  const B = (key, w, h, d, x, y, z, c) => kit.box(key, w, h, d, x, y, z, c, M);
  const C = (key, r1, r0, h, x, y, z, c, seg = 20) => add(key, new THREE.CylinderGeometry(r1, r0, h, seg).translate(x, y + h / 2, z), c); // (stood at y)
  const bar = (key, r, len, axis, x, y, z, c) => {
    const g = new THREE.CylinderGeometry(r, r, len, 10);
    if (axis === 'x') g.rotateZ(Math.PI / 2);
    if (axis === 'z') g.rotateX(Math.PI / 2);
    add(key, g.translate(x, y, z), c);
  };
  const ball = (r, x, y, z, c, sy = 1) => add('paint', new THREE.SphereGeometry(r, 14, 10).scale(1, sy, 1).translate(x, y + r * sy, z), c);
  // turned on a wheel: [r, y] up its side
  const turned = (key, pts, x, y, z, c, seg = 28) => add(key, new THREE.LatheGeometry(pts.map(([r, h]) => new THREE.Vector2(r, h)), seg).translate(x, y, z), c);
  const plates = (n, r, x, y, z) => {
    for (let i = 0; i < n; i++) turned('paint', [[r * 0.6, 0.02], [r, 0.1], [r, 0.13], [i < n - 1 ? r * 0.8 : r * 0.6, i < n - 1 ? 0.09 : 0.05], ...(i < n - 1 ? [] : [[0, 0.05]])], x, y + i * 0.07, z, 0xf4f3ee, 20); // (only the top one shows its face)
  };
  // a pan: its side, its rim, and a handle out along z (or two little ones)
  const pan = (x, y, z, r, h, { key = 'steel', c, handle = 1, lid = false } = {}) => {
    turned(key, [[0, 0], [r * 0.94, 0], [r, 0.05], [r, h], [r + 0.04, h + 0.02], [r - 0.03, h], [r - 0.04, 0.07], [0, 0.07]], x, y, z, c);
    if (handle === 2) for (const s of [-1, 1]) add(key, new THREE.TorusGeometry(0.16, 0.035, 6, 14, Math.PI).rotateX(Math.PI / 2).rotateY(s > 0 ? 0 : Math.PI).translate(x, y + h * 0.78, z + s * -r), c);
    else if (handle) add(key, new THREE.BoxGeometry(0.13, 0.05, 1.15).rotateX(handle * 0.1).translate(x, y + h * 0.85, z + handle * (r + 0.55)), c);
    if (!lid) return;
    turned(key, [[r + 0.03, h], [r + 0.03, h + 0.05], [r * 0.5, h + 0.13], [0, h + 0.16]], x, y, z, c);
    turned('iron', [[0.05, h + 0.14], [0.05, h + 0.22], [0.13, h + 0.26], [0.1, h + 0.33], [0, h + 0.34]], x, y, z, undefined, 12);
  };

  // ---------- 🔪 the bench down the west wall ----------
  const [bx, bz, bl] = [-8.5, 12.5, 13.2];
  B('steel', 2.36, 0.14, bl, bx, 0.03, bz);
  bar('steel', 0.09, bl, 'z', bx + 1.18, 0.01, bz); // (the rolled edge)
  B('steel', 0.06, 0.8, bl, bx - 1.12, 0.45, bz); // (up the wall behind it)
  B('steel', 0.06, 0.34, bl, bx + 1.1, -0.2, bz);
  for (const y of [-1.75, -3.2]) B('steel', 2.1, 0.08, bl - 0.3, bx, y, bz);
  for (const z of [-6.3, -2.1, 2.1, 6.3])
    for (const x of [-0.95, 0.95]) {
      bar('steel', 0.09, 3.9, 'y', bx + x, -2.0, bz + z);
      C('iron', 0.13, 0.16, 0.14, bx + x, FLOOR, bz + z, undefined, 12);
    }
  // under it: tubs, sacks of flour, a stockpot nobody can lift, a week's plates
  for (const [z, c] of [[7.2, 0xd9dcdc], [8.5, 0xd9dcdc], [17.6, 0x5a6066]]) {
    B('paint', 1.7, 0.75, 1.05, bx, -1.33, z, c);
    B('paint', 1.8, 0.08, 1.15, bx, -0.93, z, c);
  }
  plates(12, 0.62, bx + 0.2, -1.71, 10.6);
  plates(9, 0.62, bx + 0.2, -1.71, 12.0);
  plates(14, 0.45, bx + 0.3, -1.71, 13.3);
  for (const z of [14.8, 16.0]) turned('steel', [[0.35, 0], [0.7, 0.55], [0.74, 0.56], [0.68, 0.55], [0.33, 0.04], [0, 0.04]], bx, -1.71, z);
  for (const [z, tip] of [[7.4, 0.05], [8.7, -0.07]]) {
    const sack = new THREE.CapsuleGeometry(0.5, 0.75, 6, 14).scale(1.25, 1, 0.85).rotateX(tip);
    add('paint', sack.translate(bx, -2.35, z), 0xd8c9a4);
  }
  pan(bx, -3.16, 11.2, 0.8, 1.05, { handle: 2, lid: true });
  pan(bx, -3.16, 13.2, 0.7, 0.8, { handle: 2, lid: true });
  for (const [z, c] of [[15.0, 0xc33a2c], [16.1, 0xe2b52a], [17.2, 0x3d7d46]]) {
    C('paint', 0.42, 0.42, 1.0, bx + 0.1, -3.16, z, c);
    C('steel', 0.44, 0.44, 0.05, bx + 0.1, -2.16, z);
  }

  // on it: the prep, as they left it
  const t = 0.1; // (the steel's top)
  B('wood', 1.35, 0.13, 2.0, bx + 0.1, t + 0.065, 8.2);
  B('paint', 1.3, 0.1, 1.9, bx + 0.1, t + 0.05, 11.3, 0xf2f2ec);
  for (const [x, z] of [[0.35, 7.7], [0.05, 7.55], [0.25, 7.35]]) {
    ball(0.17, bx + x, t + 0.13, z, 0xc9261c, 0.85);
    C('paint', 0.03, 0.05, 0.05, bx + x, t + 0.4, z, 0x3d7a2c, 6);
  }
  for (let i = 0; i < 5; i++) add('paint', new THREE.CylinderGeometry(0.16, 0.16, 0.035, 14).rotateX(0.35).translate(bx + 0.1, t + 0.19, 8.25 + i * 0.12), 0xd8402e); // (half sliced)
  for (const [x, z] of [[-0.2, 11.0], [0.1, 10.8], [0.32, 11.1]]) ball(0.15, bx + x, t + 0.1, z, 0xf0cf2e, 0.86);
  for (let i = 0; i < 7; i++) ball(0.2, bx - 0.05 + Math.cos(i * 0.9) * 0.2, t + 0.12 + (i % 3) * 0.06, 11.85 + Math.sin(i * 0.9) * 0.2, [0x5c9a3a, 0x78b04a, 0x4c8630][i % 3], 0.6); // (a lettuce)
  // a chef's knife lying by the tomatoes
  knife(bx + 0.62, t + 0.16, 8.5, 1.05, true);
  // the little tubs, one of everything
  B('steel', 0.95, 0.3, 3.5, bx - 0.35, t + 0.15, 14.6);
  [0xc9261c, 0x5c9a3a, 0xf0cf2e, 0xf3efe2, 0x8a4a22, 0x9a2f5a].forEach((c, i) => B('paint', 0.74, 0.05, 0.46, bx - 0.35, t + 0.29, 13.16 + i * 0.575, c));
  plates(16, 0.6, bx - 0.1, t, 17.3);
  plates(11, 0.6, bx + 0.1, t, 18.5);

  // the knives on their magnet, the shelves over them, and the orders nobody's cooked yet
  B('iron', 0.09, 0.24, 3.6, -WALL + 0.38, 1.75, 9.6);
  [1.2, 1.0, 0.85, 1.1, 0.7, 0.6].forEach((l, i) => knife(-WALL + 0.46, 1.75, 8.2 + i * 0.56, l, false));
  for (const y of [3.4, 5.6]) {
    B('steel', 1.2, 0.07, 12, -WALL + 0.62, y, bz);
    bar('steel', 0.045, 12, 'z', -WALL + 1.22, y + 0.02, bz);
    for (const z of [-5, 0, 5]) add('steel', new THREE.BoxGeometry(0.05, 0.75, 0.05).rotateZ(-0.85).translate(-WALL + 0.32, y - 0.25, bz + z));
  }
  [[7.3, 0.5, 0.75], [8.6, 0.45, 0.6], [9.8, 0.42, 0.5]].forEach(([z, r, h]) => pan(-WALL + 0.62, 3.44, z, r, h, { handle: 2, lid: true }));
  for (let i = 0; i < 6; i++) {
    const z = 11.1 + i * 0.62;
    C('paint', 0.2, 0.2, 0.55, -WALL + 0.62, 3.44, z, [0x7a3418, 0xd8a02a, 0x4c6a2c, 0xb8321e, 0xe8dfc6, 0x2c221c][i]);
    C('steel', 0.21, 0.21, 0.12, -WALL + 0.62, 3.99, z);
  }
  for (const z of [15.4, 16.6, 17.8]) turned('steel', [[0.3, 0], [0.52, 0.42], [0.56, 0.43], [0.5, 0.42], [0.28, 0.04], [0, 0.04]], -WALL + 0.65, 3.44, z);
  for (let i = 0; i < 9; i++) {
    // (tins, and a bottle of something the chef says is for the sauce)
    const z = 7.4 + i * 0.85;
    C('paint', 0.3, 0.3, 0.75, -WALL + 0.62, 5.64, z, [0xb8261c, 0xe0b32c, 0x2f6b3c, 0xf0ece0][(i * 3) % 4]);
    C('steel', 0.31, 0.31, 0.04, -WALL + 0.62, 6.39, z);
  }
  for (const [z, c] of [[15.5, 0x23452a], [16.1, 0x5c1420], [16.7, 0x23452a]]) turned('paint', [[0, 0], [0.18, 0], [0.18, 0.75], [0.07, 1.0], [0.07, 1.3], [0, 1.3]], -WALL + 0.62, 5.64, z, c, 16);
  B('steel', 0.09, 0.16, 5, -WALL + 1.2, 3.24, 13.6);
  for (let i = 0; i < 7; i++) add('paint', new THREE.BoxGeometry(0.012, 0.85 + (i % 3) * 0.12, 0.42).rotateZ(((i % 2) - 0.5) * 0.12).translate(-WALL + 1.27, 2.8 - (i % 3) * 0.06, 11.5 + i * 0.68), 0xfbf8ee);

  // ---------- 🔥 the range down the east wall ----------
  const [rx, rz, rl] = [8.42, 11, 8];
  const front = rx - 1.16;
  B('iron', 2.0, 0.5, rl - 0.3, rx + 0.1, FLOOR + 0.25, rz);
  B('steel', 2.3, 3.0, rl, rx, -2.02, rz);
  B('iron', 2.36, 0.3, rl + 0.04, rx, -0.25, rz);
  bar('steel', 0.07, rl, 'z', front - 0.02, -0.12, rz);
  // two ovens and what lights them
  for (const z of [9, 13]) {
    B('steel', 0.1, 2.0, 3.4, front - 0.04, -2.35, z);
    B('mirror', 0.04, 1.05, 2.3, front - 0.1, -2.5, z);
    bar('steel', 0.065, 2.9, 'z', front - 0.24, -1.55, z);
    for (const s of [-1, 1]) bar('steel', 0.05, 0.2, 'x', front - 0.15, -1.55, z + s * 1.3);
  }
  B('steel', 0.08, 0.62, rl, front - 0.02, -0.86, rz);
  for (let i = 0; i < 10; i++) {
    const z = 7.75 + i * 0.72;
    bar('iron', 0.17, 0.16, 'x', front - 0.13, -0.86, z);
    add('steel', new THREE.TorusGeometry(0.18, 0.025, 6, 18).rotateY(Math.PI / 2).translate(front - 0.07, -0.86, z));
    B('paint', 0.02, 0.13, 0.035, front - 0.22, -0.8, z, 0xf4f4f0);
  }
  // eight burners under cast iron, five of them lit: blue, like they should be
  const lit = new Set([0, 2, 3, 5, 6]);
  let n = 0;
  for (const z of [8.05, 10.02, 11.98, 13.95])
    for (const x of [-0.55, 0.55]) {
      const [cx, on] = [rx + x, lit.has(n++)];
      C('iron', 0.26, 0.32, 0.1, cx, -0.12, z, undefined, 18);
      C('gold', 0.17, 0.2, 0.06, cx, -0.03, z, undefined, 18);
      for (const s of [-1, 1]) {
        B('iron', 1.02, 0.08, 0.07, cx, 0.13, z + s * 0.86);
        B('iron', 0.07, 0.08, 1.76, cx + s * 0.49, 0.13, z);
      }
      for (let k = 0; k < 4; k++) {
        const a = (k / 4) * TAU + TAU / 8;
        add('iron', new THREE.BoxGeometry(0.42, 0.09, 0.06).translate(0.36, 0, 0).rotateY(a).translate(cx, 0.13, z));
      }
      if (!on) continue;
      for (let k = 0; k < 14; k++) {
        const a = (k / 14) * TAU;
        const [fx, fz] = [cx + Math.cos(a) * 0.25, z + Math.sin(a) * 0.25];
        add('lamp', new THREE.ConeGeometry(0.045, 0.2, 6).translate(fx, 0.09, fz), 0x2f6bff);
        add('lamp', new THREE.ConeGeometry(0.022, 0.09, 5).translate(fx, 0.05, fz), 0xa8d8ff);
      }
    }
  const grate = 0.18;
  pan(rx + 0.55, grate, 10.02, 0.72, 1.25, { handle: 2, lid: true });
  pan(rx - 0.55, grate, 11.98, 0.48, 0.55, { handle: -1 });
  C('paint', 0.43, 0.43, 0.02, rx - 0.55, grate + 0.4, 11.98, 0xa02a14); // (the sauce)
  pan(rx - 0.55, grate, 8.05, 0.52, 0.2, { key: 'iron', handle: 1 });
  for (const [x, z] of [[-0.18, 0.1], [0.17, -0.12]]) {
    // (two eggs, sunny side up)
    add('paint', new THREE.SphereGeometry(0.21, 14, 6).scale(1, 0.12, 0.85).translate(rx - 0.55 + x, grate + 0.09, 8.05 + z), 0xfaf8f0);
    ball(0.075, rx - 0.55 + x, grate + 0.1, 8.05 + z, 0xf2a516, 0.8);
  }
  pan(rx + 0.55, grate, 13.95, 0.5, 0.42, { handle: -1 });
  // steel up the wall behind it, a shelf for the salt, and the hood
  B('steel', 0.08, 5.6, rl, WALL - 0.02, 2.75, rz);
  B('steel', 0.7, 0.07, rl, WALL - 0.4, 2.1, rz);
  [[8.2, 0xf0ece0], [8.75, 0x2c221c], [9.3, 0xd8a02a]].forEach(([z, c]) => (C('paint', 0.16, 0.18, 0.45, WALL - 0.4, 2.14, z, c), C('steel', 0.12, 0.17, 0.1, WALL - 0.4, 2.59, z)));
  const hood = new THREE.Shape([[0, 0], [2.7, 0], [2.7, 0.55], [1.3, 1.9], [0, 1.9]].map(([a, b]) => new THREE.Vector2(a, b)));
  add('steel', new THREE.ExtrudeGeometry(hood, { depth: 9, bevelEnabled: false }).rotateY(Math.PI).translate(WALL, 5.55, rz + 4.5));
  B('steel', 1.1, TOP - 7.4, 2.2, WALL - 0.6, (TOP + 7.4) / 2, rz);
  bar('steel', 0.06, 9, 'z', WALL - 2.7, 5.57, rz);
  // its filters, two rows of slats, and the lamps between them
  for (let i = 0; i < 30; i++) {
    const z = 6.75 + i * 0.293;
    if (Math.abs(z - 8.8) < 0.3 || Math.abs(z - 13.2) < 0.3) continue;
    add('iron', new THREE.BoxGeometry(2.2, 0.03, 0.2).rotateX(0.5).translate(WALL - 1.35, 5.5, z));
  }
  for (const z of [8.8, 13.2]) {
    C('steel', 0.34, 0.34, 0.08, WALL - 1.35, 5.46, z);
    C('lamp', 0.26, 0.26, 0.03, WALL - 1.35, 5.44, z, 0xffe2b4);
    add('glow', new THREE.PlaneGeometry(3.4, 3.4).rotateX(-Math.PI / 2).translate(rx, 0.24, z), 0x4a3418);
  }
  add('glow', new THREE.PlaneGeometry(rl, 4).rotateY(-Math.PI / 2).translate(WALL - 0.08, 3.6, rz), 0x5a4224);

  // ---------- 🧊 the fridge, and the odds and ends ----------
  const [fx, fz] = [8.42, 18];
  const ff = fx - 1.16;
  B('steel', 2.3, 8.7, 4, fx, 0.65, fz);
  B('iron', 2.0, 0.3, 3.7, fx, -3.8, fz);
  for (const z of [16.6, 19.4]) for (const x of [7.7, 9.2]) bar('iron', 0.17, 0.16, 'x', x, FLOOR + 0.17, z);
  for (const s of [-1, 1]) {
    B('iron', 0.05, 7.2, 1.9, ff - 0.02, 0.35, fz + s * 0.98); // (the seal)
    B('steel', 0.13, 7.1, 1.84, ff - 0.1, 0.35, fz + s * 0.98);
    bar('steel', 0.075, 2.2, 'y', ff - 0.38, 0.6, fz + s * 0.24);
    for (const y of [-0.35, 1.55]) bar('steel', 0.05, 0.24, 'x', ff - 0.26, y, fz + s * 0.24);
  }
  B('mirror', 0.05, 0.36, 1.1, ff - 0.03, 4.5, fz);
  for (const [z, w] of [[-0.18, 0.05], [0.02, 0.14], [0.2, 0.05]]) B('lamp', 0.02, 0.18, w, ff - 0.06, 4.5, fz + z, 0x48ffb0);
  for (let i = 0; i < 5; i++) B('iron', 0.05, 0.05, 3.4, ff - 0.02, -3.55 + i * 0.09, fz);
  B('paint', 1.6, 0.9, 1.5, fx + 0.1, 5.46, 17.2, 0xb08a58); // (a box somebody put up there in 2009)
  B('paint', 1.62, 0.02, 0.2, fx + 0.1, 5.92, 17.2, 0xd8c08a);

  // over the sink: the clock (it's always nearly closing time) and a shelf of clean plates
  const wz = -4.5 + 1 / 2.176;
  const flatOn = (g, x, y, z) => g.rotateX(Math.PI / 2).translate(x, y, z);
  add('steel', flatOn(new THREE.CylinderGeometry(0.85, 0.85, 0.16, 36), -4.6, 7.6, wz + 0.08));
  add('paint', flatOn(new THREE.CylinderGeometry(0.76, 0.76, 0.03, 36), -4.6, 7.6, wz + 0.17), 0xf6f4ec);
  for (let i = 0; i < 12; i++) add('iron', new THREE.BoxGeometry(i % 3 ? 0.03 : 0.06, 0.14, 0.02).translate(0, 0.64, 0).rotateZ((i / 12) * TAU).translate(-4.6, 7.6, wz + 0.195));
  for (const [w, l, a] of [[0.06, 0.4, 0.35], [0.045, 0.6, 1.2]]) add('iron', new THREE.BoxGeometry(w, l, 0.02).translate(0, l / 2 - 0.05, 0).rotateZ(a).translate(-4.6, 7.6, wz + 0.215));
  B('steel', 6, 0.07, 1.1, 5.2, 6.3, wz + 0.55);
  for (const x of [2.8, 7.6]) B('steel', 0.05, 0.6, 0.6, x, 6.02, wz + 0.3);
  for (const [x, k] of [[3.1, 14], [4.5, 9], [5.9, 12], [7.3, 6]]) plates(k, 0.5, x, 6.34, wz + 0.58);

  // the mop bucket by the door (somebody's always just mopped)
  const [mx, mz] = [-6.4, 19.4];
  turned('paint', [[0, 0], [0.5, 0], [0.62, 1.05], [0.68, 1.06], [0.68, 1.12], [0.58, 1.12], [0.47, 0.12], [0, 0.12]], mx, FLOOR + 0.22, mz, 0xeabf1c);
  C('paint', 0.53, 0.53, 0.02, mx, FLOOR + 0.8, mz, 0x6d7c80, 24);
  for (const [x, z] of [[-0.35, -0.35], [0.35, -0.35], [-0.35, 0.35], [0.35, 0.35]]) bar('iron', 0.11, 0.09, 'x', mx + x, FLOOR + 0.11, mz + z);
  B('paint', 0.9, 0.45, 0.42, mx, FLOOR + 1.5, mz - 0.3, 0xeabf1c);
  add('iron', new THREE.CylinderGeometry(0.03, 0.03, 0.9, 8).rotateZ(-0.5).translate(mx + 0.55, FLOOR + 1.95, mz - 0.3));
  add('wood', new THREE.CylinderGeometry(0.055, 0.055, 5.2, 10).translate(0, 2.6, 0).rotateZ(0.1).rotateX(0.06).translate(mx + 0.1, FLOOR + 0.9, mz + 0.1));
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU;
    add('paint', new THREE.CapsuleGeometry(0.05, 0.5, 3, 6).translate(0, -0.3, 0).rotateZ(0.35).rotateY(a).translate(mx + 0.1, FLOOR + 1.25, mz + 0.1), i % 3 ? 0xe9e6da : 0xd2cdbd);
  }
  // …and the fire extinguisher, by the range's end, in case of Dave
  C('paint', 0.3, 0.3, 1.3, 9.2, -0.6, 20.75, 0xc21a18);
  add('paint', new THREE.SphereGeometry(0.3, 16, 8, 0, TAU, 0, Math.PI / 2).scale(1, 0.7, 1).translate(9.2, 0.7, 20.75), 0xc21a18);
  C('iron', 0.09, 0.12, 0.25, 9.2, 0.9, 20.75, undefined, 10);
  B('iron', 0.42, 0.06, 0.1, 9.05, 1.16, 20.75);

  /** A knife, l long: lying on the bench, or up on the magnet with its point down. */
  function knife(x, y, z, l, flat) {
    const blade = new THREE.Shape([[0, 0], [0, 0.17], [l * 0.7, 0.16], [l, 0.02], [l, 0]].map(([a, b]) => new THREE.Vector2(a, b)));
    const g = new THREE.ExtrudeGeometry(blade, { depth: 0.018, bevelEnabled: false });
    const h = new THREE.CapsuleGeometry(0.055, 0.42, 4, 8).rotateZ(Math.PI / 2).translate(-0.28, 0.1, 0.009);
    for (const [key, p] of [['steel', g], ['iron', h]]) {
      if (flat) p.rotateX(-Math.PI / 2).rotateY(Math.PI / 2 + 0.2);
      else p.rotateZ(-Math.PI / 2).rotateY(Math.PI / 2).translate(0, l * 0.45, 0);
      add(key, p.translate(x, y, z));
    }
  }
}
