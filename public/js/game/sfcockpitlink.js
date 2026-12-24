// Where the page gets its cabins from: a worker makes them (sfcockpitworker.js), and the page itself where there is none.

import { makeCabin, surfacePixels } from './sfcockpitmake.js';
import { SURFACES, haveSurface, surfaceSize, takeSurface } from './sfcockpitlook.js';

let worker,
  stop = 0;
const waiting = new Map(); // cabin id -> its callbacks
let whenSurfaced = [];

// The cabins made last, newest at the end, so a craft flown again has its cockpit at once. Each is some 40 MB (its two
// pictures and its shapes, which the one on screen uses too): no more than KEEP are held.
const KEEP = 3,
  kept = new Map();
function keep(id, made) {
  kept.delete(id);
  kept.set(id, made);
  while (kept.size > KEEP) kept.delete(kept.keys().next().value);
  return made;
}
// What a pilot may well want next, made when the worker has nothing else to do.
let likely = [];
function next() {
  if (waiting.size || !worker || !SURFACES.every(haveSurface)) return;
  const id = likely.shift();
  if (!id) return;
  if (kept.has(id)) return next();
  cabinOf(id, () => {});
}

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
    const made = keep(id, makeCabin(id).made);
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
  keep(d.cabin, d.made);
  fns.forEach(f => f(d.made));
  next();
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
  if (kept.has(id)) return done(keep(id, kept.get(id)));
  const w = thread();
  if (!w) return done(keep(id, makeCabin(id).made));
  clearTimeout(stop);
  const fns = waiting.get(id);
  if (fns) return fns.push(done);
  waiting.set(id, [done]);
  w.postMessage({ cabin: id });
}

// The cabins `ids` are likely to be asked for, the likeliest first. Only where a worker makes them: the page has better
// to do than guess.
export function expectCabins(ids) {
  likely = ids.filter(id => !kept.has(id) && !waiting.has(id)).slice(0, KEEP);
  if (!likely.length || !thread()) return;
  surfaces(next);
}
