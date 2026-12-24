// 🎡 WHEEL OF MISFORTUNE: a TV game show that takes over the casino. About every 15 minutes at a
// quiet roulette table (if you have chips, and nothing else is happening) the producers pick you from
// the audience and walk you down to Studio 7, to the contestant's podium. From there, through your own
// eyes, in front of a full house: Chip Chipperson, host and sequin enthusiast, invites you to buy in
// (10% of your chips) or chicken out in front of everyone (two keys on your podium). Round 1: grab the
// giant wheel and pull it down (or hold the big red buzzer) and see where it stops: cash, BANKRUPT, or a
// joke prize like A GOAT. Round 2, DEAL OR DAVE: press DEAL for Chip's cash offer, or pick one of three
// briefcases held up by three sweating Daves. The maths, and the house's cut, live in gameshow-math.js.

import { Studio } from './gameshow3d.js';
import { celebrate, winLevel, youDied } from './fx.js';
import { emit } from './events.js';
import { toWorld } from './world.js';
import { acted, paidOut } from './cardfx3d.js';
import * as powerups from './powerups.js';
import { often } from './worldcards.js';
import { WEDGES, pickWedge, wedgeAt, openBox, buyIn, prizeValue, offer, shuffleCases, nextDelay, MIN_BALANCE } from './gameshow-math.js';

const money = (n) => '$' + Math.round(n).toLocaleString('en-US');
const pick = (a) => a[(Math.random() * a.length) | 0];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const FLICK = 0.055; // pegs/s per px/s of downward flick
const SPEED = [30, 150]; // pegs/s: the softest and hardest spin the wheel takes
const NUDGE = 250; // px/s: slower than this isn't a spin, it's a nudge

// ---------- 🎤 Chip Chipperson's material ----------
const LAND = {
  bankrupt: ['BANKRUPT! Oh, that is the worst one! Folks, this is why we do it live.', 'BANKRUPT! The wheel giveth, and mostly it taketh.'],
  goat: ['A GOAT! A real, live goat! Valued by our experts at one dollar.', 'A GOAT! He has a name, but he won\'t tell us what it is.'],
  cookies: ["A YEAR OF GRANDMA'S COOKIES! She baked them all this morning. She's very tired.", "GRANDMA'S COOKIES! Three hundred and sixty-five of them. In one tin."],
  car: ["DAVE'S CAR! I'm being told it's a shopping cart. Dave says it \"drives fine\".", "DAVE'S CAR! One careful owner. The owner was not careful."],
  x2: ['×2! Real money! Somebody check on our accountant!'],
  x3: ['×3! The wheel likes you! Nobody else does, but the wheel does!'],
  x5: ['×5! FIVE TIMES! Cut to the producer crying! Cut to the producer crying!'],
  again: ['SPIN AGAIN! The wheel wants more of you. So do we. Mostly the wheel.'],
  mystery: ["THE MYSTERY BOX! What's inside? Nobody knows. Legally, nobody is allowed to know."],
};
// (it's on its way round to its mark. It's early. It's never been late)
const GOAT_SAY = ["Say hello to the folks at home, buddy! …He's not going to say hello. He never says hello.", "Look at him! He's done four hundred shows. He's the only one here with a dressing room."];
const CASE_SAY = {
  10: ['×10! Dave is dabbing! Somebody stop Dave!', "×10! I've never seen a Dave this happy. Or this sweaty."],
  1: ['×1! You get exactly what it was worth. Which is… the prize. Congratulations?'],
  0: ['An IOU! Signed by Dave! Redeemable on the twelfth of never!', "An IOU from Dave. Frame it. That's all you can do with it."],
};
const INSURED = ["Hang on. Hang on! They're INSURED? Who sells BANKRUPT insurance? …Dave. It was Dave.", 'An UMBRELLA! Our lawyers have read the small print. All of it. We have to pay. Boo!'];
const WANT = { goat: 'a goat', cookies: "a year of Grandma's cookies", car: "Dave's car", box: 'a slightly smaller box' };
const PROMPT = ["Grab that wheel and give it a big pull downward! Or slap the big red buzzer. The harder, the more it spins. That's science.", "Give it a good yank, champ! Downward! Like you're starting a lawnmower! Or hold the buzzer, if you're scared of lawnmowers."];
// what your keys and mouse do right now (on the cue card clipped to your podium)
const ROWS = {
  buyin: [['Click', 'BUY IN or CHICKEN OUT, on your podium'], ['Enter / 1', 'buy in'], ['Esc / 2', 'chicken out']],
  spin: [['Drag ↓', 'grab the wheel and pull it down'], ['Hold', 'the red buzzer (or Space), let go to spin']],
  deal: [['Click', "a Dave's briefcase, or DEAL"], ['1 / 2 / 3', 'Dave 1, 2 or 3'], ['D / Enter', 'DEAL']],
  wait: [['Mouse', 'look around · Chip is talking'], ['T', 'your phone']],
};

/**
 * @param isIdle(ignorePhone)  nothing else is going on at the roulette table
 * @param take(amount, point) / give(amount, point)  chips off and onto your rack
 * @param onOpen / onClose  the studio takes over the screen (pause the wheel, disarm ALL IN)
 * @param onGoat()  you won a goat: take it home (false if you already have one)
 * @param place  the studio as a room of the casino (main.js venues): you're walked down to it
 */
export function createGameShow({ sound, toast, music, booze, levels, look, daveMet, getBalance, take, give, isIdle, onOpen, onClose, onGoat, place = null }) {
  let left = nextDelay(); // seconds at a quiet table until the producers come looking
  let live = false; // from being picked to the last chip landing
  let el = null; // the show's input layer (see-through in the casino: the studio is the screen)
  let studio = null;
  let flick = null; // a hand on the wheel: { id, samples: [[t, y]] }
  let launch = null; // the wheel is waiting for a spin: (pegs/s) => void
  let power = null; // the buzzer, held: { t0, raf }
  let answer = null; // keys are up on your podium: (id) => void
  let asked = []; // their ids, in order
  let phase = 'wait'; // for the controls card: buyin | spin | deal | wait
  let goat = false; // you won a goat tonight (it comes home with you, if you don't have one)
  let rig = null; // 🧪 where the next spin stops (casino.show('bankrupt'))

  const $ = (s) => el.querySelector(s);
  const reduced = () => document.body.classList.contains('reduce-motion');

  // ---------- 🔊 studio sounds (all synthesised, all original) ----------
  const fanfare = () => [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => sound.blip(f, i === 6 ? 0.9 : 0.16, 'square', 0.06, i * 0.13));
  const applause = (secs = 2) => {
    for (let i = 0; i < secs * 30; i++) sound.blip(1400 + Math.random() * 1600, 0.03, 'triangle', 0.025 + Math.random() * 0.03, Math.random() * secs);
  };
  const boo = () => [150, 135, 120, 160].forEach((f, i) => sound.blip(f, 1.4, 'sawtooth', 0.035, i * 0.12));
  // (and the audience: fifty-odd people breathing in at once, and fifty-odd people who've seen a goat)
  const gasp = () => {
    for (let i = 0; i < 16; i++) sound.blip(300 + i * 34 + Math.random() * 120, 0.12, 'triangle', 0.022, i * 0.022 + Math.random() * 0.03);
  };
  const laughter = (secs = 2) => {
    for (let k = 0; k < 9; k++) {
      const f = 190 + Math.random() * 260;
      const at = Math.random() * secs * 0.5;
      for (let i = 0; i < 6; i++) sound.blip(f * (1.12 - i * 0.035), 0.07, 'triangle', 0.02 * (1 - i * 0.1), at + i * 0.13);
    }
  };
  const chicken = () => [[700, 0], [650, 0.18], [700, 0.36], [980, 0.6]].forEach(([f, t]) => sound.blip(f, t > 0.5 ? 0.35 : 0.12, 'square', 0.06, t)); // bawk bawk bawk-AWK
  const bleat = () => [0, 0.09, 0.18, 0.27].forEach((t, i) => sound.blip(520 - i * 30, 0.1, 'sawtooth', 0.05, t));
  const chatter = (text) => {
    for (let i = 0; i < Math.min(14, text.length / 7); i++) sound.blip(170 + Math.random() * 110, 0.05, 'square', 0.025, i * 0.09);
  };

  // ---------- 🎤 Chip, the big words, the podium screen ----------
  async function say(text, ms = 2800) {
    if (!studio) return;
    studio.say(text);
    chatter(text);
    clearTimeout(say.t);
    say.t = setTimeout(() => studio && (studio.talking = false), Math.min(ms || 2200, 2200));
    if (ms) await wait(ms);
  }
  const banner = (text, cls = '') => studio?.banner(text, cls);
  function cheer(on = true, secs = 2) {
    studio.applause = on;
    studio.crowd = on ? 'cheer' : 'idle';
    if (on) applause(secs);
  }
  const pot = (text) => studio?.screen(text);

  /** Keys on your podium; resolves with the id of the one you press (or `timeout` after `ms`). */
  function choose(buttons, { ms = 0, timeout = null, as = 'buyin' } = {}) {
    return new Promise((resolve) => {
      asked = buttons.map(([id]) => id);
      phase = as;
      studio.buttons(buttons.map(([id, label, cls = '']) => ({ id, label, cls })));
      let timer = 0;
      answer = (id) => {
        if (!asked.includes(id)) return;
        clearTimeout(timer);
        answer = null;
        asked = [];
        phase = 'wait';
        studio?.press(id);
        sound.blip(900, 0.05, 'triangle', 0.08);
        resolve(id);
      };
      if (ms) timer = setTimeout(() => answer?.(timeout), ms);
    });
  }

  // ---------- 🎡 spinning the wheel: grab it and pull down, or hold the buzzer and let go ----------
  function spinRound() {
    return new Promise((resolve) => {
      phase = 'spin';
      studio.spinReady(true);
      el.classList.add('spin-ready');
      launch = (v) => {
        launch = null;
        phase = 'wait';
        el?.classList.remove('spin-ready');
        if (!studio) return;
        studio.spinReady(false);
        const v0 = Math.max(SPEED[0], Math.min(SPEED[1], v));
        const w = WEDGES.find((x) => x.id === rig) || pickWedge();
        rig = null;
        studio.spin(v0, w.start + 0.2 + Math.random() * (w.pegs - 0.4), (k) => sound.tick(k), () => resolve(wedgeAt(-studio.theta)));
        sound.blip(220, 0.25, 'sawtooth', 0.05);
      };
    });
  }
  const tick = (k) => sound.tick(k);
  function onDown(e) {
    if (!studio || e.button > 0) return;
    sound.ensure?.();
    const hit = studio.clicks.at(e.clientX, e.clientY)?.id;
    if (hit === 'spin' && launch) return powerDown();
    if (answer && hit != null && asked.includes(hit)) return answer(hit);
    if (!launch || hit !== 'wheel') return;
    // your hand on the wheel
    flick = { id: e.pointerId, samples: [[performance.now(), e.clientY]] };
    studio.lookFree = false;
    e.currentTarget.setPointerCapture?.(e.pointerId);
  }
  function onMove(e) {
    if (!studio) return;
    const hot = studio.aim(e.clientX, e.clientY);
    $('.gs-stage').style.cursor = flick ? 'grabbing' : launch && hot === 'wheel' ? 'grab' : hot != null && hot !== 'wheel' ? 'pointer' : '';
    if (flick?.id !== e.pointerId) return;
    const s = flick.samples;
    const dy = e.clientY - s[s.length - 1][1];
    s.push([performance.now(), e.clientY]);
    if (s.length > 12) s.shift();
    studio.nudge(Math.max(0, dy) * 0.03, tick); // the wheel follows your hand down
  }
  function onUp(e) {
    if (flick?.id !== e.pointerId) return;
    const s = flick.samples;
    flick = null;
    if (studio) studio.lookFree = true;
    const now = performance.now();
    const first = s.find(([t]) => now - t < 140) || s[s.length - 1];
    const v = ((e.clientY - first[1]) / Math.max(16, now - first[0])) * 1000;
    if (v >= NUDGE) launch?.(v * FLICK);
    else if (e.clientY - s[0][1] > 12) say(pick(["That's not a spin, that's a nudge! Put some arm into it!", 'Gently does it? NO! Not on this show!']), 0);
  }
  function powerDown() {
    if (!launch || power) return;
    power = { t0: performance.now() };
    const meter = () => {
      if (!power) return;
      const u = (performance.now() - power.t0) / 1100;
      power.p = 1 - Math.abs((u % 2) - 1); // up and down, until you let go
      studio?.power(power.p);
      power.raf = requestAnimationFrame(meter);
    };
    meter();
  }
  function powerUp() {
    if (!power) return;
    cancelAnimationFrame(power.raf);
    const p = power.p || 0;
    power = null;
    studio?.power(null);
    launch?.(SPEED[0] + p * (SPEED[1] - SPEED[0]));
  }

  // ---------- 📺 the show ----------
  /** Somewhere in the studio, as the casino's got it (for a card's own moment, cardfx3d.js). */
  const inHall = (at) => (studio?.wing ? toWorld(studio.wing, at) : null);
  /** ☂️ Bankrupt Insurance: the day's first BANKRUPT hands you the buy-in back. What it paid. */
  async function insured(stake) {
    if (!powerups.has('insurance')) return 0;
    const paid = powerups.capLeft() > 0 && powerups.once('insurance') ? powerups.money(stake, 'insurance') : 0;
    if (!paid) return paidOut('insurance', 0), 0;
    const at = studio.umbrella();
    [392, 523, 659, 784, 1047].forEach((f, i) => sound.blip(f, 0.16, 'triangle', 0.09, i * 0.09));
    for (let i = 0; i < 26; i++) sound.blip(2200 + Math.random() * 1800, 0.02, 'triangle', 0.02, 0.5 + Math.random() * 2); // (rain on an umbrella)
    pot(`☂️ INSURED ${money(paid)}`);
    paidOut('insurance', paid, { line: 'Your buy-in back. You were covered', from: inHall(at) });
    give(paid, { x: innerWidth / 2, y: innerHeight * 0.35 });
    await say(pick(INSURED), 3600);
    return paid;
  }

  async function run() {
    cheer(true, 2.5);
    if (powerups.has('insurance')) studio.props.prep('umbrella');
    if (powerups.has('favourite')) studio.favourite();
    await say("Welcome back to WHEEL! OF! MISFORTUNE! I'm your host, Chip Chipperson!");
    cheer(false);
    if (booze.level() >= 2) await say("Our contestant has been enjoying the bar. Let's hear it for the bar tab!", 2400);
    const stake = buyIn(getBalance());
    pot(`BUY-IN ${money(stake)}`);
    say(`Tonight's contestant is… YOU! It's ${money(stake)} to play. That's ten percent of everything you own. Our lawyers say that's fine.`, 0);
    const c = await choose([['in', `🎡 BUY IN ${money(stake)}`, 'gold'], ['chicken', '🐔 CHICKEN OUT']], { ms: 30000, timeout: 'chicken', as: 'buyin' });
    if (c === 'chicken' || !take(stake, { x: innerWidth / 2, y: innerHeight * 0.6 })) {
      studio.audience('laugh', 1.4); // (first they laugh. Then they remember they came to see a wheel)
      studio.crowd = 'boo';
      laughter(1);
      boo();
      chicken();
      emit('show', { type: 'chicken' });
      pot('🐔');
      await say(c === 'chicken' ? 'Ohhh! Folks, we have a CHICKEN! Bawk bawk! Roll the ad break!' : "You can't afford the buy-in? On MY show? Security!", 3200);
      return finish(stake, null);
    }
    sound.chip();

    // 🎡 round 1
    let w;
    do {
      say(pick(PROMPT), 0);
      w = await spinRound();
      banner(`${w.emoji} ${w.label}`, w.id === 'bankrupt' ? 'lose' : w.cash ? 'win' : '');
      emit('show', { type: w.id });
      if (w.id === 'again') await say(LAND.again[0], 2200);
    } while (w.id === 'again');

    if (w.id === 'bankrupt') {
      studio.crowd = 'boo';
      studio.react('facepalm');
      gasp();
      pot('💀 BANKRUPT');
      boo();
      sound.boom?.(0.3);
      await say(pick(LAND.bankrupt), 3200);
      return finish(stake, 0, true, await insured(stake));
    }
    const goatOn = () => (studio.goat(bleat), laughter(3), (goat = true));
    if (w.id === 'goat') goatOn(); // (it trots on while Chip's still announcing it)
    else if (w.id === 'cookies' || w.id === 'car') (studio.audience('laugh', 3), laughter());
    await say(pick(LAND[w.id]), 2800);
    let prize = w;
    if (w.id === 'mystery') {
      studio.audience('tense', 1.4);
      for (let i = 0; i < 6; i++) sound.blip(300 + i * 80, 0.12, 'triangle', 0.06, i * 0.15); // drumroll-ish
      await wait(1000);
      prize = openBox();
      banner(`${prize.emoji} ${prize.label}`, prize.cash ? 'win' : '');
      emit('show', { type: prize.id === 'goat' ? 'goat' : 'box' });
      if (prize.id === 'goat') goatOn();
      await say(prize.cash ? `It's ${prize.label}! The box was full of money! Who packed this box?` : prize.id === 'goat' ? "It's… another goat. How did a goat get in a box? How did a goat get in ANY of this?" : "It's a slightly smaller box! We'll value it for you. Generously-ish.", 3000);
    }
    if (prize.id === 'goat') await say(pick(GOAT_SAY), 3200); // (its moment. Nobody else comes on till it's had it)
    const value = prizeValue(prize, stake);
    if (prize.cash) {
      cheer(true, 3);
      studio.react('flex');
      pot(`💰 ${money(value)}`);
      await say(`That's ${money(value)} in cold, hard chips! Take it before the wheel changes its mind!`, 3000);
      return finish(stake, value);
    }

    // 💼 round 2: DEAL OR DAVE
    pot(`PRIZE ${prize.emoji} ${money(value)}`);
    studio.bringDaves();
    await say(`But do you really want ${WANT[prize.id]}? Of course not! Let's play… DEAL! OR! DAVE!`, 3200);
    cheer(true, 1.5);
    await say(`Three Daves. Three briefcases. One holds ×10 your prize, one holds ×1, and one holds an IOU from Dave.${daveMet() ? ' You know what those are worth.' : ''}`, 3600);
    cheer(false);
    const cases = shuffleCases();
    const deal = offer(value);
    pot(`OFFER ${money(deal)}`);
    say(`The studio offers you ${money(deal)}, right now, in chips. So… DEAL? Or pick a Dave's briefcase?`, 0);
    const choice = await choose([['deal', `🤝 DEAL ${money(deal)}`, 'gold'], ['0', '💼 DAVE 1'], ['1', '💼 DAVE 2'], ['2', '💼 DAVE 3']], { as: 'deal' });
    let payout;
    if (choice === 'deal') {
      payout = deal;
      cheer(true, 2);
      emit('show', { type: 'deal' });
      await say("DEAL! Smart. Boring, but smart. Now let's see what you would have had…", 3000);
      cheer(false);
      for (let i = 0; i < 3; i++) {
        studio.openCase(i, cases[i]);
        sound.blip(cases[i] === 10 ? 1047 : 330, 0.3, 'triangle', 0.08);
        await wait(900);
      }
      const best = cases.indexOf(10);
      await say(`The ×10 was with Dave ${best + 1} the whole time. Dave ${best + 1} would like you to know that.`, 2800);
    } else {
      const i = +choice;
      studio.audience('tense', 3.6);
      await say(`Dave number ${i + 1}! Dave… open… the case!`, 2200);
      for (let k = 0; k < 8; k++) sound.blip(110, 0.08, 'square', 0.05, k * 0.12); // drumroll
      await wait(1100);
      studio.openCase(i, cases[i]);
      payout = value * cases[i];
      emit('show', { type: cases[i] === 10 ? 'ten' : cases[i] ? 'one' : 'iou' });
      if (cases[i] === 10) (cheer(true, 3), studio.react('flex'));
      else if (!cases[i]) (studio.crowd = 'boo'), gasp(), boo(), studio.react('facepalm');
      else studio.audience('laugh', 2), laughter();
      await say(pick(CASE_SAY[cases[i]]), 3000);
      cheer(false);
      for (let k = 0; k < 3; k++) if (k !== i) (studio.openCase(k, cases[k]), await wait(600));
    }
    pot(payout ? `YOU WIN ${money(payout)}` : 'IOU');
    return finish(stake, payout);
  }

  /** The end of the show: credits, then the money (and the confetti) on the casino floor. */
  async function finish(stake, payout, bankrupt = false, covered = 0) {
    const played = payout !== null;
    const net = played ? payout - stake : 0;
    await say(played ? "That's our show! Remember, folks: the wheel always wins. Goodnight!" : "We'll be right back after these messages!", 2600);
    close();
    await wait(450);
    if (payout > 0) give(payout, { x: innerWidth / 2, y: innerHeight * 0.35 });
    // after the payout, so everyone listening sees the balance you walked off with
    if (played) {
      levels.bet(net > 0 ? 'win' : net < 0 ? 'loss' : 'push', stake, payout / stake);
      emit('spin', { game: 'show', net, staked: stake, multiple: payout / stake });
      if (net > 0) emit('show', { type: 'win' });
    }
    if (net > 0) {
      const level = winLevel(net, stake);
      sound.win(level);
      celebrate({ net, level, origin: { x: innerWidth / 2, y: innerHeight * 0.4 } });
    } else if (bankrupt && covered >= stake) toast(`☂️ BANKRUPT, and it didn't cost you a chip. ${money(covered)} back, thanks to your insurance.`);
    else if (bankrupt) youDied({ lost: stake - covered });
    else if (played) toast(payout ? `📺 You won ${money(payout)} on live TV. Your buy-in was ${money(stake)}. Showbiz!` : "📺 Dave's IOU has been added to your collection.");
    if (goat) setTimeout(() => onGoat?.() || toast('🐐 You already have a goat, so this one stays at the studio. It has a better contract than you.'), 3500);
    live = false;
    rig = null;
    left = nextDelay();
  }

  // ---------- 🚪 picked, walked down, ON AIR ----------
  function start() {
    live = true;
    goat = false;
    document.body.classList.add('in-show'); // from now on nobody else drops by the table
    music.duck(0.2, 3); // (under the fanfare; then the studio's own band has it: songbook.js)
    fanfare();
    toast("📺 You've been picked from the audience! Come on down to Studio 7! (Mind the cables.)");
    if (powerups.has('favourite')) acted('favourite', { line: 'The producers want you. Again' });
    emit('show', { type: 'picked' });
    setTimeout(() => {
      open();
      // in the casino you walk down to the studio first: the show starts once you're at your podium
      const there = place && studio?.wing ? place.ready() : Promise.resolve();
      there.then(run).catch((err) => {
        console.error(err);
        close();
        document.body.classList.remove('in-show');
        live = false;
      });
    }, reduced() ? 600 : 1400);
  }

  function open() {
    // no screen of its own: a see-through layer that hears your mouse, over the studio
    el = document.createElement('div');
    el.className = 'gs';
    el.innerHTML = '<div class="gs-stage"></div>';
    document.body.appendChild(el);
    addEventListener('keyup', keyUp);
    onOpen?.();
    phase = 'wait';
    const make = () => new Studio($('.gs-stage'), look());
    // (in the casino tonight's show's been set up since you walked in, behind the loading curtain: main.js venues)
    studio = place ? place.build(make, { spare: (s) => s instanceof Studio && s.adopt(look()) }) : make();
    el.classList.toggle('world-event', !!studio.wing); // the studio's a real room now: no backdrop
    studio.onAir(true);
    studio.screen('🎡 ON AIR');
    // (nobody's talking till there's a studio to see him in)
    const rows = () => (el && studio?.primed !== false ? ROWS[phase] || null : null);
    studio.rows = rows; // on the cue card, on your podium. The page's own card only when that one's not up (a tall thin window)
    studio.controls = () => (studio?.cued ? null : rows());
    if (studio.wing) studio.wing.title = '🎡 Wheel of Misfortune';
    const st = $('.gs-stage');
    st.addEventListener('pointerdown', onDown);
    st.addEventListener('pointermove', onMove);
    st.addEventListener('pointerup', onUp);
    st.addEventListener('pointercancel', () => ((flick = null), studio && (studio.lookFree = true)));
    st.addEventListener('pointerleave', () => studio?.aim(null));
    addEventListener('pointerup', powerUp);
    addEventListener('pointercancel', powerUp);
    requestAnimationFrame(() => el?.classList.add('on'));
  }

  function close() {
    if (!el) return;
    const dying = el;
    const s = studio;
    el = studio = null;
    launch = answer = flick = null;
    asked = [];
    phase = 'wait';
    if (power) cancelAnimationFrame(power.raf);
    power = null;
    // the set stays as it is (Daves and all) till you wander off: the cameras are off, though
    if (s) {
      s.standHere();
      s.onAir(false);
      s.quiet();
      s.buttons(null);
      s.spinReady(false);
      s.aim(null);
      s.screen('');
      s.applause = false;
      s.crowd = 'idle';
      s.audience(null);
      s.rows = null;
    }
    removeEventListener('keyup', keyUp);
    removeEventListener('pointerup', powerUp);
    removeEventListener('pointercancel', powerUp);
    dying.classList.remove('on');
    setTimeout(() => {
      if (s && !place?.release(s)) s.dispose();
      dying.remove();
      document.body.classList.remove('in-show');
      onClose?.();
    }, 350);
  }

  /** Keys in the studio: hold Space to spin (when it's time); Enter, Esc, D and the numbers answer what's on your podium. */
  function key(e) {
    if (!el || ['phone-on', 'settings-on'].some((c) => document.body.classList.contains(c))) return;
    if (e.code === 'Space' && launch) {
      e.preventDefault();
      if (!e.repeat) powerDown();
      return;
    }
    if (!answer || e.repeat) return;
    const n = /^(?:Digit|Numpad)([1-9])$/.exec(e.code)?.[1];
    const deal = asked.includes('deal');
    const id =
      e.code === 'Escape' ? (asked.includes('chicken') ? 'chicken' : null) :
      e.code === 'Enter' || e.code === 'NumpadEnter' ? asked[0] :
      e.code === 'KeyD' && deal ? 'deal' :
      n ? (deal ? String(n - 1) : asked[n - 1]) :
      null;
    if (id == null || !asked.includes(id)) return;
    e.preventDefault();
    answer(id);
  }
  function keyUp(e) {
    if (e.code === 'Space') powerUp();
  }

  // ---------- ⏱️ the producers' clock: only quiet time at the roulette table counts ----------
  // a happening's on (happenings.js marks the body while it is)
  const happening = () => document.body.classList.contains('happening-on');
  setInterval(() => {
    if (live || document.hidden || !isIdle(true) || happening()) return;
    left -= clockSpeed();
    if (left <= 0 && isIdle() && getBalance() >= MIN_BALANCE) start();
  }, 1000);
  // (📺 Audience Favourite: their clock runs faster for you, from the moment you keep the card)
  const clockSpeed = () => often() / (powerups.fx('favourite')?.wait ?? 1); // (🌪️ and twice as fast on a wild night)

  // 🧪 casino.show() puts you on air now; casino.show('bankrupt') (or goat, x5, mystery…) rigs its first
  // spin; casino.show.next() is how many quiet seconds at the table till they come for you
  (window.casino ??= {}).show = (wedge = null) => {
    if (live) return 'Already on air.';
    if (!isIdle() || happening()) return 'Not now: something else is going on at the table.';
    rig = wedge;
    start();
    return '📺 ON AIR';
  };
  window.casino.show.next = () => Math.ceil(Math.max(0, left) / clockSpeed());

  return { key, isOpen: () => live };
}
