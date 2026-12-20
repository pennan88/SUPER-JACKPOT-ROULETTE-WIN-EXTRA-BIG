// 🤕 THE HANGOVER: close the tab while drunk and the next visit starts the morning after.
// A too-bright hotel room, a phone full of Dave, and then a casino that is too bright and
// too loud for a while. Unless you pay $5 for water, obviously.

import { HangoverScene } from './hangover3d.js';

const AWAY_MS = 30_000; // how long you have to be gone for it to count as "the next morning"
const LEFT_DRUNK_AT = 3; // tipsy-meter units (Buzzed or worse)
const HANGOVER_S = 60;
const WATER = 5;

const money = (n) => '$' + Math.round(n).toLocaleString('en-US');
const pick = (arr) => arr[(Math.random() * arr.length) | 0];

/**
 * @param dave      Dave remembers everything; his texts end up on the phone
 * @param setLoud   (on) => void, make every sound too loud
 * @param morning   () => { paper: [headlines], hotel: tier, spouse: { look, name, title } | null }
 * @param regrets   (card) => void, adds last night's 📤 sent texts (and any tattoo) to the morning card
 */
// place: the casino's hotel, a room off the hall (main.js venues): you wake up in it, and walk out
export function createHangover({ store, sound, toast, booze, dave, getBalance, spend, pause3d, resume3d, setLoud, morning, regrets, place = null }) {
  // remember how drunk you were when you walked away
  const noteExit = () => store.set('fr.leftDrunk', { bac: booze.bac(), drinks: booze.count(), t: Date.now() });
  addEventListener('pagehide', noteExit);
  document.addEventListener('visibilitychange', () => document.hidden && noteExit());

  const last = store.get('fr.leftDrunk', null);
  store.set('fr.leftDrunk', null);
  let pending = !!(last && last.bac >= LEFT_DRUNK_AT && Date.now() - last.t >= AWAY_MS);
  const waiters = [];
  const done = () => {
    pending = false;
    waiters.splice(0).forEach((fn) => fn());
  };

  let el = null;
  let scene = null;
  let queued = false;
  // you're round the back with a bill or a sponge (tab.js): the morning waits till you're out of the
  // kitchen. (Both at once was you in two rooms at once: staring at a pillow, with no way to the water)
  const whenFree = (fn) => (document.body.classList.contains('kitchen-on') ? setTimeout(() => whenFree(fn), 500) : fn());
  const onKey = (e) => {
    if (e.code === 'Space' || e.code === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
    }
  };

  /** reason: 'left' (closed the tab drunk) or 'cab' (took a cab home from the phone) */
  function wakeUp(info, reason = 'left') {
    // your phone knows Dave, even if you don't (yet)
    let texts;
    if (!dave.met()) {
      dave.meet('hangover');
      texts = ["hey its dave from last night 🍺", 'u were AMAZING', 'u have my shoes'];
    } else {
      texts = dave.texts();
      if (texts.length < 2) texts = [...texts, 'u up? 🎰', 'last night was CRAZY'];
    }

    const me = (el = document.createElement('div'));
    el.className = 'hangover';
    // (the lids: your eyes are shut while you're put in the hotel room, and open once it's there)
    el.innerHTML = `<div class="k-stage"></div><div class="h-ui"></div><div class="h-lids"></div>`;
    document.body.appendChild(el);
    document.body.classList.add('hangover-on');
    requestAnimationFrame(() => me.classList.add('on'));
    addEventListener('keydown', onKey, true);
    pause3d();
    const m = morning?.() || {};
    const make = () =>
      new HangoverScene(me.querySelector('.k-stage'), {
        texts,
        onBuzz: () => sound.blip(70, 0.35, 'square', 0.05),
        headlines: m.paper,
        hotel: m.hotel,
        spouse: m.spouse,
      });
    // eyes shut (the casino fades out), then the room's made in the casino's hotel and readied for
    // you (main.js venues), and only then do you open them in it: nothing's built while you look
    setTimeout(() => {
      if (el !== me) return;
      scene = place ? place.build(make, { wake: true }) : make();
      const nap = (ms) => new Promise((done) => setTimeout(done, ms));
      // (and if the casino's somehow not drawing, you open them anyway: never stuck in the dark)
      (scene.wing ? Promise.race([place.ready(), nap(12000)]) : nap(300)).then(() => el === me && openEyes());
    }, place ? 1300 : 0);

    function openEyes() {
      me.classList.toggle('world-event', !!scene.wing); // the hotel's upstairs from the casino floor. ish.
      requestAnimationFrame(() => me.querySelector('.h-lids')?.classList.add('open'));
      scene.wake();
      setTimeout(card, 2600);
    }

    const HOTEL_LINE = {
      suite: '🛎️ The Gold Suite. Dave is watching you from a painting.',
      hottub: '🛁 The hot tub is still bubbling. Someone left a rubber duck in it.',
      tiger: "🐅 There's a tiger asleep on the carpet. Don't wake it.",
    };
    const owed = dave.owed();
    // this morning's card comes up on the hotel's tablet, propped on your knees
    function card() {
      if (el !== me) return;
      const ui = me.querySelector('.h-ui');
      ui.innerHTML = `
        <div class="h-card in-room">
          <h2>☀️ Good morning.</h2>
          <p class="h-sub">${reason === 'cab' ? 'It\'s 11:47 AM. You took a cab home. The driver took you to a hotel instead.' : 'It\'s 11:47 AM. You don\'t remember getting here.'}</p>
          <ul class="h-recap">
            <li>🍸 You had <b>${info.drinks || 'a lot of'}</b> drink${info.drinks === 1 ? '' : 's'}</li>
            <li>📱 <b>${texts.length}</b> unread texts from Dave</li>
            <li>💸 ${owed ? `Dave owes you <b>${money(owed)}</b>. Dave will never pay you back.` : 'Dave says you owe HIM money. You do not.'}</li>
            ${reason === 'cab' ? `<li>🚕 Cab: <b>-${money(info.fare || 0)}</b> (4.8× surge, 1 hotel, 0 homes)</li>` : ''}
            <li>🚧 There is a traffic cone in your bed</li>
            ${m.spouse ? `<li>💍 ${m.spouse.name}, your ${m.spouse.title}, is at the end of the bed, arms crossed: <i>"Where were you?"</i></li>` : ''}
            ${HOTEL_LINE[m.hotel] ? `<li>${HOTEL_LINE[m.hotel]}</li>` : ''}
            ${m.paper?.length ? `<li>📰 You made the front page: <b>${m.paper[0]}</b></li>` : ''}
          </ul>
          <button type="button" class="btn gold wide h-water">💧 Drink the ${money(WATER)} water <small>(cures it)</small></button>
          <button type="button" class="btn wide h-shades">😎 Sunglasses on, back to the casino</button>
        </div>`;
      const c = ui.querySelector('.h-card');
      c.querySelector('.h-water').addEventListener('click', () => {
        if (getBalance() < WATER) return toast("💧 You can't afford water. Classic.");
        spend(WATER);
        sound.blip(520, 0.2, 'sine', 0.12);
        toast(`💧 Hydrated. (-${money(WATER)}) The room stops spinning.`);
        close(false);
      });
      c.querySelector('.h-shades').addEventListener('click', () => {
        scene?.putOnShades();
        c.querySelector('.h-shades').disabled = true;
        setTimeout(() => close(true), 900);
      });
      regrets?.(c);
      scene?.pinCard(c);
    }
  }

  function close(hungover) {
    if (!el) return;
    const dying = el;
    const s = scene;
    el = null;
    scene = null;
    dying.classList.remove('on');
    removeEventListener('keydown', onKey, true);
    setTimeout(() => {
      if (s && !place?.release(s)) s.dispose();
      dying.remove();
      document.body.classList.remove('hangover-on');
      resume3d();
      if (hungover) startHangover();
      done();
    }, 500);
  }

  // ---------- back at the casino: too bright, too loud ----------
  let badge = null;
  let left = 0;
  let tick = null;
  function startHangover() {
    left = HANGOVER_S;
    document.body.classList.add('hungover');
    setLoud(true);
    badge = document.createElement('button');
    badge.type = 'button';
    badge.className = 'hangover-badge';
    badge.title = 'Everything is too bright and too loud. Water fixes it.';
    document.body.appendChild(badge);
    const render = () => (badge.innerHTML = `🤕 Hungover <b>${left}s</b> · 💧 ${money(WATER)}`);
    render();
    badge.addEventListener('click', () => {
      if (getBalance() < WATER) return toast("💧 You can't afford water. Classic.");
      spend(WATER);
      toast(`💧 Ahh. Much better. (-${money(WATER)})`);
      endHangover();
    });
    tick = setInterval(() => {
      if (--left <= 0) {
        toast(pick(['🤕 The headache is gone. Mostly.', '☀️ You can look at the lights again.']));
        endHangover();
      } else render();
    }, 1000);
    toast('😎 Everything is too bright and too loud for a minute.');
  }
  function endHangover() {
    clearInterval(tick);
    badge?.remove();
    badge = null;
    document.body.classList.remove('hungover');
    setLoud(false);
  }

  if (pending) setTimeout(() => whenFree(() => wakeUp(last)), 400);

  return {
    /** Run fn once the morning after is over (right away if there isn't one). */
    whenDone: (fn) => (pending ? waiters.push(fn) : fn()),
    /** Wake up in the hotel room right now (the cab home from the phone). */
    wakeUpNow(info, reason = 'cab') {
      if (el || queued) return;
      pending = true;
      queued = true;
      whenFree(() => {
        queued = false;
        if (!el) wakeUp(info, reason);
      });
    },
  };
}
