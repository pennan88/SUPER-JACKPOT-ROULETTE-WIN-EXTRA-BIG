// 🐉 DRAGON RUSH WIN BIG — the slots room. DING DING DING.
// 7×7 CLUSTER PAYS with TUMBLES and MULTIPLIER SPOTS up to ×1024, flaming-pearl FREE SPINS
// where the spots stick, a BUY FREE SPINS button, autoplay and turbo.
// The maths lives in rush-math.js (simulated at ~96% return), the 3D grid in slots3d.js.
// Everything the machine tells you is on the machine: the bonus screen, the slams, the buy menu and
// the paytable on the glass in front of the reels; credit, bet, message and win on the display in its
// deck, over the buttons; BUY BONUS and this spin's wins on the left-hand glass, the name on the
// right-hand one. (The buttons you press are the ones on the deck: dragoncab.js.)

import * as THREE from 'three';
import { emit } from './events.js';
import { DragonRush3D, SLOT_ROOM, SYMBOL_INFO } from './slots3d.js';
import { immerse } from './room3d.js';
import { sitDown, toWorld } from './world.js';
import { DragonPet } from './dragonpet3d.js';
import { acted, spent } from './cardfx3d.js';
import * as powerups from './powerups.js';
import { BUYS, COOKIE_SPINS, MULT_MAX, PAYS, SYMS, TAX_SPINS, freeSpinsFor, isRegular, newGrid, newSpots, playSpin } from './rush-math.js';

const BETS = [10, 20, 50, 100, 200, 500, 1000, 2000, 5000];

// ✨ what the special markers do (for the paytable)
const MARKERS = [
  ['envelope', `Free spins only. Every one left on the board at the end = <b>+1, +2 or +3 FREE SPINS</b>.`],
  ['cookie', `When the tumbles stop it cracks open: <b>+${COOKIE_SPINS} FREE SPINS</b>, a <b>×2 spot</b>, or a fortune. The fortune is free.`],
  ['gong', `Base game. On the board at the end = a free <b>RESPIN</b> that keeps your multiplier spots.`],
  ['firecracker', `When the tumbles stop: <b>BOOM</b>. Clears the 3×3 around it. Nearby firecrackers join in.`],
  ['egg', `Cracks on the next tumble, <b>hatches</b> on the one after into a cross of baby dragon WILDS.`],
  ['wild', `Counts as <b>any symbol</b>. Only ever comes out of an egg.`],
  ['kite', `When the tumbles stop it flies off with <b>every copy</b> of the most common symbol.`],
  ['cat', `Waves on every win: a marked spot goes <b>×2</b>, a lit one <b>doubles</b>. Sometimes it waves at nothing. It's a cat.`],
  ['moon', `When the tumbles stop it gathers <b>every multiplier</b> on the board into one giant spot.`],
  ['panda', `Asleep. When the tumbles stop it wakes up grumpy and <b>every spot around it goes up a level</b>.`],
  ['taxman', `Takes 10% of your spin win and refunds you in <b>FREE SPINS</b> (${TAX_SPINS.base}, or ${TAX_SPINS.free} in the bonus). Receipt included.`],
];
const FORTUNES = [
  'You will spin again.',
  'Luck is in your future. Not this one.',
  'Help, I am trapped in a slot machine.',
  'The dragon sees you. The dragon is unimpressed.',
  'Error 404: fortune not found.',
  'Soon you will have less money. Very soon.',
  'You will meet a tall, dark and handsome loss.',
  'That was the lucky cookie. Sorry.',
  'Your lucky numbers are 7, 7 and your bank PIN.',
];
// wins are paid in whole dollars (the balance is whole dollars)
const money = (n) => '$' + Math.round(n).toLocaleString('en-US');
const load = (k) => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};
const save = (k, v) => {
  try {
    localStorage.setItem(k, v);
  } catch {}
};

/** @param onBet(outcome, stake, multiple, free)  a bet settled: 'win' | 'loss' | 'push', or 'placed' for a bonus buy;
 *  free: a free spin (the stake is the bonus's bet, but it cost nothing) */
export function createSlots({ host, sound, music, getBalance, adjust, toast, onOpen, onClose, onBet }) {
  const view = document.createElement('section');
  view.className = 'slots-view';
  view.setAttribute('aria-label', 'Dragon Rush Win Big slot machine');
  view.innerHTML = `
    <div class="dr-canvas"></div>
    <div class="dr-slot"></div>`;
  host.appendChild(view);

  const $$ = (s) => view.querySelector(s);
  let cab; // the cabinet (dragoncab.js): its display, its buttons, its two glasses

  // (free: a camera you walk with, and the game's view is your eyes on the stool, not one framed round the 2D layout)
  const machine = new DragonRush3D($$('.dr-canvas'), {
    slotEl: $$('.dr-slot'),
    free: true,
    onLeverDown: () => leverDown(),
    onLeverUp: () => leverUp(),
    onScreenTap: () => epicDone?.(),
    onMenuTap: (b) => menuTap(b),
    onKey: (id) => KEYS[id]?.(),
  });
  cab = machine.cab;
  const pet = new DragonPet(machine); // 🥚 (nobody there, till you have the card)
  machine.setGrid(newGrid().map((col) => col.map((s) => (isRegular(s) ? s : 'jade'))));
  // the FREE SPINS screens you can buy, painted long before you do (a big picture: not on the click)
  setTimeout(() => machine.prepareEpics(BUYS.map((b) => intro(b.spins + onHer(), boughtWhy(b), b.start, onHer()))), 5000);
  // 🎥 a real slot machine: walk up to the cabinet, sit on its stool, and its buttons are on the
  // deck under your hands and its side screens either side of the reels, in 3D (room3d.js)
  view.classList.add('fp3d');
  const R = SLOT_ROOM;
  const view3d = immerse(machine, view, {
    walk: {
      floor: R.floor,
      eye: 7,
      speed: 10,
      run: 20,
      back: 22, // (outside the casino: you come in at the far end of the floor, by the door)
      bounds: { rect: [-19.5, -9.5, 19.5, 31] },
      colliders: R.colliders,
      seat: { at: R.stool.toArray(), label: '🐉 <b>Sit down at Dragon Rush</b>', busy: '🐉 Let the reels finish first! (and stop AUTO)' },
    },
    // reels going, free spins, autoplay: you're sat at it till it's done
    canWalk: () => !(busy || free > 0 || inBonus || autoOn),
    onExit: () => hide(),
    // F twice: you get up anyway (world.js standUp). AUTO stops; a spin in the air lands, and free
    // spins play on by themselves: they're yours whether you watch or not
    quit: () => {
      leverUp();
      closeMenu();
      if (autoOn) {
        autoOn = false;
        toast(`Autoplay stopped after ${autoCount} spins.`);
      }
      renderDisplay();
    },
    quitSay: 'AUTO stops, the reels finish without you',
    state: () => `${busy}|${free}|${inBonus}|${autoOn}|${autoCount}`,
    panels: [], // (nothing pinned on: the machine's own buttons and glasses are all there is)
  });
  addEventListener('resize', () => view3d.reanchor());
  // ⌨️ what your keys and mouse do at the machine right now, for the controls card (controls.js)
  machine.controls = () => {
    const w = machine.wing;
    if (w && !(w.inside && w.seat > 0.5))
      return [
        ['WASD', 'walk · Shift runs'],
        ['Click / F', 'sit at Dragon Rush'],
        ['Space', 'by the stool: sit down and spin'],
        ['Mouse', 'look around'],
      ];
    if (epicDone) return [['Space / Click', 'the screen: START'], ['Mouse', 'look round the cabinet']];
    if (menu === 'buy') return [['Click', 'a bonus on the glass to buy it'], ['Click', 'NOT TODAY: put it away'], ['Space', 'put it away and spin']];
    if (menu === 'pay') return [['Click', 'the glass, or i on the deck: next page'], ['Click', 'the ✕: put it away'], ['Space', 'put it away and spin']];
    if (free > 0 || inBonus) return [['Wait', `free spins play themselves (${free} left)`], ['Mouse', 'look round the cabinet']];
    return [
      ['Space', autoOn ? 'spin (AUTO is on: click AUTO to stop)' : 'spin'],
      ['Click', 'the buttons on the deck: SPIN, − + bet, AUTO, TURBO, i'],
      ['Click', 'the lever: pull it (hold: turbo)'],
      ['Mouse', 'look round the cabinet'],
    ];
  };

  let betIdx = 1;
  let busy = false;
  // 🎲 friends see what you get: your grid and your last win (others3d.js → watch() on their machine)
  let lastWin = 0;
  let watched = '';
  const onStool = () => !!machine.wing && (machine.wing.sitting || machine.wing.seat > 0.5);
  const shared = () => (open && onStool() ? { g: 'slots', grid: machine.cells.map((col) => col.map((o) => o?.userData.id || 'jade')), win: lastWin } : null);
  /** A friend's on this machine in their own game: the reels show what they've got (unless you're playing) */
  machine.watch = (game, name) => {
    if (game?.g !== 'slots' || busy || moving || onStool()) return;
    const now = JSON.stringify(game);
    if (now === watched) return;
    const fresh = watched && JSON.parse(watched).win !== game.win;
    watched = now;
    machine.setGrid(game.grid.map((col) => col.map((id) => (machine.kinds[id] ? id : 'jade'))));
    if (fresh && game.win) setMsg(`${name.toUpperCase()} WON ${money(game.win)}!`);
  };
  let open = false;
  let moving = false;
  let free = 0;
  let inBonus = false;
  let freeBet = 0;
  let freeWin = 0;
  let fsSpots = newSpots();
  // 🃏 the dragon's own free spins (Dragon's Gift, Dragon's Mercy): the last `gift` of `free`. What
  // they win is a card's, so it goes through the day's cap (powerups.js money())
  let gift = 0;
  let giver = ''; // whose they are
  let cardWon = 0; // …and what they've paid so far
  let roundWon = 0; // what the spin that started the bonus won
  let dry = Math.max(0, parseInt(load('fr.dragon.dry'), 10) || 0); // paid spins since a bonus, while Mercy's counting
  let warmth = Math.max(0, parseInt(load('fr.dragon.egg'), 10) || 0); // spins the egg's had next to it
  let autoOn = false; // autoplay runs until you stop it or the money runs out
  let autoCount = 0;
  let turbo = load('fr.turbo') === '1';
  let joked = false;
  let shownWin = 0;
  let leverHeld = false;
  let leverTurbo = false;
  let holdTimer = 0;
  let epicDone = null; // the bonus screen's up: this puts it away (START / COLLECT)
  let menu = null; // what's up on the glass: 'buy' (the buy menu), 'pay' (the paytable), null
  let page = 0; // the paytable's page (0: put away)
  const applySpeed = () => (machine.speed = leverTurbo ? 2.8 : turbo ? 2.2 : 1);
  applySpeed();

  // the paytable, a page at a time, big on the reel glass (i on the deck, or a tap on the glass, turns the page), with the real jewels hung on it
  const SIZES = [5, 8, 10, 12, 15];
  const PAGES = [
    {
      type: 'pays',
      title: 'PAYS × YOUR BET',
      sizes: SIZES.map((n) => (n === 15 ? '15+' : String(n))),
      rows: [...SYMS].reverse().map((id) => ({ id, pays: SIZES.map((n) => PAYS[id][n - 5]) })),
      foot: `<b>3 / 4 / 5 / 6 / 7+</b> anywhere = <b>10 / 12 / 15 / 20 / 30 FREE SPINS</b>`,
    },
    {
      type: 'list',
      title: 'HOW IT WORKS',
      items: [
        '<b>Clusters:</b> 5+ matching symbols touching up, down, left or right.',
        '<b>Tumble:</b> wins explode, everything falls, new symbols drop in.',
        "<b>Spots:</b> a win lights its spot; next time it's <b>×2</b>, then doubles up to <b>×1024</b>. Clusters over lit spots pay × their sum.",
        '<b>Free spins:</b> the spots stick all bonus. Retriggers welcome.',
        `<b>Buy:</b> ${BUYS.map((b) => `${b.name} ${b.cost}×`).join(' · ')} your bet.`,
        "Return ≈ 96%. The money's fake. The dragon is real (in our hearts).",
      ],
    },
    ...[0, 3, 6, 9].map((i) => ({
      type: 'markers',
      title: 'THE MARKERS',
      items: MARKERS.slice(i, i + 3).map(([id, text]) => ({ id, name: SYMBOL_INFO[id].name, text })),
    })),
  ];
  // ---------- 📋 the glass: the buy menu and the paytable come up big in front of the reels ----------
  function showPage(n) {
    page = n % (PAGES.length + 1);
    if (!page) return closeMenu();
    menu = 'pay';
    machine.showMenu({ kind: 'pay', n: page, of: PAGES.length, page: PAGES[page - 1] });
    renderDisplay();
  }
  let buyKey = '';
  // (repainted only when what it says changes: the bet, or what you can afford)
  function paintBuyMenu() {
    const bet = BETS[betIdx];
    const opts = BUYS.map((b) => ({ id: b.id, name: b.name, blurb: b.blurb, price: money(b.cost * bet), off: getBalance() < b.cost * bet, super: !!b.start }));
    const key = bet + ':' + opts.map((o) => o.off).join();
    if (key === buyKey) return;
    buyKey = key;
    machine.showMenu({ kind: 'buy', bet: money(bet), opts });
  }
  function openBuy() {
    page = 0;
    menu = 'buy';
    buyKey = '';
    renderDisplay(); // (paints it)
    // (and the FREE SPINS screen for each, while you choose)
    machine.prepareEpics(BUYS.map((b) => intro(b.spins + onHer(), boughtWhy(b), b.start, onHer())));
  }
  function closeMenu() {
    if (!menu) return;
    menu = null;
    page = 0;
    buyKey = '';
    machine.hideMenu();
    renderDisplay();
  }
  // a tap on the glass: which button it landed on
  function menuTap(b) {
    if (menu === 'pay') {
      if (b.id === 'close') {
        closeMenu();
        bump(600);
      } else {
        showPage(page + 1);
        bump(page ? 1000 : 600);
      }
    } else if (menu === 'buy') {
      if (b.id === 'back') {
        closeMenu();
        bump(600);
      } else buy(b.id);
    }
  }

  // 📟 what the machine says and which of its buttons do something right now. (Cheap to call: the
  // cabinet only repaints what's changed.)
  let wins = []; // this spin's wins, newest first: { sym, n, mult, win } or { note }
  const canSpin = () => !!epicDone || !(busy || moving || inBonus || getBalance() < BETS[betIdx]);
  const canBuy = () => !(busy || inBonus || moving || epicDone); // (not behind BONUS COMPLETE: collect first)
  function renderDisplay() {
    const bal = getBalance();
    if (!busy && !free) while (betIdx > 0 && BETS[betIdx] > bal) betIdx--;
    if (menu === 'buy') {
      if (!canBuy()) return closeMenu(); // (which comes back here)
      paintBuyMenu();
    }
    view.classList.toggle('busy', busy);
    cab.say({ credit: money(bal), bet: money(inBonus ? freeBet : BETS[betIdx]) });
    const fixed = busy || inBonus;
    cab.setKeys({
      // (while the bonus screen's up, SPIN is its START button)
      spin: { text: epicDone ? 'START' : inBonus ? 'FREE' : 'SPIN', off: !canSpin() },
      info: { off: busy || !!epicDone },
      buy: { off: !canBuy(), hot: menu === 'buy' },
      minus: { off: fixed || betIdx === 0 },
      plus: { off: fixed || betIdx === BETS.length - 1 || BETS[betIdx + 1] > bal },
      auto: { text: autoOn ? `STOP ${autoCount}` : 'AUTO', hot: autoOn },
      turbo: { hot: turbo || leverTurbo },
    });
    cab.left({ bonus: inBonus, free, freeWin: money(freeWin), from: money(BUYS[0].cost * BETS[betIdx]), off: !canBuy() || bal < BUYS[0].cost * BETS[betIdx], wins });
    cab.right({ bonus: inBonus });
  }
  const setMsg = (msg) => cab.say({ msg });
  let winRaf = 0;
  function setWin(target) {
    // a tumble chain calls this every step: one count-up at a time, not one per step
    cancelAnimationFrame(winRaf);
    const from = shownWin;
    shownWin = target;
    if (!target) return cab.say({ win: 'WIN $0' });
    const t0 = performance.now();
    (function count(now) {
      const u = Math.min(Math.max(0, now - t0) / 450, 1);
      cab.say({ win: `WIN ${money(from + (target - from) * u)}` });
      if (u < 1) winRaf = requestAnimationFrame(count);
    })(t0);
  }

  // ---------- buttons ----------
  const bump = (f) => sound.blip(f, 0.06, 'square', 0.06);
  const lower = () => {
    if (busy || inBonus) return;
    betIdx = Math.max(0, betIdx - 1);
    bump(700);
    renderDisplay();
  };
  const raise = () => {
    if (busy || inBonus) return;
    if (betIdx < BETS.length - 1 && BETS[betIdx + 1] <= getBalance()) betIdx++;
    else toast('That is all the dragon will let you bet right now. 🐉');
    bump(900);
    renderDisplay();
  };
  // (while the bonus screen's up on the glass, SPIN is its START button)
  // (Space comes here too: the button goes down by itself)
  const press = () => {
    cab.press('spin');
    return epicDone ? epicDone() : spin();
  };
  const auto = () => {
    if (autoOn) {
      autoOn = false;
      toast(`Autoplay stopped after ${autoCount} spins.`);
    } else {
      autoOn = true;
      autoCount = 0;
      toast('🤖 AUTOPLAY: until you stop it or the money runs out. Sit back and let the dragon cook.');
      if (!busy && !inBonus && !epicDone) spin(); // (BONUS COMPLETE is up? endFree() starts it once you've collected)
    }
    renderDisplay();
  };
  const turboPress = () => {
    turbo = !turbo;
    applySpeed();
    save('fr.turbo', turbo ? '1' : '0');
    sound.blip(turbo ? 1400 : 600, 0.1, 'square', 0.07);
    toast(turbo ? '⚡ TURBO! Gravity doubled. Physics has left the chat.' : 'Turbo off. Gravity restored.');
    renderDisplay();
  };
  // 💸 BUY BONUS: the menu comes up on the reel glass, right in front of you (again: put away)
  const buyPress = () => {
    if (!canBuy()) return;
    if (menu === 'buy') {
      closeMenu();
      bump(600);
      return;
    }
    openBuy();
    sound.blip(700, 0.08, 'square', 0.06);
  };
  function buy(id) {
    const opt = BUYS.find((b) => b.id === id);
    const bet = BETS[betIdx];
    const cost = opt.cost * bet;
    if (!canBuy()) return;
    if (getBalance() < cost) {
      toast(`${opt.name} costs ${money(cost)}. Lower the bet, or… 📺`);
      return;
    }
    closeMenu();
    adjust(-cost);
    later(() => onBet?.('placed', cost));
    sound.cash?.();
    freeBet = bet;
    awardFree(opt.spins, boughtWhy(opt), false, opt.start).then(
      () => setTimeout(() => open && !busy && free > 0 && spin(), 500),
    );
  }
  // i: the paytable, a page at a time (not over the reels while they're going)
  const info = () => {
    if (busy || epicDone) return bump(300);
    showPage(page + 1);
    bump(page ? 1000 : 600);
  };
  // which button on the deck does what (slots3d.js: a click on one of them)
  const KEYS = { info, buy: buyPress, minus: lower, spin: press, plus: raise, auto, turbo: turboPress };

  // ---------- sounds ----------
  const bell = (f, delay = 0, vol = 0.13) => {
    sound.blip(f, 0.9, 'sine', vol, delay);
    sound.blip(f * 2.76, 0.35, 'sine', vol * 0.35, delay);
    sound.blip(f * 5.4, 0.12, 'sine', vol * 0.15, delay);
  };
  const dingding = (n) => {
    for (let i = 0; i < n; i++) bell(i % 2 ? 1568 : 2093, i * 0.11, 0.12);
  };
  const gong = (delay = 0) => {
    sound.boom(0.6, delay);
    [110, 164, 247, 330].forEach((f, i) => sound.blip(f * (1 + Math.random() * 0.01), 2.4 - i * 0.4, 'sine', 0.08, delay));
  };
  const land = (c) => sound.blip(150 - c * 8, 0.08, 'triangle', 0.09);
  const pop = (n) => {
    const root = 523 * 2 ** (Math.min(n - 1, 10) / 12);
    [1, 1.25, 1.5, 2].forEach((k, i) => sound.blip(root * k, 0.18, 'square', 0.05, i * 0.035));
    sound.boom(0.25);
  };
  const chime = (v) => {
    const f = 660 * 2 ** (Math.log2(v) / 5);
    bell(f, 0, 0.12);
    bell(f * 1.5, 0.08, 0.1);
  };
  const roar = () => {
    sound.boom(0.9);
    for (let i = 0; i < 14; i++) sound.blip(90 + Math.random() * 60, 0.12, 'sawtooth', 0.07, i * 0.05);
  };
  const siren = () => {
    for (let i = 0; i < 10; i++) {
      sound.blip(660, 0.2, 'square', 0.05, i * 0.4);
      sound.blip(990, 0.2, 'square', 0.05, i * 0.4 + 0.2);
    }
  };
  // filtered-noise swoosh (sweeps a filter from f0 to f1)
  function noise({ dur = 0.3, f0 = 400, f1 = 3000, q = 1.2, vol = 0.3, delay = 0, type = 'bandpass' } = {}) {
    if (sound.muted) return;
    const c = sound.ensure();
    const t = c.currentTime + delay;
    const src = c.createBufferSource();
    src.buffer = sound.noiseBuf();
    const f = c.createBiquadFilter();
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.03, dur / 3));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(sound.bus());
    src.start(t, Math.random() * 0.5, dur + 0.05);
  }
  // a pitch-bending tone (boings, risers, womps)
  function bend(f0, f1, dur, type = 'sine', vol = 0.1, delay = 0) {
    if (sound.muted) return;
    const c = sound.ensure();
    const t = c.currentTime + delay;
    const o = c.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(sound.bus());
    o.start(t);
    o.stop(t + dur + 0.05);
  }
  const PENTA = [523, 587, 659, 784, 880, 1047, 1175, 1319, 1568, 1760];
  const marimba = (f, delay = 0, vol = 0.09) => {
    sound.blip(f, 0.22, 'triangle', vol, delay);
    sound.blip(f * 4, 0.05, 'sine', vol * 0.4, delay);
  };
  const whoosh = () => {
    noise({ dur: 0.45, f0: 300, f1: 4000, vol: 0.35 });
    noise({ dur: 0.35, f0: 5000, f1: 600, vol: 0.18, delay: 0.25 });
    for (let i = 0; i < 8; i++) sound.blip(900 - i * 90, 0.05, 'triangle', 0.04, i * 0.02);
    // drum roll while the old symbols fall out
    for (let i = 0; i < 10; i++) sound.blip(120 + (i % 2) * 30, 0.05, 'square', 0.05, 0.05 + (i * 0.035) / machine.speed);
    sound.boom(0.35);
  };
  // every symbol clicks as it lands; each column plays the next note of a rising pentatonic run
  const tick = () => sound.blip(2400 + Math.random() * 1200, 0.018, 'square', 0.025);
  const shatter = (n) => {
    noise({ dur: 0.35, f0: 6000, f1: 2500, q: 0.7, vol: 0.4, type: 'highpass' });
    noise({ dur: 0.5, f0: 900, f1: 120, vol: 0.3, type: 'lowpass', delay: 0.02 });
    for (let i = 0; i < 6; i++) sound.blip(2000 + Math.random() * 3000, 0.05, 'sine', 0.05, 0.02 + i * 0.03);
    bend(300 * 2 ** ((n - 1) / 12), 1200 * 2 ** ((n - 1) / 12), 0.25, 'square', 0.04);
  };
  const cascade = (n) => {
    noise({ dur: 0.4, f0: 2500, f1: 300, vol: 0.2 });
    for (let i = 0; i < 5; i++) sound.blip(1400 - i * 180 + n * 40, 0.06, 'triangle', 0.05, i * 0.04);
  };
  const riser = (dur) => {
    bend(200, 1600, dur, 'sawtooth', 0.04);
    noise({ dur, f0: 300, f1: 6000, vol: 0.25 });
  };
  const womp = () => {
    bend(330, 250, 0.3, 'sawtooth', 0.05);
    bend(250, 170, 0.5, 'sawtooth', 0.05, 0.32);
  };
  // lever: ratchet clicks down, clunk at the bottom, boing on the way back
  const ratchet = () => {
    for (let i = 0; i < 7; i++) sound.blip(900 + i * 60, 0.02, 'square', 0.06, i * 0.022);
    sound.boom(0.4, 0.16);
    sound.blip(90, 0.12, 'square', 0.1, 0.16);
  };
  const boing = () => {
    bend(180, 520, 0.12, 'triangle', 0.1);
    bend(520, 260, 0.35, 'triangle', 0.07, 0.12);
    for (let i = 0; i < 4; i++) sound.blip(700 - i * 90, 0.03, 'square', 0.03, 0.05 + i * 0.03);
  };
  const turboRev = () => {
    bend(120, 900, 0.6, 'sawtooth', 0.06);
    bend(180, 1350, 0.6, 'square', 0.03);
    noise({ dur: 0.6, f0: 400, f1: 8000, vol: 0.3 });
  };
  // ✨ marker sounds
  const crunch = () => {
    noise({ dur: 0.18, f0: 3000, f1: 900, q: 0.8, vol: 0.45 });
    for (let i = 0; i < 5; i++) sound.blip(300 + Math.random() * 500, 0.03, 'square', 0.05, i * 0.03);
  };
  const bang = () => {
    sound.boom(0.9);
    noise({ dur: 0.25, f0: 7000, f1: 1500, q: 0.6, vol: 0.55, type: 'highpass' });
    noise({ dur: 0.6, f0: 1200, f1: 80, vol: 0.4, type: 'lowpass', delay: 0.02 });
  };
  const meow = () => {
    bend(620, 980, 0.12, 'triangle', 0.07);
    bend(980, 520, 0.3, 'triangle', 0.07, 0.12);
  };
  const crackle = () => {
    noise({ dur: 0.08, f0: 5000, f1: 3000, q: 1.5, vol: 0.5 });
    sound.blip(1800, 0.03, 'square', 0.05, 0.05);
  };
  const kiteSwoosh = () => {
    noise({ dur: 1.1, f0: 300, f1: 5000, vol: 0.3 });
    bend(300, 1400, 1, 'sine', 0.06);
    for (let i = 0; i < 6; i++) sound.blip(700 + i * 160, 0.12, 'triangle', 0.04, 0.3 + i * 0.09);
  };
  const shimmer = () => PENTA.forEach((f, i) => bell(f * 2, i * 0.05, 0.05));
  const grumble = () => {
    bend(180, 95, 0.45, 'sawtooth', 0.07);
    noise({ dur: 0.4, f0: 400, f1: 150, vol: 0.2, type: 'lowpass' });
  };
  const kaching = () => {
    [1800, 2700].forEach((f, i) => sound.blip(f, 0.3, 'triangle', 0.08, 0.08 + i * 0.06));
    noise({ dur: 0.12, f0: 2500, f1: 800, vol: 0.3 });
    sound.blip(160, 0.1, 'square', 0.08);
  };
  function footsteps(n, gap) {
    if (sound.muted) return;
    const c = sound.ensure();
    for (let i = 0; i < n; i++) {
      const t = c.currentTime + i * gap;
      const src = c.createBufferSource();
      src.buffer = sound.noiseBuf();
      const lp = c.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 420 + (i % 2) * 160;
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.7, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
      src.connect(lp).connect(g).connect(sound.bus());
      src.start(t, Math.random(), 0.2);
      sound.blip(72 - (i % 2) * 9, 0.13, 'sine', 0.3, i * gap);
    }
  }

  // ---------- big slams + floating numbers, on the glass in front of the reels ----------
  // slam({ small, big, em, lines, theme }) — theme: combo | free | dragon | win | receipt
  const slam = (o, ms = 1600) => machine.banner(o, ms);
  // 🎆 the big bonus screens (intro + summary) on the reel glass. Resolves when it's put away:
  // START (the SPIN button, Space, a tap on the screen) or after a while on its own.
  function epic({ kicker = '', title, num = '', countTo = 0, sub = [], button = 'START!', theme = '', ms = 5200, medal = 'dragon' }) {
    epicDone?.();
    return new Promise((resolve) => {
      machine.showEpic({ kicker, title, num: countTo ? money(0) : num, sub, button, theme, medal });
      machine.fireworks(14);
      machine.swoop();
      machine.kick(0.5);
      gong();
      setTimeout(() => {
        dingding(14);
        sound.boom(0.8);
        machine.fireworks(10);
      }, 380);
      let counting = 0;
      let timer;
      const close = () => {
        if (epicDone !== close) return;
        epicDone = null;
        clearTimeout(timer);
        cancelAnimationFrame(counting);
        machine.hideEpic();
        sound.blip(1200, 0.08, 'square', 0.06);
        renderDisplay();
        resolve();
      };
      epicDone = close;
      timer = setTimeout(close, ms);
      if (countTo) {
        const t0 = performance.now() + 500;
        const dur = 2200;
        let lastTick = 0;
        let lastPaint = 0;
        (function count(now) {
          if (epicDone !== close) return;
          const u = Math.max(0, Math.min((now - t0) / dur, 1));
          // (a dozen repaints a second is plenty for a number going up)
          if (now - lastPaint > 80 || u >= 1) {
            lastPaint = now;
            machine.setEpicNum(money(countTo * (1 - Math.pow(1 - u, 3))));
          }
          if (now - lastTick > 70 && u < 1) {
            lastTick = now;
            sound.blip(900 + u * 900, 0.03, 'square', 0.04);
          }
          if (u < 1) counting = requestAnimationFrame(count);
          else {
            dingding(8);
            machine.fireworks(8);
          }
        })(performance.now());
      }
      renderDisplay();
    });
  }

  // a win floating up off its cluster, and the little notes (fortunes, CRACK!, +2 SPINS…)
  const floatPop = (cl) => machine.pop(cl.cells, { text: money(cl.win), sub: cl.mult > 1 ? `×${cl.mult}` : '', theme: cl.mult > 1 ? 'mult' : '' });
  // this spin's wins, on the left-hand glass, newest at the top
  function addWin(w) {
    wins = [w, ...wins].slice(0, 6);
    renderDisplay();
  }
  const addTally = (cl) => addWin({ sym: cl.sym, n: cl.cells.length, mult: cl.mult, win: money(cl.win) });
  const addNote = (note) => addWin({ note });
  // theme: '' | good | big | fortune (a slip of paper) | small (a quiet one)
  const noteAt = (c, r, text, theme = '') => machine.pop([[c, r]], { text, theme });

  // What the casino hears about (XP, the challenges, the trophies, the night's log) is told in a
  // moment of its own, not in the middle of a frame of falling symbols
  const later = (fn) => setTimeout(fn, 0);

  // ---------- 🃏 your power-ups at Dragon Rush ----------
  const inRoom = (x, y, z) => (machine.wing ? toWorld(machine.wing, new THREE.Vector3(x, y, z)) : null);
  /** Free spins the dragon adds to a bonus, right now (none once the cards have paid all they may today). */
  const onHer = () => (powerups.capLeft() > 0 ? powerups.fx('dragongift')?.spins ?? 0 : 0);
  /** The egg's there if you have the card (and the present's in the cupboard if you've that one). */
  function tend() {
    const e = powerups.fx('egg');
    if (e || powerups.has('dragongift')) pet.build();
    pet.set(!!e, e ? warmth / e.hatch : 0);
  }
  let petT = 0;
  (machine.afterUpdate ??= []).push((dt) => (petT += dt) > 1 && ((petT = 0), powerups.has('egg') !== !!pet.on && tend()));
  powerups.onPick(() => setTimeout(tend));
  /** One more paid spin for the egg. */
  function warmEgg() {
    const e = powerups.fx('egg');
    if (!e || warmth >= e.hatch) return;
    save('fr.dragon.egg', String(++warmth));
    pet.stir();
    if (warmth < e.hatch) return tend();
    setMsg('🐣 YOUR EGG IS HATCHING!');
    acted('egg', { line: "It hatched! She's yours", from: inRoom(-4.4, -0.2, 1) });
    crackle();
    setTimeout(roar, 1900);
    pet.hatch().then(tend);
  }
  /** 🐲 The first good win of the day: she doubles it. */
  function babyDoubles(win, bet) {
    const e = powerups.fx('egg');
    if (!e || warmth < e.hatch || pet.hatching || win < e.least * bet || win < 1) return;
    if (powerups.capLeft() <= 0) return powerups.canOnce('egg') ? spent('egg') : undefined;
    if (!powerups.once('egg')) return;
    const more = powerups.money(win, 'egg');
    if (!more) return;
    adjust(more, true); // (yours now; the show takes a moment. After a bonus the round's already settled: this is on top)
    for (let i = 0; i < 5; i++) sound.blip(900 + i * 160, 0.07, 'triangle', 0.08, i * 0.09);
    noise({ dur: 0.9, f0: 500, f1: 2600, vol: 0.2, delay: 0.9 });
    pet.treat().then(() => {
      setMsg(`🐲 SHE DOUBLED IT! +${money(more)}`);
      addNote(`BABY DRAGON +${money(more)}`);
      acted('egg', { amount: more, line: more < win ? "All that's left under today's cap" : 'The baby dragon doubled it', from: inRoom(0, 0.7, 1.4) });
      roar();
      dingding(8);
      machine.fireworks(6);
    });
  }

  // ---------- the spin ----------
  async function spin() {
    if (busy || !open || moving) return;
    if (epicDone) return; // (nothing spins behind a bonus screen: START / COLLECT puts it away first)
    if (inBonus && !free) return; // (the last free spin's landed: the collect screen comes next, not a paid spin)
    closeMenu(); // (the glass is the reels' again)
    const isFree = free > 0;
    // in the casino you play it sat on its stool: near enough, Space sits you down and spins;
    // from across the room, walk up first (free spins just carry on, the bonus has you sat anyway)
    const w = machine.wing;
    // 👯 a friend on the stool: it's their machine till they get up (others3d.js)
    if (w?.takenBy && !isFree) return toast(`🪑 Taken: ${w.takenBy} is playing Dragon Rush. Wait for them to get up.`);
    if (w && !isFree && !w.sitting && w.seat < 0.5 && !sitDown(w)) {
      toast('🪑 Walk up to Dragon Rush and take a seat (F) to play.');
      return;
    }
    const bet = isFree ? freeBet : BETS[betIdx];
    if (!isFree && getBalance() < bet) {
      toast(autoOn ? `🤖 Autoplay ran out of money after ${autoCount} spins. The dragon thanks you.` : 'Not enough credit! Lower the bet, or… 📺');
      autoOn = false;
      machine.kick(0.2);
      renderDisplay();
      return;
    }
    busy = true;
    cab.spinning = true;
    if (autoOn && !isFree) autoCount++;
    const hers = isFree && gift > 0 && free <= gift; // 🎁 (the bonus's own have run out: this one's on the dragon)
    if (hers) gift--;
    if (isFree) free--;
    else adjust(-bet);
    wins = [];
    setWin(0);
    setMsg(hers ? `${giver === 'mercy' ? '🐲' : '🎁'} THIS ONE'S ON THE DRAGON! ${free} LEFT` : isFree ? `FREE SPIN! ${free} LEFT` : 'GOOD LUCK! 🐉');
    if (!isFree) machine.resetSpots();
    renderDisplay();

    // one paid spin can be several plays: a 🔔 gong on the board gives a respin that keeps the spots
    const spots = isFree ? fsSpots : newSpots();
    // ✨ Warm Spot: every fifth one starts with the middle lit (if there's room for what that's worth)
    if (!isFree && powerups.every('warmspot')) {
      const w = powerups.fx('warmspot');
      if (powerups.allow(w.worth * bet, 'warmspot')) {
        spots[3][3] = w.spot;
        machine.orb(new THREE.Vector3(-1.5, 6.5, 0.9), machine.cellPos(3, 3), '#ff8a2a', 0, 700).then(() => {
          machine.setSpot(3, 3, w.spot);
          chime(w.spot);
          noteAt(3, 3, `×${w.spot} ALREADY LIT`, 'good');
        });
        acted('warmspot', { line: `A ×${w.spot} spot, already lit`, from: inRoom(0, 0.75, 0.4) });
      } else spent('warmspot');
    }
    let win = 0;
    let res;
    let n = 0;
    for (let respin = false; ; respin = true) {
      if (respin) await gongRespin();
      ({ res, n } = await play({ bet, isFree, spots, offset: win }));
      win += Math.round(res.total);
      if (freeSpinsFor(res.pearls) || res.extraSpins || !res.respin) break;
    }

    cab.spinning = false;
    // (won on the dragon's own spins: what's left under the day's cap, and no more)
    const dug = win;
    if (hers && win) {
      win = powerups.money(win, giver);
      cardWon += win;
      if (win < dug) {
        addNote(`TODAY'S CARD MONEY: ${money(win)} OF ${money(dug)}`);
        spent(giver);
      }
    }
    if (win) adjust(win);
    // every spin counts, free ones too: XP, the daily challenges, the night's log (a free spin
    // staked nothing, so all it won is profit)
    if (!isFree) later(() => onBet?.(win > bet ? 'win' : win < bet ? 'loss' : 'push', bet, win / bet));
    else later(() => onBet?.(win > 0 ? 'win' : 'loss', bet, win / bet, true));
    if (isFree) freeWin += win;
    setWin(win);
    lastWin = win;
    const x = win / bet;
    let slamMs = 0; // how long the big win has the glass
    if (win) {
      const level = x >= 50 ? 3 : x >= 20 ? 2 : x >= 8 ? 1 : 0;
      setMsg(level >= 2 ? 'MEGA DRAGON WIN!!' : level ? 'BIG WIN!' : `YOU WON ${money(win)}`);
      if (level) {
        // the big win comes up on the reel glass, with fireworks out of the cabinet
        slamMs = 2000 + level * 500;
        slam({ small: ['', 'BIG WIN', 'MEGA WIN', 'DRAGON JACKPOT'][level], big: `+${money(win)}`, em: `${x.toFixed(1)}× YOUR BET`, theme: 'win' }, slamMs);
        machine.celebrate(level, 2600 + level * 1500);
        machine.fireworks(6 + level * 6);
        sound.win(level);
        music?.duck(0.3, 2 + level);
        machine.swoop();
        if (level >= 2) roar();
        if (level >= 3) siren();
      } else {
        dingding(Math.min(10, 2 + n));
        machine.celebrate(0, 900);
        machine.fireworks(Math.min(6, 1 + n));
      }
    } else {
      setMsg(dug ? "TODAY'S CARD MONEY IS ALL PAID OUT" : isFree ? `FREE SPIN · ${free} LEFT` : 'SO CLOSE. SPIN AGAIN!');
      womp();
    }

    // 🔥 flaming pearls → free spins (plus any spins the markers handed out: 🧧 🥠 🧾)
    const fs = freeSpinsFor(res.pearls);
    const extra = res.extraSpins;
    let introDone = null;
    if (fs) {
      await machine.highlight(machine.cellsOf('pearl'));
      if (!isFree) freeBet = bet;
      if (hers) gift += fs + extra;
      if (!isFree) roundWon = win;
      introDone = awardFree(fs + extra, `🔥 ${res.pearls} FLAMING PEARLS 🔥`, isFree);
    } else if (extra && isFree) {
      if (hers) gift += extra;
      free += extra;
      slam({ small: res.envelopes.length ? '🧧 LUCKY MONEY 🧧' : 'THE DRAGON IS GENEROUS', big: `+${extra} SPIN${extra > 1 ? 'S' : ''}`, theme: 'free' }, 1600);
      sound.cash?.();
    } else if (extra) {
      freeBet = bet;
      roundWon = win;
      introDone = awardFree(extra, res.tax?.spins ? '🧾 YOUR TAX REFUND 🧾' : '🥠 THE COOKIE HAS SPOKEN 🥠');
    }
    let started = fs || extra;
    if (!isFree) {
      warmEgg();
      // 🐲 Dragon's Mercy: that's a hundred and fifty in a row with nothing. Even she feels bad
      const m = powerups.fx('mercy');
      dry = m && !started ? dry + 1 : 0;
      if (m && dry >= m.dry) {
        if (powerups.capLeft() > 0) {
          dry = 0;
          started = m.spins;
          freeBet = bet;
          roundWon = 0;
          machine.swoop();
          acted('mercy', { line: `${m.dry} dry spins. ${m.spins} on her`, from: inRoom(-0.6, 3, 0.8) });
          introDone = awardFree(m.spins, '🐲 THE DRAGON FEELS BAD 🐲', false, 0, 'mercy');
        } else spent('mercy');
      }
      save('fr.dragon.dry', String(dry));
      if (!fs && !extra) babyDoubles(win, bet); // (a bonus on the way? Once it's all counted: endFree)
    }
    busy = false;
    // (a big win on the last one has its moment first, then BONUS COMPLETE gets the glass to itself)
    if (isFree && free === 0 && !started) setTimeout(endFree, slamMs ? slamMs + 150 : 700);
    // 🪦 down to nothing, and no free spins coming to save you (a bonus checks once it's over)
    if (!isFree && !started) checkBroke();
    renderDisplay();

    if (free > 0 && introDone) introDone.then(() => setTimeout(() => open && !busy && free > 0 && spin(), 500));
    else if (free > 0) setTimeout(() => open && !busy && free > 0 && spin(), leverTurbo ? 400 : 1100);
    else if (leverHeld && !started) setTimeout(() => leverHeld && open && !busy && spin(), 250);
    else if (autoOn && !started && !inBonus) autoNext(700);
  }
  // AUTO: on to the next one. (🃏 three power-ups on their way up, or in front of you? They go first)
  function autoNext(ms) {
    setTimeout(() => {
      if (!pausing()) return;
      if (powerups.holding()) return autoNext(300);
      spin();
    }, ms);
  }
  const pausing = () => autoOn && open && !(busy || moving || inBonus || free > 0 || epicDone);

  // ---------- one play: drop the grid, run every step, settle the end-of-spin markers ----------
  async function play({ bet, isFree, spots, offset }) {
    const res = playSpin({ bet, spots, free: isFree });
    whoosh();
    await machine.dropOut();
    let pearlsSoFar = 0;
    await machine.dropIn(res.start, (c) => {
      land(c);
      marimba(PENTA[c + (isFree ? 3 : 0)], 0, 0.08);
      const p = res.start[c].filter((s) => s === 'pearl').length;
      if (p) {
        pearlsSoFar += p;
        bell(880 + pearlsSoFar * 220, 0, 0.14);
        if (pearlsSoFar >= 2) {
          machine.kick(0.1);
          if (c < 6) riser(0.6 / machine.speed);
        }
      }
    }, tick);

    let run = 0;
    let n = 0;
    for (const step of res.steps) {
      if (step.type === 'win') {
        n++;
        await Promise.all(step.clusters.map((cl) => machine.explode(cl.cells, SYMBOL_INFO[cl.sym].color)));
        pop(n);
        shatter(n);
        step.clusters.forEach((cl) => {
          floatPop(cl);
          addTally(cl);
        });
        run += step.win;
        setWin(offset + run);
        setMsg(step.clusters.some((cl) => cl.wild) ? '🐉 WILD WIN!' : n > 1 ? `TUMBLE ×${n}! 💥` : 'WIN!');
        let top = 0;
        for (const { c, r, v } of step.spotChanges) {
          machine.setSpot(c, r, v);
          top = Math.max(top, v);
        }
        if (top >= 2) chime(top);
        if (top >= MULT_MAX && !joked) {
          joked = true;
          setTimeout(absurd, 300);
        }
        machine.kick(0.05 + 0.04 * n);
        if (n === 3) slam({ small: 'BOOM!', big: 'TUMBLE ×3', em: '💥 KEEP GOING 💥', theme: 'combo' }, 1100);
        if (n === 5) slam({ small: '🔥 YOU ARE ON A ROLL! 🔥', big: 'TUMBLE ×5', theme: 'combo' }, 1300);
        if (n >= 7 && n % 2 === 1) slam({ small: 'WHAT IS HAPPENING', big: `TUMBLE ×${n}`, theme: 'combo' }, 1300);
        await cats(step.cats);
        await machine.wait(260);
      } else {
        await marker(step);
      }
      cascade(Math.max(1, n));
      await machine.tumble(step, (c) => {
        land(c);
        marimba(PENTA[Math.min(9, c + n)], 0, 0.06);
      });
      await eggs(step);
    }
    await finale(res, offset);
    return { res, n };
  }

  // 🐱 the lucky cats wave after a win
  async function cats(list = []) {
    for (const cat of list) {
      machine.wave(cat.c, cat.r);
      meow();
      if (!cat.to) {
        noteAt(cat.c, cat.r, 'waved at nothing', 'fortune small');
        continue;
      }
      await machine.orb(machine.cellPos(cat.c, cat.r), machine.cellPos(cat.to.c, cat.to.r), '#ffd23f');
      machine.setSpot(cat.to.c, cat.to.r, cat.to.v);
      chime(cat.to.v);
      noteAt(cat.to.c, cat.to.r, `🐾 ×${cat.to.v}`, 'good');
    }
  }

  // the markers that act when the tumbles run dry
  async function marker(step) {
    if (step.type === 'cookie') {
      setMsg('🥠 FORTUNE COOKIE!');
      crunch();
      await machine.explode(step.at, SYMBOL_INFO.cookie.color);
      for (const k of step.cookies) {
        if (k.prize === 'spins') {
          noteAt(k.c, k.r, `+${k.spins} FREE SPINS`, 'good big');
          dingding(6);
        } else if (k.prize === 'spot') {
          machine.setSpot(k.c, k.r, k.v);
          chime(k.v);
          noteAt(k.c, k.r, `×${k.v} SPOT`, 'good');
        } else {
          noteAt(k.c, k.r, `“${FORTUNES[(Math.random() * FORTUNES.length) | 0]}”`, 'fortune');
          womp();
        }
      }
      await machine.wait(step.cookies.some((k) => k.prize === 'dud') ? 1100 : 600);
    } else if (step.type === 'panda') {
      setMsg('🐼 THE PANDA WOKE UP. IT IS GRUMPY.');
      grumble();
      for (const [c, r] of step.at) noteAt(c, r, 'GRRR!', 'big');
      machine.kick(0.2);
      await machine.wait(350);
      let top = 0;
      for (const [i, s] of step.spotChanges.entries()) {
        machine.wait(i * 45).then(() => machine.setSpot(s.c, s.r, s.v));
        top = Math.max(top, s.v);
      }
      await machine.wait(step.spotChanges.length * 45 + 250);
      if (top >= 2) chime(top);
      await machine.explode(step.at, '#ffffff');
    } else if (step.type === 'firecracker') {
      const many = step.chain.length;
      setMsg(many > 1 ? `🧨 CHAIN REACTION ×${many}!` : '🧨 BOOM!');
      await machine.blast(step.chain, step.removed, bang);
      if (many > 1) slam({ small: '🧨 CHAIN REACTION 🧨', big: `×${many} BOOM`, theme: 'combo' }, 1200);
    } else if (step.type === 'kite') {
      const names = step.kites.filter((k) => k.sym).map((k) => SYMBOL_INFO[k.sym].name);
      setMsg(names.length ? `🪁 THE KITE STOLE ALL THE ${names.join(' & ')}!` : '🪁 WHEEEE');
      kiteSwoosh();
      await machine.kiteAway(step.kites.map((k) => ({ ...k, color: k.sym ? SYMBOL_INFO[k.sym].color : '#ffffff' })));
    } else if (step.type === 'moon') {
      setMsg('🌕 FULL MOON!');
      shimmer();
      if (step.target) {
        const to = machine.cellPos(step.target.c, step.target.r);
        await Promise.all(step.from.map(([c, r], i) => machine.orb(machine.cellPos(c, r), to, '#ffe6a0', i * 60)));
        for (const s of step.spotChanges) machine.setSpot(s.c, s.r, s.v);
        chime(step.target.v);
        slam({ small: '🌕 THE MOON GATHERED IT ALL 🌕', big: `×${step.target.v}`, theme: 'combo' }, 1500);
        await machine.wait(500);
      } else {
        for (const [c, r] of step.at) noteAt(c, r, 'the moon just… glows', 'fortune small');
        await machine.wait(400);
      }
      await machine.explode(step.at, '#ffe6a0');
    }
  }

  // 🥚 after every refill: eggs crack, cracked eggs hatch into wilds
  async function eggs(step) {
    for (const e of step.eggs) {
      machine.crack(e.c, e.r);
      crackle();
      noteAt(e.c, e.r, 'CRACK!', 'good');
    }
    if (step.eggs.length) await machine.wait(350);
    for (const h of step.hatch) {
      crackle();
      roar();
      setMsg('🐣 THE EGG HATCHED!');
      slam({ small: '🐣 THE EGG HATCHED 🐣', big: 'WILDS!', theme: 'free' }, 1400);
      await machine.hatch(h);
      await machine.wait(250);
    }
  }

  // the end of a play: 🧧 envelopes pop open, 🧾 the tax man takes his cut
  async function finale(res, offset) {
    if (res.envelopes.length) {
      setMsg('🧧 RED ENVELOPES!');
      for (const e of res.envelopes) {
        noteAt(e.c, e.r, `+${e.spins} SPIN${e.spins > 1 ? 'S' : ''}`, 'good big');
        bell(1320 + e.spins * 220, 0, 0.12);
      }
      await machine.explode(res.envelopes.map((e) => [e.c, e.r]), SYMBOL_INFO.envelope.color);
    }
    const tax = res.tax;
    if (tax) {
      await machine.highlight(tax.cells, '#5ee08f');
      if (tax.amount) {
        kaching();
        setWin(offset + res.total);
        setMsg(`🧾 TAXED ${money(tax.amount)}. REFUND: ${tax.spins} FREE SPIN${tax.spins > 1 ? 'S' : ''}`);
        slam(
          {
            theme: 'receipt',
            small: '🧾 DRAGON TAX RECEIPT 🧾',
            lines: [`WIN ........ ${money(tax.gross)}`, `TAX (10%) .. −${money(tax.amount)}`, `REFUND ..... ${tax.spins} FREE SPIN${tax.spins > 1 ? 'S' : ''}`],
            em: 'Thank you for your contribution.',
          },
          2600,
        );
        addNote(`TAX −${money(tax.amount)}`);
        await machine.wait(1400);
      } else {
        for (const [c, r] of tax.cells) noteAt(c, r, 'Nothing to tax. He looks disappointed.', 'fortune');
        womp();
      }
    }
  }

  // 🔔 the gong rings: same bet, same spots, again
  async function gongRespin() {
    setMsg('🔔 GONG! RESPIN!');
    gong();
    slam({ small: '🔔 THE GONG HAS RUNG 🔔', big: 'RESPIN', em: 'YOUR SPOTS STAY', theme: 'free' }, 1500);
    await machine.ringGongs();
  }

  // who: 'mercy' if they're all on the dragon
  function awardFree(n, reason, retrigger = false, start = 0, who = '') {
    if (!retrigger) {
      later(() => emit('freespins'));
      dry = 0;
      save('fr.dragon.dry', '0');
      cardWon = 0;
      giver = who;
      gift = who ? n : 0;
      // 🎁 Dragon's Gift: a few of her own on top, played last
      if (!who && powerups.has('dragongift')) {
        gift = onHer();
        if (gift) {
          giver = 'dragongift';
          n += gift;
          setTimeout(() => {
            for (let i = 0; i < 3; i++) sound.blip(190 - i * 20, 0.09, 'triangle', 0.12, 0.5 + i * 0.36);
            pet.gift();
            acted('dragongift', { line: `+${gift} free spin${gift > 1 ? 's' : ''}, from the dragon`, from: inRoom(0, 1.2, 2) });
          }, 500);
        } else spent('dragongift');
      }
      fsSpots = newSpots();
      freeWin = 0;
      machine.resetSpots();
      if (start) {
        // SUPER: every spot lights up ×2, in a wave from the middle
        for (const col of fsSpots) col.fill(start);
        fsSpots.forEach((col, c) =>
          col.forEach((v, r) => {
            const d = Math.abs(c - 3) + Math.abs(r - 3);
            setTimeout(() => {
              machine.setSpot(c, r, v);
              if (r === 3) chime(2 + d);
            }, 400 + d * 110);
          }),
        );
      }
    }
    inBonus = true;
    free += n;
    roar();
    machine.setMode(true);
    setMsg(`${free} FREE SPINS!`);
    renderDisplay();
    if (retrigger) {
      return epic({ kicker: reason, title: 'EXTRA SPINS', num: `+${n}`, sub: ['The dragon is NOT done with you.'], button: 'KEEP GOING!', theme: 'retrigger', ms: 2600, medal: 'pearl' });
    }
    return epic(intro(n, reason, start, gift));
  }
  // the FREE SPINS screen (the buy menu has it painted ahead: see openBuy)
  const intro = (n, reason, start = 0, hers = 0) => ({
    kicker: reason,
    title: start ? 'SUPER FREE SPINS' : 'FREE SPINS',
    num: String(n),
    sub: [
      start ? '💎 EVERY SPOT STARTS AT ×2 💎' : '✨ MULTIPLIER SPOTS STICK ALL BONUS ✨',
      hers ? (hers === n ? '🐲 all of them on the dragon 🐲' : `🎁 the last ${hers > 1 ? hers + ' are' : 'one is'} on the dragon 🎁`) : start ? 'and they stick for the whole bonus' : `up to ×${MULT_MAX}`,
    ],
    button: 'START!',
    theme: start ? 'super' : 'base',
    medal: start ? 'sapph' : 'dragon',
  });
  const boughtWhy = (opt) => (opt.start ? '💎 SUPER BONUS BOUGHT 💎' : '💸 BONUS BOUGHT 💸');
  // 🪦 broke at Dragon Rush: the trophies hear about it, like any other table
  function checkBroke() {
    if (getBalance() < 1) later(() => emit('broke'));
  }
  function endFree() {
    closeMenu(); // (you were reading the paytable? the payout goes first)
    inBonus = false;
    machine.setMode(false);
    if (cardWon) acted(giver, { amount: cardWon, line: giver === 'mercy' ? 'The dragon said sorry' : "Won on the dragon's own spins", from: inRoom(0, 1, 1.4) });
    const theirs = freeWin - cardWon;
    if (theirs + roundWon) babyDoubles(theirs + roundWon, freeBet);
    gift = cardWon = roundWon = 0;
    giver = '';
    const x = freeWin / freeBet;
    setMsg(`BONUS PAID ${money(freeWin)}!`);
    renderDisplay();
    const verdict = x >= 100 ? '🐉 LEGENDARY 🐉' : x >= 40 ? '💥 MEGA BONUS 💥' : x >= 10 ? '🔥 NICE BONUS 🔥' : x > 0 ? 'the dragon was sleepy' : 'the dragon ate it all';
    epic({
      kicker: verdict,
      title: 'BONUS COMPLETE',
      countTo: freeWin || 0,
      num: money(0),
      sub: [`${x.toFixed(1)}× your bet`],
      button: 'COLLECT',
      theme: 'summary',
      ms: 6500,
      medal: x >= 10 ? 'ingot' : 'dragon',
    }).then(() => {
      // a monster bonus: the whole sky goes up
      if (x >= 40) {
        machine.fireworks(x >= 100 ? 24 : 14);
        machine.kick(0.4);
      }
      checkBroke();
      // autoplay carries on after the bonus
      if (autoOn) autoNext(800);
    });
  }
  function absurd() {
    roar();
    gong(0.3);
    machine.swoop();
    // (×1 and thirty-eight noughts: too long for one line of glass)
    slam({ small: '🐉 ×1024 DRAGON SPOT 🐉', lines: ['MULTIPLIER', '×10000000000000000000', '0000000000000000000'], theme: 'dragon' }, 2600);
    setTimeout(() => slam({ small: '…the Dragon Tax Office has capped this at', big: `×${MULT_MAX}`, em: 'STILL PRETTY BIG', theme: 'combo' }, 2200), 2700);
  }

  // ---------- the lever: pull to spin, HOLD IT DOWN FOR TURBO ----------
  function leverDown() {
    if (!open || moving) return;
    if (epicDone) return epicDone(); // (a pull says START too)
    leverHeld = true;
    ratchet();
    machine.kick(0.12);
    if (!busy && !inBonus) spin();
    clearTimeout(holdTimer);
    holdTimer = setTimeout(() => {
      if (!leverHeld) return;
      leverTurbo = true;
      applySpeed();
      machine.setLeverTurbo(true);
      renderDisplay();
      turboRev();
      slam({ small: 'HOLDING THE LEVER', big: '⚡ TURBO ⚡', theme: 'combo' }, 900);
      setMsg('⚡ LEVER TURBO! KEEP HOLDING!');
    }, 450);
  }
  function leverUp() {
    clearTimeout(holdTimer);
    if (!leverHeld) return;
    leverHeld = false;
    boing();
    if (leverTurbo) {
      leverTurbo = false;
      applySpeed();
      machine.setLeverTurbo(false);
      renderDisplay();
    }
  }

  // ---------- walking between rooms ----------
  // A proper walk (footsteps, head-bob, a slow slide), or, when you already walked there on the
  // phone's map, a quick whoosh.
  const WALK_STEPS = 6;
  const WALK_GAP = 0.27;
  const QUICK_MS = 550; // (the .quick-move transitions in style.css)
  function walk(then, quick) {
    moving = true;
    document.body.classList.add(quick ? 'quick-move' : 'walking');
    if (quick) noise({ dur: 0.45, f0: 300, f1: 2600, vol: 0.16 });
    else footsteps(WALK_STEPS, WALK_GAP);
    setTimeout(() => {
      document.body.classList.remove('walking', 'quick-move');
      moving = false;
      renderDisplay();
      then?.();
    }, quick ? QUICK_MS : WALK_STEPS * WALK_GAP * 1000);
  }
  const fitHeight = () => view.style.setProperty('--top', `${host.getBoundingClientRect().top + scrollY}px`);
  addEventListener('resize', () => open && fitHeight());
  /** quick: you walked here on the map already, so just whoosh in. False if you can't go now. */
  function show({ quick = false } = {}) {
    if (open || moving) return false;
    open = true;
    tend();
    if (machine.wing) {
      // a wing of the casino (world.js): you walked in through the archway, it's all here already
      renderDisplay();
      view.classList.add('open');
      document.body.classList.add('in-slots');
      onOpen?.();
      machine.resize();
      gong();
      toast('🐉 Welcome to DRAGON RUSH WIN BIG! Take a seat at the machine (F) and spin it!');
      if (free) setTimeout(() => spin(), 800);
      return true;
    }
    fitHeight();
    view3d.reset(); // in through the door again
    machine.start();
    renderDisplay();
    view.classList.add('open');
    document.body.classList.add('in-slots');
    music?.book?.('slots');
    onOpen?.();
    walk(() => {
      machine.resize();
      view3d.reanchor();
      gong();
      dingding(8);
      toast('🐉 Welcome to DRAGON RUSH WIN BIG! Spin it!');
      if (free) setTimeout(() => spin(), 800);
    }, quick);
    return true;
  }
  function hide({ quick = false, force = false } = {}) {
    if (!open || ((busy || moving) && !force)) return false;
    open = false;
    autoOn = false;
    closeMenu();
    if (machine.wing) {
      // walked out to the hall (a spin still going finishes on its own)
      view.classList.remove('open');
      document.body.classList.remove('in-slots');
      onClose?.();
      return true;
    }
    view.classList.remove('open');
    document.body.classList.remove('in-slots');
    music?.book?.(null);
    onClose?.();
    walk(() => machine.stop(), quick);
    return true;
  }

  // 🧪 from the console: casino.dragon.state(), .menu() (BUY BONUS), .buy('normal' | 'super'), .info()
  (window.casino ??= {}).dragon = {
    state: () => ({ open, busy, free, inBonus, autoOn, autoCount, menu, page, bonusScreen: !!epicDone, balance: getBalance() }),
    menu: () => buyPress(),
    buy: (id = 'normal') => buy(id),
    info: () => showPage(page + 1),
    // 🃏 what the cards are counting: cards({ dry: 149, egg: 199 }) and the next spin tips them over
    cards: (set = {}) => {
      if (set.dry >= 0) save('fr.dragon.dry', String((dry = Math.floor(set.dry))));
      if (set.egg >= 0) save('fr.dragon.egg', String((warmth = Math.floor(set.egg)))), tend();
      return { dry, egg: warmth, gift, giver, cardWon, hatched: warmth >= (powerups.fx('egg')?.hatch ?? Infinity) };
    },
  };

  return {
    show,
    hide,
    spin: press,
    isOpen: () => open,
    /** the machine runs (and is drawn in the casino) while you're near its wing */
    wake: () => machine.start(),
    sleep: () => !open && !busy && machine.stop(),
    awake: () => machine.running,
    /** mid-spin (or mid-walk): you can't leave yet */
    busy: () => busy || moving,
    /** a bonus screen's up on the glass, waiting for you to press START or COLLECT */
    asking: () => !!epicDone,
    /** AUTO's on, and it's taking a breath between two spins */
    pausing,
    refresh: renderDisplay,
    shared,
  };
}
