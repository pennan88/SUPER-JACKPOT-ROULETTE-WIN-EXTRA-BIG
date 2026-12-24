// 🌀 THE BLACKOUT DREAM, in 3D, through your own eyes: you ARE the ball. A purple-gold sky full of
// tumbling chips, cards and dice, a roulette wheel the size of a planet with Grandma's knitting
// needles for frets, and you, rolling round on it (look down: that's you). Dave drifts past as a
// balloon. The waiter walks upside down across the sky and, for once, comes over with a drink.
//
// No canvas of its own: the casino's renderer draws it (world.js takeScreen), and it's built a
// piece at a time (buildNext) with its shaders compiled in the background while you pass out, so
// nothing freezes on the way in. The rolling itself lives in dream-math.js.

import * as THREE from 'three';
import { texFrom } from './kitchen3d.js';
import { buildAvatar, animateAvatar } from './avatar.js';
import { finish } from './decor3d.js';
import { MAPS, welded } from './roomkit.js';
import { blockText } from './letters3d.js';
import { DECK, DECK_SIZE, balloonTail, card, chipClay, chipInlay, cloud, daveBalloon, die, drawDeck, martiniGlass, martiniIn, painted, speech, tray, yarn } from './dreamprops3d.js';
import { ORDER, RED, R_OUT, R_P0, R_P1, R_HUB, BALL, SLICE, OMEGA, heightAt, newDream, step, pocketAt } from './dream-math.js';

const TAU = Math.PI * 2;
const calm = () => document.body.classList.contains('reduce-motion');
const rand = (a, b) => a + Math.random() * (b - a);
const std = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.5, ...extra });
function paint(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  return c;
}

const FALL_S = 4.2;
const EYE = BALL + 0.16; // your eyes: just over the top of you
const LOOK_UP = 1.15;
const LOOK_DOWN = -1.4;
const SKY_TOP = 11; // the ceiling of the sky, where the waiter walks
const WAITER_IN = 5; // seconds into the dream before he comes over
const PASTEL = [0xff9ec8, 0x9ef0d0, 0xc6a8ff, 0xffe28a];
const NONE = [];
const BLANK = new THREE.Scene();
const CHIP_COLOURS = [0xd0203a, 0x1d4fd1, 0x11a64a, 0x111111, 0xe2b14a];

// scratch, so a frame allocates nothing
const o3 = new THREE.Object3D();
const va = new THREE.Vector3();
const vb = new THREE.Vector3();
const v2 = new THREE.Vector2();
const ball0 = new THREE.Vector3();
const hitBall = new THREE.Sphere();

// one of Grandma's: a long steel pin along x, its point at the hub's end, a bead on the other
const needle = (l) => {
  const g = new THREE.LatheGeometry([[0.001, -l / 2], [0.035, -l / 2 + 0.12], [0.08, -l / 2 + 0.34], [0.08, l / 2 - 0.2], [0.13, l / 2 - 0.19], [0.18, l / 2 - 0.1], [0.19, l / 2], [0.15, l / 2 + 0.12], [0.001, l / 2 + 0.17]].map(([x, y]) => new THREE.Vector2(x, y)), 14);
  return g.rotateZ(-Math.PI / 2);
};

export class DreamScene {
  /**
   * @param renderer  the casino's one renderer
   * @param env       the casino's reflection map (the hall's: already made, never a new one)
   * @param look      your character (the waiter borrows your face shape, it's a dream)
   * @param hall      world.js's casino: the dream borrows its eyes' shape and field of view
   */
  constructor(renderer, { env = null, look = {}, hall = null } = {}) {
    this.renderer = renderer;
    this.hall = hall;
    this.calm = calm();
    const s = (this.scene = new THREE.Scene());
    s.environment = env;
    s.fog = new THREE.Fog(0x5a1f7a, 26, 75);
    this.camera = new THREE.PerspectiveCamera(hall?.baseFov ?? 70, 1, 0.03, 220);
    this.camera.rotation.order = 'YXZ';
    // every light the dream will ever have, up front: the shaders are compiled for exactly these
    s.add(new THREE.HemisphereLight(0xffd9a0, 0x3a0f66, 1.1));
    const sun = new THREE.DirectionalLight(0xffe2a8, 1.6);
    sun.position.set(-6, 14, 8);
    s.add(sun);
    this.lamp = new THREE.PointLight(0xffd890, 8, 7, 1.5); // your own warm glow
    s.add(this.lamp);

    this.state = newDream();
    this.input = { x: 0, y: 0, turn: 0 };
    this.phase = 'build'; // build | fall | play | end
    this.t = 0;
    this.fallT = 0;
    this.playT = 0;
    this.fovKick = 0;
    // facing the middle of the wheel, eyes just under the horizon
    this.yaw = Math.atan2(this.state.x, this.state.z);
    this.pitch = -0.1;
    this.tilt = 0;
    this.shake = 0;
    this.lastPocket = null;
    this.anims = [];
    this.jobs = [];
    // what most of it's made of (the colours are in the geometry), so it's a handful of shaders
    this.mats = {
      gold: std(0xe8b048, { metalness: 1, roughness: 0.2 }),
      paint: std(0xffffff, { vertexColors: true, roughness: 0.3 }), // enamel, clay, ivory, rubber
      soft: std(0xffffff, { vertexColors: true, roughness: 1, emissive: 0x6a2a7a, emissiveIntensity: 0.3 }), // wool and cloud
    };
    this.made = null; // built, not yet sent to the GPU
    this.ray = new THREE.Raycaster();
    this.steps = [
      () => this.buildSky(),
      () => this.buildWheel(),
      () => this.buildRing(),
      () => this.buildNeedles(),
      () => this.buildJunk(),
      () => this.buildBall(),
      () => this.buildDave(),
      () => this.buildWaiter(look),
    ];
  }

  // ---------- 🏗️ built a piece at a time ----------
  /** Build the next piece, or send the last one to the GPU (its textures up now, its shaders
   *  compiling in the background): a call each, so no one task does much. True while there's more. */
  buildNext() {
    const made = this.made;
    if (made) {
      this.made = null;
      const r = this.renderer;
      made.traverse((o) => {
        for (const m of [].concat(o.material || [])) for (const t of new Set(MAPS.map((k) => m[k]))) if (t) r.initTexture(t);
      });
      // (an empty draw first sets the renderer up the way the dream's drawn: nothing clipped)
      r.clippingPlanes = NONE;
      r.render(BLANK, this.camera);
      this.jobs.push(r.compileAsync(made, this.camera, this.scene).catch(() => {}));
    } else {
      const make = this.steps.shift();
      if (make) this.made = make();
    }
    return !this.built;
  }
  get built() {
    return this.steps.length === 0 && !this.made;
  }
  /** Resolves once every shader is compiled. */
  ready() {
    return Promise.all(this.jobs);
  }

  // ---------- 🌌 the sky ----------
  buildSky() {
    const g = new THREE.Group();
    const tex = texFrom(paint(8, 512, (x, w, h) => {
      const gr = x.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0, '#12042e');
      gr.addColorStop(0.32, '#4b1478');
      gr.addColorStop(0.5, '#b0408f');
      gr.addColorStop(0.6, '#ffb45e');
      gr.addColorStop(1, '#3a0f55');
      x.fillStyle = gr;
      x.fillRect(0, 0, w, h);
    }), this.renderer);
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(90, 32, 16), new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false }));
    g.add(this.sky);
    const pts = [];
    const tints = [];
    const c = new THREE.Color();
    for (let i = 0; i < 600; i++) {
      const v = new THREE.Vector3().randomDirection();
      if (v.y < -0.1) v.y = -v.y;
      pts.push(v.multiplyScalar(80));
      c.setHex([0xffe9a8, 0xffffff, 0xffb8e0, 0xa8d8ff][i % 4]).multiplyScalar(rand(0.35, 1));
      tints.push(c.r, c.g, c.b);
    }
    const dot = texFrom(paint(32, 32, (x) => {
      const gr = x.createRadialGradient(16, 16, 0, 16, 16, 16);
      gr.addColorStop(0, '#fff');
      gr.addColorStop(0.25, 'rgba(255, 255, 255, 0.85)');
      gr.addColorStop(1, 'rgba(255, 255, 255, 0)');
      x.fillStyle = gr;
      x.fillRect(0, 0, 32, 32);
    }), this.renderer);
    this.stars = new THREE.Points(
      new THREE.BufferGeometry().setFromPoints(pts).setAttribute('color', new THREE.Float32BufferAttribute(tints, 3)),
      new THREE.PointsMaterial({ map: dot, vertexColors: true, size: 0.9, fog: false, transparent: true, opacity: 0.95, depthWrite: false })
    );
    g.add(this.stars);
    // 🌕 the moon's a poker chip. nobody's ever mentioned it
    const [clay, inlay] = [chipClay(), chipInlay()];
    const k = clay.attributes.color;
    c.setHex(0xd0203a);
    for (let i = 0; i < k.count; i++) k.setXYZ(i, c.r, c.g, c.b);
    this.moon = new THREE.Group();
    const face = std(0xffffff, { vertexColors: true, roughness: 0.45, fog: false, emissive: 0x7a3a50, emissiveIntensity: 0.35 });
    this.moon.add(new THREE.Mesh(clay, face), new THREE.Mesh(inlay, face));
    this.moon.scale.setScalar(26);
    this.moon.position.set(-34, 34, -46);
    this.moon.lookAt(0, 0, 0);
    this.moon.rotateX(Math.PI / 2);
    g.add(this.moon);
    // ☁️ and there are clouds, all the way round, below you as much as above
    const n = 16;
    const clouds = (this.clouds = new THREE.InstancedMesh(cloud(3), this.mats.soft, n));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + rand(-0.15, 0.15);
      const d = rand(24, 46);
      o3.position.set(Math.cos(a) * d, i % 3 ? rand(-9, 0) : rand(9, 17), Math.sin(a) * d);
      o3.rotation.set(0, rand(0, TAU), 0);
      o3.scale.setScalar(rand(1.2, 2.8));
      o3.updateMatrix();
      clouds.setMatrixAt(i, o3.matrix);
    }
    clouds.computeBoundingSphere();
    g.add(clouds);
    this.scene.add(g);
    return g;
  }

  // ---------- 🎡 the planet-sized wheel ----------
  buildWheel() {
    const w = (this.wheel = new THREE.Group());
    // the bowl and a wooden underside deep enough to be a small moon: walnut, french polished
    const hR = heightAt(R_OUT);
    const prof = [[R_P1, -0.02], [R_OUT, hR], [R_OUT + 0.15, hR + 0.35], [R_OUT + 0.7, hR + 0.2], [R_OUT + 0.8, -3], [R_OUT * 0.6, -9], [0.01, -10]];
    const wood = finish('wood', { repeat: [14, 1 / 5], rough: 0.16, color: [2.6, 1.35, 1.2] });
    wood.side = THREE.DoubleSide;
    const bowl = new THREE.LatheGeometry(prof.map(([x, y]) => new THREE.Vector2(x, y)), 128);
    // (its uvs: once round, and then as far as you've come along it, so the grain's never stretched)
    const along = prof.map(() => 0);
    for (let i = 1; i < prof.length; i++) along[i] = along[i - 1] + Math.hypot(prof[i][0] - prof[i - 1][0], prof[i][1] - prof[i - 1][1]);
    const uv = bowl.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setY(i, along[i % prof.length]);
    w.add(new THREE.Mesh(bowl, wood));
    // all the gold on it: the rim, two rings and eight diamonds let into the wood, the cone and the turret
    const ring = (r, t, y) => new THREE.TorusGeometry(r, t, 10, 128).rotateX(Math.PI / 2).translate(0, y, 0);
    const au = [ring(R_OUT + 0.4, 0.22, hR + 0.35), ring(R_P1 + 0.03, 0.05, 0), ring(R_P0, 0.05, 0), ring(7.3, 0.022, heightAt(7.3)), ring(9.3, 0.022, heightAt(9.3))];
    for (let i = 0; i < 8; i++) {
      const g = new THREE.OctahedronGeometry(1, 0).scale(i % 2 ? 0.62 : 0.3, 0.03, i % 2 ? 0.2 : 0.55);
      au.push(g.rotateZ(Math.atan2(hR, R_OUT - R_P1)).translate(8.3, heightAt(8.3), 0).rotateY((i / 8) * TAU));
    }
    const hH = heightAt(R_HUB);
    au.push(new THREE.LatheGeometry(
      [[R_P0, -0.02], [R_HUB, hH], [R_HUB, hH + 0.12], [R_HUB * 0.86, hH + 0.2], [R_HUB * 0.86, hH + 0.32], [0.5, hH + 0.42], [0.3, hH + 0.55], [0.55, hH + 0.68], [0.01, hH + 0.7]].map(([x, y]) => new THREE.Vector2(x, y)), 96));
    for (let i = 0; i < 4; i++) {
      // (the turret's handles)
      const a = (i / 4) * TAU;
      au.push(new THREE.CylinderGeometry(0.06, 0.09, 1.1, 12).rotateZ(Math.PI / 2).translate(0.85, hH + 0.55, 0).rotateY(a), new THREE.SphereGeometry(0.15, 16, 12).translate(1.42, hH + 0.55, 0).rotateY(a));
    }
    w.add(welded(au, this.mats.gold));
    // 💡 bulbs round the rim, like any sign on the Strip
    const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.11, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffe2a0, toneMapped: false }), 60);
    o3.rotation.set(0, 0, 0);
    o3.scale.setScalar(1);
    for (let i = 0; i < 60; i++) {
      const a = (i / 60) * TAU;
      o3.position.set(Math.cos(a) * (R_OUT + 0.4), hR + 0.58, Math.sin(a) * (R_OUT + 0.4));
      o3.updateMatrix();
      bulbs.setMatrixAt(i, o3.matrix);
    }
    bulbs.computeBoundingSphere();
    w.add(bulbs);
    // Grandma's wool on top of the turret (she lent the needles, and left two in)
    this.yarn = new THREE.Group();
    this.yarn.position.y = hH + 1.6;
    this.yarn.add(new THREE.Mesh(yarn(0.95), this.mats.soft));
    const stuck = [];
    for (const s of [-1, 1]) stuck.push([needle(3.2).rotateZ(-Math.PI / 2 + s * 0.5).rotateY(0.6).translate(s * 0.35, 0.75, 0), s > 0 ? 0x9ef0d0 : 0xffe28a]);
    this.yarn.add(new THREE.Mesh(painted(stuck), this.mats.paint));
    w.add(this.yarn);
    this.scene.add(w);
    return w;
  }

  // the pocket ring: 37 enamelled pockets, and every number twice in raised gold (once for looking out
  // from the hub, once upside down for looking in from the bowl)
  buildRing() {
    const g = new THREE.Group();
    const CW = 16, CH = 64;
    const tex = texFrom(paint(CW * ORDER.length, CH, (x, w, h) => {
      ORDER.forEach((n, i) => {
        x.fillStyle = n === 0 ? '#11a64a' : RED.has(n) ? '#d0203a' : '#1a1430';
        x.fillRect(i * CW, 0, CW, h);
      });
      // (deeper towards the lips)
      const gr = x.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0, 'rgba(0, 0, 0, 0.45)');
      gr.addColorStop(0.16, 'rgba(0, 0, 0, 0)');
      gr.addColorStop(0.84, 'rgba(0, 0, 0, 0)');
      gr.addColorStop(1, 'rgba(0, 0, 0, 0.45)');
      x.fillStyle = gr;
      x.fillRect(0, 0, w, h);
    }), this.renderer);
    const numbers = [];
    const m = new THREE.Matrix4();
    ORDER.forEach((n, i) => {
      const a = (i + 0.5) * SLICE;
      for (const [r, s] of [[R_P1 - 0.46, 1], [R_P0 + 0.42, -1]]) {
        // (lying on the ring: its top points out, or in)
        m.makeBasis(va.set(-Math.sin(a) * s, 0, Math.cos(a) * s), vb.set(Math.cos(a) * s, 0, Math.sin(a) * s), new THREE.Vector3(0, 1, 0)).setPosition(Math.cos(a) * r, 0.012, Math.sin(a) * r);
        numbers.push(blockText(String(n), { size: 0.4, weight: 0.2, depth: 0.05, gap: 0.34 }).applyMatrix4(m));
      }
    });
    g.add(welded(numbers, this.mats.gold));
    // u runs round the wheel (pocket i is i/37 … (i+1)/37, the same angles dream-math.js uses), v out
    const segs = ORDER.length * 4;
    const pos = [], uv = [], nor = [], idx = [];
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * TAU, c = Math.cos(a), s = Math.sin(a);
      pos.push(R_P0 * c, 0, R_P0 * s, R_P1 * c, 0, R_P1 * s);
      uv.push(i / segs, 0, i / segs, 1);
      nor.push(0, 1, 0, 0, 1, 0);
      if (i < segs) {
        const k = i * 2;
        idx.push(k, k + 2, k + 1, k + 2, k + 3, k + 1); // (facing up)
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    this.ringMat = std(0xffffff, { map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 0.4, roughness: 0.22 });
    g.add(new THREE.Mesh(geo, this.ringMat));
    // the pocket you're in, lit up gold (a wedge for pocket 0, turned to whichever)
    const wedgeGeo = new THREE.RingGeometry(R_P0, R_P1, 8, 1, -SLICE, SLICE).rotateX(-Math.PI / 2);
    this.glow = new THREE.Mesh(wedgeGeo, new THREE.MeshBasicMaterial({ color: 0xffd36b, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.glow.position.y = 0.03;
    this.glow.visible = false; // (till you've landed in a pocket's worth of somewhere)
    g.add(this.glow);
    this.wheel.add(g);
    return g;
  }

  // Grandma's knitting needles, as frets: one draw for all 37 (instanced, a pastel each)
  buildNeedles() {
    const g = new THREE.Group();
    const n = ORDER.length;
    const L = R_P1 - R_P0 + 0.7;
    const needles = new THREE.InstancedMesh(needle(L), std(0xffffff, { roughness: 0.24, metalness: 0.65 }), n);
    const col = new THREE.Color();
    const mid = (R_P0 + R_P1) / 2 + 0.1;
    for (let k = 0; k < n; k++) {
      const a = k * SLICE; // between pocket k-1 and pocket k
      o3.rotation.set(0, -a, 0);
      o3.scale.setScalar(1);
      o3.position.set(Math.cos(a) * mid, 0.1, Math.sin(a) * mid);
      o3.updateMatrix();
      needles.setMatrixAt(k, o3.matrix);
      needles.setColorAt(k, col.setHex(PASTEL[k % PASTEL.length]));
    }
    g.add(needles);
    this.wheel.add(g);
    return g;
  }

  // ---------- 🃏 chips, cards and dice, tumbling through the sky (a handful of instanced draws) ----------
  buildJunk() {
    const g = new THREE.Group();
    const n = this.calm ? 40 : 80;
    const r = this.renderer;
    const { paint: enamel } = this.mats;
    const deck = std(0xffffff, { roughness: 0.35, map: texFrom(paint(...DECK_SIZE, drawDeck), r) });
    const kinds = [
      { geo: chipClay(), mat: enamel, colours: CHIP_COLOURS, inlay: chipInlay() },
      ...DECK.map((_, k) => ({ geo: card(k), mat: deck })),
      { geo: die(0.6), mat: enamel },
    ];
    // a third chips, a third cards (of five kinds), a third dice
    const which = (i) => (i % 3 === 0 ? 0 : i % 3 === 1 ? 1 + (((i / 3) | 0) % DECK.length) : kinds.length - 1);
    const counts = kinds.map(() => 0);
    for (let i = 0; i < n; i++) counts[which(i)]++;
    const meshes = kinds.map((k, j) => {
      const m = new THREE.InstancedMesh(k.geo, k.mat, Math.max(1, counts[j]));
      m.count = counts[j];
      m.frustumCulled = false; // (they tumble about: their bounds would go stale)
      g.add(m);
      if (k.inlay) {
        // (goes wherever its chip goes: the very same places)
        const inlay = new THREE.InstancedMesh(k.inlay, k.mat, m.count);
        inlay.instanceMatrix = m.instanceMatrix;
        inlay.frustumCulled = false;
        g.add(inlay);
      }
      return m;
    });
    const used = kinds.map(() => 0);
    const col = new THREE.Color();
    this.junk = [];
    const st = this.state;
    for (let i = 0; i < n; i++) {
      const j = which(i);
      const mesh = meshes[j];
      const slot = used[j]++;
      if (kinds[j].colours) mesh.setColorAt(slot, col.setHex(kinds[j].colours[slot % kinds[j].colours.length]));
      const a = rand(0, TAU), d = rand(R_OUT + 3, 38);
      const p = new THREE.Vector3(Math.cos(a) * d, rand(-4, 62), Math.sin(a) * d);
      // a few close ones you fall right past on the way down
      if (i < 10) {
        const b = rand(0, TAU), near = rand(1.6, 4);
        p.set(st.x + Math.cos(b) * near, rand(14, 55), st.z + Math.sin(b) * near);
      }
      this.junk.push({
        mesh,
        slot,
        pos: p,
        rot: new THREE.Euler(rand(0, 6), rand(0, 6), rand(0, 6)),
        spin: new THREE.Vector3(rand(-1, 1), rand(-1, 1), rand(-1, 1)),
        size: rand(1, 2.6),
        bob: rand(0, 6),
      });
    }
    this.junkMeshes = meshes;
    this.updateJunk(0, 0);
    this.scene.add(g);
    return g;
  }

  updateJunk(dt, t) {
    const spin = this.calm ? 0.25 : 1;
    for (const j of this.junk) {
      j.rot.x += j.spin.x * dt * spin;
      j.rot.y += j.spin.y * dt * spin;
      j.rot.z += j.spin.z * dt * spin;
      j.pos.y += Math.sin(t * 0.5 + j.bob) * dt * 0.2;
      o3.position.copy(j.pos);
      o3.rotation.copy(j.rot);
      o3.scale.setScalar(j.size);
      o3.updateMatrix();
      j.mesh.setMatrixAt(j.slot, o3.matrix);
    }
    for (const m of this.junkMeshes) m.instanceMatrix.needsUpdate = true;
  }

  // ---------- 🎱 you ----------
  buildBall() {
    // (ivory, with a gold band round it: so you can see yourself roll)
    const band = new THREE.TorusGeometry(BALL * 0.985, BALL * 0.035, 8, 48);
    this.ball = new THREE.Mesh(
      painted([[new THREE.SphereGeometry(BALL, 40, 24), 0xfff6e6], [band, 0xe0a030], [band.clone().rotateY(Math.PI / 2), 0xe0a030]]),
      std(0xffffff, { vertexColors: true, roughness: 0.1, metalness: 0.1, emissive: 0x6b4a20, emissiveIntensity: 0.4 })
    );
    this.ball.visible = false; // (falling, you're all eyes)
    this.scene.add(this.ball);
    return this.ball;
  }

  // ---------- 🎈 Dave, as a balloon ----------
  buildDave() {
    const dave = (this.dave = new THREE.Group());
    const { geometry, material, foot } = daveBalloon();
    const tail = new THREE.Mesh(balloonTail(), this.mats.paint);
    tail.position.y = foot;
    dave.add(new THREE.Mesh(geometry, material), tail);
    this.bro = new THREE.Mesh(speech('BRO', 0.8), this.mats.paint);
    this.bro.position.set(3.6, 1.9, 0.6);
    dave.add(this.bro);
    this.scene.add(dave);
    return dave;
  }

  // ---------- 🤵 the waiter, walking on the ceiling of the sky ----------
  buildWaiter(look) {
    const g = (this.waiter = new THREE.Group());
    // the cloud he walks on
    const puff = new THREE.Mesh(cloud(5), this.mats.soft);
    puff.position.y = 0.95;
    puff.rotation.x = Math.PI; // (its best side's down: that's his floor)
    puff.scale.set(1.1, 1, 1.2);
    g.add(puff);
    const a = (this.waiterBody = buildAvatar({ ...look, top: 'tux', shirt: '#ffffff', hat: null, held: null, back: null, glasses: null, facial: 'mustache', hair: 'short', hairColor: '#1b1b1b' }));
    a.root.rotation.z = Math.PI; // upside down: his feet are on the sky
    a.root.scale.setScalar(1.3);
    this.waiterY = -1.9; // (so his shoes touch the clouds)
    a.root.position.y = this.waiterY;
    g.add(a.root);
    // a martini on a tray, held out to you (the right way up, somehow)
    const drink = new THREE.Group();
    const glass = new THREE.Mesh(martiniGlass(), std(0xe8f6ff, { transparent: true, opacity: 0.32, roughness: 0.03, metalness: 0.1, envMapIntensity: 2, side: THREE.DoubleSide, depthWrite: false }));
    drink.add(new THREE.Mesh(tray(), std(0xd4d8de, { metalness: 1, roughness: 0.16, side: THREE.DoubleSide })), new THREE.Mesh(martiniIn(), this.mats.paint), glass);
    drink.position.set(1, -2.5, 0.9);
    g.add(drink);
    this.offer = new THREE.Mesh(speech('DRINK?', 0.42), this.mats.paint);
    this.offer.position.set(-1.9, -2.2, 0.4);
    this.offer.visible = false;
    g.add(this.offer);
    this.waiterGoal = new THREE.Vector3();
    this.waiterAway = false; // he offered, you didn't: he's off
    g.position.set(20, SKY_TOP, 0);
    this.scene.add(g);
    return g;
  }

  // ---------- 🕹️ driving ----------
  /** Rolling, each -1..1 (x: right, y: forward, from where you're looking), and turning (-1 left, 1 right). */
  steer(x, y, turn = 0) {
    this.input.x = x;
    this.input.y = y;
    this.input.turn = turn;
  }
  /** Turn your head (radians): the mouse, a drag. */
  look(dx, dy) {
    this.yaw -= dx;
    this.pitch = THREE.MathUtils.clamp(this.pitch - dy, LOOK_DOWN, LOOK_UP);
  }
  /** The waiter holds out the drink (true), or gives up and wanders off (false). */
  waiterOffers(on) {
    this.offer.visible = on;
    if (!on) this.waiterAway = true;
  }
  get offering() {
    return !!this.offer?.visible;
  }
  /** Is the waiter under this point of the screen (-1..1 each way)? Generous: it's a dream. */
  pick(x, y) {
    if (!this.offering) return false;
    this.ray.setFromCamera(v2.set(x, y), this.camera);
    hitBall.set(va.copy(this.waiter.position).add(vb.set(0, -2.3, 0)), 2.8);
    return this.ray.ray.intersectsSphere(hitBall);
  }
  /** The fall begins (the casino has just handed over its eyes). */
  start() {
    this.phase = 'fall';
    this.placeFall(0);
  }
  /** Drop into the pocket. The dream's over. */
  finish(n) {
    this.phase = 'end';
    const i = ORDER.indexOf(n);
    const r = (R_P0 + R_P1) / 2;
    this.endPocket = i;
    ball0.copy(this.ball.position);
    this.tween(0.6, (t) => {
      const e = 1 - (1 - t) ** 3;
      // aim at where the pocket has turned to by now
      const a = this.state.wheel + (i + 0.5) * SLICE;
      va.set(Math.cos(a) * r, BALL - 0.08, Math.sin(a) * r);
      this.ball.position.lerpVectors(ball0, va, e);
      this.ball.position.y += Math.sin(t * Math.PI) * 0.5;
    }, () => (this.endDone = true));
  }
  tween(dur, fn, done) {
    this.anims.push({ t: 0, dur, fn, done });
  }

  // ---------- 🎞️ a frame ----------
  /** One frame: the casino's loop calls this instead of drawing itself (world.js takeScreen). */
  frame(dt) {
    dt = Math.min(0.05, dt);
    this.t += dt;
    const list = this.anims;
    this.anims = [];
    for (const a of list) {
      a.t = Math.min(1, a.t + dt / a.dur);
      a.fn(a.t);
      if (a.t < 1) this.anims.push(a);
      else a.done?.();
    }
    this.update(dt, this.t);
    this.draw();
  }

  update(dt, t) {
    // the sky keeps drifting no matter what
    this.sky.rotation.y += dt * 0.01;
    this.stars.rotation.y -= dt * 0.006;
    this.clouds.rotation.y += dt * 0.012;
    this.moon.rotateY(dt * 0.05);
    this.updateJunk(dt, t);
    this.yarn.rotation.y += dt * 0.3;
    this.ringMat.emissiveIntensity = 0.35 + (this.calm ? 0.1 : 0.2 * (1 + Math.sin(t * 2.2)));

    const st = this.state;
    if (this.phase === 'fall') {
      this.fallT += dt * (this.calm ? 1.6 : 1);
      this.placeFall(Math.min(1, this.fallT / FALL_S));
    } else if (this.phase === 'play') {
      this.roll(dt);
      this.eyes(dt);
    } else if (this.phase === 'end') {
      st.wheel += OMEGA * dt; // the wheel doesn't care that you've stopped
      this.glow.rotation.y = -this.endPocket * SLICE;
      if (this.endDone) {
        // ride round in your pocket
        const a = st.wheel + (this.endPocket + 0.5) * SLICE, r = (R_P0 + R_P1) / 2;
        this.ball.position.set(Math.cos(a) * r, BALL - 0.08, Math.sin(a) * r);
      }
      this.glow.material.opacity = 0.45 + 0.35 * Math.sin(t * 6);
      // and your eyes drift down to it: that's your number
      this.pitch += (-0.55 - this.pitch) * Math.min(1, dt * 1.5);
      this.eyes(dt);
    }
    this.wheel.rotation.y = -st.wheel;
    this.lamp.position.set(this.ball.position.x, this.ball.position.y + 0.25, this.ball.position.z);
    this.updateCameos(dt, t);
    this.onTick?.(dt);
  }

  // straight down out of the sky onto the bowl, tumbling, righting yourself just in time
  placeFall(k) {
    const e = 1 - (1 - k) ** 2.4;
    const st = this.state;
    const land = heightAt(Math.hypot(st.x, st.z)) + BALL;
    let y = THREE.MathUtils.lerp(60, land, e);
    // the last bit: you hit the wood, bounce, and settle
    if (k > 0.8) {
      const b = (k - 0.8) / 0.2;
      y += Math.abs(Math.sin(b * Math.PI * 2)) * 0.5 * (1 - b);
    }
    this.ball.position.set(st.x, y, st.z);
    const cam = this.camera;
    cam.position.set(st.x, y + EYE, st.z);
    const spin = this.calm ? 0 : (1 - e) * 6;
    const roll = this.calm ? 0 : (1 - e) * 1.2 * Math.sin(this.fallT * 2);
    cam.rotation.set(THREE.MathUtils.lerp(-1.45, this.pitch, e), this.yaw + spin, roll);
    this.fovKick = (this.calm ? 8 : 25) * (1 - e);
    if (k >= 1) {
      this.phase = 'play';
      this.fovKick = 0;
      this.ball.visible = this.glow.visible = true; // (look down: that's you)
      this.onLanded?.();
    }
  }

  roll(dt) {
    this.playT += dt;
    this.yaw -= this.input.turn * 2.2 * dt;
    // what you push is relative to where you're looking
    const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
    const { x, y } = this.input;
    const st = this.state;
    const bonk = step(st, dt, cy * x - sy * y, -sy * x - cy * y);
    if (bonk > 0.8) {
      this.onBonk?.(bonk);
      this.shake = Math.min(0.12, bonk * 0.015);
    }
    const b = this.ball.position;
    va.copy(b);
    b.set(st.x, heightAt(Math.hypot(st.x, st.z)) + BALL, st.z);
    // you roll: a spin about the axis across the way you're going
    const dx = b.x - va.x, dz = b.z - va.z;
    const len = Math.hypot(dx, dz);
    if (len > 1e-5) this.ball.rotateOnWorldAxis(vb.set(dz / len, 0, -dx / len), len / BALL);
    const p = pocketAt(st);
    if (p !== this.lastPocket) {
      this.lastPocket = p;
      this.glow.rotation.y = -ORDER.indexOf(p) * SLICE;
      this.onPocket?.(p);
    }
  }

  // your eyes, just over the top of you: steady (you're a ball, not a hamster wheel), leaning a
  // touch into a swerve, jolted by a needle
  eyes(dt) {
    this.tilt += ((this.calm ? 0 : -this.input.x * 0.07) - this.tilt) * Math.min(1, dt * 4);
    const cam = this.camera;
    const b = this.ball.position;
    cam.position.set(b.x, b.y + EYE, b.z);
    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - dt);
      const s = this.calm ? 0 : this.shake;
      cam.position.x += rand(-s, s);
      cam.position.y += rand(-s, s) * 0.5;
    }
    cam.rotation.set(this.pitch, this.yaw, this.tilt);
  }

  updateCameos(dt, t) {
    const eye = this.camera.position;
    // 🎈 Dave goes round and round the sky, slowly, forever, turned to you, saying the one word he knows
    const da = t * 0.05 + 1;
    const dave = this.dave;
    dave.position.set(Math.cos(da) * 24, 7 + Math.sin(t * 0.7) * 0.8, Math.sin(da) * 24);
    dave.rotation.y = Math.atan2(eye.x - dave.position.x, eye.z - dave.position.z) + Math.sin(t * 0.4) * 0.3;
    dave.rotation.z = Math.sin(t * 0.9) * 0.08;
    this.bro.visible = Math.sin(t * 0.6) > -0.2;

    // 🤵 the waiter strolls round the ceiling of the sky; a few seconds in he hurries over (for once)
    // and hangs there in front of you, tray out, wherever you look
    const w = this.waiter.position;
    const goal = this.waiterGoal;
    const coming = this.phase === 'play' && this.playT >= WAITER_IN && !this.waiterAway;
    if (coming) {
      goal.set(eye.x - Math.sin(this.yaw) * 5.5, eye.y + 3, eye.z - Math.cos(this.yaw) * 5.5);
    } else {
      const wa = -t * 0.08;
      goal.set(Math.cos(wa) * 20, SKY_TOP, Math.sin(wa) * 20);
    }
    const d = w.distanceTo(goal);
    const go = Math.min(d, dt * (coming ? 9 : 4));
    if (d > 1e-4) w.lerp(goal, go / d);
    if (coming && !this.offered && d < 0.6) {
      this.offered = true;
      this.waiterOffers(true);
      this.onOffer?.();
    }
    this.waiter.rotation.y = Math.atan2(eye.x - w.x, eye.z - w.z);
    const body = this.waiterBody;
    animateAvatar(body, t);
    if (go > dt * 0.5) {
      // shortcut: a waddle instead of real leg animation; swap in a walk pose if avatar.js grows one
      body.root.rotation.x = Math.sin(t * 8) * 0.08;
      body.root.position.y = this.waiterY + Math.abs(Math.sin(t * 8)) * 0.1;
    } else {
      body.root.rotation.x = 0;
      body.root.position.y = this.waiterY;
    }
  }

  // with the casino's renderer, as the casino would: its eyes' shape, its exposure, nothing clipped
  draw() {
    const r = this.renderer;
    const cam = this.camera;
    const hc = this.hall?.camera;
    const aspect = hc?.aspect || r.domElement.clientWidth / Math.max(1, r.domElement.clientHeight) || 1;
    const fov = (this.hall?.baseFov ?? 70) + this.fovKick;
    if (cam.aspect !== aspect || cam.fov !== fov) {
      cam.aspect = aspect;
      cam.fov = fov;
      cam.updateProjectionMatrix();
    }
    const exp = r.toneMappingExposure;
    r.toneMappingExposure = 1.05;
    r.clippingPlanes = NONE;
    r.setClearColor(0x12042e, 1);
    r.clear();
    r.render(this.scene, cam);
    r.toneMappingExposure = exp;
  }

  dispose() {
    this.scene.traverse((o) => {
      o.geometry?.dispose();
      if (o.isInstancedMesh) o.dispose();
      [].concat(o.material || []).forEach((m) => {
        for (const k of MAPS) m[k]?.dispose();
        m.dispose();
      });
    });
    // (the reflection map is the casino's: it stays)
  }
}
