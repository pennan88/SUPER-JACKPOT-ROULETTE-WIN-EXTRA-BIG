// 🥴 BEING DRUNK, from the inside. Nothing tips the picture about like a boat: it's your eyes, your feet
// and your hands that have had a few, out there in the 3D casino. Four levels that grow into each other
// (booze.js says how much you've had; drunk-math.js the numbers):
//   🙂 tipsy     lights glow warmer, a spring in your step, hands a bit loose
//   😵‍💫 buzzed    your view swings in just after the mouse, your walk wanders off and corrects itself,
//                lights leave short trails
//   🥴 drunk     double vision that slides apart, and snaps together when you stand still and look;
//                eyes hunting between near and far; side steps, stumbles, a hand out to the wall; hiccups;
//                your ears go under and come up again
//   🤪 wasted    heavy eyelids, long lurching steps, a room that creeps round when you stop, and now and
//                then you lose the thread
// Whatever you're looking at to click on it always comes clear, and your feet always answer at once.
//
// The picture's part is one full-screen pass in the casino's own renderer (the last of picture3d.js): the frame
// that's just been drawn, copied, and drawn back through your eyes. Sober it doesn't run at all.
// Reduce motion: the warm colours and the woolly sound, and everything else holds still.

import * as THREE from 'three';
import { EYE_H, FLOOR, world, here, allWings, frameHooks, walkingIn } from './world.js';
import { lookThrough, sheet } from './picture3d.js';
import { hands, flat } from './hands3d.js';
import { speech } from './paper3d.js';
import { ROULETTE, PIT, TABLES, CAGE, CAGE_FACE, HALL, ATRIUM } from './floorplan.js';
import { clamp, lerp, smooth, depth, gate, wander, Lag, Drift, lurch, nearest, seenAt, dipFor, brace, LEVEL_AT, ROLL } from './drunk-math.js';

const calm = () => document.body.classList.contains('reduce-motion') || !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const pick = (a) => a[(Math.random() * a.length) | 0];
const rnd = (a, b) => a + Math.random() * (b - a);
// somebody else has your eyes: the dream swims its own way, the morning after has its own head
const AWAY = ['dreaming', 'dream-world', 'hangover-on'];
// …and where you're not on your own two feet (the picture's still drunk, nothing else is)
const HELD = ['in-heist', 'in-show', 'kitchen-on', 'bw-dying', 'passed-out', 'phone-on'];

// ---------- what they say about it ----------
const SAY = {
  merry: ['Somebody is having a nice evening! 🙂', 'Ooh, that one went down fast, did it?', 'You are GLOWING. It might be the gin.', 'Lucky night? You look like a lucky night.'],
  buzzed: ['You walked past me twice. Same direction.', 'The table is over there. No. There.', 'Easy, champ. The carpet is patterned, not moving.', 'I like your walk. Is it jazz?'],
  drunk: ['Are you waving at me or falling?', 'Hahaha! Which of me are you talking to?', 'Maybe a water? A big one?', 'Deep breath. Pick one floor and stand on it.', 'Should somebody hold his elbow?', 'I have five on "falls over by midnight".'],
  wasted: ['Oh no. Oh honey. Sit down.', 'Everybody make room. Make ROOM.', 'Blink twice if you need a coffee. …Slower than that.', 'He is still standing. Physics is crying.', 'I am not mad. I am just moving my drink.', 'Someone get this legend a chair 😂'],
  stumble: ['WHOA! …and he stays up!', 'Ten out of ten. Lovely landing.', 'Mind the floor, it is new.', 'Hahaha! Did you see that?', 'Careful! …The table was there all night.'],
};
const LOST = ['…what was I doing?', '…where was I?', '…who are all these people?', '…I had a point.', '…was I going somewhere?'];

// ---------- through your eyes ----------
const TRAIL = 5;
const COLS = 5;
const VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const FRAG = /* glsl */ `
uniform sampler2D uTex;
uniform vec2 uPx, uTan, uPitch, uUpDown; // a pixel; the lens; sin and cos of how far down you're looking; up to the ceiling, down to the floor
uniform float uAspect, uGlow, uReach, uLod, uWarm, uRose, uVig, uFresh, uTrailK, uBlur, uHaze, uFocus, uSteady, uZone, uLid, uTime;
uniform vec3 uGhost; // where the other one is, and how solid
uniform vec2 uTrail[${TRAIL}];
uniform float uCol[${COLS}]; // how far it is to anything, across the view
varying vec2 vUv;
vec3 soft(vec2 p, float lod) {
  vec2 d = uPx * exp2(lod) * 0.55;
  return 0.25 * (textureLod(uTex, p + d * vec2(1.0, 0.4), lod).rgb + textureLod(uTex, p + d * vec2(-0.4, 1.0), lod).rgb
    + textureLod(uTex, p + d * vec2(-1.0, -0.4), lod).rgb + textureLod(uTex, p + d * vec2(0.4, -1.0), lod).rgb);
}
// roughly how far off what you see there is: the carpet, the ceiling, or the nearest thing that way
float away(vec2 n) {
  float up = uPitch.x + uPitch.y * n.y * uTan.y;
  float t = up < 0.0 ? uUpDown.y / max(-up, 1e-3) : uUpDown.x / max(up, 1e-3);
  float c = clamp((n.x * 0.5 + 0.5) * float(${COLS - 1}), 0.0, float(${COLS - 1}) - 0.001);
  float wall = uCol[0];
  for (int i = 0; i < ${COLS - 1}; i++) if (c >= float(i)) wall = mix(uCol[i], uCol[i + 1], clamp(c - float(i), 0.0, 1.0));
  return min(t, wall);
}
float most(vec3 c) { return max(c.r, max(c.g, c.b)); }
vec3 round_(vec2 r, float lod) { // what's round about, that far off
  return 0.25 * (textureLod(uTex, vUv + r, lod).rgb + textureLod(uTex, vUv - r, lod).rgb
    + textureLod(uTex, vUv + vec2(-r.y / uAspect, r.x * uAspect), lod).rgb + textureLod(uTex, vUv - vec2(-r.y / uAspect, r.x * uAspect), lod).rgb);
}
void main() {
  vec2 q = vUv - 0.5;
  float r = length(q * vec2(uAspect, 1.0));
  // stood still and looking at something: the middle of your view is clear, whatever the rest is up to
  // (sat at a table, that's the whole table: your cards aren't in the middle)
  float edge = mix(1.0, smoothstep(0.12 * uZone, 0.42 * uZone, r), uSteady);
  // 1 where it's dark, 0 on (or in the print on) something bright already: no light's ever added there,
  // so words on paper, pips, a white shirt and your own hands keep every bit of their shading
  float dark = 1.0 - smoothstep(0.35, 0.8, most(textureLod(uTex, vUv, 4.5 + uLod).rgb));
  dark *= mix(0.3, 1.0, smoothstep(0.12, 0.45, vUv.y)); // (down there it's mostly your hands, and they're not lamps)
  float lod = 0.0;
  if (uBlur + uHaze > 0.001) {
    float out_ = abs(1.0 / away(q * 2.0) - 1.0 / uFocus);
    lod = min(uBlur * out_ * 24.0, 3.2) * edge + uHaze * mix(1.0, 3.4, smoothstep(0.0, 0.5, r));
  }
  vec4 base = textureLod(uTex, vUv, 0.0);
  vec3 c = lod < 0.04 ? base.rgb : mix(base.rgb, soft(vUv, lod), min(1.0, lod * 2.0));
  if (uGhost.z > 0.001) {
    vec2 g = vUv + uGhost.xy;
    vec2 in_ = smoothstep(vec2(0.0), vec2(0.02), g) * smoothstep(vec2(0.0), vec2(0.02), 1.0 - g);
    c = mix(c, soft(g, 0.35 + lod), uGhost.z * mix(0.45, 1.0, edge) * in_.x * in_.y);
  }
  if (uTrailK > 0.001) {
    vec3 tr = vec3(0.0);
    for (int i = 0; i < ${TRAIL}; i++) {
      vec3 s = textureLod(uTex, vUv + uTrail[i], 1.4 + 0.35 * float(i)).rgb;
      float k = smoothstep(0.66, 0.98, most(s)) * smoothstep(0.0, 0.012, length(uTrail[i]));
      tr = max(tr, s * k * (1.0 - float(i) * 0.17));
    }
    c = max(c, mix(c, tr * vec3(1.0, 0.86, 0.68), uTrailK * dark * step(0.001, tr.r + tr.g + tr.b)));
  }
  // every lamp wears a warm halo: the light that spills outside it, and only that. What's round about, less
  // what's round about that (so a big bright wall has none), let in the way light is, a bit of the room
  // that's left: it can't burn anything out, however many you've had
  vec2 h = vec2(1.0 / uAspect, 1.0) * uReach;
  float up = uLod + log2(uReach);
  vec3 gl = 0.55 * round_(h * vec2(0.014, 0.006), 4.2 + up) + 0.45 * round_(h * vec2(0.022, 0.044), 5.4 + up);
  gl = max(gl - 0.85 * textureLod(uTex, vUv, 7.0 + uLod).rgb, 0.0) * smoothstep(0.1, 0.45, most(gl));
  gl *= vec3(1.0, 0.66, 0.34) * uGlow * dark * mix(0.12, 1.0, edge);
  float m = max(most(gl), 1e-4);
  c += (1.0 - c) * gl * (0.7 * (1.0 - exp(-m / 0.7)) / m);
  // (none of these ever makes anything brighter than it was)
  c *= mix(vec3(1.0), vec3(1.0, 0.93, 0.78), uWarm);
  c = max(c + (c - dot(c, vec3(0.3, 0.59, 0.11))) * 0.3 * uWarm * (1.0 - most(c)), 0.0);
  float rim = smoothstep(0.25, 0.95, r);
  c *= mix(vec3(1.0), vec3(1.0, 0.85, 0.97), uRose * rim);
  c *= 1.0 - uVig * rim;
  c *= mix(vec3(1.0), vec3(0.92, 0.96, 1.0), uFresh); // (a glass of cold water)
  // your eyelids, from the inside
  if (uLid > 0.001) {
    float open = 1.0 - uLid;
    float at = mix(-0.25, 1.75, open) - 0.42 * q.x * q.x * 4.0;
    float y = q.y * 2.0;
    y = y > 0.0 ? y : -y * mix(0.8, 1.0, uLid); // (the top one does most of the work)
    float lid = smoothstep(at - 0.22, at + 0.08, y);
    c = mix(c, vec3(0.045, 0.014, 0.012), lid);
  }
  c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233)) + uTime) * 43758.5453) - 0.5) / 255.0;
  gl_FragColor = vec4(c * step(0.004, base.a), base.a);
}`;

const NO_PLANES = [];
/** The pass itself: the frame (the picture's developed straight onto our sheet; without one, a copy of the canvas), its smaller and smaller sisters (that's all the blur there is), one rectangle. */
class Eyes {
  constructor(renderer) {
    this.r = renderer;
    this.size = new THREE.Vector2();
    this.origin = new THREE.Vector2();
    this.rt = null;
    this.ready = false;
    this.u = {
      uTex: { value: null }, uPx: { value: new THREE.Vector2() }, uTan: { value: new THREE.Vector2(1, 1) }, uPitch: { value: new THREE.Vector2(0, 1) },
      uUpDown: { value: new THREE.Vector2(33, EYE_H) }, uGhost: { value: new THREE.Vector3() },
      uTrail: { value: Array.from({ length: TRAIL }, () => new THREE.Vector2()) }, uCol: { value: new Array(COLS).fill(60) },
    };
    for (const k of ['uGlow', 'uLod', 'uWarm', 'uRose', 'uVig', 'uFresh', 'uTrailK', 'uBlur', 'uHaze', 'uSteady', 'uLid', 'uTime']) this.u[k] = { value: 0 };
    this.u.uAspect = { value: 1 };
    this.u.uReach = { value: 1 };
    this.u.uZone = { value: 1 };
    this.u.uFocus = { value: 30 };
    const mat = new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: VERT, fragmentShader: FRAG, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
    this.quad.frustumCulled = false;
    this.scene = new THREE.Scene();
    this.scene.add(this.quad);
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  }
  /** The shader made in the background and one go of it, out of sight: the first drink of the night never waits for it. */
  warm() {
    return (this.warming ??= Promise.resolve(this.r.compileAsync ? this.r.compileAsync(this.scene, this.cam) : null)
      .catch(() => {})
      .then(() => {
        this.fit();
        const r = this.r;
        const was = r.getScissorTest();
        const box = r.getScissor(new THREE.Vector4());
        r.setScissor(0, 0, 1, 1);
        r.setScissorTest(true);
        try {
          this.draw();
        } finally {
          r.setScissor(box);
          r.setScissorTest(was);
        }
        this.ready = true;
      }));
  }
  fit() {
    const s = this.r.getDrawingBufferSize(this.size);
    if (this.rt && this.rt.width === s.x && this.rt.height === s.y) return this.rt;
    this.rt?.dispose();
    this.rt = sheet(s.x, s.y, { min: THREE.LinearMipmapLinearFilter, mips: true });
    const was = this.r.getRenderTarget();
    this.r.setRenderTarget(this.rt); // (made now, room for its little sisters and all)
    this.r.setRenderTarget(was);
    this.u.uTex.value = this.rt.texture;
    this.u.uPx.value.set(1 / s.x, 1 / s.y);
    this.u.uAspect.value = s.x / s.y;
    this.u.uLod.value = Math.log2(s.y / 816); // (as soft on a big screen as on a small one)
    return this.rt;
  }
  /** there: the frame's on our sheet already (and its little sisters with it: three.js makes them as it's drawn) */
  draw(there = false) {
    const { r } = this;
    if (!there) {
      this.fit();
      const { texture } = this.rt;
      r.copyFramebufferToTexture(this.origin, texture);
      const gl = r.getContext();
      r.state.bindTexture(gl.TEXTURE_2D, r.properties.get(texture).__webglTexture);
      gl.generateMipmap(gl.TEXTURE_2D);
      r.state.unbindTexture();
    }
    // (a room leaves its own clipping planes behind, and with them this would be another shader)
    const planes = r.clippingPlanes;
    r.clippingPlanes = NO_PLANES;
    r.render(this.scene, this.cam);
    r.clippingPlanes = planes;
  }
  /** (console) what one go of it costs the GPU, in ms: null if this browser won't say */
  cost() {
    const gl = this.r.getContext();
    const ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
    if (!ext) return Promise.resolve(null);
    return new Promise((done) => (this.time = { gl, ext, done }));
  }
  timed(there) {
    const { gl, ext, done } = this.time;
    this.time = null;
    const q = gl.createQuery();
    gl.beginQuery(ext.TIME_ELAPSED_EXT, q);
    this.draw(there);
    gl.endQuery(ext.TIME_ELAPSED_EXT);
    let tries = 0;
    const look = () => {
      if (gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) {
        done(gl.getParameter(ext.GPU_DISJOINT_EXT) ? null : gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6);
        gl.deleteQuery(q);
      } else if (++tries > 100) done(null), gl.deleteQuery(q);
      else setTimeout(look, 20);
    };
    setTimeout(look, 20);
  }
}

// ---------- a speech bubble over somebody who works here ----------
// (the croupier, the dealers, the boss and the cashier are part of the furniture: they can't come over
// and say it, but they can say it. One bubble between them)
class Remark {
  constructor() {
    this.who = null;
    this.talk = speech((v) => !!this.who && !here() && !!v.set(...this.who.at()));
  }
  say(who, text, secs = 3.8) {
    this.who = who;
    this.talk.say(text, secs);
  }
}

/**
 * @param booze   the drinks (booze.js)
 * @param people  who's come over to you (people3d.js), waiter (waiter3d.js), others(): the regulars and
 *                friends about the place (others3d.js targets())
 */
export function startDrunk({ booze, sound, toast, people, waiter, others = () => [] }) {
  const W = world();
  if (!W) return null;
  const { fp } = W;
  const body = document.body;
  const eyes = new Eyes(W.renderer);
  const remark = new Remark();
  const now = () => performance.now() / 1000;

  let k = depth(booze.bac()); // 0 … 4: what you've had, as it reaches you
  let there = 1; // 0: somebody else has your eyes
  let e = 0; // …and what you've got of it right now, all told
  let g1 = 0, g2 = 0, g3 = 0, g4 = 0; // how much of each level's own
  let fresh = 0; // 💧 a moment's clear head
  let bac = booze.bac();
  let pinned = null; // (console)
  let steady = 0;
  let sat = 0; // 0 … 1: you're sat at a game
  let aimed = false; // the crosshair's on something you can click (main.js)
  let lookStill = 0, stood = 0;
  let seated = false, about = false, loose = false;
  let speed = 0;
  let still = calm();
  let calmT = 0;

  // ---------- 👣 your feet and your neck (fpcontrols.js calls these: fp.woozy) ----------
  const lagX = new Lag(), lagY = new Lag(0.12);
  const drift = new Drift();
  const was = { yaw: fp.yaw, pitch: fp.pitch };
  // at: what's there to catch you, on: the very spot your hand's on, dip: how far down you look to find it
  const trip = { t: 1e9, T: 0.95, side: 1, next: 12, big: 1, kick: false, at: null, on: null, dip: 0 };
  const hiccup = { t: 1e9, next: 9 };
  const lost = { t: 1e9, next: 30, T: 1.5 };
  const blink = { t: 1e9, next: 4, close: 0.2, hold: 0.12, open: 0.5 };
  let creep = 0, creepWay = 1;
  let ear = { t: 0, next: 5, len: 3 };
  let chatT = 9;
  const RAIL_Y = 0.4; // how high a table's padded rail is

  const woozy = {
    view: { yaw: 0, pitch: 0, roll: 0, y: 0 }, // on top of where fp says you're looking
    stride: 1, // how often your feet come down, for how fast you're going
    bounce: 1, // …and how much of you goes up and down with them
    brakes: 1, // how sharply you stop
    /** How drunk you look, for whoever's looking (0 … 4). */
    reeling: 0,
    /** …and how drunk you plainly are, stood stock still or not: they look round at you (others3d.js). */
    gone: 0,
    begin(dt, blocked) {
      const t = now();
      if ((calmT -= dt) <= 0) (calmT = 0.5), (still = calm()); // (asked now and then, not every frame)
      const b = booze.bac();
      if (pinned != null && b < LEVEL_AT[pinned]) booze.sober(b - LEVEL_AT[pinned]);
      else if (b < bac - 0.01) fresh = Math.max(fresh, clamp(0.3 + 0.35 * (bac - b), 0, 1));
      bac = booze.bac();
      fresh = Math.max(0, fresh - dt / 3.2);
      const cl = body.classList;
      const away = AWAY.some((c) => cl.contains(c));
      const held = HELD.some((c) => cl.contains(c));
      k += clamp(depth(bac) - k, -dt * (cl.contains('passed-out') ? 0.9 : 0.3), dt * 0.45);
      there += clamp((away ? 0 : 1) - there, -dt * 4, dt * 0.8);
      e = k * there * (1 - 0.7 * smooth(0, 0.6, fresh));
      g1 = clamp(e, 0, 1);
      g2 = gate(2, e);
      g3 = gate(3, e);
      g4 = gate(4, e);
      seated = !!fp.frozen;
      about = !blocked && !held && !(fp.route && fp.routeLock); // out on the floor, where they can see you
      loose = about && !still; // …on your own two feet, such as they are
      speed = Math.hypot(fp.vel.x, fp.vel.z);
      this.stride = still ? 1 : 1 - 0.1 * g3 - 0.18 * g4;
      this.bounce = still ? 1 : 1 + 0.45 * g1 + 0.35 * g2 + 1 * g3 + 1.5 * g4;
      this.brakes = still ? 1 : 1 - 0.18 * g3 - 0.2 * g4;
      this.reeling = still ? 0 : e;
      this.gone = about ? e : 0;
      sounds(dt, t);
    },
    /** want: where your feet were told to go (changed in place). left: how far to the point you're walking to by yourself. */
    steer(want, dt, left) {
      if (!loose || seated || e < 0.01) return void drift.step(dt, 0, 0);
      const go = Math.hypot(want.x, want.z);
      const near = Math.min(1, left / 20); // (nearly there: you pull yourself together for the doorway)
      const a = drift.step(dt, go > 1 ? speed : 0, (0.1 * g2 + 0.08 * g3 + 0.08 * g4) * near);
      let pace = lurch(fp.bob, 0.1 * g3 + 0.3 * g4);
      // 💥 a foot that wasn't where you left it
      if (g3 > 0.3 && go > 1 && speed > 10 && fp.slow === 1 && trip.t > trip.T && (trip.next -= dt) <= 0) stumble();
      if (trip.t < trip.T) {
        if (trip.kick) {
          trip.kick = false;
          const { at } = trip;
          const s = Math.sin(fp.yaw), c = Math.cos(fp.yaw), out = (at ? 4.5 : 15) * trip.side * trip.big, on = at ? 0 : 7 * trip.big;
          if (at) {
            // (it stops you, and your arm keeps your nose off it)
            const by = Math.max(0, fp.vel.x * at.nx + fp.vel.z * at.nz) + clamp((at.table ? 3.6 : 2.3) - at.d, 0, 2.2) * 8;
            fp.vel.x -= at.nx * by;
            fp.vel.z -= at.nz * by;
          }
          fp.vel.x += c * out - s * on;
          fp.vel.z += -s * out - c * on;
        }
        pace *= 1 - 0.4 * hump(trip.t / trip.T);
      }
      const s = Math.sin(a), c = Math.cos(a);
      const { x, z } = want;
      want.x = (x * c - z * s) * pace;
      want.z = (x * s + z * c) * pace;
    },
    /** …and your head, last thing before the camera's put where you are. */
    look(dt) {
      const v = this.view;
      if (!(dt > 0)) return;
      let dy = fp.yaw - was.yaw;
      dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      const dp = fp.pitch - was.pitch;
      const jump = Math.abs(dy) > 0.6 || Math.abs(dp) > 0.6; // (you've been put somewhere: that's not a turn)
      const rate = jump ? 9 : Math.hypot(dy, dp) / dt;
      lookStill = rate < 0.12 ? lookStill + dt : 0;
      stood = speed < 2 ? stood + dt : 0;
      if (jump) lagX.x = lagX.v = lagY.x = lagY.v = 0;
      else if (!still) {
        const share = 0.34 * g2 + 0.1 * g3 + 0.08 * g4;
        lagX.turned(dy, share);
        lagY.turned(dp, share * 0.8);
      }
      const w = lerp(10, 6.5, (g3 + g4) / 2), z = lerp(0.8, 0.55, (g3 + g4) / 2);
      v.yaw = lagX.step(dt, w, z);
      v.pitch = lagY.step(dt, w, z);
      v.y = v.roll = 0;
      trip.t += dt;
      hiccup.t += dt;
      blink.t += dt;
      lost.t += dt;
      const moving = Math.min(1, speed / 24);
      if (!still) {
        v.roll = Math.sin(fp.bob) * moving * (0.004 * g2 + 0.007 * g3 + 0.008 * g4);
        if (trip.t < trip.T) {
          const u = hump(trip.t / trip.T, trip.at ? 0.5 : 0.35), h = u * trip.big;
          v.y -= 0.85 * h;
          v.pitch -= Math.max(0.085 * h, trip.dip * u); // (at a table your eyes go down there with your hand)
          v.yaw += 0.03 * trip.side * h;
          v.roll -= 0.022 * trip.side * h;
        }
        if (hiccup.t < 0.35) {
          const h = Math.sin((hiccup.t / 0.35) * Math.PI) * (1 - hiccup.t / 0.35);
          v.y += 0.5 * h;
          v.pitch += 0.022 * h;
        }
        v.roll = clamp(v.roll, -ROLL + 0.006, ROLL - 0.006); // (fpcontrols.js has a hair of its own)
      }
      // 🌀 stood still with nothing to look at, the room starts to creep round you. Any move of the mouse stops it
      const drifting = loose && !seated && !aimed && g4 > 0.05 && stood > 1.3 && lookStill > 1.1 && creep < 0.55;
      if (drifting) {
        const by = 0.032 * g4 * smooth(0, 0.5, Math.min(stood - 1.3, 0.5)) * dt;
        fp.yaw += by * creepWay;
        creep += by;
      } else if (stood < 0.1 || rate > 0.3) (creep = 0), (creepWay = Math.random() < 0.5 ? -1 : 1);
      was.yaw = fp.yaw;
      was.pitch = fp.pitch;

      // 👀 pulling it together: at a glance if there's something there to click, in a moment if you just stop
      const looking = (aimed || seated || !!fp.hoverEl || body.classList.contains('phone-on')) && lookStill > 0.12;
      const settled = stood > lerp(0.5, 1, g4) && lookStill > lerp(0.4, 0.8, g4);
      const slips = g4 > 0.3 && stood > 5 && lookStill > 4.5; // (…and it comes apart again if you just stand there)
      const want = looking ? 1 : settled ? (slips ? 0.25 : 1) : 0;
      steady += (want - steady) * (1 - Math.exp(-dt * (want > steady ? 9 : 1.6)));

      happen(dt);
    },
  };
  fp.woozy = woozy;

  const hump = (u, till = 0.35) => (u <= 0 || u >= 1 ? 0 : smooth(0, 0.22, u) * (1 - smooth(till, 1, u)));

  function stumble(big = lerp(0.65, 1, g4)) {
    if (still || seated) return;
    trip.t = 0;
    trip.big = big;
    trip.side = Math.random() < 0.5 ? -1 : 1;
    trip.kick = true;
    trip.on = null;
    trip.dip = 0;
    trip.at = leanOn();
    if (trip.at) trip.side = trip.at.side; // (over towards whatever's there to catch you)
    trip.T = trip.at ? (trip.at.table ? 1.55 : 1.15) : 0.95; // (long enough to see where your hand went)
    trip.next = rnd(12, 22) - 6 * g4;
    sound.blip(74, 0.13, 'sine', 0.22);
    sound.blip(58, 0.16, 'sine', 0.2, 0.09);
    if (Math.random() < 0.55) chatT = Math.min(chatT, 0.9), (chatOf = 'stumble');
  }
  function hic() {
    hiccup.t = 0;
    hiccup.next = rnd(12, 22) - 5 * g4;
    sound.hic?.();
    if (still) return;
    const h = hands();
    if (h) h.hop = 1;
  }

  /** The things that just happen to you, each in its own time. */
  function happen(dt) {
    const you = loose && document.visibilityState === 'visible';
    if (g3 > 0.3 && !HELD.some((c) => body.classList.contains(c)) && there > 0.9 && (hiccup.next -= dt) <= 0) hic(); // (reduce motion: you only hear it)
    if (!you || g4 < 0.3) return;
    // slow heavy blinks: not on the bet you're just about to put down
    if (blink.t > 1.5 && !(aimed && lookStill < 1.2) && (blink.next -= dt) <= 0) shutEye();
    if (!aimed && !seated && trip.t > 2 && (lost.next -= dt) <= 0) loseIt();
  }
  function shutEye(slow = Math.random()) {
    Object.assign(blink, { t: 0, close: lerp(0.18, 0.4, slow), hold: lerp(0.06, 0.3, slow), open: lerp(0.4, 0.8, slow), next: Math.random() < 0.25 ? 1.6 : rnd(4.5, 9) });
  }
  function loseIt() {
    lost.t = 0;
    lost.next = rnd(35, 60);
    toast(pick(LOST));
  }

  // ---------- 🤚 something to hold on to ----------
  /** Where you're looking from, over the next moment: down a bit, with the rest of you. */
  const myEyes = (table) => ({
    x: fp.pos.x, z: fp.pos.z, yaw: fp.yaw + woozy.view.yaw,
    y: table ? FLOOR + EYE_H - 0.85 * trip.big : W.camera.position.y,
    pitch: table ? fp.pitch : fp.pitch + woozy.view.pitch,
    tall: Math.tan((W.camera.fov * Math.PI) / 360), wide: Math.tan((W.camera.fov * Math.PI) / 360) * W.camera.aspect,
  });
  const spot = (at, side) => brace(at.c, myEyes(at.table), side, at.table ? RAIL_Y : null);
  /** The nearest thing within arm's reach that you'd see your own hand land on, and which hand. */
  function leanOn() {
    const { x, z } = fp.pos;
    let best = null;
    for (const c of fp.near(x, z)) { // (the walls and what stands in the hall: a room's own furniture could be any height)
      if (c.low || (c.circle && c.circle[2] < 2.05)) continue; // (a sofa, a stool, a person: they've got troubles of their own)
      const n = nearest(c, x, z);
      if (n.d > 5.2 || n.d < 0.3 || (best && best.d <= n.d)) continue;
      if (-Math.sin(fp.yaw) * n.nx - Math.cos(fp.yaw) * n.nz < -0.35) continue; // (nobody catches themselves on something behind them)
      const at = { ...n, c, table: !!c.rect && (c.rect[4] ?? 0) >= 2 }; // (the round-cornered ones are tables)
      const lat = Math.cos(fp.yaw) * n.nx - Math.sin(fp.yaw) * n.nz;
      const p = spot(at, Math.abs(lat) > 0.1 ? Math.sign(lat) : trip.side);
      if (p) (best = at), (best.side = p.side);
    }
    return best;
  }
  /** Your hand's on it: there it stays, till you've moved so far that it has to slide along after you. */
  function hangOn(dt) {
    const { at } = trip;
    const eye = myEyes(at.table);
    const p = spot(at, trip.side);
    if (!trip.on || trip.t < 0.24) trip.on = p ?? trip.on;
    else {
      const o = trip.on;
      const [x, y, deep] = seenAt({ ...eye, pitch: eye.pitch - trip.dip }, o.x, o.y, o.z);
      const far = Math.hypot(o.x - eye.x, o.z - eye.z);
      if (deep < 0.4 || Math.abs(x) > 0.85 || y < -0.78 || y > 0.5 || far > 5.4) {
        if (p) for (const k of ['x', 'y', 'z', 'nx', 'nz']) o[k] += (p[k] - o[k]) * (1 - Math.exp(-dt * 30));
        else if (far > 6) trip.on = null; // (off you go, then)
      }
    }
    if (!trip.on) return void (trip.dip *= Math.exp(-dt * 8));
    if (!at.table) return;
    const dip = dipFor(eye, -Math.sin(eye.yaw) * (trip.on.x - eye.x) - Math.cos(eye.yaw) * (trip.on.z - eye.z), RAIL_Y);
    trip.dip += (dip - trip.dip) * (trip.dip ? 1 - Math.exp(-dt * 12) : 1);
  }
  /** Flat on the wall, fingers up. */
  const onWall = (o) => ({ at: [o.x - o.nx * 0.2, o.y, o.z - o.nz * 0.2], point: [o.nx * 0.05, 1, o.nz * 0.05], palm: [o.nx, 0, o.nz], elbow: [0.2, -1, -0.5], fingers: [0.12, 0.1, 0.12, 0.16, 0.05] });
  /** …or on the rail, pointing half the way it's gone and half straight across. */
  function onRail(i, o) {
    const dx = o.x - fp.pos.x, dz = o.z - fp.pos.z, l = Math.hypot(dx, dz) || 1;
    const ax = o.nx * 0.5 + dx / l, az = o.nz * 0.5 + dz / l, k = Math.hypot(ax, az) || 1;
    return flat(i, o.x, RAIL_Y, o.z, ax / k, az / k);
  }
  function handsOut(dt) {
    const h = hands();
    if (!h) return;
    h.loose = still ? 0 : 0.25 * g1 + 0.2 * g2 + 0.3 * g3 + 0.25 * g4;
    if (still || seated || !loose || trip.t > trip.T * 0.8) return void (trip.on = null);
    if (trip.at) hangOn(dt);
    const i = trip.side > 0 ? 0 : 1; // (0: the right one)
    const o = trip.on;
    // (right up against it your shoulders go back, or your arm would have to come out of the wall)
    if (o) h.rest(i, trip.at.table ? onRail(i, o) : onWall(o), { world: true, rate: 17, who: 'wall', lean: trip.at.table ? 0.36 : lerp(-0.3, 0.12, smooth(1.4, 2.2, nearest(trip.at.c, fp.pos.x, fp.pos.z).d)) });
    // …and the other one out for balance (both, with nothing there but air)
    for (const j of o ? [1 - i] : [0, 1]) h.rest(j, { at: [j ? -0.66 : 0.66, -0.16 + (j === i ? -0.12 : 0.1), -0.62], point: [j ? -0.8 : 0.8, 0.25, -0.6], palm: [0, -1, -0.1], elbow: [1, -0.6, -0.3], fingers: [0.1, 0.12, 0.16, 0.2, 0.02] }, { rate: 15 });
  }

  // ---------- 👂 under water, and up again ----------
  let told = -1, toldAt = 0, hushed = 0;
  function sounds(dt, t) {
    const now_ = k * (1 - 0.6 * smooth(0, 0.6, fresh));
    if (t > toldAt && Math.abs(now_ - told) > 0.03) {
      toldAt = t + 0.25;
      told = now_;
      sound.setDrunk(now_);
    }
    ear.t += dt;
    if (ear.t > ear.next + ear.len) ear = { t: 0, next: rnd(6, 14) - 3 * g4, len: rnd(2.2, 4.5) };
    const under = ear.t > ear.next ? Math.sin(((ear.t - ear.next) / ear.len) * Math.PI) ** 0.7 : 0;
    const h = Math.max(under * (0.6 * g3 + 0.4 * g4), lost.t < lost.T ? 1 : 0, lids() * 0.5 * g4);
    if (Math.abs(h - hushed) > 0.08 || (h === 0 && hushed)) sound.hush?.((hushed = h));
  }

  // ---------- 👁️ your eyelids ----------
  const force = { at: 0, to: 0, rate: 1 };
  function lids() {
    let l = 0;
    if (!still) {
      const b = blink;
      if (b.t < b.close) l = smooth(0, b.close, b.t);
      else if (b.t < b.close + b.hold) l = 1;
      else l = 1 - smooth(b.close + b.hold, b.close + b.hold + b.open, b.t);
      l *= smooth(0.1, 0.8, g4);
      l = Math.max(l, 0.16 * g4 * (0.6 + 0.4 * wander(now() * 0.6, 5)) * (1 - 0.7 * steady)); // (they're heavy)
    }
    return Math.max(l, force.at);
  }

  // ---------- 🗣️ everybody else ----------
  let chatOf = null;
  const STAFF = [
    { at: () => [ROULETTE.croupier[0], FLOOR + EYE_H * 1.22, ROULETTE.croupier[1]] },
    { at: () => [PIT.boss[0], FLOOR + EYE_H * 1.22, PIT.boss[1]] },
    ...TABLES.map((p) => ({ at: () => [p.x, FLOOR + EYE_H * 1.22, p.z] })),
    { at: () => [CAGE.x, FLOOR + EYE_H * 1.22, CAGE_FACE + 3] },
  ];
  function chatter(dt) {
    if (e < 0.9 || !about || (chatT -= dt) > 0) return;
    chatT = rnd(26, 48) - 4 * e;
    const line = pick(SAY[chatOf ?? (g4 > 0.6 ? 'wasted' : g3 > 0.6 ? 'drunk' : g2 > 0.6 ? 'buzzed' : 'merry')]);
    chatOf = null;
    if (Math.random() < 0.6 && people?.remark?.(line)) return laugh();
    if (Math.random() < 0.6 && waiter?.remark?.(line)) return laugh();
    if (here()) return void people?.remark?.(line);
    // whoever's nearest that you can see: the staff at their posts, the regulars at theirs
    const cam = W.camera;
    const f = cam.getWorldDirection(new THREE.Vector3());
    const all = [...STAFF, ...others().filter((o) => o.bot).map((o) => ({ at: () => [o.root.position.x, FLOOR + EYE_H * 1.62, o.root.position.z] }))];
    let best = null;
    for (const who of all) {
      const [x, y, z] = who.at();
      const d = Math.hypot(x - cam.position.x, z - cam.position.z);
      if (d > 55 || d < 4 || ((x - cam.position.x) * f.x + (z - cam.position.z) * f.z) / d < 0.6) continue;
      if (!best || d < best.d) best = { who, d };
    }
    if (!best) return void (chatT = 4); // (nobody in sight: in a moment, then)
    remark.say(best.who, line);
    laugh();
  }
  function laugh() {
    if (g3 < 0.4 || Math.random() < 0.4) return;
    for (let i = 0; i < 4; i++) sound.blip(rnd(300, 420) - i * 18, 0.07, 'triangle', 0.05, 0.25 + i * 0.12);
  }

  // ---------- the picture, once the camera's where it'll be drawn from ----------
  const seen = []; // [t, yaw, pitch]: where you've been looking
  const dir = new THREE.Vector3();
  const ghost = { x: 0, w: 0 };
  let focus = 30, focusTo = 30, focusT = 0, col = 0;
  // (there's a thousand things on this floor: only the ones you could see that far are asked, and which
  // ones those are is looked up now and then, not every frame)
  let around = [], aroundT = 0;
  function lookAround(dt) {
    if ((aroundT -= dt) > 0) return;
    aroundT = 0.6;
    const { x, z } = W.camera.position;
    const far = (cx, cz, r) => Math.hypot(cx - x, cz - z) - r < 110;
    around = [...fp.colliders, ...(fp.extra?.() ?? [])].filter((c) => (c.circle ? far(...c.circle) : far(c.rect[0], c.rect[1], Math.hypot(c.rect[2], c.rect[3]))));
  }
  /** How far it is to something solid that way (flat on the floor plan). */
  function probe(yaw, list) {
    const dx = -Math.sin(yaw), dz = -Math.cos(yaw), { x, z } = W.camera.position;
    let d = 0;
    for (let n = 0; n < 10 && d < 90; n++) {
      let near = 90;
      const px = x + dx * d, pz = z + dz * d;
      for (const c of list) {
        let q;
        if (c.circle) q = Math.hypot(px - c.circle[0], pz - c.circle[1]) - c.circle[2];
        else {
          const [cx, cz, hw, hd, cr = 0] = c.rect;
          q = Math.hypot(Math.max(Math.abs(px - cx) - hw + cr, 0), Math.max(Math.abs(pz - cz) - hd + cr, 0)) - cr;
        }
        if (q < near) near = q;
      }
      if (near < 0.4) break;
      d += near;
    }
    return clamp(d, 3, 90);
  }
  const awake = () => e > 0.012 || force.at > 0.002 || force.to > 0;
  frameHooks.push((dt) => {
    const t = now();
    force.at += clamp(force.to - force.at, -dt * force.rate, dt * force.rate);
    handsOut(dt);
    sat += ((seated ? 1 : 0) - sat) * (1 - Math.exp(-dt * 3));
    people?.berth?.(g3); // (they go round you in a wider circle: you might do anything)
    chatter(dt);
    const shut = awake() ? lids() : 0;
    // (a room's screens are pinned over the picture: they go dark with it)
    const dark = shut > 0.7 && !!here();
    if (dark !== body.classList.contains('eyes-shut')) body.classList.toggle('eyes-shut', dark);
    if (!awake()) return void (seen.length = 0);
    const { camera } = W;
    const u = eyes.u;
    camera.getWorldDirection(dir);
    const pitch = Math.asin(clamp(dir.y, -1, 1)), yaw = Math.atan2(-dir.x, -dir.z);
    const tall = Math.tan((camera.fov * Math.PI) / 360), wide = tall * camera.aspect;
    u.uTan.value.set(wide, tall);
    u.uPitch.value.set(Math.sin(pitch), Math.cos(pitch));
    const p = camera.position;
    const atrium = !here() && p.x > ATRIUM.x0 && p.x < ATRIUM.x1 && p.z > ATRIUM.z0 && p.z < ATRIUM.z1;
    u.uUpDown.value.set((atrium ? ATRIUM : HALL).top - p.y, Math.max(1, p.y - FLOOR));
    u.uTime.value = t % 10;

    // tipsy: warm
    u.uGlow.value = 4 * g1 + 2 * g2 + 1.75 * g3 + 1.75 * g4;
    u.uReach.value = 0.5 + 0.25 * g1 + 0.45 * g2 + 0.25 * g3 + 0.2 * g4; // (…and wider)
    u.uWarm.value = g1 * 0.7 + g2 * 0.15 + g3 * 0.15;
    u.uVig.value = 0.05 * g1 + 0.05 * g2 + 0.1 * g3 + 0.1 * g4;
    u.uRose.value = 0.25 * g3 + 0.75 * g4;
    u.uFresh.value = smooth(0, 0.7, fresh) * Math.min(1, k);

    // buzzed: the lamps smear the way you came from
    seen.push([t, yaw, pitch]);
    while (seen.length > 2 && t - seen[1][0] > 0.45) seen.shift();
    const long = 0.13 + 0.08 * g3 + 0.1 * g4;
    for (let i = 0; i < TRAIL; i++) {
      const at = t - (long * (i + 1)) / TRAIL;
      let s = seen[0];
      for (const q of seen) if (q[0] <= at) s = q;
      const dy = Math.atan2(Math.sin(yaw - s[1]), Math.cos(yaw - s[1]));
      u.uTrail.value[i].set(clamp(dy / (2 * wide), -0.3, 0.3), clamp((s[2] - pitch) / (2 * tall), -0.3, 0.3));
    }
    u.uTrailK.value = still ? 0 : 0.6 * g2 + 0.2 * g3 + 0.1 * g4;

    // drunk: two of everything…
    const gone = lost.t < lost.T && !still ? Math.sin((lost.t / lost.T) * Math.PI) : 0;
    const apart = still ? 0 : g3 * (0.017 + 0.015 * g4) * (0.72 + 0.28 * wander(t * 0.9, 2)) * (1 - steady);
    ghost.x += (apart - ghost.x) * (1 - Math.exp(-dt * (apart < ghost.x ? 11 : 2.2)));
    ghost.w = 0.46 * g3 * smooth(0.0008, 0.007, ghost.x);
    u.uGhost.value.set(ghost.x, ghost.x * 0.22 * wander(t * 0.4, 9), ghost.w);
    // …and eyes that hunt between near and far
    if ((focusT -= dt) <= 0) {
      focusT = rnd(1.8, 3.6);
      const far = u.uCol.value[(COLS - 1) / 2];
      focusTo = pick([7, far, 75, far * 0.5 + 4]);
    }
    if (steady > 0.6) focusTo = u.uCol.value[(COLS - 1) / 2];
    focus *= Math.exp(Math.log(focusTo / focus) * (1 - Math.exp(-dt * (steady > 0.6 ? 5 : 1.5))));
    u.uFocus.value = clamp(focus, 4, 90);
    u.uBlur.value = still ? 0 : (0.2 * g2 + 0.45 * g3 + 0.3 * g4) * (1 - 0.8 * steady * sat);
    u.uHaze.value = gone * g4;
    u.uSteady.value = steady * (1 - gone);
    u.uZone.value = lerp(1.2, 2.4, sat);
    if (!still && g2 > 0) {
      lookAround(dt);
      col = (col + 1) % COLS; // (one a frame: they don't have to be that fresh)
      u.uCol.value[col] = probe(yaw - Math.atan(((col / (COLS - 1)) * 2 - 1) * wide), around);
    }
    u.uLid.value = shut;
  });

  /** (console) mid-stumble: what your hand's on, and where that is in the picture (-1 … 1, up is +). */
  function caught() {
    const o = trip.t < trip.T * 0.8 && trip.on;
    if (!o) return null;
    const p = dir.set(o.x, o.y, o.z).project(W.camera);
    return { on: trip.at.table ? 'rail' : 'wall', side: trip.side > 0 ? 'right' : 'left', x: +p.x.toFixed(2), y: +p.y.toFixed(2), off: +nearest(trip.at.c, fp.pos.x, fp.pos.z).d.toFixed(2) };
  }

  let idle = 0;
  lookThrough({
    awake() {
      if (eyes.ready) return awake();
      // (the curtain lifted before there was time for it: a quiet moment, before you've found the bar)
      if (!eyes.warming && !document.hidden && (awake() || (!walkingIn() && ++idle > 240))) eyes.warm();
      return false;
    },
    sheet: () => eyes.fit(),
    look: (there) => (eyes.time ? eyes.timed(there) : eyes.draw(there)),
  });

  const api = {
    /** The shader and its picture, ready before the first drink (main.js prebuild()). */
    warm: () => eyes.warm(),
    /** The crosshair's on something you can click: it comes clear. (main.js onAim) */
    aim: (on) => (aimed = on),
    /** 💤 Your eyes fall shut (or open again) over `secs`. False: they can't yet, do it some other way. */
    shut(on, secs = 1) {
      if (!eyes.ready) return false;
      force.to = on ? 1 : 0;
      force.rate = 1 / secs;
      return true;
    },
    // ---------- (console) casino.drunk.level(3), .stumble(), .hic(), .blink(), .lost(), .state(), await .gpu() ----------
    /** Straight to a level (0 … 4) and held there; free() lets you sober up again. */
    level(n = 0) {
      n = clamp(Math.round(n), 0, 4);
      pinned = n || null;
      booze.sober(booze.bac() - LEVEL_AT[n]);
      bac = booze.bac();
      fresh = 0;
      k = n;
      return ['sober', 'tipsy', 'buzzed', 'drunk', 'wasted'][n];
    },
    free: () => ((pinned = null), 'on your own again'),
    stumble: () => stumble(1),
    hic,
    blink: () => shutEye(1),
    lost: loseIt,
    say: () => ((chatT = 0), 'somebody will'),
    gpu: () => eyes.cost(),
    state: () => ({
      depth: +k.toFixed(2), now: +e.toFixed(2), gates: [g1, g2, g3, g4].map((g) => +g.toFixed(2)), pinned, ready: eyes.ready, drawing: eyes.ready && awake(),
      reduced: still, steady: +steady.toFixed(2), hand: caught(), apart: +ghost.x.toFixed(4), focus: +focus.toFixed(1), lids: +lids().toFixed(2),
      view: Object.fromEntries(Object.entries(woozy.view).map(([n, v]) => [n, +v.toFixed(4)])), rollDeg: +((W.camera.rotation.z * 180) / Math.PI).toFixed(2), drift: +drift.angle.toFixed(3), seat: allWings().find((w) => w.seat > 0)?.id ?? null,
    }),
  };
  return api;
}
