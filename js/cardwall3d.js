// 🖼️ THE COLLECTION: every power-up you've kept, framed on the south wall of the hall, behind the bar,
// over a shelf of your trophies. Four rows, the rarest at the top; an empty frame for every one that's still out there.
// Look at one and click: it comes off the wall and hangs in front of you, foil, moving parts, small print
// and all. Click again (or walk off) and it goes back on its hook.
//
// The whole wall's five draws and a few trophies: all the faces are painted into one big picture and
// all the metal's welded together, a card an idle moment (the little things only while you're near
// enough to see them). The cabinet itself is part of the hall (hall3d.js), and where it stands is
// floorplan.js CARD_WALL. It's put together again when you keep a card.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { EYE_H, FLOOR, frameHooks, here, overHooks, world } from './world.js';
import { addProp, later, warm } from './props3d.js';
import { frame } from './decor3d.js';
import { buildTrophy, disposeTree } from './trophies3d.js';
import { CARD_WALL, byCardWall } from './floorplan.js';
import { CARDS, RARITIES, textAt } from './powerups-math.js';
import { Kit, PROPS, TALL, cardFace, cardFrame, makeProp, plate, sweep } from './powerprops.js';
import { TIME, geometry, looks, metal, paintFace, singleCard } from './powerups3d.js';
import * as powerups from './powerups.js';

const M = EYE_H / 1.7;
const REST = 0.158; // (metres: how big the thing on a card is, as in powerups3d.js)
const ROWS = [ // from the bottom: how tall a card hangs (if there's room), and how high (hall units, over the carpet)
  { rarity: 'bronze', h: 2.6, y: 10.4 },
  { rarity: 'silver', h: 3.15, y: 13.8 },
  { rarity: 'gold', h: 3.15, y: 17.45 },
  { rarity: 'jackpot', h: 4.2, y: 21.7 },
];
const CLEAR = CARD_WALL.w - 1.92 - 0.34; // the velvet between the gold strips (hall3d.js cardCabinet), and a bit of air
const APART = 0.1; // from one frame to the next, at the least
const SHELF_Y = 6.5; // the marble the trophies stand on
const OUT = 1.75; // how far off the wall the cards hang
const SIZE = 2048; // the picture they're all in…
const [PW, PH, COLS] = [204, 306, 10]; // …a card's bit of it, and how many across
const PLAQUE = { y: 1560, h: 168 };
const TROPHIES = 14;
const calm = () => document.body.classList.contains('reduce-motion');
const clamp01 = (t) => Math.min(1, Math.max(0, t));
const ease = (t) => ((t = clamp01(t)), t * t * (3 - 2 * t));

/** The cards on the wall: all of them, bar one nobody speaks of (till it's yours). */
export const onShow = () => CARDS.filter((c) => !c.secret || powerups.has(c.id));

/** @param trophies()  goals.js: [{ kind, tier, earned }] */
export function startCardWall({ sound, trophies = () => [] }) {
  const W = world();
  if (!W) return null;
  const root = new THREE.Group();
  root.applyMatrix4(frame(CARD_WALL.x, FLOOR, CARD_WALL.z, ...CARD_WALL.face));
  root.updateMatrixWorld(true);
  const inv = root.matrixWorld.clone().invert();

  const cv = document.createElement('canvas');
  cv.width = cv.height = SIZE;
  const x = cv.getContext('2d', { willReadFrequently: true });
  x.imageSmoothingQuality = 'high'; // (the faces are painted big and drawn small)
  const atlas = new THREE.CanvasTexture(cv);
  atlas.colorSpace = THREE.SRGBColorSpace;
  atlas.anisotropy = 8;
  const add = (mat) => {
    const m = new THREE.Mesh(new THREE.BufferGeometry(), mat);
    root.add(m);
    return m;
  };
  const faces = add(new THREE.MeshStandardMaterial({ map: atlas, emissiveMap: atlas, emissive: 0xffffff, emissiveIntensity: 0.5, roughness: 0.45 }));
  const frames = add(metal(looks()));
  const things = add(metal(looks()));
  let cups = [];
  let slots = []; // [{ card, rank, x, y, s, cell }]
  let sig = null; // what's up there now
  let busy = false;
  let up = false;

  // ---------- 🖌️ ----------
  const models = new Map(); // prop → plain arrays (powerprops.js), made once
  const model = (name) => models.get(name) ?? (models.set(name, makeProp(name)), models.get(name));
  const rims = new Map();
  function rim(rarity, mine) {
    const key = rarity + mine;
    if (!rims.has(key)) {
      const k = new Kit();
      const col = RARITIES[rarity].color;
      const m = mine ? [col, 0.2, 0.95] : [`#${new THREE.Color(col).multiplyScalar(0.22).getHexString()}`, 0.5, 0.75];
      k.add(sweep(plate(TALL.w + 0.03, TALL.h + 0.03, 0.03, 4), [[0.034, -0.02], [0, -0.02], [0, 0.012], [0.006, 0.026], [0.02, 0.022], [0.028, 0.0095]]), m);
      if (mine) {
        const [wx, wy, ww, wh] = TALL.win;
        k.add(sweep(plate(ww + 0.026, wh + 0.026, 0.03, 4), [[0, 0.0095], [0.006, 0.02], [0.018, 0.0095]]), ['#ffbe45', 0.22, 1], [wx, wy, 0]);
      }
      rims.set(key, k.weld());
    }
    return rims.get(key);
  }
  function paint(s) {
    const px = (s.cell % COLS) * PW;
    const py = Math.floor(s.cell / COLS) * PH;
    const { color, name } = RARITIES[s.card.rarity];
    x.save();
    x.beginPath();
    x.rect(px, py, PW, PH);
    x.clip();
    if (s.rank) {
      x.drawImage(paintFace({ card: s.card, rank: s.rank, mine: true, text: textAt(s.card, s.rank) }, true), px, py, PW, PH);
      // the light in the box behind its little thing
      const [wx, wy, ww, wh] = TALL.win;
      const k = PW / TALL.w;
      const cx = px + PW / 2 + wx * k;
      const cy = py + PH / 2 - wy * k;
      const g = x.createRadialGradient(cx, cy, 4, cx, cy, ww * k * 0.72);
      g.addColorStop(0, color);
      g.addColorStop(0.45, `#${new THREE.Color(color).multiplyScalar(0.35).getHexString()}`);
      g.addColorStop(1, '#12060c');
      x.fillStyle = g;
      x.fillRect(cx - (ww * k) / 2, cy - (wh * k) / 2, ww * k, wh * k);
    } else {
      const g = x.createLinearGradient(px, py, px, py + PH);
      g.addColorStop(0, '#35101e');
      g.addColorStop(1, '#17060d');
      x.fillStyle = g;
      x.fillRect(px, py, PW, PH);
      x.textAlign = 'center';
      x.textBaseline = 'middle';
      x.globalAlpha = 0.5;
      x.fillStyle = color;
      x.font = '900 120px Cinzel, Georgia, serif';
      x.fillText('?', px + PW / 2, py + PH * 0.42);
      x.font = '800 19px Inter, system-ui, sans-serif';
      x.fillText(name.toUpperCase(), px + PW / 2, py + PH * 0.76);
    }
    x.restore();
  }
  function plaque() {
    const got = slots.filter((s) => s.rank).length;
    const { y, h } = PLAQUE;
    x.fillStyle = '#1c0a12';
    x.fillRect(0, y, SIZE, h);
    x.strokeStyle = '#d9a441';
    x.lineWidth = 6;
    x.strokeRect(10, y + 10, SIZE - 20, h - 20);
    const g = x.createLinearGradient(0, y + 30, 0, y + h - 30);
    g.addColorStop(0, '#fff0a8');
    g.addColorStop(1, '#ffb01e');
    x.fillStyle = g;
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.font = '900 84px Cinzel, Georgia, serif';
    x.fillText(got ? `THE COLLECTION  ·  ${got} OF ${slots.length}` : 'THE COLLECTION  ·  LEVEL UP TO START IT', SIZE / 2, y + h / 2 + 4, SIZE - 120);
  }

  // ---------- 🔨 ----------
  const job = (fn) => new Promise((res, no) => later(() => { try { res(fn()); } catch (e) { no(e); } }));
  /** Plain arrays, welded: list [{ geo, m (a Matrix4), uv(u, v) }], a few at a time. Says where each one's triangles are. */
  async function weld(list, keys) {
    let n = 0;
    let t = 0;
    for (const { geo } of list) (n += geo.position.length / 3), (t += geo.index.length);
    const out = { index: new Uint32Array(t) };
    const SIZES = { position: 3, normal: 3, color: 3, finish: 4, uv: 2 };
    for (const k of keys) out[k] = new (list[0]?.geo[k]?.constructor ?? Float32Array)(n * SIZES[k]);
    const ranges = [];
    const v = new THREE.Vector3();
    const nm = new THREE.Matrix3();
    let a = 0;
    let b = 0;
    let done = 0;
    for (const { geo, m, uv } of list) {
      const count = geo.position.length / 3;
      if ((done += count) > 25000) (done = count), await job(() => {}); // (breathe)
      nm.getNormalMatrix(m);
      for (let i = 0; i < count; i++) {
        v.fromArray(geo.position, i * 3).applyMatrix4(m).toArray(out.position, (a + i) * 3);
        v.fromArray(geo.normal, i * 3).applyMatrix3(nm).normalize().toArray(out.normal, (a + i) * 3);
        if (uv) out.uv.set(uv(geo.uv[i * 2], geo.uv[i * 2 + 1]), (a + i) * 2);
      }
      for (const k of ['color', 'finish']) if (out[k]) out[k].set(geo[k], a * SIZES[k]);
      for (let i = 0; i < geo.index.length; i++) out.index[b + i] = geo.index[i] + a;
      ranges.push([b, b + geo.index.length]);
      a += count;
      b += geo.index.length;
    }
    return { arrays: out, ranges };
  }
  async function swap(mesh, list, keys) {
    const { arrays, ranges } = await weld(list, keys);
    const g = geometry(arrays);
    if (list.length) g.computeBoundingSphere();
    mesh.geometry.dispose();
    mesh.geometry = g;
    mesh.userData.full = arrays.index.slice();
    mesh.userData.ranges = ranges;
    return mesh;
  }
  const place = (s, dz = 0) => new THREE.Matrix4().makeScale(s.s, s.s, s.s).setPosition(s.x, s.y, OUT + dz);
  const FLAT = (() => {
    const [a, b] = [TALL.w / 2, TALL.h / 2];
    return { position: new Float32Array([-a, -b, 0, a, -b, 0, a, b, 0, -a, b, 0]), normal: new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]), uv: new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), index: new Uint16Array([0, 1, 2, 0, 2, 3]) };
  })();
  const FACE = cardFace(TALL, true);
  const cellUV = (s) => (u, v) => [((s.cell % COLS) + u) * (PW / SIZE), 1 - ((Math.floor(s.cell / COLS) + 1 - v) * PH) / SIZE];

  function lay() {
    const list = onShow();
    const out = [];
    for (const row of ROWS) {
      const cards = list.filter((c) => c.rarity === row.rarity);
      // as tall as they'll go side by side: the whole row, the one nobody speaks of too (or they'd all
      // shrink the day you got it). A frame's this much more than its card, all round
      const [fw, fh] = [TALL.w + 0.03, TALL.h + 0.03];
      const all = CARDS.filter((c) => c.rarity === row.rarity).length;
      const s = Math.min(row.h / fh, (CLEAR - (all - 1) * APART) / (all * fw));
      const gap = Math.min((CLEAR - fw * s) / Math.max(1, cards.length - 1), fw * s * 1.55);
      cards.forEach((card, i) => out.push({ card, rank: powerups.rank(card.id), x: (i - (cards.length - 1) / 2) * gap, y: row.y, s }));
    }
    out.forEach((s, i) => (s.cell = i));
    return out;
  }
  const signature = () => JSON.stringify([powerups.deck()?.owned() ?? {}, trophies().filter((t) => t.earned).length]);

  /** Put it all up (again), a card an idle moment. The old one hangs there till the new one's done. */
  async function hang() {
    if (busy || !powerups.deck()) return;
    busy = true;
    const want = signature();
    const before = new Map(slots.map((s) => [s.cell, `${s.card.id}|${s.rank}`]));
    try {
      await Promise.race([document.fonts?.load?.('900 64px Cinzel').catch(() => {}), new Promise((r) => setTimeout(r, 4000))]);
      const next = lay();
      for (const s of next) {
        if (s.rank) await job(() => model(s.card.prop));
        if (before.get(s.cell) !== `${s.card.id}|${s.rank}`) await job(() => paint(s));
      }
      await job(() => rim('gold', true));
      const mine = next.filter((s) => s.rank);
      await job(() => {
        putBack(true);
        slots = next;
        plaque();
        atlas.needsUpdate = true;
        W.renderer.initTexture(atlas);
      });
      await job(() => {
        const sign = { geo: { ...FLAT }, m: new THREE.Matrix4().makeScale(13 / TALL.w, 1.07 / TALL.h, 1).setPosition(0, 25.6, OUT + 0.2), uv: (u, v) => [u, 1 - (PLAQUE.y + (1 - v) * PLAQUE.h) / SIZE] };
        return swap(faces, [...slots.map((s) => ({ geo: s.rank ? FACE : FLAT, m: place(s), uv: cellUV(s) })), sign], ['position', 'normal', 'uv']);
      });
      await job(() => swap(frames, slots.map((s) => ({ geo: rim(s.card.rarity, !!s.rank), m: place(s) })), ['position', 'normal', 'color', 'finish']));
      await job(() => {
        const e = new THREE.Euler();
        const m = new THREE.Matrix4();
        things.userData.who = mine;
        return swap(
          things,
          mine.map((s) => ({
            geo: model(s.card.prop),
            m: place(s).multiply(m.makeRotationFromEuler(e.set(...(PROPS[s.card.prop].turn ?? [0, 0, 0]))).scale(new THREE.Vector3(REST, REST, REST)).setPosition(TALL.win[0], TALL.win[1], 0.005)),
          })),
          ['position', 'normal', 'color', 'finish']
        );
      });
      await job(putTrophies);
      if (!up) {
        things.visible = mine.length > 0;
        await warm(root);
        W.scene.add(root);
        up = true;
      }
      sig = want;
    } catch (e) {
      sig = want; // (once is enough)
      console.warn('🖼️ the card wall:', e);
    } finally {
      busy = false;
    }
  }
  /** The trophies you've earned, the best of them, welded into a draw per metal. */
  function putTrophies() {
    const BEST = { gold: 0, silver: 1, bronze: 2 };
    const list = trophies().filter((t) => t.earned).sort((a, b) => BEST[a.tier] - BEST[b.tier]).slice(0, TROPHIES);
    const by = new Map();
    list.forEach((t, i) => {
      const g = buildTrophy(t.kind, t.tier);
      // (the best in the middle, and out to the sides)
      const n = Math.ceil(i / 2) * (i % 2 ? -1 : 1);
      g.position.set(n * 1.8, SHELF_Y, 1.5);
      g.scale.setScalar(2.9);
      g.updateMatrixWorld(true);
      g.traverse((o) => {
        if (!o.isMesh || Array.isArray(o.material)) return;
        const c = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(o.matrixWorld);
        for (const k of Object.keys(c.attributes)) if (!['position', 'normal', 'uv'].includes(k)) c.deleteAttribute(k);
        if (!by.has(o.material)) by.set(o.material, []);
        by.get(o.material).push(c);
      });
      g.userData.tree = true;
      later(() => disposeTree(g));
    });
    for (const m of cups) root.remove(m), m.geometry.dispose();
    cups = [];
    for (const [mat, geos] of by) {
      const geo = mergeGeometries(geos, false);
      geos.forEach((g) => g.dispose());
      if (!geo) continue;
      const m = new THREE.Mesh(geo, mat);
      cups.push(m);
      root.add(m);
    }
  }

  // ---------- 👀 taking one down ----------
  let L = null; // the little scene it's shown in, made the first time you're near
  let held = null; // { s, t, back }
  const ready = new Map(); // `id|rank|resting` → { picture, metalwork }
  const metalworks = new Map();
  const from = new THREE.Vector3();
  const to = new THREE.Vector3();
  const qa = new THREE.Quaternion();
  const qb = new THREE.Quaternion();
  const spin = new THREE.Quaternion();
  const UP = new THREE.Vector3(0, 1, 0);
  const stood = new THREE.Vector3();

  function stage() {
    if (L) return;
    const scene = new THREE.Scene();
    scene.environment = W.scene.environment;
    scene.add(new THREE.HemisphereLight(0xfff0e4, 0x3a2030, 0.8));
    const g = new THREE.Group();
    g.scale.setScalar(M);
    scene.add(g);
    const key = new THREE.DirectionalLight(0xffeed2, 2.1);
    key.position.set(0.5, 0.9, 1);
    g.add(key, key.target);
    const card = singleCard();
    g.add(card.g);
    L = { scene, g, card, key, up: false };
    const c = CARDS[0];
    card.dress(c, atlas, geometry(cardFrame(TALL, c.rarity, 1)), geometry(makeProp(c.prop)));
    warm(scene, { target: scene, first: true }).then(() => (L.up = true));
    overHooks.push(draw);
  }
  const keyOf = (s) => `${s.card.id}|${s.rank}|${powerups.resting(s.card.id)}`;
  /** Its full-size face and frame, painted before you've asked (while you're looking at it). */
  function prep(s) {
    const key = keyOf(s);
    if (ready.has(key)) return;
    const o = { picture: null, metalwork: null, thing: null };
    ready.set(key, o);
    if (ready.size > 8) {
      const [old, x0] = [...ready].find(([k]) => k !== key && held?.key !== k) ?? [];
      if (old) x0.picture?.dispose(), x0.thing?.dispose(), ready.delete(old);
    }
    later(() => {
      const t = new THREE.CanvasTexture(paintFace({ card: s.card, rank: s.rank, mine: true, text: textAt(s.card, s.rank), resting: powerups.resting(s.card.id) }, true));
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 8;
      W.renderer.initTexture(t);
      o.picture = t;
    });
    later(() => {
      const k = `${s.card.rarity}|${s.rank}`;
      if (!metalworks.has(k)) metalworks.set(k, geometry(cardFrame(TALL, s.card.rarity, s.rank)));
      o.metalwork = metalworks.get(k);
      o.thing = geometry(model(s.card.prop));
    });
  }
  /** Its place on the wall, empty (it's in front of you) or not. */
  function hook(s, there) {
    const i = slots.indexOf(s);
    const j = things.userData.who?.indexOf(s) ?? -1;
    for (const [mesh, n] of [[faces, i], [frames, i], [things, j]]) {
      const r = mesh.userData.ranges?.[n];
      if (!r) continue;
      const ix = mesh.geometry.index;
      if (there) ix.array.set(mesh.userData.full.subarray(r[0], r[1]), r[0]);
      else ix.array.fill(0, r[0], r[1]);
      ix.needsUpdate = true;
    }
  }
  function take(s) {
    if (!s.rank || held) return;
    stage();
    prep(s); // (it comes off its hook the moment it's painted)
    held = { s, key: keyOf(s), t: 0, up: 0, back: false, on: false };
    stood.copy(W.fp.pos);
  }
  function putBack(now = false) {
    if (!held) return;
    if (now || !held.on) {
      if (held.on) hook(held.s, true);
      held = null;
      return;
    }
    if (held.back) return;
    held.back = true;
    sound.blip(620, 0.05, 'triangle', 0.08);
    sound.blip(410, 0.07, 'triangle', 0.08, 0.06);
  }
  function chime(rarity) {
    sound.blip(1500, 0.02, 'square', 0.04);
    const chord = { bronze: [392, 494], silver: [440, 554, 659], gold: [523, 659, 784, 1047], jackpot: [523, 659, 784, 1047, 1319] }[rarity];
    chord.forEach((f, i) => sound.blip(f, 0.4, 'triangle', 0.08, 0.1 + i * 0.06));
  }

  // ---------- 🎯 ----------
  const o3 = new THREE.Vector3();
  const d3 = new THREE.Vector3();
  function hitSlot(ray) {
    o3.copy(ray.ray.origin).applyMatrix4(inv);
    d3.copy(ray.ray.direction).transformDirection(inv);
    if (d3.z > -0.05 || o3.z < OUT) return null;
    const t = (OUT + 0.1 - o3.z) / d3.z;
    if (t > 62) return null;
    const px = o3.x + d3.x * t;
    const py = o3.y + d3.y * t;
    const s = slots.find((q) => Math.abs(px - q.x) < (TALL.w / 2 + 0.015) * q.s && Math.abs(py - q.y) < (TALL.h / 2 + 0.015) * q.s);
    return s ? { s, distance: t } : null;
  }
  const plain = (s) => s.replace(/[&<>]/g, (c) => `&#${c.charCodeAt(0)};`);
  addProp({
    pick(ray) {
      if (!up || here()) return null;
      if (held) return { distance: 0.01, label: `${held.s.card.emoji} <b>${plain(held.s.card.name)}</b> · click to hang it back up`, use: () => putBack() };
      const h = hitSlot(ray);
      if (!h) return null;
      const { card, rank } = h.s;
      if (!rank) return { distance: h.distance, label: `🖼️ <b>Empty frame</b> · ${RARITIES[card.rarity].name.toLowerCase()}. Level up, and it might not be`, use() { sound.blip(196, 0.12, 'triangle', 0.08); } };
      stage();
      if (h.distance < 45) prep(h.s);
      return { distance: h.distance, label: `${card.emoji} <b>${plain(card.name)}</b> · click to take it down for a look`, use: () => take(h.s) };
    },
  });

  // ---------- 🎬 ----------
  let look = 3;
  frameHooks.push((dt) => {
    if (up) {
      const { x: ex, z: ez } = W.camera.position;
      const far = Math.hypot(ex - CARD_WALL.x, ez - CARD_WALL.z);
      things.visible = far < 85 && !!things.userData.who?.length;
    }
    // (a card you've just kept, a trophy, the console: whatever's changed, it's up there in a few seconds)
    if ((look -= dt) <= 0) {
      look = 3;
      if (!busy && !held && powerups.deck() && !powerups.isOpen() && signature() !== sig) hang();
    }
    if (!held) return;
    if (!held.on) {
      const o = ready.get(held.key);
      if (!L.up || !o?.picture || !o.metalwork) return;
      L.card.dress(held.s.card, o.picture, o.metalwork, o.thing);
      hook(held.s, false);
      held.on = true;
      chime(held.s.card.rarity);
    }
    held.t += dt;
    if (!powerups.isOpen()) TIME.value += dt;
    if (!held.back && (Math.hypot(W.fp.pos.x - stood.x, W.fp.pos.z - stood.z) > 7 || powerups.isOpen())) putBack();
    held.up = clamp01(held.up + (held.back ? -dt : dt) / (calm() ? 0.25 : 0.6));
    if (held.back && held.up <= 0) return putBack(true);
    const { camera } = W;
    const { g } = L.card;
    const { s } = held;
    L.g.position.copy(camera.position);
    L.g.quaternion.copy(camera.quaternion);
    L.g.updateMatrixWorld(true);
    // as big as it fits, right in front of you
    const D = 0.95;
    const see = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) * D * 2;
    const k = Math.min((see * 0.8) / TALL.h, (see * camera.aspect * 0.85) / TALL.w);
    const u = ease(held.up);
    from.set(s.x, s.y, OUT).applyMatrix4(root.matrixWorld);
    L.g.worldToLocal(from);
    to.set(0, 0, -D);
    g.position.lerpVectors(from, to, u);
    g.scale.setScalar(THREE.MathUtils.lerp(s.s / M, k, u));
    qa.copy(L.g.quaternion).invert().multiply(root.quaternion);
    const still = calm() ? 0 : 1;
    qb.setFromAxisAngle(UP, Math.sin(held.t * 0.9) * 0.24 * still).multiply(spin.setFromAxisAngle(d3.set(1, 0, 0), Math.sin(held.t * 0.7) * 0.09 * still));
    g.quaternion.slerpQuaternions(qa, qb, u);
    // (once round on its way: the back's worth a look too)
    if (still) g.quaternion.multiply(spin.setFromAxisAngle(UP, u * Math.PI * 2));
    L.card.pose(held.t, still * u);
  });
  function draw(r, camera) {
    if (!held?.on || !L.up) return;
    r.clearDepth(); // (it's in your face, not behind the slot machines)
    const exp = r.toneMappingExposure;
    const reset = r.info.autoReset;
    const planes = r.clippingPlanes;
    r.toneMappingExposure = 1;
    r.info.autoReset = false;
    r.clippingPlanes = [];
    r.render(L.scene, camera);
    r.toneMappingExposure = exp;
    r.info.autoReset = reset;
    r.clippingPlanes = planes;
  }

  return {
    /** 🧪 casino.collection.state(): what's on the wall */
    state: () => ({ up, busy, framed: slots.filter((s) => s.rank).map((s) => `${s.card.id} ${s.rank}`), empty: slots.filter((s) => !s.rank).length, trophies: cups.length, holding: held?.s.card.id ?? null }),
    /** Take one down (wherever you are): show('shoes'). And back: show() */
    show(id) {
      if (!id) return putBack(), 'back on its hook';
      const s = slots.find((q) => q.card.id === id && q.rank);
      if (!s) return 'that one is not on the wall';
      take(s);
      return s.card.name;
    },
    /** Where to stand for a good look. */
    spot: byCardWall(24),
  };
}
