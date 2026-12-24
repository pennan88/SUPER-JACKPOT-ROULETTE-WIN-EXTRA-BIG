// 🚶 First person: you, on the casino floor. Click to grab the mouse, look around with it,
// walk with WASD (Shift to hurry), and whatever is under the crosshair is what you click.
// On a touch screen: drag to look, the stick bottom-left to walk, tap what you want.
//
// While the mouse is grabbed the browser freezes its coordinates, so clicks on the canvas
// are re-sent from the middle of the screen: everything that raycasts its own clicks (Dave,
// for one) then hits whatever the crosshair is on, without knowing anything about this file.

import * as THREE from 'three';
import { canvasRect } from './world.js';
import { aimAt, aimTag, tentCard } from './paper3d.js';
import { BODY, pushOut } from './floorplan.js';

const EYE = 6.8;          // eye height (the felt is at -0.42, the carpet at -8)
const RADIUS = BODY;      // how wide you are
// (the hall is ~9 units a metre: a brisk stroll and a proper jog, not a museum shuffle)
const WALK = 24;
const RUN = 42;
const LOOK = 0.0022;
const CELL = 24; // (near(): the floor in squares this big)
const NOTHING = [];
const STRIDE = 0.9;       // the furthest you go between two looks at what's in the way (a wall's 2 thick)
const STUCK = 2.5;        // seconds of getting no closer to the next point of a walk before it's given up on

// what the crosshair can click: a console pinned into a room (.in-3d), or a button in a room's own layer
const consoleAt = (el) => !!el.closest?.('.in-3d') || !!(el.closest?.('.world-room') && el.closest('button, a, input, select, label'));

export class FirstPerson {
  /**
   * @param colliders [{ circle: [x, z, r] } | { rect: [cx, cz, halfW, halfD, cornerR] }]
   * @param bounds    how far from the table you can wander
   */
  constructor(camera, dom, { start, yaw = 0, pitch = 0, colliders = [], bounds = 80 }) {
    this.camera = camera;
    this.dom = dom;
    this.colliders = colliders;
    this.bounds = bounds;
    this.home = { pos: start.clone(), yaw, pitch };
    this.pos = start.clone();
    this.vel = new THREE.Vector3();
    this.yaw = yaw;
    this.pitch = pitch;
    this.keys = new Set();
    this.stick = new THREE.Vector2();
    this.bob = 0;
    this.locked = false;
    this.blocked = () => false; // set by main.js: something else has the screen
    this.onPick = () => {};     // (ray, button, finger) a click on the world, as the button comes up (finger: a tap)
    this.onPress = () => false; // (ray, button) …and as it goes down, crosshair or right button only: true, and it's dealt with
    this.onLetGo = () => {};    // the right button's up again, after an onPress that wanted it (or we lost it: Esc, alt-tab)
    this.held = false;          // …and it's down
    this.rightDown = false;     // (the button itself, whatever it was pressed on)
    this.slow = 1;              // how much of your usual pace you've got (your arms up: brawl.js)
    this.woozy = null;          // 🥴 what a few drinks do to your feet and your neck (drunk3d.js)
    this.onAim = () => {};      // (ray | null) every frame: what you're looking at
    this.ray = new THREE.Raycaster();
    this.ray.far = 60;
    this.mouse = null;          // where the free mouse is (when not grabbed)
    camera.rotation.order = 'YXZ';

    this.buildHud();
    this.bindKeys();
    this.bindPointer();
    this.setHint();
    this.place();
  }

  // ---------- HUD: crosshair, a label for what you aim at, the click-to-play hint, the stick ----------
  buildHud() {
    const host = this.dom.parentElement;
    const el = (cls, html = '') => {
      const e = document.createElement('div');
      e.className = cls;
      e.innerHTML = html;
      host.appendChild(e);
      return e;
    };
    // (the crosshair, the tag on what you're looking at and the click-to-play card are things in front of
    // your eyes: paper3d.js. All there is on the page is the stick, for your thumb)
    this.touch = matchMedia('(pointer: coarse)').matches;
    if (this.touch) {
      this.stickEl = el('fp-stick', '<i></i>');
      const knob = this.stickEl.firstChild;
      let id = null;
      let c = null;
      const move = (e) => {
        const dx = e.clientX - c.x;
        const dy = e.clientY - c.y;
        const l = Math.min(1, Math.hypot(dx, dy) / 46);
        const a = Math.atan2(dy, dx);
        this.stick.set(Math.cos(a) * l, Math.sin(a) * l);
        knob.style.transform = `translate(${Math.cos(a) * l * 46}px, ${Math.sin(a) * l * 46}px)`;
      };
      this.stickEl.addEventListener('pointerdown', (e) => {
        id = e.pointerId;
        const r = this.stickEl.getBoundingClientRect();
        c = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
        this.stickEl.setPointerCapture(id);
        move(e);
        this.gotIt();
      });
      this.stickEl.addEventListener('pointermove', (e) => e.pointerId === id && move(e));
      const end = (e) => {
        if (e.pointerId !== id) return;
        id = null;
        this.stick.set(0, 0);
        knob.style.transform = '';
      };
      this.stickEl.addEventListener('pointerup', end);
      this.stickEl.addEventListener('pointercancel', end);
    }
  }

  /** You've got the hang of it (no mouse to grab on this one): that card can go. */
  gotIt() {
    if (this.got) return;
    this.got = true;
    this.setHint();
  }

  /** What the click-to-play card says: how to get the mouse back, whatever just happened. */
  setHint() {
    if (this.got) return tentCard(null);
    if (this.touch) return tentCard('👆 Drag to look', 'stick to walk · tap to bet');
    if (this.noLock) tentCard('🖱️ Drag to look around', 'WASD walk · Tab: watch · T: phone');
    else if (this.lockFails) tentCard('🖱️ Click again', 'to grab the mouse · or drag to look');
    else if (this.played) tentCard('🖱️ Click to look around');
    else tentCard('🖱️ Click to play', 'WASD walk · Tab: watch · T: phone');
  }

  /** Something else has the screen (the phone, a dialog…): let go of the mouse now, not next frame.
   *  (The phone stops the casino's frames, so update() wouldn't get round to it.) */
  syncBlocked() {
    const b = !!this.blocked();
    if (b && document.pointerLockElement === this.dom) {
      this.releasing = true; // (that's us letting go, not you pressing Esc)
      document.exitPointerLock?.();
    }
    if (b) this.setHover(null), this.letGo();
    document.body.classList.toggle('fp-blocked', b);
    return b;
  }

  /** The right button goes down: does anybody want it? */
  hold(ray) {
    if (this.held || this.blocked() || this.handBusy?.()) return false;
    return (this.held = !!this.onPress(ray, 2));
  }
  /** It went down on something else (your phone, now back in your pocket), and it still is: does anybody want it now? */
  stillHolding() {
    if (!this.rightDown) return false;
    const r = this.dom.getBoundingClientRect();
    return this.hold(this.rayAt(r.left + r.width / 2, r.top + r.height / 2));
  }
  /** …and it's up again. However that happened: it never sticks. */
  letGo() {
    if (!this.held) return;
    this.held = false;
    this.onLetGo();
  }

  /** The console button under the crosshair lights up, the way it would under a free mouse
   *  (the browser's own :hover doesn't follow the crosshair). Checked a few times a second. */
  hoverCheck(force = false) {
    const now = performance.now();
    if (!force && now < (this.hoverNext || 0)) return;
    this.hoverNext = now + 90;
    let el = null;
    if (this.locked && !this.blocked() && !this.handBusy?.()) {
      const r = this.dom.getBoundingClientRect();
      const under = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      if (under && under !== this.dom && consoleAt(under)) {
        el = under.closest('button, a, input, select, label, [data-act], [data-chip]');
        if (el && (el.disabled || !consoleAt(el))) el = null;
      }
    }
    this.setHover(el);
  }
  setHover(el) {
    if (el === this.hoverEl) return;
    this.hoverEl?.classList.remove('fp-hover');
    this.hoverEl = el;
    el?.classList.add('fp-hover');
  }

  setLabel(html) {
    if (this.labelHtml === html) return;
    this.labelHtml = html;
    aimTag(html || '');
  }

  // ---------- keys ----------
  bindKeys() {
    const typing = () => /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName) || document.activeElement?.isContentEditable;
    addEventListener('keydown', (e) => {
      if (typing() || e.ctrlKey || e.metaKey || e.altKey) return;
      this.keys.add(e.code);
      if (/^(Arrow(Up|Down|Left|Right))$/.test(e.code) && !this.blocked()) e.preventDefault();
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());
    // (alt-tab, another tab: the key-ups happen somewhere else, so you'd walk on by yourself)
    document.addEventListener('visibilitychange', () => document.hidden && this.keys.clear());
  }

  // ---------- mouse / touch ----------
  bindPointer() {
    const dom = this.dom;
    dom.style.touchAction = 'none';
    // free pointer: a mouse click grabs it; a touch drag looks around; a tap (or a grabbed click) picks
    let down = null;
    let asked = null; // the press that asked for the mouse, till the browser says yes or no
    this.lockFails = 0;
    this.noLockUntil = 0;
    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === dom;
      document.body.classList.toggle('fp-locked', this.locked);
      asked = null;
      if (this.locked) {
        aimAt(null);
        this.lockFails = 0;
        this.played = true;
      } else {
        this.keys.clear();
        down = null;
        this.letGo();
        this.setHover(null);
        this.unlockedAt = performance.now(); // (so the Esc that did it isn't also an Esc for the game)
        // You let go of it: that was Esc (the browser keeps that key to itself), and Esc means "get me
        // out" (main.js: up off your stool). Not when we let go (the phone, a dialog), nor when the
        // window lost focus (alt-tab): those just free the mouse
        if (!this.releasing)
          setTimeout(() => {
            if (!this.locked && !document.hidden && document.hasFocus() && !this.blocked()) this.onEscape?.();
          }, 80);
      }
      this.releasing = false;
      this.setHint();
    });
    // The browser said no: Chrome won't hand the mouse straight back for a second or so after Esc
    // (and a frame without permission never will). Never for good, though: the next click asks again.
    // After a run of refusals it waits a few seconds between asks, and clicks meanwhile are clicks
    const refused = () => {
      const d = asked;
      asked = null;
      if (!d) return;
      d.failed = true;
      if (++this.lockFails >= 3) this.noLockUntil = performance.now() + 4000;
      this.setHint();
    };
    document.addEventListener('pointerlockerror', refused);
    // something else took the screen (the phone, a dialog) or gave it back: let go of the mouse at once
    const sync = () => this.syncBlocked();
    new MutationObserver(sync).observe(document.body, { attributes: true, attributeFilter: ['class'] });
    new MutationObserver(sync).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    new MutationObserver(sync).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['open'] });
    // a drag whose button came up where we didn't hear it (another window, a menu): it's over
    const drop = () => {
      down = null;
    };
    dom.addEventListener('pointercancel', drop);
    dom.addEventListener('lostpointercapture', (e) => !this.locked && down?.id === e.pointerId && !down.grab && drop());
    addEventListener('blur', () => (drop(), (this.rightDown = false), this.letGo()));
    document.addEventListener('visibilitychange', () => document.hidden && (drop(), this.letGo()));
    for (const type of ['pointerdown', 'mousedown']) addEventListener(type, (e) => e.button === 2 && (this.rightDown = true), true);
    for (const type of ['pointerup', 'mouseup', 'pointercancel']) addEventListener(type, (e) => (type === 'pointercancel' || e.button === 2) && (this.rightDown = false), true);
    // the right button let go of, wherever that was and whatever else is held down with it (a second
    // button going up or down is only a mouse event: pointerup waits for the last one)
    for (const type of ['pointerup', 'mouseup', 'pointercancel']) addEventListener(type, (e) => (type === 'pointercancel' || e.button === 2) && this.letGo(), true);
    for (const type of ['mousemove', 'mousedown']) addEventListener(type, (e) => this.held && !(e.buttons & 2) && this.letGo(), true);
    // …and it's never a menu, wherever in the casino you press it (bar a box you type in)
    addEventListener('contextmenu', (e) => !e.target.closest?.('input, textarea, [contenteditable]') && e.preventDefault());
    document.addEventListener('mousemove', (e) => {
      if (!this.locked) return;
      // (a game that wants the mouse for itself, pong's throwing hand: it listens for this one itself)
      if (this.handBusy?.()) return;
      this.turn(e.movementX * LOOK, e.movementY * LOOK);
      this.hoverCheck();
    });

    // clicks while the mouse is grabbed: re-send them from the centre (see the top of the file)
    for (const type of ['pointerdown', 'pointerup', 'pointermove', 'click', 'mousedown', 'mouseup', 'contextmenu']) {
      addEventListener(
        type,
        (e) => {
          if (!this.locked || e.fpCentred || e.target !== dom) return;
          // (still grabbed, but something else has the screen now: let go, and let this one through)
          if (type !== 'pointermove' && this.syncBlocked()) return;
          e.stopImmediatePropagation();
          if (type === 'contextmenu') return e.preventDefault();
          const r = dom.getBoundingClientRect();
          // the right button: up go your arms, whatever's under the crosshair (bar your own chips on the felt)
          if ((type === 'pointerdown' || type === 'mousedown') && e.button === 2 && (this.held || this.hold(this.rayAt(r.left + r.width / 2, r.top + r.height / 2)))) return;
          // a room's console (DOM, pinned into the 3D room) under the crosshair gets the click
          // (or a room's own pop-up, like Dragon Rush's buy menu: its buttons)
          const under = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
          const target = under && under !== dom && consoleAt(under) ? under : dom;
          const Ctor = typeof PointerEvent !== 'undefined' && e instanceof PointerEvent ? PointerEvent : MouseEvent;
          const ev = new Ctor(type, {
            bubbles: true,
            cancelable: true,
            clientX: r.left + r.width / 2,
            clientY: r.top + r.height / 2,
            button: e.button,
            buttons: e.buttons,
            pointerId: e.pointerId,
            pointerType: e.pointerType || 'mouse',
            isPrimary: true,
            movementX: e.movementX || 0, // (for a game that steers with the mouse while it's grabbed)
            movementY: e.movementY || 0,
          });
          ev.fpCentred = true;
          target.dispatchEvent(ev);
        },
        true
      );
    }
    dom.addEventListener('contextmenu', (e) => e.preventDefault());

    // Grabbed, a click that isn't on anything is a punch, and that's as the button goes down. (With the
    // other button held there's no pointerdown for it, only a mousedown: so both, but once each)
    let pressed = -1;
    const press = (e) => this.locked && e.button === 0 && !this.blocked() && !this.handBusy?.() && !!this.onPress(this.rayAt(e.clientX, e.clientY), 0);
    dom.addEventListener('mousedown', (e) => {
      const twice = pressed === e.button;
      pressed = -1;
      if (!twice && press(e)) down = null;
    });
    dom.addEventListener('pointerdown', (e) => {
      document.activeElement?.blur?.();
      if (this.syncBlocked()) return;
      pressed = e.button;
      if (press(e)) return void (down = null);
      if (!this.locked && e.pointerType === 'mouse' && e.button === 2) this.hold(this.rayAt(e.clientX, e.clientY));
      down = { x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, id: e.pointerId, moved: 0, button: e.button, type: e.pointerType, held: this.held };
      try {
        if (!this.locked) dom.setPointerCapture(e.pointerId); // keep turning when the drag leaves the canvas
      } catch {}
      if (!this.locked && e.pointerType === 'mouse' && !this.noLock && performance.now() > this.noLockUntil) {
        down.grab = true;
        grab(down);
      }
    });
    // ask the browser for the mouse (d: the press that asked)
    const grab = (d) => {
      asked = d;
      // no pointer lock here at all (an old browser): drag to look with the mouse instead
      if (!dom.requestPointerLock) {
        this.noLock = true;
        return refused();
      }
      try {
        dom.requestPointerLock()?.catch?.(refused);
      } catch {
        refused();
      }
    };
    // the mouse is always the casino's: a click on a room's console with a free mouse (after Esc) is
    // that button, and it grabs the mouse back too, so the next look round just works
    addEventListener(
      'pointerdown',
      (e) => {
        if (this.locked || e.pointerType !== 'mouse' || e.button !== 0 || e.target === dom || asked) return;
        if (!e.target.closest?.('.world-room') || e.target.closest('.world-away')) return;
        if (this.noLock || performance.now() < this.noLockUntil || this.syncBlocked()) return;
        grab({ grab: true });
      },
      true
    );
    dom.addEventListener('pointermove', (e) => {
      if (!this.locked) {
        this.mouse = { x: e.clientX, y: e.clientY };
        // with a free mouse the label for what you point at follows it
        const r = canvasRect(dom);
        aimAt([((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2]);
      }
      // dragging always looks around too (with a mouse, a touch, or wherever the mouse can't be grabbed)
      if (!down || this.locked || e.pointerId !== down.id) return;
      // (the mouse moving with no button down isn't a drag, whatever we missed)
      if (e.pointerType === 'mouse' && !e.buttons) return drop();
      const dx = e.clientX - down.lx;
      const dy = e.clientY - down.ly;
      down.lx = e.clientX;
      down.ly = e.clientY;
      down.moved += Math.abs(dx) + Math.abs(dy);
      this.turn(dx * 0.006, dy * 0.006);
      if (this.touch || this.noLock) this.gotIt();
    });
    dom.addEventListener('pointerleave', () => (this.mouse = null));
    dom.addEventListener('pointerup', (e) => {
      const d = down;
      down = null;
      pressed = -1;
      if (!d || d.moved > 10 || this.blocked()) return;
      // the click that grabbed the mouse (or tried to) isn't a bet
      if (d.grab) return;
      if (this.handBusy?.()) return; // (it's the game's click: a throw, not something in the hall)
      this.rayAt(e.clientX, e.clientY);
      if (e.button === 2 && d.held) return; // (that was your arms up, not your chips back)
      this.onPick(this.ray, e.button, d.type !== 'mouse');
    });
  }

  turn(dx, dy) {
    this.yaw -= dx;
    this.pitch -= dy;
    // (sat at a game, world.js keeps your head within reach of the game's view instead)
    if (!this.frozen) this.pitch = THREE.MathUtils.clamp(this.pitch, -1.45, 1.25);
  }

  rayAt(x, y) {
    const r = this.dom.getBoundingClientRect();
    this.ray.setFromCamera(new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1), this.camera);
    return this.ray;
  }

  /** Back to your spot at the table, looking at the wheel (coming back from another room). */
  goHome() {
    this.pos.copy(this.home.pos);
    this.yaw = this.home.yaw;
    this.pitch = this.home.pitch;
    this.vel.set(0, 0, 0);
    this.place();
  }

  /** Bounce back a few steps (a door that wouldn't let you in). */
  pushBack(dist = 5) {
    this.go(Math.sin(this.yaw) * dist, Math.cos(this.yaw) * dist);
    this.vel.set(0, 0, 0);
  }

  /** Shoved: a step back, and you feel it. from: who did it ({ x, z }; nobody: from the front). */
  shove(dist = 2.5, from = null) {
    if (this.frozen || this.route) return;
    let x = Math.sin(this.yaw), z = Math.cos(this.yaw);
    const dx = from ? this.pos.x - from.x : 0, dz = from ? this.pos.z - from.z : 0, d = Math.hypot(dx, dz);
    if (d > 0.01) (x = dx / d), (z = dz / d);
    this.vel.x += x * dist * 8; // (it's gone again in an eighth of a second: update())
    this.vel.z += z * dist * 8;
  }

  /** Walk this far, bumping into things: a stride at a time, so a slow frame never takes you through a wall. */
  go(dx, dz) {
    const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / STRIDE));
    const extra = this.extra?.() ?? NOTHING;
    for (let i = 0; i < n; i++) {
      this.pos.x += dx / n;
      this.pos.z += dz / n;
      this.collide(extra);
    }
  }

  /**
   * You're being walked somewhere, and your keys can't stop it (the producers have you by the elbow).
   * It always gets you there: if you get stuck on the way, or the way runs out too soon, or something
   * sits you down before you've arrived, you're put there instead.
   * @param id     where to (so whoever sent for you can call it off)
   * @param there  () => true once you've arrived
   * @param land   () => puts your feet there
   */
  escort(route, { id, there, land }) {
    this.route = route;
    this.routeLock = true;
    this.led = { route, id, there, land };
  }
  /** Whoever's walking you (null: nobody, or it's a walk of your own by now). */
  escorted() {
    return this.led && this.routeLock && this.route === this.led.route ? this.led : null;
  }
  /** The walk's over, however it went (and if you were being walked, you're there). */
  endRoute() {
    const led = this.escorted();
    this.route = null;
    this.routeLock = false;
    this.led = null;
    if (!led || led.there()) return;
    led.land();
    this.vel.set(0, 0, 0);
  }

  /** What's near enough to walk into. There's a thousand things standing on a floor this size, so
   *  they're filed by where they are (again, if there's more of them than there was). */
  near(x, z) {
    const all = this.colliders;
    if (this.filed !== all.length) {
      this.filed = all.length;
      this.cells = new Map();
      for (const c of all) {
        const [cx, cz, hw, hd] = c.circle ? [c.circle[0], c.circle[1], c.circle[2], c.circle[2]] : c.rect;
        const M = RADIUS + 3; // (you never get further than this in a frame)
        for (let i = Math.floor((cx - hw - M) / CELL); i <= Math.floor((cx + hw + M) / CELL); i++)
          for (let j = Math.floor((cz - hd - M) / CELL); j <= Math.floor((cz + hd + M) / CELL); j++) {
            const k = i * 4096 + j;
            const at = this.cells.get(k);
            if (at) at.push(c);
            else this.cells.set(k, [c]);
          }
      }
    }
    return this.cells.get(Math.floor(x / CELL) * 4096 + Math.floor(z / CELL)) ?? NOTHING;
  }

  collide(extra = this.extra?.() ?? NOTHING) {
    const p = this.pos;
    // (what comes and goes, the rooms' things, a rope; then what's standing in the hall; twice. The
    // walls are the hall's, and they have the last word: a stool never leaves you standing in one)
    for (let pass = 0; pass < 4; pass++) pushOut(p, pass % 2 ? this.near(p.x, p.z) : extra);
    const d = Math.hypot(p.x, p.z);
    if (this.bounds && d > this.bounds) {
      p.x *= this.bounds / d;
      p.z *= this.bounds / d;
    }
  }

  place() {
    const moving = Math.min(1, this.vel.length() / WALK);
    this.camera.position.set(this.pos.x, EYE + Math.sin(this.bob * 2) * 0.09 * moving * (this.woozy?.bounce ?? 1), this.pos.z);
    this.camera.rotation.set(this.pitch, this.yaw, Math.sin(this.bob) * 0.006 * moving);
    const v = this.woozy?.view;
    if (!v) return;
    this.camera.position.y += v.y;
    this.camera.rotation.set(this.pitch + v.pitch, this.yaw + v.yaw, this.camera.rotation.z + v.roll);
  }

  update(dt) {
    const blocked = this.syncBlocked();
    this.woozy?.begin(dt, blocked);

    const k = this.keys;
    let fx = 0;
    let fz = 0;
    if (!blocked && this.frozen) {
      // sat at a game (world.js): no walking off, and the arrows are the game's; Q / E turn your head
      if (this.route) this.endRoute();
      this.yaw += ((k.has('KeyQ') ? 1 : 0) - (k.has('KeyE') ? 1 : 0)) * 1.6 * dt;
    } else if (!blocked) {
      if (k.has('KeyW') || k.has('ArrowUp')) fz += 1;
      if (k.has('KeyS') || k.has('ArrowDown')) fz -= 1;
      if (k.has('KeyA')) fx -= 1;
      if (k.has('KeyD')) fx += 1;
      // turn with the arrow keys (or Q / E), for when the mouse won't do it
      const turnKeys = (k.has('ArrowLeft') || k.has('KeyQ') ? 1 : 0) - (k.has('ArrowRight') || k.has('KeyE') ? 1 : 0);
      this.yaw += turnKeys * 2.2 * dt;
      fx += this.stick.x;
      fz -= this.stick.y;
      // you took over (unless you're being walked somewhere: the producers have you by the elbow)
      if (this.route && this.routeLock) fx = fz = 0;
      else if (fx || fz || turnKeys) this.route = null;
    }
    // walking somewhere by itself (the Map): head for the next point, turning to face the way
    let auto = false;
    let toward = null; // (walking by itself: straight at the next point, so it can never orbit it)
    let left = Infinity; // …and how far that is
    if (this.route?.length && !blocked && !this.frozen) {
      const p = this.route[0];
      const dx = p.x - this.pos.x;
      const dz = p.z - this.pos.z;
      const dist = Math.hypot(dx, dz);
      // something in the way and getting no closer: give up on this point and try the next one
      if (this.routeAt !== p) (this.routeAt = p), (this.routeBest = dist), (this.routeT = 0);
      else if (dist < this.routeBest - 0.5) (this.routeBest = dist), (this.routeT = 0);
      else this.routeT += dt;
      const stuck = this.routeT > STUCK;
      if (stuck && this.escorted()) this.endRoute(); // (your keys are dead till you're there: no trying the rest one by one)
      else if (dist < 2.5 || stuck) {
        this.route.shift();
        if (!this.route.length) {
          this.endRoute();
          this.onArrive?.();
        }
      } else {
        const want = Math.atan2(-dx, -dz);
        let d = want - this.yaw;
        d = Math.atan2(Math.sin(d), Math.cos(d));
        this.yaw += d * Math.min(1, dt * 6);
        this.pitch += (-0.12 - this.pitch) * Math.min(1, dt * 3);
        fz = Math.max(0.2, Math.cos(d));
        auto = true;
        // the feet go where you're going, the head catches up: steering by the head's yaw at a jog makes a
        // turning circle wider than the point you're after, and round and round you go. Ease in at the end
        const last = this.route.length === 1;
        const run = RUN * (this.pace?.() ?? 1); // (👟 worldcards.js)
        const sp = last ? Math.min(run, Math.max(WALK * 0.4, dist * 3)) : run;
        toward = new THREE.Vector3((dx / dist) * sp, 0, (dz / dist) * sp);
        left = dist;
      }
    }
    const len = Math.hypot(fx, fz);
    if (len > 1) {
      fx /= len;
      fz /= len;
    }
    if (len > 0.05 && this.touch) this.gotIt();
    const speed = (auto || (this.slow === 1 && (k.has('ShiftLeft') || k.has('ShiftRight'))) ? RUN : WALK) * (auto ? 1 : this.slow) * (this.pace?.() ?? 1);
    const sin = Math.sin(this.yaw);
    const cos = Math.cos(this.yaw);
    // forward is -z when yaw is 0
    const want = toward ?? new THREE.Vector3((-sin * fz + cos * fx) * speed, 0, (-cos * fz - sin * fx) * speed);
    this.woozy?.steer(want, dt, left); // (…more or less where you meant to go)
    // ease into it and glide to a stop, the same at 30 fps or 144
    this.vel.lerp(want, 1 - Math.exp(-dt * (toward ? 10 : len > 0.05 ? 7 : 9 * (this.woozy?.brakes ?? 1))));
    this.go(this.vel.x * dt, this.vel.z * dt);
    this.bob += this.vel.length() * dt * 0.26 * (this.woozy?.stride ?? 1); // (about two steps a second walking: faster feet, not a faster wobble)
    this.woozy?.look(dt);
    this.place();

    // what you're looking at: the crosshair when grabbed, the mouse when free, nothing on touch
    this.hoverCheck();
    if (blocked || this.handBusy?.()) return this.onAim(null);
    if (this.locked) this.ray.setFromCamera(new THREE.Vector2(0, 0), this.camera);
    else if (this.mouse && !this.touch) this.rayAt(this.mouse.x, this.mouse.y);
    else return this.onAim(null);
    this.onAim(this.ray);
  }
}
