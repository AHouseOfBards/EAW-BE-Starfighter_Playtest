// The clouds over a land map (public/js/game/sfclouds.js): their shapes repeat without a seam, each kind of weather has its
// own, the shader and its twin for WebGPU have the same numbers, and nothing but what is drawn knows of them.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const js = fileURLToPath(new URL('../public/js/', import.meta.url)),
  read = f => readFileSync(js + f, 'utf8').replace(/\r\n/g, '\n');
const { drawClouds, squarestCorner } = await import('./cloud-sides.mjs');
const { cloudOf, cloudHighOf, SOLID } = await import('../public/js/game/sflandtexwork.js');

const { mips } = cloudOf({ n: 128, single: true }),
  [solid, cover] = mips,
  [high] = cloudHighOf({ n: 128 }).mips,
  { n: M, across, wide } = SOLID,
  cell = wide / across;
assert.equal(solid.data.length, wide * wide * 4);
for (const p of [cover, high]) assert.equal(p.data.length, 128 * 128 * 4);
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
for (const [name, p, c] of [['the cover', cover, 0], ['the streaks', high, 0], ['the ripples', high, 1], ['the veil', high, 2]]) {
  const at = (x, y) => p.data[(y * 128 + x) * 4 + c],
    inside = step(i => Math.max(...[20, 63, 100].map(x => Math.abs(at(x, i) - at(x + 1, i))))),
    round = step(i => Math.abs(at(0, i) - at(127, i)));
  assert.ok(round <= inside * 2 + 24, `${name}: a seam, ${round} beside ${inside}`);
}
console.log('ok: the shapes repeat without a seam');

// (single clouds: small and large ones, feet at many heights, flat ones and tall ones, and open sky between)
{
  const n = 256,
    d = cloudOf({ n, much: 0.4, single: true }).mips[1].data,
    seen = new Uint8Array(n * n),
    all = [];
  for (let s = 0; s < n * n; s++) {
    if (seen[s] || d[s * 4] < 20) continue;
    const c = { size: 0, foot: 0, top: 0 },
      todo = [s];
    seen[s] = 1;
    while (todo.length) {
      const i = todo.pop(),
        x = i % n,
        y = (i / n) | 0;
      c.size++;
      c.foot += d[i * 4 + 1];
      c.top = Math.max(c.top, d[i * 4 + 2]);
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const k = ((y + b + n) % n) * n + ((x + a + n) % n);
        if (!seen[k] && d[k * 4] >= 20) seen[(todo.push(k), k)] = 1;
      }
    }
    if (c.size > 3) all.push({ size: Math.sqrt(c.size), foot: c.foot / c.size / 255, top: c.top / 255 });
  }
  const by = k => all.map(c => c[k]).sort((a, b) => a - b),
    spread = k => [by(k)[Math.floor(all.length * 0.05)], by(k)[Math.floor(all.length * 0.95)]];
  assert.ok(all.length > 25, `only ${all.length} clouds`);
  const [little, large] = spread('size'),
    [low, up] = spread('foot'),
    [flat] = spread('top'),
    tall = by('top').pop();
  assert.ok(large / little >= 6, `clouds of one size: ${little} to ${large}`);
  assert.ok(up - low > 0.5, `their feet lie on one level: ${low} to ${up}`);
  assert.ok(tall - flat > 0.5, `all are as tall: ${flat} to ${tall}`);
  const open = Array.from({ length: n * n }, (_, i) => d[i * 4]).filter(v => v < 8).length / (n * n);
  assert.ok(open > 0.45 && open < 0.85, `open sky: ${open}`);
  console.log('ok: clouds of many sizes, at many heights, with open sky between');
}

const R = read('game/sfcloudrule.js'),
  A = read('game/sfclouds.js'),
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
for (const k of ['smoothstep(0.03, 0.24 + 0.22 * smoothstep(3500.0, 8000.0, t), h)', '1.05 * h + 0.4 * (0.3 - d) + 2.0 * (0.52 - vast)', '0.55 * smoothstep(0.0, 0.6, h)', '0.28 * smoothstep(-0.1, 0.8, h)', '1.6 * wide'])
  for (const s of [A, B]) assert.ok(s.includes(k), `only one of the two shaders has ${k}`);
{
  // (WebGL does not multiply a float by a whole number: as the text stands once its numbers are in)
  const march = new Function('TILE', 'FREE', 'MEAN', part(A, 'const MARCH = `', '`;') + '`; return MARCH;')(21000, 2000, '0.494');
  assert.doesNotMatch(march, /[*/] \d+(?![\d.e])/, 'the clouds would not run in WebGL');
}
console.log('ok: both shaders have the same numbers');

const kinds = [...part(R, 'const KINDS = {', '\n};').matchAll(/^ {2}(\w+): \{ form: (\d)/gm)].map(m => m[1]);
assert.deepEqual(kinds, ['fair', 'rain', 'snow', 'sand']);
const by = readdirSync(js + 'game').filter(f => /\.js$/.test(f) && /from '\.\/sfclouds\.js'/.test(read('game/' + f)));
assert.deepEqual(by.sort(), ['sffarwoods.js', 'sflandplant.js', 'sflandtufts.js', 'sflandview.js'], 'something that is not only drawn knows of their pictures');
// beside a cloud, as far as its heaps are pushed out, the heights have no steps: a heap would end at an upright cut
{
  const n = 1024,
    d = cloudOf({ n, much: 0.5, single: true }).mips[1].data;
  let steep = 0,
    all = 0;
  for (let o = 0; o < n * (n - 1); o++) {
    const off = (d[o * 4 + 3] / 255) * 2000;
    if (off < 150 || off > 350 || o % n === n - 1) continue;
    all++;
    if (Math.abs(d[o * 4 + 1] - d[o * 4 + 5]) > 10 || Math.abs(d[o * 4 + 1] - d[(o + n) * 4 + 1]) > 10) steep++;
  }
  assert(all > 50000 && steep < all / 1000, `${steep} steps in ${all}`);
  console.log('ok: heights go evenly from one cloud to the next');
}
// where a low cloud and a high one are parted, neither ends at a straight line: seen from near by it had a box's bare sides
// (each run of dots at which the edge stays in one row of the picture, 320 units long and more, with thick cloud close behind it)
{
  const n = 1024;
  let straight = 0;
  for (const much of [0.3, 0.465786256, 0.6, 0.75]) {
    const d = cloudOf({ n, much, single: true }).mips[1].data;
    for (const turn of [false, true])
      for (const way of [1, -1])
        for (let u = 0; u < n; u++)
          for (let v = 0, long = 0; v <= n; v++) {
            const at = k => (turn ? d[(((u + way * k) & (n - 1)) * n + v) * 4] : d[(v * n + ((u + way * k) & (n - 1))) * 4]);
            if (v < n && at(0) < 20 && at(1) >= 20 && at(6) > 60) long++;
            else {
              if (long >= 16) straight++;
              long = 0;
            }
          }
  }
  assert.ok(straight < 130, `${straight} straight edges on the map of the clouds`);
  console.log('ok: no cloud is cut off along a straight line');
}
// and none stands like a box, an upright side on a flat foot: a cloud of the battle over Endor with seed 7, from where it did
{
  const { mips } = cloudOf({ n: 1024, much: 0.52 * (0.7 + 0.6 * ((7 * 0.618034) % 1)), single: true }),
    block = { side: SOLID.n, across: SOLID.across, wide: SOLID.wide, data: mips[0].data },
    // (what each shader does about it, read from its text)
    [ours, twin] = [A, B].map(s => ({
      heights: [575.7, 1450, 130, 2250],
      isHome: /foot \+= \(m\.g - o\.g\) \* (D\.)?own\.y; tall = (D\.)?own\.z \+ o\.b/.test(s),
      lift: +(/foot -= ([\d.]+) \* min\(tall, 900\.0\) \* \(1\.0 - smoothstep\(0\.1, 0\.9, c\)\)/.exec(s)?.[1] || 0),
      narrow: +(/push = most \* \([\d.]+ \+ ([\d.]+) \* smoothstep\(0\.0, 0\.45, foot \/ tall\)\)/.exec(s)?.[1] || 0)
    })),
    square = how => squarestCorner(drawClouds(block, mips[1].data, how, { eye: [16001.85, 10168.27, 1330], way: 1.2, rows: [284, 404], columns: [1164, 1324] }, 1720), 32);
  assert.deepEqual(ours, twin, 'the two shaders make other clouds');
  assert.ok(square({ ...ours, isHome: false, lift: 0, narrow: 0 }) > 0.7, 'the box is not found');
  const now = square(ours);
  assert.ok(now < 0.5, `a cloud stands like a box: ${now.toFixed(2)}`);
  console.log('ok: no cloud stands like a box');
}
const over = new Function(part(R, 'const COVER', '\n\nconst part').replaceAll('export ', '') + '; return coverOver;')();
// from battle to battle a nearly clear sky, a well covered one and all between, the same for everyone in it
for (const land of ['FOREST', 'DESERT', 'URBAN', '']) {
  const shares = Array.from({ length: 400 }, (_, s) => over(land, (s * 2654435761) % 4294967296)).sort((a, b) => a - b);
  assert.ok(shares[0] < 0.05 && shares[399] > 0.95 && shares[399] <= 1.1, `${land}: ${shares[0]} to ${shares[399]}`);
  assert.equal(over(land, 12345.678), over(land, 12345.678));
}
const mid = land => over(land, 0.5 / 0.618034);
assert.ok(Math.abs(mid('FOREST') - 0.52) < 0.03 && mid('DESERT') < 0.25, 'the middle battle has the cloud its land should');
// a match without clouds: no picture made, no pass drawn
assert.match(part(A, 'get level() {', '}'), /this\.land\.noClouds \? null/);
assert.match(part(A, 'draw(r) {', 'const cam'), /if \(!on\) return/);
assert.match(part(A, '  make() {', 'Promise.all'), /if \(this\.land\.noClouds\) return/);
console.log('ok: each weather has its clouds, and only what is drawn knows of them');
