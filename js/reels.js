// 🌀 ROT: an endless feed of very short, very stupid clips on your phone, starring everybody in the
// casino. Swipe (or scroll, or ↑↓) for the next one. Like, read the comments, send one to your 👯 room.
// Every clip costs a brain cell (🧠, top left); they grow back while you're away. Watch 100: a trophy.
// The clips are made up in js/reels-math.js; here they're drawn (HTML + CSS, no video) and voiced.

import { emit } from './events.js';
import { makeClip, brainAfter, commentsFor, count, BRAIN_FULL } from './reels-math.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const SWIPE = 40; // phone pixels
const WHEEL_GAP = 450; // ms: one notch of a wheel, one clip

// ---------- 🎬 what each kind of clip looks like ----------
function sceneHtml(c) {
  const s = c.scene;
  switch (c.kind) {
    case 'story':
      return `<div class="rl-split"><div class="rl-read"><b>${esc(s.title)}</b><p>${esc(s.read)}</p></div><div class="rl-run"><span>🐐</span></div></div>`;
    case 'stack':
      return `<div class="rl-stack">${Array.from({ length: s.chips }, (_, i) => `<i style="--i:${i}"></i>`).join('')}</div>`;
    case 'dance':
      return `<div class="rl-dance"><span class="rl-ball">🪩</span><span class="rl-man">${s.emoji}</span></div>`;
    case 'pov':
      return `<div class="rl-pov"><b>${esc(s.line)}</b><span class="rl-wheel">🎡</span><em>${esc(s.result)}</em></div>`;
    case 'hack':
      return `<ol class="rl-steps">${s.steps.map((t, i) => `<li style="--i:${i}">${esc(t)}</li>`).join('')}</ol>`;
    case 'cook':
      return `<div class="rl-cook"><b>${esc(s.dish)}</b>${s.bits.map((b, i) => `<i style="--i:${i}">${b}</i>`).join('')}<span class="rl-pan">🍳</span></div>`;
    case 'unbox':
      return `<div class="rl-unbox"><span class="rl-box">📦</span><span class="rl-pop">${s.emoji}</span></div>`;
    case 'fact':
      return `<div class="rl-fact"><span>🐐</span><p>${esc(s.fact)}</p></div>`;
    case 'wait':
      return `<div class="rl-wait"><b>${esc(c.caption)}</b><span>${s.emoji}</span><p>${esc(s.end)}</p></div>`;
    default:
      return `<div class="rl-ad"><small>Sponsored</small><span>${s.emoji}</span><b>${esc(s.line)}</b><p>${esc(s.small)}</p></div>`;
  }
}

// a little loop of beeps for each kind, under the clip (stories get read out loud instead)
const BEATS = {
  stack: [880, 0, 988, 0, 1047, 0, 1175, 0],
  dance: [220, 440, 330, 440, 220, 440, 392, 440],
  pov: [196, 0, 0, 185, 0, 0, 175, 0],
  hack: [523, 659, 784, 659, 523, 659, 784, 1047],
  cook: [392, 0, 494, 0, 587, 0, 494, 0],
  unbox: [262, 0, 262, 0, 262, 330, 392, 523],
  fact: [440, 554, 659, 554, 440, 0, 0, 0],
  wait: [110, 0, 0, 0, 117, 0, 0, 0],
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
  let beat = null;
  let lastWheel = 0;
  let downY = null;

  const clip = (n) => (clips[n] ??= makeClip(Math.random, data.watched === 0 && n === 0 ? 0 : n + 1));

  function clipHtml(n) {
    const c = clip(n);
    return `<div class="rl-clip rl-k-${c.kind}" style="--a:${c.bg[0]};--b:${c.bg[1]}">
      <div class="rl-scene">${sceneHtml(c)}</div>
      <div class="rl-info"><b>@${esc(c.by)}</b><p>${esc(c.caption)} <i>${esc(c.tags)}</i></p><small>${esc(c.sound)}</small></div>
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
    if (c.kind === 'story' && 'speechSynthesis' in window) {
      const u = new SpeechSynthesisUtterance(`${c.scene.title} ${c.scene.read}`);
      u.rate = 1.25; // the storytime voice is always slightly too fast
      u.pitch = 1.15;
      return speechSynthesis.speak(u);
    }
    const notes = BEATS[c.kind] || BEATS.ad;
    let step = 0;
    beat = setInterval(() => {
      const f = notes[step++ % notes.length];
      if (f) sound.blip(f, 0.12, c.kind === 'dance' ? 'square' : 'triangle', 0.035);
    }, 220);
  }

  // ---------- ↕️ the next clip (or the last one) ----------
  function go(dir) {
    if (!view) return;
    if (dir < 0 && i === 0) return sound.blip(200, 0.05, 'sine', 0.05); // the top of the feed
    const feed = view.querySelector('.rl-feed');
    const old = feed.querySelector('.rl-clip:not(.rl-gone)');
    i += dir;
    feed.insertAdjacentHTML('beforeend', clipHtml(i));
    const now = feed.lastElementChild;
    now.classList.add(dir > 0 ? 'rl-from-below' : 'rl-from-above');
    if (old) {
      old.classList.add('rl-gone', dir > 0 ? 'rl-to-above' : 'rl-to-below');
      setTimeout(() => old.remove(), 350);
    }
    sound.blip(dir > 0 ? 900 : 700, 0.03, 'sine', 0.04);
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
    playSound();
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
      <div class="rl-feed${data.brain === 0 ? ' rl-zero' : ''}"><div class="rl-brain" aria-live="polite">${brainText()}</div>${clipHtml(i)}</div>
      <p class="rl-hint">Swipe, scroll or ↑↓ for the next one</p>`,
    mount(v) {
      view = v;
      data.brain = brainAfter(data.brain, 0, Date.now() - data.at);
      data.at = Date.now();
      save();
      paintBrain();
      listen(v.querySelector('.rl-feed'));
      addEventListener('keydown', onKey);
      playSound();
    },
    unmount() {
      stopSound();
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
