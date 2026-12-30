// The large files of our own land maps, in the browser: each is asked for by its content (sfpacklist.js), and the service
// worker (sw.js, serveKept) keeps it under that. So it comes down once, and again only when that map has changed, however
// often the site does. Without a service worker they are ordinary files of the site; the desktop app has them.
import { BUILD } from '../build.js';
import { inApp } from '../platform.js';
import { PACKS } from './sfpacklist.js';

// (a build under work has maps that change under the same list)
const listed = path => (BUILD === 'dev' || inApp() ? null : PACKS[path]);
// What to add to the address of the file at `path`, from the site's root: '' for a file that is not one of these.
export const packQuery = path => (listed(path) ? '?sha=' + listed(path)[0] : '');

const place = () => new URL('.', document.baseURI),
  address = path => new URL(path + packQuery(path), place()).href,
  STORE = () => 'swr-kept-' + place().pathname + '|',
  storeOf = path => STORE() + path + '@' + listed(path)[0],
  kept = path =>
    listed(path) && globalThis.caches
      ? caches.match(address(path), { cacheName: storeOf(path) }).then(Boolean, () => false)
      : Promise.resolve(false);

// How many bytes of the files `paths` (a beta map's `at`) are still to be downloaded: 0 when all are here.
export async function bytesToCome(paths) {
  if (inApp()) return 0;
  const here = await Promise.all(paths.map(kept));
  return paths.reduce((n, p, i) => n + (here[i] ? 0 : PACKS[p]?.[1] || 0), 0);
}

// Quiet loading, while a player looks for a map to fly: one file after another, the map looked at first, and of the others no
// more than this in one visit.
const OTHERS = 60e6;
let wanted = [],
  loading = null,
  others = 0;
// (a phone's browser may not say what its line is)
const freeLine = () => {
  const c = navigator.connection;
  if (!c) return !matchMedia('(pointer: coarse)').matches;
  return !c.saveData && c.type !== 'cellular' && !/[23]g/.test(c.effectiveType || '');
};

// Loads the files of `maps` (each with its `at`) that are not here yet, `first` before the others.
export function loadQuietly(maps, first = null) {
  if (BUILD === 'dev' || inApp() || !globalThis.caches || !navigator.serviceWorker?.controller || !freeLine()) return;
  wanted = [...maps].sort((a, b) => (b === first) - (a === first)).map(m => ({ at: m.at, first: m === first }));
  loading ||= load().finally(() => (loading = null));
}
async function load() {
  for (const k of await caches.keys())
    if (k.startsWith(STORE()) && !Object.keys(PACKS).some(p => k.startsWith(STORE() + p + '@'))) await caches.delete(k);
  for (let m; (m = wanted.shift()); ) {
    const size = await bytesToCome(m.at);
    if (!size || (!m.first && others + size > OTHERS)) continue;
    if (!m.first) others += size;
    for (const path of m.at) {
      if (!listed(path) || (await kept(path))) continue;
      const stop = (now.stop = new AbortController());
      now.path = path;
      try {
        const r = await fetch(address(path), { signal: stop.signal, priority: 'low', headers: { 'x-quiet': '1' } }),
          from = r.body.getReader();
        while (!(await from.read()).done);
      } catch {
        return;
      } finally {
        now.path = null;
      }
    }
  }
}
const now = { path: null, stop: null };

// A battle starts to load: no more of it, but for what that battle needs itself (`paths`), which goes on.
export function stopQuietly(paths = []) {
  wanted = [];
  if (!now.path || paths.includes(now.path)) return;
  now.stop.abort();
  navigator.serviceWorker?.controller?.postMessage({ stopQuiet: address(now.path) });
}
