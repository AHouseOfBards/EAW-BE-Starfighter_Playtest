// The craft that wait on the landing places of a land map of our own (public/js/game/sflandberths.js): the same on every page,
// the usual shuttles of the running game and no hero's, on their deck and no larger than it. Needs no game files.
import assert from 'node:assert/strict';
import { berthsOf, craftOf, standOf } from '../public/js/game/sflandberths.js';

const company = craft => ({ str: tag => (tag === 'Company_Transport_Unit' ? craft : '') }),
  many = (craft, n) => Array.from({ length: n }, () => company(craft));
assert.deepEqual(
  craftOf([...many('Own_Ship', 2), ...many('Shuttle_B', 5), ...many('Shuttle_A', 9), ...many('', 20)]),
  ['Shuttle_A', 'Shuttle_B'],
  "a hero's own ship does not wait here"
);
assert.equal(craftOf('ABCDEFGH'.split('').flatMap(k => many(k, 6))).length, 5);
assert.deepEqual(craftOf([]), []);

const places = Array.from({ length: 200 }, (_, i) => [i * 100, 0, 12, 90, 30]),
  berths = berthsOf(places, 3);
assert.deepEqual(berths, berthsOf(places, 3), 'two pages have other craft');
assert(berths.length > 120 && berths.length < 170, `${berths.length} of 200 places are taken`);
for (const kind of [0, 1, 2]) assert(berths.filter(b => b.kind === kind).length > 20, 'every kind is seen');
assert.equal(berthsOf(places, 0).length, 0, 'a game without shuttles leaves them empty');

// lengthwise along the place, whichever side of the model is the longer one
for (const [w, d] of [
  [80, 50],
  [70, 110]
]) {
  const s = standOf({ min: { x: -10, y: -20, z: -39 }, max: { x: w - 10, y: d - 20, z: 50 } }, 30);
  assert(Math.abs(Math.max(w, d) * s.size - 30) < 1e-6);
  assert.equal(s.turn !== 0, d > w);
  assert.deepEqual([s.x, s.y, s.z], [w / 2 - 10, d / 2 - 20, -39], 'its feet are on the deck and its middle over the place');
}
console.log('waiting craft ok');
