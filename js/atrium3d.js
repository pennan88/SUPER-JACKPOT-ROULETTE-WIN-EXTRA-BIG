// 🏛️ The grand part of the casino: the atrium over the pits, the gallery that runs round it a floor
// up, and in the middle of that the rotunda: eight marble columns, a ring of windows, a coffered dome
// with a skylight in it, and a chandelier the size of a house over the table you play at.
//
// Where it all goes is floorplan.js's (ATRIUM, ROTUNDA). It's built into the hall's own kit, out of the
// hall's own finishes (decor3d.js), so all this is next to no draws of its own: the dome, and that's it.
// Nothing in here can be walked into except the columns, and they're in the floor plan too.

import * as THREE from 'three';
import { FLOOR } from './world.js';
import { wallRun, beams, column, texture, ropeLine } from './decor3d.js';
import { HALL, ATRIUM, ATRIUM_COLUMN, ROTUNDA, atriumColumns, rotundaColumns, PIT } from './floorplan.js';

const TAU = Math.PI * 2;
const WARM = 0xffd8a0;

/** A geometry turned inside out (you're standing in it: a drum, a dome). */
function inward(geo) {
  const i = geo.index.array;
  for (let k = 0; k < i.length; k += 3) [i[k], i[k + 1]] = [i[k + 1], i[k]];
  const n = geo.attributes.normal;
  for (let k = 0; k < n.array.length; k++) n.array[k] *= -1;
  return geo;
}

/** A flat ring lying down at y, its face up (or down). */
const washer = (r0, r1, y, down = false, seg = 72) =>
  new THREE.RingGeometry(r0, r1, seg, 1).rotateX(down ? Math.PI / 2 : -Math.PI / 2).translate(ROTUNDA.x, y, ROTUNDA.z);
const hoop = (r, y, w = 0.4, seg = 72) => new THREE.TorusGeometry(r, w, 6, seg).rotateX(Math.PI / 2).translate(ROTUNDA.x, y, ROTUNDA.z);

/** A round marble column, carpet to `top`: a stepped plinth, gold collars, a gilded capital lit from under. */
function roundColumn(kit, x, z, r, top) {
  const H = top - FLOOR;
  const drum = (key, r0, r1, y0, y1, c, seg = 28) => kit.add(key, new THREE.CylinderGeometry(r1, r0, y1 - y0, seg).translate(x, FLOOR + (y0 + y1) / 2, z), c);
  drum('wood', r + 1.3, r + 1.3, 0, 2.2);
  drum('gold', r + 1.0, r + 0.5, 2.2, 3.2);
  // (the stone wrapped round it, not projected on to it: its uvs are laid again after the kit's)
  const shaft = drum('marble', r, r * 0.88, 3.2, H - 7);
  const p = shaft.attributes.position;
  const uv = shaft.attributes.uv;
  const seg = 28;
  for (let i = 0; i < p.count; i++) {
    const a = i < (seg + 1) * 2 ? (i % (seg + 1)) / seg : 0;
    uv.setXY(i, (a * TAU * r) / 36, p.getY(i) / 36);
  }
  for (const y of [12, 20, H - 12]) kit.add('gold', new THREE.TorusGeometry(r + 0.05, 0.22, 6, 28).rotateX(Math.PI / 2).translate(x, FLOOR + y, z));
  drum('lamp', r + 0.1, r + 0.1, H - 7.3, H - 6.9, WARM);
  drum('gold', r, r + 1.6, H - 6.9, H - 3.6);
  drum('wood', r + 1.9, r + 2.1, H - 3.6, H);
}

/** The light a column's bowl throws up it: a torchère on the pit's corners (they hold up nothing now). */
function torchere(kit, x, z) {
  const s = PIT.column * 2;
  const B = (key, w, y0, y1, c) => kit.box(key, w, y1 - y0, w, x, FLOOR + (y0 + y1) / 2, z, c);
  B('wood', s + 0.6, 0, 1.6);
  B('marble', s - 0.4, 1.6, 9.4);
  B('gold', s + 0.2, 9.4, 10);
  const R = (key, r0, r1, y0, y1, c) => kit.add(key, new THREE.CylinderGeometry(r1, r0, y1 - y0, 18).translate(x, FLOOR + (y0 + y1) / 2, z), c);
  R('gold', 0.7, 0.35, 10, 11.6);
  R('gold', 0.35, 0.35, 11.6, 17.4);
  R('gold', 0.5, 2.3, 17.4, 19);
  R('lamp', 2.1, 1.5, 19, 19.5, 0xffe0a8);
  for (const a of [0, Math.PI / 2]) kit.add('glow', new THREE.PlaneGeometry(13, 13).rotateY(a).translate(x, FLOOR + 21, z), 0x8a4c18);
}

/** A crystal chandelier's skirt: a gold hoop with strings of drops off it, held up by rods from `top`. */
function crystalHoop(kit, r, y, top, strings, drops) {
  const [cx, cz] = [ROTUNDA.x, ROTUNDA.z];
  kit.add('gold', hoop(r, y, 0.45, 64));
  kit.add('gold', hoop(r, y + 1.4, 0.22, 64));
  kit.add('lamp', hoop(r - 0.3, y + 0.7, 0.2, 64), 0xffe6b8);
  for (let i = 0; i < 8; i++) {
    const a = ((i + 0.5) / 8) * TAU;
    const [x, z] = [cx + Math.sin(a) * r, cz + Math.cos(a) * r];
    kit.add('gold', new THREE.CylinderGeometry(0.09, 0.09, top - y, 5).translate(x, (top + y) / 2, z));
  }
  for (let i = 0; i < strings; i++) {
    const a = (i / strings) * TAU;
    const [x, z] = [cx + Math.sin(a) * r, cz + Math.cos(a) * r];
    // (longer and shorter, in swags)
    const n = drops - Math.round((drops - 2) * Math.abs(Math.sin(a * 6)));
    for (let k = 0; k < n; k++) kit.instance('drop', x, y - 1.1 - k * 1.45, z, { sx: 1.25, sy: 2.1, sz: 1.25, ry: a });
    if (i % 6 === 0) kit.add('lamp', new THREE.SphereGeometry(0.42, 6, 5).translate(x, y + 2.1, z), 0xfff0c8);
  }
}

/** A flat shape with a round hole in it (the rotunda's), its face down, at y. */
function ceilingRound(x0, z0, x1, z1, y, r) {
  const s = new THREE.Shape([new THREE.Vector2(x0, z0), new THREE.Vector2(x1, z0), new THREE.Vector2(x1, z1), new THREE.Vector2(x0, z1)]);
  s.holes.push(new THREE.Path().absarc(ROTUNDA.x, ROTUNDA.z, r, 0, TAU, true));
  return new THREE.ShapeGeometry(s, 48).rotateX(Math.PI / 2).translate(0, y, 0);
}

/**
 * All of it, into the hall's kit.
 * @param signs hall3d.js's signBoard()
 * @param wings the rooms off the hall: each has its name up on the gallery's front, on its own side
 */
export function buildAtrium(scene, kit, mats, { signs, wings }) {
  const { x0, x1, z0, z1, top, gallery: G } = ATRIUM;
  const { r: R, x: cx, z: cz } = ROTUNDA;
  const sides = [
    // [out, from, to, the edge's line, which way's out of the atrium] (n and s run along x)
    ['n', x0, x1, z0, -1],
    ['s', x0, x1, z1, 1],
    ['w', z0, z1, x0, -1],
    ['e', z0, z1, x1, 1],
  ];
  // a box along one of the sides: u its middle along it, `out` how far out from the edge
  const along = (key, side, len, h, d, u, y, out, c) => {
    const [o, , , line, s] = side;
    if (o === 'n' || o === 's') kit.box(key, len, h, d, u, y, line + s * out, c);
    else kit.box(key, d, h, len, line + s * out, y, u, c);
  };

  // ---------- the gallery ----------
  for (const side of sides) {
    const [o, a, b, line, s] = side;
    const L = b - a;
    const mid = (a + b) / 2;
    // its front, hung between the columns: mahogany, a gold line top and bottom, light spilling from
    // under it on to the carpet
    along('wood', side, L, G.floor - 35.6, 1.6, mid, (G.floor + 35.6) / 2, 0.8);
    along('gold', side, L, 0.5, 2.1, mid, G.floor - 0.05, 0.8);
    along('gold', side, L, 0.4, 2.0, mid, 35.8, 0.8);
    along('lamp', side, L, 0.22, 0.3, mid, 35.5, 0.3, WARM);
    // the rail: brass balusters, a mahogany handrail (people lean on it: crowd3d.js)
    along('wood', side, L, 0.55, 1.0, mid, G.floor + 9.6, 0.8);
    along('gold', side, L, 0.2, 0.7, mid, G.floor + 9.2, 0.8);
    along('gold', side, L, 0.25, 0.6, mid, G.floor + 0.9, 0.8);
    for (let u = a + 1.8; u < b - 1; u += 1.8) along('gold', side, 0.2, 8.4, 0.2, u, G.floor + 5, 0.8);
    // its floor (the corners go with the long sides), and the wall behind it: another storey of damask
    const [f0, f1] = o === 'n' || o === 's' ? [a - G.deep, b + G.deep] : [a, b];
    const deck = o === 'n' || o === 's' ? new THREE.PlaneGeometry(f1 - f0, G.deep) : new THREE.PlaneGeometry(G.deep, f1 - f0);
    const out = line + (s * G.deep) / 2;
    kit.add('carpet', deck.rotateX(-Math.PI / 2).translate(o === 'n' || o === 's' ? (f0 + f1) / 2 : out, G.floor, o === 'n' || o === 's' ? out : (f0 + f1) / 2));
    const wall = line + s * G.deep;
    const [w0, w1] = [a - G.deep, b + G.deep];
    wallRun(kit, {
      ...(o === 'n' || o === 's' ? { ax: w0, az: wall, bx: w1, bz: wall, n: [0, -s] } : { ax: wall, az: w0, bx: wall, bz: w1, n: [-s, 0] }),
      floor: G.floor, h: top - G.floor, theme: 'casino', cove: 0xff9a3c,
    });
  }
  // what holds it all up
  for (const [x, z] of atriumColumns()) column(kit, x, FLOOR, z, top, ATRIUM_COLUMN * 2);

  // 🪧 which way to what: every room's name on the gallery's front, as near its archway as there's room
  for (const side of sides) {
    const [o, a, b, line, s] = side;
    const cols = atriumColumns().filter(([x, z]) => (o === 'n' || o === 's' ? z === line : x === line)).map(([x, z]) => (o === 'n' || o === 's' ? x : z));
    const edges = [...new Set([a, ...cols, b])].sort((p, q) => p - q);
    const bays = edges.slice(1).map((u, i) => (u + edges[i]) / 2);
    const mine = wings.filter((w) => w.out === o && !w.secret).map((w) => ({ w, u: o === 'n' || o === 's' ? w.at[0] : w.at[1] }));
    for (const { w, u } of mine.sort((p, q) => Math.abs(p.u) - Math.abs(q.u))) {
      if (!bays.length) break;
      bays.sort((p, q) => Math.abs(p - u) - Math.abs(q - u));
      const at = bays.shift();
      const yaw = o === 'n' ? 0 : o === 's' ? Math.PI : o === 'w' ? Math.PI / 2 : -Math.PI / 2;
      const face = line - s * 0.12;
      const m = new THREE.Matrix4().makeRotationY(yaw);
      signs.add(`${w.emoji} ${w.name}`, w.color, 21, o === 'n' || o === 's' ? m.setPosition(at, 38.9, face) : m.setPosition(face, 38.9, at));
    }
  }

  // ---------- the high ceiling ----------
  const [hx0, hx1, hz0, hz1] = [x0 - G.deep, x1 + G.deep, z0 - G.deep, z1 + G.deep];
  kit.add('coffer', ceilingRound(hx0, hz0, hx1, hz1, top, R));
  // big beams, two coffers apart, stopping short of the dome
  const clear = R + 2.5;
  const [bw, bd] = [2.2, 3.4];
  const beam = (alongX, u) => {
    const [lo, hi] = alongX ? [hx0, hx1] : [hz0, hz1];
    const off = u - (alongX ? cz : cx);
    const cut = Math.abs(off) < clear ? Math.sqrt(clear * clear - off * off) : 0;
    const c = alongX ? cx : cz;
    for (const [p, q] of cut ? [[lo, c - cut], [c + cut, hi]] : [[lo, hi]]) {
      const put = (key, w, h, y) => (alongX ? kit.box(key, q - p, h, w, (p + q) / 2, y, u) : kit.box(key, w, h, q - p, u, y, (p + q) / 2));
      put('wood', bw, bd, top - bd / 2);
      put('gold', bw * 0.35, 0.15, top - bd - 0.07);
    }
  };
  for (let x = -96 + 32 * Math.ceil((hx0 + 4 + 96) / 32); x < hx1 - 3; x += 32) beam(false, x);
  for (let z = -64 + 32 * Math.ceil((hz0 + 4 + 64) / 32); z < hz1 - 3; z += 32) beam(true, z);

  // ---------- the rotunda ----------
  for (const [x, z] of rotundaColumns()) roundColumn(kit, x, z, ROTUNDA.column, top - 8);
  // the entablature the columns carry: a mahogany ring, gilded at its edges, lit from its own ledge
  const [r0, r1] = [ROTUNDA.ring - 4.2, ROTUNDA.ring + 4.2];
  const band = (r, y0, y1, inside) => {
    const g = new THREE.CylinderGeometry(r, r, y1 - y0, 72, 1, true).translate(cx, (y0 + y1) / 2, cz);
    return inside ? inward(g) : g;
  };
  kit.add('wood', band(r0, top - 8, top, true));
  kit.add('wood', band(r1, top - 8, top, false));
  kit.add('wood', washer(r0, r1, top - 8, true));
  for (const r of [r0, r1]) for (const y of [top - 8, top - 4, top - 0.4]) kit.add('gold', hoop(r, y, 0.35));
  kit.add('lamp', hoop(r0 + 0.1, top - 6.4, 0.22), WARM);
  kit.add('gold', washer(r0 - 0.4, R, top + 0.05, false)); // (the ledge)
  // the drum: tall lit windows between marble piers
  const { drum, dome } = ROTUNDA;
  kit.add('paper', band(R, top, drum, true));
  for (const y of [top + 1.2, drum - 0.4]) kit.add('gold', hoop(R - 0.2, y, 0.7));
  const N = 24;
  for (let i = 0; i < N; i++) {
    const m = new THREE.Matrix4().makeRotationY((i / N) * TAU).setPosition(cx, 0, cz);
    kit.box('lamp', 7, 9.4, 0.2, 0, top + 7.6, -R + 0.5, 0xffc27a, m);
    for (const x of [-3.6, 0, 3.6]) kit.box('gold', 0.35, 9.8, 0.5, x, top + 7.6, -R + 0.7, undefined, m);
    kit.box('gold', 7.4, 0.35, 0.5, 0, top + 9, -R + 0.7, undefined, m);
    const p = new THREE.Matrix4().makeRotationY(((i + 0.5) / N) * TAU).setPosition(cx, 0, cz);
    kit.box('marble', 3.4, drum - top - 1.6, 1.2, 0, (top + drum) / 2 + 0.4, -R + 0.8, undefined, p);
    kit.box('gold', 4, 1, 1.6, 0, drum - 2, -R + 0.9, undefined, p);
  }
  // the dome: coffers getting smaller all the way up to the skylight
  const eyeR = 9;
  const profile = [];
  const rows = 18;
  const last = Math.acos(eyeR / R);
  for (let i = 0; i <= rows; i++) {
    const a = (i / rows) * last;
    profile.push(new THREE.Vector2(Math.cos(a) * R, drum + (Math.sin(a) / Math.sin(last)) * (dome - drum)));
  }
  const shell = new THREE.LatheGeometry(profile, 64);
  shell.computeVertexNormals();
  // (whichever way round the lathe came out: you're under it)
  const nrm = shell.attributes.normal;
  if (nrm.getX(1) * shell.attributes.position.getX(1) + nrm.getZ(1) * shell.attributes.position.getZ(1) > 0) inward(shell);
  const coffers = mats.coffer.clone();
  coffers.map = texture('coffer', { repeat: [32, 7] });
  coffers.emissiveMap = texture('cofferGlow', { repeat: [32, 7] });
  const vault = new THREE.Mesh(shell, coffers);
  vault.position.set(cx, 0, cz);
  vault.updateMatrix();
  vault.matrixAutoUpdate = false;
  scene.add(vault);
  for (let i = 0; i < 16; i++) {
    const a = ((i + 0.5) / 16) * TAU;
    const rib = new THREE.CatmullRomCurve3(profile.filter((_, k) => k % 3 === 0).map((p) => new THREE.Vector3(cx + Math.sin(a) * (p.x - 0.3), p.y - 0.2, cz + Math.cos(a) * (p.x - 0.3))));
    kit.add('gold', new THREE.TubeGeometry(rib, 18, 0.45, 5));
  }
  kit.add('gold', hoop(eyeR, dome, 0.9, 40));
  kit.add('lamp', new THREE.CircleGeometry(eyeR, 40).rotateX(Math.PI / 2).translate(cx, dome - 0.1, cz), 0xffe9c4);
  for (const [r, y] of [[30, dome - 2.5], [58, drum + 8]]) kit.add('glow', new THREE.PlaneGeometry(r * 2, r * 2).rotateX(Math.PI / 2).translate(cx, y, cz), 0xc87830);

  // 💎 the big one: three hoops of crystal round the real chandelier (hall3d.js hangs that: BIG)
  crystalHoop(kit, 37, 76, drum - 1, 132, 7);
  crystalHoop(kit, 30, 66, 77.4, 108, 7);
  crystalHoop(kit, 22.5, 56, 67.4, 84, 6);
  kit.add('gold', new THREE.CylinderGeometry(0.5, 0.5, dome - BIG.top, 10).translate(cx, (dome + BIG.top) / 2, cz));
  kit.add('glow', new THREE.PlaneGeometry(90, 90).rotateX(Math.PI / 2).translate(cx, drum - 2, cz), 0xffb060);

  // ---------- the floor under it: the avenues, in stone ----------
  // (a hand over the carpet's height, or from the far end of the hall the two would flicker)
  const lift = FLOOR + 0.17;
  const strip = (ax0, az0, ax1, az1) => {
    kit.add('marble', new THREE.PlaneGeometry(ax1 - ax0, az1 - az0).rotateX(-Math.PI / 2).translate((ax0 + ax1) / 2, lift, (az0 + az1) / 2));
    const x = ax1 - ax0 > az1 - az0;
    for (const s of [0, 1]) {
      if (x) kit.box('gold', ax1 - ax0, 0.2, 0.6, (ax0 + ax1) / 2, lift - 0.06, s ? az1 : az0);
      else kit.box('gold', 0.6, 0.2, az1 - az0, s ? ax1 : ax0, lift - 0.06, (az0 + az1) / 2);
    }
  };
  const [ri, ro] = [ROTUNDA.ring - 5.6, ROTUNDA.ring + 5.6];
  kit.add('marble', washer(ri, ro, lift));
  for (const r of [ri, ro]) kit.add('gold', washer(r - 0.3, r + 0.3, lift + 0.03));
  strip(-13, HALL.z0 + 1, 13, cz - ro + 1); // in from the Strip
  strip(HALL.x0 + 1, cz - 11, cx - ro + 1, cz + 11); // out to the bull
  strip(cx + ro - 1, cz - 11, HALL.x1 - 1, cz + 11); // out to the dragon

  // ---------- the pit's corners ----------
  for (const [x, z] of PIT.columns) torchere(kit, x, z);
  for (const [[ax, az], [bx, bz]] of PIT.ropes) ropeLine(kit, ax, az, bx, bz, FLOOR);
  return [vault]; // (what's not in the kit)
}

/** The chandelier in the middle of it all: the hall's own (furniture3d.js), a good deal bigger. */
export const BIG = { x: ROTUNDA.x, z: ROTUNDA.z, k: 2.5, top: 92 };

/** The low ceiling, everywhere but under the atrium: coffers, beams with a gold line, a lamp in each. */
export function lowCeiling(scene, kit) {
  const { x0, x1, z0, z1 } = ATRIUM;
  const strips = [
    [HALL.x0 - 1, HALL.z0 - 1, HALL.x1 + 1, z0],
    [HALL.x0 - 1, z1, HALL.x1 + 1, HALL.z1 + 1],
    [HALL.x0 - 1, z0, x0, z1],
    [x1, z0, HALL.x1 + 1, z1],
  ];
  const spots = [];
  for (const [ax, az, bx, bz] of strips) {
    kit.add('coffer', new THREE.PlaneGeometry(bx - ax, bz - az).rotateX(Math.PI / 2).translate((ax + bx) / 2, HALL.top, (az + bz) / 2));
    beams(kit, { x0: ax, z0: az, x1: bx, z1: bz, top: HALL.top, step: 16, ox: -96, oz: -64 });
    // (one in the middle of every coffer: the beams' grid starts at (-96, -64), whatever size the hall)
    const first = (o, lo) => o + 8 - 16 * Math.floor((o + 8 - lo) / 16);
    for (let x = first(-96, ax + 5); x < bx - 5; x += 16) for (let z = first(-64, az + 5); z < bz - 5; z += 16) spots.push([x, z]);
  }
  const bulbs = new THREE.InstancedMesh(new THREE.CircleGeometry(0.9, 12), new THREE.MeshBasicMaterial({ color: 0xffe2a8, toneMapped: false }), spots.length);
  const o = new THREE.Object3D();
  o.rotation.x = Math.PI / 2;
  spots.forEach(([x, z], i) => {
    o.position.set(x, HALL.top - 0.06, z);
    o.updateMatrix();
    bulbs.setMatrixAt(i, o.matrix);
  });
  bulbs.computeBoundingSphere();
  scene.add(bulbs);
}
