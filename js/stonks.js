// 📉 $YOU ON THE FAKE STOCK EXCHANGE: a ticker under the top bar (your balance, Dave's debt and a few
// stocks nobody should buy), and the 📉 Stonks app on your phone: a chart of every spin, your
// all-time high (it rings the opening bell), and 🏆 THE LEADERBOARD OF SHAME, your 10 biggest
// single-spin losses. Lose half of what you had in the last 10 spins and the circuit breaker trips:
// TRADING HALTED. On you. Personally. For 3 seconds. It goes up on the LED board by your wheel
// (props3d.js), the one that runs the ticker all night.

import { on, emit } from './events.js';
import { MAX_POINTS, CRASH_WINDOW, pctChange, addPoint, crash, rankShame, chartLine } from './stonks-math.js';

const money = (n) => '$' + Math.round(n).toLocaleString('en-US');
const price = (n) => (n >= 100 ? money(n) : '$' + n.toFixed(2));
const pct = (p) => `${p >= 0 ? '▲' : '▼'}${Math.abs(p).toFixed(1)}%`;
const DRUNK = [['😐', 'sober'], ['🙂', 'tipsy'], ['😵‍💫', 'buzzed'], ['🥴', 'drunk'], ['🤪', 'wasted']]; // booze.level() 0..4
const GAMES = { slots: '🐉 Dragon Rush', blackjack: '🃏 Blackjack' };
const HALT_MS = 3000;

// ---------- 🗑️ stocks nobody should buy (they drift a few % every time the ticker updates) ----------
const JUNK = [
  { sym: 'GRANDMA HOLDINGS', px: 500, note: '🍪' },
  { sym: 'CONE', px: 12, note: 'traffic cone futures' },
  { sym: 'WAITR', px: 3, note: 'never stops' },
  { sym: 'SHRMP', px: 1.5, note: '🦐' },
  { sym: 'DAVECOIN', px: 0.04, note: '' },
  { sym: 'HOUSE', px: 9999, note: 'always wins', up: true },
  { sym: 'CLUB', px: 1000, note: 'Club Jackpot · buy it in 🏛️ The House' },
];

/**
 * @param bar        the top bar (the ticker runs along its bottom edge)
 * @param phone      () => the phone (to open the app, and redraw it)
 * @param getBalance () => chips (roulette's spin event brings its own balance)
 * @param canHalt    () => bool, the circuit breaker may trip now (not mid-spin, not with ALL IN armed)
 * @param board      the LED board at the wheel end of your table (props3d.js): the ticker, and the halt
 */
export function createStonks({ bar, store, sound, toast, booze, dave, gf, wallet, levels, phone, getBalance, canHalt, board = null }) {
  const data = { pts: [], ath: 0, shame: [], ...store.get('fr.stonks', {}) };
  if (!data.pts.length) data.pts = [getBalance()];
  data.ath = Math.max(data.ath, ...data.pts);
  const save = () => store.set('fr.stonks', data);
  const last = () => data.pts[data.pts.length - 1];

  // ---------- 📈 every spin, from any game ----------
  on('spin', (e) => {
    const bal = e.balance ?? getBalance();
    data.pts = addPoint(data.pts, bal);
    if (bal > data.ath) {
      data.ath = bal;
      bell();
      emit('ath', { amount: bal });
    }
    if (e.net < 0) {
      const had = data.shame.length;
      const labels = e.labels || [GAMES[e.game] || e.game];
      const { list, rank } = rankShame(data.shame, {
        loss: -e.net,
        bets: labels.slice(0, 3).join(', ') + (labels.length > 3 ? ` +${labels.length - 3} more` : ''),
        drunk: e.drunk ?? booze.level(),
        dave: e.game === 'roulette' && dave.here(), // he only watches the roulette table (from on top of it)
      });
      data.shame = list;
      if (rank === 1 && had) emit('shame', { loss: -e.net });
    }
    save();
    const c = crash(data.pts);
    if (c) queueCrash(c.pct);
    paint();
    phone()?.refresh('stonks');
  });

  // the opening bell, rung for a new all-time high (after the win fanfare)
  function bell() {
    for (let i = 0; i < 6; i++) {
      sound.blip(1760, 0.3, 'sine', 0.08, 1 + i * 0.11);
      sound.blip(2637, 0.2, 'sine', 0.04, 1 + i * 0.11);
    }
  }

  // ---------- 🚨 the circuit breaker ----------
  let halted = false;
  let pending = 0;
  function queueCrash(p) {
    pending = Math.max(pending, p);
    tryCrash();
  }
  // it waits for the ball to stop, YOU DIED to fade and ALL IN to be disarmed
  function tryCrash() {
    if (!pending) return;
    if (halted || !canHalt()) return void setTimeout(tryCrash, 400);
    const p = pending;
    pending = 0;
    playCrash(p);
  }

  function playCrash(p) {
    halted = true;
    document.body.classList.add('trading-halted');
    // a falling whistle… then the boom
    for (let i = 0; i < 18; i++) sound.blip(1900 * 0.92 ** i, 0.08, 'sine', 0.07, i * 0.055);
    sound.boom(0.8, 1);
    sound.blip(55, 1.4, 'sawtooth', 0.1, 1);
    // up on the board by the wheel, blinking red, and the ticker stops dead to say so
    board?.show('halt', { top: '⚠️ CIRCUIT BREAKER', big: 'TRADING HALTED', sub: `$YOU ▼${p}% · the exchange needs a minute (3 seconds)`, color: '#ff3b4a', bg: '#1c0105', flash: true }, 9, HALT_MS);
    board?.say(`⚠️ CIRCUIT BREAKER · ALL TRADING IN $YOU IS SUSPENDED · ▼${p}% · PLEASE REMAIN CALM · THE EXCHANGE NEEDS A MINUTE (3 SECONDS) · SO DO YOU`, HALT_MS + 1500, '#ff4d5e');
    toast?.(`📉 TRADING HALTED. $YOU ▼${p}%. The circuit breaker needs 3 seconds. So do you.`);
    emit('crash', { pct: p });
    setTimeout(() => {
      halted = false;
      document.body.classList.remove('trading-halted');
    }, HALT_MS);
  }
  // (still polite: it waits for a spin or ALL IN to finish)
  (window.casino ??= {}).crash = () => queueCrash(66);

  // ---------- 📟 the ticker ----------
  const strip = document.createElement('div');
  strip.className = 'stk-ticker';
  strip.title = 'Tap for 📉 Stonks';
  strip.innerHTML = '<div class="stk-track"></div>';
  bar.append(strip);
  strip.addEventListener('click', () => phone()?.open('stonks'));

  const item = (html, dir = 0) => `<span class="stk-i${dir > 0 ? ' up' : dir < 0 ? ' down' : ''}">${html}</span>`;
  function paint() {
    for (const j of JUNK) {
      j.chg = (Math.random() - 0.5) * 8;
      if (j.up) j.chg = Math.abs(j.chg) + 0.1;
      j.px *= 1 + j.chg / 100;
    }
    const chg = pctChange(data.pts[data.pts.length - 2] ?? last(), last());
    const love = gf.dating() && gf.love();
    const rows = [
      // the live price: side bets, Dave and the arcade move your chips between spins too
      { sym: '$YOU', px: money(getBalance()), i: pct(chg), dir: chg },
      dave.met() && { sym: 'DAVE', px: `(owes ${money(dave.owed())})`, i: '▲', dir: 1 },
      love !== false && { sym: gf.name().toUpperCase(), px: `❤️ ${love}%`, i: love >= 50 ? '▲' : '▼', dir: love >= 50 ? 1 : -1 },
      { sym: '$XP', px: `LVL ${levels.level()}`, i: '▲', dir: 1 },
      { sym: '👛 WALLET', px: money(wallet.cash()), dir: 0 },
      ...JUNK.map((j) => ({ sym: j.sym, px: price(j.px), note: j.note, i: pct(j.chg), dir: j.chg })),
    ].filter(Boolean);
    const items = rows.map((r) => item(`<b>${r.sym}</b> ${r.px}${r.note ? ` <small>${r.note}</small>` : ''}${r.i ? ` <i>${r.i}</i>` : ''}`, r.dir)).join('');
    // two copies, so the loop is seamless
    strip.firstChild.innerHTML = `<span>${items}</span><span aria-hidden="true">${items}</span>`;
    // …and the same on the LED board by the wheel, with your price up top
    board?.ticker(rows.map((r) => ({ text: `${r.sym} ${r.px}${r.i ? ' ' + r.i : ''}`, color: r.dir > 0 ? '#3ef08a' : r.dir < 0 ? '#ff4d5e' : '#ffd23f' })));
    board?.show('stonks', { top: '📉 FAKE STOCK EXCHANGE', big: `$YOU ${money(getBalance())}`, sub: `${pct(chg)} · all-time high ${money(data.ath)}`, color: chg >= 0 ? '#3ef08a' : '#ff4d5e' }, 0);
  }
  paint();
  setInterval(paint, 8000);

  // ---------- 📱 the Stonks app ----------
  let tab = 'chart';
  const tabBtn = (id, label) => `<button type="button" class="msg-tab${tab === id ? ' on' : ''}" data-stk="${id}">${label}</button>`;

  function chartHtml() {
    const { pts, ath } = data;
    const chg = pctChange(pts[0], last());
    const dir = chg >= 0 ? 'up' : 'down';
    const W = 300;
    const H = 140;
    const line = chartLine(pts, W, H, ath);
    return `
      <div class="stk-quote ${dir}"><small>$YOU · FAKE STOCK EXCHANGE</small><b>${money(last())}</b><span>${pct(chg)} <small>over ${pts.length} spin${pts.length === 1 ? '' : 's'}</small></span></div>
      <svg class="stk-chart ${dir}" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Your balance, spin by spin">
        <line class="stk-ath" x1="0" y1="1" x2="${W}" y2="1"/>
        <polygon class="stk-area" points="0,${H} ${line} ${W},${H}"/>
        <polyline class="stk-line" points="${line}"/>
      </svg>
      <div class="stk-stats">
        <div><small>🔔 All-time high</small><b>${money(ath)}</b></div>
        <div><small>⚠️ Circuit breaker at</small><b>${money(Math.max(...pts.slice(-CRASH_WINDOW)) / 2)}</b></div>
      </div>
      <p class="stk-foot">One point per spin (the last ${MAX_POINTS}). Past performance is not indicative of future results. Neither is present performance.</p>`;
  }

  function shameHtml() {
    if (!data.shame.length) return '<p class="stk-empty">No losses yet. Suspicious.<br><small>Your 10 biggest single-spin losses, from any game, end up here.</small></p>';
    return `<ol class="stk-shame">${data.shame
      .map((s, i) => {
        const [face, word] = DRUNK[s.drunk] || DRUNK[0];
        return `<li${i ? '' : ' class="top"'}><span class="stk-rank">${i ? i + 1 : '🤡'}</span>
          <div><b>−${money(s.loss)}</b><small>${s.bets}</small><small>${face} ${word}${s.dave ? ' · 👀 Dave saw it' : ''}</small></div></li>`;
      })
      .join('')}</ol>
      <p class="stk-foot">Ranked by the biggest fake money lost in a single spin. Beat your #1 for a trophy.</p>`;
  }

  return {
    /** the circuit breaker has tripped: no spinning */
    halted: () => halted,
    app: {
      id: 'stonks',
      label: 'Stonks',
      emoji: '📉',
      html: (header) => `${header('📉 Stonks', '$YOU, listed on the Fake Stock Exchange')}
        <div class="msg-tabs">${tabBtn('chart', '📈 $YOU')}${tabBtn('shame', '🏆 Shame')}</div>
        <div class="ph-scroll stk">${tab === 'chart' ? chartHtml() : shameHtml()}</div>`,
      click(b) {
        if (!b.dataset.stk) return false;
        tab = b.dataset.stk;
        sound.blip(1200, 0.03, 'sine', 0.05);
        phone().refresh('stonks');
        return true;
      },
    },
  };
}
