// Free Flight (public/js/game/sffreeflight.js), without a page: the Hangar offers every craft of every side, Heroes too, for
// nothing; nothing else flies or shoots, and nothing is scored; the pilot can go back to the Hangar at any time, and is
// there at once after losing their craft; what belongs to the map stays. In space, and over a land map with a time of day.
// `node tools/test-sf-free-flight.mjs`: the base game (alone with `base`) and each supported mod that is installed (one process each).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { openGame } from './megfs.mjs';
import { modDirs, hasMod, REMAKES } from './sf-mods.mjs';

const GAME_DIR =
  process.env.SWR_GAME ||
  ['G:\\Program Files (x86)\\Steam\\steamapps\\common\\Star Wars Empire at War', '../Star Wars Empire at War'].find(p => fs.existsSync(p));
assert(GAME_DIR && fs.existsSync(GAME_DIR), 'EaW game install found (set SWR_GAME)');
const WORKSHOP = process.env.SWR_WORKSHOP || path.join(GAME_DIR, '..', '..', 'workshop', 'content', '32470');
const MOD = (process.argv[2] || '').replace('base', '');
if (!process.argv[2])
  for (const id of ['1976399102', '1129810972', '1125571106', '2712013423', '1397421866', '1886416517', '1463042552', ...REMAKES])
    if (hasMod(WORKSHOP, id)) execFileSync(process.execPath, [fileURLToPath(import.meta.url), id], { stdio: 'inherit' });

const archive = openGame(GAME_DIR, MOD ? modDirs(WORKSHOP, MOD) : []);
globalThis.fetch = async input => {
  const p = String(input);
  if (p.startsWith('api/find?q=')) {
    const re = new RegExp(decodeURIComponent(p.slice(11)), 'i');
    return new Response(JSON.stringify([...archive.index.keys()].filter(n => re.test(n))));
  }
  const key = archive.resolve(decodeURIComponent(p.replace(/^asset\//, '').split('?')[0])),
    data = key && archive.read(key);
  return new Response(data ? new Uint8Array(data) : null, { status: data ? 200 : 404 });
};
const store = new Map();
globalThis.localStorage ??= { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) };

const THREE = await import('../public/vendor/three/build/three.module.js');
const { db, loadGameData } = await import('../public/js/gamedata.js');
await loadGameData();
const { loadMap, skirmishMaps } = await import('../public/js/ted.js');
const { preloadModels } = await import('../public/js/model.js');
const S = await import('../public/js/game/sim.js');
const { seedSim } = await import('../public/js/game/simrandom.js');
const { StarfighterMode, rosterForFaction } = await import('../public/js/game/sfmode.js');
const { freeSides } = await import('../public/js/game/sffreeflight.js');
const { SF_MODES, findRaidMaps, sfModeKey, sfModeFitsMapFile } = await import('../public/js/game/sfmodes.js');
const { chooseVariant, sfBriefing } = await import('../public/js/game/sfbriefing.js');
const { execute } = await import('../public/js/game/commands.js');
const { timeOf, timesOf } = await import('../public/js/game/sftimeofday.js');

assert.equal(sfModeKey('free'), 'free_flight');
assert(SF_MODES.free_flight.solo, 'Free Flight is flown alone');

const factions = [...db.factions.values()].filter(f => /^(yes|true)$/i.test(f.str('Is_Playable'))).map(f => f.name);
const sides = freeSides(factions);
assert(sides.length >= 2, 'the Hangar has the craft of both sides at least: ' + sides);
const craft = sides.flatMap(f => rosterForFaction(f));
// (sides of a mod may share craft: the same key is then the same craft, as freeEntry takes the first)
for (const f of sides) {
  const own = rosterForFaction(f);
  assert.equal(new Set(own.map(r => r.key)).size, own.length, `${f}: no craft twice in its tab`);
}
const byKey = new Map();
for (const r of craft) {
  const same = JSON.stringify([r.name, r.kind, r.role, !!r.hero]);
  assert.equal(byKey.get(r.key) ?? same, same, `${r.key} is one craft in every tab`);
  byKey.set(r.key, same);
}
assert(craft.some(r => r.hero), 'Heroes too');
assert(craft.every(r => r.name), 'each craft has a name to show');
const names = new Set();
for (const r of craft) S.modelsForType(db.type(r.key), null, names, new Set());
await preloadModels([...names].filter(Boolean));

const nothing = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : nothing), apply: () => undefined });
const setupOf = (mapFile, more = {}) => ({ starfighterMode: 'free_flight', seed: 5, mapFile, teamFactions: [sides[0], sides[1]], sfOptions: { factions, ...more } });
async function battle(setup, place = () => {}) {
  const map = await loadMap(setup.mapFile);
  await chooseVariant(setup, map);
  await preloadModels([...new Set(map.objects.map(o => o.type.str('Space_Model_Name')))].filter(Boolean));
  S.resetEntityIds();
  seedSim(5);
  const w = new S.World({ scene: new THREE.Scene(), fx: nothing, audio: nothing, map });
  w.modelOpts = { headless: true };
  w.artReady = () => true;
  const events = [];
  w.onEvent = (k, d) => events.push([k, d]);
  const teams = [0, 1].map(i => w.addTeam(new S.Team(i, setup.teamFactions[i])));
  const pilot = w.addPlayer(new S.Player(0, teams[0], { human: true, credits: 0, name: 'Pilot' }));
  w.addPlayer(new S.Player(1, teams[1], { human: false, credits: 0, difficulty: 'easy', name: 'AI' }));
  place(w);
  const sf = (w.starfighterMode = new StarfighterMode(w, 'free_flight', setup.sfOptions));
  sf.init();
  return { w, sf, pilot, events, map, step: n => { for (let i = 0; i < n; i++) w.update(1 / 30); } };
}
const flying = w => w.units.filter(u => !u.dead && u.isFighter && u.player?.id >= 0);

// ---- in space: every craft of every side
const spaceMap = (await skirmishMaps()).space.find(m => /KUAT|CORUSCANT|DURO|MON_?CAL|SPACE/i.test(m));
{
  let own = null;
  const { w, sf, pilot, events, step } = await battle(setupOf(spaceMap), w => {
    // (something of the map's own, where the map has none)
    const t = [...db.types.values()].find(t => /corvette|frigate/i.test(t.name) && t.tag === 'SpaceUnit' && t.str('Space_Model_Name'));
    own = w.neutral && t ? w.spawn(t, w.neutral, 0, 0, 0) : null;
  });
  // (a mod's can be a squadron: then each of its craft)
  for (const u of own?.isSquad ? own.fighters : own ? [own] : [])
    assert(!u.dead && w.units.includes(u) && u.sfInvincible && u.holdFire, `what belongs to the map stays, unhurt, and does not shoot: ${own.type.name}`);
  if (own?.isSquad) assert(own.fighters.length && !own.dead);
  step(2);
  assert(sf.matchLive && !w.winner, 'the pilot is in the Hangar at once');
  const hud = () => sf.getHudState(pilot);
  assert(hud().needsPick && hud().matchTimeLeft === null && !hud().respawnTimer);
  assert.deepEqual(hud().factions, sides);
  assert(!flying(w).length, 'nothing else flies');
  let n = 0;
  for (const entry of craft) {
    const res = execute(w, pilot, { c: 'sfSpawn', ship: entry.key });
    assert(!res.why, `${entry.key}: ${res.why}`);
    const ps = sf.playerState.get(pilot.id),
      sq = ps.squad;
    assert(sq && flying(w).length === (sq.isSquad ? sq.fighters.length : 1), `${entry.key} flies, and nothing but it`);
    step(3);
    if (++n % 4 === 1) step(150);
    assert(!execute(w, pilot, { c: 'sfRecall' }).why);
    assert(hud().needsPick && !hud().respawnTimer && !flying(w).length, `back in the Hangar at once from ${entry.key}`);
    assert.equal(events.at(-1)[0], 'sfRecalled');
  }
  assert(execute(w, pilot, { c: 'sfRecall' }).why, 'nobody to call back from the Hangar');
  // a craft lost: the pilot is told as in a battle and has no wait, and the wingmen in their last view go after it
  execute(w, pilot, { c: 'sfSpawn', ship: craft[0].key });
  step(200);
  const lead = sf.playerState.get(pilot.id).squad.fighters?.[0] || sf.playerState.get(pilot.id).squad;
  w.setPossessed(pilot, lead.id);
  lead.sfPiloted = true;
  w.kill(lead, null);
  assert.deepEqual([events.at(-1)[0], events.at(-1)[1].lost], ['sfSquadWiped', 'crash'], 'the pilot sees the crash');
  step(2);
  assert(hud().needsPick && !hud().respawnTimer, 'and can fly again with no wait');
  step(100);
  assert(!flying(w).length, 'nobody of the lost squadron stays');
  // out over the edge, and off again before the wingmen are gone
  execute(w, pilot, { c: 'sfSpawn', ship: craft[0].key });
  step(200);
  {
    const sq = sf.playerState.get(pilot.id).squad,
      u = sq.fighters?.[0] || sq;
    u.sfPiloted = true;
    (u.fstate ||= {}).oobLost = true;
    w.kill(u, null);
    assert.deepEqual([events.at(-1)[0], events.at(-1)[1].lost], ['sfSquadWiped', 'out'], 'lost past the edge');
    assert(!execute(w, pilot, { c: 'sfSpawn', ship: craft[0].key }).why);
    const now = sf.playerState.get(pilot.id).squad;
    assert.equal(flying(w).length, now.isSquad ? now.fighters.length : 1, 'only the new squadron flies');
    step(120);
    assert(!now.dead && sf.playerState.get(pilot.id).squad === now, 'and it flies on');
    assert(!execute(w, pilot, { c: 'sfRecall' }).why);
  }
  const ps = sf.playerState.get(pilot.id);
  assert(!ps.bp && !ps.score && !ps.kills && !ps.deaths, 'nothing is scored');
  step(30 * 60);
  assert(!w.winner && !flying(w).length, 'and it goes on for as long as the pilot likes');
  assert(!events.some(([k]) => ['sfPhaseBanner', 'sfScore', 'sfOpening', 'gameover'].includes(k)), 'no news of a battle');
}

// ---- over a land map
assert.equal(timeOf('X.TED', { name: 'Sunrise_Rain' }), 'dusk', 'a sunrise counts as dusk');
assert.equal(timeOf('X.TED', { name: 'Noon_Clear' }), 'day');
assert.equal(timeOf('X.TED', { name: 'Nighttime_Clear' }), 'night');
const lands = await findRaidMaps();
let flown = 0;
for (const m of lands.slice(0, MOD ? 1 : 3)) {
  assert(await sfModeFitsMapFile('free_flight', m));
  const src = await loadMap(m);
  for (const time of timesOf(m, src.environments)) {
    const setup = setupOf(m, { variant: 'ground', landMap: m, timeOfDay: time, dsWeather: 'none' });
    const { w, sf, pilot, map, step } = await battle(setup);
    assert.equal(timeOf(m, map.environment), time, `${m} at ${time}`);
    assert(w.sfLand && !w.sfLand.standing && !w.sfLand.dome, 'the ground, and no base on it');
    step(2);
    assert(!execute(w, pilot, { c: 'sfSpawn', ship: craft[0].key }).why);
    step(30 * 8);
    const sq = sf.playerState.get(pilot.id).squad,
      u = sq?.fighters?.[0] || sq;
    assert(u && !u.dead && Math.abs(u.x) < w.sfLand.halfX && u.z > w.sfLand.surfaceAt(u.x, u.y), `flown in over ${m}`);
    const text = sfBriefing(setup, 'Dantooine');
    assert(/^Free Flight (on|at) /.test(text.title) && /Hangar/.test(text.text), JSON.stringify(text));
    flown++;
    break;
  }
}
console.log(`sf free flight: ok (${MOD || 'base'}: ${sides.length} sides, ${craft.length} craft, ${flown} land maps)`);
