// Computer pilots who follow another craft into a tunnel of a map of our own (sflandways.js), on a made-up piece of land with
// one tunnel and one street, with no installed game: they go in after it, and not back into a street that both have left. (That
// a pilot looks ahead along that way, and keeps to its pace: test-sf-pilotai-core.mjs.)
import assert from 'node:assert/strict';
import { followWays, insideWay, waysOf } from '../public/js/game/sflandways.js';

// --- a tunnel along x from 0 to 600, 100 wide and high, and a street beside it
const land = {
  opts: {
    ways: [
      { name: 'T', p: [[0, 0], [600, 0]], r: 0, z: [-100, -100], w: 100, h: 100 },
      { name: 'S', p: [[0, 400], [600, 400]], r: 0, z: [-200, -200], w: 140, h: 120, wide: true }
    ]
  },
  floorAt: () => 0,
  hit: () => -1,
  trails: new Map()
};
const W = waysOf(land)[0],
  type = { name: 'TEST_FIGHTER', str: () => '', num: () => 0, bool: () => false, tags: [] },
  craft = (id, x, y, z) => ({ id, type, x, y, z, heading: 0, pitch: 0, speed: 120, maxSpeed: 200, isFighter: true, player: { id, team: { id } }, fstate: {} }),
  world = { sfLand: land, time: 10 },
  foe = craft(1, 120, 0, -50),
  order = () => ({ gx: 1, gy: 2, gz: 3, want: 200, turnFactor: 0.5, loopAllowed: true });

// The way of a foe: level along the middle of the tunnel from far outside, or straight from one place to another over it all.
function track(over) {
  const t = Object.assign([], { gone: 0, held: false });
  if (over) for (let k = 0; k <= 40; k++) t.push([...[0, 1].map(i => over[0][i] + ((over[1][i] - over[0][i]) * k) / 40), 60, null, false]);
  else for (let x = -560; x <= 120; x += 14) t.push([x, 0, -50, x > -60 ? W : null, x < 0]);
  land.trails.set(foe, t);
}

track();
const u = craft(2, -420, 0, -50);
{
  const o = order();
  assert(followWays(world, u, foe, null, 200, o), 'it goes in after its foe');
  assert(o.gx > u.x && Math.abs(o.gy) < 25 && o.gx !== 1, 'along the way that one took');
  assert(u.fstate.inWay, 'and keeps to it');
}
{
  // (it was in the street with the foe, which went up and aside out of it, and so did it)
  const S = waysOf(land)[1],
    v = craft(3, 300, 620, -20),
    o = order();
  track([[200, 560], [700, 900]]);
  v.fstate.inWay = { at: 0, way: S, dir: 1, i: 30, out: 0, join: null, of: foe, since: world.time, saw: 0, in: true };
  assert(followWays(world, v, foe, null, 200, o), 'it is still after its foe');
  assert(o.gy > v.y, 'on along the way that one took, not back down to the middle of the street');
}
{
  // (damage can make a craft slower than the least speed it flies through a bend with)
  const v = Object.assign(craft(4, -420, 0, -50), { speed: 50 }),
    o = order();
  track();
  assert(followWays(world, v, foe, null, 45, o));
  assert(o.want <= 45, 'no faster than the craft can');
}

{
  // (the edge over the mouth hides the low place it dives for in every other step: its aim goes up and down no faster than
  // its slope, by time and not by step, and on a way it takes anew it starts at the height it has there)
  const fly = (dt, n, ground) => {
    const v = craft(5, -300, 0, 40),
      t0 = world.time,
      hit = land.hit;
    let step = 0;
    land.hit = (ax, ay, az, bx, by, bz) => (ground && step % 2 && bz < -75 ? 0.5 : -1);
    track();
    const aims = [];
    for (; step < n; step++) {
      followWays(world, v, foe, null, 200, order());
      aims.push(v.fstate.inWay.aim);
      world.time += dt;
      v.x += 120 * dt;
    }
    land.hit = hit;
    world.time = t0;
    return aims;
  };
  for (const dt of [1 / 30, 1 / 10]) {
    const a = fly(dt, Math.round(1 / dt), true);
    assert(a.every((z, i) => !i || Math.abs(z - a[i - 1]) <= 0.45 * 120 * dt + 1e-6), 'the aim moves no faster than its slope');
    assert(Math.max(...a) - Math.min(...a) > 5, 'but it moves');
  }
  const v = craft(6, -420, 0, -50);
  track();
  followWays(world, v, foe, null, 200, order());
  const own = v.fstate.inWay.aim;
  v.fstate.inWay.aim = 900;
  v.fstate.inWay = null;
  followWays(world, v, foe, null, 200, order());
  assert.equal(v.fstate.inWay.aim, own, 'a way taken anew starts at its own height');
}

{
  // (inside the tunnel it follows another into: not before or just in the mouth, not in the street, not without one to follow)
  const at = (x, y, z, way = W, more = {}) => {
    const v = craft(7, x, y, z);
    v.fstate.inWay = { at: 0, way, dir: 1, i: 0, out: 0, join: null, of: foe, since: world.time, saw: 0, in: true, ...more };
    const was = JSON.stringify(v.fstate.inWay, (k, q) => (k === 'of' || k === 'way' ? undefined : q)),
      is = insideWay(world, v);
    assert.equal(JSON.stringify(v.fstate.inWay, (k, q) => (k === 'of' || k === 'way' ? undefined : q)), was, 'asking changes nothing');
    return is;
  };
  assert.equal(at(300, 0, -50), true, 'in the middle of it');
  for (const x of [-60, 0, 20, 580, 600, 660]) assert.equal(at(x, 0, -50), false, `at a mouth or outside: ${x}`);
  assert.equal(at(300, 0, 60), false, 'over its roof');
  // (on a wide one, roofed or open to the sky, craft that follow each other can go round in a circle: the climb breaks that)
  const S = waysOf(land)[1];
  for (const sky of [false, true]) assert.equal(at(300, 400, -140, Object.assign(S, { sky })), false, `on a wide way, open to the sky: ${sky}`);
  assert.equal(at(300, 400, -140, Object.assign(S, { wide: false, sky: false })), true, 'the same place in a narrow one');
  Object.assign(S, { wide: true, sky: undefined });
  assert.equal(at(300, 0, -50, W, { leaves: true }), false, 'on its way up and out');
  assert.equal(at(300, 0, -50, W, { of: null }), false, 'after nobody');
  const v = craft(8, 300, 0, -50);
  assert.equal(insideWay(world, v), false, 'on no way');
  assert.equal(v.fstate.inWay, undefined, 'and it is put on none');
}

console.log('land ways: all good');
