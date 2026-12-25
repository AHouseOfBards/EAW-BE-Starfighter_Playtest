// Land maps of our own, made whole: their ground, everything on it, its pictures and its sky are files that come with the
// game (tools/coruscant makes them), which no mod can change. This is what the battle has to know of each.
import { db, ObjType } from '../gamedata.js';

// `floor`: how far under the battle's middle height its lowest ground lies. `haze`: from where to where what is far off
// fades (units). `low`: a haze that lies at the bottom of its canyons: how thick there, how many units up it is thinner by
// 1/e, its colour. `ceiling`: over the highest ground. `near`: how far off its pieces are drawn whole, then plainer, then
// as plain as they get. `kinds`: its pieces, those that come in three (_F, _G: far off, further).
export const MADE = {
  'SF_CO_CORUSCANT.TED': {
    name: 'Coruscant',
    ground: 1,
    height: 1,
    half: 4600,
    margin: 5000,
    look: 150,
    made: true,
    floor: -300,
    ceiling: 1900,
    haze: [1500, 9000],
    low: [0.0075, 75, [0.55, 0.38, 0.28]],
    near: [900, 1500],
    // (its base has no place of its own yet: it stands out of the way)
    sites: [[4300, 4000], [3000, -4000], [3000, -2700], [3000, 2700], [3000, 4000], [4300, -4000], [4300, -2700], [4300, 2700]],
    kinds: { FRONT: 10, ROOFS: 6, BRIDGE: 1, TOWER: 6, STREET: 1, DEPTHS: 2 },
    others: { SPEEDER: 3 },
    // its flying traffic (sflandtraffic.js)
    lanes: [{ along: 'x', at: -60, z: 66, from: -9000, to: 9000, way: 1, speed: 74, gap: 52 }]
  }
};
export const madeOf = file => MADE[String(file || '').toUpperCase()] || null;

// Even numbers from 0 to 1, the same ones on every page for the same `seed`.
export const rand = seed => {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

const kind = name => {
  if (db.types.has(name)) return;
  const base = new ObjType('Prop', name);
  db.derive(name, base, { Land_Model_Name: name + '.ALO', Scale_Factor: 1 });
};
// Makes the types of the pieces of map `file`, which the map names.
export function madeTypes(file) {
  const M = madeOf(file);
  if (!M) return;
  for (const [k, n] of Object.entries(M.kinds)) for (let i = 0; i < n; i++) kind('SF_CO_' + k + i);
  for (const [k, n] of Object.entries(M.others)) for (let i = 0; i < n; i++) kind('SF_CO_' + k + i);
  kind('SF_CO_SKY');
}
