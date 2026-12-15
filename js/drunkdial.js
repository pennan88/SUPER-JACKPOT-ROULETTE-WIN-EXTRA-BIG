// 📱 DRUNK DIALING, BEER GOGGLES & THE REGRETS. Get to Drunk 🥴 and your phone starts texting
// people on its own: Mom, Grandma, your boss, Dave, your date, Preston, a number you don't know.
// Wasted 🤪 and it calls them too, and everyone at the table gets suspiciously attractive. The
// next hotel morning you find out what you sent (Unsend does not work), and after a really big
// night there's a tattoo on your arm. The typing itself lives in drunkdial-math.js.

import { emit } from './events.js';
import { CATALOG } from './avatar.js';
import { pickContact, garble, unsendFail, pickRegrets, pickTattoo } from './drunkdial-math.js';

const rand = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[(Math.random() * arr.length) | 0];
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

const TATTOOS = CATALOG.filter((c) => c.slot === 'tattoo');
const CHECK_MS = 12_000;
const TEXT_CHANCE = { 3: 0.14, 4: 0.25 }; // per check: one slip every ~85 s Drunk, ~50 s Wasted
const CALL_CHANCE = 0.3; // of a Wasted slip
const RING_S = 8; // hang up before this or they pick up
const GOGGLES_MS = 14_000;
const GOGGLES_GAP = 60_000;

// ---------- 💬 how they take it ----------
const REPLIES = {
  mom: ['Who taught you to spell like that. Not me.', 'Are you at the casino. Be honest.', "I'm not angry. I'm disappointed. And a little angry.", 'Your father wants to know what "RED" means.', "I've printed this. It's going on the fridge. As a warning."],
  grandma: ['Who is this', 'Who is this', 'Who is this. How did you get this number', 'Is this about the cookies', '👍'],
  boss: ['See you Monday.', 'See you Monday. Early.', "I'm forwarding this to HR. HR is also me. See you Monday.", 'Is this about the quarterly report?'],
  unknown: ['wrong number pal', 'new phone who dis', 'this is the pizza place. what do you want', "don't know who you are but i hope red comes up for you"],
  dave: ['BRO its 3am. love u too 🍺', 'i have no idea what this says and i agree', 'r u texting me from the bottom of a pool', 'SAME', 'say it dont spray it'],
  preston: ['screenshotted. framed. hung in the east wing.', 'my butler read this aloud to the staff. there was applause', 'screenshotted, old sport. for the family archive', 'forwarded to father. he said "who"'],
  sweet: ['aww. i think. is that a yes or a cry for help', 'drunk you is cute. sober you had better be cuter', 'i love yoghurt too ❤️'],
  sour: ['are you texting me in wingdings', 'is this about red again', 'call me when you can see. one of me.'],
};
const PICKED_UP = {
  mom: 'Hello? …HELLO? Is that a roulette wheel?',
  grandma: 'Hello? Who is this? Speak up, dear, the TV is on.',
  boss: "It's 3 AM. …See you Monday.",
  unknown: 'Pizza Palace, what can I get you?',
  dave: 'BRO!!! I KNEW YOU WOULD CALL. WHERE ARE YOU. I CAN HEAR THE WHEEL',
  date: "…are you okay? You've said 'red' eleven times.",
  preston: 'Goldworth residence. The young master is recording this call.',
};

/**
 * @param stage     the roulette stage (the beer goggles go over it)
 * @param dave/gf   met(), here(), text(m) / dating(), name(), emoji(), nudge(d)
 * @param settings  owns(id), give(id): the tattoo goes straight into your Style
 * @param phone()   the phone, once there is one (its ringtone)
 */
export function createDrunkDial({ stage, store, sound, toast, booze, dave, gf, settings, phone }) {
  // sent: last night's texts; peak: the drunkest you got since the last morning; tries: failed unsends, ever
  let log = { sent: [], peak: 0, tries: 0, ...store.get('fr.drunkdial', {}) };
  const save = () => store.set('fr.drunkdial', log);

  const met = () => ({ dave: dave.met(), date: gf.dating(), preston: (store.get('fr.rival', {}).offers || 0) > 0 });
  const who = (c) => (c.id === 'date' ? { name: gf.name(), emoji: gf.emoji() } : c);
  const busy = () => document.body.classList.contains('hangover-on') || booze.blackedOut() || document.hidden;

  // ---------- 📤 the slip ----------
  const banner = document.createElement('button');
  banner.type = 'button';
  banner.className = 'dd-banner';
  document.body.appendChild(banner);
  banner.addEventListener('click', () => banner.classList.remove('show'));

  function slip(level = booze.level(), wantCall = false) {
    const c = pickContact(met());
    if (wantCall || (level >= 4 && Math.random() < CALL_CHANCE)) return call(c);
    const { name, emoji } = who(c);
    const m = garble(pick(c.lines), Math.max(3, level));
    const entry = { to: c.id, name, emoji, m, t: Date.now() };
    log.sent = [...log.sent, entry].slice(-20);
    save();
    banner.innerHTML = `<span class="dd-top">📤 Sent · just now</span><b>You texted ${esc(name)} ${emoji}</b><q></q>`;
    banner.querySelector('q').textContent = m;
    banner.classList.add('show');
    clearTimeout(banner.t);
    banner.t = setTimeout(() => banner.classList.remove('show'), 5500);
    sound.blip(880, 0.07, 'sine', 0.06);
    sound.blip(1320, 0.12, 'sine', 0.05, 0.06); // the whoosh of no return
    emit('drunkdial', { to: c.id });
    setTimeout(() => answer(c, entry), rand(4000, 9000));
  }

  function answer(c, entry) {
    let r;
    if (c.id === 'dave') {
      r = pick(REPLIES.dave);
      dave.text(r); // his own banner, his own thread
    } else if (c.id === 'date') {
      if (!gf.dating()) return;
      const d = Math.random() < 0.4 ? 6 : -8;
      r = pick(d > 0 ? REPLIES.sweet : REPLIES.sour);
      phone()?.playTone();
      toast(`${gf.emoji()} ${gf.name()}: "${r}" ❤️ ${d > 0 ? '+' : ''}${d}`);
      gf.nudge(d);
    } else {
      r = pick(REPLIES[c.id]);
      phone()?.playTone();
      toast(`${who(c).emoji} ${who(c).name}: "${r}"`);
    }
    entry.r = r;
    save();
  }

  // ---------- 📞 the call (Wasted only) ----------
  let callEl = null;
  function call(c) {
    if (callEl) return;
    const { name, emoji } = who(c);
    let secs = 0;
    let missed = 0;
    callEl = document.createElement('div');
    callEl.className = 'dd-call';
    callEl.setAttribute('role', 'alertdialog');
    callEl.setAttribute('aria-label', `Calling ${name}`);
    callEl.innerHTML = `<div class="dd-face">${emoji}</div><b>${esc(name)}</b><small class="dd-status">calling… 0:00</small>
      <p>Your pocket is calling ${esc(name)}.</p>
      <button type="button" class="dd-hangup" aria-label="Hang up">📵</button>`;
    document.body.appendChild(callEl);
    requestAnimationFrame(() => callEl?.classList.add('on'));
    const ring = () => [440, 480].forEach((f) => sound.blip(f, 0.9, 'sine', 0.035));
    ring();
    const end = () => {
      clearInterval(tick);
      const el = callEl;
      callEl = null;
      el.classList.remove('on');
      setTimeout(() => el.remove(), 400);
    };
    const tick = setInterval(() => {
      secs++;
      if (!callEl) return clearInterval(tick);
      callEl.querySelector('.dd-status').textContent = `calling… 0:0${secs}`;
      if (secs % 2 === 0) ring();
      if (secs < RING_S) return;
      // too slow: they picked up
      end();
      const entry = { to: c.id, name, emoji, m: `📞 Call, 0:47. Mostly breathing, then "RED. RED. RED."`, r: PICKED_UP[c.id], t: Date.now() };
      log.sent = [...log.sent, entry].slice(-20);
      save();
      toast(`📞 ${name} picked up: "${PICKED_UP[c.id]}"`);
      emit('drunkdial', { to: c.id, call: true });
    }, 1000);
    callEl.querySelector('.dd-hangup').addEventListener('click', (e) => {
      // a Wasted thumb misses the first time (at least)
      if (booze.level() >= 4 && missed < 2 && Math.random() < 0.6) {
        missed++;
        e.currentTarget.classList.toggle('dodge');
        sound.blip(200, 0.08, 'square', 0.05);
        return toast(pick(['👍 Missed. Your thumb is enormous.', '📵 You hung up on the wallpaper.', '🤏 So close. The button moved. (It did not move.)']));
      }
      end();
      sound.blip(330, 0.15, 'triangle', 0.07);
      toast(`📵 Hung up. ${name} will see a missed call. ${name} will call back. Four times.`);
    });
  }

  // ---------- 🥽 beer goggles (Wasted) ----------
  const goggles = document.createElement('div');
  goggles.className = 'dd-goggles';
  goggles.setAttribute('aria-hidden', 'true');
  goggles.innerHTML = `${'<i>💗</i>'.repeat(7)}<b class="dd-caption"></b>`;
  stage.appendChild(goggles);
  let gogglesOff = null;
  let captionT = null;
  let nextGoggles = 0;
  function captions() {
    const m = met();
    return [
      'Grandma looking kinda 🔥 tonight',
      'The waiter winked at you. (He has something in his eye.)',
      'That roulette wheel is a solid 10. Marry it.',
      'The traffic cone from the hotel. Stunning. 🚧😍',
      ...(dave.met() ? [dave.here() ? 'Has Dave always been this… gorgeous? 😍' : 'You miss Dave. Dave is a snack. Text Dave.'] : []),
      ...(m.date ? [`${gf.name()} has never looked better. ${gf.name()} has also never had a twin before.`] : []),
      ...(m.preston ? ["Preston's hair is… actually majestic?"] : []),
    ];
  }
  function setGoggles(on) {
    clearTimeout(gogglesOff);
    clearInterval(captionT);
    document.body.classList.toggle('beer-goggles', on);
    if (!on) return;
    const cap = goggles.querySelector('.dd-caption');
    const all = captions();
    let i = (Math.random() * all.length) | 0;
    const next = () => (cap.textContent = all[i++ % all.length]);
    next();
    captionT = setInterval(next, 3500);
    gogglesOff = setTimeout(() => setGoggles(false), GOGGLES_MS);
    nextGoggles = Date.now() + GOGGLES_GAP;
  }

  // ---------- 🖋️ the mystery tattoo ----------
  function ink() {
    const id = pickTattoo(TATTOOS.map((t) => t.id), settings.owns);
    if (!id) return null;
    settings.give(id);
    emit('tattoo', { id });
    return TATTOOS.find((t) => t.id === id);
  }

  // ---------- ⏱️ every few seconds: is your phone in danger? ----------
  setInterval(() => {
    const bac = booze.bac();
    if (bac > log.peak) (log.peak = bac), save();
    // sobered up without a morning after: last night never happened (officially)
    // (the cab home sobers you up right before the hotel morning, hence hangover-on)
    if (!bac && !document.body.classList.contains('hangover-on') && (log.sent.length || log.peak)) (log.sent = []), (log.peak = 0), save();
    const lvl = booze.level();
    if (lvl < 3 || busy() || callEl) return;
    if (Math.random() < TEXT_CHANCE[lvl]) slip(lvl);
    if (lvl >= 4 && Date.now() > nextGoggles && Math.random() < 0.12) setGoggles(true);
  }, CHECK_MS);

  // the parking-lot blackout is a blackout too: you come round with ink
  let wasOut = false;
  setInterval(() => {
    const out = booze.blackedOut();
    if (out && !wasOut)
      setTimeout(() => {
        const t = ink();
        if (t) toast(`🖋️ You came round in the parking lot with a new tattoo: ${t.emoji} "${t.ink}". The cab driver says it suits you.`);
      }, 6500);
    wasOut = out;
  }, 1000);

  // ---------- 😬 the morning after: what you sent, and what's on your arm ----------
  function morning(card) {
    const sent = log.sent;
    const peak = log.peak;
    log.sent = [];
    log.peak = 0;
    save();
    let html = '';
    const { shown, more } = pickRegrets(sent, 4);
    if (shown.length)
      html += `<div class="dd-regrets"><h3>📤 Sent messages, 3:12 AM</h3>
        ${shown.map((x, i) => `<div class="dd-sent"><span><b>${x.emoji} ${esc(x.name)}</b><q>${esc(x.m)}</q>${x.r ? `<small>↩ ${esc(x.r)}</small>` : ''}</span><button type="button" class="btn dd-unsend" data-i="${i}">Unsend</button></div>`).join('')}
        ${more ? `<p class="dd-more">…and ${more} more. Your thumb was busy.</p>` : ''}</div>`;
    // LEGENDARY gets you inked for sure; Wasted, maybe
    const t = (peak >= 9 || (peak >= 7 && Math.random() < 0.5)) && ink();
    if (t) html += `<p class="dd-tattoo">🖋️ There's a fresh tattoo on your arm: <b>${t.emoji} ${esc(t.ink)}</b>. Nobody remembers anything. <small>Hide it under a sleeve in 👤 Style, or wear it with pride. It's yours now.</small></p>`;
    if (!html) return;
    card.querySelector('.h-water').insertAdjacentHTML('beforebegin', html);
    card.querySelectorAll('.dd-unsend').forEach((b) =>
      b.addEventListener('click', () => {
        toast(`🙊 ${unsendFail(log.tries++, shown[b.dataset.i].name)}`);
        save();
        sound.blip(160, 0.2, 'sawtooth', 0.08);
        b.classList.remove('nope');
        void b.offsetWidth; // restart the shake
        b.classList.add('nope');
      })
    );
  }

  // console: slip now ('call' to ring someone), toggle the goggles, get inked
  const casino = (window.casino ??= {});
  casino.drunkdial = (kind) => (slip(Math.max(3, booze.level()), kind === 'call'), '📤 Oops.');
  casino.goggles = () => (setGoggles(!document.body.classList.contains('beer-goggles')), '🥽');
  casino.tattoo = () => ink()?.name || 'You have every tattoo. Every single one.';

  return { morning };
}
