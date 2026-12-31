// The small map of our own land maps (sfsmallmap.js): a pilot's level is told by their height, low ground is dark, high is light
// and water blue, a map that is not ours keeps the old picture, and the places named lie where their map is.
import assert from 'node:assert/strict';
import { MADE } from '../public/js/game/sflandmade.js';
import { SMALL_MAPS, levelOf, reliefOf, smallMapOf } from '../public/js/game/sfsmallmap.js';

const { ENDOR, CORUSCANT } = SMALL_MAPS,
  city = MADE['SF_CO_CORUSCANT.TED'],
  nameAt = (z, x = 0, y = 3000) => CORUSCANT.levels[levelOf(CORUSCANT.levels, z, x, y, city.decks)][0];
assert.equal(levelOf(undefined, -900), 0);
assert.deepEqual([500, 1, -200, -400, -600, -1000].map(nameAt), ['ROOFTOPS', 'ROOFTOPS', 'STREETS', 'STREETS', 'UNDERCITY', 'DEEP LEVEL']);
// (each level under the streets is on the step its number says, all of its height)
for (const w of city.ways.filter(w => w.wide)) for (const z of [Math.max(...w.z) + 20, Math.min(...w.z) + w.h - 20]) assert.equal(nameAt(z, ...w.p[0]), /2/.test(w.name[1]) ? 'UNDERCITY' : 'DEEP LEVEL', w.name + ' at ' + z);

const land = more => ({ map: 'X.TED', outX: 1000, outY: 700, water: 0, opts: {}, heightAt: x => x / 5, surfaceAt: x => Math.max(0, x / 5), things: null, ...more }),
  W = 72,
  H = 50,
  at = (rgb, i, j) => [...rgb.subarray((j * W + i) * 4, (j * W + i) * 4 + 3)],
  light = c => c[0] + c[1] + c[2];
const wood = reliefOf(land({ made: { wood: true }, things: { list: Array.from({ length: 900 }, (_, i) => ({ x: ((i % 30) - 15) * 66, y: (((i / 30) | 0) - 15) * 46, tall: 300, type: { name: 'A_Tree' } })) } }), ENDOR, W, H);
assert.ok(at(wood, 10, 25)[2] > at(wood, 10, 25)[0] * 2, 'water is blue');
assert.ok(light(at(wood, 66, 25)) > light(at(wood, 40, 25)), 'high ground is lighter');
const roofs = reliefOf(land({ water: null, things: { list: [], hit: (x, y, from, _x, _y, to) => (x < -300 || (Math.abs(x) < 14 && Math.abs(y) < 14) ? (from - 500) / (from - to) : -1) }, halfX: 900, halfY: 600, surfaceAt: x => (x < 300 ? 0 : -400) }), CORUSCANT, W, H);
assert.ok(light(at(roofs, 6, 25)) > light(at(roofs, 36, 25)) + 100 && light(at(roofs, 36, 25)) > light(at(roofs, 66, 25)) + 100, 'towers, roofs and streets are told apart');
assert.ok(light(at(roofs, 2, 25)) < light(at(roofs, 10, 25)) - 60, 'no towers past the field');
assert.equal(smallMapOf(land()), null, 'any other map keeps its picture');
for (const [mark, name, x, y] of [...ENDOR.places, ...CORUSCANT.places]) assert.ok(mark === 'far' ? Math.abs(y) > 6000 : Math.abs(x) < 5600 && Math.abs(y) < 4500, name + ' is where it says');
console.log('small map ok');
