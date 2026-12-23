// What a ground base's raid (sflandraid.js) is made of, in the base game and in every mod: a side's own anti-aircraft gun,
// shield generator, command center and other buildings, the gun's shot, and the kind of thing they are in space.
import { db } from '../gamedata.js';
import { sfIdentity } from './sffactions.js';

// By the start of the side's name: the base game's names, which most mods keep. A side that has none of its own here, by
// its name in their Affiliation, has the others of its game that say they are its; then these; then any.
const NAMED = {
  EMPIRE: ['Empire_Anti_Aircraft_Turret', 'Power_Generator_E', 'Imperial_Command_Center', ['E_Ground_Barracks', 'Secondary_Heavy_Factory_E', 'E_Ground_Barracks']],
  REBEL: ['Rebel_Anti_Aircraft_Turret', 'Power_Generator_R', 'Rebel_Command_Center', ['R_Ground_Barracks', 'Secondary_Heavy_Factory_R', 'R_Ground_Barracks']],
  UNDERWORLD: ['Pirate_Anti_Aircraft_Turret', 'Power_Generator_R', 'U_Ground_Palace', ['U_Ground_Barracks', 'U_Ground_Barracks']]
};
const LIKE = [/^(?!UC_)\w+_Anti_?Air(craft)?_Turret(_[A-Z])?$/i, /^Power_Generator(_[A-Z])?$/i, /^(?!UC_)\w*(Command_Center(_[A-Z])?|Ground_Palace)$/i];

const stands = t => !!t?.str('Land_Model_Name'),
  sidesOf = t => t.str('Affiliation').toUpperCase().split(/[\s,|]+/),
  found = new Map();

export function baseOf(faction) {
  const F = String(faction || '').toUpperCase();
  if (found.has(F)) return found.get(F);
  const named = NAMED[Object.keys(NAMED).find(k => F.startsWith(k))] || null,
    all = [...db.types.values()].filter(stands),
    base = LIKE.map((like, k) => {
      const own = named && db.type(named[k]),
        alike = all.filter(t => like.test(t.name));
      return (
        (stands(own) && (sidesOf(own).includes(F) ? own : null)) ||
        alike.find(t => sidesOf(t).includes(F)) ||
        (stands(own) && own) ||
        [NAMED.REBEL, NAMED.EMPIRE].map(n => db.type(n[k])).find(stands) ||
        alike[0] ||
        null
      )?.name;
    });
  // (what only stands about it: the same side's as its command center, where it has none by its own name)
  const about = (named || (/imperial|empire/i.test(base[2]) ? NAMED.EMPIRE : NAMED.REBEL))[3].filter(n => stands(db.type(n)));
  base.push(about);
  // (before the game's data is in there are none)
  if (base.slice(0, 3).every(Boolean)) found.set(F, base);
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

// Its anti-aircraft gun's shot: a small laser bolt, green for the Empire's and those like it, else red.
export function gunShot(faction) {
  const colour = String(faction || '').toUpperCase().startsWith('EMPIRE') ? 'GREEN' : 'RED',
    own = db.type(`Proj_Ship_Small_Laser_Cannon_${colour === 'GREEN' ? 'Green' : 'Red'}`);
  if (own) return own;
  const lasers = [...db.types.values()].filter(t => /laser/i.test(t.name) && t.num('Max_Speed', 0) > 0 && /laser/i.test(t.str('Projectile_Category')));
  return lasers.find(t => new RegExp(`(small|fighter|light).*${colour}|${colour}.*(small|fighter|light)`, 'i').test(t.name)) || lasers.find(t => new RegExp(colour, 'i').test(t.name)) || lasers[0] || null;
}

// Sides whose mod left the base game's buildings as they are, which would look out of place as theirs.
const NO_BASE = ['UNSC', 'COVENANT'];

// Whether this game has all a raid needs.
export const raidReady = () => !NO_BASE.includes(sfIdentity('Rebel')) && !!(stillType() && gunShot('') && baseOf('REBEL').slice(0, 3).every(Boolean));
