// 🎰 The loading screen. A plain (non-module) script so it runs the moment the markup exists,
// long before the 40-odd game modules and three.js have come down the wire.
// main.js fires `sjr:building` once it's building the casino's rooms behind this curtain (with
// `sjr:progress` as it goes, detail 0..1) and `sjr:ready` when they're all built; we fire `sjr:enter`
// when the player walks in (from inside their click or key press, so main.js can start the lobby
// music on it).
(() => {
  const el = document.getElementById('loader');
  if (!el) return;
  const $ = (id) => document.getElementById(id);
  const msg = $('ldMsg');
  const pct = $('ldPct');
  const play = $('ldPlay');
  const root = document.documentElement;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  root.classList.add('ld-on');

  const LINES = [
    'Polishing the ball…',
    'Bribing the dealer…',
    'Waking up Dave…',
    'Rebalancing Grandma Holdings…',
    'Chilling the champagne…',
    'Counting chips (badly)…',
    'Calibrating bad decisions…',
    'Plugging in 400 slot machines…',
    'Teaching the dragon to say DING…',
    'Hiding the clocks…',
    'Printing fake money…',
    'Loading your next mistake…',
  ];
  let line = Math.floor(Math.random() * LINES.length);
  msg.textContent = LINES[line];
  const cycle = setInterval(() => {
    line = (line + 1) % LINES.length;
    msg.textContent = LINES[line];
  }, 1100);

  // Real progress is unknowable (modules load modules), so blend a time-based creep with a count
  // of the files that have actually arrived, and never pass 92% until the game says it is ready.
  const EXPECTED = 70;
  let loaded = 0;
  try {
    new PerformanceObserver((list) => (loaded += list.getEntries().length)).observe({ type: 'resource', buffered: true });
  } catch {}

  const t0 = performance.now();
  let shown = 0;
  let built = 0; // how far main.js has got building the rooms (sjr:progress)
  let ready = false;
  let open = false;
  let done = false;

  const frame = () => {
    if (done) return;
    const creep = 92 * (1 - Math.exp(-(performance.now() - t0) / 3500));
    const target = ready ? 100 : Math.min(92, Math.max(creep, (loaded / EXPECTED) * 92, built * 92));
    shown += (target - shown) * (ready ? 0.18 : 0.06);
    if (ready && shown > 99.4) shown = 100;
    el.style.setProperty('--p', (shown / 100).toFixed(4));
    pct.textContent = `${Math.floor(shown)}%`;
    if (shown === 100 && !open) reveal();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);

  function reveal() {
    open = true;
    clearInterval(cycle);
    msg.textContent = 'Jackpot loaded. Your wallet is not ready.';
    el.classList.add('ld-ready');
    play.hidden = false;
    play.focus({ preventScroll: true });
  }

  addEventListener('sjr:ready', () => (ready = true), { once: true });
  addEventListener('sjr:progress', (e) => (built = Math.max(built, +e.detail || 0)));
  // If the game never reports in (a module failed to load), don't trap the player behind the curtain.
  // Once it's said it's building the rooms it's alive: it's waited for (main.js says ready by its own
  // deadline, CURTAIN, and leaves what's left for as you come up to each room), up to a point.
  let building = false;
  addEventListener('sjr:building', () => (building = true), { once: true });
  addEventListener('load', () => setTimeout(() => !building && (ready = true), 8000), { once: true });
  addEventListener('sjr:building', () => setTimeout(() => (ready = true), 45000), { once: true });

  function enter() {
    if (!open || done) return;
    done = true;
    removeEventListener('keydown', onKey, true);
    dispatchEvent(new Event('sjr:enter'));
    if (!calm) burst();
    el.classList.add('ld-out');
    root.classList.remove('ld-on');
    setTimeout(() => el.remove(), calm ? 0 : 1100);
  }

  // While the curtain is up, swallow every key so Space can't spin and P can't open the phone
  // behind it. Enter or Space walks in. Tab is left alone.
  function onKey(e) {
    if (e.key === 'Tab') return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (e.key === 'Enter' || e.code === 'Space') enter();
  }
  addEventListener('keydown', onKey, true);
  play.addEventListener('click', enter);
  el.querySelector('.ld-frame').addEventListener('click', enter);

  // Walking in: a shower of coins and chips out of the middle of the screen. (Each one's a layer of
  // its own for the GPU to paint and fly about, on the very frames it first shows you the casino:
  // a handful fewer reads the same and leaves it room for that.)
  function burst() {
    const kinds = ['gold', 'gold', 'gold', 'red', 'black', 'purple'];
    const reach = Math.max(innerWidth, innerHeight) * 0.75;
    const all = document.createDocumentFragment(); // (in one go)
    for (let i = 0; i < 30; i++) {
      const s = document.createElement('i');
      const a = Math.random() * Math.PI * 2;
      const d = reach * (0.35 + Math.random() * 0.65);
      s.className = `ld-coin ld-${kinds[i % kinds.length]}`;
      s.style.cssText =
        `--x:${(Math.cos(a) * d).toFixed(0)}px;--y:${(Math.sin(a) * d * 0.8).toFixed(0)}px;` +
        `--r:${Math.floor(Math.random() * 1080 - 540)}deg;--s:${Math.floor(18 + Math.random() * 30)}px;` +
        `--d:${(0.7 + Math.random() * 0.5).toFixed(2)}s`;
      all.appendChild(s);
    }
    el.appendChild(all);
  }
})();
