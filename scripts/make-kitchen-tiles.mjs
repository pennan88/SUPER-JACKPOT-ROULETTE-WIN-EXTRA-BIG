// 🍽️ Lays the kitchen's tiles: node scripts/make-kitchen-tiles.mjs
// Our own (nobody to credit): glazed white brick tiles for the walls (subway*), slate-grey quarry
// tiles for the floor (quarry*). Three pictures each, like the scans in assets/textures: the colour,
// the bumps (_n: pillowed edges, a grout line you could run a fingernail along, no two tiles quite
// flush) and an ORM (_orm: R the shade down in the grout, G how rough: glaze shiny, grout not).
// Run once, by hand, when the tiles change: the game only ever loads the pictures.

import { writeFileSync } from 'node:fs';
import { deflateSync, crc32 } from 'node:zlib';

const OUT = new URL('../assets/textures/', import.meta.url);

let seed = 11;
const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (t) => ((t = clamp(t)), t * t * (3 - 2 * t));

function png(name, w, h, rgb) {
  const chunk = (type, data) => {
    const out = Buffer.alloc(12 + data.length);
    out.writeUInt32BE(data.length, 0);
    out.write(type, 4, 'latin1');
    data.copy(out, 8);
    out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
    return out;
  };
  // each row against whichever neighbour leaves the least to say
  const raw = Buffer.alloc((w * 3 + 1) * h);
  const line = [0, 1, 2, 3, 4].map(() => Buffer.alloc(w * 3));
  for (let y = 0; y < h; y++) {
    const sums = [0, 0, 0, 0, 0];
    for (let i = 0; i < w * 3; i++) {
      const v = rgb[y * w * 3 + i];
      const a = i >= 3 ? rgb[y * w * 3 + i - 3] : 0;
      const b = y ? rgb[(y - 1) * w * 3 + i] : 0;
      const c = i >= 3 && y ? rgb[(y - 1) * w * 3 + i - 3] : 0;
      const p = a + b - c;
      const [pa, pb, pc] = [Math.abs(p - a), Math.abs(p - b), Math.abs(p - c)];
      const guess = [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c];
      for (let f = 0; f < 5; f++) {
        const d = (v - guess[f]) & 255;
        line[f][i] = d;
        sums[f] += d < 128 ? d : 256 - d;
      }
    }
    const best = sums.indexOf(Math.min(...sums));
    raw[y * (w * 3 + 1)] = best;
    line[best].copy(raw, y * (w * 3 + 1) + 1);
  }
  const head = Buffer.alloc(13);
  head.writeUInt32BE(w, 0);
  head.writeUInt32BE(h, 4);
  head.set([8, 2, 0, 0, 0], 8);
  const file = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
  writeFileSync(new URL(name, OUT), file);
  console.log(name, `${w}×${h}`, `${Math.round(file.length / 1024)} KB`);
}

/**
 * size: the picture, square · nx, ny: tiles across and up · grout: its width (px) · edge: how wide the
 * tile's rounded shoulder is (px) · deep: how steep · tilt: how far a tile's off flush · ripple: how
 * wavy the glaze · color, vary: the tiles' (0..255) and how much they differ · joint: the grout's
 * colour · glaze, chalk: how rough the tile and the grout are · grain: specks in the clay
 */
function lay(name, { size, nx, ny, brick, grout, edge, deep, tilt, ripple, color, vary, joint, glaze, chalk, grain = 0 }) {
  const [tw, th] = [size / nx, size / ny];
  const tiles = Array.from({ length: nx * ny }, () => ({ v: (rnd() - 0.5) * 2, warm: (rnd() - 0.5) * 2, tx: (rnd() - 0.5) * tilt, ty: (rnd() - 0.5) * tilt, a: rnd() * 6.28, b: rnd() * 6.28, g: rnd() }));
  const map = Buffer.alloc(size * size * 3);
  const nor = Buffer.alloc(size * size * 3);
  const orm = Buffer.alloc(size * size * 3);
  for (let y = 0; y < size; y++) {
    const row = Math.floor(y / th);
    for (let x = 0; x < size; x++) {
      const xs = (x + (brick && row % 2 ? tw / 2 : 0)) % size;
      const t = tiles[row * nx + Math.floor(xs / tw)];
      const u = (xs % tw) + 0.5;
      const v = (y % th) + 0.5;
      // how far in from the tile's own edge (under 0: in the grout)
      const dl = u - grout / 2, dr = tw - u - grout / 2, dt = v - grout / 2, db = th - v - grout / 2;
      const d = Math.min(dl, dr, dt, db);
      const on = smooth(d + 0.5); // 0 the grout, 1 the tile
      const slope = (q) => (q < 0 ? 0 : Math.cos(clamp(q / edge) * Math.PI * 0.5) * deep);
      let gx = slope(dr) - slope(dl) + t.tx + Math.sin((v / th) * 5 + t.a) * ripple;
      let gy = slope(db) - slope(dt) + t.ty + Math.sin((u / tw) * 6 + t.b) * ripple;
      const speck = grain && rnd() < 0.05 ? rnd() - 0.5 : 0; // (the odd one: it's clay, not gravel)
      gx = gx * on + speck * grain * 0.6;
      gy = gy * on + speck * grain * 0.6;
      const l = Math.hypot(gx, gy, 1);
      const i = (y * size + x) * 3;
      // (y in the picture runs down, green in a normal map up)
      nor[i] = Math.round(127.5 + (gx / l) * 127.5);
      nor[i + 1] = Math.round(127.5 - (gy / l) * 127.5);
      nor[i + 2] = Math.round(127.5 + (1 / l) * 127.5);
      const wet = grain ? speck * grain * 60 : 0;
      for (let k = 0; k < 3; k++) {
        const c = color[k] + t.v * vary + t.warm * (k === 0 ? 1.5 : k === 2 ? -1.5 : 0) + wet;
        map[i + k] = Math.round(clamp(joint[k] + (c - joint[k]) * on, 0, 255));
      }
      orm[i] = Math.round(255 * (0.62 + 0.38 * smooth((d + 2) / (edge + 2))));
      orm[i + 1] = Math.round(255 * clamp(chalk + (glaze + t.g * 0.03 - chalk) * on + speck * grain * 0.25));
      orm[i + 2] = 0;
    }
  }
  png(`${name}.png`, size, size, map);
  png(`${name}_n.png`, size, size, nor);
  png(`${name}_orm.png`, size, size, orm);
}

lay('subway', { size: 1024, nx: 8, ny: 16, brick: true, grout: 5, edge: 7, deep: 0.55, tilt: 0.035, ripple: 0.008, color: [229, 232, 229], vary: 4, joint: [150, 153, 152], glaze: 0.11, chalk: 0.85 });
lay('quarry', { size: 512, nx: 8, ny: 8, brick: false, grout: 4, edge: 4, deep: 0.4, tilt: 0.02, ripple: 0.004, color: [98, 103, 106], vary: 7, joint: [140, 141, 138], glaze: 0.3, chalk: 0.8, grain: 0.3 });
