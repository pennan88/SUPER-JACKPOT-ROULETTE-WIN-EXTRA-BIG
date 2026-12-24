// 🎽 Cut the tank tops out of the tees: node scripts/cut-tank.mjs
// A tank's a tee with the sleeves and the collar off, its edge sewn down on the skin. Finding the skin
// under every stitch of that edge is slow (it was a 100 ms freeze when the first one walked in), so it's
// done here, once, and goes on the end of assets/people/people.bin just as it comes out. Do it again
// whenever the tee, the skin or cutout() in js/body3d.js changes (check-people.mjs says if you forgot).
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import './cardboard.mjs';

const TANK = ['vest', 'vestrib'];
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
/** Every bit of both tanks, near and far: [whose, which bit, lod, cut just now, as it's packed]. */
export function cutTank(people) {
  const LIB = open(people);
  return ['m', 'f'].flatMap((s) => TANK.flatMap((name) => [0, 1].map((lod) => [s, name, lod, vest(people, LIB[s], name, lod), LIB[s].meta.parts[name] && people.part(LIB[s], name, lod)])));
}

const dir = new URL('../assets/people/', import.meta.url);
const read = () => [JSON.parse(readFileSync(new URL('people.json', dir))), readFileSync(new URL('people.bin', dir))];
function open(people) {
  const [meta, bin] = read();
  return people.open(meta, bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.length), { m: [], f: [] });
}

/** Its straps go right over the shoulders, and its edge is sewn down on the skin, with a rib of its own. */
function vest({ part, scissors, cutout, iron, mix, smooth }, B, name, lod) {
  const { armhole, neck, inside } = cutout(B);
  const RIB = 0.024;
  const p = scissors(part(B, 'tee', lod), name === 'vest' ? [(x, y) => armhole(x, y) - RIB, (...v) => neck(...v) - RIB] : [armhole, neck, (...v) => RIB - inside(...v)], true);
  const skin = ['bust', 'shoulders', 'head'].map((n) => part(B, n, lod));
  const J = p.J.slice(), W = p.W.slice();
  for (let i = 0; i < p.n; i++) {
    const v = p.P.subarray(i * 3, i * 3 + 3);
    const k = smooth(0.1, 0.03, inside(...v));
    if (!k) continue;
    const s = nearest(skin, v);
    for (let c = 0; c < 3; c++) v[c] += (s.at[c] + s.n[c] * 0.012 - v[c]) * k;
    // (it goes where the skin goes)
    mix(J, W, i, [[p.J, p.W, i, 1 - k], ...s.of.map(([q, o, w]) => [q.J, q.W, o, w * k])]);
  }
  iron(p.P, p.N, p.I, p.n);
  return { ...p, name, J, W };
}
/** The spot on (parts) nearest to v: { at, n: which way it faces, of: [[part, vertex, how much]] }. */
function nearest(parts, v) {
  const [vx, vy, vz] = v;
  let best = 1e9, q = null, a = 0, b = 0, c = 0, x = 0, y = 0;
  for (const s of parts) {
    const { P, I } = s;
    for (let t = 0; t < I.length; t += 3) {
      const i = I[t] * 3, j = I[t + 1] * 3, k = I[t + 2] * 3;
      const gx = vx - P[i], gy = vy - P[i + 1], gz = vz - P[i + 2];
      if (gx * gx + gy * gy + gz * gz > 0.12) continue;
      const ex = P[j] - P[i], ey = P[j + 1] - P[i + 1], ez = P[j + 2] - P[i + 2], fx = P[k] - P[i], fy = P[k + 1] - P[i + 1], fz = P[k + 2] - P[i + 2];
      const ee = ex * ex + ey * ey + ez * ez, ff = fx * fx + fy * fy + fz * fz, ef = ex * fx + ey * fy + ez * fz;
      const eg = ex * gx + ey * gy + ez * gz, fg = fx * gx + fy * gy + fz * gz, d = ee * ff - ef * ef;
      if (d < 1e-12) continue;
      // (straight down onto it, or else the nearest spot on one of its edges)
      const u = (eg * ff - fg * ef) / d, w = (fg * ee - eg * ef) / d, on = u >= 0 && w >= 0 && u + w <= 1;
      for (let n = on ? 3 : 0; n < (on ? 4 : 3); n++) {
        const m = n === 2 ? clamp((fg - eg + ee - ef) / (ee + ff - 2 * ef), 0, 1) : 0;
        const p = n === 3 ? u : n === 0 ? clamp(eg / ee, 0, 1) : n === 1 ? 0 : 1 - m, r = n === 3 ? w : n === 0 ? 0 : n === 1 ? clamp(fg / ff, 0, 1) : m;
        const far = (ex * p + fx * r - gx) ** 2 + (ey * p + fy * r - gy) ** 2 + (ez * p + fz * r - gz) ** 2;
        if (far < best) (best = far), (q = s), (a = i), (b = j), (c = k), (x = p), (y = r);
      }
    }
  }
  const mean = (A) => [0, 1, 2].map((k) => A[a + k] * (1 - x - y) + A[b + k] * x + A[c + k] * y), n = mean(q.N), l = Math.hypot(...n) || 1;
  return { at: mean(q.P), n: n.map((s) => s / l), of: [[q, a / 3, 1 - x - y], [q, b / 3, x], [q, c / 3, y]] };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const people = await import('../js/body3d.js');
  const [meta, bin] = read();
  const end = (meta.tank ??= Math.ceil(bin.length / 4) * 4); // (where the last lot starts: these go over it)
  const out = [Buffer.concat([bin.subarray(0, end)], end)];
  let at = end;
  const pack = (a, base) => {
    const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength), room = Math.ceil(b.length / 4) * 4;
    out.push(Buffer.concat([b], room));
    at += room;
    return [at - room - base, a.length];
  };
  for (const [s, name, lod, p] of cutTank(people)) {
    if (p.X || p.join) throw new Error('a tee has soles?'); // (nothing to keep them in)
    const { base, parts } = meta[s];
    (parts[name] = lod ? parts[name] : [])[lod] = { slot: p.slot, n: p.n, sewn: true, p: pack(p.P, base), nrm: pack(p.N, base), uv: pack(p.UV, base), j: pack(p.J, base), w: pack(p.W, base), i: pack(p.I, base) };
  }
  writeFileSync(new URL('people.bin', dir), Buffer.concat(out));
  writeFileSync(new URL('people.json', dir), JSON.stringify(meta));
  console.log(`🎽 two tank tops, ${Math.round((at - end) / 1024)} KB, on the end of people.bin (${at} bytes in all)`);
}
