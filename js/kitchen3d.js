// 🧾🧽 The back of house, in 3D: the receipt printer that brings you the bar tab,
// and the kitchen sink where you wash it off when your fake card says no.

import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { take, attach, detach, canvas as worldCanvas, getRenderer, roomEnv, readyRoom } from './world.js';
import { patient } from './compile.js';
import { MAPS, bumpy, tiled, wear, welded } from './roomkit.js';
import { SHEET, surface } from './surface3d.js';

const rand = (a, b) => a + Math.random() * (b - a);
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const ease = (t) => 1 - (1 - t) ** 3;

// 📱 a scene built into one of your phone's apps is drawn by the casino's renderer too: the phone's
// screen (screen3d.js) hands it a canvas and draws it there every frame the phone's out
let screenHost = null;
export const setScreenHost = (h) => (screenHost = h);

const NO_PLANES = [];
const blank = new THREE.Scene();
const nap = (ms) => new Promise((done) => setTimeout(done, ms));

/**
 * One renderer per overlay, thrown away when it closes. Or, built into a wing of the casino
 * (world.js) or onto your phone's screen, no renderer of its own at all: the casino draws its
 * scene with everything else.
 */
export class Stage3D {
  constructor(container, fov) {
    this.container = container;
    const wing = take();
    const screen = (this.onScreen = wing ? null : screenHost?.claim(container) ?? null);
    let r;
    if (wing || screen) {
      // the casino's renderer; what this room asks of it (its exposure) is kept for its own turn
      const shared = getRenderer();
      r = this.renderer = new Proxy(shared, {
        get: (o, k) => (k === 'toneMappingExposure' ? this.exposure ?? o.toneMappingExposure : k === 'domElement' && screen ? screen : Reflect.get(o, k)),
        set: (o, k, v) => {
          if (k === 'toneMappingExposure') this.exposure = v;
          else o[k] = v;
          return true;
        },
      });
    } else {
      r = this.renderer = patient(new THREE.WebGLRenderer({ antialias: true }));
      r.setPixelRatio(Math.min(devicePixelRatio, 2));
      r.toneMapping = THREE.ACESFilmicToneMapping;
      r.toneMappingExposure = 1.05;
      r.localClippingEnabled = true;
      container.appendChild(r.domElement);
    }

    this.scene = new THREE.Scene();
    // in the casino: the casino's one reflection map (made once); on its own: its own
    if (wing || screen) this.envTex = roomEnv(getRenderer(), () => new RoomEnvironment());
    else {
      const pmrem = new THREE.PMREMGenerator(r);
      this.envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      pmrem.dispose();
    }
    this.scene.environment = this.envTex;

    this.fov = fov;
    this.camera = new THREE.PerspectiveCamera(fov, 1, 0.1, 100);
    this.anims = [];
    this.shake = 0;
    this.clock = new THREE.Clock();
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(wing ? worldCanvas() : container);
    if (wing) attach(wing, this);
    if (screen) screenHost.add(this, screen);
    this.resize();
    if (!wing && !screen) {
      r.setAnimationLoop(() => {
        if (this.paused) return;
        this.tick();
        r.render(this.scene, this.camera);
        // room3d.js: the room's panels, pinned into the 3D room with this frame's camera
        for (const f of this.afterRender || []) f();
      });
    }
  }

  /** One frame of the room's life (the casino calls this for a room built into it). */
  tick() {
    const raw = this.clock.getDelta();
    const dt = Math.min(0.05, raw); // physics stays stable; tweens below use real time so they always finish
    const t = this.clock.elapsedTime;
    // a finished tween may start the next one, so collect into a fresh list
    const list = this.anims;
    this.anims = [];
    for (const a of list) {
      a.t = Math.min(1, a.t + raw / a.dur);
      a.fn(a.t);
      if (a.t < 1) this.anims.push(a);
      else a.done?.();
    }
    this.update(dt, t);
    // room3d.js: your head turns on top of wherever the room put the camera
    for (const f of this.afterUpdate || []) f(dt, t);
    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - dt);
      const s = this.shake * 0.35;
      this.camera.position.x += rand(-s, s);
      this.camera.position.y += rand(-s, s);
    }
  }

  /** Stop drawing (another 3D room is on top), and carry on again. */
  pause() {
    this.paused = true;
  }
  resume() {
    this.paused = false;
    this.clock.getDelta(); // don't count the time we were away
  }

  tween(dur, fn, done) {
    this.anims.push({ t: 0, dur, fn, done });
  }

  /**
   * Somebody new in the room (a friend on the bull): their shaders compiled in the background, both
   * ways the room's drawn (as warmUp does), so showing them costs no freeze. Resolves when they're
   * safe to show (in `most` ms whatever happens). On its own the room just draws them as they come.
   */
  ready(obj, most = 2500) {
    if (!this.wing) return Promise.resolve();
    const r = getRenderer();
    const eyes = new THREE.PerspectiveCamera();
    const compile = (list) => {
      try {
        r.clippingPlanes = list; // (an empty render sets the clipping up: it's part of a shader)
        r.render(blank, eyes);
        return r.compileAsync(obj, eyes, this.scene).catch(() => {});
      } catch {
        return Promise.resolve();
      } finally {
        r.clippingPlanes = NO_PLANES;
      }
    };
    // (one way after the other: three only keeps an eye on the last one asked for, per material)
    const job = (async () => {
      await nap(0);
      await compile(this.wing.planes);
      await nap(0);
      await compile(NO_PLANES);
    })().catch(() => {});
    return Promise.race([job, nap(most)]);
  }

  resize() {
    const el = this.wing ? worldCanvas() : this.container;
    const w = el.clientWidth;
    const h = el.clientHeight;
    if (!w || !h) return;
    if (!this.wing && !this.onScreen) this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    // narrow screens get a wider lens so the whole scene stays in view
    this.camera.fov = this.camera.aspect < 1.25 ? Math.min(78, this.fov * (1.25 / this.camera.aspect)) : this.fov;
    this.camera.updateProjectionMatrix();
  }

  update() {}

  /**
   * In the casino: get the GPU ready for this room before anyone looks at it. The casino doesn't
   * draw it meanwhile (it's paused), and it's got ready the way every room is (world.js readyRoom):
   * its shaders (its shadows' too) made a few at a time in the background, both ways the casino
   * draws it (through the archway, and all there is once you're in its view), its pictures sent over,
   * and then it's looked round once, a few things at a time, into one pixel in the corner that the
   * casino's next frame paints over. (All of it asked for in one go had the GPU busy for a good
   * while, and whatever the casino drew next waited for it.)
   * Resolves when it's safe to look, and the casino draws it again. onFoot: you're walked there, so
   * the second way is seen to while you walk (you're not kept standing about for it).
   */
  warmUp(onFoot = false) {
    if (!this.wing) return Promise.resolve();
    if (this.warming) return this.warming;
    const hold = !this.paused;
    if (hold) this.paused = true;
    const back = () => {
      if (hold && this.paused && !this.disposed) this.resume();
    };
    // (whatever happens, not forever: then it's drawn the old way)
    this.warming = readyRoom(this.wing, this, 10000, onFoot).then(back, back);
    return this.warming;
  }

  /**
   * A bit of the page (the card reader's screen, the ticket screen, a note) as a flat thing in the
   * room: its middle (or bottom edge, align: 'bottom') at `at`, `width` room units across, facing the
   * point `face`. It's drawn in perspective after every frame with the frame's own camera (the way
   * CSS3DRenderer would), so it sits on the counter with everything else, not over the screen.
   * body: the thing it's the screen of, a unit box sized to it each frame (x, y), just behind it.
   */
  pin(el, { at, width, px = 360, face, align = 'center', body = null, pad = 0.06 }) {
    const P0 = new THREE.Vector3(...at);
    const quat = facing(at, face);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(quat);
    const back = new THREE.Vector3(0, 0, -1).applyQuaternion(quat);
    const pos = new THREE.Vector3();
    const M = new THREE.Matrix4();
    const mv = new THREE.Matrix4();
    const sv = new THREE.Vector3();
    const css = (a) => a.map((x) => (Math.abs(x) < 1e-10 ? 0 : +x.toFixed(10))).join(',');
    Object.assign(el.style, {
      position: 'absolute',
      left: '0px',
      top: '0px',
      right: 'auto',
      bottom: 'auto',
      margin: '0',
      width: px + 'px',
      maxWidth: 'none',
      translate: 'none',
      rotate: 'none',
      scale: 'none',
      transition: 'none',
      animation: 'none',
      transformOrigin: '50% 50%',
      willChange: 'transform',
      visibility: 'hidden', // till it's first drawn where it belongs
    });
    let last = 0;
    const draw = () => {
      if (!el.isConnected) return;
      const canvas = this.renderer.domElement;
      const W = canvas.clientWidth;
      const H = canvas.clientHeight;
      const w = el.offsetWidth;
      const h = el.offsetHeight;
      if (!W || !H || !w || !h) return;
      const s = width / px; // room units per CSS pixel
      pos.copy(P0);
      if (align === 'bottom') pos.addScaledVector(up, (h * s) / 2);
      if (body) {
        body.position.copy(pos).addScaledVector(back, 0.5 * body.scale.z + 0.004);
        body.quaternion.copy(quat);
        body.scale.set(w * s + pad * 2, h * s + pad * 2, body.scale.z);
      }
      const cam = this.camera;
      M.compose(pos, quat, sv.set(s, s, s));
      mv.multiplyMatrices(cam.matrixWorldInverse, M);
      if (mv.elements[14] > -0.05) {
        el.style.visibility = 'hidden'; // behind you
        return;
      }
      const cr = canvas.getBoundingClientRect();
      const pr = (el.offsetParent || document.body).getBoundingClientRect();
      const P = cam.projectionMatrix.elements;
      const f = P[5] * (H / 2);
      const ox = (W / 2) * (1 - P[8]);
      const oy = (H / 2) * (1 + P[9]);
      const c = cam.matrixWorldInverse.elements;
      const o = M.elements;
      const camCss = `translateZ(${f}px) matrix3d(${css([c[0], -c[1], c[2], c[3], c[4], -c[5], c[6], c[7], c[8], -c[9], c[10], c[11], c[12], -c[13], c[14], c[15]])})`;
      const objCss = `matrix3d(${css([o[0], o[1], o[2], o[3], -o[4], -o[5], -o[6], -o[7], o[8], o[9], o[10], o[11], o[12], o[13], o[14], o[15]])})`;
      el.style.left = cr.left + ox - pr.left - w / 2 + 'px';
      el.style.top = cr.top + oy - pr.top - h / 2 + 'px';
      el.style.transform = `perspective(${f}px) ${camCss} ${objCss}`;
      el.style.visibility = '';
      last = performance.now();
    };
    (this.afterRender ??= []).push(draw);
    // nobody's drawing this room right now (you walked off): then it isn't there
    const watch = () => {
      if (!el.isConnected) return;
      if (performance.now() - last > 250) el.style.visibility = 'hidden';
      requestAnimationFrame(watch);
    };
    requestAnimationFrame(watch);
  }

  /** Put away for good, but keep its materials: the shaders they compiled stay compiled. A rehearsal
   *  (world.js prebuild) leaves them behind for the real room, so that one doesn't freeze the casino. */
  retire() {
    this.dispose(true);
  }

  dispose(keepShaders = false) {
    this.disposed = true;
    if (!this.wing && !this.onScreen) this.renderer.setAnimationLoop(null);
    this.ro.disconnect();
    if (this.wing) detach(this);
    if (this.onScreen) screenHost.drop(this);
    this.scene.traverse((o) => {
      o.geometry?.dispose();
      [].concat(o.material || []).forEach((m) => {
        for (const k of MAPS) m[k]?.dispose();
        if (!keepShaders) m.dispose();
      });
    });
    if (!this.envTex.userData.shared) this.envTex.dispose();
    if (this.wing || this.onScreen) return; // the casino's renderer carries on
    this.renderer.dispose();
    this.renderer.forceContextLoss?.();
    this.renderer.domElement.remove();
  }
}

/** Which way a flat thing at `at` turns to look straight at the point `face` (its front is +z). */
export const facing = (at, face) =>
  new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(new THREE.Vector3(...face), new THREE.Vector3(...at), new THREE.Vector3(0, 1, 0)));

export const texFrom = (canvas, renderer) => {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return t;
};

// ============================================================ the receipt

/**
 * rows: { kind: 'title'|'center'|'row'|'sep'|'total'|'small'|'barcode', text, value }
 * Returns the paper canvas and where the TOTAL line sits (0 = top, 1 = bottom).
 */
function drawReceipt(rows) {
  const W = 512;
  const heights = { title: 58, center: 34, small: 28, row: 36, sep: 26, total: 62, barcode: 96 };
  const H = 70 + rows.reduce((s, r) => s + heights[r.kind], 0);
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, W, 0);
  g.addColorStop(0, '#efeadb');
  g.addColorStop(0.5, '#fbf8ef');
  g.addColorStop(1, '#eee8d8');
  x.fillStyle = g;
  x.fillRect(0, 0, W, H);
  for (let i = 0; i < 900; i++) {
    x.fillStyle = `rgba(120,100,60,${Math.random() * 0.06})`;
    x.fillRect(Math.random() * W, Math.random() * H, 2, 2);
  }
  x.fillStyle = '#141210';
  x.textBaseline = 'middle';
  let y = 36;
  let totalY = 0.8;
  const mono = (px, bold) => `${bold ? 'bold ' : ''}${px}px "Courier New", Courier, monospace`;
  for (const r of rows) {
    const h = heights[r.kind];
    const mid = y + h / 2;
    if (r.kind === 'title' || r.kind === 'center' || r.kind === 'small') {
      x.font = r.kind === 'title' ? mono(44, true) : mono(r.kind === 'small' ? 20 : 25, true);
      x.textAlign = 'center';
      x.fillText(r.text, W / 2, mid);
    } else if (r.kind === 'row' || r.kind === 'total') {
      x.font = r.kind === 'total' ? mono(40, true) : mono(24, true);
      x.textAlign = 'left';
      x.fillText(r.text.length > 26 ? r.text.slice(0, 25) + '…' : r.text, 30, mid);
      x.textAlign = 'right';
      x.fillText(r.value, W - 30, mid);
      if (r.kind === 'total') totalY = mid / H;
    } else if (r.kind === 'sep') {
      x.font = mono(24, false);
      x.textAlign = 'center';
      x.fillText('- - - - - - - - - - - - - - - -', W / 2, mid);
    } else if (r.kind === 'barcode') {
      let bx = 90;
      while (bx < W - 90) {
        const bw = 2 + ((Math.random() * 4) | 0);
        x.fillRect(bx, y + 14, bw, h - 34);
        bx += bw + 2 + ((Math.random() * 4) | 0);
      }
    }
    y += h;
  }
  // torn edges
  x.globalCompositeOperation = 'destination-out';
  for (let i = 0; i <= W; i += 16) {
    x.beginPath();
    x.moveTo(i, H);
    x.lineTo(i + 8, H - 10);
    x.lineTo(i + 16, H);
    x.fill();
  }
  x.globalCompositeOperation = 'source-over';
  return { canvas: c, totalY };
}

function stampCanvas(text, color) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 220;
  const x = c.getContext('2d');
  x.strokeStyle = x.fillStyle = color;
  x.lineWidth = 16;
  x.beginPath();
  x.roundRect(14, 14, 484, 192, 26);
  x.stroke();
  x.font = 'bold 118px Impact, "Arial Black", sans-serif';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.fillText(text, 256, 116);
  // rubber-stamp speckle
  x.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 500; i++) {
    x.beginPath();
    x.arc(Math.random() * 512, Math.random() * 220, Math.random() * 3.2, 0, 7);
    x.fill();
  }
  return c;
}

// where things stand in the kitchen (its own units: the counter top is y = 0, you come in at +z)
const TILL = [-4.7, 0, -3.3]; // the till that prints your tab, in the back corner behind the dirty plates
const TILL_EYE = [TILL[0] + 0.5, 3, TILL[2] + 9]; // about where you stand reading it
const READER = [-2.05, 0.75, -2.3]; // the card reader beside it (the bottom edge of its screen)
const SINK_EYE = [0, 7.6, 5.6]; // over the sink, scrubbing
const TICKETS = [2.5, 0.1, -2]; // the ticket screen behind the sink: your shift, and the chef

/** A screen's case stood at `at` (its bottom edge), facing `face`, w × h room units (Stage3D.pin
 *  resizes it to whatever ends up on it). */
export function screenCase(mat, at, face, w, h, depth = 0.12) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat);
  const q = facing(at, face);
  m.quaternion.copy(q);
  m.scale.set(w, h, depth);
  m.position.set(...at);
  m.position.addScaledVector(new THREE.Vector3(0, 1, 0).applyQuaternion(q), h / 2);
  m.position.addScaledVector(new THREE.Vector3(0, 0, -1).applyQuaternion(q), depth / 2 + 0.004);
  return m;
}

/**
 * The till on the kitchen counter: it prints your bar tab, a rubber stamp says what you think it
 * says, and it's torn off once it's paid. (Part of the kitchen, so the bill's in the casino with
 * you: no screen of its own.) rows: what drawReceipt() prints.
 */
function buildTill(stage, rows) {
  const s = stage.scene;
  const [px, py, pz] = TILL;
  const till = { cam: new THREE.Vector3(...TILL_EYE), look: new THREE.Vector3(px, 1, pz), printing: false, printed: 0, feedT: 0, torn: false };
  const { canvas, totalY } = drawReceipt(rows);
  till.W = 2.3;
  till.H = (till.W * canvas.height) / canvas.width;
  till.slotY = py + 1.12; // the top of the printer

  const printer = new THREE.Group();
  printer.position.set(px, py, pz);
  const body = new THREE.Mesh(new RoundedBoxGeometry(3.1, 1.1, 1.4, 4, 0.18), stage.caseMat);
  body.position.y = 0.56;
  printer.add(body);
  const lip = new THREE.Mesh(new THREE.BoxGeometry(2.62, 0.04, 0.18), new THREE.MeshStandardMaterial({ color: 0x050506 }));
  lip.position.set(0, 1.125, -0.05);
  printer.add(lip);
  till.led = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 8), new THREE.MeshBasicMaterial({ userData: { shine: 3 }, color: 0x33ff77 }));
  till.led.position.set(1.3, 0.3, 0.71);
  printer.add(till.led);
  const brand = document.createElement('canvas');
  brand.width = 512;
  brand.height = 64;
  const bx = brand.getContext('2d');
  bx.fillStyle = '#e0b45c';
  bx.font = 'bold 40px Georgia, serif';
  bx.textAlign = 'center';
  bx.textBaseline = 'middle';
  bx.fillText('CLUB JACKPOT · TABS', 256, 34);
  const label = new THREE.Mesh(
    new THREE.PlaneGeometry(2.3, 0.29),
    new THREE.MeshBasicMaterial({ map: texFrom(brand, stage.renderer), transparent: true })
  );
  label.position.set(0, 0.62, 0.71);
  printer.add(label);
  s.add(printer);

  // the paper comes up out of the slot and curls back as it grows (what's still inside is
  // bunched up in the slot: see printTill)
  const paperTex = texFrom(canvas, stage.renderer);
  const geo = new THREE.PlaneGeometry(till.W, till.H, 1, 60);
  till.base = geo.attributes.position.array.slice();
  till.paper = new THREE.Mesh(
    geo,
    new THREE.MeshStandardMaterial({
      map: paperTex,
      emissive: 0xffffff,
      emissiveMap: paperTex, // thermal paper glows a bit under the strip light
      emissiveIntensity: 0.45,
      roughness: 0.9,
      side: THREE.DoubleSide,
      alphaTest: 0.5, // (the torn edge)
    })
  );
  till.paper.position.set(px, till.slotY - till.H / 2, pz - 0.05);
  s.add(till.paper);
  till.totalLocalY = till.H / 2 - totalY * till.H;

  // the card reader beside it: its screen is where you pay (or don't)
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.11, READER[1], 12), stage.caseMat);
  post.position.set(READER[0], READER[1] / 2, READER[2]);
  s.add(post);
  till.reader = screenCase(stage.caseMat, READER, TILL_EYE, 2.1, 1.7);
  s.add(till.reader);
  return till;
}

// ============================================================ the sink

const PLATE_R = 1.46;

function plateGeometry(topOnly) {
  const lift = topOnly ? 0.006 : 0;
  const top = [[0.001, 0.03], [0.9, 0.03], [1.06, 0.06], [1.3, 0.14], [1.42, 0.17]].map(([r, h]) => [r, h + lift]);
  const under = [[1.46, 0.155], [1.44, 0.12], [1.28, 0.08], [1.02, -0.01], [0.86, -0.04], [0.8, -0.06], [0.001, -0.06]];
  const pts = (topOnly ? top : [...top, ...under]).map(([r, h]) => new THREE.Vector2(r, h));
  const g = new THREE.LatheGeometry(pts, 72);
  // flat, top-down UVs so painting on the texture lines up with the plate
  const p = g.attributes.position;
  const uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / (2 * PLATE_R) + 0.5, -p.getZ(i) / (2 * PLATE_R) + 0.5);
  uv.needsUpdate = true;
  return g;
}

function platePattern() {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const x = c.getContext('2d');
  x.fillStyle = '#fbfbf7';
  x.fillRect(0, 0, 512, 512);
  x.strokeStyle = '#2d5aa8';
  x.lineWidth = 7;
  x.beginPath();
  x.arc(256, 256, 238, 0, 7);
  x.stroke();
  x.lineWidth = 3;
  x.beginPath();
  x.arc(256, 256, 222, 0, 7);
  x.stroke();
  x.fillStyle = 'rgba(45,90,168,0.12)';
  x.font = 'bold 90px Georgia, serif';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.fillText('♠', 256, 262);
  return c;
}

function drawDirt(x, level) {
  const S = 256;
  x.clearRect(0, 0, S, S);
  const blob = (cx, cy, r, col) => {
    const g = x.createRadialGradient(cx, cy, 0, cx, cy, r);
    g.addColorStop(0, col);
    g.addColorStop(0.7, col.replace(/[\d.]+\)$/, '0.55)'));
    g.addColorStop(1, col.replace(/[\d.]+\)$/, '0)'));
    x.fillStyle = g;
    x.beginPath();
    x.ellipse(cx, cy, r, r * rand(0.55, 1), rand(0, 3), 0, 7);
    x.fill();
  };
  const inside = () => {
    const a = rand(0, Math.PI * 2);
    const d = Math.sqrt(Math.random()) * 100;
    return [128 + Math.cos(a) * d, 128 + Math.sin(a) * d];
  };
  const sauces = ['rgba(122,38,18,0.9)', 'rgba(150,70,20,0.85)', 'rgba(90,60,30,0.85)', 'rgba(170,120,40,0.7)'];
  for (let i = 0; i < 7 + level * 2; i++) blob(...inside(), rand(12, 30), sauces[(Math.random() * sauces.length) | 0]);
  // grease smears
  x.lineCap = 'round';
  for (let i = 0; i < 3 + level; i++) {
    const [ax, ay] = inside();
    x.strokeStyle = 'rgba(200,170,60,0.45)';
    x.lineWidth = rand(8, 16);
    x.beginPath();
    x.moveTo(ax, ay);
    x.quadraticCurveTo(ax + rand(-50, 50), ay + rand(-50, 50), ax + rand(-60, 60), ay + rand(-60, 60));
    x.stroke();
  }
  // crumbs
  for (let i = 0; i < 40; i++) {
    const [cx, cy] = inside();
    x.fillStyle = `rgba(${140 + rand(0, 60)},${90 + rand(0, 40)},40,0.9)`;
    x.fillRect(cx, cy, rand(2, 4), rand(2, 4));
  }
  // lipstick on the rim, some nights
  if (Math.random() < 0.4) {
    x.strokeStyle = 'rgba(220,20,80,0.85)';
    x.lineWidth = 7;
    const a = rand(0, 6);
    x.beginPath();
    x.arc(128, 128, 112, a, a + 0.35);
    x.stroke();
    x.beginPath();
    x.arc(128, 128, 104, a + 0.05, a + 0.3);
    x.stroke();
  }
  // ketchup smiley, rarely
  if (Math.random() < 0.25) {
    x.strokeStyle = 'rgba(200,20,10,0.9)';
    x.fillStyle = 'rgba(200,20,10,0.9)';
    x.lineWidth = 6;
    x.beginPath();
    x.arc(128, 128, 38, 0.3, Math.PI - 0.3);
    x.stroke();
    x.beginPath();
    x.arc(114, 112, 6, 0, 7);
    x.arc(142, 112, 6, 0, 7);
    x.fill();
  }
}

/** Something gross stuck to the plate that has to be flicked off. */
function grossThing() {
  const kinds = [
    () => {
      // a whole shrimp
      const g = new THREE.Group();
      const m = new THREE.MeshStandardMaterial({ color: 0xff8a50, roughness: 0.45 });
      const body = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.075, 10, 22, Math.PI * 1.35), m);
      body.rotation.x = -Math.PI / 2;
      g.add(body);
      const tail = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.2, 8), new THREE.MeshStandardMaterial({ color: 0xe0472a }));
      tail.position.set(0.2, 0, 0.02);
      tail.rotation.z = -Math.PI / 2;
      g.add(tail);
      return { obj: g, name: 'a whole shrimp 🦐' };
    },
    () => {
      const gum = new THREE.Mesh(
        new THREE.IcosahedronGeometry(0.16, 1),
        new THREE.MeshStandardMaterial({ color: 0xff7fbf, roughness: 0.6 })
      );
      gum.scale.set(1, 0.45, 0.8);
      return { obj: gum, name: 'chewed gum' };
    },
    () => {
      const fry = new THREE.Mesh(
        new THREE.BoxGeometry(0.62, 0.07, 0.07),
        new THREE.MeshStandardMaterial({ color: 0xf2c14e, roughness: 0.7 })
      );
      return { obj: fry, name: 'one (1) fry' };
    },
    () => {
      const g = new THREE.Group();
      const olive = new THREE.Mesh(new THREE.SphereGeometry(0.13, 16, 12), new THREE.MeshStandardMaterial({ color: 0x6b8e23, roughness: 0.35 }));
      olive.scale.set(1.25, 0.9, 0.9);
      g.add(olive);
      const pim = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), new THREE.MeshStandardMaterial({ color: 0xd6202a }));
      pim.position.x = 0.15;
      g.add(pim);
      return { obj: g, name: 'a martini olive' };
    },
    () => {
      const chip = new THREE.Mesh(
        new THREE.CylinderGeometry(0.2, 0.2, 0.04, 20),
        new THREE.MeshStandardMaterial({ color: 0x9a1b1b, metalness: 0.2, roughness: 0.4 })
      );
      return { obj: chip, name: 'a casino chip?!' };
    },
  ];
  return kinds[(Math.random() * kinds.length) | 0]();
}

const HALL_K = 6.8 / 14.8; // one of the hall's units at the sink (your eyes are 6.8 off its floor: main.js)
export class DishScene extends Stage3D {
  /**
   * drunk: 0..4, makes the sponge wander
   * onPlate(n): a plate got cleaned · onGross(name): something gross got flicked off
   * onScrub(): scrubbing noise
   * receipt: { rows, onTick, onPrinted }, the bar tab to settle first, at the till on the counter
   *   (print() starts it; the plates wait for startShift())
   */
  constructor(container, { drunk = 0, receipt = null, onPlate, onGross, onScrub }) {
    super(container, 42);
    this.drunk = drunk;
    this.onPlate = onPlate;
    this.onGross = onGross;
    this.onScrub = onScrub;
    this.onTick = receipt?.onTick;
    this.onPrinted = receipt?.onPrinted;
    this.active = !receipt;
    this.plates = 0;
    const s = this.scene;
    s.background = new THREE.Color(0x9aa2a4);
    this.renderer.toneMappingExposure = 0.8;
    s.add(new THREE.HemisphereLight(0xeef6ff, 0x2a2a24, 0.45));
    const key = new THREE.DirectionalLight(0xffffff, 1.3);
    key.position.set(2, 8, 4);
    s.add(key);
    // (the light panel over your shoulder: from there it's no white blot in the steel in front of you)
    this.tube = new THREE.PointLight(0xeef7ff, 34, 26, 1.4);
    this.tube.position.set(-1.5, 8.6, 7);
    s.add(this.tube);

    this.buildKitchen();
    this.buildSink();
    this.buildRack();
    this.buildSponge();
    this.buildBubbles();
    // the kitchen's screens: dark until there's something on them (the plain finish, so nothing new to compile)
    this.caseMat = new THREE.MeshStandardMaterial({ color: 0x24262b, roughness: 0.45, metalness: 0.3 });
    this.tickets = screenCase(this.caseMat, TICKETS, SINK_EYE, 3.2, 1.3);
    s.add(this.tickets);
    this.till = receipt ? buildTill(this, receipt.rows) : null;

    this.patternTex = texFrom(platePattern(), this.renderer);
    this.plateGeo = plateGeometry(false);
    this.dirtGeo = plateGeometry(true);
    this.dirtyStack = [];
    for (let i = 0; i < 6; i++) {
      const p = this.makePlate(true);
      p.position.set(-4.7, 0.08 + i * 0.2, 0.6);
      p.rotation.y = rand(0, 6);
      s.add(p);
      this.dirtyStack.push(p);
    }
    this.sinkPos = new THREE.Vector3(0, -0.34, 0.3);
    if (!this.till) this.nextPlate(); // (with a bill to settle first, the first plate waits: startShift)

    // where you're looking: the bill at the till (0), or down into the sink (1)
    this.viewK = this.till ? 0 : 1;
    this.camX = 0;
    this.camPos = new THREE.Vector3();
    this.camLook = new THREE.Vector3();
    this.aimCamera(0);

    // input: drag to scrub
    // (in the casino that's the casino's canvas, which outlives the sink: the listeners go with it)
    const el = this.renderer.domElement;
    el.style.touchAction = 'none';
    this.inputs = new AbortController();
    const opt = { signal: this.inputs.signal };
    this.ray = new THREE.Raycaster();
    this.ndc = new THREE.Vector2();
    this.aim = new THREE.Vector3(0, 0, 1.5);
    this.down = false;
    // (a sink that isn't the room's right now, the rehearsal behind the loading curtain, keeps its hands off the casino's canvas)
    const away = () => this.wing && this.wing.room !== this;
    const move = (e) => {
      if (away()) return;
      const r = el.getBoundingClientRect();
      this.ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      this.ray.setFromCamera(this.ndc, this.camera);
      const hit = new THREE.Vector3();
      if (this.ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0.1), hit)) this.aim.copy(hit);
    };
    el.addEventListener('pointermove', move, opt);
    el.addEventListener(
      'pointerdown',
      (e) => {
        if (away()) return;
        move(e);
        this.down = true;
        el.setPointerCapture?.(e.pointerId);
      },
      opt
    );
    const up = () => (this.down = false);
    el.addEventListener('pointerup', up, opt);
    el.addEventListener('pointercancel', up, opt);
  }

  dispose(keepShaders) {
    this.inputs.abort();
    super.dispose(keepShaders);
  }

  // ---------- the till ----------

  /** Start printing the bill (once you're stood at the counter to watch it come out). */
  print() {
    if (this.till) this.till.printing = true;
  }

  /** The till's card reader shows this bit of the page (pay or wash). */
  pinReader(el) {
    if (this.till) this.pin(el, { at: READER, width: 2, px: 320, face: TILL_EYE, align: 'bottom', body: this.till.reader });
  }

  /** The ticket screen behind the sink shows this bit of the page (the clock, the chef, the verdict). */
  pinTickets(el) {
    this.pin(el, { at: TICKETS, width: 3.1, px: 400, face: SINK_EYE, align: 'bottom', body: this.tickets });
  }

  /** …and once your shift's over, how it went: you lean in till all of it's in front of you. */
  pinVerdict(el) {
    this.pinTickets(el);
    this.verdict = el;
    this.readK = 0;
  }

  /** Can't pay? Off to the sink: your eyes go down into it and the first plate comes over. */
  startShift() {
    if (this.active) return;
    this.active = true;
    this.view = 'sink';
    this.nextPlate();
  }

  /** A rubber stamp slams onto the TOTAL. */
  stamp(text, color) {
    const till = this.till;
    if (!till) return;
    till.stamp?.removeFromParent();
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(1.5, 0.64),
      new THREE.MeshBasicMaterial({ map: texFrom(stampCanvas(text, color), this.renderer), transparent: true, opacity: 0, depthWrite: false })
    );
    // sit on the curled paper at the TOTAL line
    const up = Math.max(0, till.printed - (till.H / 2 - till.totalLocalY));
    m.position.set(0.25, till.totalLocalY, -0.014 * up * up + 0.04);
    m.rotation.set(Math.atan(-0.028 * up), 0, rand(-0.28, -0.14));
    till.paper.add(m);
    till.stamp = m;
    this.tween(0.16, (k) => {
      m.scale.setScalar(3 - 2 * k);
      m.material.opacity = k;
    }, () => (this.shake = 0.25));
  }

  /** Paid: tear it off and toss it over your shoulder. */
  tearOff(done) {
    const till = this.till;
    if (!till) return done?.();
    till.torn = true;
    const paper = till.paper;
    const p0 = paper.position.clone();
    const target = this.camera.position.clone().add(new THREE.Vector3(3, 1, -1));
    this.tween(0.7, (k) => {
      const e = k * k;
      paper.position.lerpVectors(p0, target, e);
      paper.rotation.set(e * 1.2, e * 2.4, e * 0.8);
    }, () => {
      paper.visible = false; // (gone. like the money.)
      done?.();
    });
  }

  printTill(dt, t) {
    const till = this.till;
    if (till.torn) return;
    const speed = 1.35; // units per second
    if (till.printing && till.printed < till.H) {
      till.t0 ??= t;
      till.printed = Math.min(till.H, (t - till.t0) * speed); // wall clock, so a slow frame never stalls it
      till.led.visible = Math.floor(t * 12) % 2 === 0;
      if ((till.feedT += dt) > 0.07) {
        till.feedT = 0;
        this.onTick?.();
      }
      if (till.printed >= till.H) {
        till.led.visible = true;
        this.onPrinted?.();
      }
    }
    const paper = till.paper;
    paper.position.y = till.slotY + till.printed - till.H / 2;
    // curl and flutter: the higher above the slot, the more it leans back and waves. What's still
    // in the printer is bunched up flat in the slot (no clipping planes: they'd need a shader of
    // their own, compiled the moment the paper showed up)
    const pos = paper.geometry.attributes.position;
    const inSlot = till.slotY - paper.position.y;
    for (let i = 0; i < pos.count; i++) {
      const y = till.base[i * 3 + 1];
      if (y < inSlot) {
        pos.setY(i, inSlot);
        pos.setZ(i, 0);
        continue;
      }
      const fromTop = till.H / 2 - y;
      const up = Math.max(0, till.printed - fromTop);
      pos.setY(i, y);
      pos.setZ(i, -0.014 * up * up + Math.sin(t * 2.1 + fromTop * 1.7) * 0.05 * Math.min(1, up / 1.5));
    }
    pos.needsUpdate = true;
    paper.geometry.computeVertexNormals();

    // you step back to keep the printer and the top of the paper in view (stood up: over the plates)
    const [px, py, pz] = TILL;
    const top = 1.12 + till.printed;
    const mid = (top - 0.3) / 2;
    const fit = (top + 0.9) / (2 * Math.tan((this.camera.fov * Math.PI) / 360)) + 1.5;
    const k = 1 - Math.exp(-Math.max(dt, 0.016) * 3);
    till.cam.lerp(new THREE.Vector3(px + 0.5, py + Math.max(2.9, mid + 0.7), pz + THREE.MathUtils.clamp(fit, 6, 11)), k); // (not out through the door)
    till.look.lerp(new THREE.Vector3(px, py + mid, pz), k);
  }

  /** Point the room's camera: at the bill, or down into the sink (and between, on the way). */
  aimCamera(dt) {
    // over the sink, leaning a little toward the sponge
    const cx = THREE.MathUtils.clamp(this.sponge.position.x * 0.08, -0.5, 0.5);
    this.camX += (cx - this.camX) * (1 - Math.exp(-dt * 2));
    this.camPos.set(this.camX, SINK_EYE[1], SINK_EYE[2]);
    this.camLook.set(0, -0.3, 0.45);
    if (this.till) {
      this.viewK += ((this.view === 'sink' ? 1 : 0) - this.viewK) * (1 - Math.exp(-dt * 2.2));
      if (this.viewK > 0.999) this.viewK = 1;
      const k = this.viewK * this.viewK * (3 - 2 * this.viewK);
      this.camPos.lerpVectors(this.till.cam, this.camPos, k);
      this.camLook.lerpVectors(this.till.look, this.camLook, k);
    }
    const el = this.verdict;
    const h = el?.isConnected ? el.offsetHeight : 0;
    if (h) {
      // straight in front of the ticket screen, as near as makes it a good size to read, whatever the
      // window's shape (and however much the manager had to say): it all fits, top to bottom
      const { clientWidth: W, clientHeight: H } = this.renderer.domElement;
      const s = 3.1 / 400; // (pinTickets: units to a CSS pixel)
      const size = Math.min(1.2, (0.8 * H) / h, (0.88 * W) / 400);
      const away = new THREE.Vector3(...SINK_EYE).sub(new THREE.Vector3(...TICKETS));
      const near = Math.min(away.length(), (H * s) / (2 * Math.tan((this.camera.fov * Math.PI) / 360) * size));
      const mid = new THREE.Vector3(0, (h * s) / 2, 0).applyQuaternion(facing(TICKETS, SINK_EYE)).add(new THREE.Vector3(...TICKETS));
      this.readK += (1 - this.readK) * (1 - Math.exp(-dt * 4));
      this.camPos.lerp(away.normalize().multiplyScalar(near).add(mid), this.readK);
      this.camLook.lerp(mid, this.readK);
    }
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);
  }

  buildKitchen() {
    const s = this.scene;
    // tiles, up the wall and across the floor: the kitchen's own (decor3d.js)
    s.add(new THREE.Mesh(tiled('tile', new THREE.PlaneGeometry(26, 14).translate(0, 3, -4.5)), wear('tile', HALL_K)));
    s.add(new THREE.Mesh(tiled('quarry', new THREE.PlaneGeometry(40, 30).rotateX(-Math.PI / 2).translate(0, -4, 0)), wear('quarry', HALL_K)));

    // stainless counter with a hole for the basin
    // (brushed: the walnut's grain, very fine, all the one way)
    // (and hardly worn: a big flat sheet right under your nose shows every patch, and then it's you who hasn't wiped it)
    this.steel = surface(bumpy(new THREE.MeshStandardMaterial({ color: 0xbcc2c7, metalness: 1, roughness: 0.27 }), 'wood', [0.6, 9], 0.18), 'metal', { much: SHEET });
    const bw = 5.2;
    const bd = 3.6;
    const top = [];
    const slab = (w, d, px, pz) => top.push(new THREE.BoxGeometry(w, 0.3, d).translate(px, -0.15, pz));
    slab((14 - bw) / 2, 9, -(bw / 2 + (14 - bw) / 4), 0);
    slab((14 - bw) / 2, 9, bw / 2 + (14 - bw) / 4, 0);
    slab(bw, (9 - bd) / 2, 0, -(bd / 2 + (9 - bd) / 4));
    slab(bw, (9 - bd) / 2, 0, bd / 2 + (9 - bd) / 4);
    // its front, a splashback up the wall behind the tap, and a rolled edge you lean on: all one piece
    top.push(new THREE.BoxGeometry(14, 3.7, 0.2).translate(0, -2.15, 4.5), new THREE.BoxGeometry(14, 0.9, 0.08).translate(0, 0.45, -3.99));
    top.push(new THREE.CylinderGeometry(0.15, 0.15, 14, 12).rotateZ(Math.PI / 2).translate(0, -0.15, 4.6));
    // the bead pressed in round the basin, and the cupboards under it: four doors, a long pull each
    const bead = (l, x, z, along) => {
      const g = new THREE.CapsuleGeometry(0.075, l, 4, 10);
      top.push((along === 'x' ? g.rotateZ(Math.PI / 2) : g.rotateX(Math.PI / 2)).translate(x, 0.01, z));
    };
    for (const e of [-1, 1]) (bead(bw + 0.1, 0, e * (bd / 2 + 0.05), 'x'), bead(bd + 0.1, e * (bw / 2 + 0.05), 0, 'z'));
    for (const x of [-5.1, -1.7, 1.7, 5.1]) {
      top.push(new THREE.BoxGeometry(3.2, 2.9, 0.08).translate(x, -2.2, 4.63), new THREE.CylinderGeometry(0.06, 0.06, 2.4, 10).rotateZ(Math.PI / 2).translate(x, -1.1, 4.86));
      for (const e of [-1, 1]) top.push(new THREE.CylinderGeometry(0.045, 0.045, 0.2, 8).rotateX(Math.PI / 2).translate(x + e, -1.1, 4.76));
    }
    s.add(welded(top, this.steel));
    this.basin = { w: bw, d: bd };
  }

  buildSink() {
    const s = this.scene;
    const { w, d } = this.basin;
    const inner = new THREE.MeshStandardMaterial({ color: 0xa4abb0, metalness: 0.8, roughness: 0.32, side: THREE.DoubleSide });
    const basin = [[d, -w / 2, 0, Math.PI / 2], [d, w / 2, 0, -Math.PI / 2], [w, 0, -d / 2, 0], [w, 0, d / 2, Math.PI]].map(([l, x, z, ry]) => new THREE.PlaneGeometry(l, 1.5).rotateY(ry).translate(x, -0.75, z));
    s.add(welded([new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2).translate(0, -1.5, 0), ...basin], inner));

    // soapy water that sloshes a little
    const wg = new THREE.PlaneGeometry(w, d, 26, 18);
    wg.rotateX(-Math.PI / 2);
    this.waterBase = wg.attributes.position.array.slice();
    this.water = new THREE.Mesh(
      wg,
      new THREE.MeshStandardMaterial({ color: 0x6fa9c4, transparent: true, opacity: 0.55, roughness: 0.06, metalness: 0.1 })
    );
    this.water.position.y = -0.5;
    s.add(this.water);

    // suds, piled up against the walls
    const n = 170;
    this.suds = new THREE.InstancedMesh(
      new THREE.SphereGeometry(1, 12, 8),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55 }),
      n
    );
    this.sudsData = [];
    const m = new THREE.Matrix4();
    for (let i = 0; i < n; i++) {
      const side = i % 4;
      const along = rand(-0.5, 0.5);
      const inward = Math.random() ** 2 * 0.8;
      let x = side < 2 ? (side ? 1 : -1) * (w / 2 - inward) : along * w;
      let z = side >= 2 ? (side === 2 ? -1 : 1) * (d / 2 - inward) : along * d;
      const r = rand(0.1, 0.34);
      this.sudsData.push({ x, z, r, ph: rand(0, 6) });
      m.makeScale(r, r * 0.8, r).setPosition(x, -0.48, z);
      this.suds.setMatrixAt(i, m);
    }
    s.add(this.suds);

    // faucet
    const chrome = new THREE.MeshStandardMaterial({ color: 0xf2f4f6, metalness: 1, roughness: 0.12 });
    const tap = [
      new THREE.CylinderGeometry(0.13, 0.16, 1.7, 18).translate(0, 0.85, -d / 2 - 0.45),
      new THREE.TorusGeometry(0.55, 0.11, 14, 28, Math.PI).rotateY(Math.PI / 2).translate(0, 1.7, -d / 2 + 0.1),
      new THREE.CylinderGeometry(0.1, 0.12, 0.3, 14).translate(0, 1.55, -d / 2 + 0.65),
    ];
    // (its two handles: a hub and a cross each)
    for (const hx of [-0.55, 0.55]) {
      tap.push(new THREE.CylinderGeometry(0.16, 0.16, 0.2, 16).translate(hx, 0.1, -d / 2 - 0.45));
      for (const ry of [0.4, 0.4 + Math.PI / 2]) tap.push(new THREE.CapsuleGeometry(0.035, 0.42, 3, 8).rotateZ(Math.PI / 2).rotateY(ry).translate(hx, 0.25, -d / 2 - 0.45));
    }
    s.add(welded(tap, chrome));
    // the drip that never stops
    this.drip = new THREE.Mesh(
      new THREE.SphereGeometry(0.05, 10, 8),
      new THREE.MeshStandardMaterial({ color: 0xcfe9ff, transparent: true, opacity: 0.8, roughness: 0 })
    );
    this.drip.position.set(0, 1.4, -d / 2 + 0.65);
    s.add(this.drip);
  }

  buildRack() {
    const s = this.scene;
    const wire = new THREE.MeshStandardMaterial({ color: 0xe4e8eb, metalness: 1, roughness: 0.16 });
    // (a draining tray with a lip and grooves, and a hoop of wire a plate either side: one piece)
    const [x0, z0] = [4.7, 0.4];
    const bits = [new THREE.BoxGeometry(2.4, 0.05, 3.6).translate(x0, 0.035, z0)];
    for (const e of [-1, 1]) {
      bits.push(new THREE.CapsuleGeometry(0.05, 3.6, 4, 8).rotateX(Math.PI / 2).translate(x0 + e * 1.2, 0.09, z0), new THREE.CapsuleGeometry(0.05, 2.4, 4, 8).rotateZ(Math.PI / 2).translate(x0, 0.09, z0 + e * 1.8));
      bits.push(new THREE.CapsuleGeometry(0.035, 3.45, 4, 8).rotateX(Math.PI / 2).translate(x0 + e * 0.9, 0.12, z0));
    }
    for (let i = 0; i < 9; i++) bits.push(new THREE.CapsuleGeometry(0.022, 3.2, 3, 6).rotateX(Math.PI / 2).translate(x0 - 0.72 + i * 0.18, 0.06, z0));
    for (let i = 0; i < 11; i++)
      for (const dx of [-0.9, 0.9]) {
        const z = -1.2 + i * 0.32;
        for (const e of [-1, 1]) bits.push(new THREE.CylinderGeometry(0.024, 0.024, 0.6, 6).translate(x0 + dx + e * 0.11, 0.42, z));
        bits.push(new THREE.TorusGeometry(0.11, 0.024, 6, 10, Math.PI).translate(x0 + dx, 0.72, z));
      }
    s.add(welded(bits, wire));
  }

  buildSponge() {
    const g = new THREE.Group();
    const foam = new THREE.Mesh(new RoundedBoxGeometry(1.05, 0.36, 0.7, 4, 0.1), new THREE.MeshStandardMaterial({ color: 0xffd23f, roughness: 0.95 }));
    g.add(foam);
    const scrub = new THREE.Mesh(new RoundedBoxGeometry(1.06, 0.12, 0.71, 3, 0.05), new THREE.MeshStandardMaterial({ color: 0x2e8b3e, roughness: 1 }));
    scrub.position.y = -0.22;
    g.add(scrub);
    g.position.set(1.6, 0.4, 1.4);
    this.sponge = g;
    this.spongeVel = new THREE.Vector3();
    this.scene.add(g);
  }

  buildBubbles() {
    this.bubbles = [];
    const mat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.45, roughness: 0, iridescence: 1, iridescenceIOR: 1.3 });
    const geo = new THREE.SphereGeometry(1, 16, 12);
    for (let i = 0; i < 36; i++) {
      const b = new THREE.Mesh(geo, mat);
      b.visible = false;
      this.scene.add(b);
      this.bubbles.push({ mesh: b, life: 0 });
    }
    this.sparkles = new THREE.Points(
      new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(40 * 3), 3)),
      new THREE.PointsMaterial({ color: 0xffffff, size: 0.22, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    this.sparkVel = Array.from({ length: 40 }, () => new THREE.Vector3());
    this.scene.add(this.sparkles);
  }

  makePlate(dirty) {
    const g = new THREE.Group();
    const plate = new THREE.Mesh(
      this.plateGeo,
      new THREE.MeshPhysicalMaterial({ map: this.patternTex, roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.08, side: THREE.DoubleSide })
    );
    g.add(plate);
    if (dirty) {
      const c = document.createElement('canvas');
      c.width = c.height = 256;
      const ctx = c.getContext('2d', { willReadFrequently: true });
      drawDirt(ctx, Math.min(6, this.plates));
      const tex = texFrom(c, this.renderer);
      const dirt = new THREE.Mesh(
        this.dirtGeo,
        new THREE.MeshStandardMaterial({ map: tex, transparent: true, depthWrite: false, roughness: 0.85, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 })
      );
      g.add(dirt);
      g.userData = { ctx, tex, dirt, start: this.dirtAmount(ctx), gross: [] };
    }
    return g;
  }

  dirtAmount(ctx) {
    const d = ctx.getImageData(0, 0, 256, 256).data;
    let sum = 0;
    for (let i = 3; i < d.length; i += 4 * 5) sum += d[i];
    return sum;
  }

  nextPlate() {
    const top = this.dirtyStack.pop() || this.makePlate(true);
    if (!top.parent) this.scene.add(top);
    // refill from the back door, there are always more plates
    const fresh = this.makePlate(true);
    fresh.position.set(-4.7, 0.08 + this.dirtyStack.length * 0.2, 0.6);
    fresh.rotation.y = rand(0, 6);
    this.scene.add(fresh);
    this.dirtyStack.unshift(fresh);
    this.dirtyStack.forEach((p, i) => (p.position.y = 0.08 + i * 0.2));

    // every other plate or so comes with a little surprise
    const d = top.userData;
    const n = Math.random() < 0.55 ? 1 + (Math.random() < 0.3 ? 1 : 0) : 0;
    for (let i = 0; i < n; i++) {
      const gt = grossThing();
      const a = rand(0, 6);
      const r = rand(0.2, 0.75);
      gt.obj.position.set(Math.cos(a) * r, 0.1, Math.sin(a) * r);
      gt.obj.rotation.y = rand(0, 6);
      top.add(gt.obj);
      d.gross.push({ ...gt, vel: null });
    }

    this.plate = null;
    const from = top.position.clone();
    const r0 = top.rotation.y;
    this.tween(0.55, (k) => {
      const e = ease(k);
      top.position.lerpVectors(from, this.sinkPos, e);
      top.position.y += Math.sin(Math.PI * k) * 1.4;
      top.rotation.set(0, r0 * (1 - e), 0);
    }, () => (this.plate = top));
  }

  /** Paint the dirt away under the sponge. */
  scrubAt(x, z, strength) {
    const d = this.plate.userData;
    const lx = x - this.plate.position.x;
    const lz = z - this.plate.position.z;
    if (Math.hypot(lx, lz) > PLATE_R + 0.3) return false;
    const px = (lx / (2 * PLATE_R) + 0.5) * 256;
    const py = (lz / (2 * PLATE_R) + 0.5) * 256;
    const ctx = d.ctx;
    ctx.globalCompositeOperation = 'destination-out';
    const g = ctx.createRadialGradient(px, py, 0, px, py, 34);
    g.addColorStop(0, `rgba(0,0,0,${0.5 * strength})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(px - 36, py - 36, 72, 72);
    ctx.globalCompositeOperation = 'source-over';
    d.tex.needsUpdate = true;
    return true;
  }

  spawnBubble(p) {
    const b = this.bubbles.find((x) => x.life <= 0);
    if (!b) return;
    b.life = rand(0.8, 1.6);
    b.max = b.life;
    b.mesh.visible = true;
    b.mesh.position.set(p.x + rand(-0.4, 0.4), p.y + rand(-0.1, 0.2), p.z + rand(-0.3, 0.3));
    b.r = rand(0.05, 0.16);
    b.v = new THREE.Vector3(rand(-0.3, 0.3), rand(0.5, 1.1), rand(-0.3, 0.3));
  }

  sparkle(at) {
    const pos = this.sparkles.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      pos.setXYZ(i, at.x, at.y + 0.2, at.z);
      this.sparkVel[i].set(rand(-2, 2), rand(1, 3.5), rand(-2, 2));
    }
    pos.needsUpdate = true;
    this.sparkles.material.opacity = 1;
  }

  finishPlate() {
    const p = this.plate;
    this.plate = null;
    this.plates++;
    this.sparkle(p.position);
    p.userData.dirt.visible = false;
    const slot = Math.min(10, this.plates - 1);
    const from = p.position.clone();
    const to = new THREE.Vector3(4.7, 1.25, -1.2 + slot * 0.32 + 0.16);
    this.tween(0.75, (k) => {
      const e = ease(k);
      p.position.lerpVectors(from, to, e);
      p.position.y += Math.sin(Math.PI * k) * 2.2;
      p.rotation.set(-e * Math.PI * 0.5, 0, e * Math.PI * 2);
    }, () => {
      p.rotation.set(-Math.PI / 2, 0, 0);
      if (this.active) this.nextPlate();
    });
    this.onPlate?.(this.plates);
  }

  update(dt, t) {
    if (this.till) this.printTill(dt, t);
    // the panel dips now and then, as they do
    this.tube.intensity = Math.random() < 0.01 ? 22 : 34;

    // water slosh + bobbing suds
    const wp = this.water.geometry.attributes.position;
    for (let i = 0; i < wp.count; i++) {
      const x = this.waterBase[i * 3];
      const z = this.waterBase[i * 3 + 2];
      wp.setY(i, Math.sin(x * 1.6 + t * 1.8) * 0.025 + Math.cos(z * 2.1 + t * 1.3) * 0.02);
    }
    wp.needsUpdate = true;
    const m = new THREE.Matrix4();
    this.sudsData.forEach((s, i) => {
      const r = s.r * (1 + Math.sin(t * 1.5 + s.ph) * 0.06);
      m.makeScale(r, r * 0.8, r).setPosition(s.x, -0.48 + Math.sin(t * 1.2 + s.ph) * 0.02, s.z);
      this.suds.setMatrixAt(i, m);
    });
    this.suds.instanceMatrix.needsUpdate = true;

    // drip, drip, drip
    this.drip.position.y -= dt * (1 + (1.4 - this.drip.position.y) * 4);
    if (this.drip.position.y < -0.45) this.drip.position.y = 1.4;

    // sponge chases the pointer; a drunk hand wanders off
    const wob = this.drunk * 0.22;
    const target = this.aim.clone().add(new THREE.Vector3(Math.sin(t * 1.7) * wob + Math.sin(t * 4.1) * wob * 0.3, 0, Math.cos(t * 1.3) * wob));
    const pressing = this.down && this.active;
    target.y = pressing ? -0.02 : 0.45;
    const before = this.sponge.position.clone();
    this.sponge.position.lerp(target, 1 - Math.exp(-dt * 14));
    const vel = this.sponge.position.clone().sub(before).divideScalar(Math.max(dt, 1e-3));
    this.spongeVel.lerp(vel, 0.3);
    this.sponge.rotation.z = THREE.MathUtils.clamp(-this.spongeVel.x * 0.05, -0.35, 0.35);
    this.sponge.rotation.x = THREE.MathUtils.clamp(this.spongeVel.z * 0.05, -0.35, 0.35);
    this.sponge.scale.y = pressing ? 0.75 : 1;

    // scrubbing: only moving counts
    const speed = Math.hypot(this.spongeVel.x, this.spongeVel.z);
    if (pressing && this.plate && speed > 0.6) {
      const steps = Math.min(6, Math.ceil(before.distanceTo(this.sponge.position) / 0.12));
      let hit = false;
      for (let k = 1; k <= steps; k++) {
        const p = before.clone().lerp(this.sponge.position, k / steps);
        hit = this.scrubAt(p.x, p.z, Math.min(1, speed / 6)) || hit;
      }
      if (hit) {
        if (Math.random() < 0.5) this.spawnBubble(this.sponge.position);
        if ((this.scrubT = (this.scrubT || 0) + dt) > 0.12) {
          this.scrubT = 0;
          this.onScrub?.();
        }
      }
      // flick off anything gross the sponge runs into
      for (const g of this.plate.userData.gross) {
        if (g.vel) continue;
        const wpos = g.obj.getWorldPosition(new THREE.Vector3());
        if (wpos.distanceTo(this.sponge.position) < 0.55) {
          const away = wpos.clone().sub(this.sponge.position).setY(0).normalize();
          g.vel = away.multiplyScalar(rand(4, 6)).setY(rand(3, 5));
          g.spin = new THREE.Vector3(rand(-9, 9), rand(-9, 9), rand(-9, 9));
          this.scene.attach(g.obj);
          this.onGross?.(g.name);
        }
      }
    }

    // flicked gross things fly off the plate and out of the sink
    for (const p of this.scene.children) {
      if (!p.userData?.gross) continue;
      p.userData.gross = p.userData.gross.filter((g) => {
        if (!g.vel) return true;
        g.vel.y -= 14 * dt;
        g.obj.position.addScaledVector(g.vel, dt);
        g.obj.rotation.x += g.spin.x * dt;
        g.obj.rotation.y += g.spin.y * dt;
        g.obj.rotation.z += g.spin.z * dt;
        if (g.obj.position.y < -4) {
          g.obj.removeFromParent();
          return false;
        }
        return true;
      });
    }

    // is it clean yet?
    if (this.plate && this.active) {
      const d = this.plate.userData;
      if ((this.checkT = (this.checkT || 0) + dt) > 0.15) {
        this.checkT = 0;
        d.left = this.dirtAmount(d.ctx) / Math.max(1, d.start);
      }
      if (d.left !== undefined && d.left < 0.1 && !d.gross.some((g) => !g.vel)) this.finishPlate();
    }

    // bubbles rise, grow and pop
    for (const b of this.bubbles) {
      if (b.life <= 0) continue;
      b.life -= dt;
      b.mesh.position.addScaledVector(b.v, dt);
      b.mesh.scale.setScalar(b.r * (1 + (1 - b.life / b.max) * 0.8));
      if (b.life <= 0) b.mesh.visible = false;
    }
    // sparkles
    if (this.sparkles.material.opacity > 0) {
      const pos = this.sparkles.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        this.sparkVel[i].y -= 6 * dt;
        pos.setXYZ(i, pos.getX(i) + this.sparkVel[i].x * dt, pos.getY(i) + this.sparkVel[i].y * dt, pos.getZ(i) + this.sparkVel[i].z * dt);
      }
      pos.needsUpdate = true;
      this.sparkles.material.opacity = Math.max(0, this.sparkles.material.opacity - dt * 1.4);
    }

    this.aimCamera(dt);
  }

  /** How much of the current plate is still dirty (0..1). */
  get dirtLeft() {
    return this.plate?.userData.left ?? 1;
  }

  stop() {
    this.active = false;
    this.down = false;
  }
}
