// 📱 The phone, in 3D: a proper handset in your left hand, your right index finger tapping it, the
// casino carrying on behind it. It's drawn by the casino's own renderer (world.js), like everything
// else: no canvas or WebGL context of its own. Its screen is real HTML (pinned on the glass with
// CSS3DRenderer, which is just CSS transforms), so the apps are clickable; the glass over it is a
// hole cut in the picture, and your right hand's drawn over the lot. Plus the selfie camera scene.
//
// It's built once, while the browser's idle, and its shaders are compiled (and everything drawn once)
// in the background then (screen3d.js): taking it out never builds or compiles anything on the spot.
// Each hand is a couple of meshes, not thirty (bake3d.js: the knuckles are its bones).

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

const PHONE_W = 2.1;
const PHONE_H = 4.3;
export const SCREEN_PX = { w: 380, h: 800 };
const SCREEN_W = 1.92; // world units the HTML screen covers
const PX = SCREEN_W / SCREEN_PX.w;
const SCREEN_H = SCREEN_PX.h * PX;
const GLASS = 0.13; // the screen's surface, in front of the phone's middle
const ease = (t) => 1 - (1 - t) ** 3;
const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const HAND = 1; // the camera layer your right hand's on (it's drawn last, over everything)

// ---------- 🤚 your hands: the left one holds the phone, the right one's index finger taps ----------
// Both are built in centimetres. The left one's life size (it wraps round a 7 cm phone); the right
// one's smaller, so it doesn't hide half the screen it's tapping.
const LS = PHONE_W / 7.1;
const RS = 0.12;
const SLEEVES = { tux: 0x16161a, goldsuit: 0xe8c35a, sequin: 0x241034, tracksuit: 0xc0182a, leather: 0x1c1a1a, bathrobe: 0xf4efe6 };
const SHORT_SLEEVES = new Set(['tshirt', 'hawaiian', 'tank']);
function handMats(look = {}) {
  const tone = new THREE.Color(look.skin || '#f1c27d');
  // skin: soft, with a warm sheen at the edges (a cheap stand-in for light through skin)
  const skin = new THREE.MeshPhysicalMaterial({
    color: tone,
    roughness: 0.55,
    sheen: 0.7,
    sheenRoughness: 0.45,
    sheenColor: tone.clone().lerp(new THREE.Color(0xff7a5c), 0.55),
    clearcoat: 0.06,
    clearcoatRoughness: 0.6,
    emissive: tone.clone().multiplyScalar(0.025),
    envMapIntensity: 0.45, // less flat fill from the room: the key light models the knuckles
  });
  const nail = new THREE.MeshPhysicalMaterial({ color: tone.clone().lerp(new THREE.Color(0xf2b4a8), 0.35), roughness: 0.4, clearcoat: 0.4, clearcoatRoughness: 0.3, envMapIntensity: 0.4 });
  const top = look.top || 'tshirt';
  const shine = top === 'goldsuit' ? 0.7 : top === 'sequin' ? 0.55 : 0;
  const sleeve = new THREE.MeshStandardMaterial({ color: SLEEVES[top] ?? (look.shirt || '#2d5aa8'), roughness: top === 'leather' ? 0.42 : 0.82, metalness: shine, side: THREE.DoubleSide });
  const band = new THREE.MeshStandardMaterial({ color: sleeve.color.clone().multiplyScalar(0.78), roughness: 0.8, metalness: shine });
  const shirtCuff = top === 'tux' ? new THREE.MeshStandardMaterial({ color: 0xf4f4f0, roughness: 0.7 }) : null;
  return { skin, nail, sleeve, band, shirtCuff, short: SHORT_SLEEVES.has(top) };
}

/** A tapered capsule up +y, from radius r0 at 0 to r1 at len (rounded ends: neat joints). */
function taper(r0, r1, len, seg = 16) {
  const pts = [];
  for (let i = 0; i <= 5; i++) {
    const a = -Math.PI / 2 + (i / 5) * (Math.PI / 2);
    pts.push(new THREE.Vector2(Math.max(0, Math.cos(a) * r0), Math.sin(a) * r0));
  }
  for (let i = 0; i <= 5; i++) {
    const a = (i / 5) * (Math.PI / 2);
    pts.push(new THREE.Vector2(Math.max(0, Math.cos(a) * r1), len + Math.sin(a) * r1));
  }
  return new THREE.LatheGeometry(pts, seg);
}
/** A rotation whose +y is `y` and whose +z is as near `zHint` as it can be, then rolled about y. */
function basisQ(y, zHint, roll = 0) {
  const Y = y.clone().normalize();
  const Z = zHint.clone().addScaledVector(Y, -zHint.dot(Y)).normalize();
  const X = new THREE.Vector3().crossVectors(Y, Z);
  const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z));
  if (roll) q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), roll));
  return q;
}
/**
 * A finger (or a thumb): a chain of joints, each bent `flex[i]` toward the palm. Segments run up +y,
 * the nail's on +z, the palm side is -z. userData: joints, end (the middle of the fingertip's
 * rounded end), tip (the last segment's mesh), r (the fingertip's radius).
 */
function finger(mats, segs, flex) {
  const root = new THREE.Group();
  const joints = [];
  let parent = root;
  let y = 0;
  segs.forEach(([len, r0, r1], i) => {
    const j = new THREE.Group();
    j.position.y = y;
    j.rotation.x = -flex[i];
    parent.add(j);
    const m = new THREE.Mesh(taper(r0, r1, len), mats.skin);
    m.scale.z = 0.86; // a finger's a bit flatter than it is wide
    j.add(m);
    if (i === segs.length - 1) {
      const nail = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 8), mats.nail);
      nail.scale.set(r1 * 0.72, len * 0.46, r1 * 0.2);
      nail.position.set(0, len * 0.66, r1 * 0.76);
      nail.rotation.x = -0.12;
      j.add(nail);
      const end = new THREE.Object3D();
      end.position.y = len;
      j.add(end);
      Object.assign(root.userData, { end, tip: m, r: r1 });
    }
    joints.push(j);
    parent = j;
    y = len;
  });
  root.userData.joints = joints;
  return root;
}
/** Wrist, forearm and (if your top has them) a sleeve with a cuff, down -y from a group at the wrist. */
function forearm(mats, { r0, r1, len, sleeveAt }) {
  const g = new THREE.Group();
  const arm = new THREE.Mesh(taper(r0, r1, len), mats.skin);
  arm.rotation.x = Math.PI;
  arm.scale.z = 0.72;
  g.add(arm);
  if (!mats.short) {
    const sr0 = r0 + 1.0;
    const sr1 = r1 + 1.3;
    const sl = new THREE.Mesh(new THREE.CylinderGeometry(sr0, sr1, len, 28, 1, true), mats.sleeve);
    sl.position.y = -sleeveAt - len / 2;
    sl.scale.z = 0.82;
    g.add(sl);
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(sr0 + 0.15, sr0 + 0.2, 1.5, 28, 1, true), mats.band);
    cuff.position.y = -sleeveAt - 0.7;
    cuff.scale.z = 0.82;
    g.add(cuff);
    if (mats.shirtCuff) {
      const sc = new THREE.Mesh(new THREE.CylinderGeometry(r0 + 0.45, r0 + 0.55, 1.6, 24, 1, true), mats.shirtCuff);
      sc.position.y = -sleeveAt + 0.6;
      sc.scale.z = 0.78;
      g.add(sc);
    }
  }
  return g;
}

/** The left hand, round the back of the phone (it's a child of the handset; phone units). */
function leftHand(mats) {
  const g = new THREE.Group();
  g.scale.setScalar(LS);
  const palm = new THREE.Mesh(new RoundedBoxGeometry(7.0, 8.0, 2.4, 3, 1.0), mats.skin);
  palm.position.set(0.3, -5.4, -1.95);
  g.add(palm);
  // four fingers: behind the phone, round its right-hand edge, the tips just over the bezel
  const fq = basisQ(V(1, 0, 0), V(0, 0, -1));
  const fingers = [];
  for (const [y, l0, r] of [[-0.7, 4.6, 0.98], [-2.65, 4.9, 1.0], [-4.6, 4.7, 0.95], [-6.45, 4.0, 0.84]]) {
    const f = finger(mats, [[l0, r, r * 0.95], [1.7, r * 0.95, r * 0.88], [1.7, r * 0.88, r * 0.8]], [0, Math.PI / 2, 0.75]);
    f.quaternion.copy(fq);
    f.position.set(4.4 - l0, y, -1.35);
    g.add(f);
    fingers.push(f);
  }
  // the thumb, up the left-hand edge, its tip just over the edge of the glass (not over the apps)
  const thumb = finger(mats, [[3.8, 1.08, 0.98], [2.9, 0.98, 0.9], [2.4, 0.9, 0.82]], [0, 0.06, 0.12]);
  thumb.position.set(-4.45, -10.8, -1.5);
  thumb.quaternion.copy(basisQ(V(-0.04, 1, 0.26), V(-1, 0, -0.4)));
  g.add(thumb);
  const ball = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 12), mats.skin); // the ball of the thumb
  ball.scale.set(1.9, 3.0, 1.45);
  ball.position.set(-2.9, -7.4, -1.6);
  g.add(ball);
  // wrist and arm, down and away out of shot
  const arm = forearm(mats, { r0: 2.5, r1: 3.3, len: 26, sleeveAt: 4 });
  arm.position.set(0.2, -9.0, -2.0);
  arm.rotation.set(0.25, 0, -0.3);
  g.add(arm);
  g.userData = { fingers, thumb };
  return g;
}

/**
 * The right hand: index finger out, the others curled, the thumb tucked over the middle finger, the
 * back of the hand toward you. The overlay keeps the pad of the fingertip at the group's origin.
 * In the hand's own frame the fingers point up +y, the back of the hand is +z and the thumb is -x.
 */
function rightHand(mats) {
  const root = new THREE.Group();
  const hand = new THREE.Group();
  hand.scale.setScalar(RS);
  root.add(hand);
  // the palm, a little narrower and thinner toward the wrist
  const pg = new RoundedBoxGeometry(8, 9.4, 2.7, 3, 1.2);
  const pos = pg.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const f = (4.7 - pos.getY(i)) / 9.4;
    pos.setX(i, pos.getX(i) * (1 - 0.16 * f));
    pos.setZ(i, pos.getZ(i) * (1 - 0.1 * f));
  }
  const palm = new THREE.Mesh(pg, mats.skin);
  palm.position.set(0, -4.7, -0.1);
  hand.add(palm);
  // the pointing finger: three knuckles, relaxed
  const index = finger(mats, [[4.0, 1.0, 0.93], [2.4, 0.93, 0.85], [1.9, 0.85, 0.78]], [0.14, 0.3, 0.2]);
  index.position.set(-2.85, -0.2, 0.15);
  index.rotation.z = 0.04;
  hand.add(index);
  // the rest, curled into a fist (their first knuckles are the bumps on the back of the hand)
  const curled = [];
  for (const [x, y, l0, l1, l2, r] of [[-0.95, 0.1, 4.3, 2.7, 2.0, 0.95], [0.95, -0.2, 4.0, 2.5, 1.9, 0.9], [2.75, -0.9, 3.3, 2.0, 1.7, 0.8]]) {
    const f = finger(mats, [[l0, r, r * 0.94], [l1, r * 0.94, r * 0.88], [l2, r * 0.88, r * 0.82]], [1.45, 1.65, 1.05]);
    f.position.set(x, y, 0.1);
    f.rotation.z = x * -0.02;
    hand.add(f);
    curled.push(f);
  }
  // the thumb, tucked across the middle finger; the ball of it fills out the palm
  const thumb = finger(mats, [[3.6, 1.25, 1.08], [2.9, 1.08, 1.0], [2.4, 1.0, 0.9]], [0, 0.3, 0.4]);
  thumb.position.set(-3.5, -7.2, -0.9);
  thumb.quaternion.copy(basisQ(V(0.22, 0.8, -0.55), V(-1, 0, 0.3)));
  hand.add(thumb);
  const ball = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 12), mats.skin);
  ball.scale.set(2.3, 3.6, 1.7);
  ball.position.set(-2.6, -6.0, -1.0);
  hand.add(ball);
  // wrist, forearm, sleeve: bent down a little at the wrist, off out of the bottom right
  const arm = forearm(mats, { r0: 2.7, r1: 3.7, len: 30, sleeveAt: 4.2 });
  arm.position.set(0.2, -9.0, -0.2);
  arm.rotation.x = 0.32;
  hand.add(arm);
  root.userData = { hand, index, curled, thumb };
  return root;
}
// how the right hand's held, in the phone's frame: reaching in from the right, pointing up-left
// and in at the glass, back of the hand up toward you, turned a little so you see the thumb side
// (low and from the side: it hides as little of the screen as it can)
const HAND_Q = basisQ(V(-0.7, 0.42, -0.5), V(0, 0.3, 1), 0.25);

// ---------- what a tap looks like on the screen: a shadow under the finger, a ripple, a press ----------
const FX_CSS = `
.ph-fx{position:absolute;inset:0;pointer-events:none;z-index:60;overflow:hidden;border-radius:inherit}
.ph-fx i{position:absolute;left:0;top:0;border-radius:50%;pointer-events:none;opacity:0;will-change:transform,opacity}
.ph-fx .fx-sh{width:70px;height:70px;margin:-35px 0 0 -35px;background:radial-gradient(closest-side,rgba(0,0,0,.72),rgba(0,0,0,.34) 55%,rgba(0,0,0,0))}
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
const _ndc = new THREE.Vector2();
const _plane = new THREE.Plane();
const _ray = new THREE.Raycaster();
const _q = new THREE.Quaternion();
const _Z = new THREE.Vector3(0, 0, 1);
const CORNERS = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
const SWAY_DEG = [0, 0.35, 0.9, 1.6, 2.6]; // how far the room sways at each level of drunk (style.css)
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
   * screenEl: the phone's HTML screen (380×800 px). skin: the case you bought. look: your style (your
   * hands match it). drunk(): 0..1, how hard the phone is to use. onOutside(): you tapped past it.
   * Made once (it lives as long as the casino); show() and hide() take it out and put it away.
   * It's put together a piece at a time in the browser's spare moments (building()), or all that's
   * left of it at once if you get it out first (complete()): all in one go was a 54 ms hitch.
   */
  constructor(screenEl, { skin = 'graphite', look = null, drunk = () => 0, onOutside = null } = {}) {
    this.drunk = drunk;
    this.look = look || {};
    this.on = false;
    this.buzz = 0;
    this.steps = this.build(screenEl, skin, onOutside);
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

  *build(screenEl, skin, onOutside) {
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
    layer.addEventListener('pointerdown', (e) => (downOut = !screenEl.contains(e.target)));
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
    this.setSkin(skin);
    yield;
    // 🤚 your hands (setLook, a moment later: they're the biggest bit). The left holds the phone
    // (it's drawn with it); the right one's drawn after everything, so its finger's always in front
    // of the apps it's pressing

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
    fx.innerHTML = '<i class="fx-hand"></i><i class="fx-sh"></i>';
    screenEl.appendChild(fx);
    [this.fxHand, this.fxSh] = fx.children;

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
    this.anim = null;
    this.shown = 0;
    this.buzz = 0;
    this.t = 0;
    this.on = false;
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
    if (!this.leftHand) this.setLook(this.look);
    return compileQuietly(this.scene, this.camera)
      .then(() => prime(this.scene, this.camera))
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
    };
    if (this.warmed) compileQuietly(this.scene, this.camera).then(() => prime(this.scene, this.camera)).then(swap);
    else swap();
  }

  /** Your hands, in your skin tone and your sleeves. */
  setLook(look = {}) {
    for (const _ of this.dress(look));
  }
  /** The same, one hand at a time (for the browser's spare moments); they go on together. */
  *dress(look = {}) {
    this.look = look;
    const key = [look.skin, look.top, look.shirt].join('|');
    if (key === this.lookKey) return;
    const mats = handMats(look);
    const left = leftHand(mats);
    rig(left);
    yield;
    if (key === this.lookKey) return disposeTree(left); // (they went on meanwhile)
    const right = rightHand(mats);
    rig(right);
    right.traverse((o) => o.layers.set(HAND));
    right.visible = this.on && this.shown > 0.02;
    this.lookKey = key;
    const old = [this.leftHand, this.rightHand];
    const oldMats = this.handMats;
    this.handMats = mats;
    this.leftHand = left;
    this.rightHand = right;
    this.phone.add(left);
    this.scene.add(right);
    for (const g of old) disposeTree(g);
    if (oldMats) Object.values(oldMats).forEach((m) => m?.isMaterial && m.dispose());
  }

  /** Out it comes (open() animates it). */
  show() {
    if (this.on) return;
    this.on = true;
    setStill(true); // (the casino's shadows hold still while you look at your phone: far fewer draws)
    this.layer.hidden = false;
    this.sized = false;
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
    // (drunk, the room sways: the box round it is bigger than it is)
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
    this.dist = Math.max((PHONE_H * f) / (h * 0.88), (PHONE_W * f) / (w * 0.9));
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
    this.t += dt;
    if (!this.sized) this.resize();
    if (!this.sized) return;
    this.frame(dt, this.t);
    // (a shader the GPU's still making, on a cold start: the last picture stays up a frame or two
    // rather than the whole casino waiting for it)
    if (this.shown > 0 && stillMaking(this.scene)) return;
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
      if (this.shown > 0) {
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
    if (this.anim) {
      this.anim.t = Math.min(1, this.anim.t + dt / this.anim.dur);
      this.shown = this.anim.to ? ease(this.anim.t) : 1 - ease(this.anim.t);
      if (this.anim.t >= 1) {
        const done = this.anim.done;
        this.anim = null;
        done?.();
        if (!this.on) return;
      }
    }
    const k = this.shown;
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

    // rises from below, turning to face you; tilts a little with the mouse
    p.position.set(this.restX + (1 - k) * 0.6, -(1 - k) * 9 + Math.sin(t * 1.3) * 0.02, 0);
    p.rotation.set((1 - k) * 0.9 + this.pointer.y * 0.06, (1 - k) * -0.5 + this.pointer.x * 0.08, (1 - k) * 0.25);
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
    this.holdHand(t, pr);

    this.pointFinger(dt, t, d, k);
    if (d >= 0.2 !== this.tipsy) {
      this.tipsy = d >= 0.2;
      this.screen.element.classList.toggle('ph-tipsy', this.tipsy);
    }
    this.fc++;
    if (!this.down) this.hover(k);
    this.updateFx(k);
    this.cover(k, d);
  }

  /**
   * Tell the casino where the phone is on the screen, all the way up and held steady: whatever's
   * wholly behind it needn't be drawn. (Drunk, the room sways under it, a degree or two round the
   * middle of the screen: the box is that much smaller.)
   */
  cover(k, d) {
    if (k < 0.999 || this.anim || !this.rect) return setCover(null);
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
    // in the drunker you are: the room rotates up to SWAY_DEG under it (style.css, "Being drunk")
    const { width: pw, height: ph } = this.rect;
    const swing = ((SWAY_DEG[Math.ceil(d * 4 - 0.001)] ?? SWAY_DEG[4]) * Math.PI) / 180 * Math.hypot(pw, ph) * 0.5;
    const mx = 0.03 + swing / (pw * 0.5);
    const my = 0.03 + swing / (ph * 0.5);
    setCover(x1 - x0 > 4 * mx && y1 - y0 > 4 * my ? { x0: x0 + mx, y0: y0 + my, x1: x1 - mx, y1: y1 - my } : null);
  }

  /** The left hand grips a bit when you tap, and its thumb shifts about now and then. */
  holdHand(t, pr) {
    const { fingers, thumb } = this.leftHand.userData;
    for (const f of fingers) f.userData.joints[2].rotation.x = -(0.75 + 0.12 * pr);
    const shift = Math.sin(t * 0.41) * Math.sin(t * 0.23 + 1);
    const tj = thumb.userData.joints;
    tj[0].rotation.z = shift * 0.06;
    tj[1].rotation.x = -(0.06 + 0.08 * pr + shift * 0.05);
    tj[2].rotation.x = -(0.12 + 0.1 * pr);
    this.leftHand.position.z = -0.015 * pr;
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

    const r = this.rightHand;
    const { hand, index } = r.userData;
    r.position.set(this.tipX, this.tipY, tip.z);
    p.localToWorld(r.position);
    // lined up with the phone, reaching up-left; it turns a bit to reach across, and dips as it presses
    _q.setFromAxisAngle(_Z, THREE.MathUtils.clamp(-this.tipX * 0.14, -0.2, 0.2) + Math.sin(t * 0.8) * 0.05 * d);
    r.quaternion.copy(p.quaternion).multiply(_q).multiply(HAND_Q);
    // the finger: the knuckles give a little as it presses and the tip flattens on the glass
    const pr = this.press;
    const j = index.userData.joints;
    j[0].rotation.x = -(0.14 - 0.05 * pr);
    j[1].rotation.x = -(0.3 + 0.08 * pr);
    j[2].rotation.x = -(0.2 - 0.34 * pr);
    const tipMesh = index.userData.tip;
    tipMesh.scale.set(1 + 0.1 * pr, 1 - 0.04 * pr, 0.86 * (1 - 0.16 * pr));
    // put the pad of the fingertip (the bit nearest the glass) exactly on the tip point
    r.updateMatrixWorld(true);
    _n.set(0, 0, 1).transformDirection(p.matrixWorld);
    _c.setFromMatrixPosition(index.userData.end.matrixWorld).addScaledVector(_n, -index.userData.r * RS);
    r.worldToLocal(_c);
    hand.position.sub(_c);
    // it comes up with the phone (from the bottom right), and goes away with it
    r.position.x += (1 - k) * 3;
    r.position.y -= (1 - k) * 7;
    r.visible = k > 0.02;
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

  open(done) {
    this.show();
    this.anim = { t: 0, dur: 0.55, to: 1, done };
  }
  close(done) {
    this.anim = { t: 0, dur: 0.4, to: 0, done };
  }
  vibrate() {
    this.buzz = 0.4;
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
    this.dave.root.position.set(-1.25, -0.25, -1.3);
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
    c.position.set(0.35 + Math.sin(t * 1.1) * 0.05 * d, 2.15 + Math.sin(t * 0.9) * 0.04 * d, 2.35);
    c.lookAt(0, 1.85, 0);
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
