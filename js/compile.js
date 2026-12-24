// 🧵 Compiling shaders in the background, without tripping over anybody who leaves meanwhile, and
// without the casino ever standing still for one.
//
// A shader costs you three times: when it's made (the GPU does that on the side), the first time
// anybody asks about it (three.js does on its first draw, and the question waits for everything the
// GPU has in hand, not just the one you're asking about), and the first time it's drawn with. So:
//
// - patient(): a renderer whose compileAsync says "done" once a shader's made *and* been asked about.
//   The asking's done here, one at a time, in a quiet moment, when the GPU's got nothing else in hand.
// - myTurn(): one line for the GPU. Whoever's getting something ready while you play (a room, an
//   event's set, your phone's apps, the rest of the hall) waits its turn, so no two of them ever land
//   in the same moment. What's happening to you right now goes first.
// - roomToMake(): and only so many in the making at once, whoever asked for them. The GPU makes them
//   side by side, one on every core your computer has, and with a dozen on the go there was no core
//   left for the casino itself: it stood still without having done a thing. So: asked before every one.
//
// (three.js's own compileAsync also asks every material "ready yet?" every 10 ms, and one that's been
// thrown away since, you changed your shirt again, a friend left, has nothing left to ask: it crashed
// on it, and whoever was waiting for the rest waited for ever.)

const now = () => performance.now();
const nap = (ms) => new Promise((done) => setTimeout(done, ms));
const quietMoment = (fn, timeout = 120) => (window.requestIdleCallback ? requestIdleCallback(fn, { timeout }) : setTimeout(() => fn(null), 16));

// world.js says when it's a bad moment: behind the loading curtain (nobody's looking, everything goes
// flat out, and nobody waits for the asking) and the second you walk in from behind it. And how long
// an event's had you (the kitchen, the heist, the show; ms, 0: none has): what's for later waits
let flatOut = () => false;
let notNow = () => false;
let eventFor = () => 0;
export function minding(curtain, walkingIn, event = () => 0) {
  flatOut = curtain;
  notNow = walkingIn;
  eventFor = event;
}
/** Behind the loading curtain: nobody's looking, so nobody has to go easy on the GPU. */
export const nobodyLooking = () => flatOut();

/** A WebGL2 fence: resolves true once the GPU's through everything it's been handed so far (false:
 *  it's still at it, `timeout` ms later). Looking never waits, unlike reading a pixel back. */
export function gpuThrough(r, timeout = 2000) {
  const gl = r.getContext();
  const f = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  if (!f) return nap(16).then(() => true);
  gl.flush();
  const t0 = now();
  return new Promise((res) => {
    const poll = () => {
      const done = passed(gl, f);
      if (!done && now() - t0 <= timeout) return void setTimeout(poll, 4);
      gl.deleteSync(f);
      res(done);
    };
    setTimeout(poll, 0);
  });
}
function passed(gl, f) {
  try {
    return gl.getSyncParameter(f, gl.SYNC_STATUS) === gl.SIGNALED;
  } catch {
    return true;
  }
}

// ---------- 🚦 one line for the GPU ----------
// Whoever's at it keeps going till it's done or somebody more urgent turns up; then the next one,
// once the GPU's through what the last one handed it (and, if it's not urgent, has had a breather).
// rank: 0 waiting in the wings · 1 for later (the phone's apps, props) · 1.5 the rest of the hall · 2
// you're near it, or it's in your hand · 3 it's happening to you · 4 it's on the screen in your hand
const LAPSE = 1500; // ms: not a word from somebody for this long, and they've gone
const BREATHER = 300; // ms between two that aren't in a hurry
const ARRIVING = 20000; // ms: an event that's only just got you has the GPU to itself (then the hall you'll
// walk back out into may carry on, one at a time. What's for later waits till it's over)
const line = new Map(); // who → { rank, at (last asked), since (joined) }
let having = null; // whose turn it is
let last = null; // …and whose it was
let leftAt = -1e9;
let mark = null; // { gl, f, at }: the fence behind the last thing that was handed over

/** Is the GPU through what it was last handed? (Looking never waits.) */
export function gpuFree() {
  if (!mark) return true;
  if (!passed(mark.gl, mark.f) && now() - mark.at < 3000) return false;
  mark.gl.deleteSync(mark.f);
  mark = null;
  return true;
}
function over(who) {
  if (having !== who) return;
  having = null;
  last = who;
  leftAt = now();
}
/** May `who` hand the GPU something now? Asked before every little bit of it. (A shader? Then there's
 *  got to be room for it as well: roomToMake) */
export function myTurn(who, rank = 1) {
  const t = now();
  if (rank < 2 && !flatOut()) {
    const ms = eventFor();
    if (ms && (rank <= 1 || ms < ARRIVING)) {
      leaveLine(who);
      return false;
    }
  }
  let me = line.get(who);
  if (!me) line.set(who, (me = { since: t }));
  me.rank = rank;
  me.at = t;
  let first = true;
  for (const [k, a] of line) {
    if (k === who) continue;
    if (t - a.at > LAPSE) {
      line.delete(k);
      over(k);
    } else if (a.rank > rank || (a.rank === rank && having !== who && (having === k || a.since < me.since))) first = false;
  }
  if (!first) {
    over(who); // (somebody more urgent: they're next)
    return false;
  }
  if (having === who) return true;
  if (!gpuFree() || (rank < 2 && last !== who && t - leftAt < BREATHER)) return false;
  if (having !== null) over(having);
  having = who;
  return true;
}
/** `who` has nothing more to hand over. */
export function leaveLine(who) {
  line.delete(who);
  over(who);
}
/** That's something handed over: whoever's next waits till the GPU's through it. */
export function handedOver(r) {
  const gl = r.getContext();
  if (!gl.fenceSync) return;
  if (mark) mark.gl.deleteSync(mark.f);
  mark = { gl, f: gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0), at: now() };
  gl.flush(); // (a fence nobody's sent never comes back)
}
/** Wait for your turn (rank: a function, it can change while you wait). stop(): true → never mind. */
export async function inTurn(who, rank = () => 1, stop = () => false) {
  while (!stop() && !myTurn(who, rank())) await nap(25);
}
/** The same, to have a shader made: your turn, and room for one more. */
export async function toMake(who, rank = () => 1, stop = () => false) {
  while (!stop() && !(myTurn(who, rank()) && roomToMake(rank()))) await nap(rank() >= 3 ? 8 : 25);
}
/**
 * Your turn, and a quiet moment to use it in (→ its deadline; null: none came, or you're in too much of a
 * hurry to wait for one, rank 3 and up). makes(): is it a shader? Then there's got to be room for it too.
 * Your place in the line's kept while you wait, asked for on a clock: a browser with its hands full can
 * leave you waiting for a quiet moment longer than LAPSE, and whoever only asked then was gone every time.
 */
export async function quietTurn(who, rank = () => 1, { stop = () => false, makes = () => false, wait = 250 } = {}) {
  const mine = () => myTurn(who, rank()) && (!makes() || roomToMake(rank()));
  while (!stop()) {
    if (!mine()) {
      await nap(rank() >= 3 ? 8 : 25);
      continue;
    }
    if (rank() >= 3) return null;
    const dl = await moment(() => (myTurn(who, rank()), stop() || rank() >= 3), wait);
    if (!stop() && mine()) return dl;
  }
  return null;
}
// the next quiet moment (null: enough() said so first, or `wait` came and went and the browser never kept to it)
function moment(enough, wait) {
  return new Promise((res) => {
    const t0 = now();
    const end = (dl = null) => (clearInterval(t), res(dl));
    const t = setInterval(() => (enough() || now() - t0 > wait * 2) && end(), 50);
    quietMoment(end, wait);
  });
}

// ---------- 🧵 how many are in the making ----------
// Every program anybody's asked for, till the GPU says it's done. What's happening to you gets half
// the cores (four, at most: the casino needs a couple, and so does the browser), what you're near two,
// the rest of the hall too (not with an event on), and everything else goes one at a time.
const cores = globalThis.navigator?.hardwareConcurrency || 4;
const EVENT = Math.max(2, Math.min(4, cores >> 1));
const STUCK = 4000; // ms without a single one getting done: the ones that old aren't counted any more
const LOST = 12000; // …nor is one that's taken this long, whatever the others do
const LOOK = 4; // ms between two looks at how they're doing, at least
const making = new Map(); // program → since when
let doneAt = 0; // the last time one got done
let countedAt = -1e9;
/** How many programs the GPU's making right now. (Looking never waits.) */
export function inTheMaking() {
  const t = now();
  if (!making.size || t - countedAt < LOOK) return making.size;
  countedAt = t;
  for (const p of making.keys()) if (!p.program || p.isReady()) making.delete(p), (doneAt = t);
  if (flatOut()) {
    // (behind the curtain nobody counts: the clock starts when it lifts)
    for (const p of making.keys()) making.set(p, t);
    doneAt = t;
  }
  for (const [p, since] of making) if (t - since > LOST || (t - since > STUCK && t - doneAt > STUCK)) making.delete(p);
  return making.size;
}
/** Is there room for another shader in the making? Asked before every one. (Behind the loading curtain: always.) */
export const roomToMake = (rank = 1) => flatOut() || inTheMaking() < (rank >= 3 ? EVENT : rank >= 2 || (rank > 1 && !eventFor()) ? 2 : 1);

// ---------- shaders nobody's asked about yet ----------
const NEVER = 30000; // ms: one the GPU never says it's done with is left to whoever draws it
const ASKING = 3; // ms of asking in one go, at most (one more can be a slow one)
const news = new WeakMap(); // renderer → { list: program → { since, ready }, on, hurried, making, pressed }
const known = new WeakSet(); // programs that are, or have been, on a list
const newsOf = (r) => news.get(r) ?? (news.set(r, { list: new Map(), on: false, hurried: 0, making: false, pressed: -1e9 }), news.get(r));
const programsOf = (r, m) => r.properties.get(m).programs?.values() ?? [];

function noteNew(r, mats) {
  const s = newsOf(r);
  for (const m of mats) {
    for (const p of programsOf(r, m)) {
      if (known.has(p)) continue;
      known.add(p);
      // (one that's been drawn with already says it's ready, straight away)
      const e = { since: now(), ready: !p.isReady || !!p.isReady() };
      s.list.set(p, e);
      if (!e.ready) {
        s.making = true;
        making.set(p, e.since);
      }
      // whoever asks about it first (us, or a draw), it's been asked
      const ask = p.getUniforms;
      p.getUniforms = function () {
        s.list.delete(p);
        p.getUniforms = ask;
        return ask.call(p);
      };
    }
  }
  if (s.list.size && !s.on) {
    s.on = true;
    setTimeout(() => goRound(r, s), 0);
  }
}
// Round and round, till there's none left: which are made by now? Then those are asked about, a few
// milliseconds' worth, once the GPU's got nothing in hand and the browser has a moment to spare
function goRound(r, s) {
  const again = (ms) => void setTimeout(() => goRound(r, s), ms);
  inTheMaking(); // (so somebody's always keeping count)
  if (flatOut()) return again(200);
  const done = [];
  s.making = false;
  for (const [p, e] of s.list) {
    if (!p.program || (!e.ready && !(e.ready = !!p.isReady()) && now() - e.since > NEVER)) s.list.delete(p);
    else if (e.ready) done.push(p);
    else s.making = true;
  }
  if (!s.list.size) return void (s.on = false);
  if (!done.length || notNow()) return again(30);
  gpuThrough(r).then((through) => {
    if (!through) return again(30);
    const ask = (dl) => {
      // (not in a moment the browser hadn't got to spare. If it never has one, on a slow computer, it
      // can't be helped, and then it isn't waited for again till it does)
      s.hurried = dl?.didTimeout ? s.hurried + 1 : 0;
      if (notNow() || (s.hurried && s.hurried < 4)) return again(8);
      const t0 = now();
      for (const p of done) {
        if (!p.program || !s.list.has(p)) continue;
        try {
          p.getUniforms();
          p.getAttributes();
        } catch {
          s.list.delete(p); // (whoever draws it finds out what's wrong with it)
        }
        if (now() - t0 > ASKING) break;
      }
      again(0);
    };
    if (now() - s.pressed < 300) ask(null);
    else quietMoment(ask, s.hurried < 4 ? 120 : 30);
  });
}
/** You're looking at something that waits for its shaders (say so again every frame or so): the ones that
 *  are made get asked about straight away, a few milliseconds' worth at a time, quiet moment or not. */
export const pressing = (r) => void (newsOf(r).pressed = now());
/** Has nobody asked about this program yet (or is it still being made)? Drawing with it would wait. */
export const isNew = (r, p) => !!news.get(r)?.list.has(p);
/** Would drawing with this material wait: one of its shaders still being made, or not asked about yet?
 *  (Behind the loading curtain made is enough: nobody's asking there, and nobody's looking.) */
export function notYet(r, m) {
  for (const p of programsOf(r, m)) if (p.program && isNew(r, p) && !(flatOut() && p.isReady())) return true;
  return false;
}
/** Is the GPU still making anything at all? */
export const stillAtIt = (r) => !!news.get(r)?.making;
/** Is this material's shader still being made, with nothing else to draw it with? (Not for ever: a
 *  thing that's missing for longer than a couple of seconds is worse than a hitch.) */
export function halfMade(r, m) {
  const { list } = newsOf(r);
  const props = r.properties.get(m);
  if (!props.programs?.size || props.uniformsList) return false; // (never asked for · drawn already)
  for (const p of props.programs.values()) {
    const e = list.get(p);
    if (!e || e.ready || now() - e.since > 2500) return false;
  }
  return true;
}

const busy = new WeakMap(); // what's being compiled → when it's done
// Every new shader's log used to be read (three.js does, to tell you what's wrong with it), and each
// one held the frame up. Now only if you want to know: localStorage['fr.shaderlog'] = 'true'
const wantsLogs = () => {
  try {
    return localStorage.getItem('fr.shaderlog') === 'true';
  } catch {
    return false;
  }
};

/** A renderer whose compileAsync always gets there in the end. (No renderer.properties: left as it was.) */
export function patient(renderer) {
  if (renderer.debug) renderer.debug.checkShaderErrors = wantsLogs();
  if (!renderer.compileAsync || !renderer.properties) return renderer;
  const { compile } = renderer;
  renderer.compile = (what, camera, scene = null) => {
    const mats = compile.call(renderer, what, camera, scene);
    noteNew(renderer, mats);
    return mats;
  };
  renderer.compileAsync = (what, camera, scene = null) => {
    // (all the shaders a material has: a crowd and a single chip can wear the same one, and three only
    // keeps an eye on the last of them)
    const { list } = newsOf(renderer);
    const left = new Set();
    for (const m of renderer.compile(what, camera, scene)) for (const p of programsOf(renderer, m)) if (list.has(p)) left.add(p);
    const job = new Promise((done) => {
      const look = () => {
        // (no program: it's been thrown away, nothing to wait for)
        for (const p of left) if (!p.program || !list.has(p) || (flatOut() && p.isReady())) left.delete(p);
        if (left.size) setTimeout(look, 10);
        else done(what);
      };
      // (a browser that can't say without stopping to wait gets a moment first)
      if (renderer.extensions.get('KHR_parallel_shader_compile') !== null) look();
      else setTimeout(look, 10);
    });
    // (a phone app's scene goes a few things at a time: it's the scene that's busy)
    const key = what.isObject3D ? what : scene;
    if (key && left.size) {
      const all = Promise.all([busy.get(key), job]).then(() => {
        if (busy.get(key) === all) busy.delete(key);
      });
      busy.set(key, all);
    }
    return job;
  };
  return renderer;
}

/** Do `fn` (throwing `o` away) once nothing that `o` is in, or part of, is still being compiled: now, if nothing is. */
export function whenCompiled(o, fn) {
  const jobs = [];
  for (let p = o; p; p = p.parent) if (busy.has(p)) jobs.push(busy.get(p));
  if (jobs.length) Promise.all(jobs).then(fn);
  else fn();
}
