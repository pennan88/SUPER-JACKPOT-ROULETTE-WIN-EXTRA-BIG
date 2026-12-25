// 🃏✨ THE LEVEL-UP SHOW. The hall goes dark and turns its lights on you, a gold medal spins up and
// comes apart in three, and out of the dark come three cards as thick as your thumb: gold edges, foil
// that moves with your eyes, and a real little thing sitting in a real hole in each of them. Over they
// go, the rarest last. You take one. The others burn. Yours turns into light and lands in your hand.
//
// It plugs into powerups.js with setShow(createShow(…)); when there's a draw at all, and what's in it,
// is decided there. When things happen and what they sound like: powersound.js. The things themselves:
// powerprops.js. In here: how it looks.
//
// It's a small scene of its own, drawn over the casino by the casino's one renderer (world.js
// overHooks). At most twenty-odd draws: a card is four (its metal, its front, its back, its thing),
// and the dark, the beams and all the confetti are one each. Everything's built, compiled and drawn
// once, in a corner one pixel big, while the curtain's still down; the faces are painted a piece at a
// time while the medal's on its way.

import * as THREE from 'three';
import { EYE_H, world, frameHooks, overHooks } from './world.js';
import { handedOver, leaveLine, myTurn, notYet } from './compile.js';
import { warm } from './props3d.js';
import { hands, near } from './hands3d.js';
import { surface } from './surface3d.js';
import { emit } from './events.js';
import { RARITIES, NUMERAL } from './powerups-math.js';
import { ACTS, DEEP, Kit, PROPS, TALL, WIDE, cardFace, cardFrame, makeProp, medalShard, openAt, plate, sweep, write } from './powerprops.js';
import { ruler } from './paper3d.js';
import { AWAY, CATCH, GRIP, HELD_AT, showAt } from './cardhold.js';
import { CRACK, FLY, TURN, Score, loudness, plan, rareness, record } from './powersound.js';

const M = EYE_H / 1.7; // the hall's units in a metre
const DIST = 1.25; // metres: where the cards hang
const { sin, cos, exp, min, max, abs, PI, random } = Math;
const TAU = PI * 2;
const clamp = (v, a = 0, b = 1) => min(b, max(a, v));
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (t) => ((t = clamp(t)), t * t * (3 - 2 * t));
const out3 = (t) => 1 - (1 - clamp(t)) ** 3;
const calm = () => document.body.classList.contains('reduce-motion');

// ---------- ✨ what they're made of ----------
// Two materials do all of it, both three's own standard one with a bit added: METAL (every vertex knows
// its colour, how rough, how much it glows) and FACE (a painting, with a hole in it you can look into).
// Both can burn.
const HEAD = /* glsl */ `
uniform float uTime, uBurn, uSize, uBlaze, uLit;
uniform vec3 uRar;
varying vec3 vP, vEye;
float grain(vec3 p) { p = fract(p * vec3(0.1031, 0.103, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float cloud(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(grain(i), grain(i + vec3(1, 0, 0)), f.x), mix(grain(i + vec3(0, 1, 0)), grain(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(grain(i + vec3(0, 0, 1)), grain(i + vec3(1, 0, 1)), f.x), mix(grain(i + vec3(0, 1, 1)), grain(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
`;
// it burns from the bottom up, along an edge that glows
const BURN = /* glsl */ `
float hot = 0.0, burnt = 0.0;
if (uBurn > 0.0) {
  vec3 bp = vP * uSize;
  float left = cloud(bp * 15.0) * 0.55 + cloud(bp * 41.0) * 0.22 + (bp.y + 0.32) * 0.5 - uBurn * 1.5 + 0.12;
  if (left < 0.0) discard;
  hot = smoothstep(0.1, 0.0, left);
  burnt = smoothstep(0.34, 0.04, left);
  diffuseColor.rgb *= 1.0 - burnt * 0.93;
}`;
const HEAT = /* glsl */ `
totalEmissiveRadiance *= 1.0 - burnt * 0.9;
totalEmissiveRadiance += vec3(4.5, 1.25, 0.18) * hot + vec3(0.7, 0.08, 0.0) * burnt * cloud(vP * uSize * 60.0 + uTime * 2.0);
totalEmissiveRadiance = mix(totalEmissiveRadiance, uRar * 1.6 + 1.1, uBlaze);`;
const EYE = /* glsl */ `
vP = position;
vEye = (inverse(modelViewMatrix) * vec4(0.0, 0.0, 0.0, 1.0)).xyz - position;`;

export const TIME = { value: 0 }; // (whoever has a card up keeps it going)
export const looks = (more = {}) => ({
  uTime: TIME,
  uBurn: { value: 0 }, // 0 … 1: gone
  uSize: { value: 1 }, // (how many metres one of its units is: the ash is the same size on everything)
  uBlaze: { value: 0 }, // 0 … 1: pure light
  uLit: { value: 0 }, // you're looking at it
  uRar: { value: new THREE.Color(1, 1, 1) },
  ...more,
});
const faceLooks = () => looks({ uFoil: { value: 0 }, uGlint: { value: -9 }, uDeep: { value: 1 }, uWin: { value: new THREE.Vector4(0, 0, 1, 1) }, uLift: { value: 0 }, uGlow: { value: 1 } });

export function metal(u) {
  const m = surface(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1, transparent: true }), 'none');
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 finish;\nvarying vec4 vFinish;\nvarying vec3 vP, vEye;').replace('#include <begin_vertex>', `#include <begin_vertex>\nvFinish = finish;${EYE}
      // (what's on a card's back, seen from the front, isn't there: powerprops.js BEHIND)
      if (finish.w > 0.994 && finish.w < 0.998 && vEye.z + position.z > 0.0) transformed = vec3(0.0);`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec4 vFinish;${HEAD}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\ndiffuseColor.a *= vFinish.w;${BURN}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = min(1.0, vFinish.x + burnt);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vFinish.y * (1.0 - burnt);')
      // (gold keeps a little light of its own, whatever's round it: it's darker than a cellar in here)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\ntotalEmissiveRadiance += vColor * (vFinish.z * (1.3 + 0.5 * uLit) + vFinish.y * (0.07 + 0.08 * uLit));${HEAT}`);
  };
  m.customProgramCacheKey = () => 'power-metal';
  return m;
}

function face(u) {
  const m = new THREE.MeshStandardMaterial({ map: BLANK, roughness: 0.4, metalness: 0, transparent: true });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float box;\nuniform float uDeep;\nvarying vec2 vBox;\nvarying vec3 vP, vEye;')
      // (a card seen from behind, or nearly edge-on, has no box sticking out of it: it folds away, openAt())
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvBox = vec2(box, box * clamp(-position.z / ${DEEP.toFixed(3)}, 0.0, 1.0));\nif (box > 0.5 && position.z < 0.0) transformed.z *= uDeep;${EYE}`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec2 vBox;\nuniform float uFoil, uGlint, uLift, uGlow;\nuniform vec4 uWin;${HEAD}`)
      .replace('#include <map_fragment>', /* glsl */ `#include <map_fragment>
        float gilt = smoothstep(0.3, 0.55, diffuseColor.r - diffuseColor.b) * (1.0 - vBox.x);
        vec3 inside = vec3(0.0);
        if (vBox.x > 0.5) {
          // the hole: velvet in the card's colour, and light turning behind whatever's standing in it
          vec2 w = (vP.xy - uWin.xy) / uWin.zw;
          float r = length(w), a = atan(w.y, w.x), wall = step(0.999, vBox.y);
          float rays = pow(0.5 + 0.5 * sin(a * 9.0 + uTime * 0.55), 2.0) * 0.6 + pow(0.5 + 0.5 * sin(a * 14.0 - uTime * 0.8), 3.0) * 0.55;
          float dust = step(0.985, grain(vec3(floor(w * 26.0), floor(uTime * 1.6)))) * (0.5 + 0.5 * sin(uTime * 7.0 + w.x * 40.0));
          vec3 back = uRar * (0.75 * exp(-r * r * 2.0) + rays * 0.5 * smoothstep(1.5, 0.15, r)) + uRar * 0.05 + dust * 0.6;
          back *= 1.0 - 0.6 * exp(-dot(w - vec2(0.05, -0.1 - uLift * 0.25), w - vec2(0.05, -0.1 - uLift * 0.25)) * mix(7.0, 4.0, uLift));
          vec3 side = uRar * (0.1 + 0.3 * vBox.y);
          inside = mix(side, back, wall) * (1.0 + 0.5 * uLit);
          diffuseColor.rgb = inside * 0.35 + vec3(0.02, 0.008, 0.014);
        }${BURN}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = min(1.0, mix(mix(0.42, 0.24, gilt), 0.8, vBox.x) + burnt);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = gilt * 0.85 * (1.0 - burnt);')
      .replace('#include <emissivemap_fragment>', /* glsl */ `#include <emissivemap_fragment>
        totalEmissiveRadiance += diffuseColor.rgb * (0.5 + 0.2 * uLit) + inside * uGlow;
        if (vBox.x < 0.5) {
          // foil: every colour there is, depending where you stand
          vec3 v = normalize(vEye);
          float phase = dot(v.xy, vec2(2.6, 1.9)) + vP.x * 3.2 - vP.y * 2.3;
          vec3 rainbow = 0.5 + 0.5 * cos(6.2832 * (phase + vec3(0.0, 0.33, 0.67)));
          vec2 q = vP.xy * 38.0;
          vec2 d = abs(fract(vec2(q.x + q.y, q.x - q.y)) - 0.5);
          float cut = 0.55 + 0.9 * smoothstep(0.3, 0.5, max(d.x, d.y)) + 0.5 * step(0.93, grain(vec3(floor(vP.xy * 260.0), floor(phase * 9.0))));
          float ink = 1.0 - smoothstep(0.12, 0.45, max(diffuseColor.r, diffuseColor.g));
          totalEmissiveRadiance += rainbow * uFoil * cut * mix(0.12, 1.0, ink) * (0.45 + 0.55 * uLit);
          float glint = vP.x * 0.7 + vP.y - uGlint;
          totalEmissiveRadiance += vec3(1.0, 0.94, 0.8) * exp(-glint * glint * 420.0) * 0.55;
        }${HEAT}`);
  };
  m.customProgramCacheKey = () => 'power-face';
  return m;
}
const BLANK = new THREE.DataTexture(new Uint8Array([40, 16, 26, 255]), 1, 1);
BLANK.colorSpace = THREE.SRGBColorSpace;
BLANK.needsUpdate = true;

/** Plain arrays (powerprops.js) → a geometry. */
export function geometry({ position, normal, color, finish, uv, box, index }) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  if (color) g.setAttribute('color', new THREE.BufferAttribute(color, 3));
  if (finish) g.setAttribute('finish', new THREE.BufferAttribute(finish, 4, true));
  if (uv) g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  if (box) g.setAttribute('box', new THREE.BufferAttribute(box, 1));
  g.setIndex(new THREE.BufferAttribute(index, 1));
  return g;
}
// (light on top of what's there, and as much of what's there taken away as you like)
const OVER = { transparent: true, depthWrite: false, toneMapped: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation };

// ---------- 🌑 the dark, and the light in it ----------
// All the way round you: turn your head and it's dark there too. The hall's still in it, faintly.
function makeDark() {
  const u = { uTime: TIME, uDark: { value: 0 }, uRays: { value: 0 }, uFlash: { value: 0 }, uTint: { value: new THREE.Color(1, 0.8, 0.45) }, uAhead: { value: new THREE.Vector3(0, 0, -1) }, uRight: { value: new THREE.Vector3(1, 0, 0) }, uUp: { value: new THREE.Vector3(0, 1, 0) } };
  const m = new THREE.ShaderMaterial({
    ...OVER, uniforms: u, side: THREE.BackSide, depthTest: false,
    vertexShader: 'varying vec3 vD;\nvoid main() { vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */ `
      uniform float uTime, uDark, uRays, uFlash;
      uniform vec3 uTint, uAhead, uRight, uUp;
      varying vec3 vD;
      void main() {
        vec3 d = normalize(vD);
        float r = acos(clamp(dot(d, uAhead), -1.0, 1.0)), a = atan(dot(d, uUp), dot(d, uRight));
        float rays = pow(0.5 + 0.5 * sin(a * 9.0 + uTime * 0.21), 3.0) * 0.6 + pow(0.5 + 0.5 * sin(a * 13.0 - uTime * 0.33 + 1.0), 4.0) * 0.5;
        rays *= smoothstep(1.25, 0.2, r) * smoothstep(0.02, 0.3, r);
        vec3 light = uTint * (rays * 0.3 + 0.26 * exp(-r * r * 3.2)) * uRays + vec3(1.0, 0.95, 0.86) * uFlash;
        float n = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
        gl_FragColor = vec4(light + (n - 0.5) / 160.0 * uRays, clamp(uDark * mix(0.84, 1.0, smoothstep(0.25, 1.3, r)) + uFlash * 0.7, 0.0, 1.0));
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(3 * M, 32, 20), m);
  mesh.renderOrder = -10;
  return { mesh, u };
}

const BEAMS = 7; // four lamps in the ceiling, and a pillar behind each card
function makeBeams() {
  const g = new THREE.CylinderGeometry(1, 1, 1, 26, 6, true).translate(0, 0.5, 0);
  const tint = new THREE.InstancedBufferAttribute(new Float32Array(BEAMS * 4), 4);
  const top = new THREE.InstancedBufferAttribute(new Float32Array(BEAMS), 1);
  tint.setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('tint', tint);
  g.setAttribute('top', top);
  const m = new THREE.ShaderMaterial({
    ...OVER, blendDst: THREE.OneFactor, uniforms: { uTime: TIME }, side: THREE.DoubleSide, forceSinglePass: true,
    vertexShader: /* glsl */ `
      attribute vec4 tint;
      attribute float top;
      varying vec4 vTint;
      varying vec3 vN, vV, vL;
      varying float vTop;
      void main() {
        vec3 p = position;
        p.xz *= mix(1.0, top, p.y);
        vec4 v = modelViewMatrix * instanceMatrix * vec4(p, 1.0);
        vTint = tint;
        vTop = top;
        vL = vec3(p.x, position.y, p.z);
        vN = normalMatrix * mat3(instanceMatrix) * vec3(normal.x, 0.0, normal.z);
        vV = -v.xyz;
        gl_Position = projectionMatrix * v;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec4 vTint;
      varying vec3 vN, vV, vL;
      varying float vTop;
      void main() {
        float soft = pow(abs(dot(normalize(vN), normalize(vV))), 2.2);
        float y = vL.y;
        // (a lamp's is brightest at the lamp; a pillar's comes up out of the floor)
        float fall = vTop < 0.5 ? smoothstep(0.0, 0.35, y) * (0.35 + 0.65 * y * y) : pow(1.0 - y, 1.4) * smoothstep(0.0, 0.06, y);
        float smoke = 0.75 + 0.25 * sin(y * 13.0 - uTime * 1.7 + vL.x * 5.0) * sin(vL.z * 6.0 + uTime * 0.6);
        gl_FragColor = vec4(vTint.rgb * vTint.a * soft * fall * smoke, 0.0);
      }`,
  });
  const mesh = new THREE.InstancedMesh(g, m, BEAMS);
  mesh.frustumCulled = false;
  mesh.renderOrder = -5;
  return { mesh, tint, top };
}

// ---------- 🎊 confetti, sparks and embers: one draw, however many ----------
// Each knows where it started, how fast and when, and works out the rest by itself on the GPU: a
// thousand of them cost us nothing once they're off.
const BITS = 1100;
const CONFETTI = 0, SPARK = 1, EMBER = 2;
function makeBits() {
  const cube = new THREE.BoxGeometry(1, 1, 1);
  const g = new THREE.InstancedBufferGeometry();
  g.index = cube.index;
  g.setAttribute('position', cube.attributes.position);
  g.setAttribute('normal', cube.attributes.normal);
  g.instanceCount = BITS;
  const attr = (name) => {
    const a = new THREE.InstancedBufferAttribute(new Float32Array(BITS * 4), 4);
    a.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute(name, a);
    return a;
  };
  const from = attr('from'), vel = attr('vel'), look = attr('look'), kind = attr('kind');
  for (let i = 0; i < BITS; i++) from.array[i * 4 + 3] = -99;
  const u = { uNow: { value: 0 } };
  const m = new THREE.ShaderMaterial({
    ...OVER, uniforms: u,
    vertexShader: /* glsl */ `
      attribute vec4 from, vel, look, kind; // where, born · how fast, lives · colour, size · what, two numbers of its own, air
      uniform float uNow;
      varying vec4 vC;
      mat3 turn(vec3 a, float t) {
        float s = sin(t), c = cos(t), k = 1.0 - c;
        return mat3(a.x * a.x * k + c, a.x * a.y * k + a.z * s, a.x * a.z * k - a.y * s, a.x * a.y * k - a.z * s, a.y * a.y * k + c, a.y * a.z * k + a.x * s, a.x * a.z * k + a.y * s, a.y * a.z * k - a.x * s, a.z * a.z * k + c);
      }
      void main() {
        float t = uNow - from.w, k = t / vel.w;
        if (t < 0.0 || k >= 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vC = vec4(0.0); return; }
        float air = kind.w, slow = exp(-air * t), gone = (1.0 - slow) / air;
        vec3 p = from.xyz + vel.xyz * gone, now = vel.xyz * slow, q = position;
        float s = look.w;
        if (kind.x < 0.5) {
          // paper: it flutters down
          p.y -= 0.5 * (t - gone);
          p.x += 0.05 * sin(t * 2.6 + kind.y * 6.28) * min(t, 1.0);
          p.z += 0.04 * cos(t * 2.1 + kind.z * 6.28) * min(t, 1.0);
          mat3 r = turn(normalize(vec3(kind.y - 0.5, 0.35, kind.z - 0.5)), t * (3.0 + kind.y * 7.0) + kind.z * 6.28);
          q = r * (q * vec3(1.0, 0.62, 0.05)) * s * smoothstep(0.0, 0.06, k);
          vec3 n = normalize(normalMatrix * (r * normal));
          vC = vec4(look.rgb * (0.4 + 0.6 * abs(n.z)) + pow(abs(n.z), 18.0) * 0.5, 1.0) * smoothstep(1.0, 0.82, k);
        } else if (kind.x < 1.5) {
          // a spark: long while it's fast
          p.y -= 0.55 * t * t;
          now.y -= 1.1 * t;
          float v = length(now);
          vec3 x = now / max(v, 1e-4), z = normalize(cross(x, abs(x.y) > 0.9 ? vec3(1, 0, 0) : vec3(0, 1, 0)));
          q = mat3(x, cross(z, x), z) * (q * vec3(1.0 + v * 3.5, 0.55, 0.55)) * s * (1.0 - k * 0.7);
          vC = vec4(mix(look.rgb, vec3(1.0, 0.95, 0.85), 0.55 * (1.0 - k)) * (1.0 - k) * 1.5, 0.0);
        } else {
          // an ember: up, and not in any hurry
          p.y += 0.3 * t;
          p.x += 0.07 * sin(t * 3.1 + kind.y * 6.28) * t;
          p.z += 0.05 * cos(t * 2.7 + kind.z * 6.28) * t;
          q = q * s * (1.0 - k * 0.55);
          vC = vec4(mix(look.rgb, vec3(0.7, 0.05, 0.0), k) * (0.7 + 0.5 * sin(t * 23.0 + kind.y * 40.0)) * (1.0 - k * k), 0.0);
        }
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p + q, 1.0);
      }`,
    fragmentShader: 'varying vec4 vC;\nvoid main() { gl_FragColor = vC; }',
  });
  const mesh = new THREE.Mesh(g, m);
  mesh.frustumCulled = false;
  mesh.renderOrder = 20;
  let next = 0, last = -99;
  const c = new THREE.Color();
  return {
    mesh,
    u,
    /** Anything still in the air? */
    get alive() {
      return u.uNow.value < last;
    },
    clear() {
      for (let i = 0; i < BITS; i++) from.array[i * 4 + 3] = -99;
      from.needsUpdate = true;
      last = -99;
    },
    /** n of them. at: [x, y, z] or (k) => …; go: (k) => [vx, vy, vz]; life: seconds, more or less; size: metres. */
    burst(n, what, { at, go, colors, life = 1, size = 0.008, air = what === CONFETTI ? 2.2 : what === SPARK ? 3 : 1.6, late = 0 }) {
      const now = u.uNow.value;
      for (let k = 0; k < n; k++) {
        const i = (next = (next + 1) % BITS) * 4, p = typeof at === 'function' ? at(k) : at, v = go(k), l = life * (0.6 + random() * 0.7), wait = random() * late;
        c.set(colors[k % colors.length]);
        from.array.set([p[0], p[1], p[2], now + wait], i);
        vel.array.set([v[0], v[1], v[2], l], i);
        look.array.set([c.r, c.g, c.b, size * (0.6 + random() * 0.8)], i);
        kind.array.set([what, random(), random(), air], i);
        last = max(last, now + wait + l);
      }
      for (const a of [from, vel, look, kind]) a.needsUpdate = true;
    },
  };
}
const ball = (v, up = 0) => () => {
  const a = random() * TAU, y = random() * 2 - 1, r = Math.sqrt(1 - y * y), s = v * (0.35 + random() * 0.65);
  return [s * r * cos(a), s * y + up, s * r * sin(a)];
};

// ---------- 🖌️ painting the faces ----------
// (by the CPU, like powerups.js does: a GPU canvas compiles shaders of its own on the frame you draw)
function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d', { willReadFrequently: true })];
}
const PX = { tall: 1800, wide: 1600 }; // pixels in a metre of card
const NAME = 'Cinzel, Georgia, serif', WORDS = 'Inter, system-ui, sans-serif';
/** One line, in the middle of x, as big as fits. gold: stamped into the card (it's metal: see FACE). */
function line(x, s, cx, cy, size, weight, font, color, room, gold = false) {
  // (measured once: how wide it is at any other size is a sum)
  const at = (n) => `${weight} ${n}px ${font}`, big = size;
  x.font = at(size);
  const wide = x.measureText(s).width;
  while ((wide * size) / big > room && size > 18) size -= 2;
  x.font = at(size);
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  if (gold) {
    x.fillStyle = 'rgba(0, 0, 0, 0.75)';
    x.fillText(s, cx, cy + 3);
    const g = x.createLinearGradient(0, cy - size * 0.45, 0, cy + size * 0.45);
    g.addColorStop(0, '#fff0a8');
    g.addColorStop(0.45, '#ffcf52');
    g.addColorStop(1, '#ffb01e');
    x.fillStyle = g;
  } else x.fillStyle = color;
  x.fillText(s, cx, cy);
}
/** Words on as few lines as they need, as big as they can be. */
function words(x, s, cx, cy, room, tallest, sizes, color) {
  const at = (n) => `600 ${n}px ${WORDS}`, lay = ruler(x, s, at, sizes[0]);
  let lines, size;
  for (size of sizes) if ((lines = lay(size, room).lines).length * size * 1.22 <= tallest) break;
  x.font = at(size);
  x.fillStyle = color;
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  lines.forEach((l, i) => x.fillText(l, cx, cy + (i - (lines.length - 1) / 2) * size * 1.22));
}
/** The lacquer under the words: dark, with a pattern you only see when the light's on it. */
function lacquer(x, w, h, tint) {
  const g = x.createLinearGradient(0, 0, w * 0.4, h);
  g.addColorStop(0, '#33131f');
  g.addColorStop(0.55, '#1c0a12');
  g.addColorStop(1, '#10060b');
  x.fillStyle = g;
  x.fillRect(0, 0, w, h);
  x.strokeStyle = tint;
  x.globalAlpha = 0.09;
  x.lineWidth = 2;
  x.beginPath();
  for (let i = -h; i < w; i += 46) x.moveTo(i, 0), x.lineTo(i + h, h), x.moveTo(i + h, 0), x.lineTo(i, h);
  x.stroke();
  x.globalAlpha = 1;
}
export function paintFace(c, tall) {
  const shape = tall ? TALL : WIDE, k = tall ? PX.tall : PX.wide;
  const w = Math.round(shape.w * k), h = Math.round(shape.h * k);
  const [cv, x] = canvas(w, h), { card } = c, { color, name } = RARITIES[card.rarity];
  lacquer(x, w, h, color);
  const cx = w / 2 + shape.mid * k, Y = (y) => h / 2 - y * k;
  line(x, card.name, cx, Y(shape.name[0]), tall ? 68 : 62, 900, NAME, '', shape.name[2] * k, true);
  line(x, `${name} · ${card.area}`.toUpperCase(), cx, Y(shape.area[0]), tall ? 31 : 29, 800, WORDS, color, shape.area[2] * k);
  words(x, c.text, cx, Y(shape.text[0]), shape.text[2] * k, shape.text[1] * k, tall ? [48, 45, 42, 39, 36, 33] : [46, 43, 40, 37, 34, 31], '#fff6ea');
  const foot = c.resting ? "Today's card money is all paid out" : card.ranks > 1 ? (c.mine ? `Rank ${NUMERAL[c.rank]} of ${NUMERAL[card.ranks]}` : c.had ? `Rank ${NUMERAL[c.had]}  →  ${NUMERAL[c.rank]}` : `Rank I of ${NUMERAL[card.ranks]}`) : 'One of a kind';
  line(x, foot, cx, Y(shape.foot[0]), tall ? 32 : 30, 800, WORDS, c.resting ? '#ffa99a' : '#e9d3a6', shape.foot[2] * k);
  return cv;
}
/** The back: the casino's crimson check. (The star on it is real: powerprops.js.) */
function paintBack() {
  const [cv, x] = canvas(420, 630), q = 35;
  for (let i = 0; i < 12; i++) for (let j = 0; j < 18; j++) (x.fillStyle = (i + j) % 2 ? '#8c1436' : '#5e0b24'), x.fillRect(i * q, j * q, q, q);
  x.strokeStyle = '#ffcf52';
  x.lineWidth = 5;
  x.strokeRect(34, 34, 352, 562);
  x.lineWidth = 2;
  x.strokeRect(44, 44, 332, 542);
  return cv;
}
// ---------- 🪟 the hole, and what's stood in it ----------
const card4 = new THREE.Matrix4(), eye3 = new THREE.Vector3();
/** How far open the hole in card g can be, seen from the middle of whatever it's in (0 … 1: openAt()). */
function openFrom(g, shape) {
  g.updateMatrix();
  eye3.set(0, 0, 0).applyMatrix4(card4.copy(g.matrix).invert());
  return openAt(shape, eye3.x, eye3.y, eye3.z);
}
/** Half as big as it is, each way (powerprops.js puts its middle at 0). */
const halfOf = (g) => (g.computeBoundingBox(), g.boundingBox.max.clone());
/** A card's thing in its hole: it comes up as the hole opens, and never goes out through the back of it. */
function stood(o, half, open, x, y, z, size) {
  const up = smooth(open / 0.9), e = card4.makeRotationFromEuler(o.rotation).elements;
  o.visible = up > 0.01;
  if (!o.visible) return;
  size *= up;
  const deep = size * (abs(e[2]) * half.x + abs(e[6]) * half.y + abs(e[10]) * half.z);
  o.position.set(x, y, max(z * open, 0.004 - DEEP * open + deep));
  o.scale.setScalar(size);
}

// ---------- 🖼️ one card on its own (the one you take down off the wall: cardwall3d.js) ----------
/** A card to hold up and look at: { g, dress(card, face, frame, thing) }, four draws, metres. */
export function singleCard() {
  const u = faceLooks(), ub = { ...faceLooks(), uFoil: { value: 0.1 } }, um = { ...looks(), uLit: u.uLit, uRar: u.uRar }, ut = { ...looks(), uLit: u.uLit, uRar: u.uRar, uSize: { value: REST } };
  ub.uRar.value.set('#ffcf6a');
  u.uWin.value.set(TALL.win[0], TALL.win[1], TALL.win[2] / 2, TALL.win[3] / 2);
  const back = new THREE.CanvasTexture(paintBack());
  back.colorSpace = THREE.SRGBColorSpace;
  back.anisotropy = 8;
  const g = new THREE.Group(), none = new THREE.BufferGeometry();
  const front = new THREE.Mesh(geometry(cardFace(TALL, true)), face(u)), rear = new THREE.Mesh(geometry(cardFace(TALL, false)), face(ub)), frame = new THREE.Mesh(none, metal(um)), thing = new THREE.Mesh(none, metal(ut));
  rear.material.map = back;
  [front, rear, frame, thing].forEach((m, i) => ((m.renderOrder = i), (m.frustumCulled = false), g.add(m)));
  let prop = null, half = null;
  return {
    g,
    dress(card, picture, metalwork, model) {
      half = halfOf(model);
      front.material.map = picture;
      frame.geometry = metalwork;
      thing.geometry = model;
      prop = PROPS[card.prop];
      u.uRar.value.set(RARITIES[card.rarity].color);
      u.uFoil.value = { bronze: 0.02, silver: 0.1, gold: 0.17, jackpot: 0.34 }[card.rarity];
    },
    /** t: seconds it's been up; look: 0 … 1, how much you're looking at it. */
    pose(t, look) {
      u.uLit.value = u.uLift.value = look;
      u.uGlint.value = -0.9 + ((t * 0.45) % 1) * 2.4;
      const o = { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, s: 1 };
      ACTS[prop?.act]?.(o, t, look);
      const [tx, ty, tz] = prop?.turn ?? [0, 0, 0], open = (u.uDeep.value = openFrom(g, TALL));
      thing.rotation.set(tx + o.rx, ty + o.ry, tz + o.rz);
      stood(thing, half, open, TALL.win[0] + o.x * REST, TALL.win[1] + o.y * REST, -0.03 + look * 0.05 + o.z * REST, REST * o.s * (1 + 0.12 * look));
    },
  };
}

function paintPlaque(s) {
  const [cv, x] = canvas(1100, 84);
  x.fillStyle = '#1c0a12';
  x.fillRect(0, 0, 1100, 84);
  line(x, s, 550, 44, 44, 800, WORDS, '#fff3df', 1040);
  return cv;
}

// ---------- 🏅 LEVEL 12, on a plaque of its own ----------
const SIGN = { w: 0.78, h: 0.062 }; // (the plaque, metres)
function signMetal(level) {
  const k = new Kit();
  write(k, `LEVEL ${min(9999, max(1, Math.floor(level) || 1))}`, { h: 0.088, at: [0, 0.092, 0.012], thick: 0.19, deep: 1.5 });
  k.add(sweep(plate(SIGN.w, SIGN.h, 0.02, 6), [[0.008, -0.008], [0.001, -0.007], [0, 0], [0.002, 0.007], [0.006, 0.009], [0.0095, 0.004]]), ['#ffbe45', 0.22, 1]);
  return k.weld();
}
function signFace() {
  const a = SIGN.w / 2 - 0.008, b = SIGN.h / 2 - 0.007;
  return { position: new Float32Array([-a, -b, 0.002, a, -b, 0.002, a, b, 0.002, -a, b, 0.002]), normal: new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]), uv: new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), box: new Float32Array(4), index: new Uint16Array([0, 1, 2, 0, 2, 3]) };
}

// ---------- 🖐️ in your hand ----------
// Your right hand, palm up and open to catch it; then it's held up in front of you, like you'd look at
// any card you've won. Where it all goes: cardhold.js. (A grip's -z is the way your fingers point, +y
// past the thumb, and your palm's -x: so the card's right is +y, its top -z, and it looks out of your palm)
const HELD = new THREE.Euler().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, -1), new THREE.Vector3(-1, 0, 0)));
const OPENS = 0.45; // s your hand needs to come up and open (a finger still curled would be through the picture)
const REST = 0.158; // metres: how big the thing on a card is

/**
 * @param sound  main.js's (ctx, muted, bus(), noiseBuf())
 * @param music  the band (key(), duck())
 * @param fp     your eyes (fp.dom: what you look through)
 */
export function createShow({ sound, music, fp }) {
  let L = null; // the scene, once it's built
  let up = false; // …and everything in it's been drawn once
  let broken = false; // …or something went wrong, and powerups.js had better use its plain one
  let set = null; // the hand that's painted: { key, tall, done, tex: [], geo: [] }
  let pace = 0.016; // s a frame really takes here, lately…
  let last = 0; // …and when the last one was
  let jobs = 0; // (things still being made belong to the newest set only)
  let T = null; // what's on: see open()
  let gone = null; // …and the last one, on its way out
  let A = null; // your card, in your hand: { t, prop, done }
  let score = null;
  let dark = 0; // how dark the hall is just now
  let flash = 0, shake = 0;
  let held = null; // { stop, choice }: somebody's taking pictures (freeze())
  let was = null; // the exposure and the camera we borrowed for a frame
  const nudge = new THREE.Vector3(), ray = new THREE.Vector3(), v = new THREE.Vector3(), v2 = new THREE.Vector3(), q = new THREE.Quaternion(), eul = new THREE.Euler(0, 0, 0, 'YXZ'), m4 = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1), box4 = new THREE.Vector4();
  const isTall = () => world().camera.aspect > 0.85;
  const keyOf = (h) => `${h.level}|${h.keep}|${h.cards.map((c) => (c.card ?? c).id)}|${isTall()}`;

  // ---------- 🔨 behind the curtain ----------
  function build(step) {
    if (step === 0) {
      document.fonts?.load?.(`900 64px ${NAME}`).catch(() => {});
      const w = world(), scene = new THREE.Scene();
      scene.environment = w.scene.environment; // (the hall's own: a new one is a whole new light to bake)
      scene.add(new THREE.HemisphereLight(0xfff0e4, 0x3a2030, 0.7));
      const root = new THREE.Group();
      root.rotation.order = 'YXZ';
      root.scale.setScalar(M);
      scene.add(root);
      const key = new THREE.DirectionalLight(0xffeed2, 2.1);
      key.position.set(0.5, 0.9, 0.8);
      key.target.position.set(0, 0, -DIST);
      const lamp = new THREE.PointLight(0xffffff, 0, 0, 1.6); // (whatever colour the last card was)
      lamp.position.set(0, 0.1, -DIST + 0.5);
      root.add(key, key.target, lamp);
      L = { w, scene, root, key, lamp };
      return;
    }
    if (step === 1) {
      const add = (mesh, order) => ((mesh.renderOrder = order), (mesh.frustumCulled = false), (mesh.visible = false), mesh);
      L.dark = makeDark();
      L.beams = makeBeams();
      L.bits = makeBits();
      L.scene.add(add(L.dark.mesh, -10));
      L.root.add(add(L.beams.mesh, -5), add(L.bits.mesh, 20));
      L.back = texture(paintBack());
      L.faces = { tall: [geometry(cardFace(TALL, true)), geometry(cardFace(TALL, false))], wide: [geometry(cardFace(WIDE, true)), geometry(cardFace(WIDE, false))] };
      L.add = add;
      return;
    }
    if (step === 2) return void (L.stock = { thing: geometry(makeProp('clover')) });
    if (step === 3) return void (L.stock.frame = geometry(cardFrame(TALL, 'bronze', 1)));
    if (step === 4) {
      const card = (wrap = (o) => o) => {
        const u = faceLooks(), ub = { ...faceLooks(), uBurn: u.uBurn, uBlaze: u.uBlaze, uFoil: { value: 0.1 } }, um = { ...looks(), uBurn: u.uBurn, uBlaze: u.uBlaze, uLit: u.uLit, uRar: u.uRar }, ut = { ...looks(), uBurn: u.uBurn, uBlaze: u.uBlaze, uLit: u.uLit, uRar: u.uRar, uSize: { value: REST } };
        ub.uRar.value.set('#ffcf6a');
        const g = new THREE.Group();
        const front = L.add(new THREE.Mesh(L.faces.tall[0], face(u)), 2), rear = L.add(new THREE.Mesh(L.faces.tall[1], face(ub)), 2);
        const frame = L.add(new THREE.Mesh(L.stock.frame, metal(um)), 3), thing = L.add(new THREE.Mesh(L.stock.thing, metal(ut)), 4);
        rear.material.map = L.back;
        g.add(front, rear, frame, thing);
        wrap(g);
        return { g, front, rear, frame, thing, u, parts: [front, rear, frame, thing] };
      };
      L.cards = [0, 1, 2].map(() => card());
      for (const c of L.cards) L.root.add(c.g);
      // …and the one in your hand: the same, but it lives in the hall, in the hall's light
      L.hand = card((g) => near(g));
      for (const o of L.hand.parts) (o.visible = true), (o.renderOrder = o.renderOrder + 1);
      L.gold = looks();
      const gold = metal(L.gold);
      const shard = geometry(medalShard());
      L.medal = [0, 1, 2].map(() => L.add(new THREE.Mesh(shard, gold), 5));
      L.sign = new THREE.Group();
      L.signFace = faceLooks();
      L.letters = L.add(new THREE.Mesh(shard, gold), 6);
      L.plaque = L.add(new THREE.Mesh(geometry(signFace()), face(L.signFace)), 6);
      L.sign.add(L.letters, L.plaque);
      L.root.add(L.sign, ...L.medal);
    }
  }
  function texture(c) {
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  }
  const frames = new Map(); // (a card's metal is the same every time: made once, and kept)
  function frameOf(shape, rarity, n) {
    const key = `${shape === TALL}|${rarity}|${n}`;
    if (!frames.has(key)) frames.set(key, geometry(cardFrame(shape, rarity, n)));
    return frames.get(key);
  }
  /** Do these in order, one a frame, in whatever's left of it: and if there's never anything left (a busy
   *  machine), after wait ms all the same. (Not props3d.js later(): that's everybody's line, and in it a
   *  hand of cards could be three quarters of a minute.) */
  const soon = (fn, wait) => (window.requestIdleCallback ? requestIdleCallback(fn, { timeout: wait }) : setTimeout(fn, 16));
  const inTurn = (fns, wait, room = () => 0) => new Promise((res, no) => {
    // (room(): ms. Small ones go together, till that's used up)
    const next = (i) => i >= fns.length ? res() : soon(() => {
      const from = performance.now();
      try {
        do fns[i++]();
        while (i < fns.length && performance.now() - from < room());
      } catch (e) {
        return no(e);
      }
      next(i);
    }, typeof wait === 'function' ? wait() : wait);
    next(0);
  });

  let asked = null;
  /** Everything there is to get ready, once. Resolves when the show could go on. */
  function warmUp() {
    return (asked ??= inTurn([0, 1, 2, 3, 4].map((s) => () => build(s)), 300)
      .then(async () => {
        frameHooks.push(frame);
        overHooks.push(over);
        const all = [...L.root.children, L.dark.mesh];
        await warm(L.scene, { target: L.scene, first: true });
        await warm(L.hand.g, { first: true });
        await rehearse(all);
        up = true;
        // (and the metalwork, all of it there is, whenever there's nothing at all going on)
        const shape = isTall() ? TALL : WIDE;
        inTurn(Object.keys(RARITIES).flatMap((r) => [1, 2, 3].map((n) => () => frameOf(shape, r, n))), 20000).catch(() => {});
      })
      .catch((e) => ((broken = true), console.warn('🃏 the level-up show:', e))));
  }

  // A thing's first draw costs (its corners to the GPU, its picture, a look at its shader): so it's
  // drawn before you ever see it, one a frame, in the corner of the screen, one pixel big, just before
  // the casino's drawn over it. In turn with whatever else is getting ready (compile.js): this hand's
  // happening to you, so it only lets the phone in your hand past. And nothing whose shader isn't in.
  const queue = [];
  let heard = null;
  function rehearse(objects) {
    for (const o of objects) o.traverse((m) => m.isMesh && queue.push(m));
    return new Promise((res) => {
      const was = heard;
      heard = () => (was?.(), res());
    });
  }
  function stage() {
    const r = L.w.renderer;
    if (!myTurn(queue, set && !set.done ? 3 : 2)) return;
    const next = queue.findIndex((m) => !notYet(r, m.material));
    if (next < 0) return;
    const [o] = queue.splice(next, 1);
    const shown = [];
    L.scene.traverse((m) => (shown.push([m, m.visible]), (m.visible = m === o || !m.isMesh)));
    const cut = r.getScissorTest(), reset = r.info.autoReset, e = r.toneMappingExposure;
    r.getScissor(box4);
    r.setScissorTest(true);
    r.setScissor(0, 0, 1, 1);
    r.info.autoReset = false;
    r.toneMappingExposure = 1;
    try {
      r.render(L.scene, L.w.camera);
    } finally {
      r.setScissor(box4);
      r.setScissorTest(cut);
      r.info.autoReset = reset;
      r.toneMappingExposure = e;
      for (const [m, on] of shown) m.visible = on;
    }
    handedOver(r);
    if (!queue.length) {
      leaveLine(queue);
      const fn = heard;
      heard = null;
      fn?.();
    }
  }

  // ---------- 🎨 this hand ----------
  function dropSet() {
    if (!set) return;
    for (const t of set.tex) t?.dispose();
    for (const g of set.geo) g?.dispose();
    set = null;
  }
  let waiting = false; // (you, for this hand)
  /** Paint and build it, a piece an idle moment (now: you've nothing else on, so not a moment longer than
   *  it takes). Safe to ask again and again. */
  function prepare(h, now = true) {
    waiting = now;
    if (!up) return void warmUp();
    const key = keyOf(h);
    if (set?.key === key || T || gone || A) return;
    dropSet();
    const tall = isTall(), run = ++jobs, mine = (set = { key, tall, tex: [], geo: [], done: false });
    const { renderer } = L.w, [front, rear] = L.faces[tall ? 'tall' : 'wide'];
    const send = (cv) => {
      const t = texture(cv);
      mine.tex.push(t);
      renderer.initTexture(t);
      return t;
    };
    const keep = (g) => (mine.geo.push(g), g);
    const todo = [];
    L.cards.forEach((c, i) => {
      const x = h.cards[i];
      if (!x) return;
      const shape = tall ? TALL : WIDE;
      let cv;
      todo.push(
        () => (cv = paintFace(x, tall)),
        () => {
          c.map = c.front.material.map = send(cv);
          c.front.geometry = front;
          c.rear.geometry = rear;
          c.u.uWin.value.set(shape.win[0], shape.win[1], shape.win[2] / 2, shape.win[3] / 2);
          c.u.uRar.value.set(RARITIES[x.card.rarity].color);
          c.u.uFoil.value = { bronze: 0.02, silver: 0.1, gold: 0.17, jackpot: 0.34 }[x.card.rarity];
        },
        () => (c.frame.geometry = frameOf(shape, x.card.rarity, i + 1)),
        () => {
          c.thing.geometry = keep(geometry(makeProp(x.card.prop)));
          c.half = halfOf(c.thing.geometry);
          rehearse([c.front, c.frame, c.thing]); // (while the next one's being painted)
        }
      );
    });
    todo.push(
      () => (L.letters.geometry = keep(geometry(signMetal(h.level)))),
      () => {
        const n = h.cards.length;
        L.plaque.material.map = send(paintPlaque(h.keep > 1 ? 'Card Shark: keep two of them.' : n > 1 ? `Choose one. The other${n > 2 ? ' two are' : ' is'} gone.` : 'The last one there is.'));
      },
      () => tuneUp()
    );
    inTurn(todo.map((fn) => () => run === jobs && fn()), () => (waiting ? 16 : 60), () => (waiting ? 3 : 0))
      .then(() => run === jobs && rehearse([L.sign]))
      .then(() => run === jobs && (mine.done = true))
      .catch((e) => ((broken = true), console.warn('🃏 this hand:', e)));
  }

  // ---------- 🔊 ----------
  function tuneUp() {
    if (!score && sound.ctx) score = new Score({ ctx: sound.ctx, out: sound.bus(), noise: sound.noiseBuf() });
    if (score && !score.verb) soon(() => score.verb || score.room(), 300);
  }
  const play = (what, ...args) => {
    if (!score || sound.muted || sound.ctx.state !== 'running') return;
    score[what](0, ...args);
  };
  const duck = (to, secs) => music?.duck?.(to, secs);

  // ---------- 🎬 up it goes ----------
  function open(h) {
    const cam = world().camera;
    const quiet = calm(), on = h.cards.map((c) => !h.kept.includes(c.card.id)); // (🦈 the first of your two's in your pocket already)
    const again = set.shown || h.kept.length > 0;
    const who = h.cards.map((c, i) => i).filter((i) => on[i]);
    const p = plan(who.map((i) => h.cards[i].card.rarity), { again, calm: quiet });
    T = { h, t: 0, wait: 0, rate: 1, tall: set.tall, n: h.cards.length, who, plan: p, cue: 0, again, quiet, hover: -1, gaze: [0, 0], idle: 0, taken: null, age: 0, best: h.cards[who.at(-1)].card.rarity };
    gone = null;
    L.scene.environment = L.w.scene.environment;
    eul.setFromQuaternion(cam.quaternion, 'YXZ');
    L.root.rotation.set(clamp(eul.x, -0.75, 0.5), eul.y, 0);
    L.root.position.copy(cam.position);
    L.cards.forEach((c, i) => {
      const x = h.cards[i];
      const k = who.indexOf(i);
      Object.assign(c, { on: k >= 0, k, info: x, look: 0, since: 0, burn: -1, turned: again, hit: 0, prop: x && PROPS[x.card.prop] });
      c.g.visible = false;
      for (const m of c.parts) m.visible = true;
      c.u.uBurn.value = c.u.uBlaze.value = 0;
      c.u.uGlint.value = -9;
      if (x) c.color = new THREE.Color(RARITIES[x.card.rarity].color);
    });
    L.lamp.intensity = 0;
    tuneUp();
    score?.setKey(music?.key?.() ?? {});
    score?.reset();
    duck(0.22, p.ready + 0.6);
    if (!again) emit('levelshow', { phase: 'dim', level: h.level, rarity: T.best, secs: p.ready });
    pose(T, 0);
  }

  const LAND = 0.4 / FLY; // (how far into its flight it stops)
  /** Where card i goes, in metres in front of you: as big as fits, stood up in a row or lying in a pile. */
  function layout(S) {
    const cam = world().camera, see = Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2) * DIST * 2, wide = see * cam.aspect, { tall, n } = S;
    S.k = tall ? min(1.36, (wide * 0.92) / (n * (TALL.w + 0.055)), (see * 0.62) / TALL.h) : min(1.5, (wide * 0.93) / WIDE.w, (see * 0.68) / (n * (WIDE.h + 0.03)));
    S.half = tall ? (TALL.h / 2) * S.k : (n / 2) * (WIDE.h + 0.03) * S.k;
    S.mid = -0.05 * see;
    S.sign = min(1.15, (wide * 0.9) / SIGN.w, (see * 0.16) / 0.165);
    S.signY = min(S.mid + S.half + 0.05 + 0.035 * S.sign, see / 2 - 0.15 * S.sign);
  }
  function place(S, i) {
    const d = i - (S.n - 1) / 2;
    return S.tall ? [d * (TALL.w + 0.055) * S.k, S.mid, -DIST + abs(d) * 0.05, -d * 0.1] : [0, S.mid - d * (WIDE.h + 0.03) * S.k, -DIST, 0];
  }

  /** What happens at a moment, besides the sound of it. */
  function moment(S, c) {
    const [a, i] = c.args;
    const card = c.do === 'deal' ? L.cards[S.who[a]] : c.do === 'flip' ? L.cards[S.who[i]] : null;
    if (c.do === 'crack') {
      if (S.quiet) return;
      shake = max(shake, 0.5);
      flash = max(flash, 0.16);
      L.bits.burst(110, SPARK, { at: () => [(random() - 0.5) * 0.12, S.mid + (random() - 0.5) * 0.12, -DIST + 0.1], go: ball(2.6), colors: ['#ffd36a', '#fff2c0', '#ff9a2a'], life: 0.8, size: 0.0075 });
    } else if (c.do === 'flip') {
      const { rarity } = card.info.card, r = rareness(rarity), color = RARITIES[rarity].color, [x, y] = place(S, S.who[i]);
      card.turned = true;
      card.lit = S.age;
      if (S.quiet) return;
      const edge = () => { const s = random() < 0.5 ? -1 : 1; return random() < 0.5 ? [x + s * 0.22 * S.k, y + (random() - 0.5) * 0.6 * S.k, -DIST] : [x + (random() - 0.5) * 0.42 * S.k, y + s * 0.3 * S.k, -DIST]; };
      L.bits.burst([14, 34, 95, 180][r], SPARK, { at: edge, go: ball(1.1 + r * 0.45, 0.35), colors: [color, '#fff2c0', color], life: 0.75 + r * 0.15, size: 0.006 + r * 0.001 });
      if (rarity === 'jackpot' && S.who[i] === S.who.at(-1)) {
        flash = 1;
        shake = 1.6;
        const paper = ['#ff4fd8', '#ffc93c', '#4fe3ff', '#7dff6a', '#ff5a4a', '#ffffff', '#a06bff'];
        // (out of the card, and out of the ceiling, all the way round you)
        L.bits.burst(300, CONFETTI, { at: () => [x + (random() - 0.5) * 0.3, y, -DIST], go: (k) => { const g = ball(3.4, 1.9)(); return [g[0], g[1], g[2] + 0.5]; }, colors: paper, life: 3.6, size: 0.017 });
        L.bits.burst(420, CONFETTI, { at: () => { const a = random() * TAU, d = 0.7 + random() * 2.6; return [d * sin(a), 0.9 + random() * 0.8, -d * cos(a)]; }, go: ball(0.5, -0.3), colors: paper, life: 5, size: 0.022, late: 0.9 });
        emit('levelshow', { phase: 'cheer', level: S.h.level, rarity, secs: 3 });
      } else if (r === 2) shake = max(shake, 0.35);
    }
  }

  /** The running order: whatever's due since last frame. Hurried along, only the big things make a noise. */
  function cues(S) {
    const { cues } = S.plan;
    while (S.cue < cues.length && cues[S.cue].t <= S.t) {
      const c = cues[S.cue++];
      const quick = S.rate > 1;
      if (!quick || (c.do === 'flip' && c.args[1] === S.who.length - 1)) {
        play(c.do, ...c.args);
        if (c.do === 'heart' && c.args[0] === 1) duck(0, 0.9);
        else if (c.do === 'flip' && c.args[0] === 'jackpot') duck(0.18, 2.4);
      }
      moment(S, c);
    }
  }

  // ---------- 🎥 every frame ----------
  /** Give back what we borrowed (the hall's brightness, your eyes' place). */
  function giveBack() {
    if (!was) return;
    L.w.renderer.toneMappingExposure = was.exposure;
    L.w.camera.position.sub(was.nudge);
    was = null;
  }
  function frame(real) {
    giveBack();
    if (queue.length) stage();
    if (sound.ctx && score) score.mute(!!sound.muted);
    const now = performance.now(), took = min((now - last) / 1000, 0.3);
    last = now;
    pace += (took - pace) * 0.15;
    if (!T && !gone && !A && dark < 0.004 && !L.bits.alive) {
      dark = flash = 0;
      return;
    }
    // (the casino's clock stops at a twentieth of a second a frame, so one long one's no jump. If they're
    // all long you'd wait twice as long for your cards, though: till you can choose, it keeps real time)
    const dt = T && !T.taken && T.t < T.plan.ready && pace > 0.05 ? min(took, pace * 1.3) : min(real, 0.05);
    TIME.value += dt;
    L.bits.u.uNow.value += dt;
    flash = max(0, flash - dt * (flash > 0.5 ? 5 : 1.7));
    shake = max(0, shake - dt * 2.4);
    const S = T ?? gone;
    if (S) run(S, dt);
    if (A) after(dt);
    // the hall: down it goes, and back up once it's over
    const want = !T ? 0 : T.taken?.done ? 0.74 * (1 - smooth((T.taken.t - 0.85) / 0.6)) : T.quiet ? 0.6 : T.best === 'jackpot' && T.t > T.plan.flip.at(-1) ? 0.52 : 0.68 + 0.22 * drum(T); // (a jackpot: up they come a bit, so you see the whole hall go mad)
    dark += (want - dark) * (1 - exp(-dt * (want > dark ? 6 : 4.2)));
    const { renderer: r, camera } = L.w;
    was = { exposure: r.toneMappingExposure, nudge: nudge.set(0, 0, 0) };
    r.toneMappingExposure *= 1 - dark * 0.5;
    if (shake > 0 && !calm()) {
      const s = shake * shake * 0.011 * M, t = TIME.value;
      camera.position.add(nudge.set(sin(t * 71) * s, sin(t * 83 + 1) * s, 0).applyQuaternion(camera.quaternion));
      camera.updateMatrixWorld();
    }
  }
  /** 0 … 1: how close it is (the heartbeats before a jackpot). */
  const drum = (S) => (S.plan.beats.length && S.t > S.plan.beats[0] ? clamp((S.t - S.plan.beats[0]) / 1.1) * (S.t < S.plan.flip.at(-1) ? 1 : max(0, 1 - (S.t - S.plan.flip.at(-1)) * 3)) : 0);

  function run(S, dt) {
    S.age += dt;
    if (S === T) {
      if (S.taken) {
        const X = S.taken, to = X.t + dt;
        X.t = held?.choice ? min(to, max(X.t, held.stop)) : to;
      } else {
        const to = S.t + dt * S.rate;
        S.t = held && !held.choice ? min(to, max(S.t, held.stop)) : to;
      }
      cues(S);
      if (S.t >= S.plan.ready && !S.taken) {
        S.rate = 1;
        set.shown = true;
        // (still here, still waiting: a glint now and then, and the band keeps it down)
        S.wait += dt;
        if (S.wait > (S.next ?? 0.1)) (S.next = S.wait + 2.6), play('glint', (S.glints = (S.glints ?? 0) + 1));
        if (S.wait > (S.ducked ?? 0.2)) (S.ducked = S.wait + 1), duck(0.42, 1.5);
      }
    }
    // they stay with you if you walk off, and come round if you turn right away from them
    const cam = L.w.camera, rot = L.root.rotation;
    eul.setFromQuaternion(cam.quaternion, 'YXZ');
    const off = THREE.MathUtils.euclideanModulo(eul.y - rot.y + PI, TAU) - PI;
    rot.y += off - clamp(off, -0.6, 0.6);
    rot.x += eul.x - rot.x - clamp(eul.x - rot.x, -0.4, 0.4);
    pose(S, dt);
    if (S === gone && (S.left -= dt) <= 0) gone = null;
    if (S === T && S.taken) taking(S, dt);
  }

  /** Everything where it should be. */
  function pose(S, dt) {
    layout(S);
    const { plan: P, t, quiet, taken } = S, fade = S === gone ? clamp(S.left / 0.25) : 1, thump = drum(S);
    let beat = 0;
    for (const b of P.beats) if (t >= b) beat = max(exp(-(t - b) * 9), 0.75 * exp(-abs(t - b - 0.16) * 14));
    if (t > (P.flip.at(-1) ?? 0)) beat = 0;
    const hushed = P.hush && t >= P.hush.t && t < P.flip.at(-1);

    // --- the medal: up, round and round, and apart
    const m = S.again || quiet ? 9 : t;
    L.medal.forEach((o, i) => {
      o.visible = m < CRACK + 0.34;
      if (!o.visible) return;
      const grow = 0.19 * out3(m / 0.32) * (1 + 0.12 * smooth((m - 0.38) / 0.17)), apart = clamp((m - CRACK) / 0.34), a = (i * TAU) / 3 + PI / 6;
      const spin = (1 - out3(m / CRACK)) * -9, fly = apart * apart;
      o.position.set(cos(a - PI / 3) * fly * 1.3 * (S.tall ? 1 : 0.5), S.mid + sin(a - PI / 3) * fly * 0.9, -DIST + 0.12 - fly * 1.6);
      o.rotation.set(fly * 4 * (i - 1), spin + fly * 5, a);
      o.scale.setScalar(grow * (1 - fly * 0.8));
    });

    // --- LEVEL n: on the medal first, and then up over the cards
    const rise = S.again || quiet ? smooth(t / 0.3) : smooth((t - CRACK) / 0.42), pop = S.again || quiet ? 1 : out3((t - 0.12) / 0.3);
    const bye = taken?.done ? clamp(taken.t / 0.25) : 0;
    L.letters.visible = L.plaque.visible = pop * fade > 0.01 && bye < 1;
    L.sign.position.set(0, mix(S.mid - 0.02, S.signY, rise) + bye * 0.12, mix(-DIST + 0.24, -DIST, rise));
    L.sign.rotation.set(quiet ? 0 : 0.05 * sin(S.age * 0.9), quiet ? 0 : 0.07 * sin(S.age * 0.6), 0);
    L.sign.scale.setScalar(S.sign * mix(0.5, 1, rise) * pop * (1 - bye));
    L.plaque.scale.y = L.plaque.scale.x = max(0.001, smooth((rise - 0.4) / 0.6));
    L.letters.material.opacity = L.plaque.material.opacity = fade * (quiet || S.again ? rise : 1);

    // --- the cards
    let lamp = 0;
    L.cards.forEach((c, i) => {
      if (!c.on) return void (c.g.visible = false);
      const [x, y, z, yaw] = place(S, i), from = P.deal[c.k], turn = P.flip[c.k], u = c.u;
      const f = quiet || S.again ? 1 : clamp((t - from) / FLY), lookAt = S.hover === i && !taken && S === T;
      c.look += ((lookAt ? 1 : S.dream === i && !taken ? 0.6 : 0) - c.look) * (1 - exp(-dt * 11));
      c.since = c.look > 0.02 ? c.since + dt : 0;
      let px = x, py = y, pz = z, s = S.k, rx = 0, ry = yaw, rz = 0, a = fade, blaze = 0;
      if (quiet || S.again) a *= smooth((t - from) / 0.35);
      else {
        // thrown in out of the dark, spinning, and it stops dead in front of you
        const g = clamp(f / LAND), e = 1 - (1 - g) ** 2.4;
        px = mix(x * 2.6 + (c.k - 1) * 0.5, x, e);
        py = mix(y + 1.5 - c.k * 0.4, y, e) + sin(g * PI) * 0.16;
        pz = mix(z - 7.5, z, e);
        rz = (1 - e) * (7 + c.k);
        rx = (1 - e) * 2.2;
        a *= smooth(g * 5);
        const stop = t - from - 0.4;
        if (stop > 0) {
          const ring = exp(-stop * 9);
          pz += 0.06 * ring * cos(stop * 30);
          rx += 0.13 * ring * sin(stop * 26);
          rz += 0.05 * ring * sin(stop * 21) * (c.k % 2 ? 1 : -1);
        }
        // backs to you… and over
        const o = clamp((t - turn) / TURN), k = o < 1 ? (1 - cos(o * PI)) / 2 : 1;
        ry = yaw + PI * (1 - k) + 0.16 * sin(clamp((t - turn - TURN * 0.6) / 0.5) * PI * 2) * exp(-max(0, t - turn - TURN * 0.6) * 5);
        pz += 0.22 * sin(o * PI);
        s *= 1 + 0.08 * sin(o * PI);
        // the last one's a jackpot: it can hardly hold it in
        if (c.k === S.who.length - 1 && P.beats.length && t < turn) {
          s *= 1 + 0.085 * beat + 0.05 * thump;
          pz += 0.1 * thump;
          if (!hushed) (rz += sin(t * 67) * 0.03 * thump), (px += sin(t * 59) * 0.006 * thump), (ry += sin(t * 43) * 0.05 * thump);
        }
      }
      // hanging there, breathing; the one you look at comes to meet you
      const still = quiet ? 0 : 1, breathe = f >= 1 ? 1 : 0;
      py += 0.006 * sin(S.age * 1.3 + i * 1.7) * breathe * still;
      rx += 0.02 * sin(S.age * 0.9 + i * 2) * breathe * still;
      ry += 0.03 * sin(S.age * 0.7 + i * 1.3) * breathe * still * (1 - c.look);
      pz += c.look * 0.14;
      s *= 1 + c.look * 0.05;
      if (lookAt) (c.gx = mix(c.gx ?? 0, S.gaze[0], 1 - exp(-dt * 10))), (c.gy = mix(c.gy ?? 0, S.gaze[1], 1 - exp(-dt * 10)));
      ry += (c.gx ?? 0) * 0.3 * c.look;
      rx += -(c.gy ?? 0) * 0.23 * c.look;
      // chosen, or not
      const X = taken;
      if (X && X.i === i) {
        const w = X.t;
        if (quiet) (a *= 1 - smooth((w - 0.35) / 0.4)), (pz += 0.12 * smooth(w / 0.3));
        else {
          const slam = clamp(w / 0.15) ** 2, back = smooth((w - 0.15) / 0.2), go = smooth((w - 0.6) / 0.45);
          const near = S.tall ? -0.86 : -1.0;
          px = mix(px, 0, slam);
          py = mix(py, S.mid * 0.6, slam);
          pz = mix(pz, near, slam) - 0.07 * back + 0.05 * exp(-max(0, w - 0.15) * 12) * sin(w * 60);
          s = mix(s, S.k * (S.tall ? 1.06 : 1.02), slam);
          ry = mix(ry, 0, slam);
          rx = mix(rx, 0, slam) + 0.12 * sin(clamp((w - 0.15) / 0.45) * PI);
          blaze = max(0.75 * exp(-max(0, w - 0.1) * 9) * slam, smooth((w - 0.55) / 0.25));
          if (go > 0) {
            // light, on its way to your hand
            palm(v);
            px = mix(px, v.x, go);
            py = mix(py, v.y, go) + 0.16 * sin(go * PI);
            pz = mix(pz, v.z, go);
            s = mix(s, X.small, go);
            ry += go * TAU;
            rz -= go * 0.4 * sin(go * PI);
          }
          if (w >= X.lands) a = 0;
        }
      } else if (c.burn >= 0) {
        const w = clamp((X ? X.t : 9) - c.burn);
        if (quiet) a *= 1 - smooth(w / 0.5);
        else {
          u.uBurn.value = clamp(w / 0.92);
          py -= w * w * 0.12;
          rz += w * w * 0.2 * (i - 1 || 0.7);
          rx -= w * 0.12;
          if (w >= 0.98) a = 0;
        }
      }
      c.g.visible = a > 0.004;
      if (!c.g.visible) return;
      c.g.position.set(px, py, pz);
      c.g.rotation.set(rx, ry, rz);
      c.g.scale.setScalar(s);
      for (const o of c.parts) o.material.opacity = a;
      // the hole's only as deep as you can't see round the card
      const open = (u.uDeep.value = openFrom(c.g, S.tall ? TALL : WIDE));
      u.uLit.value = max(c.look, thump * (c.k === S.who.length - 1 ? 0.7 : 0));
      u.uBlaze.value = blaze;
      u.uLift.value = c.look;
      u.uGlow.value = 0.75 + 0.5 * c.look;
      // a glint across it as it lands on its face, and again every now and then
      const g = c.turned ? (t < P.ready ? t - turn : (S.age * 0.35 + i * 0.33) % 1.6) : 9;
      u.uGlint.value = quiet ? -9 : -0.55 + g * 1.5;
      thing(c, open, c.since, c.look, S.age + i, quiet, S.tall);
      if (c.turned && !taken) lamp = max(lamp, rareness(c.info.card.rarity) * 0.2 + 0.15);
    });

    // --- the lamps in the ceiling swing round to you, and a pillar of light comes up behind each card
    const on = S === gone ? fade : taken?.done ? 1 - smooth(taken.t / 0.7) : 1;
    for (let j = 0; j < 4; j++) {
      const side = j < 2 ? -1 : 1, far = j % 2, w = smooth((t - 0.05 - j * 0.06) / 0.5), sway = quiet ? 0 : 1;
      v.set(side * (0.95 + far * 0.9), 1.75, -DIST - 0.5 - far * 0.9);
      v2.set(side * (1.5 - w * 1.42) + 0.1 * sin(S.age * 0.8 + j * 2) * sway, S.mid - 0.45, -DIST - 0.25 + (1 - w) * -2);
      beam(j, v2, v, 0.3 + far * 0.08, 0.1, 0.17 * smooth(t / 0.3) * on * (1 - thump * 0.75) * (hushed ? 0 : 1), '#ffe2b0');
    }
    L.cards.forEach((c, i) => {
      const [x, y] = place(S, i), r = c.info ? rareness(c.info.card.rarity) : 0;
      const w = c.on && c.turned && !S.again ? smooth((t - P.flip[c.k] - 0.05) / 0.35) : c.on && S.again ? smooth(t / 0.5) : 0;
      const mine = taken ? (taken.i === i ? 1 - smooth((taken.t - 0.5) / 0.5) : 1 - smooth(taken.t / 0.3)) * (taken.done || taken.i === i ? 1 : 0) + (taken.done || taken.i === i ? 0 : 1) : 1;
      v.set(x, y - (S.tall ? 0.62 : 0.24) * S.k, -DIST - 0.16);
      v2.set(x, v.y + (S.tall ? 1.7 : 0.75) * (0.25 + 0.75 * w), -DIST - 0.16);
      beam(4 + i, v, v2, (0.25 + 0.02 * r) * S.k * (S.tall ? 1 : 1.35), 1.15, [0.24, 0.32, 0.5, 0.8][r] * w * mine * fade * (0.9 + 0.1 * sin(S.age * 3 + i)) * (1 + c.look * 0.5), c.color);
    });
    L.beams.mesh.instanceMatrix.needsUpdate = L.beams.tint.needsUpdate = L.beams.top.needsUpdate = true;

    // --- and the light on them
    const best = L.cards.reduce((b, c) => (c.on && c.turned && (!b || rareness(c.info.card.rarity) >= rareness(b.info.card.rarity)) ? c : b), null);
    const lit = taken ? L.cards[taken.i] : L.cards[S.hover]?.on ? L.cards[S.hover] : best;
    if (lit) L.lamp.color.lerp(lit.color, 1 - exp(-dt * 8));
    const D = L.dark.u;
    if (lit) D.uTint.value.lerp(lit.color, 1 - exp(-dt * 5));
    else D.uTint.value.set('#ffcf7a');
    L.lamp.intensity = (lamp * 2.4 + flash * 6 + (taken ? 1.5 * exp(-taken.t * 2) : 0)) * M * M * 0.12 * fade;
    L.key.position.set(0.55 * sin(S.age * 0.8), 0.85, 0.7 + 0.2 * cos(S.age * 0.6)); // (it wanders: that's what makes gold look like gold)
    L.key.intensity = 2.1 * (hushed ? 0.15 : 1 - thump * 0.45);
    D.uRays.value = (quiet ? 0.5 : 1) * smooth((t - 0.1) / 0.5) * on * (hushed ? 0 : 1 - thump * 0.6) * (0.55 + 0.45 * smooth((t - (P.flip.at(-1) ?? 0)) / 0.4) * (rareness(S.best) / 3 + 0.3));
  }

  /** The thing on a card: standing in its hole, or out of it because you're looking. */
  const stand = { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, s: 1 };
  function thing(c, open, since, look, age, quiet, tall) {
    const { thing: o, prop, half } = c, win = (tall ? TALL : WIDE).win, [tx, ty, tz] = prop.turn, w = quiet ? 0 : 1;
    Object.assign(stand, { x: 0, y: 0.035 * sin(age * 1.1) * w, z: 0, rx: tx, ry: ty + 0.22 * sin(age * 0.8) * w * (1 - look), rz: tz, s: 1 });
    if (!quiet) ACTS[prop.act](stand, since, smooth(look));
    const size = REST * (1 + 0.32 * smooth(look)) * stand.s;
    o.rotation.set(stand.rx, stand.ry, stand.rz);
    stood(o, half, open, win[0] + stand.x * size, win[1] + stand.y * size, mix(-0.03, 0.085, smooth(look)) + stand.z * size, size);
  }
  /** Beam j, from a to b (in metres in front of you): r wide at a, that × top at b. */
  const UP = new THREE.Vector3(0, 1, 0), dir = new THREE.Vector3(), tintOf = new THREE.Color();
  function beam(j, a, b, r, top, strong, color) {
    dir.subVectors(b, a);
    const long = dir.length();
    q.setFromUnitVectors(UP, dir.divideScalar(long || 1));
    L.beams.mesh.setMatrixAt(j, m4.compose(a, q, one.set(r, long, r)));
    one.set(1, 1, 1);
    tintOf.set(color ?? '#ffffff');
    L.beams.tint.setXYZW(j, tintOf.r, tintOf.g, tintOf.b, strong);
    L.beams.top.setX(j, top);
  }

  // ---------- 🖐️ yours ----------
  /** Your right hand, if it's there and has nothing better to do. */
  const free = () => {
    const h = hands();
    return h?.shown && h.rig && !h.moves[0].on && (!h.holding('right') || h.holding('right') === L.hand.g) && !h.asked && !/block|gun|holster/.test(h.auto) ? h : null;
  };
  /** Where it'll land, in the cards' own metres: your palm (or your pocket, if your hands are full). */
  function palm(to) {
    const h = T?.taken?.hand && free();
    if (!h) return to.set(0.28, -0.75, -0.6);
    return L.root.worldToLocal(h.rig.grip[0].localToWorld(to.set(...HELD_AT)));
  }
  function taking(S, dt) {
    const X = S.taken, c = L.cards[X.i];
    if (X.hand && X.t > 0.25) {
      const h = free();
      h?.rest('right', CATCH, { rate: 11, first: true, eyes: true, lean: LEAN, who: 'catch' });
      X.open = h ? (X.open ?? 0) + dt : 0;
    }
    if (!S.quiet) {
      if (X.t > 0.6 && !X.swished) (X.swished = true), play('swish');
      // it leaves a trail; and what's left of the others goes up
      if (X.t > 0.62 && X.t < X.lands) L.bits.burst(5, SPARK, { at: [c.g.position.x, c.g.position.y, c.g.position.z], go: ball(0.5), colors: [RARITIES[c.info.card.rarity].color, '#fff2c0'], life: 0.7, size: 0.0065 });
      L.cards.forEach((o, i) => {
        if (o.burn < 0 || i === X.i) return;
        const w = clamp((X.t - o.burn) / 0.92);
        if (w <= 0 || w >= 0.95) return;
        const [x, y] = place(S, i), hw = (S.tall ? TALL.w : WIDE.w) * S.k, hh = (S.tall ? TALL.h : WIDE.h) * S.k;
        L.bits.burst(4, EMBER, { at: () => [x + (random() - 0.5) * hw, y + (w - 0.5) * hh * 1.1 + (random() - 0.5) * 0.08, -DIST + 0.02], go: ball(0.3, 0.2), colors: ['#ff8a2a', '#ffc24a', '#ff5a1a'], life: 1.3, size: 0.0065 });
      });
    }
    if (X.t < X.lands || X.over) return;
    X.over = true;
    if (X.open > OPENS && free()) catchIt(c); // (no hand, or not open yet: it's gone in your pocket)
    c.on = false;
    if (X.done) emit('levelshow', { phase: 'over', level: S.h.level, rarity: c.info.card.rarity, secs: 1 });
    const { then, done } = X;
    S.taken = done ? X : null; // (🦈 one more to go: the rest are still there)
    then();
  }

  /** There it is, in your hand. */
  function catchIt(c) {
    const h = L.hand, { u } = h;
    h.front.geometry = c.front.geometry;
    h.rear.geometry = c.rear.geometry;
    h.frame.geometry = c.frame.geometry;
    h.thing.geometry = c.thing.geometry;
    h.front.material.map = c.map;
    h.prop = c.prop;
    h.half = c.half;
    h.info = c.info;
    u.uRar.value.copy(c.u.uRar.value);
    u.uWin.value.copy(c.u.uWin.value);
    u.uFoil.value = c.u.uFoil.value;
    u.uDeep.value = 0;
    u.uBlaze.value = 1;
    h.g.visible = true;
    hands().hold(h.g, { at: HELD_AT, turn: [HELD.x, HELD.y, HELD.z], size: GRIP, plain: true, lent: true });
    A = { t: 0, tall: set.tall, open: 0 };
    play('land');
    if (!calm()) {
      palm(v);
      L.bits.burst(70, SPARK, { at: [v.x, v.y + 0.05, v.z], go: ball(1.1, 0.3), colors: [RARITIES[c.info.card.rarity].color, '#fff2c0'], life: 0.7, size: 0.005 });
    }
  }
  const SHOWN = 2.5; // s you get to look at it
  const LEAN = 0.12; // (your shoulders go with it a bit: looking right up, it's at arm's length)
  function after(dt) {
    const h = L.hand, { u } = h, arms = hands(), quiet = calm();
    A.t += dt;
    const { t } = A;
    if (t > SHOWN + 0.55 || !free() || arms.holding('right') !== h.g) {
      if (arms?.holding('right') === h.g) arms.hold(null);
      A = null;
      return;
    }
    const cam = world().camera, see = Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2), still = t < SHOWN;
    arms.rest('right', still ? showAt(see * cam.aspect, see, A.tall ? TALL : WIDE) : AWAY, { rate: still ? 8 : 7, first: true, eyes: true, lean: LEAN, who: still ? 'show' : 'away' });
    u.uBlaze.value = exp(-t * 5);
    if (!A.said && t > 0.32) (A.said = true), play('own', h.info.card.prop), duck(0.5, 1.1);
    const look = smooth((t - 0.15) / 0.5) * (1 - smooth((t - SHOWN + 0.15) / 0.3));
    u.uLit.value = look * 0.7;
    u.uLift.value = look;
    u.uGlow.value = 0.9;
    u.uGlint.value = quiet ? -9 : -0.55 + (t - 0.3) * 1.2;
    // (still light when it lands: the hole opens as it cools, and only as far as you can't see round it)
    h.g.updateWorldMatrix(true, false);
    h.g.worldToLocal(eye3.copy(cam.position));
    A.open = u.uDeep.value = min(A.open + dt * 5, openAt(A.tall ? TALL : WIDE, eye3.x, eye3.y, eye3.z));
    thing(h, A.open, max(0, t - 0.2), look * 0.85, t, quiet, A.tall);
  }

  // ---------- 🖼️ over the casino ----------
  function over(r, camera) {
    giveBack();
    if (!T && !gone && dark < 0.004 && flash <= 0 && !L.bits.alive) return;
    const D = L.dark, S = T ?? gone;
    L.root.position.copy(camera.position);
    D.mesh.position.copy(camera.position);
    L.root.updateMatrixWorld();
    D.u.uDark.value = dark;
    D.u.uFlash.value = calm() ? 0 : flash * flash * 0.85;
    if (!S) D.u.uRays.value *= 0.9;
    const e = L.root.matrixWorld.elements;
    // (ahead: where the cards are)
    D.u.uAhead.value.set(-e[8], -e[9], -e[10]).normalize();
    D.u.uRight.value.set(e[0], e[1], e[2]).normalize();
    D.u.uUp.value.set(e[4], e[5], e[6]).normalize();
    D.mesh.visible = true;
    L.beams.mesh.visible = !!S;
    L.bits.mesh.visible = L.bits.alive;
    L.sign.visible = !!S;
    if (!S) {
      for (const c of L.cards) c.g.visible = false;
      for (const o of L.medal) o.visible = false;
    }
    r.clearDepth(); // (in front of everything: they're in your hands, not behind a slot machine)
    const was = r.toneMappingExposure, reset = r.info.autoReset;
    r.toneMappingExposure = 1;
    r.info.autoReset = false; // (the casino's draw counts stand: these add to them)
    r.render(L.scene, camera);
    r.toneMappingExposure = was;
    r.info.autoReset = reset;
  }

  return {
    tells: true, // it makes its own noise, and says it all on the cards
    medal: true, // …and brings its own medal: it can start as you level up
    get broken() {
      return broken;
    },
    warmUp,
    prepare,
    ready: (h) => up && !!set?.done && set.key === keyOf(h) && !A && !gone,
    open,
    /** Which card's at this point on the screen (-1: none). */
    at(x, y) {
      if (!T || T.taken || T.t < T.plan.ready) return -1;
      const cam = L.w.camera, b = fp.dom.getBoundingClientRect();
      ray.set(((x - b.left) / b.width) * 2 - 1, -((y - b.top) / b.height) * 2 + 1, 0.5).unproject(cam).sub(cam.position);
      ray.applyQuaternion(q.copy(L.root.quaternion).invert());
      // (against where it hangs, not where it's leaning: or it'd wobble in and out from under your eyes)
      return L.cards.findIndex((c, i) => {
        if (!c.on) return false;
        const [cx, cy, cz, yaw] = place(T, i), nx = sin(yaw), nz = cos(yaw), d = (nx * cx + nz * cz) / (nx * ray.x + nz * ray.z);
        if (!(d > 0)) return false;
        const u = ((ray.x * d - cx) * nz - (ray.z * d - cz) * nx) / ((T.tall ? TALL.w : WIDE.w) * 0.5 * T.k), w = (ray.y * d - cy) / ((T.tall ? TALL.h : WIDE.h) * 0.5 * T.k);
        if (abs(u) > 1.03 || abs(w) > 1.03) return false;
        T.gaze[0] = clamp(u, -1, 1);
        T.gaze[1] = clamp(w, -1, 1);
        return true;
      });
    },
    /** The one you kept's still up in your hand to read (or they're on their way out: you were called away). */
    inHand: () => !!A || !!gone,
    hover(i) {
      if (!T) return;
      T.hover = i;
      T.idle = 0;
      if (i >= 0 && !T.taken) play('hover', i);
    },
    settled: () => !!T && !T.taken && T.t >= T.plan.ready,
    /** Come on, come on: six times as fast. Asked twice, there they are. */
    hurry() {
      if (!T || T.taken || T.t >= T.plan.ready) return;
      score?.reset();
      if (T.rate > 1 || T.quiet) T.t = max(T.t, T.plan.ready - 0.02);
      T.rate = 6;
    },
    /** Card i is the one. done: the others go; otherwise you get another go (🦈). */
    take(i, done, then) {
      const c = L.cards[i], { rarity } = c.info.card;
      const hand = !!free();
      // (from the console, before they'd even been turned over: no more waiting, then)
      T.t = max(T.t, T.plan.ready);
      T.rate = 1;
      T.cue = T.plan.cues.length;
      for (const o of L.cards) o.turned = true;
      T.taken = { i, t: 0, done, then, lands: T.quiet ? 0.8 : 1.05, hand, small: hand ? (GRIP * hands().k) / M : 0.12 };
      T.hover = -1;
      T.dream = -1;
      if (A) hands()?.hold(null), (A = null); // (🦈 the first of the two goes in your pocket)
      if (done) L.cards.forEach((o, j) => j !== i && o.on && (o.burn = 0.06 + 0.07 * abs(j - i)));
      play('choose', rarity);
      if (done && L.cards.some((o) => o.on && o.burn >= 0)) play('burn');
      duck(0.25, 1.5);
      emit('levelshow', { phase: rareness(rarity) > 1 ? 'cheer' : 'clap', level: T.h.level, rarity, secs: 1.6 });
      if (T.quiet) return;
      flash = max(flash, 0.32);
      shake = max(shake, 0.9);
      const [x, y] = place(T, i), color = RARITIES[rarity].color;
      L.bits.burst(90 + rareness(rarity) * 30, SPARK, { at: () => [x * 0.3 + (random() - 0.5) * 0.4, y + (random() - 0.5) * 0.5, -0.95], go: ball(2.4, 0.3), colors: [color, '#fff2c0', '#ffd36a'], life: 0.85, size: 0.0075 });
      if (rarity === 'jackpot') L.bits.burst(160, CONFETTI, { at: [x, y, -1], go: ball(2.8, 1.4), colors: ['#ff4fd8', '#ffc93c', '#4fe3ff', '#ffffff'], life: 3, size: 0.016 });
    },
    hide() {
      if (!T) return;
      const S = T;
      T = null;
      if (S.taken?.over) {
        // (it's played out: yours is in your hand, the rest is ash)
        for (const c of L.cards) c.on = c.g.visible = false;
        set.shown = false;
        return;
      }
      // you were called away. They'll be back, the same three, and they won't make you sit through it again
      gone = S;
      S.left = 0.25;
      score?.fade();
      duck(1, 0.05);
      emit('levelshow', { phase: 'over', level: S.h.level, rarity: S.best, secs: 0 });
    },
    fits: () => !T || !!T.taken || isTall() === T.tall,
    tick(dt) {
      // no pointer to look with (a phone): the cards take turns
      if (!T || T.taken || T.t < T.plan.ready) return;
      T.idle = T.hover >= 0 ? 0 : T.idle + dt;
      T.dream = fp.touch && T.idle > 0.8 && !T.quiet ? T.who[Math.floor(T.idle / 2.2) % T.who.length] : -1;
    },

    // ---------- 🧪 for whoever's testing (casino.powerups.show) ----------
    /** Stop the clock at t seconds in (after: t seconds after you choose), to take a picture. null: carry on. */
    freeze(t = null, after = false) {
      held = t == null ? null : { stop: t, choice: after };
      return held ? `held at ${t} s${after ? ' after the choice' : ''}: freeze() lets it go` : 'off it goes';
    },
    /** Where it's got to. */
    now: () => ({ up, prepared: !!set?.done, t: T && +T.t.toFixed(2), ready: T && +T.plan.ready.toFixed(2), flips: T?.plan.flip.map((x) => +x.toFixed(2)), hover: T?.hover ?? -1, chosen: T?.taken ? +T.taken.t.toFixed(2) : null, inHand: A ? A.t.toFixed(2) : null, dark: +dark.toFixed(2), sound: score ? (sound.muted ? 'muted' : sound.ctx.state) : 'not yet', key: music?.key?.() ?? null }),
    /** How many draws it's making this frame, on top of the casino's. */
    draws() {
      let n = 0;
      L?.scene.traverseVisible((o) => (n += o.isMesh ? 1 : 0));
      return T || gone || dark > 0.004 ? n : 0;
    },
    /** Play the whole show onto tape and say how loud it gets: [{ rarity, prop }], or three of your own. */
    async listen(cards = [{ rarity: 'silver', prop: 'magnet' }, { rarity: 'gold', prop: 'dragon' }, { rarity: 'jackpot', prop: 'crown' }]) {
      const rate = 44100, ctx = new OfflineAudioContext(2, rate * 12, rate), noise = ctx.createBuffer(1, rate * 2, rate), d = noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = random() * 2 - 1;
      const info = record({ ctx, noise, cards, key: music?.key?.() });
      const tape = await ctx.startRendering(), { peak, rms } = loudness([tape.getChannelData(0), tape.getChannelData(1)], rate);
      const hush = info.plan.hush, on = rms.slice(1, Math.floor(info.pick * 10)).filter((_, i) => !hush || abs((i + 1) / 10 - hush.t) > 0.3);
      return { peak: +peak.toFixed(3), clips: peak >= 1, quietest: +min(...on).toFixed(4), loudest: +max(...rms).toFixed(3), hush: hush && +min(...rms.slice(Math.floor(hush.t * 10), Math.ceil((hush.t + hush.secs) * 10) + 1)).toFixed(5), ready: info.ready, chosen: info.pick, rms: rms.map((x) => +x.toFixed(3)) };
    },
  };
}
