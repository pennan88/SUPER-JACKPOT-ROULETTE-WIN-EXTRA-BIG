// 📱 Drunk typing, minus the drinking: what your thumbs do to a text at Drunk 🥴 and Wasted 🤪,
// who you text, why Unsend never works, and which tattoo you wake up with. Pure logic, no DOM,
// no 'three', so scripts/check-drunkdial.mjs can poke it.   rnd() is any 0..1 random function.

const pickR = (arr, rnd) => arr[Math.min(arr.length - 1, Math.floor(rnd() * arr.length))];

// ---------- 👥 who your phone texts when you're not looking ----------
// `when` says who's in your contacts tonight (Dave, your date and Preston have to be met first)
export const CONTACTS = [
  { id: 'mom', name: 'Mom', emoji: '👩', lines: ['i won big mom. BIG. dont tell grandma', 'mom are we rich? i think we are rich now', 'im fine. im at the library. the library has roulette', 'mom I love you. also red. RED mom', 'what was the name of my first dog. asking for a password'] },
  { id: 'grandma', name: 'Grandma', emoji: '👵', lines: ['grandma you were right about everything', 'nana do you still have the cookies', 'whats your birthday grandma. its for a system', 'I love you grandma'] },
  { id: 'boss', name: 'Boss (Gary)', emoji: '💼', lines: ['i quit. wait no. I love you. wait', 'cant come in monday. im a high roller now', 'gary you are not my boss. you are my boss. sorry gary', 'remember the casino gary? i am IN it'] },
  { id: 'unknown', name: 'Unknown number', emoji: '❓', lines: ['is this the pizza place', 'who is this. who am i', 'send help and chips', 'u up? 🎰'] },
  { id: 'dave', name: 'Dave', emoji: '🍺', when: 'dave', lines: ['dave you are my best friend', 'DAVE where are your shoes. i have them', 'I love you man', 'your system works dave. red. RED'] },
  { id: 'date', name: 'your date', emoji: '💋', when: 'date', lines: ['you look so good tonight. which one of you is real', 'I love you', 'come to the roulette table i have a SYSTEM', 'are you mad at me. i cant tell. i cant see'] },
  { id: 'preston', name: 'Preston', emoji: '🎩', when: 'preston', lines: ['preston your hair is nice actually', 'rematch. you and me. rock paper scissors', 'I love you preston', 'how much is a butler. asking for me'] },
];

/** Someone to text: whoever's in your contacts tonight. met = { dave, date, preston } */
export function pickContact(met = {}, rnd = Math.random) {
  return pickR(CONTACTS.filter((c) => !c.when || met[c.when]), rnd);
}

// ---------- ⌨️ the garbler ----------
// autocorrect, trying its best
export const AUTOCORRECT = [
  ['love you', 'love Yoghurt'],
  ['best friend', 'best fiend'],
  ['system', 'sister'],
  ['grandma', 'gramdma'],
  ['roulette', 'roulade'],
  ['casino', 'cousin'],
  ['shoes', 'shoals'],
  ['rich', 'Rick'],
  ['library', 'labradoodle'],
  ['high roller', 'high rollercoaster'],
  ['pizza', 'pizzazz'],
  ['butler', 'butter'],
  ['birthday', 'bathday'],
];
const EMOJI = ['🍸', '🎰', '❤️', '😭', '🔥', '💸', '🥴', '🎡', '🙏', '🦐', '🍺', '💯'];

/**
 * Type a text the way you would at booze level `level` (3 = Drunk, 4 = Wasted).
 * Below 3 your thumbs are fine and the text goes out as written.
 */
export function garble(text, level = 3, rnd = Math.random) {
  if (level < 3) return text;
  const k = level >= 4 ? 2 : 1;
  let s = text;
  for (const [from, to] of AUTOCORRECT) if (rnd() < 0.45 * k) s = s.replace(new RegExp(`\\b${from}\\b`, 'i'), to);

  const words = s.split(' ').map((w) => {
    const ch = [...w];
    for (let i = 0; i < ch.length; i++) {
      if (!/[a-z]/i.test(ch[i])) continue;
      const r = rnd();
      if (r < 0.05 * k && /[a-z]/i.test(ch[i + 1] || '')) {
        [ch[i], ch[i + 1]] = [ch[i + 1], ch[i]]; // swapped
        i++;
      } else if (r < 0.085 * k) {
        ch.splice(i, 0, ch[i]); // doubled
        i++;
      } else if (r < 0.11 * k && ch.length > 2) {
        ch.splice(i, 1); // dropped
        i--;
      }
    }
    const out = ch.join('');
    return rnd() < 0.09 * k ? out.toUpperCase() : out; // CAPS
  });
  s = words.join(' ');
  // and the emoji keyboard was open the whole time
  const spam = Math.floor(rnd() * (k === 2 ? 5 : 3)) + k - 1;
  if (spam) s += ' ' + Array.from({ length: spam }, () => pickR(EMOJI, rnd)).join('');
  return s;
}

// ---------- 🙊 Unsend (it never works) ----------
// each failure is a new one, in order; after the last, there's only the truth
export const UNSEND_FAILS = [
  (n) => `${n} has already read it. ${n} has already printed it.`,
  (n) => `${n} read it out loud at breakfast.`,
  (n) => `${n} took a screenshot. And a backup screenshot.`,
  () => 'Message too embarrassing to recall. Please try again sober.',
  (n) => `${n} replied "?" and then "??". It's out there now.`,
  () => 'The message has been notarised. It is legally binding.',
  (n) => `${n} forwarded it to the family group chat. You are not in the family group chat.`,
  () => 'Unsend is a Premium feature. Premium costs your dignity. Insufficient funds.',
  (n) => `${n} has had it framed.`,
  () => 'The server laughed. Servers cannot laugh. This one did.',
  (n) => `${n} has set it as their ringtone.`,
  () => 'Your thumb is still drunk. It is 11:47 AM. How.',
];
export const UNSEND_LAST = "Unsend failed. We're out of excuses. It's just sent. Forever.";

/** The tries-th failed unsend (0-based), for whoever got the message. */
export function unsendFail(tries, name) {
  const f = UNSEND_FAILS[tries];
  return f ? `Unsend failed: ${f(name)}` : UNSEND_LAST;
}

/** The regrets card: the newest few texts, newest first, and how many more there were. */
export function pickRegrets(sent, max = 4) {
  const shown = sent.slice(-max).reverse();
  return { shown, more: Math.max(0, sent.length - shown.length) };
}

// ---------- 🖋️ the mystery tattoo ----------
/** A tattoo you don't own yet (null when you've collected them all, you animal). */
export function pickTattoo(ids, owns, rnd = Math.random) {
  const left = ids.filter((id) => !owns(id));
  return left.length ? pickR(left, rnd) : null;
}
