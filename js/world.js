// 🏛️ One casino. The roulette hall and every room off it, drawn by one renderer from one pair
// of eyes: no doors that fade, no loading, no second canvas. You walk out of the hall through an
// archway and you're at the blackjack table, because the blackjack room really is there.
//
// How: every room keeps its own three.js scene, in its own units, the way it was built. Each one
// is a "wing" of the casino: a placement (where its entrance sits on the hall's wall, which way
// it runs, and a scale that makes its floor and eye height match the hall's). Each frame the
// rooms in view are drawn first and the hall last, all into the same depth buffer, each with the
// same eyes expressed in that room's own coordinates. Depth is comparable across them (the view
// space is the same), so walls hide what's behind them whichever scene they came from.
//
// The rooms don't know: Stage3D (kitchen3d.js) and Dragon Rush (slots3d.js) ask take() when
// they're built, and if a wing is waiting for them they draw into the casino instead of making a
// canvas of their own. Their cameras keep doing what they always did (that's the game view you
// glide into when a hand is dealt); after each frame they're given the view that was drawn, so
// raycasts, labels and the pinned consoles (room3d.js) see what you see.

import * as THREE from 'three';

export const FLOOR = -8; // the hall's carpet
export const EYE_H = 14.8; // your eyes above it (fpcontrols.js stands you at y = 6.8)
const UP = new THREE.Vector3(0, 1, 0);
// how far your head turns while you're sat at a game: enough to put the crosshair on every button
// of the console in front of you (the deck under the reels is the deepest look down)
const LOOK_YAW = 1.25;
const LOOK_DOWN = 0.9;
const LOOK_UP = 0.55;

const wings = [];
let W = null; // { renderer, camera, scene, fp, bg }
let handoff = null;

const OUT = { n: 0, s: Math.PI, e: -Math.PI / 2, w: Math.PI / 2 };
const OUT_V = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] };

export const inWorld = () => !!W;
export const wingById = (id) => wings.find((w) => w.id === id);
export const allWings = () => wings;

export function initWorld({ renderer, camera, scene, fp }) {
  const bg = scene.background?.isColor ? scene.background.clone() : new THREE.Color(0x0c0410);
  scene.background = null; // the hall is drawn last, over the rooms: it mustn't clear them
  renderer.autoClear = false;
  renderer.localClippingEnabled = true;
  W = { renderer, camera, scene, fp, bg, baseFov: camera.fov, seatFov: null };
  fp.extra = () => extraColliders();
  // a game that wants the mouse for itself (pong: your throwing hand) has it, not your head
  fp.handBusy = () => !!heldBy()?.room?.wantsMouse?.();
  return W;
}

/**
 * A room off the hall.
 * @param id      'blackjack', 'pong', …
 * @param at      [x, z] the middle of its archway, on the hall's wall
 * @param out     'n' | 's' | 'e' | 'w': the way the room runs, away from the hall (n is -z)
 * @param eye     the room's own eye height (its units): sets the scale
 * @param floor   the room's floor height (its units)
 * @param box     [x0, z0, x1, z1] the room's floor, its units; its camera looks down -z and you
 *                come in at z1 (behind the game view)
 * @param height  how tall the room is, hall units
 * @param clip    'box' (default: nothing of the room shows outside it) | 'near' (just not into
 *                the hall: for an open-air room with a sky)
 * Where something happens to you (main.js venues: the studio, the vault, the hotel, the kitchen):
 * @param forceSeat()  true: you're in the scene's own view, glided there once you've walked in
 * @param focus()      true: and once you're all the way in, the scene is all that's drawn
 * @param peek         built when you come near even while it's roped off (you see the set)
 * @param tell         how close to the rope before it says why it's up (default 14)
 */
export function addWing(cfg) {
  const { id, at, out, eye, floor, box, height = 46 } = cfg;
  const s = EYE_H / eye;
  const [x0, z0, x1, z1] = box;
  const E = new THREE.Vector3(0, floor, z1);
  const M = new THREE.Matrix4()
    .makeTranslation(at[0], FLOOR, at[1])
    .multiply(new THREE.Matrix4().makeRotationY(OUT[out]))
    .multiply(new THREE.Matrix4().makeScale(s, s, s))
    .multiply(new THREE.Matrix4().makeTranslation(-E.x, -E.y, -E.z));
  const Minv = M.clone().invert();
  const q = new THREE.Quaternion().setFromAxisAngle(UP, OUT[out]);
  const corners = [[x0, z0], [x1, z0], [x0, z1], [x1, z1]].map(([x, z]) => new THREE.Vector3(x, floor, z).applyMatrix4(M));
  const min = new THREE.Vector3(Math.min(...corners.map((c) => c.x)), FLOOR, Math.min(...corners.map((c) => c.z)));
  const max = new THREE.Vector3(Math.max(...corners.map((c) => c.x)), FLOOR + height, Math.max(...corners.map((c) => c.z)));
  const m = 0.02;
  const top = floor + height / s;
  const planes = [
    new THREE.Plane(new THREE.Vector3(0, 0, -1), z1 + m), // not out into the hall
    new THREE.Plane(new THREE.Vector3(0, 1, 0), -(floor - 0.02)), // nor under the carpet
  ];
  if (cfg.clip !== 'near') {
    planes.push(
      new THREE.Plane(new THREE.Vector3(1, 0, 0), -(x0 - m)),
      new THREE.Plane(new THREE.Vector3(-1, 0, 0), x1 + m),
      new THREE.Plane(new THREE.Vector3(0, 0, 1), -(z0 - m)),
      new THREE.Plane(new THREE.Vector3(0, -1, 0), top)
    );
  }
  // the archway: from the hall, the only way you can see into the room (the hall's walls hide the rest)
  const hw = (cfg.door ?? 16) / 2 + 2;
  const [dx, dz] = OUT_V[out];
  const arch = new THREE.Box3(
    new THREE.Vector3(at[0] - (dz ? hw : 2), FLOOR, at[1] - (dx ? hw : 2)),
    new THREE.Vector3(at[0] + (dz ? hw : 2), FLOOR + 26, at[1] + (dx ? hw : 2))
  );
  const rc = new THREE.PerspectiveCamera();
  rc.matrixAutoUpdate = false;
  const wing = {
    ...cfg,
    s,
    M,
    Minv,
    q,
    box: new THREE.Box3(min, max),
    arch,
    drawn: false, // drawn last frame (so it keeps going: a room you can't see stands still)
    dir: OUT_V[out],
    planes,
    rc,
    room: null, // the Stage3D / Dragon Rush drawing here, while it's built
    seat: 0, // 0 on your feet … 1 in the room's game view
    inside: false,
    lights: [],
    lightsAge: 1e9,
    colliders: [],
    canWalk: null, // set by room3d.js: false while a game is on (you're sat at it)
    root: null, // the room's DOM (its consoles), set by room3d.js
    takenBy: null, // 👯 a friend's name, while they're on this room's one seat (others3d.js): it's theirs
    retry: 0,
  };
  wings.push(wing);
  return wing;
}

/** Build a room into its wing: any Stage3D made during fn() draws there. */
export function buildIn(id, fn) {
  handoff = wingById(id) || null;
  try {
    return fn();
  } finally {
    handoff = null;
  }
}
/** Called by a room as it's built: the wing it belongs in, if any. */
export function take() {
  const w = handoff;
  handoff = null;
  return W ? w : null;
}
export function attach(wing, room) {
  wing.room = room;
  wing.lightsAge = 1e9;
  room.wing = wing;
}
export function detach(room) {
  const w = room.wing;
  if (!w || w.room !== room) return;
  w.room = null;
  w.canWalk = null;
  w.quit = w.state = w.quitSay = null;
  w.letGo = false;
  w.heldAt = null;
  w.root = null;
  w.colliders = [];
  w.seat = 0;
}

// ---------- where things are ----------
const v3 = new THREE.Vector3();
/** A point in a room's own units → the hall's. */
export const toWorld = (wing, p, out = new THREE.Vector3()) => out.copy(p).applyMatrix4(wing.M);
export const toLocal = (wing, p, out = new THREE.Vector3()) => out.copy(p).applyMatrix4(wing.Minv);
export function wingAt(p) {
  for (const w of wings) if (p.x > w.box.min.x && p.x < w.box.max.x && p.z > w.box.min.z && p.z < w.box.max.z) return w;
  return null;
}
/** The room you're standing in (null: out in the hall). */
export const here = () => (W ? wingAt(W.fp.pos) : null);
/** How far you are from a room (0 inside it). */
export function distTo(wing, p = W.fp.pos) {
  const dx = Math.max(wing.box.min.x - p.x, 0, p.x - wing.box.max.x);
  const dz = Math.max(wing.box.min.z - p.z, 0, p.z - wing.box.max.z);
  return Math.hypot(dx, dz);
}
/** The middle of a room's archway, and a spot a few steps into the hall in front of it. */
export function doorway(wing, into = 0) {
  return new THREE.Vector3(wing.at[0] + wing.dir[0] * into, 0, wing.at[1] + wing.dir[1] * into);
}

// a room's things you can't walk through, in hall units (circles and rects, see fpcontrols.js)
export function roomColliders(wing, list = []) {
  const out = [];
  for (const c of list) {
    if (c.circle) {
      const [x, z, r] = c.circle;
      const p = toWorld(wing, v3.set(x, 0, z));
      out.push({ circle: [p.x, p.z, r * wing.s] });
    } else if (c.rect) {
      const [x0, z0, x1, z1] = c.rect;
      const a = toWorld(wing, new THREE.Vector3(x0, 0, z0));
      const b = toWorld(wing, new THREE.Vector3(x1, 0, z1));
      const hw = Math.abs(b.x - a.x) / 2;
      const hd = Math.abs(b.z - a.z) / 2;
      out.push({ rect: [(a.x + b.x) / 2, (a.z + b.z) / 2, hw, hd, 0.01] });
    }
  }
  return out;
}

// the rooms' colliders, and a rope across any archway you can't go through right now
function extraColliders() {
  const list = [];
  for (const w of wings) {
    if (w.room) list.push(...w.colliders);
    if (w.blocked) {
      const hw = (w.door ?? 14) / 2 + 1;
      const [dx, dz] = w.dir;
      // across the opening, a step out into the hall
      const cx = w.at[0] - dx * 1.5;
      const cz = w.at[1] - dz * 1.5;
      list.push({ rect: [cx, cz, dx ? 0.6 : hw, dz ? 0.6 : hw, 0.3] });
    }
  }
  return list;
}

// ---------- the rooms coming and going as you walk about ----------
let lifeT = 0;
const NEAR = 55; // build a room once you're this close to it (so you see into it from the hall)
// …and the rest get built ahead of time, one at a time, while the browser has nothing else to do.
// A room that's built stays built: tearing it down threw its shaders away, and building it again
// as you walked back froze the casino for a moment
const FAR = 85; // (the rooms things happen in are put away past this, so the next time's a fresh start)
let idleBuild = false;
let nextIdle = 0;
const idle = (fn) => (window.requestIdleCallback ? requestIdleCallback(fn, { timeout: 4000 }) : setTimeout(fn, 200));
function life(dt) {
  if ((lifeT -= dt) > 0) return;
  lifeT = 0.2;
  const p = W.fp.pos;
  const now = performance.now();
  for (const w of wings) {
    const d = distTo(w, p);
    const why = w.gate?.() || '';
    w.blocked = !!why && !w.inside;
    if (w.blocked && d < (w.tell ?? 14) && now > (w.told ?? 0)) {
      w.told = now + 6000;
      w.onBlocked?.(why);
    }
    const open = w.isOpen?.() ?? !!w.room;
    // (a room you can see into but not enter yet, like the studio between shows, still gets built)
    const mayBuild = !open && now > w.retry && (!w.blocked || w.peek);
    if (mayBuild && d < NEAR) {
      buildIn(w.id, () => w.open?.());
      if (!(w.isOpen?.() ?? !!w.room)) w.retry = now + 8000; // it said no (banned, …): don't nag
    } else if (mayBuild && !idleBuild && now > nextIdle && !w.noPrebuild) {
      idleBuild = true;
      idle(() => {
        idleBuild = false;
        nextIdle = performance.now() + 1500;
        if (w.isOpen?.() ?? !!w.room) return;
        buildIn(w.id, () => w.open?.());
        if (!(w.isOpen?.() ?? !!w.room)) w.retry = performance.now() + 8000;
      });
    } else if (open && w.closeFar && d > FAR && !w.busy?.()) w.close?.();
    const inside = d === 0 && open;
    if (inside !== w.inside) {
      w.inside = inside;
      w.root?.classList.toggle('world-away', !inside);
      document.body.classList.toggle('in-wing', wings.some((x) => x.inside));
      document.body.classList.toggle('wing-' + w.id, inside);
      (inside ? w.enter : w.leave)?.();
    }
  }
}

// ---------- sat at a game: your eyes glide into the room's game view ----------
const gp = new THREE.Vector3();
const gq = new THREE.Quaternion();
const hq = new THREE.Quaternion();
const sv = new THREE.Vector3();
let seated = null; // { wing, yaw, pitch } while a game has you
function seat(dt) {
  const { fp, camera } = W;
  const now = performance.now();
  let best = null;
  let sat = null;
  for (const w of wings) {
    // a game you're sat at, or something happening to you here (the show, the heist: once you've
    // been walked in, or straight away if you're not being walked anywhere)
    const forced = w.room && !!w.forceSeat?.() && (w.inside || !fp.route);
    // (or you sat down on its stool yourself, and haven't got up yet)
    if (w.sitting && !(w.room && w.inside)) w.sitting = false;
    // a round on: it has you, unless you got up and walked off mid-round (standUp(true)): then it
    // plays on without you till it's over
    const on = !!w.room && gameOn(w);
    if (!on) {
      w.letGo = false;
      w.heldAt = null;
    } else if (w.inside) {
      // the watchdog: how long since the game last did anything (stuck())
      const s = w.state?.() ?? '';
      if (w.heldAt == null || s !== w.heldState) {
        w.heldAt = now;
        w.heldState = s;
      }
    }
    const want = (w.room && w.inside && ((on && !w.letGo) || w.sitting)) || forced ? 1 : 0;
    if (want) sat = w;
    w.seat += (want - w.seat) * (1 - Math.exp(-dt * (want ? 4.5 : 3)));
    if (Math.abs(want - w.seat) < 0.002) w.seat = want;
    if (!w.room) w.seat = 0;
    if (w.seat > 0 && (!best || w.seat > best.seat)) best = w;
  }
  if (sat && seated?.wing !== sat) {
    // (the mouse stays grabbed: it turns your head now, and the crosshair clicks the game's buttons)
    seated = { wing: sat, yaw: fp.yaw, pitch: fp.pitch };
  } else if (!sat && seated) {
    // the game's let you go: your head is where it was when you sat down
    fp.yaw = seated.yaw;
    fp.pitch = seated.pitch;
    seated = null;
  }
  fp.frozen = !!seated;
  document.body.classList.toggle('world-seated', !!seated);
  document.body.classList.toggle('fp-hand', !!seated && fp.handBusy());
  document.body.classList.toggle('world-sitting', wings.some((x) => x.sitting && x.seat > 0.5));
  if (!best) {
    if (W.seatFov != null) {
      camera.fov = W.baseFov;
      camera.updateProjectionMatrix();
      W.seatFov = null;
    }
    return;
  }
  const w = best;
  const rc = w.room.camera;
  // the room's game view, in the hall's units
  gp.copy(w.gamePos).applyMatrix4(w.M);
  gq.copy(w.q).multiply(w.gameQuat);
  if (seated) {
    // look round from your seat: the mouse / Q E turn your head, not you
    fp.yaw = seated.yaw + THREE.MathUtils.clamp(fp.yaw - seated.yaw, -LOOK_YAW, LOOK_YAW);
    fp.pitch = seated.pitch + THREE.MathUtils.clamp(fp.pitch - seated.pitch, -LOOK_DOWN, LOOK_UP);
    hq.setFromAxisAngle(UP, fp.yaw - seated.yaw);
    gq.premultiply(hq);
    gq.multiply(hq.setFromAxisAngle(sv.set(1, 0, 0), fp.pitch - seated.pitch));
  }
  const k = w.seat * w.seat * (3 - 2 * w.seat); // ease in and out
  camera.position.lerp(gp, k);
  camera.quaternion.slerp(gq, k);
  const fov = THREE.MathUtils.lerp(W.baseFov, rc.fov, k);
  if (fov !== camera.fov) {
    camera.fov = fov;
    camera.updateProjectionMatrix();
  }
  W.seatFov = fov;
  camera.updateMatrixWorld();
}

// ---------- stools: a game you sit down at yourself ----------
// A room with a seat (room3d.js: walk.seat) has a stool you walk up to; click it (or F) and you
// sit: its game view is your eyes on that stool. F again and you get up (mid-hand: twice, see standUp).
// A friend on it already (takenBy): it's theirs till they get up, like a real one.
// A room with several stools (blackjack: room.seats() → [{ at, taken, key }], room.takeSeat(key)) lets
// you pick: whichever one you walk up to, if nobody's on it. Its game view moves to that stool.
const sv2 = new THREE.Vector3();
const REACH = EYE_H * 2.4;
const spotsOf = (w) => w.room.seats?.() ?? [{ at: w.seatSpot, taken: w.takenBy, key: null }];
const away = (w, s) => {
  const p = toWorld(w, s.at, sv2);
  return Math.hypot(p.x - W.fp.pos.x, p.z - W.fp.pos.z);
};
/** The stool you're aiming at, if you're near enough to sit on it: { sit, spot, takenBy, distance }. */
export function seatPick(ray) {
  const w = here();
  if (!w?.room || !w.seatSpot || w.seat > 0) return null;
  let best = null;
  for (const s of spotsOf(w)) {
    if (away(w, s) > REACH) continue;
    const d = ray.ray.distanceToPoint(sv2);
    if (d > EYE_H * 0.55 || (best && d >= best.d)) continue;
    best = { d, sit: w, spot: s, takenBy: s.taken || null, distance: ray.ray.origin.distanceTo(sv2) };
  }
  return best;
}
/** The stool nearest you in the room you're in (a free one, if one's in reach). */
export function nearestSeat(w = here()) {
  if (!w?.room || !w.seatSpot) return null;
  const near = spotsOf(w)
    .map((s) => [away(w, s), s])
    .filter(([d]) => d <= REACH)
    .sort((a, b) => !!a[1].taken - !!b[1].taken || a[0] - b[0]);
  return near[0]?.[1] ?? null;
}
/** Sit down on a stool of the room you're in (spot: which one; the nearest free one by default). */
export function sitDown(w = here(), spot = nearestSeat(w)) {
  if (!w?.room || !w.seatSpot || !w.inside || !spot || spot.taken) return false; // (one seat, one person)
  if (away(w, spot) > REACH) return false; // walk up to it first
  if (spot.key != null) {
    w.room.takeSeat(spot.key);
    w.seatSpot.copy(spot.at);
  }
  w.sitting = true;
  return true;
}
// ---------- getting up: there's always a way out ----------
// Like a real table: you can always get up. Between rounds that's that; mid-round the game says
// what it costs (room3d.js quit: you stand on your hand, Dave wins by forfeit, you jump off the
// bull) and you're on your feet whatever the game does next.
const STUCK_MS = 20000;
/** A round's on in this room (its game won't let you walk off). */
export const gameOn = (w) => !!w?.canWalk && !w.canWalk();
/** The room whose game has you right now: sat on its stool, or held in its game view mid-round
 *  (not the events that happen to you: the show, the heist… they let you go themselves). */
export function heldBy() {
  return wings.find((w) => w.room && w.inside && !w.forceSeat?.() && (w.sitting || (gameOn(w) && !w.letGo))) ?? null;
}
/** The game's had you a long while and nothing's happened: something's wedged, F lets you up. */
export const stuck = (w) => gameOn(w) && w.heldAt != null && performance.now() - w.heldAt > STUCK_MS;
/** Get up. Between rounds: true. Mid-round: null (not unless you mean it), or with force (or if
 *  the game's stuck) you leave the round: 'left'. False: nothing has you. */
export function standUp(force = false) {
  const w = heldBy();
  if (!w) return false;
  let left = false;
  if (gameOn(w)) {
    if (!force && !stuck(w)) return null; // not now: you've a hand in play
    try {
      w.quit?.();
    } catch (e) {
      console.warn('quit', e);
    }
    // whatever the game does next, your legs work: it carries on (or doesn't) without you
    if (gameOn(w)) w.letGo = true;
    left = true;
  }
  w.sitting = false;
  return left ? 'left' : true;
}
export const sittingIn = () => wings.find((x) => x.sitting) ?? null;
/** Called every frame once the camera is where it'll be drawn from: (dt) => … */
export const frameHooks = [];

// one studio-light reflection map per renderer, made once and kept: making it (PMREM) compiles
// shaders on the spot, which froze the casino for a second every time you walked up to a room
const envs = new WeakMap();
export function roomEnv(renderer, make) {
  let t = envs.get(renderer);
  if (!t) {
    const pm = new THREE.PMREMGenerator(renderer);
    t = pm.fromScene(make(), 0.04).texture;
    pm.dispose();
    t.userData.shared = true; // nobody disposes this one
    envs.set(renderer, t);
  }
  return t;
}
export const world = () => W;

/** Your field of view changed (the window did): what you go back to after a game. */
export function setBaseFov(fov) {
  if (!W) return;
  W.baseFov = fov;
}

// ---------- drawing it all ----------
const frustum = new THREE.Frustum();
const pv = new THREE.Matrix4();
const NO_PLANES = [];
function lightsOf(w) {
  if ((w.lightsAge += 1) < 90) return w.lights;
  w.lightsAge = 0;
  w.lights = [];
  w.room.scene.traverse((o) => (o.isPointLight || o.isSpotLight) && w.lights.push(o));
  return w.lights;
}
// solo: the room is all there is (you're deep in a scene that was never built to be seen from
// outside, like the heist's three sets): no clipping, its own sky, nothing of the hall
function drawWing(w, solo = false) {
  const { renderer: r, camera } = W;
  const room = w.room;
  const scene = room.scene;
  const rc = w.rc;
  rc.matrix.multiplyMatrices(w.Minv, camera.matrixWorld);
  rc.matrixWorld.copy(rc.matrix);
  rc.matrixWorldInverse.copy(rc.matrix).invert();
  rc.projectionMatrix.copy(camera.projectionMatrix);
  rc.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
  // the room's lights and haze were made for its own units: the eyes see them s times bigger
  const s = w.s;
  const saved = [];
  for (const l of lightsOf(w)) {
    saved.push(l.intensity, l.distance);
    l.intensity *= Math.pow(s, l.decay ?? 2);
    if (l.distance > 0) l.distance *= s;
  }
  const fog = scene.fog;
  const fogWas = fog && (fog.isFogExp2 ? [fog.density] : [fog.near, fog.far]);
  if (fog?.isFogExp2) fog.density /= s;
  else if (fog) {
    fog.near *= s;
    fog.far *= s;
  }
  const bg = scene.background;
  if (!solo || bg?.isColor) scene.background = null;
  const exp = r.toneMappingExposure;
  r.toneMappingExposure = room.exposure ?? exp;
  r.clippingPlanes = solo ? NO_PLANES : w.planes;
  // a room's shadows are redrawn every frame only in the room you're in; the ones you see from the
  // hall get theirs refreshed now and then (from out there nobody can tell)
  r.shadowMap.autoUpdate = false;
  r.shadowMap.needsUpdate = w.inside || w.seat > 0 || (w.shadowT = (w.shadowT ?? 0) - 1) <= 0;
  if (w.shadowT <= 0) w.shadowT = 20;
  r.render(scene, rc);
  r.clippingPlanes = NO_PLANES;
  r.toneMappingExposure = exp;
  scene.background = bg;
  if (fog?.isFogExp2) fog.density = fogWas[0];
  else if (fog) [fog.near, fog.far] = fogWas;
  let i = 0;
  for (const l of w.lights) {
    l.intensity = saved[i++];
    l.distance = saved[i++];
  }
}

/** One frame of the whole casino. Called by the hall (wheel.js) after you've moved. */
export function renderWorld(dt) {
  const { renderer: r, camera } = W;
  life(dt);
  // the rooms go on with their lives (their own clocks), and their cameras find their game views:
  // the ones you can see, the one you're in, and any with a game on. The rest wait (their clocks
  // catch up when they're next looked at: a dealer's tween just lands)
  for (const w of wings) {
    const room = w.room;
    if (!room || room.paused) continue;
    if (!(w.drawn || w.inside || w.seat > 0 || w.forceSeat?.() || w.busy?.())) continue;
    room.tick();
    room.camera.updateMatrixWorld();
    (w.gamePos ??= new THREE.Vector3()).copy(room.camera.position);
    (w.gameQuat ??= new THREE.Quaternion()).copy(room.camera.quaternion);
  }
  seat(dt);
  camera.updateMatrixWorld();
  for (const f of frameHooks) f(dt); // your body, other people: where the camera's just put you

  // all the way into an event's scene: draw just that, with its own sky (see drawWing)
  const solo = wings.find((w) => w.room && !w.room.paused && w.seat >= 0.999 && w.focus?.());
  if (solo) {
    const bg = solo.room.scene.background;
    r.setClearColor(bg?.isColor ? bg : W.bg, 1);
    r.clear();
    for (const w of wings) w.drawn = w === solo;
    drawWing(solo, true);
    r.clippingPlanes = NO_PLANES;
    r.shadowMap.autoUpdate = true;
  } else drawAll();

  // every room's camera now says what was drawn: their raycasts, labels and consoles line up
  for (const w of wings) {
    const room = w.room;
    if (!room) continue;
    const c = room.camera;
    c.matrixWorld.multiplyMatrices(w.Minv, camera.matrixWorld);
    c.matrixWorldInverse.copy(c.matrixWorld).invert();
    c.projectionMatrix.copy(camera.projectionMatrix);
    c.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
    // (its consoles and labels: only where you can use them; moving hidden DOM about costs too)
    if (!room.paused && (w.inside || w.seat > 0)) for (const f of room.afterRender || []) f();
  }
}

function drawAll() {
  const { renderer: r, camera, scene } = W;
  pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  frustum.setFromProjectionMatrix(pv);
  const mine = here();
  // a room's drawn if you're in it, or can see its archway (and some of the room past it)
  // (a room that's just been built isn't drawn till its shaders are ready: see warm())
  const list = wings.filter((w) => w.room && !w.room.paused && (w === mine || (frustum.intersectsBox(w.arch) && frustum.intersectsBox(w.box) && warm(w))));
  for (const w of wings) w.drawn = list.includes(w);
  // far rooms first, the one you're in last (its glass and glow over everything behind)
  const eye = camera.position;
  list.sort((a, b) => (b === mine) - (a === mine) || distTo(b, eye) - distTo(a, eye));

  r.setClearColor(W.bg, 1);
  r.clear();
  const last = mine && list[list.length - 1] === mine ? list.pop() : null;
  for (const w of list) drawWing(w);
  r.clippingPlanes = NO_PLANES;
  r.shadowMap.autoUpdate = true; // the hall's own shadows: every frame
  r.render(scene, camera);
  if (last) drawWing(last);
  r.shadowMap.autoUpdate = true;
}

// A room that's just been built has shaders the GPU's never seen. Drawn straight away, the first
// frame waits for all of them to compile (that's the half-second freeze as you walk up to a room);
// so they're compiled in the background first, as they'll be drawn (its lights, its clipping
// planes), and the room's drawn once they're done. false: not yet.
const blank = new THREE.Scene();
function warm(w) {
  if (w.warmFor === w.room) return w.warmReady;
  const room = (w.warmFor = w.room);
  w.warmReady = false;
  const r = W.renderer;
  const done = () => w.warmFor === room && (w.warmReady = true);
  try {
    // an empty render sets the renderer up with this room's clipping planes (they're part of a shader)
    r.clippingPlanes = w.planes;
    r.render(blank, w.rc);
    r.compileAsync(room.scene, w.rc).then(done, done);
  } catch {
    done();
  } finally {
    r.clippingPlanes = NO_PLANES;
  }
  setTimeout(done, 4000); // whatever happens, not forever
  return false;
}

/** The canvas the casino is drawn on (rooms size their labels to it). */
export const canvas = () => W?.renderer.domElement;
export const getRenderer = () => W?.renderer;
