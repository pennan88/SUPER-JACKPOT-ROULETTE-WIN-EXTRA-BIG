// 🌀 Self-check for the Rot app's clips: node scripts/check-reels.mjs
import assert from 'node:assert/strict';
import { makeClip, nightClips, brainAfter, commentsFor, count, chunks, lineLen, ACTS, BRAIN_FULL, BRAIN_BACK_MS, WORD_S } from '../js/reels-math.js';

// a seeded random, so a failure can be found again
let s = 42;
const rnd = () => ((s = (s * 1664525 + 1013904223) % 2 ** 32) / 2 ** 32);

const night = {
  name: 'Vic',
  loss: { amount: 5000, on: '17' },
  win: 900,
  goat: { name: 'Mr. Horns', coat: '#6b4423', wear: 'tophat', races: 4, wins: 1 },
  daveLast: 'u have my shoes',
  selfies: 2,
  drinks: 5,
  married: 'Linda',
  bankrupt: true,
  caught: true,
};
const mine = nightClips(night);
assert.equal(mine.length, 9, 'one clip for each thing that happened tonight');
assert.deepEqual(nightClips({}), []); // a quiet night: nothing of yours in the feed
assert.deepEqual(nightClips({ loss: { amount: 0 } }), []);
assert.ok(mine[0].caption.includes('$5,000 on 17'));

const acts = new Set();
let yours = 0;
for (let n = 0; n < 3000; n++) {
  const c = makeClip(rnd, n, n % 2 ? mine : []);
  acts.add(c.act);
  yours += c.mine;
  const text = JSON.stringify(c);
  assert.ok(!/undefined|NaN|null(?!\})/.test(text.replace(/"wear":null/g, '')), `clip ${n} (${c.act}) has a hole: ${text}`);
  assert.ok(ACTS.includes(c.act), `unknown act ${c.act}`);
  for (const k of ['star', 'by', 'caption', 'tags', 'sound', 'set', 'lines', 'booms']) assert.ok(c[k], `clip ${n} has no ${k}`);
  assert.ok(c.len > 2 && c.len < 40, `clip ${n} is ${c.len}s long`);
  // every caption and every boom happens before the clip loops
  for (const [at, line] of c.lines) assert.ok(at >= 0 && at + lineLen(line) <= c.len - 1 + 0.01, `clip ${n}: "${line}" runs into the end card`);
  for (const [at] of c.booms) assert.ok(at > 0 && at < c.len, `clip ${n}: boom at ${at} of ${c.len}`);
  if (c.act === 'goatrace') assert.ok(c.extra.goat?.name);
  if (c.act === 'phone') assert.ok(c.extra.bubble);
  if (c.act === 'story') assert.ok(c.extra.read);
}
assert.equal(makeClip(rnd, 0, mine).act, 'story'); // the feed always opens on a story, never on you
assert.equal(acts.size, ACTS.length, `only saw ${[...acts]}`);
assert.ok(yours > 300 && yours < 700, `${yours} of 1500 feeds with a night in them were yours`);

const ch = chunks([[1, 'one two three four five'], [0, 'first']]);
assert.deepEqual(ch.map((c) => c.words.join(' ')), ['first', 'one two three', 'four five']);
assert.equal(ch[2].at, 1 + 3 * WORD_S);

assert.equal(brainAfter(100, 1), 99);
assert.equal(brainAfter(3, 10), 0); // never below zero
assert.equal(brainAfter(50, 0, 10 * BRAIN_BACK_MS), 60); // it grows back while you're away…
assert.equal(brainAfter(95, 0, 100 * BRAIN_BACK_MS), BRAIN_FULL); // …up to full
assert.equal(brainAfter(50, 0, -5), 50);

assert.equal(new Set(commentsFor(rnd, 4).map((c) => c.join())).size, 4); // no comment twice under one clip
assert.equal(count(999), '999');
assert.equal(count(12400), '12.4K');
assert.equal(count(2400000), '2.4M');

console.log('reels ok');
