// 🌀 ROT: the clips. Pure (no DOM), so scripts/check-reels.mjs can make a thousand of them in node.
// Every clip is made up on the spot from the casino's cast: nothing is a video file.

export const BRAIN_FULL = 100;
export const BRAIN_BACK_MS = 2 * 60 * 1000; // one brain cell grows back every 2 minutes away from the app

const pick = (rnd, a) => a[Math.floor(rnd() * a.length)];
const between = (rnd, lo, hi) => lo + Math.floor(rnd() * (hi - lo + 1));

export const PEOPLE = {
  dave: { handle: 'dave.irl', emoji: '🍺', name: 'Dave' },
  grandma: { handle: 'grandma_holdings', emoji: '👵', name: 'Grandma' },
  marco: { handle: 'marco_delivers', emoji: '🛵', name: 'Marco' },
  earl: { handle: 'earl.goats', emoji: '🐐', name: 'Earl' },
  chip: { handle: 'chip_chipperson_official', emoji: '🎙️', name: 'Chip Chipperson' },
  kevin: { handle: 'kevin.drives', emoji: '🚕', name: 'Kevin' },
  preston: { handle: 'preston.vip', emoji: '🥂', name: 'Preston' },
  waiter: { handle: 'the.waiter', emoji: '🤵', name: 'The Waiter' },
  house: { handle: 'club_jackpot', emoji: '🎰', name: 'Club Jackpot' },
};

const STORIES = [
  ['AITB for betting my roommate\'s couch on red?', "So my roommate was asleep on the couch, which I think is important context. Red came up. I won a second couch. He says that's not the point. AITB?"],
  ['AITB for bringing my goat to my sister\'s wedding?', 'The invite said plus one. It did not say human. The goat ate the seating chart, which honestly improved the seating. AITB?'],
  ['AITB for telling Dave he owes me $20?', 'Dave owes me $20 from 2019. Every time I mention it he says "the market is down." Dave does not have investments. AITB?'],
  ['AITB for using my grandma\'s savings as a betting strategy?', 'To be clear, it was her idea. She put it all on 17 and then she bought the casino. I just think she should share. AITB?'],
  ['AITB for refusing to leave the slot machine?', 'I had been on it for nine hours. A man asked if he could play. I said the machine was "warming up." It has been warming up since Tuesday. AITB?'],
  ['AITB for marrying someone at the casino chapel by accident?', 'I thought it was the line for the buffet. It was not the buffet. Her name is Linda and she is very nice. AITB?'],
];
const DANCES = ['the Lucky Shuffle', 'the Busted Two-Step', 'the Double Down', 'the Margin Call', 'the Floor Mop', 'the Debt Collector'];
const POVS = [
  ['POV: you put rent on 17', 'BLACK 22'],
  ['POV: you said "one more spin" 4 hours ago', 'RED 3'],
  ['POV: the dealer smiled at you', 'GREEN 0'],
  ["POV: you told your partner you're at the gym", 'BLACK 8'],
  ['POV: Dave said "trust me"', 'RED 19'],
];
const HACKS = [
  ['Sell the goat.', 'Buy the goat back.', 'Profit?'],
  ['Order water.', 'Ask for it in a whiskey glass.', 'Respect from the high rollers.'],
  ['Lose all your chips.', 'Stand very still.', 'Nobody can tell you lost.'],
  ['Put your phone on the felt.', 'Call it a "lucky phone".', 'It is not a lucky phone.'],
  ['Stand near a winner.', 'Breathe their air.', 'That is how luck works (it is not).'],
];
const COOKS = [
  ['Casino shrimp cocktail', ['🦐', '🍋', '🧂', '🍸']],
  ['Midnight nachos', ['🧀', '🌶️', '🌽', '🫓']],
  ['The "I lost everything" sandwich', ['🍞', '🧀', '😭', '🍞']],
  ['Dave\'s breakfast', ['🍺', '🍺', '🥚', '🍺']],
];
const UNBOXES = [
  ['Grandma unboxes her new brass knuckles', '🥊'],
  ['Unboxing my 100th traffic cone', '🚧'],
  ['Earl unboxes a goat (it\'s a goat)', '🐐'],
  ['Preston unboxes a gold toothbrush', '🪥'],
  ['Kevin unboxes a pine tree air freshener (his 412th)', '🌲'],
];
const FACTS = [
  'Goats have rectangular pupils so they can see you losing from every angle.',
  'A goat can climb a tree. A goat cannot climb out of debt.',
  'Goats were the first animal to be banned from a casino. Twice.',
  'A group of goats is called a trip. A group of gamblers is called "the 3 AM shift".',
  'Goats can recognise faces. Yours, specifically, as "the one who owes Earl money".',
];
const WAITS = [
  ['wait for it…', '🍺', "Dave dropped his beer. That's it. That's the video."],
  ['wait for it…', '🎡', 'The ball landed. On the floor.'],
  ['wait for the ending 😭', '🐐', 'The goat looked at the camera. It knows.'],
  ['wait for it… 👀', '🎰', '7 7 🍋. So close. Never close.'],
];
const ADS = [
  ['Download SUPER JACKPOT ROULETTE WIN EXTRA BIG', '🎰', "Oh wait. You're already here. You never left."],
  ['Club Jackpot: now with 40% more carpet', '🎰', 'Ask about our loyalty card. It does nothing.'],
  ['GrubGrab: food to your casino table in 5 minutes', '🛵', 'Marco is already on his way. He always is.'],
  ['CabCab: surge pricing, always', '🚕', "Kevin is 4.9 stars. Kevin's car is 2."],
];

const TAGS = ['#fyp', '#casinotok', '#gambling', '#luck', '#notfinancialadvice', '#goat', '#3am', '#relatable', '#rent', '#red', '#bluffing', '#dave'];
const BG = [
  ['#ff2d95', '#7a1f5c'], ['#2de0ff', '#123a6b'], ['#ffd23f', '#a14a00'], ['#9ae66e', '#1f5a2a'],
  ['#c084fc', '#3b1361'], ['#ff8a3d', '#6b1a00'], ['#60a5fa', '#0d1b4a'], ['#f87171', '#4a0d0d'],
];
export const COMMENTS = [
  ['dave.irl', 'this is me'], ['grandma_holdings', 'I own this app now'], ['earl.goats', 'nice goat'], ['the.waiter', 'refill?'],
  ['kevin.drives', 'who needs a ride home 👀'], ['preston.vip', 'poor people content'], ['marco_delivers', 'on my way'],
  ['user8842913', 'first'], ['user1100', 'why is this on my fyp'], ['chip_chipperson_official', "Congratulations! You've watched a video!"],
  ['dave.irl', 'I owe everyone in these comments money'], ['user303', 'the ending 😭😭'], ['grandma_holdings', 'go to bed'],
  ['user77', 'my brain is so smooth now'], ['earl.goats', '🐐🐐🐐'], ['user5150', "it's 4am and I'm learning about goats"],
];

/** "12.4K" */
export const count = (n) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${(n / 1e3).toFixed(1)}K` : String(n));

/**
 * One clip: { kind, by, caption, tags, sound, likes, comments, bg, scene }.
 * scene holds what the kind needs: lines of text, emoji, a narration to read out.
 * @param rnd  () => 0…1 (Math.random, or a seeded one in the self-check)
 * @param n    which clip this is in your feed (the 1st is always the goat story, to set the tone)
 */
export function makeClip(rnd = Math.random, n = 0) {
  const kind = n === 0 ? 'story' : pick(rnd, ['story', 'stack', 'dance', 'pov', 'hack', 'cook', 'unbox', 'fact', 'wait', 'ad', 'stack', 'pov', 'wait', 'story']);
  const bg = pick(rnd, BG);
  const tags = [...new Set([pick(rnd, TAGS), pick(rnd, TAGS), '#fyp'])].join(' ');
  const base = { kind, bg, tags, likes: between(rnd, 120, 2400000), comments: between(rnd, 3, 48000) };
  const own = (who) => ({ by: PEOPLE[who].handle, sound: `♫ original sound · ${PEOPLE[who].handle}` });
  switch (kind) {
    case 'story': {
      const [title, body] = n === 0 ? STORIES[1] : pick(rnd, STORIES);
      return { ...base, by: `throwaway${between(rnd, 1000, 9999)}`, sound: '♫ storytime voice · 1.25×', caption: `${title} 🧵 (part ${between(rnd, 1, 9)})`, scene: { title, read: body } };
    }
    case 'stack':
      return { ...base, ...own('house'), caption: 'so satisfying 😌 chip stack ASMR', scene: { chips: between(rnd, 6, 11) } };
    case 'dance': {
      const who = pick(rnd, ['dave', 'grandma', 'waiter', 'marco']);
      return { ...base, ...own(who), caption: `${PEOPLE[who].name} learned ${pick(rnd, DANCES)} 🕺 (did not)`, scene: { emoji: { dave: '🕺', grandma: '💃', waiter: '🤵', marco: '🛵' }[who] } };
    }
    case 'pov': {
      const [line, result] = pick(rnd, POVS);
      return { ...base, ...own(pick(rnd, ['dave', 'preston', 'kevin'])), caption: line, scene: { line, result } };
    }
    case 'hack':
      return { ...base, ...own('earl'), caption: "Earl's life hacks #" + between(rnd, 2, 340) + ' 🧠', scene: { steps: pick(rnd, HACKS) } };
    case 'cook': {
      const [dish, bits] = pick(rnd, COOKS);
      return { ...base, ...own('marco'), caption: `${dish} in 4 steps 👨‍🍳 (step 4: don't)`, scene: { dish, bits } };
    }
    case 'unbox': {
      const [line, emoji] = pick(rnd, UNBOXES);
      return { ...base, ...own(pick(rnd, ['grandma', 'earl', 'preston', 'kevin'])), caption: line, scene: { emoji } };
    }
    case 'fact':
      return { ...base, ...own('earl'), caption: `Goat fact #${between(rnd, 1, 999)} 🐐`, scene: { fact: pick(rnd, FACTS) } };
    case 'wait': {
      const [line, emoji, end] = pick(rnd, WAITS);
      return { ...base, ...own(pick(rnd, ['dave', 'chip', 'waiter'])), caption: line, scene: { emoji, end } };
    }
    default: {
      const [line, emoji, small] = pick(rnd, ADS);
      return { ...base, by: PEOPLE.house.handle, sound: '♫ jingle · Sponsored', caption: 'Sponsored', scene: { line, emoji, small } };
    }
  }
}

/** Your brain after `watched` more clips and `awayMs` away: 1 cell a clip, back slowly, never below 0. */
export function brainAfter(brain, watched, awayMs = 0) {
  const healed = Math.min(BRAIN_FULL, brain + Math.floor(Math.max(0, awayMs) / BRAIN_BACK_MS));
  return Math.max(0, healed - watched);
}

/** A few comments for a clip (the same clip always gets the same ones while it's on screen). */
export function commentsFor(rnd = Math.random, k = 4) {
  const pool = [...COMMENTS];
  return Array.from({ length: k }, () => pool.splice(Math.floor(rnd() * pool.length), 1)[0]);
}
