// 🪑 The hall's real furniture: crystal chandeliers, the slot cabinets, leather-and-brass bar stools.
// Modelled by real people (CREDITS.md), slimmed down for the web (the chandelier was 262k triangles:
// it's 11k now) and packed into one file, assets/props/hall-props.glb, that starts coming the moment
// the page does (index.html preloads it). Every kind of thing is drawn as instances of itself: all
// the chandeliers in the hall are three draws, all the stools two.
//
// - furnish() puts a lot of it in the hall, hidden, as soon as the file's here. If it never comes
//   (offline, a bad deploy), the hall builds its own painted ones instead, and that's that: the
//   real ones don't turn up later.
// - Only the download is on the clock: PATIENCE from when the hall's built, then a last look round
//   (GRACE, counted in the moments the page is free, not by the clock on the wall). A slow computer
//   is busy building the casino for seconds on end, and the file's often been sat on the doorstep
//   the whole time with nobody free to open the door. Once it's in, it's unpacked however long that
//   takes, and it's always the real furniture you get.
// - furnished() resolves with everything that went in. The loading curtain waits for it: world.js
//   prebuild (`first`) compiles its shaders, sends its pictures over, looks at it once and only then
//   unhides it. Nothing's left to do once the curtain's gone, so nothing freezes.

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { surface } from './surface3d.js';

const FILE = 'assets/props/hall-props.glb';
const PATIENCE = 8000; // ms the download gets, from when the hall's built
const GRACE = 400; // …and then this many ms of the page not being busy, to notice it's already here

/** What the slot machines can wear: the themes painted on their glass and signs, in the file's order. */
export const THEMES = ['LUCKY 7s', 'DRAGON GOLD', 'MEGA BUCKS', 'WILD CHERRY', 'BONUS SPIN', 'DIAMOND 5s', 'JACKPOT', 'SUPER JACKPOT'];

let loading = null;
/**
 * The props, loaded once: { chandelier, stool, slot (the cabinet), slotGlassA, slotGlassB,
 * slotTopper, slotScreen (what it wears: scenery.js) }, each a list of its parts
 * ({ geometry, material }, one per material) in the hall's units, standing at its own origin.
 */
export function hallProps() {
  return (loading ??= unpacked().then((gltf) => {
    const out = {};
    gltf.scene.updateMatrixWorld(true);
    gltf.scene.traverse((o) => {
      if (!o.isMesh) return;
      let top = o; // (the prop's own node: a mesh of several materials comes as a group of meshes)
      while (top.parent && top.parent !== gltf.scene) top = top.parent;
      const geometry = o.geometry;
      if (!o.matrixWorld.equals(ONE)) geometry.applyMatrix4(o.matrixWorld);
      geometry.computeBoundingSphere();
      (out[top.name] ??= []).push({ geometry, material: o.material });
    });
    // the candle bulbs and the slots' backlit glass shine by themselves, past the tone mapping
    for (const parts of Object.values(out)) {
      for (const { material: m, geometry } of parts) {
        if (SHINES.has(m.name)) m.toneMapped = false;
        if (m.name === 'crystal') m.envMapIntensity = 2.2; // (it's all sparkle)
        if (m.name === 'slot') polish(surface(m, 'metal', { much: 0.7, map: true }), geometry); // (a thousand hands a day)
        if (m.name === 'leather') (m.envMapIntensity = 0.5), surface(m, 'leather'); // (worn soft: the room's sheen turns oxblood pink)
      }
    }
    return out;
  }));
}
// 🎰 The slot cabinets' chrome came with somebody else's room photographed into it: up close it looked
// like crumpled foil. So the greys in that picture aren't used as they are, only as "this bit's metal":
// the sides are black-cherry lacquer, the rest clean polished steel with a breath of champagne in it, and
// they reflect the room they're really in. Everything coloured, and the buttons' lettering, stays.
function polish(m, g) {
  // (which way each bit faces on the cabinet itself: the rooms' copies are turned, points and all)
  const n = g.attributes.normal;
  g.setAttribute('aSide', new THREE.BufferAttribute(Float32Array.from({ length: n.count }, (_, i) => Math.abs(n.getX(i))), 1));
  m.envMapIntensity = 1.1;
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = 'attribute float aSide;\nvarying float vSide;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n\tvSide = aSide;');
    sh.fragmentShader =
      'varying float vSide;\n' +
      sh.fragmentShader
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
          float hi = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b));
          float lo = min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b));
          vec2 lettering = step(vec2(0.74, 0.24), vMapUv) * step(vMapUv, vec2(0.88, 0.76));
          float side = smoothstep(0.75, 0.93, vSide);
          float bare = (1.0 - smoothstep(0.25 + 0.3 * side, 0.45 + 0.3 * side, (hi - lo) / max(hi, 0.001))) * (1.0 - lettering.x * lettering.y);
          bare = max(bare, side * (1.0 - smoothstep(0.12, 0.3, hi))); // (and its shadows and scuffs with it)
          float steel = bare * max(side, smoothstep(0.003, 0.02, hi));
          vec3 finish_ = mix(vec3(0.60, 0.53, 0.45), vec3(0.05, 0.004, 0.009), side);
          diffuseColor.rgb = mix(diffuseColor.rgb, finish_, steel);`
        )
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n\troughnessFactor = mix(roughnessFactor, mix(0.24, 0.13, side), bare);')
        .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n\tmetalnessFactor = mix(metalnessFactor, 1.0 - side, steel);');
  };
  m.customProgramCacheKey = () => 'slot-polish';
}
const ONE = new THREE.Matrix4();
const SHINES = new Set(['bulb', 'slotGlassA', 'slotGlassB', 'slotToppers']);
const sleep = (ms) => new Promise((res) => setTimeout(res, ms));
/**
 * Waits ms, a turn at a time, no turn counting for more than `turn` ms: time the page spent busy
 * (when nothing that's arrived can be noticed) doesn't count.
 */
export async function unhurried(ms, turn) {
  for (let had = 0; had < ms; ) {
    const t = performance.now();
    await sleep(turn / 2); // (timers run a bit over: an ordinary turn counts in full)
    had += Math.min(turn, performance.now() - t);
  }
}
// The file's bytes (the ones index.html preloaded: it has to be asked for just like this to be those)
async function download() {
  const res = await fetch(FILE);
  if (!res.ok) throw new Error(`${FILE}: ${res.status}`);
  return res.arrayBuffer();
}
async function tooLong() {
  await sleep(PATIENCE);
  await unhurried(GRACE, 40);
  throw new Error(`${FILE} is taking too long`);
}
// Only the download's raced: what's here is unpacked (its pictures too), whatever the time
const unpacked = async () => new GLTFLoader().parseAsync(await Promise.race([download(), tooLong()]), FILE.slice(0, FILE.lastIndexOf('/') + 1));

/** A prop's parts as instances, one InstancedMesh per material, at these matrices. */
export function instanced(parts, matrices, name = '') {
  if (!parts?.length) throw new Error(`no ${name} in ${FILE}`);
  if (!matrices.length) return [];
  return parts.map(({ geometry, material }) => {
    const im = new THREE.InstancedMesh(geometry, material, matrices.length);
    matrices.forEach((m, i) => im.setMatrixAt(i, m));
    im.computeBoundingSphere();
    im.matrixAutoUpdate = false;
    im.name = name;
    return im;
  });
}

const _q = new THREE.Quaternion();
const _up = new THREE.Vector3(0, 1, 0);
/** A matrix: at (x, y, z), turned yaw about the vertical, scaled k. */
export const placed = (x, y, z, yaw = 0, k = 1) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), _q.setFromAxisAngle(_up, yaw), new THREE.Vector3(k, k, k));

const jobs = [];
/**
 * Put some furniture in the scene: build(props) → the objects (the real ones); if they can't be
 * had, fallback() → our own. Either way they're hidden till prebuild() has them ready to draw.
 */
export function furnish(scene, build, fallback) {
  const job = hallProps()
    .then(build)
    .catch((e) => {
      console.warn('🪑 the hall furniture: building our own', e);
      return fallback();
    })
    .then((objs) => {
      for (const o of objs) {
        o.visible = false;
        scene.add(o);
      }
      return objs;
    })
    .catch((e) => (console.warn('🪑', e), []));
  jobs.push(job);
  return job;
}
/** Resolves with every piece of furniture asked for so far, once it's all in (hidden). */
export const furnished = () => Promise.all(jobs).then((lots) => lots.flat());
