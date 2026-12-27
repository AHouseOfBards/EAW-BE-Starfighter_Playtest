// Asks for a file of a map of our own from its packed list (madelistworker.js). Null where there is no such list, no such
// file in it or no unpacking in the browser: then the file itself is read. Where a worker does not start (inside another
// one, in the desktop app), it is written here.
const waiting = new Map();
let worker = null,
  last = 0;
const here = ({ url, name }) =>
  import('./madelist.js')
    .then(m => m.listedHere(url, name))
    .catch(e => (console.warn('packed list', e), null));
const stop = () => {
  worker = false;
  for (const w of waiting.values()) here(w).then(w.done);
  waiting.clear();
};
export function listedFile(at, name) {
  if (typeof DecompressionStream === 'undefined' || typeof location === 'undefined') return Promise.resolve(null);
  const url = new URL(at, location.href).href;
  if (worker === null)
    try {
      worker = new Worker(new URL('./madelistworker.js', import.meta.url), { type: 'module' });
      worker.onmessage = ({ data }) => {
        if (data.error) console.warn('packed list', data.error);
        waiting.get(data.id)?.done(data.buf || null);
        waiting.delete(data.id);
      };
      worker.onerror = stop;
    } catch {
      worker = false;
    }
  if (!worker) return here({ url, name });
  return new Promise(done => {
    waiting.set(++last, { done, url, name });
    worker.postMessage({ id: last, url, name });
  });
}
