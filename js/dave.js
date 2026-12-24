// 🍺 DAVE'S REVENGE: you met Dave (at a bottle party, or just by being drunk enough) and now
// he won't leave you alone. He staggers out of the bar and finds you wherever you are in the
// casino, asks to borrow chips he will never pay back, and texts you "u up? 🎰" at the worst moments.

import * as THREE from 'three';
import { on } from './events.js';
import { BAR_SPOT } from './floorplan.js';
import { buildAvatar } from './avatar.js';
import { ready } from './body3d.js';
import * as powerups from './powerups.js';
import { acted, spent } from './cardfx3d.js';
import { often } from './worldcards.js';

const rand = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[(Math.random() * arr.length) | 0];
const money = (n) => '$' + Math.round(n).toLocaleString('en-US');

const TEXTS = [
  'u up? 🎰',
  'bro i found a system. red. always red. trust me',
  'whos the guy with the mustache. he keeps staring at me',
  'remember when we danced with the bottle girls?? best night of my life',
  'my wife found the receipt',
  'i put my car on 17',
  'ur still at the casino right? save me a seat',
  'is it weird that the waiter never stops at my table either',
  'u have my shoes',
  'the chef says im not allowed back in the kitchen. long story',
];
const OWED_TEXTS = [
  (o) => `i still owe u ${money(o)} right? lets just say ${money(Math.max(0, o - 50))} 😅`,
  (o) => `about the ${money(o)}. i can pay u back in exposure`,
  (o) => `${money(o)} is basically nothing in casino money. we good?`,
];
const HI = ['Heyyy! 🍺', 'My favourite high roller!', 'Scoot over, lucky seat!', 'Did I miss anything?? 🎰'];
const BYE = ["Gotta go, my wife's calling 📞", 'Be right back. (He will not be right back)', 'Going to find my shoes!', 'Love you man. Bye.'];
const WIN = ['WE WON!! (You won.)', 'THAT WAS MY SYSTEM!', 'LET\'S GOOO 🙌', 'I KNEW IT. I knew nothing, but I KNEW IT.'];
const LOSE = ['Ohhh so close', 'The wheel is rigged. Against ME specifically.', 'That one didn\'t count', 'Unlucky, bro 😬'];
const ASK = ['Can I borrow {x}? I\'m good for it 👍', 'Spot me {x}? Pay you back Tuesday', 'Quick {x} for my system?', '{x} for a drink? For both of us. For me.'];
const POKE = ['Heyyy 👋', 'Stop poking me, I\'m concentrating', 'Your money? Next week. Definitely next week.', 'I\'m not drunk, YOU\'RE drunk', '*hic*'];

// ---- the phone conversation: what you can say, and how Dave takes it ----
export const REPLIES = {
  nice: ['love u man ❤️', 'best night ever 🍾', 'ur the best dave', 'miss u buddy', 'come by the table later!'],
  weird: ['who is this?', 'new phone who dis', 'is this the pizza place?', 'k', '🦐'],
  mean: ['pay me back.', 'stop texting me', 'no.', 'leave me alone dave', 'u owe me money'],
  sorry: ['sorry dave 🥺'],
};
const MOOD = { nice: 18, weird: -4, mean: -28, sorry: 45, ignored: -8 };
const ANGRY_AT = -55; // at or below this he comes over
const GIFT_AT = 55; // at or above this he sends something
const ANSWERS = {
  nice: ['AWWW 🥹', 'u get me bro', 'ur my best friend. my only friend', 'love u too man 🍺', 'ur gonna make me cry at the slots'],
  weird: ['its DAVE', 'DAVE. from the club', 'bro its me. DAVE', 'u have my shoes. remember?', '???'],
  mean: ['wow', 'ok thats it', 'after everything i did for u', 'u want ur money? come get it', 'rude'],
  sorry: ['...fine', 'ok i forgive u. hug? 🤗', 'u better be sorry', 'apology accepted. u still have my shoes'],
};
const ANGRY_HI = ['YOU. 😤', 'We need to TALK.', 'Oh you think you can text me like THAT?', 'Move. I\'m standing here now. ANGRILY.'];

// ---------- the 3D Dave ----------
// his look, down to the tie (it's his round the head: the shop's is a copy)
const DAVE = { sex: 'm', skin: '#f1c27d', hair: 'spiky', hairColor: '#6b4423', facial: 'stubble', face: 'sozzled', top: 'tshirt', shirt: '#dce8f6', pants: '#353c4a', shoes: '#4a2a12', hat: 'davetie', held: 'beer', build: 'big' };
/** Dave. over: anything he's wearing different (a balaclava, for the big one). */
export function buildDave(over = null) {
  if (!ready()) return chunkyDave();
  const a = buildAvatar({ ...DAVE, ...over });
  a.root.scale.setScalar(0.8);
  // his beer: put it away (mug.visible) and his hand's his own again
  const mug = a.held3;
  let held = true;
  Object.defineProperty(mug, 'visible', { get: () => held, set: (on) => (held = a.holding = on) });
  a.mug = mug;
  // his face, as a colour anybody can change (he goes red): his cheeks follow, a shade at a time
  const color = new THREE.Color(DAVE.skin);
  const shown = color.clone();
  a.headMat = { color };
  const before = a.mesh.onBeforeRender;
  a.mesh.onBeforeRender = (...x) => {
    if (Math.abs(color.r - shown.r) + Math.abs(color.g - shown.g) + Math.abs(color.b - shown.b) > 0.03) {
      shown.copy(color);
      a.blush(shown.getHex(), 1);
    }
    before(...x);
  };
  return a;
}
/** The old Dave, all spheres and capsules, for when the real people didn't load. */
function chunkyDave() {
  const skin = new THREE.MeshStandardMaterial({ color: 0xf1c27d, roughness: 0.65 });
  const shirt = new THREE.MeshStandardMaterial({ color: 0xdce8f6, roughness: 0.8 });
  const sweat = new THREE.MeshStandardMaterial({ color: 0xb4c6dc, roughness: 0.9 });
  const pants = new THREE.MeshStandardMaterial({ color: 0x353c4a, roughness: 0.8 });
  const red = new THREE.MeshStandardMaterial({ color: 0xc0182a, roughness: 0.6 });
  const hair = new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.9 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.5 });

  const root = new THREE.Group(); // at the waist
  const body = new THREE.Group();
  root.add(body);

  const shoe = new THREE.MeshStandardMaterial({ color: 0x4a2a12, roughness: 0.5 });
  const legs = [-0.24, 0.24].map((x) => {
    const g = new THREE.Group(); // pivots at the hip
    g.position.x = x;
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.15, 1.45, 12), pants);
    leg.position.y = -0.72;
    g.add(leg);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.14, 0.46), shoe);
    foot.position.set(0, -1.46, 0.09);
    g.add(foot);
    root.add(g);
    return g;
  });

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.52, 0.8, 6, 16), shirt);
  torso.scale.set(1, 1, 0.78);
  torso.position.y = 0.72;
  body.add(torso);
  for (const x of [-0.42, 0.42]) {
    const stain = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 8), sweat);
    stain.scale.set(0.5, 1, 0.9);
    stain.position.set(x, 1.05, 0.05);
    body.add(stain);
  }
  // open collar
  const collar = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.3, 3), skin);
  collar.rotation.x = Math.PI;
  collar.position.set(0, 1.42, 0.36);
  body.add(collar);

  const arm = (side) => {
    const g = new THREE.Group();
    g.position.set(side * 0.62, 1.3, 0);
    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.14, 0.75, 4, 10), shirt);
    upper.position.y = -0.45;
    g.add(upper);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 10), skin);
    hand.position.y = -0.95;
    g.add(hand);
    body.add(g);
    return { g, hand };
  };
  const armL = arm(-1);
  const armR = arm(1);

  // the beer, which never leaves his hand
  const mug = new THREE.Group();
  const glass = new THREE.Mesh(
    new THREE.CylinderGeometry(0.17, 0.15, 0.42, 16),
    new THREE.MeshStandardMaterial({ color: 0xffbe3c, roughness: 0.1, transparent: true, opacity: 0.85 })
  );
  mug.add(glass);
  const foam = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.1, 16), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 }));
  foam.position.y = 0.25;
  mug.add(foam);
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.03, 8, 16, Math.PI), glass.material);
  handle.rotation.z = -Math.PI / 2;
  handle.position.x = 0.17;
  mug.add(handle);
  mug.position.set(0, -1.05, 0.08);
  armL.g.add(mug);

  const head = new THREE.Group();
  head.position.y = 1.95;
  body.add(head);
  const headMat = skin.clone(); // his own, so he can go red in the face
  head.add(new THREE.Mesh(new THREE.SphereGeometry(0.42, 24, 18), headMat));
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 10), new THREE.MeshStandardMaterial({ color: 0xe0706a, roughness: 0.5 }));
  nose.position.set(0, -0.02, 0.41);
  head.add(nose);
  for (const x of [-0.15, 0.15]) {
    const eye = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.025, 0.02), dark); // half-shut, as always
    eye.position.set(x, 0.08, 0.39);
    eye.rotation.z = x * 0.8;
    head.add(eye);
    const cheek = new THREE.Mesh(
      new THREE.SphereGeometry(0.08, 10, 8),
      new THREE.MeshStandardMaterial({ color: 0xff6a6a, transparent: true, opacity: 0.55, roughness: 0.6 })
    );
    cheek.position.set(x * 1.6, -0.08, 0.33);
    head.add(cheek);
  }
  const grin = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.03, 8, 16, Math.PI), new THREE.MeshStandardMaterial({ color: 0x7a1d1d }));
  grin.rotation.z = Math.PI;
  grin.position.set(0, -0.14, 0.38);
  head.add(grin);
  // messy hair
  for (let i = 0; i < 9; i++) {
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.32, 6), hair);
    const a = (i / 9) * Math.PI * 2;
    spike.position.set(Math.cos(a) * 0.2, 0.36, Math.sin(a) * 0.2 - 0.04);
    spike.rotation.set(Math.sin(a) * 0.6, 0, -Math.cos(a) * 0.6);
    head.add(spike);
  }
  // the tie, tied round his head
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.43, 0.05, 8, 32), red);
  band.rotation.x = Math.PI / 2 - 0.2;
  band.position.y = 0.2;
  head.add(band);
  for (const [dz, rz] of [[0, 0.5], [0.08, 0.8]]) {
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.5, 0.03), red);
    tail.position.set(0.44, 0.02, -0.08 + dz);
    tail.rotation.z = rz;
    head.add(tail);
  }

  root.traverse((o) => o.isMesh && (o.castShadow = true));
  root.scale.setScalar(0.8);
  return { root, body, head, headMat, armL, armR, mug, legs };
}

// where Dave comes from (and staggers back to): the bar, in the south-west corner of the hall (BAR_SPOT)
// the games he'll watch you play (wherever he's found you)
const GAMES = new Set(['roulette', 'blackjack', 'slots', 'rodeo', 'pong']);
// 🤝 once a day, if you've the card for it: he pays you. There's always a story
const STORIES = [
  ['Here. {x}. Before you ask: yes, I sold the car on 17.', 'It landed on 18. A guy bought it off the wheel.'],
  ["Don't make it weird. {x}. I'm paying you BACK.", 'I found it in a coat. The coat was not mine.'],
  ['{x}! Every cent! …of some of it.', 'My wife found the OTHER receipt. We had a talk.'],
  ["I won. ME. {x}, that's your half.", "It's not half. Please don't do the maths."],
  ['{x}. Sorry it took a while. And the shoes.', 'I was going to invest it for you. In shrimp.'],
];
const NOPE = ['wow ok', 'After everything I did for you. 🥲', "Fine. I'll ask Grandma.", "Cool cool cool. I'm fine. I'm FINE.", "That's ok. I'll just stand here. Thirsty."];

/**
 * Dave comes and finds you: at the roulette table, at blackjack, on the bull's sawdust, wherever
 * you are, a real person on the casino floor (people3d.js), with his bubble over his head.
 * @param people    the people on the floor (people3d.js)
 * @param borrow    (amount, toPoint) => bool, move chips from you to Dave
 * @param repay     (amount, fromPoint) => void, the rarest event in the casino
 * @param isIdle    () => bool, nothing's got you right now: Dave may drop by
 * @param onSpill   () => void, he knocked his beer over the table
 */
export function createDave({ people, store, sound, toast, booze, getBalance, borrow, repay, isIdle, onSpill }) {
  const state = store.get('fr.dave', { met: false, owed: 0, texts: [] });
  // older saves kept only his last few texts; the phone keeps the whole conversation
  state.thread ??= (state.texts || []).map((x) => ({ from: 'dave', m: x.m, t: x.t }));
  state.mood ??= 0;
  state.lastRead ??= 0;
  delete state.texts;
  const save = () => store.set('fr.dave', state);
  // the phone plugs in here: open/close it, is it open, where its button is
  const hooks = {};
  let story = null;
  const listeners = [];
  const emit = (type, data) => listeners.forEach((fn) => fn(type, data));

  // visit state
  let mode = 'away'; // away | enter (on his way) | here | leave
  let modeT = 0;
  let react = null; // { kind: 'win'|'lose'|'ask', t }
  let spinsHere = 0;
  let idleT = 0;
  let visitTimer = null;
  let textTimer = null;
  let anger = 0; // 0..1, how red his face is
  let angryVisit = false;
  let awaitingSorry = false;
  let sorryTimer = null;
  let angryPending = false;
  let readTimer = null;
  let walkT = 0;

  // his face goes red, and steam comes out of his ears (puffs he keeps on his head)
  let face = null;
  let skin = null;
  const RED_FACE = new THREE.Color(0xe0302a);
  const steam = new THREE.Group();
  for (let i = 0; i < 8; i++) steam.add(new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false })));
  steam.visible = false;

  // ---------- Dave, on the floor ----------
  const me = people.add({
    id: 'dave',
    name: 'Dave',
    emoji: '🍺',
    color: '#ff9a1f',
    model: buildDave,
    from: () => BAR_SPOT,
    speed: 11, // a stagger, not a walk
    size: 0.97,
    top: 2.6,
    follow: () => mode === 'here',
    built(a) {
      face = a.headMat;
      skin = face.color.clone();
      a.head.add(steam);
    },
    animate: animateDave,
    tip: () => (state.owed ? `owes you ${money(state.owed)} · click to poke him` : 'click to poke him'),
    onClick: poke,
    onHit(kind) {
      if (mode === 'away') return;
      state.mood = clamp(state.mood - 15);
      save();
      clearTimeout(sorryTimer);
      awaitingSorry = false;
      emit('sorry', false);
      const line = kind === 'shot' ? '…am I dead? Is this heaven? Why is it a casino? 👻' : "OW. I'm telling my wife. 😭";
      setTimeout(() => leave(line), kind === 'shot' ? 3600 : 700);
    },
    onGone() {
      // something took you off (the show, the heist, the dream): he wanders back to the bar
      mode = 'away';
      angryVisit = false;
      awaitingSorry = false;
      clearTimeout(sorryTimer);
      emit('sorry', false);
      scheduleVisit();
    },
  });

  const say = (text, secs = 3.2) => me.say(text, secs);
  const at = () => me.world(0.9); // where the chips fly to (his hands, more or less)

  function meet(how) {
    if (state.met) return;
    state.met = true;
    save();
    scheduleTexts(40000);
    if (how === 'party') scheduleVisit(45000);
  }

  // ---------- visits ----------
  function scheduleVisit(ms = rand(150000, 300000)) {
    clearTimeout(visitTimer);
    visitTimer = setTimeout(() => (isIdle() && !document.hidden ? visit() : scheduleVisit(20000)), ms / often());
  }

  /** Dave sets off from the bar to wherever you are. */
  function visit(first = false, angry = false) {
    if (mode !== 'away') return false;
    clearTimeout(visitTimer);
    mode = 'enter';
    modeT = 0;
    spinsHere = 0;
    idleT = 0;
    angryVisit = angry;
    sound.blip(angry ? 110 : 220, angry ? 0.45 : 0.25, 'sawtooth', angry ? 0.09 : 0.05);
    me.come(() => {
      mode = 'here';
      modeT = 0;
      say(angry ? pick(ANGRY_HI) : first ? "Heyyy! I'm Dave! 🍺 You look like a person who'd lend a guy a fiver." : pick(HI), 3.6);
      react = { kind: 'win', t: 1.4 };
      if (angry) setTimeout(actAngry, 1400);
      else setTimeout(payBack, 4200);
    });
    return true;
  }

  /** Angry Dave, once he's found you: does something about it, then wants an apology. */
  function actAngry() {
    if (mode !== 'here' || !angryVisit) return;
    const bal = getBalance();
    if (bal >= 40 && Math.random() < 0.5) {
      const amt = Math.max(10, Math.floor(Math.min(250, bal * 0.4) / 10) * 10);
      say('This is INTEREST. 😤', 3);
      react = { kind: 'ask', t: 0 };
      setTimeout(() => {
        if (mode !== 'here' || !borrow(amt, at)) return;
        state.owed += amt;
        save();
        toast(`💸 Dave took ${money(amt)} as "interest". (He now "owes" you ${money(state.owed)}.)`);
      }, 1000);
    } else {
      say('Oops. 🍺 (Not oops.)', 3);
      react = { kind: 'win', t: 1.2 };
      onSpill?.();
      toast('🍺 Dave poured his beer all over the table. Everything is sticky now.');
    }
    setTimeout(() => {
      if (mode !== 'here') return;
      awaitingSorry = true;
      emit('sorry', true);
      wantSorry();
      clearTimeout(sorryTimer);
      sorryTimer = setTimeout(() => {
        if (!awaitingSorry) return;
        awaitingSorry = false;
        emit('sorry', false);
        state.mood = -15;
        save();
        leave("Fine. FINE. I'm leaving. 😤");
      }, 75000);
    }, 3800);
  }

  /** Arms folded, foot tapping: say it to his face (or text it, coward). */
  function wantSorry() {
    if (mode !== 'here' || !awaitingSorry) return;
    me.ask("I'm not leaving until you say sorry. 😤", [
      {
        label: 'Sorry, Dave 🥺',
        act: () => {
          state.mood = clamp(state.mood + MOOD.sorry);
          save();
          apologized();
        },
      },
      {
        label: 'Pay me back first.',
        act: () => {
          state.mood = clamp(state.mood + MOOD.mean / 2);
          save();
          react = { kind: 'lose', t: 0 };
          say('UNBELIEVABLE. 😤', 3);
          setTimeout(wantSorry, 6000);
        },
      },
    ], { secs: 30, onTimeout: () => setTimeout(wantSorry, 2000) });
  }

  /** The food courier walks past and Dave helps himself. */
  function snatch(food) {
    if (mode !== 'here') return;
    react = { kind: 'ask', t: 0 };
    say(`Ooh, ${food}! For ME? You shouldn't have! 😋`, 3.5);
    state.mood = clamp(state.mood + 10);
    save();
    setTimeout(() => fromDave(`thx for the ${food} bro 😋 u r a real one`), 20000);
  }

  function apologized() {
    if (!awaitingSorry) return;
    awaitingSorry = false;
    angryVisit = false;
    clearTimeout(sorryTimer);
    emit('sorry', false);
    react = { kind: 'win', t: 0 };
    say('...fine. Hug? 🤗', 3);
    setTimeout(() => leave('Love you man. Bye.'), 3500);
  }

  function leave(line = pick(BYE)) {
    if (mode !== 'here' && mode !== 'enter') return;
    mode = 'leave';
    modeT = 0;
    say(line, 3.5);
    me.leave(() => {
      mode = 'away';
      angryVisit = false;
      scheduleVisit();
    });
  }

  /** Can he borrow some? (He's good for it.) */
  function ask() {
    if (mode !== 'here' || me.asking() || people.asking()) return;
    const bal = getBalance();
    if (bal < 10) return say("Bro you're broker than me 😬 I'll buy YOU a drink. (He will not.)", 4);
    const amt = [25, 50, 100].filter((x) => x <= bal * 0.25).pop() || 5;
    react = { kind: 'ask', t: 0 };
    me.ask(pick(ASK).replace('{x}', money(amt)), [
      { label: `Sure, Dave 👍 (${money(amt)})`, act: () => lend(amt) },
      {
        label: 'No. 🙅',
        act: () => {
          state.mood = clamp(state.mood - 6);
          save();
          react = { kind: 'lose', t: 0 };
          say(pick(NOPE), 3);
        },
      },
    ], { secs: 15, onTimeout: () => mode === 'here' && say(pick(["I'll take that as a maybe 👍", "Silence. Cool. I'll ask again later."]), 3) });
  }
  function lend(amt) {
    if (mode !== 'here') return;
    if (!borrow(amt, at)) return say(getBalance() < amt ? "Oh. You don't have it. That's ok. I'll ask again later 😬" : "After this round, then. I can wait. (He can't wait.)", 3.4);
    state.owed += amt;
    save();
    react = { kind: 'win', t: 0.4 };
    toast(`💸 You lent Dave ${money(amt)}. He's good for it. (He owes you ${money(state.owed)}.)`);
    setTimeout(() => mode === 'here' && say(pick(["I'm good for it! 👍", 'Thanks bro. Love you.', "I'll pay you back with interest. Negative interest."])), 900);
  }

  /** After every spin of whatever you're playing, while he's stood watching. */
  function onSpin(net) {
    if (mode !== 'here') return;
    if (angryVisit) {
      react = { kind: net < 0 ? 'win' : 'lose', t: 0 };
      if (!me.asking()) say(net < 0 ? 'HA! Karma. 😤' : net > 0 ? "That doesn't count." : 'Hmph.');
      return;
    }
    spinsHere++;
    idleT = 0;
    if (net > 0) {
      react = { kind: 'win', t: 0 };
      say(pick(WIN));
      // extremely rare: he pays some of it back
      if (state.owed > 0 && Math.random() < 0.12) {
        setTimeout(() => {
          if (mode !== 'here') return;
          repay(1, at);
          state.owed = Math.max(0, state.owed - 1);
          save();
          say("Here, paying you back! …well, $1 of it. We're even-ish.", 3.5);
        }, 1600);
      }
    } else if (net < 0) {
      react = { kind: 'lose', t: 0 };
      say(pick(LOSE));
      if (Math.random() < 0.55) setTimeout(() => payBack() || ask(), 1800);
    }
    if (spinsHere >= 3) setTimeout(() => mode === 'here' && !me.asking() && leave(), 4500);
  }
  // (main.js tells him about roulette; the rest he sees for himself, stood there)
  on('spin', (e) => e.game !== 'roulette' && GAMES.has(e.game) && onSpin(e.net));

  /** 🤝 Dave Pays Back (a power-up): $50 to $500, hand to hand, with an apology. Once a day. */
  function payBack() {
    const deal = powerups.fx('daveowes');
    if (!deal || mode !== 'here' || angryVisit || me.asking() || !powerups.canOnce('daveowes')) return false;
    if (powerups.capLeft() < deal.min) return spent('daveowes'), false; // (he'll have it tomorrow. He says)
    const most = Math.min(deal.max, powerups.capLeft());
    const got = powerups.money(Math.round((deal.min + Math.random() * (most - deal.min)) / 5) * 5, 'daveowes');
    if (!got) return false;
    powerups.once('daveowes');
    const [hello, story] = pick(STORIES);
    react = { kind: 'ask', t: 0 };
    say(hello.replace('{x}', money(got)), 4);
    setTimeout(() => {
      repay(got, at); // (it's yours whether or not he's still stood there)
      state.owed = Math.max(0, state.owed - got);
      save();
      acted('daveowes', { amount: got, line: state.owed ? `He still owes you ${money(state.owed)}` : 'With a story', from: at() });
      react = { kind: 'win', t: 0 };
    }, 1300);
    setTimeout(() => mode === 'here' && !me.asking() && say(story, 4), 4300);
    return true;
  }
  // (somebody told him you've got a card with his name on it: he's on his way)
  powerups.onPick(({ card }) => card.id === 'daveowes' && (meet('card'), scheduleVisit(rand(25000, 45000))));

  // click Dave (or tap him)
  function poke() {
    if (mode !== 'here') return;
    react = { kind: 'win', t: 0.6 };
    say(state.owed ? `${pick(POKE)} (owes you ${money(state.owed)})` : pick(POKE));
    sound.blip(300, 0.08, 'triangle', 0.08);
  }

  // ---------- animation, every frame he's on the floor ----------
  function animateDave(a, dt, t, { walking }) {
    modeT += dt;
    if (walking) walkT += dt;
    if (mode === 'here') {
      // hang around; ask for money if nothing's happening, leave eventually
      idleT += dt;
      if (angryVisit) {
        // an angry Dave doesn't chat, he waits for his apology (see actAngry)
      } else if (idleT > 22 && Math.random() < dt * 0.15 && !people.asking()) {
        idleT = 0;
        Math.random() < 0.5 ? ask() : say(pick(TEXTS.slice(1, 6)).replace(/^./, (c) => c.toUpperCase()));
      }
      if (modeT > 80 && !angryVisit && !me.asking()) leave();
    }

    // drunk idle: sway, wobbly head, a sip every few seconds
    const b = a.body;
    const stride = Math.sin(walkT * 7);
    b.position.y = (walking ? Math.abs(stride) * 0.12 : 0) + Math.sin(t * 2.3) * 0.03;
    b.rotation.z = Math.sin(t * 1.3) * 0.12 + (walking ? stride * 0.1 : 0);
    b.rotation.x = 0.18 + Math.sin(t * 0.9) * 0.05;
    a.head.rotation.z = Math.sin(t * 1.9 + 1) * 0.18;
    a.head.rotation.x = Math.sin(t * 1.1) * 0.08;
    // legs: a proper stagger when walking, a drunk little shuffle when not
    const swing = walking ? stride * 0.55 : Math.sin(t * 2.6) * 0.12;
    a.legs[0].rotation.x = swing;
    a.legs[1].rotation.x = -swing;
    const sip = Math.max(0, Math.sin(t * 0.9) - 0.75) * 4; // 0..1 now and then
    let aL = 0.3 + sip * 2.2;
    let aR = -0.25 + Math.sin(t * 2.1) * 0.12;
    let spread = 0;
    if (awaitingSorry && !react) {
      aR = 0.5; // arms folded, more or less
      aL = 0.9;
    }
    if (react) {
      react.t += dt;
      const k = react.t;
      if (react.kind === 'win') {
        aL = aR = Math.PI * 0.9 + Math.sin(k * 16) * 0.3; // both arms up, beer everywhere
        spread = 0.35;
        b.position.y += Math.abs(Math.sin(k * 9)) * 0.25;
      } else if (react.kind === 'lose') {
        b.rotation.x = 0.55; // slump
        a.head.rotation.x = 0.4;
      } else if (react.kind === 'ask') {
        aR = -1.4 + Math.sin(k * 5) * 0.08; // hand out, palm up
      }
      if (k > 2.2) react = null;
    }
    a.armL.g.rotation.x = -aL;
    a.armR.g.rotation.x = react?.kind === 'ask' ? aR : -aR;
    a.armL.g.rotation.z = -spread;
    a.armR.g.rotation.z = spread;

    // angry: face goes red, steam comes out of his ears
    anger += ((angryVisit ? 1 : 0) - anger) * (1 - Math.exp(-dt * 2));
    if (face) face.color.copy(skin).lerp(RED_FACE, anger);
    steam.visible = anger > 0.05;
    if (steam.visible) {
      steam.children.forEach((puff, i) => {
        const k = (t * 0.8 + i / steam.children.length) % 1;
        puff.position.set((i % 2 ? 1 : -1) * (0.45 + k * 0.25), 0.1 + k * 0.9, 0);
        puff.scale.setScalar(0.06 + k * 0.16);
        puff.material.opacity = (1 - k) * 0.8 * anger;
      });
    }
  }

  // ---------- texts ----------
  /** The phone's text tone: a bright little three-note chime, and a buzz on real phones. */
  function textTone() {
    // your ringtone (the phone plugs it in), or the classic chime
    if (hooks.tone) hooks.tone();
    else
      [1318.5, 1975.5, 2637].forEach((f, i) => {
        sound.blip(f, 0.16, 'triangle', 0.11, i * 0.085);
        sound.blip(f * 2, 0.06, 'sine', 0.03, i * 0.085);
      });
    // (browsers only allow vibrating once you have interacted with the page)
    try {
      if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.([70, 50, 70]);
    } catch {}
  }

  /** A message from Dave lands in the thread: tone, buzz, and a word on screen unless you're reading it. */
  function fromDave(msg, { banner = true } = {}) {
    state.thread = [...state.thread, { from: 'dave', m: msg, t: Date.now() }].slice(-60);
    save();
    textTone();
    emit('message');
    hooks.onText?.(msg);
    if (!banner || hooks.isReading?.()) return;
    toast(`💬 Dave 🍺: ${msg}  (📱 T)`);
  }

  function text(msg) {
    msg ||= state.owed > 0 && Math.random() < 0.35 ? pick(OWED_TEXTS)(state.owed) : pick(TEXTS);
    fromDave(msg);
  }

  // ---------- talking back ----------
  const clamp = (v) => Math.max(-100, Math.min(100, v));
  function reply(kind, msg) {
    state.thread = [...state.thread, { from: 'me', m: msg, t: Date.now() }].slice(-60);
    state.mood = clamp(state.mood + MOOD[kind]);
    state.lastRead = Date.now();
    clearTimeout(readTimer);
    save();
    emit('message');
    if (kind === 'sorry') apologized();
    setTimeout(() => {
      emit('typing', true);
      setTimeout(() => {
        emit('typing', false);
        const angry = kind === 'mean' && state.mood <= ANGRY_AT;
        fromDave(angry ? 'omw 😤' : pick(ANSWERS[kind]), { banner: false });
        // "who is this?" gets you a flood
        if (kind === 'weird' && Math.random() < 0.5) {
          setTimeout(() => fromDave('ITS DAVE', { banner: false }), 700);
          setTimeout(() => fromDave('D A V E', { banner: false }), 1400);
        }
        checkMood();
      }, rand(1100, 2600));
    }, 600);
  }

  function checkMood() {
    if (state.mood <= ANGRY_AT && !angryPending && mode === 'away') {
      angryPending = true;
      state.mood = -30;
      save();
      const go = () => {
        if (mode !== 'away') return setTimeout(go, 3000);
        if (!isIdle(true)) return setTimeout(go, 2500);
        angryPending = false;
        hooks.closePhone?.();
        setTimeout(() => visit(false, true), 500);
      };
      setTimeout(go, rand(5000, 9000));
    } else if (state.mood >= GIFT_AT) {
      state.mood = 25;
      save();
      setTimeout(() => fromDave('sending u something 😏', { banner: false }), 1500);
      setTimeout(() => {
        const from = hooks.phonePoint?.() || { x: innerWidth - 60, y: 40 };
        if (state.owed >= 25 && Math.random() < 0.35) {
          repay(25, from);
          state.owed -= 25;
          save();
          toast(`💸 Dave sent you ${money(25)} back! He still owes you ${money(state.owed)}.`);
        } else {
          // (cash, not a cocktail: a drink's only ever something you ordered)
          repay(10, from);
          toast('💸 Dave sent you $10. "get urself a drink, king". No idea whose $10 it is.');
        }
      }, 3500);
    }
  }

  /** You opened his thread. Read and not answering is a choice, and he'll notice. */
  function markRead() {
    const had = unread();
    state.lastRead = Date.now();
    save();
    emit('read');
    clearTimeout(readTimer);
    if (!had) return;
    readTimer = setTimeout(() => {
      state.mood = clamp(state.mood + MOOD.ignored);
      save();
      fromDave(pick(['i can see u read that', '???', 'wow ok', 'left on read. by u. of all people']));
      checkMood();
    }, 45000);
  }
  const unread = () => state.thread.filter((x) => x.from === 'dave' && x.t > state.lastRead).length;

  function scheduleTexts(ms = rand(100000, 200000)) {
    clearTimeout(textTimer);
    textTimer = setTimeout(() => {
      if (isIdle() && mode === 'away' && !document.hidden) text();
      scheduleTexts();
    }, ms);
  }

  // Being drunk enough is how you meet Dave if you've never been to a bottle party
  setInterval(() => {
    if (!state.met && booze.level() >= 3 && isIdle() && mode === 'away') {
      meet('bar');
      visit(true);
    }
  }, 4000);

  if (state.met) {
    scheduleVisit(rand(60000, 120000));
    scheduleTexts(rand(45000, 90000));
  }

  // console: Dave walks over now, wherever you are (casino.dave(true): an angry Dave)
  (window.casino ??= {}).dave = (angry = false) => {
    if (mode !== 'away') return `Dave is already ${mode === 'leave' ? 'leaving' : 'here'}. 🍺`;
    meet('bar');
    visit(false, !!angry);
    return angry ? '😤 Dave is on his way. He is not happy.' : '🍺 Dave is on his way.';
  };
  // …and asks to borrow some, now (casino.dave.borrow())
  // …and pays you back, now, if you've the 🤝 card (once a day: casino.powerups.prime('daveowes') and he'll do it again)
  window.casino.dave.pay = () => (mode !== 'here' ? "Dave isn't stood with you yet. (casino.dave() first)" : payBack() ? '🤝 It is happening.' : 'Not today. (No card, already paid today, or the cards are all paid out.)');
  window.casino.dave.borrow = () => (mode !== 'here' ? "Dave isn't stood with you yet. (casino.dave() first)" : me.asking() || people.asking() ? 'Somebody is already asking you something.' : (ask(), '🍺 Dave wants a loan.'));

  return {
    meet,
    onSpin,
    visit,
    text,
    reply,
    markRead,
    unread,
    met: () => state.met,
    owed: () => state.owed,
    /** the arcade's Daves borrow too (on paper), and a golden one pays back $1 (negative) */
    owe: (amt) => {
      state.owed = Math.max(0, state.owed + amt);
      save();
    },
    mood: () => state.mood,
    thread: () => state.thread,
    texts: () => state.thread.filter((x) => x.from === 'dave').map((x) => x.m),
    /** on the floor: on his way to you, with you, or staggering off */
    here: () => mode !== 'away',
    /** stood right next to you */
    beside: () => mode === 'here',
    /** where he's stood (the courier walks past him) */
    where: () => me.root.position,
    wantsSorry: () => awaitingSorry,
    snatch,
    /** Subscribe to 'message' | 'typing' | 'read' | 'sorry'. */
    on: (fn) => listeners.push(fn),
    /** The phone plugs in: openPhone(app), closePhone(), isReading(), phonePoint(), onText(msg), tone(). */
    setHooks: (h) => Object.assign(hooks, h),
    /** A storyline (🦹 the heist) plugs in its own answer chips: { chips() => [{ id, m }], pick(id) }. */
    setStory: (s) => (story = s),
    storyChips: () => story?.chips() || [],
    storyPick(id, m) {
      state.thread = [...state.thread, { from: 'me', m, t: Date.now() }].slice(-60);
      state.lastRead = Date.now();
      clearTimeout(readTimer);
      save();
      story?.pick(id);
      emit('message');
    },
  };
}
