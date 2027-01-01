// The flying traffic over a land map of our own (sflandtraffic.js): in the same place on every page at the same time of the
// battle, solid, and a lane that AI pilots keep out of. Needs no game files.
import assert from 'node:assert';
import { MADE } from '../public/js/game/sflandmade.js';
import { trafficOf } from '../public/js/game/sflandtraffic.js';

const lanes = [
    ...MADE['SF_CO_CORUSCANT.TED'].lanes,
    // (straight, and with a bend; two of a group are 0.34 of the gap apart at the least, so 64 keeps them over 21)
    { p: [[500, 4000], [500, -4000]], z: 400, speed: 60, gap: 64 },
    { p: [[-3000, 900], [0, 900], [0, 3000]], r: 200, z: 700, speed: 60, gap: 64 },
    // (beside its line, and down and up again; it ends before the far lanes of the city, which begin at 7150)
    { p: [[-3000, 5000, 300], [0, 5000, 100], [0, 6900, 500]], r: 200, side: -25, speed: 60, gap: 64 }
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
      const a = {},
        b = {};
      page.place(l, k, page.now, a);
      T.place(T.lanes[q], k, T.now, b);
      assert.deepEqual(a, b, 'one page has a speeder where another has none');
      const across = (from, to, up) => page.hit(a.x - a.s * from, a.y + a.c * from, a.z + up, a.x - a.s * to, a.y + a.c * to, a.z + up, n),
        t = across(-60, 60, 0);
      assert.ok(t > 0.3 && t < 0.5, 'flown through a speeder');
      assert.ok(n.x * -a.s + n.y * a.c < -0.9, 'its side faces the craft that meets it');
      assert.equal(across(-60, 60, 40), -1, 'a speeder met over the lane');
      met++;
    });
// none in another
for (const l of T.lanes) l.cars.forEach((c, k) => k && assert.ok(c.at - l.cars[k - 1].at > 21, 'two speeders in one place'));
// a lane as AI pilots see it: met from outside, not from within, and not beside it
const at = (l, along) => {
  const p = l.parts.find(p => p.from + p.d >= along),
    u = along - p.from,
    side = l.side || 0;
  return (aside, z) => [p.x + p.c * u - p.s * (aside + side), p.y + p.s * u + p.c * (aside + side), p.z + p.rise * u + z];
};
for (const l of T.lanes)
  for (let s = 40; s < l.long - 40; s += 37) {
    const g = at(l, s);
    assert.ok(T.lane(...g(-60, 0), ...g(0, 0), n) > 0, 'a lane not seen');
    assert.equal(T.lane(...g(-60, 40), ...g(60, 40)), -1);
    assert.ok(T.near(...g(10, 0), 5) && !T.near(...g(80, 0), 5));
  }
const g = at(T.lanes[2], 4000);
assert.equal(T.lane(...g(0, 0), ...g(200, 0)), -1);
console.log(`land traffic ok: ${met} speeders met`);
