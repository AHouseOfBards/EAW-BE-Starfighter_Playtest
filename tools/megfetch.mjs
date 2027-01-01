// Headless `fetch` shim backed by a `megfs.mjs` archive, supporting `api/find?q=` and HTTP `Range` requests
// (used by tools that load `.alo` / `.dds` / `.ted` / `.xml` assets directly from MEG archives and mod folders).

import { existsSync, readFileSync } from 'node:fs';

export function createMegFetch(archive) {
  return async (input, init) => {
    const p = String(input);
    // (the maps of our own, which are no game files)
    const own = /(?:^|\/)coruscant\/(SF_CO_[^/?]*)/.exec(p);
    if (own) {
      const at = new URL('../public/coruscant/' + own[1], import.meta.url);
      return existsSync(at) ? new Response(readFileSync(at)) : new Response(null, { status: 404 });
    }
    if (p.startsWith('api/find?q=')) {
      const re = new RegExp(decodeURIComponent(p.slice(11)), 'i');
      return new Response(JSON.stringify([...archive.index.keys()].filter(n => re.test(n))));
    }
    const key = archive.resolve(decodeURIComponent(p.replace(/^asset\//, '').split('?')[0]));
    const range = init?.headers instanceof Headers ? init.headers.get('range') : init?.headers?.Range || init?.headers?.range || '';
    const m = key && /^bytes=(\d+)-(\d*)$/.exec(range || '');
    if (m) {
      const total = archive.index.get(key).size;
      const start = +m[1];
      const end = m[2] ? Math.min(+m[2], total - 1) : total - 1;
      return start >= total
        ? new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${total}` } })
        : new Response(new Uint8Array(archive.readPart(key, start, end - start + 1)), {
            status: 206,
            headers: { 'Content-Range': `bytes ${start}-${end}/${total}` },
          });
    }
    const data = key && archive.read(key);
    return new Response(data ? new Uint8Array(data) : null, { status: data ? 200 : 404 });
  };
}

export function installMegFetch(archive) {
  globalThis.fetch = createMegFetch(archive);
  return globalThis.fetch;
}
