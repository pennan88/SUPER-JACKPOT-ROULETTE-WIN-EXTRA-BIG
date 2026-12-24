// 🏆 Goals: three daily challenges, achievements (trophies on your shelf), a loyalty card that
// stamps your losses and pays out nothing, and the perks your level unlocks.

import { on } from './events.js';
import * as powerups from './powerups.js';
import { paidOut } from './cardfx3d.js';
import { CARDS, NUMERAL, RARITIES, textAt } from './powerups-math.js';

const money = (n) => '$' + Math.round(n).toLocaleString('en-US');
const today = () => new Date().toDateString();

// ---------- daily challenges ----------
// test(e, ctx) says whether an event counts; goal is how many times
export const CHALLENGES = [
  { id: 'win3', emoji: '🎡', text: 'Win 3 roulette spins', goal: 3, on: 'spin', test: (e) => e.game === 'roulette' && e.net > 0, xp: 80, cash: 20 },
  { id: 'streak', emoji: '🔥', text: 'Win 2 spins in a row', goal: 1, on: 'spin', test: (e, c) => c.streak >= 2, xp: 100, cash: 25 },
  { id: 'straight', emoji: '🎯', text: 'Hit a straight-up number', goal: 1, on: 'spin', test: (e) => e.straight, xp: 150, cash: 40 },
  { id: 'slots10', emoji: '🐉', text: 'Spin the slots 10 times', goal: 10, on: 'spin', test: (e) => e.game === 'slots', xp: 70, cash: 15 },
  { id: 'bigx', emoji: '💥', text: 'Get 5× your stake back on one spin', goal: 1, on: 'spin', test: (e) => e.multiple >= 5, xp: 120, cash: 30 },
  { id: 'bigbet', emoji: '💰', text: 'Bet $500 or more on one spin', goal: 1, on: 'spin', test: (e) => e.staked >= 500, xp: 80, cash: 20 },
  { id: 'lose5', emoji: '📉', text: 'Lose 5 spins. We believe in you.', goal: 5, on: 'spin', test: (e) => e.net < 0, xp: 60, cash: 15 },
  { id: 'drinks3', emoji: '🍸', text: 'Order 3 drinks from the menu', goal: 3, on: 'drink', xp: 60, cash: 15 },
  { id: 'bottle', emoji: '🍾', text: 'Order bottle service', goal: 1, on: 'drink', test: (e) => e.bottle, xp: 100, cash: 25 },
  { id: 'selfie', emoji: '🤳', text: 'Take 2 selfies', goal: 2, on: 'selfie', xp: 50, cash: 10 },
  { id: 'food', emoji: '🛵', text: 'Order food to your table', goal: 1, on: 'food', xp: 60, cash: 15 },
  { id: 'cashout', emoji: '👛', text: 'Cash out to your wallet', goal: 1, on: 'cashout', xp: 50, cash: 10 },
  { id: 'shop', emoji: '🛍️', text: 'Buy something in the store', goal: 1, on: 'buy', xp: 60, cash: 10 },
  { id: 'freespins', emoji: '✨', text: 'Trigger free spins on the slots', goal: 1, on: 'freespins', xp: 120, cash: 30 },
  { id: 'bj3', emoji: '🃏', text: 'Win 3 hands of blackjack', goal: 3, on: 'spin', test: (e) => e.game === 'blackjack' && e.net > 0, xp: 90, cash: 20 },
  { id: 'natural', emoji: '🂡', text: 'Get a blackjack', goal: 1, on: 'blackjack', test: (e) => e.type === 'natural', xp: 130, cash: 35 },
  { id: 'doubled', emoji: '✌️', text: 'Win a blackjack hand you doubled down on', goal: 1, on: 'blackjack', test: (e) => e.type === 'double', xp: 110, cash: 25 },
  { id: 'sidebet', emoji: '🎲', text: 'Win a blackjack side bet (Pairs or 21+3)', goal: 1, on: 'blackjack', test: (e) => e.type === 'sidebet', xp: 120, cash: 30 },
  { id: 'tipper', emoji: '💝', text: 'Tip the blackjack dealer', goal: 1, on: 'blackjack', test: (e) => e.type === 'tip', xp: 50, cash: 10 },
];
const SWEEP = { xp: 100, cash: 50 }; // all three done
const ORDER = ['jackpot', 'gold', 'silver', 'bronze'];

// ---------- achievements (each one a trophy on the shelf) ----------
export const ACHIEVEMENTS = [
  { id: 'firstwin', name: "Beginner's Luck", desc: 'Win a spin', kind: 'chip', tier: 'bronze', on: 'spin', test: (e) => e.net > 0 },
  { id: 'straight', name: 'Straight Shooter', desc: 'Hit a straight-up number', kind: 'cup', tier: 'silver', on: 'spin', test: (e) => e.straight },
  { id: 'jackpot', name: 'Jackpot', desc: 'Get 20× your stake back on one spin', kind: 'star', tier: 'gold', on: 'spin', test: (e) => e.multiple >= 20 },
  { id: 'whale', name: 'Whale Watching', desc: 'Bet $10,000 on one spin', kind: 'chip', tier: 'gold', on: 'spin', test: (e) => e.staked >= 10000 },
  { id: 'broke', name: 'Rock Bottom', desc: 'Hit $0', kind: 'cup', tier: 'bronze', on: 'broke' },
  { id: 'dishes', name: 'Dishpan Hands', desc: 'Wash off a bar tab', kind: 'cup', tier: 'bronze', on: 'dishes' },
  { id: 'dragon', name: 'Dragon Tamer', desc: 'Trigger free spins on the slots', kind: 'star', tier: 'silver', on: 'freespins' },
  { id: 'influencer', name: 'Influencer', desc: 'Take 10 selfies', kind: 'star', tier: 'bronze', on: 'selfie', goal: 10 },
  { id: 'bubbly', name: 'Make It Rain', desc: 'Order a Moët or bigger', kind: 'bottle', tier: 'gold', on: 'drink', test: (e) => e.price >= 2500 },
  { id: 'regular', name: 'Regular', desc: 'Finish 10 daily challenges', kind: 'cup', tier: 'gold', on: 'challenge', goal: 10 },
  { id: 'loyal', name: 'Loyal Customer', desc: 'Redeem a full loyalty card', kind: 'cup', tier: 'silver', on: 'loyalty' },
  { id: 'level10', name: 'High Roller', desc: 'Reach level 10', kind: 'crown', tier: 'gold', on: 'level', test: (e) => e.level >= 10 },
  { id: 'natural', name: 'Natural', desc: 'Get a blackjack', kind: 'chip', tier: 'silver', on: 'blackjack', test: (e) => e.type === 'natural' },
  { id: 'charlie', name: 'Five Card Charlie', desc: 'Win a blackjack hand with 5 or more cards', kind: 'star', tier: 'gold', on: 'blackjack', test: (e) => e.type === 'charlie' },
  { id: 'perfect', name: 'Perfect Pair', desc: 'Hit a perfect pair side bet (25×)', kind: 'chip', tier: 'gold', on: 'blackjack', test: (e) => e.type === 'perfect' },
  { id: 'taken', name: 'Taken', desc: 'Get yourself a date at the roulette table', kind: 'cup', tier: 'silver', on: 'girlfriend', test: (e) => e.type === 'yes' },
  { id: 'firstdate', name: 'Dinner for Two', desc: 'Take your date on a date', kind: 'bottle', tier: 'bronze', on: 'girlfriend', test: (e) => e.type === 'date' },
  { id: 'married', name: 'Married in Vegas', desc: 'Propose, and get married (Dave will be there)', kind: 'crown', tier: 'gold', on: 'girlfriend', test: (e) => e.type === 'married' },
  { id: 'heartbreaker', name: 'Heartbreaker', desc: 'End it. Over text, obviously.', kind: 'cup', tier: 'bronze', on: 'girlfriend', test: (e) => e.type === 'breakup' },
  { id: 'slapped', name: 'Caught', desc: 'Get slapped for flirting in front of your date', kind: 'star', tier: 'bronze', on: 'girlfriend', test: (e) => e.type === 'slapped' },
  { id: 'dumped', name: 'Dumped by Text', desc: 'Get dumped. By text. 💔', kind: 'cup', tier: 'bronze', on: 'girlfriend', test: (e) => e.type === 'dumped' },
  { id: 'ufo', name: 'Close Encounter', desc: 'Have your chips abducted by a UFO', kind: 'star', tier: 'silver', on: 'ufo' },
  { id: 'counted', name: 'Counted Out', desc: 'Get walked out of blackjack by the pit boss', kind: 'cup', tier: 'bronze', on: 'blackjack', test: (e) => e.type === 'counted' },
  { id: 'sticky', name: 'Sticky Fingers', desc: "Get caught pocketing a high roller's chips", kind: 'chip', tier: 'bronze', on: 'happening', test: (e) => e.type === 'stack' && e.choice === 'caught' },
  { id: 'idiot', name: 'Biggest Idiot', desc: 'Beat your own #1 on the Leaderboard of Shame (📉 Stonks)', kind: 'crown', tier: 'bronze', on: 'shame' },
  { id: 'oldsport', name: 'Old Sport', desc: 'Win a side bet against Preston Goldworth III', kind: 'chip', tier: 'silver', on: 'rival', test: (e) => e.type === 'win' },
  { id: 'signet', name: 'Signet Ring', desc: "Win the duel and Preston's family ring. He'll be fine. He has staff.", kind: 'crown', tier: 'gold', on: 'rival', test: (e) => e.type === 'duel-won' },
  { id: 'shareholder', name: 'Shareholder', desc: 'Buy 1% of Club Jackpot (🏛️ The House)', kind: 'chip', tier: 'bronze', on: 'house', test: (e) => e.type === 'share' },
  { id: 'thehouse', name: 'The House Always Wins', desc: 'Own 51% of the casino. The keys are in the drawer.', kind: 'crown', tier: 'gold', on: 'house', test: (e) => e.type === 'owner' },
  { id: 'lucid', name: 'Lucid', desc: 'Pass out, and pick your own pocket in the dream (you are the ball)', kind: 'star', tier: 'silver', on: 'dream', test: (e) => e.settled },
  { id: 'eight', name: 'Eight Seconds', desc: "Stay on Ol' Payout, the mechanical bull, for 8 seconds", kind: 'star', tier: 'silver', on: 'rodeo', test: (e) => e.type === 'eight' },
  { id: 'wrongnumber', name: 'Wrong Number', desc: 'Let your phone drunk-text someone. It has opinions.', kind: 'chip', tier: 'bronze', on: 'drunkdial' },
  { id: 'ragrets', name: 'No Ragrets', desc: "Wake up with a tattoo you don't remember getting", kind: 'star', tier: 'silver', on: 'tattoo' },
  { id: 'fratlegend', name: 'Frat Legend', desc: 'Beat Dave at beer pong, missing no more than 3 throws', kind: 'cup', tier: 'gold', on: 'pong', test: (e) => e.type === 'win' && e.misses <= 3 },
  { id: 'heist', name: "Ocean's Eleventy", desc: "Pull off Dave's big score and get away clean", kind: 'crown', tier: 'gold', on: 'heist', test: (e) => e.type === 'success' },
  { id: 'primetime', name: 'Prime Time', desc: 'Walk off Wheel of Misfortune richer than you walked on', kind: 'star', tier: 'gold', on: 'show', test: (e) => e.type === 'win' },
  { id: 'goatparent', name: 'Goat Parent', desc: 'Get a goat of your own (📱 → 🐐 Goat)', kind: 'cup', tier: 'bronze', on: 'goat', test: (e) => e.type === 'adopt' },
  { id: 'thegoat', name: 'G.O.A.T.', desc: 'Win the Goat Derby with your own goat', kind: 'crown', tier: 'gold', on: 'goat', test: (e) => e.type === 'win' },
  { id: 'brainrot', name: 'Smooth Brain', desc: 'Watch 100 clips on 🌀 Rot. In one go is fine. In one go is worse.', kind: 'chip', tier: 'silver', on: 'reels', test: (e) => e.watched >= 100 },
];
const ACH_XP = 150;
const KIND_EMOJI = { cup: '🏆', star: '⭐', chip: '🪙', bottle: '🍾', crown: '👑' };

// ---------- the loyalty card ----------
export const STAMP_EVERY = 100; // $ lost per stamp
export const CARD_SIZE = 10;

// ---------- level perks ----------
export const PERKS = [
  { id: 'booth', level: 5, emoji: '🛋️', name: 'VIP booth', desc: 'Bottle service is 20% off. You sit on velvet now.' },
  { id: 'highroller', level: 10, emoji: '🎩', name: 'High-roller table', desc: 'Red velvet felt and velvet ropes. Minimum $100 a spin, ×1.5 XP.', toggle: true },
  { id: 'highlimit', level: 12, emoji: '🥂', name: 'High-limit blackjack', desc: 'Burgundy felt, Madame Vivienne dealing, regulars betting 10×. Minimum $500 a hand, ×1.5 XP.', toggle: true },
  { id: 'whale', level: 15, emoji: '🐋', name: 'Whale mode', desc: 'Enormous chips and an inflatable whale. Minimum $1,000 a spin, ×2 XP.', toggle: true },
];
export const BOOTH_DISCOUNT = 0.2;

// the same three challenges for everyone on the same day
function dailyPick(date) {
  let h = 2166136261;
  for (const ch of date) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  const rnd = () => ((h = Math.imul(h ^ (h >>> 15), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909)) >>> 0) / 2 ** 32;
  const pool = CHALLENGES.map((c) => c.id);
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, 3);
}

/**
 * @param levels   { level(), bonus(xp) }
 * @param wallet   { gift(v) }
 * @param flair    { trophy(kind, tier, { when, onUp }), stampCard(onDone) }
 * @param onChange ()    something on the Goals tab changed
 * @param onPerks  ()    a perk was switched on or off (or unlocked)
 */
export function createGoals({ store, levels, wallet, toast, sound, flair, onChange, onPerks }) {
  let day = store.get('fr.goals.day', null);
  const earned = store.get('fr.goals.ach', {});
  const counts = store.get('fr.goals.count', {});
  const card = store.get('fr.loyalty', { lost: 0, stamps: 0, redeemed: 0 });
  const perkOn = store.get('fr.perks', {});
  let streak = 0;

  const save = () => {
    store.set('fr.goals.day', day);
    store.set('fr.goals.ach', earned);
    store.set('fr.goals.count', counts);
    store.set('fr.loyalty', card);
    store.set('fr.perks', perkOn);
  };
  const fresh = () => {
    if (day?.date === today()) return;
    day = { date: today(), ids: dailyPick(today()), prog: {}, done: {}, swept: false };
    save();
  };
  fresh();

  // ---------- rewards ----------
  function completeChallenge(c) {
    day.done[c.id] = true;
    levels.bonus(c.xp);
    wallet.gift(c.cash);
    sound.blip(880, 0.1, 'triangle', 0.1);
    sound.blip(1320, 0.16, 'triangle', 0.1, 0.1);
    toast(`✅ Challenge done: ${c.text.replace(/\. .*$/, '')}! +${c.xp} XP, +${money(c.cash)} to your wallet`);
    handle('challenge', {});
    if (!day.swept && day.ids.every((id) => day.done[id])) {
      day.swept = true;
      setTimeout(() => {
        levels.bonus(SWEEP.xp);
        wallet.gift(SWEEP.cash);
        toast(`🌟 All three challenges done today! Bonus: +${SWEEP.xp} XP and ${money(SWEEP.cash)}`);
      }, 2200);
    }
  }

  function unlock(a) {
    earned[a.id] = Date.now();
    levels.bonus(ACH_XP);
    // (it's yours now; the fanfare comes with the trophy, which waits its turn: for the one before it, for
    // somewhere to stand at Dragon Rush, and till your three cards, the one
    // you kept, or the kitchen's tablet, are out of your face)
    flair.trophy(a.kind, a.tier, {
      when: () => !powerups.holding() && !powerups.inHand() && !document.body.classList.contains('kitchen-on'),
      onUp() {
        sound.blip(660, 0.15, 'triangle', 0.12);
        sound.blip(990, 0.15, 'triangle', 0.12, 0.12);
        sound.blip(1320, 0.3, 'triangle', 0.12, 0.24);
        setTimeout(() => toast(`🏆 Achievement unlocked: ${a.name}! +${ACH_XP} XP. It's on your shelf in 📱 → 🏆 Goals.`), 400);
      },
    });
  }

  // ---------- listening ----------
  function handle(name, e) {
    fresh();
    const ctx = { streak };
    for (const id of day.ids) {
      const c = CHALLENGES.find((x) => x.id === id);
      if (!c || c.on !== name || day.done[id] || (c.test && !c.test(e, ctx))) continue;
      day.prog[id] = (day.prog[id] || 0) + 1;
      if (day.prog[id] >= c.goal) completeChallenge(c);
    }
    for (const a of ACHIEVEMENTS) {
      if (a.on !== name || earned[a.id] || (a.test && !a.test(e, ctx))) continue;
      if (a.goal) {
        counts[a.id] = (counts[a.id] || 0) + 1;
        if (counts[a.id] < a.goal) continue;
      }
      unlock(a);
    }
    save();
    onChange?.();
  }

  on('spin', (e) => {
    streak = e.net > 0 ? streak + 1 : e.net < 0 ? 0 : streak;
    // every $100 you lose is a stamp on your loyalty card
    if (e.net < 0 && card.stamps < CARD_SIZE) {
      card.lost += -e.net;
      const before = card.stamps;
      while (card.lost >= STAMP_EVERY && card.stamps < CARD_SIZE) {
        card.lost -= STAMP_EVERY;
        card.stamps++;
      }
      if (card.stamps === CARD_SIZE) card.lost = 0;
      if (card.stamps > before && card.stamps === CARD_SIZE) {
        setTimeout(() => toast('🎟️ Your loyalty card is full! Redeem it in 📱 → 🏆 Goals.'), 2500);
      }
    }
    handle('spin', e);
  });
  for (const name of ['drink', 'selfie', 'food', 'cashout', 'buy', 'freespins', 'dishes', 'broke', 'level', 'blackjack', 'ufo', 'girlfriend', 'happening', 'shame', 'rival', 'rodeo', 'house', 'drunkdial', 'tattoo', 'dream', 'pong', 'heist', 'show', 'goat', 'reels']) on(name, (e) => handle(name, e));

  // ---------- perks ----------
  const unlocked = (p) => levels.level() >= p.level;
  const perk = (id) => {
    const p = PERKS.find((x) => x.id === id);
    return !!p && unlocked(p) && (!p.toggle || !!perkOn[id]);
  };

  // ---------- the Goals tab ----------
  // ---------- 🃏 your deck ----------
  // every card you've kept, the rarest first, and a gap for each that's still out there. (There's one we
  // don't mention till you have it.) The same ones hang framed on the hall's south wall: cardwall3d.js
  function deckHtml() {
    const d = powerups.deck();
    if (!d) return '';
    const all = CARDS.filter((c) => !c.secret || d.has(c.id));
    const mine = all.filter((c) => d.has(c.id)).length;
    const cap = d.cap();
    const paid = Math.min(cap, d.paid());
    const rows = Object.keys(RARITIES).sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b)).map((r) => {
      const list = all.filter((c) => c.rarity === r);
      const got = list.filter((c) => d.has(c.id));
      const gone = list.length - got.length;
      return `<div class="gl-rar" style="--rar:${RARITIES[r].color}">
        <div class="gl-rar-head"><b>${RARITIES[r].name}</b><small>${got.length} / ${list.length}</small></div>
        <div class="gl-deck">${got.map((c) => {
          const n = d.rank(c.id);
          return `<div class="gl-pu"><i class="gl-pu-pic">${c.emoji}</i><div><b>${c.name}${c.ranks > 1 ? ` <em>${NUMERAL[n]} of ${NUMERAL[c.ranks]}</em>` : ''}</b>
            <small>${textAt(c, n)}</small>${d.resting(c.id) ? '<small class="gl-rest">Today\'s card money is all paid out. Back at midnight.</small>' : ''}</div></div>`;
        }).join('')}${gone ? `<div class="gl-gone">${'<i>?</i>'.repeat(gone)}</div>` : ''}</div>
      </div>`;
    });
    return `
      <h4>Your power-ups <small>${mine} / ${all.length}</small></h4>
      <div class="gl-cap"><div><b>Card money today</b><small>${money(paid)} of ${money(cap)}</small></div>
        <div class="gl-bar"><i style="width:${(paid / cap) * 100}%"></i></div>
        <small>${paid >= cap ? 'All paid out. The cards that pay are resting till midnight.' : `The cards that pay share one pot: $500 a day for every level you have.`}</small></div>
      ${mine ? '' : '<p class="st-note">Nothing yet. Level up and three cards turn up in front of you: keep one.</p>'}
      ${rows.join('')}
      <p class="st-note">They hang framed in the hall too, in the middle of the south wall between the beer pong and the kitchen. Click one to take it down.</p>`;
  }

  function html() {
    fresh();
    const lvl = levels.level();
    const chs = day.ids.map((id) => CHALLENGES.find((c) => c.id === id)).filter(Boolean);
    const got = ACHIEVEMENTS.filter((a) => earned[a.id]).length;
    return `
      <h4>Today's challenges <small>(new ones at midnight)</small></h4>
      <div class="gl-list">${chs
        .map((c) => {
          const n = Math.min(c.goal, day.prog[c.id] || 0);
          const done = !!day.done[c.id];
          return `<div class="gl-ch${done ? ' done' : ''}">
            <span class="gl-emoji">${c.emoji}</span>
            <div class="gl-main"><b>${c.text}</b>
              <div class="gl-bar"><i style="width:${((done ? c.goal : n) / c.goal) * 100}%"></i></div>
              <small>${done ? 'Done!' : `${n} / ${c.goal}`} · +${c.xp} XP · +${money(c.cash)} 👛</small></div>
            <span class="gl-check">${done ? '✓' : ''}</span>
          </div>`;
        })
        .join('')}</div>
      <p class="st-note">${day.swept ? '🌟 All three done today. Show-off.' : `Finish all three for a bonus: +${SWEEP.xp} XP and ${money(SWEEP.cash)}.`}</p>

      ${deckHtml()}

      <h4>Loyalty card</h4>
      <div class="gl-card${card.stamps >= CARD_SIZE ? ' full' : ''}">
        <div class="gl-card-head"><b>🎟️ Club Jackpot Rewards</b><small>One stamp for every ${money(STAMP_EVERY)} you lose</small></div>
        <div class="gl-stamps">${Array.from({ length: CARD_SIZE }, (_, i) => `<i class="${i < card.stamps ? 'on' : ''}">${i < card.stamps ? '★' : i + 1}</i>`).join('')}</div>
        <div class="gl-card-foot">
          <small>${card.stamps >= CARD_SIZE ? powerups.has('loyalty') ? `Full! Ask for the envelope. (${money(powerups.fx('loyalty').pays)}. Tell no one.)` : 'Full! Redeem it for a fabulous prize.' : `Lose ${money(STAMP_EVERY - card.lost)} more for the next stamp.`}${card.redeemed ? ` Redeemed ${card.redeemed}×.` : ''}</small>
          <button type="button" class="btn gold gl-redeem" data-redeem ${card.stamps >= CARD_SIZE ? '' : 'disabled'}>Redeem</button>
        </div>
      </div>

      <h4>Level perks</h4>
      <div class="st-prefs gl-perks">${PERKS.map((p) => {
        const open = lvl >= p.level;
        if (!open) return `<div class="st-pref gl-locked"><span><b>${p.emoji} ${p.name}</b><small>${p.desc}</small></span><em>🔒 Level ${p.level}</em></div>`;
        if (!p.toggle) return `<div class="st-pref"><span><b>${p.emoji} ${p.name}</b><small>${p.desc}</small></span><em class="gl-on">✓ Active</em></div>`;
        return `<label class="st-pref"><span><b>${p.emoji} ${p.name}</b><small>${p.desc}</small></span>
          <input type="checkbox" data-perk="${p.id}" ${perkOn[p.id] ? 'checked' : ''}><i class="st-switch"></i></label>`;
      }).join('')}</div>

      <h4>Achievements <small>${got} / ${ACHIEVEMENTS.length} · +${ACH_XP} XP each</small></h4>
      <div class="gl-achs">${ACHIEVEMENTS.map((a) => {
        const has = !!earned[a.id];
        const prog = a.goal && !has ? ` (${Math.min(a.goal, counts[a.id] || 0)}/${a.goal})` : '';
        return `<div class="gl-ach${has ? ' got' : ''} tier-${a.tier}"><span>${has ? KIND_EMOJI[a.kind] : '🔒'}</span><b>${a.name}</b><small>${a.desc}${prog}</small></div>`;
      }).join('')}</div>`;
  }

  /** A click or change on the Goals tab; true if it was ours. */
  function input(t) {
    if (t.dataset.perk) {
      perkOn[t.dataset.perk] = t.checked;
      save();
      sound.blip(t.checked ? 1000 : 600, 0.05, 'triangle', 0.08);
      onPerks?.();
      return true;
    }
    if (t.dataset.redeem != null) {
      if (card.stamps < CARD_SIZE) return true;
      card.stamps = 0;
      card.lost = 0;
      card.redeemed++;
      save();
      onChange?.();
      flair.stampCard(() => {
        // (unless somebody at the desk owes you a favour: 🎟️ Loyalty Fraud)
        const got = powerups.money(powerups.fx('loyalty')?.pays ?? 0, 'loyalty');
        if (got) wallet.gift(got);
        paidOut('loyalty', got, { line: 'To your wallet. Tell no one' });
        toast(got ? `🎟️ You redeemed 10 stamps for: ${money(got)}, in an envelope, to your wallet. This never happened.` : '🎟️ You redeemed 10 stamps for: absolutely nothing. Thank you for your loyalty!');
        setTimeout(() => handle('loyalty', {}), 2400); // once the card has gone
      });
      return true;
    }
    return false;
  }

  return {
    html,
    input,
    perk,
    /** for the trophy shelf */
    trophies: () => ACHIEVEMENTS.map((a) => ({ kind: a.kind, tier: a.tier, earned: !!earned[a.id] })),
  };
}
