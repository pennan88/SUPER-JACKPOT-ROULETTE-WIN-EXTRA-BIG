// 🗺️ The casino floor plan: where everything in the hall stands, in hall units (1 m is about 9
// units: the carpet's at y = -8 and your eyes are 14.8 above it). Just numbers, no three.js:
// scenery.js builds the roulette table and the slot machines from it, hall3d.js the rest of the
// furniture, main.js walks you (and the waiter) round it, and scripts/check-floor.mjs makes sure
// every archway can still be reached.
//
// Laid out like a Vegas floor, and as big as one: 69 metres by 40. In from the Strip through the glass
// doors in the north wall, down a stone avenue between the palms, and the ceiling goes up: the atrium,
// nine and a half metres high, a gallery round it with people leaning on the rail, and in the middle of
// that (past the ⛲ fountain) a rotunda on eight columns, a dome, and a chandelier the size of a house over the roulette
// table you play at. Pits full of dealers either side of it, the island bar behind you. Round the
// atrium, under the gallery, it's lower and cosier: the slot fields out west and out east (rows of
// banks, the odd carousel), the live-music lounge in the south-east, the 🍾 VIP lounge walled off in
// the south-west. Two avenues cross it: north to south from the Strip, and west to east from the bull
// to the dragon. North is -z: from your spot at the roulette table you look north, at the doors.
//
// Every room off the hall has its own stretch of wall (DOORS): a good few steps of panelling and a
// pilaster or two between one archway and the next, none of them shoved into a corner. The rooms
// behind the walls don't overlap either (check-floor.mjs sees to both).
//
//               [📺 studio]      [👗 style]     ═ THE STRIP ═  CASHIER [🛎️ hotel]     [🚫 staff]
//   z -196 ┌────────┴───────────────┴──────────────┤ 🚪🚪 ├──────▓▓▓──────┴──────────────┴──────┐
//          │   ▓▓▓▓  ▓▓▓▓       🌴            🌴   ┊      ┊  🌴   🚗   🌴        ▓▓▓▓  ▓▓▓▓      │
//        [🕹️]              ┌col────col────col────┊──────┊────col────col────col┐                [🏁]
//          │   ▓▓▓▓  ▓▓▓▓   │   craps   craps    ┊ (⛲) ┊    craps   craps     │  ▓▓▓▓  ▓▓▓▓      │
//          │   ▓▓▓▓   ◯    col  ┌─ ◗ ◗ ◗ ─┐    (  poker  )    ┌─ ◗ ◗ ◗ ─┐    col   ◯    ▓▓▓▓     │
//        [🐂] ═ ═ ═ ═ ═ ═ ═ │   │  pit W  │   ( ◖ boss ◗ )   │  pit E  │     │ ═ ═ ═ ═ ═ ═ ═ [🐉]
//          │   ▓▓▓▓  ▓▓▓▓  col  └─ ◖ ◖ ◖ ─┘    ( roulette )   └─ ◖ ◖ ◖ ─┘    col  ▓▓▓▓  ▓▓▓▓     │
//          │   ▓▓▓▓   ◯     │    ┌ ◗ ◗ ┐         (you)          ┌ ◗ ◗ ┐       │    ◯    ▓▓▓▓     │
//          ▓   ▓▓▓▓  ▓▓▓▓   │    └ ◖ ◖ ┘    [  the island bar  ]└ ◖ ◖ ┘       │  ▓▓▓▓  ▓▓▓▓      │
//          ├────────┐       └col────col────col───────────────col────col────col┘                 [🅿️]
//          │ 🍾 VIP [🍾]          ◯                                       ◯   🛋️ the lounge 🛋️    │
//   z 164  └────────┴───────[🃏 blackjack]──────[🍺 pong]──────[🍽️ kitchen]─🖼️──────[ 🎹 stage ]─┘
//        x -312                                  x 0                                          x 312

// (top: the ceiling over everything but the atrium)
export const HALL = { x0: -312, x1: 312, z0: -196, z1: 164, top: 40 };
export const DOOR_W = 22;
export const DOOR_H = 24;

// ---------- 🏛️ the atrium, the gallery round it and the rotunda in the middle ----------
// top: its ceiling (nine and a half metres over the carpet). gallery: a floor up, under the same
// ceiling, running round outside the atrium's edge over the slots: its floor's height and how deep it is
export const ATRIUM = { x0: -170, x1: 170, z0: -118, z1: 104, top: 78, gallery: { floor: 42, deep: 26 } };
// the dome over the pit: its middle, the hole in the atrium's ceiling, how high the drum and the dome
// go, and the ring of columns that hold it all up
export const ROTUNDA = { x: 0, z: -12, r: 56, drum: 94, dome: 128, ring: 52, n: 8, column: 3.1 };
/** The rotunda's round columns: [x, z]. */
export const rotundaColumns = () =>
  Array.from({ length: ROTUNDA.n }, (_, i) => {
    const a = ((i + 0.5) / ROTUNDA.n) * Math.PI * 2;
    return [ROTUNDA.x + Math.sin(a) * ROTUNDA.ring, ROTUNDA.z + Math.cos(a) * ROTUNDA.ring];
  });
// the square ones along the atrium's edge, carpet to ceiling, the gallery's front hung between them. The
// avenues go through the gaps in the middle of each side
const COLS_X = [-170, -121, -72, -24, 24, 72, 121, 170];
const COLS_Z = [-76, -34, 10, 57];
export const ATRIUM_COLUMN = 2.6; // half as wide as it is
export const atriumColumns = () => [
  ...COLS_X.flatMap((x) => [[x, ATRIUM.z0], [x, ATRIUM.z1]]),
  ...COLS_Z.flatMap((z) => [[ATRIUM.x0, z], [ATRIUM.x1, z]]),
];

// ---------- 🌃 the way in off the Strip ----------
// a wall of glass and brass in the north wall (x: its middle, w: how wide), its doors (shut: it's a
// casino, nobody's ever seen leaving), and the Strip at night on the other side (strip3d.js)
export const ENTRANCE = { x: 0, w: 56, h: 34 };

// ---------- ⛲ the fountain ----------
// In the middle of the avenue in off the Strip, under its own chandelier, the craps tables either side: the
// first thing you see as you come in, and what you see over the roulette wheel when you look up. (water3d.js
// builds it and runs the water.) Heights are over the carpet.
// r: the outside of its basin (what you can't walk through), in: the inside of it, brim: how high the brim
// is, water: how high the water, bed: the bottom; drum: how thick the middle of it is, under the water;
// bowls: [how wide, how high its lip] the two over that; top: the goat's marble; stone: the dark polished
// marble you walk round it on
export const FOUNTAIN = { x: 0, z: -92, r: 11.6, in: 10.2, brim: 4.3, water: 3.7, bed: 0.9, drum: 2.7, bowls: [[5.4, 9.6], [2.9, 14.2]], top: 15.2, stone: 21 };

// ---------- 🚪 the archways, and the rooms behind them ----------
// Where each room's archway is on the hall's wall (at: its middle), the way the room runs off it,
// and the room's own floor: its eye height and box, in its own units (world.js addWing: the room is
// scaled so its eyes are yours; doorAt: where along the box's near side the archway is, if not in
// the middle). main.js registers the rooms from these, check-floor.mjs walks to every one and makes
// sure no two rooms' floors overlap behind the walls. Every room has its own stretch of wall: a good
// few steps of panelling and a pilaster or two between one archway and the next.
const EYE = 14.8; // (world.js EYE_H: your eyes above the carpet)
export const DOORS = {
  studio: { at: [-236, HALL.z0], out: 'n', eye: 2.9, box: [-9, -4.2, 9, 10] },
  // 👗 the boutique, first thing on your right as you come in off the Strip. Built in the hall's own
  // units (eye: EYE), ten metres by eight, the archway in the middle of its near side
  style: { at: [-124, HALL.z0], out: 'n', eye: EYE, box: [-45, -70, 45, 0] },
  hotel: { at: [122, HALL.z0], out: 'n', eye: 3.4, box: [-5.9, -8.4, 5.9, 7.4] },
  heist: { at: [236, HALL.z0], out: 'n', eye: 1.7, box: [-2, -20, 2, 6] },
  // 🏁 the lot (goat3d.js DERBY): its archway's at its far end, and it runs off north behind the casino
  derby: { at: [HALL.x1, -125], out: 'e', eye: 1.65, box: [-1, -15, 23, 0], doorAt: 22 },
  slots: { at: [HALL.x1, -12], out: 'e', eye: 7, box: [-20, -10, 20, 32] },
  parking: { at: [HALL.x1, 100], out: 'e', eye: 1.64, box: [-0.9, -10, 7.5, 6] },
  // 🍽️ a proper kitchen (hall3d.js fits it out round the sink at the far end: kitchen3d.js DishScene)
  kitchen: { at: [60, HALL.z1], out: 's', eye: 6.8, box: [-10.1, -4.5, 10.1, 21.5] },
  pong: { at: [-60, HALL.z1], out: 's', eye: 1.65, box: [-2.9, -2.4, 2.9, 5] }, // (room to walk round the table, and past Dave)
  blackjack: { at: [-170, HALL.z1], out: 's', eye: 2.35, box: [-8, -8, 8, 8] },
  rodeo: { at: [HALL.x0, -12], out: 'w', eye: 2.1, box: [-8.5, -8.5, 8.5, 8.5] },
  arcade: { at: [HALL.x0, -125], out: 'w', eye: EYE, box: [-18, -34, 18, -4] }, // (hall units: arcade3d.js)
  // (no archway: a bit of wall with a painting on it, brawl.js)
  secret: { at: [122, HALL.z1], out: 's', eye: EYE, box: [-11, -22, 11, 0], door: 8 },
};
/** A spot in a room, its own units → the hall's: [x, z] (world.js addWing's sums). */
export function spotIn({ at, out, eye, box, doorAt = 0 }, x, z) {
  const s = EYE / eye;
  const a = { n: 0, s: Math.PI, e: -Math.PI / 2, w: Math.PI / 2 }[out];
  const lx = (x - doorAt) * s;
  const lz = (z - box[3]) * s;
  return [at[0] + Math.cos(a) * lx + Math.sin(a) * lz, at[1] - Math.sin(a) * lx + Math.cos(a) * lz];
}
/** A room's floor in the hall's units, behind its wall: [x0, z0, x1, z1]. */
export function footprint(door) {
  const [bx0, bz0, bx1, bz1] = door.box;
  const xs = [];
  const zs = [];
  for (const [x, z] of [[bx0, bz0], [bx1, bz0], [bx0, bz1], [bx1, bz1]]) {
    const [hx, hz] = spotIn(door, x, z);
    xs.push(hx);
    zs.push(hz);
  }
  return [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)];
}
// ---------- the slot machines ----------
// one machine, as scenery.js builds it (×2.6): 6.8 a machine along a bank, its back 2.6 behind its
// centre, the button deck 4.3 in front, the stool 6.8 out (you sit with your knees under the deck)
export const MACHINE = { pitch: 6.8, back: 2.6, deck: 4.3, stool: 6.8, cap: 1.2 };
const SPINE = 2.85; // a machine's centre from the spine of a back-to-back bank

/**
 * The banks: a row of machines (n a side) running along `axis`, centred on (u along it, v across
 * it). sides 2: back to back, facing both ways; 1: against a wall, facing `face` (+1 / -1 across).
 * End caps at both ends with the progressive meter on them; a lit sign on the spine.
 */
// 🎰 the slot fields: two banks to a row, the odd one a carousel, the rows either side of the avenue out
// to the bull (west) and the dragon (east), a lane left free to the arcade's archway and the derby's
const ROWS = [-150, -101, -69, -37, 13, 45, 77];
const FIELD = { w: [-208, -264], e: [208, 264] }; // (the inner bank, the outer one)
// every bank and carousel wears one of the machines' themes (furniture3d.js THEMES, by number)
const GAMES = [
  ['7️⃣ LUCKY 7s', '#ff3d5a'],
  ['🐲 DRAGON GOLD', '#ffb020'],
  ['💰 MEGA BUCKS', '#3ef08a'],
  ['🍒 WILD CHERRY', '#ff4fa8'],
  ['⭐ BONUS SPIN', '#4dc9ff'],
  ['💎 DIAMOND 5s', '#b04dff'],
  ['★ JACKPOT ★', '#ffd23f'],
];
const game = (theme) => ({ theme, sign: GAMES[theme][0], color: GAMES[theme][1] });
// what stands where in each field: a theme for a bank, 'o' for a carousel (inner, outer; a row each)
const WEST = [[0, 4], ['o', 2], [5, 1], [3, 0], [1, 3], [4, 'o'], [2, 5]];
const EAST = [[1, 5], [3, 'o'], [0, 4], [2, 1], [5, 0], ['o', 2], [4, 3]];
const field = (side, list) =>
  ROWS.flatMap((z, r) => list[r].map((g, i) => ({ id: `${side}${r}${'io'[i]}`, x: FIELD[side][i], z, g })));
const SPOTS = [...field('w', WEST), ...field('e', EAST)];
export const BANKS = [
  ...SPOTS.filter((b) => b.g !== 'o').map((b) => ({ id: b.id, axis: 'x', u: b.x, v: b.z, n: 6, sides: 2, ...game(b.g) })),
  // (against the west wall, between the bull ring's archway and the VIP lounge, and its twin in the east)
  { id: 'cw', axis: 'z', u: 62, v: HALL.x0 + 4, n: 5, sides: 1, face: 1, ...game(3) },
  { id: 'ce', axis: 'z', u: 48, v: HALL.x1 - 4, n: 5, sides: 1, face: -1, ...game(0) },
];
/** A carousel: n machines round a sign tower, facing out. */
export const CAROUSELS = [
  ...SPOTS.filter((b) => b.g === 'o').map((b) => ({ id: b.id, x: b.x, z: b.z, n: 6, r: 8, ...game(6) })),
  // …and one of its own on the way along the south side
  { id: 'cs', x: -115, z: 130, n: 6, r: 8, ...game(6) },
];

const TAU = Math.PI * 2;
/** (u along, v across) → [x, z] for a bank */
export const bankXZ = (b, u, v) => (b.axis === 'x' ? [u, v] : [v, u]);
/** which way a machine faces when it faces +v (s = 1) or -v (s = -1) across its bank */
const faceYaw = (b, s) => (b.axis === 'x' ? (s > 0 ? 0 : Math.PI) : s > 0 ? Math.PI / 2 : -Math.PI / 2);
/** how far a bank runs either side of its middle, end caps and all */
export const bankHalf = (b) => (b.n * MACHINE.pitch) / 2 + MACHINE.cap;

/** Every slot machine on the floor: [{ x, z, yaw, bank }] (yaw: the way its screen faces). */
export function machines() {
  const out = [];
  for (const b of BANKS) {
    const sides = b.sides === 2 ? [-1, 1] : [b.face];
    for (const s of sides) {
      for (let i = 0; i < b.n; i++) {
        const u = b.u + (i - (b.n - 1) / 2) * MACHINE.pitch;
        const [x, z] = bankXZ(b, u, b.sides === 2 ? b.v + s * SPINE : b.v);
        out.push({ x, z, yaw: faceYaw(b, s), bank: b.id });
      }
    }
  }
  for (const c of CAROUSELS) {
    for (let i = 0; i < c.n; i++) {
      const a = (i / c.n) * TAU + Math.PI / c.n;
      out.push({ x: c.x + Math.sin(a) * c.r, z: c.z + Math.cos(a) * c.r, yaw: a, bank: c.id });
    }
  }
  return out;
}

/** A stool in front of every machine: [x, z]. */
export function slotStools() {
  const out = [];
  for (const b of BANKS) {
    const sides = b.sides === 2 ? [-1, 1] : [b.face];
    for (const s of sides) {
      for (let i = 0; i < b.n; i++) {
        const u = b.u + (i - (b.n - 1) / 2) * MACHINE.pitch;
        const v = (b.sides === 2 ? b.v + s * SPINE : b.v) + s * MACHINE.stool;
        out.push(bankXZ(b, u, v));
      }
    }
  }
  for (const c of CAROUSELS) {
    for (let i = 0; i < c.n; i++) {
      const a = (i / c.n) * TAU + Math.PI / c.n;
      const r = c.r + MACHINE.stool - 0.6;
      out.push([c.x + Math.sin(a) * r, c.z + Math.cos(a) * r]);
    }
  }
  return out;
}

// ---------- the pit ----------
// 🎡 the roulette table: you stand at the near end (z = 17.2, looking north at the wheel), the
// croupier at the wheel end. Its felt and wheel are where the game wants them (layout.js); the
// cabinet's built round them (scenery.js)
export const ROULETTE = {
  rect: [0, 4, 12.5, 11.6, 3],
  croupier: [0, -9.6],
  // chairs: [x, z, yaw] (yaw: the way you'd face, sat in it). Two either side of your spot, two each side
  chairs: [
    [-8.6, 19.4, Math.PI],
    [8.6, 19.4, Math.PI],
    [-14.9, 5.5, Math.PI / 2],
    [-14.9, 11.5, Math.PI / 2],
    [14.9, 5.5, -Math.PI / 2],
    [14.9, 11.5, -Math.PI / 2],
  ],
};

/**
 * The other tables (props: nobody's dealt a hand at them yet). Blackjack-shaped: the dealer's
 * straight side at (x, z), the players' arc out along dir. 1.8 m across, 0.9 m deep.
 */
export const KIDNEY = { w: 16, d: 8, chairR: 11 };
export const PIT_TABLES = [
  { id: 'w', x: -26, z: -18.5, dir: [-1, 0], felt: 'blackjack', color: ['#1f56b8', '#0a1c48'] },
  { id: 'e', x: 26, z: -18.5, dir: [1, 0], felt: 'baccarat', color: ['#9a1832', '#3a0612'] },
  { id: 'n', x: 0, z: -33, dir: [0, -1], felt: 'poker', color: ['#15864c', '#073d22'] },
];
/** where a pit table's chairs go: five round the arc, each [x, z, yaw] facing the felt */
export function tableChairs(t) {
  const [dx, dz] = t.dir;
  const out = [];
  for (const deg of [-60, -30, 0, 30, 60]) {
    const a = (deg * Math.PI) / 180;
    // along dir by cos, across by sin (across is dir turned a quarter)
    const ox = dx * Math.cos(a) - dz * Math.sin(a);
    const oz = dz * Math.cos(a) + dx * Math.sin(a);
    out.push([t.x + ox * KIDNEY.chairR, t.z + oz * KIDNEY.chairR, Math.atan2(-ox, -oz)]);
  }
  return out;
}
/** the dealer stands behind the straight side, facing the players */
export const tableDealer = (t) => [t.x - t.dir[0] * 3.4, t.z - t.dir[1] * 3.4, Math.atan2(t.dir[0], t.dir[1])];

export const PIT = {
  podium: [0, -18], // the pit boss's desk…
  boss: [0, -21.4], // …and him behind it, watching your table
  // marble columns at the pit's corners (square, `half` either side), a bowl of light on each
  columns: [[-30, -33], [30, -33], [-30, -4], [30, -4]],
  column: 2.2,
  // the velvet ropes that close the pit off between the tables: [[ax, az], [bx, bz]]
  ropes: [
    [[-30, -33], [-9.1, -33]],
    [[-30, -33], [-26, -27.4]],
    [[-30, -4], [-26, -9.6]],
    [[-30, -4], [-13, -2.2]],
    [[30, -33], [9.1, -33]],
    [[30, -33], [26, -27.4]],
    [[30, -4], [26, -9.6]],
    [[30, -4], [13, -2.2]],
  ],
};

// 🃏 …and the pits either side of it, two rows of tables back to back with the dealers in between and a
// boss at his podium, roped off like yours. [middle x, z, tables in a row, how far apart the rows are]
const FELT = [PIT_TABLES[0], PIT_TABLES[1], PIT_TABLES[2]].map(({ felt, color }) => ({ felt, color }));
const APART = 30; // from one table to the next in a row
function sidePit(id, x, z, n, deep) {
  const tables = [];
  const ropes = [];
  const w = ((n - 1) / 2) * APART;
  for (const s of [-1, 1]) {
    const tz = z + (s * deep) / 2;
    for (let i = 0; i < n; i++) {
      tables.push({ id: `${id}${s < 0 ? 'n' : 's'}${i}`, x: x - w + i * APART, z: tz, dir: [0, s], ...FELT[(i + (s > 0 ? 1 : 0) + id.length) % 3] });
      if (i) ropes.push([[x - w + (i - 1) * APART + 9.4, tz], [x - w + i * APART - 9.4, tz]]);
    }
    ropes.push([[x + s * (w + 9.4), z - deep / 2], [x + s * (w + 9.4), z + deep / 2]]);
  }
  return { id, x, z, w: w + 9.4, deep, tables, ropes, podium: [x, z], boss: [x, z - 3.4] };
}
export const SIDE_PITS = [
  sidePit('west', -108, -18, 3, 32),
  sidePit('east', 108, -18, 3, 32),
  sidePit('sw', -106, 64, 2, 24),
  sidePit('se', 106, 64, 2, 24),
];
/** Every table on the floor but your own: the pit's, and the side pits'. */
export const TABLES = [...PIT_TABLES, ...SIDE_PITS.flatMap((p) => p.tables)];

// 🎲 the craps tables, north of the pits: a long tub (w along x, d deep), two dealers and a stickman on
// the south side, everybody else leaning in from the north and the ends
export const CRAPS = { w: 26, d: 11, at: [[-62, -88], [-122, -88], [62, -88], [122, -88]] };
/** the crew at a craps table: [x, z, yaw] */
export const crapsCrew = ([x, z]) => [-7, 0, 7].map((o) => [x + o, z + CRAPS.d / 2 + 2.2, Math.PI]);
/** …and the places round the rail: [x, z, yaw] */
export const crapsRail = ([x, z]) => [
  ...[-10, -5.5, -1, 3.5, 8].map((o) => [x + o, z - CRAPS.d / 2 - 2.2, 0]),
  [x - CRAPS.w / 2 - 2.2, z - 1.5, Math.PI / 2],
  [x + CRAPS.w / 2 + 2.2, z - 1.5, -Math.PI / 2],
];

// ---------- round the walls ----------
// 💰 the cashier's cage, set into the north wall between the doors and the hotel: centre x, width,
// how far it comes out
export const CAGE = { x: 68, w: 34, d: 7 };
export const CAGE_FACE = HALL.z0 + 1; // the north wall's face
// where the Prince comes from (rival.js): the cage, counting his money, presumably
export const CAGE_SPOT = [CAGE.x - 24, CAGE_FACE + 24];
// 🕹️ the arcade: a neon room off the west wall like the others (arcade3d.js builds what's in it,
// hall3d.js its walls), 36 across and 30 deep, in hall units (it's built in them), its two cabinets
// against the far wall
export const ARCADE = DOORS.arcade;
// 🍸 the bar: an island in the atrium, right behind your spot, a tower of bottles down the middle of it
// and a counter all the way round (hall3d.js builds it). z: its middle; deep: from there to the outside
// of the counter; the stools stand `stool` out
export const BAR = { x0: -30, x1: 30, z: 76, deep: 12.6, stool: 15.2 };
// the 🍾 card on its counter (vip.js), facing your table: [x, z, yaw]
export const BAR_CARD = [6, BAR.z - 11, Math.PI];
/** The island's stools: [x, z, yaw] (yaw: the way you'd face, sat on it). */
export function barStools() {
  const out = [];
  for (const s of [-1, 1]) for (let x = BAR.x0 + 4; x <= BAR.x1 - 3.9; x += 5.2) out.push([x, BAR.z + s * BAR.stool, s > 0 ? Math.PI : 0]);
  return out;
}
// high-top tables, two stools at each: round the bar, by the stage, near the doors
export const LOUNGE = [[-44, 88], [44, 88], [146, 122], [148, 146], [286, 126], [-28, -138], [28, -138]];
// 🎹 the live-music lounge, south-east: a stage against the south wall, sofas in front of it
export const STAGE = { x: 222, w: 56, d: 18, h: 2.6 };
// sofas: [x, z, yaw] (yaw: the way you'd face, sat on it), 15 wide, each with a low table in front
export const SOFAS = [
  [192, 128, 0], [222, 120, 0], [252, 128, 0],
  [176, 146, Math.PI / 2], [268, 146, -Math.PI / 2],
  [-172, 127, Math.PI], [66, 138, Math.PI],
];
export const SOFA = { w: 15, d: 6, table: 7.4 };
// 🚗 WIN THIS CAR: on a turntable by the cashier's, where you'll walk past it with your wages
export const PRIZE = { x: 72, z: -148, r: 18.5 };
// 🐐 the golden goat: the house's lucky statue, in front of the boutique (everybody rubs its nose)
export const STATUE = { x: -112, z: -146, r: 9 };
// 🧳 the bell desk, by the hotel's archway
export const BELL_DESK = [160, HALL.z0 + 9, 14];
// …and who stands about on duty: the doormen either side of the glass, the man behind the bell desk
// ([x, z, yaw]; crowd3d.js puts them there, furnitureColliders() makes them solid)
export const DOORMEN = [-1, 1].map((s) => [ENTRANCE.x + s * (ENTRANCE.w / 2 - 2.5), HALL.z0 + 5, 0]);
export const BELLMAN = [BELL_DESK[0], BELL_DESK[1] - 4, 0];
// where people hang about: Dave by the bar (he comes from there, and staggers back), your date by
// the high-top, somebody else over from the slot banks (dave.js, girlfriend.js)
export const BAR_SPOT = [BAR.x1 + 11, BAR.z - 14];
export const BY_HIGHTOP = [-52, 80];
export const SLOTS_SIDE = [159, 25];

// 🍾 the VIP lounge: a room of its own in the south-west corner. Its north and east walls stand on the
// carpet (hall3d.js: velvet inside, dressed like the hall outside); its back and side are the hall's
// own, with velvet over them. One archway, in the east wall (`door`, out onto the floor), a red
// carpet and a rope line in front of it. Inside: a black glass floor, its own little bar against the
// back wall (`bar`: the bottle girls come out from behind it), two booths along the west wall (at
// these z), and the booth you're shown to. It's part of the hall, not a room off it (world.js): the
// waiter, Dave and your drinks all find you in here like anywhere else on the floor.
export const VIP_ROOM = { x0: HALL.x0, x1: HALL.x0 + 60, z0: HALL.z1 - 56, z1: HALL.z1, door: [HALL.x0 + 60, HALL.z1 - 30], bar: { x0: HALL.x0 + 12, x1: HALL.x0 + 40 }, booths: [HALL.z1 - 36, HALL.z1 - 22] };
// …and the booth (vip.js builds it): a velvet sofa curled round the spot you're shown to (x, z),
// facing `face`, and a dance floor in front of it (radius r, its middle `ahead` out). From the sofa
// you look at the dancers and the lounge's bar, the archway off to your left: the rest of the casino
// (and the rooms off it) stay out of sight. You sit `seat` back from the spot. You're walked in past
// `approach` [deg, r]: the last few steps in, and the turn to sit down, never swing your eyes out
// through the archway. Angles in degrees, 0 = +z (towards the lounge's bar), 90 = +x (the archway)
export const VIP = { x: HALL.x0 + 28, z: HALL.z1 - 45, face: 0, r: 8, ahead: 12, seat: 3.4, approach: [55, 7], sofa: { r: 4.6, from: 100, to: 260 }, side: [304, 5.6] };
const vipAt = (deg, r) => [VIP.x + Math.sin((deg * Math.PI) / 180) * r, VIP.z + Math.cos((deg * Math.PI) / 180) * r];
// the lounge's bar: the back wall's face (the velvet on the hall's wall), and the bottle girls' way
// out: behind the counter, past its end, a step out onto the floor ([x, z])
const VIP_FACE = HALL.z1 - 1.3;
export const VIP_SERVICE = {
  face: VIP_FACE,
  back: [(VIP_ROOM.bar.x0 + VIP_ROOM.bar.x1) / 2, VIP_FACE - 5.6],
  end: [VIP_ROOM.bar.x1 + 3, VIP_FACE - 5.6],
  out: [VIP_ROOM.bar.x1 + 3, VIP_FACE - 15.7],
};
// the rope line either side of the red carpet, out from the lounge's archway: [[ax, az], [bx, bz]]
export const VIP_ROPES = [-1, 1].map((s) => [[VIP_ROOM.x1 + 3, VIP_ROOM.door[1] + s * (DOOR_W / 2 + 2.5)], [VIP_ROOM.x1 + 13, VIP_ROOM.door[1] + s * (DOOR_W / 2 + 2.5)]]);

// palms in brass planters: down both sides of the avenue in from the Strip, in the corners, on the
// long stretches of wall, a few in the lounge
export const PALMS = [
  ...[-186, -164, -142].flatMap((z) => [[-34, z], [34, z]]),
  [-304, -188], [304, -188], [-180, -188], [-76, -188], [180, -188], [288, -188],
  [-305, 101], [HALL.x0 + 5, HALL.z1 - 51], [VIP_ROOM.x1 - 5, HALL.z1 - 5],
  [-222, 156], [-116, 156], [-24, 156], [24, 156], [104, 156], [180, 157], [264, 157], [304, 157],
  [304, 70], [-304, -80], [304, -80], [-304, -160], [304, -160],
];
// chandeliers: [x, z, size, the ceiling they hang from] (the one in the rotunda's hall3d.js's own)
export const CHANDELIERS = [
  ...[[-108, -18, 1.7], [108, -18, 1.7], [-106, 64, 1.4], [106, 64, 1.4], [0, -92, 1.6], [0, 76, 1.2], [-92, -88, 1.2], [92, -88, 1.2]].map((c) => [...c, ATRIUM.top]),
  ...[[0, -140, 0.8], [0, -170, 0.8], [-236, -125, 0.7], [236, -125, 0.7], [-236, -12, 0.7], [236, -12, 0.7], [-124, -158, 0.7], [-160, 132, 0.6], [-60, 134, 0.6], [60, 134, 0.6], [222, 132, 0.8]].map((c) => [...c, HALL.top]),
];
// 🖼️ the collection: your power-ups in their frames over a shelf of trophies, in the middle of the south
// wall between the beer pong and the kitchen: straight behind the island bar, a palm either side (hall3d.js
// builds the cabinet, cardwall3d.js hangs what's yours in it). x, z: the middle of it, on the wall's face;
// face: the way it looks; w: how wide, d: how far the cupboard under it comes out
export const CARD_WALL = { x: 0, z: HALL.z1 - 1, face: [0, -1], w: 27.6, d: 3.2 };
/** A spot in front of it: this far out from the wall, this far along it. [x, z] */
export const byCardWall = (out, along = 0) => [CARD_WALL.x + CARD_WALL.face[0] * out + CARD_WALL.face[1] * along, CARD_WALL.z + CARD_WALL.face[1] * out - CARD_WALL.face[0] * along];
// stretches of each hall wall to keep clear of pilasters and sconces (something stands against it):
// along x for the north and south walls, along z for the west and east
const [W_BANK, E_BANK] = ['cw', 'ce'].map((id) => BANKS.find((b) => b.id === id));
const keepBank = (b) => [b.u - bankHalf(b) - 2, b.u + bankHalf(b) + 2];
export const KEEP = {
  n: [[CAGE.x - CAGE.w / 2 - 2, CAGE.x + CAGE.w / 2 + 2], [BELL_DESK[0] - 8, BELL_DESK[0] + 8]], // (the cage, the bell desk's sign)
  s: [[HALL.x0, VIP_ROOM.x1 + 3], [CARD_WALL.x - CARD_WALL.w / 2 - 2, CARD_WALL.x + CARD_WALL.w / 2 + 2], [STAGE.x - STAGE.w / 2 - 2, STAGE.x + STAGE.w / 2 + 2]], // (the lounge, the collection, the stage)
  w: [keepBank(W_BANK), [VIP_ROOM.z0 - 3, HALL.z1]], // (the Wild Cherry bank, the lounge)
  e: [keepBank(E_BANK)],
};

// 🚶 where a stroll goes (a regular off for a wander, others3d.js): [x, z, then the point they stand
// looking at]. All clear floor, a few steps out from what they've come to see
const OUT_V = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] };
const towards = ({ at: [x, z], out }, d) => [x - OUT_V[out][0] * d, z - OUT_V[out][1] * d, x, z];
const bank = (id) => BANKS.find((b) => b.id === id);
const beside = (b, dz = 16) => [b.u, b.v + dz, b.u, b.v];
// (the bank where the other players sit, if they're on the machines: others3d.js. No guests on it)
export const FRIENDS_BANK = 'e3o';
export const HANGOUTS = [
  [BAR.x1 + 12, BAR.z + 4, 0, BAR.z], // the bar, from the end of it
  [CAGE.x, CAGE_FACE + 16, CAGE.x, CAGE_FACE], // the cashier's cage
  beside(bank('w3i'), 18), // the slots by the avenue out to the bull
  [W_BANK.v + 15, W_BANK.u, W_BANK.v, W_BANK.u], // the Wild Cherry bank
  [CAROUSELS[0].x + 21, CAROUSELS[0].z, CAROUSELS[0].x, CAROUSELS[0].z], // the jackpot carousel
  [ENTRANCE.x + 8, HALL.z0 + 24, ENTRANCE.x, HALL.z0], // the doors, and the Strip outside
  [PRIZE.x, PRIZE.z + PRIZE.r + 6, PRIZE.x, PRIZE.z], // the car you're not going to win
  towards(DOORS.slots, 16), // Dragon Rush, through its archway
  towards(DOORS.pong, 15), // the beer pong
  towards(DOORS.blackjack, 15), // the blackjack room
  towards(DOORS.rodeo, 16), // Ol' Payout
  [VIP_ROOM.x1 + 16, VIP_ROOM.door[1], VIP_ROOM.x1, VIP_ROOM.door[1]], // the VIP lounge's rope: who's in there tonight?
  [-22, 27, 0, 8], // the wheel, over somebody's shoulder
  [FOUNTAIN.x, FOUNTAIN.z + 16.5, FOUNTAIN.x, FOUNTAIN.z], // the fountain (they've thrown their last dollar in it)
  [...byCardWall(17, 3), CARD_WALL.x, CARD_WALL.z], // your cards, on the wall
];

// 🧍 the guests who've stopped for a chat: [x, z, how many], stood in a ring, out of the avenues' way
export const CHATS = [
  [-35, -86, 3], [112, -148, 3], [92, -88, 3], [-92, -88, 2], [-58, -168, 4], [-160, -160, 3], [150, -166, 3], [200, -174, 2],
  [63, 38, 3], [-63, 38, 3], [-20, 134, 3], [28, 132, 2], [104, 128, 3], [-200, 128, 4],
  [-300, -46, 2], [300, 12, 2], [-292, 92, 3], [286, 92, 2], [160, 104 + 24, 2], [-150, -52, 2], [152, 34, 2],
];
/** …where each of them stands: [x, z, yaw] (the group's own turn comes from where it is). */
export const chatSpots = ([x, z, n]) =>
  Array.from({ length: n }, (_, i) => {
    const a = (i / n) * TAU + x * 0.37 + z * 0.11;
    const r = n > 2 ? 3.6 : 2.9;
    return [x + Math.sin(a) * r, z + Math.cos(a) * r, a + Math.PI];
  });

// 🚶 …and the ones on their way somewhere: rounds they walk, all night: [[x, z], …], back to the start.
// Clear floor all the way, and either side of it: they keep to their own right (strolls.js; check-floor.mjs
// and check-strolls.mjs walk them), and step aside for you
export const ROUNDS = [
  // round the outside of the atrium, under the gallery
  [[-180, -125.4], [180, -125.4], [180, -12], [180, 111.6], [60, 113], [-60, 113], [-180, 111.6], [-180, -12]],
  // round the pits, just inside the columns (and behind the fountain)
  [[-159, -108], [-30, -108], [0, -109.6], [30, -108], [159, -108], [159, -12], [159, 96], [70, 96.6], [0, 96.7], [-70, 96.6], [-159, 96], [-159, -12]],
  // in off the Strip, round the fountain, a look at the big table, and out again
  [[-11, -184], [-11, -124], [-18, -107], [-19, -88], [-25, -76], [-38, -70], [-60, -56], [-60, 14], [-34, 47], [0, 50], [34, 47], [60, 14], [60, -56], [38, -70], [25, -76], [19, -88], [18, -107], [11, -124], [11, -184]],
  // west to the bull and back
  [[-190, -18], [-290, -18], [-290, -6], [-190, -6]],
  // east to the dragon and back
  [[190, -18], [290, -18], [290, -6], [190, -6]],
];

// ---------- what you can't walk through ----------
const circle = (x, z, r) => ({ circle: [x, z, r] });
const rect = (cx, cz, hw, hd, cr = 0.3) => ({ rect: [cx, cz, hw, hd, cr] });
// (nothing up at your shoulder to put a hand out to: 🥴 drunk3d.js)
const low = (c) => ({ ...c, low: true });

/** Everything standing on the floor (not the walls, the archways, the bar or the palms: hall3d.js). */
export function furnitureColliders() {
  const out = [];
  // the roulette table, its chairs and the croupier
  out.push({ rect: [...ROULETTE.rect] });
  out.push(circle(...ROULETTE.croupier, 2));
  for (const [x, z] of ROULETTE.chairs) out.push(circle(x, z, 1.9));
  // the pit tables, their chairs and dealers
  for (const t of TABLES) {
    const [dx, dz] = t.dir;
    const along = KIDNEY.d / 2 + 0.2;
    const cx = t.x + dx * along;
    const cz = t.z + dz * along;
    const ha = KIDNEY.d / 2 + 1.1; // along dir, the dealer's edge to the rail
    const hc = KIDNEY.w / 2 + 0.8; // across
    out.push(rect(cx, cz, dx ? ha : hc, dx ? hc : ha, 3));
    // …and the knee room between the rail and the chairs. There's no squeezing in there, but put down in
    // it you were stood fast, table behind you and chair in front (and that one's under your nose: you
    // look right over it, and it's a wall made of nothing). Now it's out past the chairs with you
    const knees = (KIDNEY.chairR - 0.5) / 2;
    out.push(low(rect(t.x + dx * knees, t.z + dz * knees, dx ? knees : KIDNEY.w / 2, dx ? KIDNEY.w / 2 : knees, knees)));
    for (const [x, z] of tableChairs(t)) out.push(circle(x, z, 1.9));
    const [x, z] = tableDealer(t);
    out.push(circle(x, z, 1.8));
  }
  out.push(low(rect(PIT.podium[0], PIT.podium[1], 3.4, 2.1)));
  out.push(circle(...PIT.boss, 1.8));
  for (const [x, z] of PIT.columns) out.push(rect(x, z, PIT.column, PIT.column, 0.2));
  // the side pits: the same, their ropes straight
  for (const p of SIDE_PITS) {
    out.push(low(rect(...p.podium, 3.4, 2.1)), circle(...p.boss, 1.8));
    for (const [[ax, az], [bx, bz]] of p.ropes) out.push(low(rect((ax + bx) / 2, (az + bz) / 2, Math.abs(bx - ax) / 2 + 0.6, Math.abs(bz - az) / 2 + 0.6)));
  }
  // the craps tables, and everybody round them
  for (const at of CRAPS.at) {
    out.push(rect(...at, CRAPS.w / 2 + 0.6, CRAPS.d / 2 + 0.6, 3));
    for (const [x, z] of [...crapsCrew(at), ...crapsRail(at)]) out.push(circle(x, z, 1.7));
  }
  // what holds the roof up
  for (const [x, z] of atriumColumns()) out.push(rect(x, z, ATRIUM_COLUMN + 0.6, ATRIUM_COLUMN + 0.6, 0.2));
  for (const [x, z] of rotundaColumns()) out.push(circle(x, z, ROTUNDA.column + 1));
  // the fountain
  out.push(low(circle(FOUNTAIN.x, FOUNTAIN.z, FOUNTAIN.r)));
  // the island bar and its stools
  out.push(low(rect((BAR.x0 + BAR.x1) / 2, BAR.z, (BAR.x1 - BAR.x0) / 2 + 1, BAR.deep, 1)));
  for (const [x, z] of barStools()) out.push(circle(x, z, 1.5));
  // the sofas and their tables, the stage, the car, the bell desk
  for (const [x, z, yaw] of SOFAS) {
    const [fx, fz] = [Math.sin(yaw), Math.cos(yaw)];
    const along = Math.abs(fx) > 0.5;
    out.push(low(rect(x, z, along ? SOFA.d / 2 : SOFA.w / 2, along ? SOFA.w / 2 : SOFA.d / 2, 0.5)));
    out.push(low(circle(x + fx * SOFA.table, z + fz * SOFA.table, 2)));
  }
  out.push(low(rect(STAGE.x, HALL.z1 - 1 - STAGE.d / 2, STAGE.w / 2, STAGE.d / 2)));
  out.push(low(circle(PRIZE.x, PRIZE.z, PRIZE.r)), low(circle(STATUE.x, STATUE.z, STATUE.r)));
  out.push(low(rect(BELL_DESK[0], BELL_DESK[1], BELL_DESK[2] / 2, 2.4)));
  // the doormen, the man at the bell desk, the guests who are stood about
  for (const [x, z] of [...DOORMEN, BELLMAN]) out.push(circle(x, z, 1.7));
  for (const g of CHATS) for (const [x, z] of chatSpots(g)) out.push(circle(x, z, 1.7));
  // the ropes: a string of little circles along each (the posts stand at the ends)
  for (const [[ax, az], [bx, bz]] of PIT.ropes) {
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 1.2));
    for (let i = 0; i <= n; i++) out.push(circle(ax + ((bx - ax) * i) / n, az + ((bz - az) * i) / n, 0.6));
  }
  // the slot banks (machines and end caps as one block) and their stools
  for (const b of BANKS) {
    const ha = bankHalf(b);
    let v0 = b.v - SPINE - MACHINE.deck;
    let v1 = b.v + SPINE + MACHINE.deck;
    if (b.sides !== 2) {
      v0 = b.v - b.face * MACHINE.back;
      v1 = b.v + b.face * MACHINE.deck;
      if (v0 > v1) [v0, v1] = [v1, v0];
    }
    const [cx, cz] = bankXZ(b, b.u, (v0 + v1) / 2);
    const hv = (v1 - v0) / 2;
    out.push(rect(cx, cz, b.axis === 'x' ? ha : hv, b.axis === 'x' ? hv : ha));
  }
  for (const c of CAROUSELS) out.push(circle(c.x, c.z, c.r + MACHINE.deck + 0.4));
  for (const [x, z] of slotStools()) out.push(circle(x, z, 1.2));
  // the cage, the lounge
  out.push(rect(CAGE.x, CAGE_FACE + CAGE.d / 2, CAGE.w / 2 + 1.2, CAGE.d / 2, 0.2));
  for (const [x, z] of LOUNGE) out.push(circle(x, z, 4.6));
  out.push(...vipColliders());
  return out;
}

/** The VIP booth's sofa (a string of circles round its curve, seat and back) and its side table. */
export function vipColliders() {
  const out = [];
  const { r, from, to } = VIP.sofa;
  for (let a = from; a <= to + 0.01; a += 20) out.push(circle(...vipAt(a, r), 1.9));
  out.push(circle(...vipAt(...VIP.side), 1.5));
  return out;
}
/** A point in the booth: deg round from +z, r out from where you stand. [x, z] */
export const vipPoint = vipAt;

/** The palms and the glass doors, as hall3d.js builds them; and in the VIP lounge, its bar, its booths and their
 *  tables, and the rope line out front. */
export function wallsideColliders() {
  const { bar, booths } = VIP_ROOM;
  const out = [
    // the glass on to the Strip (a wall you can see through)
    { rect: [ENTRANCE.x, HALL.z0, ENTRANCE.w / 2, 1, 0.01] },
    ...PALMS.map(([x, z]) => low(circle(x, z, 2.8))),
    // the lounge's bar: the back bar and the counter (no stools: they bring it to you)
    { rect: [(bar.x0 + bar.x1) / 2, VIP_FACE - 6.55, (bar.x1 - bar.x0) / 2 + 0.6, 6.55, 0.01], low: true },
  ];
  out.push(cardWallCollider());
  for (const z of booths) out.push(low(rect(VIP_ROOM.x0 + 4, z, 2.8, 6.2, 0.2)), circle(VIP_ROOM.x0 + 11, z, 1.8));
  for (const [[ax, az], [bx, bz]] of VIP_ROPES) {
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 1.2));
    for (let i = 0; i <= n; i++) out.push(circle(ax + ((bx - ax) * i) / n, az + ((bz - az) * i) / n, 0.6));
  }
  return out;
}

/** The collection's cupboard. */
export const cardWallCollider = () => {
  const { face: [fx], w, d } = CARD_WALL;
  const [hd, hw] = [d / 2, w / 2 + 0.6];
  return { rect: [...byCardWall(hd), fx ? hd : hw, fx ? hw : hd, 0.01] };
};

/** The VIP lounge's own two walls, standing on the carpet (the hall's are its back and side), with
 *  the gap for its archway and the archway's pillars: as hall3d.js builds them. */
export function loungeWalls() {
  const T = 2;
  const { x0, x1, z0, z1, door } = VIP_ROOM;
  const g0 = door[1] - DOOR_W / 2;
  const g1 = door[1] + DOOR_W / 2;
  const p = DOOR_W / 2 + 1.1;
  return [
    { rect: [(x0 + x1) / 2, z0, (x1 - x0) / 2, T / 2, 0.01] },
    { rect: [x1, (z0 + g0) / 2, T / 2, (g0 - z0) / 2, 0.01] },
    { rect: [x1, (g1 + z1) / 2, T / 2, (z1 - g1) / 2, 0.01] },
    { rect: [x1, door[1] - p, (T + 2.4) / 2, 1.1, 0.01] },
    { rect: [x1, door[1] + p, (T + 2.4) / 2, 1.1, 0.01] },
  ];
}

// ---------- 🧱 bumping into it ----------
/** How wide you are (fpcontrols.js), from your middle to your elbow. */
export const BODY = 1.1;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
/** Out of whatever you're in: p ({ x, z }) is moved to just clear of every thing in list
 *  ({ circle: [x, z, r] } / { rect: [cx, cz, halfW, halfD, cornerR] }), one after the other. */
export function pushOut(p, list, r = BODY) {
  for (const c of list) {
    if (c.circle) {
      const [x, z, cr] = c.circle;
      const dx = p.x - x;
      const dz = p.z - z;
      const d = Math.hypot(dx, dz);
      const min = cr + r;
      if (d < min && d > 1e-6) {
        p.x = x + (dx / d) * min;
        p.z = z + (dz / d) * min;
      }
    } else if (c.rect) {
      // a rounded rectangle: push out from the nearest point of its inner rectangle
      const [cx, cz, hw, hd, cr = 0] = c.rect;
      const ix = hw - cr;
      const iz = hd - cr;
      const ox = p.x - cx;
      const oz = p.z - cz;
      const dx = ox - clamp(ox, -ix, ix);
      const dz = oz - clamp(oz, -iz, iz);
      const d = Math.hypot(dx, dz);
      const min = cr + r;
      if (d >= min) continue;
      if (d > 1e-6) {
        p.x += (dx / d) * (min - d);
        p.z += (dz / d) * (min - d);
      } else if (ix - Math.abs(ox) < iz - Math.abs(oz)) {
        // well inside it: out by the nearest side. (It used to be out the front, always: a bar stool
        // nudged you into a room's side wall, and "the front" of a wall is its far end, outdoors)
        p.x = cx + (ox < 0 ? -1 : 1) * (hw + r);
      } else p.z = cz + (oz < 0 ? -1 : 1) * (hd + r);
    }
  }
  return p;
}

// ---------- 🧍 two of you on the one spot ----------
const ON_ME = 6.7; // (hall units, middle to middle) somebody this near is stood where you are…
const OFF_ME = 9; // …and it's only over once they're this far off, or they'd hop to and fro at the edge of it
const ASIDE = 7.4; // how far to the side they're drawn
const ELBOWS = 5.6; // …or at the least, with a chair in the way
/**
 * A friend whose place (p: { x, z }) is where you're stood (me): p is moved to a step to their right
 * instead (yaw: the way they face, 0 is -z), or to the left if that's the side they came from or there's
 * a table on the right, or behind them. clear(q): out of whatever's standing there (pushOut).
 * held: what this said last time. → which way they've stepped ({ x, z }), or null: not in your way.
 */
export function stepAside(p, me, yaw, held = null, clear = (q) => q) {
  const x = p.x - me.x;
  const z = p.z - me.z;
  if (Math.hypot(x, z) > (held ? OFF_ME : ON_ME)) return null;
  const across = (w) => x * w.x + z * w.z;
  const beside = (w) => clear({ x: p.x + w.x * (ASIDE - across(w)), z: p.z + w.z * (ASIDE - across(w)) });
  const off = (q) => Math.hypot(q.x - me.x, q.z - me.z);
  let way = held;
  let at = held && beside(held);
  // (they keep to that side of you, till they're well past you on the other or it's got a table in it)
  if (!at || across(held) < -0.4 * ON_ME || off(at) < ELBOWS * 0.8) {
    const right = { x: Math.cos(yaw), z: -Math.sin(yaw) };
    const left = { x: -right.x, z: -right.z };
    const ways = across(right) < -0.25 * ON_ME ? [left, right] : [right, left];
    ways.push({ x: Math.sin(yaw), z: Math.cos(yaw) }, { x: -Math.sin(yaw), z: -Math.cos(yaw) });
    if (held) ways.unshift({ x: -held.x, z: -held.z });
    at = null;
    for (const w of ways) {
      const q = beside(w);
      if (at && off(q) <= off(at)) continue;
      (at = q), (way = w);
      if (off(q) >= ELBOWS) break;
    }
  }
  p.x = at.x;
  p.z = at.z;
  return way;
}
/** …and on their way from one side of you to the other they go round you, not through you: p, on its way
 *  to `to`, is kept at arm's length from me. */
export function goRound(p, me, to, dt) {
  const R = ELBOWS * 0.9;
  let x = p.x - me.x;
  let z = p.z - me.z;
  const d = Math.hypot(x, z);
  if (d >= R) return p;
  if (d > 1e-3) (x /= d), (z /= d);
  else (x = 1), (z = 0);
  const tx = to.x - me.x;
  const tz = to.z - me.z;
  if (x * tx + z * tz < 0) {
    const turn = (x * tz - z * tx < 0 ? -1 : 1) * Math.min(0.3, dt * 4); // (the short way round. Dead opposite: either)
    [x, z] = [x * Math.cos(turn) - z * Math.sin(turn), x * Math.sin(turn) + z * Math.cos(turn)];
  }
  p.x = me.x + x * R;
  p.z = me.z + z * R;
  return p;
}

// ---------- 🚶 finding your way round it ----------
/**
 * A way across the floor that keeps clear of everything in `colliders` ({ circle } / { rect }, as
 * fpcontrols.js): a grid over the hall, one cell a unit, each knowing how far it is from the
 * nearest thing in the way. A* across it, keeping to the middle of the aisles where it can, then
 * pulled straight wherever there's a clear line. Built the first time it's asked (or prepare()).
 * route(p, q): [{ x, z }, …] ending exactly at q. p and q may be just off the floor (in an archway).
 * cell: how big a square is. wedged: p may be somewhere you can only just stand (between a stool and
 * the wall): the way starts from the nearest bit of floor that does lead to q.
 */
export function makeRouter(colliders, hall = HALL, { clear = 1.7, comfy = 4.5, sight = 2.1, cell = 1, wedged = false } = {}) {
  const x0 = hall.x0;
  const z0 = hall.z0;
  const nx = Math.round((hall.x1 - hall.x0) / cell);
  const nz = Math.round((hall.z1 - hall.z0) / cell);
  let dist = null;
  let part = null; // each free cell's patch of floor (prepare)

  function prepare() {
    if (dist) return;
    dist = new Float32Array(nx * nz).fill(99);
    const reach = comfy + 1;
    for (const c of colliders) {
      let f;
      let bx0;
      let bx1;
      let bz0;
      let bz1;
      if (c.circle) {
        const [cx, cz, r] = c.circle;
        f = (x, z) => Math.sqrt((x - cx) * (x - cx) + (z - cz) * (z - cz)) - r;
        [bx0, bx1, bz0, bz1] = [cx - r, cx + r, cz - r, cz + r];
      } else if (c.rect) {
        const [cx, cz, hw, hd, cr = 0] = c.rect;
        const ix = Math.max(hw - cr, 0);
        const iz = Math.max(hd - cr, 0);
        f = (x, z) => {
          const dx = Math.max(Math.abs(x - cx) - ix, 0);
          const dz = Math.max(Math.abs(z - cz) - iz, 0);
          return Math.sqrt(dx * dx + dz * dz) - cr;
        };
        [bx0, bx1, bz0, bz1] = [cx - hw, cx + hw, cz - hd, cz + hd];
      } else continue;
      const i0 = Math.max(0, Math.floor((bx0 - reach - x0) / cell));
      const i1 = Math.min(nx - 1, Math.ceil((bx1 + reach - x0) / cell));
      const j0 = Math.max(0, Math.floor((bz0 - reach - z0) / cell));
      const j1 = Math.min(nz - 1, Math.ceil((bz1 + reach - z0) / cell));
      for (let j = j0; j <= j1; j++) {
        const z = z0 + (j + 0.5) * cell;
        for (let i = i0; i <= i1; i++) {
          const d = f(x0 + (i + 0.5) * cell, z);
          const k = j * nx + i;
          if (d < dist[k]) dist[k] = d;
        }
      }
    }
    // which bits of floor join up (the way A* steps: no cutting a corner past something), so a walk
    // to somewhere you can't get to (into the roped-off pit) is known to be hopeless straight away,
    // not after a look at every cell on the floor
    part = new Int32Array(nx * nz).fill(-1);
    const stack = new Int32Array(nx * nz);
    let parts = 0;
    for (let k0 = 0; k0 < nx * nz; k0++) {
      if (part[k0] >= 0 || dist[k0] < clear) continue;
      part[k0] = parts;
      let top = 0;
      stack[top++] = k0;
      while (top) {
        const k = stack[--top];
        const i = k % nx;
        const j = (k / nx) | 0;
        for (let dj = -1; dj <= 1; dj++) {
          for (let di = -1; di <= 1; di++) {
            const a = i + di;
            const b = j + dj;
            if ((!di && !dj) || a < 0 || b < 0 || a >= nx || b >= nz) continue;
            const q = b * nx + a;
            if (part[q] >= 0 || dist[q] < clear) continue;
            if (di && dj && (dist[j * nx + a] < clear || dist[b * nx + i] < clear)) continue;
            part[q] = parts;
            stack[top++] = q;
          }
        }
      }
      parts++;
    }
  }

  const cellI = (x) => Math.min(nx - 1, Math.max(0, Math.floor((x - x0) / cell)));
  const cellJ = (z) => Math.min(nz - 1, Math.max(0, Math.floor((z - z0) / cell)));
  const inside = (x, z) => x >= x0 && x < x0 + nx * cell && z >= z0 && z < z0 + nz * cell;
  const at = (x, z) => (inside(x, z) ? dist[cellJ(z) * nx + cellI(x)] : 99); // (off the floor: an archway)

  /** a straight line from a to b with room to walk it */
  function seen(a, b, need = sight) {
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    const n = Math.max(1, Math.ceil(len / 0.5));
    for (let i = 1; i < n; i++) {
      const t = i / n;
      if (at(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t) < need) return false;
    }
    return true;
  }

  /** the free cell nearest p (p itself, if there's room there); on: only on this patch of floor */
  function snap(p, on = -1) {
    const ci = cellI(p.x);
    const cj = cellJ(p.z);
    const free = (k) => dist[k] >= clear && (on < 0 || part[k] === on);
    if (free(cj * nx + ci)) return cj * nx + ci;
    for (let r = 1; r < 30; r++) {
      let best = -1;
      let bd = Infinity;
      for (let j = cj - r; j <= cj + r; j++) {
        for (let i = ci - r; i <= ci + r; i++) {
          if (Math.max(Math.abs(i - ci), Math.abs(j - cj)) !== r || i < 0 || j < 0 || i >= nx || j >= nz) continue;
          const k = j * nx + i;
          const d = (i - ci) ** 2 + (j - cj) ** 2;
          if (d < bd && free(k)) [best, bd] = [k, d];
        }
      }
      if (best >= 0) return best;
    }
    return -1;
  }

  // A*'s scratch: made once, kept (a fresh set for every walk was a lot of garbage on a floor this
  // size). A cell's g and from only count if it was touched on this search (stamp)
  let G = null;
  let FROM = null;
  let STAMP = null;
  let SHUT = null;
  let gen = 0;
  let HK = new Int32Array(4096); // the open list: a binary heap of cells…
  let HF = new Float64Array(4096); // …by f
  function astar(s, t) {
    const N = nx * nz;
    if (!G) {
      G = new Float32Array(N);
      FROM = new Int32Array(N);
      STAMP = new Int32Array(N);
      SHUT = new Int32Array(N);
    }
    gen++;
    let n = 0;
    const push = (k, f) => {
      if (n === HK.length) {
        const k2 = new Int32Array(n * 2);
        const f2 = new Float64Array(n * 2);
        k2.set(HK);
        f2.set(HF);
        HK = k2;
        HF = f2;
      }
      let i = n++;
      while (i > 0) {
        const p = (i - 1) >> 1;
        if (HF[p] <= f) break;
        HK[i] = HK[p];
        HF[i] = HF[p];
        i = p;
      }
      HK[i] = k;
      HF[i] = f;
    };
    const pop = () => {
      const top = HK[0];
      const lk = HK[--n];
      const lf = HF[n];
      let i = 0;
      for (;;) {
        const l = i * 2 + 1;
        if (l >= n) break;
        const r = l + 1;
        const m = r < n && HF[r] < HF[l] ? r : l;
        if (HF[m] >= lf) break;
        HK[i] = HK[m];
        HF[i] = HF[m];
        i = m;
      }
      HK[i] = lk;
      HF[i] = lf;
      return top;
    };
    const ti = t % nx;
    const tj = (t / nx) | 0;
    // (leaning a little on the straight-line guess: a walk across this floor looks at far fewer
    // cells for it, and comes out the same once it's pulled straight)
    const h = (k) => {
      const dx = Math.abs((k % nx) - ti);
      const dz = Math.abs(((k / nx) | 0) - tj);
      return (Math.max(dx, dz) + 0.414 * Math.min(dx, dz)) * 1.25;
    };
    // keep to the middle of an aisle: a cell near something costs a bit more to cross
    const cost = (k) => (dist[k] < comfy ? 1 + (comfy - dist[k]) * 0.5 : 1);
    const gOf = (k) => (STAMP[k] === gen ? G[k] : Infinity);
    STAMP[s] = gen;
    G[s] = 0;
    FROM[s] = -1;
    push(s, h(s));
    while (n) {
      const k = pop();
      if (k === t) break;
      if (SHUT[k] === gen) continue;
      SHUT[k] = gen;
      const i = k % nx;
      const j = (k / nx) | 0;
      const gk = G[k];
      for (let dj = -1; dj <= 1; dj++) {
        for (let di = -1; di <= 1; di++) {
          if (!di && !dj) continue;
          const a = i + di;
          const b = j + dj;
          if (a < 0 || b < 0 || a >= nx || b >= nz) continue;
          const q = b * nx + a;
          if (SHUT[q] === gen || dist[q] < clear) continue;
          // no cutting a corner past something
          if (di && dj && (dist[j * nx + a] < clear || dist[b * nx + i] < clear)) continue;
          const ng = gk + (di && dj ? 1.414 : 1) * cost(q);
          if (ng < gOf(q)) {
            STAMP[q] = gen;
            G[q] = ng;
            FROM[q] = k;
            push(q, ng + h(q));
          }
        }
      }
    }
    if (s !== t && (STAMP[t] !== gen || FROM[t] < 0)) return null;
    const path = [];
    for (let k = t; k >= 0; k = k === s ? -1 : FROM[k]) path.push({ x: x0 + ((k % nx) + 0.5) * cell, z: z0 + (((k / nx) | 0) + 0.5) * cell });
    return path.reverse();
  }

  function route(p, q) {
    prepare();
    const end = { x: q.x, z: q.z };
    if (seen(p, q)) return [end];
    const t = snap(q);
    const s = snap(p, wedged && t >= 0 ? part[t] : -1);
    const cells = s >= 0 && t >= 0 && part[s] === part[t] ? astar(s, t) : null;
    if (!cells) return [end]; // (nowhere to go: straight there, and the walls will stop you)
    // pull it straight: from where you are, on to the furthest point you can see clear
    const out = [];
    let cur = { x: p.x, z: p.z };
    let i = -1;
    while (i < cells.length - 1) {
      let j = cells.length - 1;
      while (j > i + 1 && !seen(cur, cells[j])) j--;
      cur = cells[j];
      out.push(cur);
      i = j;
    }
    // and off the grid to exactly where you were going
    const last = out[out.length - 1];
    if (Math.hypot(last.x - end.x, last.z - end.z) > 0.01) {
      if (out.length > 1 && seen(out[out.length - 2], end)) out[out.length - 1] = end;
      else out.push(end);
    }
    return out;
  }

  return { prepare, route, seen: (a, b) => (prepare(), seen(a, b)), distAt: (x, z) => (prepare(), at(x, z)) };
}

/**
 * The way out of a room off the hall, round its furniture: a finer map of just its floor and the few
 * steps of carpet outside its archway. (You're let into tighter spots than the hall's router would
 * ever send anybody, so it finds its way out from those too.)
 * @param door       { at, dir } the archway's middle, and which way the room runs from it
 * @param box        [x0, z0, x1, z1] the room's floor, hall units
 * @param colliders  everything in the way: the hall's things (the walls are among them) and the room's
 * out(p): [{ x, z }, …] from p to 10 out in front of the archway
 */
export function makeWayOut({ at, dir }, [x0, z0, x1, z1], colliders) {
  const OUT = 10;
  const porch = OUT + 2;
  const [dx, dz] = dir;
  const floor = {
    x0: dx > 0 ? x0 - porch : x0,
    x1: dx < 0 ? x1 + porch : x1,
    z0: dz > 0 ? z0 - porch : z0,
    z1: dz < 0 ? z1 + porch : z1,
  };
  // (half a unit's fine enough for the gap between a stool and a bench; a big room's is a unit, or
  // working out the way would be a hitch)
  const cell = (floor.x1 - floor.x0) * (floor.z1 - floor.z0) > 6000 ? 1 : 0.5;
  const router = makeRouter(colliders, floor, { cell, clear: 1.3, comfy: 3.5, sight: 1.5, wedged: true });
  const end = { x: at[0] - dx * OUT, z: at[1] - dz * OUT };
  return { prepare: router.prepare, out: (p) => router.route(p, end) };
}
