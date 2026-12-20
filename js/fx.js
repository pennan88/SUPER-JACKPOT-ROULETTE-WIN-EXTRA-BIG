// Wins and losses, in the casino round you: coins and confetti fly, a WIN banner hangs in the air
// in front of your eyes, the room shakes; and when you lose, the lights go down: YOU DIED.
// (The 3D is flair3d.js, drawn by the casino's one renderer. This is when, how big, and for how long.)

import { fxCelebrate, fxConfetti, fxDied, fxTitles } from './flair3d.js';
import { canvas as worldCanvas } from './world.js';

const money = (n) => '$' + Math.abs(Math.round(n)).toLocaleString('en-US');

let active = null; // { finish }

export const fxActive = () => !!active;
export function dismissFx() {
  if (active) active.finish();
}

function mount(show, duration, onClose) {
  dismissFx();
  let timer;
  const finish = () => {
    if (active?.show !== show) return;
    active = null;
    clearTimeout(timer);
    show.finish();
    onClose?.();
  };
  active = { show, finish };
  timer = setTimeout(finish, duration);
  return finish;
}

// a click on the casino while a banner's up just waves it away (like Space or Escape)
addEventListener(
  'pointerdown',
  (e) => {
    if (!active || e.target !== worldCanvas()) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    active.finish();
  },
  true
);

/** A standalone coin + confetti burst, from a point on the screen. */
export function confetti(x = innerWidth / 2, y = innerHeight * 0.4, count = 120, power = 1.1) {
  fxConfetti(x, y, count, power);
}

// ---------- win ----------
export const TIERS = ['WIN', 'BIG WIN', 'MEGA WIN', 'JACKPOT!'];
fxTitles(TIERS); // (painted while you're idle, so a win never paints its own title)

export function winLevel(net, staked) {
  const mult = net / Math.max(staked, 1);
  return mult >= 15 ? 3 : mult >= 4 ? 2 : mult >= 1.5 ? 1 : 0;
}

// your win style (bought in the store) plugs in here, for roulette and slots alike
let winFlair = null;
export const setWinFlair = (fn) => (winFlair = fn);

export function celebrate({ net, level, origin }) {
  const duration = 2600 + level * 900;
  winFlair?.({ level, origin });
  mount(fxCelebrate({ net, level, origin, title: TIERS[level], countMs: 900 + level * 500 }), duration);
}

// ---------- loss ----------
export function youDied({ lost, broke }) {
  mount(fxDied({ line: broke ? 'Your wallet has been hollowed' : `${money(lost)} lost to the wheel` }), 4200);
}

// (for poking at from the console: casino.fx.celebrate({ net: 5000, level: 3 }), casino.fx.youDied({ lost: 500 }))
(window.casino ??= {}).fx = { celebrate, youDied, confetti, dismiss: dismissFx, active: fxActive };
