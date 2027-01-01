// Computer pilots who follow another craft into a tunnel of a map of our own (sflandways.js), on a made-up piece of land with
// one tunnel and a wall, with no installed game: they go in after it, and do not fly at its track through a wall. (That
// a pilot looks ahead along that way, and keeps to its pace: test-sf-pilotai-core.mjs.)
import assert from 'node:assert/strict';
import { followWays, waysOf } from '../public/js/game/sflandways.js';

// --- a tunnel along x from 0 to 600, 100 wide and high, and a wall across the way to it that can be put up
let wall = null;
const land = {
  opts: { ways: [{ name: 'T', p: [[0, 0], [600, 0]], r: 0, z: [-100, -100], w: 100, h: 100 }] },
  floorAt: () => 0,
  hit: (ax, ay, az, bx, by, bz) => {
    if (wall === null || ax === bx) return -1;
    const t = (wall - ax) / (bx - ax);
    return t >= 0 && t <= 1 ? t : -1;
  },
  trails: new Map()
};
const W = waysOf(land)[0],
  type = { name: 'TEST_FIGHTER', str: () => '', num: () => 0, bool: () => false, tags: [] },
  craft = (id, x, y, z) => ({ id, type, x, y, z, heading: 0, pitch: 0, speed: 120, maxSpeed: 200, isFighter: true, player: { id, team: { id } }, fstate: {} }),
  world = { sfLand: land, time: 10 },
  foe = craft(1, 120, 0, -50),
  order = () => ({ gx: 1, gy: 2, gz: 3, want: 200, turnFactor: 0.5, loopAllowed: true });

// The way of a foe that flew level along the middle of it, from far outside.
function track() {
  const t = Object.assign([], { gone: 0, held: false });
  for (let x = -560; x <= 120; x += 14) t.push([x, 0, -50, x > -60 ? W : null, x < 0]);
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
  // (the wall is between it and every place of that track it could fly to)
  wall = -415;
  const o = order();
  u.fstate.inWay.join = null;
  assert(!followWays(world, u, foe, null, 200, o), 'not through a wall');
  assert(!u.fstate.inWay, 'it lets go of that way');
  assert.deepEqual(o, order(), 'and its own pilot has the order back as it was');
  wall = null;
}

console.log('land ways: all good');
