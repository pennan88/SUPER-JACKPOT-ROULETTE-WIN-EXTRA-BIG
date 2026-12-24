// 🥁 Finding the beat, so that the bottle girls (vip.js) dance in time to a song nobody wrote down for them.
//   your own file   listened to right through (Ears): where things start, how far apart they are, and a
//                   line through the lot. In a worker (beatworker.js), so the casino never notices
//   a YouTube video can't be listened to, so you tap along (Taps), or it's a tempo somebody typed in
// Just sums (no WebAudio, no DOM): scripts/check-beat.mjs plays it songs it knows the answer to.
//
// A grid is what comes out: { bpm, first, bar, beats }: beat i falls at first + i × 60/bpm seconds into the
// song, or, for a band that speeds up and slows down, at beats[i]. bar: which beat (0-3) starts the bars.

const HOP = 0.005; // how finely it listens, seconds
export const SLOWEST = 70;
export const FASTEST = 180;

/** A tempo you could dance to: twice or half as fast, till it's in between. */
export function fold(bpm) {
  if (!(bpm > 0) || !Number.isFinite(bpm)) return 0;
  while (bpm < SLOWEST) bpm *= 2;
  while (bpm > FASTEST) bpm /= 2;
  return bpm;
}

/** Which beat we're on, t seconds into the song (3.25: a quarter of the way from the 3rd to the 4th). */
export function beatAt(grid, t) {
  const b = grid.beats;
  const spb = 60 / grid.bpm;
  if (!b || t <= b[0]) return (t - (b ? b[0] : grid.first)) / spb;
  const n = b.length - 1;
  if (t >= b[n]) return n + (t - b[n]) / spb;
  let lo = 0;
  let hi = n;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (b[mid] <= t) lo = mid;
    else hi = mid;
  }
  return lo + (t - b[lo]) / (b[hi] - b[lo]);
}
/** …and when beat i falls. */
export function timeOf(grid, i) {
  const b = grid.beats;
  const spb = 60 / grid.bpm;
  if (!b) return grid.first + i * spb;
  if (i <= 0) return b[0] + i * spb;
  const n = b.length - 1;
  if (i >= n) return b[n] + (i - n) * spb;
  const k = Math.floor(i);
  return b[k] + (b[k + 1] - b[k]) * (i - k);
}

// ---------- 👂 listening ----------
export class Ears {
  constructor(rate) {
    this.rate = rate;
    this.hop = Math.max(1, Math.round(rate * HOP));
    this.n = 0; // samples into this hop
    this.e = [0, 0, 0]; // how loud the bottom, the middle and the top are, this hop
    this.env = [[], [], []];
    const pole = (hz) => 1 - Math.exp((-2 * Math.PI * hz) / rate);
    this.k = [pole(150), pole(150), pole(2500), pole(5000)];
    this.s = [0, 0, 0, 0];
  }
  /** The next bit of the song (one channel or two). */
  feed(l, r = l) {
    const { k, s, e, hop, env } = this;
    let [a, b, m, h] = s;
    let [e0, e1, e2] = e;
    let n = this.n;
    for (let i = 0; i < l.length; i++) {
      const x = (l[i] + r[i]) * 0.5;
      a += (x - a) * k[0];
      b += (a - b) * k[1]; // the kick
      m += (x - m) * k[2]; // (what's left under it, less the bottom: the snare, the chords)
      h += (x - h) * k[3];
      const mid = m - a;
      const top = x - h; // the hats
      e0 += b * b;
      e1 += mid * mid;
      e2 += top * top;
      if (++n === hop) {
        env[0].push(e0 / hop);
        env[1].push(e1 / hop);
        env[2].push(e2 / hop);
        n = e0 = e1 = e2 = 0;
      }
    }
    this.n = n;
    this.s = [a, b, m, h];
    this.e = [e0, e1, e2];
  }

  /** The sums, a slice at a time (a generator: a worker runs it straight through; without one, it's
   *  done in the browser's spare moments). Returns a grid, or null: no beat in there to speak of. */
  *think() {
    const N = this.env[0].length;
    const dt = this.hop / this.rate;
    if (N * dt < 4) return null;
    const flux = [];
    for (const env of this.env) {
      flux.push(attacks(env));
      yield;
    }
    // the bottom counts most (that's what your feet hear), the hats least
    const on = new Float32Array(N);
    for (let i = 0; i < N; i++) on[i] = flux[0][i] + flux[1][i] * 0.7 + flux[2][i] * 0.35;
    let sum = 0;
    for (let i = 0; i < N; i++) sum += on[i];
    const mean = sum / N;
    if (!(mean > 1e-6)) return null;
    yield;

    // how far apart: the song against itself, slid along by a beat, two and four. Everybody's favourite
    // tempo is about 120, so between twice as fast and half, that decides
    const lo = Math.floor(60 / 200 / dt);
    const hi = Math.ceil(60 / 55 / dt);
    const ac = new Float32Array(hi * 4 + 6);
    // (blurred a little: a beat doesn't come out at a whole number of hops)
    const soft = new Float32Array(N);
    for (let i = 2; i < N - 2; i++) soft[i] = (on[i - 2] + on[i + 2] + 2 * (on[i - 1] + on[i + 1]) + 3 * on[i]) / 9;
    // (four minutes of it's plenty to go on)
    const from = Math.max(0, (N >> 1) - Math.round(120 / dt));
    const to = Math.min(N, from + Math.round(240 / dt));
    for (let lag = (lo >> 1) - 1; lag < ac.length; lag++) {
      let s = 0;
      for (let i = from; i + lag < to; i++) s += (soft[i] - mean) * (soft[i + lag] - mean);
      ac[lag] = s / Math.max(1, to - from - lag);
      if (lag % 24 === 0) yield;
    }
    const near = (lag, k = 1) => {
      let m = 0;
      for (let l = lag * k - 1 - (k >> 1); l <= lag * k + 1 + (k >> 1); l++) m = Math.max(m, ac[l] ?? 0);
      return m;
    };
    let best = 0;
    let period = 0;
    for (let lag = lo; lag <= hi; lag++) {
      const oct = Math.log2(60 / (lag * dt) / 120);
      // (and half a beat's in there too, as a rule: that's what tells it from one and a half)
      const score = (near(lag) + 0.4 * near(Math.round(lag / 2)) + 0.5 * near(lag, 2) + 0.5 * near(lag, 3) + 0.25 * near(lag, 4)) * Math.exp(-0.5 * (oct / 0.9) ** 2);
      if (score > best) {
        best = score;
        period = lag;
      }
    }
    if (!period) return null;
    yield;

    // where they fall: the best way through the song from start to finish, a beat at a time, that lands
    // on as much as it can and keeps its steps even
    const score = new Float32Array(N);
    const back = new Int32Array(N);
    const near2 = Math.round(period * 0.7);
    const far = Math.round(period * 1.4);
    const cost = new Float32Array(far + 1);
    let rms = 0;
    for (let i = 0; i < N; i++) rms += on[i] * on[i];
    rms = Math.sqrt(rms / N) || 1;
    for (let l = near2; l <= far; l++) cost[l] = 60 * Math.log2(l / period) ** 2;
    for (let i = 0; i < N; i++) {
      let top = 0;
      let at = -1;
      for (let l = near2; l <= far && l <= i; l++) {
        const v = score[i - l] - cost[l];
        if (v > top) {
          top = v;
          at = i - l;
        }
      }
      score[i] = top + on[i] / rms;
      back[i] = at;
      if (i % 2048 === 0) yield;
    }
    let end = N - 1;
    for (let i = Math.max(0, N - far); i < N; i++) if (score[i] > score[end]) end = i;
    const hits = [];
    for (let i = end; i >= 0; i = back[i]) hits.push(i);
    hits.reverse();
    if (hits.length < 6) return null;
    yield;

    // a machine kept the time (nearly everything you'd dance to): one straight line through all of it,
    // the ones that landed on nothing much left out. That's far finer than the ear it came in by
    const w = hits.map((i) => Math.min(3, Math.max(on[i - 1] ?? 0, on[i], on[i + 1] ?? 0) / rms));
    const x = hits.map((i) => i * dt);
    // (found in a few places, a stretch that agrees with itself, and let out from there both ways: an
    // intro with no drums in it can say what it likes)
    let line = null;
    let most = -1;
    for (let from = 0; from < 7; from++) {
      let half = 16;
      const mid = ((from + 0.5) / 7) * x.length;
      const part = (l) => {
        const a = Math.max(0, Math.floor(mid - half));
        const b = Math.min(x.length, Math.ceil(mid + half));
        return fit(x.slice(a, b), w.slice(a, b), l);
      };
      let l = part(null);
      for (; ; half *= 1.6) {
        l = part(part(part(l)));
        if (!(l.b > 0.2)) break;
        if (half > x.length) break;
      }
      const s = l.b > 0.2 ? weigh(on, dt, l.a - Math.floor(l.a / l.b) * l.b, l.b) * l.b : 0;
      if (s > most) {
        most = s;
        line = l;
      }
      yield;
    }
    const off = x.map((t) => Math.abs(t - line.a - line.b * Math.round((t - line.a) / line.b))).sort((p, q) => p - q);
    const steady = off[off.length >> 1] < 0.018 && off[Math.floor(off.length * 0.72)] < 0.05;
    let grid;
    if (steady) {
      line = finest(on, dt, line, Math.floor((N * dt) / line.b));
      grid = { bpm: 60 / line.b, first: line.a, bar: 0, beats: null };
    } else {
      // a real band: every beat where it was, smoothed a little
      const beats = x.map((t, i) => (i && i < x.length - 1 ? t * 0.5 + (x[i - 1] + x[i + 1]) * 0.25 : t));
      grid = { bpm: 60 / ((beats[beats.length - 1] - beats[0]) / (beats.length - 1)), first: beats[0], bar: 0, beats };
    }
    yield;

    // the middle of a beat isn't a beat: if the bottom's all in between, so are we
    if (steady) {
      const spb = 60 / grid.bpm;
      const here = weigh(flux[0], dt, grid.first, spb);
      const there = weigh(flux[0], dt, grid.first + spb / 2, spb);
      if (there > here * 1.6) grid.first += spb / 2;
      // (from the first one that's in the song, not before it)
      grid.first -= Math.floor((grid.first + 0.02) / spb) * spb;
    }
    // …and the one that starts the bars is the one that's hit the hardest
    const four = [0, 0, 0, 0];
    const last = Math.floor(beatAt(grid, N * dt));
    for (let i = 0; i < last; i++) {
      const f = Math.round(timeOf(grid, i) / dt);
      for (let k = -2; k <= 2; k++) four[i % 4] += (flux[0][f + k] ?? 0) + 0.4 * (flux[1][f + k] ?? 0);
    }
    grid.bar = four.indexOf(Math.max(...four));
    return grid;
  }
}

/** Where a band of it gets louder, all of a sudden (0: it doesn't), about as big whether it's a loud song or not. */
function attacks(env) {
  const N = env.length;
  let sum = 0;
  for (let i = 0; i < N; i++) sum += env[i];
  const floor = (sum / N) * 0.003 + 1e-9;
  const out = new Float32Array(N);
  let was = Math.log(env[0] + floor);
  let was2 = was;
  let all = 0;
  for (let i = 1; i < N; i++) {
    const now = Math.log(env[i] + floor);
    const up = now - Math.max(was, was2);
    out[i] = up > 0 ? up * Math.sqrt(env[i] / (env[i] + floor * 60)) : 0; // (a noise in the quiet isn't a drum)
    all += out[i];
    was2 = was;
    was = now;
  }
  // (a hiss is always getting louder and quieter: only what stands out)
  const mean = all / N;
  for (let i = 0; i < N; i++) out[i] = Math.max(0, out[i] - mean * 1.5);
  return out;
}

/** The straight line a + b·i through the beats. Given one to go by, each counts as whichever beat of
 *  that it's nearest to, and the further off it, the less (so one that's lost its place doesn't matter). */
function fit(x, w, line) {
  let sw = 0;
  let si = 0;
  let sx = 0;
  let sii = 0;
  let six = 0;
  for (let n = 0; n < x.length; n++) {
    const i = line ? Math.round((x[n] - line.a) / line.b) : n;
    const miss = line ? (x[n] - line.a - line.b * i) / 0.012 : 0;
    const k = (0.05 + w[n]) / (1 + miss * miss);
    sw += k;
    si += k * i;
    sx += k * x[n];
    sii += k * i * i;
    six += k * i * x[n];
  }
  const b = (sw * six - si * sx) / (sw * sii - si * si || 1);
  return { a: (sx - b * si) / sw, b };
}
/** How much falls on a grid (within a hair). */
function weigh(on, dt, a, b) {
  let s = 0;
  for (let t = a; t < on.length * dt; t += b) {
    const i = Math.round(t / dt);
    if (i >= 0) s += Math.max(on[i - 1] ?? 0, on[i] ?? 0, on[i + 1] ?? 0);
  }
  return s;
}
/** The line, given one last nudge to where the attacks themselves are (each near one, by how hard it's hit). */
function finest(on, dt, line, n) {
  const x = [];
  const w = [];
  line = { a: line.a - Math.floor(line.a / line.b) * line.b, b: line.b };
  for (let i = 0; i < n; i++) {
    const c = Math.round((line.a + line.b * i) / dt);
    let s = 0;
    let m = 0;
    for (let k = -5; k <= 5; k++) {
      const v = on[c + k] ?? 0;
      s += v * v;
      m += v * v * (c + k);
    }
    x.push(s > 0 ? (m / s) * dt : line.a + line.b * i);
    w.push(Math.min(3, Math.sqrt(s)));
  }
  for (let round = 0; round < 4; round++) line = fit(x, w, line);
  return line;
}

/** All at once (the check, and a very short song). channels: [left, right?] of samples. */
export function listen(channels, rate) {
  const ears = new Ears(rate);
  ears.feed(channels[0], channels[1] ?? channels[0]);
  const sums = ears.think();
  for (;;) {
    const { done, value } = sums.next();
    if (done) return value;
  }
}

// ---------- 👏 tapping along ----------
export class Taps {
  constructor() {
    this.at = [];
  }
  /** A tap, t seconds into the song. Returns { bpm, first } after three of them, or null. */
  tap(t) {
    const last = this.at[this.at.length - 1];
    if (last != null && (t - last > 2 || t < last)) this.at = []; // (you stopped: that's a new go at it)
    this.at.push(t);
    if (this.at.length > 12) this.at.shift();
    const n = this.at.length;
    if (n < 3) return null;
    const w = this.at.map(() => 1);
    let line = fit(this.at, w, null);
    // (a missed one, or one too many? the middle gap says how long a beat is, and counts them out again)
    const gaps = this.at.slice(1).map((x, i) => x - this.at[i]).sort((a, b) => a - b);
    const gap = gaps[gaps.length >> 1];
    const no = this.at.map((x) => Math.round((x - this.at[0]) / gap));
    if (no.some((k, i) => k !== i)) line = through(this.at, no);
    if (!(line.b > 0.1)) return null;
    // tapped on every other beat, or twice a beat: near enough the same thing to a dancer
    const bpm = fold(60 / line.b);
    return { bpm, first: line.a };
  }
  get count() {
    return this.at.length;
  }
}
function through(x, no) {
  const n = x.length;
  const mi = no.reduce((s, v) => s + v, 0) / n;
  const mx = x.reduce((s, v) => s + v, 0) / n;
  let sii = 0;
  let six = 0;
  for (let i = 0; i < n; i++) {
    sii += (no[i] - mi) ** 2;
    six += (no[i] - mi) * (x[i] - mx);
  }
  const b = sii ? six / sii : 0;
  return { a: mx - b * mi, b };
}
