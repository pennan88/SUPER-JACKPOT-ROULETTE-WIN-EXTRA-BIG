// 🎚️ How much of the fancy light your computer gets: 2 everything, 1 the cheap versions, 0 none of it.
// Every effect that costs graphics card time asks here and listens, so they all step down together.
//
// Who turns the dial? You do, on your phone (Settings, Graphics: High, Medium, Low), or nobody does and
// it's on Auto: a first guess from the name on your graphics card, and after that it goes by how your
// frames keep up with your screen. Down when they don't, for a few seconds on end. Up again hardly ever,
// and less and less often if it didn't work out: a picture that keeps changing its mind is worse than a
// plain one.
let level = 2;
const heard = new Set();
export const quality = () => level;
/** fn(level) now, and every time it changes. Hands back the way to stop listening. */
export function onQuality(fn) {
  heard.add(fn);
  fn(level);
  return () => heard.delete(fn);
}
export function setQuality(n) {
  n = Math.max(0, Math.min(2, n | 0));
  auto.level = n;
  if (n === level) return;
  level = n;
  for (const fn of heard) fn(level);
}

// ---------- the one that's watching the frames ----------
const LOOK = 2500; // ms of frames it takes to make its mind up…
const TWICE = 2; // …this many times in a row, before anything's turned down
const SETTLE = 1500; // ms after a change (or a room, or a loading) that don't count
const REST = 180000; // ms of frames that keep up, before it tries one up…
const REGRET = 60000; // …and if that's turned down again within this, it waits four times as long for the next
const QUICK = 1000 / 144; // nobody needs more frames than this from us
const SMOOTH = 1000 / 60;

/** Only numbers in here (scripts/check-quality.mjs runs it through slow computers and quick ones). */
export class Dial {
  constructor(at = 2) {
    this.level = at;
    this.beats = []; // the shortest few gaps there've ever been between two frames: that's your screen
    this.rest = REST;
    this.clock = 0; // ms of frames that counted
    this.good = 0; // …of which it's kept up for this long, just now
    this.climbed = -1e9;
    this.slow = 0;
    this.skip = SETTLE;
    this.ms = [];
    this.sum = 0;
    this.last = 0; // (console) ms a frame, last time it looked
  }
  /** Two frames of the browser's were this far apart. (Any two, also behind the loading curtain.) */
  beat(ms) {
    if (!(ms > 2) || ms > 60) return;
    const b = this.beats;
    if (b.length === 5 && ms >= b[4]) return;
    b.push(ms);
    b.sort((x, y) => x - y);
    if (b.length > 5) b.length = 5;
  }
  /** ms a frame your screen could show (the fifth shortest gap: one odd one's no screen). */
  get screen() {
    return Math.max(QUICK, Math.min(SMOOTH, this.beats[4] ?? SMOOTH));
  }
  /** That lot didn't count: you're walking in somewhere, or something's loading. */
  pause(ms = SETTLE) {
    this.skip = Math.max(this.skip, ms);
    this.ms.length = this.sum = 0;
  }
  /** A frame of the casino's took this long → the level it ought to be now. */
  frame(ms) {
    if (ms > 250) return this.pause(), this.level; // (you were on another tab)
    if (this.skip > 0) return (this.skip -= ms), this.level;
    this.ms.push(ms);
    if ((this.sum += ms) < LOOK) return this.level;
    // the odd hitch isn't the graphics card's doing: the slowest twentieth's left out
    const list = this.ms.sort((a, b) => a - b);
    const n = Math.max(1, Math.floor(list.length * 0.95));
    let mean = 0;
    for (let i = 0; i < n; i++) mean += list[i] / n;
    this.last = mean;
    this.clock += this.sum;
    this.good = mean < this.screen * 1.1 ? this.good + this.sum : 0;
    this.ms = [];
    this.sum = 0;
    // (the cheap versions stay on while it's smooth, even if a quick screen could show more: none of it
    // at all is for a computer that can't keep up any other way)
    const late = this.level === 2 ? mean > this.screen * 1.3 : this.level === 1 && mean > SMOOTH * 1.15;
    this.slow = late ? this.slow + 1 : 0;
    if (this.slow >= TWICE) {
      if (this.clock - this.climbed < REGRET) this.rest *= 4;
      this.go(this.level - 1);
    } else if (this.level < 2 && this.good >= this.rest) {
      this.climbed = this.clock;
      this.go(this.level + 1);
    }
    return this.level;
  }
  go(n) {
    this.level = n;
    this.slow = this.good = 0;
    this.pause();
  }
}

// ---------- you, your graphics card and what's remembered ----------
const LEVELS = { high: 2, medium: 1, low: 0 };
const read = (k, or) => {
  try {
    return JSON.parse(localStorage.getItem(k)) ?? or;
  } catch {
    return or;
  }
};
const keep = (k, v) => {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch {}
};
const auto = new Dial();
let choice = read('fr.graphics', 'auto');
if (!(choice in LEVELS)) choice = 'auto';
let guess = 2;
let card = '';
/** 'auto' · 'high' · 'medium' · 'low': what you've picked in your phone's settings. */
export const graphics = () => choice;
export function setGraphics(v) {
  choice = v in LEVELS ? v : 'auto';
  keep('fr.graphics', choice);
  auto.pause();
  // (what it came to last time, if it's still the same graphics card)
  const last = read('fr.graphics.auto', null);
  setQuality(LEVELS[choice] ?? (last && last.card === card ? last.level : guess));
}

/** A first guess from the name on the card: 2, or 1 for one that lives in the processor, or in a phone (0: there isn't one). */
export function guessFor(name = '', phone = false) {
  if (/swiftshader|llvmpipe|softpipe|basic render/i.test(name)) return 0;
  if (phone || /mali|adreno|powervr|videocore|apple gpu/i.test(name)) return 1;
  if (/intel/i.test(name) && !/arc\W/i.test(name)) return 1;
  // (AMD's: the ones in a processor have no number of their own, or one with an M behind it)
  if (/radeon(\(tm\))? (graphics|vega \d+ graphics|r\d graphics|\d{3}m)/i.test(name)) return 1;
  return 2;
}
function cardName(gl) {
  try {
    const plain = String(gl.getParameter(gl.RENDERER) ?? '');
    if (!/^webkit webgl$/i.test(plain)) return plain;
    const ext = gl.getExtension('WEBGL_debug_renderer_info'); // (only where the plain one doesn't say: Firefox grumbles)
    return ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) ?? '') : plain;
  } catch {
    return '';
  }
}
/** Called once, by whoever has the graphics card (wheel.js), before anything asks for the level. */
export function startDial(gl) {
  card = cardName(gl);
  const phone = !!globalThis.matchMedia?.('(pointer: coarse)').matches && Math.min(globalThis.screen?.width ?? 1e4, globalThis.screen?.height ?? 1e4) < 820;
  guess = guessFor(card, phone);
  setGraphics(choice);
  if (choice === 'auto' && level < guess) auto.rest = REGRET; // (it was a slow night last time: maybe not tonight)
  // your screen's own pace, taken from the browser's while there's nothing much to draw yet
  let last = 0;
  let n = 0;
  const look = (t) => {
    if (last) auto.beat(t - last);
    last = t;
    if (++n < 4000) requestAnimationFrame(look);
  };
  requestAnimationFrame(look);
  (window.casino ??= {}).graphics = (v) => {
    if (v !== undefined) setGraphics(v);
    return { choice, level, guess, card, screenMs: +auto.screen.toFixed(2), frameMs: +auto.last.toFixed(2), goodFor: Math.round(auto.good / 1000), nextTryAfter: auto.rest / 1000 };
  };
}
let before = 0;
/** A frame of the casino's (world.js), at `now` ms. fair: just the casino, nothing loading, nobody walking in. */
export function pace(now, fair) {
  const ms = now - before;
  before = now;
  if (choice !== 'auto') return;
  if (!fair) return auto.pause();
  const to = auto.frame(ms);
  if (to === level) return;
  setQuality(to);
  keep('fr.graphics.auto', { card, level: to });
}
