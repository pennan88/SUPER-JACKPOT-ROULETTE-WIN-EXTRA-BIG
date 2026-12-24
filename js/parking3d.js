// 🅿️ The casino's parking garage, level P2: where you come round after drinking past the end of the
// Tipsy-meter™. A room off the hall like the hotel (main.js venues), roped off the rest of the time.
// You wake up on the concrete next to a cab with its engine running, a traffic cone for company,
// and $20 less. Then you get up and walk back in through the archway, like nothing happened.
//
// Units: metres (eye 1.64). The hall builds the garage round its box, concrete and all, with the
// cars nobody's moved, the pillars and the tubes in it (garage(): look in past the rope any time,
// it's a garage). This is what's only there when you are: the cab, the cone, the lights. It's built
// (and its shaders compiled) while nobody's passed out yet, then handed to the room when somebody
// does: coming round never freezes.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Stage3D } from './kitchen3d.js';
import { roomEnv, getRenderer } from './world.js';
import { warm } from './props3d.js';

export const WAKE = [1.25, -3.0]; // where you come round: in the aisle, by the cab (x, z)
const EYE = 1.64;
const smooth = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

/** Vertex-coloured pieces, merged into one geometry. */
function painted(list) {
  const c = new THREE.Color();
  return mergeGeometries(
    list.map(([g, hex]) => {
      const n = g.index ? g.toNonIndexed() : g;
      c.setHex(hex);
      const col = new Float32Array(n.attributes.position.count * 3);
      for (let k = 0; k < col.length; k += 3) c.toArray(col, k);
      n.setAttribute('color', new THREE.BufferAttribute(col, 3));
      if (!n.attributes.uv) n.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n.attributes.position.count * 2), 2));
      return n;
    })
  );
}
const box = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);

// a side view, extruded across the car: `w` wide in all, its long edges rounded off by `r`
function pressed(shape, w, r) {
  return new THREE.ExtrudeGeometry(shape, { depth: w - 2 * r, bevelEnabled: true, bevelThickness: r, bevelSize: r, bevelOffset: -r, bevelSegments: 2, curveSegments: 6 }).translate(0, 0, r - w / 2);
}
// an outline from points: [x, y], or [cx, cy, x, y] for a curve pulled towards (cx, cy)
function outline(pts) {
  const s = new THREE.Shape();
  s.moveTo(...pts[0]);
  for (const p of pts.slice(1)) p.length === 2 ? s.lineTo(...p) : s.quadraticCurveTo(...p);
  return s;
}

/**
 * A car, nose to the aisle (-x), parked in a bay centred on (x, z): its pieces, [geometry, colour].
 * All of it goes in the garage's one lot of paint, so a car with a bonnet, windows and hubcaps is as
 * many draws as the shoebox it used to be: none of its own.
 */
export function car(x, z, paint, { taxi = false, van = false } = {}) {
  const L = van ? 4.6 : 4.2;
  const E = L / 2; // (its nose's at -E, its tail at E)
  const AXLE = E - 0.75; // the wheels, fore and aft
  const glass = 0x1d2430;
  const dark = 0x15161a;
  const chrome = 0xb4bac2;
  const parts = [];
  const add = (geo, hex) => parts.push([geo.translate(x, 0, z), hex]);
  const arch = 0.41;
  // along the bottom, tail to nose, up and over each wheel
  const sill = (s) => {
    s.lineTo(E - 0.06, 0.3);
    for (const ax of [AXLE, -AXLE]) {
      s.lineTo(ax + arch, 0.3);
      s.absarc(ax, 0.3, arch, 0, Math.PI, false);
    }
    s.lineTo(-E + 0.08, 0.3);
    s.closePath();
    return s;
  };
  if (van) {
    add(pressed(sill(outline([[-E + 0.02, 0.42], [-E, 0.9], [-E + 0.02, 1.12, -E + 0.3, 1.2], [-E + 0.62, 1.28], [-E + 1.18, 2.1], [-E + 1.28, 2.24, -E + 1.55, 2.25], [E - 0.12, 2.25], [E, 2.24, E, 2.1], [E, 0.42]])), 1.8, 0.07), paint);
    // the windscreen, lying back on the slope, and a window in each front door
    add(new THREE.BoxGeometry(0.02, 0.88, 1.5).rotateZ(-0.599).translate(-E + 0.888, 1.69, 0), glass);
    const door = outline([[-E + 0.98, 1.32], [-E + 1.42, 1.98], [-E + 2.0, 1.98], [-E + 2.0, 1.32]]);
    add(new THREE.ExtrudeGeometry(door, { depth: 1.824, bevelEnabled: false }).translate(0, 0, -0.912), glass);
    for (const sz of [-1, 1]) for (const dx of [-E + 0.92, -E + 2.08]) add(new THREE.BoxGeometry(0.015, 1.5, 0.012).translate(dx, 1.05, sz * 0.903), dark);
    for (const sz of [-1, 1]) add(new THREE.BoxGeometry(1.9, 0.03, 0.02).translate(1.05, 1.25, sz * 0.905), dark); // (the sliding door's rail)
  } else {
    add(pressed(sill(outline([[-E + 0.02, 0.42], [-E, 0.62], [-E + 0.02, 0.8, -E + 0.36, 0.86], [-0.95, 0.96], [1.5, 0.99], [E - 0.02, 0.98, E, 0.78], [E, 0.42]])), 1.8, 0.08), paint);
    // the glasshouse, its roof, and the pillars between the windows
    add(pressed(outline([[-1.0, 0.94], [-0.36, 1.46], [1.02, 1.48], [1.68, 0.97]]), 1.5, 0.05), glass);
    add(pressed(outline([[-0.42, 1.44], [-0.3, 1.54, 0, 1.55], [0.8, 1.56], [1.02, 1.55, 1.1, 1.45]]), 1.44, 0.05), paint);
    for (const sz of [-1, 1]) {
      add(new THREE.BoxGeometry(0.07, 0.84, 0.04).rotateZ(-0.888).translate(-0.68, 1.2, sz * 0.735), paint);
      add(new THREE.BoxGeometry(0.09, 0.54, 0.04).translate(0.36, 1.21, sz * 0.74), paint);
      add(new THREE.BoxGeometry(0.1, 0.84, 0.04).rotateZ(0.912).translate(1.35, 1.21, sz * 0.735), paint);
      for (const dx of [-0.72, 0.36, 1.3]) add(new THREE.BoxGeometry(0.015, 0.5, 0.012).translate(dx, 0.68, sz * 0.903), dark); // the doors' gaps
      for (const dx of [0.2, 1.12]) add(new THREE.BoxGeometry(0.16, 0.03, 0.03).translate(dx, 0.82, sz * 0.91), chrome); // …and handles
    }
  }
  // the nose: a grille, the bumpers, a number plate at each end, wing mirrors
  add(new THREE.BoxGeometry(0.05, 0.15, 0.9).translate(-E - 0.005, 0.64, 0), dark);
  for (const y of [0.6, 0.68]) add(new THREE.BoxGeometry(0.02, 0.018, 0.88).translate(-E - 0.035, y, 0), chrome);
  for (const s of [-1, 1]) {
    add(new THREE.BoxGeometry(0.14, 0.16, 1.66).translate(s * (E - 0.02), 0.42, 0), dark);
    add(new THREE.BoxGeometry(0.02, 0.11, 0.5).translate(s * (E + 0.055), 0.43, 0), 0xe8e6dc);
    add(new THREE.BoxGeometry(0.1, 0.12, 0.16).translate(van ? -E + 1.05 : -0.72, van ? 1.36 : 1.02, s * 0.97), dark);
    if (!taxi) add(new THREE.BoxGeometry(0.03, 0.13, 0.3).translate(-E - 0.002, 0.66, s * 0.62), 0xd8dde4); // headlights, off
  }
  // wheels: a tyre, a hubcap, a nut in the middle
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const wheel = (r, w, off, hex) => add(new THREE.CylinderGeometry(r, r, w, 18).rotateX(Math.PI / 2).translate(sx * AXLE, 0.34, sz * off), hex);
      wheel(0.34, 0.24, 0.77, 0x111111);
      wheel(0.2, 0.02, 0.896, chrome);
      wheel(0.06, 0.03, 0.9, dark);
    }
  }
  if (taxi) {
    // the checks, down both sides, two rows of them
    for (const sz of [-1, 1]) for (let i = 0; i < 22; i++) add(new THREE.BoxGeometry(0.08, 0.05, 0.012).translate(-0.86 + i * 0.08, 0.74 + (i % 2) * 0.05, sz * 0.903), dark);
  }
  return parts;
}

// 🚗 the garage as it always is: the cars nobody's moved, the pillars, the lines, the tubes. The hall
// builds this round its concrete (hall3d.js, through the room's placement), so it's a real garage
// whenever you look in, not an empty box; the cab only turns up when you do (buildParkingSet)
const CAB = [4.9, -3.1]; // the cab's bay (x, z): empty till you come round next to it
const TUBES = [3.6, -1.5, -6.5];
/** The garage's fixed things, metres: { paint: [[geometry, colour]], lamp: [[geometry, colour]] }. */
export function garage() {
  const paint = [
    // a red hatchback, a silver saloon, a van nobody's moved since 2019
    ...car(4.9, 4.7, 0xb3202a),
    ...car(4.9, -0.5, 0xb8bcc4),
    ...car(5.1, -8.3, 0x2b4a8a, { van: true }),
  ];
  // concrete: pillars between the bays, kerb stops, an oil stain where a car used to be
  // (poured like the walls: the hall adds them to those, so they're no draw of their own)
  const concrete = [-1.8, -7].map((z) => box(0.5, 3, 0.5, 2.4, 1.5, z));
  for (const z of [4.7, 2.1, -0.5, -3.1, -5.7, -8.3]) concrete.push(box(0.2, 0.12, 1.4, 7.1, 0.06, z));
  for (const z of [-1.8, -7]) {
    // a yellow band to back into, scuffed by everyone who did, and steel guards up the corners
    paint.push([box(0.52, 0.5, 0.52, 2.4, 1.2, z), 0xe8c21a]);
    for (const y of [1.08, 1.32]) paint.push([box(0.524, 0.07, 0.524, 2.4, y, z), 0x1a1a1c]);
    for (const x of [2.16, 2.64]) for (const e of [-0.24, 0.24]) paint.push([box(0.05, 0.9, 0.05, x, 0.45, z + e), 0x6a6e74]);
  }
  paint.push([new THREE.CylinderGeometry(0.9, 0.9, 0.004, 20).scale(1, 1, 0.7).translate(4.6, 0.006, 2.1), 0x14120f]);
  // the lines: bay by bay, and a yellow one down the aisle
  for (const z of [6, 3.4, 0.8, -1.8, -4.4, -7, -9.6]) paint.push([box(5, 0.012, 0.1, 5, 0.008, z), 0xe8e6dc]);
  paint.push([box(0.12, 0.012, 15.6, 2.35, 0.008, -1.8), 0xe8c21a]);
  // the fluorescent tubes' housings, and the tubes
  for (const z of TUBES) paint.push([box(0.24, 0.08, 1.3, 1.1, 2.96, z), 0x50545a]);
  const lamp = TUBES.map((z) => [box(0.12, 0.05, 1.2, 1.1, 2.9, z), 0xf2f8ff]);
  // everybody's tail lights (they left them on)
  for (const [x, z] of [[4.9, 4.7], [4.9, -0.5]]) for (const sz of [-0.65, 0.65]) lamp.push([box(0.05, 0.12, 0.28, x + 2.11, 0.72, z + sz), 0xff2020]);
  return { paint, lamp, concrete };
}
/** What you can't walk through in the garage (metres, main.js / world.js roomColliders): the parked
 *  cars and the pillars. (The cab's bay: only once there's a cab in it, main.js.) */
export const GARAGE_COLLIDERS = [{ rect: [2.7, 3.7, 7.2, 5.7] }, { rect: [2.7, -1.5, 7.2, 0.5] }, { rect: [2.7, -9.4, 7.5, -7.2] }, { circle: [2.4, -1.8, 0.4] }, { circle: [2.4, -7, 0.4] }];

function sign(text, sub, w, h, bg, fg) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = Math.round((512 * h) / w);
  const g = c.getContext('2d');
  g.fillStyle = bg;
  g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = fg;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = `900 ${Math.round(c.height * (sub ? 0.42 : 0.6))}px Inter, "Segoe UI Emoji", system-ui, sans-serif`;
  g.fillText(text, c.width / 2, c.height * (sub ? 0.38 : 0.52), c.width - 20);
  if (sub) {
    g.font = `700 ${Math.round(c.height * 0.2)}px Inter, system-ui, sans-serif`;
    g.fillText(sub, c.width / 2, c.height * 0.78, c.width - 20);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, toneMapped: false }));
}

/** What's only here when you are (the rest is garage(), built into the hall): the garage's lights,
 *  the cab with its engine running, a traffic cone for company, the way back in. In one group:
 *  built once, kept for every blackout. */
export function buildParkingSet() {
  const set = new THREE.Group();
  set.add(new THREE.HemisphereLight(0xd6e4ff, 0x1c1c1c, 1.1));
  const tubes = [];
  for (const z of TUBES) {
    const l = new THREE.PointLight(0xe8f2ff, 5, 9, 2);
    l.position.set(1.1, 2.6, z);
    set.add(l);
    tubes.push(l);
  }
  const lit = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.25 });
  const glow = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });

  // the cab (engine running), and the cone
  set.add(new THREE.Mesh(painted([
    ...car(...CAB, 0xffc21a, { taxi: true }),
    [new THREE.ConeGeometry(0.17, 0.5, 12).translate(0.45, 0.27, -3.9), 0xff6a10],
    [box(0.36, 0.04, 0.36, 0.45, 0.02, -3.9), 0xff6a10],
  ]), lit));
  // what glows: the cab's headlights and tail lights
  const g = [];
  for (const sz of [-0.6, 0.6]) g.push([box(0.05, 0.14, 0.32, CAB[0] - 2.11, 0.66, CAB[1] + sz), 0xfff6c8]);
  for (const sz of [-0.65, 0.65]) g.push([box(0.05, 0.12, 0.28, CAB[0] + 2.11, 0.72, CAB[1] + sz), 0xff2020]);
  const glows = new THREE.Mesh(painted(g), glow);
  set.add(glows);
  // the cab's sign on its roof, and what it charged you
  const taxi = sign('TAXI', '$20 · ALREADY PAID (BY YOU)', 1.0, 0.34, '#ffd21a', '#111');
  taxi.position.set(CAB[0] + 0.1, 1.82, CAB[1]);
  taxi.rotation.y = -Math.PI / 2;
  set.add(taxi);
  const back = taxi.clone();
  back.rotation.y = Math.PI / 2;
  back.position.x += 0.02;
  set.add(back);
  // the way back in (where you are's on the far wall in neon: hall3d.js)
  const exit = sign('🎰 CASINO ➜', 'THE WAY YOU CAME IN. PROBABLY.', 1.8, 0.6, '#0f6b2e', '#fff');
  exit.position.set(0, 2.75, 5.96);
  exit.rotation.y = Math.PI;
  set.add(exit);
  set.userData = { tubes, flicker: glows };
  return set;
}

/**
 * The set's shaders, compiled for the garage's room (its light, its clipping planes) in the
 * background. (The hall's are done while you're lying on the concrete: main.js comeRound.)
 */
export function warmParkingSet(set, planes, camera) {
  const scene = new THREE.Scene();
  scene.environment = roomEnv(getRenderer(), () => new RoomEnvironment()); // (as Stage3D does)
  scene.add(set);
  return warm(scene, { target: scene, planes, camera }).then(() => set.parent === scene && scene.remove(set));
}

/** The garage, as a room you come round in: on your back, then up on your feet. */
export class ParkingScene extends Stage3D {
  constructor(container, set) {
    super(container, 62);
    this.set = set;
    this.scene.add(set);
    this.t = 0;
    this.camera.position.set(WAKE[0], 0.22, WAKE[1] + 0.3);
    this.look = new THREE.Vector3();
  }

  update(dt, t) {
    this.t += dt;
    const k = this.t;
    // the tube over you can't decide whether it's on
    const on = Math.sin(t * 23) + Math.sin(t * 7.3) > -0.6;
    this.set.userData.tubes[1].intensity = on ? 5 : 0.4;
    // on your back, staring at the ceiling … then sitting up … then on your feet, looking down the aisle
    const up = smooth((k - 1.8) / 2.2);
    const sit = smooth((k - 1.2) / 1.2);
    const cam = this.camera;
    cam.position.set(WAKE[0] + Math.sin(k * 0.7) * 0.03 * (1 - up), 0.22 + sit * 0.5 + up * (EYE - 0.72), WAKE[1] + 0.3 * (1 - up));
    this.look.set(WAKE[0] + 0.2 * (1 - sit), THREE.MathUtils.lerp(cam.position.y + 6, EYE, sit), WAKE[1] - THREE.MathUtils.lerp(0.4, 6, sit));
    cam.lookAt(this.look);
    cam.rotateZ((1 - up) * (0.25 + Math.sin(k * 1.1) * 0.06)); // the room's still going round a bit
  }

  /** (the set isn't thrown away with the room: the next blackout uses it again) */
  dispose() {
    this.scene.remove(this.set);
    super.dispose();
  }
}
