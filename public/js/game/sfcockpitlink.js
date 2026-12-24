// Where the page gets its cabins from: a worker makes them (sfcockpitworker.js), and the page itself where there is none.

import { gfx } from '../gfx.js';
import { makeCabin, surfacePixels } from './sfcockpitmake.js';
import { SURFACES, haveSurface, surfaceSize, takeSurface } from './sfcockpitlook.js';

let worker,
  stop = 0;
// One cabin is made at a time (`busy`). Of those asked for meanwhile only the last is made next (`wanted`): a pilot going
// through the Hangar's craft wants the one they stop at.
let busy = null, // each: { id, fns: what to call with it }
  wanted = null;
let whenSurfaced = [];

// The cabins made last, newest at the end: the one on screen and one more, so a craft gone back to has its cockpit at once.
// Each is some 40 MB (its two pictures and its shapes).
const KEEP = 2,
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
  if (busy || !worker || !SURFACES.every(haveSurface)) return;
  let id = null;
  if (!wanted) while (likely.length && (!id || kept.has(id))) id = likely.shift();
  busy = wanted || (id && !kept.has(id) ? { id, fns: [] } : null);
  wanted = null;
  if (!busy) return;
  clearTimeout(stop);
  worker.postMessage({ cabin: busy.id });
}
// The battle is over: what was kept for it goes.
export function forgetCabins() {
  kept.clear();
  likely = [];
  wanted = null;
  if (busy) busy.late = true;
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
  for (const n of SURFACES) if (!haveSurface(n)) takeSurface(n, surfacePixels(n, surfaceSize(n, gfx.texMip | 0)));
  for (const n of extra.keys()) takeSurface(n, surfacePixels(n, surfaceSize(n, gfx.texMip | 0)));
  const late = [...extra.values()].flat();
  extra.clear();
  late.forEach(f => f());
  surfaced();
  const jobs = [busy, wanted].filter(j => j?.fns.length);
  busy = wanted = null;
  for (const { id, fns } of jobs) {
    const made = keep(id, makeCabin(...id.split('@')).made);
    fns.forEach(f => f(made));
  }
}

function took(d) {
  if (d.failed) return failed(d.failed);
  if (d.surface) {
    takeSurface(d.surface, d.pixels);
    if (extra.has(d.surface)) {
      const fns = extra.get(d.surface);
      extra.delete(d.surface);
      return fns.forEach(f => f());
    }
    if (SURFACES.every(haveSurface)) surfaced();
    return;
  }
  const { fns, late } = busy;
  busy = null;
  if (!late) keep(d.cabin, d.made);
  fns.forEach(f => f(d.made));
  next();
  // (it holds two large canvases: let go once it has had nothing to do for a while)
  clearTimeout(stop);
  stop = setTimeout(() => {
    if (busy || extra.size || !SURFACES.every(haveSurface)) return;
    worker?.terminate();
    worker = undefined;
  }, 20000);
}
function surfaced() {
  const fns = whenSurfaced;
  whenSurfaced = [];
  fns.forEach(f => f());
}

// Surfaces only some cabins have (`names`), once all the others are there.
const extra = new Map(); // each: what to call when it is there
function more(names, done) {
  const want = names.filter(n => !haveSurface(n));
  if (!want.length) return done();
  const w = thread();
  if (!w) {
    for (const n of want) takeSurface(n, surfacePixels(n, surfaceSize(n, gfx.texMip | 0)));
    return done();
  }
  clearTimeout(stop);
  for (const n of want) {
    if (!extra.has(n)) extra.set(n, []), w.postMessage({ surface: n, n: surfaceSize(n, gfx.texMip | 0) });
    extra.get(n).push(() => names.every(haveSurface) && done());
  }
}

// The surfaces all cabins are made of: asked for once. `done` is called when they are there, and those of `names` too.
let asked = false;
export function surfaces(done, names = null) {
  if (names?.length) return surfaces(() => more(names, done));
  if (SURFACES.every(haveSurface)) return done();
  whenSurfaced.push(done);
  if (asked) return;
  asked = true;
  const w = thread();
  if (!w) {
    for (const n of SURFACES) takeSurface(n, surfacePixels(n, surfaceSize(n, gfx.texMip | 0)));
    return surfaced();
  }
  for (const n of SURFACES) w.postMessage({ surface: n, n: surfaceSize(n, gfx.texMip | 0) });
}

// The cabin `id` (`id@load`, see makeCabin), as makeCabin gives it: `done(made)`, at once where there is no worker.
export function cabinOf(id, done) {
  if (kept.has(id)) return done(keep(id, kept.get(id)));
  const w = thread();
  if (!w) return done(keep(id, makeCabin(...id.split('@')).made));
  const job = [busy, wanted].find(j => j?.id === id);
  if (job) (job.late = false), job.fns.push(done);
  else wanted = { id, fns: [done] };
  surfaces(next);
}

// The cabins `ids` are likely to be asked for, the likeliest first. Only where a worker makes them: the page has better
// to do than guess.
export function expectCabins(ids) {
  likely = ids.filter(id => !kept.has(id) && busy?.id !== id).slice(0, KEEP);
  if (!likely.length || !thread()) return;
  surfaces(next);
}
