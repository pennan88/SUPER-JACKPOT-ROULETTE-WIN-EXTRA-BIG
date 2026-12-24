// 🎺 The casino's band, synthesised live with WebAudio (no audio files). It plays what fits where you
// are: late-night house and light funk out in the hall, a saloon piano by the bull, a slow beat at blackjack,
// one chip in the arcade, a clock ticking in the vault… The tunes, and what plays where, are in songbook.js; this is
// the instruments, the players and the mixing desk.
//
// How it stays smooth: a timer (not the frame loop) writes the music down a beat at a time, a good
// second ahead of what you hear, so a busy frame never makes it stumble. Every mood has a deck of its
// own on the desk: walking into another room fades one out as the other comes up. Every note lets go
// of its nodes when it's rung out, and a deck's thrown away once it has faded.
import { TUNES, MOODS, HALL_MOODS, compile, stepAt } from './songbook.js';

const TICK_MS = 100; // how often the band looks at what's next
const AHEAD = 1.4; // seconds written down in advance (a tab in the background only gets a tick a second)
const LEVEL = 0.45; // the whole band, against the chips and the dings
const FADE = 0.35; // how fast one mood gives way to the next (a time constant, seconds; a mood can be slower)
const SETTLE = 0.25; // you're really in the next room, not just stood on its doorstep

const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

// ---------- 🎻 the instruments ----------
// Their colours: how loud each harmonic is, the fundamental first
const WAVES = {
  piano: [1, 0.5, 0.32, 0.2, 0.13, 0.08, 0.05, 0.04, 0.02],
  rhodes: [1, 0.1, 0.05, 0.16, 0, 0, 0.05],
  vibes: [1, 0, 0, 0.22, 0, 0, 0, 0, 0, 0.05],
  organ: [1, 0.8, 0.55, 0.35, 0, 0.2, 0, 0.18],
  flute: [1, 0.28, 0.1, 0.03],
  nylon: [1, 0.6, 0.35, 0.25, 0.12, 0.08, 0.05],
  upright: [1, 0.6, 0.3, 0.14, 0.07, 0.04],
  banjo: [0.6, 1, 0.8, 0.6, 0.5, 0.36, 0.28, 0.2, 0.12, 0.08],
  koto: [0.8, 1, 0.5, 0.6, 0.25, 0.3, 0.12, 0.1],
  choir: [1, 0.45, 0.22, 0.1, 0.05],
  xylo: [1, 0, 0.35, 0, 0, 0.12],
  pulse: Array.from({ length: 40 }, (_, i) => Math.abs(Math.sin((i + 1) * Math.PI * 0.25)) / (i + 1)), // (a quarter-width square: that's an 80s chip)
};
// w: wave (or an oscillator type), v: level, a: attack, d: how fast it dies away (s: down to what),
// r: how fast it's let go, det: [cents] one oscillator each, lp: [bright, settled, how fast] Hz,
// bend: cents it slides up from, vib: [Hz, cents] on long notes, pan: -1 left / 0 / 1 right, wet, echo
const INST = {
  honky: { w: 'piano', v: 0.15, a: 0.002, d: 0.32, r: 0.05, det: [-11, 9], lp: [5000, 2200, 0.15], pan: -1, wet: true },
  keys: { w: 'rhodes', v: 0.19, a: 0.004, d: 0.9, r: 0.12, pan: -1, wet: true, echo: true },
  celesta: { w: 'vibes', v: 0.2, a: 0.002, d: 0.35, r: 0.25, pan: 1, wet: true, echo: true },
  hook: { w: 'pulse', v: 0.088, a: 0.012, d: 0.3, s: 0.65, r: 0.07, det: [-6, 6], lp: [2600, 1500, 0.2], bend: 20, vib: [5, 9], pan: 0, wet: true, echo: true },
  big: { w: 'sawtooth', v: 0.05, a: 0.006, d: 0.3, s: 0.7, r: 0.04, det: [-13, 0, 12], lp: [4600, 2600, 0.2], pan: 0, wet: true },
  clean: { w: 'nylon', v: 0.17, a: 0.002, d: 0.12, r: 0.03, lp: [4600, 1900, 0.07], pan: 1, wet: true },
  warm: { w: 'sawtooth', v: 0.06, a: 0.3, d: 0.5, s: 0.9, r: 0.2, det: [-9, 8], lp: [950, 800, 1], pan: -1, wet: true },
  accordion: { w: 'organ', v: 0.09, a: 0.03, d: 0.2, s: 0.85, r: 0.04, det: [-10, 9], pan: 0, wet: true },
  bugle: { w: 'sawtooth', v: 0.13, a: 0.02, d: 0.12, s: 0.75, r: 0.03, lp: [4200, 2600, 0.15], vib: [5.5, 10], pan: 0, wet: true },
  xylo: { w: 'xylo', v: 0.38, a: 0.001, d: 0.1, r: 0.05, pan: 1, wet: true },
  flute: { w: 'flute', v: 0.17, a: 0.045, d: 0.2, s: 0.85, r: 0.06, vib: [5.2, 14], pan: 1, wet: true },
  whistle: { w: 'sine', v: 0.12, a: 0.06, d: 0.3, s: 0.85, r: 0.09, bend: 80, vib: [5.6, 24], pan: 0, wet: true, echo: true },
  nylon: { w: 'nylon', v: 0.17, a: 0.003, d: 0.3, r: 0.06, lp: [3200, 900, 0.12], pan: 1, wet: true },
  banjo: { w: 'banjo', v: 0.17, a: 0.002, d: 0.11, r: 0.04, pan: 1 },
  koto: { w: 'koto', v: 0.25, a: 0.002, d: 0.32, r: 0.08, bend: -25, pan: 1, wet: true, echo: true },
  twang: { w: 'koto', v: 0.16, a: 0.002, d: 0.6, r: 0.15, lp: [2800, 900, 0.3], bend: 20, pan: -1, wet: true, echo: true },
  fiddle: { w: 'sawtooth', v: 0.17, a: 0.04, d: 0.2, s: 0.85, r: 0.04, lp: [2600, 2200, 0.3], bend: 30, vib: [5.8, 18], pan: 1, wet: true },
  strings: { w: 'sawtooth', v: 0.05, a: 0.3, d: 0.5, s: 0.9, r: 0.22, det: [-8, 7], lp: [1500, 1300, 1], pan: 1, wet: true },
  choir: { w: 'choir', v: 0.08, a: 0.9, d: 1, s: 0.9, r: 0.6, det: [-7, 8], pan: 0, wet: true, echo: true },
  section: { w: 'sawtooth', v: 0.075, a: 0.02, d: 0.25, s: 0.6, r: 0.05, det: [-7, 6], lp: [2700, 1200, 0.12], pan: 1, wet: true },
  crunch: { w: 'sawtooth', v: 0.11, a: 0.004, d: 0.18, s: 0.35, r: 0.03, det: [-5, 6], lp: [1500, 700, 0.09], pan: 1 },
  lead: { w: 'sawtooth', v: 0.17, a: 0.008, d: 0.25, s: 0.6, r: 0.05, lp: [2700, 1500, 0.2], bend: 70, vib: [5.4, 22], pan: 0, wet: true },
  pluck: { w: 'square', v: 0.06, a: 0.003, d: 0.06, r: 0.03, lp: [2800, 1600, 0.06], pan: -1, wet: true },
  upright: { w: 'upright', v: 0.2, a: 0.006, d: 0.4, r: 0.05, lp: [1000, 380, 0.12], pan: 0 },
  round: { w: 'triangle', v: 0.23, a: 0.005, d: 0.4, s: 0.35, r: 0.03, lp: [1400, 420, 0.09], pan: 0 },
  ebass: { w: 'upright', v: 0.19, a: 0.004, d: 0.5, r: 0.035, lp: [1500, 520, 0.15], pan: 0 },
  sub: { w: 'triangle', v: 0.21, a: 0.012, d: 1.4, r: 0.09, lp: [500, 280, 0.3], pan: 0 },
  synth: { w: 'sawtooth', v: 0.2, a: 0.004, d: 0.12, r: 0.03, lp: [1300, 420, 0.07], pan: 0 },
  chip: { w: 'pulse', v: 0.13, a: 0.002, d: 0.2, s: 0.6, r: 0.012, vib: [6, 18], pan: 0, echo: true },
  chiparp: { w: 'square', v: 0.07, a: 0.002, d: 0.08, s: 0.3, r: 0.01, pan: -1 },
  chipbass: { w: 'triangle', v: 0.18, a: 0.002, d: 1, s: 1, r: 0.01, pan: 0 },
};
// n: noise through a filter [type, Hz, q, level, attack, decay]; t: a tone [wave, from Hz, to Hz, level, decay]
const DRUMS = {
  kick: { t: ['sine', 115, 46, 0.5, 0.07], pan: 0 },
  snare: { n: ['bandpass', 1900, 0.7, 0.42, 0.002, 0.045], t: ['sine', 210, 170, 0.12, 0.03], pan: 0, wet: true },
  hat: { n: ['highpass', 8200, 0.7, 0.17, 0.001, 0.012], pan: 1 },
  open: { n: ['highpass', 7200, 0.7, 0.16, 0.002, 0.045], pan: 1 },
  clap: { n: ['bandpass', 1600, 0.9, 0.34, 0.003, 0.045], pan: 0, wet: true },
  rim: { n: ['bandpass', 1750, 6, 0.4, 0.001, 0.009], t: ['triangle', 860, 820, 0.07, 0.009], pan: -1, wet: true },
  shaker: { n: ['highpass', 6200, 0.8, 0.12, 0.018, 0.016], pan: 1 },
  tamb: { n: ['highpass', 7000, 3, 0.15, 0.002, 0.04], pan: 1 },
  tom: { t: ['sine', 150, 82, 0.34, 0.1], pan: -1, wet: true },
  bongo: { t: ['sine', 420, 330, 0.17, 0.035], pan: 1, wet: true },
  timp: { t: ['sine', 104, 96, 0.42, 0.16], pan: -1, wet: true },
  block: { t: ['triangle', 980, 860, 0.17, 0.014], pan: 1 },
  tick: { n: ['bandpass', 4200, 5, 0.24, 0.001, 0.006], pan: -1, wet: true },
  crash: { n: ['highpass', 5200, 0.6, 0.16, 0.003, 0.3], pan: 1, wet: true },
  gong: { n: ['bandpass', 900, 0.8, 0.05, 0.03, 0.4], t: ['sine', 112, 108, 0.24, 0.5], pan: 0, wet: true },
  drip: { t: ['sine', 900, 1700, 0.1, 0.018], pan: 1, wet: true, echo: true, dry: false },
  ckick: { t: ['square', 170, 45, 0.16, 0.035], pan: 0 },
  csnare: { n: ['highpass', 1500, 0.5, 0.18, 0.001, 0.03], pan: 0 },
  chat: { n: ['highpass', 7000, 0.5, 0.08, 0.001, 0.008], pan: 0 },
};
const RING = 7; // time constants till a note's too quiet to hear stopping (e^-7: -60 dB)

/** A note or a drum has rung out: off the desk with it, so nothing piles up. (`this`: its oscillator) */
function hush() {
  this.tail.disconnect();
  this.tail = null;
  this.band.voices--;
}

// ---------- 🧑‍🎤 the players ----------
// One beat of a part: (band, deck, part, bar in the chorus, beat in the bar). Bars and beats count from 0.
const digit = (ch) => (ch >= '1' && ch <= '9' ? ch.charCodeAt(0) - 48 : 0);
/** the chord under a beat (a bar can have two) */
const chordAt = (tune, bar, beat) => {
  const b = tune.bars[bar % tune.bars.length];
  return b.length > 1 && beat >= tune.beats / 2 ? b[1] : b[0];
};
const loose = (s) => Math.random() * s; // nobody's a machine

const PLAY = {
  drums(band, d, p, bar, beat) {
    const { tune } = d;
    for (const drum in p.p) {
      const pat = p.p[drum];
      for (let s = 0; s < tune.div; s++) {
        const v = digit(pat[((bar * tune.beats + beat) * tune.div + s) % pat.length]);
        if (v) band.drum(d, drum, d.at(beat, s) + loose(0.004), (v / 9) * (0.9 + loose(0.2)) * (p.v ?? 1));
      }
    }
  },
  bass(band, d, p, bar, beat) {
    const { tune } = d;
    const steps = tune.beats * tune.div;
    const c = chordAt(tune, bar, beat);
    for (let s = 0; s < tune.div; s++) {
      const at = beat * tune.div + s;
      const ch = p.p[(bar * steps + at) % p.p.length];
      if (ch === '.' || ch === '-') continue;
      const up = ch === '8' ? 12 : ch === '5' ? c.fifth : ch === '3' ? c.third : ch === '7' ? c.seventh : ch === '6' ? 9 : 0;
      let n = 1;
      while (at + n < steps && p.p[(bar * steps + at + n) % p.p.length] === '.') n++;
      band.note(d, p.i, c.root + up, d.at(beat, s), d.span(at, n) * (p.gate ?? 0.92), p.v);
    }
  },
  comp(band, d, p, bar, beat) {
    const { tune } = d;
    const steps = tune.beats * tune.div;
    for (let s = 0; s < tune.div; s++) {
      const at = beat * tune.div + s;
      const ch = p.p[(bar * steps + at) % p.p.length];
      if (ch !== 'x' && ch !== 'X') continue;
      const c = chordAt(tune, bar, beat);
      let n = 1;
      if (ch === 'X') while (at + n < steps && p.p[(bar * steps + at + n) % p.p.length] === '.') n++;
      const t = d.at(beat, s) + loose(0.008);
      const v = p.v * (0.85 + loose(0.3));
      const len = ch === 'X' ? d.span(at, n) * 0.95 : d.span(at, 1) * (p.len ?? 0.8);
      for (let k = 0; k < c.voicing.length; k++) band.note(d, p.i, c.voicing[k] + (p.up ?? 0), t + k * 0.003, len, v);
    }
  },
  pad(band, d, p, bar, beat) {
    const { tune } = d;
    const two = tune.bars[bar].length > 1;
    if (beat && !(two && beat === tune.beats / 2)) return;
    const c = chordAt(tune, bar, beat);
    const len = d.spb * (two ? tune.beats / 2 : tune.beats);
    for (const m of c.voicing) band.note(d, p.i, m + (p.up ?? 0), d.at(beat, 0), len, p.v);
  },
  arp(band, d, p, bar, beat) {
    const { tune } = d;
    const c = chordAt(tune, bar, beat).voicing;
    for (let s = 0; s < tune.div; s++) {
      const ch = p.p[((bar * tune.beats + beat) * tune.div + s) % p.p.length];
      if (ch === '.') continue;
      const k = ch.charCodeAt(0) - 48;
      // (a chord with fewer notes than that goes round again, an octave up)
      const m = c[k % c.length] + 12 * Math.floor(k / c.length) + (p.up ?? 0);
      band.note(d, p.i, m, d.at(beat, s), d.span(beat * tune.div + s, 1) * 0.95, p.v * (s ? 0.85 : 1));
    }
  },
  line(band, d, p, bar, beat) {
    const slot = p.slots[(bar * d.tune.beats + beat) % p.slots.length];
    for (let i = 0; i < slot.length; i += 3) {
      const len = d.span(beat * d.tune.div + slot[i], slot[i + 2]);
      band.note(d, p.i, slot[i + 1], d.at(beat, slot[i]) + loose(0.008), len * 0.93, p.v * (0.92 + loose(0.12)));
    }
  },
  bells(band, d, p, bar, beat) {
    if (beat) return;
    for (let k = 0; k < p.n.length; k++) band.note(d, p.i, p.n[k], d.at(0, 0) + k * p.gap, 0.8, p.v);
  },
};

// ---------- 🎚️ a deck: one mood's place on the desk ----------
class Deck {
  constructor(band, mood) {
    const c = band.ctx;
    this.band = band;
    this.mood = mood;
    this.set = MOODS[mood];
    const g = (v) => {
      const n = c.createGain();
      n.gain.value = v;
      return n;
    };
    // the instruments (left, middle, right) → heard through something, maybe → its fader → the desk,
    // and beside it what it sends to the room's reverb and to the echo, on faders of their own
    this.dry = g(0);
    this.verb = g(0);
    this.echo = g(0);
    let into = this.dry;
    if (this.set.tone) {
      const f = (this.tone = c.createBiquadFilter());
      f.type = this.set.tone.type;
      f.frequency.value = this.set.tone.freq;
      f.Q.value = this.set.tone.q;
      f.connect(this.dry);
      into = f;
    }
    this.bus = [-0.38, 0, 0.38].map((pan) => {
      if (!pan || !c.createStereoPanner) return into;
      const p = c.createStereoPanner();
      p.pan.value = pan;
      p.connect(into);
      return p;
    });
    this.dry.connect(band.out);
    this.verb.connect(band.verb);
    this.echo.connect(band.echo);
  }

  /** Cue a tune, from a bar of it (counted right through its choruses). */
  cue(n, bar, t) {
    this.n = n % this.set.tunes.length;
    this.tune = compile(TUNES[this.set.tunes[this.n]]);
    this.spb = 60 / this.tune.bpm; // seconds per beat
    this.length = this.tune.bars.length * this.tune.choruses;
    this.bar = bar % this.length;
    this.beat = 0;
    this.next = t; // when the next beat falls
    this.barAt = t; // …and the bar line it belongs to
  }

  /** Everything the band does on the next beat, written down; then on to the one after. */
  play() {
    const { tune, bar, beat } = this;
    const inForm = bar % tune.bars.length;
    const chorus = (bar - inForm) / tune.bars.length;
    for (const p of tune.parts) {
      if (p.on && !p.on[chorus % p.on.length]) continue;
      if (p.every && inForm % p.every !== p.at) continue;
      PLAY[p.do](this.band, this, p, inForm, beat);
    }
  }
  step() {
    this.next += this.spb;
    if (++this.beat < this.tune.beats) return;
    this.beat = 0;
    if (++this.bar >= this.length) {
      // that one's done: a breath, and the next one in the set (one tune on its own just goes round)
      const more = this.set.tunes.length > 1;
      return this.cue(this.n + 1, 0, this.next + (more ? this.spb * 2 : 0));
    }
    this.barAt = this.next;
  }
  /** when step s of a beat falls (the beat that's being written down) */
  at(beat, s) {
    return this.next + (stepAt(this.tune, beat * this.tune.div + s) - beat) * this.spb;
  }
  /** how long n steps from here last, seconds */
  span(step, n) {
    return (stepAt(this.tune, step + n) - stepAt(this.tune, step)) * this.spb;
  }

  /** Up or down, from wherever the faders are now: they only ever glide, so there's never a click. */
  fade(up, t, tau = this.set.fade ?? FADE) {
    const { level, verb = 0, echo = 0 } = this.set;
    glide(this.dry.gain, up ? level : 0, t, tau);
    glide(this.verb.gain, up ? level * verb : 0, t, tau);
    glide(this.echo.gain, up ? level * echo : 0, t, tau);
    this.gone = up ? Infinity : t + tau * RING;
  }
  dispose() {
    for (const n of [...this.bus, this.tone, this.dry, this.verb, this.echo]) n?.disconnect();
  }
}
/** Head for a level from wherever it is (no reading it back, no jumps, whatever it was in the middle of). */
function glide(param, to, t, tau) {
  param.cancelScheduledValues(t);
  param.setTargetAtTime(to, t, tau);
}

export class LobbyMusic {
  /**
   * @param getCtx   the AudioContext (made on your first click)
   * @param getDest  where the music plays into (the drunk bus)
   * @param where    () => the mood that fits where you are (songbook.js moodFor); asked a few times a second
   */
  constructor(getCtx, getDest, where = () => 'lobby') {
    this.getCtx = getCtx;
    this.getDest = getDest;
    this.where = where;
    this.playing = false;
    this.booked = null;
    this.guest = false; // 🍾 somebody's own song is on out in the hall (vip.js): the band has a sit down
    this.sample = null; // a taste of a tune (the DJ's slip): { mood, until }
    this.deck = null; // the one you're hearing
    this.fading = []; // …and the ones on their way out
    this.places = {}; // mood → { n, bar }: where the band had got to when you left
    this.waves = {};
    this.jobs = [];
    this.voices = 0; // notes ringing or written down (it goes up and down; it never just goes up)
  }

  /** What's playing (a mood: songbook.js MOODS). */
  get song() {
    return this.deck?.mood ?? this.wanted();
  }
  /** A bar line of what's playing, on ctx's clock (the bottle girls dance to it: vip.js). */
  get nextBar() {
    return this.deck?.barAt ?? null;
  }

  /** Somebody's asked for a tune (a mood's name; null: back to normal). You hear it out in the hall and
   *  in the VIP lounge; walk into another room and it's that room's music. */
  book(mood) {
    this.booked = MOODS[mood] ? mood : null;
  }
  /** In the hall or its lounge (where the bottle party's music is), and the music's on? */
  get inHall() {
    return this.playing && HALL_MOODS.has(this.where());
  }
  /** A few seconds of a tune, from bar `from` (the DJ's slip, while you point at it); taste(null): enough. */
  taste(mood, from = 0, seconds = 9) {
    if (!this.playing || !this.deck) return;
    if (!mood) {
      if (this.sample) this.sample.until = 0;
      return;
    }
    if (this.sample?.mood === mood) return;
    this.sample = { mood, until: this.ctx.currentTime + seconds };
    this.swap(this.wanted(), false, from);
  }
  wanted() {
    const here = this.where();
    if (this.sample) {
      if (HALL_MOODS.has(here) && this.ctx.currentTime < this.sample.until) return this.sample.mood;
      this.sample = null;
    }
    if (this.guest && HALL_MOODS.has(here)) return 'quiet';
    return this.booked && HALL_MOODS.has(here) ? this.booked : MOODS[here] ? here : 'lobby';
  }

  setup() {
    if (this.out) return;
    const c = (this.ctx = this.getCtx());
    const gain = (v) => {
      const n = c.createGain();
      n.gain.value = v;
      return n;
    };
    // the desk: everybody → a little squash → the duck (under the wins and YOU DIED) → the casino
    this.out = gain(LEVEL);
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.ratio.value = 3;
    this.ducker = gain(1);
    this.out.connect(comp).connect(this.ducker).connect(this.getDest ? this.getDest() : c.destination);
    // the echo: a repeat, and a duller repeat of that
    this.echo = gain(1);
    const delay = c.createDelay(1);
    delay.delayTime.value = 0.41;
    const dull = c.createBiquadFilter();
    dull.type = 'lowpass';
    dull.frequency.value = 2200;
    const again = gain(0.42);
    this.echo.connect(delay).connect(dull).connect(again).connect(delay);
    dull.connect(this.out);
    // the room (its reverb comes in a moment later: see below)
    this.verb = gain(1);

    const nb = c.createBuffer(1, c.sampleRate, c.sampleRate);
    const nd = nb.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    this.noise = nb;

    // the rest is made a bit at a time once the band's going, one thing a tick: the showroom's
    // reverb (all in one go it was a hitch as you walked in), then every instrument's sound and every
    // tune's notes, so that walking into a room for the first time has nothing left to make
    const len = Math.floor(c.sampleRate * 1.8);
    const ir = c.createBuffer(2, len, c.sampleRate);
    const PARTS = 6;
    for (let ch = 0; ch < 2; ch++) {
      for (let k = 0; k < PARTS; k++) {
        this.jobs.push(() => {
          const d = ir.getChannelData(ch);
          const to = Math.floor((len * (k + 1)) / PARTS);
          for (let i = Math.floor((len * k) / PARTS); i < to; i++) {
            const q = 1 - i / len;
            d[i] = (Math.random() * 2 - 1) * q * q * q * Math.sqrt(q);
          }
        });
      }
    }
    this.jobs.push(() => {
      const conv = c.createConvolver();
      conv.buffer = ir;
      const wet = gain(0.3);
      this.verb.connect(conv).connect(wet).connect(this.out);
    });
    for (const w of Object.keys(WAVES)) this.jobs.push(() => this.wave(w));
    for (const k of Object.keys(TUNES)) this.jobs.push(() => compile(TUNES[k]));
  }

  start() {
    this.setup();
    if (this.playing) return;
    this.playing = true;
    this.seen = this.ctx.currentTime;
    this.swap(this.wanted(), true);
    this.timer ??= setInterval(() => this.tick(), TICK_MS);
  }

  stop() {
    if (!this.playing) return;
    this.playing = false;
    this.leave();
    // (the timer stops by itself once the last deck has faded: tick)
  }

  /** Temporarily fade the music down (e.g. under the death screen). */
  duck(amount, seconds) {
    if (!this.playing) return;
    const now = this.ctx.currentTime;
    glide(this.ducker.gain, amount, now, 0.12);
    this.ducker.gain.setTargetAtTime(1, now + Math.max(0.01, seconds), 0.7);
  }

  /** What key it's in, for whoever wants to play along: { pc: 0 … 11 (C is 0), minor }. A tune starts at
   *  home, so its first chord is it. Nothing on: C. */
  key() {
    const c = this.deck?.tune.bars[0][0];
    return c ? { pc: c.root % 12, minor: c.third === 3 } : { pc: 0, minor: false };
  }

  // ---------- the clock ----------
  tick() {
    const now = this.ctx.currentTime;
    for (let i = this.fading.length - 1; i >= 0; i--) {
      if (now > this.fading[i].gone) this.fading.splice(i, 1)[0].dispose();
    }
    if (!this.playing) {
      if (this.fading.length) return;
      clearInterval(this.timer);
      this.timer = null;
      return;
    }
    this.follow(now);
    const d = this.deck;
    // two beats a tick at most, so a tune starting up is never a lot of notes at once (unless the ticks
    // are few and far between: a tab in the background, or the casino's been busy)
    const late = now - this.seen > 0.3;
    this.seen = now;
    // (after a long freeze: the beats you missed are gone, the band picks up where it would've been)
    while (d.next < now + 0.02) d.step();
    for (let n = 0; d.next < now + AHEAD && (n < 2 || late); n++) {
      d.play();
      d.step();
    }
    if (!late) this.jobs.shift()?.();
  }

  /** Somewhere else now? The band changes with you (once you're properly there). */
  follow(now) {
    const want = this.wanted();
    if (want === this.deck.mood) this.asked = null;
    else if (want !== this.asked) {
      this.asked = want;
      this.askedAt = now;
    } else if (now - this.askedAt >= SETTLE) this.swap(want);
  }

  /** One mood out, the other in. (`from`: a taste, quick about it, from that bar) */
  swap(mood, first = false, from = null) {
    if (this.deck?.mood === mood) return;
    this.asked = null;
    this.leave();
    const now = this.ctx.currentTime;
    const i = this.fading.findIndex((d) => d.mood === mood);
    if (i >= 0) {
      // you turned round on the doorstep: it hadn't even stopped playing, so up it comes again
      this.deck = this.fading.splice(i, 1)[0];
      this.deck.fade(true, now);
      return;
    }
    const d = (this.deck = new Deck(this, mood));
    const was = !d.set.fresh && this.places[mood];
    // (the first notes once the last mood's mostly gone: two tunes at once is just a noise)
    const soon = first || from != null;
    d.cue(was ? was.n : 0, from ?? (was ? was.bar : 0), now + (soon ? 0.15 : 0.55));
    d.fade(true, now + (soon ? 0 : 0.35), from != null ? 0.08 : undefined);
  }
  leave() {
    const d = this.deck;
    if (!d) return;
    this.deck = null;
    // (next time you're here: from the top of the next phrase)
    this.places[d.mood] = { n: d.n, bar: Math.ceil(d.bar / 4) * 4 };
    d.fade(false, this.ctx.currentTime, this.sample ? 0.12 : undefined); // (out of a taste's way, sharpish)
    this.fading.push(d);
  }

  // ---------- one note, one drum ----------
  wave(name) {
    if (this.waves[name]) return this.waves[name];
    const amps = WAVES[name];
    const sin = new Float32Array(amps.length + 1);
    sin.set(amps, 1);
    return (this.waves[name] = this.ctx.createPeriodicWave(new Float32Array(sin.length), sin));
  }

  /** Onto the desk: its side, and the reverb and the echo if it has any. */
  send(d, from, p) {
    if (p.dry !== false) from.connect(d.bus[p.pan + 1]);
    if (p.wet && d.set.verb) from.connect(d.verb);
    if (p.echo && d.set.echo) from.connect(d.echo);
  }

  /** `last` is the source that stops last: when it does, the note's off the desk. */
  ring(last, tail) {
    last.tail = tail;
    last.band = this;
    last.onended = hush;
    this.voices++;
  }

  note(d, name, midi, t, dur, vel) {
    const c = this.ctx;
    const p = INST[name];
    const freq = mtof(midi);
    const g = c.createGain();
    g.gain.value = 0; // (shut till the very sample it starts on: no click)
    // up, down to where it holds (nothing, for something plucked), and let go
    const decay = p.s ? p.d : p.d * Math.pow(2, (60 - midi) / 30); // (low strings ring longer)
    let off = Math.max(t + dur, t + p.a + 0.01);
    if (!p.s) off = Math.min(off, t + p.a + decay * RING);
    const end = off + p.r * RING;
    const v = p.v * vel;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(v, t + p.a);
    g.gain.setTargetAtTime(v * (p.s ?? 0), t + p.a, decay);
    g.gain.setTargetAtTime(0, off, p.r);
    let into = g;
    if (p.lp) {
      const f = c.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.setValueAtTime(p.lp[0] * (0.6 + 0.4 * Math.min(1, vel)) + freq, t); // (played harder, it's brighter)
      f.frequency.setTargetAtTime(p.lp[1] + freq, t + p.a, p.lp[2]);
      f.connect(g);
      into = f;
    }
    let vib = null;
    if (p.vib && dur > 0.32) {
      const lfo = c.createOscillator();
      vib = c.createGain();
      lfo.frequency.value = p.vib[0];
      vib.gain.setValueAtTime(0, t);
      vib.gain.setTargetAtTime(p.vib[1], t + 0.16, 0.2);
      lfo.connect(vib);
      lfo.start(t);
      lfo.stop(end);
    }
    const type = WAVES[p.w] ? null : p.w;
    let osc = null;
    for (const cents of p.det ?? ONE) {
      osc = c.createOscillator();
      if (type) osc.type = type;
      else osc.setPeriodicWave(this.wave(p.w));
      osc.frequency.value = freq;
      if (p.bend) {
        osc.detune.setValueAtTime(cents - p.bend, t);
        osc.detune.setTargetAtTime(cents, t, 0.025);
      } else if (cents) osc.detune.value = cents;
      vib?.connect(osc.detune);
      osc.connect(into);
      osc.start(t);
      osc.stop(end);
    }
    this.send(d, g, p);
    this.ring(osc, g);
  }

  drum(d, name, t, vel) {
    const c = this.ctx;
    const p = DRUMS[name];
    if (p.n) {
      const [type, freq, q, level, attack, decay] = p.n;
      const s = c.createBufferSource();
      s.buffer = this.noise;
      s.loop = true;
      const f = c.createBiquadFilter();
      f.type = type;
      f.frequency.value = freq;
      f.Q.value = q;
      const g = c.createGain();
      g.gain.value = 0;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(level * vel, t + attack);
      g.gain.setTargetAtTime(0, t + attack, decay);
      s.connect(f).connect(g);
      s.start(t, Math.random() * 0.9);
      s.stop(t + attack + decay * RING);
      this.send(d, g, p);
      this.ring(s, g);
    }
    if (p.t) {
      const [type, from, to, level, decay] = p.t;
      const o = c.createOscillator();
      o.type = type;
      o.frequency.setValueAtTime(from, t);
      o.frequency.setTargetAtTime(to, t, Math.min(0.03, decay));
      const g = c.createGain();
      g.gain.value = 0;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(level * vel, t + 0.002);
      g.gain.setTargetAtTime(0, t + 0.002, decay);
      o.connect(g);
      o.start(t);
      o.stop(t + 0.002 + decay * RING);
      this.send(d, g, p);
      this.ring(o, g);
    }
  }
}
const ONE = [0];
