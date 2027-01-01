// The people on a land map of our own (public/js/game/sflandfolk.js): in the same place on every page at the same time of the
// battle, never faster than a walk nor turned at once, on their feet, and gone from afar without a jump. Needs no game files.
import assert from 'node:assert/strict';
import { KINDS, PEOPLE, folkOf, placeOf, pose } from '../public/js/game/sflandfolk.js';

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
  m = new Float32Array(folk.length * 16),
  tint = new Float32Array(folk.length * 4);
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
// their feet on the ground, upright, as tall as they are, and flat on the ground when they have sunk away
for (const f of folk)
  for (let t = 0; t < 60; t += 0.7)
    for (const size of [1, 0.5, 0]) {
      pose(f, t, size, m, tint, 0);
      const o = placeOf(f, t, {}),
        at = z => [0, 1, 2].map(i => m[8 + i] * z + m[12 + i]),
        [foot, head] = [at(0), at(3)];
      assert.ok(Math.hypot(foot[0] - o.x, foot[1] - o.y) < 0.01, 'one stands beside its place');
      assert.ok(foot[2] - f.z > -0.001 && foot[2] - f.z < 0.06 * size + 0.001, `one stands ${(foot[2] - f.z).toFixed(2)} off the ground`);
      assert.ok(Math.hypot(head[0] - o.x, head[1] - o.y) < 0.15, 'one leans over');
      assert.ok(Math.abs(head[2] - foot[2] - 3 * f.tall * size) < 0.02, 'one is not as tall as it is');
      assert.ok(m[0] * Math.cos(o.a) + m[1] * Math.sin(o.a) > 0.9 * f.tall, 'one does not look where it goes');
    }
// all figures in use, neighbours unlike, droids few
const many = folkOf({ stand: Array.from({ length: 3000 }, (_, i) => [i, 0, 0, 0]), walk: [] }),
  droids = many.filter(f => f.droid).length / many.length;
assert.equal(new Set(many.map(f => f.kind)).size, KINDS.length, 'a figure that nobody has');
assert.ok(droids > 0.05 && droids < 0.14, `${(droids * 100).toFixed(0)}% droids`);
assert.ok(
  many.every((f, i) => !i || f.kind >= PEOPLE || f.kind !== many[i - 1].kind),
  'two neighbours look the same'
);
console.log('ok, people walk, stand and vanish as they should');
