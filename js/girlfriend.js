// 💋 Your date: win a couple of spins and someone walks over from the lounge, wherever you're playing.
// Pick a line (it's in their speech bubble: 1–4, or click it). If it lands, you're together: they
// stay by your side cheering (or facepalming), follow you from room to room, text you, and a ❤️ meter
// goes up and down with how you treat them. Take them on dates, buy them gifts they actually wear,
// propose once the meter's full (Dave will be at the wedding, uninvited). Let it hit zero: dumped. By text.
//
// Who you date (girlfriend / boyfriend / partner) is a setting; it swaps names, looks and words.

import { buildAvatar, DEFAULT_LOOK } from './avatar.js';
import { on, emit } from './events.js';
import * as powerups from './powerups.js';
import { acted } from './cardfx3d.js';
import { BY_HIGHTOP, SLOTS_SIDE } from './floorplan.js';
import { often } from './worldcards.js';

const pick = (a) => a[(Math.random() * a.length) | 0];
const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v) => Math.max(0, Math.min(100, v));
const money = (n) => '$' + Math.round(n).toLocaleString('en-US');

const LOUNGE = BY_HIGHTOP; // where they hang about: the high-top by the bar (someone else: over from the slot banks)
const GAMES = new Set(['roulette', 'blackjack', 'slots', 'rodeo', 'pong']); // the games they watch you win
const RETRY_MS = 5 * 60_000; // turned down: another shot in a few minutes
const BREAKUP_MS = 2 * 60_000; // you ended it: back on the market soon
const DUMPED_MS = 10 * 60_000;
const DATE_EVERY_MS = 3 * 60_000;
export const RING = 500; // wallet dollars
export const PROPOSE_AT = 90;

// who you date: the setting
export const WHO = [
  ['her', 'Girlfriend'],
  ['him', 'Boyfriend'],
  ['them', 'Partner'],
];
const WORDS = {
  her: { title: 'girlfriend', spouse: 'wife', their: 'her', they: 'she' },
  him: { title: 'boyfriend', spouse: 'husband', their: 'his', they: 'he' },
  them: { title: 'partner', spouse: 'spouse', their: 'their', they: 'they' },
};

// three people you might meet. taste: winner (loves a big win), sweet (lives for sweet texts),
// rich (only a high roller will do: gifts and fancy dates count extra, cheap ones count against you)
const PARTNERS = [
  {
    id: 'scarlett',
    emoji: '💋',
    taste: 'winner',
    names: { her: 'Scarlett', him: 'Sebastian', them: 'Sasha' },
    hi: '"Hey, lucky. Is this seat taken?"',
    looks: {
      her: { skin: '#e0ac69', hair: 'long', hairColor: '#c0182a', face: 'smirk', top: 'sequin', glasses: 'hearts', build: 'slim' },
      him: { skin: '#e0ac69', hair: 'short', hairColor: '#c0182a', face: 'smirk', top: 'leather', glasses: 'aviators', facial: 'stubble' },
      them: { skin: '#e0ac69', hair: 'spiky', hairColor: '#c0182a', face: 'smirk', top: 'hoodie', glasses: 'hearts', build: 'slim' },
    },
  },
  {
    id: 'mia',
    emoji: '🍸',
    taste: 'sweet',
    names: { her: 'Mia', him: 'Milo', them: 'Morgan' },
    hi: '"You look like you need a drink. And maybe some company."',
    looks: {
      her: { skin: '#c68642', hair: 'ponytail', hairColor: '#1c120c', face: 'grin', top: 'tank', shirt: '#2de0ff', neck: 'bowtie', build: 'slim' },
      him: { skin: '#c68642', hair: 'buzz', hairColor: '#1c120c', face: 'grin', top: 'tank', shirt: '#2de0ff', neck: 'bowtie' },
      them: { skin: '#c68642', hair: 'bun', hairColor: '#2de0ff', face: 'grin', top: 'tank', shirt: '#1f1f24', neck: 'bowtie' },
    },
  },
  {
    id: 'victoria',
    emoji: '💎',
    taste: 'rich',
    minLevel: 10,
    names: { her: 'Victoria', him: 'Victor', them: 'Vesper' },
    hi: '"Darling. I only date high rollers. Impress me."',
    looks: {
      her: { skin: '#f1c27d', hair: 'bun', hairColor: '#e8c46a', face: 'cool', top: 'goldsuit', neck: 'chain', glasses: 'monocle', build: 'slim' },
      him: { skin: '#f1c27d', hair: 'short', hairColor: '#e8c46a', face: 'cool', top: 'tux', neck: 'chain', glasses: 'monocle' },
      them: { skin: '#f1c27d', hair: 'long', hairColor: '#d9d9d9', face: 'cool', top: 'goldsuit', neck: 'chain', glasses: 'shutters' },
    },
  },
];

// what you can say when they walk over: [line, kind]
const LINES = [
  ['Only if you stay for the next spin. 😏', 'smooth'],
  ['Are you a roulette wheel? Because you make my heart spin.', 'cheesy'],
  ["My friend Dave says I'm a catch. He also owes me money.", 'dave'],
];
const REPLIES = {
  sweet: ['miss u ❤️', 'ur my lucky charm', 'come watch me win 🥰', 'thinking about u'],
  flirty: ['u up? 😏', 'nice outfit today', 'wanna split a bottle? 🍾', 'bet ur cuter than my odds'],
  cold: ['busy.', 'k', "can't talk, gambling", 'who is this'],
};
const LOVE = { sweet: 12, flirty: 8, cold: -18, ignored: -6, bigWin: 3, broke: -8, counted: -12 };
const ANSWERS = {
  sweet: ['awww 🥹', 'stoppp ❤️', "you're sweet. keep winning though", 'ok that was cute'],
  flirty: ['😏😏', 'maybe 👀', "behave. (don't)", 'buy me a drink first 🍸'],
  cold: ['wow ok', 'rude 🙄', 'noted.', "i'll remember that"],
};
// what they say when you go up and say hi
const HELLO = {
  happy: ['Hey you 😘', "You're my lucky charm 🍀", 'Win me something shiny 💎', 'Again! Again!'],
  meh: ['Oh. Hi.', 'You remembered I exist!', 'Mm-hm. Still here.'],
  sad: ['Don\'t "hi" me.', 'Oh, NOW you want to talk?', '🙄'],
};
// stood beside you while you play
const CHEER = ['WOOO! 🎉', "That's my lucky charm! 🍀", 'Again! Again!', 'Buy me something shiny 💎'];
const AWW = ['Aww. Next one. 🤞', "It's fine. It's FINE.", 'Ouch. 😬'];
// you said nothing at all
const SILENT = ['Not much of a talker, huh? 🙄', 'Okaaay. Bye then.', "I'll take that as a no."];
const TEXTS = {
  happy: ['hey lucky 😘', 'win me something shiny 💎', 'the waiter asked about u. i said ur taken 😌', 'dinner after ur big win? 🍝'],
  meh: ['where are u?', 'u said u were coming to the table', 'are we doing this or not', 'hellooo?'],
  sad: ['are you even listening to me', 'dave texts me more than u do', "i'm starting to think u love roulette more than me", 'last chance.'],
};

// dates: paid from your chips, a little 3D scene, and love (rich tastes judge the cheap ones)
export const DATES = [
  { id: 'slots', emoji: '🐉', name: 'A spin on Dragon Rush', cost: 0, love: 5, prop: 'slots' },
  { id: 'kebab', emoji: '🥙', name: 'GrubGrab kebab', cost: 30, love: 8, prop: 'kebab' },
  { id: 'dinner', emoji: '🍝', name: 'Dinner at the hotel', cost: 250, love: 18, prop: 'pasta' },
  { id: 'vip', emoji: '🍾', name: 'VIP bottle service', cost: 2500, love: 35, prop: 'bottle' },
];
// gifts: store items they'll wear, paid from your wallet
export const GIFTS = [
  { id: 'rose', slot: 'held', emoji: '🌹', name: 'A rose', price: 60 },
  { id: 'party', slot: 'hat', emoji: '🎉', name: 'Party hat', price: 50 },
  { id: 'lei', slot: 'neck', emoji: '🌺', name: 'Flower lei', price: 60 },
  { id: 'stars', slot: 'glasses', emoji: '🤩', name: 'Star glasses', price: 350 },
  { id: 'chain', slot: 'neck', emoji: '⛓️', name: 'Gold chain', price: 1000 },
  { id: 'crown', slot: 'hat', emoji: '👑', name: 'High Roller Crown', price: 5000 },
];
const giftLove = (price) => Math.round(4 + 4 * Math.log10(Math.max(1, price))); // rose 11, chain 16, crown 19

/**
 * @param people    the people on the floor (people3d.js): your date walks up to you there
 * @param isIdle()  nothing's got you right now: somebody may come over
 * @param look()    your character
 * @param level()   your level (the heiress has standards)
 * @param spend(v)  dates come out of your chips; false if you can't afford it
 * @param wallet    gifts and the ring come out of your wallet
 * @param flair     the 3D overlay: date(...) and wedding(...)
 */
export function createGirlfriend({ people, isIdle = () => true, store, sound, toast, booze, look, level, getBalance, spend, wallet, flair }) {
  const state = store.get('fr.gf', { met: false, dating: false, love: 50, thread: [], lastRead: 0, nextTry: 0 });
  state.partner ??= 'scarlett';
  state.gifts ??= {};
  state.lastDate ??= 0;
  // older saves: a "no" used to count as meeting them, and left an empty thread in Messages
  if (state.met && !state.dating && !state.thread?.length) state.met = false;
  const save = () => store.set('fr.gf', state);
  const hooks = {};
  const listeners = [];
  const tell = (type, data) => listeners.forEach((fn) => fn(type, data));

  const who = () => store.get('fr.gf.who', 'her');
  const words = () => WORDS[who()] || WORDS.her;
  const partner = (id = state.partner) => PARTNERS.find((p) => p.id === id) || PARTNERS[0];
  const name = (id) => partner(id).names[who()];
  const title = () => (state.married ? words().spouse : words().title);
  const theirLook = (id = state.partner) => ({ ...DEFAULT_LOOK, ...partner(id).looks[who()], ...(id === state.partner ? state.gifts : {}) });
  const rich = () => partner().taste === 'rich';

  let wins = 0;
  let spins = 0;
  let talking = null; // someone's chatting you up and wants an answer: 'date' (someone new) | 'flirt' (while you're taken)
  let readTimer = 0;
  let textTimer = 0;
  let engaged = false; // proposed, the ceremony's playing
  let showing = JSON.stringify(theirLook()); // the look the date's model is wearing right now

  // ---------- in 3D: they come and find you, wherever you are ----------
  // your date (or whoever walks over to chat you up) comes from the lounge by the bar
  const her = people.add({
    id: 'date',
    name: name(),
    emoji: partner().emoji,
    color: '#ff4fa8',
    model: () => buildAvatar(theirLook()),
    from: () => LOUNGE,
    speed: 15,
    follow: () => state.dating || talking === 'date',
    tip: () => (state.dating ? `your ${title()} · ❤️ ${Math.round(state.love)} · click to say hi` : ''),
    onClick() {
      if (!state.dating || !her.arrived() || her.asking()) return;
      her.emote(pick(['wave', 'peace']));
      her.say(pick(state.love >= 55 ? HELLO.happy : state.love >= 25 ? HELLO.meh : HELLO.sad), 2.6);
    },
    onHit(kind) {
      if (talking === 'date') {
        talking = null;
        state.nextTry = Date.now() + DUMPED_MS;
        save();
        her.say(kind === 'shot' ? '…WHAT?! 😱' : 'WHAT IS WRONG WITH YOU?! 😡', 2.5);
        return void setTimeout(leave, 1200);
      }
      if (!state.dating) return;
      her.say(kind === 'shot' ? "You SHOT me?! We're done. 💔" : 'Did you just… HIT me?! 😡', 3);
      setLove(state.love - (kind === 'shot' ? 100 : 40));
    },
    onGone: () => talking === 'date' && (talking = null),
  });
  // someone else, trying their luck while you're taken: over from the slot banks, a little too close
  const other = people.add({
    id: 'flirt',
    name: name(eligible(state.partner)[0]?.id),
    emoji: '😏',
    color: '#b04dff',
    model: () => buildAvatar(theirLook(eligible(state.partner)[0]?.id)),
    from: () => SLOTS_SIDE,
    speed: 16,
    follow: () => talking === 'flirt',
    onHit(kind) {
      if (talking === 'flirt') talking = null;
      other.say(kind === 'shot' ? '…I was just being friendly! 😵' : 'Wow. OK. Your loss. 😤', 2.5);
      setTimeout(() => other.leave(), 900);
    },
    onGone: () => talking === 'flirt' && (talking = null),
  });

  /** Dress the date as whoever's walking over (with the gifts on, if they're yours). */
  function wearing(id = state.partner) {
    const lk = theirLook(id);
    const key = JSON.stringify(lk);
    her.rename(name(id), partner(id).emoji);
    if (key === showing) return;
    showing = key;
    her.redress(() => buildAvatar(lk));
  }
  const leave = () => her.leave();
  /** New clothes (a gift, or the setting): on them where they stand. */
  const redress = () => state.dating && wearing();
  function react(emote) {
    if (state.dating && her.arrived()) her.emote(emote);
  }

  // ---------- meeting ----------
  function eligible(not) {
    return PARTNERS.filter((p) => p.id !== not && (!p.minLevel || level() >= p.minLevel));
  }

  /** They want a word: the opener in their bubble, your lines to pick from (1–4, or click one). */
  function card(p, taken) {
    sound.blip(660, 0.1, 'sine', 0.06);
    sound.blip(990, 0.14, 'sine', 0.06, 0.1);
    const lines = taken ? [...LINES, ["Sorry, I'm taken. ❤️", 'loyal']] : LINES;
    const them = taken ? other : her;
    const opener = taken ? `Your ${title()} won't mind if we chat, right? 😏` : p.hi.replace(/^"|"$/g, '');
    them.ask(opener, lines.map(([l, k]) => ({ label: l, act: () => (taken ? tempted : answer)(k, p) })), {
      secs: 30,
      onTimeout: () => {
        talking = null;
        if (!taken) {
          state.nextTry = Date.now() + RETRY_MS;
          save();
        }
        them.say(pick(SILENT), 2.6);
        setTimeout(() => them.leave(), 1400);
      },
    });
  }

  function approach() {
    if (state.dating || talking || her.present() || Date.now() < state.nextTry || people.asking() || !isIdle()) return;
    // the one who slipped you their number goes first
    const pool = eligible();
    if (!pool.length) return;
    const p = pool.find((x) => x.id === state.backup) || pick(pool);
    state.backup = null;
    save();
    talking = 'date';
    wearing(p.id);
    her.come(() => (talking === 'date' ? card(p, false) : leave()));
  }

  /** Someone new tries their luck while you're taken (and your date is right there watching). */
  function tempt() {
    if (!state.dating || talking || other.present() || !her.arrived() || people.asking() || !isIdle()) return;
    const p = pick(eligible(state.partner));
    if (!p) return;
    talking = 'flirt';
    other.rename(p.names[who()], p.emoji);
    other.redress(() => buildAvatar(theirLook(p.id)));
    other.come(() => (talking === 'flirt' ? card(p, true) : other.leave()));
  }

  const lands = (kind, p) => {
    const drunk = booze.level();
    const me = look();
    let chance = 0.5;
    if (kind === 'smooth') chance += 0.15;
    if (kind === 'cheesy') chance += wins >= 3 ? 0.25 : -0.1; // cheesy works when you're winning
    if (kind === 'dave') chance += drunk >= 2 ? 0.2 : -0.25; // only funny if you're both a bit tipsy
    if (drunk >= 3) chance -= 0.2; // slurring
    if (me.top !== 'tshirt' || me.hat) chance += 0.1; // made an effort
    if (p.taste === 'rich' && getBalance() < 5000) chance -= 0.2; // "that's all you've got?"
    // 💋 Smooth Talker: the same line, said better
    const luck = powerups.fx('smooth')?.luck ?? 0;
    const roll = Math.random();
    if (luck && roll >= chance && roll < chance + luck) acted('smooth', { line: 'That should not have worked' });
    return roll < chance + luck;
  };

  /** Flirting while taken: loyal, caught (SLAP), or a number for later. */
  function tempted(kind, p) {
    talking = null;
    const them = p.names[who()];
    if (kind === 'loyal') {
      other.say('Lucky them. 😏', 2.6);
      if (setLove(state.love + 8)) setTimeout(() => fromHer('saw that. good answer ❤️'), 1500);
      react('wave');
    } else if (!lands(kind, p)) {
      other.say(`In front of your ${title()}? Wow.`, 2.8);
      if (setLove(state.love - 10)) setTimeout(() => fromHer('i saw you try. 🙄'), 1500);
      react('facepalm');
    } else if (Math.random() < 0.7) {
      // caught.
      const stage = document.querySelector('.stage');
      stage?.classList.remove('shake-0');
      void stage?.offsetWidth;
      stage?.classList.add('shake-0');
      sound.blip(120, 0.12, 'square', 0.14);
      sound.blip(900, 0.05, 'square', 0.1, 0.02);
      toast(`💥 *SLAP* ${name()} saw everything.`);
      react('facepalm');
      her.say('Excuse me?! 😡', 2.4);
      emit('girlfriend', { type: 'slapped', name: name() });
      if (setLove(state.love - 35)) setTimeout(() => fromHer('WHO WAS THAT?? 😡'), 1200);
    } else {
      state.backup = p.id;
      save();
      other.say("Call me when you're single. 😉", 3);
      toast(`${p.emoji} ${them} slipped you their number. (It's in your pocket.)`);
    }
    setTimeout(() => other.leave(), 900);
  }

  /** Does the line land? Your outfit, your streak and your blood alcohol all get a vote. */
  function answer(kind, p) {
    talking = null;
    if (lands(kind, p)) {
      // a new number, a new thread (and only now is there anybody in your phone: a "no" isn't a number)
      state.met = true;
      if (state.partner !== p.id) state.thread = [];
      Object.assign(state, { dating: true, partner: p.id, love: 60, married: false, gifts: {}, lastRead: Date.now() });
      save();
      wearing();
      her.say(pick(['Call me, lucky. 😘', "Here's my number. Don't make it weird.", 'Fine. You can buy me a drink. 🍸']), 3);
      toast(`${p.emoji} ${name()} put ${words().their} number in your phone. You have a ${words().title}!`);
      react('wave');
      emit('girlfriend', { type: 'yes', name: name() });
      setTimeout(() => fromHer(pick(TEXTS.happy)), 4000);
      scheduleTexts();
    } else {
      state.nextTry = Date.now() + RETRY_MS;
      save();
      her.say(pick(['Nice try. 🙄', 'Wow. No.', 'Maybe when you win something big.', "I'm seeing someone. Their name is Not You."]), 3);
      setTimeout(leave, 1600);
    }
  }

  // ---------- texting ----------
  function fromHer(msg) {
    state.thread = [...state.thread, { from: 'her', m: msg, t: Date.now() }].slice(-60);
    save();
    hooks.tone?.();
    hooks.onText?.();
    tell('message');
    if (!hooks.isReading?.()) toast(`${partner().emoji} ${name()}: ${msg}`);
  }

  function scheduleTexts() {
    clearTimeout(textTimer);
    if (!state.dating) return;
    textTimer = setTimeout(() => {
      if (!document.hidden && state.dating) {
        // texts you leave unanswered count against you
        if (unread() >= 2) setLove(state.love + LOVE.ignored);
        if (state.dating) fromHer(pick(state.love >= 55 ? TEXTS.happy : state.love >= 25 ? TEXTS.meh : TEXTS.sad));
      }
      scheduleTexts();
    }, rand(120_000, 240_000) / often());
  }

  function reply(kind, msg) {
    state.thread = [...state.thread, { from: 'me', m: msg, t: Date.now() }].slice(-60);
    state.lastRead = Date.now();
    clearTimeout(readTimer);
    save();
    tell('message');
    setTimeout(() => {
      tell('typing', true);
      setTimeout(() => {
        tell('typing', false);
        let delta = kind === 'flirty' ? (Math.random() < 0.7 ? 15 : -5) : LOVE[kind];
        if (partner().taste === 'sweet') delta += kind === 'sweet' ? 4 : kind === 'cold' ? -7 : 0; // words matter more
        if (setLove(state.love + delta)) fromHer(pick(ANSWERS[delta < 0 ? 'cold' : kind]));
      }, rand(1200, 2600));
    }, 600);
  }

  function markRead() {
    const had = unread();
    state.lastRead = Date.now();
    save();
    tell('read');
    clearTimeout(readTimer);
    if (!had || !state.dating) return;
    // read and didn't answer? noted
    readTimer = setTimeout(() => {
      if (setLove(state.love + LOVE.ignored)) fromHer(pick(['left on read. cute.', '👀', 'ok then']));
    }, 45_000);
  }
  const unread = () => state.thread.filter((x) => x.from === 'her' && x.t > state.lastRead).length;

  /** Move the ❤️ meter; returns false if that was the end of it. */
  function setLove(v) {
    state.love = clamp(v);
    save();
    tell('love');
    if (state.dating && state.love <= 0) {
      dumped();
      return false;
    }
    return true;
  }

  function dumped() {
    const wasMarried = state.married;
    Object.assign(state, { dating: false, married: false, love: 0, gifts: {}, nextTry: Date.now() + DUMPED_MS, ended: 'dumped' });
    save();
    clearTimeout(textTimer);
    if (wasMarried) {
      fromHer("i've sent the divorce papers to the hotel. 💔");
      setTimeout(() => fromHer('i get the cone.'), 1500);
    } else {
      fromHer("it's not me. it's you. 💔");
      setTimeout(() => fromHer('dave can have ur number instead'), 1500);
    }
    sound.blip(330, 0.4, 'triangle', 0.08);
    sound.blip(262, 0.6, 'triangle', 0.08, 0.35);
    leave();
    emit('girlfriend', { type: 'dumped', name: name() });
  }

  /** You end it. (Over text, like a coward. It's the only way the phone allows.) */
  function breakUp() {
    if (!state.dating) return;
    const n = name();
    const wasMarried = state.married;
    state.thread = [...state.thread, { from: 'me', m: wasMarried ? 'i want a divorce.' : 'we need to talk. 💔', t: Date.now() }].slice(-60);
    Object.assign(state, { dating: false, married: false, love: 0, gifts: {}, nextTry: Date.now() + BREAKUP_MS, lastRead: Date.now(), ended: 'breakup' });
    save();
    clearTimeout(textTimer);
    tell('message');
    setTimeout(() => fromHer(wasMarried ? "fine. i'm keeping the hotel room." : pick(['wow. ok. 💔', 'over TEXT?', 'i hope the wheel was worth it', 'enjoy dave.'])), 1500);
    sound.blip(330, 0.4, 'triangle', 0.08);
    leave();
    emit('girlfriend', { type: 'breakup', name: n });
  }

  // ---------- dates, gifts, the ring ----------
  function date(id) {
    const d = DATES.find((x) => x.id === id);
    if (!d || !state.dating) return;
    const wait = state.lastDate + DATE_EVERY_MS - Date.now();
    if (wait > 0) return toast(`${partner().emoji} "We literally just went out. Give it ${Math.ceil(wait / 60000)} min."`);
    if (d.cost && !spend(d.cost)) return toast(`💳 ${d.name} is ${money(d.cost)}. You have ${money(getBalance())} in chips.`);
    state.lastDate = Date.now();
    save();
    // the rich one isn't impressed by kebabs
    let delta = d.love;
    if (rich()) delta = d.cost >= 250 ? Math.round(d.love * 1.5) : -6;
    flair.date({ me: look(), them: theirLook(), prop: d.prop }, () => {
      if (!setLove(state.love + delta)) return;
      fromHer(delta < 0 ? pick(['a kebab. really.', "i've had better dates with my accountant", 'next time: champagne.']) : pick([`${d.emoji} best date ever`, 'ok that was really fun 🥰', 'again tomorrow?', "you're full of surprises"]));
      emit('girlfriend', { type: 'date', name: name() });
      react('wave');
    });
  }

  function gift(id) {
    const g = GIFTS.find((x) => x.id === id);
    if (!g || !state.dating) return;
    if (wallet.cash() < g.price) return toast(`👛 ${g.name} is ${money(g.price)} from your wallet. You have ${money(wallet.cash())}.`);
    wallet.spend(g.price);
    state.gifts = { ...state.gifts, [g.slot]: g.id };
    save();
    sound.cash?.();
    redress();
    react('peace');
    const delta = Math.round(giftLove(g.price) * (rich() ? 1.5 : 1));
    if (setLove(state.love + delta)) setTimeout(() => fromHer(pick([`${g.emoji} omg i love it`, `wearing it right now ${g.emoji}`, 'you shouldnt have. (you should have)'])), 1200);
  }

  function propose() {
    if (!state.dating || state.married || engaged || state.love < PROPOSE_AT) return;
    if (wallet.cash() < RING) return toast(`💍 A ring is ${money(RING)} from your wallet. You have ${money(wallet.cash())}.`);
    wallet.spend(RING);
    engaged = true;
    flair.wedding({ me: look(), them: theirLook() }, () => {
      engaged = false;
      state.married = true;
      state.love = 100;
      save();
      tell('love');
      toast(`💍 You married ${name()}! Dave was the best man. Nobody invited him.`);
      emit('girlfriend', { type: 'married', name: name() });
      setTimeout(() => fromHer('hi, spouse 🥹💍'), 2500);
    });
  }

  // ---------- they follow your luck ----------
  on('spin', (e) => {
    if (!GAMES.has(e.game)) return;
    spins++;
    wins = e.net > 0 ? wins + 1 : e.net < 0 ? 0 : wins;
    if (state.dating) {
      react(e.multiple >= 5 ? 'dab' : e.net > 0 ? 'wave' : e.net < 0 ? 'facepalm' : null);
      if (her.arrived() && !people.asking() && e.net && Math.random() < 0.45) her.say(pick(e.net > 0 ? CHEER : AWW), 2.2);
      if (e.multiple >= 5) setLove(state.love + LOVE.bigWin * (partner().taste === 'winner' ? 2 : 1));
      if (e.net < 0 && getBalance() < 1) {
        if (setLove(state.love + LOVE.broke)) setTimeout(() => fromHer('babe. are you ok? 😬'), 2500);
      }
      if (spins >= 3 && wins >= 2 && Math.random() < 0.25) setTimeout(tempt, 2200);
    } else if (spins >= 3 && wins >= 2 && Math.random() < 0.5) setTimeout(approach, 1800);
  });
  on('blackjack', (e) => {
    if (e.type === 'counted' && state.dating && setLove(state.love + LOVE.counted)) setTimeout(() => fromHer('you got thrown out of BLACKJACK?? 🙄'), 3000);
  });

  // together? they come and find you (once you're free), and again after anything that took you off
  if (state.dating) scheduleTexts();
  setInterval(() => {
    if (!state.dating || engaged || talking || her.present() || document.hidden || !isIdle()) return;
    wearing();
    her.come(() => react('wave'));
  }, 6000);

  // console: someone walks over to chat you up now (or, taken, someone tries their luck anyway)
  (window.casino ??= {}).date = () => {
    if (state.dating) return tempt(), other.present() ? '😏 Somebody is walking over. Your date is watching.' : '😏 Not now (your date has to be with you, and nobody else talking).';
    state.nextTry = 0;
    approach();
    return her.present() ? `${partner().emoji} Somebody is walking over.` : '💋 Not now: something else has you.';
  };

  return {
    name: () => name(),
    emoji: () => partner().emoji,
    title,
    look: () => theirLook(),
    met: () => state.met,
    dating: () => state.dating,
    married: () => !!state.married,
    /** how it ended: 'dumped' (they did) or 'breakup' (you did) */
    ended: () => state.ended || 'dumped',
    engaged: () => engaged,
    love: () => state.love,
    /** someone else moves the ❤️ (a rival's joke lands) */
    nudge: (d) => setLove(state.love + d),
    thread: () => state.thread,
    gifts: () => state.gifts,
    replies: REPLIES,
    reply,
    markRead,
    unread,
    date,
    gift,
    propose,
    breakUp,
    /** married? then they've moved in: { look, name, title } for the hotel room */
    atHome: () => (state.dating && state.married ? { look: theirLook(), name: name(), title: title() } : null),
    /** the "who you date" setting changed: new clothes, same person */
    restyle: () => redress(),
    /** stood by your side right now */
    beside: () => state.dating && her.arrived(),
    /** 'message' | 'typing' | 'read' | 'love' */
    on: (fn) => listeners.push(fn),
    /** the phone plugs in: tone(), onText(), isReading() */
    setHooks: (h) => Object.assign(hooks, h),
  };
}
