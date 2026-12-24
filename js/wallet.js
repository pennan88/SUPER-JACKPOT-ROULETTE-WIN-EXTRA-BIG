// 👛 Your wallet: the only money the store takes. You fill it by cashing out chips from the
// casino, but only so much per day (more as you level up). Fake cards buy chips, not crowns.

const today = () => new Date().toDateString();

/** $ in chips for every $1 in the wallet. */
export const RATE = 10;

/** How much you may cash out per day at a level. */
export const dailyLimit = (level) => 200 + 100 * level;

/**
 * @param level () => your current level
 * @param more  () => $ a day on top of that (👖 Deep Pockets)
 * @param rate  () => $ in chips for every $1 in the wallet, today (💱 Friend at the Cage)
 */
export function createWallet({ store, level, more = () => 0, rate = () => RATE }) {
  let cash = store.get('fr.wallet', 0);
  let day = store.get('fr.wallet.day', { date: today(), out: 0 });
  let flying = 0; // cashed out, still flying into the wallet: yours, but not spendable till it lands
  const save = () => {
    store.set('fr.wallet', cash);
    store.set('fr.wallet.day', day);
  };
  // a new day, a new limit (midnight, your time)
  const fresh = () => {
    if (day.date !== today()) day = { date: today(), out: 0 };
  };

  const limit = (l = level()) => dailyLimit(l) + more();
  const left = () => {
    fresh();
    return Math.max(0, limit() - day.out);
  };

  return {
    /** What you can spend right now (not the bills still in the air). */
    cash: () => cash - flying,
    /** What you may cash out a day (at a level: the next one's, say). */
    limit,
    left,
    rate,
    /** Put up to `amount` wallet dollars in (costing amount × rate() in chips); returns what went in.
     *  With `fly`, it's on its way: saved (close the tab and it's still yours) but only spendable once
     *  you call landed(n), so the store, the goats and the jeweller can't spend bills still in the air. */
    withdraw(amount, fly = false) {
      const n = Math.max(0, Math.min(Math.floor(amount), left()));
      cash += n;
      day.out += n;
      if (fly) flying += n;
      save();
      return n;
    },
    /** The bills from withdraw(n, true) are in the wallet. */
    landed(n) {
      flying = Math.max(0, flying - n);
    },
    /** A reward: straight into the wallet, not counted against the daily limit. */
    gift(v) {
      cash += v;
      save();
    },
    spend(v) {
      cash -= v;
      save();
    },
  };
}
