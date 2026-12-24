// 😎 ENTOURAGE (the card): a bodyguard and two fans who go wherever you go. They're people like
// everybody else in here (body3d.js), one draw or two each, and they walk where you've walked: your own
// footsteps are the one path through the casino that's sure not to have a slot machine in it. Stop and
// they stop, a few steps back; come back towards them and they get out of the way; win and they lose it.
//
// They wait outside for the heist, the show, the dream and the sink, and they're built while nobody's
// looking.

import * as THREE from 'three';
import { DEFAULT_LOOK } from './avatar.js';
import { AV_EYE, AV_K, AV_SOLE, figure, jog, knockOver, pose } from './you3d.js';
import { sew } from './others3d.js';
import { speech } from './paper3d.js';
import { EYE_H, FLOOR, allWings, doorway, frameHooks, here, wingAt, world } from './world.js';
import { later, warm } from './props3d.js';
import { GROOVE } from './groove.js';
import { BY_HIGHTOP } from './floorplan.js';
import { on } from './events.js';
import * as powerups from './powerups.js';
import { acted } from './cardfx3d.js';

const M = EYE_H / 1.7;
const STANDING = FLOOR + AV_SOLE * AV_K;
const STEP = 2.5; // your trail: a crumb every this many units…
const LONG = 260; // …and this much of it
const pick = (a) => a[(Math.random() * a.length) | 0];
const AWAY = ['in-heist', 'in-show', 'dreaming', 'hangover-on', 'kitchen-on'];

// back: how far behind you, along your trail; side: off to one side of it
const CREW = [
  {
    name: 'Tiny', back: 17, side: -3.6, first: true,
    look: { ...DEFAULT_LOOK, sex: 'm', skin: '#8d5524', hair: 'bald', hairColor: '#1c120c', facial: 'goatee', face: 'cool', top: 'tux', glasses: 'aviators', neck: 'necktie', build: 'big' },
    say: ['Clear.', "They're with me. I mean, I'm with them.", 'Eyes on the pigeon.', 'Keep it moving, folks.', 'Nice shoes, boss.'],
    win: ['Boss.', '*nods, once*', "I saw that. That was good."],
    lose: ['It happens, boss.', 'I saw nothing.', "Want me to talk to the wheel?"],
    hit: ['…I felt a breeze.', 'Boss. Wrong guy.', "I'll allow it. Once."],
  },
  {
    name: 'Bex', back: 22, side: 3.8,
    look: { ...DEFAULT_LOOK, sex: 'f', skin: '#ffdbac', hair: 'long', hairColor: '#ff5fb0', face: 'grin', top: 'sequin', glasses: 'stars', build: 'slim' },
    say: ["I can't believe we get to WALK with you.", 'Look at how they walk. LOOK at it.', 'I have your coaster at home. Is that weird?', 'Can you sign my chip?', 'This carpet. YOU walked on this carpet.'],
    win: ['AAAAAAH!', "I'm not crying, YOU'RE crying!", 'WOOOO! That was for us!'],
    lose: ['They lost so BEAUTIFULLY.', 'Iconic, honestly.', 'We still love you!'],
    hit: ['OH MY GOD. They TOUCHED me.', 'Never washing this face.'],
  },
  {
    name: 'Milo', back: 28, side: -1.2,
    look: { ...DEFAULT_LOOK, sex: 'm', skin: '#e0ac69', hair: 'afro', hairColor: '#2a1a10', face: 'grin', top: 'hoodie', shirt: '#c0182a', hat: 'party', build: 'slim' },
    say: ['Is this what being rich smells like?', "I told my mum. She doesn't believe me.", 'Do the thing! Do the thing with the chips!', "I've been following you since level two.", 'You blinked at me earlier. Best day.'],
    win: ['GET IN!', 'THAT IS MY FRIEND! We have MET!', "I'm naming my cat after you!"],
    lose: ['Rigged. RIGGED!', 'You nearly had it!', "It's part of the plan. Right?"],
    hit: ['Worth it.', 'Ow! Thank you!'],
  },
];

/** route(p, q): the way across the hall's floor (main.js). */
export function startEntourage({ route = null }) {
  const W = world();
  if (!W) return null;
  let crew = null; // built the first time you've got the card
  let building = false;
  let trail = []; // [{ x, z, s }]: where you've walked, s: how far along
  let out = false; // they're about
  let quiet = 20; // seconds till one of them says something
  let party = 0;
  const v = new THREE.Vector3();
  const _p = new THREE.Vector3();
  const _q = new THREE.Vector3();

  function build() {
    if (crew || building) return;
    building = true;
    const made = [];
    CREW.forEach((spec, i) => {
      later(() => {
        const a = figure(spec.look);
        sew(a);
        a.root.traverse((o) => o.isMesh && (o.castShadow = false)); // (three more people in the shadow map is a lot of draws)
        const p = { spec, a, at: new THREE.Vector3(), s: 0, rot: 0, phase: i * 2, run: 0, walk: 0, dodge: new THREE.Vector3(), yay: 0, ko: null, fall: 0, ready: false, still: 0, seed: i * 7.3 };
        p.talk = speech((q) => {
          if (!a.root.visible) return false;
          q.copy(p.at);
          q.y += (AV_EYE + 0.9) * AV_K;
        });
        made.push(p);
        warm(a.root).then(() => {
          W.scene.add(a.root);
          a.root.visible = false;
          p.ready = true;
        });
        if (made.length === CREW.length) crew = made;
      });
    });
  }

  // ---------- 👣 your trail ----------
  const end = () => trail[trail.length - 1];
  /** They come in: from the high-top across the hall, or in through the archway of the room you're in. */
  function enter() {
    const me = W.fp.pos;
    const w = here();
    let way = null;
    if (w) way = [doorway(w, -14), doorway(w, 4)];
    else {
      try {
        const from = new THREE.Vector3(BY_HIGHTOP[0], 0, BY_HIGHTOP[1]);
        way = route && [from, ...route(from, new THREE.Vector3(me.x, 0, me.z))];
      } catch {
        way = null;
      }
    }
    const pts = [...(way?.length ? way : [{ x: me.x + 1, z: me.z + 30 }]), { x: me.x, z: me.z }];
    trail = [{ x: pts[0].x, z: pts[0].z, s: 0 }];
    for (const p of pts.slice(1)) {
      const a = end();
      const d = Math.hypot(p.x - a.x, p.z - a.z);
      for (let k = STEP; k < d; k += STEP) trail.push({ x: a.x + ((p.x - a.x) * k) / d, z: a.z + ((p.z - a.z) * k) / d, s: a.s + k });
      if (d > 0.01) trail.push({ x: p.x, z: p.z, s: a.s + d });
    }
    // (no further off than you'd wait for them)
    const from = Math.max(0, end().s - 110);
    crew.forEach((p, i) => {
      p.s = from + (CREW.length - i) * 4;
      spot(p.s, 0, p.at);
      p.dodge.set(0, 0, 0);
      p.fresh = true;
    });
  }
  /** Where you were s along your trail, `side` steps off it: into out. */
  function spot(s, side, out) {
    let i = trail.length - 1;
    while (i > 1 && trail[i - 1].s > s) i--;
    const b = trail[i];
    const a = trail[i - 1] ?? b;
    const k = b.s > a.s ? THREE.MathUtils.clamp((s - a.s) / (b.s - a.s), 0, 1) : 1;
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const l = Math.hypot(dx, dz) || 1;
    const x = a.x + dx * k;
    const z = a.z + dz * k;
    out.set(x - (dz / l) * side, STANDING, z + (dx / l) * side);
    if (side && blocked(out.x, out.z)) out.set(x, STANDING, z); // (right in your footsteps, then)
    return out;
  }
  function blocked(x, z) {
    const w = wingAt(_p.set(x, 0, z));
    for (const c of (w ? w.colliders : W.fp.colliders) ?? []) {
      if (c.circle) {
        if (Math.hypot(x - c.circle[0], z - c.circle[1]) < c.circle[2] + 1.6) return true;
      } else if (c.rect && Math.abs(x - c.rect[0]) < c.rect[2] + 1.6 && Math.abs(z - c.rect[1]) < c.rect[3] + 1.6) return true;
    }
    return false;
  }
  function walkOn() {
    const { x, z } = W.fp.pos;
    const e = end();
    const d = Math.hypot(x - e.x, z - e.z);
    if (d > EYE_H * 5) return enter(); // (a taxi, a waiter's tray, whatever that was)
    if (d < STEP) return;
    // back where you've been? then the loop in between's cut out: nobody walks it just because you did
    for (let i = 0; i < trail.length - 6; i++) {
      if (Math.hypot(x - trail[i].x, z - trail[i].z) > STEP * 1.2) continue;
      const cut = trail[i].s;
      trail.length = i + 1;
      for (const p of crew) p.s = Math.min(p.s, cut);
      break;
    }
    const a = end();
    trail.push({ x, z, s: a.s + Math.hypot(x - a.x, z - a.z) });
    while (trail.length > 2 && a.s - trail[0].s > LONG) trail.shift();
  }

  // ---------- 🚶 every frame ----------
  frameHooks.push((dt) => {
    const want = powerups.has('entourage');
    if (!want && !out) return;
    if (want && !crew) return build();
    if (!crew || !crew.every((p) => p.ready)) return;
    const off = !want || AWAY.some((c) => document.body.classList.contains(c)) || allWings().some((w) => w.room && w.focus?.());
    if (off) {
      if (out) for (const p of crew) (p.a.root.visible = false), p.talk.hush();
      out = false;
      return;
    }
    if (!out) {
      out = true;
      enter();
      quiet = 6;
    } else walkOn();
    const t = performance.now() / 1000;
    const me = W.fp.pos;
    const total = end().s;
    party = GROOVE.uGroove.value;
    for (const p of crew) step(p, dt, t, me, total);
    // a word now and then, if there's nothing else going on
    if ((quiet -= dt) <= 0) {
      quiet = 35 + Math.random() * 50;
      const p = pick(crew);
      if (!document.body.classList.contains('people-asking') && !powerups.isOpen()) p.talk.say(pick(p.spec.say), 3.2);
    }
  });

  function step(p, dt, t, me, total) {
    const { spec, a } = p;
    const goal = total - spec.back;
    const far = Math.hypot(p.at.x - me.x, p.at.z - me.z);
    // (you came back towards them: they wait where they are)
    if (goal > p.s && far > spec.back * 0.8) p.s = Math.min(goal, p.s + dt * THREE.MathUtils.clamp((goal - p.s) * 2.4, 6, 62));
    spot(p.s, spec.side, v);
    // out of your way, and out from under your feet
    const rx = v.x + p.dodge.x - me.x;
    const rz = v.z + p.dodge.z - me.z;
    const r = Math.hypot(rx, rz);
    const room = EYE_H * 0.5;
    if (r < room) {
      const k = (room - r) * Math.min(1, dt * 7);
      const nx = r > 0.1 ? rx / r : 1;
      const nz = r > 0.1 ? rz / r : 0;
      if (!blocked(v.x + p.dodge.x + nx * k, v.z + p.dodge.z + nz * k)) (p.dodge.x += nx * k), (p.dodge.z += nz * k);
    } else p.dodge.multiplyScalar(Math.exp(-dt * 0.8));
    v.x += p.dodge.x;
    v.z += p.dodge.z;
    const dx = v.x - p.at.x;
    const dz = v.z - p.at.z;
    const d = Math.hypot(dx, dz);
    if (p.fresh || d > 60) p.at.copy(v), (p.fresh = false);
    const go = d > 60 ? 0 : Math.min(d, dt * Math.min(66, d * 7));
    if (d > 0.01 && go) (p.at.x += (dx / d) * go), (p.at.z += (dz / d) * go);
    const speed = dt > 0 ? go / dt : 0;
    p.walk += (Math.min(1, speed / 20) - p.walk) * Math.min(1, dt * 9);
    if (p.walk > 0.04) p.phase += dt * (3 + speed * 0.16);
    p.run += (jog(speed) - p.run) * Math.min(1, dt * 4);
    p.still = speed > 3 ? 0 : p.still + dt;
    // walking, they look where they're going; stopped, at you. The bodyguard's got the room to watch too
    let face = p.still < 0.25 && d > 0.05 ? Math.atan2(dx, dz) : Math.atan2(me.x - p.at.x, me.z - p.at.z);
    if (spec.first && p.still > 2) face += Math.PI + Math.sin(t * 0.35) * 1.3;
    const dr = Math.atan2(Math.sin(face - p.rot), Math.cos(face - p.rot));
    p.rot += dr * (1 - Math.exp(-dt * (p.still > 2 && spec.first ? 2 : 7)));
    const root = a.root;
    const w = wingAt(p.at);
    root.visible = !w || !!w.drawn;
    root.position.copy(p.at);
    root.rotation.y = p.rot;
    pose(a, t + p.seed, { walk: p.walk, phase: p.phase, run: p.run });
    const L = a.armL.g.rotation;
    const R = a.armR.g.rotation;
    if (p.yay > 0) {
      // 🙌 (the bodyguard manages a clap)
      p.yay -= dt;
      const k = Math.min(1, p.yay * 3);
      if (spec.first) {
        const c = Math.abs(Math.sin(t * 9)) * 0.35;
        L.set(-1.25 * k, 0, (0.55 - c) * k);
        R.set(-1.25 * k, 0, (-0.55 + c) * k);
      } else {
        L.x += (-2.8 + Math.sin(t * 11 + p.seed) * 0.3 - L.x) * k;
        R.x += (-2.8 + Math.cos(t * 11 + p.seed) * 0.3 - R.x) * k;
        root.position.y += Math.abs(Math.sin(t * 8 + p.seed)) * 1.1 * k;
      }
    } else if (party > 0.05 && p.walk < 0.2) {
      // 🪩
      const b = GROOVE.uBeat.value * Math.PI;
      root.position.y += Math.abs(Math.sin(b)) * 0.5 * party;
      a.body.rotation.z = Math.sin(b + p.seed) * 0.12 * party;
      if (!spec.first) L.x = (-1.9 + Math.sin(b) * 0.6) * party;
      if (!spec.first) R.x = (-1.9 - Math.sin(b) * 0.6) * party;
    } else if (spec.first && p.walk < 0.2) {
      // (hands folded in front of him, like they teach them)
      L.set(-0.55, 0, 0.42);
      R.set(-0.55, 0, -0.42);
    }
    if (party <= 0.05) a.body.rotation.z *= Math.exp(-dt * 5);
    const { ko } = p;
    if (ko && (ko.t += dt) > 6) p.ko = null;
    p.fall += ((ko?.kind === 'shot' && ko.t < 5 ? 1 : 0) - p.fall) * Math.min(1, dt * 5);
    knockOver(root, p.fall, ko?.kind === 'punch' ? Math.sin(ko.t * 30) * Math.max(0, 0.5 - ko.t) * (spec.first ? 0.25 : 1) : 0, AV_K);
  }

  // ---------- 🎉 your biggest fans ----------
  on('spin', (e) => {
    if (!out || !e.staked) return;
    const won = e.net > 0;
    const big = e.multiple >= 5;
    if (won) for (const p of crew) p.yay = big ? 4 : 2;
    if (big || Math.random() < 0.3) {
      const p = pick(crew);
      p.talk.say(pick(won ? p.spec.win : p.spec.lose), 2.6);
      quiet = Math.max(quiet, 14);
    }
  });
  powerups.onPick(({ card }) => {
    if (card.id !== 'entourage') return;
    build();
    setTimeout(() => acted('entourage', { line: "They're on their way over" }), 1500);
  });
  if (powerups.has('entourage')) later(build);

  return {
    /** 💥 brawl.js: they can be hit. They take it as a compliment. */
    targets: () =>
      !out
        ? []
        : crew.filter((p) => p.a.root.visible && p.fall < 0.4).map((p) => ({
            name: p.spec.name,
            root: p.a.root,
            k: AV_K,
            hit(kind) {
              p.ko = { kind, t: 0 };
              p.talk.say(pick(p.spec.hit), 2.6);
            },
          })),
    /** 🧪 casino.entourage.list(): who's where */
    list: () => (crew ?? []).map((p) => ({ name: p.spec.name, out: out && p.a.root.visible, metres: Math.round((_p.copy(p.at).setY(0).distanceTo(_q.copy(W.fp.pos).setY(0)) / M) * 10) / 10 })),
    cheer: () => crew?.forEach((p) => (p.yay = 3)),
  };
}
