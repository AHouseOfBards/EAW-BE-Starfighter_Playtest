// In the Starfighter modes a stray hit on a craft from a ship gun that cannot aim at craft lands no harder than the
// ship's heaviest gun that can: the base game's Underworld starbase main cannon, Thrawn's Revenge's Aggressor super ion
// cannon and Remake's Subjugator ion cannons are not instant kills. A gun that can aim at craft is never capped.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { openGame } from './megfs.mjs';
import { modDirs, hasMod, REMAKES } from './sf-mods.mjs';

const GAME_DIR =
  process.env.SWR_GAME ||
  ['G:\\Program Files (x86)\\Steam\\steamapps\\common\\Star Wars Empire at War', 'D:\\SteamLibrary\\steamapps\\common\\Star Wars Empire at War'].find(p =>
    fs.existsSync(p)
  );
assert(GAME_DIR && fs.existsSync(GAME_DIR), 'EaW game install found');
const WORKSHOP = process.env.SWR_WORKSHOP || path.join(GAME_DIR, '..', '..', 'workshop', 'content', '32470');

const MOD = process.argv[2];
if (MOD === undefined) {
  // one process per game: the game data is loaded once per process
  const { execFileSync } = await import('node:child_process');
  const ids = ['1976399102', '1129810972', '1125571106', '1770851727', '1886416517', '1463042552', ...REMAKES].filter(id => hasMod(WORKSHOP, id));
  const self = import.meta.filename || new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1');
  for (const id of ['base', ...ids]) execFileSync(process.execPath, [self, id], { stdio: 'inherit' });
  console.log(`sf stray cap: ok (base${ids.length ? ', ' + ids.join(', ') : ''})`);
  process.exit(0);
}

const archive = openGame(GAME_DIR, MOD === 'base' ? [] : modDirs(WORKSHOP, MOD));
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
const { db, loadGameData } = await import('../public/js/gamedata.js');
await loadGameData();
const { strayCapVsFighter } = await import('../public/js/game/sfshipguns.js');
const { World } = await import('../public/js/game/sim.js');
const restricted = (...a) => World.prototype.restricted.apply(world, a);
const world = { restricted };
const CASES = {
  base: ['Underworld_Star_Base_5', 'HP_Underworld_L3_Station_Main_Cannon', 'Z95_Headhunter'],
  1125571106: ['Skirmish_Aggressor_Star_Destroyer', 'HP_Aggressor_SuperIon', 'X-Wing'],
  1770851727: ['Subjugator_Zann', 'HP_SBJZ_ICT_01', 'X-Wing']
};
const c = CASES[MOD];
if (!c) {
  console.log(`  ${MOD}: no stray-cap case`);
  process.exit(0);
}
const [shipName, bigName, craftName] = c;
const ship = db.type(shipName),
  craftType = db.type(craftName) || [...db.types.values()].find(t => t.categories?.().has?.('FIGHTER'));
assert(ship && craftType, `${MOD}: ${shipName} and a craft found`);
const hardpoints = ship
  .list('HardPoints')
  .map(n => db.hardpoint(n))
  .filter(Boolean)
  .map(def => {
    const proj = db.type(def.str('Fire_Projectile_Type'));
    return { name: def.name, isWeapon: !!proj, proj, projDamage: def.num('Projectile_Damage', 0), restrict: new Set(def.list('Fire_Category_Restrictions').map(x => x.toUpperCase())) };
  });
const big = hardpoints.find(h => (h.name || '').toUpperCase() === bigName.toUpperCase()) || hardpoints.find(h => h.proj && h.proj.name === db.hardpoint(bigName).str('Fire_Projectile_Type'));
assert(big?.proj, `${MOD}: ${bigName} on ${shipName}`);
const craft = { type: craftType, sizeClass: craftType.str?.('Size_Class') || '' };
assert(restricted(big, craft), `${MOD}: ${bigName} cannot aim at ${craftType.name}`);
const from = { hardpoints };
const raw = big.projDamage || big.proj.num('Projectile_Damage', 0);
const cap = strayCapVsFighter(world, from, craft, big.proj, raw);
const aimers = hardpoints.filter(h => h.isWeapon && !restricted(h, craft) && /TORPEDO|MISSILE|BOMB|ROCKET/i.test(h.proj.name) === false);
const top = Math.max(...aimers.map(h => h.projDamage || h.proj.num('Projectile_Damage', 0)));
assert(cap > 0 && cap < raw, `${MOD}: ${bigName} (${raw}) capped on a craft (${cap})`);
assert.equal(cap, top, `${MOD}: capped at the ship's heaviest gun that can aim at craft`);
const normal = aimers[0];
assert.equal(strayCapVsFighter(world, from, craft, normal.proj, 1e9), 0, `${MOD}: a gun that can aim at craft is not capped`);
console.log(`  ${MOD}: ${shipName} ${bigName} ${raw} -> ${cap} on a craft`);
