// The key systems of a Deep Strike target: what each is called.
const kindOf = h => String(h.kind || h.def?.name || '');

// What a pilot is told a system is (its mark, and the part of a ship a target lock is on). First by its kind, which every
// mod gives in the engine's own words, then for a gun by its name and by what it fires: a mod's own guns have names of
// their own, and no name is given that the mod does not use itself. (starfighter-names.md lists them.)
const PART_NAMES = [
    [/ENGINE/i, 'ENGINES'],
    [/SHIELD_GENERATOR/i, 'SHIELDS'],
    [/FIGHTER_BAY|HANGAR/i, 'HANGAR'],
    [/GRAVITY_WELL/i, 'GRAVITY WELL'],
    [/TRACTOR_BEAM/i, 'TRACTOR BEAM']
  ],
  GUN_NAMES = [
    [/DOVIN|BASAL/i, 'DOVIN BASAL'],
    [/SHIELD_LEECH/i, 'SHIELD LEECH'],
    [/COMM_ARRAY|COMMS|COMMUNICATION/i, 'COMMS ARRAY'],
    [/(^|_)MAC(?=_|$|\d)/i, 'MAC'],
    [/PLASMA_LANCE|PROJECTOR|_BFG/i, 'ENERGY PROJECTOR'],
    [/SUPER_?LASER|(^|_)AXIAL/i, 'SUPERLASER'],
    [/TORP/i, 'TORPEDOES'],
    [/MISSILE|ROCKET|ARCHER|SHIVA|CONC/i, 'MISSILES'],
    [/PLASMA/i, 'PLASMA CANNON'],
    [/MEGAMASER/i, 'MEGAMASER'],
    [/(^|_)ION(?=_|CANNON|$)/i, 'ION CANNON'],
    [/MASS_?DRIVER|RAILGUN/i, 'MASS DRIVER'],
    [/TURBO|(^|_)TL(?=_|$)/i, 'TURBOLASER'],
    [/LASER|(^|_)LC(?=_|$)/i, 'LASER CANNON'],
    [/MAIN_CANNON/i, 'MAIN CANNON']
  ];
export function systemName(h) {
  const kind = kindOf(h);
  const part = PART_NAMES.find(([re]) => re.test(kind));
  if (part) return part[1];
  // (a gun's own name first: a mod's shots can be named after another's. Its kind last: it is only the engine's nearest)
  for (const said of [h.def?.name, h.proj?.name, kind]) {
    const gun = GUN_NAMES.find(([re]) => re.test(said || ''));
    if (gun) return gun[1];
  }
  // (what is no gun and no system is plating: a mod's own piece of the hull)
  return /WEAPON/i.test(kind) ? 'GUN' : /(^|_)BRIDGE(?=_|$|\d)/i.test(h.def?.name || '') ? 'BRIDGE' : 'HULL';
}
