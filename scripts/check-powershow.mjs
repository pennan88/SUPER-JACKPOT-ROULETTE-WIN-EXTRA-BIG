// Self-check for 🃏✨ the level-up show: node scripts/check-powershow.mjs
// Every card has its thing (a whole one: no holes in the numbers, nothing inside out, not too many
// corners), its move and its sound. The one you keep is all in the window however you're looking and
// whatever shape that is, with your fingers behind it. Every hand you could be dealt is on the table in four seconds, six
// with a jackpot. And the sound: the whole show's played into a pretend AudioContext that really adds
// it all up, so we know it's never silent when it shouldn't be, never clips, and it's in tune.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as hold from '../js/cardhold.js';
import { FINGERS, FIST_AT, THUMB, laid } from '../js/hand-rig.js';
import { CARDS } from '../js/powerups-math.js';
import { ACTS, DEEP, Kit, PROPS, TALL, WIDE, cardFace, cardFrame, makeProp, medalShard, openAt, propNames, write } from '../js/powerprops.js';
import { CEILING, OWN, Score, loudness, plan, record } from '../js/powersound.js';

// ---------- 🧸 the things ----------
const whole = (g, what, most) => {
  const n = g.position.length / 3;
  assert.ok(n > 3 && n <= most, `${what}: ${n} corners`);
  for (const k of ['position', 'normal', 'color', 'uv']) if (g[k]) assert.ok(g[k].every(Number.isFinite), `${what}: a hole in its ${k}`);
  assert.equal(g.index.length % 3, 0);
  assert.ok(g.index.every((i) => i < n), `${what}: a corner that isn't there`);
  for (let i = 0; i < n; i++) assert.ok(Math.abs(Math.hypot(g.normal[i * 3], g.normal[i * 3 + 1], g.normal[i * 3 + 2]) - 1) < 1e-3, `${what}: faces nowhere`);
  // a triangle faces the way its corners say it does
  let inside = 0;
  for (let t = 0; t < g.index.length; t += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => g.index[t + k] * 3), p = g.position, m = g.normal;
    const u = [0, 1, 2].map((k) => p[b + k] - p[a + k]), v = [0, 1, 2].map((k) => p[c + k] - p[a + k]);
    const f = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    if ([0, 1, 2].reduce((s, k) => s + f[k] * (m[a + k] + m[b + k] + m[c + k]), 0) < -0.1 * Math.hypot(...f)) inside++; // (a crumpled ember has a few slivers edge on: fine)
  }
  assert.equal(inside, 0, `${what}: ${inside} triangles inside out`);
};
for (const c of CARDS) {
  assert.ok(PROPS[c.prop], `${c.name} has a ${c.prop}`);
  assert.ok(OWN[c.prop], `…that makes a sound`);
  assert.ok(ACTS[PROPS[c.prop].act], `…and does something`);
}
assert.deepEqual([...propNames].sort(), CARDS.map((c) => c.prop).sort(), 'one each, and none left over');
for (const name of propNames) {
  const g = makeProp(name);
  whole(g, name, 13000);
  let wide = 0;
  for (let a = 0; a < 2; a++) {
    let lo = 9, hi = -9;
    for (let i = a; i < g.position.length; i += 3) (lo = Math.min(lo, g.position[i])), (hi = Math.max(hi, g.position[i]));
    wide = Math.max(wide, hi - lo);
    assert.ok(Math.abs(lo + hi) < 1e-4, `${name} is in the middle`);
  }
  assert.ok(wide > 0.45 && wide < 1.001, `${name} fits its hole (${wide.toFixed(2)})`);
  // its move starts from standing still, and never throws it out of the card
  const act = ACTS[PROPS[name].act];
  for (let t = 0; t < 8; t += 0.05) for (const k of [0, 0.5, 1]) {
    const o = { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, s: 1 };
    act(o, t, k);
    assert.ok(Object.values(o).every(Number.isFinite));
    assert.ok(Math.abs(o.x) < 0.3 && Math.abs(o.y) < 0.35 && Math.abs(o.z) < 0.4 && o.s > 0.7 && o.s < 1.3, `${name} stays put`);
    if (!k) assert.deepEqual([o.x, o.y, o.z].map((v) => v + 0), [0, 0, 0]);
  }
}
for (const shape of [TALL, WIDE]) {
  for (const r of ['bronze', 'silver', 'gold', 'jackpot']) whole(cardFrame(shape, r, 3), `a ${r} card`, 9000);
  const front = cardFace(shape, true);
  whole(front, 'the front', 40);
  whole(cardFace(shape, false), 'the back', 4);
  assert.ok(Math.abs(Math.min(...front.position) + shape.w / 2) < 0.2 && front.position.some((v, i) => i % 3 === 2 && Math.abs(v + DEEP) < 1e-6), "there's a hole in it");
}
// what's on the back is only there from behind (its metal's a hair see-through: that's how the shader knows). From
// the front there's nothing in the window but the hole, and none of the metal's in the way of the words
for (const shape of [TALL, WIDE]) for (const r of ['bronze', 'silver', 'gold', 'jackpot']) for (const n of [1, 2, 3]) {
  const { position: p, finish } = cardFrame(shape, r, n), [wx, wy, ww, wh] = shape.win;
  let back = 0;
  for (let i = 0; i < p.length / 3; i++) {
    const [x, y, z] = p.subarray(i * 3, i * 3 + 3);
    if (finish[i * 4 + 3] === 254) {
      back++;
      assert.ok(z < 0, "the star's on the back");
      continue;
    }
    assert.equal(finish[i * 4 + 3], 255, 'solid');
    assert.ok(Math.abs(x - wx) > ww / 2 - 0.0125 || Math.abs(y - wy) > wh / 2 - 0.0125, `${r}: something's across the picture (${x.toFixed(3)}, ${y.toFixed(3)})`);
    if (z < 0.0095) continue;
    for (const k of ['name', 'area', 'text', 'foot']) {
      const [ty, th, tw] = shape[k];
      assert.ok(Math.abs(x - shape.mid) > tw / 2 + 0.004 || Math.abs(y - ty) > th / 2, `${r}: metal over the ${k} (${x.toFixed(3)}, ${y.toFixed(3)})`);
    }
  }
  assert.ok(back > 300, "there's a star on the back");
}
for (const s of [TALL, WIDE]) {
  const rows = ['name', 'area', 'text', 'foot'].map((k) => s[k]);
  rows.forEach(([y, h], i) => assert.ok(!i || y + h / 2 < rows[i - 1][0] - rows[i - 1][1] / 2 + 1e-9, 'one line under the other'));
  assert.ok(s.rule < s.area[0] - s.area[1] / 2 && s.rule > s.text[0] + s.text[1] / 2, 'the rule goes between them');
}
// the hole's never so deep that you'd see its floor round the edge of the card, and all the way open from in front
for (const shape of [TALL, WIDE]) {
  const { w, h, win } = shape;
  let folded = 0;
  for (let yaw = -3.1; yaw < 3.14; yaw += 0.05) for (let pitch = -1.4; pitch < 1.45; pitch += 0.05) for (const far of [0.5, 0.9, 1.6]) {
    const [x, y, z] = [far * Math.sin(yaw) * Math.cos(pitch), far * Math.sin(pitch), far * Math.cos(yaw) * Math.cos(pitch)], open = openAt(shape, x, y, z), q = DEEP * open;
    assert.ok(open >= 0 && open <= 1);
    if (z <= 0) assert.equal(open, 0, 'nothing sticks out of its back');
    if (open < 1) folded++;
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
      const cx = win[0] + (sx * win[2]) / 2, cy = win[1] + (sy * win[3]) / 2, k = q / (z + q || 1);
      if (q) assert.ok(Math.abs(cx + (x - cx) * k) < w / 2 && Math.abs(cy + (y - cy) * k) < h / 2, `you can see round the card (${yaw.toFixed(2)}, ${pitch.toFixed(2)})`);
    }
  }
  assert.ok(folded > 100 && openAt(shape, 0, 0, 0.9) === 1);
}
assert.equal(openAt(TALL, 0.4, 0.1, 0.9), 1, 'the ones at the sides are wide open where they hang');
assert.equal(openAt(WIDE, 0, 0.37, 0.83), 1, '…and so are the ones over each other');
whole(medalShard(), 'a third of the medal', 4000);
for (const l of [1, 12, 98, 7654]) {
  const k = new Kit();
  write(k, `LEVEL ${l}`, { h: 0.1, thick: 0.19, deep: 1.5 });
  whole(k.weld(), `level ${l}`, 9000);
}

// ---------- 🖐️ the one you keep, in your hand ----------
const rad = Math.PI / 180;
const turned = ([x, y, z], a) => [x, y * Math.cos(a) - z * Math.sin(a), y * Math.sin(a) + z * Math.cos(a)]; // (looking up by a)
// (how wide you see: out in the hall (you3d.js), and sat at a game (kitchen3d.js))
const hall = (a) => (a < 1.3 ? Math.min(100, (2 * Math.atan(Math.tan(35 * rad) * 1.3 / a)) / rad) : 70), room = (f) => (a) => (a < 1.25 ? Math.min(78, (f * 1.25) / a) : f);
const WINDOWS = [[1366, 768], [1920, 1080], [1116, 794], [390, 844]];
let edge = 0;
for (const [W, H] of WINDOWS) for (const fov of [hall, ...[55, 58, 60, 62, 71, 75, 80].map(room)]) {
  const a = W / H, tall = Math.tan((fov(a) * rad) / 2), wide = tall * a, card = a > 0.85 ? TALL : WIDE;
  const q = hold.showAt(wide, tall, card);
  for (const pitch of [0, -0.12, -0.62, -1.0]) {
    // where hands3d.js puts it in the hall (eyes: true, it's turned with the camera), and where the camera sees that
    const there = { at: turned(q.at, pitch), point: turned(q.point, pitch), palm: turned(q.palm, pitch) };
    for (const x of [-0.5, 0.5]) for (const y of [-0.5, 0.5]) {
      const [sx, sy, sz] = turned(hold.spotOn(there, [x * card.w, y * card.h]), -pitch), at = [sx / -sz / wide, sy / -sz / tall];
      assert.ok(sz < -0.3 && at.every((v) => Math.abs(v) < 0.97), `${W}x${H}, looking ${pitch}: a corner of your card's out of the window (${at.map((v) => v.toFixed(2))})`);
      edge = Math.max(edge, ...at.map(Math.abs));
    }
  }
}
// your fingers (a hand's -x is what its palm looks at, hold.HELD_AT): each joint, as thick as it is there, is
// behind the bottom of the hole the picture's in, so none of them's in it. The thumb's behind the card
const people = JSON.parse(readFileSync(new URL('../assets/people/people.json', import.meta.url)));
let gap = 9;
for (const [who, s] of [['m', 1.03], ['f', 0.9]]) {
  const m = people[who], head = m.bones.Head[1], unit = 3.53 / (head + (m.eye[1] - head) * 1.14 + 0.014), mm = (s * unit) / 1000; // (body3d.js armsOf(): a millimetre of this hand)
  for (const pose of [hold.CATCH, hold.showAt(1, 0.6, TALL), hold.AWAY]) for (const curl of [0, 0.02]) {
    const bones = laid(pose.fingers.map((v) => v + curl)); // (…and a hair short of open: it eases in)
    for (let f = 0; f < 5; f++) for (let k = 1; k < 4; k++) {
      const p = k < 3 ? bones[7 + f * 6 + k * 2].at : bones.tips[f], r = (f < 4 ? FINGERS[f] : THUMB).r[k];
      const x = (p[2] - FIST_AT[2] - r) * mm, back = f < 4 ? hold.HELD_AT[0] + DEEP * hold.GRIP : hold.HELD_AT[0];
      assert.ok(x > back, `${who}: ${['a finger', 'a finger', 'a finger', 'a finger', 'the thumb'][f]}'s through the card (${x.toFixed(3)}, and it's at ${back.toFixed(3)})`);
      gap = Math.min(gap, x - back);
    }
  }
}
// and a card that's done its job says so where you can read it: in the window, over the console, not over its neighbour
for (const [W, H] of WINDOWS) for (const fov of [hall, ...[55, 58, 60, 62, 71, 75, 80].map(room)]) {
  const a = W / H, tall = Math.tan((fov(a) * rad) / 2) * 1.3, wide = tall * a;
  for (const two of [0, 1]) {
    const s = [0, 1].slice(0, two + 1).map((i) => hold.slotAt(i, wide, tall, two));
    for (const { x, y, k } of s) assert.ok((y - hold.SAYS.down * k) / tall > -0.34 && (y + hold.SAYS.up * k) / tall < 1 && (x - hold.SAYS.left * k) / wide > -1, `${W}x${H}: you can't read that`);
    if (two) assert.ok(s[1].y - hold.SAYS.down * s[1].k >= s[0].y + hold.SAYS.up * s[0].k - 1e-9, 'one over the other');
  }
}

// ---------- 🎬 the running order ----------
const RARE = ['bronze', 'silver', 'gold', 'jackpot'];
const hands = [];
for (let a = 0; a < 4; a++) for (let b = a; b < 4; b++) for (let c = b; c < 4; c++) hands.push([RARE[a], RARE[b], RARE[c]]);
for (const h of [...hands, ['gold', 'jackpot'], ['bronze'], ['jackpot']]) {
  const p = plan(h);
  assert.ok(p.ready <= (h.includes('jackpot') ? 6 : 4), `${h}: ${p.ready.toFixed(2)} s`);
  h.forEach((_, i) => {
    assert.ok(p.deal[i] + 0.5 < p.flip[i], 'here before it goes over');
    assert.ok(p.flip[i] < p.ready && (!i || p.flip[i] > p.flip[i - 1]), 'one at a time, the rarest last');
  });
  assert.equal(p.beats.length, h.includes('jackpot') ? 3 : 0);
  if (p.hush) assert.ok(p.hush.t > p.beats[2] && Math.abs(p.hush.t + p.hush.secs - p.flip.at(-1)) < 0.01, 'silence, and then it');
  assert.ok(p.cues.every((c, i) => !i || c.t >= p.cues[i - 1].t));
  assert.ok(plan(h, { calm: true }).ready < 3 && plan(h, { again: true }).ready < 1);
}
assert.deepEqual([plan(['gold', 'gold', 'gold']).deal[0], plan(['gold', 'gold', 'gold']).flip[0]], [0.65, 1.7]);

// ---------- 🔊 a pretend AudioContext that really plays (a mono one, at 16 kHz) ----------
const RATE = 16000, BLOCK = 64;
const num = (...v) => v.forEach((x) => assert.ok(Number.isFinite(x), `not a number: ${x}`));
class Param {
  constructor(v) { this.v = v; this.ev = []; this.ins = []; this.at = 0; }
  get value() { return this.v; }
  set value(v) { num(v); this.v = v; }
  put(e) {
    num(e.t);
    assert.ok(!this.ev.some((x) => x.k === 'curve' && e.t > x.t && e.t < x.t + x.d), 'over the top of a curve: Chrome says no');
    this.ev.push(e);
    this.ev.sort((a, b) => a.t - b.t);
  }
  setValueAtTime(v, t) { num(v); this.put({ k: 'set', v, t }); }
  linearRampToValueAtTime(v, t) { num(v); this.put({ k: 'lin', v, t }); }
  exponentialRampToValueAtTime(v, t) { assert.ok(v > 0, 'exponentially to nothing'); this.put({ k: 'exp', v, t }); }
  setTargetAtTime(v, t, tau) { num(v, tau); assert.ok(tau > 0); this.put({ k: 'to', v, t, tau }); }
  setValueCurveAtTime(c, t, d) { assert.ok(d > 0 && c.length > 1 && c.every(Number.isFinite)); this.put({ k: 'curve', c, t, d }); }
  cancelScheduledValues(t) { this.ev = this.ev.filter((e) => e.t < t); }
  /** its value at t (asked in order) */
  get(t) {
    const E = this.ev;
    while (this.at < E.length && E[this.at].t <= t) {
      const e = E[this.at++];
      const now = this.from ? this.calc(e.t) : this.v;
      this.from = { e, v: e.k === 'to' ? now : e.k === 'curve' ? e.c[0] : e.v };
    }
    let v = this.calc(t);
    for (const n of this.ins) v += n.out[0];
    return v;
  }
  calc(t) {
    const { from, ev, at } = this;
    let v = this.v;
    if (from) {
      const { e } = from;
      if (e.k === 'to') v = e.v + (from.v - e.v) * Math.exp(-(t - e.t) / e.tau);
      else if (e.k === 'curve') {
        const x = Math.min(1, (t - e.t) / e.d) * (e.c.length - 1), i = Math.min(e.c.length - 2, Math.floor(x));
        v = e.c[i] + (e.c[i + 1] - e.c[i]) * (x - i);
      } else v = from.v;
    }
    const next = ev[at];
    if (from && next && (next.k === 'lin' || next.k === 'exp') && t < next.t) {
      const k = Math.max(0, (t - from.e.t) / (next.t - from.e.t));
      v = next.k === 'lin' ? from.v + (next.v - from.v) * k : from.v * (next.v / from.v) ** k;
    }
    return v;
  }
}
class Node {
  constructor(ctx, params = {}) {
    this.ctx = ctx;
    this.ins = [];
    this.out = new Float32Array(BLOCK);
    for (const k in params) this[k] = new Param(params[k]);
    ctx.nodes.push(this);
  }
  connect(to) {
    assert.ok(to instanceof Node || to instanceof Param, 'plugged into nothing');
    to.ins.push(this);
    this.used = true;
    return to;
  }
  disconnect() {}
  sum() {
    const o = this.out.fill(0);
    for (const n of this.ins) if (n.live) for (let i = 0; i < BLOCK; i++) o[i] += n.out[i];
    return (this.live = this.ins.some((n) => n.live));
  }
}
const KIND = {
  gain: (n, t) => { if (!n.sum()) return; const a = n.gain.get(t), b = n.gain.get(t + BLOCK / RATE); for (let i = 0; i < BLOCK; i++) n.out[i] *= a + ((b - a) * i) / BLOCK; },
  pan: (n) => n.sum(), // (mono)
  shaper: (n) => { n.sum(); n.live = true; const c = n.curve; for (let i = 0; i < BLOCK; i++) { const x = ((Math.max(-1, Math.min(1, n.out[i])) + 1) / 2) * (c.length - 1), k = Math.min(c.length - 2, Math.floor(x)); n.out[i] = c[k] + (c[k + 1] - c[k]) * (x - k); } },
  filter(n, t) {
    n.sum();
    const w = (2 * Math.PI * Math.min(RATE * 0.49, Math.max(10, n.frequency.get(t)))) / RATE, q = n.type === 'bandpass' ? Math.max(1e-3, n.Q.get(t)) : 10 ** (n.Q.get(t) / 20), al = Math.sin(w) / (2 * q), c = Math.cos(w);
    const b = n.type === 'lowpass' ? [(1 - c) / 2, 1 - c, (1 - c) / 2] : n.type === 'highpass' ? [(1 + c) / 2, -1 - c, (1 + c) / 2] : [al, 0, -al], a0 = 1 + al, a1 = -2 * c, a2 = 1 - al;
    const z = (n.z ??= [0, 0, 0, 0]);
    for (let i = 0; i < BLOCK; i++) { const x = n.out[i], y = (b[0] * x + b[1] * z[0] + b[2] * z[1] - a1 * z[2] - a2 * z[3]) / a0; z[1] = z[0]; z[0] = x; z[3] = z[2]; z[2] = y; n.out[i] = y; }
  },
  // (a reverb: near enough, four combs that ring as long as the hall does, scaled like the real one)
  hall(n) {
    n.sum();
    n.live = true;
    const d = (n.lines ??= [0.0297, 0.0371, 0.0411, 0.0437].map((s) => ({ b: new Float32Array(Math.round(s * RATE)), i: 0 })));
    for (let i = 0; i < BLOCK; i++) { const x = n.out[i]; let y = 0; for (const l of d) { const o = l.b[l.i]; l.b[l.i] = x * 0.5 + o * 0.8; l.i = (l.i + 1) % l.b.length; y += o; } n.out[i] = y * 0.35; }
  },
  osc(n, t) {
    if (!(n.live = t + BLOCK / RATE > n.from && t < n.to)) return;
    const f = n.frequency.get(t) * 2 ** (n.detune.get(t) / 1200);
    for (let i = 0; i < BLOCK; i++) {
      const on = t + i / RATE >= n.from && t + i / RATE < n.to;
      n.ph = ((n.ph ?? 0) + (on ? f / RATE : 0)) % 1;
      n.out[i] = !on ? 0 : n.type === 'square' ? (n.ph < 0.5 ? 1 : -1) : n.type === 'sawtooth' ? 2 * n.ph - 1 : n.type === 'triangle' ? 1 - 4 * Math.abs(n.ph - 0.5) : Math.sin(2 * Math.PI * n.ph);
    }
  },
  buffer(n, t) {
    if (!(n.live = t + BLOCK / RATE > n.from && t < n.to)) return;
    const d = n.buffer.getChannelData(0);
    n.i ??= Math.floor(n.off * RATE);
    for (let i = 0; i < BLOCK; i++) n.out[i] = d[n.i++ % d.length];
  },
};
class Source extends Node {
  start(t, off = 0) { num(t, off); assert.ok(t >= this.ctx.currentTime); this.from = t; this.off = off; }
  stop(t) { num(t); assert.ok(t > this.from, 'stops before it starts'); this.to = t; }
}
class Ctx {
  constructor() { Object.assign(this, { nodes: [], currentTime: 0, sampleRate: RATE }); this.destination = this.mk('pan'); }
  mk(kind, params, C = Node) { const n = new C(this, params); n.kind = kind; return n; }
  createGain() { return this.mk('gain', { gain: 1 }); }
  createStereoPanner() { return this.mk('pan', { pan: 0 }); }
  createWaveShaper() { return this.mk('shaper'); }
  createConvolver() { return this.mk('hall'); }
  createBiquadFilter() { return Object.assign(this.mk('filter', { frequency: 350, Q: 1 }), { type: 'lowpass' }); }
  createOscillator() { return Object.assign(this.mk('osc', { frequency: 440, detune: 0 }, Source), { type: 'sine' }); }
  createBufferSource() { return this.mk('buffer', {}, Source); }
  createBuffer(ch, len) { const d = Array.from({ length: ch }, () => new Float32Array(len)); return { getChannelData: (i) => d[i] }; }
  /** Play it all, in order (whatever a thing's plugged into comes after it). */
  play(secs) {
    const order = [], seen = new Set();
    const visit = (n) => { if (seen.has(n)) return; seen.add(n); for (const p of Object.values(n)) if (p instanceof Param) p.ins.forEach(visit); n.ins.forEach(visit); order.push(n); };
    visit(this.destination);
    for (const n of this.nodes) if (n instanceof Source) assert.ok(n.from != null && n.to != null && n.used, 'a note nobody stops, or hears');
    assert.equal(order.length, this.nodes.length, 'everything ends up in the speakers');
    const tape = new Float32Array(Math.ceil((secs * RATE) / BLOCK) * BLOCK);
    for (let i = 0; i < tape.length; i += BLOCK) {
      for (const n of order) KIND[n.kind](n, i / RATE);
      tape.set(this.destination.out, i);
    }
    return tape;
  }
}
const noiseIn = (ctx) => {
  const b = ctx.createBuffer(1, RATE * 2), d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return b;
};

const props = { bronze: 'beer', silver: 'magnet', gold: 'goldgun', jackpot: 'crown' };
let top = 0;
for (const [h, key, calm] of [
  [['bronze', 'bronze', 'silver'], { pc: 0, minor: false }],
  [['silver', 'gold', 'gold'], { pc: 7, minor: true }],
  [['silver', 'gold', 'jackpot'], { pc: 9, minor: true }],
  [['gold', 'jackpot', 'jackpot'], { pc: 4, minor: false }],
  [['bronze', 'gold', 'jackpot'], { pc: 2, minor: true }, true],
]) {
  const ctx = new Ctx();
  const info = record({ ctx, noise: noiseIn(ctx), key, calm, cards: h.map((r) => ({ rarity: r, prop: props[r] })) });
  const { peak, rms } = loudness([ctx.play(info.secs)], RATE);
  const { hush } = info.plan;
  assert.ok(peak <= CEILING + 1e-3, `${h}: peaks at ${peak}`);
  assert.ok(peak > 0.2, `${h}: you'd hardly hear it (${peak})`);
  rms.forEach((v, i) => {
    const t = i / 10;
    if (t < 0.1 || t > info.pick + 1.9 || (hush && t > hush.t - 0.05 && t < hush.t + hush.secs + 0.05)) return;
    assert.ok(v > 0.002, `${h}: nothing to hear at ${t} s (${v.toFixed(5)})`);
  });
  if (hush) {
    const quiet = rms[Math.ceil(hush.t * 10 + 0.4)], after = Math.max(...rms.slice(Math.round(info.plan.flip.at(-1) * 10), Math.round(info.plan.flip.at(-1) * 10) + 6));
    assert.ok(after > 0.12 && after > 8 * Math.min(quiet, rms[Math.floor(hush.t * 10 + 0.8)]), `${h}: a silence (${quiet.toFixed(4)}), then a bang (${after.toFixed(3)})`);
  }
  top = Math.max(top, peak);
}
// every card's own sound, on its own: there, and not deafening
for (const name of propNames) {
  const ctx = new Ctx(), s = new Score({ ctx, out: ctx.destination, noise: noiseIn(ctx) });
  s.room();
  s.own(0.05, name);
  const { peak } = loudness([ctx.play(1.6)], RATE);
  assert.ok(peak > 0.04 && peak <= CEILING, `${name} sounds like something (${peak.toFixed(3)})`);
}
// in the band's key: a chord's a chord whatever they're playing
for (let pc = 0; pc < 12; pc++) for (const minor of [true, false]) {
  const ctx = new Ctx(), s = new Score({ ctx, out: ctx.destination, noise: null });
  s.setKey({ pc, minor });
  const midi = (f) => Math.round(69 + 12 * Math.log2(f / 440));
  assert.equal(((midi(s.up(0)) % 12) + 12) % 12, pc);
  assert.ok(midi(s.up(0)) >= 55 && midi(s.up(0)) <= 66, 'round about middle C');
  assert.deepEqual([1, 2, 3, -1].map((k) => midi(s.up(k)) - midi(s.up(0))), [minor ? 3 : 4, 7, 12, -5]);
}
console.log(`🃏✨ ${propNames.length} things, ${hands.length + 3} hands on time, and a show that peaks at ${top.toFixed(2)}. Yours fills ${Math.round(edge * 100)}% of the window at most, and your fingers are ${(gap * 100).toFixed(1)} hundredths behind it. Curtain up.`);
