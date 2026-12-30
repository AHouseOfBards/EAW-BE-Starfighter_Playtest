// Beta maps (public/js/game/sfbetamaps.js), with no game installed: a map file loads as our unfinished map only in a Free
// Flight started from its entry, and the next battle starts with none; which of them this build has, and how large they are.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { BETA_MAPS, betaMap, betaOf, betaSize, findBetaMaps, setBeta } from '../public/js/game/sfbetamaps.js';
import { sfBriefing } from '../public/js/game/sfbriefing.js';

const battle = (beta, more = {}, mode = 'free_flight') => ({ starfighterMode: mode, sfOptions: { variant: 'ground', landMap: BETA_MAPS.ENDOR.file, ...(beta ? { beta } : {}), ...more } }),
  on = setup => (setBeta(setup), Object.values(BETA_MAPS).map(b => betaMap(b.file)));

assert(!/^import/m.test(fs.readFileSync(new URL('../public/js/game/sfbetamaps.js', import.meta.url), 'utf8')), 'anything can ask it');
assert.deepEqual(Object.values(BETA_MAPS).map(b => betaMap(b.file)), [false, false], 'none before a battle');
assert.deepEqual(on(battle('ENDOR')), [true, false]);
assert(betaMap('_mp_land_endor.ted') && !betaMap(null) && !betaMap('_MP_LAND_HOTH.TED'));
// The ordinary map, and every other battle after it, clears it.
for (const next of [battle(), battle('ENDOR', {}, 'deep_strike'), battle('ENDOR', { landMap: '_MP_LAND_HOTH.TED' }), battle('ENDOR', { variant: 'capital' }), battle('CORUSCANT'), battle('toString'), { starfighterMode: 'team_deathmatch' }, {}, null]) {
  on(battle('ENDOR'));
  assert.deepEqual(on(next), [false, false], JSON.stringify(next));
}
assert.deepEqual(on(battle('CORUSCANT', { landMap: 'sf_co_coruscant.ted' })), [false, true]);

// A build with one of them, packed.
globalThis.fetch = async (path, { method }) => {
  assert.equal(method, 'HEAD', 'nothing of a map is read for the choice');
  return path === BETA_MAPS.CORUSCANT.at[0] ? new Response(null, { headers: { 'content-length': '87654321' } }) : new Response(null, { status: 404 });
};
assert.deepEqual((await findBetaMaps()).map(b => [b.key, b.mb]), [['CORUSCANT', 88]]);
assert.equal(betaSize(BETA_MAPS.CORUSCANT), 88);
const text = sfBriefing(battle('CORUSCANT', { landMap: BETA_MAPS.CORUSCANT.file }));
assert.equal(text.title, 'Free Flight on Coruscant (Beta)');
assert(/still being worked on\. First load: 88 MB download\. /.test(text.text) && /Hangar/.test(text.text), text.text);
assert(!/Beta|MB/.test(JSON.stringify(sfBriefing(battle()))));
assert.equal(betaOf(battle('ENDOR')).name, 'Endor');
console.log('sf beta maps: ok');
