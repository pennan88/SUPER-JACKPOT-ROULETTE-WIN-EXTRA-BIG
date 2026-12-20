// 🧮 The bookie, in a back room of his own (a Web Worker): the derby's odds come from simulating
// 1 500–3 000 races, which used to freeze the casino for a moment every time a field was drawn.
// derby.js sends { id, field, n }, gets { id, odds } back. (Without workers it does the same sums
// a few milliseconds a frame instead: goat-math.js boardSteps.)

import { board } from './goat-math.js';

self.onmessage = (e) => {
  const { id, field, n } = e.data || {};
  try {
    self.postMessage({ id, odds: board(field, n) });
  } catch (err) {
    self.postMessage({ id, error: String(err?.message || err) });
  }
};
