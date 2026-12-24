// 🎼 The songbook: every tune the casino's band (music.js) knows, and which one goes where. All of it
// original, written down as text: no audio files, and nothing in here makes a sound by itself.
// The house style: grooves you could dance to, riffs that come round, hooks you can hum. Plain chords,
// no walking bass, no noodling: it's a casino floor, not a jazz club (check-music.mjs keeps it that way).
// Just data and sums (no WebAudio), so scripts/check-music.mjs can read every bar of it.
//
// A tune is its chords (one chorus of them), how many choruses, and the players (parts):
//   chords   'Am | F | C,G'  a bar each; a comma splits the bar in two
//   div      steps to a beat (2 eighths, 3 triplets, 4 sixteenths); every pattern counts in these
//   swing    where the off-beat falls in its pair (0.5 straight, 0.55 a light shuffle)
//   parts    { do, i: instrument, v: how loud, on: [chorus, chorus…] 1 plays / 0 sits out,
//              every, at: only in bar `at` of every `every` bars, … }
//     drums  p: { drum: '9..5' } a step each, 1-9 how hard
//     bass   p: 'R..5..8.' the chord's Root, 3rd, 5th, 7th or octave (8), held till the next one ('-' stops it)
//     comp   p: 'x..X' the chord: x short, X held till the next one
//     pad    the chord, held as long as it lasts
//     arp    p: '0213' the chord's notes, one at a time (from the bottom)
//     line   n: 'c5.2 e5 -.3 | …' the tune itself: note.steps, - is a rest, bars add up
//     bells  n: [midi…] a run of them on the first beat, `gap` seconds apart

// ---------- 🎹 chords ----------
const PC = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };
export function noteOf(s) {
  const m = /^([a-g])([b#]?)(\d)$/.exec(s);
  if (!m) throw new Error(`🎼 not a note: ${s}`);
  return 12 * (+m[3] + 1) + PC[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
}
// what the chords' players play (the bass has the root), and the 3rd, 5th and 7th for the bass
const KINDS = {
  '': { v: [0, 4, 7], b: [4, 7, 10] },
  5: { v: [0, 7], b: [7, 7, 12] }, // (a power chord: no third, all attitude)
  sus4: { v: [0, 5, 7], b: [5, 7, 10] },
  7: { v: [4, 7, 10, 14], b: [4, 7, 10] },
  9: { v: [4, 7, 10, 14], b: [4, 7, 10] },
  maj7: { v: [4, 7, 11, 14], b: [4, 7, 11] },
  m: { v: [0, 3, 7], b: [3, 7, 10] },
  m7: { v: [0, 3, 7, 10], b: [3, 7, 10] },
  m9: { v: [3, 7, 10, 14], b: [3, 7, 10] },
};
const HAND = 53; // the chords sit in the octave up from here: the voices lead themselves
const known = new Map();
/** 'Bbmaj7' → { root (midi, for the bass), third, fifth, seventh (up from it), voicing: [midi…] } */
export function chord(name) {
  if (known.has(name)) return known.get(name);
  const m = /^([A-G])([b#]?)(.*)$/.exec(name);
  const kind = m && KINDS[m[3]];
  if (!kind) throw new Error(`🎼 not a chord: ${name}`);
  const pc = (PC[m[1].toLowerCase()] + (m[2] === '#' ? 1 : m[2] === 'b' ? 11 : 0)) % 12;
  const root = pc < 4 ? 36 + pc : 24 + pc; // (E1 to Eb2: a bass guitar's bottom octave)
  const c = {
    name,
    root,
    third: kind.b[0],
    fifth: kind.b[1],
    seventh: kind.b[2],
    voicing: [...new Set(kind.v.map((iv) => HAND + ((((pc + iv - HAND) % 12) + 12) % 12)))].sort((a, b) => a - b),
  };
  known.set(name, c);
  return c;
}

// ---------- 📄 off the page ----------
/** A tune, ready to play: its chords looked up and its lines cut into beats. Done once a tune. */
export function compile(tune) {
  if (tune.bars) return tune;
  tune.beats ??= 4;
  tune.swing ??= 0.5;
  tune.choruses ??= 1;
  const bars = tune.chords.split('|').map((b) => b.trim().split(',').map((c) => chord(c.trim())));
  for (const p of tune.parts) {
    // (the bar lines in a pattern are only there to read it by)
    if (typeof p.p === 'string') p.p = p.p.replace(/[ |]/g, '');
    if (p.do !== 'line' || p.slots) continue;
    // slots[beat of the line] = [step in the beat, midi, steps long, …]
    const steps = tune.beats * tune.div;
    const lines = p.n.split('|');
    p.slots = Array.from({ length: lines.length * tune.beats }, () => []);
    lines.forEach((l, bar) => {
      let at = 0;
      for (const tok of l.trim().split(/\s+/)) {
        const [n, len = '1'] = tok.split('.');
        if (n !== '-') p.slots[bar * tune.beats + Math.floor(at / tune.div)].push(at % tune.div, noteOf(n) + (p.up ?? 0), +len);
        at += +len;
      }
      if (at !== steps) throw new Error(`🎼 ${tune.name}, bar ${bar + 1} of a line: ${at} steps, not ${steps}`);
    });
  }
  tune.bars = bars; // (last: it's what says it's done)
  return tune;
}
/** Where a step falls, in beats from the top of the bar (swing and all). */
export function stepAt(tune, step) {
  const { div, swing } = tune;
  const r = step % div;
  const beat = (step - r) / div;
  if (div === 2) return beat + (r ? swing : 0);
  if (div === 4) return beat + (r >> 1) * 0.5 + (r & 1 ? swing * 0.5 : 0);
  return beat + r / div;
}

// ---------- 🥁 grooves a few tunes share ----------
const FLOOR = { kick: '7...7...7...7...', clap: '....5.......5...', open: '..4...4...4...4.', shaker: '3121312131213121' }; // four on it
const BUILD = { snare: '........3.4.5566' };

// "Chandelier", one of the hall's (level P2 has it too, from underneath)
const CHANDELIER = 'Em | C | G | D | Em | C | G | Dsus4 | C | D | Em | Em | C | D | G | Dsus4,D';
const CHANDELIER_BASS = '..R...R...R...R.';
const TWOSTEP_A = 'G | C | G | D7 | G | C | G,D7 | G';
const TWOSTEP = 'b4.2 d5.2 g5.2 d5.2 e5 d5 b4.2 d5.4 | c5.2 e5.2 g5.2 e5.2 a5 g5 e5.2 c5.4 | ';
const TWOSTEP_TUNE = TWOSTEP + 'b4.2 d5.2 g5.2 b5.2 a5 g5 e5.2 d5.4 | f#5.2 e5.2 d5.2 c5.2 a4.4 -.4 | ' + TWOSTEP + 'b5.2 g5.2 d5.2 g5.2 a5.2 f#5.2 d5.2 f#5.2 | g5.4 d5.2 b4.2 g4.4 -.4';
const PHOTO = 'f#5.2 a5.2 d6.2 a5.2 b5.2 a5.2 f#5.4 | f#5.2 a5.2 d6.2 a5.2 b5.4 a5.4 | b5.2 d6.2 b5.2 g5.2 d5.4 g5.4 | ';
const PHOTO_TUNE = PHOTO + 'f#5.4 e5.2 f#5.2 a5.8 | f#5.2 a5.2 d6.2 a5.2 b5.2 a5.2 f#5.4 | b5.2 a5.2 f#5.2 d5.2 b4.4 d5.4 | c#5.2 e5.2 a5.2 e5.2 g5.4 e5.4 | e5.8 -.8 | '
  + PHOTO + 'a5.4 f#5.2 e5.2 d5.8 | b5.4 a5.2 g5.2 b5.4 d6.4 | c#6.4 b5.2 a5.2 g5.4 e5.4 | d5.2 f#5.2 a5.2 f#5.2 d6.8 | d6.4 -.12';
const WALTZ = 'b4.2 d5.2 g5.2 | g5.3 f#5 e5.2 | e5.2 g5.2 e5.2 | f#5.4 -.2 | d5.2 f#5.2 b5.2 | b5.3 a5 g5.2 | e5.2 g5.2 c6.2 | a5.6 | b5.4 g5.2 | d5.3 e5 g5.2 | e5.4 g5.2 | eb5.4 d5.2 | d5.2 b4.2 g5.2 | g5.2 e5.2 b4.2 | c5.2 e5.2 g5.2 | d5.4 -.2';

export const TUNES = {
  // ---------- 🎡 the hall: a glamorous floor that never closes, three tunes long ----------
  golden: {
    name: 'Golden Hour, No Windows', // deep house: off-beat keys, a bass that leaves gaps, a hook that takes its time
    bpm: 112, div: 4, swing: 0.55, choruses: 4,
    chords: 'Gm | Gm | Eb | F | Gm | Gm | Eb | F | Cm | Cm | Gm | Gm | Eb | F | Gm | F',
    parts: [
      { do: 'drums', p: { kick: '7...7...7...7...', rim: '....6..3....6...', hat: '..4...4...4..24.', shaker: '2.212.212.212.21' } },
      { do: 'drums', p: { tom: '..........4..5.6' }, every: 8, at: 7 },
      { do: 'bass', i: 'round', p: 'R..R......8.R... | R..R....5.8.....', v: 1, gate: 0.6 },
      { do: 'comp', i: 'keys', p: '...x..x.....x... | ...x..x...x.....', v: 0.55, len: 1.8 },
      { do: 'pad', i: 'warm', v: 0.55 },
      { do: 'arp', i: 'pluck', p: '................ | ........2.1.0...', up: 12, v: 0.7, on: [0, 1, 1, 1] },
      {
        do: 'line', i: 'hook', v: 0.85, on: [1, 0, 1, 0],
        n: '-.2 d5.2 f5.2 g5.6 -.4 | -.2 f5.2 d5.4 -.2 c5.2 d5.4 | bb4.10 -.6 | -.8 a4.2 c5.2 f5.4 | -.2 d5.2 f5.2 g5.6 -.4 | -.2 bb5.4 a5.2 g5.4 d5.4 | eb5.10 -.6 | c5.8 -.8 | '
          + 'g5.6 eb5.2 c5.8 | -.4 eb5.4 f5.4 g5.4 | d5.12 -.4 | -.16 | bb5.6 g5.2 eb5.8 | a5.6 f5.2 c5.8 | d5.4 bb4.4 g4.8 | -.16',
      },
    ],
  },
  valet: {
    name: 'Midnight Valet', // slower, on a broken beat: a low guitar figure, the tune on electric piano
    bpm: 106, div: 4, swing: 0.56, choruses: 4,
    chords: 'Bm | Bm | A | G | Bm | Bm | A | G | Em | Em | Bm | Bm | G | A | Bm | Bm',
    parts: [
      { do: 'drums', p: { kick: '8.....5...7.....', snare: '....6.......6..2', hat: '4.2.4.2.4.2.4.22', rim: '...3..3...3.....' } },
      { do: 'drums', p: { tom: '........4..5..6.' }, every: 8, at: 7 },
      { do: 'bass', i: 'ebass', p: 'R..8..R...5.R... | R..8..R.5.8.....', v: 1, gate: 0.7 },
      { do: 'arp', i: 'twang', p: '0.2.1..2..0.1...', v: 0.7 },
      { do: 'pad', i: 'warm', v: 0.55 },
      { do: 'comp', i: 'clean', p: '....x.......x...', v: 0.5, on: [0, 1, 1, 1] },
      {
        do: 'line', i: 'keys', v: 1, on: [1, 0, 1, 0],
        n: 'f#5.4 -.2 d5.2 b4.4 -.4 | -.4 b4.2 d5.2 f#5.4 e5.4 | e5.6 c#5.6 -.4 | d5.8 -.4 b4.4 | f#5.4 -.2 d5.2 b4.4 -.4 | -.4 d5.2 f#5.2 b5.4 a5.4 | a5.6 e5.6 -.4 | g5.4 f#5.4 d5.4 -.4 | '
          + 'g5.6 e5.6 b4.4 | -.4 e5.4 f#5.4 g5.4 | f#5.12 -.4 | -.8 d5.4 f#5.4 | b5.6 g5.6 d5.4 | a5.6 e5.6 c#5.4 | b4.12 -.4 | -.16',
      },
    ],
  },
  carpet: {
    name: 'Neon Carpet', // light funk: the bass does the talking, the electric piano agrees
    bpm: 108, div: 4, swing: 0.56, choruses: 4,
    chords: 'Dm | Dm | Bb | C | Dm | Dm | Bb | C | Bb | C | Dm | F | Bb | C | Dm | C',
    parts: [
      { do: 'drums', p: { kick: '7...7...7...7...', snare: '....5.......5...', hat: '4.3.4.324.3.4.32', tamb: '..3...3...3...3.' } },
      { do: 'drums', p: BUILD, every: 8, at: 7 },
      { do: 'bass', i: 'ebass', p: 'R..R..8.R..5.5.8', v: 0.95, gate: 0.7 },
      { do: 'comp', i: 'keys', p: 'x..x......x..x.. | x..x......x.....', v: 0.5, len: 1.5 },
      { do: 'comp', i: 'clean', p: '......x.x.....x.', v: 0.5, on: [0, 1, 1, 1] },
      { do: 'pad', i: 'warm', v: 0.4, on: [0, 1, 1, 1] },
      {
        do: 'line', i: 'hook', v: 0.85, on: [1, 0, 1, 1],
        n: 'a4.2 d5.2 -.2 f5.2 e5.2 d5.2 -.4 | -.8 d5.2 e5.2 f5.4 | f5.2 d5.2 -.2 bb4.2 d5.4 -.4 | e5.6 d5.2 c5.4 -.4 | a4.2 d5.2 -.2 f5.2 e5.2 d5.2 -.4 | -.8 d5.2 e5.2 f5.4 | g5.2 f5.2 -.2 d5.2 f5.4 -.4 | g5.6 e5.2 c5.4 -.4 | '
          + 'f5.8 d5.4 f5.4 | g5.8 e5.8 | a5.6 g5.2 f5.8 | -.4 c5.4 f5.4 a5.4 | bb5.6 a5.2 f5.8 | g5.6 a5.2 g5.8 | f5.4 e5.4 d5.8 | e5.8 -.8',
      },
    ],
  },
  chandelier: {
    name: 'Chandelier', // lounge house: big slow chords, a plucked riff, champagne with the ice melting
    bpm: 116, div: 4, choruses: 4,
    chords: CHANDELIER,
    parts: [
      { do: 'drums', p: FLOOR },
      { do: 'drums', p: BUILD, every: 16, at: 15 },
      { do: 'bass', i: 'round', p: CHANDELIER_BASS, v: 1.15, gate: 0.9 },
      { do: 'pad', i: 'warm', v: 0.7 },
      { do: 'arp', i: 'pluck', p: '0.2..1.2.0.2.1.. | 0.2..1.2.0.2.2..', up: 12, v: 0.7 },
      { do: 'comp', i: 'keys', p: '..X...-...X...-.', v: 0.5, on: [0, 1, 1, 0] },
      {
        do: 'line', i: 'hook', v: 0.8, on: [1, 0, 1, 0],
        n: 'b4.4 e5.4 g5.6 f#5.2 | e5.12 -.4 | b4.4 d5.4 g5.6 f#5.2 | f#5.6 e5.2 d5.4 -.4 | b4.4 e5.4 g5.6 f#5.2 | e5.6 d5.2 e5.4 g5.4 | d5.12 -.4 | -.16 | '
          + 'g5.6 e5.2 c5.4 e5.4 | f#5.6 d5.2 a4.4 d5.4 | g5.6 f#5.2 e5.8 | -.4 e5.4 f#5.4 g5.4 | g5.6 e5.2 c5.4 e5.4 | a5.6 f#5.2 d5.8 | g5.12 -.4 | -.8 d5.4 f#5.4',
      },
    ],
  },
  // ---------- 🍾 what they dance to at a bottle party (vip.js, SETLIST): each keeps one tempo, exactly ----------
  rocket: {
    name: 'Bottle Rocket', // funky house: the bass line's the star, the hook only shouts back at it
    bpm: 124, div: 4, swing: 0.54, choruses: 2,
    chords: 'Em | Em | G | A | Em | Em | G | A | C | C | Em | Em | C | D | Em | D',
    parts: [
      { do: 'drums', p: { kick: '9...9...9...9...', clap: '....7.......7...', open: '..5...5...5...5.', shaker: '4243424342434243' } },
      { do: 'drums', p: BUILD, every: 8, at: 7 },
      { do: 'bass', i: 'round', p: 'R.RR..8..R.5..8.', v: 1.25, gate: 0.65 },
      { do: 'comp', i: 'keys', p: 'x..x..x.......x. | x..x..x...x.x...', v: 0.65, len: 1.3 },
      { do: 'comp', i: 'clean', p: '..x...x.x.x...x.', v: 0.5, on: [0, 1] },
      { do: 'pad', i: 'warm', v: 0.45 },
      {
        do: 'line', i: 'hook', v: 0.95,
        n: 'e5.2 e5.2 -.4 g5.2 e5.2 -.4 | -.8 b5.2 a5.2 g5.4 | g5.2 g5.2 -.4 b5.2 g5.2 -.4 | -.8 a5.2 g5.2 e5.4 | e5.2 e5.2 -.4 g5.2 e5.2 -.4 | -.8 b5.2 d6.2 b5.4 | d6.4 b5.4 g5.8 | a5.4 c#6.4 e6.4 -.4 | '
          + 'e6.6 d6.2 c6.8 | -.4 g5.4 c6.4 e6.4 | d6.6 b5.2 g5.8 | -.16 | e6.6 d6.2 c6.8 | d6.6 a5.2 f#5.8 | e5.2 e5.2 -.4 g5.2 e5.2 -.4 | -.16',
      },
    ],
  },
  goldrope: {
    name: 'Gold Rope', // late-night club: a bass that rolls under the kick, drums, one short plucked riff
    bpm: 120, div: 4, choruses: 2,
    chords: 'Cm | Cm | Cm | Bb | Cm | Cm | Cm | Bb | Ab | Bb | Cm | Cm | Ab | Bb | Gm | Gm',
    parts: [
      { do: 'drums', p: { kick: '9...9...9...9...', clap: '....6.......6...', open: '..5...5...5...5.', rim: '...5..5...5..5..' } },
      { do: 'drums', p: { tom: '......4.......45......4...4.4.56' } },
      { do: 'bass', i: 'synth', p: '.RRR.RRR.RR8.RR5', v: 1 },
      { do: 'pad', i: 'warm', v: 0.6 },
      { do: 'comp', i: 'keys', p: '..x.......x..... | ..x.......x..x..', v: 0.75, len: 1.6, on: [0, 1] },
      {
        do: 'line', i: 'koto', v: 1.15,
        n: 'c5 -.2 c5 -.2 eb5.2 -.2 f5.2 eb5.2 c5.2 | g5.3 f5 eb5.4 -.8 | c5 -.2 c5 -.2 eb5.2 -.2 f5.2 eb5.2 c5.2 | d5.3 c5 bb4.4 -.8 | c5 -.2 c5 -.2 eb5.2 -.2 f5.2 eb5.2 c5.2 | g5.3 f5 g5.4 bb5.4 -.4 | c5 -.2 c5 -.2 eb5.2 -.2 f5.2 eb5.2 c5.2 | bb4.4 d5.4 f5.4 -.4 | '
          + 'c6.8 ab5.8 | bb5.8 f5.8 | g5.12 -.4 | -.8 eb5.4 g5.4 | c6.8 eb6.8 | d6.8 bb5.8 | g5.12 -.4 | -.16',
      },
    ],
  },
  dragon: {
    name: 'Dragon Disco', // four on the floor, a pentatonic hook, a gong
    bpm: 126, div: 4, choruses: 2,
    chords: 'Am | F | G | Am | Am | F | E7 | E7 | Am | F | G | Am | Am | F | E7 | E7',
    parts: [
      { do: 'drums', p: { kick: '8...8...8...8...', clap: '....8.......8...', open: '..5...5...5...5.', hat: '.2.2.2.2.2.2.2.2' } },
      { do: 'drums', p: { gong: '9...............' }, every: 8, at: 0 },
      { do: 'drums', p: { tom: '........5.5.7.77' }, every: 8, at: 7 },
      { do: 'bass', i: 'synth', p: 'R.8.R.8.R.8.R.8.', v: 0.75 },
      { do: 'arp', i: 'pluck', p: '0121', up: 12, v: 0.4 },
      { do: 'comp', i: 'section', p: 'X.....-.........', v: 0.4 },
      {
        do: 'line', i: 'koto', v: 0.9, on: [1, 0],
        n: '-.16 | -.16 | -.16 | -.16 | -.16 | -.16 | -.16 | -.16 | e5.2 g5.2 a5.4 g5.2 e5.2 d5.4 | c5.2 d5.2 e5.6 a4.4 -.2 | d5.2 e5.2 g5.2 a5.2 c6.6 a5.2 | g5.4 e5.4 d5.2 c5.2 a4.4 | '
          + 'e5.2 g5.2 a5.4 g5.2 e5.2 d5.4 | c5.2 d5.2 e5.6 a4.4 -.2 | e5.2 g#5.2 b5.4 a5.2 g#5.2 e5.4 | e5.2 d5.2 b4.4 g#4.4 -.4',
      },
      {
        do: 'line', i: 'hook', v: 1, on: [0, 1],
        n: '-.16 | -.16 | -.16 | -.16 | a4.4 c5.4 e5.6 d5.2 | c5.8 a4.8 | b4.4 d5.4 e5.8 | g#4.8 b4.8 | e5.2 g5.2 a5.4 g5.2 e5.2 d5.4 | c5.2 d5.2 e5.6 a4.4 -.2 | d5.2 e5.2 g5.2 a5.2 c6.6 a5.2 | g5.4 e5.4 d5.2 c5.2 a4.4 | '
          + 'e5.2 g5.2 a5.4 g5.2 e5.2 d5.4 | c5.2 d5.2 e5.6 a4.4 -.2 | e5.2 g#5.2 b5.4 a5.2 g#5.2 e5.4 | e5.2 d5.2 b4.4 g#4.4 -.4',
      },
      { do: 'bells', i: 'celesta', n: [88, 91, 93, 96, 100], gap: 0.05, v: 0.45, every: 8, at: 0 },
    ],
  },
  palmtree: {
    name: 'Palm Tree Money', // reggaeton: that beat, a nylon guitar, and a flute on its holidays
    bpm: 98, div: 4, choruses: 2,
    chords: 'Bm | G | D | A | Bm | G | D | A | G | A | Bm | Bm | G | A | Bm | F#',
    parts: [
      { do: 'drums', p: { kick: '9...9...9...9...', snare: '...7..7....7..7.', shaker: '3.4.3.4.3.4.3.4.', bongo: '..............45' } },
      { do: 'drums', p: { tom: '............5.67' }, every: 8, at: 7 },
      { do: 'bass', i: 'sub', p: 'R.....R.R...5...', v: 1.2, gate: 0.8 },
      { do: 'comp', i: 'nylon', p: 'x..x..x.x..x..x.', v: 0.6, len: 1.4 },
      { do: 'pad', i: 'warm', v: 0.4 },
      {
        do: 'line', i: 'flute', v: 1,
        n: 'f#5.3 e5.3 d5.2 b4.4 -.4 | d5.3 e5.3 d5.2 b4.4 -.4 | f#5.3 g5.3 a5.2 f#5.4 d5.4 | e5.6 c#5.2 a4.4 -.4 | f#5.3 e5.3 d5.2 b4.4 d5.4 | g5.3 f#5.3 d5.2 b4.4 -.4 | a5.3 f#5.3 d5.2 f#5.4 e5.4 | e5.12 -.4 | '
          + 'b5.6 a5.2 g5.4 d5.4 | a5.6 g5.2 e5.4 c#5.4 | f#5.3 f#5.3 d5.2 b4.4 -.4 | -.8 f#5.4 a5.4 | b5.6 a5.2 g5.4 b5.4 | c#6.6 b5.2 a5.4 e5.4 | f#5.8 b5.8 | bb5.4 f#5.4 c#5.4 -.4',
      },
    ],
  },
  heavy: {
    name: 'Heavy Is the Ice', // hip-hop: a bass you feel in the sofa, a music box, and horns that know what you spent
    bpm: 88, div: 4, choruses: 3,
    chords: 'Dm | Dm | Bb | A | Dm | Dm | Bb | A',
    parts: [
      { do: 'drums', p: { kick: '9.....8...9.....', clap: '....8.......8...', hat: '5.3.5.335.3.5355' } },
      { do: 'drums', p: { gong: '7...............' }, every: 8, at: 0 },
      { do: 'bass', i: 'sub', p: 'R.....R...R.8...', v: 1.35 },
      { do: 'arp', i: 'celesta', p: '2.1.0.1.2.1.0.1.', up: 12, v: 0.55 },
      { do: 'pad', i: 'choir', v: 0.5 },
      {
        do: 'line', i: 'bugle', v: 0.75, on: [0, 1, 1],
        n: 'd5.4 -.2 d5.2 f5.4 e5.4 | d5.4 a4.8 -.4 | bb4.4 -.2 bb4.2 d5.4 f5.4 | e5.8 c#5.4 -.4 | d5.4 -.2 d5.2 f5.4 g5.4 | a5.8 f5.4 -.4 | d6.4 -.2 bb5.2 f5.4 d5.4 | e5.4 g5.4 c#5.4 -.4',
      },
    ],
  },
  hoedown: {
    name: 'Hold My Bottle', // a barn dance, on a sofa that cost more than the barn
    bpm: 122, div: 4, choruses: 2,
    chords: 'G | G | C | G | G | G | D | D | C | C | G | G | D | C | G | G',
    parts: [
      { do: 'drums', p: { kick: '9...9...9...9...', clap: '....8.......8...', tamb: '..4...4...4...4.' } },
      { do: 'drums', p: { snare: '........4.4.6677' }, every: 8, at: 7 },
      { do: 'bass', i: 'ebass', p: 'R...5...R...5...', v: 1 },
      { do: 'arp', i: 'banjo', p: '0121', up: 12, v: 0.55 },
      { do: 'comp', i: 'honky', p: '....x.......x...', v: 0.6 },
      {
        do: 'line', i: 'fiddle', v: 0.8,
        n: 'd5.2 e5.2 g5.4 g5.2 a5.2 b5.4 | b5.2 a5.2 g5.4 e5.4 d5.4 | e5.2 g5.2 c6.4 c6.2 b5.2 a5.4 | g5.8 d5.4 -.4 | d5.2 e5.2 g5.4 g5.2 a5.2 b5.4 | d6.4 b5.4 g5.4 b5.4 | a5.2 b5.2 a5.4 f#5.4 d5.4 | a5.12 -.4 | '
          + 'c6.4 c6.2 b5.2 a5.4 g5.4 | e5.4 g5.4 c6.4 -.4 | b5.4 b5.2 a5.2 g5.4 d5.4 | g5.4 b5.4 d6.4 -.4 | d6.2 c6.2 a5.4 f#5.2 g5.2 a5.4 | c6.2 b5.2 g5.4 e5.4 g5.4 | b5.2 a5.2 g5.4 g5.8 | -.16',
      },
    ],
  },
  overdraft: {
    name: 'Miami Overdraft', // 1985: sunglasses indoors, a bass that never stops, a lead with shoulder pads
    bpm: 112, div: 4, choruses: 2,
    chords: 'Em | C | G | D | Em | C | G | D | C | D | Em | Em | C | D | G | B',
    parts: [
      { do: 'drums', p: { kick: '9.......9.......', snare: '....9.......9...', hat: '3.4.3.4.3.4.3.4.' } },
      { do: 'drums', p: { tom: '........6.6.7788' }, every: 8, at: 7 },
      { do: 'bass', i: 'synth', p: 'RRRRRRRRRRRR8R8R', v: 0.75, gate: 0.6 },
      { do: 'arp', i: 'pluck', p: '0213', up: 12, v: 0.5 },
      { do: 'pad', i: 'strings', v: 0.7 },
      {
        do: 'line', i: 'lead', v: 0.75,
        n: 'b5.6 a5.2 g5.4 e5.4 | g5.6 f#5.2 e5.8 | d5.4 g5.4 b5.4 a5.4 | a5.12 -.4 | b5.6 a5.2 g5.4 b5.4 | c6.6 b5.2 g5.8 | d6.4 b5.4 g5.4 b5.4 | a5.12 -.4 | '
          + 'e6.6 d6.2 c6.4 g5.4 | f#6.6 e6.2 d6.4 a5.4 | g6.4 e6.4 b5.8 | -.8 e5.4 g5.4 | c6.4 b5.4 g5.4 e5.4 | d6.4 c6.4 a5.4 f#5.4 | b5.8 d6.8 | eb6.8 f#5.4 -.4',
      },
    ],
  },
  boris: {
    name: "Cousin Boris's Wedding", // accordion, faster every year; everybody's uncle is on the table
    bpm: 128, div: 4, choruses: 2,
    chords: 'Am | Am | E7 | E7 | E7 | E7 | Am | Am | Dm | Dm | Am | Am | E7 | E7 | Am | Am',
    parts: [
      { do: 'drums', p: { kick: '9...9...9...9...', snare: '..5...5...5...5.', tamb: '....5.......5...' } },
      { do: 'drums', p: { crash: '7...............' }, every: 8, at: 0 },
      { do: 'bass', i: 'upright', p: 'R...5...R...5...', v: 1.1 },
      { do: 'comp', i: 'honky', p: '..x...x...x...x.', v: 0.5 },
      {
        do: 'line', i: 'accordion', v: 1.1,
        n: 'a4.2 b4.2 c5.2 d5.2 e5.4 e5.4 | f5.2 e5.2 d5.2 c5.2 e5.4 -.4 | e5.2 d5.2 c5.2 b4.2 d5.4 d5.4 | b4.2 c5.2 d5.2 b4.2 g#4.4 -.4 | g#4.2 a4.2 b4.2 c5.2 d5.4 d5.4 | e5.2 d5.2 c5.2 b4.2 d5.4 -.4 | c5.2 b4.2 a4.2 b4.2 c5.4 e5.4 | a4.8 -.8 | '
          + 'a5.4 f5.2 d5.2 a5.4 f5.4 | g5.2 f5.2 e5.2 d5.2 f5.4 -.4 | e5.4 c5.2 a4.2 e5.4 c5.4 | d5.2 c5.2 b4.2 a4.2 c5.4 -.4 | b4.2 c5.2 d5.2 e5.2 f5.4 e5.4 | d5.2 c5.2 b4.2 g#4.2 b4.4 d5.4 | c5.4 a4.4 e5.4 a5.4 | a5.8 -.8',
      },
      { do: 'line', i: 'bugle', v: 0.4, on: [0, 1], n: 'a5.8 e5.8 | -.16 | g#5.8 e5.8 | -.16 | b5.8 e5.8 | -.16 | a5.8 c6.8 | a5.8 -.8' },
    ],
  },
  // (somebody's brought their own song: the band sits this one out, and keeps the time in its head)
  quiet: { name: '…', bpm: 120, div: 1, chords: 'C', parts: [] },
  // ---------- 🍾 the VIP lounge, between parties ----------
  afterdark: {
    name: 'After Dark', // slow and low: a deep bass, soft keys, a finger snap
    bpm: 72, div: 4, swing: 0.55, choruses: 4,
    chords: 'Fm | Db | Ab | Eb | Fm | Db | Ab | Eb',
    parts: [
      { do: 'drums', p: { kick: '8.....5...7.....', clap: '....4.......4...', rim: '....5.......5..2', hat: '3.2.3.2.3.223.2.' } },
      { do: 'bass', i: 'sub', p: 'R.....R...8.5...', v: 1 },
      { do: 'comp', i: 'keys', p: 'X.........X.....', v: 0.7 },
      { do: 'pad', i: 'warm', v: 0.6, on: [0, 1, 1, 1] },
      { do: 'arp', i: 'celesta', p: '....2.....1.....', up: 12, v: 0.3, on: [0, 1, 0, 1] },
      {
        do: 'line', i: 'hook', v: 0.65, on: [1, 0, 1, 1],
        n: '-.4 c5.3 eb5.3 f5.2 eb5.4 | f5.6 eb5.2 db5.4 -.4 | -.4 c5.3 eb5.3 ab5.2 g5.4 | eb5.12 -.4 | -.4 ab5.3 g5.3 f5.2 eb5.4 | f5.10 -.6 | eb5.3 c5.3 bb4.2 c5.8 | bb4.12 -.4',
      },
    ],
  },
  // ---------- 🃏 blackjack: cool, slow, nothing on its face ----------
  cutcard: {
    name: 'Cut Card', // trip-hop: a lazy beat, a deep bass, four notes at a time
    bpm: 94, div: 4, swing: 0.56, choruses: 4,
    chords: 'Cm | Cm | Ab | Bb | Cm | Cm | Ab | Bb',
    parts: [
      { do: 'drums', p: { kick: '8......4..7.....', snare: '....5.......5...', hat: '4.3.4.3.4.324.3.', tick: '......3.......2.' } },
      { do: 'bass', i: 'sub', p: 'R.....R.8.....5.', v: 1 },
      { do: 'arp', i: 'keys', p: '0...2...1...2... | 0...2...1.......', up: 12, v: 0.6 },
      { do: 'pad', i: 'warm', v: 0.5 },
      { do: 'comp', i: 'clean', p: '................ | ..........x..x..', v: 0.45, on: [0, 1, 1, 0] },
      {
        do: 'line', i: 'hook', v: 0.6, on: [1, 0, 1, 0],
        n: 'g4.6 eb5.6 d5.4 | c5.8 -.8 | c5.6 eb5.6 c5.4 | d5.8 -.8 | g5.6 f5.6 eb5.4 | c5.8 -.4 d5.4 | eb5.6 c5.6 ab4.4 | bb4.8 -.8',
      },
    ],
  },
  // ---------- 🍺 beer pong: the jukebox in the back room, bar rock, all of it loud ----------
  redcup: {
    name: 'Red Cup Anthem',
    bpm: 126, div: 4, choruses: 3,
    chords: 'A5 | A5 | G5 | D5 | A5 | A5 | G5 | D5 | D5 | D5 | A5 | A5 | E5 | D5 | A5 | E5',
    parts: [
      { do: 'drums', p: { kick: '8.....6.8.......', snare: '....8.......8...', hat: '6.4.6.4.6.4.6.4.' } },
      { do: 'drums', p: { tom: '........6.6.7.77' }, every: 8, at: 7 },
      { do: 'drums', p: { crash: '7...............' }, every: 8, at: 0 },
      { do: 'bass', i: 'ebass', p: 'R.R.R.R.R.R.R.R.', v: 0.85, gate: 0.8 },
      { do: 'comp', i: 'crunch', p: 'X..x..x.X..x..x. | X..x..x.x.x.x.x.', up: -12, v: 1, len: 1.6 },
      { do: 'comp', i: 'crunch', p: 'X.......X.......', v: 0.5, on: [0, 1, 1] },
      {
        do: 'line', i: 'lead', v: 0.75, on: [1, 0, 1],
        n: 'a4.2 c#5.2 e5.4 -.2 e5.2 d5.2 c#5.2 | a4.8 -.8 | b4.2 d5.2 g5.4 -.2 g5.2 d5.2 b4.2 | a4.4 d5.4 -.8 | a4.2 c#5.2 e5.4 -.2 e5.2 d5.2 c#5.2 | a4.4 -.4 a5.4 e5.4 | g5.2 d5.2 b4.4 d5.4 b4.4 | d5.6 e5.2 f#5.4 -.4 | '
          + 'f#5.4 f#5.2 e5.2 d5.4 f#5.4 | a5.6 f#5.2 d5.8 | e5.4 e5.2 d5.2 c#5.4 e5.4 | a5.12 -.4 | b4.4 e5.4 g#5.4 b5.4 | a5.4 f#5.4 d5.8 | c#5.2 d5.2 e5.4 a5.8 | g#5.4 e5.4 -.8',
      },
    ],
  },
  // ---------- 🐂 Ol' Payout: the saloon's piano, one leg shorter than the others ----------
  twostep: {
    name: "Ol' Payout Two-Step",
    bpm: 106, div: 4, swing: 0.54, choruses: 2,
    chords: `${TWOSTEP_A} | ${TWOSTEP_A} | C | G | C | G | C | G | A7 | D7 | ${TWOSTEP_A}`,
    parts: [
      { do: 'drums', p: { kick: '6...4...6...4...', snare: '..3...4...3...4.', block: '5.3.5.335.3.5.33' } },
      { do: 'drums', p: { snare: '........4.4.5566' }, every: 8, at: 7 },
      { do: 'bass', i: 'upright', p: 'R...5...R...5...', v: 0.95, gate: 0.6 },
      { do: 'comp', i: 'honky', p: '..x...x...x...x.', v: 0.42 },
      { do: 'line', i: 'honky', v: 0.75, on: [1, 0], n: `${TWOSTEP_TUNE} | ${TWOSTEP_TUNE} | ${'-.16 | '.repeat(8)}${TWOSTEP_TUNE}` },
      { do: 'arp', i: 'banjo', p: '0213021302130213', up: 12, v: 0.34, on: [0, 1] },
      {
        do: 'line', i: 'fiddle', v: 0.6,
        n: '-.16 | '.repeat(16) + 'e5.6 g5.2 e5.4 c5.4 | d5.6 g5.2 d5.4 b4.4 | e5.6 g5.2 a5.4 g5.4 | d5.12 -.4 | e5.6 g5.2 e5.4 c5.4 | d5.6 g5.2 b5.4 g5.4 | a5.4 g5.4 e5.4 c#5.4 | d5.8 f#5.4 a5.4 | ' + '-.16 | '.repeat(7) + '-.16',
      },
      { do: 'line', i: 'fiddle', v: 0.6, on: [0, 1], n: `${TWOSTEP_TUNE} | ${TWOSTEP_TUNE} | ${'-.16 | '.repeat(8)}${TWOSTEP_TUNE}` },
    ],
  },
  // ---------- 🐐 the goat derby: they're off ----------
  photo: {
    name: 'Photo Finish',
    bpm: 134, div: 4, choruses: 3,
    chords: 'D | D | G | D | D | Bm | A7 | A7 | D | D | G | D | G | A7 | D | D',
    parts: [
      // (hooves: a gallop on the wood block)
      { do: 'drums', p: { kick: '6...6...6...6...', block: '6.456.456.456.45', snare: '....4.......4...' } },
      { do: 'drums', p: { snare: '4.444.445.556677' }, every: 8, at: 7 },
      { do: 'bass', i: 'upright', p: 'R...5...R...5...', v: 0.95, gate: 0.6 },
      { do: 'arp', i: 'banjo', p: '0213021302130213', up: 12, v: 0.42 },
      { do: 'comp', i: 'nylon', p: '..x...x...x...x.', v: 0.4 },
      { do: 'line', i: 'fiddle', v: 0.78, on: [1, 0, 1], n: PHOTO_TUNE },
      { do: 'line', i: 'bugle', v: 0.8, on: [0, 1, 1], up: -12, n: PHOTO_TUNE },
    ],
  },
  // ---------- 🕹️ the arcade: one chip, four voices ----------
  coin: {
    name: 'Insert Coin',
    bpm: 150, div: 4, choruses: 2,
    chords: 'Am | F | C | G | Am | F | G | E7 | Dm | Am | Dm | Am | F | G | E7 | E7',
    parts: [
      { do: 'drums', p: { ckick: '8.....8.8.......', csnare: '....7.......7...', chat: '3.4.3.4.3.4.3.44' } },
      { do: 'drums', p: { csnare: '........4.5.6677' }, every: 8, at: 7 },
      { do: 'bass', i: 'chipbass', p: 'R.R.8.R.R.R.8.5.', v: 0.9 },
      { do: 'arp', i: 'chiparp', p: '0120', up: 12, v: 0.55 },
      {
        do: 'line', i: 'chip', v: 0.7,
        n: 'a5.2 e5.2 c5.2 e5.2 a5 b5 c6.2 b5.2 a5.2 | a5.2 f5.2 c5.2 f5.2 a5.4 c6.4 | g5.2 e5.2 c5.2 e5.2 g5 a5 b5.2 a5.2 g5.2 | b5.4 g5.2 d5.2 b4.4 d5.4 | '
          + 'a5 a5 -.1 a5 -.1 g5 a5.2 c6.2 b5.2 a5.2 e5.2 | f5 f5 -.1 f5 -.1 e5 f5.2 a5.2 g5.2 f5.2 c5.2 | g5.2 a5.2 b5.2 d6.2 b5.2 g5.2 d5.4 | e5.2 g#5.2 b5.2 g#5.2 e6.4 -.4 | '
          + 'f5.6 e5.2 d5.4 a5.4 | e5.6 d5.2 c5.4 a4.4 | f5.4 a5.4 d6.4 c6.4 | b5.2 c6.2 a5.12 | a5.4 c6.2 a5.2 f5.4 a5.4 | b5.4 d6.2 b5.2 g5.4 b5.4 | g#5.2 b5.2 e6.4 d6.4 b5.4 | e6.2 d6.2 b5.2 g#5.2 e5.4 -.4',
      },
    ],
  },
  // ---------- 🎡 Studio 7: game-show pop, teeth and all ----------
  regret: {
    name: 'Spin to Regret',
    bpm: 120, div: 4, choruses: 2,
    chords: 'C | C | F | G | C | C | F | G | Am | F | C | G | Am | F | G | G',
    parts: [
      { do: 'drums', p: { kick: '8...6...8...6...', clap: '....7.......7...', hat: '5.4.5.4.5.4.5.44', tamb: '..4...4...4...4.' } },
      { do: 'drums', p: { timp: '........5.6.7788' }, every: 8, at: 7 },
      { do: 'drums', p: { crash: '7...............' }, every: 8, at: 0 },
      { do: 'bass', i: 'ebass', p: 'R..R..8.R.R.5.8.', v: 0.95, gate: 0.7 },
      { do: 'comp', i: 'clean', p: '..x..xx...x..xx.', v: 0.65 },
      { do: 'comp', i: 'section', p: 'x..x............ | ........x..x..x.', v: 0.85 },
      { do: 'pad', i: 'warm', v: 0.35 },
      {
        do: 'line', i: 'xylo', v: 0.85,
        n: 'g5.2 g5.2 e5.2 g5.2 c6.4 -.4 | g5.2 g5.2 e5.2 g5.2 a5.2 g5.2 -.4 | a5.2 a5.2 f5.2 a5.2 c6.4 -.4 | b5.2 a5.2 g5.2 a5.2 b5.4 -.4 | g5.2 g5.2 e5.2 g5.2 c6.4 -.4 | g5.2 g5.2 e5.2 g5.2 a5.2 g5.2 -.4 | a5.2 c6.2 a5.2 f5.2 a5.4 c6.4 | d6.4 b5.4 g5.4 -.4 | '
          + 'c6.6 b5.2 a5.4 e5.4 | a5.6 g5.2 f5.4 a5.4 | g5.6 e5.2 c5.4 e5.4 | d5.4 g5.4 b5.8 | c6.6 b5.2 a5.4 c6.4 | a5.4 c6.4 f6.8 | d6.2 d6.2 b5.2 d6.2 g5.2 g5.2 b5.2 d6.2 | g6.4 -.4 g5.2 a5.2 b5.4',
      },
    ],
  },
  // ---------- 🦹 the vault: mind the beams ----------
  lasers: {
    name: 'Laser Grid', // a bass that won't sit still, a clock, and something coming round the corner
    bpm: 112, div: 4, choruses: 3,
    chords: 'Dm | Dm | Bb | A | Dm | Dm | Bb | A | Gm | Gm | Dm | Dm | Bb | Bb | A | A',
    parts: [
      { do: 'drums', p: { kick: '7.......7.......', tick: '5.3.5.3.5.3.5.3.', shaker: '.1.2.1.2.1.2.1.2' } },
      { do: 'drums', p: { kick: '....6.......6...', rim: '......4......4..' }, on: [0, 1, 1] },
      { do: 'drums', p: { tom: '..........5.6.77' }, every: 4, at: 3 },
      { do: 'drums', p: { timp: '8...............' }, every: 4, at: 0 },
      { do: 'bass', i: 'synth', p: 'RR.RR.RRRR.R3.5.', v: 1 },
      { do: 'pad', i: 'strings', v: 0.75 },
      { do: 'arp', i: 'pluck', p: '0.2.1.2.', up: 12, v: 0.6, on: [0, 1, 1] },
      {
        do: 'line', i: 'hook', v: 0.75, on: [1, 0, 1],
        n: 'd5.12 -.4 | f5.8 e5.8 | d5.12 -.4 | c#5.8 e5.8 | d5.12 -.4 | f5.8 a5.8 | bb5.8 f5.8 | e5.12 -.4 | g5.8 bb5.8 | a5.8 g5.8 | f5.12 -.4 | -.8 e5.4 f5.4 | f5.8 d5.8 | bb4.8 d5.8 | c#5.8 e5.8 | a5.12 -.4',
      },
    ],
  },
  // ---------- 🍽️ the kitchen: the chef's little radio, stuck on one station ----------
  radio: {
    name: 'Radio Sous-Chef', // a cumbia, out of a speaker the size of an onion
    bpm: 96, div: 4, choruses: 2,
    chords: 'Am | F | C | G | Am | F | C | G',
    parts: [
      { do: 'drums', p: { kick: '8...8...8...8...', snare: '...5..5....5..5.', shaker: '5.355.355.355.35' } },
      { do: 'drums', p: { bongo: '........5.5.6.67' }, every: 4, at: 3 },
      { do: 'bass', i: 'ebass', p: 'R.....5.R...5...', v: 0.95, gate: 0.8 },
      { do: 'comp', i: 'clean', p: '..x...x...x...x.', v: 1 },
      {
        do: 'line', i: 'accordion', v: 0.8,
        n: 'e5.3 e5.3 c5.2 e5.4 a5.4 | a5.3 g5.3 f5.2 c5.8 | e5.3 e5.3 c5.2 e5.4 g5.4 | g5.3 f5.3 d5.2 b4.8 | a5.3 a5.3 g5.2 e5.4 c5.4 | f5.3 g5.3 a5.2 c6.8 | g5.3 e5.3 c5.2 e5.8 | d5.3 b4.3 d5.2 g5.4 -.4',
      },
    ],
  },
  // ---------- 🛎️ the morning after: a waltz, and not too loud ----------
  checkout: {
    name: 'Checkout Is at Eleven', // a music box and a guitar. Nobody drum, please
    bpm: 92, beats: 3, div: 2, choruses: 3,
    chords: 'G | Em | C | D | Bm | Em | C | D | G | G | C | Cm | G | Em | C | D',
    parts: [
      { do: 'drums', p: { shaker: '..2.2.' }, on: [0, 1, 1] },
      { do: 'bass', i: 'ebass', p: 'R.....', v: 0.6 },
      { do: 'arp', i: 'nylon', p: '.01210', v: 0.7 },
      { do: 'pad', i: 'warm', v: 0.4, on: [0, 1, 1] },
      { do: 'line', i: 'celesta', v: 0.65, on: [1, 0, 1], up: 12, n: WALTZ },
      { do: 'line', i: 'flute', v: 0.6, on: [0, 1, 1], n: WALTZ },
    ],
  },
  // ---------- 🅿️ level P2: one of the hall's tunes, through a lot of concrete, and something dripping ----------
  level2: {
    name: 'Level P2', // ("Chandelier": what comes through is the kick, the bass and a bit of the chords)
    bpm: 116, div: 4, choruses: 2,
    chords: CHANDELIER,
    parts: [
      { do: 'drums', p: { kick: FLOOR.kick, drip: '7...............................4.........................5.....' } },
      { do: 'bass', i: 'round', p: CHANDELIER_BASS, v: 1.15, gate: 0.9 },
      { do: 'pad', i: 'warm', v: 0.8 },
    ],
  },
  // ---------- 🌀 the dream (dream.js rings its own chimes over it, in the same key) ----------
  ball: {
    name: 'You Are the Ball',
    bpm: 54, div: 4, choruses: 2,
    chords: 'Cmaj7 | Am9 | Em7 | Gmaj7 | Cmaj7 | Em7 | Am9 | D9',
    parts: [
      { do: 'pad', i: 'choir', v: 0.55 },
      { do: 'pad', i: 'choir', v: 0.3, up: 12, on: [0, 1] },
      { do: 'bass', i: 'sub', p: 'R...............', v: 0.6 },
      { do: 'arp', i: 'celesta', p: '0..1..2..3..2..1 | ..0...3...1...2.', up: 24, v: 0.35 },
      {
        do: 'line', i: 'whistle', v: 0.35, on: [0, 1],
        n: '-.8 g5.8 | e5.12 -.4 | -.8 d5.8 | b4.12 -.4 | -.4 e5.4 g5.8 | b5.12 -.4 | a5.8 e5.8 | d5.12 -.4',
      },
    ],
  },
  // ---------- 🖼️ behind the painting ----------
  noon: {
    name: 'High Noon, Lower Level',
    bpm: 84, div: 2, choruses: 2,
    chords: 'Em | Em | C | D | Em | Em | Am | B7',
    parts: [
      { do: 'drums', p: { tom: '6..4....', shaker: '....3.3.' } },
      { do: 'arp', i: 'twang', p: '0.2.1.2.', v: 0.6 },
      { do: 'bass', i: 'ebass', p: 'R.....5.', v: 0.7 },
      { do: 'pad', i: 'choir', v: 0.35, on: [0, 1] },
      { do: 'line', i: 'whistle', v: 0.6, n: 'b4.2 e5.5 -.1 | f#5 g5 f#5.2 e5.2 b4.2 | c5.2 e5.5 -.1 | f#5 g5 a5.2 f#5.2 d5.2 | b5.4 g5.2 e5.2 | f#5 g5 f#5.2 e5.4 | c5.2 e5.2 a5.4 | f#5.2 eb5.2 b4.4' },
    ],
  },
};

// ---------- 🏛️ what plays where ----------
// tunes: played in turn. level: how loud. verb, echo: how much of the room you hear. tone: heard
// through something (a radio, a floor of concrete). fade: how slowly it comes and goes, seconds.
// fresh: from the top every time (the rest pick up where they'd got to: the band played on)
export const MOODS = {
  lobby: { tunes: ['valet', 'carpet', 'chandelier'], level: 0.8, verb: 0.9 },
  vip: { tunes: ['afterdark'], level: 0.7, verb: 1.1, echo: 0.15 },
  // 🍾 a party's tunes, booked by the DJ slip (SETLIST below): from the top, every time
  goldrope: { tunes: ['goldrope'], level: 0.7, verb: 0.9, fresh: true },
  dragon: { tunes: ['dragon'], level: 0.95, verb: 0.8, fresh: true },
  rocket: { tunes: ['rocket'], level: 0.8, verb: 0.8, fresh: true },
  palmtree: { tunes: ['palmtree'], level: 0.85, verb: 0.8, fresh: true },
  heavy: { tunes: ['heavy'], level: 0.85, verb: 0.9, echo: 0.2, fresh: true },
  hoedown: { tunes: ['hoedown'], level: 0.85, verb: 0.5, fresh: true },
  overdraft: { tunes: ['overdraft'], level: 0.85, verb: 1, echo: 0.15, fresh: true },
  boris: { tunes: ['boris'], level: 0.85, verb: 0.5, fresh: true },
  quiet: { tunes: ['quiet'], level: 0 },
  slots: { tunes: ['dragon'], level: 1.05, verb: 0.8 },
  blackjack: { tunes: ['cutcard'], level: 0.8, verb: 0.7 },
  pong: { tunes: ['redcup'], level: 0.77, verb: 0.35 },
  rodeo: { tunes: ['twostep'], level: 0.93, verb: 0.35 },
  derby: { tunes: ['photo'], level: 0.9, verb: 0.3 },
  arcade: { tunes: ['coin'], level: 0.87, verb: 0.15 },
  style: { tunes: ['rocket'], level: 0.6, verb: 0.5 },
  studio: { tunes: ['regret'], level: 0.78, verb: 0.8, fresh: true },
  heist: { tunes: ['lasers'], level: 0.9, verb: 1, echo: 0.2, fresh: true },
  kitchen: { tunes: ['radio'], level: 1.2, verb: 0.15, tone: { type: 'bandpass', freq: 1300, q: 0.6 } },
  hotel: { tunes: ['checkout'], level: 1.35, verb: 1, fade: 0.9, fresh: true },
  parking: { tunes: ['level2'], level: 0.72, verb: 1, echo: 0.8, tone: { type: 'lowpass', freq: 260, q: 0.5 }, fade: 0.7 },
  dream: { tunes: ['ball'], level: 0.62, verb: 1.6, echo: 0.7, fade: 0.9, fresh: true },
  secret: { tunes: ['noon'], level: 0.95, verb: 1.2, echo: 0.5 },
};
/** Understudies: tunes that know the part and are waiting to be asked. To swap one in, put its name
 *  in MOODS above in place of the one that has the job. */
export const SPARE = { lobby: 'golden' };
/** 🍾 What the house band will play at a bottle party (vip.js): moods, what kind of thing each one is,
 *  and the bar a taste of it starts at (straight into the bit you'd hum). */
export const SETLIST = [
  { id: 'goldrope', emoji: '🪢', kind: 'late-night club', from: 0 },
  { id: 'dragon', emoji: '🐉', kind: 'disco, with a gong', from: 8 },
  { id: 'rocket', emoji: '🚀', kind: 'funky house', from: 0 },
  { id: 'palmtree', emoji: '🌴', kind: 'reggaeton', from: 0 },
  { id: 'heavy', emoji: '🧊', kind: 'hip-hop, very low', from: 8 },
  { id: 'hoedown', emoji: '🤠', kind: 'barn dance', from: 0 },
  { id: 'overdraft', emoji: '🕶️', kind: 'synths, 1985', from: 0 },
  { id: 'boris', emoji: '🪗', kind: 'wedding, 3 a.m.', from: 0 },
];
/** out in the hall: where a booked tune (the bottle party's) is heard */
export const HALL_MOODS = new Set(['lobby', 'vip']);

/**
 * What you'd hear, stood where you are.
 * @param room  the id of the room you're in (world.js here()), or nothing out in the hall
 * @param body  document.body.classList: what's happening to you
 * @param pos   where you are in the hall, { x, z }
 * @param lounge  the VIP lounge's walls (floorplan.js VIP_ROOM)
 */
export function moodFor({ room, body, pos, lounge }) {
  // things that happen to you come with their own music, from the moment they've got you
  if (body?.contains('dreaming')) return 'dream';
  if (body?.contains('hangover-on')) return 'hotel';
  if (body?.contains('in-heist')) return 'heist';
  if (body?.contains('in-show')) return 'studio';
  if (room && MOODS[room]) return room;
  if (!room && pos && lounge && pos.x > lounge.x0 && pos.x < lounge.x1 && pos.z > lounge.z0 && pos.z < lounge.z1) return 'vip';
  return 'lobby';
}
/** What a mood's (first) tune is called, and its tempo (the bottle girls dance to it: vip.js). */
export const nameOf = (mood) => TUNES[MOODS[mood].tunes[0]].name;
export const tempoOf = (mood) => TUNES[MOODS[mood].tunes[0]].bpm;
