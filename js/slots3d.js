import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { COLS, MULT_MAX, ROWS } from './rush-math.js';
import { take, attach, allWings, canvas as worldCanvas, getRenderer, roomEnv, toWorld, world } from './world.js';
import { hands } from './hands3d.js';
import { THEMES } from './furniture3d.js';
import { MAPS, WINDOW, bumpy, glassOf, pieces, tiled, wear } from './roomkit.js';
import { FLIGHT, FLOOR_Y, LANTERNS, LANTERN_DROP, LEVER, PANE_TOP, RIG, SEAT, flight, linkSize } from './dragonplan.js';
import { carved, finish, noiseTex, treasure } from './treasure.js';
import { DragonBoard, buildJewels, hangJewels, jewelFinish, sign as jewelSign, xOf, yOf } from './dragonboard.js';
import { DragonCab } from './dragoncab.js';
import { inTurn, toMake, roomToMake, leaveLine, handedOver } from './compile.js';
import { MEDAL, canvas, epicKey, epicSteps, flush, glowTexture, paintBanner, paintBuy, paintEpicNum, paintPay, paintPop, roundRect, tex, write } from './dragonglass.js';

const _lv = new THREE.Vector3();

// 🐉 DRAGON RUSH WIN BIG, in 3D: a 7×7 grid of real jewels on night silk, behind the glass of a
// lacquered cabinet with a golden dragon wound round it, in a courtyard at night: lanterns going up,
// clouds drifting, and the dragon's big brother flying loops over the lot. Symbols fall, bounce,
// explode and tumble. (What it's made of: treasure.js. The cabinet: dragoncab.js. Behind the glass:
// dragonboard.js. What's written on it: dragonglass.js. This one's the room, and the playing.)
// You walk up, sit on its stool, and the game's camera is your own eyes, the reels at eye level and
// the button deck under your hands (room3d.js / world.js do the walking).

// ---------------------------------------------------------------- 🎰 the slot room
// All in the room's own units: a person's eyes are 7 up from the floor (main.js), so 1 unit ≈ 24 cm.
export { FLOOR_Y };
/** The top of your stool, in front of the cabinet. */
export const STOOL = new THREE.Vector3(0, FLOOR_Y + 2.1, SEAT.z);
// your eyes, sat on it (over the front of your chest, so a little ahead of the seat): you3d.js sits
// your body's hips right on the stool from here
const SEAT_EYE = new THREE.Vector3(...SEAT.eye);
const SEAT_LOOK = new THREE.Vector3(0, 0.38, 0); // a touch down: the dragon at the top of your view, the deck at the bottom
// the other machines: [x, z, which way they face], back row either side of Dragon Rush, then the side walls
const BANK = [
  ...[8.4, 11.8, 15.2].flatMap((x, i) => [[-x, -0.4, 0.22 - i * 0.05], [x, -0.4, -(0.22 - i * 0.05)]]),
  ...[9.5, 13.3, 17.1].flatMap((z) => [[-18.2, z, Math.PI / 2], [18.2, z, -Math.PI / 2]]),
];
const BANK_STOOL = 2.7; // how far in front of its machine a stool stands
// what the real cabinets' glass says (furniture3d.js THEMES, the first four: one sheet of them), going
// along each side of the room. Their signs say the same
const themeOf = (i) => ((i >> 1) + (i & 1) * 2) % 4;
const HALL_K = 7 / 14.8; // one of the hall's units in here (your eyes are 7 up: main.js), for its furniture and finishes
// a cabinet's footprint, turned and placed, as the box round it (room3d.js colliders are upright boxes)
function footprint(x, z, yaw, [x0, z0, x1, z1]) {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  const pts = [[x0, z0], [x1, z0], [x0, z1], [x1, z1]].map(([a, b]) => [x + a * c + b * s, z - a * s + b * c]);
  const xs = pts.map((p) => p[0]);
  const zs = pts.map((p) => p[1]);
  return { rect: [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)] };
}
/** Where things are in the slot room: the stool, and what's in your way. */
export const SLOT_ROOM = {
  floor: FLOOR_Y,
  stool: STOOL,
  colliders: [
    { rect: [-3.7, -1.4, 4.1, 2.2] }, // Dragon Rush, button deck, lever and all
    { circle: [STOOL.x, STOOL.z, 0.8] },
    ...BANK.flatMap(([x, z, yaw]) => [footprint(x, z, yaw, [-1.6, -1.8, 1.6, 1.3]), { circle: [x + Math.sin(yaw) * BANK_STOOL, z + Math.cos(yaw) * BANK_STOOL, 0.75] }]),
  ],
};

const CELL = 1;
const TOP = (ROWS / 2) * CELL;
const W = COLS * CELL;
const EMOJI = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
// the framed area the camera keeps in view
const FIT = { w: 12.4, h: 10.6, cy: 0.75, cx: 0.45 };

// ---------------------------------------------------------------- 🔥 shaders, built ahead of time
// The first time anything's drawn, its shader is compiled and the frame waits for it: the room as
// you walk in, the hall's signs and labels as you walk back out (a tenth of a second, frozen).
// So they're all compiled long before, while the browser's idle, one at a time, as they'll be drawn
// (the scene's lights, fog and clipping planes), in the one line everybody getting something ready
// for the GPU stands in (compile.js, which also asks each one for its uniforms once it's done: the
// other wait on a shader's first draw), so the first frame that uses them has nothing left to do.
const idle = (fn) => (window.requestIdleCallback ? requestIdleCallback(fn, { timeout: 3000 }) : setTimeout(() => fn(), 120));
const NO_PLANES = [];
const blank = new THREE.Scene();
const warmCam = new THREE.PerspectiveCamera();
const LINE = { name: 'what you see from Dragon Rush' }; // (who we are in that line)
const later = () => 1; // (…and there's no hurry)
let warmRT = null;
const hasLight = (o) => {
  let lit = false;
  o.traverse((c) => (lit ||= !!c.isLight));
  return lit;
};
/** Compile every material in `scene` (and `extra`: things that aren't in it yet but will be).
 *  gone(): true → never mind the rest. */
function warmShaders(r, scene, { planes = NO_PLANES, camera = warmCam, extra = [], gone = () => false } = {}) {
  warmRT ||= new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false });
  const objs = [];
  // one of each: a hundred chairs sharing a material make one shader, not a hundred
  const seen = new Set();
  const gather = (root) =>
    root.traverse((o) => {
      if (!o.material) return;
      const g = o.geometry?.attributes || {};
      const kind = [o.isInstancedMesh, !!o.instanceColor, o.isSkinnedMesh, o.receiveShadow, !!g.color, !!g.tangent, !!o.morphTargetInfluences].map(Number).join('');
      const key = [o.material].flat().map((m) => m.id).join() + ':' + kind;
      if (seen.has(key)) return;
      seen.add(key);
      // (compile() does everything under what it's given too, and counts the lights in there on top
      // of the scene's: a thing with children goes in as a stand-in, the same mesh without them,
      // so one compile is one shader, not a whole dealer's worth in a single moment)
      if (!o.children.length) objs.push(o);
      else if (o.isMesh && !o.isInstancedMesh && !o.isSkinnedMesh && !o.morphTargetInfluences) {
        const stand = new THREE.Mesh(o.geometry, o.material);
        stand.receiveShadow = o.receiveShadow;
        objs.push(stand);
      } else if (o.isSprite) objs.push(new THREE.Sprite(o.material));
      else if (!hasLight(o)) objs.push(o);
    });
  gather(scene);
  for (const o of extra) gather(o);
  // the clipping planes are part of a shader, and compile() uses whatever the last render set:
  // an empty render into a 1×1 target sets ours (and draws nothing anyone sees)
  const clip = () => {
    const rt = r.getRenderTarget();
    const was = r.clippingPlanes;
    r.setRenderTarget(warmRT);
    r.clippingPlanes = planes;
    r.render(blank, warmCam);
    r.clippingPlanes = was;
    r.setRenderTarget(rt);
  };
  const slice = (fn) =>
    new Promise((res, rej) =>
      idle((d) => {
        try {
          res(fn(d));
        } catch (e) {
          rej(e);
        }
      }),
    );
  const more = (d, t0) => performance.now() - t0 < 5 && (d?.timeRemaining?.() ?? 0) > 1;
  return (async () => {
    try {
      while (objs.length && !gone()) {
        await toMake(LINE, later, gone);
        await slice((d) => {
          if (gone() || !roomToMake(later())) return; // (somebody got in first, while it waited for a quiet moment)
          const t0 = performance.now();
          clip();
          do r.compile(objs.shift(), camera, scene);
          while (objs.length && more(d, t0) && roomToMake(later()));
          handedOver(r);
        });
      }
    } catch {
      // (a scene that won't warm just compiles the old way, when it's first drawn)
    } finally {
      leaveLine(LINE);
    }
  })();
}
/** Send another room's pictures up to the graphics card, one per idle moment (the ones it hasn't
 *  got yet). Only the modest ones: a big painted canvas takes longer to send than a moment lasts,
 *  so those still go up when the room's first drawn, the way they always did. */
const TEX_MAX = 512 * 512;
function warmTextures(r, scene, gone = () => false) {
  const list = [];
  const seen = new Set();
  scene.traverse((o) => {
    for (const m of [o.material || []].flat())
      for (const k in m) {
        const t = m[k];
        if (!t?.isTexture || seen.has(t)) continue;
        seen.add(t);
        const img = t.image;
        if (t.isRenderTargetTexture || t.isVideoTexture || t.isCubeTexture || t.isCompressedTexture || t.version === 0) continue;
        if (!img || img.complete === false || !(img.width * img.height <= TEX_MAX) || img.width * img.height === 0 || (t.isDataTexture && !img.data)) continue;
        if (r.properties.get(t).__version === t.version) continue; // (it's up there already)
        list.push(t);
      }
  });
  return (async () => {
    for (const t of list) {
      await inTurn(LINE, later, gone);
      await new Promise((res) => idle(res));
      if (gone()) break;
      try {
        if (r.properties.get(t).__version !== t.version) r.initTexture(t);
      } catch {}
      handedOver(r);
    }
    leaveLine(LINE);
  })();
}
// the kinds of thing that turn up in the hall later (a number over the felt, a name tag, a sign):
// never drawn, just so their shaders are there before the real ones are
let hallSpares = null;
function spares() {
  if (hallSpares) return hallSpares;
  const map = new THREE.Texture();
  const plane = new THREE.PlaneGeometry(1, 1);
  const basic = (o) => new THREE.Mesh(plane, new THREE.MeshBasicMaterial({ map, ...o }));
  return (hallSpares = [
    new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true })),
    new THREE.Sprite(new THREE.SpriteMaterial({ map, alphaTest: 0.5 })),
    basic({}),
    basic({ side: THREE.DoubleSide }),
    basic({ toneMapped: false }),
    basic({ toneMapped: false, side: THREE.DoubleSide }),
  ]);
}

export const SYMBOL_INFO = {
  sapph: { name: 'SAPPHIRES', color: '#3d7bff' },
  amethyst: { name: 'AMETHYSTS', color: '#b061ff' },
  jade: { name: 'JADE RINGS', color: '#22c46e' },
  amber: { name: 'AMBER HEARTS', color: '#ff8c1a' },
  lantern: { name: 'LANTERNS', color: '#ff3b2f' },
  ingot: { name: 'GOLD INGOTS', color: '#ffc93a' },
  dragon: { name: 'DRAGONS', color: '#ff2d55' },
  pearl: { name: 'FLAMING PEARLS', color: '#ffd6ec' },
  // ✨ special markers
  envelope: { name: 'RED ENVELOPE', color: '#ff3b2f' },
  cookie: { name: 'FORTUNE COOKIE', color: '#f2c14e' },
  gong: { name: 'TEMPLE GONG', color: '#ffd23f' },
  firecracker: { name: 'FIRECRACKER', color: '#ff5a1f' },
  egg: { name: 'DRAGON EGG', color: '#ffb020' },
  egg1: { name: 'CRACKED EGG', color: '#ffb020' },
  wild: { name: 'BABY DRAGON WILD', color: '#3dff8a' },
  kite: { name: 'KITE', color: '#3dafff' },
  cat: { name: 'LUCKY CAT', color: '#ffd23f' },
  moon: { name: 'FULL MOON', color: '#ffe6a0' },
  panda: { name: 'LAZY PANDA', color: '#ffffff' },
  taxman: { name: 'DRAGON TAX INSPECTOR', color: '#5ee08f' },
};

// ---------------------------------------------------------------- the room's pictures
const REEL_THEMES = [
  { bg: ['#0c0210', '#4a0c3a'], syms: ['🍒', '🔔', '💎', '🍋', '⭐', '🍀', '💰', '🍉'] },
  { bg: ['#02100d', '#07463a'], syms: ['🐼', '🎋', '🏮', '🧧', '🐉', '🪙', '🌸', '🍊'] },
  { bg: ['#100602', '#5c2606'], syms: ['🐯', '🔥', '💰', '👑', '🐅', '💎', '⚡', '🎰'] },
];
const BANK_NAMES = ['LUCKY 7s', 'FORTUNE PANDA', 'TIGER CASH', 'JADE EMPEROR', 'MOON CAT', 'GOLDEN KOI', 'CHERRY BOMB', 'FIRE OX', 'PEARL PALACE', '88 FORTUNES', 'DIAMOND DAVE', 'LOTUS GOLD'];
// every machine's reels in one picture: a strip per theme, side by side, each 3 columns of 8
// symbols looped top to bottom. A screen shows 3 rows of its strip and scrolls to spin.
const STRIP = { w: 192, h: 512 };
function reelAtlas() {
  const { w, h } = STRIP;
  const [c, g] = canvas(w * REEL_THEMES.length, h);
  const cell = w / 3;
  REEL_THEMES.forEach(({ bg, syms }, i) => {
    const x0 = i * w;
    const gr = g.createLinearGradient(x0, 0, x0 + w, 0);
    gr.addColorStop(0, bg[0]);
    gr.addColorStop(0.5, bg[1]);
    gr.addColorStop(1, bg[0]);
    g.fillStyle = gr;
    g.fillRect(x0, 0, w, h);
    g.font = `${Math.round(cell * 0.72)}px ${EMOJI}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (let col = 0; col < 3; col++) for (let r = 0; r < 8; r++) g.fillText(syms[(r + col * 3) % 8], x0 + cell / 2 + col * cell, cell * 0.53 + r * cell);
    g.fillStyle = 'rgba(255,200,90,0.6)';
    g.fillRect(x0 + cell - 1, 0, 2, h);
    g.fillRect(x0 + 2 * cell - 1, 0, 2, h);
  });
  const t = tex(c);
  t.wrapT = THREE.RepeatWrapping;
  return t;
}
// every machine's lit sign, in one picture (2 across, 6 down)
const SIGN = { w: 384, h: 144, cols: 2, rows: 6 };
function signAtlas(names) {
  const { w, h, cols, rows } = SIGN;
  const [c, g] = canvas(w * cols, h * rows);
  names.forEach((name, i) => {
    const x = (i % cols) * w;
    const y = Math.floor(i / cols) * h;
    // gold leaf on black glass, lit red from behind
    g.fillStyle = '#070203';
    g.fillRect(x, y, w, h);
    const gr = g.createRadialGradient(x + w / 2, y + h / 2, 0, x + w / 2, y + h / 2, w * 0.52);
    gr.addColorStop(0, ['#5c0f14', '#0d3d33', '#4c2408', '#33104c'][i % 4]);
    gr.addColorStop(1, 'rgba(7,2,3,0)');
    g.fillStyle = gr;
    g.fillRect(x, y, w, h);
    g.lineWidth = 3;
    g.strokeStyle = '#c99548';
    roundRect(g, x + 8, y + 8, w - 16, h - 16, 14);
    g.stroke();
    write(g, name, x + w / 2, y + h * 0.52, w - 52, 50, { space: 0.03 });
  });
  return tex(c);
}
const easeBack = (u) => 1 + 2.70158 * (u - 1) ** 3 + 1.70158 * (u - 1) ** 2;
export class DragonRush3D {
  /** free: you're in the room in first person (room3d.js), and the game's view is your eyes on the stool */
  constructor(container, { slotEl, onLeverDown, onLeverUp, onScreenTap, onMenuTap, onKey, free = false }) {
    this.container = container;
    this.slotEl = slotEl;
    this.onLeverDown = onLeverDown;
    this.onLeverUp = onLeverUp;
    this.onScreenTap = onScreenTap;
    this.onMenuTap = onMenuTap;
    this.onKey = onKey;
    this.free = free;
    this.speed = 1;

    // built into the casino (world.js): its renderer, no canvas of our own
    const wing = take();
    const renderer = (this.renderer = wing ? getRenderer() : new THREE.WebGLRenderer({ antialias: true }));
    // resolution drops a notch while frames are slow (huge wins) and comes back once it's calm
    this.maxRatio = Math.min(window.devicePixelRatio, 2);
    this.ratio = this.maxRatio;
    this.perf = { t: 0, n: 0, best: Infinity, calm: 0 };
    if (!wing) {
      renderer.setPixelRatio(this.ratio);
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.05;
      renderer.localClippingEnabled = true;
      container.appendChild(renderer.domElement);
    }

    this.scene = new THREE.Scene();
    this.scene.environment = wing ? roomEnv(renderer, () => new RoomEnvironment()) : new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;

    // sat at the machine it's a person's field of view; framed round the old 2D layout, a long lens
    this.camera = new THREE.PerspectiveCamera(free ? 71 : 30, 1, 0.1, 400);
    this.target = new THREE.Vector3(FIT.cx, FIT.cy, 0);
    this.dist = 26;
    this.camera.position.copy(SEAT_EYE);
    this.camera.lookAt(SEAT_LOOK);
    // where a trophy can stand while you're on the stool, clear of the reels, the bonus screen, both glasses
    // and the buttons: a spot in your view (across and up, for one ahead) and which way there's room from
    // there. The best first (flair3d.js beside())
    this.spare = [
      { at: [0.97, -0.075], grow: [1, 0] }, // on the floor past the lever
      { at: [0, 0.54], grow: [0, 1] }, // up on the roof, over the bonus screen (a window taller than it's wide)
      { at: [-0.53, 0.41], grow: [-1, 1] }, // over the left-hand glass (you're looking a bit down)
      { at: [0, -0.76], grow: [0, -1] }, // in your lap (you're looking at the buttons)
    ];

    // night: hardly any light but what's hung up. (How many lights there are is part of every shader,
    // so they're all in from the start; more or fewer later would mean building every one again.)
    this.scene.add(new THREE.HemisphereLight(0xffe8d8, 0x201018, 0.4));
    const key = new THREE.DirectionalLight(0xffe2c4, 0.85);
    key.position.set(3, 6, 10);
    this.scene.add(key);
    // the two lanterns off the cabinet's eaves: they really light its lacquer
    this.lamps = LANTERNS.map(([x, y, z]) => {
      const l = new THREE.PointLight(0xff9448, 9, 15, 1.6);
      l.position.set(x, y - LANTERN_DROP, z + 0.1);
      this.scene.add(l);
      return l;
    });

    // the machine itself (reels, pagoda frame, lever, sparks): built in its own units, then shrunk
    // into the cabinet's screen, person-sized
    this.rig = new THREE.Group();
    this.rig.scale.setScalar(RIG.k);
    this.rig.position.set(0, RIG.y, 0);
    this.scene.add(this.rig);
    this.rig.updateMatrixWorld();
    // the jewels: only drawn inside the window, so they fall in from its top edge like real tumbles.
    // Two finishes: lying there, and lit from inside because they've won
    this.jewelMat = jewelFinish();
    this.hotMat = jewelFinish();
    this.hotMat.userData.u.uWin.value = 1;
    this.kinds = buildJewels(this.jewelMat);
    this.kinds.wild.add(jewelSign('WILD'));
    treasure.then(() => hangJewels(this.kinds));
    // one of every symbol on a shelf nobody ever sees: the casino's warm-up compiles walk the whole
    // scene, so the firecracker's shader is ready long before the first firecracker lands
    this.shelf = new THREE.Group();
    this.shelf.visible = false;
    for (const id of Object.keys(this.kinds)) this.shelf.add(this.kinds[id].clone());
    this.shelf.add(new THREE.Mesh(this.kinds.jade.geometry, this.hotMat));
    this.rig.add(this.shelf);

    this.inCasino = !!wing;
    this.buildSky();
    this.buildDragon();
    this.cab = new DragonCab(this.scene, this.kinds);
    this.silk = new DragonBoard(this.rig);
    this.buildSparks();
    this.buildLever();
    // a warm light over your shoulder on the deck and the stool, and a low one over the floor
    const over = (this.over = new THREE.PointLight(0xffd2a0, 15, 18, 1.5));
    over.position.set(0, 5.5, 8);
    const wash = (this.wash = new THREE.PointLight(0xff9a58, 16, 38, 1.3));
    wash.position.set(0, 10, 18);
    this.scene.add(over, wash);
    this.buildScreens();

    this.board = new THREE.Group();
    this.rig.add(this.board);
    this.cells = Array.from({ length: COLS }, () => Array(ROWS).fill(null));

    this.anims = [];
    this.shake = 0;
    this.mode = 0;
    this.modeTarget = 0;
    this.boost = 0;
    this.pointer = { x: 0, y: 0, sx: 0, sy: 0 };
    container.addEventListener('pointermove', (e) => {
      const r = container.getBoundingClientRect();
      this.pointer.x = ((e.clientX - r.left) / r.width - 0.5) * 2;
      this.pointer.y = ((e.clientY - r.top) / r.height - 0.5) * 2;
      this.pointer.at = { clientX: e.clientX, clientY: e.clientY };
      renderer.domElement.style.cursor = this.hitsLever(e) ? (this.leverHeld ? 'grabbing' : 'grab') : this.touchAt(e) ? 'pointer' : '';
    });
    // the lever: press to pull, hold it down for turbo
    renderer.domElement.addEventListener('pointerdown', (e) => {
      // the cabinet's screen saying "FREE SPINS!": a tap on it is the START button
      if (this.epicOn && this.hitsScreen(e)) {
        e.preventDefault();
        this.onScreenTap?.();
        return;
      }
      // the buy menu or the paytable on the glass: which bit of it you touched
      const tap = this.menuOn && this.menuAt(e);
      if (tap) {
        e.preventDefault();
        this.onMenuTap?.(tap);
        return;
      }
      // a button on the deck, or something on one of the glasses
      const id = this.touchAt(e);
      if (id) {
        e.preventDefault();
        this.cab.press(id);
        this.onKey?.(id);
        return;
      }
      if (!this.hitsLever(e)) return;
      e.preventDefault();
      this.leverHeld = true;
      this.leverT = 0;
      // (not with the mouse grabbed, the casino's way: the browser throws, and the lever never pulls)
      try {
        if (!document.pointerLockElement) renderer.domElement.setPointerCapture?.(e.pointerId);
      } catch {}
      renderer.domElement.style.cursor = 'grabbing';
      this.onLeverDown?.();
    });
    const release = () => {
      if (!this.leverHeld) return;
      this.leverHeld = false;
      this.onLeverUp?.();
    };
    renderer.domElement.addEventListener('pointerup', release);
    renderer.domElement.addEventListener('pointercancel', release);
    addEventListener('blur', release);

    this.clock = new THREE.Clock();
    this.running = false;
    if (wing) {
      attach(wing, this);
      this.paused = true; // till start()
    }
    new ResizeObserver(() => this.resize()).observe(wing ? worldCanvas() : container);
    this.resize();
    this.preload();
    // and while nobody's looking: our shaders, the other rooms' and the hall's, a few at a time, and every picture
    // that has a first time (the fonts, the emoji, the bonus screen), so the first walk-in, the
    // first win, the first bonus and the walk back out have nothing left to set up
    setTimeout(() => {
      if (wing) {
        this.warm(() => warmShaders(renderer, this.scene, { planes: wing.planes, camera: this.camera }));
        this.warmAround();
      }
      this.prepaint();
    }, 1200);
  }
  // one warm-up at a time (they'd only fight over the same idle moments)
  warm(fn) {
    this._warming = (this._warming || Promise.resolve()).then(fn, fn);
    return this._warming;
  }
  // What you'll see on the way back out: the other rooms through their archways (a room you've
  // never looked at had its whole set of shaders built on the frame you first saw it, a tenth of a
  // second frozen as you walked out of here) and the hall, everything in it now (things turn up in
  // it all evening: the next time you walk in here, whatever's new out there gets done while you
  // play). Each one as it'll be drawn: its own lights, fog and clipping. Rooms first: they're the
  // ones across the hall, straight ahead as you leave.
  warmAround() {
    const W = world();
    if (!W) return;
    for (const w of allWings()) {
      const room = w.room;
      if (w === this.wing || !room?.scene) continue;
      const gone = () => w.room !== room;
      this.warm(() => !gone() && warmShaders(this.renderer, room.scene, { planes: w.planes, camera: w.rc, gone }).then(() => !gone() && warmTextures(this.renderer, room.scene, gone)));
    }
    this.warm(() => warmShaders(this.renderer, W.scene, { camera: W.camera, extra: spares() }));
  }
  // Every picture goes up to the graphics card a few at a time while the browser's idle, not all
  // at once on the first frame you see the room (that was a stall as you came through the arch).
  preload() {
    const seen = new Set();
    const list = [];
    const grab = (t) => t?.isTexture && !seen.has(t) && seen.add(t) && list.push(t);
    const walk = (o) =>
      o.traverse((m) => {
        for (const mat of [m.material].flat()) if (mat) for (const k of MAPS) grab(mat[k]);
      });
    walk(this.scene);
    const idle = (fn) => (window.requestIdleCallback ? requestIdleCallback(fn, { timeout: 3000 }) : setTimeout(() => fn({ timeRemaining: () => 8 }), 120));
    const step = (d) => {
      const t0 = performance.now();
      while (list.length && performance.now() - t0 < 6 && d.timeRemaining() > 2) {
        try {
          this.renderer.initTexture(list.shift());
        } catch {}
      }
      if (list.length) idle(step);
    };
    idle(step);
  }
  /** One frame, drawn by the casino (world.js). */
  tick() {
    // (walked in: the rooms and the hall you'll see on the way out get done while you're in here)
    const inside = !!this.wing?.inside;
    if (inside && !this.wasInside) setTimeout(() => this.warmAround(), 800);
    this.wasInside = inside;
    this.frame(true);
  }

  // ---------- scenery ----------
  buildSky() {
    const s = this.scene;
    // Past the sky's edges (and past how far the eye sees: 331 of our units) there's only the colour the
    // casino's cleared to. So all of it melts into exactly that well before it ends, bonus or not
    const night = (hex) => ({ value: new THREE.Color(hex) });
    const sky = new THREE.Mesh(
      new THREE.PlaneGeometry(600, 390),
      new THREE.ShaderMaterial({
        depthWrite: false,
        uniforms: {
          uFree: { value: 0 },
          uNoise: { value: noiseTex() },
          uClear: { value: world()?.bg ?? new THREE.Color(0x0c0410) },
          uLow: night(0x35110d), uLowFree: night(0x43162c),
          uHigh: night(0x3a1a5c), uHighFree: night(0x581a78),
        },
        vertexShader: 'varying vec2 vP; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vP = w.xy; gl_Position = projectionMatrix * viewMatrix * w; }',
        fragmentShader: `varying vec2 vP; uniform float uFree; uniform sampler2D uNoise;
          uniform vec3 uClear, uLow, uLowFree, uHigh, uHighFree;
          float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
          void main(){
            // (by the angle you see it at, or close up all of the melting's squeezed into one line)
            float out_ = smoothstep(0.1, 1.0, atan(length(vP - vec2(0.0, 2.4)) / 126.0) / 1.127);
            vec3 c = mix(mix(uLow, uLowFree, uFree), mix(uHigh, uHighFree, uFree), smoothstep(-8.0, 34.0, vP.y));
            // thin high smoke, lit from below by the lanterns
            float a = texture2D(uNoise, vP * vec2(0.0022, 0.0041) + 0.3).g;
            float haze = texture2D(uNoise, vP * vec2(0.0035, 0.0068) + 0.43 + a * 0.22).r;
            c *= 0.72 + 0.75 * smoothstep(0.3, 0.75, haze);
            // a few stars
            vec2 g = vP / 9.0;
            vec2 id = floor(g);
            float h = hash(id);
            vec2 d = (fract(g) - 0.2 - 0.6 * vec2(hash(id + 3.1), hash(id + 7.7))) * 9.0;
            c += vec3(0.62, 0.6, 0.78) * step(0.72, h) * (h - 0.62) * 1.6 * exp(-dot(d, d) * 9.0) * smoothstep(34.0, 60.0, vP.y);
            gl_FragColor = vec4(mix(c, uClear, out_), 1.0);
            #include <colorspace_fragment>
            // (a dark slope has few shades to go through: a grain of noise, so they don't show as stripes)
            gl_FragColor.rgb += (hash(gl_FragCoord.xy) - 0.5) * 0.9 / 255.0;
          }`,
      }),
    );
    sky.position.set(0, 85, -120); // (up to y 280, down to -110)
    s.add(sky);
    this.sky = sky;

    const sun = new THREE.Mesh(new THREE.PlaneGeometry(46, 46), new THREE.MeshBasicMaterial({ map: glowTexture('rgba(255,236,200,0.55)', 'rgba(255,170,120,0)'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    sun.position.set(-30, 6, -110);
    const disc = new THREE.Mesh(new THREE.CircleGeometry(6, 48), new THREE.MeshBasicMaterial({ color: 0xfff1d6, transparent: true, opacity: 0.9 }));
    disc.position.set(-30, 6, -109);
    // the far view (sun, mountains, pagodas): in the casino the courtyard's walls hide all of it,
    // so it isn't drawn there at all
    const far = new THREE.Group();
    far.visible = !this.inCasino;
    far.add(sun, disc);
    s.add(far);

    // mountain ranges, far → near, with two pagodas on the middle range: all one mesh, coloured
    // per vertex (five flat silhouettes were five draws)
    const hills = [];
    const tint = (geo, color) => {
      const c = new THREE.Color(color);
      const n = geo.attributes.position.count;
      const a = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) c.toArray(a, i * 3);
      geo.setAttribute('color', new THREE.BufferAttribute(a, 3));
      geo.deleteAttribute('uv');
      geo.deleteAttribute('normal');
      return geo;
    };
    const ranges = [
      { z: -95, base: -6, amp: 20, color: 0x3a1628, seed: 3 },
      { z: -70, base: -9, amp: 14, color: 0x230d1e, seed: 7 },
      { z: -48, base: -13, amp: 9, color: 0x120812, seed: 11 },
    ];
    for (const r of ranges) {
      const sh = new THREE.Shape();
      sh.moveTo(-220, -60);
      let seed = r.seed;
      const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
      for (let x = -220; x <= 220; x += 6) {
        const peak = Math.pow(Math.abs(Math.sin(x * 0.035 + r.seed)), 3) * r.amp + rnd() * r.amp * 0.25;
        sh.lineTo(x, r.base + peak);
      }
      sh.lineTo(220, -60);
      hills.push(tint(new THREE.ShapeGeometry(sh).translate(0, 0, r.z), r.color));
    }
    const pagoda = () => {
      const sh = new THREE.Shape();
      const tiers = 5;
      let y = 0;
      const pts = [];
      for (let i = 0; i < tiers; i++) {
        const w = 3.2 - i * 0.5;
        pts.push([-w * 0.55, y], [-w * 0.55, y + 0.9], [-w, y + 1.0], [-w * 0.6, y + 1.35]);
        y += 1.35;
      }
      sh.moveTo(pts[0][0], 0);
      pts.forEach(([x, py]) => sh.lineTo(x, py));
      sh.lineTo(0, y + 1.4);
      [...pts].reverse().forEach(([x, py]) => sh.lineTo(-x, py));
      sh.lineTo(-pts[0][0], 0);
      return new THREE.ShapeGeometry(sh);
    };
    const pg = pagoda();
    [[-40, -2, -69, 1.6], [46, -4, -69, 1.2]].forEach(([x, y, z, k]) => hills.push(tint(pg.clone().scale(k, k, k).translate(x, y, z), 0x1a0a16)));
    far.add(new THREE.Mesh(mergeGeometries(hills), new THREE.MeshBasicMaterial({ vertexColors: true })));
    for (const h of hills) h.dispose();

    // clouds: one instanced mesh, each its own size, tint and drift
    const [cc, cg] = canvas(256, 128);
    // (a long flat bank of little puffs, thin as breath: thicker in the middle than at the ends)
    for (let i = 0; i < 90; i++) {
      const a = Math.random() * 2 - 1;
      const x = 128 + a * 96;
      const y = 66 + (Math.random() - 0.5) * 40 * (1 - a * a);
      const rr = (8 + Math.random() * 20) * (1.1 - Math.abs(a) * 0.6);
      const gr = cg.createRadialGradient(x, y, 0, x, y, rr);
      gr.addColorStop(0, 'rgba(255,255,255,0.13)');
      gr.addColorStop(1, 'rgba(255,255,255,0)');
      cg.fillStyle = gr;
      cg.fillRect(0, 0, 256, 128);
    }
    const CLOUDS = 16;
    this.clouds = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 0.34), new THREE.MeshBasicMaterial({ map: tex(cc), transparent: true, depthWrite: false, opacity: 0.5 }), CLOUDS);
    this.cloudData = [];
    const col = new THREE.Color();
    for (let i = 0; i < CLOUDS; i++) {
      const k = 14 + Math.random() * 22;
      this.cloudData.push({ p: new THREE.Vector3(-90 + Math.random() * 180, -4 + Math.random() * 26, -20 - Math.random() * 60), k, v: 0.4 + Math.random() * 0.9 });
      // (a thinner cloud is a dimmer one: they were each their own opacity once)
      this.clouds.setColorAt(i, col.setHSL(0.98 + Math.random() * 0.06, 0.45, 0.42).multiplyScalar(0.5 + Math.random() * 0.45));
    }
    this.clouds.frustumCulled = false;
    s.add(this.clouds);

    // rising sky lanterns: one instanced mesh too
    const [lc, lg] = canvas(64, 96);
    const lgr = lg.createRadialGradient(32, 50, 2, 32, 50, 32);
    lgr.addColorStop(0, 'rgba(255,200,80,0.9)');
    lgr.addColorStop(1, 'rgba(255,90,20,0)');
    lg.fillStyle = lgr;
    lg.fillRect(0, 0, 64, 96);
    lg.fillStyle = '#ff5a1f';
    roundRect(lg, 20, 30, 24, 36, 8);
    lg.fill();
    lg.fillStyle = '#ffe08a';
    lg.fillRect(22, 28, 20, 4);
    lg.fillRect(22, 64, 20, 4);
    const LANTERNS = 44;
    this.lanterns = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.66, 1), new THREE.MeshBasicMaterial({ map: tex(lc), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }), LANTERNS);
    this.lanterns.frustumCulled = false;
    this.lanternData = Array.from({ length: LANTERNS }, () => ({
      p: new THREE.Vector3(-40 + Math.random() * 80, -14 + Math.random() * 40, -8 - Math.random() * 40),
      k: 0.8 + Math.random() * 1.2,
      v: 0.4 + Math.random() * 0.8,
      ph: Math.random() * 6,
    }));
    s.add(this.lanterns);
    this.updateSky(0, 0);

    // golden sparkles in the air
    const n = 260;
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      pos[i * 3] = -30 + Math.random() * 60;
      pos[i * 3 + 1] = -10 + Math.random() * 30;
      pos[i * 3 + 2] = -4 - Math.random() * 30;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.dust = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.22, map: glowTexture('rgba(255,240,180,1)'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xffd98a }));
    s.add(this.dust);
  }

  // the clouds drift, the lanterns rise (and start again at the bottom)
  updateSky(dt, t) {
    const m = this._sm || (this._sm = new THREE.Matrix4());
    const one = this._q1 || (this._q1 = new THREE.Quaternion());
    const s = this._ss || (this._ss = new THREE.Vector3());
    this.cloudData.forEach((c, i) => {
      c.p.x += c.v * dt * (1 + (this.boost || 0) * 3);
      if (c.p.x > 100) c.p.x = -100;
      this.clouds.setMatrixAt(i, m.compose(c.p, one, s.set(c.k, c.k, 1)));
    });
    this.clouds.instanceMatrix.needsUpdate = true;
    this.lanternData.forEach((l, i) => {
      l.p.y += l.v * dt;
      l.p.x += Math.sin(t * 0.6 + l.ph) * dt * 0.3;
      if (l.p.y > 28) l.p.y = -14;
      this.lanterns.setMatrixAt(i, m.compose(l.p, one, s.set(l.k, l.k, l.k)));
    });
    this.lanterns.instanceMatrix.needsUpdate = true;
  }

  // 🐉 the cabinet's dragon has a big brother, flying loops over the courtyard: the same head, and a
  // body of scaly links that follow it
  buildDragon() {
    const N = (this.dragonN = FLIGHT.links);
    this.dragonMat = finish();
    this.dragonBody = new THREE.InstancedMesh(carved('link'), finish({ scales: true }), N);
    this.dragonBody.frustumCulled = false;
    this.scene.add(this.dragonBody);
    this.dragonHead = new THREE.Group();
    this.dragonHead.add(new THREE.Mesh(carved('head'), this.dragonMat), new THREE.Mesh(carved('jaw'), this.dragonMat));
    this.dragonHead.scale.setScalar(FLIGHT.head);
    this.scene.add(this.dragonHead);
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: glowTexture('rgba(255,120,60,0.55)'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.dragonGlow = glow;
    // (you look up at it from anywhere in the yard: the glow turns to whoever's looking)
    const p = new THREE.Vector3();
    const k = new THREE.Vector3();
    glow.onBeforeRender = (r, s, cam) => {
      cam.matrixWorld.decompose(p, glow.quaternion, k);
      glow.updateMatrixWorld();
    };
    this.scene.add(glow);
    this.dragonT = 0;
    this.near = 0; // how far down into the courtyard it's come
    this.dive = 0; // the phase it's diving to (see swoop)
    this._m = new THREE.Matrix4();
    this._q = new THREE.Quaternion();
    this._e = new THREE.Euler();
    this._v = new THREE.Vector3();
    this._s = new THREE.Vector3();
    this._head = new THREE.Vector3();
    this._ahead = new THREE.Vector3();
    this._up = new THREE.Vector3(0, 1, 0);
  }

  dragonAt(a, near, out) {
    return out.fromArray(flight(a, near));
  }
  /** Still on its way down to the low pass behind the machine? (how much of the loop's left, 0 if it's not) */
  diving() {
    const left = this.dive - this.dragonT;
    return left > 0 && left < 9 ? left : 0;
  }

  updateDragon(dt) {
    // (a long way round to the low pass: it hurries, so you see it while the win's still on)
    this.dragonT += dt * (0.2 + this.boost * 0.7 + this.mode * 0.1 + Math.max(0, this.diving() - 2.6) * 0.35);
    // (down in a curve, not in a blink. Not in the casino there are no walls to fly over: always the low loop)
    this.near = THREE.MathUtils.damp(this.near, this.inCasino ? this.boost : 1, 2.4, dt);
    const near = this.near;
    const ahead = this.dragonAt(this.dragonT + FLIGHT.step, near, this._ahead);
    for (let i = 0; i < this.dragonN; i++) {
      this.dragonAt(this.dragonT - i * FLIGHT.step, near, this._v);
      const r = linkSize(i);
      // (each link points at the one before it)
      this._m.lookAt(ahead, this._v, this._up);
      this._q.setFromRotationMatrix(this._m);
      this._m.compose(this._v, this._q, this._s.set(r, r, 1.02));
      this.dragonBody.setMatrixAt(i, this._m);
      ahead.copy(this._v);
    }
    this.dragonBody.instanceMatrix.needsUpdate = true;
    const head = this.dragonAt(this.dragonT + FLIGHT.lead, near, this._head);
    this.dragonAt(this.dragonT + FLIGHT.lead + 0.07, near, this._ahead);
    this._m.lookAt(this._ahead, head, this._up);
    this.dragonHead.quaternion.setFromRotationMatrix(this._m).multiply((this._side ||= new THREE.Quaternion().setFromAxisAngle(this._up, -Math.PI / 2)));
    this.dragonHead.position.copy(head);
    this.dragonHead.children[1].rotation.z = -0.1 - 0.25 * this.boost;
    this.dragonGlow.position.copy(head);
    this.dragonGlow.scale.setScalar(9 + this.mode * 2 + this.boost * 2);
    this.dragonMat.userData.u.uGlow.value = 1.5 + this.boost * 3 + this.mode;
  }

  // ---------- 🎰 the room: your stool, and a floor of other machines ----------
  buildRoom() {
    const s = this.scene;
    const F = FLOOR_Y;
    const lacquer = new THREE.MeshStandardMaterial({ color: 0x3a050a, roughness: 0.14 });
    const gold = new THREE.MeshStandardMaterial({ color: 0xd9a04c, metalness: 1, roughness: 0.27 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x0c0508, roughness: 0.16, metalness: 0 });
    const chrome = new THREE.MeshStandardMaterial({ color: 0xc8c4c0, metalness: 1, roughness: 0.25 });
    const leather = bumpy(new THREE.MeshStandardMaterial({ color: 0x3a070d, roughness: 0.46 }), 'leather', 2);
    const NEON = ['#ff5a2a', '#ff8a3a', '#ffb04a'];
    const neons = NEON.map((c) => new THREE.MeshBasicMaterial({ color: c, toneMapped: false }));
    // everything that just stands there is gathered per material and merged: a whole floor of
    // machines in a handful of draws
    const parts = new Map();
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const v = new THREE.Vector3();
    const one = new THREE.Vector3(1, 1, 1);
    const put = (mat, geo, [x, y, z], [rx = 0, ry = 0] = [], parent = null) => {
      m4.compose(v.set(x, y, z), q.setFromEuler(e.set(rx, ry, 0)), one);
      if (parent) m4.premultiply(parent);
      if (!parts.has(mat)) parts.set(mat, []);
      parts.get(mat).push(geo.applyMatrix4(m4));
    };
    const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
    // a stool: a leather seat on a chrome post, a ring for your feet (top: the seat, off the floor)
    const stool = (x, z, top, r, parent, mine = false) => {
      put(leather, new THREE.CylinderGeometry(r, r * 0.94, 0.3, 28), [x, top - 0.15, z], [], parent);
      put(chrome, new THREE.CylinderGeometry(0.12, 0.12, top - 0.3, 12), [x, (top - 0.3) / 2, z], [], parent);
      put(chrome, new THREE.CylinderGeometry(r * 0.82, r * 0.88, 0.12, 28), [x, 0.06, z], [], parent);
      put(chrome, new THREE.TorusGeometry(r * 0.72, 0.05, 8, 28), [x, top * 0.42, z], [Math.PI / 2], parent);
      // Dragon Rush's: a gold trim round the seat, so you can see which one's yours
      if (mine) put(gold, new THREE.TorusGeometry(r, 0.06, 8, 32), [x, top, z], [Math.PI / 2], parent);
    };

    // 🪑 the stools and the other machines' cabinets are the hall's own (a stool's 8.45 of the hall's
    // units tall; yours is cut down to size, a gold band under the seat so you can see which one's yours)
    const real = pieces([
      ['stool', new THREE.Matrix4().makeScale(0.5, (STOOL.y - F) / 8.45, 0.5).setPosition(0, F, STOOL.z)],
      ...BANK.flatMap(([x, z, yaw], i) => {
        const P = new THREE.Matrix4().makeRotationY(yaw).setPosition(x, F, z);
        const at = (dz, k) => P.clone().multiply(new THREE.Matrix4().makeScale(k, k, k).setPosition(0, 0, dz));
        const cab = at(-0.6, HALL_K);
        return [['slot', cab], ['slotGlassA', cab, glassOf(themeOf(i))], ['stool', at(BANK_STOOL, 0.7 * HALL_K)]];
      }),
    ]);
    if (real) {
      s.add(...real);
      put(gold, new THREE.TorusGeometry(0.82, 0.05, 8, 32), [0, F + (STOOL.y - F) * 0.89, STOOL.z], [Math.PI / 2]);
    } else stool(0, STOOL.z, STOOL.y - F, 0.85, new THREE.Matrix4().makeTranslation(0, F, 0), true);

    // ---- the other machines: a cabinet, a screen of spinning reels, a sign on top, a stool.
    // All twelve screens are one mesh on one picture (each scrolls its own corner of it), and
    // all twelve signs another: two draws for the lot
    const reels = reelAtlas();
    const signs = signAtlas(BANK.map((_, i) => (real ? THEMES[themeOf(i)] : BANK_NAMES[i % BANK_NAMES.length])));
    const screenGeos = [];
    const signGeos = [];
    this.bank = [];
    BANK.forEach(([x, z, yaw], i) => {
      const P = new THREE.Matrix4().makeRotationY(yaw).setPosition(x, F, z);
      const signY = real ? 6.23 : 7.6;
      if (real) {
        // (the cabinet's real, sign box and all: our own signs hang on the front of it, framed, because
        // ours flash when somebody wins)
        put(lacquer, box(3.1, 1.75, 0.06), [0, signY, 0.05], [], P);
        for (const e of [-1, 1]) put(gold, box(3.16, 0.08, 0.1), [0, signY + e * 0.88, 0.06], [], P);
      } else {
        put(dark, box(3.0, 3.3, 2.2), [0, 1.65, -0.6], [], P);
        put(dark, box(3.0, 3.6, 1.6), [0, 5.1, -0.9], [], P);
        put(dark, box(3.0, 0.22, 1.0), [0, 3.35, 0.65], [0.35], P);
        put(gold, box(2.8, 2.9, 0.06), [0, 5.0, -0.08], [], P);
        put(lacquer, box(3.2, 1.3, 1.7), [0, 7.55, -0.9], [], P);
        put(gold, box(3.25, 0.1, 1.75), [0, 6.9, -0.9], [], P);
        for (const sx of [-1.5, 1.5]) {
          put(neons[i % 3], box(0.09, 3.2, 0.09), [sx, 1.65, 0.5], [], P);
          put(neons[i % 3], box(0.09, 3.6, 0.09), [sx, 5.1, -0.1], [], P);
        }
        stool(0, BANK_STOOL, 2.1, 0.8, P);
      }
      // its screen: theme i % 3, its own spot on the strip (in the real one's leaning reel window)
      const theme = i % REEL_THEMES.length;
      const [wx, wy, wz] = WINDOW.at;
      const sg = real
        ? new THREE.PlaneGeometry(WINDOW.w * HALL_K, WINDOW.h * HALL_K).rotateX(WINDOW.tilt).translate(wx * HALL_K, wy * HALL_K, wz * HALL_K - 0.6).applyMatrix4(P)
        : new THREE.PlaneGeometry(2.5, 2.6).applyMatrix4(m4.makeTranslation(0, 5.0, -0.04).premultiply(P));
      screenGeos.push(sg);
      // its sign: cell i of the sign picture, and a colour per corner to flash it with
      const sn = new THREE.PlaneGeometry(3.0, 1.1).applyMatrix4(m4.makeTranslation(0, signY, real ? 0.09 : -0.03).premultiply(P));
      const su = sn.attributes.uv;
      const sc = i % SIGN.cols;
      const sr = Math.floor(i / SIGN.cols);
      for (let k = 0; k < su.count; k++) su.setXY(k, (sc + su.getX(k)) / SIGN.cols, (SIGN.rows - 1 - sr + su.getY(k)) / SIGN.rows);
      sn.setAttribute('color', new THREE.BufferAttribute(new Float32Array(su.count * 3).fill(1), 3));
      signGeos.push(sn);
      this.bank.push({ theme, offset: ((Math.random() * 8) | 0) / 8, next: performance.now() + 500 + Math.random() * 6000, until: 0, win: 0, lit: 1 });
    });
    this.bankScreens = new THREE.Mesh(mergeGeometries(screenGeos), new THREE.MeshBasicMaterial({ map: reels, toneMapped: false }));
    this.bankSigns = new THREE.Mesh(mergeGeometries(signGeos), new THREE.MeshBasicMaterial({ map: signs, vertexColors: true, toneMapped: false }));
    for (const g of [...screenGeos, ...signGeos]) g.dispose();
    s.add(this.bankScreens, this.bankSigns);
    this.rows = real ? 1.8 : 3; // (the real one's window is wider than it's tall: fewer rows, not squashed ones)
    this.bank.forEach((m, i) => this.reelAt(i));

    for (const [mat, geos] of parts) {
      s.add(new THREE.Mesh(mergeGeometries(geos), mat));
      for (const g of geos) g.dispose();
    }

    // the courtyard's flagstones (the hall's own stone, the same as its walls), with a soft shadow under
    // every cabinet and stool so nothing floats: painted into the stone itself, a shade per vertex (no extra draw, and no real shadow
    // maps: those cost every light every frame)
    const CW = 40;
    const CD = 42;
    const NX = 134;
    const NZ = 140;
    const floorGeo = new THREE.PlaneGeometry(CW, CD, NX, NZ);
    const shade = new Float32Array((NX + 1) * (NZ + 1)).fill(1);
    // (the floor lies flat at z = 11: vertex ix, iz is at x = -20 + ix·dx, z = -10 + iz·dz)
    const dx = CW / NX;
    const dz = CD / NZ;
    const soft = (t) => {
      const k = Math.min(1, Math.max(0, (Math.abs(t) - 0.1) / 0.33));
      return 1 - k * k * (3 - 2 * k);
    };
    const blob = (w, d, x, z, yaw = 0, back = 0) => {
      const c = Math.cos(yaw);
      const sn = Math.sin(yaw);
      // (its middle: `back` behind where it stands, turned with it)
      const cx = x - sn * back;
      const cz = z - c * back;
      const r = Math.hypot(w, d) / 2;
      const x0 = Math.max(0, Math.floor((cx - r + CW / 2) / dx));
      const x1 = Math.min(NX, Math.ceil((cx + r + CW / 2) / dx));
      const z0 = Math.max(0, Math.floor((cz - r + 10) / dz));
      const z1 = Math.min(NZ, Math.ceil((cz + r + 10) / dz));
      for (let iz = z0; iz <= z1; iz++)
        for (let ix = x0; ix <= x1; ix++) {
          const qx = -CW / 2 + ix * dx - cx;
          const qz = -10 + iz * dz - cz;
          const a = 0.8 * soft((qx * c - qz * sn) / w) * soft((qx * sn + qz * c) / d);
          if (a > 0) shade[iz * (NX + 1) + ix] *= 1 - a;
        }
    };
    blob(8.6, 3.9, 0, 0.2);
    blob(2.2, 2, 3.4, 0.9);
    blob(2.6, 2.6, STOOL.x, STOOL.z);
    for (const [x, z, yaw] of BANK) {
      blob(4.4, 3.8, x, z, yaw, 0.3);
      blob(2.4, 2.4, x + Math.sin(yaw) * BANK_STOOL, z + Math.cos(yaw) * BANK_STOOL);
    }
    const col = new Float32Array(shade.length * 3);
    // (and warm pools of light: under the lanterns in front of your machine, a smaller one at every other)
    const pools = [[0, 4.2, 7.5, 1], ...BANK.map(([x, z, yaw]) => [x + Math.sin(yaw) * 1.8, z + Math.cos(yaw) * 1.8, 3.6, 0.7])];
    for (let i = 0; i < shade.length; i++) {
      const x = -CW / 2 + (i % (NX + 1)) * dx;
      const z = -10 + Math.floor(i / (NX + 1)) * dz;
      let p = 0;
      for (const [px, pz, r, k] of pools) p = Math.max(p, k * Math.exp(-2.2 * (((x - px) / r) ** 2 + ((z - pz) / r) ** 2)));
      col[i * 3] = shade[i] * (0.4 + 0.85 * p);
      col[i * 3 + 1] = shade[i] * (0.34 + 0.6 * p);
      col[i * 3 + 2] = shade[i] * (0.4 + 0.38 * p);
    }
    floorGeo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    // (its pictures go up with the rest of the room's, while the browser's idle: preload)
    const flags = wear('stone', HALL_K);
    Object.assign(flags, { vertexColors: true, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
    s.add(new THREE.Mesh(tiled('stone', floorGeo.rotateX(-Math.PI / 2).translate(0, F + 0.01, 11)), flags));
  }
  // The floor round the machine: your stool, the other machines, the stools, the flagstones. The
  // machine's made as the page starts, before anyone knows if the hall's furniture is coming; this
  // waits till the room's first opened, which waits for that (main.js: the wing's wait())
  dress() {
    if (this.bank) return;
    this.buildRoom();
    this.preload(); // (its pictures, too)
  }
  // machine i's screen shows 3 rows of its strip (or the middle of them), from where its reels are
  reelAt(i) {
    const m = this.bank[i];
    const uv = this.bankScreens.geometry.attributes.uv;
    const n = REEL_THEMES.length;
    // (a plane's corners: top left, top right, bottom left, bottom right)
    for (let k = 0; k < 4; k++) uv.setXY(i * 4 + k, (m.theme + (k & 1)) / n, (1.5 + (k < 2 ? 0.5 : -0.5) * this.rows) / 8 + m.offset);
    uv.needsUpdate = true;
  }
  // the other machines: now and then somebody's reels spin, and sometimes they even win
  updateBank(dt, now) {
    const col = this.bankSigns.geometry.attributes.color;
    this.bank.forEach((m, i) => {
      if (m.until) {
        m.offset = (m.offset + dt * 4.5) % 1;
        if (now > m.until) {
          m.offset = (Math.round(m.offset * 8) / 8) % 1; // stopped on a symbol
          m.until = 0;
          m.next = now + 2500 + Math.random() * 7000;
          if (Math.random() < 0.25) m.win = now + 1800;
        }
        this.reelAt(i);
      } else if (now > m.next) m.until = now + 900 + Math.random() * 1400;
      const lit = m.win > now ? 1 + 0.6 * Math.abs(Math.sin(now * 0.018)) : 1;
      if (lit !== m.lit) {
        m.lit = lit;
        for (let k = 0; k < 4; k++) col.setXYZ(i * 4 + k, lit, lit, lit);
        col.needsUpdate = true;
      }
    });
  }

  // ---------- the lever (right of the deck), the buttons and the glasses ----------
  buildLever() {
    this.leverAngle = 0;
    this.leverVel = 0;
    this.leverTarget = 0;
    this.leverHeld = false;
    this.leverT = 9; // s since you took hold of it
    this.leverOn = false; // your hand's on it
    this.leverTurbo = 0;
    this.ray = new THREE.Raycaster();
    this.leverBall = new THREE.Object3D();
    this.leverBall.position.y = LEVER.arm;
    this.cab.lever.add(this.leverBall);
  }
  // a ray from your eye through where you clicked (false: it's across the room from you, or you're
  // walking about: sit down to touch it)
  aim(e) {
    if (this.wing && !(this.wing.inside && this.wing.seat > 0.5)) return false;
    const r = this.renderer.domElement.getBoundingClientRect();
    const v = (this._ndc ||= new THREE.Vector2()).set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    this.ray.setFromCamera(v, this.camera);
    return true;
  }
  hitsLever(e) {
    if (!this.aim(e)) return false;
    // (a fat hit zone round the ball and down the arm, so it's easy to grab on phones)
    const p = (this._lp ||= new THREE.Vector3());
    const root = this.cab.lever.getWorldPosition((this._lr ||= new THREE.Vector3()));
    this.leverBall.getWorldPosition(p);
    if (this.ray.ray.distanceToPoint(p) < 0.36) return true;
    return this.ray.ray.distanceSqToSegment(root, p) < 0.13 ** 2;
  }
  /** What you'd touch there: a button's id on the deck, 'buy' on the left-hand glass, 'info' on the right-hand one. */
  touchAt(e) {
    if (!this.aim(e)) return null;
    const k = this.cab.keyAt(this.ray.ray);
    if (k) return k.id;
    const { left, right } = this.cab.panes;
    const hit = this.ray.intersectObjects([left.mesh, right.mesh], false)[0];
    if (!hit) return null;
    return hit.object === right.mesh ? 'info' : hit.uv.y > PANE_TOP ? 'buy' : null;
  }
  /** Your hand's round it, as you see it (hands3d.js): it's a long arm of a machine and you've a short one,
   *  so you lean in, and it's the bit of air right in front of the ball you've really got hold of.
   *  (Seen from the stool: the casino's own camera is still where you walked up till it's sat down, after this.) */
  reachLever() {
    const mine = this.wing && hands();
    if (!mine || !this.wing.gamePos) return;
    const eye = toWorld(this.wing, this.wing.gamePos, _lv);
    const ball = toWorld(this.wing, this.leverBall.getWorldPosition(new THREE.Vector3()));
    const to = ball.sub(eye);
    const far = to.length();
    to.divideScalar(far);
    const at = eye.clone().addScaledVector(to, Math.min(far, mine.k * 1.12));
    at.y -= mine.k * 0.05;
    mine.rest('right', { at, point: [to.x, to.y + 0.45, to.z], palm: [0, -1, -0.2], elbow: [0.8, -1, 0], fingers: [0.85, 0.88, 0.9, 0.92, 0.4] }, { world: true, rate: 26, lean: 0.55, who: 'lever' });
  }
  // true while the held lever makes everything go turbo
  setLeverTurbo(on) {
    this.leverTurbo = on ? 1 : 0;
  }
  updateLever(dt) {
    // In the casino your hand gets hold of it first. And a quick click's a whole pull too: down it goes,
    // your hand on it, and you let go once it's been there. Up off the stool? Then you've let go
    this.leverT += dt;
    const grab = this.wing ? 0.16 : 0;
    this.leverOn = (this.leverHeld || this.leverT < grab + 0.32) && (!this.wing || this.wing.seat > 0.5);
    this.leverTarget = this.leverOn && this.leverT > grab ? 1 : 0;
    // springy: snaps down fast, wobbles back up on release (in small steps: a stiff spring, and frames can be long)
    const drag = this.leverTarget ? (this.wing ? 1e-16 : 2e-7) : 0.02; // (no bouncing at the bottom with your hand on it)
    for (let left = dt; left > 1e-5; left -= 0.008) {
      const h = Math.min(0.008, left);
      this.leverVel += (this.leverTarget - this.leverAngle) * (this.leverTarget ? 900 : 260) * h;
      this.leverVel *= Math.pow(drag, h);
      this.leverAngle += this.leverVel * h;
    }
    if (this.leverTurbo && Math.random() < dt * 30) {
      // (the sparks live in the machine's own units)
      const at = this.rig.worldToLocal(this.leverBall.getWorldPosition(new THREE.Vector3()));
      this.burst(at, Math.random() < 0.5 ? '#ffd23f' : '#ff3d6a', 2, 0.5);
    }
  }

  // ---------- multiplier spots (drawn by dragonboard.js: gold melting in the cell) ----------
  // what flies off one lighting up: gold, ruby, amethyst, sapphire, and gold out of the furnace
  spotColor(v) {
    return v > 256 ? '#ffb52e' : v >= 128 ? '#5aa0ff' : v >= 32 ? '#b86aff' : v >= 8 ? '#ff5a4a' : '#ffb045';
  }
  setSpot(c, r, v) {
    const s = this.silk.spots[c * ROWS + r];
    const prev = s.v;
    s.v = v;
    s.fade++; // (a fade-out still running from the last reset doesn't get to blank this one)
    s.alpha = 1;
    this.silk.dirty = true;
    if (!v) return;
    if (v >= 2) s.tile = this.silk.tile(v);
    if (v !== prev) {
      const id = s.fade;
      this.tween(480, (u) => {
        if (s.fade === id) s.pop = Math.sin(Math.sqrt(u) * Math.PI) * (1 - u * 0.3);
        if (u >= 1) s.pop = 0;
      });
      if (v >= 2) {
        const at = this.cellPos(c, r).setZ(-0.5);
        const col = this.spotColor(v);
        this.flash(at, col, 1.2 + Math.log2(v) * 0.18);
        this.burst(at, col, 6 + Math.log2(v) * 2, 0.7);
      }
    }
  }
  resetSpots() {
    for (const s of this.silk.spots) {
      if (!s.v) continue;
      const id = ++s.fade;
      this.tween(300, (u) => {
        if (s.fade !== id) return;
        s.alpha = 1 - u;
        if (u >= 1) {
          s.v = 0;
          s.alpha = 1;
        }
      });
    }
    this.silk.dirty = true;
  }
  spotValue(c, r) {
    return this.silk.spots[c * ROWS + r].v;
  }

  // ---------- particles ----------
  buildSparks() {
    const N = (this.sparkN = 900);
    const mesh = (this.sparks = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.055), new THREE.MeshBasicMaterial({ toneMapped: false }), N));
    mesh.frustumCulled = false;
    this.sparkData = Array.from({ length: N }, () => ({ life: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), s: 1 }));
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < N; i++) {
      mesh.setMatrixAt(i, zero);
      mesh.setColorAt(i, new THREE.Color(1, 1, 1));
    }
    this.rig.add(mesh);
    this.sparkNext = 0;
    // flashes and flying orbs: soft glows, all one instanced mesh (additive, so fading one out is
    // dimming its colour)
    const glint = () => ({ p: new THREE.Vector3(), s: 0, a: 0, col: new THREE.Color(), id: 0 });
    this.flashes = Array.from({ length: 16 }, glint);
    this.orbs = Array.from({ length: 24 }, glint);
    this.glintList = [...this.flashes, ...this.orbs];
    this.glints = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({ map: glowTexture('rgba(255,255,255,1)'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }),
      this.glintList.length,
    );
    this.glints.frustumCulled = false;
    this.glints.renderOrder = 5; // (over the symbols' labels)
    this.glintList.forEach((_, i) => {
      this.glints.setMatrixAt(i, zero);
      this.glints.setColorAt(i, new THREE.Color(0, 0, 0));
    });
    this.rig.add(this.glints);
    this.flashNext = 0;
    this.orbNext = 0;
  }
  syncGlints() {
    const live = this.glintList.some((f) => f.a > 0);
    if (!live && !this._glintsWere) return;
    this._glintsWere = live;
    const m = (this._gm ||= new THREE.Matrix4());
    const q = (this._gq ||= new THREE.Quaternion());
    const s = (this._gs ||= new THREE.Vector3());
    const c = (this._gc ||= new THREE.Color());
    this.glintList.forEach((f, i) => {
      const k = f.a > 0 ? f.s : 0;
      this.glints.setMatrixAt(i, m.compose(f.p, q, s.set(k, k, k)));
      this.glints.setColorAt(i, c.copy(f.col).multiplyScalar(Math.max(0, f.a)));
    });
    this.glints.instanceMatrix.needsUpdate = true;
    this.glints.instanceColor.needsUpdate = true;
  }
  burst(pos, color, n = 14, power = 1) {
    const col = (this._burstColor ||= new THREE.Color()).set(color);
    const white = (this._white ||= new THREE.Color(1, 1, 1));
    for (let i = 0; i < n; i++) {
      const k = this.sparkNext++ % this.sparkN;
      const d = this.sparkData[k];
      d.life = 1;
      d.p.copy(pos);
      const a = Math.random() * Math.PI * 2;
      const sp = (2 + Math.random() * 5) * power;
      d.v.set(Math.cos(a) * sp, Math.sin(a) * sp + 2, 1 + Math.random() * 3);
      d.s = 0.6 + Math.random() * 1.2;
      this.sparks.setColorAt(k, Math.random() < 0.25 ? white : col);
    }
    this.sparks.instanceColor.needsUpdate = true;
  }
  // gold dust knocked up where a column lands
  puff(c, r) {
    const col = (this._dust ||= new THREE.Color(0xc98a3a));
    for (let i = 0; i < 7; i++) {
      const k = this.sparkNext++ % this.sparkN;
      const d = this.sparkData[k];
      d.life = 0.7;
      d.p.set(xOf(c) + (Math.random() - 0.5) * 0.7, yOf(r) - 0.42, 0.1);
      d.v.set((Math.random() - 0.5) * 2.4, 0.8 + Math.random() * 1.2, Math.random());
      d.s = 0.25 + Math.random() * 0.3;
      this.sparks.setColorAt(k, col);
    }
    this.sparks.instanceColor.needsUpdate = true;
  }
  // 🎆 bursts all around the cabinet
  fireworks(n = 10) {
    const colors = ['#ffd23f', '#ff3d6a', '#3dff8a', '#5ab4ff', '#ffffff', '#ff8a1a', '#c77dff'];
    for (let i = 0; i < n; i++) {
      this.tween(1, () => {}, i * 140 + Math.random() * 120).then(() => {
        const p = new THREE.Vector3((Math.random() - 0.5) * 13, -1 + Math.random() * 7, 0.8);
        const col = colors[(Math.random() * colors.length) | 0];
        this.burst(p, col, 34, 1.7);
        this.flash(p, col, 3.2);
      });
    }
  }
  flash(pos, color = '#ffffff', size = 1.6) {
    const f = this.flashes[this.flashNext++ % this.flashes.length];
    const id = ++f.id;
    f.col.set(color);
    f.p.set(pos.x, pos.y, 0.6);
    this.tween(420, (u) => {
      if (f.id !== id) return;
      f.s = size * (0.4 + u * 1.4);
      f.a = u >= 1 ? 0 : 1 - u;
    });
  }

  // ---------- 📺 the cabinet's own screens ----------
  // Everything the machine has to tell you (FREE SPINS!, BOOM! TUMBLE ×3, +$40, a fortune) is
  // painted on glass in front of its reels, in the room, the way a real cabinet does it: nothing
  // pops up over your eyes. The pictures are only repainted when they change.
  buildScreens() {
    const sign = (w, h, ww, wh, z, order, soft = false) => {
      const [c, g] = canvas(w, h, soft);
      const t = tex(c);
      t.generateMipmaps = false; // (repainted often: no mipmaps to rebuild every time)
      t.minFilter = THREE.LinearFilter;
      const mat = new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, toneMapped: false, opacity: 0 });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(ww, wh), mat);
      mesh.position.z = z;
      mesh.renderOrder = order;
      mesh.visible = false;
      this.rig.add(mesh);
      return { g, t, mat, mesh, w, h, ww, wh, id: 0, jewels: [] };
    };
    // the bonus screen fills the reel window; light rays turn behind it
    const [rc, rg] = canvas(512, 512);
    for (let i = 0; i < 18; i++) {
      rg.fillStyle = i % 2 ? 'rgba(255,180,80,0.4)' : 'rgba(255,90,40,0.24)';
      rg.beginPath();
      rg.moveTo(256, 256);
      rg.arc(256, 256, 256, (i / 18) * Math.PI * 2, ((i + 0.6) / 18) * Math.PI * 2);
      rg.fill();
    }
    rg.globalCompositeOperation = 'destination-in';
    const fade = rg.createRadialGradient(256, 256, 30, 256, 256, 256);
    fade.addColorStop(0, 'rgba(0,0,0,1)');
    fade.addColorStop(1, 'rgba(0,0,0,0)');
    rg.fillStyle = fade;
    rg.fillRect(0, 0, 512, 512);
    this.rays = new THREE.Mesh(new THREE.PlaneGeometry(12, 12), new THREE.MeshBasicMaterial({ map: tex(rc), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, opacity: 0 }));
    this.rays.position.z = 1.55;
    this.rays.renderOrder = 11;
    this.rays.visible = false;
    this.rig.add(this.rays);
    this.epic = sign(1024, 1024, 7.6, 7.6, 1.7, 12, true);
    this.epicNum = sign(1024, 160, 6.4, 1.0, 1.75, 13);
    this.epicNum.mesh.position.y = (0.5 - 690 / 1024) * 7.6; // (where the big number goes on the screen)
    this.bannerSign = sign(1024, 320, 9.6, 3.0, 1.9, 15);
    this.bannerSign.mesh.position.y = 0.4;
    this.pops = Array.from({ length: 10 }, () => sign(512, 160, 3.2, 1.0, 1.2, 14));
    this.popNext = 0;
    this.epicOn = false;
    // the buy menu and the paytable come up on the same glass, as big as the reels
    this.menu = sign(1024, 1024, 7.6, 7.6, 1.72, 12, true);
    this.menuOn = false;
  }
  /** Is there something on the glass just now that nothing may stand in front of: the bonus screen, a slam or a
   *  win floating up? (Till it's faded right out: the reels may have been still for a while.) */
  get onGlass() {
    return this.epic.mesh.visible || this.bannerSign.mesh.visible || this.pops.some((p) => p.mesh.visible);
  }
  /** 🎆 The bonus screen: { kicker, medal, title, num, sub: [lines], button, theme }. */
  showEpic(o) {
    this.clearBanner();
    const E = this.epic;
    const id = ++E.id;
    // (painted ahead, while you were choosing: just copied over)
    const ready = this.epicReady?.get(epicKey(o));
    if (ready) {
      E.g.clearRect(0, 0, E.w, E.h);
      E.g.drawImage(ready, 0, 0);
    } else for (const paint of epicSteps(E.g, E.w, E.h, o)) paint();
    E.t.needsUpdate = true;
    this.cab.hangOn(E, [{ id: o.medal || 'dragon', ...MEDAL }], E.w, E.h, E.ww, E.wh, 0.2);
    this.cab.rouse(o.theme === 'summary' ? 4000 : 2600);
    this.setEpicNum(o.num || '');
    this.epicOn = true;
    this.rays.visible = true;
    for (const s of [E, this.epicNum]) s.mesh.visible = true;
    this.tween(460, (u) => {
      if (E.id !== id) return;
      const k = u < 1 ? 0.55 + 0.45 * easeBack(u) : 1;
      E.mesh.scale.setScalar(k);
      this.epicNum.mesh.scale.setScalar(k);
      E.mat.opacity = this.epicNum.mat.opacity = Math.min(1, u * 2.5);
      this.rays.material.opacity = Math.min(1, u * 2);
    });
  }
  /** Paint bonus screens that may well be next (the buy menu's up: one per thing on it), one per
   *  idle moment, so the click that buys one has nothing big left to paint. */
  prepareEpics(list) {
    const C = (this.epicReady ||= new Map());
    const todo = list.filter((o) => !C.has(epicKey(o)));
    let job = null;
    const step = () => {
      if (!job) {
        const o = todo.shift();
        if (!o) return;
        const [c, g] = canvas(this.epic.w, this.epic.h, true);
        job = { o, c, g, steps: epicSteps(g, c.width, c.height, o) };
      }
      // a piece of the picture per idle moment, really painted there and then
      job.steps.shift()();
      flush(job.g);
      if (!job.steps.length) {
        // (a couple kept: one canvas each)
        if (C.size >= 2) C.delete(C.keys().next().value);
        C.set(epicKey(job.o), job.c);
        job = null;
      }
      if (job || todo.length) idle(step);
    };
    if (todo.length) idle(step);
  }
  /** Just the big number on the bonus screen (the count-up). */
  setEpicNum(text) {
    const N = this.epicNum;
    if (N.text === text) return;
    N.text = text;
    const g = N.g;
    g.clearRect(0, 0, N.w, N.h);
    if (text) paintEpicNum(g, N.w, N.h, text);
    N.t.needsUpdate = true;
  }
  hideEpic() {
    const E = this.epic;
    const id = ++E.id;
    this.epicOn = false;
    const k0 = E.mesh.scale.x;
    this.tween(380, (u) => {
      if (E.id !== id) return;
      E.mat.opacity = this.epicNum.mat.opacity = this.rays.material.opacity = 1 - u;
      const k = k0 * (1 + 0.12 * u);
      E.mesh.scale.setScalar(k);
      this.epicNum.mesh.scale.setScalar(k);
      this.shrink(E, u);
      if (u >= 1) for (const m of [E.mesh, this.epicNum.mesh, this.rays]) m.visible = false;
    });
  }
  // (a jewel can't fade out with the picture it's hung on: it shrinks away)
  shrink(S, u) {
    for (const j of S.jewels) j.scale.setScalar(Math.max(1e-3, (j.userData.k ??= j.scale.x) * (1 - u)));
  }
  /** 💥 A slam across the reels: { small, big, em, lines, theme }, for ms. (Not over the bonus
   *  screen or a menu: they have the glass.) */
  banner(o, ms = 1600) {
    if (this.epicOn || this.menuOn) return;
    const B = this.bannerSign;
    const id = ++B.id;
    paintBanner(B.g, B.w, B.h, o);
    B.t.needsUpdate = true;
    B.mesh.visible = true;
    this.kick(0.35);
    const inT = Math.min(0.3, 260 / ms);
    const outT = Math.max(0.6, 1 - 320 / ms);
    this.tween(ms, (u) => {
      if (B.id !== id) return;
      const a = u < inT ? u / inT : u > outT ? 1 - (u - outT) / (1 - outT) : 1;
      B.mat.opacity = Math.max(0, a);
      B.mesh.scale.setScalar(u < inT ? 2 - easeBack(u / inT) : 1 + 0.03 * Math.sin(u * 30) * (1 - u));
      if (u >= 1) B.mesh.visible = false;
    });
  }
  // something bigger wants the glass: a slam that's still up makes way, quickly
  clearBanner() {
    const B = this.bannerSign;
    if (!B.mesh.visible) return;
    const id = ++B.id;
    const a0 = B.mat.opacity;
    this.tween(160, (u) => {
      if (B.id !== id) return;
      B.mat.opacity = a0 * (1 - u);
      if (u >= 1) B.mesh.visible = false;
    });
  }
  /** A little caption floating up off some cells: { text, sub, theme } (theme 'fortune': a slip of paper). */
  pop(cells, o) {
    const P = this.pops[this.popNext++ % this.pops.length];
    const id = ++P.id;
    paintPop(P.g, P.w, P.h, o);
    P.t.needsUpdate = true;
    const at = new THREE.Vector3();
    for (const [c, r] of cells) at.x += xOf(c) / cells.length;
    for (const [c, r] of cells) at.y += yOf(r) / cells.length;
    at.x = THREE.MathUtils.clamp(at.x, -W / 2 + 1.4, W / 2 - 1.4);
    const ms = o.theme === 'fortune' ? 3400 : 1700;
    P.mesh.visible = true;
    P.mesh.position.set(at.x, at.y, 1.2 + (this.popNext % 4) * 0.02);
    this.tween(ms, (u) => {
      if (P.id !== id) return;
      const e = 1 - (1 - u) * (1 - u);
      P.mesh.position.y = at.y + e * 0.9;
      P.mesh.scale.setScalar(u < 0.1 ? 0.5 + 5 * u : 1);
      P.mat.opacity = u > 0.65 ? 1 - (u - 0.65) / 0.35 : Math.min(1, u * 8);
      if (u >= 1) P.mesh.visible = false;
    });
  }
  // where a tap lands on one of the glass's pictures (with the crosshair: the middle of your view),
  // only once you're sat at the machine
  rayTo(e, mesh) {
    return this.aim(e) && this.ray.intersectObject(mesh, false)[0];
  }
  hitsScreen(e) {
    return !!this.rayTo(e, this.epic.mesh);
  }
  /** The bit of the menu on the glass a tap landed on: { id, off } (null: none of it). */
  menuAt(e) {
    const M = this.menu;
    const hit = this.rayTo(e, M.mesh);
    if (!hit?.uv) return null;
    const x = hit.uv.x * M.w;
    const y = (1 - hit.uv.y) * M.h;
    return (this.menuHits || []).find((b) => x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1) || null;
  }
  /** 📋 The buy menu ({ kind: 'buy', bet, opts }) or a page of the paytable ({ kind: 'pay', n, of, page }),
   *  big on the reel glass, right in front of your eyes. Called again while it's up: just repainted. */
  showMenu(o) {
    this.clearBanner();
    const M = this.menu;
    const { hits, jewels } = (o.kind === 'buy' ? paintBuy : paintPay)(M.g, M.w, M.h, o);
    this.menuHits = hits;
    this.cab.hangOn(M, jewels, M.w, M.h, M.ww, M.wh, 0.1);
    M.t.needsUpdate = true;
    const id = ++M.id;
    const k0 = this.menuOn ? 0.96 : 0.8;
    this.menuOn = true;
    M.mesh.visible = true;
    this.tween(260, (u) => {
      if (M.id !== id) return;
      M.mesh.scale.setScalar(k0 + (1 - k0) * easeBack(u));
      M.mat.opacity = Math.max(M.mat.opacity, Math.min(1, u * 2.5));
    });
  }
  hideMenu() {
    if (!this.menuOn) return;
    this.menuOn = false;
    const M = this.menu;
    const id = ++M.id;
    this.tween(200, (u) => {
      if (M.id !== id) return;
      M.mat.opacity = 1 - u;
      M.mesh.scale.setScalar(1 + 0.06 * u);
      this.shrink(M, u);
      if (u >= 1) M.mesh.visible = false;
    });
  }
  // The first time a font is drawn the browser goes looking for it, and the first big picture sent up
  // is the slowest: all of that now, a step per idle moment, not on your first win.
  prepaint() {
    const up = (s) => {
      s.t.needsUpdate = true;
      this.renderer.initTexture(s.t);
    };
    const E = this.epic;
    const free = { kicker: 'BONUS BOUGHT', title: 'FREE SPINS', sub: ['MULTIPLIER SPOTS STICK ALL BONUS', `up to ×${MULT_MAX}`], button: 'START!', medal: 'dragon' };
    const P = this.pops;
    const pops = [{ text: '$15' }, { text: '$40', sub: '×2', theme: 'mult' }, { text: '“You will spin again.”', theme: 'fortune' }, { text: 'CRACK!', theme: 'good' }];
    const M = this.menu;
    const steps = [
      // the FREE SPINS screen: painted a piece at a time, then sent up on its own
      ...epicSteps(E.g, E.w, E.h, free).map((paint) => () => {
        paint();
        flush(E.g);
      }),
      () => up(E),
      () => {
        this.setEpicNum('$1,234,567');
        this.epicNum.text = null; // (so the real one paints)
        up(this.epicNum);
      },
      () => {
        const B = this.bannerSign;
        paintBanner(B.g, B.w, B.h, { theme: 'receipt', small: 'DRAGON TAX RECEIPT', lines: ['WIN ........ $100'], em: 'Thank you.' });
        paintBanner(B.g, B.w, B.h, { small: 'MEGA WIN', big: '+$1,000', em: '50.0× YOUR BET', theme: 'win' });
        up(B);
      },
      ...pops.map((o, i) => () => {
        paintPop(P[i].g, P[i].w, P[i].h, o);
        up(P[i]);
      }),
      () => {
        const opts = [
          { id: 'a', name: 'FREE SPINS', blurb: 'Ten of them.', price: '$2,000' },
          { id: 'b', name: 'SUPER FREE SPINS', blurb: 'Chaos.', price: '$11,600', super: true, off: true },
        ];
        paintBuy(M.g, M.w, M.h, { bet: '$20', opts });
        flush(M.g);
      },
      () => up(M),
    ];
    const next = () => {
      const step = steps.shift();
      if (!step) return;
      try {
        step();
      } catch {}
      idle(next);
    };
    idle(next);
  }

  // ---------- tweens ----------
  tween(dur, fn, delay = 0) {
    return new Promise((res) => this.anims.push({ start: performance.now() + delay, dur: Math.max(1, dur), fn, res }));
  }
  wait(ms) {
    return this.tween(ms / this.speed, () => {});
  }

  // ---------- symbols on the grid ----------
  make(id) {
    const o = this.kinds[id].clone();
    const part = (n) => o.getObjectByName(n);
    o.userData = { id, ph: Math.random() * 6.28, base: 1, paw: part('paw'), swing: part('swing'), tail: part('tail') };
    this.board.add(o);
    return o;
  }
  /** Light some of them up from inside: they've won, and the rest step back into the dark. */
  heat(objs, on = true) {
    for (const o of objs) o.traverse((m) => (m.material === this.jewelMat || m.material === this.hotMat) && (m.material = on ? this.hotMat : this.jewelMat));
    this.hotLeft = Math.max(0, (this.hotLeft || 0) + (on ? 1 : -1));
  }
  remove(o) {
    this.board.remove(o);
  }
  setGrid(grid) {
    for (const col of this.cells) for (const o of col) o && this.remove(o);
    this.cells = grid.map((col, c) =>
      col.map((id, r) => {
        const o = this.make(id);
        o.position.set(xOf(c), yOf(r), 0);
        return o;
      }),
    );
  }
  // gravity fall with a squashy little bounce at the end
  fall(o, y0, y1, u) {
    const b = o.userData.base;
    if (u < 0.72) {
      const k = u / 0.72;
      o.position.y = y0 + (y1 - y0) * k * k;
      o.scale.set(b * 0.94, b * 1.08, b);
    } else {
      const k = (u - 0.72) / 0.28;
      const w = Math.sin(k * Math.PI);
      o.position.y = y1 + w * 0.09;
      const q = Math.sin(k * Math.PI * 2) * (1 - k);
      o.scale.set(b * (1 + 0.12 * q), b * (1 - 0.16 * q), b);
    }
  }
  dropOut() {
    const ps = [];
    this.cells.forEach((col, c) =>
      col.forEach((o) => {
        if (!o) return;
        const y0 = o.position.y;
        ps.push(
          this.tween(300 / this.speed, (u) => {
            o.position.y = y0 - u * u * (ROWS * CELL + 1.5);
            if (u >= 1) this.remove(o);
          }, (c * 40) / this.speed),
        );
      }),
    );
    this.cells = Array.from({ length: COLS }, () => Array(ROWS).fill(null));
    return Promise.all(ps);
  }
  dropIn(grid, onLand, onEach) {
    const ps = [];
    grid.forEach((col, c) =>
      col.forEach((id, r) => {
        const o = this.make(id);
        const y1 = yOf(r);
        const y0 = y1 + ROWS * CELL + 0.4;
        o.position.set(xOf(c), y0, 0);
        this.cells[c][r] = o;
        const p = this.tween(380 / this.speed, (u) => this.fall(o, y0, y1, u), (c * 75 + (ROWS - 1 - r) * 30) / this.speed);
        if (r === ROWS - 1)
          p.then(() => {
            this.puff(c, r);
            onLand?.(c);
          });
        if (onEach) p.then(() => onEach(c, r, id));
        ps.push(p);
      }),
    );
    return Promise.all(ps);
  }
  async explode(cells, color) {
    const objs = cells.map(([c, r]) => this.cells[c][r]).filter(Boolean);
    this.heat(objs);
    await this.tween(420 / this.speed, (u) =>
      objs.forEach((o) => {
        const b = o.userData.base;
        o.scale.setScalar(b * (1 + 0.3 * Math.sin(Math.min(u * 1.8, 1) * Math.PI * 0.5) + 0.05 * Math.sin(u * 50)));
        o.rotation.z = Math.sin(u * 38) * 0.14 * u;
      }),
    );
    this.hotLeft = Math.max(0, this.hotLeft - 1);
    for (const [c, r] of cells) {
      const o = this.cells[c][r];
      if (!o) continue;
      this.burst(o.position, color, 12);
      this.flash(o.position, color, 1.5);
      this.remove(o);
      this.cells[c][r] = null;
    }
  }
  tumble(step, onLand) {
    const ps = [];
    for (let c = 0; c < COLS; c++) {
      const keep = this.cells[c].filter(Boolean);
      const n = ROWS - keep.length;
      if (!n) continue;
      const col = Array(ROWS).fill(null);
      const delay = (c * 35) / this.speed;
      const dur = (240 + n * 55) / this.speed;
      keep.forEach((o, i) => {
        const to = n + i;
        col[to] = o;
        const y0 = o.position.y;
        const y1 = yOf(to);
        if (Math.abs(y0 - y1) > 0.01) ps.push(this.tween(dur, (u) => this.fall(o, y0, y1, u), delay));
      });
      step.fresh
        .filter((f) => f.c === c)
        .forEach((f) => {
          const o = this.make(f.sym);
          const y1 = yOf(f.r);
          const y0 = y1 + n * CELL + 0.3;
          o.position.set(xOf(c), y0, 0);
          col[f.r] = o;
          const p = this.tween(dur, (u) => this.fall(o, y0, y1, u), delay + ((n - 1 - f.r) * 25) / this.speed);
          if (f.r === n - 1)
            p.then(() => {
              this.puff(c, f.r);
              onLand?.(c);
            });
          ps.push(p);
        });
      this.cells[c] = col;
    }
    return Promise.all(ps);
  }
  // pulse a bunch of cells (the scatters) for a moment
  highlight(cells, color = '#ffe08a') {
    const objs = cells.map(([c, r]) => this.cells[c][r]).filter(Boolean);
    objs.forEach((o) => this.flash(o.position, color, 2.2));
    this.heat(objs);
    return this.tween(1200, (u) =>
      objs.forEach((o) => {
        const b = o.userData.base;
        o.scale.setScalar(b * (1 + 0.25 * Math.abs(Math.sin(u * Math.PI * 4))));
        if (u >= 1) o.scale.setScalar(b);
      }),
    ).then(() => this.heat(objs, false));
  }
  // ---------- ✨ marker moves ----------
  cellPos(c, r) {
    return new THREE.Vector3(xOf(c), yOf(r), 0.4);
  }
  /** Replace whatever is at (c, r) with a new symbol, popping it in. */
  swap(c, r, id, color = '#ffffff') {
    const old = this.cells[c][r];
    if (old) this.remove(old);
    const o = this.make(id);
    o.position.set(xOf(c), yOf(r), 0);
    this.cells[c][r] = o;
    this.flash(o.position, color, 1.7);
    this.burst(o.position, color, 10, 0.8);
    const b = o.userData.base;
    return this.tween(340 / this.speed, (u) => o.scale.setScalar(b * (u < 1 ? 0.3 + 0.7 * u + Math.sin(u * Math.PI) * 0.4 : 1)));
  }
  // one object thrown out of a blast, spinning and shrinking
  fling(o, from) {
    const v = o.position.clone().sub(from).setZ(0);
    if (v.lengthSq() < 1e-4) v.set(Math.random() - 0.5, 1, 0);
    v.normalize().multiplyScalar(2.4);
    const p0 = o.position.clone();
    const b = o.userData.base;
    const spin = (Math.random() - 0.5) * 14;
    return this.tween(460 / this.speed, (u) => {
      o.position.set(p0.x + v.x * u, p0.y + v.y * u + 1.6 * u - 3.2 * u * u, p0.z + 2 * u);
      o.rotation.z = u * spin;
      o.scale.setScalar(b * (1 - u * 0.85));
      if (u >= 1) this.remove(o);
    });
  }
  /** 🧨 each firecracker in the chain goes off in turn, throwing out what's around it. */
  async blast(chain, removed, onBang) {
    const left = new Set(removed.map(([c, r]) => c * ROWS + r));
    const ps = [];
    for (const [c, r] of chain) {
      const p = this.cellPos(c, r);
      this.flash(p, '#ffb020', 3.6);
      this.flash(p, '#ffffff', 1.8);
      this.burst(p, '#ff5a1f', 36, 1.8);
      this.burst(p, '#ffd23f', 18, 1.2);
      this.kick(0.45);
      onBang?.();
      for (let dc = -1; dc <= 1; dc++)
        for (let dr = -1; dr <= 1; dr++) {
          const x = c + dc;
          const y = r + dr;
          if (!left.delete(x * ROWS + y)) continue;
          const o = this.cells[x][y];
          this.cells[x][y] = null;
          if (o) ps.push(this.fling(o, p));
        }
      await this.wait(190);
    }
    await Promise.all(ps);
  }
  /** 🪁 the kites fly off the top, and every copy of their symbol follows them up. */
  kiteAway(kites, color = '#ffffff') {
    const ps = [];
    kites.forEach((k, i) => {
      const kite = this.cells[k.c][k.r];
      this.cells[k.c][k.r] = null;
      const delay = (i * 250) / this.speed;
      if (kite) {
        const p0 = kite.position.clone();
        ps.push(
          this.tween(1300 / this.speed, (u) => {
            kite.position.set(p0.x + Math.sin(u * 9) * 0.5 * u, p0.y + u * u * (TOP + 4 - p0.y), 0.6 * u);
            kite.rotation.z = Math.sin(u * 14) * 0.45;
            if (u >= 1) this.remove(kite);
          }, delay),
        );
      }
      k.cells.forEach(([c, r], j) => {
        const o = this.cells[c][r];
        if (!o) return;
        this.cells[c][r] = null;
        const p0 = o.position.clone();
        const tx = xOf(k.c);
        ps.push(
          this.tween(900 / this.speed, (u) => {
            if (u > 0 && !o.userData.lifted) {
              o.userData.lifted = true;
              this.flash(p0, color, 1.3);
            }
            const e = u * u;
            o.position.set(p0.x + (tx - p0.x) * e * 0.7 + Math.sin(u * 10 + j) * 0.15, p0.y + e * (TOP + 3 - p0.y), p0.z + u);
            o.rotation.z = u * 5;
            if (u >= 1) this.remove(o);
          }, delay + (350 + j * 45) / this.speed),
        );
      });
    });
    return Promise.all(ps);
  }
  /** A glowing orb flies from one point to another (moon gathering, cat waving at a spot…). */
  orb(from, to, color = '#ffe08a', delay = 0, dur = 560) {
    const o = this.orbs[this.orbNext++ % this.orbs.length];
    const id = ++o.id;
    o.col.set(color);
    return this.tween(dur / this.speed, (u) => {
      if (o.id !== id) return;
      o.a = u < 1 ? 1 : 0;
      o.p.lerpVectors(from, to, 1 - (1 - u) * (1 - u));
      o.p.y += Math.sin(u * Math.PI) * 0.9;
      o.p.z = 0.9;
      o.s = 0.7 * (0.55 + Math.sin(u * Math.PI) * 0.6);
      if (u >= 1) this.flash(to, color, 1.5);
    }, delay / this.speed);
  }
  /** 🐱 make the cat at (c, r) wave like it means it. */
  wave(c, r) {
    const o = this.cells[c][r];
    if (!o) return;
    o.userData.wave = performance.now() + 800 / this.speed;
    this.flash(o.position, '#ffd23f', 1.4);
  }
  /** 🔔 every gong on the board rings. */
  ringGongs() {
    for (const col of this.cells)
      for (const o of col) {
        if (o?.userData.id !== 'gong') continue;
        o.userData.ring = performance.now() + 1400;
        this.flash(o.position, '#ffd23f', 3);
        this.burst(o.position, '#ffd23f', 24, 1.4);
      }
    this.kick(0.6);
    return this.wait(1000);
  }
  /** 🥚 crack the egg at (c, r) (it's swapped for the cracked one). */
  crack(c, r) {
    this.kick(0.15);
    this.burst(this.cellPos(c, r), '#ffb020', 14, 0.7);
    return this.swap(c, r, 'egg1', '#ffb020');
  }
  /** 🐣 hatch: the egg and its neighbours become wilds, in a little ripple. */
  hatch({ c, r, cells }) {
    const p = this.cellPos(c, r);
    this.flash(p, '#7dffb0', 4);
    this.burst(p, '#3dff8a', 40, 1.6);
    this.burst(p, '#ffffff', 16, 1.2);
    this.kick(0.5);
    return Promise.all(cells.map(([x, y], i) => this.wait(i * 90).then(() => this.swap(x, y, 'wild', '#3dff8a'))));
  }

  cellsOf(id) {
    const out = [];
    this.cells.forEach((col, c) => col.forEach((o, r) => o?.userData.id === id && out.push([c, r])));
    return out;
  }

  // ---------- moods ----------
  kick(amount = 0.25) {
    this.shake = Math.max(this.shake, amount);
  }
  setMode(free) {
    this.modeTarget = free ? 1 : 0;
  }
  /** Down it comes: round to the next low pass behind the machine, and back up into the night. */
  swoop() {
    this.boost = 1;
    if (this.diving()) return;
    const turn = Math.PI * 2;
    // (a loop's low point is at every whole turn; it needs about a radian to get down there)
    this.dive = Math.ceil((this.dragonT + 1) / turn) * turn + 1.6;
  }
  /** 🎉 A win: level 0 (some lights) to 3 (the lot: the dragon, the coins, the whole room), for ms. */
  celebrate(level, ms = 1200) {
    this.cab.celebrate(level, ms);
  }

  // ---------- loop ----------
  start() {
    if (this.running) return;
    this.dress();
    this.running = true;
    this.clock.getDelta();
    this.resize();
    if (this.wing) this.paused = false;
    else this.renderer.setAnimationLoop(() => this.frame());
  }
  stop() {
    this.running = false;
    if (this.wing) this.paused = true;
    else this.renderer.setAnimationLoop(null);
  }
  resize() {
    const box = this.wing ? worldCanvas() : this.container;
    const w = box.clientWidth || 1;
    const h = box.clientHeight || 1;
    this.W = w;
    this.H = h;
    if (!this.wing) {
      this.renderer.setSize(w, h, false);
      this.renderer.domElement.style.width = '100%';
      this.renderer.domElement.style.height = '100%';
    }
    this.camera.aspect = w / h;
    if (this.free) {
      // room3d.js: you walk about, the view isn't framed round a layout (and nothing to measure).
      // Sat down, your eyes take in the whole cabinet, side screens and all: in a narrow window
      // that's a wider look (~84° across), not screens cut in half at the edges
      const across = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(42)) / this.camera.aspect));
      this.camera.fov = THREE.MathUtils.clamp(across, 71, 80);
      this.camera.clearViewOffset();
      this.camera.updateProjectionMatrix();
      return;
    }
    const cr = this.container.getBoundingClientRect();
    const sr = this.slotEl.getBoundingClientRect();
    const rw = sr.width > 40 ? sr.width : w;
    const rh = sr.height > 40 ? sr.height : h;
    const cx = sr.width > 40 ? sr.left - cr.left + sr.width / 2 : w / 2;
    const cy = sr.height > 40 ? sr.top - cr.top + sr.height / 2 : h / 2;
    const tan = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    this.dist = RIG.k * Math.max((FIT.h * h) / (2 * tan * rh), (FIT.w * h) / (2 * tan * rw));
    this.camera.setViewOffset(w, h, w / 2 - cx, h / 2 - cy, w, h);
    this.camera.updateProjectionMatrix();
  }
  // watch the frame rate in half-second windows: slow → render fewer pixels, calm for a while → back up
  adapt(raw) {
    if (this.wing) return; // the casino's resolution isn't ours to change
    const p = this.perf;
    if (raw > 0.25) return; // a hitch or a hidden tab, not a trend
    p.t += raw;
    p.n++;
    if (p.t < 0.5) return;
    const avg = p.t / p.n;
    p.t = p.n = 0;
    p.best = Math.min(p.best, avg); // ≈ the display's refresh interval
    const min = Math.min(1, this.maxRatio) * 0.75;
    let next = this.ratio;
    if (avg > Math.max(0.024, p.best * 1.5)) {
      next = Math.max(min, this.ratio - 0.25);
      p.calm = 0;
    } else if (avg < p.best * 1.25 + 0.002 && ++p.calm >= 6 && this.ratio < this.maxRatio) {
      next = Math.min(this.maxRatio, this.ratio + 0.25);
      p.calm = 0;
    }
    if (next !== this.ratio) {
      this.ratio = next;
      this.renderer.setPixelRatio(next);
      this.renderer.setSize(this.W, this.H, false);
    }
  }
  frame(inWorld = false) {
    const raw = this.clock.getDelta();
    const dt = Math.min(raw, 0.05);
    const t = this.clock.elapsedTime;
    const now = performance.now();
    this.adapt(raw);

    for (let i = this.anims.length - 1; i >= 0; i--) {
      const a = this.anims[i];
      const u = (now - a.start) / a.dur;
      if (u < 0) continue;
      a.fn(Math.min(u, 1));
      if (u >= 1) {
        this.anims.splice(i, 1);
        a.res();
      }
    }

    this.shake *= 0.9;
    const sh = this.shake;
    if (this.free) {
      // your own eyes, sat on the stool: a slow breath, and a jolt when something big lands
      const j = sh * 0.3;
      this.camera.position.set(SEAT_EYE.x + (Math.random() - 0.5) * j, SEAT_EYE.y + Math.sin(t * 0.4) * 0.012 + (Math.random() - 0.5) * j, SEAT_EYE.z);
      this.camera.lookAt(SEAT_LOOK);
    } else {
      // framed round the 2D layout: parallax + shake (the machine's units, shrunk by the rig)
      const p = this.pointer;
      p.sx += (p.x - p.sx) * 0.04;
      p.sy += (p.y - p.sy) * 0.04;
      const k = RIG.k;
      this.camera.position.set(k * (FIT.cx + p.sx * 1.2 + (Math.random() - 0.5) * sh), RIG.y + k * (FIT.cy - p.sy * 0.7 + (Math.random() - 0.5) * sh), this.dist);
      this.camera.lookAt(k * (this.target.x + p.sx * 0.3), RIG.y + k * this.target.y, 0);
    }

    // the jewels turn a little, so the light keeps finding new facets
    for (const o of this.board.children) {
      const { ph, paw, swing, tail, wave, ring } = o.userData;
      o.rotation.y = Math.sin(t * 1.1 + ph) * 0.26;
      o.rotation.x = Math.sin(t * 0.83 + ph * 1.7) * 0.09;
      if (paw) {
        const hard = wave > now;
        paw.rotation.z = -0.1 + Math.sin(t * (hard ? 18 : 5) + ph) * (hard ? 0.5 : 0.2);
      }
      if (tail) tail.rotation.z = Math.sin(t * 4 + ph) * 0.3;
      if (swing) swing.rotation.x = ring > now ? Math.sin(t * 16) * 0.6 * ((ring - now) / 1400) : 0.05 * Math.sin(t * 1.4 + ph);
    }
    const J = this.jewelMat.userData.u;
    J.uTime.value = this.hotMat.userData.u.uTime.value = t;
    J.uDim.value = THREE.MathUtils.damp(J.uDim.value, this.hotLeft ? 0.5 : 1, 9, dt);
    this.hotMat.userData.u.uWin.value = 0.7 + 0.3 * Math.sin(t * 22);

    // sparks
    let any = false;
    for (let i = 0; i < this.sparkN; i++) {
      const d = this.sparkData[i];
      if (d.life <= 0) continue;
      any = true;
      d.life -= dt * 1.4;
      d.v.y -= 9 * dt;
      d.p.addScaledVector(d.v, dt);
      const s = Math.max(0, d.life) * d.s;
      this._q.setFromEuler(this._e.set(t * 5 + i, t * 3, 0));
      this._m.compose(d.p, this._q, this._s.set(s, s, s));
      this.sparks.setMatrixAt(i, this._m);
    }
    if (any || this._sparksWere) this.sparks.instanceMatrix.needsUpdate = true;
    this._sparksWere = any;

    // sky life
    this.mode += (this.modeTarget - this.mode) * 0.02;
    if (!this.diving()) this.boost *= Math.pow(0.35, dt);
    this.sky.material.uniforms.uFree.value = this.mode;
    this.updateSky(dt, t);
    this.dust.rotation.y = Math.sin(t * 0.05) * 0.1;
    this.updateDragon(dt);
    this.updateBank(dt, now);
    this.updateLever(dt);
    const eye = (this._eye ||= new THREE.Vector3());
    this.rig.worldToLocal(eye.setFromMatrixPosition(this.camera.matrixWorld));
    this.silk.sync(t, this.board.children, eye);
    const S = this.silk.silk.material.uniforms;
    S.uMode.value = this.mode;
    S.uPulse.value = Math.min(1, this.cab.win);
    // (what's under the crosshair, or the mouse: that button's lit a little brighter)
    const seated = !this.wing || (this.wing.inside && this.wing.seat > 0.5);
    const locked = !!document.pointerLockElement;
    if (seated && (locked || this.pointer.at)) {
      const b = locked ? this.renderer.domElement.getBoundingClientRect() : null;
      this.cab.hover(this.touchAt(b ? { clientX: b.left + b.width / 2, clientY: b.top + b.height / 2 } : this.pointer.at));
    } else this.cab.hover(null);
    this.cab.update(dt, t, { mode: this.mode, lever: { angle: this.leverAngle, turbo: this.leverTurbo } });
    if (this.leverOn) this.reachLever(); // (once the lever's moved: your hand's where the ball is now)
    // a win lights the room, not just the machine
    const w = this.cab.win;
    this.lamps.forEach((l, i) => (l.intensity = 9 * this.cab.glow(t, i)));
    this.over.intensity = 15 * (1 + 0.35 * w * (0.6 + 0.4 * Math.sin(t * 9)));
    this.wash.intensity = 16 * (1 + 0.6 * w);
    this.wash.color.setHex(0xff9a58).lerp((this._violet ||= new THREE.Color(0xc060ff)), this.mode * 0.7);
    for (const s of [this.epic, this.menu]) for (const j of s.jewels) j.rotation.y = Math.sin(t * 1.2 + j.userData.ph) * 0.4;
    this.syncGlints();
    if (this.rays.visible) this.rays.rotation.z -= dt * 0.35;

    for (const f of this.afterUpdate || []) f(dt, t); // room3d.js: your head
    if (inWorld) return; // the casino draws us, with everything else
    this.renderer.render(this.scene, this.camera);
    for (const f of this.afterRender || []) f(); // room3d.js: the panels, pinned into the hall
  }
}
