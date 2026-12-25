// 🎚️ The graphics dial (js/quality.js): down when the frames can't keep up, and then it stays put.
import { Dial, guessFor } from '../js/quality.js';

let bad = 0;
const ok = (what, yes, more = '') => {
  if (!yes) bad++;
  console.log(`${yes ? '✓' : '✗ FAILED'} ${what}${more ? ` (${more})` : ''}`);
};
// a computer: ms a frame at each level, on a screen of so many hertz (a frame waits for the screen's next one)
function play(at, hz, cost, secs, d = new Dial(at)) {
  const tick = 1000 / hz;
  for (let i = 0; i < 20; i++) d.beat(tick + (i % 3) * 0.02);
  const moves = [];
  let seed = 7;
  for (let t = 0; t < secs * 1000; ) {
    seed = (seed * 16807) % 2147483647;
    const hitch = seed % 97 === 0 ? 45 : 0;
    const ms = Math.ceil((cost[d.level] * (0.92 + (seed % 100) / 600) + hitch) / tick) * tick;
    const was = d.level;
    t += ms;
    if (d.frame(ms) !== was) moves.push([Math.round(t / 1000), d.level]);
  }
  return { level: d.level, moves };
}
const say = (r) => r.moves.map(([s, l]) => `${s}s → ${l}`).join(', ') || 'never moved';

let r = play(2, 144, [3, 3.5, 5], 1200);
ok('a quick computer on a quick screen never moves', r.level === 2 && !r.moves.length, say(r));
r = play(2, 60, [5, 8, 14], 1200);
ok('nor does one that keeps up with 60 Hz', r.level === 2 && !r.moves.length, say(r));
r = play(2, 144, [9, 11, 16], 1200);
ok('half as quick as its screen: one down within 15 s, and it stays there', r.level === 1 && r.moves.length === 1 && r.moves[0][0] <= 15, say(r));
r = play(2, 60, [20, 26, 40], 1200);
ok('slower still: all the way down within 20 s, and it stays there', r.level === 0 && r.moves.length === 2 && r.moves[1][0] <= 20, say(r));
r = play(2, 60, [6, 10, 24], 7200);
ok('one that can only just not: a try or two in two hours, no more', r.level === 1 && r.moves.length <= 7, say(r));
r = play(1, 144, [2, 3, 5], 1200);
ok('a good card taken for a weak one gets it all after a while', r.level === 2 && r.moves.length === 1 && r.moves[0][0] >= 170, say(r));
const d = new Dial(2);
for (let i = 0; i < 5000; i++) i % 40 ? d.frame(60) : d.pause();
ok('loading and walking in never count', d.level === 2);

const names = [
  ['ANGLE (NVIDIA, NVIDIA GeForce RTX 3080 (0x00002206) Direct3D11 vs_5_0 ps_5_0, D3D11)', 2],
  ['ANGLE (Intel, Intel(R) UHD Graphics 630 (0x00003E9B) Direct3D11 vs_5_0 ps_5_0, D3D11)', 1],
  ['ANGLE (Intel, Intel(R) Iris(R) Xe Graphics (0x0000A7A0) Direct3D11 vs_5_0 ps_5_0, D3D11)', 1],
  ['ANGLE (Intel, Intel(R) Arc(TM) A770 Graphics (0x000056A0) Direct3D11 vs_5_0 ps_5_0, D3D11)', 2],
  ['ANGLE (AMD, AMD Radeon(TM) Graphics (0x00001638) Direct3D11 vs_5_0 ps_5_0, D3D11)', 1],
  ['ANGLE (AMD, AMD Radeon 780M Graphics (0x000015BF) Direct3D11 vs_5_0 ps_5_0, D3D11)', 1],
  ['ANGLE (AMD, AMD Radeon RX 6800 XT (0x000073BF) Direct3D11 vs_5_0 ps_5_0, D3D11)', 2],
  ['ANGLE (Apple, ANGLE Metal Renderer: Apple M2, Unspecified Version)', 2],
  ['Apple GPU', 1], ['Adreno (TM) 740', 1], ['Mali-G78', 1],
  ['ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)', 0],
];
for (const [name, want] of names) ok(`${name.slice(0, 60)}: ${want}`, guessFor(name) === want, `${guessFor(name)}`);
ok('any phone: 1', guessFor('whatever', true) === 1);
console.log(bad ? `\n${bad} FAILED` : '\nall good');
process.exit(bad ? 1 : 0);
