// The flying traffic over a land map of our own (sflandtraffic.js): in the same place on every page at the same time of the
// battle, solid, and a lane that AI pilots keep out of. Needs no game files.
import assert from 'node:assert';
import { MADE } from '../public/js/game/sflandmade.js';
import { trafficOf } from '../public/js/game/sflandtraffic.js';

const lanes = [
    ...MADE['SF_CO_CORUSCANT.TED'].lanes,
    { along: 'y', at: 500, z: 200, from: -4000, to: 4000, way: -1, speed: 60, gap: 60 }
  ],
  [T, other] = [trafficOf(lanes), trafficOf(lanes)],
  n = { x: 0, y: 0, z: 0 };
// (one page has run from the start, the other joins late)
for (let t = 0; t < 900; t += 1.7) T.now = t;
other.now = T.now;
let met = 0;
for (const page of [T, other])
  for (const [q, l] of page.lanes.entries())
    l.cars.forEach((c, k) => {
      const p = page.place(l, k, page.now),
        x = l.along === 'x',
        to = (a, z) => (x ? [p, a, z] : [a, p, z]);
      assert.equal(p, T.place(T.lanes[q], k, T.now), 'one page has a speeder where another has none');
      assert.ok(p >= l.from && p <= l.to);
      const t = page.hit(...to(l.at - 60, l.z + c.up), ...to(l.at + 60, l.z + c.up), n);
      assert.ok(t > 0.3 && t < 0.5, 'flown through a speeder');
      assert.equal(x ? n.y : n.x, -1, 'its side faces the craft that meets it');
      assert.equal(page.hit(...to(l.at - 60, l.z + 40), ...to(l.at + 60, l.z + 40)), -1, 'a speeder met over the lane');
      met++;
    });
// none in another
for (const l of T.lanes) l.cars.forEach((c, k) => k && assert.ok(c.at - l.cars[k - 1].at > 21, 'two speeders in one place'));
// a lane as AI pilots see it: met from outside, not from within, and not beside it
const l = T.lanes[0];
assert.ok(T.lane(0, l.at - 200, l.z, 0, l.at, l.z, n) > 0 && n.y < -0.99);
assert.equal(T.lane(0, l.at, l.z, 0, l.at + 200, l.z), -1);
assert.equal(T.lane(0, l.at - 200, l.z + 40, 0, l.at + 200, l.z + 40), -1);
assert.ok(T.near(0, l.at + 10, l.z, 5) && !T.near(0, l.at + 100, l.z, 5));
console.log(`land traffic ok: ${met} speeders met`);
