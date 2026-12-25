// ⌨️ The controls card: a laminated card at your side with what your keys and mouse do right now, and
// nothing else (paper3d.js keyCard). Walking the floor it's the floor's; sat at a game it's that game's,
// and it changes as the game does (a game hands over its own rows: room.controls(), see below). It's only
// up for your first minutes on the floor, and the first go at each game: then it's yours to call up (?),
// or to look up on your phone (📱 Settings). The phone, a dialog, the loading screen or an event that has
// the screen (the show, the heist…) and it steps aside.
//
// A game gives its rows by setting, on its room (the Stage3D / machine in the wing):
//   room.controls = () => [[key, what], …]   key: 'Space', 'H', 'F / Esc' (' / ' = either one)
// It's asked a few times a second, so it can change by phase. If a game lists its own F or Esc row
// that's its way out; if not, the card adds the casino's one (stand up / F twice mid-round).

import { here, heldBy, gameOn, stuck, allWings, frameHooks } from './world.js';
import { keyCard } from './paper3d.js';

const TITLES = {
  blackjack: '🂡 Blackjack',
  slots: '🐉 Dragon Rush',
  rodeo: "🐂 Ol' Payout",
  pong: '🍺 Beer Pong',
};

const PHONE = ['T', 'your phone, out or away'];
const WATCH = ['Tab', 'hold: your watch (chips, level)'];
// the floor, roulette and all
const HALL = [
  ['WASD', 'walk · Shift runs'],
  ['Mouse', 'look around'],
  ['Click', 'bet · use · or punch (V too)'],
  ['Right-click', 'hold to block · on a bet: take back'],
  ['Space', 'spin · 1–6 picks a chip'],
  WATCH,
  PHONE,
  ['F', 'sit · get up · a chip in the ⛲'],
  ['B', 'see yourself (third person)'],
  ['Esc', 'free the mouse'],
];
// walking round a room
const WALK = [
  ['WASD', 'walk · Shift runs'],
  ['Mouse', 'look around'],
  ['Click', 'use · or punch · right: block'],
  WATCH,
  PHONE,
];
// a game that doesn't say what its controls are: what we know of it
const DEFAULTS = {
  blackjack: { walk: [['Click / F', 'sit on a free stool (V: make one free)']], seat: [['Click', 'chips, then DEAL'], ['H S D', 'hit · stand · double'], ['Space', 'deal / stand']] },
  slots: { walk: [['Click / F', 'sit at Dragon Rush']], seat: [['Space', 'spin'], ['Click', 'the deck and the lever']] },
  rodeo: { walk: [['Booth', 'chips, then CLIMB ON']], seat: [['Mouse ← →', 'lean against the bucks'], ['Space', 'jump off']] },
  pong: { walk: [['Click / F', 'step up to the table']], seat: [['Mouse', 'aim your hand'], ['Hold + flick', 'throw']] },
};

// a game's own rows (or null)
function own(w) {
  const f = w?.room?.controls ?? w?.controls;
  if (typeof f !== 'function') return null;
  try {
    const r = f();
    return Array.isArray(r) ? r.filter((x) => Array.isArray(x) && x.length >= 2) : null;
  } catch (e) {
    console.warn('controls', e);
    return null;
  }
}

// the way out of a game that has you (world.js standUp, main.js getUp)
function wayOut(w) {
  if (!gameOn(w)) return ['F / Esc', w.seatStand ? 'step back' : 'stand up'];
  if (stuck(w)) return ['F', '⏳ stuck? get up'];
  return ['F ×2 / Esc ×2', `leave mid-round${w.quitSay ? ` (${w.quitSay})` : ''}`];
}

/** What the card says right now: { title, rows, out } or null (nothing to show). */
function current(fp) {
  const html = document.documentElement;
  const body = document.body;
  if (html.classList.contains('ld-on') || body.classList.contains('phone-on') || document.querySelector('dialog[open]')) return null;
  // an event that has you (the show, the heist…): only if it says what its controls are
  const ev = allWings().find((w) => w.room && w.seat > 0.5 && w.forceSeat?.());
  if (ev) {
    const rows = own(ev);
    return rows?.length ? { title: ev.title || TITLES[ev.id] || '', rows, out: null, keep: true } : null;
  }
  if (fp.blocked()) return null;
  const held = heldBy();
  const w = held || here();
  if (!w) return { title: '🎡 The casino floor', rows: HALL, out: null };
  const sat = !!held && w.seat > 0.5;
  const mine = own(w);
  const d = DEFAULTS[w.id];
  let rows = mine ?? (sat ? d?.seat : [...WALK, ...(d?.walk || [])]) ?? WALK;
  // (your phone's there at every game, whatever else its keys are)
  if (rows.length && !rows.includes(PHONE)) rows = [...rows, WATCH, PHONE];
  // a game that names its own way out (F or Esc) keeps it; otherwise the casino's
  const says = rows.some(([k]) => /^(F|Esc)\b/.test(String(k)));
  const out = held && !says ? wayOut(held) : null;
  return { title: TITLES[w.id] || w.title || '🚶 Walking about', rows, out };
}

const FIRST = 150; // s the floor's card is up for, all told, before you know it
const EACH = 45; // …and each game's

/** Everything there is to know, for the phone: [{ title, rows }] (settings.js). */
export function allControls() {
  const games = ['blackjack', 'slots', 'rodeo', 'pong'];
  return [
    { title: '🎡 The casino floor', rows: [...HALL, ['V', 'punch'], ['G · Z · C · R · X', 'all in · undo · clear · rebet · ×2'], ['?', 'the controls card, up or away']] },
    ...games.map((id) => ({ title: TITLES[id], rows: [...DEFAULTS[id].walk, ...DEFAULTS[id].seat] })),
    { title: '👆 On a touch screen', rows: [['Drag', 'look around'], ['Stick', 'walk'], ['Tap', 'bet · use'], ['⌚', 'your watch'], ['📱', 'your phone']] },
  ];
}

/** Put the card up and keep it current. fp: the first-person controller (fpcontrols.js). */
export function initControls(fp) {
  // (no keyboard on a touch screen: the card would be a lie)
  if (matchMedia('(pointer: coarse)').matches) return;
  let seen = {}; // title → s it's been up
  try {
    seen = JSON.parse(localStorage.getItem('fr.ctlSeen')) || {};
  } catch {}
  let called = null; // ?: true (up, whatever), false (away), null (as it comes)
  let up = null; // the title that's up
  // (H is blackjack's hit)
  addEventListener('keydown', (e) => {
    if (e.key !== '?' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName) || document.activeElement?.isContentEditable) return;
    called = !up;
    if (!called) forget();
  });
  const save = () => {
    try {
      localStorage.setItem('fr.ctlSeen', JSON.stringify(seen));
    } catch {}
  };
  /** Put away by hand: you know this one. */
  const forget = () => up && ((seen[up] = 1e6), save());

  // a few times a second; it's only painted again when what it says has changed
  let wait = 0;
  let was = ''; // the title last time round
  const update = (dt) => {
    let now = null;
    try {
      now = current(fp);
    } catch (e) {
      console.warn('controls', e);
    }
    // somebody's asking you something (people3d.js): wherever you are, 1–4 answers them
    if (now && document.body.classList.contains('people-asking')) now = { ...now, rows: [['1–4', 'answer them · or click it'], ...now.rows] };
    // 🃏 three power-ups in front of you (powerups.js)
    if (now && document.body.classList.contains('cards-up')) now = { title: '🃏 Pick a card', rows: [['1–3', 'keep that one'], ['Mouse', 'look at one'], ['Click', 'keep it']], out: null };
    if (now && now.title !== was) (was = now.title), (called = null); // (somewhere else: as it comes again)
    const floor = now && !heldBy() && !here();
    const fresh = now && (seen[now.title] || 0) < (floor ? FIRST : EACH);
    // (an event that has you says its keys the whole way through: you only do it once a night. In a
    // window that's taller than it's wide there's no side to hold it at: only if you ask)
    const show = now && (called ?? ((now.keep || fresh) && innerWidth > innerHeight * 1.15)) && !document.body.classList.contains('fp-hand');
    if (show && !called && fp.locked) {
      const t = (seen[now.title] = (seen[now.title] || 0) + dt);
      if (t % 5 < dt) save();
    }
    up = show ? now.title : null;
    keyCard(show ? { title: now.title, rows: now.rows, out: now.out } : null);
  };
  frameHooks.push((dt) => {
    if ((wait += dt) < 0.2) return;
    update(wait);
    wait = 0;
  });
  return { update };
}
