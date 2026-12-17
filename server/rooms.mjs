// 👯 The room server: who's in a room, how they're doing, and the shared wheel's rounds.
// Plain node, no dependencies: `SECRET_CODE=… node server/rooms.mjs` (PORT, default 8080). The dev server mounts it too.
//
//   POST /rooms/CODE/enter            { t, secret } → { pass }, if the secret code is right (401 if not)
//   GET  /rooms/CODE/events?t=TOKEN&pass=PASS   server-sent events: `hello` { id }, then a `room` snapshot on every change
//   POST /rooms/CODE/state            { t, name, chips, wallet, won, place, seat, bets, news }
//   POST /rooms/CODE/spin             { t }  "I'm ready": starts the countdown, or spins if everyone is
//   POST /rooms/list                  { t, pass } → { rooms: [{ code, names, full }] }, newest first (the pass from any /enter)
//   GET  /healthz
//
// Money is whatever each browser says it is (it's fake, and it lives in their localStorage anyway).
// The only thing the server decides is the winning number and when the wheel spins.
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
const PLACES = new Set(['roulette', 'slots', 'blackjack', 'rodeo', 'pong', 'heist', 'show']);
const GAMES = new Set(['roulette', 'slots', 'blackjack', 'rodeo', 'pong', 'arcade', 'show']);

// ---------- nothing a browser sends is trusted as is ----------
const num = (v) => (Number.isFinite(v) ? Math.max(-1e15, Math.min(1e15, Math.round(v))) : 0);
const pocket = (v) => (Number.isInteger(v) && v >= 0 && v <= 36 ? v : null);
const cleanName = (v) => [...String(v ?? '').replace(/[\p{C}\s]+/gu, ' ').trim()].slice(0, 16).join('') || 'Nobody';
const cleanBets = (v) =>
  (Array.isArray(v) ? v : [])
    .slice(0, 160)
    .filter((b) => Array.isArray(b) && /^[a-z]{1,6}\d{0,2}(-\d{1,2})?$/.test(b[0]) && num(b[1]) > 0)
    .map(([key, amount]) => [key, num(amount)]);

const hmac = (key, text) => createHmac('sha256', key).update(text).digest('hex');
const same = (a, b) => timingSafeEqual(Buffer.from(hmac('same', a)), Buffer.from(hmac('same', b)));
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));

/**
 * A (req, res) handler for everything under /rooms/.
 * @param secret  the code people need to play online (empty: anyone can)
 * @param betMs   how long everybody gets to bet once someone is ready
 * @param spinMs  how long a spin is given (the slowest ball takes 12s, then the chips move)
 * @param graceMs how long a dropped player keeps their place
 */
export function createRooms({ secret = '', betMs = 15000, spinMs = 14000, graceMs = 8000 } = {}) {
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
    };
  }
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

  function drop(code, r, t) {
    const p = r.players.get(t);
    r.players.delete(t);
    if (!r.players.size) {
      clearTimeout(r.timer);
      clearTimeout(r.flush);
      rooms.delete(code);
      return;
    }
    if (p?.state) news(r, p, { type: 'left' });
    maybeRoll(r);
    changed(r);
  }

  // ---------- http ----------
  function listen(req, res, code, t) {
    let r = rooms.get(code);
    if (!r) {
      if (rooms.size >= MAX_ROOMS) return reply(res, 503);
      rooms.set(code, (r = { players: new Map(), feed: [], phase: 'idle', endsAt: 0, round: 0, n: null, timer: null, flush: null }));
    }
    let p = r.players.get(t);
    if (!p) {
      if (r.players.size >= MAX_PLAYERS) return reply(res, 409);
      r.players.set(t, (p = { id: ++ids, state: null, ready: false, res: null, gone: null }));
    }
    clearTimeout(p.gone);
    p.res?.end(); // the same player in a second tab: the newest one wins
    p.res = res;
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', 'X-Accel-Buffering': 'no' });
    res.write('retry: 2000\n\n');
    send(res, 'hello', { id: p.id });
    send(res, 'room', snapshot(r));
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
    };
    if (fresh) news(r, p, { type: 'joined' });
    for (const e of (Array.isArray(b.news) ? b.news : []).slice(0, 5)) {
      if (GAMES.has(e?.game) && num(e.net)) news(r, p, { type: 'spin', game: e.game, net: num(e.net), n: pocket(e.n) });
    }
    maybeRoll(r); // the one everybody was waiting for may have walked off
    changed(r);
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
    const [, code, what] = /^\/rooms\/([A-Z0-9]{4,8})\/(enter|events|state|spin)$/.exec(url.pathname) || [];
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
