// 🔮 COMING SOON™, an app on your phone: what's next (maybe), and a hype button that changes nothing.

// Keep in sync with the "COMING SOON™" section of README.md
const HEADLINERS = [
  { id: 'multiplayer', icon: '👯', title: 'MULTIPLAYER', desc: 'SHIPPED! Open 👯 Friends on your phone, start a room and send the invite. One wheel, one number, everyone loses together.', tag: 'LIVE ✅', pct: 100 },
  { id: 'slots', icon: '🎰', title: 'SLOTS', desc: 'SHIPPED! 🐉 DRAGON RUSH WIN BIG is live: 7×7 tumbles, ×1024 multiplier spots. Open 🗺️ Map on your phone and head over. DING DING DING.', tag: 'LIVE ✅', pct: 100 },
  { id: 'funny', icon: '🤡', title: 'OTHER FUNNY STUFF', desc: "You'll know it when you see it.", tag: 'guaranteed', pct: 100 },
];
const MAYBES = [
  ['🃏', 'Blackjack table in the corner, dealt by a suspiciously smug dealer', 'LIVE ✅'],
  ['🏆', 'Leaderboard of Shame, ranked by the biggest fake loss in one spin', 'LIVE ✅'],
  ['🐔', 'Chicken mode: the ball is a tiny rubber chicken. Pays the same. Sounds worse.', 'LIVE ✅'],
  ['🍸', 'A waiter who walks the floor every 30 seconds and never stops at your table (order off the menu)', 'LIVE ✅'],
  ['🍾', 'VIP bottle service: bottle girls, sparklers, and your own song: the band, YouTube or a file', 'LIVE ✅'],
  ['🧽', "Bar tab: can't pay? Wash dishes in the kitchen until the chef lets you go", 'LIVE ✅'],
  ['🍺', 'Dave remembers you: he borrows chips off your rack and texts you "u up? 🎰"', 'LIVE ✅'],
  ['🤕', 'Close the tab drunk and wake up hungover in a hotel room with a traffic cone', 'LIVE ✅'],
  ['📱', 'A phone: text Dave back (and regret it), call a cab, order a kebab, take selfies', 'LIVE ✅'],
  ['🎩', 'Your own 3D character, and a store full of hats (on your phone)', 'LIVE ✅'],
  ['🗺️', 'A map of the whole casino on your phone. Tap somewhere, walk there.', 'LIVE ✅'],
  ['🎲', 'Craps, purely so we can say "craps" in the game', 'lol'],
  ['🧓', 'Your grandma, who tells you to stop after 3 losses in a row', 'LIVE ✅'],
  ['🎟️', 'Loyalty card: earn points for every fake dollar lost, redeem for nothing', 'LIVE ✅'],
  ['📉', 'Fake stock ticker of your net worth, with dramatic crash sounds', 'LIVE ✅'],
  ['🌙', 'Night mode, even though casinos famously have no clocks or windows', 'ironic'],
  ['🔁', 'Martingale button: doubles your bet after every loss until the heat death of the universe', 'LIVE ✅'],
  ['🎤', 'Hype announcer who screams "YOU\'RE ON FIRE" after three wins in a row (and the wheel catches fire)', 'LIVE ✅'],
  ['🐋', 'Whale mode: an inflatable whale bobbing behind the wheel, $1,000 a spin minimum, ×2 XP', 'LIVE ✅'],
  ['🛸', 'Alien abduction: a UFO beams your chips away (it\'s in the T&Cs)', 'LIVE ✅'],
  ['🎮', 'Controller support, because roulette on a gamepad is how nature intended', 'maybe'],
  ['🥚', 'Easter eggs we will absolutely forget where we hid', 'already lost'],
];

// 🆕 What's new: one entry per update, newest first (the newest opens by itself). Add new ones on top.
const UPDATES = [
  { v: '2.9', name: 'Same Table', date: 'Dec 18, 2026', items: [
    ['🃏', "Blackjack with friends is one game now: one dealer, one shoe, the same regulars, everyone's hands in turn. No more parallel universes."],
    ['🎡', "Your friends' roulette chips are on the table, in their colour. Now you know who bet the rent on 17."],
    ['🐉', 'Dragon Rush runs smoother (no freeze walking up, no hitch on a rare symbol) and got a new carpet. The old one has been dealt with.'],
  ] },
  { v: '2.8', name: 'Pull Up A Stool', date: 'Dec 18, 2026', items: [
    ['🃏', 'Blackjack: sit on any free stool, right next to your friends. You see their cards and their chips, they see yours. Someone on the stool you want? Punch them. They will leave.'],
    ['🐉', "A friend on Dragon Rush: the reels show what they're getting. On the bull: there they are. And then there they aren't."],
    ['👊', 'You see your friends throw their punches now, hit or miss.'],
    ['🎥', 'Press B to see yourself from behind. Sit down at anything and you are back in your own eyes.'],
    ['🎰', "The pit tables on the floor have people at them now, playing their own hands. Not your table. Don't ask."],
  ] },
  { v: '2.7', name: 'Bar Fight', date: 'Dec 17, 2026', items: [
    ['👊', 'Press V to punch whoever is in front of you. Friends, the waiter, the regulars at blackjack. Everyone has an opinion about it.'],
    ['🔫', 'Somewhere in this casino there is a golden revolver. Four bullets. Then it is gone for fifteen minutes. We are not telling you where.'],
    ['💀', 'Get knocked out and the casino says something stupid, then you wake up at the roulette table. Your bet comes back. Your dignity does not.'],
  ] },
  { v: '2.6', name: 'Come On In', date: 'Dec 17, 2026', items: [
    ['🚶', 'The whole casino, in first person: walk the floor with WASD and the mouse, and every game is a real room off the hall. No more loading screens, no more floating menus.'],
    ['🪑', 'Sit on a stool at blackjack, sit at the Dragon Rush cabinet, stand at your end of the beer pong table, pay at the booth and climb on the bull. F sits you down, F again gets you up.'],
    ['🧍', 'You have a body now. Look down. Those are your shoes. Your arms drop when the phone comes out.'],
    ['👯', 'Friends in your 👯 room walk around the casino with you, name tags and all, and sit beside you at the table.'],
    ['🎛️', 'The controls card (top right) always says what your keys do, and how to get up from whatever you sat down at.'],
  ] },
  { v: '2.5', name: 'Brain Rot', date: 'Dec 17, 2026', items: [
    ['🌀', 'Rot: an endless feed of very short, very stupid clips on your phone, in 3D. Dave learns a dance, Grandma unboxes a crown, a goat headbutts Preston into orbit, storytime with a goat running underneath. Swipe for the next one. You will.'],
    ['💀', 'Edited at 3 AM: captions a word at a time, a BOOM and a zoom punch on every hit, and LIKE AND FOLLOW at the end of everything.'],
    ['📸', 'Clips from your night: your worst loss, your goat at the derby, Dave\'s last text, your selfie falling off the wall. Read out loud by a narrator who has seen things.'],
    ['🧠', 'Every clip costs a brain cell. They grow back while you are away. At 0%, things get weird.'],
    ['↗️', 'Send a clip to your 👯 room. They will not watch it. New trophy: Smooth Brain (100 clips).'],
  ] },
  { v: '2.4', name: 'Say It To My Face', date: 'Dec 17, 2026', items: [
    ['💬', 'Room chat: 💬 Messages has a thread for your 👯 room. Text everyone in it at once. Nothing is saved: when the room empties, the evidence is gone.'],
    ['🧑', 'Faces: the room list shows everyone as their own 3D character, hat and all. Finally, people can see what you spent your winnings on.'],
    ['🤖', 'The regulars: Grandma, Dave and friends gamble around the clock in two open rooms. Nobody has to lose money alone. They text back, too.'],
    ['📱', 'Your phone always works: mid-spin, mid-hand, mid-bull, mid-robbery. The wheel does not wait for you to finish texting.'],
  ] },
  { v: '2.3', name: 'G.O.A.T.', date: 'Dec 17, 2026', items: [
    ['🐐', "Raise the Goat: win one on Wheel of Misfortune or adopt one from Earl. Feed it, train it, put a hat on it. It can't die. It can sulk."],
    ['🏁', 'Goat Derby: 📱 → 🐐 Goat → Goat Derby. Bet on six goats, or enter yours and scream at it.'],
    ['🏁', "Race your friends: in a 👯 room the derby is the room's. Queue your goat, your friends' goats line up beside it, and everyone watches the same race."],
    ['👋', 'See who is who: name tags over every friend\'s goat, and a heads-up when someone walks into your room.'],
    ['🏆', 'Two new trophies: Goat Parent and G.O.A.T.'],
  ] },
  { v: '2.2', name: 'Losing Together', date: 'Dec 17, 2026', items: [
    ['👯', 'Friends: open a room on your phone and send the invite. See who is winning, how much money they have and what they just lost.'],
    ['🎡', "The shared wheel: everyone bets on the same table, sees each other's chips and gets the same number."],
    ['🚪', 'Open rooms: see who is already losing money, and join them with one tap.'],
  ] },
  { v: '2.1', name: 'Bad Decisions', date: 'Dec 15, 2026', items: [
    ['🦹', "Dave's Big Score: Dave has a plan. Recruit Grandma and Marco by text, then dodge lasers, crack the vault and flee on a mobility scooter."],
    ['🏛️', 'The House: buy the casino 1% at a time. At 51% rename it, fire the waiter, pick the felt, and fight off Preston.'],
    ['🌀', 'The Blackout Dream: one drink past Wasted and you wake up as the ball, on a wheel the size of a planet.'],
    ['🎡', 'Wheel of Misfortune: a live game show grabs you from the table. Spin the wheel, win a goat, play Deal or Dave.'],
    ['🍺', 'Beer Pong vs Dave: 🍾 Drinks → Bar games. Every cup you lose, you drink. So does your aim.'],
    ['📱', 'Drunk dialing: your phone texts Mom by itself. Beer goggles. Unsend never works. You may wake up with a tattoo.'],
    ['🏆', 'Eight new trophies, including "Ocean\'s Eleventy" and "No Ragrets".'],
  ] },
  { v: '2.0', name: 'The Big Night Out', date: 'Dec 15, 2026', items: [
    ['🐂', "Ol' Payout: a mechanical bull welded out of a slot machine. On the 🗺️ Map. Lean, or else."],
    ['📢', 'Happenings: fire drills, DJ Mild Sauce, blackouts, happy hour, a pigeon. Ding-dong.'],
    ['🎩', 'Preston Goldworth III: old money, new hair. Bets against you on purpose.'],
    ['🔁', 'The Martingale button, plus dumber systems in the store. Grandma will unplug it.'],
    ['🐔', 'Chicken Mode: the ball is a rubber chicken. Pays the same. Sounds worse.'],
    ['📉', '$YOU on the Fake Stock Exchange, the circuit breaker, and the Leaderboard of Shame.'],
    ['🕹️', 'Arcade: whack-a-Dave and Stack the House, two real cabinets in a little neon room by the cashier\'s cage.'],
    ['🔧', "Fixed: your phone's screen stays on your phone now."],
  ] },
  { v: '1.9', name: 'Dating Life', date: 'Sep 25, 2026', items: [
    ['💋', 'Someone walks over when you win: Scarlett, Mia or Victoria. Pick a line.'],
    ['💍', 'Dates, gifts, a Vegas wedding, break-ups by text, and flirting while taken (💥 SLAP).'],
    ['🏨', 'Hotel room upgrades, the morning paper, and a spouse waiting at the end of the bed.'],
    ['🎡', 'Real ball physics: the ball bounces off frets and diamonds for real now.'],
  ] },
  { v: '1.8', name: 'Life Around the Table', date: 'Sep 25, 2026', items: [
    ['🧓', 'Grandma minds your chips after three losses in a row.'],
    ['🔥', "Three wins in a row and you're ON FIRE: ×1.5 XP."],
    ['🛸', "A UFO beams up your chips. It's in the T&Cs."],
  ] },
  { v: '1.7', name: 'Blackjack', date: 'Sep 25, 2026', items: [
    ['🃏', 'A blackjack room with a smug dealer, regulars with opinions, side bets and tipping.'],
    ['🥂', 'High-limit table, hot and cold tables, and a pit boss who hates counters.'],
  ] },
  { v: '1.6', name: 'The Phone', date: 'Sep 25, 2026', items: [
    ['📱', 'Store, goals, bank and settings all moved onto your phone.'],
    ['🗺️', 'A 3D map of the casino: tap a room, walk there.'],
    ['🐉', 'A big Dragon Rush update: markers, buy bonus, super free spins.'],
  ] },
  { v: '1.5', name: 'Goals', date: 'Sep 25, 2026', items: [
    ['🏆', 'Daily challenges, achievements with 3D trophies, the loyalty card and level perks.'],
  ] },
  { v: '1.4', name: 'Wallet & Levels', date: 'Sep 24, 2026', items: [
    ['👛', 'A wallet with a daily cash-out limit, XP and levels.'],
  ] },
  { v: '1.3', name: 'Flair', date: 'Sep 24, 2026', items: [
    ['🎩', 'Your own 3D character and a store: hats, outfits, phone skins, ringtones, win styles, selfie emotes.'],
  ] },
  { v: '1.2', name: 'The Night Out', date: 'Sep 24, 2026', items: [
    ['🍾', 'VIP bottle service with bottle girls and your song.'],
    ['🧽', 'The bar tab, and washing dishes when you can\'t pay it.'],
    ['🍺', "Dave's revenge, and waking up hungover in a hotel room with a traffic cone."],
  ] },
  { v: '1.0', name: 'Grand Opening', date: 'Sep 24, 2026', items: [
    ['🎡', 'A 3D roulette wheel, every bet in the book, a chip rack and the ALL IN button.'],
    ['🐉', 'DRAGON RUSH WIN BIG: 7×7 tumbling slots.'],
  ] },
];

export function createRoadmap({ store, sound }) {
  const hype = store.get('fr.hype', {});
  let tab = 'new';
  const tabBtn = (id, label) => `<button type="button" class="msg-tab${tab === id ? ' on' : ''}" data-rm-tab="${id}">${label}</button>`;
  const hypeBtn = (id) =>
    `<button type="button" class="rm-hype" data-hype="${id}" title="Hype it (changes nothing, feels great)">🔥 <b>${hype[id] || 0}</b></button>`;

  return {
    id: 'soon',
    label: 'Soon™',
    emoji: '🔮',
    html: (header) => `${header('Coming Soon™', 'subject to change, vibes, and whether we can be bothered')}
      <div class="msg-tabs">${tabBtn('new', '🆕 What\'s new')}${tabBtn('soon', '🔮 Coming soon')}</div>
      <div class="ph-scroll rm-phone rm-new"${tab === 'new' ? '' : ' hidden'}>
        ${UPDATES.map(
          (u, i) => `<div class="rm-ver${i ? '' : ' open'}">
            <button type="button" class="rm-ver-head" data-ver><b>v${u.v}</b><span>${u.name}<small>${u.date}</small></span>${i ? '' : '<i class="rm-tag live">NEW</i>'}<em>▾</em></button>
            <ul class="rm-list">${u.items.map(([icon, text]) => `<li><span class="rm-li-icon">${icon}</span><span class="rm-li-text">${text}</span></li>`).join('')}</ul>
          </div>`
        ).join('')}
      </div>
      <div class="ph-scroll rm-phone rm-soon"${tab === 'soon' ? '' : ' hidden'}>
        <div class="rm-headliners">${HEADLINERS.map(
          (h) => `<div class="rm-card">
            <div class="rm-icon">${h.icon}</div>
            <div class="rm-title">${h.title}</div>
            <div class="rm-desc">${h.desc}</div>
            <div class="rm-meter" title="${h.pct}% likely (source: vibes)"><i style="width:${h.pct}%"></i></div>
            <div class="rm-row"><span class="rm-tag t-${h.pct}">${h.tag}</span>${hypeBtn(h.id)}</div>
          </div>`
        ).join('')}</div>
        <h3 class="rm-h3">🧪 Also maybe, possibly, who knows</h3>
        <ul class="rm-list">${MAYBES.map(
          ([icon, text, tag], i) =>
            `<li><span class="rm-li-icon">${icon}</span><span class="rm-li-text">${text}</span><span class="rm-tag${tag.startsWith('LIVE') ? ' live' : ''}">${tag}</span>${hypeBtn('m' + i)}</li>`
        ).join('')}</ul>
        <p class="rm-foot">None of these are promises. Some of these are threats.</p>
      </div>`,
    click(b) {
      // tabs and versions toggle in place (this app has no handle on the phone to redraw itself)
      if (b.dataset.rmTab) {
        tab = b.dataset.rmTab;
        const view = b.closest('.ph-view');
        view.querySelectorAll('[data-rm-tab]').forEach((t) => t.classList.toggle('on', t === b));
        view.querySelector('.rm-new').hidden = tab !== 'new';
        view.querySelector('.rm-soon').hidden = tab !== 'soon';
        sound.blip(1200, 0.03, 'sine', 0.05);
        return true;
      }
      if (b.dataset.ver !== undefined) {
        b.parentElement.classList.toggle('open');
        sound.blip(900, 0.03, 'sine', 0.05);
        return true;
      }
      if (!b.classList.contains('rm-hype')) return false;
      const id = b.dataset.hype;
      hype[id] = (hype[id] || 0) + 1;
      store.set('fr.hype', hype);
      b.querySelector('b').textContent = hype[id];
      b.classList.remove('bump');
      void b.offsetWidth;
      b.classList.add('bump');
      sound.chip();
      return true;
    },
  };
}
