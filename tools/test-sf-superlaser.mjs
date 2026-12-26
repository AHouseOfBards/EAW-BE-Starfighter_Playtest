// Superlasers are off in the Starfighter modes, in the base game and under each supported mod that is installed: every
// ship with a Super_Laser ability (whether our faction table fields it or not) is refused it in a Starfighter battle, and
// the beam never starts.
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
  console.log(`sf superlaser: ok (base${ids.length ? ', ' + ids.join(', ') : ''})`);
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
const A = await import('../public/js/game/abilities.js');

assert(A.SF_OFF_ABILITIES.has('SUPER_LASER'), 'superlasers are on the Starfighter list of abilities that do not work');

// every space unit type of this game with a Super_Laser ability
const armed = [];
for (const t of db.types.values()) {
  if (!/^(SpaceUnit|UniqueUnit|SpecialStructure|StarBase)$/i.test(t.tag || '')) continue;
  let defs;
  try {
    defs = A.parseAbilities(t);
  } catch {
    continue;
  }
  if (defs.some(d => d.kind === 'SUPER_LASER')) armed.push({ t, defs });
}

const world = sf => ({
  starfighterMode: sf,
  time: 0,
  campaign: null,
  marketOf: () => null,
  powerOverrides: null
});
for (const { t, defs } of armed) {
  const unit = { type: t, x: 0, y: 0, z: 0, abilities: defs.map(def => ({ def, active: false, timer: 0, cooldown: 0, data: null, auto: true, pend: false })) };
  const r = A.useAbility(world(true), unit, 'SUPER_LASER', true, { x: 100, y: 0, z: 0, type: t });
  assert.equal(r, 'Not available', `${MOD} ${t.name}: superlaser refused in a Starfighter battle`);
  assert(!unit.abilities.find(s => s.def.kind === 'SUPER_LASER').active, `${MOD} ${t.name}: superlaser never starts`);
}
console.log(`  ${MOD}: ${armed.length} ships with a superlaser, all refused (${armed.map(a => a.t.name).join(', ') || 'none'})`);
