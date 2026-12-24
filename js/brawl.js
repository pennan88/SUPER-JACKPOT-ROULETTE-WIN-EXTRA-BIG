// 💥 BAR FIGHT. Click (or press V) and you punch whoever's in front of you, right, left, right, left: a
// friend from your 👯 room, the waiter, a regular at blackjack. Hold the right button and your arms are
// up in front of your face: a punch on those doesn't count, and if they went up just in time, the next
// one you throw is a big one. (The hands themselves are hands3d.js's.)
//
// And somewhere in this casino, behind a painting nobody's meant to straighten, there's a room with a golden revolver in it. Four bullets, then it's gone for a long
// while. Shoot a regular at a table and they're out of there; shoot a friend (or punch them three
// times) and they're on the carpet with something stupid to read, then back at the roulette table
// with whatever was riding on their hand given back (main.js knockedOut()). No blood, ever: people
// fall over like they've been told a bad joke.
//
// Friends go through the room server (online.js hit()): your browser says who you hit, theirs falls
// over. Everybody else just reacts here, in your game.

import * as THREE from 'three';
import { EYE_H, FLOOR, allWings, frameHooks, here, toWorld, world } from './world.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RAIL, view } from './you3d.js';
import { IMPACT, comboMove, fuse, hands } from './hands3d.js';
import { DOORS, DOOR_H } from './floorplan.js';
import { bigCard, hurtWash, tagAt } from './paper3d.js';
import { secretRoom } from './secret3d.js';
import { aimAt, punchAt, gunState, takeGun, fired, dropped, reloaded, clock, hurt, healed, deathLines, COUNT, HP, BULLETS, GUN_BACK_MS, DEAD_MS, SAFE_MS, PUNCH_S, COUNTER_MS, nextSwing, sideOf, outcome } from './brawl-math.js';
import { gunRules, punches } from './worldcards.js';
import { acted } from './cardfx3d.js';
import { onPick } from './powerups.js';

/** The hidden room (main.js adds it before the hall's built): through the wall in the hall's
 *  south-east corner, past the kitchen, behind a crooked painting. No sign, no archway: hall3d.js draws plain wall. */
export const SECRET = {
  id: 'secret', name: '???', emoji: '🖼️', color: '#d9ab52', secret: true,
  ...DOORS.secret, floor: 0, height: 30, // (eye: EYE_H, its box 22 square: floorplan.js)
  tell: 0, lit: false, floorColor: 0x1a0c08,
  isOpen: () => true, // (nothing to build: hall3d.js has its walls, and secret3d.js its things)
};
const STAND = new THREE.Vector3(SECRET.at[0], FLOOR, SECRET.at[1] + 15); // the gun's stand, hall units
const PUNCH_REACH = EYE_H * 0.85;
const SHOT_RANGE = 260;
const COMBO_MS = 900; // this soon after the last one, it's a combo
const SLOW = 0.45; // your arms up: you shuffle
const calm = () => document.body.classList.contains('reduce-motion') || matchMedia('(prefers-reduced-motion: reduce)').matches;
const OPEN_MS = 45000; // the wall stays down this long once you've found it (and while you're inside)
// people who aren't really here: a game of yours with its own screen
const AWAY = ['in-heist', 'in-show', 'kitchen-on', 'hangover-on', 'dreaming', 'bonus-active'];

const esc = (t) => String(t).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`); // (names go in the aim label's HTML)

/** 🔫 The Golden Persuader: a gold revolver with ivory grips, about a unit long; held at the origin
 *  (hands3d.js: that's the middle of a fist round its grip). .children[1]: the drum, it turns.
 *  There's only ever the one, really: everybody's is the same two meshes. */
export const buildRevolver = () => (persuader ??= makeRevolver()).clone();
export const GUN_SIZE = 0.62; // in a hand (avatar units)
// how it sits in a hand: the barrel's not quite where your fingers point. You're round behind it, the web
// of your thumb up under the hammer and your palm on the back of the grip
const SEAT = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0.06, 0.42, 0, 'YXZ')).setPosition(-0.03, 0.004, 0.01);
const MUZZLE = [0, 0.3, -0.87];
/** Put something on the gun, x, y, z of it (its barrel down -z). It can still spin about the barrel. */
const mount = (o, x, y, z) => (o.rotation.set(0.06, 0.42, 0, 'YXZ'), o.position.set(x, y, z).applyMatrix4(SEAT), o);
let persuader = null;
function makeRevolver() {
  const g = new THREE.Group();
  const AU = 0xf2b63c, IVORY = 0xeadfc4, DARK = 0x140d06;
  const parts = [];
  const add = (geo, color, rough, metal, m) => parts.push([m ? geo.applyMatrix4(m) : geo, color, rough, metal]);
  const M = (x, y, z, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z);
  // a side view ([ahead, up] …, cut out of a plate this thick), its edges broken
  const plate = (pts, thick, bevel, holes = []) => {
    const s = new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(z, y)));
    for (const h of holes) s.holes.push(new THREE.Path(h.map(([z, y]) => new THREE.Vector2(z, y))));
    const e = new THREE.ExtrudeGeometry(s, { depth: thick - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 10 });
    return e.translate(0, 0, -thick / 2 + bevel).rotateY(Math.PI / 2); // (its x: how far ahead, down -z)
  };
  const curve = (pts, n = 40) => new THREE.SplineCurve(pts.map(([z, y]) => new THREE.Vector2(z, y))).getPoints(n).map((p) => [p.x, p.y]);
  const UP = 0.3; // the bore, over your fist
  // the barrel, with a crown and a ring at the end of it, and what's under it
  const along = -Math.PI / 2;
  add(new THREE.LatheGeometry([[0.001, 0.2], [0.062, 0.2], [0.062, 0.3], [0.056, 0.32], [0.05, 0.78], [0.058, 0.79], [0.058, 0.835], [0.052, 0.845], [0.03, 0.845], [0.028, 0.82]].map(([r, y]) => new THREE.Vector2(r, y)), 28), AU, 0.2, 1, M(0, UP, 0, along));
  add(new THREE.CircleGeometry(0.029, 20), DARK, 0.9, 0, M(0, UP, -0.822, 0, Math.PI));
  add(new THREE.CapsuleGeometry(0.03, 0.4, 6, 14), AU, 0.24, 1, M(0, UP - 0.085, -0.46, along));
  add(plate([[0.24, UP + 0.045], [0.78, UP + 0.04], [0.78, UP + 0.068], [0.24, UP + 0.078]], 0.03, 0.006), AU, 0.3, 1);
  add(plate([[0.7, UP + 0.06], [0.775, UP + 0.06], [0.765, UP + 0.115], [0.75, UP + 0.12]], 0.018, 0.004), IVORY, 0.5, 0);
  // the frame, with a window in it for the drum
  add(plate([[-0.115, 0.185], [-0.105, 0.125], [0.3, 0.125], [0.3, UP + 0.055], [0.22, UP + 0.1], [-0.02, UP + 0.1], [-0.07, UP + 0.05]], 0.11, 0.014,
    [[[0.0, UP - 0.122], [0.0, UP + 0.075], [0.215, UP + 0.075], [0.215, UP - 0.122]]]), AU, 0.24, 1);
  add(new THREE.CylinderGeometry(0.016, 0.016, 0.24, 10), AU, 0.3, 1, M(0, UP, -0.11, along));
  // the trigger guard, the trigger, the hammer
  const bow = new THREE.CatmullRomCurve3([[0.03, 0.14], [0.035, 0.06], [0.1, 0.02], [0.18, 0.04], [0.215, 0.14]].map(([z, y]) => new THREE.Vector3(0, y, -z)));
  add(new THREE.TubeGeometry(bow, 28, 0.013, 8), AU, 0.22, 1);
  add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0.12, 0.15], [0.105, 0.1], [0.12, 0.055]].map(([z, y]) => new THREE.Vector3(0, y, -z))), 10, 0.011, 8), AU, 0.3, 1);
  add(plate([[-0.03, UP + 0.02], [-0.075, UP + 0.1], [-0.13, UP + 0.13], [-0.125, UP + 0.15], [-0.05, UP + 0.14], [0.0, UP + 0.06]], 0.032, 0.006), AU, 0.28, 1);
  // ivory grips, swept back, with a gold stud either side
  const grip = curve([[0.055, 0.12], [0.045, 0.03], [0.05, -0.07], [0.036, -0.14], [0.0, -0.17], [-0.1, -0.16], [-0.118, -0.12], [-0.095, -0.05], [-0.082, 0.05], [-0.09, 0.12], [-0.05, 0.15], [0.03, 0.15], [0.055, 0.12]], 48);
  grip.pop();
  add(plate(grip, 0.105, 0.03), IVORY, 0.36, 0);
  for (const s of [-1, 1]) add(new THREE.SphereGeometry(0.022, 14, 8).scale(1, 1, 0.45), AU, 0.2, 1, M(s * 0.052, 0.06, 0.02, 0, Math.PI / 2));
  add(new THREE.TorusGeometry(0.034, 0.009, 8, 18), AU, 0.25, 1, M(0, -0.192, 0.06, 0, Math.PI / 2));
  const frame = fuse(parts);
  frame.geometry.applyMatrix4(SEAT);
  g.add(frame);
  // the drum: six chambers, fluted between them
  const drum = new THREE.CylinderGeometry(0.112, 0.112, 0.2, 60, 6);
  const p = drum.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), r = Math.hypot(x, z);
    if (r < 0.1) continue;
    const k = 1 - 0.2 * Math.max(0, Math.cos(Math.atan2(z, x) * 6)) ** 3 * (p.getY(i) > -0.05 ? 1 : 0);
    p.setX(i, x * k), p.setZ(i, z * k);
  }
  drum.computeVertexNormals();
  const holes = Array.from({ length: 6 }, (_, i) => new THREE.CircleGeometry(0.024, 14).rotateX(-Math.PI / 2).translate(Math.cos((i + 0.5) * Math.PI / 3) * 0.068, 0.1012, Math.sin((i + 0.5) * Math.PI / 3) * 0.068));
  const turning = fuse([[drum, AU, 0.22, 1], ...holes.map((h) => [h, DARK, 0.9, 0])].map(([q, ...o]) => [q.rotateX(along), ...o]));
  g.add(mount(turning, 0, UP, -0.108));
  return g;
}

function signTexture(lines) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.draw = (big, small) => {
    const g = c.getContext('2d');
    g.fillStyle = '#120a04';
    g.fillRect(0, 0, 512, 256);
    g.strokeStyle = '#d9ab52';
    g.lineWidth = 10;
    g.strokeRect(10, 10, 492, 236);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = '#ffd36b';
    g.font = '900 46px Georgia, serif';
    g.fillText(big, 256, 100, 470);
    g.fillStyle = '#f3ead2';
    g.font = 'italic 24px Georgia, serif';
    g.fillText(small, 256, 170, 470);
    t.needsUpdate = true;
  };
  t.draw(...lines);
  return t;
}

/**
 * @param people  () => [{ name, root (their hips), wing? (in a room: its units), k (avatar unit → the
 *                root's units), hit(kind) }]: everybody you could hit right now
 * @param knock   (id, kind) a friend got hit by somebody else (others3d.js knock())
 * @param onGuard () => your arms went up, or down: the room should hear it now, not in half a second
 * @param onDie   () => you're on the carpet: whatever you were playing, you're not now (main.js)
 * @param hall    hall3d.js's { panel, painting, mats } for the secret room's wall
 */
export function startBrawl({ store, sound, toast, people, knock, onDie, onGuard, hall }) {
  const W = world();
  const cam = W.camera;
  const fp = W.fp;
  const body = document.body;
  const wing = allWings().find((w) => w.id === SECRET.id);

  // ---------- 🖼️ the hidden room: a wall that sinks into the floor, and the gun on its stand ----------
  let openUntil = 0;
  let wallT = 0; // 0 shut … 1 down in the floor
  const things = new THREE.Group();
  W.scene.add(things);
  const onStand = buildRevolver();
  onStand.scale.setScalar(2.6);
  onStand.position.set(STAND.x, FLOOR + 10.4, STAND.z);
  // a beam of light from the ceiling (a cone that glows, not a light: lights cost the whole hall)
  const beam = new THREE.Mesh(
    new THREE.ConeGeometry(5, 20, 32, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xffe2a0, transparent: true, opacity: 0.1, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })
  );
  beam.position.set(STAND.x, FLOOR + 20, STAND.z);
  const signTex = signTexture(['PLEASE TOUCH', '']); // (how many bullets: engraved(), once you're looking)
  // (its marble stand, the ropes, its name in gold and the previous owners: secret3d.js)
  const treasury = secretRoom({ stand: STAND, mats: hall?.mats, sign: signTex });
  fp.colliders.push(...treasury.colliders);
  things.add(treasury.group, onStand, beam);
  const standHit = [treasury.hit, onStand];
  let signSays = '';

  const save = (g) => store.set('fr.gun', g);
  const rules = () => gunRules(BULLETS, GUN_BACK_MS); // 🔫 (six and half the wait, with the card)
  const gun = () => gunState(store.get('fr.gun', null), Date.now(), rules().bullets);
  const most = () => punches(HP); // 🥊 (five, with an iron chin)
  onPick(({ card }) => card.id === 'reload' && save(reloaded(store.get('fr.gun', null), Date.now(), rules())));
  const engraved = () => `${COUNT[rules().bullets][0].toUpperCase()}${COUNT[rules().bullets].slice(1)} bullets. One per customer. Be nice.`;

  // ---------- 🔫 the one in your hand (hands3d.js holds it), and what comes out of it ----------
  const arms = hands();
  const held = buildRevolver();
  const gun3 = buildRevolver(); // (the same, for when you're looking at yourself from behind)
  gun3.scale.setScalar(GUN_SIZE);
  // the flash: spikes of fire, round and ahead, gone again before you've blinked
  const spike = (r, l, x, y) => new THREE.ConeGeometry(r, l, 7, 1, true).translate(0, l / 2, 0).rotateX(-Math.PI / 2 + x).rotateY(y);
  const flash = new THREE.Mesh(
    mergeGeometries([spike(0.11, 0.62, 0, 0), ...[0, 1, 2, 3, 4].map((i) => spike(0.05, 0.3, 0.85, 0).rotateZ((i * Math.PI * 2) / 5)), new THREE.IcosahedronGeometry(0.1, 1)].map((g) => { const q = g.index ? g.toNonIndexed() : g; q.deleteAttribute('uv'); return q; })),
    new THREE.MeshBasicMaterial({ color: 0xffc95a, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide })
  );
  mount(flash, ...MUZZLE);
  flash.visible = false;
  held.add(flash);
  const flash3 = flash.clone();
  gun3.add(flash3);
  // the bullet's streak through the air
  const tracer = new THREE.Mesh(
    new THREE.CylinderGeometry(0.05, 0.05, 1, 6, 1, true).rotateX(Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0xffe9a8, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })
  );
  tracer.visible = false;
  tracer.frustumCulled = false;
  W.scene.add(tracer);
  // ✨ and what's left of it after the last one
  const BITS = 90;
  const glitter = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.07), new THREE.MeshStandardMaterial({ color: 0xffc23a, emissive: 0xc07a10, roughness: 0.2, metalness: 1 }), BITS);
  glitter.visible = false;
  glitter.frustumCulled = false;
  W.scene.add(glitter);
  const bits = Array.from({ length: BITS }, () => ({ at: new THREE.Vector3(), v: new THREE.Vector3(), spin: Math.random() * 6 }));
  let glitterT = -1;
  // all of it got ready in the background now, not on the frame you first need it
  arms?.ready(held, cam, W.scene, W.renderer);
  try {
    for (const o of [gun3, tracer, glitter]) W.renderer.compileAsync(o, cam, W.scene).catch(() => {});
  } catch {
    // (no compileAsync: it's compiled when it's first drawn)
  }

  let drawn = false; // the gun's out (clicks shoot); H puts it away
  let handT = 0; // how far out it's come: 0 behind your back … 1 up and pointing
  let grabT = -1; // s since you reached for it on its stand (-1: you haven't)
  let drumAt = 0;
  let cool = 0;
  let flashT = 0;
  let tracerT = 0;
  let shake = 0;
  let shakeWay = 1;

  // ---------- ❤️ you ----------
  let hpAt = most(); // how hurt you were when last hit…
  let hurtAt = 0; // …and when
  const hp = () => healed(hpAt, Date.now() - hurtAt, most());
  let deadT = -1; // seconds on the carpet, -1: alive
  let safeUntil = 0;

  // the touch buttons. (Hearts when you're hurt, bullets when you've the gun: a tag at the bottom of your
  // view; how you died: a stone. All paper3d.js)
  const hud = document.createElement('div');
  hud.className = 'bw-hud';
  hud.innerHTML = '<button type="button" class="bw-btn bw-punch" aria-label="Punch">👊</button><button type="button" class="bw-btn bw-block" aria-label="Block (hold)">🛡️</button>';
  (W.renderer.domElement.parentElement || body).appendChild(hud);
  const $ = (s) => hud.querySelector(s);
  const touch = matchMedia('(pointer: coarse)').matches;
  let fist = null; // what's on the 👊 button
  for (const b of hud.querySelectorAll('.bw-btn')) b.hidden = !touch;
  const swing = () => (armed() ? fire(centreRay()) : punch());
  // (as your thumb goes down, not as it comes up again)
  $('.bw-punch').addEventListener('pointerdown', (e) => (e.preventDefault(), sound.ensure(), swing()));
  $('.bw-punch').addEventListener('click', (e) => e.detail === 0 && swing()); // (a keyboard, or a screen reader)
  // 🛡️ up for as long as your thumb's on it
  const bb = $('.bw-block');
  bb.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    try {
      bb.setPointerCapture(e.pointerId);
    } catch {}
    guard(true);
  });
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) bb.addEventListener(t, () => guard(false));
  addEventListener('blur', () => guard(false)); // (your thumb's somewhere else now)
  for (const b of hud.querySelectorAll('.bw-btn')) b.addEventListener('contextmenu', (e) => e.preventDefault());

  // ---------- sounds (made on the spot: no files) ----------
  function noise(dur, vol, cutoff, delay = 0) {
    if (sound.muted) return;
    const ctx = sound.ensure();
    const t = ctx.currentTime + delay;
    const buf = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * dur), ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 2;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = cutoff;
    const g = ctx.createGain();
    g.gain.value = vol;
    src.connect(f).connect(g).connect(sound.bus());
    src.start(t);
  }
  const bang = (vol = 0.9) => (noise(0.5, vol, 2600), noise(0.9, vol * 0.7, 300));
  const thwack = (hard = 0) => {
    noise(0.12, 0.7 + hard * 0.2, 900);
    sound.blip(110 - hard * 40, 0.08 + hard * 0.1, 'square', 0.12);
    if (hard) noise(0.4, 0.8, 220), noise(0.06, 0.5, 5200);
  };
  const thud = () => (noise(0.16, 0.8, 320), sound.blip(74, 0.12, 'sine', 0.2)); // (on somebody's forearms)
  const whoosh = (hard = 0) => noise(0.2 + hard * 0.12, 0.2 + hard * 0.15, 1700 - hard * 700);
  /** Your head's rocked: k, how hard. */
  const rattle = (k) => {
    if (calm()) return;
    shake = Math.max(shake, k);
    shakeWay = Math.random() < 0.5 ? -1 : 1;
  };

  // ---------- who's who ----------
  const v = new THREE.Vector3();
  function targets() {
    const out = [];
    for (const p of people()) {
      p.root.getWorldPosition(v);
      const s = p.wing ? p.wing.s : 1;
      const at = p.wing ? toWorld(p.wing, v, new THREE.Vector3()) : v.clone();
      out.push({ ...p, at, k: p.k * s });
    }
    return out;
  }
  const centreRay = () => (fp.ray.setFromCamera(new THREE.Vector2(0, 0), cam), fp.ray);
  // in no state to fight: sat at a game, on the phone, in a scene of your own, or dead
  const busy = () => deadT >= 0 || fp.blocked() || fp.frozen || allWings().some((w) => w.seat > 0.02);

  // ---------- 🛡️ your arms up in front of your face ----------
  let upAt = null; // when they went up (null: they're down)
  let counterUntil = 0; // a well-timed one: till then, the next punch is a big one
  /** Up (true: they went) or down. The right button, held (fpcontrols.js), or the 🛡️ on a touch screen. */
  function guard(up) {
    if (up) {
      if (busy()) return false;
      if (upAt == null) {
        upAt = Date.now();
        fp.slow = SLOW;
        noise(0.09, 0.16, 1200);
        onGuard?.();
      }
      return true;
    }
    if (upAt == null) return false;
    upAt = null;
    fp.slow = 1;
    onGuard?.();
    return false;
  }

  // ---------- 👊 the punch: a right, then a left, then a right ----------
  let swings = 0; // how many you've thrown (it says which hand, too: brawl-math.js sideOf)
  let combo = 0;
  let lastAt = -1e9;
  let asked = -1e9; // you clicked while the last one was still going (or your arms were up): that one's next
  let landing = null; // one on its way to somebody's nose
  function punch() {
    if (busy()) return false;
    const now = performance.now();
    if (cool > 0 || upAt != null) {
      asked = now;
      return false;
    }
    asked = -1e9;
    cool = PUNCH_S;
    combo = now - lastAt < COMBO_MS ? combo + 1 : 0;
    lastAt = now;
    swings = nextSwing(swings); // (friends see you swing, hit or miss: others3d.js)
    const hard = Date.now() < counterUntil ? 1 : 0;
    counterUntil = 0;
    arms?.punch(sideOf(swings), hard ? 'hook' : comboMove(combo), hard);
    whoosh(hard);
    landing = { t: IMPACT, hard };
    return true;
  }
  /** …and there it is. */
  function land({ hard }) {
    if (busy()) return;
    const list = targets();
    const i = punchAt(fp.pos, fp.yaw, list, PUNCH_REACH);
    if (i < 0) return;
    const p = list[i];
    if (p.block) thud();
    else thwack(hard);
    rattle(p.block ? 0.35 : 0.45 + hard * 0.55);
    if (hard && !p.block) glitz(p.at, p.k);
    p.hit('punch');
  }
  /** ✨ a big one: gold sparks off their chin. */
  function glitz(at, k) {
    v.set(at.x, at.y + 1.75 * k, at.z).lerp(cam.position, 0.12);
    burst(v, 34, 9);
  }
  function burst(at, n, speed) {
    glitterT = 0;
    glitter.count = calm() ? n >> 2 : n;
    glitter.visible = true;
    for (const b of bits) {
      b.at.copy(at).add(new THREE.Vector3().randomDirection().multiplyScalar(0.25));
      b.v.randomDirection().multiplyScalar(speed * (0.3 + Math.random() * 0.7));
      b.v.y += speed * 0.35;
    }
  }

  const armed = () => drawn && gun().where === 'hand' && !busy() && upAt == null;
  const muzzle = (out) => (view.third ? flash3 : flash).getWorldPosition(out);
  function fire(ray) {
    const g = store.get('fr.gun', null);
    if (busy() || cool > 0 || upAt != null || handT < 0.8 || gunState(g, Date.now(), rules().bullets).where !== 'hand') return;
    cool = 0.5;
    flashT = 0.06;
    drumAt += Math.PI / 3; // (the next chamber's round)
    flash.rotation.z = flash3.rotation.z = Math.random() * 6;
    arms?.recoil();
    rattle(0.5);
    swings = nextSwing(swings, true); // (with the gun out, friends see a bang, not a jab)
    bang();
    const list = targets();
    const o = ray.ray.origin;
    const d = ray.ray.direction;
    const hit = aimAt(o, d, list, SHOT_RANGE);
    // the streak: from the muzzle to whoever (or into the distance)
    muzzle(v);
    const end = o.clone().addScaledVector(d, hit ? hit.dist : SHOT_RANGE);
    tracer.position.copy(v).lerp(end, 0.5);
    tracer.lookAt(end);
    tracer.scale.set(1, 1, v.distanceTo(end));
    tracer.visible = true;
    tracerT = 0.12;
    if (hit) list[hit.i].hit('shot');
    const next = fired(g, Date.now(), rules().back);
    save(next);
    if (next.back) {
      toast(`🔫 Click. That was the last one. The gun turns into gold glitter and blows away. Back on its stand in ${clock(next.back - Date.now())}.`);
      if (rules().back < GUN_BACK_MS) acted('reload', { line: 'Back in half the time' });
      burst(muzzle(v), BITS, 5);
      putAway();
    }
  }
  /** It's not in your hand any more, however it went. */
  function putAway() {
    drawn = false;
    handT = 0;
    grabT = -1;
    if (arms?.holding() === held) arms.hold(null);
    if (arms) (arms.gun3 = null), (arms.auto = upAt != null ? 'block' : 'guard');
  }
  /** Out from behind your back and up, or down and away again; or off its stand and once round your finger. */
  function handGun(dt) {
    if (!arms) return;
    // (sat at a game it's back in your belt: guns on the table are frowned upon)
    const want = drawn && gun().where === 'hand' && deadT < 0 && !allWings().some((w) => w.seat > 0.02);
    if (grabT >= 0) grabT += dt;
    const reaching = grabT >= 0 && grabT < 0.22;
    if (!reaching) handT = THREE.MathUtils.clamp(handT + (want ? dt : -dt) / 0.32, 0, 1);
    const inHand = arms.holding() === held;
    // it changes hands (yours, your belt) at the bottom of the swing, where nobody's looking
    const out = !reaching && handT > (want && grabT < 0 ? 0.45 : want ? 0 : 0.5);
    if (out && !inHand && !(arms.holding() && !arms.sips)) {
      arms.drop();
      arms.hold(held, { size: GUN_SIZE });
    } else if (!out && inHand) arms.hold(null);
    arms.gun3 = out ? gun3 : null;
    // (a twirl, off the stand)
    const spin = grabT >= 0 && !calm() ? 1 - THREE.MathUtils.smoothstep(grabT, 0.3, 0.85) : 0;
    if (inHand) held.rotation.x = -spin * Math.PI * 4;
    gun3.rotation.x = held.rotation.x;
    if (grabT > 0.9) grabT = -1;
    const drum = held.children[1];
    drum.rotation.z += (drumAt - drum.rotation.z) * Math.min(1, dt * 22);
    gun3.children[1].rotation.z = drum.rotation.z;
    arms.auto = upAt != null ? 'block' : reaching ? 'guard' : handT > 0 && !(want && handT > 0.45) && grabT < 0 ? 'holster' : handT > 0 ? 'gun' : 'guard';
  }

  // ---------- being hit (online.js → main.js on('hit')) ----------
  const away = () => AWAY.some((c) => body.classList.contains(c));
  function heard(h) {
    if (h.to !== h.me) {
      if (h.from !== h.me) {
        knock?.(h.to, h.kind); // one friend hitting another, in front of you
        if (h.kind === 'shot') bang(0.35);
      }
      return;
    }
    if (deadT >= 0 || Date.now() < safeUntil || away()) return; // (you're not really there)
    // 🛡️ on your forearms: it doesn't count. It does shove you back a step
    const how = outcome(h.kind, upAt, Date.now());
    if (how !== 'hit') {
      const from = targets().find((p) => p.id === h.from)?.at;
      fp.shove(how === 'parry' ? 1.4 : 2.6, from);
      arms?.thud();
      thud();
      rattle(0.4);
      if (how === 'parry') {
        counterUntil = Date.now() + COUNTER_MS;
        sound.blip(1250, 0.12, 'triangle', 0.12);
        toast(`🛡️ Perfect block! Now hit ${h.fromName || 'them'} back.`);
      }
      return;
    }
    const left = hurt(hp(), h.kind);
    hpAt = left;
    hurtAt = Date.now();
    hurtWash();
    if (h.kind === 'shot') bang(0.8);
    else thwack();
    rattle(1);
    fp.yaw += (Math.random() - 0.5) * 0.4;
    fp.pitch += 0.12;
    if (left <= 0) return die(h.fromName, h.kind);
    toast(`👊 ${h.fromName || 'Somebody'} punched you! ${'❤️'.repeat(left)}${'🖤'.repeat(Math.max(0, most() - left))}`);
    if (most() - left >= HP) acted('chin', { line: `That was number ${COUNT[most() - left] ?? most() - left}. Still up`, quiet: true });
  }

  function die(by, kind) {
    deadT = 0;
    if (gun().where === 'hand') save(dropped(Date.now(), rules().back)); // it goes back to wherever guns go
    guard(false);
    landing = null;
    putAway();
    try {
      onDie();
    } catch (e) {
      console.warn(e);
    }
    const [big, small] = deathLines(by, kind, Math.random, most());
    bigCard('dead', { head: big, text: small, stone: true }); // 🪦
    body.classList.add('bw-dying');
  }
  function wakeUp() {
    deadT = -1;
    hpAt = most();
    safeUntil = Date.now() + SAFE_MS;
    body.classList.remove('bw-dying');
    bigCard('dead', null);
    fp.goHome();
  }

  // ---------- keys: V punches (so does a click: main.js), H gets the gun out or puts it away ----------
  addEventListener('keydown', (e) => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName) || document.activeElement?.isContentEditable) return;
    if (e.code === 'KeyV') punch();
    if (e.code === 'KeyH' && gun().where === 'hand' && !busy()) {
      drawn = !drawn;
      toast(drawn ? '🔫 Gun out. Click to shoot.' : '🔫 Gun away. Clicks are clicks again.');
    }
  });

  // ---------- 🔖 the tag with your bullets and your hearts, along the bottom of your view ----------
  // Sat at a game, that's where its buttons are, and up at the roulette table it's your chips and the
  // numbers: it's put away till you're back on the carpet
  const onFelt = (at, d, x = 0, z = 0) => at && Math.abs(at.x + x) < RAIL.hw + d && Math.abs(at.z + z - RAIL.cz) < RAIL.hd + d;
  let overFelt = false;
  function tagInTheWay(y) {
    if (allWings().some((w) => w.seat > 0.02)) return true;
    // (up at the rail: where on the table's top would it lie?)
    v.set(0, y, 0.5).unproject(cam).sub(cam.position);
    const down = v.y < 0 ? v.multiplyScalar((RAIL.y - cam.position.y) / v.y).add(cam.position) : null;
    return (overFelt = !here() && onFelt(fp.pos, overFelt ? 6 : 5) && !!onFelt(down, overFelt ? 1.5 : 0.8));
  }

  // ---------- every frame, once the camera's where it'll be drawn from ----------
  const bitM = new THREE.Matrix4(), bitQ = new THREE.Quaternion(), bitE = new THREE.Euler(), bitS = new THREE.Vector3();
  let last = performance.now();
  frameHooks.push(() => {
    const now = performance.now();
    const dt = Math.min(0.1, (now - last) / 1000), away = now - last > 1500;
    last = now;
    cool = Math.max(0, cool - dt);
    const g = gun();
    if (upAt != null && (busy() || away)) guard(false); // (sat down, picked your phone up, got knocked out, or you've been in another tab)
    if (cool <= 0 && upAt == null && now - asked < 350) armed() || punch(); // the one you were in a hurry for
    if (landing && (landing.t -= dt) <= 0) {
      const l = landing;
      landing = null;
      land(l);
    }

    // the wall: down while it's open (or while you're in there), back up once you've gone
    const inside = here() === wing;
    const open = Date.now() < openUntil || inside || Math.hypot(fp.pos.x - SECRET.at[0], fp.pos.z - SECRET.at[1]) < 9;
    wallT = THREE.MathUtils.clamp(wallT + (open && openUntil ? dt : -dt) / 1.6, 0, 1);
    if (!open && wallT === 0) openUntil = 0;
    if (hall) {
      hall.panel.position.y = -wallT * (DOOR_H + 1);
      hall.painting.rotation.z += ((openUntil ? 0 : 0.14) - hall.painting.rotation.z) * Math.min(1, dt * 8);
    }
    // the stand, and its sign
    onStand.visible = g.where === 'stand' || (grabT >= 0 && grabT < 0.22);
    onStand.rotation.y += dt * 0.8;
    if (inside) treasury.update(cam);
    const says = g.where === 'stand' ? engraved() : g.where === 'hand' ? 'hand' + rules().bullets : clock(g.left);
    if (says !== signSays && (inside || wallT > 0)) {
      signSays = says;
      if (g.where === 'stand') signTex.draw('PLEASE TOUCH', says);
      else if (g.where === 'hand') signTex.draw('CHECKED OUT', `By you. ${rules().bullets} bullets. Use them wisely (you won't).`);
      else signTex.draw(`BACK IN ${says}`, 'It went wherever guns go.');
    }

    // you on the carpet: the camera falls over, then you're back at the table
    if (deadT >= 0) {
      deadT += dt;
      const k = Math.min(1, deadT / 0.7);
      const e = 1 - (1 - k) ** 3;
      cam.position.y = THREE.MathUtils.lerp(cam.position.y, FLOOR + 1.2, e);
      cam.rotation.z = e * 1.3;
      cam.updateMatrixWorld();
      if (deadT > DEAD_MS / 1000) wakeUp();
    }

    // hearts and bullets
    const life = hp();
    const hearts = life < most() && deadT < 0 ? '❤️'.repeat(life) + '🖤'.repeat(most() - life) : '';
    const ammo = g.where === 'hand' ? `🔫 <b>${'●'.repeat(g.ammo)}${'○'.repeat(rules().bullets - g.ammo)}</b>  ${drawn ? 'click shoots · H away' : 'H: gun out'}` : '';
    const low = cam.aspect < 1.15 ? -0.74 : -0.88;
    const shape = deadT < 0 ? [hearts, ammo].filter(Boolean).join('   ') : ''; // (what shape you're in)
    tagAt('fight', shape && !tagInTheWay(low) ? shape : '', { y: low });
    if (g.where !== 'hand' && drawn) putAway();
    if (touch && fist !== drawn) $('.bw-punch').textContent = (fist = drawn) ? '🔫' : '👊';

    // your hands, and what's in them
    handGun(dt);
    flashT -= dt;
    flash.visible = flash3.visible = flashT > 0;
    if (tracer.visible) {
      if ((tracerT -= dt) <= 0) tracer.visible = false;
      tracer.material.opacity = Math.max(0, tracerT / 0.12);
    }
    if (glitter.visible) {
      glitterT += dt;
      const k = 1 - THREE.MathUtils.smoothstep(glitterT, 0.5, 1.5);
      for (let i = 0; i < glitter.count; i++) {
        const b = bits[i];
        b.v.multiplyScalar(Math.exp(-dt * 1.6));
        b.v.y -= dt * 5;
        b.at.addScaledVector(b.v, dt);
        b.spin += dt * 9;
        glitter.setMatrixAt(i, bitM.compose(b.at, bitQ.setFromEuler(bitE.set(b.spin, b.spin * 0.7, 0)), bitS.setScalar(k)));
      }
      glitter.instanceMatrix.needsUpdate = true;
      if (k <= 0) glitter.visible = false;
    }
    // your head, rocked by it (yours or somebody else's)
    if (shake > 0.01) {
      shake *= Math.exp(-dt * 11);
      cam.rotation.x += Math.sin(now * 0.055) * 0.022 * shake;
      cam.rotation.z += shakeWay * shake * 0.03;
      cam.updateMatrixWorld();
    }
  });

  return {
    /** For the casino's rope across the hidden room (world.js gate): '' once the wall's down. */
    gate: () => (wallT > 0.9 ? '' : '🖼️'),
    /** The gun's out: clicks are shots, not bets. */
    armed,
    /** …or your fists are: a click on nothing in particular is a punch. (Not over the felt, with your
     *  hands on the rail: a click there's a bet, or it's nothing.) */
    fists: () => !busy() && !arms?.onTable,
    guard,
    fire,
    punch,
    heard,
    /** everybody you could hit right now, where they are (for poking at from the console) */
    targets,
    /** what the room sees of you (online.js): the gun in your hand, your arms up, you on the carpet */
    state: () => ({ gun: gun().where === 'hand' && drawn, down: deadT >= 0, swing: swings, block: upAt != null }),
    /** a ray from your eyes: the painting, or the gun on its stand → { brawl, label, distance } */
    pick(ray) {
      if (hall && !openUntil && here() !== wing) {
        const h = ray.intersectObject(hall.painting, true)[0];
        if (h && h.distance < 40) return { brawl: 'painting', distance: h.distance, label: "🖼️ <b>Sir Goatsworth, 1887</b> · he's hanging crooked · click to straighten him" };
      }
      if (here() === wing) {
        const h = ray.intersectObjects(standHit, true)[0];
        if (!h || h.distance > 40) return null;
        const g = gun();
        const label =
          g.where === 'stand' ? `🔫 <b>The Golden Persuader</b> · ${rules().bullets} bullets · click to take it`
          : g.where === 'hand' ? `🔫 You've got it · ${g.ammo} left`
          : `⏳ <b>Back in ${clock(g.left)}</b> · it went wherever guns go`;
        return { brawl: 'gun', distance: h.distance, label };
      }
      return null;
    },
    /** you clicked one of those */
    use(hit) {
      if (hit.brawl === 'painting') {
        openUntil = Date.now() + OPEN_MS;
        noise(2.2, 0.5, 140);
        toast('🖼️ You straighten Sir Goatsworth. Something behind the wall goes clunk.');
      } else if (hit.brawl === 'gun' && gun().where === 'stand') {
        save(takeGun(rules().bullets));
        if (rules().bullets > BULLETS) acted('reload', { line: 'Six in the drum, not four' });
        drawn = true;
        handT = 0;
        grabT = 0;
        arms?.play('grab');
        sound.blip(880, 0.08, 'triangle', 0.1);
        sound.blip(1320, 0.12, 'triangle', 0.1, 0.09);
        toast(`🔫 You took the Golden Persuader. ${rules().bullets} bullets. Click to shoot · H puts it away · V still punches.`);
      }
    },
    /** what to show over the crosshair with the gun out */
    aimLabel(ray) {
      const list = targets();
      const hit = aimAt(ray.ray.origin, ray.ray.direction, list, SHOT_RANGE);
      const g = gun();
      return hit ? `🎯 <b>${esc(list[hit.i].name)}</b> · click to shoot` : `🔫 ${g.ammo} bullet${g.ammo === 1 ? '' : 's'} · H puts it away`;
    },
  };
}
