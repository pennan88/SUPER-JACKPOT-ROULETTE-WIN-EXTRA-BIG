// 🎨 The glow behind the phone's pages, and the gold button in its Style and Goat apps, as ready-made pictures:
//   node scripts/make-phone-paint.mjs   (writes each into style.css, after its name: /* ph-page */, /* ph-gold */ and so on, see `made`)
//
// Why not just CSS gradients? The first time a browser ever paints one, it makes a paint shader for it on
// the GPU, and nothing on the screen moves till it's done: 130-160 ms each, right after your first tap.
// A plain square picture needs nothing new. That's also why the button's rounded corners and its edge are
// in the picture, and why they're in the stylesheet itself: nothing to fetch, so never a frame without them.
import { deflateSync } from 'node:zlib';
import { readFileSync, writeFileSync } from 'node:fs';

const CSS = new URL('../style.css', import.meta.url);
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * Math.min(1, Math.max(0, t)));

const crcOf = (buf) => {
  let c = ~0;
  for (const b of buf) {
    c ^= b;
    for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1;
  }
  return ~c >>> 0;
};
function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type, 'latin1'), data]);
  const out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE(crcOf(body), body.length + 4);
  return out;
}
/** at(x, y) → [r, g, b] or [r, g, b, a], every one of them. Each line is saved as what's changed since the one above. */
function png(w, h, n, at) {
  const rows = [];
  let above = Buffer.alloc(w * n);
  for (let y = 0; y < h; y++) {
    const line = Buffer.alloc(w * n);
    for (let x = 0; x < w; x++) at(x, y).forEach((v, i) => (line[x * n + i] = Math.round(v)));
    rows.push(Buffer.from([2]), Buffer.from(line.map((v, i) => v - above[i])));
    above = line;
  }
  const head = Buffer.alloc(13);
  head.writeUInt32BE(w, 0);
  head.writeUInt32BE(h, 4);
  head.set([8, n === 4 ? 6 : 2, 0, 0, 0], 8);
  const file = Buffer.concat([Buffer.from('\x89PNG\r\n\x1a\n', 'latin1'), chunk('IHDR', head), chunk('IDAT', deflateSync(Buffer.concat(rows), { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
  return `url("data:image/png;base64,${file.toString('base64')}")`;
}

// radial-gradient(120% 60% at 50% 0%, mid, edge 70%), at half the size of the page. (Not bigger: over
// half a megabyte unpacked, Chrome unpacks it on the side, and the page is there a moment before it is)
const W = 190;
const H = 366;
const OVAL = [1.2 * W, 0.6 * H];
const ROUND = Array(2).fill(Math.hypot(W / 2, H)); // (circle at 50% 0%: out to the far corners)
const glow = (mid, edge, [rx, ry] = OVAL) => png(W, H, 3, (x, y) => mix(rgb(mid), rgb(edge), Math.hypot((x + 0.5 - W / 2) / rx, (y + 0.5) / ry) / 0.7));

// the gold .btn: linear-gradient(top, bottom), an edge of one pixel, corners of ten. At twice its size
const [BW, BH, S, R] = [340, 41, 2, 10];
const EDGE = rgb('#f5d38a');
const FINE = 8; // (looks per pixel, each way: smooth corners)
/** How much of this pixel's inside the box, `inset` in from the edge? */
function inside(px, py, inset) {
  let n = 0;
  for (let i = 0; i < FINE * FINE; i++) {
    const x = (px + ((i % FINE) + 0.5) / FINE) / S - BW / 2;
    const y = (py + (((i / FINE) | 0) + 0.5) / FINE) / S - BH / 2;
    const r = R - inset;
    const qx = Math.abs(x) - (BW / 2 - inset - r);
    const qy = Math.abs(y) - (BH / 2 - inset - r);
    if (Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) <= r) n++;
  }
  return n / (FINE * FINE);
}
const button = (top, bottom) =>
  png(BW * S, BH * S, 4, (x, y) => {
    const all = inside(x, y, 0);
    const gold = mix(rgb(top), rgb(bottom), ((y + 0.5) / S - 1) / (BH - 2));
    return [...mix(EDGE, gold, all && inside(x, y, 1) / all), all * 255];
  });

const made = {
  'ph-page': glow('#2a0c1c', '#0c0508'),
  'ph-goat': glow('#1e3a14', '#08110a'),
  'ph-stonks': glow('#0c2a1a', '#040a06'),
  'ph-arcade': glow('#2a0f40', '#0b0b10', ROUND),
  'ph-gold': button('#f0c872', '#b8862f'),
  'ph-gold-lit': button('#f7d58a', '#c9973d'),
};
let css = readFileSync(CSS, 'utf8');
for (const [name, url] of Object.entries(made)) {
  const there = new RegExp(`(/\\* ${name} \\*/ )url\\("[^"]*"\\)`);
  if (!there.test(css)) throw new Error(`no ${name} in style.css`);
  css = css.replace(there, (_, mark) => mark + url);
  console.log(name, url.length, 'characters');
}
writeFileSync(CSS, css);
