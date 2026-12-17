// 🎥 Every room in first person, and you walk around in it.
//
// immerse() takes a room (anything with a three.js camera, scene and renderer) and:
//  · puts you in it on your own two feet: W A S D / arrows walk, Shift runs, drag to look around,
//    Q / E turn. Walls, tables and bulls are in the way. Between games you go where you like;
//  · while a game is on (the room says you can't walk), you glide into the room's own game view
//    (the seat at the table, the end of the pong table) and glide back out when it's over;
//  · there's a glowing door behind where you came in: walk out through it and you're back on the
//    casino floor;
//  · the room's control panels (plain DOM, so every button still works) are pinned into the room
//    as real 3D objects, consoles you walk up to, drawn in perspective with this frame's camera.
//
// The panels never leave their place in the page (the rooms find their buttons by querying
// their own elements); they're just transformed in place, the way CSS3DRenderer would.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { roomColliders } from './world.js';

const LOOK_YAW = 1.15; // how far your head turns (radians) while you're sat at a game
const LOOK_PITCH = 0.55;
const UP = new THREE.Vector3(0, 1, 0);

/**
 * @param room    { camera, scene, renderer, container }, plus afterUpdate / afterRender lists the
 *                room's render loop runs (Stage3D in kitchen3d.js has them; slots3d.js too)
 * @param root    the room's element, to find the panels in
 * @param panels  [{ sel, at: [right, up, forward] from where the room's own camera starts (or
 *                  world: true and a room position), width (room units), px (CSS width),
 *                  tilt (radians, leaning back), turn (radians, facing in from the side), glow }]
 * @param walk    { floor, eye (eye height above the floor), speed, run, back (how far behind the
 *                  game view you come in), bounds: { circle: [x, z, r] } | { rect: [x0, z0, x1, z1] },
 *                  colliders: [{ circle: [x, z, r] } | { rect: [x0, z0, x1, z1] }] }
 * @param canWalk () => false while a game is on: you're sat in the room's game view till it ends
 * @param onExit  you walked out through the door
 * In the casino you can always get up mid-round (world.js standUp): what that costs you is the game's
 * @param quit    () => you got up mid-round: forfeit it, or let it play itself out (fairly)
 * @param quitSay what quit() means, for the "F again to leave" hint ('you stand on your hand')
 * @param state   () => anything that changes while the game's going (the watchdog: if it hasn't
 *                changed in a long while, the game's stuck and F lets you up straight away)
 * And in the casino, set on the room itself (the casino reads them off wing.room):
 *   room.controls = () => [[key, what], …]  what your keys and mouse do right now, for the controls
 *                                           card bottom right (controls.js); may change by phase
 *   room.wantsMouse = () => true            while the grabbed mouse is the game's (pong's throwing
 *                                           hand, the bull's lean), not your head (fpcontrols.js)
 */
export function immerse(room, root, { panels = [], walk = null, canWalk = () => true, onExit = null, quit = null, quitSay = '', state = null } = {}) {
  // built into a wing of the casino (world.js): you're already walking, the hall's way
  if (room.wing) return immerseWorld(room, root, { panels, walk, canWalk, quit, quitSay, state });
  const cam = room.camera;
  room.afterUpdate ??= [];
  room.afterRender ??= [];

  // ---------- you ----------
  const head = { yaw: 0, pitch: 0, ty: 0, tp: 0 }; // looking round while sat at a game
  const me = { pos: new THREE.Vector3(), vel: new THREE.Vector3(), yaw: 0, pitch: 0, bob: 0, ready: false };
  let seat = 0; // 0 on your feet, 1 in the room's game view
  const keys = new Set();
  const stage = room.container;
  const free = () => walk && canWalk();
  let drag = null;
  let dragged = 0;
  const onDown = (e) => {
    const onCanvas = e.target === room.renderer.domElement;
    // right-drag looks round anywhere; a plain drag on the room itself too, while nothing's being played
    if (e.button === 2 || (e.button === 0 && onCanvas && free())) {
      drag = { x: e.clientX, y: e.clientY, id: e.pointerId, moved: 0 };
      if (e.button === 2) e.stopImmediatePropagation(); // not a game input in any room
      try {
        stage.setPointerCapture(e.pointerId);
      } catch {}
    }
  };
  const onMove = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    drag.x = e.clientX;
    drag.y = e.clientY;
    drag.moved += Math.abs(dx) + Math.abs(dy);
    if (free()) {
      me.yaw -= dx * 0.005;
      me.pitch = THREE.MathUtils.clamp(me.pitch - dy * 0.005, -1.2, 1.2);
    } else {
      head.ty = THREE.MathUtils.clamp(head.ty - dx * 0.005, -LOOK_YAW, LOOK_YAW);
      head.tp = THREE.MathUtils.clamp(head.tp - dy * 0.005, -LOOK_PITCH, LOOK_PITCH);
    }
  };
  const onUp = (e) => {
    if (drag && e.pointerId === drag.id) {
      dragged = drag.moved;
      drag = null;
    }
  };
  // a look-around drag isn't a click on whatever was under the mouse when you let go
  const onClick = (e) => {
    if (dragged > 6) e.stopImmediatePropagation();
    dragged = 0;
  };
  const noMenu = (e) => e.preventDefault();
  const onDbl = (e) => {
    if (e.target === room.renderer.domElement) head.ty = head.tp = 0; // look straight ahead again
  };
  const typing = () => /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName);
  const MOVE_KEYS = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyQ', 'KeyE', 'ShiftLeft', 'ShiftRight'];
  const kd = (e) => {
    if (typing() || e.ctrlKey || e.metaKey || e.altKey) return;
    keys.add(e.code);
    if (free() && MOVE_KEYS.includes(e.code) && e.code.startsWith('Arrow')) e.preventDefault(); // don't scroll the page
  };
  const ku = (e) => keys.delete(e.code);
  const blur = () => keys.clear();
  stage.addEventListener('pointerdown', onDown, true);
  stage.addEventListener('pointermove', onMove);
  stage.addEventListener('pointerup', onUp);
  stage.addEventListener('pointercancel', onUp);
  stage.addEventListener('click', onClick, true);
  stage.addEventListener('contextmenu', noMenu);
  stage.addEventListener('dblclick', onDbl);
  addEventListener('keydown', kd);
  addEventListener('keyup', ku);
  addEventListener('blur', blur);

  // ---------- the way out ----------
  let door = null;
  function buildDoor(at, yaw) {
    const eye = walk.eye;
    const W = eye * 0.75;
    const H = eye * 1.3;
    const g = new THREE.Group();
    const dark = new THREE.MeshStandardMaterial({ color: 0x1a0a14, roughness: 0.5, metalness: 0.4 });
    const gold = new THREE.MeshStandardMaterial({ color: 0xd9ab52, metalness: 1, roughness: 0.3 });
    const t = eye * 0.08;
    for (const sx of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(t, H, t), dark);
      post.position.set(sx * (W / 2 + t / 2), H / 2, 0);
      const trim = new THREE.Mesh(new THREE.BoxGeometry(t * 0.3, H, t * 1.1), gold);
      trim.position.set(sx * (W / 2 + t * 0.15), H / 2, 0);
      g.add(post, trim);
    }
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(W + t * 2, t, t), dark);
    lintel.position.y = H + t / 2;
    g.add(lintel);
    // the casino floor, shimmering on the other side
    const cv = document.createElement('canvas');
    cv.width = 128;
    cv.height = 256;
    const portalTex = new THREE.CanvasTexture(cv);
    portalTex.colorSpace = THREE.SRGBColorSpace;
    const portal = new THREE.Mesh(
      new THREE.PlaneGeometry(W, H),
      new THREE.MeshBasicMaterial({ map: portalTex, transparent: true, opacity: 0.85, toneMapped: false, side: THREE.DoubleSide, depthWrite: false })
    );
    portal.position.y = H / 2;
    g.add(portal);
    // the sign over it
    const sc = document.createElement('canvas');
    sc.width = 512;
    sc.height = 128;
    const s = sc.getContext('2d');
    s.fillStyle = '#12070f';
    s.fillRect(0, 0, 512, 128);
    s.strokeStyle = '#ffd36b';
    s.lineWidth = 8;
    s.strokeRect(6, 6, 500, 116);
    s.font = 'bold 54px Cinzel, Georgia, serif';
    s.textAlign = 'center';
    s.textBaseline = 'middle';
    s.shadowColor = '#ff4fa0';
    s.shadowBlur = 18;
    s.fillStyle = '#fff1c2';
    s.fillText('🎰 CASINO FLOOR', 256, 68);
    const signTex = new THREE.CanvasTexture(sc);
    signTex.colorSpace = THREE.SRGBColorSpace;
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(W * 1.25, W * 0.31), new THREE.MeshBasicMaterial({ map: signTex, toneMapped: false, side: THREE.DoubleSide }));
    sign.position.y = H + t + W * 0.2;
    g.add(sign);
    const light = new THREE.PointLight(0xff8ad0, 4, eye * 3, 1.5);
    light.position.set(0, H * 0.6, eye * 0.3);
    g.add(light);
    g.position.set(at.x, walk.floor, at.z);
    g.rotation.y = yaw; // its front (+z) faces into the room
    room.scene.add(g);
    door = { g, cv, tex: portalTex, W, cool: 0, lastZ: null };
  }
  function paintPortal(t) {
    const g = door.cv.getContext('2d');
    const grad = g.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, '#ffd36b');
    grad.addColorStop(0.5, '#ff4fa0');
    grad.addColorStop(1, '#4b1060');
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 256);
    g.globalAlpha = 0.35;
    g.fillStyle = '#fff';
    for (let i = 0; i < 9; i++) {
      const y = ((t * 60 + i * 31) % 290) - 20;
      g.fillRect(0, 256 - y, 128, 3);
    }
    g.globalAlpha = 1;
    door.tex.needsUpdate = true;
  }

  // ---------- walking ----------
  const R = () => walk.eye * 0.13; // how wide you are
  function collide(p) {
    const r = R();
    for (const c of walk.colliders || []) {
      if (c.circle) {
        const [x, z, cr] = c.circle;
        const dx = p.x - x;
        const dz = p.z - z;
        const d = Math.hypot(dx, dz);
        const min = cr + r;
        if (d < min) {
          const k = d > 1e-6 ? min / d : 0;
          p.x = x + (d > 1e-6 ? dx * k : min);
          p.z = z + dz * k;
        }
      } else if (c.rect) {
        const [x0, z0, x1, z1] = c.rect;
        const cx = THREE.MathUtils.clamp(p.x, x0, x1);
        const cz = THREE.MathUtils.clamp(p.z, z0, z1);
        const dx = p.x - cx;
        const dz = p.z - cz;
        const d = Math.hypot(dx, dz);
        if (d < r) {
          if (d > 1e-6) {
            p.x = cx + (dx / d) * r;
            p.z = cz + (dz / d) * r;
          } else {
            // right inside: out through the nearest side
            const out = [p.x - x0, x1 - p.x, p.z - z0, z1 - p.z];
            const i = out.indexOf(Math.min(...out));
            if (i === 0) p.x = x0 - r;
            else if (i === 1) p.x = x1 + r;
            else if (i === 2) p.z = z0 - r;
            else p.z = z1 + r;
          }
        }
      }
    }
    const b = walk.bounds;
    if (b?.circle) {
      const [x, z, br] = b.circle;
      const dx = p.x - x;
      const dz = p.z - z;
      const d = Math.hypot(dx, dz);
      if (d > br - r) {
        p.x = x + (dx / d) * (br - r);
        p.z = z + (dz / d) * (br - r);
      }
    } else if (b?.rect) {
      const [x0, z0, x1, z1] = b.rect;
      p.x = THREE.MathUtils.clamp(p.x, x0 + r, x1 - r);
      p.z = THREE.MathUtils.clamp(p.z, z0 + r, z1 - r);
    }
  }

  // where the room put the camera this frame (its game view), before you moved it: the panels are laid out from that
  const base = new THREE.Matrix4();
  const roomPos = new THREE.Vector3();
  const roomQuat = new THREE.Quaternion();
  const myQuat = new THREE.Quaternion();
  const eul = new THREE.Euler(0, 0, 0, 'YXZ');
  const fwd = new THREE.Vector3();
  const local = new THREE.Vector3();
  let wasFree = false;

  function setup() {
    // you come in a few steps behind the game view, facing the way it looks, with the door at your back
    cam.getWorldDirection(fwd);
    const flat = new THREE.Vector3(fwd.x, 0, fwd.z);
    if (flat.lengthSq() < 1e-6) flat.set(0, 0, -1);
    flat.normalize();
    me.yaw = Math.atan2(-flat.x, -flat.z);
    me.pitch = THREE.MathUtils.clamp(Math.asin(fwd.y) * 0.6, -0.6, 0.6);
    me.pos.set(roomPos.x, walk.floor + walk.eye, roomPos.z).addScaledVector(flat, -(walk.back ?? walk.eye * 0.6));
    collide(me.pos);
    const doorAt = me.pos.clone().addScaledVector(flat, -walk.eye * 0.55);
    buildDoor(doorAt, me.yaw + Math.PI); // its front (+z) faces into the room, at you
    me.ready = true;
  }

  room.afterUpdate.push((dt, t) => {
    cam.updateMatrixWorld();
    base.copy(cam.matrixWorld);
    roomPos.copy(cam.position);
    roomQuat.copy(cam.quaternion);

    const turn = (keys.has('KeyQ') ? 1 : 0) - (keys.has('KeyE') ? 1 : 0);
    if (!walk) {
      seatLook(dt, turn);
      return;
    }
    if (!me.ready) setup();
    const on = canWalk();
    if (on !== wasFree) {
      wasFree = on;
      head.ty = head.tp = 0;
    }
    // glide between your feet and the game view
    const target = on ? 0 : 1;
    seat += (target - seat) * (1 - Math.exp(-dt * (on ? 3 : 4.5)));
    if (Math.abs(target - seat) < 0.002) seat = target;

    if (on) {
      const run = keys.has('ShiftLeft') || keys.has('ShiftRight');
      const f = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
      const s = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0);
      const spin = turn + (keys.has('ArrowLeft') ? 1 : 0) - (keys.has('ArrowRight') ? 1 : 0);
      me.yaw += spin * 2.2 * dt;
      const sp = run ? walk.run : walk.speed;
      const want = new THREE.Vector3(-Math.sin(me.yaw) * f + Math.cos(me.yaw) * s, 0, -Math.cos(me.yaw) * f - Math.sin(me.yaw) * s);
      if (want.lengthSq() > 1) want.normalize();
      want.multiplyScalar(sp);
      me.vel.lerp(want, 1 - Math.exp(-dt * 10));
      me.pos.addScaledVector(me.vel, dt);
      collide(me.pos);
      const moving = me.vel.length() / walk.speed;
      me.bob += dt * (run ? 11 : 8) * Math.min(1, moving);
      me.pos.y = walk.floor + walk.eye + Math.sin(me.bob) * walk.eye * 0.012 * Math.min(1, moving);
    } else me.vel.set(0, 0, 0);

    eul.set(me.pitch, me.yaw, 0);
    myQuat.setFromEuler(eul);
    cam.position.copy(me.pos).lerp(roomPos, seat);
    cam.quaternion.copy(myQuat).slerp(roomQuat, seat);
    if (seat > 0.5) seatLook(dt, turn);

    // the way out
    if (door) {
      paintPortal(t);
      door.cool = Math.max(0, door.cool - dt);
      local.copy(me.pos).sub(door.g.position).applyAxisAngle(UP, -door.g.rotation.y);
      const inDoorway = local.z < walk.eye * 0.15 && local.z > -walk.eye * 0.6 && Math.abs(local.x) < door.W * 0.6;
      if (on && !door.cool && inDoorway) {
        door.cool = 1.5;
        onExit?.();
        // still here (the room said not yet): step back in
        me.pos.addScaledVector(new THREE.Vector3(-Math.sin(me.yaw), 0, -Math.cos(me.yaw)), -walk.eye * 0.3);
      }
    }
  });

  // looking round from your seat (the room's game view)
  function seatLook(dt, turn) {
    head.ty = THREE.MathUtils.clamp(head.ty + turn * 1.6 * dt, -LOOK_YAW, LOOK_YAW);
    const k = 1 - Math.exp(-dt * 12);
    head.yaw += (head.ty - head.yaw) * k;
    head.pitch += (head.tp - head.pitch) * k;
    if (Math.abs(head.yaw) + Math.abs(head.pitch) < 1e-4) return;
    // turn about the world's up (no tilted horizon), then nod
    cam.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(UP, head.yaw));
    cam.rotateX(head.pitch);
  }

  // the hint: how to get about, shown for a while each time you come in
  let hint = null;
  if (walk) {
    hint = document.createElement('div');
    hint.className = 'r3-hint';
    hint.innerHTML = '<b>🚶 W A S D walk · Shift run · drag to look</b><span>Walk up to the game to play · out through the 🎰 door behind you to the casino floor</span>';
    root.appendChild(hint);
    setTimeout(() => hint?.classList.add('gone'), 9000);
  }

  const P = pinPanels(room, root, panels, base, walk);



  return {
    head,
    me,
    pins: P.pins,
    /** come in through the door again (a room that stays built between visits) */
    reset() {
      me.ready = false;
      seat = 0;
      head.ty = head.tp = head.yaw = head.pitch = 0;
      keys.clear();
      if (door) {
        room.scene.remove(door.g);
        door = null;
      }
      if (hint) {
        hint.classList.remove('gone');
        setTimeout(() => hint?.classList.add('gone'), 9000);
      }
    },
    /** look straight ahead again */
    recenter() {
      head.ty = head.tp = 0;
    },
    /** lay the panels out again from where the room's camera is now (the room moved its game view) */
    reanchor: () => P.reanchor(),
    dispose() {
      stage.removeEventListener('pointerdown', onDown, true);
      stage.removeEventListener('pointermove', onMove);
      stage.removeEventListener('pointerup', onUp);
      stage.removeEventListener('pointercancel', onUp);
      stage.removeEventListener('click', onClick, true);
      stage.removeEventListener('contextmenu', noMenu);
      stage.removeEventListener('dblclick', onDbl);
      removeEventListener('keydown', kd);
      removeEventListener('keyup', ku);
      removeEventListener('blur', blur);
      hint?.remove();
      hint = null;
    },
  };
}

// ---------- a room's control panels, as 3D objects (plain DOM, transformed in place) ----------
function pinPanels(room, root, panels, base, walk = null) {
  const cam = room.camera;
  // ---------- the panels, as 3D objects ----------
  const pins = [];
  for (const p of panels) {
    const el = root.querySelector(p.sel);
    if (!el) continue;
    const px = p.px || 760;
    el.classList.add('in-3d');
    Object.assign(el.style, {
      position: 'absolute',
      left: '0px',
      top: '0px',
      right: 'auto',
      bottom: 'auto',
      margin: '0',
      gridArea: 'auto', // a grid item's own area would otherwise be what it's positioned in
      width: px + 'px',
      maxWidth: 'none',
      translate: 'none',
      rotate: 'none',
      scale: 'none',
      transition: 'none',
      animation: 'none',
      transformOrigin: '50% 50%',
      willChange: 'transform',
      zIndex: p.z ?? 4,
    });
    pins.push({ ...p, el, px, pos: null, quat: null, body: null });
  }

  const tmpM = new THREE.Matrix4();
  const mv = new THREE.Matrix4();
  const v = new THREE.Vector3();
  const css = (a) => a.map((x) => (Math.abs(x) < 1e-10 ? 0 : +x.toFixed(10))).join(',');

  // where the panels go: fixed in the room, laid out from where your eyes start.
  // In the casino a game's view is often well above a person (blackjack looks down on its table
  // from on high): standing, a console comes down to your eyes, and goes up with you as you sit
  function anchor(pin) {
    const [x, y, z] = pin.at;
    // `at` is from your eyes (right, up, forward), or a spot in the room itself with world: true
    pin.seatPos = pin.world ? new THREE.Vector3(x, y, z) : new THREE.Vector3(x, y, -z).applyMatrix4(base);
    const eye = new THREE.Vector3().setFromMatrixPosition(base);
    pin.standPos = pin.seatPos.clone();
    if (room.wing && walk && !pin.world && pin.stand !== false) pin.standPos.y -= Math.max(0, eye.y - (walk.floor + walk.eye));
    pin.pos = pin.seatPos.clone();
    // face where you sit (upright, whatever the room's camera is doing), then lean back a little
    const d = new THREE.Vector3().subVectors(eye, pin.pos);
    const yaw = Math.atan2(d.x, d.z) + (pin.turn || 0); // turning +z by yaw about Y points it at you
    pin.quat = new THREE.Quaternion()
      .setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw)
      .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -(pin.tilt ?? 0.35)));
  }

  // how far down from `p` to the first solid thing in the room (null: nothing there)
  const down = new THREE.Raycaster();
  down.camera = cam; // (sprites want one)
  function groundBelow(p) {
    down.set(p, new THREE.Vector3(0, -1, 0));
    const hit = down.intersectObject(room.scene, true).find((h) => {
      if (!h.object.isMesh || h.object.isInstancedMesh) return false;
      for (let o = h.object; o; o = o.parent) if (!o.visible || o.userData.console) return false;
      return true;
    });
    return hit ? hit.distance : null;
  }
  // how far into sitting down you are (1 outside the casino: there, you're always sat)
  const sat = () => {
    const k = room.wing ? THREE.MathUtils.clamp(room.wing.seat ?? 0, 0, 1) : 1;
    return k * k * (3 - 2 * k);
  };
  const v2 = new THREE.Vector3();
  // the console (and its stand) where the panel is now
  function placeBody(pin) {
    const g = pin.body;
    g.position.copy(pin.pos);
    g.updateMatrixWorld(true);
    if (!pin.leg) return;
    const top = g.localToWorld(v2.copy(pin.legAt));
    const len = Math.max(0.02, top.y - pin.groundY);
    pin.leg.position.set(top.x, top.y - len / 2, top.z);
    pin.leg.scale.y = len;
  }

  // the console's body: a dark slab with a glowing rim, sized to the panel
  function body(pin, w, h) {
    const g = new THREE.Group();
    const u = pin.width / 2.2; // rooms come in different scales: the console's trim follows its size
    const pad = 0.06 * u;
    const slab = new THREE.Mesh(
      new RoundedBoxGeometry(w + pad * 2, h + pad * 2, 0.08 * u, 4, 0.04 * u),
      new THREE.MeshStandardMaterial({ color: 0x120a10, roughness: 0.35, metalness: 0.6 })
    );
    slab.position.z = -0.05 * u;
    const rim = new THREE.Mesh(
      new RoundedBoxGeometry(w + pad * 2 + 0.03 * u, h + pad * 2 + 0.03 * u, 0.04 * u, 4, 0.03 * u),
      new THREE.MeshBasicMaterial({ color: pin.glow || 0xe0b45c, toneMapped: false })
    );
    rim.position.z = -0.075 * u;
    g.add(rim, slab);
    g.userData.console = true;
    g.quaternion.copy(pin.quat);
    pin.body = g;
    pin.leg = null;
    // a stand straight down to wherever "down" is (a table, the floor), measured from where it
    // sits highest: it stretches as the console rises with you
    if (pin.stand !== false) {
      pin.legAt = new THREE.Vector3(0, -h / 2, -0.08 * u);
      g.position.copy(pin.seatPos);
      g.updateMatrixWorld(true);
      const top = g.localToWorld(pin.legAt.clone());
      pin.groundY = top.y - (groundBelow(top) ?? 1.2 * u);
      pin.leg = new THREE.Mesh(
        new THREE.CylinderGeometry(0.025 * u, 0.04 * u, 1, 12),
        new THREE.MeshStandardMaterial({ color: 0xd9ab52, metalness: 1, roughness: 0.3 })
      );
      pin.leg.userData.console = true;
      room.scene.add(pin.leg);
    }
    room.scene.add(g);
    placeBody(pin);
  }

  room.afterRender.push(() => {
    const canvas = room.renderer.domElement;
    const H = canvas.clientHeight;
    const W = canvas.clientWidth;
    if (!W || !H) return;
    const cr = canvas.getBoundingClientRect();
    const P = cam.projectionMatrix.elements;
    const f = P[5] * (H / 2);
    // where the view's centre lands on the canvas (a room may shift it with setViewOffset)
    const ox = (W / 2) * (1 - P[8]);
    const oy = (H / 2) * (1 + P[9]);
    const c = cam.matrixWorldInverse.elements;
    const camCss = `translateZ(${f}px) matrix3d(${css([c[0], -c[1], c[2], c[3], c[4], -c[5], c[6], c[7], c[8], -c[9], c[10], c[11], c[12], -c[13], c[14], c[15]])})`;
    // reads first, then writes, so the page lays out once
    const sizes = pins.map((pin) => {
      const parent = pin.el.offsetParent || document.body;
      return { w: pin.el.offsetWidth, h: pin.el.offsetHeight, pr: parent.getBoundingClientRect() };
    });
    pins.forEach((pin, i) => {
      const { w, h, pr } = sizes[i];
      if (!w || !h) return;
      if (!pin.pos) anchor(pin);
      pin.pos.lerpVectors(pin.standPos, pin.seatPos, sat());
      const s = pin.width / pin.px; // metres per CSS pixel
      // the console's body follows the panel's size (it grows and shrinks with the game)
      if (pin.body && (Math.abs(w - pin.bw) > pin.bw * 0.06 || Math.abs(h - pin.bh) > pin.bh * 0.06)) {
        for (const o of [pin.body, pin.leg]) {
          if (!o) continue;
          room.scene.remove(o);
          o.traverse((m) => m.geometry?.dispose());
        }
        pin.body = pin.leg = null;
      }
      if (!pin.body) {
        body(pin, w * s, h * s);
        pin.bw = w;
        pin.bh = h;
      } else placeBody(pin);
      tmpM.compose(pin.pos, pin.quat, v.set(s, s, s));
      // hide it when it's behind you
      mv.multiplyMatrices(cam.matrixWorldInverse, tmpM);
      const behind = mv.elements[14] > -0.15;
      // (a console built into the table is only yours once you're sat at it)
      const away = !!(pin.seated && room.wing && sat() < 0.6);
      if (pin.body) pin.body.visible = !away;
      if (pin.leg) pin.leg.visible = !away;
      pin.el.style.visibility = behind || away ? 'hidden' : '';
      if (behind || away) return;
      const o = tmpM.elements;
      const objCss = `matrix3d(${css([o[0], o[1], o[2], o[3], -o[4], -o[5], -o[6], -o[7], o[8], o[9], o[10], o[11], o[12], o[13], o[14], o[15]])})`;
      // put its centre on the canvas centre: that's where the perspective vanishes
      pin.el.style.left = cr.left + ox - pr.left - w / 2 + 'px';
      pin.el.style.top = cr.top + oy - pr.top - h / 2 + 'px';
      pin.el.style.transform = `perspective(${f}px) ${camCss} ${objCss}`;
    });
  });
  return {
    pins,
    reanchor() {
      for (const pin of pins) {
        pin.pos = null;
        if (pin.body) {
          room.scene.remove(pin.body);
          pin.body = null;
        }
      }
    },
  };
}

// ---------- a room that's a wing of the casino (world.js) ----------
// You walk in from the hall with the hall's controls, so there's no walker or door here: the
// room tells the casino what's in your way and when a game has you sat down, and its consoles
// are pinned into it the same as ever.
function immerseWorld(room, root, { panels, walk, canWalk, quit, quitSay, state }) {
  const wing = room.wing;
  wing.canWalk = canWalk;
  wing.quit = quit;
  wing.quitSay = quitSay;
  wing.state = state;
  wing.letGo = false;
  wing.root = root;
  root.classList.add('world-room');
  root.classList.toggle('world-away', !wing.inside);
  wing.colliders = roomColliders(wing, walk?.colliders || []);
  // a stool to sit on (walk.seat: the top of it, room units): its game view is you, sat there
  // walk.seat: [x, y, z] (a stool: you sit), or { at: [x, y, z], stand: true, label, busy } (a spot you
  // stand at: the end of the pong table, the bull's mounting block). label: what the crosshair says;
  // busy: the toast when you can't step away yet
  const ss = walk?.seat;
  wing.seatSpot = ss ? new THREE.Vector3(...(Array.isArray(ss) ? ss : ss.at)) : null;
  wing.seatStand = !!ss?.stand;
  wing.seatLabel = ss?.label || null;
  wing.seatBusy = ss?.busy || null;
  room.afterUpdate ??= [];
  room.afterRender ??= [];
  // the room's game view this frame (its camera, before the casino puts your eyes in it)
  const base = new THREE.Matrix4();
  room.afterUpdate.push(() => {
    room.camera.updateMatrixWorld();
    base.copy(room.camera.matrixWorld);
  });
  const P = pinPanels(room, root, panels, base, walk);
  return {
    head: { yaw: 0, pitch: 0 },
    me: null,
    pins: P.pins,
    reset() {},
    recenter() {},
    reanchor: () => P.reanchor(),
    dispose() {
      root.classList.remove('world-room', 'world-away');
    },
  };
}
