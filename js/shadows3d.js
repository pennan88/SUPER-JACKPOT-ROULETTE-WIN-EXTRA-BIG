// 🌗 Soft shadows, with a direction. There's one light over the whole floor, coming down out of the
// dome a bit from behind your right shoulder, and everything that stands on the carpet throws its
// shadow the same way: sharp at the foot of a chair, softer the higher up whatever's in the way is.
//
// The hall has two shadow pictures of that one light, both looked straight down on the floor (sheared
// along the light, so a spot of carpet is the same distance away wherever it is: no acne, no swimming):
// - the still one covers the whole building and is drawn once: columns, tables, chairs, machines, the
//   guests who never get up. They're a handful of simple shapes of their own (`still`), in nothing else.
// - the near one goes where you go and is drawn every frame, with only what moves in it: you, the ball,
//   the wheel, whoever walks by. It fades out towards its edge, so you never see where it ends.
// The rooms keep their own lamp and their own picture (world.js holds those still like it always did);
// soften() only gives them the same soft edge.
//
// How soft: look round the spot for what's in the way (a dozen taps), see how far over it that is, and
// blur by that much (sixteen more, turned a different way on every pixel). Quality 1 blurs everything
// the same, quality 0 is three.js's own shadows, just round your table. All of it's numbers sent to the
// same shaders: nothing's ever compiled for a change of quality.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { HALL, MACHINE, VIP_ROOM } from './floorplan.js';
import { onQuality } from './quality.js';

const F = -8; // the carpet (world.js FLOOR; that file's still being read when this one's needed)
const TILT = [0.3, 0.46]; // how far the light leans per unit up: towards +x and +z
const ROOF = 34; // nothing over this casts: the gallery and the ceilings are on the light's side of it
const CELLAR = -9.5;
const DEEP = ROOF - CELLAR;
const SOFT = 0.045; // half as wide as a blur gets, per unit between what's in the way and where it lands
const NEAR = { half: 34, ahead: 16, size: 2048 };
const STILL = { w: 4096, h: 2432 };

// ---------- what the shaders do ----------
// A light says how it wants to be looked at in its shadow's `radius` (three.js has no use for it with
// the kind of shadows the casino has): 1, three's own · 1000 + s, soft with distance · 2000 + s, the
// same blur everywhere · 3000, the hall's still picture when it's off. s: how many texels a blur grows
// from one end of the picture's depth to the other
const FULL = 1000, CHEAP = 2000, OFF = 3000;
// (Every turn of a loop in here is one the compiler can't count beforehand, on purpose: it'd write them
// all out, in every shader in the hall, and a new player would sit and wait for it. Three.js's own soft
// shadow is in here as well, the same sixteen spots and weights, as a loop: that way it's one lot of code)
const SHADE = /* glsl */ `
	float casinoShade( sampler2D shadowMap, vec2 size, float bias, float code, vec3 at ) {
		vec2 edge = min( at.xy, 1.0 - at.xy );
		float inside = min( edge.x, edge.y );
		bool plain = code < ${FULL}.0;
		if ( plain ) at.z += bias;
		if ( code >= ${OFF}.0 || inside < 0.0 || at.z > 1.0 || ( ! plain && at.z <= 0.0 ) ) return 1.0;
		vec2 texel = 1.0 / size;
		float lit = 0.0;
		if ( plain ) {
			vec2 f = fract( at.xy * size + 0.5 );
			at.xy -= f * texel;
			float spots = min( size.x, 16.0 );
			for ( float i = 0.0; i < spots; i += 1.0 ) {
				vec2 o = vec2( mod( i, 4.0 ), floor( i * 0.25 ) );
				vec2 w = mix( mix( vec2( 1.0 ), f, step( 2.5, o ) ), 1.0 - f, step( o, vec2( 0.5 ) ) );
				lit += w.x * w.y * step( at.z, unpackRGBAToDepth( textureLod( shadowMap, at.xy + ( o - 1.0 ) * texel, 0.0 ) ) );
			}
			return lit / 9.0;
		}
		float soft = mod( code, 1000.0 );
		float turn = 6.2831853 * fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) );
		vec2 way = vec2( cos( turn ), sin( turn ) );
		mat2 on = mat2( -0.7373688, 0.6754903, -0.6754903, -0.7373688 ); // (the next one round a sunflower)
		float reach = min( soft, 0.02 * size.x );
		float wide = clamp( soft * 0.12, 1.5, 4.0 );
		bool fine = code < ${CHEAP}.0;
		float looks = fine ? 12.0 : 0.0;
		float taps = fine ? 16.0 : 8.0;
		float left = taps;
		// what's in the way, and how far over us? (most of the taps close in: a thin leg's found too)
		float sum = 0.0;
		float found = 0.0;
		for ( float i = 0.5; i < looks; i += 1.0 ) {
			float r = reach * i / 12.0;
			float d = unpackRGBAToDepth( textureLod( shadowMap, at.xy + way * r * texel, 0.0 ) );
			float hit = step( d, at.z + bias * ( 1.0 + r * 0.15 ) );
			sum += d * hit;
			found += hit;
			way = on * way;
		}
		if ( fine ) {
			wide = clamp( soft * ( at.z - sum / max( found, 1.0 ) ), 1.25, reach );
			if ( found < 0.5 ) { lit = taps; left = 0.0; } // nothing at all
			if ( found > 11.5 ) left = 0.0; // nothing but
		}
		for ( float i = 0.5; i < left; i += 1.0 ) {
			float r = wide * sqrt( i / taps );
			float d = unpackRGBAToDepth( textureLod( shadowMap, at.xy + way * r * texel, 0.0 ) );
			lit += step( at.z + bias * ( 1.0 + r * 0.15 ), d );
			way = on * way;
		}
		return mix( 1.0, lit / taps, smoothstep( 0.0, 0.07, inside ) );
	}
`;
// (both changes go in the moment this file's read, before there's a single shader. If three.js ever
// moves the furniture round in there, we say so and leave it as it is: hard shadows, not a black hall)
function teach() {
  const C = THREE.ShaderChunk;
  const swap = (key, pairs) => {
    let s = C[key];
    for (const [a, b] of pairs) {
      if (!s.includes(a)) return console.warn('🌗 shadows3d: three.js has changed its', key), false;
      s = s.replace(a, () => b);
    }
    return s;
  };
  const get = 'float getShadow( sampler2D shadowMap, vec2 shadowMapSize, float shadowBias, float shadowRadius, vec4 shadowCoord ) {';
  const pars = swap('shadowmap_pars_fragment', [[get, `${SHADE}\n\t${get}\n#if defined( SHADOWMAP_TYPE_PCF_SOFT )\n\t\treturn casinoShade( shadowMap, shadowMapSize, shadowBias, shadowRadius, shadowCoord.xyz / shadowCoord.w );\n#endif`]]);
  // the second of two suns that cast is the hall's still picture (nowhere else has two): not a light at
  // all, just the rest of the first one's shadow (whichever's darker: they're the same light, so it's
  // never dark twice). So nothing's worked out for it: a whole light less in every shader
  const loop = '#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )';
  const lit = 'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );';
  const src = C.lights_fragment_begin;
  const from = src.indexOf(loop);
  const last = 'vDirectionalShadowCoord[ i ] ) : 1.0;';
  const cut = src.indexOf(last, from);
  const at = src.indexOf(lit, cut);
  const shaded = /directLight\.color \*= \( directLight\.visible && receiveShadow \) \? (getShadow\( directionalShadowMap\[ i \][^;]*) : 1\.0;/;
  if (!pars || from < 0 || cut < 0 || at < 0 || !shaded.test(src)) return pars && console.warn('🌗 shadows3d: three.js has changed its lights'), false;
  const still = `
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 1 && defined( RE_Direct )
	float stillShade = receiveShadow ? getShadow( directionalShadowMap[ 1 ], directionalLightShadows[ 1 ].shadowMapSize, directionalLightShadows[ 1 ].shadowBias, directionalLightShadows[ 1 ].shadowRadius, vDirectionalShadowCoord[ 1 ] ) : 1.0;
#endif
`;
  let sun = src.slice(from, at + lit.length);
  sun = sun.replace(shaded, (_, call) => `
			#if NUM_DIR_LIGHT_SHADOWS > 1 && UNROLLED_LOOP_INDEX == 0
			directLight.color *= ( directLight.visible && receiveShadow ) ? min( stillShade, ${call} ) : 1.0;
			#elif NUM_DIR_LIGHT_SHADOWS > 1 && UNROLLED_LOOP_INDEX == 1
			#else
			directLight.color *= ( directLight.visible && receiveShadow ) ? ${call} : 1.0;
			#endif`);
  sun = sun.replace(lit, () => `
		#if NUM_DIR_LIGHT_SHADOWS > 1 && UNROLLED_LOOP_INDEX == 1
		#else
		${lit}
		#endif`);
  C.shadowmap_pars_fragment = pars;
  C.lights_fragment_begin = src.slice(0, from) + still + sun + src.slice(at + lit.length);
  return true;
}
const taught = teach();

// Nobody in the hall catches a shadow, nor do the machines, the stools or the chandeliers. But their shaders
// had all of it in them anyway, three.js puts it in every one: two pictures' worth to be made while a new
// player waits. So theirs go without, and look exactly the same (it always came to "no shadow").
// Only by what a shader's already told apart by (a crowd, bones, the people's own material, and that this
// is the hall: nowhere else has two suns that cast), so there isn't one shader more for it: whoever shares
// one has the same answer. Something like that in the hall that *should* catch a shadow: take it out here
const plainBuild = THREE.Material.prototype.onBuild;
if (taught)
  THREE.Material.prototype.onBuild = function (o, shader, renderer) {
    plainBuild.call(this, o, shader, renderer);
    if (!(shader.numDirLightShadows > 1) || !shader.shadowMapEnabled) return;
    const people = this.userData.shared && Object.hasOwn(this, 'customProgramCacheKey');
    if (shader.instancing || shader.skinning || people) shader.fragmentShader = `#undef USE_SHADOWMAP\n${shader.fragmentShader}`;
  };

// ---------- how much of it ----------
let quality = 2;
let on = true;
let level = -1; // (what it comes to: the quality, or 0 when it's switched off from the console)
const heard = new Set();
/** fn(level) now, and whenever it changes. */
export function onShadows(fn) {
  heard.add(fn);
  fn(Math.max(0, level));
}
function settle() {
  const to = on && taught ? quality : 0;
  if (to === level) return;
  level = to;
  for (const fn of heard) fn(level);
}
onQuality((q) => ((quality = q), settle()));
/** On or off, whatever the quality says (casino.fxLight.shadows()). → the level it comes to */
export function switchShadows(to = !on) {
  on = !!to;
  settle();
  return level;
}
export const shadowLevel = () => level;

// ---------- a room's own lamp ----------
const asMade = new WeakMap(); // light → its shadow's own bias
const LAMP = 0.24; // how big a room's lamp is, in the room's own metres
const NEAREST = 0.5; // where a spotlight's picture starts (three.js: SpotLightShadow)
/** Give a room's light the level's soft edge (its picture stays its own; world.js says when it's drawn). */
export function soften(light) {
  const s = light.shadow;
  if (!light.castShadow || !s || light.isPointLight || light.userData.hall) return;
  let own = asMade.get(light);
  if (!own) asMade.set(light, (own = { bias: s.bias, normalBias: s.normalBias }));
  s.bias = own.bias;
  s.normalBias = own.normalBias;
  s.radius = 1;
  if (level <= 0) return;
  let grow;
  if (light.isSpotLight) {
    const far = light.distance || 500;
    grow = (LAMP * s.mapSize.x * (far - NEAREST)) / (2 * Math.tan(light.angle) * NEAREST * far);
    s.bias = Math.min(own.bias, -0.0002);
  } else {
    const c = s.camera;
    grow = (0.03 * (c.far - c.near) * s.mapSize.x) / (c.right - c.left);
    s.bias = Math.min(own.bias, -0.0006);
  }
  s.normalBias = Math.max(own.normalBias, 0.012);
  s.radius = (level > 1 ? FULL : CHEAP) + Math.min(990, grow);
}

// ---------- the hall's ----------
// Everything that never moves, as the light sees it. It's not in the hall: only the shadow picture's
// ever drawn from it (and world.js, which makes its shaders with the hall's: userData.still)
const still = new THREE.Group();
still.matrixWorldAutoUpdate = false;
const solid = new THREE.MeshBasicMaterial();
let stale = true; // something's been put down since the picture was drawn
/** Something for the still picture. items: [{ x, y, z, yaw, k }] for a lot of the same thing. */
export function castStill(geometry, items = null) {
  let m;
  if (items) {
    if (!items.length) return;
    m = new THREE.InstancedMesh(geometry, solid, items.length);
    const M = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3();
    items.forEach((o, i) => m.setMatrixAt(i, M.compose(p.set(o.x, o.y ?? F, o.z), q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, o.yaw ?? 0), s.setScalar(o.k ?? 1))));
  } else m = new THREE.Mesh(geometry, solid);
  m.castShadow = true;
  m.frustumCulled = false;
  still.add(m);
  stale = true;
}

// which of the hall's finishes stand on the floor (and which of them, and of its floors and walls, catch a shadow)
const STANDS = ['wood', 'gold', 'iron', 'marble', 'panel', 'leather', 'velvet', 'lacquer', 'planks', 'steel', 'trunk', 'barrel', 'leaf'];
const CATCHES = [...STANDS, 'carpet', 'paper', 'concrete'];
// a wall isn't in the light's way (it comes from inside the room): nothing tall along one casts, nor its panelling
const LINES = [[HALL.x0, null], [HALL.x1, null], [null, HALL.z0], [null, HALL.z1], [VIP_ROOM.x1, null], [null, VIP_ROOM.z0]];
function stands(b, key) {
  const [w, h, d] = [b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z];
  if (h < 0.1 || b.max.y < F + 0.4) return false; // flat, or a line on the floor
  if (b.min.y > F + 13 && key !== 'leaf') return false; // overhead (a palm's all of a palm)
  if (b.min.x < HALL.x0 - 2 || b.max.x > HALL.x1 + 2 || b.min.z < HALL.z0 - 2 || b.max.z > HALL.z1 + 2) return false; // in a room off the hall
  const [x, z] = [(b.min.x + b.max.x) / 2, (b.min.z + b.max.z) / 2];
  const along = (by) => LINES.some(([lx, lz]) => Math.abs(lx === null ? z - lz : x - lx) < by);
  if (h < 14) return !(Math.max(w, d) > 9 && along(2));
  return Math.max(w, d) <= 24 && !along(4);
}
/** The hall's kit (decor3d.js), just before it's built: whatever in it stands on the floor, as one shape. */
export function castKit(parts) {
  const list = [];
  let nv = 0, ni = 0;
  for (const key of STANDS)
    for (const g of parts[key] ?? []) {
      g.computeBoundingBox();
      if (!stands(g.boundingBox, key)) continue;
      list.push(g);
      nv += g.attributes.position.count;
      ni += g.index.count;
    }
  const pos = new Float32Array(nv * 3);
  const idx = new Uint32Array(ni);
  let v = 0, i = 0;
  for (const g of list) {
    const p = g.attributes.position;
    pos.set(p.array.length === p.count * 3 ? p.array : p.array.subarray(0, p.count * 3), v * 3);
    const src = g.index.array;
    for (let k = 0; k < g.index.count; k++) idx[i++] = src[k] + v;
    v += p.count;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setIndex(new THREE.BufferAttribute(idx, 1));
  castStill(geo);
}
/** The hall's meshes, as they came out of the kit: the ones a shadow can fall on (mats: what they're made of). */
export function catchKit(meshes, mats, also = []) {
  const made = Object.keys(mats);
  const which = new Set(CATCHES.filter((k) => made.includes(k)).map((k) => mats[k]));
  const catching = [...meshes.filter((m) => which.has(m.material)), ...also];
  onShadows((l) => catching.forEach((m) => (m.receiveShadow = l > 0)));
}

// Simple people, machines and stools: nobody looks at a shadow for the buttons
const tube = (r0, r1, a, b) => {
  const [p, q] = [new THREE.Vector3(...a), new THREE.Vector3(...b)];
  const len = p.distanceTo(q);
  const g = new THREE.CylinderGeometry(r1, r0, len, 7).translate(0, len / 2, 0);
  return g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), q.sub(p).normalize())).translate(...a);
};
const ball = (rx, ry, rz, x, y, z) => new THREE.SphereGeometry(1, 10, 8).scale(rx, ry, rz).translate(x, y, z);
const both = (fn) => [fn(-1), fn(1)];
/** From the hips up (hips at y 0), arms out in front of them. */
const upper = () => [
  ball(2.0, 3.5, 1.25, 0, 2.9, 0), ball(1.05, 1.4, 1.2, 0, 7.8, 0.15), tube(0.55, 0.5, [0, 5.6, 0], [0, 6.8, 0.1]),
  ...both((s) => tube(0.5, 0.42, [s * 2.1, 5.0, 0], [s * 2.2, 2.4, 0.9])), ...both((s) => tube(0.42, 0.34, [s * 2.2, 2.4, 0.9], [s * 1.8, 2.3, 3.2])),
];
const flat = (list) => {
  const g = mergeGeometries(list.map((x) => (x.deleteAttribute('uv'), x.deleteAttribute('normal'), x)));
  list.forEach((x) => x.dispose());
  return g;
};
const HIPS = 5.97;
const SHAPES = {
  stood: () => flat([...upper().map((g) => g.translate(0, HIPS, 0)), ...both((s) => tube(0.55, 0.85, [s * 0.95, 0, 0], [s * 0.8, HIPS + 0.6, 0])), ...both((s) => ball(0.6, 0.4, 1.2, s * 0.95, 0.4, 0.5))]),
  sat: () => flat([...upper(), ...both((s) => tube(0.95, 0.7, [s * 0.8, 0.1, 0], [s * 1.1, 0.2, 4.0])), ...both((s) => tube(0.7, 0.45, [s * 1.1, 0.2, 4.0], [s * 1.1, -4.6, 4.3]))]),
  machine: () => flat([
    new THREE.BoxGeometry(MACHINE.pitch - 0.5, 15.2, 4.6).translate(0, 7.6, -0.2),
    new THREE.BoxGeometry(MACHINE.pitch - 0.7, 7.2, 2.2).translate(0, 3.6, 3.1),
  ]),
  stool: () => flat([
    new THREE.CylinderGeometry(1.4, 1.5, 0.35, 14).translate(0, 0.2, 0), new THREE.CylinderGeometry(0.25, 0.25, 7.4, 8).translate(0, 3.9, 0),
    new THREE.CylinderGeometry(1.5, 1.35, 0.9, 16).translate(0, 8, 0),
  ]),
};
/** A lot of 'stood' or 'sat' people (y: their feet, or their hips), 'machine's or 'stool's: [{ x, y, z, yaw, k }] */
export const castMany = (shape, items) => castStill(SHAPES[shape](), items.filter((o) => (o.y ?? F) < F + 13));

/** What a body can't draw of itself when you're inside it: your head and your arms, for the light to see
 *  (in the body's own units, its hips at y 0). In no picture but the shadow's. */
export function shadowHead() {
  const g = flat([
    ball(0.29, 0.38, 0.32, 0, 2.02, 0.03), tube(0.15, 0.13, [0, 1.45, 0], [0, 1.78, 0]),
    ...both((s) => tube(0.14, 0.12, [s * 0.56, 1.3, 0], [s * 0.66, 0.66, 0.04])), ...both((s) => tube(0.12, 0.08, [s * 0.66, 0.66, 0.04], [s * 0.66, 0.05, 0.22])),
  ]);
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
  m.castShadow = true;
  m.onBeforeShadow = () => g.setDrawRange(0, level > 0 ? Infinity : 0); // (quality 0: as it always was)
  m.raycast = () => {};
  return m;
}

// ---------- the light itself ----------
const _pv = new THREE.Matrix4();
/** Point a shadow's picture straight down at (cx, cz), hx by hz each way, leaning with the light. */
function overhead(shadow, cx, cz, hx, hz) {
  const [tx, tz] = TILT;
  const cam = shadow.camera;
  cam.matrixWorldInverse.set(1, 0, 0, 0, 0, 0, -1, 0, 0, 1, 0, 0, 0, 0, 0, 1);
  cam.matrixWorld.copy(cam.matrixWorldInverse).invert();
  cam.projectionMatrix.set(
    1 / hx, 0, -tx / hx, (tx * F - cx) / hx,
    0, 1 / hz, tz / hz, (cz - tz * F) / hz,
    0, 0, -2 / DEEP, 1 + (2 * CELLAR) / DEEP,
    0, 0, 0, 1
  );
  cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
  _pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
  shadow._frustum.setFromProjectionMatrix(_pv);
  shadow.matrix.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(_pv);
}

/**
 * The hall's main light and its two shadow pictures. key: the light as wheel.js set it up (what you
 * get on quality 0); you(): { pos, yaw }, once there's a you.
 */
export function hallLight(scene, renderer, key, you) {
  key.userData.hall = true;
  const s = key.shadow;
  const plain = { at: key.position.clone(), bias: s.bias, aim: s.updateMatrices };
  s.updateMatrices = function (light) {
    if (level <= 0) {
      this.camera.updateProjectionMatrix();
      return plain.aim.call(this, light);
    }
    const p = you();
    const x = p ? p.pos.x - Math.sin(p.yaw) * NEAR.ahead : 0;
    const z = p ? p.pos.z - Math.cos(p.yaw) * NEAR.ahead : 0;
    // (a whole texel at a time: the picture's grid lies still on the carpet, whichever way you walk)
    const t = (2 * NEAR.half) / this.mapSize.x;
    overhead(this, Math.round(x / t) * t, Math.round(z / t) * t, NEAR.half, NEAR.half);
  };

  // the still picture belongs to a second light that gives none (and is never taken away: a light more
  // or less is every shader in the hall over again)
  const dark = new THREE.DirectionalLight(0x000000, 0);
  dark.userData.hall = true;
  dark.position.set(TILT[0], 1, TILT[1]);
  dark.castShadow = true;
  const d = dark.shadow;
  d.mapSize.set(STILL.w, STILL.h);
  d.autoUpdate = false;
  const hx = (HALL.x1 - HALL.x0) / 2 + 4;
  const hz = (hx * STILL.h) / STILL.w;
  d.updateMatrices = function () {
    overhead(this, (HALL.x0 + HALL.x1) / 2, (HALL.z0 + HALL.z1) / 2, hx, hz);
  };
  scene.add(dark);
  scene.userData.still = still;

  onShadows((l) => {
    const soft = l > 1 ? FULL : CHEAP;
    key.position.copy(plain.at);
    s.bias = plain.bias;
    s.normalBias = 0;
    s.radius = 1;
    d.radius = OFF;
    if (l <= 0) return;
    key.position.set(TILT[0], 1, TILT[1]).multiplyScalar(14).add(key.target.position);
    const grow = SOFT * DEEP;
    s.bias = -0.03 / DEEP;
    s.normalBias = 0.05;
    s.radius = soft + (grow * NEAR.size) / (2 * NEAR.half);
    d.bias = -0.08 / DEEP;
    d.normalBias = 0.12;
    d.radius = soft + (grow * STILL.w) / (2 * hx);
  });

  // (three.js draws every light's picture from the same scene: ours has two)
  const draw = renderer.shadowMap.render;
  const everything = new THREE.Camera();
  everything.layers.enableAll();
  const rest = [];
  renderer.shadowMap.render = function (lights, what, cam) {
    if (!lights.includes(dark)) return draw.call(this, lights, what, cam);
    if (stale && level > 0 && still.children.length && (this.autoUpdate || this.needsUpdate)) {
      const { autoUpdate, needsUpdate } = this;
      stale = false;
      d.needsUpdate = true;
      this.autoUpdate = true;
      draw.call(this, [dark], still, everything);
      this.autoUpdate = autoUpdate;
      this.needsUpdate = needsUpdate;
    }
    rest.length = 0;
    for (const l of lights) if (l !== dark) rest.push(l);
    draw.call(this, rest, what, cam);
  };
  return key;
}
