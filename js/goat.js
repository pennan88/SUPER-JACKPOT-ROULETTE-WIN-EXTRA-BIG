// 🐐 RAISE THE GOAT: a goat of your own, on your phone. Win one on Wheel of Misfortune, or adopt one
// from Grandma's cousin Earl for $10. Feed it (hay, carrots, Grandma's cookies, a casino chip, Dave's
// sandwich), pet it, train it with a tap-timing drill, let it nap, dress it in tiny hats. Its needs
// drift in real time, even while you're away (but never past two days' worth: goats can't die, they
// just get grumpy and refuse to race). Then take it to the 🏁 GOAT DERBY out back (derby.js).
// The maths lives in goat-math.js.

import { emit } from './events.js';
import { GoatPen, WEAR, warmGoatPen } from './goat3d.js';
import { newGoat, decay, mood, refuses, feed, pet, nap, train, canTrain, goatLevel, cleanName, FOODS, DRILLS, NAME_MAX, NAP, TRAIN_COST } from './goat-math.js';

const money = (n) => '$' + Math.round(n).toLocaleString('en-US');
const pick = (a) => a[(Math.random() * a.length) | 0];
export const ADOPT_FEE = 10; // wallet dollars, to Earl
const TAPS = 3;

// ---------- 💬 personality, by mood ({n} is its name) ----------
const LINES = {
  grumpy: ['{n} is lying in the straw with its back to you. It knows what you did.', '{n} ate a fence post out of spite. Feed it. Pet it. Apologise.', '{n} refuses to race until its demands are met. The demands are hay.'],
  tired: ['{n} yawned so hard it fell over.', '{n} is asleep standing up. Impressive, honestly.', '{n} needs a nap. So do you, probably.'],
  hungry: ['{n} is eyeing your phone charger.', '{n} is chewing the fence. Pointedly.', '{n} just tried to eat this app.'],
  content: ["{n} is chewing something. You don't know what. Neither does {n}.", '{n} bleated at a pigeon. The pigeon bleated back.', '{n} is thinking about the derby. Or grass. Mostly grass.'],
  ecstatic: ['{n} is doing parkour off the hay bale.', '{n} headbutted the fence out of pure joy.', '{n} is the happiest goat in Nevada. Possibly the world.'],
};
const MOOD_EMOJI = { grumpy: '😤', tired: '😴', hungry: '🤤', content: '🙂', ecstatic: '🤩' };
const FED = {
  hay: '🌾 {n} eats the hay and looks at you like you have let it down.',
  carrot: '🥕 Crunch. {n} approves. Of the carrot. Not necessarily of you.',
  cookie: "🍪 Grandma's cookie! {n} has the ZOOMIES. Faster in its next race.",
  chip: '🪙 {n} eats a $25 chip. {n} is now worth $25 more.',
  sandwich: "🥪 {n} eats Dave's sandwich. It's now a bit more stubborn. Nobody knows what was in it.",
};
const PETS = ['🤲 {n} leans into it. Bleats softly. Bites your sleeve, lovingly.', '🤲 {n} allows this.', '🤲 Good goat. {n} knows it is a good goat.'];
const DAVE_ADOPT = ['bro u got a GOAT??', 'can i borrow the goat', 'not for anything weird', 'ok slightly weird'];

/**
 * @param take(amount, point) / give(amount, point)  chips off and onto your rack (false: mid-spin or broke)
 * @param wallet       the wallet: cash(), spend(v)
 * @param onWallet()   the wallet changed: redraw the top bar
 * @param openDerby()  walk out back to the track
 * @param queue()      👯 your room's derby queue: { phase, left, entrants } (null: not in a room)
 */
export function createGoat({ store, sound, toast, phone, take, give, wallet, onWallet, dave, openDerby, queue }) {
  let g = store.get('fr.goat', null);
  const save = () => g && store.set('fr.goat', g);
  const now = () => Date.now();
  const up = () => (g && decay(g, now()), save(), g);
  const fill = (s) => s.replaceAll('{n}', g?.name || 'Your goat');
  const refresh = () => phone()?.refresh('goat');
  const mid = () => ({ x: innerWidth / 2, y: innerHeight / 2 });

  let pen = null;
  let host = null;
  let panel = 'care'; // care | feed | train | wear | rename
  let drill = null; // the tap-timing mini-game: { id, zone, taps: [], t0, raf }
  let napTimer = 0;

  // ---------- 🔊 a bleat (synth, all original) ----------
  function bleat(pitch = 1) {
    [0, 0.08, 0.16, 0.24, 0.32].forEach((t, i) => sound.blip((560 - i * 25 + (i % 2) * 40) * pitch, 0.09, 'sawtooth', 0.045, t));
  }

  // ---------- 🐐 getting one ----------
  /** how: 'show' (won it on TV), 'earl' (adopted), 'console'. Returns false if you already have one. */
  function adopt(name, how = 'earl') {
    if (g) return false;
    g = newGoat(name);
    save();
    emit('goat', { type: 'adopt', how });
    bleat();
    toast(how === 'show' ? `🐐 The goat from the show is YOURS. Its name is ${g.name}. It's in your phone (📱 → 🐐 Goat).` : `🐐 Meet ${g.name}! Earl says it "mostly" doesn't bite.`);
    if (dave.met()) DAVE_ADOPT.forEach((m, i) => setTimeout(() => dave.text(m), 25000 + i * 4000));
    phone()?.badge();
    refresh();
    return true;
  }

  // ---------- 🤲 looking after it ----------
  function doFeed(id) {
    const f = FOODS[id];
    if (f.price && !take(f.price, mid())) return toast(`${f.emoji} That's ${money(f.price)} in chips. Not mid-spin, and not if you're broke.`);
    feed(g, id);
    save();
    emit('goat', { type: 'feed', food: id });
    pen?.act('eat', 2);
    sound.blip(300, 0.06, 'square', 0.04);
    sound.blip(260, 0.06, 'square', 0.04, 0.12);
    toast(fill(FED[id]));
    if (f.lucky && Math.random() < f.lucky.p) {
      setTimeout(() => {
        give(f.lucky.pays, mid());
        toast(fill(`🪙 …and {n} coughs up a ${money(f.lucky.pays)} chip. Where did it get a ${money(f.lucky.pays)} chip?`));
      }, 2500);
    }
    if (id === 'sandwich' && dave.met() && Math.random() < 0.5) setTimeout(() => dave.text('who ate my sandwich'), 15000);
  }

  function doPet() {
    const fresh = pet(g, now());
    save();
    emit('goat', { type: 'pet' });
    pen?.act('hop', 1.4);
    bleat(fresh ? 1.15 : 0.8);
    toast(fill(fresh ? pick(PETS) : "🤲 {n} has had enough of your love for now. It's a goat, not a cat."));
  }

  function doNap() {
    if (now() < g.napUntil) return toast(fill('😴 {n} is already asleep. Snoring, actually.'));
    nap(g, now());
    save();
    pen?.act('sleep');
    toast(fill('😴 {n} curls up in the straw. Back in 45 seconds, with more energy.'));
    clearTimeout(napTimer);
    napTimer = setTimeout(() => (pen?.act('hop', 1.5), refresh()), NAP.ms);
  }

  // ---------- 🏋️ training: tap when the needle's in the green, three times ----------
  function startDrill(id) {
    if (!canTrain(g, now())) return toast(fill(now() < g.napUntil ? '😴 {n} is asleep. Training can wait.' : g.energy < TRAIN_COST.energy ? '🥱 {n} is too tired to train. Let it nap.' : '🤤 {n} is too hungry to train. Feed it first.'));
    drill = { id, zone: 0.2 + Math.random() * 0.6, taps: [], t0: performance.now(), raf: 0 };
    panel = 'train';
    pen?.act('run', 99);
    refresh();
    const loop = () => {
      if (!drill || !host) return;
      const n = host.querySelector('.gt-needle');
      if (n) n.style.left = `${needle() * 100}%`;
      drill.raf = requestAnimationFrame(loop);
    };
    drill.raf = requestAnimationFrame(loop);
  }
  // the needle sweeps back and forth, a bit faster every tap
  const needle = () => {
    const p = ((performance.now() - drill.t0) / (900 - drill.taps.length * 150)) % 2;
    return p < 1 ? p : 2 - p;
  };
  function tap() {
    if (!drill) return;
    const d = Math.abs(needle() - drill.zone);
    const q = Math.max(0, 1 - d / 0.22);
    drill.taps.push(q);
    sound.blip(q > 0.75 ? 1320 : q > 0.3 ? 880 : 220, 0.08, q > 0.3 ? 'triangle' : 'sawtooth', 0.07);
    drill.zone = 0.2 + Math.random() * 0.6;
    if (drill.taps.length < TAPS) return refresh();
    cancelAnimationFrame(drill.raf);
    const q3 = drill.taps.reduce((a, b) => a + b, 0) / TAPS;
    const d0 = DRILLS[drill.id];
    const gain = train(g, drill.id, q3);
    drill = null;
    panel = 'care';
    save();
    emit('goat', { type: 'train', drill: d0.stat, q: q3 });
    pen?.act(q3 >= 0.7 ? 'hop' : 'idle', 1.5);
    if (q3 >= 0.7) bleat(1.2);
    const word = d0.dir > 0 ? `+${gain.toFixed(1)} ${d0.stat}` : `${gain.toFixed(1)} less stubborn`;
    toast(fill(q3 >= 0.85 ? `${d0.emoji} PERFECT session! ${word}. {n} is a natural.` : q3 >= 0.5 ? `${d0.emoji} Decent. ${word}.` : `${d0.emoji} {n} mostly ate the cones. ${word}.`));
    refresh();
  }

  // ---------- 🎩 the wardrobe ----------
  function wearIt(id) {
    const w = WEAR[id];
    if (!g.hats.includes(id)) {
      if (w.earn) return toast(`${w.emoji} Win ${w.earn} derbies with ${g.name} to earn it.`);
      if (wallet.cash() < w.price) return toast(`👛 ${w.name} is ${money(w.price)} from your wallet. You have ${money(wallet.cash())}. Cash out in the 🏦 Bank.`);
      wallet.spend(w.price);
      onWallet();
      g.hats.push(id);
      emit('buy', { item: { id: `goat-${id}`, name: w.name, emoji: w.emoji } });
      sound.cash();
    }
    g.wear = g.wear === id ? null : id;
    save();
    pen?.set(g);
    pen?.act('hop', 1.2);
    if (g.wear) toast(fill(`${w.emoji} {n} is wearing ${w.name.toLowerCase()}. {n} has never looked better.`));
  }

  function rename(v) {
    const name = cleanName(v);
    if (!name) return toast('✏️ A goat needs a name. Even a bad one.');
    g.name = name;
    save();
    panel = 'care';
    toast(`✏️ Your goat is now called ${name}. It does not care.`);
    refresh();
  }

  // ---------- 🏆 derby results (from derby.js) ----------
  function raced(pos, cheersUsed, fame) {
    // the trophy cabinet: wins and podiums, newest first
    if (pos <= 2) g.trophies = [{ place: pos + 1, at: now() }, ...g.trophies].slice(0, 30);
    if (pos === 0) g.wins++;
    if (g.wins >= WEAR.crown.earn && !g.hats.includes('crown')) {
      g.hats.push('crown');
      setTimeout(() => toast(fill('👑 Three derby wins! {n} has earned THE DERBY CROWN. (🐐 Goat → Wardrobe)')), 2500);
    }
    g.races++;
    g.fame += fame;
    save();
  }

  // ---------- 📱 the app ----------
  const bar = (label, v, cls = '') => `<div class="gt-stat ${cls}"><small>${label}</small><i><b style="width:${Math.round(v)}%"></b></i><em>${Math.round(v)}</em></div>`;
  function adoptHtml() {
    return `
      <div class="gt-adopt">
        <div class="gt-big">🐐</div>
        <p><b>Grandma's cousin Earl</b> has "too many goats" and a pickup truck parked by the slot machines.</p>
        <p class="gt-small">${money(ADOPT_FEE)} from your wallet. Earl spends it on hay. (Or win one on 🎡 Wheel of Misfortune.)</p>
        <input class="gt-name-in" maxlength="${NAME_MAX}" placeholder="Name it (or leave it to Earl)" aria-label="Goat name">
        <button type="button" class="btn gold gt-wide" data-gt="adopt"${wallet.cash() < ADOPT_FEE ? ' disabled' : ''}>🐐 Adopt a goat · ${money(ADOPT_FEE)}</button>
        ${wallet.cash() < ADOPT_FEE ? '<p class="gt-small">👛 Your wallet is empty. Cash out some chips in the 🏦 Bank.</p>' : ''}
      </div>`;
  }
  function bodyHtml() {
    const m = mood(g);
    const asleep = now() < g.napUntil;
    const lines = LINES[m];
    const line = asleep ? '😴 Zzz. (Do not wake the athlete.)' : fill(lines[Math.floor(now() / 60000) % lines.length]);
    const no = refuses(g, now());
    let p = '';
    if (panel === 'feed') {
      p = `<div class="gt-list">${Object.entries(FOODS).map(([id, f]) => `<button type="button" class="gt-item" data-gt="feed:${id}"><span>${f.emoji}</span><b>${f.name}</b><small>${f.price ? money(f.price) + ' in chips' : 'free'}</small></button>`).join('')}</div>`;
    } else if (panel === 'train' && drill) {
      const d = DRILLS[drill.id];
      p = `<div class="gt-drill"><b>${d.emoji} ${d.name}</b><small>Tap when the needle is in the green. ${TAPS - drill.taps.length} to go.</small>
        <div class="gt-meter"><span class="gt-zone" style="left:${(drill.zone - 0.11) * 100}%"></span><i class="gt-needle"></i></div>
        <button type="button" class="btn gold gt-wide gt-tap" data-gt="tap">👆 TAP!</button></div>`;
    } else if (panel === 'train') {
      p = `<div class="gt-list">${Object.entries(DRILLS).map(([id, d]) => `<button type="button" class="gt-item" data-gt="drill:${id}"><span>${d.emoji}</span><b>${d.name}</b><small>${d.dir > 0 ? '+' : '−'} ${d.stat === 'stub' ? 'stubbornness' : d.stat}</small></button>`).join('')}</div>
        <p class="gt-small">Costs ${TRAIN_COST.energy} energy and makes it hungry.</p>`;
    } else if (panel === 'wear') {
      p = `<div class="gt-list">${Object.entries(WEAR).map(([id, w]) => {
        const own = g.hats.includes(id);
        const tag = own ? (g.wear === id ? 'wearing ✓' : 'wear') : w.earn ? `win ${w.earn} derbies` : `${money(w.price)} wallet`;
        return `<button type="button" class="gt-item${g.wear === id ? ' on' : ''}" data-gt="wear:${id}"><span>${w.emoji}</span><b>${w.name}</b><small>${tag}</small></button>`;
      }).join('')}</div>`;
    } else if (panel === 'rename') {
      p = `<div class="gt-row"><input class="gt-name-in" maxlength="${NAME_MAX}" aria-label="Goat name"><button type="button" class="btn" data-gt="rename">Rename</button></div>`;
    }
    // names in the queue went through cleanName: no markup characters
    const q = queue?.();
    const queued = !q ? '' : q.phase === 'racing' ? '🏁 A race is running right now. Next one soon.' : q.entrants.length ? `${q.entrants.map((e) => `${WEAR[e.hat]?.emoji || '🐐'} ${e.owner}'s ${e.name}`).join(' · ')}${q.phase === 'open' ? ` · off in ${q.left}s` : ''}` : 'Nobody in the queue yet. Be the first.';
    const cups = g.trophies.slice(0, 12).map((t) => ['🥇', '🥈', '🥉'][t.place - 1]).join('');
    return `
      <div class="gt-head"><b class="gt-name"></b><span>Lv ${goatLevel(g.xp)} · ${MOOD_EMOJI[m]} ${m}</span></div>
      <p class="gt-line"></p>
      ${bar('🍽️ Hunger', g.hunger, g.hunger < 30 ? 'low' : '')}${bar('😊 Happy', g.happy, g.happy < 30 ? 'low' : '')}${bar('⚡ Energy', g.energy, g.energy < 30 ? 'low' : '')}
      <div class="gt-skills">${bar('💨 Speed', g.speed, 'sk')}${bar('⛰️ Stamina', g.stamina, 'sk')}${bar('🐐 Stubborn', g.stub, 'sk bad')}</div>
      <div class="gt-acts">
        <button type="button" class="btn${panel === 'feed' ? ' on' : ''}" data-gt="panel:feed">🍽️ Feed</button>
        <button type="button" class="btn" data-gt="pet">🤲 Pet</button>
        <button type="button" class="btn${panel === 'train' ? ' on' : ''}" data-gt="panel:train"${drill ? ' disabled' : ''}>🏋️ Train</button>
        <button type="button" class="btn" data-gt="nap"${asleep ? ' disabled' : ''}>😴 Nap</button>
        <button type="button" class="btn${panel === 'wear' ? ' on' : ''}" data-gt="panel:wear">🎩 Wardrobe</button>
        <button type="button" class="btn${panel === 'rename' ? ' on' : ''}" data-gt="panel:rename">✏️ Rename</button>
      </div>
      ${p}
      <button type="button" class="btn gold gt-wide gt-derby" data-gt="derby">${q ? '🏁 Online derby: race your friends' : '🏁 Goat Derby'}${no ? ` <small>(it's ${no} tonight: bet only)</small>` : ''}</button>
      ${q ? `<p class="gt-small gt-queue">${queued}</p>` : ''}
      <div class="gt-cabinet"><small>🏆 Trophy cabinet · ${g.races} race${g.races === 1 ? '' : 's'}, ${g.wins} win${g.wins === 1 ? '' : 's'}, ${g.fame} fame</small><div>${cups || '<i>Empty. For now.</i>'}</div></div>`;
  }
  // names and lines go in as text, never HTML
  function fillText() {
    const n = host?.querySelector('.gt-name');
    if (n) n.textContent = `🐐 ${g.name}`;
    const l = host?.querySelector('.gt-line');
    if (l) l.textContent = now() < g.napUntil ? '😴 Zzz. (Do not wake the athlete.)' : fill(LINES[mood(g)][Math.floor(now() / 60000) % LINES[mood(g)].length]);
    const i = host?.querySelector('.gt-row .gt-name-in');
    if (i && !i.value) i.value = g.name;
  }

  function redraw(v) {
    host = v;
    const body = v.querySelector('.gt-body');
    if (!g || !body || !v.querySelector('.gt-pen')) {
      // adopted since the screen was drawn: draw it all again
      app.unmount();
      v.innerHTML = app.html(headerFn);
      return app.mount(v);
    }
    up();
    body.innerHTML = bodyHtml();
    fillText();
  }

  let headerFn = null;
  const app = {
    id: 'goat',
    label: 'Goat',
    emoji: '🐐',
    dot: () => !!g && ['grumpy', 'hungry'].includes(mood(up())),
    html(header) {
      headerFn = header;
      if (!g) return `${header('🐐 Goat', 'adopt one, from a man called Earl')}<div class="ph-scroll gt-app">${adoptHtml()}</div>`;
      up();
      return `${header('🐐 Goat', 'feed it · train it · race it')}<div class="gt-pen"></div><div class="ph-scroll gt-app gt-body">${bodyHtml()}</div>`;
    },
    /** 📱 the pen, built once on the phone's hidden screen while the browser's idle (`v`: this
     *  page, laid out there), so its first open has no shaders left to compile */
    *warm(v) {
      if (!v) return;
      let box = v.querySelector('.gt-pen');
      if (!box) v.appendChild((box = Object.assign(document.createElement('div'), { className: 'gt-pen' }))); // (no goat yet: Earl's one)
      yield* warmGoatPen(box, g);
    },
    mount(v) {
      host = v;
      const box = v.querySelector('.gt-pen');
      if (!box || !g) return;
      pen = new GoatPen(box, g);
      if (now() < g.napUntil) pen.act('sleep');
      fillText();
    },
    unmount() {
      if (drill) cancelAnimationFrame(drill.raf);
      drill = null;
      if (panel === 'train') panel = 'care';
      pen?.dispose();
      pen = null;
      host = null;
    },
    update: redraw,
    click(b) {
      const a = b.dataset.gt;
      if (!a) return false;
      const [kind, id] = a.split(':');
      if (kind === 'adopt') {
        if (wallet.cash() < ADOPT_FEE) return toast('👛 Earl wants ' + money(ADOPT_FEE) + ' from your wallet.'), true;
        wallet.spend(ADOPT_FEE);
        onWallet();
        adopt(b.parentElement.querySelector('.gt-name-in')?.value, 'earl');
        return true;
      }
      if (!g) return true;
      up();
      if (kind === 'panel') panel = panel === id ? 'care' : id;
      else if (kind === 'feed') doFeed(id);
      else if (kind === 'pet') doPet();
      else if (kind === 'nap') doNap();
      else if (kind === 'drill') return startDrill(id), true;
      else if (kind === 'tap') return tap(), true;
      else if (kind === 'wear') wearIt(id);
      else if (kind === 'rename') return rename(b.parentElement.querySelector('.gt-name-in')?.value), true;
      else if (kind === 'derby') return openDerby(), true;
      refresh();
      return true;
    },
  };

  // the phone's badge notices a hungry goat, even while you're away
  setInterval(() => g && !document.hidden && (phone()?.badge(), phone()?.current() === 'goat' && !drill && refresh()), 60000);

  return {
    app,
    adopt,
    bleat,
    has: () => !!g,
    /** your goat, needs brought up to date (null if you don't have one) */
    get: () => up(),
    save,
    raced,
    /** redraw the app if it's open (not mid-drill) */
    refresh: () => g && !drill && phone()?.current() === 'goat' && refresh(),
  };
}
