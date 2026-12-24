// 🍺 BEER PONG VS DAVE: the drunkest game in the casino, in the bar's back room.
// Bet chips, then take turns with Dave: your hand follows the mouse (that's your aim), then hold,
// pull back and flick to lob the ball at his six cups. Sink one and HE drinks; he sinks one of yours and YOU drink (a free pong beer, straight onto
// your drink stack). The drunker you get, the more your aim reticle sways in a figure-8 and the room
// with it. Dave gets better when tipsy, peaks ("I'm in the zone"), then falls apart ("…what zone").
// House rules: a bounce shot counts double, one re-rack at three cups, and if you sink his last cup
// while he's properly gone he might offer double or nothing. Win pays 2×. The maths: pong-math.js.

import * as THREE from 'three';
import { PongRoom, STAND_SPOT, BOX } from './pong3d.js';
import { celebrate, winLevel, fxActive } from './fx.js';
import { emit } from './events.js';
import { immerse } from './room3d.js';
import { standUp, toWorld } from './world.js';
import { CardRoom } from './cardroom3d.js';
import { acted, spent } from './cardfx3d.js';
import * as powerups from './powerups.js';
import { notice, speech } from './paper3d.js';
import { rack, launchTo, simulate, aimFromDrag, landing, wobble, tremble, daveAim, daveLevel, nearestCup, AIM_X, BOARD_AT, IN_THE_WAY } from './pong-math.js';

const money = (n) => '$' + Math.round(n).toLocaleString('en-US');
const pick = (a) => a[(Math.random() * a.length) | 0];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const CHIPS = [5, 25, 100, 500, 1000];
const HINT_THROWS = 2; // the dotted arc, for your first couple of throws (ever)
const PONG_BEER = { emoji: '🍺', name: 'Pong Beer', abv: 1 };
const DEAD_ZONE = 0.08; // a drag shorter than this is a change of heart, not a throw
const CLICK_PX = 8; // moved less than this between press and let-go: a plain click, a medium lob
const MEDIUM = 0.5; // that lob's power (and where the reticle sits while you're just aiming)
const FLICK_MS = 160; // a flick forward keeps the wind-up you had just before it
const REACH = 0.75; // the middle 3/4 of the screen sweeps your hand right across your end of the table
const locked = () => !!document.pointerLockElement; // the casino has the mouse: we get its movements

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

const KING = ['THREE?! since WHEN. who says THREE', 'that is cheating. that is literally cheating.', 'three cups. ok. so we are just making things up now.'];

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
  let sway = 1; // 🎯 Steady Hand: how much of the wobble's left, this game
  let steadied = false; // (and it's had its say about this game: a yes or a no, once)
  let props = null; // 🃏 what your power-ups leave in here (cardroom3d.js)
  let rig = ''; // 🧪 casino.pong.next('bounce')
  let drag = null; // the wind-up: { x0, y0, id, h, moved, p, hist: [[ms, p]…] }
  let kb = null; // keyboard aim { u, p }
  // 🖐️ the mouse, as a point on the screen: the real one with a free mouse, or (pointer locked, the
  // way the casino keeps it) one we move ourselves from the mouse's movements
  const vp = { x: innerWidth / 2, y: innerHeight / 2 };
  const ptr = { x: 0, y: 0 }; // where that wants your hand: -1 … 1 across, -1 … 1 down … up
  const hand = { x: 0, y: 0, vx: 0, vy: 0 }; // where your hand actually is (it gets there, eventually)
  let cursor = ''; // the stage's cursor: none while the hand IS the cursor (free mouse only)
  let drawn = ''; // the phase the board last showed
  let thrown = store.get('fr.pong', { throws: 0 }).throws;
  let timers = [];
  let met = false;
  let wasInside = false; // (in the casino: Dave says hello when you walk in, not when the room's built)

  const $ = (s) => el.querySelector(s);
  const drunk = () => booze?.level?.() || 0;
  const dLevel = () => daveLevel(daveDrinks, daveStart);
  const later = (ms, fn) => timers.push(setTimeout(() => el && fn(), ms));

  function banner(text, cls = '') {
    notice(`🍺 ${text}`, { ms: 1800, tone: cls });
  }

  const talk = speech((v) => !!room && !!el && room.daveHead(v));
  function say(line) {
    if (!el || !room) return;
    talk.say(line, 2.4);
    sound.blip(260 + Math.random() * 80, 0.06, 'square', 0.03); // "bro"
  }

  // ---------- 🃏 your power-ups at the table ----------
  const inRoom = (x, y, z) => (room?.wing ? toWorld(room.wing, new THREE.Vector3(x, y, z)) : null);
  const mySway = () => {
    const w = wobble(drunk(), performance.now() / 1000);
    return { x: w.x * sway, dist: w.dist * sway };
  };
  /** 🎯 Your turn, and the reticle's wandering for the first time this game: does today's card money run
   *  to a steady hand? (Sober there's nothing to steady: the card keeps quiet, and costs nothing.) */
  function steadyUp() {
    const c = !steadied && drunk() > 0 && powerups.fx('steady');
    if (!c) return;
    steadied = true;
    if (powerups.allow(c.worth * bet, 'steady')) {
      sway = c.sway;
      const at = new THREE.Vector3(0, 1.22, -0.55);
      acted('steady', { line: `${Math.round((1 - c.sway) * 100)}% less wobble this game`, from: inRoom(0, 1.2, -0.5) });
      props?.pop('target', { at, size: 0.26, secs: 2.4, rise: 0.05 });
      [1047, 1047, 1568].forEach((f, i) => sound.blip(f, 0.07, 'sine', 0.07, 0.2 + i * 0.12)); // locked on
      room.steady = true;
      room.setSteady(powerups.rank('steady'));
    } else spent('steady');
  }
  /** A new rack: whatever it did for the last game is over. */
  function unsteady() {
    sway = 1;
    steadied = room.steady = false;
    room.setSteady(0);
  }
  /** 🏓 The house rules on the wall, as they are for you. */
  function rules() {
    const s = el && $('.pg-title small');
    const t = `vs Dave · bounce = ${powerups.fx('bounce')?.cups ?? 2} cups · win pays 2×`;
    if (s && s.textContent !== t) s.textContent = t;
    if (room && (powerups.has('bounce') || powerups.has('steady'))) (props ??= new CardRoom(room)).prep('target');
  }
  powerups.onPick(() => setTimeout(rules, 1500));
  /** 🧪 An aim that bounces in, if there is one. */
  function bounceAim() {
    for (let d = 0.7; d < 1.4; d += 0.01)
      for (let x = -0.14; x <= 0.14; x += 0.02) {
        const s = simulate(launchTo(1, x, d), cups.dave);
        if (s.sunk >= 0 && s.bounces) return s;
      }
    return null;
  }

  // ---------- 🖥️ the scoreboard and the bar ----------
  // Just the balance on the board, kept up with whatever you win or lose out in the casino (main.js
  // render()): the back room's built behind the loading curtain, long before you walk in, and the
  // board said $1,000 till you racked em up
  function showBalance() {
    if (!el) return;
    const b = $('.pg-bal');
    const text = money(getBalance());
    if (b && b.textContent !== text) b.textContent = text;
  }
  function render() {
    if (!el) return;
    $('.pg-bal').textContent = money(getBalance());
    $('.pg-bet').textContent = money(bet);
    $('.pg-chips').hidden = phase !== 'bet';
    $('.pg-you').textContent = '🥤'.repeat(cups.you.length) || '—';
    $('.pg-dave').textContent = '🥤'.repeat(cups.dave.length) || '—';
    $('.pg-dlevel').textContent = ['😐 sober-ish', '🙂 warming up', '😎 IN THE ZONE', '🥴 …what zone', '🤪 gone'][dLevel()];
    $('.pg-score').hidden = phase === 'bet';
    drawn = phase;
    $('.pg-phase').textContent =
      phase === 'bet' ? 'Bet, then rack em up' :
      phase === 'you' ? (matchMedia('(pointer: coarse)').matches ? 'Your throw: touch to aim, pull down, let go' : 'Your throw: the mouse moves your hand · hold, pull back, flick & let go (or ←→↑↓ + Space)') :
      phase === 'dave' ? "Dave's throw…" : phase === 'offer' ? 'Double or nothing?' : '';
    $('.pg-actions').innerHTML =
      phase === 'bet'
        ? `<button type="button" class="btn" data-act="leave">${room?.wing ? '🚶 Step back' : '🚪 Back to the bar'}</button>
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
      // 👯 a friend at this end of the table: it's their game against Dave (others3d.js)
      if (room?.wing?.takenBy) return toast(`🍺 Taken: ${room.wing.takenBy} is playing Dave. Wait your turn.`);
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
    rules();
    unsteady();
    sound.blip(523, 0.08, 'triangle', 0.07);
    sound.blip(784, 0.1, 'triangle', 0.07, 0.08);
    yourTurn();
  }

  function yourTurn() {
    phase = 'you';
    drag = kb = null;
    // (your hand comes back up to a comfy height; across, it stays where you left it)
    if (locked()) vp.y = innerHeight / 2;
    ptr.y = 0;
    room.rest();
    room.drunk = drunk();
    steadyUp();
    render();
  }

  /** The aim right now, with the drunk wobble on it: where the reticle is. */
  function aimNow(u, p) {
    const a = aimFromDrag(u, p);
    const w = mySway();
    return { x: a.x + w.x, dist: a.dist + w.dist };
  }

  /** Something else has the screen (the phone, the settings, a dialog): the mouse isn't ours. */
  const elsewhere = () => ['phone-on', 'settings-on'].some((c) => document.body.classList.contains(c)) || !!document.querySelector('dialog[open]');
  /** Your throw, and you're at your end of the table to make it. */
  const throwing = () => !!el && !!room && phase === 'you' && room.atTable && !elsewhere();

  // your hand chases the mouse on a spring: snappy sober; drunk, it lags, overshoots and wanders
  // (like your finger on the phone, phone3d.js)
  function steer(dt) {
    const mine = phase === 'you';
    const tx = mine ? (kb ? -kb.u : ptr.x) : 0;
    const ty = !mine || kb ? 0 : drag ? hand.y : ptr.y; // (winding up, the pull's in charge of up and down)
    const d = clamp(drunk() / 4, 0, 1);
    const w = 18 - 10 * d; // stiffness
    const z = 1 - 0.6 * d; // damping: 1 lands spot on, drunk overshoots
    const step = Math.min(dt || 0, 0.1);
    const n = Math.max(1, Math.ceil(step * 120));
    const h = step / n;
    for (let i = 0; i < n; i++) {
      hand.vx += (w * w * (tx - hand.x) - 2 * z * w * hand.vx) * h;
      hand.vy += (w * w * (ty - hand.y) - 2 * z * w * hand.vy) * h;
      hand.x += hand.vx * h;
      hand.y += hand.vy * h;
    }
    // the room's hand, with the reticle's figure-8 on top (so the two sway together)
    const wb = mySway();
    room.handX = hand.x + wb.x / AIM_X;
    room.handY = hand.y + wb.dist * 3;
  }

  /** How hard you'd throw if you let go now: the wind-up, or (mid-flick) the wind-up just before it. */
  function power(g) {
    const now = performance.now();
    return g.hist.reduce((m, [t, p]) => (now - t <= FLICK_MS ? Math.max(m, p) : m), g.p);
  }

  /** A free mouse: the hand's the cursor while it's your throw, and you get the arrow back after.
   *  (Locked, there's no arrow to hide.) */
  function setCursor(on) {
    const c = on ? 'none' : '';
    if (c === cursor || !el) return;
    cursor = c;
    $('.pg-stage').style.cursor = c;
  }

  // every frame (from the room): you walking in, and your aim
  function tick(dt) {
    if (!room) return; // (closing: the room's still fading out)
    if (room.wing) {
      const inside = !!room.wing.inside;
      if (inside && !wasInside) greet();
      wasInside = inside;
    }
    // the board on the stand says whose throw it is, every frame it's in view: never a turn behind
    if (drawn !== phase) render();
    steer(dt);
    const aiming = phase === 'you' && room.atTable;
    setCursor(aiming && !elsewhere() && !locked());
    if (!aiming) return (room.pull = 0);
    // the aim is where your hand is; the power, your wind-up (just aiming: where a click would go)
    const p = drag ? power(drag) : kb ? kb.p : MEDIUM;
    room.pull = (drag || kb) && p >= DEAD_ZONE ? p : 0; // your arm draws back with the power
    if (p < DEAD_ZONE && !(drag && drag.moved < CLICK_PX)) return room.aim(null);
    const a = aimNow(-hand.x, p >= DEAD_ZONE ? p : MEDIUM);
    room.aim(landing(1, a.x, a.dist), thrown < HINT_THROWS ? simulate(launchTo(1, a.x, a.dist), cups.dave).path : null);
  }

  /** What the keys and the mouse do right now, for the controls card in the corner: [[key, what]…] */
  function controls() {
    if (!el || !room) return [];
    if (!room.atTable) return [['F', 'step up to the table'], ['WASD', 'walk round the back room']];
    if (phase === 'bet') return [['Board', 'chips, then RACK EM UP'], ['Space', 'rack em up'], ['Esc', 'step back']];
    if (phase === 'you')
      return [
        ['Mouse', 'move your hand: that is your aim'],
        ['Hold + pull back', 'wind up (further = harder)'],
        ['Flick + let go', 'throw'],
        ['Click', 'a medium lob'],
        ['←→↑↓ + Space', 'aim and throw by keys'],
        ...(cups.dave.length === 3 && !reracked ? [['R', 're-rack his cups']] : []),
        ['Esc ×2', 'walk off (Dave wins)'],
      ];
    if (phase === 'offer') return [['Board', 'take it, or double or nothing']];
    if (phase === 'done') return [['…', 'racking up the next one']];
    return [['…', phase === 'dave' ? "Dave's throw: brace" : 'in the air…'], ['Esc ×2', 'walk off (Dave wins)']];
  }

  function throwYours(u, p) {
    if (phase !== 'you') return;
    if (p < DEAD_ZONE) return room.aim(null);
    const a = aimNow(u, p);
    const tr = tremble(drunk());
    const sim = (rig === 'bounce' && bounceAim()) || simulate(launchTo(1, a.x + tr.x, a.dist + tr.dist), cups.dave);
    rig = '';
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
    if (!el || (phase !== 'flying' && phase !== 'dave')) return; // (you walked off while it was in the air)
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
    let n = sim.bounces && cups[target].length > 1 ? 2 : 1;
    // 🏓 Bounce King: yours take three, if there's a third (and it fits under today's cap)
    const king = who === 'you' && n === 2 && cups.dave.length > 2 && powerups.fx('bounce');
    if (king) powerups.allow(king.worth * bet, 'bounce') ? (n = king.cups) : spent('bounce');
    const hit = cups[target][sim.sunk];
    removeCup(target, sim.sunk);
    if (n >= 2) {
      for (let k = 1; k < n; k++) later(350 * k, () => cups[target].length && removeCup(target, nearestCup(cups[target], hit)));
      banner(`BOUNCE! ×${n}`, 'win');
      if (who === 'you') emit('pong', { type: 'bounce' });
      if (n > 2) {
        acted('bounce', { line: 'Three cups! Dave calls it cheating', from: inRoom(hit.x, 1.0, hit.z) });
        const at = new THREE.Vector3(0, 1.25, -0.8);
        props?.pop('pongball', { at, from: new THREE.Vector3(hit.x, 0.9, hit.z), size: 0.28, secs: 2.6, spin: 2, rise: 0.2 });
        [784, 988, 1175, 1568].forEach((f, i) => sound.blip(f, 0.12, 'triangle', 0.08, 0.2 + i * 0.17)); // one, two, three!
      }
    } else banner(who === 'you' ? 'IN THE CUP!' : 'DAVE SINKS ONE', who === 'you' ? 'win' : 'lose');
    render();
    later(n >= 2 ? 100 + 350 * (n - 1) : 50, () => {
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
    later(400, () => say(pick(after > before && after === 2 ? SAY.zone : after > before && after >= 3 ? SAY.past : n > 2 ? KING : bounced ? SAY.bounce : SAY.youSink)));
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

  // you stepped back from the table mid-game (world.js standUp): Dave wins by forfeit. After the
  // game ('done', or his double-or-nothing offer) you just walk off with what you won
  function forfeit() {
    if (!el || phase === 'bet') return;
    const playing = phase === 'you' || phase === 'flying' || phase === 'dave';
    timers.forEach(clearTimeout);
    timers = [];
    onCancel();
    kb = null;
    if (playing) {
      onGame?.({ net: -bet, staked: bet, multiple: 0 });
      banner('FORFEIT', 'lose');
      say(pick(SAY.won));
      toast(`🍺 You walked off mid-game. Dave wins by forfeit and keeps the ${money(bet)}. He is telling everyone.`);
    }
    reset();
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
    else if (act === 'leave') return leave();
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

  // 🖐️ the mouse is your hand: left / right moves it (and your aim) across your end of the table,
  // up / down raises and lowers it. Hold the button and pull back toward you to wind up (further
  // back, harder), then flick forward and let go. A plain click: a medium lob where you're pointing.
  // With the mouse locked (the casino keeps it) we move a point of our own from its movements; with
  // a free mouse or a finger, it's just where the pointer is.
  function point(across = true, upDown = true) {
    if (across) ptr.x = clamp((vp.x / innerWidth) * 2 - 1, -REACH, REACH) / REACH;
    if (upDown) ptr.y = clamp(1 - (vp.y / innerHeight) * 2, -REACH, REACH) / REACH;
  }
  function nudge(dx, dy) {
    // locked: the point can't wander off past your reach (so coming back is instant)
    const rx = (innerWidth * REACH) / 2;
    vp.x = clamp(vp.x + dx, innerWidth / 2 - rx, innerWidth / 2 + rx);
    if (drag) vp.y = clamp(vp.y + dy, drag.y0 - drag.h, drag.y0 + drag.h);
    else vp.y = clamp(vp.y + dy, innerHeight * (1 - REACH) / 2, innerHeight * (1 + REACH) / 2);
  }
  function dragAt() {
    drag.moved = Math.max(drag.moved, Math.hypot(vp.x - drag.x0, vp.y - drag.y0));
    drag.p = clamp((vp.y - drag.y0) / drag.h, 0, 1);
    const now = performance.now();
    drag.hist.push([now, drag.p]);
    while (drag.hist.length > 1 && now - drag.hist[0][0] > FLICK_MS * 2) drag.hist.shift();
  }
  function press(id, free) {
    kb = null;
    // full power is a good long pull (with a free mouse: or as far as the screen goes from there)
    const tall = Math.min(innerHeight, 720) * 0.4;
    const h = free ? Math.max(120, Math.min(tall, innerHeight - vp.y - 12)) : tall;
    drag = { x0: vp.x, y0: vp.y, id, h, moved: 0, p: 0, hist: [] };
  }
  function release() {
    dragAt();
    const g = drag;
    drag = null;
    if (g.moved < CLICK_PX) return throwYours(-hand.x, MEDIUM); // a click: a medium lob
    const p = power(g);
    if (p < DEAD_ZONE) return room?.aim(null); // pulled back, then thought better of it
    throwYours(-hand.x, p);
  }

  // a free mouse (or a finger) on the stage
  function onDown(e) {
    if (locked() || !throwing() || (e.pointerType === 'mouse' && e.button !== 0)) return;
    vp.x = e.clientX;
    vp.y = e.clientY;
    // a finger: your hand goes where you touched. A mouse: it's there already
    point(true, e.pointerType !== 'mouse');
    press(e.pointerId, true);
    e.currentTarget.setPointerCapture?.(e.pointerId);
  }
  function onMove(e) {
    if (locked()) return;
    if (drag?.id === e.pointerId) {
      vp.x = e.clientX;
      vp.y = e.clientY;
      point(true, false); // still steering across while you wind up
      return dragAt();
    }
    if (drag || e.pointerType === 'touch' || !throwing()) return;
    if (kb && Math.abs(e.movementX || 0) + Math.abs(e.movementY || 0) < 3) return; // (a nudge doesn't take over from the arrows)
    kb = null;
    vp.x = e.clientX;
    vp.y = e.clientY;
    point();
  }
  function onUp(e) {
    if (locked() || drag?.id !== e.pointerId) return;
    vp.x = e.clientX;
    vp.y = e.clientY;
    point(true, false);
    release();
  }
  const onCancel = () => {
    drag = null;
    room?.aim(null);
    if (room) room.pull = 0;
    setCursor(false);
  };

  // the mouse locked: its movements come to the document, and its clicks are re-sent from the middle
  // of the screen (fpcontrols.js) to whatever's there: the casino's canvas, or a console (.in-3d)
  const onLockMove = (e) => {
    if (!locked() || !throwing()) return;
    const dx = e.movementX || 0;
    const dy = e.movementY || 0;
    if (kb && Math.abs(dx) + Math.abs(dy) < 3) return;
    kb = null;
    nudge(dx, dy);
    point(true, !drag);
    if (drag) dragAt();
  };
  const onLockDown = (e) => {
    if (!locked() || !throwing() || drag || e.button !== 0) return;
    if (e.target?.closest?.('.in-3d, button')) return; // (a click on the board is for the board)
    press('lock', false);
  };
  const onLockUp = (e) => {
    if (!locked() || drag?.id !== 'lock' || e.button !== 0) return;
    if (phase !== 'you') return (drag = null);
    release();
  };
  // (lost the lock mid-wind-up, Esc or alt-tab: that throw's off)
  const onLockChange = () => drag?.id === 'lock' && !locked() && onCancel();

  /** Keys: ←/→ aim, ↑/↓ power, Space throws (or racks em up), R re-racks, Esc leaves between games. */
  function key(e) {
    if (!el) return;
    if (['phone-on', 'settings-on'].some((c) => document.body.classList.contains(c)) || document.querySelector('dialog[open]')) return;
    const k = e.code;
    const arrows = { ArrowLeft: [0.1, 0], ArrowRight: [-0.1, 0], ArrowUp: [0, 0.05], ArrowDown: [0, -0.05] }; // your hand left / right, harder / softer
    if (arrows[k] && phase === 'you') {
      e.preventDefault();
      kb ??= { u: -hand.x, p: MEDIUM }; // (from wherever the mouse left your hand)
      kb.u = clamp(kb.u + arrows[k][0], -1, 1);
      kb.p = clamp(kb.p + arrows[k][1], 0, 1);
    } else if (e.repeat) return;
    else if (k === 'Space' || k === 'Enter') {
      e.preventDefault();
      if (phase === 'bet') start();
      else if (phase === 'you' && !drag) throwYours(kb?.u ?? -hand.x, kb?.p ?? MEDIUM);
    } else if (k === 'KeyR') rerack();
    else if (k === 'Escape' && phase === 'bet') {
      e.preventDefault();
      leave();
    }
  }

  // ---------- 🚪 the room ----------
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
    onOpen?.();
    room = new PongRoom($('.pg-stage'), { look: store?.get('fr.look', undefined) });
    room.onTick = tick;
    room.controls = controls; // (the controls card in the corner reads this)
    room.wantsMouse = throwing; // true: the mouse is your throwing hand, not your head (fpcontrols.js)
    // the chalkboard you bet on: on a stand at your left hand, just off the corner of the table
    const BOARD = [BOARD_AT[0], room.eye - 0.68, BOARD_AT[1]];
    view3d = immerse(room, el, {
      // 🚶 walk round the back room between games (say hi to Dave). To play you step up to your end
      // of the table (click it, or F) and stand there: the game's view is your own eyes, and F again
      // steps you back, once the game's over
      walk: {
        floor: 0, eye: room.eye, speed: 1.5, run: 3.2, back: 1.3, bounds: { rect: BOX },
        colliders: IN_THE_WAY,
        seat: { at: STAND_SPOT, stand: true, label: '🍺 <b>Step up to the table</b>', busy: '🍺 Finish the game. Dave is watching your cups.' },
      },
      canWalk: () => phase === 'bet',
      onExit: () => close(),
      // F twice mid-game: you step back, and that's a forfeit (world.js standUp)
      quit: () => forfeit(),
      quitSay: 'Dave wins by forfeit',
      state: () => `${phase}|${cups.you.length}|${cups.dave.length}`,
      panels: [
        { sel: '.pg-bottom', at: BOARD, world: true, width: 0.5, px: 560, tilt: 0.7, seated: true, glow: 0x3fe0ff },
        // on the back wall, either side of Dave: the house rules, and the score
        { sel: '.pg-title', at: [-0.95, 1.85, -2.14], world: true, width: 1, px: 320, tilt: 0, turn: -0.2, stand: false, glow: 0xff3fa8 },
        { sel: '.pg-score', at: [0.95, 1.85, -2.14], world: true, width: 0.8, px: 200, tilt: 0, turn: 0.2, stand: false, glow: 0x3fe0ff },
      ],
    });
    const st = $('.pg-stage');
    st.addEventListener('pointerdown', onDown);
    st.addEventListener('pointermove', onMove);
    st.addEventListener('pointerup', onUp);
    st.addEventListener('pointercancel', onCancel);
    document.addEventListener('mousemove', onLockMove);
    document.addEventListener('pointerdown', onLockDown);
    document.addEventListener('pointerup', onLockUp);
    document.addEventListener('pointerlockchange', onLockChange);
    el.addEventListener('click', onClick);
    requestAnimationFrame(() => el?.classList.add('on'));
    cups = { you: rack(1), dave: rack(-1) };
    room.setCups('you', cups.you);
    room.setCups('dave', cups.dave);
    room.drunk = drunk();
    props = null;
    rules();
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
          ? '🍺 Step up to your end of the table (F) and bet on the board. The mouse moves your hand: hold, pull back, flick and let go to throw. Every cup you lose, you drink.'
          : '🍺 The mouse moves your hand: hold, pull back, flick and let go to throw. Every cup you lose, you drink. Every cup he loses, he drinks.'));
    met = true;
  }

  // 🚪 done with Dave for now. Standalone that's out the door; in the casino the back room's a real
  // room you're stood in, so it stays put round you: you just step back from your end of the table
  function leave() {
    if (!el || phase !== 'bet') return;
    if (!room?.wing) return close();
    if (room.wing.sitting) standUp();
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
    cursor = '';
    document.removeEventListener('mousemove', onLockMove);
    document.removeEventListener('pointerdown', onLockDown);
    document.removeEventListener('pointerup', onLockUp);
    document.removeEventListener('pointerlockchange', onLockChange);
    timers.forEach(clearTimeout);
    timers = [];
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
    showBalance,
    /** 🧪 casino.pong.next('bounce'): your next throw bounces in, wherever you aim it */
    next: (how = 'bounce') => ((rig = how), `next throw: ${how}`),
    pause: () => (room?.pause(), onCancel()),
    resume: () => room?.resume(),
  };
}
