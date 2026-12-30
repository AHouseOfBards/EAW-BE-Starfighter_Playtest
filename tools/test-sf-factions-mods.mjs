// The Starfighter faction table under each supported mod that is installed (skipped for a mod that is not): the mod is
// found, each of its factions is offered (every slot filled from the mod's own ships, the fighter rule met), its craft
// fly our archetypes at our squadron sizes, and its ships take their lengths from the table.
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
if (!MOD) {
  // one process per mod: the game data is loaded once per process
  const { execFileSync } = await import('node:child_process');
  const ids = ['1976399102', '1129810972', '1125571106', '1770851727', '2712013423', '1397421866', '1886416517', '1463042552', ...REMAKES];
  const have = ids.filter(id => hasMod(WORKSHOP, id));
  for (const id of have) execFileSync(process.execPath, [import.meta.filename || new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1'), id], { stdio: 'inherit' });
  console.log(`sf factions under mods: ok (${have.length ? have.join(', ') : 'none installed, skipped'})`);
  process.exit(0);
}

const archive = openGame(GAME_DIR, modDirs(WORKSHOP, MOD));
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
const D = await import('../public/js/game/sfdefs.js');
const { sfShipScale, UNITS_PER_METRE } = await import('../public/js/game/sfshipscale.js');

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
    // every bomber flies the bombers' speed (no slower than the B-wing), and no other craft is as slow as the fastest of them
    const p = D.starfighterProfileForType(lead),
      pace = D.craftPace(p),
      { ywing, bwing } = D.STARFIGHTER_PROFILES;
    if (['bomber', 'heavyBomber'].includes(lead._sfArch)) assert(D.isBomberProfile(p) && pace >= D.craftPace(bwing) && pace <= D.craftPace(ywing), `${MOD} ${fac}: ${r.key} at a bomber's speed (${pace})`);
    else assert(pace > D.craftPace(ywing), `${MOD} ${fac}: ${r.key} is faster than any bomber (${pace})`);
  }
  // a ship the table gives a length is drawn at it
  const cap = db.type(fleet.flagship);
  const box = { min: { y: -50 }, max: { y: 50 } };
  const metres = cap._sfLengthM || 100 * cap.num('Scale_Factor', 1) * (cap._sfModelMetres || 0);
  assert(metres > 0, `${MOD} ${fac}: ${fleet.flagship} has a length`);
  assert(Math.abs(sfShipScale(null, cap, box) * 100 - metres * UNITS_PER_METRE) < 1e-6, `${MOD} ${fac}: drawn at its length`);
  assert(cap._sfSpeedScale > 0 && cap._sfSpeedScale < 1, `${MOD} ${fac}: flies at the base game's pace`);
}
// Fall of the Republic and Remake craft fly the base game's numbers of their role (user, 2026-12-04)
const gunsOf = key => {
  const sq = db.type(key),
    p = D.starfighterProfileForType(db.type(sq.list('Squadron_Units')[0]) || sq);
  return { id: p.id, canTorp: !!p.canTorp, dps: +(p.laserDmg / p.fireCd).toFixed(2), size: D.squadSizeFor(sq, db.type(sq.list('Squadron_Units')[0])) };
};
const baseDps = id => +(D.STARFIGHTER_PROFILES[id].laserDmg / D.STARFIGHTER_PROFILES[id].fireCd).toFixed(2);
if (MOD === '1976399102') {
  F.fleetForFaction('Empire');
  F.fleetForFaction('Rebel');
  assert.equal(gunsOf('Clone_Z95_Headhunter_Squadron_Buildable').id, 'z95', 'FotR Clone Z-95 flies the Z-95');
  const torrent = gunsOf('Torrent_Squadron_Buildable');
  assert(torrent.id === 'awing' && !torrent.canTorp, 'FotR V-19 Torrent flies the A-wing (the Rebel interceptor), with its linked shot and no missiles');
  const hyena = gunsOf('Hyena_Squadron_Buildable');
  assert(hyena.id === 'tiebomber' && hyena.size === 4, 'FotR Hyena flies the TIE Bomber, four to a wing');
  assert.equal(gunsOf('TriFighter_Squadron_Buildable').size, 7, 'FotR Tri-fighter: seven, unshielded');
}
if (MOD === '1129810972') {
  // these craft are called in flight what the Hangar calls them
  const { displayName } = await import('../public/js/game/sfnotices.js');
  for (const key of ['Tri_Droid_Squadron', 'P38_Squadron', 'Fanblade_Fighter']) {
    const name = F.rosterForFaction('Rebel').find(r => r.key === key).name.toUpperCase();
    for (const k of [key, db.type(key).list('Squadron_Units')?.[0] || key]) assert.equal(displayName(db.type(k)), name, `Republic at War ${k}: called ${name}`);
  }
}
if (MOD === '1770851727') {
  for (const f of ['Rebel', 'Empire', 'Underworld']) F.fleetForFaction(f);
  for (const [key, role] of [['TIE_Fighter_Squadron', 'light'], ['TIE_Interceptor_Squadron', 'interceptor'], ['XG1_Starwing_Squadron', 'xwing'], ['Rihkxyrk_Squadron', 'xwing'], ['Arc-170_Squadron_U', 'xwing'], ['V-Wing_Squadron_R', 'awing'], ['V-Wing_Squadron_U', 'awing'], ['StarViper_Squadron_U', 'awing']])
    assert.equal(gunsOf(key).dps, baseDps(role), `Remake ${key}: its role's guns`);
}
// no craft pitches or rolls slower than the base game's in the Starfighter modes, whatever the mod's own Max_Lift says
{
  const { World } = await import('../public/js/game/sim.js');
  const baseLift = (4 * 1.2 * 30 * Math.PI) / 180,
    baseRoll = (5 * 1.2 * 30 * Math.PI) / 180;
  let n = 0;
  for (const fac of Object.keys(src.factions)) {
    F.fleetForFaction(fac);
    for (const r of F.rosterForFaction(fac)) {
      const sq = db.type(r.key),
        lead = db.type(sq.list('Squadron_Units')[0]) || sq,
        fly = World.prototype.flight.call(null, { type: lead, isFighter: true, world: { starfighterMode: {} } });
      assert(fly.lift >= baseLift - 1e-9 && fly.roll >= baseRoll - 1e-9, `${MOD} ${lead.name}: pitches and rolls as the base game's craft do`);
      n++;
    }
  }
  assert(n > 0, `${MOD}: craft checked`);
}
// a playable faction the table has no row for under this mod is turned away (Thrawn's Revenge's Hapes)
if (MOD === '1125571106') assert(!F.sfFactionOffer('Hapes_Consortium').ok, 'Hapes is not offered');
console.log(`  ${src.label}: ${Object.keys(src.factions).join(', ')} offered`);
