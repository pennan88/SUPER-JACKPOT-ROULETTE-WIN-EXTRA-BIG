// 📣 A tiny event bus: things that happen around the casino (a spin, a drink, a selfie…), so the
// daily challenges, achievements and loyalty card can listen without every module knowing them.

const subs = new Map();

/** fn(data) whenever `name` happens. */
export function on(name, fn) {
  if (!subs.has(name)) subs.set(name, []);
  subs.get(name).push(fn);
}

/**
 * Tell whoever is listening. Events used:
 *   spin      { game: 'roulette' | 'slots' | 'blackjack' | 'rodeo' | 'arcade', net, staked, multiple, straight }
 *             (roulette also has n: the winning number, labels: the bets' names, balance, drunk)
 *   drink     { price, bottle }
 *   selfie, food, cashout { amount }, buy { item }, freespins, dishes, broke, level { level }, ufo
 *   girlfriend { type: 'yes' | 'date' | 'married' | 'dumped' | 'breakup' | 'slapped', name }
 *   ufo { amount }, grandma { amount }
 *   blackjack { type: 'natural' | 'double' | 'charlie' | 'split' | 'sidebet' | 'perfect' | 'tip' | 'counted' }
 *   happening { type: 'fire' | 'dj' | 'blackout' | 'happy' | 'stack' | 'pigeon', choice }
 *   rival     { type: 'win' | 'lose' | 'decline' | 'dave' | 'flirt' | 'duel-won' | 'duel-lost' | 'busboy' }
 *   crash { pct }, ath { amount }, shame { loss }   (📉 Stonks)
 *   rodeo     { type: 'thrown' | 'eight' }
 *   goat      { type: 'adopt' | 'feed' | 'pet' | 'train' | 'race' | 'win' }   (spin's game: 'derby')
 */
export function emit(name, data = {}) {
  subs.get(name)?.forEach((fn) => fn(data));
}
