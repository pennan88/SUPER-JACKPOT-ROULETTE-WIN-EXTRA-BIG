import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildScenery } from './scenery.js';
import { FirstPerson } from './fpcontrols.js';
import { inWorld, renderWorld, setBaseFov, roomEnv } from './world.js';
import { finish, takeSky } from './decor3d.js';
import { patient } from './compile.js';
import { hallLight } from './shadows3d.js';
import { startDial } from './quality.js';
import {
  N, STEP, TAU, R_IN, R_POCKET, R_OUT, R_REST, DISC_Y, BALL_R, APRON, surfaceY,
  FRET_H, FRET_T, DIAMONDS, DIAMOND_R, DIAMOND_LONG, DIAMOND_SHORT, DIAMOND_H, DIAMOND_LIFT,
  FPS, LAUNCH_T, wheelPhase, planner,
} from './ballphysics.js';

// European single-zero wheel order, clockwise when viewed from above.
export const WHEEL_ORDER = [
  0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10,
  5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26,
];
export const RED = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
export const colorOf = (n) => (n === 0 ? 'green' : RED.has(n) ? 'red' : 'black');

// Angle convention: local angle θ maps to (r cosθ, y, -r sinθ); rotating the wheel
// group by φ around Y moves that point to world angle θ + φ.
const polar = (r, a, y = 0) => new THREE.Vector3(r * Math.cos(a), y, -r * Math.sin(a));
const wrapPi = (a) => a - TAU * Math.round(a / TAU);

// 🪵 The wheel's veneer: uvs for a lathed piece, in repeats of the walnut (its grain runs along u).
/** Round a rim: the grain follows it round, `tile` units a repeat (a whole number of them: no seam). */
const veneerRound = (geo, tile) => {
  const { points, segments } = geo.parameters;
  const run = [0]; // how far along the profile each point is
  for (let j = 1; j < points.length; j++) run.push(run[j - 1] + points[j].distanceTo(points[j - 1]));
  const n = Math.max(1, Math.round((TAU * points[points.length - 1].x) / tile));
  const uv = geo.attributes.uv;
  for (let i = 0; i <= segments; i++) for (let j = 0; j < points.length; j++) uv.setXY(i * points.length + j, (i / segments) * n, run[j] / tile);
  return geo;
};
/** Inside out: a lathe whose profile runs outwards faces down. This turns its good side up (so the
 *  wheel's woods needn't be two-sided, which is a shader of its own: they share the panelling's). */
const inOut = (geo) => {
  const { array } = geo.index;
  for (let i = 0; i < array.length; i += 3) [array[i], array[i + 1]] = [array[i + 1], array[i]];
  const n = geo.attributes.normal;
  for (let i = 0; i < n.array.length; i++) n.array[i] *= -1;
  return geo;
};
/** A sunburst: `leaves` wedges, the grain running out from the middle, each one its neighbour's
 *  mirror image (book-matched, as a cabinet maker would). An even number, that divides the segments. */
const veneerBurst = (geo, tile, leaves) => {
  const { points, segments } = geo.parameters;
  const uv = geo.attributes.uv;
  for (let i = 0; i <= segments; i++) {
    const t = ((i / segments) * leaves) / 2;
    const a = Math.abs(t - Math.round(t)) * 2 * (TAU / leaves); // (from the seam it's folded at)
    for (let j = 0; j < points.length; j++) uv.setXY(i * points.length + j, (points[j].x * Math.cos(a)) / tile, (points[j].x * Math.sin(a)) / tile + 0.32);
  }
  return geo;
};

export class RouletteWheel {
  constructor(container, { onTick, onRoll, onClack } = {}) {
    this.container = container;
    this.onTick = onTick || (() => {});
    this.onRoll = onRoll || (() => {}); // (speed 0..1, trackPos 0..1) every frame while spinning
    this.onClack = onClack || (() => {}); // ball hits a deflector on the way down

    const renderer = (this.renderer = patient(new THREE.WebGLRenderer({ antialias: true, alpha: true })));
    // (the whole casino goes through this one canvas: past 1.5× the extra pixels cost more than they show)
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    container.appendChild(renderer.domElement);
    startDial(renderer.getContext()); // (how much of the fancy light this computer gets, before anybody asks)

    this.scene = new THREE.Scene();
    // the casino's one reflection map (the rooms share it), lit by its HDRI (if that's late, a studio's
    // lamps, till decor3d.js dressed() behind the curtain)
    this.scene.environment = roomEnv(renderer, () => takeSky() ?? new RoomEnvironment());

    this.camera = new THREE.PerspectiveCamera(70, 1, 0.1, 1400); // (all the way down the Strip: strip3d.js)

    this.addLights();
    this.build();
    this.scenery = buildScenery(this.scene, renderer);

    // 🚶 you, standing at the near end of the table, looking down the felt at the wheel
    this.fp = new FirstPerson(this.camera, renderer.domElement, {
      start: new THREE.Vector3(0, 0, 17.2),
      yaw: 0,
      pitch: -0.62,
      colliders: this.scenery.colliders,
      bounds: 0, // the casino's walls (hall3d.js) keep you in
    });

    this.phi = 0;            // wheel rotation
    this.idleOmega = 0.3;    // wheel idle speed (rad/s)
    this.omega = this.idleOmega;
    this.ballRel = 0;        // ball angle relative to the wheel while resting in a pocket
    this.anim = null;
    this.spinNo = 0;         // the latest spin asked for (an older one still being planned gets dropped)
    this.startPlanner();

    new ResizeObserver(() => this.resize()).observe(container);
    this.resize();

    this.hooks = [];
    this.clock = new THREE.Clock();
    renderer.setAnimationLoop(() => this.frame());
  }

  addLights() {
    // the whole floor lit warm (a casino's never dark: the downlights and the hoods do the rest)
    this.scene.add(new THREE.HemisphereLight(0xfff0dc, 0x2a1408, 0.9));
    const key = new THREE.DirectionalLight(0xffffff, 2.4);
    // over the whole table now: the wheel and the betting layout in front of you
    key.position.set(3, 14, 9);
    key.target.position.set(0, -0.4, 4);
    this.scene.add(key.target);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    const s = key.shadow.camera;
    s.left = s.bottom = -14;
    s.right = s.top = 14;
    s.near = 1;
    s.far = 40;
    key.shadow.bias = -0.0005;
    this.scene.add(key);
    hallLight(this.scene, this.renderer, key, () => this.fp); // (its soft edges, and the rest of the floor's shadows: shadows3d.js)
    const warm = new THREE.PointLight(0xffb86b, 18, 20);
    warm.position.set(-5, 4, -3);
    this.scene.add(warm);
    // Gold burst light used by flash() on wins
    this.glow = new THREE.PointLight(0xffc24a, 0, 14, 1.5);
    this.glow.position.set(0, 3, 0);
    this.scene.add(this.glow);
  }

  build() {
    const gold = new THREE.MeshStandardMaterial({ color: 0xd9ab52, metalness: 1, roughness: 0.25 });
    const chrome = new THREE.MeshStandardMaterial({ color: 0xe8e8e8, metalness: 1, roughness: 0.18 });
    // french-polished walnut (decor3d.js: the scan), darkest in the bowl, where the ball runs; the
    // rim and the cone a shade redder and lighter. (color: over the scan, linear)
    const woodDark = finish('wood', { rough: 0.24, color: [0.9, 0.85, 0.8] });
    const woodRim = finish('wood', { rough: 0.22, color: [1.9, 1.7, 1.5] });
    const woodCone = finish('wood', { rough: 0.24, color: [2.4, 2.1, 1.7] });

    // Static bowl: sloped apron (ball track) + wooden rim
    const lathe = (pts, mat) => {
      const m = new THREE.Mesh(
        inOut(veneerRound(new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), 160), 5)),
        mat
      );
      mat.normalScale.negate(); // (turned inside out, its bumps would be dents)
      mat.shadowSide = THREE.DoubleSide; // (thin as veneer: it casts from both sides)
      m.castShadow = m.receiveShadow = true;
      this.scene.add(m);
      return m;
    };
    lathe([[3.38, -0.42], [3.38, DISC_Y], ...APRON, [4.03, 0.44], [4.06, 0.64]], woodDark);
    lathe([[4.06, 0.64], [4.3, 0.7], [4.62, 0.62], [4.74, 0.4], [4.74, -0.42]], woodRim);
    const rimTrim = new THREE.Mesh(new THREE.TorusGeometry(4.3, 0.03, 12, 160), gold);
    rimTrim.rotation.x = -Math.PI / 2;
    rimTrim.position.y = 0.705;
    this.scene.add(rimTrim);

    // Diamond deflectors on the apron
    for (const { a, radial } of DIAMONDS) {
      const d = new THREE.Mesh(new THREE.OctahedronGeometry(1, 0), gold);
      d.position.copy(polar(DIAMOND_R, a, surfaceY(DIAMOND_R) + DIAMOND_LIFT));
      d.scale.set(radial ? DIAMOND_LONG : DIAMOND_SHORT, DIAMOND_H, radial ? DIAMOND_SHORT : DIAMOND_LONG);
      d.rotation.y = a;
      d.castShadow = true;
      this.scene.add(d);
    }

    // Rotating wheel
    const wheel = (this.wheel = new THREE.Group());
    this.scene.add(wheel);

    const base = new THREE.Mesh(new THREE.CylinderGeometry(R_OUT, 3.2, 0.42, 128), woodDark);
    base.position.y = DISC_Y - 0.212;
    wheel.add(base);

    const disc = new THREE.Mesh(
      new THREE.RingGeometry(R_IN, R_OUT, 148, 1),
      new THREE.MeshStandardMaterial({ map: this.makeDiscTexture(), roughness: 0.35, metalness: 0.1 })
    );
    disc.rotation.x = -Math.PI / 2;
    disc.position.y = DISC_Y;
    disc.receiveShadow = true;
    wheel.add(disc);

    for (const [r, t] of [[R_POCKET, 0.012], [R_OUT, 0.03], [R_IN, 0.03]]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(r, t, 10, 160), gold);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = DISC_Y + 0.005;
      wheel.add(ring);
    }

    // Frets between pockets
    const fretGeo = new THREE.BoxGeometry(R_POCKET - R_IN, FRET_H, FRET_T);
    for (let i = 0; i < N; i++) {
      const a = i * STEP + STEP / 2;
      const f = new THREE.Mesh(fretGeo, chrome);
      f.position.copy(polar((R_IN + R_POCKET) / 2, a, DISC_Y + FRET_H / 2));
      f.rotation.y = a;
      f.castShadow = true;
      wheel.add(f);
    }

    // Centre cone
    const cone = new THREE.Mesh(
      veneerBurst(
        new THREE.LatheGeometry(
          [[2.2, DISC_Y], [2.12, 0.1], [1.6, 0.3], [0.9, 0.45], [0.35, 0.5], [0, 0.5]].map(
            ([x, y]) => new THREE.Vector2(x, y)
          ),
          128
        ),
        3.4,
        16
      ),
      woodCone
    );
    cone.castShadow = cone.receiveShadow = true;
    wheel.add(cone);

    // Turret
    const turret = new THREE.Group();
    const add = (geo, y, mat = gold) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.y = y;
      m.castShadow = true;
      turret.add(m);
      return m;
    };
    add(new THREE.CylinderGeometry(0.3, 0.38, 0.22, 48), 0.6);
    add(new THREE.CylinderGeometry(0.07, 0.07, 0.9, 24), 0.95);
    add(new THREE.SphereGeometry(0.15, 32, 16), 1.42);
    for (let k = 0; k < 2; k++) {
      const arm = add(new THREE.CylinderGeometry(0.035, 0.035, 1.7, 16), 0.9);
      arm.rotation.z = Math.PI / 2;
      arm.rotation.y = k * (Math.PI / 2);
    }
    for (let k = 0; k < 4; k++) {
      const knob = add(new THREE.SphereGeometry(0.07, 24, 12), 0.9);
      knob.position.x = Math.cos((k * Math.PI) / 2) * 0.85;
      knob.position.z = Math.sin((k * Math.PI) / 2) * 0.85;
    }
    wheel.add(turret);

    // Ball
    this.ball = new THREE.Mesh(
      new THREE.SphereGeometry(BALL_R, 32, 16),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.12, metalness: 0.05 })
    );
    this.ball.castShadow = true;
    this.scene.add(this.ball);

    // 🐔 Chicken mode (from the store): a tiny rubber chicken, ball-sized, rides the ball's path
    const yellow = new THREE.MeshStandardMaterial({ color: 0xffd23f, roughness: 0.35 });
    const chick = (this.chicken = new THREE.Group());
    const part = (geo, mat, y, z) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(0, y, z);
      m.castShadow = true;
      chick.add(m);
      return m;
    };
    part(new THREE.SphereGeometry(BALL_R, 16, 12), yellow, 0, 0).scale.set(1, 0.85, 1.25);
    part(new THREE.SphereGeometry(BALL_R * 0.55, 12, 10), yellow, BALL_R * 0.8, BALL_R * 0.75);
    part(new THREE.ConeGeometry(BALL_R * 0.2, BALL_R * 0.5, 8), new THREE.MeshStandardMaterial({ color: 0xff7a1a }), BALL_R * 0.75, BALL_R * 1.4).rotation.x = Math.PI / 2;
    chick.visible = false;
    this.scene.add(chick);
  }

  /** 🐔 Swap the ball for the rubber chicken (or back). Looks only: the path and the result don't change. */
  setChicken(on) {
    this.ball.visible = !on;
    this.chicken.visible = on;
  }

  /** 🌕 A solid gold ball (a power-up, roulettecards.js), or the usual one. Looks only, like the chicken. */
  setGolden(on) {
    const m = this.ball.material;
    m.color.set(on ? 0xffb827 : 0xffffff);
    m.metalness = on ? 1 : 0.05;
    m.roughness = on ? 0.16 : 0.12;
    m.emissive.set(on ? 0x7a4200 : 0x000000);
    this.golden = on;
  }

  /**
   * ⏪ The last spin again, backwards: the ball climbs out of its pocket, up the bowl and round the
   * track the wrong way, and the wheel turns back with it. Resolves when it's where it started from.
   * False if there's no spin to run back. (A new spin cuts it short.)
   */
  rewind(ms = 3000) {
    const plan = this.lastPlan;
    if (!plan || this.anim) return Promise.resolve(false);
    this.lastPlan = null;
    // (the wheel's idled on since: it goes back from where it is now)
    const turn = this.phi - wheelPhase(plan, plan.T).phi;
    return new Promise((resolve) => {
      this.back = { plan, turn, start: performance.now(), ms, ev: plan.events.length, resolve };
    });
  }
  endRewind() {
    const b = this.back;
    if (!b) return;
    this.back = null;
    this.ballRel = b.plan.frames[0];
    this.omega = this.idleOmega;
    this.onRoll(0, 0);
    b.resolve(true);
  }

  makeDiscTexture() {
    const S = 2048;
    const c = document.createElement('canvas');
    c.width = c.height = S;
    const g = c.getContext('2d');
    const cx = S / 2;
    const k = S / 2 / R_OUT;
    const fill = { red: '#b3121f', black: '#161616', green: '#0e7a3a' };

    // Canvas y points down, so local angle θ is drawn at canvas angle -θ.
    const sector = (r0, r1, a0, a1) => {
      g.beginPath();
      g.arc(cx, cx, r1 * k, -a0, -a1, true);
      g.arc(cx, cx, r0 * k, -a1, -a0, false);
      g.closePath();
    };

    WHEEL_ORDER.forEach((n, i) => {
      const a0 = i * STEP - STEP / 2;
      const a1 = a0 + STEP;
      sector(R_IN, R_OUT, a0, a1);
      g.fillStyle = fill[colorOf(n)];
      g.fill();
    });

    // Darken pockets so they read as recessed
    const grad = g.createRadialGradient(cx, cx, R_IN * k, cx, cx, R_POCKET * k);
    grad.addColorStop(0, 'rgba(0,0,0,0.45)');
    grad.addColorStop(0.5, 'rgba(0,0,0,0.15)');
    grad.addColorStop(1, 'rgba(0,0,0,0.35)');
    g.beginPath();
    g.arc(cx, cx, R_POCKET * k, 0, TAU);
    g.arc(cx, cx, R_IN * k, 0, TAU, true);
    g.fillStyle = grad;
    g.fill();

    // Gold dividers on the number ring
    g.strokeStyle = '#d9ab52';
    g.lineWidth = 4;
    for (let i = 0; i < N; i++) {
      const a = i * STEP + STEP / 2;
      g.beginPath();
      g.moveTo(cx + R_POCKET * k * Math.cos(a), cx - R_POCKET * k * Math.sin(a));
      g.lineTo(cx + R_OUT * k * Math.cos(a), cx - R_OUT * k * Math.sin(a));
      g.stroke();
    }

    // Numbers, top of glyph pointing outward
    g.fillStyle = '#fff';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = 'bold 78px Georgia, "Times New Roman", serif';
    WHEEL_ORDER.forEach((n, i) => {
      const a = i * STEP;
      const r = (R_POCKET + R_OUT) / 2;
      g.save();
      g.translate(cx + r * k * Math.cos(a), cx - r * k * Math.sin(a));
      g.rotate(Math.PI / 2 - a);
      g.fillText(String(n), 0, 4);
      g.restore();
    });

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
    return tex;
  }

  resize() {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h);
    const aspect = w / h;
    this.camera.aspect = aspect;
    // On narrow screens keep the side-to-side view instead (you still see both ends of the layout)
    const half = THREE.MathUtils.degToRad(35);
    this.camera.fov = aspect < 1.3 ? Math.min(100, THREE.MathUtils.radToDeg(2 * Math.atan((Math.tan(half) * 1.3) / aspect))) : 70;
    this.camera.updateProjectionMatrix();
    setBaseFov(this.camera.fov);
  }

  /** The spot on the felt under a screen point (or just in front of you, if there's no felt there). */
  screenToTable(x, y) {
    const r = this.renderer.domElement.getBoundingClientRect();
    if (!r.width) return this.overShoulder();
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1), this.camera);
    const hit = ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0.32), new THREE.Vector3());
    if (!hit || hit.distanceTo(this.camera.position) > 45) return this.overShoulder();
    return hit;
  }

  /** A point low in front of you, just off to the right: where chips come from when it's not on screen. */
  overShoulder() {
    const c = this.camera;
    const p = new THREE.Vector3(0.9, -1.1, -2.2).applyQuaternion(c.quaternion).add(c.position);
    return p;
  }

  /** Run fn(dt, t) every frame, for things living in this scene (hello, Dave). */
  onFrame(fn) {
    this.hooks.push(fn);
  }

  /** Stop rendering (e.g. while you are over at the slots). */
  pause() {
    this.renderer.setAnimationLoop(null);
  }
  resume() {
    this.clock.getDelta();
    this.renderer.setAnimationLoop(() => this.frame());
  }

  /** Gold light pulse + a little extra wheel spin to celebrate a win. */
  flash(level = 0) {
    this.glow.intensity = 40 + level * 45;
    this.omega += 0.8 + level * 0.8;
  }

  // 🎱 The ball's runs are worked out in a worker (ballworker.js), so the hunt for one never holds
  // up a frame. If the worker can't start, the same hunt runs here in thin slices between frames.
  startPlanner() {
    this.plans = new Map(); // id -> { opts, done }
    this.planNo = 0;
    try {
      const w = new Worker(new URL('./ballworker.js', import.meta.url), { type: 'module' });
      w.onmessage = ({ data }) => {
        const p = this.plans.get(data.id);
        if (!p) return;
        this.plans.delete(data.id);
        p.done(data.plan);
      };
      w.onerror = (e) => {
        e.preventDefault();
        this.noWorker();
      };
      this.worker = w;
    } catch {
      this.worker = null;
    }
  }

  noWorker() {
    this.worker?.terminate();
    this.worker = null;
    for (const id of this.plans.keys()) this.planHere(id);
  }

  /** A run for planner(opts), when it's ready. A newer request drops this one (it resolves null). */
  planRun(opts) {
    for (const p of this.plans.values()) p.done(null);
    this.plans.clear();
    const id = ++this.planNo;
    return new Promise((done) => {
      this.plans.set(id, { opts, done });
      if (this.worker) this.worker.postMessage({ id, opts });
      else this.planHere(id);
    });
  }

  planHere(id) {
    const p = this.plans.get(id);
    const step = planner(p.opts);
    const slice = () => {
      if (this.plans.get(id) !== p) return; // (a newer spin took over)
      const plan = step(6); // a few runs at a time: never a long frame
      if (plan === undefined) return setTimeout(slice);
      this.plans.delete(id);
      p.done(plan);
    };
    slice();
  }

  /**
   * Spin and land on `target`. The ball's whole run is simulated up front (in a worker, see
   * ballphysics.js) and then played back. Resolves with the pocket it settled in, which is always
   * `target`: if no run ends there within budgetMs, the closest one gets nudged onto it.
   * lateMs: the ball went that long ago (a shared spin you heard about late): the run picks up
   * there, but always leaves a moment of it to see. quiet: () => true while it shouldn't be heard
   * (the room's ball, and you're in another room).
   */
  spin(target, budgetMs, lateMs = 0, quiet = null) {
    const my = ++this.spinNo;
    this.endRewind();
    // a ball still rolling from an older spin keeps rolling until this one's ready, but it won't land
    if (this.anim) this.anim.resolve = () => {};
    const opts = {
      pocket: WHEEL_ORDER.indexOf(target),
      phi0: this.phi,
      idle: this.idleOmega,
      rel0: ((this.ballRel % TAU) + TAU) % TAU,
    };
    if (budgetMs) opts.budgetMs = budgetMs;
    if (this.squeeze) opts.budgetMs = this.squeeze = 0; // (casino.ball.squeeze(): no time to hunt at all)
    const asked = performance.now();
    return new Promise((resolve) => {
      this.planRun(opts).then((plan) => {
        if (my !== this.spinNo) return; // (a newer spin took the wheel: this one never lands)
        if (!plan) return resolve(target);
        plan.info = { target, nudged: plan.nudge ? Math.round(plan.nudge.d / STEP) : 0, planMs: Math.round(performance.now() - asked), worker: !!this.worker };
        const skip = Math.max(0, Math.min(lateMs / 1000 || 0, plan.T - 1.5)) * 1000;
        // the wheel idled on while the run was worked out: the launch soaks up that little bit, so
        // nothing jumps (a late ball jumps to where it's got to anyway)
        const lag = skip ? 0 : wrapPi(this.phi - plan.phi0);
        this.anim = { plan, start: performance.now() - skip, ev: 0, resolve, quiet, lag };
      });
    });
  }

  frame() {
    const dt = Math.min(this.clock.getDelta(), 0.05);
    this.glow.intensity *= Math.exp(-dt * 1.4);
    this.scenery.update(this.clock.elapsedTime, dt);

    let rel = this.ballRel;
    let r = R_REST;
    let y = DISC_Y + BALL_R;

    const a = this.anim;
    if (this.back) {
      // ⏪ the same run, from its end to its start: slow, then a blur, then slow
      const b = this.back;
      const u = Math.min((performance.now() - b.start) / b.ms, 1);
      const t = b.plan.T * (1 - u * u * (3 - 2 * u));
      this.phi = wheelPhase(b.plan, t).phi + b.turn;
      const fr = b.plan.frames;
      const f = t * FPS;
      const i = Math.min(Math.floor(f), fr.length / 3 - 2);
      const k = Math.min(f - i, 1);
      [rel, r, y] = [0, 1, 2].map((j) => fr[(i * 3) + j] + (fr[i * 3 + 3 + j] - fr[i * 3 + j]) * k);
      this.onRoll(b.plan.roll[i * 2] * 0.8, b.plan.roll[i * 2 + 1]);
      let clicks = 0;
      while (b.ev > 0 && b.plan.events[b.ev - 1].t >= t) {
        const e = b.plan.events[--b.ev];
        if (++clicks > 2) continue; // (a frame's worth is plenty)
        if (e.type === 'tick') this.onTick(e.v);
        else this.onClack();
      }
      if (u >= 1) this.endRewind();
    } else if (a) {
      const { plan } = a;
      // wall-clock based so a backgrounded tab still finishes on time
      const t = Math.min((performance.now() - a.start) / 1000, plan.T);
      // the wheel follows the same spin-down the simulation used, so the ball lines up
      ({ phi: this.phi, omega: this.omega } = wheelPhase(plan, t));
      if (a.lag && t < LAUNCH_T) {
        const s = t / LAUNCH_T;
        this.phi += a.lag * (1 - s * s * (3 - 2 * s));
      }

      const fr = plan.frames;
      const f = t * FPS;
      const i = Math.min(Math.floor(f), fr.length / 3 - 2);
      const k = Math.min(f - i, 1);
      rel = fr[i * 3] + (fr[i * 3 + 3] - fr[i * 3]) * k;
      r = fr[i * 3 + 1] + (fr[i * 3 + 4] - fr[i * 3 + 1]) * k;
      y = fr[i * 3 + 2] + (fr[i * 3 + 5] - fr[i * 3 + 2]) * k;
      // roll speed and track position for the audio: bright on the outer track, duller down the apron
      const ro = plan.roll;
      const hush = !!a.quiet?.();
      if (hush) this.onRoll(0, 0);
      else this.onRoll(ro[i * 2] + (ro[i * 2 + 2] - ro[i * 2]) * k, ro[i * 2 + 1] + (ro[i * 2 + 3] - ro[i * 2 + 1]) * k);

      // knocks against frets and diamonds; skip ones long gone (the tab was hidden)
      while (a.ev < plan.events.length && plan.events[a.ev].t <= t) {
        const e = plan.events[a.ev++];
        if (hush || t - e.t > 0.25) continue;
        if (e.type === 'tick') this.onTick(e.v);
        else this.onClack();
      }

      if (t >= plan.T) {
        this.ballRel = rel = plan.endRel;
        this.anim = null;
        this.lastPlan = plan; // (⏪ rewind() runs it backwards)
        this.onRoll(0, 0);
        // (what the last ball did, for casino.ball.last: landed is the pocket it's drawn sitting in)
        this.lastSpin = { ...plan.info, landed: WHEEL_ORDER[((Math.round(rel / STEP) % N) + N) % N] };
        a.resolve(WHEEL_ORDER[plan.pocket]);
      }
    } else {
      this.omega += (this.idleOmega - this.omega) * (1 - Math.exp(-dt * 0.3));
      this.phi += this.omega * dt;
    }
    this.wheel.rotation.y = this.phi;
    this.ball.position.copy(polar(r, this.phi + rel, y));
    if (this.chicken.visible) {
      // beak first, whichever way the ball is going
      const a = this.phi + rel;
      const d = a - (this.chickA ?? a);
      this.chickA = a;
      this.chicken.position.copy(this.ball.position);
      if (Math.abs(d) > 1e-5) this.chicken.rotation.y = d > 0 ? a + Math.PI : a;
    }

    this.fp.update(dt);
    for (const h of this.hooks) h(dt, this.clock.elapsedTime);
    // the whole casino: this hall, and the rooms off it (world.js)
    if (inWorld()) renderWorld(dt);
    else this.renderer.render(this.scene, this.camera);
  }
}
