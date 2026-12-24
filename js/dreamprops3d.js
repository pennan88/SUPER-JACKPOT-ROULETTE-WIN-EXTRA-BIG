// 🌀 What the blackout dream (dream3d.js) is furnished with: chips, cards and dice that tumble through
// the sky, clouds to walk on, a martini, Dave's head on a string. The casino's things, as you'd remember
// them after nine drinks: every one's a proper object, just the wrong size and in the wrong place.
//
// Geometry only: whatever's of one stuff is one geometry with its colours in it, so it's a draw each.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { blockText } from './letters3d.js';
import { bust } from './busts3d.js';

const TAU = Math.PI * 2;
const _c = new THREE.Color();
const V = (x, y, z) => new THREE.Vector3(x, y, z);

/** [[geometry, colour], …] as one geometry with a colour per vertex. */
export function painted(list) {
  const parts = list.map(([geo, colour]) => {
    const g = geo.index ? geo.toNonIndexed() : geo;
    if (g !== geo) geo.dispose();
    g.deleteAttribute('uv');
    _c.set(colour);
    const n = g.attributes.position.count;
    const a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) a.set([_c.r, _c.g, _c.b], i * 3);
    return g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  });
  const g = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  g.computeBoundingSphere();
  return g;
}
const lathe = (pts, n = 32) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), n);

// ---------- 🪙 a chip, half a unit across the middle: its clay (coloured by whoever throws it)… ----------
export const chipClay = () => painted([[lathe([[0, 0.065], [0.4, 0.065], [0.42, 0.075], [0.47, 0.075], [0.5, 0.05], [0.5, -0.05], [0.47, -0.075], [0.42, -0.075], [0.4, -0.065], [0, -0.065]].reverse(), 40), 0xffffff]]);
// …and what's let into it: six blocks round the edge, a gold ring and a gold star each side
export function chipInlay() {
  const list = [];
  for (let i = 0; i < 6; i++) list.push([new THREE.BoxGeometry(0.1, 0.156, 0.16).translate(0.456, 0, 0).rotateY((i / 6) * TAU), 0xfff6e2]);
  const star = new THREE.Shape(Array.from({ length: 10 }, (_, i) => new THREE.Vector2(Math.cos((i / 10) * TAU) * (i % 2 ? 0.085 : 0.2), Math.sin((i / 10) * TAU) * (i % 2 ? 0.085 : 0.2))));
  for (const s of [-1, 1]) {
    list.push([new THREE.TorusGeometry(0.3, 0.014, 6, 36).rotateX(Math.PI / 2).translate(0, s * 0.066, 0), 0xf0bf4a]);
    list.push([new THREE.ExtrudeGeometry(star, { depth: 0.02, bevelEnabled: false }).rotateX((-s * Math.PI) / 2).translate(0, s * 0.06, 0), 0xf0bf4a]);
  }
  return painted(list);
}

// ---------- 🎲 a die: ivory, its corners rounded off, a drilled pip for every pip (the ace is red) ----------
export function die(size = 0.6) {
  const h = size / 2;
  const r = size * 0.16;
  const box = new THREE.BoxGeometry(size, size, size, 6, 6, 6);
  const p = box.attributes.position;
  const n = box.attributes.normal;
  const v = V();
  const core = V();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    // (the grid's lines pushed out to where the rounding is, so it's all spent on the corners)
    for (const k of ['x', 'y', 'z']) if (Math.abs(v[k]) < h * 0.99) v[k] = Math.sign(v[k]) * [0, h - r, h - r * 0.45][Math.round((Math.abs(v[k]) / h) * 3)];
    core.copy(v).clampScalar(-(h - r), h - r);
    v.sub(core).normalize();
    n.setXYZ(i, v.x, v.y, v.z);
    v.multiplyScalar(r).add(core);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  const list = [[box, 0xfff4e4]];
  const [a, b] = [size * 0.25, 0];
  const PIPS = { 1: [[b, b]], 2: [[-a, -a], [a, a]], 3: [[-a, -a], [b, b], [a, a]], 4: [[-a, -a], [a, a], [-a, a], [a, -a]], 5: [[-a, -a], [a, a], [-a, a], [a, -a], [b, b]], 6: [[-a, -a], [-a, b], [-a, a], [a, -a], [a, b], [a, a]] };
  const FACES = { 1: [0, 0, 0], 6: [Math.PI, 0, 0], 2: [-Math.PI / 2, 0, 0], 5: [Math.PI / 2, 0, 0], 3: [0, Math.PI / 2, 0], 4: [0, -Math.PI / 2, 0] };
  for (const [k, turn] of Object.entries(FACES)) {
    const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...turn));
    for (const [x, y] of PIPS[k]) list.push([new THREE.CircleGeometry(size * (k === '1' ? 0.13 : 0.085), 14).translate(x, y, h + 0.003).applyMatrix4(m), k === '1' ? 0xc8102e : 0x1c1024]);
  }
  return painted(list);
}

// ---------- 🃏 cards: rounded corners, a bit of a bend in them, all off one picture ----------
export const DECK = ['A♠', 'K♥', '7♦', 'Q♣', 'J♥'];
const CELL = [150, 212];
/** The picture they're all cut from: the five faces, and the back (which has its eye on you). */
export function drawDeck(x, W, H) {
  const [w, h] = CELL;
  DECK.forEach((label, i) => {
    const red = /[♥♦]/.test(label);
    x.save();
    x.translate(i * w, 0);
    x.fillStyle = '#fffaf0';
    x.fillRect(0, 0, w, h);
    x.fillStyle = red ? '#c8102e' : '#1a1024';
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    for (const flip of [0, 1]) {
      x.save();
      if (flip) x.translate(w, h), x.rotate(Math.PI);
      x.font = 'bold 34px Georgia, serif';
      x.fillText(label[0], 23, 27);
      x.font = '26px serif';
      x.fillText(label[1], 23, 56);
      x.restore();
    }
    const court = 'KQJ'.includes(label[0]);
    if (court) {
      x.strokeStyle = '#c9953a';
      x.lineWidth = 3;
      x.strokeRect(42, 30, w - 84, h - 60);
      x.font = 'bold 74px Georgia, serif';
      x.fillText(label[0], w / 2, h / 2 + 4);
    } else {
      x.font = `${label[0] === 'A' ? 96 : 40}px serif`;
      const at = label[0] === 'A' ? [[0, 0]] : [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1], [0, -0.5]];
      for (const [px, py] of at) x.fillText(label[1], w / 2 + px * 24, h / 2 + py * 58);
    }
    x.restore();
  });
  x.save();
  x.beginPath();
  x.rect(5 * w, 0, w, h);
  x.clip();
  x.translate(5 * w, 0);
  x.fillStyle = '#fffaf0';
  x.fillRect(0, 0, w, h);
  x.fillStyle = '#4b1478';
  x.fillRect(9, 9, w - 18, h - 18);
  x.strokeStyle = 'rgba(255, 211, 107, 0.55)';
  x.lineWidth = 2;
  x.beginPath();
  x.rect(9, 9, w - 18, h - 18);
  x.save();
  x.clip();
  x.beginPath();
  for (let k = -h; k < w + h; k += 17) x.moveTo(k, 0), x.lineTo(k + h, h), x.moveTo(k, 0), x.lineTo(k - h, h);
  x.stroke();
  x.restore();
  // 👁️
  const [cx, cy] = [w / 2, h / 2];
  x.fillStyle = '#fff6e2';
  x.beginPath();
  x.moveTo(cx - 46, cy);
  x.quadraticCurveTo(cx, cy - 46, cx + 46, cy);
  x.quadraticCurveTo(cx, cy + 46, cx - 46, cy);
  x.fill();
  for (const [r, c] of [[18, '#e0862a'], [9, '#12042e']]) (x.fillStyle = c), x.beginPath(), x.arc(cx, cy, r, 0, 7), x.fill();
  x.restore();
}
export const DECK_SIZE = [CELL[0] * 6, CELL[1]];
/** Card k of the deck, 0.7 by 1, facing +z. */
export function card(k) {
  const [w, h, r] = [0.7, 1, 0.07];
  const side = (cell, back) => {
    const g = new THREE.PlaneGeometry(w, h, 12, 10);
    const p = g.attributes.position;
    const uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      let [x, y] = [p.getX(i), p.getY(i)];
      // (anything past a corner's arc comes back onto it)
      const [ox, oy] = [Math.abs(x) - (w / 2 - r), Math.abs(y) - (h / 2 - r)];
      const l = Math.hypot(ox, oy);
      if (ox > 0 && oy > 0 && l > r) (x = Math.sign(x) * (w / 2 - r + (ox / l) * r)), (y = Math.sign(y) * (h / 2 - r + (oy / l) * r));
      uv.setXY(i, (cell + (x + w / 2) / w) / 6, (y + h / 2) / h);
      p.setXYZ(i, x, y, 0.004);
    }
    if (back) g.rotateY(Math.PI);
    for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) + 0.45 * p.getX(i) ** 2 + 0.1 * p.getY(i) ** 2);
    g.computeVertexNormals();
    return g;
  };
  return mergeGeometries([side(k, false), side(5, true)], false);
}

// ---------- ☁️ a cloud, about five across: lumps, lit from on top, violet underneath ----------
export function cloud(seed = 1) {
  let s = seed * 9301;
  const r = () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648;
  const g = mergeGeometries(
    Array.from({ length: 13 }, (_, i) => {
      const a = i * 2.4;
      const d = Math.sqrt(i / 13);
      const k = 1.15 - d * 0.65 + r() * 0.25;
      return new THREE.SphereGeometry(k, 14, 9).scale(1, 0.72, 1).translate(Math.cos(a) * d * 2.5, (r() - 0.35) * 0.45 * (1 - d), Math.sin(a) * d * 1.3);
    }),
    false
  );
  const p = g.attributes.position;
  const c = new Float32Array(p.count * 3);
  const [lo, hi] = [new THREE.Color(0x9a5fc0), new THREE.Color(0xfff2f6)];
  for (let i = 0; i < p.count; i++) {
    _c.copy(lo).lerp(hi, THREE.MathUtils.smoothstep(p.getY(i), -0.75, 0.55));
    c.set([_c.r, _c.g, _c.b], i * 3);
  }
  g.deleteAttribute('uv');
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  g.computeBoundingSphere();
  return g;
}

// ---------- 💬 something somebody says, in the round: a fat white bubble, fat purple letters ----------
export function speech(text, size = 0.62) {
  const word = blockText(text, { size, weight: 0.24, depth: 0.16, gap: 0.32 });
  word.computeBoundingBox();
  const w = word.boundingBox.max.x - word.boundingBox.min.x + size * 1.1;
  const h = size * 1.9;
  const [x0, x1, y0, y1, r] = [-w / 2, w / 2, -h / 2, h / 2, h * 0.36];
  const s = new THREE.Shape();
  s.moveTo(x0 + r, y0);
  s.lineTo(x0 + r * 0.6, y0 - h * 0.34); // (its tail)
  s.lineTo(x0 + r + h * 0.4, y0);
  s.lineTo(x1 - r, y0);
  s.absarc(x1 - r, y0 + r, r, -Math.PI / 2, 0);
  s.absarc(x1 - r, y1 - r, r, 0, Math.PI / 2);
  s.absarc(x0 + r, y1 - r, r, Math.PI / 2, Math.PI);
  s.absarc(x0 + r, y0 + r, r, Math.PI, Math.PI * 1.5);
  const slab = new THREE.ExtrudeGeometry(s, { depth: 0.16, bevelEnabled: true, bevelThickness: 0.07, bevelSize: 0.07, bevelSegments: 3, curveSegments: 8 });
  return painted([[slab.translate(0, 0, -0.2), 0xfffaf4], [word.translate(0, 0, 0.09), 0x4b1478]]);
}

// ---------- 🍸 a martini on a tray (the glass is its own stuff: you can see through it) ----------
export const martiniGlass = () => lathe([[0.001, 0.03], [0.17, 0.035], [0.18, 0.05], [0.03, 0.07], [0.018, 0.12], [0.018, 0.3], [0.05, 0.34], [0.33, 0.64], [0.335, 0.645], [0.32, 0.64], [0.03, 0.35], [0.001, 0.345]], 32);
export const martiniIn = () =>
  painted([
    [new THREE.ConeGeometry(0.262, 0.235, 28).rotateX(Math.PI).translate(0, 0.468, 0), 0xe4f0c8],
    [new THREE.SphereGeometry(0.062, 14, 10).scale(1, 1.2, 1).translate(0.02, 0.56, 0.02), 0x6a8a1e],
    [new THREE.SphereGeometry(0.024, 8, 6).translate(0.034, 0.632, 0.028), 0xd0203a],
    [new THREE.CylinderGeometry(0.009, 0.009, 0.62, 6).rotateZ(-0.72).translate(0.08, 0.6, 0.02), 0xc9953a],
  ]);
export const tray = () => lathe([[0.001, -0.02], [0.52, -0.02], [0.6, 0.05], [0.62, 0.05], [0.62, 0.035], [0.53, -0.04], [0.001, -0.04]].reverse(), 44);

// ---------- 🧶 a ball of wool: wound, properly, every which way ----------
export function yarn(r = 0.95) {
  const list = [[new THREE.SphereGeometry(r * 0.965, 24, 16), 0xb84a7c]];
  const up = V(0, 0, 1);
  const q = new THREE.Quaternion();
  for (let k = 0; k < 9; k++) {
    // (a dozen turns one way, then the ball's turned and it's a dozen the other)
    const axis = V(Math.cos(k * 2.4) * Math.sqrt(1 - (k / 9) ** 2), k / 9, Math.sin(k * 2.4) * Math.sqrt(1 - (k / 9) ** 2));
    q.setFromUnitVectors(up, axis);
    for (let i = -3; i <= 3; i++) {
      const off = i * 0.068;
      const R = Math.sqrt(1 - off * off) * r * (0.985 + 0.02 * (k % 3));
      list.push([new THREE.TorusGeometry(R, 0.034, 5, 44).translate(0, 0, off * r).applyQuaternion(q), k % 2 ? 0xff8fbc : 0xff74ac]);
    }
  }
  return painted(list);
}

// ---------- 🎈 Dave, blown up: it's him all right (busts3d.js), in rubber, with a knot under his chin ----------
export function daveBalloon(size = 5) {
  const { geometry, material } = bust('dave');
  const g = geometry.clone();
  const p = g.attributes.position;
  const f = g.attributes.finish;
  for (let i = 0; i < p.count; i++) {
    // (fullest at the cheeks, gathered in at the neck)
    const y = p.getY(i);
    const k = 1.24 - 0.5 * Math.max(0, -y - 0.22) * 1.6;
    p.setXYZ(i, p.getX(i) * k, y, p.getZ(i) * (0.5 + k / 2));
    f?.setXY(i, 0.2, 0);
  }
  g.scale(size, size, size);
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return { geometry: g, material, foot: g.boundingBox.min.y };
}
/** …the knot, and the ribbon he's (not) held by, hung from the origin. */
export function balloonTail() {
  const curl = new THREE.CatmullRomCurve3(Array.from({ length: 26 }, (_, i) => V(Math.sin(i * 0.95) * 0.3 * Math.min(1, i / 5), -0.85 - i * 0.24, Math.cos(i * 0.95) * 0.3 * Math.min(1, i / 5))));
  return painted([
    [lathe([[0.42, -1.05], [0.3, -0.92], [0.17, -0.8], [0.24, -0.68], [0.7, -0.32], [1.35, 0.1], [1.5, 0.45]], 28), 0xc8102e],
    [new THREE.TorusGeometry(0.2, 0.07, 8, 20).rotateX(Math.PI / 2).translate(0, -0.78, 0), 0xa00c22],
    [new THREE.TubeGeometry(curl, 110, 0.035, 5), 0xffe9b0],
  ]);
}
