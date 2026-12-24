// 🖋️ Everything that's written on the Dragon Rush machine: the display and the buttons on its deck,
// the two slim glasses, the bonus screens, the slams, the buy menu and the paytable. Gold leaf and
// ivory on black glass, in the same two hands everywhere. (Where a symbol belongs, there's a gap left
// for it: slots3d.js hangs the real jewel there, in 3D.) Painted without shadowBlur: a blurred
// shadow on big text is the slow part of a canvas.
import * as THREE from 'three';
import { KEYS, STRIP } from './dragonplan.js';

const SERIF = 'Cinzel, Georgia, serif';
const SANS = 'Inter, "Segoe UI", system-ui, sans-serif';
const IVORY = '#f7ead0';
const DIM = '#b49a72';
const LEAF = 'gold leaf';
const EMOJI = /[\p{Extended_Pictographic}\u{FE0F}\u{200D}\u{20E3}]/gu;
/** Words only: no emoji on the machine's glass. */
export const plain = (s) => String(s ?? '').replace(EMOJI, '').replace(/\s+/g, ' ').trim();

// soft: painted by the processor, not the graphics card. Sending a big picture the card painted back
// up to the card as a texture meant fetching it back first, with the page stood still
export function canvas(w, h, soft = false) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d', soft ? { willReadFrequently: true } : undefined)];
}
/** (a canvas does its painting later, when it's next needed: this makes it happen now) */
export const flush = (g) => g.getImageData(0, 0, 1, 1);
export const tex = (c) => {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
};
export function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}
export const glowTexture = (inner, outer = 'rgba(0,0,0,0)', size = 128) => {
  const [c, g] = canvas(size, size);
  const gr = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gr.addColorStop(0, inner);
  gr.addColorStop(1, outer);
  g.fillStyle = gr;
  g.fillRect(0, 0, size, size);
  return tex(c);
};
const grad = (g, x0, y0, x1, y1, stops) => {
  const gr = g.createLinearGradient(x0, y0, x1, y1);
  stops.forEach(([o, c]) => gr.addColorStop(o, c));
  return gr;
};
const leaf = (g, y, px) => grad(g, 0, y - px * 0.42, 0, y + px * 0.42, [[0, '#fff3cf'], [0.42, '#f3cd7c'], [0.58, '#c98f35'], [1, '#f0c873']]);

/** Words, shrunk to fit maxW: align 'center' | 'left' | 'right'; edge: a dark line round them. */
export function write(g, text, x, y, maxW, px, { fill = LEAF, font = SERIF, weight = 800, align = 'center', edge = 0.09, space = 0 } = {}) {
  text = plain(text);
  const set = () => (g.font = `${weight} ${px}px ${font}`);
  set();
  const wide = () => g.measureText(text).width + space * px * text.length;
  const w = wide();
  if (w > maxW) {
    px = Math.max(9, Math.floor((px * maxW) / w));
    set();
  }
  if ('letterSpacing' in g) g.letterSpacing = `${(space * px).toFixed(2)}px`;
  g.textAlign = align;
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  // (letter-spacing leaves a gap after the last letter: half of it back, so it's still in the middle)
  if (align === 'center') x += (space * px) / 2;
  if (edge) {
    g.lineWidth = px * edge * 2;
    g.strokeStyle = 'rgba(10, 2, 4, 0.85)';
    g.strokeText(text, x, y + px * 0.03);
  }
  g.fillStyle = fill === LEAF ? leaf(g, y, px) : fill;
  g.fillText(text, x, y);
  if ('letterSpacing' in g) g.letterSpacing = '0px';
  return px;
}
function wrap(g, text, maxW) {
  const lines = [];
  let line = '';
  for (const word of plain(text).split(/\s+/)) {
    const next = line ? `${line} ${word}` : word;
    if (line && g.measureText(next).width > maxW) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}
/** A hairline of gold with a diamond in the middle. */
function rule(g, x, y, w, color = '#d9a75a') {
  g.fillStyle = grad(g, x - w / 2, 0, x + w / 2, 0, [[0, 'rgba(217,167,90,0)'], [0.3, color], [0.7, color], [1, 'rgba(217,167,90,0)']]);
  g.fillRect(x - w / 2, y - 1, w, 2);
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(x - 9, y);
  g.lineTo(x, y - 7);
  g.lineTo(x + 9, y);
  g.lineTo(x, y + 7);
  g.closePath();
  g.fill();
}

// ---------------------------------------------------------------- 📟 the display on the deck
export const DISPLAY = { w: 1280, h: Math.round((1280 * STRIP.h) / STRIP.w) };
/** o = { credit, bet, msg, win } */
export function paintDisplay(g, o) {
  const { w, h } = DISPLAY;
  g.fillStyle = grad(g, 0, 0, 0, h, [[0, '#0d0406'], [1, '#050203']]);
  g.fillRect(0, 0, w, h);
  g.fillStyle = grad(g, 0, 0, w, 0, [[0, 'rgba(160,20,16,0)'], [0.5, 'rgba(190,36,16,0.34)'], [1, 'rgba(160,20,16,0)']]);
  g.fillRect(0, 0, w, h);
  for (const x of [330, w - 270]) {
    g.fillStyle = grad(g, 0, 8, 0, h - 8, [[0, 'rgba(217,167,90,0)'], [0.5, 'rgba(217,167,90,0.8)'], [1, 'rgba(217,167,90,0)']]);
    g.fillRect(x, 8, 2, h - 16);
  }
  const small = { font: SANS, weight: 700, fill: DIM, edge: 0, space: 0.16 };
  const num = { font: SANS, weight: 800, fill: IVORY, edge: 0 };
  write(g, 'CREDIT', 166, 27, 260, 20, small);
  write(g, o.credit, 166, 71, 290, 46, num);
  write(g, 'BET', w - 135, 27, 200, 20, small);
  write(g, o.bet, w - 135, 71, 230, 46, num);
  write(g, o.msg, w / 2 + 30, 27, 620, 23, { ...small, fill: '#ffcf8a', space: 0.08 });
  write(g, o.win, w / 2 + 30, 71, 620, 56, { edge: 0 });
}

// ---------------------------------------------------------------- 🔘 the buttons (one picture, a cell each)
export const KEYCAPS = { w: 1024, h: 256 };
/** Where each button's picture is on it: [x, y, w, h]. */
export const CAPS = (() => {
  const out = {};
  let x = 0;
  for (const k of KEYS) {
    if (k.r) continue;
    const w = Math.round((k.w / k.h) * 100);
    out[k.id] = [x, 0, w, 100];
    x += w + 4;
  }
  x = 0;
  for (const id of ['info', 'minus', 'plus']) {
    out[id] = [x, 112, 140, 140];
    x += 144;
  }
  out.spin = [768, 0, 256, 256];
  return out;
})();
/** One button's cap. o = { text, hot } */
export function paintCap(g, id, o) {
  const [x, y, w, h] = CAPS[id];
  g.save();
  g.translate(x, y);
  g.beginPath();
  g.rect(0, 0, w, h);
  g.clip();
  const [mid, edge] = id === 'spin' ? ['#ff5a1c', '#5c0606'] : id === 'buy' ? ['#c2170f', '#3c0305'] : o.hot ? ['#f0a72c', '#6b2f04'] : ['#3a1410', '#120405'];
  const bg = g.createRadialGradient(w / 2, h * 0.5, 0, w / 2, h / 2, Math.max(w, h) * 0.56);
  bg.addColorStop(0, mid);
  bg.addColorStop(1, edge);
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);
  if (id === 'spin') {
    // two arrows chasing each other round the word
    g.lineCap = 'round';
    for (const a of [0, Math.PI]) {
      g.strokeStyle = '#ffe2a8';
      g.lineWidth = 9;
      g.beginPath();
      g.arc(128, 128, 88, a + 0.42, a + Math.PI - 0.5);
      g.stroke();
      const b = a + Math.PI - 0.42;
      g.save();
      g.translate(128 + Math.cos(b) * 88, 128 + Math.sin(b) * 88);
      g.rotate(b + Math.PI / 2);
      g.fillStyle = '#ffe2a8';
      g.beginPath();
      g.moveTo(20, 0);
      g.lineTo(-10, -19);
      g.lineTo(-10, 19);
      g.closePath();
      g.fill();
      g.restore();
    }
    write(g, o.text, 128, 130, 138, 56, { fill: '#fff4dc', edge: 0.05 });
  } else if (id === 'minus' || id === 'plus') {
    g.fillStyle = '#ffe2a8';
    g.fillRect(38, 63, 64, 14);
    if (id === 'plus') g.fillRect(63, 38, 14, 64);
  } else if (id === 'info') write(g, 'i', 70, 73, 90, 92, { fill: '#ffe2a8', edge: 0, font: 'Georgia, serif', weight: 'bold' });
  else {
    // (dark on the gold cap a switch gets when it's on, light on every other one: BUY BONUS stays red.
    // And air round the word: a cap's shoulder takes a dozen pixels off each end)
    const dark = o.hot && id !== 'buy';
    write(g, o.text, w / 2, h / 2 + 2, w - 72, 36, { fill: dark ? '#2a0c00' : '#fff0d0', edge: dark ? 0 : 0.06, space: 0.05 });
  }
  g.restore();
}

// ---------------------------------------------------------------- 🪟 the two slim glasses
export const PANE = { w: 384, h: 1112 };
const ROW = { y: 520, step: 98, n: 6 };
const smoke = (g, w, h, hue) => {
  g.fillStyle = grad(g, 0, 0, 0, h, [[0, '#0b0305'], [0.5, '#070204'], [1, '#0b0305']]);
  g.fillRect(0, 0, w, h);
  for (const [x, y, r] of [[w * 0.5, 0, h * 0.34], [w * 0.5, h, h * 0.3]]) {
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, hue);
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, w, h);
  }
};
/** On the left: BUY BONUS (or the free spins you've left) and this spin's wins. Gives back the jewels
 *  to hang on it: [{ id, x, y, s }] in the picture's own pixels (s: how big).
 *  o = { bonus, free, freeWin, from, off, wins: [{ sym, n, mult, win } | { note }] } */
export function paintLeft(g, o) {
  const { w, h } = PANE;
  const jewels = [];
  smoke(g, w, h, o.bonus ? 'rgba(120,40,190,0.55)' : 'rgba(190,24,14,0.5)');
  const cx = w / 2;
  if (o.bonus) {
    write(g, 'FREE SPINS', cx, 74, w - 60, 40, { space: 0.06 });
    write(g, String(o.free), cx, 206, w - 60, 190);
    write(g, 'LEFT', cx, 318, 200, 26, { font: SANS, weight: 700, fill: DIM, edge: 0, space: 0.3 });
    write(g, `WON ${o.freeWin}`, cx, 372, w - 50, 38, { font: SANS, weight: 800, fill: IVORY, edge: 0 });
  } else {
    write(g, 'BUY', cx, 66, 200, 30, { fill: DIM, edge: 0, space: 0.5 });
    write(g, 'BONUS', cx, 128, w - 50, 82);
    jewels.push({ id: 'pearl', x: cx, y: 236, s: 130 });
    roundRect(g, 44, 316, w - 88, 72, 36);
    g.fillStyle = o.off ? '#1c0c0c' : grad(g, 0, 316, 0, 388, [[0, '#c8261a'], [1, '#5c0609']]);
    g.fill();
    g.lineWidth = 3;
    g.strokeStyle = o.off ? '#5a4630' : '#eec071';
    g.stroke();
    write(g, `FROM ${o.from}`, cx, 353, w - 130, 34, { font: SANS, weight: 800, fill: o.off ? '#8a7355' : '#fff2d8', edge: 0 });
  }
  rule(g, cx, 428, w - 60);
  write(g, 'THIS SPIN', cx, 468, w - 80, 26, { fill: '#e6bd77', edge: 0, space: 0.22 });
  if (!o.wins.length) {
    g.font = `600 27px ${SANS}`;
    g.fillStyle = DIM;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    wrap(g, 'Five or more of the same, touching, is a win. They all land here.', w - 84).forEach((l, i) => g.fillText(l, cx, 560 + i * 40));
  }
  o.wins.slice(0, ROW.n).forEach((r, i) => {
    const y = ROW.y + ROW.step * (i + 0.5);
    g.globalAlpha = 1 - i * 0.1;
    g.fillStyle = grad(g, 20, 0, w - 20, 0, [[0, 'rgba(230,170,80,0.18)'], [1, 'rgba(230,170,80,0.02)']]);
    roundRect(g, 20, y - ROW.step / 2 + 5, w - 40, ROW.step - 10, 14);
    g.fill();
    if (r.note) write(g, r.note, cx, y, w - 80, 30, { font: SANS, weight: 700, fill: IVORY, edge: 0 });
    else {
      jewels.push({ id: r.sym, x: 70, y, s: 74 });
      write(g, `${r.n}`, 116, y + 1, 60, 32, { font: SANS, weight: 700, fill: DIM, edge: 0, align: 'left' });
      write(g, r.win, w - 38, r.mult > 1 ? y - 14 : y + 1, 180, 38, { font: SANS, weight: 800, fill: '#ffe3a6', edge: 0, align: 'right' });
      if (r.mult > 1) write(g, `×${r.mult}`, w - 38, y + 24, 160, 24, { font: SANS, weight: 800, fill: '#ff9d4a', edge: 0, align: 'right' });
    }
    g.globalAlpha = 1;
  });
  return jewels;
}
/** On the right: the name, and what's worth hoping for. o = { bonus } */
export function paintRight(g, o) {
  const { w, h } = PANE;
  const cx = w / 2;
  smoke(g, w, h, o.bonus ? 'rgba(120,40,190,0.55)' : 'rgba(190,24,14,0.5)');
  write(g, 'DRAGON', cx, 92, w - 44, 80);
  write(g, 'RUSH', cx, 176, w - 44, 112);
  rule(g, cx, 252, w - 60);
  write(g, 'WIN BIG', cx, 296, w - 90, 40, { fill: '#ff9a55', edge: 0, space: 0.28 });
  const jewels = [];
  [
    ['amber', '5+ TOUCHING', 'A CLUSTER PAYS'],
    ['ingot', 'UP TO ×1024', 'SPOTS THAT GROW'],
    ['pearl', '3 PEARLS', 'FREE SPINS'],
    ['wild', 'WILD', 'OUT OF THE EGG'],
  ].forEach(([id, big, small], i) => {
    const y = 420 + i * 146;
    jewels.push({ id, x: 82, y, s: 108 });
    write(g, big, 152, y - 17, w - 172, 34, { align: 'left', edge: 0 });
    write(g, small, 152, y + 21, w - 172, 22, { font: SANS, weight: 700, fill: DIM, edge: 0, align: 'left', space: 0.04 });
  });
  rule(g, cx, 964, w - 60);
  roundRect(g, 60, 1000, w - 120, 64, 32);
  g.lineWidth = 3;
  g.strokeStyle = '#d9a75a';
  g.stroke();
  write(g, 'PAYTABLE', cx, 1033, w - 170, 30, { edge: 0, space: 0.1 });
  return jewels;
}
/** The board over the eaves and the belly glass: two pictures on one canvas, 1024 × 512. */
export function paintSigns(g) {
  const w = 1024;
  g.fillStyle = '#060203';
  g.fillRect(0, 0, w, 512);
  // over the eaves: 1024 × 197
  const glow = (y, h, c) => {
    const gr = g.createRadialGradient(w / 2, y + h / 2, 0, w / 2, y + h / 2, w * 0.5);
    gr.addColorStop(0, c);
    gr.addColorStop(1, 'rgba(20,2,4,0)');
    g.fillStyle = gr;
    g.fillRect(0, y, w, h);
  };
  glow(0, 197, 'rgba(150,18,12,0.85)');
  write(g, 'DRAGON RUSH', w / 2, 102, w - 110, 124, { space: 0.03 });
  // the belly: 1024 × 304
  glow(208, 304, 'rgba(150,14,12,0.9)');
  g.save();
  g.translate(w / 2, 360);
  for (let i = 0; i < 40; i++) {
    g.rotate((Math.PI * 2) / 40);
    g.fillStyle = 'rgba(255,170,70,0.055)';
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(-22, -620);
    g.lineTo(22, -620);
    g.closePath();
    g.fill();
  }
  g.restore();
  g.fillStyle = '#060203';
  g.fillRect(0, 197, w, 11);
  write(g, 'WIN BIG', w / 2, 336, w - 260, 150, { space: 0.04 });
  rule(g, w / 2, 424, w - 300);
  write(g, 'FREE SPINS · SPOTS TO ×1024', w / 2, 462, w - 260, 34, { font: SANS, weight: 700, fill: '#ffd59a', edge: 0, space: 0.12 });
}
/** Where each of them is on it, as [u0, v0, u1, v1]. */
export const SIGN_UV = { plaque: [0, 1 - 197 / 512, 1, 1], belly: [0, 0, 1, 304 / 512] };

// ---------------------------------------------------------------- 🎆 on the glass over the reels
const THEMES = {
  base: ['#4a0a12', '#0b0204', '#e8b45c'],
  super: ['#5a3204', '#0e0502', '#ffd98a'],
  retrigger: ['#5e1804', '#0d0302', '#ff9d4a'],
  summary: ['#06382a', '#020a08', '#7fe3b0'],
};
/** The glass itself: black with a warm middle, a gold line round it, a flourish in every corner. */
function pane(g, w, h, [mid, dark, line]) {
  g.clearRect(0, 0, w, h);
  const bg = g.createRadialGradient(w / 2, h * 0.4, 30, w / 2, h / 2, w * 0.72);
  bg.addColorStop(0, mid);
  bg.addColorStop(1, dark);
  g.globalAlpha = 0.96;
  g.fillStyle = bg;
  roundRect(g, 14, 14, w - 28, h - 28, 34);
  g.fill();
  g.globalAlpha = 1;
  g.lineWidth = 7;
  g.strokeStyle = grad(g, 0, 0, w, h, [[0, '#fff0c4'], [0.3, '#c78d35'], [0.55, '#ffe6ab'], [0.8, '#b57a28'], [1, '#ffeaba']]);
  g.stroke();
  g.lineWidth = 2;
  g.strokeStyle = line;
  g.globalAlpha = 0.7;
  roundRect(g, 38, 38, w - 76, h - 76, 18);
  g.stroke();
  for (const [x, y, sx, sy] of [[38, 38, 1, 1], [w - 38, 38, -1, 1], [38, h - 38, 1, -1], [w - 38, h - 38, -1, -1]]) {
    g.save();
    g.translate(x, y);
    g.scale(sx, sy);
    g.beginPath();
    g.moveTo(0, 74);
    g.quadraticCurveTo(12, 12, 74, 0);
    g.moveTo(16, 50);
    g.arc(33, 33, 15, 2.3, 5.6);
    g.stroke();
    g.restore();
  }
  g.globalAlpha = 1;
}
function button(g, x, y, w, h, text, { on = true, px = 40 } = {}) {
  roundRect(g, x, y, w, h, h / 2);
  g.fillStyle = on ? grad(g, 0, y, 0, y + h, [[0, '#ffe9b4'], [0.5, '#e6ad4e'], [1, '#a86a1c']]) : '#1d0d0d';
  g.fill();
  g.lineWidth = 3;
  g.strokeStyle = on ? '#fff3d4' : '#6b5434';
  g.stroke();
  write(g, text, x + w / 2, y + h / 2 + 2, w - 50, px, { fill: on ? '#2b0d02' : '#927a58', edge: 0, space: 0.05 });
}
// what a bonus screen's picture depends on (the big number's a picture of its own, so it can count)
export const epicKey = (o) => JSON.stringify([o.kicker, o.title, o.sub, o.button, o.theme]);
export const MEDAL = { x: 512, y: 318, s: 270 }; // (where slots3d.js hangs the jewel)
/** The bonus screen, a piece at a time (so painting one ahead can be spread over a few idle moments). */
export function epicSteps(g, w, h, o) {
  return [
    () => {
      pane(g, w, h, THEMES[(o.theme || '').split(' ')[0]] || THEMES.base);
      if (o.kicker) write(g, o.kicker, w / 2, 122, w - 170, 46, { fill: '#ffd9a0', space: 0.08 });
    },
    () => {
      const gr = g.createRadialGradient(MEDAL.x, MEDAL.y, 0, MEDAL.x, MEDAL.y, 210);
      gr.addColorStop(0, 'rgba(255,170,70,0.5)');
      gr.addColorStop(1, 'rgba(255,120,30,0)');
      g.fillStyle = gr;
      g.fillRect(MEDAL.x - 210, MEDAL.y - 210, 420, 420);
    },
    () => write(g, o.title || '', w / 2, 532, w - 120, 112),
    () => {
      (o.sub || []).forEach((line, i) => write(g, line, w / 2, 798 + i * 50, w - 170, 34, { font: SANS, weight: 700, fill: IVORY, edge: 0, space: 0.03 }));
      if (o.button) button(g, w / 2 - 190, 890, 380, 78, o.button);
    },
  ];
}
export function paintEpicNum(g, w, h, text) {
  g.clearRect(0, 0, w, h);
  if (text) write(g, text, w / 2, h / 2 + 4, w - 60, 138);
}

/** A slam across the reels: { small, big, em, lines, theme }. */
export function paintBanner(g, w, h, o) {
  g.clearRect(0, 0, w, h);
  if (o.theme === 'receipt') {
    // a till receipt, rather than a slam
    g.fillStyle = '#efe6d2';
    roundRect(g, w / 2 - 300, 6, 600, h - 12, 6);
    g.fill();
    g.fillStyle = '#2b2320';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = 'bold 34px monospace';
    g.fillText(plain(o.small), w / 2, 40);
    g.fillRect(w / 2 - 260, 64, 520, 3);
    g.font = '28px monospace';
    g.textAlign = 'left';
    (o.lines || []).forEach((line, i) => g.fillText(line, w / 2 - 250, 100 + i * 40));
    if (o.em) {
      g.textAlign = 'center';
      g.font = 'italic 24px Georgia, serif';
      g.fillText(o.em, w / 2, h - 36);
    }
    return;
  }
  // a band of smoked glass, gone at the ends, a gold line along each edge
  const tint = { free: '4,44,28', dragon: '70,8,10', win: '64,6,10' }[o.theme] || '34,6,8';
  g.fillStyle = grad(g, 0, 0, w, 0, [[0, `rgba(${tint},0)`], [0.16, `rgba(${tint},0.9)`], [0.84, `rgba(${tint},0.9)`], [1, `rgba(${tint},0)`]]);
  g.fillRect(0, 14, w, h - 28);
  g.fillStyle = grad(g, 0, 0, w, 0, [[0, 'rgba(240,190,100,0)'], [0.5, '#ffe2a2'], [1, 'rgba(240,190,100,0)']]);
  g.fillRect(0, 13, w, 3);
  g.fillRect(0, h - 16, w, 3);
  if (o.small) write(g, o.small, w / 2, 54, w - 220, 34, { fill: '#ffcf8a', space: 0.12 });
  if (o.lines) return o.lines.forEach((line, i) => write(g, line, w / 2, 122 + i * 70, w - 150, 62));
  write(g, o.big || '', w / 2, o.em ? 160 : 178, w - 170, 134);
  if (o.em) write(g, o.em, w / 2, 264, w - 220, 36, { font: SANS, weight: 700, fill: IVORY, space: 0.05 });
}

/** A little caption floating off the reels: a win, CRACK!, +2 SPINS, a fortune on a slip of paper. */
export function paintPop(g, w, h, o) {
  g.clearRect(0, 0, w, h);
  if (o.theme === 'fortune' || o.theme === 'small' || o.theme === 'fortune small') {
    g.fillStyle = '#f3ead6';
    roundRect(g, 10, 14, w - 20, h - 28, 5);
    g.fill();
    g.lineWidth = 2;
    g.strokeStyle = '#a3262a';
    roundRect(g, 18, 22, w - 36, h - 44, 3);
    g.stroke();
    g.fillStyle = '#5e0d14';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    let px = 32;
    let lines;
    do {
      g.font = `italic 600 ${px}px Georgia, serif`;
      lines = wrap(g, o.text, w - 70);
    } while (lines.length * px * 1.15 > h - 50 && (px -= 3) > 12);
    lines.forEach((line, i) => g.fillText(line, w / 2, h / 2 + (i - (lines.length - 1) / 2) * px * 1.15));
    return;
  }
  const fill = o.theme?.includes('good') ? '#a6f5c8' : LEAF;
  if (o.sub) {
    write(g, o.text, w / 2, 58, w - 30, 88, { fill, edge: 0.13 });
    write(g, o.sub, w / 2, 126, w - 60, 44, { fill: '#ffb36a', edge: 0.13 });
  } else write(g, o.text, w / 2, h / 2, w - 30, 84, { fill, edge: 0.13 });
}

// words with <b>bold</b> bits in them, wrapped to maxW: one list of runs per line
function rich(g, html, maxW, px) {
  const font = (b) => `${b ? 800 : 500} ${px}px ${SANS}`;
  const lines = [[]];
  let x = 0;
  let bold = false;
  for (const part of String(html).replace(EMOJI, '').split(/(<\/?b>)/)) {
    if (part === '<b>' || part === '</b>') {
      bold = part === '<b>';
      continue;
    }
    for (const word of part.split(/(\s+)/)) {
      if (!word) continue;
      g.font = font(bold);
      const space = /^\s+$/.test(word);
      const t = space ? ' ' : word;
      const w = g.measureText(t).width;
      const line = lines[lines.length - 1];
      if (space) {
        if (x > 0) line.push({ t, b: bold, w });
        x += x > 0 ? w : 0;
        continue;
      }
      if (x > 0 && x + w > maxW) {
        if (line[line.length - 1]?.t === ' ') line.pop();
        lines.push([]);
        x = 0;
      }
      lines[lines.length - 1].push({ t, b: bold, w });
      x += w;
    }
  }
  return lines.filter((l) => l.length);
}
function paragraph(g, html, x, y, maxW, px, lh = px * 1.36) {
  const lines = rich(g, html, maxW, px);
  g.textAlign = 'left';
  g.textBaseline = 'middle';
  for (const line of lines) {
    let cx = x;
    for (const r of line) {
      g.font = `${r.b ? 800 : 500} ${px}px ${SANS}`;
      g.fillStyle = r.b ? '#ffd48c' : '#e9d9bc';
      g.fillText(r.t, cx, y);
      cx += r.w;
    }
    y += lh;
  }
  return y;
}

/** 💸 The buy menu: o = { bet, opts: [{ id, name, blurb, price, off, super }] }. Gives back what can
 *  be touched and the jewels to hang on it: { hits, jewels } (in the picture's pixels). */
export function paintBuy(g, w, h, o) {
  pane(g, w, h, THEMES.base);
  write(g, 'BUY BONUS', w / 2, 116, w - 220, 76);
  write(g, `YOUR BET ${o.bet} · TOUCH ONE`, w / 2, 184, w - 260, 27, { font: SANS, weight: 700, fill: DIM, edge: 0, space: 0.1 });
  const hits = [];
  const jewels = [];
  o.opts.forEach((b, i) => {
    const x = 84;
    const bw = w - 168;
    const y = 226 + i * 308;
    const bh = 286;
    roundRect(g, x, y, bw, bh, 26);
    g.fillStyle = b.super ? grad(g, 0, y, 0, y + bh, [[0, '#6b3a06'], [1, '#1d0b02']]) : grad(g, 0, y, 0, y + bh, [[0, '#6d0c12'], [1, '#1c0205']]);
    g.fill();
    g.lineWidth = 3;
    g.strokeStyle = b.off ? '#5e4a30' : '#e9bd6e';
    g.stroke();
    jewels.push({ id: b.super ? 'dragon' : 'pearl', x: x + 116, y: y + 128, s: 176 });
    const tx = x + 226;
    write(g, b.name, tx, y + 58, bw - 270, 54, { align: 'left' });
    g.font = `500 27px ${SANS}`;
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    g.fillStyle = '#ecdcbd';
    wrap(g, b.blurb, bw - 270).slice(0, 3).forEach((line, j) => g.fillText(line, tx, y + 110 + j * 36));
    button(g, tx, y + bh - 78, 340, 58, b.off ? 'NOT ENOUGH CREDIT' : b.price, { on: !b.off, px: b.off ? 26 : 38 });
    hits.push({ id: b.id, off: !!b.off, x0: x, y0: y, x1: x + bw, y1: y + bh });
  });
  roundRect(g, w / 2 - 190, 868, 380, 74, 37);
  g.lineWidth = 3;
  g.strokeStyle = '#b98b46';
  g.stroke();
  write(g, 'NOT TODAY', w / 2, 906, 320, 32, { fill: IVORY, edge: 0, space: 0.08 });
  hits.push({ id: 'back', x0: w / 2 - 190, y0: 868, x1: w / 2 + 190, y1: 942 });
  return { hits, jewels };
}

/** 📋 A page of the paytable: o = { n, of, page }, page: { type: 'pays', title, sizes, rows: [{ id, pays }],
 *  foot } | { type: 'list', title, items } | { type: 'markers', title, items: [{ id, name, text }] }.
 *  Gives back { hits, jewels }, the same as the buy menu. */
export function paintPay(g, w, h, o) {
  pane(g, w, h, THEMES.base);
  const P = o.page;
  const jewels = [];
  write(g, P.title, w / 2, 112, w - 320, 60);
  rule(g, w / 2, 160, w - 260);
  if (P.type === 'pays') {
    const cols = P.sizes.map((_, i) => 330 + i * 138);
    write(g, 'TOUCHING', 172, 206, 170, 22, { font: SANS, weight: 700, fill: DIM, edge: 0, space: 0.1 });
    P.sizes.forEach((n, i) => write(g, n, cols[i], 206, 120, 32, { font: SANS, weight: 800, fill: '#e6bd77', edge: 0 }));
    P.rows.forEach((row, i) => {
      const y = 270 + i * 72;
      if (i % 2 === 0) {
        g.fillStyle = 'rgba(240, 190, 110, 0.07)';
        roundRect(g, 84, y - 34, w - 168, 68, 12);
        g.fill();
      }
      jewels.push({ id: row.id, x: 172, y, s: 62 });
      row.pays.forEach((v, j) => write(g, String(v), cols[j], y + 1, 126, 35, { font: SANS, weight: 700, fill: j === row.pays.length - 1 ? '#ffd48c' : IVORY, edge: 0 }));
    });
    jewels.push({ id: 'pearl', x: 128, y: 270 + P.rows.length * 72 + 44, s: 62 });
    paragraph(g, P.foot, 184, 270 + P.rows.length * 72 + 26, w - 290, 28);
  } else if (P.type === 'list') {
    let y = 228;
    for (const item of P.items) {
      g.fillStyle = '#d9a75a';
      g.beginPath();
      g.arc(108, y, 6, 0, Math.PI * 2);
      g.fill();
      y = paragraph(g, item, 136, y, w - 250, 30) + 20;
    }
  } else {
    P.items.forEach((it, i) => {
      const y = 204 + i * 246;
      jewels.push({ id: it.id, x: 172, y: y + 92, s: 170 });
      write(g, it.name, 286, y + 32, w - 370, 38, { align: 'left', edge: 0 });
      paragraph(g, it.text, 286, y + 84, w - 380, 28);
    });
  }
  // a ✕ in the corner, and where you are
  g.lineWidth = 3;
  g.strokeStyle = '#d9a75a';
  g.beginPath();
  g.arc(w - 108, 108, 36, 0, Math.PI * 2);
  g.moveTo(w - 121, 95);
  g.lineTo(w - 95, 121);
  g.moveTo(w - 95, 95);
  g.lineTo(w - 121, 121);
  g.stroke();
  write(g, `${o.n} / ${o.of} · TOUCH THE GLASS FOR THE NEXT PAGE`, w / 2, h - 78, w - 240, 22, { font: SANS, weight: 700, fill: DIM, edge: 0, space: 0.08 });
  return {
    hits: [
      { id: 'close', x0: w - 168, y0: 48, x1: w - 48, y1: 168 },
      { id: 'next', x0: 0, y0: 0, x1: w, y1: h },
    ],
    jewels,
  };
}
