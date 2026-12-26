// The clouds over a land map (public/js/game/sfclouds.js): their shapes repeat without a seam, each kind of weather has its
// own, the shader and its twin for WebGPU have the same numbers, and nothing but what is drawn knows of them.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const js = fileURLToPath(new URL('../public/js/', import.meta.url)),
  read = f => readFileSync(js + f, 'utf8').replace(/\r\n/g, '\n');
const { cloudOf, SOLID } = await import('../public/js/game/sflandtexwork.js');

const { mips } = cloudOf({ n: 128 }),
  [solid, cover] = mips,
  { n: M, across, wide } = SOLID,
  cell = wide / across;
assert.equal(solid.data.length, wide * wide * 4);
assert.equal(cover.data.length, 128 * 128);
// (each slice has a rim of its other side's dots, and the next slice with it)
const dot = (z, x, y, c) => solid.data[((Math.floor(z / across) * cell + y) * wide + (z % across) * cell + x) * 4 + c];
for (let z = 0; z < M; z += 7)
  for (let k = 0; k < cell; k += 5) {
    assert.equal(dot(z, 0, k, 0), dot(z, M, k, 0), 'a slice has a seam across');
    assert.equal(dot(z, k, 0, 1), dot(z, k, M, 1), 'a slice has a seam along');
    assert.equal(dot(z, k, 9, 2), dot((z + 1) % M, k, 9, 0), 'a slice does not know the next one');
  }
const step = f => {
  let most = 0;
  for (let i = 0; i < 128; i++) most = Math.max(most, f(i));
  return most;
};
const inside = step(i => Math.abs(cover.data[i * 128 + 63] - cover.data[i * 128 + 64])),
  round = step(i => Math.abs(cover.data[i * 128] - cover.data[i * 128 + 127]));
assert.ok(round <= inside * 2 + 24, `the cover has a seam: ${round} beside ${inside}`);
console.log('ok: the shapes repeat without a seam');

const A = read('game/sfclouds.js'),
  B = read('gpu/programs-sf.js'),
  part = (s, from, to) => {
    const i = s.indexOf(from);
    assert.ok(i >= 0, `no ${from}`);
    return s.slice(i, s.indexOf(to, i));
  },
  numbers = s =>
    s
      .replace(/\/\/.*$/gm, '')
      .replace(/vec\d\w?|textureSampleLevel|texture2D|[a-zA-Z_]\w*/g, ' ')
      .match(/\d+(\.\d+)?/g)
      .map(Number)
      .filter(v => v !== 0)
      .sort((a, b) => a - b);
assert.deepEqual(numbers(part(A, 'float cloud(vec3 p', '\n  float odd')), numbers(part(B, 'fn cloud(p: vec3f', '\nfn odd')), 'the two shaders make other clouds');
for (const k of ['smoothstep(0.03, 0.24 + 0.22 * smoothstep(3500.0, 8000.0, t), h)', '1.6 * h + 0.5 * (0.3 - d)', '0.55 * smoothstep(0.0, 0.6, h)', '0.28 * smoothstep(-0.1, 0.8, h)', '1.6 * wide'])
  for (const s of [A, B]) assert.ok(s.includes(k), `only one of the two shaders has ${k}`);
console.log('ok: both shaders have the same numbers');

const kinds = [...part(A, 'const KINDS = {', '\n};').matchAll(/^ {2}(\w+): \{ form: (\d)/gm)].map(m => m[1]);
assert.deepEqual(kinds, ['fair', 'rain', 'snow', 'sand']);
const by = readdirSync(js + 'game').filter(f => /\.js$/.test(f) && /from '\.\/sfclouds\.js'/.test(read('game/' + f)));
assert.deepEqual(by.sort(), ['sflandplant.js', 'sflandtufts.js', 'sflandview.js'], 'something that is not only drawn knows of the clouds');
const over = new Function(part(A, 'const COVER', '\nexport const TILE').replace('export ', '') + '; return coverOver;')();
const shares = Array.from({ length: 200 }, (_, s) => over('FOREST', s * 7919) / over('FOREST', 0));
// (seed 0 has the least there is: 0.7 of the kind's share, and the most is 1.3)
assert.ok(Math.min(...shares) >= 1 && Math.max(...shares) <= 1.3 / 0.7 + 1e-9 && Math.max(...shares) > 1.7, 'a battle has more or less cloud than its land should');
console.log('ok: each weather has its clouds, and only what is drawn knows of them');
