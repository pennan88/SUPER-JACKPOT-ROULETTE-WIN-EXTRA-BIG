// 🧓🔥🛸 Life around the roulette table, in 3D:
// - Grandma walks over after three losses in a row and minds some of your chips until tomorrow
// - three wins in a row and you're ON FIRE: the wheel's rim burns and spins earn ×1.5 XP
//   (two, if you've got the 🔥 Hot Streak card)
// - once in a blue moon, a UFO beams up a stack of your chips (it's in the terms and conditions)

import * as THREE from 'three';
import { buildAvatar, disposeAvatar, DEFAULT_LOOK } from './avatar.js';
import * as powerups from './powerups.js';
import { acted, paidOut } from './cardfx3d.js';
import { cookie, often } from './worldcards.js';

const today = () => new Date().toDateString();
const FRONT_Z = 3.3; // the strip of felt between the wheel and you (the courier walks it too)
const G_START = new THREE.Vector3(13, 0.8, FRONT_Z);
const G_STOP = new THREE.Vector3(3.2, 0.8, FRONT_Z);
const UFO_CHANCE = 0.02; // per losing-or-winning spin, after the first few
const UFO_SPOT = new THREE.Vector3(6.0, -0.42, -1.2); // the open felt right of the wheel

function buildGrandma() {
  const g = buildAvatar({ ...DEFAULT_LOOK, skin: '#f1c27d', hair: 'bun', hairColor: '#d9d9d9', face: 'grin', top: 'bathrobe', shirt: '#b8a0d8', glasses: 'monocle', build: 'slim' });
  // a handbag, for the chips
  const bag = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.34, 0.16), new THREE.MeshStandardMaterial({ color: 0x7a2a4a, roughness: 0.5 }));
  bag.position.set(0, -1.15, 0.1);
  g.armL.g.add(bag);
  g.armL.grip = true;
  g.root.scale.setScalar(0.72);
  return g;
}

function buildUfo() {
  const g = new THREE.Group();
  const metal = new THREE.MeshStandardMaterial({ color: 0xc8d0da, metalness: 1, roughness: 0.25 });
  const disc = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), metal);
  disc.scale.set(1.6, 0.28, 1.6);
  g.add(disc);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.62, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshPhysicalMaterial({ color: 0x9fffd0, transmission: 0.6, roughness: 0.05, transparent: true, opacity: 0.7 }));
  dome.position.y = 0.18;
  g.add(dome);
  // a little green passenger, waving
  const alien = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 12), new THREE.MeshStandardMaterial({ color: 0x5ee08f, roughness: 0.4 }));
  alien.position.y = 0.42;
  g.add(alien);
  const lights = [];
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const l = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffd23f }));
    l.position.set(Math.cos(a) * 1.5, -0.02, Math.sin(a) * 1.5);
    g.add(l);
    lights.push(l);
  }
  // the tractor beam: a soft green cone down to the felt
  const beam = new THREE.Mesh(
    new THREE.ConeGeometry(1.3, 1, 32, 1, true),
    new THREE.MeshBasicMaterial({ color: 0x7dffb0, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })
  );
  g.add(beam);
  g.userData = { lights, beam };
  return g;
}

function chipStack(n = 7) {
  const g = new THREE.Group();
  const cols = [0xd62b2b, 0x1f9d4c, 0x161616, 0x7b3fbf, 0xe8a321];
  for (let i = 0; i < n; i++) {
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.06, 24), new THREE.MeshStandardMaterial({ color: cols[i % cols.length], roughness: 0.45 }));
    c.position.y = 0.03 + i * 0.065;
    g.add(c);
  }
  return g;
}

// flickering flames around the wheel's rim, while you're on fire: 48 of them, one draw (they flicker
// on the GPU), with a whoosh up when it catches
const FLAMES = 48;
function buildFire() {
  const pos = new Float32Array(FLAMES * 3);
  const phase = new Float32Array(FLAMES);
  for (let i = 0; i < FLAMES; i++) {
    const a = (i / FLAMES) * Math.PI * 2;
    pos.set([Math.cos(a) * 4.45, 0.95, Math.sin(a) * 4.45], i * 3);
    phase[i] = Math.random() * 10;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('phase', new THREE.BufferAttribute(phase, 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 }, boost: { value: 0 }, scale: { value: 500 } },
    vertexShader: /* glsl */ `
      attribute float phase;
      uniform float time, boost, scale;
      varying float vF;
      void main() {
        float f = 0.7 + sin(time * 13.0 + phase) * 0.3;
        vF = f;
        vec3 p = position;
        p.y += f * 0.22 + boost * 0.5;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = (0.9 + boost * 1.4) * f * scale / -mv.z;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      varying float vF;
      void main() {
        // a teardrop: narrow at the top, a white-hot core low down
        vec2 q = gl_PointCoord - vec2(0.5, 0.62);
        q.x *= 1.5 + (0.5 - gl_PointCoord.y) * 1.4;
        float d = length(q) * 2.2;
        float a = smoothstep(1.0, 0.1, d);
        vec3 c = mix(vec3(1.0, 0.16, 0.0), vec3(1.0, 0.67, 0.16), smoothstep(1.0, 0.4, d));
        c = mix(c, vec3(1.0, 1.0, 0.8), smoothstep(0.4, 0.0, d));
        gl_FragColor = vec4(c * a * vF, a);
        #include <colorspace_fragment>
      }`,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    transparent: true,
  });
  const fire = new THREE.Points(geo, mat);
  fire.frustumCulled = false;
  fire.visible = false;
  return fire;
}

/**
 * @param wheel      the roulette wheel (scene, camera, per-frame hook)
 * @param take(amount, point)  chips leave your rack, flying to a point on screen
 * @param give(amount, point)  chips come back to your rack
 * @param onUfo(amount)      a close encounter (for the trophy, and the morning paper)
 * @param onGrandma(amount)  Grandma minded some chips (the morning paper wants to know)
 * @param board    the LED board by the wheel (props3d.js): YOU'RE ON FIRE goes up there
 * @param warm(obj)  compile something's shaders in the background (props3d.js)
 */
export function createTableLife({ wheel, store, toast, sound, getBalance, take, give, onUfo, onGrandma, board = null, warm = null }) {
  const tmp = new THREE.Vector3();
  const screen = (obj, yUp) => {
    obj.getWorldPosition(tmp);
    tmp.y += yUp;
    tmp.project(wheel.camera);
    const r = wheel.renderer.domElement.getBoundingClientRect();
    return { x: r.left + ((tmp.x + 1) / 2) * r.width, y: r.top + ((1 - tmp.y) / 2) * r.height };
  };

  let losses = 0;
  let wins = 0;
  let burning = false; // you're ON FIRE
  let spins = 0;
  let gran = null; // { a, phase, t }
  let ufo = null; // { g, stack, phase, t, amount }
  const fire = buildFire();
  // compiled now, while nobody's on fire, then hidden till somebody is
  (warm?.(fire) || Promise.resolve()).then(() => (fire.visible = burning));
  wheel.scene.add(fire);
  let boost = 0;

  // Grandma gives back what she minded yesterday: when you come back tomorrow, or at the stroke of
  // midnight if you never went to bed (she checks the clock now and then, and when you come back to the tab)
  function giveBack() {
    const held = store.get('fr.grandma', null);
    if (!held?.amount || held.date === today() || !powerups.deck()) return;
    store.set('fr.grandma', { amount: 0, date: held.date }); // (before the chips fly: she only pays once)
    const more = powerups.money(Math.round(held.amount * (powerups.fx('cookies')?.more ?? 0)), 'cookies');
    give(held.amount + more, { x: innerWidth - 80, y: 90 });
    if (powerups.has('cookies')) {
      paidOut('cookies', more, { line: 'Interest. And a cookie' });
      cookie();
    }
    toast(`👵 Grandma kept your ${'$' + held.amount.toLocaleString('en-US')} safe overnight. Here it is. (And a cookie. 🍪)`);
  }
  setTimeout(giveBack, 2500);
  setInterval(giveBack, 30000);
  document.addEventListener('visibilitychange', () => document.hidden || setTimeout(giveBack, 1500));

  function grandmaVisit() {
    const minded = store.get('fr.grandma', null);
    if (gran || minded?.date === today()) return; // once a day is plenty
    const amount = Math.min(500, Math.floor(getBalance() * 0.2));
    if (amount < 5) return;
    const a = buildGrandma();
    a.root.position.copy(G_START);
    wheel.scene.add(a.root);
    gran = { a, phase: 'in', t: 0, amount };
  }

  // while it lasts, the board keeps count
  const streak = () => burning && board?.show('fire-on', { top: '🔥 ON FIRE', big: `${wins} IN A ROW`, sub: '×1.5 XP on every spin till you lose', color: '#ff8a1c', bg: '#140400' }, 2);
  function onFire(on, early = false) {
    fire.visible = on;
    if (!on) return board?.hide('fire'), board?.hide('fire-on');
    // the rim goes up with a whoosh, and the board by the wheel shouts it
    boost = 1.2;
    if (early) acted('hotstreak', { line: "Two in a row. You're ON FIRE", from: new THREE.Vector3(0, 1.2, 4.45) });
    toast("🔥 YOU'RE ON FIRE! The wheel's rim is burning. ×1.5 XP while it lasts.");
    board?.show('fire', { top: '🔥🔥🔥 THE ANNOUNCER SAYS 🔥🔥🔥', big: "YOU'RE ON FIRE!", sub: '×1.5 XP while it lasts', color: '#ffb020', bg: '#1a0600', flash: true }, 5, 2600);
    setTimeout(streak, 2600);
    [392, 523, 659, 784].forEach((f, i) => sound.blip(f, 0.16, 'square', 0.07, i * 0.09));
  }

  function ufoVisit() {
    const amount = Math.min(250, Math.floor(getBalance() * 0.05) + 10);
    if (ufo || getBalance() < 50) return;
    const g = buildUfo();
    g.position.set(UFO_SPOT.x - 14, 12, UFO_SPOT.z - 6);
    wheel.scene.add(g);
    const stack = chipStack();
    stack.position.copy(UFO_SPOT);
    wheel.scene.add(stack);
    ufo = { g, stack, phase: 'in', t: 0, amount };
    for (let i = 0; i < 6; i++) sound.blip(300 + i * 140, 0.25, 'sine', 0.05, i * 0.12); // wooo-ooo
  }

  /** After every roulette spin. */
  function onSpin(net) {
    spins++;
    if (net < 0) {
      losses++;
      if (burning) setTimeout(() => toast("🧯 …and the fire's out."), 1800);
      wins = 0;
      burning = false;
      onFire(false);
      if (losses >= 3) setTimeout(grandmaVisit, 2200);
    } else if (net > 0) {
      wins++;
      losses = 0;
      const early = wins < 3; // (🔥 the card: two will do)
      if (!burning && wins >= (powerups.fx('hotstreak')?.wins ?? 3)) {
        burning = true;
        setTimeout(() => burning && onFire(true, early), 1600);
      } else if (burning) setTimeout(streak, 1600);
    }
    if (spins > 5 && Math.random() < UFO_CHANCE * often()) setTimeout(ufoVisit, 2600);
  }

  wheel.onFrame((dt, t) => {
    // 🔥
    if (fire.visible) {
      const u = fire.material.uniforms;
      u.time.value = t;
      u.boost.value = boost = Math.max(0, boost - dt * 0.9);
      // a flame's size in pixels, for this canvas and lens
      u.scale.value = wheel.renderer.domElement.height / (2 * Math.tan(THREE.MathUtils.degToRad(wheel.camera.fov) / 2));
    }

    // 👵
    if (gran) {
      gran.t += dt;
      const { a } = gran;
      const p = a.root.position;
      let walking = true;
      if (gran.phase === 'in') {
        const k = Math.min(1, gran.t / 3.6);
        p.lerpVectors(G_START, G_STOP, k);
        if (k >= 1) {
          gran.phase = 'talk';
          gran.t = 0;
          const said = gran.amount;
          toast(`👵 Grandma: "Three in a row? That's enough, dear. I'll mind ${'$' + said.toLocaleString('en-US')} of this until tomorrow."`);
          if (take(said, screen(a.root, 1.4))) {
            store.set('fr.grandma', { amount: said, date: today() });
            onGrandma?.(said);
          }
        }
      } else if (gran.phase === 'talk') {
        walking = false;
        if (gran.t > 2.6) {
          gran.phase = 'out';
          gran.t = 0;
        }
      } else {
        const k = Math.min(1, gran.t / 4);
        p.lerpVectors(G_STOP, G_START, k);
        if (k >= 1) {
          wheel.scene.remove(a.root);
          disposeAvatar(a);
          gran = null;
        }
      }
      if (gran) {
        const stride = walking ? Math.sin(t * 6) * 0.35 : 0; // a slower shuffle
        a.legs[0].rotation.x = stride;
        a.legs[1].rotation.x = -stride;
        a.body.position.y = walking ? Math.abs(Math.sin(t * 6)) * 0.05 : 0;
        a.root.rotation.y = !walking ? 0 : gran.phase === 'in' ? -Math.PI / 2 : Math.PI / 2;
        // a wagging finger while she talks
        a.armR.g.rotation.set(walking ? -stride * 0.5 : -2.2 + Math.sin(t * 9) * 0.25, 0, 0.1);
      }
    }

    // 🛸
    if (ufo) {
      ufo.t += dt;
      const { g, stack } = ufo;
      const { lights, beam } = g.userData;
      lights.forEach((l, i) => l.material.color.setHSL((t * 0.8 + i / 10) % 1, 1, 0.6));
      g.rotation.y += dt * 2;
      const hover = new THREE.Vector3(UFO_SPOT.x, 2.0, UFO_SPOT.z);
      if (ufo.phase === 'in') {
        const k = Math.min(1, ufo.t / 2.2);
        g.position.lerpVectors(new THREE.Vector3(UFO_SPOT.x - 14, 12, UFO_SPOT.z - 6), hover, 1 - Math.pow(1 - k, 3));
        if (k >= 1) {
          ufo.phase = 'beam';
          ufo.t = 0;
        }
      } else if (ufo.phase === 'beam') {
        const k = Math.min(1, ufo.t / 2.4);
        const h = hover.y - UFO_SPOT.y;
        beam.material.opacity = Math.min(0.35, k * 1.5) * (0.8 + Math.sin(t * 20) * 0.2);
        beam.scale.set(1, h, 1);
        beam.position.y = -h / 2;
        stack.position.y = UFO_SPOT.y + k * k * (h - 0.3);
        stack.rotation.y += dt * 4;
        if (k >= 1) {
          ufo.phase = 'out';
          ufo.t = 0;
          wheel.scene.remove(stack);
          stack.traverse((o) => (o.geometry?.dispose(), o.material?.dispose()));
          if (take(ufo.amount, screen(g, 0))) {
            toast(`🛸 A UFO beamed up ${'$' + ufo.amount.toLocaleString('en-US')} of your chips. It's in the terms and conditions.`);
            onUfo?.(ufo.amount);
          }
          sound.blip(900, 0.5, 'sine', 0.06);
        }
      } else {
        beam.material.opacity = Math.max(0, beam.material.opacity - dt);
        const k = Math.min(1, ufo.t / 1.2);
        g.position.lerpVectors(hover, new THREE.Vector3(UFO_SPOT.x + 20, 16, UFO_SPOT.z - 10), k * k);
        if (k >= 1) {
          wheel.scene.remove(g);
          g.traverse((o) => (o.geometry?.dispose(), o.material?.dispose()));
          ufo = null;
        }
      }
    }
  });

  return {
    onSpin,
    /** ×1.5 XP while you're on fire */
    xpMult: () => (burning ? 1.5 : 1),
  };
}
