// Asks for a file of a map of our own from its packed list (madelistworker.js). Null where there is no such list, no such
// file in it or no unpacking in the browser: then the file itself is read. Where the worker does not start (inside another
// one, in the desktop app), fails or falls silent, the file is written here.
import { beat, fileTrouble } from './sfalive.js';
const waiting = new Map(),
  SILENT = 40000, // (longer than a list may take between two pieces: madelist.js)
  IDLE = 20000; // (after so long without a question the worker goes, and the list with it)
let worker = null,
  last = 0,
  timer = 0;
const here = ({ url, name }) =>
  import('./madelist.js')
    .then(m => m.listedHere(url, name))
    .catch(e => (console.warn('packed list', name, e), fileTrouble(`${url} ${name}: ${e?.message || e}`), null));
const failed = () => {
  worker?.terminate();
  worker = false;
  const left = [...waiting.values()];
  waiting.clear();
  for (const w of left) here(w).then(w.done);
};
const rest = () => {
  if (worker) worker.terminate();
  else import('./madelist.js').then(m => m.forgetLists());
  worker = null;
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
  if (error) here(w).then(w.done);
  else w.done(buf);
};
export function listedFile(at, name) {
  if (typeof DecompressionStream === 'undefined' || typeof location === 'undefined') return Promise.resolve(null);
  const url = new URL(at, location.href).href;
  if (worker === null)
    try {
      worker = new Worker(new URL('./madelistworker.js', import.meta.url), { type: 'module' });
      worker.onmessage = answered;
      worker.onerror = failed;
    } catch {
      worker = false;
    }
  watch();
  if (!worker) return here({ url, name });
  return new Promise(done => {
    waiting.set(++last, { done, url, name });
    worker.postMessage({ id: last, url, name });
    watch();
  });
}
