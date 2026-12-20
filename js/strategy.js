// 🔁 THE MARTINGALE BUTTON: doubles your bet after every loss until the heat death of the universe
// (or the $50,000 table max, whichever comes first, and we know which one comes first).
// 📚 THE STRATEGY SHELF: dumb systems from the store that change what the button does.
// The maths up top is pure (scripts/check-strategy.mjs runs it in node); the button, its AUTO
// switch and the heat-death meter are further down.

import { on } from './events.js';

export const TABLE_MAX = 50000;
const AUTO_GAP = 2000; // ms between the system's chips landing and the next auto spin

const money = (n) => '$' + Math.round(n).toLocaleString('en-US');

// ---------- 🧮 the maths ----------
export const total = (bets) => [...bets.values()].reduce((a, b) => a + b, 0);
const scale = (bets, k) => new Map([...bets].map(([key, amt]) => [key, amt * k]));
const losses = (step) => Math.max(0, step);
const fib = (n) => {
  let [a, b] = [1, 1];
  while (n-- > 0) [a, b] = [b, a + b];
  return a; // 1, 1, 2, 3, 5, 8…
};

/** step: spins lost in a row (> 0) or won in a row (< 0). A push changes nothing. */
export const nextStep = (step, net) => (net < 0 ? Math.max(step, 0) + 1 : net > 0 ? Math.min(step, 0) - 1 : step);

/** Every system: (the bets you started with, step) => the bets for the next spin. Keys are store item ids. */
export const SYSTEMS = {
  martingale: { emoji: '🔁', name: 'Martingale', bets: (base, step) => scale(base, 2 ** losses(step)) },
  reverse: { emoji: '🔃', name: 'Reverse Martingale', bets: (base, step) => scale(base, 2 ** Math.max(0, -step)) },
  // red. always red. (doubled when it isn't red, which is how Dave lost the car)
  davesystem: { emoji: '🍺', name: "Dave's System", bets: (base, step) => new Map([['red', total(base) * 2 ** losses(step)]]) },
  grandma: {
    emoji: '🎂',
    name: "Grandma's Birthday",
    bets: (base, step) => {
      const each = Math.max(1, Math.round(total(base) / 3)) * 2 ** losses(step);
      return new Map([6, 19, 33].map((n) => ['n' + n, each]));
    },
  },
  // your uncle skips the "go back two after a win" part. he says it's cleaner.
  fibonacci: { emoji: '🐚', name: 'Fibonacci', bets: (base, step) => scale(base, fib(losses(step))) },
};

/** Why the next step can't be played ('max' | 'broke' | 'min'), or null if it can. */
export function stopReason(stake, balance, min = 0) {
  if (stake > TABLE_MAX) return 'max';
  if (stake > balance) return 'broke';
  if (stake < min) return 'min';
  return null;
}

/** How many losing spins in a row your money survives, playing this system on from this step. Not
 *  every system doubles: Fibonacci climbs slower, Reverse drops back to the base after a loss,
 *  Grandma splits it three ways. So we just play the losses out (up to `cap`, then we stop counting). */
export function stepsToBroke(money, base, sys = SYSTEMS.martingale, step = 0, cap = 99) {
  let n = 0;
  while (n < cap) {
    const stake = total(sys.bets(base, step));
    if (!(stake > 0) || stake > money) break;
    money -= stake;
    n++;
    step = nextStep(step, -1);
  }
  return n;
}

/** The real chance something on the felt wins: the numbers covered, out of 37. */
export const chance = (bets, covers) => new Set([...bets.keys()].flatMap(covers)).size / 37;

// ---------- 🔁 the button ----------
/**
 * @param placeBet(key, amount, record, delay)  main.js's own, the way Rebet uses it
 * @param spin()       press SPIN
 * @param getBets()    what's on the felt right now (a Map)
 * @param getLast()    the last spin's bets (a Map, or null)
 * @param busy()       the ball is rolling or a WIN / YOU DIED screen is up: wait for it
 * @param idle()       tableIdle(): false once you've walked off (phone, a dialog, another room)
 * @param minBet()     the high-roller / whale minimum
 * @param covers(key)  the numbers a bet covers
 * @param system()     the strategy you've equipped (a SYSTEMS key; nothing means plain Martingale)
 */
export function createMartingale({ placeBet, spin, getBets, getLast, getBalance, busy, idle, minBet, covers, system, toast, sound }) {
  const btn = document.getElementById('mgBtn');
  const autoBtn = document.getElementById('mgAutoBtn');
  const meter = document.getElementById('mgMeter');
  let base = null; // the bets it started from; null means it's off
  let step = 0;
  let queued = null; // the next bets, waiting for the table to go quiet
  let auto = false;
  let spinAt = 0;
  const sys = () => SYSTEMS[system()] || SYSTEMS.martingale;

  const WHY = {
    max: () => `🕴️ The pit boss: "Nice try, Martingale." The next step is over the ${money(TABLE_MAX)} table max.`,
    broke: (stake) => `🔁 The next step is ${money(stake)}. You have ${money(getBalance())}. The heat death of your wallet came first.`,
    min: (stake) => `🔁 ${money(stake)} is under this table's ${money(minBet())} minimum. The system doesn't do minimums.`,
  };

  function start() {
    const from = getBets().size ? getBets() : getLast();
    if (!from?.size) return toast('🔁 Place a bet first. The system needs something to double.');
    if (total(from) < minBet()) return toast(WHY.min(total(from)));
    base = new Map(from);
    step = 0;
    // an empty table: the system lays its own first bet
    if (!getBets().size) queued = sys().bets(base, 0);
    [392, 523, 784].forEach((f, i) => sound.blip(f, 0.12, 'square', 0.06, i * 0.08));
    toast(`${sys().emoji} ${sys().name} engaged. Base bet ${money(total(base))}. What could possibly go wrong?`);
    render();
  }

  function stop(msg) {
    if (!base) return;
    base = queued = null;
    auto = false;
    if (msg) toast(msg);
    [523, 392, 262].forEach((f, i) => sound.blip(f, 0.2, 'triangle', 0.08, i * 0.14)); // wah wah wahhh
    render();
  }

  // every roulette result: the system decides what goes down next
  on('spin', ({ game, net }) => {
    if (game !== 'roulette' || !base) return;
    step = nextStep(step, net);
    queued = sys().bets(base, step);
  });
  on('grandma', () => {
    if (!base) return;
    stop();
    // after her own speech, not over it
    setTimeout(() => toast('👵 Grandma unplugged it. "Systems are for washing machines, dear."'), 2800);
  });

  // the system's hands: place the next bets once the table is quiet, and spin if AUTO is on
  setInterval(() => {
    render();
    if (!base) return;
    if (document.hidden) return stop('🙈 You looked away and the system switched itself off. Coward.');
    if (busy()) return;
    if (!idle()) return stop('📱 You walked off mid-system. 🔁 Off. The universe gets to live.');
    if (queued) {
      if (getBets().size) return stop('🔁 You touched the chips! The system is ruined. (It was always ruined.)');
      const stake = total(queued);
      const why = stopReason(stake, getBalance(), minBet());
      if (why) return stop(WHY[why](stake));
      [...queued].forEach(([key, amt], i) => placeBet(key, amt, true, i * 90));
      queued = null;
      spinAt = Date.now() + AUTO_GAP;
    } else if (auto && getBets().size && Date.now() >= spinAt) {
      spinAt = Date.now() + AUTO_GAP; // a refused spin retries now and then, not every tick
      spin();
    }
  }, 300);

  let drawn = '';
  function render() {
    const s = sys();
    let html = '';
    let doom = false;
    if (base) {
      const next = queued || (getBets().size ? getBets() : s.bets(base, step));
      // (what's on the felt is still yours till the ball says otherwise)
      const left = stepsToBroke(getBalance() + total(getBets()), base, s, step);
      doom = left < 2;
      html = `🌌 <b>Heat-death meter</b> · next <b>${money(total(next))}</b> · <b>${left >= 99 ? '99+' : left}</b> loss${left === 1 ? '' : 'es'} from broke · <b>${(chance(next, covers) * 100).toFixed(1)}%</b> it works`;
    }
    const key = [s.name, !!base, auto, html].join('|');
    if (key === drawn) return;
    drawn = key;
    btn.textContent = `${s.emoji} ${s.name}`;
    btn.classList.toggle('on', !!base);
    btn.setAttribute('aria-pressed', String(!!base));
    autoBtn.hidden = !base;
    autoBtn.classList.toggle('on', auto);
    autoBtn.setAttribute('aria-pressed', String(auto));
    meter.hidden = !base;
    meter.classList.toggle('doom', doom);
    meter.innerHTML = html;
  }

  btn.addEventListener('click', () => (base ? stop('🔁 Off. The universe thanks you.') : start()));
  autoBtn.addEventListener('click', () => {
    auto = !auto;
    spinAt = Date.now() + 600;
    sound.blip(auto ? 1100 : 600, 0.06, 'triangle', 0.08);
    render();
  });
}
