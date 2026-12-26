// The cards for the next battle (sfscoreboard.js pickNextBallot), in the base game or the mod MOD names (a Workshop id):
// a Deep Strike's name a target each, not the one just fought while there are three others; Ground Base is among them after every other target, on
// each of the land maps the game has for it and no other map; and the battle a card starts is on that map and target.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { openGame } from './megfs.mjs';
import { installMegFetch } from './megfetch.mjs';

const GAME_DIR = process.env.SWR_GAME || ['G:\\Program Files (x86)\\Steam\\steamapps\\common\\Star Wars Empire at War', 'D:\\SteamLibrary\\steamapps\\common\\Star Wars Empire at War'].find(p => fs.existsSync(p));
assert(GAME_DIR && fs.existsSync(GAME_DIR), 'EaW game install found');
const MOD = process.env.MOD || '';
installMegFetch(openGame(GAME_DIR, MOD ? [path.join(GAME_DIR, '../../workshop/content/32470', MOD)] : []));

const { loadGameData } = await import('../public/js/gamedata.js');
await loadGameData();
const { skirmishMaps } = await import('../public/js/ted.js');
const { DS_VARIANTS, findRaidMaps, isRaidMap } = await import('../public/js/game/sfmodes.js');
const { landMapFor } = await import('../public/js/game/sfland.js');
const { pickNextBallot, buildNextSetup } = await import('../public/js/game/sfscoreboard.js');

const raids = await findRaidMaps(),
  { space } = await skirmishMaps(),
  met = new Set();
if (!MOD) assert(raids.length > 1, 'the base game has land maps to raid');
for (const last of Object.keys(DS_VARIANTS)) {
  if (last === 'ground' && !raids.length) continue;
  for (let i = 0; i < 150; i++) {
    const from = last === 'ground' ? raids[i % raids.length] : space[i % space.length],
      cards = await pickNextBallot(from, 'deep_strike', last),
      targets = cards.map(c => c.variant);
    assert(cards.length, 'there are cards');
    assert(targets.every(t => DS_VARIANTS[t]), `after ${last}: ${targets}`);
    // (a game with no land map has only two others: its third card is any of its three)
    assert((raids.length ? targets : targets.slice(0, 2)).every(t => t !== last), `after ${last}: ${targets}`);
    if (cards.length === 3) {
      if (raids.length) assert.equal(new Set(targets).size, 3, `a target each: ${targets}`);
      if (raids.length && last !== 'ground') assert(targets.includes('ground'), `after ${last}, a ground base: ${targets}`);
    }
    for (const c of cards) {
      assert.equal(isRaidMap(c.mapFile), c.variant === 'ground', `${c.variant} on ${c.mapFile}`);
      if (c.variant === 'ground') {
        assert(raids.includes(c.mapFile), `${c.mapFile} is a map of this game`);
        met.add(c.mapFile);
      }
      // (what the battle before was fought over does not come along; the host's setting for the weather does)
      const next = buildNextSetup({ starfighterMode: 'deep_strike', mapFile: from, players: [], sfOptions: { variant: last, attackerTeam: 1, landMap: raids[0], landSeed: 7, dsWeather: 'none', weatherNow: 'rain' } }, c, false, null);
      assert.deepEqual(next.sfOptions, { attackerTeam: 1, dsWeather: 'none', variant: c.variant });
      if (c.variant === 'ground') assert.equal(landMapFor(next, null, raids), c.mapFile, 'the battle is over the land map of its card');
    }
  }
}
assert.deepEqual([...met].sort(), [...raids].sort(), 'every land map comes up');
assert((await pickNextBallot(space[0], 'flash_action')).every(c => !c.variant && !isRaidMap(c.mapFile)), 'another mode has no target and no land map');
console.log(`sf next battle: ok (${MOD || 'base'}: ${raids.length} land maps)`);
process.exit(0);
