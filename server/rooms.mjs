// 👯 The room server: who's in a room, how they're doing, and the shared wheel's rounds.
// Plain node, no dependencies: `SECRET_CODE=… node server/rooms.mjs` (PORT, default 8080). The dev server mounts it too.
//
//   POST /rooms/CODE/enter            { t, secret } → { pass }, if the secret code is right (401 if not)
//   GET  /rooms/CODE/events?t=TOKEN&pass=PASS   server-sent events: `hello` { id }, then a `room` snapshot on every change,
//                                     and `chat` [messages]: the room's last 30 on connect, then each new one
//   POST /rooms/CODE/state            { t, name, chips, wallet, won, place, seat, bets, news }
//   POST /rooms/CODE/spin             { t }  "I'm ready": starts the countdown, or spins if everyone is
//   POST /rooms/CODE/derby            { t, goat: { name, speed, stamina, stub, hat, coat, pep } } enter (or update) your goat;
//                                     { t } just open the countdown (to bet); { t, leave: true } out of the queue
//   POST /rooms/CODE/chat             { t, text } say something to the room (kept in memory: the last 30, gone when the room empties)
//   POST /rooms/list                  { t, pass } → { rooms: [{ code, names, full }] }, newest first (the pass from any /enter)
//   GET  /healthz
//
// Money is whatever each browser says it is (it's fake, and it lives in their localStorage anyway).
// The only thing the server decides is the winning number and when the wheel spins, and for the 🏁 goat
// derby, the lanes, the seed and when the race starts (every browser runs the same race from the seed).
// note: rooms live in memory, so run exactly one instance; players rejoin by themselves after a
// restart. Add a shared store (Redis) if one instance is ever not enough.

import http from 'node:http';
import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import { pathToFileURL } from 'node:url';

const MAX_ROOMS = 500;
const MAX_PLAYERS = 20;
const MAX_LISTED = 50; // note: the newest 50 rooms, no paging. Add it if there are ever more
const MAX_BODY = 16 * 1024;
const FEED = 20;
const CHAT = 30;
const CHAT_GAP = 500; // ms between two messages from one player
const PLACES = new Set(['roulette', 'slots', 'blackjack', 'rodeo', 'pong', 'heist', 'show']);
const GAMES = new Set(['roulette', 'slots', 'blackjack', 'rodeo', 'pong', 'arcade', 'show']);
const LANES = 6; // js/goat-math.js
const PEP_MAX = 4; // CHEER.max in js/goat-math.js
const HATS = new Set(['party', 'shades', 'bell', 'tophat', 'cape', 'crown']); // WEAR in js/goat3d.js

// ---------- nothing a browser sends is trusted as is ----------
const num = (v) => (Number.isFinite(v) ? Math.max(-1e15, Math.min(1e15, Math.round(v))) : 0);
const pocket = (v) => (Number.isInteger(v) && v >= 0 && v <= 36 ? v : null);
const cleanName = (v) => [...String(v ?? '').replace(/[\p{C}\s]+/gu, ' ').trim()].slice(0, 16).join('') || 'Nobody';
const cleanBets = (v) =>
  (Array.isArray(v) ? v : [])
    .slice(0, 160)
    .filter((b) => Array.isArray(b) && /^[a-z]{1,6}\d{0,2}(-\d{1,2})?$/.test(b[0]) && num(b[1]) > 0)
    .map(([key, amount]) => [key, num(amount)]);
// 🐐 goats: names as in js/goat-math.js cleanName (no markup characters, ever), stats 0…100
const goatName = (v) => String(v ?? '').replace(/[<>&"'`\\\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim().slice(0, 18).trim() || 'Goat';
const stat = (v) => (Number.isFinite(v) ? Math.max(0, Math.min(100, Math.round(v * 100) / 100)) : 0);
const cleanGoat = (g) => ({
  name: goatName(g.name),
  speed: stat(g.speed),
  stamina: stat(g.stamina),
  stub: stat(g.stub),
  hat: HATS.has(g.hat) ? g.hat : null,
  coat: typeof g.coat === 'string' && /^#[0-9a-f]{6}$/i.test(g.coat) ? g.coat : '#f2ede0',
  pep: Number.isInteger(g.pep) ? Math.max(0, Math.min(PEP_MAX, g.pep)) : 0,
});
const seed = () => randomInt(2 ** 32);
// 💬 chat: plain text (the browsers never put it in as markup), one line, 200 characters
const cleanText = (v) => [...String(v ?? '').replace(/[\p{C}\s]+/gu, ' ').trim()].slice(0, 200).join('');
// 🧑 how you look: short ids and colours only; each browser checks them against its own catalog
const LOOK = ['skin', 'hair', 'hairColor', 'facial', 'face', 'shirt', 'build', 'pants', 'shoes', 'top', 'hat', 'glasses', 'neck', 'held', 'back', 'tattoo'];
const cleanLook = (v) =>
  v && typeof v === 'object' ? Object.fromEntries(LOOK.map((k) => [k, typeof v[k] === 'string' && /^#?[\w-]{1,24}$/.test(v[k]) ? v[k] : null])) : null;

const hmac = (key, text) => createHmac('sha256', key).update(text).digest('hex');
const same = (a, b) => timingSafeEqual(Buffer.from(hmac('same', a)), Buffer.from(hmac('same', b)));
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));

/**
 * A (req, res) handler for everything under /rooms/.
 * @param secret  the code people need to play online (empty: anyone can)
 * @param betMs   how long everybody gets to bet once someone is ready
 * @param spinMs  how long a spin is given (the slowest ball takes 12s, then the chips move)
 * @param graceMs how long a dropped player keeps their place
 * @param derbyMs how long the derby queue stays open once someone's in it
 * @param raceMs  how long a race is given (most take 15–25s; the browsers finish it either way)
 */
export function createRooms({ secret = '', betMs = 15000, spinMs = 14000, graceMs = 8000, derbyMs = 20000, raceMs = 30000 } = {}) {
  const rooms = new Map();
  let ids = 0;
  let rounds = Date.now(); // never repeats, even after a restart

  function snapshot(r) {
    return {
      phase: r.phase,
      left: r.phase === 'idle' ? 0 : Math.max(0, r.endsAt - Date.now()),
      round: r.round,
      n: r.n,
      players: [...r.players.values()].filter((p) => p.state).map((p) => ({ id: p.id, ready: p.ready, ...p.state })),
      feed: r.feed,
      derby: {
        phase: r.derby.phase,
        left: r.derby.phase === 'idle' ? 0 : Math.max(0, r.derby.endsAt - Date.now()),
        deal: r.derby.deal, // the computer goats: public
        raceId: r.derby.raceId,
        seed: r.derby.seed, // how the race goes: only once it's started
        entrants: r.derby.phase === 'racing' ? r.derby.entrants : entries(r),
      },
    };
  }
  const entries = (r) => [...r.players.values()].filter((p) => p.entry && p.state).map((p) => ({ id: p.id, owner: p.state.name, ...p.entry }));
  const send = (res, event, data) => {
    if (res.writableLength > 1e6) return res.destroy(); // stopped reading: they'll reconnect
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };
  // bursts of changes go out as one snapshot
  function changed(r) {
    r.flush ??= setTimeout(() => {
      r.flush = null;
      const data = snapshot(r);
      for (const p of r.players.values()) if (p.res) send(p.res, 'room', data);
    }, 100);
  }
  function news(r, p, item) {
    r.feed = [{ id: ++ids, name: p.state.name, ...item }, ...r.feed].slice(0, FEED);
  }

  // ---------- 🎡 rounds: idle → bets (a countdown) → spin → idle ----------
  function phase(r, name, ms, then) {
    clearTimeout(r.timer);
    r.phase = name;
    r.endsAt = Date.now() + ms;
    if (then) r.timer = setTimeout(then, ms);
    changed(r);
  }
  function roll(r) {
    r.n = randomInt(37);
    r.round = ++rounds;
    for (const p of r.players.values()) p.ready = false;
    phase(r, 'spin', spinMs, () => {
      r.n = null;
      phase(r, 'idle', 0);
    });
  }
  function maybeRoll(r) {
    if (r.phase !== 'bets') return;
    const seated = [...r.players.values()].filter((p) => p.state?.seat);
    if (seated.length && seated.every((p) => p.ready)) roll(r);
  }

  // ---------- 🏁 the derby: idle → open (a countdown, the queue) → racing → idle ----------
  function derbyPhase(r, name, ms, then) {
    const d = r.derby;
    clearTimeout(d.timer);
    d.phase = name;
    d.endsAt = Date.now() + ms;
    if (then) d.timer = setTimeout(then, ms);
    changed(r);
  }
  function race(r) {
    const d = r.derby;
    d.entrants = entries(r); // frozen: whoever leaves now, their goat still runs
    d.seed = seed();
    d.raceId = ++rounds;
    for (const p of r.players.values()) p.entry = null;
    derbyPhase(r, 'racing', raceMs, () => {
      Object.assign(d, { entrants: [], seed: null, deal: seed() });
      derbyPhase(r, 'idle', 0);
    });
  }
  // no waiting for the clock once every goat in the room is in (and it's a race, not a solo)
  function maybeRace(r) {
    if (r.derby.phase !== 'open') return;
    const here = [...r.players.values()].filter((p) => p.state);
    if (here.filter((p) => p.entry).length >= 2 && here.every((p) => p.entry || !p.state.goat)) race(r);
  }
  function derby(r, p, b) {
    if (!p.state || r.derby.phase === 'racing') return 409; // say who you are first; and not mid-race
    if (b.leave === true) p.entry = null;
    else if (b.goat && typeof b.goat === 'object') {
      if (!p.entry) {
        const taken = new Set(entries(r).map((e) => e.lane));
        const free = [...Array(LANES).keys()].filter((l) => !taken.has(l));
        if (!free.length) return 409; // six goats is a race; seven is a stampede
        p.entry = { lane: free[randomInt(free.length)] };
      }
      Object.assign(p.entry, cleanGoat(b.goat)); // a pep talk is just entering again
    }
    if (r.derby.phase === 'idle' && b.leave !== true) derbyPhase(r, 'open', derbyMs, () => race(r));
    maybeRace(r);
    changed(r);
    return 204;
  }

  function drop(code, r, t) {
    const p = r.players.get(t);
    r.players.delete(t);
    if (!r.players.size) {
      clearTimeout(r.derby.timer);
      clearTimeout(r.timer);
      clearTimeout(r.flush);
      rooms.delete(code);
      return;
    }
    if (p?.state) news(r, p, { type: 'left' });
    maybeRoll(r);
    maybeRace(r);
    changed(r);
  }

  // ---------- http ----------
  function listen(req, res, code, t) {
    let r = rooms.get(code);
    if (!r) {
      if (rooms.size >= MAX_ROOMS) return reply(res, 503);
      rooms.set(code, (r = { players: new Map(), feed: [], chat: [], phase: 'idle', endsAt: 0, round: 0, n: null, timer: null, flush: null, derby: { phase: 'idle', endsAt: 0, deal: seed(), seed: null, raceId: 0, entrants: [], timer: null } }));
    }
    let p = r.players.get(t);
    if (!p) {
      if (r.players.size >= MAX_PLAYERS) return reply(res, 409);
      r.players.set(t, (p = { id: ++ids, state: null, ready: false, entry: null, res: null, gone: null }));
    }
    clearTimeout(p.gone);
    p.res?.end(); // the same player in a second tab: the newest one wins
    p.res = res;
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', 'X-Accel-Buffering': 'no' });
    res.write('retry: 2000\n\n');
    send(res, 'hello', { id: p.id });
    send(res, 'room', snapshot(r));
    send(res, 'chat', r.chat);
    const beat = setInterval(() => res.write(':\n\n'), 20000); // keeps proxies from hanging up
    res.on('close', () => {
      clearInterval(beat);
      if (p.res !== res) return;
      p.res = null;
      p.gone = setTimeout(() => drop(code, r, t), graceMs);
    });
  }

  function update(r, p, b) {
    const fresh = !p.state;
    p.state = {
      name: cleanName(b.name),
      chips: num(b.chips),
      wallet: num(b.wallet),
      won: num(b.won),
      place: PLACES.has(b.place) ? b.place : 'roulette',
      seat: b.seat === true,
      bets: cleanBets(b.bets),
      goat: b.goat === true, // has one: the derby waits for them
      look: cleanLook(b.look),
    };
    if (fresh) news(r, p, { type: 'joined' });
    for (const e of (Array.isArray(b.news) ? b.news : []).slice(0, 5)) {
      if (e?.game === 'derby' && Number.isInteger(e.place) && e.place >= 0 && e.place < LANES) news(r, p, { type: 'derby', goat: goatName(e.goat), place: e.place });
      if (GAMES.has(e?.game) && num(e.net)) news(r, p, { type: 'spin', game: e.game, net: num(e.net), n: pocket(e.n) });
    }
    maybeRoll(r); // the one everybody was waiting for may have walked off
    maybeRace(r);
    changed(r);
  }

  function chat(r, p, b) {
    const text = cleanText(b.text);
    if (!p.state || !text) return 400;
    if (Date.now() - (p.said || 0) < CHAT_GAP) return 429;
    p.said = Date.now();
    const m = { id: ++ids, from: p.id, name: p.state.name, text, at: p.said };
    r.chat = [...r.chat, m].slice(-CHAT);
    for (const q of r.players.values()) if (q.res) send(q.res, 'chat', [m]);
    return 204;
  }

  function ready(r, p) {
    if (!p.state || r.phase === 'spin' || p.ready) return;
    p.state.seat = true; // pressing SPIN is being at the table, even if that news is still on its way
    p.ready = true;
    if (r.phase === 'idle') phase(r, 'bets', betMs, () => roll(r));
    maybeRoll(r);
    changed(r);
  }

  // the pass is the secret code signed over your token: the code itself never ends up in a url (or a
  // log), there's nothing to remember here, and changing the code locks everybody out
  const passFor = (t) => hmac(`pass:${secret}`, t);
  // note: a wrong guess costs a second, not a lockout. Plenty for a decent code; add a limit per
  // address if anybody ever bothers guessing.
  async function enter(res, b) {
    if (typeof b?.t !== 'string' || !okToken(b.t)) return reply(res, 400);
    if (secret && !same(String(b.secret ?? '').trim(), secret)) {
      await wait(1000);
      return reply(res, 401);
    }
    res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ pass: passFor(b.t) }));
  }

  // only rooms with somebody in them right now, not the ones held for a player who dropped
  function list(res, b) {
    if (!okToken(b?.t)) return reply(res, 400);
    if (secret && !same(typeof b.pass === 'string' ? b.pass : '', passFor(b.t))) return reply(res, 401);
    const open = [...rooms]
      .map(([code, r]) => ({
        code,
        names: [...r.players.values()].filter((p) => p.res && p.state).map((p) => p.state.name),
        full: r.players.size >= MAX_PLAYERS,
      }))
      .filter((r) => r.names.length)
      .slice(-MAX_LISTED)
      .reverse();
    res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ rooms: open }));
  }

  const okToken = (t) => typeof t === 'string' && /^[\w-]{16,64}$/.test(t);
  const reply = (res, status) => res.writeHead(status).end();

  async function handle(req, res) {
    res.setHeader('Access-Control-Allow-Origin', '*'); // no cookies, and the rest needs the code: any page may play
    const url = new URL(req.url, 'http://x');
    const listing = url.pathname === '/rooms/list';
    const [, code, what] = /^\/rooms\/([A-Z0-9]{4,8})\/(enter|events|state|spin|derby|chat)$/.exec(url.pathname) || [];
    if (!code && !listing) return reply(res, 404);

    if (what === 'events') {
      const t = url.searchParams.get('t');
      if (req.method !== 'GET' || !okToken(t)) return reply(res, 400);
      if (secret && !same(url.searchParams.get('pass') || '', passFor(t))) return reply(res, 401);
      return listen(req, res, code, t);
    }
    if (req.method !== 'POST') return reply(res, 405);
    let body = '';
    try {
      req.setEncoding('utf8');
      for await (const chunk of req) {
        body += chunk;
        if (body.length > MAX_BODY) return reply(res, 413);
      }
      body = JSON.parse(body);
    } catch {
      return res.headersSent || reply(res, 400);
    }
    if (listing) return list(res, body);
    if (what === 'enter') return enter(res, body);
    const r = rooms.get(code);
    const p = okToken(body?.t) && r?.players.get(body.t);
    if (!p) return reply(res, 410); // not listening (any more): the browser reconnects first
    if (what === 'derby') return reply(res, derby(r, p, body));
    if (what === 'chat') return reply(res, chat(r, p, body));
    if (what === 'state') update(r, p, body);
    else ready(r, p);
    reply(res, 204);
  }
  // whatever a request manages to break, it only breaks itself: an uncaught error would end every room
  return (req, res) => handle(req, res).catch(() => (res.headersSent ? res.destroy() : reply(res, 400)));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const secret = (process.env.SECRET_CODE || '').trim();
  if (!secret) {
    console.error('Set SECRET_CODE: the code people need to play online.');
    process.exit(1); // never open to the whole internet by accident
  }
  const rooms = createRooms({ secret });
  const port = process.env.PORT || 8080;
  const server = http.createServer((req, res) => (req.url === '/healthz' ? res.end('ok') : rooms(req, res)));
  server.listen(port, () => console.log(`👯 room server on :${port}`));
  // containers get SIGTERM on every deploy: hang up so players reconnect to the new one
  process.on('SIGTERM', () => {
    server.close(() => process.exit(0));
    server.closeAllConnections();
  });
}
