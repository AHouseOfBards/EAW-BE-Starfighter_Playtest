// The crowns of leaves a land map's trees get (plantcrown.js, plantsprig.js), without the game: they stay in the room the
// tree's own leaves take up, hang together, know their light, and are the same every time.
import assert from 'node:assert/strict';
import { crownsOf, lightAt, trunksOf } from '../public/js/game/plantcrown.js';
import { colorsOf, sprigsOf } from '../public/js/game/plantsprig.js';

// ---- a tree of crossed sheets of leaves, as the game has them, with a trunk; and three of them in one model
const tree = (x, y) => {
    const points = [];
    for (let k = 0; k < 4; k++)
      for (let i = -10; i <= 10; i++)
        for (let j = 0; j <= 10; j++) {
          const a = (k * Math.PI) / 4,
            r = i * 2,
            z = 20 + j * 2.4;
          if (Math.hypot(r / 20, (z - 32) / 12) > 1) continue;
          points.push(x + r * Math.cos(a), y + r * Math.sin(a), z, 1);
        }
    return points;
  },
  trunk = (x, y) => [x - 1, y, 0, x, y, 36, x + 1, y, 0, x, y, 36],
  one = crownsOf(tree(0, 0), trunk(0, 0)),
  three = crownsOf([...tree(0, 0), ...tree(70, 0), ...tree(20, 60)], [...trunk(0, 0), ...trunk(70, 0), ...trunk(20, 60)]);

assert.equal(one.position.length, one.count * 12);
assert.ok(one.count > 120 && one.count < 700, `${one.count} sprigs`);
let far = 0,
  low = Infinity,
  high = -Infinity;
for (let i = 0; i < one.count * 4; i++) {
  const [x, y, z] = one.position.subarray(i * 3, i * 3 + 3);
  far = Math.max(far, Math.hypot(x, y));
  low = Math.min(low, z);
  high = Math.max(high, z);
  assert.ok(Math.abs(Math.hypot(...one.normal.subarray(i * 3, i * 3 + 3)) - 1) < 1e-4, 'its normals are of length 1');
}
assert.ok(far < 33 && low > 10 && high < 56, `it stays about where the leaves were: ${[far, low, high]}`);
assert.ok(one.index.every(i => i < one.count * 4));
assert.deepEqual(crownsOf(tree(0, 0), trunk(0, 0)).position, one.position, 'the same every time');
console.log('ok: a crown fills the room of its own leaves');

assert.equal(trunksOf([...trunk(0, 0), ...trunk(70, 0), ...trunk(20, 60)]).length, 3);
assert.ok(three.count > one.count * 2.4, 'each tree of a clump has a crown');
const first = Math.floor(three.count * 0.1);
for (const [x, y] of [
  [0, 0],
  [70, 0],
  [20, 60]
]) {
  let n = 0;
  for (let i = 0; i < first; i++) n += Math.hypot(three.middle[i * 12] - x, three.middle[i * 12 + 1] - y) < 26;
  assert.ok(n > first * 0.2, 'any first part of a clump has all its trees');
}
console.log('ok: a clump of trees in one model has a crown for each');

// ---- light: more at its top than at its foot, more from outside than through it
const lobes = [
    { x: 0, y: 0, z: 0, r: 10 },
    { x: 12, y: 0, z: 0, r: 10 }
  ],
  out = lightAt(lobes, -9, 0, 0, lobes[0]),
  between = lightAt(lobes, 6, 0, 0, lobes[0]);
assert.ok(out[3] > between[3] * 1.3 && out[0] < -0.2, 'light comes from the open side');
for (const v of [...one.light]) assert.ok(Number.isFinite(v));
for (const l of one.limbs) assert.ok(l.wide > 0 && l.from.every(Number.isFinite));
console.log('ok: each sprig knows which way the light comes through');

// ---- its picture
const px = new Uint8Array(64 * 4).map((_, i) => [30, 50, 18, 255][i % 4]),
  colors = colorsOf(px),
  n = 256,
  made = sprigsOf({ n, colors });
assert.ok(colors.every((c, i) => c[1] > c[0] && c[0] > c[2] && (!i || c[1] > colors[i - 1][1])), 'the colors of its own leaves, dark to light');
for (let part = 0; part < 4; part++) {
  let full = 0;
  for (let y = 0; y < n / 2; y++) for (let x = 0; x < n / 2; x++) full += made[((y + (part >> 1) * (n / 2)) * n + x + (part & 1) * (n / 2)) * 4 + 3] > 0;
  const share = full / (n * n * 0.25);
  assert.ok(share > 0.2 && share < 0.65, `sprig ${part} covers ${share.toFixed(2)}`);
}
for (let i = 0; i < n; i++) assert.equal(made[i * 4 + 3], 0, 'none is cut off by its edge');
assert.equal(colorsOf(new Uint8Array(0)).length, 5);
console.log('land crowns ok');
