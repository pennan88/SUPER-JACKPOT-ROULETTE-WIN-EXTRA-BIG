// 🏷️ What used to be written along the top of the window, on things you can walk up to: a little brass
// plate on the rail of the table you're at (what you've got on it, and how the night's going there), a
// coaster beside your chips (what you've had, and the way to a glass of water), the stock ticker as a
// real LED strip along the atrium's gallery, and over that the casino's own name, straight ahead of you.
//
// They're there the whole time and drawn once each; only a number that's changed is painted again.

import * as THREE from 'three';
import { world, wingById, frameHooks } from './world.js';
import { addProp, hitSphere, warm } from './props3d.js';
import { ATRIUM } from './floorplan.js';
import { lettering } from './paper3d.js';
import { waterPrice } from './worldcards.js';

const SANS = 'Inter, "Segoe UI Emoji", system-ui, sans-serif';
const CAPS = 'Cinzel, Georgia, serif';
const money = (n) => (n < 0 ? '-$' : '$') + Math.abs(Math.round(n)).toLocaleString('en-US');
const signed = (n) => (n > 0 ? '+' : '') + money(n);

function paper(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true });
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return { c, g, tex };
}
/** A solid slab with a picture on its face (+z), its sides the picture's corner colour. */
function slab(w, h, d) {
  const g = new THREE.BoxGeometry(w, h, d);
  const { normal: n, uv } = g.attributes;
  for (let i = 0; i < n.count; i++) if (n.getZ(i) < 0.9) uv.setXY(i, 0.004, 0.996);
  return g.translate(0, 0, -d / 2);
}

// ---------- 🏷️ the brass plates ----------
const PW = 512;
const PH = 168;
function brass(size) {
  const { g, tex } = paper(PW, PH);
  // (brushed, not a mirror: it has to be read, not looked into)
  const m = new THREE.Mesh(slab(size, (size * PH) / PW, size * 0.035), new THREE.MeshStandardMaterial({ map: tex, metalness: 0.55, roughness: 0.36, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.14 }));
  m.name = 'brass plate';
  let says = '';
  const engrave = (text, x, y, font, color) => {
    g.font = font;
    g.fillStyle = 'rgba(255, 246, 210, 0.75)';
    g.fillText(text, x + 1.5, y + 2);
    g.fillStyle = color;
    g.fillText(text, x, y);
  };
  return {
    m,
    again: () => (says = ''),
    write(on, night) {
      const key = on + '|' + night;
      if (key === says) return;
      says = key;
      const gr = g.createLinearGradient(0, 0, PW, PH);
      ['#e8c776', '#cfa24a', '#f0d48c', '#c1923c'].forEach((c, i) => gr.addColorStop(i / 3, c));
      g.fillStyle = gr;
      g.fillRect(0, 0, PW, PH);
      g.strokeStyle = 'rgba(70, 42, 8, 0.7)';
      g.lineWidth = 3;
      g.strokeRect(11, 11, PW - 22, PH - 22);
      g.fillStyle = 'rgba(70, 42, 8, 0.6)';
      g.fillRect(PW / 2 - 1, 34, 2, PH - 68);
      for (const x of [24, PW - 24]) for (const y of [24, PH - 24]) g.beginPath(), g.arc(x, y, 5, 0, 7), g.fill(); // (its four little screws)
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      [['ON THE TABLE', money(on), '#2a1703'], ['TONIGHT', signed(night), night < 0 ? '#7a0f16' : night > 0 ? '#0b4f28' : '#2a1703']].forEach(([head, sum, color], i) => {
        const x = PW * (0.27 + i * 0.46);
        engrave(head, x, 50, `700 23px ${CAPS}`, '#4a2c08');
        let size = 58;
        do g.font = `800 ${size}px ${SANS}`;
        while (g.measureText(sum).width > PW * 0.39 && (size -= 3) > 20);
        engrave(sum, x, 104, `800 ${size}px ${SANS}`, color);
      });
      tex.needsUpdate = true;
    },
  };
}

// ---------- 🍸 the coaster ----------
function coaster() {
  const { g, tex } = paper(256, 256);
  const geo = new THREE.CylinderGeometry(1, 1, 0.12, 40);
  const { normal: n, uv } = geo.attributes;
  for (let i = 0; i < n.count; i++) if (n.getY(i) < 0.9) uv.setXY(i, 0.5, 0.965); // (the edge: the colour of the rim)
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.16 }));
  m.name = 'coaster';
  let says = '';
  return {
    m,
    again: () => (says = ''),
    write({ count, last, level, face, k, tab }) {
      const cost = waterPrice() ? `$${waterPrice()}` : 'free';
      const key = [count, last, level, Math.round(k * 40), tab, cost].join();
      if (key === says) return;
      says = key;
      g.fillStyle = '#5a1020';
      g.fillRect(0, 0, 256, 256);
      g.fillStyle = '#f3e7cc';
      g.beginPath();
      g.arc(128, 128, 104, 0, 7);
      g.fill();
      // round the rim: how far gone you are
      g.lineWidth = 9;
      g.strokeStyle = 'rgba(243, 231, 204, 0.25)';
      g.beginPath();
      g.arc(128, 128, 114, 0, 7);
      g.stroke();
      if (k > 0) {
        g.strokeStyle = k > 0.65 ? '#ff5a5a' : '#ffc857';
        g.beginPath();
        g.arc(128, 128, 114, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, k));
        g.stroke();
      }
      g.fillStyle = '#5a1020';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = `64px ${SANS}`;
      g.fillText(count ? last : '💧', 128, 88);
      g.font = `800 34px ${SANS}`;
      g.fillText(count ? `× ${count} ${face}` : 'WATER', 128, 144);
      g.font = `700 22px ${SANS}`;
      g.fillText(tab ? `🧾 ${tab}` : count ? `water ${cost}` : cost, 128, 184, 170);
      tex.needsUpdate = true;
    },
  };
}

// the blackjack table's rail (blackjack3d.js buildTable: a padded tube round the players' side): how far
// round it goes, from where, how high its middle is, and how far out of that something lying on it is
const RAIL = { r: 3.8, back: -1.9, y: -0.35, over: 0.17 + 0.03 };
const LEAN = 0.95;

// ---------- 🎰 the casino's name, in lights ----------
const SIGN_W = 62;
function nameSign() {
  const { c, g, tex } = paper(2048, 420);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(SIGN_W, (SIGN_W * 420) / 2048), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, alphaTest: 0.5, fog: false }));
  m.name = 'casino sign';
  return {
    m,
    write(name, sub) {
      const W = c.width, H = c.height;
      g.clearRect(0, 0, W, H);
      g.fillStyle = '#16060c';
      g.beginPath();
      g.roundRect(10, 10, W - 20, H - 20, 60);
      g.fill();
      g.save();
      g.lineWidth = 12;
      g.strokeStyle = '#ffcf5e';
      g.shadowColor = '#ff9a2e';
      g.shadowBlur = 24;
      g.stroke();
      g.restore();
      // a row of bulbs all the way round
      g.fillStyle = '#fff3c4';
      for (let x = 80; x <= W - 80; x += 59) for (const y of [40, H - 40]) g.beginPath(), g.arc(x, y, 9, 0, 7), g.fill();
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      const line = (text, y, size, font, color, glow) => {
        do g.font = `900 ${size}px ${font}`;
        while (g.measureText(text).width > W - 260 && (size -= 6) > 40);
        g.shadowColor = glow;
        g.shadowBlur = 34;
        g.fillStyle = color;
        g.fillText(text, W / 2, y);
        g.shadowBlur = 0;
      };
      line(name.toUpperCase(), 178, 176, CAPS, '#ffe9b0', '#ff8a1e');
      line(sub.toUpperCase(), 314, 78, SANS, '#ffb3d6', '#ff2d8a');
      tex.needsUpdate = true;
    },
  };
}

/**
 * @param board      the LED board (props3d.js createBoard): the strip along the gallery is its ticker
 * @param sums       (game) => { on, night }: 'roulette' | 'blackjack' | 'slots'
 * @param seatTurn   () => how far round the blackjack table your stool is (radians)
 * @param drinks     () => { count, last, level, face, k, tab }
 * @param onCoaster  () => void; coasterLabel () => what it says when you look at it
 * @param onTicker   () => void: a click on the strip
 */
export function createFixtures({ board, sums, seatTurn, drinks, onCoaster, coasterLabel, onTicker }) {
  const W = world();
  const scene = W.scene;
  /** Into a scene, but not drawn till its shader's ready: no hitch the first time you look its way. */
  const hang = (m, into = scene, opts = {}) => {
    m.visible = false;
    into.add(m);
    warm(m, { target: into, ...opts }).then(() => (m.visible = true));
  };

  // the roulette table's plate and your coaster: on the rails either side of the felt; in a window
  // that's taller than it's wide you can't see those, so they're on the rail under your chips
  const plate = brass(3.3);
  const mat = coaster();
  hang(plate.m);
  hang(mat.m);
  let tallWas = null;
  let shape = 0;
  function lay(aspect) {
    if (aspect === shape) return;
    shape = aspect;
    const tall = aspect < 1.15;
    if (tall !== tallWas) bay(tall);
    tallWas = tall;
    if (tall) {
      plate.m.scale.setScalar(0.72);
      plate.m.position.set(-1.0, 0.66, 14.8);
      plate.m.rotation.set(-0.95, 0, 0);
      mat.m.scale.set(0.55, 1, 0.55);
      mat.m.position.set(1.35, 0.56, 14.85);
    } else {
      // (as near you as you can see all of it from your spot: the narrower the window, the further up the rail)
      const up = (1.778 / aspect) ** 1.25;
      plate.m.scale.setScalar(0.91);
      plate.m.position.set(-11.2, 0.92, Math.min(8.3, 17.2 - 9.65 * up));
      plate.m.rotation.set(-0.5, 0.8, 0, 'YXZ');
      mat.m.scale.set(0.95, 1, 0.95);
      mat.m.position.set(11.35, 0.56, Math.min(8.6, 17.2 - 8.6 * up));
    }
  }
  addProp({
    pick(ray) {
      if (!mat.m.visible) return null;
      const d = hitSphere(ray, mat.m.position, tallWas ? 0.6 : 0.95);
      return d == null || d > 30 ? null : { distance: d, label: coasterLabel(), use: onCoaster };
    },
  });

  // the machines you sit down at have one too, in their own rooms
  const rooms = [
    { id: 'blackjack', size: 0.4, put: (m) => {
      // (lying on top of the padded rail, leaning back like the console, just left of it whichever stool
      // you're on. On the last one there's no more rail that side: it's on your right there)
      const a = seatTurn(), left = a - 0.24;
      const at = left < -1.5 ? a + 0.24 : left;
      const r = RAIL.r + RAIL.over * Math.cos(LEAN);
      m.position.set(Math.sin(at) * r, RAIL.y + RAIL.over * Math.sin(LEAN), RAIL.back + Math.cos(at) * r);
      m.rotation.set(-LEAN, at, 0, 'YXZ');
    } },
    { id: 'slots', size: 1.15, put: (m) => (m.position.set(-3.0, -1.05, 0.58), m.rotation.set(0, 0.6, 0)) },
  ].map((p) => ({ ...p, plate: brass(p.size), room: null }));

  // the ticker, right across the side of the atrium you're facing: under the gallery's front, in front of
  // the columns, over the way in from the Strip. (The doors are twice as far off: nobody could read it
  // there.) The three bays in the middle: the ones either side have the rooms' names on (atrium3d.js)
  const [front, under] = [ATRIUM.z0 + 4, ATRIUM.gallery.floor - 10.6];
  const LONG = 148, BAY = 42;
  const strip = board.strip(LONG, 6);
  strip.position.set(0, under, front + 0.35);
  hang(strip);
  const frame = new THREE.Mesh(new THREE.BoxGeometry(LONG + 1, 6.8, 0.9), new THREE.MeshStandardMaterial({ color: 0x15110e, roughness: 0.45, metalness: 0.6 }));
  frame.position.set(0, under, front - 0.3);
  hang(frame);
  /** Your window's taller than it's wide: only the bay in the middle, between its two columns. (All three
   *  of them, and it'd go from one side of your phone to the other, like something stuck on the glass.) */
  function bay(tall) {
    const k = tall ? BAY / LONG : 1;
    strip.scale.x = k;
    frame.scale.x = tall ? (BAY + 1) / (LONG + 1) : 1;
    const { position: p, uv } = strip.geometry.attributes;
    for (let i = 0; i < uv.count; i++) uv.setX(i, 0.5 + (p.getX(i) / LONG) * k);
    uv.needsUpdate = true;
  }
  addProp({
    pick(ray) {
      const far = ray.far;
      ray.far = 260; // (you can read it from your table)
      const h = strip.visible && ray.intersectObject(strip, false)[0];
      ray.far = far;
      return h ? { distance: h.distance, label: '📈 <b>The Fake Stock Exchange</b> · click: Stonks', use: onTicker } : null;
    },
  });

  const sign = nameSign();
  // (standing on the ticker, on the gallery's front: over the avenue, straight ahead from your table)
  sign.m.position.set(0, under + 3.6 + (SIGN_W * 420) / 2048 / 2, front - 0.5);
  hang(sign.m);

  // (engraved before the lettering had arrived? Again, in the right one)
  lettering().then(() => {
    for (const p of [plate, mat, ...rooms.map((r) => r.plate)]) p.again();
    if (named) sign.write(...named);
  });
  let named = null;

  frameHooks.push(() => {
    lay(W.camera.aspect);
    const r = sums('roulette');
    plate.write(r.on, r.night);
    mat.write(drinks());
    for (const p of rooms) {
      const w = wingById(p.id);
      const room = w?.room;
      if (room?.scene && room !== p.room) {
        p.room = room;
        hang(p.plate.m, room.scene, { planes: w.planes });
      }
      if (!room || !w.drawn) continue;
      p.put(p.plate.m);
      const s = sums(p.id);
      p.plate.write(s.on, s.night);
    }
  });

  return {
    /** What the casino's called tonight (it's yours to rename, if you own it: house.js). */
    name(...says) {
      named = says;
      sign.write(...says);
    },
    /** Where the coaster is in your view (page px), for a drink to land on; null: it isn't. */
    coasterAt(v = new THREE.Vector3()) {
      v.copy(mat.m.position).project(W.camera);
      return v.z < 1 && Math.abs(v.x) < 1 && Math.abs(v.y) < 1 ? v : null;
    },
  };
}
