// Makes Coruscant's files: node tools/coruscant/make.mjs [folder]. Nothing is read: every shape and picture is made here.
import { mkdirSync, writeFileSync } from 'node:fs';
import { signs, walls } from './paint.mjs';
import { aloOf } from './shape.mjs';
import { models } from './layout.mjs';
import { dds } from './dds.mjs';
import { SKY, skyDome, skyPicture } from './sky.mjs';
import { mapFile } from './map.mjs';

const to = process.argv[2] || new URL('../../public/coruscant/', import.meta.url).pathname.replace(/^\/(\w:)/, '$1');
mkdirSync(to, { recursive: true });
let bytes = 0;
const put = (name, data) => {
  writeFileSync(`${to}/${name}`, data);
  bytes += data.length;
};
if (!process.env.SHAPES) {
  const w = walls(),
    s = signs();
  put('SF_CO_WALL.DDS', w.base);
  put('SF_CO_WALL_B.DDS', w.bump);
  put('SF_CO_WALL_S.DDS', w.spec);
  put('SF_CO_SIGN.DDS', s.base);
  for (const [time, name] of Object.entries(SKY)) put(name + '.DDS', skyPicture(time));
  put('SF_CO_NONE.DDS', dds(new Uint8Array(4 * 4 * 4), 4, 4, true)); // (no cloud over it: a clear picture)
}
for (const [name, shape] of Object.entries(models())) {
  put(name + '.ALO', aloOf(shape));
  console.log(name, shape.tris, 'triangles');
}
for (const [time, name] of Object.entries(SKY)) put(name + '.ALO', aloOf(skyDome(time === 'dusk' ? 'sky' : 'sky' + time)));
put('SF_CO_CORUSCANT.TED', mapFile());
console.log((bytes / 1e6).toFixed(1), 'MB in', to);
