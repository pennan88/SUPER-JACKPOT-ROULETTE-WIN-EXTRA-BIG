// Self-check for the blackjack table's layout: node scripts/check-felt.mjs
// From every stool, with one, two and three hands: every card, every bet and every pay-out lies on the
// felt, clear of your other hands, of whoever's sat beside you, and of the shoe, the limit sign and the
// dealer's things (and nobody's behind the sign). And what a power-up card puts over the table for a
// moment is where you can see it: clear of the controls, the console and the card that says so.
import assert from 'node:assert/strict';
import { slotAt } from '../js/cardhold.js';
import { BACK_Z, CARD, CHIP_R, EYE, FELT_R, LOOK, SEATS, SHOWS, THINGS, TOP_Y, betAt, handAt, payAt, seatBetAt, seatCardAt, seatPayAt, sideAt } from '../js/felt.js';

const rad = (d) => (d * Math.PI) / 180;
const box = ([x, z, w, h, deg]) =>
  [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => {
    const [u, v] = [(a * w) / 2, (b * h) / 2];
    return { x: x + u * Math.cos(rad(deg)) + v * Math.sin(rad(deg)), z: z + v * Math.cos(rad(deg)) - u * Math.sin(rad(deg)) };
  });
const card = ({ x, z }, deg) => box([x, z, CARD.w, CARD.h, deg]);
const onFelt = (p, r = 0) => p.z - r >= 0 && Math.hypot(p.x, p.z) + r <= FELT_R + 0.02;
// do two boxes lie on each other by more than a sliver? (not if some side of either keeps them apart)
const clash = (A, B, slack = 0.02) => {
  for (const P of [A, B])
    for (const k of [0, 1]) {
      const [dx, dz] = [P[k + 1].x - P[k].x, P[k + 1].z - P[k].z];
      const l = Math.hypot(dx, dz);
      const on = (p) => (p.x * dx + p.z * dz) / l;
      const [a, b] = [A.map(on), B.map(on)];
      if (Math.max(...a) - slack <= Math.min(...b) || Math.max(...b) - slack <= Math.min(...a)) return false;
    }
  return true;
};
const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const things = Object.entries(THINGS).map(([k, b]) => [k, box(b)]);
const dealers = Array.from({ length: 5 }, (_, i) => card({ x: -0.55 + i * 0.36, z: 0.9 }, 0)); // (blackjack3d.js SPOTS.dealer)

// whoever's sat there (a regular, a friend): their cards are clear of all that too
for (const s of SEATS)
  for (let i = 0; i < (s ? 5 : 3); i++)
    for (const [k, b] of things) assert.ok(!clash(card(seatCardAt(s, i), s), b), `card ${i + 1} at ${s}° is on the ${k}`);

let looked = 0;
for (const me of SEATS) {
  for (let n = 1; n <= 3; n++) {
    const at = `stool ${me}°, ${n} hand${n > 1 ? 's' : ''}`;
    // (a column's got room for seven cards on the felt and five clear of everybody; the middle's fans go four)
    const hands = Array.from({ length: n }, (_, h) => Array.from({ length: me ? 7 : 4 }, (_, i) => card(handAt(me, h, n, i), me)));
    const others = SEATS.filter((s) => s !== me).map((s) => ({ s, cards: Array.from({ length: s ? 5 : 3 }, (_, i) => card(seatCardAt(s, i), s)) }));
    const chips = [
      ...hands.flatMap((_, h) => [[`bet ${h + 1}`, betAt(me, h, n)], [`pay ${h + 1}`, payAt(me, h, n)]]),
      // (settled before you can split)
      ...(n > 1 ? [] : ['pairs', 'trips'].flatMap((k) => [[k, sideAt(me, k)]])),
      ...others.flatMap(({ s }) => [[`the bet at ${s}°`, seatBetAt(s)], [`the pay at ${s}°`, seatPayAt(s)]]),
    ];
    hands.forEach((cards, h) => {
      const mine = `${at}: hand ${h + 1}`;
      cards.forEach((c, i) => c.forEach((p) => assert.ok(onFelt(p), `${mine}, card ${i + 1} is over the edge (${p.x.toFixed(2)}, ${p.z.toFixed(2)})`)));
      const few = cards.slice(0, me ? 5 : 3);
      for (const [k, b] of things) for (const a of few) assert.ok(!clash(a, b), `${mine} is on the ${k}`);
      for (const a of few) for (const b of dealers) assert.ok(!clash(a, b), `${mine} is on the dealer's`);
      for (let o = 0; o < h; o++) for (const a of few) for (const b of hands[o].slice(0, me ? 5 : 3)) assert.ok(!clash(a, b), `${mine} is on hand ${o + 1}`);
      for (const { s, cards: theirs } of others) for (const a of few) for (const b of theirs) assert.ok(!clash(a, b), `${mine} is on the cards at ${s}°`);
      for (const [k, p] of chips) for (const a of few) assert.ok(!clash(a, box([p.x, p.z, CHIP_R * 1.8, CHIP_R * 1.8, 0]), 0.03), `${mine} is on ${k}`);
      // right to left, as they're played
      const right = (q) => q.x * Math.cos(rad(me)) - q.z * Math.sin(rad(me));
      if (h) assert.ok(right(handAt(me, h - 1, n, 0)) > right(handAt(me, h, n, 0)), `${mine} is right of hand ${h}`);
      looked++;
    });
    const wins = ['pairs', 'trips'].map((k) => [`${k} won`, sideAt(me, k, true)]);
    for (const [k, p] of [...chips, ...wins]) {
      assert.ok(onFelt(p, CHIP_R), `${at}: ${k} is over the edge (${p.x.toFixed(2)}, ${p.z.toFixed(2)})`);
      for (const [t, b] of things) assert.ok(!clash(box([p.x, p.z, CHIP_R * 1.8, CHIP_R * 1.8, 0]), b), `${at}: ${k} is on the ${t}`);
    }
    chips.forEach(([a, p], i) => chips.slice(i + 1).forEach(([b, q]) => assert.ok(gap(p, q) > CHIP_R * 1.85, `${at}: ${a} and ${b} are one pile (${gap(p, q).toFixed(2)})`)));
  }
}

// The limit sign stands on the discard box, not half off it, and behind the dealer's edge (z < 0). Your
// eyes and all the cards are on this side of that edge, so it can't be in front of any, from any stool.
const [bx, bz, bw, bd, turned] = THINGS.discards;
for (const p of box(THINGS.sign)) {
  const [x, z] = [p.x - bx, p.z - bz];
  const u = x * Math.cos(rad(turned)) - z * Math.sin(rad(turned));
  const v = x * Math.sin(rad(turned)) + z * Math.cos(rad(turned));
  assert.ok(Math.abs(u) <= bw / 2 && Math.abs(v) <= bd / 2, `the sign's off the discard box (${p.x.toFixed(2)}, ${p.z.toFixed(2)})`);
  assert.ok(p.z < 0, `the sign's in front of the felt (${p.x.toFixed(2)}, ${p.z.toFixed(2)})`);
}
// 🃏 What turns up over the table for a moment, on your view (-1 … 1 each way) from every stool.
const round = ([x, y, z], deg) => [x * Math.cos(rad(deg)) + (z - BACK_Z) * Math.sin(rad(deg)), y, (z - BACK_Z) * Math.cos(rad(deg)) - x * Math.sin(rad(deg)) + BACK_Z]; // (blackjack3d.js mine())
const less = (a, b) => a.map((v, i) => v - b[i]), dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0), unit = (a) => a.map((v) => v / Math.hypot(...a));
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const FAR = { scales: [0.5, 0.5, 0.42], sunglasses: [0.47, 0.16, 0.5] }; // (how far each goes from its middle, at size 1: cardprops3d.js)
for (const [W, H] of [[1366, 768], [1920, 1080], [1116, 794]]) {
  const aspect = W / H, tall = Math.tan(rad(Math.min(78, aspect < 1.25 ? (62 * 1.25) / aspect : 62) / 2));
  const keys = 1 - 0.02 - (Math.min(0.42, Math.max(0.34, 250 / H)) * 0.98 * 2) / aspect; // (paper3d.js: the left of the controls card)
  const said = slotAt(0, 1.3 * tall * aspect, 1.3 * tall), says = (said.x + 0.095 * said.k) / (1.3 * tall * aspect); // (…and the right of the card that's saying so)
  for (const me of SEATS) {
    const eye = round(EYE, me), f = unit(less(round(LOOK, me), eye)), r = unit(cross(f, [0, 1, 0])), u = cross(r, f);
    const see = (p) => { const d = less(p, eye), z = dot(d, f); return [dot(d, r) / z / tall / aspect, dot(d, u) / z / tall]; };
    for (const [name, [x, y, z, size]] of Object.entries(SHOWS)) {
      const [a, b, c] = FAR[name].map((v) => v * size);
      for (const i of [-1, 1]) for (const j of [-1, 1]) for (const k of [-1, 1]) {
        const [sx, sy] = see(round([x + i * a, y + j * b, z + k * c * 0.3], me)), at = `${name} at ${me}°, ${W}x${H}: (${sx.toFixed(2)}, ${sy.toFixed(2)})`;
        assert.ok(sx < keys - 0.02, `${at} is behind the controls (${keys.toFixed(2)})`);
        assert.ok(sx > says, `${at} is behind the card (${says.toFixed(2)})`);
        assert.ok(sy > -0.4 && sy < 0.95, `${at} is behind the console, or out of the window`);
      }
    }
  }
}
console.log(`felt ok · ${looked} hands laid from ${SEATS.length} stools, nothing over the edge or on anybody else's`);
