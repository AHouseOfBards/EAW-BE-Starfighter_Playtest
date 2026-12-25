// Lights a mod has in pairs, one at each edge of a nozzle, become one midway between them and further in (sfcraftlook.js).
import assert from 'node:assert/strict';
import { pairMiddles } from '../public/js/game/sfcraftlook.js';

// three nozzles side by side, a light at the lower and the upper edge of each, in no order
const lights = [[0, -6, 12], [6, -6, 12], [6, -6, 10], [0, -6, 10], [-6, -6, 10], [-6, -6, 12]];
const before = JSON.stringify(lights);
const one = pairMiddles(lights, 2).sort((a, b) => a[0] - b[0]);
assert.deepEqual(one, [[-6, -8, 11], [0, -8, 11], [6, -8, 11]]);
assert.equal(JSON.stringify(lights), before, 'the ship type keeps its own points');
assert.deepEqual(pairMiddles([[1, 2, 3]], 1), [[1, 1, 3]], 'one without a neighbor only moves in');
assert.deepEqual(pairMiddles([], 1), []);
console.log('paired engine lights ok');
