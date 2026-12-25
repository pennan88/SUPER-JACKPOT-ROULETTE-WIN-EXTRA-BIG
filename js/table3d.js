// 🪙 The roulette table up close, in first person: the bets you look at light up, your chips
// stack on the felt, your rack sits in front of you, the table has real buttons, and every
// chip flies through the air in 3D. main.js keeps the rules; this file is what you see and aim at.

import * as THREE from 'three';
import { finish } from './decor3d.js';
import { clay } from './surface3d.js';
import { later, warm } from './props3d.js';
import { KINDS, VALUES, heap, kindOf, short } from './chips.js';
import { TABLE_Y, LX, LZ, LW, LD, CW, CHIP, LAID, rectOf, spotOf, pilesOn, betAt, cellOf } from './layout.js';

const CHIP_R = CHIP.r;
const CHIP_H = CHIP.h;
// what's on your rack (and what the bigger ones on the felt look like: chips.js)
const COLORS = {
  ...Object.fromEntries(KINDS.map((k) => [k.v, [k.color, k.ink]])),
  1: ['#e9e9e9', '#222'],
  5: ['#c9182b', '#fff'],
  25: ['#13894a', '#fff'],
  100: ['#1b1b1b', '#fff'],
  500: ['#6b2fb3', '#fff'],
  1000: ['#e0b45c', '#2a1c05'],
};
const RACK_Z = 13.35;
const RACK_X0 = -8.65;
const RACK_DX = 1.05;
const RACK_MAX = 20;
const GHOST = 0.8; // how big a friend's chips are (yours on the felt: LAID, in layout.js)

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
}
// 👑 Midas Touch: the same chips, solid gold. What it's worth is stamped in, in its own colour
const GILT = ['#f0b83c', '#fff0b4'];
const spotsOf = (v) => (v === 1 ? '#1d5fd1' : v < 5000 ? '#fff' : COLORS[v][1]); // (the high ones: spots in their own ink)
function chipTop(v, gold = false) {
  const [c, g] = canvas(128, 128);
  const [col, ink] = gold ? [GILT[0], v < 5000 && v !== 1 && v !== 1000 ? COLORS[v][0] : KINDS[kindOf(v)].stamp] : COLORS[v];
  g.fillStyle = col;
  g.beginPath();
  g.arc(64, 64, 64, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = gold ? GILT[1] : spotsOf(v);
  for (let i = 0; i < 8; i++) {
    g.save();
    g.translate(64, 64);
    g.rotate((i / 8) * Math.PI * 2);
    g.fillRect(-8, -64, 16, 17);
    g.restore();
  }
  g.strokeStyle = 'rgba(255,255,255,0.75)';
  g.lineWidth = 3;
  g.setLineDash([6, 5]);
  g.beginPath();
  g.arc(64, 64, 38, 0, Math.PI * 2);
  g.stroke();
  g.fillStyle = ink;
  g.font = `900 ${v >= 1000 ? 30 : 36}px Inter, system-ui, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(short(v), 64, 66);
  return c;
}
function chipSide(v, gold = false) {
  const [c, g] = canvas(256, 32);
  g.fillStyle = gold ? GILT[0] : COLORS[v][0];
  g.fillRect(0, 0, 256, 32);
  g.fillStyle = gold ? GILT[1] : spotsOf(v);
  for (let i = 0; i < 8; i++) g.fillRect(i * 32 + 8, 4, 14, 24);
  g.fillStyle = 'rgba(0,0,0,0.4)';
  g.fillRect(0, 0, 256, 2);
  g.fillRect(0, 30, 256, 2);
  return c;
}
// a pill with words on it (painted over whatever was there, so a label can be reused)
function paintLabel(g, text, color = '#fff4d6', bg = 'rgba(10, 6, 4, 0.78)') {
  g.clearRect(0, 0, 256, 96);
  g.font = '900 54px Inter, system-ui, sans-serif';
  const w = Math.min(248, g.measureText(text).width + 40);
  g.fillStyle = bg;
  g.beginPath();
  g.roundRect(128 - w / 2, 12, w, 72, 36);
  g.fill();
  g.fillStyle = color;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, 128, 50);
}
// …in front of the chips it's about, but not of your own arm: that's nearer than anything (body3d.js upFront)
function overChips(s) {
  s.vertexShader = s.vertexShader.replace('#include <logdepthbuf_vertex>', 'gl_Position.z = -0.79 * gl_Position.w;\n#include <logdepthbuf_vertex>');
}
function labelSprite(text, { color = '#fff4d6', bg = 'rgba(10, 6, 4, 0.78)', h = 0.42 } = {}) {
  const [c, g] = canvas(256, 96);
  paintLabel(g, text, color, bg);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthWrite: false, transparent: true }));
  s.material.onBeforeCompile = overChips;
  s.scale.set(h * (256 / 96), h, 1);
  s.renderOrder = 5;
  return s;
}
const dispose = (o) =>
  o.traverse((m) => {
    if (m.isSprite) {
      m.material.map?.dispose();
      m.material.dispose();
    }
  });

// The chips on your rack (biggest first). What a bet's shown as goes a lot higher: chips.js
const DENOMS = [1000, 500, 100, 25, 5, 1];

/**
 * @param wheel   the RouletteWheel (its scene, camera and per-frame hook)
 * @param has     (key) => is this a bet
 * @param gilded() your chips on the felt are solid gold (👑 Midas Touch)
 * @param buttons [{ id, label, w, round, color }] the table's buttons, mirrored from the (hidden) DOM ones
 */
export function createTable3d({ wheel, has, buttons, gilded = () => false }) {
  const scene = wheel.scene;
  const root = new THREE.Group();
  scene.add(root);

  // ---------- chip looks ----------
  // Every kind there is on one picture, a row each: its edge (three times round), then its face. And every
  // chip on the table is an instance that knows its row, so the whole felt's one draw however much is on it
  // (your rack another, the gold ones a third), all of it the rack's shader: a chip nobody's seen yet costs nothing.
  const ROWS = VALUES.length;
  const SW = 384;
  const TW = 128;
  const RH = 128;
  function sheet(gold = false) {
    const [c, g] = canvas(SW + TW, RH * ROWS);
    VALUES.forEach((v, k) => {
      const y = (ROWS - 1 - k) * RH; // row k counts up from the bottom, like uv's v
      const side = chipSide(v, gold);
      for (let i = 0; i < 3; i++) g.drawImage(side, (i * SW) / 3, y, SW / 3, RH);
      g.fillStyle = gold ? GILT[0] : COLORS[v][0]; // (round the face too, so blurry mipmaps bleed chip, not black)
      g.fillRect(SW, y, TW, RH);
      g.drawImage(chipTop(v, gold), SW, y, TW, RH);
    });
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }
  function chipMat(map, more) {
    const m = clay({ map, ...more });
    m.onBeforeCompile = (sh) => {
      sh.vertexShader = 'attribute float aRow;\n' + sh.vertexShader.replace(
        '#include <uv_vertex>',
        `#include <uv_vertex>\n\tvMapUv.y = ( vMapUv.y + aRow ) / ${ROWS}.0;`
      );
    };
    m.customProgramCacheKey = () => 'rack-chips';
    return m;
  }
  const white = new THREE.Color(1, 1, 1);
  /** `n` chips in one draw. bottom: they've an underside too (they tumble; on your rack nobody ever sees it). */
  function chipMesh(mat, n, bottom) {
    const g = new THREE.CylinderGeometry(CHIP_R, CHIP_R, CHIP_H, 36);
    const [side, top] = g.groups;
    if (!bottom) g.setIndex(Array.from(g.index.array.subarray(0, side.count + top.count)));
    g.clearGroups();
    const uv = g.attributes.uv;
    const su = SW / (SW + TW);
    const pad = 2 / RH;
    for (let i = 0; i < uv.count; i++) {
      const u = uv.getX(i);
      uv.setXY(i, i < 37 * 2 ? u * su : su + u * (1 - su), pad + uv.getY(i) * (1 - 2 * pad)); // (uvs into row 0)
    }
    g.setAttribute('aRow', new THREE.InstancedBufferAttribute(new Float32Array(n), 1).setUsage(THREE.DynamicDrawUsage));
    const im = new THREE.InstancedMesh(g, mat, n);
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    im.castShadow = true;
    im.frustumCulled = false; // stacks come and go: a stale bounding sphere mustn't hide them
    for (let i = 0; i < n; i++) im.setColorAt(i, white); // made now, so the shader never recompiles later
    im.count = 0;
    root.add(im);
    return im;
  }
  const atlas = sheet();
  const clayMat = chipMat(atlas, { roughness: 0.42 });

  // ---------- 🪙 the chips on the felt, and the ones in the air ----------
  // (a list of them, written out again whenever one's come, gone or moved: a few hundred at the very most)
  const laid = chipMesh(clayMat, 1024, true);
  let golden = null; // (made the first time you've the touch)
  let relay = false;
  const _m = new THREE.Matrix4();
  const _q = new THREE.Quaternion();
  const _e = new THREE.Euler();
  const _s = new THREE.Vector3();
  function lay(im, list) {
    const n = Math.min(list.length, im.instanceMatrix.count);
    const rows = im.geometry.attributes.aRow;
    for (let i = 0; i < n; i++) {
      const c = list[i];
      im.setMatrixAt(i, _m.compose(c.p, _q.setFromEuler(_e.set(c.rx || 0, c.ry || 0, c.rz || 0)), _s.set(c.s, c.s * c.thin, c.s)));
      rows.array[i] = c.row;
    }
    im.count = n;
    if (!n) return;
    for (const [a, size] of [[im.instanceMatrix, 16], [rows, 1]]) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, n * size); // (only what's in use goes up, not the thousand there's room for)
      a.needsUpdate = true;
    }
  }
  function layAll() {
    relay = false;
    const plain = [], gold = [];
    for (const s of spots.values()) (s.gold ? gold : plain).push(...s.chips);
    for (const g of ghosts.values()) plain.push(...g.chips);
    for (const f of flights) plain.push(f.c);
    lay(laid, plain);
    if (golden) lay(golden, gold);
  }
  /** An amount's chips, in piles round [x, z] on the felt. → { chips, top: how high the highest is } */
  function pileUp(amount, at, ways, s, wobble = 0) {
    const chips = [];
    const { thin } = LAID;
    const up = CHIP_H * s * thin;
    let top = 0;
    for (const p of heap(amount, ways)) {
      p.chips.forEach((v, i) => {
        const off = () => (Math.random() * 2 - 1) * wobble;
        chips.push({ row: kindOf(v), s, thin, ry: Math.random() * 6, p: new THREE.Vector3(at[0] + p.x + off(), TABLE_Y + up * (i + 0.5), at[1] + p.z + off()) });
      });
      top = Math.max(top, up * p.chips.length);
    }
    return { chips, top };
  }
  const GHOST_WAYS = [[{ x: 0, z: 0, most: 6 }]];

  // ---------- the marks overlay: what you aim at, winners, losers ----------
  const PXU = 64; // overlay pixels per world unit
  const [oc, og] = canvas(Math.round(LW * PXU), Math.round(LD * PXU));
  const overlayTex = new THREE.CanvasTexture(oc);
  overlayTex.colorSpace = THREE.SRGBColorSpace;
  const overlay = new THREE.Mesh(
    new THREE.PlaneGeometry(LW, LD),
    new THREE.MeshBasicMaterial({ map: overlayTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })
  );
  overlay.rotation.x = -Math.PI / 2;
  overlay.position.set(LX + LW / 2, TABLE_Y + 0.006, LZ + LD / 2);
  overlay.renderOrder = 1;
  root.add(overlay);
  // the invisible felt you aim at
  const aimPlane = new THREE.Mesh(new THREE.PlaneGeometry(LW + 0.4, LD + 0.4), new THREE.MeshBasicMaterial({ visible: false }));
  aimPlane.rotation.x = -Math.PI / 2;
  aimPlane.position.copy(overlay.position);
  root.add(aimPlane);

  let marks = { aim: null, covers: [], winner: null, won: new Set(), lost: new Set(), armed: false };
  let marksSig = '';
  function drawMarks() {
    og.clearRect(0, 0, oc.width, oc.height);
    const box = (key, fill, stroke, lw = 5) => {
      const rc = rectOf(key);
      if (!rc) return;
      const x = (rc.x - LX) * PXU;
      const y = (rc.z - LZ) * PXU;
      og.beginPath();
      og.roundRect(x + 3, y + 3, rc.w * PXU - 6, rc.d * PXU - 6, 10);
      if (fill) {
        og.fillStyle = fill;
        og.fill();
      }
      if (stroke) {
        og.lineWidth = lw;
        og.strokeStyle = stroke;
        og.stroke();
      }
    };
    for (const k of marks.lost) box(k, 'rgba(0, 0, 0, 0.42)');
    for (const k of marks.won) box(k, 'rgba(62, 240, 138, 0.28)', 'rgba(62, 240, 138, 0.95)');
    if (marks.winner) box(marks.winner, 'rgba(255, 210, 63, 0.35)', '#ffd23f', 9);
    const aimCol = marks.armed ? 'rgba(255, 60, 60, ' : 'rgba(255, 255, 255, ';
    for (const n of marks.covers) box('n' + n, aimCol + '0.22)', aimCol + '0.95)', 4);
    if (marks.aim && rectOf(marks.aim)) box(marks.aim, aimCol + '0.2)', aimCol + '1)', 6);
    overlayTex.needsUpdate = true;
  }
  function setMarks(next) {
    marks = { ...marks, ...next };
    const sig = [marks.aim, marks.covers.join(), marks.winner, [...marks.won].join(), [...marks.lost].join(), marks.armed].join('|');
    if (sig === marksSig) return;
    marksSig = sig;
    drawMarks();
  }

  // a glowing ring on the exact spot a chip would land (lines and corners included)
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.36, 0.46, 40),
    new THREE.MeshBasicMaterial({ color: 0xfff4d6, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.visible = false;
  ring.renderOrder = 2;
  root.add(ring);

  // ---------- chips on the spots ----------
  const spots = new Map(); // key -> { group, amount, chips, top, gold }
  function setSpot(key, amount) {
    const cur = spots.get(key);
    if ((cur?.amount || 0) === amount) return;
    if (cur) {
      root.remove(cur.group);
      dispose(cur.group);
      spots.delete(key);
    }
    relay = true;
    if (amount <= 0) return;
    const at = spotOf(key);
    if (!at) return;
    const gold = gilded();
    if (gold) goldSet();
    const { chips, top } = pileUp(amount, at, pilesOn(key), LAID.s, LAID.off);
    const g = new THREE.Group();
    const label = labelSprite('$' + short(amount), { h: 0.34 });
    label.position.y = top + 0.32;
    g.add(label);
    g.position.set(at[0], TABLE_Y, at[1]);
    root.add(g);
    spots.set(key, { group: g, amount, chips, top, gold });
    if (gold) glint(at[0], TABLE_Y + top, at[1]);
  }
  function goldSet() {
    if (golden) return;
    const map = sheet(true);
    wheel.renderer.initTexture(map);
    golden = chipMesh(chipMat(map, { roughness: 0.24, metalness: 0.88 }), 1024, true);
  }
  /** You've just got the touch (or lost it): what's on the felt already turns too. */
  function regild() {
    if (gilded()) goldSet();
    for (const [key, { amount }] of [...spots]) setSpot(key, 0), setSpot(key, amount);
  }
  // ✨ …a glint off each as it turns: a handful of stars that swell, turn and go. One draw, none when it's quiet
  const GLINTS = 40;
  let stars = null;
  let nextStar = 0;
  let starsTill = 0;
  function buildStars() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(GLINTS * 3), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('born', new THREE.BufferAttribute(new Float32Array(GLINTS).fill(-9), 1).setUsage(THREE.DynamicDrawUsage));
    const u = { uNow: { value: 0 }, uPx: { value: 500 } };
    const m = new THREE.ShaderMaterial({
      uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        attribute float born;
        uniform float uNow, uPx;
        varying float vK;
        void main() {
          vK = (uNow - born) / 0.75;
          vec4 v = modelViewMatrix * vec4(position + vec3(0.0, 0.25 * vK, 0.0), 1.0);
          float on = vK > 0.0 && vK < 1.0 ? sin(vK * 3.1416) : 0.0;
          gl_PointSize = 0.5 * on * uPx / -v.z;
          gl_Position = on > 0.0 ? projectionMatrix * v : vec4(2.0, 2.0, 2.0, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        varying float vK;
        void main() {
          float a = vK * 1.6, c = cos(a), s = sin(a);
          vec2 q = (gl_PointCoord - 0.5) * 2.0;
          q = vec2(q.x * c - q.y * s, q.x * s + q.y * c);
          float ray = max(0.0, 1.0 - length(q)) * (0.03 / (abs(q.x * q.y) + 0.03)) + 0.6 * exp(-dot(q, q) * 26.0);
          gl_FragColor = vec4(vec3(1.0, 0.86, 0.45) * ray, 1.0);
          #include <colorspace_fragment>
        }`,
    });
    const p = new THREE.Points(g, m);
    p.frustumCulled = false;
    p.renderOrder = 4;
    stars = { p, g, u, ready: false };
    warm(p).then(() => ((p.visible = false), root.add(p), (stars.ready = true)));
    wheel.onFrame(() => {
      const t = performance.now() / 1000;
      p.visible = stars.ready && t < starsTill;
      if (!p.visible) return;
      u.uNow.value = t % 1000;
      u.uPx.value = wheel.renderer.domElement.height / (2 * Math.tan((wheel.camera.fov * Math.PI) / 360));
    });
  }
  function glint(x, y, z) {
    if (!stars) return void later(() => stars || buildStars());
    const t = performance.now() / 1000;
    for (let i = 0; i < 5; i++) {
      const k = (nextStar = (nextStar + 1) % GLINTS);
      const a = Math.random() * Math.PI * 2;
      stars.g.attributes.position.setXYZ(k, x + Math.cos(a) * CHIP_R, y + (Math.random() - 0.5) * 0.12, z + Math.sin(a) * CHIP_R);
      stars.g.attributes.born.setX(k, (t % 1000) + i * 0.09);
    }
    stars.g.attributes.position.needsUpdate = stars.g.attributes.born.needsUpdate = true;
    starsTill = t + 1.4;
  }
  // 👯 your friends' chips: their own little stacks round the spot's corners (yours stays in the
  // middle), ringed and tagged in their colour
  const ghosts = new Map(); // key -> { group, sig, chips }
  const ringGeo = new THREE.TorusGeometry(CHIP_R + 0.03, 0.03, 6, 28);
  const ringMats = new Map(); // a colour -> its material, made once
  function setGhosts(list) {
    // list: [[key, [{ name, color, amount }]]]
    const want = new Map(list);
    for (const [key, g] of ghosts) {
      if (want.has(key) && JSON.stringify(want.get(key)) === g.sig) continue;
      root.remove(g.group);
      g.group.traverse((o) => o.isSprite && (o.material.map?.dispose(), o.material.dispose()));
      ghosts.delete(key);
      relay = true;
    }
    for (const [key, who] of want) {
      const at = spotOf(key);
      if (!at || ghosts.has(key)) continue;
      const group = new THREE.Group();
      const theirs = [];
      who.slice(0, 4).forEach((p, j) => {
        const a = Math.PI / 4 + (j * Math.PI) / 2;
        const g = new THREE.Group();
        g.position.set(Math.cos(a) * 0.36, 0, Math.sin(a) * 0.36);
        const { chips, top } = pileUp(p.amount, [at[0] + g.position.x, at[1] + g.position.z], GHOST_WAYS, GHOST);
        theirs.push(...chips);
        if (!ringMats.has(p.color)) ringMats.set(p.color, new THREE.MeshBasicMaterial({ color: p.color }));
        const ring = new THREE.Mesh(ringGeo, ringMats.get(p.color));
        ring.rotation.x = -Math.PI / 2;
        ring.scale.setScalar(0.8);
        ring.position.y = 0.02;
        g.add(ring);
        const tag = labelSprite((Array.from(p.name)[0] || '?') + ' $' + short(p.amount), { h: 0.26, color: p.color });
        tag.position.y = top + 0.24;
        g.add(tag);
        group.add(g);
      });
      group.position.set(at[0], TABLE_Y, at[1]);
      root.add(group);
      ghosts.set(key, { group, sig: JSON.stringify(who), chips: theirs });
      relay = true;
    }
  }

  const spotPos = (key) => {
    const at = spotOf(key);
    if (!at) return null;
    return new THREE.Vector3(at[0], TABLE_Y + (spots.get(key)?.top || 0) + CHIP_H * LAID.s, at[1]);
  };

  // ---------- your rack: a stack per chip value, click one to bet with it ----------
  // Every chip on the rail is one InstancedMesh, so all six stacks stand side by side for one
  // draw call however rich you are. Each chip finds its colour by its row in the atlas (sheet()).
  const rack = {};
  const tray = new THREE.Mesh(
    new THREE.BoxGeometry(DENOMS.length * RACK_DX + 0.4, 0.12, 1.0),
    finish('wood', { repeat: [(DENOMS.length * RACK_DX + 0.4) / 14, 1 / 14], rough: 0.3 }) // (the wheel's own walnut)
  );
  tray.position.set(RACK_X0 + ((DENOMS.length - 1) * RACK_DX) / 2, TABLE_Y + 0.06, RACK_Z);
  tray.receiveShadow = tray.castShadow = true;
  root.add(tray);
  const selRing = new THREE.Mesh(
    new THREE.TorusGeometry(CHIP_R + 0.1, 0.035, 10, 40),
    new THREE.MeshBasicMaterial({ color: 0xffd23f })
  );
  selRing.rotation.x = -Math.PI / 2;
  root.add(selRing);

  const ORDER = [...DENOMS].reverse(); // $1 on the left … $1k on the right
  const MAX_CHIPS = ORDER.length * RACK_MAX;
  const rackChips = chipMesh(clayMat, MAX_CHIPS, false);
  const rowOf = rackChips.geometry.attributes.aRow;
  const tint = new THREE.Color(1, 1, 1);
  // a hand-stacked look: every chip a hair off centre and turned a little (the same every time)
  const wobX = new Float32Array(RACK_MAX);
  const wobZ = new Float32Array(RACK_MAX);
  const wobA = new Float32Array(RACK_MAX);
  for (let i = 0; i < RACK_MAX; i++) {
    wobX[i] = Math.sin(i * 2.3 + 0.7) * 0.016;
    wobZ[i] = Math.cos(i * 3.1 + 0.2) * 0.016;
    wobA[i] = Math.sin(i * 1.7 + 0.4) * 0.35;
  }
  const mat = rackChips.instanceMatrix.array;
  function placeStack(r) {
    for (let i = 0; i < r.n; i++) {
      const o = (r.start + i) * 16;
      const w = (i + r.k * 7) % RACK_MAX; // (each stack leans its own way)
      const c = Math.cos(wobA[w]);
      const s = Math.sin(wobA[w]);
      mat[o] = c; mat[o + 1] = 0; mat[o + 2] = -s; mat[o + 3] = 0;
      mat[o + 4] = 0; mat[o + 5] = 1; mat[o + 6] = 0; mat[o + 7] = 0;
      mat[o + 8] = s; mat[o + 9] = 0; mat[o + 10] = c; mat[o + 11] = 0;
      mat[o + 12] = r.x + wobX[w];
      mat[o + 13] = TABLE_Y + 0.12 + CHIP_H * (i + 0.5) + r.lift;
      mat[o + 14] = RACK_Z + wobZ[w];
      mat[o + 15] = 1;
    }
    r.drawn = r.lift;
  }

  ORDER.forEach((v, k) => {
    const x = RACK_X0 + k * RACK_DX;
    const hit = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 1.0, 12), new THREE.MeshBasicMaterial({ visible: false }));
    hit.position.set(x, TABLE_Y + 0.5, RACK_Z);
    hit.userData.chip = v;
    root.add(hit);
    // its label: one canvas, repainted when the count changes
    const label = labelSprite('', { h: 0.26 });
    label.userData.sig = '';
    root.add(label);
    rack[v] = { x, k, start: 0, n: -1, empty: false, label, hit, lift: 0, drawn: 0 };
  });
  let selected = 25;
  function setRack(counts, sel, balance) {
    selected = sel;
    let slot = 0;
    let moved = false;
    for (const v of ORDER) {
      const r = rack[v];
      const n = Math.min(counts[v] || 0, RACK_MAX);
      const empty = v > balance;
      if (r.start !== slot || r.n !== n || r.empty !== empty) {
        r.start = slot;
        r.n = n;
        r.empty = empty;
        tint.setScalar(empty ? 0.45 : 1);
        for (let i = 0; i < n; i++) {
          rowOf.array[slot + i] = kindOf(v);
          rackChips.setColorAt(slot + i, tint);
        }
        placeStack(r);
        moved = true;
      }
      slot += n;
      // the label: how many you have, in gold for the one you bet with
      const text = `${short(v)} ×${counts[v] || 0}`;
      const sig = text + (v === sel ? '*' : '');
      if (r.label.userData.sig !== sig) {
        r.label.userData.sig = sig;
        const map = r.label.material.map;
        paintLabel(map.image.getContext('2d'), text, v === sel ? '#ffd23f' : '#fff4d6');
        map.needsUpdate = true;
      }
    }
    if (moved) {
      rackChips.count = slot;
      rowOf.needsUpdate = true;
      rackChips.instanceMatrix.needsUpdate = true;
      rackChips.instanceColor.needsUpdate = true;
    }
  }
  const rackTop = (v) => {
    const r = rack[v] || rack[v > 1000 ? 1000 : 1]; // (the high ones come out of your thousands)
    return new THREE.Vector3(r.x, TABLE_Y + 0.12 + CHIP_H * Math.max(1, r.n), RACK_Z);
  };

  // ---------- the buttons on the table ----------
  const BTN_Z = RACK_Z;
  const btns = {};
  function btnTexture(label, color, w) {
    const [c, g] = canvas(Math.round(256 * w), 192);
    g.fillStyle = color;
    g.fillRect(0, 0, c.width, c.height);
    const shine = g.createLinearGradient(0, 0, 0, c.height);
    shine.addColorStop(0, 'rgba(255,255,255,0.35)');
    shine.addColorStop(0.5, 'rgba(255,255,255,0)');
    shine.addColorStop(1, 'rgba(0,0,0,0.3)');
    g.fillStyle = shine;
    g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = '#fff';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    let size = 64;
    g.font = `900 ${size}px Inter, system-ui, sans-serif`;
    while (g.measureText(label).width > c.width - 30 && size > 24) {
      size -= 4;
      g.font = `900 ${size}px Inter, system-ui, sans-serif`;
    }
    g.lineWidth = 8;
    g.strokeStyle = 'rgba(0,0,0,0.45)';
    g.strokeText(label, c.width / 2, c.height / 2 + 4);
    g.fillText(label, c.width / 2, c.height / 2 + 4);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }
  for (const b of buttons) {
    const w = b.w || 1.2;
    const d = 0.9;
    const geo = b.round ? new THREE.CylinderGeometry(w / 2, w / 2 + 0.05, 0.3, 40) : new THREE.BoxGeometry(w, 0.3, d);
    const sideMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(b.color).multiplyScalar(0.55), roughness: 0.4, metalness: 0.2 });
    const topMat = new THREE.MeshStandardMaterial({ map: btnTexture(b.label, b.color, w), roughness: 0.35, emissive: 0xffffff, emissiveIntensity: 0.0 });
    topMat.emissiveMap = topMat.map;
    const mesh = new THREE.Mesh(geo, b.round ? [sideMat, topMat, sideMat] : [sideMat, sideMat, topMat, sideMat, sideMat, sideMat]);
    mesh.position.set(b.x, TABLE_Y + 0.15, BTN_Z);
    if (b.round) mesh.rotation.y = Math.PI / 2; // the cap's texture faces you
    mesh.castShadow = true;
    mesh.userData.button = b.id;
    // hazard stripes round the big red one
    if (b.round) {
      const [sc, sg] = canvas(256, 32);
      for (let i = 0; i < 16; i++) {
        sg.fillStyle = i % 2 ? '#111' : '#ffd23f';
        sg.beginPath();
        sg.moveTo(i * 16, 0);
        sg.lineTo(i * 16 + 16, 0);
        sg.lineTo(i * 16 + 4, 32);
        sg.lineTo(i * 16 - 12, 32);
        sg.fill();
      }
      const st = new THREE.CanvasTexture(sc);
      st.wrapS = THREE.RepeatWrapping;
      st.repeat.set(4, 1);
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(w / 2 + 0.18, w / 2 + 0.2, 0.12, 40, 1, true), new THREE.MeshBasicMaterial({ map: st, side: THREE.DoubleSide }));
      collar.position.set(b.x, TABLE_Y + 0.06, BTN_Z);
      root.add(collar);
    }
    root.add(mesh);
    btns[b.id] = { ...b, mesh, topMat, sideMat, label: b.label, press: 0, state: { disabled: false, hidden: false, pressed: false } };
  }
  function setButton(id, { disabled, hidden, pressed, label }) {
    const b = btns[id];
    if (!b) return;
    if (label && label !== b.label) {
      b.label = label;
      b.topMat.map.dispose();
      b.topMat.map = b.topMat.emissiveMap = btnTexture(label, b.color, b.w || 1.2);
      b.topMat.needsUpdate = true;
    }
    b.state = { disabled, hidden, pressed };
    b.mesh.visible = !hidden;
    b.topMat.color.setScalar(disabled ? 0.35 : 1);
    b.sideMat.color.set(b.color).multiplyScalar(disabled ? 0.22 : 0.55);
  }
  const pressButton = (id) => btns[id] && (btns[id].press = 1);

  // ---------- flying chips ----------
  const flights = [];
  // (what's off your rack is as big, and as thick, as what's on it)
  const sizeAt = (p) => (p.z > RACK_Z - 0.6 ? 1 : LAID.s);
  const thinAt = (p) => (p.z > RACK_Z - 0.6 ? 1 : LAID.thin);
  function fly(a, b, denom, { fade = false } = {}) {
    return new Promise((resolve) => {
      const c = { row: kindOf(denom), p: a.clone(), s: sizeAt(a), thin: thinAt(a) };
      relay = true;
      const dist = a.distanceTo(b);
      flights.push({
        c, a: a.clone(), b: b.clone(), fade, resolve,
        start: performance.now(),
        dur: 380 + Math.min(320, dist * 22),
        h: 0.8 + Math.min(3, dist * 0.18),
        spin: (Math.random() < 0.5 ? -1 : 1) * (6 + Math.random() * 6),
      });
    });
  }

  // ---------- aiming ----------
  const v3 = new THREE.Vector3();
  const targets = [aimPlane, ...Object.values(rack).map((r) => r.hit), ...Object.values(btns).map((b) => b.mesh)];
  /** What the ray points at on the table: { bet } | { chip } | { button } | null */
  function pick(ray) {
    const hits = ray.intersectObjects(targets, false);
    for (const h of hits) {
      const o = h.object;
      if (o.userData.button) {
        const b = btns[o.userData.button];
        if (b.state.hidden) continue;
        return { button: b.id, point: h.point, distance: h.distance };
      }
      if (o.userData.chip) return { chip: o.userData.chip, point: h.point, distance: h.distance };
      if (o === aimPlane) {
        const key = betAt(h.point.x, h.point.z, has);
        if (key) return { bet: key, point: h.point, distance: h.distance };
      }
    }
    return null;
  }
  let aim = null;
  function setAim(hit, covers = []) {
    aim = hit;
    setMarks({ aim: hit?.bet || null, covers: hit?.bet && covers.length > 1 ? covers : [] });
    if (hit?.bet) {
      const at = spotOf(hit.bet);
      ring.position.set(at[0], TABLE_Y + 0.012, at[1]);
      ring.visible = true;
    } else ring.visible = false;
  }

  // ---------- every frame ----------
  wheel.onFrame((dt, t) => {
    const now = performance.now();
    for (let i = flights.length - 1; i >= 0; i--) {
      const f = flights[i];
      const k = Math.min(1, (now - f.start) / f.dur);
      const e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
      const { c } = f;
      c.p.lerpVectors(f.a, f.b, e);
      c.p.y += Math.sin(Math.PI * e) * f.h;
      c.rx = f.spin * e;
      c.rz = f.spin * 0.4 * e;
      c.s = sizeAt(f.a) + (sizeAt(f.b) - sizeAt(f.a)) * e;
      c.thin = thinAt(f.a) + (thinAt(f.b) - thinAt(f.a)) * e;
      if (f.fade) c.s *= k < 0.6 ? 1 : Math.max(0.01, 1 - (k - 0.6) / 0.4);
      relay = true;
      if (k >= 1) {
        flights.splice(i, 1);
        f.resolve();
      }
    }
    if (relay) layAll();
    // rack: lift the chip you're betting with, wobble the one you aim at (only the stacks that
    // actually moved get their chips rewritten)
    let lifted = false;
    for (const v of DENOMS) {
      const r = rack[v];
      const want = (v === selected ? 0.18 : 0) + (aim?.chip === v ? 0.08 : 0);
      r.lift += (want - r.lift) * Math.min(1, dt * 12);
      if (r.n > 0 && Math.abs(r.lift - r.drawn) > 1e-4) {
        placeStack(r);
        lifted = true;
      }
      r.label.position.set(r.x, TABLE_Y + 0.5 + CHIP_H * Math.max(r.n, 1) + r.lift, RACK_Z + 0.05);
    }
    if (lifted) rackChips.instanceMatrix.needsUpdate = true;
    const sr = rack[selected];
    selRing.visible = !!sr;
    if (sr) selRing.position.set(sr.x, TABLE_Y + 0.14, RACK_Z);
    selRing.scale.setScalar(1 + Math.sin(t * 5) * 0.06);
    // buttons: aimed ones glow, pressed ones sink, armed ones pulse
    for (const b of Object.values(btns)) {
      b.press = Math.max(0, b.press - dt * 5);
      const hover = aim?.button === b.id && !b.state.disabled;
      const glow = (hover ? 0.22 : 0) + (b.state.pressed ? 0.25 + 0.25 * Math.sin(t * 9) : 0);
      b.topMat.emissiveIntensity += (glow - b.topMat.emissiveIntensity) * Math.min(1, dt * 14);
      b.mesh.position.y = TABLE_Y + 0.15 - b.press * 0.12 + (hover ? 0.03 : 0);
    }
    ring.material.opacity = 0.65 + 0.3 * Math.sin(t * 6);
    ring.material.color.set(marks.armed ? 0xff4040 : 0xfff4d6);
  });

  return {
    pick,
    setAim,
    setMarks,
    setSpot,
    regild,
    setGhosts,
    spotPos,
    setRack,
    rackTop,
    /** what's stacked on the rail (for the console): chips per value, and chips drawn in all */
    rackDrawn: () => ({ stacks: Object.fromEntries(ORDER.map((v) => [v, Math.max(0, rack[v].n)])), chips: rackChips.count }),
    setButton,
    pressButton,
    fly,
    /** where the dealer pays from and sweeps to: the near rim of the wheel */
    dealer: () => new THREE.Vector3(0, 0.75, 4.9),
    cellOf,
  };
}
