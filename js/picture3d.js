// 📸 The picture: what the casino's frame goes through between being drawn and being seen. A soft glow
// round everything that shines, a bit of dark where things stand on the floor and meet the walls, and
// your drunk eyes last of all (drunk3d.js). One chain, one copy of the frame, whoever's in it.
//
// The casino's drawn onto a sheet of glass of our own (the same samples and the same colours as the
// canvas), and everything that asks for "the canvas" meanwhile gets the glass. From there:
//   the glass → a picture and how far off everything in it is
//             → 🌑 the corners (ambient occlusion): half size, a few looks round each spot, smoothed
//             → ✨ the glow (bloom): only what shines, in smaller and smaller pictures, added up again
//             → the canvas (or your drunk eyes, and then the canvas)
//
// Why the film curve (ACES) isn't done here, once, at the end: every material already goes through it as
// it's drawn, with its own room's exposure (the boutique's, the kitchen's, the lights going down for a
// jackpot), and the signs and screens on purpose don't. Glass, smoke and glows are mixed with what's
// behind them after it. Drawn the other way round, in light instead of in colours, every one of those
// mixes would come out different, and every shader in the casino would have to be made twice. This way a
// spot that nothing glows on and that's no corner is, to the last bit, the colour it always was.
//
// So how does it know what shines? Every solid thing that's drawn leaves a number on the glass (the
// stencil): 0, or what sort of light it is (shines(), below). No thing's drawn twice for it and no shader
// knows about it. White paper, skin, chips and the felt say 0, however bright they are.
//
// All of it follows the dial (quality.js). Off, the casino's drawn straight onto the canvas.
// (console) casino.picture: .on(false), .bloom(false), .ao(false), .aces(false), .show('ao'), .tune, await .cost()

import * as THREE from 'three';
import { quality, onQuality } from './quality.js';
import { toMake, leaveLine } from './compile.js';

// ---------- what shines ----------
const SCREEN = 1; // a lit picture: slot screens, the big board, a sign with a light in it
const NEON = 2; // letters cut out of light
const LAMP = 3; // bulbs, tubes, lamp shades
const SPARKLE = 4; // things that glow a bit by themselves: a chandelier's crystals, a warning light
const LANTERN = 5; // a flame behind silk or glass: more light in there than its colour lets on
const BULB = 6; // a bare bulb a long way off: hardly any of it to see, and a lot of light
//            how much of it, from how bright, all of it from this bright, how much of that if it's white
const SHINE = {
  [SCREEN]: [0.55, 0.5, 0.95, 0.3], [NEON]: [1, 0.25, 0.7, 0.8], [LAMP]: [1, 0.3, 0.8, 1], [SPARKLE]: [0.6, 0.62, 1, 0.8],
  [LANTERN]: [1, 0.3, 0.8, 1], [BULB]: [1, 0.3, 0.8, 1],
};
// …and how many times as much again. (A sheet of colours only goes up to white, so this rides along next to
// the colour, in the sheet's fourth number, and is put back in where there's room for it: DOWN)
const MORE = { [LANTERN]: 2, [BULB]: 8 };
const MOST = 16;
/**
 * What sort of light a material is: 0 none, -1 don't ask (you see through it: what's behind it counts).
 * All over the casino "toneMapped: false" is how a thing says it shines by itself, so that's what this
 * goes by. One that's only paper says so (userData.shine = 0), and a light it wouldn't know for one too (3).
 * Lanterns (5) and little bare bulbs (6) always say so themselves: nothing else gets that much.
 */
export function shines(m) {
  if (m.transparent || m.transmission > 0) return -1;
  const own = m.userData.shine;
  if (own !== undefined) return own;
  if (m.depthFunc === THREE.AlwaysDepth) return 0; // (a speech bubble)
  if (m.toneMapped === false) {
    if (m.isShaderMaterial) return SCREEN;
    if (m.isMeshBasicMaterial || m.isMeshStandardMaterial) return m.map ? (m.alphaTest > 0 ? NEON : SCREEN) : LAMP;
    return 0; // (confetti)
  }
  if (!m.emissive) return 0;
  const k = m.emissiveIntensity;
  if (k < 0.75 || Math.max(m.emissive.r, m.emissive.g, m.emissive.b) * k < 0.75) return 0;
  return m.emissiveMap ? (k >= 1 ? SCREEN : 0) : SPARKLE;
}

// ---------- the shaders ----------
const VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const LIGHT = /* glsl */ `
vec3 toLight(vec3 c) { return mix(pow((c + 0.055) / 1.055, vec3(2.4)), c / 12.92, vec3(lessThanEqual(c, vec3(0.04045)))); }
vec3 toColor(vec3 c) { return mix(pow(max(c, 0.0), vec3(1.0 / 2.4)) * 1.055 - 0.055, c * 12.92, vec3(lessThanEqual(c, vec3(0.0031308)))); }
`;
// ✨ 1. what shines, off the picture (drawn once a sort, and only where the glass says that sort is)
const PICK = /* glsl */ `
uniform highp sampler2D uPic;
uniform vec4 uSort;
uniform float uMore;
void main() {
  vec4 c = texelFetch(uPic, ivec2(gl_FragCoord.xy), 0);
  float hi = max(c.r, max(c.g, c.b)), lo = min(c.r, min(c.g, c.b));
  float k = uSort.x * smoothstep(uSort.y, uSort.z, hi) * mix(1.0, uSort.w, smoothstep(0.4, 0.85, lo / max(hi, 0.001)));
  gl_FragColor = vec4(c.rgb * k * c.a, uMore);
}`;
// 2. half the size, and half again: thirteen looks, so a single bulb doesn't twinkle as you walk
const DOWN = /* glsl */ `
uniform highp sampler2D uFrom;
uniform vec2 uPx; // one of the bigger one's
uniform float uFirst;
varying vec2 vUv;
vec3 at(float x, float y) { vec4 c = textureLod(uFrom, vUv + uPx * vec2(x, y), 0.0); return uFirst > 0.5 ? c.rgb * c.rgb * (1.0 + ${MOST.toFixed(1)} * c.a) : c.rgb; }
void main() {
  vec3 mid = at(0.0, 0.0);
  vec3 near = at(-1.0, -1.0) + at(1.0, -1.0) + at(-1.0, 1.0) + at(1.0, 1.0);
  vec3 side = at(-2.0, 0.0) + at(2.0, 0.0) + at(0.0, -2.0) + at(0.0, 2.0);
  vec3 edge = at(-2.0, -2.0) + at(2.0, -2.0) + at(-2.0, 2.0) + at(2.0, 2.0);
  gl_FragColor = vec4(mid * 0.125 + near * 0.125 + side * 0.0625 + edge * 0.03125, 1.0);
}`;
// 3. …and back up, each laid over the one it was made from
const UP = /* glsl */ `
uniform highp sampler2D uFrom;
uniform vec2 uPx;
uniform float uK;
varying vec2 vUv;
vec3 at(float x, float y) { return textureLod(uFrom, vUv + uPx * vec2(x, y), 0.0).rgb; }
void main() {
  vec3 c = at(0.0, 0.0) * 4.0 + (at(-1.0, 0.0) + at(1.0, 0.0) + at(0.0, -1.0) + at(0.0, 1.0)) * 2.0
    + at(-1.0, -1.0) + at(1.0, -1.0) + at(-1.0, 1.0) + at(1.0, 1.0);
  gl_FragColor = vec4(c * uK / 16.0, 1.0);
}`;

// 🌑 how far off things are, packed next to the shade: two bytes of it
const FAR = 300; // hall units: past that there are no corners
const DEEP = /* glsl */ `
vec2 packZ(float z) { float v = clamp(z / ${FAR.toFixed(1)}, 0.0, 1.0) * 255.0; return vec2(floor(v) / 255.0, fract(v)); }
float unpackZ(vec2 p) { return (floor(p.x * 255.0 + 0.5) + p.y) / 255.0 * ${FAR.toFixed(1)}; }
`;
// 1. a spot, which way it faces, and a few looks round it in a spiral: how much is in the way of the light?
// Twice, and the darker of the two counts: once a good way round (the corners, under the tables), and on
// anything that lies flat once more close by, where it only matters that something's standing there. A
// stool's foot is as thick as your finger: it takes next to no light away, and without a bit of dark round
// it it floats. (All of that on the floor. On a table it's a hint: there's numbers to read next to those chips)
const SHADE = /* glsl */ `
uniform highp sampler2D uDepth;
uniform vec4 uLens; // the lens, across and up; and what turns a depth into a distance
uniform vec3 uReach; // how far round it looks (hall units), that in pixels at arm's length, most pixels
uniform vec4 uUp; // which way is up, as the lens sees it, and how high it is off the floor
uniform int uLooks, uNear;
${DEEP}
ivec2 size;
vec3 at(ivec2 i) {
  i = clamp(i, ivec2(0), size - 1);
  float z = uLens.w / (texelFetch(uDepth, i, 0).r * 2.0 - 1.0 + uLens.z);
  return vec3(((vec2(i) + 0.5) / vec2(size) * 2.0 - 1.0) * uLens.xy * z, -z);
}
void main() {
  size = textureSize(uDepth, 0);
  ivec2 i = ivec2(gl_FragCoord.xy) * 2;
  vec3 p = at(i);
  float z = -p.z;
  float px = min(uReach.x * uReach.y / z, uReach.z);
  // (nothing you hold up to your eyes, and nothing at the far end of the floor, where it'd only crawl)
  float on = smoothstep(2.5, 5.0, z) * (1.0 - smoothstep(110.0, 210.0, z));
  if (on <= 0.0 || px < 2.0) { gl_FragColor = vec4(1.0, packZ(z), 1.0); return; }
  // which way it faces: by the nearer neighbour each way, so an edge doesn't bend round
  vec3 r = at(i + ivec2(1, 0)) - p, l = p - at(i - ivec2(1, 0)), u = at(i + ivec2(0, 1)) - p, d = p - at(i - ivec2(0, 1));
  // (at the rim of the picture there's only the one)
  bvec2 lo = lessThan(i, ivec2(1)), hi = greaterThan(i, size - 2);
  vec3 n = normalize(cross(lo.x || (!hi.x && abs(r.z) < abs(l.z)) ? r : l, lo.y || (!hi.y && abs(u.z) < abs(d.z)) ? u : d));
  // (each spot looks in directions of its own, in a pattern the eye can't find and the smoothing can)
  float turn = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  float step_ = fract(turn * 7.0 + 0.37 * mod(gl_FragCoord.x + 2.0 * gl_FragCoord.y, 5.0));
  float sum = 0.0;
  for (int k = 0; k < uLooks; k++) {
    float a = (float(k) + 0.25 + 0.75 * step_) / float(uLooks);
    float w = float(k) * 2.3999632 + turn * 6.2831853;
    vec3 v = (at(i + ivec2(round(vec2(cos(w), sin(w)) * max(a * px, 1.5)))) - p) / uReach.x;
    float vv = dot(v, v);
    float far = max(1.0 - vv, 0.0); // (too far in front to have anything to do with it: no dark rim round people)
    sum += far * far * max(dot(v, n) / sqrt(vv + 1e-5) - 0.13 - 0.0012 * z, 0.0);
  }
  float dark = clamp(sum / float(uLooks) * 3.4, 0.0, 1.0);
  float flat_ = smoothstep(0.55, 0.85, dot(n, uUp.xyz));
  if (flat_ > 0.0) {
    float up = dot(p, uUp.xyz);
    float k = smoothstep(8.0, 20.0, z) * mix(1.0, 0.35, smoothstep(1.5, 3.5, uUp.w + up));
    float reach = mix(0.4, 4.0, k), low = mix(0.1, 0.02, k) + 0.001 * z, high = mix(0.6, 0.16, k);
    float wide = reach * uReach.y / z;
    // (a ring on the floor's an egg from where you're standing)
    vec2 along = length(uUp.xy) > 0.001 ? normalize(uUp.xy) : vec2(0.0, 1.0);
    float squash = max(0.25, abs(up) / length(p));
    float near = 0.0;
    for (int j = 0; j < uNear; j++) {
      float a = max((float(j) + step_) / float(uNear) * wide, 1.5);
      float w = float(j) * 2.3999632 + turn * 6.2831853 + 1.0;
      vec2 o = cos(w) * a * vec2(along.y, -along.x) + sin(w) * max(a * squash, 1.5) * along;
      vec3 v = (at(i + ivec2(round(o))) - p) / reach;
      float far = length(v) + 0.001;
      near += max(1.0 - far * sqrt(far), 0.0) * smoothstep(low, high, dot(v, n) / far);
    }
    dark = max(dark, flat_ * mix(0.35, 0.7, k) * (1.0 - exp(-near / float(uNear) * mix(5.0, 14.0, k))));
  }
  gl_FragColor = vec4(1.0 - on * dark, packZ(z), 1.0);
}`;
// 2. smoothed, across and then down, but never over an edge
const SMOOTH = /* glsl */ `
uniform highp sampler2D uFrom;
uniform ivec2 uWay;
${DEEP}
void main() {
  ivec2 i = ivec2(gl_FragCoord.xy), top = textureSize(uFrom, 0) - 1;
  vec4 c = texelFetch(uFrom, i, 0);
  float z = unpackZ(c.yz), sum = c.x * 0.3, all = 0.3, near = 1.0 / (0.03 * z + 0.12);
  for (int k = -3; k <= 3; k++) {
    if (k == 0) continue;
    vec3 s = texelFetch(uFrom, clamp(i + uWay * k, ivec2(0), top), 0).xyz;
    float w = (0.3 - 0.06 * abs(float(k))) * max(0.0, 1.0 - abs(unpackZ(s.yz) - z) * near);
    sum += s.x * w;
    all += w;
  }
  gl_FragColor = vec4(sum / all, c.yz, 1.0);
}`;

// 🖼️ and all of it put together
const PRINT = /* glsl */ `
uniform highp sampler2D uPic, uDepth, uShade, uGlow, uShine;
uniform vec4 uLens;
uniform float uDark, uLight;
uniform int uShow;
varying vec2 vUv;
${LIGHT}
${DEEP}
float shade(ivec2 i) {
  float z = uLens.w / (texelFetch(uDepth, i, 0).r * 2.0 - 1.0 + uLens.z);
  vec2 h = vec2(i) * 0.5;
  ivec2 a = ivec2(floor(h)), top = textureSize(uShade, 0) - 1;
  vec2 f = h - vec2(a);
  float sum = 0.0, all = 0.0;
  for (int k = 0; k < 4; k++) {
    ivec2 o = ivec2(k & 1, k >> 1);
    vec3 s = texelFetch(uShade, min(a + o, top), 0).xyz;
    float w = (o.x == 1 ? f.x : 1.0 - f.x) * (o.y == 1 ? f.y : 1.0 - f.y) + 0.02;
    w /= 0.02 + abs(unpackZ(s.yz) - min(z, ${FAR.toFixed(1)})) / (0.02 * z + 0.1);
    sum += s.x * w;
    all += w;
  }
  return sum / all;
}
void main() {
  ivec2 i = ivec2(gl_FragCoord.xy);
  vec4 pic = texelFetch(uPic, i, 0);
  vec3 c = pic.rgb;
  float dark = 1.0;
  if (uDark > 0.0) {
    // (a corner's out of the room's light, not of its own: a lamp in one stays lit, and white paper a bit
    // whiter than the rest. Pale marble's no lamp: it gets nearly all of it)
    float keep = 0.35 * smoothstep(0.8, 1.0, max(c.r, max(c.g, c.b)));
    if (uLight > 0.0) {
      vec3 own = texelFetch(uShine, i, 0).rgb;
      keep = max(keep, smoothstep(0.05, 0.3, max(own.r, max(own.g, own.b))));
    }
    dark = mix(1.0, shade(i), uDark * (1.0 - keep));
    if (dark < 0.998) c = toColor(toLight(c) * pow(vec3(dark), vec3(1.0, 1.08, 1.16))); // (warm in there, not grey)
  }
  if (uLight > 0.0) {
    vec3 glow = textureLod(uGlow, vUv, 0.0).rgb * uLight * pic.a;
    float hi = max(glow.r, max(glow.g, glow.b));
    if (hi > 0.0002) {
      // (into what's left of the room there is, so it can't burn anything out; and rolling off as film does)
      vec3 l = toLight(c);
      glow *= (1.0 - exp(-hi * 1.6)) / (hi * 1.6);
      c = toColor(l + (1.0 - l) * glow);
      c += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0;
    }
  }
  if (uShow == 1) c = vec3(dark);
  if (uShow == 2) c = toColor(textureLod(uGlow, vUv, 0.0).rgb * uLight);
  gl_FragColor = vec4(c, pic.a);
}`;

// ---------- the glass, and the sheets ----------
const NO_PLANES = [];
const LENSES = { deep: 5.5, most: 0.13 }; // 0.6 m round a spot (hall units); at most this much of the screen's height
/** A sheet to draw on. (Marked as a headset's: three.js then draws on it as if it were the screen, with the
 *  screen's own shaders, the way the boutique's mirror does. See style3d.js) */
export function sheet(w, h, { type = THREE.UnsignedByteType, filter = THREE.LinearFilter, min = filter, mips = false, deep = false } = {}) {
  const t = new THREE.WebGLRenderTarget(w, h, { type, minFilter: min, magFilter: filter, depthBuffer: deep, stencilBuffer: deep, generateMipmaps: mips, colorSpace: THREE.SRGBColorSpace });
  t.isXRRenderTarget = true;
  if (type === THREE.UnsignedByteType) t.texture.internalFormat = 'RGBA8'; // (what's written is what's kept)
  if (deep) t.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedInt248Type, undefined, undefined, undefined, undefined, undefined, undefined, THREE.DepthStencilFormat);
  return t;
}

class Picture {
  constructor(r, floor) {
    this.r = r;
    this.floor = floor; // how high the carpet is
    this.gl = r.getContext();
    this.ready = false; // its shaders are in
    this.open = false; // the casino's being drawn on the glass right now
    this.marking = false; // …and what shines is being noted down
    this.want = { on: true, bloom: true, ao: true };
    this.tune = { bloom: 0.14, spread: 0.7, ao: 0.9 };
    this.show = 0;
    this.size = new THREE.Vector2();
    this.ink = new THREE.Color();
    this.samples = this.gl.getParameter(this.gl.SAMPLES); // (as many as the canvas has: the edges come out the same)
    const u = (o) => Object.fromEntries(Object.entries(o).map(([k, value]) => [k, { value }]));
    const pass = (fragmentShader, uniforms, more = {}) =>
      new THREE.ShaderMaterial({ uniforms: u(uniforms), vertexShader: VERT, fragmentShader, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending, ...more });
    this.lens = new THREE.Vector4();
    this.m = {
      down: pass(DOWN, { uFrom: null, uPx: new THREE.Vector2(), uFirst: 0 }),
      up: pass(UP, { uFrom: null, uPx: new THREE.Vector2(), uK: 1 }, { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor }),
      shade: pass(SHADE, { uDepth: null, uLens: this.lens, uReach: new THREE.Vector3(), uUp: new THREE.Vector4(), uLooks: 16, uNear: 14 }),
      smooth: pass(SMOOTH, { uFrom: null, uWay: new THREE.Vector2() }),
      print: pass(PRINT, { uPic: null, uDepth: null, uShade: null, uGlow: null, uShine: null, uLens: this.lens, uDark: 0, uLight: 0, uShow: 0 }),
    };
    // (one a sort of light: the same shader, looking for another number on the glass)
    this.picks = Object.entries(SHINE).map(([n, k]) =>
      pass(PICK, { uPic: null, uSort: new THREE.Vector4(...k), uMore: (MORE[n] ?? 0) / MOST }, { stencilWrite: true, stencilWriteMask: 0, stencilRef: +n, stencilFunc: THREE.EqualStencilFunc })
    );
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.m.print);
    this.quad.frustumCulled = false;
    this.scene = new THREE.Scene();
    this.scene.add(this.quad);
    this.scene.matrixWorldAutoUpdate = false;
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.redirect();
    r.domElement.addEventListener('webglcontextrestored', () => ((this.at = null), this.redirect(true)));
    onQuality(() => this.settle());
  }

  /** While the casino's on the glass, "the canvas" is the glass, whoever asks. And everything solid that's
   *  drawn leaves its number there. (again: a graphics card that crashed and came back has a new state) */
  redirect(again = false) {
    const { r } = this;
    if (!again) {
      const { setRenderTarget: set, getRenderTarget: get } = r;
      this.target = (t) => set.call(r, t);
      r.setRenderTarget = (t, face, mip) => set.call(r, t ?? (this.open ? this.at.glass : null), face, mip);
      r.getRenderTarget = () => {
        const t = get.call(r);
        return this.open && t === this.at.glass ? null : t;
      };
    }
    const { state } = r;
    const { setMaterial } = state;
    const { stencil } = state.buffers;
    state.setMaterial = (m, cw) => {
      setMaterial(m, cw);
      if (!this.marking || m.isMeshDepthMaterial || m.isMeshDistanceMaterial) return;
      const n = shines(m);
      if (n < 0) return;
      stencil.setTest(true);
      stencil.setMask(0xff);
      stencil.setFunc(THREE.AlwaysStencilFunc, n, 0xff);
      stencil.setOp(THREE.KeepStencilOp, THREE.KeepStencilOp, THREE.ReplaceStencilOp);
    };
  }

  /** Is there anything for it to do? (No: the casino's drawn straight onto the canvas) */
  get wanted() {
    return quality() > 0 && this.want.on && (this.want.bloom || this.want.ao);
  }
  settle() {
    if (!quality()) this.drop();
    else if (!this.warming) this.warm();
  }
  /** Its shaders, one at a time, in the line with everybody else's. Till they're in, the frame's as it was. */
  async warm() {
    this.warming = true;
    const { r } = this;
    const blank = new THREE.Scene();
    const jobs = [];
    for (const m of [...Object.values(this.m), this.picks[0]]) {
      await toMake('picture', () => 3);
      const one = new THREE.Scene();
      one.add(new THREE.Mesh(this.quad.geometry, m));
      const { clippingPlanes, info } = r;
      const { autoReset } = info;
      try {
        info.autoReset = false;
        r.clippingPlanes = NO_PLANES; // (how many there are is part of a shader: an empty draw first, with none)
        r.render(blank, this.cam);
        jobs.push(r.compileAsync(one, this.cam));
      } finally {
        r.clippingPlanes = clippingPlanes;
        info.autoReset = autoReset;
      }
    }
    leaveLine('picture');
    await Promise.all(jobs);
    this.ready = true;
  }

  // ---------- the sheets, as big as the canvas ----------
  fit() {
    const { r, gl } = this;
    const { x: w, y: h } = r.getDrawingBufferSize(this.size);
    const q = quality();
    if (this.at && this.at.w === w && this.at.h === h && this.at.q === q) return;
    this.drop();
    // the glass itself is ours, not three.js's: its own would be copied off after every room that's drawn
    const { state } = r;
    const store = (format) => {
      const b = gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER, b);
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, this.samples, format, w, h);
      return b;
    };
    const buffers = [store(gl.RGBA8), store(gl.DEPTH24_STENCIL8)];
    gl.bindRenderbuffer(gl.RENDERBUFFER, null);
    const frame = gl.createFramebuffer();
    state.bindFramebuffer(gl.FRAMEBUFFER, frame);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, buffers[0]);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_STENCIL_ATTACHMENT, gl.RENDERBUFFER, buffers[1]);
    state.bindFramebuffer(gl.FRAMEBUFFER, null);
    const glass = sheet(w, h);
    r.setRenderTargetFramebuffer(glass, frame);

    const half = (n) => [Math.max(1, Math.ceil(w / n)), Math.max(1, Math.ceil(h / n))];
    const nearest = { filter: THREE.NearestFilter };
    const flat = sheet(w, h, { deep: true });
    const shine = sheet(w, h);
    const shade = [sheet(...half(2), nearest), sheet(...half(2), nearest)];
    // (in light, not in colours, and finer than bytes, or a wide soft glow has rings in it)
    const fine = r.extensions.has('EXT_color_buffer_float') || r.extensions.has('EXT_color_buffer_half_float');
    const glow = [];
    for (let n = q > 1 ? 2 : 4; n <= 64 && h / n > 6; n *= 2) glow.push(sheet(...half(n), { type: fine ? THREE.HalfFloatType : THREE.UnsignedByteType }));
    this.at = { w, h, q, glass, frame, buffers, flat, shine, shade, glow };
    for (const t of [flat, shine, ...shade, ...glow]) this.target(t); // (three.js makes each the first time it's asked for)
    this.target(null);
  }
  drop() {
    const { at, gl } = this;
    if (!at || this.open) return;
    this.at = null;
    for (const b of at.buffers) gl.deleteRenderbuffer(b);
    gl.deleteFramebuffer(at.frame);
    at.flat.depthTexture.dispose();
    for (const t of [at.flat, at.shine, ...at.shade, ...at.glow]) t.dispose();
  }

  // ---------- a frame ----------
  begin() {
    if (!this.ready || !this.wanted) return;
    this.fit();
    this.open = true;
    this.marking = this.want.bloom;
    this.target(this.at.glass);
  }
  /** The glass, copied flat (its samples settled): the picture, and how far off everything is with it. */
  flatten(to, bits) {
    const { gl } = this;
    const { state, properties } = this.r;
    const { w, h, frame } = this.at;
    state.disable(gl.SCISSOR_TEST);
    state.bindFramebuffer(gl.READ_FRAMEBUFFER, frame);
    state.bindFramebuffer(gl.DRAW_FRAMEBUFFER, properties.get(to).__webglFramebuffer);
    gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, bits, gl.NEAREST);
    state.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
    state.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);
  }
  pass(m, to) {
    this.quad.material = m;
    this.target(to);
    this.r.render(this.scene, this.cam);
  }
  /** Develop it, onto `to` (null: the canvas). */
  end(camera, to = null) {
    const { r, gl, m, at, want, tune } = this;
    this.open = this.marking = false;
    const { clippingPlanes, autoClear, info } = r;
    const { autoReset } = info;
    r.clippingPlanes = NO_PLANES;
    r.autoClear = false;
    info.autoReset = false; // (the casino's draw counts stand: these add to them)
    try {
      this.flatten(at.flat, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      const P = camera.projectionMatrix.elements;
      this.lens.set(1 / P[0], 1 / P[5], P[10], P[14]);
      if (want.bloom) this.glow();
      if (want.ao) {
        const [a, b] = at.shade;
        const s = m.shade.uniforms;
        s.uDepth.value = at.flat.depthTexture;
        s.uReach.value.set(LENSES.deep, (at.h / 2) * P[5], at.h * LENSES.most);
        s.uLooks.value = at.q > 1 ? 16 : 8;
        s.uNear.value = at.q > 1 ? 14 : 8;
        // (every room's floor is the hall's: they're all hung in it by your eyes)
        const V = camera.matrixWorldInverse.elements;
        s.uUp.value.set(V[4], V[5], V[6], camera.matrixWorld.elements[13] - this.floor);
        this.pass(m.shade, a);
        m.smooth.uniforms.uFrom.value = a.texture;
        m.smooth.uniforms.uWay.value.set(1, 0);
        this.pass(m.smooth, b);
        m.smooth.uniforms.uFrom.value = b.texture;
        m.smooth.uniforms.uWay.value.set(0, 1);
        this.pass(m.smooth, a);
      }
      const p = m.print.uniforms;
      p.uPic.value = at.flat.texture;
      p.uDepth.value = at.flat.depthTexture;
      p.uShade.value = at.shade[0].texture;
      p.uGlow.value = at.glow[0].texture;
      p.uShine.value = at.shine.texture;
      p.uDark.value = want.ao ? tune.ao : 0;
      p.uLight.value = want.bloom ? tune.bloom : 0;
      p.uShow.value = this.show;
      // (the canvas's own depth has only your phone in it, if anything: whoever draws over the casino starts clean)
      this.target(null);
      r.clear(false, true, true);
      this.pass(m.print, to);
    } finally {
      this.target(null);
      r.clippingPlanes = clippingPlanes;
      r.autoClear = autoClear;
      info.autoReset = autoReset;
    }
  }
  /** ✨ What shines, on its own (the glass is wiped and used again: it still knows which bits those were). */
  glow() {
    const { r, gl, m, at, tune } = this;
    const { glow } = at;
    const alpha = r.getClearAlpha();
    r.getClearColor(this.ink);
    this.target(at.glass);
    r.setClearColor(0x000000, 0);
    r.clear(true, false, false);
    r.setClearColor(this.ink, alpha);
    for (const p of this.picks) {
      p.uniforms.uPic.value = at.flat.texture;
      this.pass(p, at.glass);
    }
    this.flatten(at.shine, gl.COLOR_BUFFER_BIT);
    const d = m.down.uniforms;
    let from = at.shine;
    for (const to of glow) {
      d.uFrom.value = from.texture;
      d.uFirst.value = from === at.shine ? 1 : 0;
      // (the first step down's a big one for the cheap version: it looks as much further round itself)
      d.uPx.value.set(1 / from.width, 1 / from.height).multiplyScalar(from === at.shine && at.q < 2 ? 2 : 1);
      this.pass(m.down, to);
      from = to;
    }
    const u = m.up.uniforms;
    u.uK.value = tune.spread;
    for (let i = glow.length - 1; i > 0; i--) {
      u.uFrom.value = glow[i].texture;
      u.uPx.value.set(1 / glow[i].width, 1 / glow[i].height);
      this.pass(m.up, glow[i - 1]);
    }
  }
}

// ---------- what the casino asks of it (world.js) ----------
let P = null;
let eyes = null;
/** The casino's one renderer, and where its floor is (world.js initWorld). */
export function startPicture(r, floor) {
  if (P || !r.capabilities?.isWebGL2 || !r.setRenderTargetFramebuffer || !r.state?.buffers) return;
  P = new Picture(r, floor);
  (window.casino ??= {}).picture = {
    /** All of it, or the frame drawn straight onto the canvas as it always was. */
    on: (yes = true) => ((P.want.on = !!yes), P.state()),
    bloom: (yes = true) => ((P.want.bloom = !!yes), P.state()),
    ao: (yes = true) => ((P.want.ao = !!yes), P.state()),
    /** The film curve off, to see what it does. (Every shader's made again: the casino stands still for it) */
    aces: (yes = true) => ((r.toneMapping = yes ? THREE.ACESFilmicToneMapping : THREE.LinearToneMapping), yes ? 'film' : 'no film: everything bright burns out'),
    /** Just the corners ('ao'), just the glow ('bloom'), or the picture (nothing). */
    show: (what) => (P.show = { ao: 1, bloom: 2 }[what] ?? 0),
    tune: P.tune, // { bloom, spread, ao }: how much of each
    cost,
    state: () => P.state(),
  };
}
Picture.prototype.state = function () {
  const { want, tune, at, ready, samples } = this;
  return { ...want, ready, level: quality(), drawing: ready && this.wanted, samples, size: at && [at.w, at.h], glows: at?.glow.length ?? 0, tune: { ...tune } };
};
/** Is there a glow round things right now? (flair3d.js: the JACKPOT! hangs in front of the picture, not in it) */
export const glowing = () => quality() > 0 && (!P || (P.want.on && P.want.bloom));
/** What the drinks do to your eyes, last in the line (drunk3d.js): { awake() → is there anything to see,
 *  sheet() → what the picture's to be developed onto, look(there) → draw it (there: it's on that already;
 *  if not, it's still on the canvas) }. */
export const lookThrough = (e) => (eyes = e);
/** The casino's about to be drawn. */
export const beginPicture = () => P?.begin();
/** …and it has been: out it comes. */
export function endPicture(camera) {
  const drunk = eyes?.awake() ? eyes : null;
  const there = !!P?.open;
  if (there) timed(() => P.end(camera, drunk?.sheet() ?? null));
  drunk?.look(there);
}
/** A look round, out of sight (world.js look()), on whatever the casino's going to be drawn on: some graphics
 *  cards make a shader ready for the one and not for the other. (One pixel of it, whoever draws what) */
export function asDrawn(draw) {
  if (!P?.ready || !P.wanted || P.open) return draw();
  P.fit();
  const { glass } = P.at;
  glass.scissor.set(0, 0, 1, 1);
  glass.scissorTest = true;
  P.open = true;
  P.target(glass);
  try {
    return draw();
  } finally {
    P.open = false;
    glass.scissorTest = false;
    P.target(null);
  }
}

// ---------- (console) what it costs the graphics card ----------
let timing = null;
/** ms a frame, the middle one of `n`: all of the above, not the casino itself. null: this browser won't say. */
function cost(n = 30) {
  const ext = P.gl.getExtension('EXT_disjoint_timer_query_webgl2');
  if (!ext || !P.ready || !P.wanted) return Promise.resolve(null);
  return new Promise((done) => (timing = { ext, left: n, out: 0, ms: [], done }));
}
function timed(fn) {
  const t = timing;
  if (!t || !t.left || t.out) return fn();
  const { gl } = P;
  const q = gl.createQuery();
  t.left--;
  t.out++;
  gl.beginQuery(t.ext.TIME_ELAPSED_EXT, q);
  try {
    fn();
  } finally {
    gl.endQuery(t.ext.TIME_ELAPSED_EXT);
  }
  let tries = 0;
  const look = () => {
    if (!gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE) && ++tries < 100) return void setTimeout(look, 10);
    if (tries < 100 && !gl.getParameter(t.ext.GPU_DISJOINT_EXT)) t.ms.push(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6);
    gl.deleteQuery(q);
    t.out--;
    if (t.left) return;
    timing = null;
    t.done(t.ms.length ? +t.ms.sort((a, b) => a - b)[t.ms.length >> 1].toFixed(3) : null);
  };
  setTimeout(look, 10);
}
