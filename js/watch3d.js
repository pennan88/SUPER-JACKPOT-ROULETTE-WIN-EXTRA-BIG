// ⌚ Your watch: a big gold dress watch on your left wrist (hands3d.js), and the only place your money's
// written down that comes with you. Your chips across the dial, your level and how far you've got to the
// next one round the edge of it, how many you've had along the bottom.
//
// It's on your wrist the whole time. When money comes in (or goes for good) your arm comes up a little,
// off to the side where it's in nobody's way, and the dial's lit for a moment. Hold Tab and you have a
// proper look at it, over whatever console's in front of you (that dims till you're done: style.css
// .watch-up. A phone held up has no room beside the table's sign, so that dims for a glance: .watch-glance).
// Where the dial goes is hands3d.js's business (the poses 'glance' and 'watch').
// Putting a bet down only lights it: nobody checks their watch every time they buy a chip a new home.
// What the round came to in the end is what it shows you: your stake coming back isn't a win.

import * as THREE from 'three';
import { frameHooks, world } from './world.js';
import { hands, near, fuse } from './hands3d.js';
import { warm } from './props3d.js';
import { leaveLeft, lettering } from './paper3d.js';
import { strapOn } from './body3d.js';
import { showing } from './cardfx3d.js';

const DW = 512; // the dial's picture
const DH = 344;
const WIDE = 0.19; // the watch, along your arm (an avatar's units: about 8 cm. It's that kind of watch)
const HIGH = 0.128;
const ON_SKIN = 0.066;
const OVER_CUFF = 0.108;
const THICK = 0.012; // the strap
const SLIM = { thick: 0.005, half: 0.027 }; // …and over a cuff
const PAD = 0.06; // how far down the leather under the case goes (on your skin. On a cuff it stops at the strap: foot())
const UNDER = 0.012; // …and how far off your arm the case is: the strap goes round under it
const CLEAR = [0.026, 0.058]; // how much further off it is when your wrist's bent under it (skin, a cuff), or that'd come up through the dial
const FACE = 0.0262; // how far the glass is out from the middle of the case
const BACK = -0.008; // …and just under the back of it: the leather over a cuff is no higher than that on its way in
const IN = 0.012; // …where it ends up: in the middle of the gold
const EDGE = [WIDE / 2, HIGH / 2]; // …and where it goes in, if it comes from outside the case
const UP = 2.4; // s your arm stays up when the money changes
const DOWN = 0.3; // s your arm takes to get out of the way again
const REST = 4; // s till it comes up again by itself (a slot machine pays out all night)
const { clamp } = THREE.MathUtils;
const money = (n) => (n < 0 ? '-$' : '$') + Math.abs(Math.round(n)).toLocaleString('en-US');

const box = (w, h, r) => {
  const s = new THREE.Shape();
  const x = w / 2, y = h / 2;
  s.moveTo(-x + r, -y);
  s.lineTo(x - r, -y);
  s.absarc(x - r, -y + r, r, -Math.PI / 2, 0, false);
  s.lineTo(x, y - r);
  s.absarc(x - r, y - r, r, 0, Math.PI / 2, false);
  s.lineTo(-x + r, y);
  s.absarc(-x + r, y - r, r, Math.PI / 2, Math.PI, false);
  s.lineTo(-x, -y + r);
  s.absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5, false);
  return s;
};

/**
 * What's between the case and a strap that's over a cuff: a bit of leather, from the back of the case
 * into the strap and not a hair further, so there's nothing of it up your sleeve. Its bottom edge stays in
 * the strap wherever the case goes (foot(), below). → its outline: [along your arm, to the side, which way
 * it faces there]. Three times round: the bottom edge, one a bit higher up (but still under the case), and well into
 * the case (the gold's round it there: its back can be nearly down on your sleeve when you look at it).
 */
const SOLE = Array.from({ length: 44 }, (_, i) => {
  const c = Math.cos((i / 44) * Math.PI * 2), s = Math.sin((i / 44) * Math.PI * 2), r = 0.5 / (c ** 8 + s ** 8) ** (1 / 8);
  return [c * r * 0.042, s * r * 0.068, c ** 7, s ** 7];
});
function sole() {
  const n = SOLE.length, geo = new THREE.BufferGeometry(), pos = new Float32Array(n * 9), nor = new Float32Array(n * 9), ix = [];
  SOLE.forEach(([x, y, nx, ny], i) => {
    const l = Math.hypot(nx, ny), j = (i + 1) % n;
    for (const k of [i, i + n, i + n * 2]) pos.set([x, y, IN], k * 3), nor.set([nx / l, ny / l, 0], k * 3);
    for (const k of [0, n]) ix.push(i + k, j + k, j + k + n, i + k, j + k + n, i + k + n);
  });
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  return geo.setIndex(new THREE.BufferAttribute(new Uint16Array(ix), 1));
}
const _in = new THREE.Matrix4(), _at = new THREE.Vector3();

/** The watch: its face at +z, 12 o'clock at +y, the hand it's on at +x. */
function build(dial) {
  const g = new THREE.Group();
  const gold = '#d9a94e';
  const slab = (w, h, r, d, bevel) => new THREE.ExtrudeGeometry(box(w, h, r), { depth: d, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 8 });
  // (leather under it first, down to the strap: that's cut to fit your arm, strapOn(), and goes round under here)
  const cased = (under) =>
    fuse([
      [under, '#2a1510', 0.62, 0],
      [slab(WIDE - 0.012, HIGH - 0.012, 0.03, 0.014, 0.006), gold, 0.24, 1],
      [slab(WIDE - 0.026, HIGH - 0.026, 0.024, 0.004, 0.003).translate(0, 0, 0.018), '#f0cc7c', 0.16, 1],
      [new THREE.CylinderGeometry(0.0095, 0.0095, 0.014, 12).rotateZ(Math.PI / 2).translate(WIDE / 2 + 0.006, 0, 0.008), gold, 0.3, 1], // (the crown)
    ]);
  const whole = cased(slab(0.05, HIGH - 0.05, 0.012, PAD, 0.004).translate(0, 0, -PAD));
  const onSkin = whole.geometry, onCuff = cased(sole()).geometry;
  g.add(whole);
  const face = new THREE.ShapeGeometry(box(WIDE - 0.032, HIGH - 0.032, 0.02), 8).translate(0, 0, FACE);
  const { position: p, uv } = face.attributes;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / (WIDE - 0.032) + 0.5, p.getY(i) / (HIGH - 0.032) + 0.5);
  const m = new THREE.Mesh(face, new THREE.MeshStandardMaterial({ map: dial, emissiveMap: dial, emissive: 0xffffff, emissiveIntensity: 0.35, roughness: 0.3, metalness: 0, envMapIntensity: 0.35 }));
  g.add(m);
  near(g); // (in front of any wall, like the arm it's on; these are its own materials from here on)
  let on = null; // the arms it's on
  let strap = null;
  /** The bottom edge of the leather, into the strap (root: where in it, strapOn()). inv: from the arms to the watch. */
  const foot = (root, inv) => {
    const p = onCuff.attributes.position;
    SOLE.forEach(([x, y], i) => {
      const { x: sx, y: sy, z: sz } = root(x * 0.8, -y * 0.8, _at).applyMatrix4(inv), off = Math.hypot(sx - x, sy - y);
      // (the strap itself right across the watch, for a moment on the way up? Then this stays in the gold, too)
      p.setXYZ(i, sx, sy, Math.abs(sx) < EDGE[0] && Math.abs(sy) < EDGE[1] ? Math.min(sz, IN) : sz);
      // (up first and then across, or it'd cut through the cloth when the case is well off to one side)
      root(x * 0.8, -y * 0.8, _at, Math.hypot(off, sz) * 0.42).applyMatrix4(inv);
      // …but never further up than the back of the case. With your wrist bent, "up" from your arm is past
      // the side of it and out over the dial: then it goes straight in under the nearest edge instead.
      // (Case right on the strap? No lower than it starts, then, or it'd be up your sleeve)
      const most = Math.max(BACK, Math.min(sz, 0.001) - off * 0.15), k = clamp((_at.z - most) / 0.02, 0, 1);
      const under = (up, from, edge) => up + (clamp(from, -edge, edge) - up) * k;
      p.setXYZ(i + SOLE.length, under(_at.x, sx, EDGE[0]), under(_at.y, sy, EDGE[1]), Math.min(_at.z, most));
    });
    p.needsUpdate = true;
  };
  /** On your arm: next to your skin, or buckled over a jacket's cuff. (The cuff would cover it, and your
   *  money with it. Besides, Italian billionaires wear it like that.) Changed? A strap that fits, then. */
  const wear = (a) => {
    if (strap) strap.visible = g.visible;
    if (a.rig === on) return;
    on = a.rig;
    strap = null;
    if (!on?.fore) return void (a.worn = null);
    const out = (g.position.y = on.cuffed ? OVER_CUFF : ON_SKIN); // (how far out from the middle of your arm when you're looking at it)
    const { mesh, rise, tilt, root } = strapOn(on, 1, { thick: THICK, long: WIDE - 0.03, ...(on.cuffed && SLIM) });
    strap = mesh;
    strap.visible = g.visible;
    whole.geometry = on.cuffed ? onCuff : onSkin;
    // (at: where the arms have the watch. Your wrist turns under it when you look at it, and the leather
    // goes along. The rest of the time it's all one piece, and there's nothing to do)
    const last = [0, 0, 0, 0];
    const moved = root && ((at) => {
      g.updateMatrix();
      const e = _in.multiplyMatrices(at, g.matrix).invert().elements, { x, y, z } = root(0, 0, _at).applyMatrix4(_in);
      if (Math.abs(x - last[0]) + Math.abs(y - last[1]) + Math.abs(z - last[2]) + Math.abs(e[0] - last[3]) < 1e-4) return;
      (last[0] = x), (last[1] = y), (last[2] = z), (last[3] = e[0]);
      foot(root, _in);
    });
    a.worn = { up: rise + UNDER - out, tilt, clear: CLEAR[+on.cuffed], moved };
  };
  g.position.y = ON_SKIN;
  return { g, face: m.material, wear, out: () => g.position.y + FACE };
}

/**
 * @param state  () => { balance, worth, rounds, game, level, into (0..1 to the next level), drunk (0..4) }
 *               worth: balance and what's on the felt (or in the machine). It's still yours till the round's
 *               over, and then it moves once, by what you won or lost. rounds: how many have been, in all;
 *               game: which one the last of them was
 * @param tell   (text) => void: when you haven't an arm to look at (you're on the bull)
 */
export function startWatch({ state, tell }) {
  const c = document.createElement('canvas');
  c.width = DW;
  c.height = DH;
  const g = c.getContext('2d', { willReadFrequently: true });
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const w = build(tex);
  const a = hands();
  if (a) {
    a.wrist.add(w.g);
    // (on the back of your wrist, the right way up when your arm's across in front of you)
    w.g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, -1), new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 1, 0)));
    w.g.visible = false;
    warm(w.g, { first: true }).then(() => (w.g.visible = true));
  }

  let shown = '';
  let was = state(); // what you had when it was last looked at
  let by = 0; // the change that's on the dial, and…
  let byFor = 0; // …for how much longer
  let ofRound = false; // …and whether that was a round's (the next one's a new figure, not on top of it)
  let lit = 0;
  let up = 0; // s your arm's still up
  let rest = 0;
  let held = false; // Tab
  let looking = 0; // ⌚ tapped: s left

  function paint(s) {
    const change = byFor > 0 && by ? (by > 0 ? '+' : '') + money(by) : '';
    const key = [s.balance, s.level, Math.round(s.into * 60), s.drunk, change].join();
    if (key === shown) return;
    shown = key;
    const bg = g.createRadialGradient(DW / 2, DH * 0.42, 20, DW / 2, DH / 2, DW * 0.62);
    bg.addColorStop(0, '#16382c');
    bg.addColorStop(1, '#06120e');
    g.fillStyle = bg;
    g.fillRect(0, 0, DW, DH);
    // round the edge: how far it is to the next level, from 12 o'clock
    const x = 17, y = 17, ww = DW - 34, hh = DH - 34, r = 52;
    const round = 2 * (ww + hh - 4 * r) + 2 * Math.PI * r;
    const edge = () => {
      g.beginPath();
      g.moveTo(DW / 2, y);
      g.arcTo(x + ww, y, x + ww, y + hh, r);
      g.arcTo(x + ww, y + hh, x, y + hh, r);
      g.arcTo(x, y + hh, x, y, r);
      g.arcTo(x, y, DW / 2, y, r);
      g.lineTo(DW / 2, y);
    };
    g.lineWidth = 13;
    g.lineCap = 'butt';
    g.strokeStyle = 'rgba(240, 204, 124, 0.2)';
    edge();
    g.stroke();
    g.strokeStyle = '#f0c45c';
    g.setLineDash([round * clamp(s.into, 0, 1), round]);
    edge();
    g.stroke();
    g.setLineDash([]);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = '#e7c987';
    g.font = '700 38px Cinzel, Georgia, serif';
    g.fillText(`LEVEL ${s.level}`, DW / 2, 70);
    // your chips
    const cash = money(s.balance);
    let size = 128;
    do g.font = `800 ${size}px Inter, system-ui, sans-serif`;
    while (g.measureText(cash).width > DW - 84 && (size -= 4) > 40);
    g.fillStyle = '#fff6df';
    g.fillText(cash, DW / 2, DH / 2 + 8);
    if (change) {
      g.font = '800 52px Inter, system-ui, sans-serif';
      g.fillStyle = by > 0 ? '#6df0a4' : '#ff8a86';
      g.fillText(change, DW / 2, DH - 72);
    } else {
      // …and how many you've had: five little coupes, filling up
      for (let i = 0; i < 4; i++) {
        const cx = DW / 2 + (i - 1.5) * 50, cy = DH - 74;
        g.beginPath();
        g.moveTo(cx - 15, cy - 16);
        g.lineTo(cx + 15, cy - 16);
        g.lineTo(cx, cy + 4);
        g.closePath();
        g.strokeStyle = g.fillStyle = i < s.drunk ? '#ff9ab8' : 'rgba(231, 201, 135, 0.32)';
        g.lineWidth = 3;
        if (i < s.drunk) g.fill();
        g.stroke();
        g.beginPath();
        g.moveTo(cx, cy + 4);
        g.lineTo(cx, cy + 18);
        g.moveTo(cx - 9, cy + 18);
        g.lineTo(cx + 9, cy + 18);
        g.stroke();
      }
    }
    tex.needsUpdate = true;
  }

  lettering().then(() => (shown = '')); // (painted before the lettering had arrived? Again)

  /** Is there an arm to lift, and nothing better for it to be doing? */
  const free = () => {
    const h = hands();
    return !!h?.shown && !h.sips && h.auto === 'guard' && (!h.asked || h.asked === 'glance' || h.asked === 'watch') && !document.body.classList.contains('phone-on');
  };
  let ours = null; // the pose we asked for: only ever that one's put back
  function pose(name) {
    const h = hands();
    if (!h || (!name && !ours)) return;
    if (name ? h.asked !== name : h.asked === ours) h.pose(name);
    ours = name;
  }
  let peeking = false;
  let glancing = false; // (body.watch-glance is on)
  let clear = 0; // s till your arm's out of the way of the table's sign again

  frameHooks.push((dt) => {
    const s = state();
    const d = s.worth - was.worth, over = s.rounds !== was.rounds;
    if (s.balance !== was.balance || d) lit = 1;
    if (over && !d) byFor = 0; // (a push: you're where you were)
    if (d) {
      by = over || ofRound || byFor <= 0 ? d : by + d;
      ofRound = over;
      byFor = UP + 0.6;
      // (a machine's at it all night: for that your arm has a rest in between, whatever the dial says. Unless it's a lot)
      if (rest <= 0 || Math.abs(d) > s.worth * 0.2 || (over && s.game !== 'slots')) (up = UP), (rest = REST + UP);
      else if (up > 0 && !over) up = UP;
    }
    was = s;
    if (a) w.wear(a), (a.dial = w.out()); // (it's the dial that goes where you can see it, wherever that leaves your fist)
    // (a card's telling you what it did, right where your arm would be: that first, then your arm)
    const wait = showing();
    if (!wait) (byFor -= dt), (up -= dt);
    rest -= dt;
    looking -= dt;
    lit = Math.max(0, lit - dt * 0.35);
    paint(s);
    const look = held || looking > 0;
    w.face.emissiveIntensity = 0.35 + 0.75 * (look ? 1 : Math.min(1, lit * 1.6));
    pose(!free() ? null : look ? 'watch' : up > 0 && !wait ? 'glance' : null);
    const how = a?.shown ? a.asked : null;
    leaveLeft(how === 'watch' || how === 'glance', how === 'glance');
    if (peeking !== (how === 'watch')) document.body.classList.toggle('watch-up', (peeking = how === 'watch'));
    // (a phone held up: the dial comes up right under the table's sign, so that's gone till your arm's
    // all the way down again. The same "held up" as hands3d.js upright())
    clear = how === 'glance' && world().camera.aspect < 1.15 ? DOWN : clear - dt;
    if (glancing !== clear > 0) document.body.classList.toggle('watch-glance', (glancing = clear > 0));
  });

  /** A look at it: for as long as Tab's down, or (secs) for a moment. */
  function look(on, secs = 0) {
    if (on && !held && looking <= 0 && !free()) {
      const s = state();
      return tell(`⌚ ${money(s.balance)} in chips · Level ${s.level}`);
    }
    if (secs) looking = on ? secs : 0;
    else held = on;
  }
  const typing = () => {
    const el = document.activeElement;
    return !!el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
  };
  addEventListener('keydown', (e) => {
    if (e.code !== 'Tab' || e.ctrlKey || e.metaKey || e.altKey || typing()) return;
    if (document.querySelector('dialog[open]') || document.body.classList.contains('phone-on') || document.documentElement.classList.contains('ld-on')) return;
    e.preventDefault(); // (not off round the page's buttons)
    if (!e.repeat) look(true);
  });
  addEventListener('keyup', (e) => e.code === 'Tab' && (held = false));
  addEventListener('blur', () => (held = false));

  return { look: () => look(looking <= 0, 3) };
}
