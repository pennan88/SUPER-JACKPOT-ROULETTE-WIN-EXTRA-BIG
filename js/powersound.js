// 🎺 The level-up show's score: when everything happens, and what it sounds like. All of it is made on
// the spot with the casino's own WebAudio (no samples), in the key of whatever the band's playing, and
// through the same wire as everything else, so the sound switch and a few drinks work on it too.
//
// plan() is the running order. The show (powerups3d.js) moves things by it and plays each sound when
// its moment comes, so a click that hurries the cards along hurries the music too. record() writes the
// same show straight to a buffer: that's how it's checked (scripts/check-powershow.mjs, and
// casino.powerups.listen() in the browser) that it's never silent and never clips.
//
// No three in here, and no DOM.

const { max, min, random } = Math;
export const CEILING = 0.74; // however much goes on at once, it never gets louder than this
const RARE = ['bronze', 'silver', 'gold', 'jackpot'];
export const rareness = (r) => RARE.indexOf(r);

// ---------- 🎬 the running order (seconds from the moment it starts) ----------
export const CRACK = 0.55; // the medal's in three
export const FLY = 0.52; // a card's in the air
export const TURN = 0.42; // …and goes over in
/**
 * @param rarities  the cards on the table, left to right (rarest last: that's how they're dealt)
 * @param again     you were interrupted: they've been turned already, so they just come back
 * @param calm      less movement: no medal, no drum roll, they fade in one after another
 * @returns { deal: [t], flip: [t], beats: [t], hush: { t, secs } | null, ready, cues: [{ t, do, args }] }
 *   ready: you can choose. Never more than 4 s, or 6 with a jackpot
 */
export function plan(rarities, { again = false, calm = false } = {}) {
  const n = rarities.length;
  const p = { deal: [], flip: [], beats: [], hush: null, ready: 0, cues: [] };
  const cue = (t, what, ...args) => p.cues.push({ t, do: what, args });
  if (again) {
    for (let i = 0; i < n; i++) (p.deal[i] = i * 0.1), (p.flip[i] = -1), cue(p.deal[i] + 0.08, 'deal', i);
    p.ready = (n - 1) * 0.1 + 0.45;
    return p;
  }
  cue(0, 'rise', calm);
  if (calm) {
    let t = 0.5;
    for (let i = 0; i < n; i++) {
      p.deal[i] = p.flip[i] = t;
      cue(t, 'flip', rarities[i], i, true);
      t += rarities[i] === 'jackpot' ? 0.7 : 0.45;
    }
    p.ready = t;
    return p;
  }
  cue(CRACK, 'crack');
  for (let i = 0; i < n; i++) (p.deal[i] = 0.65 + i * 0.17), cue(p.deal[i], 'deal', i);
  let t = 1.7;
  const last = rarities.lastIndexOf('jackpot');
  for (let i = 0; i < n; i++) {
    const r = rarities[i];
    if (r === 'jackpot' && i === last) {
      // three heartbeats, each sooner than the last, then nothing at all… and then everything
      p.beats = [t, t + 0.43, t + 0.79];
      p.beats.forEach((b, k) => cue(b, 'heart', k));
      p.hush = { t: t + 1.08, secs: 0.15 };
      cue(p.hush.t, 'hush', p.hush.secs);
      t += 1.23;
      p.flip[i] = t;
      cue(t, 'flip', r, i);
      t += 0.9;
    } else {
      p.flip[i] = t;
      cue(t, 'flip', r, i, r === 'jackpot');
      t += { bronze: 0.3, silver: 0.32, gold: 0.5, jackpot: 0.62 }[r];
    }
  }
  p.ready = t + (rarities[n - 1] === 'jackpot' ? 0 : 0.12);
  p.cues.sort((a, b) => a.t - b.t);
  return p;
}

// ---------- 🎹 the instruments ----------
const hz = (m) => 440 * 2 ** ((m - 69) / 12);

export class Score {
  /**
   * @param ctx    an AudioContext (or an offline one)
   * @param out    what it's plugged into
   * @param noise  a second or two of noise (an AudioBuffer)
   */
  constructor({ ctx, out, noise }) {
    this.ctx = ctx;
    this.noise = noise;
    this.setKey();
    const g = (v) => { const n = ctx.createGain(); n.gain.value = v; return n; };
    // everything → the hush (the breath before the jackpot) → a soft ceiling → the sound switch → out
    this.in = g(1);
    this.main = g(0.5); // (half: the ceiling's curve is written for twice as loud as loud gets)
    const roof = ctx.createWaveShaper();
    const curve = new Float32Array(2049);
    for (let i = 0; i < curve.length; i++) curve[i] = CEILING * Math.tanh(((i / 1024 - 1) * 2) / CEILING);
    roof.curve = curve;
    this.tap = g(1);
    this.in.connect(this.main).connect(roof).connect(this.tap).connect(out);
    this.wet = g(0.5);
    this.off = false;
  }
  /** The hall it's heard in (made a moment before it's needed: it's a lot of random numbers). */
  room() {
    if (this.verb) return;
    const c = this.ctx, n = Math.floor(c.sampleRate * 1.7), b = c.createBuffer(2, n, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch);
      let low = 0;
      for (let i = 0; i < n; i++) {
        const t = i / n;
        low += (random() * 2 - 1 - low) * (0.75 - t * 0.6); // (the far end of it's duller)
        d[i] = low * (1 - t) ** 2.6;
      }
    }
    this.verb = c.createConvolver();
    this.verb.buffer = b;
    this.wet.connect(this.verb).connect(this.in);
  }
  /** { pc: 0 … 11 (C is 0), minor }: what the band's in. */
  setKey({ pc = 0, minor = false } = {}) {
    this.root = 60 + ((pc + 5) % 12) - 5; // the tonic nearest middle C
    this.minor = minor;
  }
  /** Steps of the key: 0 the tonic, 1 the third, 2 the fifth, 3 the octave, and so on up (and down). */
  up(step) {
    const oct = Math.floor(step / 3);
    return hz(this.root + oct * 12 + [0, this.minor ? 3 : 4, 7][step - oct * 3]);
  }
  /** The sound switch, thrown or not (it's asked every frame). */
  mute(off) {
    if (off === this.off) return;
    this.off = off;
    this.tap.gain.setTargetAtTime(off ? 0 : 1, this.ctx.currentTime, 0.02);
  }
  /** From the top: whatever was hushed isn't any more. */
  reset() {
    const t = this.ctx.currentTime;
    this.main.gain.cancelScheduledValues(t);
    this.main.gain.setTargetAtTime(0.5, t, 0.01);
  }
  /** You've been called away: it dies down. */
  fade() {
    const t = this.ctx.currentTime;
    this.main.gain.cancelScheduledValues(t);
    this.main.gain.setTargetAtTime(0, t, 0.08);
  }

  plug(node, send, pan, last) {
    const c = this.ctx;
    let from = node;
    if (pan && c.createStereoPanner) {
      from = c.createStereoPanner();
      from.pan.value = pan;
      node.connect(from);
    }
    from.connect(this.in);
    if (send) {
      const s = c.createGain();
      s.gain.value = send;
      from.connect(s).connect(this.wet);
    }
    last.onended = () => (from.disconnect(), node.disconnect());
  }
  /** One note. to: where it slides to · a: how fast it comes in · hold: how long it stays up before it
   *  dies away (over dur) · lp: [from, to] a lid on it, opening or shutting · det: more of it, out of tune. */
  tone(f, at, dur, vol, { type = 'sine', to = 0, a = 0.004, hold = 0, lp = null, q = 0.7, det = null, send = 0.2, pan = 0, vib = 0 } = {}) {
    const c = this.ctx, t = c.currentTime + 0.004 + max(0, at), end = t + a + hold + dur;
    const g = c.createGain();
    g.gain.value = 0;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + a);
    if (hold) g.gain.setValueAtTime(vol, t + a + hold);
    g.gain.setTargetAtTime(0, t + a + hold, dur / 5);
    let into = g;
    if (lp) {
      into = c.createBiquadFilter();
      into.type = 'lowpass';
      into.Q.value = q;
      into.frequency.setValueAtTime(lp[0], t);
      into.frequency.exponentialRampToValueAtTime(lp[1], end);
      into.connect(g);
    }
    let o;
    for (const cents of det ?? [0]) {
      o = c.createOscillator();
      o.type = type;
      o.detune.value = cents;
      o.frequency.setValueAtTime(f, t);
      if (to) o.frequency.exponentialRampToValueAtTime(to, t + a + hold + dur * 0.8);
      if (vib) {
        const l = c.createOscillator(), d = c.createGain();
        l.frequency.value = 5.3 + cents * 0.02;
        d.gain.value = vib;
        l.connect(d).connect(o.detune);
        l.start(t);
        l.stop(end);
      }
      o.connect(into);
      o.start(t);
      o.stop(end);
    }
    this.plug(g, send, pan, o);
  }
  /** A bit of noise: a swish, a smack, a crackle. claps: broken up into that many bits a second. */
  hiss(at, dur, vol, { from = 1000, to = from, type = 'bandpass', q = 0.8, a = 0.006, send = 0.15, pan = 0, claps = 0 } = {}) {
    const c = this.ctx, t = c.currentTime + 0.004 + max(0, at), end = t + a + dur;
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noise;
    s.loop = true;
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(from, t);
    f.frequency.exponentialRampToValueAtTime(max(20, to), end);
    g.gain.value = 0;
    if (claps) {
      const n = max(8, Math.round((a + dur) * claps)), k = new Float32Array(n);
      for (let i = 0; i < n; i++) k[i] = vol * min(1, (i / n) * ((a + dur) / max(0.01, a))) * (1 - i / n) ** 0.8 * (random() < 0.4 ? 1 : 0.18 * random());
      k[0] = k[n - 1] = 0;
      g.gain.setValueCurveAtTime(k, t, a + dur);
    } else {
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(vol, t + a);
      g.gain.setTargetAtTime(0, t + a, dur / 4.5);
    }
    s.connect(f).connect(g);
    s.start(t, random());
    s.stop(end);
    this.plug(g, send, pan, s);
  }
  /** A few notes of the key, one after another. */
  run(steps, at, gap, dur, vol, o) {
    steps.forEach((s, k) => this.tone(this.up(s), at + k * gap, dur, vol, o));
  }
  bell(f, at, vol, o = {}) {
    for (const [k, v, d] of [[1, 1, 1.1], [2.01, 0.45, 0.7], [2.76, 0.3, 0.45], [5.4, 0.14, 0.2]]) this.tone(f * k, at, d * (o.long ?? 1), vol * v, { send: 0.45, ...o });
  }

  // ---------- 🎬 the show ----------
  /** The hall goes dark and the medal spins up. */
  rise(at = 0, soft = false) {
    this.hiss(at, 0.62, soft ? 0.05 : 0.13, { from: 200, to: 5200, a: 0.35, send: 0.4 });
    for (let k = 0; k < 6; k++) this.tone(this.up(k), at + 0.02 + k * 0.08, 0.5, (soft ? 0.05 : 0.085) + k * 0.006, { type: 'triangle', send: 0.4, pan: (k % 2 ? 1 : -1) * 0.25 });
    this.tone(this.up(-6), at, 0.9, soft ? 0.06 : 0.14, { type: 'sawtooth', a: 0.5, lp: [90, 700], send: 0.1 });
  }
  /** …and it's in three. */
  crack(at = 0) {
    this.tone(66, at, 1.1, 0.62, { to: 36, send: 0.12 });
    this.tone(this.up(-3), at, 0.6, 0.12, { type: 'triangle' });
    this.hiss(at, 0.13, 0.4, { from: 2600, to: 700, q: 0.6, send: 0.35 });
    for (const [k, f] of [2093, 2794, 3951].entries()) this.tone(f * (1 + 0.02 * k), at + k * 0.018, 0.5, 0.05, { send: 0.6, pan: k * 0.5 - 0.5 });
  }
  /** A card comes at you out of the dark, and stops. Each a shade brighter than the last. */
  deal(at = 0, i = 0) {
    const pan = (i - 1) * 0.5;
    this.hiss(at, 0.36, 0.26, { from: 700 + i * 260, to: 4200 + i * 700, q: 0.9, a: 0.16, pan: -pan });
    this.tone(150 + i * 22, at + 0.4, 0.16, 0.34, { to: 62, pan });
    this.hiss(at + 0.4, 0.07, 0.34, { from: 3000 + i * 500, to: 1500, q: 0.7, pan });
    this.tone(this.up(3 + i), at + 0.41, 0.3, 0.05, { type: 'triangle', pan, send: 0.4 });
    this.tone(this.up(i - 3), at + 0.3, 1.1, 0.045, { type: 'triangle', a: 0.3, hold: 0.3, send: 0.3 }); // (it hangs there, humming)
  }
  /** Over it goes: every rarity has its own chord. small: a jackpot that isn't the last one, or a calm one. */
  flip(at = 0, rarity = 'bronze', i = 0, small = false) {
    const pan = (i - 1) * 0.35;
    this.hiss(at, 0.16, 0.16, { from: 1200, to: 3800, a: 0.05, pan });
    if (rarity === 'bronze') return void this.run([2, 3], at + 0.05, 0.07, 0.7, 0.14, { type: 'triangle', pan, send: 0.35 });
    if (rarity === 'silver') {
      this.run([3, 4, 5], at + 0.05, 0.055, 0.9, 0.12, { type: 'triangle', pan, send: 0.45 });
      return void this.bell(this.up(6), at + 0.2, 0.05, { pan });
    }
    if (rarity === 'gold') {
      this.tone(98, at + 0.03, 0.7, 0.4, { to: 46 });
      this.run([3, 4, 5, 6, 7], at + 0.04, 0.05, 1.3, 0.11, { type: 'triangle', pan, send: 0.5 });
      for (const s of [0, 1, 2]) this.tone(this.up(s), at + 0.05, 0.9, 0.035, { type: 'sawtooth', a: 0.03, hold: 0.15, lp: [2600, 500], det: [-7, 7], send: 0.4 });
      return void this.hiss(at + 0.05, 1.0, 0.07, { from: 6000, to: 9000, type: 'highpass', a: 0.05, send: 0.5 });
    }
    // JACKPOT: the floor drops out, a choir, and the whole hall on its feet
    const v = small ? 0.5 : 1;
    if (!small) {
      this.tone(74, at, 2.4, 0.85, { to: 27, hold: 0.12, send: 0.1 });
      this.hiss(at, 0.5, 0.55, { from: 5200, to: 240, type: 'lowpass', send: 0.5 });
      this.cheer(at + 0.12, 2.8);
    }
    for (const [k, s] of [-3, 0, 1, 2, 3, 5].entries()) this.tone(this.up(s), at + 0.02, 1.3 * v + 0.5, 0.06 * v, { type: 'sawtooth', a: 0.09, hold: small ? 0.2 : 1.1, lp: [900, 2300], q: 1.2, det: [-11, 0, 9], vib: 14, send: 0.6, pan: (k - 2.5) * 0.28 });
    for (let k = 0; k < (small ? 6 : 16); k++) this.tone(this.up(6 + (k * 2) % 5 + (k >> 3)), at + 0.06 + k * 0.062, 0.6, 0.055 * v + 0.01, { send: 0.6, pan: (k % 3 - 1) * 0.6 });
    this.run([3, 4, 5, 6], at + 0.02, 0.09, 0.9, 0.11 * v, { type: 'square', lp: [3400, 900], send: 0.4 });
  }
  heart(at = 0, k = 0) {
    this.tone(60 + k * 3, at, 0.2, 0.8, { to: 38, send: 0.06 });
    this.tone(54 + k * 3, at + 0.15, 0.26, 0.62, { to: 34, send: 0.06 });
    this.hiss(at, 0.34, 0.03 + k * 0.035, { from: 400 + k * 300, to: 1500 + k * 1500, a: 0.3, send: 0.3 });
    this.tone(this.up(-3) * 2 ** (k / 12), at, 0.36, 0.05 + k * 0.02, { type: 'sawtooth', a: 0.2, lp: [240, 900], det: [-9, 9] });
  }
  /** Not a sound. (Then there's more of one than you've ever heard.) */
  hush(at = 0, secs = 0.15) {
    const t = this.ctx.currentTime + 0.004 + at;
    this.main.gain.setTargetAtTime(0, t, 0.012);
    this.main.gain.setTargetAtTime(0.5, t + secs - 0.01, 0.003);
  }
  /** People: clapping, whooping, one of them whistling. */
  cheer(at = 0, secs = 2, vol = 1) {
    this.hiss(at, secs, 0.17 * vol, { from: 1500, to: 1300, q: 0.7, a: 0.3, claps: 70, pan: -0.5, send: 0.35 });
    this.hiss(at + 0.05, secs, 0.17 * vol, { from: 2300, to: 1900, q: 0.8, a: 0.4, claps: 85, pan: 0.5, send: 0.35 });
    for (let k = 0; k < 5; k++) this.tone(240 + k * 47, at + 0.05 + k * 0.09, secs * 0.45, 0.022 * vol, { to: 420 + k * 70, type: 'sawtooth', a: 0.15, hold: 0.2, lp: [700, 1500], q: 3, vib: 25, det: [-14, 10], pan: (k - 2) * 0.4, send: 0.6 });
    this.tone(1900, at + 0.5, 0.4, 0.018 * vol, { to: 2900, a: 0.05, hold: 0.1, pan: 0.6, send: 0.7 });
  }

  // ---------- 👀 while you make up your mind ----------
  /** The one you're looking at has a note of its own. */
  hover(at = 0, i = 0) {
    this.tone(this.up(3 + i), at, 0.5, 0.09, { type: 'triangle', send: 0.4, pan: (i - 1) * 0.4 });
    this.tone(this.up(6 + i), at + 0.03, 0.4, 0.03, { send: 0.6, pan: (i - 1) * 0.4 });
  }
  /** A glint, now and then: they're waiting. */
  glint(at = 0, k = 0) {
    this.tone(this.up(6 + ((k * 2) % 5)), at, 1.1, 0.022, { send: 0.9, pan: ((k % 3) - 1) * 0.5, a: 0.02 });
    this.tone(this.up(-3), at, 2.8, 0.06, { type: 'triangle', a: 0.5, hold: 1.1, send: 0.3 });
  }
  /** That one! */
  choose(at = 0, rarity = 'bronze') {
    const r = rareness(rarity);
    this.tone(118, at, 0.75, 0.75, { to: 40, send: 0.1 });
    this.hiss(at, 0.12, 0.5, { from: 3600, to: 900, q: 0.5, send: 0.4 });
    this.run([3, 4, 5, 6, 7, 8].slice(0, 3 + r), at + 0.06, 0.075, 0.7 + r * 0.15, 0.12, { type: 'square', lp: [4200, 700], send: 0.4 });
    for (const s of [0, 2, 3]) this.tone(this.up(s), at + 0.06, 0.9 + r * 0.2, 0.05, { type: 'sawtooth', a: 0.02, hold: 0.1, lp: [2400, 400], det: [-8, 8], send: 0.4 });
    if (r > 1) this.cheer(at + 0.15, 1 + r * 0.3, 0.6);
  }
  /** The ones you didn't take. */
  burn(at = 0) {
    this.hiss(at, 0.95, 0.12, { from: 1800, to: 260, q: 0.5, a: 0.08, send: 0.25 });
    this.hiss(at, 1.0, 0.11, { from: 5200, to: 3200, q: 1.2, a: 0.1, claps: 46, send: 0.2 });
    this.tone(this.up(-1), at + 0.05, 0.8, 0.035, { to: this.up(-3), type: 'triangle', send: 0.4 });
  }
  /** Yours, on its way to your hand… */
  swish(at = 0) {
    this.hiss(at, 0.42, 0.24, { from: 5200, to: 700, q: 0.8, a: 0.12, send: 0.3 });
    this.tone(this.up(6), at, 0.5, 0.045, { to: this.up(3), send: 0.5 });
  }
  /** …and there it is. */
  land(at = 0) {
    this.tone(190, at, 0.12, 0.36, { to: 85 });
    this.hiss(at, 0.05, 0.3, { from: 2400, to: 1200, q: 0.7 });
    this.bell(this.up(6), at + 0.02, 0.09);
  }
  /** The card's own little sound: what its thing sounds like. */
  own(at = 0, prop = '') {
    (OWN[prop] ?? OWN.clover)(this, at);
  }
}

// ---------- 🧸 what the things sound like ----------
const tick = (s, t, f = 2400, v = 0.2) => s.hiss(t, 0.03, v, { from: f, q: 2.5, a: 0.001 });
const thump = (s, t, f = 90, v = 0.5) => s.tone(f, t, 0.22, v, { to: f * 0.5 });
const glass = (s, t, f = 2637, v = 0.12) => { s.tone(f, t, 0.6, v, { send: 0.5 }); s.tone(f * 2.32, t, 0.25, v * 0.4, { send: 0.5 }); };
const coin = (s, t, v = 0.09) => { s.tone(1976, t, 0.09, v, { type: 'square', lp: [6000, 3000] }); s.tone(2637, t + 0.07, 0.4, v, { type: 'square', lp: [6000, 2000], send: 0.4 }); };
const growl = (s, t, f, to, d, v) => { s.tone(f, t, d, v, { type: 'sawtooth', to, a: 0.08, hold: d * 0.3, lp: [f * 5, f * 2.5], q: 3, det: [-25, 0, 22] }); s.hiss(t, d, v * 0.5, { from: 500, to: 260, q: 1.2, a: 0.1 }); };
export const OWN = {
  clover: (s, t) => s.run([3, 5, 6, 8], t, 0.09, 0.7, 0.11, { type: 'triangle', send: 0.5 }),
  magnet: (s, t) => { s.tone(70, t, 0.3, 0.12, { type: 'sawtooth', to: 240, a: 0.25, lp: [400, 1400] }); tick(s, t + 0.33, 1800, 0.45); s.bell(620, t + 0.33, 0.1, { long: 0.4 }); },
  zero: (s, t) => { for (let k = 0; k < 7; k++) tick(s, t + 0.045 * k * (1 + k * 0.14), 2600, 0.24); s.bell(s.up(5), t + 0.62, 0.1); },
  tombstone: (s, t) => { s.bell(s.up(-1), t, 0.3, { long: 1.5 }); s.tone(s.up(4), t + 0.35, 0.9, 0.05, { a: 0.2, vib: 30, send: 0.7 }); },
  goldball: (s, t) => { s.hiss(t, 0.5, 0.16, { from: 900, to: 1800, q: 3, a: 0.2 }); s.bell(s.up(6), t + 0.42, 0.12); },
  hourglass: (s, t) => { s.hiss(t, 0.7, 0.13, { from: 5200, to: 7500, q: 1.4, a: 0.4 }); s.run([8, 7, 6, 5, 4, 3], t, 0.07, 0.25, 0.07, { type: 'triangle', send: 0.5 }); },
  flame: (s, t) => { s.hiss(t, 0.7, 0.34, { from: 260, to: 1300, q: 0.6, a: 0.12 }); s.hiss(t + 0.1, 0.8, 0.13, { from: 4200, q: 1.4, claps: 40 }); },
  present: (s, t) => { s.hiss(t, 0.22, 0.2, { from: 4200, to: 6800, q: 1, claps: 90 }); s.run([3, 4, 5, 6], t + 0.18, 0.07, 0.5, 0.11, { type: 'triangle', send: 0.5 }); },
  ember: (s, t) => { s.hiss(t, 0.8, 0.18, { from: 3400, to: 5200, q: 1.5, claps: 36 }); s.tone(s.up(6), t + 0.1, 0.9, 0.06, { a: 0.2, send: 0.7 }); },
  dragon: (s, t) => growl(s, t, 92, 58, 0.8, 0.22),
  egg: (s, t) => { for (const d of [0, 0.16, 0.24]) tick(s, t + d, 1500 + d * 4000, 0.4); s.tone(900, t + 0.42, 0.18, 0.1, { to: 1700, vib: 60 }); s.tone(1100, t + 0.62, 0.2, 0.09, { to: 2000, vib: 60 }); },
  heart: (s, t) => { thump(s, t, 70, 0.6); thump(s, t + 0.17, 60, 0.45); s.run([4, 5, 6], t + 0.32, 0.08, 0.6, 0.08, { type: 'triangle', send: 0.6 }); },
  sunglasses: (s, t) => { tick(s, t, 2100, 0.3); s.tone(s.up(3), t + 0.09, 0.7, 0.13, { type: 'sawtooth', to: s.up(2), lp: [2600, 300], q: 5 }); },
  scales: (s, t) => { s.bell(s.up(5), t, 0.1); s.bell(s.up(4), t + 0.22, 0.1); tick(s, t + 0.44, 1500, 0.3); },
  mirror: (s, t) => { s.tone(2093, t, 0.8, 0.07, { to: 4186, a: 0.05, send: 0.8 }); glass(s, t + 0.2, 3520, 0.08); },
  beer: (s, t) => { glass(s, t, 1480, 0.16); s.hiss(t + 0.1, 0.8, 0.12, { from: 7000, to: 4500, type: 'highpass', a: 0.05 }); },
  waterglass: (s, t) => { for (let k = 0; k < 4; k++) s.tone(420 + k * 140, t + k * 0.09, 0.09, 0.2, { to: 900 + k * 180 }); glass(s, t + 0.4, 2349, 0.08); },
  whiskey: (s, t) => { glass(s, t, 1760, 0.13); glass(s, t + 0.12, 2093, 0.09); s.tone(300, t + 0.25, 0.16, 0.2, { to: 560 }); },
  discoball: (s, t) => { for (let k = 0; k < 4; k++) { thump(s, t + k * 0.24, 110, 0.5); tick(s, t + 0.12 + k * 0.24, 8000, 0.2); s.tone(s.up([0, 3, 2, 3][k]) / 2, t + 0.12 + k * 0.24, 0.14, 0.16, { type: 'sawtooth', lp: [1600, 300], q: 6 }); } },
  spiral: (s, t) => { for (const [k, f] of [330, 440, 554].entries()) s.tone(f, t + k * 0.08, 0.9, 0.08, { to: f * 3, a: 0.15, vib: 70, send: 0.8, pan: k - 1 }); },
  pants: (s, t) => { s.tone(110, t, 0.5, 0.26, { type: 'triangle', to: 360, a: 0.02, vib: 90 }); s.hiss(t, 0.35, 0.14, { from: 700, to: 1800, q: 5 }); s.tone(560, t + 0.52, 0.1, 0.2, { to: 200 }); },
  bullhead: (s, t) => { growl(s, t, 118, 84, 0.65, 0.2); s.hiss(t + 0.75, 0.25, 0.22, { from: 900, to: 500, q: 0.8 }); },
  target: (s, t) => { s.hiss(t, 0.12, 0.16, { from: 1800, to: 5000, a: 0.08 }); thump(s, t + 0.17, 190, 0.6); tick(s, t + 0.17, 1200, 0.5); s.tone(96, t + 0.18, 0.4, 0.12, { type: 'triangle', vib: 160 }); },
  pongball: (s, t) => { [0, 0.24, 0.41, 0.53, 0.61, 0.66].forEach((d, k) => (s.tone(1250, t + d, 0.05, 0.2 - k * 0.02, { to: 900 }), tick(s, t + d, 2600, 0.2 - k * 0.02))); s.tone(300, t + 0.74, 0.12, 0.2, { to: 620 }); },
  goggles: (s, t) => { s.tone(500, t, 0.7, 0.07, { type: 'triangle', to: 5200, a: 0.1, hold: 0.1 }); s.tone(1760, t + 0.62, 0.06, 0.1, { type: 'square', lp: [5000, 3000] }); s.tone(1760, t + 0.74, 0.06, 0.1, { type: 'square', lp: [5000, 3000] }); },
  gloves: (s, t) => { s.hiss(t, 0.16, 0.24, { from: 500, to: 1900, q: 4 }); s.hiss(t + 0.24, 0.2, 0.24, { from: 700, to: 2600, q: 4 }); coin(s, t + 0.5); },
  scooter: (s, t) => { s.tone(62, t, 0.9, 0.24, { type: 'sawtooth', to: 260, a: 0.05, hold: 0.1, lp: [500, 2200], q: 2, det: [-12, 12] }); s.hiss(t + 0.5, 0.6, 0.26, { from: 500, to: 2400, a: 0.1 }); },
  haybale: (s, t) => { s.hiss(t, 0.4, 0.22, { from: 3000, to: 4400, q: 0.7, claps: 60 }); thump(s, t + 0.36, 85, 0.45); s.bell(s.up(6), t + 0.4, 0.06); },
  goatcape: (s, t) => { s.hiss(t, 0.25, 0.2, { from: 400, to: 1400, a: 0.08 }); s.tone(430, t + 0.2, 0.62, 0.16, { type: 'sawtooth', to: 350, a: 0.03, hold: 0.2, lp: [1500, 1000], q: 4, vib: 260 }); },
  television: (s, t) => { s.hiss(t, 0.14, 0.2, { from: 6000, type: 'highpass' }); s.run([3, 4, 5, 6], t + 0.14, 0.08, 0.3, 0.1, { type: 'square', lp: [3000, 900] }); s.cheer(t + 0.3, 0.9, 0.7); },
  umbrella: (s, t) => { s.hiss(t, 0.13, 0.4, { from: 300, to: 1500, q: 0.7, a: 0.04 }); for (let k = 0; k < 9; k++) s.tone(1500 + ((k * 577) % 1300), t + 0.22 + k * 0.07, 0.04, 0.06, { to: 900, send: 0.5 }); },
  lips: (s, t) => { s.hiss(t, 0.1, 0.12, { from: 2600, to: 5200, q: 3, a: 0.09 }); s.tone(700, t + 0.12, 0.05, 0.4, { to: 1900 }); s.run([5, 6, 7], t + 0.25, 0.09, 0.6, 0.07, { send: 0.7 }); },
  cookie: (s, t) => { for (const d of [0, 0.19, 0.34]) s.hiss(t + d, 0.1, 0.34, { from: 1700, to: 900, q: 0.9, claps: 130 }); s.bell(s.up(4), t + 0.52, 0.06); },
  iou: (s, t) => { for (let k = 0; k < 6; k++) s.hiss(t + k * 0.08, 0.07, 0.2, { from: k % 2 ? 3200 : 4500, to: k % 2 ? 4500 : 3200, q: 3, a: 0.02 }); coin(s, t + 0.56); },
  velvetrope: (s, t) => { tick(s, t, 1600, 0.4); s.bell(980, t + 0.02, 0.09, { long: 0.5 }); s.run([0, 2, 3], t + 0.2, 0.12, 0.5, 0.14, { type: 'sawtooth', lp: [1500, 400], det: [-7, 7] }); },
  wallet: (s, t) => { s.hiss(t, 0.16, 0.2, { from: 900, to: 500, q: 1.5, claps: 90 }); for (let k = 0; k < 6; k++) s.hiss(t + 0.2 + k * 0.055, 0.045, 0.2, { from: 3600, q: 1.4 }); coin(s, t + 0.55, 0.1); },
  taxi: (s, t) => { for (const d of [0, 0.2]) for (const f of [415, 523]) s.tone(f, t + d, 0.1, 0.12, { type: 'square', hold: 0.06, a: 0.01, lp: [2400, 1500] }); s.hiss(t + 0.42, 0.5, 0.18, { from: 900, to: 400, a: 0.1 }); },
  gradcap: (s, t) => { s.run([0, 2, 3, 5, 6], t, 0.1, 0.5, 0.11, { type: 'sawtooth', lp: [2600, 700], det: [-6, 6], send: 0.5 }); s.hiss(t + 0.45, 0.3, 0.14, { from: 600, to: 2400, a: 0.1 }); },
  stampcard: (s, t) => { thump(s, t, 120, 0.7); s.hiss(t, 0.07, 0.4, { from: 1100, q: 0.8 }); thump(s, t + 0.3, 120, 0.7); s.hiss(t + 0.3, 0.07, 0.4, { from: 1100, q: 0.8 }); coin(s, t + 0.52); },
  cashcage: (s, t) => { for (const d of [0, 0.09, 0.2]) s.bell(720 + d * 900, t + d, 0.09, { long: 0.4 }); s.bell(s.up(6), t + 0.4, 0.14); coin(s, t + 0.44); },
  crown: (s, t) => { for (const k of [0, 1, 2, 3]) s.tone(s.up(k), t, 0.9, 0.06, { type: 'sawtooth', a: 0.12, hold: 0.3, lp: [700, 2400], det: [-9, 9], vib: 12, send: 0.7 }); s.run([6, 7, 8, 9], t + 0.25, 0.08, 0.6, 0.06, { send: 0.7 }); },
  sneaker: (s, t) => { for (let k = 0; k < 4; k++) (s.tone(s.up([3, 4, 6, 5][k]), t + k * 0.15, 0.13, 0.11, { type: 'square', lp: [3200, 1200] }), s.hiss(t + k * 0.15, 0.09, 0.12, { from: 2200, to: 3800, q: 5 })); },
  boxingglove: (s, t) => { for (const d of [0, 0.17]) (thump(s, t + d, 130, 0.65), s.hiss(t + d, 0.07, 0.4, { from: 900, q: 0.7 })); s.bell(1046, t + 0.42, 0.13); s.bell(1046, t + 0.58, 0.13); },
  goldgun: (s, t) => { tick(s, t, 1700, 0.5); tick(s, t + 0.13, 2600, 0.55); for (let k = 0; k < 6; k++) tick(s, t + 0.3 + k * 0.045, 3400, 0.22); s.bell(s.up(6), t + 0.62, 0.09); },
  tornado: (s, t) => { s.hiss(t, 1.2, 0.36, { from: 240, to: 900, q: 2.5, a: 0.5 }); s.tone(180, t, 1.1, 0.07, { to: 420, a: 0.5, vib: 90 }); tick(s, t + 0.7, 1400, 0.3); },
  sharkfin: (s, t) => { for (const [d, f] of [[0, 82.4], [0.26, 87.3], [0.46, 82.4], [0.6, 87.3], [0.72, 82.4]]) s.tone(f, t + d, 0.16, 0.24, { type: 'sawtooth', lp: [900, 260], det: [-6, 6] }); s.hiss(t + 0.85, 0.4, 0.18, { from: 700, to: 1800, a: 0.05 }); },
};

// ---------- 📼 the whole show, onto tape ----------
/**
 * Play it into an offline context: the show, a look at each card, a choice, and what it's like after.
 * Returns { secs, ready, pick } (when you could choose, when you did). cards: [{ rarity, prop }].
 */
export function record({ ctx, noise, cards, key = {}, calm = false, pick = cards.length - 1 }) {
  const s = new Score({ ctx, out: ctx.destination, noise });
  s.setKey(key);
  s.room();
  const p = plan(cards.map((c) => c.rarity), { calm });
  for (const c of p.cues) s[c.do](c.t, ...c.args);
  s.glint(p.ready + 0.1, 0);
  cards.forEach((_, i) => s.hover(p.ready + 0.15 + i * 0.3, i));
  const at = p.ready + 1.3;
  s.choose(at, cards[pick].rarity);
  s.burn(at + 0.1);
  s.swish(at + 0.62);
  s.land(at + 1.05);
  s.own(at + 1.35, cards[pick].prop);
  return { plan: p, ready: p.ready, pick: at, secs: at + 2.8 };
}
/** How loud a recording gets, and its quietest and loudest tenth of a second. */
export function loudness(channels, rate) {
  let peak = 0;
  const win = Math.floor(rate / 10), rms = [];
  const n = channels[0].length;
  for (let i = 0; i + win <= n; i += win) {
    let sum = 0;
    for (const d of channels) for (let k = i; k < i + win; k++) (sum += d[k] * d[k]), (peak = max(peak, Math.abs(d[k])));
    rms.push(Math.sqrt(sum / win / channels.length));
  }
  return { peak, rms };
}
