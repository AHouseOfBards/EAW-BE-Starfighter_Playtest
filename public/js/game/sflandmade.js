// Land maps of our own, made whole: their ground, everything on it, its pictures and its sky are files that come with the
// game (tools/coruscant makes them), which no mod can change. This is what the battle has to know of each.
import { db, ObjType } from '../gamedata.js';

// `floor`: how far under the battle's middle height its lowest ground lies. `haze`: from where to where what is far off
// fades (units). `low`: a haze that lies at the bottom of its canyons: how thick there, how many units up it is thinner by
// 1/e, its colour, and from what height that counts (`foot`). `ceiling`: over the highest ground. `near`: how far off its
// pieces are drawn whole, then plainer, then as plain as they get, where they come in three (_F, _G: far off, further).
// `kinds`: its pieces.
export const MADE = {
  'SF_CO_CORUSCANT.TED': {
    name: 'Coruscant',
    ground: 1,
    height: 1,
    half: 4600,
    margin: 5000,
    look: 80,
    clear: 90,
    made: true,
    // (height 0: the plates the low city stands on; the deepest place lies this far under them)
    floor: -760,
    ceiling: 1900,
    haze: [1500, 9000],
    low: [0.0012, 150, [0.55, 0.38, 0.28]],
    foot: -432,
    // the raid's base: the command center, two generators, four guns, and what stands about them
    sites: [[2000, 350], [1500, 2450], [1500, -2200], [-450, 2450], [250, 560], [-350, -1350], [-900, -3500]],
    around: [[2650, 150], [2650, 550], [2550, 900], [2150, 920], [2950, 350]],
    kinds: { CUT: 480, ROOFS: 6, TOWER: 6, MARK: 6 },
    others: { SPEEDER: 3 },
    // its flying traffic (sflandtraffic.js)
    lanes: [
      { along: 'x', at: -620, z: -130, from: -9000, to: 9000, way: 1, speed: 74, gap: 90 },
      { along: 'x', at: -380, z: -215, from: -9000, to: 9000, way: -1, speed: 74, gap: 90 }
    ]
  }
};
// Which side of the middle (-1 or 1: left or right) the side `index` has. On a map of our own the raid always comes from the left.
export const sideOf = (world, index) => ((index === 0) === !world.sfLand?.turned ? -1 : 1);
// Whether `o` is one of the pieces of such a map.
export const isOurs = o => /^SF_CO_/.test(o.type?.name || '');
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
