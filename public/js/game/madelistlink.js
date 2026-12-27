// Asks for a model of a map of our own from its packed list (madelistworker.js). Null where there is no list, no worker or
// no unpacking in the browser: then the model's file is read as before.
const waiting = new Map();
let worker = null,
  last = 0;
const stop = () => {
  worker = false;
  for (const done of waiting.values()) done(null);
  waiting.clear();
};
export function listedModel(url, name) {
  if (worker === null) {
    if (typeof Worker === 'undefined' || typeof DecompressionStream === 'undefined') worker = false;
    else
      try {
        worker = new Worker(new URL('./madelistworker.js', import.meta.url), { type: 'module' });
        worker.onmessage = ({ data }) => {
          if (data.error) console.warn('packed model', data.error);
          waiting.get(data.id)?.(data.buf || null);
          waiting.delete(data.id);
        };
        worker.onerror = stop;
      } catch {
        worker = false;
      }
  }
  if (!worker) return Promise.resolve(null);
  return new Promise(done => {
    waiting.set(++last, done);
    worker.postMessage({ id: last, url: new URL(url, location.href).href, name });
  });
}
