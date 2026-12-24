// 📺 A YouTube video of your own at a bottle party (vip.js): reading the link, the ones the DJ knows, and
// the player itself, which YouTube makes (an iframe). Where it's shown is vipscreen.js's business: on the
// big screen in the lounge, behind the casino's canvas. Nothing's fetched from YouTube till you pick one.

/** What's in there: { id, start } from any kind of YouTube link (or a bare video id), or null. */
export function parseYouTube(input) {
  const s = String(input ?? '').trim();
  // (eleven letters might just be a word you're looking for: "Kernkrafter")
  if (/^[\w-]{11}$/.test(s) && /[\d_-]|.[A-Z]/.test(s)) return { id: s, start: 0 };
  let u;
  try {
    u = new URL(/^https?:\/\//i.test(s) ? s : 'https://' + s);
  } catch {
    return null;
  }
  const host = u.hostname.toLowerCase().replace(/^(www|m|music)\./, '');
  let id = null;
  if (host === 'youtu.be') id = u.pathname.slice(1).split('/')[0];
  else if (host === 'youtube.com' || host === 'youtube-nocookie.com') id = u.searchParams.get('v') || /^\/(?:shorts|embed|live|v)\/([\w-]+)/.exec(u.pathname)?.[1];
  if (!id || !/^[\w-]{11}$/.test(id)) return null;
  // ?t=90, ?t=1m30s, ?start=90
  const t = u.searchParams.get('t') || u.searchParams.get('start') || '';
  const m = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/.exec(t);
  return { id, start: m ? (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0) : 0 };
}
export const searchUrl = (words) => 'https://www.youtube.com/results?search_query=' + encodeURIComponent(words);

// the ones the DJ knows, and how fast they go
export const PRESETS = [
  { id: 'y6120QOlsfU', by: 'Darude', name: 'Sandstorm', bpm: 136 },
  { id: 'KQ6zr6kCPj8', by: 'LMFAO', name: 'Party Rock Anthem', bpm: 130 },
  { id: 'EPo5wWmKEaI', by: 'Pitbull', name: 'Give Me Everything', bpm: 129 },
  { id: '_ovdm2yX4MA', by: 'Avicii', name: 'Levels', bpm: 126 },
  { id: '9bZkp7q19f0', by: 'PSY', name: 'Gangnam Style', bpm: 132 },
  { id: 'z5LW07FTJbI', by: 'Zombie Nation', name: 'Kernkraft 400', bpm: 140 },
  { id: 'OPf0YbXqDm0', by: 'Mark Ronson', name: 'Uptown Funk', bpm: 115 },
  { id: '5NV6Rdv1a3I', by: 'Daft Punk', name: 'Get Lucky', bpm: 116 },
  { id: 'dQw4w9WgXcQ', by: 'The DJ recommends', name: 'A very classy choice 🎩', bpm: 113 },
];

let api = null;
/** YouTube's own player script, once (and again, if it wouldn't come the last time). */
export function loadYouTube() {
  return (api ??= new Promise((yes, no) => {
    if (window.YT?.Player) return yes(window.YT);
    const fail = () => {
      api = null;
      clearTimeout(slow);
      no(new Error('offline'));
    };
    const slow = setTimeout(fail, 12000);
    const before = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      clearTimeout(slow);
      before?.();
      yes(window.YT);
    };
    const s = document.createElement('script');
    s.src = 'https://www.youtube.com/iframe_api';
    s.async = true;
    s.onerror = () => {
      s.remove();
      fail();
    };
    document.head.appendChild(s);
  }));
}

const WHY = {
  offline: "YouTube can't be reached",
  2: "That link isn't a video",
  5: "The video won't play here",
  100: 'That video is gone (or private)',
  101: "They won't let that video be shown here",
  150: "They won't let that video be shown here",
  153: "YouTube won't play on this page",
  slow: 'YouTube is taking all night',
};
const PATIENCE = 20; // seconds a video gets to start (as long again, if it's waiting for your click)

export class Tube {
  /** @param host the element the player goes in (vipscreen.js) */
  constructor(host) {
    this.host = host;
    this.state = 'off'; // off, loading, playing, waiting (for a click: the browser won't start it by itself), ended
    this.title = '';
    this.vol = -1;
  }

  /** Put it on. onFail(why): it isn't going to happen. onEnd: that was the song. */
  play({ id, start = 0 }, { onFail, onEnd, onTitle }) {
    this.stop();
    const go = (this.go = {}); // (this very go at it: a late word from an old one is ignored)
    this.state = 'loading';
    this.title = '';
    this.vol = -1;
    this.at = null;
    this.since = performance.now();
    this.fail = (why) => {
      if (this.go !== go) return;
      this.stop();
      onFail?.(WHY[why] ?? `YouTube says no (${why})`);
    };
    if (navigator.onLine === false) return void setTimeout(() => this.fail('offline'), 0);
    loadYouTube().then(
      (YT) => {
        if (this.go !== go) return;
        const spot = document.createElement('div');
        this.host.appendChild(spot);
        this.player = new YT.Player(spot, {
          host: 'https://www.youtube-nocookie.com',
          width: '100%',
          height: '100%',
          videoId: id,
          playerVars: { autoplay: 1, start, playsinline: 1, rel: 0, controls: 0, disablekb: 1, fs: 0, iv_load_policy: 3, origin: location.origin },
          events: {
            onReady: () => {
              if (this.go !== go) return;
              this.ready = true;
              const f = this.player.getIframe?.();
              if (f) {
                f.tabIndex = -1; // (it's a picture on a wall: the keys stay yours)
                f.title = 'The big screen in the VIP lounge';
              }
              this.volume(this.want ?? 85);
              this.player.playVideo();
            },
            onStateChange: ({ data }) => {
              if (this.go !== go) return;
              if (data === 1) {
                this.state = 'playing';
                const title = this.player.getVideoData?.().title;
                if (title && title !== this.title) onTitle?.((this.title = title));
              } else if (data === 0) {
                this.state = 'ended';
                onEnd?.();
              }
            },
            onError: ({ data }) => this.fail(data),
          },
        });
      },
      () => this.fail('offline')
    );
  }

  /** Every frame: has it started, and where's it got to? */
  tick(dt) {
    if (this.state === 'loading' || this.state === 'waiting') {
      const s = (performance.now() - this.since) / 1000;
      const st = this.ready ? this.player.getPlayerState?.() : null;
      if (this.state === 'loading' && s > 6 && (st === -1 || st === 5 || st === 2)) this.state = 'waiting';
      if (s > (this.state === 'waiting' ? PATIENCE * 2 : PATIENCE)) this.fail('slow');
      return;
    }
    if (this.state !== 'playing' || !this.ready) return;
    // (YouTube only says now and then where it is: between times it's ours to count, and we're eased back
    // to it. A big difference is an ad, a stall or a jump: straight there)
    const st = this.player.getPlayerState?.();
    const now = this.player.getCurrentTime?.() ?? 0;
    if (this.at == null || Math.abs(now - this.at) > 0.6) this.at = now;
    else {
      if (st === 1) this.at += dt;
      if (now !== this.said) this.at += (now - this.at) * 0.08;
    }
    this.said = now;
  }
  /** You clicked the screen: that's all the browser was waiting for. */
  kick() {
    if (!this.ready) return;
    this.since = performance.now();
    this.player.playVideo();
  }
  /** 0-100 (0: muted). Only says so when it's changed. */
  volume(v) {
    v = Math.round(v);
    this.want = v;
    if (!this.ready || v === this.vol) return;
    this.vol = v;
    if (v > 0) {
      this.player.unMute();
      this.player.setVolume(v);
    } else this.player.mute();
  }
  stop() {
    this.go = null;
    this.ready = false;
    this.state = 'off';
    this.at = null;
    try {
      this.player?.destroy();
    } catch {
      // (it was never properly there)
    }
    this.player = null;
    this.host.replaceChildren();
  }
}
