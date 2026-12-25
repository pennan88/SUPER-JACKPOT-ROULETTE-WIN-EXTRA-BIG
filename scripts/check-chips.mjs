// Self-check for the chips: node scripts/check-chips.mjs
// Any amount, from $1 to the most anybody can own, is a few low piles that add up to it (or to so near it
// nobody'd see), at every table. And at blackjack, from every stool, with one, two or three hands of up to
// six cards each: no pile, yours or anybody's, is between your eyes and a card of yours, or on one, on a
// phone held up as well. Nor's the shoe. And at roulette no bet's chips are in any other bet's.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { KINDS, VALUES, change, chipsFor, heap, short, worth } from '../js/chips.js';
import { CHIP_R, CHIP_UP, MOST, SEATS, SHOE, betPiles, cornersOf, eyeOver, handAt, payPiles, seatBetPiles, seatPayPiles, sidePiles, waysOn } from '../js/felt.js';
import { CHIP, CW, LAID, RED, RH, betAt, pilesOn, spotOf } from '../js/layout.js';

const RICHEST = 1e15; // (server/rooms.mjs num(): nobody at a shared table has more)
const amounts = new Set([5, 500, 13525, 132927, 5000000, 265854, 27050, 99999, 999999, RICHEST]);
for (let a = 1; a <= 3000; a++) amounts.add(a);
for (let a = 3000; a < RICHEST; a = Math.ceil(a * 1.0137)) amounts.add(a);
for (const v of VALUES) for (const d of [-1, 0, 1]) if (v + d > 0) amounts.add(v + d);

// ---------- which chips ----------
assert.equal(new Set(KINDS.map((k) => k.color)).size, KINDS.length, 'two kinds of chip in one colour');
assert.equal(new Set(VALUES.map(short)).size, VALUES.length, 'two kinds of chip with the same words on');
VALUES.slice(1).forEach((v, i) => assert.ok(v % VALUES[i] === 0, `$${v} can't be changed into $${VALUES[i]}s`));
for (const a of amounts) {
  assert.equal(worth(change(a, 99)), a, `change for $${a}`);
  for (const [most, off] of [[6, 0.065], [8, 0.021], [9, 0.016], [10, 0.0125], [12, 0.005]]) {
    const c = chipsFor(a, most);
    assert.ok(c.length > 0 && c.length <= most, `$${a}: ${c.length} chips of ${most}`);
    assert.ok(c.every((v, i) => VALUES.includes(v) && (!i || c[i - 1] >= v)), `$${a}: ${c}`);
    if (change(a, 99).length <= most) assert.equal(worth(c), a, `$${a} fits, and shows $${worth(c)}`);
    else assert.ok(Math.abs(worth(c) - a) <= Math.max(1, a * off), `$${a} shows $${worth(c)}`);
  }
}
for (const nothing of [0, -5, NaN, undefined, 0.4]) assert.deepEqual(heap(nothing, [[{ x: 0, z: 0, most: 4 }]]), []);
// a lot of money looks like a lot of money
const many = (a) => chipsFor(a, 12).length;
assert.ok(many(5) <= 2 && many(500) <= 2 && many(13525) >= 5 && many(132927) >= many(13525) && many(5e6) >= 9, 'five million should look it');

/** Laid out: every pile low enough, nothing lost on the way, no more chips than there's room for. */
function laid(a, ways, what) {
  const piles = heap(a, ways);
  const most = Math.max(...ways.map((w) => w.reduce((n, p) => n + p.most, 0)));
  assert.ok(piles.length, `${what}: $${a} isn't there at all`);
  assert.equal(worth(piles.flatMap((p) => p.chips)), worth(chipsFor(a, most)), `${what}: $${a} lost a chip`);
  for (const p of piles) {
    const spot = ways.flat().find((w) => w.x === p.x && w.z === p.z);
    assert.ok(p.chips.length <= spot.most, `${what}: $${a}, a pile of ${p.chips.length} where ${spot.most}'s the most`);
  }
  return piles;
}

// ---------- 🃏 blackjack: what your eyes see of your cards ----------
const cross = (o, a, b) => (a.x - o.x) * (b.z - o.z) - (a.z - o.z) * (b.x - o.x);
const inCard = (p, c) => { const s = c.map((a, i) => cross(a, c[(i + 1) % 4], p)); return s.every((v) => v >= 0) || s.every((v) => v <= 0); };
// (spots all over a card, its edges and corners too)
const GRID = Array.from({ length: 11 }, (_, i) => i / 10);
const spotsOn = (c) => GRID.flatMap((u) => GRID.map((v) => ({
  x: (c[0].x * (1 - u) + c[1].x * u) * (1 - v) + (c[3].x * (1 - u) + c[2].x * u) * v,
  z: (c[0].z * (1 - u) + c[1].z * u) * (1 - v) + (c[3].z * (1 - u) + c[2].z * u) * v,
})));
/** Is a pile at p, `tall` high, on the straight line from your eye to that spot on the felt? */
function between(eye, s, p, tall) {
  const [dx, dz] = [eye.x - s.x, eye.z - s.z];
  // the bit of the line that's lower than the pile's top: from the card, this far along
  const t1 = Math.min(1, tall / eye.up);
  const t = Math.min(t1, Math.max(0, ((p.x - s.x) * dx + (p.z - s.z) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(s.x + dx * t - p.x, s.z + dz * t - p.z) < CHIP_R;
}
/** …and is the shoe? (a box that leans: the line, turned and leant back the same way, and the box is straight) */
function shoeHides(eye, s) {
  const [ct, st, cy, sy] = [Math.cos(SHOE.tilt), Math.sin(SHOE.tilt), Math.cos(SHOE.turn), Math.sin(SHOE.turn)];
  const local = ({ x, y, z }) => {
    const [a, b, c] = [x - SHOE.x, y - SHOE.y, z - SHOE.z];
    const [v, w] = [ct * b + st * c, ct * c - st * b];
    return [cy * a - sy * w, v, sy * a + cy * w];
  };
  const from = local({ ...eye, y: eye.up }), to = local({ ...s, y: 0.01 });
  let [t0, t1] = [0, 0.999];
  [SHOE.w / 2, SHOE.h / 2 + 0.01, SHOE.d / 2].forEach((half, k) => { // (+ the cards that stick out of it)
    const ts = [-half, half].map((e) => (e - from[k]) / (to[k] - from[k])).sort((a, b) => a - b);
    t0 = Math.max(t0, ts[0]), t1 = Math.min(t1, ts[1]);
  });
  return t0 < t1;
}
let looked = 0, tallest = 0, phones = 0;
const BETS = [1, 5, 500, 944, 13525, 27050, 99999, 132927, 265854, 5e6, 1e9, RICHEST];
// (every stool, and the middle one again in a tall, narrow window)
for (const [me, slim] of [...SEATS.map((s) => [s, false]), [0, true]]) {
  const eye = eyeOver(me);
  for (let n = 1; n <= 3; n++) {
    const cards = Array.from({ length: n * 6 }, (_, j) => cornersOf(handAt(me, Math.floor(j / 6), n, j % 6, slim), me));
    const spots = cards.flatMap(spotsOn);
    cards.forEach((c, j) => {
      const on = spotsOn(c), hid = on.filter((s) => shoeHides(eye, s)).length / on.length;
      assert.ok(hid <= 0.03, `stool ${me}°, hand ${Math.floor(j / 6) + 1} of ${n}: ${Math.round(hid * 100)}% of card ${(j % 6) + 1} is behind the shoe`);
    });
    const things = [
      ...Array.from({ length: n }, (_, h) => [[`bet ${h + 1}`, betPiles(me, h, n, slim)], [`what hand ${h + 1} won`, payPiles(me, h, n, slim)]]).flat(),
      ...['pairs', 'trips'].flatMap((k) => [[k, sidePiles(me, k, false, n, slim)], [`${k}, paid`, sidePiles(me, k, true, n, slim)]]),
      ...SEATS.filter((s) => s !== me).flatMap((s) => [[`the bet at ${s}°`, seatBetPiles(s)], [`what's won at ${s}°`, seatPayPiles(s)]]),
    ];
    for (const [name, at] of things) {
      // (somebody else's are laid without knowing how many hands you've got)
      const ways = waysOn(me, at, slim && (/°$/.test(name) || n));
      const what = `stool ${me}°${slim ? ', on a phone' : ''}, ${n} hand${n > 1 ? 's' : ''}: ${name}`;
      const room = Math.max(...ways.map((w) => w.reduce((k, p) => k + p.most, 0)));
      // your own bets have room for a proper heap (three hands on a phone: nearly), and everything has some
      if (/^bet/.test(name)) assert.ok(room >= (slim && n > 2 ? 8 : 9), `${what} has no room (${room})`);
      if (slim) assert.ok(room >= 3, `${what} has no room (${room})`);
      for (const a of BETS) {
        for (const p of laid(a, ways, what)) {
          assert.ok(p.chips.length <= MOST, `${what}: $${a} is a tower`);
          tallest = Math.max(tallest, p.chips.length);
          const tall = p.chips.length * CHIP_UP;
          for (const c of cards) assert.ok(!inCard(p, c), `${what}: $${a} is on a card`);
          for (const s of spots) assert.ok(!between(eye, s, p, tall), `${what}: $${a} hides a card (${s.x.toFixed(2)}, ${s.z.toFixed(2)}) behind ${p.chips.length} chips at (${p.x.toFixed(2)}, ${p.z.toFixed(2)})`);
        }
        looked++, phones += slim;
      }
    }
  }
}

// ---------- 🎡 roulette: every bet there is, next to every other ----------
// (which there are: main.js's own list, read out of it. Where they stand, and in what piles: layout.js)
const main = readFileSync(new URL('../js/main.js', import.meta.url), 'utf8');
const list = main.slice(main.indexOf('const range = '), main.indexOf('// ---------- board ----------'));
const PLACES = Object.keys(new Function('RED', `${list}\nreturn BETS;`)(RED));
assert.ok(PLACES.length > 150 && PLACES.every(spotOf), 'a bet with nowhere to put it');
const wide = CHIP.r * LAID.s * 2;
const askew = LAID.off * 2 * Math.SQRT2; // (both of them put down as far towards each other as they go)
// amounts that make one pile, and as many as it'll go to
const SOME = [1, 5, 95, 500, 13525, 132927, 5e6];
const put = PLACES.map((key) => {
  const [x, z] = spotOf(key), ways = pilesOn(key), piles = new Map();
  for (const a of SOME) for (const p of laid(a, ways, key)) piles.set(`${p.x}|${p.z}`, { x: x + p.x, z: z + p.z });
  // what you see lit up is the bet you meant: its chips are on its own spot
  assert.equal(betAt(x, z, (k) => PLACES.includes(k)), key, `the chips on ${key} are on another bet`);
  // low: not a third as high as a number's box is deep
  const tall = Math.max(...ways.flat().map((p) => p.most)) * CHIP.h * LAID.s * LAID.thin;
  assert.ok(tall < RH * 0.3, `${key}: ${tall.toFixed(2)} of chips towers over the numbers`);
  for (const w of ways) w.forEach((p, i) => w.slice(i + 1).forEach((q) => assert.ok(Math.hypot(p.x - q.x, p.z - q.z) > wide + askew, `${key} is in itself`)));
  return { key, piles: [...piles.values()], two: ways.length > 1 };
});
assert.ok(put.filter((b) => b.two).length === 12 && Math.max(...put.map((b) => Math.max(...b.piles.map((p) => Math.abs(p.x - spotOf(b.key)[0]))))) < CW / 2, 'two piles on a bet with no box for them');
let pairs = 0, nearest = Infinity;
put.forEach((a, i) => put.slice(i + 1).forEach((b) => {
  for (const p of a.piles) for (const q of b.piles) {
    const apart = Math.hypot(p.x - q.x, p.z - q.z);
    assert.ok(apart > wide + askew, `the chips on ${a.key} and ${b.key} are in each other (${apart.toFixed(3)} apart, ${(wide + askew).toFixed(3)} wide)`);
    nearest = Math.min(nearest, apart);
  }
  pairs++;
}));
for (const a of amounts) for (const key of ['n14', 'red']) laid(a, pilesOn(key), `roulette, ${key}`);
for (const a of [5, 95, 500, 13525]) assert.equal(worth(heap(a, pilesOn('n14')).flatMap((p) => p.chips)), a, `$${a} on a number is $${a} in chips`);
for (const a of amounts) laid(a, [[{ x: 0, z: 0, most: 6 }]], "a friend's");

console.log(`chips ok · ${amounts.size} amounts up to $${short(RICHEST)}, ${looked} bets looked past at blackjack (${phones} on a phone), never more than ${tallest} chips high; ${pairs} pairs of roulette bets, never nearer than ${nearest.toFixed(3)} (a pile's ${wide.toFixed(2)})`);
