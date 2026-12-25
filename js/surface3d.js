// 🖐️ What things are made of, close up. Skin lets a bit of light in (it goes round soft edges, warm, and
// comes out again through an ear or a finger), whatever's got a light behind it has a thin edge of that
// light on it, and leather, marble and brass have been in use for years: polished here, worn there,
// and no two patches alike. (Soft, all of it: a hard-edged patch isn't wear, it's rust.)
//
// - It's all in three.js's own standard shader: every MeshStandardMaterial in the casino has it, whoever
//   made it. No material's got a shader of its own for it (those can't be merged, nor left out when
//   they're behind something), and nothing here is another draw.
// - surface(material, 'marble', { … }) says what a thing is. Two numbers travel with the material (three
//   sends them along with its colour), so a hundred finishes are still the one shader. Bare metal and
//   thin glass are known for what they are without anybody saying so.
// - It's kept short, because a new player's browser makes every one of these while they wait: one real
//   noise a shader, sums done once a pixel and not once a lamp, no noise at all in one that never wears,
//   and the lamps go round in a loop (oneLamp()) instead of being written out one by one.
// - The wear's worked out from where a spot is on its own thing, in the hall's units (your eyes: 14.8 up),
//   in every room: it never repeats, and it goes along when the thing's picked up.
// - quality.js says how much: 2 all of it, 1 one layer of noise and the plain soft light, 0 as it was.
//   Turning it only changes numbers: no shader's ever made again for it.
//   🧪 casino.surface.skin(false), .rim(false), .wear(false), .all(true): before and after.

import * as THREE from 'three';
import { NOISE } from './noise3d.js';
import { onQuality, quality } from './quality.js';

// [patches to a unit, how uneven its colour, how uneven its shine, how much a smaller layer stirs it], and how wavy it is
const KINDS = [
  ['none', [0, 0, 0, 0], 0],
  ['cloth', [0.16, 0.36, 0.08, 0.5], 0], // carpet, velvet, felt: the dye never took quite the same all over
  ['leather', [0.55, 0.24, 0.5, 0.5], 0.03], // sat on: shiny where everybody sits
  ['stone', [0.2, 0.27, 0.55, 0.5], 0], // cloudy, and walked smooth
  ['metal', [0.45, 0.08, 0.6, 0.1], 0.035], // polished every morning: long soft strokes, nothing small in them
  ['glass', [0.35, 0, 0.8, 0.2], 0], // wiped, and not quite all of it
  ['wood', [0.18, 0.22, 0.5, 0.5], 0],
  ['wall', [0.12, 0.2, 0.16, 0.5], 0], // brick, tiles, bare concrete
  ['clay', [3.2, 0.07, 0.5, 0.5], 0], // chips: handled
];
const NUMBER = Object.fromEntries(KINDS.map(([k], i) => [k, i]));
NUMBER.own = -1; // (it has a finish of its own already: treasure.js)
/** How worn a big flat sheet of bare metal is: surface(m, 'metal', { much: SHEET }). All of it is for knobs, rails and rims: on a counter it's stains. */
export const SHEET = 0.1;

const f = (n) => n.toFixed(4);
// Which shaders wear out: the photographed finishes, anything without a picture (merged models too: bake3d.js), and whoever
// asks (map: true). Not a goat, a bottle or a dragon: those only have the edge of light. Nor what's said to be
// 'none' and has a shader of its own anyway
const GRAINY = `
#if !defined(PHYSICAL) && !defined(SURF_NONE) && (defined(SURF) || (defined(USE_MAP) && defined(USE_NORMALMAP) && defined(USE_AOMAP)) || (!defined(USE_MAP) && !defined(USE_EMISSIVEMAP) && !defined(SURF_RIM)))
#define SURF_GRAIN
#endif
#if defined(SURF_LOOSE) && defined(SURF_RIM)
#define SURF_LIP
#endif
`;
const LIP_PARS = `
#ifdef SURF_LIP
varying vec3 vSurfLip; // its flat side? · from the middle to the edge of that · how far up the stack, in chips
varying vec3 vSurfUp;
varying vec3 vSurfOut;
#endif
`;
const VERT_PARS = `
#ifdef SURF_GRAIN
varying vec3 vSurfAt;
#endif
${LIP_PARS}`;
const VERT = `
#ifdef SURF_GRAIN
{
  vec3 surfAt = position;
  #if defined(USE_INSTANCING) && !defined(SURF_LOOSE)
  surfAt = (instanceMatrix * vec4(surfAt, 1.0)).xyz;
  #endif
  // (every room's seen in the hall's units, whatever its own are: world.js drawWing)
  vSurfAt = surfAt * length(modelViewMatrix[0].xyz);
}
#endif
#ifdef SURF_LIP
{
  // (a stack that's one cylinder has its picture on it once for every chip: that's how many there are)
  #if defined(USE_MAP) && !defined(USE_INSTANCING)
  float surfTall = vMapUv.y;
  #else
  float surfTall = step(0.0, position.y);
  #endif
  vSurfLip = vec3(step(0.5, abs(normal.y)), step(0.0001, length(position.xz)), surfTall);
  mat3 surfTurn = normalMatrix;
  #ifdef USE_INSTANCING
  surfTurn = normalMatrix * mat3(instanceMatrix);
  #endif
  vSurfUp = surfTurn * vec3(0.0, 1.0, 0.0);
  vSurfOut = surfTurn * vec3(position.x, 0.0, position.z);
}
#endif
`;

const FRAG_PARS = `
#if defined(SURF_GRAIN) || defined(SURF_RIM)
uniform vec4 uSurf; // how much of it: skin, edges, wear · and how good (quality.js)
#endif
#ifdef SURF_GRAIN
${NOISE}
uniform float reflectivity; // which kind
uniform float refractionRatio; // how much of it
varying vec3 vSurfAt;
const vec4 SURF_KIND[${KINDS.length}] = vec4[${KINDS.length}](${KINDS.map(([, k]) => `vec4(${k.map(f)})`).join(', ')});
const float SURF_WAVE[${KINDS.length}] = float[${KINDS.length}](${KINDS.map(([, , w]) => f(w)).join(', ')});
float surfHeight = 0.0;
void surfWear(inout vec3 color, inout float rough) {
  int k = int(reflectivity + 0.5);
  vec4 K = SURF_KIND[k];
  vec3 p = vSurfAt * K.x;
  float much = uSurf.z * refractionRatio * (1.0 - smoothstep(0.12, 0.5, length(fwidth(p)))); // (too far off to see: it'd only shimmer)
  // (a slow swirl pushes the noise about: clouds, not blobs)
  vec2 swirl = sin(p.xz * vec2(2.7, 2.9) + vec2(1.9, 1.7) * sin(vec2(p.y * 2.1 + p.z * 0.7, p.x * 1.7 - p.y)));
  float b = step(1.5, uSurf.w) * 0.6 * K.w * swirl.x * swirl.y;
  float a = ((noise3(p + b * 2.0) - 0.5) * 1.35 + b) * much;
  color *= 1.0 + K.y * a * vec3(1.0, 0.95, 0.87);
  rough = clamp(rough * (1.0 + K.z * a), 0.03, 1.0);
  surfHeight = a * SURF_WAVE[k];
}
#endif
${LIP_PARS}
#ifdef SURF_RIM
#if !defined(PHYSICAL)
uniform float ior; // how strong an edge
#endif
float surfEdge = 0.0; // how much on the edge of it this spot is
float surfLip = 0.0; // …or on the rounded edge of a chip
vec3 surfBack = vec3(0.0); // all the light from behind it
#if SURF_RIM > 1
float surfSkin = 0.0; // is it skin?
float surfDeep = 0.0; // …and how near your eyes: your own two hands show the most
float surfThin = 0.0; // does light come through it?
float surfPale = 0.0;
vec3 surfSoft = vec3(0.0); // how far the light goes round
vec3 surfWrap = vec3(1.0); // …and the rest of it
vec3 surfSum = vec3(0.0); // …and all that lands on it, that way
vec3 surfLit = vec3(0.0); // where most of the light's from
#endif
// (done once for every lamp there is, nine times in the hall: so only the adding up's in here, and whatever's
// the same for all of them is done once, before (EDGE) or after (BEHIND))
void RE_Direct_Surf(const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
  RE_Direct_Physical(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
  float nl = dot(geometryNormal, directLight.direction);
  float back = saturate(0.35 - dot(directLight.direction, geometryViewDir));
  back *= back * (nl * 0.25 + 0.75);
  #ifdef SURF_LIP
  back += saturate(nl * 0.28 + 0.07); // (the lamp over the table catches it, wherever you stand)
  #endif
  surfBack += directLight.color * back;
  #if SURF_RIM > 1
  // the light goes in and comes out a bit further on: red goes furthest, and further in pale skin
  surfSum += directLight.color * saturate(nl * surfWrap + surfSoft);
  surfLit += directLight.direction * directLight.color.g;
  #endif
}
#undef RE_Direct
#define RE_Direct RE_Direct_Surf
#endif
`;
const WEAR = `
#ifdef SURF_GRAIN
if (uSurf.z > 0.0 && reflectivity > 0.5) surfWear(diffuseColor.rgb, roughnessFactor);
#endif
`;
// (beaten and buffed by hand: a mirror that isn't quite flat. The same sums as a bump map. And a chip's
// pressed, with a rounded edge top and bottom: that's where the light catches it, on every one in a stack)
const WAVES = `
#if defined(SURF_GRAIN) && !defined(SURF_LOOSE)
{
  vec3 surfX = dFdx(vViewPosition), surfY = dFdy(vViewPosition);
  vec3 surfR = cross(normal, surfY);
  float surfDet = -dot(surfX, surfR) * faceDirection;
  surfR = surfDet * normal - dFdx(surfHeight) * surfR - dFdy(surfHeight) * cross(surfX, normal);
  if (abs(surfDet) > 1e-9) normal = normalize(surfDet < 0.0 ? -surfR : surfR);
}
#endif
#ifdef SURF_LIP
{
  vec2 px = fwidth(vSurfLip.yz);
  float off = fract(vSurfLip.z) - 0.5;
  bool flatSide = vSurfLip.x > 0.5;
  vec2 lip = saturate(vec2(flatSide ? (vSurfLip.y - 0.86) / 0.14 : (abs(off) - 0.28) / 0.22, (0.45 - px.x - px.y) / 0.33));
  lip *= lip * (3.0 - 2.0 * lip);
  surfLip = lip.x * lip.y * uSurf.y;
  if (surfLip > 0.0) normal = normalize(normal + 0.9 * surfLip * normalize(flatSide ? vSurfOut : off < 0.0 ? -vSurfUp : vSurfUp));
}
#endif
`;
const EDGE = `
#ifdef SURF_RIM
{
  float e = 1.0 - saturate(dot(nonPerturbedNormal, normalize(vViewPosition)));
  float e2 = e * e;
  surfEdge = ior * uSurf.y * e2;
  #if SURF_RIM > 1
  // (whoever's right in front of you, near enough to talk to or play against, stands out from the crowd.
  // Not your own hands: those are nearer than anybody)
  vec3 near = saturate(vec3(34.0 - vViewPosition.z, vViewPosition.z - 5.0, 12.0 - abs(vViewPosition.x)) * vec3(0.05, 0.33333, 0.125));
  near *= near * (3.0 - 2.0 * near);
  surfEdge *= e2 * (1.0 + 0.9 * near.x * near.y * near.z);
  surfPale = smoothstep(0.05, 0.42, dot(material.diffuseColor, vec3(0.3, 0.55, 0.15)));
  surfSoft = surfSkin * (vec3(0.18, 0.115, 0.083) + vec3(0.033, -0.008, -0.026) * surfPale);
  surfWrap = 1.0 - surfSoft;
  #elif !defined(SURF_SOFT)
  surfEdge *= e; // (glass has a wide one: it bends the light round)
  #endif
  #ifdef SURF_LIP
  surfEdge += 0.5 * ior * surfLip;
  #endif
}
#endif
`;
// (radiance, iblIrradiance: what three's just looked up in the room's reflections. On the very edge of a
// thing what it mirrors is what's behind it, so that's the light behind it, for nothing)
const BEHIND = `
#ifdef SURF_RIM
{
  vec3 rim = surfBack;
  #if defined(USE_ENVMAP) && defined(STANDARD) && defined(ENVMAP_TYPE_CUBE_UV)
  rim += radiance * 1.1;
  #if SURF_RIM <= 1 && defined(SURF_SOFT)
  reflectedLight.indirectDiffuse += iblIrradiance * material.diffuseColor * (0.364 * SURF_SOFT * uSurf.x);
  #endif
  #endif
  #if SURF_RIM > 1
  // (what three.js made of the lamps is all in surfSum already, and the bit that went round as well)
  vec3 blood = sqrt(material.diffuseColor) * vec3(0.9, 0.24, 0.1) * (surfThin * (1.0 - 0.4 * surfDeep));
  vec3 lamps = surfSum * BRDF_Lambert(material.diffuseColor) + surfBack * blood * 0.23;
  vec3 room = reflectedLight.indirectDiffuse;
  #if defined(USE_ENVMAP) && defined(STANDARD) && defined(ENVMAP_TYPE_CUBE_UV)
  room += iblIrradiance * blood * 0.07;
  #endif
  // a second shine, tighter than the first: skin's never quite dry
  float oil = pow(saturate(dot(geometryNormal, normalize(surfLit + geometryViewDir * (length(surfLit) + 0.0001)))), 64.0);
  reflectedLight.directSpecular += vec3(1.0, 0.94, 0.86) * (step(1.5, uSurf.w) * surfSkin * (0.038 - 0.011 * surfPale) * max(dot(geometryNormal, surfLit), 0.0) * oil);
  // …and where the lamps don't reach, or it's thin, what's left has been through you: warm
  float lit = smoothstep(0.05, 0.6, lamps.r / (lamps.r + room.r + 0.0001));
  vec3 warm = 1.0 + (vec3(0.12, -0.12, -0.24) - vec3(0.0, 0.08, 0.14) * surfPale) * (surfSkin * surfDeep * saturate(0.55 * (1.0 - lit + surfThin)));
  reflectedLight.directDiffuse = lamps * warm;
  reflectedLight.indirectDiffuse = room * warm;
  #endif
  rim *= surfEdge * RECIPROCAL_PI * (0.4 + 0.5 * material.diffuseColor);
  reflectedLight.indirectSpecular += rim / (1.0 + 2.6 * max(rim.r, max(rim.g, rim.b))); // (an edge of light, never an outline)
}
#endif
`;

// what everybody's shader looks at. (A plain object, not one of three's: then it isn't copied for every
// material, and turning it turns them all)
const uSurf = { x: 0, y: 0, z: 0, w: 0 };
const on = { skin: true, rim: true, wear: true };
function set() {
  const q = quality();
  uSurf.x = q && on.skin ? 1 : 0;
  uSurf.y = q && on.rim ? 1 : 0;
  uSurf.z = q && on.wear ? 1 : 0;
  uSurf.w = q;
}
onQuality(set);

// Three.js writes its sums for a lamp out once for every lamp: eight times in the hall, in every shader there is,
// and that was most of what a new player's computer sat making. So here it's a real loop round one lamp, the very
// same sums in the same order. (How many times round is something the compiler can't count beforehand, on
// purpose: it'd write them all out again. Lamps with shadows of their own stay three's: those can't be looped)
function oneLamp() {
  const C = THREE.ShaderChunk, src = C.lights_fragment_begin;
  const was = '#if ( NUM_POINT_LIGHTS > 0 ) && defined( RE_Direct )';
  const from = src.indexOf(was), to = src.indexOf('#pragma unroll_loop_end', from);
  const loop = src
    .slice(from + was.length, to)
    .replace('#pragma unroll_loop_start', 'int lampsHere = int( min( float( NUM_POINT_LIGHTS ) + abs( geometryPosition.x ), float( NUM_POINT_LIGHTS ) ) );')
    .replace('i < NUM_POINT_LIGHTS', 'i < lampsHere')
    .replace(/#if defined\( USE_SHADOWMAP \)[\s\S]*?#endif/g, '');
  if (from < 0 || to < 0 || !loop.includes('i < lampsHere') || !loop.includes('int lampsHere') || loop.includes('#')) return console.warn("🖐️ three.js has changed its lamps: they're written out one by one again");
  C.lights_fragment_begin = `${src.slice(0, from)}#if ( NUM_POINT_LIGHTS > 2 ) && ( NUM_POINT_LIGHT_SHADOWS < 1 ) && defined( RE_Direct )\n${loop}\n#elif ( NUM_POINT_LIGHTS > 0 ) && defined( RE_Direct )${src.slice(from + was.length)}`;
}

const std = THREE.ShaderLib?.physical; // (what three calls the standard one; not there in the checks' cardboard three)
if (std) {
  const after = (src, tag, code) => {
    const at = `#include <${tag}>`;
    if (!src.includes(at)) console.warn(`🖐️ no ${tag} in three's shader`);
    return src.replace(at, () => `${at}\n${code}`);
  };
  std.uniforms.uSurf = { value: uSurf };
  std.uniforms.reflectivity = { value: 0 };
  std.uniforms.refractionRatio = { value: 1 };
  std.uniforms.ior = { value: 1 };
  std.vertexShader = after(after(GRAINY + std.vertexShader, 'clipping_planes_pars_vertex', VERT_PARS), 'project_vertex', VERT);
  let s = GRAINY + std.fragmentShader;
  s = after(s, 'lights_physical_pars_fragment', FRAG_PARS);
  s = after(s, 'metalnessmap_fragment', WEAR);
  s = after(s, 'normal_fragment_maps', WAVES);
  s = after(s, 'lights_physical_fragment', EDGE);
  std.fragmentShader = after(s, 'aomap_fragment', BEHIND);
  oneLamp();

  // (three sends these three along with every material's reflections, for shaders older than this one.
  // A standard material hasn't got them: so they're ours. Which kind: what it's been told, or a good guess)
  const P = THREE.MeshStandardMaterial.prototype;
  Object.defineProperty(P, 'reflectivity', {
    configurable: true,
    get() {
      return this.surfKind ?? (this.map ? 0 : this.metalness > 0.8 && this.roughness < 0.6 ? NUMBER.metal : this.transparent && this.roughness < 0.13 && this.opacity < 0.98 ? NUMBER.glass : 0);
    },
    set(v) {
      this.surfKind = v;
    },
  });
  P.refractionRatio = 1;
  P.ior = 1;
  // …and a copy's made of the same stuff (the rooms' furniture, the merged people, what's in your hand)
  const { copy } = P;
  P.copy = function (m) {
    copy.call(this, m);
    if (this.isMeshPhysicalMaterial || m.isMeshPhysicalMaterial) return this;
    for (const k of ['surfKind', 'refractionRatio', 'ior']) if (Object.hasOwn(m, k)) this[k] = m[k];
    for (const k of ['SURF', 'SURF_NONE', 'SURF_LOOSE', 'SURF_RIM', 'SURF_SOFT']) if (m.defines?.[k] !== undefined) this.defines[k] = m.defines[k];
    return this;
  };
}

/**
 * What a material is: kind (KINDS; null: leave that), much: how worn. rim: how strong an edge the light
 * behind it gives it (0: none), people: true, the one in front of you more than the rest. soft: how much
 * light comes through it (a bottle). map: it has a picture and no bumps, but wears out all the same.
 * loose: a chip (clay() below), it gets about: its wear goes with it, not with where it's lying.
 * 'none' is for a material with a customProgramCacheKey of its own: it never wears, so none of that's in its shader.
 * (All but kind and much are a shader of their own: say so when the thing's made, never later.) → the material
 */
export function surface(m, kind, { much = 1, rim = 0, people = false, soft = 0, map = false, loose = false } = {}) {
  if (m.isMeshPhysicalMaterial) return m;
  if (kind) (m.surfKind = NUMBER[kind]), (m.refractionRatio = much);
  const d = (m.defines ??= {});
  if (kind === 'none') d.SURF_NONE = 1;
  if (map) d.SURF = 1;
  if (loose) d.SURF_LOOSE = 1;
  if (rim) (m.ior = rim), (d.SURF_RIM = people ? 2 : 1);
  if (soft) d.SURF_SOFT = soft.toFixed(2);
  return m;
}

/**
 * What every chip in the casino's made of: scuffed, thumbed, and a rounded edge the lamps catch. One finish
 * for all of them, so one shader: the one you lay is drawn like the stacks that stood there when you came
 * in, and nothing's made on the frame you bet. (Gold ones too. A chip of your own? Say clay(), nothing else)
 */
export const clay = (o) => surface(new THREE.MeshStandardMaterial(o), 'clay', { map: true, loose: true, rim: 0.9 });

if (typeof window !== 'undefined') {
  const turn = (k) => (yes = !on[k]) => ((on[k] = !!yes), set(), { ...on });
  (window.casino ??= {}).surface = {
    skin: turn('skin'),
    rim: turn('rim'),
    wear: turn('wear'),
    all: (yes = true) => ((on.skin = on.rim = on.wear = !!yes), set(), { ...on }),
    state: () => ({ ...on, quality: quality(), sent: { ...uSurf } }),
  };
}
