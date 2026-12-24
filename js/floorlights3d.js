// 👟🪩 Light on the carpet: the tiles that light up under your moonwalk shoes, and the coloured pools a
// bottle party throws across the hall floor. All of it's one draw, and none when nothing's lit.
//
// Every room's floor is at the same height as the hall's, but a room's drawn after the hall is, right
// over anything lying on its carpet. So these are drawn last, once all the rooms are there, against the
// depth everything left behind: your feet, the stools and the walls still cover them as they should.

import * as THREE from 'three';
import { EYE_H, FLOOR, lensHooks, world } from './world.js';
import { warm } from './props3d.js';

const STEPS = 30; // footprints alight at once
export const POOLS = 12; // and party lights
const N = STEPS + POOLS;
const NO_PLANES = [];

let L = null;
let next = 0;
let last = -1; // when the last footprint goes out
let pooled = false;
const _c = new THREE.Color();

function build() {
  const w = world();
  const quad = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const g = new THREE.InstancedBufferGeometry();
  g.index = quad.index;
  g.setAttribute('position', quad.attributes.position);
  g.setAttribute('uv', quad.attributes.uv);
  g.instanceCount = N;
  const attr = (name) => {
    const a = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4);
    a.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute(name, a);
    return a;
  };
  const at = attr('at'); // x, z, how big, turned
  const glow = attr('glow'); // colour, how bright
  const when = attr('when'); // born, lives, a tile (1) or a pool (0)
  const u = { uNow: { value: 0 } };
  const m = new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8,
    vertexShader: /* glsl */ `
      attribute vec4 at, glow, when;
      uniform float uNow;
      varying vec2 vUv;
      varying vec4 vGlow;
      varying float vTile;
      void main() {
        float k = (uNow - when.x) / when.y;
        if (glow.a <= 0.0 || k < 0.0 || k >= 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
        vUv = uv * 2.0 - 1.0;
        vTile = when.z;
        // (on with a snap, out slowly, and a touch bigger as it goes)
        vGlow = vec4(glow.rgb, glow.a * smoothstep(0.0, 0.04, k) * (1.0 - k) * (1.0 - k));
        float s = sin(at.w), c = cos(at.w), r = at.z * (1.0 + 0.25 * k * vTile);
        vec2 p = vec2(position.x * c - position.z * s, position.x * s + position.z * c) * r;
        gl_Position = projectionMatrix * viewMatrix * vec4(at.x + p.x, ${(FLOOR + 0.07).toFixed(2)}, at.y + p.y, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      varying vec4 vGlow;
      varying float vTile;
      void main() {
        // a tile: a bright edge, glass in the middle, and light leaking out round it
        vec2 q = abs(vUv) * 1.7;
        float d = length(max(q - 0.72, 0.0)) + min(max(q.x, q.y) - 0.72, 0.0) - 0.16;
        float tile = smoothstep(0.03, -0.03, d) * (0.42 + 0.3 * smoothstep(-0.5, 0.0, d)) + exp(-abs(d) * 22.0) * 0.8 + exp(-max(d, 0.0) * 5.5) * 0.3;
        float r = length(vUv);
        float pool = pow(max(0.0, 1.0 - r), 1.6);
        float edge = smoothstep(1.0, 0.82, max(abs(vUv.x), abs(vUv.y)));
        gl_FragColor = vec4(vGlow.rgb * vGlow.a * mix(pool, tile * edge, vTile), 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(g, m);
  mesh.frustumCulled = false;
  const scene = new THREE.Scene();
  scene.add(mesh);
  L = { w, scene, mesh, u, at, glow, when, up: false };
  warm(scene, { target: scene }).then(() => (L.up = true));
  lensHooks.unshift(draw); // (before your drunk eyes get hold of it: it swims with everything else)
}
/** Get it built (from an idle moment: props3d.js later()). */
export const readyFloor = () => L || (world() && build());

function put(i, x, z, size, turn, color, bright, born, lives, tile) {
  _c.set(color);
  L.at.setXYZW(i, x, z, size, turn);
  L.glow.setXYZW(i, _c.r, _c.g, _c.b, bright);
  L.when.setXYZW(i, born, lives, tile, 0);
  L.at.needsUpdate = L.glow.needsUpdate = L.when.needsUpdate = true;
}
const now = () => performance.now() / 1000;
/** A tile lights up at (x, z). */
export function stamp(x, z, { size = 4.4, turn = 0, color = '#5ee0ff', bright = 0.8, secs = 1.5 } = {}) {
  if (!L) return;
  const t = now();
  put((next = (next + 1) % STEPS), x, z, size, turn, color, bright, t % 1000, secs, 1);
  last = t + secs;
}
/** The party's lights, this frame: [{ x, z, size, color, bright }]. None: off. */
export function pools(list) {
  if (!L || (!list.length && !pooled)) return;
  for (let i = 0; i < POOLS; i++) {
    const p = list[i];
    if (p) put(STEPS + i, p.x, p.z, p.size, 0, p.color, p.bright, (now() % 1000) - 0.1, 1.6, 0);
    else put(STEPS + i, 0, 0, 1, 0, '#000', 0, 0, 1, 0);
  }
  pooled = list.length > 0;
}

function draw(r, camera) {
  if (!L.up || (now() > last && !pooled) || camera.position.y > EYE_H * 4) return;
  const planes = r.clippingPlanes;
  const reset = r.info.autoReset;
  L.u.uNow.value = now() % 1000;
  r.clippingPlanes = NO_PLANES;
  r.info.autoReset = false;
  r.render(L.scene, camera);
  r.clippingPlanes = planes;
  r.info.autoReset = reset;
}
