// The people on a land map of our own (public/js/game/sflandfolk.js): in the same place on every page at the same time of the
// battle, never faster than a walk nor turned at once, on their feet, and gone from afar without a jump. Needs no game files.
import assert from 'node:assert/strict';
import { PARTS, folkOf, placeOf, pose } from '../public/js/game/sflandfolk.js';

const places = {
    stand: [
      [0, 0, 0, 1],
      [4, 0, 5.6, 2],
      [90, 40, -158, 6]
    ],
    walk: [
      [[10, 10], [60, 30], 0],
      [[0, 40], [9, 40], -196],
      [[-50, 0], [-50, 118], 0]
    ]
  },
  [folk, other] = [folkOf(places), folkOf(places)],
  m = new Float32Array(folk.length * PARTS * 16),
  tint = new Float32Array(folk.length * PARTS * 4);
assert.deepEqual(folk, other, 'two pages have other people');
for (const f of folk) {
  let last = null,
    far = 0;
  for (let t = 100; t < 400; t += 1 / 30) {
    const o = placeOf(f, t, {});
    assert.equal(o.z, f.z);
    if (last) {
      const v = Math.hypot(o.x - last.x, o.y - last.y) * 30,
        turn = Math.abs(Math.atan2(Math.sin(o.a - last.a), Math.cos(o.a - last.a))) * 30;
      assert.ok(v < 3.4, `one goes ${v.toFixed(1)} units a second`);
      assert.ok(turn < 3, `one turns ${turn.toFixed(1)} a second`);
      assert.ok(v < 0.05 || Math.cos(o.a - Math.atan2(o.y - last.y, o.x - last.x)) > 0.99, 'one walks sideways or backwards');
      far = Math.max(far, Math.hypot(o.x - (f.p?.[0] ?? f.x), o.y - (f.p?.[1] ?? f.y)));
    }
    last = o;
  }
  assert.ok(f.p ? Math.abs(far - f.d) < 0.3 : far < 0.01, 'one does not go its whole way');
}
// their feet on the ground, no part of them far from the rest, and flat on it when they have sunk away
const corners = (k, to) => {
  for (const x of [-0.4, 0.4])
    for (const y of [-0.4, 0.4])
      for (const z of [0, 1])
        to([0, 1, 2].map(i => m[k * 16 + i] * x + m[k * 16 + 4 + i] * y + m[k * 16 + 8 + i] * z + m[k * 16 + 12 + i]));
};
for (const f of folk)
  for (let t = 0; t < 60; t += 0.7)
    for (const size of [1, 0.5, 0]) {
      const n = pose(f, t, size, m, tint, 0),
        o = placeOf(f, t, {});
      assert.ok(n >= 8 && n <= PARTS, 'more pieces than there is room for');
      let [lo, hi] = [Infinity, -Infinity];
      for (let k = 0; k < n; k++)
        corners(k, p => {
          lo = Math.min(lo, p[2]);
          hi = Math.max(hi, p[2]);
          assert.ok(Math.hypot(p[0] - o.x, p[1] - o.y) < 1.7, 'a part of one is away from it');
        });
      assert.ok(Math.abs(lo - f.z) < 0.3 * size + 0.01, `one stands ${(lo - f.z).toFixed(2)} off the ground`);
      assert.ok(Math.abs(hi - f.z - f.tall * size) < 0.25 * size + 0.01, 'one is not as tall as it is');
    }
console.log('ok, people walk, stand and vanish as they should');
