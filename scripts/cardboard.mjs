// A browser made of cardboard: just enough of one to get js/body3d.js going in node (check-people.mjs,
// cut-tank.mjs). Import it before the real thing.
import { readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { registerHooks } from 'node:module';

const wait = globalThis.setTimeout;
// ---------- three.js, in name only ----------
// (it comes off a CDN in the browser: here, whatever body3d.js asks it for is a thing that does nothing,
// bar the few bits it takes to sew somebody together and sit them down)
const read = (f) => readFileSync(new URL(f, import.meta.url), 'utf8');
const names = [...new Set([...(read('../js/body3d.js') + read('../js/you3d.js')).matchAll(/THREE\.(\w+)/g)].map((m) => m[1]))];
const REAL = {
  Color: `class Color { constructor(c) { const n = typeof c === 'string' ? parseInt(c.slice(1), 16) : +c || 0;
    [this.r, this.g, this.b] = [16, 8, 0].map((s) => ((v) => (v < 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))(((n >> s) & 255) / 255)); } }`,
  BufferAttribute: 'class BufferAttribute { constructor(array, itemSize) { this.array = array; this.itemSize = itemSize; this.count = array.length / itemSize; } getX(i) { return this.array[i * this.itemSize]; } getY(i) { return this.array[i * this.itemSize + 1]; } }',
  Float32BufferAttribute: 'class Float32BufferAttribute extends BufferAttribute { constructor(array, itemSize) { super(Float32Array.from(array), itemSize); } }',
  BufferGeometry: `class BufferGeometry extends Thing { constructor() { super(); this.attributes = {}; }
    setAttribute(k, a) { this.attributes[k] = a; return this; } setIndex(i) { this.index = i; return this; } setDrawRange() {} dispose() {}
    computeVertexNormals() { this.attributes.normal = { array: new Float32Array(this.attributes.position.array.length).fill(0.577) }; } }`,
  SkinnedMesh: 'class SkinnedMesh extends Thing { constructor(g, m) { super(); this.geometry = g; this.material = m; this.isMesh = true; } }',
  Skeleton: 'class Skeleton { constructor(b) { this.boneMatrices = new Float32Array(b.length * 16); } }',
  // (where your own two arms go on them is worked out with these: body3d.js ownArms())
  Vector3: `class Vector3 extends Spot { set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
    clone() { return new Vector3(this.x, this.y, this.z); } copy(v) { return this.set(v.x, v.y, v.z); }
    fromBufferAttribute(a, i) { return this.fromArray(a.array, i * 3); } fromArray(a, i = 0) { return this.set(a[i], a[i + 1], a[i + 2]); } toArray(a = [], i = 0) { a[i] = this.x; a[i + 1] = this.y; a[i + 2] = this.z; return a; }
    addScaledVector(v, k) { return this.set(this.x + v.x * k, this.y + v.y * k, this.z + v.z * k); } add(v) { return this.addScaledVector(v, 1); } sub(v) { return this.addScaledVector(v, -1); }
    multiplyScalar(k) { return this.set(this.x * k, this.y * k, this.z * k); } negate() { return this.multiplyScalar(-1); }
    dot(v) { return this.x * v.x + this.y * v.y + this.z * v.z; } lengthSq() { return this.dot(this); } length() { return Math.sqrt(this.dot(this)); } normalize() { return this.multiplyScalar(1 / (this.length() || 1)); }
    crossVectors(a, b) { return this.set(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x); } cross(v) { return this.crossVectors(this, v); }
    lerp(v, t) { return this.set(this.x + (v.x - this.x) * t, this.y + (v.y - this.y) * t, this.z + (v.z - this.z) * t); } }`,
  Matrix4: 'class Matrix4 extends Spot { makeBasis(...b) { this.basis = b; return this; } }',
  Quaternion: `class Quaternion extends Spot { setFromRotationMatrix({ basis: [a, b, c] = [{ x: 1 }, { y: 1 }, { z: 1 }] }) {
    const f = (v) => Math.sqrt(Math.max(0, v)) / 2, w = f(1 + a.x + b.y + c.z), s = (v, by) => (by < 0 ? -v : v);
    return this.set(s(f(1 + a.x - b.y - c.z), b.z - c.y), s(f(1 - a.x + b.y - c.z), c.x - a.z), s(f(1 - a.x - b.y + c.z), a.y - b.x), w); } }`,
  MathUtils: 'const MathUtils = { lerp: (a, b, t) => a + (b - a) * t, smoothstep: () => 0 }',
};
const three = `class Spot { constructor(x = 0, y = 0, z = 0, w = 1) { Object.assign(this, { x, y, z, w }); } set(x, y, z, w = 1) { return Object.assign(this, { x, y, z, w }); } }
  for (const k of 'copy invert multiply premultiply multiplyMatrices applyQuaternion makeScale setPosition compose identity add sub clone setScalar'.split(' ')) Spot.prototype[k] = function () { return this; };
  class Thing { constructor() { this.userData = {}; this.visible = true; this.children = []; for (const k of ['position', 'rotation', 'quaternion', 'scale', 'matrix', 'matrixWorld']) this[k] = new Spot(); }
    add() {} traverse() {} bind() {} updateMatrixWorld() {} }
  ${[...new Set(['BufferAttribute', ...names])].map((n) => 'export ' + (REAL[n] || `class ${n} extends ${/^(Vector|Quaternion|Matrix|Euler)/.test(n) ? 'Spot' : 'Thing'} {}`)).join('\n')}`;
const js = (s) => ({ url: `data:text/javascript,${encodeURIComponent(s)}`, shortCircuit: true });
registerHooks({
  resolve: (s, c, next) =>
    s === 'three' ? js(three)
    : !c.parentURL?.endsWith('/you3d.js') ? next(s, c)
    : s === './world.js' ? js('export const EYE_H = 14.8, FLOOR = 0; export const allWings = 0, frameHooks = 0, world = 0, wingAt = 0;')
    : s === './avatar.js' ? js('export const avatarBits = 0, buildAvatar = 0, disposeAvatar = 0;')
    : s === './shadows3d.js' ? js('export const shadowHead = 0;')
    : s === './hands3d.js' ? js('export const Arms = 0, Fighter = 0, compiled = 0, flat = 0, setHands = 0;')
    : next(s, c),
});

// ---------- and a browser ----------
globalThis.window = globalThis;
globalThis.Image = class {
  async decode() {}
};
export const files = { slow: 0 }; // (how long they take to come)
globalThis.fetch = async (url) => {
  const b = await readFile(url);
  if (files.slow) await new Promise((ok) => wait(ok, files.slow));
  return { ok: true, json: async () => JSON.parse(b), arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.length) };
};
