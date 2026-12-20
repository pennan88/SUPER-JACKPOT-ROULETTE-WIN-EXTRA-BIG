// 🌀 ROT: an endless feed of very short, very stupid clips on your phone, starring everybody in the
// casino, in 3D (js/reels3d.js), edited like it's 3 AM: captions a word at a time, a 💀 BOOM and a
// zoom punch on every hit, "like and follow" at the end. Some clips are your own night (your worst
// loss, your goat, Dave's last text, your selfie), read out loud by a voice that doesn't care.
// Swipe (or scroll, or ↑↓) for the next one. Every new clip costs a brain cell; they grow back.

import { emit } from './events.js';
import { RotStage } from './reels3d.js';
import { compileQuietly, prime, unprime } from './screen3d.js';
import { DEFAULT_LOOK } from './avatar.js';
import { makeClip, nightClips, brainAfter, commentsFor, count, chunks, BRAIN_FULL, WORD_S } from './reels-math.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const SWIPE = 40; // phone pixels
const WHEEL_GAP = 450; // ms: one notch of a wheel, one clip
const END_CARD = 1; // seconds of "like and follow" at the end of every clip

// a little loop under each clip (stories and your own clips get read out loud instead)
const BEATS = {
  dance: [110, 220, 165, 220, 110, 220, 196, 220],
  slip: [392, 0, 494, 0, 587, 0, 494, 0],
  headbutt: [330, 0, 330, 0, 392, 0, 330, 262],
  spin: [196, 0, 0, 185, 0, 0, 175, 0],
  flex: [131, 0, 131, 156, 0, 131, 0, 175],
  unbox: [262, 0, 262, 0, 262, 330, 392, 523],
  goatrace: [523, 659, 784, 659, 523, 659, 784, 1047],
  phone: [440, 554, 659, 554, 440, 0, 0, 0],
  selfie: [784, 0, 659, 0, 523, 0, 659, 0],
  ad: [784, 659, 523, 659, 784, 784, 784, 0],
};

/**
 * @param room  () => the 👯 room chat (online.chat()), or null when you're not in a room
 */
export function createReels({ store, sound, toast, room }) {
  const data = { watched: 0, brain: BRAIN_FULL, at: Date.now(), ...store.get('fr.reels', {}) };
  const save = () => store.set('fr.reels', data);
  const clips = []; // this session's feed: you can scroll back up
  const liked = new Set();
  let i = 0; // the clip on screen
  let seen = 0; // how far down the feed you've been (scrolling back up is free)
  let view = null;
  let stage = null;
  let mine = []; // clips from your night, read from the save when you open the app
  let beat = null;
  let raf = 0;
  let lastT = 0;
  let fired = new Set();
  let capKey = '';
  let lastWheel = 0;
  let downY = null;

  // everything the game remembers about tonight, from the save (nothing here writes to it)
  function yourNight() {
    const n = store.get('fr.night', {});
    const g = store.get('fr.goat', null);
    const dave = [...(store.get('fr.dave', {}).thread || [])].reverse().find((m) => m.from === 'dave');
    const wed = [...(n.love || [])].reverse().find((x) => x.type === 'married');
    return nightClips({
      name: store.get('fr.online', {}).name,
      loss: { amount: n.bigLoss || 0 },
      win: n.bigWin || 0,
      goat: g && { name: g.name, coat: g.coat, wear: g.wear, races: g.races || 0, wins: g.wins || 0 },
      daveLast: dave?.m,
      selfies: store.get('fr.selfies', []).length,
      drinks: n.drinks || 0,
      married: wed?.name,
      bankrupt: !!n.show?.bankrupt,
      caught: n.heist?.type === 'caught',
    });
  }

  function clip(n) {
    if (!clips[n]) {
      clips[n] = makeClip(Math.random, data.watched === 0 && n === 0 ? 0 : n + 1, mine);
      if (clips[n].mine) mine = mine.filter((m) => m.caption !== clips[n].caption); // each of yours once a session
    }
    return clips[n];
  }

  function clipHtml(n) {
    const c = clip(n);
    return `<div class="rl-clip">
      <div class="rl-cap" aria-live="off"></div>
      <div class="rl-hitmoji"></div>
      <div class="rl-end"><b>LIKE</b><b>AND</b><b>FOLLOW</b><small>for part 2 🙏</small></div>
      <div class="rl-info"><b>@${esc(c.by)}${c.mine ? ' <em>· tonight</em>' : ''}</b><p>${esc(c.caption)} <i>${esc(c.tags)}</i></p><small>${esc(c.sound)}</small></div>
      <div class="rl-rail">
        <button type="button" data-rl="like" class="${liked.has(n) ? 'on' : ''}" aria-label="Like"><span>❤️</span><small>${count(c.likes + (liked.has(n) ? 1 : 0))}</small></button>
        <button type="button" data-rl="talk" aria-label="Comments"><span>💬</span><small>${count(c.comments)}</small></button>
        <button type="button" data-rl="share" aria-label="Send to your room"><span>↗️</span><small>Share</small></button>
      </div>
      <div class="rl-sheet" hidden><div class="rl-sheet-top"><b>${count(c.comments)} comments</b><button type="button" data-rl="talk" aria-label="Close comments">✕</button></div>
        ${(c.talk ??= commentsFor()).map(([who, text]) => `<p><b>@${esc(who)}</b> ${esc(text)}</p>`).join('')}</div>
    </div>`;
  }

  const brainText = () => `🧠 ${data.brain}%`;
  function paintBrain() {
    if (!view) return;
    view.querySelector('.rl-brain').textContent = brainText();
    view.querySelector('.rl-feed').classList.toggle('rl-zero', data.brain === 0);
  }

  // ---------- 🔊 the clip's sound ----------
  function stopSound() {
    clearInterval(beat);
    beat = null;
    if ('speechSynthesis' in window) speechSynthesis.cancel();
  }
  function playSound() {
    stopSound();
    if (sound.muted || !view) return;
    const c = clip(i);
    if ((c.act === 'story' || c.mine) && 'speechSynthesis' in window) {
      const u = new SpeechSynthesisUtterance(c.extra.read || c.lines.map(([, l]) => l).join('. '));
      u.rate = 1.25; // the storytime voice is always slightly too fast
      u.pitch = c.mine ? 0.7 : 1.15; // and the narrator of your night has seen things
      return speechSynthesis.speak(u);
    }
    const notes = BEATS[c.act] || BEATS.ad;
    let step = 0;
    beat = setInterval(() => {
      const f = notes[step++ % notes.length];
      if (f) sound.blip(f, 0.12, c.act === 'dance' || c.act === 'flex' ? 'square' : 'triangle', 0.035);
    }, 220);
  }
  // 💀 the boom: a sine that falls off a cliff, with a square under it for the bass boost
  function boom() {
    if (sound.muted) return;
    const ctx = sound.ensure();
    const t = ctx.currentTime;
    for (const [type, vol] of [['sine', 0.5], ['square', 0.08]]) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = type;
      o.frequency.setValueAtTime(140, t);
      o.frequency.exponentialRampToValueAtTime(38, t + 0.6);
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
      o.connect(g).connect(sound.bus());
      o.start(t);
      o.stop(t + 0.9);
    }
  }

  // ---------- 🎞️ the edit, every frame: captions, booms, the end card ----------
  function hit(el, emoji) {
    boom();
    stage.punch();
    el.querySelector('.rl-hitmoji').textContent = emoji;
    el.classList.remove('rl-hit');
    void el.offsetWidth; // so the flash plays again
    el.classList.add('rl-hit');
  }
  function frame() {
    raf = requestAnimationFrame(frame);
    const el = view?.querySelector('.rl-clip:not(.rl-gone)');
    if (!el || !stage) return;
    const c = clip(i);
    const t = stage.time % c.len;
    if (t < lastT) {
      // it loops, and so does everything on it
      fired = new Set();
      if (c.act === 'story' || c.mine) playSound();
    }
    lastT = t;
    c.booms.forEach(([at, emoji], k) => t >= at && !fired.has(k) && (fired.add(k), hit(el, emoji)));
    // the caption: the last chunk that has started, a word at a time, gone after a beat
    const caps = (c.caps ??= chunks(c.lines));
    const n = caps.findLastIndex((x) => x.at <= t);
    const ch = caps[n];
    const shown = ch && t < ch.at + ch.words.length * WORD_S + 0.6 ? Math.min(ch.words.length, 1 + Math.floor((t - ch.at) / WORD_S)) : 0;
    const key = `${n}:${shown}`;
    if (key !== capKey) {
      capKey = key;
      el.querySelector('.rl-cap').innerHTML = shown ? ch.words.slice(0, shown).map((w, k) => `<span class="${k === shown - 1 ? 'rl-pop' : ''}${(n + k) % 3 === 2 ? ' rl-yel' : ''}">${esc(w)}</span>`).join(' ') : '';
    }
    el.classList.toggle('rl-ending', t > c.len - END_CARD);
  }

  function start(n) {
    stage.play(clip(n));
    lastT = 0;
    fired = new Set();
    capKey = '';
    playSound();
  }

  // ---------- ↕️ the next clip (or the last one) ----------
  function go(dir) {
    if (!view || !stage) return;
    if (dir < 0 && i === 0) return sound.blip(200, 0.05, 'sine', 0.05); // the top of the feed
    const feed = view.querySelector('.rl-feed');
    const old = feed.querySelector('.rl-clip:not(.rl-gone)');
    i += dir;
    feed.insertAdjacentHTML('beforeend', clipHtml(i));
    if (old) {
      // the old clip takes a photo of itself and slides off, uncovering the new one underneath
      old.style.backgroundImage = `url(${stage.still()})`;
      old.classList.add('rl-gone', dir > 0 ? 'rl-to-above' : 'rl-to-below');
      feed.append(old); // on top while it leaves
      setTimeout(() => old.remove(), 350);
    }
    sound.blip(dir > 0 ? 900 : 700, 0.03, 'sine', 0.04);
    start(i);
    if (i > seen) {
      seen = i;
      data.watched++;
      const before = data.brain;
      data.brain = brainAfter(data.brain, 1);
      if (before > 0 && data.brain === 0) toast('🧠 Your last brain cell has left the chat. Keep scrolling. It doesn\'t matter now.');
      save();
      emit('reels', { watched: data.watched });
    }
    paintBrain();
  }

  function share() {
    const c = clip(i);
    const chat = room();
    if (!chat) return toast("↗️ You have nobody to send this to. 👯 Join a room and you'll have people to annoy.");
    chat.send(`🌀 look at this: "${c.caption}" (@${c.by})`).then((ok) => toast(ok ? `↗️ Sent to room ${chat.code}. They will not watch it.` : "↗️ That didn't send. The room isn't answering."));
  }

  // ---------- 👆 swipes, wheels and arrows ----------
  const onKey = (e) => {
    if (/INPUT|TEXTAREA/.test(e.target.tagName)) return;
    if (e.code === 'ArrowDown' || e.code === 'KeyJ') go(1);
    else if (e.code === 'ArrowUp' || e.code === 'KeyK') go(-1);
  };
  function listen(feed) {
    feed.addEventListener('pointerdown', (e) => (downY = e.target.closest('.rl-sheet') ? null : e.clientY));
    feed.addEventListener('pointerup', (e) => {
      if (downY == null) return;
      const scale = feed.getBoundingClientRect().height / feed.offsetHeight || 1; // the phone is drawn scaled
      const dy = (e.clientY - downY) / scale;
      downY = null;
      if (Math.abs(dy) > SWIPE) go(dy < 0 ? 1 : -1);
    });
    feed.addEventListener('wheel', (e) => {
      if (e.target.closest('.rl-sheet') || Math.abs(e.deltaY) < 4 || e.timeStamp - lastWheel < WHEEL_GAP) return;
      lastWheel = e.timeStamp;
      go(e.deltaY > 0 ? 1 : -1);
    });
  }

  return {
    id: 'reels',
    label: 'Rot',
    emoji: '🌀',
    html: (header) => `${header('🌀 Rot', 'for you. it is not for you.')}
      <div class="rl-feed${data.brain === 0 ? ' rl-zero' : ''}"><div class="rl-stage"></div><div class="rl-brain" aria-live="polite">${brainText()}</div>${clipHtml(i)}</div>
      <p class="rl-hint">Swipe, scroll or ↑↓ for the next one</p>`,
    /** 📱 one go of Rot on the phone's hidden screen while the browser's idle (`v`: this page, laid
     *  out there): the stage and the clip it'll open on, its shaders made and everything drawn
     *  once, then put away (the shaders stay made). Its first open is then like its second. */
    *warm(v) {
      const box = v?.querySelector('.rl-stage');
      if (!box || stage) return;
      const st = new RotStage(box, { look: { ...DEFAULT_LOOK, ...store.get('fr.look', {}) }, selfie: () => store.get('fr.selfies', []).at(-1) || null });
      try {
        yield;
        st.play(clip(i));
        yield;
        yield Promise.all(st.scenes().map(([s, c]) => compileQuietly(s, c).then(() => prime(s, c))));
      } finally {
        for (const [s] of st.scenes()) unprime(s);
        st.dispose();
      }
    },
    mount(v) {
      view = v;
      data.brain = brainAfter(data.brain, 0, Date.now() - data.at);
      data.at = Date.now();
      save();
      mine = yourNight();
      stage = new RotStage(v.querySelector('.rl-stage'), {
        look: { ...DEFAULT_LOOK, ...store.get('fr.look', {}) },
        selfie: () => store.get('fr.selfies', []).at(-1) || null,
      });
      paintBrain();
      listen(v.querySelector('.rl-feed'));
      addEventListener('keydown', onKey);
      start(i);
      frame();
    },
    unmount() {
      stopSound();
      cancelAnimationFrame(raf);
      stage?.dispose();
      stage = null;
      removeEventListener('keydown', onKey);
      view = null;
      data.at = Date.now(); // the healing starts now
      save();
    },
    update: () => paintBrain(), // the phone redraws apps now and then: keep your place in the feed
    click(b) {
      const what = b.dataset.rl;
      if (!what) return false;
      const el = b.closest('.rl-clip');
      if (what === 'like') {
        const on = !liked.has(i);
        on ? liked.add(i) : liked.delete(i);
        b.classList.toggle('on', on);
        b.querySelector('small').textContent = count(clip(i).likes + (on ? 1 : 0));
        if (on) sound.blip(1320, 0.06, 'sine', 0.08);
      } else if (what === 'talk') {
        const sheet = el.querySelector('.rl-sheet');
        sheet.hidden = !sheet.hidden;
      } else if (what === 'share') share();
      return true;
    },
  };
}
