// What a ground base's raid (sflandraid.js) is made of, in the base game and in every mod: a side's own anti-aircraft gun,
// shield generator, command center and other buildings, the gun's shot, and the kind of thing they are in space.
import { db } from '../gamedata.js';
import { SF_SOURCES, sfIdentity, sfSource } from './sffactions.js';

// The land models each side's base is built of, best first: its gun, its shield generator, its command center, and what
// stands about that. By its fleet's name (sffactions.js). They are looked for in the game being played, among what it has
// for that side first (no game has all of them, and most share a generator between sides: then each side takes another of
// the shared ones, so that no two bases look alike).
const REBELS = [
    ['RB_AA-TURRET'],
    ['RB_SHIELD-GENERATOR', 'DSS-02_SHIELD_GENERATOR'],
    ['RB_COMMANDCENTER'],
    ['RB_INFANTRYBARRACKS', 'RB_HEAVYVEHICLEFACTORY', 'RB_LIGHTVEHICLEFACTORY']
  ],
  EMPIRE = [
    ['EB_AATURRET'],
    ['EB_GRAVCONTROLGEN', 'SLD-14_SHIELD_GENERATOR', 'NB_BASESHIELDGEN'],
    ['EB_COMMANDCENTER'],
    ['EB_INFANTRYBARRACKS', 'EB_VEHICLEFACTORY', 'EB_LIGHTFACTORY', 'EB_MEGAADVANCEDWEAPONS']
  ],
  UNDERWORLD = [
    ['UB_TURRETMST50'],
    ['UB_GRAVCONTROLGEN', 'NB_BASESHIELDGEN'],
    ['UB_PALACE'],
    ['UB_BARRACKS', 'UB_HEAVYFACTORY', 'UB_DROIDWORKS', 'UB_BUNKER']
  ],
  BUILT = {
    REBELLION: REBELS,
    NEWREPUBLIC: REBELS,
    EMPIRE,
    ZANN: UNDERWORLD,
    BLACK_SUN: UNDERWORLD,
    MANDALORIANS: [...UNDERWORLD.slice(0, 3), ['MB_ADVBARRACKS', ...UNDERWORLD[3]]],
    // (each part's first is Fall of the Republic's, the next Republic at War's)
    CIS: [
      ['SEPERATIST_ANTI_AIRCRAFT_TURRET', 'SEB_TURRET_AA'],
      ['SLD-14_SHIELD_GENERATOR', 'SEB_POWER_GENERATOR'],
      ['CIS_LOCAL_GOVERNMENT', 'SEB_COMMAND_CENTER'],
      ['CIS_INFANTRY_FACTORY', 'CIS_HEAVY_FACTORY', 'CIS_DROID_VEHICLE_FACTORY', 'SEB_DROID_FACTORY', 'SEB_HEAVYFACTORY', 'SEB_LIGHTVEHICLE_FACTORY']
    ],
    REPUBLIC: [
      ['REPUBLIC_ANTI_AIRCRAFT_TURRET', 'REB_TURRET_AA'],
      ['DSS-02_SHIELD_GENERATOR'],
      ['REPUBLIC_GOVERNMENT_OFFICE', 'REB_PLANET_ADMIN'],
      ['REPUBLIC_BARRACKS', 'REPUBLIC_HEAVY_FACTORY', 'REPUBLIC_LIGHT_FACTORY', 'REB_CLONE_BARRACKS', 'REB_HEAVY_FACTORY', 'REB_LIGHT_FACTORY']
    ]
  };
// The small guns about a base's generators and command center are numbered as if they were a raid's fourth stage, but no
// stage is about them.
export const SMALL_GUN = 4;
// A side's small gun, by the model of its anti-aircraft gun.
const SMALL = {
  'RB_AA-TURRET': 'RB_TURRET',
  EB_AATURRET: 'EB_INFANTRYTURRET',
  UB_TURRETMST50: 'UB_TURRETPTL05',
  SEPERATIST_ANTI_AIRCRAFT_TURRET: 'SEPERATIST_ANTI_INFANTRY_TURRET',
  REPUBLIC_ANTI_AIRCRAFT_TURRET: 'REPUBLIC_ANTI_INFANTRY_TURRET',
  SEB_TURRET_AA: 'SEB_TURRET_AI',
  REB_TURRET_AA: 'REB_AI_TURRET'
};
// Sides whose base is made of what their mod has, by type and not by model: `parts` as above, by name. `made`: types it
// has not, each from one it has with other properties (a building at another size, or a thing it has only the model of).
// `wide`: how far across a stage's buildings are at least, where not as the raid has it (RAID.stages). `gun`: what its gun
// has that its own type does not say (`SF_Mouth`: it is a living thing, with no turret to turn, and spits from its top). `small`: the same for its small guns, and `type`, which they are. `shot`: what it fires. `fields`: the ground vehicles that fight about it
// (sflandfight.js), each with its shot, where its companies have the base game's too. `falls`: its buildings have no wrecks
// of their own, so a destroyed one lies broken and burnt where it stood (sflandraid.js tendBase, sflanddress.js): by stage,
// how far it leans (degrees) and how much of its height is under the ground, where not as the others. `sink`:
// how deep a stage's stand in the ground, where they bring a floor of their own that would end in a hard edge. `shield`: its colour,
// where not its shield generator's. `grown`: its base is alive: it stands on the bare ground, with no slabs, crates or cables.
// `floor`: what its buildings stand on where not on poured concrete: smooth curved plates
// of the metal `color`, with a line of `light` round their edge; `none`: stages whose buildings have a foot of their own and
// stand on the bare ground; `all`: its guns and vehicles have one too, and those on concrete the map has (sflandfloor.js). `parked`: what stands in rows about the base instead of sandbags and crates.
// `power`: false where its buildings and guns have none for a hit to drain. Halo's plasma takes a target's power before its
// hull, and would do nothing else to them for minutes; other games' ion guns drain it as they always have.
// `sets`: what else than guns its first phase can be about, where not all of sflandsets.js.
// `skins`: pictures its vehicles wear instead of their own in a raid (sflandskin.js). `paints`: its pictures in other paint (the same).
const OWN = {
  // Humanity's Retaliation. The UNSC's guns are its anti-aircraft Scorpions with four autocannons, its command center the
  // air command with the control tower. Its own shield generator is still the Rebels', white and red: this is the game's
  // plain reactor.
  UNSC: {
    power: false,
    floor: { all: true },
    sets: ['comms', 'fuel'], // (its shield generators are the reactor)
    parts: ['UNSC_SCORPION_SUNDEVIL', 'SF_UNSC_Reactor', 'SF_UNSC_Command', ['SF_UNSC_Barracks', 'SF_UNSC_Foundry', 'SF_UNSC_Mammoth', 'UNSC_PELICAN']],
    small: { type: 'Rebel_Anti_Infantry_Turret' },
    made: {
      SF_UNSC_Reactor: ['Power_Generator_R', { Land_Model_Name: 'W_GENERIC_GENERATOR.ALO', Scale_Factor: 2, Land_Damage_Thresholds: '', Land_Damage_Alternates: '' }],
      SF_UNSC_Command: ['UNSC_LIGHT_AIR_COMMAND', { Scale_Factor: 3.6 }],
      SF_UNSC_Barracks: ['UNSC_TACTICAL_BARRACKS', { Scale_Factor: 0.8 }],
      SF_UNSC_Foundry: ['UNSC_HEAVY_VEHICLE_FOUNDRY', { Scale_Factor: 0.9 }],
      SF_UNSC_Mammoth: ['UNSC_MAMMOTH', { Scale_Factor: 3 }]
    },
    wide: { 2: 0 },
    sink: { 3: 1.6 },
    gun: { Barrel_Bone_Name: 'Barrel_01', SFXEvent_Fire: 'Unit_UNSC_M40_SUNDEVIL' },
    shot: 'Proj_UNSC_M910_RAMPART',
    fields: { UNSC_SCORPION_TANK: 'Proj_UNSC_GAUSS', UNSC_SCORPION_GRIZZLY: 'Proj_UNSC_GAUSS', UNSC_Warthog: 'Proj_UNSC_GAUSS', UNSC_COBRA: 'Proj_UNSC_GAUSS', AT_ST_Walker: 'Proj_UNSC_GAUSS' },
    // (its small gun is all but black, and its shape was lost)
    paints: { EV_JUGGERNAUT: { gain: [1.1, 0.9, 0.9], base: [54, 56, 44], flat: true }, EV_JUGGERNAUT_WHEEL: { gain: [1.2, 1, 1.1], base: [38, 38, 34], flat: true } },
    falls: {}
  },
  // The Covenant's command center is a grounded corvette: the mod's own model for each of its citadels and temples. The
  // mod has no shield generator for it: this is its plasma tower, made the size of a building.
  COVENANT: {
    power: false,
    sets: [],
    parts: ['COVN_AA_WRAITH', 'SF_COVN_Pylon', 'SF_COVN_Citadel', ['SF_COVN_Scarab', 'SF_COVN_Hall', 'SF_COVN_Foundry', 'SF_COVN_Works']],
    // (the mod has the model of its plasma turret and no such turret)
    small: { type: 'SF_COVN_Turret', SFXEvent_Fire: 'Unit_COVN_AA_TYRANT_38', SF_Tip: 'FP_01' },
    made: {
      SF_COVN_AA_Plasma: ['Proj_Covie_Fighter_Plasma_Cannon', {}],
      SF_COVN_Turret: ['Empire_Anti_Infantry_Turret', { Land_Model_Name: 'COVN_HEAVYPLASMATURRETBASE.ALO', Scale_Factor: 5, Turret_Bone_Name: 'TURRET', Barrel_Bone_Name: 'BARREL', Text_ID: 'TEXT_PLASMA_TURRET', Land_Damage_Thresholds: '', Land_Damage_Alternates: '' }],
      SF_COVN_Pylon: ['Power_Generator_E', { Land_Model_Name: 'COVN_HEAVYPLASMATURRETBASE.ALO', Scale_Factor: 22, Land_Damage_Thresholds: '', Land_Damage_Alternates: '' }],
      SF_COVN_Citadel: ['COVN_CAPITAL', { Scale_Factor: 2.4, Land_Damage_Thresholds: '', Land_Damage_Alternates: '' }],
      SF_COVN_Scarab: ['AT_AA_Walker', { Scale_Factor: 6 }],
      SF_COVN_Hall: ['COVN_ADVANCED_HALL', { Scale_Factor: 1.7 }],
      SF_COVN_Foundry: ['COVN_LIGHT_VEHICLE_FOUNDRY', { Scale_Factor: 1.4 }],
      SF_COVN_Works: ['COVN_HEAVY_VEHICLE_FOUNDRY', { Scale_Factor: 1.2 }],
      SF_COVN_Ghost: ['Prop_Crate01', { Land_Model_Name: 'COVN_GHOST.ALO', Scale_Factor: 2 }]
    },
    // (the mod has no crates or barrels of the Covenant's)
    parked: ['SF_COVN_Ghost'],
    wide: { 2: 0 },
    shield: [0.66, 0.36, 1],
    floor: { color: [0.25, 0.215, 0.32], light: [0.34, 0.2, 0.8], all: true },
    gun: { SFXEvent_Fire: 'Unit_COVN_AA_TYRANT_38' },
    shot: 'SF_COVN_AA_Plasma',
    fields: { SPMAT_Walker: 'Proj_Covie_Fighter_Plasma_Cannon', COVN_AA_WRAITH: 'Proj_Covie_Fighter_Plasma_Cannon', AT_AA_Walker: 'Proj_Covie_Plasma_Beam_Platform' },
    // (the mod's own picture of the anti-aircraft Wraith is red: here it wears the purple one of the rest of its army. Both
    // have parts with no picture at all, black)
    skins: { COVN_AA_WRAITH: 'EV_SPMAT', EV_SPMAT: 'EV_SPMAT' },
    // (its turret's bare metal is grey under a purple shell)
    paints: { 'HEAVYPLASMA_BASE COLOR_FINAL': { gain: [0.74, 0.62, 1] } },
    falls: { 2: [16, 0.08] }
  }
};
// (a mod's own bases by model, `bases` in its source, can end with the same fields but `parts` and `made`)
export const ownBase = faction => OWN[sfIdentity(faction)] || SF_SOURCES[sfSource()]?.bases?.[String(faction || '').toUpperCase()]?.[PARTS + 1] || null;

const LIKE = [/^(?!UC_)\w+_Anti_?Air(craft)?_Turret(_[A-Z])?$/i, /^Power_Generator(_[A-Z])?$/i, /^(?!UC_)\w*(Command_Center(_[A-Z])?|Ground_Palace)$/i],
  PARTS = 3;

const stands = t => !!t?.str('Land_Model_Name'),
  sidesOf = t => t.str('Affiliation').toUpperCase().split(/[\s,|]+/).filter(Boolean),
  fileOf = t => t.str('Land_Model_Name').toUpperCase().replace(/\.ALO$/, ''),
  // (a building itself: no prop, marker, vehicle, place to build one, or story's copy)
  isBuilding = t => stands(t) && /structure/i.test(t.tag) && !/^(cin|multi|template)/i.test(t.tag) && !/^UC_|template|build_pad|dummy|spawner/i.test(t.name),
  found = new Map();

// The names of the types side `faction` has its base of: [gun, generator, command center, [what stands about it], small gun
// (undefined: it has none)].
export function baseOf(faction) {
  const F = String(faction || '').toUpperCase(),
    key = F + '|' + (sfIdentity(faction) || '');
  if (found.has(key)) return found.get(key);
  const own = ownBase(faction);
  if (own?.parts) {
    for (const [name, [from, props]] of Object.entries(own.made)) if (db.type(from)) db.derive(name, db.type(from), props);
    const base = own.parts.map(n => (Array.isArray(n) ? n.filter(k => stands(db.type(k))) : stands(db.type(n)) ? n : undefined));
    base[PARTS + 1] = stands(db.type(own.small?.type)) ? own.small.type : undefined;
    if (base.slice(0, PARTS).every(Boolean)) found.set(key, base);
    return base;
  }
  const all = [...db.types.values()].filter(isBuilding),
    parts = SF_SOURCES[sfSource()]?.bases?.[F] || BUILT[sfIdentity(faction)] || (F.startsWith('EMPIRE') ? EMPIRE : F.startsWith('UNDERWORLD') ? UNDERWORLD : REBELS),
    // the one with that model that is most this side's own
    built = file => {
      const like = all.filter(t => fileOf(t) === file),
        rank = t => {
          const s = sidesOf(t);
          return (s.includes(F) ? 0 : 1000) + s.length;
        };
      return like.sort((a, b) => rank(a) - rank(b) || (a.name < b.name ? -1 : 1))[0] || null;
    },
    base = parts.slice(0, PARTS).map((files, k) => {
      const like = all.filter(t => LIKE[k].test(t.name));
      return (files.map(built).find(Boolean) || like.find(t => sidesOf(t).includes(F)) || like[0])?.name;
    });
  base.push(parts[PARTS].map(built).filter(Boolean).slice(0, 3).map(t => t.name));
  const gun = db.type(base[0]);
  base.push(gun && built(SMALL[fileOf(gun)])?.name);
  // (before the game's data is in there are none)
  if (base.slice(0, PARTS).every(Boolean)) found.set(key, base);
  return base;
}

// What its buildings are in space: a fixed thing with no guns of its own (`null`: this game has none to go by).
let still = null;
export function stillType() {
  if (still && db.type(still.name) === still) return still;
  return (still =
    db.type('Empire_Defense_Satellite_Laser') ||
    [...db.types.values()].find(t => /DUMMY_ORBITAL_STRUCTURE/i.test(t.str('SpaceBehavior')) && /defense_satellite/i.test(t.name) && t.num('Tactical_Health', 0) > 0) ||
    null);
}

// Its anti-aircraft gun's shot: a small laser bolt, green for the Empire's and those like it, blue for the Republic's where
// its game has one, else red.
export function gunShot(faction) {
  const mine = db.type(ownBase(faction)?.shot || SF_SOURCES[sfSource()]?.turretShot?.[String(faction || '').toUpperCase()] || '');
  if (mine) return mine;
  const F = String(faction || '').toUpperCase(),
    lasers = [...db.types.values()].filter(t => /laser/i.test(t.name) && t.num('Max_Speed', 0) > 0 && /laser/i.test(t.str('Projectile_Category')));
  for (const colour of [sfIdentity(faction) === 'REPUBLIC' ? 'Blue' : null, F.startsWith('EMPIRE') || sfIdentity(faction) === 'EMPIRE' ? 'Green' : 'Red']) {
    const own =
      colour &&
      (db.type(`Proj_Ship_Small_Laser_Cannon_${colour}`) ||
        lasers.find(t => new RegExp(`(small|fighter|light).*${colour}|${colour}.*(small|fighter|light)`, 'i').test(t.name)) ||
        lasers.find(t => new RegExp(colour, 'i').test(t.name)));
    if (own) return own;
  }
  return lasers[0] || null;
}

// Whether this game has all a raid needs.
export const raidReady = () => !!(stillType() && gunShot('') && baseOf('REBEL').slice(0, 3).every(Boolean));
