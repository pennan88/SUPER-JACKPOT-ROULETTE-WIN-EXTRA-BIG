// 🕹️ THE ARCADE: two cabinets in a little neon room past the slots (arcade3d.js). Walk in,
// step up to one (click it, or F) and play it from your own eyes, with the crosshair:
//   👊 SPOT ME, BRO: $20 for 30 seconds of whack-a-Dave. Daves pop out of nine tiny slot machines
//      asking to borrow money; bonk them before they grab. Don't bonk Grandma. Don't bonk your date.
//   🗼 STACK THE HOUSE: a chip rides a rail over a tower, drop it. +0.2× a chip, up to ×10. Push it
//      to the cage before it topples (drinking makes it sway, and your hand slow).
// The rules and the money are here, the room is arcade3d.js, and the maths (payouts, the topple) is
// arcade-math.js, checked by scripts/check-arcade.mjs. The phone's 🕹️ app just walks you over.

import { emit } from './events.js';
import { inWorld, standUp, sitDown, EYE_H } from './world.js';
import { immerse } from './room3d.js';
import { ArcadeRoom, warmHeads } from './arcade3d.js';
import { BONK, pace, popKind, prize, STACK, stackMult, slideSpeed, dropDelay, toppled, swayStep } from './arcade-math.js';

const money = (n) => '$' + Math.round(n).toLocaleString('en-US');
const pick = (a) => a[(Math.random() * a.length) | 0];

const ASKS = ['Pay you back Tuesday', 'Spot me a twenty, bro?', 'I have a system, I just need', 'Bro. Bro. Listen. Bro.', 'Can I borrow five bucks', "I'm good for it, I swear"];
const GRABS = ['Thanks bro! 💸', 'Love you man 🍺', 'Tuesday! 👍', 'Put it on my tab'];
const GRANDMA_HI = ['Stop gambling, sweetie', 'Have you eaten?', 'Call your mother'];
const GRANDMA = ['You bonked Grandma. She is 84.', 'She was bringing you a cookie. 🍪', 'Grandma fines you for "attitude".', 'She has your number now. And your mother\'s.'];
const DATE_HI = ['Hi babe! 👋', 'Surprise! 😘', 'Win me something!'];
const DATE = (n) => [`You bonked ${n}. On date night.`, `${n} will be bringing this up for years.`, `That was ${n}. Why were they in a slot machine? Why did you bonk them?`];
const STACK_BETS = [10, 25, 100, 500];
const DRUNK = ['😐 sober, steady hands', '🙂 tipsy: a little wobble', '😵‍💫 buzzed: wobbly', '🥴 drunk: very wobbly', '🤪 wasted: good luck'];
const RANGE = STACK.range;

/**
 * @param getBalance  () => chips in your rack
 * @param adjust      (delta) => chips in or out (like the slots room)
 * @param dave        the Daves you miss go on his tab: owed(), owe(amount)
 * @param gf          your date (if you have one) pops up too. Don't.
 * @param rolling     () => why no round can start right now ('' if one can): the roulette ball's out
 * @param go          () => walk to the arcade (the phone app's button)
 * @param blocked     (id) => why you can't walk there right now ('' if you can)
 * @returns { app } for the phone, and the room's hooks for its wing in main.js: open, close,
 *          isOpen, busy, key
 */
export function createArcade({ sound, toast, levels, booze, dave, gf, getBalance, adjust, rolling = () => '', go = null, blocked = () => '' }) {
  let room = null; // the room, once the casino's built it (arcade3d.js)
  let bonk = null; // a round of Spot Me, Bro
  let stack = null; // a tower in progress
  let bet = 25;
  let at = 'bonk'; // the cabinet you're at (or, on your feet, looking at)
  let last = null; // the last round of Spot Me, Bro: { score, won }
  const said = { bonk: '', stack: '' }; // what just happened, on each cabinet's screen
  let paintT = 0;

  const owed = () => `🍺 Dave owes you ${money(dave.owed())}`;
  // you're stood at a cabinet, in its game view
  const atCab = () => {
    const w = room?.wing;
    return !!w && w.inside && w.seat > 0.5;
  };

  if (inWorld()) warmHeads(); // (the Daves in the machines, before the room's wanted)

  // ---------- 🏗️ the room (the casino builds it when you're near, or when it's idle, and keeps it) ----------
  function open() {
    if (room || !inWorld()) return; // (it's a room of the casino: never a canvas of its own)
    const root = document.createElement('div');
    room = new ArcadeRoom(root);
    room.onTick = tick;
    room.controls = controls; // (the controls card reads this)
    room.guestSeat = () => null; // 👯 two cabinets: a friend at one doesn't take the room (others3d.js)
    immerse(room, root, {
      walk: {
        floor: 0, eye: EYE_H, colliders: room.colliders,
        // (one spot, moved to whichever cabinet you're looking at: arcade3d.js update)
        seat: { at: room.spot('bonk').toArray(), stand: true, label: '🕹️ <b>Step up</b>', busy: '🕹️ Finish your game first.' },
      },
      canWalk: () => !bonk && !stack,
      // F twice mid-round: the round's over where it stands (fairly: walkAway)
      quit: walkAway,
      quitSay: 'your round ends where it is',
      state: () => (bonk ? `b${bonk.score}|${bonk.up.size}` : stack ? `s${stack.xs.length}|${stack.drop}` : ''),
    });
    const cv = room.renderer.domElement;
    cv.addEventListener('pointerdown', onDown);
    cv.addEventListener('pointermove', onMove);
    paint();
  }

  // every frame the room's drawn (or a round's on)
  function tick(dt) {
    const w = room.wing;
    if (!w) return;
    // on your feet: the cabinet you're looking at is the one you'd step up to
    if (!(w.sitting || w.seat > 0 || bonk || stack)) {
      const f = room.facing();
      if (f !== at) {
        at = f;
        room.use(at);
      }
    }
    if (!atCab()) room.hover(null);
    if (stack) stepStack(dt);
    if ((paintT -= dt) <= 0) {
      paintT = 0.2;
      paint();
    }
  }

  // ---------- 🖥️ the screens and the deck (each redrawn only when what it says has changed) ----------
  function paint() {
    if (!room) return;
    if (gf.dating()) room.date(gf.look()); // (it's them in the machine, in whatever you've bought them)
    const bal = getBalance();
    const ball = rolling();
    // 👊
    const bonkWhy = ball || (bal < BONK.entry ? `You need ${money(BONK.entry)} in chips.` : '');
    room.bonkScreen({
      big: bonk ? [`⏱ ${Math.max(0, Math.ceil(BONK.secs - secs()))}`, `👊 ${bonk.score}`] : last ? [`👊 ${last.score}`, money(last.won)] : ['▲ PLAY', money(BONK.entry)],
      mid: owed(),
      line: said.bonk || bonkWhy || `▲ PLAY (or Space): ${BONK.secs} seconds. Bonk the Daves, not Grandma.`,
      live: !!bonk,
      can: !bonk && !stack && !bonkWhy,
    });
    // 🗼
    const n = stack ? stack.xs.length - 1 : 0;
    const m = stackMult(n);
    const drunk = DRUNK[booze.level()] || DRUNK[4];
    // (the case's back wall: the top's only in view once the tower's up there, so what you need to
    // read sits lower down, above the rail's readout; while it's up, the readout says it all)
    const head = [['🗼', '#fff', 50], ['×10 is the ceiling', '#ffd23f', 18]];
    room.stackScreen(
      stack
        ? { rows: [...head, [null, 262], [`${money(stack.bet)} on it`, '#ffdf7a', 20]], foot: [[drunk, '#ffe9e0', 17]] }
        : {
            rows: [
              ...head,
              [null, 258],
              ['STACK THE HOUSE', '#3dff8a', 34, 1.1],
              [`+${STACK.step}× a chip · up to ×${STACK.cap}`, '#fff', 18],
              [said.stack || ball || 'Pick a bet on the deck, then STACK. Drop each chip as it rides over the tower; cash out before it falls.', '#ffe9e0', 17],
            ],
            foot: [[drunk, '#ffe9e0', 17]],
          }
    );
    room.railReadout(stack ? [`×${m.toFixed(1)}`, money(stack.bet * m)] : [money(bet), bal < bet ? 'need chips' : 'STACK ▶']);
    room.deck({
      bet,
      can: STACK_BETS.map((b) => b <= bal),
      big: stack ? `🏦 CASH OUT ${money(stack.bet * m)}` : ball ? '🎡 WAIT' : bal < bet ? `NEED ${money(bet)}` : `STACK ${money(bet)}`,
      live: !!stack,
    });
  }

  // one round, settled: XP and the spin event, like every other game in the casino
  function settle(staked, back) {
    const net = back - staked;
    const multiple = Math.max(0, back) / staked;
    levels.bet(net > 0 ? 'win' : net < 0 ? 'loss' : 'push', staked, multiple);
    emit('spin', { game: 'arcade', net, staked, multiple });
    if (getBalance() < 1) emit('broke');
  }

  // you left mid-round (F twice, knocked out): settle it, never just swallow the chips
  function walkAway() {
    if (bonk) endBonk(true);
    if (stack) cage('away');
  }

  // no round while the roulette ball's out (your chips are the wheel's business till it lands)
  function cantStart(cab, cost) {
    if (bonk || stack) return true;
    const why = rolling() || (getBalance() < cost ? `You need ${money(cost)} in chips.` : '');
    if (!why) return false;
    said[cab] = why;
    sound.blip(220, 0.08, 'square', 0.05);
    paint();
    return true;
  }

  // ---------- 👊 SPOT ME, BRO ----------
  const secs = () => (performance.now() - bonk.t0) / 1000;
  function later(fn, ms) {
    const r = bonk;
    const id = setTimeout(() => {
      r.timers.delete(id);
      fn();
    }, ms);
    r.timers.add(id);
    return id;
  }

  function startBonk() {
    if (cantStart('bonk', BONK.entry)) return;
    adjust(-BONK.entry);
    sound.chip();
    bonk = { t0: performance.now(), score: 0, gold: 0, fines: 0, timers: new Set(), up: new Map() };
    said.bonk = 'Here come the Daves…';
    room?.clearHoles();
    paint();
    later(spawn, 500);
    clock();
  }

  function clock() {
    if (BONK.secs - secs() <= 0) return endBonk();
    paint();
    later(clock, 200);
  }

  // someone pops out of a free slot machine; it gets quicker as the round goes on
  function spawn() {
    const t = secs();
    if (t >= BONK.secs) return;
    const { gap, up } = pace(t);
    const free = [...Array(9).keys()].filter((i) => !bonk.up.has(i));
    if (free.length) {
      const i = pick(free);
      const kind = popKind(Math.random(), gf.dating());
      const pop = { kind, ask: pick(ASKS) };
      bonk.up.set(i, pop);
      pop.timer = later(() => grab(i, pop), up * 1000);
      const say = { dave: pop.ask + '…', gold: 'Paying you back!', grandma: pick(GRANDMA_HI), date: pick(DATE_HI) }[kind];
      room?.pop(i, kind, say);
      sound.blip(kind === 'gold' ? 1500 : 820, 0.04, 'sine', 0.04);
    }
    later(spawn, gap * 1000);
  }

  // back down the hole, with a last word; the machine needs a moment before the next one
  function down(i, words, tone) {
    bonk.up.set(i, null);
    later(() => bonk.up.delete(i), 380);
    room?.down(i, words, tone);
  }

  // too slow: he grabs
  function grab(i, pop) {
    if (bonk?.up.get(i) !== pop) return;
    if (pop.kind === 'dave') {
      dave.owe(BONK.grab);
      down(i, pick(GRABS), 'grabbed');
      sound.blip(660, 0.05, 'triangle', 0.06);
      sound.blip(440, 0.09, 'triangle', 0.06, 0.05);
    } else down(i, pop.kind === 'gold' ? "Moment's gone. 🤷" : '', '');
  }

  // the mallet comes down on machine i (between rounds too: a practice swing, nobody home)
  function hit(i) {
    const pop = bonk?.up.get(i);
    room?.whack(i, !!pop);
    if (!pop) return sound.blip(300, 0.03, 'square', 0.03); // an empty machine: clunk
    clearTimeout(pop.timer);
    bonk.timers.delete(pop.timer);
    sound.blip(170, 0.12, 'square', 0.12);
    sound.blip(85, 0.16, 'sine', 0.16);
    if (pop.kind === 'dave') {
      bonk.score++;
      down(i, pop.ask.slice(0, Math.round(pop.ask.length * 0.75)) + '— BONK', 'ok');
    } else if (pop.kind === 'gold') {
      // true to form: he pays back exactly one dollar
      bonk.score++;
      bonk.gold++;
      adjust(1);
      dave.owe(-1);
      sound.cash();
      said.bonk = '✨ Golden Dave paid you back $1! Frame it.';
      down(i, "Here's $1. We're even-ish.", 'ok');
    } else if (pop.kind === 'grandma') {
      const fine = Math.min(BONK.fine, getBalance());
      adjust(-fine);
      bonk.fines += fine;
      said.bonk = `${pick(GRANDMA)} −${money(fine)}`;
      down(i, 'OW! My hip! 👵', 'oops');
    } else {
      gf.nudge(-3);
      said.bonk = `${pick(DATE(gf.name()))} ❤️ −3`;
      down(i, 'OW?! 😢', 'oops');
    }
    paint();
  }

  function endBonk(early = false) {
    const r = bonk;
    r.timers.forEach(clearTimeout);
    const won = prize(r.score);
    if (won) adjust(won);
    bonk = null;
    last = { score: r.score, won };
    settle(BONK.entry, won + r.gold - r.fines);
    const s = `${r.score} Dave${r.score === 1 ? '' : 's'} bonked`;
    said.bonk =
      won >= BONK.entry ? `🏆 ${s}! ${money(won)} back. They'll be talking about this at the bar.` :
      won ? `${s}: ${money(won)} back. Dave owes you ${money(dave.owed())}. He's good for it.` :
      `${s}. Nothing back. The Daves thank you for your business.`;
    if (won >= BONK.entry) sound.cash();
    else [440, 330, 220].forEach((f, k) => sound.blip(f, 0.14, 'triangle', 0.07, k * 0.1));
    if (early) toast(`👊 Spot Me, Bro, cut short: ${s}${won ? `, ${money(won)} back` : ''}.`);
    room?.clearHoles();
    paint();
  }

  // ---------- 🗼 STACK THE HOUSE ----------
  function startStack() {
    if (cantStart('stack', bet)) return;
    adjust(-bet);
    sound.chip();
    stack = { bet, xs: [0], th: 0, om: 0, pos: -RANGE, dir: 1, drop: null };
    said.stack = '';
    room?.towerReset();
    paint();
  }

  function pickBet(b) {
    if (stack || b === bet) return;
    bet = b;
    sound.blip(1200, 0.04, 'triangle', 0.07);
    paint();
  }

  // click: the chip lets go (a little late, if you've been drinking)
  function drop() {
    if (stack && stack.drop == null) stack.drop = dropDelay(booze.level());
  }

  // a frame of the tower (on the room's clock: arcade3d.js update)
  function stepStack(dt) {
    const s = stack;
    // the chip slides back and forth…
    s.pos += s.dir * slideSpeed(s.xs.length - 1) * dt;
    if (Math.abs(s.pos) > RANGE) {
      s.pos = Math.sign(s.pos) * RANGE;
      s.dir = -s.dir;
    }
    // …and lets go after your click
    if (s.drop != null && (s.drop -= dt) <= 0) {
      s.drop = null;
      if (!place(s.pos)) return;
    }
    // the tower is a spring, and every drink shoves it. The same with reduced motion on: the sway is
    // the game, not a decoration (only the chips flying about are toned down, in arcade3d.js)
    const lvl = booze.level();
    Object.assign(s, swayStep(s, dt, s.xs.length - 1, lvl ? (Math.random() * 2 - 1) * lvl * 0.35 * Math.sqrt(dt) : 0));
    if (toppled(s.xs, s.th)) return topple();
    room?.towerPose(s.pos, s.th, true);
  }

  /** Drop the chip at x. False if that was the end of the tower. */
  function place(x) {
    const s = stack;
    const d = x - s.xs[s.xs.length - 1];
    s.xs.push(x);
    const n = s.xs.length - 1;
    s.om += d * STACK.kick; // off-centre drops start it swinging (reduced motion or not)
    room?.towerAdd(n, x);
    sound.blip(600 + 12 * n, 0.05, 'triangle', 0.1, 0.15);
    if (toppled(s.xs, s.th)) topple();
    else if (stackMult(n) >= STACK.cap) cage('cap');
    else paint();
    return !!stack;
  }

  function topple() {
    const s = stack;
    stack = null;
    room?.towerPose(s.pos, s.th, false);
    settle(s.bet, 0);
    sound.blip(140, 0.5, 'sawtooth', 0.12, 0.15);
    sound.blip(80, 0.7, 'square', 0.08, 0.25);
    said.stack = `💥 TIMBER! ${money(s.bet)} gone. Dave pocketed two chips "for safekeeping".`;
    room?.towerFall();
    paint();
  }

  /** Push it to the cage: your bet × the tower. why: 'cap' (×10 reached) or 'away' (you left). */
  function cage(why) {
    const s = stack;
    stack = null;
    const n = s.xs.length - 1;
    const m = stackMult(n);
    const back = Math.round(s.bet * m);
    adjust(back);
    settle(s.bet, back);
    sound.cash();
    said.stack =
      why === 'cap' ? `🗼 ×${STACK.cap}! The tower touched the ceiling. ${money(back)} to the cage.` :
      n ? `🏦 Pushed to the cage at ×${m}: ${money(back)}. The pit boss is impressed. Slightly.` :
      'Cold feet? Stake back, no harm done.';
    if (why === 'away') toast(`🗼 You walked away from the tower: ${money(back)} pushed to the cage (×${m}).`);
    room?.towerCage();
    paint();
  }

  // ---------- 🖱️ the crosshair and the keys (only while you're stood at a cabinet) ----------
  function onDown(e) {
    if (!room || !atCab() || e.button !== 0) return;
    const got = room.pick(room.rayFrom(e), at);
    if (!got) return;
    if (got.play) startBonk();
    else if (got.hole != null) hit(got.hole);
    else if (got.bet) pickBet(got.bet);
    else if (got.big) stack ? cage() : startStack();
    else if (got.drop) drop();
  }
  function onMove(e) {
    if (room && atCab()) room.hover(room.rayFrom(e), at);
  }

  /** A key, while you're in the arcade (main.js hands them over; F and Esc stay the casino's). */
  function key(e) {
    if (!room || !atCab() || e.ctrlKey || e.metaKey || e.altKey) return;
    if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName)) return;
    if (document.body.classList.contains('phone-on') || document.querySelector('dialog[open]')) return;
    const k = e.code;
    const go_ = k === 'Space' || k === 'Enter';
    if (at === 'bonk') {
      // 1–9 like a keypad: 1 2 3 the front row, 7 8 9 the back
      const d = /^(?:Digit|Numpad)([1-9])$/.exec(k);
      if (d || go_) e.preventDefault();
      if (e.repeat) return;
      if (d) hit(+d[1] - 1);
      else if (go_ && !bonk) startBonk();
    } else if (go_) {
      e.preventDefault();
      if (!e.repeat) stack ? drop() : startStack();
    } else if (k === 'KeyC' && stack && !e.repeat) cage();
    else {
      const d = /^Digit([1-4])$/.exec(k);
      if (d && !e.repeat) pickBet(STACK_BETS[d[1] - 1]);
    }
  }

  // what your keys and mouse do right now (controls.js, the card in the corner)
  function controls() {
    if (!atCab()) return [['Click / F', 'step up to the cabinet you look at'], ['WASD', 'walk'], ['Mouse', 'look around']];
    if (at === 'bonk')
      return bonk
        ? [['Click', 'bonk the face under the crosshair'], ['1–9', 'bonk by number (7 8 9 at the back)']]
        : [['Space / ▲', `play · ${money(BONK.entry)}`], ['Mouse', 'look round the cabinet']];
    return stack ? [['Click / Space', 'drop the chip'], ['C / big button', 'push it to the cage']] : [['1–4 / deck', 'pick a bet'], ['Space / big button', 'stack']];
  }

  // ---------- 📱 the phone app: the games are on the floor now, so it walks you over ----------
  const app = {
    id: 'arcade',
    label: 'Arcade',
    emoji: '🕹️',
    html: (header) => `${header('Arcade', 'two cabinets past the slots')}
      <div class="ph-scroll ar">
        <button type="button" class="ar-card bonk" data-ar="go"><span>👊</span><b>SPOT ME, BRO</b><small>Daves pop out of slot machines asking to borrow money. Bonk them first. ${money(BONK.entry)} · ${BONK.secs} seconds.</small></button>
        <button type="button" class="ar-card tower" data-ar="go"><span>🗼</span><b>STACK THE HOUSE</b><small>Drop chips on a wobbly tower: +${STACK.step}× a chip, up to ×${STACK.cap}. Push it to the cage before it falls.</small></button>
        <p class="ar-owed">🍺 Dave owes you <b>${money(dave.owed())}</b></p>
        <button type="button" class="btn gold wide" data-ar="go">🚶 Walk me to the arcade</button>
        <p class="ar-foot">The cabinets are in the 🕹️ ARCADE, the little neon room off the west wall, past the slots. Skill games! The house still has an edge. It's called "you".</p>
      </div>`,
    click(t) {
      if (t.dataset.ar !== 'go') return false;
      const why = blocked('arcade');
      if (why) toast(why);
      else if (go) go();
      else toast("🕹️ The arcade is the little neon room off the west wall, past the slots.");
      return true;
    },
  };

  // 🔧 for poking at from the console: casino.arcade.state(); casino.arcade.at('stack') steps you up
  // to that cabinet (once you're in the room: casino.go('arcade') walks you there)
  window.casino ??= {};
  window.casino.arcade = {
    state: () => ({
      built: !!room,
      at,
      atCabinet: atCab(),
      bonk: bonk && { score: bonk.score, left: +(BONK.secs - secs()).toFixed(1), up: [...bonk.up].filter(([, p]) => p).map(([i, p]) => [i + 1, p.kind]) },
      stack: stack && { bet: stack.bet, chips: stack.xs.length - 1, mult: stackMult(stack.xs.length - 1), swing: +stack.th.toFixed(3) },
      last,
      said: { ...said },
    }),
    at(which) {
      const w = room?.wing;
      if (!w?.inside) return 'walk in first: casino.go("arcade")';
      if (bonk || stack || w.seat > 0) return 'already at ' + at;
      at = which === 'stack' ? 'stack' : 'bonk';
      room.use(at);
      return sitDown(w) ? 'at ' + at : 'too far away';
    },
    room: () => room,
  };

  return {
    app,
    /** the wing's: build the room (main.js, inside world.js buildIn) */
    open,
    /** the wing's: knocked out mid-round, the round's over where it stands and you're off the cabinet
     *  (the room stays built) */
    close() {
      walkAway();
      if (room?.wing?.sitting) standUp();
    },
    isOpen: () => !!room,
    /** a round's on: you're held at the cabinet till it's over */
    busy: () => !!(bonk || stack),
    key,
  };
}
