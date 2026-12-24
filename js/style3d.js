// 👗 THE BOUTIQUE, in 3D: a warm little shop off the Strip (style.js runs it: what's yours, what you're
// trying on, the till). A mirror the length of a wall with you in it, a barber's chair, rails of
// clothes, mannequins, hats, glass cases, a tattoo corner, a till with a tailor behind it, and your
// own wardrobe.
// Everything on show is the real thing: the same hats, chains and jackets you walk about in
// (avatar.js wares, body3d.js), cut out of the people wearing them and sewn into a handful of meshes,
// so a hundred things for sale are three draws, not a hundred.
// Made in the hall's own units: the archway's at z = 0 and the room runs back to z = -70. Where everything
// is, is in styleplan.js (so scripts/check-style.mjs can have a walk round).

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { Stage3D } from './kitchen3d.js';
import { Kit, materialSet, wallRun, floorAndCeiling, barCounter, chandelier, stool, frame } from './decor3d.js';
import { BASE, CATALOG, INKS, wares as MAKERS, avatarBits, animateAvatar, disposeAvatar } from './avatar.js';
import { ready, freeze, stillMaterial, SOLE } from './body3d.js';
import { placed } from './furniture3d.js';
import { DOORS, DOOR_W, DOOR_H } from './floorplan.js';
import { W_FACE, E_FACE, N_FACE, S_FACE, EAST, WEST, NORTH, GLASS, CHAIR, COUNTER, STAGE, TILL, ISLES, CASE_TOP, CASE_GLASS, ROBE, ROBE_SHELVES, HAT_SHELVES, HELD_SHELVES, GRAND, FRAMES, PLATE, PLACE, REACH, COLLIDERS, hung, wood } from './styleplan.js';
import { world, getRenderer, behindCurtain } from './world.js';
import { AV_K } from './you3d.js';

const [X0, Z0, X1] = DOORS.style.box;
const H = 38; // (its wing's height: main.js)
const TAU = Math.PI * 2;
export { CHAIR };
const SAT = new THREE.Vector3(CHAIR[0] - 0.8, 14, CHAIR[1]); // (your eyes in the barber's chair)
const TAILOR_AT = [25, -4.9];
const DUCK = 7.5; // (how far down that is: the counter's as high as his chest)

const CREAM = '#e9e2d3';
const DUMMY = '#e6d3bd'; // the mannequins
const STAND = '#3a2d33'; // the dark heads and busts the hats and chains sit on
const GARMENT = /^(?!head|hands|eyes|brows|bust|shoulders|forearms|leg|shoes|trousers|h_)/;
const HEAD = /^(head|eyes)$/;
const rgb = (hex) => new THREE.Color(hex).toArray();

// ---------- 🧵 cutting things out of people ----------
/** Any plain geometry, in the people's own material: a colour, how rough, how much of a metal. */
function plain(geo, color, rough = 0.6, metal = 0, decal = null) {
  const g = new THREE.BufferGeometry();
  const G = geo.attributes;
  const n = G.position.count;
  if (!G.normal) geo.computeVertexNormals();
  const uv = new Float32Array(n * 2);
  const col = new Float32Array(n * 3);
  const fin = new Uint8Array(n * 2);
  for (let i = 0; i < n; i++) {
    uv[i * 2] = decal && G.uv ? decal[0] + G.uv.getX(i) * decal[2] : 0.984; // (the plain corner of their one page)
    uv[i * 2 + 1] = decal && G.uv ? decal[1] + G.uv.getY(i) * decal[3] : 0.06;
    col.set(color, i * 3);
    fin[i * 2] = rough * 255;
    fin[i * 2 + 1] = metal * 255;
  }
  g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(G.position.array), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(Float32Array.from(geo.attributes.normal.array), 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('finish', new THREE.BufferAttribute(fin, 2, true));
  g.setIndex(new THREE.BufferAttribute(geo.index ? Uint32Array.from(geo.index.array) : Uint32Array.from({ length: n }, (_, i) => i), 1));
  return g;
}
const KEEP = ['position', 'normal', 'uv', 'color', 'finish'];
/** Everything solid under `root` as one geometry where it stands; what's see-through goes in `clear`. */
function solid(root, clear) {
  root.updateMatrixWorld(true);
  const out = [];
  root.traverse((o) => {
    if (!o.isMesh || o.isSkinnedMesh || !o.visible || o.material.visible === false) return;
    const m = [].concat(o.material)[0];
    const decal = o.userData.decal || null;
    let g;
    if (o.geometry.attributes.finish) {
      g = o.geometry.clone(); // (already sewn in the people's own stuff)
      for (const k of Object.keys(g.attributes)) if (!KEEP.includes(k)) g.deleteAttribute(k);
      g.setIndex(new THREE.BufferAttribute(Uint32Array.from(g.index.array), 1));
    } else {
      const c = m.color.clone();
      if (m.emissive && m.emissiveIntensity) c.add(m.emissive.clone().multiplyScalar(m.emissiveIntensity));
      g = plain(o.geometry, decal ? [1, 1, 1] : c.toArray(), m.roughness ?? 1, m.metalness ?? 0, decal);
    }
    g.applyMatrix4(o.matrixWorld);
    if (m.transparent && m.opacity < 0.6) return void clear.push(g);
    out.push(m.side === THREE.DoubleSide ? lined(g) : g);
  });
  return out;
}
/** Somebody (or a bit of them: opts.only), stood still: { geo, clear } in avatar units. (A stitch at a
 *  time, like everything in here with a star on it: every yield's a good moment to go and draw a frame) */
function* statue(look, opts = {}, pose = null) {
  const a = yield* avatarBits({ sex: 'm', hair: 'bald', ...look }, opts);
  yield;
  pose?.(a);
  const clear = [];
  const list = solid(a.root, clear);
  if (a.person) {
    const g = freeze(a, { near: opts.near !== false });
    if (g.index.count) list.push(g);
  }
  disposeAvatar(a);
  yield;
  return { geo: sew(list), clear };
}
/** Several as one. (three.js's own goes a number at a time: a shop's worth of that is a dropped frame or ten) */
function sew(list) {
  const it = sewing(list);
  for (;;) {
    const { done, value } = it.next();
    if (done) return value;
  }
}
function* sewing(list) {
  if (list.length === 1) return list[0];
  const g = new THREE.BufferGeometry();
  const n = list.reduce((k, q) => k + q.attributes.position.count, 0);
  for (const k of KEEP) {
    const { array, itemSize, normalized } = list[0].attributes[k];
    const all = new array.constructor(n * itemSize);
    let o = 0;
    for (const q of list) all.set(q.attributes[k].array, o), (o += q.attributes[k].array.length);
    g.setAttribute(k, new THREE.BufferAttribute(all, itemSize, normalized));
    if (n > 20000) yield;
  }
  const ix = new Uint32Array(list.reduce((k, q) => k + q.index.count, 0));
  let due = 60000;
  let v = 0;
  let o = 0;
  for (const q of list) {
    const a = q.index.array;
    for (let i = 0; i < a.length; i++) ix[o++] = a[i] + v;
    v += q.attributes.position.count;
    if (o > due) (due = o + 60000), yield;
  }
  g.setIndex(new THREE.BufferAttribute(ix, 1));
  return g;
}
/** Just the triangles whose corners all pass (i → true). */
function cut(geo, ok) {
  const I = geo.index.array;
  const keep = [];
  const map = new Map();
  const of = (i) => map.get(i) ?? (map.set(i, map.size), map.size - 1);
  for (let t = 0; t < I.length; t += 3) if (ok(I[t]) && ok(I[t + 1]) && ok(I[t + 2])) keep.push(of(I[t]), of(I[t + 1]), of(I[t + 2]));
  const g = new THREE.BufferGeometry();
  for (const k of KEEP) {
    const a = geo.attributes[k];
    const s = a.itemSize;
    const arr = new a.array.constructor(map.size * s);
    for (const [from, to] of map) for (let j = 0; j < s; j++) arr[to * s + j] = a.array[from * s + j];
    g.setAttribute(k, new THREE.BufferAttribute(arr, s, a.normalized));
  }
  g.setIndex(new THREE.BufferAttribute(Uint32Array.from(keep), 1));
  geo.dispose();
  return g;
}
/** Only what's between two heights (or, axis 0, from side to side), sawn off clean. */
function above(geo, y0, y1 = 9, axis = 1) {
  const from = KEEP.map((k) => geo.attributes[k]);
  const out = from.map(() => []);
  const y = geo.attributes.position.array;
  const I = geo.index.array;
  const ix = [];
  const seen = new Map();
  let n = 0;
  // a corner that's in, or (j, t) the point on the way from it to one that's out
  const corner = (i, j = -1, t = 0) => {
    if (j < 0 && seen.has(i)) return seen.get(i);
    from.forEach((a, k) => {
      for (let c = 0; c < a.itemSize; c++) {
        const v = a.array[i * a.itemSize + c];
        out[k].push(j < 0 ? v : v + (a.array[j * a.itemSize + c] - v) * t);
      }
    });
    if (j < 0) seen.set(i, n);
    return n++;
  };
  const inside = (i) => y[i * 3 + axis] > y0 && y[i * 3 + axis] < y1;
  for (let t = 0; t < I.length; t += 3) {
    const poly = [];
    for (let e = 0; e < 3; e++) {
      const i = I[t + e];
      const j = I[t + ((e + 1) % 3)];
      const [p, q] = [inside(i), inside(j)];
      if (p) poly.push(corner(i));
      if (p === q) continue;
      const [a, b] = p ? [i, j] : [j, i];
      const edge = y[b * 3 + axis] <= y0 ? y0 : y1;
      poly.push(corner(a, b, (edge - y[a * 3 + axis]) / (y[b * 3 + axis] - y[a * 3 + axis])));
    }
    for (let k = 2; k < poly.length; k++) ix.push(poly[0], poly[k - 1], poly[k]);
  }
  const g = new THREE.BufferGeometry();
  KEEP.forEach((k, i) => g.setAttribute(k, new THREE.BufferAttribute(from[i].array.constructor.from(out[i]), from[i].itemSize, from[i].normalized)));
  g.setIndex(new THREE.BufferAttribute(Uint32Array.from(ix), 1));
  geo.dispose();
  return g;
}
/** …and its inside, a bit darker: you can see down the neck of a shirt nobody's in. */
function lined(geo) {
  const back = geo.clone();
  const n = back.attributes.normal.array;
  const c = back.attributes.color.array;
  for (let i = 0; i < n.length; i++) (n[i] = -n[i]), (c[i] *= 0.6);
  const I = back.index.array;
  for (let i = 0; i < I.length; i += 3) [I[i + 1], I[i + 2]] = [I[i + 2], I[i + 1]];
  return sew([geo, back]);
}
/** A shop dummy has no eyes: they're painted over in its own colour. */
function blind(geo, hex) {
  if (!ready()) return geo;
  const c = new THREE.Color(hex);
  const { color, finish, uv } = geo.attributes;
  for (let i = 0; i < color.count; i++) {
    if (finish.array[i * 2] !== 31 || color.array[i * 3] !== 1 || color.array[i * 3 + 2] !== 1) continue;
    color.array.set([c.r, c.g, c.b], i * 3);
    finish.array[i * 2] = 143;
    uv.array.set([0.984, 0.06], i * 2);
  }
  return geo;
}
/** Is this corner of it the stand's, going by its colour? */
function standOf(geo, ...hexes) {
  const cs = hexes.map((h) => new THREE.Color(h));
  const a = geo.attributes.color.array;
  // (the skin's lit a shade up, and a chest a shade down: the same hue, whatever the shade. Black's nobody's)
  return (i) => cs.some((c) => Math.abs(a[i * 3 + 1] * c.r - a[i * 3] * c.g) + Math.abs(a[i * 3 + 2] * c.r - a[i * 3] * c.b) < a[i * 3] * c.r * 0.03);
}
/** Off the stand it was on: whatever's the stand's own colour goes. */
function bare(geo, hex) {
  if (!ready()) return geo.clone();
  const stand = standOf(geo, hex);
  return cut(geo.clone(), (i) => !stand(i));
}
/** A bust, like a dressmaker's: no arms, and a cap where each one was. What's on it is left alone
 *  (nobody saws a pair of wings off). */
function bust(geo, y0, y1, ...hexes) {
  if (!ready()) return above(geo, y0, y1);
  const stand = standOf(geo, ...hexes);
  const on = cut(geo.clone(), (i) => !stand(i));
  const all = cut(geo, stand);
  const hips = y0 < 0; // (hips are as wide as shoulders: hands off)
  const legs = hips ? [above(all.clone(), y0, HIPS)] : [];
  const body = above(above(all, hips ? HIPS : y0, y1), -SAW, SAW, 0);
  // (each cap's as big as the hole it's for, wherever that ended up)
  const P = body.attributes.position.array;
  const caps = [];
  for (const x of [-SAW, SAW]) {
    const b = new THREE.Box3();
    const v = new THREE.Vector3();
    for (let i = 0; i < P.length; i += 3) if (Math.abs(P[i] - x) < 1e-4) b.expandByPoint(v.fromArray(P, i));
    if (b.isEmpty()) continue;
    const { x: w, y: h, z: d } = b.getSize(new THREE.Vector3());
    b.getCenter(v);
    const ball = (r, k, at) => caps.push(plain(new THREE.SphereGeometry(1, 18, 12).scale(r, h * k + 0.008, d * k + 0.008).translate(at, v.y, v.z), rgb(hexes[0])));
    ball(0.035 + w, 0.5, x);
    ball(0.15, 0.4, x * 0.72); // (stuffing: you'd see daylight through the armhole)
  }
  return sew([body, ...legs, on, ...caps]);
}
const HIPS = 0.8;
const SAW = 0.43; // (how far out the arms come off)

/** A neck to stand on: a head that's come off somebody's shoulders is all fringe at the back. */
const necked = (geo, y, hex) => sew([geo, plain(new THREE.CylinderGeometry(0.125, 0.16, 0.24, 18).translate(0, y + 0.12, -0.03), rgb(hex))]);

const armsOut = (l, r) => (a) => {
  a.armL.g.rotation.set(0, 0, -l);
  a.armR.g.rotation.set(0, 0, r);
};
const lookOf = (id, on) => ({ skin: on, shirt: on, hairColor: on, pants: on });

/** One thing off the shelf, on whatever it's shown on (avatar units, its feet at y = 0): { geo, clear }. */
function* onShow(item) {
  const { id, slot } = item;
  const down = (s, y) => {
    s.geo.translate(0, -y, 0);
    for (const g of s.clear) g.translate(0, -y, 0);
    return s;
  };
  if (slot === 'top') {
    const s = yield* statue({ top: id, shirt: CREAM }, { only: GARMENT }, armsOut(0.12, 0.12));
    s.geo = lined(s.geo);
    return s; // (hung up: y = 0 stays at the hips)
  }
  if (slot === 'hat' || slot === 'glasses') {
    const s = yield* statue({ ...lookOf(id, STAND), [slot]: id }, { only: HEAD, near: slot !== 'hat' });
    s.geo = necked(above(blind(s.geo, STAND), 1.6), 1.56, STAND);
    return down(s, 1.56);
  }
  if (slot === 'neck') {
    const s = yield* statue({ ...lookOf(id, STAND), top: 'tank', neck: id }, { trunk: true }, armsOut(1.45, 1.45));
    s.geo = sew([bust(s.geo, 0.72, 1.72, STAND), plain(new THREE.SphereGeometry(0.13, 14, 8).scale(1, 0.35, 1).translate(0, 1.7, -0.02), rgb(STAND))]);
    return down(s, 0.72);
  }
  if (slot === 'back') {
    const s = yield* statue({ ...lookOf(id, STAND), top: 'tank', shirt: '#5a4a50', back: id }, { trunk: true }, armsOut(1.45, 1.45));
    s.geo = bust(s.geo, -0.3, 1.9, STAND, '#5a4a50');
    return down(s, -0.3);
  }
  if (slot === 'held') {
    const g = new THREE.Group();
    MAKERS.held(id, g);
    const clear = [];
    const s = { geo: sew(solid(g, clear)), clear };
    const b = new THREE.Box3();
    for (const q of [s.geo, ...clear]) q.computeBoundingBox(), b.union(q.boundingBox);
    s.geo.translate(-(b.min.x + b.max.x) / 2, 0, -(b.min.z + b.max.z) / 2);
    for (const c of clear) c.translate(-(b.min.x + b.max.x) / 2, 0, -(b.min.z + b.max.z) / 2);
    return down(s, b.min.y);
  }
  return { geo: flash(id), clear: [] };
}
// 🖋️ the flash: the same ink you'd get, on paper with a margin round it (hall units: PAPER across). Where each
// one is on the people's own page (its bottom edge: 1024 across, and they're written shoulder to shoulder,
// so: [from, to], and any corners of that that are next door's [x0, x1, y0, y1])
const FLASH = {
  tatdave: [0.5, 131],
  tatmom: [135, 248],
  tatwheel: [258, 380],
  tatragrets: [381, 511, [509.2, 511, 1003, 1015]],
  // (its D is a hair flat on the right: it's cut like that on the page itself)
  tatred: [509.6, 639.4, [509.6, 511.4, 900, 1003.6], [636, 639.4, 900, 991], [636, 639.4, 1006.5, 1015]],
};
const PAGE = 1024;
const ROWS = [900, 1015];
const BLANK = [60, 1018]; // (nobody's written anything there: that's the paper)
const PAPER = 4.1;
const PRINT = 3.5 / 131; // how big a dot of it comes out
function flash(id) {
  const [a, b, ...not] = FLASH[id] || [INKS.indexOf(id) * 128 + 2, INKS.indexOf(id) * 128 + 126];
  const mid = [(a + b) / 2, (ROWS[0] + ROWS[1]) / 2];
  const half = PAPER / 2 / PRINT;
  // one sheet, ruled into boxes: the ink's in some of them, and the rest is margin
  const lines = (c, ...at) => [...new Set([c - half, ...at, c + half])].sort((p, q) => p - q);
  const xs = lines(mid[0], a, b, ...not.flatMap((r) => r.slice(0, 2)));
  const ys = lines(mid[1], ...ROWS, ...not.flatMap((r) => r.slice(2)));
  const pos = [];
  const uv = [];
  const ix = [];
  for (let i = 1; i < xs.length; i++)
    for (let j = 1; j < ys.length; j++) {
      const [x, y] = [(xs[i - 1] + xs[i]) / 2, (ys[j - 1] + ys[j]) / 2];
      const ink = x > a && x < b && y > ROWS[0] && y < ROWS[1] && !not.some(([x0, x1, y0, y1]) => x > x0 && x < x1 && y > y0 && y < y1);
      const n = pos.length / 3;
      for (const [px, py] of [[xs[i - 1], ys[j]], [xs[i], ys[j]], [xs[i], ys[j - 1]], [xs[i - 1], ys[j - 1]]]) {
        pos.push((px - mid[0]) * PRINT, (mid[1] - py) * PRINT, 0);
        const [u, v] = ink ? [px, py] : BLANK;
        uv.push(u / PAGE, 1 - v / PAGE);
      }
      ix.push(n, n + 1, n + 2, n, n + 2, n + 3);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(ix);
  return plain(g, rgb('#e8d8bd'), 0.9, 0, [0, 0, 1, 1]);
}

// ---------- 🧺 a lot of things as one mesh, each still findable in it ----------
class Lot {
  constructor(material) {
    this.material = material;
    this.geos = [];
    this.box = new THREE.Box3();
    this.ix = 0;
  }
  /** geo's the lot's from here on. → which bit of the lot it is: { lot, from, count, box }. */
  add(geo, m) {
    if (m) geo.applyMatrix4(m);
    geo.computeBoundingBox();
    const bit = { lot: this, from: this.ix, count: geo.index.count, box: geo.boundingBox.clone() };
    this.ix += geo.index.count;
    this.box.union(bit.box);
    this.geos.push(geo);
    return bit;
  }
  *build(parent, name) {
    if (!this.geos?.length) return;
    const geo = yield* sewing(this.geos);
    if (this.geos.length > 1) this.geos.forEach((g) => g.dispose());
    this.geos = null;
    geo.boundingBox = this.box; // (known already: no need to ask a hundred thousand corners)
    geo.boundingSphere = this.box.getBoundingSphere(new THREE.Sphere());
    this.mesh = new THREE.Mesh(geo, this.material);
    this.mesh.name = name;
    this.mesh.matrixAutoUpdate = false;
    parent.add(this.mesh);
    // the glow on whatever you're looking at: the same vertices, drawn again, just that bit
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', geo.attributes.position);
    g.setIndex(geo.index);
    g.boundingSphere = geo.boundingSphere;
    this.lit = new THREE.Mesh(g, HALO);
    this.lit.matrixAutoUpdate = false;
    this.lit.visible = false;
    this.lit.renderOrder = 3;
    parent.add(this.lit);
  }
  glow(bit) {
    if (!this.lit) return;
    this.lit.visible = !!bit;
    if (bit) this.lit.geometry.setDrawRange(bit.at ?? bit.from, bit.count);
  }
  /** Draw only these bits (your wardrobe: what you own). */
  only(bits) {
    const ix = this.mesh.geometry.index;
    this.all ??= ix.array.slice();
    let n = 0;
    for (const b of bits) {
      ix.array.set(this.all.subarray(b.from, b.from + b.count), n);
      b.at = n;
      n += b.count;
    }
    ix.needsUpdate = true;
    this.mesh.geometry.setDrawRange(0, n);
  }
}
const HALO = new THREE.MeshBasicMaterial({ color: 0xffb648, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
HALO.userData.shared = true;

// ---------- 🖼️ canvases ----------
const FONT = 'Georgia, "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", serif';
function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}
function tex(c, mips = true) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (!mips) (t.generateMipmaps = false), (t.minFilter = THREE.LinearFilter);
  return t;
}
const printed = (t) => new THREE.MeshBasicMaterial({ map: t, toneMapped: false });
/** A w × h card showing cell [x, y, w, h] (pixels) of a cw × ch canvas. */
function card(w, h, [x, y, cw, ch], [W, HH], m) {
  const g = new THREE.PlaneGeometry(w, h);
  const uv = g.attributes.uv;
  for (let i = 0; i < 4; i++) uv.setXY(i, (x + uv.getX(i) * cw) / W, 1 - (y + (1 - uv.getY(i)) * ch) / HH);
  return g.applyMatrix4(m);
}
function wrapped(g, text, x, y, width, line, most = 4) {
  const rows = [''];
  for (const word of text.split(' ')) {
    const t = rows[rows.length - 1] ? `${rows[rows.length - 1]} ${word}` : word;
    if (g.measureText(t).width > width && rows[rows.length - 1]) rows.push(word);
    else rows[rows.length - 1] = t;
  }
  rows.length = Math.min(rows.length, most);
  rows.forEach((r, i) => g.fillText(r, x, y + (i - (rows.length - 1) / 2) * line));
}
const TAG = [128, 64]; // a price tag, in pixels
const TAGS = [1024, 1024];
const SIGN = ['💈 BARBER & BEAUTY', '🎩 HATS', '🖋️ INK', '👗 YOUR WARDROBE', '🧾 TILL', '👕 THE RAILS', 'SAVE THIS LOOK', '✋ SOMETHING TO HOLD'];

// ---------- 🪞 the mirror ----------
/**
 * A real one, and cheap: just this room (never the hall), seen by your reflection's eyes through the
 * piece of glass you can actually see, into a small picture of its own. three.js takes a target marked
 * as a headset's for a screen: the same tone and colours, so everything in it is drawn with the very
 * shaders the room's already drawn with. Nothing to compile, nothing to switch.
 */
class Mirror {
  constructor(scene) {
    this.scene = scene;
    const rt = (this.rt = new THREE.WebGLRenderTarget(64, 64, { samples: 4, type: THREE.UnsignedByteType, colorSpace: THREE.SRGBColorSpace }));
    rt.isXRRenderTarget = true;
    rt.texture.internalFormat = 'RGBA8';
    this.cam = new THREE.PerspectiveCamera();
    this.cam.matrixAutoUpdate = false;
    this.part = new THREE.Vector4(GLASS.z0, GLASS.y0, GLASS.z1, GLASS.y1); // the bit of glass that's in the picture
    const geo = new THREE.PlaneGeometry(GLASS.z1 - GLASS.z0, GLASS.y1 - GLASS.y0).rotateY(EAST).translate(GLASS.x, (GLASS.y0 + GLASS.y1) / 2, (GLASS.z0 + GLASS.z1) / 2);
    this.mesh = new THREE.Mesh(
      geo,
      new THREE.ShaderMaterial({
        uniforms: { map: { value: rt.texture }, part: { value: this.part } },
        vertexShader: 'varying vec2 at; void main() { at = position.zy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        // (a touch of silver: glass is never quite as bright as what's in it)
        fragmentShader: 'uniform sampler2D map; uniform vec4 part; varying vec2 at; void main() { gl_FragColor = vec4(texture2D(map, clamp((at - part.xy) / (part.zw - part.xy), 0.002, 0.998)).rgb * vec3(0.95, 0.97, 0.96), 1.0); }',
      })
    );
    this.mesh.matrixAutoUpdate = false;
    scene.add(this.mesh);
    this.pv = new THREE.Matrix4();
    this.frustum = new THREE.Frustum();
    this.eye = new THREE.Vector3();
    this.size = new THREE.Vector2();
  }
  /** How much of the glass the camera sees: [z0, y0, z1, y1], or null. V: the room as it sees it. */
  seen(camera, M) {
    this.frustum.setFromProjectionMatrix(this.pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(M));
    let poly = [[GLASS.z0, GLASS.y0], [GLASS.z1, GLASS.y0], [GLASS.z1, GLASS.y1], [GLASS.z0, GLASS.y1]];
    for (const { normal: n, constant } of this.frustum.planes) {
      const d = poly.map(([z, y]) => n.x * GLASS.x + n.y * y + n.z * z + constant);
      const out = [];
      poly.forEach((p, i) => {
        const j = (i + 1) % poly.length;
        if (d[i] >= 0) out.push(p);
        if (d[i] >= 0 !== d[j] >= 0) {
          const t = d[i] / (d[i] - d[j]);
          out.push([p[0] + (poly[j][0] - p[0]) * t, p[1] + (poly[j][1] - p[1]) * t]);
        }
      });
      poly = out;
      if (poly.length < 3) return null;
    }
    const z = poly.map((p) => p[0]);
    const y = poly.map((p) => p[1]);
    return [Math.min(...z), Math.min(...y), Math.max(...z), Math.max(...y)];
  }
  /** Draw it: from `eye` (room units), just `part` of the glass. planes: the room's clipping. */
  draw(eye, part, planes, exposure) {
    const r = getRenderer();
    const deep = eye.x - GLASS.x;
    const [z0, y0, z1, y1] = part;
    if (deep < 0.3 || z1 - z0 < 0.2 || y1 - y0 < 0.2) return;
    // small: six tenths of the screen, and never more than this
    r.getDrawingBufferSize(this.size);
    const w = Math.max(64, Math.min(1152, Math.round(this.size.x * 0.6)));
    const h = Math.max(64, Math.min(720, Math.round(this.size.y * 0.6)));
    if (this.rt.width !== w || this.rt.height !== h) this.rt.setSize(w, h);
    this.part.set(z0, y0, z1, y1);
    const c = this.cam;
    // your reflection stands as far behind the glass as you do in front of it, looking back out
    c.matrix.set(0, 0, -1, 2 * GLASS.x - eye.x, 0, 1, 0, eye.y, 1, 0, 0, eye.z, 0, 0, 0, 1);
    c.matrixWorld.copy(c.matrix);
    c.matrixWorldInverse.copy(c.matrix).invert();
    c.projectionMatrix.makePerspective(z0 - eye.z, z1 - eye.z, y1 - eye.y, y0 - eye.y, deep, deep + 130, c.coordinateSystem);
    c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
    const was = { target: r.getRenderTarget(), planes: r.clippingPlanes, exp: r.toneMappingExposure, auto: r.shadowMap.autoUpdate, need: r.shadowMap.needsUpdate };
    const cut = r.getScissorTest();
    this.mesh.visible = false;
    try {
      r.setScissorTest(false);
      r.setRenderTarget(this.rt);
      r.clippingPlanes = planes;
      r.toneMappingExposure = exposure ?? was.exp;
      r.shadowMap.autoUpdate = r.shadowMap.needsUpdate = false;
      r.setClearColor(0x0c0508, 1);
      r.clear();
      r.render(this.scene, c);
    } finally {
      this.mesh.visible = true;
      r.setRenderTarget(was.target);
      r.setScissorTest(cut);
      r.clippingPlanes = was.planes;
      r.toneMappingExposure = was.exp;
      r.shadowMap.autoUpdate = was.auto;
      r.shadowMap.needsUpdate = was.need;
    }
  }
}

const TAILOR = { skin: '#e0ac69', hair: 'short', hairColor: '#d9d9d9', facial: 'mustache', face: 'smirk', top: 'tux', neck: 'necktie', glasses: 'monocle', build: 'slim', sex: 'm' };

// ---------- 👗 the shop ----------
export class StyleRoom extends Stage3D {
  constructor(container) {
    super(container, 55);
    this.primed = false; // (not drawn, nor its shaders asked for, till the stock's in: see stocked())
    this.wares = [];
    this.you = new THREE.Vector3(0, 0, -14); // where you are (style.js says)
    this.mats = materialSet();
    const still = (sex) => (ready() ? stillMaterial(sex) : (this.chunky ??= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 })));
    this.lots = { m: new Lot(still('m')), f: new Lot(still('f')), mine: new Lot(still('m')) };
    this.clear = []; // everything you can see through
    this.cards = []; // the price tags
    this.signs = [];
    this.blobs = []; // [x, y, z, w, d]: a soft shadow under everything that stands about
    this.camera.position.copy(SAT);
    this.camera.lookAt(GLASS.x, 12.4, SAT.z);

    const kit = new Kit();
    this.shell(kit);
    this.barber(kit);
    this.rails(kit);
    this.isles(kit);
    this.robe(kit);
    this.inkCorner(kit);
    this.till(kit);
    kit.build(this.scene, this.mats);
    this.mirror = new Mirror(this.scene);

    // a warm shop, whatever the hall's up to
    this.scene.add(new THREE.HemisphereLight(0xffe9cf, 0x5c3a2a, 1.05));
    for (const [x, z, k] of [[-26, -44, 560], [2, -22, 620], [26, -44, 620]]) {
      const l = new THREE.PointLight(0xffd9ae, k, 0, 2);
      l.position.set(x, 29, z);
      this.scene.add(l);
    }

    // you, while you're in the mirror: your body lives in the hall, this is the way from there to here
    this.guest = new THREE.Group();
    this.guest.matrixAutoUpdate = false;
    if (this.wing) this.guest.matrix.copy(this.wing.Minv);
    this.scene.add(this.guest);

    // the stock, a stitch at a time while nobody's looking (behind the curtain, a good few: world.js
    // prebuild() asks goingUp(), which says hurry and comes back once the shop's open)
    this.jobs = this.stock();
    let rush = false;
    this.goingUp = () => ((rush = true), this.up);
    this.up = new Promise((res) => (this.opened = res));
    const go = () => {
      if (this.disposed || !this.jobs) return;
      const ms = behindCurtain() ? (rush ? 16 : 9) : this.wing?.bound || this.wing?.inside ? 6 : 3;
      const t = performance.now();
      do this.step();
      while (this.jobs && performance.now() - t < ms);
      if (this.jobs) later(go);
    };
    const later = window.requestIdleCallback ? (fn) => requestIdleCallback(fn, { timeout: rush ? 30 : 400 }) : (fn) => setTimeout(fn, 30);
    later(go);
  }
  step() {
    try {
      if (!this.jobs.next().done) return;
    } catch (e) {
      console.warn('boutique', e);
      // (one thing that wouldn't be made: the shop opens with what it has)
      if (!this.short) return (this.short = true), void (this.jobs = this.opening());
    }
    this.jobs = this.goingUp = null;
    this.opened();
  }

  // ---------- the room (its walls stand a hand in front of the hall's, so its own light falls on them, and the mirror has them) ----------
  shell(kit) {
    const w = { floor: 0, h: H - 0.4, theme: 'boutique', skin: true, cove: 0xffb27a, door: DOOR_H };
    const o = 0.2;
    wallRun(kit, { ...w, ax: X0 + o, az: Z0, bx: X0 + o, bz: 0, n: [1, 0], keep: [[Z0, 0]] });
    wallRun(kit, { ...w, ax: X1 - o, az: Z0, bx: X1 - o, bz: 0, n: [-1, 0], keep: [[Z0, 0]] });
    wallRun(kit, { ...w, ax: X0, az: Z0 + o, bx: X1, bz: Z0 + o, n: [0, 1], keep: [[X0, X1]] });
    wallRun(kit, { ...w, ax: X0, az: -0.4, bx: X1, bz: -0.4, n: [0, -1], gaps: [[0, DOOR_W]], keep: [[X0, X1]] });
    floorAndCeiling(kit, { x0: X0 + 1, z0: Z0 + 1, x1: X1 - 1, z1: 0, floor: 0.1, h: H - 0.5, theme: 'boutique' });
    chandelier(kit, -1, H - 0.4, -38.5, 0.9);
    // a runner up the middle, gold down both sides
    const rug = (x, z, rw, rd) => {
      kit.box('gold', rw + 0.7, 0.06, rd + 0.7, x, 0.09, z);
      kit.box('velvet', rw, 0.1, rd, x, 0.1, z);
    };
    rug(-1, -38.5, 27, 26);
    rug(CHAIR[0] + 1.5, -26, 9, 13); // (where you stand to see all of you)

    // 🪞 the mirror's frame, and the bulbs round it like a dressing room's
    const { x, z0, z1, y0, y1 } = GLASS;
    const mid = (z0 + z1) / 2;
    const G = (key, h, d, y, z, deep = 1.1) => kit.box(key, deep, h, d, x - 0.35 + deep / 2, y, z);
    G('gold', 1.1, z1 - z0 + 2.2, y1 + 0.55, mid);
    G('gold', 0.7, z1 - z0 + 2.2, y0 - 0.35, mid);
    for (const z of [z0 - 0.55, z1 + 0.55]) G('gold', y1 - y0 + 1.6, 1.1, (y0 + y1) / 2, z);
    for (let z = z0 + 1; z <= z1; z += 3.25) kit.add('lamp', new THREE.SphereGeometry(0.42, 10, 8).translate(x + 0.95, y1 + 0.6, z), 0xffe9c0);
    for (const z of [z0 - 0.55, z1 + 0.55]) for (let y = 4; y < y1 - 1; y += 3.2) kit.add('lamp', new THREE.SphereGeometry(0.42, 10, 8).translate(x + 0.95, y, z), 0xffe9c0);

    // …and what it sees through the archway: the hall, warm and out of focus. (Only the mirror does:
    // you've got the real thing)
    const c = canvas(128, 128);
    const g = c.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 0, 128);
    gr.addColorStop(0, '#3a1c14');
    gr.addColorStop(0.55, '#6a2f1c');
    gr.addColorStop(1, '#2c0c10');
    g.fillStyle = gr;
    g.fillRect(0, 0, 128, 128);
    const D = ['#ffd58a', '#ff7ac8', '#ffb45a', '#ffe9c0', '#e0524a'];
    for (let i = 0; i < 34; i++) {
      g.globalAlpha = 0.16 + (i % 5) * 0.05;
      g.fillStyle = D[i % D.length];
      g.beginPath();
      g.arc((i * 47) % 128, 12 + ((i * 29) % 78), 3 + (i % 4) * 2, 0, TAU);
      g.fill();
    }
    this.outside = new THREE.Mesh(new THREE.PlaneGeometry(DOOR_W + 1, DOOR_H + 1).rotateY(NORTH).translate(0, DOOR_H / 2, -0.6), new THREE.MeshBasicMaterial({ map: tex(c) }));
    this.outside.visible = false;
    this.scene.add(this.outside);
  }

  /** A little sign: brass round the edge, on a wall. n: which one (SIGN). */
  sign(kit, n, x, y, z, yaw, w = 11) {
    const h = w / 4;
    const m = placed(x, y, z, yaw);
    kit.box('gold', w + 0.5, h + 0.5, 0.3, 0, 0, 0, undefined, m);
    this.signs.push(card(w, h, [(n % 2) * 512, Math.floor(n / 2) * 128, 512, 128], [1024, 512], placed(0, 0, 0.17).premultiply(m)));
  }

  // ---------- 💈 the counter under the glass, and the chair ----------
  barber(kit) {
    const { x0, x1, z0, z1, top } = COUNTER;
    const w = z1 - z0;
    const z = (z0 + z1) / 2;
    const d = x1 - x0;
    kit.box('wood', d - 0.6, top - 0.5, w, x0 + (d - 0.6) / 2, (top - 0.5) / 2, z);
    for (let i = 0; i < 6; i++) {
      const cz = z0 + (w * (i + 0.5)) / 6;
      kit.box('panel', 0.12, top - 2, w / 6 - 0.6, x1 - 0.55, top / 2 - 0.1, cz);
      kit.add('gold', new THREE.SphereGeometry(0.16, 8, 6).translate(x1 - 0.4, top - 1.8, cz));
    }
    kit.box('marble', d + 0.2, 0.5, w + 0.4, x0 + d / 2, top - 0.25, z);
    // two steps up the back, so the heads behind see over the ones in front
    kit.box('marble', 3.9, 0.9, w, x0 + 1.95, top + 0.45, z);
    kit.box('marble', 1.95, 0.9, w, x0 + 0.98, top + 1.35, z);
    kit.box('gold', 0.08, 0.14, w, x0 + 3.93, top + 0.82, z);
    kit.box('gold', 0.08, 0.14, w, x0 + 1.98, top + 1.72, z);
    this.sign(kit, 0, GLASS.x + 0.5, GLASS.y1 + 3.6, -52, EAST, 15);

    // the chair, pumped right up: buttoned leather, chrome, a footrest
    const [cx, cz] = CHAIR;
    const soft = (sx, sy, sz, x, y, zz, tilt = 0) => kit.add('leather', new RoundedBoxGeometry(sx, sy, sz, 3, Math.min(sx, sy, sz) * 0.32).rotateZ(tilt).translate(x, y, zz));
    const G = (geo) => kit.add('gold', geo);
    G(new THREE.CylinderGeometry(2.3, 2.6, 0.5, 28).translate(cx, 0.35, cz));
    G(new THREE.CylinderGeometry(0.75, 0.9, 3.2, 18).translate(cx, 2, cz));
    kit.box('iron', 3.4, 0.4, 3.6, cx, 3.6, cz);
    soft(4, 1.2, 4, cx, 4.3, cz);
    soft(1, 5.6, 3.9, cx + 2.5, 7.4, cz, -0.13);
    soft(0.9, 1.5, 2.2, cx + 3, 11.1, cz, -0.13);
    for (const s of [-1, 1]) {
      soft(3.4, 0.6, 0.8, cx + 0.2, 6.8, cz + s * 2.35);
      G(new THREE.CylinderGeometry(0.18, 0.18, 2.3, 8).translate(cx - 0.9, 5.6, cz + s * 2.35));
      G(new THREE.CylinderGeometry(0.18, 0.18, 2.3, 8).translate(cx + 1.4, 5.6, cz + s * 2.35));
    }
    G(new THREE.CylinderGeometry(0.16, 0.16, 3.2, 8).rotateZ(-0.7).translate(cx - 2.6, 2.7, cz));
    kit.box('iron', 1.5, 0.25, 2.8, cx - 3.6, 1.5, cz);
    this.ware({ kind: 'chair', box: box3(cx, 6.5, cz, 6, 11, 6) });
    this.blobs.push([cx, 0.13, cz, 9, 8]);
  }

  // ---------- 👕 the east wall and the stage in front of it; 🎩 the hat wall; ✋ the shelf by the mirror ----------
  rails(kit) {
    const rod = (x, y, za, zb) => {
      kit.add('gold', new THREE.CylinderGeometry(0.16, 0.16, zb - za, 10).rotateX(Math.PI / 2).translate(x, y, (za + zb) / 2));
      const n = Math.max(2, Math.ceil((zb - za) / 9) + 1);
      for (let i = 0; i < n; i++) kit.add('gold', new THREE.CylinderGeometry(0.12, 0.12, E_FACE - x, 8).rotateZ(Math.PI / 2).translate((x + E_FACE) / 2, y, za + 0.4 + ((zb - za - 0.8) * i) / (n - 1)));
    };
    // a cream velvet back to hang it all against would be too easy: walnut, and a strip of light
    for (const [za, zb] of [[-52.4, -25], [-24.2, -3.4]]) {
      kit.box('wood', 0.3, 21, zb - za, E_FACE - 0.85, 13.2, (za + zb) / 2);
      kit.box('gold', 0.5, 0.35, zb - za + 0.4, E_FACE - 0.9, 23.9, (za + zb) / 2);
      kit.box('lamp', 0.5, 0.25, zb - za - 1, E_FACE - 1.25, 23.5, (za + zb) / 2, 0xffdfae);
    }
    rod(39.8, 21.8, -52.2, -25.2);
    rod(39.8, 10.6, -52.2, -25.2);
    rod(39.8, 21.2, -24, -3.6);
    // the shoes, on a shelf that leans to you
    for (const y of [8.2]) {
      kit.box('wood', 3.8, 0.4, 20.4, 41, y, -13.8);
      kit.box('gold', 0.2, 0.5, 20.4, 39, y + 0.1, -13.8);
    }
    kit.box('wood', 4.2, 1, 48.8, 41, 0.6, -27.9);
    this.sign(kit, 5, E_FACE - 0.6, 27.2, -30, WEST, 13);

    // the stage
    const { x0, x1, z0, z1, top } = STAGE;
    const sx = (x0 + x1) / 2;
    const sz = (z0 + z1) / 2;
    kit.box('wood', x1 - x0, top - 0.2, z1 - z0, sx, (top - 0.2) / 2, sz);
    kit.box('velvet', x1 - x0 - 0.5, 0.2, z1 - z0 - 0.5, sx, top - 0.1, sz);
    kit.box('gold', x1 - x0 + 0.2, 0.18, z1 - z0 + 0.2, sx, top - 0.3, sz);
    kit.box('lamp', x1 - x0 + 0.1, 0.12, z1 - z0 + 0.1, sx, 0.22, sz, 0xffb27a);

    // 🎩
    for (const y of HAT_SHELVES) {
      kit.box('wood', 25.6, 0.45, 4, -26, y, S_FACE - 2);
      kit.box('gold', 25.8, 0.16, 0.12, -26, y, S_FACE - 4.05);
      kit.box('lamp', 24.8, 0.12, 0.2, -26, y - 0.3, S_FACE - 3.6, 0xffdfae);
    }
    for (const x of [-38.7, -13.3]) kit.box('wood', 0.5, 20.4, 4.1, x, 11.2, S_FACE - 2);
    kit.box('wood', 26, 1, 4.4, -26, 21.7, S_FACE - 2);
    kit.box('wood', 25.6, 2.2, 4, -26, 1.2, S_FACE - 2);
    this.sign(kit, 1, -26, 24.6, S_FACE - 1.6, NORTH, 10);
    // ✋
    for (const y of HELD_SHELVES) {
      kit.box('wood', 3.2, 0.4, 10, W_FACE + 2.2, y, -7.3);
      kit.box('gold', 0.12, 0.16, 10, W_FACE + 3.85, y, -7.3);
    }
    for (const z of [-12.2, -2.4]) kit.box('wood', 3.2, 16.6, 0.4, W_FACE + 2.2, 8.4, z);
    this.sign(kit, 7, W_FACE + 1.4, 18.6, -7.3, EAST, 9);
  }

  // ---------- 😎 ⛓️ the glass cases ----------
  isles(kit) {
    const glass = (w, h, d, x, y, z) => this.clear.push(plain(new THREE.BoxGeometry(w, h, d).translate(x, y, z), [0.75, 0.88, 0.92], 0.04, 0.1));
    for (const { x, z, w, d } of ISLES) {
      kit.box('wood', w - 0.8, 0.8, d - 0.8, x, 0.4, z);
      kit.box('panel', w, CASE_TOP - 1.4, d, x, CASE_TOP / 2 + 0.1, z);
      kit.box('gold', w + 0.3, 0.3, d + 0.3, x, CASE_TOP - 0.5, z);
      kit.box('velvet', w - 0.1, 0.4, d - 0.1, x, CASE_TOP - 0.2, z);
      const gh = CASE_GLASS;
      const y = CASE_TOP + gh / 2;
      glass(w, gh, 0.06, x, y, z + d / 2 - 0.05);
      glass(w, gh, 0.06, x, y, z - d / 2 + 0.05);
      for (const s of [-1, 1]) glass(0.06, gh, d, x + s * (w / 2 - 0.05), y, z);
      glass(w, 0.06, d, x, CASE_TOP + gh, z);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) kit.box('gold', 0.16, gh, 0.16, x + sx * (w / 2 - 0.05), y, z + sz * (d / 2 - 0.05));
      for (const sz of [-1, 1]) {
        kit.box('gold', w + 0.1, 0.16, 0.16, x, CASE_TOP + gh, z + sz * (d / 2 - 0.05));
        kit.box('lamp', w - 0.6, 0.08, 0.1, x, CASE_TOP + gh - 0.15, z + sz * (d / 2 - 0.2), 0xfff0d0);
      }
      for (const sx of [-1, 1]) kit.box('gold', 0.16, 0.16, d, x + sx * (w / 2 - 0.05), CASE_TOP + gh, z);
      this.blobs.push([x, 0.17, z, w + 5, d + 5]);
    }
  }

  // ---------- 🚪 your wardrobe: a big old walnut one, doors open ----------
  robe(kit) {
    const { x0, x1, z, back, top } = ROBE;
    const w = x1 - x0;
    const cx = (x0 + x1) / 2;
    const d = z - back;
    const cz = (z + back) / 2;
    kit.box('wood', w, top, 0.4, cx, top / 2, back + 0.2);
    for (const x of [x0 + 0.3, x1 - 0.3]) kit.box('wood', 0.6, top, d, x, top / 2, cz);
    kit.box('wood', w + 1.4, 1.5, d + 0.9, cx, top + 0.6, cz + 0.2);
    kit.box('gold', w + 1.5, 0.25, d + 1, cx, top - 0.1, cz + 0.2);
    kit.box('wood', w, 1.4, d, cx, 0.7, cz);
    for (const y of ROBE_SHELVES) kit.box('wood', w - 1, 0.35, d - 0.5, cx, y, cz - 0.1);
    kit.add('gold', new THREE.CylinderGeometry(0.16, 0.16, w - 1, 10).rotateZ(Math.PI / 2).translate(cx, 25.2, cz));
    kit.box('lamp', w - 1.4, 0.16, 0.16, cx, top - 0.5, z - 0.6, 0xffe2b4);
    // the doors, folded right back against the wall, and on them four frames: the looks you've saved
    for (const x of [x0 - 2.75, x1 + 2.75]) {
      kit.box('wood', 5.2, top - 1.6, 0.5, x, top / 2 + 0.6, N_FACE + 1.1);
      kit.box('panel', 4.6, top - 2.4, 0.1, x, top / 2 + 0.6, N_FACE + 1.4);
    }
    this.sign(kit, 3, cx, top + 3.8, N_FACE + 0.9, 0, 13);
    this.framed = [];
    for (const [i, [x, y, fz]] of FRAMES.entries()) {
      kit.box('gold', 4.4, 4.4, 0.3, x, y, fz + 0.1);
      this.framed.push(card(3.9, 3.9, [(i % 2) * 256, (i >> 1) * 256, 256, 256], [512, 512], placed(x, y, fz + 0.27)));
      kit.box('gold', 3.9, 1.2, 0.3, x, y - PLATE, fz + 0.1);
      this.signs.push(card(3.6, 0.9, [0, 384, 512, 128], [1024, 512], placed(x, y - PLATE, fz + 0.27)));
      this.ware({ kind: 'outfit', i, box: box3(x, y, fz, 4.6, 4.6, 1.2) });
      this.ware({ kind: 'save', i, box: box3(x, y - PLATE, fz, 4.2, 1.5, 1.2) });
    }
    this.blobs.push([cx, 0.13, z + 0.5, w + 4, 5]);
  }

  // ---------- 🖋️ the tattoo corner ----------
  inkCorner(kit) {
    const z = N_FACE + 0.75;
    kit.box('lacquer', 22.6, 9.4, 0.3, 31.8, 15.6, z);
    kit.box('gold', 23, 0.3, 0.4, 31.8, 20.4, z);
    kit.box('gold', 23, 0.3, 0.4, 31.8, 10.8, z);
    this.sign(kit, 2, 31.8, 23.6, N_FACE + 0.9, 0, 8);
    // the couch, an armrest out for the arm in question, his stool, his lamp and his inks
    const soft = (sx, sy, sz, x, y, zz, tilt = 0) => kit.add('leather', new RoundedBoxGeometry(sx, sy, sz, 3, 0.4).rotateZ(tilt).translate(x, y, zz));
    soft(9, 1.2, 4.2, 31, 5, -60.5);
    soft(5, 1.1, 4.2, 37.2, 6.4, -60.5, 0.62);
    soft(3.6, 0.8, 1.4, 31.5, 6.6, -57);
    kit.box('iron', 8, 0.5, 2.4, 32, 4.1, -60.5);
    for (const x of [29, 35]) {
      kit.add('iron', new THREE.CylinderGeometry(0.5, 0.6, 3.4, 12).translate(x, 2.2, -60.5));
      kit.add('gold', new THREE.CylinderGeometry(1.5, 1.7, 0.4, 20).translate(x, 0.3, -60.5));
    }
    kit.add('gold', new THREE.CylinderGeometry(0.16, 0.16, 4.8, 8).translate(31.5, 3.8, -57));
    stool(kit, 27.6, 0.1, -55.6, 0.62);
    kit.box('iron', 3.2, 0.25, 2.4, 40.5, 6.2, -56.4);
    kit.box('iron', 3.2, 0.25, 2.4, 40.5, 2.6, -56.4);
    for (const [x, zz] of [[39.1, -57.4], [41.9, -57.4], [39.1, -55.4], [41.9, -55.4]]) kit.add('gold', new THREE.CylinderGeometry(0.09, 0.09, 6.4, 6).translate(x, 3.2, zz));
    [0x101014, 0xc0182a, 0x1f7a4a, 0x2d5aa8, 0xe0b45c].forEach((c, i) => kit.add('paint', new THREE.CylinderGeometry(0.22, 0.26, 0.9, 12).translate(39.4 + i * 0.55, 6.8, -56.9), c));
    kit.add('gold', new THREE.CylinderGeometry(0.1, 0.1, 9, 8).translate(24.2, 4.6, -62.4));
    kit.add('gold', new THREE.CylinderGeometry(1, 1.2, 0.3, 16).translate(24.2, 0.25, -62.4));
    kit.add('gold', new THREE.CylinderGeometry(0.1, 0.1, 4.6, 8).rotateZ(-1.1).translate(26.2, 10, -62.4));
    kit.add('iron', new THREE.ConeGeometry(1.1, 1.3, 18, 1, true).translate(28.2, 10.7, -62.4));
    kit.add('lamp', new THREE.SphereGeometry(0.5, 10, 8).translate(28.2, 10.4, -62.4), 0xfff2d8);
    this.blobs.push([33, 0.13, -60, 16, 9]);
  }

  // ---------- 🧾 the till ----------
  till(kit) {
    const { x, z, w } = TILL;
    barCounter(kit, frame(x, 0, z, 0, -1), w);
    // (low enough that you see the man's face over it)
    kit.box('iron', 4.2, 0.3, 2.2, x, 10.7, z + 0.4);
    kit.box('lacquer', 4.3, 2.6, 0.4, x, 12.1, z + 0.4);
    this.sign(kit, 4, x, 27, S_FACE - 0.6, NORTH, 8);
    // bolts of cloth behind him, and a tape measure's worth of pins
    kit.box('wood', 14, 0.4, 2.6, x, 18.4, S_FACE - 1.3);
    [0x8a1424, 0x2d5aa8, 0xe0b45c, 0x1f5a3a, 0xd8d0c0, 0x4a2a6a, 0x15111c].forEach((c, i) =>
      kit.add('paint', new THREE.CylinderGeometry(0.75, 0.75, 1.9, 16).rotateX(Math.PI / 2).translate(x - 5.7 + i * 1.9, 19.4, S_FACE - 1.4), c)
    );
    this.ware({ kind: 'till', box: box3(x, 11.9, z, 4.6, 3.2, 2.6) });
    this.blobs.push([x, 0.13, z - 1.5, w + 4, 7]);
  }

  /** What you can't walk through (room units, for immerse()). */
  get colliders() {
    return COLLIDERS;
  }

  // ---------- 🧺 the stock ----------
  ware(w) {
    w.box ??= w.bit?.box;
    this.wares.push(w);
    return w;
  }
  /** One thing for sale on its stand: m puts it there. tag: [x, y, z, yaw] of its price. */
  sell(what, s, m, { lot = 'm', tag = null } = {}) {
    const w = this.ware({ ...what, bit: this.lots[lot].add(s.geo, m) });
    for (const c of s.clear || []) {
      const g = c.clone().applyMatrix4(m);
      g.computeBoundingBox();
      w.box.union(g.boundingBox); // (a martini's mostly glass: that's what you point at)
      this.clear.push(g);
    }
    if (tag) this.tag(w, tag);
    return w;
  }
  tag(w, [x, y, z, yaw]) {
    const n = (w.cell = this.cards.length);
    w.card = Math.abs(Math.sin(yaw)) > 0.5 ? box3(x, y, z, 0, 0.875, 1.75) : box3(x, y, z, 1.75, 0.875, 0); // (point at the price and that's the thing you mean)
    this.cards.push(card(1.75, 0.875, [(n % 8) * TAG[0], (n >> 3) * TAG[1], ...TAG], TAGS, placed(x, y, z, yaw)));
  }
  *stock() {
    const k = AV_K * 0.55;
    const base = (key, value, name) => ({ kind: 'base', key, value, name });

    // 💈 hair on the back row, beards and faces in front of it
    for (const [i, [id, name]] of BASE.hair.entries()) {
      const her = ['long', 'bun', 'ponytail'].includes(id);
      const s = yield* statue({ sex: her ? 'f' : 'm', hair: id, hairColor: '#6b4423', face: 'cool' }, { only: /^(head|eyes|brows|h_)/ });
      s.geo = necked(above(s.geo, 1.57), 1.57, BASE.skin[1]);
      const { at, tag } = PLACE.hair(i);
      this.sell(base('hair', id, name), s, placed(...at, EAST, k).multiply(placed(0, -1.57, 0)), { lot: her ? 'f' : 'm', tag });
      yield;
    }
    const mids = [...BASE.facial.map(([id, name]) => ['facial', id, name]), ...BASE.face.map(([id, name]) => ['face', id, name])];
    for (const [i, [key, id, name]] of mids.entries()) {
      const s = yield* statue({ hair: 'buzz', hairColor: '#1c120c', skin: key === 'face' ? '#c68642' : '#f1c27d', facial: 'none', face: 'cool', [key]: id }, { only: /^(head|eyes|brows|h_)/ });
      s.geo = necked(above(s.geo, 1.57), 1.57, key === 'face' ? '#c68642' : '#f1c27d');
      const { at, tag } = PLACE.mids(i);
      this.sell(base(key, id, name), s, placed(...at, EAST, k).multiply(placed(0, -1.57, 0)), { tag });
      yield;
    }
    // a hand in every skin, a bottle of every colour
    for (const [i, skin] of BASE.skin.entries()) {
      const s = yield* statue({ skin }, { only: /^hands/ });
      if (ready()) s.geo = cut(s.geo, ((p) => (v) => p[v * 3] > 0)(s.geo.attributes.position.array));
      s.geo.computeBoundingBox();
      const c = s.geo.boundingBox.getCenter(new THREE.Vector3());
      const low = s.geo.boundingBox.max.y;
      const { at, tag } = PLACE.front(i);
      this.sell(base('skin', skin, `Skin ${i + 1}`), s, placed(...at, EAST, AV_K * 0.85).multiply(new THREE.Matrix4().makeRotationZ(Math.PI)).multiply(placed(-c.x, -low, -c.z)), { tag });
      yield;
    }
    for (const [i, color] of BASE.hairColor.entries()) {
      const { at, tag } = PLACE.front(i + 6);
      const geo = sew([
        plain(new THREE.CylinderGeometry(0.42, 0.46, 1.1, 18).translate(0, 0.55, 0), rgb(color), 0.25),
        plain(new THREE.CylinderGeometry(0.2, 0.4, 0.3, 18).translate(0, 1.25, 0), rgb(color), 0.25),
        plain(new THREE.CylinderGeometry(0.22, 0.22, 0.4, 14).translate(0, 1.55, 0), rgb('#d9ab52'), 0.26, 1),
      ]);
      this.sell(base('hairColor', color, `Hair dye ${i + 1}`), { geo }, placed(...at), { tag });
    }
    yield;

    // 👕 the rails: half the outfits on hangers, the grand ones on the stage behind you
    const by = (slot) => CATALOG.filter((c) => c.slot === slot);
    const item = (c) => ({ kind: 'item', id: c.id, slot: c.slot });
    const spare = []; // [item, its geometry]: one more of each, for your wardrobe
    const hanger = (x, y, z, wide) =>
      [
        new THREE.CylinderGeometry(0.09, 0.09, wide, 6).rotateX(Math.PI / 2).translate(x, y - 1.1, z),
        new THREE.CylinderGeometry(0.06, 0.06, 1.2, 6).translate(x, y - 0.5, z),
      ].map((g) => plain(g, rgb('#6a4526'), 0.5));
    const thread = (x, ya, yb, z) => plain(new THREE.CylinderGeometry(0.03, 0.03, yb - ya, 5).translate(x, (ya + yb) / 2, z), rgb('#c9a26a'), 0.8);
    let n = 0;
    for (const c of by('top')) {
      const s = yield* onShow(c);
      yield;
      if (!GRAND.includes(c.id)) {
        const { at, tag } = PLACE.rail(n++);
        const s2 = { geo: sew([s.geo.clone().applyMatrix4(placed(...at, WEST, AV_K)), ...hanger(39.8, 21.8, at[2], 3.4), thread(38.42, 13.9, 15.4, at[2])]) };
        this.sell(item(c), s2, new THREE.Matrix4(), { tag });
      }
      spare.push([c, s]);
    }
    yield;
    for (const [i, id] of GRAND.entries()) {
      const s = yield* statue({ sex: id === 'sequin' ? 'f' : 'm', top: id, skin: DUMMY, shirt: '#f4f1ea', pants: '#1f1f24', shoes: '#0a0a0a', face: 'cool' }, { only: /^(?!brows)/ }, (a) => {
        a.armL.g.rotation.set(i % 2 ? -0.25 : 0.1, 0, -0.2);
        a.armR.g.rotation.set(i % 2 ? 0.15 : -0.3, 0, 0.22);
        a.head.rotation.y = i % 2 ? 0.3 : -0.25;
      });
      blind(s.geo, DUMMY);
      const { at: [x, y, z], tag } = PLACE.stage(i);
      this.sell({ kind: 'item', id, slot: 'top' }, s, placed(x, y + SOLE * AV_K, z, WEST, AV_K), { lot: id === 'sequin' ? 'f' : 'm', tag });
      const post = plain(new THREE.CylinderGeometry(0.07, 0.07, 4.9, 6).translate(STAGE.x0 + 0.35, STAGE.top + 2.4, z), rgb('#d9ab52'), 0.28, 1);
      this.lots.m.add(post);
      this.blobs.push([x, y + 0.04, z, 5, 5]);
      yield;
    }
    for (const [i, color] of BASE.pants.entries()) {
      const s = yield* statue({ pants: color }, { only: /^trousers/ });
      const { at, tag } = PLACE.pants(i);
      s.geo = sew([lined(s.geo).applyMatrix4(placed(...at, WEST, AV_K * 0.92)), thread(38.4, 9.6, 11, at[2])]);
      this.sell(base('pants', color, `Trousers ${i + 1}`), s, new THREE.Matrix4(), { tag });
      yield;
    }
    for (const [i, color] of BASE.shirt.entries()) {
      const s = yield* statue({ top: 'tshirt', shirt: color }, { only: GARMENT }, armsOut(0.12, 0.12));
      const { at, tag } = PLACE.shirt(i);
      s.geo = sew([lined(s.geo).applyMatrix4(placed(...at, WEST, AV_K * 0.66)), ...hanger(39.8, 21.2, at[2], 2.2), thread(38.95, 15.9, 17, at[2])]);
      this.sell(base('shirt', color, `Shirt colour ${i + 1}`), s, new THREE.Matrix4(), { tag });
      yield;
    }
    for (const [i, color] of BASE.shoes.entries()) {
      const s = yield* statue({ shoes: color }, { only: /^shoes/ });
      const { at, tag } = PLACE.shoes(i);
      this.sell(base('shoes', color, `Shoes ${i + 1}`), s, placed(...at, WEST, AV_K * 0.95).multiply(placed(0, SOLE + 0.1, 0)), { tag });
    }
    yield;

    // 🎩 hats, 😎 glasses, ⛓️ necks, ✋ held, 🦸 backs, 🖋️ ink
    // (which way each kind faces, and how big it is there)
    const stands = { hat: [NORTH, 3.5], glasses: [0, 3.6], neck: [0, 3.4], held: [EAST, 3], back: [NORTH, 3.7], tattoo: [0, 1] };
    for (const [slot, [yaw, size]] of Object.entries(stands))
      for (const [i, c] of by(slot).entries()) {
        const s = yield* onShow(c);
        const { at, tag } = PLACE[slot](i);
        this.sell(item(c), { geo: s.geo.clone(), clear: s.clear }, placed(...at, yaw, size), { tag });
        spare.push([c, s]);
        if (slot === 'back') {
          const [x] = at;
          const G = (g, col, r, me) => this.lots.m.add(plain(g, rgb(col), r, me));
          G(new THREE.CylinderGeometry(0.22, 0.22, 8.4, 10).translate(x, 4.2, -65.2), '#d9ab52', 0.28, 1);
          G(new THREE.CylinderGeometry(1.7, 1.9, 0.4, 24).translate(x, 0.3, -65.2), '#d9ab52', 0.28, 1);
          this.blobs.push([x, 0.13, -65.2, 6, 5]);
        }
        yield;
      }

    // 🪆 the tailor's pattern dolls, on his counter: how you're built
    const doll = function* (look) {
      const s = yield* statue({ top: 'tshirt', shirt: CREAM, pants: '#4a3a30', shoes: '#2a1a12', skin: DUMMY, face: 'cool', ...look }, { only: /^(?!brows)/, near: look.build === 'big' }, armsOut(0.15, 0.15));
      blind(s.geo, DUMMY);
      return s;
    };
    const dk = AV_K * 0.52;
    const stand = ([x, y, z]) => placed(x, y + SOLE * dk, z, NORTH, dk);
    for (const [i, [id, name]] of BASE.build.entries()) {
      const { at, tag } = PLACE.build(i);
      this.sell(base('build', id, name), yield* doll({ build: id }), stand(at), { tag });
      yield;
    }
    for (const [i, [id, name]] of BASE.sex.entries()) {
      const { at, tag } = PLACE.sex(i);
      const [x, y] = at;
      const one = function* (sex, m) {
        const s = yield* doll({ sex, hair: sex === 'f' ? 'bun' : 'short', hairColor: '#4a3020' });
        return [s, m];
      };
      const w = { ...base('sex', id, name) };
      if (id === 'auto') {
        // (one of each, back to back: whichever suits)
        const [a, ma] = yield* one('m', placed(x + 0.3, y + SOLE * dk * 0.8, TILL.z - 0.2, NORTH, dk * 0.8));
        const [b, mb] = yield* one('f', placed(x - 0.4, y + SOLE * dk * 0.8, TILL.z - 0.9, NORTH, dk * 0.8));
        const bit = this.lots.m.add(a.geo, ma);
        const more = this.lots.f.add(b.geo, mb);
        this.tag(this.ware({ ...w, bit, more, box: bit.box.clone().union(more.box) }), tag);
      } else this.sell(w, ...(yield* one(id, stand(at))), { lot: id, tag });
      yield;
    }

    // 🚪 and one more of everything, for your wardrobe: only what's yours is ever drawn (owned())
    const rows = { hat: 0, glasses: 0, held: 0, neck: 0, back: 0, top: 0 };
    for (const [c, s] of spare) {
      if (c.slot === 'tattoo') continue; // (that one you're wearing for good)
      const n = rows[c.slot]++;
      // (nearly edge on, like in anybody's wardrobe, or they're in each other's sleeves)
      const [yaw, size] = { top: [1.25, c.id === 'bathrobe' ? 2.8 : 3.7], hat: [0, 2.75], glasses: [0, 2.6], held: [0, 2.1], neck: [0, 2.7], back: [NORTH, 1.25] }[c.slot];
      const m = placed(...hung(c.slot, n, c.id).at, yaw, size);
      let geo = s.clear.length ? sew([s.geo, ...s.clear]) : s.geo; // (in here a martini glass can be a solid one)
      if (c.slot === 'hat' || c.slot === 'glasses') {
        // (off its stand, and down onto the shelf)
        geo = bare(geo, STAND);
        geo.computeBoundingBox();
        geo.translate(0, -geo.boundingBox.min.y, 0);
      }
      this.ware({ kind: 'mine', id: c.id, slot: c.slot, bit: this.lots.mine.add(geo, m) });
      yield;
    }
    yield* this.opening();
  }
  /** Everything's cut: sewn together, one lot at a time, and the shop's open. */
  *opening() {
    for (const [name, lot] of Object.entries(this.lots)) {
      yield* lot.build(this.scene, name === 'mine' ? 'wardrobe' : 'stock');
      yield;
    }
    yield* this.stocked();
  }

  // what's written on things, the glass, and the man himself
  *stocked() {
    const mesh = (geos, mat, order = 0) => {
      const m = new THREE.Mesh(geos[0].attributes.finish ? sew(geos) : mergeGeometries(geos, false), mat);
      geos.forEach((g) => g.dispose());
      m.matrixAutoUpdate = false;
      m.renderOrder = order;
      this.scene.add(m);
      return m;
    };
    // the price tags
    this.tagC = canvas(...TAGS);
    this.tagT = tex(this.tagC);
    mesh(this.cards, printed(this.tagT));
    this.said = [];
    // the signs
    const c = canvas(1024, 512);
    const g = c.getContext('2d');
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    SIGN.forEach((t, i) => {
      const x = (i % 2) * 512;
      const y = Math.floor(i / 2) * 128;
      const small = i === 6;
      g.fillStyle = small ? '#e8c878' : '#2a0c16';
      g.fillRect(x, y, 512, 128);
      g.fillStyle = small ? '#2a1408' : '#ffe2ac';
      g.font = `700 ${t.length > 14 ? 44 : 60}px ${FONT}`;
      g.fillText(t, x + 256, y + 68, 480);
    });
    const signT = tex(c);
    mesh(this.signs, printed(signT));
    yield;
    // the four frames on the wardrobe's doors
    this.faceC = canvas(512, 512);
    this.faceT = tex(this.faceC);
    for (let i = 0; i < 4; i++) this.picture(i, null);
    mesh(this.framed, printed(this.faceT));
    // the soft shadows
    const s = canvas(64, 64);
    const q = s.getContext('2d');
    const gr = q.createRadialGradient(32, 32, 4, 32, 32, 32);
    gr.addColorStop(0, 'rgba(0,0,0,0.75)');
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    q.fillStyle = gr;
    q.fillRect(0, 0, 64, 64);
    const blob = mesh(
      this.blobs.map(([x, y, z, w, d]) => new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2).translate(x, y + 0.04, z)),
      new THREE.MeshBasicMaterial({ map: tex(s), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })
    );
    blob.renderOrder = 1;
    // everything you see through, in one go
    mesh(this.clear, new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: 0.16, roughness: 0.05, metalness: 0.2, depthWrite: false }), 2);
    // the till's screen
    this.tillC = canvas(512, 320);
    this.tillT = tex(this.tillC, false);
    const { x, z } = TILL;
    mesh([new THREE.PlaneGeometry(4, 2.4).rotateY(NORTH).translate(x, 12.1, z + 0.18)], printed(this.tillT));
    this.receipt([], 0);
    yield;
    // 🧵 the tailor (a real one: he breathes, and turns to whoever's in the shop), and what he has to say
    this.man = yield* avatarBits(TAILOR);
    this.man.root.scale.setScalar(AV_K);
    this.man.root.position.set(TAILOR_AT[0], SOLE * AV_K + 0.05, TAILOR_AT[1]);
    this.man.root.rotation.y = NORTH;
    this.scene.add(this.man.root);
    this.ware({ kind: 'tailor', box: box3(TAILOR_AT[0], 13.5, TAILOR_AT[1], 4, 6, 3) });
    this.sayC = canvas(640, 256);
    this.sayT = tex(this.sayC, false);
    this.bubble = new THREE.Mesh(new THREE.PlaneGeometry(9.4, 3.76), new THREE.MeshBasicMaterial({ map: this.sayT, transparent: true, toneMapped: false, depthWrite: false }));
    this.bubble.position.set(TAILOR_AT[0], 20, TAILOR_AT[1] - 0.6);
    this.bubble.renderOrder = 4;
    this.bubble.visible = false;
    this.scene.add(this.bubble);
    this.cards = this.signs = this.framed = this.blobs = this.clear = null;
    yield;
    // what's written on it all, written, and up to the graphics card a sheet at a time while nobody's looking
    // (the price tags are 40 ms on their own: not on the frame you walk in)
    this.onStocked?.();
    for (const t of [this.tagT, signT, this.faceT, this.tillT, this.sayT]) {
      yield;
      this.renderer.initTexture?.(t);
    }
    yield;
    this.primed = undefined; // (the casino can get its shaders ready now, and draw it)
  }

  // ---------- what's written on things (redrawn only when it changes) ----------
  /** Every price tag: say(ware) → [the name, the price, 'worn' | 'try' | 'own' | 'lock' | 'free' | '']. */
  tags(say) {
    if (!this.tagC) return;
    const g = this.tagC.getContext('2d');
    let any = false;
    for (const w of this.wares) {
      if (w.cell == null) continue;
      const [name, price, how] = say(w);
      const key = `${name}|${price}|${how}`;
      if (this.said[w.cell] === key) continue;
      this.said[w.cell] = key;
      any = true;
      const x = (w.cell % 8) * TAG[0];
      const y = (w.cell >> 3) * TAG[1];
      const [paper, ink] = { worn: ['#d9f2dc', '#0f5a2a'], try: ['#ffe39a', '#7a3a00'], own: ['#e6ecf5', '#28405f'], lock: ['#cfc6c0', '#5a4a44'] }[how] || ['#fbf4e2', '#4a1420'];
      g.fillStyle = paper;
      g.fillRect(x, y, ...TAG);
      g.strokeStyle = ink;
      g.lineWidth = 2;
      g.strokeRect(x + 3, y + 3, TAG[0] - 6, TAG[1] - 6);
      g.fillStyle = ink;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = `600 15px ${FONT}`;
      g.fillText(name, x + 64, y + 18, 112);
      g.font = `700 23px ${FONT}`;
      g.fillText(price, x + 64, y + 42, 114);
    }
    if (any) this.tagT.needsUpdate = true;
  }
  /** The till: [[name, '$350', why not], …], the total ('': you can't have any of it yet), and what's in your wallet. */
  receipt(rows, total, foot = '') {
    const key = JSON.stringify([rows, total, foot]);
    if (!this.tillC || key === this.rung) return;
    this.rung = key;
    const g = this.tillC.getContext('2d');
    g.fillStyle = '#0c1410';
    g.fillRect(0, 0, 512, 320);
    g.textBaseline = 'middle';
    g.fillStyle = '#8fe0a8';
    if (!rows.length) {
      g.textAlign = 'center';
      g.font = `700 40px ${FONT}`;
      g.fillText('🧾 NOTHING YET', 256, 120, 470);
      g.font = `24px ${FONT}`;
      g.fillText('Put something on, then pay here.', 256, 185, 480);
    } else {
      g.font = `26px ${FONT}`;
      const line = Math.min(38, 208 / rows.length); // (one of everything on is seven)
      rows.forEach(([name, price, why], i) => {
        const y = 28 + i * line;
        g.fillStyle = why ? '#c08a7a' : '#d8f5df';
        g.textAlign = 'left';
        g.fillText(why ? `${name} · ${why}` : name, 22, y, 340);
        g.textAlign = 'right';
        g.fillText(price, 490, y, 120);
      });
      g.fillStyle = '#ffe08a';
      g.font = `700 ${total ? 46 : 34}px ${FONT}`;
      g.textAlign = total ? 'left' : 'center';
      g.fillText(total ? 'PAY' : 'NOTHING TO PAY YET', total ? 22 : 256, 252, 470);
      g.textAlign = 'right';
      if (total) g.fillText(total, 490, 252, 360);
    }
    g.fillStyle = '#8fe0a8';
    g.textAlign = 'center';
    g.font = `22px ${FONT}`;
    g.fillText(foot, 256, 298, 480);
    this.tillT.needsUpdate = true;
  }
  /** One of the four frames on the wardrobe: img (or null: empty). */
  picture(i, img) {
    if (!this.faceC) return;
    const g = this.faceC.getContext('2d');
    const x = (i % 2) * 256;
    const y = (i >> 1) * 256;
    g.fillStyle = '#4a1f2c';
    g.fillRect(x, y, 256, 256);
    if (img) g.drawImage(img, x, y, 256, 256);
    else {
      g.fillStyle = '#c9a26a';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = `700 90px ${FONT}`;
      g.fillText(String(i + 1), x + 128, y + 112);
      g.font = `26px ${FONT}`;
      g.fillText('nothing saved', x + 128, y + 196);
    }
    this.faceT.needsUpdate = true;
  }
  /** What the tailor says. */
  say(text) {
    if (!this.sayC) return;
    this.sayFor = 3 + text.length * 0.055;
    this.bubble.visible = true;
    const g = this.sayC.getContext('2d');
    g.clearRect(0, 0, 640, 256);
    g.fillStyle = '#fffaf0';
    g.strokeStyle = '#8a5a2a';
    g.lineWidth = 6;
    g.beginPath();
    g.roundRect(8, 8, 624, 196, 40);
    g.moveTo(290, 204);
    g.lineTo(320, 248);
    g.lineTo(350, 204);
    g.fill();
    g.beginPath();
    g.roundRect(8, 8, 624, 196, 40);
    g.stroke();
    g.fillStyle = '#2a1410';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = `36px ${FONT}`;
    wrapped(g, text, 320, 108, 570, 44);
    this.sayT.needsUpdate = true;
  }
  /** Your wardrobe: just what's yours. */
  owned(has) {
    if (!this.lots.mine.mesh) return;
    const mine = this.wares.filter((w) => w.kind === 'mine');
    for (const w of mine) w.off = !has(w.id);
    this.lots.mine.only(mine.filter((w) => !w.off).map((w) => w.bit));
  }

  // ---------- 👉 what you're looking at ----------
  /** ray: in the hall's units. → { ware, distance } or null (nothing, or there's a bit of furniture in the way). */
  aim(ray, far = REACH) {
    if (!this.man) return null;
    _ray.copy(ray).applyMatrix4(this.wing.Minv);
    let best = null;
    let d = far;
    for (const w of this.wares) {
      if (w.off || !w.box || (w.kind === 'chair' && this.wing.seat > 0)) continue;
      for (const b of [w.box, w.card]) {
        if (!b || !_ray.intersectBox(_box.copy(b).expandByScalar(0.12), _p)) continue;
        const t = _p.distanceTo(_ray.origin);
        if (t < d) (d = t), (best = w);
      }
    }
    return best && wood(_ray.origin, _ray.direction) > d ? { ware: best, distance: d } : null;
  }
  /** Light up what you're looking at (null: nothing). */
  hover(w) {
    if (w === this.lookedAt) return;
    this.lookedAt = w;
    for (const l of Object.values(this.lots)) l.glow(null);
    if (w?.bit) w.bit.lot.glow(w.bit);
    if (w?.more) w.more.lot.glow(w.more);
  }

  // ---------- 🪞 you, in the glass ----------
  /** me: you (you3d.js); null: the shop with nobody in it. eyes: the casino's camera (null: from the door). */
  reflect(me, eyes, dt = 0) {
    if (!this.wing || !this.man) return;
    const m = this.mirror;
    let part = [GLASS.z0, GLASS.y0, GLASS.z1, GLASS.y1];
    if (eyes) {
      m.eye.setFromMatrixPosition(eyes.matrixWorld).applyMatrix4(this.wing.Minv);
      part = m.seen(eyes, this.wing.M);
      if (!part) return;
    } else m.eye.set(4, 14.8, -10);
    const draw = () => m.draw(m.eye, part, this.wing.planes, this.exposure);
    this.outside.visible = true;
    try {
      if (!me?.avatar?.root.visible) return draw();
      me.seen((a) => {
        const home = a.root.parent;
        this.guest.add(a.root);
        try {
          draw();
        } finally {
          home.add(a.root);
        }
      }, dt);
    } finally {
      this.outside.visible = false;
    }
  }
  /** (world.js: its shaders are in and it's been looked round. The glass has something in it from the start) */
  warmed() {
    this.reflect(null, null);
  }

  /** The tailor, under his counter for a few seconds. */
  duck(s) {
    this.ducking = s;
  }

  update(dt, t) {
    this.onTick?.(dt);
    if (!this.man) return;
    const root = this.man.root;
    animateAvatar(this.man, t);
    // (down in a hurry, up again when he's had a good listen)
    this.ducking = Math.max(0, (this.ducking || 0) - dt);
    const y = SOLE * AV_K + 0.05 - (this.ducking ? DUCK : 0);
    root.position.y += (y - root.position.y) * (1 - Math.exp(-dt * (this.ducking ? 14 : 3)));
    // he turns to you, and his eyes follow the rest of the way
    const want = Math.atan2(this.you.x - root.position.x, this.you.z - root.position.z);
    let off = want - NORTH;
    off = Math.atan2(Math.sin(off), Math.cos(off));
    const body = NORTH + THREE.MathUtils.clamp(off, -0.8, 0.8);
    root.rotation.y += (body - root.rotation.y) * Math.min(1, dt * 3);
    this.man.head.rotation.y = THREE.MathUtils.clamp(off - (root.rotation.y - NORTH), -0.8, 0.8);
    if (this.bubble.visible) {
      if ((this.sayFor -= dt) <= 0) this.bubble.visible = false;
      this.bubble.rotation.y = Math.atan2(this.you.x - this.bubble.position.x, this.you.z - this.bubble.position.z);
      this.bubble.position.y = 20 + Math.sin(t * 1.6) * 0.12;
    }
    HALO.opacity = 0.2 + Math.sin(t * 5) * 0.07;
  }

  dispose(keep) {
    this.mirror.rt.dispose();
    super.dispose(keep);
  }
}
const _ray = new THREE.Ray();
const _box = new THREE.Box3();
const _p = new THREE.Vector3();
const box3 = (x, y, z, w, h, d) => new THREE.Box3(new THREE.Vector3(x - w / 2, y - h / 2, z - d / 2), new THREE.Vector3(x + w / 2, y + h / 2, z + d / 2));
