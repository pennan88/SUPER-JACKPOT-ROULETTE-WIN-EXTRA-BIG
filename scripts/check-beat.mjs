// Self-check for 🥁 the beat finder: node scripts/check-beat.mjs
// It's played songs we wrote ourselves, so we know to the sample where every beat is: every kind of
// drumming, tempos from slow to daft, an intro with nothing in it, a band that speeds up. The dancers
// may be 40 ms out at the very most. (And tapping along: with a wobbly hand, and a tap missed.)
import assert from 'node:assert/strict';
import { Ears, Taps, beatAt, timeOf, fold, listen } from '../js/beat.js';

const RATE = 22050;
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
/** A song: when each beat falls, and what's played on every sixteenth of it. */
function song(times, { kick, snare, hat, bass = '', noise = 0.004, quiet = 0, from = 0 }) {
  const len = Math.ceil((times[times.length - 1] + 1) * RATE);
  const out = new Float32Array(len);
  const hit = (t, fn, secs) => {
    const a = Math.round(t * RATE);
    for (let i = 0; i < secs * RATE && a + i < len; i++) out[a + i] += fn(i / RATE);
  };
  const DR = {
    kick: (t) => hit(t, (x) => 0.8 * Math.sin(2 * Math.PI * (48 * x + 4 * (1 - Math.exp(-x * 40)))) * Math.exp(-x * 14) * Math.min(1, x * 800), 0.3),
    snare: (t) => hit(t, (x) => 0.4 * (rnd() * 2 - 1) * Math.exp(-x * 25), 0.18),
    hat: (t) => hit(t, (x) => 0.15 * (rnd() * 2 - 1) * Math.exp(-x * 90), 0.05),
    bass: (t) => hit(t, (x) => 0.25 * Math.sign(Math.sin(2 * Math.PI * 82 * x)) * Math.exp(-x * 9), 0.2),
  };
  for (let b = from; b < times.length - 1; b++) {
    for (let s = 0; s < 4; s++) {
      const t = times[b] + ((times[b + 1] - times[b]) * s) / 4;
      const at = ((b % 4) * 4 + s);
      if (kick[at] !== '.' && b >= quiet) DR.kick(t);
      if (snare[at] !== '.') DR.snare(t);
      if (hat[at] !== '.') DR.hat(t);
      if (bass && bass[at] !== '.') DR.bass(t);
    }
  }
  for (let i = 0; i < len; i++) out[i] += (rnd() * 2 - 1) * noise;
  return out;
}
const steady = (bpm, first, secs) => Array.from({ length: Math.floor(((secs - first) * bpm) / 60) }, (_, i) => first + (i * 60) / bpm);
const HOUSE = { kick: 'x...x...x...x...', snare: '....x.......x...', hat: '..x...x...x...x.', bass: '..x...x...x...x.' };
const ROCK = { kick: 'x.......x.x.....', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.', bass: 'x...x...x...x...' };
const HIPHOP = { kick: 'x.....x...x.....', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.' };

/** Worst it's ever out, against the beats (or, a dancer can't tell, twice or half as many). */
function worst(grid, times) {
  let out = Infinity;
  for (const [mul, add] of [[1, 0], [2, 0], [0.5, 0], [0.5, 0.5]]) {
    let most = 0;
    for (let i = 4; i < times.length - 4; i++) {
      const b = beatAt(grid, times[i]) * mul + add;
      const spb = 60 / grid.bpm / mul;
      if (mul === 0.5 && i % 2) continue;
      most = Math.max(most, Math.abs(b - Math.round(b)) * spb);
    }
    out = Math.min(out, most);
  }
  return out;
}
let bad = 0;
const check = (what, samples, times, limit = 0.04) => {
  const grid = listen([samples], RATE);
  assert(grid, `${what}: no beat found`);
  const w = worst(grid, times);
  assert(w < limit, `${what}: ${(w * 1000).toFixed(0)} ms out (${grid.bpm.toFixed(2)} BPM)`);
  bad = Math.max(bad, w);
  return grid;
};
for (const bpm of [84, 96, 110, 120, 126, 128.37, 140, 150, 174]) {
  const t = steady(bpm, 0.31, 60);
  const g = check(`house, ${bpm}`, song(t, HOUSE), t);
  assert(!g.beats, 'a machine kept that time');
  assert(Math.abs(Math.log2(g.bpm / bpm) - Math.round(Math.log2(g.bpm / bpm))) < 0.002, `house, ${bpm}: ${g.bpm}`);
}
for (const bpm of [88, 104, 122, 132, 150]) {
  const t = steady(bpm, 0.05, 60);
  check(`rock, ${bpm}`, song(t, ROCK), t);
}
for (const bpm of [76, 88, 95]) {
  const t = steady(bpm, 0.6, 60);
  check(`hip-hop, ${bpm}`, song(t, HIPHOP), t);
}
{
  // eight bars with no drums to speak of, and a hissy recording of it
  const t = steady(124, 1.7, 90);
  check('a long intro', song(t, { ...HOUSE, quiet: 32, noise: 0.02 }), t);
  // the tempo everybody can hum: right first time, not half of it
  const g = check('120', song(steady(120, 0, 60), HOUSE), steady(120, 0, 60));
  assert(Math.abs(g.bpm - 120) < 0.1, `120 came out as ${g.bpm}`);
  // a drummer with feelings: 112 creeping up to 124
  const live = [0.4];
  while (live[live.length - 1] < 80) live.push(live[live.length - 1] + 60 / (112 + (live[live.length - 1] / 80) * 12));
  check('a real drummer', song(live, ROCK), live);
  // fed in bits, two channels: the very same answer
  const s = song(t, HOUSE);
  const ears = new Ears(RATE);
  for (let i = 0; i < s.length; i += 7001) ears.feed(s.subarray(i, i + 7001), s.subarray(i, i + 7001));
  let r;
  for (const sums = ears.think(); !(r = sums.next()).done; );
  assert(Math.abs(r.value.first - listen([s], RATE).first) < 1e-6);
  // nothing there, and next to nothing there: no beat, no crash
  assert.equal(listen([new Float32Array(RATE * 20)], RATE), null);
  assert.equal(listen([new Float32Array(100)], RATE), null);
  listen([Float32Array.from({ length: RATE * 20 }, () => rnd() - 0.5)], RATE);
}
// there and back
for (const g of [{ bpm: 125, first: 0.3, beats: null }, { bpm: 120, first: 1, beats: [1, 1.5, 2.1, 2.6, 3] }]) {
  for (let i = -3; i < 9; i += 0.25) assert(Math.abs(beatAt(g, timeOf(g, i)) - i) < 1e-9);
}
// 👏 tapped by hand, 25 ms this way and that; then with one missed
{
  const taps = new Taps();
  let g = null;
  for (let i = 0; i < 10; i++) g = taps.tap(12 + (i * 60) / 124 + (rnd() - 0.5) * 0.05);
  assert(Math.abs(g.bpm - 124) < 2.5, `tapped 124, got ${g.bpm}`);
  const t2 = new Taps();
  for (const i of [0, 1, 2, 4, 5, 6]) g = t2.tap(3 + i * 0.5);
  assert(Math.abs(g.bpm - 120) < 0.01 && Math.abs(g.first - 3) < 0.01);
  assert.equal(new Taps().tap(1), null);
  assert.equal(t2.tap(30), null, 'a new go at it');
}
assert(fold(60) === 120 && fold(200) === 100 && fold(124) === 124 && fold(0) === 0);
console.log(`🥁 every beat found, ${(bad * 1000).toFixed(1)} ms out at the very worst.`);
