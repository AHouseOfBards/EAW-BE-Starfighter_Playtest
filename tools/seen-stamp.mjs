// Marks the list of what can be seen of Coruscant's city (public/js/game/sflandseen.js) with the city it was made from, so that
// tools/test-sf-land-seen.mjs knows when it is older than the city: 'MADE' and the sha1 of the city's two files, behind all else.
//   node tools/seen-stamp.mjs <the list as made> <where it goes>
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { gunzipSync, gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';

const CITY = ['SF_CO_CORUSCANT.TED', 'SF_CO_LIST.BIN'].map(f => fileURLToPath(new URL('../public/coruscant/' + f, import.meta.url)));
export const cityStamp = () => {
  const h = createHash('sha1');
  for (const f of CITY) h.update(fs.readFileSync(f));
  return Buffer.concat([Buffer.from('MADE'), h.digest()]);
};
// The stamp a list has, or null.
export const stampOf = packed => {
  const b = gunzipSync(packed).subarray(-24);
  return b.subarray(0, 4).toString('latin1') === 'MADE' ? b : null;
};

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [from, to] = process.argv.slice(2),
    packed = fs.readFileSync(from),
    list = gunzipSync(packed);
  fs.writeFileSync(to, gzipSync(Buffer.concat([stampOf(packed) ? list.subarray(0, -24) : list, cityStamp()]), { level: 9 }));
}
