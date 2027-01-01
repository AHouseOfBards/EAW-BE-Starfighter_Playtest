// The pictures of a map of our own in its packed list (public/js/game/madelistpic.js): what a browser unpacks becomes a file
// the game's readers take, with every smaller copy, a cut-out edge as it was and relief whose third way is right again; one it
// cannot unpack is a plain picture, and nothing fails. Needs no game files and no browser (whose unpacking is played here).
import assert from 'node:assert/strict';
import { deflateSync } from 'node:zlib';
import { isPicture, pictureFile } from '../public/js/game/madelistpic.js';
import { tableOf, writeFile } from '../public/js/game/madelist.js';
import { parseDDS } from '../public/js/dds.js';
import { decodeDXT } from '../public/js/ddsdecode.js';

const N = 64,
  u32 = v => Buffer.from(new Uint32Array([v]).buffer),
  dots = f => {
    const p = new Uint8ClampedArray(N * N * 4);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) p.set(f(x, y), (y * N + x) * 4);
    return p;
  },
  block = (kind, mean, a, b = []) => new Uint8Array(Buffer.concat([Buffer.from('SFWP'), u32(kind), u32(N), Buffer.from([...mean, 0]), u32(a.length), u32(b.length), Buffer.from(a), Buffer.from(b)]));
// a browser that knows two pictures, by their first byte
const known = new Map();
globalThis.createImageBitmap = async blob => {
  const k = new Uint8Array(await blob.arrayBuffer())[0];
  if (!known.has(k)) throw new Error('no picture');
  const [width, height, data] = known.get(k);
  return { width, height, data, close() {} };
};
globalThis.OffscreenCanvas = class {
  getContext() {
    return { drawImage: im => (this.im = im), getImageData: () => ({ data: new Uint8ClampedArray(this.im.data) }) };
  }
};
const top = file => {
  const d = parseDDS(file.buffer),
    [m] = d.mipmaps;
  return { ...d, px: decodeDXT(m.data, m.width, m.height, file[87] - 48) };
};

const [ax, ay] = [0.4, -0.3],
  round = v => Math.round(127.5 + 127.5 * v);
known.set(1, [N, N, dots((x, y) => [120 + (x & 31), 90, 40, 255])]);
known.set(2, [N, N, dots((x, y) => (x + y < N ? [255, 255, 255, 255] : [0, 0, 0, 255]))]);
const low = new Uint8ClampedArray(N * N * 8);
low.fill(round(ax), 0, N * N * 4);
low.fill(round(ay), N * N * 4);
known.set(3, [N, N * 2, low]);

const colour = await pictureFile('A', block(0, [135, 90, 40], [1])),
  c = top(colour);
assert.equal(String.fromCharCode(...colour.subarray(84, 88)), 'DXT1');
assert.equal(c.mipmaps.length, 7, 'every smaller copy');
assert.equal(colour.length, 128 + c.mipmaps.reduce((s, m) => s + m.data.length, 0));
for (let i = 0; i < c.px.length; i += 4) assert.ok(Math.abs(c.px[i] - 120 - ((i / 4) & 31)) < 9 && Math.abs(c.px[i + 1] - 90) < 6 && c.px[i + 3] === 255, 'the colours it had');

const leaf = top(await pictureFile('B', block(1, [135, 90, 40], [1], [2])));
for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) assert.equal(leaf.px[(y * N + x) * 4 + 3], x + y < N ? 255 : 0, 'its edge is cut as it was');

const relief = top(await pictureFile('C', block(2, [0, 0, 0], [3])));
assert.ok([ax, ay, Math.sqrt(1 - ax * ax - ay * ay)].every((v, k) => Math.abs(relief.px[k] - round(v)) < 6), 'relief leans as it did: ' + relief.px.slice(0, 3));

// what cannot be opened, or comes back in other colours than it was made of
const quiet = console.warn;
let told = 0;
console.warn = () => told++;
for (const [kind, mean, first, look] of [
  [0, [80, 60, 40], 9, [80, 60, 40, 255]],
  [0, [10, 200, 10], 1, [10, 200, 10, 255]],
  [2, [0, 0, 0], 9, [128, 128, 255, 255]],
  [1, [80, 60, 40], 9, [80, 60, 40, 0]]
]) {
  const p = top(await pictureFile('D', block(kind, mean, [first], [first])));
  look.forEach((v, k) => assert.ok(Math.abs(p.px[k] - v) < 6, `plain: ${[...p.px.slice(0, 4)]}, not ${look}`));
}
console.warn = quiet;
assert.equal(told, 4, 'and it is said each time');

// out of a list, beside a file that is none
const files = { 'A.DDS': block(0, [135, 90, 40], [1]), 'B.JSON': Buffer.from('{}') },
  packed = Object.values(files).map(f => deflateSync(f)),
  head = 8 + Object.keys(files).reduce((s, n) => s + 12 + n.length, 0),
  list = new Uint8Array(Buffer.concat([u32(0x324d4653), u32(2), ...Object.keys(files).flatMap((n, i) => [u32(n.length), Buffer.from(n), u32(head + (i ? packed[0].length : 0)), u32(packed[i].length)]), ...packed]));
assert.ok(isPicture(files['A.DDS']) && !isPicture(files['B.JSON']));
assert.deepEqual(Buffer.from(await writeFile(list, tableOf(list), 'A.DDS')), Buffer.from(colour));
assert.equal(Buffer.from(await writeFile(list, tableOf(list), 'B.JSON')).toString(), '{}');
console.log('ok, a packed picture is a picture of the game, or a plain one');
