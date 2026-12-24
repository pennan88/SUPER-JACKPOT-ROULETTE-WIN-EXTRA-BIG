// 🍸 DRINKS, an app on your phone: what you've had, a glass of water, your tab, and the way to the menu
// (which is a real one, in your hands: vip.js). The same as the coaster on your table, from anywhere.

import { waterPrice } from './worldcards.js';

/** sore: () => you've a hangover. The rest: booze.js, tab.js, vip.js and the phone. */
export function createDrinksApp({ booze, tab, vip, phone, balance, sore }) {
  const html = (header) => {
    const b = booze.info();
    const t = tab.says();
    const water = waterPrice();
    return `${header('🍸 Drinks', `the waiter’s free. The menu isn’t. ${water ? 'Neither is water' : 'Your water is, though'}`)}
      <div class="ph-scroll dr-app">
        <div class="da-glasses">${b.count ? b.drinks.slice(-12).map((d) => `<span>${d}</span>`).join('') : '<small>Nothing yet tonight. The waiter is worried about you.</small>'}</div>
        <div class="da-level"><b>${b.face} ${b.level}</b><span>${b.count} drink${b.count === 1 ? '' : 's'}</span></div>
        <div class="da-meter" role="img" aria-label="Tipsy-meter: ${Math.round(b.k * 100)}%"><i style="width:${b.k * 100}%"></i></div>
        ${sore() ? '<p class="st-note">🤕 You’re hungover. Water fixes it.</p>' : ''}
        <button type="button" class="btn gold wide" data-da="menu">🍾 The menu, and bottle service</button>
        <button type="button" class="btn wide" data-da="water"${balance() < water ? ' disabled' : ''}>💧 A glass of water · ${water ? `$${water}` : 'free'}</button>
        <button type="button" class="btn wide" data-da="tab"${t ? '' : ' disabled'}>🧾 ${t ? `Settle your tab · ${t}` : 'Nothing on your tab'}</button>
      </div>`;
  };
  return {
    id: 'drinks',
    label: 'Drinks',
    emoji: '🍸',
    html,
    click(b) {
      const a = b.dataset.da;
      if (!a) return false;
      if (a === 'water') {
        booze.water();
        phone()?.refresh('drinks');
        return true;
      }
      phone()?.close(); // (you need your hands for the menu, and the waiter has words about the tab)
      setTimeout(() => (a === 'menu' ? vip.open() : tab.pay()), 350);
      return true;
    },
  };
}
