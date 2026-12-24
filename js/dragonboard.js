// 💎 What's behind the glass of the Dragon Rush machine: the jewels, the night silk they lie on, the
// spots that turn to molten gold under them, their numbers, and the glass itself. All of it in the
// reels' own units (a cell is 1 across, the middle of the middle one at 0, 0).
import * as THREE from 'three';
import { COLS, MULT_MAX, ROWS } from './rush-math.js';
import { RIG } from './dragonplan.js';
import { carved, finish, hang, noiseTex } from './treasure.js';
import { canvas, glowTexture, roundRect, tex, write } from './dragonglass.js';

const N = COLS * ROWS;
const TOP = ROWS / 2;
/** Only drawn inside the reels' window: symbols fall in from its top edge and out of its bottom one. */
const CLIP = [RIG.y - TOP * RIG.k, RIG.y + TOP * RIG.k];
export const xOf = (c) => c - (COLS - 1) / 2;
export const yOf = (r) => (ROWS - 1) / 2 - r;

/** Over this a spot's the good stuff: ×512, ×1024 and whatever adds up to more than ×256. (Its shader tier, log2 / 10, a hair over ×256's.) */
const TOP_SPOT = 256;
const TOP_TIER = 0.803;

export const JEWELS = ['sapph', 'amethyst', 'jade', 'amber', 'lantern', 'ingot', 'dragon', 'pearl', 'envelope', 'cookie', 'gong', 'firecracker', 'egg', 'egg1', 'wild', 'kite', 'cat', 'moon', 'panda', 'taxman'];
// (the bits of them that move by themselves)
const MOVING = { gong: 'swing', kite: 'tail', cat: 'paw' };

/** One of every jewel, to clone. mat: the finish they all share. */
export function buildJewels(mat) {
  const kinds = {};
  for (const id of JEWELS) {
    const o = (kinds[id] = new THREE.Mesh(carved('j:' + id), mat));
    o.name = id;
    o.frustumCulled = false; // (they only ever are behind the glass, and a few spheres cost more to test than to draw)
    const part = MOVING[id];
    if (!part) continue;
    const p = new THREE.Mesh(carved(`j:${id}/${part}`), mat);
    p.name = part;
    p.frustumCulled = false;
    o.add(p);
  }
  return kinds;
}
/** The box is open: hang the moving bits where they go. */
export function hangJewels(kinds) {
  for (const [key, at] of Object.entries(hang)) {
    const [id, part] = key.split('/');
    kinds[id]?.getObjectByName(part)?.position.set(...at);
  }
}

// ---------------------------------------------------------------- 🌌 the silk, and the gold that melts into it
const SILK_VERT = /* glsl */ `
varying vec3 vRig;
varying vec3 vEye;
void main() {
  vRig = (modelMatrix * vec4(position, 1.0)).xyz;
  vEye = cameraPosition;
  vRig = (vRig - vec3(0.0, RIG_Y, 0.0)) / RIG_K;
  vEye = (vEye - vec3(0.0, RIG_Y, 0.0)) / RIG_K;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const SILK_FRAG = /* glsl */ `
uniform sampler2D uNoise;
uniform sampler2D uSpots;
uniform float uTime;
uniform float uMode;
uniform float uPulse;
varying vec3 vRig;
varying vec3 vEye;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float box(vec2 p, float half_, float r) {
  vec2 q = abs(p) - half_ + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}
// gold, then ruby, amethyst, sapphire
vec3 heat(float tier) {
  vec3 c = mix(vec3(1.0, 0.42, 0.06), vec3(1.0, 0.1, 0.09), smoothstep(0.1, 0.3, tier));
  c = mix(c, vec3(0.62, 0.12, 1.0), smoothstep(0.4, 0.55, tier));
  return mix(c, vec3(0.1, 0.42, 1.0), smoothstep(0.62, 0.75, tier));
}
// …and over ×256 it's gold again, but straight out of the furnace: from a dark red skin to yellow heat.
// (A clean step up to it, never a blend: halfway from sapphire to gold is grey)
vec3 molten(float t) {
  vec3 c = mix(vec3(0.2, 0.014, 0.0), vec3(1.0, 0.17, 0.008), smoothstep(0.0, 0.42, t));
  c = mix(c, vec3(1.25, 0.5, 0.03), smoothstep(0.36, 0.78, t));
  return mix(c, vec3(1.75, 1.02, 0.16), smoothstep(0.78, 1.2, t));
}
void main() {
  // where you're looking through the reels' own plane: so a cell's always right behind its jewel,
  // wherever you stand, though the silk's a hand's breadth further back
  vec2 p = vEye.xy + (vRig.xy - vEye.xy) * (vEye.z / (vEye.z - vRig.z));
  vec2 s = vRig.xy;

  // night silk: slow folds, smoke drifting up it
  vec2 warp = texture2D(uNoise, s * 0.035 + vec2(uTime * 0.004, -uTime * 0.006)).rg - 0.5;
  float fold = texture2D(uNoise, vec2(s.x * 0.05 + s.y * 0.018, s.y * 0.022) + warp * 0.22).r;
  float smoke = texture2D(uNoise, s * vec2(0.06, 0.045) + warp * 0.3 + vec2(0.0, -uTime * 0.013)).g;
  vec3 deep = mix(vec3(0.014, 0.002, 0.007), vec3(0.012, 0.004, 0.03), uMode);
  vec3 lit = mix(vec3(0.15, 0.011, 0.016), vec3(0.12, 0.018, 0.2), uMode);
  float glow = exp(-dot(s, s) * 0.055);
  vec3 col = mix(deep, lit, (0.18 + 0.82 * glow) * smoothstep(0.25, 0.85, fold));
  col += mix(vec3(0.17, 0.035, 0.014), vec3(0.2, 0.05, 0.16), uMode) * pow(smoke, 3.0) * (0.35 + 0.65 * smoothstep(3.5, -3.5, s.y));
  // embers coming up through it
  for (int i = 0; i < 2; i++) {
    float k = 1.6 + float(i) * 1.3;
    vec2 q = s * k + vec2(sin(uTime * 0.5 + s.y * 0.8) * 0.25, -uTime * (0.35 + 0.22 * float(i)) * (1.0 + uMode));
    vec2 id = floor(q);
    float h = hash(id + float(i) * 17.0);
    vec2 at = 0.25 + 0.5 * vec2(hash(id + 3.1), hash(id + 7.7));
    float d = length(fract(q) - at);
    float on = step(0.78 - 0.16 * uMode, h) * (0.55 + 0.45 * sin(uTime * (2.0 + 4.0 * h) + h * 40.0));
    col += mix(vec3(1.0, 0.3, 0.05), vec3(1.0, 0.55, 0.2), uMode) * on * (0.9 * exp(-d * d * 900.0) + 0.1 * exp(-d * d * 60.0));
  }

  // the cells
  vec2 g = p + vec2(COLS * 0.5, ROWS * 0.5);
  vec2 cell = floor(g);
  vec2 f = fract(g) - 0.5;
  float inside = step(0.0, g.x) * step(g.x, COLS) * step(0.0, g.y) * step(g.y, ROWS);
  float aa = fwidth(g.x) * 1.2;
  float d = box(f, 0.478, 0.09);
  float well = smoothstep(0.0, -0.16, d);
  // each a shallow dish let into the silk: dark round the rim, a hairline of gold on it
  col *= mix(0.5, 1.0, mix(1.0, well, inside));
  float rim = (1.0 - smoothstep(0.004, 0.004 + aa, abs(d))) * inside;
  float sheen = 0.45 + 0.55 * smoothstep(-0.5, 0.5, f.y * 0.8 - f.x * 0.45);
  col += vec3(0.5, 0.25, 0.08) * rim * 0.42 * sheen * (1.0 + uPulse);

  // a spot: x its size (tier), y how much of it there is, z how it's popping
  vec4 spot = texture2D(uSpots, (cell + 0.5) / vec2(COLS, ROWS)) * inside;
  if (spot.y > 0.003) {
    float tier = spot.x;
    float marked = 1.0 - step(0.02, tier);
    vec2 q = f / (0.92 + 0.12 * spot.z);
    float e = box(q, 0.462, 0.1);
    float in_ = 1.0 - smoothstep(-aa, aa, e);
    float top = step(TOP_TIER, tier);
    float m = clamp((tier - TOP_TIER) / (1.0 - TOP_TIER), 0.0, 1.0); // (how far over: 1 is ×1024)
    vec3 hot = mix(heat(tier), vec3(1.1 + 0.5 * m, 0.42 + 0.3 * m, 0.04 + 0.03 * m), top);
    // (melting: two sheets of noise sliding over one another, hottest where they meet, a dark skin between)
    vec2 u = p * 0.21 + cell * 0.37;
    float a = texture2D(uNoise, u + vec2(uTime * 0.021, uTime * 0.012)).r;
    float b = texture2D(uNoise, u * 1.35 - vec2(uTime * 0.016, -uTime * 0.024) + a * 0.13).g;
    float vein = 1.0 - smoothstep(0.0, 0.17, abs(a - b + 0.02));
    float body = 0.5 + 0.5 * smoothstep(0.3, 0.75, b);
    float edge = exp(e * 11.0);
    float breathe = 0.86 + 0.14 * sin(uTime * (1.6 + 3.0 * tier) + cell.x * 1.7 + cell.y * 2.3);
    vec3 melt = hot * hot * (0.03 + 0.1 * body) + hot * hot * vein * 0.42 * breathe + hot * edge * edge * (0.5 + 0.5 * tier) * breathe;
    melt += hot * vein * vein * vein * 0.14;
    // (the big ones boil: rivers of it running through a skin that keeps breaking, light racing round
    // the rim, one for ×512, two for ×1024)
    vec2 w = p * 0.33 + cell * 0.41 + (vec2(a, b) - 0.5) * 0.4;
    float c1 = texture2D(uNoise, w + vec2(uTime * 0.05, -uTime * 0.031)).g;
    float c2 = texture2D(uNoise, w * 1.6 - vec2(uTime * 0.022, uTime * 0.063)).r;
    float river = 1.0 - smoothstep(0.0, 0.1, abs(c1 - c2));
    float crack = 1.0 - smoothstep(0.0, 0.09, abs(c1 + c2 - 1.06));
    float run = pow(0.5 + 0.5 * cos((1.0 + step(0.99, m)) * atan(f.y, f.x + 1e-5) - uTime * (2.0 + 1.5 * m)), 6.0);
    float heat_ = 0.1 + 0.04 * m + 0.3 * smoothstep(0.36, 0.72, c1) + river * (0.4 + 0.1 * m) + crack * m * 0.55 + edge * edge * (0.28 + 0.3 * m) + edge * run * (0.25 + 0.35 * m);
    melt = mix(melt, molten(heat_) * breathe, top);
    // (just marked, so far: a gold frame and a breath of warmth)
    float line = 1.0 - smoothstep(0.014, 0.014 + aa, abs(e + 0.02));
    vec3 mark = col + vec3(0.32, 0.12, 0.02) * edge * 0.6 + vec3(1.0, 0.56, 0.16) * line * 0.6;
    vec3 on = mix(melt, mark, marked) + hot * spot.z * 0.6;
    col = mix(col, on, in_ * spot.y);
    col += hot * exp(-max(e, 0.0) * 26.0) * (1.0 - in_) * spot.y * (1.0 - marked) * (0.35 + 0.25 * m);
  }
  // the light doesn't reach into the corners
  col *= smoothstep(5.6, 2.6, length(s)) * 0.6 + 0.4;
  gl_FragColor = vec4(col * (1.0 + 0.5 * uPulse), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export class DragonBoard {
  constructor(rig) {
    this.rig = rig;
    // the spots, as a tiny picture for the shader: one pixel a cell
    this.spotPx = new Uint8Array(N * 4);
    this.spotTex = new THREE.DataTexture(this.spotPx, COLS, ROWS);
    this.spotTex.needsUpdate = true;
    this.silk = new THREE.Mesh(
      new THREE.PlaneGeometry(COLS + 1.24, ROWS + 1.24),
      new THREE.ShaderMaterial({
        defines: { RIG_K: RIG.k.toFixed(4), RIG_Y: RIG.y.toFixed(4), COLS: COLS.toFixed(1), ROWS: ROWS.toFixed(1), TOP_TIER: TOP_TIER.toFixed(3) },
        uniforms: { uNoise: { value: noiseTex() }, uSpots: { value: this.spotTex }, uTime: { value: 0 }, uMode: { value: 0 }, uPulse: { value: 0 } },
        vertexShader: SILK_VERT,
        fragmentShader: SILK_FRAG,
      })
    );
    this.silk.position.z = -0.62;
    rig.add(this.silk);

    // every jewel's shadow on it
    this.shadows = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(1.15, 1.15),
      new THREE.MeshBasicMaterial({ map: glowTexture('rgba(255,255,255,0.8)', 'rgba(255,255,255,0)', 64), color: 0x000000, transparent: true, depthWrite: false }),
      N * 2
    );
    this.shadows.frustumCulled = false;
    this.shadows.renderOrder = -3;
    rig.add(this.shadows);

    // the numbers on the spots: one picture of every value, all 49 one draw. Every doubling up to
    // ×1024 is painted now; anything else (the moon adds spots up: ×6, ×12…) gets a spare tile when it turns up
    const A = (this.atlas = { cols: 6, rows: 6, w: 168, h: 84, tiles: new Map(), free: [], fixed: 0 });
    const [c, g] = canvas(A.cols * A.w, A.rows * A.h, true);
    A.g = g;
    A.tex = tex(c);
    for (let i = 0; i < A.cols * A.rows; i++) A.free.push(i);
    for (let v = 2; v <= MULT_MAX; v *= 2) this.tile(v);
    A.fixed = A.tiles.size;
    const geo = new THREE.PlaneGeometry(0.56, 0.28);
    this.tiles = new THREE.InstancedBufferAttribute(new Float32Array(N), 1).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aTile', this.tiles);
    const mat = new THREE.MeshBasicMaterial({ map: A.tex, transparent: true, depthWrite: false, toneMapped: false });
    mat.onBeforeCompile = (sh) => {
      sh.vertexShader =
        'attribute float aTile;\n' +
        sh.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>\n\tvMapUv = (vec2(mod(aTile, ${A.cols}.0), ${A.rows - 1}.0 - floor(aTile / ${A.cols}.0)) + uv) / vec2(${A.cols}.0, ${A.rows}.0);`);
    };
    mat.customProgramCacheKey = () => 'dragon-badges';
    this.badges = new THREE.InstancedMesh(geo, mat, N);
    this.badges.frustumCulled = false;
    this.badges.renderOrder = 2;
    rig.add(this.badges);

    this.spots = Array.from({ length: N }, (_, i) => ({ c: Math.floor(i / ROWS), r: i % ROWS, v: 0, tile: 0, pop: 0, alpha: 1, fade: 0 }));
    this.dirty = true;

    // the glass over it all: curved a little, nothing to see but what it reflects
    const G = new THREE.PlaneGeometry(COLS + 0.1, ROWS + 0.1, 16, 16);
    const P = G.attributes.position;
    for (let i = 0; i < P.count; i++) {
      const u = P.getX(i) / (COLS / 2);
      const v = P.getY(i) / (ROWS / 2);
      P.setZ(i, 0.34 * (1 - u * u) * (1 - v * v * 0.6));
    }
    G.computeVertexNormals();
    const pane = new THREE.MeshStandardMaterial({ color: 0x000000, roughness: 0.06, metalness: 0, envMapIntensity: 0.2, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    // (the lamps themselves hardly show in it: a glare in the middle of the reels is just in the way)
    pane.onBeforeCompile = (sh) => (sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n\treflectedLight.directSpecular *= 0.05;'));
    pane.customProgramCacheKey = () => 'dragon-glass';
    this.glass = new THREE.Mesh(G, pane);
    this.glass.position.z = 0.4;
    this.glass.renderOrder = 4;
    rig.add(this.glass);
    this.sync(0, []);
  }

  /** The picture of ×v (painted the first time a value turns up). */
  tile(v) {
    const A = this.atlas;
    if (A.tiles.has(v)) return A.tiles.get(v);
    if (!A.free.length) {
      // every spare one's taken: hand back one that's not on the board any more
      const used = new Set(this.spots?.map((s) => s.v));
      for (const [val, i] of A.tiles)
        if (i >= A.fixed && !used.has(val)) {
          A.tiles.delete(val);
          A.free.push(i);
          break;
        }
    }
    // (still none: that many different odd spots at once. The nearest doubling will do)
    if (!A.free.length) return A.tiles.get(2 ** Math.min(10, Math.max(1, Math.round(Math.log2(v)))));
    const i = A.free.shift();
    const g = A.g;
    const { w, h } = A;
    g.save();
    g.translate((i % A.cols) * w, Math.floor(i / A.cols) * h);
    g.clearRect(0, 0, w, h);
    const text = `×${v}`;
    g.font = '800 46px Inter, "Segoe UI", system-ui, sans-serif';
    const bw = Math.min(w - 8, Math.max(84, g.measureText(text).width + 40));
    roundRect(g, w - 4 - bw, 10, bw, h - 20, (h - 20) / 2);
    g.fillStyle = 'rgba(12, 3, 4, 0.92)';
    g.fill();
    g.lineWidth = 4;
    g.strokeStyle = v > TOP_SPOT ? '#ffcf5a' : v >= 128 ? '#7fb8ff' : v >= 32 ? '#c79bff' : v >= 8 ? '#ff8b7a' : '#eebd68';
    g.stroke();
    write(g, text, w - 4 - bw / 2, h / 2 + 2, bw - 24, 46, { font: 'Inter, "Segoe UI", system-ui, sans-serif', fill: '#fff3d8', edge: 0 });
    g.restore();
    A.tex.needsUpdate = true;
    A.tiles.set(v, i);
    return i;
  }
  /** Every frame: the spots, the numbers and the shadows, where they are now. */
  sync(t, jewels, eye = null) {
    this.silk.material.uniforms.uTime.value = t;
    const m = (this._m ||= new THREE.Matrix4());
    const q = (this._q ||= new THREE.Quaternion());
    const p = (this._p ||= new THREE.Vector3());
    const s = (this._s ||= new THREE.Vector3());
    // (shadows a little below what throws them, and further back: moved out so they still are from where you look)
    let n = 0;
    const z = -0.6;
    const ex = eye ? eye.x : 0;
    const ey = eye ? eye.y : 0;
    const k = eye && eye.z > 1 ? (eye.z - z) / eye.z : 1;
    for (const o of jewels) {
      if (n >= this.shadows.instanceMatrix.count) break;
      if (Math.abs(o.position.y) > TOP - 0.3 || Math.abs(o.position.x) > COLS / 2) continue;
      const b = o.scale.x;
      p.set(ex + (o.position.x + 0.05 - ex) * k, ey + (o.position.y - 0.1 - ey) * k, z);
      this.shadows.setMatrixAt(n++, m.compose(p, q, s.set(b, b, 1)));
    }
    this.shadows.count = n;
    this.shadows.instanceMatrix.needsUpdate = true;

    const live = this.spots.some((x) => x.v);
    if (!live && !this.dirty) return;
    this.dirty = live;
    n = 0;
    // (a number floats a hand's breadth in front of its cell, so it's moved, and shrunk, to where you see
    // it lying in the cell's corner. Never more than a cell: from right beside the glass it would fly off)
    const bz = 0.42;
    const near = eye && eye.z > 1 ? bz / eye.z : 0;
    const nudge = (from, to) => Math.max(-0.9, Math.min(0.9, (to - from) * near));
    const small = 1 - Math.min(0.1, near);
    this.spots.forEach((x) => {
      const i = ((ROWS - 1 - x.r) * COLS + x.c) * 4;
      // (×256 is 204 of 255: ×258 has to be more, or it's still a sapphire)
      this.spotPx[i] = x.v >= 2 ? Math.max(x.v > TOP_SPOT ? 206 : 0, Math.round((Math.log2(x.v) / 10) * 255)) : 0;
      this.spotPx[i + 1] = x.v ? Math.round(x.alpha * 255) : 0;
      this.spotPx[i + 2] = Math.round(Math.max(0, x.pop) * 255);
      if (x.v < 2 || x.alpha < 0.5) return;
      const b = 1 + 0.6 * x.pop;
      // (popping, it grows out of that corner: it never hangs over the next cell)
      const bx = xOf(x.c) + 0.47 - 0.28 * b;
      const by = yOf(x.r) - 0.47 + 0.14 * b;
      this.badges.setMatrixAt(n, m.compose(p.set(bx + nudge(bx, ex), by + nudge(by, ey), bz), q, s.set(b * small, b * small, 1)));
      this.tiles.setX(n++, x.tile);
    });
    this.badges.count = n;
    this.spotTex.needsUpdate = true;
    this.badges.instanceMatrix.needsUpdate = true;
    this.tiles.needsUpdate = true;
  }
}

/** The finishes the jewels come in: lying there, and lit up because they've won. */
export const jewelFinish = () => finish({ clip: CLIP, gem: 1.05 });
/** A little sign on the front of a jewel (WILD). */
export function sign(text) {
  const [c, g] = canvas(256, 72);
  write(g, text, 128, 38, 240, 60, { edge: 0.14, space: 0.06 });
  const mat = new THREE.MeshBasicMaterial({ map: tex(c), transparent: true, depthWrite: false, toneMapped: false });
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = 'varying float vWorldY;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n\tvWorldY = (modelMatrix * vec4(transformed, 1.0)).y;');
    sh.fragmentShader = 'varying float vWorldY;\n' + sh.fragmentShader.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n\tif (vWorldY > ${CLIP[1].toFixed(4)} || vWorldY < ${CLIP[0].toFixed(4)}) discard;`);
  };
  mat.customProgramCacheKey = () => 'dragon-sign';
  const m = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.2), mat);
  m.position.set(0, -0.34, 0.36);
  m.renderOrder = 1;
  return m;
}
