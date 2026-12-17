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
const WALK = 11;
const RUN = 21;
const LOOK = 0.0022;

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
    this.onPick = () => {};     // (ray, button) a click on the world
    this.onAim = () => {};      // (ray | null) every frame: what you're looking at
    this.ray = new THREE.Raycaster();
    this.ray.far = 60;
    this.mouse = null;          // where the free mouse is (when not grabbed)
    camera.rotation.order = 'YXZ';

    this.buildHud();
    this.bindKeys();
    this.bindPointer();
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
      `<b>🖱️ Click to play · or drag to look around</b><span>WASD walk · Shift run · mouse or ← → / Q E look · click bet · right-click take back · Space spin · 1–6 or scroll: chip · Z undo · C clear · R rebet · X double · G all in · Esc frees the mouse</span>`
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
  }

  // ---------- mouse / touch ----------
  bindPointer() {
    const dom = this.dom;
    dom.style.touchAction = 'none';
    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === dom;
      document.body.classList.toggle('fp-locked', this.locked);
      if (!this.locked) this.keys.clear();
    });
    document.addEventListener('pointerlockerror', () => {
      this.noLock = true;
      this.hint.querySelector('b').textContent = '🖱️ Drag to look around';
    });
    document.addEventListener('mousemove', (e) => {
      if (this.locked) {
        this.turn(e.movementX * LOOK, e.movementY * LOOK);
      }
    });

    // clicks while the mouse is grabbed: re-send them from the centre (see the top of the file)
    for (const type of ['pointerdown', 'pointerup', 'pointermove', 'click', 'mousedown', 'mouseup', 'contextmenu']) {
      addEventListener(
        type,
        (e) => {
          if (!this.locked || e.fpCentred || e.target !== dom) return;
          e.stopImmediatePropagation();
          if (type === 'contextmenu') return e.preventDefault();
          const r = dom.getBoundingClientRect();
          // a room's console (DOM, pinned into the 3D room) under the crosshair gets the click
          const under = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
          const target = under && under !== dom && under.closest?.('.in-3d') ? under : dom;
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
          });
          ev.fpCentred = true;
          target.dispatchEvent(ev);
        },
        true
      );
    }
    dom.addEventListener('contextmenu', (e) => e.preventDefault());

    // free pointer: a mouse click grabs it; a touch drag looks around; a tap (or a grabbed click) picks
    let down = null;
    dom.addEventListener('pointerdown', (e) => {
      document.activeElement?.blur?.();
      if (this.blocked()) return;
      down = { x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, id: e.pointerId, moved: 0, button: e.button, type: e.pointerType };
      try {
        if (!this.locked) dom.setPointerCapture(e.pointerId); // keep turning when the drag leaves the canvas
      } catch {}
      if (!this.locked && e.pointerType === 'mouse' && !this.noLock) {
        down.grab = true;
        // no pointer lock here (an embedded frame, an old browser): drag to look with the mouse instead
        const refuse = () => {
          this.noLock = true;
          this.hint.querySelector('b').textContent = '🖱️ Drag to look around';
        };
        try {
          if (!dom.requestPointerLock) refuse();
          else dom.requestPointerLock()?.catch?.(refuse);
        } catch {
          refuse();
        }
      }
    });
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
      const dx = e.clientX - down.lx;
      const dy = e.clientY - down.ly;
      down.lx = e.clientX;
      down.ly = e.clientY;
      down.moved += Math.abs(dx) + Math.abs(dy);
      this.turn(dx * 0.006, dy * 0.006);
      this.hint.classList.add('gone');
    });
    dom.addEventListener('pointerleave', () => (this.mouse = null));
    dom.addEventListener('pointerup', (e) => {
      const d = down;
      down = null;
      if (!d || d.moved > 10 || this.blocked()) return;
      // the click that grabbed the mouse isn't a bet (unless the browser said no to grabbing it)
      if (d.grab && (this.locked || !this.noLock)) return;
      this.rayAt(e.clientX, e.clientY);
      this.onPick(this.ray, e.button);
    });
  }

  turn(dx, dy) {
    this.yaw -= dx;
    this.pitch = THREE.MathUtils.clamp(this.pitch - dy, -1.45, 1.25);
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
    const blocked = this.blocked();
    if (blocked && this.locked) document.exitPointerLock?.();
    document.body.classList.toggle('fp-blocked', !!blocked);

    const k = this.keys;
    let fx = 0;
    let fz = 0;
    if (!blocked && this.frozen) {
      // sat at a game (world.js): no walking off, and the arrows are the game's; Q / E turn your head
      this.route = null;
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
    if (this.route?.length && !blocked && !this.frozen) {
      const p = this.route[0];
      const dx = p.x - this.pos.x;
      const dz = p.z - this.pos.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 2.5) {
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
    const want = new THREE.Vector3((-sin * fz + cos * fx) * speed, 0, (-cos * fz - sin * fx) * speed);
    this.vel.lerp(want, Math.min(1, dt * (len > 0.05 ? 10 : 14)));
    this.pos.addScaledVector(this.vel, dt);
    this.collide();
    this.bob += this.vel.length() * dt * 0.55;
    this.place();

    // what you're looking at: the crosshair when grabbed, the mouse when free, nothing on touch
    if (blocked) return this.onAim(null);
    if (this.locked) this.ray.setFromCamera(new THREE.Vector2(0, 0), this.camera);
    else if (this.mouse && !this.touch) this.rayAt(this.mouse.x, this.mouse.y);
    else return this.onAim(null);
    this.onAim(this.ray);
  }
}
