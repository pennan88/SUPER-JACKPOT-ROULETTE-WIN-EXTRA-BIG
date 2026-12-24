// 🚶 THE PEOPLE WHO COME AND FIND YOU: Dave, your date, Preston and Marco the courier, as real
// people on the casino floor. They come out of wherever they hang about (Dave from the bar, your
// date from the lounge, Preston from the cashier's cage, Marco through the kitchen), walk the
// aisles to wherever you are (a room off the hall too: in through its archway, up to your stool),
// stop where you can see them and talk. What they say is a speech bubble over their head, in the
// casino with them, its tail pointing at whoever's talking. Too close (or looking down at the felt)
// and it slides down into your view, clear of the controls card; behind you and it waits at the edge
// of your view with its tail pointing round at them. When they want an answer the choices are in the
// bubble too: press 1–4 (whoever's asking hears it; two at once and it's the one you're looking at),
// or click the one you mean. Walk off, and the ones who want you come after you.
//
// They're drawn in the hall's scene, like the 👯 friends (others3d.js): world.js draws every scene
// into one depth buffer, so in a room they're right there beside you and from the hall they're
// behind its walls. Everybody's built once while the browser's idle (their shaders compiled in the
// background, their bits merged into a few draws) and kept: nobody's put together, or compiled, on
// the frame they walk up to you.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { animateAvatar, disposeAvatar } from './avatar.js';
import { FLOOR, EYE_H, allWings, doorway, frameHooks, wingAt, world } from './world.js';
import { AV_K, AV_SOLE, pose, knockOver } from './you3d.js';
import { on } from './events.js';
import { paperBoxes } from './paper3d.js';
import { applaud, bystander, carryOn, clapping, headTo, nearest, notice, watching } from './gaze.js';
import { HALL, PIT, PIT_TABLES, ROULETTE, tableChairs, tableDealer } from './floorplan.js';

const TALK = 11; // how far from you they stop to talk (hall units: a bit over a metre)
const ROUND = EYE_H * 0.42; // they walk round you, never nearer than this
const FOLLOW = EYE_H * 2.6; // you've walked off further than this (and stopped): they come after you
const HURRY = EYE_H * 6; // …or this far, and they don't wait for you to stop
const BW = 512; // the speech bubble's canvas: as wide as a bubble…
const BH = 640; // …and tall enough for four answers of three lines each
const CREAM = '#fffaf2';
const FONT = 'Inter, system-ui, sans-serif';
const DZ = 2; // how far in front of your eyes a bubble's drawn (it's always drawn over the room: see place())
const TAU = Math.PI * 2;
const turnOf = (a) => Math.abs(Math.atan2(Math.sin(a), Math.cos(a)));
const idle = (fn) => (window.requestIdleCallback ? requestIdleCallback(fn, { timeout: 4000 }) : setTimeout(fn, 400));
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// 🎡 The pit, behind your roulette table, is roped off (you can't get in). From your spot at the
// table it's most of what you can see past the felt, so that's where they come and talk to you
// from: across the felt, by its far corner. They step over the rope at the middle of the one beside
// your table (floorplan.js PIT.ropes: a column out to the table's corner) on their side.
const ROPE = PIT.ropes.find(([a, b]) => a[0] > 0 && b[1] > a[1] && b[1] > -8) || [[30, -4], [13, -2.2]];
const PIT_X = Math.max(...PIT.columns.map(([x]) => Math.abs(x)));
const PIT_Z = Math.min(...PIT.columns.map(([, z]) => z));
/** In the pit (roped off), behind the roulette table? */
function inPit(x, z) {
  const ax = Math.abs(x);
  if (ax >= PIT_X || z <= PIT_Z) return false;
  const [[x1, z1], [x0, z0]] = ROPE;
  // along the rope beside your table, or (nearer the middle) behind the table's far end
  const edge = ax >= x0 ? z0 + ((ax - x0) / (x1 - x0)) * (z1 - z0) : ROULETTE.rect[1] - ROULETTE.rect[3];
  return z < edge;
}
const GATE_X = (ROPE[0][0] + ROPE[1][0]) / 2;
const GATE_Z = (ROPE[0][1] + ROPE[1][1]) / 2;
// round the roulette table they can stand right at its rail (and by its chairs), not a step off like
// everywhere else: from your spot at the near end that's all of the table you can see round
const RAIL = 1.4;
const BY_CHAIR = 1.2;
// the tall things in the pit a person gets lost behind (the roulette table's big red chairs, its
// croupier, the marble columns, the pit tables' chairs and dealers, the pit boss): [x, z, how near
// your line of sight has to pass to hide them]
const SCREENS = [
  ...ROULETTE.chairs.map(([x, z]) => [x, z, 3.4]),
  [...ROULETTE.croupier, 2.8],
  ...PIT.columns.map(([x, z]) => [x, z, PIT.column + 1.6]),
  [...PIT.boss, 2.6],
  ...PIT_TABLES.flatMap((t) => [...tableChairs(t), tableDealer(t)].map(([x, z]) => [x, z, 3])),
];

/**
 * Fewer draws: in every group, the meshes that share a material become one mesh. The parts that
 * move (legs, arms, head) are groups, so they still move. Hidden bits (an emote's thumb) and
 * anything in `keep` stay as they are.
 */
export function bake(root, keep = []) {
  const groups = [];
  root.traverse((o) => o.children.length && groups.push(o));
  for (const g of groups) {
    const by = new Map();
    for (const m of g.children) {
      if (!m.isMesh || m.isInstancedMesh || m.isSkinnedMesh || m.children.length || !m.visible || keep.includes(m) || Array.isArray(m.material)) continue;
      m.updateMatrix();
      if (m.matrix.determinant() <= 0) continue; // (a mirrored part would come out inside out)
      const geo = m.geometry;
      const key = [m.material.uuid, !!geo.index, ...Object.keys(geo.attributes).sort()].join('|');
      if (!by.has(key)) by.set(key, []);
      by.get(key).push(m);
    }
    for (const list of by.values()) {
      if (list.length < 2) continue;
      const geos = list.map((m) => m.geometry.clone().applyMatrix4(m.matrix));
      let merged = null;
      try {
        merged = mergeGeometries(geos, false);
      } catch {
        merged = null;
      }
      geos.forEach((x) => x.dispose());
      if (!merged) continue;
      const one = new THREE.Mesh(merged, list[0].material);
      for (const m of list) {
        g.remove(m);
        m.geometry.dispose();
      }
      g.add(one);
    }
  }
  return root;
}

// a speech bubble's words, broken into lines that fit
function wrap(g, text, max) {
  const lines = [];
  let line = '';
  for (const w of String(text).split(/\s+/)) {
    const t = line ? line + ' ' + w : w;
    if (!line || g.measureText(t).width <= max) line = t;
    else {
      lines.push(line);
      line = w;
    }
  }
  if (line) lines.push(line);
  return lines;
}
function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.roundRect(x, y, w, h, r);
}

/**
 * @param route(p, q)  the way across the hall's floor (main.js floorRoute: waypoints ending at q)
 * @param blocked()    something has you that nobody follows you into (the show, the heist, the
 *                     dream, the morning after): whoever's with you steps away for now
 */
export function startPeople({ route, blocked = () => false }) {
  const W = world();
  const crowd = [];
  const CHEERS = ['wave', 'wave', 'thumbsup', 'flex', 'dab'];
  const me = new THREE.Vector3(); // where you are (on the floor)
  const lastMe = new THREE.Vector3();
  const fwd = new THREE.Vector3();
  const v = new THREE.Vector3();
  let still = 0; // how long you've stood still
  let aimed = null; // { person, row } what the crosshair was on, a moment ago
  let aimedAt = 0;

  // ---------- where you are, and a spot beside you ----------
  /** You: your eyes if a game has you (sat at its stool), where you're stood if not. */
  function youAt(out) {
    const sat = allWings().some((w) => w.seat > 0.5);
    const p = sat ? W.camera.position : W.fp.pos;
    return out.set(p.x, 0, p.z);
  }
  /** Which way you're looking, round the floor (0: +z). */
  function lookYaw() {
    W.camera.getWorldDirection(fwd);
    return Math.atan2(fwd.x, fwd.z);
  }
  // how much nearer than a step off they'll stand to something in the hall (the roulette table's rail)
  const slackOf = new WeakMap();
  function slack(c) {
    let s = slackOf.get(c);
    if (s !== undefined) return s;
    const R = ROULETTE.rect;
    if (c.rect && c.rect[0] === R[0] && c.rect[1] === R[1] && c.rect[2] === R[2] && c.rect[3] === R[3]) s = RAIL;
    else if (c.circle && ROULETTE.chairs.some(([x, z]) => c.circle[0] === x && c.circle[1] === z)) s = BY_CHAIR;
    else s = 0;
    slackOf.set(c, s);
    return s;
  }
  function hits(list, x, z, r, hall = false) {
    for (const c of list) {
      const m = hall ? r - slack(c) : r;
      if (c.circle) {
        const [cx, cz, cr] = c.circle;
        if (Math.hypot(x - cx, z - cz) < cr + m) return true;
      } else if (c.rect) {
        const [cx, cz, hw, hd] = c.rect;
        if (Math.abs(x - cx) < hw + m && Math.abs(z - cz) < hd + m) return true;
      }
    }
    return false;
  }
  /** Somewhere a person can stand: in the same room as you (or the hall), clear of the furniture and everyone else. */
  function clearAt(x, z, w, self) {
    if (wingAt(v.set(x, 0, z)) !== w) return false;
    if (w) {
      const b = w.box;
      if (x < b.min.x + 3 || x > b.max.x - 3 || z < b.min.z + 3 || z > b.max.z - 3) return false;
      if (hits(w.colliders || [], x, z, 2.6)) return false;
    } else {
      if (x < HALL.x0 + 4 || x > HALL.x1 - 4 || z < HALL.z0 + 4 || z > HALL.z1 - 4) return false;
      if (hits(W.fp.colliders, x, z, 2.8, true) || hits(W.fp.extra?.() || [], x, z, 2.8)) return false;
    }
    for (const o of crowd) {
      if (o === self || o.state === 'away' || o.state === 'go') continue;
      const at = o.spot || o.holder.position;
      if (Math.hypot(at.x - x, at.z - z) < 8) return false;
    }
    return true;
  }
  /** Where a point is in your view (-1…1 each way), or null if it's behind you. */
  const nv = new THREE.Vector3();
  function ndc(x, y, z) {
    const cam = W.camera;
    nv.set(x, y, z).applyMatrix4(cam.matrixWorldInverse);
    if (nv.z > -1) return null;
    return nv.applyMatrix4(cam.projectionMatrix);
  }
  /** Would something tall in the pit (a chair's big red back, a column…) be between you and (x, z)? */
  function behind(x, z) {
    const dx = x - me.x;
    const dz = z - me.z;
    const d2 = dx * dx + dz * dz || 1;
    for (const [cx, cz, r] of SCREENS) {
      const u = ((cx - me.x) * dx + (cz - me.z) * dz) / d2;
      if (u > 0.05 && u < 0.95 && Math.hypot(me.x + dx * u - cx, me.z + dz * u - cz) < r) return true;
    }
    return false;
  }
  /** Is (x, y) in your view (-1…1 each way) under the HUD (the controls card, the numbers so far…)? */
  function underHud(x, y) {
    const px = view.cl + ((x + 1) / 2) * view.cw;
    const py = view.ct + ((1 - y) / 2) * view.ch;
    return view.avoid.some((a) => px > a[0] - 20 && px < a[2] + 20 && py > a[1] - 20 && py < a[3] + 20);
  }
  /** Where their chest is in your view, and if you can actually see it: in the middle of the view, not
   *  out at its rim, not under the HUD, not behind a chair. */
  function inSight(x, z, p, w) {
    W.camera.updateMatrixWorld();
    measure(performance.now() / 1000);
    const c = ndc(x, FLOOR + (AV_SOLE + (p.spec.top ?? 2.5)) * p.k * 0.6, z);
    return !!c && Math.abs(c.x) <= 0.8 && c.y > -0.8 && c.y < 0.85 && !underHud(c.x, c.y) && (w || !behind(x, z));
  }
  /**
   * A spot to talk to you from, where you can see them (in the camera's view, not just the way
   * you're facing): round you (a step away if there's room, further off if that's where your eyes
   * are: at the roulette table that's across the felt, by its far corner), clear of the furniture,
   * not slap in front of the game, and if it's all the same, on the side they're coming from.
   * Nowhere in view at all: as near your view as it gets (their bubble waits at the edge of it).
   */
  function spotNear(self) {
    youAt(me);
    (self.spotFrom ??= new THREE.Vector3()).copy(me);
    W.camera.updateMatrixWorld(); // (your view as it is now, not as it was drawn last)
    measure(performance.now() / 1000);
    const w = wingAt(me);
    const look = lookYaw();
    const p = self.holder.position;
    const from = Math.atan2(p.x - me.x, p.z - me.z);
    const tall = (AV_SOLE + (self.spec.top ?? 2.5)) * self.k; // soles to the top of their head
    const y0 = FLOOR;
    let best = null;
    let bestS = Infinity;
    for (const r of [TALK - 2, TALK, TALK + 4, TALK + 9, TALK + 15, TALK + 18, TALK + 21]) {
      for (let i = 0; i < 36; i++) {
        const a = look + (i / 36) * TAU;
        const x = me.x + Math.sin(a) * r;
        const z = me.z + Math.cos(a) * r;
        // (the cheap sums first: the furniture's only looked at for a spot that'd be better)
        let s = Math.abs(r - TALK) * 0.6 + turnOf(a - from) * 0.3;
        const chest = ndc(x, y0 + tall * 0.6, z);
        const ax = chest ? Math.abs(chest.x) : 9;
        const ay = chest ? chest.y : 9;
        if (ax > 1 || ay < -1 || ay > 1) s += 60 + turnOf(a - look) * 8;
        else {
          // the rim of your view's no good either: that's where the chairs, the ropes and the
          // screen's edge hide them (only if there's nowhere properly in view)
          const rim = Math.max(ax - 0.75, -0.75 - ay, ay - 0.78);
          if (rim > 0) s += 30 + rim * 40;
          if (ax < 0.3) s += (0.3 - ax) * 25; // (not stood in front of what you're playing)
          if (ax > 0.55) s += (Math.min(ax, 0.75) - 0.55) * 30; // (nor out towards the edge of your view)
          if (underHud(chest.x, chest.y)) s += 25; // (nor where the HUD's over them)
          const head = ndc(x, y0 + tall, z);
          if (!head || head.y > 0.92) s += 3; // their face too, if it's all the same
        }
        if (s < bestS && !w && behind(x, z)) s += 25; // (not tucked in behind a chair or a column)
        if (s >= bestS || !clearAt(x, z, w, self)) continue;
        best = [x, z];
        bestS = s;
      }
    }
    if (best) return new THREE.Vector3(best[0], 0, best[1]);
    return new THREE.Vector3(me.x + Math.sin(look + 0.7) * TALK, 0, me.z + Math.cos(look + 0.7) * TALK);
  }
  /** Across the hall from a to b, into the pit (or out of it) over the rope on the inside one's side. */
  function walk(a, b) {
    const ia = inPit(a.x, a.z);
    const ib = inPit(b.x, b.z);
    if (ia === ib) return route(a, b);
    const s = Math.sign((ib ? b : a).x) || 1;
    const out = new THREE.Vector3(s * GATE_X, 0, GATE_Z + 4.5);
    const inn = new THREE.Vector3(s * GATE_X, 0, GATE_Z - 4.5);
    // (the step over is straight across: the floor's way-finder would look all round the hall for a way through)
    return ib ? [...route(a, out), inn, ...route(inn, b)] : [...route(a, inn), out, ...route(out, b)];
  }
  /** The way from a to b: out of the room a's in, down the aisles, in through b's archway. */
  function pathTo(a, b) {
    const ra = wingAt(a);
    const rb = wingAt(b);
    if (ra && ra === rb) return [b.clone()];
    const out = [];
    let p = a;
    if (ra) {
      out.push(doorway(ra, 6), doorway(ra, -10));
      p = doorway(ra, -10);
    }
    const q = rb ? doorway(rb, -10) : b;
    out.push(...walk(p, q));
    if (rb) out.push(doorway(rb, 0), doorway(rb, 4), b.clone());
    else if (!out.length) out.push(b.clone());
    return out;
  }

  // ---------- the speech bubble ----------
  function makeBubble(p) {
    const c = document.createElement('canvas');
    c.width = BW;
    c.height = BH;
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    // solid (the corners cut out with alphaTest), and drawn over whatever's there (AlwaysDepth), a
    // hand's breadth from your eyes: it writes that depth, so the room you're in (drawn after the
    // hall) can't paint over it either
    const s = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: tex, alphaTest: 0.5, transparent: false, toneMapped: false, fog: false, depthFunc: THREE.AlwaysDepth })
    );
    s.visible = false;
    s.renderOrder = 3;
    W.scene.add(s);
    // the tail: a triangle from the bubble to whoever's talking (their colour round a cream middle),
    // moved every frame, as the bubble does
    const tg = new THREE.BufferGeometry();
    tg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(18), 3));
    const col = new Float32Array(18);
    const edge = new THREE.Color(p.color);
    const mid = new THREE.Color(CREAM);
    for (let i = 0; i < 6; i++) (i < 3 ? edge : mid).toArray(col, i * 3);
    tg.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const tail = new THREE.Mesh(
      tg,
      new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, toneMapped: false, fog: false, depthFunc: THREE.AlwaysDepth })
    );
    tail.frustumCulled = false;
    tail.matrixAutoUpdate = false;
    tail.renderOrder = 2; // (under the bubble: its base tucks in under the edge)
    tail.visible = false;
    W.scene.add(tail);
    return { c, g: c.getContext('2d'), tex, s, tail, text: null, choices: null, until: 0, rows: [], box: null, hover: -1, keys: false, pop: 1, fresh: true, at: null, off: 0 };
  }
  /** Everything in the bubble, at a size: where it all goes, and how tall that makes it. */
  function lay(g, b, k) {
    const L = { k, PAD: 20 * k, size: Math.round(30 * k), csize: Math.round(24 * k), RH: 30 * k, nameH: 30 * k };
    L.LH = L.size + 5 * k;
    const WD = BW - 8;
    g.font = `800 ${L.size}px ${FONT}`;
    L.lines = wrap(g, b.text, WD - L.PAD * 2);
    g.font = `700 ${L.csize}px ${FONT}`;
    L.rows = (b.choices || []).map((c) => wrap(g, c.label, WD - L.PAD * 2 - 50 * k));
    L.h = L.PAD + L.nameH + L.lines.length * L.LH + L.PAD * 0.7;
    if (L.rows.length) L.h += 4 * k + L.rows.reduce((s, r) => s + r.length * L.RH + 16 * k + 8 * k, 0) + 26 * k;
    return L;
  }
  function paint(p) {
    const b = p.bubble;
    const g = b.g;
    g.clearRect(0, 0, BW, BH);
    b.rows = [];
    b.box = null;
    if (!b.text) return void (b.tex.needsUpdate = true);
    // a long speech (or a lot to say back) gets a smaller voice, so it all fits: nothing's cut off
    let L = null;
    for (const k of [1, 0.9, 0.8, 0.72, 0.64, 0.56, 0.5]) if ((L = lay(g, b, k)).h <= BH - 8) break;
    const { k, PAD, size, csize, RH, LH, nameH, lines, rows } = L;
    const WD = BW - 8;
    const h = Math.min(L.h, BH - 8);
    const x0 = 4;
    const y0 = 4;
    g.fillStyle = CREAM;
    roundRect(g, x0, y0, WD, h, 26);
    g.fill();
    g.lineWidth = 6;
    g.strokeStyle = p.color;
    roundRect(g, x0 + 3, y0 + 3, WD - 6, h - 6, 24);
    g.stroke();
    // who it is
    g.textBaseline = 'alphabetic';
    g.textAlign = 'left';
    g.font = `800 ${Math.round(22 * k)}px ${FONT}`;
    g.fillStyle = p.color;
    g.fillText(`${p.emoji} ${p.name}`, x0 + PAD, y0 + PAD + 16 * k, WD - PAD * 2);
    // what they said
    g.textAlign = 'center';
    g.font = `800 ${size}px ${FONT}`;
    g.fillStyle = '#1a1020';
    lines.forEach((l, i) => g.fillText(l, BW / 2, y0 + PAD + nameH + LH * i + size - 4 * k, WD - PAD * 2));
    // and what you can say back (the numbers in their colour when 1–4 is theirs, grey when it's
    // somebody else's who's asking too)
    let y = y0 + PAD + nameH + lines.length * LH + 4 * k;
    rows.forEach((r, i) => {
      const rh = r.length * RH + 16 * k;
      g.fillStyle = b.hover === i ? '#ffd23f' : '#efe7fb';
      roundRect(g, x0 + PAD - 8, y, WD - PAD * 2 + 16, rh, 14);
      g.fill();
      g.fillStyle = b.keys ? p.color : '#a89cb8';
      g.beginPath();
      g.arc(x0 + PAD + 14 * k, y + rh / 2, 16 * k, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#ffffff';
      g.font = `800 ${Math.round(22 * k)}px ${FONT}`;
      g.textAlign = 'center';
      g.fillText(String(i + 1), x0 + PAD + 14 * k, y + rh / 2 + 8 * k);
      g.fillStyle = '#1a1020';
      g.font = `700 ${csize}px ${FONT}`;
      g.textAlign = 'left';
      r.forEach((l, j) => g.fillText(l, x0 + PAD + 40 * k, y + 8 * k + RH * j + 22 * k));
      b.rows.push([y, y + rh]);
      y += rh + 8 * k;
    });
    if (rows.length) {
      const n = rows.length;
      g.textAlign = 'center';
      g.font = `700 ${Math.round(18 * k)}px ${FONT}`;
      g.fillStyle = '#7a6c8a';
      g.fillText(b.keys ? `press ${n > 1 ? `1–${n}` : '1'} · or click one` : 'look at me to answer', BW / 2, y + 16 * k, WD - PAD * 2);
    }
    b.box = [x0, y0, x0 + WD, y0 + h];
    b.s.center.set(0.5, 1 - (y0 + h / 2) / BH); // (the sprite's placed by the bubble's middle)
    b.tex.needsUpdate = true;
  }
  function setHover(p, row) {
    const b = p.bubble;
    if (b.hover === row) return;
    b.hover = row;
    if (b.choices) paint(p);
  }

  // ---------- a person ----------
  function ensureBuilt(p) {
    if (!p.stale && p.a) return p.a;
    if (p.a) {
      (p.spec.dispose || disposeAvatar)(p.a); // (still in there: the holder's what's being compiled)
      p.holder.remove(p.a.root);
    }
    const a = p.make();
    a.root.scale.setScalar(p.k); // (as big as everybody else: the bubble, the floor and the punches already count on it)
    a.root.position.set(0, 0, 0);
    a.root.rotation.set(0, 0, 0);
    // (no shadows: four more people would be a hundred more draws into the shadow map)
    a.root.traverse((o) => o.isMesh && (o.castShadow = o.receiveShadow = false));
    bake(a.root, p.spec.keep?.(a) || []);
    p.holder.add(a.root);
    p.a = a;
    p.stale = false;
    p.spec.built?.(a, p);
    warm(p);
    return a;
  }
  // their shaders, compiled in the background with the hall's lights, as they'll be drawn (done at
  // the top of a frame, like world.js warm(): an empty render first sets the renderer up the
  // hall's way, no room's clipping planes left over from the last frame)
  const toWarm = [];
  const blank = new THREE.Scene();
  const warm = (p) => toWarm.includes(p) || toWarm.push(p);
  function warmOne() {
    const p = toWarm.shift();
    const r = W.renderer;
    if (!p?.a || !r.compileAsync) return;
    const b = p.bubble;
    const shown = p.holder.visible;
    const said = b.s.visible;
    const tailed = b.tail.visible;
    p.holder.visible = b.s.visible = b.tail.visible = true;
    try {
      r.clippingPlanes = [];
      r.render(blank, W.camera);
      r.compileAsync(p.holder, W.camera, W.scene).catch(() => {});
      r.compileAsync(b.s, W.camera, W.scene).catch(() => {});
      r.compileAsync(b.tail, W.camera, W.scene).catch(() => {});
    } catch {
      // (it'll compile when it's first drawn, then)
    } finally {
      p.holder.visible = shown;
      b.s.visible = said;
      b.tail.visible = tailed;
    }
  }

  function hide(p) {
    p.holder.visible = false;
    p.holder.rotation.x = 0;
    p.ko = null;
    p.spot = null;
    p.path = [];
    p.bubble.text = null;
    p.bubble.s.visible = p.bubble.tail.visible = false;
    dropAsk(p);
  }
  function dropAsk(p) {
    if (!p.ask) return;
    p.ask = null;
    p.bubble.choices = null;
  }
  // nobody answered in time (the clock only really runs while you can see the question)
  function expire(p) {
    const a = p.ask;
    p.ask = null;
    p.bubble.choices = null;
    p.bubble.until = 0;
    paint(p);
    a.onTimeout?.();
  }
  function setPath(p, spot, again = false) {
    p.spot = spot;
    p.path = pathTo(p.holder.position, spot);
    p.i = 0;
    p.walkT = 0;
    p.again = again; // (already had their second look round for a better spot)
  }
  function turnTo(p, want, rate, dt) {
    const h = p.holder;
    let turn = want - h.rotation.y;
    turn = Math.atan2(Math.sin(turn), Math.cos(turn));
    h.rotation.y += turn * (1 - Math.exp(-dt * rate));
  }
  /** Would (x, z) be out through a wall, or into the furniture, when (from.x, from.z) isn't? (to: where
   *  they're off to. Out of the room? Then it's the door they're in, not a wall.) */
  function intoThings(from, x, z, to) {
    const w = wingAt(from);
    const b = w ? w.box : { min: { x: HALL.x0, z: HALL.z0 }, max: { x: HALL.x1, z: HALL.z1 } };
    const within = (px, pz) => px > b.min.x + 1 && px < b.max.x - 1 && pz > b.min.z + 1 && pz < b.max.z - 1;
    if (within(from.x, from.z) && within(to.x, to.z) && !within(x, z)) return true;
    const things = w ? w.colliders || [] : W.fp.colliders;
    return hits(things, x, z, 1.5, !w) && !hits(things, from.x, from.z, 1.5, !w);
  }
  /**
   * Which way to put their next foot: straight on (to q; dx, dz: one long), or, with you in the way, round
   * you at arm's length. (They're as tall as you: straight through is a face full of Dave.)
   */
  let berth = ROUND; // (more, when you're not altogether steady: api.berth)
  const heading = { x: 0, z: 0 };
  function roundYou(p, q, dx, dz, far) {
    const pos = p.holder.position;
    const rx = pos.x - me.x;
    const rz = pos.z - me.z;
    const r = Math.hypot(rx, rz);
    heading.x = dx;
    heading.z = dz;
    if (r > berth || r < 0.01 || dx * rx + dz * rz >= 0) {
      if (r > berth + 1) p.side = p.turns = 0; // (well clear: next time they pick a side afresh)
      return heading;
    }
    p.side ||= dz * rx - dx * rz >= 0 ? 1 : -1; // the short way round, and they stick to it
    for (; p.turns < 2; p.turns++, p.side = -p.side) {
      const x = (-rz / r) * p.side;
      const z = (rx / r) * p.side;
      if (intoThings(pos, pos.x + x * far, pos.z + z * far, q)) continue; // (a wall that side: the other way, then)
      heading.x = x;
      heading.z = z;
      break;
    }
    return heading; // (hemmed in both ways: straight on after all, nobody waits forever for Dave)
  }
  // a little way along the path; false once they're there
  function advance(p, dt) {
    const pos = p.holder.position;
    const far = p.state !== 'go' && Math.hypot(pos.x - me.x, pos.z - me.z) > HURRY;
    let left = p.speed * (far ? 1.7 : 1) * dt;
    while (left > 0 && p.i < p.path.length) {
      const q = p.path[p.i];
      const dx = q.x - pos.x;
      const dz = q.z - pos.z;
      const d = Math.hypot(dx, dz);
      // (you're stood on the very spot they were making for, a doorway say: near enough, on to the next)
      if (Math.hypot(q.x - me.x, q.z - me.z) < berth && Math.hypot(pos.x - me.x, pos.z - me.z) < berth + 0.5) {
        p.i++;
        continue;
      }
      if (d <= left) {
        pos.x = q.x;
        pos.z = q.z;
        left -= d;
        p.i++;
      } else {
        const go = roundYou(p, q, dx / d, dz / d, left);
        pos.x += go.x * left;
        pos.z += go.z * left;
        turnTo(p, Math.atan2(go.x, go.z), 9, dt);
        left = 0;
      }
    }
    return p.i < p.path.length;
  }
  function arrive(p) {
    if (p.state === 'go') {
      hide(p);
      p.state = 'away';
      const f = p.after;
      p.after = null;
      return f?.();
    }
    // there, and you can't see them (your view's moved since they set off, or a chair's in the way):
    // one more look round, and over to where you can
    const pos = p.holder.position;
    if (!p.again && !inSight(pos.x, pos.z, p, wingAt(pos))) {
      const s = spotNear(p);
      if (Math.hypot(s.x - pos.x, s.z - pos.z) > 4) {
        p.state = 'move';
        setPath(p, s, true);
        return;
      }
    }
    p.state = 'stand';
    const f = p.then;
    p.then = null;
    f?.();
  }
  function vanish(p) {
    if (p.state === 'away') return;
    const after = p.after;
    hide(p);
    p.state = 'away';
    p.then = p.after = null;
    p.spec.onGone?.();
    after?.();
  }

  function step(p, dt, t) {
    const h = p.holder;
    const pos = h.position;
    let walking = false;
    const eyes = watching(p.eyes, dt, t);
    if (eyes > 0.3 && p.state !== 'stand' && !p.ko) {
      // 👀 (the lights have gone down for you: they'll walk on in a moment)
      turnTo(p, Math.atan2(W.camera.position.x - pos.x, W.camera.position.z - pos.z), 5, dt);
    } else if (p.state === 'come' || p.state === 'move' || p.state === 'go') {
      p.walkT += dt;
      // you've moved off since they set out: they head for where you are now
      // (a second apart, and never two of them in the same frame: finding a way across the floor costs)
      if (p.state !== 'go' && (p.retarget -= dt) <= 0) {
        p.retarget = 1 + p.lag;
        if (p.spot && p.spotFrom && Math.hypot(p.spotFrom.x - me.x, p.spotFrom.z - me.z) > TALK * 1.4) setPath(p, spotNear(p));
      }
      // stuck behind something for ages: they squeeze through (nobody waits forever for Dave)
      if (p.walkT > 45 && p.path.length) {
        const end = p.path[p.path.length - 1];
        pos.x = end.x;
        pos.z = end.z;
        p.i = p.path.length;
      }
      // (flat on their back, nobody's walking anywhere)
      if (p.ko?.kind !== 'shot') {
        walking = advance(p, dt);
        if (!walking) arrive(p);
      }
    }
    if (p.state === 'away') return;
    if (p.state === 'stand') {
      // (how far you've gone from where you were when they picked their spot: that spot can be
      // across the table from you, so how far they are from you doesn't say if you've moved)
      const d = Math.hypot(pos.x - me.x, pos.z - me.z);
      const moved = p.spotFrom ? Math.hypot(p.spotFrom.x - me.x, p.spotFrom.z - me.z) : d;
      if (p.spec.follow?.() && (d > HURRY || moved > HURRY * 0.6 || (moved > FOLLOW * 0.6 && still > 0.8 + p.lag))) {
        p.state = 'move';
        setPath(p, spotNear(p));
        p.retarget = 1 + p.lag;
      } else {
        const cam = W.camera.position;
        turnTo(p, Math.atan2(cam.x - pos.x, cam.z - pos.z), 5, dt);
      }
    }
    pos.y = FLOOR + AV_SOLE * p.k;
    if (walking) p.phase += dt * (3 + p.speed * 0.16);
    const a = p.a;
    if (p.spec.animate) p.spec.animate(a, dt, t, { walking, phase: p.phase, emote: p.emote && t < p.emoteUntil ? p.emote : null, person: p });
    else if (walking) pose(a, t, { walk: 1, phase: p.phase });
    else {
      a.legs[0].rotation.x = a.legs[1].rotation.x = 0;
      animateAvatar(a, t, { emote: p.emote && t < p.emoteUntil ? p.emote : null });
    }
    // (not a head that's busy: somebody dabbing's looking at their elbow)
    if (eyes > 0 && !(t < p.emoteUntil && /dab|flex|facepalm/.test(p.emote))) headTo(a, Math.atan2(W.camera.position.x - pos.x, W.camera.position.z - pos.z) - h.rotation.y, eyes);
    if (p.eyes.clap > 0) clapping(a, t, p.eyes.clap);
    p.spec.tick?.(a, dt, t, p);
    // 💥 punched: a wobble. Shot: flat on their back a moment
    if (p.ko) {
      const ko = p.ko;
      ko.t += dt;
      const fall = ko.kind === 'shot' ? Math.min(1, ko.t * 4) * THREE.MathUtils.clamp((3.4 - ko.t) * 3, 0, 1) : 0;
      knockOver(h, fall, ko.kind === 'punch' ? Math.sin(ko.t * 30) * Math.max(0, 0.5 - ko.t) : 0, p.k);
      if (ko.t > (ko.kind === 'shot' ? 3.6 : 0.6)) {
        p.ko = null;
        h.rotation.x = 0;
      }
    }
    // the bubble over their head (in the room with you: not through a wall)
    const b = p.bubble;
    if (b.text && t > b.until) {
      b.text = null;
      paint(p);
    }
    const dist = Math.hypot(pos.x - me.x, pos.z - me.z);
    b.s.visible = !!b.text && !!b.box && dist < 110 && (dist < TALK * 2 || wingAt(pos) === wingAt(me));
    if (b.s.visible) {
      b.pop = Math.min(1, b.pop + dt * 7);
      place(p, dt);
    } else {
      b.tail.visible = false;
      b.fresh = true;
    }
    // a question nobody answers: the clock runs while you can see it (and slowly while you can't)
    if (p.ask && (p.ask.left -= b.s.visible ? dt : dt * 0.25) <= 0) expire(p);
  }

  // ---------- where the bubble goes on your screen ----------
  // Over their head if that's in your view. If it isn't (they're close, or you're looking down at
  // the felt), over the highest bit of them you can see, or beside it, and never off the top of the
  // view or under the controls card. Behind you: at the edge of your view on their side, its tail
  // pointing round at them. Worked out in screen pixels, then put DZ in front of your eyes, the size
  // that makes it that big on screen.
  const view = { at: -9, cl: 0, ct: 0, cw: 1, ch: 1, l: 0, t: 0, r: 1, b: 1, avoid: [] };
  const taken = []; // the bubbles already placed this frame (two talking at once don't overlap)
  function measure(t) {
    if (t - view.at < 0.5) return; // (a couple of times a second: the layout barely moves)
    view.at = t;
    const c = W.renderer.domElement.getBoundingClientRect();
    view.cl = c.left;
    view.ct = c.top;
    view.cw = c.width || 1;
    view.ch = c.height || 1;
    view.l = Math.max(c.left, 0) + 10;
    view.t = Math.max(c.top, 0) + 10;
    view.r = Math.min(c.right, innerWidth) - 10;
    view.b = Math.min(c.bottom, innerHeight) - 10;
    view.avoid = paperBoxes().filter(([l, t, r, b]) => b > view.t && t < view.b && r > view.l && l < view.r);
  }
  const sv = new THREE.Vector3();
  /** A point in the hall → where it is on your screen (px): { x, y, front } */
  function onScreen(x, y, z, out) {
    sv.set(x, y, z).applyMatrix4(W.camera.matrixWorldInverse);
    sv.toArray(out.cs);
    out.front = sv.z < -0.5;
    sv.applyMatrix4(W.camera.projectionMatrix);
    out.x = view.cl + ((sv.x + 1) / 2) * view.cw;
    out.y = view.ct + ((1 - sv.y) / 2) * view.ch;
    return out;
  }
  /** A spot on your screen (px) → the point DZ·k in front of your eyes that's drawn there. */
  function fromScreen(x, y, k, out) {
    out.set(((x - view.cl) / view.cw) * 2 - 1, 1 - ((y - view.ct) / view.ch) * 2, 0.5).applyMatrix4(W.camera.projectionMatrixInverse);
    return out.multiplyScalar((-DZ * k) / out.z).applyMatrix4(W.camera.matrixWorld);
  }
  const overlap = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
  /** A bubble (its middle at cx, cy; bw × bh) moved as little as it takes to come out from under every
   *  one of rects and stay in your view; if there's no such spot, wherever the least of it is covered. */
  function dodge(cx, cy, bw, bh, rects) {
    const { l, t, r, b: bot } = view;
    const fits = (x, y) => x - bw / 2 >= l - 1 && x + bw / 2 <= r + 1 && y - bh / 2 >= t - 1 && y + bh / 2 <= bot + 1;
    const under = (x, y) => {
      let s = 0;
      for (const a of rects) {
        const w = Math.min(x + bw / 2, a[2]) - Math.max(x - bw / 2, a[0]);
        const h = Math.min(y + bh / 2, a[3]) - Math.max(y - bh / 2, a[1]);
        if (w > 0 && h > 0) s += w * h;
      }
      return s;
    };
    let best = [cx, cy];
    let bestC = under(cx, cy);
    let bestD = 0;
    const been = new Set();
    // (out from under one thing can be in under the next: up to three moves, each the nearest way out)
    let ring = bestC ? [best] : [];
    for (let n = 0; n < 3 && ring.length; n++) {
      const next = [];
      for (const [x, y] of ring) {
        const mine = [x - bw / 2, y - bh / 2, x + bw / 2, y + bh / 2];
        for (const a of rects) {
          if (!overlap(mine, a)) continue;
          for (const o of [[x, a[3] + 6 + bh / 2], [a[0] - 6 - bw / 2, y], [a[2] + 6 + bw / 2, y], [x, a[1] - 6 - bh / 2]]) {
            const key = Math.round(o[0]) + ',' + Math.round(o[1]);
            if (been.has(key) || !fits(o[0], o[1])) continue;
            been.add(key);
            const c = under(o[0], o[1]);
            const d = Math.hypot(o[0] - cx, o[1] - cy);
            if (c < bestC - 1 || (c <= bestC + 1 && d < bestD)) [best, bestC, bestD] = [o, c, d];
            if (c && next.length < 48) next.push(o);
          }
        }
      }
      ring = next;
    }
    return best;
  }
  const pt = { x: 0, y: 0, front: false, cs: [0, 0, 0] };
  const tv = new THREE.Vector3();
  function place(p, dt) {
    const b = p.bubble;
    const pos = p.holder.position;
    const { l, t, r, b: bot } = view;
    const f = THREE.MathUtils.clamp(view.ch / 1400, 0.42, 0.68) * (0.75 + 0.25 * b.pop); // screen px a canvas px
    const bw = (b.box[2] - b.box[0]) * f;
    const bh = (b.box[3] - b.box[1]) * f;
    const TL = 26; // the tail, at its shortest
    // the highest bit of them you can see: the top of their head, their face, their chest, their middle
    const top = (p.spec.top ?? 2.5) * p.k;
    let tx = 0;
    let ty = 0;
    let seen = false;
    for (const u of [1, 0.82, 0.55, 0.3, 0]) {
      onScreen(pos.x, pos.y + top * u, pos.z, pt);
      if (pt.front && pt.x > l && pt.x < r && pt.y > t && pt.y < bot) {
        [tx, ty, seen] = [pt.x, pt.y, true];
        break;
      }
    }
    let cx;
    let cy;
    let edge = null; // (out of view: the way round to them)
    const cl = (x, a, z) => (z < a ? (a + z) / 2 : Math.min(Math.max(x, a), z));
    if (seen) {
      // over it, as near as the view allows…
      cx = cl(tx, l + bw / 2, r - bw / 2);
      cy = cl(ty - TL - 6 - bh / 2, t + bh / 2, bot - bh / 2);
      // …or if that'd sit on top of them, beside them (the roomier side)
      if (cy + bh / 2 > ty - TL * 0.6) {
        const right = r - (tx + TL) >= (tx - TL) - l;
        cx = cl(right ? tx + TL + 8 + bw / 2 : tx - TL - 8 - bw / 2, l + bw / 2, r - bw / 2);
        cy = cl(ty - bh * 0.2, t + bh / 2, bot - bh / 2);
      }
    } else {
      // out of view: at the edge on their side (behind you: whichever side they're nearer)
      onScreen(pos.x, pos.y + top * 0.8, pos.z, pt);
      const [x, y, z] = pt.cs;
      let dx = pt.front ? pt.x - (l + r) / 2 : (x >= 0 ? 1 : -1) * Math.max(Math.abs(x), Math.abs(z));
      let dy = pt.front ? pt.y - (t + bot) / 2 : -y * 0.3;
      const n = Math.hypot(dx, dy) || 1;
      [dx, dy] = [dx / n, dy / n];
      cx = cl((l + r) / 2 + dx * 1e4, l + bw / 2 + TL * 1.5, r - bw / 2 - TL * 1.5);
      cy = cl((t + bot) / 2 + dy * 1e4, t + bh / 2 + TL * 1.5, bot - bh / 2 - TL * 1.5);
      edge = [dx, dy];
    }
    // keep out from under the HUD (the controls card, the click-to-play banner, your drinks…) and
    // anybody else's bubble
    [cx, cy] = dodge(cx, cy, bw, bh, taken.length ? [...view.avoid, ...taken] : view.avoid);
    // (glides after a moving head rather than jittering with it)
    if (b.fresh || !b.at) b.at = [cx, cy];
    else {
      const e = 1 - Math.exp(-dt * 14);
      b.at[0] += (cx - b.at[0]) * e;
      b.at[1] += (cy - b.at[1]) * e;
    }
    b.fresh = false;
    [cx, cy] = b.at;
    if (edge) {
      // (its tail points round at them from wherever it ended up)
      tx = cx + edge[0] * (bw / 2 + TL * 2.2);
      ty = cy + edge[1] * (bh / 2 + TL * 2.2);
    }
    const box = [cx - bw / 2, cy - bh / 2, cx + bw / 2, cy + bh / 2];
    taken.push(box);
    b.off = Math.hypot(cx - (l + r) / 2, cy - (t + bot) / 2);
    // the bubble: DZ in front of your eyes, as big as bw × bh on screen
    const wpp = (2 * DZ) / (W.camera.projectionMatrix.elements[5] * view.ch); // hall units a screen px, at DZ
    fromScreen(cx, cy, 1, b.s.position);
    b.s.scale.set(BW * f * wpp, BH * f * wpp, 1);
    // the tail: from the edge nearest them to them (not into the bubble, not more than half the view)
    let ex;
    let ey;
    if (ty > box[3]) [ex, ey] = [cl(tx, box[0] + 34 * f, box[2] - 34 * f), box[3]];
    else if (ty < box[1]) [ex, ey] = [cl(tx, box[0] + 34 * f, box[2] - 34 * f), box[1]];
    else if (tx > box[2]) [ex, ey] = [box[2], cl(ty, box[1] + 30 * f, box[3] - 30 * f)];
    else if (tx < box[0]) [ex, ey] = [box[0], cl(ty, box[1] + 30 * f, box[3] - 30 * f)];
    else return void (b.tail.visible = false); // (it's over them: they're plainly the one talking)
    let dx = tx - ex;
    let dy = ty - ey;
    const len = Math.hypot(dx, dy) || 1;
    [dx, dy] = [dx / len, dy / len];
    const reach = Math.min(Math.max(len - 4, TL), view.ch * 0.45);
    const hw = Math.min(16, reach * 0.35) * (f / 0.6);
    const tip = [ex + dx * reach, ey + dy * reach];
    const base = [ex - dx * 10, ey - dy * 10]; // (tucked in under the bubble's edge)
    const arr = b.tail.geometry.attributes.position.array;
    const put = (i, x, y, k) => fromScreen(x, y, k, tv).toArray(arr, i * 3);
    // their colour, a little bigger, then the cream in it
    put(0, base[0] - dy * (hw + 4), base[1] + dx * (hw + 4), 1.004);
    put(1, base[0] + dy * (hw + 4), base[1] - dx * (hw + 4), 1.004);
    put(2, tip[0] + dx * 5, tip[1] + dy * 5, 1.004);
    put(3, base[0] - dy * hw, base[1] + dx * hw, 1.002);
    put(4, base[0] + dy * hw, base[1] - dx * hw, 1.002);
    put(5, tip[0], tip[1], 1.002);
    b.tail.geometry.attributes.position.needsUpdate = true;
    b.tail.visible = true;
  }

  function frame(dt) {
    if (!dt) return;
    const t = performance.now() / 1000;
    if (toWarm.length) warmOne();
    youAt(me);
    still = Math.hypot(me.x - lastMe.x, me.z - lastMe.z) > 0.05 ? 0 : still + dt;
    lastMe.copy(me);
    // the crosshair's moved off them: no answer lit up
    if (aimed && t - aimedAt > 0.3) {
      setHover(aimed.person, -1);
      aimed = null;
    }
    const stop = blocked();
    if (crowd.some((p) => p.bubble.text)) measure(t);
    taken.length = 0;
    for (const p of crowd) {
      if (p.state === 'away') continue;
      if (stop) vanish(p);
      else step(p, dt, t);
    }
    // whose answers 1–4 picks: their numbers light up in their colour (the rest go grey)
    const ear = listening();
    for (const p of crowd) {
      const keys = p === ear;
      if (p.bubble.keys === keys) continue;
      p.bubble.keys = keys;
      if (p.bubble.choices) paint(p);
    }
    if (!!ear !== document.body.classList.contains('people-asking')) document.body.classList.toggle('people-asking', !!ear); // (controls.js lists 1–4)
  }
  frameHooks.push(frame);

  // 🃏 the lights go down for you (powerups3d.js): whoever's about looks round, and claps for the card you
  // take. And if you've turned over something worth a cheer they give you one, each in their own time
  on('levelshow', ({ phase, secs }) => {
    if (phase === 'over') return void crowd.forEach((p) => carryOn(p.eyes));
    if (phase !== 'cheer') {
      youAt(me);
      const mine = wingAt(me);
      const seen = nearest(crowd.filter((p) => p.state !== 'away' && !p.ko && wingAt(p.holder.position) === mine), me, phase === 'clap' ? 2 : 99, (p) => p.holder.position);
      for (const p of seen) phase === 'clap' ? p.ask || applaud(p.eyes, secs) : notice(p.eyes, secs);
      return;
    }
    for (const p of crowd) {
      if (p.state === 'away' || p.ask || p.ko) continue;
      setTimeout(() => {
        p.emote = CHEERS[Math.floor(Math.random() * CHEERS.length)];
        p.emoteUntil = performance.now() / 1000 + secs * (0.7 + Math.random() * 0.5);
      }, Math.random() * 450);
    }
  });

  /**
   * Someone who walks up to you.
   * @param spec { id, name, emoji, color, model() → { root, body, head, armL, armR, legs },
   *   from() → [x, z] where they come from and go back to, speed (hall units a second), size (×
   *   a person), top (where the bubble sits, avatar units over the hips), follow() → come after
   *   you, animate(a, dt, t, { walking, phase, emote }) instead of the usual, tick(...) after it,
   *   keep(a) → meshes bake() leaves alone, built(a), tip() → the crosshair's words, onClick(),
   *   onHit(kind) (💥 brawl.js), onGone() (an event took you away mid-visit) }
   */
  function add(spec) {
    const holder = new THREE.Group();
    holder.visible = false;
    holder.rotation.order = 'YXZ';
    W.scene.add(holder);
    const p = {
      id: spec.id,
      spec,
      name: spec.name,
      emoji: spec.emoji || '',
      color: spec.color || '#ffd23f',
      make: spec.model,
      stale: true,
      a: null,
      k: (spec.size ?? 1) * AV_K,
      side: 0, // which way round you they're going (1, -1; 0: straight on)
      turns: 0, // and how often there was something in the way
      speed: spec.speed ?? 14,
      lag: crowd.length * 0.23, // (so they don't all set off, or look for a way, on the same frame)
      holder,
      state: 'away', // away | come | stand | move (after you) | go
      path: [],
      i: 0,
      spot: null,
      then: null,
      after: null,
      walkT: 0,
      retarget: 0,
      phase: 0,
      emote: null,
      emoteUntil: 0,
      eyes: bystander(), // 👀 (gaze.js)
      ko: null,
      ask: null,
    };
    p.bubble = makeBubble(p);
    holder.userData.person = p;
    crowd.push(p);
    // built (and compiled) a little after the casino's up, one at a time, when there's nothing else on
    const n = crowd.length;
    setTimeout(() => idle(() => p.stale && p.state === 'away' && ensureBuilt(p)), 2500 + n * 900);

    const self = {
      id: spec.id,
      get root() {
        return holder;
      },
      get model() {
        return p.a;
      },
      /** Off they go to you; then() once they're stood beside you. */
      come(then) {
        if (p.state === 'stand') {
          then?.();
          return true;
        }
        ensureBuilt(p);
        if (p.state === 'away') {
          const [x, z] = spec.from();
          holder.position.set(x, FLOOR + AV_SOLE * p.k, z);
          holder.visible = true;
          p.bubble.text = null;
        }
        p.then = then || null;
        p.after = null;
        p.state = 'come';
        setPath(p, spotNear(p));
        p.retarget = 1 + p.lag;
        return true;
      },
      /** Back where they came from; after() once they're gone. */
      leave(after) {
        if (p.state === 'away') return after?.();
        dropAsk(p);
        if (p.bubble.text) paint(p);
        const [x, z] = spec.from();
        p.state = 'go';
        p.then = null;
        p.after = after || null;
        p.spot = null;
        p.path = pathTo(holder.position, new THREE.Vector3(x, 0, z));
        p.i = 0;
        p.walkT = 0;
      },
      /** Gone this instant (no walk back). */
      vanish: () => vanish(p),
      /** On the floor at all (on their way, here, or leaving). */
      present: () => p.state !== 'away',
      /** Stood beside you. */
      arrived: () => p.state === 'stand',
      /** On their way to you (or after you). */
      coming: () => p.state === 'come' || p.state === 'move',
      leaving: () => p.state === 'go',
      /** Say something (the bubble stays secs). Drops any question they'd asked. */
      say(text, secs = 3.6) {
        dropAsk(p);
        const b = p.bubble;
        b.text = text;
        b.choices = null;
        b.hover = -1;
        b.until = performance.now() / 1000 + secs;
        b.pop = 0;
        b.fresh = true;
        paint(p);
      },
      /**
       * Ask you something. choices: [{ label, act() }]; 1–4 or a click picks one. Not answered in
       * secs (of it being in your view): onTimeout().
       */
      ask(text, choices, { secs = 25, onTimeout } = {}) {
        dropAsk(p);
        const b = p.bubble;
        b.text = text;
        b.choices = choices;
        b.hover = -1;
        b.until = Infinity;
        b.pop = 0;
        b.fresh = true;
        p.ask = { choices, left: secs, onTimeout };
        paint(p);
      },
      asking: () => !!p.ask,
      /** Stop talking (the bubble goes, any question with it). */
      hush() {
        dropAsk(p);
        p.bubble.text = null;
        paint(p);
      },
      emote(id, secs = 2.4) {
        p.emote = id;
        p.emoteUntil = performance.now() / 1000 + secs;
      },
      /** A new name over their bubble (your date's, when someone else walks over). */
      rename(name, emoji = p.emoji) {
        p.name = name;
        p.emoji = emoji;
        if (p.bubble.text) paint(p);
      },
      /** New clothes: built again (now if they're out on the floor, in idle time if not). */
      redress(model) {
        if (model) p.make = model;
        p.stale = true;
        if (p.state !== 'away') ensureBuilt(p);
        else idle(() => p.stale && p.state === 'away' && ensureBuilt(p));
      },
      /** A point on them, in the hall (for chips flying to them): yUp avatar units over the hips. */
      world: (yUp = 0.9) => new THREE.Vector3(0, yUp * p.k, 0).add(holder.position),
      /** …and where that is on your screen. */
      screen(yUp = 0.9) {
        const q = self.world(yUp).project(W.camera);
        const r = W.renderer.domElement.getBoundingClientRect();
        return { x: r.left + ((q.x + 1) / 2) * r.width, y: r.top + ((1 - q.y) / 2) * r.height, behind: q.z > 1 };
      },
      /** How far they are from you (hall units). */
      dist: () => (youAt(me), Math.hypot(holder.position.x - me.x, holder.position.z - me.z)),
      /** 💥 knocked about (brawl.js): a punch rocks them, a bullet lays them out */
      knock(kind) {
        p.ko = { kind, t: 0 };
      },
    };
    p.self = self;
    return self;
  }

  // ---------- answering: look at them and press 1–4, or click the answer ----------
  // who 1–4 answers: whoever's asking (their bubble's in your view: see place()). Two at once: the
  // one you're aiming at, or else the one whose bubble's nearest the middle of your view
  function listening() {
    let best = null;
    for (const p of crowd) {
      if (!p.ask || p.state === 'away' || !p.bubble.s.visible) continue;
      if (aimed?.person === p) return p;
      if (!best || p.bubble.off < best.bubble.off) best = p;
    }
    return best;
  }
  function answer(p, i) {
    const a = p.ask;
    const c = a?.choices[i];
    if (!c) return false;
    p.ask = null;
    p.bubble.choices = null;
    p.bubble.hover = -1;
    p.bubble.until = performance.now() / 1000 + 1.2; // (what they said hangs on till their answer)
    paint(p);
    c.act();
    return true;
  }
  addEventListener(
    'keydown',
    (e) => {
      const n = /^(?:Digit|Numpad)([1-4])$/.exec(e.code);
      if (!n || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName)) return;
      if (document.body.classList.contains('phone-on') || document.querySelector('dialog[open]')) return;
      const p = listening();
      if (!p || !answer(p, n[1] - 1)) return;
      // (their answer, not a chip off your rack)
      e.preventDefault();
      e.stopImmediatePropagation();
    },
    true
  );

  /** What a ray from your eyes hits: someone (and which of their answers, if they're asking). */
  function pick(ray) {
    let best = null;
    const mine = wingAt(me);
    for (const p of crowd) {
      // (not through a wall: only whoever's in the same room as you, or out in the hall with you)
      if (p.state === 'away' || !p.holder.visible || wingAt(p.holder.position) !== mine) continue;
      // (a question's bubble takes the crosshair; just talking, it lets your clicks through to the felt)
      const b = p.bubble;
      if (b.s.visible && b.box && p.ask) {
        const hit = ray.intersectObject(b.s, false)[0];
        if (hit?.uv) {
          const px = hit.uv.x * BW;
          const py = (1 - hit.uv.y) * BH;
          const [x0, y0, x1, y1] = b.box;
          if (px >= x0 && px <= x1 && py >= y0 && py <= y1 && (!best || hit.distance < best.distance)) {
            const row = p.ask ? b.rows.findIndex(([r0, r1]) => py >= r0 && py <= r1) : -1;
            best = { person: p, row, distance: hit.distance, bubble: true };
          }
        }
      }
      if (p.holder.position.distanceTo(ray.ray.origin) > 80) continue;
      const hb = ray.intersectObject(p.holder, true)[0];
      if (hb && (!best || (!best.bubble && hb.distance < best.distance))) best = { person: p, row: -1, distance: hb.distance };
    }
    if (aimed && aimed.person !== best?.person) setHover(aimed.person, -1);
    if (best) {
      setHover(best.person, best.row);
      aimed = best;
      aimedAt = performance.now() / 1000;
    }
    return best ? { people: true, person: best.person, row: best.row, distance: best.distance, bubble: !!best.bubble } : null;
  }
  /** The crosshair's words for them. */
  function label(hit) {
    const p = hit.person;
    const who = `${p.emoji} <b>${esc(p.name)}</b>`;
    if (p.ask) {
      if (hit.row >= 0) return `${who} · ${hit.row + 1}: ${esc(p.ask.choices[hit.row].label)} · click to say it`;
      return `${who} wants an answer · press ${p.ask.choices.map((_, i) => i + 1).join(' ')} or click one`;
    }
    const tip = p.spec.tip?.();
    return tip ? `${who} · ${tip}` : who;
  }
  function click(hit, button) {
    if (button !== 0) return;
    const p = hit.person;
    if (p.ask && hit.row >= 0) return void answer(p, hit.row);
    if (p.ask && p.ask.choices.length === 1) return void answer(p, 0);
    p.spec.onClick?.();
  }

  const api = {
    add,
    pick,
    label,
    click,
    /** Somebody out there wants an answer from you. */
    asking: () => crowd.some((p) => p.ask && p.state !== 'away'),
    /** 🥴 How much room they give you, going round you: 0 the usual … 1 (you're all elbows: drunk3d.js). */
    berth: (k) => (berth = ROUND * (1 + 0.35 * k)),
    /** 🥴 Somebody near you with nothing else on their mind says this. False: nobody was. */
    remark(text) {
      const p = crowd.find((x) => (x.state === 'stand' || x.state === 'move' || x.state === 'come') && !x.ko && !x.ask && !x.bubble.text && x.self.dist() < EYE_H * 2);
      p?.self.say(text);
      return !!p;
    },
    /** 💥 brawl.js: everybody here you could hit */
    targets: () =>
      crowd
        .filter((p) => p.state === 'stand' || p.state === 'move' || p.state === 'come')
        .filter((p) => !p.ko && p.spec.onHit)
        .map((p) => ({ name: p.name, root: p.holder, k: p.k, hit: (kind) => (p.ko = { kind, t: 0 }, p.spec.onHit(kind)) })),
    /** (console) who's where: casino.people.list() */
    list: () =>
      crowd.map((p) => ({
        id: p.id,
        state: p.state,
        at: [Math.round(p.holder.position.x), Math.round(p.holder.position.z)],
        room: wingAt(p.holder.position)?.id ?? 'hall',
        dist: Math.round(p.self.dist()),
        says: p.bubble.text,
        choices: p.ask?.choices.map((c) => c.label) ?? null,
      })),
    /** (console) answer whoever's asking: casino.people.answer(1) */
    answer(n = 1) {
      const p = listening() || crowd.find((x) => x.ask && x.state !== 'away');
      return p ? answer(p, n - 1) : false;
    },
  };
  return api;
}
