// Explosions add less light over bright snow in the Starfighter modes (sfGlow in sfrender.js), and all of it elsewhere.
import assert from 'node:assert/strict';
import { rendererMethods } from '../public/js/game/sfrender.js';

const { sfGlow } = rendererMethods({});
const over = (kind, light, more) =>
  sfGlow.call({ sfLandView: {}, sfFx: { on: true }, sfKick: { at: () => ({ kind, colour: [light, light, light] }) }, ...more }, 0, 0);

for (const kind of ['dust', 'grass', 'water', 'lava']) assert.equal(over(kind, 0.95), 1, `all of it over ${kind}`);
assert(Math.abs(over('snow', 0.95) - 0.55) < 1e-9, 'a little over half of it over the whitest snow');
assert.equal(over('snow', 0.5), 1, 'all of it over dark snow');
assert(over('snow', 0.75) < 1 && over('snow', 0.75) > 0.55, 'and between the two in between');
assert.equal(over('snow', 0.95, { sfLandView: null }), 1, 'in space, and outside the Starfighter modes');
assert.equal(over('snow', 0.95, { sfFx: { on: false } }), 1, 'with extra effects off');
assert.equal(over('snow', 0.95, { sfKick: null }), 1, 'before the ground is known');
assert.equal(over('snow', 0.95, { sfKick: { at: () => undefined } }), 1, 'off the map');
console.log('sf land glow: ok');
