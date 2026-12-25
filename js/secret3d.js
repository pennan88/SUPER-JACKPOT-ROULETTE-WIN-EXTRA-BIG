// 🖼️ What's behind the crooked painting: a little velvet treasury with nobody in it. The Golden
// Persuader's marble stand and its cushion, ropes up to it, its name on the wall in gold… and the two
// who owned it before you, cast in the same gold. They never move. Not while you're looking.
//
// It's a corner of the hall: the hall's own materials (hall3d.js secretPanel hands them over), merged,
// so the lot's a handful of draws, and nothing to compile that the hall hasn't already. The gun, the
// rules and the wall that sinks into the floor are brawl.js's.

import * as THREE from 'three';
import { Kit, materialSet, ropeLine } from './decor3d.js';
import { blockText } from './letters3d.js';
import { bust } from './busts3d.js';

export const CUSHION = 9.75; // how high off the carpet the gun's cushion comes
const BUST = 4.4; // (a bust as big as its owner was)
const OWNERS = [[-7.1, 'DAVE'], [7.1, 'ALSO DAVE']];

// a round thing with flutes down it (a proper column)
function fluted(r0, r1, h, n = 16, deep = 0.09) {
  const g = new THREE.CylinderGeometry(r1, r0, h, n * 6, 1, true);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const a = Math.atan2(p.getZ(i), p.getX(i));
    const k = 1 - deep * Math.abs(Math.sin((a * n) / 2)) ** 0.7;
    p.setX(i, p.getX(i) * k);
    p.setZ(i, p.getZ(i) * k);
  }
  g.computeVertexNormals();
  return g;
}
// a cushion: a box that's been sat on, fat in the middle and thin at the corners
function pillow(w, h) {
  const g = new THREE.BoxGeometry(w, h, w, 14, 4, 14);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const [u, v] = [(p.getX(i) / w) * 2, (p.getZ(i) / w) * 2];
    const puff = Math.sqrt(Math.max(0, (1 - u ** 4) * (1 - v ** 4)));
    // (and drawn in along its sides, so the corners stick out like ears)
    p.setXYZ(i, p.getX(i) * (0.93 + 0.07 * v * v), p.getY(i) * (0.16 + 0.84 * puff), p.getZ(i) * (0.93 + 0.07 * u * u));
  }
  g.computeVertexNormals();
  return g;
}

/**
 * The room's things, in hall units.
 * @param stand THREE.Vector3: the foot of the gun's stand. The way in is `deep` in front of it (-z)
 * @param mats  the hall's materials (none: its own)
 * @param sign  the texture for the little board under the name (brawl.js: it says when the gun's back)
 * @returns { group, hit: [what you can point at to mean the gun], colliders, update(camera) }
 */
export function secretRoom({ stand, mats = materialSet(), sign, deep = 15, back = 5.9 }) {
  const group = new THREE.Group();
  const kit = new Kit();
  const { x, y, z } = stand;
  const drum = (key, r0, r1, y0, y1, px = 0, pz = 0, seg = 40) => kit.add(key, new THREE.CylinderGeometry(r1, r0, y1 - y0, seg).translate(x + px, y + (y0 + y1) / 2, z + pz));
  const hoop = (key, r, t, h, px = 0, pz = 0) => kit.add(key, new THREE.TorusGeometry(r, t, 10, 48).rotateX(Math.PI / 2).translate(x + px, y + h, z + pz));

  // ---------- the stand: two steps, a fluted column, a slab, all of it edged in gold ----------
  drum('marble', 2.6, 2.6, 0, 0.55);
  drum('marble', 2.15, 2.15, 0.55, 1);
  hoop('gold', 2.15, 0.09, 1);
  hoop('marble', 1.62, 0.3, 1.25);
  hoop('gold', 1.5, 0.12, 1.62);
  kit.add('marble', fluted(1.45, 1.22, 6.2).translate(x, y + 4.7, z));
  hoop('gold', 1.24, 0.12, 7.75);
  drum('marble', 1.2, 1.95, 7.75, 8.4);
  kit.box('marble', 4.2, 0.5, 4.2, x, y + 8.65, z);
  for (const [w, d, dx, dz] of [[4.3, 0.12, 0, 2.1], [4.3, 0.12, 0, -2.1], [0.12, 4.3, 2.1, 0], [0.12, 4.3, -2.1, 0]]) kit.box('gold', w, 0.16, d, x + dx, y + 8.65, z + dz);
  // the cushion, piped, with a tassel at each corner
  kit.add('velvet', pillow(3.7, 1.1).translate(x, y + CUSHION - 0.4, z));
  const c = 1.8;
  const pipe = new THREE.CatmullRomCurve3([[-c, -c], [0, -c + 0.1], [c, -c], [c - 0.1, 0], [c, c], [0, c - 0.1], [-c, c], [-c + 0.1, 0]].map(([a, b]) => new THREE.Vector3(x + a, y + CUSHION - 0.4, z + b)), true, 'catmullrom', 0.15);
  kit.add('gold', new THREE.TubeGeometry(pipe, 64, 0.07, 6, true));
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      const [tx, tz] = [x + sx * 2.18, z + sz * 2.18];
      kit.add('gold', new THREE.SphereGeometry(0.16, 12, 8).translate(tx, y + 9.1, tz));
      kit.add('gold', new THREE.CylinderGeometry(0.1, 0.24, 0.75, 12).translate(tx, y + 8.65, tz));
    }

  // ---------- the way up to it: a runner with a gold edge, ropes either side ----------
  const run = deep - 3.4;
  kit.box('velvet', 5.4, 0.14, run, x, y + 0.07, z - 3 - run / 2);
  for (const s of [-1, 1]) {
    kit.box('gold', 0.16, 0.15, run, x + s * 2.4, y + 0.08, z - 3 - run / 2);
    ropeLine(kit, x + s * 4.1, z - deep + 5, x + s * 4.1, z - 2.5, y);
  }

  // ---------- its name on the wall, a picture light over it, and the board that says where it is ----------
  const wall = z + back; // (the wall's face)
  kit.add('gold', blockText('THE GOLDEN', { size: 1.5, weight: 0.17, depth: 0.3 }).rotateY(Math.PI).translate(x, y + 25.5, wall - 0.2));
  kit.add('gold', blockText('PERSUADER', { size: 2.1, weight: 0.17, depth: 0.3 }).rotateY(Math.PI).translate(x, y + 23.2, wall - 0.2));
  const [w, h, at] = [9.6, 4.8, y + 16.4];
  kit.box('lacquer', w + 0.6, h + 0.6, 0.3, x, at, wall - 0.2);
  for (const s of [-1, 1]) {
    // (a moulding: a fat step and a thin one)
    kit.box('gold', w + 1.4, 0.45, 0.6, x, at + s * (h / 2 + 0.4), wall - 0.35);
    kit.box('gold', w + 0.4, 0.14, 0.7, x, at + s * (h / 2 + 0.1), wall - 0.35);
    kit.box('gold', 0.45, h + 1.2, 0.6, x + s * (w / 2 + 0.4), at, wall - 0.35);
    kit.box('gold', 0.14, h + 0.2, 0.7, x + s * (w / 2 + 0.1), at, wall - 0.35);
  }
  for (const s of [-1, 1]) kit.add('gold', new THREE.CylinderGeometry(0.07, 0.07, 1.6, 8).rotateX(Math.PI / 2 - 0.35).translate(x + s * 2, at + h / 2 + 0.95, wall - 0.9));
  kit.add('gold', new THREE.CylinderGeometry(0.32, 0.32, 5.4, 14, 1, true, Math.PI, Math.PI).rotateZ(Math.PI / 2).translate(x, at + h / 2 + 1.15, wall - 1.65));
  kit.add('lamp', new THREE.CylinderGeometry(0.14, 0.14, 5, 10).rotateZ(Math.PI / 2).translate(x, at + h / 2 + 1.05, wall - 1.65), 0xffe2a8);
  const board = new THREE.Mesh(new THREE.PlaneGeometry(w, h).rotateY(Math.PI), new THREE.MeshBasicMaterial({ userData: { shine: 0 }, map: sign, toneMapped: false }));
  board.position.set(x, at, wall - 0.37);
  group.add(board);
  // the lamp the beam comes out of, up in the ceiling
  drum('lacquer', 1.5, 1.2, 28.4, 30);
  hoop('gold', 1.5, 0.12, 28.4);
  kit.add('lamp', new THREE.CylinderGeometry(1.25, 1.25, 0.1, 24).translate(x, y + 28.42, z), 0xffe8bc);

  // ---------- 🗿 the previous owners ----------
  const { geometry, material } = bust('dave', { gilt: true });
  const heads = OWNERS.map(([px, name]) => {
    const pz = -1.6;
    kit.box('marble', 3.4, 0.5, 3.4, x + px, y + 0.25, z + pz);
    kit.box('marble', 2.6, 7.6, 2.6, x + px, y + 4.3, z + pz);
    kit.box('marble', 3.2, 0.5, 3.2, x + px, y + 8.35, z + pz);
    for (const e of [0.55, 8.05]) kit.box('gold', 2.75, 0.14, 2.75, x + px, y + e, z + pz);
    drum('lacquer', 0.95, 0.75, 8.6, 9.15, px, pz, 28);
    hoop('gold', 0.95, 0.09, 9.15, px, pz);
    // (what's left of his shoulders)
    kit.add('gold', new THREE.SphereGeometry(1, 28, 12, 0, Math.PI * 2, 0, Math.PI / 2).scale(1.05, 0.95, 0.95).translate(x + px, y + 9.1, z + pz));
    // a brass plate: who it was
    kit.box('lacquer', 2.1, 0.8, 0.1, x + px, y + 6, z + pz - 1.32);
    kit.add('gold', blockText(name, { size: name.length > 4 ? 0.24 : 0.36, weight: 0.2, depth: 0.06 }).rotateY(Math.PI).translate(x + px, y + 6, z + pz - 1.4));
    const m = new THREE.Mesh(geometry, material);
    m.scale.setScalar(BUST);
    m.position.set(x + px, y + 9.15 - geometry.boundingBox.min.y * BUST - 0.35, z + pz);
    m.rotation.y = Math.PI + Math.sign(px) * 0.35; // (at the way in, to begin with)
    group.add(m);
    return m;
  });

  kit.build(group, mats);
  // (what you point at: the stand and all, without a triangle of it drawn)
  const hit = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.4, CUSHION + 2, 12), material);
  hit.position.set(x, y + CUSHION / 2 + 1, z);
  hit.visible = false;
  group.add(hit);

  const look = new THREE.Vector3();
  const to = new THREE.Vector3();
  return {
    group,
    hit,
    colliders: [
      { circle: [x, z, 2.4] },
      ...OWNERS.map(([px]) => ({ circle: [x + px, z - 1.6, 2] })),
    ],
    /** They turn to look at you. Only ever while you've got your back to them. */
    update(camera) {
      camera.getWorldDirection(look);
      for (const m of heads) {
        to.copy(m.position).sub(camera.position);
        if (Math.hypot(to.x, to.z) > 60 || to.normalize().dot(look) > 0.35) continue;
        m.rotation.y = Math.atan2(-to.x, -to.z);
      }
    },
  };
}
