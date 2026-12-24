// 🐐 RAISE THE GOAT, the maths: needs that drift in real time, food, training, levels, and the
// GOAT DERBY itself (one tick of a race, and the odds on the betting board). No 'three' in here,
// so `node scripts/check-goat.mjs` can run a few hundred thousand races.
//
// Why the board can't be farmed: the odds come from simulating the race many times, then shading
// the chance UP a couple of standard errors before taking the house's cut. Betting on an NPC goat
// is priced as if your goat isn't cheered at all (best case for them), betting on yours as if you
// cheer perfectly. Either way the board keeps EDGE and then some.
//
// Online, everybody in the room runs the same race from the server's seed: everything random in a
// race comes from the rng passed in, and the sums are plain + − × ÷ (no Math.log or Math.cos, which
// may differ in the last digit from one browser to the next).

export const clamp = (v, a = 0, b = 100) => Math.max(a, Math.min(b, v));
const pick = (a, rng) => a[Math.floor(rng() * a.length)];

/** A seeded rng (mulberry32): the same seed, the same numbers, in every browser. */
export function seeded(a) {
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- 🐐 the goat ----------
export const NAMES = ['Gary', 'Bleatrice', 'Goatbert', 'Sir Chews-a-Lot', 'Lady Gruff', 'Pickles', 'Big Lenny', 'Toast', 'Princess Hooves', 'Kevin', 'Vincent van Goat', 'Margaret', 'Doug', 'Buttercup', 'Mr. Horns'];
export const NAME_MAX = 18;
/** Names are shown as text, but they also go in Dave's texts: no markup characters, ever. */
export const cleanName = (s) => String(s ?? '').replace(/[<>&"'`\\\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim().slice(0, NAME_MAX).trim();

export const COATS = ['#f2ede0', '#8a5a34', '#2b2622', '#d9b27a', '#b9b4ad'];

export function newGoat(name, now = Date.now(), rng = Math.random) {
  return {
    name: cleanName(name) || pick(NAMES, rng),
    coat: pick(COATS, rng),
    born: now,
    t: now, // needs last brought up to date
    hunger: 80, // 100 = full
    happy: 80,
    energy: 90,
    speed: 20,
    stamina: 20,
    stub: 55, // stubbornness: stops mid-race to eat things
    xp: 0,
    races: 0,
    wins: 0,
    fame: 0,
    trophies: [], // [{ place, at }]
    hats: [], // cosmetics owned
    wear: null, // the one it's wearing
    buff: null, // 'zoomies' from Grandma's cookies: next race only
    napUntil: 0,
    petAt: 0,
  };
}

export const NEED_FLOOR = 5; // goats can't die. they just get grumpy.
export const AWAY_CAP_H = 48; // a week away counts as two days
export const DECAY_H = { hunger: 4, happy: 3, energy: -6 }; // per hour; energy comes back by itself

/** Bring the needs up to `now`. */
export function decay(g, now = Date.now()) {
  const h = Math.min(AWAY_CAP_H, Math.max(0, (now - g.t) / 3.6e6));
  for (const k of Object.keys(DECAY_H)) g[k] = clamp(g[k] - DECAY_H[k] * h, NEED_FLOOR);
  g.t = now;
  return g;
}

export function mood(g) {
  if (g.hunger < 20 || g.happy < 20) return 'grumpy';
  if (g.energy < 25) return 'tired';
  if (g.hunger < 45) return 'hungry';
  if (g.happy >= 75 && g.hunger >= 60) return 'ecstatic';
  return 'content';
}

export const RACE_COST = { energy: 25, hunger: 12 };
/** Why your goat won't race right now ('' = it will). */
export function refuses(g, now = Date.now()) {
  if (now < g.napUntil) return 'asleep';
  const m = mood(g);
  if (m === 'grumpy') return 'grumpy';
  if (g.energy < RACE_COST.energy) return 'tired';
  return '';
}

// ---------- 🍽️ food (price in chips; `lucky` is a chance of coughing up a chip worth `pays`) ----------
export const FOODS = {
  hay: { emoji: '🌾', name: 'Hay', price: 0, hunger: 20, happy: 0, energy: 0 },
  carrot: { emoji: '🥕', name: 'A carrot', price: 5, hunger: 15, happy: 8, energy: 5 },
  cookie: { emoji: '🍪', name: "Grandma's cookie", price: 15, hunger: 10, happy: 20, energy: 15, buff: 'zoomies' },
  chip: { emoji: '🪙', name: 'A $25 casino chip', price: 25, hunger: 5, happy: 10, energy: 0, lucky: { p: 0.2, pays: 100 } },
  sandwich: { emoji: '🥪', name: "Dave's sandwich", price: 0, hunger: 30, happy: -10, energy: 0, stub: 4 },
};
export const ZOOMIES = 10; // speed, for one race

/** Feed it (mutates). Returns the food. */
export function feed(g, id) {
  const f = FOODS[id];
  g.hunger = clamp(g.hunger + f.hunger, NEED_FLOOR);
  g.happy = clamp(g.happy + f.happy, NEED_FLOOR);
  g.energy = clamp(g.energy + f.energy, NEED_FLOOR);
  if (f.stub) g.stub = clamp(g.stub + f.stub);
  if (f.buff) g.buff = f.buff;
  return f;
}

export const PET_GAP = 20000; // pet it more often than this and it's had enough of you
export function pet(g, now = Date.now()) {
  const fresh = now - g.petAt > PET_GAP;
  g.happy = clamp(g.happy + (fresh ? 12 : 2), NEED_FLOOR);
  g.petAt = now;
  return fresh;
}

export const NAP = { ms: 45000, energy: 45 };
export function nap(g, now = Date.now()) {
  g.napUntil = now + NAP.ms;
  g.energy = clamp(g.energy + NAP.energy, NEED_FLOOR);
}

// ---------- 🏋️ training: q (0…1) is how well you did the mini-game ----------
export const TRAIN_COST = { energy: 12, hunger: 6 };
export const DRILLS = {
  speed: { emoji: '💨', name: 'Sprints', stat: 'speed', dir: 1 },
  stamina: { emoji: '⛰️', name: 'Hill runs', stat: 'stamina', dir: 1 },
  manners: { emoji: '🎓', name: 'Manners', stat: 'stub', dir: -1 }, // less stubborn
};
/** Gains shrink as the stat climbs: 100 is a horizon, not a destination. */
export const trainGain = (cur, q, dir = 1) => {
  const room = dir > 0 ? 100 - cur : cur;
  return (1 + 5 * clamp(q, 0, 1)) * (room / 100);
};
export function train(g, drill, q) {
  const d = DRILLS[drill];
  const gain = trainGain(g[d.stat], q, d.dir);
  g[d.stat] = clamp(g[d.stat] + d.dir * gain);
  g.energy = clamp(g.energy - TRAIN_COST.energy, NEED_FLOOR);
  g.hunger = clamp(g.hunger - TRAIN_COST.hunger, NEED_FLOOR);
  g.happy = clamp(g.happy + (q >= 0.7 ? 3 : -3), NEED_FLOOR);
  g.xp += 8;
  return gain;
}
export const canTrain = (g, now = Date.now()) => now >= g.napUntil && g.energy >= TRAIN_COST.energy && g.hunger >= 15;

/** Level from XP: 1, 2 at 40, 3 at 160, 4 at 360… */
export const goatLevel = (xp) => 1 + Math.floor(Math.sqrt(Math.max(0, xp) / 40));

// ---------- 🏁 THE GOAT DERBY ----------
export const TRACK = 100; // metres
export const DT = 0.1; // the race always ticks at this, so the odds and the race agree
export const EDGE = 0.08; // racing should feel bettable; still worse than roulette
export const ENTRY = 50;
export const PURSE = [200, 60]; // 1st, 2nd, for your own goat
export const MAX_ODDS = 50;
export const CHEER = { boost: 0.12, dur: 1, cool: 2.5, cost: 5, max: 4 };
const MAX_T = 60;

export const RIVALS = [
  { name: 'Lightning Larry', color: '#ffd23f' },
  { name: 'Nanny McFee', color: '#ff5fa2' },
  { name: 'Hoof Hearted', color: '#4fc3f7' },
  { name: 'Baaad Romance', color: '#c084fc' },
  { name: 'The Accountant', color: '#9ae66e' },
  { name: 'Gruff Daddy', color: '#ff8a3d' },
  { name: 'Kid Vicious', color: '#e8e8e8' },
  { name: 'Udderly Fast', color: '#f87171' },
  { name: 'Billy No-Mates', color: '#60a5fa' },
  { name: 'Mrs. Chompers', color: '#fbbf24' },
];
export const LANES = 6;

/** Five or six rivals with random form (and your goat, if it's racing, in a random lane). */
export function makeField(mine = null, rng = Math.random) {
  const pool = [...RIVALS];
  const out = [];
  while (out.length < LANES - (mine ? 1 : 0)) {
    const r = pool.splice(Math.floor(rng() * pool.length), 1)[0];
    out.push({ ...r, speed: 30 + rng() * 45, stamina: 30 + rng() * 50, stub: 10 + rng() * 55, coat: COATS[Math.floor(rng() * COATS.length)], you: false, cheers: 0 });
  }
  if (mine) out.splice(Math.floor(rng() * (out.length + 1)), 0, mine);
  return out;
}

/** Your goat, as a runner: zoomies, tiredness and moods all count. */
export function goatRunner(g) {
  return {
    name: g.name,
    color: '#ffffff',
    coat: g.coat,
    you: true,
    speed: clamp(g.speed + (g.buff === 'zoomies' ? ZOOMIES : 0)),
    stamina: g.stamina * (0.75 + 0.25 * (g.energy / 100)),
    stub: clamp(g.stub + (g.happy < 40 ? 15 : 0) + (g.hunger < 40 ? 10 : 0)),
    cheers: Math.min(CHEER.max, Math.floor(Math.max(0, g.energy - RACE_COST.energy) / CHEER.cost)),
  };
}

export const baseSpeed = (r) => 6.2 + r.speed * 0.015; // m/s

export function newRace(field, rng = Math.random) {
  return {
    t: 0,
    over: false,
    order: [], // runner indices, first past the post first
    events: [], // { t, type, i, j }: for the commentator
    dave: rng() < 0.22 ? { at: 4 + rng() * 7, lane: Math.floor(rng() * field.length), done: false } : null,
    butt: rng() < 0.5 ? { at: 3 + rng() * 8, done: false } : null,
    ribbon: rng() < 0.15,
    runners: field.map((r) => ({
      ...r,
      x: 0,
      form: 1 + (rng() + rng() + rng() - 1.5) * 0.12, // some days you're a goat, some days you're a GOAT
      stop: 0,
      boost: 0,
      cool: 0,
      cheers: r.cheers || 0,
      done: null, // finish time
    })),
  };
}

/** Cheer your goat (or runner r) on: a burst of speed, or it snaps out of whatever it stopped to eat. */
export function cheer(race, r = race.runners.find((x) => x.you)) {
  if (!r || race.over || r.done !== null || r.cool > 0 || r.cheers <= 0) return false;
  r.cheers--;
  r.cool = CHEER.cool;
  r.boost = CHEER.dur;
  if (r.stop > 0) r.stop = 0;
  race.events.push({ t: race.t, type: 'cheer', i: race.runners.indexOf(r) });
  return true;
}

/** The bot that cheers for every goat with cheers left (pricing your goat's bets; an online pep talk):
 * the moment it stops, otherwise saving one for the run-in. */
function botCheer(race) {
  for (const r of race.runners) {
    if (r.cool > 0 || r.cheers <= 0 || r.done !== null) continue;
    if (r.stop > 0 || r.cheers > 1 || r.x > TRACK * 0.7) cheer(race, r);
  }
}

/** One tick (DT seconds). auto: 'cheer' runs the cheering bot. */
export function stepRace(race, rng = Math.random, auto = null) {
  if (race.over) return;
  if (auto === 'cheer') botCheer(race);
  const t = (race.t += DT);
  const rs = race.runners;
  const ev = (type, i, j) => race.events.push({ t, type, i, j });
  const running = () => rs.map((r, i) => i).filter((i) => rs[i].done === null);

  // 🍺 Dave runs onto the track; 💥 a headbutt between neighbours
  if (race.dave && !race.dave.done && t >= race.dave.at) {
    race.dave.done = true;
    const r = rs[race.dave.lane];
    if (r.done === null) (r.stop = Math.max(r.stop, 1.5)), ev('dave', race.dave.lane);
  }
  if (race.butt && !race.butt.done && t >= race.butt.at) {
    race.butt.done = true;
    const run = running();
    const i = run[Math.floor(rng() * run.length)];
    const nb = [i - 1, i + 1].filter((k) => rs[k] && rs[k].done === null);
    if (i !== undefined && nb.length) {
      const j = nb[Math.floor(rng() * nb.length)];
      rs[j].stop = Math.max(rs[j].stop, 1.2);
      ev('butt', i, j);
    }
  }
  // 🎀 the leader stops to eat the finish ribbon (once)
  if (race.ribbon) {
    let lead = -1;
    for (let i = 0; i < rs.length; i++) if (rs[i].done === null && (lead < 0 || rs[i].x > rs[lead].x)) lead = i;
    if (lead >= 0 && rs[lead].x > TRACK - 7) {
      race.ribbon = false;
      // (🌾 a goat on Golden Hay isn't hungry: straight through it)
      if (rs[lead].hay) ev('hay', lead);
      else (rs[lead].stop = Math.max(rs[lead].stop, 2)), ev('ribbon', lead);
    }
  }

  let crossed = 0;
  for (let i = 0; i < rs.length; i++) {
    const r = rs[i];
    if (r.done !== null) continue;
    r.cool = Math.max(0, r.cool - DT);
    if (r.stop > 0) {
      r.stop -= DT;
      continue;
    }
    // stubborn goats stop for a snack (never in the last few metres: even goats have standards)
    if (r.x < TRACK - 8 && rng() < (r.stub / 100) * 0.05 * DT) {
      r.stop = 1.2 + rng() * 1.6;
      ev('snack', i);
      continue;
    }
    const k = r.x / TRACK;
    const fade = k > 0.5 ? 1 - (1 - r.stamina / 100) * 0.3 * ((k - 0.5) / 0.5) : 1;
    let v = baseSpeed(r) * r.form * fade * (0.9 + 0.2 * rng());
    if (r.boost > 0) (v *= 1 + CHEER.boost * (r.yell || 1)), (r.boost -= DT); // (🐐 yell: the Stampede card)
    const x0 = r.x;
    r.x += v * DT;
    if (r.x >= TRACK) {
      r.done = t - DT + ((TRACK - x0) / (r.x - x0)) * DT; // the exact moment it crossed, for the photo
      r.x = TRACK;
      crossed++;
    }
  }
  if (crossed) {
    const finished = rs.map((r, i) => i).filter((i) => rs[i].done !== null && !race.order.includes(i));
    finished.sort((a, b) => rs[a].done - rs[b].done).forEach((i) => race.order.push(i));
  }
  if (race.order.length === rs.length || t >= MAX_T) {
    // nobody's out there for a minute: the stragglers are placed by distance
    rs.map((r, i) => i).filter((i) => !race.order.includes(i)).sort((a, b) => rs[b].x - rs[a].x).forEach((i) => race.order.push(i));
    race.over = true;
  }
}

/** A whole race, start to finish: the finishing order. */
export function simulate(field, rng = Math.random, auto = null) {
  const race = newRace(field, rng);
  while (!race.over) stepRace(race, rng, auto);
  return race.order;
}

/** chances(), a race at a time: yields after every race (so it can be time-sliced), returns the chances. */
function* chanceSteps(field, n, rng, auto) {
  const win = field.map(() => 0);
  const place = field.map(() => 0);
  for (let k = 0; k < n; k++) {
    const o = simulate(field, rng, auto);
    win[o[0]]++;
    place[o[0]]++;
    place[o[1]]++;
    yield;
  }
  return { win: win.map((c) => c / n), place: place.map((c) => c / n) };
}
const finish = (it) => {
  let r;
  while (!(r = it.next()).done);
  return r.value;
};

/** Chances of winning / placing (top 2), from n races. */
export function chances(field, n, rng = Math.random, auto = null) {
  return finish(chanceSteps(field, n, rng, auto));
}

/** Decimal odds (what a $1 bet pays back, stake included): shaded, cut, rounded down. */
export function price(p, n, min = 1.1) {
  const up = Math.min(1, p + 2 * Math.sqrt(Math.max(p * (1 - p), 0.25 / n) / n) + 1 / n);
  return Math.max(min, Math.min(MAX_ODDS, Math.floor(((1 - EDGE) / up) * 10) / 10));
}

/** The betting board: { win, place } decimal odds per lane. Each lane is priced on whichever is
 * better for it: nobody cheered, or every goat with cheers cheered perfectly. */
export function board(field, n = 1500, rng = Math.random) {
  return finish(boardSteps(field, n, rng));
}
/** The same board, a race at a time: a generator that yields between races and returns the board.
 * (The bookie's 1 500–3 000 races take a while: in a worker, or a few milliseconds a frame, derby.js.) */
export function* boardSteps(field, n = 1500, rng = Math.random) {
  const quiet = yield* chanceSteps(field, n, rng, null);
  const loud = field.some((r) => r.cheers) ? yield* chanceSteps(field, n, rng, 'cheer') : quiet;
  // (🃏 a goat with a power-up on it can be as good as certain to place: at worst you get your money
  // back on that one. The usual smallest odds would be giving it away)
  return field.map((r, i) => ({
    win: price(Math.max(quiet.win[i], loud.win[i]), n, r.hay || r.yell ? 1 : 1.1),
    place: price(Math.max(quiet.place[i], loud.place[i]), n, r.hay || r.yell ? 1 : 1.05),
  }));
}

/** 👯 What you can pay for when the room's race starts: the whole entry fee or none of it (your goat's
 * in everybody's race either way: unpaid, it runs for fun, no prize), then all your bets or none. */
export function cover(balance, bets, entered) {
  const entry = !!entered && balance >= ENTRY;
  const keep = bets > 0 && balance >= bets + (entry ? ENTRY : 0);
  return { entry, bets: keep, total: (entry ? ENTRY : 0) + (keep ? bets : 0) };
}

/** 👯 The online field: computer goats dealt from the room's `deal`, then friends' goats in the lanes
 * the server gave them (entrants: [{ id, owner, lane, name, speed, stamina, stub, hat, coat, pep }]). */
export function roomField(deal, entrants, me = -1) {
  const rng = seeded(deal);
  const field = makeField(null, rng).map((r) => ({ ...r, wear: rng() < 0.5 ? pick(['party', 'shades', 'bell', 'tophat'], rng) : null }));
  for (const e of entrants) {
    const { color } = field[e.lane];
    field[e.lane] = { name: e.name, color, coat: e.coat, wear: e.hat, speed: e.speed, stamina: e.stamina, stub: e.stub, cheers: e.pep, you: e.id === me, owner: e.owner, pid: e.id };
  }
  return field;
}

/** A whole online race from the seed: the same in every browser (pep talks are cheered by the bot). */
export function roomRace(field, seed) {
  const rng = seeded(seed);
  const race = newRace(field, rng);
  while (!race.over) stepRace(race, rng, 'cheer');
  return race;
}

/** What the race pays: bets is [{ lane, kind: 'win' | 'place', amount, odds }]. */
export function settle(order, bets) {
  return bets.reduce((sum, b) => sum + ((b.kind === 'win' ? order[0] === b.lane : order.slice(0, 2).includes(b.lane)) ? Math.floor(b.amount * b.odds) : 0), 0);
}

/** Your goat's prize money and XP for a finishing position (0 = won). */
export const purse = (pos) => PURSE[pos] || 0;
export const raceXp = (pos) => 20 + ([40, 20, 10][pos] || 0);
