// Which land maps each game's and mod's ground raids are fought on: exactly the ones meant, all looked at. A mod can hold
// a file with another mod's map name, and that one nobody has seen.
//   node tools/test-sf-raid-maps.mjs [Workshop ID | base]      without one: the base game and every mod installed
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { openGame } from './megfs.mjs';
import { installMegFetch } from './megfetch.mjs';
import { modDirs, hasMod } from './sf-mods.mjs';

const BASE = ['GEONOSIS', 'DANTOOINE', 'ENDOR', 'KESSEL', 'MANDALORE', 'CORELLIA', 'HOTH'].map(n => `_MP_LAND_${n}.TED`),
  EAWX = ['HOTH_ECHO_BASE', 'UKIO', 'ALDHANI', 'TR_MOORJA', 'WISTRIL'].map(n => `_MP_LAND_${n}.TED`),
  REMAKE = ['AUTUMN FIELDS', 'MOS ALAMOS', 'WINTERSCAPE'].map(n => `L FRONTLINE ${n}.TED`);
const MEANT = {
  base: BASE,
  1125571106: EAWX, // Thrawn's Revenge
  1976399102: EAWX, // Fall of the Republic
  1770851727: REMAKE, // Remake 4.0
  2794270450: REMAKE, // Clone Wars Holdout Factions
  3689306867: ['BATTLE_AUTUMN_FIELDS', 'BATTLE MOS ALAMOS', 'BATTLE WINTERSCAPE'].map(n => `_MP_LAND_${n}.TED`), // Remake 5.0
  2712013423: BASE, // Battlefront Commander: GCW
  1397421866: BASE, // Awakening of the Rebellion
  1886416517: ['_MP_LAND_AIRBASE.TED', 'MP_LAND_TSAVO_HIGHWAY.TED', 'GC_FAR_ISLE_LAND.TED'], // Humanity's Retaliation: its own only
  1129810972: [...BASE, ...['UMBARA', 'CHRISTOPHSIS', 'RHEN_VAR', 'BOZ_PITY'].map(n => `_LAND_PLANET_${n}_02.TED`)] // Republic at War
};

const GAME_DIR =
  process.env.SWR_GAME ||
  ['G:\\Program Files (x86)\\Steam\\steamapps\\common\\Star Wars Empire at War', 'D:\\SteamLibrary\\steamapps\\common\\Star Wars Empire at War'].find(p =>
    fs.existsSync(p)
  );
assert(GAME_DIR && fs.existsSync(GAME_DIR), 'EaW game install found (set SWR_GAME)');
const WORKSHOP = process.env.SWR_WORKSHOP || path.join(GAME_DIR, '..', '..', 'workshop', 'content', '32470');

const MOD = process.argv[2];
if (MOD === undefined) {
  // one process per game: the game data is loaded once per process
  const { execFileSync } = await import('node:child_process');
  const ids = Object.keys(MEANT).filter(id => id === 'base' || hasMod(WORKSHOP, id));
  const self = import.meta.filename || new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1');
  for (const id of ids) execFileSync(process.execPath, [self, id], { stdio: 'inherit' });
  console.log(`sf raid maps: ok (${ids.join(', ')})`);
  process.exit(0);
}
assert(MEANT[MOD], `${MOD}: its raid maps are listed in this test`);
installMegFetch(openGame(GAME_DIR, modDirs(WORKSHOP, MOD)));
const { loadGameData } = await import('../public/js/gamedata.js');
await loadGameData();
const { findRaidMaps } = await import('../public/js/game/sfmodes.js');
assert.deepEqual([...(await findRaidMaps())].sort(), [...MEANT[MOD]].sort(), `${MOD}: ground raids are fought on the maps meant, and no others`);
console.log(`sf raid maps ${MOD}: ${MEANT[MOD].length}`);
process.exit(0);
