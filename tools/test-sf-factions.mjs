import assert from 'node:assert/strict';
import fs from 'node:fs';
import { openGame } from './megfs.mjs';

const GAME_DIR =
  process.env.SWR_GAME ||
  ['G:\\Program Files (x86)\\Steam\\steamapps\\common\\Star Wars Empire at War', 'D:\\SteamLibrary\\steamapps\\common\\Star Wars Empire at War'].find(p =>
    fs.existsSync(p)
  );
assert(GAME_DIR && fs.existsSync(GAME_DIR), 'EaW game install found');

const archive = openGame(GAME_DIR, []);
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

const THREE = await import('../public/vendor/three/build/three.module.js');
const { db, loadGameData } = await import('../public/js/gamedata.js');
await loadGameData();
// The Starfighter faction table (sffactions.js): every base-game faction fills every slot and meets the fighter rule,
// the modes' older fleet fields come out as they always were, and a slot's pick stays in its class and is seeded.
const { seedSim } = await import('../public/js/game/simrandom.js');
const F = await import('../public/js/game/sffactions.js');

for (const fac of ['Rebel', 'Empire', 'Underworld']) {
  const offer = F.sfFactionOffer(fac);
  assert(offer.ok, `${fac} can be offered: ${offer.missing.join(', ')}`);
  const fleet = F.fleetForFaction(fac);
  for (const slot of F.SF_SLOTS) for (const e of fleet.ships[slot]) assert(db.type(Array.isArray(e) ? e[0] : e), `${fac} ${slot}: ${e} is in the game`);
  const kinds = {};
  for (const r of F.rosterForFaction(fac)) kinds[r.kind] = (kinds[r.kind] || 0) + 1;
  assert.deepEqual(kinds, { multirole: 2, interceptor: 2, bomber: 2, hero: 2 }, `${fac}: 2 multirole, 2 interceptor, 2 bomber, 2 hero`);
  assert.equal(F.rosterForFaction(fac).filter(r => !r.bp).length, 4, `${fac}: four free craft`);
  assert.equal(F.rosterForFaction(fac).filter(r => r.elite).length, 2, `${fac}: two Elite craft`);
}
// the older fields, exactly as the modes have used them
const legacy = {
  REBEL: { flagship: 'Calamari_Cruiser', lightFrigate: 'Nebulon_B_Frigate', heavyFrigate: 'Alliance_Assault_Frigate', escort: 'Corellian_Corvette', raider: 'Corellian_Gunboat', convoy: 'Gallofree_Transport', cruiser: 'Marauder_Missile_Cruiser', command: 'Home_One', station: 'Rebel_Star_Base_5' },
  EMPIRE: { flagship: 'Star_Destroyer', lightFrigate: 'Acclamator_Assault_Ship', heavyFrigate: 'Victory_Destroyer', escort: 'Tartan_Patrol_Cruiser', raider: 'Broadside_Class_Cruiser', convoy: 'Imperial_ATAT_Barge', cruiser: 'Broadside_Class_Cruiser', command: 'Executor_Super_Star_Destroyer', station: 'Empire_Star_Base_5' },
  UNDERWORLD: { flagship: 'Kedalbe_Battleship', lightFrigate: 'Interceptor4_Frigate', heavyFrigate: 'Vengeance_Frigate', escort: 'Crusader_Gunship', raider: 'Marauder_Underworld', convoy: 'Underworld_Vehicle_Transport', cruiser: 'Marauder_Underworld', command: null, station: 'Underworld_Star_Base_5' }
};
for (const [k, want] of Object.entries(legacy)) for (const [f, v] of Object.entries(want)) assert.equal(F.FACTION_FLEETS[k][f], v, `${k}.${f}`);
assert.equal(F.fleetForFaction('Empire'), F.fleetForFaction('EMPIRE'), 'one fleet object per faction');
assert.equal(F.callsignsForFaction('Empire')[0], 'Obsidian Two', 'callsigns by faction');
assert.equal(F.sfSource(), 'base', 'no mod: the base game');
// a slot with several ships: weighted, seeded, never outside the slot
const test = { ships: { capital: [['A', 2], ['B', 1]] } };
seedSim(7);
const a = Array.from({ length: 300 }, () => F.pickShip(test, 'capital'));
seedSim(7);
const b = Array.from({ length: 300 }, () => F.pickShip(test, 'capital'));
assert.deepEqual(a, b, 'the same seed, the same picks');
const nA = a.filter(x => x === 'A').length;
assert(a.every(x => x === 'A' || x === 'B') && nA > 160 && nA < 240, `weighted about 2:1 (${nA}/300)`);
assert.equal(F.pickShip(F.fleetForFaction('Rebel'), 'capital'), 'Calamari_Cruiser', 'a one-ship slot is that ship');
// archetypes: a mod craft flies one of our profiles at our squadron size; a twelve-craft squadron no table names comes
// down to a bomber's or a multirole's size; a base-game squadron is left as it is
const D = await import('../public/js/game/sfdefs.js');
const { shipRoleProfile } = await import('../public/js/game/sfpilotadapter.js');
const fake = (n, cats) => ({ name: 'Fake', list: k => (k === 'Squadron_Units' ? Array(n).fill('Fake_Craft') : []), categories: () => new Set(cats) });
assert.equal(D.squadSizeFor(fake(12, []), fake(1, ['FIGHTER'])), 5, 'a big squadron: multirole size');
assert.equal(D.squadSizeFor(fake(12, []), fake(1, ['BOMBER'])), 3, 'a big bomber squadron: bomber size');
assert.equal(D.squadSizeFor(db.type('TIE_Fighter_Squadron'), db.type('TIE_Fighter')), null, 'a base-game squadron keeps its size');
const craft = fake(1, ['FIGHTER']);
D.setCraftArchetype(craft, 'interceptor', { tweak: { sfEffSpeed: 7 } });
const prof = D.starfighterProfileForType(craft);
assert.equal(prof.id, 'interceptor', 'an archetype flies its base profile');
assert.equal(prof.sfEffSpeed, 7, 'with its tweak');
assert.equal(D.STARFIGHTER_PROFILES.interceptor.sfEffSpeed !== 7, true, 'the base profile is untouched');
assert.equal(D.squadSizeFor(fake(12, []), craft), 7, 'an unshielded interceptor flies as many as the TIE Interceptor');
const shielded = fake(1, ['FIGHTER']);
D.setCraftArchetype(shielded, 'interceptor', { tweak: { sfShield: 35 } });
assert.equal(D.squadSizeFor(fake(12, []), shielded), 5, 'a shielded one flies the archetype size');
const { isBomberType } = await import('../public/js/game/sfstats.js');
assert(isBomberType(db.type('TIE_Defender_Squadron')) && isBomberType(db.type('Y-Wing_Squadron')) && !isBomberType(db.type('Rebel_X-Wing_Squadron')), 'bomber kinds from the table');
// every mod row, read as data (the mods need not be installed): its source's factions name rows that have it, every
// slot is filled, the fighter rule holds, every craft has an archetype and every ship a length
const { SHIP_LENGTH_M } = await import('../public/js/game/sfshipscale.js');
for (const [src, s] of Object.entries(F.SF_SOURCES)) {
  if (src === 'base') continue;
  assert(s.marker, `${src}: a marker type`);
  for (const id of Object.values(s.factions)) {
    const row = F.SF_FACTIONS[id] && F.kinRow(F.SF_FACTIONS[id], src);
    assert(row, `${src}: ${id} has a row`);
    assert.equal(F.SF_FACTIONS[id].callsigns?.length, 16, `${src} ${id}: 16 callsigns`);
    for (const slot of [...F.SF_SLOTS, ...F.SF_EXTRA_SLOTS]) {
      if (F.SF_SLOTS.includes(slot)) assert(row[slot]?.length, `${src} ${id}: ${slot} filled`);
      for (const e of row[slot] || []) {
        const n = Array.isArray(e) ? e[0] : e;
        assert(row.lengths?.[n] || SHIP_LENGTH_M[n] || s.modelMetres, `${src} ${id}: ${n} has a length`);
      }
    }
    const kinds = {};
    for (const r of row.roster) kinds[r.kind] = (kinds[r.kind] || 0) + 1;
    assert.deepEqual(kinds, { multirole: 2, interceptor: 2, bomber: 2, hero: 2 }, `${src} ${id}: 2/2/2/2`);
    assert.equal(row.roster.filter(r => !r.bp).length, 4, `${src} ${id}: four free craft`);
    for (const k of [...row.roster.map(r => r.key), ...row.aiFighters, ...row.aiBombers]) assert(D.SF_ARCHETYPES[row.crafts?.[k]?.arch], `${src} ${id}: ${k} has an archetype`);
  }
}
assert.equal(F.sfIdentity('Empire', '1976399102'), 'REPUBLIC', "Fall of the Republic's Empire is the Republic");
assert.equal(F.sfIdentity('Rebel', '1976399102'), 'CIS', "and its Rebels the Confederacy");
assert.equal(F.sfIdentity('Hutt_Cartels', '1976399102'), 'HUTTS');
assert.equal(F.sfIdentity('Empire', '1129810972'), 'REPUBLIC', "Republic at War's Empire is the Republic");
assert.equal(F.sfIdentity('Rebel', '1129810972'), 'CIS', 'and its Rebels the Confederacy');
// what the menus offer: factions with a whole fleet (or all, where none has one), a pick that is not offered swapped for
// one that is and is not the other side's; the picks themselves are left alone, and asking marks no types
{
  const all = ['Rebel', 'Empire', 'Underworld'];
  assert.deepEqual(F.sfFactionsOf(all), all, 'the base game offers all three');
  const row = F.SF_FACTIONS.ZANN.sources.base,
    was = row.roster;
  row.roster = was.slice(0, 2);
  const picks = ['Underworld', 'Rebel'];
  assert.deepEqual(F.sfFactionsOf(all), ['Rebel', 'Empire'], 'one without its craft is not offered');
  assert.deepEqual(F.sfPicks(picks, all), ['Empire', 'Rebel'], 'and a side that picked it gets another, not the other side\'s');
  assert.deepEqual(picks, ['Underworld', 'Rebel'], 'the picks stay for the other modes');
  row.roster = was;
  assert.deepEqual(F.sfPicks(picks, all), picks, 'an offered pick is kept');
  assert.deepEqual(F.sfFactionsOf([]), [], 'no factions, none offered');
}
// missiles the faction table gives one craft: on that craft only, and an Elite keeps its edge with them
{
  const c = fake(1, ['FIGHTER']);
  D.setCraftArchetype(c, 'interceptor', { elite: true, missiles: 6 });
  const p = D.starfighterProfileForType(c),
    base = D.STARFIGHTER_PROFILES.interceptor;
  assert(p.canTorp && p.ordnanceKind === 'missile' && p.torpMax === 6, 'six missiles');
  assert(p.sfShield >= 38 && p.laserDmg > base.laserDmg, "an Elite's edge");
  assert(!base.canTorp && base.torpMax === 0, 'the archetype has none');
  // and torpedoes, where the archetype has missiles
  const e = fake(2, ['FIGHTER']);
  D.setCraftArchetype(e, 'shieldedInterceptor', { elite: true, torpedoes: 6 });
  const t = D.starfighterProfileForType(e);
  assert(t.canTorp && t.ordnanceKind === 'torpedo' && t.torpMax === 6 && t.torpLockTime > 0, 'six torpedoes, which take a lock');
  assert(t.laserDmg > D.STARFIGHTER_PROFILES.awing.laserDmg, "an Elite's edge with them");
  // how the AI flies a craft is by its name, unless its row says `flownAs`
  const flown = (name, row) => {
    const v = { ...fake(3, ['FIGHTER']), name };
    D.setCraftArchetype(v, 'multirole', row);
    return shipRoleProfile({ type: v }).role;
  };
  assert.equal(flown('Starviper'), 'interceptor');
  assert.equal(flown('Starviper', { flownAs: 'fighter' }), 'fighter', 'its row before its name');
}
console.log('sf factions: ok (base game rows full, fighter rule, older fields unchanged, seeded weighted picks, mod rows complete)');
