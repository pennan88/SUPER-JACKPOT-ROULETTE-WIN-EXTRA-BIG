// ⚙️ YOUR STYLE, THE STORE, GOALS AND SETTINGS: four apps on your phone, and everything there is to
// know about your look: what you wear, what you own, what you're trying on, the looks you've saved.
// Dressing up is done in the 👗 boutique (style.js, a room of its own): the Style app shows the way
// there and changes you between saved looks, the Store sells what isn't worn (ringtones, balls, hotel
// rooms). Where there's no casino to walk in, the two of them still do the whole job.

import { AvatarStage, BASE, CATALOG, SLOTS, REQUIRED_SLOTS, DEFAULT_LOOK, portrait, portraitAsync } from './avatar.js';
import { itemLevel } from './levels.js';
import { allControls } from './controls.js';
import { emit } from './events.js';
import { graphics, setGraphics } from './quality.js';

const PHONE_SLOTS = new Set(['phoneSkin', 'wallpaper']);
/** What goes on your body: the boutique's, not the phone's. */
export const WORN = ['top', 'hat', 'glasses', 'neck', 'held', 'back', 'tattoo'];
const BODY_KEYS = ['sex', 'skin', 'hair', 'hairColor', 'facial', 'face', 'build', 'shirt', 'pants', 'shoes', ...WORN];
export const OUTFITS = 4; // how many looks you can save

// 🎚️ how much of the fancy light you get (quality.js keeps it, and does the choosing on Auto)
const GRAPHICS = {
  id: 'graphics',
  label: '🎚️ Graphics',
  desc: 'How much of the fancy light you get. Auto goes by what your computer can take.',
  options: [['auto', 'Auto'], ['high', 'High'], ['medium', 'Medium'], ['low', 'Low']],
  get: graphics,
  set: setGraphics,
};

const money = (n) => '$' + Math.round(n).toLocaleString('en-US');
const byId = (id) => CATALOG.find((c) => c.id === id);

/**
 * @param prefs     [{ id, label, desc, get: () => bool, set: (bool) => void }]
 * @param preview   { tone(id), win(id) }: hear a ringtone, see a win style
 * @param wallet    the store only takes wallet money ({ cash(), spend(v) })
 * @param levels    fancier items need a level ({ level(), progress() })
 * @param goals     the Goals app: { html(), input(el), trophies() }
 * @param openApp   (id) => show another phone app
 * @param boutique  the way to the shop: { go(), blocked() → why not, inside() }, or null where there isn't one
 * @returns app(id) to plug into the phone, plus your look
 */
export function createSettings({ store, sound, toast, wallet, levels, goals, prefs, openApp, boutique = null, preview: demo = {} }) {
  prefs = [...prefs, GRAPHICS];
  const getBalance = () => wallet.cash();
  let look = { ...DEFAULT_LOOK, ...store.get('fr.look', {}) };
  let owned = new Set(store.get('fr.owned', ['tshirt']));
  CATALOG.filter((c) => c.price === 0).forEach((c) => owned.add(c.id)); // the free defaults
  const save = () => {
    store.set('fr.look', look);
    store.set('fr.owned', [...owned]);
  };
  const listeners = [];

  // 👗 what you've got on in the boutique without having paid for it, slot → item. (Not saved: walk
  // out, or reload, and it's back on its hanger)
  const fitted = new Map();
  const fitters = [];
  const refit = () => fitters.forEach((fn) => fn());
  const wearing = () => (fitted.size ? { ...look, ...Object.fromEntries([...fitted].map(([slot, item]) => [slot, item.id])) } : look);
  // 🚪 and the looks you've saved: just the body, whatever's on your phone or in your hotel room
  const outfits = Array.from({ length: OUTFITS }, (_, i) => store.get('fr.outfits', [])?.[i] || null);
  const bodyOf = (l) => Object.fromEntries(BODY_KEYS.map((k) => [k, l[k] ?? null]));
  const sameLook = (a, b) => BODY_KEYS.every((k) => (a[k] ?? null) === (b[k] ?? null));
  const outfitFaces = []; // their pictures, taken when somebody wants to see them
  function outfitFace(i) {
    if (!outfits[i]) return Promise.resolve('');
    return (outfitFaces[i] ??= portraitAsync({ ...DEFAULT_LOOK, ...outfits[i] }).catch(() => ''));
  }
  function saveOutfit(i) {
    outfits[i] = bodyOf(look);
    outfitFaces[i] = null;
    store.set('fr.outfits', outfits);
    refit();
    redraw();
  }
  function wearOutfit(i) {
    const o = outfits[i];
    if (!o) return false;
    const patch = { ...o };
    for (const slot of WORN) if (patch[slot] && !owned.has(patch[slot])) delete patch[slot];
    fitted.clear();
    setLook(patch);
    redraw();
    return true;
  }

  // your face, for the Style app's icon. A new look's face is taken in the background (now: there
  // and then, at load): you, built and compiled and photographed all at once, was a tenth of a
  // second of frozen casino as you came round with a new tattoo
  let face = '';
  let faceFor = 0;
  function refreshFace(now = false) {
    const n = ++faceFor;
    if (!now) {
      // (once you've made your mind up: trying ten hats on is one new face, not ten)
      setTimeout(function photo() {
        if (n !== faceFor) return;
        if (boutique?.inside()) return void setTimeout(photo, 1500); // (you're not done in there)
        portraitAsync(look).then(
          (url) => n === faceFor && (face = url),
          () => {} // (no WebGL for portraits: the last face, or the emoji, will do)
        );
      }, 1500);
      return;
    }
    try {
      face = portrait(look);
    } catch {
      face = ''; // no WebGL for portraits: the emoji will do
    }
  }
  refreshFace(true);

  let host = null; // the phone view the app is drawn in
  let stage = null;
  let tab = null; // which of our apps is showing
  let trying = null; // a store item you're trying on (not bought)
  let storeSlot = 'all';
  let showPhone = false;

  function preview() {
    const l = trying ? { ...look, [trying.slot]: trying.id } : look;
    stage?.setLook(l, { phoneInHand: showPhone || PHONE_SLOTS.has(trying?.slot) });
  }

  /** What trying (or equipping) something does, besides dressing you up. */
  function demoItem(item) {
    if (PHONE_SLOTS.has(item.slot)) showPhone = true;
    if (item.slot === 'ringtone') demo.tone?.(item.id);
    if (item.slot === 'winFx') demo.win?.(item.id);
    if (item.slot === 'emote') stage?.playEmote(item.id);
    if (item.slot === 'hotel') toast(`🏨 ${item.name}: you'll see it the next time you wake up in the hotel. ${item.note}`);
    if (item.slot === 'strategy') toast(`📚 ${item.name}: equip it and the roulette table's 🔁 button plays it. ${item.note}`);
    if (item.slot === 'ball') toast(`🐔 ${item.name}: ${item.note}`);
  }

  function setLook(patch) {
    for (const [slot, id] of Object.entries(patch)) {
      const item = CATALOG.find((c) => c.id === id && c.slot === slot);
      if (item) demoItem(item);
    }
    look = { ...look, ...patch };
    for (const slot of Object.keys(patch)) fitted.delete(slot);
    save();
    preview();
    refreshFace();
    refit();
    listeners.forEach((fn) => fn(look));
    sound.blip(1200, 0.04, 'triangle', 0.07);
  }

  // ---------- the apps' insides ----------
  const swatches = (key, colors) =>
    `<div class="st-swatches">${colors
      .map((c) => `<button type="button" class="st-sw${look[key] === c ? ' on' : ''}" data-set="${key}" data-val="${c}" style="--c:${c}" aria-label="${c}"></button>`)
      .join('')}</div>`;
  const chips = (key, opts) =>
    `<div class="st-chips">${opts
      .map(([v, label]) => `<button type="button" class="st-chip${look[key] === v ? ' on' : ''}" data-set="${key}" data-val="${v}">${label}</button>`)
      .join('')}</div>`;

  // the Style app with a boutique to walk to: the way there, and your saved looks
  function shortcutHtml() {
    const why = boutique.blocked();
    const cards = outfits
      .map((o, i) => {
        const on = o && sameLook(o, look);
        return `<div class="st-item st-look${on ? ' owned' : ''}">
          <button type="button" class="st-try" data-wear="${i}"${o ? '' : ' disabled'}>
            <span class="st-emoji" data-face="${i}">${o ? '👤' : '·'}</span>
            <b>Look ${i + 1}</b>
            <em>${on ? '✓ Wearing it' : o ? 'Tap to change' : 'Nothing saved'}</em>
          </button>
          <button type="button" class="btn st-equip${on ? ' worn' : ''}" data-keep="${i}">${o ? 'Save over it' : 'Save this look'}</button>
        </div>`;
      })
      .join('');
    return `
      <button type="button" class="btn gold st-go" data-boutique="1">👗 Take me to the boutique</button>
      <p class="st-note">${why || 'Hair, clothes, hats, tattoos and a mirror: it all happens in there. 🪞'}</p>
      <h4>Quick change</h4>
      <div class="st-store">${cards}</div>`;
  }
  function putFaces() {
    host?.querySelectorAll('[data-face]').forEach((el) => {
      if (outfits[el.dataset.face]) outfitFace(+el.dataset.face).then((url) => url && (el.innerHTML = `<img class="ph-face" src="${url}" alt="">`));
    });
  }

  function characterHtml() {
    if (boutique) return shortcutHtml();
    const slotRow = ([slot, label]) => {
      const mine = CATALOG.filter((c) => c.slot === slot && owned.has(c.id));
      const none = REQUIRED_SLOTS.has(slot) ? '' : `<button type="button" class="st-chip${!look[slot] ? ' on' : ''}" data-set="${slot}" data-val="">None</button>`;
      return `<h4>${label}</h4><div class="st-chips">${none}${mine
        .map((c) => `<button type="button" class="st-chip${look[slot] === c.id ? ' on' : ''}" data-set="${slot}" data-val="${c.id}">${c.emoji} ${c.name}</button>`)
        .join('')}${mine.length < CATALOG.filter((c) => c.slot === slot).length ? `<button type="button" class="st-chip st-more" data-goto="store" data-slot="${slot}">🛍️ More…</button>` : ''}</div>`;
    };
    return `
      <h4>Body <small>(Auto goes by your hair and your beard)</small></h4>${chips('sex', BASE.sex)}
      <h4>Skin</h4>${swatches('skin', BASE.skin)}
      <h4>Hair</h4>${chips('hair', BASE.hair)}
      <h4>Hair colour</h4>${swatches('hairColor', BASE.hairColor)}
      <h4>Facial hair</h4>${chips('facial', BASE.facial)}
      <h4>Expression</h4>${chips('face', BASE.face)}
      <h4>Build</h4>${chips('build', BASE.build)}
      <h4>T-shirt colour ${!['tshirt', 'tank'].includes(look.top) ? '<small>(wear the T-shirt or tank top to see it)</small>' : ''}</h4>${swatches('shirt', BASE.shirt)}
      <h4>Pants colour ${['tux', 'goldsuit', 'sequin', 'tracksuit', 'bathrobe'].includes(look.top) ? '<small>(this outfit comes with its own)</small>' : ''}</h4>${swatches('pants', BASE.pants)}
      <h4>Shoes ${['tux', 'bathrobe'].includes(look.top) ? '<small>(this outfit comes with its own)</small>' : ''}</h4>${swatches('shoes', BASE.shoes)}
      <div class="st-sep">Your stuff</div>
      ${SLOTS.map(slotRow).join('')}`;
  }

  function storeHtml() {
    const bal = getBalance();
    const lvl = levels.level();
    const here = (slot) => !boutique || !WORN.includes(slot); // (clothes are sold where you can try them on)
    if (!here(storeSlot)) storeSlot = 'all';
    const items = CATALOG.filter((c) => c.price > 0 && here(c.slot) && (storeSlot === 'all' || c.slot === storeSlot));
    const filters = [['all', '✨ All'], ...SLOTS.filter(([slot]) => here(slot))];
    return `${boutique ? '<button type="button" class="btn st-go" data-boutique="1">👗 Clothes, hats and tattoos: in the boutique</button>' : ''}
      <div class="st-chips st-filters">${filters
        .map(([v, label]) => `<button type="button" class="st-chip${storeSlot === v ? ' on' : ''}" data-filter="${v}">${label}</button>`)
        .join('')}</div>
      <div class="st-store">${items
        .map((c) => {
          const has = owned.has(c.id);
          const worn = look[c.slot] === c.id;
          const onTry = trying?.id === c.id;
          const need = itemLevel(c);
          const locked = !has && lvl < need;
          const btn = has
            ? `<button type="button" class="btn st-equip${worn ? ' worn' : ''}" data-equip="${c.id}">${worn ? '✓ Equipped' : 'Equip'}</button>`
            : locked
              ? `<button type="button" class="btn st-buy locked" data-buy="${c.id}">🔒 Level ${need} · ${money(c.price)}</button>`
              : `<button type="button" class="btn gold st-buy${bal < c.price ? ' broke' : ''}" data-buy="${c.id}">Buy ${money(c.price)}</button>`;
          return `<div class="st-item${onTry ? ' trying' : ''}${has ? ' owned' : ''}${locked ? ' locked' : ''}">
            <button type="button" class="st-try" data-try="${c.id}" title="Try it on">
              <span class="st-emoji">${c.emoji}</span>
              <b>${c.name}</b>
              ${c.note ? `<small>${c.note}</small>` : ''}
              <em>${onTry ? '👀 Trying on' : { ringtone: '🔊 Tap to listen', winFx: '🎉 Tap to preview', emote: '🤳 Tap to see it', hotel: '🏨 Tap for details', strategy: '📚 Tap for details', ball: '🐔 Tap for details' }[c.slot] || (has ? 'Owned' : 'Tap to try on')}</em>
            </button>
            ${btn}
          </div>`;
        })
        .join('')}</div>
      <p class="st-note">The store only takes wallet money 👛. Cash out your chips in the 🏦 Bank.</p>`;
  }

  function prefsHtml() {
    return `<div class="st-prefs">${prefs
      .map((p) =>
        p.options
          ? `<div class="st-pref st-wide"><span><b>${p.label}</b><small>${p.desc}</small></span>
          <div class="st-opts">${p.options.map(([v, l]) => `<button type="button" class="st-chip${p.get() === v ? ' on' : ''}" data-pref-opt="${p.id}" data-val="${v}">${l}</button>`).join('')}</div></div>`
          : `<label class="st-pref">
          <span><b>${p.label}</b><small>${p.desc}</small></span>
          <input type="checkbox" data-pref="${p.id}" ${p.get() ? 'checked' : ''}><i class="st-switch"></i>
        </label>`
      )
      .join('')}</div>
      <h4 class="st-keys-h">⌨️ Controls</h4>
      ${allControls().map((c) => `<details class="st-keys"${c.title.includes('floor') ? ' open' : ''}><summary>${c.title}</summary><dl>${c.rows.map(([k, what]) => `<dt>${k}</dt><dd>${what}</dd>`).join('')}</dl></details>`).join('')}
      <p class="st-note">Your character and everything you've bought are saved in this browser.</p>`;
  }

  // the strip under the turntable: your wallet and your level
  function barHtml() {
    const p = levels.progress();
    return `<span class="sa-wallet">👛 <b>${money(getBalance())}</b></span>
      <button type="button" class="sa-cash" data-app="bank">Cash out</button>
      <span class="st-lvl" title="${p.into} / ${p.need} XP to level ${p.level + 1}">⭐ Level ${p.level} <i style="--p:${(p.into / p.need).toFixed(3)}"></i></span>`;
  }

  const BODY = { style: characterHtml, store: storeHtml, goals: () => goals.html(), settings: prefsHtml };

  function redraw() {
    if (!host) return;
    const body = host.querySelector('.ph-scroll');
    const top = body.scrollTop;
    body.innerHTML = BODY[tab]();
    body.scrollTop = top;
    const bar = host.querySelector('.sa-bar');
    if (bar) bar.innerHTML = barHtml();
    putFaces();
  }

  // ---------- plugging into the phone ----------
  function app(id, { label, emoji, title, sub, stageH = 0, bar = false, dock = false, icon }) {
    return {
      id,
      label,
      emoji,
      dock,
      icon,
      html: (header) => `${header(title, sub)}
        ${stageH ? `<div class="sa-stage" style="height:${stageH}px"><span class="sa-hint">Drag to spin 👆</span></div>` : ''}
        ${bar ? `<div class="sa-bar">${barHtml()}</div>` : ''}
        <div class="ph-scroll st-body">${BODY[id]()}</div>`,
      mount(v) {
        host = v;
        tab = id;
        putFaces();
        const box = v.querySelector('.sa-stage');
        if (!box) return;
        stage = new AvatarStage(box, look);
        stage.setShelf(goals.trophies());
        showPhone = PHONE_SLOTS.has(storeSlot) && id === 'store';
        preview();
      },
      unmount() {
        if (tab !== id) return;
        stage?.dispose();
        stage = null;
        host = null;
        tab = null;
        trying = null;
        showPhone = false;
      },
      update: redraw,
      click,
      change,
    };
  }

  const apps = [
    app('style', { label: 'Style', emoji: '👤', title: 'Your style', sub: 'you, but better', stageH: 290, icon: () => (face ? `<img class="ph-face" src="${face}" alt="">` : '') }),
    app('store', { label: 'Store', emoji: '🛍️', title: 'Club Jackpot Store', sub: 'try anything on for free', stageH: 210, bar: true }),
    app('goals', { label: 'Goals', emoji: '🏆', title: 'Goals', sub: 'your trophies are on the shelf', stageH: 170, bar: true }),
    app('settings', { label: 'Settings', emoji: '⚙️', title: 'Settings', dock: true }),
  ];

  // ---------- buying ----------
  const no = (msg) => {
    sound.blip(160, 0.2, 'sawtooth', 0.1);
    toast(msg);
    return false;
  };
  /** Pay for it and put it on: true, or false and a toast that says why not. */
  function buy(item) {
    if (owned.has(item.id)) return true;
    if (levels.level() < itemLevel(item)) return no(`🔒 ${item.name} unlocks at level ${itemLevel(item)}. You're level ${levels.level()}: keep betting!`);
    if (getBalance() < item.price) return no(`👛 ${item.name} costs ${money(item.price)}. Your wallet has ${money(getBalance())}. Cash out some chips in the 🏦 Bank first.`);
    wallet.spend(item.price);
    owned.add(item.id);
    emit('buy', { item });
    trying = null;
    sound.cash();
    setLook({ [item.slot]: item.id });
    toast(`🛍️ ${item.emoji} ${item.name} bought and equipped! (-${money(item.price)})`);
    return true;
  }

  // ---------- taps ----------
  function click(t) {
    if (t.dataset.prefOpt) {
      prefs.find((p) => p.id === t.dataset.prefOpt)?.set(t.dataset.val);
      sound.blip(1000, 0.05, 'triangle', 0.08);
      redraw();
    } else if (tab === 'goals' && goals.input(t)) {
      redraw();
    } else if (t.dataset.boutique) {
      boutique.go();
    } else if (t.dataset.wear) {
      wearOutfit(+t.dataset.wear);
    } else if (t.dataset.keep) {
      saveOutfit(+t.dataset.keep);
      sound.blip(1200, 0.05, 'triangle', 0.08);
      toast(`👗 Saved as look ${+t.dataset.keep + 1}.`);
    } else if (t.dataset.set) {
      setLook({ [t.dataset.set]: t.dataset.val || null });
      redraw();
    } else if (t.dataset.goto) {
      storeSlot = t.dataset.slot || 'all';
      openApp(t.dataset.goto);
    } else if (t.dataset.filter) {
      storeSlot = t.dataset.filter;
      showPhone = PHONE_SLOTS.has(storeSlot);
      preview();
      redraw();
    } else if (t.dataset.try) {
      const item = byId(t.dataset.try);
      if (['ringtone', 'winFx', 'emote', 'hotel', 'strategy', 'ball'].includes(item.slot)) {
        demoItem(item);
        return true;
      }
      trying = trying?.id === item.id ? null : item;
      demoItem(item);
      preview();
      sound.blip(trying ? 1000 : 700, 0.05, 'triangle', 0.07);
      redraw();
    } else if (t.dataset.equip) {
      const item = byId(t.dataset.equip);
      trying = null;
      setLook({ [item.slot]: look[item.slot] === item.id && !REQUIRED_SLOTS.has(item.slot) ? null : item.id });
      redraw();
    } else if (t.dataset.buy) {
      if (buy(byId(t.dataset.buy))) redraw();
    } else return false;
    return true;
  }

  function change(el) {
    if (el.dataset.perk) return goals.input(el);
    const id = el.dataset.pref;
    if (!id) return;
    prefs.find((p) => p.id === id)?.set(el.checked);
    sound.blip(el.checked ? 1000 : 600, 0.05, 'triangle', 0.08);
  }

  return {
    /** one of the phone apps: style, store, goals or settings */
    app: (id) => apps.find((a) => a.id === id),
    look: () => look,
    owns: (id) => owned.has(id),
    // ---------- 👗 for the boutique (style.js) ----------
    /** what's on your body right now: your look, and what you're trying on over it */
    wearing,
    /** change something that's yours, or free */
    set: (patch) => (setLook(patch), redraw()),
    /** try something on without paying (again: off) → is it on? */
    fit(item) {
      const on = fitted.get(item.slot) !== item;
      if (on) fitted.set(item.slot, item);
      else fitted.delete(item.slot);
      refit();
      return on;
    },
    /** what you've got on and haven't paid for */
    basket: () => [...fitted.values()],
    /** …and what the till makes of that: { due: what you can have, locked: what your level's too low for, total } */
    bill() {
      const lvl = levels.level();
      const due = [...fitted.values()].filter((c) => lvl >= itemLevel(c));
      return { due, locked: [...fitted.values()].filter((c) => !due.includes(c)), total: due.reduce((n, c) => n + c.price, 0) };
    },
    /** all of it back on its hangers → how many things that was */
    putBack() {
      const n = fitted.size;
      fitted.clear();
      if (n) refit();
      return n;
    },
    buy: (item) => {
      const ok = buy(item);
      if (ok) redraw();
      return ok;
    },
    outfits: () => outfits,
    outfitFace,
    saveOutfit,
    wearOutfit,
    /** fn() whenever what's on your body, or saved, changes: bought, tried on or taken off */
    onFit: (fn) => fitters.push(fn),
    /** free, and put on (the mystery tattoo you wake up with) */
    give(id) {
      owned.add(id);
      setLook({ [byId(id).slot]: id });
      redraw();
    },
    /** an item earned, not bought (🦹 the heist's balaclava): true if it's new */
    grant(id) {
      if (owned.has(id)) return false;
      owned.add(id);
      save();
      refit();
      redraw();
      return true;
    },
    /** what's in your wallet (the till has it on its display) */
    cash: getBalance,
    /** wallet or level changed: redraw, keeping your scroll */
    refresh() {
      redraw();
      stage?.setShelf(goals.trophies());
    },
    /** fn(look) whenever your character changes */
    onChange: (fn) => listeners.push(fn),
  };
}
