// 🍺 BEER PONG, in 3D: the bar's back room. A sticky floor, a long table under one swinging lamp,
// neon that buzzes, six red cups at each end, and Dave at the far end, tie round his head, beer in
// hand (he brought his own, and is also drinking yours). The ball's flight is worked out up front in
// pong-math.js; this just plays it back, splashes, and makes the room sway when you've had a few.
//
// The game's view is you, standing at your end of the table: your own eyes, a person's height,
// looking down the table at Dave's cups, your throwing hand up in front of you with the ball in it.

import * as THREE from 'three';
import { Stage3D, texFrom } from './kitchen3d.js';
import { buildDave } from './dave.js';
import { TABLE, CUP, BALL_R } from './pong-math.js';
import { Kit, materialSet, texture } from './decor3d.js';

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

// where you stand to play: your toes a hand's width off the end of the table, your eyes over them
export const STAND_Z = L / 2 + 0.36; // your eyes (z)
export const STAND_SPOT = [0, 0, STAND_Z + 0.08]; // the floor at your feet
const LOOK_DOWN = 0.33; // radians: down the table at his cups, with Dave's face still in view
const BALL_REST = new THREE.Vector3(0.22, H + BALL_R, L / 2 - 0.06); // on the table, by your cups
const RELEASE = 14; // frames for a throw to leave your fingers and join its arc (pong-math's lob)
const ROOF = 30 / (14.8 / 1.65); // the ceiling (main.js: the room's 30 of the hall's units tall)
const HK = 1.65 / 14.8; // one of the hall's units, in metres (for the casino's paintings: decor3d.js)

export class PongRoom extends Stage3D {
  constructor(container) {
    super(container, 60); // a person's eyes, not a lens
    // how tall you are: in the casino, the height the casino walks you about at (so your own body,
    // drawn under your eyes, stands on this floor); on its own, an ordinary person
    this.eye = this.wing?.eye ?? 1.65;
    const s = this.scene;
    this.renderer.shadowMap.enabled = true;
    s.background = new THREE.Color(0x0c0610);
    s.fog = new THREE.Fog(0x0c0610, 4, 9);
    s.add(new THREE.HemisphereLight(0xffd6a0, 0x200a20, 0.5));
    // the one lamp over the table (it swings when you're drunk, or is that you)
    this.lamp = new THREE.Group();
    this.lamp.position.set(0, ROOF, 0); // (it swings from the ceiling, on its cord)
    const drop = ROOF - 2.3;
    const bulb = new THREE.SpotLight(0xffe0a8, 30, 6, 0.9, 0.5, 1.4);
    bulb.position.set(0, -0.35 - drop, 0);
    bulb.target.position.set(0, -ROOF, 0);
    bulb.castShadow = true;
    bulb.shadow.mapSize.set(1024, 1024);
    const shade = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.22, 20, 1, true), std(0x1d5c34, { side: THREE.DoubleSide, metalness: 0.4 }));
    shade.position.y = -0.3 - drop;
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, drop + 0.2), std(0x111111));
    cord.position.y = -(drop + 0.2) / 2;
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
    this.buildHand();
    this.holding = true;
    this.pull = 0; // 0 … 1: how far back you've drawn your arm (the power)
    this.handX = 0; // -1 … 1: your hand, left … right across your end of the table (pong.js: the mouse)
    this.handY = 0; // -1 … 1: lowered … raised
    this.flick = 0; // 0 … 1 … 0: the follow-through, as it leaves your fingers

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
    this.handAt = new THREE.Vector3();
    this.rest();
  }

  // your throwing hand, first person: the ball sat on your fingertips, the back of your hand
  // towards you, forearm down out of shot to a sleeve. The group's origin is the ball
  buildHand() {
    const h = (this.hand = new THREE.Group());
    h.scale.setScalar(0.9);
    const skin = std(0xe0ac80, { roughness: 0.7 });
    const palm = new THREE.Mesh(new THREE.SphereGeometry(0.034, 14, 10), skin);
    palm.scale.set(1, 0.45, 1.2);
    palm.position.set(0.006, -0.036, 0.042);
    palm.rotation.x = 0.35;
    h.add(palm);
    // three fingers curled under the front of the ball, the thumb up its left side
    const finger = new THREE.CapsuleGeometry(0.0085, 0.028, 4, 8);
    for (const [x, len] of [[-0.012, 1], [0.004, 1.08], [0.02, 0.92]]) {
      const f = new THREE.Mesh(finger, skin);
      f.scale.y = len;
      f.position.set(x, -0.024, 0.002);
      f.rotation.x = -Math.PI / 2 - 0.35;
      h.add(f);
    }
    const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.009, 0.026, 4, 8), skin);
    thumb.position.set(-0.025, -0.008, 0.012);
    thumb.rotation.set(-1.1, 0, 0.35);
    h.add(thumb);
    // the forearm, down and back towards your elbow, then your sleeve
    const wrist = new THREE.Vector3(0.008, -0.045, 0.075);
    const dir = new THREE.Vector3(0.12, -0.6, 0.8).normalize();
    const along = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.024, 0.2, 4, 12), skin);
    arm.position.copy(wrist).addScaledVector(dir, 0.12);
    arm.quaternion.copy(along);
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.048, 0.26, 16), std(0x2b2f4a, { roughness: 0.9 }));
    sleeve.position.copy(wrist).addScaledVector(dir, 0.34);
    sleeve.quaternion.copy(along);
    h.add(arm, sleeve);
    this.scene.add(h);
  }

  /** Are you at your end of the table (in the casino: stepped up to it)? Your hand's only there if you are. */
  get atTable() {
    return this.wing ? this.wing.seat > 0.3 : true;
  }

  buildRoom() {
    const s = this.scene;
    // the floor: dark, scuffed, and tacky with a decade of spilled lager
    const floorTex = texture('planks', { repeat: [10 / (12 * HK), 10 / (12 * HK)] });
    floorTex.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(10, 10), new THREE.MeshStandardMaterial({ map: floorTex, color: 0x9a7a66, roughness: 0.7 }));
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

    // walls: brick-ish, dark (just inside the room's footprint: in the casino nothing past it is drawn)
    // (one brick is the casino's: its painting spans 14 of the hall's units)
    const bk = 14 * HK;
    const brick = texture('brick', { repeat: [7.4 / bk, 3.2 / bk] });
    const brickBack = texture('brick', { repeat: [3.4 / bk, 3.2 / bk] });
    const back = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 3.2), new THREE.MeshStandardMaterial({ map: brickBack, roughness: 0.95 }));
    back.position.set(0, 1.6, -2.36);
    s.add(back);
    const wallMat = new THREE.MeshStandardMaterial({ map: brick, roughness: 0.95 });
    const boards = new THREE.MeshStandardMaterial({ map: texture('planks', { repeat: [7.4 / (12 * HK), 1] }), color: 0x8a6a58, roughness: 0.6 });
    const boardsBack = new THREE.MeshStandardMaterial({ map: texture('planks', { repeat: [3.4 / (12 * HK), 1] }), color: 0x8a6a58, roughness: 0.6 });
    const WAIN = 1.0;
    const wb = new THREE.Mesh(new THREE.PlaneGeometry(3.4, WAIN), boardsBack);
    wb.position.set(0, WAIN / 2, -2.35);
    s.add(wb);
    for (const side of [-1, 1]) {
      const w = new THREE.Mesh(new THREE.PlaneGeometry(7.4, 3.2), wallMat);
      w.position.set(side * 1.68, 1.6, 1.3);
      w.rotation.y = -side * Math.PI / 2;
      s.add(w);
      const wn = new THREE.Mesh(new THREE.PlaneGeometry(7.4, WAIN), boards);
      wn.position.set(side * 1.67, WAIN / 2, 1.3);
      wn.rotation.y = -side * Math.PI / 2;
      s.add(wn);
    }
    this.buildBar(WAIN);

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
    // (over Dave's head, where you look; the title and the score hang on the back wall either side)
    this.neons = [
      neon('Beer Pong', '#ff3fa8', 96, 0, 2.55, -2.34),
      neon('COLD BEER', '#3fe0ff', 70, 1.66, 1.9, -1.1, -Math.PI / 2),
      neon('Dave owes $40', '#ffd23f', 58, -1.66, 1.9, 0.1, Math.PI / 2),
    ];
  }

  /**
   * The sports bar's odds and ends, merged (decor3d.js): the drink rail along the wainscot, beams
   * across the ceiling, a string of bulbs down each wall, two TVs showing the match, a dartboard.
   */
  buildBar(wain) {
    const s = this.scene;
    const kit = new Kit();
    const mats = materialSet();
    // the drink rail, and the skirting
    kit.box('wood', 3.4, 0.05, 0.1, 0, wain, -2.31);
    kit.box('wood', 3.4, 0.1, 0.03, 0, 0.05, -2.34);
    for (const side of [-1, 1]) {
      kit.box('wood', 0.1, 0.05, 7.4, side * 1.63, wain, 1.3);
      kit.box('wood', 0.03, 0.1, 7.4, side * 1.665, 0.05, 1.3);
    }
    // beams across the ceiling, and one down the middle
    for (const z of [-1.7, 0.6, 2.9, 4.7]) kit.box('wood', 3.4, 0.16, 0.18, 0, ROOF - 0.08, z);
    kit.box('wood', 0.14, 0.12, 7.4, 0, ROOF - 0.2, 1.3);
    // string lights: a sagging wire of warm bulbs down each wall, just under the beams
    for (const side of [-1, 1]) {
      const x = side * 1.6;
      const n = 24;
      for (let i = 0; i <= n; i++) {
        const z = -2.3 + (7.2 * i) / n;
        const sag = Math.sin(((i % 6) / 6) * Math.PI) * 0.09; // (it dips between each hook)
        kit.add('lamp', new THREE.SphereGeometry(0.022, 6, 4).translate(x, ROOF - 0.32 - sag, z), i % 3 ? 0xffd890 : 0xffb060);
        if (i < n) kit.add('iron', new THREE.CylinderGeometry(0.003, 0.003, 7.2 / n, 3).rotateX(Math.PI / 2).translate(x, ROOF - 0.29 - sag, z + 3.6 / n));
      }
    }
    // the TVs: black bezels on the side walls by the door
    const tvs = [[-1, 3.0], [1, 3.1]];
    for (const [side, z] of tvs) kit.box('iron', 0.05, 0.56, 0.96, side * 1.65, 2.3, z);
    // the dartboard's black surround
    kit.add('iron', new THREE.CylinderGeometry(0.3, 0.3, 0.04, 24).rotateZ(Math.PI / 2).translate(1.655, 1.75, 1.3));
    kit.build(s, mats);

    // the match, on both screens (somebody's always losing)
    const tv = new THREE.MeshBasicMaterial({ map: texFrom(paint(256, 144, (g, w, h) => {
      g.fillStyle = '#1f7a35';
      g.fillRect(0, 0, w, h);
      for (let x = 0; x < w; x += 32) {
        g.fillStyle = 'rgba(255,255,255,0.06)';
        g.fillRect(x, 0, 16, h);
      }
      g.strokeStyle = 'rgba(255,255,255,0.8)';
      g.lineWidth = 2;
      g.strokeRect(14, 14, w - 28, h - 28);
      g.beginPath();
      g.moveTo(w / 2, 14);
      g.lineTo(w / 2, h - 14);
      g.stroke();
      g.beginPath();
      g.arc(w / 2, h / 2, 20, 0, 7);
      g.stroke();
      g.fillStyle = '#ffe14a';
      for (const [x, y] of [[90, 60], [150, 90], [170, 50], [60, 100]]) g.fillRect(x, y, 4, 8);
      g.fillStyle = 'rgba(0,0,0,0.75)';
      g.fillRect(8, 8, 96, 22);
      g.fillStyle = '#fff';
      g.font = 'bold 14px sans-serif';
      g.fillText("DAV 0 – 3 YOU  88'", 14, 24);
    }), this.renderer) });
    for (const [side, z] of tvs) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(0.88, 0.495), tv);
      m.position.set(side * 1.62, 2.3, z);
      m.rotation.y = -side * Math.PI / 2;
      s.add(m);
    }
    // the dartboard (three darts in the wall beside it: Dave's)
    const board = new THREE.Mesh(new THREE.CircleGeometry(0.23, 40), new THREE.MeshStandardMaterial({ roughness: 0.8, map: texFrom(paint(256, 256, (g) => {
      g.translate(128, 128);
      for (let i = 0; i < 20; i++) {
        const a0 = ((i - 0.5) / 20) * Math.PI * 2;
        const a1 = ((i + 0.5) / 20) * Math.PI * 2;
        for (const [r0, r1, ring] of [[100, 128, 1], [64, 100, 0], [56, 64, 1], [12, 56, 0]]) {
          g.fillStyle = ring ? (i % 2 ? '#c81e2a' : '#1b7a3a') : i % 2 ? '#111' : '#efe2c2';
          g.beginPath();
          g.arc(0, 0, r1, a0, a1);
          g.arc(0, 0, r0, a1, a0, true);
          g.fill();
        }
      }
      g.fillStyle = '#1b7a3a';
      g.beginPath();
      g.arc(0, 0, 12, 0, 7);
      g.fill();
      g.fillStyle = '#c81e2a';
      g.beginPath();
      g.arc(0, 0, 5, 0, 7);
      g.fill();
    }), this.renderer) }));
    board.position.set(1.63, 1.75, 1.3);
    board.rotation.y = -Math.PI / 2;
    s.add(board);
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
    // yours leaves from your fingers (pong-math throws from a fixed spot at the table's end: the
    // first few frames ease from one into the other)
    const mine = sim.path[0][2] > 0;
    const off = mine && this.holding && this.atTable ? this.ball.position.clone().sub(new THREE.Vector3(...sim.path[0])) : null;
    this.holding = false;
    this.aim(null);
    this.pull = 0;
    if (mine) this.tween(0.35, (k) => (this.flick = Math.sin(k * Math.PI)));
    this.flight = { path: sim.path, hits: sim.hits, k: 0, fired: 0, onHit, done, off };
  }

  /** How much of the hand-to-arc ease is left at frame f of your throw (1 → 0). */
  static ease(f) {
    const u = Math.max(0, 1 - f / RELEASE);
    return u * u;
  }

  /** Show where you're aiming (null hides it). path: dots along the first part of the arc. */
  aim(spot, path = null) {
    this.reticle.visible = !!spot;
    if (spot) this.reticle.position.set(spot.x, spot.y + 0.004, spot.z);
    const shown = path ? Math.floor(path.length * 0.55) : 0;
    // (from the ball in your hand, like the throw itself)
    const off = path && this.holding && this.atTable ? this.ball.position.clone().sub(new THREE.Vector3(...path[0])) : null;
    this.dots.forEach((d, i) => {
      const f = Math.floor((i / this.dots.length) * shown);
      d.visible = !!path && f > 1 && f < shown;
      if (!d.visible) return;
      d.position.set(...path[f]);
      if (off) d.position.addScaledVector(off, PongRoom.ease(f));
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
      if (f.off) this.ball.position.addScaledVector(f.off, PongRoom.ease(f.k));
      while (f.fired < f.hits.length && f.hits[f.fired].i <= i) f.onHit?.(f.hits[f.fired++].kind);
      if (i >= f.path.length - 1) {
        this.flight = null;
        f.done?.();
      }
    }
    // your hand: in front of your right shoulder, wherever the mouse has steered it (left / right
    // across your end of the table, up / down), trembling with the drink; drawn back toward you (and
    // the wrist cocked) as you pull for power, flicked forward as it goes
    const tr = this.drunk * 0.0025;
    const hx = THREE.MathUtils.clamp(this.handX, -1.4, 1.4);
    const hy = THREE.MathUtils.clamp(this.handY, -1.4, 1.4);
    const z = STAND_Z - 0.48 + this.pull * 0.15 - this.flick * 0.12;
    const up = hy > 0 ? hy * 0.1 : hy * 0.06; // (lower than that and it's out of sight)
    this.handAt.set(0.15 + hx * 0.2 + Math.sin(t * 23) * tr, this.eye - 0.3 + up - this.pull * 0.05 + this.flick * 0.05 + Math.sin(t * 31) * tr, z);
    const here = this.atTable;
    this.hand.visible = here;
    this.hand.position.copy(this.handAt);
    // the hand turns a little toward where it's throwing, and tips as it goes across
    this.hand.rotation.set(this.pull * 0.5 - this.flick * 0.6 - hy * 0.12, -hx * 0.22, -hx * 0.1);
    if (!f && this.holding) {
      if (here) this.ball.position.copy(this.handAt);
      else this.ball.position.copy(BALL_REST); // nobody at the table: it's waiting by your cups
    }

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

    // the camera: your eyes, standing at your end, looking down the table (on its own, on a
    // portrait phone, a step further back so the table fits); drunk, the whole room sways
    const narrow = this.wing ? 0 : Math.max(0, 1 - this.camera.aspect);
    const ez = STAND_Z + narrow * 0.5;
    this.camera.position.set(Math.sin(t * 0.7) * 0.035 * sway, this.eye + Math.sin(t * 1.1) * 0.015 * sway, ez);
    this.focus.set(Math.sin(t * 0.5) * 0.03 * sway, this.eye - Math.tan(LOOK_DOWN) * 2 + this.gulp * 1.2, ez - 2);
    this.camera.lookAt(this.focus);
    this.camera.rotation.z += Math.sin(t * 0.45) * 0.025 * sway;
  }
}
