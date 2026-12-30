// The steam, sparks and falling water of a city's works (sflandvents.js): the same on every page, never more than allowed,
// and each kind goes the way it should.
import assert from 'node:assert';
import { blow, blowing } from '../public/js/game/sflandvents.js';

const take = (v, i, t, room) => {
  const out = [];
  const n = blow({ add: (...a) => out.push(a) }, v, i, t, [1, 1, 1], 1, room);
  assert.equal(n, out.length);
  return out;
};
for (const kind of ['steam', 'low', 'sparks', 'flame', 'water']) {
  let seen = 0,
    lo = Infinity,
    hi = -Infinity;
  for (let i = 0; i < 40; i++)
    for (let t = 0; t < 30; t += 0.37) {
      const a = take([100, 200, 50, kind], i, t);
      assert.deepEqual(a, take([100, 200, 50, kind], i, t), kind + ' is not the same twice');
      assert(take([100, 200, 50, kind], i, t, 3).length <= 3, kind + ' goes over its room');
      for (const p of a) {
        assert(p.slice(0, 8).every(Number.isFinite), kind + ' gives no number');
        assert(p[7] > 0 && p[7] <= 1 && p[3] > 0, kind + ' has a wrong size or strength');
        assert(Math.hypot(p[0] - 100, p[1] - 200) < 32, kind + ' strays');
        lo = Math.min(lo, p[2] - 50);
        hi = Math.max(hi, p[2] - 50);
      }
      seen += a.length;
    }
  assert(seen > 100, kind + ' is never seen');
  if (kind === 'water') assert(hi <= 0 && lo < -60, 'water does not fall');
  else if (kind !== 'sparks') assert(lo >= 0 && hi > 5, kind + ' does not rise');
  console.log(kind, seen, 'puffs, from', lo.toFixed(1), 'to', hi.toFixed(1));
}
// (works blow in bursts, not all at once)
let on = 0;
for (let i = 0; i < 200; i++) on += blowing({ rest: 0.45 }, i, 100) > 0;
assert(on > 70 && on < 150, on + ' of 200 blow at once');
assert.equal(take([0, 0, 0, 'nothing'], 0, 1).length, 0);
console.log('test-sf-land-vents ok');
