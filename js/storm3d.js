// 🌪️ WILD NIGHT's storm: a thundercloud against the atrium's ceiling, and a funnel of chips and playing cards
// hanging out of it, going round over everybody's heads for as long as the hour lasts, with lightning in it.
// Two draws (what's flying; the cloud and the smoke it's flying in), a third while it flashes; the GPU does
// all the turning. Where it goes, and what it keeps clear of, is wild-math.js's.

import * as THREE from 'three';
import { FLOOR, world } from './world.js';
import { warm } from './props3d.js';
import { ATRIUM } from './floorplan.js';
import { CLOUD, stormAt, stormFoot } from './wild-math.js';

const calm = () => document.body.classList.contains('reduce-motion');
const BITS = 900;
const PUFFS = 110;
const TOP = ATRIUM.top;
const MOUTH = TOP - 9; // where the funnel comes out of the cloud
const f1 = (n) => n.toFixed(1);
const wide = (h) => 0.9 + 3 * h + 5.6 * Math.pow(h, 2.2); // the funnel, h up it (the same sum's in SWIRL)
const SWIRL = /* glsl */ `
  // where on the funnel: h 0 (the tip) … 1 (up in the cloud), a: how far round
  uniform float uFoot;
  vec3 funnel(float h, float a, float out1) {
    float r = (0.9 + 3.0 * h + 5.6 * pow(h, 2.2)) * out1;
    float lean = (1.0 - h) * (1.0 - h) * 4.5;
    return vec3(cos(a) * r + lean * sin(uTime * 1.3 + h * 3.0), mix(uFoot, ${f1(MOUTH)}, h), sin(a) * r + lean * cos(uTime * 1.1 + h * 2.4));
  }`;

/** What clouds are made of: soft lumps of every size, a picture that repeats (red one lot, green another). */
function lumps() {
  const N = 128;
  const px = new Uint8Array(N * N * 4);
  for (let ch = 0; ch < 2; ch++) {
    const sum = new Float32Array(N * N);
    for (let cells = 4, amp = 0.5; cells <= 32; cells *= 2, amp /= 2) {
      const at = Float32Array.from({ length: cells * cells }, () => Math.random() - 0.5);
      for (let y = 0; y < N; y++) {
        const v = (y / N) * cells;
        const j = Math.floor(v);
        const fv = (v - j) * (v - j) * (3 - 2 * (v - j));
        const [r0, r1] = [j * cells, ((j + 1) % cells) * cells];
        for (let x = 0; x < N; x++) {
          const u = (x / N) * cells;
          const i = Math.floor(u);
          const k = (i + 1) % cells;
          const fu = (u - i) * (u - i) * (3 - 2 * (u - i));
          sum[y * N + x] += amp * ((at[r0 + i] * (1 - fu) + at[r0 + k] * fu) * (1 - fv) + (at[r1 + i] * (1 - fu) + at[r1 + k] * fu) * fv);
        }
      }
    }
    for (let i = 0; i < N * N; i++) px[i * 4 + ch] = Math.max(0, Math.min(255, 128 + sum[i] * 420));
  }
  const t = new THREE.DataTexture(px, N, N);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

export function createStorm({ sound }) {
  const W = world();
  const u = { uTime: { value: 0 }, uOn: { value: 0 }, uFlash: { value: 0 }, uFoot: { value: FLOOR + 24 }, uLumps: { value: lumps() } };
  const root = new THREE.Group();

  // ---------- chips and cards ----------
  const box = new THREE.CylinderGeometry(1, 1, 0.24, 10);
  const g = new THREE.InstancedBufferGeometry();
  g.index = box.index;
  for (const k of ['position', 'normal']) g.setAttribute(k, box.attributes[k]);
  g.instanceCount = BITS;
  const own = new Float32Array(BITS * 4);
  const dye = new Float32Array(BITS * 4);
  const c = new THREE.Color();
  const CHIPS = ['#d62b2b', '#1f9d4c', '#e8b23a', '#7b3fbf', '#2a6fe0', '#f2f2f2', '#ff4fa8'];
  for (let i = 0; i < BITS; i++) {
    const card = i % 3 === 0;
    own.set([Math.random(), Math.random() * Math.PI * 2, 0.75 + Math.random() * 0.4, Math.random() * 40], i * 4);
    c.set(card ? (i % 2 ? '#fff8ea' : '#c0182a') : CHIPS[i % CHIPS.length]);
    dye.set([c.r, c.g, c.b, card ? 1 : 0], i * 4);
  }
  g.setAttribute('own', new THREE.InstancedBufferAttribute(own, 4));
  g.setAttribute('dye', new THREE.InstancedBufferAttribute(dye, 4));
  const bits = new THREE.Mesh(
    g,
    new THREE.ShaderMaterial({
      uniforms: u,
      vertexShader: /* glsl */ `
        attribute vec4 own, dye;
        uniform float uTime, uOn;
        varying vec3 vN, vC, vV;
        ${SWIRL}
        mat3 turn(vec3 a, float t) {
          float s = sin(t), c = cos(t), k = 1.0 - c;
          return mat3(a.x * a.x * k + c, a.x * a.y * k + a.z * s, a.x * a.z * k - a.y * s, a.x * a.y * k - a.z * s, a.y * a.y * k + c, a.y * a.z * k + a.x * s, a.x * a.z * k + a.y * s, a.y * a.z * k - a.x * s, a.z * a.z * k + c);
        }
        void main() {
          // round and round, and slowly up, faster the nearer the tip
          float h = pow(fract(own.x + uTime * 0.04), 0.72); // (more of them where there's more round to fill)
          float a = own.y + uTime * mix(5.2, 1.5, sqrt(h));
          vec3 at = funnel(h, a, own.z);
          mat3 spin = turn(normalize(vec3(sin(own.w), 0.6, cos(own.w * 1.7))), uTime * (2.0 + fract(own.w) * 3.0) + own.w);
          // (a playing card: the chip squashed long and thin)
          vec3 p = position * mix(vec3(0.78), vec3(0.74, 0.18, 1.08), dye.a) * smoothstep(0.0, 0.06, h) * (1.0 - smoothstep(0.84, 0.97, h)) * uOn;
          vN = normalize(mat3(modelMatrix) * spin * normal);
          vec4 w = modelMatrix * vec4(at + spin * p, 1.0);
          vV = cameraPosition - w.xyz;
          vC = dye.rgb;
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uFlash;
        varying vec3 vN, vC, vV;
        void main() {
          vec3 n = normalize(vN), v = normalize(vV);
          float warm = 0.32 + 0.5 * max(0.0, dot(n, normalize(vec3(0.3, -0.7, 0.5)))) + 0.3 * abs(n.y);
          float shine = pow(max(0.0, dot(reflect(-v, n), normalize(vec3(-0.2, 0.9, 0.3)))), 24.0);
          gl_FragColor = vec4(vC * vec3(1.0, 0.86, 0.68) * warm + vec3(1.0, 0.85, 0.55) * shine * 0.7 + vC * vec3(0.6, 0.8, 1.6) * uFlash, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    })
  );
  bits.frustumCulled = false;

  // ---------- the cloud, and the smoke down the funnel ----------
  // one mesh: a tube that's bent into the funnel, and over it a hundred-odd soft puffs that always face
  // you. (position: for the tube, how far round and how far up; for a puff, which corner of it)
  const [ROUND, UP] = [40, 28];
  const spot = [];
  const puff = []; // how far round, how far out, how high, how big (nothing: it's the tube)
  const ix = [];
  for (let j = 0; j <= UP; j++) for (let i = 0; i <= ROUND; i++) spot.push(i / ROUND, j / UP, 0), puff.push(0, 0, 0, 0);
  for (let j = 0; j < UP; j++) for (let i = 0; i < ROUND; i++) {
    const a = j * (ROUND + 1) + i;
    ix.push(a, a + 1, a + ROUND + 1, a + 1, a + ROUND + 2, a + ROUND + 1);
  }
  Array.from({ length: PUFFS }, (_, i) => {
    const out = 15.5 * Math.sqrt((i + 0.5) / PUFFS);
    const size = Math.min(CLOUD - out, 6.2 + Math.random() * 2);
    // (it sags in the middle, where the funnel comes out)
    return [i * 2.39996 + Math.random() * 0.5, out, TOP - 6.5 - Math.random() * 2.5 - 5.5 * Math.exp(-((out / 7) ** 2)), size];
  })
    .sort((a, b) => b[2] - a[2]) // (you're always under it: the lowest last, over the rest)
    .forEach((p) => {
      const at = spot.length / 3;
      for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) spot.push(x, y, 1), puff.push(...p);
      ix.push(at, at + 1, at + 2, at, at + 2, at + 3);
    });
  const sg = new THREE.BufferGeometry();
  sg.setAttribute('position', new THREE.Float32BufferAttribute(spot, 3));
  sg.setAttribute('puff', new THREE.Float32BufferAttribute(puff, 4));
  sg.setIndex(ix);
  const smoke = new THREE.Mesh(
    sg,
    new THREE.ShaderMaterial({
      uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true,
      vertexShader: /* glsl */ `
        attribute vec4 puff;
        uniform float uTime, uOn;
        varying vec4 vP; // the tube: round, up, how square on to you. A puff: across, up, which one, how near the middle
        varying vec3 vDown;
        varying float vPuff, vY;
        ${SWIRL}
        void main() {
          vPuff = position.z;
          vDown = -viewMatrix[1].xyz;
          if (vPuff < 0.5) {
            float a = position.x * 6.2831853;
            vec4 w = modelMatrix * vec4(funnel(position.y, a, 0.86), 1.0);
            vP = vec4(position.xy, abs(dot(vec3(cos(a), 0.0, sin(a)), normalize(cameraPosition - w.xyz))), 0.0);
            vY = w.y;
            gl_Position = projectionMatrix * viewMatrix * w;
          } else {
            // round it goes, the middle faster than the edge, and every puff breathes
            float a = puff.x + uTime * mix(0.42, 0.1, puff.y / 15.5);
            float size = puff.w * (1.0 + 0.07 * sin(uTime * 0.7 + puff.x * 3.0)) * (0.35 + 0.65 * uOn);
            vec4 w = modelMatrix * vec4(cos(a) * puff.y, puff.z, sin(a) * puff.y, 1.0);
            vec4 v = viewMatrix * w;
            v.xy += position.xy * size;
            vP = vec4(position.xy, puff.x, exp(-puff.y * puff.y / 90.0));
            vY = w.y + size * (position.x * viewMatrix[1].x + position.y * viewMatrix[1].y);
            gl_Position = projectionMatrix * v;
          }
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uLumps;
        uniform float uTime, uOn, uFlash;
        varying vec4 vP;
        varying vec3 vDown;
        varying float vPuff, vY;
        void main() {
          vec3 c;
          float solid;
          if (vPuff < 0.5) {
            float h = vP.y;
            float n = texture2D(uLumps, vec2(vP.x * 2.0 - uTime * 0.7 + h * 1.3, h * 1.5)).r;
            float m = texture2D(uLumps, vec2(vP.x * 4.0 - uTime * 1.5 + h * 2.4, h * 3.0)).g;
            float streak = smoothstep(0.25, 0.75, n * 0.6 + m * 0.4);
            solid = (0.34 + 0.5 * streak) * smoothstep(0.03, 0.5, vP.z) * smoothstep(0.0, 0.05, h);
            c = mix(vec3(0.05, 0.03, 0.09), vec3(0.34, 0.24, 0.5), streak) + vec3(0.32, 0.15, 0.04) * (1.0 - h) * streak;
            c += vec3(0.4, 0.55, 1.3) * uFlash * (0.25 + 0.5 * h);
          } else {
            float r = length(vP.xy);
            if (r > 1.0) discard;
            vec2 q = vP.xy * 0.3 + vP.z * vec2(0.713, 0.371);
            float n = texture2D(uLumps, q + uTime * vec2(0.012, 0.008)).r;
            float m = texture2D(uLumps, q * 2.7 - uTime * vec2(0.02, 0.013)).g;
            float lump = n * 0.62 + m * 0.38;
            solid = smoothstep(0.1, 0.62, 1.0 - r + (lump - 0.5) * 1.1) * (1.0 - smoothstep(0.7, 1.0, r)) * 0.85;
            // (thin where it meets the ceiling: no hard edges on the beams)
            solid *= 1.0 - smoothstep(${f1(TOP - 6)}, ${f1(TOP - 0.5)}, vY);
            // lit from underneath, by a hall full of lamps
            vec3 N = normalize(vec3(vP.xy + (vec2(n, m) - 0.5) * 1.6, sqrt(max(0.05, 1.0 - r * r))));
            float under = max(0.0, dot(N, vDown));
            float fold = smoothstep(0.25, 0.8, lump);
            c = mix(vec3(0.012, 0.008, 0.028), vec3(0.17, 0.125, 0.29), fold * (0.3 + 0.7 * under)) + vec3(0.24, 0.1, 0.035) * under * under * fold;
            c += vec3(0.45, 0.6, 1.5) * uFlash * (0.12 + 0.88 * vP.w) * (0.35 + lump);
          }
          gl_FragColor = vec4(c, solid * uOn);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    })
  );
  smoke.frustumCulled = false;
  smoke.renderOrder = 3;

  // ---------- ⚡ ----------
  // a ribbon that turns to face you: a white-hot middle and a blue glow round it. One long jagged one down
  // the outside of the funnel, and four that fork off it
  const [JAGS, FORKS, TWIGS] = [18, 4, 6];
  const JOINTS = JAGS + FORKS * TWIGS;
  const bg = new THREE.BufferGeometry();
  for (const [k, n] of [['position', 3], ['along', 3], ['edge', 2]]) bg.setAttribute(k, new THREE.BufferAttribute(new Float32Array(JOINTS * 2 * n), n));
  const bx = [];
  for (let i = 0; i < JOINTS - 1; i++) if (i < JAGS ? i < JAGS - 1 : (i - JAGS) % TWIGS < TWIGS - 1) bx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  bg.setIndex(bx);
  const bolt = new THREE.Mesh(
    bg,
    new THREE.ShaderMaterial({
      uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, blending: THREE.AdditiveBlending, toneMapped: false,
      vertexShader: /* glsl */ `
        attribute vec3 along;
        attribute vec2 edge;
        varying float vEdge;
        void main() {
          vec4 w = modelMatrix * vec4(position, 1.0);
          w.xyz += normalize(cross(along, cameraPosition - w.xyz)) * edge.x * edge.y;
          vEdge = edge.x;
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uFlash, uOn;
        varying float vEdge;
        void main() {
          float x = abs(vEdge);
          vec3 c = vec3(1.2, 1.3, 1.6) * (1.0 - smoothstep(0.16, 0.32, x)) + vec3(0.1, 0.17, 0.75) * pow(max(0.0, 1.0 - x), 2.2);
          gl_FragColor = vec4(c * uFlash * uOn, 1.0);
          #include <colorspace_fragment>
        }`,
    })
  );
  bolt.frustumCulled = false;
  bolt.renderOrder = 4; // (through the cloud: it lights it up)
  root.add(bits, smoke, bolt);

  function zigzag() {
    const cam = W.camera.position;
    const { position, along, edge } = bg.attributes;
    const jolt = (n) => (Math.random() - 0.5) * n;
    const run = (from, list, w0, w1) => {
      list.forEach((p, i) => {
        const [a, b] = [list[Math.max(0, i - 1)], list[Math.min(list.length - 1, i + 1)]];
        const w = w0 + (w1 - w0) * (i / (list.length - 1));
        for (const s of [0, 1]) {
          const v = (from + i) * 2 + s;
          position.setXYZ(v, ...p);
          along.setXYZ(v, b[0] - a[0], b[1] - a[1], b[2] - a[2]);
          edge.setXY(v, s * 2 - 1, w);
        }
      });
    };
    // on your side of it, a bit round to the left or the right
    const face = Math.atan2(cam.z - root.position.z, cam.x - root.position.x) + (Math.random() < 0.5 ? -1 : 1) * (0.5 + Math.random() * 0.6);
    const [y0, y1] = [MOUTH - 1, u.uFoot.value - 1];
    const main = Array.from({ length: JAGS }, (_, i) => {
      const h = 1 - i / (JAGS - 1);
      const r = wide(h) + 1.5;
      const j = i ? 3.6 : 0;
      return [Math.cos(face) * r + jolt(j), y1 + (y0 - y1) * h, Math.sin(face) * r + jolt(j)];
    });
    run(0, main, 2.1, 1.3);
    for (let f = 0; f < FORKS; f++) {
      let p = main[3 + f * 3 + Math.floor(Math.random() * 2)];
      const a = face + (f % 2 ? 1 : -1) * (0.8 + Math.random() * 0.8);
      const twig = [p];
      while (twig.length < TWIGS) twig.push((p = [p[0] + Math.cos(a) * 1.9 + jolt(2.4), p[1] - 1.2 - Math.random() * 1.8, p[2] + Math.sin(a) * 1.9 + jolt(2.4)]));
      run(JAGS + f * TWIGS, twig, 1.3, 0.4);
    }
    position.needsUpdate = along.needsUpdate = edge.needsUpdate = true;
  }
  zigzag(); // (something to draw while it's being got ready)
  // how bright it is, so long after it struck: a good look at it, a dip, once more, and gone
  const lit = (s) => (s < 0.16 ? 1 : s < 0.22 ? 0.3 : s < 0.38 ? 0.95 : Math.max(0, 0.95 * (1 - (s - 0.38) / 0.34)));

  // ---------- 🔊 ----------
  // wind, and a rumble that's as far off as the storm is
  const near = () => THREE.MathUtils.clamp(1.15 - Math.hypot(W.camera.position.x - root.position.x, W.camera.position.z - root.position.z) / 170, 0.15, 1);
  function gust(secs, vol, from, to) {
    if (!sound.ctx || sound.muted || sound.ctx.state !== 'running') return;
    const a = sound.ctx;
    const s = a.createBufferSource();
    s.buffer = sound.noiseBuf();
    s.loop = true;
    const f = a.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = 1.4;
    f.frequency.setValueAtTime(from, a.currentTime);
    f.frequency.exponentialRampToValueAtTime(to, a.currentTime + secs * 0.5);
    f.frequency.exponentialRampToValueAtTime(from, a.currentTime + secs);
    const v = a.createGain();
    v.gain.setValueAtTime(0.0001, a.currentTime);
    v.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), a.currentTime + secs * 0.4);
    v.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + secs);
    s.connect(f).connect(v).connect(sound.bus());
    s.start();
    s.stop(a.currentTime + secs);
  }

  let ready = false;
  warm(root, { first: true }).then(() => {
    ready = true;
    root.visible = bolt.visible = false;
    W.scene.add(root); // (not before: it'd be compiled on the spot)
  });

  let t = Math.random() * 300;
  let strike = 6;
  let since = 9; // seconds since the last flash
  let hold = 0; // 🧪 (it stays lit this long)
  let pin = null; // 🧪 (it stays put)
  let blow = 0;
  return {
    root,
    /** A big gust: here it comes (or there it goes). */
    roar: () => (gust(4.5, 0.2, 180, 900), sound.boom?.(0.35, 0.5)),
    /** ⚡ (secs: and it stays lit, for a picture) */
    strike: (secs = 0) => ((strike = 0), (hold = secs)),
    /** 🧪 Hang it over a spot in the atrium: at(-110, 25). at() lets it wander off again. */
    at: (x, z) => ((pin = Number.isFinite(x) && Number.isFinite(z) ? [x, z] : null), pin ?? stormAt(t).map(Math.round)),
    tick(dt, on) {
      if (!ready) return;
      const o = u.uOn;
      o.value += ((on ? 1 : 0) - o.value) * Math.min(1, dt * 0.9);
      if (!on && o.value < 0.01) return void (root.visible = false);
      root.visible = true;
      const quiet = calm();
      t += dt * (quiet ? 0.35 : 1);
      u.uTime.value = t;
      const [x, z] = pin ?? stormAt(t);
      root.position.set(x, 0, z);
      u.uFoot.value = FLOOR + stormFoot(x, z);
      since += dt;
      if ((strike -= dt) <= 0) {
        strike = 9 + Math.random() * 16 + hold;
        if (on) {
          if (!quiet) (since = -hold), zigzag();
          sound.boom?.(0.22 * near(), 0.12 + (1 - near()) * 0.8);
        }
        hold = 0;
      }
      // (it stutters, like the real thing; no flashing at all if you've asked for less of that)
      u.uFlash.value = quiet ? 0 : lit(since);
      bolt.visible = u.uFlash.value > 0.02;
      if (on && (blow -= dt) <= 0) (blow = 5 + Math.random() * 6), gust(5, 0.035 * near(), 160, 420);
    },
  };
}
