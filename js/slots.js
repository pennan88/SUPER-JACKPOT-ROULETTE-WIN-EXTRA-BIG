// 🐉 DRAGON RUSH WIN BIG — the slots room. DING DING DING.
// 7×7 CLUSTER PAYS with TUMBLES and MULTIPLIER SPOTS up to ×1024, flaming-pearl FREE SPINS
// where the spots stick, a BUY FREE SPINS button, autoplay and turbo.
// The maths lives in rush-math.js (simulated at ~96% return), the 3D grid in slots3d.js.
// Everything the machine tells you is on the machine: the bonus screen, the slams, the buy menu and
// the paytable on the glass in front of the reels; BUY BONUS and this spin's wins on the left-hand
// screen, the logo on the right-hand one.

import { emit } from './events.js';
import { DragonRush3D, SLOT_ROOM, SYMBOL_INFO } from './slots3d.js';
import { immerse } from './room3d.js';
import { sitDown } from './world.js';
import { BUYS, COOKIE_SPINS, MULT_MAX, PAYS, SYMS, TAX_SPINS, freeSpinsFor, isRegular, newGrid, newSpots, playSpin } from './rush-math.js';

const BETS = [10, 20, 50, 100, 200, 500, 1000, 2000, 5000];

// ✨ what the special markers do (for the paytable)
const MARKERS = [
  ['envelope', `Free spins only. Every one left on the board at the end = <b>+1, +2 or +3 FREE SPINS</b>.`],
  ['cookie', `When the tumbles stop it cracks open: <b>+${COOKIE_SPINS} FREE SPINS</b>, a <b>×2 spot</b>, or a fortune. The fortune is free.`],
  ['gong', `Base game. On the board at the end = a free <b>RESPIN</b> that keeps your multiplier spots.`],
  ['firecracker', `When the tumbles stop: <b>BOOM</b>. Clears the 3×3 around it. Nearby firecrackers join in.`],
  ['egg', `Cracks on the next tumble, <b>hatches</b> on the one after into a ✚ of baby dragon WILDS.`],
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
    <div class="dr-layout">
      <aside class="dr-left">
        <button type="button" class="dr-buy"><small>💸 BUY 💸</small>BONUS<b>FROM $0</b></button>
        <div class="dr-fs"><small>FREE SPINS LEFT</small><b>0</b><em>WIN $0</em></div>
        <div class="dr-wins"><small>🏆 THIS SPIN</small><ol class="dr-tally" aria-label="Wins this spin"></ol></div>
      </aside>
      <div class="dr-slot"></div>
      <aside class="dr-right">
        <h2 class="dr-logo" aria-label="Dragon Rush Win Big"><span class="l1">DRAGON</span><span class="l2">RUSH</span><span class="l3">WIN BIG</span></h2>
        <div class="dr-feature">🐉 CLUSTERS OF <b>5+</b> PAY<br>✨ SPOTS GROW TO <b>×1024</b><br>🔥 3+ PEARLS = <b>FREE SPINS</b><br>🧨 10 MARKERS THAT <b>DO STUFF</b></div>
        <p class="dr-hint">ⓘ on the deck:<br>the paytable, on the glass</p>
      </aside>
      <footer class="dr-bar">
        <button type="button" class="dr-info" aria-label="Paytable and rules">i</button>
        <div class="dr-stat dr-cb"><span>CREDIT</span><b class="dr-credit">$0</b></div>
        <div class="dr-stat dr-bb"><span>BET</span><b class="dr-bet">$0</b></div>
        <div class="dr-winbox"><span class="dr-msg">PLACE YOUR BETS!</span><b class="dr-win">WIN $0</b></div>
        <div class="dr-spinwrap">
          <button type="button" class="dr-round dr-minus" aria-label="Lower bet">−</button>
          <button type="button" class="dr-spin" aria-label="Spin">
            <svg viewBox="0 0 64 64" aria-hidden="true"><path d="M32 10a22 22 0 0 1 20.8 14.8H46l9 11 9-11h-6.2A28 28 0 0 0 32 4zM32 54a22 22 0 0 1-20.8-14.8H18l-9-11-9 11h6.2A28 28 0 0 0 32 60z"/></svg>
          </button>
          <button type="button" class="dr-round dr-plus" aria-label="Raise bet">+</button>
        </div>
        <div class="dr-toggles">
          <button type="button" class="dr-auto">AUTO</button>
          <button type="button" class="dr-turbo">⚡ TURBO</button>
          <button type="button" class="dr-buyd">💸 BUY BONUS</button>
        </div>
      </footer>
    </div>`;
  host.appendChild(view);

  const $$ = (s) => view.querySelector(s);
  const spinBtn = $$('.dr-spin');
  const tally = $$('.dr-tally');
  const buyBtn = $$('.dr-buy');
  const buyDeck = $$('.dr-buyd'); // (the same, under your hands on the deck)
  const autoBtn = $$('.dr-auto');
  const turboBtn = $$('.dr-turbo');
  const msg = $$('.dr-msg');

  // (free: a camera you walk with, and the game's view is your eyes on the stool, not one framed round the 2D layout)
  const machine = new DragonRush3D($$('.dr-canvas'), {
    slotEl: $$('.dr-slot'),
    free: true,
    onLeverDown: () => leverDown(),
    onLeverUp: () => leverUp(),
    onScreenTap: () => epicDone?.(),
    onMenuTap: (b) => menuTap(b),
  });
  machine.setGrid(newGrid().map((col) => col.map((s) => (isRegular(s) ? s : 'jade'))));
  // the FREE SPINS screens you can buy, painted long before you do (a big picture: not on the click)
  setTimeout(() => machine.prepareEpics(BUYS.map((b) => intro(b.spins, boughtWhy(b), b.start))), 5000);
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
    panels: [
      // the console set into the button deck: there once you're sat down
      { sel: '.dr-bar', at: R.deck.at, world: true, width: R.deck.width, px: 1180, tilt: R.deck.tilt, stand: false, seated: true, glow: 0xffc83d },
      // the side screens on the cabinet's cheeks, turned to your stool
      { sel: '.dr-left', at: R.left.at, world: true, width: R.left.width, px: 230, tilt: 0.04, stand: false, glow: 0xff5aa0 },
      { sel: '.dr-right', at: R.right.at, world: true, width: R.right.width, px: 260, tilt: 0.04, stand: false, glow: 0xff5aa0 },
    ],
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
    if (menu === 'buy') return [['Click', 'a bonus on the glass to buy it'], ['Click', '✕ NOT TODAY: put it away'], ['Space', 'put it away and spin']];
    if (menu === 'pay') return [['Click / ⓘ', 'the glass: next page'], ['Click', 'the ✕: put it away'], ['Space', 'put it away and spin']];
    if (free > 0 || inBonus) return [['Wait', `free spins play themselves (${free} left)`], ['Mouse', 'look round the cabinet']];
    return [
      ['Space', autoOn ? 'spin (AUTO is on: click AUTO to stop)' : 'spin'],
      ['Click', 'SPIN · − + bet · AUTO · TURBO · ⓘ on the deck'],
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

  // each symbol on the side screens (emoji: no second renderer drawing pictures of the 3D ones)
  const icon = (id) => `<i class="dr-ico" title="${SYMBOL_INFO[id].name}">${SYMBOL_INFO[id].emoji}</i>`;
  // the paytable, a page at a time, big on the reel glass (ⓘ on the deck, or a tap on the glass, turns the page)
  const SIZES = [5, 8, 10, 12, 15];
  const PAGES = [
    {
      type: 'pays',
      title: 'PAYS × YOUR BET',
      sizes: SIZES.map((n) => (n === 15 ? '15+' : String(n))),
      rows: [...SYMS].reverse().map((id) => ({ emoji: SYMBOL_INFO[id].emoji, pays: SIZES.map((n) => PAYS[id][n - 5]) })),
      foot: `${SYMBOL_INFO.pearl.emoji} <b>3 / 4 / 5 / 6 / 7+</b> anywhere = <b>10 / 12 / 15 / 20 / 30 FREE SPINS</b>`,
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
      title: '✨ MARKERS ✨',
      items: MARKERS.slice(i, i + 3).map(([id, text]) => ({ emoji: SYMBOL_INFO[id].emoji, name: SYMBOL_INFO[id].name, text })),
    })),
  ];
  // ---------- 📋 the glass: the buy menu and the paytable come up big in front of the reels ----------
  function showPage(n) {
    page = n % (PAGES.length + 1);
    if (!page) return closeMenu();
    menu = 'pay';
    buyDeck.classList.remove('on');
    machine.showMenu({ kind: 'pay', n: page, of: PAGES.length, page: PAGES[page - 1] });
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
    paintBuyMenu();
    buyDeck.classList.add('on');
    // (and the FREE SPINS screen for each, while you choose)
    machine.prepareEpics(BUYS.map((b) => intro(b.spins, boughtWhy(b), b.start)));
  }
  function closeMenu() {
    if (!menu) return;
    menu = null;
    page = 0;
    buyKey = '';
    buyDeck.classList.remove('on');
    machine.hideMenu();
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

  function renderDisplay() {
    const bal = getBalance();
    if (!busy && !free) while (betIdx > 0 && BETS[betIdx] > bal) betIdx--;
    $$('.dr-credit').textContent = money(bal);
    $$('.dr-bet').textContent = money(inBonus ? freeBet : BETS[betIdx]);
    // (while the bonus screen's up, SPIN is its START button)
    spinBtn.disabled = !epicDone && (busy || moving || free > 0 || (!inBonus && bal < BETS[betIdx]));
    view.classList.toggle('epic', !!epicDone);
    view.classList.toggle('busy', busy);
    view.classList.toggle('freespins', inBonus);
    $$('.dr-fs b').textContent = free;
    $$('.dr-fs em').textContent = `WIN ${money(freeWin)}`;
    buyBtn.querySelector('b').textContent = `FROM ${money(BUYS[0].cost * BETS[betIdx])}`;
    buyBtn.disabled = buyDeck.disabled = busy || inBonus || moving;
    if (menu === 'buy') {
      if (buyBtn.disabled) closeMenu();
      else paintBuyMenu();
    }
    autoBtn.textContent = autoOn ? `STOP (${autoCount})` : 'AUTO';
    autoBtn.classList.toggle('on', autoOn);
    turboBtn.classList.toggle('on', turbo);
    $$('.dr-minus').disabled = $$('.dr-plus').disabled = busy || inBonus;
  }
  const setMsg = (t) => (msg.textContent = t);
  const winEl = $$('.dr-win');
  let winRaf = 0;
  function setWin(target) {
    // a tumble chain calls this every step: one count-up at a time, not one per step
    cancelAnimationFrame(winRaf);
    const from = shownWin;
    shownWin = target;
    if (!target) {
      winEl.textContent = 'WIN $0';
      return;
    }
    const t0 = performance.now();
    (function count(now) {
      const u = Math.min((now - t0) / 450, 1);
      winEl.textContent = `WIN ${money(from + (target - from) * u)}`;
      if (u < 1) winRaf = requestAnimationFrame(count);
    })(t0);
  }

  // ---------- buttons ----------
  const bump = (f) => sound.blip(f, 0.06, 'square', 0.06);
  $$('.dr-minus').addEventListener('click', () => {
    if (busy || inBonus) return;
    betIdx = Math.max(0, betIdx - 1);
    bump(700);
    renderDisplay();
  });
  $$('.dr-plus').addEventListener('click', () => {
    if (busy || inBonus) return;
    if (betIdx < BETS.length - 1 && BETS[betIdx + 1] <= getBalance()) betIdx++;
    else toast('That is all the dragon will let you bet right now. 🐉');
    bump(900);
    renderDisplay();
  });
  // (while the bonus screen's up on the glass, SPIN is its START button)
  const press = () => (epicDone ? epicDone() : spin());
  spinBtn.addEventListener('click', press);
  autoBtn.addEventListener('click', () => {
    if (autoOn) {
      autoOn = false;
      toast(`Autoplay stopped after ${autoCount} spins.`);
    } else {
      autoOn = true;
      autoCount = 0;
      toast('🤖 AUTOPLAY: until you stop it or the money runs out. Sit back and let the dragon cook.');
      if (!busy && !inBonus) spin();
    }
    renderDisplay();
  });
  turboBtn.addEventListener('click', () => {
    turbo = !turbo;
    applySpeed();
    save('fr.turbo', turbo ? '1' : '0');
    sound.blip(turbo ? 1400 : 600, 0.1, 'square', 0.07);
    toast(turbo ? '⚡ TURBO! Gravity doubled. Physics has left the chat.' : 'Turbo off. Gravity restored.');
    renderDisplay();
  });
  // 💸 BUY BONUS: the menu comes up on the reel glass, right in front of you (again: put away)
  const buyPress = () => {
    if (busy || inBonus || moving) return;
    if (menu === 'buy') {
      closeMenu();
      bump(600);
      return;
    }
    renderDisplay();
    openBuy();
    sound.blip(700, 0.08, 'square', 0.06);
  };
  buyBtn.addEventListener('click', buyPress);
  buyDeck.addEventListener('click', buyPress);
  function buy(id) {
    const opt = BUYS.find((b) => b.id === id);
    const bet = BETS[betIdx];
    const cost = opt.cost * bet;
    if (busy || inBonus || moving) return;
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
  // ⓘ the paytable, a page at a time (not over the reels while they're going)
  $$('.dr-info').addEventListener('click', () => {
    if (busy || epicDone) return bump(300);
    showPage(page + 1);
    bump(page ? 1000 : 600);
  });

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
  function epic({ kicker = '', title, num = '', countTo = 0, sub = [], button = 'START!', theme = '', ms = 5200, medal = '🐉' }) {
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
            machine.setEpicNum(money(countTo * (1 - Math.pow(1 - u, 3))), theme);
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
  function addTally(cl) {
    const li = document.createElement('li');
    li.innerHTML = `<span>${cl.cells.length}</span>${icon(cl.sym)}${cl.mult > 1 ? `<em>×${cl.mult}</em>` : ''}<b>${money(cl.win)}</b>`;
    tally.prepend(li);
    while (tally.children.length > 6) tally.lastChild.remove();
  }
  function addNote(html) {
    const li = document.createElement('li');
    li.className = 'note';
    li.innerHTML = html;
    tally.prepend(li);
    while (tally.children.length > 6) tally.lastChild.remove();
  }
  // theme: '' | good | big | fortune (a slip of paper) | small (a quiet one)
  const noteAt = (c, r, text, theme = '') => machine.pop([[c, r]], { text, theme });

  // What the casino hears about (XP, the challenges, the trophies, the night's log) is told in a
  // moment of its own, not in the middle of a frame of falling symbols
  const later = (fn) => setTimeout(fn, 0);

  // ---------- the spin ----------
  async function spin() {
    if (busy || !open || moving) return;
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
    if (autoOn && !isFree) autoCount++;
    if (isFree) free--;
    else adjust(-bet);
    tally.innerHTML = '';
    setWin(0);
    setMsg(isFree ? `FREE SPIN! ${free} LEFT` : 'GOOD LUCK! 🐉');
    if (!isFree) machine.resetSpots();
    renderDisplay();

    // one paid spin can be several plays: a 🔔 gong on the board gives a respin that keeps the spots
    const spots = isFree ? fsSpots : newSpots();
    let win = 0;
    let res;
    let n = 0;
    for (let respin = false; ; respin = true) {
      if (respin) await gongRespin();
      ({ res, n } = await play({ bet, isFree, spots, offset: win }));
      win += Math.round(res.total);
      if (freeSpinsFor(res.pearls) || res.extraSpins || !res.respin) break;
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
    if (win) {
      const level = x >= 50 ? 3 : x >= 20 ? 2 : x >= 8 ? 1 : 0;
      setMsg(level >= 2 ? 'MEGA DRAGON WIN!!' : level ? 'BIG WIN!' : `YOU WON ${money(win)}`);
      if (level) {
        // the big win comes up on the reel glass, with fireworks out of the cabinet
        slam({ small: ['', 'BIG WIN', 'MEGA WIN', 'DRAGON JACKPOT'][level], big: `+${money(win)}`, em: `${x.toFixed(1)}× YOUR BET`, theme: 'win' }, 2000 + level * 500);
        machine.fireworks(6 + level * 6);
        sound.win(level);
        music?.duck(0.3, 2 + level);
        machine.swoop();
        if (level >= 2) roar();
        if (level >= 3) siren();
      } else {
        dingding(Math.min(10, 2 + n));
        machine.fireworks(Math.min(6, 1 + n));
      }
    } else {
      setMsg(isFree ? `FREE SPIN · ${free} LEFT` : 'SO CLOSE. SPIN AGAIN!');
      womp();
    }

    // 🔥 flaming pearls → free spins (plus any spins the markers handed out: 🧧 🥠 🧾)
    const fs = freeSpinsFor(res.pearls);
    const extra = res.extraSpins;
    let introDone = null;
    if (fs) {
      await machine.highlight(machine.cellsOf('pearl'));
      if (!isFree) freeBet = bet;
      introDone = awardFree(fs + extra, `🔥 ${res.pearls} FLAMING PEARLS 🔥`, isFree);
    } else if (extra && isFree) {
      free += extra;
      slam({ small: res.envelopes.length ? '🧧 LUCKY MONEY 🧧' : 'THE DRAGON IS GENEROUS', big: `+${extra} SPIN${extra > 1 ? 'S' : ''}`, theme: 'free' }, 1600);
      sound.cash?.();
    } else if (extra) {
      freeBet = bet;
      introDone = awardFree(extra, res.tax?.spins ? '🧾 YOUR TAX REFUND 🧾' : '🥠 THE COOKIE HAS SPOKEN 🥠');
    }
    const started = fs || extra;
    busy = false;
    if (isFree && free === 0 && !started) setTimeout(endFree, 700);
    // 🪦 down to nothing, and no free spins coming to save you (a bonus checks once it's over)
    if (!isFree && !started) checkBroke();
    renderDisplay();

    if (free > 0 && introDone) introDone.then(() => setTimeout(() => open && !busy && free > 0 && spin(), 500));
    else if (free > 0) setTimeout(() => open && !busy && free > 0 && spin(), leverTurbo ? 400 : 1100);
    else if (leverHeld && !started) setTimeout(() => leverHeld && open && !busy && spin(), 250);
    else if (autoOn && !started && !inBonus) setTimeout(() => autoOn && open && !busy && !inBonus && spin(), 700);
  }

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
      for (const [c, r] of step.at) noteAt(c, r, '😤', 'big');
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
        addNote(`🧾 TAX <b>−${money(tax.amount)}</b>`);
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

  function awardFree(n, reason, retrigger = false, start = 0) {
    if (!retrigger) {
      later(() => emit('freespins'));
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
      return epic({ kicker: reason, title: 'EXTRA SPINS', num: `+${n}`, sub: ['The dragon is NOT done with you.'], button: 'KEEP GOING!', theme: 'retrigger', ms: 2600, medal: '🔥' });
    }
    return epic(intro(n, reason, start));
  }
  // the FREE SPINS screen (the buy menu has it painted ahead: see openBuy)
  const intro = (n, reason, start = 0) => ({
    kicker: reason,
    title: start ? 'SUPER FREE SPINS' : 'FREE SPINS',
    num: String(n),
    sub: start ? ['💎 EVERY SPOT STARTS AT ×2 💎', 'and they stick for the whole bonus'] : ['✨ MULTIPLIER SPOTS STICK ALL BONUS ✨', `up to ×${MULT_MAX}`],
    button: 'START!',
    theme: start ? 'super' : 'base',
    medal: start ? '💎' : '🐉',
  });
  const boughtWhy = (opt) => (opt.start ? '💎 SUPER BONUS BOUGHT 💎' : '💸 BONUS BOUGHT 💸');
  // 🪦 broke at Dragon Rush: the trophies hear about it, like any other table
  function checkBroke() {
    if (getBalance() < 1) later(() => emit('broke'));
  }
  function endFree() {
    inBonus = false;
    machine.setMode(false);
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
      medal: x >= 10 ? '💰' : '🐉',
    }).then(() => {
      // a monster bonus: the whole sky goes up
      if (x >= 40) {
        machine.fireworks(x >= 100 ? 24 : 14);
        machine.kick(0.4);
      }
      checkBroke();
      // autoplay carries on after the bonus
      if (autoOn) setTimeout(() => autoOn && open && !busy && !inBonus && spin(), 800);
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
      view.classList.add('lever-turbo');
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
      view.classList.remove('lever-turbo');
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
    if (machine.wing) {
      // a wing of the casino (world.js): you walked in through the archway, it's all here already
      renderDisplay();
      view.classList.add('open');
      document.body.classList.add('in-slots');
      music?.setSong?.('slots');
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
    music?.setSong?.('slots');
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
      music?.setSong?.('lobby');
      onClose?.();
      return true;
    }
    view.classList.remove('open');
    document.body.classList.remove('in-slots');
    music?.setSong?.('lobby');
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
    refresh: renderDisplay,
    shared,
  };
}
