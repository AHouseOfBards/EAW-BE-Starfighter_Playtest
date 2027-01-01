// Land maps of our own, made whole: their ground, everything on it, its pictures and its sky are files that come with the
// game (tools/coruscant makes them), which no mod can change. This is what the battle has to know of each.
import { db, ObjType } from '../gamedata.js';
import { betaMap } from './sfbetamaps.js';

// `deepest`: how far under the battle's middle height its lowest ground lies. `haze`: from where to where what is far off
// fades (units). `low`: a haze that lies at the bottom of its canyons: how thick there, how many units up it is thinner by
// 1/e, its colour, and from what height that counts (`foot`). `depths`: another haze and shade further down
// (grounddepths.js). `mist`: layers of mist that lie level, from the top down (there too). `ceiling`: over the highest ground. `clouds`: how
// much higher than elsewhere they hang. `threes`: the
// CUT pieces that come in three (_F, _G: plainer, as plain as they get; all KIT pieces do), and how far off those are drawn;
// `bits`: from where its BIT pieces, small things nothing hits, are plainer, and from where they are not drawn at all.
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
    deepest: -1122,
    ceiling: 1900,
    // (how much higher its clouds hang than over open land, by the weather; fair ones less on the cloudiest days, sfcloudrule.js liftShare)
    clouds: { fair: 700, rain: 450, snow: 450 },
    haze: [1500, 12000],
    low: [0.00016, 1000, [0.31, 0.26, 0.24]],
    // (at the feet of its towers, in its canyons, and over the floor of both levels below)
    mist: [
      { at: 95, wide: 75, thick: 0.0011, tint: [0.45, 0.385, 0.36], warm: 1 },
      { at: -235, wide: 95, thick: 0.0008, tint: [0.25, 0.225, 0.235], warm: 0.4 },
      { at: -690, wide: 70, thick: 0.0008, tint: [0.075, 0.13, 0.15] },
      { at: -1075, wide: 45, thick: 0.0011, tint: [0.07, 0.115, 0.11] }
    ],
    // (from the plates down the haze and the shade go over into a cold, dark blue-green)
    // (the haze far off and at the foot of its sky, and what more of it there is toward the sun)
    sky: { haze: [0.52, 0.475, 0.47], warm: [0.38, 0.2, 0.02] },
    craft: 0.85,
    lamps: { windows: 0.4, strength: 1.25, signs: 0.95, glow: 1, lit: 0.3, streets: 0.95 },
    depths: { from: -40, to: -640, haze: [0.045, 0.105, 0.13], shade: [0.17, 0.27, 0.34] },
    // (the same by its other times of day, by the name of the map's light)
    times: {
      NOON: {
        sky: { haze: [0.6, 0.685, 0.77], warm: [0.09, 0.07, 0.03] },
        low: [0.00013, 1000, [0.42, 0.49, 0.55]],
        mist: [
          { at: 95, wide: 75, thick: 0.0009, tint: [0.6, 0.675, 0.74], warm: 1 },
          { at: -235, wide: 95, thick: 0.0008, tint: [0.42, 0.5, 0.56], warm: 0.5 },
          { at: -690, wide: 70, thick: 0.0008, tint: [0.11, 0.165, 0.19] },
          { at: -1075, wide: 45, thick: 0.0011, tint: [0.075, 0.12, 0.135] }
        ],
        lamps: { windows: 0.09, strength: 0.6, signs: 0.5, glow: 0.35, lit: 0, streets: 0.04 },
        depths: { from: -40, to: -760, haze: [0.095, 0.142, 0.17], shade: [0.27, 0.33, 0.38] }
      },
      NIGHT: {
        // (the city lights the haze that lies over it; its canyons are full of light, and over the dark roofs it is cold)
        sky: { haze: [0.3, 0.23, 0.2], warm: [0.01, 0.015, 0.03] },
        low: [0.00014, 600, [0.24, 0.17, 0.13]],
        mist: [
          { at: 95, wide: 70, thick: 0.0007, tint: [0.12, 0.125, 0.165], warm: 1 },
          { at: -260, wide: 95, thick: 0.0009, tint: [0.46, 0.25, 0.11] },
          { at: -690, wide: 70, thick: 0.0008, tint: [0.09, 0.13, 0.17] },
          { at: -1075, wide: 45, thick: 0.0012, tint: [0.16, 0.07, 0.05] }
        ],
        // (the light from all round has a least amount, in which a pale hull shone over the dark city)
        craft: 0.55,
        lamps: { windows: 0.7, strength: 1.2, signs: 1.15, glow: 1.6, lit: 0.45, streets: 1.15 },
        depths: { from: -40, to: -640, haze: [0.085, 0.066, 0.058], shade: [0.24, 0.25, 0.28] }
      }
    },
    foot: -1120,
    threes: { at: [1000, 2800], bits: [320, 1300], of: [730, 731, 212, 213, 214, 215, 216, 241, 242, 732, 243, 244, 265, 266, 733, 267, 268, 288, 289, 290, 291, 292, 313, 314, 315] },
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
      { name: '4a', w: 120, h: 95, r: 200, z: [-575, -470], p: [[333, -3075], [700, -3600], [1500, -3900]] },
      { name: '4b', w: 120, h: 95, r: 150, z: [-470, -415], p: [[1500, -3900], [2150, -3850], [2620, -3620], [2560, -2955]] },
      // the levels under the streets (`up`: whether there is a way up to the sky at either end)
      { name: 'A2a', w: 400, h: 322, r: 0, wide: true, up: [1, 1], z: [-780, -780], p: [[-3600, -500], [-2150, -500]] },
      { name: 'A2b', w: 400, h: 322, r: 0, wide: true, up: [1, 0], z: [-780, -780], p: [[-2150, -500], [-1100, -500]] },
      { name: 'A2c', w: 400, h: 322, r: 0, wide: true, up: [0, 1], z: [-780, -780], p: [[-1100, -500], [-150, -500]] },
      { name: 'A2d', w: 400, h: 322, r: 0, wide: true, up: [1, 0], z: [-780, -780], p: [[-150, -500], [700, -500]] },
      { name: 'A2e', w: 400, h: 322, r: 0, wide: true, up: [0, 1], z: [-780, -780], p: [[700, -500], [1650, -500]] },
      { name: 'A2f', w: 400, h: 322, r: 0, wide: true, up: [1, 1], z: [-780, -780], p: [[1650, -500], [2900, -500]] },
      { name: 'A2g', w: 400, h: 322, r: 0, wide: true, up: [1, 1], z: [-780, -780], p: [[2900, -500], [4150, -500]] },
      { name: 'B2a', w: 300, h: 322, r: 0, wide: true, up: [1, 1], z: [-668, -668], p: [[-2574, 3501], [-1836, 1498]] },
      { name: 'B2b', w: 300, h: 322, r: 0, wide: true, up: [1, 1], z: [-668, -704], p: [[-1836, 1498], [-1340, 152]] },
      { name: 'B2c', w: 300, h: 322, r: 0, wide: true, up: [1, 0], z: [-704, -780], p: [[-1340, 152], [-1100, -500]] },
      { name: 'C2a', w: 300, h: 322, r: 0, wide: true, up: [1, 1], z: [-668, -668], p: [[-172, -4151], [160, -2750]] },
      { name: 'C2b', w: 300, h: 322, r: 0, wide: true, up: [1, 1], z: [-668, -690], p: [[160, -2750], [520, -1252]] },
      { name: 'C2c', w: 300, h: 322, r: 0, wide: true, up: [1, 0], z: [-690, -780], p: [[520, -1252], [700, -500]] },
      { name: 'E2a', w: 260, h: 322, r: 0, wide: true, up: [1, 1], z: [-780, -780], p: [[160, -2750], [268, -2802], [377, -2853], [485, -2905], [593, -2956], [702, -3008], [810, -3060], [919, -3110], [1023, -3146]] },
      { name: 'E2b', w: 260, h: 322, r: 0, wide: true, up: [1, 1], z: [-780, -780], p: [[1023, -3146], [1141, -3168], [1260, -3182], [1379, -3197], [1498, -3212], [1618, -3220], [1737, -3210], [1909, -3160]] },
      { name: 'E2c', w: 260, h: 322, r: 0, wide: true, up: [1, 1], z: [-780, -780], p: [[1909, -3160], [2016, -3105], [2116, -3039], [2216, -2973], [2316, -2906], [2416, -2840], [2511, -2767], [2594, -2681], [2662, -2582], [2715, -2474], [2749, -2360], [2771, -2242], [2785, -2163]] },
      { name: 'E2d', w: 260, h: 322, r: 0, wide: true, up: [1, 0], z: [-780, -780], p: [[2785, -2163], [2805, -2045], [2826, -1926], [2846, -1808], [2867, -1690], [2888, -1572], [2900, -1452], [2900, -1332], [2900, -1212], [2900, -1092], [2900, -972], [2900, -852], [2900, -732], [2900, -612], [2900, -500]] },
      { name: 'A3a', w: 320, h: 314, r: 0, wide: true, up: [1, 1], z: [-1120, -1120], p: [[-3250, -500], [-1800, -500]] },
      { name: 'A3b', w: 320, h: 314, r: 0, wide: true, up: [1, 1], z: [-1120, -1120], p: [[-1800, -500], [200, -500]] },
      { name: 'A3c', w: 320, h: 314, r: 0, wide: true, up: [1, 0], z: [-1120, -1120], p: [[200, -500], [700, -500]] },
      { name: 'A3d', w: 320, h: 314, r: 0, wide: true, up: [0, 1], z: [-1120, -1120], p: [[700, -500], [2000, -500]] },
      { name: 'C3a', w: 240, h: 314, r: 0, wide: true, up: [1, 1], z: [-1120, -1120], p: [[160, -2750], [402, -1748]] },
      { name: 'C3b', w: 240, h: 314, r: 0, wide: true, up: [1, 0], z: [-1120, -1120], p: [[402, -1748], [700, -500]] }
    ],
    kinds: { CUT: 1100, KIT: 760, BIT: 60, ROOFS: 24, TOWER: 13, MARK: 6, DEEP: 80 },
    // its streets with more levels under them: the line down the middle, [x, y, height of the deck] each, and how wide.
    // Computer pilots keep over the decks unless they follow another down (sflandways.js); what is under them is drawn only
    // where it can be seen (sflandview.js).
    decks: [
      { w: 480, p: [[-9000, -500, -432], [9000, -500, -432]] },
      { w: 380, p: [[-3900, 7100, -320], [-1411, 345, -320], [-1190, -256, -432], [-1100, -500, -432]] },
      { w: 380, p: [[-900, -7200, -320], [491, -1375, -320], [640, -753, -432], [700, -500, -432]] },
      { w: 340, r: 760, p: [[160, -2750, -432], [1000, -3150, -432], [1800, -3250, -432], [2700, -2650, -432], [2900, -1500, -432], [2900, -500, -432]] }
    ],
    shafts: [{ x: 160, y: -2750, r: 380 }],
    others: { SPEEDER: 3 },
    // (people at two of its places, sflandfolk.js: SF_CO_FOLK.JSON says where)
    folk: true,
    // (what its works blow off, sflandvents.js: SF_CO_VENTS.JSON says where)
    vents: true,
    // (craft on its landing places, sflandberths.js: SF_CO_BERTHS.JSON says where)
    berths: true,
    // its flying traffic (sflandtraffic.js)
    lanes: [
      // in by the Long Cut, off up Temple Reach
      { p: [[-18000, -620], [-1130, -620], [-1000, -400], [-3820, 7100]], r: 260, z: -130, speed: 74, gap: 90 },
      // from the Senate through the Portal, out by the Long Cut (over the mouth of a way under the city on the right)
      { p: [[-790, -7200, -120], [571, -1500, -120], [838, -380, -215], [-18000, -380, -215]], r: 260, speed: 74, gap: 90 },
      // the freight on the second level of the Long Cut, and on the third
      { p: [[-5300, -635], [5300, -635]], z: -705, speed: 58, gap: 110 },
      { p: [[5300, -365], [-5300, -365]], z: -560, speed: 58, gap: 110 },
      { p: [[5300, -595], [-5300, -595]], z: -1000, speed: 46, gap: 120 },
      // down the Long Cut high over the decks (past the mouths of the ways under the city: whoever flies in or out has them free)
      { p: [[18000, -545, -240], [1700, -545, -240], [900, -545, -312], [-2790, -545, -312], [-3900, -545, -276], [-18000, -545, -276]], r: 200, side: 41, speed: 66, gap: 120 },
      // high and far out, layer over layer toward the horizon, between the outer towers; each runs on past where anyone can fly
      { p: [[-18000, -8300], [18000, -8300]], z: 420, speed: 92, gap: 230, far: 11000 },
      { p: [[18000, 7850], [-18000, 7850]], z: 420, speed: 92, gap: 230, far: 11000 },
      { p: [[-7400, 18000], [-7400, -18000]], z: 560, speed: 84, gap: 260, far: 11000 },
      { p: [[7600, -18000], [7600, 18000]], z: 560, speed: 84, gap: 260, far: 11000 },
      { p: [[18000, -7400], [-18000, -7400]], z: 700, speed: 98, gap: 290, far: 11000 },
      { p: [[-18000, 7150], [18000, 7150]], z: 700, speed: 98, gap: 290, far: 11000 }
    ]
  }
};
// Which side of the middle (-1 or 1: left or right) the side `index` has. On a map of our own the raid always comes from the left.
export const sideOf = (world, index) => ((index === 0) === !world.sfLand?.turned ? -1 : 1);
// Whether `o` is one of the pieces of such a map.
export const isOurs = o => /^SF_CO_/.test(o.type?.name || '');
// (only where the player has chosen it as a map to try out: sfbetamaps.js)
export const madeOf = file => (betaMap(file) && MADE[String(file || '').toUpperCase()]) || null;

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

// Whether the piece `t` ({ x, y, wide, top, bottom }) of a level under the streets of `land` can be seen from `eye`: it can
// from under the decks, from over one of its own streets, and from beside that as far down as the far wall lets one look.
export function deepSeen(land, t, eye) {
  const d = Math.hypot(t.x - eye.x, t.y - eye.y) - t.wide * 0.7;
  if (d > 5200 + Math.max(0, eye.z) * 2.5) return false;
  const lines = (land.deckLines ||= (land.opts.decks || []).map(q => ({ ...q, line: rounded(q.p, q.r || 0) })));
  // (into the levels that open into a great shaft, from over it or in it)
  for (const s of land.opts.shafts || []) if (Math.hypot(eye.x - s.x, eye.y - s.y) < s.r + Math.max(0, eye.z + 450) * 1.6 && Math.hypot(t.x - s.x, t.y - s.y) < 3600) return true;
  let aside = Infinity,
    wide = 0,
    deck = 0;
  for (const q of lines)
    for (let k = 1; k < q.line.length; k++) {
      const [a, b] = [q.line[k - 1], q.line[k]],
        dx = b[0] - a[0],
        dy = b[1] - a[1],
        // (only the stretch the piece is under)
        u = Math.max(0, Math.min(1, ((t.x - a[0]) * dx + (t.y - a[1]) * dy) / (dx * dx + dy * dy || 1))),
        off = Math.hypot(a[0] + dx * u - t.x, a[1] + dy * u - t.y);
      if (off > q.w / 2 + t.wide * 0.75) continue;
      const v = Math.hypot(eye.x - a[0] - dx * u, eye.y - a[1] - dy * u),
        along = Math.abs(((eye.x - a[0] - dx * u) * dx + (eye.y - a[1] - dy * u) * dy) / (Math.hypot(dx, dy) || 1)),
        o = Math.sqrt(Math.max(0, v * v - along * along)) - q.w / 2;
      if (o < aside) [aside, wide, deck] = [o, q.w, q.p[0][2]];
    }
  // (the deck hides a level far off along the street: its openings are seen too flat)
  if (eye.z < deck + 60) return d < (eye.z < deck ? 5200 : 2600);
  if (d > (t.lower ? 4600 : 4300) + (eye.z - deck) * 2) return false;
  // over it: how far down past the near edge one sees the far wall
  // (below the roofs, in a ramp or a side street, one looks into it through the gap in the wall)
  return aside < 40 || eye.z < 0 || (eye.z * wide) / aside > (t.lower ? 760 : 432);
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
// Makes the types of the pieces of map `file`, which the map names. Says whether there were any to make: a map read before
// that has none of its pieces.
export function madeTypes(file) {
  const M = madeOf(file);
  if (!M || db.types.has('SF_CO_SKY')) return false;
  for (const [k, n] of Object.entries(M.kinds)) for (let i = 0; i < n; i++) kind('SF_CO_' + k + i);
  for (const [k, n] of Object.entries(M.others)) for (let i = 0; i < n; i++) kind('SF_CO_' + k + i);
  for (const time of ['', 'DAY', 'NIGHT']) kind('SF_CO_SKY' + time);
  return true;
}
