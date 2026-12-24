// 👯 Self-check for the room server, over real http: node scripts/check-rooms.mjs
import assert from 'node:assert/strict';
import http from 'node:http';
import { createRooms, REGULARS, returns, total } from '../server/rooms.mjs';

const server = http.createServer(createRooms({ betMs: 400, spinMs: 300, graceMs: 100, derbyMs: 400, raceMs: 300 }));
await new Promise((ok) => server.listen(0, ok));
let base = `http://localhost:${server.address().port}/rooms/`;

async function join(code, t) {
  const ctl = new AbortController();
  const res = await fetch(`${base}${code}/events?t=${t}`, { signal: ctl.signal });
  const me = { status: res.status, room: null, seen: [], chat: [], hits: [], leave: () => ctl.abort() };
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
        if (event === 'chat') me.chat.push(...JSON.parse(data));
        if (event === 'hit') me.hits.push(JSON.parse(data));
      }
    }
  })().catch(() => {});
  return me;
}
// (six times as patient as the room needs: on a busy computer a slow answer is still the right answer)
async function until(what, fn, ms = 1500) {
  for (const end = Date.now() + ms * 6; Date.now() < end; await new Promise((r) => setTimeout(r, 10))) if (fn()) return;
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

// where you are in the 3D casino, and what you're wearing: numbers rounded and kept in the casino,
// 0 walking / 1 sat / 2 stood at a game, and a look of short words and colours, nothing else
const sent = (n = a.seen.length) => until('the update', () => a.seen.length > n);
const bo = () => a.room.players.find((p) => p.name === 'Bo');
const look = { skin: '#f1c27d', hat: null, big: true, n: 3e9, evil: '<script>', nested: { x: 1 }, list: [1], 'bad key': 'x', top: 'tshirt' };
let n = a.seen.length;
await b.post('state', { name: 'Bo', ...seat, pos: [12.345, 6.8, -1e9, 99, 2], look });
await sent(n);
assert.deepEqual(bo().pos, [12.3, 6.8, -2000, 50, 2]);
// (the look: only the avatar's own fields, as ids and colours; everything else is dropped)
assert.deepEqual(Object.entries(bo().look).filter(([, v]) => v), [['skin', '#f1c27d'], ['top', 'tshirt']]);
for (const [pos, want] of [
  [[1, 2, 3, 0.5, 1], [1, 2, 3, 0.5, 1]],
  [[1, 2, 3, 0.5, true], null], // numbers only
  [[1, 2, 3, 0.5, 7], [1, 2, 3, 0.5, 1]], // an old client's "sat": any truthy number
  [[1, 2, 3, 0.5, 0], [1, 2, 3, 0.5, 0]],
  [[1, 2, 3, NaN, 0], null],
  [[1, 2, 3, 0], null],
  ['1,2,3,0,0', null],
]) {
  n = a.seen.length;
  await b.post('state', { name: 'Bo', ...seat, pos, look: 'nope' }); // (still at the table: see below)
  await sent(n);
  assert.deepEqual(bo().pos, want, JSON.stringify(pos));
  assert.equal(bo().look, null);
}

// 💥 a punch and a shot: everybody hears it; four shots in a gun; nobody hits themselves, or a stranger
{
  const nb = a.seen.length;
  await b.post('state', { name: 'Bo', ...seat, gun: 'yes', down: true, block: 1, drunk: '3' });
  await sent(nb);
  assert.equal(bo().gun, false); // only a real true
  assert.equal(bo().down, true);
  assert.equal(bo().block, false); // (the same)
  assert.equal(bo().drunk, 0); // 🥴 (a whole number or nothing)
  // 🎲 what they're playing: only the shapes that are drawn, nothing else
  await b.post('state', { name: 'Bo', ...seat, swing: 7, block: true, drunk: 99, game: { g: 'bj', seat: 60, bet: 25.4, hands: [['AS', '10H', '<b>'], 'x'], extra: 1 } });
  await sent(a.seen.length);
  await until('the game', () => bo().game?.g === 'bj');
  assert.deepEqual(bo().game, { g: 'bj', seat: 60, bet: 25, hands: [['AS', '10H'], []] });
  assert.equal(bo().swing, 7);
  assert.equal(bo().block, true); // 🛡️ arms up: everybody sees it
  assert.equal(bo().drunk, 4); // 🥴 wasted's as drunk as it gets
  for (const [game, want] of [
    [{ g: 'bj', seat: 45 }, null], // no such stool
    [{ g: 'slots', grid: [['jade', 'DRAGON', 5]], win: -3 }, { g: 'slots', grid: [['jade', 'jade', 'jade']], win: 0 }],
    [{ g: 'rodeo', ride: true, stage: 9, lean: -4, off: 2 }, { g: 'rodeo', ride: true, stage: 2, lean: -1, off: 0 }],
    [{ g: 'poker' }, null],
  ]) {
    await b.post('state', { name: 'Bo', ...seat, game });
    await until(JSON.stringify(game), () => JSON.stringify(bo().game) === JSON.stringify(want));
  }
  await b.post('state', { name: 'Bo', ...seat });
  const ida = b.room.players.find((p) => p.name !== 'Bo').id;
  const idb = bo().id;
  const pause = () => new Promise((r) => setTimeout(r, 260));
  assert.equal(await b.post('hit', { to: ida, kind: 'punch' }), 204);
  await until('the punch', () => a.hits.length === 1 && b.hits.length === 1);
  assert.deepEqual(a.hits[0], { from: idb, to: ida, kind: 'punch' });
  assert.equal(await b.post('hit', { to: ida, kind: 'punch' }), 429); // one at a time
  await pause();
  assert.equal(await b.post('hit', { to: idb, kind: 'punch' }), 400); // yourself
  assert.equal(await b.post('hit', { to: 99999, kind: 'punch' }), 400); // nobody
  assert.equal(await b.post('hit', { to: ida, kind: 'kiss' }), 400);
  for (let i = 0; i < 4; i++) {
    assert.equal(await b.post('hit', { to: ida, kind: 'shot' }), 204);
    await pause();
  }
  assert.equal(await b.post('hit', { to: ida, kind: 'shot' }), 429); // the gun's empty
  assert.equal(await b.post('hit', { to: ida, kind: 'punch' }), 204); // fists never run out
  await until('every hit', () => a.hits.length === 6);
}

// one ready: a countdown, then the same number for everyone
await a.post('spin');
await until('countdown', () => b.room.phase === 'bets');
assert.equal(b.room.n, null); // nobody learns the number while bets are open
// how far along the phase is: what's gone and what's left add up to the whole of it
const along = (r, ms) => r.ago >= 0 && r.left >= 0 && Math.abs(r.ago + r.left - ms) <= 5;
assert.ok(along(b.room, 400), JSON.stringify([b.room.ago, b.room.left]));
await until('spin', () => a.room.phase === 'spin' && b.room.phase === 'spin');
assert.ok(Number.isInteger(a.room.n) && a.room.n >= 0 && a.room.n <= 36);
assert.equal(a.room.n, b.room.n);
assert.ok(along(a.room, 300), JSON.stringify([a.room.ago, a.room.left]));
const first = a.room.round;
// one wheel: SPIN while the ball's rolling starts nothing (no second round, no new number, nothing queued)
const rolling = { n: a.room.n, round: a.room.round };
n = a.seen.length;
assert.equal(await b.post('spin'), 204);
await b.post('state', { name: 'Bo', ...seat }); // (a change, so a fresh snapshot goes out)
await sent(n);
assert.equal(a.room.round, rolling.round);
if (a.room.phase === 'spin') assert.equal(a.room.n, rolling.n);
assert.ok(!a.room.players.some((p) => p.ready));
await until('idle again', () => a.room.phase === 'idle');
assert.equal(a.room.ago, 0);
await new Promise((r) => setTimeout(r, 250));
assert.equal(a.room.phase, 'idle'); // the SPIN that came too late didn't start the next one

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

// 💬 chat: everyone gets it, as text; flooding and junk get turned away; a late joiner gets the history
assert.equal(await a.post('chat', { text: '  hi\n<b>all</b>  ' }), 204);
assert.equal(await a.post('chat', { text: 'again' }), 429); // too fast
assert.equal(await b.post('chat', { text: '   ' }), 400);
assert.equal(await b.post('chat', { text: { toString: 1 } }), 400);
assert.equal(await b.post('chat', { text: 'yo' }), 204);
await until('the message', () => b.chat.length === 2);
assert.deepEqual(b.chat.map((m) => [m.name, m.text]), [['Al <b>ex</b>', 'hi <b>all</b>'], ['Bo', 'yo']]);
assert.ok(!JSON.stringify(b.chat).includes(A));
const late = await join('TEST', 'l'.repeat(16));
await until('the history', () => late.chat.length === 2);
late.leave();
await new Promise((r) => setTimeout(r, 520)); // (the flood gap)
assert.equal(await a.post('chat', { text: 'x'.repeat(500) }), 204);
await until('the long one', () => b.chat.length === 3);
assert.equal(b.chat[2].text.length, 200);

// 🧑 your look: ids and colours only
await a.post('state', { name: 'Al <b>ex</b>', look: { skin: '#f1c27d', hat: 'tophat', top: '<script>', glasses: 7, extra: 'x' }, ...seat });
await until('the look', () => b.room.players[0].look?.hat === 'tophat');
assert.deepEqual(Object.entries(b.room.players[0].look).filter(([, v]) => v), [['skin', '#f1c27d'], ['hat', 'tophat']]);

// 🏁 the goat derby, in the same room: a queue, a countdown, then one seed for everybody
await until('derby idle', () => a.room.derby?.phase === 'idle' && Number.isInteger(a.room.derby.deal) && a.room.derby.seed === null);
const deal = a.room.derby.deal;
assert.equal(await a.post('derby', { goat: { name: ' <i>Mr.\nHorns</i> ', speed: 999, stamina: -5, stub: 'x', hat: 'jetpack', coat: 'red', pep: 99 } }), 204);
await until('queue open', () => b.room.derby.phase === 'open' && b.room.derby.entrants.length === 1);
const [horns] = b.room.derby.entrants;
assert.ok(Number.isInteger(horns.lane) && horns.lane >= 0 && horns.lane < 6);
assert.deepEqual({ ...horns, id: 0, lane: 0 }, { id: 0, lane: 0, owner: 'Al <b>ex</b>', name: 'iMr.Horns/i', speed: 100, stamina: 0, stub: 0, hat: null, coat: '#f2ede0', pep: 4 });
assert.equal(b.room.derby.seed, null); // nobody knows how it goes yet
assert.ok(b.room.derby.left > 0 && b.room.derby.left <= 400);
assert.equal(await a.post('derby', { goat: { name: 'Mr. Horns', pep: 2, hat: 'crown' } }), 204); // a pep talk: same lane
await until('pep talk', () => b.room.derby.entrants[0]?.pep === 2 && b.room.derby.entrants[0].lane === horns.lane);
await b.post('derby', { goat: { name: 'Baaad Romance', speed: 50, stamina: 60, stub: 20, hat: 'tophat', coat: '#2b2622' } });
await until('race (everyone with a goat is in)', () => a.room.derby.phase === 'racing' && b.room.derby.phase === 'racing');
assert.ok(Number.isInteger(a.room.derby.seed));
assert.deepEqual(a.room.derby, b.room.derby);
assert.equal(new Set(a.room.derby.entrants.map((e) => e.lane)).size, 2);
assert.equal(await b.post('derby', { leave: true }), 409); // too late, it's running
await until('derby over', () => a.room.derby.phase === 'idle' && !a.room.derby.entrants.length && a.room.derby.deal !== deal);
await b.post('state', { name: 'Bo', place: 'slots', news: [{ game: 'derby', place: 1, goat: '<Romance>' }, { game: 'derby', place: 9 }] });
await until('derby news', () => a.room.feed[0]?.type === 'derby');
assert.deepEqual([a.room.feed[0].goat, a.room.feed[0].place, a.room.feed[1].type], ['Romance', 1, 'spin']);

// up to six lanes; a goat owner who isn't in yet holds the start; leaving the queue
{
  const herd = [];
  for (let i = 0; i < 8; i++) herd.push(await join('HERD', `herd-of-the-goats-${i}`));
  for (const h of herd) await h.post('state', { name: 'H', goat: true });
  assert.equal(await herd[0].post('derby', { goat: 'nope' }), 204); // nonsense is no goat (but it opens the countdown)
  for (let i = 0; i < 6; i++) assert.equal(await herd[i].post('derby', { goat: { name: `G${i}` } }), 204);
  assert.equal(await herd[6].post('derby', { goat: { name: 'Seven' } }), 409);
  await until('six lanes', () => herd[7].room?.derby.entrants.length === 6);
  assert.equal(herd[7].room.derby.phase, 'open'); // 6 and 7 have goats and aren't in: the clock decides
  assert.deepEqual(herd[7].room.derby.entrants.map((e) => e.lane).sort(), [0, 1, 2, 3, 4, 5]);
  assert.equal(await herd[5].post('derby', { leave: true }), 204);
  await until('one left the queue', () => herd[7].room.derby.entrants.length === 5);
  await until('the clock runs out', () => herd[7].room.derby.phase === 'racing', 1000);
  assert.equal(herd[7].room.derby.entrants.length, 5);
  for (const h of herd) h.leave();
}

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

// 🃏 blackjack: the server deals, one shoe for the whole table
{
  assert.deepEqual([total(['AS', 'KH']), total(['AS', 'AD', '9C']), total(['10S', '6H', 'QD'])], [{ total: 21, soft: true }, { total: 21, soft: true }, { total: 26, soft: false }]);
  let shoe = [];
  const table = http.createServer(createRooms({ graceMs: 100, bjBetMs: 300, bjTurnMs: 250, bjNpcMs: 20, bjDealerMs: 20, bjDoneMs: 150, bjShoe: () => [...shoe, ...Array(40).fill('2C')], bjNpcs: 0 }));
  await new Promise((ok) => table.listen(0, ok));
  base = `http://localhost:${table.address().port}/rooms/`;
  const x = await join('CARD', 'x'.repeat(16));
  const y = await join('CARD', 'y'.repeat(16));
  const bj = (me, act, extra = {}) => me.post('bj', { act, ...extra });
  assert.equal(await bj(x, 'sit', { seat: 0 }), 409); // say who you are first
  await x.post('state', { name: 'Xi' });
  await y.post('state', { name: 'Yu' });
  await until('both', () => x.room?.players.length === 2);
  const xid = x.room.players.find((p) => p.name === 'Xi').id;
  const yid = x.room.players.find((p) => p.name === 'Yu').id;
  const seatAt = (deg) => x.room.bj.seats.find((s) => s.seat === deg);
  const phaseIs = (ph) => until(`blackjack ${ph}`, () => x.room?.bj.phase === ph && y.room?.bj.phase === ph);

  // stools: real ones, free ones, one each
  assert.equal(await bj(x, 'sit', { seat: 0 }), 204);
  assert.equal(await bj(y, 'sit', { seat: 0 }), 409);
  assert.equal(await bj(y, 'sit', { seat: 45 }), 400);
  assert.equal(await bj(y, 'sit', { seat: '60' }), 400);
  assert.equal(await bj(y, 'sit', { seat: 60 }), 204);
  assert.equal(await bj(y, 'sit', { seat: -60 }), 409);
  assert.equal(await bj(y, 'dance'), 400);
  assert.equal(await bj(x, 'hit'), 409); // no round
  for (const amount of [3, 100001, 7.5, '10', null]) assert.equal(await bj(x, 'bet', { amount }), 400, String(amount));
  await until('two at the table', () => x.room.bj.seats.length === 2 && seatAt(0)?.who === xid && seatAt(60)?.who === yid);

  // round 1: Yu (60, dealt first) 10H 2C, Xi 5S 6D, the dealer 9C and 7H face down
  shoe = ['10H', '5S', '9C', '2C', '6D', '7H', 'KD', '10S', '6C'];
  assert.equal(await bj(x, 'bet', { amount: 10 }), 204);
  await phaseIs('bets');
  assert.ok(x.room.bj.left > 0);
  assert.equal(await bj(y, 'bet', { amount: 20 }), 204); // everybody's in: dealt now, not at the bell
  await phaseIs('play');
  assert.deepEqual(x.room.bj.dealer, ['9C', null]);
  assert.ok(!JSON.stringify(x.seen.at(-1).bj).includes('7H'), 'the hole card leaked');
  assert.deepEqual(x.room.bj.turn, { seat: 60, hand: 0 });
  assert.deepEqual(seatAt(0).hands[0].cards, ['5S', '6D']);
  const round1 = x.room.bj.round;
  assert.equal(await bj(x, 'hit'), 409); // not your turn
  assert.equal(await bj(y, 'double', { amount: 5 }), 204); // (any two: 12 + KD, bust, and done)
  await until("Xi's turn", () => x.room.bj.turn?.seat === 0);
  assert.equal(await bj(y, 'hit'), 409);
  assert.equal(await bj(x, 'split'), 409); // 5 and 6 are no pair
  assert.equal(await bj(x, 'double'), 204); // 11 + 10S
  await phaseIs('done');
  assert.deepEqual(x.room.bj.dealer, ['9C', '7H', '6C']);
  assert.deepEqual(seatAt(60).hands.map((h) => [h.cards.length, h.bet, h.result, h.pays]), [[3, 40, 'bust', 0]]);
  assert.deepEqual(seatAt(0).hands.map((h) => [h.cards.join(), h.bet, h.result, h.pays]), [['5S,6D,10S', 20, 'win', 2]]);
  assert.equal(x.room.bj.round, round1);
  await phaseIs('idle');
  assert.deepEqual(seatAt(0).hands, []);

  // round 2: nobody moves, the clock stands for them; nobody waits forever
  shoe = ['10H', '5S', '9C', '2C', '6D', '7H', 'KD'];
  await bj(x, 'bet', { amount: 10 });
  await bj(y, 'bet', { amount: 10 });
  await phaseIs('play');
  await phaseIs('done');
  assert.deepEqual(x.room.bj.seats.map((s) => s.hands.map((h) => [h.result, h.pays])), [[['win', 2]], [['win', 2]]]); // 12 and 11 against 26
  assert.ok(x.room.bj.round > round1);
  await phaseIs('idle');

  // round 3: Yu gets up mid-hand: she stands, the stool's free, and it's Xi's turn
  shoe = ['10H', '5S', '9C', '2C', '6D', '7H', '3C'];
  await bj(x, 'bet', { amount: 10 });
  await bj(y, 'bet', { amount: 10 });
  await until('Yu to play', () => x.room.bj.turn?.seat === 60);
  assert.equal(await bj(y, 'leave'), 204);
  await until('Xi to play', () => x.room.bj.turn?.seat === 0 && seatAt(60).who === null);
  assert.equal(await bj(y, 'sit', { seat: 60 }), 409); // (her cards are still on the felt)
  assert.equal(await bj(x, 'stand'), 204);
  await phaseIs('done');
  assert.deepEqual(seatAt(60).hands.map((h) => h.result), ['lose']); // 12 against 19
  await phaseIs('idle');
  assert.equal(seatAt(60), undefined);

  // a countdown: Yu's back but doesn't bet, so the bell deals Xi in alone
  shoe = ['AS', '9C', 'KH', '7H'];
  assert.equal(await bj(y, 'sit', { seat: -82 }), 204);
  await bj(x, 'bet', { amount: 10 });
  await phaseIs('bets');
  await phaseIs('done'); // (a blackjack plays itself)
  assert.deepEqual(x.room.bj.seats.map((s) => [s.seat, s.hands.length]), [[0, 1], [-82, 0]]);
  assert.deepEqual(seatAt(0).hands.map((h) => [h.result, h.pays]), [['bj', 2.5]]);
  assert.deepEqual(x.room.bj.dealer, ['9C', '7H']); // nobody left to beat: no more cards
  await phaseIs('idle');

  // the dealer peeks: blackjack against blackjack is a push, and nobody plays
  assert.equal(await bj(y, 'leave'), 204);
  shoe = ['AS', 'AD', 'KH', 'KC'];
  await bj(x, 'bet', { amount: 10 });
  await phaseIs('done');
  assert.deepEqual(seatAt(0).hands.map((h) => [h.result, h.pays]), [['push', 1]]);
  await phaseIs('idle');

  // a split: two hands, the second gets its card when its turn comes; only once
  shoe = ['8S', '9C', '8H', '7H', '3D', 'KD', '10C'];
  await bj(x, 'bet', { amount: 25 });
  await phaseIs('play');
  assert.equal(await bj(x, 'split'), 204);
  await until('two hands', () => seatAt(0).hands.length === 2);
  assert.deepEqual(seatAt(0).hands.map((h) => h.cards), [['8S', '3D'], ['8H']]);
  assert.equal(await bj(x, 'stand'), 204);
  await until('the second hand', () => x.room.bj.turn?.hand === 1);
  assert.deepEqual(seatAt(0).hands[1].cards, ['8H', 'KD']);
  assert.equal(await bj(x, 'split'), 409);
  assert.equal(await bj(x, 'stand'), 204);
  await phaseIs('done');
  assert.deepEqual(seatAt(0).hands.map((h) => [h.bet, h.result, h.pays]), [[25, 'win', 2], [25, 'win', 2]]); // the dealer: 26
  await phaseIs('idle');

  // walking out of the room frees the stool (after the grace)
  assert.equal(await bj(y, 'sit', { seat: -60 }), 204);
  await until('Yu sat', () => x.room.bj.seats.length === 2);
  y.leave();
  await until('Yu gone', () => x.room.players.length === 1);
  assert.deepEqual(x.room.bj.seats.map((s) => s.seat), [0]);
  x.leave();
  table.closeAllConnections();
  table.close();

  // 🤖 regulars sit down with the first player, bet and play by themselves, and leave when punched
  // (a stacked deck, 18 against 17: a natural would skip the very phases we wait for)
  const plain = ['10S', '9S', '10H', '8H', '9D', '7D', ...Array(40).fill('2C')];
  const npcs = http.createServer(createRooms({ bjBetMs: 200, bjTurnMs: 800, bjNpcMs: 10, bjDealerMs: 10, bjDoneMs: 800, bjNpcs: 2, bjShoe: () => [...plain] }));
  await new Promise((ok) => npcs.listen(0, ok));
  base = `http://localhost:${npcs.address().port}/rooms/`;
  const z = await join('PALS', 'z'.repeat(16));
  await z.post('state', { name: 'Zo' });
  assert.equal(await bj(z, 'sit', { seat: 0 }), 204);
  await until('the regulars', () => z.room?.bj.seats.length === 3);
  const regs = z.room.bj.seats.filter((s) => s.npc);
  assert.equal(regs.length, 2);
  assert.ok(regs.every((s) => s.who === null && typeof s.npc === 'string' && s.seat !== 0));
  assert.equal(await bj(z, 'kick', { seat: 0 }), 400); // that's a person
  assert.equal(await bj(z, 'kick', { seat: regs[0].seat }), 204);
  await until('one went home', () => z.room.bj.seats.length === 2);
  assert.equal(await bj(z, 'bet', { amount: 5 }), 204);
  await until('the regular bets', () => z.room.bj.seats.find((s) => s.npc)?.bet > 0 || z.room.bj.phase === 'play');
  await until('the deal', () => z.room.bj.phase === 'play');
  assert.equal(await bj(z, 'kick', { seat: regs[1].seat }), 409); // not mid-hand
  await until('the end', () => z.room.bj.phase === 'done', 3000);
  const reg = z.room.bj.seats.find((s) => s.npc).hands[0];
  assert.ok(reg.done && [0, 1, 2, 2.5].includes(reg.pays));
  const peeked = z.room.bj.dealer.length === 2 && total(z.room.bj.dealer).total === 21; // (then nobody plays)
  assert.ok(peeked || total(reg.cards).total >= 17, reg.cards.join());
  z.leave();
  npcs.closeAllConnections();
  npcs.close();

  // 🤖 a room with regulars of its own: Big Tony's at the wheel, so he isn't dealt in at the table
  // too, and a stool's left over for Marco (he plays cards: js/others3d.js sits him on it)
  const vegas = http.createServer(createRooms({ regulars: REGULARS, botMs: 1e6, bjNpcs: 4 }));
  await new Promise((ok) => vegas.listen(0, ok));
  base = `http://localhost:${vegas.address().port}/rooms/`;
  const v = await join('VEGAS', 'v'.repeat(16));
  await v.post('state', { name: 'Vi' });
  assert.equal(await bj(v, 'sit', { seat: 0 }), 204);
  await until('the regulars', () => v.room?.bj.seats.length > 1);
  const floor = REGULARS.VEGAS.map((r) => r.name.replace(/🤖/gu, '').trim());
  const dealt = v.room.bj.seats.filter((s) => s.npc).map((s) => s.npc);
  assert.equal(dealt.length, 5 - 1 - REGULARS.VEGAS.filter((r) => r.place === 'blackjack').length, dealt.join());
  assert.ok(dealt.every((n) => !floor.some((f) => n === f || n.startsWith(f + ' '))), dealt.join());
  v.leave();
  vegas.closeAllConnections();
  vegas.close();
}

// 🤖 the regulars: every bet they make is a fair one minus the zero, and they play on with nobody watching
for (const [code, people] of Object.entries(REGULARS))
  for (const { name, likes = [] } of people)
    for (const key of likes) assert.equal([...Array(37).keys()].reduce((sum, n) => sum + returns(key, n), 0), 36, `${code}: ${name} bets on ${key}`);
assert.deepEqual([returns('n0', 0), returns('even', 0), returns('low', 0), returns('col3', 0)], [36, 0, 0, 0]);
assert.deepEqual([returns('black', 17), returns('col2', 17), returns('dozen2', 17), returns('high', 17)], [2, 3, 3, 0]);

const casino = http.createServer(createRooms({ betMs: 800, spinMs: 250, graceMs: 100, regulars: REGULARS, botMs: 40 }));
await new Promise((ok) => casino.listen(0, ok));
base = `http://localhost:${casino.address().port}/rooms/`;
const { rooms: open } = await (await fetch(`${base}list`, { method: 'POST', body: JSON.stringify({ t: A }) })).json();
assert.deepEqual(open.map((r) => r.code).sort(), Object.keys(REGULARS).sort());
const c = await join('VEGAS', A);
const bot = (r, name) => r.players.find((p) => p.name === name);
for (const { name, likes } of REGULARS.VEGAS) {
  await until(`${name} to win or lose something`, () => c.seen.some((r) => bot(r, name)?.won), 15000);
  if (likes) await until(`${name} to bet`, () => c.seen.some((r) => bot(r, name)?.bets.length), 15000);
  // nobody's money comes out of nowhere: chips + what's on the table - what they won only moves by a trip to the ATM
  const worth = (r) => { const p = bot(r, name); return p.chips + p.bets.reduce((s, [, x]) => s + x, 0) - p.won; };
  for (const r of c.seen) assert.equal((worth(r) - worth(c.seen[0])) % 1000, 0, name);
}
// somebody real at the table, still thinking: the regulars wait for the whole countdown
assert.equal(await c.post('state', { name: 'Al', ...seat }), 204);
await until('a fresh round', () => c.room.phase === 'idle' && bot(c.room, 'Al'), 5000);
await until('a countdown', () => c.room.phase === 'bets');
const started = Date.now();
await until('the spin', () => c.room.phase === 'spin');
assert.ok(Date.now() - started > 600, "didn't wait for the person at the table");
// they all have a face, and text back; but the chat still goes when the last real person does
assert.ok(c.room.players.filter((p) => p.name.endsWith('🤖')).every((p) => p.look?.skin));
assert.equal(await c.post('chat', { text: 'anybody here?' }), 204);
await until('an answer', () => c.chat.some((m) => m.name.endsWith('🤖')));
// 🚶 they're regulars (bot, and nobody else can say so), and now and then one goes for a stroll: with
// nothing on the table and not at it, so nobody waits for them
assert.equal(await c.post('state', { name: 'Al', ...seat, bot: true, walk: { seed: 1, ms: 5, ago: 0 } }), 204);
await new Promise((r) => setTimeout(r, 150));
assert.ok(!('bot' in bot(c.room, 'Al')) && !('walk' in bot(c.room, 'Al')));
assert.ok(REGULARS.VEGAS.every(({ name }) => bot(c.room, name).bot === true));
await until('a stroll', () => c.seen.some((r) => r.players.some((p) => p.walk)), 20000);
for (const r of c.seen) for (const p of r.players.filter((q) => q.walk)) {
  assert.ok(Number.isInteger(p.walk.seed) && p.walk.ms > 0 && p.walk.ago >= 0, 'a stroll says where and how long');
  assert.ok(!p.seat && !p.bets.length, `${p.name} went walkabout with chips down`);
}
// 💥 and you can hit one: everybody sees it, and they've got something to say about it
const tony = bot(c.room, 'Big Tony 🤖');
const said = c.chat.length;
// (one regular talks at a time: when somebody else was typing he says nothing, so he gets another)
const complained = () => c.chat.slice(said).some((m) => m.name === tony.name);
for (let i = 0; i < 20 && !complained(); i++) {
  const { length } = c.hits;
  assert.equal(await c.post('hit', { to: tony.id, kind: 'punch' }), 204);
  await until('the punch', () => c.hits.slice(length).some((h) => h.to === tony.id && h.kind === 'punch'));
  for (let t = 0; t < 70 && !complained(); t++) await new Promise((r) => setTimeout(r, 10));
}
assert.ok(complained(), 'a complaint');
c.leave();
await new Promise((r) => setTimeout(r, 400)); // (past the grace)
const next = await join('VEGAS', B);
await until('the room', () => next.room);
await new Promise((r) => setTimeout(r, 50));
assert.ok(!next.chat.some((m) => m.text === 'anybody here?'));
console.log('rooms ok');
process.exit(); // the regulars would go on forever
