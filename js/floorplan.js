// 🗺️ The casino floor plan: where everything in the hall stands, in hall units (1 m is about 9
// units: the carpet's at y = -8 and your eyes are 14.8 above it). Just numbers, no three.js:
// scenery.js builds the roulette table and the slot machines from it, hall3d.js the rest of the
// furniture, main.js walks you (and the waiter) round it, and scripts/check-floor.mjs makes sure
// every archway can still be reached.
//
// Laid out like a real floor: a table-games pit in the middle (the roulette table you play at, with
// its croupier, and three more tables round a pit podium, roped off), a carpeted racetrack round
// it, slot banks in straight rows and one carousel out towards the walls (back to back, end caps
// facing the aisles, a stool at every machine), the cashier's cage on the north wall, the bar and
// its lounge in the south-west. North is -z: from your spot at the roulette table you look north.
//
//   z -66 ┌──[🎡 studio]─┬──────┬[ CASHIER ]─────[🛎️ hotel]──[N bank]───[🚫 staff]────────┐
//         │          [🕹️ arcade]│
//         │                                                            ╭──────╮        [🏁]
//         │ ▓▓▓▓▓ NW bank ▓▓▓▓    ┌col──── poker ────col┐               │ NE   │         │
//         │ ▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓     │   ◖21   podium   21◗│               │carou-│         │
//   z 0  [🐂]                     └col── roulette ──col┘               │ sel  │       [🐉]
//         │          ▓W isle▓         (you stand here)          ▓E isle▓╰──────╯         │
//         │ ◯ ◯ lounge                                                     ▓▓ SE bank ▓▓ │
//         │ [ the bar ]              ▓S bank▓                                            [🅿️]
//   z 60  └─────────────[🃏 blackjack]────────────[🍺 pong]──────[🍽️ kitchen]────────────┘
//        x -100                            x 0                                      x 100

export const HALL = { x0: -100, x1: 100, z0: -66, z1: 60, top: 40 };
export const DOOR_W = 16;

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
export const BANKS = [
  { id: 'nw', axis: 'x', u: -81.7, v: -36, n: 4, sides: 2, sign: '7️⃣ LUCKY 7s', color: '#ff3d5a' },
  { id: 'se', axis: 'x', u: 85.1, v: 30, n: 3, sides: 2, sign: '🐲 DRAGON GOLD', color: '#ffb020' },
  { id: 's', axis: 'z', u: 45.1, v: -10, n: 3, sides: 2, sign: '💰 MEGA BUCKS', color: '#3ef08a' },
  { id: 'n', axis: 'x', u: 48.5, v: -62, n: 3, sides: 1, face: 1, sign: '🍒 WILD CHERRY', color: '#ff4fa8' },
  { id: 'wi', axis: 'z', u: 10, v: -52, n: 2, sides: 2, sign: '⭐ BONUS SPIN', color: '#4dc9ff' },
  { id: 'ei', axis: 'z', u: 14, v: 52, n: 2, sides: 2, sign: '💎 DIAMOND 5s', color: '#b04dff' },
];
/** A carousel: n machines round a sign tower, facing out. */
export const CAROUSELS = [{ id: 'ne', x: 80, z: -34, n: 6, r: 8, sign: '★ JACKPOT ★', color: '#ffd23f' }];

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
  // marble columns at the pit's corners (square, `half` either side)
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

// ---------- round the walls ----------
// 💰 the cashier's cage, set into the north wall: centre x, width, how far it comes out
export const CAGE = { x: -6, w: 26, d: 7 };
export const CAGE_FACE = HALL.z0 + 1; // the north wall's face
// 🕹️ the arcade: a little room built into the hall against the north wall, between the studio's
// archway and the cage (its walls: hall3d.js, round the arcade wing's box). Its archway's in its west
// wall (`at`, facing the aisle up to the studio) and it runs east from there (`out`), the cabinets
// against its far wall. Its back wall stands on the hall's, so there's nothing behind it
export const ARCADE = { x0: -40.25, z0: HALL.z0 + 2, x1: -21.25, z1: -40.5, at: [-40.25, -52.25], out: 'e' };
// 🍸 the bar along the south wall (hall3d.js builds it), and its lounge: a high-top table
export const BAR = { x0: -94, x1: -60 };
export const LOUNGE = [[-64, 30]];
// 🍾 …and the VIP booth (vip.js builds it), tucked into the corner by the bar: a velvet sofa curled
// round the spot you're shown to (x, z), facing `face`, and a little dance floor in front of it
// (radius r, its middle `ahead` out). From the sofa you look at the dancers, the bar and the corner,
// not down the hall: the far end of the casino (and the rooms off it) stay behind you. You sit
// `seat` back from the spot. You're walked in past `approach` [deg, r]: the last few steps in, and
// the turn to sit down, never swing your eyes down the hall. Angles in degrees, 0 = +z (towards the
// bar), 90 = +x (out onto the floor)
export const VIP = { x: -83, z: 18, face: 330, r: 8, ahead: 12, seat: 3.4, approach: [25, 7], sofa: { r: 4.6, from: 70, to: 230 }, side: [274, 5.6] };
const vipAt = (deg, r) => [VIP.x + Math.sin((deg * Math.PI) / 180) * r, VIP.z + Math.cos((deg * Math.PI) / 180) * r];
// (the SE one stands by the kitchen: the garage archway needs that corner; and the NE one's moved
// out of the 🏁 derby's way, to the side of its archway)
export const PALMS = [[-93, -59], [94, -42], [76, 55], [41, 55]];
// chandeliers: [x, z, size]
export const CHANDELIERS = [[0, -19, 1], [-48, -42, 0.6], [48, -42, 0.6], [-30, 38, 0.6], [30, 38, 0.6]];
// stretches of each hall wall to keep clear of pilasters and sconces (something stands against it):
// along x for the north and south walls, along z for the west and east
export const KEEP = {
  n: [[ARCADE.x0 - 2, CAGE.x + CAGE.w / 2 + 2], [36.5, 61]], // (the arcade, then the cage)
  s: [[BAR.x0 - 3, BAR.x1 + 3], [-22, 2]],
  w: [[-48, -24], [16, 40]],
  e: [[18, 42]],
};

// ---------- what you can't walk through ----------
const circle = (x, z, r) => ({ circle: [x, z, r] });
const rect = (cx, cz, hw, hd, cr = 0.3) => ({ rect: [cx, cz, hw, hd, cr] });

/** Everything standing on the floor (not the walls, the archways, the bar or the palms: hall3d.js). */
export function furnitureColliders() {
  const out = [];
  // the roulette table, its chairs and the croupier
  out.push({ rect: [...ROULETTE.rect] });
  out.push(circle(...ROULETTE.croupier, 2));
  for (const [x, z] of ROULETTE.chairs) out.push(circle(x, z, 1.9));
  // the pit tables, their chairs and dealers
  for (const t of PIT_TABLES) {
    const [dx, dz] = t.dir;
    const along = KIDNEY.d / 2 + 0.2;
    const cx = t.x + dx * along;
    const cz = t.z + dz * along;
    const ha = KIDNEY.d / 2 + 1.1; // along dir, the dealer's edge to the rail
    const hc = KIDNEY.w / 2 + 0.8; // across
    out.push(rect(cx, cz, dx ? ha : hc, dx ? hc : ha, 3));
    for (const [x, z] of tableChairs(t)) out.push(circle(x, z, 1.9));
    const [x, z] = tableDealer(t);
    out.push(circle(x, z, 1.8));
  }
  out.push(rect(PIT.podium[0], PIT.podium[1], 3.4, 2.1));
  out.push(circle(...PIT.boss, 1.8));
  for (const [x, z] of PIT.columns) out.push(rect(x, z, PIT.column, PIT.column, 0.2));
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

/** The bar and the palms, as hall3d.js builds them. */
export function wallsideColliders() {
  const face = HALL.z1 - 1;
  const w = BAR.x1 - BAR.x0;
  return [
    { rect: [(BAR.x0 + BAR.x1) / 2, (face + face - 16.6) / 2, w / 2 + 1, 8.3, 0.01] },
    ...PALMS.map(([x, z]) => circle(x, z, 2.8)),
  ];
}

// ---------- 🚶 finding your way round it ----------
/**
 * A way across the floor that keeps clear of everything in `colliders` ({ circle } / { rect }, as
 * fpcontrols.js): a grid over the hall, one cell a unit, each knowing how far it is from the
 * nearest thing in the way. A* across it, keeping to the middle of the aisles where it can, then
 * pulled straight wherever there's a clear line. Built the first time it's asked (or prepare()).
 * route(p, q): [{ x, z }, …] ending exactly at q. p and q may be just off the floor (in an archway).
 */
export function makeRouter(colliders, hall = HALL, { clear = 1.7, comfy = 4.5, sight = 2.1 } = {}) {
  const x0 = hall.x0;
  const z0 = hall.z0;
  const nx = Math.round(hall.x1 - hall.x0);
  const nz = Math.round(hall.z1 - hall.z0);
  let dist = null;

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
        f = (x, z) => Math.hypot(x - cx, z - cz) - r;
        [bx0, bx1, bz0, bz1] = [cx - r, cx + r, cz - r, cz + r];
      } else if (c.rect) {
        const [cx, cz, hw, hd, cr = 0] = c.rect;
        const ix = Math.max(hw - cr, 0);
        const iz = Math.max(hd - cr, 0);
        f = (x, z) => Math.hypot(Math.max(Math.abs(x - cx) - ix, 0), Math.max(Math.abs(z - cz) - iz, 0)) - cr;
        [bx0, bx1, bz0, bz1] = [cx - hw, cx + hw, cz - hd, cz + hd];
      } else continue;
      const i0 = Math.max(0, Math.floor(bx0 - reach - x0));
      const i1 = Math.min(nx - 1, Math.ceil(bx1 + reach - x0));
      const j0 = Math.max(0, Math.floor(bz0 - reach - z0));
      const j1 = Math.min(nz - 1, Math.ceil(bz1 + reach - z0));
      for (let j = j0; j <= j1; j++) {
        const z = z0 + j + 0.5;
        for (let i = i0; i <= i1; i++) {
          const d = f(x0 + i + 0.5, z);
          const k = j * nx + i;
          if (d < dist[k]) dist[k] = d;
        }
      }
    }
  }

  const cellI = (x) => Math.min(nx - 1, Math.max(0, Math.floor(x - x0)));
  const cellJ = (z) => Math.min(nz - 1, Math.max(0, Math.floor(z - z0)));
  const inside = (x, z) => x >= x0 && x < x0 + nx && z >= z0 && z < z0 + nz;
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

  /** the free cell nearest p (p itself, if there's room there) */
  function snap(p) {
    const ci = cellI(p.x);
    const cj = cellJ(p.z);
    if (dist[cj * nx + ci] >= clear) return cj * nx + ci;
    for (let r = 1; r < 30; r++) {
      let best = -1;
      let bd = Infinity;
      for (let j = cj - r; j <= cj + r; j++) {
        for (let i = ci - r; i <= ci + r; i++) {
          if (Math.max(Math.abs(i - ci), Math.abs(j - cj)) !== r || i < 0 || j < 0 || i >= nx || j >= nz) continue;
          const k = j * nx + i;
          const d = (i - ci) ** 2 + (j - cj) ** 2;
          if (dist[k] >= clear && d < bd) [best, bd] = [k, d];
        }
      }
      if (best >= 0) return best;
    }
    return -1;
  }

  function astar(s, t) {
    const N = nx * nz;
    const g = new Float32Array(N).fill(Infinity);
    const from = new Int32Array(N).fill(-1);
    const shut = new Uint8Array(N);
    const heap = [];
    const fv = [];
    const push = (k, f) => {
      heap.push(k);
      fv.push(f);
      let i = heap.length - 1;
      while (i > 0) {
        const p = (i - 1) >> 1;
        if (fv[p] <= fv[i]) break;
        [heap[p], heap[i]] = [heap[i], heap[p]];
        [fv[p], fv[i]] = [fv[i], fv[p]];
        i = p;
      }
    };
    const pop = () => {
      const top = heap[0];
      const lk = heap.pop();
      const lf = fv.pop();
      if (heap.length) {
        heap[0] = lk;
        fv[0] = lf;
        let i = 0;
        for (;;) {
          const l = i * 2 + 1;
          const r = l + 1;
          let m = i;
          if (l < heap.length && fv[l] < fv[m]) m = l;
          if (r < heap.length && fv[r] < fv[m]) m = r;
          if (m === i) break;
          [heap[m], heap[i]] = [heap[i], heap[m]];
          [fv[m], fv[i]] = [fv[i], fv[m]];
          i = m;
        }
      }
      return top;
    };
    const ti = t % nx;
    const tj = (t / nx) | 0;
    const h = (k) => {
      const dx = Math.abs((k % nx) - ti);
      const dz = Math.abs(((k / nx) | 0) - tj);
      return Math.max(dx, dz) + 0.414 * Math.min(dx, dz);
    };
    // keep to the middle of an aisle: a cell near something costs a bit more to cross
    const cost = (k) => (dist[k] < comfy ? 1 + (comfy - dist[k]) * 0.5 : 1);
    g[s] = 0;
    push(s, h(s));
    while (heap.length) {
      const k = pop();
      if (k === t) break;
      if (shut[k]) continue;
      shut[k] = 1;
      const i = k % nx;
      const j = (k / nx) | 0;
      for (let dj = -1; dj <= 1; dj++) {
        for (let di = -1; di <= 1; di++) {
          if (!di && !dj) continue;
          const a = i + di;
          const b = j + dj;
          if (a < 0 || b < 0 || a >= nx || b >= nz) continue;
          const q = b * nx + a;
          if (shut[q] || dist[q] < clear) continue;
          // no cutting a corner past something
          if (di && dj && (dist[j * nx + a] < clear || dist[b * nx + i] < clear)) continue;
          const ng = g[k] + (di && dj ? 1.414 : 1) * cost(q);
          if (ng < g[q]) {
            g[q] = ng;
            from[q] = k;
            push(q, ng + h(q));
          }
        }
      }
    }
    if (from[t] < 0 && s !== t) return null;
    const path = [];
    for (let k = t; k >= 0; k = k === s ? -1 : from[k]) path.push({ x: x0 + (k % nx) + 0.5, z: z0 + ((k / nx) | 0) + 0.5 });
    return path.reverse();
  }

  function route(p, q) {
    prepare();
    const end = { x: q.x, z: q.z };
    if (seen(p, q)) return [end];
    const s = snap(p);
    const t = snap(q);
    const cells = s >= 0 && t >= 0 ? astar(s, t) : null;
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
