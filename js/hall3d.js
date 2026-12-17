// 🏛️ The building: the roulette hall's walls and ceiling, an open archway into every room off
// it (a neon sign over each, both ways), and the rooms' own walls round them. No portals: the
// archway is a hole in the wall, and the room is on the other side of it (see world.js).

import * as THREE from 'three';
import { FLOOR } from './world.js';

// the hall: the roulette table sits in the middle of it (its centre is at z = 4)
export const HALL = { x0: -100, x1: 100, z0: -66, z1: 60, top: 40 };
const T = 2; // wall thickness
const DOOR_W = 16;
const DOOR_H = 22;

function signTexture(text, color, w = 1024, h = 256) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  g.fillStyle = '#120612';
  g.beginPath();
  g.roundRect(8, 8, w - 16, h - 16, 40);
  g.fill();
  g.lineWidth = 12;
  g.strokeStyle = color;
  g.shadowColor = color;
  g.shadowBlur = 30;
  g.stroke();
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = `900 ${Math.round(h * 0.46)}px Inter, system-ui, sans-serif`;
  g.fillStyle = '#fff8e8';
  g.shadowBlur = 40;
  g.fillText(text, w / 2, h * 0.54, w - 60);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

// 🖼️ an oil painting of a goat in a top hat: the one that hangs over the secret room's door (brawl.js)
function goatPainting() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 320;
  const g = c.getContext('2d');
  const bg = g.createRadialGradient(128, 140, 20, 128, 160, 200);
  bg.addColorStop(0, '#3d4a2a');
  bg.addColorStop(1, '#141a0c');
  g.fillStyle = bg;
  g.fillRect(0, 0, 256, 320);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = '150px serif';
  g.fillText('🐐', 128, 175);
  g.font = '86px serif';
  g.fillText('🎩', 118, 78);
  g.fillStyle = '#c9a24a';
  g.fillRect(58, 276, 140, 30);
  g.fillStyle = '#2a1a08';
  g.font = '700 15px Georgia, serif';
  g.fillText('SIR GOATSWORTH, 1887', 128, 291);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function wallpaper() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#2a0f22';
  g.fillRect(0, 0, 256, 256);
  // a damask-ish diamond lattice, gold on plum
  g.strokeStyle = 'rgba(217,171,82,0.22)';
  g.lineWidth = 3;
  for (let i = -256; i < 512; i += 64) {
    g.beginPath();
    g.moveTo(i, 0);
    g.lineTo(i + 256, 256);
    g.moveTo(i + 256, 0);
    g.lineTo(i, 256);
    g.stroke();
  }
  g.fillStyle = 'rgba(217,171,82,0.3)';
  for (let y = 0; y < 256; y += 64) for (let x = 0; x < 256; x += 64) {
    g.beginPath();
    g.arc(x + 32, y + 32, 5, 0, 7);
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/**
 * @param scene the hall's scene
 * @param wings world.js wings, each with name, emoji, color for its sign
 * @returns { colliders, update(t) }
 */
export function buildHall(scene, wings) {
  const colliders = [];
  const paper = wallpaper();
  const wallMats = new Map();
  const wallMat = (len, h) => {
    const key = Math.round(len) + 'x' + Math.round(h);
    if (!wallMats.has(key)) {
      const map = paper.clone();
      map.needsUpdate = true;
      map.repeat.set(len / 16, h / 16);
      wallMats.set(key, new THREE.MeshStandardMaterial({ map, roughness: 0.85, metalness: 0.05 }));
    }
    return wallMats.get(key);
  };
  const gold = new THREE.MeshStandardMaterial({ color: 0xd9ab52, metalness: 1, roughness: 0.3 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x150810, roughness: 0.6, metalness: 0.3 });
  const neons = [];

  // a straight wall from (ax, az) to (bx, bz) (axis-aligned), height h from the floor, from y0 up
  function wall(ax, az, bx, bz, h, { y0 = 0, trim = true, neon = null, collide = true } = {}) {
    const alongX = Math.abs(bx - ax) > Math.abs(bz - az);
    const len = alongX ? Math.abs(bx - ax) : Math.abs(bz - az);
    if (len < 0.01) return;
    const cx = (ax + bx) / 2;
    const cz = (az + bz) / 2;
    const geo = alongX ? new THREE.BoxGeometry(len, h, T) : new THREE.BoxGeometry(T, h, len);
    const m = new THREE.Mesh(geo, wallMat(len, h));
    m.position.set(cx, FLOOR + y0 + h / 2, cz);
    m.receiveShadow = true;
    scene.add(m);
    if (trim) {
      // a gold dado rail and a dark skirting board, both sides
      for (const [y, th, mat] of [[y0 + 9, 0.5, gold], [y0 + 0.9, 1.8, dark]]) {
        if (y > y0 + h) continue;
        const g = alongX ? new THREE.BoxGeometry(len, th, T + 0.4) : new THREE.BoxGeometry(T + 0.4, th, len);
        const r = new THREE.Mesh(g, mat);
        r.position.set(cx, FLOOR + y, cz);
        scene.add(r);
      }
    }
    if (neon) {
      const g = alongX ? new THREE.BoxGeometry(len, 0.35, T + 0.6) : new THREE.BoxGeometry(T + 0.6, 0.35, len);
      const mat = new THREE.MeshBasicMaterial({ color: neon, toneMapped: false });
      const n = new THREE.Mesh(g, mat);
      n.position.set(cx, FLOOR + y0 + h - 3, cz);
      scene.add(n);
      neons.push(mat);
    }
    if (collide && y0 < 10) colliders.push({ rect: [cx, cz, alongX ? len / 2 : T / 2, alongX ? T / 2 : len / 2, 0.01] });
  }

  // a wall along one side with holes where archways are: gaps are [centre, width] along it
  function wallWithGaps(ax, az, bx, bz, h, gaps, opts) {
    const alongX = Math.abs(bx - ax) > Math.abs(bz - az);
    const a = alongX ? Math.min(ax, bx) : Math.min(az, bz);
    const b = alongX ? Math.max(ax, bx) : Math.max(az, bz);
    const fixed = alongX ? az : ax;
    const at = (u) => (alongX ? [u, fixed] : [fixed, u]);
    let u = a;
    for (const [c, w] of [...gaps].sort((p, q) => p[0] - q[0])) {
      const g0 = Math.max(a, c - w / 2);
      const g1 = Math.min(b, c + w / 2);
      if (g0 > u) wall(...at(u), ...at(g0), h, opts);
      // over the archway: the wall carries on above it
      wall(...at(g0), ...at(g1), h - DOOR_H, { ...opts, y0: DOOR_H, collide: false, trim: false });
      u = g1;
    }
    if (u < b) wall(...at(u), ...at(b), h, opts);
  }

  // ---------- the hall ----------
  const H = HALL.top - FLOOR;
  const side = (pred) => wings.filter(pred).map((w) => [w.out === 'n' || w.out === 's' ? w.at[0] : w.at[1], w.door ?? DOOR_W]);
  wallWithGaps(HALL.x0, HALL.z0, HALL.x1, HALL.z0, H, side((w) => w.out === 'n'), { neon: 0xff2d9a });
  wallWithGaps(HALL.x0, HALL.z1, HALL.x1, HALL.z1, H, side((w) => w.out === 's'), { neon: 0xff2d9a });
  wallWithGaps(HALL.x0, HALL.z0, HALL.x0, HALL.z1, H, side((w) => w.out === 'w'), { neon: 0x2de0ff });
  wallWithGaps(HALL.x1, HALL.z0, HALL.x1, HALL.z1, H, side((w) => w.out === 'e'), { neon: 0x2de0ff });

  // the ceiling: coffered dark, with a ring of downlights round the table
  const ceil = new THREE.Mesh(
    new THREE.PlaneGeometry(HALL.x1 - HALL.x0 + T, HALL.z1 - HALL.z0 + T),
    new THREE.MeshStandardMaterial({ color: 0x12060f, roughness: 0.9 })
  );
  ceil.rotation.x = Math.PI / 2;
  ceil.position.set((HALL.x0 + HALL.x1) / 2, HALL.top, (HALL.z0 + HALL.z1) / 2);
  scene.add(ceil);
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffe2a8, toneMapped: false });
  const bulbGeo = new THREE.CircleGeometry(0.9, 20);
  // (all of them in one draw)
  const spots = [];
  for (let x = HALL.x0 + 12; x < HALL.x1; x += 16) for (let z = HALL.z0 + 10; z < HALL.z1; z += 16) spots.push([x, z]);
  const bulbs = new THREE.InstancedMesh(bulbGeo, bulbMat, spots.length);
  const bm = new THREE.Object3D();
  bm.rotation.x = Math.PI / 2;
  spots.forEach(([x, z], i) => {
    bm.position.set(x, HALL.top - 0.05, z);
    bm.updateMatrix();
    bulbs.setMatrixAt(i, bm.matrix);
  });
  bulbs.computeBoundingSphere();
  scene.add(bulbs);
  // a chandelier over the wheel: gold rings and crystal drops
  const chand = new THREE.Group();
  chand.position.set(0, HALL.top - 9, 0);
  // (the crystal drops: one draw for the lot)
  const dropAt = [];
  for (const [r, y] of [[7, 0], [4.6, 2.2], [2.4, 4.2]]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.18, 8, 64), gold);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = y;
    chand.add(ring);
    const drops = Math.round(r * 4);
    for (let i = 0; i < drops; i++) {
      const a = (i / drops) * Math.PI * 2;
      dropAt.push([Math.cos(a) * r, y - 0.9, Math.sin(a) * r]);
    }
  }
  const drops = new THREE.InstancedMesh(
    new THREE.OctahedronGeometry(0.32, 0),
    new THREE.MeshStandardMaterial({ color: 0xfff6e0, emissive: 0xffd890, emissiveIntensity: 0.8, metalness: 0.2, roughness: 0.05 }),
    dropAt.length
  );
  const dm = new THREE.Object3D();
  dm.scale.y = 2;
  dropAt.forEach(([x, y, z], i) => {
    dm.position.set(x, y, z);
    dm.updateMatrix();
    drops.setMatrixAt(i, dm.matrix);
  });
  drops.computeBoundingSphere();
  chand.add(drops);
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 5, 8), gold);
  rod.position.y = 6.5;
  chand.add(rod);
  scene.add(chand);

  // ---------- the archways, and the rooms' own walls ----------
  const archs = [];
  const secrets = {};
  for (const w of wings) {
    const [dx, dz] = w.dir; // into the room
    const px = -dz; // along the wall
    const pz = dx;
    const yaw = Math.atan2(-dx, -dz); // a sign facing the hall (+z of the sign points back at you)
    const g = new THREE.Group();
    g.position.set(w.at[0], FLOOR, w.at[1]);
    g.rotation.y = yaw;
    scene.add(g);
    if (w.secret) {
      // 🖼️ no archway, no sign: a bit of wall like any other, with a painting on it (brawl.js sinks it
      // into the floor once somebody straightens the painting)
      const panel = new THREE.Group();
      const dw = w.door ?? DOOR_W;
      const face = new THREE.Mesh(new THREE.BoxGeometry(dw, DOOR_H, T), wallMat(dw, DOOR_H));
      face.position.y = DOOR_H / 2;
      panel.add(face);
      for (const [y, th, mat] of [[9, 0.5, gold], [0.9, 1.8, dark]]) {
        const r = new THREE.Mesh(new THREE.BoxGeometry(dw, th, T + 0.4), mat);
        r.position.y = y;
        panel.add(r);
      }
      const painting = new THREE.Group();
      const frame = new THREE.Mesh(new THREE.BoxGeometry(5.4, 6.6, 0.3), gold);
      const art = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 5.8), new THREE.MeshStandardMaterial({ map: goatPainting(), roughness: 0.7 }));
      art.position.z = 0.16;
      painting.add(frame, art);
      painting.position.set(0, 14, T / 2 + 0.2);
      painting.rotation.z = 0.14; // crooked. somebody should really fix that
      panel.add(painting);
      g.add(panel);
      secrets[w.id] = { panel, painting };
    }
    // pillars either side, gold capped, a neon strip of the room's colour up the inside
    for (const sx of w.secret ? [] : [-1, 1]) {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(2.2, DOOR_H + 2, T + 2.4), dark);
      pillar.position.set(sx * (DOOR_W / 2 + 1.1), (DOOR_H + 2) / 2, 0);
      pillar.castShadow = true;
      g.add(pillar);
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.25, DOOR_H, T + 2.6), new THREE.MeshBasicMaterial({ color: w.color, toneMapped: false }));
      strip.position.set(sx * (DOOR_W / 2 + 0.05), DOOR_H / 2, 0);
      g.add(strip);
    }
    if (!w.secret) {
      const lintel = new THREE.Mesh(new THREE.BoxGeometry(DOOR_W + 4.4, 2.2, T + 2.4), gold);
      lintel.position.set(0, DOOR_H + 1, 0);
      g.add(lintel);
      // the room's name over it, on the hall side; the way back on the room side
      const sw = DOOR_W + 6;
      const front = new THREE.Mesh(new THREE.PlaneGeometry(sw, sw / 4), new THREE.MeshBasicMaterial({ map: signTexture(`${w.emoji} ${w.name}`, w.color), toneMapped: false }));
      front.position.set(0, DOOR_H + 2.6 + sw / 8, T / 2 + 1.3);
      g.add(front);
      const back = new THREE.Mesh(new THREE.PlaneGeometry(sw, sw / 4), new THREE.MeshBasicMaterial({ map: signTexture('🎰 CASINO FLOOR', '#ffd36b'), toneMapped: false }));
      back.position.set(0, DOOR_H + 2.6 + sw / 8, -T / 2 - 1.3);
      back.rotation.y = Math.PI;
      g.add(back);
      // the room's colour spilling out onto the carpet
      const pool = new THREE.Mesh(
        new THREE.CircleGeometry(9, 40),
        new THREE.MeshBasicMaterial({ color: w.color, transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false })
      );
      pool.rotation.x = -Math.PI / 2;
      pool.position.set(0, 0.04, 6);
      g.add(pool);
      // (a real light only at the games' archways: every light in the hall costs every surface in it)
      const light = w.lit === false ? null : new THREE.PointLight(w.color, 140, 34, 1.6);
      if (light) {
        light.position.set(0, DOOR_H * 0.7, 6);
        g.add(light);
      }
      archs.push({ w, front, pool, light, ph: Math.random() * 6 });
      // pillars are solid
      for (const sx of [-1, 1]) {
        colliders.push({ rect: [w.at[0] + px * sx * (DOOR_W / 2 + 1.1), w.at[1] + pz * sx * (DOOR_W / 2 + 1.1), dx ? (T + 2.4) / 2 : 1.1, dx ? 1.1 : (T + 2.4) / 2, 0.01] });
      }
    }

    // the room's walls: round its box, its entrance side open where the archway is
    const b = w.box;
    const h = w.height ?? 46;
    const ent = w.out === 'n' ? b.max.z : w.out === 's' ? b.min.z : w.out === 'e' ? b.min.x : b.max.x;
    const far = w.out === 'n' ? b.min.z : w.out === 's' ? b.max.z : w.out === 'e' ? b.max.x : b.min.x;
    const gap = [[dz ? w.at[0] : w.at[1], w.door ?? DOOR_W]];
    const wallOpts = { neon: w.color };
    if (dz) {
      wallWithGaps(b.min.x, ent, b.max.x, ent, h, gap, wallOpts);
      wall(b.min.x, far, b.max.x, far, h, wallOpts);
      wall(b.min.x, b.min.z, b.min.x, b.max.z, h, wallOpts);
      wall(b.max.x, b.min.z, b.max.x, b.max.z, h, wallOpts);
    } else {
      wallWithGaps(ent, b.min.z, ent, b.max.z, h, gap, wallOpts);
      wall(far, b.min.z, far, b.max.z, h, wallOpts);
      wall(b.min.x, b.min.z, b.max.x, b.min.z, h, wallOpts);
      wall(b.min.x, b.max.z, b.max.x, b.max.z, h, wallOpts);
    }
    // a floor under it all (the room's own floor, where it has one, sits a hair above)
    const fl = new THREE.Mesh(
      new THREE.PlaneGeometry(b.max.x - b.min.x, b.max.z - b.min.z),
      new THREE.MeshStandardMaterial({ color: w.floorColor ?? 0x1a0b14, roughness: 0.95 })
    );
    fl.rotation.x = -Math.PI / 2;
    fl.position.set((b.min.x + b.max.x) / 2, FLOOR - 0.06, (b.min.z + b.max.z) / 2);
    fl.receiveShadow = true;
    scene.add(fl);
    if (w.ceiling !== false) {
      const c = new THREE.Mesh(
        new THREE.PlaneGeometry(b.max.x - b.min.x, b.max.z - b.min.z),
        new THREE.MeshStandardMaterial({ color: 0x0e050b, roughness: 0.9 })
      );
      c.rotation.x = Math.PI / 2;
      c.position.set((b.min.x + b.max.x) / 2, FLOOR + h, (b.min.z + b.max.z) / 2);
      scene.add(c);
    }
    // (no light of its own in here: the room's own scene brings its lights, and every light in
    // the hall's scene is paid for by every surface of the hall)
  }

  return {
    colliders,
    secrets,
    update(t) {
      for (const a of archs) {
        const k = 0.85 + 0.15 * Math.sin(t * 2.2 + a.ph);
        a.pool.material.opacity = 0.16 + 0.08 * k;
        if (a.light) a.light.intensity = 120 + 40 * k;
      }
    },
  };
}
