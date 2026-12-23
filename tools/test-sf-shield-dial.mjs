// The shield dial in an ion storm: a craft weaving along the storm's edge must not see its shields jump between none
// and full, and gets them back on the dial once it is well out of it.
import assert from 'node:assert/strict';
import { shieldsJammed } from '../public/js/game/sfion.js';

const world = { time: 10 };
const craft = { world, inIon: false };
assert.equal(shieldsJammed(null), false);
assert.equal(shieldsJammed(craft), false);
let flips = 0,
  was = null;
for (let i = 0; i < 100; i++) {
  world.time += 0.1;
  craft.inIon = i % 4 < 2;
  const now = shieldsJammed(craft);
  if (was !== null && now !== was) flips++;
  was = now;
}
assert.equal(flips, 0);
craft.inIon = false;
world.time += 2;
assert.equal(shieldsJammed(craft), true);
world.time += 2;
assert.equal(shieldsJammed(craft), false);
// (a craft of a later battle, whose clock starts again)
craft.inIon = true;
shieldsJammed(craft);
craft.inIon = false;
world.time = 0;
assert.equal(shieldsJammed(craft), false);
console.log('shield dial ok');
