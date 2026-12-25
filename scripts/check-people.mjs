// Self-check for 🧍 the people (body3d.js): node scripts/check-people.mjs
// They're let in on the last line of the module, while everything that builds one waits. Once upon a
// time that line was further up, before half the file existed: it crashed in every browser, quietly,
// and the casino was full of chunky ones. So: a browser made of cardboard (just enough of one), the
// real files, and are they in? Then: every bit of them unpacks, and nobody's got a hole in them.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { files } from './cardboard.mjs';
import { cutTank } from './cut-tank.mjs';

const warned = [];
console.warn = (...a) => warned.push(a.join(' '));

// ---------- in they come ----------
const wait = globalThis.setTimeout;
globalThis.setTimeout = (fn, ms, ...a) => {
  const t = wait(fn, ms, ...a);
  if (ms > 5000) t.unref(); // (the loading curtain's patience: nobody waits for it once they're in)
  return t;
};
const people = await import('../js/body3d.js');
assert.deepEqual(warned, [], 'they came in without a word');
assert.equal(people.ready(), true, 'the real people are in');
let bits = 1;
while (people.unpack()) bits++;
assert.ok(bits > 100, 'every bit of them unpacks');

// too late: it's the chunky ones for this visit, even once the files do turn up
files.slow = 60;
globalThis.setTimeout = (fn, ms) => wait(fn, ms > 5000 ? 5 : ms);
const late = await import('../js/body3d.js?late');
globalThis.setTimeout = wait;
assert.equal(late.ready(), false, 'too slow: the chunky ones');
assert.equal(warned.length, 1, '…and it says so');
await new Promise((ok) => wait(ok, 200));
assert.equal(late.ready(), false, 'and nobody changes bodies halfway through the night');

// ---------- 🎽 the tank top still fits ----------
// (it's cut out of the tee ahead of time: change either, and it's node scripts/cut-tank.mjs again)
for (const [s, name, lod, fresh, packed] of cutTank(people))
  for (const k of ['slot', 'n', 'P', 'N', 'UV', 'J', 'W', 'I', 'X', 'join']) assert.deepEqual(packed?.[k], fresh[k], `${s} ${name} ${lod}: ${k} (node scripts/cut-tank.mjs cuts it again)`);

// ---------- skin's all one piece ----------
// (an edge with a triangle on only one side of it is a hole, unless it's where a body goes in a shoe)
const dir = new URL('../assets/people/', import.meta.url);
const meta = JSON.parse(readFileSync(new URL('people.json', dir)));
const bin = readFileSync(new URL('people.bin', dir));
const at = bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.length);
for (const s of ['m', 'f'])
  for (const lod of [0, 1]) {
    const edges = new Map();
    for (const name of ['head', 'bust', 'shoulders', 'forearms', 'hands']) {
      const p = meta[s].parts[name][lod];
      const P = new Int16Array(at, meta[s].base + p.p[0], p.p[1]), I = new Uint16Array(at, meta[s].base + p.i[0], p.i[1]);
      const key = (v) => `${P[v * 3]},${P[v * 3 + 1]},${P[v * 3 + 2]}`;
      for (let t = 0; t < I.length; t++) {
        const a = key(I[t]), b = key(I[t % 3 === 2 ? t - 2 : t + 1]);
        if (a === b) continue;
        const k = a < b ? `${a}|${b}` : `${b}|${a}`;
        edges.set(k, (edges.get(k) || 0) + 1);
      }
    }
    // (from the chest up: below that it's always clothes)
    const chest = meta[s].bones.spine_03[1] * 10000;
    const holes = [...edges].filter(([k, n]) => n === 1 && k.split('|').every((v) => +v.split(',')[1] > chest)).map(([k]) => k);
    assert.deepEqual(holes, [], `${s === 'm' ? 'his' : 'her'} skin has a hole in it (${lod ? 'far' : 'near'})`);
  }

// ---------- 👀 and you, looking down at yourself ----------
// Every top, on both of you, thin and wide: stood up, and sat at the blackjack table with your hands out.
// From your own eyes there's never the back of a triangle, a way through to the floor, or a look down
// the inside of your clothes (a lapel or a pocket that's turned over a bit is all right: that's lined).
const { pose } = await import('../js/you3d.js');
const TOPS = ['tshirt', 'hawaiian', 'tux', 'goldsuit', 'sequin', 'bathrobe', 'hoodie', 'tracksuit', 'leather', 'tank'];
const kit = { covers: new Set(), ink: () => null, hat() {}, glasses() {}, neck() {}, back() {}, held() {}, phone() {} };
const VIEWS = {
  'stood up': [{}, -1.3, 0, 80],
  'sat down': [{ sit: 1 }, -1.15, 0, 80],
  'sat down, over your shoulder': [{ sit: 1 }, -1.35, 0.9, 60],
  'at your cuffs': [{ sit: 1 }, -1.12, 0, 34],
};
const Wd = 420, Hi = 320;
const complaints = [];
const only = process.argv[2]; // (node scripts/check-people.mjs f/leather: just that one)
let looks = 0;
for (const sex of ['m', 'f'])
  for (const top of TOPS)
    for (const build of ['slim', 'regular', 'big']) {
      if (only && !`${sex}/${top}/${build}`.startsWith(only)) continue;
      const look = { sex, top, build, skin: '#e0ac7e', shirt: '#2f6fd0', pants: '#33507a', shoes: '#ffffff', hair: 'short', hairColor: '#4a2f1b', face: 'happy' };
      const a = people.buildPerson(look, { own: true, arms: true }, kit);
      a.head.visible = false;
      a.person.rate = 0;
      for (const [view, [how, pitch, yaw, fov]] of Object.entries(VIEWS))
        for (const breath of how.sit ? [2] : [2, 4.5]) {
          a.person.off = breath;
          pose(a, breath, how);
          people.settle(a);
          const seen = peek(a, pitch, yaw, fov, top === 'bathrobe' ? 70 : 25); // (a robe's big lapels lie wide open)
          looks++;
          if (seen) complaints.push(`${sex}/${top}/${build}, ${view}: ${seen}`);
        }
    }
assert.deepEqual(complaints, [], 'looking down at yourself');

// ---------- 🖋️ ink on your own arm ----------
// (it's the colour of the arm under it, and lit like it, or it's a strip of paper somebody stuck on you)
for (const sex of ['m', 'f'])
  for (const [skin, gloves] of [['#ffdbac', false], ['#c68642', false], ['#5c3a1e', false], ['#5c3a1e', true]]) {
    const a = people.buildPerson({ sex, top: 'tank', build: 'regular', skin, shirt: '#2f6fd0', pants: '#33507a', shoes: '#ffffff', hair: 'short', hairColor: '#4a2f1b', face: 'happy', tattoo: 'tatmom' }, { own: true, arms: true, gloves }, { ...kit, ink: () => 1 });
    const G = a.mesh.geometry.attributes, of = (g, i) => g.array.subarray(i * 3, i * 3 + 3), arm = [], ink = [];
    for (let i = 0; i < G.position.count; i++)
      if (G.uv.array[i * 2] > 5) arm.push(i);
      else if (G.finish.array[i * 2] === 138) ink.push(i);
    assert.equal(ink.length, 63, 'one patch of it on the arm you see');
    for (const i of ink) {
      const p = of(G.position, i), far = (v) => Math.hypot(...of(G.position, v).map((x, k) => x - p[k])), v = arm.reduce((b, v) => (far(v) < far(b) ? v : b));
      of(G.color, v).forEach((c, k) => assert.ok(Math.abs(of(G.color, i)[k] / c - 1) < 0.06, `ink on ${skin}: ${[...of(G.color, i)]} on an arm that's ${[...of(G.color, v)]}`));
      assert.ok(of(G.normal, v).reduce((s, x, k) => s + x * of(G.normal, i)[k], 0) > 0.95, 'and it faces the way the arm does');
    }
  }

/** What's wrong with what you see from your own eyes, if anything. */
function peek(a, pitch, yaw, fov, lining) {
  // (is this way of looking right through you? Past your spine, that is, or a wrist, closer than you're thick)
  const { B } = a.person, joint = (s) => {
    const j = B.J[s], m = a.person.skel.boneMatrices.subarray(j * 16, j * 16 + 16), [x, y, z] = B.rest.subarray(j * 3, j * 3 + 3);
    return [0, 1, 2].map((c) => m[c] * x + m[4 + c] * y + m[8 + c] * z + m[12 + c] - [0, 2, 0.3][c]);
  };
  const bones = [['neck_01', 'spine_03', 0.1], ['spine_03', 'spine_01', 0.1], ['lowerarm_l', 'hand_l', 0.03], ['lowerarm_r', 'hand_r', 0.03]].map(([p, q, r]) => [joint(p), joint(q), r]);
  const through = ([dx, dy]) => bones.some(([p, q, thick]) => {
    const d = f.map((v, c) => (v + r[c] * dx + u[c] * dy) / Math.hypot(dx, dy, 1));
    for (let k = 0; k <= 1; k += 0.05) {
      const s = p.map((v, c) => v + (q[c] - v) * k), t = s[0] * d[0] + s[1] * d[1] + s[2] * d[2];
      if (t > 0 && Math.hypot(...s.map((v, c) => v - d[c] * t)) < thick) return true;
    }
    return false;
  });
  const { geometry: g } = a.mesh, G = g.attributes, M = a.person.skel.boneMatrices, n = G.position.count;
  // everything where the bones have put it, as seen from your eyes (you3d.js: over the front of your hips)
  const f = [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)], r = [-Math.cos(yaw), 0, Math.sin(yaw)];
  const u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
  const F = Hi / 2 / Math.tan((fov * Math.PI) / 360);
  const X = new Float32Array(n), Y = new Float32Array(n), Z = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const [x, y, z] = G.position.array.subarray(i * 3, i * 3 + 3), p = [0, -2, -0.3];
    for (let k = i * 4; k < i * 4 + 4; k++) {
      const w = G.skinWeight.array[k] / 255, b = G.skinIndex.array[k] * 16;
      if (w) for (let c = 0; c < 3; c++) p[c] += w * (M[b + c] * x + M[b + 4 + c] * y + M[b + 8 + c] * z + M[b + 12 + c]);
    }
    const at = (d) => p[0] * d[0] + p[1] * d[1] + p[2] * d[2];
    Z[i] = at(f);
    X[i] = Wd / 2 + (at(r) / Z[i]) * F;
    Y[i] = Hi / 2 - (at(u) / Z[i]) * F;
  }
  // the nearest thing each way you look: which triangle, and is it facing you?
  const I = g.index.array, { cuts } = a.person;
  const near = new Float32Array(Wd * Hi).fill(1e9), what = new Uint8Array(Wd * Hi); // (0: the floor, 1: you, 3: a lining, 4: a back)
  for (let t = cuts[7]; t < cuts[9]; t += 3) {
    const [A, B, C] = I.subarray(t, t + 3);
    if (Z[A] < 0.03 || Z[B] < 0.03 || Z[C] < 0.03) continue;
    const area = (X[B] - X[A]) * (Y[C] - Y[A]) - (X[C] - X[A]) * (Y[B] - Y[A]);
    if (!area) continue;
    const kind = area > 0 ? 4 : A >= a.person.inside ? 3 : 1;
    for (let y = Math.max(0, Math.ceil(Math.min(Y[A], Y[B], Y[C]))); y <= Math.min(Hi - 1, Math.max(Y[A], Y[B], Y[C])); y++)
      for (let x = Math.max(0, Math.ceil(Math.min(X[A], X[B], X[C]))); x <= Math.min(Wd - 1, Math.max(X[A], X[B], X[C])); x++) {
        const c = ((X[B] - X[A]) * (y - Y[A]) - (x - X[A]) * (Y[B] - Y[A])) / area, b = ((x - X[A]) * (Y[C] - Y[A]) - (X[C] - X[A]) * (y - Y[A])) / area;
        if (b < 0 || c < 0 || b + c > 1) continue;
        const z = 1 / ((1 - b - c) / Z[A] + b / Z[B] + c / Z[C]), i = y * Wd + x;
        // (a lining's the back of its own cloth: seen from that side, it's the lining you see)
        if (z < near[i] - 1e-5 || (z < near[i] + 1e-5 && kind < what[i])) (near[i] = z), (what[i] = kind);
      }
  }
  // in blobs: how big is each, and what's round it? (pixels, and for a lining, cm² of it)
  const done = new Uint8Array(Wd * Hi), worst = { 0: 0, 3: 0, 4: 0 };
  for (let s = 0; s < done.length; s++) {
    if (done[s] || !(what[s] in worst)) continue;
    const q = [s];
    done[s] = 1;
    let shut = true;
    for (const i of q) {
      const x = i % Wd, y = (i / Wd) | 0;
      if (!x || !y || x === Wd - 1 || y === Hi - 1) shut = false;
      for (const [k, ok] of [[i - 1, x > 0], [i + 1, x < Wd - 1], [i - Wd, y > 0], [i + Wd, y < Hi - 1]]) {
        if (!ok) continue;
        if (what[k] === what[s]) done[k] || (q.push(k), (done[k] = 1));
      }
    }
    const big = what[s] === 3 ? q.reduce((n, i) => n + ((near[i] / F) * 46) ** 2, 0) : q.length; // (one of their units is 46 cm)
    // (between your arms and your lap there's floor, and there should be: just not through you)
    const size = what[s] || !shut ? big : q.filter((i) => through([((i % Wd) - Wd / 2) / F, (Hi / 2 - ((i / Wd) | 0)) / F])).length;
    if (what[s] || shut) worst[what[s]] = Math.max(worst[what[s]], size);
  }
  return [worst[0] > 2 && `${worst[0]} px to the floor`, worst[4] > 2 && `${worst[4]} px of a back`, worst[3] > lining && `${worst[3].toFixed(1)} cm² of a lining`].filter(Boolean).join(', ');
}

console.log(`🧍 people: in on time, ${bits} bits unpacked, late ones turned away, no holes in anybody, nor in you (${looks} looks down).`);
