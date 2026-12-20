// 🎩 Preston Goldworth III, the maths: how much he bets, which colour he takes, who wins, and where
// the feud is at. Pure functions, no DOM, no three, so scripts/check-rival.mjs can run them in node.
//
// The feud, saved as 'fr.rival':
//   act 1  side bets and taunts
//   act 2  (5 offers in) he also flirts with your date
//   act 3  (10 offers in) THE DUEL: his signet ring against a big chunk of your chips, until you win it
//   act 4  you won the ring. He clears glasses now.

export const HUMBLED = 4;
export const fresh = () => ({ act: 1, offers: 0, record: { w: 0, l: 0 }, ring: false, hat: null, pending: null, texts: [], lastRead: 0 });

/** Which act a number of offers (accepted, declined, Dave'd or let lapse) gets you to. */
export const actFor = (offers) => (offers >= 10 ? 3 : offers >= 5 ? 2 : 1);

/** A side bet: about a tenth of your chips, in tens ($2,000 → $200), $10 to $5,000. */
export const stake = (balance) => Math.min(5000, Math.max(10, Math.round(balance / 100) * 10));

/** The duel: "a big chunk". */
export const duelStake = (balance) => Math.floor((balance * 0.4) / 10) * 10;

/** He takes the colour you're NOT on most (black if you're on neither, as is tradition). */
export const hisColour = (red = 0, black = 0) => (black > red ? 'red' : 'black');

/** 'you' | 'him' | 'zero' (0 is his too: house rules, old sport) */
export const outcome = (his, colour) => (colour === 'green' ? 'zero' : colour === his ? 'him' : 'you');

/**
 * The feud moves on: after an offer you answered ('offer'), one you let run out by saying nothing
 * or spinning instead ('lapse': he took that as a no, and he remembers), or a settled bet ({ result, duel }).
 */
export function feud(s, ev) {
  if (ev === 'offer' || ev === 'lapse') return { ...s, offers: s.offers + 1, act: s.act >= 3 ? s.act : actFor(s.offers + 1) };
  const won = ev.result === 'you';
  const next = { ...s, record: { w: s.record.w + (won ? 1 : 0), l: s.record.l + (won ? 0 : 1) } };
  if (ev.duel && won) Object.assign(next, { act: HUMBLED, ring: true });
  return next;
}
