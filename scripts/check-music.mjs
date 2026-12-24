// Self-check for 🎺 the casino's band: node scripts/check-music.mjs
// Every tune adds up (bars, chords, patterns, instruments), every place has its mood, and the band
// played on a pretend AudioContext: it never writes a note in the past, it changes with the room and
// changes back, nothing's left ringing or left plugged in, and a freeze doesn't end in a pile-up.
import assert from 'node:assert/strict';
import { TUNES, MOODS, SPARE, SETLIST, HALL_MOODS, chord, compile, moodFor, noteOf, stepAt, tempoOf } from '../js/songbook.js';
import { DOORS, VIP, VIP_ROOM } from '../js/floorplan.js';

// ---------- a pretend AudioContext: strict about what it's told, and it keeps count ----------
const ok = (...xs) => xs.forEach((x) => assert(Number.isFinite(x), `not a number: ${x}`));
class Param {
  constructor(ctx, value) {
    Object.assign(this, { ctx, _v: value, events: [] });
  }
  get value() { return this._v; }
  set value(v) { ok(v); this._v = v; }
  add(v, t) { ok(v, t); assert(t >= 0); this.events.push(t); }
  setValueAtTime(v, t) { this.add(v, t); }
  linearRampToValueAtTime(v, t) { this.add(v, t); }
  setTargetAtTime(v, t, tau) { this.add(v, t); ok(tau); assert(tau > 0, 'a time constant of 0 is a click'); }
  cancelScheduledValues(t) { ok(t); this.events = this.events.filter((x) => x < t); }
}
class Node {
  constructor(ctx, params = {}) {
    this.ctx = ctx;
    this.outs = new Set();
    for (const k in params) this[k] = new Param(ctx, params[k]);
  }
  connect(to) {
    assert(to instanceof Node || to instanceof Param, 'plugged into nothing');
    this.outs.add(to);
    if (to instanceof Node) this.ctx.plugged.add(this);
    return to;
  }
  disconnect() {
    this.outs.clear();
    this.ctx.plugged.delete(this);
  }
}
class Source extends Node {
  start(t) {
    ok(t);
    assert(t >= this.ctx.currentTime - 1e-9, `a note ${(this.ctx.currentTime - t).toFixed(3)} s late`);
    this.from = t;
    this.ctx.started++;
    this.ctx.sources.add(this);
  }
  stop(t) {
    ok(t);
    assert(t > this.from, 'stops before it starts');
    this.to = t;
  }
  setPeriodicWave(w) { assert(w); }
}
class Ctx {
  constructor() {
    Object.assign(this, { currentTime: 0, sampleRate: 8000, plugged: new Set(), sources: new Set(), started: 0 });
    this.destination = new Node(this);
  }
  createGain() { return new Node(this, { gain: 1 }); }
  createBiquadFilter() { return new Node(this, { frequency: 350, Q: 1, gain: 0 }); }
  createStereoPanner() { return new Node(this, { pan: 0 }); }
  createDelay() { return new Node(this, { delayTime: 0 }); }
  createConvolver() { return new Node(this); }
  createDynamicsCompressor() { return new Node(this, { threshold: -24, ratio: 12 }); }
  createOscillator() { return new Source(this, { frequency: 440, detune: 0 }); }
  createBufferSource() { return new Source(this); }
  createPeriodicWave(re, im) { assert.equal(re.length, im.length); return {}; }
  createBuffer(ch, len) {
    const d = Array.from({ length: ch }, () => new Float32Array(len));
    return { getChannelData: (i) => d[i] };
  }
  /** how many nodes you can still hear (or could): plugged in, all the way to the speakers */
  heard() {
    const seen = new Set([this.destination]);
    for (let more = true; more; ) {
      more = false;
      for (const n of this.plugged) if (!seen.has(n) && [...n.outs].some((o) => seen.has(o))) more = !!seen.add(n);
    }
    return seen.size;
  }
  /** time goes by: whatever's rung out says so (after the fact, like the real thing) */
  go(dt) {
    this.currentTime += dt;
    for (const s of [...this.sources]) {
      assert(s.to != null, 'a note that never stops');
      if (s.to > this.currentTime) continue;
      this.sources.delete(s);
      s.onended?.();
    }
  }
}
let tick = null; // the band's timer, in our hands
globalThis.setInterval = (fn) => ((tick = fn), 1);
globalThis.clearInterval = () => (tick = null);
const { LobbyMusic } = await import('../js/music.js');
const run = (ctx, seconds, every = 0.1) => {
  for (let t = 0; t < seconds; t += every) {
    ctx.go(every);
    tick?.();
  }
};

// ---------- 🎼 the songbook ----------
assert.equal(noteOf('a4'), 69);
assert.equal(noteOf('c#5'), 73);
assert.deepEqual([chord('F').root, chord('E7').root, chord('Eb').root], [29, 28, 39]);
// 🎷 "a bit too jazz", said the boss. So: straight or lightly shuffled, plain chords (the dream may float),
// and none of the things that turn a casino floor into a jazz club
const JAZZ = /walk|solo|sax|mute|ride|brush|pedal|vibes/;
for (const [id, raw] of Object.entries(TUNES)) {
  assert((raw.swing ?? 0.5) <= 0.57, `${id}: that swings`);
  for (const p of raw.parts) for (const w of [p.do, p.i ?? '', ...(p.do === 'drums' ? Object.keys(p.p) : [])]) assert(!JAZZ.test(w), `${id}: ${w} is jazz`);
  if (id !== 'ball') assert(!/maj7|m7|9|6/.test(raw.chords), `${id}: jazz chords`);
  const t = compile(raw); // (a bar of a line that doesn't add up throws)
  const steps = t.beats * t.div;
  for (const bar of t.bars) {
    assert(bar.length === 1 || (bar.length === 2 && t.beats % 2 === 0), `${id}: a bar cut in ${bar.length}`);
    for (const c of bar) assert(c.voicing.length >= 2 && c.voicing.every((m) => m >= 53 && m < 65), `${id}: ${c.name}`);
  }
  for (const p of t.parts) {
    const what = `${id}: ${p.do} ${p.i ?? ''}`;
    if (p.on) assert(p.on.length <= t.choruses, `${what}: more choruses than the tune has`);
    if (p.every) assert(p.at < p.every && p.every <= t.bars.length, `${what}: never comes round`);
    const pats = p.do === 'drums' ? Object.values(p.p) : p.p ? [p.p] : [];
    for (const s of pats) {
      assert(s.length % steps === 0 || steps % s.length === 0, `${what}: '${s}' doesn't fit the bar`);
      assert((t.bars.length * steps) % s.length === 0, `${what}: '${s}' doesn't fit the chorus`);
    }
    if (p.do === 'line') assert.equal(t.bars.length % (p.slots.length / t.beats), 0, `${what}: ${p.slots.length / t.beats} bars over ${t.bars.length}`);
  }
  for (let s = 0; s < steps; s++) assert(stepAt(t, s + 1) > stepAt(t, s), `${id}: time runs backwards`);
}

// ---------- 🏛️ what plays where ----------
const classes = (...on) => ({ contains: (c) => on.includes(c) });
const at = (o) => moodFor({ body: classes(), pos: { x: 0, z: 17 }, lounge: VIP_ROOM, ...o });
assert.equal(at({}), 'lobby');
for (const id of Object.keys(DOORS)) assert.equal(at({ room: id }), id, `no music for ${id}`);
const sofa = { x: VIP.x, z: VIP.z }; // (in the lounge)
assert.equal(at({ pos: sofa }), 'vip');
assert.equal(at({ room: 'pong', pos: sofa }), 'pong');
assert.equal(at({ body: classes('dreaming', 'hangover-on') }), 'dream');
assert.equal(at({ body: classes('hangover-on') }), 'hotel');
assert.equal(at({ body: classes('in-heist') }), 'heist');
assert.equal(at({ body: classes('in-show') }), 'studio');
const heard = new Set([...Object.values(MOODS).flatMap((m) => m.tunes), ...Object.values(SPARE)]); // (or waits to be asked)
for (const id of Object.keys(TUNES)) assert(heard.has(id), `nobody ever plays ${id}`);
assert.equal(tempoOf('slots'), 126);
// 🍾 the bottle party's set list: six kinds of thing at least, and you can dance to all of it
assert(SETLIST.length >= 6 && new Set(SETLIST.map((s) => s.kind)).size === SETLIST.length);
for (const s of SETLIST) {
  const t = TUNES[MOODS[s.id].tunes[0]];
  assert(t.bpm >= 84 && t.bpm <= 130, `${s.id}: nobody can dance to that`);
  assert(MOODS[s.id].tunes.length === 1 && t.beats === 4, `${s.id}: one tune, in four`);
  assert(s.from < t.bars.length * t.choruses, `${s.id}: a taste of nothing`);
}
for (const id of [...MOODS.lobby.tunes, SPARE.lobby]) assert(TUNES[id].bpm >= 105 && TUNES[id].bpm <= 118, `${id}: the hall's in no hurry, and not asleep`);

// ---------- 🎺 every mood, played right through (and the understudies) ----------
for (const [mood, id] of Object.entries(SPARE)) MOODS[`spare-${mood}`] = { ...MOODS[mood], tunes: [id] };
let peak = 0;
let desk = null;
for (const mood of Object.keys(MOODS)) {
  if (mood === 'quiet') continue; // (that's the point of it)
  const ctx = new Ctx();
  const music = new LobbyMusic(() => ctx, null, () => mood);
  music.start();
  const all = MOODS[mood].tunes.reduce((s, id) => s + (TUNES[id].bars.length * TUNES[id].choruses * TUNES[id].beats * 60) / TUNES[id].bpm, 0);
  run(ctx, 4);
  let most = 0;
  for (let t = 0; t < all + 8; t += 2) {
    run(ctx, 2);
    most = Math.max(most, music.voices);
  }
  assert(ctx.started > 60, `${mood}: that's not much of a tune`);
  assert(most < 160, `${mood}: ${most} notes at once`);
  peak = Math.max(peak, most);
  assert.equal(music.song, mood);
  // off it goes: everything rings out, everything's unplugged
  music.stop();
  run(ctx, 20);
  assert.equal(tick, null, `${mood}: the timer's still going`);
  assert.equal(music.voices, 0, `${mood}: ${music.voices} stuck notes`);
  assert.equal(ctx.sources.size, 0);
  assert.equal(music.fading.length, 0);
  desk ??= ctx.heard(); // (the desk itself: the same whatever was played on it)
  assert.equal(ctx.heard(), desk, `${mood}: left plugged in`);
}

for (const mood in SPARE) delete MOODS[`spare-${mood}`];

// ---------- 🚪 walking about ----------
{
  const ctx = new Ctx();
  let here = 'lobby';
  const music = new LobbyMusic(() => ctx, null, () => here);
  music.start();
  run(ctx, 15);
  const bar = music.deck.bar;
  assert(bar > 2);
  // a foot over the doorstep and back: the band doesn't blink
  const hall = music.deck;
  here = 'pong';
  run(ctx, 0.2);
  here = 'lobby';
  run(ctx, 1);
  assert.equal(music.deck, hall);
  // really in: over it goes, and it's all swept up after
  here = 'pong';
  run(ctx, 0.6);
  assert.equal(music.song, 'pong');
  assert.equal(music.fading.length, 1);
  // …and straight back out: the same deck comes up again, no second band
  here = 'lobby';
  run(ctx, 0.6);
  assert.equal(music.deck, hall, 'the hall came back on a second deck');
  here = 'pong';
  run(ctx, 6);
  assert.equal(music.fading.length, 0);
  // the hall picks up where it was, not from the top
  here = 'lobby';
  run(ctx, 0.6);
  assert.notEqual(music.deck, hall);
  assert(music.deck.bar >= bar && music.deck.bar % 4 === 0, 'back to the top of the tune');
  // round and round the rooms, quickly: nothing piles up
  for (let i = 0; i < 60; i++) {
    here = Object.keys(MOODS)[i % Object.keys(MOODS).length];
    run(ctx, 0.5 + (i % 3) * 0.4);
  }
  here = 'lobby';
  run(ctx, 25);
  assert.equal(music.fading.length, 0);
  assert(ctx.heard() < 500, `${ctx.heard()} nodes after a walk round the casino`);

  // 🍾 a booked tune: in the hall and the lounge, not in the rooms; its bar lines keep time
  music.book('slots');
  run(ctx, 3);
  assert.equal(music.song, 'slots');
  const spb = 60 / tempoOf('slots');
  const a = music.nextBar;
  run(ctx, 9);
  const beats = (music.nextBar - a) / spb;
  assert(Math.abs(beats - Math.round(beats)) < 1e-6 && Math.round(beats) % 4 === 0, 'the bottle girls are off the beat');
  here = 'rodeo';
  run(ctx, 1);
  assert.equal(music.song, 'rodeo');
  here = 'vip';
  run(ctx, 1);
  assert.equal(music.song, 'slots');
  music.book(null);
  run(ctx, 1);
  assert.equal(music.song, 'vip');

  // 👂 a taste of a tune on the slip: at once, a few seconds, and the lounge comes back by itself
  for (const s of SETLIST) {
    music.taste(s.id, s.from);
    assert.equal(music.song, s.id);
    assert(music.deck.next - ctx.currentTime < 0.2, 'a taste that keeps you waiting');
    run(ctx, 0.7); // (and on to the next, before that one's done)
  }
  run(ctx, 12);
  assert.equal(music.song, 'vip');
  music.taste('rocket');
  run(ctx, 1);
  music.taste(null);
  run(ctx, 0.6);
  assert.equal(music.song, 'vip', 'a taste that outstays its welcome');
  // popped in the middle of a taste: it just carries on
  music.taste('rocket');
  music.book('rocket');
  run(ctx, 14);
  assert.equal(music.song, 'rocket');
  // 💿 your own song: not a note out of the band in the hall, and the rooms still have theirs
  music.guest = true;
  run(ctx, 8);
  const still = ctx.started;
  run(ctx, 10);
  assert.equal(ctx.started, still, 'the band plays over your song');
  assert(music.inHall);
  here = 'pong';
  run(ctx, 1);
  assert.equal(music.song, 'pong');
  assert(!music.inHall);
  here = 'vip';
  music.guest = false;
  music.book(null);
  run(ctx, 1);
  assert.equal(music.song, 'vip', 'the lounge never got its music back');
  run(ctx, 6);

  // 🥶 five seconds of freeze: the missed beats are gone (none late: Source.start says so), and on it goes
  const n = ctx.started;
  ctx.go(5);
  tick();
  assert(ctx.started - n < 120, 'a pile-up after a freeze');
  run(ctx, 5);
  // a tab in the background: a tick a second is enough to keep going
  const m = ctx.started;
  run(ctx, 20, 1);
  assert(ctx.started - m > 20, 'it runs dry in the background');
  assert(music.deck.next > ctx.currentTime);

  // the switch in 📱 Settings, on and off and on
  music.stop();
  music.start();
  music.stop();
  run(ctx, 0.3);
  music.start();
  run(ctx, 3);
  assert(music.playing && tick && music.fading.length === 0);
  music.duck(0, 4);
  music.duck(1, 0);
  music.stop();
  run(ctx, 20);
  assert.equal(music.voices, 0);
  assert.equal(ctx.sources.size, 0);
  assert.equal(ctx.heard(), desk, 'something was left plugged in');
}
assert(HALL_MOODS.has('lobby'));
console.log(`🎺 ${Object.keys(TUNES).length} tunes, ${Object.keys(MOODS).length} moods, at most ${peak} notes on the desk at once. In tune, in time, and nothing left ringing.`);
