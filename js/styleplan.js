// 📐 The plan of the boutique: where everything in it stands, in the hall's own units (the archway's at
// z = 0 and the room runs back to z = -70, the floor's at 0 and your eyes are 14.8 over it). Only
// numbers, no three.js: style3d.js builds the shop from it, and scripts/check-style.mjs walks round in
// it to make sure there's nothing on a shelf you can't get at, and nothing you can click through one.

import { DOORS } from './floorplan.js';

const [X0, Z0, X1] = DOORS.style.box;
// where the walls' dressing stops, each side
export const W_FACE = X0 + 1.5;
export const E_FACE = X1 - 1.5;
export const N_FACE = Z0 + 1.5;
export const S_FACE = -1.7;
export const EAST = Math.PI / 2; // facing +x (things stand the way people do: +z is their front)
export const WEST = -Math.PI / 2;
export const NORTH = Math.PI;

// 🪞 the glass: a stretch of the west wall
export const GLASS = { x: W_FACE + 0.95, z0: -65.5, z1: -13.5, y0: 1.7, y1: 25 };
// 💈 the barber's chair
export const CHAIR = [-31, -52];
export const COUNTER = { x0: GLASS.x, x1: -36.4, z0: -66.4, z1: -37.6, top: 6.6 };
export const STAGE = { x0: 18.6, x1: 26.4, z0: -50.5, z1: -23, top: 1.2 };
export const TILL = { x: 25, z: -9.5, w: 16 };
export const ISLES = [
  { x: -1, z: -31, w: 19, d: 4.6 }, // glasses
  { x: -1, z: -46, w: 23.5, d: 4.6 }, // what goes round your neck
];
export const CASE_TOP = 7.6;
export const CASE_GLASS = 5; // (how high the glass goes from there)
export const ROBE = { x0: -31, x1: -7, z: N_FACE + 6.2, back: N_FACE + 0.7, top: 28 }; // your wardrobe
const ROBE_X = (ROBE.x0 + ROBE.x1) / 2;
const ROBE_Z = (ROBE.z + ROBE.back) / 2;
export const ROBE_SHELVES = [4.6, 7.9, 11.2, 14.5];
export const HAT_SHELVES = [6.4, 12, 17.6];
export const HELD_SHELVES = [7.4, 12.6];
export const REACH = 27; // how far off you can point at something
// the grand ones, on the stage (the rest of the outfits are on hangers)
export const GRAND = ['tracksuit', 'tux', 'goldsuit', 'sequin', 'bathrobe'];

const rect = (x0, z0, x1, z1) => ({ rect: [x0, z0, x1, z1] });
/** What you can't walk through (for immerse()). */
export const COLLIDERS = [
  rect(X0, COUNTER.z0 - 1, COUNTER.x1, COUNTER.z1),
  rect(X0, Z0, W_FACE + 1.6, 0),
  { circle: [...CHAIR, 3.4] },
  ...ISLES.map(({ x, z, w, d }) => rect(x - w / 2, z - d / 2, x + w / 2, z + d / 2)),
  rect(STAGE.x0, STAGE.z0, STAGE.x1, STAGE.z1),
  rect(38.4, -52.6, X1, 0),
  rect(ROBE.x0 - 0.5, Z0, ROBE.x1 + 0.5, ROBE.z),
  rect(X0, Z0, X1, N_FACE + 1.2),
  rect(1, Z0, 17.6, -61.6),
  rect(26, -63, 39.6, -56),
  rect(38.8, -58, X1, -54.8),
  rect(TILL.x - TILL.w / 2 - 0.6, TILL.z - 2.8, X1, 0),
  rect(-39, S_FACE - 4.1, -13, 0),
  rect(X0, -12.6, W_FACE + 4, 0),
];

// ---------- 🪵 what you can't point through ----------
/**
 * The furniture as plain boxes: [x0, y0, z0, x1, y1, z1]. Look at a bit of wood and it's a bit of wood
 * you're looking at, not whatever's hung up behind it. (The cases' glass isn't in here: that's what glass
 * is for.) Move something in style3d.js and it wants moving here.
 */
const box = (w, h, d, x, y, z) => [x - w / 2, y - h / 2, z - d / 2, x + w / 2, y + h / 2, z + d / 2];
export const SOLIDS = [
  // 💈 the counter, and the two steps up the back of it
  [COUNTER.x0, 0, COUNTER.z0, COUNTER.x1 - 0.5, COUNTER.top - 0.5, COUNTER.z1],
  [COUNTER.x0, COUNTER.top - 0.5, COUNTER.z0 - 0.2, COUNTER.x1 + 0.1, COUNTER.top, COUNTER.z1 + 0.2],
  [COUNTER.x0, COUNTER.top, COUNTER.z0, COUNTER.x0 + 3.9, COUNTER.top + 0.9, COUNTER.z1],
  [COUNTER.x0, COUNTER.top + 0.9, COUNTER.z0, COUNTER.x0 + 1.95, COUNTER.top + 1.8, COUNTER.z1],
  // …and the back of the chair, and its headrest
  box(1.7, 5.7, 3.9, CHAIR[0] + 2.5, 7.4, CHAIR[1]),
  box(1.1, 1.6, 2.2, CHAIR[0] + 3, 11.1, CHAIR[1]),
  // 👕 the rails, the shoes' shelf, the plinth under it all, and the stage
  ...[[21.8, -52.2, -25.2], [10.6, -52.2, -25.2], [21.2, -24, -3.6]].map(([y, a, b]) => [39.66, y - 0.14, a, 39.94, y + 0.14, b]),
  box(3.8, 0.4, 20.4, 41, 8.2, -13.8),
  box(0.2, 0.5, 20.4, 39, 8.3, -13.8),
  box(4.2, 1, 48.8, 41, 0.6, -27.9),
  [STAGE.x0 - 0.1, 0, STAGE.z0 - 0.1, STAGE.x1 + 0.1, STAGE.top, STAGE.z1 + 0.1],
  // 🎩 the hats' shelves
  ...HAT_SHELVES.map((y) => box(25.6, 0.45, 4, -26, y, S_FACE - 2)),
  ...[-38.7, -13.3].map((x) => box(0.5, 20.4, 4.1, x, 11.2, S_FACE - 2)),
  box(26, 1, 4.4, -26, 21.7, S_FACE - 2),
  box(25.6, 2.2, 4, -26, 1.2, S_FACE - 2),
  // ✋ …and the ones by the mirror
  ...HELD_SHELVES.map((y) => box(3.2, 0.4, 10, W_FACE + 2.2, y, -7.3)),
  ...[-12.2, -2.4].map((z) => box(3.2, 16.6, 0.4, W_FACE + 2.2, 8.4, z)),
  // 😎 ⛓️ the cases: the wooden half, and the brass the glass is held in
  ...ISLES.flatMap(({ x, z, w, d }) => [
    box(w, CASE_TOP, d, x, CASE_TOP / 2, z),
    box(w + 0.3, 0.3, d + 0.3, x, CASE_TOP - 0.5, z),
    ...[-1, 1].flatMap((sx) => [-1, 1].map((sz) => box(0.16, CASE_GLASS, 0.16, x + sx * (w / 2 - 0.05), CASE_TOP + CASE_GLASS / 2, z + sz * (d / 2 - 0.05)))),
    ...[-1, 1].map((s) => box(w + 0.1, 0.16, 0.16, x, CASE_TOP + CASE_GLASS, z + s * (d / 2 - 0.05))),
    ...[-1, 1].map((s) => box(w - 0.6, 0.08, 0.1, x, CASE_TOP + CASE_GLASS - 0.15, z + s * (d / 2 - 0.2))),
    ...[-1, 1].map((s) => box(0.16, 0.16, d, x + s * (w / 2 - 0.05), CASE_TOP + CASE_GLASS, z)),
  ]),
  // 🚪 the wardrobe: its back, its sides, its lid, its foot, its shelves and rail, and the doors
  [ROBE.x0, 0, ROBE.back, ROBE.x1, ROBE.top, ROBE.back + 0.4],
  [ROBE.x0, 0, ROBE.back, ROBE.x0 + 0.6, ROBE.top, ROBE.z],
  [ROBE.x1 - 0.6, 0, ROBE.back, ROBE.x1, ROBE.top, ROBE.z],
  [ROBE.x0 - 0.7, ROBE.top - 0.15, ROBE.back - 0.25, ROBE.x1 + 0.7, ROBE.top + 1.35, ROBE.z + 0.65],
  [ROBE.x0, 0, ROBE.back, ROBE.x1, 1.4, ROBE.z],
  ...ROBE_SHELVES.map((y) => box(ROBE.x1 - ROBE.x0 - 1, 0.35, ROBE.z - ROBE.back - 0.5, ROBE_X, y, ROBE_Z - 0.1)),
  box(ROBE.x1 - ROBE.x0 - 1, 0.32, 0.32, ROBE_X, 25.2, ROBE_Z),
  ...[ROBE.x0 - 2.75, ROBE.x1 + 2.75].map((x) => box(5.2, ROBE.top - 1.6, 0.6, x, ROBE.top / 2 + 0.6, N_FACE + 1.15)),
  // 🖋️ the board the ink's on, the couch in front of it and his little table
  box(22.6, 9.4, 0.3, 31.8, 15.6, N_FACE + 0.75),
  box(9, 1.2, 4.2, 31, 5, -60.5),
  box(3.6, 0.8, 1.4, 31.5, 6.6, -57),
  box(3.2, 0.25, 2.4, 40.5, 6.2, -56.4),
  // 🧾 the tailor's counter, its marble and its padded edge, and the shelf his cloth's on
  box(TILL.w, 10, 2.6, TILL.x, 5, TILL.z),
  box(TILL.w + 1.2, 0.74, 4, TILL.x, 10.23, TILL.z - 0.3),
  box(TILL.w + 1, 0.9, 0.9, TILL.x, 10.2, TILL.z - 2.4),
  box(14, 0.4, 2.6, TILL.x, 18.4, S_FACE - 1.3),
];
/** How far along a ray (from o, d: which way, one long) it goes into a box: Infinity if it never does, or starts inside it. */
export function into([x0, y0, z0, x1, y1, z1], o, d) {
  let near = -Infinity;
  let far = Infinity;
  for (const [a, b, p, v] of [[x0, x1, o.x, d.x], [y0, y1, o.y, d.y], [z0, z1, o.z, d.z]]) {
    if (Math.abs(v) < 1e-9) {
      if (p < a || p > b) return Infinity;
      continue;
    }
    const s = (a - p) / v;
    const e = (b - p) / v;
    near = Math.max(near, Math.min(s, e));
    far = Math.min(far, Math.max(s, e));
  }
  return near <= far && near > 0 ? near : Infinity;
}
/** …and how far it is to the first bit of furniture in the way. */
export const wood = (o, d) => SOLIDS.reduce((n, b) => Math.min(n, into(b, o, d)), Infinity);

// ---------- 🏷️ a place for everything ----------
// at: where it stands (or hangs from), tag: where its price is [x, y, z, which way it faces], mid: the
// middle of it, near enough (that's where you'd look)
const along = (i, n, a, b) => a + ((b - a) * (i + 0.5)) / n;
const down = (i, n) => along(i, n, COUNTER.z0 + 0.4, COUNTER.z1 - 0.4); // (the length of the barber's counter)
const onCase = (isle, i) => {
  const { x, z, w, d } = isle;
  const at = along(i, 6, x - w / 2, x + w / 2);
  return { at: [at, CASE_TOP, z], tag: [at, CASE_TOP - 1.4, z + d / 2 + 0.05, 0], mid: [at, CASE_TOP + 1.5, z] };
};
const { x0: CX, x1: CX1, top: CT } = COUNTER;
export const PLACE = {
  hair: (i, z = down(i, 9)) => ({ at: [CX + 1.05, CT + 1.8, z], tag: [CX + 2.0, CT + 1.32, z, EAST], mid: [CX + 1.05, CT + 2.6, z] }),
  // (beards, then faces)
  mids: (i, z = down(i, 9)) => ({ at: [CX + 3, CT + 0.9, z], tag: [CX + 3.96, CT + 0.44, z, EAST], mid: [CX + 3, CT + 1.6, z] }),
  // (hands, then bottles)
  front: (i, z = down(i, 13)) => ({ at: [CX + 5, CT, z], tag: [CX1 + 0.16, CT - 0.62, z, EAST], mid: [CX + 5, CT + 0.9, z] }),
  rail: (i, z = -49.6 + i * 5.45) => ({ at: [39.8, 14, z], tag: [38.38, 13.5, z, WEST], mid: [39.8, 18, z] }),
  stage: (i, z = -47.4 + i * 5.4) => ({ at: [22.8, STAGE.top, z], tag: [STAGE.x0 + 0.1, STAGE.top + 5.2, z, WEST], mid: [22.8, 11, z] }),
  pants: (i, z = -49.9 + i * 4.5) => ({ at: [39.8, 9.2, z], tag: [38.34, 9.2, z, WEST], mid: [39.8, 7.5, z] }),
  shirt: (i, z = -22.4 + i * 3.45) => ({ at: [39.8, 16.05, z], tag: [38.9, 15.5, z, WEST], mid: [39.8, 18, z] }),
  shoes: (i, z = -22 + i * 4.1) => ({ at: [41, 8.42, z], tag: [38.86, 8, z, WEST], mid: [40.4, 8.9, z] }),
  hat: (i) => {
    const row = Math.floor(i / 5);
    const x = -36 + (i % 5) * 5 + (row === 2 ? 2.5 : 0);
    const y = HAT_SHELVES[2 - row] + 0.25;
    return { at: [x, y, S_FACE - 2.1], tag: [x, y - 0.24, S_FACE - 4.15, NORTH], mid: [x, y + 1.3, S_FACE - 2.4] };
  },
  glasses: (i) => onCase(ISLES[0], i),
  neck: (i) => onCase(ISLES[1], i),
  held: (i) => {
    const z = -10.9 + (i % 4) * 2.4;
    const y = HELD_SHELVES[i < 4 ? 1 : 0] + 0.2;
    return { at: [W_FACE + 2.2, y, z], tag: [W_FACE + 3.95, y - 0.65, z, EAST], mid: [W_FACE + 2.2, y + (i % 4 === 1 && i < 4 ? 0.95 : 0.4), z] };
  },
  back: (i, x = [3.6, 8.6, 14.4][i]) => ({ at: [x, 8.2, -65.2], tag: [x, 6.9, -64.9, 0], mid: [x, 12.5, -65.2] }),
  tattoo: (i, x = 23.1 + i * 4.35) => ({ at: [x, 16.2, N_FACE + 1.05], tag: [x, 13.1, N_FACE + 1.1, 0], mid: [x, 16.2, N_FACE + 1.05] }),
  build: (i, x = TILL.x + 7 - i * 1.95) => ({ at: [x, 10.62, TILL.z - 0.4], tag: [x, 9.1, TILL.z - 2.75, NORTH], mid: [x, 14, TILL.z - 0.4] }),
  sex: (i, x = TILL.x - 3.1 - i * 1.95) => ({ at: [x, 10.62, TILL.z - 0.4], tag: [x, 9.1, TILL.z - 2.75, NORTH], mid: [x, 14, TILL.z - 0.4] }),
};
/** …and where the one you own is, in your wardrobe: the n-th of its kind. */
export function hung(slot, n, id = '') {
  const x = (i, of) => along(i, of, ROBE.x0 + 1, ROBE.x1 - 1);
  const at = {
    // (a bathrobe's a long thing)
    top: () => [x(n, 10), id === 'bathrobe' ? 19.6 : 18, ROBE_Z],
    hat: () => [x(n % 7, 7), n < 7 ? 14.68 : 11.38, ROBE_Z + 0.2],
    glasses: () => [x(n, 14), 8.1, ROBE_Z + 0.8],
    held: () => [x(6 + n, 14), 8.1, ROBE_Z + 0.6],
    neck: () => [x(n, 9), 4.78, ROBE_Z + 0.6],
    back: () => [x(6 + n, 9), 4.9, ROBE_Z + 0.4],
  }[slot]();
  const [up, out] = { top: [3.5, 0], hat: [0.25, 0.5], glasses: [0.2, 0.9], held: [0.25, 0], neck: [1.2, 0], back: [1.2, 0] }[slot];
  return { at, mid: [at[0], at[1] + up, at[2] + out] };
}
/** The four frames on the wardrobe's doors, and the plate under each that saves a look in it. */
export const FRAMES = [0, 1, 2, 3].map((i) => [i < 2 ? ROBE.x0 - 2.75 : ROBE.x1 + 2.75, i % 2 ? 9.8 : 19.6, N_FACE + 1.5]);
export const PLATE = 3.2; // (how far under)
