// 🏛️ The maths behind 👑 BECOME THE HOUSE: what each 1% of Club Jackpot costs, the dividend,
// the price of fending off Preston, and how a bribed board votes. No DOM, no three, so
// `node scripts/check-house.mjs` can check it.

export const OWN = 51; // a majority. Lawyers confirm it. Dave confirms nothing.
export const DROP_TO = 46; // where a lost takeover leaves you
const BASE = 1000; // the first 1%
const GROWTH = 1.08; // each share 8% pricier than the last: the board noticed you buying

/** Price of your next share, when you already own `owned`% (rounded to $10). */
export const sharePrice = (owned) => Math.round((BASE * GROWTH ** owned) / 10) * 10;

/** What it costs to go from `from`% to `to`%. */
export function costBetween(from, to = OWN) {
  let sum = 0;
  for (let k = from; k < to; k++) sum += sharePrice(k);
  return sum;
}

// ---------- 💸 the dividend: a cut of what other gamblers lose, once a minute ----------
export const EDGE = { generous: 0.75, standard: 1.5, greedy: 2.5 }; // $ per share per minute
export const DIVIDEND_CAP = 150; // per minute: owning it should never beat playing it

export const dividend = (shares, edge = 'standard') => (shares > 0 ? Math.min(DIVIDEND_CAP, Math.max(1, Math.round(shares * (EDGE[edge] ?? EDGE.standard)))) : 0);

// ---------- 🦈 the hostile takeover ----------
/** Buy back 5% "at a premium": cheaper than losing it and rebuying, but it stings. */
export const defendCost = () => Math.round((costBetween(DROP_TO, OWN) * 0.15) / 100) * 100;
/** A sure vote, in a brown envelope. Two of them cost a bit less than defending. */
export const cashBribe = () => Math.round((defendCost() * 0.45) / 100) * 100;
export const GIFT_ODDS = 0.5; // a free gift works half the time. Like most gifts.

/**
 * The board votes. picks: 'cash' | 'gift' per member, rolls: a random 0..1 per member.
 * @returns { votes: [bool], won (2 of 3), cost }
 */
export function boardVote(picks, rolls) {
  const votes = picks.map((p, i) => p === 'cash' || rolls[i] < GIFT_ODDS);
  return { votes, won: votes.filter(Boolean).length >= 2, cost: picks.filter((p) => p === 'cash').length * cashBribe() };
}

/** Your name on the sign: no tags, no control characters, one space at a time, 28 characters. */
export const cleanName = (s) => String(s ?? '').replace(/[<>&"'`\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim().slice(0, 28).trim();
