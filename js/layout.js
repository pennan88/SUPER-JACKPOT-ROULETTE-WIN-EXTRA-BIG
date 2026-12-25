// 🎯 The betting layout, printed on the felt in front of you. World units, on the table plane.
// scenery.js draws it into the felt texture; table3d.js uses the same numbers to know which
// spot (or line, or corner) you are looking at, and where chips stack.
//
// Seen from where you stand (+z, looking toward the wheel at the origin): 0 on the left, the
// "2 to 1" column on the right, the 3-6-9… row furthest away, then 1-4-7… nearest the numbers,
// then the dozens, then the even-money bets right in front of you.

export const TABLE_Y = -0.42;
export const RED = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
export const CW = 1.3;   // cell width (x)
export const RH = 1.25;  // a number row (z)
export const OH = 1.0;   // the dozens row and the even-money row (z)
export const LX = -9.1;  // left edge: the zero column
export const LZ = 6.75;  // far edge: the 3-6-9… row
export const COLS = 14;  // zero + 12 number columns + "2 to 1"
export const LW = COLS * CW;
export const LD = 3 * RH + 2 * OH;
export const GRID_Z = LZ + 3 * RH; // where the numbers end and the dozens start

const OUTSIDE = ['low', 'even', 'red', 'black', 'odd', 'high'];
const COL_KEY = ['col3', 'col2', 'col1']; // by row, far to near

/** column (1..12) and row (0 far … 2 near) of a number 1..36 */
export const cellOf = (n) => ({ c: Math.ceil(n / 3), r: 2 - ((n - 1) % 3) });
const numAt = (c, r) => 3 * c - r;
const colX = (c) => LX + c * CW;
const rowZ = (r) => LZ + r * RH;

/** The rectangle a bet's printed cell covers, for highlighting (null for line bets). */
export function rectOf(key) {
  if (key === 'n0') return { x: LX, z: LZ, w: CW, d: 3 * RH };
  let m = /^n(\d+)$/.exec(key);
  if (m) {
    const { c, r } = cellOf(+m[1]);
    return { x: colX(c), z: rowZ(r), w: CW, d: RH };
  }
  if (COL_KEY.includes(key)) return { x: colX(13), z: rowZ(COL_KEY.indexOf(key)), w: CW, d: RH };
  m = /^dozen(\d)$/.exec(key);
  if (m) return { x: colX(1 + 4 * (m[1] - 1)), z: GRID_Z, w: 4 * CW, d: OH };
  const i = OUTSIDE.indexOf(key);
  if (i >= 0) return { x: colX(1 + 2 * i), z: GRID_Z + OH, w: 2 * CW, d: OH };
  return null;
}

// 🪙 A chip: how wide (from its middle) and how thick it is on your rack. On the felt it's a bit smaller (`s`),
// thinner on top of that (`thin`), and never put down quite straight (`off`, each way).
export const CHIP = { r: 0.3, h: 0.07 };
export const LAID = { s: 0.85, thin: 0.75, off: 0.015 };
// What a bet's chips stand in. The lines and corners are only half a number apart, so whatever's on the
// numbers is one pile, bang on its spot: two of them and they'd be in the neighbours' chips. Two go side by
// side where there's a whole box of felt for them. (scripts/check-chips.mjs tries every bet next to every other)
const ONE_PILE = [[{ x: 0, z: 0, most: 8 }]];
const IN_A_BOX = [[{ x: 0, z: 0, most: 5 }], [-0.28, 0.28].map((x) => ({ x, z: 0, most: 5 }))];
/** The ways a bet's chips may be piled up round its spot (chips.js heap()). */
export const pilesOn = (key) => (/^(n|s|c|st|sl)\d/.test(key) ? ONE_PILE : IN_A_BOX);

const NEARER = 0.07; // the dozens' chips, a bit your side of the middle: there are six lines along their far edge

/** Where chips on a bet stack: [x, z]. */
export function spotOf(key) {
  const rc = rectOf(key);
  if (rc) return [rc.x + rc.w / 2, rc.z + rc.d / 2 + (/^dozen/.test(key) ? NEARER : 0)];
  let m = /^s(\d+)-(\d+)$/.exec(key);
  if (m) {
    const a = +m[1];
    const b = +m[2];
    if (a === 0) {
      const { r } = cellOf(b);
      return [colX(1), rowZ(r) + RH / 2];
    }
    const { c, r } = cellOf(a);
    if (b === a + 3) return [colX(c + 1), rowZ(r) + RH / 2]; // the line to its right
    return [colX(c) + CW / 2, rowZ(r)];                       // the line above it
  }
  m = /^c(\d+)$/.exec(key);
  if (m) {
    const { c, r } = cellOf(+m[1]);
    return [colX(c + 1), rowZ(r)];
  }
  m = /^st(\d+)$/.exec(key);
  if (m) return [colX(cellOf(+m[1]).c) + CW / 2, GRID_Z];
  m = /^sl(\d+)$/.exec(key);
  if (m) return [colX(cellOf(+m[1]).c + 1), GRID_Z];
  return null;
}

/**
 * Which bet is at (x, z) on the felt. Near a line you get the split, near where lines cross the
 * corner, on the near edge of the numbers the street (or the six line between two streets).
 * @param has (key) => does this bet exist
 */
export function betAt(x, z, has) {
  const E = 0.24; // how close to a line counts as "on the line"
  if (x < LX || x > LX + LW || z < LZ || z > LZ + LD) return null;
  const c = Math.min(COLS - 1, Math.floor((x - LX) / CW));
  // the dozens and even-money rows (a strip along the top of the dozens still means "street")
  if (z > GRID_Z + E * 0.6) {
    if (c < 1 || c > 12) return null;
    return z < GRID_Z + OH ? 'dozen' + Math.ceil(c / 4) : OUTSIDE[Math.floor((c - 1) / 2)];
  }
  const r = Math.min(2, Math.floor((z - LZ) / RH));
  if (c === 13) return COL_KEY[r];
  const fx = x - colX(c);
  const fz = z - rowZ(r);
  if (c === 0) {
    if (fx > CW - E) return ok(`s0-${numAt(1, r)}`) || 'n0';
    return 'n0';
  }
  const n = numAt(c, r);
  const vl = fx > CW - E ? c + 1 : fx < E ? c : null; // the vertical line you're near (0 = zero's edge)
  const hl = fz > RH - E || z > GRID_Z - E ? r + 1 : fz < E ? r : null; // horizontal line (3 = the near edge)
  function ok(k) {
    return has(k) ? k : null;
  }
  if (vl != null && hl != null) {
    if (hl === 3) {
      if (vl >= 2 && vl <= 12) return ok('sl' + numAt(vl - 1, 2)) || 'st' + numAt(c, 2);
      return ok('st' + numAt(c, 2)) || 'n' + n;
    }
    if (hl > 0 && vl >= 2 && vl <= 12) return ok('c' + numAt(vl - 1, hl)) || 'n' + n;
  }
  if (vl != null && (hl == null || hl === 0 || vl === 1 || vl === 13)) {
    if (vl === 1) return ok(`s0-${numAt(1, r)}`) || 'n' + n;
    if (vl <= 12 && vl >= 2) {
      const a = numAt(vl - 1, r);
      return ok(`s${a}-${a + 3}`) || 'n' + n;
    }
    return 'n' + n;
  }
  if (hl != null) {
    if (hl === 3) return ok('st' + numAt(c, 2)) || 'n' + n;
    if (hl === 0) return 'n' + n;
    const lower = numAt(c, hl); // the number below the line (nearer you)
    return ok(`s${lower}-${lower + 1}`) || 'n' + n;
  }
  return 'n' + n;
}

/**
 * Print the layout onto the felt canvas.
 * @param px (x, z) => [canvasX, canvasY]
 * @param k  canvas pixels per world unit
 */
export function drawLayout(g, px, k) {
  const line = 'rgba(255, 244, 214, 0.92)';
  const rect = (x, z, w, d) => {
    const [a, b] = px(x, z);
    return [a, b, w * k, d * k];
  };
  // coloured number cells (inset, so the gold grid reads)
  const inset = 0.1 * k;
  for (let n = 0; n <= 36; n++) {
    const rc = rectOf('n' + n);
    const [a, b, w, h] = rect(rc.x, rc.z, rc.w, rc.d);
    g.fillStyle = n === 0 ? 'rgba(14, 122, 58, 0.95)' : RED.has(n) ? 'rgba(179, 18, 31, 0.9)' : 'rgba(18, 18, 18, 0.88)';
    g.beginPath();
    g.roundRect(a + inset, b + inset, w - inset * 2, h - inset * 2, 0.16 * k);
    g.fill();
  }
  // the grid
  g.strokeStyle = line;
  g.lineWidth = 0.05 * k;
  const keys = ['n0', 'col1', 'col2', 'col3', 'dozen1', 'dozen2', 'dozen3', ...OUTSIDE];
  for (let n = 1; n <= 36; n++) keys.push('n' + n);
  for (const key of keys) {
    const rc = rectOf(key);
    g.strokeRect(...rect(rc.x, rc.z, rc.w, rc.d));
  }
  const [ox, oy] = px(LX, LZ);
  g.lineWidth = 0.09 * k;
  g.strokeRect(ox, oy, LW * k, LD * k);

  // printing
  g.fillStyle = '#fff4d6';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const text = (key, s, size, font = 'Georgia, "Times New Roman", serif') => {
    const rc = rectOf(key);
    const [a, b] = px(rc.x + rc.w / 2, rc.z + rc.d / 2);
    g.font = `bold ${size * k}px ${font}`;
    g.fillText(s, a, b + size * k * 0.05);
  };
  for (let n = 0; n <= 36; n++) text('n' + n, String(n), n === 0 ? 0.9 : 0.62);
  for (const c of COL_KEY) text(c, '2 to 1', 0.32);
  ['1st 12', '2nd 12', '3rd 12'].forEach((s, i) => text('dozen' + (i + 1), s, 0.46));
  text('low', '1 to 18', 0.4);
  text('even', 'EVEN', 0.42);
  text('odd', 'ODD', 0.42);
  text('high', '19 to 36', 0.4);
  // the red and black diamonds
  for (const [key, fill] of [['red', '#c0182a'], ['black', '#111']]) {
    const rc = rectOf(key);
    const [a, b] = px(rc.x + rc.w / 2, rc.z + rc.d / 2);
    const w = 0.85 * k;
    const h = 0.36 * k;
    g.beginPath();
    g.moveTo(a - w, b);
    g.lineTo(a, b - h);
    g.lineTo(a + w, b);
    g.lineTo(a, b + h);
    g.closePath();
    g.fillStyle = fill;
    g.fill();
    g.lineWidth = 0.045 * k;
    g.strokeStyle = line;
    g.stroke();
  }
}
