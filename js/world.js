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
import { unhurried } from './furniture3d.js';
import { DOOR_W, DOOR_H } from './floorplan.js';
import { onShadows, soften } from './shadows3d.js';
import { minding, gpuThrough, myTurn, inTurn, toMake, leaveLine, handedOver, stillAtIt, halfMade, isNew } from './compile.js';
import { startPicture, beginPicture, endPicture, asDrawn } from './picture3d.js';
import { pace } from './quality.js';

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
  startPicture(renderer, FLOOR); // (what the frame goes through on its way to your eyes)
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
 * @param doorAt  where along z1 the archway is, the room's x (default 0). The derby lot has its
 *                archway at its far end, so it runs off the other way along the hall's wall
 * @param height  how tall the room is, hall units
 * @param clip    'box' (default: nothing of the room shows outside it) | 'near' (just not into
 *                the hall: for an open-air room with a sky)
 * @param wait()  true: not yet, it's furnished with something that's still on its way (it's built the
 *                moment that's settled, one way or the other)
 * @param inHall  a room built in the hall itself, on the carpet (the 🕹️ arcade): hall3d.js stands its
 *                walls round its box, dressed on both sides, and leaves the hall's own wall whole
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
  const E = new THREE.Vector3(cfg.doorAt ?? 0, floor, z1);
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
  const hw = (cfg.door ?? DOOR_W) / 2 + 2;
  const [dx, dz] = OUT_V[out];
  const arch = new THREE.Box3(
    new THREE.Vector3(at[0] - (dz ? hw : 2), FLOOR, at[1] - (dx ? hw : 2)),
    new THREE.Vector3(at[0] + (dz ? hw : 2), FLOOR + DOOR_H + 4, at[1] + (dx ? hw : 2))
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
/**
 * Could eyes at p see into this room at all? A room off the hall's wall: yes (the hall's walls hide
 * it from behind anyway). A room built in the hall (inHall: the 🕹️ arcade) has walls all round it
 * standing on the carpet, so only from its archway's side of them, or from in the archway itself.
 */
export function opensTo(wing, p) {
  if (!wing.inHall) return true;
  return (p.x - wing.at[0]) * wing.dir[0] + (p.z - wing.at[1]) * wing.dir[1] < 0.1 || wing.arch.containsPoint(p);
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
      out.push({ circle: [p.x, p.z, r * wing.s], low: true });
    } else if (c.rect) {
      const [x0, z0, x1, z1] = c.rect;
      const a = toWorld(wing, new THREE.Vector3(x0, 0, z0));
      const b = toWorld(wing, new THREE.Vector3(x1, 0, z1));
      const hw = Math.abs(b.x - a.x) / 2;
      const hd = Math.abs(b.z - a.z) / 2;
      out.push({ rect: [(a.x + b.x) / 2, (a.z + b.z) / 2, hw, hd, 0.01], low: true }); // (furniture, not a wall: 🥴 drunk3d.js)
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
      const hw = (w.door ?? DOOR_W) / 2;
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
// (they're all built behind the loading curtain by prebuild(), really: this is for one that wasn't,
// like a table that wouldn't have you at the time). Without prebuild() the rest get built ahead of
// time, one at a time, while the browser has nothing else to do.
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
  const end = W.fp.route?.[W.fp.route.length - 1];
  const to = end ? wingAt(end) : null;
  for (const w of wings) {
    const d = distTo(w, p);
    // on your way there (the Map's walking you): it's got ready now, not once it's in view
    w.bound = w === to;
    if (w.bound && !prebuilding && shows(w) && !shy(w)) warm(w);
    // near enough to see into (and it stays that way till you're well off: no popping at the line)
    w.near = d < NEAR || (!!w.near && d < FAR);
    const why = w.gate?.() || '';
    w.blocked = !!why && !w.inside;
    if (w.blocked && d < (w.tell ?? 14) && now > (w.told ?? 0)) {
      w.told = now + 6000;
      w.onBlocked?.(why);
    }
    const open = w.isOpen?.() ?? !!w.room;
    // (a room you can see into but not enter yet, like the studio between shows, still gets built;
    // and nothing's built here while prebuild() is building them all behind the loading curtain, or
    // in the moment you walk in from behind it)
    // (one that's waiting for something it's furnished with is built the moment that's settled)
    const mayBuild = !open && !prebuilding && !walkingIn() && now > w.retry && (!w.blocked || w.peek) && !w.wait?.();
    if (mayBuild && d < NEAR) {
      buildIn(w.id, () => w.open?.());
      if (!(w.isOpen?.() ?? !!w.room)) w.retry = now + 8000; // it said no (banned, …): don't nag
    // (once prebuild()'s been, one that wasn't built then waits till you come up to it: built in
    // the background, it was a freeze while you stood at a table)
    } else if (mayBuild && !prebuildRan && !idleBuild && now > nextIdle && !w.noPrebuild) {
      idleBuild = true;
      idle(() => {
        idleBuild = false;
        nextIdle = performance.now() + 1500;
        if (w.isOpen?.() ?? !!w.room) return;
        buildIn(w.id, () => w.open?.());
        if (!(w.isOpen?.() ?? !!w.room)) w.retry = performance.now() + 8000;
      });
    } else if (open && w.closeFar && d > FAR && !w.busy?.() && !prebuilding) w.close?.();
    const inside = d === 0 && open;
    if (inside !== w.inside) {
      w.inside = inside;
      w.root?.classList.toggle('world-away', !inside);
      document.body.classList.toggle('in-wing', wings.some((x) => x.inside));
      document.body.classList.toggle('wing-' + w.id, inside);
      if (inside) restOfHall(); // (whatever's turned up out there since: seen to before you walk back out)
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
    const off = fp.woozy?.view; // (🥴 a few drinks in, your head arrives a moment after the mouse here too)
    hq.setFromAxisAngle(UP, fp.yaw - seated.yaw + (off?.yaw ?? 0));
    gq.premultiply(hq);
    gq.multiply(hq.setFromAxisAngle(sv.set(1, 0, 0), fp.pitch - seated.pitch + (off?.pitch ?? 0)));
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
/** Called every frame once the casino's drawn, before the rooms' cameras catch up: (renderer, camera) => …
 * (the win banner, the coins, YOU DIED: flair3d.js draws them over it all, in this same canvas) */
export const overHooks = [];
/** …and just before those, while it's still on its way to the canvas (picture3d.js): what's laid over the casino
 *  itself, by its depth (the lights on the floor: floorlights3d.js). They glow and go drunk with the rest of it. */
export const lensHooks = [];

// one reflection map per renderer, made once and kept: making it (PMREM) compiles shaders on the
// spot, which froze the casino for a second every time you walked up to a room.
// make: () => a scene to light it with, or a photographed sky (an HDRI: the casino's, wheel.js)
const envs = new WeakMap();
export function roomEnv(renderer, make) {
  let t = envs.get(renderer);
  if (!t) {
    const pm = new THREE.PMREMGenerator(renderer);
    const from = make();
    const rt = from.isTexture ? pm.fromEquirectangular(from) : pm.fromScene(from, 0.04);
    t = rt.texture;
    pm.dispose();
    if (from.isTexture) from.dispose();
    t.userData.shared = true; // nobody disposes this one
    t.userData.target = rt; // (decor3d.js dressed(): an HDRI that came late is lit into it, in place)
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
const _eye = new THREE.Vector3();
const NO_PLANES = [];

// 📱 what you're holding up in front of your eyes (your phone): a box on the screen, { x0, y0, x1,
// y1 } from -1 to 1, that nothing shows through. Whatever's wholly behind it isn't drawn: a room
// you'd only see through an archway that's behind it, and the things in the room you're in (the
// cards and chips under it too). Things that cast shadows still cast them: they're only left out
// of the picture, after the shadows are drawn, so no shadow goes missing round its edges.
let cover = null;
let culling = false; // (only the casino's own draws: never the phone's screens)
export function setCover(box) {
  cover = box;
}
// ...and while it's out, the casino's shadows hold still: they're drawn already, you're looking at
// your phone, and redrawing them every frame is a draw for everything that casts one, every light.
// (A room that's never had its shadows drawn still gets them, once.)
// A game of skill waits for you meanwhile (it's paused), but it's still there behind your phone,
// standing still: the rooms you could see as it came out go on being drawn. (Any other paused room
// isn't: one that's getting ready, say, or a new one built while you look.)
let still = false;
export function setStill(on) {
  if (on && !still) for (const w of wings) w.held = w.drawn ? w.room : null;
  if (!on) for (const w of wings) w.held = null;
  still = !!on;
}
const shows = (w) => w.room && (!w.room.paused || (still && w.held === w.room));

// 🚪 Walking in (loader.js sjr:enter): for a moment the GPU's got its hands full, blowing the curtain
// away and showing you the casino for the first time, and whatever else was sent its way then made
// those first frames wait (a hitch, the second you walked in). So nothing new's started in the
// background meanwhile (a room's warm-up, a look round, pictures going over: what's going waits),
// no room's built as you come up to it, and the shadows, drawn behind the curtain, hold still while
// the flash is over them. The first frames you see are just the casino.
const SETTLE = 1500; // ms after you walk in
const HOLD_SHADOWS = 700; // …the shadows hold still for this much of it
let walkedIn = -1e9;
if (typeof addEventListener === 'function') addEventListener('sjr:enter', () => (walkedIn = performance.now()));
/** You've only just walked in: background warm-ups wait till this says false (a second or so). */
export const walkingIn = (ms = SETTLE) => performance.now() - walkedIn < ms;
const settled = async () => {
  while (walkingIn()) await sleep(100);
};
const holdShadows = () => still || walkingIn(HOLD_SHADOWS);
const beenIn = () => walkedIn > 0; // (you've walked in: the loading curtain's up)
// how long an event's had you (ms, from when it was called; 0: none has): what's for later waits for it
let eventAt = 0;
function eventFor() {
  if (!wings.some((w) => w.event?.())) return (eventAt = 0);
  eventAt ||= performance.now();
  return performance.now() - eventAt + 1;
}
minding(() => prebuilding, walkingIn, eventFor);
const _cv = new THREE.Vector4();
const _cs = new THREE.Sphere();
const _cm = new THREE.Matrix4();
const plainCompile = THREE.Material.prototype.onBeforeCompile;
const plainRender = THREE.Object3D.prototype.onBeforeRender;
/** Is this box (world units, seen through the view-projection m) wholly behind the cover? */
function covered(box, m) {
  let x0 = Infinity;
  let x1 = -Infinity;
  let y0 = Infinity;
  let y1 = -Infinity;
  for (let i = 0; i < 8; i++) {
    _cv.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z, 1).applyMatrix4(m);
    if (_cv.w < 0.01) return false; // (part of it's behind your eyes: can't tell, draw it)
    const x = _cv.x / _cv.w;
    const y = _cv.y / _cv.w;
    x0 = Math.min(x0, x);
    x1 = Math.max(x1, x);
    y0 = Math.min(y0, y);
    y1 = Math.max(y1, y);
  }
  return x0 > cover.x0 && x1 < cover.x1 && y0 > cover.y0 && y1 < cover.y1;
}
/** Where a box shows on the screen (seen through the view-projection m): { x0, y0, x1, y1 }, -1…1.
 *  Part of it behind your eyes: the whole screen (can't tell, so it might be anywhere). */
const _door = { x0: 0, y0: 0, x1: 0, y1: 0 };
const _rect = { x0: 0, y0: 0, x1: 0, y1: 0 };
function onScreen(box, m, out) {
  out.x0 = out.y0 = Infinity;
  out.x1 = out.y1 = -Infinity;
  for (let i = 0; i < 8; i++) {
    _cv.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z, 1).applyMatrix4(m);
    if (_cv.w < 0.01) {
      out.x0 = out.y0 = -1;
      out.x1 = out.y1 = 1;
      return out;
    }
    const x = _cv.x / _cv.w;
    const y = _cv.y / _cv.w;
    out.x0 = Math.min(out.x0, x);
    out.x1 = Math.max(out.x1, x);
    out.y0 = Math.min(out.y0, y);
    out.y1 = Math.max(out.y1, y);
  }
  return out;
}
const overlaps = (a, b) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
let kx = 1;
let ky = 1;
/** Is this thing (a plain mesh: its bounds are where it's drawn) wholly behind the cover? */
function hidden(o) {
  if (!o.isMesh || o.isSkinnedMesh || !o.frustumCulled || o.morphTargetInfluences || o.onBeforeRender !== plainRender) return false;
  const ms = o.material;
  for (const m of Array.isArray(ms) ? ms : [ms]) if (!m || m.isShaderMaterial || m.displacementMap || m.onBeforeCompile !== plainCompile) return false;
  const s = o.boundingSphere !== undefined ? o.boundingSphere : o.geometry.boundingSphere; // (worked out already: it passed the frustum test)
  if (!s || s.radius <= 0) return false;
  _cs.copy(s).applyMatrix4(o.matrixWorld);
  // 🚪 the hall, from inside a room (drawAll): not in here with you, and your archway's out of sight
  const away = !!portal && !portal.box.intersectsSphere(_cs);
  if (away && !portal.door) return true;
  _cv.set(_cs.center.x, _cs.center.y, _cs.center.z, 1).applyMatrix4(_cm);
  const w = _cv.w - _cs.radius;
  if (w < 0.01) return false;
  const rx = (_cs.radius * kx) / w;
  const ry = (_cs.radius * ky) / w;
  const x = _cv.x / _cv.w;
  const y = _cv.y / _cv.w;
  // ...or it is in sight, but this isn't in the bit of the hall it frames
  const d = away && portal.door;
  if (d && (x + rx < d.x0 || x - rx > d.x1 || y + ry < d.y0 || y - ry > d.y1)) return true;
  return !!cover && x - rx > cover.x0 && x + rx < cover.x1 && y - ry > cover.y0 && y + ry < cover.y1;
}
function trim(items) {
  let n = 0;
  for (let i = 0; i < items.length; i++) if (!hidden(items[i].object)) items[n++] = items[i];
  items.length = n;
}
// A shader that's still being made holds up whoever draws with it till it's done, and the whole casino
// with them. Whatever's waiting for one turns up when it's in instead, a moment later: nothing that's
// been drawn before is ever left out. (Behind the curtain nobody minds the wait, and it's all there)
function leaveOut(items) {
  let n = 0;
  for (let i = 0; i < items.length; i++) if (!halfMade(W.renderer, items[i].material)) items[n++] = items[i];
  items.length = n;
}
// three.js draws the shadows between sorting what's to be drawn and drawing it: that's the moment
const hooked = new WeakSet();
function hookCover(r) {
  if (hooked.has(r.shadowMap)) return;
  hooked.add(r.shadowMap);
  const shadows = r.shadowMap.render;
  r.shadowMap.render = function (lights, scene, cam) {
    shadows.call(this, lights, scene, cam);
    if (!culling || !r.renderLists) return;
    culling = false; // (once: a draw inside this draw is none of our business)
    const list = r.renderLists.get(scene, 0);
    if (making) for (const l of [list.opaque, list.transmissive, list.transparent]) leaveOut(l);
    if (!cover && !portal) return;
    _cm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    const P = cam.projectionMatrix.elements;
    kx = Math.abs(P[0]) * 1.15; // (a ball off to one side looks a bit wider than it is)
    ky = Math.abs(P[5]) * 1.15;
    trim(list.opaque);
    trim(list.transmissive);
    trim(list.transparent);
  };
}
/** The casino's own draw: whatever's behind your phone left out (and, for the hall drawn from inside a
 *  room, whatever's behind that room's walls: portal). */
let portal = null; // { box, door }: drawAll, round the hall's draw
let making = false; // there are shaders on their way: see leaveOut
function drawCovered(r, scene, cam) {
  hookCover(r);
  making = beenIn() && !prebuilding && stillAtIt(r);
  culling = !!cover || !!portal || making;
  try {
    r.render(scene, cam);
  } finally {
    culling = false;
  }
}
// a room that gets its own shaders ready (the events: heist3d.js Primer) isn't drawn till it says so
const shy = (w) => w.room.primed === false;
onShadows(() => wings.forEach((w) => (w.lightsAge = 1e9))); // (another quality: every room's lamp's seen to again)
function lightsOf(w, room = w.room) {
  const mine = room === w.room;
  if (mine && (w.lightsAge += 1) < 90) return w.lights;
  const list = [];
  room.scene.traverse((o) => {
    if (o.isPointLight || o.isSpotLight) list.push(o);
    if (o.isLight && o.castShadow) soften(o); // (its shadow's edge, at the quality you're on: shadows3d.js)
  });
  if (!mine) return list; // (a spare's, looked round once behind the curtain: see dryRun)
  w.lightsAge = 0;
  return (w.lights = list);
}
// solo: the room is all there is (you're deep in a scene that was never built to be seen from
// outside, like the heist's three sets): no clipping, its own sky, nothing of the hall
// (shadows: false → a rehearsal of a room that's on show already: they're left as they are)
function drawWing(w, solo = false, eyes = null, room = w.room, shadows = true) {
  const { renderer: r, camera } = W;
  const scene = room.scene;
  const rc = w.rc;
  // (eyes: a camera in the room's own units instead of yours, for a rehearsal: see dryRun)
  if (eyes) rc.matrix.copy(eyes.matrixWorld);
  else rc.matrix.multiplyMatrices(w.Minv, camera.matrixWorld);
  const lens = eyes || camera;
  rc.matrixWorld.copy(rc.matrix);
  rc.matrixWorldInverse.copy(rc.matrix).invert();
  rc.projectionMatrix.copy(lens.projectionMatrix);
  rc.projectionMatrixInverse.copy(lens.projectionMatrixInverse);
  // the room's lights and haze were made for its own units: the eyes see them s times bigger
  const s = w.s;
  const saved = [];
  const lights = lightsOf(w, room); // (and these same ones put back after: a spare's aren't w.lights)
  for (const l of lights) {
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
  const fresh = !((w.shadowT ?? 0) > 0); // (asked to be drawn whole again: see dryRun, moveIn)
  const due = !!eyes || w.inside || w.seat > 0 || (w.shadowT = (w.shadowT ?? 0) - 1) <= 0;
  if (w.shadowT <= 0) w.shadowT = 20;
  // (your phone's out: they hold still, see setStill; never a rehearsal's, that's for the shaders.
  // Or you've just walked in: the same, unless they're due to be drawn whole, after a look round)
  const hold = w.shadowed && (still || (walkingIn(HOLD_SHADOWS) && !fresh));
  r.shadowMap.needsUpdate = shadows && due && !(hold && !eyes);
  if (r.shadowMap.needsUpdate && room === w.room) w.shadowed = true;
  try {
    // (a rehearsal sees through its own eyes, not yours: nothing of it's behind your phone)
    if (eyes) r.render(scene, rc);
    else drawCovered(r, scene, rc);
  } finally {
    // (whatever happened, the room's left the way it was made: a light left s times up is a white-out)
    r.clippingPlanes = NO_PLANES;
    r.toneMappingExposure = exp;
    scene.background = bg;
    if (fog?.isFogExp2) fog.density = fogWas[0];
    else if (fog) [fog.near, fog.far] = fogWas;
    let i = 0;
    for (const l of lights) {
      l.intensity = saved[i++];
      l.distance = saved[i++];
    }
  }
}

// 🌀 Something has the whole of your eyes for a while (the blackout dream: dream.js). It's drawn by
// this same renderer, every frame, instead of the casino; the casino holds its breath meanwhile
let takeover = null;
/** fn(dt) draws each frame instead of the casino; null gives the casino its frames back. */
export function takeScreen(fn) {
  takeover = fn;
}

// you've just gone from one room to another: what's new in there costs a bit the first time
let roomWas = null;
let roomAt = 0;
function movedRoom(now) {
  const id = here()?.id ?? null;
  if (id !== roomWas) (roomWas = id), (roomAt = now);
  return now - roomAt < 2000;
}

/** One frame of the whole casino. Called by the hall (wheel.js) after you've moved. */
export function renderWorld(dt) {
  const now = performance.now();
  // (the dial goes by frames of just the casino: nobody walking in, nothing loading, no phone in the way)
  pace(now, !takeover && !still && !prebuilding && beenIn() && !walkingIn(4000) && !document.hidden && !stillAtIt(W.renderer) && !movedRoom(now));
  if (takeover) return void takeover(dt);
  W.drawnAt = now; // (the casino's being drawn: see drawing())
  goOn(dt);
  drawFrame();
  lineUp();
}

/**
 * 🌅 The casino's first frame after something else had your eyes (the dream: dream.js), a piece a
 * frame, while that something still has the screen and nothing of it shows (the dream's white is
 * over it all). Step 0: the casino catches up (who's where, the rooms' clocks, your seat, no
 * drawing); then the hall, a slice at a time; then each room you'd see; then the event you're in,
 * as it's seen once your eyes are all the way into it; last, one whole frame. A first look at a
 * place costs (its pictures to the GPU, each shader's first use, every material set up): this way
 * it's paid a bit per frame, not all in one. False once that whole frame's been drawn.
 */
export function primeWorld(step, dt) {
  const { renderer: r, camera, scene } = W;
  goOn(dt);
  if (step === 0) return true;
  const parts = [];
  const slices = hallSlices();
  for (let i = 0; i < slices.length; i++) parts.push(['hall', i]);
  for (const w of inView()) parts.push(['wing', w]);
  for (const w of wings) if (w.room && !w.room.paused && !shy(w) && w.focus?.()) parts.push(['solo', w]);
  const part = parts[step - 1];
  if (!part) {
    drawFrame();
    lineUp();
    return false;
  }
  r.setClearColor(W.bg, 1);
  r.clear();
  if (part[0] === 'hall') {
    // the rest of the hall's hidden for now (never a light: the shaders are made for every light)
    const hide = slices.filter((_, i) => i !== part[1]).flat();
    for (const o of hide) o.visible = false;
    try {
      r.clippingPlanes = NO_PLANES;
      r.shadowMap.autoUpdate = true;
      r.render(scene, camera);
    } finally {
      for (const o of hide) o.visible = true;
    }
  } else drawWing(part[1], part[0] === 'solo');
  r.clippingPlanes = NO_PLANES;
  r.shadowMap.autoUpdate = true;
  return true;
}
// the hall's things in three piles (the ones that are showing and have no light in them)
const HALL_SLICES = 3;
function hallSlices() {
  const kids = W.scene.children.filter((o) => o.visible && !o.isLight && !o.getObjectByProperty('isLight', true));
  const n = Math.ceil(kids.length / HALL_SLICES) || 1;
  const out = [];
  for (let i = 0; i < kids.length; i += n) out.push(kids.slice(i, i + n));
  return out;
}

// the casino goes on: who's where, the rooms' clocks, your seat, your body
function goOn(dt) {
  const { camera } = W;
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
}

// the casino, drawn, and whatever's drawn over it
function drawFrame() {
  const { renderer: r, camera } = W;
  beginPicture(); // (from here "the canvas" is its glass, if it's on)
  try {
    drawCasino(r);
    for (const f of lensHooks) f(r, camera);
  } finally {
    endPicture(camera); // …and here it's developed, drunk eyes and all, and on the real one
  }
  for (const f of overHooks) f(r, camera);
}
function drawCasino(r) {
  // all the way into an event's scene: draw just that, with its own sky (see drawWing)
  // (once its shaders are ready: till then the casino's drawn as usual, a moment at most)
  const solo = wings.find((w) => shows(w) && !shy(w) && w.seat >= 0.999 && w.focus?.() && warm(w) && !onItsWay.has(w.room));
  if (solo) {
    const bg = solo.room.scene.background;
    r.setClearColor(bg?.isColor ? bg : W.bg, 1);
    r.clear();
    for (const w of wings) w.drawn = w === solo;
    drawWing(solo, true);
    r.clippingPlanes = NO_PLANES;
    r.shadowMap.autoUpdate = true;
  } else drawAll();
}

// every room's camera now says what was drawn: their raycasts, labels and consoles line up
function lineUp() {
  const { camera } = W;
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

const SIGHT = 150; // how far off you can make out what's going on in a room (hall units: 16 metres)
// a room's drawn if you're in it, or can see its archway (and some of the room past it)
// (a room that's just been built isn't drawn till its shaders are ready: see warm())
function inView() {
  const { camera } = W;
  pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  frustum.setFromProjectionMatrix(pv);
  const mine = here();
  // From inside a room you only see the rest through its own archway: with that out of sight there's
  // nothing else to see, and a room off the same wall as yours never shows (its archway's edge-on to
  // yours). Its walls hid it anyway; now it isn't drawn behind them either.
  // The rooms things happen in only once you're near (the studio's set is built behind the curtain
  // now, but it's no more drawn from the far end of the hall than it was). A room that's just been
  // built isn't drawn till its shaders are ready, even the one you're in (you woke up in the hotel).
  // One whose archway's wholly behind your phone isn't drawn at all. One built in the hall (the
  // arcade) only from its archway's side: from round the back its own walls are all there is to see
  const shut = !!mine && !frustum.intersectsBox(mine.arch);
  const beside = (w) => !!mine && w.out === mine.out && (mine.dir[0] ? w.at[0] === mine.at[0] : w.at[1] === mine.at[1]);
  const eye = _eye.setFromMatrixPosition(camera.matrixWorld);
  // ...and through it, only what's framed by it: a room whose archway is off to the side of yours on
  // the screen is behind your own walls (looking back out of the derby lot or the arcade, or round
  // and round on the bull, that was every room across the hall drawn for nothing)
  const door = mine && !shut ? onScreen(mine.arch, pv, _door) : null;
  const framed = (w) => !door || overlaps(onScreen(w.arch, pv, _rect), door);
  // From the far side of a floor this size a room's a lit doorway: its walls and its ceiling are the
  // hall's own (hall3d.js) and they're always there, but who's in it and what they're at is only
  // drawn from SIGHT away (a bit further off, once it's drawn: no popping at the line). Sat at a game
  // through somebody else's archway, or with your eyes on one that's got you: always
  const sees = (w) => w.seat > 0 || distTo(w, eye) < (w.drawn ? SIGHT * 1.12 : SIGHT);
  const seen = (w) =>
    w === mine ||
    (!shut && !beside(w) && (!w.noPrebuild || w.near || w.seat > 0) && opensTo(w, eye) && sees(w) && frustum.intersectsBox(w.arch) && frustum.intersectsBox(w.box) && framed(w) && !(cover && covered(w.arch, pv)));
  return wings.filter((w) => shows(w) && !shy(w) && seen(w) && warm(w, w === mine));
}

function drawAll() {
  const { renderer: r, camera, scene } = W;
  const mine = here();
  const list = inView();
  for (const w of wings) w.drawn = list.includes(w);
  // far rooms first, the one you're in last (its glass and glow over everything behind)
  const eye = camera.position;
  list.sort((a, b) => (b === mine) - (a === mine) || distTo(b, eye) - distTo(a, eye));

  r.setClearColor(W.bg, 1);
  r.clear();
  const last = mine && list[list.length - 1] === mine ? list.pop() : null;
  for (const w of list) drawWing(w);
  r.clippingPlanes = NO_PLANES;
  r.shadowMap.autoUpdate = !(holdShadows() && W.shadowed); // the hall's own shadows: every frame
  r.shadowMap.needsUpdate = false;
  W.shadowed = true;
  // from inside a room the hall's only seen through your archway (see inView): what's neither in
  // here with you nor framed by it is behind your walls, and isn't drawn (its shadows still are)
  portal = portalOf(mine);
  try {
    drawCovered(r, scene, camera);
  } finally {
    portal = null;
  }
  if (last) drawWing(last);
  r.shadowMap.autoUpdate = true;
}
// (pv and frustum are this frame's: inView's just been)
const _pbox = new THREE.Box3();
const _pdoor = { x0: 0, y0: 0, x1: 0, y1: 0 };
function portalOf(mine) {
  if (!mine) return null;
  // (the room's walls, its people, your own body: in it, or near enough, they're drawn)
  _pbox.copy(mine.box).expandByScalar(2);
  return { box: _pbox, door: frustum.intersectsBox(mine.arch) ? onScreen(mine.arch, pv, _pdoor) : null };
}

// A room that's just been built has shaders the GPU's never seen and pictures it's never been sent.
// Drawn straight away, the first frame waits for all of it (that's the freeze as you walk up to a
// room); so its shaders are compiled in the background first, as they'll be drawn (its lights, its
// clipping planes, its shadows), its pictures go over a few at a time, and the room's drawn once
// that's done. false: not yet. (Behind the loading curtain prebuild() does all of this for every room.)
// One the curtain couldn't wait for (a new player's browser, with no shaders saved yet) is seen to
// as you come up to it, not while you're stood at a table across the hall: its shaders and its first
// look round can't be cut small enough to go unnoticed. (mine: you're in it)
const blank = new THREE.Scene();
function warm(w, mine = false) {
  if (w.room.primed) return true; // (it got its own shaders ready: heist3d.js Primer)
  if (w.warmFor === w.room) return w.warmReady;
  if (!(mine || w.near || w.bound || w.seat > 0)) return false;
  if (!mine && !(w.seat > 0) && walkingIn()) return false; // (you've just walked in: in a moment)
  const room = (w.warmFor = w.room);
  w.warmReady = false;
  readyRoom(w, room);
  return false;
}

/** Get this room ready to be seen while the casino carries on, and only draw it once it is (in `most`
 *  ms whatever happens, from when its turn comes). What a room an event's about to walk you into asks
 *  for too (kitchen3d.js Stage3D.warmUp). onFoot: you're off the moment it can be seen through its
 *  archway; how it looks on its own, once your eyes are all the way in, is got ready on the way over. */
export function readyRoom(w, room, most = 15000, onFoot = false) {
  w.warmFor = room;
  w.warmReady = false;
  if (onFoot && w.focus) onItsWay.add(room);
  let over = false;
  const done = () => {
    over = true;
    if (w.warmFor === room) w.warmReady = true;
  };
  const late = inTurn(w.id, rankOf(w, room), () => over || w.room !== room).then(() => sleep(most));
  const ready = Promise.race([warmUp(w, room), late]).then(done, done);
  if (onItsWay.has(room)) ready.then(() => onItsOwn(w, room));
  return ready;
}
// (rooms that aren't ready to be drawn on their own yet: till they are, they're drawn the way you saw
// them walking in, with the hall behind you, and nobody can tell)
const onItsWay = new WeakSet();
async function onItsOwn(w, room) {
  const still = () => w.room === room;
  const turn = { who: `${w.id}, on its own`, rank: rankOf(w, room), stop: () => !still() };
  const extra = room.unseen?.() || [];
  const draw = () => {
    room.camera.updateMatrixWorld();
    drawWing(w, true, room.camera, room, false);
  };
  const ways = () => [[w.rc, NO_PLANES]];
  const job = (async () => {
    await metered(compileFor(room.scene, w.rc, NO_PLANES, extra, null, SIP), turn.stop, AHEAD, turn);
    await lookRound(room.scene, draw, { idle: true, still, extra: extra.filter((o) => !o.parent), who: turn.who, rank: turn.rank, hurry: () => true, ways, shadows: false });
  })().catch((e) => console.warn('a room on its own', w.id, e));
  await Promise.race([job, sleep(15000)]); // (whatever happens, not for ever)
  leaveLine(turn.who);
  onItsWay.delete(room);
}

// how much of a hurry a room's in (compile.js myTurn): it's happening to you, or you're stood in it ·
// you're near it, or on your way · it's across the hall · it's a spare, waiting in the wings
const rankOf = (w, room) => () => {
  if (w.room !== room) return 0;
  return w.inside || w.seat > 0 || w.busy?.() ? 3 : w.near || w.bound ? 2 : 1;
};
/** A room's shaders compiled, its pictures sent and a look round it, a few things at a time. */
async function warmUp(w, room, budget = 6) {
  const still = () => w.room === room;
  const turn = { who: w.id, rank: rankOf(w, room), stop: () => !still() };
  try {
    // (a compile behind the curtain that was cut short as it lifted gets asked for again: all of it)
    if (!(await compileAll(w, room, turn.stop, 3, turn)) && still()) await compileAll(w, room, turn.stop, 3, turn);
    // its shaders are in, so nothing drawn now waits for the GPU to make one; the rest doesn't take long
    await upload(roots(room), budget, breathe, turn.stop, turn);
    if (still() && !(await dryRun(w, room, true, still)) && still()) await dryRun(w, room, true, still);
  } finally {
    leaveLine(w.id);
  }
}
/** One look round a scene of this room's that isn't ready to be seen yet, in quiet moments, both ways
 *  it's drawn (an event's own: heist3d.js Primer). Resolves true if it was all of it. */
export async function lookOver(w, room, still) {
  const stop = () => !still();
  await metered(compileShadows(room.scene, w.rc, room.unseen?.() || [], null, SIP), stop, AHEAD, { who: w.id, rank: rankOf(w, room) });
  const whole = await dryRun(w, room, true, still);
  leaveLine(w.id);
  return whole;
}
const roots = (room) => [room.scene, ...(room.unseen?.() || [])];

/** A room built ahead of time moving in (a spare from behind the curtain, the studio's set coming
 *  back): it's warm already, unless something new's been put in it since, or the curtain lifted
 *  before it was looked round (then it's warmed like a new room, before it's drawn). */
export function moveIn(w, room, changed = false) {
  attach(w, room);
  if (changed) {
    compiled.delete(room);
    looked.delete(room);
    lookedWhole.delete(room);
  }
  const ready = !changed && lookedWhole.has(room);
  w.warmFor = ready ? room : null;
  w.warmReady = ready;
  w.shadowT = 0; // (its shadows drawn afresh: a look round in pieces leaves only the last piece's)
}

/** Somebody (or something) turning up late in a room that's open already (the derby's crowd, if you got
 *  there before they did): put in hidden, their shaders, shadows and pictures seen to as the room's own
 *  were, and shown once drawing them costs nothing. */
export async function bringIn(w, room, things) {
  const still = () => w.room === room;
  const warming = () => still() && w.warmFor === room && !w.warmReady;
  while (warming()) await sleep(60); // (the room itself first)
  if (!still()) return;
  const known = w.warmFor === room; // (a room nobody's got ready yet: they're got ready with it)
  for (const o of things) (o.visible = !known), room.scene.add(o);
  if (!known) return;
  const turn = { who: `${w.id}, late`, rank: rankOf(w, room), stop: () => !still() };
  try {
    await metered([...compileFor(room.scene, w.rc, w.planes, [], things, SIP), ...compileShadows(room.scene, w.rc, [], things, SIP)], turn.stop, AHEAD, turn);
    await upload(things, 4, breathe, turn.stop, turn);
    await inTurn(turn.who, turn.rank, turn.stop); // (the clock's not running while it waits its turn)
    const draw = () => {
      drawRoom(w, room);
      w.shadowed = false; // (only theirs are in the shadow map now: the next frame draws everybody's, phone up or not)
      w.shadowT = 0;
    };
    await Promise.race([lookRound(room.scene, draw, { idle: true, still, who: turn.who, rank: turn.rank, only: things, hurry: () => w.inside, ways: waysOf(w, room) }), sleep(4000)]);
  } catch (e) {
    console.warn('bring in', w.id, e);
  }
  leaveLine(turn.who);
  for (const o of things) o.visible = true;
  w.shadowT = 0; // (its shadows whole again: the look round only drew theirs)
}

/** Things in the hall you haven't seen yet (the bottle girls behind their bar, your menu): their shaders
 *  made in turn, a sip at a time. Resolves once they're in. rank: see compile.js myTurn. */
export async function readyInHall(things, who, rank = () => 1) {
  if (!W?.renderer.compileAsync) return;
  await metered(compileFor(W.scene, W.camera, NO_PLANES, [], things, SIP), undefined, AHEAD, { who, rank });
  leaveLine(who);
}

// ---------- shaders, a handful at a time ----------
// A whole room's shaders asked for at once is seconds of work for the GPU on a new player's browser
// (nothing saved yet), and every frame waits behind it, long after. Asked for a handful at a time
// (the next lot once one's done), the GPU never has much in hand, and it stops when it's told to:
// the curtain's lifting, and what's left is done as you come up to the room.
// With you walking about it goes in sips, and in turn (compile.js myTurn), each one only once there's
// room for it (compile.js roomToMake): the GPU draws the casino with one hand and makes them with the
// other, and a frame waits for whichever it's at.
const LOT = 12; // new materials in a lot
const SIP = 1; // …and with you walking about: one shader
const AHEAD = 2; // lots the GPU has in hand at once
const ASKED = 12; // …and with you walking about (what's in the making is counted: these are only waiting to be asked about)
const GULP = 4; // ms of handing over in one go, with you walking about

/** What makes the same material a different shader: instanced, skinned, dots, its paint, extra uvs… */
export function kindOf(o) {
  const at = o.geometry?.attributes ?? {};
  const mo = o.geometry?.morphAttributes ?? {};
  return (
    (o.isInstancedMesh ? 'i' + (o.instanceColor ? 'c' : '') : '') +
    (o.isBatchedMesh ? 'b' : '') +
    (o.isSkinnedMesh ? 's' : '') +
    (o.isPoints ? 'p' : '') +
    (o.isLine ? 'l' : '') +
    (at.color ? 'c' + at.color.itemSize : '') +
    (at.uv1 ? 'u1' : '') +
    (at.uv2 ? 'u2' : '') +
    (at.uv3 ? 'u3' : '') +
    (at.tangent ? 't' : '') +
    (mo.position ? 'mp' + mo.position.length : '') +
    (mo.normal ? 'mn' : '') +
    (mo.color ? 'mc' : '')
  );
}
/** Things in lots, `size` new materials in each. (One at a time, it's shaders that are counted: a
 *  material on another kind of thing is another one. nameOf: what tells two materials' apart) */
export function lotsOf(list, size = LOT, nameOf = (m) => m.id) {
  const out = [];
  const had = new Set();
  let cur = [];
  let fresh = 0;
  for (const o of list) {
    const kind = size > 1 ? '' : kindOf(o);
    for (const m of [].concat(o.material || [])) {
      const name = size > 1 ? m : `${nameOf(m)}/${kind}`;
      if (!had.has(name)) (had.add(name), fresh++);
    }
    cur.push(o);
    if (fresh >= size) {
      out.push(cur);
      cur = [];
      fresh = 0;
    }
  }
  if (cur.length) out.push(cur);
  return out;
}

// jobs (each () => a promise), `ahead` at a time. stop(): true → the rest aren't started (→ false)
// turn: { who, rank }: they wait their turn (and keep it while the GPU's at them), and for there to be
// room for another in the making: that's what holds them back then, not `ahead`
async function metered(jobs, stop = () => false, ahead = AHEAD, turn = null) {
  const going = new Set();
  if (turn) ahead = ASKED;
  let t0 = performance.now();
  const downTo = async (n) => {
    while (going.size > n) {
      await Promise.race(turn ? [...going, sleep(500)] : going);
      if (turn) myTurn(turn.who, turn.rank());
    }
  };
  for (const job of jobs) {
    await downTo(ahead - 1);
    if (walkingIn()) await settled(); // (you've just walked in: the next lot waits a moment)
    if (turn) {
      // (a lot with nothing new in it is over at once, and a whole room of those is a long task)
      if (performance.now() - t0 > GULP) {
        await (turn.rank() >= 3 ? sleep(0) : idleMoment(200));
        t0 = performance.now();
      }
      const t = performance.now();
      await toMake(turn.who, turn.rank, stop);
      if (performance.now() - t > 2) t0 = performance.now(); // (it had to wait: that was a breath)
    }
    if (stop()) {
      await downTo(0);
      return false;
    }
    let p;
    try {
      p = Promise.race([job(), sleep(10000)]); // (a GPU that never says it's done: on we go)
    } catch {
      continue;
    }
    if (turn) handedOver(W.renderer);
    const q = p.catch(() => {}).then(() => going.delete(q));
    going.add(q);
  }
  await downTo(0);
  return true;
}

// its shaders as they'll be drawn from the hall (clipped to the room), and, for a room things happen
// in, as they're drawn once you're all the way in (on its own, no planes); and its shadows.
// (Once per room: the casino asking again later finds them on their way, or done. stop: see metered;
// cut short, it's forgotten, so the next ask starts again: what's done already is quick)
const compiled = new WeakMap();
function compileAll(w, room, stop = undefined, ahead = AHEAD, turn = null) {
  let job = compiled.get(room);
  if (!job) {
    const extra = room.unseen?.() || [];
    const size = turn ? SIP : LOT;
    const jobs = [...compileFor(room.scene, w.rc, w.planes, extra, null, size), ...compileShadows(room.scene, w.rc, extra, null, turn ? SIP : undefined)];
    if (w.focus && !onItsWay.has(room)) jobs.push(...compileFor(room.scene, w.rc, NO_PLANES, extra, null, size));
    job = metered(jobs, stop, ahead, turn).then((whole) => {
      if (!whole && compiled.get(room) === job) compiled.delete(room);
      return whole;
    });
    compiled.set(room, job);
  }
  return job;
}

/** A handful of things, to compile as if they were a scene. */
export const few = (list) => ({ traverse: (f) => list.forEach((o) => f(o)), traverseVisible() {} });

// → jobs, a lot of things each, in the scene's lights and haze (only: just these things in it, not
// all of it. A job's told how to ask: 'compile' only asks, 'compileAsync' says when they're done, too)
function compileFor(scene, cam, planes, extra = [], only = null, size = LOT) {
  // a thing with clipping planes of its own (Dragon Rush's symbols, cut off at the reel window)
  // has one shader for those and the room's together: each lot's compiled with as many as it'll have
  const byClips = new Map();
  const put = (o) => {
    if (!o.material) return;
    const k = clipsOf(o);
    (byClips.get(k) ?? byClips.set(k, []).get(k)).push(o);
  };
  for (const o of only ?? [scene]) o.traverse(put);
  // and the things it brings out later that aren't in it yet (Dragon Rush's special symbols)
  for (const u of extra) u.traverse(put);
  const jobs = [];
  for (const [k, list] of byClips) {
    const all = k ? planes.concat(Array.from({ length: k }, () => new THREE.Plane())) : planes;
    for (const lot of lotsOf(list, size)) jobs.push((ask) => compileLot(lot, cam, scene, all, ask));
  }
  return jobs;
}
function compileLot(list, cam, scene, planes, ask = 'compileAsync') {
  const r = W.renderer;
  try {
    // an empty render sets the renderer up with that many clipping planes (they're part of a shader)
    r.clippingPlanes = planes;
    r.render(blank, cam);
    const job = r[ask](few(list), cam, scene);
    for (const o of list) noteAsked(o, scene, planes.length);
    return job;
  } finally {
    r.clippingPlanes = NO_PLANES;
  }
}
// how many clipping planes of its own a thing has
function clipsOf(o) {
  let k = 0;
  for (const m of [].concat(o.material || [])) k = Math.max(k, (!m.clipIntersection && m.clippingPlanes?.length) || 0);
  return k;
}

// What's been asked for: which material, on what kind of thing, in whose lights, cut off by how many
// planes. (A look round wants to know: somebody who's turned up since the room's shaders were asked for,
// or has changed their glasses, is seen to first. See lookRound)
const askedFor = new WeakMap(); // material → Set
const shadowsAskedFor = new Set();
// (a see-through thing with two sides is turned round and back every time it's drawn: its version says nothing)
const versionOf = (m) => ((m.transparent || m.transmission > 0) && m.side === THREE.DoubleSide && !m.forceSinglePass ? 'both' : m.version);
const wayName = (o, m, scene, planes) => `${scene.id}|${planes}|${kindOf(o)}|${versionOf(m)}`;
const shadowName = (o, m, scene, isPoint) => `${scene.id}|${kindOf(o)}|${standInName(isPoint, m)}`;
/** (An event's set asks for its own, heist3d.js Primer: it says so here.) */
export function noteAsked(o, scene, planes) {
  for (const m of [].concat(o.material)) (askedFor.get(m) ?? askedFor.set(m, new Set()).get(m)).add(wayName(o, m, scene, planes));
}
const NOT_ASKED = 1; // nobody's asked for its shader yet…
const NOT_IN = 2; // …or it's still being made, or nobody's asked the GPU about it (compile.js)
/** What a thing's waiting for before drawing it (ways: [[camera, planes], …]; lights: which kinds cast a
 *  shadow here, [point?, …]) costs no wait. 0: nothing. */
function waitsFor(o, scene, ways, lights) {
  const r = W.renderer;
  const at = (m) => {
    for (const p of r.properties.get(m).programs?.values() ?? []) if (isNew(r, p)) return NOT_IN;
    return 0;
  };
  let state = 0;
  const k = clipsOf(o);
  for (const m of [].concat(o.material || [])) {
    if (!r.properties.get(m).programs?.size) return NOT_ASKED;
    const had = askedFor.get(m);
    for (const [, planes] of ways) if (!had?.has(wayName(o, m, scene, planes.length + k))) return NOT_ASKED;
    state ||= at(m);
    if (!o.castShadow) continue;
    for (const isPoint of lights) {
      if (!shadowsAskedFor.has(shadowName(o, m, scene, isPoint))) return NOT_ASKED;
      const s = standIns.get(standInName(isPoint, m));
      if (s) state ||= at(s);
    }
  }
  return state;
}

// The shadows. Everything that casts one is drawn into its light's shadow map in a stand-in of
// three's own (a depth material), and compileAsync never sees those: they were compiled the first
// time a room's shadows were drawn, all at once (on a new player's browser, most of the freeze).
// Stand-ins of our own, set up the same way, make the very same shaders (three shares a shader
// between materials that match), so those are compiled in the background with the rest.
const SHADOW_SIDE = { [THREE.FrontSide]: THREE.BackSide, [THREE.BackSide]: THREE.FrontSide, [THREE.DoubleSide]: THREE.DoubleSide };
const standIns = new Map(); // (kept for good: one thrown away would take its shader with it)
let shadowTarget = null;
const shadowSide = (m) => m.shadowSide ?? SHADOW_SIDE[m.side] ?? THREE.BackSide;
const bumps = (m) => !!m.displacementMap && m.displacementScale !== 0;
function standInName(point, m) {
  const tex = (t) => (t ? `${t.channel}${t.isVideoTexture ? 'v' : ''}` : '-');
  return `${point}|${shadowSide(m)}|${tex(m.map)}|${tex(m.alphaMap)}|${m.alphaTest > 0}|${bumps(m) ? tex(m.displacementMap) : '-'}`;
}
function standIn(point, m) {
  const side = shadowSide(m);
  const bump = bumps(m);
  const key = standInName(point, m);
  let s = standIns.get(key);
  if (!s) {
    s = point ? new THREE.MeshDistanceMaterial() : new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
    s.side = side;
    s.alphaTest = m.alphaTest;
    standIns.set(key, s);
  }
  // (its pictures only while it's compiled: they say which shader, and then they're let go)
  s.map = m.map;
  s.alphaMap = m.alphaMap;
  s.displacementMap = bump ? m.displacementMap : null;
  return s;
}
/** Which kinds of light cast a shadow in here: true, a point light · false, any other. */
function shadowKinds(scene) {
  const kinds = new Set();
  if (W.renderer.shadowMap.enabled) scene.traverse((o) => o.isLight && o.castShadow && kinds.add(!!o.isPointLight));
  return [...kinds].sort((a, b) => b - a);
}
// → jobs, a lot of shadow casters each
function compileShadows(scene, cam, extra = [], only = null, size = LOT * 4) {
  const r = W.renderer;
  const kinds = shadowKinds(scene);
  const casters = [];
  const cast = (o) => (o.isMesh || o.isLine || o.isPoints) && o.castShadow && o.material && casters.push(o);
  for (const o of only ?? [scene]) o.traverse(cast);
  for (const u of extra) u.traverse(cast);
  if (!only) scene.userData.still?.traverse(cast); // (the hall's still shadows are drawn from shapes that aren't in it: shadows3d.js)
  if (!casters.length || !kinds.length) return [];
  shadowTarget ??= new THREE.WebGLRenderTarget(1, 1);
  const jobs = [];
  // (a point light's shadow is drawn with a different stand-in from a spotlight's or the sun's;
  // and stand-ins are few, so a lot's a big one. With you walking about: one stand-in's worth)
  for (const isPoint of kinds) for (const lot of lotsOf(casters, size, (m) => standInName(isPoint, m))) jobs.push((ask) => compileShadowLot(lot, isPoint, cam, scene, ask));
  return jobs;
}
function compileShadowLot(casters, isPoint, cam, scene, ask = 'compileAsync') {
  const r = W.renderer;
  const was = r.getRenderTarget();
  const mats = casters.map((o) => o.material);
  const { fog } = scene;
  try {
    scene.fog = null; // (a shadow map's drawn without any, and that's part of which shader it is)
    for (const o of casters) o.material = Array.isArray(o.material) ? o.material.map((m) => standIn(isPoint, m)) : standIn(isPoint, o.material);
    // drawn the way a shadow map is (into a target of its own: no tone mapping), and unclipped
    r.setRenderTarget(shadowTarget);
    r.clippingPlanes = NO_PLANES;
    r.render(blank, cam);
    const job = r[ask](few(casters), cam, scene);
    casters.forEach((o, i) => [].concat(mats[i]).forEach((m) => shadowsAskedFor.add(shadowName(o, m, scene, isPoint))));
    return job;
  } finally {
    scene.fog = fog;
    casters.forEach((o, i) => (o.material = mats[i]));
    r.setRenderTarget(was);
    for (const s of standIns.values()) s.map = s.alphaMap = s.displacementMap = null;
  }
}

/**
 * The hall's first frame, asked for early (behind the curtain, main.js: once the hall's built, and
 * again for whatever's moved in since). That frame used to ask the GPU for one shader, wait for it,
 * ask for the next: on a new player's browser (nothing saved yet) that's most of the loading. Asked
 * for all in one go, the GPU makes them side by side while main.js gets on with the rest. Nothing
 * waits here and nothing's drawn: the first frame's drawn whole, as ever, when they're in.
 * (Not in a browser that makes them one at a time whatever you do: there it's no help)
 */
const asked = new WeakSet();
export function askHall() {
  if (!W?.renderer.extensions.has('KHR_parallel_shader_compile')) return;
  const { renderer: r, scene, camera } = W;
  const fresh = [];
  scene.traverseVisible((o) => {
    if (o.material && !asked.has(o)) asked.add(o), fresh.push(o);
  });
  if (!fresh.length) return;
  try {
    // the big photographs first, while the GPU's nothing else to do (behind the shaders they'd wait)
    const photos = new Set();
    for (const o of fresh)
      for (const m of [].concat(o.material))
        for (const k of ['map', 'normalMap', 'roughnessMap']) if (m[k]?.image instanceof ImageBitmap) photos.add(m[k]);
    for (const t of photos) r.initTexture(t);
    const things = [few(fresh)]; // (just these: not what hangs off them as well)
    const still = scene.userData.still ? [scene.userData.still] : []; // (what casts and isn't in the hall: shadows3d.js)
    for (const job of [...compileShadows(scene, camera, still, things), ...compileFor(scene, camera, NO_PLANES, [], things)]) job('compile');
  } catch (e) {
    console.warn('the hall, asked for early', e); // (it's compiled as it's drawn, then)
  }
}

// the pictures things wear (painted canvases, mostly), sent to the GPU a few at a time
// (budget: ms at a go, or a function saying so; stop(): true → that's that; turn: see metered)
async function upload(list, budget, pause = breathe, stop = () => false, turn = null) {
  const r = W.renderer;
  const all = new Set();
  const add = (t) => t?.isTexture && all.add(t);
  for (const root of list) {
    root.traverse((o) => {
      for (const m of [].concat(o.material || [])) {
        for (const k in m) add(m[k]);
        for (const k in m.uniforms || {}) add(m.uniforms[k]?.value);
      }
    });
    add(root.background);
  }
  let t0 = performance.now();
  for (const t of all) {
    // (only ones with something to send: three sends the rest itself once they've loaded)
    if (t.isRenderTargetTexture || t.isVideoTexture || !t.version || !t.image || t.image.complete === false) continue;
    if (walkingIn()) {
      await settled(); // (you've just walked in: the rest go over in a moment)
      t0 = performance.now();
    }
    if (turn && !myTurn(turn.who, turn.rank())) {
      await inTurn(turn.who, turn.rank, stop);
      t0 = performance.now();
    }
    if (stop()) return;
    try {
      r.initTexture(t);
    } catch {}
    if (performance.now() - t0 > (typeof budget === 'function' ? budget() : budget)) {
      if (turn) handedOver(r);
      await pause();
      t0 = performance.now();
    }
  }
}

// One look round a room, drawn into a single pixel in the corner where nobody sees it: every mesh
// goes over to the GPU and every shader's used once (shadows too), so the first real look is free.
// The things it keeps hidden till they're wanted (a win's glow, a coin shower, the lasers) are in
// the look too: drawn for the first time mid-game, they were the odd hitch you'd get minutes in.
// It's done a few things at a time, and the next lot waits till the GPU's done with the last (on a
// new player's browser the GPU still has to make each shader its own the first time it's drawn,
// and a frame that had to wait behind all of that at once was a freeze). Behind the curtain a lot's
// drawn in a frame; out in the casino (idle: as you come up to a room) in the browser's quiet
// moments, small ones. (still(): false once the room's gone, put away or rebuilt meanwhile, or the
// curtain's lifting: then that's that, and the next ask starts again)
const corner = new THREE.Vector4();
const looked = new WeakMap(); // room → its look round (once is enough)
const lookedWhole = new WeakSet(); // the rooms that have had all of one
function dryRun(w, room, idle = false, still = () => true) {
  let job = looked.get(room);
  if (!job) {
    const extra = (room.unseen?.() || []).filter((o) => !o.parent);
    job = lookRound(room.scene, () => drawRoom(w, room), { idle, still, extra, who: w.id, rank: rankOf(w, room), hurry: () => !!(w.bound || w.inside || (w.room === room && w.busy?.())), ways: waysOf(w, room) })
      .catch(() => false)
      .then((whole) => {
        if (whole) {
          lookedWhole.add(room);
          room.warmed?.(); // (one that gets its own shaders ready needn't, now: heist3d.js Primer)
        } else if (looked.get(room) === job) looked.delete(room); // (cut short: another go next time it's wanted)
        w.shadowT = 0; // (its shadows drawn whole again the next time it's seen)
        return whole;
      });
    looked.set(room, job);
  }
  return job;
}
function drawRoom(w, room) {
  room.camera.updateMatrixWorld();
  drawWing(w, false, room.camera, room);
  if (w.focus && !onItsWay.has(room)) drawWing(w, true, room.camera, room);
}
// …and that in shaders: whose eyes, cut off at which planes
const waysOf = (w, room) => () => (w.focus && !onItsWay.has(room) ? [[w.rc, w.planes], [w.rc, NO_PLANES]] : [[w.rc, w.planes]]);
const drawable = (o) => o.isMesh || o.isLine || o.isPoints || o.isSprite;
// how many things a go behind the curtain, kept from one room to the next: a GPU that found the hall
// slow going (no shaders saved yet) isn't handed the whole of the next room at once, which held
// everything up for a second, right as the curtain was due up
let lotSize = 128;
const lookedAt = new WeakSet(); // things that have been in a look round
// …and the shaders. A thing with a shader that has costs next to nothing; one with a new shader is what
// a look round's for, so out in the casino it's a few of those a go, however many things that makes
const met = new WeakSet();
const NEW_ONES = 4;
function newTo(o) {
  let k = 0;
  for (const m of [].concat(o.material || [])) for (const p of W.renderer.properties.get(m).programs?.values() ?? []) if (!met.has(p)) met.add(p), k++;
  return k;
}
// (true: all of it looked at; false: cut short. only: just these things in it)
// (hurry(): you're on your way there, or stood in it: a busy moment will have to do. rank: how much of a
// hurry it's in, in the line for the GPU, compile.js: out in the casino everybody waits their turn)
// (ways, shadows: how `draw` draws, for the shaders. Out in the casino nothing's drawn that would have to
// wait for one: somebody who's turned up since the room's were asked for, a guest in glasses nobody's worn
// yet, has theirs made first, in the line like everybody's, and goes to the back meanwhile. Not for ever:
// PATIENCE ms of nothing left but waiting, and it's drawn as it is)
const PATIENCE = 8000;
const AT_ONCE = 256; // things checked for that in one go, at most
async function lookRound(scene, draw, { idle = false, still = () => true, extra = [], who = 'hall', only = null, hurry = () => false, rank = () => 1, ways = null, shadows = true }) {
  const things = [];
  for (const root of [...(only ?? [scene]), ...extra]) root.traverse((o) => drawable(o) && things.push(o));
  const careful = idle && !!ways;
  const known = new Set(things);
  const sentOff = new Set(); // things whose shaders this look round has had to ask for itself
  let waited = 0;
  let rounds = 0;
  const inIt = (o) => {
    for (let p = o; p; p = p.parent) if (p === scene || extra.includes(p)) return true;
    return false; // (they've left)
  };
  let n = idle ? 16 : who === 'hall' ? 128 : lotSize; // things a go: more when it's quick, fewer when it isn't
  // (a go costs something however little's in it: on a slow computer, crumbs would take for ever)
  const least = idle ? Math.max(8, Math.ceil(things.length / 24)) : 1;
  for (let i = 0; ; ) {
    if (i >= things.length) {
      // (anybody who's come in since it started: them too, or the first frame they're in waits for them)
      if (!careful || only || rounds++ >= 3) break;
      scene.traverse((o) => drawable(o) && !known.has(o) && (known.add(o), things.push(o)));
      if (i >= things.length) break;
    }
    if (idle) await inTurn(who, rank, () => !still());
    const since = performance.now();
    await (idle ? idleMoment(hurry() ? 100 : 1000) : breathe());
    if (!still()) return idle && leaveLine(who), false;
    if (!drawing()) {
      if (idle) leaveLine(who);
      await sleep(250); // (the casino's not being drawn (your phone's out): a pixel drawn now would show)
      continue;
    }
    if (walkingIn()) {
      await settled(); // (you've just walked in: the next lot waits a moment)
      continue;
    }
    if (idle && !myTurn(who, rank())) continue; // (somebody more urgent, while it waited for a quiet moment)
    const lot = new Set();
    const back = [];
    const ask = [];
    const how = careful ? ways() : [];
    const lights = careful && shadows ? shadowKinds(scene) : [];
    let took = 0;
    for (let k = 0; i + took < things.length && took < Math.max(n, AT_ONCE) && lot.size < n && k < (idle ? NEW_ONES : Infinity); took++) {
      const o = things[i + took];
      if (lot.has(o)) break; // (never the same thing twice in one)
      const waits = careful && waited < PATIENCE ? waitsFor(o, scene, how, lights) : 0;
      if (waits) {
        if (!inIt(o)) continue;
        back.push(o);
        if (waits === NOT_ASKED && !sentOff.has(o)) sentOff.add(o), ask.push(o);
        continue;
      }
      lot.add(o);
      k += newTo(o);
    }
    i += took;
    things.push(...back);
    if (ask.length) {
      const these = [few(ask)]; // (just these: not what hangs off them as well)
      const jobs = how.flatMap(([cam, planes]) => compileFor(scene, cam, planes, [], these, SIP));
      if (shadows) jobs.push(...compileShadows(scene, how[0][0], [], these, SIP));
      metered(jobs, () => !still(), AHEAD, { who, rank })
        .catch((e) => console.warn('a late one', who, e))
        .then(() => ask.forEach((o) => sentOff.delete(o))); // (changed again meanwhile: asked for again)
    }
    if (!lot.size) {
      if (back.length) await sleep(40), (waited += performance.now() - since);
      continue;
    }
    const t = performance.now();
    look(scene, draw, lot, extra, who);
    for (const o of lot) lookedAt.add(o);
    const ms = performance.now() - t;
    if (idle) handedOver(W.renderer);
    await gpuDone();
    const [quick, slow] = idle ? [3, 10] : [12, 40];
    n = ms < quick ? Math.min(1024, n * 2) : ms > slow ? Math.max(least, n >> 1) : n;
    if (!idle) lotSize = Math.max(8, n);
  }
  if (idle) leaveLine(who);
  return true;
}

// a light more or less is every shader in the room again: one that's hidden (and what it's in) stays so
function lit(scene) {
  const out = new Set();
  scene.traverse((o) => {
    if (o.isLight) for (let p = o; p; p = p.parent) out.add(p);
  });
  return out;
}
function look(scene, draw, lot = null, extra = [], who = 'hall') {
  const r = W.renderer;
  const was = []; // [thing, frustumCulled, visible, layers] to put back
  const cut = r.getScissorTest();
  r.getScissor(corner);
  const auto = r.shadowMap.autoUpdate;
  try {
    for (const u of extra) scene.add(u);
    const keep = lit(scene);
    scene.traverse((o) => {
      if (o.isLight || o === scene) return;
      const show = !o.visible && !keep.has(o);
      const skip = !!lot && drawable(o) && !lot.has(o); // (not this lot: layers, so what's in it still is)
      if (!o.frustumCulled && !show && !skip) return;
      was.push(o, o.frustumCulled, o.visible, o.layers.mask);
      o.frustumCulled = false; // (all of it, not just what its camera's looking at)
      if (show) o.visible = true;
      if (skip) o.layers.mask = 0;
    });
    r.setScissorTest(true);
    r.setScissor(0, 0, 1, 1);
    asDrawn(draw);
  } catch (e) {
    console.warn('dry run', who, e);
  } finally {
    r.clippingPlanes = NO_PLANES;
    r.setScissor(corner);
    r.setScissorTest(cut);
    r.shadowMap.autoUpdate = auto;
    for (let i = 0; i < was.length; i += 4) {
      const o = was[i];
      o.frustumCulled = was[i + 1];
      o.visible = was[i + 2];
      o.layers.mask = was[i + 3];
    }
    for (const u of extra) scene.remove(u);
  }
}

// The casino's being drawn right now (not paused behind your phone), or nobody can see it anyway
const drawing = () => document.hidden || performance.now() - (W.drawnAt ?? -1e9) < 300;
// The GPU's caught up with everything it's been asked so far (compile.js: a fence, looking never waits).
// timeout: ms at most (→ true: it has; false: it's still at it)
export const gpuDone = (timeout = 2000) => gpuThrough(W.renderer, timeout);

// ---------- behind the loading curtain: every room built, its shaders compiled ----------
// Building a room, compiling its shaders and sending its pictures over take the browser a good
// while the first time (two seconds, for Dragon Rush; more on a new player's empty shader cache),
// and that used to happen as you walked up to it. Now it's done before you walk in (loader.js
// waits for sjr:ready), a bit at a time with a breath in between so the curtain's bar keeps moving.
// The curtain doesn't wait past `until`, though (bar the hall's furniture and its own look round:
// you're stood in it), and nothing new's started after it: on a new player's browser what's left is done as you come up
// to each room (warm()), not in the background while you're stood at a table.
const WAIT = 12000; // ms past `hard` the curtain gives what the hall can't open without (`first`),
// not counting the time the page is busy (a slow computer's getting there: nothing's to pop in later)
let prebuilding = false;
let prebuildRan = false; // (then nothing's built in the background: see life())
/** The rooms are being built behind the loading curtain right now: their shaders are prebuild()'s job. */
export const behindCurtain = () => prebuilding;
const LAST_ORDERS = 1000; // ms the curtain gives the GPU, at most, to get through what it's been handed
const report = { done: false, ms: 0, curtain: 0, steps: [] };
/** What prebuild() did and how long each bit took (casino.prebuilt() in the console). */
export const prebuildReport = () => report;
// a moment for the browser to draw a frame (or a while, if the tab's hidden and frames have stopped)
const breathe = () => new Promise((res) => (requestAnimationFrame(() => res()), setTimeout(res, 100)));
const idleMoment = (wait = 1500) => new Promise((res) => (window.requestIdleCallback ? requestIdleCallback(() => res(), { timeout: wait }) : setTimeout(res, 200)));
const sleep = (ms) => new Promise((res) => setTimeout(res, ms));
// whatever the page put off till it had a moment to spare (the 3D confetti's canvas, …) gets it now,
// behind the curtain: idle callbacks run in the order they were asked for, so once this one's run,
// theirs have (and not a few seconds after you've walked in)
const quiet = () =>
  new Promise((res) => {
    if (window.requestIdleCallback) requestIdleCallback(() => res());
    else setTimeout(res, 50);
    setTimeout(res, 5000); // (a browser that's never idle: on we go)
  });

// A scene built in a room without moving in (what's there stays there): an event's scene, made
// ahead of time behind the curtain (main.js venues)
function park(w, make) {
  const had = w.room;
  try {
    return buildIn(w.id, make);
  } finally {
    w.room = had;
    w.lightsAge = 1e9;
  }
}

// The hall's own look round: the things you've not had in view yet (behind you as you walk in)
function drawHall() {
  const { renderer: r, scene, camera } = W;
  r.shadowMap.autoUpdate = true;
  r.render(scene, camera);
  W.shadowed = false; // (that was only a few things' shadows: the next frame draws them all again)
}
const lookHall = (still) => lookRound(W.scene, drawHall, { still });

// 🏛️ …and the rest of it. A new player's browser (no shaders saved yet) doesn't get round a hall this size
// before the curtain has to lift, and whatever was left froze the casino the first time it came into
// view: walking back out of the blackjack room, say, with the whole floor in front of you. So it carries
// on from where it was, nearest first, in quiet moments, till every last thing in the hall's been looked
// at, whichever archway you come out of. (And again as you walk into a room, for what's turned up since)
let goingRound = null;
// What nobody has to wait for behind the curtain (the light in the air: hall3d.js). It's not in the hall at
// all till the curtain's up; then it's first in the line, and only shown once drawing it costs nothing
const lateOnes = [];
/** Things for the hall that can turn up a moment after you do. shown(): there they are (let them fade in). */
export const bringLater = (things, shown = () => {}) => void lateOnes.push([things, shown]);
async function broughtLater(turn) {
  const { scene, camera } = W;
  for (const [things, shown] of lateOnes.splice(0)) {
    for (const o of things) (o.visible = false), scene.add(o);
    try {
      await metered(compileFor(scene, camera, NO_PLANES, [], things, SIP), undefined, AHEAD, turn);
      await lookRound(scene, drawHall, { idle: true, only: things, who: turn.who, rank: turn.rank, ways: () => [[camera, NO_PLANES]], shadows: false });
    } catch (e) {
      console.warn('late for the hall', e);
    }
    for (const o of things) o.visible = true;
    shown();
  }
}
function restOfHall() {
  if (!W || prebuilding || !prebuildRan) return null;
  return (goingRound ??= hallRound()
    .catch((e) => console.warn('the rest of the hall', e))
    .then(() => {
      leaveLine('hall');
      goingRound = null;
    }));
}
async function hallRound() {
  if (walkingIn()) await settled();
  const { scene, camera, fp } = W;
  const turn = { who: 'hall', rank: () => 1.5 }; // (after a room you're on your way to, before anything for later)
  await broughtLater(turn);
  const left = [];
  scene.traverse((o) => {
    if (!drawable(o) || !o.material || lookedAt.has(o)) return;
    const e = o.matrixWorld.elements;
    left.push([(e[12] - fp.pos.x) ** 2 + (e[14] - fp.pos.z) ** 2, o]);
  });
  if (!left.length) return;
  const things = [few(left.sort((a, b) => a[0] - b[0]).map((x) => x[1]))]; // (just these: not what hangs off them as well)
  await metered([...compileFor(scene, camera, NO_PLANES, [], things, SIP), ...compileShadows(scene, camera, [], things, SIP)], undefined, AHEAD, turn);
  await upload(things, 4, breathe, undefined, turn);
  await lookRound(scene, drawHall, { idle: true, only: things, who: 'hall', rank: turn.rank, ways: () => [[camera, NO_PLANES]] });
}

/**
 * Build every room off the hall that can be built, compile its shaders and send its pictures over.
 * rehearse: [[venueId, () => scene], …] what an event builds there later (the sink, the heist…):
 *           built in that room without moving in, warmed and looked round once unseen, then
 *           offered to the room (wing.stock(scene): true, it's kept as a spare the event can use
 *           instead of building its own); if it's not wanted it's put away keeping its shaders
 *           (Stage3D.retire), so the real one finds them compiled
 * first:    { name: fn } what the hall can't open without (its furniture): each fn → a promise of the
 *           things it's put in the scene, hidden. They're compiled, sent over, looked at once and
 *           only then shown, and the curtain waits for that, `hard` or not (WAIT at the most)
 * light:    (ms) => promise: the casino's light and finishes, if they weren't in yet (decor3d.js
 *           dressed()): waited for, ms at most, before the hall's look round
 * also:     { name: fn } anything else that's slow the first time (Dragon Rush's win-tally icons)
 * until:    performance.now() by which the promise resolves (the curtain lifts) and after which
 *           nothing new is started; whatever's not done is done as you come up to it
 * hard:     …unless the hall's look round isn't done yet: that's waited for till `hard`
 *           (and the GPU gets LAST_ORDERS on top, at most, to finish what it has in hand)
 * progress: (0..1) => … how far it's got (the curtain's bar)
 */
export function prebuild({ rehearse = [], light = null, first = {}, also = {}, until = Infinity, hard = until, progress = null } = {}) {
  const show = (things) => {
    for (const o of things) o.visible = true;
  };
  if (!W) {
    for (const fn of Object.values(first)) Promise.resolve(fn()).then(show, () => {});
    return Promise.resolve(report);
  }
  const t0 = performance.now();
  prebuilding = prebuildRan = true;
  let late = false; // past `until`: nothing new's started
  let lifted = false; // the curtain's lifting: the hall's look round stops too
  const left = () => until - performance.now();
  const rooms = wings.filter((w) => w.open && !(w.noPrebuild && !w.peek));
  const acts = rehearse.filter(([id]) => wingById(id));
  const total = 2 + !!light + 2 * (rooms.length + acts.length) + Object.keys(first).length + Object.keys(also).length + 1;
  let n = 0;
  // a step, if there's still time for one that size: need = ms it wants before `until` (-1: one
  // for the hall, which gets till the curtain lifts). One there's no time for is left (… (left))
  const step = async (name, fn, need = 0) => {
    await breathe();
    const s = performance.now();
    if (lifted || (need >= 0 && (late || left() < need))) {
      report.steps.push({ name: `${name} (left)`, ms: 0, late: lifted });
    } else {
      try {
        await fn();
      } catch (e) {
        console.warn('prebuild', name, e);
      }
      report.steps.push({ name, ms: Math.round(performance.now() - s), late: lifted });
    }
    progress?.(++n / total);
  };
  const built = []; // [wing, room]: built here, and not drawn till it's warm
  const warming = []; // [wing, room, its shaders compiling, an event's scene?]
  // the ones there wasn't time to warm go the casino's own way (warm()): as you come up to them
  const loosen = () => {
    for (const [w, room] of built) if (w.warmFor === room && !w.warmReady) w.warmFor = null;
  };
  // (shaders stop being asked for a moment before `until`, so the GPU's done with them by then)
  const noMoreShaders = () => late || left() < 500;
  let hallDone;
  const hallSeen = new Promise((res) => (hallDone = res));
  let furnish;
  const furnished = new Promise((res) => (furnish = res));
  // what the hall can't open without: its shaders are asked for the moment it's in, whatever else
  // is being built (the GPU gets on with them meanwhile)
  const must = Object.entries(first).map(([name, fn]) => [
    name,
    Promise.resolve()
      .then(fn)
      .then(async (things) => {
        await metered(compileFor(W.scene, W.camera, NO_PLANES, [], things), () => lifted, 4);
        return things;
      })
      .catch((e) => (console.warn('prebuild', name, e), [])),
  ]);
  const all = (async () => {
    // 0. the hall: everything in it compiled, not just what the curtain's view has seen so far
    let hall = null;
    await step('hall', () => void (hall = metered([...compileFor(W.scene, W.camera, NO_PLANES), ...compileShadows(W.scene, W.camera)], () => lifted, 4)), -1);
    // 1. every room built, one a step, while the GPU's at the hall's shaders (theirs come after
    //    the hall's look round: a GPU with a queue makes every first look at a shader wait behind it)
    //    (one that's furnished with something still on its way, a wing's wait(), is left for later)
    const later = [];
    const put = (w) =>
      step(w.id, () => {
        if (!(w.isOpen?.() ?? !!w.room)) buildIn(w.id, () => w.open());
        const room = w.room;
        if (!room) return; // (it said no: banned from the table… it's built as you come up to it)
        w.warmFor = room; // (the casino doesn't draw it meanwhile, nor start warming it itself)
        w.warmReady = false;
        built.push([w, room]);
      }, 300);
    for (const w of rooms) w.wait?.() ? later.push(w) : await put(w);
    for (const w of later.splice(0)) w.wait?.() ? later.push(w) : await put(w); // (most likely it's come meanwhile)
    // …and the light, if it came late: early on, so it's never lit with the curtain up (a freeze)
    if (light) await step('finishes', () => light(Math.min(1500, left() - 1500)), 2000);
    // 2. what the hall can't open without, all the way to being drawn once: the curtain's going
    //    nowhere till that's done (so it's before the rest of the hall, which has only till `hard`)
    for (const [name, job] of must) {
      await step(name, async () => {
        const things = await job;
        const still = () => !lifted;
        await upload(things, 30, breathe, () => !still());
        await lookRound(W.scene, () => W.renderer.render(W.scene, W.camera), { still, only: things });
        show(things);
      }, -1);
    }
    furnish();
    // 3. the hall's pictures, and one look round it, before the curtain lifts: you're stood in it
    await step('hall (warmed)', async () => {
      const still = () => !lifted;
      await Promise.race([hall, sleep(Math.max(0, hard - performance.now()))]);
      if (!still()) return;
      await upload([W.scene], 30, breathe, () => !still());
      if (still()) await lookHall(still);
    }, -1);
    hallDone();
    // (the furniture's in or it's never coming, so nobody's waiting for it any more. If there's no time
    // left now, it's built as you come up to it, like any other)
    for (const w of later) await put(w);
    // 4. the rooms' shaders, one room after another, a few at a time, while each one before is
    //    looked round
    let chain = Promise.resolve(true);
    const queue = (w, room, act) => {
      // (one that builds itself a slice at a time: the rest of it now, or its shaders are only half of them)
      if (!noMoreShaders()) room.finishJobs?.();
      const job = chain.then(async () => {
        // (the derby's lot goes up in the gaps, while everybody else waits for the GPU: goingUp() says
        // hurry, and comes back once it's up. Half of it's no use to anybody: not warmed, then)
        if (room.goingUp) await Promise.race([room.goingUp(), sleep(Math.min(20000, Math.max(0, left() - 500)))]);
        return !room.goingUp && !noMoreShaders() && compileAll(w, room, noMoreShaders);
      });
      chain = job;
      warming.push([w, room, job, act]);
    };
    // (whatever's still going up goes last: nobody waits behind it)
    for (const up of [false, true]) for (const [w, room] of built) if (!!room.goingUp === up) queue(w, room, false);
    // 5. the events' scenes, if there's time (otherwise the event builds its own, as it always did)
    for (const [id, make] of acts) {
      const w = wingById(id);
      await step(`${id} (event)`, () => {
        const room = park(w, make);
        if (room) queue(w, room, true);
      }, 1500);
    }
    // 6. once its shaders are ready, each one's pictures go over and it's looked round once, unseen
    for (const [w, room, compiling, act] of warming) {
      const still = () => !late && (act || w.room === room);
      await step(`${w.id} (${act ? 'event' : 'room'} warmed)`, async () => {
        if (!(await compiling) || !still()) return;
        await upload(roots(room), 30, breathe, () => !still());
        if (still()) await dryRun(w, room, false, still);
      }, 0);
      // (an event's scene is kept as a spare however far it got: the event warms what's left)
      if (act) {
        if (!w.stock?.(room)) room.retire?.();
      } else if (w.warmFor === room && lookedWhole.has(room)) w.warmReady = true;
    }
    // 7. anything else that's slow the first time (after the shaders: Dragon Rush's icons wait
    //    behind the casino's shaders in the queue), if there's time
    for (const [name, fn] of Object.entries(also)) await step(name, fn, 1000);
    // 8. and a quiet moment, for whatever else was waiting for one
    await step('quiet', quiet);
  })().finally(() => {
    furnish();
    hallDone();
    loosen();
    report.done = true;
    report.ms = Math.round(performance.now() - t0);
  });
  const deadline = sleep(Math.max(0, until - performance.now())).then(() => {
    late = true;
    loosen();
  });
  const cap = sleep(Math.max(0, hard - performance.now()))
    .then(() => Promise.race([furnished, unhurried(WAIT, 250)]))
    // (that ate into the hall's own look round: a last half second for it, or it's a hitch as you walk in)
    .then(() => Promise.race([hallSeen, sleep(500)]));
  return Promise.race([all, Promise.all([deadline, hallSeen]), cap]).then(async () => {
    late = lifted = true;
    for (const [, job] of must) job.then(show); // (they're all shown by now: this is for a GPU that gave up on us)
    // nothing new's asked for now. What the GPU has in hand, it finishes behind the curtain: the
    // first thing to ask it a question after that would've waited for all of it, with you stood there
    await gpuDone(LAST_ORDERS);
    prebuilding = false; // (life() builds what you walk up to again, as it always did)
    loosen();
    report.curtain = Math.round(performance.now());
    // (not straight away: most people walk in the moment they can, and then the GPU's to have nothing in hand)
    sleep(1500).then(restOfHall);
    return report;
  });
}
/** The canvas the casino is drawn on (rooms size their labels to it). */
export const canvas = () => W?.renderer.domElement;

// Where that canvas is on the page, kept: asked for every frame (a speech bubble over somebody's
// head), it would make the browser lay out the whole page right there, mid-frame, if anything on it
// had changed (a new app page on your phone was a 135 ms frame). Measured again only when the
// window changes, or the canvas does.
let rect = null;
let watching = null;
let ro = null;
const stale = () => (rect = null);
/** The casino's canvas's getBoundingClientRect(), without laying the page out every time you ask. */
export function canvasRect(el = canvas()) {
  if (!el) return { left: 0, top: 0, width: innerWidth, height: innerHeight };
  if (watching !== el) {
    if (!ro) {
      addEventListener('resize', stale);
      addEventListener('scroll', stale, { passive: true });
    }
    ro?.disconnect();
    watching = el;
    rect = null;
    // (straight after a layout: measuring then costs nothing)
    ro = new ResizeObserver(() => (rect = el.getBoundingClientRect()));
    ro.observe(el);
  }
  return (rect ??= el.getBoundingClientRect());
}
export const getRenderer = () => W?.renderer;
