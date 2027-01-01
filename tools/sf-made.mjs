// The files of our own land maps (public/SFMAPS, sfremake.js; public/coruscant, sflandmade.js) for the tools that read the game's with megfetch.mjs: without
// this they get the game's old map in a remake's place, and say nothing of it. Call `withMade()` after installMegFetch.
// A file that does not lie there by itself is taken from the map's packed list (its pictures then plain: no picture can be
// unpacked here).
import fs from 'node:fs';
import path from 'node:path';
import { tableOf, writeFile } from '../public/js/game/madelist.js';

const ROOT = path.join(import.meta.dirname, '../public/');

export function withMade() {
  const game = globalThis.fetch,
    lists = new Map();
  const listed = map => {
    if (!lists.has(map)) {
      const file = path.join(ROOT, map === 'coruscant' ? 'coruscant/SF_CO_LIST.BIN' : map + '/LIST.BIN'),
        bytes = fs.existsSync(file) ? new Uint8Array(fs.readFileSync(file)) : null;
      lists.set(map, bytes && { bytes, table: tableOf(bytes) });
    }
    return lists.get(map);
  };
  globalThis.fetch = async (input, init) => {
    const m = /(?:(SFMAPS\/[^/?]+)|(coruscant)(?=\/SF_CO_))\/([^?]*)/i.exec(decodeURIComponent(String(input?.url || input)));
    if (!m) return game(input, init);
    const [map, name] = [m[1]?.toUpperCase() || 'coruscant', m[3].toUpperCase()],
      file = path.join(ROOT, map, name),
      list = !fs.existsSync(file) && listed(map),
      made = list ? await writeFile(list.bytes, list.table, name) : null;
    return made ? new Response(made) : fs.existsSync(file) ? new Response(fs.readFileSync(file)) : new Response(null, { status: 404 });
  };
}
