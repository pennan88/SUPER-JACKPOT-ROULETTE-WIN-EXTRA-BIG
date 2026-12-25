// 🃏 Where everything goes on the blackjack table's half-moon of felt: whose cards, bets and winnings
// lie where, from any of the five stools, one hand or three. Only sums (blackjack3d.js puts things
// there; scripts/check-felt.mjs makes sure nothing's laid over the edge, or on somebody else's).
//
// Units: the room's, x along the dealer's straight edge and z out from it (so on the felt: z > 0 and
// not further out than the rail). A stool's an angle round from straight ahead, + the dealer's left.

export const FELT_R = 3.6; // out to the gold trim
export const CARD = { w: 0.5, h: 0.7 };
// a chip: how wide (from its middle), how thick, and how much higher the next one on it lies
export const CHIP_R = 0.128;
export const CHIP_T = 0.036;
export const CHIP_UP = 0.0376;
export const SEATS = [82, 60, 0, -60, -82];

const rad = (d) => (d * Math.PI) / 180;

const BOX = [-3.05, 0.04, 0.55, 0.75, 28.65]; // the discard box
/** A spot on the discard box's lid, `d` in front of its middle (the way it faces). */
const onBox = (d) => ({ x: BOX[0] + Math.sin(rad(BOX[4])) * d, z: BOX[1] + Math.cos(rad(BOX[4])) * d });
// The table's limit sign stands on the lid, at the back: past the dealer's edge, so from any stool
// what's behind it is carpet, and never somebody's cards.
const SIGN = onBox(-0.33);
/** 🂠 The shoe, a leaning box: its middle ({ y } over the felt), its size, how far it leans and turns. Nearly
 *  all of it's past the dealer's edge, on a little shelf of its own (blackjack3d.js buildTable): further
 *  in, and whoever's on the stool at 82° is looking at their first hand through it. */
export const SHOE = { x: 3.05, y: 0.2, z: -0.27, w: 0.62, h: 0.38, d: 0.9, tilt: 0.2, turn: -0.5 };
/** What else is on the table: [x, z, w, d, turned°], the shoe, the discards, the dealer's chips, the sign. */
export const THINGS = {
  shoe: [SHOE.x, SHOE.z, SHOE.w, SHOE.d, (SHOE.turn * 180) / Math.PI],
  discards: BOX,
  tray: [0, 0.3, 2.2, 0.5, 0],
  sign: [SIGN.x, SIGN.z, 0.54, 0.08, BOX[4]],
};
// Where you sit (blackjack3d.js, which says why): the straight edge's z in the room, and from the middle
// stool your eyes and what they look at. Any other stool's that, turned round the middle of that edge.
export const TOP_Y = -0.42; // the felt
export const BACK_Z = -1.9;
export const EYE = [0, 0.5787, 2.78];
export const LOOK = [0, -0.71, -0.5];
/** 🃏 Things that turn up over the table for a moment (cardroom3d.js): [x, y, z, size], as seen from the
 *  middle stool, and the same from yours. Clear of the card that's telling you about it on your left, the
 *  controls on your right and the console under you, whatever stool it is. */
export const SHOWS = { scales: [-0.36, 0.0, 1.0, 0.42], sunglasses: [0.46, 0.4, 0.55, 0.55] };
/** Where the cards go when they're swept up: on the lid, squared up in front of the sign. */
export const SWEPT = { ...onBox(0.08), turn: rad(BOX[4]) };

// The middle stool's got a third of the table to itself: hands side by side, cards fanned out sideways.
const MIDDLE = { 1: [0], 2: [1.25, -1.25], 3: [1.25, 0, -1.25] };
// The others haven't: there's the shoe one side and somebody's cards the other. So a hand's dealt in a
// column, each card a bit nearer you than the last (its corner's what you read), and more hands go in
// where there's felt free: past whoever's next to you. Found by trying a few hundred thousand of them.
//
// 🪙 A bet's a few low piles side by side (chips.js), never one tall one: where each of them stands. And
// none of them's between your eyes and a card of yours, however many you draw: next to the cards, or in
// front of them and low (lowAt() says how low), or behind them.
// [x, z] of each: the first card, the bet's piles, what the bet won. (The dealer's right is the same, mirrored.)
const SPOTS = {
  82: [
    { card: [1.73, 0.33], bet: [[2.834, 0.835], [2.966, 1.065], [2.701, 1.065]], pay: [[3.306, 1.005], [3.174, 0.775]] },
    { card: [1.21, 1.59], bet: [[1.921, 2.733], [2.15, 2.6], [2.379, 2.468]], pay: [[1.736, 2.995], [1.604, 2.765]] },
    { card: [1.15, 2.09], bet: [[1.303, 2.88], [1.038, 2.88], [1.17, 2.651]], pay: [[0.402, 2.954], [0.658, 2.886]] },
  ],
  60: [
    { card: [1.74, 0.94], bet: [[2.734, 1.715], [2.999, 1.715], [2.866, 1.485]], pay: [[2.565, 2.186], [2.795, 2.054]] },
    { card: [1.43, 1.5], bet: [[2.186, 2.336], [2.374, 2.524], [2.118, 2.592]], pay: [[1.926, 2.885], [1.794, 2.655]] },
    { card: [1.03, 1.85], bet: [[1.583, 3.039], [1.45, 2.81], [1.318, 2.581]], pay: [[0.838, 2.89], [1.103, 2.89]] },
  ],
};
// the side bets: the one nearer the end of the table, the one nearer the middle ([where, where it's paid]:
// one pile each. They're settled before anybody's hand is paid)
const SIDES = {
  82: [[[3.2, 0.76], [3.4, 0.52]], [[3.16, 1.38], [3.28, 1.06]]],
  60: [[[3.2, 1.32], [3.28, 1.0]], [[2.55, 2.22], [2.79, 2.02]]],
};
// …and the middle stool's: along the rail in front of the cards, or (with a table full of them) past them
const FRONT = [[-0.265, 3.25], [0, 3.25], [0.265, 3.25]];
const OUTER = [[0.935, 3.21], [1.2, 3.21], [1.465, 3.146]];
const PAID = {
  1: [[[0.72, 3.2], [0.985, 3.2], [1.25, 3.2]]],
  2: [[[0.2, 3.25], [0.465, 3.25]], [[-0.2, 3.25], [-0.465, 3.25]]],
  3: [[[0.53, 1.8], [0.795, 1.8]], [[-0.72, 1.8], [-0.455, 1.8]], [[-1.97, 1.8], [-1.705, 1.8]]],
};

// 📱 The middle stool again, in a window that's taller than it's wide (a phone, held up): that's a strip of
// felt no wider than a hand and a half, and dealt side by side your hands are off both ends of it. So: one
// hand's a fan, closed up, in the middle of the window, and more are columns next to each other (every card's
// number still showing). Their bets are along the rail, what they won's next to them. The other stools deal
// in columns anyway: they're the same in any window. (`slim` below: that's the window you've got)
/** Is a window this wide (for its height) one of those? */
export const slimIn = (aspect) => aspect < 1;
const COLUMNS = { 2: [0.27, -0.27], 3: [0.515, 0, -0.515] };
const slimCard = (h, n, i) =>
  n < 2
    ? { x: -0.375 + 0.15 * Math.min(i, 5) + 0.05 * Math.max(0, i - 5), z: 2.4 - i * 0.01 }
    : { x: (COLUMNS[n] ?? COLUMNS[3])[h] ?? 0, z: 1.7 + 0.132 * Math.min(i, 5) + 0.03 * Math.max(0, i - 5) };
const flip = (piles) => piles.map(([x, z]) => [-x, z]);
const PAIR = { bet: [[0.435, 3.16], [0.145, 3.16], [0.29, 3.425]], pay: [[0.68, 2.2], [0.68, 2.47]] };
const EDGE = { bet: [[0.435, 3.16], [0.4, 3.42]], pay: [[0.91, 1.78], [0.91, 1.515]] };
const mirror = ({ bet, pay }) => ({ bet: flip(bet), pay: flip(pay) });
const SLIM = {
  1: [{ bet: FRONT, pay: [[0.77, 2.31], [0.77, 2.045], [0.77, 1.78]] }],
  2: [PAIR, mirror(PAIR)],
  3: [EDGE, { bet: [[0.145, 3.16], [0.08, 3.42]], pay: [[-0.145, 3.16]] }, mirror(EDGE)],
};
const slimSpot = (h, n) => (SLIM[n] ?? SLIM[3])[h] ?? SLIM[1][0];
// …the side bets, on your right: [where, where it's paid], with one, two and three hands out
const SLIM_SIDES = {
  1: [[[0.55, 3.12]], [[0.77, 2.31], [0.77, 2.045]]],
  2: [[[0.68, 2.47]], [[0.68, 2.18], [0.68, 1.915]]],
  3: [[[0.91, 1.82]], [[0.91, 1.53]]],
};

const step = (i) => 0.8 * (1 - 0.81 ** i); // how much further out each card of a column is (closer and closer)
// …and how much further right each one of a fan: with more hands than one they close up, so a long one's
// still on the felt, and not on the next hand
const FAN = { 1: [0, 0.3, 0.6, 0.9, 1.2, 1.5], 2: [0, 0.3, 0.6, 0.9, 1.03, 1.16], 3: [0, 0.17, 0.34, 0.51, 0.64, 0.73] };
const fan = (n, i) => (FAN[n] ?? FAN[3])[i] ?? (FAN[n] ?? FAN[3])[5] + (i - 5) * 0.05;

const at = (deg, [x, z]) => ({ x: deg < 0 ? -x : x, z });
const all = (deg, piles) => piles.map((p) => at(deg, p));
const middle = (piles) => ({ x: piles.reduce((a, p) => a + p.x, 0) / piles.length, z: piles.reduce((a, p) => a + p.z, 0) / piles.length });
// your first hand's always the one furthest right
const spot = (deg, h, n) => SPOTS[Math.abs(deg)][deg > 0 ? h : n - 1 - h];
const out = (deg, p, d) => ({ x: p.x + Math.sin(rad(deg)) * d, z: p.z + Math.cos(rad(deg)) * d });
const mid = (h, n) => (MIDDLE[n] || MIDDLE[3])[h] ?? 0;

/** Card i of your hand h (of n), its middle. Your cards all face you. */
export function handAt(deg, h, n, i, slim = false) {
  if (!deg && slim) return slimCard(h, n, i);
  if (!deg) return { x: mid(h, n) - 0.2 + fan(n, i), z: 2.45 - i * 0.03 };
  return out(deg, at(deg, spot(deg, h, n).card), step(i));
}
/** 🪙 Where your bet on hand h (of n) stands: [{ x, z }], a pile each… */
export function betPiles(deg, h, n, slim = false) {
  if (!deg && slim) return all(0, slimSpot(h, n).bet);
  if (deg) return all(deg, spot(deg, h, n).bet);
  return mid(h, n) ? all(mid(h, n), OUTER) : all(0, FRONT);
}
/** …and what it won, paid out by it. */
export const payPiles = (deg, h, n, slim = false) => all(deg, !deg && slim ? slimSpot(h, n).pay : deg ? spot(deg, h, n).pay : (PAID[n] ?? PAID[3])[h] ?? PAID[1][0]);
/** Your side bets ('pairs' on your left, 21+3 on your right), and (paid) what they won, with n hands out. */
export function sidePiles(deg, kind, paid = false, n = 1, slim = false) {
  const right = kind !== 'pairs';
  if (!deg && slim) return all(right ? 1 : -1, (SLIM_SIDES[n] ?? SLIM_SIDES[3])[paid ? 1 : 0]);
  if (deg) return all(deg, [SIDES[Math.abs(deg)][right === deg > 0 ? 0 : 1][paid ? 1 : 0]]);
  // (more hands than one: what's won goes past the cards, there's a bet where it was)
  return all(right ? 1 : -1, !paid ? [[0.63, 3.22]] : n < 2 ? [[0.95, 3.2], [1.215, 3.2]] : [[0.55, 1.8], [0.815, 1.8]]);
}
/** The middle of all that: where a bet is, what it won, a side bet. */
export const betAt = (deg, h, n, slim = false) => middle(betPiles(deg, h, n, slim));
export const payAt = (deg, h, n, slim = false) => middle(payPiles(deg, h, n, slim));
export const sideAt = (deg, kind, paid = false, n = 1, slim = false) => middle(sidePiles(deg, kind, paid, n, slim));
/** The little sign with your hand's total: past the far edge of the cards (this side of them it'd be over
 *  their near edge, with your chips in front of it). { x, z, y: how far up its middle is, small: a smaller one } */
export function tagAt(deg, h, n, count, slim = false) {
  const c = handAt(deg, h, n, 0, slim);
  if (deg) return { ...out(deg, c, -0.4), y: 0.1 };
  // (over a column: flat on the felt nearly, or it's in front of the numbers on the dealer's cards)
  if (slim && n > 1) return { x: c.x, z: c.z - 0.36, y: 0.066, small: true };
  const last = handAt(deg, h, n, Math.max(0, count - 1), slim);
  return { x: (c.x + last.x) / 2, z: (c.z + last.z) / 2 - 0.45, y: 0.1 };
}

/** Card i of whoever's on the stool at `deg`, their bet, what it won, and the sign with their total. */
export const seatCardAt = (deg, i) => (deg ? handAt(deg, 0, 1, i) : { x: -0.15 + i * 0.28, z: 2.35 });
export const seatBetPiles = (deg) => betPiles(deg, 0, 1);
export const seatPayPiles = (deg) => payPiles(deg, 0, 1);
export function seatTagAt(deg, count) {
  const c = seatCardAt(deg, deg ? 0 : (count - 1) / 2);
  return deg ? out(deg, c, -0.4) : { x: c.x, z: c.z + 0.45 };
}

// ---------- 👀 what's behind a pile of chips, from where you're sat ----------
export const MOST = 4; // chips on top of each other, anywhere on this felt
const DRAWN = 6; // cards in a hand that nothing's ever in front of
const SPARE = 0.015; // …and a bit round them (you breathe)
/** Your eyes over the felt, on the stool at `deg`: { x, z } on it, and how high up. */
export function eyeOver(deg) {
  const d = EYE[2] - BACK_Z;
  return { x: Math.sin(rad(deg)) * d, z: Math.cos(rad(deg)) * d, up: EYE[1] - TOP_Y };
}
/** A card's four corners, lying at p, turned to the stool at `deg`. */
export const cornersOf = (p, deg) =>
  [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => out(deg, { x: p.x + (Math.cos(rad(deg)) * a * CARD.w) / 2, z: p.z - (Math.sin(rad(deg)) * a * CARD.w) / 2 }, (b * CARD.h) / 2));
/** How far p is from the card with these corners (0: on it). */
function offCard(p, c) {
  let near = Infinity, side = 0;
  for (let i = 0; i < 4; i++) {
    const a = c[i], b = c[(i + 1) % 4], dx = b.x - a.x, dz = b.z - a.z;
    side += Math.sign(dx * (p.z - a.z) - dz * (p.x - a.x));
    const t = Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz)));
    near = Math.min(near, Math.hypot(p.x - a.x - t * dx, p.z - a.z - t * dz));
  }
  return Math.abs(side) === 4 ? 0 : near;
}
const yours = new Map(); // a stool (and a window) → every card you could have out there
const known = new Map();
/** How many chips high a pile at p may be, for you on the stool at `deg` to see all your cards past it.
 *  slim: in a tall, narrow window, with this many hands out (true: however many). */
export function lowAt(deg, p, slim = false) {
  const view = deg || !slim ? `${deg}` : `slim ${slim}`;
  const key = `${view}|${p.x.toFixed(3)}|${p.z.toFixed(3)}`;
  if (known.has(key)) return known.get(key);
  if (!yours.has(view)) {
    const hands = !deg && slim && slim !== true ? [slim] : [1, 2, 3];
    yours.set(view, hands.flatMap((n) => Array.from({ length: n * DRAWN }, (_, j) => cornersOf(handAt(deg, Math.floor(j / DRAWN), n, j % DRAWN, slim), deg))));
  }
  const eye = eyeOver(deg);
  let n = 0;
  for (; n < MOST; n++) {
    // (what it hides is its top's outline thrown on the felt, a bit bigger and further off, and all between it and that)
    const k = (eye.up - SPARE) / (eye.up - SPARE - (n + 1) * CHIP_UP);
    let clear = true;
    for (let i = 0; i <= 4 && clear; i++) {
      const f = 1 + ((k - 1) * i) / 4;
      const q = { x: eye.x + (p.x - eye.x) * f, z: eye.z + (p.z - eye.z) * f };
      clear = yours.get(view).every((c) => offCard(q, c) >= CHIP_R * f + SPARE);
    }
    if (!clear) break;
  }
  known.set(key, n);
  return n;
}
/** The ways to lay an amount on these piles' places (chips.js heap()): in one pile, in two, in all of them. */
export function waysOn(deg, piles, slim = false) {
  const c = middle(piles), [a, b] = piles;
  const low = (list) => list.map((p) => ({ ...p, most: lowAt(deg, p, slim) }));
  if (!b) return [low(piles)];
  const l = Math.hypot(b.x - a.x, b.z - a.z), dx = (b.x - a.x) / 2, dz = (b.z - a.z) / 2;
  const two = [{ x: c.x - dx, z: c.z - dz }, { x: c.x + dx, z: c.z + dz }];
  return l > 0 ? [low([c]), low(two), ...(piles.length > 2 ? [low(piles)] : [])] : [low([c])];
}
