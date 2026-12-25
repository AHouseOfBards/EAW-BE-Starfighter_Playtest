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
    // its tunnels, for computer pilots (sflandways.js): the corners of the line down the middle, how round they are, the
    // floor's height at both ends, width and height
    ways: [
      { name: '1a', w: 120, h: 95, r: 260, z: [-240, -300], p: [[-2560, -1600], [-1700, -1620], [-1050, -1950], [-400, -2050], [185, -1880]] },
      { name: '1b', w: 120, h: 95, r: 200, z: [-300, -330], p: [[560, -1880], [900, -1880], [1160, -1560], [1500, -1480]] },
      { name: '1c', w: 110, h: 90, r: 200, z: [-330, -415], p: [[1500, -1480], [1840, -1250], [1950, -740]] },
      { name: '1d', w: 120, h: 95, r: 200, z: [-330, -415], p: [[1500, -1480], [2050, -1650], [2735, -1350]] },
      { name: '2a', w: 130, h: 110, r: 200, z: [-305, -330], p: [[2050, 3130], [2150, 2500], [1820, 2000], [1800, 1700]] },
      { name: '2b', w: 110, h: 90, r: 200, z: [-330, -415], p: [[1800, 1700], [1500, 1250], [1400, 500], [1500, -260]] },
      { name: '2c', w: 130, h: 110, r: 200, z: [-330, -305], p: [[1800, 1700], [2400, 1250], [2900, 1050], [3330, 1200]] },
      { name: '3a', w: 130, h: 100, r: 200, z: [-305, -340], p: [[-3350, 1725], [-3350, 1200], [-3100, 750]] },
      { name: '3b', w: 130, h: 100, r: 200, z: [-340, -415], p: [[-3100, 750], [-3200, 250], [-2950, -260]] },
      { name: '3c', w: 120, h: 95, r: 200, z: [-340, -305], p: [[-3100, 750], [-2500, 600], [-1800, 850]] },
      { name: '4a', w: 120, h: 95, r: 200, z: [-575, -470], p: [[420, -3010], [700, -3600], [1500, -3900]] },
      { name: '4b', w: 120, h: 95, r: 150, z: [-470, -415], p: [[1500, -3900], [2150, -3850], [2620, -3620], [2560, -2955]] }
    ],
    kinds: { CUT: 480, ROOFS: 6, TOWER: 6, MARK: 6 },
    others: { SPEEDER: 3 },
    // its flying traffic (sflandtraffic.js)
    lanes: [
      // in by the Long Cut, off up Temple Reach
      { p: [[-9000, -620], [-1230, -620], [-1100, -420], [-3950, 7100]], r: 260, z: -130, speed: 74, gap: 90 },
      // from the Senate through the Portal, out by the Long Cut
      { p: [[-1000, -7200], [330, -1900], [560, -380], [-9000, -380]], r: 260, z: -215, speed: 74, gap: 90 }
    ]
  }
};
// Which side of the middle (-1 or 1: left or right) the side `index` has. On a map of our own the raid always comes from the left.
export const sideOf = (world, index) => ((index === 0) === !world.sfLand?.turned ? -1 : 1);
// Whether `o` is one of the pieces of such a map.
export const isOurs = o => /^SF_CO_/.test(o.type?.name || '');
export const madeOf = file => MADE[String(file || '').toUpperCase()] || null;

// The line through the corners `p` ([x, y] each), rounded to radius `r`.
export function rounded(p, r) {
  const out = [p[0]];
  for (let i = 1; i < p.length - 1; i++) {
    const q = p[i],
      a = [p[i - 1][0] - q[0], p[i - 1][1] - q[1]],
      b = [p[i + 1][0] - q[0], p[i + 1][1] - q[1]],
      la = Math.hypot(...a),
      lb = Math.hypot(...b),
      t = Math.PI - Math.acos(Math.max(-1, Math.min(1, (a[0] * b[0] + a[1] * b[1]) / la / lb))),
      h = Math.tan(t / 2);
    if (t < 0.02) {
      out.push(q);
      continue;
    }
    const d = Math.min(r * h, la * 0.49, lb * 0.49),
      n = Math.max(3, Math.ceil(t * 12)),
      s = [q[0] + (a[0] / la) * d, q[1] + (a[1] / la) * d],
      e = [q[0] + (b[0] / lb) * d, q[1] + (b[1] / lb) * d];
    // (a parabola through both ends: as near an arc as makes no difference here)
    for (let k = 0; k <= n; k++) {
      const u = k / n,
        v = 1 - u;
      out.push([v * v * s[0] + 2 * u * v * q[0] + u * u * e[0], v * v * s[1] + 2 * u * v * q[1] + u * u * e[1]]);
    }
  }
  out.push(p.at(-1));
  return out;
}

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
