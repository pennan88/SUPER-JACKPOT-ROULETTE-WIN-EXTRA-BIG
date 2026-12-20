// 🏆 Trophies, in 3D: one per achievement, on a shelf behind your character (and spinning
// across the screen the moment you earn one).

import * as THREE from 'three';

const TIERS = {
  gold: { color: 0xe8c35a, roughness: 0.22 },
  silver: { color: 0xd8dde3, roughness: 0.2 },
  bronze: { color: 0xc07a3e, roughness: 0.32 },
};

const metal = (tier) => new THREE.MeshStandardMaterial({ ...TIERS[tier], metalness: 1 });
// bits every trophy has the same of: made once, and kept (disposeTree leaves anything marked keep alone)
const kept = (o) => ((o.userData.keep = true), o);
const PLINTH = 0.5; // how wide a plinth is (the shelf spaces trophies so they never touch)
const BASE_GEO = kept(new THREE.BoxGeometry(PLINTH, 0.14, PLINTH));
const CAP_GEO = kept(new THREE.BoxGeometry(0.4, 0.06, 0.4));
const MARBLE = kept(new THREE.MeshStandardMaterial({ color: 0x1b1b1f, roughness: 0.35, metalness: 0.2 }));
const NOTCH = kept(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 }));

function plinth(g, m = MARBLE) {
  const base = new THREE.Mesh(BASE_GEO, m);
  base.position.y = 0.07;
  g.add(base);
  const cap = new THREE.Mesh(CAP_GEO, m);
  cap.position.y = 0.17;
  g.add(cap);
}

function cup(g, m) {
  const pts = [[0, 0], [0.14, 0], [0.14, 0.03], [0.04, 0.06], [0.035, 0.2], [0.07, 0.24], [0.17, 0.32], [0.2, 0.5], [0.19, 0.52], [0.16, 0.36], [0.06, 0.27], [0, 0.26]];
  const body = new THREE.Mesh(new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), 32), m);
  body.position.y = 0.2;
  g.add(body);
  for (const side of [-1, 1]) {
    const h = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.018, 8, 20, Math.PI * 1.2), m);
    h.position.set(side * 0.2, 0.62, 0);
    h.rotation.z = side < 0 ? Math.PI * 0.4 : -Math.PI * 0.4 + Math.PI;
    g.add(h);
  }
}

function star(g, m) {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? 0.09 : 0.22;
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    const fn = i ? 'lineTo' : 'moveTo';
    s[fn](Math.cos(a) * r, Math.sin(a) * r);
  }
  const geo = new THREE.ExtrudeGeometry(s, { depth: 0.06, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 2 });
  geo.center();
  const st = new THREE.Mesh(geo, m);
  st.position.y = 0.52;
  g.add(st);
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.035, 0.14, 12), m);
  post.position.y = 0.27;
  g.add(post);
}

function chip(g, m, tier) {
  const face = new THREE.MeshStandardMaterial({ color: tier === 'gold' ? 0x111111 : tier === 'silver' ? 0x1d4ed8 : 0xc0182a, roughness: 0.4 });
  const c = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.06, 32), [m, face, face]);
  c.rotation.x = Math.PI / 2;
  c.position.y = 0.46;
  g.add(c);
  for (let i = 0; i < 6; i++) {
    const notch = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.07, 0.03), NOTCH);
    const a = (i / 6) * Math.PI * 2;
    notch.position.set(Math.cos(a) * 0.19, 0.46 + Math.sin(a) * 0.19, 0);
    notch.rotation.z = a;
    g.add(notch);
  }
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.1, 12), m);
  post.position.y = 0.24;
  g.add(post);
}

function bottle(g, m) {
  const glass = new THREE.MeshStandardMaterial({ color: 0x0f3d1e, roughness: 0.15, metalness: 0.3 });
  const pts = [[0, 0], [0.09, 0], [0.095, 0.24], [0.06, 0.32], [0.035, 0.36], [0.035, 0.46], [0, 0.46]];
  const b = new THREE.Mesh(new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), 24), glass);
  b.position.y = 0.2;
  g.add(b);
  const foil = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.1, 16), m);
  foil.position.y = 0.62;
  g.add(foil);
  const label = new THREE.Mesh(new THREE.CylinderGeometry(0.097, 0.097, 0.09, 24, 1, true), m);
  label.position.y = 0.33;
  g.add(label);
}

function crown(g, m) {
  const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.16, 0.12, 24, 1, true), m);
  m.side = THREE.DoubleSide;
  ring.position.y = 0.3;
  g.add(ring);
  const gem = new THREE.MeshStandardMaterial({ color: 0xe0142c, roughness: 0.1, metalness: 0.3 });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.14, 8), m);
    spike.position.set(Math.cos(a) * 0.16, 0.42, Math.sin(a) * 0.16);
    g.add(spike);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 6), m);
    ball.position.set(Math.cos(a) * 0.16, 0.5, Math.sin(a) * 0.16);
    g.add(ball);
    const j = new THREE.Mesh(new THREE.OctahedronGeometry(0.03), gem);
    j.position.set(Math.cos(a + 0.5) * 0.17, 0.3, Math.sin(a + 0.5) * 0.17);
    g.add(j);
  }
}

const SHAPES = { cup, star, chip, bottle, crown };

/** A trophy about 0.7 units tall, standing at y = 0. */
export function buildTrophy(kind = 'cup', tier = 'gold') {
  const g = new THREE.Group();
  plinth(g);
  (SHAPES[kind] || cup)(g, metal(tier), tier);
  g.traverse((o) => o.isMesh && (o.castShadow = true));
  return g;
}

// every empty spot shares one dim plinth and one "?" (they used to paint a canvas each)
let ghost = null;
function ghostKit() {
  if (ghost) return ghost;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d');
  x.fillStyle = 'rgba(255, 233, 168, 0.35)';
  x.font = 'bold 48px Georgia, serif';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.fillText('?', 32, 34);
  return (ghost = {
    dim: kept(new THREE.MeshStandardMaterial({ color: 0x2a1a20, roughness: 0.8, transparent: true, opacity: 0.55 })),
    q: kept(new THREE.SpriteMaterial({ map: kept(new THREE.CanvasTexture(c)), transparent: true, depthWrite: false })),
  });
}

/** An empty spot on the shelf: a dim plinth with a question mark floating over it. */
function emptySpot() {
  const g = new THREE.Group();
  const k = ghostKit();
  plinth(g, k.dim);
  const q = new THREE.Sprite(k.q);
  q.scale.setScalar(0.3);
  q.position.y = 0.42;
  g.add(q);
  return g;
}

const SHELF_X = 3.1; // each side's shelves sit this far out from the turntable
const SHELF_W = 2.3;
const FIT = SHELF_W - 0.1; // edge of the first plinth to edge of the last, along a shelf

/** Where every spot goes for n trophies, and how big they can be without touching. 39 trophies on
 *  two shelves a side had them 0.23 apart on 0.5-wide plinths, all piled into each other: past ten
 *  a side we add a third shelf, and the trophies shrink to fit the gaps. */
function shelfLayout(n) {
  const perSide = Math.ceil(n / 2);
  const rowY = perSide > 10 ? [0.55, 1.33, 2.1] : [0.55, 2.1];
  const perRow = Math.max(1, Math.ceil(perSide / rowY.length));
  // centre to centre: roomy, but every plinth on the board, and (shrunk to 0.9 of the gap) never touching
  const tight = FIT / (perRow - 0.1); // (when they have to shrink to fit)
  const gap = Math.min(0.72, (tight * 0.9) / PLINTH <= 1.05 ? tight : (FIT - PLINTH * 1.05) / Math.max(1, perRow - 1));
  const scale = Math.min(1.05, (gap * 0.9) / PLINTH);
  const spots = [];
  for (const side of [-1, 1])
    for (const y of rowY)
      for (let i = 0; i < perRow; i++) spots.push(new THREE.Vector3(side * SHELF_X + (i - (perRow - 1) / 2) * gap, y + 0.05, 0.05));
  return { rowY, spots, scale };
}

/**
 * Wooden shelves, either side of the turntable, with a trophy for every achievement you have (and
 * a "?" for the rest). One warm display light for the lot (it was one per shelf, and every light
 * costs every material in the scene; one, always there, also means the room's shaders never change
 * when your trophies go up).
 * @param list [{ kind, tier, earned }]
 */
export function buildShelf(list) {
  const steps = shelfSteps(list);
  for (;;) {
    const { value, done } = steps.next();
    if (done) return value;
  }
}

/** The same, a few trophies at a time (each yield: a moment to breathe, for the phone's spare moments).
 *  The dressing room only asks for a new one when your list really changed, and merges it into a
 *  handful of meshes once it's up. */
export function* shelfSteps(list) {
  const root = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: 0x4a2412, roughness: 0.45 });
  const brass = new THREE.MeshStandardMaterial({ color: 0xe8c35a, metalness: 1, roughness: 0.3 });
  const boardGeo = new THREE.BoxGeometry(SHELF_W, 0.1, 0.8);
  const lipGeo = new THREE.BoxGeometry(SHELF_W, 0.03, 0.03);
  // (high over the middle: it warms both sides and only grazes you on the turntable)
  const lamp = new THREE.PointLight(0xfff0d0, 18, 6.5, 1.2);
  lamp.position.set(0, 3.6, 0.2);
  root.add(lamp);
  const laid = shelfLayout(list.length);
  for (const side of [-1, 1])
    for (const y of laid.rowY) {
      const board = new THREE.Mesh(boardGeo, wood);
      board.position.set(side * SHELF_X, y, 0);
      const lip = new THREE.Mesh(lipGeo, brass);
      lip.position.set(side * SHELF_X, y + 0.02, 0.41);
      root.add(board, lip);
    }
  for (let i = 0; i < list.length && i < laid.spots.length; i++) {
    const t = list[i];
    const spot = laid.spots[i];
    const m = t.earned ? buildTrophy(t.kind, t.tier) : emptySpot();
    m.position.copy(spot);
    m.scale.setScalar(laid.scale * (t.earned ? 1 : 0.86));
    m.rotation.y = -Math.sign(spot.x) * 0.25; // turned slightly towards the middle
    root.add(m);
    if (i % 6 === 5) yield;
  }
  return root;
}

export function disposeTree(o) {
  o?.traverse((n) => {
    if (!n.geometry?.userData.keep) n.geometry?.dispose();
    [].concat(n.material || []).forEach((m) => {
      if (m.userData.keep) return; // (shared by every trophy: see kept())
      if (!m.map?.userData.keep) m.map?.dispose(); // (the "?" picture is shared too)
      m.dispose();
    });
  });
}
