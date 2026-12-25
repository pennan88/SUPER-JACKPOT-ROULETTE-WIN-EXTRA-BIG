// 🎡 WHEEL OF MISFORTUNE, in 3D: Studio 7, seen from your own eyes behind the contestant's podium. A
// giant upright prize wheel (solid wedges, raised letters, pegs, and a leather flapper that slaps every
// one of them), moving lights with beams you could trip over, two television cameras with somebody
// behind each, a real audience in raked seats (showcrowd3d.js) who do as the APPLAUSE sign says, and the
// host, Chip Chipperson, in sequins, with hair you could lose a microphone in. Nothing's flat: what Chip
// says is cut out of foam, what you've won is up on the video wall, and what your keys do is on a cue
// card clipped to your podium. Everything you press is on that podium too: a screen, a big red buzzer
// and whatever the producers want you to answer. Or grab the wheel itself and pull it down.
// Round 2 brings on three Daves, a briefcase each, for you to pick. Sometimes a goat wanders through.
// It's live TV.

import * as THREE from 'three';
import { Stage3D, texFrom } from './kitchen3d.js';
import { CardRoom } from './cardroom3d.js';
import { buildAvatar, animateAvatar } from './avatar.js';
import { SOLE } from './body3d.js';
import { buildDave } from './dave.js';
import { buildGoat, animateGoat, goatReady } from './goatbody3d.js';
import { neonLines, neonText } from './letters3d.js';
import { paint, Clickables, Primer, keepShaders, standAt } from './heist3d.js';
import { bumpy, welded } from './roomkit.js';
import { airLevel, beams } from './shafts3d.js';
import { WEDGES, PEGS } from './gameshow-math.js';
import { Audience, castStep, PERSON, SEAT_H } from './showcrowd3d.js';
import { pad, slice, dye, dyedMesh, paintwork, emblem, words, faced, FoamBubble, tvCamera } from './showkit3d.js';

const lerp = THREE.MathUtils.lerp;
const ease = (dt, k) => 1 - Math.exp(-dt * k);
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const TAU = Math.PI * 2;
const FONT = 'Inter, system-ui, sans-serif';
const std = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...extra });
function mesh(geo, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  return m;
}
const calm = () => document.body.classList.contains('reduce-motion');
const V = (x, y, z) => new THREE.Vector3(x, y, z);

const R = 1.9; // the wheel's radius
const HUB = V(0, 2.55, -0.6);
const PEG_R = R - 0.08; // where the pegs are
const MIN_TRAVEL = 60; // pegs: every spin goes round at least once and a quarter
const DECEL = 30; // pegs/s²: how a free wheel slows (the real stop is worked out to land on the prize)
const DAVE_X = [-1.0, 0.6, 2.2];
const DAVE_Z = 2.2;
const YOU = V(0.8, 2.9, 6.5); // your eyes, behind your podium (2.9: the room's eye height)
const PODIUM = V(0.8, 0, 4.6);
const LOOK_WHEEL = V(-0.4, 2.0, 0); // the wheel, with Chip on the left of it
const LOOK_DAVES = V(0.6, 2.0, DAVE_Z);
const LOOK_GOAT = V(-0.75, 1.6, 1.2);
const ZERO = new THREE.Vector2();
const DOWN = V(0, -1, 0);
const FEET = SOLE * PERSON; // how high somebody's middle is, stood up
// how they come on: out through the tinsel, down past the wheel. (The goat comes round the other side)
const HELD = 0.86; // how high up a Dave his briefcase hangs (you can see it over your podium)
const WINGS = [[2.65, -4.8], [2.6, 0.5]];
// (its spot's the bit of floor you can see all of, between Chip and your podium. Then back the way it came)
const GOAT_IN = [[-3.5, -4.9], [-3.5, 1.0], [-3.15, 1.75], [-2.2, 2.1], [-1.0, 1.35]];
const GOAT_WAY = [...GOAT_IN, ...GOAT_IN.slice(0, -1).reverse()];
const GOAT_PACE = 2.3; // (what its legs are doing at a trot, so its hooves don't skate)
const CAMS = [{ at: [3.4, 1.75], to: [0.8, 4.6] }, { at: [-3.0, 3.0], to: [0.8, 4.4] }]; // both on you: smile
// the stands, both sides: rows of seats in an arc round the stage, each one further back and higher up
const MIDDLE = [0, 1.5];
const ROWS = [
  { r: 5.55, y: 0.28, from: -44, to: 40 },
  { r: 6.95, y: 0.92, from: -41, to: 42 },
  { r: 8.3, y: 1.56, from: -31, to: 44 },
];
const DEPTH = 1.42; // of a step
const rad = THREE.MathUtils.degToRad;
/** What you can't walk through (main.js venues): the wheel, Chip, your podium, the cameras, the front of the stands. */
export const SOLID = [
  { circle: [0, -0.6, 2.6] }, { circle: [-2.4, 1, 0.5] }, { rect: [0.35, 4.32, 1.25, 4.88] },
  ...CAMS.map((c) => ({ circle: [...c.at, 0.6] })),
  ...[-1, 1].flatMap((s) => [-44, -27, -10, 7, 24, 40].map((a) => ({ circle: [s * Math.cos(rad(a)) * 5.95, MIDDLE[1] + Math.sin(rad(a)) * 5.95, 1.1] }))),
  ...[-1, 1].flatMap((s) => [[5.2, 6.4, 1.1], [6.1, 7.2, 1.2], [7.6, 6.2, 1.6]].map(([x, z, r]) => ({ circle: [s * x, z, r] }))), // (and round the ends of them)
];
// Chip Chipperson: sequins, big blond hair, a mustache you could hang a coat on, and a gold mic
export const HOST_LOOK = { skin: '#e0ac69', hair: 'afro', hairColor: '#e8c46a', facial: 'mustache', face: 'grin', top: 'sequin', shirt: '#ff2d9a', pants: '#241034', shoes: '#e8c35a', held: 'mic', build: 'regular' };
const CREW = [
  { sex: 'f', skin: '#8d5524', hair: 'ponytail', hairColor: '#1c120c', top: 'tshirt', shirt: '#1f1f24', pants: '#3a3f34', shoes: '#0a0a0a' },
  { sex: 'm', skin: '#f1c27d', hair: 'short', hairColor: '#6b4423', facial: 'beard', top: 'tshirt', shirt: '#1f1f24', pants: '#7a5a3a', shoes: '#f4f4f4', build: 'big' },
];

// ---------- 🖌️ the big jobs, done once a visit, a bit at a time, while nothing's happening ----------
// (what they make is kept: the set between shows and the show's own are the same wheel, the same seats)
const KIT = {};
const EMBLEM = { x2: 'cash', x3: 'cash', x5: 'cash' };
/** The wheel, a wedge a go: every slice of it solid, its name raised, its prize in the round. */
function* carveWheel() {
  const bits = [dye(new THREE.CylinderGeometry(R + 0.08, R + 0.08, 0.2, 72).rotateX(Math.PI / 2), '#3a1a5a')];
  const gold = [new THREE.TorusGeometry(R + 0.05, 0.075, 10, 96).translate(0, 0, 0.13)];
  const turn = new THREE.Matrix4();
  for (const w of WEDGES) {
    const [a0, a1] = [(w.start / PEGS) * TAU, (w.end / PEGS) * TAU];
    const mid = (a0 + a1) / 2;
    bits.push(dye(slice(0.28, R, a0, a1, 0.08, 0.22), w.color));
    gold.push(pad(0.035, R - 0.3, 0.07, 0.012).translate(0, (R + 0.28) / 2, 0.22).rotateZ(-a0));
    // the words run along the radius, from the hub outwards, and the prize sits out by the rim
    const across = (r) => ((w.pegs / PEGS) * TAU - 0.02) * r;
    const lines = w.pegs > 2 && w.label.length > 9 ? w.label.split(' ') : [w.label.replace('×', 'X')];
    const thin = w.pegs < 3 && w.label.length < 4; // (a sliver: the words go out where there's room for them)
    const size = Math.min(w.label.length < 4 ? 0.26 : 0.23, (across(thin ? 1.3 : lines.length > 1 ? 0.8 : 0.7) * (thin ? 0.72 : 0.66)) / lines.length);
    turn.makeRotationZ(Math.PI / 2 - mid);
    lines.forEach((l, i) => {
      const g = words(l, { size, w: 0.82, color: w.ink, depth: 0.05, weight: 0.21 });
      bits.push(g.translate(thin ? 1.45 : 0.88, ((lines.length - 1) / 2 - i) * size * 1.36, 0.235).applyMatrix4(turn));
    });
    const s = Math.min(0.42, across(thin ? 0.9 : 1.42) * 0.78);
    const out = thin ? 0.92 : 1.52;
    turn.makeRotationZ(-mid).setPosition(Math.sin(mid) * out, Math.cos(mid) * out, 0.215);
    for (const g of emblem(EMBLEM[w.id] ?? w.id, s)) bits.push(g.applyMatrix4(turn));
    yield;
  }
  gold.push(new THREE.CylinderGeometry(0.3, 0.36, 0.2, 40).rotateX(Math.PI / 2).translate(0, 0, 0.24), new THREE.SphereGeometry(0.22, 24, 12).scale(1, 1, 0.6).translate(0, 0, 0.33));
  for (let i = 0; i < 6; i++) gold.push(new THREE.SphereGeometry(0.035, 8, 6).translate(Math.sin((i / 6) * TAU) * 0.27, Math.cos((i / 6) * TAU) * 0.27, 0.34));
  KIT.wheel = dyedMesh(bits, null).geometry;
  yield;
  KIT.gold = welded(gold, null).geometry;
}
/** Where everybody sits. */
function seating() {
  const seats = [];
  for (const side of [-1, 1]) {
    ROWS.forEach((row, n) => {
      const span = rad(row.to - row.from);
      const many = Math.floor((span * row.r) / 1.0);
      for (let i = 0; i < many; i++) {
        if (i === many >> 1) continue; // (the steps)
        const a = rad(row.from) + (span * (i + 0.5)) / many;
        const x = side * Math.cos(a) * row.r;
        const z = MIDDLE[1] + Math.sin(a) * row.r;
        // (the front row, and whoever's sat at your elbow: you can see the stitching on those)
        const close = !n || Math.hypot(x - YOU.x, z - YOU.z) < 6;
        seats.push({ x, y: row.y, z, yaw: Math.atan2(0.2 - x, 1.4 - z), row: n, i, side, close });
      }
    });
  }
  // who's brought something: signs at the back and the ends (they go up, you'd not see past them), foam fingers, popcorn
  const bring = { sign: [4, 12, 18, 30, 38, 45], foam: [1, 22, 33], snack: [6, 15, 27, 41, 48] };
  for (const [kind, list] of Object.entries(bring)) for (const i of list) if (seats[i]) seats[i].kind = kind;
  return seats;
}
function* buildStands() {
  KIT.seats = seating();
  const steps = [];
  const edges = [];
  for (const side of [-1, 1]) {
    ROWS.forEach((row, n) => {
      const r0 = row.r - 0.86;
      const r1 = n < 2 ? r0 + DEPTH : row.r + 0.85;
      // (slice() is a clock face: laid flat, twelve o'clock is away from you)
      const [a, b] = [rad(90 + row.from - 3), rad(90 + row.to + 3)];
      const [c, d] = side > 0 ? [a, b] : [-b, -a];
      steps.push(slice(r0, r1, c, d, 0, row.y, 2.4).rotateX(-Math.PI / 2).translate(...[MIDDLE[0], 0, MIDDLE[1]]));
      // a strip of light along the edge of every step (mind the gap), a finger short of the end wall: flush, they'd flicker
      const e = 0.01 / r0;
      edges.push(slice(r0 - 0.035, r0 + 0.02, c + e, d - e, row.y - 0.075, row.y - 0.025).rotateX(-Math.PI / 2).translate(MIDDLE[0], 0, MIDDLE[1]));
    });
  }
  yield;
  KIT.steps = welded(steps, null).geometry;
  KIT.edges = welded(edges, null).geometry;
  // a seat: velvet, tipped back a bit, on a steel foot
  const red = '#8a0f2c';
  KIT.chair = dyedMesh([
    dye(pad(0.76, 0.17, 0.72, 0.07).translate(0, SEAT_H - 0.12, 0.0), red),
    dye(pad(0.76, 0.94, 0.15, 0.07).rotateX(-0.16).translate(0, SEAT_H + 0.36, -0.42), red),
    dye(pad(0.8, 0.7, 0.06, 0.03).rotateX(-0.16).translate(0, SEAT_H + 0.2, -0.5), '#17141c'),
    ...[-1, 1].flatMap((s) => [dye(pad(0.09, 0.07, 0.6, 0.03).translate(s * 0.44, SEAT_H + 0.22, -0.08), '#5a3418'), dye(pad(0.06, SEAT_H + 0.2, 0.34, 0.02).translate(s * 0.44, (SEAT_H + 0.2) / 2, -0.12), '#17141c')]),
  ], null).geometry;
}
const jobs = [carveWheel(), buildStands()];
/** A bit more of all that. True: it's all done. */
function kitStep() {
  while (jobs.length && jobs[0].next().done) jobs.shift();
  return !jobs.length;
}
const later = (fn) => (window.requestIdleCallback ? requestIdleCallback(fn, { timeout: 1000 }) : setTimeout(() => fn(null), 50));
function carveSome(dl) {
  const t0 = performance.now();
  while (!kitStep()) if (performance.now() - t0 > 4 || (dl && !dl.didTimeout && dl.timeRemaining() < 4)) return void later(carveSome);
}
if (typeof window !== 'undefined') later(carveSome);

/** Along a way of [x, z] points, k of it: where, and which way that's facing. */
function along(way, k) {
  let total = 0;
  const legs = way.slice(1).map((p, i) => {
    const l = Math.hypot(p[0] - way[i][0], p[1] - way[i][1]);
    total += l;
    return l;
  });
  let d = clamp01(k) * total;
  let i = 0;
  while (i < legs.length - 1 && d > legs[i]) d -= legs[i++];
  const [a, b] = [way[i], way[i + 1]];
  const u = d / legs[i];
  return { x: lerp(a[0], b[0], u), z: lerp(a[1], b[1], u), yaw: Math.atan2(b[0] - a[0], b[1] - a[1]), long: total };
}
/** Turning from one way to another, the short way round. */
const turnTo = (from, to, k) => from + (((((to - from + Math.PI) % TAU) + TAU) % TAU) - Math.PI) * k;

export class Studio extends Stage3D {
  /** look: yours (you're behind your own eyes now: it's not drawn, but the casino passes it). */
  constructor(container, look) {
    super(container, 58);
    const s = this.scene;
    this.look = look;
    s.background = new THREE.Color(0x0a0620);
    s.fog = new THREE.Fog(0x0a0620, 14, 30);
    s.add(new THREE.HemisphereLight(0xd6ccff, 0x2a1440, 0.75));
    const key = new THREE.SpotLight(0xfff4e0, 120, 22, 0.5, 0.5, 1.2);
    key.position.set(0, 9, 6);
    key.target.position.copy(HUB);
    // (no shadows in here: a shadow pass is a set of shaders of its own that only compile on the frame
    // they're first drawn, and the sweeping lights hide them anyway)
    s.add(key, key.target);
    // the spotlight on you (well, on your podium: you're behind your eyes)
    this.spot = new THREE.SpotLight(0xffffff, 50, 14, 0.3, 0.4, 1.2);
    this.spot.position.set(PODIUM.x, 8, PODIUM.z + 1.4);
    this.spot.target.position.copy(PODIUM);
    s.add(this.spot, this.spot.target);
    // three coloured lights sweeping over the stage (and, when it's going well, over the audience)
    this.sweep = [0xff2d9a, 0x2de0ff, 0xffd23f].map((c, i) => {
      const l = new THREE.SpotLight(c, 80, 20, 0.34, 0.6, 1.2);
      l.position.set((i - 1) * 4, 7.5, 2.4);
      s.add(l, l.target);
      return l;
    });
    this.clicks = new Clickables(this);
    this.theta = 0; // the wheel's turn, in pegs, clockwise
    this.spinning = null; // { v0, a, t, d, from, onTick, onDone }
    this.tongue = { x: 0, v: 0, was: 0 }; // the flapper: how far it's bent, how fast it's springing back
    this.talking = false; // Chip's free arm waves when he talks
    this.crowd = 'idle'; // idle | cheer | boo
    this.applause = false;
    this.feel = null; // what the audience is making of it, for now: { mood, secs }
    this.goatWalk = null;
    this.daves = [];
    this.cams = [];
    this.drops = [];
    this.reaction = null; // you, reacting: { kind: 'facepalm' | 'flex', t }
    this.lookAt = 'wheel'; // 'wheel' | 'daves'
    this.focus = LOOK_WHEEL.clone();
    this.pointer = null; // where the mouse is: your eyes drift that way, a little
    this.pt = new THREE.Vector2();
    this.lk = new THREE.Vector2();
    this.lookFree = true;
    this.hot = null;
    this.wheelReady = false; // the wheel's waiting for a spin (never call it `ready`: that's Stage3D's own)
    this.live = false; // ON AIR
    this.lcdText = ''; // what the podium screen says
    this.rows = null; // () => what your keys do right now ([key, what] each): it goes on the cue card
    this.built = false;
    this.eyes = V(0, 0, 0); // what the audience is looking at
    this.bubble = new FoamBubble(this, paint);
    s.add(this.bubble.root);
    // the set goes up a slice at a time in idle moments (never all on the frame the producers come for
    // you), the cast that comes on later too, hidden; then its shaders get ready, and only then is it seen
    this.primer = new Primer(this);
    this.primer.add(
      () => !kitStep(),
      () => this.buildSet(),
      () => this.buildSigns(),
      () => this.buildWheel(),
      () => (castStep() ? this.buildAudience() : true), // (them last thing: the people might only just have got here)
      () => this.buildPodium(),
      () => this.buildHost(),
      ...CAMS.map((_, i) => () => this.buildCamera(i)),
      ...[0, 1, 2].map((i) => () => this.buildDave(i)),
      () => (this.goatStep ??= goatReady(), this.goatStep.next().done ? void this.buildGoat() : true), // (modelled a bit at a time, unless the derby's got one)
      () => this.buildDrops(),
      () => this.buildConfetti(),
      () => void (this.built = true)
    );
    this.primer.start();
  }

  buildHost() {
    this.host = buildAvatar(HOST_LOOK);
    this.host.root.scale.setScalar(0.85);
    this.host.root.position.set(-2.4, SOLE * 0.85, 1);
    this.host.root.rotation.y = 0.5; // to you, and the camera, which in his mind are the same
    this.hostTurn = 0;
    this.scene.add(this.host.root);
  }

  /** A studio set up ahead of time (behind the loading curtain, main.js venues) made ready for the
   *  show. Nothing to swap: you're behind your own eyes, so your look's never on the set. Once. */
  adopt(look) {
    if (this.adopted) return false;
    this.adopted = true;
    this.look = look;
    this.changed = false;
    return true;
  }

  buildSet() {
    const s = this.scene;
    // a shiny black floor with rings in it
    const floorTex = texFrom(paint(512, 512, (g) => {
      g.fillStyle = '#120a24';
      g.fillRect(0, 0, 512, 512);
      for (let r = 40; r < 256; r += 36) {
        g.strokeStyle = r % 72 < 36 ? 'rgba(255, 45, 154, 0.35)' : 'rgba(45, 224, 255, 0.3)';
        g.lineWidth = 4;
        g.beginPath();
        g.arc(256, 256, r, 0, TAU);
        g.stroke();
      }
    }), this.renderer);
    // (a stage: boards under the gloss, you can just see them in the shine)
    const floor = mesh(new THREE.CircleGeometry(16, 64), bumpy(new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.13, metalness: 0.45 }), 'planks', 13.6, 0.22));
    floor.rotation.x = -Math.PI / 2;
    s.add(floor);
    // two hoops of neon let into it, round the wheel
    const hoops = [[3.05, '#ff2d9a'], [3.3, '#2de0ff']].map(([r, c]) => dye(new THREE.TorusGeometry(r, 0.03, 8, 96).rotateX(Math.PI / 2).translate(HUB.x, 0.012, HUB.z + 0.4), c));
    this.neon = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
    s.add(dyedMesh(hoops, this.neon));
    // the back wall: a curtain of tinsel, hung in deep folds (the lights run along it, and people come out of it)
    const tinsel = texFrom(paint(256, 256, (g) => {
      g.fillStyle = '#2a0f4a';
      g.fillRect(0, 0, 256, 256);
      for (let x = 0; x < 256; x += 3) {
        g.fillStyle = `hsla(${280 + Math.random() * 60}, 80%, ${30 + Math.random() * 40}%, 0.9)`;
        g.fillRect(x, 0, 2, 256);
      }
    }), this.renderer);
    tinsel.wrapS = THREE.RepeatWrapping;
    tinsel.repeat.set(9, 1);
    const folds = new THREE.PlaneGeometry(26, 9, 260, 1);
    const { position: fp, normal: fn } = folds.attributes;
    for (let i = 0; i < fp.count; i++) {
      const x = fp.getX(i);
      fp.setXYZ(i, x, fp.getY(i) + 4.5, -3.6 + Math.sin(x * 5.2) * 0.15 + Math.sin(x * 2.3 + 1) * 0.07);
      const slope = Math.cos(x * 5.2) * 0.78 + Math.cos(x * 2.3 + 1) * 0.161;
      const l = Math.hypot(slope, 1);
      fn.setXYZ(i, -slope / l, 0, 1 / l);
    }
    s.add(mesh(folds, new THREE.MeshStandardMaterial({ map: tinsel, metalness: 0.7, roughness: 0.35, side: THREE.DoubleSide })));
    // up in the roof: a truss, and three moving heads on it, each pointing its light wherever it's going
    const steel = [];
    for (const [y, z] of [[7.95, 2.2], [7.95, 2.6], [8.3, 2.4]]) steel.push(dye(new THREE.CylinderGeometry(0.05, 0.05, 17, 8).rotateZ(Math.PI / 2).translate(0, y, z), '#8a90a0'));
    for (let i = 0; i < 28; i++) steel.push(dye(new THREE.CylinderGeometry(0.022, 0.022, 0.52, 6).rotateX(i % 2 ? 0.5 : -0.5).rotateZ(0.5).translate(-8.1 + i * 0.6, 8.12, i % 2 ? 2.3 : 2.5), '#8a90a0'));
    for (const l of this.sweep) steel.push(dye(pad(0.42, 0.16, 0.42, 0.05).translate(l.position.x, 7.85, l.position.z), '#17181d'), ...[-1, 1].map((k) => dye(pad(0.07, 0.44, 0.2, 0.03).translate(l.position.x + k * 0.24, 7.6, l.position.z), '#17181d')));
    this.paint = paintwork();
    s.add(dyedMesh(steel, this.paint));
    this.heads = this.sweep.map((l) => {
      const h = mesh(this.lampGeo ??= new THREE.CylinderGeometry(0.15, 0.2, 0.46, 20).translate(0, -0.05, 0), new THREE.MeshStandardMaterial({ color: 0x22242c, roughness: 0.4, emissive: l.color.clone(), emissiveIntensity: 0.35 }));
      h.position.copy(l.position);
      s.add(h);
      return h;
    });
    // …and the beams, hanging in the haze
    const long = 8.2;
    const cone = new THREE.CylinderGeometry(0.16, 1.15, long, 28, 6, true).translate(0, -long / 2, 0);
    const p = cone.attributes.position;
    const fade = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) fade.fill((1 + p.getY(i) / long) ** 1.6, i * 3, i * 3 + 3);
    cone.setAttribute('color', new THREE.BufferAttribute(fade, 3));
    this.beams = new THREE.InstancedMesh(cone, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false }), 3);
    this.sweep.forEach((l, i) => this.beams.setColorAt(i, l.color));
    this.beams.frustumCulled = false;
    this.beams.raycast = () => {};
    this.beams.renderOrder = 5;
    s.add(this.beams);
    // (the soft ones, the same places: these are what you get when the good light's off. The pink one's got a
    // pink curtain behind it, so it's paler and there's more of it; all of them are nearly out by the wheel)
    const lit = [[0xff5ab0, 0.38], [0x4fdcff, 0.18], [0xffd860, 0.22]];
    this.shafts = beams(lit.map(([color, k]) => ({ from: [0, 0, 0], to: [0, -1, 0], r0: 0.18, r1: 1.15, color, k, fade: 0.75, edge: 0.7 })));
    s.add(this.shafts);
    this.aimLights(0, 0);
  }

  /** Up on the right, over the stage: the video wall (what you've won), ON AIR, and the APPLAUSE sign,
   *  which the audience obeys absolutely. (The top left is where Chip's words go, over his hair.) */
  buildSigns() {
    const rig = (this.wall = new THREE.Group());
    rig.position.set(3.25, 0.55, -2.3);
    rig.scale.setScalar(0.86);
    rig.rotation.y = Math.atan2(YOU.x - 3.25, YOU.z + 2.3);
    const boxes = [];
    const dark = '#15161c';
    boxes.push(dye(pad(2.74, 1.5, 0.24, 0.05).translate(0, 3.72, -0.14), dark)); // the wall's case
    boxes.push(dye(pad(1.5, 0.46, 0.24, 0.06).translate(0, 4.76, -0.06), dark), dye(pad(2.5, 0.62, 0.26, 0.06).translate(0, 5.38, -0.06), dark));
    for (const x of [-1.1, 1.1]) boxes.push(dye(new THREE.CylinderGeometry(0.03, 0.03, 5, 8).translate(x, 6.4, -0.2), '#8a90a0'));
    for (const x of [-0.6, 0.6]) for (const y of [4.5, 5.04]) boxes.push(dye(new THREE.CylinderGeometry(0.025, 0.025, 0.16, 8).translate(x, y, -0.1), '#8a90a0'));
    rig.add(dyedMesh(boxes, this.paint));
    // letters of glass tube, a border round each
    const tube = (text, size, w, h, y, color) => {
      const m = new THREE.MeshStandardMaterial({ color: 0x3a0c10, roughness: 0.25, emissive: color, emissiveIntensity: 0.05 });
      const [a, b] = [w / 2, h / 2];
      rig.add(mesh(welded([neonText(text, { size, r: size * 0.085, gap: 0.3 }), neonLines([[[-a, -b], [a, -b], [a, b], [-a, b], [-a, -b]]], 0.018)], null).geometry, m, 0, y, 0.12));
      return m;
    };
    this.airMat = tube('ON AIR', 0.22, 1.36, 0.36, 4.76, 0xff2020);
    this.signMat = tube('APPLAUSE', 0.31, 2.36, 0.5, 5.38, 0xff3a28);
    // the wall itself: a big slab of little lights
    this.wallCanvas = paint(640, 336);
    this.wallTex = texFrom(this.wallCanvas, this.renderer);
    this.dark = std(0x0c0c12, { roughness: 0.5 });
    const glow = new THREE.MeshBasicMaterial({ map: this.wallTex, toneMapped: false });
    rig.add(mesh(faced(2.6, 1.365, 0.06), [glow, this.dark], 0, 3.72, 0.0));
    this.scene.add(rig);
    this.onWall(null);
    this.onAir(this.live);
  }

  /** What's on the video wall: { text, cls }, or null: the show's name. */
  onWall(show) {
    this.wallShow = show;
    this.wallFor = show ? 6 : 0;
    const g = this.wallCanvas.getContext('2d');
    const [W, H] = [640, 336];
    const tone = { win: ['#5a3a00', '#ffb400', '#fff0b0'], lose: ['#2a0008', '#a00020', '#ffd0d6'] }[show?.cls] ?? ['#1a0840', '#8a2be2', '#ffd23f'];
    const bg = g.createRadialGradient(W / 2, H / 2, 20, W / 2, H / 2, 380);
    bg.addColorStop(0, tone[1]);
    bg.addColorStop(1, tone[0]);
    g.fillStyle = bg;
    g.fillRect(0, 0, W, H);
    // rays, out of the middle
    g.save();
    g.translate(W / 2, H / 2);
    g.fillStyle = 'rgba(255, 255, 255, 0.07)';
    for (let i = 0; i < 12; i++) {
      g.rotate(TAU / 12);
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(460, -52);
      g.lineTo(460, 52);
      g.fill();
    }
    g.restore();
    const lines = show ? wrapWall(show.text) : ['WHEEL OF', 'MISFORTUNE'];
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    let size = lines.length > 1 ? 104 : 150;
    const set = () => (g.font = `900 ${size}px Cinzel, Georgia, serif`);
    set();
    while (lines.some((l) => g.measureText(l).width > W - 60) && size > 30) (size -= 6), set();
    g.lineJoin = 'round';
    g.lineWidth = size * 0.13;
    g.strokeStyle = 'rgba(10, 2, 20, 0.9)';
    g.fillStyle = tone[2];
    lines.forEach((l, i) => {
      const y = H / 2 + (i - (lines.length - 1) / 2) * size * 1.12;
      g.strokeText(l, W / 2, y);
      g.fillText(l, W / 2, y);
    });
    // (it's made of little lights: you can see the gaps)
    g.fillStyle = 'rgba(0, 0, 0, 0.2)';
    for (let x = 0; x < W; x += 5) g.fillRect(x, 0, 1, H);
    for (let y = 0; y < H; y += 5) g.fillRect(0, y, W, 1);
    this.wallTex.needsUpdate = true;
  }

  buildWheel() {
    const s = this.scene;
    const gold = (this.gold = std(0xffc94a, { metalness: 1, roughness: 0.25 }));
    // the stand: two splayed legs with feet, a crosspiece, an axle, all on a round plinth
    const iron = [-1, 1].flatMap((k) => [
      pad(0.2, 3.0, 0.2, 0.04).rotateZ(k * 0.36).translate(k * 0.82, 1.42, -0.92), pad(0.5, 0.12, 0.5, 0.05).translate(k * 1.33, 0.3, -0.92),
    ]);
    iron.push(pad(1.7, 0.12, 0.12, 0.03).translate(0, 0.95, -0.92), new THREE.CylinderGeometry(0.14, 0.14, 0.5, 20).rotateX(Math.PI / 2).translate(0, HUB.y, HUB.z - 0.25));
    s.add(welded(iron, gold));
    s.add(dyedMesh([dye(new THREE.CylinderGeometry(1.75, 1.85, 0.24, 56).scale(1, 1, 0.5).translate(0, 0.12, -0.85), '#2a1640'), dye(new THREE.TorusGeometry(1.8, 0.035, 8, 64).rotateX(Math.PI / 2).scale(1, 1, 0.5).translate(0, 0.23, -0.85), '#ff2d9a')], this.paint));

    const wheel = (this.wheel = new THREE.Group());
    wheel.position.copy(HUB);
    s.add(wheel);
    const disc = new THREE.Mesh(KIT.wheel, paintwork({ roughness: 0.36 }));
    const trim = new THREE.Mesh(KIT.gold, gold);
    wheel.add(disc, trim);
    // (pointing at it is pointing at a circle: nobody goes through every letter on it each time the mouse moves)
    const inv = new THREE.Matrix4();
    const ray = new THREE.Ray();
    disc.raycast = (rc, hits) => {
      ray.copy(rc.ray).applyMatrix4(inv.copy(disc.matrixWorld).invert());
      const k = (0.22 - ray.origin.z) / ray.direction.z;
      if (!(k > 0)) return;
      const point = ray.direction.clone().multiplyScalar(k).add(ray.origin);
      if (Math.hypot(point.x, point.y) > R + 0.12) return;
      point.applyMatrix4(disc.matrixWorld);
      hits.push({ distance: rc.ray.origin.distanceTo(point), point, object: disc });
    };
    trim.raycast = () => {};
    // the pegs, one on every wedge line (and in between), right at the rim: one draw for all of them
    const peg = welded([new THREE.CylinderGeometry(0.032, 0.036, 0.2, 10).rotateX(Math.PI / 2), new THREE.SphereGeometry(0.045, 10, 8).translate(0, 0, 0.1)], null).geometry;
    const pegs = (this.pegs = new THREE.InstancedMesh(peg, std(0xeeeeee, { metalness: 1, roughness: 0.15 }), PEGS));
    const m4 = new THREE.Matrix4();
    for (let p = 0; p < PEGS; p++) {
      const a = (p / PEGS) * TAU;
      pegs.setMatrixAt(p, m4.makeTranslation(Math.sin(a) * PEG_R, Math.cos(a) * PEG_R, 0.3));
    }
    pegs.raycast = () => {};
    wheel.add(pegs);
    this.clicks.add(wheel, 'wheel');
    // chasing bulbs round it, on a hoop of their own (they don't spin with the wheel): every fourth one lights together
    s.add(dyedMesh([dye(new THREE.TorusGeometry(R + 0.23, 0.055, 8, 96).translate(HUB.x, HUB.y, HUB.z - 0.04), '#2a1640')], this.paint));
    this.bulbs = [0, 1, 2, 3].map(() => new THREE.MeshStandardMaterial({ color: 0xfff0c0, emissive: 0xffd070, emissiveIntensity: 1 }));
    // (four pieces, one for each light in the chase)
    this.bulbs.forEach((mat, k) => {
      const at = Array.from({ length: 8 }, (_, j) => ((j * 4 + k) / 32) * TAU);
      s.add(welded(at.map((a) => new THREE.SphereGeometry(0.07, 10, 8).translate(HUB.x + Math.sin(a) * (R + 0.23), HUB.y + Math.cos(a) * (R + 0.23), HUB.z + 0.05)), mat));
    });
    // the flapper: a tongue of red leather in a gold clamp at the top. It hangs between the pegs, and
    // every one that comes by shoves it over till it slips off and slaps back
    const flapper = (this.flapper = new THREE.Group());
    flapper.position.set(HUB.x, HUB.y + R + 0.36, HUB.z + 0.3);
    const tongue = pad(0.15, 0.6, 0.06, 0.025);
    const tp = tongue.attributes.position;
    for (let i = 0; i < tp.count; i++) tp.setX(i, tp.getX(i) * (0.55 + 0.75 * (tp.getY(i) / 0.6 + 0.5))); // (narrower at the tip)
    flapper.add(mesh(tongue, std(0xe01030, { roughness: 0.4 }), 0, -0.26, 0));
    s.add(flapper);
    s.add(welded([pad(0.26, 0.16, 0.2, 0.04).translate(0, 0.02, 0), new THREE.CylinderGeometry(0.05, 0.05, 0.3, 14).rotateX(Math.PI / 2), pad(0.1, 0.12, 0.42, 0.03).translate(0, 0.06, -0.2)].map((g) => g.translate(HUB.x, HUB.y + R + 0.36, HUB.z + 0.3)), gold));
  }

  buildAudience() {
    const s = this.scene;
    s.add(new THREE.Mesh(KIT.steps, bumpy(std(0x3a1a54, { roughness: 0.95 }), 'carpet', [1, 1], 0.7))); // (carpeted: the cushions are extra)
    s.add(new THREE.Mesh(KIT.edges, new THREE.MeshBasicMaterial({ color: 0xff4fb0, toneMapped: false })));
    const chairs = (this.chairs = new THREE.InstancedMesh(KIT.chair, this.velvet ??= paintwork({ roughness: 0.85, metalness: 0 }), KIT.seats.length));
    const m4 = new THREE.Matrix4();
    KIT.seats.forEach((p, i) => chairs.setMatrixAt(i, m4.makeRotationY(p.yaw).setPosition(p.x, p.y, p.z)));
    chairs.frustumCulled = false;
    chairs.raycast = () => {};
    s.add(chairs);
    this.fans = new Audience(s, KIT.seats);
    if (this.wing) this.fans.send(this.renderer);
  }

  /** The audience feels something about that, for a bit: clap, cheer, laugh, gasp, boo (showcrowd3d.js). */
  audience(mood, secs = 2) {
    this.feel = mood ? { mood, secs } : null;
  }

  // ---------- 🎥 the cameras ----------
  buildCamera(i) {
    const c = CAMS[i];
    this.tally ??= new THREE.MeshStandardMaterial({ color: 0x3a0808, emissive: 0xff1010, emissiveIntensity: 0.05 });
    this.glass ??= new THREE.MeshStandardMaterial({ color: 0x18203a, metalness: 0.9, roughness: 0.06 });
    const cam = tvCamera({ paint: this.paint, glass: this.glass, tally: this.tally });
    const yaw = Math.atan2(c.to[0] - c.at[0], c.to[1] - c.at[1]);
    cam.root.position.set(c.at[0], 0, c.at[1]);
    cam.root.rotation.y = yaw;
    this.scene.add(cam.root);
    // whoever's behind it: hands on the bars, a headset on, thinking about lunch
    const a = buildAvatar(CREW[i]);
    a.root.scale.setScalar(PERSON);
    const back = 1.5;
    a.root.position.set(0, FEET, -back);
    cam.root.add(a.root);
    const can = (x) => dye(new THREE.CylinderGeometry(0.2, 0.2, 0.14, 16).rotateZ(Math.PI / 2).translate(x, 0, 0), '#101014');
    const set = dyedMesh([dye(new THREE.TorusGeometry(0.54, 0.045, 8, 24, Math.PI), '#23252c'), can(-0.55), can(0.55), dye(new THREE.CylinderGeometry(0.018, 0.018, 0.5, 6).rotateX(1.25).translate(-0.55, -0.16, 0.24), '#23252c'), dye(new THREE.SphereGeometry(0.05, 8, 6).translate(-0.52, -0.24, 0.48), '#101014')], this.paint);
    if (a.person) a.head.add(set);
    this.cams.push({ ...cam, a, back, i });
  }
  runCameras(t) {
    for (const c of this.cams) {
      const pan = calm() ? 0 : Math.sin(t * 0.23 + c.i * 2) * 0.09 + Math.sin(t * 0.61 + c.i) * 0.03;
      c.head.rotation.y = pan;
      const [cs, sn] = [Math.cos(pan), Math.sin(pan)];
      const { a } = c;
      for (const [arm, k] of [[a.armL, -1], [a.armR, 1]]) {
        // (their hands go where the bars go)
        const [x, z] = [k * 0.24, -0.98];
        arm.at = [(x * cs + z * sn) / PERSON, (1.94 - FEET) / PERSON, (z * cs - x * sn + c.back) / PERSON];
        arm.point = [-k * 0.35, 0.25, 0.9];
        arm.palm = [-k * 0.5, -0.8, 0.3];
        arm.hand2 = 'grip';
        arm.elbow = [0.7, -1, -0.2];
      }
      a.body.rotation.x = 0.05;
      a.body.position.y = Math.sin(t * 1.6 + c.i) * 0.012;
      a.head.rotation.set(0.1 + Math.sin(t * 0.5 + c.i) * 0.04, pan * 0.6, 0);
    }
  }

  // ---------- 🎛️ your podium: a screen, a buzzer, and the answers ----------
  buildPodium() {
    const p = (this.podium = new THREE.Group());
    p.position.copy(PODIUM);
    const { gold } = this;
    // a fluted purple front, gold top and bottom. YOU, says the front of it: the producers call everyone that
    const wood = [dye(pad(0.92, 1.72, 0.56, 0.12).translate(0, 0.96, 0), '#8a4bff'), dye(pad(1.06, 0.14, 0.7, 0.06).translate(0, 0.07, 0), '#1a0e30')];
    for (let i = 0; i < 9; i++) wood.push(dye(new THREE.CylinderGeometry(0.03, 0.03, 0.86, 8).translate(-0.36 + i * 0.09, 0.62, -0.275), '#a878ff'));
    p.add(dyedMesh(wood, paintwork({ metalness: 0.35, roughness: 0.3 })));
    p.add(welded([pad(1.0, 0.07, 0.64, 0.03).translate(0, 1.84, 0), pad(0.96, 0.05, 0.6, 0.02).translate(0, 0.17, 0), words('YOU', { size: 0.25, color: '#fff', depth: 0.07 }).deleteAttribute('color').rotateY(Math.PI).translate(0, 1.42, -0.3)], gold));
    // the console on top, tilted up at you
    const con = (this.console = new THREE.Group());
    con.position.set(0, 2.05, 0.02);
    con.rotation.x = 0.75;
    p.add(con);
    con.add(dyedMesh([dye(pad(1.0, 0.08, 0.68, 0.035), '#1a0e30'), dye(pad(0.92, 0.03, 0.27, 0.012).translate(0, 0.045, -0.17), '#050308')], this.paint));
    // the screen: the buy-in, the prize, Chip's offer
    this.lcdCanvas = paint(512, 128);
    this.lcdTex = texFrom(this.lcdCanvas, this.renderer);
    const lcd = mesh(faced(0.84, 0.21, 0.03).rotateX(-Math.PI / 2), [new THREE.MeshBasicMaterial({ map: this.lcdTex, toneMapped: false }), this.dark], 0, 0.052, -0.17);
    con.add(lcd);
    // the power bar under it, while you hold the buzzer
    this.bar = mesh(pad(0.8, 0.02, 0.035, 0.008), new THREE.MeshBasicMaterial({ color: 0xff2d9a, toneMapped: false }), 0, 0.05, -0.012);
    this.bar.visible = false;
    con.add(this.bar);
    // the big red buzzer: hold it, let go, the wheel goes
    const buzz = (this.buzzer = new THREE.Group());
    buzz.position.set(0, 0.04, 0.15);
    buzz.add(mesh(new THREE.CylinderGeometry(0.15, 0.165, 0.05, 32), gold));
    this.buzzMat = std(0xe01030, { emissive: 0xff1030, emissiveIntensity: 0.3, roughness: 0.3 });
    this.buzzCap = mesh(welded([new THREE.CylinderGeometry(0.125, 0.13, 0.05, 32), new THREE.SphereGeometry(0.125, 32, 8, 0, TAU, 0, Math.PI / 2).scale(1, 0.42, 1).translate(0, 0.025, 0)], null).geometry, this.buzzMat, 0, 0.05, 0);
    buzz.add(this.buzzCap);
    buzz.visible = false;
    con.add(buzz);
    this.clicks.add(buzz, 'spin');
    // up to four answer keys, labelled with whatever you're being asked (buttons())
    const keyGeo = faced(1, 1, 1).rotateX(-Math.PI / 2); // (the label's on top)
    this.keys = [0, 1, 2, 3].map(() => {
      const c = paint(256, 112);
      const tex = texFrom(c, this.renderer);
      const top = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false });
      const side = std(0xffd23f, { emissive: 0xffffff, emissiveIntensity: 0, metalness: 0.3, roughness: 0.4 });
      const m = new THREE.Mesh(keyGeo, [top, side]);
      const g = new THREE.Group();
      g.add(m);
      g.visible = false;
      con.add(g);
      this.clicks.add(g, null);
      return { g, m, c, tex, side, id: null };
    });
    // 📋 what your keys do, on a card on a bendy arm clipped to the side of it
    const cue = (this.cue = new THREE.Group());
    this.cueCanvas = paint(640, 440);
    this.cueTex = texFrom(this.cueCanvas, this.renderer);
    const card = new THREE.Group();
    card.position.set(-0.77, 1.94, 0.2);
    const eye = V(YOU.x, YOU.y, YOU.z).sub(PODIUM);
    const to = eye.sub(card.position);
    card.rotation.order = 'YXZ';
    card.rotation.set(-Math.atan2(to.y, Math.hypot(to.x, to.z)), Math.atan2(to.x, to.z), 0.03);
    card.add(mesh(faced(0.56, 0.385, 0.022), [new THREE.MeshBasicMaterial({ userData: { shine: 0 }, map: this.cueTex, toneMapped: false }), std(0xe8e2d2, { roughness: 0.9 })]));
    card.add(mesh(pad(0.2, 0.07, 0.06, 0.02), gold, 0, 0.19, 0));
    const arm = new THREE.CatmullRomCurve3([V(-0.45, 1.72, 0.05), V(-0.62, 1.66, 0), V(-0.8, 1.86, 0.02), V(-0.78, 2.14, 0.08)]);
    cue.add(card, mesh(new THREE.TubeGeometry(arm, 20, 0.018, 8), gold));
    cue.visible = false;
    p.add(cue);
    this.scene.add(p);
    this.screen(this.lcdText);
  }

  /** The cue card's up, and you can read it (a thin window, or a finger instead of a mouse: it isn't).
   *  Down for the goat counts: nothing to press just then, and nobody wants a card over a goat. */
  get cued() {
    return !!this.cue?.visible || !!this.goatWalk;
  }
  /** Keep the cue card saying what your keys do. */
  holdCue() {
    const rows = this.rows?.() || null;
    this.finger ??= !!window.matchMedia?.('(pointer: coarse)').matches;
    this.cue.visible = !!rows && !this.finger && !this.goatWalk && this.camera.aspect > 1.05;
    if (!rows || rows === this.cueRows) return;
    this.cueRows = rows;
    const g = this.cueCanvas.getContext('2d');
    const [W, H] = [640, 440];
    g.fillStyle = '#fffbea';
    g.fillRect(0, 0, W, H);
    g.fillStyle = '#ff2d9a';
    g.fillRect(0, 0, W, 16);
    g.textBaseline = 'middle';
    const each = Math.min(128, (H - 40) / rows.length);
    const y0 = 16 + (H - 16 - each * rows.length) / 2;
    rows.forEach(([key, what], i) => {
      const y = y0 + each * (i + 0.5);
      // the key, like a key
      g.font = `900 38px ${FONT}`;
      const kw = Math.max(74, g.measureText(key).width + 34);
      g.fillStyle = '#1a1030';
      g.beginPath();
      if (g.roundRect) g.roundRect(24, y - 34, kw, 68, 14);
      else g.rect(24, y - 34, kw, 68);
      g.fill();
      g.fillStyle = '#ffd23f';
      g.textAlign = 'center';
      g.fillText(key, 24 + kw / 2, y + 2);
      // …and what it does, on two lines if it takes two
      g.textAlign = 'left';
      g.fillStyle = '#1a1030';
      const x = 24 + kw + 20;
      let size = 37;
      let lines;
      do {
        g.font = `800 ${size}px ${FONT}`;
        lines = [''];
        for (const w of what.split(' ')) {
          const t = `${lines[lines.length - 1]} ${w}`.trim();
          if (g.measureText(t).width > W - x - 18) lines.push(w);
          else lines[lines.length - 1] = t;
        }
        size -= 2;
      } while ((lines.length > 2 || lines.some((l) => g.measureText(l).width > W - x - 10)) && size > 20);
      lines.forEach((l, k) => g.fillText(l, x, y + (k - (lines.length - 1) / 2) * (size + 6)));
    });
    this.cueTex.needsUpdate = true;
  }

  /** What the podium screen says. */
  screen(text) {
    this.lcdText = text;
    if (!this.lcdCanvas) return; // (the podium's not up yet: it's painted when it is)
    const g = this.lcdCanvas.getContext('2d');
    g.fillStyle = '#05030c';
    g.fillRect(0, 0, 512, 128);
    g.strokeStyle = 'rgba(255, 210, 63, 0.5)';
    g.lineWidth = 4;
    g.strokeRect(4, 4, 504, 120);
    let size = 58;
    g.font = `800 ${size}px ${FONT}`;
    while (g.measureText(text).width > 470 && size > 20) g.font = `800 ${(size -= 3)}px ${FONT}`;
    g.fillStyle = '#ffd23f';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text || '🎡 · · ·', 256, 66);
    this.lcdTex.needsUpdate = true;
  }

  /**
   * The keys on your podium: [{ id, label, cls }] (null: none). Up to three in a row; four is one
   * wide one (DEAL) over three small ones. They light up under the mouse (aim()).
   */
  buttons(list) {
    this.clearIn = 0;
    if (list?.length) this.finishJobs();
    for (const k of this.keys || []) {
      k.g.visible = false;
      k.g.userData.click = k.id = null;
      k.m.position.y = 0;
    }
    if (!list?.length) return;
    const W = 0.86;
    const gap = 0.04;
    const n = Math.min(4, list.length);
    const slots =
      n === 4
        ? [[0, 0.07, W, 0.1], ...[0, 1, 2].map((i) => [-W / 2 + (W - 2 * gap) / 6 + i * ((W - 2 * gap) / 3 + gap), 0.2, (W - 2 * gap) / 3, 0.1])]
        : list.slice(0, n).map((_, i) => {
            const w = (W - gap * (n - 1)) / n;
            return [-W / 2 + w / 2 + i * (w + gap), 0.15, w, 0.16];
          });
    list.slice(0, n).forEach((b, i) => {
      const k = this.keys[i];
      const [x, z, w, d] = slots[i];
      k.id = k.g.userData.click = b.id;
      k.g.position.set(x, 0.045, z);
      k.m.scale.set(w, 0.06, d);
      k.side.color.setHex(b.cls === 'gold' ? 0xffd23f : 0xb7a6ff);
      // the label, drawn so it isn't squashed by the key's shape
      const g = k.c.getContext('2d');
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.fillStyle = b.cls === 'gold' ? '#ffd23f' : '#cfc4ff';
      g.fillRect(0, 0, 256, 112);
      const sx = (256 * d) / (112 * w);
      g.setTransform(sx, 0, 0, 1, 128 * (1 - sx), 0);
      let size = 44;
      g.font = `900 ${size}px ${FONT}`;
      while (g.measureText(b.label).width * sx > 240 && size > 14) g.font = `900 ${(size -= 2)}px ${FONT}`;
      g.fillStyle = '#2a1004';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(b.label, 128, 58);
      g.setTransform(1, 0, 0, 1, 0, 0);
      k.tex.needsUpdate = true;
      k.g.visible = true;
    });
  }

  /** You pressed one: it goes down, and the keys go away a moment later. */
  press(id) {
    const k = this.keys.find((x) => x.id === id);
    if (k) k.m.position.y = -0.025;
    this.clearIn = 0.3;
  }

  /** The wheel's waiting for a spin (the buzzer's out, and the wheel's yours to grab). */
  spinReady(on) {
    if (on) this.finishJobs();
    this.wheelReady = on;
    if (!this.buzzer) return;
    this.buzzer.visible = on;
    if (!on) this.power(null);
  }
  /** How hard you're holding the buzzer (0…1), or null: you aren't. */
  power(p) {
    if (!this.bar) return;
    this.bar.visible = p != null;
    if (p != null) this.bar.scale.x = Math.max(0.02, p);
    this.buzzCap.position.y = p != null ? 0.03 : 0.05;
  }

  /** Chip says something: a foam bubble on a wire, over his hair. */
  say(text) {
    this.finishJobs();
    this.talking = true;
    this.bubble.show(text, this.host.head, 0.72);
  }
  quiet() {
    this.bubble.hide();
    this.talking = false;
  }
  /** Big words up on the video wall: what the wheel landed on. */
  banner(text, cls = '') {
    this.finishJobs();
    this.onWall({ text, cls });
    this.flash = 1;
  }
  /** You, reacting, from behind your own eyes: a facepalm (you look at your shoes) or a little jump.
   *  Everybody else has feelings about it too. */
  react(kind) {
    this.reaction = kind ? { kind, t: 0 } : null;
    if (kind === 'flex') this.audience('cheer', 4.5), this.celebrate();
    else if (kind) this.audience('gasp', 1.5);
  }
  // ---------- 🃏 your power-ups on the set (cardroom3d.js) ----------
  get props() {
    return (this.cardRoom ??= new CardRoom(this));
  }
  /** 📺 Audience Favourite: a telly comes down next to the wheel, and guess who's on. */
  favourite() {
    this.props.pop('television', { at: V(2.0, 3.0, 2.6), from: V(2.0, 5.4, 2.6), size: 1.1, secs: 4, spin: 1 });
    return V(2.0, 3.0, 2.6);
  }
  /** ☂️ Bankrupt Insurance: up goes an umbrella over your podium, and it's raining on everybody else. */
  umbrella() {
    const at = V(0.55, 3.05, 4.1);
    this.props.pop('umbrella', { at, from: V(0.8, 1.3, 4.5), size: 1.25, secs: 5, spin: 2 });
    if (!calm())
      this.drops.forEach((d, i) =>
        setTimeout(() => {
          d.m.position.set(at.x + (Math.random() - 0.5) * 1.1, at.y + 2, at.z + (Math.random() - 0.5) * 0.7);
          d.m.visible = true;
          d.t = 0;
        }, 500 + i * 170)
      );
    this.audience('cheer', 3);
    return at;
  }

  /** The show's over: you're on your feet behind your podium, where your eyes were. */
  standHere() {
    standAt(this, YOU, LOOK_WHEEL);
  }
  onAir(on) {
    this.live = on;
    if (this.airMat) this.airMat.emissiveIntensity = on ? 2 : 0.05;
    if (this.tally) this.tally.emissiveIntensity = on ? 2.4 : 0.05;
  }

  /** The mouse moved (null: it left): what it's over (keys light up), and where your eyes drift. */
  aim(x, y) {
    if (x == null) {
      this.pointer = null;
      this.hot = null;
    } else {
      this.pointer = this.clicks.ndc(x, y, this.pt);
      this.hot = this.clicks.at(x, y)?.id ?? null;
    }
    return this.hot;
  }

  // ---------- 🎡 the wheel ----------
  /** Your hand is on the wheel: it follows you (pegs, clockwise), ticking as it goes. */
  nudge(d, onTick) {
    if (this.spinning) return;
    const before = Math.floor(this.theta);
    this.theta += d;
    if (Math.floor(this.theta) !== before) onTick?.(0.3);
  }

  /**
   * Let go at v0 pegs/s. It slows like a heavy wheel would, but the stopping point is worked out so
   * the flapper ends on `target` (pegs clockwise from the top of the wheel's face: the prize).
   */
  spin(v0, target, onTick, onDone) {
    const natural = Math.max(MIN_TRAVEL, (v0 * v0) / (2 * DECEL));
    // where the wheel must stop: the face's `target` under the flapper, i.e. theta ≡ -target
    const end0 = this.theta + natural;
    const want = (((-target - end0) % PEGS) + PEGS) % PEGS;
    const d = natural + want;
    this.spinning = { v0, a: (v0 * v0) / (2 * d), d, t: 0, from: this.theta, onTick, onDone };
    if (this.wallShow) this.onWall(null);
  }

  /** The flapper: a peg shoves it over, it slips off, and springs back (and past, and back). */
  slap(dt) {
    const f = this.tongue;
    const speed = dt > 0 ? Math.abs(this.theta - f.was) / dt : 0;
    f.was = this.theta;
    // a peg's against it for a bit of its way past. (Quicker than you can see: it just stays bent, buzzing)
    let past = this.theta - Math.floor(this.theta);
    if (past > 0.68) past -= 1; // (the next one's already leaning on it)
    const shove = speed > 22 ? 0.17 + Math.random() * 0.13 : past < 0.42 ? (past * 0.238 + 0.075) / 0.44 : 0;
    for (let i = 0; i < 3; i++) {
      const h = dt / 3;
      f.v += (-900 * f.x - 16 * f.v) * h;
      f.x += f.v * h;
      if (f.x < shove) (f.x = shove), (f.v = Math.max(0, f.v));
    }
    f.x = Math.max(-0.22, Math.min(0.42, f.x));
    this.flapper.rotation.z = f.x;
  }

  // ---------- 🐐 the goat ----------
  buildGoat() {
    this.star = buildGoat({ coat: '#f2ede0', wear: 'bell', name: 'Studio 7' });
    const g = (this.goatMesh = this.star.root);
    g.scale.setScalar(1.35);
    g.visible = false;
    this.scene.add(g);
  }

  goat(onBleat) {
    this.finishJobs();
    this.goatMesh.visible = true;
    this.goatWalk = { gone: 0, paused: 0, bleated: false, onBleat, yaw: 0 };
    this.walkGoat(0, 0);
    this.audience('laugh', 5);
  }
  /** In through the tinsel, round Chip, stops where everybody can see it, bleats, and leaves when it feels like it. */
  walkGoat(dt, t) {
    const w = this.goatWalk;
    const g = this.goatMesh;
    if (w.paused > 0) w.paused -= dt;
    else w.gone += dt * GOAT_PACE;
    const at = along(GOAT_WAY, w.gone / (w.long ?? 1e9));
    w.long = at.long;
    if (!w.bleated && w.gone >= (w.stop ??= along(GOAT_IN, 1).long)) {
      w.bleated = true;
      w.paused = 1.9;
      w.onBleat?.();
    }
    const walking = w.paused <= 0;
    // (a goat's front is at its +x)
    const yaw = walking ? at.yaw - Math.PI / 2 : Math.atan2(YOU.x - at.x, YOU.z - at.z) - Math.PI / 2;
    w.yaw = w.gone && dt ? turnTo(w.yaw, yaw, ease(dt, 5)) : yaw;
    g.position.set(at.x, 0, at.z);
    g.rotation.y = w.yaw;
    animateGoat(this.star, t, walking ? 'trot' : 'proud', 1.1); // (stopped: head up, judging you)
    if (w.gone >= at.long) (g.visible = false), (this.goatWalk = null);
  }

  // ---------- 💼 three Daves with briefcases ----------
  buildDave(i) {
    const a = buildDave();
    a.root.scale.setScalar(PERSON);
    a.root.position.set(WINGS[0][0], FEET, WINGS[0][1]);
    a.root.visible = false;
    a.mug.visible = false; // hands full: one briefcase each, by order of the producers
    // the case hangs on a strap round his neck (the producers know their Daves), and it's a real one:
    // brass corners, a handle, a lid that comes down, and red velvet inside
    const [w, h, d] = [0.98, 0.68, 0.26];
    const brief = new THREE.Group();
    brief.position.set(0, HELD, 0.66);
    const hide = '#5a3016';
    const wall = 0.045;
    const box = [
      dye(pad(w, h, wall, 0.02).translate(0, 0, -d / 2), hide),
      ...[-1, 1].flatMap((k) => [dye(pad(w, wall, d, 0.02).translate(0, (k * (h - wall)) / 2, 0), hide), dye(pad(wall, h, d, 0.02).translate((k * (w - wall)) / 2, 0, 0), hide)]),
      dye(pad(w - 0.1, h - 0.1, 0.04, 0.01).translate(0, 0, -d / 2 + 0.035), '#a01030'),
      dye(new THREE.TorusGeometry(0.12, 0.026, 8, 16, Math.PI).translate(0, h / 2, 0), '#2a160a'),
    ];
    const lid = new THREE.Group(); // (hinged along the bottom)
    lid.position.set(0, -h / 2, d / 2);
    const face = [
      dye(pad(w, h, wall, 0.02).translate(0, h / 2, 0), hide), dye(pad(w - 0.12, h - 0.12, 0.02, 0.008).translate(0, h / 2, wall / 2 + 0.004), '#6e3d1e'),
      words(String(i + 1), { size: 0.42, color: '#ffd23f', depth: 0.05, weight: 0.24 }).translate(0, h / 2, wall / 2 + 0.03),
      ...[-0.3, 0.3].map((x) => dye(pad(0.1, 0.07, 0.03, 0.012).translate(x, h - 0.05, wall / 2 + 0.02), '#ffc93a')),
      ...[-1, 1].flatMap((k) => [0.05, h - 0.05].map((y) => dye(pad(0.13, 0.12, 0.06, 0.02).translate(k * (w / 2 - 0.05), y, 0), '#ffc93a'))),
    ];
    const leather = (this.leather ??= paintwork({ roughness: 0.45, metalness: 0.12 }));
    lid.add(dyedMesh(face, leather));
    const strap = [-1, 1].map((k) => {
      const way = new THREE.CatmullRomCurve3([V(k * 0.44, 0.34, -0.02), V(k * 0.4, 0.5, -0.18), V(k * 0.27, 0.68, -0.5), V(k * 0.18, 0.66, -0.84)]);
      return dye(new THREE.TubeGeometry(way, 14, 0.028, 6), '#2a160a');
    });
    brief.add(dyedMesh([...box, ...strap], leather), lid);
    // what's in it: on a spring, because it's television
    const spring = mesh(this.coil ??= coil(), std(0xd8dee6, { metalness: 0.9, roughness: 0.25 }));
    const prize = new THREE.Mesh(prizeGeo(1), this.prizeMat ??= paintwork({ roughness: 0.3, metalness: 0.15, emissive: 0xffffff, emissiveIntensity: 0.0 }));
    spring.visible = prize.visible = false;
    brief.add(spring, prize);
    a.body.add(brief);
    this.scene.add(a.root);
    this.clicks.add(a.root, String(i)); // (all of him: point at a Dave, get a Dave)
    this.daves[i] = { a, x: DAVE_X[i], i, brief, lid, spring, prize, mood: 'nervous', out: 0, going: 0, open: false, walk: null };
  }

  bringDaves() {
    this.finishJobs();
    this.lookAt = 'daves';
    this.daves.forEach((d, i) => {
      d.mood = 'nervous';
      d.open = false;
      d.out = 0;
      d.spring.visible = d.prize.visible = false;
      d.lid.rotation.x = 0;
      d.a.root.visible = true;
      const way = [WINGS[0], WINGS[1], [d.x, DAVE_Z]];
      d.walk = { way, gone: -i * 1.5, phase: i * 2, yaw: 0 }; // (in single file. They've been practising)
      this.walkDave(d, 0);
    });
  }
  walkDave(d, dt) {
    const w = d.walk;
    const r = d.a.root;
    w.gone += dt * 2.7;
    const at = along(w.way, Math.max(0, w.gone) / (w.long ?? 1e9));
    w.long = at.long;
    const left = at.long - w.gone;
    const going = clamp01(left / 0.7) * (w.gone > 0 ? 1 : 0);
    w.phase += dt * 7.4;
    const swing = Math.sin(w.phase) * 0.55 * going;
    d.a.legs[0].rotation.x = swing;
    d.a.legs[1].rotation.x = -swing;
    // round the corner, and round to face you when he's there
    const want = left < 0.9 ? Math.atan2(YOU.x - at.x, YOU.z - at.z) * 0.8 : at.yaw;
    w.yaw = w.gone > 0 && dt ? turnTo(w.yaw, want, ease(dt, 6)) : at.yaw;
    r.position.set(at.x, FEET, at.z);
    r.rotation.y = w.yaw;
    if (left < -2.5) d.walk = null;
  }

  /** Dave `i` opens his briefcase: ×10 (he dabs), ×1 (he shrugs) or an IOU (in his own handwriting). */
  openCase(i, value) {
    this.finishJobs();
    const d = this.daves[i];
    if (!d) return;
    if (d.walk) (d.walk.gone = 99), this.walkDave(d, 0), (d.a.root.rotation.y = Math.atan2(YOU.x - d.x, YOU.z - DAVE_Z) * 0.8), (d.walk = null);
    d.prize.geometry = prizeGeo(value);
    d.open = true;
    d.out = 0;
    d.vel = 0;
    d.mood = value === 10 ? 'dab' : value === 1 ? 'shrug' : 'sorry';
  }

  /** One Dave, this frame: his nerves, his briefcase, and what jumped out of it. */
  runDave(d, dt, t) {
    const { a, i } = d;
    if (!a.root.visible) return;
    if (d.walk) this.walkDave(d, dt);
    a.body.rotation.z = Math.sin(t * 1.5 + i) * 0.03;
    a.head.rotation.set(0, Math.sin(t * 0.8 + i) * 0.2, 0);
    a.headMat.color.setHex(d.mood === 'nervous' ? 0xf59a7d : 0xf1c27d);
    const hold = d.mood === 'nervous' || d.mood === 'sorry';
    const shake = d.mood === 'nervous' && !calm() ? Math.sin(t * 23 + i) * 0.006 : 0;
    for (const [arm, k] of [[a.armL, -1], [a.armR, 1]]) {
      arm.g.rotation.set(hold && !a.person ? -1.1 : 0, 0, hold && !a.person ? -k * 0.25 : 0);
      arm.grip = hold;
      arm.hand2 = hold ? 'grip' : 'relax';
      // (both hands on it, either side: nobody's opening that thing by accident)
      arm.at = hold ? [k * 0.53, HELD - 0.12 + shake, 0.66] : null;
      arm.point = hold ? [-k * 0.25, 0.1, 1] : null;
      arm.palm = hold ? [-k, 0, -0.2] : null;
      arm.elbow = hold ? [0.8, -1, -0.4] : null;
    }
    d.brief.position.y = HELD + shake;
    if (d.mood === 'dab') {
      a.armR.g.rotation.set(0, 0, 2.4);
      a.armL.g.rotation.set(-1.7, 0, -1.25);
      a.armR.hand2 = 'flat';
      a.head.rotation.set(0.5, -0.3, 0.3);
    } else if (d.mood === 'shrug') {
      for (const [arm, k] of [[a.armL, -1], [a.armR, 1]]) {
        arm.at = [k * 0.82, 0.92, 0.42];
        arm.point = [k * 0.8, 0.1, 0.6];
        arm.palm = [0, 1, 0];
        arm.hand2 = 'flat';
        arm.elbow = [0.5, -1, -0.4];
      }
      a.head.rotation.set(0, 0, 0.22);
    } else if (d.mood === 'sorry') a.head.rotation.set(0.45, 0, 0);
    // the lid drops, and out it comes, wobbling
    if (d.open) {
      d.lid.rotation.x = Math.min(1.9, d.lid.rotation.x + dt * 9);
      if (d.lid.rotation.x > 0.9) {
        d.vel = (d.vel ?? 0) + ((1 - d.out) * 130 - (d.vel ?? 0) * (calm() ? 22 : 7)) * dt;
        d.out += d.vel * dt;
        const k = Math.max(0.05, d.out);
        d.spring.visible = d.prize.visible = true;
        d.spring.scale.set(1, k, 1);
        d.spring.rotation.x = 1.16;
        d.prize.position.set(0, 0.33 * k, 0.76 * k);
        d.prize.scale.setScalar(Math.min(1, 0.3 + 0.7 * k));
        d.prize.rotation.z = calm() ? 0 : Math.sin(t * 2.2 + i) * 0.05 + (1 - d.out) * 0.3;
      }
    }
    // sweat: a drop now and then off a nervous Dave's forehead
    if (d.mood === 'nervous' && Math.random() < dt * 2.5) {
      const drop = this.drops.find((x) => !x.m.visible);
      if (drop) {
        const r = a.root;
        drop.m.position.set(r.position.x + (Math.random() - 0.5) * 0.3 + Math.sin(r.rotation.y) * 0.3, 2.95, r.position.z + Math.cos(r.rotation.y) * 0.3);
        drop.m.visible = true;
        drop.t = 0;
      }
    }
  }

  // Dave's sweat: a few drops, shared, reused
  buildDrops() {
    const geo = new THREE.SphereGeometry(0.035, 8, 6).scale(0.8, 1.3, 0.8);
    const mat = new THREE.MeshStandardMaterial({ color: 0x9ad8ff, roughness: 0.1, transparent: true, opacity: 0.85 });
    for (let i = 0; i < 12; i++) {
      const m = mesh(geo, mat);
      m.visible = false;
      this.scene.add(m);
      this.drops.push({ m, t: 0 });
    }
  }

  // ---------- 🎊 confetti: little bits of foil, all moved by the graphics card, and it stays where it lands ----------
  buildConfetti() {
    const n = 420;
    const geo = pad(0.075, 0.006, 0.05, 0.002);
    const bits = (this.confetti = new THREE.InstancedMesh(geo, std(0xffffff, { metalness: 0.45, roughness: 0.35 }), n));
    const fall = new Float32Array(n * 4);
    const m4 = new THREE.Matrix4();
    const c = new THREE.Color();
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU;
      const r = Math.sqrt(Math.random()) * 4.4;
      bits.setMatrixAt(i, m4.makeTranslation(Math.cos(a) * r, 6.6 + Math.random() * 3.2, 1.9 + Math.sin(a) * r * 0.8));
      bits.setColorAt(i, c.set(['#ff2d9a', '#2de0ff', '#ffd23f', '#7bc96f', '#8a4bff', '#ffffff'][i % 6]));
      fall.set([1.1 + Math.random() * 0.9, Math.random() * TAU, 3 + Math.random() * 5, Math.random()], i * 4);
    }
    geo.setAttribute('fall', new THREE.InstancedBufferAttribute(fall, 4));
    this.blown = { value: 0 }; // seconds since it went off
    bits.material.onBeforeCompile = (s) => {
      s.uniforms.uBlown = this.blown;
      s.vertexShader = s.vertexShader
        .replace('#include <common>', `#include <common>
uniform float uBlown;
attribute vec4 fall; // how fast, which way round, how much it tumbles, how far down the pile
vec3 flutter(vec3 p, float a, float b) {
  float s = sin(a);
  float c = cos(a);
  p = vec3(p.x, p.y * c - p.z * s, p.y * s + p.z * c);
  s = sin(b);
  c = cos(b);
  return vec3(p.x * c + p.z * s, p.y, p.z * c - p.x * s);
}`)
        .replace('#include <beginnormal_vertex>', `float foilDown = (instanceMatrix[3].y - 0.015 - fall.w * 0.02) / fall.x;
float foilT = min(uBlown, foilDown);
float foilUp = smoothstep(0.0, 0.25, foilDown - uBlown);
float foilA = fall.z * foilT * foilUp;
float foilB = fall.y + foilT * fall.z * 0.35;
vec3 objectNormal = flutter(normal, foilA, foilB);`)
        .replace('#include <begin_vertex>', `vec3 transformed = flutter(position, foilA, foilB);
transformed.y -= fall.x * foilT;
transformed.x += sin(foilT * 1.9 + fall.y) * 0.32;
transformed.z += cos(foilT * 1.5 + fall.y * 2.0) * 0.26;`);
    };
    bits.material.customProgramCacheKey = () => 'confetti';
    bits.frustumCulled = false;
    bits.raycast = () => {};
    bits.visible = false;
    this.scene.add(bits);
  }
  celebrate() {
    this.finishJobs();
    this.confetti.count = calm() ? 90 : 420;
    this.confetti.visible = true;
    this.blown.value = 0;
  }

  /** Everything not built yet, now (it's needed this instant). */
  finishJobs() {
    if (!this.built) this.primer.finish();
  }
  /** The casino's looked round all of it behind the loading curtain (world.js): nothing left to get ready. */
  warmed() {
    this.primer.seen();
  }

  // keep: retired (world.js prebuild's rehearsal), its materials stay for good, shaders and all
  dispose(keep = false) {
    this.primer.stop();
    this.fans?.dispose(); // (before anything else: what the audience is made of is everybody's)
    for (const m of [this.pegs, this.chairs, this.beams, this.confetti]) m?.dispose();
    if (!keep) keepShaders(this);
    super.dispose(keep);
  }

  // ---------- 🎬 every frame ----------
  /** The moving lights: over the stage, faster when the wheel's going, out over the audience when it's a win. */
  aimLights(dt, t) {
    this.party = lerp(this.party ?? 0, this.feel?.mood === 'cheer' ? 1 : 0, ease(dt, 3));
    this.beat = (this.beat ?? 0) + dt * (0.7 + (this.spinning ? 0.9 : 0) + this.party * 1.6);
    const m4 = (this.tmpM ??= new THREE.Matrix4());
    const q = (this.tmpQ ??= new THREE.Quaternion());
    const v = (this.tmpV ??= new THREE.Vector3());
    const one = (this.tmpS ??= V(1, 1, 1));
    this.sweep.forEach((l, i) => {
      const still = calm();
      const a = still ? i - 1 : Math.sin(this.beat + i * 2.1) * 1.4;
      l.target.position.set(a * (2.2 + this.party * 1.8), 0, 1 + Math.cos(this.beat * 0.72 + i) * (still ? 0 : 1.5));
      v.subVectors(l.target.position, l.position).normalize();
      q.setFromUnitVectors(DOWN, v);
      this.heads[i].quaternion.copy(q);
      this.beams.setMatrixAt(i, m4.compose(l.position, q, one));
      this.shafts.aim(i, l.position, v.multiplyScalar(8.2).add(l.position));
    });
    this.beams.instanceMatrix.needsUpdate = true;
    this.beams.count = airLevel() > 0 ? 0 : this.sweep.length;
  }

  /** What the audience makes of it, and where it's looking. */
  runAudience(dt, sp) {
    let mood = 'watch';
    if (this.feel) {
      mood = this.feel.mood;
      if ((this.feel.secs -= dt) <= 0) this.feel = null;
    } else if (this.applause) mood = 'clap'; // (the sign's on. That's all it takes)
    else if (this.crowd === 'boo') mood = 'boo';
    else if (this.crowd === 'cheer') mood = 'clap';
    else if (sp && sp.d - (this.theta - sp.from) < 16) mood = 'tense';
    const at = this.eyes;
    if (this.goatWalk) at.copy(this.goatMesh.position).setY(1);
    else if (sp || this.wheelReady) at.copy(HUB);
    else if (this.lookAt === 'daves') {
      const d = this.daves.find((x) => x.open && x.out < 0.98) ?? (this.talking ? null : this.daves[1]);
      if (d) at.copy(d.a.root.position).setY(2.6);
      else at.set(-2.4, 2.9, 1);
    } else if (this.talking) at.set(-2.4, 2.9, 1);
    else at.copy(HUB);
    this.fans.update(dt, { mood, at });
  }

  update(dt, t) {
    const cam = this.camera;
    if (!this.built) {
      // (the set's still going up: your eyes are where they'll be, nothing moves yet)
      cam.position.copy(YOU);
      cam.lookAt(LOOK_WHEEL);
      return;
    }
    // the wheel
    const sp = this.spinning;
    if (sp) {
      const T = sp.v0 / sp.a;
      sp.t = Math.min(T, sp.t + dt);
      const before = Math.floor(this.theta);
      this.theta = sp.from + sp.v0 * sp.t - 0.5 * sp.a * sp.t * sp.t;
      if (Math.floor(this.theta) !== before) sp.onTick?.(1 - sp.t / T);
      if (sp.t >= T) {
        this.spinning = null;
        sp.onDone?.();
      }
    }
    this.wheel.rotation.z = (-this.theta / PEGS) * TAU;
    this.slap(dt);
    // bulbs chase (or just glow, for reduced motion)
    this.bulbs.forEach((m, i) => (m.emissiveIntensity = calm() ? 0.9 : (i + Math.floor(t * 8)) % 4 === 0 ? 1.6 : 0.35));
    this.aimLights(dt, t);

    // Chip: mic in his left hand, the right one never stops selling. He watches the wheel like everybody else
    const h = this.host;
    animateAvatar(h, t);
    this.hostTurn = lerp(this.hostTurn, sp || (this.lookAt === 'daves' && !this.talking) ? 1 : 0, ease(dt, 3));
    h.root.rotation.y = 0.5 + this.hostTurn * 0.55;
    h.head.rotation.y += this.hostTurn * 0.4;
    if (this.talking) h.armR.g.rotation.set(-0.4 + Math.sin(t * 5) * 0.25, 0, 0.5 + Math.sin(t * 3.3) * 0.35);
    h.armL.g.rotation.set(-1.25, 0, -0.35); // the mic, under the mustache
    if (this.talking) h.head.rotation.x = Math.sin(t * 14) * 0.04;

    if (this.goatWalk) this.walkGoat(dt, t);
    for (const d of this.daves) this.runDave(d, dt, t);
    for (const d of this.drops) {
      if (!d.m.visible) continue;
      d.t += dt;
      d.m.position.y -= dt * d.t * 4.5;
      if (d.t > 0.9) d.m.visible = false;
    }
    this.runAudience(dt, this.spinning);
    this.runCameras(t);
    if (this.confetti.visible && this.blown.value < 12) this.blown.value += dt;

    this.signMat.emissiveIntensity = lerp(this.signMat.emissiveIntensity, this.applause ? (calm() ? 1.8 : 1.7 + Math.sin(t * 9) * 0.5) : 0.05, ease(dt, 12));
    if (this.live) this.airMat.emissiveIntensity = calm() ? 1.8 : 1.7 + Math.sin(t * 3) * 0.4;
    if (this.wallShow && (this.wallFor -= dt) <= 0) this.onWall(null);
    this.flash = Math.max(0, (this.flash ?? 0) - dt * 1.2);
    this.neon.color.setScalar(1 + (calm() ? 0 : this.flash * 1.5 + this.party * (0.5 + 0.5 * Math.sin(t * 10))));

    // your podium: the buzzer glows when it wants pressing; the keys light under the mouse
    this.buzzMat.emissiveIntensity = this.hot === 'spin' ? 1.4 : calm() ? 0.6 : 0.45 + 0.35 * Math.sin(t * 6);
    for (const k of this.keys) {
      k.side.emissiveIntensity = k.id != null && k.id === this.hot ? 0.35 : 0;
      if (k.m.position.y < 0) k.m.position.y = Math.min(0, k.m.position.y + dt * 0.05);
    }
    if (this.clearIn > 0 && (this.clearIn -= dt) <= 0) this.buttons(null);
    this.holdCue();

    // your eyes: on the wheel for round 1, down on the Daves for round 2 (or on a goat, if there's a goat),
    // wherever the mouse wanders a bit
    const g = this.goatWalk;
    const goat = g && g.gone > g.stop * 0.7 && (!g.bleated || g.paused > 0);
    this.focus.lerp(goat ? LOOK_GOAT : this.lookAt === 'daves' ? LOOK_DAVES : LOOK_WHEEL, ease(dt, 2));
    cam.position.copy(YOU);
    if (!calm()) cam.position.x += Math.sin(t * 0.4) * 0.02; // (nobody stands perfectly still on live TV)
    let down = 0;
    const r = this.reaction;
    if (r) {
      r.t += dt;
      const k = Math.sin(Math.min(1, r.t / 1.8) * Math.PI);
      if (r.kind === 'facepalm') down = k * 1.6;
      else if (!calm()) cam.position.y += Math.abs(Math.sin(r.t * 9)) * 0.12 * k;
      if (r.t > 1.8) this.reaction = null;
    }
    this.tmpFocus ??= new THREE.Vector3();
    cam.lookAt(this.tmpFocus.copy(this.focus).setY(this.focus.y - down));
    this.lk.lerp(this.pointer && this.lookFree && !calm() ? this.pointer : ZERO, ease(dt, 4));
    cam.rotateY(-this.lk.x * 0.14);
    cam.rotateX(this.lk.y * 0.09);
    this.bubble.update(dt, t, calm());
  }
}

/** What it landed on, in lines the video wall can shout: the picture on one, the words under it. */
function wrapWall(text) {
  const [first, ...rest] = String(text).split(' ');
  const words = rest.join(' ');
  if (words.length < 13) return words ? [first, words] : [first];
  const mid = words.lastIndexOf(' ', Math.ceil(words.length / 2) + 2);
  return [first, words.slice(0, mid), words.slice(mid + 1)];
}
/** The spring in Dave's briefcase, 1 long, straight up. */
function coil() {
  const pts = Array.from({ length: 61 }, (_, i) => V(Math.cos((i / 60) * TAU * 7) * 0.1, (i / 60) * 0.84, Math.sin((i / 60) * TAU * 7) * 0.1));
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 150, 0.014, 5);
}
const PRIZES = {};
/** What comes out of a briefcase: X10 in gold, X1 in cream, or an IOU on a bit of paper. (Made once, everybody's.) */
function prizeGeo(value) {
  return (PRIZES[value] ??= dyedMesh(
    value
      ? [words(`X${value}`, { size: 0.5, color: value === 10 ? '#ffc21a' : '#fff4d6', depth: 0.16, weight: 0.24 })]
      : [
          dye(pad(0.92, 0.56, 0.03, 0.012), '#f8f2de'),
          words('IOU', { size: 0.28, color: '#2d5aa8', depth: 0.03, weight: 0.17 }).translate(0, 0.07, 0.025),
          words('- DAVE', { size: 0.1, color: '#2d5aa8', depth: 0.02, weight: 0.17 }).translate(0.2, -0.19, 0.02),
        ],
    null
  ).geometry);
}
