// 📺 3D on your phone's screen, and pictures of 3D things (your face, the Dave wallpaper), all
// drawn by the casino's one renderer (world.js). Nothing here makes a WebGL context of its own:
// every one the browser makes is another few hundred ms of freeze, and Chrome only allows so many.
//
// How an app's scene gets onto the phone: the screen is HTML (phone3d.js pins it on the glass), so
// a scene in an app (the map, your style, the goat, Rot, the selfie camera) gets a plain 2D canvas
// in its spot. Each frame, before the casino's drawn, the casino's renderer draws the scene in a
// corner of its own canvas and that's copied into the 2D one (the casino then paints over the
// corner).
//
// Nothing freezes on the way: a scene's shaders are compiled in the background, a few at a time,
// and kept for good; and everything in it is drawn once, a few things a frame, into a single pixel
// before it's drawn for real (a thing's first draw is its slow one: its buffers and textures go up
// to the GPU then). The phone does all that for its apps while you're not looking (prime()); a new
// thing on a screen (Rot's next clip) gets the same, there and then, a few milliseconds a frame.
// And nothing's ever drawn with a shader the GPU hasn't finished making (it'd wait for it, there
// and then: seconds, on a cold GPU): it waits its turn, at the back of the line. And all of it waits
// its turn with everything else that's being got ready in the casino (compile.js myTurn): what's on
// the screen in your hand goes first, an app nobody's opened yet last (and not at all while an event's
// got you, unless you've got the phone out).

import * as THREE from 'three';
import { getRenderer, frameHooks, walkingIn, kindOf } from './world.js';
import { setScreenHost } from './kitchen3d.js';
import { myTurn, quietTurn, roomToMake, leaveLine, handedOver, gpuFree, isNew, pressing, nobodyLooking } from './compile.js';

const NO_PLANES = [];
const blank = new THREE.Scene();
const PRIME = 31; // the camera layer a first draw goes on (nothing else uses it)
const WARM_MS = 3; // a frame's worth of getting ready, while the phone's away
const NOW_MS = 7; // ...and while a screen's waiting for it
const SETTLE_MS = 20000; // the longest a background compile waits for the GPU's last few shaders
const LATER = 1; // how much of a hurry it's in (compile.js myTurn): nobody's looking yet…
export const SOON = 1.9; // …it's the app you'll tap first (after what you're walking up to, before the rest)…
const ON_SHOW = 4; // …or it's on the screen, in your hand
// (the phone's out: what it's getting ready is what you might tap next, or the phone itself)
const hurry = (rank) => (!screens.out() ? rank : rank <= LATER ? 2 : ON_SHOW);
const MIN_GAP_MS = 9.5; // the least time between two pictures of an app's scene (~100 a second, at most)
const _vp = new THREE.Vector4();
const _sc = new THREE.Vector4();

/** The next moment the browser has to spare (resolves with its deadline). */
const idle = (fn) => (window.requestIdleCallback ? requestIdleCallback(fn, { timeout: 1000 }) : setTimeout(() => fn({ timeRemaining: () => 6, didTimeout: true }), 30));
export const idleSlot = () => new Promise((ok) => idle(ok));
/** The next frame (or a tenth of a second, if there aren't any: the tab's hidden). */
const nextFrame = () => new Promise((ok) => (requestAnimationFrame(() => ok()), setTimeout(ok, 100)));
/** …and the GPU's through what it was handed. */
async function digested() {
  await nextFrame();
  while (!nobodyLooking() && !gpuFree()) await nextFrame();
}

// ---------- shaders, kept ----------
// three.js throws a shader away when the last material using it goes; the next app (or the same
// one, opened again) would compile it all over again on the frame it's drawn. These stay.
const pinned = new WeakSet();
export function keepShaders(r, materials) {
  for (const m of materials) {
    r.properties?.get(m)?.programs?.forEach?.((p) => {
      if (pinned.has(p)) return;
      pinned.add(p);
      p.usedTimes++;
    });
  }
}

const drawable = (o) => (o.isMesh || o.isPoints || o.isLine || o.isSprite) && !o.isLight;
const shown = (m) => (Array.isArray(m) ? m.some((x) => x.visible) : m?.visible);

/** Everything in a scene that has a material (what a compile cares about). */
function drawables(scene, out = []) {
  scene.traverse((o) => drawable(o) && shown(o.material) && out.push(o));
  return out;
}
/** `list`, with whatever's part of one of `later` at the back. */
function lastly(list, later) {
  if (!later.length) return list;
  const waits = (o) => {
    for (let p = o; p; p = p.parent) if (later.includes(p)) return true;
    return false;
  };
  return [...list.filter((o) => !waits(o)), ...list.filter(waits)];
}
const materialsOf = (list, out = new Set()) => {
  for (const o of list) [].concat(o.material).forEach((m) => out.add(m));
  return out;
};

/**
 * Compile a scene's shaders in the background, as they'll be drawn on screen (the renderer's
 * clipping planes are part of a shader: an empty render sets them to none first; `target`: drawn
 * into that render target). A few at a time, in the browser's spare moments, never all at once (what's
 * on the screen in your hand doesn't wait for a spare moment: a few milliseconds of it every frame).
 * Resolves when they're ready, or after `timeout` ms whatever happens; the shaders are kept.
 * rank: how much of a hurry it's in, in the line for the GPU. later: the things in it that can come last.
 * who: who's in that line for it.
 *
 * One new shader at a time, and the next once the GPU's through with that one: it reads a new one through
 * from top to bottom before it does anything else (a tenth of a second, for a big one, on a browser that's
 * never seen it), and three in one go was a third of a second of standing still.
 */
export function compileQuietly(scene, camera, { timeout = 4000, target, rank = LATER, later = [], who = null } = {}) {
  const r = getRenderer();
  if (!r) return Promise.resolve();
  const list = lastly(drawables(scene), later);
  const mats = materialsOf(list);
  const keep = () => keepShaders(r, mats);
  const waits = [];
  let i = 0;
  const gently = rank !== 2; // (not the phone itself: T, pressed early, makes what's left on the spot)
  const me = who ?? (rank > LATER ? {} : queue); // (who's in the line: what's for later goes as one)
  if (!list.length) return Promise.resolve();
  return new Promise((done) => {
    const step = async () => {
      // (the app on your screen is waiting for its own: what's for later can wait for that)
      while (rank < 2 && screens.waiting()) await nextFrame();
      await quietTurn(me, () => hurry(rank), { makes: () => true, wait: rank > LATER ? 250 : 1000 });
      const rush = hurry(rank);
      const t0 = performance.now();
      const ac = r.autoClear;
      const planes = r.clippingPlanes;
      const was = r.getRenderTarget();
      const made = r.info.programs;
      const n = made?.length;
      try {
        r.autoClear = false; // (the empty render mustn't touch the picture)
        r.clippingPlanes = NO_PLANES;
        if (target !== undefined) r.setRenderTarget(target);
        r.render(blank, camera);
        do {
          const one = list[i++];
          // (just this, lit by the whole scene)
          waits.push(r.compileAsync({ traverse: (fn) => fn(one), traverseVisible() {} }, camera, scene));
          noteMade(r, one);
        } while (i < list.length && performance.now() - t0 < 4 && (!gently || nobodyLooking() || made?.length === n) && roomToMake(rush));
      } catch (err) {
        console.warn('📱 a scene would not compile', err);
        i = list.length;
      } finally {
        r.autoClear = ac;
        r.clippingPlanes = planes;
        if (target !== undefined) r.setRenderTarget(was);
      }
      keep(); // (they're made the moment they're asked for: kept now, in case the scene goes first)
      handedOver(r);
      if (i < list.length) return void (gently && made?.length !== n ? digested() : nextFrame()).then(step);
      leaveLine(me);
      // ...and on a cold GPU some take longer than that: done means done (a draw with one that's
      // not would wait for it), up to a good while
      const t1 = performance.now();
      const settle = () => {
        if (performance.now() - t1 > SETTLE_MS || !list.some((o) => waitsFor(r, o) & BUSY)) done();
        else setTimeout(settle, 50);
      };
      Promise.race([Promise.all(waits), new Promise((ok) => setTimeout(ok, timeout))]).then(keep, keep).then(settle);
    };
    step();
  });
}

// ---------- shaders still on the GPU's bench ----------
// A shader's made in the background (the browser's parallel shader compile), and that can take
// seconds on a cold GPU. Drawing with one before it's done waits for it, there and then, however
// long that is (we've seen three seconds, standing still). So nothing's drawn with an unfinished one.
const BUSY = 1; // its shader's still being made (or it's made, and compile.js hasn't asked about it yet)
const NONE = 2; // ...or nobody's asked for one yet
function shaderState(r, m) {
  const progs = r.properties.get(m).programs;
  if (!progs?.size) return NONE;
  for (const p of progs.values()) if (isNew(r, p)) return BUSY;
  return 0;
}
const stateOf = (r, o) => [].concat(o.material).reduce((s, m) => s | shaderState(r, m), 0);
// Which shaders a thing got, the last time they were asked for. (Everybody in the casino's cut from the
// same cloth, one material: that it has shaders for the hall says nothing about yours on the turntable,
// and one that's being made for the blackjack table is nothing to wait for)
const got = new WeakMap(); // thing → { mats, progs }
function noteMade(r, o) {
  const mats = [].concat(o.material);
  const progs = [];
  for (const m of mats) {
    const props = r.properties.get(m);
    // (glass you can see both sides of has a shader for each)
    if (m.transparent && m.side === THREE.DoubleSide && !m.forceSinglePass) progs.push(...(props.programs?.values() ?? []));
    else if (props.currentProgram) progs.push(props.currentProgram);
  }
  got.set(o, { mats, progs });
}
/** Has this thing had its shaders asked for, in the clothes it's got on now? */
function askedAbout(o) {
  const g = got.get(o);
  const mats = [].concat(o.material);
  return !!g?.progs.length && g.mats.length === mats.length && g.mats.every((m, i) => m === mats[i]);
}
const waitsFor = (r, o) => (askedAbout(o) ? (got.get(o).progs.some((p) => isNew(r, p)) ? BUSY : 0) : stateOf(r, o));

/** Is anything on show in this scene waiting for a shader the GPU's still making? (Then you're looking at
 *  where it should be: what's made is asked about straight away) */
export function stillMaking(scene) {
  const r = getRenderer();
  if (!r) return false;
  let busy = false;
  scene.traverseVisible((o) => {
    if (!busy && drawable(o) && shown(o.material)) busy = (waitsFor(r, o) & BUSY) !== 0;
  });
  if (busy) pressing(r);
  return busy;
}

// ---------- first draws, ahead of time ----------
const seen = new WeakSet(); // things that have been drawn at least once
const tried = new WeakMap(); // materials that have been drawn with at least once → on what kinds of things
const used = new WeakSet(); // shaders that have been drawn with at least once
const asked = new WeakSet(); // things whose shaders we've had made (in the background) for their first draw
const ASK = 2; // shaders asked for in one go, at most
const queue = [];
// One new shader a frame, at most: a shader's first draw waits for the GPU to finish making it
// (tens of milliseconds on a slow one), and three of those in one frame was a hitch you could feel
// standing still. Which frame we're in: the browser's clock for it, the same all through the frame.
const frameNow = () => document.timeline?.currentTime ?? Math.floor(performance.now() / 16);
let madeIn = NaN; // the frame a shader was last made (or first drawn with) in
let madeAt = -1e9; // ...and when
const SLOW_MS = 12; // a handful of first draws that takes longer than this had a shader made for it
const REST_MS = 150; // while nobody's waiting for it, a breather between one of those and the next
// A shader that's made and asked about still costs the GPU something the first time it's drawn with,
// and we don't see it: our draw's back in no time, and the picture stands still a moment later. Twenty
// of those in a row was a tenth of a second of it. So they're counted as well.
const NEW_A_FRAME = 1; // how many go in one frame, while the phone's away…
const NEW_ON_SHOW = 2; // …and while it's out
let newIn = NaN; // the frame the last one went in…
let newOnes = 0; // …how many that frame's had
let newAt = -1e9; // …and when
let chewing = false; // the GPU may still be at it
const hadEnough = () => madeIn === frameNow() || (newIn === frameNow() && newOnes >= (screens.out() ? NEW_ON_SHOW : NEW_A_FRAME));
const isUntried = (o, m) => !tried.get(m)?.has(kindOf(o));
function tryOut(o, m) {
  if (!tried.has(m)) tried.set(m, new Set());
  tried.get(m).add(kindOf(o));
}
/** `o` has just been drawn: any shader that was the first time for goes on the count. */
function countNew(r, o) {
  for (const m of [].concat(o.material)) {
    if (!m) continue;
    const props = r.properties.get(m);
    // (glass you can see both sides of is drawn twice, with a shader for each)
    const twice = m.transparent && m.side === THREE.DoubleSide && !m.forceSinglePass;
    for (const p of twice ? props.programs?.values() ?? [] : [props.currentProgram]) {
      if (!p || used.has(p)) continue;
      used.add(p);
      if (newIn !== frameNow()) (newIn = frameNow()), (newOnes = 0);
      newOnes++;
      newAt = performance.now();
      chewing = true;
    }
  }
}

/** What in this scene hasn't been drawn yet. all: the hidden things too (they'll show up later). */
function unseen(scene, all, out = []) {
  const walk = (o, vis) => {
    vis = vis && o.visible;
    if (!vis && !all) return;
    if (drawable(o) && shown(o.material) && !seen.has(o)) out.push(o);
    for (const c of o.children) walk(c, vis);
  };
  walk(scene, true);
  return out;
}

/**
 * Draw `list` (things in `scene`) once each, a handful at a time, into one pixel of the casino's
 * canvas (the casino paints over it straight after), till `until` (performance.now()). Returns how
 * many it got through. Lit, fogged and clipped exactly as they'll be on screen: same shaders.
 * rank: how much of a hurry it's in (compile.js), for any shader it finds nobody's asked for.
 */
function firstDraws(scene, camera, list, from, until, rank) {
  const r = getRenderer();
  let i = from;
  if (!r || i >= list.length || hadEnough()) return i;
  // the scene's lights, the ones that are really on, are on for it too
  const lights = [];
  const walk = (o) => {
    if (!o.visible) return;
    if (o.isLight && !o.layers.isEnabled(PRIME)) lights.push(o);
    for (const c of o.children) walk(c);
  };
  walk(scene);
  for (const l of lights) l.layers.enable(PRIME);
  const mask = camera.layers.mask;
  camera.layers.set(PRIME);
  r.getViewport(_vp);
  r.getScissor(_sc);
  const cut = r.getScissorTest();
  const planes = r.clippingPlanes;
  const sm = r.shadowMap;
  const auto = sm.autoUpdate;
  const due = sm.needsUpdate;
  const made = r.info.programs; // (every shader three.js has made: the list grows by one per new one)
  try {
    r.clippingPlanes = NO_PLANES;
    r.setViewport(0, 0, 1, 1);
    r.setScissor(0, 0, 1, 1);
    r.setScissorTest(true);
    // no shadows drawn for this: that's a draw of everything in the scene that casts one, and a
    // shader of its own the first time (an app's shadow gets its first draw on screen, once)
    sm.autoUpdate = false;
    sm.needsUpdate = false;
    let skips = 0; // things sent to the back of the line, this time round
    const ask = [];
    do {
      // a few things at a time, but only one whose material's new to this (one new shader, at most)
      const batch = [];
      let fresh = 0;
      while (i < list.length && batch.length < 4 && skips < list.length - i) {
        const o = list[i];
        const s = asked.has(o) ? waitsFor(r, o) & BUSY : waitsFor(r, o);
        if (s) {
          // its shader isn't finished (or not started: it's asked for now, in the background):
          // to the back of the line, it's drawn once it's done
          if (s & NONE && ask.length < (rank >= 3 ? ASK : 1) && roomToMake(rank)) ask.push(o);
          list.splice(i, 1);
          list.push(o);
          skips++;
          continue;
        }
        const mats = [].concat(o.material);
        const n = mats.filter((m) => m && isUntried(o, m)).length;
        if (n && (fresh || n > 1) && batch.length) break;
        fresh += n;
        mats.forEach((m) => m && tryOut(o, m));
        batch.push(o);
        i++;
      }
      const undo = [];
      for (const o of batch) {
        seen.add(o);
        const fc = o.frustumCulled;
        o.layers.enable(PRIME);
        o.frustumCulled = false;
        undo.push(() => {
          o.layers.disable(PRIME);
          o.frustumCulled = fc;
        });
        // a hidden thing (and whatever hides it) is out, just for this
        for (let p = o; p && p !== scene; p = p.parent) {
          if (p.visible) continue;
          p.visible = true;
          undo.push(() => (p.visible = false));
        }
      }
      const n = made?.length ?? 0;
      const t0 = performance.now();
      if (ask.length) {
        // shaders for the ones at the back of the line, started now and left to the GPU (an empty
        // draw first: it sets the renderer up as the real one will, no clipping planes)
        r.render(blank, camera);
        r.compile({ traverse: (fn) => ask.forEach(fn), traverseVisible() {} }, camera, scene);
        keepShaders(r, materialsOf(ask));
        ask.forEach((o) => asked.add(o));
        ask.length = 0;
      }
      if (batch.length) {
        try {
          r.render(scene, camera);
        } finally {
          for (let k = undo.length - 1; k >= 0; k--) undo[k]();
        }
        for (const o of batch) countNew(r, o);
      }
      // a shader was made (or waited for): that's this frame's one, the rest wait for the next
      if ((made?.length ?? 0) > n || performance.now() - t0 > SLOW_MS) {
        madeIn = frameNow();
        madeAt = performance.now();
        break;
      }
      if (hadEnough()) break; // (and that's enough shaders it's never drawn with)
    } while (i < list.length && skips < list.length - i && performance.now() < until);
  } catch (err) {
    console.warn('📱 a first draw went wrong', err);
    i = list.length;
  } finally {
    sm.autoUpdate = auto;
    sm.needsUpdate = due;
    for (const l of lights) l.layers.disable(PRIME);
    camera.layers.mask = mask;
    r.setScissorTest(cut);
    r.setScissor(_sc);
    r.setViewport(_vp);
    r.clippingPlanes = planes;
  }
  return i;
}

/**
 * Get a scene drawn once, all of it (the hidden things too), a few milliseconds a frame while the
 * casino's drawn: then its first time on screen costs no more than any other. Resolves when it's all
 * been drawn, however long the line is (or if the casino hasn't drawn a thing for a good while).
 */
export function prime(scene, camera, rank = LATER) {
  if (!getRenderer()) return Promise.resolve();
  return new Promise((done) => {
    // (what you'll reach for first, the phone itself, goes ahead of the apps)
    const at = queue.findIndex((j) => j.rank < rank);
    const job = { scene, camera, list: null, i: 0, done, rank };
    queue.splice(at < 0 ? queue.length : at, 0, job);
    const since = performance.now();
    const look = () => {
      if (!queue.includes(job)) return;
      if (performance.now() - Math.max(since, hookAt) > STOPPED_MS) done();
      else setTimeout(look, 1000);
    };
    setTimeout(look, STOPPED_MS);
  });
}
/** A scene that's being thrown away before prime() got through it: off the list (drawing it now
 *  would only put it back on the GPU, with nobody left to take it off). */
export function unprime(scene) {
  for (let k = queue.length - 1; k >= 0; k--) if (queue[k].scene === scene) queue.splice(k, 1)[0].done();
}
const STOPPED_MS = 8000; // the casino hasn't drawn for this long: nobody waits for it any more
let hookAt = -1e9; // when it last did
frameHooks.push(() => {
  hookAt = performance.now();
  // (not in the moment you walk in from behind the loading curtain: see world.js walkingIn)
  if (!queue.length || walkingIn()) return;
  if (queue[0].rank < 2 && screens.waiting()) return void leaveLine(queue); // (the app on your screen first)
  const rank = hurry(queue[0].rank);
  if (!myTurn(queue, rank) || hookAt - madeAt < REST_MS) return;
  if (!screens.out()) {
    // nobody's looking: the GPU gets through the last new shader first, and what's for later has a rest
    if (rank < 2 && hookAt - newAt < REST_MS) return;
    if (chewing && !gpuFree()) return;
  }
  chewing = false;
  const until = performance.now() + WARM_MS;
  while (queue.length && performance.now() < until) {
    const job = queue[0];
    job.list ??= unseen(job.scene, true);
    job.i = firstDraws(job.scene, job.camera, job.list, job.i, until, rank);
    if (job.i < job.list.length) break;
    queue.shift();
    job.done();
  }
  handedOver(getRenderer());
  if (!queue.length) leaveLine(queue);
});

// ---------- the screen host: scenes inside the phone's apps ----------
// Their canvases are plain 2D ones, made once and handed round (a few wait, hidden, for the next
// app): the page has the same canvases in it however often you open the Map.
class ScreenHost {
  constructor() {
    this.views = new Map(); // view → { canvas, ctx, known, sig, busy }
    this.memo = new WeakMap(); // view → what it knew last time it was on (its materials, its lights)
    this.pool = [];
    this.park = null; // where the spare canvases wait
    this.density = 1; // device pixels per pixel of the phone's screen, as it's shown right now
    this.outAt = -1e9; // when the phone was last seen in your hand (it says so every frame it is)
    // how big each canvas is on the screen, as the browser tells us once it's laid the page out:
    // asking it in the frame (clientWidth) laid a freshly opened app out there and then
    this.sizes = new WeakMap();
    this.ro =
      typeof ResizeObserver === 'function'
        ? new ResizeObserver((list) => {
            for (const it of list) this.sizes.set(it.target, { w: it.contentRect.width, h: it.contentRect.height });
          })
        : null;
  }
  /** Is the phone in your hand? */
  out() {
    return performance.now() - this.outAt < 500;
  }
  /** A canvas's size on the screen (CSS pixels), 0 × 0 if it's not on show. */
  sizeOf(c) {
    if (!this.ro) return c.offsetParent ? { w: c.clientWidth, h: c.clientHeight } : { w: 0, h: 0 };
    return this.sizes.get(c) ?? { w: 0, h: 0 };
  }

  parkEl() {
    if (!this.park?.isConnected) {
      this.park = document.createElement('div');
      this.park.className = 'ph-park';
      this.park.hidden = true;
      document.body.appendChild(this.park);
    }
    return this.park;
  }
  /** Have n spare canvases ready (the phone does this as the casino starts). */
  prefill(n) {
    const park = this.parkEl();
    while (this.pool.length < n) {
      const c = document.createElement('canvas');
      c.className = 'ph-3d';
      c.width = c.height = 1;
      park.appendChild(c);
      this.pool.push(c);
    }
  }

  /** A scene's being built into `container`: if that's on the phone's screen, here's its canvas. */
  claim(container) {
    if (!getRenderer() || !container?.closest?.('.ph-screen')) return null;
    if (!this.pool.length) this.prefill(1);
    const c = this.pool.pop();
    c.width = c.height = 1; // (no picture left over from the last app)
    container.appendChild(c);
    return c;
  }
  release(c) {
    if (!c || this.pool.includes(c)) return;
    this.parkEl().appendChild(c);
    this.pool.push(c);
  }

  /**
   * Draw `view` into `canvas` every frame the phone's out. view: { scene, camera, tick?(dt),
   * draw?(renderer, w, h) (draws itself; default: the scene through its camera), scenes?() ([[scene,
   * camera], …] if it draws more than one), exposure?, later?() (the things in it that can turn up a
   * moment after the rest: the first picture doesn't wait for their shaders. Only for a scene whose lights
   * never change: a light more or less is a new shader for everything) }
   */
  add(view, canvas) {
    const ctx = canvas.getContext('2d');
    const was = this.memo.get(view);
    this.views.set(view, { canvas, ctx, known: was?.known ?? new WeakSet(), sig: was?.sig ?? '', busy: false, at: -1e9, since: performance.now(), been: false, held: [] });
    // its size in its new spot, once the browser's laid it out (watched afresh: the same canvas can go
    // from one app to the next in one go, and the size it had there isn't the one it has here)
    this.sizes.delete(canvas);
    this.ro?.unobserve(canvas);
    this.ro?.observe(canvas);
    return view;
  }
  drop(view) {
    const e = this.views.get(view);
    if (!e) return;
    this.views.delete(view);
    if (!e.busy) this.memo.set(view, { known: e.known, sig: e.sig });
    this.release(e.canvas);
  }

  /** Is a scene on the screen waiting for its shaders? */
  waiting() {
    for (const e of this.views.values()) if (e.busy) return true;
    return false;
  }
  /** Leave out what can turn up later and hasn't got its shaders yet (into `held`: letGo() puts it back).
   *  false: something that can't be left out is waiting too. */
  holdBack(pairs, later, held) {
    const r = getRenderer();
    const late = new Set();
    for (const o of later) o?.traverse((x) => late.add(x));
    let all = true;
    for (const [scene] of pairs)
      scene.traverseVisible((o) => {
        if (!drawable(o) || !shown(o.material) || !(!askedAbout(o) || waitsFor(r, o))) return;
        if (late.has(o)) held.push(o);
        else all = false;
      });
    for (const o of held) o.visible = false;
    return all;
  }
  letGo(e) {
    for (const o of e.held) o.visible = true;
    e.held.length = 0;
  }

  /**
   * Is this view ready to draw? A material it's never had gets compiled in the background first
   * (it keeps its last picture till then: a frame or two), and so does everything after its lights
   * change; then anything on it that's never been drawn gets its first draw, a few milliseconds'
   * worth a frame (`until`). false: not this frame.
   */
  ready(view, e, until) {
    const pairs = view.scenes?.() ?? [[view.scene, view.camera]];
    const later = view.later?.() ?? null;
    let sig = '';
    let fresh = false;
    const look = (o, m) => {
      if (e.known.has(m) || !m.visible) return;
      fresh = true;
    };
    for (const [scene] of pairs) {
      scene.traverseVisible((o) => {
        if (o.isLight) sig += o.type[0] + (o.castShadow ? '!' : '');
        const m = o.material;
        if (!m || !drawable(o)) return;
        if (Array.isArray(m)) m.forEach((x) => look(o, x));
        else look(o, m);
      });
      sig += (scene.fog ? (scene.fog.isFogExp2 ? 'x' : 'f') : '-') + (scene.environment ? 'E' : '-') + '|';
    }
    // a light more or less changes every shader in the scene
    if (sig !== e.sig) {
      e.sig = sig;
      e.known = new WeakSet();
      fresh = true;
    }
    if (fresh) {
      pressing(getRenderer()); // (you're looking at an empty screen: whatever's made is asked about now)
      if (!e.busy) {
        e.busy = true;
        const mats = new Set();
        for (const [scene] of pairs) materialsOf(drawables(scene), mats);
        const { known } = e;
        Promise.all(pairs.map(([s, c]) => compileQuietly(s, c, { rank: ON_SHOW, later: later ?? [], who: view }))).then(() => {
          for (const m of mats) known.add(m);
          e.busy = false;
        });
      }
      if (!later || !this.holdBack(pairs, later, e.held)) return false;
    }
    // (a shader the background compile gave up waiting for, still being made: not yet)
    for (const [scene] of pairs) if (stillMaking(scene)) return false;
    // first draws, for whatever's new on it
    let left = false;
    for (const [scene, camera] of pairs) {
      const list = unseen(scene, false);
      if (!list.length) continue;
      if (!myTurn(view, ON_SHOW)) return false;
      if (firstDraws(scene, camera, list, 0, until, ON_SHOW) < list.length) left = true;
      handedOver(getRenderer());
    }
    if (!left && !e.busy) leaveLine(view);
    return !left;
  }

  /**
   * Draw every app scene that's on screen (the phone's frame calls this, with the renderer free).
   * scale: how big the phone's screen is shown (CSS pixels per pixel of it).
   */
  draw(dt, scale) {
    if (!this.views.size) return;
    const r = getRenderer();
    const main = r.domElement;
    const pr = r.getPixelRatio();
    const exp = r.toneMappingExposure;
    const until = performance.now() + NOW_MS;
    const now = document.timeline?.currentTime ?? performance.now(); // (this frame's time, the same all through it)
    this.density = Math.max(1, Math.min(2, scale * devicePixelRatio));
    for (const [view, e] of this.views) {
      const { canvas } = e;
      if (!canvas.isConnected) {
        // (the phone's own screen isn't on the page yet, the very first time it comes out: a moment)
        if (!e.been && performance.now() - e.since < 2000) continue;
        // its app redrew itself without letting go of it: back in the pool it goes (and the scene with it)
        this.drop(view);
        continue;
      }
      e.been = true;
      const { w: cw, h: ch } = this.sizeOf(canvas);
      if (!cw || !ch) continue;
      // in CSS pixels of the casino's canvas, whole ones (so the renderer's sums come out exact)
      const fit = Math.min(1, main.width / (cw * this.density), main.height / (ch * this.density)); // (a tiny window: smaller, never cut off)
      const vw = Math.max(1, Math.floor((cw * this.density * fit) / pr));
      const vh = Math.max(1, Math.floor((ch * this.density * fit) / pr));
      const w = Math.floor(vw * pr);
      const h = Math.floor(vh * pr);
      let blank = false;
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
        blank = true; // (a new size wipes it: it's drawn this frame, whatever)
      }
      try {
        if (view.tick) view.tick(dt);
        // a phone's screen needn't change more than ~100 times a second: on a 144 Hz monitor that's
        // every other frame (and each copy off the casino's canvas has the GPU stop and hand it over)
        if (!blank && now - e.at < MIN_GAP_MS) continue;
        e.at = now;
        if (!this.ready(view, e, until)) continue;
        r.setViewport(0, 0, vw, vh);
        r.setScissor(0, 0, vw, vh);
        r.setScissorTest(true);
        r.setClearColor(0x000000, 0);
        r.clear(true, true, false);
        r.toneMappingExposure = view.exposure ?? 1.05;
        // (a scene with a colour for a sky clears its own corner with it)
        if (view.draw) view.draw(r, vw, vh);
        else r.render(view.scene, view.camera);
        e.ctx.globalCompositeOperation = 'copy';
        e.ctx.drawImage(main, 0, main.height - h, w, h, 0, 0, w, h);
      } catch (err) {
        // one app's scene going wrong mustn't take the phone (or the casino) down with it
        console.warn('📱 an app scene failed to draw', err);
        this.drop(view);
      } finally {
        this.letGo(e);
      }
    }
    r.toneMappingExposure = exp;
    r.setScissorTest(false);
  }
}
export const screens = new ScreenHost();
setScreenHost(screens);

// ---------- 📸 a picture of a scene, as an image URL ----------
// Drawn off screen (a render target), then tone mapped like the casino (ACES) and read back.
let rtHDR = null;
let rtOut = null;
let post = null;
let paper = null;
let under = null;
const POST_VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const POST_FRAG = /* glsl */ `
uniform sampler2D map;
uniform float exposure;
varying vec2 vUv;
vec3 RRTAndODTFit(vec3 v) {
  vec3 a = v * (v + 0.0245786) - 0.000090537;
  vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081;
  return a / b;
}
vec3 aces(vec3 c) {
  const mat3 IN = mat3(vec3(0.59719, 0.07600, 0.02840), vec3(0.35458, 0.90834, 0.13383), vec3(0.04823, 0.01566, 0.83777));
  const mat3 OUT = mat3(vec3(1.60475, -0.10208, -0.00327), vec3(-0.53108, 1.10813, -0.07276), vec3(-0.07367, -0.00605, 1.07602));
  c *= exposure / 0.6;
  c = OUT * RRTAndODTFit(IN * c);
  return clamp(c, 0.0, 1.0);
}
vec3 srgb(vec3 c) {
  return mix(pow(c, vec3(0.41666)) * 1.055 - vec3(0.055), c * 12.92, vec3(lessThanEqual(c, vec3(0.0031308))));
}
void main() {
  vec4 c = texture2D(map, vUv);
  vec3 rgb = c.a > 0.0 ? c.rgb / c.a : vec3(0.0); // the edges came out premultiplied
  gl_FragColor = vec4(srgb(aces(rgb)), c.a);
}`;

function postPass() {
  if (post) return post;
  const mat = new THREE.ShaderMaterial({
    uniforms: { map: { value: null }, exposure: { value: 1 } },
    vertexShader: POST_VERT,
    fragmentShader: POST_FRAG,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
  const scene = new THREE.Scene();
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
  quad.frustumCulled = false;
  scene.add(quad);
  post = { scene, mat, cam: new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1) };
  return post;
}

function targets(w, h) {
  if (!rtHDR) {
    // (bright bits stay bright till they're tone mapped, where the GPU can; plain bytes where not)
    const hdr = getRenderer().extensions.has('EXT_color_buffer_float');
    rtHDR = new THREE.WebGLRenderTarget(w, h, { type: hdr ? THREE.HalfFloatType : THREE.UnsignedByteType, samples: 4 });
    rtOut = new THREE.WebGLRenderTarget(w, h, { type: THREE.UnsignedByteType, depthBuffer: false });
  }
  if (rtHDR.width !== w || rtHDR.height !== h) {
    rtHDR.setSize(w, h);
    rtOut.setSize(w, h);
  }
}

/**
 * A picture of `scene` through `camera`, w × h pixels, as a data URL (synchronous). mime:
 * 'image/png' (keeps the see-through background) or 'image/jpeg'. Throws if there's no casino yet.
 */
export function snapshot(scene, camera, w, h, { mime = 'image/png', quality = 0.85, exposure = 1, bg = null } = {}) {
  const r = getRenderer();
  if (!r) throw new Error('no renderer yet');
  w = Math.max(1, Math.round(w));
  h = Math.max(1, Math.round(h));
  targets(w, h);
  const p = postPass();
  const was = { target: r.getRenderTarget(), autoClear: r.autoClear, planes: r.clippingPlanes, color: r.getClearColor(new THREE.Color()), alpha: r.getClearAlpha() };
  const px = new Uint8Array(w * h * 4);
  try {
    r.autoClear = false;
    r.clippingPlanes = NO_PLANES;
    r.setRenderTarget(rtHDR);
    r.setClearColor(0x000000, 0);
    r.clear(true, true, false);
    r.render(scene, camera);
    p.mat.uniforms.map.value = rtHDR.texture;
    p.mat.uniforms.exposure.value = exposure;
    r.setRenderTarget(rtOut);
    r.clear(true, false, false);
    r.render(p.scene, p.cam);
    r.readRenderTargetPixels(rtOut, 0, 0, w, h, px);
    keepShaders(r, materialsOf(drawables(scene), new Set([p.mat])));
  } finally {
    p.mat.uniforms.map.value = null;
    r.setRenderTarget(was.target);
    r.autoClear = was.autoClear;
    r.clippingPlanes = was.planes;
    r.setClearColor(was.color, was.alpha);
  }
  // it comes back upside down
  paper ??= document.createElement('canvas');
  paper.width = w;
  paper.height = h;
  const x = paper.getContext('2d');
  const img = x.createImageData(w, h);
  const row = w * 4;
  for (let y = 0; y < h; y++) img.data.set(px.subarray((h - 1 - y) * row, (h - y) * row), y * row);
  x.putImageData(img, 0, 0);
  if (bg) {
    // a flat colour behind it, exactly that colour (a sky in the scene would be tone mapped)
    under ??= document.createElement('canvas');
    under.width = w;
    under.height = h;
    const u = under.getContext('2d');
    u.fillStyle = bg;
    u.fillRect(0, 0, w, h);
    u.drawImage(paper, 0, 0);
    return under.toDataURL(mime, quality);
  }
  return paper.toDataURL(mime, quality);
}

/** The same, but its shaders are compiled in the background first (so taking it doesn't freeze).
 *  opts.quiet: and it's taken in the browser's next spare moment, not whenever the shaders are done. */
export function snapshotAsync(scene, camera, w, h, opts) {
  if (!getRenderer()) return Promise.reject(new Error('no renderer yet'));
  // (compiled as it'll be drawn: into a render target, which changes the shader)
  targets(Math.max(1, Math.round(w)), Math.max(1, Math.round(h)));
  return compileQuietly(scene, camera, { target: rtHDR, rank: opts?.quiet ? LATER : 2 })
    .then(() => opts?.quiet && idleSlot())
    .then(() => snapshot(scene, camera, w, h, opts));
}
