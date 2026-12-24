// 📐 The plan of the Dragon Rush cabinet: where everything on it is, in the slot room's own units
// (1 unit ≈ 24 cm, the reels' middle at x 0, the floor at FLOOR_Y). Only numbers, no three.js: the
// script that carves the cabinet (scripts/carve-dragon-rush.mjs) and the machine that plays in it
// (slots3d.js, dragoncab.js) both work from this one, so a button's ring and the button are always
// in the same place.

export const FLOOR_Y = -4.6;
// the reels: built at 1 unit a cell, shown at half that, centred at this height
export const RIG = { k: 0.5, y: 0.75 };
export const HALF = 1.75; // the reel window, middle to edge
/** Your stool, and your eyes once you're sat on it. */
export const SEAT = { z: 5.7, eye: [0, 1.466, 5.106] };

// the button deck, sloping down towards you from under the reels: how steep, how deep, how wide
export const DECK = { a: 0.5, d: 1.5, w: 6.1, back: [0, -1.42, 0.5] };
const SA = Math.sin(DECK.a);
const CA = Math.cos(DECK.a);
export const DECK_N = [0, CA, SA];
/** A spot on the deck: x across, v down its slope, h up off it. */
export const deckAt = (x, v, h = 0) => [x, DECK.back[1] - SA * v + CA * h, DECK.back[2] + CA * v + SA * h];
// the lit display across the top of the deck
export const STRIP = { x: 0, v: 0.31, w: 4.7, h: 0.4 };
// the buttons under it (r: a round one; w × h: a long one)
export const KEYS = [
  { id: 'info', x: -2.68, v: 1.0, r: 0.17, text: 'i' },
  { id: 'buy', x: -1.83, v: 1.0, w: 1.05, h: 0.42, text: 'BUY BONUS' },
  { id: 'minus', x: -0.8, v: 1.0, r: 0.2, text: '−' },
  { id: 'spin', x: 0, v: 0.98, r: 0.36, text: 'SPIN' },
  { id: 'plus', x: 0.8, v: 1.0, r: 0.2, text: '+' },
  { id: 'auto', x: 1.6, v: 1.0, w: 0.72, h: 0.36, text: 'AUTO' },
  { id: 'turbo', x: 2.5, v: 1.0, w: 0.76, h: 0.36, text: 'TURBO' },
];
export const KEY_UP = 0.085; // how proud of the deck a button stands

// the two slim glasses either side of the reels, turned to your stool
const side = (x) => ({ at: [x, 0.72, 0.66], w: 0.94, h: 2.72, yaw: Math.atan2(-x, SEAT.eye[2] - 0.66) });
export const SIDES = { left: side(-3.13), right: side(3.13) };
export const COLUMN = { x: 2.3, z: 0.1, r: 0.15, y0: -1.3, y1: 2.8 };
export const LEVER = { at: [3.7, -1.32, 1.0], arm: 1.45, ball: 0.19 };
export const LANTERNS = [[-3.98, 3.38, 0.95], [3.98, 3.38, 0.95]]; // where their chains are hung
export const LANTERN_DROP = 1.0; // …and how far under that the light is
export const PEARL = [0.36, 2.94, 0.92];
export const HEAD = { at: [-0.62, 2.95, 0.72], yaw: 0.5, k: 0.62 }; // the dragon's neck joint, how far it's turned to you, its size
export const BELLY = { at: [0, -3.5, 1.2], w: 3.7, h: 1.1 };
export const PLAQUE = { at: [0, 3.86, 1.13], w: 2.7, h: 0.52, tilt: 0.12 };

// 🐉 the big brother's flight over the courtyard. near 0: loops up in the night sky, over the wall tops.
// near 1: right down in the courtyard, low behind the machine and high back over your head. Both loops, and
// everything between them, stay inside the walls, so it never has to go through one
// (scripts/check-dragon.mjs flies it past everything that stands there)
export const FLIGHT = { links: 64, step: 0.045, head: 7.6, lead: 0.02 };
/** How thick link i of its body is. */
export const linkSize = (i) => 0.95 * Math.min(1, 0.9 + i * 0.03) * Math.pow(1 - i / FLIGHT.links, 0.55) + 0.1;
/** Where it is at phase a (one loop: 2π; low behind the machine at 0), as [x, y, z]. */
export function flight(a, near) {
  const s = Math.sin(a);
  const c = Math.cos(a);
  const mix = (p, q) => p + (q - p) * near;
  const up = ((1 - c) / 2) ** 1.5;
  return [mix(13.4, 13) * s, mix(18.6 + 1.1 * Math.sin(2 * a + 0.5) + 0.5 * Math.sin(5 * a), 5.8 + 7.4 * up), mix(3 - 7 * c, -0.95 - 4.8 * c)];
}

/** The top bit of the left-hand glass is the BUY BONUS button: from this far up it (0 the bottom, 1 the top). */
export const PANE_TOP = 0.62;
