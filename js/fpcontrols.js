// 🚶 First person: you, on the casino floor. Click to grab the mouse, look around with it,
// walk with WASD (Shift to hurry), and whatever is under the crosshair is what you click.
// On a touch screen: drag to look, the stick bottom-left to walk, tap what you want.
//
// While the mouse is grabbed the browser freezes its coordinates, so clicks on the canvas
// are re-sent from the middle of the screen: everything that raycasts its own clicks (Dave,
// for one) then hits whatever the crosshair is on, without knowing anything about this file.

import * as THREE from 'three';

const EYE = 6.8;          // eye height (the felt is at -0.42, the carpet at -8)
const RADIUS = 1.1;       // how wide you are
// (the hall is ~9 units a metre: a brisk stroll and a proper jog, not a museum shuffle)
const WALK = 24;
const RUN = 42;
const LOOK = 0.0022;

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
    this.legsFree = () => false; // …but your feet are still yours (main.js: the phone)
    this.onPick = () => {};     // (ray, button) a click on the world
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
    this.cross = el('fp-cross');
    this.label = el('fp-aim');
    this.hint = el(
      'fp-hint',
      // (the full list of keys is the controls card, bottom right: controls.js)
      `<b>🖱️ Click to play · or drag to look around</b><span>WASD walk · the rest of the controls are top right</span>`
    );
    this.touch = matchMedia('(pointer: coarse)').matches;
    if (this.touch) {
      this.hint.innerHTML = '<b>👆 Drag to look · stick to walk · tap to bet</b>';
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
        this.hint.classList.add('gone');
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

  /** What the click-to-play hint says (mouse only): how to get the mouse back, whatever just happened. */
  setHint() {
    if (this.touch) return;
    const b = this.hint.querySelector('b');
    if (this.noLock) b.textContent = '🖱️ Drag to look around';
    else if (this.lockFails) b.textContent = '🖱️ Click again to grab the mouse · or drag to look';
    else b.textContent = this.played ? '🖱️ Click to look around' : '🖱️ Click to play · or drag to look around';
    this.hint.classList.toggle('mini', !!this.played);
  }

  /** Something else has the screen (the phone, a dialog…): let go of the mouse now, not next frame.
   *  (The phone stops the casino's frames, so update() wouldn't get round to it.) */
  syncBlocked() {
    const b = !!this.blocked();
    if (b && document.pointerLockElement === this.dom) {
      this.releasing = true; // (that's us letting go, not you pressing Esc)
      document.exitPointerLock?.();
    }
    if (b) this.setHover(null);
    document.body.classList.toggle('fp-blocked', b);
    return b;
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
    this.label.innerHTML = html || '';
    this.label.classList.toggle('on', !!html);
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
        this.lockFails = 0;
        this.played = true;
      } else {
        this.keys.clear();
        down = null;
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
    addEventListener('blur', drop);
    document.addEventListener('visibilitychange', () => document.hidden && drop());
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

    dom.addEventListener('pointerdown', (e) => {
      document.activeElement?.blur?.();
      if (this.syncBlocked()) return;
      down = { x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, id: e.pointerId, moved: 0, button: e.button, type: e.pointerType };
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
        const r = dom.getBoundingClientRect();
        this.label.style.setProperty('--mx', e.clientX - r.left + 'px');
        this.label.style.setProperty('--my', e.clientY - r.top + 'px');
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
      if (this.touch || this.noLock) this.hint.classList.add('gone');
    });
    dom.addEventListener('pointerleave', () => (this.mouse = null));
    dom.addEventListener('pointerup', (e) => {
      const d = down;
      down = null;
      if (!d || d.moved > 10 || this.blocked()) return;
      // the click that grabbed the mouse (or tried to) isn't a bet
      if (d.grab) return;
      if (this.handBusy?.()) return; // (it's the game's click: a throw, not something in the hall)
      this.rayAt(e.clientX, e.clientY);
      this.onPick(this.ray, e.button);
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
    const f = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    this.pos.addScaledVector(f, -dist);
    this.vel.set(0, 0, 0);
    this.collide();
  }

  collide() {
    const p = this.pos;
    for (let pass = 0; pass < 2; pass++) {
      for (const c of this.extra ? [...this.colliders, ...this.extra()] : this.colliders) {
        if (c.circle) {
          const [x, z, r] = c.circle;
          const dx = p.x - x;
          const dz = p.z - z;
          const d = Math.hypot(dx, dz);
          const min = r + RADIUS;
          if (d < min && d > 1e-6) {
            p.x = x + (dx / d) * min;
            p.z = z + (dz / d) * min;
          }
        } else if (c.rect) {
          // a rounded rectangle: push out from the nearest point of its inner rectangle
          const [cx, cz, hw, hd, cr] = c.rect;
          const ix = hw - cr;
          const iz = hd - cr;
          const qx = THREE.MathUtils.clamp(p.x - cx, -ix, ix);
          const qz = THREE.MathUtils.clamp(p.z - cz, -iz, iz);
          const dx = p.x - cx - qx;
          const dz = p.z - cz - qz;
          const d = Math.hypot(dx, dz);
          const min = cr + RADIUS;
          if (d < min) {
            if (d > 1e-6) {
              p.x = cx + qx + (dx / d) * min;
              p.z = cz + qz + (dz / d) * min;
            } else p.z = cz + hd + RADIUS; // dead centre: out the front
          }
        }
      }
    }
    const d = Math.hypot(p.x, p.z);
    if (this.bounds && d > this.bounds) {
      p.x *= this.bounds / d;
      p.z *= this.bounds / d;
    }
  }

  place() {
    const moving = Math.min(1, this.vel.length() / WALK);
    this.camera.position.set(this.pos.x, EYE + Math.sin(this.bob * 2) * 0.09 * moving, this.pos.z);
    this.camera.rotation.set(this.pitch, this.yaw, Math.sin(this.bob) * 0.006 * moving);
  }

  update(dt) {
    const blocked = this.syncBlocked();
    const still = blocked && !this.legsFree(); // (on your phone: the mouse is gone, the keys still walk)

    const k = this.keys;
    let fx = 0;
    let fz = 0;
    if (!still && this.frozen) {
      // sat at a game (world.js): no walking off, and the arrows are the game's; Q / E turn your head
      this.route = null;
      this.yaw += ((k.has('KeyQ') ? 1 : 0) - (k.has('KeyE') ? 1 : 0)) * 1.6 * dt;
    } else if (!still) {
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
    if (this.route?.length && !still && !this.frozen) {
      const p = this.route[0];
      const dx = p.x - this.pos.x;
      const dz = p.z - this.pos.z;
      const dist = Math.hypot(dx, dz);
      // something in the way and getting no closer: give up on this point and try the next one
      if (this.routeAt !== p) (this.routeAt = p), (this.routeBest = dist), (this.routeT = 0);
      else if (dist < this.routeBest - 0.5) (this.routeBest = dist), (this.routeT = 0);
      else this.routeT += dt;
      if (dist < 2.5 || this.routeT > 2.5) {
        this.route.shift();
        if (!this.route.length) {
          this.route = null;
          this.routeLock = false;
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
        const sp = last ? Math.min(RUN, Math.max(WALK * 0.4, dist * 3)) : RUN;
        toward = new THREE.Vector3((dx / dist) * sp, 0, (dz / dist) * sp);
      }
    }
    const len = Math.hypot(fx, fz);
    if (len > 1) {
      fx /= len;
      fz /= len;
    }
    if (len > 0.05 && this.touch) this.hint.classList.add('gone');
    const speed = auto || k.has('ShiftLeft') || k.has('ShiftRight') ? RUN : WALK;
    const sin = Math.sin(this.yaw);
    const cos = Math.cos(this.yaw);
    // forward is -z when yaw is 0
    const want = toward ?? new THREE.Vector3((-sin * fz + cos * fx) * speed, 0, (-cos * fz - sin * fx) * speed);
    // ease into it and glide to a stop, the same at 30 fps or 144
    this.vel.lerp(want, 1 - Math.exp(-dt * (toward ? 10 : len > 0.05 ? 7 : 9)));
    this.pos.addScaledVector(this.vel, dt);
    this.collide();
    this.bob += this.vel.length() * dt * 0.26; // (about two steps a second walking: faster feet, not a faster wobble)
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
