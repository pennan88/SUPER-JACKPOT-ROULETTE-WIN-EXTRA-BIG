// 🌀 Self-check for the Rot app's clips: node scripts/check-reels.mjs
import assert from 'node:assert/strict';
import { makeClip, brainAfter, commentsFor, count, BRAIN_FULL, BRAIN_BACK_MS } from '../js/reels-math.js';

// a seeded random, so a failure can be found again
let s = 42;
const rnd = () => ((s = (s * 1664525 + 1013904223) % 2 ** 32) / 2 ** 32);

const kinds = new Set();
for (let n = 0; n < 2000; n++) {
  const c = makeClip(rnd, n);
  kinds.add(c.kind);
  const text = JSON.stringify(c);
  assert.ok(!/undefined|NaN|null/.test(text), `clip ${n} (${c.kind}) has a hole: ${text}`);
  for (const k of ['kind', 'by', 'caption', 'tags', 'sound', 'scene']) assert.ok(c[k], `clip ${n} has no ${k}`);
  assert.ok(c.likes >= 120 && c.comments >= 3);
  assert.equal(c.bg.length, 2);
}
assert.equal(makeClip(rnd, 0).kind, 'story'); // the feed always opens on a story
assert.equal(kinds.size, 10, `only saw ${[...kinds]}`);

assert.equal(brainAfter(100, 1), 99);
assert.equal(brainAfter(3, 10), 0); // never below zero
assert.equal(brainAfter(50, 0, 10 * BRAIN_BACK_MS), 60); // it grows back while you're away…
assert.equal(brainAfter(95, 0, 100 * BRAIN_BACK_MS), BRAIN_FULL); // …up to full
assert.equal(brainAfter(50, 0, -5), 50);

const cs = commentsFor(rnd, 4);
assert.equal(new Set(cs.map((c) => c.join())).size, 4); // no comment twice under one clip
assert.equal(count(999), '999');
assert.equal(count(12400), '12.4K');
assert.equal(count(2400000), '2.4M');

console.log('reels ok');
