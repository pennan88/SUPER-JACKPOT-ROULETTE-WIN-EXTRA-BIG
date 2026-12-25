// 🏺 What the Dragon Rush machine's made of: the carved cabinet and jewels (assets/props/dragon-rush.bin,
// from scripts/carve-dragon-rush.mjs) and the lacquer, gold, jade and cut stone they're finished in.
// One shader does the lot: every point says for itself how metal, how rough, how much of a gem and how
// lit it is, and how much light gets into the corner it's in. So a whole cabinet's one draw.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { surface } from './surface3d.js';
import { DECK, FLOOR_Y, LEVER, RIG, deckAt } from './dragonplan.js';

// ---------------------------------------------------------------- 📦 the box it comes in
const geos = new Map();
let state = 'coming';
/** A carved piece, by name. It's empty till the box is open: whoever has it needn't do anything then. */
export function carved(name) {
  if (!geos.has(name)) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3)); // (a speck of nothing meanwhile)
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1);
    geos.set(name, g);
    if (state === 'gone') plain(name, g);
  }
  return geos.get(name);
}
/** Where the pieces that move on their own hang on their jewel ({ 'gong/swing': [x, y, z] }). */
export const hang = {};
/** Is the box still on its way? (Dragon Rush isn't put together till it's here: main.js, the wing's wait()) */
export const treasurePending = () => state === 'coming';

async function unpack(buf) {
  const len = new DataView(buf).getUint32(0, true);
  const meta = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, len)));
  const at = 4 + len;
  Object.assign(hang, meta.hang);
  // (every number's packed as the step from the one before: see pack() in scripts/carving.mjs)
  const walk = (from, out, w, f = (v) => v) => {
    const n = from.length / w;
    for (let a = 0; a < w; a++) {
      let v = 0;
      for (let i = 0, j = a * n; i < n; i++, j++) out[i * w + a] = f((v += from[j]), a);
    }
    return out;
  };
  let t = performance.now();
  for (const [name, m] of Object.entries(meta.pieces)) {
    // (a few pieces at a time: whatever else the page is doing gets its turn in between)
    if (performance.now() - t > 12) {
      await new Promise((res) => setTimeout(res));
      t = performance.now();
    }
    const g = carved(name);
    const { n, k, lo } = m;
    const set = (key, arr, w, norm) => g.setAttribute(key, new THREE.BufferAttribute(arr, w, norm));
    set('position', walk(new Uint16Array(buf, at + m.p, n * 3), new Float32Array(n * 3), 3, (v, a) => lo[a] + (v & 65535) * k), 3);
    const o = walk(new Uint16Array(buf, at + m.nm, n * 2), new Float32Array(n * 2), 2, (v) => (v & 65535) / 2047 - 1);
    const nm = new Int16Array(n * 4);
    for (let i = 0; i < n; i++) {
      let x = o[i * 2];
      let y = o[i * 2 + 1];
      const z = 1 - Math.abs(x) - Math.abs(y);
      if (z < 0) [x, y] = [(1 - Math.abs(y)) * (x < 0 ? -1 : 1), (1 - Math.abs(x)) * (y < 0 ? -1 : 1)];
      const l = 32767 / Math.hypot(x, y, z);
      nm[i * 4] = x * l;
      nm[i * 4 + 1] = y * l;
      nm[i * 4 + 2] = z * l;
    }
    set('normal', nm, 4, true);
    set('aCol', walk(new Uint8Array(buf, at + m.c, n * 4), new Uint8Array(n * 4), 4), 4, true);
    set('aSurf', walk(new Uint8Array(buf, at + m.s, n * 4), new Uint8Array(n * 4), 4), 4, true);
    if (m.uv != null) set('uv', walk(new Int32Array(buf, at + m.uv, n * 2), new Float32Array(n * 2), 2, (v) => v / 256), 2);
    g.setIndex(new THREE.BufferAttribute(walk(new Uint16Array(buf, at + m.ix, m.i), new Uint16Array(m.i), 1), 1));
    g.computeBoundingSphere();
    g.computeBoundingBox();
  }
}
// 🪨 the box never came: plain shapes in the same finish, so there's still a machine to play
const STONES = {
  sapph: [0.01, 0.09, 0.95], amethyst: [0.34, 0.02, 0.85], jade: [0.02, 0.3, 0.13], amber: [1, 0.2, 0.01], lantern: [0.8, 0.03, 0.01], ingot: [0.86, 0.5, 0.15],
  dragon: [0.4, 0.01, 0.02], pearl: [0.6, 0.55, 0.52], wild: [0.03, 0.6, 0.25], envelope: [0.7, 0.01, 0.01], cookie: [0.7, 0.35, 0.1], gong: [0.8, 0.45, 0.1],
  firecracker: [0.9, 0.05, 0.01], egg: [0.35, 0.01, 0.03], egg1: [1, 0.25, 0.03], kite: [0.02, 0.5, 0.7], cat: [0.7, 0.68, 0.65], moon: [0.7, 0.6, 0.35], panda: [0.2, 0.2, 0.22], taxman: [0.03, 0.08, 0.05],
};
const CUTS = [
  () => new THREE.IcosahedronGeometry(0.38),
  () => new THREE.CylinderGeometry(0.36, 0.36, 0.2, 6).rotateX(Math.PI / 2),
  () => new THREE.TorusGeometry(0.28, 0.12, 12, 32),
  () => new THREE.OctahedronGeometry(0.4),
];
const PLAIN = {
  // (a back, a body and a sloping deck)
  cabinet: () => [
    mergeGeometries([
      new THREE.BoxGeometry(4.9, 4.9, 0.5).translate(0, RIG.y, -0.95),
      new THREE.BoxGeometry(5, 2.9, 1.5).translate(0, FLOOR_Y + 1.45, -0.05),
      new THREE.BoxGeometry(DECK.w, 0.16, DECK.d).rotateX(DECK.a).translate(...deckAt(0, DECK.d / 2, -0.1)),
    ]),
    { c: [0.05, 0.004, 0.008], r: 0.12 },
  ],
  lever: () => [mergeGeometries([new THREE.SphereGeometry(LEVER.ball, 20, 14).translate(0, LEVER.arm, 0), new THREE.CylinderGeometry(0.05, 0.07, LEVER.arm, 12).translate(0, LEVER.arm / 2, 0)]), { c: [0.75, 0.01, 0.03], r: 0.05 }],
  coin: () => [new THREE.CylinderGeometry(0.18, 0.18, 0.03, 18), { c: [0.86, 0.5, 0.15], m: 1, r: 0.2 }],
};
function plain(name, g) {
  const id = name.slice(2);
  const i = Object.keys(STONES).indexOf(id);
  const made = PLAIN[name]?.() || (name.startsWith('j:') && i >= 0 && [CUTS[i % CUTS.length](), { c: STONES[id], r: 0.1, g: 0.7 }]);
  if (!made) return;
  const f = finished(...made);
  for (const [k, at] of Object.entries(f.attributes)) g.setAttribute(k, at);
  g.setIndex(f.index);
  g.computeBoundingSphere();
}
/** Resolves once the box is open (or never coming: then it's plain stones). */
export const treasure = fetch(new URL('../assets/props/dragon-rush.bin', import.meta.url))
  .then((r) => (r.ok ? new Response(r.body.pipeThrough(new DecompressionStream('deflate'))).arrayBuffer() : Promise.reject(new Error(String(r.status)))))
  .then(unpack)
  .then(() => ((state = 'in'), true))
  .catch((e) => (console.warn('Dragon Rush: no carvings, a plain cabinet instead', e?.message ?? e), (state = 'gone'), geos.forEach((g, name) => plain(name, g)), false));

/** Give a plain three.js shape the same finish as the carved ones: { c, m, r, g, e } (see carving.mjs). */
export function finished(geo, { c = [1, 1, 1], m = 0, r = 0.5, g = 0, e = 0 } = {}) {
  const n = geo.attributes.position.count;
  const col = new Float32Array(n * 4);
  const s = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    col.set([...c.map(Math.sqrt), 1], i * 4);
    s.set([m, r, g, e], i * 4);
  }
  geo.setAttribute('aCol', new THREE.BufferAttribute(col, 4));
  geo.setAttribute('aSurf', new THREE.BufferAttribute(s, 4));
  return geo;
}

// ---------------------------------------------------------------- 🌫️ one little picture of noise
// (smoke on the reels' silk, molten gold running, fingermarks on the lacquer: all this one, sliding)
let noise = null;
export function noiseTex() {
  if (noise) return noise;
  const N = 128;
  const px = new Uint8Array(N * N * 4);
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647), seed / 2147483647);
  for (let ch = 0; ch < 4; ch++) {
    const sum = new Float32Array(N * N);
    // (each channel its own grain: billows, finer billows, streaks, specks)
    for (const [f, a] of [[[4, 0.5], [8, 0.27], [16, 0.15], [32, 0.08]], [[8, 0.5], [16, 0.3], [32, 0.2]], [[2, 0.2], [32, 0.45], [64, 0.35]], [[64, 1]]][ch]) {
      const fx = ch === 2 ? Math.max(2, f >> 3) : f;
      const g = Float32Array.from({ length: fx * f }, rnd);
      for (let y = 0; y < N; y++) {
        const v = (y / N) * f;
        const y0 = v | 0;
        const ty = (v - y0) ** 2 * (3 - 2 * (v - y0));
        for (let x = 0; x < N; x++) {
          const u = (x / N) * fx;
          const x0 = u | 0;
          const tx = (u - x0) ** 2 * (3 - 2 * (u - x0));
          const at = (i, j) => g[((y0 + j) % f) * fx + ((x0 + i) % fx)];
          sum[y * N + x] += a * ((at(0, 0) * (1 - tx) + at(1, 0) * tx) * (1 - ty) + (at(0, 1) * (1 - tx) + at(1, 1) * tx) * ty);
        }
      }
    }
    for (let i = 0; i < sum.length; i++) px[i * 4 + ch] = Math.max(0, Math.min(255, sum[i] * 255));
  }
  noise = new THREE.DataTexture(px, N, N);
  noise.wrapS = noise.wrapT = THREE.RepeatWrapping;
  noise.magFilter = THREE.LinearFilter;
  noise.minFilter = THREE.LinearMipmapLinearFilter;
  noise.generateMipmaps = true;
  noise.anisotropy = 4;
  noise.needsUpdate = true;
  return noise;
}
// the dragon's scales, as bumps: two rows of two, to go round and along it (alpha: how deep in the
// gaps between them you are)
let scaly = null;
function scaleTex() {
  if (scaly) return scaly;
  const N = 128;
  const h = new Float32Array(N * N);
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      // (each scale's a rounded tongue lying over the row behind it)
      let best = 0;
      for (let row = -1; row <= 2; row++) {
        const v = (y / N) * 2 - row; // 0 at its root, 1.45 at its tip
        if (v < 0 || v > 1.5) continue;
        const u = ((((x / N) * 2 + (row & 1) * 0.5) % 1) + 1) % 1;
        const w = 0.52 * Math.sqrt(Math.max(0, 1 - Math.max(0, (v - 0.55) / 0.95) ** 2));
        const e = w - Math.abs(u - 0.5);
        if (e <= 0) continue;
        const top = 0.25 + 0.5 * v + 0.12 * Math.min(1, e / 0.12) - 0.35 * (u - 0.5) ** 2 + 0.05 * Math.max(0, 1 - Math.abs(u - 0.5) / 0.05);
        best = Math.max(best, top * Math.min(1, e / 0.05));
      }
      h[y * N + x] = best;
    }
  const px = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const at = (i, j) => h[((j + N) % N) * N + ((i + N) % N)];
      const dx = (at(x + 1, y) - at(x - 1, y)) * 7;
      const dy = (at(x, y + 1) - at(x, y - 1)) * 7;
      const l = Math.hypot(dx, dy, 1);
      px.set([(0.5 - dx / l / 2) * 255, (0.5 - dy / l / 2) * 255, (0.5 + 0.5 / l) * 255, Math.min(255, 60 + 220 * Math.max(0, at(x, y) - 0.12))], (y * N + x) * 4);
    }
  const t = new THREE.DataTexture(px, N, N);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return (scaly = t);
}

// ---------------------------------------------------------------- ✨ the finish
const VERT = /* glsl */ `
attribute vec4 aCol;
attribute vec4 aSurf;
varying vec4 vCol;
varying vec4 vSurf;
varying vec3 vObj;
varying float vWorldY;
`;
const FRAG = /* glsl */ `
uniform sampler2D uNoise;
uniform float uTime;
uniform float uGlow;
uniform float uWin;
uniform float uDim;
uniform float uWake;
varying vec4 vCol;
varying vec4 vSurf;
varying vec3 vObj;
varying float vWorldY;
vec3 room(vec3 d, float r) {
  #ifdef USE_ENVMAP
    return textureCubeUV(envMap, inverseTransformDirection(d, viewMatrix), r).rgb;
  #else
    return vec3(0.2) * max(0.0, d.y);
  #endif
}
`;
// what happens to the light once it's been added up
const FINISH = /* glsl */ `
  float corner = vCol.a;
  reflectedLight.indirectDiffuse *= corner;
  reflectedLight.indirectSpecular *= mix(corner * corner, 1.0, 0.12);
  reflectedLight.directDiffuse *= mix(1.0, corner, 0.75);
  reflectedLight.directSpecular *= mix(1.0, corner, 0.75);
  float NV = saturate(dot(geometryNormal, geometryViewDir));
  float edge = pow(1.0 - NV, 3.0);
  if (vSurf.z > 0.85) {
    // a cut stone: light goes in, off the facets behind, and out again
    vec3 ray = refract(-geometryViewDir, geometryNormal, 0.56);
    float a = floor(atan(vObj.y, vObj.x) * 1.90986 + 0.5) / 1.90986;
    vec3 far = normalize(vec3(cos(a) * 0.66, sin(a) * 0.66, 0.75));
    vec3 one = reflect(ray, far);
    vec3 two = reflect(one, normalize(vec3(-far.xy, far.z)));
    vec3 inside = room(one, 0.05) * 0.8 + room(two, 0.12) * vec3(1.15, 1.0, 0.9);
    vec3 dye = diffuseColor.rgb;
    float fire = dot(inside, vec3(0.3, 0.5, 0.2));
    // (deep where the light's come a long way through it, nearly clear where it's bright)
    vec3 body = dye * (0.12 + 1.9 * fire) + mix(dye, vec3(1.0), 0.35) * smoothstep(0.7, 2.6, fire) * 0.55;
    reflectedLight.directDiffuse *= 0.12;
    reflectedLight.indirectDiffuse *= 0.35;
    totalEmissiveRadiance += body * mix(0.45, 1.0, corner) * GEM + dye * edge * 0.35;
  } else if (vSurf.z > 0.5) {
    // jade: the light soaks in and comes back out green
    totalEmissiveRadiance += diffuseColor.rgb * (0.1 + 0.3 * edge) * (0.4 + 0.6 * corner);
  } else if (vSurf.z > 0.2) {
    // mother-of-pearl
    vec3 nacre = 0.5 + 0.5 * cos(6.2832 * (NV * 1.15 + vec3(0.0, 0.3, 0.62)));
    reflectedLight.indirectSpecular *= 0.6 + 1.6 * nacre;
    reflectedLight.indirectDiffuse *= 0.62 + 0.5 * nacre;
    reflectedLight.directDiffuse *= 0.55;
  }
  totalEmissiveRadiance += diffuseColor.rgb * uWin * (0.35 + 1.5 * edge);
`;
/**
 * The machine's finish. Everything's in the points themselves; the uniforms are the machine's moods:
 * uGlow (its lit bits), uWin (a winning jewel), uDim (everybody else's), uWake (the dragon's awake).
 * scales: the dragon's body. clip: [y0, y1], only drawn between those heights (the reels' window).
 */
export function finish({ scales = false, clip = null, gem = 1, env = 1, uniforms = {} } = {}) {
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 1, roughness: 1, envMapIntensity: env });
  const u = (mat.userData.u = { uNoise: { value: noiseTex() }, uTime: { value: 0 }, uGlow: { value: 1 }, uWin: { value: 0 }, uDim: { value: 1 }, uWake: { value: 0 }, ...uniforms });
  mat.defines = { ...mat.defines, GEM: gem.toFixed(2) };
  surface(mat, 'own', { rim: 0.6 }); // (its wear's its own, below: just the edge of light)
  if (scales) {
    mat.normalMap = scaleTex();
    mat.normalMap.repeat.set(6, 6.2);
    mat.normalScale.set(1, 1);
    mat.defines.SCALES = 1;
  }
  const window_ = clip ? `if (vWorldY > ${clip[1].toFixed(4)} || vWorldY < ${clip[0].toFixed(4)}) discard;` : '';
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = VERT + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n\tvCol = aCol;\n\tvSurf = aSurf;\n\tvObj = position;\n\tvWorldY = (modelMatrix * vec4(transformed, 1.0)).y;');
    const put = (tag, code) => (sh.fragmentShader = sh.fragmentShader.replace(`#include <${tag}>`, code));
    // (the noise and the room's reflections have to know the env map's there: after its own functions)
    put('normalmap_pars_fragment', '#include <normalmap_pars_fragment>\n' + FRAG);
    put('clipping_planes_fragment', '#include <clipping_planes_fragment>\n\t' + window_);
    put('map_fragment', '#include <map_fragment>\n\tdiffuseColor.rgb *= vCol.rgb * vCol.rgb;');
    put(
      'normal_fragment_maps',
      scales
        ? '#ifdef SCALES\n\tfloat scaly = step(0.0005, abs(vNormalMapUv.x) + abs(vNormalMapUv.y));\n\tvec4 bump = texture2D(normalMap, vNormalMapUv);\n\tif (scaly > 0.5) {\n\t\tvec3 mapN = bump.xyz * 2.0 - 1.0;\n\t\tnormal = normalize(tbn * mapN);\n\t\tdiffuseColor.rgb *= mix(vec3(0.3, 0.2, 0.14), vec3(1.0), bump.a);\n\t}\n#endif'
        : '#include <normal_fragment_maps>'
    );
    // (nobody's lacquer is spotless: a breath of fingermarks, and gold that isn't the same all over)
    put('roughnessmap_fragment', 'float smudge = texture2D(uNoise, vObj.xy * 0.9 + vObj.z * 0.37).r - 0.5;\n\tfloat roughnessFactor = clamp(vSurf.y + smudge * (vSurf.x > 0.5 ? 0.22 : 0.07) * (1.0 - vSurf.z), 0.03, 1.0);');
    put('metalnessmap_fragment', 'float metalnessFactor = vSurf.x;');
    put(
      'emissivemap_fragment',
      `totalEmissiveRadiance = diffuseColor.rgb * vSurf.w * uGlow * 1.6;
      #ifdef SCALES
        // (waking up: light runs down its body, under the scales)
        float run = fract(vNormalMapUv.y * 0.0085 - uTime * 0.55);
        totalEmissiveRadiance += vec3(1.0, 0.3, 0.05) * uWake * scaly * (0.10 + 1.5 * smoothstep(0.72, 1.0, run)) * (1.25 - bump.a);
      #endif`
    );
    put('lights_fragment_end', '#include <lights_fragment_end>\n' + FINISH);
    put('opaque_fragment', 'outgoingLight *= uDim;\n#include <opaque_fragment>');
  };
  // (what makes it a different program: two finishes alike share one)
  mat.customProgramCacheKey = () => `treasure${scales ? 's' : ''}${window_}`;
  return mat;
}
