// 🌃 The Strip at night, on the other side of the glass doors (floorplan.js ENTRANCE). You can't go out
// (it's a casino: the doors only work one way), but it's all really there: the canopy with its
// thousand bulbs, the red carpet, cabs crawling by, palms, and the other places' towers and neon
// all the way down to the big wheel turning at the end of the street.
//
// The doors are part of the hall's own kit; everything past them is a lot of its own, with one picture
// for all the windows in all the towers. A dozen draws, and none at all while you're in one of the rooms.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { FLOOR } from './world.js';
import { Kit, palm, ropeLine } from './decor3d.js';
import { HALL, ENTRANCE, DOORS, footprint } from './floorplan.js';

const TAU = Math.PI * 2;
const G = FLOOR - 0.4; // the pavement
const at3 = (x, y, z, yaw = 0) => new THREE.Matrix4().makeRotationY(yaw).setPosition(x, y, z);

/** A geometry in one colour (or fading to another from the bottom up), its colours in its corners. */
function tinted(geo, low, high = low) {
  const p = geo.attributes.position;
  geo.computeBoundingBox();
  const { min, max } = geo.boundingBox;
  const a = new THREE.Color(low);
  const b = new THREE.Color(high);
  const c = new THREE.Color();
  const out = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) c.lerpColors(a, b, (p.getY(i) - min.y) / (max.y - min.y || 1)).toArray(out, i * 3);
  geo.setAttribute('color', new THREE.BufferAttribute(out, 3));
  return geo;
}

// a hotel's worth of windows, some of them still up (four storeys by eight rooms, over and over)
function windows() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#0b0a12';
  g.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 8; y++)
    for (let x = 0; x < 8; x++) {
      const on = Math.random();
      g.fillStyle = on < 0.42 ? '#17151f' : on < 0.85 ? '#ffca7a' : '#bcd8ff';
      g.globalAlpha = on < 0.42 ? 1 : 0.45 + Math.random() * 0.55;
      g.fillRect(x * 32 + 5, y * 32 + 7, 22, 17);
      g.globalAlpha = 1;
    }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

// the other places: [x, z, wide, deep, tall, its glow]
const TOWERS = [
  [-330, -560, 110, 40, 210, '#ff9a5a'], [-205, -600, 90, 40, 300, '#c88aff'], [-96, -540, 70, 40, 180, '#5ad0ff'],
  [96, -590, 80, 40, 250, '#ffd06a'], [210, -550, 110, 40, 200, '#ff6ab0'], [330, -600, 90, 40, 280, '#7affc0'],
  [-150, -470, 60, 30, 96, '#ffb070'], [165, -470, 70, 30, 84, '#8ab8ff'],
];
const WHEEL = { x: 6, y: 78, z: -520, r: 70 };
const LANES = [-318, -334, -356, -372]; // (two each way)
const CARS = 22;
const REACH = 300; // how far down the road they come from

/**
 * @param kit, mats the hall's
 * @param signs the hall's signBoard(), signBoard: how to make another (hall3d.js)
 * @returns { update(t, out, you) }  out: you're out on the floor (not in a room: nothing to see from there);
 *   you: where you are (x, z)
 */
export function buildStrip(scene, hallKit, mats, { signs, signBoard }) {
  const outside = new THREE.Group();
  scene.add(outside);
  let kit = hallKit; // (till we're through the doors)
  const { x: ex, w, h } = ENTRANCE;
  const Z = HALL.z0;
  const B = (key, bw, bh, bd, x, y, z, c) => kit.box(key, bw, bh, bd, x, y, z, c);

  // ---------- the doors: a wall of glass in a brass frame ----------
  const top = FLOOR + h;
  B('gold', w + 2, 1.2, 2.6, ex, top - 0.4, Z);
  B('gold', w, 0.5, 1.4, ex, FLOOR + 21, Z);
  B('gold', w, 0.35, 1.8, ex, FLOOR + 0.18, Z);
  for (let i = 0; i <= 8; i++) B('gold', i % 8 ? 0.5 : 1.2, h, i % 8 ? 1.2 : 2.6, ex - w / 2 + (w * i) / 8, FLOOR + h / 2, Z);
  // marble either side of it, a storey and a half high
  for (const s of [-1, 1]) {
    B('marble', 4.6, h + 3, 4.4, ex + s * (w / 2 + 2.3), FLOOR + (h + 3) / 2, Z);
    B('wood', 5.6, 2.8, 5.4, ex + s * (w / 2 + 2.3), FLOOR + 1.4, Z);
    B('gold', 5.4, 1.1, 5.2, ex + s * (w / 2 + 2.3), FLOOR + h + 3, Z);
  }
  B('wood', w + 10, 3.2, 3.4, ex, top + 2, Z);
  B('gold', w + 10, 0.4, 3.8, ex, top + 3.7, Z);
  // the doors in it: four pairs, their long brass handles
  for (let i = 0; i < 4; i++) {
    const x = ex + (i - 1.5) * (w / 4);
    for (const s of [-1, 1]) for (const f of [-1, 1]) kit.add('gold', new THREE.CylinderGeometry(0.22, 0.22, 7, 8).translate(x + s * 0.9, FLOOR + 10.5, Z + f * 1));
    B('gold', 0.35, 21, 1, x, FLOOR + 10.5, Z);
  }
  signs.add('🌃 THE STRIP', '#5ad0ff', 22, at3(ex, top + 2 + 5.4, Z + 1.9));
  const pane = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h).translate(ex, FLOOR + h / 2, Z),
    new THREE.MeshStandardMaterial({ color: 0x0c1420, transparent: true, opacity: 0.16, metalness: 0.9, roughness: 0.04, depthWrite: false })
  );
  pane.matrixAutoUpdate = false;
  scene.add(pane);

  // ---------- out front: the canopy, the red carpet ----------
  kit = new Kit();
  const front = Z - 62;
  kit.add('marble', new THREE.PlaneGeometry(94, 62).rotateX(-Math.PI / 2).translate(ex, G + 0.1, Z - 32));
  kit.add('velvet', new THREE.PlaneGeometry(20, 60).rotateX(-Math.PI / 2).translate(ex, G + 0.3, Z - 31));
  for (const s of [-1, 1]) {
    ropeLine(kit, ex + s * 12, Z - 6, ex + s * 12, Z - 54, G);
    // the building's own wings either side (they hide what's behind the rooms next door)
    B('marble', 3, 74, 64, ex + s * 48, G + 37, Z - 33);
    for (const z of [-14, -32, -50]) {
      B('gold', 0.6, 3, 1.2, ex + s * 46.2, G + 19, Z + z);
      B('lamp', 0.9, 2.4, 1.6, ex + s * 45.9, G + 21.4, Z + z, 0xffd49a);
      kit.add('glow', new THREE.PlaneGeometry(18, 24).rotateY(-s * Math.PI / 2).translate(ex + s * 46.3, G + 24, Z + z), 0xffa850);
    }
    palm(kit, ex + s * 34, G, Z - 20, 1.3, 40 + s);
    palm(kit, ex + s * 36, G, front - 26, 2.2, 50 + s);
    palm(kit, ex + s * 92, G, front - 26, 2.4, 60 + s);
    palm(kit, ex + s * 150, G, front - 26, 2.2, 70 + s);
    kit.add('gold', new THREE.CylinderGeometry(1.6, 1.6, 36, 14).translate(ex + s * 27, G + 18, front + 6));
  }
  B('wood', 94, 5, 46, ex, G + 38.5, Z - 41);
  B('gold', 95, 0.6, 47, ex, G + 36, Z - 41);
  for (let x = -42; x <= 42; x += 7) for (let z = -20; z >= -60; z -= 8) kit.add('lamp', new THREE.SphereGeometry(0.62, 6, 4).translate(ex + x, G + 35.4, Z + z), 0xffe6b0);

  // ---------- the street ----------
  const road = [];
  const flat = (rw, rd, x, y, z, c) => road.push(tinted(new THREE.PlaneGeometry(rw, rd).rotateX(-Math.PI / 2).translate(x, y, z), c));
  flat(1100, 520, 0, G - 0.5, Z - 260, '#0c0b12');
  flat(1100, 26, 0, G - 0.2, front - 24, '#2a2630');
  flat(1100, 70, 0, G - 0.3, -345, '#121118');
  for (let x = -330; x <= 330; x += 22) for (const z of [-326, -364]) flat(9, 0.8, x, G, z, '#8a8478');
  flat(1100, 0.9, 0, G, -345, '#a07a20');
  // the lights, smeared down the wet tarmac
  for (const [x, , tw, , , c] of TOWERS) flat(tw * 0.5, 60, x * 0.8, G - 0.1, -345, new THREE.Color(c).multiplyScalar(0.06));
  // the sky: orange down where the city is, then nothing (you haven't seen a star since you got here)
  const dome = tinted(new THREE.CylinderGeometry(640, 640, 520, 32, 6, true, Math.PI * 0.62, Math.PI * 0.76), '#4a2234', '#05040c');
  const di = dome.index.array;
  for (let k = 0; k < di.length; k += 3) [di[k], di[k + 1]] = [di[k + 1], di[k]]; // (you're inside it)
  road.push(dome.translate(0, 250, Z + 120));
  for (const g of road) for (const k of ['uv', 'normal']) g.deleteAttribute(k);
  const ground = new THREE.Mesh(mergeGeometries(road, false), new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }));
  ground.matrixAutoUpdate = false;
  outside.add(ground);

  // the towers, their windows, a crown of neon on each
  const blocks = [];
  for (const [x, z, bw, bd, bh, c] of TOWERS) {
    const g = new THREE.BoxGeometry(bw, bh, bd);
    const n = g.attributes.normal;
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) {
      const wide = Math.abs(n.getX(i)) > 0.5 ? bd : bw;
      uv.setXY(i, uv.getX(i) * Math.round(wide / 34), uv.getY(i) * Math.round(bh / 34));
    }
    blocks.push(tinted(g.translate(x, G + bh / 2, z), new THREE.Color(c).lerp(new THREE.Color('#ffffff'), 0.4), new THREE.Color('#8a86a0')));
    for (const s of [-1, 1]) kit.box('lamp', 1.6, bh, 1.6, x + (s * bw) / 2, G + bh / 2, z + bd / 2, c);
    kit.box('lamp', bw, 2, 2, x, G + bh, z + bd / 2, c);
    kit.box('lamp', bw * 0.6, 2, 2, x, G + bh + 9, z + bd / 2, c);
    kit.add('glow', new THREE.PlaneGeometry(bw * 2.2, 90).translate(x, G + bh, z + bd / 2 + 3), c);
  }
  const city = new THREE.Mesh(mergeGeometries(blocks, false), new THREE.MeshBasicMaterial({ map: windows(), vertexColors: true, fog: false }));
  blocks.forEach((g) => g.dispose());
  city.matrixAutoUpdate = false;
  outside.add(city);
  const neon = signBoard();
  for (const [text, color, width, x, y, z] of [
    ['GOLDEN GOAT', '#ffd36b', 74, -96, 96, -518], ['LUCKY HORN', '#ff4fa8', 78, 165, 58, -453],
    ['♠ ACES ♠', '#4dc9ff', 66, -150, 70, -453], ['WEDDINGS 24H', '#ff5ab4', 52, 74, 34, -440],
  ]) neon.add(text, color, width, at3(x, y, z));
  neon.build(outside);

  // ---------- 🎡 the big wheel ----------
  const spokes = [];
  const R = WHEEL.r;
  const hue = new THREE.Color();
  for (const [r, z] of [[R, -3], [R, 3], [R * 0.72, 0]]) spokes.push(tinted(new THREE.TorusGeometry(r, 0.8, 5, 64).translate(0, 0, z), z ? '#ff4fd0' : '#6a5aff'));
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * TAU;
    spokes.push(tinted(new THREE.BoxGeometry(0.7, R, 0.7).translate(0, R / 2, 0).rotateZ(a), '#7a5aff'));
    hue.setHSL(i / 20, 1, 0.62);
    spokes.push(tinted(new THREE.SphereGeometry(3.4, 8, 6).translate(0, R + 3, 0).rotateZ(a), hue));
  }
  for (const g of spokes) for (const k of ['uv', 'normal']) g.deleteAttribute(k);
  const bright = new THREE.MeshBasicMaterial({ userData: { shine: 3 }, vertexColors: true, fog: false });
  const wheel = new THREE.Mesh(mergeGeometries(spokes.map((g) => g.toNonIndexed()), false), bright);
  spokes.forEach((g) => g.dispose());
  wheel.position.set(WHEEL.x, G + WHEEL.y, WHEEL.z);
  outside.add(wheel);
  for (const s of [-1, 1]) kit.add('iron', new THREE.CylinderGeometry(1.4, 2.4, 92, 8).rotateZ(s * 0.32).translate(WHEEL.x + s * 16, G + 38, WHEEL.z - 5));

  // ---------- 🚕 the traffic ----------
  const car = (() => {
    const b = (bw, bh, bd, x, y, z, c) => tinted(new THREE.BoxGeometry(bw, bh, bd).translate(x, y, z), c);
    const parts = [
      b(38, 6, 15, 0, 5.4, 0, '#1a1a22'), b(20, 5, 13, -1, 10.4, 0, '#0a0c14'), b(18, 0.6, 12.4, -1, 13, 0, '#22222c'),
      ...[-5, 5].map((z) => b(0.8, 2, 3, 19.2, 6, z, '#fff4d8')), ...[-5, 5].map((z) => b(0.8, 1.6, 3.4, -19.2, 6.4, z, '#ff2418')),
      ...[-12, 12].flatMap((x) => [-7.4, 7.4].map((z) => tinted(new THREE.CylinderGeometry(3.2, 3.2, 1.6, 12).rotateX(Math.PI / 2).translate(x, 3.2, z), '#050506'))),
      // (what the headlights throw on the road)
      tinted(new THREE.PlaneGeometry(40, 13).rotateX(-Math.PI / 2).translate(42, 0.2, 0), '#2a261c'),
    ];
    for (const g of parts) for (const k of ['uv', 'normal']) g.deleteAttribute(k);
    return mergeGeometries(parts, false);
  })();
  const cars = new THREE.InstancedMesh(car, bright, CARS);
  const seats = Array.from({ length: CARS }, (_, i) => ({ lane: i % 4, from: ((i >> 2) / Math.ceil(CARS / 4)) * REACH * 2 + Math.random() * 40 }));
  cars.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, G, -345), REACH + 40);
  const PAINT = ['#ffffff', '#ffd36b', '#ff8a8a', '#a8c8ff', '#e8e8f0'];
  seats.forEach((_, i) => cars.setColorAt(i, new THREE.Color(PAINT[i % PAINT.length])));
  outside.add(cars);
  const m = new THREE.Matrix4();
  // (each lane's cars keep their distance: they're all doing its speed)
  const pace = [30, 36, 33, 27];
  const move = (t) => {
    seats.forEach((s, i) => {
      const west = s.lane < 2; // (drive on the right: the near side's off west)
      const u = ((s.from + t * pace[s.lane]) % (REACH * 2)) - REACH;
      cars.setMatrixAt(i, m.makeRotationY(west ? Math.PI : 0).setPosition(west ? -u : u, G, LANES[s.lane]));
    });
    cars.instanceMatrix.needsUpdate = true;
  };
  move(0);
  kit.build(outside, mats);

  // The derby and the slots have no roof: from by their archways you see their sky over their far walls,
  // and the Strip's not in it. So there's a wall behind them that hides whatever's past it, and that you
  // can't see (it only writes depth; the rooms, and their skies, are drawn already: hall3d.js)
  const [ox0, oz0, ox1] = footprint(DOORS.derby);
  const nothing = mergeGeometries([
    // (behind the derby's far wall, and round the corner behind its other one)
    new THREE.PlaneGeometry(ox1 + 16 - (ox0 - 12), 720).translate((ox0 - 12 + ox1 + 16) / 2, 350, oz0 - 5),
    new THREE.PlaneGeometry(Math.abs(oz0) - 5 - 40, 720).rotateY(-Math.PI / 2).translate(ox1 + 16, 350, (oz0 - 5 - 50) / 2),
  ]);
  const hush = new THREE.Mesh(nothing, new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide }));
  hush.renderOrder = -10; // (before anything it's to hide)
  outside.add(hush);
  return {
    update(t, out, you) {
      outside.visible = out;
      if (!out) return;
      hush.visible = you.x > 150; // (from there it's never in the way of what you see through the doors)
      wheel.rotation.z = -t * 0.05;
      move(t);
    },
  };
}
