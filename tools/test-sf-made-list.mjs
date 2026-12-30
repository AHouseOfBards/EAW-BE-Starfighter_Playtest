// A map of our own as one packed list (tools/coruscant/pack.mjs, public/js/game/madelist.js): a model written from it is the
// model it was made of, corner for corner on the list's steps. Needs no game files.
import assert from 'node:assert/strict';
import { inflateRawSync } from 'node:zlib';
import { Shape, aloOf } from './coruscant/shape.mjs';
import { figure } from './coruscant/folk.mjs';
import { dds } from './coruscant/dds.mjs';
import { listOf, packed } from './coruscant/pack.mjs';
import { modelOf, tableOf, writeFile } from '../public/js/game/madelist.js';
import { parseALO } from '../public/js/alo.js';

const block = new Shape('block');
for (let k = 0; k < 40; k++) block.box(k * 21.3, -7 + k / 3, 0, k * 21.3 + 12.7, 9.1, 30 + k * 1.7, { front: 'plate' });
block.turned(
  -60,
  20,
  [
    [0, 20],
    [40, 14.3],
    [55, 2]
  ],
  11,
  'edge'
);
const models = { 'A.ALO': aloOf(figure()), 'B.ALO': aloOf(block), 'C.ALO': aloOf(new Shape('empty')) },
  list = listOf(models),
  table = tableOf(list);
assert.deepEqual([...table.keys()], Object.keys(models));
for (const [name, file] of Object.entries(models)) {
  const [at, long] = table.get(name),
    made = Buffer.from(modelOf(inflateRawSync(list.subarray(at, at + long))));
  assert.equal(made.length, file.length, name + ': another length');
  assert.ok(
    made.equals(Buffer.from(await writeFile(new Uint8Array(list), table, name))),
    name + ': the browser unpacks it to something else'
  );
  const [a, b] = [made, file].map(x => parseALO(new Uint8Array(x).buffer));
  a.meshes.forEach((m, k) =>
    m.subs.forEach((q, j) => {
      const [g, h] = [q.geometry, b.meshes[k].subs[j].geometry];
      assert.deepEqual(g.indices, h.indices);
      for (const [stream, far] of [
        ['pos', 1 / 128],
        ['nrm', 0.09],
        ['uv', 1 / 16384]
      ]) {
        const [x, y] = [g.vertices[stream], h.vertices[stream]];
        assert.ok(x?.length, `${name}: no ${stream}`);
        for (let i = 0; i < x.length; i++) assert.ok(Math.abs(x[i] - y[i]) <= far + 1e-6, `${name}: ${stream} ${x[i]}, was ${y[i]}`);
      }
      for (const x of g.vertices.pos) assert.equal(x * 64, Math.round(x * 64), 'a place between two steps');
    })
  );
}
assert.ok(listOf(models).equals(list), 'the same models packed twice make two lists');
assert.equal(await writeFile(new Uint8Array(list), table, 'NONE.ALO'), null);
const words = Buffer.from('{"any":"file"}'),
  mixed = new Uint8Array(listOf({ ...models, 'WORDS.JSON': words }));
assert.ok(words.equals(await writeFile(mixed, tableOf(mixed), 'WORDS.JSON')), 'a file that is no model stays as it is');
// Colours over 1 (lamps) come back as they were; so does a picture, to its last byte.
const lamp = new Shape('lamp');
lamp.parts.bsign.v.push(
  ...[
    [0, 0],
    [0, 4],
    [4, 4],
    [4, 0]
  ].map(([x, z]) => [
    [x, 0, z],
    [0, -1, 0],
    [x / 8, z / 8],
    [1, 0, 0],
    [0, 0, -1],
    [2.3, 0.45, 0, 2]
  ])
);
lamp.parts.bsign.idx.push(0, 1, 2, 0, 2, 3);
const tones = parseALO(new Uint8Array(modelOf(packed(aloOf(lamp)))).buffer).meshes[0].subs[0].geometry.vertices.col;
[2.3, 0.45, 0, 2].forEach((x, k) => assert.ok(Math.abs(tones[k] - x) < 1 / 256, `a lamp's colour: ${tones[k]}, was ${x}`));
for (const deep of [false, true]) {
  const px = Uint8Array.from({ length: 64 * 64 * 4 }, (_, i) => (i * 37 + (i >> 8) * 11) & 255),
    picture = dds(px, 64, 64, deep),
    back = new Uint8Array(listOf({ 'P.DDS': picture }));
  assert.ok(picture.equals(Buffer.from(await writeFile(back, tableOf(back), 'P.DDS'))), 'a picture comes back whole');
}
console.log('ok, a packed map is the map');
