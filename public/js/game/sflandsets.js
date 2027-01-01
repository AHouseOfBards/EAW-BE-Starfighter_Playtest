// What the first phase of a raid on a ground base (sflandraid.js) is about: the base's anti-aircraft guns, or four of
// something else it needs. One kind a battle, by the battle's seed or as the host asks. All kinds have the same hull,
// places and tickets, and what is lost with them is only said. Where it is not the guns, the base has no large ones, and
// small guns stand round each of the four.
import { db } from '../gamedata.js';
import { SMALL_GUN, baseOf, ownBase } from './sflandbase.js';

const words = (title, one, many, down, lost = 'DOWN') => ({
  mark: one,
  news: [`A ${one}`, many],
  atk: { title: 'RAID THE ENEMY BASE', sub: `DESTROY ITS ${many}`, goal: `DESTROY THE ${many}` },
  def: { title: 'DEFEND THE BASE', sub: `PROTECT ITS ${many}`, goal: `PROTECT THE ${many}` },
  // (what the next phase's title says of it, on each side)
  down: [`THEIR ${down} ${lost}`, `WE LOST OUR ${down.replace(/ (IS|ARE)$/, '')}`],
  label: title
});

// `model`: a prop every one of these games has, `scale`: how large it is made, and `lift`: how far its foot is under its origin
// (at the model's own size).
export const SETS = {
  guns: {
    ...words('Anti-aircraft guns', 'AA GUN', 'ANTI-AIRCRAFT GUNS', 'GUNS ARE'),
    news: ['AN ANTI-AIRCRAFT GUN', 'ANTI-AIRCRAFT GUNS']
  },
  cells: { ...words('Power cells', 'POWER CELL', 'POWER CELLS', 'POWER IS'), model: 'W_GENERIC_GENERATOR.ALO', scale: 1, lift: 57 },
  comms: { ...words('Comms stations', 'COMMS STATION', 'COMMS STATIONS', 'COMMS ARE'), model: 'W_UPLINK_STATION.ALO', scale: 0.8 },
  fuel: { ...words('Fuel tanks', 'FUEL TANK', 'FUEL TANKS', 'FUEL IS', 'GONE'), model: 'W_FUEL_CELL_3.ALO', scale: 0.9 }
};

// What the host can ask for (setup.sfOptions.raidSet), in the order the settings show it.
export const SET_WISHES = [['', 'Random'], ...Object.entries(SETS).map(([k, s]) => [k, s.label])];
export const setWish = v => (SETS[v] ? v : '');
export const setLabel = v => SET_WISHES.find(([k]) => k === setWish(v))[1];
export const SET_NOTE = 'Some factions only have anti-aircraft guns.';

// The kinds side `faction` can have. (`sets` of a base of its own: which of them suit it, sflandbase.js)
export const setsOf = faction => {
  const own = ownBase(faction)?.sets;
  return Object.keys(SETS).filter(k => k === 'guns' || !own || own.includes(k));
};

// The one this battle has.
export function pickSet(wish, faction, seed) {
  const all = setsOf(faction);
  if (setWish(wish)) return all.includes(wish) ? wish : 'guns';
  // (a number of its own, not the simulation's)
  let s = Math.imul((seed >>> 0) ^ 0x5e75f125, 2654435761) >>> 0;
  s = Math.imul(s ^ (s >>> 15), 0x85ebca6b) >>> 0;
  return all[((s ^ (s >>> 13)) >>> 0) % all.length];
}

// The land type side `faction` has for stage 1 with `set`: its gun, or that prop as a building.
export function firstOf(set, faction) {
  const base = baseOf(faction),
    S = SETS[set];
  if (!S?.model) return base[0];
  const name = `SF_First_${set}`;
  if (!db.type(name) && db.type(base[1]))
    db.derive(name, db.type(base[1]), {
      Land_Model_Name: S.model,
      Scale_Factor: S.scale,
      Land_Damage_Thresholds: '',
      Land_Damage_Alternates: '',
      Text_ID: '',
      // (no text of the game's names it: sfnotices.js)
      SF_Name: S.mark
    });
  return name;
}

// Whether the buildings of `stage` on raid map `land` are guns.
export const gunsAt = (land, stage) => stage === SMALL_GUN || (stage === 1 && (land?.first || 'guns') === 'guns');
// How a destroyed one lies that has no wreck of its own, or undefined: [how far it leans (degrees), how much of its height
// is under the ground].
export const fallOf = (land, s) => {
  const own = ownBase(s.faction)?.falls;
  return gunsAt(land, s.stage) ? undefined : s.stage === 1 ? [9, 0.3] : own && (own[s.stage] || [6, 0.16]);
};
