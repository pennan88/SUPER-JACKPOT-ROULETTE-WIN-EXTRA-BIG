// 📱 YOUR PHONE: Messages (Dave, who has feelings), a cab home, food delivery and a selfie
// camera. The handset is 3D (phone3d.js), held in your hand in the casino and drawn by the casino's
// renderer; this file is the phone's apps. Other modules plug in their own apps too: the bank, the
// map, your style, the store, goals, settings, Coming Soon™.

import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { PhoneOverlay, SelfieCam, SCREEN_PX } from './phone3d.js';
import { screens, snapshotAsync, idleSlot } from './screen3d.js';
import { getRenderer, roomEnv, world } from './world.js';
import { rig } from './bake3d.js';
import { REPLIES, buildDave } from './dave.js';
import { DATES, GIFTS, RING, PROPOSE_AT } from './girlfriend.js';
import { WALLPAPERS, playRingtone } from './skins.js';
import { CATALOG } from './avatar.js';
import { emit } from './events.js';
import { throwDrink } from './drinks.js';
import { flyToYou } from './waiter3d.js';
import { hands } from './hands3d.js';
import { surge } from './worldcards.js';
import { acted } from './cardfx3d.js';

const money = (n) => '$' + Math.round(n).toLocaleString('en-US');
const pick = (arr) => arr[(Math.random() * arr.length) | 0];
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

const CAB = { base: 10, surge: 4.8 };
const FOOD = [
  { id: 'kebab', emoji: '🥙', name: 'Kebab', desc: 'Sobers you up a bit. Mostly garlic.', price: 15, sober: 2 },
  { id: 'coffee', emoji: '☕', name: 'Black Coffee', desc: 'Tar, but motivational. Your eyelids sign for it.', price: 6, sober: 2 },
  { id: 'pizza', emoji: '🍕', name: 'Pizza Slice', desc: 'One slice. Cold. Perfect.', price: 8, sober: 1 },
  { id: 'wrap', emoji: '🌯', name: 'Mystery Wrap', desc: 'Could be anything. Could be vodka.', price: 4, sober: 'mystery' },
];
const ETA_S = 8;
const MAX_PHOTOS = 6;

/**
 * Do some work in the browser's spare moments. work() can return a promise (waited for), or an
 * iterator (a generator): its steps are run one after another while there's time to spare, then
 * the rest at the next spare moment; a step that yields a promise waits for it. Each step's small:
 * however much there is to do, no frame waits long for it.
 */
async function slowly(work) {
  let dl = await idleSlot();
  let it;
  try {
    it = work();
    if (!it || typeof it.next !== 'function') return await it;
    for (;;) {
      const { value, done } = it.next();
      if (done) return await value;
      if (typeof value?.then === 'function') {
        await value;
        dl = await idleSlot();
      } else if (dl.timeRemaining() < 3) dl = await idleSlot();
    }
  } catch (err) {
    console.warn('📱', err);
  }
}

const moodLabel = (m) => (m >= 40 ? '🥰 loves you' : m >= 10 ? '🙂 in a good mood' : m > -25 ? '😐 normal Dave' : m > -45 ? '😒 annoyed' : '😤 FURIOUS');
const clock = () => new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });

/**
 * Scrolling, done by hand. The screen sits in a 3D transform (CSS3DRenderer), and Chrome's scroll
 * hit-testing doesn't find the lists inside it: the wheel scrolls the page behind the phone and a
 * finger drag does nothing. So: the wheel scrolls whatever list is under it (a sideways row, like the
 * store's filters, scrolls sideways), and you drag lists with a finger or the mouse (with a little
 * momentum). The map, the turntable and sliders handle their own touches.
 */
function assistScroll(screen) {
  const scrollable = (el, axis) => {
    for (; el && el !== screen; el = el.parentElement) {
      const s = getComputedStyle(el);
      if (axis === 'y' && /auto|scroll/.test(s.overflowY) && el.scrollHeight > el.clientHeight + 1) return el;
      if (axis === 'x' && /auto|scroll/.test(s.overflowX) && el.scrollWidth > el.clientWidth + 1) return el;
    }
    return null;
  };

  screen.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault(); // never the page behind
      const k = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? screen.clientHeight : 1;
      let dx = e.deltaX * k;
      let dy = e.deltaY * k;
      if (e.shiftKey && !dx) [dx, dy] = [dy, 0];
      // a plain mouse wheel over a sideways row (the store's filters) scrolls it sideways
      const row = !dx && scrollable(e.target, 'x');
      if (row && (dy > 0 ? row.scrollLeft + row.clientWidth < row.scrollWidth - 1 : row.scrollLeft > 0)) [dx, dy] = [dy, 0];
      const across = Math.abs(dx) > Math.abs(dy);
      const el = across ? scrollable(e.target, 'x') : scrollable(e.target, 'y');
      el?.scrollBy(across ? { left: dx } : { top: dy });
    },
    { passive: false }
  );

  let drag = null;
  let coast = 0;
  let dragged = false; // a drag isn't a tap
  screen.addEventListener('pointerdown', (e) => {
    cancelAnimationFrame(coast);
    dragged = false;
    if ((e.pointerType === 'mouse' && e.button !== 0) || e.target.closest('canvas, input[type=range]')) return;
    // screen pixels per pixel of the phone's screen (it's scaled by the 3D view)
    const scale = screen.getBoundingClientRect().height / screen.offsetHeight || 1;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, scale, el: null, axis: null, v: 0, t: e.timeStamp, target: e.target };
  });
  screen.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = (e.clientX - drag.x) / drag.scale;
    const dy = (e.clientY - drag.y) / drag.scale;
    if (!drag.axis) {
      if (Math.hypot(dx, dy) < 8) return;
      drag.axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
      drag.el = scrollable(drag.target, drag.axis);
      dragged = true;
    }
    if (!drag.el) return;
    const d = drag.axis === 'x' ? dx : dy;
    if (drag.axis === 'x') drag.el.scrollLeft -= d;
    else drag.el.scrollTop -= d;
    const dt = Math.max(1, e.timeStamp - drag.t);
    drag.v = 0.8 * (d / dt) + 0.2 * drag.v; // px per ms, smoothed
    drag.x = e.clientX;
    drag.y = e.clientY;
    drag.t = e.timeStamp;
  });
  const release = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const { el, axis } = drag;
    let v = drag.v * 16; // px per frame
    drag = null;
    if (!el || Math.abs(v) < 0.5) return;
    const step = () => {
      if (axis === 'x') el.scrollLeft -= v;
      else el.scrollTop -= v;
      v *= 0.94;
      if (Math.abs(v) > 0.3) coast = requestAnimationFrame(step);
    };
    coast = requestAnimationFrame(step);
  };
  screen.addEventListener('pointerup', release);
  screen.addEventListener('pointercancel', release);
  screen.addEventListener(
    'click',
    (e) => {
      if (!dragged) return;
      dragged = false;
      e.stopPropagation();
      e.preventDefault();
    },
    true
  );
}

// 🍺 the Dave wallpaper: a picture of him, taken once by the casino's renderer (in the background,
// so it's ready before you ever see it; red till then)
let daveWallpaper = null;
let daveShooting = false;
function renderDaveWallpaper(then) {
  if (daveWallpaper || daveShooting || !getRenderer()) return daveWallpaper;
  daveShooting = true;
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0x552222, 1.2));
  const key = new THREE.DirectionalLight(0xffffff, 1.6);
  key.position.set(1, 2, 3);
  scene.add(key);
  const d = buildDave();
  d.armL.g.rotation.x = -2.2; // cheers 🍺
  rig(d.root);
  scene.add(d.root);
  const cam = new THREE.PerspectiveCamera(32, 380 / 800, 0.1, 50);
  cam.position.set(0.3, 1.5, 6.5);
  cam.lookAt(0, 1.2, 0);
  snapshotAsync(scene, cam, 380, 800, { mime: 'image/jpeg', bg: '#c0182a' })
    .then((url) => {
      daveWallpaper = url;
      then?.();
    })
    .catch(() => {})
    .finally(() => {
      daveShooting = false;
      scene.traverse((o) => {
        o.skeleton?.dispose();
        o.geometry?.dispose();
        [].concat(o.material || []).forEach((m) => m.dispose());
      });
    });
  return null;
}

/**
 * @param canOpen       () => bool, nothing else is taking over the screen
 * @param roomVisible   () => bool, the roulette room is showing (the courier walks in there)
 * @param bannersOn     () => bool, show Dave's text banners (a setting)
 * @param fight         { able() → bool, punch(), block() }: your fists (V, the right button) with the phone
 *                      in your hand. It's put away first
 *
 * Plug-in apps (phone.add(app)):
 *   { id, label, emoji, icon?() (html for the icon), dot?() (a badge), dock? (sits in the dock),
 *     html(header), mount?(view) once drawn, unmount?() when you leave,
 *     update?(view) (redraw in place, for apps with a 3D scene in them),
 *     click?(button) → true if it was theirs, input?(el), change?(el) }
 */
export function createPhone({ store, sound, toast, booze, dave, gf, hangover, settings, courier, getBalance, spend, pause3d, resume3d, canOpen, roomVisible, bannersOn = () => true, room = () => null, warmUp = [], fight = null }) {
  const apps = new Map(); // the plug-in apps, by id
  let layer = null; // truthy while the phone's out (its 3D layer)
  let grabbed = null; // the canvas that had the mouse when you took the phone out
  let overlay = null; // the handset and your hands: made once, kept (phone3d.js)
  let screen = null; // its screen (the HTML on the glass), likewise
  let view = 'home';
  let selfie = null;
  let typing = false;
  let chips = null;
  let cab = 'idle';
  let order = null; // { item, left }
  let photos = store.get('fr.selfies', []);
  let viewing = null;
  let chatWith = 'dave'; // whose messages you're reading: 'dave', 'gf' or 'room' (👯 your online room)
  let gfTyping = false;
  let gfChips = null;
  let gfMenu = null; // 'date' | 'gift' | null: the menu open under their thread
  let gfSure = false; // tapped "break up" once

  // ---------- the button under your thumb ----------
  // (with a keyboard it's T, and there's nothing on the screen at all: it buzzes in your pocket. On a
  // touch screen a thumb needs something to press: style.css)
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'phone-btn';
  button.innerHTML = '📱<b class="ph-badge"></b>';
  button.setAttribute('aria-label', 'Open your phone');
  button.addEventListener('click', () => (layer ? close() : open()));
  document.body.appendChild(button);
  const badge = () => {
    const n = dave.unread() + gf.unread() + (room()?.unread || 0);
    const other = [...apps.values()].some((a) => a.dot?.());
    button.querySelector('.ph-badge').textContent = n ? (n > 9 ? '9+' : n) : other ? '!' : '';
    button.classList.toggle('has-unread', n > 0 || other);
  };
  badge();
  // ⌨️ T, as in telephone (and P, as ever): out it comes, and away it goes. A t in a text is a t, though
  // (a slider or a tick box you've just touched isn't something you type in)
  const inField = () => {
    const el = document.activeElement;
    return !!el && (el.isContentEditable || /^(TEXTAREA|SELECT)$/.test(el.tagName) || (el.tagName === 'INPUT' && !/^(range|checkbox|radio|button|submit|reset|color|file)$/.test(el.type)));
  };
  addEventListener('keydown', (e) => {
    if ((e.code !== 'KeyT' && e.code !== 'KeyP') || e.repeat || e.ctrlKey || e.metaKey || e.altKey || inField()) return;
    if (layer) close();
    else open();
  });

  // ---------- the noises it makes ----------
  /** A bit of hiss through a filter: from is where it starts, to is where it's going (Hz). */
  function hiss(dur, vol, from, to, delay = 0) {
    if (sound.muted) return;
    const c = sound.ensure();
    const t = c.currentTime + delay;
    const src = c.createBufferSource();
    src.buffer = sound.noiseBuf();
    const f = c.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = 0.8;
    f.frequency.setValueAtTime(from, t);
    f.frequency.exponentialRampToValueAtTime(to, t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + dur * 0.3);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(sound.bus());
    src.start(t, Math.random(), dur);
  }
  const NOISES = {
    // 👖 a hand in and out of a pocket
    rustle: () => (hiss(0.13, 0.2, 700, 2400), hiss(0.1, 0.14, 2600, 1100, 0.09)),
    // the button on the side: the screen's on, or off
    click: () => (hiss(0.018, 0.3, 5200, 3000), sound.blip(1900, 0.02, 'triangle', 0.08), sound.blip(1250, 0.03, 'triangle', 0.05, 0.03)),
    // bzz-bzz, through a trouser leg
    buzz() {
      if (sound.muted) return;
      const c = sound.ensure();
      for (const at of [0, 0.26]) {
        const t = c.currentTime + at;
        const o = c.createOscillator();
        o.type = 'square';
        o.frequency.value = 148;
        const f = c.createBiquadFilter();
        f.type = 'lowpass';
        f.frequency.value = 380;
        const g = c.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(0.13, t + 0.02);
        g.gain.setValueAtTime(0.13, t + 0.15);
        g.gain.linearRampToValueAtTime(0.0001, t + 0.19);
        o.connect(f).connect(g).connect(sound.bus());
        o.start(t);
        o.stop(t + 0.2);
      }
    },
  };
  const calm = () => document.body.classList.contains('reduce-motion');
  let noteT = 0;
  let taught = store.get('fr.phoneKey', false); // you know which key it is
  const learnt = () => taught || store.set('fr.phoneKey', (taught = true));
  /** Somebody wants you: it buzzes, in your hand or in your pocket. */
  function buzz() {
    if (!calm()) button.animate([{ rotate: '0deg' }, { rotate: '-14deg' }, { rotate: '12deg' }, { rotate: '-9deg' }, { rotate: '0deg' }], 500);
    if (layer) return overlay.vibrate();
    NOISES.buzz();
    // (you feel it: your hands jump a hair. Not in the middle of a fight, they've got enough on)
    const h = hands();
    if (h?.auto === 'guard' && !h.asked) h.jolt = Math.max(h.jolt, 0.25);
    if (taught || !bannersOn()) return;
    learnt();
    setTimeout(() => layer || toast(matchMedia('(pointer: coarse)').matches ? "📱 That's your phone, buzzing in your pocket. Tap 📱 to take it out." : "📱 That's your phone, buzzing in your pocket. Press T to take it out."), 1800);
  }

  // ---------- the handset, made once ----------
  // Everything the phone needs is built, its shaders compiled and everything drawn once while the
  // browser's idle, a small piece at a time, starting while the curtain's still up: taking it out
  // never builds or compiles anything (that was the ¾-second freeze, plus two new WebGL contexts,
  // every time it came out).
  // The casino's reflection map, first: making it compiles shaders on the spot, so it's made now,
  // while the casino's still loading, not as you walk in.
  if (getRenderer()) roomEnv(getRenderer(), () => new RoomEnvironment());
  const glass = () => `
      <div class="ph-status"><span class="ph-time">${clock()}</span><span class="ph-island"></span><span class="ph-icons">📶 🔋</span></div>
      <div class="ph-view"></div>
      <button type="button" class="ph-homebar" aria-label="Home"></button>`;
  function buildScreen() {
    if (screen || !getRenderer()) return;
    screen = document.createElement('div');
    screen.className = `ph-screen skin-${settings.look().phoneSkin}`;
    screen.style.width = SCREEN_PX.w + 'px';
    screen.style.height = SCREEN_PX.h + 'px';
    screen.innerHTML = glass();
    assistScroll(screen);
    screen.addEventListener('click', onClick);
    screen.addEventListener('input', (e) => apps.get(view)?.input?.(e.target));
    screen.addEventListener('change', (e) => apps.get(view)?.change?.(e.target));
  }
  /** The handset: made now, put together a piece at a time (what's returned: the rest of it). */
  function buildPhone() {
    if (overlay || !getRenderer()) return;
    buildScreen();
    overlay = new PhoneOverlay(screen, {
      skin: settings.look().phoneSkin,
      drunk: () => Math.min(1, (booze?.level?.() ?? 0) / 4), // and how steady they are
      onOutside: () => close(),
      onRight: () => fight?.able() && close(true, { hurry: true, then: fight.block }), // 🛡️ arms up (once it's away)
      cue: (what) => NOISES[what](),
    });
    screens.prefill(3); // the canvases the apps' 3D scenes are copied into
    return overlay.building();
  }
  /** All of it, right now (you got it out before the browser had a moment to spare). */
  function build() {
    buildPhone();
    overlay?.complete();
  }
  let inTheDark = (async () => {
    await slowly(buildScreen);
    await slowly(buildPhone); // the handset first: T pressed early mustn't have to build it on the spot
    await slowly(() => overlay?.warm());
    // your dressing room right behind it (Style's the first app on the screen, and its shaders were made
    // on the tap that opened it: a third of a second of nothing moving), and while the GPU's at that…
    const stages = (async () => {
      for (const fn of warmUp) await slowly(fn);
    })();
    // …every app's page, laid out once in the dark: it's quick, and it's what an app opened in
    // the first half minute tripped over (the 3D below can take that long on a cold GPU)
    for (const [id, a] of apps) await slowly(() => layOut(id, a));
    await stages;
    await slowly(() => {
      if (getRenderer()) selfie ??= new SelfieCam({ look: settings.look() });
      return selfie?.building(); // (you, Dave, the bills: a piece at a time)
    });
    await slowly(() => selfie?.warm());
    // and all the pages once more: the bits above load fonts of their own, and each font that comes
    // in has the browser forget what it had worked out for every page's text (the Store paid 90 ms
    // for that, opened after another app)
    await document.fonts?.ready;
    again = false; // (a font that comes in from here on: one more go, after this one)
    for (const [id, a] of apps) {
      const v = await slowly(() => layOut(id, a)); // (the second time's quick)
      if (a.warm) await slowly(() => a.warm(v)); // (…the map, the goat's pen)
    }
    dark?.remove();
    dark = null;
    await slowly(() => wallpaperCss() && null); // (the Dave wallpaper, if that's yours)
  })();
  // A font that comes in later still (a new letter somewhere, the goat's pen's lettering) does the
  // same: the pages are laid out in the dark again once it's in, one go at a time, after the rest
  let again = true; // (a go's already on its way: the one just above)
  const goAgain = async () => {
    await document.fonts.ready;
    again = false;
    for (const [id, a] of apps) await slowly(() => layOut(id, a));
    dark?.remove();
    dark = null;
  };
  document.fonts?.addEventListener?.('loadingdone', () => {
    if (again) return;
    again = true;
    inTheDark = inTheDark.then(goAgain, goAgain);
  });

  // ---------- the apps' pages, laid out once in the dark ----------
  // A page's first layout costs many times what any later one does (its styles, fonts and emoji all
  // worked out for the first time): the Store's was 130 ms, in the middle of a frame, the first
  // time you tapped it. So each app's page is put together once on a hidden copy of the screen,
  // a dozen boxes at a time, each lot laid out before the next, while the browser's idle. Tapping
  // it for real is then as quick as the second time.
  let dark = null;
  function* layOut(id, a) {
    if (!screen) return null;
    if (!dark) {
      dark = document.createElement('div');
      dark.setAttribute('aria-hidden', 'true');
      dark.inert = true;
      dark.style.cssText = `position:fixed;left:-9999px;top:0;width:${SCREEN_PX.w}px;height:${SCREEN_PX.h}px;visibility:hidden;pointer-events:none;contain:strict`;
      dark.innerHTML = glass();
      document.body.appendChild(dark);
    }
    dark.className = `ph-screen skin-${settings.look().phoneSkin}`;
    const v = dark.querySelector('.ph-view');
    v.replaceChildren();
    v.className = `ph-view v-${id}`;
    const page = document.createElement('template');
    page.innerHTML = a.html(header);
    yield;
    const into = new Map([[page.content, v]]);
    const walk = document.createTreeWalker(page.content);
    let n = 0;
    for (let node = walk.nextNode(); node; node = walk.nextNode()) {
      const copy = node.cloneNode(false);
      into.get(node.parentNode).appendChild(copy);
      into.set(node, copy);
      if (++n % 12 === 0) {
        void v.offsetHeight; // (laid out: now, while there's time, not when it's tapped)
        yield;
      }
    }
    void v.offsetHeight;
    return v;
  }

  // ---------- open / close ----------
  function open(app = 'home') {
    if (layer) return show(app);
    if (!canOpen()) return toast('📱 Not now, you have your hands full.');
    build(); // (only if you got it out before the browser had a moment to)
    if (!overlay) return toast('📱 One sec, your phone is still in your pocket.');
    // the mouse is your finger now: let it go first. (Pressing T while walking round, it's grabbed by
    // the casino: your finger would sit dead still in the middle and every tap go to the casino)
    grabbed = document.pointerLockElement; // (and you'll get it back when you put the phone away)
    if (grabbed) document.exitPointerLock?.();
    layer = overlay.layer;
    document.body.classList.add('phone-on');
    screen.className = `ph-screen skin-${settings.look().phoneSkin}`;
    overlay.setSkin(settings.look().phoneSkin);
    pause3d(); // (the games of skill wait for you; the casino doesn't)
    overlay.open();
    addEventListener('keydown', onKey, true);
    show(app);
    learnt();
  }

  /** hurry: quick about it. then: what you put it away for, once it's in your pocket. */
  function close(regrab = true, { hurry = false, then = null } = {}) {
    if (!layer) return;
    if (screen.contains(document.activeElement)) document.activeElement.blur(); // (your keys are your feet again)
    // phone away, eyes up: the mouse is the casino's again, in the same click (no second click to look
    // round). Not after Esc: the browser won't hand the mouse back on that one
    const was = grabbed;
    grabbed = null;
    if (regrab && was?.isConnected && !document.pointerLockElement) {
      document.body.classList.remove('phone-on'); // (or the casino would let go of it again straight away)
      try {
        was.requestPointerLock()?.catch?.(() => {});
      } catch {}
    }
    stopCamera();
    apps.get(view)?.unmount?.();
    view = 'home'; // (the next time it comes out, it's on its home screen)
    layer = null;
    removeEventListener('keydown', onKey, true);
    document.body.classList.remove('phone-on');
    resume3d();
    overlay.close(() => {
      // (put away and straight back out again: it's still in your hand)
      if (layer) return;
      overlay.hide();
      screen.querySelector('.ph-view').replaceChildren(); // the screen goes dark in your pocket
      then?.();
    }, hurry);
    badge();
  }

  const onKey = (e) => {
    if (e.code === 'Escape') close(false); // (away, whatever's on it: ‹ and the bar at the bottom go back)
    // 👊 V: somebody's asking for it. The phone goes away first
    if (e.code === 'KeyV' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && !inField() && fight?.able()) {
      e.stopImmediatePropagation();
      close(true, { hurry: true, then: fight.punch });
    }
    if (e.code === 'Space' || e.code === 'Escape') {
      e.stopPropagation(); // not a spin, not the slots
      if (!/INPUT|TEXTAREA/.test(e.target.tagName) || e.code === 'Escape') e.preventDefault(); // (but typing a space works)
    }
  };

  function show(app) {
    if (view === 'camera' && app !== 'camera') stopCamera();
    if (view !== app) apps.get(view)?.unmount?.();
    view = app;
    viewing = null;
    if (app === 'messages') {
      chips = null;
      gfChips = null;
      if (!dave.met() && gf.met()) chatWith = 'gf';
      if (chatWith === 'room' ? !room() : !dave.met() && !gf.met() && room()) chatWith = room() ? 'room' : gf.met() ? 'gf' : 'dave';
      markRead();
    }
    render();
    badge();
  }

  // ---------- screens ----------
  function render() {
    if (!screen || !layer) return; // (in your pocket, it's dark)
    screen.querySelector('.ph-time').textContent = clock();
    const v = screen.querySelector('.ph-view');
    const ext = apps.get(view);
    v.className = `ph-view v-${view}`;
    if (ext) {
      ext.unmount?.();
      v.innerHTML = ext.html(header);
      ext.mount?.(v);
    } else {
      v.innerHTML = { home: homeHtml, messages: messagesHtml, cab: cabHtml, food: foodHtml, camera: cameraHtml }[view]();
    }
    if (view === 'camera' && viewing == null) startCamera(); // (a new viewfinder: the camera's on it)
    if (view === 'messages') {
      const list = v.querySelector('.msg-list');
      if (list) list.scrollTop = list.scrollHeight;
      v.querySelector('.msg-input')?.addEventListener('keydown', (e) => e.key === 'Enter' && sendRoom());
    }
  }

  /** Redraw an app if it's on screen, keeping your scroll (an app with a 3D scene redraws itself in place). */
  function refresh(id) {
    if (!screen || !layer || (id && view !== id && view !== 'home')) return;
    const v = screen.querySelector('.ph-view');
    const ext = apps.get(view);
    if (ext?.update) return ext.update(v);
    const top = v.querySelector('.ph-scroll')?.scrollTop;
    render();
    const now = v.querySelector('.ph-scroll');
    if (now && top) now.scrollTop = top;
  }

  function wallpaperCss() {
    const id = settings.look().wallpaper.replace(/wall$/, '');
    if (id === 'selfie' && photos.length) return `center/cover no-repeat url(${photos[photos.length - 1]})`;
    if (id === 'dave') {
      const url = renderDaveWallpaper(() => view === 'home' && refresh());
      return url ? `center/cover no-repeat url(${url})` : '#c0182a'; // (Dave's red, till his photo's ready)
    }
    return (WALLPAPERS[id] || WALLPAPERS.neon).css || WALLPAPERS.neon.css;
  }

  function homeHtml() {
    const n = dave.unread() + gf.unread() + (room()?.unread || 0);
    const app = (id, emoji, label, extra = '') => `<button type="button" class="ph-app" data-app="${id}"><span class="ph-icon i-${id}">${emoji}${extra}</span><small>${label}</small></button>`;
    const dot = (d) => (d ? `<b class="ph-dot">${d === true ? '!' : d}</b>` : '');
    const ext = (a) => app(a.id, a.icon?.() || a.emoji, a.label, dot(a.dot?.()));
    const all = [...apps.values()];
    return `
      <div class="ph-home" style="background:${wallpaperCss()}">
        <div class="ph-clock">${clock()}</div>
        <div class="ph-date">${new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}</div>
        <div class="ph-grid">
          ${all.filter((a) => !a.dock && !a.hidden).map(ext).join('')}
          ${app('cab', '🚕', 'CabCab')}
          ${app('food', '🛵', 'GrubGrab')}
          ${app('camera', '📸', 'Camera')}
        </div>
        <p class="ph-tip">Press <kbd>T</kbd> to put your phone away</p>
        <div class="ph-dock">
          ${app('messages', '💬', 'Messages', dot(n))}
          ${all.filter((a) => a.dock).map(ext).join('')}
        </div>
      </div>`;
  }

  const header = (title, sub = '') => `<div class="ph-head"><button type="button" class="ph-back" data-app="home">‹</button><div><b>${title}</b>${sub ? `<small>${sub}</small>` : ''}</div></div>`;

  // Dave and (if you've met her) Scarlett, a tab each
  function threadTabs() {
    const tab = (id, label, n) => `<button type="button" class="msg-tab${chatWith === id ? ' on' : ''}" data-thread="${id}">${label}${n ? ` <b>${n}</b>` : ''}</button>`;
    const c = room();
    const tabs = [dave.met() && tab('dave', 'Dave 🍺', dave.unread()), gf.met() && tab('gf', `${gf.name()} ${gf.emoji()}`, gf.unread()), c && tab('room', `👯 ${c.code}`, c.unread)].filter(Boolean);
    return tabs.length > 1 ? `<div class="msg-tabs">${tabs.join('')}</div>` : '';
  }
  function markRead() {
    if (chatWith === 'gf') gf.markRead();
    else if (chatWith === 'room') room()?.read();
    else dave.markRead();
  }

  // 💬 your online room: everyone in it, in one thread (names and messages are text, never markup)
  function roomHtml() {
    const c = room();
    const bubbles = c.list
      .map((m, i) => {
        const prev = c.list[i - 1];
        const stamp = !prev || m.at - prev.at > 5 * 60000 ? `<div class="msg-stamp">${new Date(m.at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}</div>` : '';
        const who = m.from !== c.me && (stamp || prev?.from !== m.from) ? `<div class="msg-who">${c.face(m.from)}${esc(m.name)}</div>` : '';
        return `${stamp}${who}<div class="msg ${m.from === c.me ? 'me' : 'them'}">${esc(m.text)}</div>`;
      })
      .join('');
    return `
      ${header(`👯 Room ${c.code}`, `${c.people} in the room`)}
      ${threadTabs()}
      <div class="msg-list">${bubbles || '<div class="msg-empty">Nobody has said anything yet.<br><small>Be the first. Make it count.</small></div>'}</div>
      <div class="msg-send"><input class="msg-input" maxlength="200" placeholder="Message the room" autocomplete="off" aria-label="Message the room"><button type="button" data-rsend aria-label="Send">↑</button></div>`;
  }
  function sendRoom() {
    const input = screen?.querySelector('.msg-input');
    const text = input?.value.trim();
    if (!text || !room()) return;
    input.value = '';
    sound.blip(1400, 0.04, 'sine', 0.06);
    room()
      .send(text)
      .then((ok) => ok || toast("💬 That didn't send. Slow down a little, or the room isn't answering."));
  }

  function bubblesHtml(list, mine) {
    return list
      .map((x, i) => {
        const prev = list[i - 1];
        const stamp = !prev || x.t - prev.t > 5 * 60000 ? `<div class="msg-stamp">${new Date(x.t).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}</div>` : '';
        return `${stamp}<div class="msg ${x.from === mine ? 'me' : 'them'}">${esc(x.m)}</div>`;
      })
      .join('');
  }

  function gfHtml() {
    gfChips ??= ['sweet', 'flirty', 'cold'].map((kind) => ({ kind, m: pick(gf.replies[kind]) })).sort(() => Math.random() - 0.5);
    const list = gf.thread();
    const last = list[list.length - 1];
    const love = gf.love();
    const sub = gfTyping ? 'typing…' : gf.dating() ? `${gf.married() ? '💍 ' : ''}your ${gf.title()} · ❤️ ${love}%` : gf.ended() === 'breakup' ? '💔 you ended it' : '💔 dumped you';
    const menu =
      gfMenu === 'date'
        ? `<div class="gf-menu">${DATES.map((d) => `<button type="button" class="gf-opt" data-gdate="${d.id}"><span>${d.emoji}</span><b>${d.name}</b><em>${d.cost ? money(d.cost) : 'free'}</em></button>`).join('')}</div>`
        : gfMenu === 'gift'
        ? `<div class="gf-menu">${GIFTS.map((g) => `<button type="button" class="gf-opt${gf.gifts()[g.slot] === g.id ? ' worn' : ''}" data-ggift="${g.id}"><span>${g.emoji}</span><b>${g.name}</b><em>👛 ${money(g.price)}</em></button>`).join('')}</div>`
        : `<div class="msg-chips">${gfChips.map((c) => `<button type="button" class="msg-chip ${c.kind === 'sweet' ? 'nice' : c.kind === 'cold' ? 'mean' : 'weird'}" data-greply="${c.kind}" data-m="${esc(c.m)}">${esc(c.m)}</button>`).join('')}</div>`;
    const canPropose = !gf.married() && !gf.engaged() && love >= PROPOSE_AT;
    const actions = `<div class="gf-actions">
        <button type="button" class="gf-act${gfMenu === 'date' ? ' on' : ''}" data-gmenu="date">💌 Date</button>
        <button type="button" class="gf-act${gfMenu === 'gift' ? ' on' : ''}" data-gmenu="gift">🎁 Gift</button>
        <button type="button" class="gf-act breakup${gfSure ? ' sure' : ''}" data-gbreakup>${gfSure ? (gf.married() ? '💔 Divorce? Tap again' : '💔 Sure? Tap again') : '💔'}</button>
        ${canPropose ? `<button type="button" class="gf-act ring" data-gpropose>💍 Propose · 👛 ${money(RING)}</button>` : ''}
      </div>`;
    return `
      ${header(`${gf.name()} ${gf.emoji()}`, sub)}
      ${threadTabs()}
      ${gf.dating() ? `<div class="gf-meter"><i style="width:${love}%"></i></div>` : ''}
      <div class="msg-list">${bubblesHtml(list, 'me')}${last?.from === 'me' ? '<div class="msg-seen">Delivered</div>' : ''}${gfTyping ? '<div class="msg them typing"><i></i><i></i><i></i></div>' : ''}</div>
      ${gf.dating() ? actions + menu : ''}`;
  }

  function messagesHtml() {
    if (chatWith === 'room' && room()) return roomHtml();
    if (chatWith === 'gf' && gf.met()) return gfHtml();
    if (!dave.met()) {
      return `${header('Messages')}${threadTabs()}<div class="msg-empty">No messages yet.<br><small>You don't know anyone called Dave. Yet.</small></div>`;
    }
    chips ??= [pick(REPLIES.nice), pick(REPLIES.weird), pick(REPLIES.mean)]
      .map((m, i) => ({ kind: ['nice', 'weird', 'mean'][i], m }))
      .sort(() => Math.random() - 0.5);
    const wantsSorry = dave.wantsSorry();
    const thread = dave.thread();
    const bubbles = thread
      .map((x, i) => {
        const prev = thread[i - 1];
        const stamp = !prev || x.t - prev.t > 5 * 60000 ? `<div class="msg-stamp">${new Date(x.t).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}</div>` : '';
        return `${stamp}<div class="msg ${x.from === 'me' ? 'me' : 'them'}">${esc(x.m)}</div>`;
      })
      .join('');
    const last = thread[thread.length - 1];
    const seen = last?.from === 'me' ? '<div class="msg-seen">Delivered</div>' : '';
    return `
      ${header('Dave 🍺', typing ? 'typing…' : moodLabel(dave.mood()))}
      ${threadTabs()}
      <div class="msg-list">${bubbles}${seen}${typing ? '<div class="msg them typing"><i></i><i></i><i></i></div>' : ''}</div>
      <div class="msg-chips">
        ${dave.storyChips().map((c) => `<button type="button" class="msg-chip story" data-story="${esc(c.id)}" data-m="${esc(c.m)}">${esc(c.m)}</button>`).join('')}
        ${wantsSorry ? `<button type="button" class="msg-chip sorry" data-reply="sorry" data-m="${esc(REPLIES.sorry[0])}">${esc(REPLIES.sorry[0])}</button>` : ''}
        ${chips.map((c) => `<button type="button" class="msg-chip ${c.kind}" data-reply="${c.kind}" data-m="${esc(c.m)}">${esc(c.m)}</button>`).join('')}
      </div>`;
  }

  function cabHtml() {
    const times = surge(CAB.surge);
    const fare = CAB.base * times;
    const body = {
      idle: `
        <div class="cab-card">
          <div class="cab-row"><span>📍 From</span><b>Club Jackpot, table 7</b></div>
          <div class="cab-row"><span>🏠 To</span><b>Home</b></div>
          <div class="cab-row"><span>💸 Fare</span><b>${times > 1 ? `${money(CAB.base)} × <span class="surge">${times}× surge</span> = ` : ''}${money(fare)}</b></div>
          <button type="button" class="btn gold wide" data-cab="book">🚕 Request ride · ${money(fare)}</button>
          <p class="cab-fine">${times > 1 ? 'Surge pricing is in effect because it is always in effect.' : 'No surge. Kevin has restarted the app twice. He is confused.'}</p>
        </div>`,
      coming: `<div class="cab-card"><div class="cab-car">🚕</div><b>Kevin (4.9★) is on his way</b><p>Silver Prius · smells like pine</p><div class="cab-bar"><i></i></div></div>`,
    }[cab];
    return `${header('CabCab')}<div class="cab-map"><i class="road h1"></i><i class="road h2"></i><i class="road v1"></i><i class="road v2"></i><span class="pin you">🎰</span><span class="pin home">🏠</span>${cab === 'coming' ? '<span class="pin car">🚕</span>' : ''}</div>${body}`;
  }

  function foodHtml() {
    if (order) {
      return `${header('GrubGrab')}<div class="food-track"><div class="food-big">🛵</div><b>Marco is bringing your ${order.item.emoji} ${order.item.name}</b><p>${order.left > 0 ? `Arriving in ${order.left}s` : 'At your table!'}</p><div class="cab-bar"><i style="width:${(1 - order.left / ETA_S) * 100}%"></i></div><p class="cab-fine">Put your phone away to watch him walk in.</p></div>`;
    }
    return `${header('GrubGrab', 'delivers to casino tables, sadly')}<div class="food-list">${FOOD.map(
      (f) => `<div class="food-item"><span class="food-emoji">${f.emoji}</span><div><b>${f.name}</b><small>${f.desc}</small></div><button type="button" class="btn gold" data-food="${f.id}">${money(f.price)}</button></div>`
    ).join('')}</div>`;
  }

  function cameraHtml() {
    if (viewing != null) {
      return `${header('Photo')}<div class="cam-view"><img src="${photos[viewing]}" alt="Selfie"></div><button type="button" class="btn wide" data-photo-close>Back to camera</button>`;
    }
    return `
      ${header('Camera', 'selfie mode 🤳')}
      <div class="cam-finder"><div class="cam-flash"></div></div>
      <div class="cam-emotes">${ownedEmotes()
        .map((e) => `<button type="button" class="cam-emote${e.id === emote ? ' on' : ''}" data-emote="${e.id}" title="${e.name}">${e.emoji}</button>`)
        .join('')}</div>
      <div class="cam-controls">
        <button type="button" class="cam-look" data-settings title="Change your look">👕</button>
        <button type="button" class="cam-shutter" data-shoot aria-label="Take selfie"></button>
        <span class="cam-count">${photos.length}/${MAX_PHOTOS}</span>
      </div>
      <div class="cam-roll">${photos.map((p, i) => `<button type="button" data-photo="${i}"><img src="${p}" alt=""></button>`).reverse().join('') || '<small>No selfies yet. Be brave.</small>'}</div>`;
  }

  // ---------- the selfie camera ----------
  let emote = settings.look().emote;
  const ownedEmotes = () => CATALOG.filter((c) => c.slot === 'emote' && settings.owns(c.id));
  // (one camera scene, kept: it's shown on the viewfinder while the app's open)
  function startCamera() {
    const finder = screen?.querySelector('.cam-finder');
    if (!finder) return;
    selfie ??= new SelfieCam({ look: settings.look() });
    selfie.show(finder, { drunk: booze.level(), dave: dave.met() && (dave.here() || Math.random() < 0.4), emote });
    finder.prepend(finder.lastChild); // the picture under the flash
  }
  function stopCamera() {
    selfie?.hide();
  }
  let lookKey = JSON.stringify(settings.look());
  settings.onChange((look) => {
    // a new you, in the camera (only if something about you changed: building you isn't free)
    const k = JSON.stringify(look);
    if (k !== lookKey) {
      lookKey = k;
      // (in a spare moment: you might be coming round in the parking lot with a new tattoo right now)
      if (selfie) idleSlot().then(() => lookKey === k && selfie?.setLook(look));
    }
    if (look.emote !== emote && !layer) emote = look.emote;
  });

  function shoot() {
    if (!selfie?.canvas) return;
    const f = screen.querySelector('.cam-flash');
    f.classList.remove('go');
    void f.offsetWidth;
    f.classList.add('go');
    sound.blip(2400, 0.03, 'square', 0.08);
    sound.blip(900, 0.08, 'triangle', 0.07, 0.04);
    const url = selfie.snap({ caption: `Club Jackpot · ${money(getBalance())} 💸` });
    if (!url) return; // (the viewfinder hasn't drawn yet)
    photos = [...photos, url].slice(-MAX_PHOTOS);
    emit('selfie');
    try {
      store.set('fr.selfies', photos);
    } catch {}
    render();
  }

  // ---------- the cab home ----------
  function bookCab() {
    const times = surge(CAB.surge);
    const fare = CAB.base * times;
    if (getBalance() < fare) return toast(`💳 Declined. The ride is ${money(fare)}. You have ${money(getBalance())}. Walking it is.`);
    spend(fare);
    if (times < CAB.surge) acted('cab', { line: `${money(fare)}, not ${money(CAB.base * CAB.surge)}. Kevin is confused` });
    cab = 'coming';
    render();
    sound.blip(660, 0.1, 'triangle', 0.08);
    setTimeout(() => {
      cab = 'idle';
      const drinks = booze.count();
      const drunk = booze.bac() >= 3;
      close();
      setTimeout(() => {
        if (drunk) {
          booze.sober(99);
          hangover.wakeUpNow({ drinks, fare, surge: times }, 'cab');
        } else {
          toast(`🚕 Kevin drove you round the block and dropped you back at the casino. "You looked lost." (-${money(fare)})`);
        }
      }, 700);
    }, 3200);
  }

  // ---------- food ----------
  function orderFood(item) {
    if (order) return toast('🛵 One order at a time. Marco has one scooter.');
    if (getBalance() < item.price) return toast(`💳 Declined. Even the ${money(item.price)} ${item.name}.`);
    spend(item.price);
    emit('food', { item });
    order = { item, left: ETA_S };
    sound.cash();
    render();
    const tick = setInterval(() => {
      order.left--;
      if (view === 'food') render();
      if (order.left > 0) return;
      clearInterval(tick);
      if (layer) close();
      setTimeout(() => arrive(item), 600);
    }, 1000);
  }

  /** 🥡 What you ordered, in Marco's cardboard box: out of his hands and into yours, then done(). */
  let box = null;
  function handOver(item, from, done) {
    const W = world();
    if (!W) return throwDrink({ emoji: item.emoji }, from, booze.target(), done);
    if (!box) {
      const c = Object.assign(document.createElement('canvas'), { width: 128, height: 128 });
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      box = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.46, 0.62), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 }));
      box.name = 'takeaway';
      box.g = c.getContext('2d');
    }
    const { g } = box;
    g.fillStyle = '#b98d5c';
    g.fillRect(0, 0, 128, 128);
    g.fillStyle = '#f3e7cc';
    g.fillRect(20, 20, 88, 88);
    g.font = '62px "Segoe UI Emoji", sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = '#21150c';
    g.fillText(item.emoji, 64, 68);
    box.material.map.needsUpdate = true;
    const at = W.camera.getWorldDirection(new THREE.Vector3()).setY(0).normalize().multiplyScalar(8).add(W.camera.position);
    at.y -= 2;
    flyToYou(box, at, done);
  }

  function arrive(item) {
    const finish = () => (order = null);
    const eat = (from) => {
      handOver(item, from, () => {
        if (item.sober === 'mystery') {
          if (Math.random() < 0.35) {
            booze.add({ emoji: '🌯', name: 'Mystery Wrap (it was vodka)', abv: 1.5 });
          } else {
            booze.sober(3);
            toast('🌯 The Mystery Wrap was… great? You feel much better. Don\'t ask.');
          }
        } else {
          booze.sober(item.sober);
          toast(`${item.emoji} ${item.name} delivered! You feel ${item.sober > 1 ? 'a lot' : 'a bit'} less drunk.`);
        }
        finish();
      });
    };
    // no roulette room on screen (you're at the slots)? He just hands it over.
    if (!roomVisible() || !courier.deliver({ foodName: item.name.toLowerCase(), onArrive: eat, onStolen: () => {
      toast(`🍺 Dave ate your ${item.name}. Marco shrugs and leaves. No refunds.`);
      finish();
    } })) {
      eat({ x: innerWidth / 2, y: 120 });
    }
  }

  // ---------- taps ----------
  function onClick(e) {
    const t = e.target.closest('button');
    if (!t) return;
    if (t.classList.contains('ph-homebar')) return show('home');
    if (t.dataset.app) return show(t.dataset.app);
    if (apps.get(view)?.click?.(t)) return;
    if (t.dataset.rsend != null) return sendRoom();
    if (t.dataset.thread) {
      chatWith = t.dataset.thread;
      markRead();
      badge();
      sound.blip(1200, 0.03, 'sine', 0.05);
      return render();
    }
    if (t.dataset.gbreakup != null) {
      if (gfSure) gf.breakUp();
      gfSure = !gfSure;
      gfMenu = null;
      return render();
    }
    if (t.dataset.gmenu) {
      gfSure = false;
      gfMenu = gfMenu === t.dataset.gmenu ? null : t.dataset.gmenu;
      sound.blip(1100, 0.03, 'sine', 0.05);
      return render();
    }
    if (t.dataset.gdate) {
      gfMenu = null;
      gf.date(t.dataset.gdate);
      return render();
    }
    if (t.dataset.ggift) {
      gfMenu = null;
      gf.gift(t.dataset.ggift);
      return render();
    }
    if (t.dataset.gpropose != null) {
      gf.propose();
      return render();
    }
    if (t.dataset.greply) {
      if (gfTyping) return;
      gf.reply(t.dataset.greply, t.dataset.m);
      gfChips = null;
      sound.blip(1500, 0.03, 'sine', 0.06);
      return render();
    }
    if (t.dataset.story) {
      dave.storyPick(t.dataset.story, t.dataset.m);
      sound.blip(1500, 0.03, 'sine', 0.06);
      return render();
    }
    if (t.dataset.reply) {
      if (typing) return;
      dave.reply(t.dataset.reply, t.dataset.m);
      chips = null;
      sound.blip(1500, 0.03, 'sine', 0.06);
      return render();
    }
    if (t.dataset.cab === 'book') return bookCab();
    if (t.dataset.food) return orderFood(FOOD.find((f) => f.id === t.dataset.food));
    if (t.dataset.shoot != null) return shoot();
    if (t.dataset.emote) {
      emote = t.dataset.emote;
      selfie?.setEmote(emote);
      screen.querySelectorAll('.cam-emote').forEach((b) => b.classList.toggle('on', b.dataset.emote === emote));
      return sound.blip(1200, 0.04, 'triangle', 0.07);
    }
    if (t.dataset.photo != null) {
      viewing = +t.dataset.photo;
      stopCamera();
      return render();
    }
    if (t.dataset.photoClose != null) {
      viewing = null;
      return render();
    }
    if (t.dataset.settings != null) show('style');
  }

  // ---------- Dave talks to the phone ----------
  dave.on((type, data) => {
    if (type === 'typing') typing = data;
    if (type === 'message' || type === 'read') badge();
    if (layer && view === 'messages') {
      if (type === 'message') dave.markRead();
      render();
    }
  });
  const playTone = (id) => playRingtone(sound, (id || settings.look().ringtone).replace(/tone$/, ''));

  // ---------- …and so does Scarlett ----------
  gf.on((type, data) => {
    if (type === 'typing') gfTyping = data;
    badge();
    if (layer && view === 'messages') {
      if (type === 'message' && chatWith === 'gf') gf.markRead();
      render();
    }
  });
  gf.setHooks({
    tone: () => playTone(),
    isReading: () => !!layer && view === 'messages' && chatWith === 'gf',
    onText: buzz,
  });
  dave.setHooks({
    tone: () => playTone(),
    openPhone: (app) => open(app),
    closePhone: close,
    isReading: () => (!!layer && view === 'messages') || !bannersOn(),
    phonePoint: () => {
      return { x: innerWidth * 0.62, y: innerHeight * 0.92 }; // (your pocket)
    },
    onText: () => {
      buzz();
      badge();
    },
  });

  return {
    open,
    close,
    isOpen: () => !!layer,
    /** 💬 the room said something (theirs: other people's new messages, maybe none) */
    chatIn(theirs) {
      if (layer && view === 'messages' && chatWith === 'room') {
        room()?.read();
        // redraw, but keep what you're halfway through typing
        const input = screen.querySelector('.msg-input');
        const [text, typing] = [input?.value || '', document.activeElement === input];
        render();
        const again = screen.querySelector('.msg-input');
        if (again) {
          again.value = text;
          if (typing) again.focus();
        }
      } else if (theirs.length) {
        const m = theirs[theirs.length - 1];
        if (bannersOn()) toast(`💬 ${m.name}: ${m.text}`);
        playTone();
        buzz();
        if (layer && view === 'messages') render(); // the tab's count
      }
      badge();
    },
    playTone,
    /** plug in an app (see the top of createPhone) */
    add(app) {
      apps.set(app.id, app);
      badge();
    },
    refresh,
    badge,
    buzz,
    /** It's in your hand: what the casino has to say comes up on its screen, like any other message. */
    note(text, ms = 3600) {
      if (!layer || !screen) return false;
      const n = screen.querySelector('.ph-note') || screen.appendChild(Object.assign(document.createElement('div'), { className: 'ph-note' }));
      n.textContent = text;
      n.classList.add('on');
      clearTimeout(noteT);
      noteT = setTimeout(() => n.classList.remove('on'), ms);
      return true;
    },
    /** which app is on screen (null when the phone is away) */
    current: () => (layer ? view : null),
    /** the handset itself (phone3d.js; null till it's made): .u is how far out of your pocket it is, 0 … 1 */
    handset: () => overlay,
  };
}
