// 📢 What the happenings look like, in the hall (happenings.js runs them; this builds and moves
// what you see). Everything's at your roulette table or on the carpet round it, and everything's
// clicked where it is: a pile of abandoned chips, DJ Mild Sauce's starred chip, chips glowing on
// the felt and the carpet in the dark, a high roller's chips rolling past, a pigeon on the wheel.
// In a fire drill the whole hall goes red and everybody else in the casino walks out past you.
// The people at the table are table-sized, like Dave and Grandma (they stand on the felt), and
// everything's built and its shaders compiled while the browser's idle: a happening never
// freezes the frame.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildAvatar, animateAvatar } from './avatar.js';
import { addProp, hitSphere, later, warm } from './props3d.js';

const FLOOR = -8; // the carpet
const FELT = -0.42; // the table's felt (layout.js TABLE_Y)
const FIGURE_Y = 0.8; // a table-sized person's waist, standing on the felt (as Dave)
const FIGURE = 0.78;
const OFF = 13.6; // the table's right-hand edge, where people climb on
const rand = (a, b) => a + Math.random() * (b - a);

// ---------- 🧑‍🎤 who turns up ----------
const LOOKS = {
  dj: { skin: '#8d5524', hair: 'mohawk', hairColor: '#2de0ff', face: 'cool', top: 'sequin', glasses: 'shutters', neck: 'chain', held: 'mic', build: 'slim', pants: '#1f1f24', shoes: '#e8c35a' },
  roller: { skin: '#ffdbac', hair: 'short', hairColor: '#d9d9d9', facial: 'mustache', face: 'smirk', top: 'goldsuit', hat: 'tophat', glasses: 'monocle', held: 'moneybag', build: 'big' },
  guard: { skin: '#5c3a1e', hair: 'buzz', hairColor: '#1c120c', face: 'cool', top: 'tux', neck: 'necktie', glasses: 'aviators', build: 'big', pants: '#111111', shoes: '#0a0a0a' },
};

// ---------- 🪙 chips ----------
const CHIP_COLORS = [0xd62b2b, 0x1f9d4c, 0x161616, 0x7b3fbf, 0xe8a321, 0x2563eb];
const chipGeo = (r, h) => new THREE.CylinderGeometry(r, r, h, 20);
/** A few stacks of chips as one mesh (vertex colours): n chips, in stacks of up to `per`. */
function pileGeo(n, per = 6, r = 0.3, h = 0.07) {
  const parts = [];
  const c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const s = Math.floor(i / per);
    const a = s * 2.4;
    const g = chipGeo(r, h).translate(Math.cos(a) * (s ? 0.62 : 0), h * ((i % per) + 0.5), Math.sin(a) * (s ? 0.62 : 0));
    c.setHex(CHIP_COLORS[i % CHIP_COLORS.length]);
    const col = new Float32Array(g.attributes.position.count * 3);
    for (let k = 0; k < col.length; k += 3) c.toArray(col, k);
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    parts.push(g);
  }
  return mergeGeometries(parts);
}
// a soft glow to put under something (additive, on the floor or the felt)
let glowTex = null;
function glow() {
  if (!glowTex) {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const x = c.getContext('2d');
    const g = x.createRadialGradient(32, 32, 1, 32, 32, 31);
    g.addColorStop(0, 'rgba(255,240,170,1)');
    g.addColorStop(0.4, 'rgba(255,200,80,0.45)');
    g.addColorStop(1, 'rgba(255,160,40,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, 64, 64);
    glowTex = new THREE.CanvasTexture(c);
    glowTex.colorSpace = THREE.SRGBColorSpace;
  }
  return new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
}

// a five-pointed star, r across (DJ Mild Sauce's chip has one; so does a pile of free money)
function starGeo(r) {
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const k = i % 2 ? r * 0.42 : r;
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    shape[i ? 'lineTo' : 'moveTo'](Math.cos(a) * k, Math.sin(a) * k);
  }
  return new THREE.ExtrudeGeometry(shape, { depth: r * 0.2, bevelEnabled: false }).translate(0, 0, -r * 0.1);
}

// ---------- 🐦 the pigeon ----------
function buildPigeon() {
  const parts = [];
  const paint = (g, hex) => {
    const c = new THREE.Color(hex);
    const col = new Float32Array(g.attributes.position.count * 3);
    for (let k = 0; k < col.length; k += 3) c.toArray(col, k);
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    parts.push(g.index ? g.toNonIndexed() : g);
  };
  paint(new THREE.SphereGeometry(0.32, 12, 8).scale(1, 0.85, 1.55).translate(0, 0.42, 0), 0x8a909c); // body
  paint(new THREE.SphereGeometry(0.2, 10, 8).scale(1, 1.1, 1).translate(0, 0.66, 0.34), 0x4d6b5e); // the shiny neck
  paint(new THREE.SphereGeometry(0.15, 10, 8).translate(0, 0.84, 0.42), 0x6f7684); // head
  paint(new THREE.ConeGeometry(0.04, 0.14, 6).rotateX(Math.PI / 2).translate(0, 0.82, 0.6), 0x2a2420); // beak
  for (const s of [-1, 1]) paint(new THREE.SphereGeometry(0.035, 6, 4).translate(s * 0.1, 0.88, 0.5), 0xff7a1a); // beady orange eyes
  paint(new THREE.BoxGeometry(0.3, 0.05, 0.42).translate(0, 0.42, -0.6), 0x3d424c); // tail
  for (const s of [-1, 1]) paint(new THREE.CylinderGeometry(0.025, 0.025, 0.26, 5).translate(s * 0.1, 0.13, 0.04), 0xd0607a); // pink legs
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 });
  const g = new THREE.Group();
  const body = new THREE.Mesh(mergeGeometries(parts.map((p) => (p.index ? p.toNonIndexed() : p))), mat);
  body.castShadow = true;
  g.add(body);
  const wings = [-1, 1].map((s) => {
    const w = new THREE.Group();
    w.position.set(s * 0.26, 0.5, 0.05);
    const geo = new THREE.BoxGeometry(0.62, 0.05, 0.5).translate(s * 0.28, 0, -0.08);
    const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0x737a86, roughness: 0.75 }));
    w.add(m);
    g.add(w);
    return w;
  });
  g.userData.wings = wings;
  g.scale.setScalar(1.15);
  return g;
}

// ---------- 🚨 a fire-drill beacon: a red dome, and a beam going round ----------
function buildBeacon() {
  const g = new THREE.Group();
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.55, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xff2020, toneMapped: false }));
  g.add(dome);
  const beamGeo = mergeGeometries([0, Math.PI].map((a) => new THREE.ConeGeometry(2.6, 14, 16, 1, true).translate(0, -7, 0).rotateZ(Math.PI / 2).rotateY(a)));
  const beam = new THREE.Mesh(beamGeo, new THREE.MeshBasicMaterial({ color: 0xff2a2a, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
  beam.position.y = 0.3;
  g.add(beam);
  g.userData.beam = beam;
  g.visible = false;
  return g;
}

// ---------- 🏃 the fire drill's crowd: everybody else in the casino, heading for the exits ----------
// Hands up, mouths open, walking calmly. CALMLY. Nine people are three instanced meshes (heads and
// hands, bodies, legs: each tinted per person), so a hall full of evacuees costs three draws.
const CROWD = 9;
const HIP = 5.6; // hall units: a staff-sized person (a head shorter than you)
const SKINS = [0xffdbac, 0xf1c27d, 0xe0ac69, 0xc68642, 0x8d5524, 0x5c3a1e];
const SHIRTS = [0xe8394a, 0x2f7de1, 0xf2c14e, 0x3fbf7f, 0xb04dff, 0xffffff, 0xff7a1a, 0x1fb5c9, 0xff5fa2];
const PANTS = [0x1f2a44, 0x2b2b30, 0x5a4a32, 0x3a3f4a, 0x16324f];
function tinted(list) {
  const c = new THREE.Color();
  return mergeGeometries(
    list.map(([g, shade]) => {
      const n = g.index ? g.toNonIndexed() : g;
      c.setScalar(shade);
      const col = new Float32Array(n.attributes.position.count * 3);
      for (let k = 0; k < col.length; k += 3) c.toArray(col, k);
      n.setAttribute('color', new THREE.BufferAttribute(col, 3));
      return n;
    })
  );
}
function buildCrowd() {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 });
  // (in a person's own frame: x across, y up from the hips, z the way they face)
  const arm = (s) => new THREE.CylinderGeometry(0.32, 0.3, 4, 6).translate(0, 2, 0).rotateZ(-s * 0.42).translate(s * 1.35, 4.0, 0);
  const hand = (s) => new THREE.SphereGeometry(0.46, 8, 6).translate(s * (1.35 + Math.sin(0.42) * 4.3), 4.0 + Math.cos(0.42) * 4.3, 0);
  const bodies = tinted([
    [new THREE.CylinderGeometry(1.25, 1.45, 4.6, 12).translate(0, 2.3, 0), 1],
    [new THREE.SphereGeometry(1.3, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.4, 1).translate(0, 4.6, 0), 1],
    [arm(-1), 0.92],
    [arm(1), 0.92],
  ]);
  const heads = tinted([
    [new THREE.SphereGeometry(1.15, 14, 10).translate(0, 6.3, 0), 1],
    [new THREE.SphereGeometry(1.2, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.42).translate(0, 6.38, -0.06), 0.2], // hair
    [new THREE.SphereGeometry(0.14, 6, 4).translate(-0.4, 6.5, 1.02), 0.02], // eyes…
    [new THREE.SphereGeometry(0.14, 6, 4).translate(0.4, 6.5, 1.02), 0.02],
    [new THREE.SphereGeometry(0.24, 8, 6).scale(1, 1.3, 0.6).translate(0, 5.85, 1.04), 0.05], // …and a mouth going "O"
    [hand(-1), 1],
    [hand(1), 1],
  ]);
  const legs = tinted([
    [new THREE.CylinderGeometry(0.55, 0.45, HIP - 0.4, 8).translate(0, -(HIP - 0.4) / 2, 0), 1],
    [new THREE.BoxGeometry(1.0, 0.5, 1.7).translate(0, -HIP + 0.25, 0.35), 0.08], // shoes
  ]);
  const im = (geo, n) => {
    const m = new THREE.InstancedMesh(geo, mat, n);
    m.frustumCulled = false; // (they walk all over the hall: one box round all of them would be the hall)
    m.visible = false;
    return m;
  };
  const crowd = { heads: im(heads, CROWD), bodies: im(bodies, CROWD), legs: im(legs, CROWD * 2) };
  const c = new THREE.Color();
  for (let i = 0; i < CROWD; i++) {
    crowd.heads.setColorAt(i, c.setHex(SKINS[i % SKINS.length]));
    crowd.bodies.setColorAt(i, c.setHex(SHIRTS[i % SHIRTS.length]));
    crowd.legs.setColorAt(i * 2, c.setHex(PANTS[i % PANTS.length]));
    crowd.legs.setColorAt(i * 2 + 1, c);
  }
  return crowd;
}

/**
 * @param wheel    the roulette wheel (the hall's scene, camera, per-frame hook)
 * @param board    the LED board by the wheel (props3d.js)
 * @param spotPos(key)  where a betting spot is on the felt (table3d.js)
 * @param you      the first-person controller
 * @param route(p, q)   the way across the hall from p to q, down the aisles (main.js floorRoute)
 * @param roomAt(x, z)  how much room there is to stand at x, z (0: in something)
 * @param exits()  every archway: { out: a point just in front of it, in: a point inside }
 */
export function createHappenings3d({ wheel, board, spotPos, you, route, roomAt, exits }) {
  const scene = wheel.scene;
  const tmp = new THREE.Vector3();

  // ---------- built while nobody's looking ----------
  const cast = {}; // the people, ready to go on
  for (const id of Object.keys(LOOKS)) {
    later(() => {
      const a = buildAvatar(LOOKS[id]);
      a.root.scale.setScalar(FIGURE);
      cast[id] = a;
      warm(a.root);
    });
  }
  let pigeonObj = null;
  const beacons = [];
  // (a good fat pile, glowing, with a gold star turning over it: you can't miss it from your spot)
  const pileMesh = new THREE.Mesh(pileGeo(24, 6, 0.4, 0.09), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, emissive: 0x3a2600 }));
  const pileGlow = new THREE.Mesh(new THREE.PlaneGeometry(5, 5).rotateX(-Math.PI / 2), glow());
  const pileStar = new THREE.Mesh(starGeo(0.7), new THREE.MeshBasicMaterial({ color: 0xffe14d, toneMapped: false }));
  const pile = new THREE.Group();
  pileGlow.position.y = 0.03;
  pileStar.position.y = 2.2;
  pile.add(pileMesh, pileGlow, pileStar);
  pile.visible = false;
  // the blackout's chips, and the high roller's: instanced, a draw each however many there are
  const FLOOR_N = 10;
  const ROLL_N = 14;
  const floorChips = new THREE.InstancedMesh(chipGeo(0.5, 0.11), new THREE.MeshBasicMaterial({ userData: { shine: 0 }, color: 0xffe9a0, toneMapped: false }), FLOOR_N);
  const floorGlow = new THREE.InstancedMesh(new THREE.PlaneGeometry(3.2, 3.2).rotateX(-Math.PI / 2), glow(), FLOOR_N);
  const rollChips = new THREE.InstancedMesh(chipGeo(0.42, 0.1).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ roughness: 0.45 }), ROLL_N);
  for (let i = 0; i < ROLL_N; i++) rollChips.setColorAt(i, new THREE.Color(CHIP_COLORS[i % CHIP_COLORS.length]));
  const tower = new THREE.Mesh(pileGeo(26, 26, 0.36, 0.075), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45 }));
  const djChip = new THREE.Group();
  {
    const chip = new THREE.Mesh(chipGeo(0.32, 0.08), new THREE.MeshStandardMaterial({ color: 0xffc83d, metalness: 0.8, roughness: 0.3 }));
    chip.position.y = 0.04;
    const star = new THREE.Mesh(starGeo(0.38), new THREE.MeshBasicMaterial({ color: 0xffe14d, toneMapped: false }));
    star.position.y = 0.75;
    djChip.add(chip, star);
    djChip.userData.star = star;
  }
  for (const o of [floorChips, floorGlow, rollChips]) {
    o.frustumCulled = false;
    o.count = 0;
  }
  for (const o of [pile, floorChips, floorGlow, rollChips, tower, djChip]) {
    o.visible = false;
    scene.add(o);
  }
  later(() => {
    pigeonObj = buildPigeon();
    pigeonObj.visible = false;
    scene.add(pigeonObj);
    // on top of the LED board, and on the pit boss's podium
    board.root.updateMatrixWorld(true);
    const top = board.root.localToWorld(new THREE.Vector3(0, 14.6, 0));
    for (const p of [top, new THREE.Vector3(0, FLOOR + 11.2, -18)]) {
      const b = buildBeacon();
      b.position.copy(p);
      scene.add(b);
      beacons.push(b);
    }
    for (const o of [pile, floorChips, floorGlow, rollChips, tower, djChip, pigeonObj, ...beacons]) warm(o);
  });

  // ---------- 🚶 table-sized people ----------
  const people = new Set();
  /** Someone climbs on at the right-hand edge and walks to `spot` (on the felt), then faces you. */
  function person(id, spot, onThere) {
    const a = cast[id] || ((cast[id] = buildAvatar(LOOKS[id])), cast[id].root.scale.setScalar(FIGURE), cast[id]);
    const from = new THREE.Vector3(OFF, FIGURE_Y, spot[1]);
    const to = new THREE.Vector3(spot[0], FIGURE_Y, spot[1]);
    a.root.position.copy(from);
    scene.add(a.root);
    const p = { a, from, to, t: 0, phase: 'in', onThere, wave: false };
    p.leave = (then) => {
      if (p.phase === 'out' || p.phase === 'gone') return;
      p.phase = 'out';
      p.t = 0;
      p.then = then;
      [p.from, p.to] = [p.to.clone(), p.from];
    };
    p.chest = () => a.root.localToWorld(new THREE.Vector3(0, 0.4, 0));
    people.add(p);
    return p;
  }
  function stepPeople(dt, t) {
    for (const p of people) {
      p.t += dt;
      const { a } = p;
      const dist = p.from.distanceTo(p.to);
      const walking = p.phase === 'in' || p.phase === 'out';
      if (walking) {
        const k = Math.min(1, (p.t * 2.2) / Math.max(0.1, dist));
        a.root.position.lerpVectors(p.from, p.to, k);
        a.root.rotation.y = Math.atan2(p.to.x - p.from.x, p.to.z - p.from.z);
        const stride = Math.sin(t * 8) * 0.45;
        a.legs[0].rotation.x = stride;
        a.legs[1].rotation.x = -stride;
        a.armR.g.rotation.set(-stride * 0.4, 0, 0.1);
        a.body.position.y = Math.abs(Math.sin(t * 8)) * 0.05;
        if (k >= 1) {
          if (p.phase === 'in') {
            p.phase = 'here';
            p.onThere?.();
          } else {
            p.phase = 'gone';
            scene.remove(a.root);
            people.delete(p);
            p.then?.();
          }
        }
      } else {
        // stood there: face you, and get on with being a celebrity
        a.legs[0].rotation.x = a.legs[1].rotation.x = 0;
        const want = Math.atan2(you.pos.x - a.root.position.x, you.pos.z - a.root.position.z);
        let d = want - a.root.rotation.y;
        d = Math.atan2(Math.sin(d), Math.cos(d));
        a.root.rotation.y += d * Math.min(1, dt * 5);
        animateAvatar(a, t, { emote: p.wave ? 'wave' : null });
      }
    }
  }

  /** Click the person (while they're stood there) for fn. Returns a function that stops it. */
  function selfie(p, fn) {
    return addProp({
      pick(ray) {
        if (p.phase !== 'here') return null;
        const d = hitSphere(ray, p.chest(), 1.1);
        return d === null ? null : { distance: d, label: '⭐ <b>DJ Mild Sauce</b> · click for a selfie', use: fn };
      },
    });
  }

  // ---------- 🚨 the fire alarm: the hall goes red, the beacons turn, and everybody leaves ----------
  let alarmOn = false;
  const tints = []; // [light, its colour, its ground colour] while the alarm's on
  function alarm(on) {
    alarmOn = on;
    if (on) {
      tints.length = 0;
      scene.traverse((o) => o.isLight && tints.push([o, o.color.clone(), o.groundColor?.clone()]));
      evacuate();
    } else {
      for (const [l, c, g] of tints) {
        l.color.copy(c);
        if (g) l.groundColor.copy(g);
      }
      tints.length = 0;
    }
    beacons.forEach((b) => (b.visible = on));
  }
  function redden(t) {
    const k = 0.5 + 0.5 * Math.sin(t * 7);
    for (const [l, c, g] of tints) {
      l.color.setRGB(1, 0.1 + 0.12 * k, 0.07 + 0.08 * k).multiplyScalar(Math.max(c.r, c.g, c.b) * (0.7 + 0.55 * k));
      if (g) l.groundColor.setRGB(0.45, 0.03, 0.02);
    }
    for (const b of beacons) b.userData.beam.rotation.y = t * 5;
  }

  // the crowd: they come from wherever you weren't looking, and head for the archways you can see
  let crowd = null;
  later(() => {
    crowd = buildCrowd();
    for (const m of Object.values(crowd)) {
      scene.add(m);
      warm(m);
    }
  });
  const walkers = []; // { from, goal, path, seg, segT, p, yaw, speed, wait, stride, live }
  const frustum = new THREE.Frustum();
  const pv = new THREE.Matrix4();
  const ball = new THREE.Sphere();
  function evacuate() {
    if (!crowd || !exits || !route || !roomAt) return;
    const cam = wheel.camera;
    pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    frustum.setFromProjectionMatrix(pv);
    const all = exits();
    if (!all.length) return;
    const seen = all.filter((e) => frustum.containsPoint(tmp.set(e.out.x, FLOOR + 8, e.out.z)));
    const goals = seen.length ? seen : all;
    walkers.length = 0;
    for (let tries = 0; walkers.length < CROWD && tries < 400; tries++) {
      const a = rand(0, Math.PI * 2);
      const r = rand(16, 72);
      const x = you.pos.x + Math.sin(a) * r;
      const z = you.pos.z + Math.cos(a) * r;
      if (x < -95 || x > 95 || z < -62 || z > 56 || roomAt(x, z) < 2.6) continue;
      if (frustum.intersectsSphere(ball.set(tmp.set(x, FLOOR + 6, z), 8))) continue; // (nobody pops up in front of you)
      if (walkers.some((w) => Math.hypot(w.from.x - x, w.from.z - z) < 6)) continue;
      const near = (e) => Math.hypot(e.out.x - x, e.out.z - z);
      const goal = goals.reduce((b, e) => (near(e) < near(b) ? e : b));
      walkers.push({ from: new THREE.Vector3(x, 0, z), goal, path: null, seg: 0, segT: 0, p: new THREE.Vector3(x, 0, z), yaw: 0, speed: rand(13, 17), wait: walkers.length * 0.3, stride: rand(0, 6), live: true });
    }
    for (const m of Object.values(crowd)) m.visible = walkers.length > 0;
  }
  const P = new THREE.Matrix4();
  const L = new THREE.Matrix4();
  const R = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const UP = new THREE.Vector3(0, 1, 0);
  const ONE = new THREE.Vector3(1, 1, 1);
  const NONE = new THREE.Vector3(0, 0, 0);
  function stepCrowd(dt) {
    if (!crowd?.bodies.visible) return;
    let routed = false;
    let any = false;
    walkers.forEach((w, i) => {
      if (w.live && (w.wait -= dt) <= 0) {
        // the way out, worked out one person a frame (it's a search over the whole floor)
        if (!w.path && !routed) {
          routed = true;
          w.path = [w.from, ...route(w.from, w.goal.out), w.goal.in];
          w.yaw = Math.atan2(w.path[1].x - w.from.x, w.path[1].z - w.from.z);
        }
        if (w.path) {
          let go = w.speed * dt;
          while (go > 0 && w.seg < w.path.length - 1) {
            const a = w.path[w.seg];
            const b = w.path[w.seg + 1];
            const len = Math.max(0.001, Math.hypot(b.x - a.x, b.z - a.z));
            const step = Math.min(go, len - w.segT);
            w.segT += step;
            go -= step;
            if (w.segT >= len - 1e-4) {
              w.seg++;
              w.segT = 0;
            }
          }
          if (w.seg >= w.path.length - 1) w.live = false; // through the archway: gone
          else {
            const a = w.path[w.seg];
            const b = w.path[w.seg + 1];
            const len = Math.max(0.001, Math.hypot(b.x - a.x, b.z - a.z));
            w.p.set(a.x + ((b.x - a.x) * w.segT) / len, 0, a.z + ((b.z - a.z) * w.segT) / len);
            // facing the way they're walking (turning, not snapping)
            let d = Math.atan2(b.x - a.x, b.z - a.z) - w.yaw;
            d = Math.atan2(Math.sin(d), Math.cos(d));
            w.yaw += d * Math.min(1, dt * 8);
            w.stride += w.speed * dt * 0.5;
          }
        }
      }
      const show = w.live && !!w.path;
      if (w.live) any = true;
      const swing = Math.sin(w.stride) * 0.6;
      P.compose(tmp.set(w.p.x, FLOOR + HIP + Math.abs(Math.cos(w.stride)) * 0.3, w.p.z), q.setFromAxisAngle(UP, w.yaw), show ? ONE : NONE);
      crowd.bodies.setMatrixAt(i, P);
      crowd.heads.setMatrixAt(i, P);
      crowd.legs.setMatrixAt(i * 2, L.copy(P).multiply(R.makeTranslation(-0.62, 0, 0)).multiply(R.makeRotationX(swing)));
      crowd.legs.setMatrixAt(i * 2 + 1, L.copy(P).multiply(R.makeTranslation(0.62, 0, 0)).multiply(R.makeRotationX(-swing)));
    });
    for (let i = walkers.length; i < CROWD; i++) {
      P.makeScale(0, 0, 0);
      crowd.bodies.setMatrixAt(i, P);
      crowd.heads.setMatrixAt(i, P);
      crowd.legs.setMatrixAt(i * 2, P);
      crowd.legs.setMatrixAt(i * 2 + 1, P);
    }
    for (const m of Object.values(crowd)) {
      m.instanceMatrix.needsUpdate = true;
      if (!any) m.visible = false;
    }
  }

  // ---------- 💡 the blackout ----------
  let dark = 0; // 0 lights on … 1 off
  let darkWant = 0;
  let baseExp = null;
  function lights(off) {
    if (baseExp === null) baseExp = wheel.renderer.toneMappingExposure;
    darkWant = off ? 1 : 0;
  }

  // ---------- 🤏 a pile of chips somebody left behind ----------
  let unpile = null;
  const PILE = new THREE.Vector3(7.2, FELT, 1.8); // on the felt, just right of the wheel
  function showPile(onTake) {
    pile.position.copy(PILE);
    pile.visible = true;
    unpile?.();
    unpile = addProp({
      pick(ray) {
        const d = hitSphere(ray, tmp.copy(PILE).setY(FELT + 0.8), 2);
        return d === null ? null : { distance: d, label: '🤏 <b>Abandoned chips</b> · click to pocket them', use: () => onTake(pile.getWorldPosition(new THREE.Vector3()).setY(FELT + 0.5)) };
      },
    });
  }
  function hidePile() {
    pile.visible = false;
    unpile?.();
    unpile = null;
  }

  // ---------- 💡 chips glowing on the carpet, all round you ----------
  const lying = []; // [{ p: Vector3, live }]
  let unfloor = null;
  const m4 = new THREE.Matrix4();
  const spin = new THREE.Matrix4();
  // (some on your table, in front of you: you see them the moment it goes dark. The rest are on
  // the carpet round you, for the ones who look)
  const DECOR = [[-9.4, 3.7], [9.4, 3.8], [-6.1, -4.1], [6.2, -4.1], [-4.6, 5.3], [4.8, 5.2], [-6.9, 0.2], [7.0, -0.6]]; // (scenery.js's chips)
  function scatter(onTap) {
    lying.length = 0;
    const home = you.pos;
    let tries = 0;
    while (lying.length < 6 && tries++ < 400) {
      const x = rand(-10.4, 10.4);
      const z = rand(-4.5, 12.3);
      if (Math.hypot(x, z) < 5.8) continue; // (the wheel)
      if (DECOR.some(([cx, cz]) => Math.hypot(x - cx, z - cz) < 1.4)) continue;
      if (lying.some((l) => Math.hypot(l.p.x - x, l.p.z - z) < 3)) continue;
      lying.push({ p: new THREE.Vector3(x, FELT + 0.06, z), live: true, spin: rand(0, 6) });
    }
    tries = 0;
    while (lying.length < FLOOR_N && tries++ < 400) {
      const a = rand(0, Math.PI * 2);
      const r = rand(5.5, 15);
      const x = home.x + Math.sin(a) * r;
      const z = home.z + Math.cos(a) * r;
      if (Math.abs(x) < 14 && z < 16.8) continue; // (under the table)
      if ([[-8.6, 19.4], [8.6, 19.4], [-14.9, 5.5], [-14.9, 11.5], [14.9, 5.5], [14.9, 11.5]].some(([cx, cz]) => Math.hypot(x - cx, z - cz) < 2.6)) continue; // (under a chair)
      if (lying.some((l) => Math.hypot(l.p.x - x, l.p.z - z) < 2.4)) continue;
      lying.push({ p: new THREE.Vector3(x, FLOOR + 0.06, z), live: true, spin: rand(0, 6) });
    }
    floorChips.count = floorGlow.count = lying.length;
    placeFloor(0);
    floorChips.visible = floorGlow.visible = true;
    unfloor?.();
    unfloor = addProp({
      pick(ray) {
        let best = null;
        for (const l of lying) {
          if (!l.live) continue;
          const d = hitSphere(ray, l.p, 1.5);
          if (d !== null && (!best || d < best.d)) best = { d, l };
        }
        if (!best) return null;
        return {
          distance: best.d,
          label: `✨ <b>A chip on the ${best.l.p.y > FLOOR + 1 ? 'felt' : 'carpet'}</b> · click to pick it up (nobody can see you)`,
          use: () => {
            best.l.live = false;
            placeFloor(0);
            onTap(best.l.p.clone().setY(best.l.p.y + 1));
          },
        };
      },
    });
  }
  function placeFloor(t) {
    lying.forEach((l, i) => {
      const s = l.live ? 1 : 0;
      m4.makeRotationY(l.spin + t * 0.6).scale(tmp.set(s, s, s)).setPosition(l.p);
      floorChips.setMatrixAt(i, m4);
      m4.makeScale(s * (0.9 + Math.sin(t * 4 + i) * 0.12), 1, s * (0.9 + Math.sin(t * 4 + i) * 0.12)).setPosition(l.p.x, l.p.y + 0.03, l.p.z);
      floorGlow.setMatrixAt(i, m4);
    });
    floorChips.instanceMatrix.needsUpdate = floorGlow.instanceMatrix.needsUpdate = true;
  }
  function unscatter() {
    floorChips.visible = floorGlow.visible = false;
    unfloor?.();
    unfloor = null;
    lying.length = 0;
  }

  // ---------- 💰 a high roller's tower, and his chips rolling past ----------
  const rolling = []; // [{ a, b, c (bezier), t, dur, live, off }]
  let unroll = null;
  const TOWER = new THREE.Vector3(9.4, FELT, -1.2);
  let topple = -1; // 0..1 while it's going over
  function towerUp() {
    tower.position.copy(TOWER);
    tower.rotation.set(0, 0, 0);
    tower.visible = true;
    topple = -1;
  }
  function towerDown(onTap) {
    topple = 0;
    rolling.length = 0;
    for (let i = 0; i < ROLL_N; i++) {
      const z = rand(7.2, 12.2);
      rolling.push({
        a: new THREE.Vector3(TOWER.x - 1, FELT + 0.42, TOWER.z + rand(-0.4, 0.4)),
        b: new THREE.Vector3(rand(8, 9.5), FELT + 0.42, z),
        c: new THREE.Vector3(-14.5, FELT + 0.42, z),
        t: -i * 0.12 - 0.35,
        dur: rand(2.6, 4),
        live: true,
        spin: rand(0, 6),
      });
    }
    rollChips.count = ROLL_N;
    rollChips.visible = true;
    unroll?.();
    unroll = addProp({
      pick(ray) {
        let best = null;
        for (const r of rolling) {
          if (!r.live || r.t < 0 || r.t > 1) continue;
          const d = hitSphere(ray, r.p, 1.0);
          if (d !== null && (!best || d < best.d)) best = { d, r };
        }
        if (!best) return null;
        return {
          distance: best.d,
          label: '💰 <b>Somebody else\'s chip</b> · click to grab it',
          use: () => {
            best.r.live = false;
            onTap(best.r.p.clone());
          },
        };
      },
    });
  }
  const bz = (r, k, out) => {
    const u = 1 - k;
    return out.set(0, 0, 0).addScaledVector(r.a, u * u).addScaledVector(r.b, 2 * u * k).addScaledVector(r.c, k * k);
  };
  function stepRolling(dt) {
    if (topple >= 0 && topple < 1) {
      topple = Math.min(1, topple + dt * 1.6);
      tower.rotation.z = (topple * topple * Math.PI) / 2; // timber!
      if (topple >= 1) tower.visible = false;
    }
    if (!rollChips.visible) return;
    let any = false;
    rolling.forEach((r, i) => {
      r.t += dt / r.dur;
      r.p ??= new THREE.Vector3();
      const k = Math.max(0, Math.min(1, r.t));
      bz(r, k * (2 - k), r.p); // slowing down as it goes
      // off the far edge of the table: down it goes
      if (r.p.x < -12.6) r.p.y -= (r.p.x + 12.6) ** 2 * 0.8;
      const show = r.live && r.t > 0 && r.t < 1;
      if (r.t < 1) any = true;
      // on its edge, rolling along (its axle's local z: turned to face the way it's going)
      m4.makeRotationY(Math.atan2(-(r.c.z - r.a.z), r.c.x - r.a.x));
      m4.multiply(spin.makeRotationZ(-(r.spin + r.t * 40)));
      m4.scale(tmp.setScalar(show ? 1 : 0)).setPosition(r.p);
      rollChips.setMatrixAt(i, m4);
    });
    rollChips.instanceMatrix.needsUpdate = true;
    if (!any) {
      rollChips.visible = false;
      unroll?.();
      unroll = null;
    }
  }

  // ---------- ⭐ DJ Mild Sauce's chip ----------
  let undj = null;
  function djMark(key, onCopy) {
    const p = spotPos(key).add(new THREE.Vector3(0.45, 0, -0.2)); // (next to yours, if you copy him)
    djChip.position.copy(p);
    djChip.visible = true;
    undj?.();
    undj = addProp({
      pick(ray) {
        if (!onCopy) return null;
        const d = hitSphere(ray, tmp.copy(p).setY(p.y + 0.4), 0.8);
        return d === null ? null : { distance: d, label: "⭐ <b>DJ Mild Sauce's chip</b> · click to copy his bet", use: onCopy };
      },
    });
    return {
      done: () => (undj?.(), (undj = null)), // (the chip stays put till the ball drops)
      remove: () => {
        djChip.visible = false;
        undj?.();
        undj = null;
      },
    };
  }

  // ---------- 🐦 ----------
  const pg = { state: 'away', t: 0, from: new THREE.Vector3(), to: new THREE.Vector3(), ride: 0 };
  let unpigeon = null;
  const PERCH = new THREE.Vector3(0, 0.66, 4.4); // the near side of the wheel's rim, facing you
  function pigeonLand(onShoo) {
    const p = pigeonObj || (pigeonObj = buildPigeon());
    if (!p.parent) scene.add(p);
    scene.attach(p);
    p.visible = true;
    pg.state = 'in';
    pg.t = 0;
    pg.from.set(-26, 22, -26);
    pg.to.copy(PERCH);
    p.position.copy(pg.from);
    unpigeon?.();
    unpigeon = addProp({
      pick(ray) {
        if (pg.state === 'away' || pg.state === 'out') return null;
        p.getWorldPosition(tmp).y += 0.5;
        const d = hitSphere(ray, tmp, 1.3);
        return d === null ? null : { distance: d, label: '🐦 <b>A pigeon</b> · click to shoo it', use: onShoo };
      },
    });
  }
  function pigeonRide() {
    if (pg.state !== 'here' || !pigeonObj) return;
    // hop onto the spinning bit and go round with it
    pg.state = 'ride';
    wheel.wheel.add(pigeonObj);
    pigeonObj.position.set(0, 0.36, 1.35);
    pigeonObj.rotation.set(0, Math.PI / 2, 0);
  }
  function pigeonAway() {
    if (!pigeonObj || pg.state === 'away' || pg.state === 'out') return;
    unpigeon?.();
    unpigeon = null;
    scene.attach(pigeonObj);
    pg.state = 'out';
    pg.t = 0;
    pg.from.copy(pigeonObj.position);
    pg.to.set(pg.from.x + 30, 26, pg.from.z - 34);
  }
  function stepPigeon(dt, t) {
    const p = pigeonObj;
    if (!p || pg.state === 'away') return;
    pg.t += dt;
    const flap = pg.state === 'in' || pg.state === 'out';
    p.userData.wings.forEach((w, i) => (w.rotation.z = flap ? (i ? -1 : 1) * Math.sin(t * 28) * 0.9 : (i ? -1 : 1) * 0.12));
    if (pg.state === 'in') {
      const k = Math.min(1, pg.t / 1.8);
      p.position.lerpVectors(pg.from, pg.to, 1 - (1 - k) ** 2);
      p.position.y += Math.sin(k * Math.PI) * 4;
      p.rotation.set(0, Math.atan2(pg.to.x - pg.from.x, pg.to.z - pg.from.z), 0);
      if (k >= 1) {
        pg.state = 'here';
        p.rotation.set(0, 0, 0); // looking at you. judging you.
      }
    } else if (pg.state === 'here') {
      // a pigeon's head never stops
      p.rotation.y = Math.sin(t * 1.3) * 0.5;
      p.position.y = PERCH.y + Math.abs(Math.sin(t * 5)) * 0.03;
    } else if (pg.state === 'ride') {
      p.rotation.x = Math.sin(t * 9) * 0.06; // hanging on for dear life
    } else if (pg.state === 'out') {
      const k = Math.min(1, pg.t / 1.6);
      p.position.lerpVectors(pg.from, pg.to, k * k);
      p.rotation.set(-0.3, Math.atan2(pg.to.x - pg.from.x, pg.to.z - pg.from.z), 0);
      if (k >= 1) {
        p.visible = false;
        pg.state = 'away';
      }
    }
  }

  // ---------- every frame ----------
  wheel.onFrame((dt, t) => {
    stepPeople(dt, t);
    stepRolling(dt);
    stepPigeon(dt, t);
    stepCrowd(dt);
    if (alarmOn) redden(t);
    if (dark !== darkWant) {
      dark += Math.sign(darkWant - dark) * Math.min(Math.abs(darkWant - dark), dt * (darkWant ? 5 : 1.5));
      wheel.renderer.toneMappingExposure = baseExp * (1 - dark * 0.86);
      if (!dark && !darkWant) baseExp = null;
    }
    if (floorChips.visible) placeFloor(t);
    if (pile.visible) {
      pileGlow.material.opacity = 0.65 + Math.sin(t * 5) * 0.3;
      pileStar.rotation.y = t * 2.5;
      pileStar.position.y = 2.2 + Math.sin(t * 3) * 0.25;
    }
    if (djChip.visible) djChip.userData.star.rotation.y = t * 2.5;
  });

  return {
    board,
    person,
    selfie,
    /** a person's spot, ready made: where they stand on the felt (right of the wheel) */
    spots: { dj: [8.4, -3.4], roller: [10.6, -1.4], guard: [7.6, 3.4] },
    hasCast: (id) => !!cast[id],
    alarm,
    lights,
    showPile,
    hidePile,
    scatter,
    unscatter,
    towerUp,
    towerDown,
    djMark,
    pigeonLand,
    pigeonRide,
    pigeonAway,
  };
}
