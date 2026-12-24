// 🎪 The hall's extras: things that turn up for a moment (the ad TV on its trolley, DJ Mild Sauce,
// a pigeon, chips glowing on the carpet in a blackout) and the roulette table's LED board (the
// stonks ticker, TRADING HALTED, YOU'RE ON FIRE, the PA's announcements).
//
// - What you can click on them goes through pickProp() (main.js pickWorld): a prop says how far
//   away it is, what the crosshair label says, and what a click does.
// - They're built and their shaders compiled while the browser has nothing better to do (later(),
//   warm()), so nothing freezes the frame they turn up on.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { allWings, opensTo, walkingIn } from './world.js';
import { myTurn, roomToMake, leaveLine, handedOver as inHand, notYet } from './compile.js';

// ---------- 👆 clicking things ----------
const props = new Set();
/** p.pick(ray) → { distance, label, use() } | null. Returns a function that takes it away again. */
export function addProp(p) {
  props.add(p);
  return () => props.delete(p);
}
/** The nearest prop under the ray, as main.js's pickWorld wants it: { prop, distance } | null. */
export function pickProp(ray) {
  let best = null;
  for (const p of props) {
    const h = p.pick(ray);
    if (h && (!best || h.distance < best.distance)) best = h;
  }
  return best ? { prop: best, distance: best.distance } : null;
}
const _v = new THREE.Vector3();
/** How far along the ray a ball of radius r round c is (null: missed). Cheap: no meshes needed. */
export function hitSphere(ray, c, r) {
  if (ray.ray.distanceSqToPoint(c) > r * r) return null;
  const t = _v.subVectors(c, ray.ray.origin).dot(ray.ray.direction);
  return t > 0 && t < ray.far ? t : null;
}

// ---------- 🕰️ getting ready while nobody's looking ----------
// A shader the GPU's never seen, drawn straight away, is a freeze: the frame waits for it to compile
// and link. So things are compiled ahead, a few milliseconds a frame, as they'll be drawn (their
// scene's lights, their room's clipping planes). Their first draw does the rest (looks up the
// uniforms, checks the link), by then a quick job.
//
// Nothing here ever asks the driver how a shader went: asking waits for everything it's been handed
// so far, and that's a freeze too. compile.js does the asking, in quiet moments, and nothing's called
// ready till it has. A fence (a marker in the GPU's queue: looking at it never waits) says when the
// last lot's gone through, and only then does the next lot go in.
let W = null; // the roulette wheel: its renderer, camera and the hall's scene
let gl = null;
let fences = false; // WebGL2: fences there are
let parallel = false; // shaders compile in the background (and say when they're done)
const NO_PLANES = [];
const blank = new THREE.Scene();
const compileQ = []; // { list, i, target, planes, camera, mats, done, first, bulk }
let steppedAt = 0; // when the casino last drew a frame
const waiting = []; // compiled: { mats, seq (the fence it waits for), done, until }
const GIVE_UP = 35000; // ms a made-to-order shader's waited for (compile.js gives up on one before that)
const BUDGET = 4; // ms a frame for compiling and pictures, at most (give or take one shader)
const MAPS = ['map', 'emissiveMap', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'alphaMap', 'bumpMap', 'lightMap', 'specularMap'];
const sent = new WeakSet(); // textures we've queued for the GPU already
const texQ = []; // …and the ones still to go up (one big picture can take a few ms on its own)
let fence = null; // the GPU's done everything it had when this comes back (true: no fences, count frames)
let fenceAt = 0;
let rest = 0;
let asked = 0; // lots handed over so far (each one followed by a fence)
let back = 0; // …and how many of those the GPU's finished
export function initProps(wheel) {
  W = wheel;
  gl = wheel.renderer.getContext();
  fences = typeof gl.fenceSync === 'function';
  try {
    parallel = wheel.renderer.extensions.has('KHR_parallel_shader_compile');
  } catch {}
  wheel.onFrame(step); // (just before the frame's drawn)
  wheel.onFrame(pace);
}
/** Has the GPU done everything it was handed up to the last fence? Looking never waits. */
function caughtUp() {
  if (!fence) return true;
  let ok = performance.now() - fenceAt > 3000; // (one that never comes back doesn't hold everything up)
  if (fence === true) ok ||= --rest <= 0;
  else {
    try {
      ok ||= gl.getSyncParameter(fence, gl.SYNC_STATUS) === gl.SIGNALED;
    } catch {
      ok = true;
    }
    if (ok) gl.deleteSync(fence);
  }
  if (!ok) return false;
  fence = null;
  back = asked;
  return true;
}
function handedOver() {
  asked++;
  fenceAt = performance.now();
  if (!fences) {
    fence = true; // (no fences: a few frames' grace instead)
    rest = 6;
    return;
  }
  fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  gl.flush(); // (a fence nobody's sent never comes back)
}
// first ones to the front, bulk ones to the back, the rest in between (in the order they came)
function queue(list, x) {
  const k = x.first ? 0 : x.bulk ? -1 : list.findIndex((j) => j.bulk);
  if (k < 0) list.push(x);
  else list.splice(k, 0, x);
}
// what compile() walks: just these things (the lights come from the target scene)
const just = (list) => ({ traverse: (fn) => list.forEach(fn), traverseVisible() {} });
function upload(o) {
  for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
    if (!m) continue;
    const texs = MAPS.map((k) => m[k]);
    if (m.uniforms) for (const u of Object.values(m.uniforms)) texs.push(u?.value);
    for (const t of texs) {
      if (!t?.isTexture || t.isRenderTargetTexture || sent.has(t) || !t.image) continue;
      sent.add(t);
      texQ.push(t);
    }
  }
}
function step() {
  steppedAt = performance.now();
  // still busy with the last lot: anything new now would only queue up behind it (or you've just
  // walked in from behind the loading curtain, and the GPU's busy showing you the casino)
  if (!caughtUp() || walkingIn()) return;
  const r = W.renderer;
  const t0 = performance.now();
  settle(r);
  if (!compileQ.length && !texQ.length) return;
  const rank = compileQ[0]?.first ? 2 : 1;
  if (!myTurn(compileQ, rank)) return; // (somebody else is getting something ready: one at a time)
  let gave = false;
  const was = r.clippingPlanes;
  const progs = r.info.programs || [];
  const n0 = progs.length;
  // (compiling in the foreground, the GPU does nothing else till it's done: one new shader a lot. In
  // the background there's only so many in the making at once, compile.js)
  const full = () => performance.now() - t0 > BUDGET || !roomToMake(rank) || (!parallel && progs.length > n0);
  let planes = null;
  try {
    while (compileQ.length && !full()) {
      const job = compileQ[0];
      if (planes !== job.planes) {
        if (planes) break; // (another room's planes: next lot)
        // an empty render sets the renderer up with these clipping planes (they're part of a shader:
        // world.js does the same). It clears the canvas, but the frame's drawn straight after
        r.clippingPlanes = planes = job.planes;
        r.render(blank, job.camera);
      }
      while (job.i < job.list.length && !full()) {
        const o = job.list[job.i++];
        for (const m of r.compile(just([o]), job.camera, job.target)) job.mats.add(m);
        upload(o);
      }
      gave = true;
      if (job.i >= job.list.length) {
        compileQ.shift();
        waiting.push({ mats: job.mats, seq: asked + 1, done: job.done, until: performance.now() + GIVE_UP });
      }
    }
  } catch {
    compileQ.shift()?.done(false); // (something odd in there: it compiles the old way, when it's drawn)
  } finally {
    r.clippingPlanes = was;
  }
  // pictures up to the GPU (one a lot at least, and more if there's time)
  for (let one = true; texQ.length && (one || performance.now() - t0 < BUDGET); one = false) {
    const t = texQ.shift();
    try {
      if (t.image) r.initTexture(t);
    } catch {}
    gave = true;
  }
  if (gave) handedOver(), inHand(r);
  if (!compileQ.length && !texQ.length) leaveLine(compileQ);
}
// Ready: the fence after it's come back, and (where shaders link in the background) they're made and
// have been asked about, all of them: a draw now has nothing left to wait for.
function settle(r) {
  for (let k = 0; k < waiting.length; ) {
    const p = waiting[k];
    if (p.seq > back) {
      k++;
      continue;
    }
    let ok = true;
    if (parallel) {
      for (const m of p.mats) {
        if (notYet(r, m)) {
          ok = false;
          break;
        }
      }
    }
    if (ok || performance.now() > p.until) {
      waiting.splice(k, 1);
      p.done(ok);
    } else k++;
  }
}
// everything drawable in obj, one of each kind (the same material on the same sort of thing is
// the same shader)
function drawables(obj) {
  const seen = new Set();
  const out = [];
  obj.traverse((o) => {
    if (!o.material || !o.geometry?.attributes) return;
    const a = o.geometry.attributes;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    const key = mats.map((m) => m.id).join(',') + '|' + o.type + (o.instanceColor ? 'c' : '') + (a.color ? 'v' : '') + (a.tangent ? 't' : '') + (o.morphTargetInfluences ? 'm' : '');
    if (seen.has(key)) return;
    seen.add(key);
    out.push(o);
  });
  return out;
}
const jobs = [];
let pumping = false;
const idle = (fn) => (window.requestIdleCallback ? requestIdleCallback(fn, { timeout: 3000 }) : setTimeout(fn, 300));
/** Do fn when the browser has a moment, one job a moment (building things nobody's looking at yet). */
export function later(fn) {
  jobs.push(fn);
  pump();
}
function pump() {
  if (pumping || !jobs.length) return;
  pumping = true;
  idle(() => {
    pumping = false;
    const fn = jobs.shift();
    try {
      fn();
    } finally {
      pump();
    }
  });
}
/**
 * Compile obj's shaders in the background, as they'll be drawn: in the hall's light with no
 * clipping planes (it needn't be in the scene yet), or a room's (target: its scene, planes: its).
 * first: ahead of everything else that's waiting; bulk: behind it (the whole hall, a whole room:
 * in case you turn round, while the things that turn up for a moment can't wait). Resolves true
 * once they're ready to draw (false: it gave up, and they'll compile the old way, when drawn).
 */
export function warm(obj, { target = null, planes = NO_PLANES, camera = null, first = false, bulk = false } = {}) {
  if (!W) return Promise.resolve(false);
  return new Promise((res) => {
    let over = false;
    const done = (ok) => !over && ((over = true), res(!!ok));
    const job = { list: drawables(obj), i: 0, target: target || W.scene, planes, camera: camera || W.camera, mats: new Set(), done, first, bulk };
    queue(compileQ, job);
    // (the casino stopped drawing, say: not for ever. Still in the line, a long night at the heist, isn't
    // that: called ready now, it'd be drawn with nothing made)
    const enough = () => ((compileQ.includes(job) || waiting.some((p) => p.done === done)) && performance.now() - steppedAt < 5000 ? setTimeout(enough, 5000) : done(false));
    setTimeout(enough, 120000);
  });
}

// ---------- 🏛️ the whole hall, and every room off it that's built ----------
// Come round in the garage and you walk back in past bits of the hall (and rooms) you may never
// have looked at. So while you're still on the concrete, they're compiled (main.js comeRound).
let hallDone = null;
const roomsDone = new WeakMap(); // room → its warm()
/** Warm the hall (the first time) and every room built so far. Resolves when all that's done. */
export function warmHall() {
  if (!W) return Promise.resolve(false);
  const all = [(hallDone ??= warm(W.scene, { bulk: true }))];
  for (const w of allWings()) {
    const room = w.room;
    if (!room?.scene || room.paused) continue;
    if (!roomsDone.has(room)) {
      const p = warm(room.scene, { target: room.scene, planes: w.planes, camera: w.rc, bulk: true }).then((ok) => {
        // (and world.js needn't go through it all again on the frame you first see the room. Only
        // if it really is ready, though: a room drawn half-compiled is the very freeze this stops)
        if (ok && w.room === room && !(w.warmFor === room && w.warmReady)) {
          w.warmFor = room;
          w.warmReady = true;
        }
        return ok;
      });
      roomsDone.set(room, p);
    }
    all.push(roomsDone.get(room));
  }
  return Promise.all(all);
}

// ---------- 🚪 one room you've never seen at a time ----------
// The first time a room's drawn its geometry and pictures go over to the GPU and its shaders get
// their first use. One room, that's fine. But come out of the garage at the far end of the hall and
// turn round, and three or four rooms you've never looked at come into view on the same frame. So a
// room that's never been drawn waits its turn (world.js: not drawn till it's "ready"): one a frame,
// in the order they come into view. An archway stays dark for a frame or two; nobody notices.
const seenRooms = new WeakSet(); // drawn at least once
const readyRooms = new WeakSet(); // the casino's said its shaders are ready
let debut = null; // the room whose turn it is
let debutAt = 0;
const frustum = new THREE.Frustum();
const pv = new THREE.Matrix4();
const eyeAt = new THREE.Vector3();
function pace() {
  const now = performance.now();
  if (debut && (seenRooms.has(debut) || now - debutAt > 300)) debut = null; // (not drawn after all: next)
  const cam = W.camera;
  cam.updateMatrixWorld();
  pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
  frustum.setFromProjectionMatrix(pv);
  let next = null;
  for (const w of allWings()) {
    const room = w.room;
    if (!room) continue;
    if (w.drawn) seenRooms.add(room);
    if (w.warmFor !== room) continue; // (world.js hasn't started on it: it keeps it back itself)
    if (w.warmReady) readyRooms.add(room);
    if (!readyRooms.has(room)) continue; // (still compiling)
    if (seenRooms.has(room) || w.inside || room === debut) {
      w.warmReady = true;
      continue;
    }
    w.warmReady = false; // (wait your turn)
    // the next one's the first that's in view (the way world.js looks)
    if (!debut && !next && !room.paused && opensTo(w, eyeAt.setFromMatrixPosition(cam.matrixWorld)) && frustum.intersectsBox(w.arch) && frustum.intersectsBox(w.box)) next = w;
  }
  if (!next) return;
  debut = next.room;
  debutAt = now;
  next.warmReady = true;
}

const look = new THREE.Frustum();
const lookPV = new THREE.Matrix4();
/**
 * Would this camera see a room that's never been drawn? (Its first draw is a freeze: whatever
 * moves your head for you, the ad's sponsors say, stops short of one.)
 */
export function showsNew(cam) {
  cam.updateMatrixWorld();
  lookPV.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
  look.setFromProjectionMatrix(lookPV);
  for (const w of allWings()) {
    const room = w.room;
    if (!room || room.paused || w.drawn || seenRooms.has(room)) continue;
    if (opensTo(w, eyeAt.setFromMatrixPosition(cam.matrixWorld)) && look.intersectsBox(w.arch) && look.intersectsBox(w.box)) return true;
  }
  return false;
}

// ---------- 📟 the LED board at the wheel end of your table ----------
// A real roulette table has one: a screen on a pole by the wheel. Ours shows the Fake Stock
// Exchange: a big message up top (your $YOU price, TRADING HALTED, YOU'RE ON FIRE, happy hour…)
// and a ticker crawling along the bottom (the stocks, or the PA when it goes ding-dong).
const BW = 10; // the screen's width (hall units: about a metre)
const PH = 3.2; // the message panel's height
const SH = 0.95; // the ticker strip's height
const CW = 4096; // the ticker's canvas: copies of the items, laid end to end, so it loops seamlessly
const CH = 96;
const PW = 512;
const PHPX = 164;

function ledGrid(g, w, h) {
  // the little gaps between the LEDs
  g.fillStyle = 'rgba(0, 0, 0, 0.38)';
  for (let x = 0; x < w; x += 4) g.fillRect(x, 0, 1, h);
  for (let y = 0; y < h; y += 4) g.fillRect(0, y, w, 1);
}
function fitFont(g, text, weight, size, maxW) {
  let s = size;
  do g.font = `${weight} ${s}px Inter, "Segoe UI Emoji", system-ui, sans-serif`;
  while (g.measureText(text).width > maxW && (s -= 2) > 10);
}

/**
 * @param scene  the hall
 * @param at     [x, z] where the pole stands; it faces (look[0], look[1])
 */
export function createBoard(scene, { at = [-10.5, -10.5], look = [0, 17.2], floor = -8 } = {}) {
  const root = new THREE.Group();
  root.position.set(at[0], floor, at[1]);
  root.rotation.y = Math.atan2(look[0] - at[0], look[1] - at[1]);
  scene.add(root);

  const cy = 12; // the screen's middle, above the carpet
  const fh = SH + PH + 0.15 + 0.6; // the frame round both

  // the big message
  const pc = document.createElement('canvas');
  pc.width = PW;
  pc.height = PHPX;
  const pg = pc.getContext('2d');
  const ptex = new THREE.CanvasTexture(pc);
  ptex.colorSpace = THREE.SRGBColorSpace;

  // the ticker
  const sc = document.createElement('canvas');
  sc.width = CW;
  sc.height = CH;
  const sg = sc.getContext('2d');
  const stex = new THREE.CanvasTexture(sc);
  stex.colorSpace = THREE.SRGBColorSpace;
  stex.wrapS = THREE.RepeatWrapping;

  // The pole, the frame, the message and the ticker are one mesh with one little shader: one draw
  // (the table it stands by was here first, and the hall's draw count is a budget). The frame's
  // shading is baked into its vertices; it casts no shadow (it's a pole: nobody would miss it).
  const which = (g, k, tint = null) => {
    const n = g.index ? g.toNonIndexed() : g;
    const N = n.attributes.position.count;
    const nrm = n.attributes.normal;
    const col = new Float32Array(N * 3);
    const c = new THREE.Color();
    for (let i = 0; i < N; i++) {
      // a soft key light from above and in front, and a bit of rim
      const l = tint ? 0.55 + 0.45 * Math.max(0, nrm.getY(i) * 0.6 + nrm.getZ(i) * 0.6 + nrm.getX(i) * 0.25) : 1;
      c.setHex(tint ?? 0xffffff).multiplyScalar(l).toArray(col, i * 3);
    }
    n.setAttribute('tint', new THREE.BufferAttribute(col, 3));
    n.setAttribute('which', new THREE.BufferAttribute(new Float32Array(N).fill(k), 1));
    return n;
  };
  const geo = mergeGeometries([
    which(new THREE.CylinderGeometry(1.6, 1.8, 0.25, 20).translate(0, 0.12, 0), 0, 0x2a2533),
    which(new THREE.CylinderGeometry(0.3, 0.38, cy - fh / 2, 10).translate(0, (cy - fh / 2) / 2, 0), 0, 0x2a2533),
    which(new THREE.BoxGeometry(BW + 0.6, fh, 0.55).translate(0, cy, 0), 0, 0x231e2c),
    which(new THREE.PlaneGeometry(BW, PH).translate(0, cy + fh / 2 - 0.3 - PH / 2, 0.29), 1),
    which(new THREE.PlaneGeometry(BW, SH).translate(0, cy - fh / 2 + 0.3 + SH / 2, 0.29), 2),
  ]);
  const uni = {
    panel: { value: ptex },
    strip: { value: stex },
    rep: { value: ((BW / SH) * CH) / CW },
    scroll: { value: 0 },
    bright: { value: 1 },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms: uni,
    toneMapped: false,
    vertexShader: `
      attribute vec3 tint;
      attribute float which;
      varying vec2 vUv;
      varying vec3 vTint;
      varying float vWhich;
      void main() {
        vUv = uv;
        vTint = tint;
        vWhich = which;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform sampler2D panel;
      uniform sampler2D strip;
      uniform float rep;
      uniform float scroll;
      uniform float bright;
      varying vec2 vUv;
      varying vec3 vTint;
      varying float vWhich;
      void main() {
        vec3 c = vTint;
        if (vWhich > 1.5) c = texture2D(strip, vec2(vUv.x * rep + scroll, vUv.y)).rgb;
        else if (vWhich > 0.5) c = texture2D(panel, vUv).rgb * bright;
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const board = new THREE.Mesh(geo, mat);
  root.add(board);
  // what a click finds: the screen (never drawn: a raycast doesn't mind)
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(BW, fh - 0.6), new THREE.MeshBasicMaterial());
  screen.position.set(0, cy, 0.29);
  screen.visible = false;
  root.add(screen);

  // ---------- the message up top: the most important one wins ----------
  const msgs = new Map(); // id → { msg, prio, until }
  let shown = null;
  let shownKey = '';
  function paintPanel(m) {
    const g = pg;
    g.fillStyle = m.bg || '#07040c';
    g.fillRect(0, 0, PW, PHPX);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.shadowColor = m.color || '#ffd23f';
    g.shadowBlur = 14;
    g.fillStyle = m.dim || 'rgba(255, 240, 210, 0.85)';
    fitFont(g, m.top || '', 800, 24, PW - 30);
    g.fillText(m.top || '', PW / 2, 28);
    g.fillStyle = m.color || '#ffd23f';
    fitFont(g, m.big || '', 900, 62, PW - 24);
    g.fillText(m.big || '', PW / 2, 88);
    g.fillStyle = m.subColor || 'rgba(255, 240, 210, 0.9)';
    fitFont(g, m.sub || '', 700, 22, PW - 30);
    g.fillText(m.sub || '', PW / 2, 140);
    g.shadowBlur = 0;
    ledGrid(g, PW, PHPX);
    ptex.needsUpdate = true;
  }
  function refresh() {
    let best = null;
    for (const e of msgs.values()) if (!best || e.prio >= best.prio) best = e;
    const m = best?.msg || { top: '📉 FAKE STOCK EXCHANGE', big: '$YOU', sub: 'Opening soon. Never closing.' };
    const key = JSON.stringify(m);
    shown = m;
    if (key === shownKey) return;
    shownKey = key;
    paintPanel(m);
  }

  // ---------- the ticker along the bottom ----------
  let items = [];
  let pa = null; // { text, until }
  let stripKey = '';
  function paintStrip(list) {
    const key = JSON.stringify(list);
    if (key === stripKey) return;
    stripKey = key;
    const g = sg;
    g.fillStyle = '#06030a';
    g.fillRect(0, 0, CW, CH);
    g.textBaseline = 'middle';
    g.textAlign = 'left';
    let size = 54;
    const font = () => `800 ${size}px Inter, "Segoe UI Emoji", system-ui, sans-serif`;
    g.font = font();
    const gap = 70;
    let w = list.reduce((s, it) => s + g.measureText(it.text).width + gap, 0) || 1;
    while (w > CW && size > 20) {
      size -= 4;
      g.font = font();
      w = list.reduce((s, it) => s + g.measureText(it.text).width + gap, 0);
    }
    // as many copies as fit, the leftover spread between them: the end meets the start exactly
    const k = Math.max(1, Math.floor(CW / w));
    const extra = (CW - k * w) / (k * Math.max(1, list.length));
    let x = gap / 2;
    g.shadowBlur = 10;
    for (let c = 0; c < k; c++) {
      for (const it of list) {
        g.fillStyle = g.shadowColor = it.color || '#ffd23f';
        g.fillText(it.text, x, CH / 2 + 2);
        x += g.measureText(it.text).width + gap + extra;
      }
    }
    g.shadowBlur = 0;
    ledGrid(g, CW, CH);
    stex.needsUpdate = true;
  }
  const paintTicker = () => paintStrip(pa ? [{ text: pa.text, color: pa.color }] : items.length ? items : [{ text: '📉 THE FAKE STOCK EXCHANGE · ALL PRICES FAKE · ALL LOSSES REAL', color: '#ffd23f' }]);

  // ---------- clicking it (happy hour) ----------
  let click = null; // { label, use }
  let strips = false; // (there's another one up on a wall)
  addProp({
    pick(ray) {
      const does = shown?.click || click; // (what's on the screen first: an offer you can click)
      if (!does) return null;
      const h = ray.intersectObject(screen, false)[0];
      return h ? { distance: h.distance, label: does.label, use: does.use } : null;
    },
  });

  refresh();
  paintTicker();
  let flashT = 0;
  return {
    root,
    meshes: [board],
    /** Put a message up: { top, big, sub, color, bg, flash, click: { label, use } }; the highest prio shows. ms: then it goes. */
    show(id, msg, prio = 1, ms = 0) {
      msgs.set(id, { msg, prio, until: ms ? performance.now() + ms : 0 });
      refresh();
    },
    hide(id) {
      if (msgs.delete(id)) refresh();
    },
    /** The ticker's items: [{ text, color }] */
    ticker(list) {
      items = list;
      paintTicker();
    },
    /** The PA takes over the ticker for a while. */
    say(text, ms = 12000, color = '#ffb347') {
      pa = { text, color, until: performance.now() + ms };
      paintTicker();
    },
    /** The same ticker again, w × h, for a wall somewhere: one picture, one crawl, one more draw. */
    strip(w, h) {
      stex.repeat.x = ((w / h) * CH) / CW;
      strips = true;
      return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: stex, toneMapped: false, fog: false }));
    },
    /** The screen does something when clicked: { label, use } (null: it doesn't). */
    clickable(c) {
      click = c;
    },
    update(dt, t) {
      const now = performance.now();
      let gone = false;
      for (const [id, e] of msgs) if (e.until && now > e.until) msgs.delete(id), (gone = true);
      if (gone) refresh();
      if (pa && now > pa.until) {
        pa = null;
        paintTicker();
      }
      uni.scroll.value = (uni.scroll.value + dt * (pa ? 0.07 : 0.045)) % 1;
      if (strips) stex.offset.x = uni.scroll.value; // (the board's own shader doesn't look at that)
      // a message that matters blinks
      if (shown?.flash) {
        flashT += dt;
        uni.bright.value = Math.sin(flashT * 11) > -0.3 ? 1 : 0.35;
      } else if (flashT) {
        flashT = 0;
        uni.bright.value = 1;
      }
    },
  };
}
