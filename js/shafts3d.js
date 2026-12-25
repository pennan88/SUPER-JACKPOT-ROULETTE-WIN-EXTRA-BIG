// 🔦 Light you can see in the air: shafts down out of the dome, a cone under every chandelier, the
// spots on the stage, the lounge and the car, and a thin layer of smoke low over the floor where
// people drink. Never a veil: it only ever adds a little light, it's gone before it gets down to
// anybody's cards, and it gets out of the way when you walk into it.
//
// A beam is a ribbon that turns to face you, softest at its edges, brightest where you look through
// the most of it; all the beams in a place are one draw (instances). The smoke is six thin sheets lying
// over the carpet, one draw as well, each with slow waves in it and so faint by itself that where it
// meets a chair leg there's nothing to see: it's the six together that are the smoke.
//
// Nothing's sorted, marched or copied off the screen. Quality 1: fewer sheets (as much smoke) and no dust in the beams.
// Quality 0: nothing to draw (no instances at all, so there's no shader to swap or thing to hide).

import * as THREE from 'three';
import { NOISE } from './noise3d.js';
import { onQuality } from './quality.js';

const calm = () => document.body.classList.contains('reduce-motion');
let quality = 2;
let on = true;
let level = 2;
const heard = new Set();
function onAir(fn) {
  heard.add(fn);
  fn(level);
  return () => heard.delete(fn);
}
function settle() {
  level = on ? quality : 0;
  for (const fn of heard) fn(level);
}
onQuality((q) => ((quality = q), settle()));
/** On or off, whatever the quality says (casino.fxLight.fog()). → the level it comes to */
export function switchAir(to = !on) {
  on = !!to;
  settle();
  return level;
}
export const airLevel = () => level;

const time = { value: 0 };
const fine = { value: 1 };
onAir((l) => (fine.value = l > 1 ? 1 : 0));
// The hall's own may not be there yet when you walk in (nobody waits behind the curtain for it: world.js
// bringLater), so it comes up slowly once it is
const here = { value: 1 }; // (a room's: always)
const hall = { value: 0 };
let coming = false;
const COMING = 3; // seconds
/** The hall's light in the air is ready to be drawn: up it comes. */
export const airIn = () => void (coming = true);
/** How much of it there is by now (0..1). */
export const airThere = () => hall.value;
// the clock only runs while there's something to look at (and stands still if you'd rather it did)
let was = 0;
function tick() {
  const now = performance.now() / 1000;
  const dt = Math.min(0.1, now - was);
  if (dt > 0.004) {
    if (!calm()) time.value += dt;
    if (coming && hall.value < 1) hall.value = Math.min(1, hall.value + dt / COMING);
    was = now; // (only once it's counted: at 300 frames a second nothing would ever move)
  }
}

// Everything in here is light on top of what's there, less of it the brighter that already is (a lit
// sign stays the sign it was), with a grain too fine to see so a slow fade never shows its steps
const air = (o) =>
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    forceSinglePass: true,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcColorFactor,
    blendSrcAlpha: THREE.ZeroFactor,
    blendDstAlpha: THREE.OneFactor,
    clipping: true, // (a room's cut off at its own walls: world.js)
    ...o,
  });
const OUT = /* glsl */ `
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	gl_FragColor.rgb = max( vec3( 0.0 ), gl_FragColor.rgb + ( grain - 0.5 ) / 255.0 );
`;
const GRAIN = /* glsl */ `float grain = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) );`;

function finish(geo, mat, n, order) {
  const mesh = new THREE.Mesh(geo, mat);
  const off = onAir((l) => (geo.instanceCount = l > 0 ? n(l) : 0));
  geo.addEventListener('dispose', off);
  mesh.frustumCulled = false;
  mesh.raycast = () => {};
  mesh.renderOrder = order;
  mesh.onBeforeRender = tick;
  return mesh;
}

// ---------- 🔦 beams ----------
const STEPS = 8; // a long one bends as it turns to face you: in this many pieces
/**
 * Beams of light, however many: one draw.
 * @param list [{ from, to: [x, y, z], r0, r1: how wide at either end, color, k: how bright (linear),
 *              fade: how much of the far end it takes to go out (0..1), edge: how clear its sides are (0..1) }]
 * @param haze [near, far] where the place's own haze swallows them (null: it doesn't)
 * @param late they're not there till airIn() says so
 * mesh.aim(i, from, to) points one somewhere else (Vector3s).
 */
export function beams(list, { haze = null, late = false } = {}) {
  const geo = new THREE.InstancedBufferGeometry();
  const pos = [], idx = [];
  for (let i = 0; i <= STEPS; i++) pos.push(-1, i / STEPS, 0, 1, i / STEPS, 0);
  for (let i = 0; i < STEPS; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  const c = new THREE.Color();
  const col = (fn, size) => new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap(fn)), size);
  const from = col((b) => [...b.from, b.r0], 4);
  const to = col((b) => [...b.to, b.r1], 4);
  geo.setAttribute('aFrom', from);
  geo.setAttribute('aTo', to);
  geo.setAttribute('aTint', col((b, i) => (c.set(b.color), [c.r * b.k, c.g * b.k, c.b * b.k, i * 7.31]), 4));
  geo.setAttribute('aFade', col((b) => [b.fade ?? 0.4, b.edge ?? 0], 2));
  const mat = air({
    uniforms: { uTime: time, uFine: fine, uHere: late ? hall : here, uHaze: { value: new THREE.Vector2(...(haze ?? [1e6, 2e6])) } },
    vertexShader: /* glsl */ `
      #include <common>
      #include <clipping_planes_pars_vertex>
      attribute vec4 aFrom, aTo, aTint;
      attribute vec2 aFade;
      varying vec3 vAt; // across it (-1..1), down it (0..1), how far down
      varying vec4 vTint;
      varying vec2 vFade; // …how much of it goes out, how clear its sides are
      uniform vec2 uHaze;
      void main() {
        vec3 a = ( modelMatrix * vec4( aFrom.xyz, 1.0 ) ).xyz;
        vec3 b = ( modelMatrix * vec4( aTo.xyz, 1.0 ) ).xyz;
        vec3 axis = b - a;
        float len = max( length( axis ), 1e-3 );
        vec3 dir = axis / len;
        float r = mix( aFrom.w, aTo.w, position.y );
        vec3 p = a + axis * position.y;
        vec3 side = cross( dir, p - cameraPosition );
        side /= max( length( side ), 1e-4 );
        p += side * position.x * r;
        // are you in it? then it's not there: you'd only see it as a haze over everything
        float u = clamp( dot( cameraPosition - a, dir ) / len, 0.0, 1.0 );
        float here = mix( aFrom.w, aTo.w, u );
        float away = length( cameraPosition - a - axis * u );
        float clear = smoothstep( here * 0.75, here * 1.9, away );
        clear *= 1.0 - smoothstep( uHaze.x, uHaze.y, distance( cameraPosition, p ) );
        vAt = vec3( position.xy, position.y * len );
        vTint = vec4( aTint.rgb * clear, aTint.a );
        vFade = aFade;
        vec4 mvPosition = viewMatrix * vec4( p, 1.0 );
        #include <clipping_planes_vertex>
        gl_Position = projectionMatrix * mvPosition;
      }`,
    fragmentShader: /* glsl */ `
      #include <common>
      #include <clipping_planes_pars_fragment>
      ${NOISE}
      varying vec3 vAt;
      varying vec4 vTint;
      varying vec2 vFade;
      uniform float uTime, uFine, uHere;
      void main() {
        #include <clipping_planes_fragment>
        float across = 1.0 - vAt.x * vAt.x;
        float body = mix( across * across * ( 0.55 + 0.45 * across ), smoothstep( 0.0, 0.7, across ), vFade.y );
        body *= smoothstep( 0.0, 0.08, vAt.y ) * ( 1.0 - smoothstep( 1.0 - vFade.x, 1.0, vAt.y ) ) * mix( 1.0, 0.6, vAt.y );
        if ( uFine > 0.5 ) {
          // streaks down it that come and go, and dust drifting through
          float streak = noise2( vec2( vAt.x * 2.6 + vTint.a, uTime * 0.07 + vTint.a ) );
          float dust = noise3( vec3( vAt.x * 2.2 + vTint.a, vAt.z * 0.055 + uTime * 0.05, uTime * 0.09 ) );
          body *= 0.45 + 0.6 * streak + 0.5 * dust;
        }
        ${GRAIN}
        gl_FragColor = vec4( vTint.rgb * body * uHere, 1.0 );
        ${OUT}
      }`,
  });
  const mesh = finish(geo, mat, () => list.length, 4);
  mesh.aim = (i, a, b) => {
    from.setXYZ(i, a.x, a.y, a.z);
    to.setXYZ(i, b.x, b.y, b.z);
    from.needsUpdate = to.needsUpdate = true;
  };
  return mesh;
}

// ---------- 🌫️ smoke, low over the floor ----------
const SHEETS = 6;
const FEWER = 5; // …on quality 1
const [LOW, HIGH] = [0.12, 3.4]; // how high they lie: closer together the lower down
const CELL = 3.2; // the carpet's in squares this big, and where the smoke is gets worked out at their corners
/**
 * @param zones [{ x, z, w, d: half as wide and deep as it is, color, k: how much it adds where it's thickest
 *              (0..1, on the screen: these two are what you see, no film in between), torn: [from, to] how much of
 *              a bank it takes before there's smoke, and before it's at its thickest }]
 * @param floor the height of the carpet
 * @param late it's not there till airIn() says so
 */
export function smoke(zones, floor, { late = false } = {}) {
  const geo = new THREE.InstancedBufferGeometry();
  const pos = [], rim = [], tint = [], torn = [], idx = [];
  const c = new THREE.Color();
  for (const q of zones) {
    c.setHex(q.color, THREE.LinearSRGBColorSpace); // (what you see, not how much light it is)
    const [nx, nz] = [Math.ceil((2 * q.w) / CELL), Math.ceil((2 * q.d) / CELL)];
    const first = pos.length / 3;
    for (let j = 0; j <= nz; j++)
      for (let i = 0; i <= nx; i++) {
        const [u, v] = [(i / nx) * 2 - 1, (j / nz) * 2 - 1];
        pos.push(q.x + u * q.w, 0, q.z + v * q.d);
        rim.push(u, v);
        tint.push(c.r * q.k, c.g * q.k, c.b * q.k);
        torn.push(...(q.torn ?? [0.4, 0.8]));
        if (i === nx || j === nz) continue;
        const a = first + j * (nx + 1) + i;
        idx.push(a, a + nx + 1, a + 1, a + 1, a + nx + 1, a + nx + 2);
      }
  }
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('aRim', new THREE.Float32BufferAttribute(rim, 2));
  geo.setAttribute('aTint', new THREE.Float32BufferAttribute(tint, 3));
  geo.setAttribute('aTorn', new THREE.Float32BufferAttribute(torn, 2));
  geo.setIndex(idx);
  // (quality 1 draws the first five of the list: it's one out of the middle it goes without)
  const sheet = [0, 5, 1, 4, 3, 2].flatMap((i, n) => [LOW + (HIGH - LOW) * ((i + 0.5) / SHEETS) ** 1.5, i, (((n + 0.5) * 0.618) % 1) - 0.5]);
  geo.setAttribute('aSheet', new THREE.InstancedBufferAttribute(new Float32Array(sheet), 3));
  const count = { value: SHEETS };
  const share = { value: 0 };
  const mat = air({
    toneMapped: false,
    uniforms: { uTime: time, uFloor: { value: floor }, uShare: share },
    vertexShader: /* glsl */ `
      #include <common>
      #include <clipping_planes_pars_vertex>
      ${NOISE}
      attribute vec2 aRim, aTorn;
      attribute vec3 aTint, aSheet; // (a sheet: how high, which one, and its nudge)
      uniform float uFloor, uTime;
      varying vec3 vWorld, vTint;
      varying vec2 vRim, vTorn;
      varying float vPuff, vNudge;
      void main() {
        // (every sheet's squares lie a bit differently, so you never see any)
        vec2 p = position.xz + ( fract( aSheet.y * vec2( 0.618, 0.382 ) ) - 0.5 ) * ${CELL.toFixed(1)};
        vec2 drift = vec2( uTime * 0.55, uTime * 0.3 );
        // slow waves in it: it never meets anything in a straight line
        float up = aSheet.x * ( 0.4 + 1.2 * noise3( vec3( ( p + drift * 0.6 ) * 0.2, uTime * 0.05 + aSheet.y * 1.7 ) ) );
        // it rolls: big slow banks, torn at the edges
        float bank = noise3( vec3( ( p + drift ) * 0.045, uTime * 0.035 + aSheet.x * 0.12 ) );
        float curl = noise3( vec3( ( p + drift * 1.7 ) * 0.15 + bank * 1.6, uTime * 0.08 - aSheet.x * 0.3 ) );
        vPuff = bank * 0.68 + curl * 0.42;
        vWorld = vec3( p.x, uFloor + max( up, 0.09 ), p.y );
        vRim = aRim;
        vTorn = aTorn;
        vTint = aTint;
        vNudge = aSheet.z;
        vec4 mvPosition = viewMatrix * vec4( vWorld, 1.0 );
        #include <clipping_planes_vertex>
        gl_Position = projectionMatrix * mvPosition;
      }`,
    fragmentShader: /* glsl */ `
      #include <common>
      #include <clipping_planes_pars_fragment>
      varying vec3 vWorld, vTint;
      varying vec2 vRim, vTorn;
      varying float vPuff, vNudge;
      uniform float uShare;
      void main() {
        #include <clipping_planes_fragment>
        // gone at the edges, and right in front of you
        float off = distance( vWorld, cameraPosition );
        vec2 rim = 1.0 - smoothstep( 0.45, 1.0, abs( vRim ) );
        float body = smoothstep( vTorn.x, vTorn.y, vPuff );
        body *= rim.x * rim.y * smoothstep( 6.0, 24.0, off ) * ( 1.0 - smoothstep( 190.0, 330.0, off ) );
        if ( body < 0.01 ) discard;
        gl_FragColor = vec4( vTint * body * uShare, 1.0 );
        #include <colorspace_fragment>
        // (a sheet's only a step or six of the screen's 255: each rounds at a place of its own, so the
        // six of them together fade smoothly, without a grain)
        gl_FragColor.rgb = max( vec3( 0.0 ), gl_FragColor.rgb + vNudge / 255.0 );
      }`,
  });
  const mesh = finish(geo, mat, (l) => (count.value = l > 1 ? SHEETS : FEWER), 3);
  mesh.onBeforeRender = (r) => {
    tick();
    // a sheet's bit of it. (Down here the screen's own curve is a straight line, 12.92 up. It goes down
    // with the lights: whoever turns the exposure down gets less smoke too)
    share.value = ((late ? hall.value : 1) * Math.min(1.2, r.toneMappingExposure / 1.05)) / (12.92 * count.value);
    mat.uniformsNeedUpdate = true;
  };
  return mesh;
}
