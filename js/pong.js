// 🍺 BEER PONG VS DAVE: the drunkest game in the casino, in the bar's back room.
// Bet chips, then take turns with Dave: drag back and let go (slingshot) to lob the ball at his six
// cups. Sink one and HE drinks; he sinks one of yours and YOU drink (a free pong beer, straight onto
// your drink stack). The drunker you get, the more your aim reticle sways in a figure-8 and the room
// with it. Dave gets better when tipsy, peaks ("I'm in the zone"), then falls apart ("…what zone").
// House rules: a bounce shot counts double, one re-rack at three cups, and if you sink his last cup
// while he's properly gone he might offer double or nothing. Win pays 2×. The maths: pong-math.js.

import { PongRoom, STAND_SPOT, STAND_Z } from './pong3d.js';
import { celebrate, winLevel, fxActive } from './fx.js';
import { emit } from './events.js';
import { immerse } from './room3d.js';
import { rack, launchTo, simulate, aimFromDrag, landing, wobble, tremble, daveAim, daveLevel } from './pong-math.js';

const money = (n) => '$' + Math.round(n).toLocaleString('en-US');
const pick = (a) => a[(Math.random() * a.length) | 0];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const CHIPS = [5, 25, 100, 500, 1000];
const HINT_THROWS = 2; // the dotted arc, for your first couple of throws (ever)
const PONG_BEER = { emoji: '🍺', name: 'Pong Beer', abv: 1 };
const DEAD_ZONE = 0.08; // a drag shorter than this is a change of heart, not a throw

// ---------- 💬 Dave, talking ----------
const SAY = {
  windup: ['bro watch this. BRO WATCH THIS', 'calling it. middle cup.', 'this one is for my ex', "I've been practising. on the ceiling.", 'lefty mode (I am right-handed)', 'no look. NO LOOK.'],
  sink: ['AYYYY', "that's called talent. look it up.", 'drink drink drink drink', 'did you see that?? tell my mum', 'GET IN THE CUP. it got in the cup.'],
  miss: ['the wind.', 'who moved the table', 'that was a warm-up', 'I meant that', 'the ball is defective. new ball.'],
  youSink: ["that's fine. that's FINE.", '*chugs* …that was my good beer', 'you got lucky. I will allow it.', 'ok ok ok ok ok', "I wasn't ready"],
  youMiss: ['AIRBALL! AIRBALL!', "my grandma throws better. YOUR grandma too.", "it's ok, the floor was thirsty", 'so close. (not close)'],
  bounce: ['BOUNCE?! that is TWO?? who made these rules', 'bounce shot. I hate it here.'],
  rim: ['RIM! OHHH', 'it was IN. it was in and it came OUT', 'the cup said no'],
  zone: ['I\'m in the zone…', 'everything is slow. I can see the beer molecules'],
  past: ['…what zone', 'which one of you do I throw at', 'why are there three tables'],
  rerack: ['re-rack? what is this, bowling?', 'fine. FINE. tidy cups for the baby.'],
  won: ['GG. that means Good Game. I will take it in chips.', 'and THAT is why they call me Dave'],
  lost: ["it was the wind. there's wind in here. FEEL IT.", 'rematch. tomorrow. I will be in the zone tomorrow.'],
  offer: ["double or nothing. I've never lost a double or nothing. (I've never won one either.)"],
};

/**
 * @param onOpen / onClose  only one 3D room renders at a time
 * @param onGame({ net, staked, multiple })  a game is over (XP, the loyalty card…)
 * @param booze  the drink stack: { level(), add(drink), blackedOut() }
 */
export function createPong({ sound, toast, store, getBalance, adjust, onOpen, onClose, onGame, booze }) {
  let el = null;
  let room = null;
  let view3d = null; // 🎥 first person, with the controls on a console at your end of the table (room3d.js)
  let phase = 'bet'; // bet | you | flying | dave | offer | done
  let bet = 0;
  let lastBet = 25;
  let cups = { you: [], dave: [] }; // [{ x, z }], in the same order as the 3D cups
  let daveDrinks = 0;
  let daveStart = 0; // what Dave had before you sat down
  let misses = 0;
  let reracked = false;
  let drag = null; // { x0, y0, u, p, id }
  let kb = null; // keyboard aim { u, p }
  let thrown = store.get('fr.pong', { throws: 0 }).throws;
  let timers = [];
  let met = false;
  let wasInside = false; // (in the casino: Dave says hello when you walk in, not when the room's built)

  const $ = (s) => el.querySelector(s);
  const drunk = () => booze?.level?.() || 0;
  const dLevel = () => daveLevel(daveDrinks, daveStart);
  const later = (ms, fn) => timers.push(setTimeout(() => el && fn(), ms));

  function banner(text, cls = '') {
    const b = $('.pg-banner');
    b.className = `pg-banner on ${cls}`;
    b.textContent = text;
    clearTimeout(banner.t);
    banner.t = setTimeout(() => b.classList.remove('on'), 1400);
  }

  function say(line) {
    if (!el || !room) return;
    const b = $('.pg-bubble');
    const h = room.daveHead();
    b.style.left = `${clamp(h.x, 120, innerWidth - 120)}px`;
    b.style.top = `${Math.max(70, h.y)}px`;
    b.textContent = line;
    b.classList.remove('on');
    void b.offsetWidth; // restart the pop
    b.classList.add('on');
    clearTimeout(say.t);
    say.t = setTimeout(() => b.classList.remove('on'), 2400);
    sound.blip(260 + Math.random() * 80, 0.06, 'square', 0.03); // "bro"
  }

  // ---------- 🖥️ the scoreboard and the bar ----------
  function render() {
    if (!el) return;
    $('.pg-bal').textContent = money(getBalance());
    $('.pg-bet').textContent = money(bet);
    $('.pg-chips').hidden = phase !== 'bet';
    $('.pg-you').textContent = '🥤'.repeat(cups.you.length) || '—';
    $('.pg-dave').textContent = '🥤'.repeat(cups.dave.length) || '—';
    $('.pg-dlevel').textContent = ['😐 sober-ish', '🙂 warming up', '😎 IN THE ZONE', '🥴 …what zone', '🤪 gone'][dLevel()];
    $('.pg-score').hidden = phase === 'bet';
    $('.pg-phase').textContent =
      phase === 'bet' ? 'Bet, then rack em up' :
      phase === 'you' ? (matchMedia('(pointer: coarse)').matches ? 'Your throw: drag back, let go' : 'Your throw: drag back, let go (or ←→↑↓ + Space)') :
      phase === 'dave' ? "Dave's throw…" : phase === 'offer' ? 'Double or nothing?' : '';
    $('.pg-actions').innerHTML =
      phase === 'bet'
        ? `<button type="button" class="btn" data-act="leave">🚪 Back to the bar</button>
           <button type="button" class="btn" data-act="clear" ${bet ? '' : 'disabled'}>Clear</button>
           <button type="button" class="btn gold pg-go" data-act="play" ${bet ? '' : 'disabled'}>🍺 RACK EM UP</button>`
        : phase === 'offer'
        ? `<button type="button" class="btn" data-act="take">💰 Take ${money(bet * 2)}</button>
           <button type="button" class="btn gold pg-go" data-act="double">🎲 Double or nothing</button>`
        : phase === 'you' && cups.dave.length === 3 && !reracked
        ? '<button type="button" class="btn" data-act="rerack">🔺 Re-rack</button>'
        : '';
  }

  // ---------- 🍺 the game ----------
  function start(stake = bet, fresh = true) {
    if (fxActive()) return;
    if (fresh) {
      if (!bet) return toast('Pick a bet first. Dave does not play for free. Dave does not do anything for free.');
      if (bet > getBalance()) return toast("You can't bet chips you don't have. Dave tried. Look at him.");
      adjust(-bet);
      lastBet = bet;
      daveDrinks = 0;
      daveStart = (Math.random() * 3) | 0;
    }
    bet = stake;
    cups = { you: rack(1), dave: rack(-1) };
    room.setCups('you', cups.you);
    room.setCups('dave', cups.dave);
    room.daveDrunk = dLevel();
    misses = 0;
    reracked = false;
    sound.blip(523, 0.08, 'triangle', 0.07);
    sound.blip(784, 0.1, 'triangle', 0.07, 0.08);
    yourTurn();
  }

  function yourTurn() {
    phase = 'you';
    drag = kb = null;
    room.rest();
    room.drunk = drunk();
    render();
  }

  /** The aim right now, with the drunk wobble on it: where the reticle is. */
  function aimNow(u, p) {
    const a = aimFromDrag(u, p);
    const w = wobble(drunk(), performance.now() / 1000);
    return { x: a.x + w.x, dist: a.dist + w.dist };
  }

  // every frame (from the room): you walking in, and your aim
  function tick() {
    if (!room) return; // (closing: the room's still fading out)
    if (room.wing) {
      const inside = !!room.wing.inside;
      if (inside && !wasInside) greet();
      wasInside = inside;
    }
    if (phase !== 'you') return;
    const g = drag || kb;
    room.pull = g && g.p >= DEAD_ZONE ? g.p : 0; // your arm draws back with the power
    if (!g || g.p < DEAD_ZONE) return room.aim(null);
    const a = aimNow(g.u, g.p);
    room.aim(landing(1, a.x, a.dist), thrown < HINT_THROWS ? simulate(launchTo(1, a.x, a.dist), cups.dave).path : null);
  }

  function throwYours(u, p) {
    if (phase !== 'you') return;
    if (p < DEAD_ZONE) return room.aim(null);
    const a = aimNow(u, p);
    const tr = tremble(drunk());
    const sim = simulate(launchTo(1, a.x + tr.x, a.dist + tr.dist), cups.dave);
    store.set('fr.pong', { throws: ++thrown });
    phase = 'flying';
    drag = kb = null;
    render();
    sound.blip(500, 0.05, 'triangle', 0.06); // whff
    room.fly(sim, hitSound, () => landed(sim, 'you'));
  }

  function hitSound(kind) {
    if (kind === 'bounce') sound.blip(1500, 0.03, 'triangle', 0.12); // tik
    else sound.blip(2300, 0.025, 'square', 0.05); // tink
  }

  function plop() {
    sound.blip(190, 0.12, 'sine', 0.18);
    sound.blip(95, 0.18, 'sine', 0.12, 0.03);
    [1800, 1500, 1250, 1000].forEach((f, i) => sound.blip(f, 0.04, 'sine', 0.04, 0.05 + i * 0.03)); // splish
  }

  function landed(sim, who) {
    if (!el) return;
    const target = who === 'you' ? 'dave' : 'you';
    if (sim.sunk < 0) {
      if (who === 'you') {
        misses++;
        later(200, () => say(pick(sim.rims ? SAY.rim : SAY.youMiss)));
      } else later(200, () => say(pick(SAY.miss)));
      return later(900, who === 'you' ? daveTurn : yourTurn);
    }
    plop();
    // a bounce shot is two cups (house rules): the one it went in, and the nearest other
    const n = sim.bounces && cups[target].length > 1 ? 2 : 1;
    const hit = cups[target][sim.sunk];
    removeCup(target, sim.sunk);
    if (n === 2) {
      const near = cups[target].reduce((b, c, i) => (Math.hypot(c.x - hit.x, c.z - hit.z) < Math.hypot(cups[target][b].x - hit.x, cups[target][b].z - hit.z) ? i : b), 0);
      later(350, () => removeCup(target, near));
      banner('BOUNCE! ×2', 'win');
      if (who === 'you') emit('pong', { type: 'bounce' });
    } else banner(who === 'you' ? 'IN THE CUP!' : 'DAVE SINKS ONE', who === 'you' ? 'win' : 'lose');
    render();
    later(n === 2 ? 450 : 50, () => {
      render();
      if (who === 'you') daveDrinksUp(n, sim.bounces);
      else youDrinkUp(n);
    });
  }

  function removeCup(side, i) {
    cups[side].splice(i, 1);
    room.sinkCup(side, i);
    render();
  }

  function daveDrinksUp(n, bounced) {
    const before = dLevel();
    daveDrinks += n;
    room.daveDrinks(dLevel());
    [220, 200, 180].forEach((f, i) => sound.blip(f, 0.12, 'sine', 0.08, 0.3 + i * 0.25)); // glug glug glug
    const after = dLevel();
    later(400, () => say(pick(after > before && after === 2 ? SAY.zone : after > before && after >= 3 ? SAY.past : bounced ? SAY.bounce : SAY.youSink)));
    if (!cups.dave.length) return later(1400, () => over(true));
    later(1700, daveTurn);
  }

  function youDrinkUp(n) {
    room.youDrink();
    booze?.add?.(PONG_BEER);
    if (n === 2) later(500, () => booze?.add?.(PONG_BEER)); // a bounce is two cups, so two beers
    later(600, () => say(pick(SAY.sink)));
    later(n === 2 ? 1500 : 1300, () => {
      room.drunk = drunk();
      // ten drinks and you're in the parking lot: Dave wins on a technicality
      if (booze?.blackedOut?.()) return over(false, true);
      if (!cups.you.length) return over(false);
      yourTurn();
    });
  }

  function daveTurn() {
    phase = 'dave';
    room.aim(null);
    room.daveDrunk = dLevel();
    render();
    say(pick(SAY.windup));
    room.daveWindUp();
    later(1100, () => {
      const a = daveAim(cups.you, dLevel());
      const sim = simulate(launchTo(-1, a.x, a.dist), cups.you);
      sound.blip(440, 0.05, 'triangle', 0.05);
      room.fly(sim, hitSound, () => landed(sim, 'dave'));
    });
  }

  function rerack() {
    if (phase !== 'you' || reracked || cups.dave.length !== 3) return;
    reracked = true;
    cups.dave = rack(-1, 3);
    room.moveCups('dave', cups.dave);
    say(pick(SAY.rerack));
    emit('pong', { type: 'rerack' });
    sound.blip(660, 0.06, 'triangle', 0.06);
    render();
  }

  function over(won, blackout = false) {
    phase = 'done';
    const back = won ? bet * 2 : 0;
    if (back) adjust(back);
    onGame?.({ net: back - bet, staked: bet, multiple: back / bet });
    emit('pong', { type: won ? 'win' : 'lose', misses });
    if (won) {
      banner('YOU WIN!', 'win');
      say(pick(SAY.lost));
      sound.cash();
      celebrate({ net: bet, level: winLevel(bet, bet), origin: { x: innerWidth / 2, y: innerHeight * 0.45 } });
      toast(`🍺 ${money(back)}! Dave says it was the wind.`);
      // the rare one: his last cup, and he's had enough to think this is a good idea
      if (dLevel() >= 3 && Math.random() < 0.4 && back <= getBalance()) {
        render();
        return later(2000, () => {
          phase = 'offer';
          say(pick(SAY.offer));
          render();
        });
      }
    } else {
      banner(blackout ? 'BLACKED OUT' : 'DAVE WINS', 'lose');
      if (!blackout) say(pick(SAY.won));
      toast(blackout ? '💤 You blacked out mid-game. Dave wins by forfeit. He is telling everyone.' : `Dave takes the ${money(bet)}. He'll pay you back next week. Definitely.`);
      sound.boom(0.3);
      if (blackout) return later(400, () => close(true));
    }
    render();
    later(2600, reset);
  }

  function reset() {
    phase = 'bet';
    bet = Math.min(lastBet, Math.floor(getBalance()));
    room.rest();
    render();
  }

  // ---------- 🎮 input ----------
  function onClick(e) {
    const t = e.target.closest('button');
    if (!t || !el) return;
    if (t.dataset.chip && phase === 'bet') {
      const v = +t.dataset.chip;
      if (bet + v > getBalance()) return toast("You can't bet chips you don't have. Dave tried. Look at him.");
      bet += v;
      sound.chip();
      return render();
    }
    const act = t.dataset.act;
    if (act === 'clear') bet = 0;
    else if (act === 'play') return start();
    else if (act === 'leave') return close();
    else if (act === 'rerack') return rerack();
    else if (act === 'take' && phase === 'offer') {
      timers.forEach(clearTimeout);
      return reset();
    } else if (act === 'double' && phase === 'offer') {
      // the 2× you just won goes back on the table
      adjust(-bet * 2);
      say('LET\'S GOOOO. (why did I say that)');
      return start(bet * 2, false);
    }
    render();
  }

  const dragAt = (e) => {
    const h = Math.min(innerHeight, 720) * 0.4;
    drag.u = clamp((e.clientX - drag.x0) / 160, -1, 1);
    drag.p = clamp((e.clientY - drag.y0) / h, 0, 1);
  };
  function onDown(e) {
    if (phase !== 'you') return;
    drag = { x0: e.clientX, y0: e.clientY, u: 0, p: 0, id: e.pointerId };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  }
  const onMove = (e) => drag?.id === e.pointerId && dragAt(e);
  function onUp(e) {
    if (drag?.id !== e.pointerId) return;
    dragAt(e);
    const { u, p } = drag;
    drag = null;
    throwYours(u, p);
  }
  const onCancel = () => {
    drag = null;
    room?.aim(null);
    if (room) room.pull = 0;
  };

  /** Keys: ←/→ aim, ↑/↓ power, Space throws (or racks em up), R re-racks, Esc leaves between games. */
  function key(e) {
    if (!el) return;
    if (['phone-on', 'settings-on'].some((c) => document.body.classList.contains(c)) || document.querySelector('dialog[open]')) return;
    const k = e.code;
    const arrows = { ArrowLeft: [0.1, 0], ArrowRight: [-0.1, 0], ArrowUp: [0, 0.05], ArrowDown: [0, -0.05] }; // slingshot, like the drag
    if (arrows[k] && phase === 'you') {
      e.preventDefault();
      kb ??= { u: 0, p: 0.5 };
      kb.u = clamp(kb.u + arrows[k][0], -1, 1);
      kb.p = clamp(kb.p + arrows[k][1], 0, 1);
    } else if (e.repeat) return;
    else if (k === 'Space' || k === 'Enter') {
      e.preventDefault();
      if (phase === 'bet') start();
      else if (phase === 'you') throwYours(kb?.u ?? 0, kb?.p ?? 0.5);
    } else if (k === 'KeyR') rerack();
    else if (k === 'Escape' && phase === 'bet') {
      e.preventDefault();
      close();
    }
  }

  // ---------- 🚪 the room ----------
  function fitTop() {
    if (el) el.style.top = `${Math.max(0, document.querySelector('.topbar')?.getBoundingClientRect().bottom || 0)}px`;
  }

  function open() {
    if (el) return;
    el = document.createElement('div');
    el.className = 'pg';
    el.innerHTML = `
      <div class="pg-stage"></div>
      <div class="pg-title"><b>🍺 BEER PONG</b><small>vs Dave · bounce = 2 cups · win pays 2×</small></div>
      <div class="pg-score" hidden>
        <span>You <b class="pg-you"></b></span>
        <span>Dave <b class="pg-dave"></b> <em class="pg-dlevel"></em></span>
      </div>
      <div class="pg-banner"></div>
      <div class="pg-bubble"></div>
      <div class="pg-bottom">
        <div class="pg-phase"></div>
        <div class="pg-bar">
          <div class="bj-money"><span>Balance <b class="pg-bal"></b></span><span>Bet <b class="pg-bet"></b></span></div>
          <div class="pg-chips">${CHIPS.map((v) => `<button type="button" class="bj-chip pchip c${v}" data-chip="${v}" aria-label="Add ${money(v)}">${v >= 1000 ? v / 1000 + 'K' : v}</button>`).join('')}</div>
          <div class="pg-actions"></div>
        </div>
      </div>`;
    document.body.appendChild(el);
    document.body.classList.add('in-pong');
    fitTop();
    addEventListener('resize', fitTop);
    onOpen?.();
    room = new PongRoom($('.pg-stage'));
    room.onTick = tick;
    // the chalkboard you bet on: on a stand at your left hand, just off the corner of the table
    const BOARD = [-0.47, room.eye - 0.68, STAND_Z - 0.95];
    view3d = immerse(room, el, {
      // 🚶 walk round the back room between games (say hi to Dave). To play you step up to your end
      // of the table (click it, or F) and stand there: the game's view is your own eyes, and F again
      // steps you back, once the game's over
      walk: {
        floor: 0, eye: room.eye, speed: 1.5, run: 3.2, back: 1.3, bounds: { rect: [-1.7, -2.4, 1.7, 5] },
        colliders: [{ rect: [-0.36, -1.27, 0.36, 1.27] }, { circle: [0, -1.64, 0.3] }, { circle: [BOARD[0], BOARD[2], 0.12] }],
        seat: { at: STAND_SPOT, stand: true, label: '🍺 <b>Step up to the table</b>', busy: '🍺 Finish the game. Dave is watching your cups.' },
      },
      canWalk: () => phase === 'bet',
      onExit: () => close(),
      panels: [
        { sel: '.pg-bottom', at: BOARD, world: true, width: 0.5, px: 560, tilt: 0.7, seated: true, glow: 0x3fe0ff },
        // on the back wall, either side of Dave: the house rules, and the score
        { sel: '.pg-title', at: [-0.95, 1.85, -2.33], world: true, width: 1, px: 320, tilt: 0, turn: -0.2, stand: false, glow: 0xff3fa8 },
        { sel: '.pg-score', at: [0.95, 1.85, -2.33], world: true, width: 0.8, px: 200, tilt: 0, turn: 0.2, stand: false, glow: 0x3fe0ff },
      ],
    });
    const st = $('.pg-stage');
    st.addEventListener('pointerdown', onDown);
    st.addEventListener('pointermove', onMove);
    st.addEventListener('pointerup', onUp);
    st.addEventListener('pointercancel', onCancel);
    el.addEventListener('click', onClick);
    requestAnimationFrame(() => el?.classList.add('on'));
    cups = { you: rack(1), dave: rack(-1) };
    room.setCups('you', cups.you);
    room.setCups('dave', cups.dave);
    room.drunk = drunk();
    phase = 'bet';
    bet = Math.min(lastBet, Math.floor(getBalance()));
    render();
    // (in the casino the room's built before you get there: he waits till you walk in)
    wasInside = false;
    if (!room.wing) greet();
  }

  function greet() {
    if (!el || phase !== 'bet') return;
    sound.blip(330, 0.1, 'triangle', 0.08);
    sound.blip(440, 0.12, 'triangle', 0.08, 0.1);
    later(600, () => say(met ? 'back for more? I respect that. I also need $20.' : 'oh it is ON. loser drinks. winner also drinks.'));
    if (!met)
      later(1200, () =>
        toast(room?.wing
          ? '🍺 Step up to your end of the table (F), bet on the board, then drag back and let go to throw. Every cup you lose, you drink.'
          : '🍺 Drag back and let go to throw. Every cup you lose, you drink. Every cup he loses, he drinks.'));
    met = true;
  }

  function close(force = false) {
    if (!el || (phase !== 'bet' && !force)) return;
    const dying = el;
    const r = room;
    el = null;
    room = null;
    view3d?.dispose();
    view3d = null;
    phase = 'bet';
    drag = kb = null;
    timers.forEach(clearTimeout);
    timers = [];
    removeEventListener('resize', fitTop);
    dying.classList.remove('on');
    setTimeout(() => {
      r?.dispose();
      dying.remove();
      document.body.classList.remove('in-pong');
      onClose?.();
    }, 350);
  }

  return {
    open,
    close,
    key,
    isOpen: () => !!el,
    /** mid-game: you can't leave yet (Dave would drink your beer) */
    busy: () => !!el && phase !== 'bet',
    refresh: render,
    pause: () => (room?.pause(), onCancel()),
    resume: () => room?.resume(),
  };
}
