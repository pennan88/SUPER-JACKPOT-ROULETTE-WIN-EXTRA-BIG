// 🕺 The whole hall dances (🪩 Life of the Party). The staff and everybody at the pit tables are statues,
// merged into a few draws (hall3d.js), so nobody has knees to bend: instead their material leans on them.
// From the hips up they bob and sway on the beat, each a bit out of step with the next, all on the GPU.
// With no party (or no card) it does nothing at all.

import { BufferAttribute } from 'three';

export const GROOVE = {
  uBeat: { value: 0 }, // which beat the party's band is on, and how far into it
  uGroove: { value: 0 }, // 0: standing about … 1: dancing
};

/**
 * Where somebody stands, on every corner of them: they're all one mesh, and whoever's hat this is has to
 * lean with whoever's head it's on. (Going by where the corner itself was, a face half in one step and half
 * in the next came apart down the middle.) Everything of theirs that's merged wants it. → the geometry
 */
export function standsAt(g, x, z) {
  const n = g.attributes.position.count;
  const at = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) (at[i * 2] = x), (at[i * 2 + 1] = z);
  return g.setAttribute('stands', new BufferAttribute(at, 2));
}

/** A copy of this material whose people can dance. (Their feet are on the hall's carpet: y = -8.) */
export function groove(base) {
  const m = base.clone();
  m.onBeforeCompile = (s, r) => {
    base.onBeforeCompile(s, r);
    Object.assign(s.uniforms, GROOVE);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>
uniform float uBeat, uGroove;
#ifndef USE_INSTANCING
attribute vec2 stands;
#endif`)
      // (after the bones: an arm that's playing its hand leans just as far as the shoulder it's on)
      .replace('#include <skinning_vertex>', /* glsl */ `#include <skinning_vertex>
{
  float up = transformed.y + 8.0;
  #ifdef USE_INSTANCING
    // (one of the crowd: they've a spot of their own. On the carpet it's how high up they stand or sit;
    // on the gallery their feet are on its floor, not ours)
    vec2 gp = instanceMatrix[3].xz;
    up = transformed.y + (instanceMatrix[3].y < 4.0 ? instanceMatrix[3].y + 8.0 : 0.0);
  #else
    vec2 gp = stands;
  #endif
  float high = smoothstep(4.0, 15.0, up) * uGroove;
  float own = floor(gp.x * 0.16) * 1.7 + floor(gp.y * 0.16) * 2.3;
  float step1 = 3.14159 * uBeat, late = 0.5 * sin(own);
  transformed.y -= high * 0.42 * abs(cos(step1 + late * 0.4));
  transformed.x += high * high * 0.62 * sin(step1 + late);
  transformed.z += high * high * 0.34 * sin(step1 * 0.5 + own);
}`);
  };
  m.customProgramCacheKey = () => `${base.customProgramCacheKey()}|groove`;
  if (base.userData.shared) m.dispose = () => {}; // (its pictures are everybody's)
  return m;
}
