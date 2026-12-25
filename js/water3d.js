// ⛲ The fountain, in the middle of the avenue in off the Strip: a round basin of black marble and brass, two
// bowls over it with the water coming down off them in sheets, eight jets in from the brim, koi, a few hundred
// other people's lucky chips on the bottom, and the casino's golden goat on top. Toss one in yourself: it's a
// dollar, and that's all it is.
//
// - Where it stands and how big it is: floorplan.js FOUNTAIN. The stone, the brass and the goat are built into
//   the hall's own kit (buildFountain(), called by hall3d.js), so all that is one draw more than there was.
// - The water's one flat disc. Everything you see through it (the mosaic, the wall, the koi, the chips) is worked
//   out where your eye's line, bent by the wave it goes in through, lands on the bottom. The waves are a few long
//   swells, bent out of shape by noise3d.js, and rings where the jets come down.
// - The light on the bottom is the light those same waves really gather (how much they squeeze it together
//   where it lands), so the bright net moves in step with the water over it. The same net, gone faint, is on
//   the undersides of the bowls, the brim, the columns near by and the stone round the basin.
// - What it reflects is reflect3d.js's: a real mirror close by, the casino's reflection map when it isn't.
// - quality.js: 2 all of it · 1 no mirror, simpler light · 0 still water with a painted shine.

import * as THREE from 'three';
import { FLOOR, frameHooks, here, world } from './world.js';
import { FOUNTAIN, atriumColumns, ATRIUM_COLUMN, rotundaColumns, ROTUNDA } from './floorplan.js';
import { evenShine, tileUV, finish } from './decor3d.js';
import { NOISE } from './noise3d.js';
import { quality, onQuality } from './quality.js';
import { SHOWN, lying, prime, reflections, reflects, startReflections } from './reflect3d.js';
import { reflectHerds } from './crowd3d.js';
import { addProp, hitSphere } from './props3d.js';

const F = FOUNTAIN;
const TAU = Math.PI * 2;
const JETS = 8;
const LAND = 7.3; // how far from the middle the jets come down
const KOI = 5;
const MINE = 6; // the chips you've thrown in that still lie where they fell
const Y = FLOOR + F.water; // the water
const STONE = FLOOR + 0.235; // the polished stone round it (a finger over the avenue's, and its gold edges)
const GLOSS = STONE + 0.07; // …and the shine on it, where you see everything standing on its head
const STAR = [[14, 19.8, 0.1], [14.2, 17.4, 0.075]]; // the points of the cream star let into it, big and small in turn: from, to, half as wide (an angle)
const POINTS = 16;
const HOOPS = [[13.4, 0.13], [F.stone - 0.5, 0.3]]; // …and its gold rings: how far out, half as wide
const num = (v) => v.toFixed(4);

// ---------- 🌊 the waves, and the light they gather ----------
const WAVES = /* glsl */ `
uniform float uTime;
uniform float uLevel;
// six long swells crossing: which way and how tight (xy), how fast (z), how high (w)
const vec4 SWELL[6] = vec4[6](
  vec4(1.31, 0.42, 1.10, 0.052), vec4(-0.58, 1.52, -1.32, 0.046), vec4(-1.72, -0.94, 1.52, 0.034),
  vec4(0.86, -2.18, 1.76, 0.027), vec4(2.45, 1.36, -1.98, 0.020), vec4(-2.62, 1.88, 2.24, 0.015));
// how steep the water is at p, and how it curves (xx, xy, yy)
void swell(vec2 p, out vec2 slope, out vec3 curve) {
  slope = vec2(0.0);
  curve = vec3(0.0);
  for (int i = 0; i < 6; i++) {
    vec4 w = SWELL[i];
    float a = dot(p, w.xy) + uTime * w.z + float(i) * 1.7;
    slope += w.xy * (w.w * cos(a));
    curve -= vec3(w.x * w.x, w.x * w.y, w.y * w.y) * (w.w * sin(a));
  }
}
// (no two bits of water the same: the swells run crooked)
vec2 crooked(vec2 p) {
  return p + 1.5 * vec2(noise2(p * 0.31 + uTime * 0.07), noise2(p * 0.31 + vec2(31.0, 17.0) - uTime * 0.06));
}
// the light that's come down through the water to q, deep under it: 1 is what it'd be with no waves. Where
// the waves fold it over on itself it's a bright line, and red and blue don't fold in quite the same place
vec3 net(vec2 q, float deep) {
  if (uLevel < 0.5) return vec3(1.0);
  vec2 g;
  vec3 c;
  q = crooked(q);
  if (uLevel > 1.5) {
    swell(q, g, c);
    q += g * deep;
  }
  swell(q, g, c);
  vec3 d = deep * vec3(1.62, 1.7, 1.78);
  vec3 squeeze = abs((1.0 + d * c.x) * (1.0 + d * c.z) - d * d * c.y * c.y);
  return min(0.46 / (squeeze + 0.10), vec3(3.6));
}`;

// ---------- the pool ----------
const POOL_VERT = /* glsl */ `
#include <fog_pars_vertex>
attribute vec2 aPool; // how deep it is here, and which (0 the basin, 1 a bowl)
varying vec3 vAt;
varying vec2 vPool;
void main() {
  vAt = (modelMatrix * vec4(position, 1.0)).xyz;
  vPool = aPool;
  vec4 mvPosition = viewMatrix * vec4(vAt, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const POOL_FRAG = /* glsl */ `
#include <common>
#include <fog_pars_fragment>
#include <cube_uv_reflection_fragment>
${NOISE}
${WAVES}
${SHOWN}
uniform vec3 uMid;
uniform sampler2D envMap;
uniform sampler2D uMirror;
uniform mat4 uFind;
uniform float uSeen;
uniform float uNet;
uniform vec4 uDrop[4];   // where a chip went in (xy), when (z), how hard (w)
uniform vec4 uKoi[${KOI}];    // where they are (xy), which way they're going (zw)
uniform vec4 uMine[${MINE}];   // your own chips: where (xy), when they got there (z), turned (w)
varying vec3 vAt;
varying vec2 vPool;

const float R = ${num(F.in)};
const float DEEP = ${num(F.water - F.bed)};
const float DRUM = ${num(F.drum)};

vec2 fold(vec2 p, float n, out float slice) { // (the same thing n times round: just the nearest of them)
  float a = atan(p.y, p.x);
  float s = ${num(TAU)} / n;
  slice = floor(a / s + 0.5);
  a -= slice * s;
  return length(p) * vec2(cos(a), sin(a));
}
// the rings round everything that falls in: added to how steep the water is
vec2 rings(vec2 p, out float foam) {
  vec2 g = vec2(0.0);
  float r = length(p);
  vec2 out_ = p / max(r, 0.01);
  foam = 0.0;
  // the jets, all the way round
  float slice;
  fold(p, ${num(JETS)}, slice);
  for (int i = -1; i <= 1; i++) {
    float s = mod(slice + float(i) + ${num(JETS)}, ${num(JETS)});
    float a = s * ${num(TAU / JETS)};
    vec2 to = p - ${num(LAND)} * vec2(cos(a), sin(a));
    float d = length(to);
    g += to / max(d, 0.05) * cos(d * 7.0 - uTime * 11.0 + s * 2.1) * 0.30 * exp(-d * 1.05);
    foam += smoothstep(1.15, 0.05, d);
  }
  // the sheet off the big bowl
  float d = abs(r - ${num(F.bowls[0][0] + 0.62)});
  g += out_ * cos((r - 6.0) * 6.0 - uTime * 9.0 + noise2(p * 1.4) * 5.0) * 0.17 * exp(-d * 1.2);
  foam += 0.9 * smoothstep(0.85, 0.0, d);
  // and whatever's been thrown in
  for (int i = 0; i < 4; i++) {
    float age = uTime - uDrop[i].z;
    if (age < 0.0 || age > 5.0) continue;
    vec2 to = p - uDrop[i].xy;
    float l = length(to);
    float e = l - age * 3.6;
    g += to / max(l, 0.05) * cos(e * 5.5) * exp(-e * e * 0.7 - age * 0.85) * 0.42 * uDrop[i].w;
  }
  return g;
}

vec3 stone(vec2 p) { // black marble, gold in its veins
  float v = noise2(p * 0.9 + 2.3 * noise2(p * 0.7));
  float vein = smoothstep(0.035, 0.0, abs(v - 0.5));
  return mix(vec3(0.012, 0.011, 0.014) + 0.012 * v, vec3(0.42, 0.27, 0.10), vein * 0.55);
}
// the bottom: little glass tiles laid in rings, a gold sun in the middle of midnight blue
vec3 mosaic(vec2 p, float far, out float gold) {
  float r = length(p);
  float row = floor(r / 0.42);
  float n = max(6.0, floor(${num(TAU)} * (row + 0.5)));
  float a = (atan(p.y, p.x) / ${num(TAU)} + 0.5) * n + row * 0.5;
  vec2 t = vec2(fract(a), fract(r / 0.42));
  float h = nCell(ivec3(int(floor(a)), int(row), 3));
  float ray = abs(fract(atan(p.y, p.x) / ${num(TAU)} * 16.0) - 0.5) * 2.0;
  float sun = smoothstep(0.0, 0.06, ray - 0.12 - (r - 3.0) / 6.2) * step(3.0, r) * step(r, 8.4);
  float band = step(8.8, r) * step(r, 9.3);
  gold = max(sun, band) * (0.75 + 0.25 * h);
  vec3 c = mix(vec3(0.004, 0.045, 0.085), vec3(0.008, 0.135, 0.150), h);
  c = mix(c, vec3(0.44, 0.215, 0.040), gold);
  c = mix(c, vec3(0.24, 0.20, 0.14), step(9.3, r) * (0.5 + 0.5 * h));
  vec2 e = min(t, 1.0 - t);
  float grout = smoothstep(0.02, 0.10, min(e.x, e.y));
  return c * mix(1.0, 0.45 + 0.55 * grout, far);
}
// what everybody else has thrown in (casino chips and gold dollars), and yours on top
vec4 chip(vec2 d, float h, float r) {
  float l = length(d);
  float on = smoothstep(r, r - 0.05, l);
  if (on <= 0.0) return vec4(0.0);
  vec3 c = h < 0.42 ? vec3(0.62, 0.32, 0.06) : h < 0.50 ? vec3(0.40, 0.40, 0.43) : h < 0.70 ? vec3(0.55, 0.03, 0.04) : h < 0.82 ? vec3(0.03, 0.30, 0.10) : h < 0.92 ? vec3(0.04, 0.07, 0.42) : vec3(0.02);
  float rim = smoothstep(r * 0.62, r * 0.70, l);
  float spots = step(0.0, sin(atan(d.y, d.x) * 6.0 + h * 40.0));
  c = h < 0.50 ? c * mix(1.1, 0.6, rim) : mix(c, vec3(0.62), rim * spots * 0.85);
  return vec4(c * (0.75 + 0.5 * fract(h * 17.0)), on);
}
vec4 chips(vec2 p) {
  vec4 out_ = vec4(0.0);
  for (int k = 0; k < 2; k++) { // (two lots of them, one over the other)
    vec2 q = p / 0.86 + float(k) * vec2(0.37, 0.61);
    ivec2 i = ivec2(floor(q));
    float h = nCell(ivec3(i, 11 + k));
    if (h > 0.20) continue;
    vec2 at = 0.5 + 0.17 * (vec2(nCell(ivec3(i, 21 + k)), nCell(ivec3(i, 31 + k))) * 2.0 - 1.0);
    vec4 c = chip((fract(q) - at) * 0.86, nCell(ivec3(i, 41 + k)), 0.27);
    out_ = mix(out_, vec4(c.rgb, 1.0), c.a);
  }
  for (int i = 0; i < ${MINE}; i++) {
    if (uMine[i].z < 0.0 || uTime < uMine[i].z) continue;
    vec4 c = chip(p - uMine[i].xy, uMine[i].w, 0.33);
    out_ = mix(out_, vec4(c.rgb * 1.35, 1.0), c.a);
  }
  return out_;
}
// 🐟 five koi, going round and round
vec4 koi(vec2 p) {
  vec4 out_ = vec4(0.0);
  for (int i = 0; i < ${KOI}; i++) {
    vec2 d = p - uKoi[i].xy;
    if (dot(d, d) > 4.0) continue;
    vec2 u = vec2(dot(d, uKoi[i].zw), dot(d, vec2(-uKoi[i].w, uKoi[i].z)));
    float f = float(i);
    u.y += 0.13 * sin(u.x * 2.6 + uTime * (4.6 + f * 0.4)) * smoothstep(0.7, -1.5, u.x);
    // nose at +1.25, the tail's root at -1.0, and the tail behind it
    float x = (u.x + 1.0) / 2.25;
    float body = 0.36 * sqrt(max(0.0, 1.0 - x)) * smoothstep(-0.12, 0.62, x) * 1.35;
    float tail = u.x < -0.8 && u.x > -1.62 ? 0.10 + 0.36 * (-0.8 - u.x) : 0.0;
    float fin = 0.62 * smoothstep(0.30, 0.0, abs(u.x - 0.42 + abs(u.y) * 0.55));
    float w = max(body, tail);
    float on = smoothstep(0.05, -0.03, abs(u.y) - w);
    float soft_ = smoothstep(0.06, -0.05, abs(u.y) - fin) * 0.45;
    float patch_ = noise2(u * vec2(2.1, 2.6) + f * 7.3);
    vec3 c = mix(vec3(0.92, 0.86, 0.78), vec3(0.95, 0.22, 0.02), smoothstep(0.42, 0.50, patch_ + (f < 2.0 ? 0.25 : 0.0)));
    if (i == 3) c = mix(c, vec3(0.02), smoothstep(0.56, 0.62, noise2(u * 3.1 + 40.0)));
    if (i == 4) c = vec3(0.95, 0.60, 0.10); // (the house's own: solid gold, near enough)
    c *= 0.62 + 0.55 * sqrt(max(0.0, 1.0 - pow(abs(u.y) / max(w, 0.05), 2.0)));
    out_ = mix(out_, vec4(c, 1.0), max(on, soft_ * (1.0 - on)));
  }
  return out_;
}
// eight lamps let into the wall under the water: how much of them gets to p
float underLamps(vec2 p) {
  float s;
  vec2 q = fold(p, ${num(JETS)}, s) - vec2(R - 0.15, 0.0);
  return 1.5 / (1.0 + 1.6 * dot(q, q));
}

vec3 around(vec3 dir, float rough) { // the casino, without the mirror
#ifdef ENVMAP_TYPE_CUBE_UV
  return textureCubeUV(envMap, dir, rough).rgb;
#else
  return mix(vec3(0.10, 0.05, 0.03), vec3(0.95, 0.66, 0.36), smoothstep(0.2, 0.95, dir.y));
#endif
}

void main() {
  vec3 eye = vAt - cameraPosition;
  float far = length(eye);
  vec3 look = eye / far;
  vec2 p = vAt.xz - uMid.xz;
  bool bowl = vPool.y > 0.5;
  float near_ = smoothstep(70.0, 25.0, far); // (what's too small to see from over there isn't there)

  // the water's surface
  vec2 g = vec2(0.0);
  vec2 lean = vec2(0.0); // (…without the small stuff: which way it leans, for the mirror)
  vec2 bent = p;
  float foam = 0.0;
  float froth = 0.0;
  if (uLevel > 0.5) {
    vec2 slope;
    vec3 curve;
    bent = crooked(p);
    swell(bent, slope, curve);
    g = lean = slope * 1.15;
    if (!bowl) {
      vec2 ring = rings(p, foam);
      g += ring;
      lean += ring * 0.45;
    }
    // (and the small stuff on top, straight out of the noise)
    float n0 = noise2(p * 3.1 + uTime * 0.9);
    g += near_ * 0.13 * vec2(noise2(p * 3.1 + vec2(0.23, 0.0) + uTime * 0.9) - n0, noise2(p * 3.1 + vec2(0.0, 0.23) + uTime * 0.9) - n0) / 0.23;
    g *= mix(0.45, 1.0, near_); // (a long way off the waves run together)
  }
  vec3 n = normalize(vec3(-g.x, 1.0, -g.y));
  float facing = clamp(dot(-look, n), 0.0, 1.0);
  float shine = 0.055 + 0.945 * pow(1.0 - facing, 3.0);

  // through it, to whatever's down there
  vec3 in_ = refract(look, n, 0.752);
  if (dot(in_, in_) < 0.1) in_ = vec3(0.0, -1.0, 0.0);
  vec3 c;
  if (bowl) {
    vec2 q = p + in_.xz * (vPool.x / max(-in_.y, 0.2));
    c = vec3(0.60, 0.35, 0.10) * (0.10 + 0.34 * net(q * 1.4, 1.6) * uNet + 0.16 * (1.0 - uNet));
  } else {
    float down = DEEP / max(-in_.y, 0.15);
    // (out to the wall, or in to the drum, before it gets to the bottom?)
    vec2 d = in_.xz;
    float A = max(dot(d, d), 1e-5), B = dot(p, d);
    float wall = (-B + sqrt(max(B * B - A * (dot(p, p) - R * R), 0.0))) / A;
    float D = B * B - A * (dot(p, p) - DRUM * DRUM);
    float drum = D > 0.0 && B < 0.0 ? (-B - sqrt(D)) / A : 1e4;
    float t = min(down, min(wall, drum));
    vec2 q = p + d * t;
    float under = -in_.y * t; // (how far under the water that is)
    float lamps = underLamps(q);
    vec3 light = net(q, 2.1);
    light = mix(vec3(0.85), light, uNet);
    if (t >= down - 1e-4) {
      float gold;
      c = mosaic(q, near_, gold);
      vec4 k = near_ > 0.02 ? chips(q) : vec4(0.0);
      // (a chip's shadow, a finger to one side of it)
      c *= 1.0 - 0.55 * near_ * chips(q + vec2(0.07, 0.05)).a;
      c = mix(c, k.rgb, k.a * near_);
      float shade = koi(q - vec2(0.45, 0.35)).a;
      light *= 1.0 - 0.6 * shade;
      light *= mix(0.45, 1.0, smoothstep(DRUM, DRUM + 3.2, length(q))); // (the bowls keep the light off the middle)
      c *= 0.10 + 0.95 * light * vec3(1.0, 0.95, 0.84) + lamps * vec3(1.0, 0.72, 0.42) * 1.1;
      c += max(light - 1.0, 0.0) * vec3(0.060, 0.062, 0.044); // (the net itself: it's as bright on dark tiles as it is on gold)
      c += gold * pow(max(light.g - 1.1, 0.0), 1.5) * vec3(0.30, 0.19, 0.06); // (gold leaf winks)
    } else {
      float a = atan(q.y, q.x) * (t == drum ? DRUM : R);
      c = stone(vec2(a, under) * 0.8);
      float line = smoothstep(0.09, 0.05, abs(under - 0.75));
      c = mix(c, vec3(0.62, 0.38, 0.12), line);
      light = mix(vec3(0.9), net(vec2(a, under * 1.8), 1.5), uNet);
      c *= 0.25 + 1.15 * light + lamps * vec3(1.0, 0.72, 0.42) * 1.8;
    }
    // the fish are between you and that
    float mid_ = 1.25 / max(-in_.y, 0.15);
    if (mid_ < t) {
      vec2 at = p + d * mid_;
      vec4 k = koi(at);
      if (k.a > 0.0) {
        vec3 l = mix(vec3(0.9), net(at, 1.2), uNet);
        c = mix(c, k.rgb * (0.30 + 0.50 * l + underLamps(at) * vec3(0.8, 0.55, 0.30)), k.a * 0.96);
      }
    }
    // (water's a bit green: the further you look through it, the more)
    c = mix(vec3(0.004, 0.050, 0.058), c, exp(-t * vec3(0.150, 0.045, 0.040)));
    c += lamps * 0.05 * vec3(0.55, 0.62, 0.42);
  }
  c *= 1.0 - shine;

  // and off it: the chandelier, always, and the casino round it if there's no mirror to show it properly
  vec3 off_ = reflect(look, n);
  off_.y = abs(off_.y);
  float seen = bowl ? 0.0 : uSeen;
  if (uLevel > 0.5) {
    c += around(off_, 0.12) * shine * (1.0 - 0.7 * seen); // (some of the sparkle stays, mirror or not)
    vec3 lamp = normalize(vec3(uMid.x, ${num(FLOOR + 62)}, uMid.z) - vAt);
    float hot = max(dot(off_, lamp), 0.0);
    c += vec3(1.0, 0.82, 0.55) * (3.2 * pow(hot, 700.0) + 0.55 * pow(hot, 60.0)) * (0.25 + shine);
    // white water, where it's coming down: soft, and gone to nothing at its edges (the two layers of it are
    // turned, and the small one's pushed about by the big one, or you'd see the squares noise is made of)
    if (foam > 0.0) {
      float thick = min(foam, 1.0);
      float big = noise2(mat2(0.82, 0.57, -0.57, 0.82) * bent * 3.3 + vec2(0.0, uTime * 1.5));
      float small = noise2(mat2(0.36, -0.93, 0.93, 0.36) * p * 7.1 + big * 2.4 - uTime * 1.9);
      froth = thick * smoothstep(0.28, 0.98, big * 0.55 + small * 0.45 + 0.30 * thick);
      c = mix(c, vec3(0.62, 0.62, 0.56), froth * 0.66);
    }
  } else {
    // (still, and somebody's painted the shine on)
    float bar = smoothstep(0.55, 0.95, noise2(vec2(p.x * 0.55 + p.y * 0.2, 4.0))) * 0.5;
    c += vec3(0.95, 0.66, 0.38) * shine * (0.35 + bar);
  }

  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  if (seen > 0.0) {
    // the mirror, looked up a little way off to the side the wave leans. Straight down it's the koi you see, a
    // few steps off it's the goat (how much is the flat water's to say, mostly: a wave can't blink it off)
    float off = 0.35 + 0.55 * smoothstep(8.0, 40.0, far);
    vec4 at = uFind * vec4(vAt + vec3(lean.x, 0.0, lean.y) * off, 1.0);
    vec3 m = shown(texture2D(uMirror, clamp(at.xy / at.w, 0.002, 0.998)).rgb);
    float k = 0.07 + 0.88 * pow(1.0 - mix(facing, -look.y, 0.7), 1.6);
    k *= seen * (1.0 - 0.7 * froth);
    gl_FragColor.rgb = gl_FragColor.rgb * (1.0 - k * 0.75) + m * k;
  }
  #include <fog_fragment>
}`;

// ---------- the light it throws about ----------
const LIGHT_VERT = /* glsl */ `
attribute vec3 aNet; // where on the net this is (xy), and how strong it is here
varying vec3 vNet;
varying float vFar;
void main() {
  vNet = aNet;
  vec4 at = modelViewMatrix * vec4(position, 1.0);
  vFar = -at.z;
  gl_Position = projectionMatrix * at;
}`;
const LIGHT_FRAG = /* glsl */ `
${NOISE}
${WAVES}
uniform float uNet;
varying vec3 vNet;
varying float vFar;
void main() {
  vec3 l = max(net(vNet.xy, 1.7) - 0.60, 0.0) * 0.62;
  gl_FragColor = vec4(l * vec3(1.0, 0.82, 0.54) * vNet.z * uNet * smoothstep(190.0, 110.0, vFar), 1.0);
}`;

// ---------- the polished stone ----------
const STONE_VERT = /* glsl */ `
varying vec3 vAt;
void main() {
  vAt = position;
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
}`;
const STONE_FRAG = /* glsl */ `
${NOISE}
${WAVES}
${SHOWN}
uniform vec3 uMid;
uniform sampler2D uMirror;
uniform mat4 uFind;
uniform float uSeen;
uniform float uNet;
uniform float uTall; // (the picture's height: how fast its copies get smaller)
varying vec3 vAt;

// the cream star and the gold rings let into the black: 1 on them. (They're not black glass: they stay their own colour)
float inlay(vec2 p, float far) {
  const float slice = ${num(TAU / POINTS)};
  float soft_ = 0.02 + far * 0.001;
  float r = length(p);
  float a = atan(p.y, p.x);
  float i = floor(a / slice + 0.5);
  a -= i * slice;
  vec3 s = mod(i, 2.0) < 0.5 ? vec3(${STAR[0].map(num)}) : vec3(${STAR[1].map(num)});
  vec2 q = vec2(r * cos(a), abs(r * sin(a)));
  vec2 b = mix(s.x, s.y, 0.3) * vec2(cos(s.z), sin(s.z)); // (where it's widest)
  float in_ = b.y * min((q.x - s.x) / (b.x - s.x), (s.y - q.x) / (s.y - b.x)) - q.y;
  in_ = max(in_, max(${HOOPS.map(([r, half]) => `${num(half)} - abs(r - ${num(r)})`).join(', ')}));
  return smoothstep(-soft_, soft_, in_);
}
void main() {
  vec3 eye = cameraPosition - vAt;
  float far = length(eye);
  float facing = eye.y / far;
  vec3 c = vec3(0.0);
  float hide = 0.0; // how much of the stone under it is gone behind the reflection
  if (uSeen > 0.0) {
    // black glass at your feet, sharp enough to count laces in; further off it's softer, and never quite clean
    float worn = noise2(vAt.xz * 0.55) * 0.6 + noise2(vAt.xz * 2.3) * 0.4;
    float away = smoothstep(24.0, 60.0, far);
    float blur = clamp(1.3 * log2(max(far, 24.0) / 24.0) + worn * 0.9 * away, 0.0, 4.0);
    vec4 at = uFind * vec4(vAt, 1.0);
    vec2 uv = at.xy / at.w + (worn - 0.5) * 0.004 * away; // (not a hair out where somebody's stood near you)
    vec2 r = (exp2(blur) - 0.6) * 0.75 / vec2(uTall * 1.78, uTall);
    vec3 m = textureLod(uMirror, uv, blur).rgb * 0.36;
    m += (textureLod(uMirror, uv + r * vec2(0.9, 0.4), blur).rgb + textureLod(uMirror, uv + r * vec2(-0.4, 0.9), blur).rgb
      + textureLod(uMirror, uv - r * vec2(0.9, 0.4), blur).rgb + textureLod(uMirror, uv - r * vec2(-0.4, 0.9), blur).rgb) * 0.16;
    float set_ = inlay(vAt.xz - uMid.xz - eye.xz / eye.y * ${num(GLOSS - STONE - 0.04)}, far);
    float a = (0.50 + 0.42 * pow(1.0 - facing, 2.2)) * (1.0 - 0.14 * worn) * mix(1.0, 0.42, set_) * uSeen;
    hide = mix(0.78 * uSeen, a * 0.8, set_);
    c = shown(m) * a;
  }
  // and the light that gets out over the brim
  float out_ = length(vAt.xz - uMid.xz) - ${num(F.r)};
  float spill = uNet * smoothstep(8.5, 0.3, out_) * smoothstep(130.0, 80.0, far);
  if (spill > 0.0 && uLevel > 0.5) c += max(net((vAt.xz - uMid.xz) * 1.25, 1.4) - 0.66, 0.0) * vec3(1.0, 0.80, 0.50) * spill * 0.15;
  gl_FragColor = vec4(c, hide);
}`;

// ---------- the water that's falling ----------
const FALL_VERT = /* glsl */ `
attribute vec4 aFlow; // how far down it is (x, in time), how far across (y), a sheet or a jet (z), which (w)
varying vec4 vFlow;
varying vec3 vN;
varying vec3 vLook;
void main() {
  vFlow = aFlow;
  vN = normal;
  vLook = position - cameraPosition;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const FALL_FRAG = /* glsl */ `
${NOISE}
uniform float uTime;
uniform float uLevel;
varying vec4 vFlow;
varying vec3 vN;
varying vec3 vLook;
void main() {
  float t = uLevel < 0.5 ? 0.0 : uTime;
  float edge = 1.0 - abs(dot(normalize(vN), normalize(vLook)));
  float a, hot;
  if (vFlow.z < 0.5) {
    // a sheet: glassy as it goes over the lip, ropes and strings by the time it's down
    float n = noise2(vec2(vFlow.y * 2.6 + vFlow.w * 9.0, vFlow.x * 3.2 - t * 3.4));
    float m = noise2(vec2(vFlow.y * 8.5, vFlow.x * 6.0 - t * 5.6 + vFlow.w * 3.0));
    float torn = smoothstep(0.1, 1.0, vFlow.x);
    a = mix(0.20, 0.0, torn) + smoothstep(mix(0.30, 0.48, torn), 0.82, n * 0.62 + m * 0.42) * 0.62;
    a = a * mix(0.75, 1.0, edge) + 0.10 * edge;
    hot = smoothstep(0.66, 0.92, m) * 0.9;
  } else {
    // a jet: a glass rod out of the nozzle, beads where it comes down
    float n = noise2(vec2(vFlow.x * 17.0 - t * 13.0, vFlow.w * 5.0 + vFlow.y * 0.6));
    a = mix(0.42, 0.75 * smoothstep(0.36, 0.62, n), smoothstep(0.30, 0.95, vFlow.x)) * mix(0.35, 1.0, edge * edge);
    hot = smoothstep(0.55, 0.9, n) * 0.6;
  }
  vec3 c = mix(vec3(0.26, 0.28, 0.27), vec3(0.95, 0.82, 0.62), clamp(hot + edge * 0.2, 0.0, 1.0));
  gl_FragColor = vec4(c * a, a * 0.62);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// ---------- the drops ----------
const DROP_VERT = /* glsl */ `
attribute vec4 aDrop; // which way it goes (x), how hard (y), how soon (z), whose (w: a jet's 0, your chip's 1)
uniform float uTime;
uniform float uTall;
uniform vec4 uSplash; // where your chip went in, and when
varying float vA;
void main() {
  float mine = step(0.5, aDrop.w);
  float life = mine > 0.5 ? 1.1 : 0.62;
  float t = mine > 0.5 ? uTime - uSplash.w : fract(uTime / life * (0.8 + 0.4 * aDrop.z) + aDrop.z * 7.0) * life;
  float up = aDrop.y * mix(9.0, 21.0, mine);
  float out_ = mix(1.6, 2.6, mine) * (1.2 - 0.6 * aDrop.y);
  vec3 from = mine > 0.5 ? uSplash.xyz : position;
  vec3 at = from + vec3(cos(aDrop.x) * out_ * t, up * t - 26.0 * t * t, sin(aDrop.x) * out_ * t);
  vA = t < 0.0 || t > life || at.y < ${num(Y - 0.02)} ? 0.0 : 1.0 - 0.5 * t / life;
  vec4 mv = viewMatrix * vec4(at, 1.0);
  gl_Position = vA > 0.0 ? projectionMatrix * mv : vec4(2.0, 2.0, 2.0, 1.0);
  gl_PointSize = clamp(projectionMatrix[1][1] * uTall * 0.5 * mix(0.075, 0.13, mine) * (0.6 + 0.8 * aDrop.z) / max(-mv.z, 0.1) * 2.0, 1.0, 14.0);
}`;
const DROP_FRAG = /* glsl */ `
varying float vA;
void main() {
  vec2 d = gl_PointCoord * 2.0 - 1.0;
  float r = dot(d, d);
  if (r > 1.0) discard;
  float a = vA * (1.0 - r) * 0.8;
  gl_FragColor = vec4(vec3(1.0, 0.93, 0.80) * a, a * 0.6);
}`;

// ---------- 🏗️ the stone, the brass, the goat ----------
/** A profile turned on the spot: [[r, y], …] from the inside bottom up and out (y over the carpet). */
function turned(points, seg = 64) {
  return new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), seg).translate(F.x, FLOOR, F.z);
}
const hoop = (r, y, w, seg = 72) => new THREE.TorusGeometry(r, w, 8, seg).rotateX(Math.PI / 2).translate(F.x, FLOOR + y, F.z);
const flatRing = (r0, r1, y, seg = 96) => new THREE.RingGeometry(r0, r1, seg, 1).rotateX(-Math.PI / 2).translate(F.x, y, F.z);
const round = (a, r) => [F.x + Math.cos(a) * r, F.z + Math.sin(a) * r];
/** The profile of a bowl's underside, from its stem out to its lip. */
const under = ([r, lip]) => [[r * 0.26, lip - 1.7], [r * 0.42, lip - 1.25], [r * 0.7, lip - 0.75], [r * 0.9, lip - 0.36], [r, lip]];

/**
 * Everything of it that doesn't move, into the hall's kit; and what does, into its scene (shaders and all, so
 * they're made behind the curtain with the rest of the hall's).
 * @param goat(kit, M) hall3d.js's golden goat: it stands this one on top
 */
export function buildFountain(scene, kit, mats, { goat }) {
  // (black marble: the limestone's own scan, nearly all the light taken out of it, polished dead flat: at this
  // shine every little square of the scan's bumps would show. The same shader. The floor's is one of its own,
  // so its painted shine can go when there's a real reflection to see in it: tick())
  mats.nero = finish('marble', { color: [0.026, 0.024, 0.028] });
  mats.nero.normalScale.set(0, 0);
  mats.nero.roughnessMap.dispose();
  mats.nero.roughness = 0.13;
  evenShine(mats.nero);
  mats.slab = mats.nero.clone();
  mats.slab.color.multiplyScalar(0.6);
  const nero = (g, key = 'nero') => kit.add(key, tileUV(g, 'marble'));

  // the basin: a step, a waist, a brim you could sit on
  nero(turned([[F.r + 0.1, 0], [F.r + 0.1, 0.55], [F.r - 0.45, 0.8], [F.r - 0.75, 1.2], [F.r - 0.75, 3.1], [F.r - 0.35, 3.5], [F.r, 3.75], [F.r, 4.15], [F.r - 0.12, F.brim], [F.in + 0.12, F.brim], [F.in, F.brim - 0.12], [F.in, F.bed]]));
  kit.add('gold', hoop(F.r - 0.5, 0.95, 0.16));
  kit.add('gold', hoop(F.r - 0.45, 3.42, 0.14));
  kit.add('gold', hoop(F.in + 0.1, F.brim, 0.12));
  kit.add('lamp', hoop(F.r - 0.62, 3.2, 0.07), 0xffc070); // (a line of light tucked under the brim)
  for (let i = 0; i < 24; i++) {
    const a = ((i + 0.5) / 24) * TAU;
    const m = new THREE.Matrix4().makeRotationY(Math.PI / 2 - a).setPosition(...((p) => [p[0], FLOOR, p[1]])(round(a, F.r - 0.72)));
    kit.box('marble', 0.7, 1.9, 0.3, 0, 2.15, 0, undefined, m);
    kit.box('gold', 0.9, 0.16, 0.36, 0, 3.1, 0, undefined, m);
  }
  // a nozzle for every jet, on the brim, tipped in
  for (let i = 0; i < JETS; i++) {
    const a = (i / JETS) * TAU;
    const m = new THREE.Matrix4().makeRotationY(-a).setPosition(...((p) => [p[0], FLOOR, p[1]])(round(a, (F.in + F.r) / 2)));
    kit.add('gold', new THREE.CylinderGeometry(0.3, 0.42, 0.24, 14).translate(0, F.brim + 0.12, 0), undefined, m);
    kit.add('gold', new THREE.CylinderGeometry(0.13, 0.26, 0.75, 12).rotateZ(0.42).translate(-0.12, F.brim + 0.5, 0), undefined, m);
  }
  // the drum in the middle, the stems and the two bowls
  const [big, small] = F.bowls;
  nero(turned([[F.drum, F.bed], [F.drum, 4.7], [F.drum - 0.35, 5.05], [1.55, 5.5], [1.3, 6.6], [big[0] * 0.26, big[1] - 1.7]], 40));
  kit.add('gold', hoop(F.drum - 0.12, 4.86, 0.2, 48));
  kit.add('gold', hoop(1.42, 6.3, 0.2, 32));
  for (const [r, lip] of F.bowls) {
    nero(turned([...under([r, lip]), [r - 0.16, lip + 0.03], [r - 0.3, lip - 0.16], [r - 0.75, lip - 0.42], [0.5, lip - 0.5]], 56));
    kit.add('gold', hoop(r - 0.05, lip + 0.02, 0.13, 64));
    kit.add('gold', hoop(r * 0.7, lip - 0.78, 0.1, 48));
  }
  nero(turned([[1.5, big[1] - 0.5], [1.15, big[1] + 0.5], [0.85, big[1] + 1.6], [small[0] * 0.26, small[1] - 1.7]], 32));
  kit.add('gold', hoop(1.02, big[1] + 0.9, 0.17, 28));
  // …and up there, on a drum of white marble, him
  kit.add('marble', turned([[1.55, small[1] - 0.5], [1.55, F.top - 0.3], [1.4, F.top], [0, F.top]], 32));
  kit.add('gold', hoop(1.56, F.top - 0.22, 0.12, 32));
  goat(kit, new THREE.Matrix4().compose(new THREE.Vector3(F.x, FLOOR + F.top, F.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI), new THREE.Vector3(0.5, 0.5, 0.5)));

  // the stone you walk round it on: black, a cream star let into it, gold round the edges
  nero(flatRing(F.r - 0.3, F.stone, STONE), 'slab');
  for (const [r, w] of HOOPS) kit.add('gold', flatRing(r - w, r + w, STONE + 0.04));
  {
    const p = [];
    for (let i = 0; i < POINTS; i++) {
      const a = (i / POINTS) * TAU;
      const [r0, r1, half] = STAR[i % 2];
      const mid = r0 + (r1 - r0) * 0.3;
      const [A, B, C, D] = [round(a, r0), round(a + half, mid), round(a, r1), round(a - half, mid)];
      for (const [x, z] of [A, B, C, A, C, D]) p.push(x, STONE + 0.04, z);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(p.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array((p.length / 3) * 2).fill(0), 2));
    kit.add('marble', g);
  }
  return new Fountain(scene, mats);
}

// a pile of loose triangles, with what each corner knows about itself
class Heap {
  constructor(...names) {
    this.at = { position: [], normal: [] };
    this.size = { position: 3, normal: 3 };
    for (const [name, n] of names) (this.at[name] = []), (this.size[name] = n);
    this.idx = [];
  }
  /** A sheet of nu × nv squares: fn(u, v) → { position, … } (u and v 0 … 1). */
  sheet(nu, nv, fn) {
    const o = this.at.position.length / 3;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const c = fn(i / nu, j / nv);
      for (const k in this.at) this.at[k].push(...(c[k] ?? [0, 1, 0]));
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const a = o + j * (nu + 1) + i;
      this.idx.push(a, a + 1, a + nu + 1, a + 1, a + nu + 2, a + nu + 1);
    }
  }
  build() {
    const g = new THREE.BufferGeometry();
    for (const k in this.at) g.setAttribute(k, new THREE.Float32BufferAttribute(this.at[k], this.size[k]));
    g.setIndex(this.idx);
    g.computeBoundingSphere();
    return g;
  }
}

/** The basin's water and the bowls'. */
function poolShape() {
  const h = new Heap(['aPool', 2]);
  const disc = (r, y, deep, which, seg) =>
    h.sheet(seg, 6, (u, v) => {
      const [x, z] = round(u * TAU, r * v);
      return { position: [x, y, z], aPool: [deep, which] };
    });
  disc(F.in, Y, F.water - F.bed, 0, 72);
  for (const [r, lip] of F.bowls) disc(r - 0.12, FLOOR + lip - 0.02, 0.45, 1, 40);
  return h.build();
}
/** The sheets off the bowls and the jets off the brim. */
function fallShape() {
  const h = new Heap(['aFlow', 4]);
  const [big, small] = F.bowls;
  const curtain = (r, y0, y1, which) =>
    h.sheet(72, 12, (u, v) => {
      const a = u * TAU;
      const [x, z] = round(a, r + 0.72 * v);
      return { position: [x, FLOOR + y0 - (y0 - y1) * v * v, z], normal: [Math.cos(a), 0.15, Math.sin(a)], aFlow: [v, Math.abs(u - 0.5) * 2 * r * 3, 0, which] };
    });
  curtain(big[0], big[1], F.water, 0);
  curtain(small[0], small[1], big[1], 1);
  const from = (F.in + F.r) / 2 - 0.3;
  for (let i = 0; i < JETS; i++) {
    const a = (i / JETS) * TAU;
    h.sheet(6, 26, (u, v) => {
      const b = u * TAU;
      const w = 0.075 + 0.075 * v;
      const [x, z] = round(a, from + (LAND - from) * v + Math.cos(b) * w);
      const y = F.brim + 0.8 + (F.water - F.brim - 0.8) * v + 4 * 4.4 * v * (1 - v);
      const s = Math.sin(b) * w;
      return { position: [x - Math.sin(a) * s, FLOOR + y + Math.cos(b) * w * 0.5, z + Math.cos(a) * s], normal: [Math.cos(a) * Math.cos(b) - Math.sin(a) * Math.sin(b), Math.cos(b) * 0.5, Math.sin(a) * Math.cos(b) + Math.cos(a) * Math.sin(b)], aFlow: [v, b, 1, i] };
    });
  }
  return h.build();
}
/** Everything near enough for the water to throw its light on: a skin a finger over it. */
function lightShape() {
  const h = new Heap(['aNet', 3]);
  const skin = (points, seg, off, k, by = 1) => {
    const n = points.length - 1;
    h.sheet(seg, n, (u, v) => {
      const [r, y] = points[Math.round(v * n)];
      const a = u * TAU;
      const [x, z] = round(a, r + off);
      const [q, w] = [Math.cos(a), Math.sin(a)].map((c) => c * (r + y * 0.6) * by);
      return { position: [x, FLOOR + y - off, z], normal: [0, -1, 0], aNet: [q, w, typeof k === 'function' ? k(v) : k] };
    });
  };
  const [big, small] = F.bowls;
  skin(under(big), 56, 0.04, 0.85);
  skin(under(small), 40, 0.04, 0.3, 1.6);
  skin([[F.drum, F.water], [F.drum, 4.2], [F.drum, 4.66]], 40, 0.04, (v) => 0.45 * (1 - v), 1.4);
  // the brim's inside, over the water
  h.sheet(72, 1, (u, v) => {
    const [x, z] = round(u * TAU, F.in - 0.04);
    return { position: [x, Y + v * (F.brim - F.water - 0.1), z], aNet: [u * TAU * F.in, v, 0.6 - 0.4 * v] };
  });
  // the two columns on the way in, on the sides that face the water, and the rotunda's two
  const fade = (y) => Math.min(1, (y - 3) / 5) * Math.max(0, 1 - (y - 3) / 32);
  const up = (v) => 3.1 + v * 32;
  for (const [cx, cz] of atriumColumns()) {
    if (Math.hypot(cx - F.x, cz - F.z) > 45) continue;
    const w = ATRIUM_COLUMN;
    const [sx, sz] = [Math.sign(F.x - cx), Math.sign(F.z - cz)];
    for (const [flip, k] of [[false, 0.34], [true, 0.3]])
      h.sheet(4, 12, (u, v) => {
        const s = (u * 2 - 1) * w;
        const at = flip ? [cx + sx * (w + 0.05), cz + s] : [cx + s, cz + sz * (w + 0.05)];
        return { position: [at[0], FLOOR + up(v), at[1]], aNet: [s * 1.5 + cx, up(v) * 1.1, k * fade(up(v))] };
      });
  }
  for (const [cx, cz] of rotundaColumns()) {
    if (Math.hypot(cx - F.x, cz - F.z) > 45) continue;
    const to = Math.atan2(F.z - cz, F.x - cx);
    const top = 78 - 8 - FLOOR;
    h.sheet(12, 12, (u, v) => {
      const a = to + (u - 0.5) * 2.6;
      const y = up(v);
      const r = ROTUNDA.column * (1 - 0.12 * ((y - 3.2) / (top - 10.2))) + 0.07;
      return { position: [cx + Math.cos(a) * r, FLOOR + y, cz + Math.sin(a) * r], aNet: [a * r * 1.5 + cx, y * 1.1, 0.3 * fade(y) * Math.cos((u - 0.5) * 2.6)] };
    });
  }
  return h.build();
}
/** The fountain's own stone: what the mirror shows in it. (The avenue's left alone: pale stone only goes grey.) */
function stoneShape() {
  const h = new Heap();
  h.sheet(96, 2, (u, v) => {
    const [x, z] = round(u * TAU, F.r + 0.1 + v * (F.stone - F.r - 0.1));
    return { position: [x, GLOSS, z] };
  });
  return h.build();
}

/** What moves: the water, the light, the splashes. One clock for all of it. */
class Fountain {
  constructor(scene, mats) {
    const V = (n) => Array.from({ length: n }, () => new THREE.Vector4(0, 0, -1e3, 0));
    const u = (this.u = {
      uTime: { value: 0 }, uLevel: { value: quality() }, uNet: { value: 1 }, uTall: { value: 1080 }, uMid: { value: new THREE.Vector3(F.x, Y, F.z) },
      uDrop: { value: V(4) }, uKoi: { value: V(KOI) }, uMine: { value: V(MINE) }, uSplash: { value: new THREE.Vector4(0, 0, 0, -1e3) },
    });
    // (round the outside of a circle, not cutting its corners)
    const about = (r, n = 20) => Array.from({ length: n }, (_, i) => round((i / n) * TAU, r / Math.cos(Math.PI / n)));
    const water = lying({
      name: 'water', y: Y, k: 0.36, calm: 0.4, // (waves, and nobody stood on it: it can be small, and wait its turn)
      outline: about(F.in),
      seen: (f, eye) => worth(f, eye, POOL, 92),
    });
    const stone = lying({
      name: 'stone', y: GLOSS, blur: true, trod: true,
      outline: about(F.stone),
      seen: (f, eye) => worth(f, eye, ROUND, 80),
    });
    this.surfaces = { water, stone };
    const mesh = (name, geo, mat, order = 0) => {
      const m = new THREE.Mesh(geo, mat);
      m.name = `fountain ${name}`;
      m.matrixAutoUpdate = false;
      m.renderOrder = order;
      scene.add(m);
      return (this[name] = m);
    };
    const own = (o) => new THREE.ShaderMaterial(o);
    const env = scene.environment;
    const pool = own({
      uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...u, envMap: { value: env }, uMirror: water.map, uFind: water.matrix, uSeen: water.k },
      vertexShader: POOL_VERT, fragmentShader: POOL_FRAG, fog: true,
    });
    pool.envMap = env; // (so three tells the shader how the casino's reflection map is laid out)
    mesh('pool', poolShape(), pool);
    mesh('floor', stoneShape(), own({
      uniforms: { ...u, uMirror: stone.map, uFind: stone.matrix, uSeen: stone.k },
      vertexShader: STONE_VERT, fragmentShader: STONE_FRAG, transparent: true, premultipliedAlpha: true, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    }), 1);
    this.slab = mats.slab;
    this.tall = { value: 540 };
    this.floor.material.uniforms.uTall = this.tall;
    mesh('light', lightShape(), own({ uniforms: u, vertexShader: LIGHT_VERT, fragmentShader: LIGHT_FRAG, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }), 1);
    mesh('fall', fallShape(), own({ uniforms: u, vertexShader: FALL_VERT, fragmentShader: FALL_FRAG, transparent: true, premultipliedAlpha: true, depthWrite: false, side: THREE.DoubleSide }), 2);
    // the drops where the jets come down, and the ones your chip sends up
    {
      const at = [], how = [];
      const add = (x, z, mine) => (at.push(x, Y, z), how.push(Math.random() * TAU, 0.35 + Math.random() * 0.65, Math.random(), mine));
      for (let i = 0; i < JETS; i++) for (let k = 0; k < 16; k++) add(...round((i / JETS) * TAU, LAND), 0);
      for (let k = 0; k < 44; k++) add(F.x, F.z, 1);
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
      g.setAttribute('aDrop', new THREE.Float32BufferAttribute(how, 4));
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3(F.x, Y + 2, F.z), F.in + 3);
      this.drops = new THREE.Points(g, own({ uniforms: u, vertexShader: DROP_VERT, fragmentShader: DROP_FRAG, transparent: true, premultipliedAlpha: true, depthWrite: false }));
      this.drops.name = 'fountain drops';
      this.drops.matrixAutoUpdate = false;
      this.drops.renderOrder = 3;
      scene.add(this.drops);
    }
    // the chip on its way in (the hall's own gold: nothing new to make)
    this.chip = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.33, 0.09, 24), mats.gold);
    this.chip.name = 'fountain chip';
    this.chip.visible = false;
    scene.add(this.chip);
    reflects([this.fall, this.light]);
    this.swim();
    onQuality(() => this.dress());
  }
  /** What's on show, at this quality and with these switches. */
  dress() {
    const lit = this.off ? 0 : quality();
    this.u.uLevel.value = lit;
    this.u.uNet.value = lit && !this.dark ? 1 : 0;
    this.light.visible = this.u.uNet.value > 0;
    this.drops.visible = lit > 0;
  }
  // 🐟 round and round, each at its own pace, in and out a bit
  swim() {
    const t = this.u.uTime.value;
    this.u.uKoi.value.forEach((v, i) => {
      const way = i % 2 ? -1 : 1;
      const at = (s) => {
        const a = way * (s * (0.10 + i * 0.013)) + i * 2.4;
        const r = 6.1 + Math.sin(s * 0.21 + i * 1.9) * 2.1;
        return [Math.cos(a) * r, Math.sin(a) * r];
      };
      const [x, z] = at(t);
      const [q, w] = at(t + 0.2);
      const l = Math.hypot(q - x, w - z) || 1;
      v.set(x, z, (q - x) / l, (w - z) / l);
    });
  }
  tick(dt, tall) {
    this.u.uTime.value += dt;
    this.u.uTall.value = tall;
    this.tall.value = this.surfaces.stone.rt.height;
    // (the lamps of the casino's reflection map, painted on: that's its polish till the mirror's there to do it)
    this.slab.envMapIntensity = THREE.MathUtils.lerp(0.9, 0.12, this.surfaces.stone.k.value);
    // (nothing to draw in the stone, and no light on it: it isn't drawn)
    this.floor.visible = this.surfaces.stone.k.value > 0 || this.u.uNet.value > 0;
    this.swim();
  }
  /** Something's gone in at (x, z): rings, and a chip on the bottom a moment later. */
  splash(x, z, hard = 1) {
    const t = this.u.uTime.value;
    this.n = ((this.n ?? -1) + 1) % 4;
    this.u.uDrop.value[this.n].set(x - F.x, z - F.z, t, hard);
    this.u.uSplash.value.set(x, Y, z, t);
    this.m = ((this.m ?? -1) + 1) % MINE;
    const a = Math.random() * TAU;
    this.u.uMine.value[this.m].set(x - F.x + Math.cos(a) * 0.3, z - F.z + Math.sin(a) * 0.3, t + 0.55, Math.random() * 0.4);
  }
}
const POOL = new THREE.Sphere(new THREE.Vector3(F.x, Y, F.z), F.in);
const ROUND = new THREE.Sphere(new THREE.Vector3(F.x, STONE, F.z), F.stone);
/** How much a round thing's reflection is worth from here: 1 close by … 0 (out of sight, or `reach` away). */
function worth(f, eye, ball, reach) {
  const d = eye.distanceTo(ball.center);
  if (d > reach || !f.intersectsSphere(ball)) return 0;
  return Math.min(1, (reach - d) / (reach * 0.45));
}

// ---------- 🪙 a chip for luck ----------
const LUCK = [
  '⛲ Plop. The goat saw that. The goat approves.',
  '⛲ A dollar for luck. Luck says thanks, and nothing else.',
  '⛲ Your wish has been noted, and filed under W.',
  '⛲ Down it goes. The koi are richer than you now.',
  '⛲ Splash! Best-behaved dollar you’ve spent all night.',
  '⛲ You wish for more wishes. The goat’s heard that one.',
  '⛲ That dollar’s retired. It lives here now.',
  '⛲ Did the goat just wink? No. It’s made of gold.',
];
const REACH = 27; // how near you have to be (from the middle of it) to throw anything in

/**
 * Turn it on: the splashing (louder as you come near), the mirror, and the chips.
 * @param fountain buildFountain()'s (hall3d.js)
 * @param pay()    a dollar off you → true; false: you haven't got one (main.js)
 * @param you      you3d.js's: you're in the reflection too
 * @param onFrame  wheel.js's: the water's heard while the casino's drawn or not
 */
export function startFountain({ fountain, sound, toast, pay, you, onFrame }) {
  const W = world();
  if (!W || !fountain) return null;
  const { fp } = W;
  const from = new THREE.Vector3(), to = new THREE.Vector3(), aim = new THREE.Vector3(), way = new THREE.Vector3();
  const size = new THREE.Vector2();

  // ---------- who's in the water with you ----------
  // (everybody who's stood about is crowd3d.js's. These are the ones on the move: the guests on their
  // rounds, the waiter, Dave, your date. Whoever has bones and is near enough)
  let about = [];
  let look = 0;
  function people(dt) {
    if ((look -= dt) > 0) return;
    look = 0.4;
    const not = new Set([you?.avatar?.root, you?.hands?.rig?.root]);
    about = [];
    for (const o of W.scene.children) {
      if (not.has(o) || o.isMesh || o.isLight || !o.visible) continue;
      const d = Math.hypot(o.position.x - F.x, o.position.z - F.z);
      if (d > 62) continue;
      let bones = false;
      o.traverse((q) => (bones ||= q.isSkinnedMesh));
      if (bones) about.push([d, o]);
    }
    about = about.sort((a, b) => a[0] - b[0]).slice(0, 6).map(([, o]) => o);
  }
  reflectHerds(W.scene, F.x, F.z, 58);
  startReflections({ you, people: () => about });

  // ---------- 🔊 ----------
  let hiss = null;
  function listen(dt) {
    const c = sound.ctx; // (nobody's touched anything yet: a browser won't make a sound till they do)
    const d = Math.max(0, Math.hypot(fp.pos.x - F.x, fp.pos.z - F.z) - F.r);
    const away = here() || ['dreaming', 'in-heist', 'in-show', 'hangover-on'].some((k) => document.body.classList.contains(k));
    const loud = !c || sound.muted || away || fountain.off || d > 95 ? 0 : 0.085 / (1 + (d / 13) ** 2);
    if (!hiss) {
      if (loud < 0.002) return;
      // two bits of noise: the weight of it, and the sparkle on top
      const out = c.createGain();
      out.gain.value = 0;
      const lane = (type, f, Q, k, rate) => {
        const src = c.createBufferSource();
        src.buffer = sound.noiseBuf();
        src.loop = true;
        src.playbackRate.value = rate;
        const bp = c.createBiquadFilter();
        bp.type = type;
        bp.frequency.value = f;
        bp.Q.value = Q;
        const g = c.createGain();
        g.gain.value = k;
        src.connect(bp).connect(g).connect(out);
        src.start();
        return { src, bp, g };
      };
      hiss = { c, out, t: 0, idle: 0, lanes: [lane('lowpass', 620, 0.5, 0.8, 0.83), lane('bandpass', 2700, 0.7, 0.55, 1)] };
      out.connect(sound.bus());
    }
    // (never quite the same twice: it comes and goes like water does)
    hiss.t += dt;
    const now = hiss.c.currentTime;
    hiss.out.gain.setTargetAtTime(loud, now, 0.15);
    hiss.lanes[1].g.gain.setTargetAtTime(0.5 + 0.12 * Math.sin(hiss.t * 2.3) + 0.1 * Math.sin(hiss.t * 5.1), now, 0.1);
    hiss.lanes[1].bp.frequency.setTargetAtTime(2600 + 500 * Math.sin(hiss.t * 0.9), now, 0.2);
    // a drip or two, close by
    if (loud > 0.03 && Math.random() < dt * 5) sound.blip(700 + Math.random() * 1100, 0.05 + Math.random() * 0.05, 'sine', 0.012 * (loud / 0.085));
    hiss.idle = loud ? 0 : hiss.idle + dt;
    if (hiss.idle > 2) {
      for (const l of hiss.lanes) l.src.stop();
      hiss.out.disconnect();
      hiss = null;
    }
  }
  function plop() {
    if (sound.muted) return;
    sound.blip(410, 0.16, 'sine', 0.16);
    sound.blip(880, 0.09, 'sine', 0.09, 0.05);
    sound.blip(1320, 0.07, 'sine', 0.05, 0.11);
  }

  // ---------- 🪙 ----------
  let fly = null; // the chip in the air: { t }
  let said = -1;
  const near = () => !here() && Math.hypot(fp.pos.x - F.x, fp.pos.z - F.z) < REACH;
  /** In it goes, at (x, z) if you've aimed (between the sheet of water and the brim: that's where there's room). */
  function toss(x = null, z = null) {
    if (fly) return false; // (one at a time: it's a wish, not a machine gun)
    if (!pay()) return toast('⛲ A wish is $1, and that’s $1 more than you’ve got.'), false;
    W.camera.getWorldDirection(way);
    if (x === null) {
      x = fp.pos.x + way.x * 14;
      z = fp.pos.z + way.z * 14;
    }
    let [dx, dz] = [x - F.x, z - F.z];
    let r = Math.hypot(dx, dz);
    // (on the far side of the goat, or right on it: this side, then)
    if (r < 4 || dx * (fp.pos.x - F.x) + dz * (fp.pos.z - F.z) < 0) {
      dx = fp.pos.x - F.x + (Math.random() - 0.5) * 5;
      dz = fp.pos.z - F.z + (Math.random() - 0.5) * 5;
      r = Math.hypot(dx, dz) || 1;
    }
    const k = Math.min(F.in - 0.8, Math.max(F.bowls[0][0] + 1.5, r)) / r;
    to.set(F.x + dx * k, Y, F.z + dz * k);
    from.copy(W.camera.position).addScaledVector(way, 1.6);
    from.y -= 1.3;
    fly = { t: 0 };
    fountain.chip.visible = true;
    if (!you?.hands?.holding()) you?.hands?.play('use');
    sound.blip(1900, 0.05, 'triangle', 0.08);
    return true;
  }
  function flight(dt) {
    if (!fly) return;
    fly.t += dt / 0.72;
    const k = Math.min(1, fly.t);
    const c = fountain.chip;
    c.position.lerpVectors(from, to, k);
    c.position.y += Math.sin(k * Math.PI) * 4.2;
    c.rotation.set(fly.t * 17, fly.t * 3, 0);
    if (k < 1) return;
    fly = null;
    c.visible = false;
    fountain.splash(to.x, to.z);
    plop();
    said = (said + 1 + Math.floor(Math.random() * (LUCK.length - 1))) % LUCK.length;
    toast(LUCK[said]);
  }
  const mid = new THREE.Vector3(F.x, FLOOR + 10, F.z);
  addProp({
    pick(ray) {
      if (!near()) return null;
      const { origin: o, direction: d } = ray.ray;
      const t = d.y < -1e-3 ? (Y - o.y) / d.y : -1;
      const hit = t > 0 && Math.hypot(aim.copy(o).addScaledVector(d, t).x - F.x, aim.z - F.z) < F.in + 0.6;
      const other = hit ? null : hitSphere(ray, mid, 5.4);
      if (!hit && other === null) return null;
      const [x, z] = hit ? [aim.x, aim.z] : [null, null];
      return { distance: hit ? t : other, label: '⛲ <b>Toss in a chip for luck</b> · $1 · click, or F', use: () => toss(x, z) };
    },
  });

  frameHooks.unshift((dt) => {
    // (first of all of them: what's in the water is where it'll be when it's drawn)
    fountain.tick(dt, W.renderer.getDrawingBufferSize(size).y);
    flight(dt);
    people(dt);
  });
  onFrame(listen);

  return {
    /** F, stood at the brim (main.js): a chip in, if that's what you're looking at. False: you're not. */
    wish() {
      if (!near()) return false;
      W.camera.getWorldDirection(way);
      const [dx, dz] = [F.x - fp.pos.x, F.z - fp.pos.z];
      if ((way.x * dx + way.z * dz) / (Math.hypot(way.x, way.z) * Math.hypot(dx, dz) || 1) < 0.5) return false;
      toss();
      return true;
    },
    /** Its shaders, its mirror and everybody in it, once, behind the curtain (main.js prebuild()). */
    warm: () => prime(),
    // ---------- (console) casino.water.on(false), .caustics(false), .reflection(false), .toss(), .stand('n'), .state() ----------
    /** The whole effect, on or off (off: still water, no light, no mirror). */
    on(v = !!fountain.off) {
      fountain.off = !v;
      reflections.on(!!v);
      fountain.dress();
      return !!v;
    },
    caustics(v = !!fountain.dark) {
      fountain.dark = !v;
      fountain.dress();
      return !!v;
    },
    reflection: (v) => reflections.on(v),
    toss: () => toss(),
    /** Stood at the brim, looking at it: 'n', 'e', 's' or 'w' of it, this far from its middle. */
    stand(side = 's', far = 17, down = -0.42) {
      const [x, z] = { n: [0, -1], e: [1, 0], s: [0, 1], w: [-1, 0] }[side] ?? [0, 1];
      fp.route = null;
      fp.pos.x = F.x + x * far;
      fp.pos.z = F.z + z * far;
      fp.yaw = Math.atan2(x, z);
      fp.pitch = down;
      return `${far} units ${side} of the goat`;
    },
    state: () => ({ on: !fountain.off, quality: quality(), caustics: fountain.u.uNet.value > 0, near: near(), about: about.length, loud: !!hiss, ...reflections.state() }),
  };
}
