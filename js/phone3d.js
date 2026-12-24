// 📱 The phone, in 3D: out of your pocket and up in your left hand, your right index finger tapping it,
// the casino carrying on behind it. It's drawn by the casino's own renderer (world.js), like everything
// else: no canvas or WebGL context of its own. Its screen is real HTML (pinned on the glass with
// CSS3DRenderer, which is just CSS transforms), so the apps are clickable; the glass over it is a
// hole cut in the picture, and your right hand's drawn over the lot. Plus the selfie camera scene.
//
// It's built once, while the browser's idle, and its shaders are compiled (and everything drawn once)
// in the background then (screen3d.js): taking it out never builds or compiles anything on the spot.
// The hands are your own (hands3d.js, sculpted: hand-rig.js), one draw each.

import * as THREE from 'three';
import { CSS3DRenderer, CSS3DObject } from 'three/addons/renderers/CSS3DRenderer.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildAvatar, animateAvatar, disposeAvatar } from './avatar.js';
import { buildDave } from './dave.js';
import { caseMaterial, caseExtras } from './skins.js';
import { getRenderer, roomEnv, frameHooks, setCover, setStill } from './world.js';
import { screens, compileQuietly, prime, stillMaking } from './screen3d.js';
import { rig, unrig } from './bake3d.js';
import { Arms, hands } from './hands3d.js';
import { pull } from './body3d.js';
import { FINGERS, half, whole } from './hand-rig.js';

const PHONE_W = 2.1;
const PHONE_H = 4.3;
export const SCREEN_PX = { w: 380, h: 800 };
const SCREEN_W = 1.92; // world units the HTML screen covers
const PX = SCREEN_W / SCREEN_PX.w;
const SCREEN_H = SCREEN_PX.h * PX;
const GLASS = 0.13; // the screen's surface, in front of the phone's middle
const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const HAND = 1; // the camera layer your right hand's on (it's drawn last, over everything)

// ---------- 🤲 your hands: the left one holds the phone, the right one's index finger taps ----------
// They're your own (hands3d.js, body3d.js: your skin, your sleeves, your ink), an arm for each,
// sewn from the very same numbers as the ones out in the casino: nothing new goes to the GPU. The left
// one's life size (it wraps round a 7 cm phone); the right one's smaller, so it doesn't hide half the
// screen it's tapping. Ways and spots are in the phone's own frame: x across it, y up it, z out of the glass.
const LIFE = (PHONE_W / 7.1) * 43; // an avatar's unit is about 43 cm of you
const TAPPER = LIFE * 0.67;
const TURN = new THREE.Quaternion(0, 1, 0, 0); // (an avatar faces +z, you look down -z. Its own way back, too)
// How it's held, by whose hand (fingers: how shut each one is, index to little, then the thumb), with a
// case on it and without. Measured against the real hand, not guessed: every finger's on it and none's
// in it. thumb: how far that swings over from where the fist has it, to lie along the edge of the glass
// (axis × angle, the hand's own); off: the same before it's come to rest, clear of the edge.
const HOLD = {
  m: {
    cased: { at: V(-0.057, -0.897, -0.428), point: V(0.604, 0.786, -0.13), palm: V(0.451, 0.252, 0.856), fingers: [0.251, 0.447, 0.663, 0.75, 0.277], thumb: V(-0.269, -0.424, 0.181), off: V(-0.5, -0.2, -0.1) },
    bare: { at: V(-0.082, -0.865, -0.382), point: V(0.588, 0.79, -0.173), palm: V(0.467, 0.249, 0.849), fingers: [0.283, 0.492, 0.705, 0.788, 0.243], thumb: V(-0.248, -0.347, 0.164), off: V(-0.5, 0, -0.2) },
  },
  f: {
    cased: { at: V(0.139, -0.757, -0.53), point: V(0.652, 0.755, -0.073), palm: V(-0.048, -0.256, 0.965), fingers: [0.272, 0.499, 0.705, 0.737, 0.24], thumb: V(-0.385, -0.381, -0.039), off: V(-0.6, 0, -0.5) },
    bare: { at: V(0.094, -0.717, -0.493), point: V(0.61, 0.783, -0.124), palm: V(-0.085, -0.328, 0.941), fingers: [0.316, 0.511, 0.712, 0.77, 0.202], thumb: V(-0.316, -0.413, 0.001), off: V(-0.5, -0.5, -0.1) },
  },
};
const HOLD_ELBOW = [0.15, -1, 0.1];
// …and how you tap: reaching in from the right, low and from the side, back of the hand up to you (the
// other knuckles clear of the glass)
const TAP = { point: V(-0.64, 0.5, -0.62), palm: V(-0.15, -0.3, -1), elbow: [0.6, -1, 0], fingers: [0.12, 1.05, 1.2, 1.25, 0.6] };
const SHOULDER = V(0, -2, 0.6); // the feet of that arm, from its fingertip (in avatars): its shoulder's well below the picture
const PAD = 0.0055; // how far the soft end of your finger is out from the bone in it (in avatars)

const skins = new Map(); // your own skin and sleeves (body3d.js) → the same, under the phone's own lights
function skinOf(m) {
  let s = skins.get(m);
  if (!s) {
    s = m.clone();
    s.onBeforeCompile = m.onBeforeCompile;
    s.customProgramCacheKey = m.customProgramCacheKey;
    s.dispose = () => {}; // (kept, whatever you change into)
    s.envMapIntensity = 0.55; // less flat fill from the room: the key light models the knuckles
    skins.set(m, s);
  }
  return s;
}
/** Only the one arm of a pair (0 the right, 1 the left): the other one would hang about in the picture. */
function oneArm({ mesh: { geometry: g }, person }, i) {
  const ix = g.index.array, { start, count } = g.drawRange, P = g.attributes.position.array, side = person.B.skeleton.arms[i].wr[0];
  const keep = new Uint32Array(count);
  let n = 0;
  for (let t = start; t < start + count; t += 3) {
    if (P[ix[t] * 3] * side > 0) (keep[n++] = ix[t]), (keep[n++] = ix[t + 1]), (keep[n++] = ix[t + 2]);
  }
  g.setIndex(new THREE.BufferAttribute(keep.slice(0, n), 1));
  g.setDrawRange(0, n);
}
/** One of your arms to put in the picture (null: you're one of the old round people, who never had fingers). */
function sleeves(who, i, layer, size) {
  const r = Arms.of(who);
  if (!r) return null;
  const { B, yours } = r.person;
  // (B.own, not the one they're in out there: that's drawn in front of everything, and the fingers round
  // the back of the phone would be too)
  r.mesh.material = skinOf(B.own);
  r.mesh.layers.set(layer);
  r.root.scale.setScalar(size);
  r.root.quaternion.copy(TURN);
  oneArm(r, i);
  Object.assign(i ? r.armR : r.armL, { at: [0, 0, 0], point: [0, 0, 0], palm: [0, 0, 0] });
  r.first = yours.arms[i].first; // (its bones: hand-rig.js, from here on)
  // the end of its index finger, on the last bone of it: as far on again as that one's long
  const k1 = V().fromArray(yours.rest, (r.first + whole(0, 1)) * 3), k2 = V().fromArray(yours.rest, (r.first + whole(0, 2)) * 3);
  r.tip = k2.clone().addScaledVector(k2.clone().sub(k1), FINGERS[0].long[2] / FINGERS[0].long[1]);
  return r;
}
/** That bone of the arm's matrix, put on a spot of the hand as it was sculpted. */
function onBone(r, bone, v) {
  const M = r.person.skel.boneMatrices, b = (r.first + bone) * 16, { x, y, z } = v;
  return v.set(M[b] * x + M[b + 4] * y + M[b + 8] * z + M[b + 12], M[b + 1] * x + M[b + 5] * y + M[b + 9] * z + M[b + 13], M[b + 2] * x + M[b + 6] * y + M[b + 10] * z + M[b + 14]);
}
/** 👍 The thumb, swung v (axis × angle, the hand's own) about the root of it, once the strings are pulled. */
function swingThumb(r, v) {
  const M = r.person.skel.boneMatrices, a = v.length(), h = (r.first + 6) * 16;
  if (a < 1e-4) return;
  const at = onBone(r, whole(4, 0), _c.fromArray(r.person.yours.rest, (r.first + whole(4, 0)) * 3));
  _w.set(M[h] * v.x + M[h + 4] * v.y + M[h + 8] * v.z, M[h + 1] * v.x + M[h + 5] * v.y + M[h + 9] * v.z, M[h + 2] * v.x + M[h + 6] * v.y + M[h + 10] * v.z).divideScalar(a);
  // (the skin at the root of it goes half the way, and so on up: see hand-rig.js)
  for (let b = half(4, 0); b <= whole(4, 2); b++) {
    _q.setFromAxisAngle(_w, b === half(4, 0) ? a / 2 : a);
    for (let k = 0, o = (r.first + b) * 16; k < 4; k++, o += 4) {
      _v.fromArray(M, o);
      if (k === 3) _v.sub(at).applyQuaternion(_q).add(at);
      else _v.applyQuaternion(_q);
      _v.toArray(M, o);
    }
  }
}
/** Put a hand (0 the right, 1 the left) at `at` in the scene, held like `how` (ways turned by q). */
function reach(r, i, at, q, how, fingers) {
  const arm = i ? r.armR : r.armL;
  _w.copy(at).sub(r.root.position).applyQuaternion(TURN).divideScalar(r.root.scale.x).toArray(arm.at);
  _w.copy(how.point).applyQuaternion(q).applyQuaternion(TURN).toArray(arm.point);
  _w.copy(how.palm).applyQuaternion(q).applyQuaternion(TURN).toArray(arm.palm);
  arm.elbow = how.elbow ?? HOLD_ELBOW;
  arm.fingers = fingers;
}
/** Where its index finger ends, in the scene (once its strings are pulled). */
const tipOf = (r, out) => onBone(r, whole(0, 2), out.copy(r.tip)).multiplyScalar(r.root.scale.x).applyQuaternion(TURN).add(r.root.position);

// ---------- 👖 in and out of your pocket ----------
// One clock, 0 (in your pocket) to 1 (up), and it runs either way: change your mind halfway and the phone
// turns round where it is. Putting it away is getting it out, backwards.
const UP_S = 0.45;
const DOWN_S = 0.38;
const HURRY_S = 0.2; // (there's somebody to hit)
const CALM_S = 0.16; // reduced motion: it doesn't travel at all, it's just there
const REACH = 0.2; // your hand's in your pocket till here…
const WAKE = [0.6, 0.9]; // …and the screen comes on from here to here
const POCKET = 0.35; // on the way down: it's going in
const calm = () => document.body.classList.contains('reduce-motion') || !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const eased = (t) => ((t = clamp01(t)), t * t * (3 - 2 * t));
/** Up, a finger's breadth too far, and settled. */
const lift = (t) => 1 + 1.9 * (t - 1) ** 3 + 0.9 * (t - 1) ** 2;

// ---------- what a tap looks like on the screen: a shadow under the finger, a ripple, a press ----------
const FX_CSS = `
.ph-fx{position:absolute;inset:0;pointer-events:none;z-index:60;overflow:hidden;border-radius:inherit}
.ph-fx i{position:absolute;left:0;top:0;border-radius:50%;pointer-events:none;opacity:0;will-change:transform,opacity}
.ph-fx .fx-sh{width:70px;height:70px;margin:-35px 0 0 -35px;background:radial-gradient(closest-side,rgba(0,0,0,.72),rgba(0,0,0,.34) 55%,rgba(0,0,0,0))}
.ph-fx .fx-off{position:absolute;inset:0;background:#040406}
.ph-fx .fx-hand{width:250px;height:156px;margin:-78px 0 0 -125px;background:radial-gradient(closest-side,rgba(0,0,0,.3),rgba(0,0,0,.12) 60%,rgba(0,0,0,0))}
.ph-fx .fx-rip{width:84px;height:84px;margin:-42px 0 0 -42px;background:radial-gradient(closest-side,rgba(255,255,255,.65),rgba(255,255,255,.22) 62%,rgba(255,255,255,0));box-shadow:0 0 0 2px rgba(255,255,255,.6),0 0 0 3px rgba(0,0,0,.12)}
.ph-fx .fx-rip.miss{background:radial-gradient(closest-side,rgba(255,120,110,.6),rgba(255,120,110,.2) 62%,rgba(255,120,110,0));box-shadow:0 0 0 2px rgba(255,150,140,.65),0 0 0 3px rgba(0,0,0,.12)}
.ph-screen .ph-fhov{filter:brightness(1.16)}
.ph-screen .ph-app.ph-fhov{filter:none}
.ph-screen .ph-app.ph-fhov .ph-icon{scale:1.07;filter:brightness(1.12);box-shadow:0 0 0 2px rgba(255,255,255,.45),0 10px 22px rgba(0,0,0,.5)}
.ph-screen.ph-tipsy .ph-app:hover:not(.ph-fhov) .ph-icon,.ph-screen.ph-tipsy .ph-app:active .ph-icon{transform:none;box-shadow:0 6px 14px rgba(0,0,0,.35)}
`;
function fxStyle() {
  if (document.getElementById('ph-fx-style')) return;
  const s = document.createElement('style');
  s.id = 'ph-fx-style';
  s.textContent = FX_CSS;
  document.head.appendChild(s);
}
const PRESSABLE = 'button, a[href], input, select, textarea, label, [role=button], [data-app]';

// scratch space, so the frame loop allocates nothing
const _n = new THREE.Vector3();
const _o = new THREE.Vector3();
const _v = new THREE.Vector3();
const _c = new THREE.Vector3();
const _w = new THREE.Vector3();
const _s = new THREE.Vector3();
const _ndc = new THREE.Vector2();
const _plane = new THREE.Plane();
const _ray = new THREE.Raycaster();
const _q = new THREE.Quaternion();
const _Z = new THREE.Vector3(0, 0, 1);
const CORNERS = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
const DOUBLE = 0.08; // how far apart you see double at the worst of it, of half the view (drunk3d.js)
const HIT_MS = 24; // the quickest we look up what's under your finger again (about 40 times a second)
const HIT_STALE_MS = 250; // ...and the longest we trust the last answer while nothing seems to change

// the glass over the screen: a rounded hole cut in the picture, so the HTML screen under it shows
// through (the corners match the screen's own 38 px)
function holeGeometry() {
  const w = SCREEN_W / 2;
  const h = SCREEN_H / 2;
  const r = 38 * PX;
  const s = new THREE.Shape();
  s.moveTo(-w + r, -h);
  s.lineTo(w - r, -h);
  s.quadraticCurveTo(w, -h, w, -h + r);
  s.lineTo(w, h - r);
  s.quadraticCurveTo(w, h, w - r, h);
  s.lineTo(-w + r, h);
  s.quadraticCurveTo(-w, h, -w, h - r);
  s.lineTo(-w, -h + r);
  s.quadraticCurveTo(-w, -h, -w + r, -h);
  return new THREE.ShapeGeometry(s, 8);
}
const holeMaterial = () =>
  new THREE.ShaderMaterial({
    vertexShader: 'void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'void main() { gl_FragColor = vec4(0.0); }',
    blending: THREE.NoBlending, // (it writes "nothing here", it doesn't paint over)
    toneMapped: false,
  });

function disposeTree(o) {
  if (!o) return;
  unrig(o);
  o.removeFromParent();
  o.traverse((n) => {
    n.geometry?.dispose();
    [].concat(n.material || []).forEach((m) => {
      m.map?.dispose();
      m.dispose();
    });
  });
}

export class PhoneOverlay {
  /**
   * screenEl: the phone's HTML screen (380×800 px). skin: the case you bought. drunk(): 0..1, how hard
   * the phone is to use. onOutside(): you tapped past it. onRight(): the right button, anywhere.
   * cue(what): it's time for a noise ('rustle': your pocket, 'click': the screen, on or off).
   * Made once (it lives as long as the casino); show() and hide() take it out and put it away.
   * It's put together a piece at a time in the browser's spare moments (building()), or all that's
   * left of it at once if you get it out first (complete()): all in one go was a 54 ms hitch.
   */
  constructor(screenEl, { skin = 'graphite', drunk = () => 0, onOutside = null, onRight = null, cue = () => {} } = {}) {
    this.drunk = drunk;
    this.cue = cue;
    this.on = false;
    this.buzz = 0;
    this.u = 0; // 0 in your pocket .. 1 up in front of you
    this.v = 0; // …and how fast that's going
    this.way = 0; // 1 coming out, -1 going back, 0 neither
    this.tucked = false; // your hands out in the casino are down at your pocket (hands3d.js)
    this.steps = this.build(screenEl, skin, onOutside, onRight);
  }

  /** The rest of it, a piece at a time (for the browser's spare moments). */
  *building() {
    if (this.steps) yield* this.steps;
    this.steps = null;
  }
  /** ...or all that's left of it, now. */
  complete() {
    for (const _ of this.building());
    return this;
  }

  *build(screenEl, skin, onOutside, onRight) {
    const r = getRenderer();
    // the layer: exactly over the casino's canvas. The screen's HTML underneath, the picture (the
    // phone and your hands, with the hole where the screen shows through) on top
    const layer = (this.layer = document.createElement('div'));
    layer.className = 'phone-layer';
    layer.hidden = true;
    const css = (this.css = new CSS3DRenderer());
    css.domElement.className = 'ph-css';
    layer.appendChild(css.domElement);
    // overflow:hidden still scrolls when a focused button inside wants into view: that slides the
    // whole screen off the handset, so keep the layer pinned
    css.domElement.addEventListener('scroll', () => css.domElement.scrollTo(0, 0));
    const pic = (this.pic = document.createElement('canvas'));
    pic.className = 'ph-pic';
    pic.width = pic.height = 1;
    layer.appendChild(pic);
    this.ctx = pic.getContext('2d');
    document.body.appendChild(layer);
    // a tap past the phone puts it away (a tap on it is the screen's, and so is a drag that started on it)
    let downOut = false;
    layer.addEventListener('pointerdown', (e) => {
      downOut = e.button === 0 && !screenEl.contains(e.target);
      if (e.button === 2) onRight?.();
    });
    layer.addEventListener('click', (e) => downOut && !screenEl.contains(e.target) && onOutside?.());
    layer.addEventListener('wheel', (e) => e.preventDefault(), { passive: false }); // the page stays put behind the phone
    yield;

    const scene = (this.scene = new THREE.Scene());
    scene.environment = roomEnv(r, () => new RoomEnvironment()); // the casino's one reflection map
    // one set of lights for the phone and both hands (warm, from the casino's glow on the right)
    const lights = [new THREE.HemisphereLight(0xfff4ea, 0x1a1016, 0.55), new THREE.DirectionalLight(0xfff6ee, 1.9), new THREE.DirectionalLight(0xffc9a0, 0.5)];
    lights[1].position.set(-2, 4, 6);
    lights[2].position.set(5, -1, 3);
    for (const l of lights) {
      l.layers.enableAll();
      scene.add(l);
    }
    this.camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
    yield;

    // the handset: graphite body, glossy black glass, buttons down the side
    const phone = (this.phone = new THREE.Group());
    phone.add(new THREE.Mesh(new RoundedBoxGeometry(PHONE_W, PHONE_H, 0.24, 6, 0.28), new THREE.MeshStandardMaterial({ color: 0x2b2d33, metalness: 0.85, roughness: 0.3 })));
    yield;
    const glass = new THREE.Mesh(
      new RoundedBoxGeometry(PHONE_W - 0.08, PHONE_H - 0.08, 0.02, 4, 0.24),
      new THREE.MeshPhysicalMaterial({ color: 0x050507, roughness: 0.05, clearcoat: 1, metalness: 0.2 })
    );
    glass.position.z = 0.118;
    phone.add(glass);
    const btnMat = new THREE.MeshStandardMaterial({ color: 0x3a3d44, metalness: 0.85, roughness: 0.3 });
    for (const [x, y, h] of [[PHONE_W / 2 + 0.01, 0.9, 0.5], [-PHONE_W / 2 - 0.01, 1.1, 0.3], [-PHONE_W / 2 - 0.01, 0.6, 0.5]]) {
      const b = new THREE.Mesh(new RoundedBoxGeometry(0.05, h, 0.1, 2, 0.02), btnMat);
      b.position.set(x, y, 0);
      phone.add(b);
    }
    // the hole for the screen: after the glass (and the thumb over the edge, which it doesn't cut)
    const hole = new THREE.Mesh(holeGeometry(), holeMaterial());
    hole.position.z = GLASS + 0.001;
    hole.renderOrder = 1;
    phone.add(hole);
    yield;
    rig(phone); // (body, glass and buttons: two meshes)
    yield;
    // the HTML screen, on the glass
    this.screen = new CSS3DObject(screenEl);
    this.screen.scale.setScalar(PX);
    this.screen.position.z = GLASS;
    phone.add(this.screen);
    scene.add(phone);
    // on the page from the start (it's three that puts it there, the first time it's drawn): brought out
    // straight on an app, the app's 3D found its canvas nowhere, and gave up on it for good
    css.setSize(1, 1);
    css.render(scene, this.camera);
    this.setSkin(skin);
    yield;
    // 🤲 your hands (dress()). The left holds the phone (it's drawn with it); the right one's drawn
    // after everything, so its finger's always in front of the apps it's pressing
    this.dress();
    yield;

    // where the fingertip is, in the phone's frame (x, y on the glass; z is how high above it)
    this.tipL = new THREE.Vector3(0.6, -1.2, GLASS + 0.4);
    this.tipX = this.tipL.x; // ...plus the drunk tremor
    this.tipY = this.tipL.y;
    this.tipV = new THREE.Vector2(); // its speed (a spring: it overshoots when you're drunk)
    this.aim = new THREE.Vector3(); // where the mouse points, on the glass
    this.grab = new THREE.Vector2(); // while you hold a press: where the finger is, from where you point
    this.press = 0; // 0 hovering .. 1 pressed into the glass
    this.down = false;
    this.downAt = -1e9;
    this.tapPending = false;
    this.kick = 0; // the little jolt a tap gives the phone
    this.fc = 0;
    this.hovEl = null;
    this.pressEl = null;
    this.pressAnim = null;
    this.tipsy = false;
    this.fxAt = { x: NaN, y: NaN, l: NaN, on: null };
    // what's under your finger is only looked up when it could have changed (hover()): asking the
    // page is a hit test through the 3D screen, and on a freshly opened app a whole layout too
    this.hit = { x: NaN, y: NaN, at: -1e9, domFc: -1e9, dirty: true };
    this.mo = new MutationObserver(() => {
      this.hit.domFc = this.fc;
      this.hit.dirty = true;
    });
    this.mo.observe(screenEl, { childList: true, subtree: true, characterData: true });
    screenEl.addEventListener('scroll', () => (this.hit.dirty = true), true); // (a list scrolled under it)

    // the shadow of your finger and hand on the screen, and the tap ripples
    fxStyle();
    yield;
    const fx = (this.fx = document.createElement('div'));
    fx.className = 'ph-fx';
    fx.innerHTML = '<i class="fx-hand"></i><i class="fx-sh"></i><b class="fx-off"></b>';
    screenEl.appendChild(fx);
    [this.fxHand, this.fxSh, this.fxOff] = fx.children;
    this.offAt = 1; // (how dark the screen is)

    this.pointer = { x: 0, y: 0 };
    this.rect = { left: 0, top: 0, width: 1, height: 1 };
    this.onMove = (e) => {
      const b = this.rect;
      this.pointer.x = ((e.clientX - b.left) / b.width) * 2 - 1;
      this.pointer.y = ((e.clientY - b.top) / b.height) * 2 - 1;
    };
    this.onDown = (e) => this.touchDown(e);
    this.onUp = () => (this.down = false);
    // drunk, you tap where your finger is, not where you meant to
    css.domElement.addEventListener('click', (e) => this.misTap(e), true);

    this.size = new THREE.Vector2();
    this.ro = new ResizeObserver(() => (this.sized = false));
    this.ro.observe(r.domElement);
    addEventListener('resize', () => (this.sized = false));
    this.t = 0;
    this.worldAt = -1e9;
    // drawn with the casino, just before it (that's what the hook's for: its canvas is free then).
    // When the casino isn't drawing (a screen of its own is up), the phone keeps itself going
    frameHooks.push(() => {
      this.worldAt = performance.now();
      if (this.on) this.draw();
    });
  }

  /** Compile everything in the background, then draw it all once (the casino does this while it's idle). */
  warm() {
    this.dress();
    // (ahead of the apps, and of whatever else is for later: it's what you reach for first)
    return compileQuietly(this.scene, this.camera, { rank: 2 })
      .then(() => prime(this.scene, this.camera, 2))
      .then(() => (this.warmed = true));
  }

  /** A new case: built now, swapped in once its shaders are ready (so buying one never freezes). */
  setSkin(skin) {
    if (skin === this.skin) return;
    this.skin = skin;
    const g = new THREE.Group();
    const cm = caseMaterial(skin);
    if (cm) {
      // a slightly bigger shell behind the phone, so its rim shows all round the screen
      const shell = new THREE.Mesh(new RoundedBoxGeometry(PHONE_W + 0.16, PHONE_H + 0.16, 0.3, 6, 0.34), cm);
      shell.position.z = -0.04;
      g.add(shell);
    }
    const extras = caseExtras(skin, PHONE_W + 0.16, PHONE_H + 0.16);
    g.add(extras);
    g.userData.dangle = extras.userData.dangle;
    rig(g); // (forty-four diamonds: one mesh)
    g.visible = false;
    this.phone.add(g);
    const swap = () => {
      if (this.skin !== skin) return disposeTree(g); // (and another one's on its way)
      disposeTree(this.caseG);
      g.visible = true;
      this.caseG = g;
      this.hug = cm ? 'cased' : 'bare'; // (your fingers close that bit further round it without one)
    };
    if (this.warmed) compileQuietly(this.scene, this.camera, { rank: 2 }).then(() => prime(this.scene, this.camera, 2)).then(swap);
    else swap();
  }

  /** 🤲 Your hands, off whatever you're wearing out there right now (you3d.js): new clothes, new sleeves,
   *  on the very frame the rest of you changes (the old ones' numbers are gone from the GPU by then). */
  dress() {
    const who = hands()?.also?.a ?? null;
    if (who === this.who) return;
    this.who = who;
    for (const r of [this.left, this.right]) {
      if (!r) continue;
      r.root.removeFromParent();
      Arms.drop(r);
    }
    this.left = who && sleeves(who, 1, 0, LIFE);
    this.right = who && sleeves(who, 0, HAND, TAPPER);
    for (const r of [this.left, this.right]) r && this.scene.add(r.root);
    // (hands that only turned up after everything was warmed up: their shader's made in the background
    // first, once. Everybody after that has the same one)
    if (this.warmed && this.left && !this.gloved) {
      const both = [this.left.mesh, this.right.mesh];
      for (const m of both) m.visible = false;
      compileQuietly(this.scene, this.camera, { rank: 2 }).then(() => both.forEach((m) => (m.visible = true)));
    }
    this.gloved ||= !!this.left;
    this.grip = this.left && HOLD[this.left.person.sex]; // (cased, or bare)
    this.curl = [0, 0, 0, 0, 0]; // (the left one's fingers, right now)
    this.poke = [...TAP.fingers];
  }

  /** Out it comes (open() animates it). */
  show() {
    if (this.on) return;
    this.on = true;
    setStill(true); // (the casino's shadows hold still while you look at your phone: far fewer draws)
    this.layer.hidden = false;
    this.sized = false;
    this.u = 0;
    this.last = performance.now();
    this.tipsy = !this.tipsy; // (so the screen gets told, first frame)
    this.hit.x = NaN; // (and what's under your finger gets looked up afresh)
    this.hit.dirty = true;
    addEventListener('pointermove', this.onMove);
    addEventListener('pointerdown', this.onDown, true);
    addEventListener('pointerup', this.onUp, true);
    addEventListener('pointercancel', this.onUp, true);
    addEventListener('blur', this.onUp);
    const tick = () => {
      this.raf = requestAnimationFrame(tick);
      if (performance.now() - this.worldAt > 60) this.draw(); // (the casino's not drawing: keep going)
    };
    this.raf = requestAnimationFrame(tick);
  }
  /** Away (close() animates it first). */
  hide() {
    if (!this.on) return;
    this.on = false;
    this.u = this.v = this.way = 0;
    this.tuck(false);
    setCover(null);
    setStill(false);
    this.layer.hidden = true;
    cancelAnimationFrame(this.raf);
    removeEventListener('pointermove', this.onMove);
    removeEventListener('pointerdown', this.onDown, true);
    removeEventListener('pointerup', this.onUp, true);
    removeEventListener('pointercancel', this.onUp, true);
    removeEventListener('blur', this.onUp);
    this.down = false;
    this.tapPending = false;
    this.pressAnim?.cancel();
    this.pressAnim = this.pressEl = null;
    this.hovEl?.classList.remove('ph-fhov');
    this.hovEl = null;
    this.fxAt.on = null;
  }

  resize() {
    const c = getRenderer().domElement;
    const w = c.clientWidth;
    const h = c.clientHeight;
    if (!w || !h) return;
    this.sized = true;
    // (if the page has it tilted or scaled, the box round it isn't its own size: go by the middle)
    const b = c.getBoundingClientRect();
    const left = b.left + (b.width - w) / 2;
    const top = b.top + (b.height - h) / 2;
    Object.assign(this.layer.style, { left: `${left}px`, top: `${top}px`, width: `${w}px`, height: `${h}px` });
    this.rect = { left, top, width: w, height: h };
    this.css.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    // distance so the phone fills ~88% of the height, or the width on narrow screens
    const f = h / 2 / Math.tan((this.camera.fov * Math.PI) / 360);
    this.dist = Math.max((PHONE_H * f) / (h * 0.88), (PHONE_W * f) / (w * 0.8)); // (room for your fingers round it)
    this.camera.position.set(0, 0, this.dist);
    this.camera.lookAt(0, 0, 0);
    // in your left hand: on wide screens, left of the middle (your right hand comes in from the right)
    const shiftPx = w > 900 ? -w * 0.1 : 0;
    this.restX = (shiftPx * this.dist) / f;
  }

  /** One frame: the phone moves, then it's drawn into the casino's canvas and copied up to its own. */
  draw() {
    const r = getRenderer();
    if (!r) return;
    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    screens.outAt = now;
    this.t += dt;
    if (!this.sized) this.resize();
    if (!this.sized) return;
    this.frame(dt, this.t);
    // (a shader the GPU's still making, on a cold start: the last picture stays up a frame or two
    // rather than the whole casino waiting for it)
    if (stillMaking(this.scene)) return;
    const main = r.domElement;
    r.getSize(this.size);
    const exp = r.toneMappingExposure;
    try {
      // the apps' own scenes first (each in a corner, copied out to its spot on the screen)...
      screens.draw(dt, this.screenScale());
      // ...then the phone and your hands, over nothing at all
      r.setScissorTest(false);
      r.setViewport(0, 0, this.size.x, this.size.y);
      r.setClearColor(0x000000, 0);
      r.clear(true, true, true);
      if (this.u > 0) {
        this.camera.layers.set(0);
        r.toneMappingExposure = 1;
        r.render(this.scene, this.camera);
        r.clearDepth();
        this.camera.layers.set(HAND);
        r.toneMappingExposure = 0.88;
        r.render(this.scene, this.camera);
      }
    } finally {
      this.camera.layers.set(0);
      r.toneMappingExposure = exp;
    }
    const pic = this.pic;
    if (pic.width !== main.width || pic.height !== main.height) {
      pic.width = main.width;
      pic.height = main.height;
    }
    this.ctx.globalCompositeOperation = 'copy';
    this.ctx.drawImage(main, 0, 0);
    this.css.render(this.scene, this.camera);
  }

  /** How big the screen's shown: CSS pixels per pixel of the phone's screen. */
  screenScale() {
    _v.set(0, SCREEN_H / 2, GLASS);
    this.phone.localToWorld(_v).project(this.camera);
    const y0 = _v.y;
    _v.set(0, -SCREEN_H / 2, GLASS);
    this.phone.localToWorld(_v).project(this.camera);
    return ((Math.abs(y0 - _v.y) / 2) * this.rect.height) / SCREEN_PX.h;
  }

  frame(dt, t) {
    this.dress(); // (changed clothes?)
    const still = calm();
    if (this.way && !this.travel(dt, still)) return;
    const u = this.u;
    const low = still ? 0 : 1 - lift(clamp01((u - REACH) / (1 - REACH))); // how far it is from up
    const p = this.phone;
    const d = this.drunk?.() || 0;

    // the press: down fast, up a little slower, and held long enough that you always see it
    const now = performance.now();
    const held = this.down || now - this.downAt < 130;
    const want = held ? 1 : 0;
    this.press += (want - this.press) * (1 - Math.exp(-dt * (want > this.press ? 40 : 14)));
    if (this.tapPending && this.press > 0.55) this.touched();
    if (!held && this.pressAnim) this.unpress();
    this.kick = Math.max(0, this.kick - dt * 8);

    // up from your left pocket, lying in your hand, then turned to face you; tilts a little with the mouse
    p.position.set(this.restX - low * 1.4, -low * 6.8 + (still ? 0 : Math.sin(t * 1.3) * 0.02), -low * 0.6);
    p.rotation.set(low * -0.95 + this.pointer.y * 0.06, low * 0.6 + this.pointer.x * 0.08, low * 0.4);
    // the Dave keychain swings
    const dangle = this.caseG?.userData.dangle;
    if (dangle) dangle.rotation.z = Math.sin(t * 2.2) * 0.35 + (this.buzz > 0 ? Math.sin(t * 40) * 0.3 : 0);
    if (this.buzz > 0) {
      this.buzz -= dt;
      p.position.x += Math.sin(t * 90) * 0.02;
      p.rotation.z += Math.sin(t * 70) * 0.01;
    }
    // drunk: the hand holding it won't keep still
    if (d > 0) {
      p.position.x += (Math.sin(t * 1.7) + Math.sin(t * 0.63) * 0.7) * 0.22 * d;
      p.position.y += (Math.sin(t * 1.31 + 1) + Math.sin(t * 0.47) * 0.6) * 0.18 * d;
      p.rotation.z += Math.sin(t * 0.9) * 0.09 * d;
      p.rotation.y += Math.sin(t * 0.7 + 2) * 0.07 * d;
    }
    // your finger pushes it back a couple of mm, tipping it away from where you press, and the tap
    // gives it a tiny haptic shiver
    const pr = this.press;
    p.position.z -= 0.06 * pr;
    p.rotation.x -= 0.03 * pr * (this.tipL.y / (PHONE_H / 2));
    p.rotation.y += 0.03 * pr * (this.tipL.x / (PHONE_W / 2));
    if (this.kick > 0) {
      p.position.x += Math.sin(t * 120) * 0.006 * this.kick;
      p.rotation.z += Math.sin(t * 97) * 0.004 * this.kick;
    }
    p.updateMatrixWorld();
    this.holdHand(t, pr, u);

    this.pointFinger(dt, t, d, still ? 1 : eased((u - 0.45) / 0.55));
    if (d >= 0.2 !== this.tipsy) {
      this.tipsy = d >= 0.2;
      this.screen.element.classList.toggle('ph-tipsy', this.tipsy);
    }
    this.fc++;
    if (!this.down) this.hover(u);
    this.updateFx(u);
    this.cover(u, d);
  }

  /** On its way out of your pocket, or back in. false: it's in there. */
  travel(dt, still) {
    const from = this.u;
    const want = this.way / (still ? CALM_S : this.way > 0 ? UP_S : this.hurry ? HURRY_S : DOWN_S);
    this.v += (want - this.v) * (1 - Math.exp(-dt * 35)); // (turned round halfway: it swings round, it doesn't jerk)
    const u = (this.u = clamp01(from + this.v * dt));
    if (from < WAKE[0] && u >= WAKE[0]) this.cue('click');
    if (this.way < 0) {
      if (from > WAKE[1] && u <= WAKE[1]) this.cue('click');
      if (from > POCKET && u <= POCKET) this.cue('rustle');
      if (u < POCKET) this.tuck(false); // (that's one hand free: up they come again)
    }
    // (reduced motion: it fades in where it is)
    this.layer.style.opacity = still && u < 1 ? u.toFixed(3) : '';
    const off = still ? 0 : 1 - eased((u - WAKE[0]) / (WAKE[1] - WAKE[0]));
    if (off !== this.offAt) this.fxOff.style.opacity = (this.offAt = off).toFixed(3);
    if (u !== (this.way > 0 ? 1 : 0)) return true;
    this.way = this.v = 0;
    this.tuck(false);
    const done = this.done;
    this.done = null;
    done?.();
    return this.on;
  }
  /** Your hands out there in the casino (hands3d.js) go down to your pocket for it, or they're yours again. */
  tuck(on) {
    const h = hands();
    if (on === this.tucked || !h || (on && h.asked)) return; // (somebody else has got them: they're busy)
    this.tucked = on;
    if (on) h.pose('down');
    else if (h.asked === 'down') h.pose(null);
  }

  /**
   * Tell the casino where the phone is on the screen, all the way up and held steady: whatever's
   * wholly behind it needn't be drawn. (Drunk, you see the casino double, and the other one peeps out
   * from behind it: the box is that much smaller.)
   */
  cover(u, d) {
    if (u < 1 || this.way || !this.rect) return setCover(null);
    const w = PHONE_W / 2 - 0.12; // (inside the rounded corners)
    const h = PHONE_H / 2 - 0.3;
    let x0 = -Infinity;
    let x1 = Infinity;
    let y0 = -Infinity;
    let y1 = Infinity;
    for (const [sx, sy] of CORNERS) {
      _v.set(sx * w, sy * h, 0).applyMatrix4(this.phone.matrixWorld).project(this.camera);
      if (sx < 0) x0 = Math.max(x0, _v.x);
      else x1 = Math.min(x1, _v.x);
      if (sy < 0) y0 = Math.max(y0, _v.y);
      else y1 = Math.min(y1, _v.y);
    }
    // a little in from its edges (things move between frames, and you bob as you walk), and further
    // in the drunker you are (DOUBLE)
    const mx = 0.03 + d * DOUBLE;
    const my = 0.03 + d * DOUBLE * 0.4;
    setCover(x1 - x0 > 4 * mx && y1 - y0 > 4 * my ? { x0: x0 + mx, y0: y0 + my, x1: x1 - mx, y1: y1 - my } : null);
  }

  /** The left hand goes wherever the phone goes, grips a bit when you tap, and its thumb shifts about now
   *  and then (it only comes to rest on the edge once the phone's up). */
  holdHand(t, pr, u) {
    const r = this.left;
    if (!r) return;
    const p = this.phone, how = this.grip[this.hug], c = this.curl;
    for (let i = 0; i < 4; i++) c[i] = how.fingers[i] + 0.04 * pr;
    c[4] = how.fingers[4] + 0.04 * pr;
    // your shoulder's under your eyes, and comes along some of the way
    r.root.position.set(this.restX * 0.5 + (p.position.x - this.restX) * 0.6, -2 * LIFE + p.position.y * 0.6, this.dist - 0.72 * LIFE + p.position.z);
    reach(r, 1, p.localToWorld(_c.copy(how.at)), p.quaternion, how, c);
    pull(r, performance.now() / 1000);
    const rest = eased((u - 0.7) / 0.3) - Math.max(0, Math.sin(t * 0.41) * Math.sin(t * 0.23 + 1)) * 0.12;
    swingThumb(r, _s.copy(how.off).lerp(how.thumb, rest));
  }

  /** Where the mouse points, on the glass, in the phone's frame. */
  aimLocal(out) {
    const p = this.phone;
    _n.set(0, 0, 1).transformDirection(p.matrixWorld);
    _o.set(0, 0, GLASS).applyMatrix4(p.matrixWorld);
    _ndc.set(this.pointer.x, -this.pointer.y);
    _ray.setFromCamera(_ndc, this.camera);
    _plane.setFromNormalAndCoplanarPoint(_n, _o);
    if (!_ray.ray.intersectPlane(_plane, out)) out.copy(_o);
    return p.worldToLocal(out);
  }

  // the right hand: its fingertip hovers over where the mouse is (slower, and shakier, drunk; and it
  // overshoots), then pokes down into the glass when you click
  pointFinger(dt, t, d, k) {
    const p = this.phone;
    const aim = this.aimLocal(this.aim);
    if (this.down) aim.set(aim.x + this.grab.x, aim.y + this.grab.y, aim.z); // a held finger stays put (and drags from there)
    const w = THREE.MathUtils.lerp(26, 7.5, d); // stiffness
    const z = THREE.MathUtils.lerp(1, 0.3, d); // damping: 1 lands spot on, drunk overshoots
    const tip = this.tipL;
    const v = this.tipV;
    const n = Math.ceil(dt * 120);
    const h = dt / Math.max(1, n);
    for (let i = 0; i < n; i++) {
      v.x += (w * w * (aim.x - tip.x) - 2 * z * w * v.x) * h;
      v.y += (w * w * (aim.y - tip.y) - 2 * z * w * v.y) * h;
      tip.x += v.x * h;
      tip.y += v.y * h;
    }
    // hovering a centimetre over the glass, bobbing a little; pressed, the pad squashes onto it
    const hover = 0.38 + Math.sin(t * 2.1) * 0.025 + Math.sin(t * 1.3 + 2) * 0.06 * d;
    tip.z = GLASS + THREE.MathUtils.lerp(hover, -0.012, this.press);
    // drunk: a tremor (that's in where you tap, too)
    const sx = (Math.sin(t * 11) + Math.sin(t * 17.3)) * 0.05 * d;
    const sy = (Math.sin(t * 13.1) + Math.sin(t * 7.7)) * 0.05 * d;
    this.tipX = tip.x + sx;
    this.tipY = tip.y + sy;

    const r = this.right;
    if (!r) return;
    r.root.visible = k > 0.02;
    if (!r.root.visible) return;
    // where the end of your finger goes (it comes up a moment after the phone, from the bottom right, and
    // goes away with it): the pad of it on the glass, so the bone's a bit off it
    const to = p.localToWorld(_c.set(this.tipX, this.tipY, tip.z));
    to.addScaledVector(_n.set(0, 0, 1).transformDirection(p.matrixWorld), PAD * TAPPER);
    to.x += (1 - k) * 3;
    to.y -= (1 - k) * 6;
    // lined up with the phone, reaching up-left; it turns a bit to reach across
    _q.setFromAxisAngle(_Z, THREE.MathUtils.clamp(-this.tipX * 0.14, -0.2, 0.2) + Math.sin(t * 0.8) * 0.05 * d).premultiply(p.quaternion);
    this.poke[0] = TAP.fingers[0] - 0.1 * this.press; // (the knuckles give a little as it presses)
    // the shoulder it's on: half as far as the finger goes, till that's as far as an arm is long
    const cx = THREE.MathUtils.clamp(to.x - this.restX, -1.4, 1.4) * 0.5, cy = THREE.MathUtils.clamp(to.y, -2, 2) * 0.5;
    r.root.position.set(to.x - cx, to.y - cy, to.z).addScaledVector(SHOULDER, TAPPER);
    // the hand there, see where the finger ends up, and the hand over by as much as it's out
    reach(r, 0, to, _q, TAP, this.poke);
    const now = performance.now() / 1000;
    pull(r, now);
    const at = r.armL.at, off = to.sub(tipOf(r, _v)).divideScalar(TAPPER);
    at[0] -= off.x; // (it faces the other way: x and z are)
    at[1] += off.y;
    at[2] -= off.z;
    pull(r, now);
  }

  // where your finger actually is, on the page
  tipOnPage() {
    _v.set(this.tipX, this.tipY, GLASS);
    this.phone.localToWorld(_v).project(this.camera);
    const r = this.rect;
    return { x: r.left + ((_v.x + 1) / 2) * r.width, y: r.top + ((1 - _v.y) / 2) * r.height };
  }
  /** The button (or app) on the phone's screen right under your fingertip. */
  underTip() {
    const { x, y } = this.tipOnPage();
    const el = document.elementFromPoint(x, y)?.closest?.(PRESSABLE);
    return el && this.screen.element.contains(el) ? el : null;
  }

  /**
   * Light up whatever's under your fingertip. Asking the page what's there (elementFromPoint) is a
   * hit test through the 3D screen every time, and the first time after an app's opened it lays
   * the whole new page out there and then, in the middle of the frame (a 200 ms hitch on Goals).
   * So it's only asked when the answer could have changed (the finger moved, the page changed or
   * scrolled), at most every HIT_MS, and never on a page the browser hasn't laid out itself yet.
   */
  hover(k) {
    const h = this.hit;
    const sx = this.tipX / PX + SCREEN_PX.w / 2;
    const sy = SCREEN_PX.h / 2 - this.tipY / PX;
    // up, near the glass and over the screen: anything else is nothing under it (no need to ask)
    if (!(k > 0.98 && this.tipL.z - GLASS < 0.6) || sx < 0 || sx > SCREEN_PX.w || sy < 0 || sy > SCREEN_PX.h) {
      h.x = NaN;
      return this.setHov(null);
    }
    if (this.hovEl && !this.hovEl.isConnected) this.setHov(null); // (its app redrew itself)
    const now = performance.now();
    const since = now - h.at;
    if (since < HIT_MS) return;
    // a page that's just gone in: the browser lays it out with this frame, we look after that
    // (unless the app keeps changing it every frame: then we ask anyway, now and then)
    if (this.fc - h.domFc < 3 && since < HIT_STALE_MS) return;
    const moved = Math.abs(sx - h.x) + Math.abs(sy - h.y) > 1.5;
    if (!moved && !h.dirty && since < HIT_STALE_MS) return;
    h.x = sx;
    h.y = sy;
    h.at = now;
    h.dirty = false;
    this.setHov(this.underTip());
  }
  setHov(el) {
    if (el === this.hovEl) return;
    this.hovEl?.classList.remove('ph-fhov');
    el?.classList.add('ph-fhov');
    this.hovEl = el;
  }

  touchDown(e) {
    if (e.button > 0) return;
    this.onMove(e);
    this.down = true;
    this.downAt = performance.now();
    this.tapPending = true;
    this.touchType = e.pointerType;
    this.aimLocal(this.aim);
    if ((this.drunk?.() || 0) < 0.2) {
      // sober: the finger's right where you point
      this.tipL.x = this.tipX = this.aim.x;
      this.tipL.y = this.tipY = this.aim.y;
      this.tipV.set(0, 0);
      this.grab.set(0, 0);
    } else this.grab.set(this.tipL.x - this.aim.x, this.tipL.y - this.aim.y);
    this.downEl = this.underTip();
    const meant = e.target?.closest?.(PRESSABLE);
    this.missed = !!meant && this.screen.element.contains(meant) && meant !== this.downEl;
  }

  /** The finger's on the glass: a ripple where it landed, the button goes in, the phone jolts. */
  touched() {
    this.tapPending = false;
    this.kick = 1;
    if (this.touchType === 'touch') navigator.vibrate?.(8);
    const sx = this.tipX / PX + SCREEN_PX.w / 2;
    const sy = SCREEN_PX.h / 2 - this.tipY / PX;
    if (sx > -20 && sx < SCREEN_PX.w + 20 && sy > -20 && sy < SCREEN_PX.h + 20) {
      const rip = document.createElement('i');
      rip.className = 'fx-rip' + (this.missed ? ' miss' : '');
      const at = `translate(${sx.toFixed(1)}px,${sy.toFixed(1)}px)`;
      this.fx.appendChild(rip);
      rip
        .animate(
          [
            { transform: `${at} scale(.2)`, opacity: 1 },
            { transform: `${at} scale(1)`, opacity: 0.75, offset: 0.35 },
            { transform: `${at} scale(1.7)`, opacity: 0 },
          ],
          { duration: 520, easing: 'cubic-bezier(.2,.7,.3,1)' }
        )
        .finished.then(() => rip.remove(), () => rip.remove());
    }
    this.unpress();
    const el = this.downEl;
    if (!el?.isConnected) return;
    const target = el.querySelector(':scope > .ph-icon') || el;
    const big = target.offsetWidth > 200;
    this.pressEl = target;
    this.pressScale = big ? '0.97' : '0.88';
    this.pressAnim = target.animate(
      [
        { scale: '1', filter: 'brightness(1)' },
        { scale: this.pressScale, filter: 'brightness(1.35)' },
      ],
      { duration: 80, easing: 'ease-out', fill: 'forwards' }
    );
  }
  unpress() {
    const a = this.pressAnim;
    if (!a) return;
    const el = this.pressEl;
    this.pressAnim = this.pressEl = null;
    if (el.isConnected) {
      el.animate(
        [
          { scale: this.pressScale, filter: 'brightness(1.35)' },
          { scale: '1.05', offset: 0.5 }, // springs back a touch past, then settles to whatever it was (hovered)
        ],
        { duration: 240, easing: 'ease-out' }
      );
    }
    a.cancel();
  }

  /** The finger's shadow on the screen: small and dark as it touches, bigger and fainter above it. */
  updateFx(k) {
    const sx = this.tipX / PX + SCREEN_PX.w / 2;
    const sy = SCREEN_PX.h / 2 - this.tipY / PX;
    const on = k > 0.98 && sx > -60 && sx < SCREEN_PX.w + 60 && sy > -60 && sy < SCREEN_PX.h + 60;
    const lift = clamp01((this.tipL.z - GLASS) / 0.45);
    const a = this.fxAt;
    if (on === a.on && Math.abs(sx - a.x) < 0.4 && Math.abs(sy - a.y) < 0.4 && Math.abs(lift - a.l) < 0.01) return;
    a.on = on;
    a.x = sx;
    a.y = sy;
    a.l = lift;
    const sh = this.fxSh.style;
    const hs = this.fxHand.style;
    if (!on) {
      sh.opacity = hs.opacity = '0';
      return;
    }
    // the light's up and to the left, so it falls down and to the right, further the higher you hover
    sh.transform = `translate(${(sx + 8 + lift * 30).toFixed(1)}px,${(sy + 10 + lift * 38).toFixed(1)}px) scale(${(0.6 + lift * 0.8).toFixed(3)})`;
    sh.opacity = (0.95 - lift * 0.6).toFixed(3);
    hs.transform = `translate(${(sx + 141 + lift * 38).toFixed(1)}px,${(sy + 85 + lift * 23).toFixed(1)}px) rotate(-59deg) scale(${(1 + lift * 0.2).toFixed(3)})`;
    hs.opacity = (0.9 - lift * 0.35).toFixed(3);
  }

  misTap(e) {
    const d = this.drunk?.() || 0;
    if (!e.isTrusted || d < 0.2) return; // sober (or nearly): you hit what you aim at
    // compare the buttons, not the elements: the gap between two apps "contains" both of them
    const hit = this.underTip();
    const meant = e.target.closest?.(PRESSABLE) || null;
    if (hit === meant) return; // your finger's on what you meant (or on nothing either way)
    e.preventDefault();
    e.stopPropagation();
    hit?.click(); // ...or on nothing at all: a miss
  }

  open(done = null) {
    if (!this.on) this.v = 1 / UP_S; // (your hand's on its way there already)
    this.show();
    this.layer.classList.remove('away');
    this.way = 1;
    this.done = done;
    this.tuck(true);
    this.cue('rustle');
  }
  /** hurry: there's somebody to hit. */
  close(done = null, hurry = false) {
    if (this.way >= 0 && this.u === 1) this.v = -1 / DOWN_S;
    this.layer.classList.add('away'); // (the casino gets its clicks back straight away)
    this.way = -1;
    this.hurry = hurry;
    this.done = done;
    this.tuck(true);
  }
  vibrate() {
    if (this.on) this.buzz = 0.4;
  }
}

// ---------- the front camera: you, the casino behind you, maybe Dave ----------
// One of it, kept: the camera app shows it on its screen (screen3d.js draws it with the casino's
// renderer), and takes the photo off that screen.
export class SelfieCam {
  constructor({ look }) {
    const s = (this.scene = new THREE.Scene());
    s.background = new THREE.Color(0x12060a);
    s.environment = roomEnv(getRenderer(), () => new RoomEnvironment()); // so gold looks gold
    s.add(new THREE.HemisphereLight(0xffe8f0, 0x200a10, 0.8));
    const key = new THREE.DirectionalLight(0xfff0e0, 1.7);
    key.position.set(1, 3, 4);
    s.add(key);
    const pink = new THREE.PointLight(0xff5aa0, 12, 10, 1.5);
    pink.position.set(-2, 3, -1);
    s.add(pink);
    this.exposure = 1;
    this.emote = 'wave';
    this.drunk = 0;
    this.t = 0;

    // the casino behind you: slot machines and out-of-focus lights
    const cols = [0xff2d9a, 0x2de0ff, 0xffd23f, 0xb066ff, 0x5ee08f];
    const cab = new THREE.MeshStandardMaterial({ color: 0x1a1a22, roughness: 0.5 });
    const cabGeo = new THREE.BoxGeometry(1.1, 2.2, 0.8);
    const scrGeo = new THREE.PlaneGeometry(0.8, 0.6);
    const scr = cols.map((c) => new THREE.MeshBasicMaterial({ color: c }));
    for (let i = 0; i < 9; i++) {
      const m = new THREE.Mesh(cabGeo, cab);
      m.position.set(-5 + i * 1.25, 1.1, -6);
      s.add(m);
      const screen = new THREE.Mesh(scrGeo, scr[i % cols.length]);
      screen.position.set(m.position.x, 1.6, -5.59);
      s.add(screen);
    }
    const bokehTex = (() => {
      const c = document.createElement('canvas');
      c.width = c.height = 64;
      const x = c.getContext('2d');
      const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
      g.addColorStop(0, 'rgba(255,255,255,0.9)');
      g.addColorStop(0.6, 'rgba(255,255,255,0.5)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = g;
      x.fillRect(0, 0, 64, 64);
      return new THREE.CanvasTexture(c);
    })();
    // (flat discs facing the lens: the camera only ever wobbles, and they all go in one mesh)
    const bokeh = cols.map((c) => new THREE.MeshBasicMaterial({ map: bokehTex, color: c, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
    const disc = new THREE.PlaneGeometry(1, 1);
    for (let i = 0; i < 26; i++) {
      const b = new THREE.Mesh(disc, bokeh[i % cols.length]);
      b.position.set(-6 + Math.random() * 12, 0.5 + Math.random() * 5, -4.5 - Math.random() * 2);
      b.scale.setScalar(0.6 + Math.random() * 1.2);
      s.add(b);
    }
    this.camera = new THREE.PerspectiveCamera(52, 0.8, 0.1, 50);
    this.steps = this.build(look);
  }

  /** The rest, a piece at a time (for the browser's spare moments). */
  *building() {
    if (this.steps) yield* this.steps;
    this.steps = null;
  }
  finish() {
    for (const _ of this.building());
  }

  *build(look) {
    const s = this.scene;
    this.me = buildAvatar(look);
    rig(this.me.root);
    s.add(this.me.root);
    yield;
    // Dave, photobombing (he's always there; he only shows up sometimes)
    this.dave = buildDave();
    rig(this.dave.root);
    this.dave.root.position.set(...(this.dave.person ? [-1.15, 0.15, -1.05] : [-1.25, -0.25, -1.3]));
    this.dave.root.rotation.y = 0.5;
    this.dave.root.visible = false;
    s.add(this.dave.root);
    yield;
    // make it rain: bills tumbling down all around you (only for that emote)
    const billTex = (() => {
      const c = document.createElement('canvas');
      c.width = 128;
      c.height = 56;
      const x = c.getContext('2d');
      x.fillStyle = '#85bb65';
      x.fillRect(0, 0, 128, 56);
      x.strokeStyle = '#2e5a1c';
      x.lineWidth = 4;
      x.strokeRect(3, 3, 122, 50);
      x.fillStyle = '#2e5a1c';
      x.font = 'bold 30px Georgia, serif';
      x.textAlign = 'center';
      x.textBaseline = 'middle';
      x.fillText('$', 64, 30);
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      return t;
    })();
    const billMat = new THREE.MeshStandardMaterial({ map: billTex, side: THREE.DoubleSide, roughness: 0.8 });
    const billGeo = new THREE.PlaneGeometry(0.34, 0.15);
    this.bills = new THREE.Group();
    for (let i = 0; i < 34; i++) {
      const b = new THREE.Mesh(billGeo, billMat);
      b.userData = { x: -1.4 + Math.random() * 2.8, z: -0.8 + Math.random() * 1.8, speed: 0.4 + Math.random() * 0.5, phase: Math.random() * 10, spin: 1 + Math.random() * 3 };
      this.bills.add(b);
    }
    this.billList = [...this.bills.children]; // (the bills themselves, not the mesh they're drawn as)
    rig(this.bills); // (thirty-four bills, one mesh)
    s.add(this.bills);
    // the slot machines and the lights behind you: a couple of meshes
    rig(s, { keep: new Set([this.me.root, this.dave.root, this.bills]) });
  }

  warm() {
    this.finish();
    return compileQuietly(this.scene, this.camera).then(() => prime(this.scene, this.camera));
  }

  /** On the camera app's screen, in `box`. drunk: 0..4. dave: photobomb? emote: your pose. */
  show(box, { drunk = 0, dave = false, emote = 'wave' } = {}) {
    this.finish();
    this.hide();
    this.drunk = drunk;
    this.emote = emote;
    this.dave.root.visible = dave;
    const c = screens.claim(box);
    if (!c) return;
    this.canvas = c;
    screens.add(this, c);
  }
  hide() {
    if (!this.canvas) return;
    screens.drop(this);
    this.canvas = null;
  }

  setEmote(id) {
    this.emote = id;
  }

  setLook(look) {
    this.finish();
    disposeAvatar(this.me);
    this.me = buildAvatar(look);
    rig(this.me.root);
    this.scene.add(this.me.root);
  }

  tick(dt) {
    const t = (this.t += dt);
    animateAvatar(this.me, t, { pose: 'selfie', emote: this.emote });
    this.bills.visible = this.emote === 'moneyrain';
    if (this.bills.visible) {
      for (const b of this.billList) {
        const u = b.userData;
        const y = 3.4 - ((t * u.speed + u.phase) % 3.2);
        b.position.set(u.x + Math.sin(t * 1.5 + u.phase) * 0.15, y, u.z);
        b.rotation.set(t * u.spin, t * u.spin * 0.7, Math.sin(t + u.phase));
      }
    }
    if (this.dave.root.visible) {
      // photobomb: leans in, pulls a face, peace sign
      this.dave.body.rotation.z = -0.3 + Math.sin(t * 2) * 0.08;
      this.dave.armR.g.rotation.set(-2.8 + Math.sin(t * 5) * 0.2, 0, 0.3);
      this.dave.head.rotation.z = Math.sin(t * 1.7) * 0.2;
    }
    // arm's-length camera, with a drunk wobble
    const d = this.drunk;
    const c = this.camera;
    const aspect = this.canvas?.clientHeight ? this.canvas.clientWidth / this.canvas.clientHeight : c.aspect;
    if (Math.abs(aspect - c.aspect) > 1e-3) {
      c.aspect = aspect;
      c.updateProjectionMatrix();
    }
    // (a real person's head is half the size of the old ones: the lens comes in for it)
    const near = !!this.me.person;
    c.position.set((near ? 0.3 : 0.35) + Math.sin(t * 1.1) * 0.05 * d, (near ? 2.12 : 2.15) + Math.sin(t * 0.9) * 0.04 * d, near ? 1.95 : 2.35);
    c.lookAt(0, near ? 1.8 : 1.85, 0);
    c.rotateZ(-0.08 + Math.sin(t * 0.7) * 0.05 * d);
  }

  /** Take the photo: what's on the screen, plus drunk double vision and the caption. A JPEG data URL. */
  snap({ caption = '', drunk = this.drunk } = {}) {
    const src = this.canvas;
    if (!src || src.width < 2) return null;
    const c = document.createElement('canvas');
    c.width = 360;
    c.height = Math.round((360 * src.height) / src.width);
    const x = c.getContext('2d');
    x.drawImage(src, 0, 0, c.width, c.height);
    if (drunk >= 2) {
      // double vision
      x.globalAlpha = 0.35 + drunk * 0.05;
      x.drawImage(src, 8 + drunk * 3, 2, c.width, c.height);
      x.globalAlpha = 1;
    }
    x.font = 'bold 20px Inter, Arial, sans-serif';
    x.fillStyle = 'rgba(0,0,0,0.45)';
    x.fillRect(0, c.height - 38, c.width, 38);
    x.fillStyle = '#ffe9a8';
    x.fillText(caption, 12, c.height - 13);
    return c.toDataURL('image/jpeg', 0.82);
  }
}
