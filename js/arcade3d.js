// 🕹️ The arcade, in 3D: a neon room off the hall's west wall, past the slots,
// with two cabinets side by side against its far wall. Walk up to one, step up to it (click it,
// or F) and play it with your own eyes and the crosshair.
//   👊 SPOT ME, BRO: a whack-a-mole cabinet. Nine tiny slot machines in three tiers on its top,
//      Daves popping out of the backs of them, and a foam mallet that does the bonking.
//   🗼 STACK THE HOUSE: a tall glass case. A chip rides a rail back and forth over the tower; drop
//      it, and the tower grows up towards the roof of the case (and your eyes follow it up).
// Only the room and what moves in it: the rules are arcade.js's, the maths arcade-math.js's.
// It's a Stage3D built into the casino (world.js), in hall units: its eyes are your eyes (s = 1).
// Everything that will ever be drawn here is made when the room's built and stays in the scene
// (hidden by size or by being tucked away, never by `visible`: what cull() leaves out of a picture
// is put back the moment it's drawn), so the casino compiles all of its shaders before it's first
// drawn, and nothing compiles on the frame you bonk a Dave.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Stage3D } from './kitchen3d.js';
import { Kit, materialSet } from './decor3d.js';
import { bumpy } from './roomkit.js';
import { blockText, neonLines, neonText, strokes } from './letters3d.js';
import { bust, reachingArm, warmBusts } from './busts3d.js';
import { EYE_H, world } from './world.js';
import { PRIZES, BONK, STACK } from './arcade-math.js';
import { ARCADE } from './floorplan.js';

/** The room's floor, its units (x across, the far wall at z0, the archway at z1 in the middle of
 *  the near wall): floorplan.js ARCADE, off the hall's west wall. Its units are the hall's. */
export const ARCADE_BOX = ARCADE.box;
/** The way in (room units, main.js walkIn): five steps in past the archway, both cabinets ahead of
 *  you (not up between them, nose in Stack the House's frame). */
export const ARCADE_WALK_IN = [[0, ARCADE_BOX[3] - 5]];
// where the two cabinets stand across the room (a little apart: two machines, not one big one), and
// how you see each one when you're at it
const CAB = { bonk: -5.6, stack: 5.6 };
const VIEW = { bonk: { z: -19.5, pitch: -0.47 }, stack: { z: -18.5, pitch: -0.2 } };
// (and where the crosshair finds each one, to step up to it: world.js seatPick)
const SPOTS = { bonk: new THREE.Vector3(CAB.bonk, 9.5, -27.5), stack: new THREE.Vector3(CAB.stack, 12, -28.5) };
const BACK = -32.2; // the cabinets' backs, just off the far wall's skirting
// the little things on the cabinets are drawn only within NEAR of the middle of them (room units)
const MID_Z = -27;
const NEAR = 30;
const PINK = 0xff3d9a;
const GREEN = 0x3dff8a;
const EMOJI = '"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';

// 👊 nine tiny machines in three tiers (the back ones higher, so you can see over the front ones)
const COLS = [-2.1, 0, 2.1];
const ROWS = [
  { z: -25.15, y: 8.4 }, // front (1 2 3 on a keypad)
  { z: -27.0, y: 9.2 },
  { z: -29.6, y: 10.0 }, // back (7 8 9)
];
const MACHINE_H = 1.6;
const HEAD = 1.35; // (a face, chin to fringe)
// who's in them: real heads, in miniature (busts3d.js)
const FACES = ['dave', 'gold', 'grandma', 'date'];
const LOOKS = {
  dave: ['dave'],
  gold: ['dave', { gilt: true }],
  grandma: [{ skin: '#f1c27d', hair: 'bun', hairColor: '#d9d9d9', face: 'grin', top: 'bathrobe', shirt: '#b8a0d8', glasses: 'monocle', build: 'slim' }],
  // (till we know who: date())
  date: [{ skin: '#e0ac69', hair: 'long', hairColor: '#7a1424', face: 'grin', top: 'sequin', build: 'slim' }],
};

// 🗼 the chips, the case and the tower (hall units: a jumbo chip, about 17 cm across)
const CHIP_D = 1.5;
const CHIP_H = 0.26;
const RANGE = STACK.range; // how far the chip rides either side, in chip widths
const CASE = { floor: 10.4, top: 25.6, z0: -31.9, z1: -26.7, half: 3.3 };
const TOWER_Z = -29.3;
const PIVOT_Y = 10.7; // the top of the pedestal: the base chip sits on it
const MAX_CHIPS = 64; // instance 0 is the chip on the rail; 1.. the tower
const CHIP_COLORS = ['#1f9e4a', '#d21f2a', '#26262e', '#6a2bb8', '#e08a12', '#2b6fd6'];
const BETS = [10, 25, 100, 500];

const ease = (t) => 1 - (1 - t) ** 3;
const clamp = THREE.MathUtils.clamp;

// ---------- canvases ----------
// (painted by the CPU, every one: a graphics-card canvas has the card build shaders of its own for
// the neon glows and gradients the first time, and sending its picture up as a texture meant
// fetching it back first: a hitch, the first time you walk in. getContext's first ask decides, so
// it's asked here)
function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  c.getContext('2d', { willReadFrequently: true });
  return c;
}
function tex(c) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
// words that fit: wrapped onto lines no wider than w (at most `max` of them; past that, the last
// one ends in "…" and the list says it's .cut)
function wrap(g, text, w, max = 2) {
  const out = [];
  let cur = '';
  for (const word of String(text).split(/\s+/)) {
    const next = cur ? cur + ' ' + word : word;
    if (cur && g.measureText(next).width > w) {
      out.push(cur);
      cur = word;
    } else cur = next;
  }
  if (cur) out.push(cur);
  if (out.length <= max) return out;
  const kept = out.slice(0, max);
  let last = kept[max - 1];
  while (last.includes(' ') && g.measureText(last + '…').width > w) last = last.slice(0, last.lastIndexOf(' '));
  kept[max - 1] = last + '…';
  kept.cut = true;
  return kept;
}
// ...and the same, a size smaller at a time till it all fits (never below `min` px). font(size) is
// the canvas font at that size; the context's left set to the size it settled on
function fit(g, text, w, max, size, font, min = Math.round(size * 0.7)) {
  for (;;) {
    g.font = font(size);
    const lines = wrap(g, text, w, max);
    if (!lines.cut || size <= min) return { lines, size };
    size--;
  }
}
function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}
// 💡 a marquee: fat painted letters with a glass tube bent along the middle of each, and more of it round
// the edge. Real ones, and sized to fit: `w` is all the room there is, whatever it says.
function marquee(kit, lines, x, y, z, w, h, color, rim) {
  const each = (h - 0.7) / lines.length;
  lines.forEach((text, i) => {
    const size = Math.min(each * 0.74, (w - 0.9) / strokes(text, 1, 0.34).width);
    const at = y + ((lines.length - 1) / 2 - i) * each;
    kit.add('lamp', blockText(text, { size, weight: 0.23, depth: 0.22, gap: 0.34 }).translate(x, at, z + 0.12), color);
    kit.add('lamp', neonText(text, { size, r: 0.055 * size, gap: 0.34 }).translate(x, at, z + 0.27), 0xfff4fa);
  });
  const [a, b, r] = [w / 2 - 0.14, h / 2 - 0.14, 0.35];
  const edge = [];
  for (const [sx, sy, from] of [[1, 1, 0], [-1, 1, 90], [-1, -1, 180], [1, -1, 270]])
    for (let k = 0; k <= 5; k++) {
      const t = ((from + k * 18) * Math.PI) / 180;
      edge.push([sx * (a - r) + Math.cos(t) * r, sy * (b - r) + Math.sin(t) * r]);
    }
  edge.push(edge[0]);
  kit.add('lamp', neonLines([edge], 0.055).translate(x, y, z + 0.1), rim);
}
// …and more tube, bent into anything, flat against a cabinet's side (at x, facing sx: ±1)
const sideArt = (kit, lines, x, sx, y, z, color) => kit.add('lamp', neonLines(lines, 0.05).rotateY((sx * Math.PI) / 2).translate(x + sx * 0.06, y, z), color);
// a cabinet's front, where the money goes: a coin door with its lock and two lit slots
function coinDoor(kit, x, y, z) {
  kit.box('gold', 2.5, 2.9, 0.1, x, y, z + 0.05);
  kit.box('lacquer', 2.26, 2.66, 0.12, x, y, z + 0.09);
  for (const s of [-1, 1]) {
    kit.box('gold', 0.72, 0.95, 0.1, x + s * 0.5, y + 0.6, z + 0.17);
    kit.box('lamp', 0.44, 0.6, 0.06, x + s * 0.5, y + 0.6, z + 0.21, 0xff3a2a);
    kit.box('lacquer', 0.05, 0.4, 0.04, x + s * 0.5, y + 0.6, z + 0.24);
  }
  kit.box('lacquer', 1.5, 0.75, 0.16, x, y - 0.7, z + 0.13);
  kit.box('gold', 1.6, 0.08, 0.2, x, y - 0.3, z + 0.17);
  kit.add('gold', new THREE.CylinderGeometry(0.14, 0.14, 0.14, 14).rotateX(Math.PI / 2).translate(x, y + 0.02, z + 0.2));
}
// 🌌 the carpet: black, with the neon squiggles every arcade has had since 1991 (they glow)
function carpetCanvas() {
  const c = canvas(256, 256);
  const g = c.getContext('2d');
  g.fillStyle = '#000';
  g.fillRect(0, 0, 256, 256);
  let s = 11;
  const r = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  const cols = ['#19e8ff', '#ff2bd6', '#ffe030', '#7dff3a'];
  g.lineCap = 'round';
  for (let i = 0; i < 34; i++) {
    g.strokeStyle = cols[i % cols.length];
    g.lineWidth = 2 + r() * 3;
    const x = r() * 256;
    const y = r() * 256;
    g.beginPath();
    if (i % 3 === 0) g.arc(x, y, 6 + r() * 10, 0, Math.PI * (1 + r()));
    else if (i % 3 === 1) {
      g.moveTo(x, y);
      for (let k = 1; k < 4; k++) g.lineTo(x + k * 9, y + (k % 2 ? -8 : 8));
    } else {
      g.moveTo(x, y);
      g.lineTo(x + 12, y - 4);
      g.lineTo(x + 4, y + 10);
      g.closePath();
    }
    g.stroke();
  }
  return c;
}
// the chip's white spots and rings (an emissive map: they shine white whatever colour the chip is).
// Its top half wraps round the edge, its bottom half is the face (see chipGeometry)
function chipSpots() {
  const c = canvas(256, 256);
  const g = c.getContext('2d');
  g.fillStyle = '#000';
  g.fillRect(0, 0, 256, 256);
  g.fillStyle = '#fff';
  for (let i = 0; i < 8; i++) g.fillRect(i * 32 + 8, 0, 14, 128); // the edge spots
  g.save();
  g.translate(128, 192);
  g.scale(1, 0.5); // (the face's UVs squash it into the bottom half)
  for (let i = 0; i < 8; i++) {
    g.rotate(Math.PI / 4);
    g.fillRect(-8, -126, 16, 26);
  }
  g.strokeStyle = 'rgba(255,255,255,0.55)';
  g.lineWidth = 5;
  g.beginPath();
  g.arc(0, 0, 70, 0, Math.PI * 2);
  g.stroke();
  g.restore();
  return c;
}
function chipGeometry() {
  const r = CHIP_D / 2;
  const side = new THREE.CylinderGeometry(r, r, CHIP_H, 32, 1, true);
  const uv = side.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setY(i, 0.5 + uv.getY(i) * 0.5);
  const faces = [-1, 1].map((s) => {
    const f = new THREE.CircleGeometry(r, 32).rotateX((-s * Math.PI) / 2).translate(0, (s * CHIP_H) / 2, 0);
    const u = f.attributes.uv;
    for (let i = 0; i < u.count; i++) u.setY(i, u.getY(i) * 0.5);
    return f;
  });
  const geo = mergeGeometries([side, ...faces]);
  [side, ...faces].forEach((g) => g.dispose());
  return geo;
}

/** Everybody in the machines (and the arm in the case) made up ahead of time, one a quiet moment. */
export const warmHeads = () => warmBusts([...FACES.map((k) => LOOKS[k]), 'arm']);

/**
 * The arcade room. arcade.js plays the games and tells it what to show; it says what you clicked.
 * @param container a (detached) element: the room's DOM, for immerse() (it has no consoles)
 */
export class ArcadeRoom extends Stage3D {
  constructor(container) {
    super(container, 58);
    this.calm = () => document.body.classList.contains('reduce-motion');
    this.at = 'bonk'; // the cabinet you're at, or looking at
    this.mats = materialSet();
    this.ray = new THREE.Raycaster();
    this.time = 0;
    this.pitch = VIEW.stack.pitch; // the stack's view follows the tower up
    this.hovered = null;
    this.pics = []; // the pictures that never change: one canvas, one draw (see pictures())
    const kit = new Kit();
    this.room(kit);
    this.bonkCabinet(kit);
    this.stackCabinet(kit);
    kit.build(this.scene, this.mats);
    this.scene.add(pictures(this.pics));
    this.pics = null;
    // From out in the hall the little things (the buttons, the mallet, the rail, the chips, the
    // faint glass of the case) aren't worth a draw each, and whatever's out of sight anyway (a face
    // down its machine, an empty bubble, the 🤚 in the cabinet) never is. Left out just for the one
    // picture, then put back
    this.detail = [this.mallet, ...this.buttons, this.chips, this.rail, this.carriage, this.readoutM, this.glass];
    this.culled = [];
    this.scene.onBeforeRender = (r, s, cam) => this.cull(cam);
    this.scene.onAfterRender = () => this.uncull();
    this.use('bonk');
  }

  // what's left out of this picture (cam: the eyes it's drawn through, room units)
  cull(cam) {
    this.uncull();
    // (a look round, for its shaders: world.js has everything showing and nothing culled. Leave it)
    if (!this.floor.frustumCulled) return;
    const off = (o) => {
      if (!o.visible) return;
      o.visible = false;
      this.culled.push(o);
    };
    _c.setFromMatrixPosition(cam.matrixWorld);
    if (Math.hypot(_c.x, _c.z - MID_Z) > NEAR) this.detail.forEach(off);
    for (const h of this.holes) {
      if (h.k === 0 && h.want === 0) off(h.head);
      if (h.blank) off(h.bubble);
    }
    if (this.boomT >= 1) off(this.boom);
    if (this.hand.position.equals(this.handHome)) off(this.hand);
  }
  uncull() {
    for (const o of this.culled) o.visible = true;
    this.culled.length = 0;
  }

  /** Where you stand in front of a cabinet (and where the crosshair finds it), room units. */
  spot(which) {
    return SPOTS[which].clone();
  }
  /** What you can't walk through (room units, for immerse()). */
  get colliders() {
    return [{ rect: [CAB.bonk - 3.6, BACK, CAB.stack + 3.6, -24] }];
  }
  /** The cabinet you're looking at from wherever you are in the room (the casino's eyes). */
  facing() {
    const W = world();
    const w = this.wing;
    if (!W || !w) return this.at;
    const p = _v.copy(W.camera.position).applyMatrix4(w.Minv);
    W.camera.getWorldDirection(_d).transformDirection(w.Minv);
    // where your look crosses the cabinets' fronts; looking away from them, the half you're in
    if (_d.z > -0.08) return p.x < 0 ? 'bonk' : 'stack';
    const x = p.x + (_d.x * (-26 - p.z)) / _d.z;
    return x < 0 ? 'bonk' : 'stack';
  }
  /** Be at (or face) this cabinet: its game view is your eyes there. */
  use(which) {
    this.at = which;
  }

  // ---------- the room itself (the walls, floor and ceiling are the hall's: hall3d.js; the carpet's ours) ----------
  room(kit) {
    const [x0, z0, x1, z1] = ARCADE_BOX;
    const carpet = tex(carpetCanvas());
    carpet.wrapS = carpet.wrapT = THREE.RepeatWrapping;
    carpet.repeat.set((x1 - x0) / 9, (z1 - z0) / 9);
    this.floor = new THREE.Mesh(
      new THREE.PlaneGeometry(x1 - x0 - 2, z1 - z0 - 1).rotateX(-Math.PI / 2).translate(0, 0.08, (z0 + z1) / 2 - 0.5), // (over the hall's carpet and the glows painted on it)
      // (the hall's carpet's own pile under the neon)
      bumpy(new THREE.MeshStandardMaterial({ color: 0x1a1420, roughness: 0.95, emissive: 0xffffff, emissiveMap: carpet, emissiveIntensity: 0.55 }), 'carpet', [(x1 - x0) / 24, (z1 - z0) / 24], 0.7)
    );
    this.scene.add(this.floor);
    // the one bit of wall art: the house's view on skill games, by the way in
    const c = canvas(256, 320);
    const g = c.getContext('2d');
    g.fillStyle = '#12081c';
    g.fillRect(0, 0, 256, 320);
    g.strokeStyle = '#8cff3a';
    g.lineWidth = 6;
    g.strokeRect(8, 8, 240, 304);
    g.textAlign = 'center';
    g.fillStyle = '#fff';
    g.font = `64px ${EMOJI}`;
    g.fillText('🕹️', 128, 86);
    g.font = '700 26px Georgia, serif';
    ['Skill games!', 'The house still', 'has an edge.', "It's called", '"you".'].forEach((t, i) => g.fillText(t, 128, 150 + i * 32));
    this.pics.push([c, [new THREE.PlaneGeometry(4.4, 5.5).rotateY(Math.PI / 2).translate(x0 + 1.42, 14, z1 - 4.5)]]);
    // (framed: a gold moulding, and a board behind it)
    kit.box('lacquer', 0.3, 5.7, 4.6, x0 + 1.25, 14, z1 - 4.5);
    for (const s of [-1, 1]) {
      kit.box('gold', 0.5, 0.32, 5.0, x0 + 1.32, 14 + s * 2.85, z1 - 4.5);
      kit.box('gold', 0.5, 5.4, 0.32, x0 + 1.32, 14, z1 - 4.5 + s * 2.34);
    }
    // light: a dim violet wash, and each cabinet's own glow
    this.scene.add(new THREE.HemisphereLight(0x9a86ff, 0x1a0a20, 1.1));
    const pink = new THREE.PointLight(PINK, 420, 0, 2);
    pink.position.set(CAB.bonk, 19, -20);
    const green = new THREE.PointLight(GREEN, 300, 0, 2);
    green.position.set(CAB.stack, 21, -20);
    this.scene.add(pink, green);
  }

  // ---------- 👊 SPOT ME, BRO ----------
  bonkCabinet(kit) {
    const cx = CAB.bonk;
    // the body, the padded rail you lean on, neon down its corners
    kit.box('lacquer', 7, 8.4, 8, cx, 4.2, BACK + 4);
    kit.box('leather', 7.2, 0.7, 0.9, cx, 8.55, -24.25);
    for (const sx of [-1, 1]) kit.box('lamp', 0.18, 8.2, 0.18, cx + sx * 3.5, 4.1, -24.15, PINK);
    kit.box('lamp', 7.1, 0.16, 0.16, cx, 0.3, -24.15, PINK);
    // the tiers the machines stand on, a strip of light along each edge
    kit.box('lacquer', 6.8, 0.8, 2.6, cx, 8.8, -27.5);
    kit.box('lacquer', 6.8, 1.6, 2.6, cx, 9.2, -30.1);
    for (const r of ROWS) kit.box('lamp', 6.8, 0.08, 0.08, cx, r.y + 0.04, r.z + 0.85, 0xffd23f);
    // the upright at the back: the score screen, the prizes, the marquee on top
    kit.box('lacquer', 7, 10, 1, cx, 15, BACK + 0.5);
    kit.box('lamp', 7, 0.2, 0.2, cx, 19.9, BACK + 1.05, PINK);
    kit.box('lacquer', 7.4, 3.2, 1.6, cx, 21.6, BACK + 0.8);
    kit.box('gold', 7.6, 0.3, 1.8, cx, 20.05, BACK + 0.8);
    kit.box('gold', 7.6, 0.3, 1.8, cx, 23.25, BACK + 0.8);
    marquee(kit, ['SPOT ME,', 'BRO'], cx, 21.65, BACK + 1.6, 7.2, 2.9, 0xb81560, PINK);
    // …on its cheeks, a bolt each; on its front, somewhere to put the $20
    for (const sx of [-1, 1]) sideArt(kit, [[[-1.2, 2.4], [0.4, 0.5], [-0.5, 0.2], [1.2, -2.4]], [[-2.4, 2.4], [-0.8, 0.5], [-1.7, 0.2], [0, -2.4]]], cx + sx * 3.5, sx, 4.4, BACK + 4, sx > 0 ? PINK : 0xffd23f);
    coinDoor(kit, cx, 3.6, BACK + 8);
    this.pics.push([prizeBoard(), [flat(6.4, 2.2, cx, 16.6, BACK + 1.02)]]);
    this.bonkScr = screen(512, 256);
    this.scene.add(plane(5.8, 2.9, this.bonkScr.c, cx, 13.55, BACK + 1.03, this.bonkScr.t));

    // the nine machines: gold, a red lamp on top, three sevens in the window, an arm to pull
    this.holes = [];
    this.busts = {};
    for (const k of FACES) {
      this.busts[k] = bust(...LOOKS[k]);
    }
    ROWS.forEach((r, row) => {
      COLS.forEach((dx, col) => {
        const x = cx + dx;
        kit.box('gold', 1.5, MACHINE_H, 0.9, x, r.y + MACHINE_H / 2, r.z);
        kit.box('lacquer', 1.6, 0.12, 1.0, x, r.y + MACHINE_H + 0.06, r.z);
        kit.add('lamp', new THREE.SphereGeometry(0.13, 12, 8).translate(x - 0.6, r.y + MACHINE_H + 0.2, r.z + 0.3), 0xff2a40);
        kit.box('lacquer', 1.2, 0.6, 0.06, x, r.y + 1.0, r.z + 0.45);
        for (const s of [-1, 0, 1]) kit.add('lamp', blockText('7', { size: 0.36, weight: 0.24, depth: 0.05 }).translate(x + s * 0.36, r.y + 1.0, r.z + 0.5), 0xff4d5e);
        kit.box('lacquer', 0.9, 0.16, 0.2, x, r.y + 0.42, r.z + 0.5);
        kit.add('gold', new THREE.CylinderGeometry(0.045, 0.045, 0.7, 8).translate(x + 0.86, r.y + 1.05, r.z));
        kit.add('lamp', new THREE.SphereGeometry(0.11, 10, 8).translate(x + 0.86, r.y + 1.45, r.z), 0xff2a40);
        // whoever's in it: a head that rises out of the back of the machine (all of them in the
        // scene from the start, tucked down inside the cabinet; every one of the four in use)
        const first = this.busts[FACES[(row * 3 + col) % 4]];
        const head = new THREE.Mesh(first.geometry, first.material);
        head.scale.setScalar(HEAD * 1.35);
        const hz = r.z - 0.75;
        const up = r.y + MACHINE_H + 0.8;
        const down = 8.4 - HEAD; // (under the playfield: the cabinet hides it)
        head.position.set(x, down, hz);
        head.rotation.x = -0.42; // (looking up at you)
        this.scene.add(head);
        // …and what they say, in a bubble over them
        const b = canvas(256, 80);
        const bt = tex(b);
        const bubble = new THREE.Mesh(
          new THREE.PlaneGeometry(2.0, 0.625),
          new THREE.MeshBasicMaterial({ map: bt, transparent: true, depthWrite: false, toneMapped: false })
        );
        bubble.position.set(x, up + HEAD / 2 + 0.3, hz + 0.3);
        bubble.rotation.x = -0.3;
        bubble.renderOrder = 3;
        this.scene.add(bubble);
        this.holes.push({ head, bubble, b, bt, up, down, k: 0, want: 0, kind: null, until: 0, said: '', blank: true });
      });
    });
    // 💥 one bonk at a time (it's a big hammer)
    const BOOM = 1.9;
    const spikes = [];
    for (let i = 0; i < 26; i++) {
      // (a burst of points, long and short, all the way round; the middle's white hot)
      const y = 1 - (2 * (i + 0.5)) / 26;
      const a = i * 2.39996;
      const s = Math.sqrt(1 - y * y);
      const len = i % 2 ? 0.95 : 0.62;
      const g = new THREE.ConeGeometry(0.26, len, 5).translate(0, len / 2, 0);
      spikes.push([g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(s * Math.cos(a), y, s * Math.sin(a)))), i % 2 ? 0xff5a1a : 0xffc22e]);
    }
    spikes.push([new THREE.SphereGeometry(0.46, 12, 8), 0xfff2b0]);
    const bk = new Kit();
    for (const [g, c] of spikes) bk.add('lamp', g.scale(BOOM / 2, BOOM / 2, BOOM / 2), c);
    this.boom = bk.build(this.scene, { lamp: new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, depthWrite: false, toneMapped: false }) })[0];
    this.boom.matrixAutoUpdate = true;
    this.boom.rotation.x = -0.3;
    this.boom.renderOrder = 4;
    this.boom.position.set(cx, 8, -27);
    this.boomT = 1;
    this.scene.add(this.boom);

    // 🔨 the foam mallet (on a cord, resting on the rail at your right hand)
    const mk = new Kit();
    mk.add('paint', new THREE.CylinderGeometry(0.42, 0.42, 1.15, 18).rotateZ(Math.PI / 2), 0xe0283a);
    for (const s of [-1, 1]) mk.add('paint', new THREE.CylinderGeometry(0.44, 0.44, 0.12, 18).rotateZ(Math.PI / 2).translate(s * 0.6, 0, 0), 0xffd23f);
    mk.add('paint', new THREE.CylinderGeometry(0.09, 0.11, 3, 10).translate(0, 1.6, 0), 0x2a1209);
    this.mallet = new THREE.Group();
    mk.build(this.mallet, this.mats);
    this.malletRest = { p: new THREE.Vector3(cx + 2.75, 9.35, -24.25), rx: 1.35, rz: -0.5 };
    this.mallet.position.copy(this.malletRest.p);
    this.mallet.rotation.set(this.malletRest.rx, 0, this.malletRest.rz);
    this.swing = null;
    this.scene.add(this.mallet);

    // ▶ the PLAY button on the rail, its label on the rail's face
    this.playBtn = button(0.55, 0xff2a40);
    this.playBtn.position.set(cx - 2.5, 9.05, -24.25);
    this.playBtn.userData.act = { play: true };
    this.scene.add(this.playBtn);
    const lab = canvas(256, 64);
    const lg = lab.getContext('2d');
    lg.fillStyle = '#ffd23f';
    lg.font = '900 30px Georgia, serif';
    lg.textAlign = 'center';
    lg.textBaseline = 'middle';
    lg.fillText(`▲ PLAY · $${BONK.entry}`, 128, 34);
    this.pics.push([lab, [flat(2.4, 0.6, cx - 2.5, 8.55, -23.78)]]);
    this.buttons = [this.playBtn];
  }

  /** Who you're seeing tonight: their head's made up when there's a moment, never as it pops up. */
  date(look) {
    const key = JSON.stringify(look);
    if (key === this.dateKey) return;
    this.dateKey = key;
    warmBusts([[look]], () => key === this.dateKey && (this.busts.date = bust(look)));
  }
  /** Someone pops out of machine i: kind 'dave' | 'gold' | 'grandma' | 'date', saying `say`. */
  pop(i, kind, say) {
    const h = this.holes[i];
    if (!h) return;
    const who = this.busts[kind] ?? this.busts.dave;
    h.head.geometry = who.geometry; // (all four are at the card already: just which one)
    h.head.material = who.material;
    h.kind = kind;
    h.want = 1;
    if (this.calm()) h.k = 1;
    this.bubble(h, say, kind === 'grandma' || kind === 'date' ? '#ffb3c7' : kind === 'gold' ? '#ffe27a' : '#fff', 1e9);
  }
  /** Back down machine i, with a last word (tone: 'ok' | 'oops' | 'grabbed' | ''). */
  down(i, said, tone = '') {
    const h = this.holes[i];
    if (!h) return;
    h.want = 0;
    if (this.calm()) h.k = 0;
    this.bubble(h, said, tone === 'oops' ? '#ff8a8a' : tone === 'grabbed' ? '#7dffb0' : '#fff', this.time + 0.75);
  }
  /** Everybody down, the bubbles cleared (the bell). */
  clearHoles() {
    this.holes.forEach((h) => {
      h.want = 0;
      if (this.calm()) h.k = 0;
      this.bubble(h, '', '#fff', 0);
    });
  }
  bubble(h, text, color, until) {
    h.until = until;
    h.blank = !text;
    if (h.said === text + color) return;
    h.said = text + color;
    const g = h.b.getContext('2d');
    g.clearRect(0, 0, 256, 80);
    if (text) {
      const { lines } = fit(g, text, 232, 2, 22, (z) => `700 ${z}px system-ui, sans-serif, ${EMOJI}`);
      const hgt = lines.length * 26 + 12;
      g.fillStyle = 'rgba(8, 4, 12, 0.78)';
      roundRect(g, 2, 80 - hgt - 2, 252, hgt, 12);
      g.fill();
      g.fillStyle = color;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      lines.forEach((l, k) => g.fillText(l, 128, 80 - hgt + 6 + 13 + k * 26 - 2));
    }
    h.bt.needsUpdate = true;
  }
  /** The mallet comes down on machine i (hit: there was somebody in it). */
  whack(i, hit) {
    const h = this.holes[i];
    if (!h) return;
    const top = new THREE.Vector3(h.head.position.x, h.up + 0.1, h.head.position.z + 0.25);
    this.swing = { t: 0, top, from: this.mallet.position.clone(), hit };
    if (hit && !this.calm()) {
      this.boom.position.set(top.x, h.up + 0.2, top.z);
      this.boomT = 0;
    }
  }
  /** The score screen: { big: [left, right], mid, line, live, can (PLAY would start one) }. Drawn only when it changes. */
  bonkScreen(s) {
    this.playBtn.userData.off = !s.can;
    const sig = JSON.stringify(s);
    if (sig === this.bonkScr.sig) return;
    this.bonkScr.sig = sig;
    const { c, t } = this.bonkScr;
    const g = c.getContext('2d');
    screenBg(g, c, '#ff3d9a');
    g.textBaseline = 'middle';
    g.font = `900 64px Georgia, serif, ${EMOJI}`;
    g.fillStyle = s.live ? '#fff' : '#ffd23f';
    g.textAlign = 'left';
    g.fillText(s.big[0], 26, 58);
    g.textAlign = 'right';
    g.fillText(s.big[1], 486, 58);
    g.textAlign = 'center';
    g.font = `700 30px system-ui, sans-serif, ${EMOJI}`;
    g.fillStyle = '#ffdf7a';
    g.fillText(s.mid, 256, 124);
    g.fillStyle = '#ffe9e0';
    const { lines, size } = fit(g, s.line, 470, 2, 24, (z) => `600 ${z}px system-ui, sans-serif, ${EMOJI}`);
    lines.forEach((l, k) => g.fillText(l, 256, 176 + k * (size + 8)));
    t.needsUpdate = true;
  }

  // ---------- 🗼 STACK THE HOUSE ----------
  stackCabinet(kit) {
    const cx = CAB.stack;
    // the body the case stands on, the block under the deck, neon down the corners
    kit.box('lacquer', 7, CASE.floor, CASE.z1 + 0.1 - BACK, cx, CASE.floor / 2, (BACK + CASE.z1 + 0.1) / 2);
    kit.box('lacquer', 7, 9, 1.5, cx, 4.5, -25.9);
    for (const sx of [-1, 1]) kit.box('lamp', 0.18, 9, 0.18, cx + sx * 3.5, 4.5, -25.1, GREEN);
    kit.box('lamp', 7.1, 0.16, 0.16, cx, 0.3, -25.1, GREEN);
    // the glass case: gold posts and frame, the pedestal, the screen at the back
    const [cz0, cz1, ch] = [CASE.z0, CASE.z1, CASE.top - CASE.floor];
    for (const sx of [-1, 1]) for (const z of [cz0, cz1]) kit.box('gold', 0.3, ch, 0.3, cx + sx * CASE.half, CASE.floor + ch / 2, z);
    for (const y of [CASE.floor + 0.1, CASE.top - 0.1]) {
      kit.box('gold', CASE.half * 2 + 0.3, 0.25, 0.3, cx, y, cz1);
      for (const sx of [-1, 1]) kit.box('gold', 0.3, 0.25, cz1 - cz0, cx + sx * CASE.half, y, (cz0 + cz1) / 2);
    }
    kit.box('velvet', CASE.half * 2, 0.1, cz1 - cz0, cx, CASE.floor + 0.05, (cz0 + cz1) / 2);
    kit.add('gold', new THREE.CylinderGeometry(1.0, 1.15, PIVOT_Y - CASE.floor, 28).translate(cx, (PIVOT_Y + CASE.floor) / 2, TOWER_Z));
    kit.add('lamp', new THREE.TorusGeometry(1.08, 0.05, 6, 32).rotateX(Math.PI / 2).translate(cx, PIVOT_Y, TOWER_Z), GREEN);
    this.stackScr = screen(256, 600);
    this.scene.add(plane(CASE.half * 2 - 0.2, ch - 0.4, this.stackScr.c, cx, CASE.floor + ch / 2, cz0 + 0.05, this.stackScr.t));
    const glass = [
      new THREE.PlaneGeometry(CASE.half * 2, ch).translate(cx, CASE.floor + ch / 2, cz1),
      ...[-1, 1].map((sx) => new THREE.PlaneGeometry(cz1 - cz0, ch).rotateY(sx * (Math.PI / 2)).translate(cx + sx * CASE.half, CASE.floor + ch / 2, (cz0 + cz1) / 2)),
    ];
    const gm = mergeGeometries(glass);
    glass.forEach((g) => g.dispose());
    this.glass = new THREE.Mesh(gm, new THREE.MeshStandardMaterial({ color: 0xbfe8ff, transparent: true, opacity: 0.1, roughness: 0.05, metalness: 0.1, depthWrite: false }));
    this.glass.renderOrder = 2;
    this.scene.add(this.glass);
    // the marquee on the roof of the case
    kit.box('lacquer', 7.4, 3.2, cz1 - cz0 + 0.6, cx, CASE.top + 1.6, (cz0 + cz1) / 2);
    kit.box('gold', 7.6, 0.3, cz1 - cz0 + 0.8, cx, CASE.top + 0.05, (cz0 + cz1) / 2);
    kit.box('gold', 7.6, 0.3, cz1 - cz0 + 0.8, cx, CASE.top + 3.3, (cz0 + cz1) / 2);
    marquee(kit, ['STACK', 'THE HOUSE'], cx, CASE.top + 1.68, cz1 + 0.3, 7.2, 2.9, 0x0c8a42, GREEN);
    for (const sx of [-1, 1]) sideArt(kit, [0, 1, 2, 3, 4].map((i) => [[-1.6 + i * 0.12, i * 0.75 - 1.5], [1.6 + i * 0.12 * (i % 2 ? -1 : 1), i * 0.75 - 1.5]]), cx + sx * 3.5, sx, 4.6, BACK + 4, sx > 0 ? 0xffd23f : GREEN);
    coinDoor(kit, cx, 3.8, -25.15);

    // the deck: sloping down towards you, four bet buttons and the big one
    const deck = new THREE.Matrix4().makeTranslation(cx, 9.85, -25.4).multiply(new THREE.Matrix4().makeRotationX(0.43));
    kit.box('lacquer', 7, 0.4, 2.64, 0, 0, 0, undefined, deck);
    kit.box('lamp', 7, 0.08, 0.08, 0, 0.2, 1.32, GREEN, deck);
    this.deckG = new THREE.Group();
    this.deckG.matrixAutoUpdate = false;
    this.deckG.matrix.copy(deck);
    this.scene.add(this.deckG);
    this.deckScr = screen(512, 192);
    const plate = plane(6.8, 2.55, this.deckScr.c, 0, 0.205, 0, this.deckScr.t);
    plate.rotation.x = -Math.PI / 2;
    this.deckG.add(plate);
    this.betBtns = BETS.map((v, i) => {
      const b = button(0.38, CHIP_COLORS[[1, 0, 2, 3][i]]);
      b.position.set(-2.75 + i * 1.05, 0.33, 0.25);
      b.userData.act = { bet: v };
      this.deckG.add(b);
      return b;
    });
    this.bigBtn = button(0.72, 0x2fd36a);
    this.bigBtn.position.set(2.05, 0.35, 0.3);
    this.bigBtn.userData.act = { big: true };
    this.deckG.add(this.bigBtn);
    this.buttons.push(...this.betBtns, this.bigBtn);

    // the chips: one draw for the lot. 0 is the one on the rail, 1… the tower
    const spots = tex(chipSpots());
    this.chips = new THREE.InstancedMesh(
      chipGeometry(),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.42, metalness: 0.05, emissive: 0xffffff, emissiveMap: spots, emissiveIntensity: 0.8 }),
      MAX_CHIPS
    );
    this.chips.frustumCulled = false; // (they fly about: one sphere round them all would lie)
    const col = new THREE.Color();
    for (let i = 0; i < MAX_CHIPS; i++) this.chips.setColorAt(i, col.set(CHIP_COLORS[i % CHIP_COLORS.length]));
    this.scene.add(this.chips);
    // the rail the chip rides on, and the little carriage that lets it go
    this.rail = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, CASE.half * 2, 8).rotateZ(Math.PI / 2), this.mats.gold);
    this.carriage = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.45, 0.5), this.mats.gold);
    // …with a readout on it: it rides up with the tower, so it's always where you're looking
    this.readout = screen(256, 72);
    this.readoutM = plane(3.0, 0.84, this.readout.c, CAB.stack, PIVOT_Y + 2.4, TOWER_Z + 0.3, this.readout.t);
    this.scene.add(this.rail, this.carriage, this.readoutM);
    // 🤚 a familiar hand (it lives in the cabinet, and comes up through the floor of the case for chips)
    const arm = reachingArm();
    this.hand = new THREE.Mesh(arm.geometry, arm.material);
    this.hand.scale.setScalar(4.2); // (as big as he is out in the hall)
    this.handHome = new THREE.Vector3(cx, 6, TOWER_Z + 0.9); // inside the body, out of sight
    this.hand.position.copy(this.handHome);
    this.scene.add(this.hand);
    this.tw = { xs: [], n: -1, th: 0, slider: -RANGE, live: false, mode: 'stand', t: 0, falls: new Map(), parts: null, grabbed: [], railY: PIVOT_Y + 1.6 };
    this.poseTower();
  }

  /** A fresh tower: just the base chip. */
  towerReset() {
    const tw = this.tw;
    Object.assign(tw, { xs: [0], n: 0, th: 0, mode: 'stand', t: 0, parts: null, grabbed: [] });
    tw.falls.clear();
    this.hand.position.copy(this.handHome);
    this.poseTower();
  }
  /** Chip i just dropped off the rail at x (chip widths): it lands on the tower. */
  towerAdd(i, x) {
    const tw = this.tw;
    tw.xs[i] = x;
    tw.n = i;
    if (!this.calm()) tw.falls.set(i, { from: new THREE.Vector3(CAB.stack + x * CHIP_D, this.sliderY(i - 1), TOWER_Z), t: 0 });
  }
  /** Each frame of a live tower: where the chip on the rail is, and how far the top's swung. */
  towerPose(slider, th, live) {
    this.tw.slider = slider;
    this.tw.th = th;
    this.tw.live = live;
  }
  /** TIMBER: the chips go everywhere (in the case), and the hand helps itself to the top two. */
  towerFall() {
    const tw = this.tw;
    tw.live = false;
    tw.mode = 'fall';
    tw.t = 0;
    tw.parts = [];
    const calm = this.calm();
    for (let i = 0; i <= tw.n; i++) {
      const p = this.chipAt(i, new THREE.Vector3());
      const part = { i, p, q: new THREE.Quaternion(), v: new THREE.Vector3(), w: new THREE.Vector3(), rest: false };
      if (calm) {
        // (no flying about: they're just lying in a heap on the floor of the case)
        part.p.set(CAB.stack + (Math.random() * 2 - 1) * 2.2, CASE.floor + 0.1 + CHIP_H / 2 + (i % 3) * CHIP_H, TOWER_Z + (Math.random() * 2 - 1) * 1.4);
        part.rest = true;
      } else {
        part.v.set((Math.random() * 2 - 1) * 5 + (p.x - CAB.stack) * 2, 1 + Math.random() * 5, (Math.random() * 2 - 1) * 2.5);
        part.w.set(Math.random() * 8 - 4, Math.random() * 4 - 2, Math.random() * 8 - 4);
      }
      tw.parts.push(part);
    }
    tw.grabbed = tw.parts.slice(-2);
    if (calm) tw.grabbed.forEach((g) => (g.gone = true));
  }
  /** Pushed to the cage: the tower slides out of the side of the case, chip by chip. */
  towerCage() {
    const tw = this.tw;
    tw.live = false;
    tw.mode = 'cage';
    tw.t = 0;
    if (this.calm()) tw.mode = 'gone';
  }
  /** The height the chip rides at over a tower with chips 0..n (n = -1: nothing yet). */
  sliderY(n = this.tw.n) {
    return PIVOT_Y + (Math.max(0, n) + 1) * CHIP_H + 1.0;
  }
  // where tower chip i is right now (its centre), on the swaying tower
  chipAt(i, out) {
    const tw = this.tw;
    const a = this.lean();
    const lx = (tw.xs[i] ?? 0) * CHIP_D;
    const ly = (i + 0.5) * CHIP_H;
    return out.set(CAB.stack + lx * Math.cos(a) + ly * Math.sin(a), PIVOT_Y - lx * Math.sin(a) + ly * Math.cos(a), TOWER_Z);
  }
  // how far over the tower leans (radians, + is towards +x): the top's swing over its height
  lean() {
    const tw = this.tw;
    const deg = Math.atan2(tw.th * CHIP_D, Math.max(3, tw.n) * CHIP_H);
    return clamp(deg, -0.26, 0.26);
  }
  /** The case's back wall: { rows, foot } ([text, colour, px] each: rows from the top, foot from the
   *  bottom, round the tower in front of it; a row [null, y] jumps down to canvas row y). Drawn only
   *  when it changes. */
  stackScreen(s) {
    const sig = JSON.stringify(s);
    if (sig === this.stackScr.sig) return;
    this.stackScr.sig = sig;
    const { c, t } = this.stackScr;
    const g = c.getContext('2d');
    screenBg(g, c, '#3dff8a');
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    let y = 30;
    for (const [text, color, size, gap = 1.25] of s.rows) {
      if (text == null) {
        y = color;
        continue;
      }
      // (the how-to-play is a good few lines: it gets them all, a size smaller if need be, never cut off)
      const big = size >= 40;
      const { lines, size: px } = fit(g, text, 232, big ? 2 : 6, size, (z) => `${big ? 900 : 700} ${z}px ${big ? 'Georgia, serif' : 'system-ui, sans-serif'}, ${EMOJI}`);
      g.fillStyle = color;
      for (const l of lines) {
        y += (px * gap) / 2;
        g.fillText(l, 128, y);
        y += (px * gap) / 2;
      }
    }
    y = c.height - 22;
    for (const [text, color, size] of [...(s.foot || [])].reverse()) {
      const { lines, size: px } = fit(g, text, 232, 2, size, (z) => `700 ${z}px system-ui, sans-serif, ${EMOJI}`);
      g.fillStyle = color;
      for (const l of lines.reverse()) {
        g.fillText(l, 128, y - px / 2);
        y -= px * 1.25;
      }
    }
    t.needsUpdate = true;
  }
  /** The rail's readout: [left, right] (the multiplier, the money). */
  railReadout(pair) {
    const sig = pair.join('|');
    if (sig === this.readout.sig) return;
    this.readout.sig = sig;
    const { c, t } = this.readout;
    const g = c.getContext('2d');
    g.fillStyle = '#050208';
    g.fillRect(0, 0, 256, 72);
    g.strokeStyle = '#3dff8a';
    g.lineWidth = 3;
    g.strokeRect(2, 2, 252, 68);
    g.textBaseline = 'middle';
    g.font = '900 44px Georgia, serif';
    g.fillStyle = '#7dffb0';
    g.textAlign = 'left';
    g.fillText(pair[0], 12, 38);
    g.font = `800 26px system-ui, sans-serif, ${EMOJI}`;
    g.fillStyle = '#ffdf7a';
    g.textAlign = 'right';
    g.fillText(pair[1], 244, 38);
    t.needsUpdate = true;
  }
  /** The deck's buttons: the bet that's picked, which you can afford, what the big one says. */
  deck({ bet, can, big, live }) {
    const sig = JSON.stringify([bet, can, big, live]);
    if (sig === this.deckScr.sig) return;
    this.deckScr.sig = sig;
    const { c, t } = this.deckScr;
    const g = c.getContext('2d');
    g.fillStyle = '#0d0912';
    g.fillRect(0, 0, 512, 192);
    g.strokeStyle = '#3dff8a';
    g.lineWidth = 4;
    g.strokeRect(4, 4, 504, 184);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    // (plate pixels: 512 across 6.8 units; the buttons sit at x -2.75…0.4, the big one at 2.05)
    const px = (u) => 256 + (u / 6.8) * 512;
    const py = (v) => 96 + (v / 2.55) * 192;
    BETS.forEach((v, i) => {
      const x = px(-2.75 + i * 1.05);
      if (v === bet) {
        g.strokeStyle = '#ffd23f';
        g.lineWidth = 5;
        g.beginPath();
        g.arc(x, py(0.25), 40, 0, Math.PI * 2);
        g.stroke();
      }
      g.font = '800 26px system-ui, sans-serif';
      g.fillStyle = can[i] && !live ? '#fff' : 'rgba(255,255,255,0.35)';
      g.fillText('$' + v, x, py(-0.78));
    });
    g.fillStyle = '#ffd23f';
    const { lines, size } = fit(g, big, 150, 2, 25, (z) => `900 ${z}px system-ui, sans-serif`);
    lines.forEach((l, k, all) => g.fillText(l, px(2.05), py(-0.86) + (k - (all.length - 1) / 2) * (size + 1)));
    t.needsUpdate = true;
    // the buttons themselves: lit when they'll do something
    this.betBtns.forEach((b, i) => {
      b.userData.on = BETS[i] === bet;
      b.userData.off = live || !can[i];
    });
    this.bigBtn.userData.off = !big;
  }

  // ---------- what you clicked ----------
  /** A ray through the event, from the eyes that drew the last frame. */
  rayFrom(e) {
    const r = this.renderer.domElement.getBoundingClientRect();
    _p.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    this.ray.setFromCamera(_p, this.camera);
    return this.ray;
  }
  /** What's under the ray at cabinet `which`: { play } | { bet } | { big } | { hole } | { drop } | null. */
  pick(ray, which) {
    const own = which === 'bonk' ? [this.playBtn] : [...this.betBtns, this.bigBtn];
    const hit = ray.intersectObjects(own, false)[0];
    if (hit) return hit.object.userData.act;
    if (which === 'bonk') {
      // the nearest face that's up (generous: a Dave doesn't wait), else the machine you hit
      let best = null;
      let bd = 1.25;
      this.holes.forEach((h, i) => {
        if (h.want < 1) return;
        const d = ray.ray.distanceToPoint(_v.set(h.head.position.x, h.up, h.head.position.z));
        if (d < bd) [best, bd] = [i, d];
      });
      if (best == null) {
        bd = 1.15;
        this.holes.forEach((h, i) => {
          const d = ray.ray.distanceToPoint(_v.set(h.head.position.x, h.up - 0.8, h.head.position.z + 0.6));
          if (d < bd) [best, bd] = [i, d];
        });
      }
      return best == null ? null : { hole: best };
    }
    // anywhere on the case (or the tower in it): drop
    const b = _box.set(_v.set(CAB.stack - CASE.half - 0.5, CASE.floor, CASE.z0), _d.set(CAB.stack + CASE.half + 0.5, CASE.top + 3, CASE.z1 + 0.5));
    return ray.ray.intersectsBox(b) ? { drop: true } : null;
  }
  /** The crosshair's over this (a button lights up), or null. */
  hover(ray, which) {
    const own = which === 'bonk' ? [this.playBtn] : [...this.betBtns, this.bigBtn];
    this.hovered = ray ? ray.intersectObjects(own, false)[0]?.object ?? null : null;
  }

  // ---------- every frame ----------
  update(dt, t) {
    this.time = t;
    this.onTick?.(dt, t);
    const calm = this.calm();
    // your eyes at the cabinet: the stack's follow the chip on the rail up the tower
    const cam = this.camera;
    const v = VIEW[this.at];
    let pitch = v.pitch;
    if (this.at === 'stack') {
      const want = this.tw.n >= 0 ? Math.max(v.pitch, Math.atan2(this.sliderY() - EYE_H, -TOWER_Z + v.z) - 0.3) : v.pitch;
      this.pitch += (want - this.pitch) * (1 - Math.exp(-dt * 3));
      pitch = this.pitch;
    }
    cam.position.set(CAB[this.at], EYE_H, v.z);
    cam.rotation.set(pitch, 0, 0);
    const w = this.wing;
    if (w?.seatSpot) {
      w.seatSpot.copy(SPOTS[this.at]);
      w.seatLabel = this.at === 'bonk' ? `👊 <b>Spot Me, Bro</b> · $${BONK.entry} a round` : `🗼 <b>Stack the House</b> · up to ×${STACK.cap}`;
    }

    // 👊 the faces up and down, the bubbles, the mallet, the 💥
    for (const h of this.holes) {
      const k = calm ? h.want : h.k + (h.want - h.k) * (1 - Math.exp(-dt * (h.want ? 26 : 20)));
      h.k = Math.abs(k - h.want) < 0.01 ? h.want : k;
      h.head.position.y = h.down + (h.up - h.down) * h.k;
      if (h.until && t > h.until && h.want === 0) this.bubble(h, '', '#fff', 0);
    }
    if (this.swing) {
      const s = this.swing;
      s.t += dt / (calm ? 0.25 : 0.42);
      const m = this.mallet;
      if (s.t < 0.3) {
        // up and over…
        const k = ease(s.t / 0.3);
        m.position.lerpVectors(s.from, _v.copy(s.top).add(_d.set(0, 1.4, 1.6)), k);
        m.rotation.set(this.malletRest.rx + (0.9 - this.malletRest.rx) * k, 0, this.malletRest.rz * (1 - k));
      } else if (s.t < 0.45) {
        // …BONK…
        const k = (s.t - 0.3) / 0.15;
        m.position.lerpVectors(_v.copy(s.top).add(_d.set(0, 1.4, 1.6)), s.top, k * k);
        m.rotation.set(0.9 - 0.4 * k, 0, 0);
      } else {
        // …and back to the rail
        const k = ease(Math.min(1, (s.t - 0.45) / 0.55));
        m.position.lerpVectors(s.top, this.malletRest.p, k);
        m.rotation.set(0.5 + (this.malletRest.rx - 0.5) * k, 0, this.malletRest.rz * k);
        if (s.t >= 1) this.swing = null;
      }
    }
    if (this.boomT < 1) {
      this.boomT = Math.min(1, this.boomT + dt / 0.35);
      this.boom.scale.setScalar(0.5 + this.boomT);
      this.boom.material.opacity = 1 - this.boomT;
    }

    // 🔘 buttons: lit when they'll do something, brighter under the crosshair
    for (const b of this.buttons) {
      const m = b.material;
      const want = b.userData.off ? 0.05 : b === this.hovered ? 1.4 : b.userData.on ? 0.9 : 0.35;
      if (m.emissiveIntensity !== want) m.emissiveIntensity = want;
    }

    this.stepTower(dt, calm);
  }

  // 🗼 the tower: standing (and swaying), falling, or sliding off to the cage
  stepTower(dt, calm) {
    const tw = this.tw;
    tw.t += dt;
    if (tw.mode === 'stand') {
      for (const [i, f] of tw.falls) if ((f.t += dt / 0.16) >= 1) tw.falls.delete(i);
    } else if (tw.mode === 'fall' && !calm) {
      const floor = CASE.floor + 0.1 + CHIP_H / 2;
      for (const p of tw.parts) {
        if (p.rest || p.gone) continue;
        p.v.y -= 30 * dt;
        p.p.addScaledVector(p.v, dt);
        _e.set(p.w.x * dt, p.w.y * dt, p.w.z * dt);
        p.q.multiply(_q.setFromEuler(_e));
        // the glass is in the way
        const lim = CASE.half - CHIP_D / 2 - 0.1;
        if (Math.abs(p.p.x - CAB.stack) > lim) {
          p.p.x = CAB.stack + Math.sign(p.p.x - CAB.stack) * lim;
          p.v.x *= -0.4;
        }
        const zl = (CASE.z1 - CASE.z0) / 2 - CHIP_D / 2 - 0.1;
        if (Math.abs(p.p.z - TOWER_Z) > zl) {
          p.p.z = TOWER_Z + Math.sign(p.p.z - TOWER_Z) * zl;
          p.v.z *= -0.4;
        }
        if (p.p.y < floor) {
          p.p.y = floor;
          p.v.y *= -0.25;
          p.v.x *= 0.6;
          p.v.z *= 0.6;
          p.w.multiplyScalar(0.5);
          if (Math.abs(p.v.y) < 0.8) {
            p.rest = true;
            p.q.identity(); // lying flat, where it landed
            p.p.y = floor + (p.i % 3) * CHIP_H * 0.5;
          }
        }
      }
      // 🤚 up through the floor of the case, two chips, and away
      const k = (tw.t - 0.5) / 1.1;
      if (k > 0 && k < 1 && tw.grabbed.length) {
        const g0 = tw.grabbed[0].p;
        const hx = clamp(g0.x + 0.75, CAB.stack - 2.4, CAB.stack + 2.6);
        const out = _v.set(hx, CASE.floor - 1.8, TOWER_Z + 0.9);
        const at = _d.set(hx, Math.min(g0.y - 0.2, CASE.floor + 2.4), TOWER_Z + 0.9);
        const s = k < 0.45 ? ease(k / 0.45) : k < 0.55 ? 1 : 1 - ease((k - 0.55) / 0.45);
        this.hand.position.lerpVectors(out, at, s);
        if (k >= 0.55)
          for (const g of tw.grabbed) {
            g.rest = true;
            g.p.set(this.hand.position.x - 0.72, this.hand.position.y + 0.55 + (g === tw.grabbed[0] ? 0 : CHIP_H), this.hand.position.z - 0.15);
          }
      } else if (k >= 1 && tw.grabbed.length) {
        tw.grabbed.forEach((g) => (g.gone = true));
        tw.grabbed = [];
        this.hand.position.copy(this.handHome);
      }
    }
    this.poseTower(calm);
  }

  poseTower() {
    const tw = this.tw;
    const live = tw.live && tw.mode === 'stand';
    const sy = this.sliderY();
    // the rail rides up with the tower; the chip on it rides back and forth
    tw.railY += (sy + 0.62 - tw.railY) * 0.2;
    this.rail.position.set(CAB.stack, tw.railY, TOWER_Z);
    this.carriage.position.set(live ? CAB.stack + tw.slider * CHIP_D : CAB.stack, tw.railY - 0.25, TOWER_Z);
    this.readoutM.position.y = tw.railY + 0.75;
    if (live) put(this.chips, 0, _v.set(CAB.stack + tw.slider * CHIP_D, sy, TOWER_Z));
    else hide(this.chips, 0);
    const a = this.lean();
    _q.setFromAxisAngle(_z, -a);
    for (let i = 1; i < MAX_CHIPS; i++) {
      const c = i - 1;
      if (tw.mode === 'stand' && c <= tw.n) {
        this.chipAt(c, _v);
        const f = tw.falls.get(c);
        if (f) _v.lerpVectors(f.from, _v, f.t * f.t);
        put(this.chips, i, _v, _q);
      } else if (tw.mode === 'fall' && tw.parts?.[c] && !tw.parts[c].gone) put(this.chips, i, tw.parts[c].p, tw.parts[c].q);
      else if (tw.mode === 'cage' && c <= tw.n) {
        // one after another, off to the side and out through the glass
        const k = clamp((tw.t - c * 0.012) / 0.5, 0, 1);
        if (k >= 1) hide(this.chips, i);
        else {
          this.chipAt(c, _v);
          _v.x += ease(k) * 7;
          put(this.chips, i, _v, _q);
        }
      } else hide(this.chips, i);
    }
    this.chips.instanceMatrix.needsUpdate = true;
  }
}

// ---------- little helpers ----------
const _v = new THREE.Vector3();
const _d = new THREE.Vector3();
const _c = new THREE.Vector3();
const _p = new THREE.Vector2();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _z = new THREE.Vector3(0, 0, 1);
const _m = new THREE.Matrix4();
const _s = new THREE.Vector3(1, 1, 1);
const _box = new THREE.Box3();
const NOQ = new THREE.Quaternion();
function put(im, i, p, q = NOQ) {
  im.setMatrixAt(i, _m.compose(p, q, _s));
}
function hide(im, i) {
  im.setMatrixAt(i, _m.makeScale(0, 0, 0).setPosition(CAB.stack, PIVOT_Y, TOWER_Z));
}

// a plane showing a canvas (its own texture unless one's given), facing +z, centred on (x, y, z)
function plane(w, h, c, x, y, z, t = tex(c)) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, toneMapped: false }));
  m.position.set(x, y, z);
  return m;
}
// a w × h picture's plane, facing +z, centred on (x, y, z) (for pictures())
function flat(w, h, x, y, z) {
  return new THREE.PlaneGeometry(w, h).translate(x, y, z);
}
// 🖼️ the room's pictures that never change (the marquees, the prizes, the poster, the labels, the
// "7 7 7"s), painted side by side onto one canvas and drawn in one go.
// pics: [canvas, [plane geometry where it goes (UVs 0…1 over the canvas), …]] each
function pictures(pics) {
  const PAD = 8; // (a gap round each, so the small mipmaps don't bleed one into the next)
  const CW = 1040;
  let x = 0;
  let y = 0;
  let row = 0;
  const spots = pics.map(([c]) => {
    if (x + c.width > CW) {
      x = 0;
      y += row + PAD;
      row = 0;
    }
    const at = [x, y];
    x += c.width + PAD;
    row = Math.max(row, c.height);
    return at;
  });
  const big = canvas(CW, y + row);
  const g = big.getContext('2d');
  const geos = [];
  pics.forEach(([c, list], i) => {
    const [px, py] = spots[i];
    g.drawImage(c, px, py);
    for (const geo of list) {
      const uv = geo.attributes.uv;
      for (let k = 0; k < uv.count; k++) uv.setXY(k, (px + uv.getX(k) * c.width) / big.width, 1 - (py + (1 - uv.getY(k)) * c.height) / big.height);
      geos.push(geo);
    }
  });
  const geo = mergeGeometries(geos);
  geos.forEach((q) => q.dispose());
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex(big), toneMapped: false }));
  m.matrixAutoUpdate = false;
  return m;
}
// a canvas to draw a screen on, and its texture
function screen(w, h) {
  const c = canvas(w, h);
  const t = tex(c);
  return { c, t, sig: '' };
}
function screenBg(g, c, color) {
  const gr = g.createLinearGradient(0, 0, 0, c.height);
  gr.addColorStop(0, '#160a24');
  gr.addColorStop(1, '#07040c');
  g.fillStyle = gr;
  g.fillRect(0, 0, c.width, c.height);
  // scanlines, for that genuine 1987 feel
  g.fillStyle = 'rgba(255,255,255,0.035)';
  for (let y = 0; y < c.height; y += 4) g.fillRect(0, y, c.width, 1);
  g.strokeStyle = color;
  g.lineWidth = 4;
  g.strokeRect(3, 3, c.width - 6, c.height - 6);
}
// 🔘 a round arcade button (its own material: it lights up)
function button(r, color) {
  const m = new THREE.Mesh(
    new THREE.CylinderGeometry(r, r * 1.05, 0.3, 24),
    new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.35, roughness: 0.35, metalness: 0.1 })
  );
  return m;
}
// the prizes, painted on the cabinet under the marquee
function prizeBoard() {
  const c = canvas(512, 176);
  const g = c.getContext('2d');
  g.fillStyle = '#12081c';
  g.fillRect(0, 0, 512, 176);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = '#ffd23f';
  const say = fit(g, `BONK DAVES, NOT GRANDMA · $${BONK.entry} · ${BONK.secs} SECONDS`, 488, 1, 26, (z) => `900 ${z}px Georgia, serif`, 12);
  g.fillText(say.lines[0], 256, 26);
  g.font = `700 25px system-ui, sans-serif, ${EMOJI}`;
  [...PRIZES].reverse().forEach(([s, p], i) => {
    g.fillStyle = '#fff';
    g.fillText(`${s}+ 👊  $${p}`, 92 + (i % 3) * 164, 78 + Math.floor(i / 3) * 52);
  });
  return c;
}
