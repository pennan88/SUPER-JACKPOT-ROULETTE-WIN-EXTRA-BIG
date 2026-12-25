// 🧰 What Studio 7 is made of: soft-cornered blocks, slices of a ring, everything dyed in the wool (the
// colour's in the geometry, so a whole wheel is one draw), the little solid trophies on the wheel, a
// foam speech bubble the size of a sofa, and television cameras. (gameshow3d.js puts it all together.)

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { blockText } from './letters3d.js';

const TAU = Math.PI * 2;

/** A block with its edges rubbed off (r: how round). */
export function pad(w, h, d, r = 0.04) {
  const H = [w / 2, h / 2, d / 2];
  r = Math.min(r, ...H);
  const pos = [];
  const nor = [];
  const uv = [];
  const idx = [];
  const p = [0, 0, 0];
  for (let axis = 0; axis < 3; axis++) {
    const u = (axis + 1) % 3;
    const v = (axis + 2) % 3;
    const line = (k) => [-H[k], -H[k] + r, H[k] - r, H[k]];
    for (const s of [1, -1]) {
      const base = pos.length / 3;
      for (const b of line(v)) for (const a of line(u)) {
        p[axis] = H[axis] * s;
        p[u] = a * s; // (mirrored on the far side, so it faces out too)
        p[v] = b;
        const inn = p.map((c, k) => Math.max(-(H[k] - r), Math.min(H[k] - r, c)));
        const n = p.map((c, k) => c - inn[k]);
        const l = Math.hypot(...n) || 1;
        for (let k = 0; k < 3; k++) (n[k] /= l), pos.push(inn[k] + n[k] * r);
        nor.push(...n);
        uv.push(a / (H[u] * 2) + 0.5, b / (H[v] * 2) + 0.5);
      }
      for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) {
        const o = base + j * 4 + i;
        idx.push(o, o + 1, o + 5, o, o + 5, o + 4);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

/**
 * A slice of a thick ring, solid all round, in the xy plane: from r0 to r1, from angle a0 to a1
 * (clockwise from the top, like a clock, or a wheel), from z0 (its back) to z1. unit: how big its uvs are.
 */
export function slice(r0, r1, a0, a1, z0, z1, unit = 1) {
  const n = Math.max(1, Math.ceil(((a1 - a0) / TAU) * 96));
  const pos = [];
  const nor = [];
  const uv = [];
  const idx = [];
  const quad = (pts, ns, uvs) => {
    const o = pos.length / 3;
    pts.forEach((q) => pos.push(...q));
    ns.forEach((q) => nor.push(...q));
    uvs.forEach((q) => uv.push(q[0] / unit, q[1] / unit));
    idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
  };
  const at = (a, r, z) => [Math.sin(a) * r, Math.cos(a) * r, z];
  for (let i = 0; i < n; i++) {
    const a = a0 + ((a1 - a0) * i) / n;
    const b = a0 + ((a1 - a0) * (i + 1)) / n;
    const [ua, ub] = [a * r1, b * r1];
    const out = [at(a, 1, 0), at(b, 1, 0)];
    quad([at(a, r1, z1), at(a, r0, z1), at(b, r0, z1), at(b, r1, z1)], Array(4).fill([0, 0, 1]), [[ua, r1], [ua, r0], [ub, r0], [ub, r1]]);
    quad([at(b, r1, z0), at(b, r0, z0), at(a, r0, z0), at(a, r1, z0)], Array(4).fill([0, 0, -1]), [[ub, r1], [ub, r0], [ua, r0], [ua, r1]]);
    quad([at(a, r1, z0), at(a, r1, z1), at(b, r1, z1), at(b, r1, z0)], [out[0], out[0], out[1], out[1]], [[ua, z0], [ua, z1], [ub, z1], [ub, z0]]);
    if (r0 > 0) quad([at(b, r0, z0), at(b, r0, z1), at(a, r0, z1), at(a, r0, z0)], [out[1], out[1], out[0], out[0]].map((q) => q.map((c) => -c)), [[ub, z0], [ub, z1], [ua, z1], [ua, z0]]);
  }
  for (const [a, s] of [[a0, -1], [a1, 1]]) {
    const nn = [Math.cos(a) * s, -Math.sin(a) * s, 0];
    const q = [at(a, r0, z0), at(a, r0, z1), at(a, r1, z1), at(a, r1, z0)];
    const uvs = [[0, 0], [0, z1 - z0], [r1 - r0, z1 - z0], [r1 - r0, 0]];
    if (s > 0) q.reverse(), uvs.reverse(); // (so each end faces out, and isn't culled)
    quad(q, Array(4).fill(nn), uvs);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

/** A geometry with its colour in it (for a material with vertexColors), ready to be put together with others. */
export function dye(g, color) {
  const c = new THREE.Color(color);
  const n = g.attributes.position.count;
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(col, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}
/** Dyed bits, one mesh. */
export function dyedMesh(geos, mat) {
  const list = geos.every((g) => g.index) ? geos : geos.map((g) => (g.index ? g.toNonIndexed() : g));
  const g = mergeGeometries(list, false);
  for (const x of new Set([...geos, ...list])) x.dispose();
  g.computeBoundingSphere();
  return new THREE.Mesh(g, mat);
}
export const paintwork = (extra = {}) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.08, ...extra });

const ball = (r, x, y, z, c, sx = 1, sy = 1, sz = 1) => dye(new THREE.SphereGeometry(r, 14, 10).scale(sx, sy, sz).translate(x, y, z), c);
const bar = (r, h, x, y, z, c, rx = 0, rz = 0, r2 = r) => dye(new THREE.CylinderGeometry(r2, r, h, 12).rotateX(rx).rotateZ(rz).translate(x, y, z), c);
const brick = (w, h, d, x, y, z, c, rz = 0, r = 0.03) => dye(pad(w, h, d, r).rotateZ(rz).translate(x, y, z), c);
const half = Math.PI / 2;
// what sits on each wedge, about 1 across, up is up, standing on z = 0
const EMBLEMS = {
  bankrupt: () => [
    ball(0.34, 0, 0.1, 0.12, '#f4f0e4', 1, 0.95, 0.7), brick(0.34, 0.26, 0.24, 0, -0.24, 0.12, '#f4f0e4', 0, 0.06),
    ball(0.1, -0.13, 0.08, 0.31, '#120a14', 1, 1.1, 0.6), ball(0.1, 0.13, 0.08, 0.31, '#120a14', 1, 1.1, 0.6), ball(0.045, 0, -0.08, 0.34, '#120a14'),
    ...[-0.1, 0, 0.1].map((x) => brick(0.02, 0.14, 0.05, x, -0.29, 0.23, '#120a14', 0, 0.005)),
  ],
  goat: () => [
    ball(0.24, 0, 0.1, 0.16, '#f2ede0', 0.95, 1.1, 0.8), ball(0.16, 0, -0.14, 0.27, '#e6dcc8', 0.9, 1, 0.9),
    ...[-1, 1].flatMap((s) => [
      dye(new THREE.TorusGeometry(0.2, 0.05, 8, 14, 2.1).rotateZ(s > 0 ? 0.2 : Math.PI - 2.3).translate(s * 0.26, 0.28, 0.1), '#6a5238'),
      ball(0.13, s * 0.34, 0.08, 0.12, '#dcc9ac', 1.2, 0.45, 0.4), ball(0.045, s * 0.12, 0.12, 0.33, '#161008'), ball(0.02, s * 0.05, -0.14, 0.41, '#7a4a3a'),
    ]),
    dye(new THREE.ConeGeometry(0.08, 0.26, 8).rotateX(Math.PI).translate(0, -0.38, 0.24), '#cbb893'),
  ],
  cookies: () => [
    dye(new THREE.CylinderGeometry(0.36, 0.38, 0.12, 24).rotateX(half).translate(0, 0, 0.06), '#e0a45a'), ball(0.34, 0, 0, 0.1, '#e8b06a', 1, 1, 0.3),
    ...[[-0.15, 0.13], [0.14, 0.17], [0.02, -0.03], [-0.2, -0.12], [0.2, -0.1], [0, -0.23], [0.02, 0.26]].map(([x, y]) => ball(0.055, x, y, 0.19, '#4a2410')),
  ],
  car: () => [
    // (a shopping cart. it "drives fine")
    ...[-0.12, 0, 0.12].map((y) => brick(0.5 + y * 0.6, 0.035, 0.3, 0.04, 0.08 + y, 0.17, '#e6ecf2', 0, 0.01)),
    ...[-0.18, -0.06, 0.06, 0.18].map((x) => brick(0.03, 0.32, 0.31, 0.04 + x, 0.08, 0.17, '#c4ccd6', x * 0.5, 0.01)),
    brick(0.04, 0.55, 0.05, -0.27, 0.12, 0.17, '#c4ccd6', 0.22, 0.01), brick(0.16, 0.06, 0.3, -0.38, 0.38, 0.17, '#e01030', 0, 0.02), brick(0.48, 0.04, 0.05, 0, -0.2, 0.17, '#c4ccd6', 0, 0.01),
    ...[-0.2, 0.2].map((x) => dye(new THREE.TorusGeometry(0.06, 0.035, 8, 14).translate(x, -0.31, 0.17), '#16161c')),
  ],
  again: () => [
    dye(new THREE.TorusGeometry(0.26, 0.07, 10, 28, TAU * 0.76).rotateZ(0.5).translate(0, 0, 0.1), '#e01030'),
    dye(new THREE.ConeGeometry(0.17, 0.26, 12).rotateZ(0.5 + TAU * 0.76).translate(Math.cos(0.5 + TAU * 0.78) * 0.26, Math.sin(0.5 + TAU * 0.78) * 0.26, 0.1), '#e01030'),
  ],
  mystery: () => [
    brick(0.56, 0.46, 0.4, 0, -0.08, 0.2, '#ffd23f', 0, 0.04), brick(0.62, 0.13, 0.46, 0, 0.18, 0.2, '#ffe27a', 0, 0.04), brick(0.11, 0.62, 0.48, 0, -0.02, 0.2, '#e01060', 0, 0.02),
    ...[-1, 1].map((s) => dye(new THREE.TorusGeometry(0.09, 0.035, 8, 14).scale(1.3, 0.8, 1).rotateZ(s * -0.5).translate(s * 0.12, 0.32, 0.2), '#e01060')),
  ],
  cash: () => [0, 1, 2].map((i) => dye(new THREE.CylinderGeometry(0.24, 0.24, 0.1, 22).rotateX(half).translate((i - 1) * 0.16, (i % 2 ? 0.12 : -0.08), 0.06 + i * 0.09), i % 2 ? '#fff0a0' : '#ffc93a')),
};
/** A little solid something for a prize, `size` across, dyed. */
export const emblem = (id, size) => (EMBLEMS[id] ?? EMBLEMS.cash)().map((g) => g.scale(size, size, size));

/** Raised letters, dyed, squeezed to fit in w. */
export function words(text, { size, w = Infinity, color, depth = 0.05, weight = 0.2 }) {
  const g = blockText(text, { size, depth, weight });
  g.computeBoundingBox();
  const wide = g.boundingBox.max.x - g.boundingBox.min.x;
  const k = Math.min(1, w / wide);
  g.scale(k, Math.max(k, 0.72), 1);
  g.userData = {};
  g.boundingBox = null;
  dye(g, color);
  return Object.assign(g, { wide: wide * k });
}

/** Six sides, two materials: what's on the front (+z), and what the rest of it's made of. */
export function faced(w, h, d) {
  const g = new THREE.BoxGeometry(w, h, d);
  g.clearGroups();
  g.addGroup(0, 24, 1);
  g.addGroup(24, 6, 0);
  g.addGroup(30, 6, 1);
  return g;
}

// ---------- 💬 what Chip says ----------
const FONT = 'Inter, system-ui, sans-serif';
function wrap(g, text, maxW) {
  const out = [];
  let line = '';
  for (const word of String(text).split(/\s+/)) {
    const t = line ? `${line} ${word}` : word;
    if (line && g.measureText(t).width > maxW) out.push(line), (line = word);
    else line = t;
  }
  out.push(line);
  return out;
}
const fwd = new THREE.Vector3();
const right = new THREE.Vector3();
const above = new THREE.Vector3();
const rel = new THREE.Vector3();
const headAt = new THREE.Vector3();
const DEEP = 0.16; // how thick the foam is
const ROUND = 0.2; // …and how round its corners
const TAIL = 0.42;
/**
 * A speech bubble cut out of foam, on a wire over whoever's talking: a real thing with a back and
 * sides, that turns to face you. It's as big as it has to be to be read from where you're standing.
 */
export class FoamBubble {
  constructor(stage, paint) {
    this.stage = stage;
    this.canvas = paint(1024, 512);
    this.tex = new THREE.CanvasTexture(this.canvas);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    this.tex.anisotropy = 4;
    const print = new THREE.MeshBasicMaterial({ userData: { shine: 0 }, map: this.tex, toneMapped: false, fog: false });
    const foam = new THREE.MeshStandardMaterial({ color: 0xe9e4f6, roughness: 0.95, emissive: 0x8a7fb0, emissiveIntensity: 0.25 });
    this.root = new THREE.Group();
    this.root.visible = false;
    // its outline, corner by corner: which corner each point's in, and how far round it
    const N = 7;
    this.ring = [];
    for (const [sx, sy, from] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]]) for (let i = 0; i < N; i++) {
      const a = (from + i / (N - 1)) * half;
      this.ring.push([sx, sy, Math.cos(a), Math.sin(a)]);
    }
    const n = this.ring.length;
    // rings of it: the back's edge, the back of the side, the front of the side, the front's edge (a soft edge front and back)
    this.rows = [[-0.5, -0.05, 0, -1], [-0.32, 0, 0.8, -0.6], [0.32, 0, 0.8, 0.6], [0.5, -0.05, 0, 1]];
    const g = (this.geo = new THREE.BufferGeometry());
    const count = this.rows.length * n + n + 2;
    for (const [k, size] of [['position', 3], ['normal', 3], ['uv', 2]]) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(count * size), size));
    const idx = [];
    for (let j = 0; j < 3; j++) for (let i = 0; i < n; i++) {
      const a = j * n + i;
      const b = j * n + ((i + 1) % n);
      idx.push(a, b, b + n, a, b + n, a + n);
    }
    const back = this.rows.length * n;
    for (let i = 0; i < n; i++) idx.push(back, ((i + 1) % n), i);
    const side = idx.length;
    for (let i = 0; i < n; i++) idx.push(back + 1, back + 2 + i, back + 2 + ((i + 1) % n));
    g.setIndex(idx);
    g.addGroup(0, side, 1);
    g.addGroup(side, idx.length - side, 0);
    this.body = new THREE.Mesh(g, [print, foam]);
    this.tail = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.02, TAIL, 4, 1).rotateY(Math.PI / 4).scale(1, 1, 0.5), foam);
    this.root.add(this.body, this.tail);
    this.w = 2;
    this.h = 0.8;
    this.pop = 1;
    this.text = null;
    this.cut(2, 0.8, 1);
  }

  get on() {
    return this.root.visible;
  }

  /** Cut to size (its own units: 1 is about two metres of foam… it's scaled to be read). fill: how much of the picture is used, down from the top. */
  cut(w, h, fill) {
    const { position: P, normal: N, uv } = this.geo.attributes;
    const n = this.ring.length;
    const X = w / 2 - ROUND;
    const Y = h / 2 - ROUND;
    const point = (i, inn) => {
      const [sx, sy, c, s] = this.ring[i];
      return [sx * X + c * (ROUND + inn), sy * Y + s * (ROUND + inn), c, s];
    };
    this.rows.forEach(([z, inn, k, nz], j) => {
      for (let i = 0; i < n; i++) {
        const [x, y, c, s] = point(i, inn);
        P.setXYZ(j * n + i, x, y, z * DEEP);
        N.setXYZ(j * n + i, c * k, s * k, nz);
      }
    });
    const o = this.rows.length * n;
    P.setXYZ(o, 0, 0, -DEEP / 2), N.setXYZ(o, 0, 0, -1);
    P.setXYZ(o + 1, 0, 0, DEEP / 2 + 0.03), N.setXYZ(o + 1, 0, 0, 1), uv.setXY(o + 1, 0.5, 1 - fill / 2);
    for (let i = 0; i < n; i++) {
      const [x, y] = point(i, -0.05);
      P.setXYZ(o + 2 + i, x, y, DEEP / 2);
      N.setXYZ(o + 2 + i, 0, 0, 1);
      uv.setXY(o + 2 + i, 0.5 + x / w, 1 - (0.5 - y / h) * fill);
    }
    for (const a of [P, N, uv]) a.needsUpdate = true;
    this.geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), Math.hypot(w, h) / 2 + 0.2);
    this.w = w;
    this.h = h;
  }

  /** Say it, over `head`. */
  show(text, head, lift = 0.7) {
    if (text !== this.text) {
      this.text = text;
      const g = this.canvas.getContext('2d');
      const W = this.canvas.width;
      const H = this.canvas.height;
      let size = 62;
      let lines;
      for (;;) {
        g.font = `800 ${size}px ${FONT}`;
        lines = wrap(g, text, W - 110);
        if (lines.length * size * 1.2 + 70 <= H || size <= 34) break;
        size -= 3;
      }
      const h = Math.min(H, lines.length * size * 1.2 + 70);
      g.fillStyle = '#ffffff';
      g.fillRect(0, 0, W, H);
      g.fillStyle = '#1a1030';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      lines.forEach((l, i) => g.fillText(l, W / 2, h / 2 + (i - (lines.length - 1) / 2) * size * 1.2));
      this.tex.needsUpdate = true;
      this.cut(2.6, (2.6 * h) / W, h / H);
    }
    this.head = head;
    this.lift = lift;
    this.pop = 0;
    this.root.visible = true;
    this.update(0);
  }
  hide() {
    this.root.visible = false;
    this.head = null;
  }

  /** Each frame, once your eyes are where they'll be. still: reduce-motion. */
  update(dt, t = 0, still = false) {
    const o = this.root;
    if (!o.visible || !this.head) return;
    const { camera: cam, renderer, scene } = this.stage;
    scene.worldToLocal(this.head.getWorldPosition(headAt)); // (the casino keeps this room somewhere else, and bigger)
    headAt.y += this.lift;
    const el = renderer.domElement;
    const vw = el.clientWidth || innerWidth;
    const vh = el.clientHeight || innerHeight;
    fwd.set(0, 0, -1).applyQuaternion(cam.quaternion);
    right.set(1, 0, 0).applyQuaternion(cam.quaternion);
    above.set(0, 1, 0).applyQuaternion(cam.quaternion);
    rel.copy(headAt).sub(cam.position);
    const d = Math.max(0.6, rel.dot(fwd));
    const tan = Math.tan((cam.fov * Math.PI) / 360);
    // as wide as it takes to read it: so many pixels, or so much of the view
    const px = Math.min(vw * 0.86, Math.max(400, vw * 0.33));
    const k = ((px / vh) * 2 * d * tan) / this.w;
    this.pop = Math.min(1, this.pop + dt * 5);
    o.scale.setScalar(k * (still ? 1 : 0.7 + 0.3 * this.pop + Math.sin(this.pop * Math.PI) * 0.1));
    // over his head, but never off the edge of what you can see
    const [w, h] = [(this.w / 2) * k, this.h * k];
    const edge = d * tan * (vw / vh) * 0.96;
    const x = rel.dot(right);
    const y = rel.dot(above);
    const nx = Math.max(-edge + w, Math.min(edge - w, x));
    const top = d * tan * 0.95;
    const ny = Math.min(top - h, y + TAIL * k * 0.8);
    o.position.copy(headAt).addScaledVector(right, nx - x).addScaledVector(above, ny - y + h / 2);
    if (!still) o.position.y += Math.sin(t * 1.7) * 0.02;
    o.quaternion.copy(cam.quaternion);
    if (!still) o.rotateZ(Math.sin(t * 1.3) * 0.012);
    o.rotateY(-0.1); // (a touch side-on, so you see how thick it is)
    const tx = Math.max(-this.w / 2 + 0.3, Math.min(this.w / 2 - 0.3, (x - nx) / k));
    this.tail.position.set(tx, -this.h / 2 - TAIL / 2 + 0.06, 0);
    this.tail.rotation.z = Math.max(-0.5, Math.min(0.5, ((x - nx) / k - tx) * 0.6));
  }
}

// ---------- 🎥 a television camera ----------
/** A studio camera on its pedestal, 2.9 being eye height. head: the bit that turns (its lens at +z), tally: the red light's material. */
export function tvCamera(mats) {
  const root = new THREE.Group();
  const dark = '#23252c';
  const grey = '#4a4e5a';
  const still = [];
  // the pedestal: a skirted base on three fat castors, a column, a steering ring
  still.push(dye(new THREE.CylinderGeometry(0.34, 0.52, 0.3, 24).translate(0, 0.28, 0), grey), dye(new THREE.CylinderGeometry(0.53, 0.53, 0.05, 24).translate(0, 0.13, 0), dark));
  for (let i = 0; i < 3; i++) still.push(dye(new THREE.CylinderGeometry(0.1, 0.1, 0.12, 14).rotateZ(half).translate(0, 0, 0.42).rotateY((i / 3) * TAU).translate(0, 0.1, 0), '#101014'));
  still.push(bar(0.15, 0.8, 0, 0.82, 0, dark), bar(0.1, 0.9, 0, 1.45, 0, '#b8bec8'));
  still.push(dye(new THREE.TorusGeometry(0.36, 0.03, 8, 28).rotateX(half).translate(0, 1.28, 0), dark));
  for (let i = 0; i < 3; i++) still.push(dye(new THREE.CylinderGeometry(0.016, 0.016, 0.7, 6).rotateZ(half).rotateY((i / 3) * Math.PI).translate(0, 1.28, 0), dark));
  root.add(dyedMesh(still, mats.paint));
  const head = new THREE.Group();
  head.position.y = 2.0;
  const top = [
    brick(0.3, 0.12, 0.44, 0, 0, 0, grey), // the pan head
    brick(0.42, 0.56, 1.0, 0, 0.36, -0.1, dark, 0, 0.05), brick(0.44, 0.1, 0.86, 0, 0.56, -0.1, '#ff2d9a', 0, 0.02),
    brick(0.36, 0.4, 0.62, 0, 0.36, 0.62, '#17181d', 0, 0.05), // the lens, which costs more than the wheel
    dye(new THREE.CylinderGeometry(0.2, 0.17, 0.16, 24).rotateX(half).translate(0, 0.36, 0.98), '#0c0c10'),
    brick(0.46, 0.3, 0.05, 0, 0.62, 1.1, '#17181d', 0, 0.02), // the hood
    brick(0.36, 0.28, 0.24, 0, 0.82, -0.44, dark, 0, 0.03), // the viewfinder
    ...[-1, 1].flatMap((s) => [bar(0.022, 0.75, s * 0.24, 0.02, -0.72, '#b8bec8', half - 0.3), dye(new THREE.CylinderGeometry(0.04, 0.04, 0.24, 10).rotateX(half - 0.3).translate(s * 0.24, -0.08, -1.04), '#101014')]),
  ];
  head.add(dyedMesh(top, mats.paint));
  const glass = new THREE.Mesh(new THREE.SphereGeometry(0.17, 20, 8, 0, TAU, 0, 0.9).rotateX(half).translate(0, 0.36, 0.95), mats.glass);
  const tally = new THREE.Mesh(pad(0.16, 0.1, 0.1, 0.03).translate(0, 0.98, -0.3), mats.tally);
  head.add(glass, tally);
  root.add(head);
  return { root, head };
}
