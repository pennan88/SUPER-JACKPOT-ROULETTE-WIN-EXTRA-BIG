// 🎱 The ball's run gets worked out in here, off the main thread: a shared table can hunt for up
// to 4 s for a run that ends on the room's number, and the casino doesn't so much as blink.
// wheel.js posts { id, opts } (planner()'s options) and gets { id, plan } back. A newer request
// replaces one still being worked on (that one never answers: its spin was superseded anyway).
import { planner } from './ballphysics.js';

const SLICE_MS = 40; // between slices a newer request can get in

let job = null;
let busy = false;

self.onmessage = ({ data }) => {
  job = { id: data.id, step: planner(data.opts) };
  if (!busy) work();
};

function work() {
  const j = job;
  if (!j) {
    busy = false;
    return;
  }
  busy = true;
  const plan = j.step(SLICE_MS);
  if (plan === undefined) {
    setTimeout(work);
    return;
  }
  if (job === j) job = null;
  // (the frames go over by transfer, not by copy)
  self.postMessage({ id: j.id, plan }, plan ? [plan.frames.buffer, plan.roll.buffer] : []);
  work();
}
