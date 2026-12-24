// 👯 YOUR FRIENDS, in the casino: everybody else in your room (online.js) walking about in 3D, in
// whatever they're wearing, with their name over their head in their colour. Where they are comes
// in twice a second (pos: their eyes, the way they face, whether they're sat down or stood at a
// game); in between they're walked smoothly from one to the next.
//
// They're drawn in the hall's scene, wherever they are: in a room they're behind its walls like
// anything else (world.js draws every scene into one depth buffer), seen through the archway from
// the hall and right there next to you when you're in the room too. Not in an event's own scene
// (the TV studio, the heist: a "solo" frame, world.js), which is only ever yours: a friend at the
// same show is in their own show, and you see them again once you're both back out.
//
// Sat at a game: every browser plays its own game, so a friend's stool is the same stool as yours.
// A room that has more stools than yours lends them one (room.guestSeat(id) → { at, face, behind,
// free } in the room's units, or null; room.guestGone(id): they got up. blackjack.js does: its table
// is the room's, dealt by the room server, so there it's the stool they're really on), and
// anywhere else, if you're both on the one spot (you both start at the same end of the roulette
// table), they're drawn a step to the side: never inside you (floorplan.js stepAside, and inMe here).
//
// 👯 One seat, one person: a room with the one seat (Dragon Rush's stool, the end of the pong table,
// the bull) is a friend's while they're on it, so yours says so (wing.takenBy: their name; world.js
// sitDown and the games won't let you on). Both on it at once (F in the same breath): it's whoever
// walked into the 👯 room first (the lower id), the same answer in every browser.
//
// 🤖 THE REGULARS (server/rooms.mjs: Grandma, Big Tony, Dave and the rest) are in the room too, and
// no browser says where they are: every browser works it out the same way. Each has a seat of their
// own at their game (handed out by id), never the one seat that's yours (Dragon Rush's stool, the
// bull), and now and then the server sends one off for a stroll (walk: { seed, ms }): out round the
// floor to somewhere the seed picks (the bar, the cashier, a peek into another room), a while there,
// and back. You can punch them. They have opinions about it.
//
// 🧊 No hitches: a person is built at most one a frame (a room of eight walks in over eight frames),
// their shaders are compiled off the frame before they're shown, and each is sewn into a few meshes.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { disposeAvatar } from './avatar.js';
import { EYE_H, FLOOR, allWings, doorway, frameHooks, toWorld, wingAt, wingById, world } from './world.js';
import { figure, pose, knockOver, jog, view, AV_EYE, AV_SOLE, AV_K } from './you3d.js';
import { buildRevolver, GUN_SIZE } from './brawl.js';
import { Fighter, IMPACT, comboMove } from './hands3d.js';
import { whenCompiled } from './compile.js';
import { on } from './events.js';
import { bystander, carryOn, headTo, nearest, notice, watching } from './gaze.js';
import { DEAD_MS, PUNCH_S, sideOf, thrown } from './brawl-math.js';
import { gawp, reel } from './drunk-math.js';
import { ROULETTE, HANGOUTS, FRIENDS_BANK, machines, slotStools, goRound, pushOut, stepAside } from './floorplan.js';

const SAT = 1; // pos[4]: on a game's stool
const AT_SPOT = 2; // pos[4]: stood at a game's spot (the end of the pong table)

// ---------- 🤖 where the regulars are ----------
const STANDING = FLOOR + AV_SOLE * AV_K; // the hips of somebody on their feet
// 🎡 the wheel's chairs (the ones down its sides first; the two either side of your spot last)
const CHAIRS = [2, 4, 3, 5, 0, 1].map((i) => ROULETTE.chairs[i]);
const CHAIR_HIPS = FLOOR + 6.7; // on the cushion (decor3d.js chair())
// 🎰 a machine on the hall floor, the bank by Dragon Rush's archway (its stool in there is yours)
const STOOL_HIPS = FLOOR + 6; // on a slot stool (decor3d.js stool(), × 0.7)
const SLOT_SEATS = (() => {
  const stools = slotStools();
  return machines()
    .map((m, i) => ({ ...m, stool: stools[i] }))
    .filter((m) => m.bank === FRIENDS_BANK);
})();
// 🐂 at Ol' Payout's rail across from the booth, watching the bull (the ring's own units, rodeo3d.js)
const RAIL = [3.2, 4.6];
// 🚶 where a stroll goes: floorplan.js HANGOUTS ([x, z, then the point they stand looking at])
const STROLL_V = 12; // a walk, not a run: hall units a second (about 1.3 m/s)
const TAG_FAR = 60; // a regular's name over their head, from no further off than this (hall units)
// (an older room server doesn't say bot: then it's a player with no pos and a 🤖 in their name)
export const isRegular = (o) => o.bot === true || (!o.pos && typeof o.name === 'string' && o.name.endsWith('🤖'));
const yawOf = (w) => 2 * Math.atan2(w.q.y, w.q.w); // which way a room runs, as a turn

// ---------- 🧵 fewer draw calls ----------
// A person is forty-odd little meshes. They're sewn into one mesh, whatever they're made of: the
// colours ride along in the vertices, and how shiny and how metal each bit is rides along too, as a
// spot on a little shared swatch card (GRID: the renderer's own roughness and metalness maps, so no
// shader of our own), and the arms and legs still swing (it's skinned: see sew). Two or three draws
// a person instead of forty, and the same picture. Anything out of the ordinary (a texture, glass, a
// glow) is left just as it was.
const MAPS = ['map', 'normalMap', 'emissiveMap', 'alphaMap', 'aoMap', 'roughnessMap', 'metalnessMap', 'bumpMap', 'lightMap', 'envMap', 'displacementMap', 'specularMap'];
const plainCompile = THREE.Material.prototype.onBeforeCompile;
function sewable(o) {
  const m = o.material;
  if (!o.isMesh || o.isSkinnedMesh || o.isInstancedMesh) return false;
  if (!m || Array.isArray(m) || !(m.isMeshStandardMaterial || m.isMeshBasicMaterial) || m.isMeshPhysicalMaterial) return false;
  if (m.transparent || m.opacity < 1 || m.alphaTest > 0 || m.vertexColors || m.wireframe || !m.visible || m.onBeforeCompile !== plainCompile) return false;
  if (MAPS.some((k) => m[k])) return false;
  if (m.isMeshStandardMaterial && m.emissive.getHex() && m.emissiveIntensity > 0) return false; // (a glow: its own)
  const g = o.geometry;
  return !!g?.attributes.position && !Object.keys(g.morphAttributes).length && g.drawRange.start === 0 && g.drawRange.count === Infinity;
}
// what can't share a mesh: a different kind of material, or one drawn from the other side
const cloth = (o) => {
  const m = o.material;
  return [m.type, m.side, m.flatShading, m.envMapIntensity, m.toneMapped, m.fog, m.depthWrite, m.depthTest, m.blending, m.polygonOffset, o.receiveShadow, o.renderOrder].join('|');
};
// 🎨 the swatch card: across, how metal (the blue); up, how rough (the green). Shared by everybody
const SW = 16;
const GRID = (() => {
  const d = new Uint8Array(SW * SW * 4);
  for (let r = 0; r < SW; r++)
    for (let m = 0; m < SW; m++) {
      const i = (r * SW + m) * 4;
      d[i] = d[i + 3] = 255;
      d[i + 1] = Math.round((255 * r) / (SW - 1));
      d[i + 2] = Math.round((255 * m) / (SW - 1));
    }
  const t = new THREE.DataTexture(d, SW, SW); // (nearest, no mipmaps, linear: a DataTexture's own way)
  t.needsUpdate = true;
  return t;
})();
const spot = (v) => (Math.round(THREE.MathUtils.clamp(v ?? 1, 0, 1) * (SW - 1)) + 0.5) / SW;
// a mirrored bit comes out inside out: its triangles turned back round
function flip(g) {
  if (g.index) {
    const ix = g.index.array;
    for (let i = 0; i + 2 < ix.length; i += 3) [ix[i + 1], ix[i + 2]] = [ix[i + 2], ix[i + 1]];
    return;
  }
  for (const at of Object.values(g.attributes)) {
    const a = at.array;
    const s = at.itemSize;
    for (let v = 0; v + 2 < at.count; v += 3)
      for (let k = 0; k < s; k++) [a[(v + 1) * s + k], a[(v + 2) * s + k]] = [a[(v + 2) * s + k], a[(v + 1) * s + k]];
  }
}
// each part that moves on its own: the body (and the head on it), the arms, the legs. Each is a bone
// of the one sewn mesh (it's skinned: a vertex goes where its part goes), so pose() turns them just
// as it always did, and the whole person's a draw or two, not one a limb
const BONES = (a) => [a.body, a.armL.g, a.armR.g, ...a.legs];
// how far a limb can swing past where it was sewn (a leg out in front, sat down): avatar units
const REACH = 1.2;
// ...and the bits that aren't plain (a patterned shirt, a pair of see-through lenses) are sewn too,
// the ones that share a material into one mesh each, with that material just as it was
const BUILT_IN = (m) => m.isMeshStandardMaterial || m.isMeshBasicMaterial || m.isMeshLambertMaterial || m.isMeshPhongMaterial;
function alike(o) {
  const m = o.material;
  if (!o.isMesh || o.isSkinnedMesh || o.isInstancedMesh || !m || Array.isArray(m) || !BUILT_IN(m) || !m.visible || m.onBeforeCompile !== plainCompile) return false;
  const g = o.geometry;
  return !!g?.attributes.position && !!g.attributes.normal && !Object.keys(g.morphAttributes).length && g.drawRange.start === 0 && g.drawRange.count === Infinity;
}
// (also the people in the rooms: Ol' Payout's operator and rider. extra: more parts that move on
// their own, like a head that looks about)
export function sew(a, extra = []) {
  // (a real person, body3d.js, is one mesh already. Only what's loose on them is left to sew: the
  // lenses of their glasses, the drink in their hand, which goes its own way and stays upright)
  const parts = [...new Set([...BONES(a), ...(a.person ? [a.head, a.held3].filter((o) => o?.visible) : []), ...extra])];
  const moving = new Set(parts);
  const before = new Set();
  a.root.traverse((o) => o.material && before.add(o.material));
  a.root.updateMatrixWorld(true);
  const toRoot = new THREE.Matrix4().copy(a.root.matrixWorld).invert();
  const m4 = new THREE.Matrix4();
  // every part's bits, sorted by what they're made of: one bin, one mesh (whichever part they're on)
  const bins = new Map();
  parts.forEach((part, bone) => {
    (function gather(o) {
      for (const c of o.children) {
        if (moving.has(c) || !c.visible) continue; // (a hidden thing gets switched on later: left alone)
        const k = sewable(c) ? `plain|${cloth(c)}` : alike(c) ? `own|${c.material.uuid}|${c.receiveShadow}|${c.renderOrder}` : null;
        if (k) {
          if (bins.has(k)) bins.get(k).push([c, bone]);
          else bins.set(k, [[c, bone]]);
        }
        gather(c);
      }
    })(part);
  });
  const made = [];
  const gone = [];
  for (const [key, list] of bins) {
    if (list.length < 2) continue;
    const plain = key.startsWith('plain|');
    const first = list[0][0];
    // what each bit brings along: where it is and which way it faces, and (for its own material) its
    // picture's coordinates and colours, if that needs them and every bit has them
    const keep = new Set(['position', 'normal']);
    if (!plain) {
      const fm = first.material;
      for (const k of ['uv', 'color']) if (list.every(([c]) => c.geometry.attributes[k])) keep.add(k);
      if ((fm.map || fm.alphaMap || MAPS.some((k) => fm[k])) && !keep.has('uv')) continue; // (a picture with nowhere to go: left alone)
      if (fm.vertexColors && !keep.has('color')) continue;
      if (!fm.vertexColors) keep.delete('color');
    }
    let geos = list.map(([c, bone]) => {
      const g = c.geometry.clone();
      for (const k of Object.keys(g.attributes)) if (!keep.has(k)) g.deleteAttribute(k);
      if (!g.attributes.normal) g.computeVertexNormals();
      g.clearGroups();
      m4.multiplyMatrices(toRoot, c.matrixWorld);
      g.applyMatrix4(m4);
      if (m4.determinant() < 0) flip(g);
      const n = g.attributes.position.count;
      if (plain) {
        const cm = c.material;
        const { r, g: gr, b } = cm.color;
        const u = spot(cm.metalness ?? 0);
        const v = spot(cm.roughness ?? 1);
        const col = new Float32Array(n * 3);
        const uv = new Float32Array(n * 2);
        for (let i = 0; i < n; i++) (col[i * 3] = r), (col[i * 3 + 1] = gr), (col[i * 3 + 2] = b), (uv[i * 2] = u), (uv[i * 2 + 1] = v);
        g.setAttribute('color', new THREE.BufferAttribute(col, 3));
        g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      }
      const si = new Uint16Array(n * 4);
      const sw = new Float32Array(n * 4);
      for (let i = 0; i < n; i++) (si[i * 4] = bone), (sw[i * 4] = 1);
      g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
      g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
      return g;
    });
    if (geos.some((g) => !g.index)) geos = geos.map((g) => (g.index ? g.toNonIndexed() : g));
    let merged = null;
    try {
      merged = mergeGeometries(geos, false);
    } catch {
      merged = null;
    }
    for (const g of geos) g.dispose();
    if (!merged) continue;
    let mat = first.material; // (its own: shared, as it was)
    if (plain) {
      mat = mat.clone();
      mat.vertexColors = true;
      mat.color.set(0xffffff);
      if (mat.isMeshStandardMaterial) {
        mat.roughness = mat.metalness = 1;
        mat.roughnessMap = mat.metalnessMap = GRID;
      }
    }
    const mesh = new THREE.SkinnedMesh(merged, mat);
    mesh.receiveShadow = first.receiveShadow;
    mesh.renderOrder = first.renderOrder;
    mesh.castShadow = plain; // (wherever a light casts one: the hall's don't. Not glass, nor a glow)
    // what the camera checks it against: where it was sewn, with room for an arm or a leg to swing
    merged.computeBoundingSphere();
    merged.boundingSphere.radius += REACH;
    mesh.boundingSphere = merged.boundingSphere.clone();
    made.push(mesh);
    for (const [c] of list) gone.push(c);
  }
  if (made.length) {
    const skeleton = new THREE.Skeleton(parts); // (the parts as they stand now: the pose it was sewn in)
    for (const mesh of made) {
      a.root.add(mesh);
      mesh.updateMatrixWorld(true);
      mesh.bind(skeleton, mesh.matrixWorld);
    }
  }
  for (const c of gone) {
    c.geometry.dispose();
    if (!c.children.length) {
      c.removeFromParent();
      continue;
    }
    // (a bit with more bits on it, the head: it stays, as a hook for them, without its own draw)
    const hook = new THREE.Group();
    hook.name = c.name;
    hook.position.copy(c.position);
    hook.quaternion.copy(c.quaternion);
    hook.scale.copy(c.scale);
    hook.visible = c.visible;
    c.parent.add(hook);
    hook.add(...c.children);
    c.removeFromParent();
    for (const o of [a, a.armL, a.armR]) for (const k of Object.keys(o)) if (o[k] === c) o[k] = hook;
  }
  // 🌑 what's left on its own (a hat with a picture on it, a glow) casts no shadow: every caster is a draw
  for (const p of parts) p.traverse((o) => o.isMesh && (o.castShadow = false));
  const after = new Set();
  a.root.traverse((o) => o.material && after.add(o.material));
  for (const m of before) if (!after.has(m)) m.dispose();
}

// 🫥 your eyes, inside somebody's head or chest (they walked straight through you, or got out of a taxi on
// top of you): from in there it's all teeth and eyeballs, so they're not drawn till you're out again
const IN = 0.62, OUT = 0.75; // (avatar units, off the line from their belly to the top of their head)
const inside = new THREE.Vector3();
const turned = new THREE.Quaternion();
function inMe(root, cam, was) {
  inside.copy(cam).sub(root.position).applyQuaternion(turned.copy(root.quaternion).invert()).divideScalar(AV_K);
  inside.y -= THREE.MathUtils.clamp(inside.y, 0.3, AV_EYE + 0.1);
  return inside.length() < (was ? OUT : IN);
}

/** Where you are, for everybody else's screen (online.js sends it): { pos, look }. */
export function whereAmI(look) {
  const W = world();
  if (!W?.camera) return {};
  const cam = W.camera;
  // the game that has you, if one does
  let w = null;
  for (const x of allWings()) if (x.seat > 0.02 && (!w || x.seat > w.seat)) w = x;
  const d = cam.getWorldDirection(new THREE.Vector3());
  let p = cam.position;
  let yaw = Math.atan2(-d.x, -d.z);
  let how = 0;
  if (w && !w.seatSpot) {
    // a game's view that isn't your eyes on a stool (the bull's back, the TV studio's cameras):
    // you're where you were stood when it took you
    p = W.fp.pos;
    yaw = W.fp.yaw;
    // (but you're at its game all the same: on the bull, nobody else climbs on. Not an event, though)
    if (w.seat > 0.5 && !w.forceSeat?.()) how = AT_SPOT;
  } else if (w && w.seat > 0.5) how = w.seatStand ? AT_SPOT : SAT;
  const r1 = (n) => Math.round(n * 10) / 10;
  return { pos: [r1(p.x), r1(p.y), r1(p.z), Math.round(Math.atan2(Math.sin(yaw), Math.cos(yaw)) * 100) / 100, how], look };
}

function nameTag(name, color) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const g = c.getContext('2d');
  g.font = '800 64px Inter, system-ui, sans-serif';
  const w = Math.min(500, g.measureText(name).width + 70);
  // solid: the tag writes depth (see below), so whatever's behind it must already be there, and a
  // room drawn after the hall isn't
  g.fillStyle = 'rgb(12, 6, 14)';
  g.beginPath();
  g.roundRect((512 - w) / 2, 14, w, 100, 50);
  g.fill();
  g.lineWidth = 8;
  g.strokeStyle = color;
  g.stroke();
  g.fillStyle = '#fff';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(name, 256, 66, 460);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  // it writes depth (the corners cut out with alphaTest): the room you're in is drawn after the
  // hall, and without that its walls would paint over the name of a friend stood in front of them
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, alphaTest: 0.5, transparent: false }));
  s.scale.set(7, 1.75, 1);
  return s;
}

/**
 * others(): online.js's other players (the 🤖 regulars too). colorOf(id): their colour.
 * myId(): which player is you. route(p, q): the way across the hall floor (main.js floorRoute), for
 * the regulars' strolls (without it they walk straight there).
 */
export function startOthers({ others, colorOf, myId = () => 0, route = null }) {
  const W = world();
  const people = new Map(); // id → { a, tag, lookKey, lookRef, name, at, rot, phase, sit, guest, ready, … }
  const fwd = new THREE.Vector3();
  const target = new THREE.Vector3();
  const before = new THREE.Vector3();
  const local = new THREE.Vector3();
  const eye = new THREE.Vector3();

  // a friend's stool at a table that lent them one: they've got up (or gone)
  function unseat(p, id) {
    p.guest?.guestGone?.(id);
    p.guest = null;
  }

  function drop(id) {
    const p = people.get(id);
    if (!p) return;
    unseat(p, id);
    p.gun?.removeFromParent(); // (there's only the one gun: brawl.js)
    disposeAvatar(p.a); // (while they're in the room: it may be the room that's compiling)
    W.scene.remove(p.tag);
    whenCompiled(p.tag, () => {
      p.tag.material.map.dispose();
      p.tag.material.dispose();
    });
    people.delete(id);
  }

  // somebody new: built now, shown once their shaders are ready (compiled off the frame, so no hitch
  // the moment they walk in; a second or so at the most, and never forever)
  function build(o) {
    const a = figure(o.look || undefined);
    sew(a);
    const tag = nameTag(o.name || 'Somebody', colorOf(o.id));
    const p = { a, tag, lookKey: JSON.stringify(o.look || {}), lookRef: o.look, name: o.name, at: null, rot: (o.pos?.[3] ?? 0) + Math.PI, phase: 0, run: 0, sit: 0, guest: null, drunk: 0, bot: false, gawp: { on: 0, x: 0, y: 0 }, eyes: bystander(), fall: 0, knock: null, gun: null, ready: false, walk: null, rest: null, restWing: null, swing: o.swing, fist: new Fighter(a), owed: 0, early: 0, wait: 0, combo: 0, block: false, aside: null, inMe: false };
    a.root.visible = tag.visible = false;
    W.scene.add(a.root, tag);
    const go = () => (p.ready = true);
    try {
      Promise.all([W.renderer.compileAsync(a.root, W.camera, W.scene), W.renderer.compileAsync(tag, W.camera, W.scene)]).then(go, go);
    } catch {
      go();
    }
    setTimeout(go, 2500);
    people.set(o.id, p);
    return p;
  }

  // ---------- 🤖 a regular's seat, and their strolls ----------
  /** Their place at their game (sets target: their hips): { rot, sit, wing (they're in a room), lent }. */
  function seatOf(o, rank, out) {
    if (o.place === 'slots' && SLOT_SEATS.length) {
      const m = SLOT_SEATS[rank % SLOT_SEATS.length];
      out.set(m.stool[0], STOOL_HIPS, m.stool[1]);
      return { rot: m.yaw + Math.PI, sit: 1, wing: null };
    }
    const w = o.place === 'blackjack' || o.place === 'rodeo' ? wingById(o.place) : null;
    if (w && o.place === 'rodeo') {
      // at the rail, side by side if there's more than one of them, eyes on the bull
      const lx = RAIL[0] - rank * 1.3;
      toWorld(w, local.set(lx, w.floor, RAIL[1]), out).setY(STANDING);
      return { rot: Math.atan2(-lx, -RAIL[1]) + yawOf(w), sit: 0, wing: w };
    }
    if (w) {
      // blackjack: a stool the table lends them (like a friend's), or nowhere you'd see them
      out.copy(doorway(w, 22)).setY(STANDING);
      return { rot: yawOf(w) + Math.PI, sit: 0, wing: w, table: true };
    }
    const c = CHAIRS[rank % CHAIRS.length];
    out.set(c[0] + Math.sin(c[2]) * 0.6, CHAIR_HIPS, c[1] + Math.cos(c[2]) * 0.6); // (sat forward, clear of its back)
    return { rot: c[2], sit: 1, wing: null };
  }

  /**
   * Off for a stroll: the way there from their place (home, in the room `wing` if it's in one),
   * worked out once (it's the same way back, and it ends where they'll sit down again).
   */
  function plan(home, wing, walk) {
    const h = HANGOUTS[Math.abs(Math.trunc(walk.seed)) % HANGOUTS.length];
    const pts = [home.clone().setY(STANDING)];
    let from = pts[0];
    if (wing) pts.push(doorway(wing, 6), (from = doorway(wing, -10)));
    const end = new THREE.Vector3(h[0], 0, h[1]);
    let way = null;
    try {
      way = route?.(from, end);
    } catch {
      way = null;
    }
    pts.push(...(way?.length ? way : [end]));
    for (const v of pts) v.y = STANDING;
    const cum = [0];
    for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z));
    const L = cum[cum.length - 1];
    // a long way and a short stroll: a brisker walk, so they're back in their seat on time
    const v = Math.max(STROLL_V, (2 * L) / Math.max(1, (walk.ms / 1000) * 0.85));
    return { pts, cum, L, v, go: (L / v) * 1000, face: Math.atan2(h[2] - h[0], h[3] - h[1]) };
  }

  /** How far along the way they are s ms into the stroll, and whether that's on the way back: [d, back]. */
  function dist(wk, s, ms) {
    // (a new way back, worked out once they'd already set off: what's left of it, timed to get them
    // in on time)
    if (wk.ret && s >= wk.ret.s0) return [Math.max(0, (wk.ret.d0 * (ms - s)) / Math.max(1, ms - wk.ret.s0)), true];
    if (s < wk.go) return [(s / 1000) * wk.v, false];
    if (s > ms - wk.go) return [Math.max(0, wk.L - ((s - (ms - wk.go)) / 1000) * wk.v), true];
    return [wk.L, false];
  }

  /** Where they are s ms into the stroll (sets target): their facing. */
  function along(wk, s, ms, out) {
    const [d, back] = dist(wk, s, ms);
    if (d >= wk.L) {
      out.copy(wk.pts[wk.pts.length - 1]);
      return wk.face; // there: having a look
    }
    let i = 1;
    while (i < wk.cum.length - 1 && wk.cum[i] < d) i++;
    const a = wk.pts[i - 1];
    const b = wk.pts[i];
    const seg = wk.cum[i] - wk.cum[i - 1];
    out.lerpVectors(a, b, seg > 1e-6 ? (d - wk.cum[i - 1]) / seg : 1);
    return back ? Math.atan2(a.x - b.x, a.z - b.z) : Math.atan2(b.x - a.x, b.z - a.z);
  }

  let cheerTill = 0, cheerFor = 0; // 🃏 (performance.now(); ms) they're cheering you on
  on('levelshow', ({ phase, secs }) => {
    if (phase === 'cheer') (cheerFor = secs * 1000), (cheerTill = performance.now() + cheerFor);
    // 👀 (the 🤖 regulars look round when your lights go down. A friend's head says where the friend's looking: hands off)
    const near = [...people.values()].filter((p) => p.bot && p.a.root.visible);
    if (phase === 'over') for (const p of near) carryOn(p.eyes);
    else if (phase === 'dim') for (const p of nearest(near, W.camera.position, 99, (o) => o.a.root.position)) notice(p.eyes, secs);
  });

  // out of the furniture (somebody stepping aside for you doesn't step into a chair)
  let things = null; // (the rooms' and the ropes', once a frame at the most)
  const clear = (q) => {
    things ??= W.fp.extra?.() ?? [];
    for (let i = 0; i < 2; i++) pushOut(pushOut(q, things), W.fp.near(q.x, q.z));
    return q;
  };

  frameHooks.push((dt) => {
    things = null;
    const seen = new Set();
    const now = performance.now();
    const t = now / 1000;
    const cam = W.camera.position;
    // am I sat (or stood) at a game myself? (then nobody else gets drawn on my spot)
    const myGame = allWings().find((x) => x.seatSpot && x.seat > 0.5);
    const stood = view.third && !myGame ? W.fp.pos : cam; // (where I'm stood, seen from behind or not)
    const taken = new Map(); // wing → the friend on its one seat
    const me = myId();
    const list = others();
    let builds = 1; // one new person a frame
    let plans = 1; // and one new stroll worked out
    // the regulars' seats, in the order they sat down: the same in every browser
    const rank = new Map();
    const count = {};
    for (const o of list.filter(isRegular).sort((x, y) => x.id - y.id)) rank.set(o.id, (count[o.place] = (count[o.place] ?? -1) + 1));

    for (const o of list) {
      const bot = isRegular(o);
      if (!bot && !Array.isArray(o.pos)) continue;
      seen.add(o.id);
      const [x, y, z, yaw, how] = bot ? [0, 0, 0, 0, 0] : o.pos;
      eye.set(x, y, z);
      const at = how ? wingAt(eye) : null; // the room whose game they're at
      // its one seat is theirs (a table that lends stools has room for you too). Unless you're on it
      // too and got to the 👯 room first
      const mineToo = at && (at.sitting || at.seat > 0.5);
      if (at?.room && !at.room.guestSeat && (!mineToo || o.id < me) && !taken.has(at)) taken.set(at, o.name || 'Somebody');

      let p = people.get(o.id);
      // new here, changed clothes, or a new name: (re)build them
      if (p && p.lookRef !== o.look) {
        p.lookRef = o.look;
        if (p.lookKey !== JSON.stringify(o.look || {})) drop(o.id), (p = null);
      }
      if (p && p.name !== o.name) drop(o.id), (p = null);
      if (!p) {
        if (!builds) continue; // (next frame)
        builds--;
        p = build(o);
      }
      if (!bot) at?.room?.watch?.(o.game, o.name || 'A friend', o.look); // 🎲 their reels on the machine (slots.js), them on the bull (rodeo3d.js)

      // where their body goes (root: the hips), which way it faces, and whether it's sat
      let rot;
      let sit = 0;
      let show = true;
      let lentBy = null; // the table lending them a stool
      let afoot = false; // a friend on their own two feet
      if (bot) {
        const r = rank.get(o.id) ?? 0;
        const wk = o.walk && Number.isFinite(o.walk.seed) && Number.isFinite(o.walk.from) && Number.isFinite(o.walk.ms) && o.walk.ms > 0 ? o.walk : null;
        if (!wk) p.walk = null;
        else if (p.walk?.seed !== wk.seed) p.walk = { seed: wk.seed, pts: null, home: null, ret: null };
        // their place at their game, out on a stroll or not: a table keeps their stool for them while
        // they're off (so the way back ends on the very stool they sit down on), and there's no
        // in-between frame on their way back in, waiting for the server to say they're home
        const seat = seatOf(o, r, target);
        rot = seat.rot;
        sit = seat.sit;
        p.restWing = seat.wing;
        let home = true; // somewhere you'd see them
        if (seat.table) {
          const lent = seat.wing.room?.guestSeat?.(o.id, null, o.name || 'Somebody', true) ?? null; // (true: a regular)
          if (lent) {
            lentBy = seat.wing.room;
            toWorld(seat.wing, local.copy(lent.free ? lent.at : lent.behind), target);
            if (!lent.free) target.y = STANDING;
            rot = lent.face + yawOf(seat.wing);
            sit = lent.free ? 1 : 0;
          } else home = false; // (the table isn't set up: nobody's there to see)
        } else if (seat.wing && !seat.wing.room) home = false; // (nor is the ring)
        (p.rest ??= new THREE.Vector3()).copy(target);
        const s = wk ? now - wk.from : 0;
        const pw = p.walk;
        if (pw && plans) {
          // worked out from their seat; and again if their seat's moved since (the table's just been
          // set up, they've been given another stool), once they're at the far end or on their way
          // back: from wherever they are on it, so the way back ends on the stool they sit down on
          const moved = pw.home && Math.hypot(pw.home.x - p.rest.x, pw.home.z - p.rest.z) > 1;
          if (!pw.pts || (moved && s >= pw.go && s < wk.ms)) {
            plans--;
            const way = plan(p.rest, p.restWing, wk);
            pw.home = p.rest.clone();
            if (!pw.pts) Object.assign(pw, way);
            else {
              // as far from the far end as they are now (the two ways only differ at the seat end)
              const left = pw.L - dist(pw, s, wk.ms)[0];
              const there = left < 1e-3 && s >= way.go && s <= wk.ms - way.go; // (still having a look)
              Object.assign(pw, way, { ret: there ? null : { s0: s, d0: Math.max(0, way.L - left) } });
            }
          }
        }
        if (pw?.pts && s < wk.ms) {
          rot = along(pw, s, wk.ms, target); // out for a stroll
          sit = 0;
        } else if (pw && !pw.pts && s < wk.ms && !p.a.root.visible) show = false; // (not shown till we know where on the way they are)
        else show = home;
      } else {
        const wing = how === SAT ? at : null;
        const lent = wing?.room?.guestSeat?.(o.id, o.game, o.name || 'A friend') ?? null; // (their stool: o.game.seat)
        if (lent) {
          // a stool of their own at this table (or behind it, till whoever's on it gets up)
          lentBy = wing.room;
          toWorld(wing, local.copy(lent.free ? lent.at : lent.behind), target);
          if (!lent.free) target.y = FLOOR + AV_SOLE * AV_K;
          rot = lent.face + yawOf(wing);
          sit = lent.free ? 1 : 0;
        } else {
          // the eyes are over the front of the chest, not the middle of it
          fwd.set(-Math.sin(yaw), 0, -Math.cos(yaw));
          target.set(x - fwd.x * 0.3 * AV_K, how === SAT ? y - AV_EYE * AV_K : FLOOR + AV_SOLE * AV_K, z - fwd.z * 0.3 * AV_K);
          rot = yaw + Math.PI;
          sit = how === SAT ? 1 : 0;
          // on the very spot I'm on: a step to their right instead of inside me. (The same stool: likewise)
          afoot = how !== SAT;
          if (afoot) p.aside = stepAside(target, stood, yaw, p.aside, clear);
          else if (myGame && Math.hypot(target.x - cam.x, target.z - cam.z) < EYE_H * 0.45) {
            target.x += Math.cos(yaw) * EYE_H * 0.5;
            target.z -= Math.sin(yaw) * EYE_H * 0.5;
          }
        }
      }
      if (p.guest && p.guest !== lentBy) unseat(p, o.id);
      if (lentBy) p.guest = lentBy;

      // walk them towards it (a 500 ms update, so: smoothly)
      if (!p.at) p.at = target.clone();
      before.copy(p.at);
      if (p.at.distanceTo(target) > 120 || !p.a.root.visible) p.at.copy(target); // a long way off (a taxi, a teleport), or out of sight: just be there
      else p.at.lerp(target, 1 - Math.exp(-dt * 5));
      if (afoot) goRound(p.at, stood, target, dt);
      else p.aside = null;
      let dr = rot - p.rot;
      dr = Math.atan2(Math.sin(dr), Math.cos(dr));
      p.rot += dr * (1 - Math.exp(-dt * 8));
      const speed = dt > 0 ? before.sub(p.at).setY(0).length() / dt : 0;
      p.sit += (sit - p.sit) * Math.min(1, dt * 5);
      const walk = p.sit > 0.5 ? 0 : Math.min(1, speed / 22);
      if (walk > 0.05) p.phase += dt * (3 + speed * 0.16);
      const r = p.a.root;
      // in a room that isn't drawn (you can't see in: its walls would hide them anyway), not drawn
      // either; nor on the bull: that's them up there (rodeo3d.js watch)
      const room = wingAt(p.at);
      r.visible = show && p.ready && (!room || room.drawn) && !(o.game?.g === 'rodeo' && at?.room?.ghost?.ready);
      r.position.copy(p.at);
      r.rotation.y = p.rot;
      p.run += (jog(speed) - p.run) * Math.min(1, dt * 4);
      pose(p.a, t + o.id, { walk, phase: p.phase, sit: p.sit, run: p.run });
      // 🃏 you've turned over something good (powerups3d.js): one arm up for you
      const yay = cheerTill - performance.now();
      if (yay > 0 && !o.block && !o.gun) {
        const k = Math.min(1, yay / 300, (cheerFor - yay) / 250), up = p.a.armR.g.rotation;
        up.x += (-2.7 + Math.sin(t * 10 + o.id) * 0.25 - up.x) * k;
      }
      // 👊 what they're doing with their hands: the same moves as yours (hands3d.js). They say how many
      // they've thrown (brawl-math.js: that's which hand, too), twice a second, so a flurry's caught up on
      // one at a time; one that landed was heard of right away (swung), and isn't thrown again
      if (o.swing !== p.swing) {
        const n = p.swing == null ? 0 : thrown(p.swing, o.swing | 0, !!o.gun);
        p.swing = o.swing | 0;
        p.owed = Math.min(4, Math.max(0, n - p.early));
        p.early = Math.max(0, p.early - n);
      }
      p.block = !!o.block && p.sit < 0.5;
      if ((p.wait -= dt) < -1.5) p.early = 0;
      if (p.owed > 0 && p.wait <= 0) {
        if (o.gun) p.fist.recoil();
        else throwOne(p, sideOf(p.swing - p.owed + 1));
        p.owed--;
        p.wait = PUNCH_S;
      }
      // 🔫 the golden gun in their hand (brawl.js)
      const gun = !!o.gun && p.sit < 0.5;
      if (gun && !p.gun) (p.gun = buildRevolver()), p.gun.scale.setScalar(GUN_SIZE);
      p.fist.tick(dt, { pose: p.block ? 'block' : gun ? 'gun' : null, gun: gun ? p.gun : null });
      // 💥 knocked about: a punch rocks them, a bullet (or their own word that they're down) lays them flat
      const kn = p.knock;
      if (kn && (kn.t += dt) > 6) p.knock = null;
      const flat = !!o.down || (kn?.kind === 'shot' && kn.t < DEAD_MS / 1000);
      p.drunk += ((o.drunk | 0) - p.drunk) * Math.min(1, dt); // 🥴 a few in: they reel about, feet planted
      reel(r, p.drunk, t, { sole: AV_SOLE * AV_K, walk, sit: p.sit, seed: o.id });
      p.bot = bot;
      // …and you, reeling past: the regulars look round, and laugh, or shake their heads at you
      if (bot && p.a.person) {
        const g = gawp(p.gawp, p.fall > 0.1 ? 0 : W.fp.woozy?.gone ?? 0, dt, t + o.id * 7, { off: Math.atan2(cam.x - r.position.x, cam.z - r.position.z) - p.rot, far: Math.hypot(cam.x - r.position.x, cam.z - r.position.z) / EYE_H });
        p.a.head.rotation.set(g.x, g.y, 0);
        const eyes = watching(p.eyes, dt);
        if (eyes > 0) headTo(p.a, Math.atan2(cam.x - r.position.x, cam.z - r.position.z) - p.rot, eyes);
      }
      p.fall += ((flat ? 1 : 0) - p.fall) * Math.min(1, dt * (flat ? 7 : 3));
      knockOver(r, p.fall, kn?.kind === 'punch' ? Math.sin(kn.t * 30) * Math.max(0, 0.5 - kn.t) : 0, AV_K);

      p.inMe = r.visible && inMe(r, cam, p.inMe);
      if (p.inMe) r.visible = false;

      // their name over their head (clear of the tallest hat): the same size across the hall, a bit
      // smaller across a card table. A regular's only near by: far off, they're just somebody playing
      const d = cam.distanceTo(r.position);
      p.tag.visible = r.visible && !(bot && d > TAG_FAR);
      const k = THREE.MathUtils.clamp(d / 40, 0.6, 1);
      p.tag.scale.set(7 * k, 1.75 * k, 1);
      p.tag.position.set(r.position.x, r.position.y + (AV_EYE + 1.3) * AV_K + 1.75 * k * 0.5, r.position.z);
    }
    for (const id of [...people.keys()]) if (!seen.has(id)) drop(id);
    for (const w of allWings()) w.takenBy = taken.get(w) ?? null;
  });

  /** One punch from them, with that hand. (landed: it's already there, so it starts as good as thrown) */
  function throwOne(p, side, landed = false) {
    p.combo = p.wait > -0.6 ? p.combo + 1 : 0;
    p.side = side;
    p.fist.punch(side, comboMove(p.combo));
    if (landed) p.fist.moves[side].t = IMPACT * 0.55;
  }

  return {
    count: () => people.size,
    /** 💥 brawl.js: everybody here you could hit (not the ones already on the carpet, nor anyone you can't see) */
    targets: () => [...people].filter(([, p]) => p.fall < 0.5 && p.a.root.visible).map(([id, p]) => ({ id, name: p.name || 'Somebody', root: p.a.root, k: AV_K, block: p.block, bot: p.bot })),
    /** …and one of them got hit: show it now, before their own browser says they're down */
    knock(id, kind) {
      const p = people.get(id);
      if (p?.block && kind === 'punch') p.fist.thud(); // 🛡️ (on their forearms)
      else if (p) p.knock = { kind, t: 0 };
    },
    /** …and one of them threw it: swing now (their own word that they did comes half a second later) */
    swung(id) {
      const p = people.get(id);
      if (!p || p.owed > 0) return;
      p.early = Math.min(3, p.early + 1);
      if (p.fist.gun) p.fist.recoil();
      else throwOne(p, sideOf((p.swing | 0) + p.early), true);
      p.wait = PUNCH_S;
    },
  };
}
