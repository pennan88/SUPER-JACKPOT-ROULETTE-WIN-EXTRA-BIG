// 🎩 PRESTON GOLDWORTH III, your rival. Old money, new hair. Bets against you on purpose.
// About ten spins into a session he strolls over from the cashier's cage to wherever you're playing
// (people3d.js) and offers side bets to your face ("My black against your red, old sport"): at the
// roulette table your next spin settles it (0 is his, obviously); anywhere else he tosses his lucky
// coin for it (lands on its edge: his). Decline and he texts you about it. Send Dave over (if
// he's stood with you) and Dave "borrows" from him (you get a cut).
// Over a few sessions it turns into a feud: he flirts with your date, then challenges you to THE DUEL
// for his signet ring. Win it and he's clearing your glasses. Lose it and he's wearing your hat.
// The maths and the feud's state machine live in rival-feud.js (so node can check them).

import * as THREE from 'three';
import { buildAvatar } from './avatar.js';
import { colorOf } from './wheel.js';
import { here } from './world.js';
import { often } from './worldcards.js';
import { CAGE_SPOT } from './floorplan.js';
import { on, emit } from './events.js';
import { HUMBLED, fresh, stake, duelStake, hisColour, outcome, feud } from './rival-feud.js';

const pick = (a) => a[(Math.random() * a.length) | 0];
const rand = (a, b) => a + Math.random() * (b - a);
const money = (n) => '$' + Math.round(n).toLocaleString('en-US');
const today = () => new Date().toDateString();

const GAMES = new Set(['roulette', 'blackjack', 'slots', 'rodeo', 'pong']); // the spins he counts
const SPINS_BEFORE = 10; // spins into a session before he notices you
const OFFERS_PER_VISIT = 3;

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

const LAPSE = ['Silence. How very… middle class.', "I'll take that as a no. Most people do.", 'Too slow, old sport. The offer has expired. Like your credit.'];
const POKES = ['Hands off the tux, old sport. It costs more than you.', 'Do I know you? …Ah. The red/black person.', 'Careful. The monocle is an heirloom.'];

/**
 * @param people     the people on the floor (people3d.js): he strolls over to wherever you are
 * @param gf         your date (he flirts with them in act 2): dating(), name(), emoji(), love(), nudge(d)
 * @param dave       beside() → Dave's stood next to you, and may be sent over
 * @param look()     your character (he fancies your hat)
 * @param myBets()   the bets on the felt (or the last spin's), a Map of bet key → amount
 * @param take(amount, point) / give(amount, point)  chips to him and back, flying through the air
 * @param isIdle()   nothing's got you right now
 * @param phone()    the phone, once there is one (for the badge)
 * @param banned()   🏛️ you own the casino and threw him off the premises
 */
export function createRival({ people, store, sound, toast, gf, dave, look, getBalance, myBets, take, give, isIdle, phone, banned = () => false }) {
  let state = { ...fresh(), ...store.get('fr.rival', {}) };
  const save = () => store.set('fr.rival', state);

  let visiting = false; // he's out on the floor: on his way, with you, or on his way out
  let spins = 0; // this session
  let visited = false; // once a session is plenty
  let offers = 0; // this visit
  let idleT = 0;
  let nextOffer = 0; // the timer for his next offer
  let flip = null; // { b, t, said } the coin's in the air
  let coin = null;
  let dressedAs = '';

  const currentLook = () => (state.act === HUMBLED ? BUSBOY : { ...LOOK, hat: state.hat?.date === today() ? state.hat.id : LOOK.hat });
  const me = people.add({
    id: 'preston',
    name: 'Preston Goldworth III',
    emoji: '🎩',
    color: '#c9a227',
    model: () => {
      const lk = currentLook();
      dressedAs = JSON.stringify(lk);
      return buildAvatar(lk);
    },
    from: () => CAGE_SPOT, // (the cashier's cage: counting his money, presumably)
    speed: 10, // he has never had to hurry
    top: 2.75, // (just over the top hat)
    follow: () => visiting && !me.leaving(),
    built(a) {
      // his lucky coin, for when you're not at the wheel: palmed in his right hand till it's tossed
      coin = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.025, 20), new THREE.MeshStandardMaterial({ color: 0xe8c46a, metalness: 1, roughness: 0.25 }));
      coin.visible = false;
      a.root.add(coin);
    },
    tick: everyFrame,
    tip: () => {
      const { w, l } = state.record;
      return state.act === HUMBLED ? 'busboy now · click him' : `${w}–${l} you vs. him · click him`;
    },
    onClick() {
      if (!me.arrived() || me.asking()) return;
      me.emote('peace');
      me.say(state.act === HUMBLED ? pick(GLASSES) : pick(POKES), 3);
    },
    onHit(kind) {
      me.say(kind === 'shot' ? 'My TUX! Father will hear of this! 😱' : 'Do you know who my FATHER is?! 😤', 3);
      if (!state.pending && !flip) setTimeout(leave, kind === 'shot' ? 3600 : 1200);
    },
    onGone() {
      // something took you off (the show, the heist…): he strolls off, and a coin in the air lands anyway
      visiting = false;
      clearTimeout(nextOffer);
      if (flip && !flip.b.result) land();
    },
  });
  const at = () => (me.present() ? me.world(1.0) : { x: innerWidth - 80, y: 90 }); // where his chips go and come from
  const say = (text, secs = 3.2) => me.say(text, secs);
  /** At the roulette table (out in the hall): a side bet the wheel settles. Anywhere else: his coin. */
  const atWheel = () => !here();
  // after the ball, the chips and the fanfare
  const later = (fn, ms = 0) => setTimeout(() => (isIdle() ? fn() : later(fn, 1500)), ms);
  function schedule(ms) {
    clearTimeout(nextOffer);
    nextOffer = setTimeout(function go() {
      if (!visiting) return;
      // (he waits till he's stood with you, you're free, and nobody else is talking to you)
      if (!me.arrived() || !isIdle() || people.asking()) return (nextOffer = setTimeout(go, 2000));
      offer();
    }, ms);
  }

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

  // ---------- 🚶 the visit ----------
  function come(force = false) {
    if (visiting || banned() || (visited && !force)) return false;
    visited = true;
    visiting = true;
    offers = 0;
    idleT = 0;
    if (JSON.stringify(currentLook()) !== dressedAs) me.redress();
    me.come(arrived);
    sound.blip(523, 0.12, 'triangle', 0.05);
    sound.blip(784, 0.2, 'triangle', 0.05, 0.12); // a little fanfare. For himself.
    return true;
  }

  function arrived() {
    if (state.act === HUMBLED) {
      say(pick(GLASSES), 4);
      toast("🎩 Preston Goldworth III, busboy, clears your empty glasses. He doesn't make eye contact.");
      emit('rival', { type: 'busboy' });
      return setTimeout(leave, 4500);
    }
    say(pick(HI));
    me.emote('wave');
    if (state.act >= 2 && gf.dating()) {
      later(flirt, 3000);
      schedule(8000);
    } else schedule(3000);
  }

  function leave() {
    if (!visiting || me.leaving() || state.pending || flip) return;
    clearTimeout(nextOffer);
    if (state.act !== HUMBLED) say(pick(BYE));
    me.leave(() => (visiting = false));
  }

  // ---------- 💋 act 2: your date ----------
  function flirt() {
    if (!me.arrived() || !gf.dating() || me.asking()) return;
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

  // ---------- 🎲 the side bet (and THE DUEL), asked to your face ----------
  function offer() {
    if (!visiting || !me.arrived() || me.asking() || state.pending || flip) return;
    if (offers >= OFFERS_PER_VISIT) return leave();
    const bal = getBalance();
    const duel = state.act === 3;
    const amount = duel ? duelStake(bal) : stake(bal);
    if (amount < (duel ? 100 : 10) || bal < amount) {
      say("Broke? How quaint. I'll come back when you're interesting.", 4);
      offers = OFFERS_PER_VISIT;
      return setTimeout(leave, 4000);
    }
    const wheel = atWheel();
    const bets = myBets();
    // at the wheel he takes the colour you're NOT on; away from it, whichever he fancies
    const his = wheel ? hisColour(bets.get('red'), bets.get('black')) : Math.random() < 0.5 ? 'black' : 'red';
    const yours = his === 'black' ? 'red' : 'black';
    const b = { his, amount, duel, flip: !wheel };
    const pitch = duel
      ? `A duel, old sport. My signet ring against ${money(amount)} of yours. ${his === 'black' ? 'Black' : 'Red'} is mine.`
      : `My ${his} against your ${yours}, old sport. ${money(amount)}?`;
    const how = wheel ? 'Your next spin settles it. 0 is mine.' : 'I toss my coin. If it lands on its edge, I win.';
    me.ask(`${pitch} ${how}`, [
      { label: duel ? '⚔️ Accept the duel' : `🤝 Accept: ${money(amount)} on ${yours}`, act: () => answer('yes', b) },
      { label: '🙅 Decline', act: () => answer('no', b) },
      ...(!duel && dave.beside?.() ? [{ label: '🍺 Send Dave over', act: () => answer('dave', b) }] : []),
    ], { secs: 30, onTimeout: () => lapse(true) });
    sound.blip(392, 0.1, 'triangle', 0.06);
    sound.blip(587, 0.14, 'triangle', 0.06, 0.1);
  }

  /** The offer ran out (you said nothing, or spun the wheel instead): it still counts towards the feud. */
  function lapse(quip) {
    offers++;
    state = feud(state, 'lapse');
    save();
    refreshPhone();
    if (quip && me.arrived()) say(pick(LAPSE), 3);
    schedule(quip ? 15000 : 2500);
  }

  function answer(kind, b) {
    if (kind === 'yes') {
      if (!take(b.amount, at)) {
        say(getBalance() < b.amount ? `You can't cover ${money(b.amount)}, old sport. Pity.` : 'No more bets, old sport. Wait for the ball.', 3.4);
        return schedule(4000);
      }
      state.pending = { ...b };
      say(b.duel ? 'To the death! (Of your savings.)' : pick(YES));
      if (b.flip) setTimeout(() => toss(state.pending), 1500);
    } else if (kind === 'no') {
      say(pick(NO));
      me.emote('peace');
      setTimeout(() => text(pick(SNUB_TEXTS)), rand(40000, 80000));
      emit('rival', { type: 'decline' });
      schedule(20000);
    } else {
      const cut = Math.max(5, Math.round(b.amount / 5));
      say('Is he… with you?');
      toast(`🍺 Dave staggers over: "Spot me ${money(b.amount)}, bro? For a system." Preston pays him to leave. Your cut: ${money(cut)}.`);
      setTimeout(() => give(cut, at), 1200);
      emit('rival', { type: 'dave' });
      schedule(20000);
    }
    offers++;
    state = feud(state, 'offer');
    save();
    refreshPhone();
  }

  // ---------- 🪙 away from the wheel: he tosses his coin ----------
  function toss(b) {
    if (!b || flip) return;
    flip = { b, t: 0 };
    if (coin) coin.visible = true;
    sound.blip(1568, 0.06, 'triangle', 0.06);
  }
  function land() {
    const b = flip.b;
    // the same odds as the wheel: 18 red, 18 black, and one edge (0: his, house rules)
    const r = Math.random() * 37;
    const colour = r < 1 ? 'green' : r < 19 ? 'red' : 'black';
    b.result = outcome(b.his, colour);
    save();
    if (me.present()) say(colour === 'green' ? 'On its EDGE! House rules, old sport.' : `${colour === 'red' ? 'Red' : 'Black'}!`, 2);
    sound.blip(colour === 'green' ? 196 : 880, 0.08, 'triangle', 0.06);
    setTimeout(() => {
      flip = null;
      if (coin) coin.visible = false;
      settle(b);
    }, 1300);
  }

  function settle(b) {
    if (state.pending !== b) return;
    state.pending = null;
    state = feud(state, { result: b.result, duel: b.duel });
    save();
    if (b.result === 'you') {
      give(b.duel ? b.amount : b.amount * 2, at);
      me.emote('facepalm');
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
      me.emote('flex');
      if (b.duel) {
        const hat = look().hat;
        if (hat) state.hat = { date: today(), id: hat };
        save();
        say(hat ? 'Gloat. Gloat gloat. Your hat, please.' : "I'd take your hat, but you haven't one. I shall take your dignity.", 4);
        toast(`🎩 Preston wins the duel, and your ${money(b.amount)}.${hat ? " He's wearing your hat for the rest of the day." : ''}`);
        if (hat) setTimeout(() => me.redress(), 1200);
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
    if (b.duel) setTimeout(leave, 4500);
    else schedule(4500);
  }

  on('spin', (e) => {
    if (!GAMES.has(e.game)) return;
    spins++;
    idleT = 0;
    // you spun instead of answering: the offer lapses (and he only asks so many times)
    if (me.asking()) {
      me.hush();
      lapse(false);
    }
    const b = state.pending;
    if (b && !b.result && !b.flip && e.game === 'roulette') {
      b.result = outcome(b.his, colorOf(e.n));
      later(() => settle(b), 1200);
    } else if (!b && me.arrived()) schedule(2500);
    if (!visiting && !visited && spins >= SPINS_BEFORE) later(() => come(), 3000);
  });

  // ---------- 🎞️ every frame he's on the floor ----------
  function everyFrame(a, dt) {
    // you walked off from the wheel with his bet on it: "then we toss for it"
    const b = state.pending;
    if (b && !b.result && !b.flip && !flip && me.arrived() && !atWheel()) {
      b.flip = true;
      save();
      say('Walking away from the wheel, old sport? Then we toss for it.', 3);
      setTimeout(() => toss(b), 1600);
    }
    if (flip && coin) {
      // up out of his hand, spinning, and back down into it
      flip.t += dt;
      const k = Math.min(1, flip.t / 1.3);
      coin.position.set(0.62, 1 + 4 * 2.2 * k * (1 - k), 0.85);
      coin.rotation.x += dt * 26;
      if (k >= 1 && !flip.b.result) land();
      a.armR.g.rotation.set(-1.2, 0, 0); // palm up, waiting for it
    }
    // nobody's doing anything: he has polo
    if (me.arrived() && !state.pending && !flip && !me.asking() && (idleT += dt) > 100 && isIdle()) leave();
  }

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
    }, rand(240000, 480000) / often());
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
  (window.casino ??= {}).rival = () => (visiting ? 'He is already here, old sport.' : banned() ? '🏛️ He is banned from the premises.' : (come(true), '🎩 Preston is on his way.'));

  return { app };
}
