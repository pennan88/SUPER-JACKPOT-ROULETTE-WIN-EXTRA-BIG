// 🦹 DAVE'S BIG SCORE: once you've met Dave and played a while, he texts "bro. i have a plan 🦹".
// Over a few texts you put a crew together (Grandma drives, Marco the courier is the inside man,
// your date keeps lookout), each with a perk on the night. Then the night itself, full screen in
// 3D: 🔦 a laser corridor, 🔐 the vault dial (the code is your last 3 roulette numbers, on a
// napkin, under a beer stain), and 🛵 the getaway down the casino aisle on Grandma's scooter.
// Get away clean and the loot is yours (minus Dave's cut, which he'll "owe" you), plus a balaclava.
// Get caught and security walks you out, roulette's off for a minute, and Dave? Dave always gets away.
// The maths, and the group chat's state machine, live in heist-math.js.

import { HeistScene } from './heist3d.js';
import { celebrate, winLevel, fxActive } from './fx.js';
import { emit, on } from './events.js';
import * as M from './heist-math.js';

const money = (n) => '$' + Math.round(n).toLocaleString('en-US');
const pick = (a) => a[(Math.random() * a.length) | 0];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const LEFT = ['ArrowLeft', 'KeyA'];
const RIGHT = ['ArrowRight', 'KeyD'];
const UP = ['ArrowUp', 'KeyW', 'Space'];
const DOWN = ['ArrowDown', 'KeyS'];
const DRAG_PX = 90; // drag this far to sidestep one unit
const DIAL_KEYS = 1.4; // radians per second with the arrow keys
const BAN_MS = 60e3;

// ---------- 💬 what Dave says in the group chat (it's just you and Dave. he calls it the group chat.) ----------
const ASK = {
  grandma: () => 'ok first we need a getaway driver. ur grandma. the scooter does 9mph downhill 🛵',
  marco: () => 'next: inside man. Marco. the food guy. he has been in every room in this casino. EVERY room',
  date: (n) => `last thing. we need a lookout. what about ${n}? 👀`,
  ready: () => 'ok. tonight. vault behind the slots. i have the code on a napkin. u ready? 🦹',
};
const ANSWER = {
  pitch: { in: 'YES. ok. ok ok ok. hear me out' },
  grandma: {
    yes: 'she said yes before i finished the sentence. she already owns a balaclava. didnt ask',
    no: 'fine. i will drive. ive had 4 beers so thats 4 reasons to go fast',
  },
  marco: {
    yes: 'marco says he can put the lasers on eco mode. for a kebab 🥙',
    no: 'ok. lasers on full power then. cool cool cool',
  },
  date: {
    yes: (n) => `${n} is in. ${n} has done this before?? we dont talk about it`,
    no: (n) => `${n} read that over ur shoulder. ${n} is NOT happy u didnt ask 💔`,
  },
};
const WAIT = ['ok but the vault isnt gonna rob itself. (i asked. it wont.)', 'take ur time. (please hurry)', 'grandma is idling the scooter. she says hurry up'];
const PERK_TEXT = {
  grandma: ['👵 Grandma', 'getaway driver', '+1 life on the getaway'],
  marco: ['🛵 Marco', 'inside man', 'lasers on eco mode (slower)'],
  date: ['💋 {n}', 'lookout', 'hits draw less heat'],
};

/**
 * @param lastNumbers () => your recent roulette numbers, newest first (the vault code)
 * @param typicalBet  () => what you usually bet (the loot scales with it)
 * @param adjust      (delta) => chips in or out
 * @param isIdle      () => nothing going on at the table: Dave may text
 * @param canStart    () => nothing mid-spin, mid-hand or mid-fx: the night may begin
 * @param grantHat    () => add the balaclava to your owned items (true if it's new)
 * @param onOpen / onClose  only one 3D scene renders at a time
 * @param place  the door marked STAFF ONLY, a room of the casino (main.js venues): you walk over
 */
export function createHeist({ store, sound, toast, dave, gf, booze, look, lastNumbers, typicalBet, adjust, isIdle, canStart, grantHat, closePhone, onOpen, onClose, place = null }) {
  const plan = { ...M.newPlan(), ...store.get('fr.heist', {}) };
  const save = () => store.set('fr.heist', plan);
  let typing = false; // Dave is "typing": no answer chips for a sec
  let banUntil = 0;

  // ---------- 💬 the plan ----------
  on('spin', () => plan.step === 'idle' && plan.spins < M.SPINS_NEEDED && (plan.spins++, save()));

  function setStep(step) {
    plan.step = step;
    plan.t = Date.now();
    save();
  }
  function reset(wait) {
    plan.step = 'idle';
    plan.crew = {};
    plan.next = Date.now() + wait;
    plan.spins = 0;
    save();
  }
  /** Dave texts, one line after another, "typing" in between. */
  function say(lines) {
    lines = lines.filter(Boolean);
    typing = true;
    lines.forEach((m, i) =>
      setTimeout(() => {
        if (i === lines.length - 1) typing = false; // the answer chips come back with his last text
        dave.text(m);
      }, 1300 + i * 1700)
    );
  }

  function pitch() {
    setStep('pitch');
    say(['bro. i have a plan 🦹', 'the vault. behind the slots. i know the code. mostly. u in?']);
  }

  /** The answer chips under Dave's thread. */
  function chips() {
    if (typing || el) return [];
    const n = gf.name();
    return ({
      pitch: [['in', "i'm listening 👂"], ['no', 'dave. no.']],
      grandma: [['yes', "she's in 👵🛵"], ['no', 'leave grandma out of this']],
      marco: [['yes', 'get Marco in 🛵'], ['no', "we don't need Marco"]],
      date: [['yes', `${n} is in 💋`], ['no', `keep ${n} out of it`]],
      ready: [['go', "LET'S GO 🦹"], ['wait', 'not yet']],
    }[plan.step] || []).map(([id, m]) => ({ id, m }));
  }

  function answer(id) {
    const s = plan.step;
    const n = gf.name();
    plan.t = Date.now();
    save();
    if (s === 'pitch' && id === 'no') {
      reset(M.ROB_MS);
      return say(['fine i asked Rob']);
    }
    if (s === 'ready') {
      if (id === 'wait') return say([pick(WAIT)]);
      if (!canStart()) return say(['finish what ur doing first. i will wait. (5 mins max)']);
      typing = true;
      dave.text('🦹🦹🦹 see u there');
      return setTimeout(() => ((typing = false), canStart() ? start() : say(['ok finish that first. then we rob'])), 1200);
    }
    if (['grandma', 'marco', 'date'].includes(s)) plan.crew[s] = id === 'yes';
    if (s === 'date' && id === 'no') gf.nudge(-12);
    const a = ANSWER[s]?.[id];
    const next = M.nextStep(s, gf.dating());
    setStep(next);
    say([typeof a === 'function' ? a(n) : a, ASK[next](n)]);
  }
  dave.setStory({ chips, pick: answer });

  // he checks in now and then: is it time to pitch, or has he given up on you?
  setInterval(() => {
    const now = Date.now();
    if (el || typing) return;
    if (M.ignored(plan, now)) {
      reset(M.ROB_MS);
      if (isIdle()) dave.text('fine i asked Rob');
    } else if (M.canPitch(plan, dave.met(), now) && isIdle() && !dave.here()) pitch();
  }, 20000);

  // ---------- 🌃 the night ----------
  let el = null;
  let scene = null;
  let phase = 'intro'; // intro | lasers | dial | getaway | card | end
  let heat = 0;
  let perks = M.perks();
  let crew = {};
  let cor = null; // the corridor's maths
  let dl = null; // the dial's
  let gw = null; // the getaway's
  let nap = null; // the napkin
  let keys = { l: false, r: false };
  let drag = null;
  let act = null; // a jump or duck, waiting for the next tick
  let spin = 0; // dial turn from dragging, waiting for the next tick
  let ending = false;

  const $ = (s) => el.querySelector(s);
  const letGo = () => ((keys = { l: false, r: false }), (drag = null));

  function banner(text, cls = '') {
    const b = $('.hs-banner');
    b.className = `hs-banner on ${cls}`;
    b.textContent = text;
    clearTimeout(banner.t);
    banner.t = setTimeout(() => b.classList.remove('on'), 1400);
  }

  function card(title, body, btn, then) {
    const c = $('.hs-card');
    c.innerHTML = `<div class="hs-card-in"><h3>${title}</h3>${body}<button type="button" class="btn gold hs-go" data-go>${btn}</button></div>`;
    c.classList.add('on');
    card.then = then;
    pads('');
  }

  function hud() {
    if (!el) return;
    $('.hs-meter i').style.width = `${clamp(heat, 0, 100)}%`;
    $('.hs-heat').classList.toggle('hot', heat >= 60);
    const left = phase === 'lasers' ? M.CORRIDOR_T - cor.t : phase === 'dial' ? M.DIAL_T - dl.t : phase === 'getaway' ? M.GETAWAY_T - gw.t : null;
    $('.hs-time').textContent =
      left == null ? '' : phase === 'dial' && left < 0 ? '⏰ ALARM WARMING UP' : `${phase === 'getaway' ? '❤️'.repeat(Math.max(0, gw.lives)) + ' · ' : ''}${Math.max(0, left).toFixed(0)}s`;
  }

  function pads(kind) {
    const b = (id, label) => `<button type="button" class="hs-pad" data-pad="${id}" aria-label="${label}">${label}</button>`;
    $('.hs-pads').innerHTML =
      kind === 'lasers' ? b('l', '◀') + b('jump', '⬆ JUMP') + b('duck', '⬇ DUCK') + b('r', '▶') :
      kind === 'dial' ? b('l', '↺') + b('r', '↻') :
      kind === 'getaway' ? b('l', '◀') + b('r', '▶') : '';
  }

  // ---------- 🔦 1: the lasers ----------
  function lasers() {
    phase = 'card';
    card('🔦 1 · The laser corridor', `<p>Marco says the vault's at the end of this corridor. Marco also says the lasers are "basically decorative".</p>
      <p class="hs-how"><b>◀ ▶</b> or drag to sidestep the laser walls · <b>⬆</b> / swipe up to jump the low ones · <b>⬇</b> / swipe down to duck the high ones</p>`, 'Go 🏃', () => {
      cor = M.newCorridor();
      scene.setCorridor(cor);
      scene.setMode('lasers');
      pads('lasers');
      phase = 'lasers';
      banner('GO GO GO');
    });
  }

  function tickLasers(dt) {
    const x = drag ? clamp(drag.from + (drag.x - drag.x0) / DRAG_PX, -M.X_MAX, M.X_MAX) : null;
    const res = M.corridorStep(cor, dt, { u: keys.r - keys.l, x, act });
    act = null;
    for (const r of res) {
      if (r.hit) {
        heat += perks.heatPerHit;
        scene.hit();
        banner(pick(['ZAP! 🔴', 'BZZT!', 'OUCH. LASERS.']), 'bad');
        sound.blip(140, 0.3, 'sawtooth', 0.1);
        sound.blip(880, 0.15, 'square', 0.05, 0.05);
      } else sound.blip(600 + Math.random() * 200, 0.06, 'triangle', 0.04);
    }
    if (heat >= 100) return caught('The lasers win. They were not decorative.');
    if (cor.t >= M.CORRIDOR_T) vault();
  }

  // ---------- 🔐 2: the vault ----------
  function vault() {
    phase = 'card';
    nap = M.napkin(lastNumbers());
    const napHtml = nap.code.map((n, i) => (nap.smudged[i] ? '<i>🍺</i>' : `<b>${n}</b>`)).join(' · ');
    card('🔐 2 · The vault', `<p>Dave wrote the code on a napkin… it's your last 3 roulette numbers? He spilled his beer on the rest.</p>
      <div class="hs-nap">${napHtml}</div>
      <p class="hs-how">Turn the dial (drag, or <b>◀ ▶</b>). The right number goes <b>clunk</b>: hold it there till the lamp goes green.${booze.level() >= 2 ? ' 🥴 You are drunk. The dial knows.' : ''}</p>`, 'Crack it 🔐', () => {
      scene.setMode('dial');
      dl = M.newDial(nap.code);
      scene.dialAngle = 0;
      pads('dial');
      $('.hs-napkin').innerHTML = `🧻 ${napHtml}`;
      $('.hs-napkin').hidden = false;
      phase = 'dial';
    });
  }

  function tickDial(dt) {
    const da = spin + (keys.l - keys.r) * DIAL_KEYS * dt;
    spin = 0;
    const was = dl.i;
    for (const e of M.dialStep(dl, dt, da, booze.level())) {
      if (e === 'tick') sound.blip(2400, 0.012, 'square', 0.025);
      else if (e === 'click') {
        // the feel: a deep clunk you can hear, and a little shake you can see
        sound.blip(150, 0.09, 'square', 0.16);
        sound.blip(75, 0.14, 'sine', 0.2);
        scene.click();
      } else {
        scene.lock(was);
        sound.boom(0.25);
        [784, 1046].forEach((f, i) => sound.blip(f, 0.12, 'triangle', 0.08, 0.1 + i * 0.08));
        banner(e === 'open' ? 'VAULT OPEN 💰' : `${was + 1} / 3`, 'good');
      }
    }
    scene.dialAngle = dl.a;
    if (dl.t > M.DIAL_T) heat += M.OVERTIME_HEAT * dt;
    if (heat >= 100) return caught('You took so long the night guard brought you a coffee. Then the police.');
    if (dl.i >= 3) {
      phase = 'card';
      $('.hs-napkin').hidden = true;
      setTimeout(() => el && getaway(), 1200);
    }
  }

  // ---------- 🛵 3: the getaway ----------
  function getaway() {
    const who = crew.grandma ? 'Grandma' : 'Dave';
    card('🛵 3 · The getaway', `<p>${crew.grandma ? "Grandma's scooter is idling by the slots. She's wearing her balaclava over her glasses." : "You left Grandma out of it, so Dave is driving her scooter. He's had 4 beers."} Security knows.</p>
      <p class="hs-how">Switch lanes (<b>◀ ▶</b>, tap a side, or swipe) round the guards, the waiter and the wet-floor sign. ${perks.lives} hits and it's over.</p>`, `Floor it, ${who} 🛵`, () => {
      gw = M.newGetaway(perks.lives);
      scene.setGetaway(gw);
      scene.setMode('getaway');
      pads('getaway');
      phase = 'getaway';
      [523, 523].forEach((f, i) => sound.blip(f, 0.12, 'square', 0.07, i * 0.18)); // meep meep
    });
  }

  function lane(d) {
    if (phase !== 'getaway') return;
    const l = clamp(gw.lane + d, 0, 2);
    if (l !== gw.lane) sound.blip(d < 0 ? 500 : 560, 0.05, 'triangle', 0.05);
    gw.lane = l;
  }

  function tickGetaway(dt) {
    for (const r of M.getawayStep(gw, dt)) {
      if (!r.hit) continue;
      r.ob.knocked = true;
      scene.hit();
      sound.boom(0.35);
      sound.blip(220, 0.25, 'sawtooth', 0.08);
      banner({ guard: 'GUARD! 💥', waiter: 'SORRY! 🍸', sign: 'IT WAS WET 🟨' }[r.ob.kind], 'bad');
      heat = Math.min(100, heat + 10);
    }
    if (gw.lives <= 0) return caught(`${crew.grandma ? 'Grandma' : 'Dave'} took one hit too many. The scooter's battery light came on.`);
    if (gw.t >= M.GETAWAY_T) success();
  }

  // ---------- 🏁 how it ends ----------
  function success() {
    phase = 'end';
    const typical = Math.max(25, typicalBet());
    const amount = M.loot({ heat, lives: gw.lives, maxLives: perks.lives, typical });
    const cut = M.daveCut(amount);
    adjust(amount - cut);
    dave.owe(cut);
    const hat = grantHat();
    reset(M.COOLDOWN);
    emit('heist', { type: 'success', grandma: !!crew.grandma, amount });
    banner('CLEAN GETAWAY 💰', 'good');
    sound.cash();
    setTimeout(() => el && card('💰 Clean getaway!', `<p>The take: <b>${money(amount)}</b> in chips. Dave kept <b>${money(cut)}</b> "for expenses". He owes you it. Obviously.</p>
      ${hat ? '<p>🦹 You kept the <b>balaclava</b>. It\'s in your 📱 Style app now.</p>' : ''}
      <p class="hs-how">Dave will need a day to plan the next one. He'll need a nap first.</p>`, 'Back to the table 💰', () => {
      close();
      // the coins and confetti live on the casino floor, so they wait until you're back on it
      setTimeout(() => celebrate({ net: amount - cut, level: winLevel(amount - cut, typical), origin: { x: innerWidth / 2, y: innerHeight * 0.4 } }), 450);
    }), 1800);
    setTimeout(() => dave.text(pick(['WE DID IT!!! im in mexico. jk im at the bar. same bar', 'best night of my life. again. u have my shoes btw'])), 25000);
  }

  function caught(why) {
    if (phase === 'end') return;
    phase = 'end';
    scene.bust();
    banUntil = Date.now() + BAN_MS;
    reset(M.COOLDOWN);
    emit('heist', { type: 'caught', grandma: !!crew.grandma });
    banner('BUSTED 🚨', 'bad');
    [660, 520, 660, 520].forEach((f, i) => sound.blip(f, 0.22, 'square', 0.08, i * 0.24)); // nee-naw
    setTimeout(() => el && card('🚨 Busted', `<p>${why}</p><p>Security escorts you out by the balaclava. You're banned from the roulette table for 60 seconds.</p>
      <p class="hs-how">Dave? Dave always gets away.</p>`, 'Walk of shame', close), 1600);
    setTimeout(() => dave.text('made it out thru the kitchen 💨 chef says hi. im banned from the kitchen again'), 30000);
  }

  // ---------- 🎮 input ----------
  function onClick(e) {
    const t = e.target.closest('button');
    if (!t || !el) return;
    if (t.dataset.go != null) {
      $('.hs-card').classList.remove('on');
      sound.blip(660, 0.08, 'triangle', 0.08);
      return card.then?.();
    }
    if (t.dataset.pad === 'jump' || t.dataset.pad === 'duck') act = t.dataset.pad;
    else if (phase === 'getaway' && t.dataset.pad) lane(t.dataset.pad === 'l' ? -1 : 1);
  }
  // ◀ ▶ pads are held down in the corridor and at the dial
  function onPadDown(e) {
    const p = e.target.closest('[data-pad]')?.dataset.pad;
    if ((p === 'l' || p === 'r') && phase !== 'getaway') keys[p] = true;
  }
  const onPadUp = () => phase !== 'getaway' && (keys = { l: false, r: false });

  function onDown(e) {
    drag = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, last: e.clientX, from: cor?.x || 0 };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  }
  function onMove(e) {
    if (drag?.id !== e.pointerId) return;
    if (phase === 'dial') spin -= (e.clientX - drag.last) * 0.008; // drag right: clockwise
    drag.last = drag.x = e.clientX;
  }
  function onUp(e) {
    if (drag?.id !== e.pointerId) return;
    const dx = e.clientX - drag.x0;
    const dy = e.clientY - drag.y0;
    drag = null;
    if (phase === 'lasers' && Math.abs(dy) > 40 && Math.abs(dy) > Math.abs(dx)) act = dy < 0 ? 'jump' : 'duck';
    if (phase === 'getaway') {
      if (Math.abs(dx) > 30) lane(Math.sign(dx));
      else if (Math.abs(dy) < 15) lane(e.clientX < innerWidth / 2 ? -1 : 1); // a tap on either side
    }
  }

  /** Keys during the night: ←/→ (A/D) move or turn, ↑/W/Space jump, ↓/S duck, Enter for the cards. */
  function key(e) {
    if (!el || document.body.classList.contains('phone-on')) return;
    const k = e.code;
    const isL = LEFT.includes(k);
    if (isL || RIGHT.includes(k)) {
      e.preventDefault();
      if (phase === 'getaway') return !e.repeat && lane(isL ? -1 : 1);
      keys[isL ? 'l' : 'r'] = true;
    } else if (UP.includes(k) || DOWN.includes(k)) {
      e.preventDefault();
      if (phase === 'lasers' && !e.repeat) act = UP.includes(k) ? 'jump' : 'duck';
      else if (k === 'Space' && $('.hs-card.on') && !e.repeat) $('.hs-go')?.click();
    } else if (k === 'Enter' && $('.hs-card.on') && !e.repeat) {
      e.preventDefault();
      $('.hs-go')?.click();
    }
  }
  function keyUp(e) {
    if (LEFT.includes(e.code)) keys.l = false;
    if (RIGHT.includes(e.code)) keys.r = false;
  }

  function tick(dt) {
    if (!el) return;
    if (phase === 'lasers') tickLasers(dt);
    else if (phase === 'dial') tickDial(dt);
    else if (phase === 'getaway') tickGetaway(dt);
    scene.heat = heat;
    hud();
  }

  // ---------- 🚪 open and close ----------
  function start(forceCrew) {
    if (el || fxActive()) return;
    closePhone?.();
    crew = { ...(forceCrew || plan.crew) };
    perks = M.perks(crew);
    heat = 0;
    ending = false;
    el = document.createElement('div');
    el.className = 'hs';
    el.innerHTML = `
      <div class="hs-stage"></div>
      <div class="hs-top">
        <div class="hs-heat"><span>🚨 HEAT</span><div class="hs-meter"><i></i></div></div>
        <span class="hs-time"></span>
      </div>
      <div class="hs-napkin" hidden></div>
      <div class="hs-banner"></div>
      <div class="hs-pads"></div>
      <div class="hs-card"></div>`;
    document.body.appendChild(el);
    document.body.classList.add('in-heist');
    addEventListener('keyup', keyUp);
    addEventListener('blur', letGo);
    onOpen?.();
    const make = () => new HeistScene($('.hs-stage'), look(), crew, perks.laserSpeed);
    scene = place ? place.build(make) : make();
    el.classList.toggle('world-event', !!scene.wing); // it's behind a real door now: no backdrop
    scene.onTick = tick;
    const st = $('.hs-stage');
    st.addEventListener('pointerdown', onDown);
    st.addEventListener('pointermove', onMove);
    st.addEventListener('pointerup', onUp);
    st.addEventListener('pointercancel', () => (drag = null));
    el.addEventListener('click', onClick);
    const pd = $('.hs-pads');
    pd.addEventListener('pointerdown', onPadDown);
    ['pointerup', 'pointercancel', 'pointerleave'].forEach((t) => pd.addEventListener(t, onPadUp));
    requestAnimationFrame(() => el?.classList.add('on'));
    const n = gf.name();
    const rows = Object.entries(PERK_TEXT)
      .map(([id, [who, role, perk]]) => `<li class="${crew[id] ? 'in' : 'out'}"><b>${who.replace('{n}', n)}</b> <small>${role}</small><span>${crew[id] ? perk : id === 'date' && !gf.dating() ? 'single. no lookout' : 'not in the crew'}</span></li>`)
      .join('');
    phase = 'intro';
    // (in the casino: once you've walked over to the door marked STAFF ONLY)
    const there = place && scene.wing ? place.ready() : Promise.resolve();
    there.then(() => el && card("🦹 DAVE'S BIG SCORE", `<p>Midnight. Behind the slots. Dave is wearing two balaclavas "in case one falls off".</p><ul class="hs-crew">${rows}</ul>`, 'Pull on the balaclava 🦹', lasers));
    sound.blip(196, 0.4, 'sawtooth', 0.05);
    sound.blip(147, 0.6, 'sawtooth', 0.05, 0.3);
  }

  function close() {
    if (!el || ending) return;
    ending = true;
    const dying = el;
    const s = scene;
    el = null;
    scene = null;
    removeEventListener('keyup', keyUp);
    removeEventListener('blur', letGo);
    letGo();
    dying.classList.remove('on');
    setTimeout(() => {
      if (s && !place?.release(s)) s.dispose();
      dying.remove();
      document.body.classList.remove('in-heist');
      onClose?.();
    }, 350);
  }

  // console: casino.heist() jumps straight to the night with a full crew; casino.heist('text') starts the group chat
  (window.casino ??= {}).heist = (what) => (what === 'text' ? pitch() : start({ grandma: true, marco: true, date: gf.dating() }));

  return {
    key,
    isOpen: () => !!el,
    pause: () => (scene?.pause(), letGo()),
    resume: () => scene?.resume(),
    /** seconds of roulette ban left after getting caught (0: none) */
    banned: () => Math.max(0, Math.ceil((banUntil - Date.now()) / 1000)),
  };
}
