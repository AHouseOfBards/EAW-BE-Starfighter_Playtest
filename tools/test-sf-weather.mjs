// The weather of a raid on a ground base (public/js/game/sfweather.js), in the base game or the mod MOD names (a Workshop
// id): which there is is the same on every page, suits its map, follows the host's setting, and does to a battle only what
// its table says; clear weather does nothing.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { openGame } from './megfs.mjs';
import { installMegFetch } from './megfetch.mjs';

const GAME_DIR = process.env.SWR_GAME || ['G:\\Program Files (x86)\\Steam\\steamapps\\common\\Star Wars Empire at War', 'D:\\SteamLibrary\\steamapps\\common\\Star Wars Empire at War', '../Star Wars Empire at War'].find(p => fs.existsSync(p));
assert(GAME_DIR && fs.existsSync(GAME_DIR), 'EaW game install found (set SWR_GAME)');
const MOD = process.env.MOD || '';
installMegFetch(openGame(GAME_DIR, MOD ? [path.join(GAME_DIR, '../../workshop/content/32470', MOD)] : []));

const { loadGameData } = await import('../public/js/gamedata.js');
await loadGameData();
const { loadMap } = await import('../public/js/ted.js');
const { findRaidMaps } = await import('../public/js/game/sfmodes.js');
const { sfSetupOptions } = await import('../public/js/game/sfoptions.js');
const { gunReach, layWeather, lockRange, pickWeather, WEATHER, WEATHER_WISHES, weatherHides, weatherKinds, weatherLabel, weatherLine, weatherNews, weatherWish, CLEAR_SHARE } = await import('../public/js/game/sfweather.js');

// The seeded choice: the same for the same seed, clear about as often as it says, and every kind of a map comes up.
{
  const met = {};
  for (let seed = 1; seed <= 4000; seed++) {
    const k = pickWeather('', ['snow', 'rain'], seed);
    assert.equal(pickWeather('', ['snow', 'rain'], seed), k);
    met[k] = (met[k] || 0) + 1;
  }
  assert(Math.abs(met[''] / 4000 - CLEAR_SHARE) < 0.04, `clear ${met['']} of 4000`);
  assert(met.snow > 900 && met.rain > 900, JSON.stringify(met));
}

// The host's setting: none is none, a kind is that kind, one that does not suit the map gives the map's own.
assert.deepEqual(weatherKinds('ARCTIC', [], null), ['snow']);
assert.deepEqual(weatherKinds('Desert', [], null), ['sand']);
assert.deepEqual(weatherKinds('VOLCANIC', [], null), []);
for (let seed = 1; seed < 50; seed++) {
  assert.equal(pickWeather('none', ['rain'], seed), '');
  assert.equal(pickWeather('rain', ['rain'], seed), 'rain');
  assert.equal(pickWeather('snow', ['sand'], seed), 'sand', 'no snow over a desert');
  assert.equal(pickWeather('rain', [], seed), '');
}
assert.equal(weatherWish('hail'), '', 'a setting nobody knows is Random');
assert.equal(weatherLabel(undefined), 'Random');
for (const [k, label] of WEATHER_WISHES) assert(label && weatherWish(k) === k);
for (const k of Object.keys(WEATHER)) assert(weatherLine(k) && weatherNews(k), `${k} is told to the pilot`);
assert.equal(weatherLine(''), '');

// Every land map of the game, as the host has it and as a page that joins gets it (its set-up goes over the network as JSON).
const maps = await findRaidMaps(),
  seen = {};
if (!MOD) assert(maps.length > 1, 'the base game has land maps to raid');
for (const file of maps) {
  const lay = async o => {
    const map = await loadMap(file),
      land = { source: map };
    await layWeather(land, map, o);
    return { land, o, sky: map.source === undefined ? map.activeEnvironment : 0 };
  };
  const kinds = new Set();
  for (const wish of WEATHER_WISHES.map(w => w[0]))
    for (const landSeed of [3, 22, 104729]) {
      const sent = { ...sfSetupOptions({ dsVariant: 'ground', dsWeather: wish }, 'deep_strike'), landSeed },
        host = await lay({ ...sent }),
        joined = await lay(JSON.parse(JSON.stringify(sent))),
        late = await lay(JSON.parse(JSON.stringify(host.o))),
        W = host.land.weather;
      assert.deepEqual(joined.land.weather, W, `${file}: a joined page`);
      assert.deepEqual(late.land.weather, W, `${file}: a late page`);
      assert.equal(late.sky, host.sky);
      assert.equal(joined.sky, host.sky);
      assert.equal(host.o.weatherNow, W?.kind || '');
      if (wish === 'none') assert.equal(W, null);
      if (W) kinds.add(W.kind);
    }
  const terrain = String((await loadMap(file)).terrainType).toUpperCase();
  assert(!(terrain === 'DESERT' && (kinds.has('snow') || kinds.has('rain'))), `${file}: ${[...kinds]} over a desert`);
  assert(!(terrain === 'ARCTIC' && kinds.has('sand')), `${file}: sand over ice`);
  for (const k of kinds) seen[k] = (seen[k] || 0) + 1;
}

// The rules: what the table says, both ways alike, and nothing at all when it is clear.
const craft = (x, more) => ({ x, y: 0, z: 0, isFighter: true, ...more });
for (const world of [{}, { sfLand: null }, { sfLand: { weather: null } }]) {
  assert.equal(lockRange(world, 1234.5), 1234.5);
  assert.equal(gunReach(world, 987.6), 987.6);
  assert.equal(weatherHides(world, craft(0), craft(1e6)), false);
}
for (const [kind, W] of Object.entries(WEATHER)) {
  const world = { sfLand: { weather: { kind, ...W } } };
  assert.equal(lockRange(world, 1000), 1000 * W.lock);
  assert.equal(gunReach(world, 1000), 1000 * W.guns);
  assert(W.lock < 1 && W.guns < 1 && W.sight > 0);
  const near = craft(W.sight - 1), far = craft(W.sight + 1), me = craft(0);
  for (const [a, b] of [[me, near], [near, me]]) assert.equal(weatherHides(world, a, b), false);
  for (const [a, b] of [[me, far], [far, me]]) assert.equal(weatherHides(world, a, b), true);
  assert.equal(weatherHides(world, me, far, 1.1), false, 'a target already had is kept a little longer');
  assert.equal(weatherHides(world, me, craft(1e5, { isFighter: false })), false, 'a building is never hidden');
}
console.log(`sf weather: ok (${MOD || 'base'}: ${maps.length} land maps, ${JSON.stringify(seen)})`);
process.exit(0);
