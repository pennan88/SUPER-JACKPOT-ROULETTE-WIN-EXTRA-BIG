// ⌨️ The controls card, top right: what your keys and mouse do right now, and nothing else.
// Walking the floor it's the floor's; sat at a game it's that game's, and it changes as the game
// does (a game hands over its own rows: room.controls(), see below). The phone, a dialog, the
// loading screen or an event that has the screen (the show, the heist…) and it steps aside.
//
// A game gives its rows by setting, on its room (the Stage3D / machine in the wing):
//   room.controls = () => [[key, what], …]   key: 'Space', 'H', 'F / Esc' (' / ' = either one)
// It's asked a few times a second, so it can change by phase. If a game lists its own F or Esc row
// that's its way out; if not, the card adds the casino's one (stand up / F twice mid-round).

import { here, heldBy, gameOn, stuck, allWings } from './world.js';

const TITLES = {
  blackjack: '🂡 Blackjack',
  slots: '🐉 Dragon Rush',
  rodeo: "🐂 Ol' Payout",
  pong: '🍺 Beer Pong',
};

// the floor, roulette and all
const HALL = [
  ['WASD', 'walk · Shift runs'],
  ['Mouse', 'look around'],
  ['Click', 'bet · use · right-click takes back'],
  ['Space', 'spin · 1–6 picks a chip'],
  ['P', 'your phone'],
  ['B', 'see yourself (third person)'],
  ['V', 'punch'],
  ['Esc', 'free the mouse'],
];
// walking round a room
const WALK = [
  ['WASD', 'walk · Shift runs'],
  ['Mouse', 'look around'],
];
// a game that doesn't say what its controls are: what we know of it
const DEFAULTS = {
  blackjack: { walk: [['Click / F', 'sit on a free stool (V: make one free)']], seat: [['Click', 'chips, then DEAL'], ['H S D', 'hit · stand · double'], ['Space', 'deal / stand']] },
  slots: { walk: [['Click / F', 'sit at Dragon Rush']], seat: [['Space', 'spin'], ['Click', 'the deck and the lever']] },
  rodeo: { walk: [['Booth', 'chips, then CLIMB ON']], seat: [['Mouse ← →', 'lean against the bucks'], ['Space', 'jump off']] },
  pong: { walk: [['Click / F', 'step up to the table']], seat: [['Mouse', 'aim your hand'], ['Hold + flick', 'throw']] },
};

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const keyCaps = (k) =>
  `<span class="ctl-keys">${String(k)
    .split(' / ')
    .map((alt) => `<kbd>${esc(alt.trim())}</kbd>`)
    .join('<i>/</i>')}</span>`;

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
  // a game that names its own way out (F or Esc) keeps it; otherwise the casino's
  const says = rows.some(([k]) => /^(F|Esc)\b/.test(String(k)));
  const out = held && !says ? wayOut(held) : null;
  return { title: TITLES[w.id] || w.title || '🚶 Walking about', rows, out };
}

/** Put the card up and keep it current. fp: the first-person controller (fpcontrols.js). */
export function initControls(fp) {
  // (no keyboard on a touch screen: the card would be a lie)
  if (matchMedia('(pointer: coarse)').matches) return;
  const card = document.createElement('aside');
  card.className = 'ctl-card';
  card.setAttribute('aria-label', 'Controls');
  card.innerHTML = `<div class="ctl-head"><b></b><button type="button" class="ctl-min" title="Hide / show the controls (?)" aria-label="Hide or show the controls"></button></div><ul></ul><div class="ctl-out"></div>`;
  document.body.appendChild(card);
  const title = card.querySelector('.ctl-head b');
  const list = card.querySelector('ul');
  const out = card.querySelector('.ctl-out');
  const btn = card.querySelector('.ctl-min');
  let min = false;
  try {
    min = localStorage.getItem('fr.ctlMin') === '1';
  } catch {}
  const setMin = (m) => {
    min = m;
    card.classList.toggle('min', min);
    btn.textContent = min ? '⌨️ ▴' : '▾';
    try {
      localStorage.setItem('fr.ctlMin', min ? '1' : '0');
    } catch {}
  };
  setMin(min);
  btn.addEventListener('click', () => setMin(!min));
  // ? folds it away (H is blackjack's hit)
  addEventListener('keydown', (e) => {
    if (e.key !== '?' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName) || document.activeElement?.isContentEditable) return;
    setMin(!min);
  });

  // a few times a second, and the DOM's only touched when what it says has changed
  let last = '';
  const update = () => {
    let now = null;
    try {
      now = current(fp);
    } catch (e) {
      console.warn('controls', e);
    }
    // somebody's asking you something (people3d.js): wherever you are, 1–4 answers them
    if (now && document.body.classList.contains('people-asking')) now = { ...now, rows: [['1–4', 'answer them · or click it'], ...now.rows] };
    const sig = now ? JSON.stringify(now) : '';
    if (sig === last) return;
    last = sig;
    card.classList.toggle('on', !!now);
    card.classList.toggle('keep', !!now?.keep); // (an event that has the screen, and says its controls)
    if (!now) return;
    title.textContent = now.title;
    list.innerHTML = now.rows.map(([k, what]) => `<li>${keyCaps(k)}<span>${esc(what)}</span></li>`).join('');
    out.innerHTML = now.out ? `${keyCaps(now.out[0])}<span>${esc(now.out[1])}</span>` : '';
    out.hidden = !now.out;
  };
  update();
  setInterval(update, 200);
  return { update };
}
