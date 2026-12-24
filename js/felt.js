// 🃏 Where everything goes on the blackjack table's half-moon of felt: whose cards, bets and winnings
// lie where, from any of the five stools, one hand or three. Only sums (blackjack3d.js puts things
// there; scripts/check-felt.mjs makes sure nothing's laid over the edge, or on somebody else's).
//
// Units: the room's, x along the dealer's straight edge and z out from it (so on the felt: z > 0 and
// not further out than the rail). A stool's an angle round from straight ahead, + the dealer's left.

export const FELT_R = 3.6; // out to the gold trim
export const CARD = { w: 0.5, h: 0.7 };
export const CHIP_R = 0.16;
export const SEATS = [82, 60, 0, -60, -82];

const rad = (d) => (d * Math.PI) / 180;

const BOX = [-3.05, 0.04, 0.55, 0.75, 28.65]; // the discard box
/** A spot on the discard box's lid, `d` in front of its middle (the way it faces). */
const onBox = (d) => ({ x: BOX[0] + Math.sin(rad(BOX[4])) * d, z: BOX[1] + Math.cos(rad(BOX[4])) * d });
// The table's limit sign stands on the lid, at the back: past the dealer's edge, so from any stool
// what's behind it is carpet, and never somebody's cards.
const SIGN = onBox(-0.33);
/** What else is on the table: [x, z, w, d, turned°], the shoe, the discards, the dealer's chips, the sign. */
export const THINGS = {
  shoe: [3.05, 0.03, 0.62, 0.9, -28.65],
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
// [x, z] of each: the first card, the bet, what the bet won. (The dealer's right is the same, mirrored.)
const SPOTS = {
  82: [
    { card: [1.73, 0.33], bet: [2.82, 0.66], pay: [3.14, 0.745] },
    { card: [1.21, 1.59], bet: [2.49, 1.79], pay: [2.83, 1.8] },
    { card: [1.15, 2.09], bet: [2.23, 2.58], pay: [1.9, 2.625] },
  ],
  60: [
    { card: [1.74, 0.94], bet: [2.8, 1.47], pay: [3.12, 1.39] },
    { card: [1.43, 1.5], bet: [2.46, 2.09], pay: [2.77, 1.97] },
    { card: [1.03, 1.85], bet: [1.95, 2.79], pay: [1.62, 2.77] },
  ],
};
// the side bets: the one nearer the end of the table, the one nearer the middle ([where, where it's paid];
// they're settled before anybody splits, so they can lie where a second hand would)
const SIDES = {
  82: [[[3.1, 1.07], [3.14, 0.745]], [[2.76, 1.06], [2.44, 0.92]]],
  60: [[[2.9, 1.06], [3.23, 1.07]], [[2.5, 1.9], [2.25, 2.13]]],
};
const step = (i) => 0.8 * (1 - 0.81 ** i); // how much further out each card of a column is (closer and closer)

const at = (deg, [x, z]) => ({ x: deg < 0 ? -x : x, z });
// your first hand's always the one furthest right
const spot = (deg, h, n) => SPOTS[Math.abs(deg)][deg > 0 ? h : n - 1 - h];
const out = (deg, p, d) => ({ x: p.x + Math.sin(rad(deg)) * d, z: p.z + Math.cos(rad(deg)) * d });
const mid = (h, n) => (MIDDLE[n] || MIDDLE[3])[h] ?? 0;

/** Card i of your hand h (of n), its middle. Your cards all face you. */
export function handAt(deg, h, n, i) {
  if (!deg) return { x: mid(h, n) - 0.2 + i * 0.3, z: 2.45 - i * 0.03 };
  return out(deg, at(deg, spot(deg, h, n).card), step(i));
}
/** Your bet on hand h (of n)… */
export function betAt(deg, h, n) {
  if (!deg) return { x: mid(h, n) * 0.96, z: mid(h, n) ? 3.12 : 3.25 }; // (the outside ones in a bit: the rail's round)
  return at(deg, spot(deg, h, n).bet);
}
/** …and what it won, paid out next to it. */
export function payAt(deg, h, n) {
  if (deg) return at(deg, spot(deg, h, n).pay);
  const b = betAt(0, h, n);
  return { x: b.x + (b.x > 0 ? -0.42 : 0.42), z: b.z - 0.05 };
}
/** Your side bets ('pairs' on your left, 21+3 on your right), and (paid) what they won. */
export function sideAt(deg, kind, paid = false) {
  const right = kind !== 'pairs';
  if (!deg) return { x: (right ? 1 : -1) * (paid ? 0.98 : 0.64), z: 2.98 };
  return at(deg, SIDES[Math.abs(deg)][right === deg > 0 ? 0 : 1][paid ? 1 : 0]);
}
/** The little sign with your hand's total: at the near edge of the fan, or the far end of the column. */
export function tagAt(deg, h, n, count) {
  const c = handAt(deg, h, n, deg ? 0 : (count - 1) / 2);
  return deg ? out(deg, c, -0.4) : { x: c.x, z: c.z + 0.52 };
}

/** Card i of whoever's on the stool at `deg`, their bet, what it won, and the sign with their total. */
export const seatCardAt = (deg, i) => (deg ? handAt(deg, 0, 1, i) : { x: -0.15 + i * 0.28, z: 2.35 });
export const seatBetAt = (deg) => betAt(deg, 0, 1);
export const seatPayAt = (deg) => (deg ? payAt(deg, 0, 1) : { x: 0.36, z: 3.25 });
export function seatTagAt(deg, count) {
  const c = seatCardAt(deg, deg ? 0 : (count - 1) / 2);
  return deg ? out(deg, c, -0.4) : { x: c.x, z: c.z + 0.45 };
}
