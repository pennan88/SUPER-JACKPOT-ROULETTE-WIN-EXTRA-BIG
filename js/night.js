// 📰 Everything notable that happened since your last morning after, for the newspaper on your
// hotel bed: biggest loss, biggest win, drinks, weddings, break-ups, UFOs, the pit boss…

import { on } from './events.js';

const money = (n) => '$' + Math.round(n).toLocaleString('en-US');
const pick = (a) => a[(Math.random() * a.length) | 0];

export function createNight({ store }) {
  const fresh = () => ({ spins: 0, bigWin: 0, bigLoss: 0, drinks: 0, bottles: 0, ufo: 0, counted: false, grandma: 0, naturals: 0, love: [], happen: {}, crash: 0, ath: 0, duel: null, thrown: 0, house: null, texts: {}, dream: null, pongWin: false, show: {}, goatWin: false });
  let log = { ...fresh(), ...store.get('fr.night', {}) };
  const save = () => store.set('fr.night', log);
  const bump = (fn) => (fn(log), save());

  on('spin', (e) => bump((l) => {
    l.spins++;
    if (e.net > l.bigWin) l.bigWin = e.net;
    if (-e.net > l.bigLoss) l.bigLoss = -e.net;
  }));
  on('drink', (e) => bump((l) => (l.drinks++, e.bottle && l.bottles++)));
  on('ufo', (e) => bump((l) => (l.ufo += e.amount || 0)));
  on('grandma', (e) => bump((l) => (l.grandma += e.amount || 0)));
  // 📉 the fake stock exchange: the worst crash (in %) and the best all-time high
  on('crash', (e) => bump((l) => (l.crash = Math.max(l.crash, e.pct))));
  on('ath', (e) => bump((l) => (l.ath = Math.max(l.ath, e.amount))));
  on('blackjack', (e) => bump((l) => {
    if (e.type === 'counted') l.counted = true;
    if (e.type === 'natural') l.naturals++;
  }));
  on('rodeo', (e) => e.type === 'thrown' && bump((l) => l.thrown++));
  // 📱 drunk texts: { to }, counted per person
  on('drunkdial', (e) => bump((l) => (l.texts = { ...l.texts, [e.to]: (l.texts[e.to] || 0) + 1 })));
  on('pong', (e) => e.type === 'win' && bump((l) => (l.pongWin = true)));
  // 🐐 your goat won the derby
  on('goat', (e) => e.type === 'win' && bump((l) => (l.goatWin = true)));
  // 🦹 Dave's big score: { type: 'success' | 'caught', grandma }
  on('heist', (e) => bump((l) => (l.heist = e)));
  // 🎡 Wheel of Misfortune: { type: 'goat' | 'bankrupt' | 'chicken' | 'ten' | … }, every type seen tonight
  on('show', (e) => bump((l) => (l.show = { ...l.show, [e.type]: true })));
  // love life: { type: 'yes' | 'married' | 'dumped' | 'breakup' | 'slapped', name }
  on('girlfriend', (e) => bump((l) => (l.love = [...l.love, { type: e.type, name: e.name }].slice(-6))));
  // 📢 happenings: { type: 'fire' | 'dj' | 'stack' | …, choice }, the last choice per type
  on('happening', (e) => bump((l) => (l.happen = { ...l.happen, [e.type]: e.choice })));

  // 🎩 Preston's duel: 'duel-won' (you got the ring) or 'duel-lost' (he got your hat)
  on('rival', (e) => e.type.startsWith('duel') && bump((l) => (l.duel = e.type)));
  // 🏛️ you bought the casino ('owner'), then fired the waiter ('fired')
  on('house', (e) => {
    if (e.type === 'owner') bump((l) => (l.house = l.house || 'owner'));
    if (e.type === 'fired' && e.who === 'waiter') bump((l) => (l.house = 'fired'));
  });
  // 🌀 passed out at the table: { pocket, prize }
  on('dream', (e) => bump((l) => (l.dream = { pocket: e.pocket, prize: e.prize })));

  /** Headlines, the biggest story first. */
  function headlines() {
    const h = [];
    const last = (type) => [...log.love].reverse().find((x) => x.type === type);
    const wed = last('married');
    const dumped = last('dumped');
    const broke = last('breakup');
    const slap = last('slapped');
    if (log.house) h.push(log.house === 'fired' ? 'LOCAL GAMBLER BUYS CASINO, FIRES WAITER' : 'LOCAL GAMBLER BUYS CASINO; WAITER "NERVOUS"');
    if (wed) h.push(`LOCAL GAMBLER MARRIES ${(wed.name || 'STRANGER').toUpperCase()} IN VEGAS CHAPEL`);
    if (dumped) h.push(`${(dumped.name || 'DATE').toUpperCase()} DUMPS LOCAL GAMBLER BY TEXT`);
    if (broke) h.push(`GAMBLER BREAKS ${(broke.name || 'SOMEONE').toUpperCase()}'S HEART AT ROULETTE TABLE`);
    if (slap) h.push(`SLAP HEARD ACROSS CASINO FLOOR; ${(slap.name || 'PARTNER').toUpperCase()} "SAW EVERYTHING"`);
    if (log.heist?.type === 'success') h.push(log.heist.grandma ? 'CASINO VAULT ROBBED; GETAWAY VEHICLE A MOBILITY SCOOTER. POLICE: "WE COULDN\'T KEEP UP"' : 'CASINO VAULT ROBBED BY "SOME GUY CALLED DAVE" AND ACCOMPLICE');
    if (log.heist?.type === 'caught') h.push('GAMBLER IN BALACLAVA ESCORTED FROM CASINO; ACCOMPLICE "DAVE" STILL AT LARGE');
    if (log.duel === 'duel-won') h.push('HEIR LOSES SIGNET RING TO NOBODY');
    if (log.duel === 'duel-lost') h.push('OLD MONEY BEATS NO MONEY; GOLDWORTH III SEEN IN LOCAL GAMBLER\'S HAT');
    const t = log.texts;
    if (t.mom) h.push(`LOCAL GAMBLER TEXTS MOTHER ${t.mom > 1 ? `${t.mom} TIMES` : 'AT 3 AM'} ABOUT 'RED'`);
    if (t.boss) h.push('EMPLOYEE QUITS, UNQUITS, SAYS "I LOVE YOU" TO BOSS IN SINGLE TEXT');
    if (t.grandma && !t.mom) h.push('GRANDMA RECEIVES 3 AM TEXT, REPLIES "WHO IS THIS"');
    if (log.dream) h.push(log.dream.prize ? 'GAMBLER FALLS ASLEEP ON ROULETTE TABLE, WINS IN DREAM' : 'GAMBLER FALLS ASLEEP ON ROULETTE TABLE, DREAMS OF ROULETTE TABLE');
    if (log.ufo) h.push(`UFO BEAMS UP ${money(log.ufo)} IN CHIPS. CASINO: "IT'S IN THE T&Cs"`);
    if (log.counted) h.push('CARD COUNTER ESCORTED FROM BLACKJACK TABLE BY PIT BOSS');
    if (log.happen.fire === 'stay') h.push('FIRE DRILL: ONE GAMBLER REFUSES TO LEAVE ROULETTE TABLE');
    if (log.happen.fire === 'pocket') h.push('CHIPS VANISH DURING FIRE DRILL; GRANDMA "SAW THAT"');
    if (log.happen.stack === 'caught') h.push('SECURITY CHARGES GAMBLER $25 "HANDLING FEE" FOR PICKING UP STRANGER\'S CHIPS');
    if (log.happen.dj && log.happen.dj !== 'ignored') h.push('DJ MILD SAUCE SPOTTED AT ROULETTE TABLE. WITNESSES: "HE WAS FINE"');
    if (log.crash) h.push(`$YOU PLUNGES ${log.crash}%; ANALYSTS BLAME "RED, ALWAYS RED"`);
    if (log.goatWin) h.push('LOCAL GOAT WINS DERBY, OWNER CLAIMS CREDIT');
    if (log.show.goat) h.push('LOCAL GAMBLER WINS GOAT ON LIVE TV');
    if (log.show.ten) h.push('DAVE DABS ON LIVE TV AFTER ×10 BRIEFCASE; NETWORK APOLOGISES');
    if (log.show.bankrupt) h.push('GAMBLER GOES BANKRUPT ON LIVE TV; RATINGS "THROUGH THE ROOF"');
    if (log.show.chicken) h.push('GAMBLER CHICKENS OUT ON LIVE TV; STUDIO AUDIENCE "NOT SURPRISED"');
    if (log.thrown) h.push(`GAMBLER THROWN BY SLOT MACHINE${log.thrown > 1 ? ` ${log.thrown} TIMES; HAT STILL MISSING` : ''}`);
    if (log.pongWin) h.push("DAVE LOSES AT BEER PONG, BLAMES 'THE WIND'");
    if (log.bigLoss >= 500) h.push(`LOCAL GAMBLER LOSES ${money(log.bigLoss)} ON A SINGLE BET`);
    if (log.bigWin >= 500) h.push(`LOCAL GAMBLER WINS ${money(log.bigWin)}, SPENDS IT ON NOTHING SENSIBLE`);
    if (log.ath) h.push(`$YOU HITS ALL-TIME HIGH OF ${money(log.ath)}; DAVE ASKS TO BORROW SOME`);
    if (log.grandma) h.push(`GRANDMA CONFISCATES ${money(log.grandma)} "FOR SAFEKEEPING"`);
    if (log.bottles) h.push(`${log.bottles} BOTTLE${log.bottles > 1 ? 'S' : ''} OF CHAMPAGNE POPPED; SPARKLERS "EVERYWHERE"`);
    if (log.drinks >= 5) h.push(`BAR RUNS LOW AFTER ONE CUSTOMER ORDERS ${log.drinks} DRINKS`);
    if (log.naturals) h.push(`SMUG DEALER DEALS ${log.naturals} BLACKJACK${log.naturals > 1 ? 'S' : ''}, IS "FINE ABOUT IT"`);
    if (log.bigLoss && log.bigLoss < 500) h.push(`GAMBLER LOSES ${money(log.bigLoss)}, CALLS IT "A STRATEGY"`);
    if (!h.length) h.push(pick(['NOTHING HAPPENED LAST NIGHT. SOURCES DISAGREE.', 'DAVE STILL OWES EVERYONE MONEY', 'TRAFFIC CONE FOUND IN HOTEL BED. AGAIN.']));
    h.push(pick(['WEATHER: TOO BRIGHT', 'CASINO INSISTS IT HAS NO CLOCKS', 'DAVE SEEN LEAVING WITH SOMEONE ELSE\'S SHOES', 'CONE SHORTAGE HITS CITY HOTELS']));
    return h;
  }

  return {
    headlines,
    /** Start a new night (after the paper's been read). */
    reset() {
      log = fresh();
      save();
    },
  };
}
