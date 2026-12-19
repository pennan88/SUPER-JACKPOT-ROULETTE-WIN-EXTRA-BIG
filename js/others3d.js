// 👯 YOUR FRIENDS, in the casino: everybody else in your room (online.js) walking about in 3D, in
// whatever they're wearing, with their name over their head in their colour. Where they are comes
// in twice a second (pos: their eyes, the way they face, whether they're sat down or stood at a
// game); in between they're walked smoothly from one to the next.
//
// They're drawn in the hall's scene, wherever they are: in a room they're behind its walls like
// anything else (world.js draws every scene into one depth buffer), seen through the archway from
// the hall and right there next to you when you're in the room too. Not in an event's own scene
// (the TV studio, the heist: a "solo" frame, world.js), which is only ever yours: a friend at the
// same show is in their own show, and you see them again once you're both back out.
//
// Sat at a game: every browser plays its own game, so a friend's stool is the same stool as yours.
// A room that has more stools than yours lends them one (room.guestSeat(id) → { at, face, behind,
// free } in the room's units, or null; room.guestGone(id): they got up. blackjack.js does: its table
// is the room's, dealt by the room server, so there it's the stool they're really on), and
// anywhere else, if you're both on the one spot, they're drawn a step to the side: never inside you.
//
// 👯 One seat, one person: a room with the one seat (Dragon Rush's stool, the end of the pong table,
// the bull) is a friend's while they're on it, so yours says so (wing.takenBy: their name; world.js
// sitDown and the games won't let you on). Both on it at once (F in the same breath): it's whoever
// walked into the 👯 room first (the lower id), the same answer in every browser.

import * as THREE from 'three';
import { disposeAvatar, buildHandPhone, DEFAULT_LOOK } from './avatar.js';
import { EYE_H, FLOOR, allWings, frameHooks, toWorld, wingAt, world } from './world.js';
import { figure, pose, knockOver, AV_EYE, AV_SOLE, AV_K } from './you3d.js';
import { buildRevolver } from './brawl.js';
import { DEAD_MS } from './brawl-math.js';

const JAB = 0.32; // s: a punch out and back
const SAT = 1; // pos[4]: on a game's stool
const AT_SPOT = 2; // pos[4]: stood at a game's spot (the end of the pong table)

/** Where you are, for everybody else's screen (online.js sends it): { pos, look }. */
export function whereAmI(look) {
  const W = world();
  if (!W?.camera) return {};
  const cam = W.camera;
  // the game that has you, if one does
  let w = null;
  for (const x of allWings()) if (x.seat > 0.02 && (!w || x.seat > w.seat)) w = x;
  const d = cam.getWorldDirection(new THREE.Vector3());
  let p = cam.position;
  let yaw = Math.atan2(-d.x, -d.z);
  let how = 0;
  if (w && !w.seatSpot) {
    // a game's view that isn't your eyes on a stool (the bull's back, the TV studio's cameras):
    // you're where you were stood when it took you
    p = W.fp.pos;
    yaw = W.fp.yaw;
    // (but you're at its game all the same: on the bull, nobody else climbs on. Not an event, though)
    if (w.seat > 0.5 && !w.forceSeat?.()) how = AT_SPOT;
  } else if (w && w.seat > 0.5) how = w.seatStand ? AT_SPOT : SAT;
  const r1 = (n) => Math.round(n * 10) / 10;
  return { pos: [r1(p.x), r1(p.y), r1(p.z), Math.round(Math.atan2(Math.sin(yaw), Math.cos(yaw)) * 100) / 100, how], look };
}

function nameTag(name, color) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const g = c.getContext('2d');
  g.font = '800 64px Inter, system-ui, sans-serif';
  const w = Math.min(500, g.measureText(name).width + 70);
  // solid: the tag writes depth (see below), so whatever's behind it must already be there, and a
  // room drawn after the hall isn't
  g.fillStyle = 'rgb(12, 6, 14)';
  g.beginPath();
  g.roundRect((512 - w) / 2, 14, w, 100, 50);
  g.fill();
  g.lineWidth = 8;
  g.strokeStyle = color;
  g.stroke();
  g.fillStyle = '#fff';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(name, 256, 66, 460);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  // it writes depth (the corners cut out with alphaTest): the room you're in is drawn after the
  // hall, and without that its walls would paint over the name of a friend stood in front of them
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, alphaTest: 0.5, transparent: false }));
  s.scale.set(7, 1.75, 1);
  return s;
}

/** others(): online.js's other players. colorOf(id): their colour. myId(): which player is you. */
export function startOthers({ others, colorOf, myId = () => 0 }) {
  const W = world();
  const people = new Map(); // id → { a, tag, lookKey, lookRef, name, at, rot, phase, sit, guest }
  const fwd = new THREE.Vector3();
  const target = new THREE.Vector3();
  const before = new THREE.Vector3();
  const local = new THREE.Vector3();
  const eye = new THREE.Vector3();

  // a friend's stool at a table that lent them one: they've got up (or gone)
  function unseat(p, id) {
    p.guest?.guestGone?.(id);
    p.guest = null;
  }

  function drop(id) {
    const p = people.get(id);
    if (!p) return;
    unseat(p, id);
    W.scene.remove(p.a.root, p.tag);
    disposeAvatar(p.a);
    p.tag.material.map.dispose();
    p.tag.material.dispose();
    people.delete(id);
  }

  frameHooks.push((dt) => {
    const seen = new Set();
    const t = performance.now() / 1000;
    const cam = W.camera.position;
    // am I sat (or stood) at a game myself? (then nobody else gets drawn on my spot)
    const myGame = allWings().find((x) => x.seatSpot && x.seat > 0.5);
    const taken = new Map(); // wing → the friend on its one seat
    const me = myId();
    for (const o of others()) {
      if (!Array.isArray(o.pos)) continue;
      seen.add(o.id);
      const [x, y, z, yaw, how] = o.pos;
      let p = people.get(o.id);
      // new here, changed clothes, or a new name: (re)build them
      if (p && p.lookRef !== o.look) {
        p.lookRef = o.look;
        if (p.lookKey !== JSON.stringify(o.look || {})) drop(o.id), (p = null);
      }
      if (p && p.name !== o.name) drop(o.id), (p = null);
      if (!p) {
        const a = figure(o.look || undefined);
        const tag = nameTag(o.name || 'Somebody', colorOf(o.id));
        W.scene.add(a.root, tag);
        p = { a, tag, lookKey: JSON.stringify(o.look || {}), lookRef: o.look, name: o.name, at: null, rot: yaw + Math.PI, phase: 0, sit: 0, guest: null, fall: 0, knock: null, gun: null, swing: o.swing, jab: 9, phone: null, ph: 0, tapAt: Math.random() * 6 };
        people.set(o.id, p);
      }

      // where their body goes (root: the hips), which way it faces, and whether it's sat
      eye.set(x, y, z);
      const at = how ? wingAt(eye) : null; // the room whose game they're at
      // its one seat is theirs (a table that lends stools has room for you too). Unless you're on it
      // too and got to the 👯 room first
      const mineToo = at && (at.sitting || at.seat > 0.5);
      if (at?.room && !at.room.guestSeat && (!mineToo || o.id < me) && !taken.has(at)) taken.set(at, o.name || 'Somebody');
      at?.room?.watch?.(o.game, o.name || 'A friend', o.look); // 🎲 their reels on the machine (slots.js), them on the bull (rodeo3d.js)
      const wing = how === SAT ? at : null;
      const lent = wing?.room?.guestSeat?.(o.id, o.game, o.name || 'A friend') ?? null; // (their stool: o.game.seat)
      if (p.guest && p.guest !== (lent ? wing.room : null)) unseat(p, o.id);
      let rot;
      let sit = 0;
      if (lent) {
        // a stool of their own at this table (or behind it, till whoever's on it gets up)
        p.guest = wing.room;
        toWorld(wing, local.copy(lent.free ? lent.at : lent.behind), target);
        if (!lent.free) target.y = FLOOR + AV_SOLE * AV_K;
        rot = lent.face + 2 * Math.atan2(wing.q.y, wing.q.w);
        sit = lent.free ? 1 : 0;
      } else {
        // the eyes are over the front of the chest, not the middle of it
        fwd.set(-Math.sin(yaw), 0, -Math.cos(yaw));
        target.set(x - fwd.x * 0.3 * AV_K, how === SAT ? y - AV_EYE * AV_K : FLOOR + AV_SOLE * AV_K, z - fwd.z * 0.3 * AV_K);
        rot = yaw + Math.PI;
        sit = how === SAT ? 1 : 0;
        // the same stool (or spot) as me: a step to their right instead of inside me
        if (how && myGame && Math.hypot(target.x - cam.x, target.z - cam.z) < EYE_H * 0.45) {
          target.x += Math.cos(yaw) * EYE_H * 0.5;
          target.z -= Math.sin(yaw) * EYE_H * 0.5;
        }
      }

      // walk them towards it (a 500 ms update, so: smoothly)
      if (!p.at) p.at = target.clone();
      before.copy(p.at);
      if (p.at.distanceTo(target) > 120) p.at.copy(target); // a long way off (a taxi, a teleport): just be there
      else p.at.lerp(target, 1 - Math.exp(-dt * 5));
      let dr = rot - p.rot;
      dr = Math.atan2(Math.sin(dr), Math.cos(dr));
      p.rot += dr * (1 - Math.exp(-dt * 8));
      const speed = dt > 0 ? before.sub(p.at).setY(0).length() / dt : 0;
      p.sit += (sit - p.sit) * Math.min(1, dt * 5);
      const walk = p.sit > 0.5 ? 0 : Math.min(1, speed / 22);
      if (walk > 0.05) p.phase += dt * (3 + speed * 0.16);
      const r = p.a.root;
      r.visible = !(o.game?.g === 'rodeo' && at?.room?.ghost); // (on the bull, that's them: rodeo3d.js watch)
      r.position.copy(p.at);
      r.rotation.y = p.rot;
      pose(p.a, t + o.id, { walk, phase: p.phase, sit: p.sit });
      // 🔫 the golden gun in their hand, pointed (brawl.js)
      if (o.gun && !p.gun) {
        p.gun = buildRevolver();
        p.gun.position.set(0, -1.02, 0.08);
        p.gun.rotation.x = -Math.PI / 2;
        p.gun.scale.setScalar(0.75);
        p.a.armR.g.add(p.gun);
      }
      if (p.gun) p.gun.visible = !!o.gun;
      if (o.gun && p.sit < 0.5) p.a.armR.g.rotation.x = -1.45;
      // 📱 on their phone: up it comes in the left hand, head down, the right finger going tap tap tap
      // (wherever they are: walking, sat at a game, waiting on the bull. Not flat on the carpet)
      p.ph += ((o.phone && p.fall < 0.5 ? 1 : 0) - p.ph) * Math.min(1, dt * 6);
      if (p.ph > 0.01 && !p.phone) {
        p.phone = buildHandPhone({ ...DEFAULT_LOOK, ...(o.look || {}) }, p.a.armL.g);
        p.phone.rotation.set(0.95, Math.PI, 0); // screen towards their face, tipped up to their eyes
      }
      if (p.phone) p.phone.visible = p.ph > 0.35;
      if (p.ph > 0.01) {
        const k = p.ph;
        const L = p.a.armL.g.rotation;
        L.x = THREE.MathUtils.lerp(L.x, -1.2, k);
        L.z = THREE.MathUtils.lerp(L.z, 0.55, k);
        if (!o.gun) {
          const R = p.a.armR.g.rotation;
          const tap = Math.max(0, Math.sin((t + p.tapAt) * 13)) * 0.12; // (a thumb that never rests)
          R.x = THREE.MathUtils.lerp(R.x, -1.05 - tap, k);
          R.z = THREE.MathUtils.lerp(R.z, -0.5, k);
        }
      }
      p.a.head.rotation.x = 0.45 * p.ph; // eyes down
      // 👊 they swung (or fired): a jab straight out and back, or the gun kicking up
      if (o.swing !== p.swing) (p.swing = o.swing), (p.jab = 0);
      if ((p.jab += dt) < JAB) {
        const k = Math.sin((p.jab / JAB) * Math.PI);
        if (o.gun) p.a.armR.g.rotation.x = -1.45 - k * 0.6;
        else p.a.armR.g.rotation.x = -1.55 * k;
      }
      // 💥 knocked about: a punch rocks them, a bullet (or their own word that they're down) lays them flat
      const kn = p.knock;
      if (kn && (kn.t += dt) > 6) p.knock = null;
      const flat = !!o.down || (kn?.kind === 'shot' && kn.t < DEAD_MS / 1000);
      p.fall += ((flat ? 1 : 0) - p.fall) * Math.min(1, dt * (flat ? 7 : 3));
      knockOver(r, p.fall, kn?.kind === 'punch' ? Math.sin(kn.t * 30) * Math.max(0, 0.5 - kn.t) : 0, AV_K);

      // their name over their head (clear of the tallest hat): the same size across the hall, a bit
      // smaller across a card table
      const k = THREE.MathUtils.clamp(cam.distanceTo(r.position) / 40, 0.6, 1);
      p.tag.scale.set(7 * k, 1.75 * k, 1);
      p.tag.position.set(r.position.x, r.position.y + (AV_EYE + 1.3) * AV_K + 1.75 * k * 0.5, r.position.z);
    }
    for (const id of [...people.keys()]) if (!seen.has(id)) drop(id);
    for (const w of allWings()) w.takenBy = taken.get(w) ?? null;
  });

  return {
    count: () => people.size,
    /** 💥 brawl.js: everybody here you could hit (not the ones already on the carpet) */
    targets: () => [...people].filter(([, p]) => p.fall < 0.5).map(([id, p]) => ({ id, name: p.name || 'Somebody', root: p.a.root, k: AV_K })),
    /** …and one of them got hit: show it now, before their own browser says they're down */
    knock(id, kind) {
      const p = people.get(id);
      if (p) p.knock = { kind, t: 0 };
    },
    /** …and one of them threw it: swing now (their own word that they did comes half a second later) */
    swung(id) {
      const p = people.get(id);
      if (p && p.jab > JAB) p.jab = 0;
    },
  };
}
