// 🍺 BEER PONG, in 3D: the bar's back room. A sticky floor, a long table under one swinging lamp,
// neon that buzzes, six red cups at each end, and Dave at the far end, tie round his head, beer in
// hand (he brought his own, and is also drinking yours). The ball's flight is worked out up front in
// pong-math.js; this just plays it back, splashes, and makes the room sway when you've had a few.

import * as THREE from 'three';
import { Stage3D, texFrom } from './kitchen3d.js';
import { buildDave } from './dave.js';
import { TABLE, CUP, BALL_R, launchPoint } from './pong-math.js';

const { L, W, H } = TABLE;
const lerp = THREE.MathUtils.lerp;
const calm = () => document.body.classList.contains('reduce-motion');
const std = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...extra });
function paint(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  return c;
}

// one cup: red outside, white inside (the same lathe seen from behind), a white rim, beer
const CUP_GEO = new THREE.LatheGeometry([new THREE.Vector2(CUP.R * 0.65, 0), new THREE.Vector2(CUP.R, CUP.H)], 24);
const RIM_GEO = new THREE.TorusGeometry(CUP.R, 0.003, 6, 24);
const BEER_GEO = new THREE.CircleGeometry(CUP.R * 0.92, 20);
const DROP_GEO = new THREE.SphereGeometry(0.008, 6, 4);

export class PongRoom extends Stage3D {
  constructor(container) {
    super(container, 50);
    const s = this.scene;
    this.renderer.shadowMap.enabled = true;
    s.background = new THREE.Color(0x0c0610);
    s.fog = new THREE.Fog(0x0c0610, 4, 9);
    s.add(new THREE.HemisphereLight(0xffd6a0, 0x200a20, 0.5));
    // the one lamp over the table (it swings when you're drunk, or is that you)
    this.lamp = new THREE.Group();
    this.lamp.position.set(0, 2.3, 0);
    const bulb = new THREE.SpotLight(0xffe0a8, 30, 6, 0.9, 0.5, 1.4);
    bulb.position.set(0, -0.35, 0);
    bulb.target.position.set(0, -2.3, 0);
    bulb.castShadow = true;
    bulb.shadow.mapSize.set(1024, 1024);
    const shade = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.22, 20, 1, true), std(0x1d5c34, { side: THREE.DoubleSide, metalness: 0.4 }));
    shade.position.y = -0.3;
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.3), std(0x111111));
    cord.position.y = -0.08;
    this.lamp.add(bulb, bulb.target, shade, cord);
    s.add(this.lamp);

    this.buildRoom();
    this.buildTable();
    this.cups = { you: [], dave: [] };
    this.drops = [];

    this.dave = buildDave();
    this.dave.root.scale.multiplyScalar(0.58); // Dave, metric
    this.dave.root.position.set(0, 0.71, -L / 2 - 0.42);
    s.add(this.dave.root);
    this.daveSkin = this.dave.headMat.color.clone();
    this.daveDrunk = 0;
    this.daveArm = 0; // 0 … 1: the throwing arm, winding up
    this.daveSip = 0; // 0 … 1: the mug, on its way to his face

    // the ball, and your hand holding it
    this.ball = new THREE.Mesh(new THREE.SphereGeometry(BALL_R, 16, 12), std(0xfff6ea, { roughness: 0.35 }));
    this.ball.castShadow = true;
    s.add(this.ball);
    this.hand = new THREE.Group();
    const skin = std(0xe0ac80, { roughness: 0.7 });
    const palm = new THREE.Mesh(new THREE.SphereGeometry(0.035, 12, 10), skin);
    palm.scale.set(1.1, 0.7, 1.3);
    palm.position.set(0.012, -0.03, 0.03);
    const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.009, 0.03, 4, 8), skin);
    thumb.position.set(-0.024, -0.008, 0.012);
    thumb.rotation.z = 0.8;
    this.hand.add(palm, thumb);
    s.add(this.hand);
    this.holding = true;

    // the aim: a reticle on the table, and (for the first couple of throws) dots along the arc
    this.reticle = new THREE.Mesh(new THREE.RingGeometry(0.028, 0.04, 28), new THREE.MeshBasicMaterial({ color: 0xffe14a, transparent: true, opacity: 0.9, depthTest: false }));
    this.reticle.rotation.x = -Math.PI / 2;
    this.reticle.renderOrder = 5;
    this.reticle.visible = false;
    s.add(this.reticle);
    const dotMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55 });
    this.dots = Array.from({ length: 16 }, () => {
      const d = new THREE.Mesh(new THREE.SphereGeometry(0.006, 6, 4), dotMat);
      d.visible = false;
      s.add(d);
      return d;
    });

    this.drunk = 0; // yours: the room sways
    this.gulp = 0;
    this.flight = null;
    this.focus = new THREE.Vector3();
    this.rest();
  }

  buildRoom() {
    const s = this.scene;
    // the floor: dark, scuffed, and tacky with a decade of spilled lager
    const floorTex = texFrom(paint(256, 256, (g) => {
      g.fillStyle = '#2a1a12';
      g.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 26; i++) {
        g.fillStyle = `rgba(${90 + Math.random() * 60}, ${55 + Math.random() * 30}, 10, ${0.15 + Math.random() * 0.25})`;
        g.beginPath();
        g.ellipse(Math.random() * 256, Math.random() * 256, 6 + Math.random() * 26, 4 + Math.random() * 14, Math.random() * 3, 0, 7);
        g.fill();
      }
      g.strokeStyle = 'rgba(0,0,0,0.35)';
      for (let x = 0; x < 256; x += 32) g.strokeRect(x, 0, 32, 256); // floorboards
    }), this.renderer);
    floorTex.wrapS = floorTex.wrapT = THREE.RepeatWrapping;
    floorTex.repeat.set(4, 4);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(10, 10), new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.9 }));
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    s.add(floor);
    // the sticky bits: shiny puddles, the only clean-looking thing in here
    const spill = std(0x6b4210, { roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.75 });
    for (const [x, z, r] of [[-0.6, 0.9, 0.22], [0.75, -0.3, 0.3], [-0.9, -1.6, 0.25], [0.4, 1.6, 0.15]]) {
      const p = new THREE.Mesh(new THREE.CircleGeometry(r, 20), spill);
      p.rotation.x = -Math.PI / 2;
      p.scale.y = 0.7;
      p.position.set(x, 0.002, z);
      s.add(p);
    }

    // walls: brick-ish, dark
    const brick = texFrom(paint(256, 128, (g) => {
      g.fillStyle = '#1a0e10';
      g.fillRect(0, 0, 256, 128);
      for (let y = 0; y < 128; y += 16)
        for (let x = (y / 16) % 2 ? -16 : 0; x < 256; x += 32) {
          g.fillStyle = `hsl(${8 + Math.random() * 10}, 35%, ${12 + Math.random() * 8}%)`;
          g.fillRect(x + 1, y + 1, 30, 14);
        }
    }), this.renderer);
    brick.wrapS = brick.wrapT = THREE.RepeatWrapping;
    brick.repeat.set(3, 2);
    const wallMat = new THREE.MeshStandardMaterial({ map: brick, roughness: 0.95 });
    const back = new THREE.Mesh(new THREE.PlaneGeometry(6, 3.2), wallMat);
    back.position.set(0, 1.6, -2.6);
    s.add(back);
    for (const side of [-1, 1]) {
      const w = new THREE.Mesh(new THREE.PlaneGeometry(6, 3.2), wallMat);
      w.position.set(side * 1.9, 1.6, -0.2);
      w.rotation.y = -side * Math.PI / 2;
      s.add(w);
    }

    // neon: it buzzes, it flickers, one letter is always about to die
    const neon = (text, color, size, x, y, z, ry = 0) => {
      const tex = texFrom(paint(512, 128, (g, w, h) => {
        g.font = `900 ${size}px "Brush Script MT", "Comic Sans MS", cursive`;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.shadowColor = color;
        g.shadowBlur = 22;
        g.fillStyle = color;
        g.fillText(text, w / 2, h / 2);
        g.shadowBlur = 0;
        g.fillStyle = '#fff';
        g.globalAlpha = 0.7;
        g.fillText(text, w / 2, h / 2);
      }), this.renderer);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.4), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
      m.position.set(x, y, z);
      m.rotation.y = ry;
      s.add(m);
      const glow = new THREE.PointLight(color, 3, 3.5, 1.6);
      glow.position.set(x * 0.9, y, z + (ry ? 0 : 0.3));
      s.add(glow);
      return m;
    };
    this.neons = [
      neon('Beer Pong', '#ff3fa8', 96, -0.75, 2.2, -2.58),
      neon('COLD BEER', '#3fe0ff', 70, 0.95, 1.75, -2.58),
      neon('Dave owes $40', '#ffd23f', 58, 1.88, 1.9, -0.6, -Math.PI / 2),
    ];
  }

  buildTable() {
    const s = this.scene;
    const top = texFrom(paint(128, 512, (g, w, h) => {
      g.fillStyle = '#0d3b24';
      g.fillRect(0, 0, w, h);
      g.strokeStyle = '#f2efe6';
      g.lineWidth = 6;
      g.strokeRect(3, 3, w - 6, h - 6);
      g.beginPath();
      g.moveTo(0, h / 2);
      g.lineTo(w, h / 2);
      g.stroke();
      g.fillStyle = 'rgba(255,255,255,0.08)'; // ring stains
      for (let i = 0; i < 14; i++) {
        g.beginPath();
        g.arc(Math.random() * w, Math.random() * h, 8 + Math.random() * 6, 0, 7);
        g.fill();
      }
    }), this.renderer);
    const wood = std(0x0d3b24, { roughness: 0.5 });
    const slab = new THREE.Mesh(new THREE.BoxGeometry(W, 0.04, L), [wood, wood, new THREE.MeshStandardMaterial({ map: top, roughness: 0.45 }), wood, wood, wood]);
    slab.position.y = H - 0.02;
    slab.castShadow = slab.receiveShadow = true;
    s.add(slab);
    const leg = std(0x222222, { metalness: 0.7, roughness: 0.3 });
    for (const x of [-1, 1])
      for (const z of [-1, 1]) {
        const m = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, H - 0.04), leg);
        m.position.set(x * (W / 2 - 0.05), (H - 0.04) / 2, z * (L / 2 - 0.1));
        s.add(m);
      }
  }

  // ---------- 🥤 the cups ----------
  makeCup() {
    this.cupMat ??= {
      red: std(0xd8202a, { roughness: 0.35 }),
      inside: std(0xf4f1ea, { side: THREE.BackSide, roughness: 0.5 }),
      rim: std(0xffffff, { roughness: 0.4 }),
      beer: std(0xe8a51e, { roughness: 0.15, emissive: 0x3a2000 }),
    };
    const m = this.cupMat;
    const g = new THREE.Group();
    const out = new THREE.Mesh(CUP_GEO, m.red);
    out.castShadow = true;
    const rim = new THREE.Mesh(RIM_GEO, m.rim);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = CUP.H;
    const beer = new THREE.Mesh(BEER_GEO, m.beer);
    beer.rotation.x = -Math.PI / 2;
    beer.position.y = CUP.H * 0.72;
    g.add(out, new THREE.Mesh(CUP_GEO, m.inside), rim, beer);
    return g;
  }

  /** Lay out a rack. side: 'you' | 'dave'. cups: [{ x, z }] */
  setCups(side, cups) {
    this.cups[side].forEach((c) => this.scene.remove(c));
    this.cups[side] = cups.map((c) => {
      const g = this.makeCup();
      g.position.set(c.x, H, c.z);
      this.scene.add(g);
      return g;
    });
  }

  /** A re-rack: the cups slide into their new spots. */
  moveCups(side, cups) {
    this.cups[side].forEach((g, i) => {
      const from = g.position.clone();
      this.tween(0.5, (k) => {
        g.position.set(lerp(from.x, cups[i].x, k), H + Math.sin(k * Math.PI) * 0.05, lerp(from.z, cups[i].z, k));
      });
    });
  }

  /** PLOP: beer everywhere, then the cup is lifted away (to be drunk). */
  sinkCup(side, i) {
    const g = this.cups[side].splice(i, 1)[0];
    if (!g) return;
    for (let n = 0; n < (calm() ? 4 : 12); n++) {
      const d = new THREE.Mesh(DROP_GEO, this.cupMat.beer);
      d.position.set(g.position.x, H + CUP.H, g.position.z);
      const a = Math.random() * Math.PI * 2;
      d.userData.v = new THREE.Vector3(Math.cos(a) * 0.4, 0.8 + Math.random() * 0.6, Math.sin(a) * 0.4);
      d.userData.life = 0.7;
      this.scene.add(d);
      this.drops.push(d);
    }
    this.tween(0.25, (k) => g.scale.set(1 + Math.sin(k * Math.PI) * 0.15, 1 - Math.sin(k * Math.PI) * 0.1, 1 + Math.sin(k * Math.PI) * 0.15));
    setTimeout(() => {
      const y0 = g.position.y;
      this.tween(0.5, (k) => {
        g.position.y = y0 + k * 0.5;
        g.scale.setScalar(1 - k);
      }, () => this.scene.remove(g));
    }, 650);
  }

  // ---------- 🏓 the ball ----------
  /** Back in your hand. */
  rest() {
    this.flight = null;
    this.holding = true;
  }

  /** Play a flight back. who: 1 you, -1 Dave. onHit(kind) for bounces and rims, done() at the end. */
  fly(sim, onHit, done) {
    this.holding = false;
    this.aim(null);
    this.flight = { path: sim.path, hits: sim.hits, k: 0, fired: 0, onHit, done };
  }

  /** Show where you're aiming (null hides it). path: dots along the first part of the arc. */
  aim(spot, path = null) {
    this.reticle.visible = !!spot;
    if (spot) this.reticle.position.set(spot.x, spot.y + 0.004, spot.z);
    const shown = path ? Math.floor(path.length * 0.55) : 0;
    this.dots.forEach((d, i) => {
      const f = Math.floor((i / this.dots.length) * shown);
      d.visible = !!path && f > 1 && f < shown;
      if (d.visible) d.position.set(...path[f]);
    });
  }

  // ---------- 🍺 Dave ----------
  /** The wind-up: the arm goes back, then (0.5 s later) the ball goes. */
  daveWindUp() {
    this.tween(0.5, (k) => (this.daveArm = Math.sin(k * Math.PI * 0.5)), () => this.tween(0.25, (k) => (this.daveArm = 1 - k)));
  }
  /** Down it goes. He gets redder. */
  daveDrinks(level) {
    this.daveDrunk = level;
    this.tween(1.2, (k) => (this.daveSip = Math.sin(k * Math.PI)));
  }
  /** Where Dave's head is on screen (for his speech bubble), in px from the stage's top-left. */
  daveHead() {
    const p = new THREE.Vector3();
    this.dave.head.getWorldPosition(p);
    p.y += 0.22;
    p.project(this.camera);
    return { x: (p.x * 0.5 + 0.5) * this.container.clientWidth, y: (-p.y * 0.5 + 0.5) * this.container.clientHeight };
  }

  /** Your turn to drink: the camera tips back. */
  youDrink() {
    this.tween(1.1, (k) => (this.gulp = Math.sin(k * Math.PI)));
  }

  update(dt, t) {
    this.onTick?.(dt); // the game aims every frame, so pausing the room pauses the aim too
    const sway = calm() ? 0 : this.drunk;
    // the ball: in the air, or in your (trembling) hand
    const f = this.flight;
    if (f) {
      f.k += dt * 60;
      const i = Math.min(f.path.length - 1, Math.floor(f.k));
      const a = f.path[i];
      const b = f.path[Math.min(f.path.length - 1, i + 1)];
      const u = f.k - Math.floor(f.k);
      this.ball.position.set(lerp(a[0], b[0], u), lerp(a[1], b[1], u), lerp(a[2], b[2], u));
      while (f.fired < f.hits.length && f.hits[f.fired].i <= i) f.onHit?.(f.hits[f.fired++].kind);
      if (i >= f.path.length - 1) {
        this.flight = null;
        f.done?.();
      }
    } else if (this.holding) {
      const p = launchPoint(1);
      const tr = this.drunk * 0.0025;
      this.ball.position.set(p.x + Math.sin(t * 23) * tr, p.y + Math.sin(t * 31) * tr, p.z);
    }
    this.hand.visible = this.holding;
    this.hand.position.copy(this.ball.position);

    // the splash
    this.drops = this.drops.filter((d) => {
      d.userData.life -= dt;
      d.userData.v.y -= 9.8 * dt;
      d.position.addScaledVector(d.userData.v, dt);
      if (d.userData.life > 0 && d.position.y > H) return true;
      this.scene.remove(d);
      return false;
    });

    // Dave: sways more as the night goes on, throws, sips, glows
    const dv = this.dave;
    const dl = this.daveDrunk;
    dv.body.rotation.z = Math.sin(t * 1.3) * 0.03 * (1 + dl) * (calm() ? 0.3 : 1);
    dv.body.rotation.x = -0.08;
    dv.head.rotation.x = -this.daveSip * 0.5 + Math.sin(t * 0.9) * 0.04 * dl;
    dv.armR.g.rotation.set(-0.3 - this.daveArm * 2.4, 0, 0.1);
    dv.armL.g.rotation.set(-0.5 - this.daveSip * 1.8, 0, -0.2 - this.daveSip * 0.4);
    dv.headMat.color.copy(this.daveSkin).lerp(new THREE.Color(0xff5a4a), dl * 0.12);

    // neon flicker (one sign is on its way out)
    if (!calm()) this.neons[1].material.opacity = Math.sin(t * 37) > 0.97 || Math.sin(t * 3.1) > 0.995 ? 0.25 : 1;
    this.lamp.rotation.z = Math.sin(t * 0.8) * 0.04 * sway;

    // the camera: behind your hand, stepped back on portrait phones; drunk, the whole room sways
    const narrow = Math.max(0, 1 - this.camera.aspect);
    this.camera.position.set(Math.sin(t * 0.7) * 0.035 * sway, 1.42 + narrow * 0.25 + Math.sin(t * 1.1) * 0.015 * sway, L / 2 + 0.85 + narrow * 0.7);
    this.focus.set(Math.sin(t * 0.5) * 0.03 * sway, 0.82 + this.gulp * 0.6, -0.35);
    this.camera.lookAt(this.focus);
    this.camera.rotation.z += Math.sin(t * 0.45) * 0.025 * sway;
  }
}
