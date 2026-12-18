// 🃏 The blackjack room, in 3D: a half-moon table, a shoe of cards, chips, and a very smug dealer
// (built with the same character builder as you: tux, bow tie, mustache, smirk).

import * as THREE from 'three';
import { Stage3D, texFrom } from './kitchen3d.js';
import { Kit, materialSet, texture, wallRun, floorAndCeiling, credenza, frame } from './decor3d.js';
import { buildAvatar, animateAvatar, disposeAvatar, DEFAULT_LOOK } from './avatar.js';

const TABLE_Y = -0.42;
const FLOOR_Y = -1.34; // where everyone's shoes are // the felt (same height as the roulette table, so the casino fits around it)
const R = 3.7; // the table's curve
// 🪑 stools round the curve: you and the other players sit (a person here is 0.67 of an avatar)
export const STOOL_TOP = FLOOR_Y + 0.62;
const PERSON = 0.666;
export const MY_STOOL = new THREE.Vector3(0, STOOL_TOP, 2.66);
// your eyes, sat up on it (head over your hips, not hunched over the rail), looking down ~21°:
// the rail's console (blackjack.js .bj-bar, at [0, -0.27, 1.8], leaning back 0.95) fits in the
// bottom of a 62° view with a little to spare, the dealer's head under the top of it
const SEAT_EYE = new THREE.Vector3(0, STOOL_TOP + 1.95 * PERSON, 2.78);
const SEAT_LOOK = new THREE.Vector3(0, -0.71, -0.5);
const BACK_Z = -1.9; // the dealer's straight edge
export const CARD_W = 0.5;
export const CARD_H = 0.7;
const ROOM = 16; // the room's floor, wall to wall (main.js: its box is -8 … 8)
const HALL_K = 2.35 / 14.8; // the hall's units in this room's (the casino's eye height is this room's)
const SHOE = new THREE.Vector3(3.05, TABLE_Y + 0.42, -1.72);
const DISCARD = new THREE.Vector3(-3.05, TABLE_Y + 0.11, -1.72);

// the five stools (degrees round the table from straight ahead; + is the dealer's left). Anybody sits
// on any free one: you, a regular, a friend. Same distance out as the middle one, the gold one
export const SEAT_ANGLES = [82, 60, 0, -60, -82];
const SEAT_R = 4.56;
const polar = (r, deg, y) => {
  const a = (deg * Math.PI) / 180;
  return new THREE.Vector3(Math.sin(a) * r, y, BACK_Z + Math.cos(a) * r);
};
// 🪑 which stool you're on: your cards, bets and eyes are laid out for the middle one, and turned round
// the dealer's edge to wherever you actually sat (blackjack.js setSeat)
let MY_DEG = 0;
const UP = new THREE.Vector3(0, 1, 0);
const mine = (v) => {
  if (!MY_DEG) return v;
  v.z -= BACK_Z;
  v.applyAxisAngle(UP, (MY_DEG * Math.PI) / 180);
  v.z += BACK_Z;
  return v;
};
/** The top of the stool at `deg` (room units): where whoever sits there sits. */
export const stoolAt = (deg) => polar(SEAT_R, deg, STOOL_TOP);

const HAND_X = { 1: [0], 2: [1.25, -1.25], 3: [1.25, 0, -1.25] };
const handX = (h, n) => (HAND_X[n] || HAND_X[3])[h] ?? 0;
export const MAX_HANDS = 3;

// where things go on the felt
export const SPOTS = {
  dealer: (i) => new THREE.Vector3(-0.55 + i * 0.36, TABLE_Y + 0.006 + i * 0.002, -1.0),
  hand: (h, n, i) => mine(new THREE.Vector3(handX(h, n) - 0.2 + i * 0.3, TABLE_Y + 0.006 + i * 0.002, 0.55 - i * 0.03)),
  bet: (h, n) => mine(new THREE.Vector3(handX(h, n), TABLE_Y, 1.35)),
  // the side bets, either side of your main circle
  side: (kind) => mine(new THREE.Vector3(kind === 'pairs' ? -0.64 : 0.64, TABLE_Y, 1.08)),
  myRot: () => (MY_DEG * Math.PI) / 180, // (your cards face you)
  tip: () => new THREE.Vector3(0.55, TABLE_Y, -1.15),
  // a bot's cards fan out along the curve, turned to face their seat
  seatCard: (deg, i) => {
    const a = (deg * Math.PI) / 180;
    const tangent = new THREE.Vector3(Math.cos(a), 0, -Math.sin(a));
    return polar(2.35, deg, TABLE_Y + 0.006 + i * 0.002).addScaledVector(tangent, -0.15 + i * 0.28);
  },
  seatRot: (deg) => (deg * Math.PI) / 180,
  seatBet: (deg) => polar(3.25, deg, TABLE_Y),
};

const CHIP_COLORS = { 1: '#f2f2f2', 5: '#d62b2b', 25: '#1f9d4c', 100: '#161616', 500: '#7b3fbf', 1000: '#e8a321' };
const DENOMS = [1000, 500, 100, 25, 5, 1];
const breakdown = (v) => {
  const out = [];
  for (const d of DENOMS) while (v >= d && out.length < 14) (out.push(d), (v -= d));
  return out;
};

const DEALER_LOOK = {
  ...DEFAULT_LOOK,
  skin: '#e0ac69',
  hair: 'short',
  hairColor: '#1c120c',
  facial: 'mustache',
  face: 'smirk',
  build: 'regular',
  top: 'tux',
  neck: 'bowtie',
  shirt: '#f4f4f4',
  pants: '#1f1f24',
  shoes: '#0a0a0a',
};

// ---------- textures ----------
const SUIT_GLYPH = { S: '♠', H: '♥', D: '♦', C: '♣' };
function cardFace(rank, suit) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 358;
  const x = c.getContext('2d');
  x.fillStyle = '#fbfaf5';
  x.beginPath();
  x.roundRect(0, 0, 256, 358, 22);
  x.fill();
  x.strokeStyle = '#d8d3c4';
  x.lineWidth = 4;
  x.stroke();
  const red = suit === 'H' || suit === 'D';
  x.fillStyle = red ? '#c8102e' : '#141414';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  const g = SUIT_GLYPH[suit];
  const corner = (flip) => {
    x.save();
    if (flip) {
      x.translate(256, 358);
      x.rotate(Math.PI);
    }
    x.font = 'bold 54px Georgia, serif';
    x.fillText(rank, 36, 44);
    x.font = '44px serif';
    x.fillText(g, 36, 92);
    x.restore();
  };
  corner(false);
  corner(true);
  if ('JQK'.includes(rank)) {
    // a court card: a gold frame, the letter and a crown
    x.strokeStyle = '#c9953a';
    x.lineWidth = 6;
    x.strokeRect(62, 70, 132, 218);
    x.font = 'bold 120px Georgia, serif';
    x.fillText(rank, 128, 200);
    x.font = '56px serif';
    x.fillText(rank === 'K' ? '👑' : rank === 'Q' ? '💃' : '🎩', 128, 110);
  } else if (rank === 'A') {
    x.font = '170px serif';
    x.fillText(g, 128, 185);
  } else {
    x.font = '120px serif';
    x.fillText(g, 128, 185);
  }
  return c;
}

function cardBack() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 358;
  const x = c.getContext('2d');
  x.fillStyle = '#fbfaf5';
  x.beginPath();
  x.roundRect(0, 0, 256, 358, 22);
  x.fill();
  x.fillStyle = '#7a1024';
  x.beginPath();
  x.roundRect(14, 14, 228, 330, 14);
  x.fill();
  x.strokeStyle = 'rgba(232, 195, 90, 0.55)';
  x.lineWidth = 2;
  for (let i = -400; i < 400; i += 22) {
    x.beginPath();
    x.moveTo(i, 0);
    x.lineTo(i + 358, 358);
    x.moveTo(i + 358, 0);
    x.lineTo(i, 358);
    x.stroke();
  }
  x.strokeStyle = '#e8c35a';
  x.lineWidth = 5;
  x.strokeRect(26, 26, 204, 306);
  x.fillStyle = '#e8c35a';
  x.font = 'bold 44px Georgia, serif';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.fillText('SJR', 128, 179);
  return c;
}

const FELTS = { classic: ['#16864d', '#063b21'], highlimit: ['#8a1830', '#34050f'] };

function feltCanvas(style = 'classic') {
  const W = 2048;
  const H = 1024;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const x = c.getContext('2d');
  const k = W / (2 * R);
  const cx = W / 2;
  const bg = x.createRadialGradient(cx, 0, 100, cx, 0, W * 0.6);
  bg.addColorStop(0, FELTS[style][0]);
  bg.addColorStop(1, FELTS[style][1]);
  x.fillStyle = bg;
  x.fillRect(0, 0, W, H);
  const img = x.getImageData(0, 0, W, H);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (Math.random() - 0.5) * 12;
    img.data[i] += n;
    img.data[i + 1] += n;
    img.data[i + 2] += n;
  }
  x.putImageData(img, 0, 0);
  const gold = '#e8c35a';
  // text around an arc (centred on the dealer's edge)
  const arcText = (text, r, size, from, to) => {
    x.font = `bold ${size}px Georgia, serif`;
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    const chars = [...text];
    chars.forEach((ch, i) => {
      const a = from + ((to - from) * (i + 0.5)) / chars.length;
      x.save();
      x.translate(cx + Math.cos(a) * r * k, Math.sin(a) * r * k);
      x.rotate(a - Math.PI / 2);
      x.fillText(ch, 0, 0);
      x.restore();
    });
  };
  x.fillStyle = gold;
  arcText('BLACKJACK PAYS 3 TO 2', 1.7, 54, Math.PI * 0.8, Math.PI * 0.2);
  x.fillStyle = 'rgba(255, 255, 255, 0.75)';
  arcText('Dealer must stand on all 17s', 2.02, 34, Math.PI * 0.8, Math.PI * 0.2);
  // the insurance band
  x.strokeStyle = gold;
  x.lineWidth = 5;
  for (const r of [2.25, 2.6]) {
    x.beginPath();
    x.arc(cx, 0, r * k, Math.PI * 0.18, Math.PI * 0.82);
    x.stroke();
  }
  x.fillStyle = gold;
  arcText('✦ INSURANCE PAYS 2 TO 1 ✦', 2.425, 38, Math.PI * 0.78, Math.PI * 0.22);
  // betting circles (one, or two when you split)
  const circle = (bx, bz, label, r = 0.36) => {
    const px = cx + bx * k;
    const py = (bz - BACK_Z) * k;
    x.strokeStyle = gold;
    x.lineWidth = 6;
    x.beginPath();
    x.arc(px, py, r * k, 0, Math.PI * 2);
    x.stroke();
    x.lineWidth = 2;
    x.beginPath();
    x.arc(px, py, (r - 0.06) * k, 0, Math.PI * 2);
    x.stroke();
    x.fillStyle = 'rgba(232, 195, 90, 0.55)';
    x.font = `bold ${r < 0.3 ? 20 : 26}px Georgia, serif`;
    x.fillText(label, px, r < 0.3 ? py : py + (r + 0.08) * k);
  };
  circle(0, 1.35, 'BET');
  circle(-1.25, 1.35, '✦');
  circle(1.25, 1.35, '✦');
  circle(-0.64, 1.08, 'PAIRS', 0.2);
  circle(0.64, 1.08, '21+3', 0.2);
  for (const deg of SEAT_ANGLES) {
    if (!deg) continue; // (the middle one's the full layout, above)
    const a = (deg * Math.PI) / 180;
    circle(Math.sin(a) * 3.25, BACK_Z + Math.cos(a) * 3.25, 'BET', 0.3);
  }
  // the dealer's card box
  x.strokeStyle = 'rgba(232, 195, 90, 0.4)';
  x.setLineDash([14, 10]);
  x.strokeRect(cx - 0.9 * k, (-1.4 - BACK_Z) * k, 1.8 * k, 0.8 * k);
  return c;
}

function chipMesh(value) {
  const col = CHIP_COLORS[value] || '#888';
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d');
  x.fillStyle = col;
  x.beginPath();
  x.arc(64, 64, 64, 0, 7);
  x.fill();
  x.strokeStyle = '#fff';
  x.lineWidth = 10;
  x.setLineDash([16, 18]);
  x.beginPath();
  x.arc(64, 64, 56, 0, 7);
  x.stroke();
  x.setLineDash([]);
  x.fillStyle = value === 1 ? '#222' : '#fff';
  x.font = 'bold 34px Georgia, serif';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.fillText(value >= 1000 ? '1K' : String(value), 64, 66);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const face = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.45 });
  const side = new THREE.MeshStandardMaterial({ color: col, roughness: 0.45 });
  return new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.045, 28), [side, face, face]);
}

const MADAME_LOOK = {
  ...DEFAULT_LOOK,
  skin: '#f1c27d',
  hair: 'bun',
  hairColor: '#1c120c',
  facial: 'none',
  face: 'cool',
  build: 'slim',
  top: 'tux',
  neck: 'chain',
  glasses: 'monocle',
  shirt: '#f4f4f4',
  pants: '#1f1f24',
  shoes: '#0a0a0a',
};

export class BlackjackTable extends Stage3D {
  constructor(container, { highLimit = false } = {}) {
    // a person's field of view, not a lens (Stage3D's resize keeps coming back to this one: at 40
    // you sat with your nose in the felt)
    super(container, 62);
    const s = this.scene;
    // the room round the table: in the casino its walls, carpet and ceiling are the building's
    // (hall3d.js); this is what's in it (and, on its own, the walls too)
    s.background = new THREE.Color(0x0c0410);
    s.fog = new THREE.Fog(0x0c0410, 16, 52);
    // warm light off the room's lamps, either side of the dealer
    for (const [c, x] of [[0xffb070, -10], [0xff8a7a, 10]]) {
      const l = new THREE.PointLight(c, 22, 22, 1.5);
      l.position.set(x, 3, -6);
      s.add(l);
    }
    s.add(new THREE.HemisphereLight(0xfff2dd, 0x1a1208, 0.6));
    const key = new THREE.SpotLight(0xfff0dd, 120, 22, 0.6, 0.5, 1.2);
    key.position.set(0, 8, 2.5);
    key.target.position.set(0, TABLE_Y, -0.2);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    this.renderer.shadowMap.enabled = true;
    s.add(key, key.target);
    const warm = new THREE.PointLight(0xffb86b, 14, 16);
    warm.position.set(-4, 3, -3);
    s.add(warm);

    this.highLimit = highLimit;
    this.buildTable();
    this.buildRoom();
    this.faces = new Map(); // card textures, made once
    this.backTex = texFrom(cardBack(), this.renderer);
    this.edgeMat = new THREE.MeshStandardMaterial({ color: 0xf2efe6, roughness: 0.6 });
    this.cards = [];
    this.stacks = new Map(); // key → chip group

    this.dealer = buildAvatar(highLimit ? MADAME_LOOK : DEALER_LOOK);
    this.dealer.root.scale.setScalar(0.74);
    this.dealer.root.position.set(0, 0, -2.45);
    this.standOnFloor(this.dealer);
    s.add(this.dealer.root);
    this.bots = [];
    this.dealerEmote = null;
    this.reach = 0; // 0..1, how far the dealer's arm is out (dealing)

    // the game's view: your own eyes, sat on your stool (a person's field of view, not a lens)
    this.setSeat(0);
    this.buildStools();
    this.onFrame = null;
  }

  /** 🪑 You sat on the stool at `deg`: your eyes (the game's view), cards and bets go there. */
  setSeat(deg) {
    MY_DEG = deg;
    this.eye = mine(SEAT_EYE.clone());
    this.lookAt = mine(SEAT_LOOK.clone());
    this.camera.position.copy(this.eye);
    this.camera.lookAt(this.lookAt);
  }

  /** A stool for every seat (the middle one's gold trimmed: nearest the door). */
  buildStools() {
    const leather = new THREE.MeshStandardMaterial({ color: 0x5a0f1c, roughness: 0.55 });
    const chrome = new THREE.MeshStandardMaterial({ color: 0xd8d8de, metalness: 1, roughness: 0.25 });
    const ring = new THREE.MeshBasicMaterial({ color: 0xe8c35a, toneMapped: false });
    const h = STOOL_TOP - FLOOR_Y;
    const make = (p, mine) => {
      const g = new THREE.Group();
      const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.27, 0.1, 24), leather);
      seat.position.y = h - 0.05;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, h - 0.08, 10), chrome);
      pole.position.y = (h - 0.08) / 2;
      const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.04, 24), chrome);
      foot.position.y = 0.02;
      const rest = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.018, 6, 24), chrome);
      rest.rotation.x = Math.PI / 2;
      rest.position.y = h * 0.4;
      g.add(seat, pole, foot, rest);
      if (mine) {
        // yours: a gold trim round the seat, so you can see which one's free
        const trim = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.02, 6, 32), ring);
        trim.rotation.x = Math.PI / 2;
        trim.position.y = h;
        g.add(trim);
      }
      g.traverse((o) => o.isMesh && (o.castShadow = true));
      g.position.set(p.x, FLOOR_Y, p.z);
      this.scene.add(g);
    };
    for (const deg of SEAT_ANGLES) make(polar(SEAT_R, deg, 0), !deg);
  }

  buildTable() {
    const s = this.scene;
    const shape = new THREE.Shape();
    shape.moveTo(-R, 0);
    shape.lineTo(R, 0);
    shape.absarc(0, 0, R, 0, -Math.PI, true);
    // the felt
    const geo = new THREE.ShapeGeometry(shape, 64);
    const pos = geo.attributes.position;
    const uv = geo.attributes.uv;
    for (let i = 0; i < pos.count; i++) uv.setXY(i, (pos.getX(i) + R) / (2 * R), 1 + pos.getY(i) / R);
    const felt = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: texFrom(feltCanvas(this.highLimit ? 'highlimit' : 'classic'), this.renderer), roughness: 0.95 }));
    this.felt = felt;
    felt.rotation.x = -Math.PI / 2;
    felt.position.set(0, TABLE_Y, BACK_Z);
    felt.receiveShadow = true;
    s.add(felt);
    // wooden body under it
    const body = new THREE.Mesh(
      new THREE.ExtrudeGeometry(shape, { depth: 0.9, bevelEnabled: false, curveSegments: 48 }),
      new THREE.MeshStandardMaterial({ color: 0x3a1a0c, roughness: 0.4 })
    );
    body.rotation.x = -Math.PI / 2;
    body.position.set(0, TABLE_Y - 0.91, BACK_Z);
    s.add(body);
    // the padded leather rail around the curve, with gold trim
    const pts = [];
    for (let i = 0; i <= 64; i++) {
      const a = Math.PI + (i / 64) * Math.PI; // π..2π in shape space = the player side
      pts.push(new THREE.Vector3(Math.cos(a) * (R + 0.1), TABLE_Y + 0.07, BACK_Z - Math.sin(a) * (R + 0.1)));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const rail = new THREE.Mesh(new THREE.TubeGeometry(curve, 96, 0.17, 14), new THREE.MeshStandardMaterial({ color: 0x1a0b08, roughness: 0.35 }));
    rail.castShadow = true;
    s.add(rail);
    const trimPts = pts.map((p) => p.clone().setY(TABLE_Y + 0.005).sub(new THREE.Vector3(0, 0, 0)).multiply(new THREE.Vector3(0.975, 1, 1)));
    const trim = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(trimPts.map((p) => new THREE.Vector3(p.x, p.y, BACK_Z + (p.z - BACK_Z) * 0.975))), 96, 0.018, 6), new THREE.MeshStandardMaterial({ color: 0xe8c35a, metalness: 1, roughness: 0.25 }));
    s.add(trim);
    // the carpet, wall to wall (the casino's: one tile is 50 of the hall's units, 7.9 of ours)
    const carpetTex = texture('carpet', { repeat: [ROOM / 7.94, ROOM / 7.94] });
    carpetTex.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(ROOM, ROOM), new THREE.MeshStandardMaterial({ map: carpetTex, color: 0xd8c8c0, roughness: 1 }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = FLOOR_Y;
    floor.receiveShadow = true;
    s.add(floor);

    // the dealer's chip tray
    const trayMat = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.3, metalness: 0.4 });
    const tray = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.08, 0.5), trayMat);
    tray.position.set(0, TABLE_Y + 0.04, BACK_Z + 0.3);
    s.add(tray);
    [1000, 500, 100, 25, 5, 1, 1, 5, 25, 100].forEach((v, i) => {
      for (let k = 0; k < 2 + ((i * 7) % 3); k++) {
        const c = chipMesh(v);
        c.position.set(-0.99 + i * 0.22, TABLE_Y + 0.1 + k * 0.045, BACK_Z + 0.3);
        c.scale.setScalar(0.62);
        s.add(c);
      }
    });
    // the shoe: a leaning box of cards
    const shoe = new THREE.Group();
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.38, 0.9), new THREE.MeshStandardMaterial({ color: 0x20120a, roughness: 0.4 }));
    shoe.add(box);
    const deck = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.3, 0.8), new THREE.MeshStandardMaterial({ color: 0x7a1024, roughness: 0.6 }));
    deck.position.set(0, 0.05, 0.02);
    shoe.add(deck);
    shoe.position.set(SHOE.x, TABLE_Y + 0.2, SHOE.z - 0.15);
    shoe.rotation.set(0.2, -0.5, 0);
    shoe.castShadow = true;
    s.add(shoe);
    // discard pile on the other side
    const discard = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.22, 0.75), new THREE.MeshStandardMaterial({ color: 0x20120a, roughness: 0.4 }));
    discard.position.copy(DISCARD);
    discard.rotation.y = 0.5;
    s.add(discard);
  }

  /**
   * What hangs over the table and stands on it: a brass-and-mahogany lamp hood over the felt, lit
   * underneath, and the table's limit sign. On its own (not built into the casino) it also puts up
   * the salon's walls, ceiling and sideboard, which in the casino are the building's (hall3d.js).
   */
  buildRoom() {
    const s = this.scene;
    const mats = materialSet();
    const kit = new Kit();
    const top = FLOOR_Y + 46 * HALL_K; // the ceiling
    // the hood: a long mahogany box on brass rods, a warm diffuser underneath (out of your view
    // sat down: it's over the dealer's head, up where a real one hangs)
    const hy = 2.45;
    kit.box('wood', 3.3, 0.34, 1.0, 0, hy + 0.17, -0.35);
    kit.box('gold', 3.42, 0.07, 1.12, 0, hy, -0.35);
    kit.box('lamp', 3.1, 0.02, 0.82, 0, hy - 0.04, -0.35, 0xffe4b8);
    for (const x of [-1.2, 1.2]) kit.add('gold', new THREE.CylinderGeometry(0.012, 0.012, top - hy - 0.34, 6).translate(x, (top + hy + 0.34) / 2, -0.35));
    kit.build(s, mats);

    // the limit sign, a little lit placard by the discard tray
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 128;
    const g = c.getContext('2d');
    g.fillStyle = '#0c0a10';
    g.fillRect(0, 0, 256, 128);
    g.strokeStyle = '#e8c35a';
    g.lineWidth = 4;
    g.strokeRect(6, 6, 244, 116);
    g.fillStyle = '#e8c35a';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = 'bold 30px Georgia, serif';
    g.fillText('BLACKJACK', 128, 42);
    g.fillStyle = '#fff6e0';
    g.font = 'bold 34px Georgia, serif';
    g.fillText(this.highLimit ? '$100 – $5,000' : '$5 – $500', 128, 88);
    const placard = new THREE.Mesh(new THREE.PlaneGeometry(0.44, 0.22), new THREE.MeshBasicMaterial({ map: texFrom(c, this.renderer), toneMapped: false }));
    placard.position.set(-2.25, TABLE_Y + 0.15, -1.55);
    placard.rotation.set(-0.25, 0.45, 0);
    s.add(placard);
    const stand = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.04, 0.12), new THREE.MeshStandardMaterial({ color: 0xe8c35a, metalness: 1, roughness: 0.3 }));
    stand.position.set(-2.25, TABLE_Y + 0.02, -1.56);
    stand.rotation.y = 0.45;
    s.add(stand);

    if (this.wing) return;
    // on its own: the salon, built in the hall's units and shrunk to this room's
    const room = new THREE.Group();
    room.scale.setScalar(HALL_K);
    room.position.y = FLOOR_Y + 8 * HALL_K; // (the hall's carpet is at y = -8)
    s.add(room);
    const shell = new Kit();
    const B = ROOM / 2 / HALL_K;
    const H = 46;
    const walls = { floor: -8, h: H, theme: 'casino', cove: 0x3fa9ff, door: 22 };
    wallRun(shell, { ax: -B, az: -B, bx: B, bz: -B, n: [0, 1], keep: [[-22, 22]], ...walls });
    wallRun(shell, { ax: -B, az: B, bx: B, bz: B, n: [0, -1], gaps: [[0, 16]], ...walls });
    wallRun(shell, { ax: -B, az: -B, bx: -B, bz: B, n: [1, 0], ...walls });
    wallRun(shell, { ax: B, az: -B, bx: B, bz: B, n: [-1, 0], ...walls });
    floorAndCeiling(shell, { x0: -B, z0: -B, x1: B, z1: B, floor: -8, h: H, theme: 'casino' });
    credenza(shell, frame(0, -8, -B + 1, 0, 1), 30);
    shell.build(room, mats);
  }

  faceTex(rank, suit) {
    const k = rank + suit;
    if (!this.faces.has(k)) this.faces.set(k, texFrom(cardFace(rank, suit), this.renderer));
    return this.faces.get(k);
  }

  /** Deal a card from the shoe to `to`, face up or down. Resolves when it lands. */
  /** 👯 A friend's cards, face up in front of their stool at `deg` (codes like 'AS', '10H'), as their
   *  own browser has them: no dealing, they just are. Again with other codes: replaced. */
  showCards(key, codes, deg) {
    this.shown ??= new Map();
    for (const m of this.shown.get(key) || []) {
      this.scene.remove(m);
      m.geometry.dispose();
      m.material[2].dispose(); // (the faces' textures are shared: faceTex keeps them)
    }
    const e = this.edgeMat;
    const out = codes.map((c, i) => {
      const front = new THREE.MeshStandardMaterial({ map: this.faceTex(c.slice(0, -1), c.slice(-1)), roughness: 0.55 });
      const m = new THREE.Mesh(new THREE.BoxGeometry(CARD_W, 0.006, CARD_H), [e, e, front, e, e, e]);
      m.position.copy(SPOTS.seatCard(deg, i));
      m.rotation.set(0, SPOTS.seatRot(deg), 0);
      this.scene.add(m);
      return m;
    });
    this.shown.set(key, out);
  }

  deal(card, to, faceUp = true, rotY = 0) {
    const front = new THREE.MeshStandardMaterial({ map: this.faceTex(card.rank, card.suit), roughness: 0.55 });
    const back = new THREE.MeshStandardMaterial({ map: this.backTex, roughness: 0.55 });
    const e = this.edgeMat;
    const m = new THREE.Mesh(new THREE.BoxGeometry(CARD_W, 0.006, CARD_H), [e, e, front, back, e, e]);
    m.castShadow = true;
    m.position.copy(SHOE);
    m.rotation.set(0, -0.5, Math.PI);
    this.scene.add(m);
    const entry = { mesh: m, faceUp };
    this.cards.push(entry);
    const from = SHOE.clone();
    this.reach = 1;
    return new Promise((res) =>
      this.tween(
        0.38,
        (t) => {
          const k = 1 - Math.pow(1 - t, 3);
          m.position.lerpVectors(from, to, k);
          m.position.y += Math.sin(t * Math.PI) * 0.35;
          m.rotation.y = -0.5 * (1 - k) + rotY * k;
          m.rotation.z = faceUp ? Math.PI * (1 - k) : Math.PI;
        },
        () => {
          this.reach = 0;
          res(entry);
        }
      )
    );
  }

  /** Turn a face-down card over (the dealer's hole card). */
  flip(entry) {
    return new Promise((res) => {
      const m = entry.mesh;
      const y0 = m.position.y;
      this.tween(
        0.35,
        (t) => {
          m.rotation.z = Math.PI * (1 - t);
          m.position.y = y0 + Math.sin(t * Math.PI) * 0.25;
        },
        () => {
          entry.faceUp = true;
          res();
        }
      );
    });
  }

  /** Slide a card to a new spot (splitting a pair). */
  move(entry, to) {
    return new Promise((res) => {
      const from = entry.mesh.position.clone();
      this.tween(
        0.3,
        (t) => {
          entry.mesh.position.lerpVectors(from, to, 1 - Math.pow(1 - t, 3));
          entry.mesh.position.y += Math.sin(t * Math.PI) * 0.15;
        },
        res
      );
    });
  }

  /** Sweep every card off to the discard pile. */
  clearCards() {
    const list = this.cards;
    this.cards = [];
    if (!list.length) return Promise.resolve();
    const target = DISCARD.clone().setY(TABLE_Y + 0.3);
    return new Promise((res) => {
      const from = list.map((c) => c.mesh.position.clone());
      this.tween(
        0.45,
        (t) => {
          const k = t * t;
          list.forEach((c, i) => {
            c.mesh.position.lerpVectors(from[i], target, k);
            c.mesh.rotation.z = c.faceUp ? Math.PI * k : Math.PI;
          });
        },
        () => {
          list.forEach((c) => {
            this.scene.remove(c.mesh);
            c.mesh.geometry.dispose();
            c.mesh.material.forEach((m, i) => i >= 2 && i <= 3 && m.dispose());
          });
          res();
        }
      );
    });
  }

  /** A stack of chips worth `amount` at `at` (replaces whatever was under `key`). */
  setStack(key, amount, at) {
    this.removeStack(key);
    if (!amount) return;
    const g = new THREE.Group();
    breakdown(amount).forEach((v, i) => {
      const c = chipMesh(v);
      c.position.y = 0.025 + i * 0.047;
      c.rotation.y = Math.random() * 6;
      c.castShadow = true;
      g.add(c);
    });
    g.position.copy(at);
    this.scene.add(g);
    this.stacks.set(key, g);
  }

  removeStack(key) {
    const g = this.stacks.get(key);
    if (!g) return;
    this.scene.remove(g);
    g.traverse((o) => {
      o.geometry?.dispose();
      [].concat(o.material || []).forEach((m) => {
        m.map?.dispose();
        m.dispose();
      });
    });
    this.stacks.delete(key);
  }

  /** Stacks slide towards you (won) or off to the dealer's tray (lost), then vanish. */
  sweepStack(key, toPlayer) {
    const g = this.stacks.get(key);
    if (!g) return Promise.resolve();
    const from = g.position.clone();
    const to = toPlayer ? new THREE.Vector3(from.x * 0.6, TABLE_Y + 0.5, 3.6) : new THREE.Vector3(0, TABLE_Y + 0.1, BACK_Z + 0.3);
    return new Promise((res) =>
      this.tween(
        0.55,
        (t) => {
          g.position.lerpVectors(from, to, t * t);
          g.position.y += Math.sin(t * Math.PI) * 0.3;
        },
        () => {
          this.removeStack(key);
          res();
        }
      )
    );
  }

  /** Put a character's shoes on the carpet. */
  standOnFloor(a) {
    a.root.position.y = 0;
    a.root.updateMatrixWorld(true);
    a.root.position.y = FLOOR_Y - new THREE.Box3().setFromObject(a.root).min.y;
    a.restY = a.root.position.y;
  }

  /** Someone walks from `from` to `to` ({ x, z } on the floor) and turns to `face` (the waiter, the pit boss). */
  addPerson(look, from, to, face = 0) {
    const a = buildAvatar(look);
    a.root.scale.setScalar(0.7);
    this.standOnFloor(a);
    const f = new THREE.Vector3(from.x, a.restY, from.z);
    const t = new THREE.Vector3(to.x, a.restY, to.z);
    a.root.position.copy(f);
    this.scene.add(a.root);
    const person = { a, deg: 0, phase: Math.random() * 10, walk: null, emote: null, emoteUntil: 0 };
    this.bots.push(person);
    person.arrived = this.walk(person, f, t, face);
    return person;
  }

  /** They walk off to `to` and are gone. */
  sendAway(person, to) {
    const out = new THREE.Vector3(to.x, person.a.restY, to.z);
    return this.walk(person, person.a.root.position.clone(), out, 0).then(() => {
      this.scene.remove(person.a.root);
      disposeAvatar(person.a);
      this.bots = this.bots.filter((b) => b !== person);
    });
  }

  /** The table's mood: -5 (ice cold, blue) … +5 (on fire, orange). */
  setHeat(h) {
    const m = this.felt?.material;
    if (!m) return;
    m.emissive = new THREE.Color(h > 0 ? 0xff6a00 : 0x2a6cff);
    m.emissiveIntensity = Math.min(1, Math.abs(h) / 5) * 0.28;
    m.needsUpdate = true;
  }

  /** Another player takes the seat at `deg`: walks in from the side (or is simply there). */
  addBot(look, deg, walkIn = true) {
    const a = buildAvatar(look);
    a.root.scale.setScalar(0.68);
    this.standOnFloor(a);
    const seat = polar(SEAT_R, deg, a.restY);
    const from = polar(9.5, deg + Math.sign(deg) * 25, a.restY);
    a.root.position.copy(walkIn ? from : seat);
    const face = (deg * Math.PI) / 180 + Math.PI; // towards the middle of the table
    a.root.rotation.y = face;
    this.scene.add(a.root);
    const bot = { a, deg, phase: Math.random() * 10, walk: null, emote: null, emoteUntil: 0, seated: true };
    this.bots.push(bot);
    if (walkIn) this.walk(bot, from, seat, face);
    return bot;
  }

  /**
   * 👯 A friend's place at the seat at `deg` (others3d.js draws them): hips on the stool, facing the
   * table, or (while somebody's still sat there) stood just behind it.
   */
  seatFor(deg) {
    return { at: polar(SEAT_R, deg, STOOL_TOP + 0.03), behind: polar(5.8, deg, FLOOR_Y), face: (deg * Math.PI) / 180 + Math.PI };
  }

  /** They get up and leave. */
  removeBot(bot) {
    const out = polar(9.5, bot.deg + Math.sign(bot.deg) * 25, bot.a.restY);
    return this.walk(bot, bot.a.root.position.clone(), out, Math.atan2(out.x - bot.a.root.position.x, out.z - bot.a.root.position.z)).then(() => {
      this.scene.remove(bot.a.root);
      disposeAvatar(bot.a);
      this.bots = this.bots.filter((b) => b !== bot);
    });
  }

  walk(bot, from, to, faceAtEnd) {
    const heading = Math.atan2(to.x - from.x, to.z - from.z);
    const dur = Math.max(1.2, from.distanceTo(to) / 3.2);
    return new Promise((res) => {
      bot.walk = { from, to, heading, faceAtEnd, t: 0, dur, res };
    });
  }

  botGesture(bot, emote, secs = 2.2) {
    bot.emote = emote;
    bot.emoteUntil = this.clock.elapsedTime + secs;
  }

  botHead(bot) {
    const v = new THREE.Vector3();
    bot.a.head.getWorldPosition(v);
    return v.add(new THREE.Vector3(0, 0.62, 0));
  }

  /** The dealer does a little something: an emote name from the store, for a few seconds. */
  gesture(emote, secs = 2.5) {
    this.dealerEmote = emote;
    this.emoteUntil = this.clock.elapsedTime + secs;
  }

  /** Where a point in the room is, in px from the canvas's top-left (for the HTML labels and bubbles). */
  screen(v) {
    const p = v.clone().project(this.camera);
    const el = this.renderer.domElement;
    if (p.z > 1) return { x: -9999, y: -9999 }; // behind you (you walk round the room now)
    return { x: ((p.x + 1) / 2) * el.clientWidth, y: ((1 - p.y) / 2) * el.clientHeight };
  }

  dealerHead() {
    const v = new THREE.Vector3();
    this.dealer.head.getWorldPosition(v);
    return v.add(new THREE.Vector3(0, 0.75, 0));
  }

  update(dt, t) {
    if (this.dealerEmote && t > this.emoteUntil) this.dealerEmote = null;
    animateAvatar(this.dealer, t, { emote: this.dealerEmote });
    for (const b of this.bots) {
      const w = b.walk;
      if (w) {
        w.t = Math.min(1, w.t + dt / w.dur);
        b.a.root.position.lerpVectors(w.from, w.to, w.t);
        b.a.root.position.y = b.a.restY + Math.abs(Math.sin(w.t * w.dur * 9)) * 0.08; // a bouncy walk
        b.a.root.rotation.y = w.t < 0.9 ? w.heading : w.faceAtEnd;
        const swing = Math.sin(w.t * w.dur * 9) * 0.6;
        animateAvatar(b.a, t + b.phase);
        b.a.armL.g.rotation.x = swing;
        b.a.armR.g.rotation.x = -swing;
        if (b.a.legs?.[0]) {
          b.a.legs[0].rotation.x = swing * 0.8;
          b.a.legs[1].rotation.x = -swing * 0.8;
        }
        if (w.t >= 1) {
          b.walk = null;
          b.a.root.position.y = b.a.restY;
          b.a.root.rotation.y = w.faceAtEnd;
          b.a.legs?.forEach?.((l) => (l.rotation.x = 0));
          w.res();
        }
        continue;
      }
      if (b.emote && t > b.emoteUntil) b.emote = null;
      animateAvatar(b.a, t + b.phase, { emote: b.emote });
      // players sit on their stools (the waiter and the pit boss stay on their feet)
      if (b.seated) {
        b.a.root.position.y = STOOL_TOP + 0.03;
        b.a.legs?.forEach?.((l) => (l.rotation.x = -1.35));
      }
    }
    // reaching out to deal
    this.reachNow = (this.reachNow || 0) + ((this.reach || 0) - (this.reachNow || 0)) * Math.min(1, dt * 14);
    if (!this.dealerEmote && this.reachNow > 0.01) {
      this.dealer.armR.g.rotation.x = -1.3 * this.reachNow;
      this.dealer.armR.g.rotation.z = 0.12 + 0.35 * this.reachNow;
    }
    // keep the camera steady, with a gentle breathing drift
    this.camera.position.set(this.eye.x + Math.sin(t * 0.25) * 0.012, this.eye.y + Math.sin(t * 0.4) * 0.006, this.eye.z);
    this.camera.lookAt(this.lookAt);
    this.onFrame?.(dt, t);
  }

  dispose() {
    disposeAvatar(this.dealer);
    this.bots.forEach((b) => disposeAvatar(b.a));
    this.faces.forEach((t) => t.dispose());
    super.dispose();
  }
}
