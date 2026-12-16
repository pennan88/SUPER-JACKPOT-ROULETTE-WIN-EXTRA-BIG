// 🌀 THE BLACKOUT DREAM, in 3D: a purple-gold sky full of tumbling chips, cards and dice, a roulette
// wheel the size of a planet with Grandma's knitting needles for frets, and you: the ball. Dave
// drifts past as a balloon. The waiter walks upside down across the sky (and, for once, stops).
// The rolling itself lives in dream-math.js; this file only draws it and follows you around.

import * as THREE from 'three';
import { Stage3D, texFrom } from './kitchen3d.js';
import { buildAvatar, animateAvatar } from './avatar.js';
import { ORDER, RED, R_OUT, R_P0, R_P1, R_HUB, BALL, SLICE, heightAt, newDream, step, pocketAt } from './dream-math.js';

const calm = () => document.body.classList.contains('reduce-motion');
const rand = (a, b) => a + Math.random() * (b - a);
const pick = (a) => a[(Math.random() * a.length) | 0];
const std = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.5, ...extra });
function paint(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  return c;
}
const angleTo = (from, to) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from));

const FALL_S = 4.2;
const SKY_TOP = 11; // the waiter's ceiling (low enough to stay in shot)
const WAITER_IN = 5; // seconds into the dream before he wanders in
const PASTEL = [0xff9ec8, 0x9ef0d0, 0xc6a8ff, 0xffe28a];

export class DreamScene extends Stage3D {
  constructor(container, look) {
    super(container, 58);
    const s = this.scene;
    this.calm = calm();
    s.fog = new THREE.Fog(0x5a1f7a, 26, 75);
    s.add(new THREE.HemisphereLight(0xffd9a0, 0x3a0f66, 1.1));
    const sun = new THREE.DirectionalLight(0xffe2a8, 1.6);
    sun.position.set(-6, 14, 8);
    s.add(sun);

    this.buildSky();
    this.buildWheel();
    this.buildJunk();
    this.buildBall();
    this.buildDave();
    this.buildWaiter(look);

    this.state = newDream();
    this.input = { x: 0, y: 0 };
    this.phase = 'fall';
    this.fallT = 0;
    this.playT = 0;
    this.yaw = Math.atan2(this.state.z, this.state.x);
    this.tilt = 0;
    this.lastPocket = null;
    this.camera.position.set(Math.cos(this.yaw) * 6, 60, Math.sin(this.yaw) * 6);
  }

  // ---------- 🌌 the sky ----------
  buildSky() {
    const tex = texFrom(paint(8, 512, (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0, '#12042e');
      gr.addColorStop(0.32, '#4b1478');
      gr.addColorStop(0.5, '#b0408f');
      gr.addColorStop(0.6, '#ffb45e');
      gr.addColorStop(1, '#3a0f55');
      g.fillStyle = gr;
      g.fillRect(0, 0, w, h);
    }), this.renderer);
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(90, 32, 16), new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false }));
    this.scene.add(this.sky);
    const pts = [];
    for (let i = 0; i < 500; i++) {
      const v = new THREE.Vector3().randomDirection();
      if (v.y < -0.1) v.y = -v.y;
      pts.push(v.multiplyScalar(80));
    }
    this.stars = new THREE.Points(
      new THREE.BufferGeometry().setFromPoints(pts),
      new THREE.PointsMaterial({ color: 0xffe9a8, size: 0.5, fog: false, transparent: true, opacity: 0.85 })
    );
    this.scene.add(this.stars);
  }

  // ---------- 🎡 the planet-sized wheel ----------
  buildWheel() {
    const w = (this.wheel = new THREE.Group());
    this.scene.add(w);
    // the bowl, rim and a wooden underside deep enough to be a small moon
    const hR = heightAt(R_OUT);
    const prof = [[R_P1, -0.02], [R_OUT, hR], [R_OUT + 0.15, hR + 0.35], [R_OUT + 0.7, hR + 0.2], [R_OUT + 0.8, -3], [R_OUT * 0.6, -9], [0.01, -10]];
    const bowl = new THREE.Mesh(
      new THREE.LatheGeometry(prof.map(([x, y]) => new THREE.Vector2(x, y)), 96),
      std(0x5c1c12, { roughness: 0.35, metalness: 0.1, side: THREE.DoubleSide })
    );
    w.add(bowl);
    const gold = std(0xe2b14a, { metalness: 0.9, roughness: 0.25 });
    const rim = new THREE.Mesh(new THREE.TorusGeometry(R_OUT + 0.4, 0.22, 12, 120), gold);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = hR + 0.35;
    w.add(rim);
    // the cone and the turret, with Grandma's yarn ball on top (she lent the needles)
    const cone = new THREE.Mesh(
      new THREE.LatheGeometry([[R_P0, -0.02], [R_HUB, heightAt(R_HUB)], [R_HUB * 0.5, heightAt(R_HUB) + 0.3], [0.01, heightAt(R_HUB) + 0.3]].map(([x, y]) => new THREE.Vector2(x, y)), 64),
      gold
    );
    w.add(cone);
    const yarn = new THREE.Group();
    yarn.position.y = heightAt(R_HUB) + 1.2;
    const wool = std(0xff7fb0, { roughness: 1 });
    yarn.add(new THREE.Mesh(new THREE.SphereGeometry(0.95, 24, 16), wool));
    for (let i = 0; i < 5; i++) {
      const loop = new THREE.Mesh(new THREE.TorusGeometry(0.97, 0.05, 6, 40), wool);
      loop.rotation.set(rand(0, 3), rand(0, 3), 0);
      yarn.add(loop);
    }
    w.add(yarn);
    this.yarn = yarn;

    // the pocket ring: one painted texture, which also glows
    const S = 2048;
    const tex = texFrom(paint(S, S, (g) => {
      const c = S / 2, k = c / R_P1, r0 = R_P0 * k;
      ORDER.forEach((n, i) => {
        const a0 = i * SLICE, a1 = a0 + SLICE;
        g.beginPath();
        g.arc(c, c, c, a0, a1);
        g.arc(c, c, r0, a1, a0, true);
        g.closePath();
        g.fillStyle = n === 0 ? '#11a64a' : RED.has(n) ? '#d0203a' : '#1a1430';
        g.fill();
        const am = a0 + SLICE / 2, rm = (c + r0) / 2 + c * 0.06;
        g.save();
        g.translate(c + Math.cos(am) * rm, c + Math.sin(am) * rm);
        g.rotate(am + Math.PI / 2);
        g.fillStyle = '#ffe9b0';
        g.font = `bold ${Math.round(c * 0.085)}px Georgia, serif`;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(String(n), 0, 0);
        g.restore();
      });
    }), this.renderer);
    this.ringMat = std(0xffffff, { map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 0.4, roughness: 0.8 });
    const ring = new THREE.Mesh(new THREE.RingGeometry(R_P0, R_P1, 148, 1), this.ringMat);
    ring.rotation.x = -Math.PI / 2;
    w.add(ring);
    // the pocket you're over, lit up gold (a wedge for pocket 0, turned to whichever)
    const wedgeGeo = new THREE.RingGeometry(R_P0, R_P1, 8, 1, -SLICE, SLICE).rotateX(-Math.PI / 2);
    this.glow = new THREE.Mesh(wedgeGeo, new THREE.MeshBasicMaterial({ color: 0xffd36b, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.glow.position.y = 0.03;
    w.add(this.glow);

    // Grandma's knitting needles, as frets
    const needleGeo = new THREE.CylinderGeometry(0.06, 0.06, R_P1 - R_P0 + 0.5, 8).rotateZ(Math.PI / 2);
    const knobGeo = new THREE.SphereGeometry(0.15, 12, 8);
    const mats = PASTEL.map((c) => std(c, { roughness: 0.3, metalness: 0.2 }));
    for (let k = 0; k < ORDER.length; k++) {
      const pivot = new THREE.Group();
      pivot.rotation.y = -k * SLICE;
      const m = mats[k % mats.length];
      const needle = new THREE.Mesh(needleGeo, m);
      needle.position.set((R_P0 + R_P1) / 2, 0.1, 0);
      const knob = new THREE.Mesh(knobGeo, m);
      knob.position.set(R_P1 + 0.25, 0.1, 0);
      pivot.add(needle, knob);
      w.add(pivot);
    }
  }

  // ---------- 🃏 chips, cards and dice, tumbling through the sky ----------
  buildJunk() {
    const chipGeo = new THREE.CylinderGeometry(0.5, 0.5, 0.12, 24);
    const chipMats = [0xd0203a, 0x1d4fd1, 0x11a64a, 0x111111, 0xe2b14a].map((c) => std(c, { roughness: 0.4 }));
    const cardGeo = new THREE.PlaneGeometry(0.7, 1);
    const cardMats = ['A♠', 'K♥', '7♦', 'Q♣', 'J♥'].map((label) =>
      new THREE.MeshStandardMaterial({
        side: THREE.DoubleSide,
        roughness: 0.6,
        map: texFrom(paint(140, 200, (g, w, h) => {
          g.fillStyle = '#fffaf0';
          g.fillRect(0, 0, w, h);
          g.strokeStyle = '#c9a24a';
          g.lineWidth = 6;
          g.strokeRect(6, 6, w - 12, h - 12);
          g.fillStyle = /[♥♦]/.test(label) ? '#c8102e' : '#111';
          g.font = 'bold 64px Georgia, serif';
          g.textAlign = 'center';
          g.textBaseline = 'middle';
          g.fillText(label, w / 2, h / 2);
        }), this.renderer),
      })
    );
    const dieGeo = new THREE.BoxGeometry(0.6, 0.6, 0.6);
    const dieMat = std(0xffffff, {
      roughness: 0.3,
      map: texFrom(paint(64, 64, (g) => {
        g.fillStyle = '#fff';
        g.fillRect(0, 0, 64, 64);
        g.fillStyle = '#c8102e';
        [[16, 16], [48, 48], [32, 32], [48, 16], [16, 48]].forEach(([x, y]) => (g.beginPath(), g.arc(x, y, 6, 0, 7), g.fill()));
      }), this.renderer),
    });
    this.junk = [];
    const n = this.calm ? 40 : 80;
    for (let i = 0; i < n; i++) {
      const kind = i % 3;
      const m = kind === 0 ? new THREE.Mesh(chipGeo, pick(chipMats)) : kind === 1 ? new THREE.Mesh(cardGeo, pick(cardMats)) : new THREE.Mesh(dieGeo, dieMat);
      const a = rand(0, Math.PI * 2), r = rand(R_OUT + 3, 38);
      m.position.set(Math.cos(a) * r, rand(-4, 62), Math.sin(a) * r);
      m.scale.setScalar(rand(1, 2.6));
      m.rotation.set(rand(0, 6), rand(0, 6), rand(0, 6));
      m.userData.spin = new THREE.Vector3(rand(-1, 1), rand(-1, 1), rand(-1, 1));
      m.userData.bob = rand(0, 6);
      this.scene.add(m);
      this.junk.push(m);
    }
    // a few close ones you fall right past
    for (let i = 0; i < 10; i++) {
      const m = this.junk[i];
      m.position.set(rand(-4, 4), rand(14, 55), rand(-4, 4));
    }
  }

  // ---------- 🎱 you ----------
  buildBall() {
    this.ball = new THREE.Mesh(new THREE.SphereGeometry(BALL, 32, 16), std(0xfff6e6, { roughness: 0.12, metalness: 0.15, emissive: 0x6b4a20, emissiveIntensity: 0.4 }));
    const light = new THREE.PointLight(0xffd890, 8, 7, 1.5);
    this.ball.add(light);
    this.ball.visible = false;
    this.scene.add(this.ball);
  }

  // ---------- 🎈 Dave, as a balloon ----------
  buildDave() {
    const face = texFrom(paint(512, 256, (g, w, h) => {
      g.fillStyle = '#f1c27d';
      g.fillRect(0, 0, w, h);
      const cx = w * 0.25; // +z faces the camera
      g.fillStyle = '#c8102e'; // his cap, which he never takes off
      g.fillRect(0, 0, w, h * 0.3);
      g.fillStyle = '#111';
      [-28, 28].forEach((dx) => (g.beginPath(), g.arc(cx + dx, h * 0.48, 9, 0, 7), g.fill()));
      g.lineWidth = 8;
      g.beginPath();
      g.arc(cx, h * 0.56, 40, 0.15 * Math.PI, 0.85 * Math.PI);
      g.stroke();
    }), this.renderer);
    const dave = (this.dave = new THREE.Group());
    dave.add(new THREE.Mesh(new THREE.SphereGeometry(2.2, 32, 20), std(0xffffff, { map: face, roughness: 0.25, metalness: 0.05 })));
    const knot = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.4, 10), std(0xc8102e));
    knot.position.y = -2.3;
    knot.rotation.x = Math.PI;
    dave.add(knot);
    dave.add(new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([0, 1, 2, 3, 4, 5].map((i) => new THREE.Vector3(Math.sin(i) * 0.25, -2.5 - i, 0))),
      new THREE.LineBasicMaterial({ color: 0xffffff })
    ));
    this.bro = this.bubble('bro');
    this.bro.position.set(2.4, 2.2, 0);
    dave.add(this.bro);
    this.scene.add(dave);
  }

  bubble(text) {
    const tex = texFrom(paint(256, 128, (g, w, h) => {
      g.fillStyle = '#fff';
      g.beginPath();
      g.roundRect(8, 8, w - 16, h - 40, 30);
      g.fill();
      g.beginPath();
      g.moveTo(50, h - 34);
      g.lineTo(30, h - 6);
      g.lineTo(84, h - 34);
      g.fill();
      g.fillStyle = '#2a0a40';
      g.font = 'bold 54px system-ui, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(text, w / 2, (h - 32) / 2 + 4);
    }), this.renderer);
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, fog: false }));
    sp.scale.set(3, 1.5, 1);
    return sp;
  }

  // ---------- 🤵 the waiter, walking on the ceiling of the sky ----------
  buildWaiter(look) {
    const g = (this.waiter = new THREE.Group());
    // the clouds he walks on
    const puff = new THREE.MeshStandardMaterial({ color: 0xfff0f8, roughness: 1, transparent: true, opacity: 0.85 });
    for (let i = 0; i < 7; i++) {
      const p = new THREE.Mesh(new THREE.SphereGeometry(rand(0.7, 1.3), 12, 8), puff);
      p.position.set(rand(-2.5, 2.5), rand(0.2, 0.6), rand(-1, 1));
      g.add(p);
    }
    const a = (this.waiterBody = buildAvatar({ ...look, top: 'tux', shirt: '#ffffff', hat: null, held: null, back: null, glasses: null, facial: 'mustache', hair: 'short', hairColor: '#1b1b1b' }));
    a.root.rotation.z = Math.PI; // upside down: his feet are on the sky
    a.root.scale.setScalar(1.6);
    g.add(a.root);
    // a martini on a tray, held out (the right way up, somehow)
    const tray = new THREE.Group();
    tray.add(new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.04, 20), std(0xd8d8e0, { metalness: 0.9, roughness: 0.2 })));
    const glass = new THREE.MeshStandardMaterial({ color: 0xcfefff, transparent: true, opacity: 0.6, roughness: 0.05 });
    const bowl = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.32, 16, 1, true).rotateX(Math.PI), glass);
    bowl.position.y = 0.42;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.26, 6), glass);
    stem.position.y = 0.15;
    const olive = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), std(0x6a9a2a));
    olive.position.y = 0.4;
    tray.add(bowl, stem, olive);
    tray.position.set(1.2, -2.6, 0.6);
    g.add(tray);
    this.offer = this.bubble('drink? 🍸');
    this.offer.position.set(-1.5, -4.6, 0);
    this.offer.visible = false;
    g.add(this.offer);
    this.waiterX = 26; // sideways from straight ahead, walking in from the right
    this.waiterStop = false;
    this.scene.add(g);
  }

  // ---------- 🕹️ driving ----------
  /** Screen-space steering, each -1..1 (y up). */
  steer(x, y) {
    this.input.x = x;
    this.input.y = y;
  }
  /** The waiter stops above you and holds out the drink (true), or wanders off (false). */
  waiterOffers(on) {
    this.waiterStop = on;
    this.offer.visible = on;
  }
  /** Drop into the pocket. Returns nothing; the dream is over. */
  finish(n) {
    this.phase = 'end';
    const i = ORDER.indexOf(n);
    const a = this.state.wheel + (i + 0.5) * SLICE, r = (R_P0 + R_P1) / 2;
    this.endFrom = this.ball.position.clone();
    this.endTo = new THREE.Vector3(Math.cos(a) * r, BALL - 0.08, Math.sin(a) * r);
    this.endPocket = i;
    this.tween(0.6, (t) => {
      const e = 1 - (1 - t) ** 3;
      // aim at where the pocket has turned to by now
      const aa = this.state.wheel + (i + 0.5) * SLICE;
      this.endTo.set(Math.cos(aa) * r, BALL - 0.08, Math.sin(aa) * r);
      this.ball.position.lerpVectors(this.endFrom, this.endTo, e);
      this.ball.position.y += Math.sin(t * Math.PI) * 0.5;
    }, () => (this.endDone = true));
  }

  update(dt, t) {
    // the sky keeps drifting no matter what
    this.sky.rotation.y += dt * 0.01;
    this.stars.rotation.y -= dt * 0.006;
    const spin = this.calm ? 0.25 : 1;
    for (const m of this.junk) {
      const s = m.userData.spin;
      m.rotation.x += s.x * dt * spin;
      m.rotation.y += s.y * dt * spin;
      m.rotation.z += s.z * dt * spin;
      m.position.y += Math.sin(t * 0.5 + m.userData.bob) * dt * 0.2;
    }
    this.yarn.rotation.y += dt * 0.3;
    this.ringMat.emissiveIntensity = 0.35 + (this.calm ? 0.1 : 0.2 * (1 + Math.sin(t * 2.2)));

    const st = this.state;
    if (this.phase === 'fall') this.updateFall(dt);
    else {
      if (this.phase === 'play') {
        this.playT += dt;
        // screen → world, relative to where the camera is looking (towards the middle of the wheel)
        const fx = -Math.cos(this.yaw), fz = -Math.sin(this.yaw);
        const rx = -fz, rz = fx;
        const bonk = step(st, dt, rx * this.input.x + fx * this.input.y, rz * this.input.x + fz * this.input.y);
        if (bonk > 0.8) this.onBonk?.(bonk);
        const r = Math.hypot(st.x, st.z);
        const prev = this.ball.position.clone();
        this.ball.position.set(st.x, heightAt(r) + BALL, st.z);
        // roll: spin about the axis across the direction of travel
        const d = this.ball.position.clone().sub(prev);
        const len = d.length();
        if (len > 1e-5) this.ball.rotateOnWorldAxis(new THREE.Vector3(d.z, 0, -d.x).normalize(), len / BALL);
        const p = pocketAt(st);
        if (p !== this.lastPocket) {
          this.lastPocket = p;
          this.glow.rotation.y = -ORDER.indexOf(p) * SLICE;
          this.onPocket?.(p);
        }
      } else {
        st.wheel += 0.16 * dt; // the wheel doesn't care that you've stopped
        this.glow.rotation.y = -this.endPocket * SLICE;
        if (this.endDone) {
          // ride round in your pocket
          const a = st.wheel + (this.endPocket + 0.5) * SLICE, r = (R_P0 + R_P1) / 2;
          this.ball.position.set(Math.cos(a) * r, BALL - 0.08, Math.sin(a) * r);
        }
        this.glow.material.opacity = 0.45 + 0.35 * Math.sin(t * 6);
      }
      this.wheel.rotation.y = -st.wheel;
      this.followCam(dt);
    }
    this.updateCameos(dt, t);
    this.onTick?.(dt);
  }

  updateFall(dt) {
    this.fallT += dt * (this.calm ? 1.6 : 1);
    const k = Math.min(1, this.fallT / FALL_S);
    const e = 1 - (1 - k) ** 2.4;
    const st = this.state;
    const out = { x: Math.cos(this.yaw), z: Math.sin(this.yaw) };
    const end = this.camGoal();
    const cam = this.camera;
    cam.position.set(
      THREE.MathUtils.lerp(out.x * 4, end.pos.x, e),
      THREE.MathUtils.lerp(60, end.pos.y, e),
      THREE.MathUtils.lerp(out.z * 4, end.pos.z, e)
    );
    // you tumble, then right yourself
    const roll = this.calm ? 0 : (1 - e) * 5;
    cam.up.set(Math.sin(roll), Math.cos(roll), 0);
    const look = new THREE.Vector3(st.x * (1 - e), THREE.MathUtils.lerp(cam.position.y - 20, end.look.y, e), st.z * (1 - e)).lerp(end.look, e);
    cam.lookAt(look);
    // the last second: you (the ball) plop onto the bowl
    if (k > 0.75) {
      this.ball.visible = true;
      const b = (k - 0.75) / 0.25;
      const r = Math.hypot(st.x, st.z);
      this.ball.position.set(st.x, heightAt(r) + BALL + (1 - b) ** 2 * 8 + Math.abs(Math.sin(b * Math.PI * 2)) * 0.4 * (1 - b), st.z);
    }
    if (k >= 1) {
      this.phase = 'play';
      this.onLanded?.();
    }
  }

  // behind the ball, outside it, looking in across the wheel: the far rim and the sky beyond
  camGoal() {
    const b = this.ball.position;
    const st = this.state;
    const ox = Math.cos(this.yaw), oz = Math.sin(this.yaw);
    const by = heightAt(Math.hypot(st.x, st.z));
    return {
      pos: new THREE.Vector3(st.x + ox * 6.5, by + 3.1, st.z + oz * 6.5),
      look: new THREE.Vector3(st.x - ox * 4, (b.y || by) * 0.5 + 0.4, st.z - oz * 4),
    };
  }

  followCam(dt) {
    const st = this.state;
    const want = Math.atan2(st.z, st.x);
    this.yaw += (angleTo(this.yaw, want) - this.yaw) * Math.min(1, dt * (this.calm ? 0.8 : 1.4));
    const g = this.camGoal();
    const k = Math.min(1, dt * (this.calm ? 2 : 4));
    this.camera.position.lerp(g.pos, k);
    // tilt-to-steer: the world leans with you a little
    this.tilt += ((this.calm ? 0 : -this.input.x * 0.08) - this.tilt) * Math.min(1, dt * 4);
    this.camera.up.set(Math.sin(this.tilt) * -Math.sin(this.yaw), Math.cos(this.tilt), Math.sin(this.tilt) * Math.cos(this.yaw));
    this.camera.lookAt(g.look);
  }

  updateCameos(dt, t) {
    // both float in the sky beyond the far rim, wherever "beyond" is from where you are
    const ox = Math.cos(this.yaw), oz = Math.sin(this.yaw);
    const fx = -ox, fz = -oz, rx = -fz, rz = fx;
    const base = this.phase === 'fall' ? new THREE.Vector3() : new THREE.Vector3(this.state.x, 0, this.state.z);
    // 🎈 Dave drifts across, slowly, forever, saying the one word he knows
    const dx = ((t * 1.1) % 70) - 35;
    this.dave.position.set(base.x + fx * 24 + rx * dx, 7 + Math.sin(t * 0.7) * 0.8, base.z + fz * 24 + rz * dx);
    this.dave.rotation.y = -this.yaw + Math.PI / 2 + Math.sin(t * 0.4) * 0.3;
    this.dave.rotation.z = Math.sin(t * 0.9) * 0.08;
    this.bro.visible = Math.abs(dx) < 16;
    // 🤵 the waiter walks in from the right on the ceiling, and (if asked) stops right in front of you
    const goal = this.playT < WAITER_IN ? 26 : this.waiterStop ? 0 : -40;
    const walking = this.phase !== 'fall' && Math.abs(goal - this.waiterX) > 0.05;
    if (walking) this.waiterX += Math.sign(goal - this.waiterX) * Math.min(Math.abs(goal - this.waiterX), dt * 4);
    if (this.phase === 'play' && !this.offered && this.playT >= WAITER_IN && this.waiterX <= 0.05) {
      this.offered = true;
      this.waiterOffers(true);
      this.onOffer?.();
    }
    this.waiter.position.set(base.x + fx * 24 + rx * this.waiterX, SKY_TOP, base.z + fz * 20 + rz * this.waiterX);
    this.waiter.rotation.y = -this.yaw + Math.PI / 2;
    animateAvatar(this.waiterBody, t);
    if (walking) {
      // shortcut: a waddle instead of real leg animation; swap in a walk pose if avatar.js grows one
      this.waiterBody.root.rotation.x = Math.sin(t * 8) * 0.08;
      this.waiterBody.root.position.y = Math.abs(Math.sin(t * 8)) * 0.1;
    } else this.waiterBody.root.rotation.x = this.waiterBody.root.position.y = 0;
  }
}
