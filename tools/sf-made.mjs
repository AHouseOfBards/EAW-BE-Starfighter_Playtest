// The files of our own land maps (public/SFMAPS, sfremake.js; public/coruscant, sflandmade.js) for the tools that read the game's with megfetch.mjs: without
// this they get the game's old map in a remake's place, and say nothing of it. Call `withMade()` after installMegFetch.
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.join(import.meta.dirname, '../public/');

export function withMade() {
  const game = globalThis.fetch;
  globalThis.fetch = async (input, init) => {
    const m = /(?:^|\/)(?:SFMAPS|coruscant(?=\/SF_CO_))\/([^?]*)/i.exec(decodeURIComponent(String(input?.url || input)));
    if (!m) return game(input, init);
    const file = path.join(ROOT, /SFMAPS/i.test(m[0]) ? 'SFMAPS' : 'coruscant', m[1].toUpperCase());
    return fs.existsSync(file) ? new Response(fs.readFileSync(file)) : new Response(null, { status: 404 });
  };
}
