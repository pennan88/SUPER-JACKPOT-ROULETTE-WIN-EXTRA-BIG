// 🌀 ROT: the clips, as scripts. Pure (no DOM, no 3D), so scripts/check-reels.mjs can make thousands.
// A clip says who's in it (star), what they do (act: played in 3D by js/reels3d.js), the captions and
// when they pop up (lines), and when the 💀 BOOM lands (booms). Some come from your own night (mine).

export const BRAIN_FULL = 100;
export const BRAIN_BACK_MS = 2 * 60 * 1000; // one brain cell grows back every 2 minutes away from the app
export const WORD_S = 0.3; // how long each caption word stays up (also roughly the storytime voice's pace)

const pick = (rnd, a) => a[Math.floor(rnd() * a.length)];
const between = (rnd, lo, hi) => lo + Math.floor(rnd() * (hi - lo + 1));
const money = (n) => '$' + Math.round(n).toLocaleString('en-US');

export const ACTS = ['dance', 'slip', 'headbutt', 'story', 'spin', 'flex', 'unbox', 'goatrace', 'phone', 'selfie', 'ad'];
export const PEOPLE = {
  dave: { handle: 'dave.irl', name: 'Dave' },
  grandma: { handle: 'grandma_holdings', name: 'Grandma' },
  preston: { handle: 'preston.vip', name: 'Preston' },
  earl: { handle: 'earl.goats', name: 'Earl' },
  chip: { handle: 'chip_chipperson_official', name: 'Chip Chipperson' },
  house: { handle: 'club_jackpot', name: 'Club Jackpot' },
};

const STORIES = [
  ['AITB for bringing my goat to my sister\'s wedding?', 'The invite said plus one. It did not say human. The goat ate the seating chart, which honestly improved the seating.'],
  ['AITB for betting my roommate\'s couch on red?', 'He was asleep on it, which I think is important context. Red came up. I won a second couch. He says that is not the point.'],
  ['AITB for telling Dave he owes me twenty dollars?', 'Every time I bring it up he says the market is down. Dave does not have investments. Dave has a tie on his head.'],
  ['AITB for refusing to leave the slot machine?', 'I had been on it for nine hours. A man asked to play. I said it was warming up. It has been warming up since Tuesday.'],
  ['AITB for marrying someone at the casino by accident?', 'I thought it was the line for the buffet. It was not the buffet. Her name is Linda and she seems very nice.'],
];
const DANCES = ['the Debt Collector', 'the Busted Two-Step', 'the Double Down', 'the Margin Call', 'the Floor Mop'];
const POVS = [
  ['POV: you put rent on 17', 'BLACK 22'],
  ['POV: "one more spin" was 4 hours ago', 'RED 3'],
  ['POV: the dealer smiled at you', 'GREEN 0'],
  ['POV: Dave said "trust me bro"', 'RED 19'],
];
const DAVE_TEXTS = ['u have my shoes', 'bro its DAVE', 'can i borrow 20', 'the market is down', 'im outside the casino. which casino', 'who took my tie'];
const UNBOXES = ['brass knuckles', 'a solid gold toilet seat', 'her 12th trophy', 'a crown she did not pay for'];
const TAGS = ['#fyp', '#casinotok', '#luck', '#notfinancialadvice', '#goat', '#3am', '#relatable', '#rent', '#red', '#dave', '#brainrot'];
// the set behind them: [floor-ish colour, light colour]
const SETS = [['#ff2d95', '#2de0ff'], ['#2de0ff', '#ffd23f'], ['#ffd23f', '#ff2d95'], ['#9ae66e', '#c084fc'], ['#c084fc', '#ff8a3d'], ['#ff8a3d', '#60a5fa']];
const STARS = ['dave', 'grandma', 'you', 'preston'];
const nameOf = (s) => (s === 'you' ? 'me' : PEOPLE[s]?.name || s);

export const COMMENTS = [
  ['dave.irl', 'this is me'], ['grandma_holdings', 'I own this app now'], ['earl.goats', 'nice goat'], ['the.waiter', 'refill?'],
  ['kevin.drives', 'who needs a ride home 👀'], ['preston.vip', 'poor people content'], ['marco_delivers', 'on my way'],
  ['user8842913', 'first'], ['user1100', 'why is this on my fyp'], ['chip_chipperson_official', "Congratulations! You've watched a video!"],
  ['dave.irl', 'I owe everyone in these comments money'], ['user303', 'the ending 😭😭'], ['grandma_holdings', 'go to bed'],
  ['user77', 'my brain is so smooth now'], ['earl.goats', '🐐🐐🐐'], ['user5150', "it's 4am and I'm learning about goats"],
  ['user42', 'the boom got me 💀'], ['dave.irl', 'that was NOT me'], ['user999', 'watched this 40 times'],
];

/** "12.4K" */
export const count = (n) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${(n / 1e3).toFixed(1)}K` : String(n));

/** How long a line of captions takes to pop up, word by word. */
export const lineLen = (text) => text.split(/\s+/).filter(Boolean).length * WORD_S;

/**
 * One clip. Everything the feed, the captions and the 3D stage need:
 * { act, star, by, caption, tags, sound, likes, comments, set, len, lines: [[at, text]], booms: [[at, emoji]], extra, mine }
 * @param rnd   () => 0…1
 * @param n     which clip in your feed (the first is always the storytime goat wedding)
 * @param mine  clips from your night (nightClips); about a third of the feed comes from there, when there are any
 */
export function makeClip(rnd = Math.random, n = 0, mine = []) {
  const base = {
    set: pick(rnd, SETS),
    tags: [...new Set([pick(rnd, TAGS), pick(rnd, TAGS), '#fyp'])].join(' '),
    likes: between(rnd, 120, 2400000),
    comments: between(rnd, 3, 48000),
    extra: {},
    mine: false,
  };
  if (n > 0 && mine.length && rnd() < 0.35) return { ...base, ...pick(rnd, mine), mine: true };
  const act = n === 0 ? 'story' : pick(rnd, ['dance', 'slip', 'headbutt', 'story', 'spin', 'flex', 'unbox', 'goatrace', 'phone', 'ad', 'dance', 'slip', 'headbutt']);
  const star = pick(rnd, STARS);
  const by = star === 'you' ? `user${between(rnd, 1000, 99999)}` : PEOPLE[star].handle;
  const own = { by, sound: `♫ original sound · ${by}` };
  switch (act) {
    case 'story': {
      const [title, body] = n === 0 ? STORIES[0] : pick(rnd, STORIES);
      const at = 0.3 + lineLen(title) + 0.4;
      return { ...base, act, star: pick(rnd, ['grandma', 'you']), by: `throwaway${between(rnd, 1000, 9999)}`, sound: '♫ storytime voice · 1.25×', caption: `${title} 🧵 part ${between(rnd, 1, 9)}`, len: at + lineLen(body) + 1.2, lines: [[0.3, title], [at, body]], booms: [[at + lineLen(body), '😭']], extra: { read: `${title} ${body}` } };
    }
    case 'dance': {
      const dance = pick(rnd, DANCES);
      return { ...base, ...own, act, star, caption: `${star === 'you' ? 'I' : nameOf(star)} learned ${dance} 🕺`, len: 6, lines: [[0.3, `${star === 'you' ? 'me' : nameOf(star)} doing ${dance}`], [2.4, 'wait for the drop']], booms: [[4.1, '💀']] };
    }
    case 'slip':
      return { ...base, ...own, act, star, caption: star === 'you' ? 'POV: me walking in after one free drink' : `${nameOf(star)} walking in like a CEO`, len: 5.5, lines: [[0.2, star === 'you' ? 'me walking in after ONE free drink' : `${nameOf(star)} walks in like a CEO`]], booms: [[2.9, '😭']] };
    case 'headbutt': {
      const victim = pick(rnd, ['dave', 'you', 'preston']);
      return { ...base, ...own, act, star: victim, by: PEOPLE.earl.handle, sound: `♫ original sound · ${PEOPLE.earl.handle}`, caption: 'Earl said the goat was friendly 🐐', len: 5, lines: [[0.2, 'Earl said the goat was friendly']], booms: [[2.35, '💀']] };
    }
    case 'spin': {
      const [line, result] = pick(rnd, POVS);
      return { ...base, ...own, act, star: 'you', caption: line, len: 6.5, lines: [[0.2, line], [3.7, result]], booms: [[3.7, '😭']], extra: { result } };
    }
    case 'flex':
      return { ...base, ...own, act, star: pick(rnd, ['preston', 'you', 'dave']), caption: 'rate my fit 1-10 🔥', len: 6, lines: [[0.3, 'rate my fit'], [2, 'be honest'], [4.3, '0/10']], booms: [[4.3, '💀']] };
    case 'unbox': {
      const what = pick(rnd, UNBOXES);
      return { ...base, ...own, act, star: 'grandma', by: PEOPLE.grandma.handle, sound: `♫ original sound · ${PEOPLE.grandma.handle}`, caption: `Grandma unboxes ${what} 📦`, len: 5.5, lines: [[0.2, `Grandma unboxes ${what}`]], booms: [[2.8, '🔥']] };
    }
    case 'goatrace':
      return { ...base, act, star: 'goat', by: PEOPLE.earl.handle, sound: `♫ original sound · ${PEOPLE.earl.handle}`, caption: "Earl's goat in the derby 🐐 (sound on)", len: 6, lines: [[0.2, "Earl's goat is in the lead"], [2.6, 'he stopped to eat']], booms: [[2.6, '💀']], extra: { goat: { name: 'Billy', coat: '#f2ede0', wear: null } } };
    case 'phone': {
      const text = pick(rnd, DAVE_TEXTS);
      return { ...base, act, star: 'dave', by: PEOPLE.dave.handle, sound: `♫ original sound · ${PEOPLE.dave.handle}`, caption: 'Dave reading his texts out loud', len: 5.5, lines: [[0.2, 'Dave typing at 4 AM'], [2.4, text]], booms: [[2.4, '😭']], extra: { bubble: text } };
    }
    default:
      return { ...base, act: 'ad', star: 'dave', by: PEOPLE.house.handle, sound: '♫ jingle · Sponsored', caption: 'Sponsored', len: 5, lines: [[0.2, 'download SUPER JACKPOT ROULETTE'], [2.5, "you're already here"]], booms: [[2.5, '🎰']] };
  }
}

/**
 * Clips made from your night. d (anything may be missing):
 * { name, loss: { amount, on }, win, goat: { name, coat, wear, races, wins }, daveLast, selfies, drinks,
 *   married, bankrupt, caught }
 */
export function nightClips(d = {}) {
  const me = String(d.name || '').trim() || 'you';
  const by = me === 'you' ? 'you' : me;
  const clip = (act, star, caption, len, lines, booms, extra = {}) => ({ act, star, by, sound: `♫ original sound · ${by}`, caption: `📸 ${caption}`, len, lines, booms, extra });
  const out = [];
  if (d.loss?.amount > 0) {
    const line = `POV: you lost ${money(d.loss.amount)}${d.loss.on ? ` on ${d.loss.on}` : ''}`;
    out.push(clip('spin', 'you', line, 6.5, [[0.2, line], [3.7, "it's gone"]], [[3.7, '😭']], { result: 'GONE' }));
  }
  if (d.win > 0) out.push(clip('flex', 'you', `me after winning ${money(d.win)}`, 6, [[0.3, `me after winning ${money(d.win)}`], [2.4, 'I will lose it in 4 minutes']], [[4.3, '🔥']]));
  if (d.goat?.name) {
    const { name, races = 0, wins = 0 } = d.goat;
    out.push(clip('goatrace', 'goat', `${name} at the derby (${races} races, ${wins} wins)`, 6, [[0.2, `${name} is in the lead`], [2.6, `${name} stopped to eat`]], [[2.6, '💀']], { goat: { name, coat: d.goat.coat || '#f2ede0', wear: d.goat.wear || null } }));
  }
  if (d.daveLast) out.push(clip('phone', 'dave', 'Dave texted me this', 5.5, [[0.2, 'Dave texted me this'], [2.4, d.daveLast]], [[2.4, '😭']], { bubble: d.daveLast }));
  if (d.selfies > 0) out.push(clip('selfie', 'you', 'rate my selfie', 6, [[0.3, 'rate my selfie'], [2.2, 'be honest'], [4.2, '-2/10']], [[4.2, '💀']]));
  if (d.drinks >= 3) out.push(clip('dance', 'you', `me after ${d.drinks} drinks`, 6, [[0.3, `me after ${d.drinks} drinks`], [2.4, 'wait for the drop']], [[4.1, '💀']]));
  if (d.married) out.push(clip('dance', 'you', `POV: you married ${d.married} at the casino`, 6, [[0.3, `POV: you married ${d.married}`], [2.4, 'at the casino buffet']], [[4.1, '😭']]));
  if (d.bankrupt) out.push(clip('spin', 'you', 'POV: BANKRUPT on live TV', 6.5, [[0.2, 'POV: you spun the wheel on live TV'], [3.7, 'BANKRUPT']], [[3.7, '💀']], { result: 'BANKRUPT' }));
  if (d.caught) out.push(clip('slip', 'you', 'me running from casino security', 5.5, [[0.2, 'me running from casino security']], [[2.9, '😭']]));
  return out;
}

/** Your brain after `watched` more clips and `awayMs` away: 1 cell a clip, back slowly, never below 0. */
export function brainAfter(brain, watched, awayMs = 0) {
  const healed = Math.min(BRAIN_FULL, brain + Math.floor(Math.max(0, awayMs) / BRAIN_BACK_MS));
  return Math.max(0, healed - watched);
}

/** A few comments for a clip. */
export function commentsFor(rnd = Math.random, k = 4) {
  const pool = [...COMMENTS];
  return Array.from({ length: k }, () => pool.splice(Math.floor(rnd() * pool.length), 1)[0]);
}

/** Captions in chunks of up to 3 words: [{ at, words }] (brainrot captions never show a whole sentence). */
export function chunks(lines) {
  const out = [];
  for (const [at, text] of lines) {
    const words = text.split(/\s+/).filter(Boolean);
    for (let i = 0; i < words.length; i += 3) out.push({ at: at + i * WORD_S, words: words.slice(i, i + 3) });
  }
  return out.sort((a, b) => a.at - b.at);
}
