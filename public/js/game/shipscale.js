// How big fleet ships are in the starfighter modes: their on-screen length from their real length, at the scale the
// starfighters fly at, so a Star Destroyer is about 128 X-wings long, as it is in the films.
//
// Starfighters keep their own (EaW) sizes and set the scale: an X-wing model is 21 units long and an X-wing is 12.5 m,
// so a metre is 1.68 units. A ship in the table below is drawn at its length in metres times that. A ship not in the
// table keeps the size-class factor of sim.js; a structure not in it keeps its EaW size.
//
// The lengths are fitted to the common 9,200-unit space map, where a Star Destroyer is 2,688 units long, about 30% of
// the map. On a smaller map every fleet ship shrinks by the same share (the fighters do not), so the fleets still fit;
// a larger map keeps the canon sizes.

export const UNITS_PER_METRE = 1.68;
const REFERENCE_MAP = 9200;

// Lengths in metres. The film and Legends ships are their canon lengths; the EaW and Forces of Corruption designs
// (marked *) have no single canon length and are given one that keeps their place among their faction's ships.
export const SHIP_LENGTH_M = {
  // Empire
  Star_Destroyer: 1600,
  Victory_Destroyer: 900,
  Acclamator_Assault_Ship: 752,
  Broadside_Class_Cruiser: 300, // *
  Tartan_Patrol_Cruiser: 250,
  // Rebel Alliance
  Calamari_Cruiser: 1200,
  Alliance_Assault_Frigate: 700,
  Nebulon_B_Frigate: 300,
  Marauder_Missile_Cruiser: 195,
  Corellian_Corvette: 150,
  Corellian_Gunboat: 120,
  // Zann Consortium
  Kedalbe_Battleship: 1200, // *
  Vengeance_Frigate: 600, // *
  Interceptor4_Frigate: 350, // *
  Crusader_Gunship: 250, // *
  Marauder_Underworld: 195,
  Corellian_Corvette_Underworld: 150,
  // Deep Strike's Tech 5 starbases (*), and the wrecks they leave
  Empire_Star_Base_5: 1800,
  Empire_Star_Base_5_Death_Clone: 1800,
  Rebel_Star_Base_5: 1400,
  Rebel_Star_Base_5_Death_Clone: 1400,
  Underworld_Star_Base_5: 1400,
  Underworld_Star_Base_5_Death_Clone: 1400
};

// The share of its canon size every fleet ship is drawn at on this map (1 on the common map and larger ones).
export function sfMapFit(world) {
  if (!world?.min || !world?.max) return 1;
  const side = Math.min(world.max.x - world.min.x, world.max.y - world.min.y);
  return side > 0 ? Math.min(1, side / REFERENCE_MAP) : 1;
}

// The scale a fleet ship of `type`, whose model has bounding box `box` (forward along the model's y axis), is drawn at
// in a starfighter mode; 0 when its length is not in the table.
export function sfShipScale(world, type, box) {
  const metres = SHIP_LENGTH_M[type?.name];
  const modelLen = box ? box.max.y - box.min.y : 0;
  if (!metres || !(modelLen > 0)) return 0;
  return (metres * UNITS_PER_METRE * sfMapFit(world)) / modelLen;
}

// Weapon classes, by projectile name: how heavy a gun's shots look beside a medium turbolaser's.
const WEAPON_CLASSES = [
  [/MASS_DRIVER|SPINAL|PLASMA|SUPERLASER|GRAVITY|MAGNETIC/i, 2.0], // the Keldabe's and Vengeance's mass drivers and the like
  [/ION_CANNON_LARGE|HEAVY_ION/i, 1.5],
  [/HEAVY|LARGE_TURBO|_XL/i, 1.45],
  [/ION/i, 1.2],
  [/TURBOLASER/i, 1.0],
  [/LARGE_LASER/i, 0.8],
  [/MEDIUM_LASER/i, 0.62],
  [/LIGHT|SMALL|POINT_DEF|FLAK/i, 0.5]
];
const weaponClassOf = proj => {
  if (proj._sfClass !== undefined) return proj._sfClass;
  const n = String(proj.name || '');
  return (proj._sfClass = WEAPON_CLASSES.find(([re]) => re.test(n))?.[1] ?? 1);
};

// How much larger a fleet ship's shots (and their impacts) are drawn in a starfighter mode: as much larger as the ship
// itself is drawn than in the RTS, times its weapon's class, so a heavy turbolaser on a Star Destroyer throws a far
// heavier bolt than a Corvette's laser cannon. 1 for fighters and outside the modes.
export function sfWeaponVfx(shooter, proj) {
  if (!shooter || shooter.isFighter || !proj || !shooter.world?.starfighterMode) return 1;
  const base = shooter.type?.num('Scale_Factor', 1) || 1;
  const grow = Math.max(1, Math.min(5, (shooter.scale || base) / base));
  return grow * weaponClassOf(proj);
}
