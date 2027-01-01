// The set-up screen's data (public/js/game/sfsetup.js) with no game installed: which rows a mode shows, that each choice
// reaches the battle, and that settings saved by the lobby before it still count.
import assert from 'node:assert/strict';

const store = new Map();
globalThis.localStorage ??= { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) };
const { setupRows, setupBattle, setupState } = await import('../public/js/game/sfsetup.js');

const FACTIONS = ['REBEL', 'EMPIRE'],
  INIT = { teamFactions: ['REBEL', 'EMPIRE'] },
  sides = ['Rebel Alliance', 'Galactic Empire'],
  titles = (st, more) => setupRows(st, { sides, ...more }).map(r => r.title),
  pick = (st, title, label, more) => {
    const at = setupRows(st, { sides, ...more }).find(r => r.title === title)?.list.find(([l]) => l === label);
    assert(at, `${title}: ${label}`);
    at[2]();
    assert(setupRows(st, { sides, ...more }).find(r => r.title === title).list.find(([l]) => l === label)[0]);
  },
  battle = st => setupBattle(st, FACTIONS, { credits: 1, popCap: 2, colors: ['a', 'b'] });

// A first visit.
const st = setupState(null, FACTIONS, INIT);
assert.deepEqual([st.mode, st.level, st.dsRole], ['bf2_fleet_battle', 'medium', 'attack']);

// Fleet Battle.
st.mapFile = 'A.TED';
assert.deepEqual(titles(st), ['Squadrons a side', 'Capital ships a side', 'Large ships', 'Layout', 'Background battle', 'Map objects', 'Difficulty']);
const row = title => setupRows(st, { sides }).find(r => r.title === title).list;
assert.deepEqual(row('Large ships').map(([l, on]) => [l, on]), [['Command ships', true], ['Dreadnoughts', true]], 'both are there unless turned off');
pick(st, 'Squadrons a side', '32');
pick(st, 'Capital ships a side', '60');
pick(st, 'Large ships', 'Command ships');
pick(st, 'Layout', 'Battle lines');
pick(st, 'Background battle', 'Half');
pick(st, 'Difficulty', 'Hard');
let b = battle(st);
assert.deepEqual([b.mode, b.starfighterMode, b.mapFile, b.fog, b.credits, b.popCap], ['space', 'bf2_fleet_battle', 'A.TED', false, 1, 2]);
assert.deepEqual(b.sfOptions, { squads: 32, lines: true, halfBackdrop: true, noCommand: true, moreShips: true });
assert.deepEqual(b.players.map(p => [p.human, p.team, p.difficulty, p.color]), [[true, 0, undefined, 'a'], [false, 1, 'hard', 'b']]);
pick(st, 'Background battle', 'None');
assert.deepEqual([battle(st).sfOptions.noBackdrop, battle(st).sfOptions.halfBackdrop], [true, undefined]);
assert.equal(row('Background battle').filter(([, on]) => on).length, 1, 'one of a row is on');

// Flash Action has none of it.
st.mode = 'flash_action';
assert.deepEqual(titles(st), ['Map objects', 'Difficulty']);
pick(st, 'Difficulty', row('Difficulty').at(-1)[0]);
assert.equal(battle(st).players[1].difficulty, 'hardcore');

// Deep Strike: Ground Base only with maps for it; its light and weather only as the map has them.
st.mode = 'deep_strike';
assert(!setupRows(st, { sides, raids: false }).find(r => r.title === 'Target').list.some(([l]) => l === 'Ground Base'));
assert(!titles(st, { raids: true }).includes('Weather'), 'no weather in space');
pick(st, 'Target', 'Ground Base', { raids: true });
pick(st, 'Attackers', 'Galactic Empire', { raids: true });
const land = { raids: true, map: { times: ['day', 'night'], weather: ['rain'] } };
assert.deepEqual(titles(st, land), ['Target', 'Attackers', 'Time of day', 'Weather', 'Clouds', 'First objective', 'Difficulty']);
assert.deepEqual(titles(st, { raids: true, map: { times: ['day'], weather: [] } }), ['Target', 'Attackers', 'Clouds', 'First objective', 'Difficulty'], 'nothing to choose with one light and no weather');
pick(st, 'Time of day', 'Night', land);
pick(st, 'Weather', 'Rain', land);
assert.equal(setupRows(st, { sides, ...land }).find(r => r.title === 'First objective').list.find(([, on]) => on)[0], 'Random', 'at random unless the host picks');
assert(!('raidSet' in battle(st).sfOptions));
pick(st, 'First objective', 'Fuel tanks', land);
assert(!('noClouds' in battle(st).sfOptions), 'clouds unless the host picks none');
pick(st, 'Clouds', 'Off', land);
b = battle(st);
assert.deepEqual([b.fog, b.sfOptions], [true, { attackerTeam: 1, variant: 'ground', dsWeather: 'rain', noClouds: true, raidSet: 'fuel', timeOfDay: 'night' }]);
// (another map without them shows Random, and the choice is kept)
const other = setupRows(st, { sides, raids: true, map: { times: ['day', 'dusk'], weather: ['snow'] } });
assert.deepEqual(['Time of day', 'Weather'].map(t => other.find(r => r.title === t).list.find(([, on]) => on)[0]), ['Random', 'Random']);
assert.equal(st.dsTime, 'night');
st.dsVariant = 'station';
assert.equal(battle(st).sfOptions.timeOfDay, undefined, 'no time of day in space');

// What the lobby saved before this screen.
const old = setupState({ mode: 'deep_strike', mapFile: 'B.TED', teamFactions: ['EMPIRE', 'GONE'], dsRole: 'defend', dsVariant: 'convoy', fbFewer: true, slots: [{ kind: 'you', team: 0 }, { kind: 'easy', team: 1 }] }, FACTIONS, INIT);
assert.deepEqual([old.mode, old.mapFile, old.teamFactions, old.dsRole, old.dsVariant, old.fbSquadrons, old.level], ['deep_strike', 'B.TED', ['EMPIRE', 'EMPIRE'], 'defend', 'convoy', 32, 'easy']);
assert.equal(setupState({ mode: 'land' }, FACTIONS, INIT).mode, 'bf2_fleet_battle', "a skirmish's own mode is none of these");
console.log('sf setup: ok');
