// Self-check for the blackjack table's layout: node scripts/check-felt.mjs
// From every stool, with one, two and three hands: every card, every bet and every pay-out lies on the
// felt, clear of your other hands, of whoever's sat beside you, and of the shoe, the limit sign and the
// dealer's things (and nobody's behind the sign). And what a power-up card puts over the table for a
// moment is where you can see it: clear of the controls, the console and the card that says so. On a phone
// held up, from the middle stool, all of that again, and your cards, totals and bets are in the window.
import assert from 'node:assert/strict';
import { slotAt } from '../js/cardhold.js';
import { BACK_Z, CARD, CHIP_R, EYE, FELT_R, LOOK, SEATS, SHOWS, THINGS, TOP_Y, betPiles, handAt, payPiles, seatBetPiles, seatCardAt, seatPayPiles, sidePiles, slimIn, tagAt } from '../js/felt.js';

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
for (const [me, slim] of [...SEATS.map((s) => [s, false]), [0, true]]) {
  for (let n = 1; n <= 3; n++) {
    const at = `stool ${me}°${slim ? ', on a phone' : ''}, ${n} hand${n > 1 ? 's' : ''}`;
    const clear = slim ? 6 : me ? 5 : 3; // (how many cards of a hand are clear of everything)
    // (a column's got room for seven cards on the felt and five clear of everybody; the middle's fans go six)
    const hands = Array.from({ length: n }, (_, h) => Array.from({ length: me ? 7 : 6 }, (_, i) => card(handAt(me, h, n, i, slim), me)));
    const others = SEATS.filter((s) => s !== me).map((s) => ({ s, cards: Array.from({ length: s ? 5 : 3 }, (_, i) => card(seatCardAt(s, i), s)) }));
    const bets = [...hands.map((_, h) => [`bet ${h + 1}`, betPiles(me, h, n, slim)]), ...others.map(({ s }) => [`the bet at ${s}°`, seatBetPiles(s)])];
    // (what's won, main hands. The side bets have been settled by then, so those two never meet)
    const pays = [...hands.map((_, h) => [`pay ${h + 1}`, payPiles(me, h, n, slim)]), ...others.map(({ s }) => [`the pay at ${s}°`, seatPayPiles(s)])];
    const sides = ['pairs', 'trips'].flatMap((k) => [[k, sidePiles(me, k, false, n, slim)], [`${k} won`, sidePiles(me, k, true, n, slim)]]);
    const chips = [...bets, ...pays].flatMap(([k, piles]) => piles.map((p) => [k, p]));
    hands.forEach((cards, h) => {
      const mine = `${at}: hand ${h + 1}`;
      cards.forEach((c, i) => c.forEach((p) => assert.ok(onFelt(p), `${mine}, card ${i + 1} is over the edge (${p.x.toFixed(2)}, ${p.z.toFixed(2)})`)));
      const few = cards.slice(0, clear);
      for (const [k, b] of things) for (const a of few) assert.ok(!clash(a, b), `${mine} is on the ${k}`);
      for (const a of few) for (const b of dealers) assert.ok(!clash(a, b), `${mine} is on the dealer's`);
      for (let o = 0; o < h; o++) for (const a of few) for (const b of hands[o].slice(0, clear)) assert.ok(!clash(a, b), `${mine} is on hand ${o + 1}`);
      for (const { s, cards: theirs } of others) for (const a of few) for (const b of theirs) assert.ok(!clash(a, b), `${mine} is on the cards at ${s}°`);
      for (const [k, p] of chips) for (const a of few) assert.ok(!clash(a, box([p.x, p.z, CHIP_R * 1.8, CHIP_R * 1.8, 0]), 0.03), `${mine} is on ${k}`);
      // right to left, as they're played
      const right = (q) => q.x * Math.cos(rad(me)) - q.z * Math.sin(rad(me));
      if (h) assert.ok(right(handAt(me, h - 1, n, 0, slim)) > right(handAt(me, h, n, 0, slim)), `${mine} is right of hand ${h}`);
      looked++;
    });
    for (const [k, p] of [...chips, ...sides.flatMap(([k, piles]) => piles.map((p) => [k, p]))]) {
      assert.ok(onFelt(p, CHIP_R), `${at}: ${k} is over the edge (${p.x.toFixed(2)}, ${p.z.toFixed(2)})`);
      for (const [t, b] of things) assert.ok(!clash(box([p.x, p.z, CHIP_R * 1.8, CHIP_R * 1.8, 0]), b), `${at}: ${k} is on the ${t}`);
    }
    // two piles of one bet stand next to each other; two bets have a bit of felt between them
    for (const out of [[...bets, ...pays], [...bets, ...sides]]) {
      out.forEach(([a, P], i) => {
        P.forEach((p, j) => P.slice(j + 1).forEach((q) => assert.ok(gap(p, q) >= CHIP_R * 2, `${at}: ${a}'s in itself (${gap(p, q).toFixed(3)})`)));
        out.slice(i + 1).forEach(([b, Q]) => P.forEach((p) => Q.forEach((q) => assert.ok(gap(p, q) > CHIP_R * 2 + 0.03, `${at}: ${a} and ${b} are one bet (${gap(p, q).toFixed(3)})`))));
      });
    }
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
/** Your view from the stool at `me` in a window W × H: a spot in the room → where on it (-1 … 1 each way). */
function view(me, W, H) {
  const aspect = W / H, tall = Math.tan(rad(Math.min(78, aspect < 1.25 ? (62 * 1.25) / aspect : 62) / 2)); // (kitchen3d.js resize())
  const eye = round(EYE, me), f = unit(less(round(LOOK, me), eye)), r = unit(cross(f, [0, 1, 0])), u = cross(r, f);
  return { aspect, tall, see: (p) => { const d = less(p, eye), z = dot(d, f); return [dot(d, r) / z / tall / aspect, dot(d, u) / z / tall]; } };
}
const FAR = { scales: [0.5, 0.5, 0.42], sunglasses: [0.47, 0.16, 0.5] }; // (how far each goes from its middle, at size 1: cardprops3d.js)
for (const [W, H] of [[1366, 768], [1920, 1080], [1116, 794]]) {
  const { aspect, tall } = view(0, W, H);
  assert.ok(!slimIn(aspect), `${W}x${H} isn't a phone held up`);
  const keys = 1 - 0.02 - (Math.min(0.42, Math.max(0.34, 250 / H)) * 0.98 * 2) / aspect; // (paper3d.js: the left of the controls card)
  const said = slotAt(0, 1.3 * tall * aspect, 1.3 * tall), says = (said.x + 0.095 * said.k) / (1.3 * tall * aspect); // (…and the right of the card that's saying so)
  for (const me of SEATS) {
    const { see } = view(me, W, H);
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

// 📱 A phone, held up, from the middle stool: every card (up to six), every total and every bet and what it
// won is in the window, and there's a number to read on every card, the dealer's too.
const NUMBER = { w: 0.14, h: 0.128 }; // a card's corner, a 10 in it (blackjack3d.js paintFace)
for (const [W, H] of [[390, 844], [360, 800], [412, 915]]) {
  const { aspect, see } = view(0, W, H);
  assert.ok(slimIn(aspect), `${W}x${H} is a phone held up`);
  const lying = ({ x, z }, y = 0.01) => see([x, TOP_Y + y, BACK_Z + z]);
  // (you breathe: a bit in from its edges)
  const inside = ([sx, sy], what) => assert.ok(Math.abs(sx) < 0.985 && sy < 0.95 && sy > -0.5, `${W}x${H}: ${what} is out of the window (${sx.toFixed(3)}, ${sy.toFixed(3)})`);
  for (let n = 1; n <= 3; n++) {
    const tags = [], numbers = [];
    const corner = (c, what) => [0, 0.5, 1].forEach((a) => [0.03 / 0.128, 0.6, 1].forEach((b) => numbers.push([what, lying({ x: c.x - CARD.w / 2 + a * NUMBER.w, z: c.z - CARD.h / 2 + b * NUMBER.h })])));
    for (let i = 0; i < 5; i++) corner({ x: -0.55 + i * 0.36, z: 0.9 }, `the dealer's card ${i + 1}`);
    for (let h = 0; h < n; h++) {
      const at = `${n} hand${n > 1 ? 's' : ''}, hand ${h + 1}`;
      for (let i = 0; i < 6; i++) {
        const c = handAt(0, h, n, i, true), next = handAt(0, h, n, i + 1, true);
        card(c, 0).forEach((p) => inside(lying(p), `${at}, card ${i + 1}`));
        if (i < 5) assert.ok(next.x - c.x >= NUMBER.w || next.z - c.z >= NUMBER.h, `${at}: card ${i + 2} is on card ${i + 1}'s number`);
        corner(c, `${at}, card ${i + 1}`);
      }
      for (let count = 1; count <= 6; count++) {
        const t = tagAt(0, h, n, count, true), k = t.small ? 0.82 : 1;
        // (as wide as it ever gets: SURRENDER. It faces you, near enough upright)
        const box = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => lying({ x: t.x + a * 0.25 * k, z: t.z }, t.y + b * 0.074 * k));
        box.forEach((p) => inside(p, `${at}: the total`));
        const short = [-1, 1].map((a) => lying({ x: t.x + a * 0.14 * k, z: t.z }, t.y)[0]); // (most of the time it's a number)
        tags.push([`${at}, the total of ${count}`, short[0], short[1], box[0][1], box[2][1]]);
      }
      for (const [k, piles] of [['bet', betPiles(0, h, n, true)], ['pay', payPiles(0, h, n, true)]])
        for (const p of piles) for (const [a, b] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) for (const y of [0, 4 * 0.0376]) inside(lying({ x: p.x + a * CHIP_R, z: p.z + b * CHIP_R }, y), `${at}: its ${k}`);
    }
    for (const [t, x0, x1, y0, y1] of tags) for (const [c, [x, y]] of numbers) assert.ok(!(x > x0 && x < x1 && y > y0 && y < y1), `${W}x${H}: ${t} is in front of the number on ${c}`);
  }
}
console.log(`felt ok · ${looked} hands laid from ${SEATS.length} stools, nothing over the edge or on anybody else's`);
