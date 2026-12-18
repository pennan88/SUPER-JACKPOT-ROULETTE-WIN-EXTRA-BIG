// 💥 BAR FIGHT. Press V and you punch whoever's in front of you: a friend from your 👯 room, the
// waiter, a regular at blackjack. And somewhere in this casino, behind a painting nobody's meant to
// straighten, there's a room with a golden revolver in it. Four bullets, then it's gone for a long
// while. Shoot a regular at a table and they're out of there; shoot a friend (or punch them three
// times) and they're on the carpet with something stupid to read, then back at the roulette table
// with whatever was riding on their hand given back (main.js knockedOut()). No blood, ever: people
// fall over like they've been told a bad joke.
//
// Friends go through the room server (online.js hit()): your browser says who you hit, theirs falls
// over. Everybody else just reacts here, in your game.

import * as THREE from 'three';
import { EYE_H, FLOOR, allWings, frameHooks, here, toWorld, world } from './world.js';
import { view } from './you3d.js';
import { aimAt, punchAt, gunState, takeGun, fired, dropped, clock, hurt, healed, deathLines, HP, BULLETS, DEAD_MS, SAFE_MS } from './brawl-math.js';

/** The hidden room (main.js adds it before the hall's built): through the wall in the hall's
 *  south-east corner, behind a crooked painting. No sign, no archway: hall3d.js draws plain wall. */
export const SECRET = {
  id: 'secret', name: '???', emoji: '🖼️', color: '#d9ab52', secret: true,
  at: [90, 60], out: 's', eye: EYE_H, floor: 0, box: [-11, -22, 11, 0], height: 30, door: 8,
  tell: 0, lit: false, floorColor: 0x1a0c08,
  isOpen: () => true, // (nothing to build: hall3d.js has its walls, and this file its things)
};
const STAND = new THREE.Vector3(90, FLOOR, 75); // the gun's stand, hall units
const PUNCH_REACH = EYE_H * 0.85;
const SHOT_RANGE = 260;
const OPEN_MS = 45000; // the wall stays down this long once you've found it (and while you're inside)
// people who aren't really here: a game of yours with its own screen
const AWAY = ['in-heist', 'in-show', 'kitchen-on', 'hangover-on', 'dreaming', 'bonus-active'];

const esc = (t) => String(t).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`); // (names go in the aim label's HTML)
const gold = () => new THREE.MeshStandardMaterial({ color: 0xffc94a, metalness: 0.85, roughness: 0.3, emissive: 0x7a5200 });

/** 🔫 The Golden Persuader: a gold revolver, barrel down -z, about a unit long; held at the origin. */
export function buildRevolver() {
  const g = new THREE.Group();
  const au = gold();
  const ivory = new THREE.MeshStandardMaterial({ color: 0xf3ead2, roughness: 0.5 });
  const part = (geo, mat, x, y, z, rx = 0, ry = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, 0);
    g.add(m);
    return m;
  };
  part(new THREE.CylinderGeometry(0.065, 0.075, 0.95, 12), au, 0, 0.12, -0.55, Math.PI / 2);
  part(new THREE.CylinderGeometry(0.035, 0.035, 0.7, 8), au, 0, 0.02, -0.42, Math.PI / 2);
  part(new THREE.CylinderGeometry(0.16, 0.16, 0.3, 12), au, 0, 0.08, 0.02, Math.PI / 2);
  part(new THREE.BoxGeometry(0.14, 0.26, 0.42), au, 0, 0.07, 0.12);
  part(new THREE.BoxGeometry(0.13, 0.5, 0.2), ivory, 0, -0.2, 0.3, -0.35);
  part(new THREE.BoxGeometry(0.05, 0.12, 0.08), au, 0, 0.25, 0.33);
  part(new THREE.BoxGeometry(0.03, 0.07, 0.05), au, 0, 0.21, -0.98);
  part(new THREE.TorusGeometry(0.09, 0.02, 6, 12, Math.PI), au, 0, -0.08, 0.15, 0, Math.PI / 2);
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
 * @param onDie   () => you're on the carpet: whatever you were playing, you're not now (main.js)
 * @param hall    hall3d.js's { panel, painting } for the secret room's wall
 */
export function startBrawl({ store, sound, toast, look, people, knock, onDie, hall }) {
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
  const marble = new THREE.MeshStandardMaterial({ color: 0xece6dc, roughness: 0.28, metalness: 0.05 });
  const column = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 2, 9, 24), marble);
  column.position.set(STAND.x, FLOOR + 4.5, STAND.z);
  fp.colliders.push({ circle: [STAND.x, STAND.z, 2] }); // (a marble column: you walk round it)
  const cushion = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.7, 3.2), new THREE.MeshStandardMaterial({ color: 0x8a0f24, roughness: 0.9 }));
  cushion.position.set(STAND.x, FLOOR + 9.35, STAND.z);
  const onStand = buildRevolver();
  onStand.scale.setScalar(2.6);
  onStand.position.set(STAND.x, FLOOR + 10.4, STAND.z);
  // a beam of light from the ceiling (a cone that glows, not a light: lights cost the whole hall)
  const beam = new THREE.Mesh(
    new THREE.ConeGeometry(5, 20, 32, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xffe2a0, transparent: true, opacity: 0.1, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })
  );
  beam.position.set(STAND.x, FLOOR + 20, STAND.z);
  const carpet = new THREE.Mesh(new THREE.PlaneGeometry(6, 19), new THREE.MeshStandardMaterial({ color: 0x7a0c1e, roughness: 0.95 }));
  carpet.rotation.x = -Math.PI / 2;
  carpet.position.set(STAND.x, FLOOR + 0.04, 62 + 9.5);
  const signTex = signTexture(['THE GOLDEN PERSUADER', 'Four bullets. One per customer. Be nice.']);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(12, 6), new THREE.MeshBasicMaterial({ map: signTex, toneMapped: false }));
  sign.position.set(STAND.x, FLOOR + 17, 80.9);
  sign.rotation.y = Math.PI; // facing the way in
  things.add(column, cushion, onStand, beam, carpet, sign);
  const standHit = [column, cushion, onStand];
  let signSays = '';

  const save = (g) => store.set('fr.gun', g);
  const gun = () => gunState(store.get('fr.gun', null), Date.now());

  // ---------- 👊🔫 in your hand (in front of the camera, every frame) ----------
  const vm = new THREE.Group();
  W.scene.add(vm);
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xf1c27d, roughness: 0.6 });
  const sleeveMat = new THREE.MeshStandardMaterial({ color: 0x3a6ff0, roughness: 0.7 });
  const fist = new THREE.Group();
  const knuckles = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.8, 0.9), skinMat);
  const sleeve = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.66, 2.4), sleeveMat);
  sleeve.position.set(0, -0.22, 1.6); // (under the fist, so the knuckles show over it)
  fist.add(knuckles, sleeve);
  vm.add(fist);
  const held = buildRevolver();
  held.scale.setScalar(2.2);
  held.position.set(0, 0.62, -0.15);
  fist.add(held);
  const flash = new THREE.Mesh(
    new THREE.SphereGeometry(0.5, 10, 8),
    new THREE.MeshBasicMaterial({ color: 0xffd36b, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })
  );
  flash.position.set(0, 0.9, -2.3);
  flash.visible = false;
  fist.add(flash);
  vm.traverse((o) => o.isMesh && (o.renderOrder = 10)); // (drawn last: it's right in front of your eyes)
  // the bullet's streak through the air
  const tracer = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), new THREE.LineBasicMaterial({ color: 0xffe9a8, transparent: true }));
  tracer.visible = false;
  tracer.frustumCulled = false;
  W.scene.add(tracer);

  let drawn = false; // the gun's out (clicks shoot); H puts it away
  let punchT = 0; // 0 … 1, the jab
  let recoil = 0;
  let cool = 0;
  let flashT = 0;
  let tracerT = 0;
  let lookKey = '';

  // ---------- ❤️ you ----------
  let hpAt = HP; // how hurt you were when last hit…
  let hurtAt = 0; // …and when
  const hp = () => healed(hpAt, Date.now() - hurtAt);
  let deadT = -1; // seconds on the carpet, -1: alive
  let safeUntil = 0;

  // the heads-up: hearts when you're hurt, bullets when you've the gun, the death card, the touch button
  const hud = document.createElement('div');
  hud.className = 'bw-hud';
  hud.innerHTML = '<div class="bw-hearts"></div><div class="bw-ammo"></div><div class="bw-flash"></div><div class="bw-dead"><b></b><small></small></div><button type="button" class="bw-btn" aria-label="Punch">👊</button>';
  (W.renderer.domElement.parentElement || body).appendChild(hud);
  const $ = (s) => hud.querySelector(s);
  const touch = matchMedia('(pointer: coarse)').matches;
  $('.bw-btn').hidden = !touch;
  $('.bw-btn').addEventListener('click', () => (drawn && gun().where === 'hand' ? fire(centreRay()) : punch()));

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
  const thwack = () => (noise(0.12, 0.7, 900), sound.blip(110, 0.08, 'square', 0.12));
  const whoosh = () => noise(0.22, 0.25, 1800);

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

  let swings = 0;
  function punch() {
    if (busy() || cool > 0) return;
    cool = 0.45;
    punchT = 0.001;
    swings = (swings + 1) % 1000; // (friends see you swing, hit or miss: others3d.js)
    const list = targets();
    const i = punchAt(fp.pos, fp.yaw, list, PUNCH_REACH);
    if (i < 0) return whoosh();
    thwack();
    list[i].hit('punch');
  }

  function fire(ray) {
    const g = store.get('fr.gun', null);
    if (busy() || cool > 0 || gunState(g, Date.now()).where !== 'hand') return;
    cool = 0.5;
    recoil = 1;
    flashT = 0.06;
    swings = (swings + 1) % 1000; // (with the gun out, friends see a bang, not a jab)
    bang();
    const list = targets();
    const o = ray.ray.origin;
    const d = ray.ray.direction;
    const hit = aimAt(o, d, list, SHOT_RANGE);
    // the streak: from the muzzle to whoever (or into the distance)
    flash.getWorldPosition(v);
    const end = o.clone().addScaledVector(d, hit ? hit.dist : SHOT_RANGE);
    tracer.geometry.setFromPoints([v.clone(), end]);
    tracer.visible = true;
    tracerT = 0.12;
    if (hit) list[hit.i].hit('shot');
    const next = fired(g, Date.now());
    save(next);
    if (next.back) {
      drawn = false;
      toast(`🔫 Click. That was the last one. The gun turns into gold glitter and blows away. Back on its stand in ${clock(next.back - Date.now())}.`);
    }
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
    const left = hurt(hp(), h.kind);
    hpAt = left;
    hurtAt = Date.now();
    const f = $('.bw-flash');
    f.classList.remove('on');
    void f.offsetWidth;
    f.classList.add('on');
    if (h.kind === 'shot') bang(0.8);
    else thwack();
    fp.yaw += (Math.random() - 0.5) * 0.4;
    fp.pitch += 0.12;
    if (left <= 0) return die(h.fromName, h.kind);
    toast(`👊 ${h.fromName || 'Somebody'} punched you! ${'❤️'.repeat(left)}${'🖤'.repeat(HP - left)}`);
  }

  function die(by, kind) {
    deadT = 0;
    if (gun().where === 'hand') save(dropped(Date.now())); // it goes back to wherever guns go
    drawn = false;
    try {
      onDie();
    } catch (e) {
      console.warn(e);
    }
    const [big, small] = deathLines(by, kind);
    $('.bw-dead b').textContent = big;
    $('.bw-dead small').textContent = small;
    body.classList.add('bw-dying');
  }
  function wakeUp() {
    deadT = -1;
    hpAt = HP;
    safeUntil = Date.now() + SAFE_MS;
    body.classList.remove('bw-dying');
    fp.goHome();
  }

  // ---------- keys: V punches, H gets the gun out or puts it away ----------
  addEventListener('keydown', (e) => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName) || document.activeElement?.isContentEditable) return;
    if (e.code === 'KeyV') punch();
    if (e.code === 'KeyH' && gun().where === 'hand' && !busy()) {
      drawn = !drawn;
      toast(drawn ? '🔫 Gun out. Click to shoot.' : '🔫 Gun away. Clicks are clicks again.');
    }
  });

  // ---------- every frame, once the camera's where it'll be drawn from ----------
  const off = new THREE.Vector3();
  let last = performance.now();
  frameHooks.push(() => {
    const now = performance.now();
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    cool = Math.max(0, cool - dt);
    const g = gun();

    // the wall: down while it's open (or while you're in there), back up once you've gone
    const inside = here() === wing;
    const open = Date.now() < openUntil || inside || Math.hypot(fp.pos.x - SECRET.at[0], fp.pos.z - SECRET.at[1]) < 9;
    wallT = THREE.MathUtils.clamp(wallT + (open && openUntil ? dt : -dt) / 1.6, 0, 1);
    if (!open && wallT === 0) openUntil = 0;
    if (hall) {
      hall.panel.position.y = -wallT * 23;
      hall.painting.rotation.z += ((openUntil ? 0 : 0.14) - hall.painting.rotation.z) * Math.min(1, dt * 8);
    }
    // the stand, and its sign
    onStand.visible = g.where === 'stand';
    onStand.rotation.y += dt * 0.8;
    const says = g.where === 'stand' ? 'stand' : g.where === 'hand' ? 'hand' : clock(g.left);
    if (says !== signSays && (inside || wallT > 0)) {
      signSays = says;
      if (g.where === 'stand') signTex.draw('THE GOLDEN PERSUADER', 'Four bullets. One per customer. Be nice.');
      else if (g.where === 'hand') signTex.draw('CHECKED OUT', `By you. ${BULLETS} bullets. Use them wisely (you won't).`);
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
    $('.bw-hearts').textContent = life < HP && deadT < 0 ? '❤️'.repeat(life) + '🖤'.repeat(HP - life) : '';
    $('.bw-ammo').textContent = g.where === 'hand' ? `🔫 ${'●'.repeat(g.ammo)}${'○'.repeat(BULLETS - g.ammo)}  ${drawn ? 'click shoots · H away' : 'H: gun out'} · V punch` : '';
    if (g.where !== 'hand') drawn = false;
    $('.bw-btn').textContent = drawn ? '🔫' : '👊';

    // what's in your hand, in front of your eyes
    const phoneUp = body.classList.contains('phone-on');
    if (punchT > 0) punchT = punchT + dt / 0.28 >= 1 ? 0 : punchT + dt / 0.28;
    recoil = Math.max(0, recoil - dt * 5);
    vm.visible = deadT < 0 && !phoneUp && !busy() && !view.third && (drawn || punchT > 0); // (in third person it'd float in mid-air)
    if (vm.visible) {
      const l = look();
      const key = (l.skin || '') + (l.shirt || '');
      if (key !== lookKey) {
        lookKey = key;
        skinMat.color.set(l.skin || '#f1c27d');
        sleeveMat.color.set(l.shirt || '#3a6ff0');
      }
      held.visible = drawn;
      const jab = Math.sin(punchT * Math.PI);
      off.set(drawn ? 1.5 : 2.1 - jab * 1.4, drawn ? -1.75 : -2.2 + jab * 1.2, drawn ? -4.4 : -4.2 - jab * 3.2);
      vm.position.copy(cam.position).add(off.applyQuaternion(cam.quaternion));
      vm.quaternion.copy(cam.quaternion);
      fist.rotation.set(recoil * 0.5 + (drawn ? 0 : 0.3), drawn ? 0.12 : -0.15, 0); // (the barrel turned in at the crosshair)
    }
    flash.visible = (flashT -= dt) > 0;
    if (tracer.visible && (tracerT -= dt) <= 0) tracer.visible = false;
    tracer.material.opacity = Math.max(0, tracerT / 0.12);
  });

  return {
    /** For the casino's rope across the hidden room (world.js gate): '' once the wall's down. */
    gate: () => (wallT > 0.9 ? '' : '🖼️'),
    /** The gun's out: clicks are shots, not bets. */
    armed: () => drawn && gun().where === 'hand' && !busy(),
    fire,
    punch,
    heard,
    /** everybody you could hit right now, where they are (for poking at from the console) */
    targets,
    /** what the room sees of you (online.js): the gun in your hand, you on the carpet */
    state: () => ({ gun: gun().where === 'hand' && drawn, down: deadT >= 0, swing: swings }),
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
          g.where === 'stand' ? `🔫 <b>The Golden Persuader</b> · ${BULLETS} bullets · click to take it`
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
        save(takeGun());
        drawn = true;
        sound.blip(880, 0.08, 'triangle', 0.1);
        sound.blip(1320, 0.12, 'triangle', 0.1, 0.09);
        toast(`🔫 You took the Golden Persuader. ${BULLETS} bullets. Click to shoot · H puts it away · V still punches.`);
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
