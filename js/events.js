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
 *   spin      { game: 'roulette' | 'slots' | 'blackjack' | 'rodeo' | 'pong' | 'derby' | 'show' | 'arcade', net, staked, multiple, straight }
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
 *   pong      { type: 'bounce' | 'rerack' | 'win' | 'lose', misses }
 *   show      { type: 'picked' | 'deal' | 'win' | 'goat' | 'box' | 'chicken' | …a wedge's id }   (🎡 Wheel of Misfortune)
 *   heist     { type: 'success' | 'caught', grandma, amount }
 *   house     { type: 'share' | 'owner' | 'takeover' | 'fired', won, who }
 *   powerup   { id, rank, rarity }   (🃏 you kept a card at a level up)
 *   levelshow { phase: 'dim' | 'cheer' | 'clap' | 'over', level, rarity, secs }   (🃏 the lights go down for
 *             your cards; there's something to shout about, or just to clap at; it's done. For whoever's
 *             about: gaze.js)
 *   dream     { pocket, prize, settled }   (🌀 the blackout dream: settled = you picked your pocket)
 *   drunkdial { to, call }   (📱 your phone texted, or rang, someone by itself)
 *   tattoo    { id }         (🖋️ you woke up with one)
 *   reels     { watched }    (🌀 Rot: another clip, and how many so far)
 *   hit       { kind, from, to, me, fromName, toName }   (💥 a punch or a shot between friends, online.js)
 */
export function emit(name, data = {}) {
  subs.get(name)?.forEach((fn) => fn(data));
}
