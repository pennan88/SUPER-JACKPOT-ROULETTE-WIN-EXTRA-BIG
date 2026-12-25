// 🐂 OL' PAYOUT, in 3D: a sawdust ring, a wall of hay bales, a red crash mat, a mirror ball for DISCO,
// and the bull itself: a retired slot cabinet welded onto a piston, with reels down its flanks, the
// lever for a tail and two chrome horns. Like a real one: you pay at the operator's booth, climb on,
// and ride it from the saddle, through your own eyes, in a loaner cowboy hat. When it throws you,
// you see the ring cartwheel past and land on your back in the hay.

import * as THREE from 'three';
import { Stage3D, texFrom } from './kitchen3d.js';
import { buildAvatar, animateAvatar, disposeAvatar, DEFAULT_LOOK } from './avatar.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Kit, finish } from './decor3d.js';
import { bumpy, roomSet, slab, tiled, wear, welded } from './roomkit.js';
import { beams } from './shafts3d.js';
import { sew } from './others3d.js';

const lerp = THREE.MathUtils.lerp;
const clamp = THREE.MathUtils.clamp;
const ease = (k) => k * k * (3 - 2 * k);
const std = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...extra });
function mesh(geo, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  return m;
}
const box = (w, h, d, mat, x, y, z) => mesh(new THREE.BoxGeometry(w, h, d), mat, x, y, z);
const cyl = (rt, rb, h, mat, x, y, z, seg = 20) => mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat, x, y, z);
// (painted by the CPU: a graphics-card canvas makes the card build shaders of its own for the
// gradients and the words the first time, and the dashboard's repainted all ride long)
function paint(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d', { willReadFrequently: true }), w, h);
  return c;
}
// what the dashboard can't spell: emoji are a slow first paint for a canvas, and the bull's a slot
// machine, it only ever learnt the ASCII
const plainText = (s) => String(s).replace(/\p{Extended_Pictographic}|\uFE0F|\u200D/gu, '').trim();
const calm = () => document.body.classList.contains('reduce-motion');
const UP = new THREE.Vector3(0, 1, 0);

const PIVOT_Y = 1.25; // the top of the piston, where the bull rocks
const SCALE = 0.62; // you, bull-sized
const GRIP = { x: 0.2, y: 1.42, z: 0.47 }; // where the handlebar's rubber grips are, either side
const HAY_X = 3.3; // where you land when it throws you
const LIGHTS = [0xffa040, 0xff2d9a, 0x2de0ff];
const PITCH = -0.5; // a rider looks down at the bull's head (and their hands), not at the rafters
const BULL_AT = new THREE.Vector3(0, 1.6, 0); // what you look at when you're on your feet

/** Your eyes above the sawdust, standing (the casino's eye height, in this room's units). */
export const EYE = 2.1;
const HALL_K = EYE / 14.8; // one of the hall's units in here (for its finishes)
/** Things that throw a shadow and catch one. */
const solid = (m) => ((m.castShadow = m.receiveShadow = true), m);

// 🎟️ the operator's booth: front left of the ring, its counter facing the way in, so you pay looking
// over it at the bull. booth(x, y, z): a spot in the booth's own frame (+z: out of its front)
const BOOTH_AT = new THREE.Vector3(-2.4, 0, 4.0);
const BOOTH_YAW = Math.atan2(BOOTH_AT.x, BOOTH_AT.z);
export const booth = (x, y, z) => new THREE.Vector3(x, y, z).applyAxisAngle(UP, BOOTH_YAW).add(BOOTH_AT);
/** Where your eyes are when you stand at the booth's counter. */
export const BOOTH_EYE = booth(0, EYE, 0.95);
const OP_AT = booth(1.05, 0, -0.1); // the operator, at his controls beside it

// 🛢️ the saloon's barrels, in the corners (out of the way of the ring and the booth)
const BARRELS = [[-7.4, -7.3], [-6.6, -7.5], [-7.5, -6.5], [7.4, -7.3], [7.5, -6.4], [7.4, 7.0], [6.6, 7.4]];
const WHEEL_AT = [8.25, 0.68, -2.6]; // a wagon wheel, leant against the right-hand wall
const ROOF = 46 / (14.8 / EYE); // the ceiling (main.js: the room's 46 of the hall's units tall)

/** What you can't walk through: the bull, the hay, the booth, the operator, the barrels. */
export const RING_COLLIDERS = [
  ...BARRELS.map(([x, z]) => ({ circle: [x, z, 0.5] })),
  { circle: [WHEEL_AT[0], WHEEL_AT[2], 0.35] },
  { circle: [0, 0, 1.3] },
  { circle: [-HAY_X, 0.6, 1] },
  { circle: [HAY_X, 0.6, 1] },
  { circle: [BOOTH_AT.x, BOOTH_AT.z, 0.72] },
  { circle: [OP_AT.x, OP_AT.z, 0.55] },
  ...Array.from({ length: 13 }, (_, i) => {
    const a = ((i / 12) * 2 - 1) * 1.95;
    return { circle: [Math.sin(a) * 4.6, -Math.cos(a) * 4.6, 0.7] };
  }),
];

// scratch
const v1 = new THREE.Vector3();
const v2 = new THREE.Vector3();
const q1 = new THREE.Quaternion();
const q2 = new THREE.Quaternion();
const m1 = new THREE.Matrix4();
const X = new THREE.Vector3(1, 0, 0);
const Z = new THREE.Vector3(0, 0, 1);
const TURN = new THREE.Quaternion().setFromAxisAngle(UP, Math.PI); // the avatar faces +z, a camera -z

/** A camera at `eye` looking at `at`, as a quaternion. */
const lookQuat = (eye, at, out = new THREE.Quaternion()) => out.setFromRotationMatrix(m1.lookAt(eye, at, UP));

export class RodeoRing extends Stage3D {
  constructor(container, look) {
    super(container, 75); // a rider's eyes see wide
    const s = this.scene;
    this.renderer.shadowMap.enabled = true;
    s.background = new THREE.Color(0x140b06);
    s.fog = new THREE.Fog(0x140b06, 11, 24);
    s.add(new THREE.HemisphereLight(0xffe2b0, 0x2a1408, 0.55));
    const key = new THREE.SpotLight(0xfff0d0, 90, 20, 0.55, 0.5, 1.2);
    key.position.set(1.5, 8, 4);
    key.target.position.set(0, 1, 0);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    s.add(key, key.target);
    // …and you can see it come down through the dust
    s.add(beams([{ from: [1.5, 8, 4], to: [0, 0.6, 0], r0: 0.25, r1: 1.9, color: 0xffd9a0, k: 0.14, fade: 0.5, edge: 0.5 }]));
    // a warm lamp hung low over the ring, so the bull's lit from above from the door (the one
    // light the saloon's lanterns share)
    const over = new THREE.PointLight(0xffb060, 9, 7, 1.5);
    over.position.set(0, 4.3, 0);
    s.add(over);
    // party lights round the ring: warm for BUCK MODE, pink and cyan for SPIN CYCLE, everything for DISCO
    this.party = LIGHTS.map((c, i) => {
      const l = new THREE.PointLight(c, 10, 12, 1.5);
      const a = (i / 3) * Math.PI * 2;
      l.position.set(Math.sin(a) * 4, 3.4, Math.cos(a) * 3 - 1);
      s.add(l);
      return l;
    });
    this.buildRing();
    this.buildBull();
    this.buildBooth();
    this.buildSaloon();
    // you: on the bull, seen from inside your own head (so there's no head, just the hat on it)
    this.me = buildAvatar({ ...look, hat: look.hat || 'cowboy' }, { looseHat: true, own: true, arms: true }); // a loaner hat, if you came without one
    this.me.root.scale.setScalar(SCALE);
    this.me.head.visible = false;
    // the neck, the hood, the collar: right under your eyes, you'd see their insides
    for (const m of this.me.body.children) if (m !== this.me.head && m.position.y >= 1.45 && !m.isGroup) m.visible = false;
    // shortcut: finds the hat where avatar.js's buildHat puts it (0.34 up the head); update if that moves
    // (a real person's is handed over, already the right size for their head)
    this.hat = this.me.hat || this.me.head.children.find((o) => o.isGroup && o.position.y === 0.34) || null;
    // forty-odd little meshes sewn into two or three (others3d.js), each drawn again into the spotlight's
    // shadow: the ride was the most draws in the ring. (The hidden head and collar stay as they are)
    sew(this.me);
    this.lean = 0;
    this.warn = 0;
    this.stage = 0;
    this.riding = false;
    this.climbing = false;
    this.kick = 0;
    this.kickDir = 0;
    this.spin = 0;
    this.spinV = 0;
    this.readout = null; // { m, cash, text }: what the bull's dashboard shows (rodeo.js)
    // the camera: 'watch' (your eyes at the booth) · 'climb' · 'ride' · 'fly' (thrown) · 'move' (a
    // tween: hopping off, getting up) · 'stand' (on your feet, where you landed)
    this.view = 'watch';
    this.landing = null; // { pos, quat }: where you end up after a ride
    this.gone = false; // the ride's over and you're walking again: your own body takes over
    this.flyPitch = 0;
    this.mount();
    this.me.root.visible = false; // nobody on the bull till somebody pays
    this.onTick = null;
  }

  buildRing() {
    const s = this.scene;
    const dust = texFrom(paint(256, 256, (g) => {
      g.fillStyle = '#8a6236';
      g.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 1800; i++) {
        g.fillStyle = `hsla(${28 + Math.random() * 16}, 50%, ${28 + Math.random() * 36}%, 0.6)`;
        g.fillRect(Math.random() * 256, Math.random() * 256, 2, 1 + Math.random() * 2);
      }
    }), this.renderer);
    dust.wrapS = dust.wrapT = THREE.RepeatWrapping;
    dust.repeat.set(6, 6);
    const floor = new THREE.Mesh(new THREE.CircleGeometry(14, 48), bumpy(new THREE.MeshStandardMaterial({ map: dust, roughness: 1 }), 'carpet', 8, 0.9)); // (trodden sawdust)
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    s.add(floor);
    s.add(cyl(2.4, 2.5, 0.3, bumpy(std(0xb0202a, { roughness: 0.45 }), 'leather', 5, 0.8), 0, 0.15, 0, 8)); // the crash mat. it smells of regret.

    // hay: a wall of bales round the back and sides, stacked two high in places, and a soft pile each side
    const hayTex = texFrom(paint(128, 64, (g) => {
      g.fillStyle = '#d4ad48';
      g.fillRect(0, 0, 128, 64);
      for (let i = 0; i < 260; i++) {
        const x = Math.random() * 128;
        const y = Math.random() * 64;
        g.strokeStyle = `rgba(${120 + Math.random() * 100}, ${90 + Math.random() * 60}, 30, 0.7)`;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + Math.random() * 14 - 7, y + Math.random() * 4 - 2);
        g.stroke();
      }
      g.fillStyle = 'rgba(90, 50, 20, 0.8)'; // the twine
      g.fillRect(30, 0, 4, 64);
      g.fillRect(94, 0, 4, 64);
    }), this.renderer);
    const hay = bumpy(new THREE.MeshStandardMaterial({ map: hayTex, roughness: 1 }), 'carpet', [0.7, 0.35], 1.4);
    const bale = new THREE.BoxGeometry(1.2, 0.6, 0.65);
    // (all seventeen bales are one draw, and one more for their shadows)
    const spots = [];
    for (let i = 0; i < 13; i++) {
      const a = ((i / 12) * 2 - 1) * 1.95; // -110° … 110°, round the back
      for (let row = 0; row < (i % 3 === 1 ? 2 : 1); row++) spots.push([Math.sin(a) * 4.6, 0.3 + row * 0.6, -Math.cos(a) * 4.6, -a + (row ? 0.2 : 0)]);
    }
    const bales = new THREE.InstancedMesh(bale, hay, spots.length);
    const o = new THREE.Object3D();
    spots.forEach(([x, y, z, turn], i) => {
      o.position.set(x, y, z);
      o.rotation.set(0, turn, 0);
      o.updateMatrix();
      bales.setMatrixAt(i, o.matrix);
    });
    bales.castShadow = bales.receiveShadow = true;
    bales.computeBoundingSphere();
    s.add(bales);
    for (const side of [-1, 1]) {
      const pile = mesh(new THREE.SphereGeometry(1, 16, 10), hay, side * HAY_X, 0, 0.6);
      pile.scale.set(1.15, 0.45, 0.95);
      s.add(pile);
    }
    // the mounting block: two steps up to the stirrup, on the booth side
    s.add(solid(welded([slab('planks', 0.55, 0.3, 0.5, -1.45, 0.45, 0.85), slab('planks', 0.55, 0.3, 0.28, -1.45, 0.75, 0.74)], wear('planks', HALL_K, { color: [2.1, 2.2, 1.5] }))));
    // the mirror ball: hides in the rafters until DISCO
    this.ball = mesh(new THREE.IcosahedronGeometry(0.45, 1), std(0xffffff, { metalness: 1, roughness: 0.05, flatShading: true }), 0, 8, -0.6);
    s.add(this.ball);
  }

  /**
   * The saloon round the ring (its walls, boards and rafters are the building's: hall3d.js): oil
   * lanterns hung from the rafters over the ring, barrels in the corners, a wagon wheel by the wall.
   * Merged by material (decor3d.js), and the lanterns are just glowing glass: the party lights light it.
   */
  buildSaloon() {
    const s = this.scene;
    const kit = new Kit();
    const mats = roomSet(HALL_K, ['wood'], { wood: { color: [3.4, 4.3, 2.8] } }); // (the wagon wheel: as pale as the booth's boards, or it's lost against the panelling)
    mats.barrel = finish('planks', { repeat: [3, 1.4], color: [1.6, 1.6, 1.1] }); // (staves: twelve round a barrel)
    for (let i = 0; i < 6; i++) {
      const a = ((i + 0.5) / 6) * Math.PI * 2;
      const x = Math.sin(a) * 3.6;
      const z = Math.cos(a) * 3.6 - 0.4;
      const y = 4.75;
      kit.add('iron', new THREE.CylinderGeometry(0.008, 0.008, ROOF - y - 0.3, 4).translate(x, (ROOF + y + 0.3) / 2, z)); // the chain
      kit.add('iron', new THREE.ConeGeometry(0.17, 0.14, 8).translate(x, y + 0.24, z)); // the cap
      kit.add('lamp', new THREE.CylinderGeometry(0.1, 0.12, 0.3, 8).translate(x, y, z), 0xffa040); // the glass, lit
      kit.add('iron', new THREE.CylinderGeometry(0.14, 0.14, 0.04, 8).translate(x, y - 0.17, z)); // the base
      for (const k of [0, 1, 2, 3]) {
        const b = (k / 4) * Math.PI * 2 + 0.4;
        kit.add('iron', new THREE.CylinderGeometry(0.008, 0.008, 0.34, 3).translate(x + Math.cos(b) * 0.125, y, z + Math.sin(b) * 0.125));
      }
    }
    // barrels: staves and two iron hoops each, a few with a lid of hay on top
    for (const [x, z] of BARRELS) {
      kit.add('barrel', new THREE.CylinderGeometry(0.4, 0.36, 1.05, 14).translate(x, 0.525, z));
      kit.add('barrel', new THREE.CylinderGeometry(0.46, 0.46, 0.5, 14).translate(x, 0.525, z)); // (the belly)
      for (const y of [0.2, 0.85]) kit.add('iron', new THREE.TorusGeometry(0.405, 0.022, 4, 18).rotateX(Math.PI / 2).translate(x, y, z));
    }
    // the wagon wheel: rim, hub, spokes, standing on its edge against the wall
    const [wx, wy, wz] = WHEEL_AT;
    const wheel = [new THREE.TorusGeometry(0.62, 0.05, 6, 28), new THREE.CylinderGeometry(0.1, 0.1, 0.16, 10).rotateX(Math.PI / 2)];
    for (let k = 0; k < 10; k++) wheel.push(new THREE.CylinderGeometry(0.022, 0.026, 0.6, 5).translate(0, 0.31, 0).rotateZ((k / 10) * Math.PI * 2));
    for (const g of wheel) kit.add('wood', g.rotateY(Math.PI / 2).rotateZ(-0.12).translate(wx, wy, wz));
    kit.build(s, mats);
  }

  buildBull() {
    const s = this.scene;
    const chrome = std(0xdddddd, { metalness: 1, roughness: 0.2 });
    this.chrome = chrome;
    s.add(cyl(0.7, 0.85, 0.35, std(0x222226, { metalness: 0.6, roughness: 0.4 }), 0, 0.47, 0, 24)); // the base
    s.add(cyl(0.16, 0.16, 0.8, chrome, 0, 0.9, 0, 16)); // the piston
    const b = (this.bull = new THREE.Group());
    b.position.y = PIVOT_Y;
    s.add(b);
    // the cabinet, on its side: candy purple, so it reads against the sawdust from the door
    const cab = (this.cabMat = std(0x6a34a8, { metalness: 0.45, roughness: 0.3, emissive: 0x2a0c44 }));
    b.add(box(0.9, 0.75, 1.9, cab, 0, 0.2, 0));
    // gold marquee strips along its long edges, lit (one mesh, it moves with the bull)
    const trim = [];
    for (const x of [-0.455, 0.455]) for (const y of [-0.18, 0.58]) trim.push(new THREE.BoxGeometry(0.03, 0.03, 1.92).translate(x, y, 0));
    for (const z of [-0.955, 0.955]) for (const y of [-0.18, 0.58]) trim.push(new THREE.BoxGeometry(0.93, 0.03, 0.03).translate(0, y, z));
    this.trim = new THREE.Mesh(mergeGeometries(trim), new THREE.MeshBasicMaterial({ color: 0xffc04a, toneMapped: false }));
    b.add(this.trim);
    // the reels, down both flanks, still lit
    const reels = texFrom(paint(256, 96, (g) => {
      g.fillStyle = '#fff8e6';
      g.fillRect(0, 0, 256, 96);
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      ['7', 'BAR', '7'].forEach((sym, i) => {
        g.fillStyle = sym === '7' ? '#c0182a' : '#161616';
        g.font = `900 ${sym === '7' ? 64 : 34}px Georgia, serif`;
        g.fillText(sym, 43 + i * 85, 52);
        g.fillStyle = '#2a1640';
        if (i) g.fillRect(i * 85, 0, 3, 96);
      });
    }), this.renderer);
    const reelMat = new THREE.MeshStandardMaterial({ map: reels, emissive: 0xffffff, emissiveMap: reels, emissiveIntensity: 0.8 });
    for (const side of [-1, 1]) {
      const p = mesh(new THREE.PlaneGeometry(1.35, 0.5), reelMat, side * 0.452, 0.2, 0);
      p.rotation.y = (side * Math.PI) / 2;
      b.add(p);
    }
    // the head: the cabinet's lit-up topper, with glowing eyes, chrome horns, and opinions
    const head = (this.head = new THREE.Group());
    head.position.set(0, 0.45, 0.95);
    b.add(head);
    const sign = texFrom(paint(256, 160, (g) => {
      g.fillStyle = '#ffb020';
      g.fillRect(0, 0, 256, 160);
      g.fillStyle = '#3a1004';
      g.font = '900 46px Georgia, serif';
      g.textAlign = 'center';
      g.fillText("OL'", 128, 62);
      g.fillText('PAYOUT', 128, 118);
    }), this.renderer);
    const topper = cab;
    // (the topper in one piece, and the sign on its face: two draws, not one a side)
    head.add(mesh(new THREE.BoxGeometry(0.8, 0.55, 0.5), topper, 0, 0, 0.1));
    const face = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.55), new THREE.MeshBasicMaterial({ map: sign }));
    face.position.set(0, 0, 0.351);
    head.add(face);
    this.eyes = new THREE.MeshStandardMaterial({ color: 0x220000, emissive: 0x801010 });
    for (const side of [-1, 1]) {
      head.add(mesh(new THREE.SphereGeometry(0.06, 12, 8), this.eyes, side * 0.3, 0.19, 0.36));
      const horn = mesh(new THREE.ConeGeometry(0.07, 0.45, 12), chrome, side * 0.46, 0.25, 0.1);
      horn.rotation.z = -side * 1.1;
      head.add(horn);
    }
    // the dashboard, on a stalk between the horns, facing the rider: it's still a slot machine, so of
    // course it has a credit meter. The multiplier, the lean gauge, and which way to lean, right
    // where you're looking (rodeo.js keeps it fed)
    this.dashCanvas = paint(512, 256, () => {});
    this.dashTex = texFrom(this.dashCanvas, this.renderer);
    const dash = new THREE.Group();
    dash.position.set(0, 0.83, 0.12);
    dash.rotation.set(0.7, Math.PI, 0); // tipped back to face the saddle
    dash.scale.setScalar(0.8);
    head.add(cyl(0.03, 0.03, 0.5, chrome, 0, 0.52, 0.12, 8));
    dash.add(box(0.7, 0.38, 0.06, std(0x140a18, { metalness: 0.5, roughness: 0.4 }), 0, 0, -0.035));
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.64, 0.32), new THREE.MeshBasicMaterial({ map: this.dashTex, toneMapped: false }));
    dash.add(screen);
    head.add(dash);
    this.dashKey = '';
    // the tail: the old lever, still hoping someone pulls it
    const lever = (this.lever = new THREE.Group());
    lever.position.set(0, 0.35, -0.95);
    lever.add(cyl(0.025, 0.025, 0.6, chrome, 0, 0.3, 0, 8));
    lever.add(mesh(new THREE.SphereGeometry(0.08, 12, 8), std(0xff2030, { roughness: 0.3 }), 0, 0.62, 0));
    b.add(lever);
    // the saddle, and the grip you hang on to
    const leather = bumpy(std(0x6b3514, { roughness: 0.55 }), 'leather', 2, 0.9);
    b.add(solid(welded([new THREE.BoxGeometry(0.95, 0.12, 0.7).translate(0, 0.63, -0.1), new THREE.CylinderGeometry(0.05, 0.06, 0.2, 10).translate(0, 0.78, 0.22)], leather)));
    // the handlebar: up on a post from the saddle's front, where your hands are (look down: there they are)
    const post = cyl(0.035, 0.045, 0.72, chrome, 0, 1.08, 0.38, 10);
    post.rotation.x = 0.25;
    b.add(post);
    const bar = cyl(0.03, 0.03, 0.56, chrome, 0, GRIP.y, GRIP.z, 10);
    bar.rotation.z = Math.PI / 2;
    b.add(bar);
    for (const x of [-GRIP.x, GRIP.x]) {
      const rubber = cyl(0.045, 0.045, 0.16, std(0x161616, { roughness: 0.9 }), x, GRIP.y, GRIP.z, 10);
      rubber.rotation.z = Math.PI / 2;
      b.add(rubber);
    }
    this.seat = new THREE.Group();
    this.seat.position.set(0, 0.69, -0.1);
    b.add(this.seat);
  }

  // 🎟️ the booth you pay at: a wooden counter (its console is the game's panel, pinned on top by
  // rodeo.js), an awning, a lamp, and the operator at his controls beside it
  buildBooth() {
    const s = this.scene;
    const g = new THREE.Group();
    g.position.copy(BOOTH_AT);
    g.rotation.y = BOOTH_YAW;
    s.add(g);
    // (boards, with a corner post each side and a kick plank; the awning's posts are the same piece)
    const boards = [slab('planks', 1.3, 1.2, 0.6, 0, 0.6, 0), slab('planks', 1.36, 0.12, 0.66, 0, 0.06, 0)];
    for (const x of [-0.65, 0.65]) boards.push(slab('planks', 0.08, 1.2, 0.08, x, 0.6, 0.3));
    for (const x of [-0.62, 0.62]) boards.push(slab('planks', 0.075, 2.0, 0.075, x, 2.2, -0.25));
    g.add(solid(welded(boards, wear('planks', HALL_K, { color: [1.6, 1.45, 1] }))));
    const dark = wear('wood', HALL_K);
    g.add(solid(new THREE.Mesh(slab('wood', 1.44, 0.06, 0.74, 0, 1.23, 0), dark))); // the counter top
    const front = texFrom(paint(256, 128, (c) => {
      c.fillStyle = '#3a1a08';
      c.fillRect(0, 0, 256, 128);
      c.strokeStyle = '#ffa040';
      c.lineWidth = 6;
      c.strokeRect(8, 8, 240, 112);
      c.textAlign = 'center';
      c.fillStyle = '#ffd27a';
      c.font = '900 34px Georgia, serif';
      c.fillText('RIDES', 128, 54);
      c.font = '700 22px Georgia, serif';
      c.fillStyle = '#ffe9c0';
      c.fillText('pay here · climb on', 128, 92);
    }), this.renderer);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.55), new THREE.MeshStandardMaterial({ map: front, emissive: 0xffffff, emissiveMap: front, emissiveIntensity: 0.25 }));
    sign.position.set(0, 0.62, 0.305);
    g.add(sign);
    // posts and an awning (the ride's name hangs under it: rodeo.js pins it there)
    const stripes = texFrom(paint(128, 16, (c) => {
      for (let i = 0; i < 8; i++) {
        c.fillStyle = i % 2 ? '#fff1d6' : '#c0182a';
        c.fillRect(i * 16, 0, 16, 16);
      }
    }), this.renderer);
    const awning = box(1.6, 0.05, 0.95, new THREE.MeshStandardMaterial({ map: stripes, roughness: 0.8 }), 0, 3.2, 0.1);
    awning.rotation.x = 0.18;
    g.add(awning);
    const lamp = new THREE.PointLight(0xffc070, 4, 4, 1.5);
    lamp.position.set(0, 2.9, 0.35);
    g.add(lamp);

    // the operator: moustache, hat, a hand on the big red lever while you ride
    const op = (this.op = new THREE.Group());
    op.position.copy(OP_AT);
    op.rotation.y = Math.atan2(-OP_AT.x, -OP_AT.z); // facing the bull
    s.add(op);
    this.opMan = buildAvatar({ ...DEFAULT_LOOK, skin: '#c68642', hat: 'cowboy', facial: 'mustache', shirt: '#8b1c2c', pants: '#7a5a3a', shoes: '#8a5a2b', hairColor: '#1c120c' });
    this.opMan.root.scale.setScalar(SCALE);
    this.opMan.root.position.y = 1.53 * SCALE;
    sew(this.opMan, [this.opMan.head]); // (a few draws, not forty: and his head still looks about)
    op.add(this.opMan.root);
    op.add(solid(new THREE.Mesh(slab('wood', 0.32, 0.95, 0.28, 0.05, 0.475, 0.5), dark))); // the control box
    const lever = (this.opLever = new THREE.Group());
    lever.position.set(0.05, 0.95, 0.5);
    lever.add(cyl(0.02, 0.02, 0.4, this.chrome, 0, 0.2, 0, 8));
    lever.add(mesh(new THREE.SphereGeometry(0.06, 12, 8), std(0xff2030, { roughness: 0.3 }), 0, 0.42, 0));
    op.add(lever);
  }

  /** Back in the saddle, hat on (still out of sight: the camera's where your head is). */
  mount() {
    const a = this.me;
    this.seat.add(a.root);
    a.root.position.set(0, 0.12, 0);
    a.root.rotation.set(0, 0, 0);
    a.body.rotation.set(0, 0, 0);
    a.legs.forEach((l, i) => l.rotation.set(-0.35, 0, i ? 0.95 : -0.95)); // astride the cabinet
    if (this.hat) {
      a.head.add(this.hat);
      this.hat.position.set(0, this.me.hat ? 0 : 0.34, 0);
      this.hat.rotation.set(0, 0, 0);
      this.hat.scale.setScalar(1);
    }
    this.seat.rotation.z = 0;
    this.saving = false;
    this.lean = this.warn = this.kick = 0;
    this.pose = 'ride';
    this.gone = false;
  }

  /**
   * You paid: from where your eyes are now (`from`: { pos, quat }, this room's units), round to the
   * mounting block and up into the saddle. The motor starts once you're on.
   */
  start(from) {
    this.mount();
    this.me.root.visible = false;
    this.stage = 0;
    this.riding = false;
    this.climbing = true;
    this.landing = null;
    this.from = from || { pos: this.camera.position.clone(), quat: this.camera.quaternion.clone() };
    this.view = 'climb';
    this.climbK = 0;
    this.tween(1.3, (k) => (this.climbK = k), () => {
      this.view = 'ride';
      this.climbing = false;
      this.riding = true;
      this.me.root.visible = true;
    });
  }

  /**
   * 👯 A friend's on the bull in their own game (others3d.js, twice a second): on this one too, in their
   * clothes, the bull going as hard as theirs, and off into the hay when it throws them. Not while
   * it's you on it.
   */
  watch(game, name, look) {
    if (this.riding || this.climbing || this.view !== 'watch') return;
    const g = game?.g === 'rodeo' ? game : null;
    const gh = this.ghost;
    if (gh) gh.seen = performance.now();
    if (g?.ride && !gh) {
      const a = buildAvatar({ ...DEFAULT_LOOK, ...look, hat: look?.hat || 'cowboy' });
      a.root.scale.setScalar(SCALE);
      this.seat.add(a.root);
      a.root.position.set(0, 0.12, 0);
      a.legs.forEach((l, i) => l.rotation.set(-0.35, 0, i ? 0.95 : -0.95)); // astride
      sew(a); // (a few draws, like you)
      // (shown once their shaders are in, compiled off the frame: no freeze as they climb on)
      a.root.visible = false;
      const gh = (this.ghost = { a, seen: performance.now(), flying: false, ready: false });
      this.ready(a.root).then(() => {
        if (this.ghost !== gh || this.disposed) return;
        gh.ready = true;
        a.root.visible = true;
      });
    }
    if (!this.ghost || this.ghost.flying) return;
    this.stage = g?.stage ?? 0;
    this.lean = g?.lean ?? 0;
    if (!g?.ride || g.off) this.ghostOff(g?.off || 1);
  }

  // whoever was on it goes flying into the hay (or just got off), and is gone a moment later
  ghostOff(dir) {
    const gh = this.ghost;
    gh.flying = true;
    this.lean = 0;
    const a = gh.a;
    letGo(a);
    this.scene.attach(a.root);
    const from = a.root.position.clone();
    const to = new THREE.Vector3(dir * HAY_X, 0.72, 0.6);
    this.tween(0.9, (k) => {
      a.root.position.lerpVectors(from, to, k);
      a.root.position.y += Math.sin(k * Math.PI) * 2.2;
      a.root.rotation.set(-Math.PI / 2 * k, 0, dir * k * Math.PI * 2);
    }, () => this.tween(1.4, () => {}, () => this.ghostGone()));
  }

  ghostGone() {
    const gh = this.ghost;
    if (!gh) return;
    gh.a.root.removeFromParent();
    disposeAvatar(gh.a);
    this.ghost = null;
    this.stage = 0;
  }

  /** A buck lands (big: the one that throws you no matter what). */
  buck(dir, big = false) {
    this.kick = 1;
    this.kickDir = dir;
    if (!calm()) this.shake = big ? 0.5 : 0.12;
  }

  // where you end up standing: eyes at `pos`, looking at the bull
  standAt(x, z) {
    const pos = new THREE.Vector3(x, EYE, z);
    return { pos, quat: lookQuat(pos, BULL_AT) };
  }

  /** Thrown: a cartwheel off the side into the hay, a moment on your back, then up on your feet. */
  throwOff(dir) {
    this.riding = false;
    this.pose = 'fly';
    this.view = 'fly';
    this.flyPitch = 0;
    this.landing = this.standAt(dir * (HAY_X - 0.4), 2.05);
    const a = this.me;
    this.scene.attach(a.root);
    const from = a.root.position.clone();
    const r0 = a.root.rotation.clone();
    const to = new THREE.Vector3(dir * HAY_X, 0.72, 0.6);
    const roll = calm() ? 0 : -dir * Math.PI * 2; // (with less motion: you just fall backwards)
    this.tween(0.9, (k) => {
      a.root.position.lerpVectors(from, to, k);
      a.root.position.y += Math.sin(k * Math.PI) * 2.2;
      a.root.rotation.set(lerp(r0.x, -Math.PI / 2, k), lerp(r0.y, 0, k), lerp(r0.z, roll, k)); // a full cartwheel, landing on your back
    }, () => {
      this.pose = 'flop';
      if (!calm()) this.shake = 0.25; // flump
      // a moment to see the rafters, then up you get
      this.tween(0.85, () => {}, () => this.moveTo(this.landing, 0.8, 0.15));
    });
    if (!this.hat) return;
    this.scene.attach(this.hat);
    const h0 = this.hat.position.clone();
    const h1 = new THREE.Vector3(dir * (HAY_X + 0.4), 0.05, 2.1); // in front of the hay, in plain view
    this.tween(1.5, (k) => {
      this.hat.position.lerpVectors(h0, h1, k);
      this.hat.position.y += Math.sin(k * Math.PI) * 3.4;
      this.hat.rotation.set(k * 9, k * 4, k * 6);
    }, () => this.hat.rotation.set(0, 0, 0.25));
  }

  /** Cashed out: a hop off the side, onto your feet in the sawdust. */
  jumpOff() {
    this.riding = false;
    const side = this.lean < -0.15 ? -1 : 1;
    this.landing = this.standAt(side * 2.1, 2.0);
    this.pose = 'proud';
    this.moveTo(this.landing, 0.6, 0.7);
  }

  // the camera, from where it is now to `to` (a hop, or getting up out of the hay), and then you're
  // standing there
  moveTo(to, dur, hop) {
    this.me.root.visible = false;
    const p0 = this.camera.position.clone();
    const r0 = this.camera.quaternion.clone();
    this.view = 'move';
    this.tween(dur, (k) => {
      const e = ease(k);
      this.camera.position.lerpVectors(p0, to.pos, e);
      this.camera.position.y += Math.sin(k * Math.PI) * hop;
      this.camera.quaternion.slerpQuaternions(r0, to.quat, e);
    }, () => {
      this.view = 'stand';
      this.standMe();
    });
  }

  // your body, on its feet where you landed (look down: there you are)
  standMe() {
    const a = this.me;
    const L = this.landing;
    this.scene.attach(a.root);
    v1.set(0, 0, -1).applyQuaternion(L.quat).setY(0).normalize();
    a.root.position.set(L.pos.x - v1.x * 0.18, 1.53 * SCALE, L.pos.z - v1.z * 0.18);
    a.root.rotation.set(0, Math.atan2(v1.x, v1.z), 0);
    a.body.rotation.set(0, 0, 0);
    a.legs.forEach((l) => l.rotation.set(0, 0, 0));
    a.root.visible = true;
    if (this.pose !== 'proud') this.pose = 'stand';
  }

  /** The ride's over and you're walking again (rodeo.js has put your feet where you landed). */
  release() {
    this.gone = true;
    this.riding = false;
  }

  // ---------- 🃏 your power-ups on the bull ----------
  /** 🩳 Superglue pants: a shiny puddle on the saddle, and strings of it pulling at you as you lean. */
  setGlue(rank) {
    if (!rank === !this.goo?.visible) return;
    if (!this.goo) {
      const g = (this.goo = new THREE.Group());
      const glue = std(0xd8ffe4, { roughness: 0.06, emissive: 0x1c4a30 });
      const blobs = [[0, 0.1, 0.3], [-0.26, 0.13, 0.17], [0.27, 0.09, 0.19], [-0.1, 0.24, 0.12], [0.13, 0.23, 0.14], [0.38, 0.2, 0.09], [-0.39, 0.02, 0.1]];
      g.add(new THREE.Mesh(mergeGeometries(blobs.map(([x, z, r]) => new THREE.SphereGeometry(r, 18, 10).scale(1, 0.16, 0.8).translate(x, 0.69, z - 0.05))), glue));
      const string = new THREE.CylinderGeometry(1, 1, 1, 8, 4);
      const p = string.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const thin = 0.35 + 0.65 * (2 * p.getY(i)) ** 2; // (thick at both ends, thin in the middle)
        p.setXYZ(i, p.getX(i) * thin, p.getY(i), p.getZ(i) * thin);
      }
      this.strings = [[-0.34, 0.1], [-0.2, 0.2], [0.2, 0.2], [0.34, 0.1]].map(([x, z]) => {
        const m = new THREE.Mesh(string, glue);
        m.userData.at = new THREE.Vector3(x, 0.69, z);
        g.add(m);
        return m;
      });
      this.bull.add(g);
    }
    this.goo.visible = !!rank;
  }
  stretchGlue() {
    this.seat.updateMatrix();
    for (const m of this.strings) {
      // (from the saddle to the same spot on your trousers, wherever they've gone)
      const from = m.userData.at;
      const to = v1.copy(from).sub(this.seat.position).setY(0.16).applyMatrix4(this.seat.matrix);
      const len = to.distanceTo(from);
      m.position.lerpVectors(from, to, 0.5);
      m.quaternion.setFromUnitVectors(UP, v2.subVectors(to, from).normalize());
      const r = 0.03 * Math.min(1, 0.2 / Math.max(0.1, len));
      m.scale.set(r, len, r);
    }
  }
  /** 🐂 Bull Whisperer: over the side you go… and you've still got hold of the handlebar. Haul. */
  regrip(dir) {
    this.saving = true;
    this.saveDir = dir;
    this.saveK = 0;
    this.warn = 0;
    if (!calm()) this.shake = 0.35;
    this.tween(1.5, (k) => (this.saveK = k), () => {
      this.saving = false;
      this.saveK = 0;
    });
  }

  /** 📣 BUCK MODE, 8 SECONDS!: up on the dashboard in front of you for a moment (rodeo.js banner) */
  flash(text, cls = '') {
    const t = plainText(text);
    this.flashing = t ? { text: t, cls, until: performance.now() + 1500 } : null;
  }

  // the dashboard on the bull's head: drawn again only when what it says has changed
  drawDash() {
    const r = this.readout || { m: 1, cash: 0, text: '' };
    const needle = Math.round(clamp(this.lean, -1, 1) * 40);
    const fl = this.flashing && performance.now() < this.flashing.until ? this.flashing : null;
    const k = `${r.m.toFixed(2)}|${needle}|${this.warn}|${r.cash}|${r.text}|${this.climbing}|${fl?.text ?? ''}`;
    if (k === this.dashKey) return;
    this.dashKey = k;
    const g = this.dashCanvas.getContext('2d');
    const W = 512;
    g.fillStyle = '#120806';
    g.fillRect(0, 0, W, 256);
    g.strokeStyle = this.stage >= 2 && this.riding ? '#ff2d9a' : '#ffa040';
    g.lineWidth = 8;
    g.strokeRect(6, 6, W - 12, 244);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = '#fff4d6';
    g.font = '900 92px Georgia, serif';
    g.fillText(`×${r.m.toFixed(2)}`, W / 2, 74);
    // the lean gauge: green in the middle, red at the ends, and the side the next buck comes from
    const x0 = 40;
    const x1 = W - 40;
    const grad = g.createLinearGradient(x0, 0, x1, 0);
    [['#c0182a', 0], ['#e8a33a', 0.2], ['#2e8b3e', 0.4], ['#2e8b3e', 0.6], ['#e8a33a', 0.8], ['#c0182a', 1]].forEach(([c, s]) => grad.addColorStop(s, c));
    g.fillStyle = grad;
    g.fillRect(x0, 138, x1 - x0, 26);
    if (this.warn) {
      g.fillStyle = 'rgba(255, 60, 60, 0.6)';
      g.fillRect(this.warn > 0 ? x1 - 120 : x0, 130, 120, 42);
    }
    const nx = W / 2 + (needle / 40) * ((x1 - x0) / 2);
    g.fillStyle = '#fff';
    g.fillRect(nx - 6, 124, 12, 54);
    g.font = '800 40px system-ui, sans-serif';
    g.fillStyle = this.warn ? '#ff8a8a' : fl ? FLASH[fl.cls] || FLASH[''] : '#ffd27a';
    // a buck to the right means lean left, and vice versa (that comes first: it's what keeps you on)
    const say = this.climbing ? 'Climbing on…' : this.saving ? fl?.text || 'HANG ON!' : this.warn > 0 ? '◀ LEAN LEFT' : this.warn < 0 ? 'LEAN RIGHT ▶' : fl?.text || r.text || `SPACE · JUMP OFF $${r.cash.toLocaleString('en-US')}`;
    g.fillText(say, W / 2, 212, W - 40);
    this.dashTex.needsUpdate = true;
  }

  // your eyes: over the front of your chest, wherever the ride's thrown it (a real person's head nods
  // about on its own, body3d.js: yours is where the rest of you is, or you'd be seasick)
  eyes3(v) {
    const a = this.me;
    return a.person ? a.body.localToWorld(v.set(0, 2, 0.3)) : a.head.localToWorld(v.set(0, 0.05, 0.3));
  }
  // where your eyes are on the bull, this frame
  rideEye(pos, quat) {
    this.bull.updateMatrixWorld(true);
    this.eyes3(pos);
    this.seat.getWorldQuaternion(quat);
    // your neck keeps your head a little more level than your body (more so with less motion)
    quat.multiply(q2.setFromAxisAngle(Z, -this.seat.rotation.z * (calm() ? 0.8 : 0.4)));
    return quat.multiply(TURN).multiply(q2.setFromAxisAngle(X, PITCH));
  }

  update(dt, t) {
    this.onTick?.(dt);
    // the bull: a gentle canter, a lurch with every buck, spinning round in SPIN CYCLE
    const b = this.bull;
    const gh = this.ghost;
    if (gh && !gh.flying) {
      if (this.riding || this.climbing || performance.now() - gh.seen > 2500) this.ghostGone(); // (you got on, or they left)
      else if (Math.random() < dt * (0.6 + this.stage * 0.5)) (this.kick = 1), (this.kickDir = Math.random() < 0.5 ? -1 : 1); // their bucks: not the same ones, but as many
    }
    const on = this.riding || (this.ghost && !this.ghost.flying) ? 1 : 0;
    const pace = 5 + this.stage * 1.5;
    this.kick = Math.max(0, this.kick - dt * 2.8);
    const k = Math.sin(this.kick * Math.PI);
    b.rotation.x = on * Math.sin(t * pace) * 0.05 - k * 0.32;
    b.rotation.z = -this.kickDir * k * 0.22;
    if (on && this.stage >= 1) {
      if (calm()) this.spin = lerp(this.spin, Math.sin(t * 1.3) * 0.5, 1 - Math.exp(-dt * 4)); // just a sway
      else {
        // round and round, now and then the other way
        const want = (this.stage >= 2 ? 1.5 : 0.9) * (Math.sin(t * 0.45) > -0.35 ? 1 : -1);
        this.spinV = lerp(this.spinV, want, 1 - Math.exp(-dt * 1.5));
        this.spin += this.spinV * dt;
      }
    } else {
      this.spinV = 0;
      this.spin = Math.atan2(Math.sin(this.spin), Math.cos(this.spin)); // the short way home
      this.spin = lerp(this.spin, 0, 1 - Math.exp(-dt * 2));
    }
    b.rotation.y = this.spin;
    b.position.y = PIVOT_Y + on * Math.abs(Math.sin(t * pace)) * 0.04 + k * 0.14;
    // the tell: it looks the way it's about to throw you, eyes blazing
    this.head.rotation.y = lerp(this.head.rotation.y, this.warn * 0.4, 1 - Math.exp(-dt * 10));
    this.eyes.emissive.setHex(this.saving ? 0x30ff90 : this.warn ? 0xff2a2a : 0x801010); // (green: you two understand each other)
    this.lever.rotation.x = -0.5 + on * Math.sin(t * pace * 1.3) * 0.3;
    this.drawDash();

    // 👯 a friend on it (watch): hunched over the handlebar like you'd be
    if (this.ghost && !this.ghost.flying) {
      const g = this.ghost.a;
      g.body.rotation.set(0.08 + k * 0.12, 0, 0);
      hold(g, k, this.seat);
    }
    // you
    const a = this.me;
    if (this.pose !== 'ride') letGo(a);
    if (this.goo) for (const m of this.strings) m.visible = this.pose === 'ride' && a.root.visible;
    if (this.pose === 'ride') {
      // (hanging off its side by the handlebar, and back up: regrip)
      const s = this.saving ? this.saveK : 0;
      const hang = s ? (s < 0.35 ? ease(s / 0.35) : 1 - ease((s - 0.35) / 0.65)) : 0;
      this.seat.rotation.z = lerp(this.seat.rotation.z, -(s ? this.saveDir * hang * (calm() ? 0.7 : 1.25) : this.lean * 0.7), 1 - Math.exp(-dt * 14));
      if (this.goo?.visible) this.stretchGlue();
      a.body.position.y = 0;
      a.body.rotation.set(0.08 + k * 0.12, 0, 0); // hunched over the handlebar
      // both hands on the handlebar, white knuckles, jolted by every buck
      hold(a, k, this.seat);
    } else if (this.pose === 'flop') {
      animateAvatar(a, t);
      a.armL.g.rotation.set(0, 0, -1.3); // starfished in the hay
      a.armR.g.rotation.set(0, 0, 1.3);
      a.legs.forEach((l, i) => l.rotation.set(0, 0, i ? 0.4 : -0.4));
    } else if (this.pose === 'proud' && this.view === 'stand') animateAvatar(a, t, { emote: 'flex' });
    else if (this.pose === 'stand') animateAvatar(a, t);
    // once you're walking again your own body (the casino's) is you: this one bows out as you do
    if (this.gone && this.view === 'stand') a.root.visible = this.wing ? this.wing.seat > 0.02 : false;

    // the operator: an eye on you, a hand on the lever while you ride
    const op = this.opMan;
    animateAvatar(op, t + 3);
    if (this.riding || this.climbing) {
      op.armR.g.rotation.set(-0.85, 0, 0.1);
      this.opLever.rotation.x = lerp(this.opLever.rotation.x, 0.6 + this.stage * 0.25, 1 - Math.exp(-dt * 5));
    } else this.opLever.rotation.x = lerp(this.opLever.rotation.x, -0.3, 1 - Math.exp(-dt * 5));

    // the lights (DISCO flashes on the beat, unless you asked for less motion)
    const disco = on && this.stage >= 2;
    this.ball.position.y = lerp(this.ball.position.y, disco ? 4.6 : 8, 1 - Math.exp(-dt * 2));
    this.ball.rotation.y += dt * (disco ? 1.5 : 0.2);
    this.party.forEach((l, i) => {
      if (disco) {
        l.color.setHSL((t * (calm() ? 0.04 : 0.4) + i / 3) % 1, 1, 0.55);
        l.intensity = calm() ? 14 : Math.sin(t * 8 + i * 2) > 0 ? 18 : 6;
      } else {
        l.color.setHex(on && this.stage >= 1 ? LIGHTS[1 + (i % 2)] : LIGHTS[0]);
        l.intensity = 10;
      }
    });

    // 🎥 your eyes
    const cam = this.camera;
    if (this.view === 'watch') {
      // at the booth: the game's resting view, and where the booth's console is laid out from
      cam.position.copy(BOOTH_EYE);
      lookQuat(BOOTH_EYE, BULL_AT, cam.quaternion);
    } else if (this.view === 'ride') this.rideEye(cam.position, cam.quaternion);
    else if (this.view === 'climb') {
      // round to the mounting block, up the steps, a leg over
      const e = ease(this.climbK);
      const P2 = this.rideEye(v1, q1);
      const f = this.from.pos;
      const mid = BLOCK;
      cam.position.set(0, 0, 0).addScaledVector(f, (1 - e) ** 2).addScaledVector(mid, 2 * (1 - e) * e).addScaledVector(P2, e * e);
      cam.quaternion.slerpQuaternions(this.from.quat, q1, e);
    } else if (this.view === 'fly') {
      // thrown: you see what your head sees, cartwheel and all
      a.root.updateMatrixWorld(true);
      this.eyes3(cam.position);
      this.flyPitch = lerp(this.flyPitch, this.pose === 'flop' ? -0.55 : 0, 1 - Math.exp(-dt * 3)); // chin up: where's the bull?
      a.root.getWorldQuaternion(cam.quaternion).multiply(TURN).multiply(q2.setFromAxisAngle(X, this.flyPitch));
    } else if (this.view === 'stand' && this.landing) {
      cam.position.copy(this.landing.pos);
      cam.quaternion.copy(this.landing.quat);
    }
    // ('move': a tween has the camera)
  }
}

/**
 * Both hands on the handlebar, jolted by a buck (k). A real person's hands go right round the rubber
 * grips, wherever the bucking and leaning's left the rest of them (the bar's the bull's, they're the
 * saddle's); the chunky ones just stick their arms out at it.
 */
function hold(a, k, seat) {
  a.armL.g.rotation.set(-1.3 - k * 0.2, 0, 0.42);
  a.armR.g.rotation.set(-1.3 - k * 0.2, 0, -0.42);
  a.armL.grip = a.armR.grip = true;
  if (!a.person) return;
  for (const [arm, x] of [[a.armL, -GRIP.x], [a.armR, GRIP.x]]) {
    seat.updateMatrix();
    a.root.updateMatrix();
    v2.set(x, GRIP.y, GRIP.z).applyMatrix4(m1.copy(seat.matrix).multiply(a.root.matrix).invert());
    v2.y += 0.03; // (they're fat grips)
    v2.toArray((arm.at ||= []));
    arm.point = [0, -0.35, 0.94]; // knuckles over the top, fingers round the front
    arm.palm = [0, -0.94, -0.35];
    arm.elbow = [0.9, -0.55, -0.4];
  }
}
/** …and off it again. */
function letGo(a) {
  for (const arm of [a.armL, a.armR]) {
    arm.grip = false;
    if (arm.at) arm.at = arm.point = arm.palm = arm.elbow = null;
  }
}

const BLOCK = new THREE.Vector3(-1.45, EYE + 0.75, 0.95); // your eyes on the top step
const FLASH = { '': '#fff4d6', win: '#ffdf7a', lose: '#ff8a9a' }; // the dashboard's news, by how it went
