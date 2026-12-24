// 🥁 The beat of your own song, worked out where it can't hold the casino up (beat.js has the sums).
// In: { rate }, then { l, r } a few seconds at a time, then { end: true }. Out: { grid } (null: no beat).
import { Ears } from './beat.js';

let ears = null;
onmessage = ({ data }) => {
  if (data.rate) ears = new Ears(data.rate);
  if (data.l) ears.feed(data.l, data.r ?? data.l);
  if (!data.end) return;
  const sums = ears.think();
  let step = sums.next();
  while (!step.done) step = sums.next();
  postMessage({ grid: step.value });
};
