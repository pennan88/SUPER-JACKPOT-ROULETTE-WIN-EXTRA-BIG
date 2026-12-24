// 💿 A song of your own at a bottle party (vip.js): an audio file off your computer, played through the
// casino's own sound (so it goes wobbly when you do). It never leaves your machine: it's read, decoded
// and listened to (beat.js: the bottle girls want to know where the beat is) right here in the page.
import { Ears, beatAt, timeOf } from './beat.js';

const MOST_MB = 80;
const MOST_MIN = 12;
const LOUD = 0.11; // how loud a song's turned up or down to, about the same as the band

export const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** How long a file is, without decoding all of it (NaN: it won't say). */
function lengthOf(file) {
  return new Promise((done) => {
    const url = URL.createObjectURL(file);
    const a = new Audio();
    const end = (v) => {
      clearTimeout(slow);
      a.removeAttribute('src');
      URL.revokeObjectURL(url);
      done(v);
    };
    const slow = setTimeout(() => end(NaN), 4000);
    a.preload = 'metadata';
    a.onloadedmetadata = () => end(a.duration);
    a.onerror = () => end(NaN);
    a.src = url;
  });
}

const breathe = () => new Promise((r) => setTimeout(r, 0));

/** Where the beat is, worked out in a worker, a few seconds of song at a time (or, without one, in
 *  slices in here). → { grid, rms } */
async function hear(buffer, stale) {
  let worker = null;
  let answer = null;
  try {
    worker = new Worker(new URL('./beatworker.js', import.meta.url), { type: 'module' });
    answer = new Promise((yes, no) => {
      worker.onmessage = (e) => yes(e.data.grid);
      worker.onerror = (e) => {
        e.preventDefault?.();
        no(new Error('no worker'));
      };
    });
    answer.catch(() => {});
    worker.postMessage({ rate: buffer.sampleRate });
  } catch {
    worker = null;
  }
  const two = buffer.numberOfChannels > 1;
  const STEP = buffer.sampleRate; // a second at a time
  let sum = 0;
  let count = 0;
  const each = async (feed) => {
    let t0 = performance.now();
    for (let i = 0; i < buffer.length; i += STEP) {
      const n = Math.min(STEP, buffer.length - i);
      const l = new Float32Array(n);
      buffer.copyFromChannel(l, 0, i);
      const r = two ? new Float32Array(n) : null;
      if (r) buffer.copyFromChannel(r, 1, i);
      feed(l, r);
      if (performance.now() - t0 < 5) continue;
      await breathe();
      if (stale()) return;
      t0 = performance.now();
    }
  };
  const loud = (l) => {
    for (let i = 0; i < l.length; i += 11) sum += l[i] * l[i];
    count += Math.ceil(l.length / 11);
  };
  try {
    if (worker) {
      try {
        await each((l, r) => {
          loud(l);
          worker.postMessage({ l, r }, r ? [l.buffer, r.buffer] : [l.buffer]);
        });
        if (stale()) return null;
        worker.postMessage({ end: true });
        return { grid: await answer, rms: Math.sqrt(sum / Math.max(1, count)) };
      } catch {
        sum = count = 0; // (no worker after all: by hand, then)
      }
    }
    const ears = new Ears(buffer.sampleRate);
    await each((l, r) => {
      loud(l);
      ears.feed(l, r ?? l);
    });
    const sums = ears.think();
    for (let t0 = performance.now(); !stale(); ) {
      const { done, value } = sums.next();
      if (done) return { grid: value, rms: Math.sqrt(sum / Math.max(1, count)) };
      if (performance.now() - t0 > 5) {
        await breathe();
        t0 = performance.now();
      }
    }
    return null;
  } finally {
    worker?.terminate();
  }
}

export class OwnSong {
  /** @param sound the shared sound object (ensure, bus) */
  constructor(sound) {
    this.sound = sound;
    this.state = 'none'; // none, reading, listening, ready, bad
    this.name = '';
    this.why = '';
    this.grid = null;
    this.found = false; // the beat was heard (not guessed)
  }

  /** That one, please. onChange: it's got a bit further with it. */
  async load(file, onChange = () => {}) {
    const mine = (this.mine = {});
    const stale = () => this.mine !== mine;
    const bad = (why) => {
      if (stale()) return;
      Object.assign(this, { state: 'bad', why, buffer: null, grid: null });
      onChange();
    };
    this.stop();
    Object.assign(this, { state: 'reading', name: (file.name || 'Your song').replace(/\.\w{2,5}$/, ''), buffer: null, grid: null, found: false, duration: 0, why: '' });
    onChange();
    if (file.size > MOST_MB * 1e6) return bad(`Too big: ${MOST_MB} MB at the most`);
    const long = await lengthOf(file);
    if (stale()) return;
    if (long > MOST_MIN * 60) return bad(`Too long: ${MOST_MIN} minutes at the most`);
    try {
      const data = await file.arrayBuffer();
      if (stale()) return;
      const buffer = await this.sound.ensure().decodeAudioData(data);
      if (stale()) return;
      if (buffer.duration < 3) return bad("That's not a song, that's a doorbell");
      if (buffer.duration > MOST_MIN * 60 + 5) return bad(`Too long: ${MOST_MIN} minutes at the most`);
      Object.assign(this, { state: 'listening', buffer, duration: buffer.duration, level: 1, grid: { bpm: 120, first: 0, bar: 0, beats: null } });
    } catch {
      return bad("The DJ can't play that kind of file");
    }
    onChange();
    let heard = null;
    try {
      heard = await hear(this.buffer, stale);
    } catch {
      // (it plays all the same: you can tap the beat)
    }
    if (stale()) return;
    if (heard) this.level = Math.min(2, Math.max(0.15, LOUD / Math.max(0.01, heard.rms)));
    if (heard?.grid && !this.tapped) {
      this.grid = heard.grid;
      this.found = true;
    }
    this.tapped = false;
    this.state = 'ready';
    if (this.gain) this.volume(this.vol);
    onChange();
  }

  /** Twice as fast, or half (the dancers were busy, or half asleep). */
  retime(k) {
    const g = this.grid;
    if (!g) return;
    const bpm = g.bpm * k;
    if (bpm < 50 || bpm > 240) return;
    let beats = null;
    if (g.beats) {
      const n = g.beats.length;
      beats = [];
      for (let i = 0; i < (n - 1) * k; i++) beats.push(timeOf(g, i / k));
    }
    this.grid = { bpm, first: g.first, bar: 0, beats };
  }

  /** From the top. into: where it's plugged in; least: go round again till it's been at least this long */
  play(into, least = 0) {
    this.stop();
    const c = this.sound.ensure();
    const s = (this.source = c.createBufferSource());
    s.buffer = this.buffer;
    this.rounds = Math.max(1, Math.ceil(least / this.duration));
    s.loop = this.rounds > 1;
    const g = (this.gain = c.createGain());
    g.gain.value = 0;
    this.vol = 0;
    s.connect(g).connect(into);
    this.from = c.currentTime + 0.15;
    s.start(this.from);
    s.stop(this.from + this.duration * this.rounds);
  }
  get playing() {
    return !!this.source;
  }
  /** Seconds since it started, on the audio's own clock. */
  get time() {
    return this.source ? this.source.context.currentTime - this.from : 0;
  }
  get over() {
    return this.playing && this.time >= this.duration * this.rounds;
  }
  /** Which beat it's on, t seconds in (0: the one that starts a bar). */
  beat(t) {
    const g = this.grid;
    const round = Math.max(0, Math.floor(t / this.duration));
    return beatAt(g, t - round * this.duration) - g.bar + round * 4 * Math.round((this.duration * g.bpm) / 240);
  }
  /** …and when the next beat falls, on the audio's clock. */
  nextBeat() {
    const round = Math.max(0, Math.floor(this.time / this.duration));
    const t = this.time - round * this.duration;
    return this.from + round * this.duration + timeOf(this.grid, Math.floor(beatAt(this.grid, t)) + 1);
  }
  volume(v, slow = 0.25) {
    this.vol = v;
    this.gain?.gain.setTargetAtTime(v * (this.level ?? 1), this.gain.context.currentTime, slow);
  }
  stop() {
    if (!this.source) return;
    try {
      this.source.stop();
    } catch {
      // (it had already)
    }
    this.source.disconnect();
    this.gain.disconnect();
    this.source = this.gain = null;
  }
}
