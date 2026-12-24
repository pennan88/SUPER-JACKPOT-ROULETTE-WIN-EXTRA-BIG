// 🖐️🃏 HOW YOU HOLD THE CARD YOU KEPT: up in front of your eyes, wherever they're looking, all of it in
// the window whatever shape that is, on an open hand with every finger behind it. Numbers only (no
// three), so scripts/check-powershow.mjs can work out by itself that both of those are true.
//
// Everything's in an avatar's units and as you see it: x to the right, y up, -z ahead of your eyes
// (hands3d.js, a pose). powerups3d.js puts your hand there and the card in it.
//
// At the bottom: where a card that's just done its job says so (cardfx3d.js).

export const GRIP = 0.62; // units to a metre of card: about as big as a paperback
// Where the middle of the card is, from the middle of your fist. (A grip's -z is the way your fingers
// point, +y past your thumb, and your palm looks out along -x: so the card's right is +y, its top -z.)
// Far enough off the palm that even the bottom of the hole its picture's in is in front of your fingers
export const HELD_AT = [-0.075, 0, -0.14];
// A flat hand, from before it lands till it's in your pocket: a finger that curls comes out through the picture
export const OPEN = [0.05, 0.05, 0.06, 0.08, 0];

// palm up to catch it, then up in front of you, then down and gone
export const CATCH = { at: [0.2, -0.3, -0.74], point: [-0.25, 0.8, -0.65], palm: [-0.3, 0.55, 0.8], elbow: [0.45, -1, 0], fingers: OPEN };
export const AWAY = { at: [0.42, -1.05, -0.3], point: [-0.1, 0.4, -0.9], palm: [-0.6, 0.2, 0.7], elbow: [0.5, -1, -0.3], fingers: OPEN };
const TOP = [-0.1, 1, -0.06], FACE = [-0.12, 0.05, 1]; // (which way the top of it goes, and its face: a bit askew, it's in a hand)

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a) => { const l = Math.hypot(...a); return a.map((v) => v / l); };
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** The card's own three directions, as you see it: its right, its top, its face. */
export function facing(point, palm) {
  const up = unit(point), out = unit(palm.map((v, i) => v - up[i] * dot(palm, up)));
  return [cross(up, out), up, out];
}

/**
 * Holding it up to look at. wide, tall: how far you see to the side and up, a step ahead of you (the
 * tangents). card: { w, h } in metres. The nearest it can be with all of it in the window, a bit to the
 * right and a bit up (clear of a table's console), but never at arm's length and beyond.
 */
export function showAt(wide, tall, card) {
  const [right, up, out] = facing(TOP, FACE), w = (card.w / 2) * GRIP, h = (card.h / 2) * GRIP;
  // (how far it sticks out from its middle, to the side and up, with the gold edge and the number on it)
  const x = Math.abs(right[0]) * w + Math.abs(up[0]) * h + 0.012, y = Math.abs(right[1]) * w + Math.abs(up[1]) * h + 0.02, z = Math.abs(right[2]) * w + Math.abs(up[2]) * h;
  const d = Math.min(0.92, Math.max(0.68, z + (x / wide) * 1.05, z + (y / tall) * 1.05));
  const at = [Math.max(0, Math.min(0.13, (d - z) * wide * 0.96 - x)), Math.max(0, Math.min(0.05, (d - z) * tall * 0.96 - y)), -d];
  return { at: at.map((v, i) => v + out[i] * HELD_AT[0] + up[i] * HELD_AT[2]), point: TOP, palm: FACE, elbow: [0.4, -1, 0.05], fingers: OPEN };
}
/** Where a spot on the card is, as you see it, for a hand held like that. x, y: metres from its middle; z: out of its face. */
export function spotOn({ at, point, palm }, [x, y, z = 0]) {
  const [right, up, out] = facing(point, palm);
  return at.map((v, i) => v + right[i] * (HELD_AT[1] + x * GRIP) + up[i] * (y * GRIP - HELD_AT[2]) + out[i] * (z * GRIP - HELD_AT[0]));
}

/**
 * 📣 A card that's done its job, at the left of your view. A second one goes over it, and it makes room
 * (two: 0 … 1, how far that's got): never under it, that's where a table's console is. wide, high: how
 * far you see to the side and up, that far off. → its middle, and how big (1: as made).
 */
export function slotAt(i, wide, high, two = 0) {
  const k = Math.min(1, wide / 0.8, high / (0.72 + 0.056 * two));
  return { x: -Math.max(0, Math.min(wide * 0.6, wide - 0.34 * k)), y: (i ? 0.565 : 0.2 - 0.14 * two) * k, k };
}
/** …and how far it all goes from there. */
export const SAYS = { left: 0.3, right: 0.3, up: 0.2, down: 0.305 }; // (the line's as wide as it gets; the last of it's under the money)
