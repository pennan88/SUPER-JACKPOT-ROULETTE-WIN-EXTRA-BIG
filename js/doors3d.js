// 🚪 The other rooms, as doorways on the casino floor: neon arches facing the roulette table.
// Walk through one (or click it from close by) and you're in that room. The slot machines
// themselves lead to Dragon Rush too.

import * as THREE from 'three';

const FLOOR_Y = -8;
const CENTRE_Z = 4; // the table's middle, as in scenery.js

export const DOORS = [
  { id: 'pong', name: 'BEER PONG', emoji: '🍺', color: '#ffd23f', a: -50 },
  { id: 'blackjack', name: 'BLACKJACK', emoji: '🃏', color: '#3fa9ff', a: -17 },
  { id: 'rodeo', name: "OL' PAYOUT", emoji: '🐂', color: '#ffa040', a: 17 },
  { id: 'slots', name: 'DRAGON RUSH', emoji: '🐉', color: '#ff2d9a', a: 50 },
];

function signTexture({ name, emoji, color }) {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#120612';
  g.beginPath();
  g.roundRect(8, 8, 1008, 240, 40);
  g.fill();
  g.lineWidth = 12;
  g.strokeStyle = color;
  g.shadowColor = color;
  g.shadowBlur = 30;
  g.stroke();
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = '900 120px Inter, system-ui, sans-serif';
  g.fillStyle = '#fff8e8';
  g.shadowBlur = 40;
  g.fillText(`${emoji} ${name}`, 512, 136, 960);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function shimmerTexture(color) {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 256;
  const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, 'rgba(255,255,255,0)');
  gr.addColorStop(0.5, color);
  gr.addColorStop(1, 'rgba(255,255,255,0.9)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 256);
  for (let i = 0; i < 40; i++) {
    g.fillStyle = `rgba(255,255,255,${0.2 + Math.random() * 0.5})`;
    g.fillRect(Math.random() * 64, Math.random() * 256, 2, 6 + Math.random() * 20);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/**
 * @param wheel   the roulette scene
 * @param onEnter (id) => true if you went in, false if something stopped you
 */
export function createDoors(wheel, { onEnter }) {
  const R = 37;
  const doors = [];
  const gold = new THREE.MeshStandardMaterial({ color: 0xd9ab52, metalness: 1, roughness: 0.3 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x1a0a14, roughness: 0.5, metalness: 0.4 });
  for (const d of DOORS) {
    const a = THREE.MathUtils.degToRad(d.a);
    const g = new THREE.Group();
    g.position.set(R * Math.sin(a), FLOOR_Y, CENTRE_Z + R * Math.cos(a));
    g.rotation.y = a + Math.PI; // its front (+z) faces the table
    const W = 9;
    const H = 15;
    for (const sx of [-1, 1]) {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(1.4, H, 1.4), dark);
      pillar.position.set(sx * (W / 2 + 0.7), H / 2, 0);
      pillar.castShadow = true;
      g.add(pillar);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.4, 1.7), gold);
      cap.position.set(sx * (W / 2 + 0.7), H, 0);
      g.add(cap);
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.16, H - 0.6, 0.16), new THREE.MeshBasicMaterial({ color: d.color }));
      strip.position.set(sx * (W / 2 + 0.05), H / 2, 0.72);
      g.add(strip);
    }
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(W + 3.2, 3.4, 1.6), dark);
    lintel.position.set(0, H + 1.5, 0);
    g.add(lintel);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(W + 2.6, (W + 2.6) / 4), new THREE.MeshBasicMaterial({ map: signTexture(d), toneMapped: false }));
    sign.position.set(0, H + 1.5, 0.82);
    g.add(sign);
    const back = sign.clone();
    back.position.z = -0.82;
    back.rotation.y = Math.PI;
    g.add(back);
    // the shimmering doorway itself
    const tex = shimmerTexture(d.color);
    tex.repeat.set(3, 1);
    const portal = new THREE.Mesh(
      new THREE.PlaneGeometry(W, H),
      new THREE.MeshBasicMaterial({ map: tex, color: d.color, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })
    );
    portal.position.set(0, H / 2, 0);
    portal.userData.door = d.id;
    g.add(portal);
    // a glow on the carpet in front
    const pool = new THREE.Mesh(
      new THREE.CircleGeometry(6, 40),
      new THREE.MeshBasicMaterial({ color: d.color, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(0, 0.03, 2.5);
    g.add(pool);
    const light = new THREE.PointLight(d.color, 120, 30, 1.6);
    light.position.set(0, H * 0.6, 4);
    g.add(light);
    wheel.scene.add(g);
    doors.push({ ...d, group: g, portal, tex, cooldown: 0 });
  }

  const colliders = [];
  for (const d of doors) {
    for (const sx of [-1, 1]) {
      const p = new THREE.Vector3(sx * 5.2, 0, 0).applyEuler(d.group.rotation).add(d.group.position);
      colliders.push({ circle: [p.x, p.z, 1.1] });
    }
  }

  const local = new THREE.Vector3();
  wheel.onFrame((dt, t) => {
    for (const d of doors) {
      d.tex.offset.y = -t * 0.35;
      d.portal.material.opacity = 0.45 + 0.15 * Math.sin(t * 2.4 + d.a);
      d.cooldown = Math.max(0, d.cooldown - dt);
    }
  });

  return {
    colliders,
    /** call every frame with where you stand: walking through a doorway takes you in */
    check(pos) {
      for (const d of doors) {
        if (d.cooldown > 0) continue;
        local.copy(pos).sub(d.group.position);
        local.applyAxisAngle(new THREE.Vector3(0, 1, 0), -d.group.rotation.y);
        // in the doorway, or crossed it since last frame (walking fast)
        const crossed = d.lastZ != null && Math.sign(d.lastZ) !== Math.sign(local.z) && Math.abs(local.z - d.lastZ) < 3;
        const inside = Math.abs(local.x) < 4.4 && (Math.abs(local.z) < 1.6 || crossed);
        d.lastZ = local.z;
        if (inside) {
          d.cooldown = 2;
          d.lastZ = null;
          return d.id;
        }
      }
      return null;
    },
    pick(ray) {
      const hit = ray.intersectObjects(doors.map((d) => d.portal), false)[0];
      return hit ? { door: hit.object.userData.door, distance: hit.distance } : null;
    },
    enter: onEnter,
    byId: (id) => doors.find((d) => d.id === id),
  };
}
