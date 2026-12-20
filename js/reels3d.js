// 🌀 ROT, in 3D: the clips' little films, with the casino's real cast (you, Dave, Grandma, Preston,
// the goats). One stage for the whole feed: play(clip) builds the set and the cast, and every act is
// a function of the clip's time, so a clip loops by just starting its clock again.
// punch() is the editing: a zoom kick and a shake, on every 💀.

import * as THREE from 'three';
import { Stage3D } from './kitchen3d.js';
import { buildAvatar, DEFAULT_LOOK } from './avatar.js';
import { buildDave } from './dave.js';
import { buildGoat, animateGoat } from './goat3d.js';
import { buildTrophy } from './trophies3d.js';
import { GRANDMA } from './heist3d.js';
import { LOOK as PRESTON } from './rival.js';
import { rig } from './bake3d.js';

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const ease = (v) => 1 - (1 - clamp01(v)) ** 3;
const lerp = (a, b, k) => a + (b - a) * k;
const std = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.7, ...extra });
const FEET = 1.46; // a character's hips sit this high (the root is at the waist)
const FOV = 46;

function drop(o) {
  o.parent?.remove(o);
  o.traverse((m) => {
    m.skeleton?.dispose();
    m.geometry?.dispose();
    [].concat(m.material || []).forEach((x) => {
      if (x.map && !x.map.userData.keep) x.map.dispose();
      x.dispose();
    });
  });
}

// a person: your character, Grandma (no balaclava tonight), Preston, or Dave (a bit smaller)
function person(who, look) {
  const p = who === 'dave' ? buildDave() : buildAvatar(who === 'grandma' ? { ...GRANDMA, hat: null } : who === 'preston' ? { ...DEFAULT_LOOK, ...PRESTON } : look);
  p.h = who === 'dave' ? FEET * 0.8 : FEET;
  p.root.position.y = p.h;
  rig(p.root); // (a person in a few meshes, not forty: the phone's screen draws them every frame)
  return p;
}
// arms and legs, by name, for the acts (both builders share the same skeleton)
function limbs(p, { armL = [0, 0, -0.12], armR = [0, 0, 0.12], legL = 0, legR = 0 } = {}) {
  p.armL.g.rotation.set(...armL);
  p.armR.g.rotation.set(...armR);
  if (p.legs) {
    p.legs[0].rotation.set(legL, 0, 0);
    p.legs[1].rotation.set(legR, 0, 0);
  }
}
function walk(p, t, speed = 9) {
  const s = Math.sin(t * speed);
  limbs(p, { armL: [s * 0.6, 0, -0.1], armR: [-s * 0.6, 0, 0.1], legL: -s * 0.55, legR: s * 0.55 });
  p.body.position.y = Math.abs(Math.cos(t * speed)) * 0.08;
}

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const wheelTex = () =>
  canvasTex(512, 512, (x) => {
    for (let i = 0; i < 37; i++) {
      x.beginPath();
      x.moveTo(256, 256);
      x.arc(256, 256, 250, (i / 37) * Math.PI * 2, ((i + 1) / 37) * Math.PI * 2);
      x.fillStyle = i === 0 ? '#1f9d55' : i % 2 ? '#c0182a' : '#141414';
      x.fill();
    }
    x.fillStyle = '#8a5a2b';
    x.beginPath();
    x.arc(256, 256, 120, 0, Math.PI * 2);
    x.fill();
    x.fillStyle = '#e0b45c';
    x.beginPath();
    x.arc(256, 256, 34, 0, Math.PI * 2);
    x.fill();
  });
const billTex = () =>
  canvasTex(128, 56, (x) => {
    x.fillStyle = '#85bb65';
    x.fillRect(0, 0, 128, 56);
    x.strokeStyle = '#2e5a1c';
    x.lineWidth = 4;
    x.strokeRect(3, 3, 122, 50);
    x.fillStyle = '#2e5a1c';
    x.font = 'bold 30px Georgia, serif';
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.fillText('$', 64, 30);
  });
function makeRain(n = 40) {
  const map = billTex();
  const g = new THREE.Group();
  for (let i = 0; i < n; i++) {
    const b = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.22), new THREE.MeshStandardMaterial({ map, side: THREE.DoubleSide }));
    b.userData = { x: (Math.random() - 0.5) * 7, z: (Math.random() - 0.5) * 4, v: 0.8 + Math.random(), ph: Math.random() * 10, spin: 1 + Math.random() * 3 };
    g.add(b);
  }
  g.run = (t) =>
    g.children.forEach((b) => {
      const d = b.userData;
      b.position.set(d.x + Math.sin(t * 1.3 + d.ph) * 0.3, 7 - ((t * d.v + d.ph) % 7.5), d.z);
      b.rotation.set(t * d.spin, d.ph, t * d.spin * 0.7);
    });
  return g;
}

// ---------- 🎬 the acts: set up the cast, then pose everything at time t ----------
// boom: the clip's first 💀, when the bad thing happens
const ACTS = {
  dance: {
    setup(s, c) {
      s.A.star = s.add(person(c.star, s.look));
      s.A.ball = s.add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.45, 1), std(0xdddddd, { metalness: 1, roughness: 0.15, flatShading: true })));
      s.A.ball.position.set(0, 6.4, -1);
    },
    run(s, t, boom) {
      const p = s.A.star;
      s.A.ball.rotation.y = t * 2;
      if (t < boom) {
        const b = Math.sin(t * 9);
        p.root.position.set(Math.sin(t * 4.5) * 0.5, p.h + Math.abs(b) * 0.2, 0);
        p.body.rotation.set(0, Math.sin(t * 4.5) * 0.4, b * 0.18);
        limbs(p, { armL: [0, 0, -1.4 - b * 0.9], armR: [0, 0, 1.4 - b * 0.9], legL: b * 0.4, legR: -b * 0.4 });
        s.cam(Math.sin(t * 0.8) * 0.6, 2.4, 8.5 - t * 0.35, 0, 2.2, 0);
      } else {
        // the drop: straight into the splits
        const k = ease((t - boom) * 6);
        p.root.position.set(0, lerp(p.h, 0.5, k), 0);
        p.body.rotation.set(0, 0, Math.sin(t * 30) * 0.03 * k);
        limbs(p, { armL: [0, 0, -2.7], armR: [0, 0, 2.7] });
        p.legs[0].rotation.set(0, 0, -1.45 * k);
        p.legs[1].rotation.set(0, 0, 1.45 * k);
        s.cam(0, 1.9, 5.2, 0, 1.6, 0);
      }
      s.disco(t);
    },
  },
  slip: {
    setup(s, c) {
      s.A.star = s.add(person(c.star, s.look));
      s.A.chip = s.add(new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.08, 24), std(0xc0182a)));
    },
    run(s, t, boom) {
      const p = s.A.star;
      const fall = boom - 0.35;
      const chip = s.A.chip;
      if (t < fall) {
        p.root.position.set(0, p.h, lerp(-9, 0, t / fall));
        p.root.rotation.set(0, 0, 0);
        walk(p, t);
        p.body.rotation.set(0, 0, Math.sin(t * 4.5) * 0.06); // the swagger
        chip.position.set(0.1, 0.05, 0.4);
        chip.rotation.set(0, 0, 0);
        s.cam(1.2, 2.2, 8, 0, 2, p.root.position.z * 0.5);
      } else {
        // feet up, back down: rotate back around the hips, all the way to the floor
        const k = ease((t - fall) / 0.35);
        p.root.position.set(0, lerp(p.h, 0.45, k), lerp(0, 0.8, k));
        p.root.rotation.set(-1.5 * k, 0, 0);
        limbs(p, { armL: [-2.6 * k, 0, -0.6], armR: [-2.6 * k, 0, 0.6], legL: -0.4 * k, legR: -0.7 * k });
        const up = t - fall;
        chip.position.set(0.1 + up * 1.5, 0.05 + Math.max(0, 5 * up - 6 * up * up), 0.4 + up);
        chip.rotation.set(up * 14, 0, up * 9);
        s.cam(5, 1.8, 2.6, 0, 0.7, 0.3); // from the side, so she lands on the floor and not on the lens
      }
    },
  },
  headbutt: {
    setup(s, c) {
      s.A.star = s.add(person(c.star, s.look));
      s.A.goat = s.add(buildGoat({ coat: '#f2ede0' }));
      s.A.goat.root.scale.setScalar(2.3);
    },
    run(s, t, boom) {
      const p = s.A.star;
      const g = s.A.goat;
      if (t < boom) {
        p.root.position.set(1.2, p.h, 0);
        p.root.rotation.set(0, 0, 0);
        limbs(p, { armL: [-0.3, 0, -0.2], armR: [-1.4, 0, 0.3] }); // waving the goat over: "c'mere buddy"
        p.armR.g.rotation.z = 0.3 + Math.sin(t * 8) * 0.4;
        g.root.position.set(lerp(-11, -0.4, ease(t / boom) * 0.6 + (t / boom) * 0.4), 0, 0);
        animateGoat(g, t, 'run', 1);
        s.cam(0, 2.4, 10, -0.5, 1.8, 0);
      } else {
        const u = t - boom;
        p.root.position.set(1.2 + u * 9, p.h + 9 * u - 7 * u * u, -u * 2);
        p.root.rotation.set(u * 5, 0, -u * 11);
        limbs(p, { armL: [0, 0, -2.6], armR: [0, 0, 2.6], legL: 1, legR: -1 });
        g.root.position.set(-0.4, 0, 0);
        animateGoat(g, t, 'proud');
        s.cam(-1, 2.2, 8, 0, 2, 0);
      }
    },
  },
  story: {
    setup(s, c) {
      s.A.star = s.add(person(c.star, s.look));
      s.runner(true);
    },
    run(s, t) {
      const p = s.A.star;
      p.root.position.set(0, p.h, 0);
      p.head.rotation.set(Math.sin(t * 9) * 0.07, Math.sin(t * 1.3) * 0.2, 0);
      limbs(p, { armL: [-1.1 + Math.sin(t * 3) * 0.3, 0, -0.3], armR: [-1 - Math.sin(t * 3.4) * 0.35, 0, 0.35] });
      s.cam(0, 3.35, 3.4, 0, 3.15, 0);
      s.runner2(t);
    },
  },
  spin: {
    setup(s, c) {
      const wheel = new THREE.Group();
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, 0.2, 64), [std(0x5a3a1e), new THREE.MeshStandardMaterial({ map: wheelTex(), roughness: 0.4 }), std(0x5a3a1e)]);
      wheel.add(disc);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(2.3, 0.18, 12, 64), std(0x6b3f1c, { roughness: 0.4 }));
      rim.rotation.x = Math.PI / 2;
      s.A.wheel = s.add(wheel);
      s.A.rim = s.add(rim);
      wheel.position.y = rim.position.y = 1;
      s.A.ball = s.add(new THREE.Mesh(new THREE.SphereGeometry(0.12, 16, 12), std(0xffffff, { roughness: 0.2 })));
      // the reaction shot, somewhere else entirely: you, shocked
      s.A.star = s.add(person('you', { ...s.look, face: 'shock' }));
      s.A.star.root.position.set(20, FEET, 0);
    },
    run(s, t, boom) {
      const w = s.A.wheel;
      const spin = 1 - clamp01(t / boom);
      w.rotation.y = 9 * (1 - spin * spin) + t * 0.3;
      const a = -t * 7 * spin - 2;
      const r = lerp(1.7, 2.05, spin);
      s.A.ball.position.set(Math.cos(a) * r, 1.17, Math.sin(a) * r);
      if (t < boom) s.cam(0, 4.3, 3.6, 0, 0.9, 0);
      else {
        const p = s.A.star;
        p.head.rotation.set(0.1, Math.sin((t - boom) * 16) * 0.25, 0); // no no no no
        limbs(p, { armL: [-2.6, 0, -0.5], armR: [-2.6, 0, 0.5] }); // hands on head
        s.cam(20, 3.3, lerp(5.2, 4, clamp01(t - boom)), 20, 3, 0);
      }
    },
  },
  flex: {
    setup(s, c) {
      s.A.star = s.add(person(c.star, s.look));
      s.A.disc = s.add(new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.7, 0.25, 48), std(0x222228, { metalness: 0.6, roughness: 0.3 })));
      s.A.disc.position.y = 0.12;
      s.A.rain = s.add(makeRain());
    },
    run(s, t, boom) {
      const p = s.A.star;
      p.root.position.set(0, p.h + 0.25, 0);
      p.root.rotation.y = t < boom ? t * 1.6 : 0;
      limbs(p, t < boom ? { armL: [0, 0, -0.9], armR: [-0.4, 0, 1.6] } : { armL: [0, 0, -0.1], armR: [0, 0, 0.1] });
      s.A.rain.run(t);
      if (t < boom) s.cam(Math.sin(t * 0.5) * 2, 2.6, 8, 0, 2.3, 0);
      else s.cam(0, 3.4, 3.1, 0, 3.35, 0);
    },
  },
  unbox: {
    setup(s) {
      s.A.star = s.add(person('grandma', s.look));
      s.A.box = s.add(new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.2, 1.2), std(0xb98b55)));
      s.A.lid = s.add(new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.12, 1.3), std(0xa77a48)));
      s.A.prize = s.add(buildTrophy('crown', 'gold'));
      s.A.prize.scale.setScalar(1.6);
    },
    run(s, t, boom) {
      const p = s.A.star;
      p.root.position.set(0, p.h, -1.3);
      s.A.box.position.set(0, 1.6, 0.4);
      const k = Math.min(1, t / boom);
      if (t < boom) {
        s.A.box.rotation.set(0, 0, Math.sin(t * 40) * 0.05 * k);
        s.A.lid.position.set(0, 2.26, 0.4);
        s.A.lid.rotation.set(0, 0, 0);
        s.A.prize.position.set(0, 1.4, 0.4);
        limbs(p, { armL: [-1.2, 0, -0.2], armR: [-1.2, 0, 0.2] });
        s.cam(0, 3, 6.5 - t * 0.4, 0, 2.2, 0);
      } else {
        const u = t - boom;
        s.A.box.rotation.set(0, 0, 0);
        s.A.lid.position.set(u * 4, 2.26 + 8 * u - 6 * u * u, 0.4 + u);
        s.A.lid.rotation.set(u * 9, 0, u * 6);
        s.A.prize.position.set(0, lerp(1.4, 2.6, ease(u * 2)), 0.4);
        s.A.prize.rotation.y = u * 4;
        limbs(p, { armL: [0, 0, -2.7], armR: [0, 0, 2.7] });
        s.cam(0, 3.2, 5, 0, 2.6, 0);
      }
    },
  },
  goatrace: {
    setup(s, c) {
      const me = c.extra.goat || {};
      s.A.goats = [buildGoat({ coat: '#3a2a1a', number: 1 }), buildGoat({ coat: me.coat, wear: me.wear, number: 2 }), buildGoat({ coat: '#d9c7a0', number: 3 })].map((g, i) => {
        g.root.position.z = (i - 1) * 1.1;
        return s.add(g);
      });
      s.A.dirt = s.add(new THREE.Mesh(new THREE.PlaneGeometry(80, 5), std(0x8a5a2b, { roughness: 1 })));
      s.A.dirt.rotation.x = -Math.PI / 2;
      s.A.dirt.position.y = 0.01;
    },
    run(s, t, boom) {
      const [a, mine, b] = s.A.goats;
      const lead = t * 3.4;
      a.root.position.x = t * 3 - 1;
      b.root.position.x = t * 2.9 - 1.2;
      if (t < boom) {
        mine.root.position.x = lead;
        animateGoat(mine, t, 'run', 1, 1);
      } else {
        mine.root.position.x = boom * 3.4;
        animateGoat(mine, t, 'eat', 0, 1); // there was a sandwich
      }
      animateGoat(a, t, 'run', 0.9, 2);
      animateGoat(b, t, 'run', 0.85, 3);
      const x = mine.root.position.x;
      if (t < boom) s.cam(x - 0.5, 1.6, 3.6, x, 0.8, 0);
      else s.cam(x + 0.6, 1.1, 1.6, x + 0.2, 0.7, 0);
    },
  },
  phone: {
    setup(s) {
      s.A.star = s.add(person('dave', s.look));
      s.A.phone = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.8, 0.06), std(0x111111, { roughness: 0.3 }));
      const glow = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.7), new THREE.MeshBasicMaterial({ color: 0x9fd3ff }));
      glow.position.z = 0.035;
      s.A.phone.add(glow);
      s.add(s.A.phone);
    },
    run(s, t, boom) {
      const p = s.A.star;
      p.root.position.set(0, p.h, 0);
      limbs(p, { armL: [-1.9, 0, 0.5], armR: [-1.9, 0, -0.5] });
      const looking = t >= boom;
      p.head.rotation.set(looking ? 0 : 0.45, looking ? Math.sin((t - boom) * 3) * 0.08 : 0, 0);
      s.A.phone.position.set(Math.sin(t * 20) * (looking ? 0 : 0.015), 2.1, 0.75); // at his chest, under his chin
      s.A.phone.rotation.set(-0.5, Math.PI, 0); // the screen faces him, not us
      if (!looking) s.cam(1.5, 3, 2.9, 0, 2.45, 0);
      else s.cam(0, 2.8, 2.7, 0, 2.65, 0);
    },
  },
  selfie: {
    setup(s) {
      const frame = new THREE.Group();
      frame.add(new THREE.Mesh(new THREE.BoxGeometry(2.4, 3.2, 0.12), std(0xc9a04a, { metalness: 0.8, roughness: 0.3 })));
      const photo = s.selfie();
      const pic = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 2.9), photo ? new THREE.MeshBasicMaterial({ map: new THREE.TextureLoader().load(photo, (tx) => (tx.colorSpace = THREE.SRGBColorSpace)) }) : std(0x333333));
      pic.position.z = 0.07;
      frame.add(pic);
      s.A.frame = s.add(frame);
    },
    run(s, t, boom) {
      const f = s.A.frame;
      if (t < boom) {
        f.position.set(0, 2.6, -1);
        f.rotation.set(0, Math.sin(t * 0.6) * 0.1, 0);
        s.cam(0, 2.6, lerp(7, 4.2, t / boom), 0, 2.6, -1);
      } else {
        const u = t - boom;
        f.position.set(0, Math.max(1.3, 2.6 - 9 * u * u), -1); // it fell off the wall
        f.rotation.set(-Math.min(1.3, u * 5), 0, Math.min(0.3, u)); // face down. respectfully
        s.cam(0.8, 2.2, 5, 0, 1.5, -1);
      }
    },
  },
  ad: {
    setup(s) {
      s.A.star = s.add(person('dave', s.look));
      const slot = new THREE.Group();
      slot.add(new THREE.Mesh(new THREE.BoxGeometry(2, 3.6, 1.4), std(0x8a0d1a, { metalness: 0.4, roughness: 0.4 })));
      s.A.reels = [-0.55, 0, 0.55].map((x) => {
        const r = new THREE.Mesh(new THREE.PlaneGeometry(0.45, 0.6), new THREE.MeshBasicMaterial({ color: 0xffd23f }));
        r.position.set(x, 0.4, 0.71);
        slot.add(r);
        return r;
      });
      s.A.slot = s.add(slot);
      s.A.rain = s.add(makeRain(30));
    },
    run(s, t, boom) {
      const p = s.A.star;
      s.A.slot.position.set(-1.3, 1.8, 0);
      p.root.position.set(1.3, p.h + (t > boom ? Math.abs(Math.sin(t * 9)) * 0.4 : 0), 0.3);
      limbs(p, t > boom ? { armL: [0, 0, -2.7], armR: [0, 0, 2.7] } : { armL: [0, 0, -0.1], armR: [-1.2, 0, 0.6] });
      s.A.reels.forEach((r, i) => r.material.color.setHSL(t < boom ? (t * 3 + i * 0.3) % 1 : 0.14, 0.9, 0.55));
      s.A.rain.visible = t > boom;
      s.A.rain.run(t);
      s.cam(0, 2.6, 8.2, 0, 2.1, 0);
    },
  },
};

export class RotStage extends Stage3D {
  /** look: your character's. selfie: () => your newest selfie (a data url), or null */
  constructor(container, { look, selfie }) {
    super(container, FOV);
    this.look = { ...DEFAULT_LOOK, ...look };
    this.selfie = selfie;
    const s = this.scene;
    s.background = new THREE.Color(0x0c0610);
    s.fog = new THREE.Fog(0x0c0610, 14, 34);
    s.add(new THREE.HemisphereLight(0xffeef6, 0x1a0a14, 0.9));
    const key = new THREE.DirectionalLight(0xffffff, 1.6);
    key.position.set(2, 6, 6);
    s.add(key);
    this.lightA = new THREE.PointLight(0xff2d95, 40, 18, 1.6);
    this.lightB = new THREE.PointLight(0x2de0ff, 40, 18, 1.6);
    s.add(this.lightA, this.lightB);
    this.floor = new THREE.Mesh(new THREE.CircleGeometry(40, 48), std(0x1a1020, { roughness: 0.5, metalness: 0.2 }));
    this.floor.rotation.x = -Math.PI / 2;
    s.add(this.floor);
    // the casino behind everyone: a row of slot machines with glowing screens
    for (let i = 0; i < 11; i++) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(1.3, 2.6, 0.9), std(0x1d1a26, { roughness: 0.5 }));
      m.position.set(-8 + i * 1.6, 1.3, -7);
      const glow = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.7), new THREE.MeshBasicMaterial({ color: [0xff2d95, 0x2de0ff, 0xffd23f, 0x9ae66e][i % 4] }));
      glow.position.set(0, 0.5, 0.46);
      m.add(glow);
      s.add(m);
    }
    rig(s); // (the floor and the slot machines behind: a couple of meshes)
    this.cast = new THREE.Group();
    s.add(this.cast);
    this.A = {};
    this.clip = null;
    this.time = 0;
    this.kick = 0;
  }

  /** Swap a size in place without the wide-lens trick of other stages (the phone is always tall). */
  resize() {
    if (this.onScreen) return; // (on the phone's screen: the casino's renderer, sized by the screen. draw() below)
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h);
  }

  /** Every scene it draws, for the phone's screen to get their shaders ready (screen3d.js). */
  scenes() {
    return this.scene2 ? [[this.scene, this.camera], [this.scene2, this.cam2]] : [[this.scene, this.camera]];
  }
  /** On the phone's screen: the clip into the w × h corner it's given (storytime: two films, one over the other). */
  draw(r, w, h) {
    if (this.split) {
      r.setViewport(0, 0, w, h / 2);
      r.setScissor(0, 0, w, h / 2);
      this.cam2.aspect = w / (h / 2);
      this.cam2.updateProjectionMatrix();
      r.render(this.scene2, this.cam2);
      r.setViewport(0, h / 2, w, h / 2);
      r.setScissor(0, h / 2, w, h / 2);
      this.camera.aspect = w / (h / 2);
    } else this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    r.render(this.scene, this.camera);
    r.setViewport(0, 0, w, h);
    r.setScissor(0, 0, w, h);
  }

  add(thing) {
    const o = thing.root || thing;
    this.cast.add(o);
    return thing;
  }

  /** A new clip: a new cast. */
  play(clip) {
    this.cast.children.slice().forEach(drop);
    this.A = {};
    this.runner(false);
    this.clip = clip;
    this.time = 0;
    this.kick = 0;
    this.shake = 0;
    const [a, b] = clip.set;
    this.lightA.color.set(a);
    this.lightB.color.set(b);
    this.lightA.position.set(-4, 5, 3);
    this.lightB.position.set(4, 5, 3);
    (ACTS[clip.act] || ACTS.dance).setup(this, clip);
  }
  /** The clip loops: back to its start. */
  restart() {
    this.time = 0;
  }
  /** 💀: a zoom kick and a shake. */
  punch(power = 1) {
    this.kick = power;
    this.shake = 0.35 * power;
  }

  cam(x, y, z, lx, ly, lz) {
    this.camera.position.set(x, y, z);
    this.camera.lookAt(lx, ly, lz);
  }
  disco(t) {
    this.lightA.position.set(Math.cos(t * 2) * 5, 5, Math.sin(t * 2) * 5);
    this.lightB.position.set(Math.cos(t * 2 + Math.PI) * 5, 5, Math.sin(t * 2 + Math.PI) * 5);
  }

  // 📺 the bottom half of a storytime clip: a goat running forever (it's a separate little scene)
  runner(on) {
    this.split = on;
    if (!on || this.scene2) return;
    const s = (this.scene2 = new THREE.Scene());
    s.background = new THREE.Color(0x7ec8ff);
    s.add(new THREE.HemisphereLight(0xffffff, 0x446622, 1.4));
    const sun = new THREE.DirectionalLight(0xffffff, 1.4);
    sun.position.set(2, 5, 4);
    s.add(sun);
    const grass = canvasTex(256, 64, (x) => {
      for (let i = 0; i < 8; i++) {
        x.fillStyle = i % 2 ? '#5fae3c' : '#6fc04a';
        x.fillRect(i * 32, 0, 32, 64);
      }
    });
    grass.wrapS = THREE.RepeatWrapping;
    grass.repeat.set(6, 1);
    this.grass = grass;
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(40, 6), new THREE.MeshStandardMaterial({ map: grass }));
    ground.rotation.x = -Math.PI / 2;
    s.add(ground);
    this.goat2 = buildGoat({ coat: '#f2ede0', wear: 'party' });
    s.add(this.goat2.root);
    this.cam2 = new THREE.PerspectiveCamera(40, 1, 0.1, 50);
    this.cam2.position.set(0.3, 0.9, 3.2);
    this.cam2.lookAt(0.2, 0.6, 0);
  }
  runner2(t) {
    if (!this.goat2) return;
    animateGoat(this.goat2, t, 'run', 1);
    this.grass.offset.x = -t * 1.6;
  }

  update(dt) {
    const c = this.clip;
    const r = this.renderer;
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    if (!c || !w || !h) return;
    this.time += dt;
    const t = this.time % c.len;
    const boom = c.booms[0]?.[0] ?? c.len;
    (ACTS[c.act] || ACTS.dance).run(this, t, boom);
    this.kick = Math.max(0, this.kick - dt * 2.5);
    this.camera.fov = FOV - this.kick * 16;
    if (this.onScreen) return; // (the phone's screen draws it: draw() above)
    // storytime: the cast on top, the goat underneath (the main render below draws the top half)
    if (this.split) {
      r.setScissorTest(true);
      r.setViewport(0, 0, w, h / 2);
      r.setScissor(0, 0, w, h / 2);
      this.cam2.aspect = w / (h / 2);
      this.cam2.updateProjectionMatrix();
      r.render(this.scene2, this.cam2);
      r.setViewport(0, h / 2, w, h / 2);
      r.setScissor(0, h / 2, w, h / 2);
      this.camera.aspect = w / (h / 2);
    } else {
      r.setScissorTest(false);
      r.setViewport(0, 0, w, h);
      this.camera.aspect = w / h;
    }
    this.camera.updateProjectionMatrix();
  }

  /** A still of the clip on screen (for it to slide away with). */
  still() {
    if (this.onScreen) {
      // (what's on the phone's screen right now, at half size: it's only there while it slides away,
      // and a big picture takes a while to squash into a JPEG)
      try {
        const src = this.onScreen;
        const c = (this.stillCanvas ??= document.createElement('canvas'));
        c.width = Math.max(1, src.width >> 1);
        c.height = Math.max(1, src.height >> 1);
        c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
        return c.toDataURL('image/jpeg', 0.6);
      } catch {
        return '';
      }
    }
    this.renderer.render(this.scene, this.camera);
    try {
      return this.renderer.domElement.toDataURL('image/jpeg', 0.7);
    } catch {
      return '';
    }
  }

  dispose() {
    if (this.scene2) {
      this.scene.add(this.scene2); // so the base class throws it away with everything else
    }
    this.scene.traverse((o) => o.skeleton?.dispose()); // (the merged meshes' bones: bake3d.js)
    super.dispose();
  }
}
