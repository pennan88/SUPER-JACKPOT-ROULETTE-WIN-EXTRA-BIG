// Dev only: sanity-check the drunk-typing maths.   node scripts/check-drunkdial.mjs
// Sober texts go out untouched, drunk ones get mangled (more when Wasted), autocorrect does its
// worst, Unsend fails a new way every time, and you never get the same tattoo twice.
import assert from 'node:assert/strict';
import { CONTACTS, AUTOCORRECT, UNSEND_FAILS, UNSEND_LAST, garble, pickContact, unsendFail, pickRegrets, pickTattoo } from '../js/drunkdial-math.js';

// a seeded random, so failures are repeatable
const seeded = (s = 7) => () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32);

// ⌨️ sober thumbs are fine
assert.equal(garble('I love you mom', 2), 'I love you mom');
assert.equal(garble('I love you mom', 0), 'I love you mom');

// 🥴 autocorrect gets its first roll, nothing else does: "I love you" becomes "I love Yoghurt"
let n = 0;
assert.match(garble('I love you', 3, () => (n++ ? 0.99 : 0)), /^I love Yoghurt \S+$/u);
// with rnd = 0.99: no autocorrect, no typos, no caps (just the emoji keyboard)
assert.match(garble('I love you', 3, () => 0.99), /^I love you \S+$/u);

// 🤪 drunk texts change, Wasted ones change more, and nothing ever comes out empty
const rnd = seeded();
let changed3 = 0;
let diff3 = 0;
let diff4 = 0;
const dist = (a, b) => [...a].filter((c, i) => c !== [...b][i]).length + Math.abs([...a].length - [...b].length);
for (let i = 0; i < 4000; i++) {
  const c = CONTACTS[i % CONTACTS.length];
  const line = c.lines[i % c.lines.length];
  const a = garble(line, 3, rnd);
  const b = garble(line, 4, rnd);
  assert.ok(a.trim().length && b.trim().length, 'an empty text');
  assert.ok(!/undefined/.test(a + b), `garbled into undefined: ${a} / ${b}`);
  if (a !== line) changed3++;
  diff3 += dist(a, line);
  diff4 += dist(b, line);
}
assert.ok(changed3 > 3000, `Drunk texts too often come out clean (${changed3}/4000)`);
assert.ok(diff4 > diff3 * 1.3, `Wasted isn't worse than Drunk (${diff4} vs ${diff3})`);
for (const [from] of AUTOCORRECT) assert.ok(CONTACTS.some((c) => c.lines.some((l) => l.toLowerCase().includes(from))) || from === 'pizza' || from === 'butler', `no text ever says "${from}"`);

// 👥 Dave, your date and Preston only get texts once you know them
for (let i = 0; i < 2000; i++) assert.ok(!pickContact({}, rnd).when, 'texted someone you never met');
const ids = new Set();
for (let i = 0; i < 4000; i++) ids.add(pickContact({ dave: true, date: true, preston: true }, rnd).id);
assert.equal(ids.size, CONTACTS.length, 'someone in the contacts never gets texted');
assert.ok(pickContact({}, () => 0.999999), 'random edge: nobody to text');

// 🙊 Unsend: a new failure every time, then the truth
const fails = UNSEND_FAILS.map((_, i) => unsendFail(i, 'Mom'));
assert.equal(new Set(fails).size, UNSEND_FAILS.length, 'Unsend failed the same way twice');
assert.ok(fails.every((f) => f.startsWith('Unsend failed: ')));
assert.equal(fails[0], 'Unsend failed: Mom has already read it. Mom has already printed it.');
assert.equal(unsendFail(UNSEND_FAILS.length, 'Mom'), UNSEND_LAST);
assert.equal(unsendFail(999, 'Mom'), UNSEND_LAST);

// 😬 the regrets card: newest first, the rest counted
const sent = Array.from({ length: 7 }, (_, i) => ({ m: `text ${i}` }));
const r = pickRegrets(sent, 4);
assert.deepEqual(r.shown.map((x) => x.m), ['text 6', 'text 5', 'text 4', 'text 3']);
assert.equal(r.more, 3);
assert.deepEqual(pickRegrets([], 4), { shown: [], more: 0 });

// 🖋️ tattoos: never one you already have, and none left means none
const tats = ['a', 'b', 'c'];
for (let i = 0; i < 500; i++) assert.notEqual(pickTattoo(tats, (id) => id === 'b', rnd), 'b');
assert.equal(pickTattoo(tats, () => true, rnd), null);
assert.equal(pickTattoo(tats, () => false, () => 0.999999), 'c');

console.log(`✅ drunkdial ok: e.g. "${garble('mom I love you. also red. RED mom', 4, seeded(3))}"`);
