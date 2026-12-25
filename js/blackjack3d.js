// 🃏 The blackjack room, in 3D: a half-moon table, a shoe of cards, chips, and a very smug dealer
// (built with the same character builder as you: tux, bow tie, mustache, smirk).
//
// It's built to be cheap to draw: a table with five people, a hand of cards and a pile of chips used
// to cost ~650 draws a frame (each person ~50 little meshes, every chip three, every card six, and
// a shadow pass on top). Now people are merged per moving part, every chip in the room is in one
// instanced mesh, and every card is one mesh on one sheet of card faces. Everything that's said or
// shown (totals, speech bubbles, name tags, BLACKJACK!) is a sign in the room, not HTML over it.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Stage3D, texFrom } from './kitchen3d.js';
import { Kit, materialSet, finish, CARPET_TILE, wallRun, floorAndCeiling, credenza, frame } from './decor3d.js';
import { bumpy, tiled, wear } from './roomkit.js';
import { clay } from './surface3d.js';
import { beams } from './shafts3d.js';
import { buildAvatar, animateAvatar, seeThrough, DEFAULT_LOOK } from './avatar.js';
import { applaud, bystander, carryOn, clapping, headTo, nearest, notice, watching } from './gaze.js';
import { bringIn, getRenderer } from './world.js';
import { handedOver, leaveLine, quietTurn, whenCompiled } from './compile.js';
import * as layout from './felt.js';
import { KINDS, heap, kindOf, short } from './chips.js';

const TABLE_Y = layout.TOP_Y;
const FLOOR_Y = -1.34; // where everyone's shoes are // the felt (same height as the roulette table, so the casino fits around it)
const R = 3.7; // the table's curve
// 🪑 stools round the curve: you and the other players sit (a person here is 0.67 of an avatar)
export const STOOL_TOP = FLOOR_Y + 0.62;
export const MY_STOOL = new THREE.Vector3(0, STOOL_TOP, 2.66);
// your eyes, sat up on it (head over your hips, not hunched over the rail), looking down ~21°:
// the rail's console (blackjack.js .bj-bar, at [0, -0.27, 1.8], leaning back 0.95) fits in the
// bottom of a 62° view with a little to spare, the dealer's head under the top of it
// (the numbers are in felt.js, so scripts/check-felt.mjs can see what you see: 1.95 of a person up off the stool)
const SEAT_EYE = new THREE.Vector3(...layout.EYE);
const SEAT_LOOK = new THREE.Vector3(...layout.LOOK);
const BACK_Z = layout.BACK_Z; // the dealer's straight edge
export const CARD_W = layout.CARD.w;
export const CARD_H = layout.CARD.h;
const ROOM = 16; // the room's floor, wall to wall (main.js: its box is -8 … 8)
const HALL_K = 2.35 / 14.8; // the hall's units in this room's (the casino's eye height is this room's)
const SHOE = new THREE.Vector3(layout.SHOE.x, TABLE_Y + layout.SHOE.y + 0.22, BACK_Z + layout.SHOE.z + 0.15); // (where the cards come out)
const DISCARD = new THREE.Vector3(layout.THINGS.discards[0], TABLE_Y + 0.11, BACK_Z + layout.THINGS.discards[1]);
const LID = TABLE_Y + 0.22; // the top of it
const UP = new THREE.Vector3(0, 1, 0);

// the five stools (degrees round the table from straight ahead; + is the dealer's left). Anybody sits
// on any free one: you, a regular, a friend. Same distance out as the middle one, the gold one
export const SEAT_ANGLES = layout.SEATS;
const SEAT_R = 4.56;
const polar = (r, deg, y) => {
  const a = (deg * Math.PI) / 180;
  return new THREE.Vector3(Math.sin(a) * r, y, BACK_Z + Math.cos(a) * r);
};
// 🪑 which stool you're on (blackjack.js setSeat): your eyes are the middle one's, turned round the
// dealer's edge to wherever you actually sat; your cards and bets have a layout for each (felt.js)
let MY_DEG = 0;
let SLIM = false; // 📱 …and a tall, narrow window has one of its own (BlackjackTable.resize)
const mine = (v) => {
  if (!MY_DEG) return v;
  v.z -= BACK_Z;
  v.applyAxisAngle(UP, (MY_DEG * Math.PI) / 180);
  v.z += BACK_Z;
  return v;
};
/** The top of the stool at `deg` (room units): where whoever sits there sits. */
export const stoolAt = (deg) => polar(SEAT_R, deg, STOOL_TOP);

export const MAX_HANDS = 3;

// where things go on the felt (which spot's whose: felt.js; `y` up off it)
const on = ({ x, z }, y = 0) => new THREE.Vector3(x, TABLE_Y + y, BACK_Z + z);
// (your own things know where they'd go now, should the window change shape: `again()`, for BlackjackTable.relay)
const still = (where) => Object.assign(where(), { again: () => still(where) });
const lift = (i) => 0.006 + i * 0.002;
// 🪙 …and where chips go: the middle of it, and the ways to pile them up round that (`ways`, chips.js heap()),
// all of them low enough for you to see your cards past them from the stool you're on (hands: how many you've
// got out, if it's yours: true, any number of them)
const chipsOn = (where, hands = true) => {
  const piles = where();
  const v = on({ x: 0, z: 0 });
  const c = { x: piles.reduce((a, p) => a + p.x, 0) / piles.length, z: piles.reduce((a, p) => a + p.z, 0) / piles.length };
  v.ways = layout.waysOn(MY_DEG, piles, SLIM && hands).map((w) => w.map((p) => ({ ...p, x: p.x - c.x, z: p.z - c.z })));
  v.x += c.x;
  v.z += c.z;
  v.again = () => chipsOn(where, hands);
  return v;
};
export const SPOTS = {
  dealer: (i) => new THREE.Vector3(-0.55 + i * 0.36, TABLE_Y + 0.006 + i * 0.002, -1.0),
  hand: (h, n, i) => still(() => on(layout.handAt(MY_DEG, h, n, i, SLIM), lift(i))),
  bet: (h, n) => chipsOn(() => layout.betPiles(MY_DEG, h, n, SLIM), n),
  pay: (h, n) => chipsOn(() => layout.payPiles(MY_DEG, h, n, SLIM), n), // (what a hand won, next to its bet)
  // (the sign with a hand's total)
  tag: (h, n, cards) => still(() => ((t) => Object.assign(on(t, t.y), { small: t.small }))(layout.tagAt(MY_DEG, h, n, cards, SLIM))),
  // the side bets, by your main circle (won: where they're paid), with n hands out
  side: (kind, won = false, n = 1) => chipsOn(() => layout.sidePiles(MY_DEG, kind, won, n, SLIM), n),
  myRot: () => (MY_DEG * Math.PI) / 180, // (your cards face you)
  // by your bet, as you see it from your stool: x to your right, y up, z towards you
  by: (x, y, z) => on(layout.betAt(MY_DEG, 0, 1, SLIM)).add(new THREE.Vector3(x, y, z).applyAxisAngle(UP, SPOTS.myRot())),
  // …and a thing a card's put over the table for a moment (felt.js SHOWS)
  shows: (name) => mine(new THREE.Vector3(...layout.SHOWS[name])),
  tip: () => new THREE.Vector3(0.55, TABLE_Y, -1.15),
  // whoever's on the stool at `deg`: their cards, turned to face them, their bet, what it won, their total
  seatCard: (deg, i) => on(layout.seatCardAt(deg, i), lift(i)),
  seatRot: (deg) => (deg * Math.PI) / 180,
  seatBet: (deg) => chipsOn(() => layout.seatBetPiles(deg)),
  seatPay: (deg) => chipsOn(() => layout.seatPayPiles(deg)),
  seatTag: (deg, cards) => on(layout.seatTagAt(deg, cards), 0.1),
};

const YOURS = /^(pending|bet|side-|tip)/; // the piles you put down yourself (👑)
const CHIP_CAP = 320; // chips on the table at once (every stool's bets and winnings and the dealer's tray: ~180)
const ONE_PILE = [[{ x: 0, z: 0, most: layout.MOST }]];
const money = (n) => '$' + Math.round(n).toLocaleString('en-US');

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

// ---------- 🂡 the cards: all 52 faces and the back on one sheet, painted once ----------
const SUIT_GLYPH = { S: '♠', H: '♥', D: '♦', C: '♣' };
const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const CARD_KEYS = [...'SHDC'].flatMap((s) => RANKS.map((r) => r + s)).concat('back');
const TILE_W = 192; // a card's tile on the sheet (a 256 × 358 card at ¾, 2 px in from every edge,
const TILE_H = 269; // so its border doesn't paint over the next one's corner)
const INSET = 2;
const SHEET_COLS = 10;
const SHEET_W = TILE_W * SHEET_COLS;
const SHEET_H = TILE_H * Math.ceil(CARD_KEYS.length / SHEET_COLS);

/** A card's face, in a 256 × 358 card. */
function paintFace(x, rank, suit) {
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
}

function paintBack(x) {
  x.fillStyle = '#fbfaf5';
  x.beginPath();
  x.roundRect(0, 0, 256, 358, 22);
  x.fill();
  x.fillStyle = '#7a1024';
  x.beginPath();
  x.roundRect(14, 14, 228, 330, 14);
  x.fill();
  x.save();
  x.clip();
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
  x.restore();
  x.strokeStyle = '#e8c35a';
  x.lineWidth = 5;
  x.strokeRect(26, 26, 204, 306);
  x.fillStyle = '#e8c35a';
  x.font = 'bold 44px Georgia, serif';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.fillText('SJR', 128, 179);
}

/** Paint card i of the sheet (CARD_KEYS order) into its tile. */
function paintTile(x, i) {
  const k = CARD_KEYS[i];
  x.save();
  x.translate((i % SHEET_COLS) * TILE_W + INSET, Math.floor(i / SHEET_COLS) * TILE_H + INSET);
  x.scale((TILE_W - 2 * INSET) / 256, (TILE_H - 2 * INSET) / 358);
  if (k === 'back') paintBack(x);
  else paintFace(x, k.slice(0, -1), k.slice(-1));
  x.restore();
}
const idle = (fn) => (window.requestIdleCallback ? requestIdleCallback(fn, { timeout: 3000 }) : setTimeout(() => fn(null), 60));

/** Where a card is on the sheet, in uv. */
function tileUV(i) {
  const col = i % SHEET_COLS;
  const row = Math.floor(i / SHEET_COLS);
  const u0 = (col * TILE_W + INSET) / SHEET_W;
  const u1 = ((col + 1) * TILE_W - INSET) / SHEET_W;
  const v1 = 1 - (row * TILE_H + INSET) / SHEET_H; // (the sheet's top row is the texture's top)
  const v0 = 1 - ((row + 1) * TILE_H - INSET) / SHEET_H;
  return { u0, u1, v0, v1 };
}
// the cards' white edges: a spot on the ace of spades' white border
const EDGE_UV = [(INSET + 10.5) / SHEET_W, 1 - (TILE_H / 2) / SHEET_H];

/** A box whose top face shows tile `top`, its bottom tile `bottom`, its sides the white edge. */
function sheetBox(w, h, d, top, bottom) {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv;
  const T = top == null ? null : tileUV(top);
  const B = bottom == null ? null : tileUV(bottom);
  // (BoxGeometry's faces come in the order +x, -x, +y, -y, +z, -z, four corners each)
  for (let i = 0; i < uv.count; i++) {
    const t = i >= 8 && i < 12 ? T : i >= 12 && i < 16 ? B : null;
    if (t) uv.setXY(i, t.u0 + uv.getX(i) * (t.u1 - t.u0), t.v0 + uv.getY(i) * (t.v1 - t.v0));
    else uv.setXY(i, EDGE_UV[0], EDGE_UV[1]);
  }
  g.clearGroups();
  return g;
}
const BACK = CARD_KEYS.indexOf('back');

// ---------- 🪙 the chips: every kind's face on one sheet, and every chip in one instanced mesh ----------
const FACE = 128; // a face on the sheet
const SHEET_X = 16; // …and how many of them side by side
const SHEET_Y = Math.ceil(KINDS.length / SHEET_X);
function chipSheet(gold = false) {
  const c = document.createElement('canvas');
  c.width = FACE * SHEET_X;
  c.height = FACE * SHEET_Y;
  const x = c.getContext('2d');
  KINDS.forEach(({ v, color, ink, stamp }, i) => {
    x.save();
    x.translate((i % SHEET_X) * FACE, Math.floor(i / SHEET_X) * FACE);
    x.fillStyle = gold ? '#f0b83c' : color; // (👑 or solid gold, with what it's worth in its own colour)
    x.fillRect(0, 0, FACE, FACE); // (the corners too: the chip's rim is painted from there)
    x.strokeStyle = gold ? '#fff0b4' : v < 5000 ? '#fff' : ink; // (the high ones have spots of their own)
    x.lineWidth = 10;
    x.setLineDash([16, 18]);
    x.beginPath();
    x.arc(64, 64, 56, 0, 7);
    x.stroke();
    x.setLineDash([]);
    x.fillStyle = gold ? stamp : ink;
    const text = short(v).toUpperCase();
    x.font = `bold ${text.length > 3 ? 29 : 34}px Georgia, serif`;
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.fillText(text, 64, 66);
    x.restore();
  });
  return c;
}

/** A chip, its picture anywhere on the sheet: `face` says which one, chip by chip (chipClay). */
function chipGeometry(cap) {
  const seg = 28;
  const g = new THREE.CylinderGeometry(layout.CHIP_R, layout.CHIP_R, layout.CHIP_T, seg);
  const uv = g.attributes.uv;
  const side = (seg + 1) * 2; // the rim's vertices come first, then the two faces
  for (let k = 0; k < uv.count; k++) {
    if (k < side) uv.setXY(k, 4 / FACE, 0.97);
    else uv.setXY(k, 0.02 + uv.getX(k) * 0.96, 0.02 + uv.getY(k) * 0.96);
  }
  g.clearGroups();
  g.setAttribute('face', new THREE.InstancedBufferAttribute(new Float32Array(cap * 2), 2).setUsage(THREE.DynamicDrawUsage));
  return g;
}
/** What they're made of, gold ones too: one shader, made with the room's (the roulette rack does the same). */
function chipClay(map, more) {
  const m = clay({ map, ...more });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = 'attribute vec2 face;\n' + sh.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>\n\tvMapUv = ( vMapUv + face ) / vec2( ${SHEET_X}.0, ${SHEET_Y}.0 );`);
  };
  m.customProgramCacheKey = () => 'table-chips';
  return m;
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
  // the felt's grain: a little tile of specks, repeated (not two million random numbers on the
  // frame the room is built)
  const grain = document.createElement('canvas');
  grain.width = grain.height = 128;
  const gx = grain.getContext('2d');
  const img = gx.createImageData(128, 128);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = Math.random();
    img.data[i] = img.data[i + 1] = img.data[i + 2] = n < 0.5 ? 0 : 255;
    img.data[i + 3] = Math.abs(n - 0.5) * 22;
  }
  gx.putImageData(img, 0, 0);
  x.fillStyle = x.createPattern(grain, 'repeat');
  x.fillRect(0, 0, W, H);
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
  // the betting rings (one, or two when you split): each round all the piles that could stand in it
  const ring = (piles, label, size, room = 0.045) => {
    const [p, q] = [piles[0], piles[piles.length - 1]];
    const c = { x: piles.reduce((n, o) => n + o.x, 0) / piles.length, z: piles.reduce((n, o) => n + o.z, 0) / piles.length };
    // (side by side in a row: a long one. In a triangle: round)
    const row = piles.length > 1 && piles.every((o) => Math.abs((q.x - p.x) * (o.z - p.z) - (q.z - p.z) * (o.x - p.x)) < 0.05);
    const long = row ? Math.hypot(q.x - p.x, q.z - p.z) / 2 : 0;
    const r = layout.CHIP_R + room + (row ? 0 : Math.max(...piles.map((o) => Math.hypot(o.x - c.x, o.z - c.z))));
    x.save();
    x.translate(cx + c.x * k, c.z * k);
    x.rotate(row ? Math.atan2(q.z - p.z, q.x - p.x) : 0);
    x.strokeStyle = gold;
    for (const [w, d] of [[6, 0], [2, 0.03]]) {
      x.lineWidth = w;
      x.beginPath();
      x.roundRect(-(long + r - d) * k, -(r - d) * k, (long + r - d) * 2 * k, (r - d) * 2 * k, (r - d) * k);
      x.stroke();
    }
    x.fillStyle = 'rgba(232, 195, 90, 0.55)';
    x.font = `bold ${size}px Georgia, serif`;
    x.fillText(label, 0, 0);
    x.restore();
  };
  ring(layout.betPiles(0, 0, 1), 'BET', 30);
  for (const h of [0, 1]) ring(layout.betPiles(0, h, 2), '✦', 26, 0.012);
  ring(layout.sidePiles(0, 'pairs'), 'PAIRS', 17, 0.03);
  ring(layout.sidePiles(0, 'trips'), '21+3', 20, 0.03);
  for (const deg of SEAT_ANGLES) if (deg) ring(layout.seatBetPiles(deg), '', 20); // (the middle one's the full layout, above)
  // the dealer's card box
  x.strokeStyle = 'rgba(232, 195, 90, 0.4)';
  x.setLineDash([14, 10]);
  x.strokeRect(cx - 0.9 * k, (-1.4 - BACK_Z) * k, 1.8 * k, 0.8 * k);
  return c;
}

// ---------- 🧍 people, cheap: one mesh per material per moving part ----------
// A character (avatar.js) is ~50 little meshes: eyes, ears, buttons, a mustache. Everything that
// moves together (the body, the head, an arm, a leg) is merged into one mesh per material, and the
// plain coloured bits share one material per finish, with their colour in the vertices.
const _jointInv = new THREE.Matrix4();
const _local = new THREE.Matrix4();
/** A plain coloured material (flatten puts its colour in the vertices): its finish. Null: not plain. */
function finishOf(m) {
  if (m.type !== 'MeshStandardMaterial' || m.map || m.transparent || m.alphaTest || m.wireframe || m.emissive.getHex() !== 0) return null;
  return m.metalness >= 0.5 ? 'metal' : m.roughness < 0.4 ? 'gloss' : 'matte';
}
function flatten(a, vcMat) {
  const joints = new Set([a.root, a.body, a.head, a.armL.g, a.armR.g, ...(a.held3 ? [a.held3] : []), ...(a.legs || [])]);
  const keep = new Set([a.props?.peace, a.props?.thumb].filter(Boolean)); // (emotes switch these on and off)
  a.root.updateMatrixWorld(true);
  const buckets = new Map(); // joint → key → { mat, plain, geos }
  const gone = [];
  const visit = (o, joint) => {
    if (keep.has(o) || !o.visible) return;
    if (joints.has(o)) joint = o;
    for (const c of [...o.children]) visit(c, joint);
    if (!o.isMesh || joints.has(o) || Array.isArray(o.material) || !o.geometry?.attributes.position) return;
    const m = o.material;
    if (o.isSkinnedMesh || m.userData.shared) return; // (a real person, body3d.js: one mesh as they come)
    const kind = finishOf(m);
    const plain = !!kind;
    const key = plain ? `vc|${m.side}|${kind}` : m.uuid;
    let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal' && (plain || name !== 'uv')) g.deleteAttribute(name);
    if (!g.attributes.normal) g.computeVertexNormals();
    const n = g.attributes.position.count;
    if (plain) {
      const col = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) col.set([m.color.r, m.color.g, m.color.b], i * 3);
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    } else if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    g.morphAttributes = {};
    g.clearGroups();
    _jointInv.copy(joint.matrixWorld).invert();
    _local.multiplyMatrices(_jointInv, o.matrixWorld);
    g.applyMatrix4(_local);
    if (_local.determinant() < 0) {
      // mirrored: turn the triangles back round, or they're drawn inside out
      for (const attr of Object.values(g.attributes)) {
        const s = attr.itemSize;
        const arr = attr.array;
        for (let t = 0; t < n; t += 3)
          for (let c = 0; c < s; c++) [arr[(t + 1) * s + c], arr[(t + 2) * s + c]] = [arr[(t + 2) * s + c], arr[(t + 1) * s + c]];
      }
    }
    let j = buckets.get(joint);
    if (!j) buckets.set(joint, (j = new Map()));
    let b = j.get(key);
    if (!b) j.set(key, (b = { mat: plain ? vcMat(m.side, kind) : m, geos: [] }));
    b.geos.push(g);
    gone.push(o);
  };
  visit(a.root, a.root);
  for (const o of gone) {
    o.removeFromParent();
    o.geometry.dispose();
  }
  for (const [joint, j] of buckets) {
    for (const { mat, geos } of j.values()) {
      const geo = geos.length === 1 ? geos[0] : mergeGeometries(geos, false);
      if (geos.length > 1) geos.forEach((g) => g.dispose());
      if (!geo) continue;
      geo.computeBoundingSphere();
      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = true;
      joint.add(mesh);
    }
  }
}

/** Throw a person away, but not the materials the whole table shares. */
function dropAvatar(a) {
  if (!a) return;
  whenCompiled(a.root, () =>
    a.root.traverse((o) => {
      o.skeleton?.dispose();
      if (!o.isSprite) o.geometry?.dispose(); // (every sprite in three.js shares one quad)
      for (const m of [].concat(o.material || [])) {
        if (m.userData.shared) continue;
        m.map?.dispose();
        m.dispose();
      }
    })
  );
  a.root.removeFromParent();
}

// ---------- 💬 words in the room: a canvas on a sprite, repainted only when what it says changes ----------
const FONT = 'Inter, system-ui, sans-serif';
class Tag {
  /**
   * w × h in the room's units. k: how much bigger the casino draws this room (its wing's scale). A
   * sprite only takes where it is from the wing's matrix, never its size: in the casino every word
   * came out 1/k the size (a hand's total was a speck by the cards), so it's sized up by k here.
   */
  constructor(w, h, px, py, k = 1) {
    const c = (this.canvas = document.createElement('canvas'));
    c.width = px;
    c.height = py;
    this.ctx = c.getContext('2d');
    this.tex = new THREE.CanvasTexture(c);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    this.sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex, transparent: true, depthWrite: false, toneMapped: false, fog: false }));
    this.k = k;
    this.size(w, h);
    this.sprite.visible = false;
    this.key = null;
  }
  /** How big it is in the room (w × h, the room's units). */
  size(w, h) {
    this.sprite.scale.set(w * this.k, h * this.k, 1);
  }
  paint(key, fn) {
    if (key === this.key) return;
    this.key = key;
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    fn(this.ctx, this.canvas.width, this.canvas.height);
    this.tex.needsUpdate = true;
  }
  dispose() {
    this.sprite.removeFromParent();
    this.tex.dispose();
    this.sprite.material.dispose();
  }
}

function wrap(x, text, max) {
  const lines = [];
  let line = '';
  for (const word of String(text).split(/\s+/)) {
    const next = line ? line + ' ' + word : word;
    if (line && x.measureText(next).width > max) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

/** A speech bubble, its tail towards whoever's talking (tail: -1 left, 0 down, 1 right). */
function paintBubble(x, W, H, { name, text, tail = 0, boss = false }) {
  x.font = `600 30px ${FONT}`;
  let lines = wrap(x, text, W - 70);
  if (lines.length > 3) lines = [...lines.slice(0, 2), lines.slice(2).join(' ')];
  const textW = Math.max(...lines.map((l) => x.measureText(l).width));
  x.font = `800 21px ${FONT}`;
  const nameW = name ? x.measureText(name.toUpperCase()).width : 0;
  const bw = Math.min(W - 12, Math.max(textW, nameW) + 56);
  const bh = (name ? 34 : 0) + lines.length * 36 + 28;
  const bottom = H - 36;
  const top = bottom - bh;
  const left = (W - bw) / 2;
  const tx = tail < 0 ? left + 46 : tail > 0 ? left + bw - 46 : W / 2;
  x.beginPath();
  x.roundRect(left, top, bw, bh, 26);
  x.moveTo(tx - 20, bottom - 1);
  x.lineTo(tx + tail * 34, H - 4);
  x.lineTo(tx + 20, bottom - 1);
  x.closePath();
  x.fillStyle = boss ? '#ffe9ec' : '#fffaf0';
  x.fill();
  x.lineWidth = 4;
  x.strokeStyle = boss ? '#c0182a' : 'rgba(58, 33, 6, 0.55)';
  x.stroke();
  x.fillRect(tx - 17, bottom - 5, 34, 7); // (no line across where the tail joins on)
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  let y = top + 22;
  if (name) {
    x.font = `800 21px ${FONT}`;
    x.fillStyle = boss ? '#c0182a' : '#a8741e';
    x.fillText(name.toUpperCase(), W / 2, y + 4);
    y += 34;
  }
  x.font = `600 30px ${FONT}`;
  x.fillStyle = '#1a1a1a';
  for (const l of lines) {
    x.fillText(l, W / 2, y + 14, W - 40);
    y += 36;
  }
}

/**
 * The biggest font (max px at most, min at least) `text` fits `room` px wide in, set on x. A word's
 * width grows in step with its size, so one measure says where to land (and one more checks it):
 * shrinking it a px at a time was a hundred new font sizes, 50 ms and more for a long banner.
 * Returns how wide it came out.
 */
function fitFont(x, text, weight, family, max, min, room) {
  let size = max;
  x.font = `${weight} ${size}px ${family}`;
  let w = x.measureText(text).width;
  for (let i = 0; i < 2 && w > room && size > min; i++) {
    size = Math.max(min, Math.min(size - 1, Math.floor((size * room) / w)));
    x.font = `${weight} ${size}px ${family}`;
    w = x.measureText(text).width;
  }
  return w;
}

/** A little pill: a hand's total, or somebody's name. */
function paintPill(x, W, H, text, { bg = 'rgba(10, 6, 8, 0.86)', fg = '#fff4d6', line = 'rgba(232, 195, 90, 0.6)', glow = null, weight = 800 } = {}) {
  const tw = fitFont(x, text, weight, FONT, Math.round(H * 0.5), 12, W - H * 0.7);
  const w = Math.min(W - 8, tw + H * 0.7);
  const left = (W - w) / 2;
  x.beginPath();
  x.roundRect(left, 4, w, H - 8, (H - 8) / 2);
  x.fillStyle = bg;
  x.fill();
  x.lineWidth = glow ? 6 : 3;
  x.strokeStyle = glow || line;
  x.stroke();
  x.fillStyle = fg;
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.fillText(text, W / 2, H / 2 + 1);
}

// [roughness, metalness] of the vertex-coloured materials (BlackjackTable.vcMat)
const FINISH = {
  matte: [0.75, 0],
  gloss: [0.3, 0],
  metal: [0.3, 1],
  wood: [0.38, 0.05], // the table, the lamp hood
  leather: [0.55, 0],
  chrome: [0.25, 1], // the stools' legs, the brass trim
};

/** Paint a geometry one colour, in its vertices (for the vertex-coloured materials). */
function tint(g, color) {
  const c = new THREE.Color(color);
  const n = g.attributes.position.count;
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}

/** Ready to merge with the rest: unindexed, a matrix applied, only position, normal (and colour). */
function bare(g, m, color) {
  g = g.index ? g.toNonIndexed() : g;
  for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
  if (m) g.applyMatrix4(m);
  g.clearGroups();
  return color == null ? g : tint(g, color);
}
/** The same, dressed in one of the casino's finishes ('wood', 'leather'): its uvs too, and a colour to
 *  shade it by (white: as it is). */
function clad(key, g, m, color = 0xffffff) {
  g = g.index ? g.toNonIndexed() : g;
  if (m) g.applyMatrix4(m);
  g.clearGroups();
  return tint(tiled(key, g), color);
}

const TOTAL_STYLE = {
  '': {},
  bust: { bg: '#8a1024', line: '#ff6b81' },
  bj: { bg: '#e8c35a', fg: '#2a1a03', line: '#fff4d6' },
};

/**
 * The big news, in gold (or red). Its glow is a few wide soft strokes round the letters, not a blurred
 * shadow: a 30 px blur over a 1024 px banner cost tens of ms a paint.
 */
function paintBanner(x, W, H, text, cls) {
  fitFont(x, text, 900, 'Cinzel, Georgia, serif', 150, 40, W - 70);
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.lineJoin = 'round';
  const glow = cls === 'lose' ? '255, 60, 90' : '232, 195, 90';
  for (const [w, a] of [[46, 0.1], [34, 0.18], [24, 0.32]]) {
    x.lineWidth = w;
    x.strokeStyle = `rgba(${glow}, ${a})`;
    x.strokeText(text, W / 2, H / 2);
  }
  x.lineWidth = 14;
  x.strokeStyle = 'rgba(10, 4, 8, 0.85)';
  x.strokeText(text, W / 2, H / 2);
  x.fillStyle = cls === 'win' ? '#ffdf7a' : cls === 'lose' ? '#ff8a9a' : '#fff4d6';
  x.fillText(text, W / 2, H / 2);
}

export class BlackjackTable extends Stage3D {
  /** min: the table's minimum bet (for the sign: there's no maximum) */
  constructor(container, { highLimit = false, min = 5, dealerName = 'The Dealer' } = {}) {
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
    this.min = min;
    this.tagK = this.wing?.s ?? 1; // (the words' sprites: see Tag)
    this.vc = new Map(); // the shared vertex-coloured materials people (and the furniture) are made of
    this.parts = { wood: [], hood: [], chrome: [], leather: [], glow: [], lamp: [] }; // the furniture, by finish (buildFurniture)
    this.uploads = []; // textures to hand the GPU while the browser's idle (upload())
    this.hot = !this.wing; // the room's shaders are in (see precompile)
    this.hotWaits = [];
    this.buildChips();
    this.buildCards();
    this.buildTable();
    this.buildRoom();
    this.cards = [];
    this.stacks = new Map(); // key → { at, chips }

    this.dealer = this.person(highLimit ? MADAME_LOOK : DEALER_LOOK, 0.74);
    this.dealer.root.position.x = 0;
    this.dealer.root.position.z = -2.45;
    s.add(this.dealer.root);
    this.bots = [];
    this.dealerEyes = bystander();
    this.dealerEmote = null;
    this.reach = 0; // 0..1, how far the dealer's arm is out (dealing)

    // the words: the dealer's bubble (beside his head: over it is out of your view), the hand
    // totals on the felt, and the big news over the middle of the table
    this.talkers = new Set();
    this.dealerTalk = this.talker(new THREE.Vector3(0.95, 1.0, -2.2), -1, dealerName, 1.4);
    this.totals = new Map();
    this.bannerTag = new Tag(2.6, 0.65, 1024, 256, this.tagK);
    this.bannerTag.sprite.position.set(0, TABLE_Y + 0.55, -0.35);
    this.bannerTag.sprite.renderOrder = 2;
    s.add(this.bannerTag.sprite);
    this.bannerT = -1;

    // the game's view: your own eyes, sat on your stool (a person's field of view, not a lens)
    this.setSeat(0);
    this.buildStools();
    this.buildFurniture();
    this.buildWarmup();
    this.buildCloset();
    this.firstFrames();
    this.onFrame = null;
    // the room's pictures (the felt, the carpet, the chips, the sign) go up to the GPU now, one at a
    // time while the browser's idle, not all at once on the frame you first see the room (the card
    // sheet goes once it's painted: buildCards)
    const seen = new Set([this.cardTex]);
    this.scene.traverse((o) => {
      const t = !o.isSprite && o.material?.map; // (the words are small, and mostly repainted before they're seen)
      if (!t || seen.has(t)) return;
      seen.add(t);
      this.upload(t);
    });
    if (this.wing) this.precompile();
    // the big news's lettering, ready before the first hand's over (a font's first paint is the slow one)
    this.whenHot(() => idle(() => this.prepaint()));
  }

  /** BLACKJACK! painted on the banner (and up to the GPU) while nothing's on it: the first's ready. */
  prepaint() {
    const b = this.bannerTag;
    if (this.disposed || b.key) return; // (a hand's already put something up there)
    b.paint('win|BLACKJACK!', (x, W, H) => paintBanner(x, W, H, 'BLACKJACK!', 'win'));
    this.upload(b.tex);
  }

  /** A texture to the GPU while the browser's idle (nothing waits for it: the first draw would do it anyway). */
  upload(tex) {
    this.uploads.push(tex);
    if (this.uploading) return;
    this.uploading = true;
    const step = (deadline) => {
      if (this.disposed) return;
      if (deadline && !deadline.didTimeout && deadline.timeRemaining() < 6) return idle(step);
      const t = this.uploads.shift();
      try {
        if (t) this.gl().initTexture(t);
      } catch {
        // (lost context: it'll go up when it's drawn, or never)
      }
      if (this.uploads.length) idle(step);
      else this.uploading = false;
    };
    idle(step);
  }

  /** The renderer itself (in the casino, Stage3D's is a stand-in for the casino's). */
  gl() {
    return this.wing ? getRenderer() : this.renderer;
  }

  /**
   * 👔 Everybody who might walk up later: the regulars, the waiter, the pit boss. Once the room's own
   * shaders are in, each one's tried on while the browser's idle, and one speck of each kind of stuff
   * they're made of (stubble, shades, a martini glass, a Hawaiian shirt) stays in the room, never
   * drawn. A little after the room's first drawn, their shaders are compiled in the background, one at a
   * time, in the line for the GPU. (Whoever walks up before that waits for theirs: see arrive.)
   * Then nobody walking up costs a freeze: the pit boss used to cost 800 ms, his stubble and his shades
   * compiling as he came round the table. The specks stay for good: a shader goes with the last
   * material that uses it, so without them the next regular in shades would compile it all over again.
   */
  wardrobe(looks) {
    this.toTry.push(...looks);
    const step = (deadline) => {
      if (this.disposed || !this.toTry.length) return;
      if (deadline && !deadline.didTimeout && deadline.timeRemaining() < 10) return idle(step);
      this.tryOn(this.toTry.shift());
      if (this.toTry.length) idle(step);
    };
    this.whenHot(() => idle(step));
  }

  /**
   * The closet (see wardrobe), with what's in it from the start: the plain stuff the room's
   * consoles are made of (room3d.js builds those once you're in the room: these keep their shaders
   * ready, compiled with the room's own, see precompile), and whatever's see-through on anybody.
   */
  buildCloset() {
    this.closet = new THREE.Group();
    this.closet.visible = false; // (compiled, never drawn)
    this.scene.add(this.closet);
    this.specks = new Map(); // what it's made of → a speck of it
    this.speckGeo = new THREE.BoxGeometry(0.01, 0.01, 0.01);
    // (a speck of a person is still a person: it needs a bone to hang on, or the room's first look round,
    // world.js look(), trips over it. One bone does for all of them, and every corner's on it)
    const n = this.speckGeo.attributes.position.count;
    this.speckGeo.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint8Array(n * 4), 4));
    this.speckGeo.setAttribute('skinWeight', new THREE.BufferAttribute(new Uint8Array(n * 4).map((_, i) => (i % 4 ? 0 : 255)), 4, true));
    this.speckBone = new THREE.Skeleton([new THREE.Bone()]);
    this.toTry = [];
    this.toCompile = []; // specks whose shaders nobody's asked for yet
    const plain = new THREE.Mesh(this.speckGeo, new THREE.MeshStandardMaterial({ color: 0x120a10, roughness: 0.35, metalness: 0.6 }));
    plain.castShadow = true;
    this.keepSpeck(plain);
    this.keepSpeck(new THREE.Mesh(this.speckGeo, new THREE.MeshBasicMaterial({ color: 0xe0b45c, toneMapped: false })));
    // (Crypto Kevin's shutter shades were made as he came in the door: up to 441 ms of nothing moving)
    for (const m of seeThrough()) this.keepSpeck({ type: 'Mesh', material: m, castShadow: true });
    this.toCompile = []; // (these go with the room's own)
  }

  /**
   * 🔥 In the casino: the room's shaders, compiled in the background as soon as it's built, a few
   * things a frame (putting a new shader together costs the page a few ms of its own). Till every
   * one's in, the room isn't drawn at all, not even with you stood in it: drawn a moment early, its
   * first frame waited on the slowest of them (a 160 ms freeze as you walked in from the hall). The
   * hall's own walls are round it meanwhile, and it's usually ready long before you get there.
   */
  precompile() {
    const s = this.scene;
    // (everything but the lights is put away for the frame: the lights still count, or the shadows'
    // shaders would be made for a room with none)
    const away = [];
    const back = () => {
      for (const o of away) o.visible = true;
      away.length = 0;
    };
    s.onBeforeRender = () => {
      back(); // (a frame that went wrong half way never put them back)
      if (this.hot) return;
      for (const o of s.children) if (!o.isLight && o.visible) away.push(o);
      for (const o of away) o.visible = false;
    };
    s.onAfterRender = back;
    const open = () => {
      if (this.hot || this.disposed) return;
      this.hot = true;
      for (const f of this.hotWaits.splice(0)) f();
    };
    setTimeout(open, 8000); // whatever happens, not forever (a lost context never says it's done)
    const done = new Set();
    const todo = [];
    const waits = [];
    const step = () => {
      if (this.disposed || this.hot) return;
      // (and anyone who's turned up since: the room's people are seated straight away)
      if (!todo.length) for (const o of s.children) if (!o.isLight && !done.has(o)) todo.push(o);
      todo.forEach((o) => done.add(o));
      if (todo.length) {
        waits.push(...this.compileIn(todo, 4));
        return requestAnimationFrame(step);
      }
      waits.push(...this.compileShadows());
      Promise.all(waits).then(open);
    };
    requestAnimationFrame(step);
  }
  /** Run fn once the room's shaders are in (straight away on its own: there it's drawn as it comes). */
  whenHot(fn) {
    if (this.hot) fn();
    else this.hotWaits.push(fn);
  }

  /** A speck of somebody: on the specks' one bone. */
  skinSpeck(m) {
    const speck = new THREE.SkinnedMesh(this.speckGeo, m);
    speck.bind(this.speckBone);
    return speck;
  }

  /** A speck of what `o` is made of, unless there's one already. False: there was. */
  keepSpeck(o) {
    const m = o.material;
    const sig = [o.type, m.type, m.side, m.vertexColors, !!m.map, m.transparent, m.alphaTest > 0, m.toneMapped, m.fog, !!m.emissiveMap, !!m.alphaMap, !!m.normalMap, m.flatShading, m.blending, m.userData.shared ? m.customProgramCacheKey() : ''].join('|');
    if (this.specks.has(sig)) return false;
    const speck = o.isPoints ? new THREE.Points(this.speckGeo, m) : o.isSkinnedMesh ? this.skinSpeck(m) : new THREE.Mesh(this.speckGeo, m);
    speck.castShadow = !!o.castShadow;
    speck.receiveShadow = !!o.receiveShadow;
    this.specks.set(sig, speck);
    this.closet.add(speck);
    this.toCompile.push(speck);
    return true;
  }

  /**
   * Try a look on: keep a speck of anything new it's made of (as it'll be once they're at the table:
   * see flatten), throw the rest away. Nothing's merged here, only looked at: merging a whole person
   * cost up to 44 ms, a stutter of its own.
   */
  tryOn(look) {
    const a = buildAvatar(look);
    const joints = new Set([a.root, a.body, a.head, a.armL.g, a.armR.g, ...(a.held3 ? [a.held3] : []), ...(a.legs || [])]);
    const aside = new Set([a.props?.peace, a.props?.thumb].filter(Boolean));
    const keep = new Set();
    // (as flatten goes: what's hidden or set aside stays as it is, the rest is merged)
    const visit = (o, as) => {
      as = as || aside.has(o) || !o.visible;
      for (const c of o.children) visit(c, as);
      const m = o.material;
      if (!(o.isMesh || o.isPoints) || !m || Array.isArray(m)) return;
      const merged = !as && o.isMesh && !joints.has(o) && !!o.geometry?.attributes.position && !o.isSkinnedMesh && !m.userData.shared;
      const kind = merged && finishOf(m);
      // a plain coloured bit ends up in one of the table's vertex-coloured materials
      if (kind) this.keepSpeck({ type: 'Mesh', material: this.vcMat(m.side, kind), castShadow: true });
      else if (this.keepSpeck(merged ? { type: 'Mesh', material: m, castShadow: true } : o)) keep.add(m);
    };
    visit(a.root, false);
    a.root.traverse((o) => {
      if (!o.isSprite) o.geometry?.dispose();
      for (const m of [].concat(o.material || [])) {
        if (keep.has(m) || m.userData.shared) continue;
        m.map?.dispose();
        m.dispose();
      }
    });
  }

  /**
   * Shaders for the things in `list` (taken off it as they go, for up to ms), compiled in the
   * background as the room's drawn: its lights, and in the casino its clipping (an empty render sets
   * that up first: it's part of the shader, as world.js does for a new room). Promises,
   * one a thing.
   */
  compileIn(list, ms = Infinity) {
    const r = this.gl();
    const w = this.wing;
    const was = r.clippingPlanes;
    const out = [];
    try {
      if (w) {
        r.clippingPlanes = w.planes;
        r.render(EMPTY, w.rc);
      }
      const t0 = performance.now();
      while (list.length) {
        const o = list.shift();
        if (o.parent) out.push(r.compileAsync(o, w ? w.rc : this.camera, this.scene));
        if (performance.now() - t0 > ms) break;
      }
      return out;
    } catch {
      return [];
    } finally {
      r.clippingPlanes = was;
    }
  }

  /**
   * The shadows' shaders: the lamp's shadow map is drawn with three.js's own depth material, which
   * no compile ever sees (the room's first shadow compiled it there and then: a freeze of its own). A
   * speck of it for each kind of thing that casts one here (one-sided, two-sided, a chip), compiled
   * the way the shadow pass draws: into a picture of its own (no tone mapping), unclipped, no haze.
   */
  compileShadows() {
    const r = this.gl();
    const s = this.scene;
    const depth = (side) => new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side });
    const g = (this.shadowSpecks = new THREE.Group());
    g.add(
      new THREE.Mesh(this.speckGeo, depth(THREE.BackSide)),
      new THREE.Mesh(this.speckGeo, depth(THREE.FrontSide)),
      new THREE.Mesh(this.speckGeo, depth(THREE.DoubleSide)),
      this.skinSpeck(depth(THREE.BackSide)), // (people)
      new THREE.InstancedMesh(this.speckGeo, depth(THREE.BackSide), 1)
    );
    this.shadowRT = new THREE.WebGLRenderTarget(1, 1);
    const cam = this.wing ? this.wing.rc : this.camera;
    const was = [r.getRenderTarget(), r.clippingPlanes, s.fog];
    try {
      r.setRenderTarget(this.shadowRT);
      r.clippingPlanes = [];
      r.render(EMPTY, cam);
      s.fog = null;
      return [r.compileAsync(g, cam, s)];
    } catch {
      return [];
    } finally {
      s.fog = was[2];
      r.clippingPlanes = was[1];
      r.setRenderTarget(was[0]);
    }
  }

  /** The closet's new specks: their shaders made in the background, one at a time, each in its turn (compile.js). */
  async compileCloset() {
    this.compiling = true;
    const w = this.wing;
    const who = `${w?.id ?? 'blackjack'}, the closet`;
    const rank = () => (!w || w.inside || w.near ? 2 : 1);
    try {
      while (this.toCompile.length) {
        await quietTurn(who, rank, { stop: () => this.disposed, makes: () => true });
        if (this.disposed) break;
        this.compileIn([this.toCompile.shift()]);
        handedOver(this.gl());
      }
    } finally {
      leaveLine(who);
      this.compiling = false;
    }
  }

  /**
   * 🌊 The first time the room's drawn it comes in three goes, a frame apart: the furniture, then
   * the people, then the chips, the cards and the sign. Every kind of thing drawn for the very first
   * time costs the graphics driver a moment (even with its shaders compiled), and all of them on one
   * frame was a stutter as the room came into view. A frame or two, from across the hall: nobody sees.
   */
  firstFrames() {
    this.waves = [[this.dealer.root, this.warmup], [...Object.values(this.chipIM), this.deck, this.placard]];
    for (const wave of this.waves) for (const o of wave) o.visible = false;
  }
  /**
   * 🚪 Somebody new. With the room not got ready yet they're got ready with it. After that they wait
   * outside, hidden and stood still, till the shaders of everything they've got on are in and they've
   * been drawn once (world.js bringIn): the frame they walk in on never waits for a pair of glasses.
   */
  arrive(person) {
    const { root } = person.a;
    if (!this.wing) {
      this.scene.add(root);
      return this.later(root);
    }
    const job = bringIn(this.wing, this, [root]);
    if (root.parent && root.visible) return this.later(root); // (in already, with the room's own)
    const done = () => {
      person.coming = null;
      if (person.gone) dropAvatar(person.a); // (changed their mind on the doorstep: see forget)
    };
    person.coming = job.then(done, done);
  }
  /** Someone sat down before the room's first been drawn: they come in with the people. */
  later(o) {
    if (!this.waves) return;
    o.visible = false;
    this.waves[0].push(o);
  }

  /**
   * Shaders that only turn up later (a speech bubble, a regular in a two-sided outfit) are compiled
   * with the room's (world.js compiles a new room before it draws it), from a few specks hidden in
   * the table's body. Once the room's been drawn, they go.
   */
  buildWarmup() {
    const g = (this.warmup = new THREE.Group());
    g.position.set(0, TABLE_Y - 0.5, 0);
    const box = new THREE.BoxGeometry(0.02, 0.02, 0.02);
    box.setAttribute('color', new THREE.BufferAttribute(new Float32Array(box.attributes.position.count * 3).fill(1), 3));
    for (const side of [THREE.FrontSide, THREE.DoubleSide]) g.add(new THREE.Mesh(box, this.vcMat(side, 'matte')));
    const t = new Tag(0.02, 0.02, 4, 4);
    t.sprite.visible = true;
    this.warmTag = t;
    g.add(t.sprite);
    g.children.forEach((o) => (o.frustumCulled = false)); // (drawn the first time the room is, wherever you're looking)
    this.scene.add(g);
    this.felt.onBeforeRender = () => (this.drawnOnce = true);
  }

  /**
   * The table's shared material for plain coloured things (bits of people, the furniture), by
   * finish. However many finishes, it's one shader a side: only the numbers differ.
   */
  vcMat(side, kind) {
    const key = `${side}|${kind}`;
    let m = this.vc.get(key);
    if (!m) {
      const [roughness, metalness] = FINISH[kind] || FINISH.matte;
      m = new THREE.MeshStandardMaterial({ vertexColors: true, side, roughness, metalness });
      m.userData.shared = true;
      this.vc.set(key, m);
    }
    return m;
  }

  /** A character, merged down to a handful of meshes, shoes on the carpet; a name over their head. */
  person(look, k, name = '', cls = '') {
    const a = buildAvatar(look);
    flatten(a, (side, kind) => this.vcMat(side, kind));
    a.root.scale.setScalar(k);
    this.standOnFloor(a);
    if (name) {
      const tag = new Tag(0.62, 0.155, 256, 64, this.tagK);
      const style = cls === 'boss' ? { bg: '#8a1024', fg: '#fff', line: '#ff6b81' } : cls === 'staff' ? { bg: 'rgba(20, 20, 26, 0.9)', fg: '#fff', line: 'rgba(255, 255, 255, 0.45)' } : { fg: '#ffe9a8' };
      tag.paint(name, (x, W, H) => paintPill(x, W, H, name, { ...style, weight: 700 }));
      tag.sprite.scale.multiplyScalar(1 / k); // (it's on their root, which is scaled)
      tag.sprite.position.y = 3.15;
      tag.sprite.visible = true;
      a.root.add(tag.sprite);
    }
    return a;
  }

  /** A speech bubble that stays put at `at` (where you can see it from your stool). */
  talker(at, tail, name, w = 1.15, boss = false) {
    const tag = new Tag(w, w * 0.375, 640, 240, this.tagK);
    tag.sprite.position.copy(at);
    tag.sprite.renderOrder = 1;
    this.scene.add(tag.sprite);
    const t = { tag, tail, name, boss, until: 0 };
    this.talkers.add(t);
    return t;
  }
  dropTalker(t) {
    if (!t) return;
    this.talkers.delete(t);
    t.tag.dispose();
  }

  /** Somebody says something: 'dealer', or a person from addBot / addPerson. */
  talk(who, text, ms = 2400) {
    const t = who === 'dealer' ? this.dealerTalk : who?.talk;
    if (!t || !text) return;
    t.tag.paint(`${t.name}|${text}`, (x, W, H) => paintBubble(x, W, H, { name: t.name, text, tail: t.tail, boss: t.boss }));
    t.tag.sprite.visible = true;
    t.until = performance.now() + ms;
  }

  /** The hands' totals on the felt: [{ key, text, at, cls: '' | 'bust' | 'bj', on, small }]. */
  setTotals(items) {
    const seen = new Set();
    for (const it of items) {
      let t = this.totals.get(it.key);
      if (!t) {
        t = new Tag(0.5, 0.148, 256, 76, this.tagK);
        t.sprite.renderOrder = 1;
        this.scene.add(t.sprite);
        this.totals.set(it.key, t);
      }
      const style = TOTAL_STYLE[it.cls || ''] || {};
      t.paint(`${it.text}|${it.cls}|${it.on}`, (x, W, H) => paintPill(x, W, H, it.text, { ...style, glow: it.on ? '#2de0ff' : null }));
      t.small = it.small;
      this.placeTotal(t, it.at);
      t.sprite.visible = true;
      seen.add(it.key);
    }
    for (const [k, t] of this.totals) if (!seen.has(k)) t.sprite.visible = false;
  }

  placeTotal(t, at) {
    t.at = at;
    const k = t.small || at.small ? 0.82 : 1;
    t.size(0.5 * k, 0.148 * k);
    t.sprite.position.copy(at);
  }

  /** BLACKJACK! BUST! The big news, over the middle of the table for a couple of seconds. */
  banner(text, cls = '') {
    const b = this.bannerTag;
    b.paint(`${cls}|${text}`, (x, W, H) => paintBanner(x, W, H, text, cls));
    b.sprite.visible = true;
    this.bannerT = 0;
  }

  resize() {
    super.resize();
    const slim = layout.slimIn(this.camera.aspect);
    if (slim === SLIM) return;
    SLIM = slim;
    if (this.stacks) this.relay(); // (not on the way in: there's nothing out yet)
  }
  /** 📱 You've turned your phone round: your cards, your chips and your totals go where they are in this window. */
  relay() {
    for (const { mesh, home } of this.cards) {
      if (!home?.again) continue; // (the dealer's, and everybody else's)
      home.copy(home.again()); // (one that's on its way there now comes down in the new place)
      mesh.position.copy(home);
    }
    for (const [key, st] of [...this.stacks]) if (st.home?.again && !st.going) this.setStack(key, st.amount, st.home.again());
    for (const t of this.totals.values()) if (t.at?.again) this.placeTotal(t, t.at.again());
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
    const h = STOOL_TOP - FLOOR_Y;
    const at = (p, y, rx = 0) => new THREE.Matrix4().makeRotationX(rx).setPosition(p.x, FLOOR_Y + y, p.z);
    const make = (p, mine) => {
      this.parts.leather.push(clad('leather', new THREE.CylinderGeometry(0.3, 0.27, 0.1, 24), at(p, h - 0.05)));
      this.parts.chrome.push(
        bare(new THREE.CylinderGeometry(0.035, 0.035, h - 0.08, 10), at(p, (h - 0.08) / 2), 0xd8d8de),
        bare(new THREE.CylinderGeometry(0.24, 0.26, 0.04, 24), at(p, 0.02), 0xd8d8de),
        bare(new THREE.TorusGeometry(0.2, 0.018, 6, 24), at(p, h * 0.4, Math.PI / 2), 0xd8d8de)
      );
      // yours: a gold trim round the seat, so you can see which one's free
      if (mine) this.parts.glow.push(bare(new THREE.TorusGeometry(0.3, 0.02, 6, 32), at(p, h, Math.PI / 2)));
    };
    for (const deg of SEAT_ANGLES) make(polar(SEAT_R, deg, 0), !deg);
  }

  /**
   * The furniture, merged by finish: the table's walnut (and the shoe, the tray), the lamp hood's,
   * every bit of chrome and brass (stool legs, the trim round the felt, the hood's rods), the stools'
   * leather and the table's padded rail: the hall's own walnut and oxblood leather, shaded by vertex, a
   * handful of draws. (Only the wood under
   * the lamp and the seats cast shadows: the hood would black out the felt.) What glows (your stool's
   * gold trim, the lamp's diffuser) is plain unlit colour, the same shader as the consoles' rims.
   */
  buildFurniture() {
    const FINISHES = { wood: [true, 'wood'], hood: [false, 'wood'], chrome: [false, 'chrome'], leather: [true, 'leather'] };
    const scans = { wood: wear('wood', HALL_K, { rough: 0.24 }), leather: wear('leather', HALL_K, { rough: 0.5, env: 0.5 }) };
    for (const m of Object.values(scans)) m.vertexColors = true;
    const GLOWS = { glow: 0xe8c35a, lamp: 0xffe4b8 };
    for (const [k, list] of Object.entries(this.parts)) {
      if (!list.length) continue;
      const geo = mergeGeometries(list, false);
      list.forEach((g) => g.dispose());
      const f = FINISHES[k];
      const m = new THREE.Mesh(geo, f ? scans[f[1]] ?? this.vcMat(THREE.FrontSide, f[1]) : new THREE.MeshBasicMaterial({ color: GLOWS[k], toneMapped: false }));
      m.castShadow = !!f?.[0];
      this.scene.add(m);
    }
    this.parts = null;
  }

  /**
   * The sheet of cards, and the one material every card is drawn with. The back's painted now (the
   * shoe's full of them); the 52 faces a few at a time while the browser's got nothing better to
   * do, so building the room doesn't stall on it (dealt before that? the rest are painted then).
   */
  buildCards() {
    const c = (this.sheet = document.createElement('canvas'));
    c.width = SHEET_W;
    c.height = SHEET_H;
    this.sheetCtx = c.getContext('2d');
    paintTile(this.sheetCtx, BACK);
    this.facesLeft = CARD_KEYS.map((_, i) => i).filter((i) => i !== BACK);
    this.cardTex = texFrom(c, this.renderer);
    // (rounded corners: the sheet's transparent there)
    this.cardMat = new THREE.MeshStandardMaterial({ map: this.cardTex, roughness: 0.55, alphaTest: 0.5 });
    this.cardGeos = new Map(); // one per card, made when it's first dealt (24 vertices)
    const step = (deadline) => {
      if (!this.facesLeft?.length) return;
      let n = 0;
      // (at least one a go, even when the browser never has a moment: then it's on the timeout)
      while (this.facesLeft.length && (n < 1 || (deadline ? deadline.timeRemaining() > 2 : n < 6))) {
        paintTile(this.sheetCtx, this.facesLeft.shift());
        n++;
      }
      if (this.facesLeft.length) idle(step);
      else {
        this.cardTex.needsUpdate = true;
        this.upload(this.cardTex);
      }
    };
    idle(step);
  }
  /** Every face on the sheet, now (a card's being dealt). */
  paintFaces() {
    if (!this.facesLeft?.length) return;
    while (this.facesLeft.length) paintTile(this.sheetCtx, this.facesLeft.shift());
    this.cardTex.needsUpdate = true;
  }
  cardGeo(card) {
    const k = card.rank + card.suit;
    let g = this.cardGeos.get(k);
    if (!g) this.cardGeos.set(k, (g = sheetBox(CARD_W, 0.006, CARD_H, CARD_KEYS.indexOf(k), BACK)));
    return g;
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
    const felt = new THREE.Mesh(geo, bumpy(new THREE.MeshStandardMaterial({ map: texFrom(feltCanvas(this.highLimit ? 'highlimit' : 'classic'), this.renderer), roughness: 0.92 }), 'carpet', [(2 * R) / (4 * HALL_K), R / (4 * HALL_K)], 0.22)); // (the roulette table's own weave)
    this.felt = felt;
    felt.rotation.x = -Math.PI / 2;
    felt.position.set(0, TABLE_Y, BACK_Z);
    felt.receiveShadow = true;
    s.add(felt);

    // the wooden body, the dealer's tray, the shoe and the discard box: walnut, dark and polished, so
    // one mesh, shaded by vertex (buildFurniture). The rail's padded: it goes with the stools' leather
    const add = (g, color, m) => this.parts.wood.push(clad('wood', g, m, color));
    const put = (x, y, z, rx = 0, ry = 0) => new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, 0)).setPosition(x, y, z);
    add(new THREE.ExtrudeGeometry(shape, { depth: 0.9, bevelEnabled: false, curveSegments: 48 }), 0xffffff, put(0, TABLE_Y - 0.91, BACK_Z, -Math.PI / 2));
    const pts = [];
    for (let i = 0; i <= 64; i++) {
      const a = Math.PI + (i / 64) * Math.PI; // π..2π in shape space = the player side
      pts.push(new THREE.Vector3(Math.cos(a) * (R + 0.1), TABLE_Y + 0.07, BACK_Z - Math.sin(a) * (R + 0.1)));
    }
    this.parts.leather.push(clad('leather', new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 96, 0.17, 14), null, 0xa89088));
    add(new THREE.BoxGeometry(2.2, 0.08, 0.5), 0x8c8c8c, put(0, TABLE_Y + 0.04, BACK_Z + 0.3));
    // the shoe: a leaning box of cards (the cards in it are real ones, on the card sheet)
    const { x: sx, y: sy, z: sz, w: sw, h: sh, d: sd, tilt, turn } = layout.SHOE;
    const shoe = put(sx, TABLE_Y + sy, BACK_Z + sz, tilt, turn);
    add(new THREE.BoxGeometry(sw, sh, sd), 0xb0a49c, shoe);
    // …on its shelf: a leaf of the table's own wood behind the dealer's edge, a bracket under it, and a
    // foot that holds the back of the shoe up
    add(new THREE.BoxGeometry(1.06, 0.1, 0.88), 0xffffff, put(sx, TABLE_Y - 0.054, BACK_Z - 0.44));
    add(new THREE.BoxGeometry(0.72, 0.3, 0.5), 0xffffff, put(sx, TABLE_Y - 0.25, BACK_Z - 0.25));
    add(new THREE.BoxGeometry(0.5, 0.1, 0.14), 0xb0a49c, put(sx - Math.sin(turn) * 0.36, TABLE_Y + 0.046, BACK_Z + sz - Math.cos(turn) * 0.36, 0, turn));
    add(new THREE.BoxGeometry(0.55, 0.22, 0.75), 0xb0a49c, put(DISCARD.x, DISCARD.y, DISCARD.z, 0, layout.SWEPT.turn));
    const deck = new THREE.Mesh(sheetBox(0.52, 0.3, 0.8, BACK, BACK).applyMatrix4(new THREE.Matrix4().makeTranslation(0, 0.05, 0.02).premultiply(shoe)), this.cardMat);
    s.add(deck);
    this.deck = deck;
    // the gold trim round the felt
    const trimPts = pts.map((p) => new THREE.Vector3(p.x * 0.975, TABLE_Y + 0.005, BACK_Z + (p.z - BACK_Z) * 0.975));
    this.parts.chrome.push(bare(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(trimPts), 96, 0.018, 6), null, 0xe8c35a));
    // the carpet, wall to wall (the hall's own, same size: it's one floor through the archway)
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(ROOM, ROOM), finish('carpet', { repeat: ROOM / (CARPET_TILE * HALL_K) }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = FLOOR_Y;
    floor.receiveShadow = true;
    s.add(floor);

    // the dealer's chip tray, stacked by colour
    [100000, 25000, 5000, 1000, 500, 100, 25, 5, 1, 25].forEach((v, i) => {
      const n = 3 + ((i * 7) % 3);
      this.newStack([{ x: 0, z: 0, chips: Array(n).fill(v) }], new THREE.Vector3(-0.99 + i * 0.22, TABLE_Y + 0.08, BACK_Z + 0.3), { s: 0.78, spin: false });
    });
  }

  /**
   * What hangs over the table and stands on it: a brass-and-mahogany lamp hood over the felt, lit
   * underneath, and the table's limit sign. On its own (not built into the casino) it also puts up
   * the salon's walls, ceiling and sideboard, which in the casino are the building's (hall3d.js).
   */
  buildRoom() {
    const s = this.scene;
    const top = FLOOR_Y + 46 * HALL_K; // the ceiling
    // the hood: a long mahogany box on brass rods, a warm diffuser underneath (out of your view
    // sat down: it's over the dealer's head, up where a real one hangs). Merged with the rest of
    // the furniture (buildFurniture)
    const hy = 2.45;
    const box = (w, h, d, y) => new THREE.BoxGeometry(w, h, d).translate(0, y, -0.35);
    this.parts.hood.push(clad('wood', box(3.3, 0.34, 1.0, hy + 0.17), null));
    this.parts.chrome.push(bare(box(3.42, 0.07, 1.12, hy), null, 0xd9ab52));
    this.parts.lamp.push(bare(box(3.1, 0.02, 0.82, hy - 0.04), null));
    for (const x of [-1.2, 1.2]) this.parts.chrome.push(bare(new THREE.CylinderGeometry(0.012, 0.012, top - hy - 0.34, 6).translate(x, (top + hy + 0.34) / 2, -0.35), null, 0xd9ab52));

    // …and the light under it, in the air: out a good way over the felt, so it's never on your cards
    s.add(beams([-1, 0, 1].map((x) => ({ from: [x, hy - 0.06, -0.35], to: [x * 1.12, 1.0, -0.3], r0: 0.45, r1: 0.9, color: 0xffd9a0, k: 0.18, fade: 0.75, edge: 0.6 }))));

    // the limit sign, a little lit placard on the discard box: the table's real limits (a minimum,
    // and no maximum: bet the house if you've got it), the minimum big enough to read across the table
    const c = document.createElement('canvas');
    c.width = 416;
    c.height = 256;
    const g = c.getContext('2d');
    g.fillStyle = '#0c0a10';
    g.fillRect(0, 0, 416, 256);
    g.strokeStyle = '#e8c35a';
    g.lineWidth = 6;
    g.strokeRect(10, 10, 396, 236);
    g.fillStyle = '#e8c35a';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = 'bold 48px Georgia, serif';
    g.fillText(this.highLimit ? 'HIGH LIMIT' : 'BLACKJACK', 208, 55, 368);
    g.fillStyle = '#fff6e0';
    g.font = 'bold 86px Georgia, serif';
    g.fillText(`${money(this.min)} MIN`, 208, 133, 368);
    g.fillStyle = 'rgba(255, 246, 224, 0.75)';
    g.font = 'bold 36px Georgia, serif';
    g.fillText('NO MAXIMUM', 208, 209, 368);
    // its foot, its gold back and its face all stand where felt.js says (so none's ever left behind)
    const [sx, sz, sw, sd, turned] = layout.THINGS.sign;
    const foot = new THREE.Matrix4().makeRotationY(THREE.MathUtils.degToRad(turned)).setPosition(sx, LID, BACK_Z + sz);
    const board = foot.clone().multiply(new THREE.Matrix4().makeRotationX(-0.25).setPosition(0, 0.03, 0)); // (leaning back)
    this.parts.chrome.push(
      bare(new THREE.BoxGeometry(sw, 0.04, sd).translate(0, 0.02, 0), foot, 0xe8c35a),
      bare(new THREE.BoxGeometry(sw, 0.34, 0.02).translate(0, 0.17, 0), board, 0xe8c35a)
    );
    const face = new THREE.PlaneGeometry(sw - 0.02, 0.32).translate(0, 0.17, 0.016).applyMatrix4(board);
    const placard = new THREE.Mesh(face, new THREE.MeshBasicMaterial({ userData: { shine: 0 }, map: texFrom(c, this.renderer), toneMapped: false }));
    s.add(placard);
    this.placard = placard;

    if (this.wing) return;
    // on its own: the salon, built in the hall's units and shrunk to this room's
    const mats = materialSet();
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

  // ---------- chips ----------
  buildChips() {
    this.chipIM = {}; // plain, and (once you've the touch) gold
    this.chipMesh('plain', chipClay(texFrom(chipSheet(), this.renderer), { roughness: 0.45 }), CHIP_CAP);
  }
  /** Every chip on the table (of plain clay, or of gold) in one draw, whatever it's worth. */
  chipMesh(name, mat, cap) {
    const im = new THREE.InstancedMesh(chipGeometry(cap), mat, cap);
    im.count = 0;
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    im.frustumCulled = false; // (the chips slide all over the table: bounds worked out once would go stale)
    im.castShadow = im.receiveShadow = true;
    im.userData.owners = [];
    this.scene.add(im);
    this.chipIM[name] = im;
  }
  /** 👑 Midas Touch: the chips you put down are solid gold (off the same kind of sheet: the same shader). */
  gild(on) {
    this.gold = on;
    if (on && !this.chipIM.gold) {
      const map = texFrom(chipSheet(true), this.renderer);
      this.upload(map);
      this.chipMesh('gold', chipClay(map, { roughness: 0.26, metalness: 0.85 }), 128);
    }
    for (const [key, st] of [...this.stacks]) if (YOURS.test(key) && st.amount) this.setStack(key, st.amount, st.home);
  }
  chipIn(c) {
    const im = this.chipIM[c.im];
    if (!im || im.count >= im.instanceMatrix.count) return false;
    c.slot = im.count++;
    im.userData.owners[c.slot] = c;
    this.chipFace(c);
    return true;
  }
  /** What's printed on it. */
  chipFace(c) {
    const { face } = this.chipIM[c.im].geometry.attributes;
    const i = kindOf(c.v);
    face.setXY(c.slot, i % SHEET_X, SHEET_Y - 1 - Math.floor(i / SHEET_X)); // (the sheet's top row is the texture's top)
    face.needsUpdate = true;
  }
  chipOut(c) {
    const im = this.chipIM[c.im];
    const last = --im.count;
    const owners = im.userData.owners;
    if (c.slot !== last) {
      // the last chip takes the empty slot
      im.getMatrixAt(last, _m);
      im.setMatrixAt(c.slot, _m);
      owners[c.slot] = owners[last];
      owners[c.slot].slot = c.slot;
      this.chipFace(owners[c.slot]);
    }
    owners[last] = null;
    c.slot = -1;
    im.instanceMatrix.needsUpdate = true;
  }
  /** Chips in piles (chips.js heap(): [{ x, z, chips }], bottom first) round `at`, `s` how big they are. */
  newStack(piles, at, { s = 1, spin = true, gold = false } = {}) {
    const st = { at: at.clone(), chips: [] };
    for (const p of piles) {
      p.chips.forEach((v, i) => {
        const c = { v, im: gold ? 'gold' : 'plain', slot: -1, x: p.x, y: 0.003 + (layout.CHIP_T / 2 + i * layout.CHIP_UP) * s, z: p.z, rot: spin ? Math.random() * 6 : 0, s };
        if (this.chipIn(c)) st.chips.push(c);
      });
    }
    this.placeStack(st);
    return st;
  }
  placeStack(st) {
    for (const c of st.chips) {
      _q.setFromAxisAngle(UP, c.rot);
      _m.compose(_p.set(st.at.x + c.x, st.at.y + c.y, st.at.z + c.z), _q, _s.setScalar(c.s));
      const im = this.chipIM[c.im];
      im.setMatrixAt(c.slot, _m);
      im.instanceMatrix.needsUpdate = true;
    }
  }

  /** 👯 A friend's cards, face up in front of their stool at `deg` (codes like 'AS', '10H'), as their
   *  own browser has them: no dealing, they just are. Again with other codes: replaced. (Off the card
   *  sheet like every other card: no new material, no new shader.) */
  showCards(key, codes, deg) {
    this.shown ??= new Map();
    for (const m of this.shown.get(key) || []) this.scene.remove(m); // (the shapes are the sheet's: kept)
    if (codes.length) this.paintFaces();
    const out = codes.map((c, i) => {
      const m = new THREE.Mesh(this.cardGeo({ rank: c.slice(0, -1), suit: c.slice(-1) }), this.cardMat);
      m.position.copy(SPOTS.seatCard(deg, i));
      m.rotation.set(0, SPOTS.seatRot(deg), 0);
      this.scene.add(m);
      return m;
    });
    this.shown.set(key, out);
  }

  /** Deal a card from the shoe to `to`, face up or down. Resolves when it lands. */
  deal(card, to, faceUp = true, rotY = 0) {
    this.paintFaces();
    const m = new THREE.Mesh(this.cardGeo(card), this.cardMat);
    // (no shadow: a card's is a sliver, and casting one takes a shader of its own, compiled mid-hand)
    m.position.copy(SHOE);
    m.rotation.set(0, -0.5, Math.PI);
    this.scene.add(m);
    const entry = { mesh: m, faceUp, home: to };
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

  /** 🪞 A loose sleeve: the face-down card's edge comes up, and for a second or two you can read it. */
  peek(entry) {
    const m = entry?.mesh;
    if (!m || entry.faceUp) return Promise.resolve();
    const y0 = m.position.y;
    m.rotation.order = 'YXZ'; // (up on its edge, then round to whichever stool you're on)
    const up = (t) => (t < 0.2 ? t / 0.2 : t > 0.84 ? (1 - t) / 0.16 : 1);
    return new Promise((res) =>
      this.tween(
        2.6,
        (t) => {
          const k = up(t) ** 2 * (3 - 2 * up(t));
          m.rotation.x = -1.2 * k;
          m.position.y = y0 + (CARD_H * 0.5 + 0.04) * Math.sin(1.2 * k);
          m.rotation.y = (SPOTS.myRot() * 0.7 + Math.sin(t * 9) * 0.07) * k; // (that's the light, running across it)
        },
        () => {
          m.rotation.x = m.rotation.y = 0;
          m.rotation.order = 'XYZ';
          m.position.y = y0;
          res();
        }
      )
    );
  }

  /** Slide a card to a new spot (splitting a pair). */
  move(entry, to) {
    entry.home = to;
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

  /** Sweep every card off to the discard pile, squaring up with the box on the way (the sign's at the back of it). */
  clearCards() {
    const list = this.cards;
    this.cards = [];
    if (!list.length) return Promise.resolve();
    const target = on(layout.SWEPT, 0.3);
    return new Promise((res) => {
      const from = list.map((c) => c.mesh.position.clone());
      const yaw = list.map((c) => c.mesh.rotation.y);
      // (the short way round: a card's the same either way up)
      const turn = yaw.map((y) => ((d) => d - Math.PI * Math.round(d / Math.PI))(layout.SWEPT.turn - y));
      this.tween(
        0.45,
        (t) => {
          const k = t * t;
          list.forEach((c, i) => {
            c.mesh.position.lerpVectors(from[i], target, k);
            c.mesh.rotation.y = yaw[i] + turn[i] * k;
            c.mesh.rotation.z = c.faceUp ? Math.PI * k : Math.PI;
          });
        },
        () => {
          list.forEach((c) => this.scene.remove(c.mesh)); // (the card's shape is kept for the next time it's dealt)
          res();
        }
      );
    });
  }

  /** Chips worth `amount` at `at` (one of SPOTS: it knows how they may be piled up there; replaces whatever was under `key`). */
  setStack(key, amount, at) {
    this.removeStack(key);
    if (!amount) return;
    const st = this.newStack(heap(amount, at.ways ?? ONE_PILE), at, { gold: this.gold && YOURS.test(key) });
    st.amount = amount;
    st.home = at; // (where it was put: st.at slides)
    this.stacks.set(key, st);
  }

  removeStack(key) {
    const st = this.stacks.get(key);
    if (!st) return;
    for (const c of st.chips) this.chipOut(c);
    this.stacks.delete(key);
  }

  /** Stacks slide towards you (won) or off to the dealer's tray (lost), then vanish. */
  sweepStack(key, toPlayer) {
    const st = this.stacks.get(key);
    if (!st) return Promise.resolve();
    st.going = true;
    const from = st.at.clone();
    const to = toPlayer ? new THREE.Vector3(from.x * 0.6, TABLE_Y + 0.5, 3.6) : new THREE.Vector3(0, TABLE_Y + 0.1, BACK_Z + 0.3);
    return new Promise((res) =>
      this.tween(
        0.55,
        (t) => {
          if (this.stacks.get(key) !== st) return; // (replaced meanwhile)
          st.at.lerpVectors(from, to, t * t);
          st.at.y += Math.sin(t * Math.PI) * 0.3;
          this.placeStack(st);
        },
        () => {
          if (this.stacks.get(key) === st) this.removeStack(key);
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

  /**
   * Someone walks from `from` to `to` ({ x, z } on the floor) and turns to `face` (the waiter, the
   * pit boss). They talk into a bubble between them and the table, where you'll see it sat down.
   */
  addPerson(look, from, to, face = 0, { name = '', cls = 'staff' } = {}) {
    const a = this.person(look, 0.7, name, cls);
    const f = new THREE.Vector3(from.x, a.restY, from.z);
    const t = new THREE.Vector3(to.x, a.restY, to.z);
    a.root.position.copy(f);
    const side = Math.sign(to.x) || 1;
    const person = { a, eyes: bystander(), deg: 0, phase: Math.random() * 10, walk: null, emote: null, emoteUntil: 0 };
    person.talk = this.talker(new THREE.Vector3(side * 0.85, 0.5, 0.6), side, name, 1.15, cls === 'boss');
    this.bots.push(person);
    this.arrive(person);
    person.arrived = this.walk(person, f, t, face);
    return person;
  }

  /** They walk off to `to` and are gone. */
  sendAway(person, to) {
    const out = new THREE.Vector3(to.x, person.a.restY, to.z);
    return this.walk(person, person.a.root.position.clone(), out, 0).then(() => this.forget(person));
  }

  forget(person) {
    if (person.coming) person.gone = true; // (their shaders are being made: they go once that's done)
    else dropAvatar(person.a);
    this.dropTalker(person.talk);
    person.talk = null;
    this.bots = this.bots.filter((b) => b !== person);
  }

  /** The table's mood: -5 (ice cold, blue) … +5 (on fire, orange). */
  setHeat(h) {
    const m = this.felt?.material;
    if (!m) return;
    m.emissive.set(h > 0 ? 0xff6a00 : 0x2a6cff); // (just uniforms: no new shader)
    m.emissiveIntensity = Math.min(1, Math.abs(h) / 5) * 0.28;
  }

  /** Another player takes the seat at `deg`: walks in from the side (or is simply there). */
  addBot(look, deg, walkIn = true, name = '') {
    const a = this.person(look, 0.68, name);
    const seat = polar(SEAT_R, deg, a.restY);
    const from = polar(9.5, deg + Math.sign(deg) * 25, a.restY);
    a.root.position.copy(walkIn ? from : seat);
    const face = (deg * Math.PI) / 180 + Math.PI; // towards the middle of the table
    a.root.rotation.y = face;
    const bot = { a, eyes: bystander(), deg, phase: Math.random() * 10, walk: null, emote: null, emoteUntil: 0, seated: true };
    // their words: over the felt in front of them (they're beside you, out of the corner of your
    // eye), the far seat's a little higher than the near one's so two on one side don't collide
    bot.talk = this.talker(polar(2.3, deg, TABLE_Y + (Math.abs(deg) > 70 ? 1.38 : 0.86)), Math.sign(deg), name);
    this.bots.push(bot);
    this.arrive(bot);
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
    return this.walk(bot, bot.a.root.position.clone(), out, Math.atan2(out.x - bot.a.root.position.x, out.z - bot.a.root.position.z)).then(() => this.forget(bot));
  }

  walk(bot, from, to, faceAtEnd) {
    const heading = Math.atan2(to.x - from.x, to.z - from.z);
    const dur = Math.max(1.2, from.distanceTo(to) / 3.2);
    return new Promise((res) => {
      bot.walk = { from, to, heading, faceAtEnd, t: 0, dur, res };
    });
  }

  /** 👀 Your lights go down ('dim'), you take a card ('clap'), it's over: whoever's at the table (gaze.js). */
  watchYou(phase, secs) {
    const all = [{ a: this.dealer, eyes: this.dealerEyes }, ...this.bots];
    if (phase === 'dim') for (const p of all) notice(p.eyes, secs);
    else if (phase === 'over') for (const p of all) carryOn(p.eyes);
    else for (const p of nearest(all.slice(all.length > 1 ? 1 : 0), this.myEyes(), 2, (o) => o.a.root.position)) applaud(p.eyes, secs);
  }
  /** Your eyes, in the room's own coordinates. (In the casino only that camera's matrix is kept: world.js drawWing) */
  myEyes() {
    return (this.eyesAt ??= new THREE.Vector3()).setFromMatrixPosition((this.wing?.rc ?? this.camera).matrixWorld);
  }
  /** …and that's what it looks like, on top of whatever they're up to. */
  glance(a, eyes, emote, dt, t) {
    const k = watching(eyes, dt);
    if (k > 0 && !/dab|flex|facepalm/.test(emote ?? '')) {
      const me = this.myEyes(), at = a.root.position;
      headTo(a, Math.atan2(me.x - at.x, me.z - at.z) - a.root.rotation.y, k);
    }
    if (eyes.clap > 0) clapping(a, t, eyes.clap);
  }

  botGesture(bot, emote, secs = 2.2) {
    bot.emote = emote;
    bot.emoteUntil = this.clock.elapsedTime + secs;
  }

  /** The dealer does a little something: an emote name from the store, for a few seconds. */
  gesture(emote, secs = 2.5) {
    this.dealerEmote = emote;
    this.emoteUntil = this.clock.elapsedTime + secs;
  }

  update(dt, t) {
    // 🌊 the room's first frames: the rest of it, a frame at a time (see firstFrames)
    if (this.drawnOnce && this.waves) {
      for (const o of this.waves.shift()) o.visible = true;
      if (!this.waves.length) this.waves = null;
    }
    // the shaders are in, and the warm-up specks have been drawn: they can go
    if (this.warmup && this.drawnOnce && !this.waves) {
      this.warmup.removeFromParent();
      this.warmup.children[0].geometry.dispose(); // (the specks' one box)
      this.warmTag.dispose();
      this.warmup = this.warmTag = null;
      this.felt.onBeforeRender = () => {};
      this.drawnAt = t;
    }
    // 👔 the closet's new shaders, a moment after the room's first drawn (not on top of its first frames)
    if (this.toCompile.length && !this.compiling && this.drawnAt != null && t - this.drawnAt > 1.5) this.compileCloset();
    if (this.dealerEmote && t > this.emoteUntil) this.dealerEmote = null;
    animateAvatar(this.dealer, t, { emote: this.dealerEmote });
    this.glance(this.dealer, this.dealerEyes, this.dealerEmote, dt, t);
    for (const b of this.bots) {
      if (b.coming) continue; // (not in yet: they set off once you can see them)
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
      this.glance(b.a, b.eyes, b.emote, dt, t + b.phase);
      // players sit on their stools (the waiter and the pit boss stay on their feet)
      if (b.seated) {
        b.a.root.position.y = STOOL_TOP + 0.03;
        b.a.legs?.forEach?.((l) => (l.rotation.x = -1.35));
      }
    }
    // speech bubbles run out
    const now = performance.now();
    for (const tk of this.talkers) if (tk.tag.sprite.visible && now > tk.until) tk.tag.sprite.visible = false;
    // the big news pops up, sits there, and fades
    if (this.bannerT >= 0) {
      const bt = (this.bannerT += dt);
      const sp = this.bannerTag.sprite;
      const k = Math.min(1, bt / 0.35);
      const pop = 1 + 2.2 * Math.pow(k - 1, 3) + 1.2 * Math.pow(k - 1, 2); // (a little overshoot)
      this.bannerTag.size(2.6 * (0.6 + 0.4 * pop), 0.65 * (0.6 + 0.4 * pop));
      sp.material.opacity = bt < 0.2 ? bt / 0.2 : bt > 1.65 ? Math.max(0, (1.9 - bt) / 0.25) : 1;
      if (bt > 1.9) {
        sp.visible = false;
        this.bannerT = -1;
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
    this.disposed = true; // (stop trying things on, uploading, compiling)
    this.facesLeft = null; // (stop painting)
    dropAvatar(this.dealer);
    [...this.bots].forEach((b) => this.forget(b));
    // (sprites out of the scene first: Stage3D would throw away the quad every sprite shares)
    for (const tk of [...this.talkers]) this.dropTalker(tk);
    this.totals.forEach((t) => t.dispose());
    this.bannerTag.dispose();
    this.warmTag?.dispose();
    this.shadowSpecks?.children.forEach((o) => {
      o.material.dispose();
      if (o.isInstancedMesh) o.dispose();
    });
    this.shadowRT?.dispose();
    this.speckBone.dispose(); // (and the little picture its bone's kept in)
    for (const c of this.cards) this.scene.remove(c.mesh);
    this.cardGeos.forEach((g) => g.dispose());
    Object.values(this.chipIM).forEach((im) => im.dispose());
    this.vc.forEach((m) => m.dispose());
    super.dispose();
  }
}

const _m = new THREE.Matrix4();
const EMPTY = new THREE.Scene(); // (compileCloset)
const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
