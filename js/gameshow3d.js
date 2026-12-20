// 🎡 WHEEL OF MISFORTUNE, in 3D: Studio 7, seen from your own eyes behind the contestant's podium. A
// giant upright prize wheel with chunky pegs, a rubber flapper and chasing bulbs, sweeping studio
// lights, two bleachers of cardboard-cutout audience (cheaper than people, and they never ask for the
// bathroom), an APPLAUSE sign, an ON AIR sign, and the host, Chip Chipperson, in sequins, with hair
// you could lose a microphone in. Everything you press is on your podium: a screen, a big red buzzer
// and whatever the producers want you to answer. Or grab the wheel itself and pull it down.
// Round 2 brings on three Daves, holding their briefcases up for you to pick. Sometimes a goat
// wanders through. It's live TV.

import * as THREE from 'three';
import { Stage3D, texFrom } from './kitchen3d.js';
import { buildAvatar, animateAvatar } from './avatar.js';
import { buildDave } from './dave.js';
import { paint, Bubble, Clickables, Primer, keepShaders, standAt } from './heist3d.js';
import { WEDGES, PEGS } from './gameshow-math.js';

const lerp = THREE.MathUtils.lerp;
const ease = (dt, k) => 1 - Math.exp(-dt * k);
const TAU = Math.PI * 2;
const FONT = 'Inter, system-ui, sans-serif';
const std = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...extra });
function mesh(geo, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  return m;
}
const box = (w, h, d, mat, x, y, z) => mesh(new THREE.BoxGeometry(w, h, d), mat, x, y, z);
const calm = () => document.body.classList.contains('reduce-motion');

const R = 1.9; // the wheel's radius
const HUB = new THREE.Vector3(0, 2.55, -0.6);
const MIN_TRAVEL = 60; // pegs: every spin goes round at least once and a quarter
const DECEL = 30; // pegs/s²: how a free wheel slows (the real stop is worked out to land on the prize)
const DAVE_X = [-1.0, 0.6, 2.2];
const DAVE_Z = 2.2;
const YOU = new THREE.Vector3(0.8, 2.9, 6.5); // your eyes, behind your podium (2.9: the room's eye height)
const PODIUM = new THREE.Vector3(0.8, 0, 4.6);
const LOOK_WHEEL = new THREE.Vector3(-0.4, 2.0, 0); // the wheel, with Chip on the left of it
const LOOK_DAVES = new THREE.Vector3(0.6, 2.0, DAVE_Z);
const BANNER_AT = new THREE.Vector3(0, 1.05, 1.2); // big words, low in front of the wheel (the flapper stays in view)
const ZERO = new THREE.Vector2();
// Chip Chipperson: sequins, big blond hair, a mustache you could hang a coat on, and a gold mic
export const HOST_LOOK = { skin: '#e0ac69', hair: 'afro', hairColor: '#e8c46a', facial: 'mustache', face: 'grin', top: 'sequin', shirt: '#ff2d9a', pants: '#241034', shoes: '#e8c35a', held: 'mic', build: 'regular' };

// ---------- 🖌️ the expensive pictures, painted once a visit, a bit at a time, while nothing's happening ----------
/** A picture painted in n slices: draw(g, i) paints slice i. .canvas finishes it off if it has to. */
function slowPaint(w, h, n, draw) {
  let c = null;
  let i = 0;
  return {
    get done() {
      return i >= n;
    },
    /** One more slice. True: there's more to do. */
    step() {
      c ??= paint(w, h);
      if (i < n) draw(c.getContext('2d'), i++);
      return i < n;
    },
    get canvas() {
      while (this.step());
      return c;
    },
  };
}
// the wheel's face: a wedge a slice
const FACE = slowPaint(1024, 1024, WEDGES.length, (g, i) => {
  const c = 512;
  const ang = (p) => -Math.PI / 2 + (p / PEGS) * TAU; // clockwise from the top
  const w = WEDGES[i];
  g.beginPath();
  g.moveTo(c, c);
  g.arc(c, c, 510, ang(w.start), ang(w.end));
  g.closePath();
  g.fillStyle = w.color;
  g.fill();
  g.strokeStyle = '#ffe9a8';
  g.lineWidth = 6;
  g.stroke();
  // the label runs along the radius, from the hub outwards
  g.save();
  g.translate(c, c);
  g.rotate(ang((w.start + w.end) / 2));
  const across = ((w.pegs / PEGS) * TAU * 400) | 0; // how wide the wedge is, where the text sits
  const text = w.pegs > 1 ? `${w.label} ${w.emoji}` : w.label;
  let size = Math.min(54, across * 0.62);
  g.font = `900 ${size}px Georgia, serif`;
  while (g.measureText(text).width > 360 && size > 12) g.font = `900 ${(size -= 2)}px Georgia, serif`;
  g.fillStyle = w.ink;
  g.textAlign = 'right';
  g.textBaseline = 'middle';
  g.fillText(text, 490, 2);
  g.restore();
});
// the audience: twenty cardboard cutouts, one sheet (one texture, one material for all of them), a cutout a slice
const SHIRTS = ['#ff2d9a', '#2de0ff', '#ffd23f', '#7bc96f', '#ff9a3d', '#ffffff', '#8a4bff'];
const SKINS = ['#ffdbac', '#f1c27d', '#e0ac69', '#c68642', '#8d5524'];
const CROWD = slowPaint(640, 768, 20, (g, i) => {
  g.save();
  g.translate((i % 5) * 128, ((i / 5) | 0) * 192);
  g.fillStyle = SHIRTS[(Math.random() * SHIRTS.length) | 0];
  g.beginPath();
  g.ellipse(64, 170, 52, 60, 0, Math.PI, 0);
  g.fill();
  g.fillStyle = SKINS[(Math.random() * SKINS.length) | 0];
  g.beginPath();
  g.arc(64, 72, 38, 0, TAU);
  g.fill();
  g.fillStyle = '#1c120c';
  g.fillRect(48, 62, 7, 9);
  g.fillRect(73, 62, 7, 9);
  g.lineWidth = 5;
  g.strokeStyle = '#7a1d1d';
  g.beginPath();
  g.arc(64, 82, 16, 0.15 * Math.PI, 0.85 * Math.PI);
  g.stroke();
  g.restore();
});
// painted early, in idle moments, a few slices at a time (never one long go: the casino's just opened)
const later = (fn) => (window.requestIdleCallback ? requestIdleCallback(fn, { timeout: 1000 }) : setTimeout(() => fn(null), 50));
function paintSome(dl) {
  const t0 = performance.now();
  const more = () => performance.now() - t0 < 5 && (!dl || dl.didTimeout || dl.timeRemaining() > 2);
  for (const p of [FACE, CROWD]) {
    while (!p.done) {
      p.step();
      if (!more()) return void later(paintSome);
    }
  }
}
if (typeof window !== 'undefined') later(paintSome);

export class Studio extends Stage3D {
  /** look: yours (you're behind your own eyes now: it's not drawn, but the casino passes it). */
  constructor(container, look) {
    super(container, 58);
    const s = this.scene;
    this.look = look;
    s.background = new THREE.Color(0x0a0620);
    s.fog = new THREE.Fog(0x0a0620, 12, 26);
    s.add(new THREE.HemisphereLight(0xc8b8ff, 0x1a0830, 0.5));
    const key = new THREE.SpotLight(0xfff4e0, 120, 22, 0.5, 0.5, 1.2);
    key.position.set(0, 9, 6);
    key.target.position.copy(HUB);
    // (no shadows in here: a shadow pass is a set of shaders of its own that only compile on the frame
    // they're first drawn, and the sweeping lights hide them anyway)
    s.add(key, key.target);
    // the spotlight on you (well, on your podium: you're behind your eyes)
    this.spot = new THREE.SpotLight(0xffffff, 50, 14, 0.3, 0.4, 1.2);
    this.spot.position.set(PODIUM.x, 8, PODIUM.z + 1.4);
    this.spot.target.position.copy(PODIUM);
    s.add(this.spot, this.spot.target);
    // three coloured lights sweeping over the stage
    this.sweep = [0xff2d9a, 0x2de0ff, 0xffd23f].map((c, i) => {
      const l = new THREE.SpotLight(c, 70, 18, 0.32, 0.6, 1.3);
      l.position.set((i - 1) * 4, 7.5, 3);
      s.add(l, l.target);
      return l;
    });
    this.clicks = new Clickables(this);
    this.theta = 0; // the wheel's turn, in pegs, clockwise
    this.spinning = null; // { v0, a, t, d, from, onTick, onDone }
    this.flap = 0;
    this.talking = false; // Chip's free arm waves when he talks
    this.crowd = 'idle'; // idle | cheer | boo
    this.applause = false;
    this.goatWalk = null;
    this.daves = [];
    this.drops = [];
    this.reaction = null; // you, reacting: { kind: 'facepalm' | 'flex', t }
    this.lookAt = 'wheel'; // 'wheel' | 'daves'
    this.focus = LOOK_WHEEL.clone();
    this.pointer = null; // where the mouse is: your eyes drift that way, a little
    this.pt = new THREE.Vector2();
    this.lk = new THREE.Vector2();
    this.lookFree = true;
    this.hot = null;
    this.ready = false; // the wheel's waiting for a spin
    this.live = false; // ON AIR
    this.lcdText = ''; // what the podium screen says
    this.built = false;
    this.bubble = new Bubble(this, { px: 380, frac: 0.36 });
    this.shout = new Bubble(this, { px: 440, frac: 0.45, banner: true });
    s.add(this.bubble.sprite, this.shout.sprite);
    // the set goes up a slice at a time in idle moments (never all on the frame the producers come for
    // you), the cast that comes on later too, hidden; then its shaders get ready, and only then is it seen
    this.primer = new Primer(this);
    this.primer.add(
      () => this.buildSet(),
      () => (FACE.done ? void this.buildWheel() : (FACE.step(), true)), // (the face's painted first, a wedge at a go)
      () => (CROWD.done ? void this.buildAudience() : (CROWD.step(), true)),
      () => this.buildPodium(),
      () => this.buildHost(),
      ...[0, 1, 2].map((i) => () => this.buildDave(i)),
      () => this.buildGoat(),
      () => this.buildDrops(),
      () => void (this.built = true)
    );
    this.primer.start();
  }

  buildHost() {
    this.host = buildAvatar(HOST_LOOK);
    this.host.root.scale.setScalar(0.85);
    this.host.root.position.set(-2.4, 1.46 * 0.85, 1);
    this.host.root.rotation.y = 0.5; // to you, and the camera, which in his mind are the same
    this.scene.add(this.host.root);
  }

  /** A studio set up ahead of time (behind the loading curtain, main.js venues) made ready for the
   *  show. Nothing to swap: you're behind your own eyes, so your look's never on the set. Once. */
  adopt(look) {
    if (this.adopted) return false;
    this.adopted = true;
    this.look = look;
    this.changed = false;
    return true;
  }

  buildSet() {
    const s = this.scene;
    // a shiny black floor with neon rings
    const floorTex = texFrom(paint(512, 512, (g) => {
      g.fillStyle = '#120a24';
      g.fillRect(0, 0, 512, 512);
      for (let r = 40; r < 256; r += 36) {
        g.strokeStyle = r % 72 < 36 ? 'rgba(255, 45, 154, 0.6)' : 'rgba(45, 224, 255, 0.5)';
        g.lineWidth = 4;
        g.beginPath();
        g.arc(256, 256, r, 0, TAU);
        g.stroke();
      }
    }), this.renderer);
    const floor = mesh(new THREE.CircleGeometry(16, 64), new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.25, metalness: 0.4 }));
    floor.rotation.x = -Math.PI / 2;
    s.add(floor);
    // the back wall: a curtain of tinsel
    const tinsel = texFrom(paint(256, 256, (g) => {
      g.fillStyle = '#2a0f4a';
      g.fillRect(0, 0, 256, 256);
      for (let x = 0; x < 256; x += 3) {
        g.fillStyle = `hsla(${280 + Math.random() * 60}, 80%, ${30 + Math.random() * 40}%, 0.9)`;
        g.fillRect(x, 0, 2, 256);
      }
    }), this.renderer);
    tinsel.wrapS = THREE.RepeatWrapping;
    tinsel.repeat.set(6, 1);
    s.add(mesh(new THREE.PlaneGeometry(26, 9), new THREE.MeshStandardMaterial({ map: tinsel, metalness: 0.7, roughness: 0.35 }), 0, 4.5, -4));
    // the APPLAUSE sign, which the audience obeys absolutely, and ON AIR, which everyone obeys
    const lightbox = (text, ink, x, y) => {
      const c = paint(512, 128, (g) => {
        g.fillStyle = '#300';
        g.fillRect(0, 0, 512, 128);
        g.strokeStyle = ink;
        g.lineWidth = 8;
        g.strokeRect(6, 6, 500, 116);
        g.fillStyle = ink;
        g.font = '900 78px Georgia, serif';
        g.textAlign = 'center';
        g.fillText(text, 256, 92);
      });
      const t = texFrom(c, this.renderer);
      const m = new THREE.MeshStandardMaterial({ color: 0x331111, map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.05 });
      const frame = std(0x111111, { metalness: 0.6 });
      s.add(box(2.0, 0.5, 0.12, [frame, frame, frame, frame, m, frame], x, y, -1.2));
      return m;
    };
    // (both up on the right: the top left is where Chip's words go, over his hair)
    this.signMat = lightbox('APPLAUSE', '#ff5050', 3.1, 4.95);
    this.airMat = lightbox('ON AIR', '#ff3c3c', 3.1, 4.35);
    this.onAir(this.live);
  }

  buildWheel() {
    const s = this.scene;
    const gold = std(0xffc94a, { metalness: 1, roughness: 0.25 });
    // the stand: two legs and a base
    for (const side of [-1, 1]) {
      const leg = box(0.18, 2.8, 0.18, gold, side * 0.9, 1.15, -0.85);
      leg.rotation.z = side * 0.32;
      s.add(leg);
    }
    s.add(box(2.6, 0.18, 0.9, std(0x2a1640, { metalness: 0.5 }), 0, 0.09, -0.8));

    const face = texFrom(FACE.canvas, this.renderer);
    const wheel = (this.wheel = new THREE.Group());
    wheel.position.copy(HUB);
    s.add(wheel);
    const disc = mesh(new THREE.CircleGeometry(R, 96), new THREE.MeshStandardMaterial({ map: face, roughness: 0.4 }), 0, 0, 0.11); // just in front of the backing's face (0.1), or they z-fight
    wheel.add(disc);
    const back = mesh(new THREE.CylinderGeometry(R + 0.06, R + 0.06, 0.2, 64), std(0x3a1a5a, { metalness: 0.5 }));
    back.rotation.x = Math.PI / 2;
    wheel.add(back);
    wheel.add(mesh(new THREE.TorusGeometry(R + 0.04, 0.07, 10, 96), gold, 0, 0, 0.1));
    const hub = mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.16, 32), gold, 0, 0, 0.18);
    hub.rotation.x = Math.PI / 2;
    wheel.add(hub);
    // the pegs, one on every wedge line (and in between), right at the rim: one draw for all of them
    const pegs = (this.pegs = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.035, 0.035, 0.22, 10), std(0xeeeeee, { metalness: 1, roughness: 0.15 }), PEGS));
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2);
    const one = new THREE.Vector3(1, 1, 1);
    const p3 = new THREE.Vector3();
    for (let p = 0; p < PEGS; p++) {
      const a = (p / PEGS) * TAU;
      pegs.setMatrixAt(p, m4.compose(p3.set(Math.sin(a) * (R - 0.08), Math.cos(a) * (R - 0.08), 0.2), q, one));
    }
    wheel.add(pegs);
    this.clicks.add(wheel, 'wheel');
    // chasing bulbs round the rim (they don't spin with the wheel): every fourth one lights together
    this.bulbs = [0, 1, 2, 3].map(() => new THREE.MeshStandardMaterial({ color: 0xfff0c0, emissive: 0xffd070, emissiveIntensity: 1 }));
    const bulbGeo = new THREE.SphereGeometry(0.07, 10, 8);
    for (let i = 0; i < 32; i++) {
      const a = (i / 32) * TAU;
      s.add(mesh(bulbGeo, this.bulbs[i % 4], HUB.x + Math.sin(a) * (R + 0.22), HUB.y + Math.cos(a) * (R + 0.22), HUB.z + 0.05));
    }
    // the flapper: a red rubber tongue at the top, pivoting from above, slapped by every peg
    const flapper = (this.flapper = new THREE.Group());
    flapper.position.set(HUB.x, HUB.y + R + 0.3, HUB.z + 0.3);
    const tongue = mesh(new THREE.ConeGeometry(0.13, 0.5, 4), std(0xe01030, { roughness: 0.4 }), 0, -0.25, 0);
    tongue.rotation.x = Math.PI; // point down into the pegs
    flapper.add(tongue);
    flapper.add(mesh(new THREE.SphereGeometry(0.09, 12, 8), gold));
    s.add(flapper);
  }

  buildAudience() {
    const s = this.scene;
    const bleacher = std(0x241034, { metalness: 0.3 });
    const cutout = new THREE.MeshStandardMaterial({ map: texFrom(CROWD.canvas, this.renderer), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.9 });
    this.fans = [];
    let n = 0;
    for (const side of [-1, 1]) {
      for (let row = 0; row < 2; row++) {
        s.add(box(1.0, 0.4 + row * 0.5, 5.2, bleacher, side * (5.1 + row * 0.95), 0.2 + row * 0.25, 0.4));
        for (let i = 0; i < 5; i++, n++) {
          // a cardboard cutout: a smiling person, painted on, with a stick at the back
          const geo = new THREE.PlaneGeometry(0.75, 1.12);
          const uv = geo.attributes.uv;
          const col = n % 5;
          const r = (n / 5) | 0;
          for (let k = 0; k < uv.count; k++) uv.setXY(k, (col + uv.getX(k)) / 5, 1 - (r + 1 - uv.getY(k)) / 4);
          const cut = mesh(geo, cutout, 0, 0.3, 0);
          const fan = new THREE.Group();
          fan.position.set(side * (5.1 + row * 0.95), 0.95 + row * 0.5, -1.4 + i * 1.0);
          fan.rotation.y = -side * 1.1;
          fan.add(cut);
          s.add(fan);
          this.fans.push({ g: fan, y: fan.position.y, phase: Math.random() * TAU });
        }
      }
    }
  }

  // ---------- 🎛️ your podium: a screen, a buzzer, and the answers ----------
  buildPodium() {
    const p = (this.podium = new THREE.Group());
    p.position.copy(PODIUM);
    const purple = std(0x8a4bff, { metalness: 0.5, roughness: 0.3 });
    const gold = std(0xffc94a, { metalness: 1, roughness: 0.25 });
    const body = box(0.9, 1.85, 0.55, purple, 0, 0.925, 0);
    p.add(body, box(0.94, 0.06, 0.59, gold, 0, 1.85, 0));
    // the name card, out front for the cameras: the producers call everyone YOU
    const card = texFrom(paint(256, 128, (g) => {
      g.fillStyle = '#ffd23f';
      g.fillRect(0, 0, 256, 128);
      g.fillStyle = '#3a1004';
      g.font = '900 54px Georgia, serif';
      g.textAlign = 'center';
      g.fillText('YOU', 128, 86);
    }), this.renderer);
    const name = mesh(new THREE.PlaneGeometry(0.7, 0.35), new THREE.MeshStandardMaterial({ map: card, roughness: 0.5 }), 0, 1.25, -0.28);
    name.rotation.y = Math.PI;
    p.add(name);
    // the console on top, tilted up at you
    const con = (this.console = new THREE.Group());
    con.position.set(0, 2.05, 0.02);
    con.rotation.x = 0.75;
    p.add(con);
    con.add(box(0.95, 0.07, 0.62, std(0x1a0e30, { metalness: 0.4, roughness: 0.4 }), 0, 0, 0));
    // the screen: the buy-in, the prize, Chip's offer
    this.lcdCanvas = paint(512, 128);
    this.lcdTex = texFrom(this.lcdCanvas, this.renderer);
    const lcd = mesh(new THREE.PlaneGeometry(0.84, 0.21), new THREE.MeshBasicMaterial({ map: this.lcdTex, toneMapped: false }), 0, 0.037, -0.17);
    lcd.rotation.x = -Math.PI / 2;
    con.add(lcd);
    // the power bar under it, while you hold the buzzer
    this.bar = box(0.8, 0.012, 0.035, new THREE.MeshBasicMaterial({ color: 0xff2d9a, toneMapped: false }), 0, 0.042, -0.03);
    this.bar.visible = false;
    con.add(this.bar);
    // the big red buzzer: hold it, let go, the wheel goes
    const buzz = (this.buzzer = new THREE.Group());
    buzz.position.set(0, 0.035, 0.13);
    buzz.add(mesh(new THREE.CylinderGeometry(0.15, 0.16, 0.04, 28), gold));
    this.buzzMat = std(0xe01030, { emissive: 0xff1030, emissiveIntensity: 0.3, roughness: 0.3 });
    this.buzzCap = mesh(new THREE.CylinderGeometry(0.12, 0.13, 0.07, 28), this.buzzMat, 0, 0.05, 0);
    buzz.add(this.buzzCap);
    buzz.visible = false;
    con.add(buzz);
    this.clicks.add(buzz, 'spin');
    // up to four answer keys, labelled with whatever you're being asked (buttons())
    const keyGeo = new THREE.BoxGeometry(1, 1, 1);
    this.keys = [0, 1, 2, 3].map(() => {
      const c = paint(256, 112);
      const tex = texFrom(c, this.renderer);
      const top = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false });
      const side = std(0xffd23f, { emissive: 0xffffff, emissiveIntensity: 0, metalness: 0.3, roughness: 0.4 });
      const m = new THREE.Mesh(keyGeo, [side, side, top, side, side, side]);
      const g = new THREE.Group();
      g.add(m);
      g.visible = false;
      con.add(g);
      this.clicks.add(g, null);
      return { g, m, c, tex, side, id: null };
    });
    this.scene.add(p);
    this.screen(this.lcdText);
  }

  /** What the podium screen says. */
  screen(text) {
    this.lcdText = text;
    if (!this.lcdCanvas) return; // (the podium's not up yet: it's painted when it is)
    const g = this.lcdCanvas.getContext('2d');
    g.fillStyle = '#05030c';
    g.fillRect(0, 0, 512, 128);
    g.strokeStyle = 'rgba(255, 210, 63, 0.5)';
    g.lineWidth = 4;
    g.strokeRect(4, 4, 504, 120);
    let size = 58;
    g.font = `800 ${size}px ${FONT}`;
    while (g.measureText(text).width > 470 && size > 20) g.font = `800 ${(size -= 3)}px ${FONT}`;
    g.fillStyle = '#ffd23f';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text || '🎡 · · ·', 256, 66);
    this.lcdTex.needsUpdate = true;
  }

  /**
   * The keys on your podium: [{ id, label, cls }] (null: none). Up to three in a row; four is one
   * wide one (DEAL) over three small ones. They light up under the mouse (aim()).
   */
  buttons(list) {
    this.clearIn = 0;
    if (list?.length) this.finishJobs();
    for (const k of this.keys || []) {
      k.g.visible = false;
      k.g.userData.click = k.id = null;
      k.m.position.y = 0;
    }
    if (!list?.length) return;
    const W = 0.86;
    const gap = 0.04;
    const n = Math.min(4, list.length);
    const slots =
      n === 4
        ? [[0, 0.07, W, 0.1], ...[0, 1, 2].map((i) => [-W / 2 + (W - 2 * gap) / 6 + i * ((W - 2 * gap) / 3 + gap), 0.2, (W - 2 * gap) / 3, 0.1])]
        : list.slice(0, n).map((_, i) => {
            const w = (W - gap * (n - 1)) / n;
            return [-W / 2 + w / 2 + i * (w + gap), 0.15, w, 0.16];
          });
    list.slice(0, n).forEach((b, i) => {
      const k = this.keys[i];
      const [x, z, w, d] = slots[i];
      k.id = k.g.userData.click = b.id;
      k.g.position.set(x, 0.035, z);
      k.m.scale.set(w, 0.05, d);
      k.side.color.setHex(b.cls === 'gold' ? 0xffd23f : 0xb7a6ff);
      // the label, drawn so it isn't squashed by the key's shape
      const g = k.c.getContext('2d');
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.fillStyle = b.cls === 'gold' ? '#ffd23f' : '#cfc4ff';
      g.fillRect(0, 0, 256, 112);
      const sx = (256 * d) / (112 * w);
      g.setTransform(sx, 0, 0, 1, 128 * (1 - sx), 0);
      let size = 44;
      g.font = `900 ${size}px ${FONT}`;
      while (g.measureText(b.label).width * sx > 240 && size > 14) g.font = `900 ${(size -= 2)}px ${FONT}`;
      g.fillStyle = '#2a1004';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(b.label, 128, 58);
      g.setTransform(1, 0, 0, 1, 0, 0);
      k.tex.needsUpdate = true;
      k.g.visible = true;
    });
  }

  /** You pressed one: it goes down, and the keys go away a moment later. */
  press(id) {
    const k = this.keys.find((x) => x.id === id);
    if (k) k.m.position.y = -0.025;
    this.clearIn = 0.3;
  }

  /** The wheel's waiting for a spin (the buzzer's out, and the wheel's yours to grab). */
  spinReady(on) {
    if (on) this.finishJobs();
    this.ready = on;
    if (!this.buzzer) return;
    this.buzzer.visible = on;
    if (!on) this.power(null);
  }
  /** How hard you're holding the buzzer (0…1), or null: you aren't. */
  power(p) {
    if (!this.bar) return;
    this.bar.visible = p != null;
    if (p != null) this.bar.scale.x = Math.max(0.02, p);
    this.buzzCap.position.y = p != null ? 0.03 : 0.05;
  }

  /** Chip says something: a bubble over his hair. */
  say(text) {
    this.finishJobs();
    this.talking = true;
    this.bubble.show(text, { follow: this.host.head, lift: 0.85 });
  }
  quiet() {
    this.bubble.hide();
    this.talking = false;
  }
  /** Big words in front of the wheel: what it landed on. */
  banner(text, cls = '') {
    this.shout.show(text, { cls, secs: 1.8, at: BANNER_AT });
  }
  /** You, reacting, from behind your own eyes: a facepalm (you look at your shoes) or a little jump. */
  react(kind) {
    this.reaction = kind ? { kind, t: 0 } : null;
  }
  /** The show's over: you're on your feet behind your podium, where your eyes were. */
  standHere() {
    standAt(this, YOU, LOOK_WHEEL);
  }
  onAir(on) {
    this.live = on;
    if (this.airMat) this.airMat.emissiveIntensity = on ? 1.4 : 0.05;
  }

  /** The mouse moved (null: it left): what it's over (keys light up), and where your eyes drift. */
  aim(x, y) {
    if (x == null) {
      this.pointer = null;
      this.hot = null;
    } else {
      this.pointer = this.clicks.ndc(x, y, this.pt);
      this.hot = this.clicks.at(x, y)?.id ?? null;
    }
    return this.hot;
  }

  // ---------- 🎡 the wheel ----------
  /** Your hand is on the wheel: it follows you (pegs, clockwise), ticking as it goes. */
  nudge(d, onTick) {
    if (this.spinning) return;
    const before = Math.floor(this.theta);
    this.theta += d;
    if (Math.floor(this.theta) !== before) (this.flap = 1), onTick?.(0.3);
  }

  /**
   * Let go at v0 pegs/s. It slows like a heavy wheel would, but the stopping point is worked out so
   * the flapper ends on `target` (pegs clockwise from the top of the wheel's face: the prize).
   */
  spin(v0, target, onTick, onDone) {
    const natural = Math.max(MIN_TRAVEL, (v0 * v0) / (2 * DECEL));
    // where the wheel must stop: the face's `target` under the flapper, i.e. theta ≡ -target
    const end0 = this.theta + natural;
    const want = (((-target - end0) % PEGS) + PEGS) % PEGS;
    const d = natural + want;
    this.spinning = { v0, a: (v0 * v0) / (2 * d), d, t: 0, from: this.theta, onTick, onDone };
  }

  // ---------- 🐐 the goat ----------
  buildGoat() {
    const g = (this.goatMesh = new THREE.Group());
    const fur = std(0xf2ede0, { roughness: 1 });
    const dark = std(0x3a2a1a);
    g.add(box(0.75, 0.38, 0.34, fur, 0, 0.62, 0));
    const head = (this.goatHead = new THREE.Group());
    head.position.set(0.42, 0.85, 0);
    head.add(box(0.3, 0.22, 0.2, fur, 0.08, 0, 0));
    head.add(box(0.08, 0.14, 0.05, dark, 0.2, -0.16, 0)); // the beard
    for (const z of [-0.07, 0.07]) {
      const horn = mesh(new THREE.ConeGeometry(0.035, 0.2, 6), dark, -0.02, 0.17, z);
      horn.rotation.z = 0.5;
      head.add(horn);
      head.add(box(0.03, 0.03, 0.03, dark, 0.14, 0.04, z * 1.2)); // eyes, sideways, judging you
    }
    g.add(head);
    this.goatLegs = [[-0.27, -0.11], [-0.27, 0.11], [0.27, -0.11], [0.27, 0.11]].map(([x, z]) => {
      const leg = new THREE.Group();
      leg.position.set(x, 0.45, z);
      leg.add(box(0.07, 0.45, 0.07, fur, 0, -0.22, 0));
      g.add(leg);
      return leg;
    });
    g.visible = false;
    this.scene.add(g);
  }

  goat(onBleat) {
    this.finishJobs();
    this.goatMesh.visible = true;
    this.goatMesh.position.set(-7, 0, 2.6);
    this.goatWalk = { paused: 0, bleated: false, onBleat };
  }

  // ---------- 💼 three Daves with briefcases ----------
  buildDave(i) {
    const a = buildDave();
    a.root.scale.setScalar(0.6);
    a.root.position.set(8 + i * 1.5, 0.9, DAVE_Z);
    a.root.visible = false;
    a.mug.visible = false; // hands full: one briefcase each, by order of the producers
    const num = texFrom(paint(128, 96, (g) => {
      g.fillStyle = '#4a2a12';
      g.fillRect(0, 0, 128, 96);
      g.fillStyle = '#ffd23f';
      g.font = '900 64px Georgia, serif';
      g.textAlign = 'center';
      g.fillText(String(i + 1), 64, 72);
    }), this.renderer);
    const leather = std(0x4a2a12, { roughness: 0.5 });
    // held up over his head, for you to pick
    const brief = new THREE.Group();
    brief.add(box(0.62, 0.44, 0.16, [leather, leather, leather, leather, new THREE.MeshStandardMaterial({ map: num }), leather], 0, 0, 0));
    brief.add(mesh(new THREE.TorusGeometry(0.08, 0.02, 6, 12, Math.PI), std(0xffc94a, { metalness: 1 }), 0, 0.22, 0));
    brief.position.set(0, -1.12, 0);
    brief.rotation.x = 2.6; // (upright, with his arm up at -2.6)
    a.armR.g.add(brief);
    this.clicks.add(brief, String(i));
    // the sign that comes out of it: ×10, ×1 or an IOU (painted when it opens)
    const c = paint(256, 128);
    const tex = texFrom(c, this.renderer);
    const sign = mesh(new THREE.PlaneGeometry(1.0, 0.5), new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }));
    sign.position.set(DAVE_X[i], 3.15, DAVE_Z + 0.1);
    sign.visible = false;
    this.scene.add(a.root, sign);
    this.daves[i] = { a, x: DAVE_X[i], brief, mood: 'nervous', sign, c, tex };
  }

  bringDaves() {
    this.finishJobs();
    this.lookAt = 'daves';
    this.daves.forEach((d, i) => {
      d.mood = 'nervous';
      d.sign.visible = false;
      d.a.root.visible = true;
      d.a.root.position.x = 8 + i * 1.5;
      const from = d.a.root.position.x;
      this.tween(1.6 + i * 0.25, (k) => (d.a.root.position.x = lerp(from, d.x, 1 - (1 - k) ** 2)));
    });
  }

  /** Dave `i` opens his briefcase: ×10 (he dabs), ×1 (he shrugs) or an IOU (in his own handwriting). */
  openCase(i, value) {
    this.finishJobs();
    const d = this.daves[i];
    if (!d) return;
    const text = value === 0 ? 'IOU' : `×${value}`;
    const g = d.c.getContext('2d');
    g.fillStyle = value === 10 ? '#ffd23f' : value === 1 ? '#fff4d6' : '#f4f0e0';
    g.fillRect(0, 0, 256, 128);
    g.fillStyle = value === 0 ? '#2d5aa8' : '#3a1004';
    g.font = value === 0 ? 'italic 900 70px "Comic Sans MS", cursive' : '900 84px Georgia, serif';
    g.textAlign = 'center';
    g.fillText(text, 128, 96);
    if (!value) {
      g.font = 'italic 20px "Comic Sans MS", cursive';
      g.fillText('- Dave', 200, 120);
    }
    d.tex.needsUpdate = true;
    const sign = d.sign;
    sign.scale.setScalar(0.01);
    sign.visible = true;
    this.tween(0.45, (k) => sign.scale.setScalar(Math.max(0.01, Math.sin(k * 2.2) * 1.15)));
    d.mood = value === 10 ? 'dab' : value === 1 ? 'shrug' : 'sorry';
  }

  // Dave's sweat: a few drops, shared, reused
  buildDrops() {
    const geo = new THREE.SphereGeometry(0.04, 8, 6);
    const mat = new THREE.MeshStandardMaterial({ color: 0x9ad8ff, roughness: 0.1, transparent: true, opacity: 0.85 });
    for (let i = 0; i < 12; i++) {
      const m = mesh(geo, mat);
      m.visible = false;
      this.scene.add(m);
      this.drops.push({ m, t: 0 });
    }
  }

  /** Everything not built yet, now (it's needed this instant). */
  finishJobs() {
    if (!this.built) this.primer.finish();
  }

  // keep: retired (world.js prebuild's rehearsal), its materials stay for good, shaders and all
  dispose(keep = false) {
    this.primer.stop();
    this.pegs?.dispose();
    if (!keep) keepShaders(this);
    super.dispose(keep);
  }

  // ---------- 🎬 every frame ----------
  update(dt, t) {
    const cam = this.camera;
    if (!this.built) {
      // (the set's still going up: your eyes are where they'll be, nothing moves yet)
      cam.position.copy(YOU);
      cam.lookAt(LOOK_WHEEL);
      return;
    }
    // the wheel
    const sp = this.spinning;
    if (sp) {
      const T = sp.v0 / sp.a;
      sp.t = Math.min(T, sp.t + dt);
      const before = Math.floor(this.theta);
      this.theta = sp.from + sp.v0 * sp.t - 0.5 * sp.a * sp.t * sp.t;
      if (Math.floor(this.theta) !== before) {
        this.flap = 1;
        sp.onTick?.(1 - sp.t / T);
      }
      if (sp.t >= T) {
        this.spinning = null;
        sp.onDone?.();
      }
    }
    this.wheel.rotation.z = (-this.theta / PEGS) * TAU;
    this.flap = Math.max(0, this.flap - dt * 7);
    this.flapper.rotation.z = Math.sin(this.flap * Math.PI * 0.5) * 0.55;
    // bulbs chase (or just glow, for reduced motion)
    this.bulbs.forEach((m, i) => (m.emissiveIntensity = calm() ? 0.9 : (i + Math.floor(t * 8)) % 4 === 0 ? 1.6 : 0.35));
    this.sweep.forEach((l, i) => {
      const a = calm() ? i - 1 : Math.sin(t * 0.7 + i * 2.1) * 1.4;
      l.target.position.set(a * 2.2, 0, 1 + Math.cos(t * 0.5 + i) * (calm() ? 0 : 1.5));
    });

    // Chip: mic in his left hand, the right one never stops selling
    const h = this.host;
    animateAvatar(h, t);
    if (this.talking) h.armR.g.rotation.set(-0.4 + Math.sin(t * 5) * 0.25, 0, 0.5 + Math.sin(t * 3.3) * 0.35);
    h.armL.g.rotation.set(-1.25, 0, -0.35); // the mic, under the mustache
    if (this.talking) h.head.rotation.x = Math.sin(t * 14) * 0.04;

    // the audience: bouncing on cue, or sinking with disappointment
    this.fans.forEach((f) => {
      const hop = this.crowd === 'cheer' ? Math.abs(Math.sin(t * (calm() ? 4 : 9) + f.phase)) * (calm() ? 0.08 : 0.22) : 0;
      f.g.position.y = lerp(f.g.position.y, f.y + hop - (this.crowd === 'boo' ? 0.2 : 0), ease(dt, 12));
      f.g.rotation.z = lerp(f.g.rotation.z, this.crowd === 'boo' ? Math.sin(f.phase) * 0.25 : 0, ease(dt, 5));
    });

    // the goat walks in, stops dead centre, bleats, and leaves when it feels like it
    const gw = this.goatWalk;
    if (gw) {
      const g = this.goatMesh;
      if (gw.paused > 0) gw.paused -= dt;
      else g.position.x += dt * 1.6;
      if (!gw.bleated && g.position.x >= 0) {
        gw.bleated = true;
        gw.paused = 1.6;
        gw.onBleat?.();
      }
      const walking = gw.paused <= 0;
      this.goatLegs.forEach((l, i) => (l.rotation.z = walking ? Math.sin(t * 10 + (i % 2) * Math.PI) * 0.4 : 0));
      this.goatHead.rotation.z = walking ? Math.sin(t * 5) * 0.08 : 0.3; // looks up at you
      if (g.position.x > 7.5) (g.visible = false), (this.goatWalk = null);
    }

    // the Daves, briefcases up
    this.daves.forEach((d, i) => {
      const a = d.a;
      if (!a.root.visible) return;
      a.body.rotation.z = Math.sin(t * 1.5 + i) * 0.04;
      a.armL.g.rotation.set(0, 0, 0);
      a.armR.g.rotation.set(-2.6 + Math.sin(t * 2 + i) * 0.06, 0, 0.15);
      a.head.rotation.set(0, Math.sin(t * 0.8 + i) * 0.2, 0);
      a.headMat.color.setHex(d.mood === 'nervous' ? 0xf59a7d : 0xf1c27d);
      if (d.mood === 'dab') {
        a.armR.g.rotation.set(0, 0, 2.4);
        a.armL.g.rotation.set(-1.7, 0, -1.25);
        a.head.rotation.set(0.5, -0.3, 0.3);
      } else if (d.mood === 'shrug') {
        a.armL.g.rotation.set(0, 0, -0.7);
        a.armR.g.rotation.set(-1.0, 0, 0.7);
      } else if (d.mood === 'sorry') a.head.rotation.set(0.45, 0, 0);
      // sweat: a drop now and then off a nervous Dave's forehead
      if (d.mood === 'nervous' && Math.random() < dt * 2.5) {
        const drop = this.drops.find((x) => !x.m.visible);
        if (drop) {
          drop.m.position.set(a.root.position.x + (Math.random() - 0.5) * 0.3, 2.15, DAVE_Z + 0.25);
          drop.m.visible = true;
          drop.t = 0;
        }
      }
    });
    for (const d of this.drops) {
      if (!d.m.visible) continue;
      d.t += dt;
      d.m.position.y -= dt * d.t * 2.8;
      if (d.t > 0.7) d.m.visible = false;
    }

    this.signMat.emissiveIntensity = lerp(this.signMat.emissiveIntensity, this.applause ? 1.4 : 0.05, ease(dt, 12));
    if (this.live) this.airMat.emissiveIntensity = calm() ? 1.2 : 1.1 + Math.sin(t * 3) * 0.3;

    // your podium: the buzzer glows when it wants pressing; the keys light under the mouse
    this.buzzMat.emissiveIntensity = this.hot === 'spin' ? 1.4 : calm() ? 0.6 : 0.45 + 0.35 * Math.sin(t * 6);
    for (const k of this.keys) {
      k.side.emissiveIntensity = k.id != null && k.id === this.hot ? 0.35 : 0;
      if (k.m.position.y < 0) k.m.position.y = Math.min(0, k.m.position.y + dt * 0.05);
    }
    if (this.clearIn > 0 && (this.clearIn -= dt) <= 0) this.buttons(null);

    // your eyes: on the wheel for round 1, down on the Daves for round 2, wherever the mouse wanders a bit
    this.focus.lerp(this.lookAt === 'daves' ? LOOK_DAVES : LOOK_WHEEL, ease(dt, 2));
    cam.position.copy(YOU);
    if (!calm()) cam.position.x += Math.sin(t * 0.4) * 0.02; // (nobody stands perfectly still on live TV)
    let down = 0;
    const r = this.reaction;
    if (r) {
      r.t += dt;
      const k = Math.sin(Math.min(1, r.t / 1.8) * Math.PI);
      if (r.kind === 'facepalm') down = k * 1.6;
      else if (!calm()) cam.position.y += Math.abs(Math.sin(r.t * 9)) * 0.12 * k;
      if (r.t > 1.8) this.reaction = null;
    }
    this.tmpFocus ??= new THREE.Vector3();
    cam.lookAt(this.tmpFocus.copy(this.focus).setY(this.focus.y - down));
    this.lk.lerp(this.pointer && this.lookFree && !calm() ? this.pointer : ZERO, ease(dt, 4));
    cam.rotateY(-this.lk.x * 0.14);
    cam.rotateX(this.lk.y * 0.09);
    this.bubble.update(dt);
    this.shout.update(dt);
  }
}
