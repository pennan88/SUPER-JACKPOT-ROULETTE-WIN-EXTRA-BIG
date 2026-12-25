// 🐉 The Dragon Rush cabinet, standing there: lacquer and gold (carved ahead of time: treasure.js), its
// dragon, its lanterns, the thin lines of light that run with the game, the buttons on its deck that
// really go down, the display, the two slim glasses, the lever and the coins. slots3d.js plays the
// game behind its glass; slots.js says what's written on it. Measurements: dragonplan.js.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BELLY, DECK, HEAD, KEYS, KEY_UP, LANTERNS, LANTERN_DROP, LEVER, PEARL, PLAQUE, SIDES, STRIP } from './dragonplan.js';
import { carved, finish, treasure } from './treasure.js';
import { CAPS, DISPLAY, KEYCAPS, PANE, SIGN_UV, canvas, glowTexture, paintCap, paintDisplay, paintLeft, paintRight, paintSigns, tex } from './dragonglass.js';
import { bumpy } from './roomkit.js';

const { damp } = THREE.MathUtils;
const JAW = [-0.16 * HEAD.k, -0.08 * HEAD.k]; // the hinge

// ---------------------------------------------------------------- 💡 the thin lines of light
// (u runs along each one, v says which it is: 0 round the reels, 1 and 2 round the glasses, 3 the
// plinth, 4 round the belly, 5 across the deck)
const LED_VERT = 'varying vec2 vU; void main() { vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const LED_FRAG = /* glsl */ `
uniform float uTime, uMode, uSpin, uWin;
varying vec2 vU;
void main() {
  float id = floor(vU.y + 0.5);
  float u = vU.x;
  float way = mod(id, 2.0) < 0.5 ? 1.0 : -1.0;
  // resting: a slow breath, one soft glint going round
  float glint = pow(0.5 + 0.5 * cos(6.2832 * (u - way * uTime * 0.07)), 24.0);
  float k = 0.3 + 0.07 * sin(uTime * 1.1 + id) + 0.65 * glint;
  // reels going: three comets chasing round
  float comet = pow(fract(u * 3.0 - way * uTime * 1.3), 5.0);
  k = mix(k, 0.16 + 1.5 * comet, uSpin);
  // a win: everything alight, beating, sparks running both ways
  float run = max(pow(fract(u * 6.0 - uTime * 1.6), 4.0), pow(fract(-u * 6.0 - uTime * 1.6), 4.0));
  k = mix(k, 0.75 + 0.5 * sin(uTime * 13.0) + 1.3 * run, clamp(uWin, 0.0, 1.0));
  vec3 warm = mix(vec3(1.0, 0.3, 0.06), vec3(1.0, 0.62, 0.24), clamp(k - 0.4, 0.0, 1.0));
  vec3 night = 0.5 + 0.5 * cos(6.2832 * (vec3(0.02, 0.62, 0.36) + 0.16 * sin(6.2832 * (u - uTime * 0.12)) ));
  vec3 c = mix(warm, mix(vec3(0.85, 0.16, 1.0), night, 0.35), uMode);
  gl_FragColor = vec4(c * min(k, 1.15) * 1.1, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** The buttons, all one mesh: each a cushion of lit glass with its word let into it. */
function keyCaps() {
  const geos = KEYS.map((k, i) => {
    const w = k.r ? 2 * k.r : k.w;
    const h = k.r ? 2 * k.r : k.h;
    const rad = k.r ? k.r : 0.09;
    const seg = k.r ? 9 : 5;
    const line = [];
    for (const [sx, sy, a0] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]])
      for (let j = 0; j <= seg; j++) {
        const a = (a0 + j / seg) * (Math.PI / 2);
        line.push([sx * (w / 2 - rad) + Math.cos(a) * rad, sy * (h / 2 - rad) + Math.sin(a) * rad, Math.cos(a), Math.sin(a)]);
      }
    const n = line.length;
    const [cx, cy, cw, ch] = CAPS[k.id];
    const P = [];
    const U = [];
    const I = [];
    // (how far in from the edge, how high: down the side, round the shoulder, a top that's ever so slightly domed)
    const rings = [[0.005, -0.02], [0.005, 0.7], [0.02, 0.9], [0.045, 1], [Math.min(w, h) * 0.3, 1.09]];
    for (const [inset, up] of rings)
      for (const [x, y, nx, ny] of line) {
        const px = x - nx * inset;
        const py = y - ny * inset;
        P.push(px, py, KEY_UP * up);
        U.push((cx + (px / w + 0.5) * cw) / KEYCAPS.w, 1 - (cy + (0.5 - py / h) * ch) / KEYCAPS.h);
      }
    P.push(0, 0, KEY_UP * 1.12);
    U.push((cx + cw / 2) / KEYCAPS.w, 1 - (cy + ch / 2) / KEYCAPS.h);
    for (let r = 0; r < rings.length - 1; r++)
      for (let j = 0; j < n; j++) {
        const a = r * n + j;
        const b = r * n + ((j + 1) % n);
        I.push(a, b, b + n, a, b + n, a + n);
      }
    const last = (rings.length - 1) * n;
    for (let j = 0; j < n; j++) I.push(last + j, last + ((j + 1) % n), last + n);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
    g.setAttribute('aKey', new THREE.Float32BufferAttribute(new Float32Array(P.length / 3).fill(i), 1));
    g.setIndex(I);
    g.computeVertexNormals();
    return g.translate(k.x, -k.v, 0);
  });
  const all = mergeGeometries(geos);
  for (const g of geos) g.dispose();
  return all;
}

/** 🏮 The lantern's points in two lots: its silk (lit from inside), and the gold, jade and tassel round it.
 *  Only the silk's a lamp, so only the silk glows, and the ribs stay sharp in front of it. */
function silkFirst(g) {
  const { index, attributes } = g;
  if (g.groups.length || !index || !attributes.aSurf) return;
  const lit = [];
  const rest = [];
  for (let i = 0; i < index.count; i += 3) {
    const t = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
    (attributes.aSurf.getW(t[0]) > 0.1 ? lit : rest).push(...t);
  }
  g.setIndex(new THREE.BufferAttribute(new Uint16Array([...lit, ...rest]), 1));
  g.addGroup(0, lit.length, 0);
  g.addGroup(lit.length, rest.length, 1);
}

export class DragonCab {
  /** kinds: the jewels (dragonboard.js), to hang the real ones on the glasses. */
  constructor(scene, kinds) {
    const g = (this.group = new THREE.Group());
    scene.add(g);
    this.kinds = kinds;
    this.gold = finish();
    const add = (name, mat, to = g) => {
      const m = new THREE.Mesh(carved(name), mat);
      to.add(m);
      return m;
    };
    add('cabinet', this.gold);
    this.scales = finish({ scales: true });
    add('dragon', this.scales);
    // its head: it breathes, it looks about, and when you win it wakes up
    this.eyes = finish();
    const head = (this.head = new THREE.Group());
    head.position.set(...HEAD.at);
    head.rotation.y = -HEAD.yaw;
    g.add(head);
    add('head', this.eyes, head);
    this.jaw = new THREE.Group();
    this.jaw.position.set(...JAW, 0);
    head.add(this.jaw);
    add('jaw', this.eyes, this.jaw).position.set(-JAW[0], -JAW[1], 0);
    add('leather', bumpy(new THREE.MeshStandardMaterial({ color: 0x24040a, roughness: 0.46 }), 'leather', 2));

    // 🔥 the pearl it's after
    this.pearl = add('pearl', finish());
    this.pearl.position.set(...PEARL);
    const halo = (color, size, at, to = g) => {
      const m = new THREE.Mesh((this._plane ||= new THREE.PlaneGeometry(1, 1)), new THREE.MeshBasicMaterial({ map: (this._halo ||= glowTexture('rgba(255,255,255,0.85)')), color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
      m.scale.setScalar(size);
      m.position.set(...at);
      m.renderOrder = 3;
      to.add(m);
      return m;
    };
    this.pearlGlow = halo(0xff8a3c, 1.1, [PEARL[0], PEARL[1], PEARL[2] - 0.05]);

    // 🏮 the lanterns: the two lights that warm the lacquer hang in them (slots3d.js puts them there)
    this.silk = finish();
    this.silk.userData.shine = 5;
    treasure.then(() => silkFirst(carved('lantern')));
    this.lanterns = LANTERNS.map((at, i) => {
      const L = add('lantern', [this.silk, this.gold]);
      L.position.set(...at);
      halo(0xff6a24, 1.9, [0, -LANTERN_DROP + 0.05, 0.02], L).userData.i = i;
      return L;
    });

    // 💡 the light lines
    this.led = { uTime: { value: 0 }, uMode: { value: 0 }, uSpin: { value: 0 }, uWin: { value: 0 } };
    add('leds', new THREE.ShaderMaterial({ userData: { shine: 3 }, uniforms: this.led, vertexShader: LED_VERT, fragmentShader: LED_FRAG }));

    // the sign over the eaves and the belly glass: one picture, one draw
    const [sc, sg] = canvas(1024, 512, true);
    paintSigns(sg);
    const quad = (w, h, [u0, v0, u1, v1], tilt, [x, y, z]) => {
      const p = new THREE.PlaneGeometry(w, h);
      const uv = p.attributes.uv;
      for (let i = 0; i < 4; i++) uv.setXY(i, u0 + uv.getX(i) * (u1 - u0), v0 + uv.getY(i) * (v1 - v0));
      return p.rotateX(-tilt).translate(x, y, z);
    };
    this.signs = new THREE.Mesh(mergeGeometries([quad(PLAQUE.w, PLAQUE.h, SIGN_UV.plaque, PLAQUE.tilt, PLAQUE.at), quad(BELLY.w, BELLY.h, SIGN_UV.belly, 0, BELLY.at)]), this.lit(tex(sc)));
    this.signs.material.userData.shine = 2; // (letters full of light, not a picture on a screen)
    g.add(this.signs);

    // ---- the deck: everything on it lies in one group (x across, y up its slope, z up off it)
    const deck = (this.deck = new THREE.Group());
    deck.position.set(...DECK.back);
    deck.rotation.x = DECK.a - Math.PI / 2;
    g.add(deck);
    const [dc, dg] = canvas(DISPLAY.w, DISPLAY.h, true);
    this.display = { g: dg, t: tex(dc), say: { credit: '$0', bet: '$0', msg: '', win: 'WIN $0' }, key: '', at: 0 };
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(STRIP.w, STRIP.h), this.lit(this.display.t));
    strip.position.set(STRIP.x, -STRIP.v, 0.012);
    deck.add(strip);
    const [kc, kg] = canvas(KEYCAPS.w, KEYCAPS.h, true);
    this.caps = { g: kg, t: tex(kc), said: {} };
    this.keyU = { uPress: { value: new Float32Array(KEYS.length) }, uLit: { value: new Float32Array(KEYS.length).fill(0.5) } };
    const km = new THREE.MeshStandardMaterial({ map: this.caps.t, emissiveMap: this.caps.t, emissive: 0xffffff, roughness: 0.16, metalness: 0 });
    km.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, this.keyU);
      const n = KEYS.length;
      sh.vertexShader =
        `attribute float aKey;\nuniform float uPress[${n}];\nuniform float uLit[${n}];\nvarying float vLit;\n` +
        sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n\tint key = int(aKey + 0.5);\n\ttransformed.z -= uPress[key] * ${(KEY_UP * 0.62).toFixed(4)};\n\tvLit = uLit[key];`);
      sh.fragmentShader = 'varying float vLit;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n\ttotalEmissiveRadiance *= vLit;\n\tdiffuseColor.rgb *= 0.35 + 0.4 * min(vLit, 1.0);');
    };
    km.customProgramCacheKey = () => 'dragon-keys';
    deck.add(new THREE.Mesh(keyCaps(), km));
    this.keys = KEYS.map((k) => ({ ...k, off: false, hot: false, press: 0, held: 0, lit: 0.5, hover: false }));

    // ---- the two slim glasses, with real jewels on them
    this.panes = {};
    for (const side of ['left', 'right']) {
      const S = SIDES[side];
      const [c, cg] = canvas(PANE.w, PANE.h, true);
      const t = tex(c);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(S.w, S.h), this.lit(t));
      m.position.set(...S.at);
      m.rotation.y = S.yaw;
      g.add(m);
      this.panes[side] = { g: cg, t, mesh: m, key: '', jewels: [] };
    }

    // ---- the lever
    this.ruby = finish();
    this.lever = add('lever', this.ruby);
    this.lever.position.set(...LEVER.at);
    this.leverGlow = halo(0xff2a44, 0.9, [0, LEVER.arm, 0], this.lever);

    // 🪙 coins, for when it's a big one
    this.coins = new THREE.InstancedMesh(carved('coin'), this.gold, 90);
    this.coins.frustumCulled = false;
    this.coins.count = 0;
    this.coinData = [];
    g.add(this.coins);

    this.wake = 0; // how awake the dragon is
    this.wakeTo = 0;
    this.win = 0; // how much is going on (0 none … 3 a jackpot)
    this.winEnd = 0;
    this.spin = 0;
    this.spinning = false;
    this.mode = 0;
    this._m = new THREE.Matrix4();
    this._q = new THREE.Quaternion();
    this._e = new THREE.Euler();
    this._v = new THREE.Vector3();
    this._s = new THREE.Vector3();
    for (const k of KEYS) this.cap(k.id, k.text, false);
    // (the words are fitted to their caps by measuring them: if their font's not here yet, once more when it is)
    const face = '800 36px Cinzel';
    if (document.fonts && !document.fonts.check(face))
      document.fonts.load(face).then(() => {
        for (const [id, key] of Object.entries(this.caps.said)) {
          const [text, hot] = key.split('|');
          delete this.caps.said[id];
          this.cap(id, text, hot === 'true');
        }
      }, () => {});
    this.paint(performance.now(), true);
    this.left({ bonus: false, free: 0, freeWin: '$0', from: '$0', off: false, wins: [] });
    this.right({ bonus: false });
  }
  // (a picture that's lit from behind)
  lit(map) {
    return new THREE.MeshBasicMaterial({ map, toneMapped: false, color: 0xe8e8e8 });
  }

  // ---------- what's written on it ----------
  /** The display on the deck: any of { credit, bet, msg, win }. */
  say(o) {
    Object.assign(this.display.say, o);
  }
  paint(now, always = false) {
    const D = this.display;
    if (!always && now - D.at < 45) return; // (a count-up: a couple of dozen pictures a second is plenty)
    const key = Object.values(D.say).join('|');
    if (key === D.key) return;
    D.key = key;
    D.at = now;
    paintDisplay(D.g, D.say);
    D.t.needsUpdate = true;
  }
  /** What's on a button. */
  cap(id, text, hot) {
    const key = `${text}|${!!hot}`;
    if (this.caps.said[id] === key) return;
    this.caps.said[id] = key;
    paintCap(this.caps.g, id, { text, hot });
    this.caps.t.needsUpdate = true;
  }
  /** How the buttons are: { spin: { off, hot, text } … }. */
  setKeys(state) {
    for (const k of this.keys) {
      const s = state[k.id];
      if (!s) continue;
      k.off = !!s.off;
      k.hot = !!s.hot;
      this.cap(k.id, s.text ?? k.text, k.hot);
    }
  }
  left(o) {
    this.pane('left', paintLeft, o);
  }
  right(o) {
    this.pane('right', paintRight, o);
  }
  pane(side, paint, o) {
    const P = this.panes[side];
    const key = JSON.stringify(o);
    if (key === P.key) return;
    P.key = key;
    const S = SIDES[side];
    const list = paint(P.g, o);
    P.t.needsUpdate = true;
    this.hangOn(P, list, PANE.w, PANE.h, S.w, S.h, 0.05);
  }
  /** Hang real jewels on a picture: list [{ id, x, y, s }] in its own pixels (w × h of them, on a sheet ww × wh). */
  hangOn(P, list, w, h, ww, wh, z) {
    P.jewels ||= [];
    while (P.jewels.length > list.length) P.mesh.remove(P.jewels.pop());
    list.forEach((j, i) => {
      let o = P.jewels[i];
      if (o?.name !== j.id) {
        if (o) P.mesh.remove(o);
        o = P.jewels[i] = this.kinds[j.id].clone();
        o.traverse((m) => m.material?.userData.u && (m.material = this.gold)); // (not the reels' finish: that one's cut off at their window)
        o.traverse((m) => m.renderOrder === 1 && (m.visible = false));
        o.userData.ph = i * 1.3;
        P.mesh.add(o);
      }
      const k = (j.s / w) * ww;
      o.scale.setScalar(k / 0.86);
      o.position.set((j.x / w - 0.5) * ww, (0.5 - j.y / h) * wh, z + k * 0.2);
    });
  }

  // ---------- your hands on it ----------
  /** The button a ray goes to (null: none). */
  keyAt(ray) {
    const p = this.onDeck(ray);
    if (!p) return null;
    // (a finger's width over, for the little ones)
    return this.keys.find((k) => (k.r ? Math.hypot(p.x - k.x, -p.y - k.v) < k.r + 0.06 : Math.abs(p.x - k.x) < k.w / 2 + 0.03 && Math.abs(-p.y - k.v) < k.h / 2 + 0.05)) || null;
  }
  onDeck(ray) {
    this.deck.updateWorldMatrix(true, false);
    const inv = (this._inv ||= new THREE.Matrix4()).copy(this.deck.matrixWorld).invert();
    const r = (this._ray ||= new THREE.Ray()).copy(ray).applyMatrix4(inv);
    if (r.direction.z > -1e-4) return null;
    const t = (KEY_UP - r.origin.z) / r.direction.z;
    return t > 0 ? r.at(t, this._v) : null;
  }
  /** The bottom of a button's travel: it comes back up by itself. */
  press(id) {
    const k = this.keys.find((x) => x.id === id);
    if (k) k.held = performance.now() + 130;
  }
  hover(id) {
    for (const k of this.keys) k.hover = k.id === id;
  }

  // ---------- its moods ----------
  /** A win: level 0 (a few lights) to 3 (all of it), for ms. */
  celebrate(level, ms) {
    this.winEnd = performance.now() + ms;
    this.winTo = 0.45 + level * 0.3;
    this.roused = Math.max(level >= 1 ? 1 : 0.35, this.roused || 0);
    if (level >= 1) this.pour(24 + level * 22);
  }
  /** Just wake the dragon up (a bonus, a jackpot spot). */
  rouse(ms = 2500) {
    this.roused = 1;
    this.winEnd = Math.max(this.winEnd, performance.now() + ms);
    this.winTo = Math.max(this.winTo || 0, 0.8);
  }
  /** 🪙 coins out from under the reels, over the deck. */
  pour(n) {
    const now = performance.now();
    for (let i = 0; i < n; i++) {
      const c = this.coinData.length < this.coins.instanceMatrix.count ? {} : this.coinData.shift();
      const x = (Math.random() - 0.5) * 3;
      Object.assign(c, {
        t0: now + Math.random() * (400 + n * 14),
        p: new THREE.Vector3(x, 2.5 + Math.random() * 0.2, 0.95),
        v: new THREE.Vector3(x * 0.55 + (Math.random() - 0.5) * 1.6, 1.6 + Math.random() * 2.6, 0.5 + Math.random() * 1.5),
        r: Math.random() * 6,
        w: 4 + Math.random() * 9,
        k: 0.55 + Math.random() * 0.3,
        hops: 0,
      });
      this.coinData.push(c);
    }
  }
  updateCoins(dt, now) {
    let n = 0;
    const floor = -4.55;
    const lip = DECK.back[2] + DECK.d * Math.cos(DECK.a);
    this.coinData = this.coinData.filter((c) => now - c.t0 < 3600);
    for (const c of this.coinData) {
      const age = (now - c.t0) / 1000;
      if (age < 0) continue;
      c.v.y -= 9.8 * dt;
      c.p.addScaledVector(c.v, dt);
      // (they bounce off the deck, then off the floor)
      const over = Math.abs(c.p.x) < DECK.w / 2 && c.p.z < lip;
      const y = over ? DECK.back[1] - Math.tan(DECK.a) * (c.p.z - DECK.back[2]) + 0.03 : floor;
      if (c.p.y < y && c.v.y < 0 && (over || c.p.y > floor - 0.6)) {
        c.p.y = y;
        c.v.y *= -0.42;
        c.v.z += over ? 0.7 : 0;
        c.v.x *= 0.75;
        c.w *= 0.7;
        c.hops++;
      }
      const k = c.k * Math.min(1, age * 8, (3.6 - age) * 3);
      this._q.setFromEuler(this._e.set(age * c.w + c.r, c.r * 2, age * c.w * 0.4));
      this.coins.setMatrixAt(n++, this._m.compose(c.p, this._q, this._s.setScalar(Math.max(0, k))));
    }
    this.coins.count = n;
    if (n) this.coins.instanceMatrix.needsUpdate = true;
  }
  /** Every frame. o: { mode (0…1: the bonus), lever: { angle, turbo } } */
  update(dt, t, o) {
    const now = performance.now();
    this.paint(now);
    const on = now < this.winEnd;
    this.win = damp(this.win, on ? this.winTo : 0, on ? 9 : 2.2, dt);
    if (!on) this.roused = 0;
    this.mode = o.mode;
    this.wake = damp(this.wake, Math.max(this.roused || 0, o.mode * 0.45), 3, dt);
    this.spin = damp(this.spin, this.spinning ? 1 : 0, 6, dt);
    const L = this.led;
    L.uTime.value = t;
    L.uMode.value = o.mode;
    L.uSpin.value = this.spin;
    L.uWin.value = this.win;

    // 🐉 breathing, looking round; awake, it roars at the pearl and the light runs down it
    const w = this.wake;
    this.scales.userData.u.uTime.value = t;
    this.scales.userData.u.uWake.value = w;
    this.eyes.userData.u.uGlow.value = 1 + 0.25 * Math.sin(t * 1.7) + 2.2 * w;
    this.head.rotation.set(0.05 * Math.sin(t * 0.6), -HEAD.yaw + 0.05 * Math.sin(t * 0.43) + w * 0.07 * Math.sin(t * 3.1), 0.025 * Math.sin(t * 0.8) + w * 0.09);
    this.jaw.rotation.z = -(0.03 + 0.03 * Math.sin(t * 0.9) + w * (0.3 + 0.1 * Math.sin(t * 9)));

    const p = 0.5 + 0.5 * Math.sin(t * 2.1);
    this.pearl.rotation.y = t * 0.5;
    this.pearlGlow.material.opacity = 0.3 + 0.16 * p + 0.45 * Math.max(w, o.mode * 0.6);
    this.pearlGlow.scale.setScalar(0.95 + 0.12 * p + 0.5 * w);
    this.lanterns.forEach((l, i) => {
      l.rotation.set(0.02 * Math.sin(t * 0.9 + i), 0, (0.022 + 0.05 * this.win) * Math.sin(t * 1.15 + i * 2.1));
      l.children[0].material.opacity = this.glow(t, i) * 0.34;
    });
    this.silk.userData.u.uGlow.value = 0.62 + 0.3 * this.win + 0.06 * Math.sin(t * 5.1) * Math.sin(t * 2.3);
    this.signs.material.color.setScalar(0.86 + 0.1 * Math.sin(t * 0.9) + 0.14 * Math.min(1, this.win));

    // the buttons: down when they're pressed, back up on their springs, brighter under your finger
    const ks = this.keyU;
    this.keys.forEach((k, i) => {
      k.press = damp(k.press, now < k.held ? 1 : 0, now < k.held ? 60 : 16, dt);
      const ready = k.id === 'spin' && !k.off ? 0.16 * Math.sin(t * 2.6) : 0;
      k.lit = damp(k.lit, k.off ? 0.16 : (k.hot ? 0.95 : 0.62) + ready + (k.hover ? 0.4 : 0) + k.press * 0.5, 14, dt);
      ks.uPress.value[i] = k.press;
      ks.uLit.value[i] = k.lit;
    });
    for (const s of ['left', 'right']) for (const j of this.panes[s].jewels) j.rotation.y = Math.sin(t * 0.9 + j.userData.ph) * 0.35;

    // the lever and its ruby
    const pulse = o.lever.turbo ? 0.65 + 0.35 * Math.sin(t * 22) : 0.22 + 0.08 * Math.sin(t * 2.6);
    this.lever.rotation.x = o.lever.angle * 1.15;
    this.ruby.userData.u.uGlow.value = 1 + pulse * 3;
    this.leverGlow.material.opacity = pulse * 0.75;
    this.leverGlow.scale.setScalar(0.8 + pulse * 0.7);
    if (this.coinData.length || this.coins.count) this.updateCoins(dt, now);
  }
  /** How bright lantern i burns right now (it's a real flame in there). */
  glow(t, i) {
    return 0.92 + 0.05 * Math.sin(t * 5.3 + i * 4) + 0.04 * Math.sin(t * 11.7 + i) + 0.55 * this.win;
  }
}
