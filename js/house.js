// 👑 BECOME THE HOUSE: the endgame. The 🏛️ The House app on your phone sells you Club Jackpot,
// 1% at a time, each share pricier than the last. Shares pay a dividend once a minute (a cut of
// what other gamblers lose; the wheel stays fair, the other gamblers just aren't very good).
// At 51% you own the place: rename it, fire the waiter, ban Preston and Dave (Dave comes anyway),
// pick the felt, set the house edge (your dividend, not the odds). Then Preston Goldworth III
// starts buying you out through shell companies. The maths lives in house-math.js.

import { emit } from './events.js';
import { celebrate } from './fx.js';
import { FELTS } from './scenery.js';
import { OWN, DROP_TO, sharePrice, costBetween, dividend, EDGE, defendCost, cashBribe, boardVote, cleanName } from './house-math.js';

const money = (n) => '$' + Math.round(n).toLocaleString('en-US');
const pick = (a) => a[(Math.random() * a.length) | 0];
const rand = (a, b) => a + Math.random() * (b - a);
const TICK = 60000; // the dividend, once a minute (while the tab is showing)
const nextRaid = () => Math.round(rand(12, 25)); // minutes of owning it before Preston tries again

// ---------- 💬 words ----------
const EDGE_INFO = {
  generous: { label: '😇 Generous', line: 'Free shrimp at every table. The accountants are weeping into it.' },
  standard: { label: '😐 Standard', line: 'The usual. The wheel is fair. The drinks are watered.' },
  greedy: { label: '😈 Greedy', line: 'The chairs are 4% less comfortable. People leave faster, and lighter.' },
};
const FELT_NAMES = { classic: 'Classic', highroller: 'Velvet', royal: 'Royal', flamingo: 'Flamingo', midnight: 'Midnight', aubergine: 'Aubergine' };
const STAFF = [
  { id: 'waiter', who: '🍸 The waiter', fire: '🔥 Fire', hire: '🤝 Rehire', on: 'Thirty-second laps. Drinks: free. Eye contact: never.', off: 'Fired. He took the tray. He left the moustache wax.' },
  { id: 'preston', who: '🎩 Preston Goldworth III', fire: '🚪 Ban', hire: '🔓 Let back in', on: 'Allowed on the premises. Unfortunately.', off: 'Banned. Hired a man to stand outside and look disappointed.' },
  { id: 'dave', who: '🍺 Dave', fire: '🚫 Ban', hire: '🔓 Unban', on: 'A regular. Owes the casino money. Owes you money.', off: 'Banned. Has acquired a moustache.' },
];
const FIRED_TOAST = {
  waiter: '🍸 You fired the waiter. He\'ll be by to collect his things.',
  preston: '🎩 Preston is banned from the premises. Security has his portrait. He sent them a better one.',
  dave: '🍺 Dave is banned. Security has his photo. Security has also lent him $20.',
};
const MOUSTACHE = [
  '🥸 A man in a fake moustache sits on the roulette table. "Name\'s… Steve." It\'s Dave.',
  '🥸 "Dave? Never heard of him. I\'m his cousin, Dave." The moustache is drawn on.',
  '🥸 Dave is back, in a moustache and a lanyard that says VISITOR. Security waves him through.',
];
const BOARD = [
  { who: '👵 Grandma Edna', role: 'board secretary since 1961', gift: '🍪 Praise her cookies', yes: '"Such a polite young thing." ✅', no: '"Preston brought macarons." ❌' },
  { who: '🍺 Dave', role: 'has a seat. Nobody knows how.', gift: '🍺 Buy him a pint', yes: '"For you, bro? Anything. Was it a pint?" ✅', no: '"Preston said he\'d lend me fifty." ❌' },
  { who: '📎 Gary from Accounting', role: 'has never once smiled', gift: '📎 A really nice stapler', yes: '"…Acceptable stapling." ✅', no: '"I dislike everyone equally. No." ❌' },
];
const ENVELOPE = ['pockets the envelope without blinking ✅', 'counts it under the table ✅', '"I have always believed in you." ✅'];

/**
 * @param stage      where the takeover card sits (over the roulette table)
 * @param take(amount, to) / give(amount, from)  chips off your rack and back (false: mid-spin or broke)
 * @param isIdle(ignorePhone)  nothing else is going on at the table
 * @param phone()    the phone, once there is one
 * @param waiter     the drinks waiter: staff(onDuty, box)
 * @param setFelt(style), baseFelt()  the roulette felt, and what it would be without you (the perks)
 * @param dave       here() → he's at the table
 */
export function createHouse({ store, sound, toast, stage, getBalance, take, give, isIdle, phone, waiter, setFelt, baseFelt, dave }) {
  const state = { shares: 0, edge: 'standard', name: '', felt: 'classic', fired: {}, ever: false, mins: 0, next: nextRaid(), paid: 0, owed: 0, ...store.get('fr.house', {}) };
  const save = () => store.set('fr.house', state);
  const owner = () => state.shares >= OWN;
  const banned = (id) => owner() && !!state.fired[id];
  const refresh = () => phone()?.refresh('house');
  const brand = document.querySelector('.brand-name');
  const brandHtml = brand?.innerHTML;
  const brandPoint = () => {
    const r = brand?.getBoundingClientRect();
    return r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : { x: 80, y: 30 };
  };

  // ---------- 🪧 everything an owner changes (and Preston changes back) ----------
  function apply() {
    if (brand) {
      if (owner() && state.name) {
        const em = document.createElement('em');
        em.textContent = 'Under New Management';
        brand.replaceChildren(state.name + ' ', em); // text, never HTML
      } else brand.innerHTML = brandHtml;
    }
    felt();
    waiter.staff(!banned('waiter'));
  }
  function felt() {
    setFelt(owner() && state.felt !== 'classic' ? state.felt : baseFelt());
  }

  // ---------- 📈 buying in ----------
  function buy() {
    if (owner()) return toast('🏛️ You already own it. Buying more would just be showing off.');
    const price = sharePrice(state.shares);
    if (getBalance() < price) return toast(`🏛️ The next 1% costs ${money(price)}. You have ${money(getBalance())}. The board has seen your balance. The board laughed.`);
    if (!take(price, { x: innerWidth / 2, y: 70 })) return toast('🎡 Not while the ball is rolling. The board has standards.');
    state.shares++;
    save();
    sound.cash();
    emit('house', { type: 'share' });
    if (state.shares === 1) toast('🏛️ You own 1% of Club Jackpot. You may now say "we" about the casino.');
    else if (state.shares === 25) toast('🏛️ 25%. The staff have started calling you "sir". Ironically, for now.');
    else if (state.shares === OWN - 1) toast('🏛️ 50%. One more share. The old owner has started packing.');
    if (owner()) crowned();
    refresh();
  }

  function crowned() {
    state.mins = 0;
    state.next = nextRaid();
    const first = !state.ever;
    state.ever = true;
    save();
    apply();
    emit('house', { type: 'owner' });
    phone()?.close();
    if (!first) return toast("👑 Back in charge. Preston's portrait comes down off the wall again.");
    setTimeout(() => {
      celebrate({ net: costBetween(0), level: 3, origin: brandPoint() });
      [523, 659, 784, 1047, 1319].forEach((f, i) => sound.blip(f, 0.25, 'triangle', 0.1, i * 0.12));
      toast('🔑 The old owner, on the way out: "The keys are in the drawer. So is Dave."');
    }, 500);
  }

  // ---------- 💸 the dividend ----------
  let paidThisSession = false;
  function tick() {
    if (document.hidden || !state.shares) return;
    state.owed += dividend(state.shares, owner() ? state.edge : 'standard');
    if (owner()) state.mins++;
    save();
    if (state.owed && isIdle(true)) pay(); // never mid-spin: it waits in the safe until the ball stops
    if (owner() && state.mins >= state.next && !card && isIdle()) takeover();
  }
  function pay() {
    const v = state.owed;
    state.owed = 0;
    state.paid += v;
    save();
    give(v, brandPoint());
    if (!paidThisSession) toast(`🏛️ Dividend: +${money(v)}. Other people's bad decisions, paid monthly. Well, minutely.`);
    paidThisSession = true;
    refresh();
  }
  setInterval(tick, TICK);

  // ---------- 🥸 a banned Dave still turns up ----------
  let daveWas = dave.here();
  setInterval(() => {
    const here = dave.here();
    if (here && !daveWas && banned('dave')) toast(pick(MOUSTACHE));
    daveWas = here;
  }, 2000);

  // ---------- 🦈 the hostile takeover ----------
  let card = null;
  let picks = ['gift', 'gift', 'gift'];
  function takeover() {
    if (card || !owner()) return;
    picks = ['gift', 'gift', 'gift'];
    card = document.createElement('div');
    card.className = 'gf-talk rival-talk house-talk';
    card.addEventListener('click', (e) => {
      const b = e.target.closest('[data-ht]');
      if (b && !b.disabled) answer(b.dataset.ht);
    });
    stage.appendChild(card);
    ask();
    for (let i = 0; i < 3; i++) sound.blip(220 - i * 30, 0.25, 'sawtooth', 0.05, i * 0.22); // the Jaws bit
    emit('house', { type: 'takeover' });
  }
  function ask() {
    const cost = defendCost();
    card.innerHTML = `
      <div class="gf-who">🦈 HOSTILE TAKEOVER</div>
      <p>"Old sport. I've been buying your shares through seventeen shell companies. Most of them are called Goldworth. Sell me 5%, or face the board."</p>
      <small class="gf-warn">Lose and you drop to ${DROP_TO}%: no owner powers until you buy back in.${banned('preston') ? ' (You banned him from the premises, not from the stock market.)' : ''}</small>
      <div class="gf-lines">
        <button type="button" class="btn" data-ht="defend"${getBalance() < cost ? ' disabled' : ''}>🛡️ Buy back 5% at a premium: ${money(cost)}</button>
        <button type="button" class="btn" data-ht="board">🗳️ Call a board vote</button>
        <button type="button" class="btn" data-ht="fold">🏳️ Let him have it</button>
      </div>`;
  }
  function boardHtml() {
    const cost = picks.filter((p) => p === 'cash').length * cashBribe();
    card.innerHTML = `
      <div class="gf-who">🗳️ THE BOARD OF CLUB JACKPOT</div>
      <p>Bribe them. A brown envelope always works; a gift works half the time. You need 2 of 3.</p>
      ${BOARD.map((m, i) => `
        <div class="ht-member"><b>${m.who}</b> <small>${m.role}</small>
          <div class="ht-pick">
            <button type="button" class="btn${picks[i] === 'cash' ? ' on' : ''}" data-ht="cash:${i}">💵 ${money(cashBribe())}</button>
            <button type="button" class="btn${picks[i] === 'gift' ? ' on' : ''}" data-ht="gift:${i}">${m.gift}</button>
          </div>
        </div>`).join('')}
      <div class="gf-lines"><button type="button" class="btn gold" data-ht="vote"${getBalance() < cost ? ' disabled' : ''}>🗳️ Vote${cost ? `: ${money(cost)} in envelopes` : ' (free, and risky)'}</button></div>`;
  }

  function answer(a) {
    sound.blip(900, 0.04, 'sine', 0.05);
    if (a === 'board') return boardHtml();
    const [kind, i] = a.split(':');
    if (i !== undefined) {
      picks[+i] = kind;
      return boardHtml();
    }
    if (a === 'done') return closeCard();
    if (a === 'defend') {
      if (!take(defendCost(), { x: innerWidth / 2, y: 70 })) return toast('🎡 Wait for the ball. Even hostile takeovers wait for the ball.');
      return settle(true, '🛡️ You buy the 5% back at a premium. Preston\'s lawyers bill him for the afternoon.');
    }
    if (a === 'fold') return settle(false, '🏳️ You let him have it. He has the shares framed.');
    if (a === 'vote') {
      const r = boardVote(picks, picks.map(() => Math.random()));
      if (r.cost && !take(r.cost, { x: innerWidth / 2, y: 70 })) return toast('🎡 The envelopes can wait until the ball stops.');
      const lines = BOARD.map((m, i) => `<li>${m.who}: ${r.votes[i] ? (picks[i] === 'cash' ? pick(ENVELOPE) : m.yes) : m.no}</li>`).join('');
      return settle(r.won, r.won ? '🗳️ The board votes with you. Preston storms out. He storms beautifully.' : '🗳️ The board votes with Preston. Gary from Accounting almost smiles.', `<ul class="ht-votes">${lines}</ul>`);
    }
  }

  function settle(won, line, extra = '') {
    if (!won) {
      state.shares = DROP_TO;
      apply();
      sound.blip(196, 0.4, 'sawtooth', 0.06);
      sound.blip(147, 0.6, 'sawtooth', 0.06, 0.3);
    } else [784, 988, 1175].forEach((f, i) => sound.blip(f, 0.16, 'triangle', 0.08, i * 0.1));
    state.mins = 0;
    state.next = nextRaid();
    save();
    emit('house', { type: 'takeover', won });
    card.innerHTML = `
      <div class="gf-who">${won ? '👑 YOU STILL OWN IT' : `🎩 PRESTON OWNS 5%. YOU'RE AT ${DROP_TO}%`}</div>
      ${extra}<p>${line}</p>
      ${won ? '' : `<small class="gf-warn">Buy ${OWN - DROP_TO} shares back in 🏛️ The House to take charge again (${money(costBetween(DROP_TO))}).</small>`}
      <div class="gf-lines"><button type="button" class="btn" data-ht="done">${won ? '😎 Back to work' : '😤 Fine'}</button></div>`;
    refresh();
  }
  function closeCard() {
    card?.remove();
    card = null;
  }

  // ---------- 📱 the app ----------
  const pct = (n) => `${n}%`;
  function shopHtml() {
    const s = state.shares;
    const price = sharePrice(s);
    return `
      <div class="stk-quote"><small>CLUB JACKPOT, INC. · YOUR STAKE</small><b>${pct(s)}</b><span>${owner() ? '👑 Majority owner' : `${OWN - s} more to own it`}</span></div>
      <div class="hs-bar" role="img" aria-label="${s}% of 51%"><i style="width:${Math.min(100, (s / OWN) * 100)}%"></i></div>
      <div class="stk-stats">
        <div><small>💸 Dividend</small><b>${money(dividend(s, owner() ? state.edge : 'standard'))}/min</b></div>
        <div><small>🧾 Paid to you</small><b>${money(state.paid)}</b></div>
      </div>
      ${owner() ? '' : `
        <button type="button" class="btn gold hs-buy" data-hs="buy"${getBalance() < price ? ' disabled' : ''}>📈 Buy 1% for ${money(price)}</button>
        <p class="stk-foot">The whole 51%: ${money(costBetween(s))} to go. Each share costs more than the last: the board has noticed you.</p>`}`;
  }
  function ownerHtml() {
    return `
      <h4 class="hs-h">✏️ The sign out front</h4>
      <div class="hs-row"><input class="hs-name" maxlength="28" placeholder="Your name in lights" value="${state.name}" aria-label="Casino name"><button type="button" class="btn" data-hs="name">Rename</button></div>
      <h4 class="hs-h">🔥 Staff</h4>
      ${STAFF.map((p) => `<div class="hs-staff"><div><b>${p.who}</b><small>${state.fired[p.id] ? p.off : p.on}</small></div>
        <button type="button" class="btn" data-hs="fire:${p.id}">${state.fired[p.id] ? p.hire : p.fire}</button></div>`).join('')}
      <h4 class="hs-h">🎨 Redecorate: the roulette felt</h4>
      <div class="hs-felts">${Object.entries(FELT_NAMES).map(([id, name]) => `<button type="button" class="hs-felt${state.felt === id ? ' on' : ''}" data-hs="felt:${id}" style="--a:${FELTS[id][0]};--b:${FELTS[id][1]}"><i></i>${name}</button>`).join('')}</div>
      <h4 class="hs-h">📈 House edge</h4>
      <div class="msg-tabs hs-edge">${Object.keys(EDGE).map((id) => `<button type="button" class="msg-tab${state.edge === id ? ' on' : ''}" data-hs="edge:${id}">${EDGE_INFO[id].label}</button>`).join('')}</div>
      <p class="stk-foot">${EDGE_INFO[state.edge].line}<br>(Only your dividend changes. The wheel stays fair: we checked. Dave checked. Dave can't count.)</p>`;
  }

  function click(b) {
    const a = b.dataset.hs;
    if (!a) return false;
    const [kind, id] = a.split(':');
    if (kind === 'buy') buy();
    else if (!owner()) return true;
    else if (kind === 'name') {
      const name = cleanName(b.parentElement.querySelector('.hs-name')?.value);
      state.name = name;
      save();
      apply();
      toast(name ? `✏️ The sign now says "${name}". The electrician charged double.` : '✏️ The old sign goes back up. Nobody noticed it was gone.');
      sound.blip(1320, 0.08, 'triangle', 0.06);
    } else if (kind === 'fire') {
      const firing = !state.fired[id];
      state.fired[id] = firing;
      save();
      if (id === 'waiter') waiter.staff(!firing, firing);
      toast(firing ? FIRED_TOAST[id] : `🤝 ${STAFF.find((p) => p.id === id).who.replace(/^\S+ /, '')} is welcome again. Nobody is pleased.`);
      if (firing) {
        sound.blip(330, 0.2, 'square', 0.05);
        emit('house', { type: 'fired', who: id });
      }
    } else if (kind === 'felt' && FELTS[id]) {
      state.felt = id;
      save();
      felt();
      toast(`🎨 The roulette table is now ${FELT_NAMES[id]}. The regulars hate change. They'll live.`);
    } else if (kind === 'edge' && EDGE[id]) {
      state.edge = id;
      save();
      toast(`📈 House edge: ${EDGE_INFO[id].label}. ${EDGE_INFO[id].line}`);
    }
    refresh();
    return true;
  }

  const app = {
    id: 'house',
    label: 'The House',
    emoji: '🏛️',
    html: (header) => `${header('🏛️ The House', owner() ? `You own ${state.name || 'Club Jackpot'}` : 'Club Jackpot, Inc. · for sale, 1% at a time')}
      <div class="ph-scroll stk hs">${shopHtml()}${owner() ? ownerHtml() : ''}</div>`,
    click,
  };

  apply();

  // console: own it now, and make Preston try something
  const c = (window.casino ??= {});
  c.owner = () => {
    if (owner()) return '👑 You already own it.';
    state.shares = OWN;
    crowned();
    return '👑 51%. The keys are in the drawer.';
  };
  c.takeover = () => (owner() ? (takeover(), '🦈 Preston is coming for your shares.') : 'Own it first: casino.owner()');

  return { app, banned, felt };
}
