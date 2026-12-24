// Where the page gets its cabins from: a worker makes them (sfcockpitworker.js), and the page itself where there is none.

import { makeCabin, surfacePixels } from './sfcockpitmake.js';
import { SURFACES, haveSurface, surfaceSize, takeSurface } from './sfcockpitlook.js';

let worker,
  stop = 0;
const waiting = new Map(); // cabin id -> its callbacks
let whenSurfaced = [];

function thread() {
  if (worker === undefined) {
    worker = null;
    if (typeof Worker !== 'undefined' && typeof OffscreenCanvas !== 'undefined')
      try {
        worker = new Worker(new URL('./sfcockpitworker.js', import.meta.url), { type: 'module' });
        worker.onmessage = e => took(e.data);
        worker.onerror = e => failed(e.message);
      } catch (e) {
        failed(e);
      }
  }
  return worker;
}

// (a worker that cannot do it: what it was asked for is made here)
function failed(why) {
  console.warn('cockpit worker:', why, '- cockpits are made on the page');
  worker?.terminate();
  worker = null;
  for (const n of SURFACES) if (!haveSurface(n)) takeSurface(n, surfacePixels(n, surfaceSize(n)));
  surfaced();
  for (const [id, fns] of [...waiting]) {
    waiting.delete(id);
    const { made } = makeCabin(id);
    fns.forEach(f => f(made));
  }
}

function took(d) {
  if (d.failed) return failed(d.failed);
  if (d.surface) {
    takeSurface(d.surface, d.pixels);
    if (SURFACES.every(haveSurface)) surfaced();
    return;
  }
  const fns = waiting.get(d.cabin) || [];
  waiting.delete(d.cabin);
  fns.forEach(f => f(d.made));
  // (it holds two large canvases: let go once it has had nothing to do for a while)
  clearTimeout(stop);
  stop = setTimeout(() => {
    if (waiting.size || !SURFACES.every(haveSurface)) return;
    worker?.terminate();
    worker = undefined;
  }, 20000);
}
function surfaced() {
  const fns = whenSurfaced;
  whenSurfaced = [];
  fns.forEach(f => f());
}

// The surfaces all cabins are made of: asked for once. `done` is called when they are there.
let asked = false;
export function surfaces(done) {
  if (SURFACES.every(haveSurface)) return done();
  whenSurfaced.push(done);
  if (asked) return;
  asked = true;
  const w = thread();
  if (!w) {
    for (const n of SURFACES) takeSurface(n, surfacePixels(n, surfaceSize(n)));
    return surfaced();
  }
  for (const n of SURFACES) w.postMessage({ surface: n, n: surfaceSize(n) });
}

// The cabin `id`, as makeCabin gives it: `done(made)`, at once where there is no worker.
export function cabinOf(id, done) {
  const w = thread();
  if (!w) return done(makeCabin(id).made);
  clearTimeout(stop);
  const fns = waiting.get(id);
  if (fns) return fns.push(done);
  waiting.set(id, [done]);
  w.postMessage({ cabin: id });
}
