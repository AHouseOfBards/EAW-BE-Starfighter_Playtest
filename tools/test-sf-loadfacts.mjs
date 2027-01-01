// What the loading screen of a Starfighter battle says of it (public/js/game/sfloadfacts.js), with no game installed: the
// facts of each mode, and where they go on a screen that has no headings of its own.
import assert from 'node:assert/strict';

globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
const { battleFacts, loadFacts } = await import('../public/js/game/sfloadfacts.js');

const setup = (mode, team = 0, sfOptions = {}) => ({ starfighterMode: mode, sfOptions, teamFactions: ['REBEL', 'EMPIRE'], players: [{ human: true, team }] });
const [own, enemy, squads] = battleFacts(setup('flash_action'));
assert.deepEqual([own[0], enemy[0], squads], ['You fly for', 'Against', ['Squadrons', '10 a side']]);
assert.notEqual(own[1], enemy[1]);
const other = battleFacts(setup('flash_action', 1));
assert.deepEqual([other[0][1], other[1][1]], [enemy[1], own[1]], "told from the viewer's side");
assert.equal(battleFacts(setup('bf2_fleet_battle', 0, { squads: 32 }))[2][1], '32 a side');
assert.deepEqual(battleFacts(setup('flight_academy')), []);
assert.deepEqual(battleFacts(setup('free_flight')), []);

// A screen with no headings: from the top, each fact with its heading in it, whatever the places are named.
const said = {},
  tops = { IDC_STATIC_TERRAIN: 10, IDC_STATIC_WEATHER: 20, IDC_STATIC_NATIVE: 30, IDC_NATIVE_ICON: 40 },
  ctls = Object.fromEntries(Object.entries(tops).map(([id, top]) => [id, { style: { top: top + 'px' } }]));
loadFacts({ ctl: id => ctls[id] || null, setText: (id, text) => (said[id] = text) }, setup('flash_action'));
assert.deepEqual(said, { IDC_STATIC_TERRAIN: own.join(': '), IDC_STATIC_WEATHER: enemy.join(': '), IDC_STATIC_NATIVE: 'Squadrons: 10 a side' });
assert.equal(ctls.IDC_NATIVE_ICON.style.visibility, 'hidden');
// One with none of the places at all.
loadFacts({ ctl: () => null, setText: () => assert.fail('nothing to write in') }, setup('flash_action'))('url');
console.log('sf loadfacts: ok');
