// 🎩 PRESTON GOLDWORTH III, your rival. Old money, new hair. Bets against you on purpose.
// About ten spins into a session he strolls up to your roulette table in 3D and offers side bets
// between spins ("My black against your red, old sport"), settled by your next spin (0 is his, obviously).
// Decline and he texts you about it. Send Dave over and Dave "borrows" from him (you get a cut).
// Over a few sessions it turns into a feud: he flirts with your date, then challenges you to THE DUEL
// for his signet ring. Win it and he's clearing your glasses. Lose it and he's wearing your hat.
// The maths and the feud's state machine live in rival-feud.js (so node can check them).

import * as THREE from 'three';
import { buildAvatar, disposeAvatar, animateAvatar } from './avatar.js';
import { colorOf } from './wheel.js';
import { on, emit } from './events.js';
import { HUMBLED, fresh, stake, duelStake, hisColour, outcome, feud } from './rival-feud.js';

const pick = (a) => a[(Math.random() * a.length) | 0];
const rand = (a, b) => a + Math.random() * (b - a);
const money = (n) => '$' + Math.round(n).toLocaleString('en-US');
const today = () => new Date().toDateString();

// right of the wheel: clear of Dave (left, on the felt), your date (front left), Grandma (front) and the UFO (behind)
const START = new THREE.Vector3(13, 0.8, 1.9);
const SPOT = new THREE.Vector3(5.4, 0.8, 1.9);
const SPINS_BEFORE = 10; // spins into a session before he notices you
const OFFERS_PER_VISIT = 3;
const WALK = 3.6; // seconds. He has never had to hurry.

export const LOOK = { skin: '#ffdbac', hair: 'short', hairColor: '#e8c46a', facial: 'mustache', face: 'smirk', top: 'tux', hat: 'tophat', glasses: 'monocle', held: 'martini', build: 'slim' };
const BUSBOY = { ...LOOK, top: 'tshirt', shirt: '#dce8f6', neck: 'bowtie', hat: null, held: null, face: 'shock' }; // he kept the monocle

// ---------- 💬 what he says ----------
const HI = ['Ah. You again. Splendid.', 'Mind if I stand here? I own the floor. Spiritually.', 'Preston Goldworth. The Third. You may call me Sir.', "Don't get up. You weren't going to."];
const YES = ['Splendid. I do love a charity case.', "Marvellous. Daddy's watching.", 'Bold. Wrong, but bold.'];
const NO = ['Declined? How very… thrifty.', 'Suit yourself, old sport. Do you own a suit?', 'Father warned me about people who check prices.', "I'll tell the papers. LOCAL GAMBLER SAYS NO."];
const HE_WINS = ['Put it on the yacht.', 'Money always finds its way home to Goldworth.', "Don't cry, old sport. It stains the felt."];
const HE_LOSES = ['A rounding error. I have several.', 'Father will hear of this.', 'I let you have that one. Noblesse oblige.'];
const ZERO = 'Zero! House rules, old sport. And I am, in a sense, the house.';
const BYE = ['Ta-ta. The helicopter is double-parked.', "I must dash. Polo. You wouldn't know it.", 'Same time next week? I shall bring more money. I always do.'];
const GLASSES = ["Your glasses, sir. …Don't look at me.", 'Finished with this? …Old sport.', 'I clear glasses now. By choice. (Not by choice.)'];
const TEXTS = [
  'old sport. did you get home alright. in what, I wonder',
  'bought the casino next door. painting it black. MY colour',
  'the hair is new. you may compliment it',
  'my butler says hello. he earns more than you',
  'do you rent your chips or own them',
  "father says I shouldn't text the help. you're not the help. you're a customer. worse",
];
const SNUB_TEXTS = ['still thinking about you saying no. adorable', "had my lawyers look at your 'no'. not binding", 'you declined a GOLDWORTH. the portraits in the hall are whispering'];
const BUSBOY_TEXTS = ['the agency says I must "clear glasses" now. which glasses. there are so many', 'my name tag says PRESTON. no numeral. no dignity', 'if you see father, I am "at polo"'];

/**
 * @param gf         your date (he flirts with them in act 2): dating(), name(), emoji(), love(), nudge(d)
 * @param dave       here() → Dave's at the table, and may be sent over
 * @param look()     your character (he fancies your hat)
 * @param myBets()   the bets on the felt (or the last spin's), a Map of bet key → amount
 * @param take(amount, point) / give(amount, point)  chips to him and back, flying across the screen
 * @param isIdle()   nothing else is going on at the table
 * @param phone()    the phone, once there is one (for the badge)
 * @param banned()   🏛️ you own the casino and threw him off the premises
 */
export function createRival({ wheel, stage, store, sound, toast, gf, dave, look, getBalance, myBets, take, give, isIdle, phone, banned = () => false }) {
  let state = { ...fresh(), ...store.get('fr.rival', {}) };
  const save = () => store.set('fr.rival', state);

  let him = null; // { a, phase: 'in' | 'stay' | 'out', t, emote, until }
  let spins = 0; // this session
  let visited = false; // once a session is plenty
  let offers = 0; // this visit
  let card = null;
  let idleT = 0;
  let bubbleT = 0;

  const bubble = document.createElement('div');
  bubble.className = 'dave-bubble rival-bubble';
  stage.appendChild(bubble);

  // a bet still on the table when you closed the tab: his lawyer sends your stake back
  if (state.pending) {
    const { amount } = state.pending;
    state.pending = null;
    save();
    setTimeout(() => {
      give(amount, { x: innerWidth - 80, y: 90 });
      toast(`🎩 Preston's lawyer returns your ${money(amount)}. "The wager was never consummated."`);
    }, 3000);
  }

  const whenIdle = (fn, ms = 0) => setTimeout(() => (isIdle() ? fn() : whenIdle(fn, 1500)), ms);

  function say(text, secs = 3.2) {
    bubble.textContent = text;
    bubble.classList.remove('pop');
    void bubble.offsetWidth;
    bubble.classList.add('pop');
    bubbleT = secs;
  }
  function react(emote) {
    if (!him) return;
    him.emote = emote;
    him.until = wheel.clock.elapsedTime + 2.4;
  }

  // his screen position, for the bubble and the chips flying to (and, rarely, from) him
  const tmp = new THREE.Vector3();
  function point(yUp = 1.4) {
    if (!him) return { x: innerWidth - 80, y: 90 };
    him.a.root.getWorldPosition(tmp);
    tmp.y += yUp;
    tmp.project(wheel.camera);
    const r = wheel.renderer.domElement.getBoundingClientRect();
    return { x: r.left + ((tmp.x + 1) / 2) * r.width, y: r.top + ((1 - tmp.y) / 2) * r.height };
  }

  // ---------- 🚶 in 3D ----------
  function dress() {
    const pos = him?.a?.root.position.clone() || START.clone();
    if (him?.a) disposeAvatar(him.a);
    const a = buildAvatar(state.act === HUMBLED ? BUSBOY : { ...LOOK, hat: state.hat?.date === today() ? state.hat.id : LOOK.hat });
    a.root.scale.setScalar(0.74);
    a.root.position.copy(pos);
    wheel.scene.add(a.root);
    return a;
  }

  function come(force = false) {
    if (him || banned() || (visited && !force)) return;
    visited = true;
    offers = 0;
    idleT = 0;
    him = { a: null, phase: 'in', t: 0, emote: null, until: 0 };
    him.a = dress();
    sound.blip(523, 0.12, 'triangle', 0.05);
    sound.blip(784, 0.2, 'triangle', 0.05, 0.12); // a little fanfare. For himself.
  }

  function arrived() {
    if (state.act === HUMBLED) {
      say(pick(GLASSES), 4);
      toast("🎩 Preston Goldworth III, busboy, clears your empty glasses. He doesn't make eye contact.");
      emit('rival', { type: 'busboy' });
      return setTimeout(leave, 4500);
    }
    say(pick(HI));
    react('wave');
    if (state.act >= 2 && gf.dating()) {
      whenIdle(flirt, 3000);
      whenIdle(offer, 8000);
    } else whenIdle(offer, 3000);
  }

  function leave() {
    if (!him || him.phase !== 'stay' || state.pending) return;
    card?.remove();
    card = null;
    if (state.act !== HUMBLED) say(pick(BYE));
    him.phase = 'out';
    him.t = 0;
  }

  // ---------- 💋 act 2: your date ----------
  function flirt() {
    if (!him || !gf.dating()) return;
    const n = gf.name();
    say(`${n}, is it? Exquisite taste. Present company excepted.`, 4);
    emit('rival', { type: 'flirt' });
    setTimeout(() => {
      if (!gf.dating()) return;
      if (gf.love() < 50) {
        toast(`${gf.emoji()} ${n} laughs at Preston's joke. A little too long. ❤️ −6`);
        gf.nudge(-6);
      } else toast(`${gf.emoji()} ${n}: "I'm taken. By someone with fewer numerals."`);
    }, 2200);
  }

  // ---------- 🎲 the side bet (and THE DUEL) ----------
  function offer() {
    if (!him || him.phase !== 'stay' || card || state.pending) return;
    if (document.querySelector('.gf-talk')) return whenIdle(offer, 2500); // someone else is chatting you up
    if (offers >= OFFERS_PER_VISIT) return leave();
    const bal = getBalance();
    const duel = state.act === 3;
    const amount = duel ? duelStake(bal) : stake(bal);
    if (amount < (duel ? 100 : 10) || bal < amount) {
      say("Broke? How quaint. I'll come back when you're interesting.", 4);
      offers = OFFERS_PER_VISIT;
      return setTimeout(leave, 4000);
    }
    const bets = myBets();
    const his = hisColour(bets.get('red'), bets.get('black'));
    const yours = his === 'black' ? 'red' : 'black';
    card = document.createElement('div');
    card.className = `gf-talk rival-talk${duel ? ' duel' : ''}`;
    card.innerHTML = `
      <div class="gf-who">🎩 Preston Goldworth III</div>
      <p>${duel ? `"A duel, old sport. My signet ring against ${money(amount)} of yours. One spin. ${his === 'black' ? 'Black' : 'Red'} is mine."` : `"My ${his} against your ${yours}, old sport. ${money(amount)}?"`}</p>
      <small class="gf-warn">Settles on your next spin. 0 goes to him.</small>
      <div class="gf-lines">
        <button type="button" class="btn" data-rv="yes">${duel ? '⚔️ Accept the duel' : `🤝 Accept: ${money(amount)} on ${yours}`}</button>
        <button type="button" class="btn" data-rv="no">🙅 Decline</button>
        ${!duel && dave.here() ? '<button type="button" class="btn" data-rv="dave">🍺 Send Dave over</button>' : ''}
      </div>`;
    stage.appendChild(card);
    card.addEventListener('click', (e) => {
      const b = e.target.closest('[data-rv]');
      if (b) answer(b.dataset.rv, { his, amount, duel });
    });
    sound.blip(392, 0.1, 'triangle', 0.06);
    sound.blip(587, 0.14, 'triangle', 0.06, 0.1);
  }

  function answer(kind, b) {
    if (kind === 'yes') {
      if (!take(b.amount, point)) return toast(getBalance() < b.amount ? `🎩 "You can't cover ${money(b.amount)}, old sport. Pity."` : '🎩 "No more bets, old sport. Wait for the ball."');
      state.pending = b;
      say(b.duel ? 'To the death! (Of your savings.)' : pick(YES));
    } else if (kind === 'no') {
      say(pick(NO));
      react('peace');
      setTimeout(() => text(pick(SNUB_TEXTS)), rand(40000, 80000));
      emit('rival', { type: 'decline' });
    } else {
      const cut = Math.max(5, Math.round(b.amount / 5));
      say('Is he… with you?');
      toast(`🍺 Dave staggers over: "Spot me ${money(b.amount)}, bro? For a system." Preston pays him to leave. Your cut: ${money(cut)}.`);
      setTimeout(() => give(cut, point), 1200);
      emit('rival', { type: 'dave' });
    }
    card.remove();
    card = null;
    offers++;
    state = feud(state, 'offer');
    save();
    refreshPhone();
  }

  function settle(b) {
    state.pending = null;
    state = feud(state, { result: b.result, duel: b.duel });
    save();
    if (b.result === 'you') {
      give(b.duel ? b.amount : b.amount * 2, point);
      react('facepalm');
      if (b.duel) {
        say('That ring has been in the family for three hundred years!', 4);
        toast(`💍 You won Preston's signet ring! He seems smaller, somehow. (Your ${money(b.amount)} comes home.)`);
        [523, 659, 784, 1047].forEach((f, i) => sound.blip(f, 0.2, 'triangle', 0.1, i * 0.1));
        emit('rival', { type: 'duel-won' });
        setTimeout(() => text('I would like the ring back. father has noticed. father notices EVERYTHING'), 60000);
      } else {
        say(pick(HE_LOSES));
        toast(`🎩 You beat Preston: +${money(b.amount)}. He calls it "a rounding error".`);
        emit('rival', { type: 'win' });
      }
    } else {
      react('flex');
      if (b.duel) {
        const hat = look().hat;
        if (hat) state.hat = { date: today(), id: hat };
        save();
        say(hat ? 'Gloat. Gloat gloat. Your hat, please.' : "I'd take your hat, but you haven't one. I shall take your dignity.", 4);
        toast(`🎩 Preston wins the duel, and your ${money(b.amount)}.${hat ? " He's wearing your hat for the rest of the day." : ''}`);
        if (hat && him) him.a = dress();
        emit('rival', { type: 'duel-lost' });
        setTimeout(() => text('you looked so brave. like a little soldier. a losing one'), 50000);
      } else {
        say(b.result === 'zero' ? ZERO : pick(HE_WINS), 4);
        sound.blip(196, 0.3, 'sawtooth', 0.04);
        emit('rival', { type: 'lose' });
      }
    }
    refreshPhone();
    // a duel is a once-a-visit thing; side bets go on until he's bored
    setTimeout(() => (b.duel ? leave() : whenIdle(offer)), 4500);
  }

  on('spin', (e) => {
    if (e.game !== 'roulette') return;
    spins++;
    idleT = 0;
    if (card) {
      // you spun without answering: the offer lapses (and he only asks so many times)
      card.remove();
      card = null;
      offers++;
    }
    const b = state.pending;
    if (b && !b.result) {
      b.result = outcome(b.his, colorOf(e.n));
      whenIdle(() => settle(b), 1200); // after the ball, the chips and the fanfare
    } else if (!b && him?.phase === 'stay') whenIdle(offer, 2500);
    if (!him && !visited && spins >= SPINS_BEFORE) whenIdle(() => come(), 3000);
  });

  // ---------- 🎞️ every frame of the roulette scene ----------
  wheel.onFrame((dt, t) => {
    if (bubbleT > 0 && (bubbleT -= dt) <= 0) bubble.classList.remove('pop');
    if (!him) return;
    him.t += dt;
    const { a } = him;
    const walking = him.phase !== 'stay';
    if (him.phase === 'in') {
      a.root.position.lerpVectors(START, SPOT, Math.min(1, him.t / WALK));
      if (him.t >= WALK) {
        him.phase = 'stay';
        him.t = 0;
        arrived();
      }
    } else if (him.phase === 'out') {
      a.root.position.lerpVectors(SPOT, START, Math.min(1, him.t / WALK));
      if (him.t >= WALK) {
        disposeAvatar(a);
        him = null;
        return;
      }
    } else if ((idleT += dt) > 100 && isIdle()) leave(); // nobody's spinning: he has polo
    if (him.emote && t > him.until) him.emote = null;
    animateAvatar(a, t, { emote: walking ? null : him.emote });
    const stride = walking ? Math.sin(t * 6) * 0.4 : 0;
    a.legs[0].rotation.x = stride;
    a.legs[1].rotation.x = -stride;
    a.root.rotation.y = walking ? (him.phase === 'in' ? -Math.PI / 2 : Math.PI / 2) : -0.5; // nose in the air, half turned to you

    // keep the bubble over his head (and on screen: he stands near the edge on phones)
    if (bubble.classList.contains('pop')) {
      const s = point(2.1);
      const sr = stage.getBoundingClientRect();
      bubble.style.left = `${Math.max(100, Math.min(sr.width - 100, s.x - sr.left))}px`;
      bubble.style.top = `${s.y - sr.top}px`;
    }
  });

  // ---------- 📱 his texts ----------
  const unread = () => state.texts.filter((x) => x.t > state.lastRead).length;
  const refreshPhone = () => (phone()?.badge(), phone()?.refresh('rival'));
  function text(m) {
    state.texts = [...state.texts, { m, t: Date.now() }].slice(-30);
    save();
    toast(`🎩 Preston: ${m}`);
    sound.blip(1046, 0.08, 'triangle', 0.06);
    sound.blip(1568, 0.12, 'triangle', 0.05, 0.09);
    refreshPhone();
  }
  // once you've met, he checks in once a session, whether you like it or not
  if (state.offers) {
    setTimeout(() => {
      if (document.hidden) return;
      const { w, l } = state.record;
      const pool = state.act === HUMBLED ? BUSBOY_TEXTS : [...TEXTS, `${l}–${w} to me, old sport. having it engraved. on something cheap, for you`];
      text(pick(pool));
    }, rand(240000, 480000));
  }

  const app = {
    id: 'rival',
    label: 'Preston',
    emoji: '🎩',
    dot: () => unread() > 0,
    html: (header) => {
      const { w, l } = state.record;
      const status =
        state.act === HUMBLED ? '💍 You have his signet ring. He clears glasses now.' :
        state.act === 3 ? '⚔️ He wants a duel. His ring against your chips.' :
        state.act === 2 ? '💋 He has noticed your date.' :
        '🎩 Old money, new hair.';
      const msgs = state.texts.map((x) => `<div class="msg them">${x.m}</div>`).join('') || "<div class=\"msg-stamp\">No messages. You don't know a Preston. Yet.</div>";
      return `${header('Preston Goldworth III', 'bets against you on purpose')}
        <div class="rv-record"><b>${w}–${l}</b><small>you vs. him</small><span>${status}</span></div>
        <div class="msg-list">${msgs}</div>
        <button type="button" class="btn rv-block">🚫 Block number</button>`;
    },
    mount(v) {
      const list = v.querySelector('.msg-list');
      list.scrollTop = list.scrollHeight;
      if (!unread()) return;
      state.lastRead = Date.now();
      save();
      phone()?.badge();
    },
    click(b) {
      if (!b.classList.contains('rv-block')) return false;
      toast("🚫 Blocked. He texts from his butler's phone now.");
      return true;
    },
  };

  // console: make him walk over now
  (window.casino ??= {}).rival = () => (him ? 'He is already here, old sport.' : (come(true), '🎩 Preston is on his way.'));

  return { app };
}
