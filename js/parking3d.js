// 🅿️ The casino's parking garage, level P2: where you come round after drinking past the end of the
// Tipsy-meter™. A room off the hall like the hotel (main.js venues), roped off the rest of the time.
// You wake up on the concrete next to a cab with its engine running, a traffic cone for company,
// and $20 less. Then you get up and walk back in through the archway, like nothing happened.
//
// Units: metres (eye 1.64). The hall builds the garage's concrete walls, floor and ceiling round
// its box; this is everything in it. It's all built (and its shaders compiled) while nobody's
// passed out yet, then handed to the room when somebody does: coming round never freezes.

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

/** A car, nose to the aisle (-x), parked in a bay centred on (x, z). */
function car(x, z, paint, { taxi = false, van = false } = {}) {
  const L = van ? 4.6 : 4.2;
  const H = van ? 1.25 : 0.72;
  const glass = 0x1d2430;
  const parts = [
    [box(L, H, 1.8, x, 0.3 + H / 2, z), paint],
    [box(van ? L * 0.7 : 2.1, van ? 0.7 : 0.58, 1.62, x + (van ? 0.45 : 0.35), 0.3 + H + (van ? 0.35 : 0.29), z), van ? paint : glass],
    [box(0.06, 0.16, 1.5, x - L / 2 - 0.01, 0.62, z), 0x9aa0a8], // a grille
  ];
  if (van) parts.push([box(0.04, 0.5, 1.5, x - L / 2 + 0.2, 1.75, z), glass]);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) parts.push([new THREE.CylinderGeometry(0.34, 0.34, 0.24, 14).rotateX(Math.PI / 2).translate(x + sx * (L / 2 - 0.75), 0.34, z + sz * 0.84), 0x111111]);
  }
  if (taxi) parts.push([box(L * 0.98, 0.12, 0.04, x, 0.75, z + 0.91), 0x111111], [box(L * 0.98, 0.12, 0.04, x, 0.75, z - 0.91), 0x111111]); // the checks, sort of
  return painted(parts);
}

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

/** Everything in the garage, in one group (and its lights): built once, kept for every blackout. */
export function buildParkingSet() {
  const set = new THREE.Group();
  set.add(new THREE.HemisphereLight(0xd6e4ff, 0x1c1c1c, 1.1));
  const tubes = [];
  for (const z of [3.6, -1.5, -6.5]) {
    const l = new THREE.PointLight(0xe8f2ff, 5, 9, 2);
    l.position.set(1.1, 2.6, z);
    set.add(l);
    tubes.push(l);
  }
  const lit = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.25 });
  const flat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0 });
  const glow = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });

  // the cars: a red hatchback, a silver saloon, the cab (engine running), a van nobody's moved since 2019
  set.add(new THREE.Mesh(mergeGeometries([car(4.9, 4.7, 0xb3202a), car(4.9, -0.5, 0xb8bcc4), car(4.9, -3.1, 0xffc21a, { taxi: true }), car(5.1, -8.3, 0x2b4a8a, { van: true })]), lit));
  // concrete: pillars between the bays, kerb stops, a cone, an oil stain where a car used to be
  const stuff = [];
  for (const z of [-1.8, -7]) stuff.push([box(0.5, 3, 0.5, 2.4, 1.5, z), 0x8c8a84], [box(0.52, 0.5, 0.52, 2.4, 1.2, z), 0xe8c21a]);
  for (const z of [4.7, 2.1, -0.5, -3.1, -5.7, -8.3]) stuff.push([box(0.2, 0.12, 1.4, 7.1, 0.06, z), 0x9a968c]);
  stuff.push([new THREE.ConeGeometry(0.17, 0.5, 12).translate(0.45, 0.27, -3.9), 0xff6a10], [box(0.36, 0.04, 0.36, 0.45, 0.02, -3.9), 0xff6a10]);
  stuff.push([new THREE.CylinderGeometry(0.9, 0.9, 0.004, 20).scale(1, 1, 0.7).translate(4.6, 0.006, 2.1), 0x14120f]);
  // the lines: bay by bay, and a yellow one down the aisle
  for (const z of [6, 3.4, 0.8, -1.8, -4.4, -7, -9.6]) stuff.push([box(5, 0.012, 0.1, 5, 0.008, z), 0xe8e6dc]);
  stuff.push([box(0.12, 0.012, 15.6, 2.35, 0.008, -1.8), 0xe8c21a]);
  // the fluorescent tubes' housings
  for (const z of [3.6, -1.5, -6.5]) stuff.push([box(0.24, 0.08, 1.3, 1.1, 2.96, z), 0x50545a]);
  set.add(new THREE.Mesh(painted(stuff), flat));
  // what glows: the tubes (one of them flickers), the cab's headlights, everybody's tail lights
  const g = [];
  for (const z of [3.6, -1.5, -6.5]) g.push([box(0.12, 0.05, 1.2, 1.1, 2.9, z), 0xf2f8ff]);
  for (const sz of [-0.6, 0.6]) g.push([box(0.05, 0.14, 0.32, 2.79, 0.66, -3.1 + sz), 0xfff6c8]);
  for (const [x, z] of [[4.9, 4.7], [4.9, -0.5], [4.9, -3.1]]) for (const sz of [-0.65, 0.65]) g.push([box(0.05, 0.12, 0.28, x + 2.11, 0.72, z + sz), 0xff2020]);
  const glows = new THREE.Mesh(painted(g), glow);
  set.add(glows);
  // the cab's sign on its roof, and what it charged you
  const taxi = sign('TAXI', '$20 · ALREADY PAID (BY YOU)', 1.0, 0.34, '#ffd21a', '#111');
  taxi.position.set(5.0, 1.82, -3.1);
  taxi.rotation.y = -Math.PI / 2;
  set.add(taxi);
  const back = taxi.clone();
  back.rotation.y = Math.PI / 2;
  back.position.x += 0.02;
  set.add(back);
  // where you are, and the way back in
  const p2 = sign('🅿️ LEVEL P2', 'YOU ARE HERE. UNFORTUNATELY.', 3.4, 1.2, '#1b3f8f', '#fff');
  p2.position.set(3.3, 1.9, -9.97);
  set.add(p2);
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
