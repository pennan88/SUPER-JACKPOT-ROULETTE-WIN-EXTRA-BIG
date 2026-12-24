// 👯 FRIENDS, an app on your phone: play in a room with other people. See how everyone's doing and how
// much money they have, live, and share the one roulette wheel: same countdown, same ball, same number.
// (There's one wheel in the hall, so in a room nobody gets a private one: SPIN joins the room's round.)
// The other half is server/rooms.mjs. Until you join a room, all that is ever sent is the secret code, to see which rooms are open.

import { on, emit } from './events.js';
import { portraitAsync, publicLook } from './avatar.js';

// Where the room server lives. Your own machine: the dev server runs one. Otherwise: index.html says.
const BASE = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? '' : document.querySelector('meta[name="sjr-rooms"]')?.content.replace(/\/$/, '') || '';
const TICK = 500; // ms between looks at what changed (and so, at most, between updates sent)
const LANDS = 12500; // ms: by now the ball has stopped in everybody's browser
const SPIN_MS = 14000; // how long the server gives a spin (rooms.mjs spinMs: for a server too old to say `ago`)
const COLORS = ['#ff5a8c', '#4cc9f0', '#ffd23f', '#9b5de5', '#5ee08f', '#ff924c', '#c0f36b', '#f4a3ff'];
const PLACES = { roulette: '🎡 Roulette', slots: '🐉 Dragon Rush', blackjack: '🃏 Blackjack', rodeo: "🐂 Ol' Payout", pong: '🍺 Beer pong', heist: '🦹 "Out"', show: '📺 On live TV' };
const GAMES = { roulette: 'the wheel', slots: 'Dragon Rush', blackjack: 'blackjack', rodeo: "Ol' Payout", pong: 'beer pong', arcade: 'the arcade', show: 'live TV' };

const WAKING = 'If nobody has played for a while, the casino needs about 15 seconds to wake up.';

const money = (n) => (n < 0 ? '-' : '') + '$' + Math.abs(n).toLocaleString('en-US');
const signed = (n) => (n > 0 ? '+' : '') + money(n);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`); // other people's names
const color = (id) => COLORS[id % COLORS.length];
const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(5)), (b) => 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[b % 31]).join('');
const newToken = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');

/**
 * @param board    the LED board by the wheel (props3d.js): who's winning in your room goes up on it
 * @param phone    () => the phone
 * @param look     () => your character's look (people in the room see it, in the list and walking round the 3D casino)
 * @param state    () => { chips, wallet, place, here (at the roulette table, looking at it), bets: [[key, amount]],
 *                  pos (in the 3D casino: others3d.js whereAmI()), gun, down, swing, block (💥 brawl.js), drunk (🥴 0–4, booze.js),
 *                  game (🎲 what you're playing, for friends' screens: blackjack.js, slots.js, rodeo.js shared()) }
 * @param onRound  (n, { late, ride }) => the shared wheel is spinning, and it lands on n. late: ms since the
 *                 ball went (catch up); ride: you were in the room before it went (your chips can be on it)
 * @param onTick   () => repaint the SPIN button
 * @param cellOf   (key) => the betting spot's element, if there is one
 * @param onGhosts ([[key, [{ name, color, amount }]]]) => draw everybody else's chips on the 3D table
 * @param onDerby  (derby, id) => the room's 🏁 goat derby (as sent: check it), and which entrant is you; null: no room
 * @param onBj     (bj, id) => the room's 🃏 blackjack table (the server deals: blackjack.js sync), and which player is you; null: no room
 */
export function createOnline({ board, store, sound, toast, phone, look: myLook, state, onRound, onTick, cellOf, onDerby, onGhosts, onBj }) {
  const me = { name: '', secret: '', token: newToken(), room: null, won: 0, ...store.get('fr.online', {}) };
  delete me.shared; // (there used to be a private-wheel switch: one wheel, one ball, now)
  const save = () => store.set('fr.online', me);
  const invited = (new URLSearchParams(location.search).get('room') || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
  let view = null;
  let es = null; // the open connection
  let retry = null;
  let attempt = 0; // the latest try at connecting
  let id = 0; // which player in the room is you
  let room = null; // the latest snapshot
  let endsAt = 0; // when this phase ends, on our own clock
  let seen = 0; // the last round we spun (or knew about)
  let sent = ''; // what the server last heard from us
  let posting = false;
  let news = []; // results to tell the room about
  let holdUntil = 0; // keep a shared result to ourselves until everybody's ball has landed
  let error = '';
  let looking = 0; // the latest look at which rooms are open
  let chat = []; // 💬 the room's messages (the server keeps the last 30, in memory)
  let unread = 0;

  const inRoom = () => !!(me.room && room);
  const shared = inRoom; // in a room, the wheel is the room's
  const mine = () => room?.players.find((p) => p.id === id);
  const left = () => Math.max(0, Math.ceil((endsAt - performance.now()) / 1000));

  // ---------- the connection ----------
  function giveUp(why) {
    leave();
    error = why;
    phone()?.refresh('online');
  }

  const enter = (code, secret) => fetch(`${BASE}/rooms/${code}/enter`, { method: 'POST', body: JSON.stringify({ t: me.token, secret }) });

  async function connect(first = false) {
    clearTimeout(retry);
    es?.close();
    es = null;
    const my = ++attempt;
    // the secret code gets us a pass; the pass opens the door
    let pass;
    try {
      const r = await enter(me.room, me.secret);
      if (my !== attempt) return; // left, or tried again, in the meantime
      if (r.status === 401) return giveUp(me.secret ? "That's not the secret code." : 'You need the secret code to play online.');
      if (!r.ok) throw Error(r.status);
      ({ pass } = await r.json());
    } catch {
      if (my !== attempt) return;
      if (first) return giveUp("The casino's online desk isn't answering. Try again in a bit.");
      retry = setTimeout(connect, 5000);
      return;
    }
    if (my !== attempt) return;
    const s = (es = new EventSource(`${BASE}/rooms/${me.room}/events?t=${me.token}&pass=${pass}`));
    s.addEventListener('hello', (e) => {
      first = false;
      id = JSON.parse(e.data).id;
      sent = ''; // a new connection (or a restarted server) knows nothing about us
      setTimeout(tick);
    });
    s.addEventListener('room', (e) => got(JSON.parse(e.data)));
    let history = true; // the first batch on a connection is what was said before: no buzzing for that
    s.addEventListener('chat', (e) => {
      const fresh = JSON.parse(e.data).filter((m) => m && typeof m.text === 'string' && !chat.some((c) => c.id === m.id));
      chat = [...chat, ...fresh].slice(-30);
      const theirs = history ? [] : fresh.filter((m) => m.from !== id);
      history = false;
      unread += theirs.length;
      phone()?.chatIn?.(theirs);
    });
    // 💥 somebody hit somebody (brawl.js): from, to, kind, with their names
    s.addEventListener('hit', (e) => {
      const h = JSON.parse(e.data);
      const name = (who) => room?.players.find((p) => p.id === who)?.name;
      emit('hit', { ...h, me: id, fromName: name(h.from), toName: name(h.to) });
    });
    s.onerror = () => {
      if (s !== es) return;
      if (first) return giveUp("Can't get into that room right now. It may be full.");
      room = null;
      onDerby(null);
      onBj?.(null);
      paint();
      // the browser retries by itself, unless it was turned away
      if (s.readyState === EventSource.CLOSED) retry = setTimeout(connect, 5000);
    };
  }

  function join(code) {
    if (me.room !== code) me.won = 0; // a new room, a clean slate
    me.room = code;
    error = '';
    save();
    connect(true);
  }

  function leave() {
    attempt++;
    clearTimeout(retry);
    es?.close();
    es = room = me.room = null;
    news = [];
    chat = [];
    unread = 0;
    onDerby(null);
    onBj?.(null);
    save();
    paint();
  }

  async function post(what, body) {
    try {
      // a plain string body: no CORS preflight
      const r = await fetch(`${BASE}/rooms/${me.room}/${what}`, { method: 'POST', body: JSON.stringify({ t: me.token, ...body }) });
      return r.ok;
    } catch {
      return false;
    }
  }

  // which rooms are open. Only when you look (or ask again): polling would keep an idle server awake
  async function look(asked = false) {
    const my = ++looking;
    const say = (text, rooms = []) => {
      if (my !== looking || !view || me.room) return; // walked off, or asked again, in the meantime
      view.querySelector('.on-rooms').innerHTML = roomsHtml(rooms);
      view.querySelector('.on-look').textContent = text;
    };
    const secret = view.querySelector('[name=secret]').value.trim();
    if (!secret && !asked) return say("Fill in the secret code to see who's playing.");
    view.querySelector('.on-look').textContent = `📡 Peeking through the doors… ${WAKING}`;
    try {
      let r = await enter('LOBBY', secret); // a pass is good for any room, and getting one doesn't open any
      if (r.ok) r = await fetch(`${BASE}/rooms/list`, { method: 'POST', body: JSON.stringify({ t: me.token, pass: (await r.json()).pass }) });
      if (r.status === 401) return say(secret ? "That's not the secret code." : "You need the secret code to see who's playing.");
      if (r.status === 404) return say("Can't see the rooms from here yet. A room code still gets you in."); // an older server
      if (!r.ok) throw Error(r.status);
      const { rooms } = await r.json();
      say(rooms.length ? '' : 'Nobody is losing money right now. Open a room and be the first.', rooms);
    } catch {
      say("The casino's online desk isn't answering. Try again in a bit.");
    }
  }

  // tell the room what changed, if anything did
  async function tick() {
    if (!inRoom()) return;
    onTick();
    paintBoard();
    if (posting || performance.now() < holdUntil) return;
    const s = state();
    const body = { name: me.name, chips: s.chips, wallet: s.wallet, won: me.won, place: s.place, seat: !!s.here, bets: s.bets, goat: !!s.goat, look: publicLook(myLook()), pos: s.pos ?? null, gun: !!s.gun, down: !!s.down, swing: s.swing | 0, block: !!s.block, drunk: s.drunk | 0, game: s.game ?? null };
    const now = JSON.stringify(body);
    if (now === sent && !news.length) return;
    const telling = news.splice(0, 5);
    posting = true;
    if (await post('state', { ...body, news: telling })) sent = now;
    else news.unshift(...telling);
    posting = false;
  }
  setInterval(tick, TICK);
  document.addEventListener('visibilitychange', tick); // don't let the table wait for a hidden tab

  let feedSeen = null; // the newest feed id we've shown; null until the first snapshot (no toasts for old news)
  function got(r) {
    const before = room; // (null: this is the first we've heard of the room, on this connection)
    room = r;
    // 🤖 a regular off for a stroll: when they got up, on our own clock (others3d.js walks them)
    const now = performance.now();
    for (const p of r.players || []) if (p.walk) p.walk.from = now - (Number(p.walk.ago) || 0);
    const fresh = (r.feed || []).filter((f) => feedSeen !== null && f.id > feedSeen && (f.type === 'joined' || f.type === 'left'));
    feedSeen = Math.max(feedSeen ?? 0, ...(r.feed || []).map((f) => f.id || 0));
    for (const f of fresh.reverse()) if (f.name !== me.name) toast(f.type === 'joined' ? `👋 ${f.name} walked into the room` : `🚪 ${f.name} went home`);
    endsAt = performance.now() + r.left;
    // a round we haven't seen: everybody sees the ball, however late the news got here (a slow
    // connection, or you walked in mid-spin): it just catches up. Exactly once a round (seen)
    if (r.phase === 'spin' && r.round !== seen) {
      seen = r.round;
      const late = Math.max(0, Number.isFinite(r.ago) ? r.ago : SPIN_MS - r.left);
      holdUntil = performance.now() + Math.max(0, LANDS - late);
      // only chips that were down before the ball went ride it: walk in on a spin and you watch this one
      onRound(r.n, { late, ride: !!before && before.round !== r.round });
    }
    onDerby(r.derby, id);
    onBj?.(r.bj ?? null, id); // (an older server has no table: null)
    paint();
  }

  // every result, from any game, counts; only the ones worth gossiping about are news
  on('spin', ({ game, net, n }) => {
    if (!me.room || !net) return;
    me.won += net;
    save();
    if (game === 'roulette' || Math.abs(net) >= 100) news = [...news, { game, net, n }].slice(-5);
  });

  // ---------- what it looks like ----------
  const ranked = () => [...room.players].sort((a, b) => b.won - a.won || a.id - b.id);
  const dot = (p) => `<i class="on-dot" style="--c:${color(p.id)}">${esc([...p.name][0])}</i>`;
  // 🧑 their character's face (a 3D render, so one per look, kept), or their initial without one.
  // Taken one at a time, each in the background (avatar.js portraitAsync: built in a spare moment,
  // its shaders made off to the side, the picture taken in another spare moment), never all at
  // once: walk into a room of eight and that's eight renders, and the phone would freeze in your hand
  const faces = new Map();
  const sitting = new Map(); // look key → look: the faces still to take
  let taking = false;
  function face(p) {
    if (!p?.look) return dot(p ?? { id: 0, name: '?' });
    const l = publicLook(p.look);
    const k = JSON.stringify(l);
    if (!faces.has(k)) {
      sitting.set(k, l);
      takeFaces();
    }
    return faces.get(k) ? `<img class="on-face" src="${faces.get(k)}" alt="" style="--c:${color(p.id)}">` : dot(p);
  }
  function takeFaces() {
    if (taking || !sitting.size) return;
    taking = true;
    const [[k, l]] = sitting;
    sitting.delete(k);
    faces.set(k, ''); // (being taken: their initial till it's ready, and not asked for twice)
    portraitAsync(l, 48, { quiet: true })
      .then(
        (url) => faces.set(k, url),
        () => faces.set(k, '') // no WebGL: initials it is
      )
      .then(() => {
        taking = false;
        paintApp(); // (in place: only what changed)
        takeFaces();
      });
  }
  // 🤫 (nobody tells you this)
  const boss = () => me.name.trim().toLowerCase() === 'admin';

  function listHtml() {
    if (!room) return `<p class="st-note">📡 Connecting… ${WAKING}</p>`;
    return `<ol class="on-list">${ranked()
      .map(
        (p, i) => `<li class="${p.id === id ? 'me' : ''}"><b class="on-rank">${['🥇', '🥈', '🥉'][i] || i + 1}</b>${face(p)}
          <div class="on-who"><b>${esc(p.name)}${p.id === id ? ' (you)' : ''}</b><small>${PLACES[p.place] || ''}${p.ready ? ' · ✓ ready' : ''}</small>${
            boss() && p.id !== id ? `<span class="on-mod"><button type="button" data-on="kick" data-who="${esc(p.name)}">🥾 Kick</button><button type="button" data-on="ban" data-who="${esc(p.name)}">🔨 Ban</button></span>` : ''
          }</div>
          <div class="on-cash"><b>${money(p.chips)}</b><small>👛 ${money(p.wallet)}</small></div>
          <b class="on-won ${p.won > 0 ? 'pos' : p.won < 0 ? 'neg' : ''}">${signed(p.won)}</b></li>`
      )
      .join('')}</ol>`;
  }
  const roomsHtml = (rooms) =>
    rooms
      .map(
        (r) => `<li><div class="on-who"><b>${r.code}</b><small>${r.names.length} playing: ${r.names.map(esc).join(', ')}</small></div>
          <button type="button" class="btn" data-on="room" data-code="${r.code}" aria-label="${r.full ? `Room ${r.code} is full` : `Join room ${r.code}`}"${r.full ? ' disabled' : ''}>${r.full ? 'Full' : 'Join'}</button></li>`
      )
      .join('');
  const newsText = (f) =>
    f.type === 'joined' ? `${esc(f.name)} walked in` :
    f.type === 'left' ? `${esc(f.name)} went home` :
    f.type === 'derby' ? `${esc(f.name)}'s ${esc(f.goat)} came ${['1st', '2nd', '3rd', '4th', '5th', '6th'][f.place] || 'last'} in the 🏁 goat derby${f.place ? '' : '!'}` :
    `${esc(f.name)} ${f.net > 0 ? 'won' : 'lost'} <b class="${f.net > 0 ? 'pos' : 'neg'}">${money(Math.abs(f.net))}</b> ${f.n != null ? `on ${f.n}` : `at ${GAMES[f.game]}`}`;

  const html = (header) =>
    me.room
      ? `${header('Friends', `room ${me.room}`)}
        <div class="ph-scroll bk">
          <div class="on-code"><div><small>Room code</small><b>${me.room}</b></div><button type="button" class="btn gold" data-on="copy">🔗 Copy invite</button></div>
          <h4>🏆 Who's winning <span>since they walked in</span></h4>
          <div class="on-players">${listHtml()}</div>
          <p class="st-note">🎡 One wheel, one ball: everybody in the room bets on the same spin and gets the same number. SPIN joins the round (or starts the countdown).</p>
          <h4>📣 What's going on</h4>
          <ul class="on-feed"></ul>
          <button type="button" class="linkbtn bk-reset" data-on="leave">Leave the room</button>
        </div>`
      : `${header('Friends', 'lose fake money together')}
        <div class="ph-scroll bk on-join">
          <label class="field">Your name<input name="who" maxlength="16" placeholder="Lucky Player" autocomplete="off" spellcheck="false" value="${esc(me.name)}"></label>
          <label class="field">Secret code<input name="secret" maxlength="64" placeholder="Ask whoever invited you" autocomplete="off" spellcheck="false" value="${esc(me.secret)}"></label>
          <label class="field">Room code<input name="code" maxlength="8" placeholder="e.g. 7KPLM" autocomplete="off" autocapitalize="characters" spellcheck="false" value="${esc(invited)}"></label>
          <button type="button" class="btn gold wide" data-on="join">Join room</button>
          <p class="form-error" role="alert">${error}</p>
          <p class="on-or">or</p>
          <button type="button" class="btn wide" data-on="create">✨ Open a new room</button>
          <h4>🚪 Open rooms <button type="button" class="linkbtn" data-on="look">↻ Refresh</button></h4>
          <p class="st-note on-look" role="status"></p>
          <ul class="on-list on-rooms"></ul>
          <p class="st-note">People in your room see your name, your character, chips, wallet, bets, results and what you say in the room chat. Everyone with the secret code can see that your room is open and who's in it. The invite link has the room in it, never the secret code: tell people that yourself.</p>
        </div>`;

  // in place, so the buttons stay put under your thumb
  let listDrawn = '';
  function paintApp() {
    if (!view || !me.room) return;
    const now = listHtml();
    if (now !== listDrawn) view.querySelector('.on-players').innerHTML = listDrawn = now; // no new buttons under your mouse when nothing changed
    view.querySelector('.on-feed').innerHTML = (room?.feed || []).map((f) => `<li>${newsText(f)}</li>`).join('');
  }

  // who's winning, up on the board by the wheel for the whole room to see (the countdown's on SPIN)
  let boardSays = '';
  function paintBoard() {
    const top = room && me.room ? ranked().slice(0, 3).map((p, i) => `${['🥇', '🥈', '🥉'][i]} ${p.name} ${money(p.chips)}`) : [];
    const says = top.join(' · ');
    if (says === boardSays) return;
    boardSays = says;
    says ? board?.show('room', { top: `👯 ROOM ${me.room}`, big: top[0], sub: top.slice(1).join(' · ') || 'nobody else yet: tell them the code', color: '#ffd36b' }, 0.5) : board?.hide('room');
  }

  // everybody else's chips on the felt, as little coloured markers
  let ghostsDrawn = '';
  function paintGhosts() {
    const spots = new Map();
    for (const p of shared() ? room.players : []) {
      if (p.id !== id && p.seat) for (const [key, amount] of p.bets) spots.set(key, [...(spots.get(key) || []), { p, amount }]);
    }
    const now = JSON.stringify([...spots]);
    if (now === ghostsDrawn) return;
    ghostsDrawn = now;
    // and as real chips on the 3D table (table3d.js setGhosts)
    onGhosts?.([...spots].map(([key, list]) => [key, list.map(({ p, amount }) => ({ name: p.name, color: color(p.id), amount }))]));
    document.querySelectorAll('.on-ghosts').forEach((el) => el.remove());
    for (const [key, list] of spots) {
      const el = document.createElement('span');
      el.className = 'on-ghosts';
      el.innerHTML = list.slice(0, 4).map(({ p, amount }) => `<i class="on-dot" style="--c:${color(p.id)}" title="${esc(p.name)}: ${money(amount)}">${esc([...p.name][0])}</i>`).join('');
      cellOf(key)?.appendChild(el);
    }
  }

  function paint() {
    paintApp();
    paintBoard();
    paintGhosts();
    onTick();
  }

  function submit(code) {
    const name = view.querySelector('[name=who]').value.trim();
    error = !name ? 'Enter a name first' : !/^[A-Z0-9]{4,8}$/.test(code) ? 'A room code is 4 to 8 letters and numbers' : '';
    if (error) {
      const el = view.querySelector('.form-error');
      el.textContent = error;
      return el.scrollIntoView({ block: 'nearest' }); // the open rooms are further down
    }
    me.name = name;
    me.secret = view.querySelector('[name=secret]').value.trim();
    join(code);
    sound.cash();
    phone().refresh('online');
  }

  // ---------- 🔨 "admin" ----------
  // Name yourself admin and you get moderator buttons. They work: on you. The way back is a new name.
  const TUNES = [
    // [wave, ms a step, notes: midi (0 = rest)]
    ['sawtooth', 150, [60, 64, 67, 64, 60, 64, 67, 72, 71, 67, 65, 62, 60, 0, 55, 0]], // the kazoo of shame
    ['square', 210, [67, 0, 66, 0, 65, 0, 64, 64, 64, 64, 0, 0, 60, 62, 64, 0]], // wah, wah, wah, waaaah, polka
    ['triangle', 260, [72, 76, 79, 76, 74, 77, 81, 77, 71, 74, 79, 74, 72, 0, 0, 0]], // hold music for the appeals board
  ];
  let song = null;
  function sing(n = Math.floor(Math.random() * TUNES.length), step = 0) {
    const [wave, ms, notes] = TUNES[n % TUNES.length];
    const m = notes[step];
    if (m) sound.blip(440 * 2 ** ((m - 69) / 12), (ms / 1000) * 0.9, wave, 0.08);
    // one tune, then the next one, until you change your name
    song = setTimeout(() => (step + 1 < notes.length ? sing(n, step + 1) : sing(n + 1, 0)), ms);
  }
  const REASONS = ['Abusing powers you do not have', 'Pressing buttons', 'Being called "admin" with a straight face', 'The other player has a lawyer', 'Vibes'];
  function banned(how, who) {
    if (document.querySelector('.on-banned')) return;
    phone().close();
    const el = document.createElement('div');
    el.className = 'on-banned';
    el.setAttribute('role', 'alertdialog');
    el.setAttribute('aria-modal', 'true');
    el.innerHTML = `<div class="on-ban-card">
      <div class="on-ban-big">🚫 YOU HAVE BEEN BANNED 🚫</div>
      <p class="on-ban-why"></p>
      <p><b>Reason:</b> <span class="on-ban-reason"></span><br><small>Ban ID #${Math.floor(Math.random() * 9e5 + 1e5)} · Duration: forever (approximately)</small></p>
      <button type="button" class="btn gold on-ban-go">📨 Appeal my ban</button>
    </div>`;
    // names are text, never markup
    el.querySelector('.on-ban-why').textContent =
      how === 'kick' ? `You tried to kick ${who}. ${who} kicked back. Harder.` : `You swung the ban hammer at ${who}. It was heavier than you thought. It landed on you.`;
    el.querySelector('.on-ban-reason').textContent = REASONS[Math.floor(Math.random() * REASONS.length)];
    el.addEventListener('keydown', (e) => e.stopPropagation()); // typing your new name shouldn't spin the wheel
    el.addEventListener('click', (e) => {
      if (e.target.closest('.on-ban-go')) appeal(el);
      if (e.target.closest('.on-ban-ok')) rename(el);
    });
    document.body.append(el);
    sound.blip(110, 0.6, 'sawtooth', 0.2);
    clearTimeout(song);
    sing();
    el.querySelector('button').focus();
  }
  function appeal(el) {
    el.querySelector('.on-ban-card').innerHTML = `
      <div class="on-ban-big small">📨 APPEAL REVIEWED</div>
      <p>The appeals board (Dave) has looked at your case. You can come back, but not as <i>that</i>.</p>
      <label class="field">Your new name<input class="on-ban-name" maxlength="16" placeholder="Literally anything else" autocomplete="off" spellcheck="false"></label>
      <p class="form-error" role="alert"></p>
      <button type="button" class="btn gold on-ban-ok">🙏 Unban me</button>`;
    const input = el.querySelector('input');
    input.addEventListener('keydown', (e) => e.key === 'Enter' && rename(el));
    input.focus();
  }
  function rename(el) {
    const name = el.querySelector('.on-ban-name').value.trim();
    const no = !name ? 'You need a name. That is how names work.' : name.toLowerCase() === 'admin' ? 'Nice try.' : '';
    if (no) {
      sound.blip(150, 0.25, 'square', 0.15);
      return (el.querySelector('.form-error').textContent = no);
    }
    me.name = name;
    save();
    clearTimeout(song);
    el.remove();
    tick(); // the room learns your new name
    toast(`🙏 Unbanned. Welcome back, ${name}. We have no record of anyone called "admin".`);
  }

  async function copy() {
    const link = `${location.origin}${location.pathname}?room=${me.room}`;
    try {
      await navigator.clipboard.writeText(link);
      toast('🔗 Invite copied. They need the secret code too, so tell them that yourself.');
    } catch {
      toast(`Your invite: ${link}`);
    }
  }

  // back in the room you were in, or (from an invite) straight to the door
  if (me.room && (!invited || invited === me.room)) connect();
  else if (invited) {
    me.room = null;
    addEventListener('sjr:enter', () => setTimeout(() => phone().open('online'), 600), { once: true });
  }

  return {
    /** in a room: the wheel is the room's, and SPIN means "I'm ready" */
    shared,
    /** 🏁 the room's goat derby: enter, pep talk, leave, or just start the countdown. false: no */
    derby: (body) => (inRoom() ? post('derby', body) : Promise.resolve(false)),
    /** 💬 the room's chat, for the Messages app. null: not in a room */
    chat: () =>
      inRoom()
        ? {
            code: me.room,
            people: room.players.length,
            me: id,
            list: chat,
            unread,
            read: () => (unread = 0),
            face: (from) => face(room.players.find((p) => p.id === from)),
            send: (text) => post('chat', { text }),
          }
        : null,
    /** 💥 you hit somebody in your room (brawl.js): 'punch' | 'shot' */
    hit: (to, kind) => (inRoom() ? post('hit', { to, kind }) : Promise.resolve(false)),
    /** 🃏 a move at the room's blackjack table: act 'sit' | 'leave' | 'bet' | 'hit' | 'stand' | 'double' | 'split' | 'kick'
     *  (extra: { seat } or { amount }). Resolves true if the dealer took it */
    bj: (act, extra = {}) => (inRoom() ? post('bj', { act, ...extra }) : Promise.resolve(false)),
    /** something the room should see right now, not at the next look: your arms going up (🛡️ no item), or
     *  a bit of news (item: the derby's result, from one browser) */
    tell(item) {
      if (item) news = [...news, item].slice(-5);
      tick();
    },
    /** everybody else in your room, 🤖 regulars and all (others3d.js walks them round the casino), and their colour */
    others: () => (inRoom() ? room.players.filter((p) => p.id !== id) : []),
    colorOf: color,
    /** which player in the room is you (0: not in one) */
    myId: () => (inRoom() ? id : 0),
    /** SPIN at the room's table: you're in. Starts the countdown, or joins the one that's on;
     *  while the ball's rolling it does nothing (the next round's the next round) */
    ready() {
      if (!room || room.phase === 'spin' || mine()?.ready) return;
      post('spin');
      sound.blip(880, 0.08, 'triangle', 0.1);
    },
    /** what the SPIN button says at the shared table: { text, label (the one built into the table), off } */
    button() {
      const s = left();
      if (room.phase === 'spin') return { text: 'Next round in a moment…', label: 'NEXT ROUND…', off: true };
      if (mine()?.ready) return room.phase === 'bets' ? { text: `✓ Ready · spins in ${s}s`, label: `✓ READY · ${s}`, off: true } : { text: '✓ Ready', label: '✓ READY', off: true };
      return room.phase === 'bets' ? { text: `SPIN · ${s}s`, label: `SPIN · ${s}`, off: false } : { text: 'SPIN', label: 'SPIN', off: false };
    },
    app: {
      id: 'online',
      label: 'Friends',
      emoji: '👯',
      html,
      mount(v) {
        view = v;
        listDrawn = '';
        paintApp();
        if (!me.room) look();
        v.querySelector('.on-join')?.addEventListener('keydown', (e) => e.key === 'Enter' && e.target.tagName === 'INPUT' && submit(v.querySelector('[name=code]').value));
      },
      unmount() {
        view = null;
      },
      input(el) {
        if (el.name === 'code') el.value = el.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
      },
      change(el) {
        if (el.name === 'secret') look();
      },
      click(t) {
        const what = t.dataset.on;
        if (!what) return false;
        if (what === 'join') submit(view.querySelector('[name=code]').value);
        else if (what === 'create') submit(newCode());
        else if (what === 'room') submit(t.dataset.code);
        else if (what === 'look') look(true);
        else if (what === 'copy') copy();
        else if (what === 'kick' || what === 'ban') banned(what, t.dataset.who);
        else if (what === 'leave') {
          leave();
          phone().refresh('online');
        }
        return true;
      },
    },
  };
}
