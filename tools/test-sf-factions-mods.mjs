// The Starfighter faction table under each supported mod that is installed (skipped for a mod that is not): the mod is
// found, each of its factions is offered (every slot filled from the mod's own ships, the fighter rule met), its craft
// fly our archetypes at our squadron sizes, and its ships take their lengths from the table.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { openGame } from './megfs.mjs';

const GAME_DIR =
  process.env.SWR_GAME ||
  ['G:\\Program Files (x86)\\Steam\\steamapps\\common\\Star Wars Empire at War', 'D:\\SteamLibrary\\steamapps\\common\\Star Wars Empire at War'].find(p =>
    fs.existsSync(p)
  );
assert(GAME_DIR && fs.existsSync(GAME_DIR), 'EaW game install found');
const WORKSHOP = process.env.SWR_WORKSHOP || path.join(GAME_DIR, '..', '..', 'workshop', 'content', '32470');

const MOD = process.argv[2];
if (!MOD) {
  // one process per mod: the game data is loaded once per process
  const { execFileSync } = await import('node:child_process');
  const ids = ['1976399102', '1125571106', '1770851727'];
  const have = ids.filter(id => fs.existsSync(path.join(WORKSHOP, id)));
  for (const id of have) execFileSync(process.execPath, [import.meta.filename || new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1'), id], { stdio: 'inherit' });
  console.log(`sf factions under mods: ok (${have.length ? have.join(', ') : 'none installed, skipped'})`);
  process.exit(0);
}

const archive = openGame(GAME_DIR, [path.join(WORKSHOP, MOD)]);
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
const F = await import('../public/js/game/sffactions.js');
const D = await import('../public/js/game/starfighterdefs.js');
const { sfShipScale, UNITS_PER_METRE } = await import('../public/js/game/shipscale.js');

assert.equal(F.sfSource(), MOD, `${MOD}: found by its marker`);
const src = F.SF_SOURCES[MOD];
for (const fac of Object.keys(src.factions)) {
  const offer = F.sfFactionOffer(fac);
  assert(offer.ok, `${MOD} ${fac}: offered (${offer.missing.join(', ')})`);
  const fleet = F.fleetForFaction(fac);
  assert.equal(fleet.source, MOD, `${MOD} ${fac}: its own ships`);
  for (const slot of [...F.SF_SLOTS, ...F.SF_EXTRA_SLOTS]) for (const e of fleet.ships[slot] || []) assert(db.type(Array.isArray(e) ? e[0] : e), `${MOD} ${fac} ${slot}: ${e} in the mod`);
  for (const r of F.rosterForFaction(fac)) {
    const sq = db.type(r.key);
    const lead = db.type(sq.list('Squadron_Units')[0]) || sq;
    assert(lead._sfArch, `${MOD} ${fac}: ${r.key} flies an archetype`);
    const size = D.squadSizeFor(sq, lead);
    assert(size && size <= 7, `${MOD} ${fac}: ${r.key} at our squadron size (${size})`);
  }
  // a ship the table gives a length is drawn at it
  const cap = db.type(fleet.flagship);
  const box = { min: { y: -50 }, max: { y: 50 } };
  const metres = cap._sfLengthM || 100 * cap.num('Scale_Factor', 1) * (cap._sfModelMetres || 0);
  assert(metres > 0, `${MOD} ${fac}: ${fleet.flagship} has a length`);
  assert(Math.abs(sfShipScale(null, cap, box) * 100 - metres * UNITS_PER_METRE) < 1e-6, `${MOD} ${fac}: drawn at its length`);
  assert(cap._sfSpeedScale > 0 && cap._sfSpeedScale < 1, `${MOD} ${fac}: flies at the base game's pace`);
}
// a playable faction the table has no row for under this mod is turned away (Thrawn's Revenge's Hapes)
if (MOD === '1125571106') assert(!F.sfFactionOffer('Hapes_Consortium').ok, 'Hapes is not offered');
console.log(`  ${src.label}: ${Object.keys(src.factions).join(', ')} offered`);
