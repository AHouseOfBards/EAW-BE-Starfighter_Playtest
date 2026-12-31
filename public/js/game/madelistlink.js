// Asks for a file of a map of our own from its packed list, which is fetched once; workers write the files from it
// (madelistworker.js). Null where there is no such list, no such file in it or no unpacking in the browser: then the file
// itself is read. Where the workers do not start (inside another one, in the desktop app), fail or fall silent, the file is
// written here.
import { beat, fileTrouble } from './sfalive.js';
const SILENT = 40000,
  IDLE = 20000, // (after so long without a question the workers go)
  MANY = 4,
  lists = new Map(),
  waiting = new Map();
let crew = null, // the workers, each with how many files it has to write; false where there can be none
  last = 0,
  timer = 0;
// (a model asked for read is then not: null, and the page reads its file)
const here = ({ name, part, read }) =>
  read
    ? Promise.resolve(null)
    : import('./madelist.js')
        .then(m => m.openBlock(name, part))
        .then(b => b.buffer)
        .catch(e => (console.warn('packed list', name, e), fileTrouble(`packed list ${name}: ${e?.message || e}`), null));
const failed = () => {
  for (const c of crew || []) c.worker.terminate();
  crew = false;
  const left = [...waiting.values()];
  waiting.clear();
  for (const w of left) here(w).then(w.done);
};
const rest = () => {
  for (const c of crew || []) c.worker.terminate();
  crew = null;
};
const watch = () => {
  clearTimeout(timer);
  timer = waiting.size ? setTimeout(failed, SILENT) : setTimeout(rest, IDLE);
  timer.unref?.();
};
const answered = ({ data: { id, buf, error } }) => {
  beat();
  const w = waiting.get(id);
  waiting.delete(id);
  watch();
  if (!w) return;
  w.by.has--;
  if (error) here(w).then(w.done);
  else w.done(buf);
};
const listAt = url => {
  let l = lists.get(url);
  if (!l) {
    l = import('./madelist.js')
      .then(m => m.openList(url))
      // (asked for again the next time)
      .catch(e => (console.warn('packed list', e), fileTrouble(`${url}: ${e?.message || e}`), lists.delete(url), null));
    lists.set(url, l);
  }
  return l;
};
// The model `name` of the list, read, or null; what stops a craft of it is told to collmesh.js. `bare`: of its corners only
// where they are.
export async function listedModel(at, name, bare) {
  const [got, { stopsAre }] = await Promise.all([listedFile(at, name, { read: true, bare }), import('./collmesh.js')]);
  if (!got) return null;
  stopsAre(got.model, got.stops);
  return got.model;
}
export async function listedFile(at, name, how = {}) {
  if (typeof DecompressionStream === 'undefined' || typeof location === 'undefined') return null;
  const list = await listAt(new URL(at, location.href).href),
    [from, long] = list?.table.get(name) || [];
  if (from === undefined) return null;
  const part = list.blob.slice(from, from + long);
  if (crew === null)
    try {
      crew = [];
      for (let k = Math.max(1, Math.min(MANY, ((navigator.hardwareConcurrency || 4) >> 1) - 1)); k > 0; k--) {
        const worker = new Worker(new URL('./madelistworker.js', import.meta.url), { type: 'module' });
        worker.onmessage = answered;
        worker.onerror = failed;
        crew.push({ worker, has: 0 });
      }
    } catch {
      failed();
    }
  if (!crew) return here({ name, part, ...how });
  return new Promise(done => {
    const by = crew.reduce((a, b) => (b.has < a.has ? b : a));
    by.has++;
    waiting.set(++last, { done, name, part, by, ...how });
    by.worker.postMessage({ id: last, name, part, ...how });
    watch();
  });
}
