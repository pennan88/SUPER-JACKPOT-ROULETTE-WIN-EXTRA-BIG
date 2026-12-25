// 🌫️ Noise: the wobble in smoke, water, worn leather and polished marble, worked out on the graphics
// card, so nothing's downloaded and nothing repeats. Put NOISE in front of a shader, then ask it:
//   noise2(vec2) / noise3(vec3)   smooth noise, 0..1
//   fbm2(vec2) / fbm3(vec3)       four layers of it, 0..1 (four times the price: not for every pixel of a big floor)
// Whole numbers in the hash (WebGL 2): the same on every graphics card, also far from the middle of the casino.
export const NOISE = /* glsl */ `
#ifndef CASINO_NOISE
#define CASINO_NOISE
uint nHash(uvec3 v) {
  v = v * 1664525u + 1013904223u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  v ^= v >> 16u;
  v.x += v.y * v.z;
  return v.x ^ (v.x >> 15u);
}
float nCell(ivec3 p) { return float(nHash(uvec3(p)) & 0xffffffu) / 16777215.0; }
// (four corners at a time, the very same numbers as nCell(): written out one by one it was eight lots of
// sums in every shader that wears, and a new player waits for all of them. x, y, z: past nHash()'s first line)
vec4 nFour(uvec4 x, uvec4 y, uint at) {
  uvec4 z = uvec4(at);
  x += y * z; y += z * x; z += x * y;
  x ^= x >> 16u; y ^= y >> 16u; z ^= z >> 16u;
  x += y * z;
  return vec4((x ^ (x >> 15u)) & 0xffffffu);
}
float noise3(vec3 p) {
  uvec3 i = uvec3(ivec3(floor(p))) * 1664525u + 1013904223u;
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  uvec4 x = i.x + uvec4(0u, 1664525u, 0u, 1664525u);
  uvec4 y = i.y + uvec4(0u, 0u, 1664525u, 1664525u);
  vec4 z = mix(nFour(x, y, i.z), nFour(x, y, i.z + 1664525u), f.z) / 16777215.0;
  vec2 q = mix(z.xy, z.zw, f.y);
  return mix(q.x, q.y, f.x);
}
float noise2(vec2 p) {
  uvec2 i = uvec2(ivec2(floor(p))) * 1664525u + 1013904223u;
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  vec4 z = nFour(i.x + uvec4(0u, 1664525u, 0u, 1664525u), i.y + uvec4(0u, 0u, 1664525u, 1664525u), 7u * 1664525u + 1013904223u) / 16777215.0;
  vec2 q = mix(z.xy, z.zw, f.y);
  return mix(q.x, q.y, f.x);
}
float fbm3(vec3 p) {
  float v = 0.0, k = 0.533;
  for (int i = 0; i < 4; i++) { v += k * noise3(p); p = p * 2.03 + 17.1; k *= 0.5; }
  return v;
}
float fbm2(vec2 p) {
  float v = 0.0, k = 0.533;
  for (int i = 0; i < 4; i++) { v += k * noise2(p); p = p * 2.03 + 17.1; k *= 0.5; }
  return v;
}
#endif
`;
