// 👯 Self-check for the room server, over real http: node scripts/check-rooms.mjs
import assert from 'node:assert/strict';
import http from 'node:http';
import { createRooms } from '../server/rooms.mjs';

const server = http.createServer(createRooms({ betMs: 400, spinMs: 300, graceMs: 100 }));
await new Promise((ok) => server.listen(0, ok));
const base = `http://localhost:${server.address().port}/rooms/`;

async function join(code, t) {
  const ctl = new AbortController();
  const res = await fetch(`${base}${code}/events?t=${t}`, { signal: ctl.signal });
  const me = { status: res.status, room: null, seen: [], leave: () => ctl.abort() };
  me.post = (what, body = {}) => fetch(`${base}${code}/${what}`, { method: 'POST', body: JSON.stringify({ t, ...body }) }).then((r) => r.status);
  (async () => {
    let buf = '';
    for await (const c of res.body.pipeThrough(new TextDecoderStream())) {
      buf += c;
      const parts = buf.split('\n\n');
      buf = parts.pop();
      for (const p of parts) {
        const [, event, data] = /^event: (\w+)\ndata: (.*)$/.exec(p) || [];
        if (event === 'room') me.seen.push((me.room = JSON.parse(data)));
      }
    }
  })().catch(() => {});
  return me;
}
async function until(what, fn, ms = 1500) {
  for (const end = Date.now() + ms; Date.now() < end; await new Promise((r) => setTimeout(r, 10))) if (fn()) return;
  assert.fail(`timed out waiting for: ${what}`);
}
const A = 'a'.repeat(16);
const B = 'b'.repeat(16);
const seat = { seat: true, place: 'roulette' };

// two players see each other, and never each other's token
const a = await join('TEST', A);
const b = await join('TEST', B);
assert.equal(await a.post('state', { name: '  Al\n<b>ex</b>  ', chips: 1200.4, won: 200, bets: [['red', 50], ['__proto__', 5], ['n17', -1]], ...seat }), 204);
await b.post('state', { name: 'Bo', chips: 'lots', ...seat });
await until('both players', () => a.room?.players.length === 2 && b.room?.players.length === 2);
const al = b.room.players[0];
assert.equal(al.name, 'Al <b>ex</b>');
assert.equal(al.chips, 1200);
assert.deepEqual(al.bets, [['red', 50]]); // junk keys and amounts are dropped
assert.equal(b.room.players[1].chips, 0);
assert.ok(!JSON.stringify(b.seen).includes(A));

// one ready: a countdown, then the same number for everyone
await a.post('spin');
await until('countdown', () => b.room.phase === 'bets');
assert.equal(b.room.n, null); // nobody learns the number while bets are open
await until('spin', () => a.room.phase === 'spin' && b.room.phase === 'spin');
assert.ok(Number.isInteger(a.room.n) && a.room.n >= 0 && a.room.n <= 36);
assert.equal(a.room.n, b.room.n);
const first = a.room.round;
await until('idle again', () => a.room.phase === 'idle');

// everyone ready: no waiting for the clock
await a.post('spin');
const t0 = Date.now();
await b.post('spin');
await until('early spin', () => a.room.phase === 'spin');
assert.ok(Date.now() - t0 < 300);
assert.ok(a.room.round > first);
await until('idle', () => a.room.phase === 'idle');

// someone who walks off doesn't hold the table up
await a.post('spin');
await b.post('state', { name: 'Bo', seat: false, place: 'slots', news: [{ game: 'slots', net: 900 }, { game: 'evil', net: 1 }] });
await until('spin without Bo', () => a.room.phase === 'spin');
assert.deepEqual(a.room.feed.filter((f) => f.type === 'spin').map((f) => [f.name, f.net]), [['Bo', 900]]);

// SPIN pressed before the server heard they're back at the table still counts
await until('idle', () => a.room.phase === 'idle');
await b.post('spin');
await until('countdown for Bo', () => a.room.phase === 'bets' && a.room.players[1].seat);

// leaving, and things that aren't allowed
b.leave();
await until('Bo gone', () => a.room.players.length === 1);
assert.equal(await b.post('state', {}), 410);
assert.equal((await fetch(`${base}TEST/state`, { method: 'POST', body: '{' })).status, 400);
assert.equal((await fetch(`${base}TEST/state`, { method: 'POST', body: 'x'.repeat(20000) })).status, 413);
assert.equal((await fetch(`${base}nope!/events?t=${A}`)).status, 404);
assert.equal((await fetch(`${base}TEST/events?t=short`)).status, 400);

// the secret code
const locked = http.createServer(createRooms({ secret: 'lucky 17' }));
await new Promise((ok) => locked.listen(0, ok));
const door = `http://localhost:${locked.address().port}/rooms/TEST/`;
const enter = (t, secret) => fetch(`${door}enter`, { method: 'POST', body: JSON.stringify({ t, secret }) });
const knock = async (t, pass) => {
  const r = await fetch(`${door}events?t=${t}&pass=${pass}`);
  r.body?.cancel();
  return r.status;
};
assert.equal((await enter(A, 'lucky 18')).status, 401);
assert.equal((await enter(A)).status, 401);
const { pass } = await (await enter(A, ' lucky 17 ')).json();
assert.ok(!pass.includes('lucky'));
assert.equal(await knock(A, ''), 401);
assert.equal(await knock(B, pass), 401); // somebody else's pass is no good

// the list of rooms: only with your own pass, and nothing in it but codes and names
const list = (t, pass) => fetch(`${door}../list`, { method: 'POST', body: JSON.stringify({ t, pass }) });
const listed = async () => (await list(A, pass)).text();
const sit = async (t) => {
  const ctl = new AbortController();
  const { pass } = await (await enter(t, 'lucky 17')).json();
  assert.equal((await fetch(`${door}events?t=${t}&pass=${pass}`, { signal: ctl.signal })).status, 200);
  return () => ctl.abort();
};
assert.equal(await listed(), '{"rooms":[]}'); // getting a pass doesn't open a room
const seats = [await sit(A)];
await fetch(`${door}state`, { method: 'POST', body: JSON.stringify({ t: A, name: 'Al', chips: 5 }) });
for (const [t, p] of [[A], [A, ''], [A, { toString: 1 }], [B, pass]]) {
  const r = await list(t, p);
  assert.equal(r.status, 401);
  assert.equal(await r.text(), '');
}
assert.equal((await list('short', pass)).status, 400);
assert.equal((await fetch(`${door}../list`)).status, 405);
assert.equal(await listed(), '{"rooms":[{"code":"TEST","names":["Al"],"full":false}]}'); // all of it: no token
for (let i = 10; i < 29; i++) seats.push(await sit(`crowd-of-people${i}`));
assert.equal(await listed(), '{"rooms":[{"code":"TEST","names":["Al"],"full":true}]}');
for (const leave of seats) leave();
for (const end = Date.now() + 1500; (await listed()) !== '{"rooms":[]}'; ) assert.ok(Date.now() < end, 'an empty room is still listed');

// nonsense gets a 400, never a crash (that would take every room down)
const evil = { toString: 1, valueOf: 1 };
assert.equal((await enter(A, evil)).status, 400);
assert.equal(await a.post('state', { name: evil }), 400);
assert.equal(await a.post('state', { bets: [[evil, 5]] }), 400);
const raw = await new Promise((ok, no) => http.get({ port: locked.address().port, path: '//' }, ok).on('error', no));
assert.equal(raw.statusCode, 400);
raw.resume();

assert.equal(await knock(A, pass), 200);
locked.closeAllConnections();
locked.close();

a.leave();
server.closeAllConnections();
server.close();
console.log('rooms ok');
