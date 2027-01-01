// The ground of a Starfighter battle fought over a land map (Deep Strike's Ground Base target): the
// map's heightfield, scaled up and carried on past its edges, as numbers. What is drawn
// (sflandview.js) and what craft and shots hit are the same grid, so nothing is ever flown into that is not seen. No
// three.js and no page here, so a battle thread or a headless run can make the same ground from the same map.
//
// Land maps are small beside space ones, and three things in them have three sizes of their own (measured 2026-12-22):
// soldiers are drawn at about 8 units a metre, walkers and tanks at about 4.6, and the modes' craft at 1.68. So
//   the ground is spread LAND.ground times across, which brings a map up to a Deep Strike's battle;
//   its heights grow LAND.height times, the same, so hills keep their shape;
//   what stands on it (sflandthings.js) keeps its own size, at its spread-out place.

import { db } from '../gamedata.js';
import { cityOf, cityPlan } from './sflandcity.js';
import { BEYOND, landBeyond } from './sflandbeyond.js';
import { sow } from './sflandsown.js';
import { shapeGround } from './sflandshape.js';
import { MADE, madeOf, rounded } from './sflandmade.js';
import { trafficOf } from './sflandtraffic.js';
import { remakeOf } from './sfremake.js';
import { fileError } from './sfalive.js';

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const ease = t => t * t * (3 - 2 * t);
export const SRC_CELL = 20; // (a land map's own grid: terrain.js CELL)

// Whether the model `file` is running water of one of our own maps, or a shaft of sun there (sflandbrook.js).
export const isBrook = file => /_WATER_(\d+|POOL|MOUTH|LIP|FALL\d|VEIL\d+|FOAM|MIST)\.ALO$|_SHAFT_\w\.ALO$/i.test(file || '');

// The model `type` has on land map `map`: a mod's own for its kind of terrain, or its usual one. (As land.js
// landModelName, which a battle thread cannot load; test-sf-ground-raid.mjs holds the two together.)
export function landModelOf(type, map) {
  const usual = type.str('Land_Model_Name');
  if (!usual || !map?.terrainType || !type.raw?.('Land_Terrain_Model_Mapping')) return usual;
  const L = type.list('Land_Terrain_Model_Mapping');
  for (let i = 0; i + 1 < L.length; i += 2) if (L[i].toUpperCase() === map.terrainType.toUpperCase()) return L[i + 1];
  return usual;
}

export const LAND = {
  ground: 2,
  // (less for a map this makes larger than so many units across: a mod may have some of twice the usual size;
  // more for a very small map so pilots still have room to turn)
  widest: 11200,
  narrowest: 8800,
  height: 2,
  cell: 40, // the ground's grid, over the battle and `margin` past it on every side (units)
  margin: 3400,
  // past that, lines each `grow` times further apart than the last, out to `reach`
  grow: 1.045,
  reach: 60000,
  // past the map's own edge (sflandbeyond.js), from here to there, far mountains rise in some directions, this high
  hillsFrom: 2500,
  hillsTo: 16000,
  hills: 1500,
  // an AI craft keeps this far above the highest ground within `look` of it
  clear: 70,
  look: 240,
  // the battle's ceiling, over the highest ground of the battle
  ceiling: 1320,
  // how far past that ground a craft may fly before it counts as leaving the battle (a share of it). What the raid is made
  // of, and where craft come in, goes by the ground itself (halfX, halfY)
  room: 0.15,
  // how fast into the ground, or anything standing on it, destroys a craft: this share of its top speed (sflandhit.js)
  deadly: 0.6
};

// Maps only one mod's raids are fought on, beside those of the list below that it has (by sffactions.js source): other
// mods can hold a file of the same name, which nobody has looked at (GCW has three of Republic at War's).
export const MORE_MAPS = {
  // Republic at War: a glowing forest, a crystal city, snow and ruins, and wooded hills. (Left out: Teth, whose hillsides
  // are laid with a grid and whose dam bends, and Rothana, whose towers stand right where the base goes.)
  1129810972: [
    '_LAND_PLANET_UMBARA_02.TED',
    '_LAND_PLANET_CHRISTOPHSIS_02.TED',
    '_LAND_PLANET_RHEN_VAR_02.TED',
    '_LAND_PLANET_BOZ_PITY_02.TED'
  ],
  // Age of Legends: green hills and lakes, high wooded ones over a shore, open downs, and a desert of mesas
  1463042552: ['_LAND_TEMPERATE_12.TED', '_LAND_TEMPERATE_13.TED', '_LAND_TEMPERATE_PLAINS_00.TED', '_LAND_DESERT_09.TED'],
  // Remake 5.0: Remake 4.0's three, which have other file names there
  3689306867: ['_MP_LAND_BATTLE_AUTUMN_FIELDS.TED', '_MP_LAND_BATTLE MOS ALAMOS.TED', '_MP_LAND_BATTLE WINTERSCAPE.TED']
};

// Mods whose raids are fought on maps of their own only (by sffactions.js source): Humanity's Retaliation has the base
// game's too, and none of those are places in Halo.
export const OWN_MAPS = {
  1886416517: ['_MP_LAND_AIRBASE.TED', 'MP_LAND_TSAVO_HIGHWAY.TED', 'GC_FAR_ISLE_LAND.TED']
};

// The land maps a ground raid is fought on: big enough at LAND.ground times their size, with ground worth flying low
// over and room for a base (the full list, with reasons, is in the private notes).
export const LAND_MAPS = [
  '_MP_LAND_GEONOSIS.TED',
  '_MP_LAND_DANTOOINE.TED',
  '_MP_LAND_ENDOR.TED',
  '_MP_LAND_KESSEL.TED',
  '_MP_LAND_MANDALORE.TED',
  '_MP_LAND_CORELLIA.TED',
  '_MP_LAND_HOTH.TED',
  // Thrawn's Revenge and Fall of the Republic
  '_MP_LAND_HOTH_ECHO_BASE.TED',
  '_MP_LAND_UKIO.TED',
  '_MP_LAND_ALDHANI.TED',
  '_MP_LAND_TR_MOORJA.TED',
  '_MP_LAND_WISTRIL.TED',
  // Empire at War Remake, whose own versions of the first six are empty
  'L FRONTLINE AUTUMN FIELDS.TED',
  'L FRONTLINE MOS ALAMOS.TED',
  'L FRONTLINE WINTERSCAPE.TED',
  ...Object.values(MORE_MAPS).flat(),
  ...Object.values(OWN_MAPS).flat()
];
// The planets of those whose own files name none: campaign maps, and a mod's. (Muunilinst, a city, is not on the list
// yet; it is flown by its whole file name, ?dsmap=_LAND_PLANET_MUUNILINST_01.TED.)
export const LAND_NAMES = {
  '_LAND_PLANET_MUUNILINST_01.TED': 'Muunilinst',
  ...Object.fromEntries(Object.entries(MADE).map(([file, m]) => [file, m.name])),
  '_LAND_PLANET_UMBARA_02.TED': 'Umbara',
  '_LAND_PLANET_CHRISTOPHSIS_02.TED': 'Christophsis',
  '_LAND_PLANET_RHEN_VAR_02.TED': 'Rhen Var',
  '_LAND_PLANET_BOZ_PITY_02.TED': 'Boz Pity',
  '_MP_LAND_AIRBASE.TED': 'Reach',
  'MP_LAND_TSAVO_HIGHWAY.TED': 'Earth',
  'GC_FAR_ISLE_LAND.TED': 'Far Isle',
  '_LAND_TEMPERATE_12.TED': 'Saffalore',
  '_LAND_TEMPERATE_13.TED': 'Morishim',
  '_LAND_TEMPERATE_PLAINS_00.TED': 'C-Foroon',
  '_LAND_DESERT_09.TED': 'Vagar Praxut',
  // (a planet its mod has no other word of)
  '_MP_LAND_ALDHANI.TED': 'Aldhani',
  // (named in their files, but not in the mod's text; on planets of their own)
  'L FRONTLINE AUTUMN FIELDS.TED': 'Autumn Fields',
  'L FRONTLINE MOS ALAMOS.TED': 'Mos Alamos',
  'L FRONTLINE WINTERSCAPE.TED': 'Winterscape',
  '_MP_LAND_BATTLE_AUTUMN_FIELDS.TED': 'Autumn Fields',
  '_MP_LAND_BATTLE MOS ALAMOS.TED': 'Mos Alamos',
  '_MP_LAND_BATTLE WINTERSCAPE.TED': 'Winterscape'
};
// Those of them that are named after a place on a planet: a base is at it, not on it.
export const isLandSite = file => /^(L FRONTLINE|_MP_LAND_BATTLE)/i.test(file);
// (its type's name, and its text's; a map that has a planet of the game's keeps it)
const planetOf = name => name.replace(/ /g, '_');
export const landPlanet = (name, planet) => (db.type(planetOf(name)) || !db.type(planet) ? planetOf(name) : planet);
export const landTextOf = name => 'SF_LAND_' + planetOf(name).toUpperCase();

// Whether `setup` is flown over a land map: a ground raid, or Free Flight over one.
export const wantsLand = setup => ['deep_strike', 'free_flight'].includes(setup?.starfighterMode) && setup.sfOptions?.variant === 'ground';

// The land map of the place battle map `map` is at, if there is one a raid is fought on.
export function landMapNear(map) {
  const place = String(map?.planet || '').toUpperCase();
  return (place && LAND_MAPS.find(m => m === '_MP_LAND_' + place + '.TED' || (LAND_NAMES[m] && planetOf(LAND_NAMES[m]).toUpperCase() === place))) || null;
}

// The land map `setup`'s raid is fought over: the one its set-up has, or its own map when that is one, or the one the
// address names (?dsmap=, any part of its name; a whole file name is taken as it is, for trying a map outside the
// list), or the one of the place its map is at, or else any of them, by the battle's seed. `maps`: those this game has.
export function landMapFor(setup, map = null, maps = LAND_MAPS) {
  const o = setup.sfOptions || {};
  if (o.landMap?.toUpperCase().endsWith('.TED')) return o.landMap;
  const want = (o.landMap || (typeof location === 'undefined' ? '' : new URLSearchParams(location.search).get('dsmap')) || '').toUpperCase();
  if (want.endsWith('.TED')) return want;
  const named = want && maps.find(m => m.includes(want));
  if (named) return named;
  const own = String(setup.mapFile || '').toUpperCase();
  if (maps.includes(own)) return own;
  const seed = Number.isFinite(setup.seed) ? setup.seed : Math.random() * 4294967296;
  const near = landMapNear(map);
  return maps.includes(near) ? near : maps[(Math.imul(seed, 2654435761) >>> 0) % maps.length];
}

// Smooth noise from -1 to 1, the same everywhere for the same place.
function hash(ix, iy) {
  let h = Math.imul(ix, 374761393) ^ Math.imul(iy, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}
export function noise(x, y) {
  const ix = Math.floor(x),
    iy = Math.floor(y),
    fx = ease(x - ix),
    fy = ease(y - iy);
  const a = hash(ix, iy),
    b = hash(ix + 1, iy),
    c = hash(ix, iy + 1),
    d = hash(ix + 1, iy + 1);
  return ((a + (b - a) * fx) * (1 - fy) + (c + (d - c) * fx) * fy) * 2 - 1;
}

// How free the ground of `map` is to be cut back by its water: 0 by anything it has standing there but plants and rocks, 1
// a way off. `to(x, y)`: a place on the map in the battle's units.
function freeOf(map, to) {
  const CELL = 400,
    near = [130, 330],
    grid = new Map();
  for (const o of map.objects) {
    if (!o.type || !/^(W_)?Prop|Structure|Building/i.test(o.type.tag) || /tree|bush|fern|palm|maple|pine|cattail|weed|grass|grnd|groundcover|canopy|plant|vine|rock|boulder/i.test(o.type.name)) continue;
    const at = to(o.pos[0], o.pos[1]),
      key = Math.floor(at[0] / CELL) + '|' + Math.floor(at[1] / CELL);
    grid.set(key, [...(grid.get(key) || []), at]);
  }
  return (x, y) => {
    let d = near[1];
    const i = Math.floor(x / CELL),
      j = Math.floor(y / CELL);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const p of grid.get(i + a + '|' + (j + b)) || []) d = Math.min(d, Math.hypot(p[0] - x, p[1] - y));
    return clamp((d - near[0]) / (near[1] - near[0]), 0, 1);
  };
}

// Cleans 1-2 cell border artifacts before mirroring past a map's edge:
// (1) rim cells left above water level where adjacent water reaches the edge (otherwise mirroring turns them into a
// straight dike across the lake), and (2) sudden 1-cell border cliffs. Returns a cleaned height copy and a cell remap.
function cleanBorder(t) {
  const n = t.size,
    H = Float32Array.from(t.heights),
    remap = new Int32Array(n * n).fill(-1),
    W = t.water?.mode ? t.water.level : null;
  if (n < 8) return { H, remap };
  const fix = (e0, e1, e2, in3) => {
    if (W !== null && (H[e2] < W || H[in3] < W)) {
      const ref = H[e2] < W ? e2 : in3;
      if (H[e2] >= W - 1) (H[e2] = H[ref]), (remap[e2] = ref);
      if (H[e1] >= W - 1) (H[e1] = H[ref]), (remap[e1] = ref);
      if (H[e0] >= W - 1) (H[e0] = H[ref]), (remap[e0] = ref);
    } else {
      const jump = Math.abs(H[e0] - H[e1]),
        inner = Math.abs(H[e1] - H[e2]);
      if (jump > 25 && inner < jump * 0.5) (H[e0] = H[e1]), (remap[e0] = e1);
    }
  };
  for (let i = 0; i < n; i++) {
    fix(i, n + i, 2 * n + i, 3 * n + i);
    fix((n - 1) * n + i, (n - 2) * n + i, (n - 3) * n + i, (n - 4) * n + i);
    fix(i * n, i * n + 1, i * n + 2, i * n + 3);
    fix(i * n + n - 1, i * n + n - 2, i * n + n - 3, i * n + n - 4);
  }
  return { H, remap };
}

// The ground made from a land map (ted.js loadMap), its middle at (0, 0).
export function makeLand(map, opts = {}) {
  // (a map file cut short has no ground in it)
  if (!map.terrain) throw fileError(`${map.file || 'the map'} has no ground in it: the file is damaged`);
  const O = { ...LAND, ...opts },
    t = map.terrain,
    n = t.size,
    span = Math.max(map.playMax[0] - map.playMin[0], map.playMax[1] - map.playMin[1]),
    fit = O.city || O.made || !span ? 1 : clamp(O.widest / (O.ground * span), 0.25, 1),
    grow = O.city || O.made || !span || fit < 1 ? 1 : clamp(O.narrowest / (O.ground * span), 1, 1.25),
    scale = fit * grow;
  O.ground *= scale;
  // (on huge maps capped by `widest`, keep vertical relief from flattening out unless the map set its own height scale)
  O.height *= fit < 1 && opts.height === undefined ? Math.sqrt(fit) : scale;
  const K = O.ground,
    KZ = O.height,
    H = t.heights,
    border = map.made || O.made ? { H, remap: null } : cleanBorder(t);
  // the battle: the map's play area, spread out
  const w = map.playMax[0] - map.playMin[0],
    d = map.playMax[1] - map.playMin[1],
    cx = (map.playMin[0] + map.playMax[0]) / 2,
    cy = (map.playMin[1] + map.playMax[1]) / 2,
    // (a small city's battle goes on into the city past its edge)
    halfX = Math.max(O.half || 0, (w * K) / 2),
    halfY = Math.max(O.half || 0, (d * K) / 2);
  // heights are kept from the map's middling ground, so the battle lies about height 0 as one in space does
  const sorted = Float32Array.from(H).sort(),
    base = O.made ? -O.deepest : (map.made?.base ?? sorted[sorted.length >> 1]);
  const city = O.city ? cityPlan(map, O, cx, cy) : null;
  const last = n - 1.001,
    period = 2 * (n - 1);
  // (a place past an edge is the one as far inside it)
  const mir = v => {
    v = ((v % period) + period) % period;
    return clamp(v > n - 1 ? period - v : v, 0, last);
  };
  const sample = (gx, gy, H = border.H) => {
    gx = mir(gx);
    gy = mir(gy);
    const ix = gx | 0,
      iy = gy | 0,
      fx = gx - ix,
      fy = gy - iy,
      i = iy * n + ix;
    return (H[i] * (1 - fx) + H[i + 1] * fx) * (1 - fy) + (H[i + n] * (1 - fx) + H[i + n + 1] * fx) * fy;
  };
  const gridCell = (gx, gy) => {
    const c = Math.round(mir(gy)) * n + Math.round(mir(gx));
    return border.remap && border.remap[c] >= 0 ? border.remap[c] : c;
  };
  // the map's own edges in the battle's units, and how far past them (x, y) is
  const x0 = -cx * K,
    x1 = ((n - 1) * SRC_CELL - cx) * K,
    y0 = -cy * K,
    y1 = ((n - 1) * SRC_CELL - cy) * K;
  const past = (x, y) => Math.hypot(Math.max(0, x0 - x, x - x1), Math.max(0, y0 - y, y - y1));
  // the land past them (sflandbeyond.js), and how much of the ground at (x, y) is that: the map's own mirror image, which
  // meets it without a step, soon gives way to it
  const wetAt = t.water?.mode ? (t.water.level - base) * KZ : null,
    salt = [...String(map.file || '')].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 9973, 7) / 10,
    beyond = city ? null : landBeyond(map, { n, K, KZ, base, halfX, halfY, water: wetAt, height: (x, y) => (sample((x / K + cx) / SRC_CELL, (y / K + cy) / SRC_CELL) - base) * KZ, cell: gridCell, floor: O.floor }, sample, salt),
    mixOf = (x, y, far) => ease(clamp((far + 330 * noise(x / 700, y / 700) * clamp(far / 330, 0, 1)) / BEYOND.blend, 0, 1));
  // Low hills over a map that is flat but for its edges (`rolls`: { high, but: the grounds that stay as they are }).
  let still = null;
  const rolling = (x, y) => {
    if (!still) {
      // (how much of the ground about each cell is one of those)
      still = Float32Array.from(t.layerIndex, k => (O.rolls.but.test(t.layers[k]?.texture || '') ? 1 : 0));
      for (const step of [1, n, 1, n]) {
        const from = still.slice(),
          R = 7;
        for (let k = 0; k < n * n; k++) {
          const at = step === 1 ? k % n : (k / n) | 0;
          let s = 0;
          for (let d = -R; d <= R; d++) s += from[k + (clamp(at + d, 0, n - 1) - at) * step];
          still[k] = s / (2 * R + 1);
        }
      }
    }
    const free = 1 - Math.min(1, sample((x / K + cx) / SRC_CELL, (y / K + cy) / SRC_CELL, still) * 1.6),
      r = 1 - Math.abs(noise(x / 1500 + 0.3 * noise(x / 700, y / 700 + 5), y / 1100 + 23));
    return free * O.rolls.high * (0.62 * ease(clamp((r - 0.45) / 0.55, 0, 1)) + 0.38 * Math.max(0, noise(x / 620 + 9, y / 620)) + 0.05 * noise(x / 170, y / 170));
  };
  // The land about a map of our own that is one wood: long wooded ridges one behind the other, each higher than the one
  // before, with saddles where the next is seen; none over the battle's ceiling, and on past where a craft can get to and all
  // it sees from there. [how far off, how high, how wide]
  const RIDGES = [[1000, 230, 900], [2800, 480, 1300], [5300, 760, 2000], [8600, 940, 2600], [12800, 1040, 3200], [17800, 1090, 3700], [23400, 1130, 4200], [29600, 1160, 4600]];
  const wooded = (x, y, far) => {
    const off = far + 620 * noise(x / 2900 + 7, y / 2900) + 190 * noise(x / 900, y / 900 - 6);
    let z = 0;
    RIDGES.forEach(([d, high, wide], k) => {
      const u = 1 - Math.abs(off - d) / wide;
      if (u <= 0) return;
      const long = 2300 + 700 * k,
        crest = 0.62 + 0.55 * noise(x / long + 13 * k, y / long - 9 * k) + 0.16 * noise(x / 760 - k, y / 760 + 5 * k);
      z = Math.max(z, high * Math.max(0.12, crest) * ease(u) * (1 + 0.1 * noise(x / 410 + k, y / 410)));
    });
    // (from nothing at the field's edge, wherever the first ridge winds to)
    return z * ease(clamp(far / 700, 0, 1));
  };
  const raw = (x, y) => {
    if (city) return (city.heightAt(x, y, (heights, gx, gy) => sample(gx, gy, heights)) - base) * KZ;
    let z = (sample((x / K + cx) / SRC_CELL, (y / K + cy) / SRC_CELL) - base) * KZ;
    if (O.made) return z;
    if (O.rolls) z += rolling(x, y);
    const far = past(x, y);
    if (far > 0) {
      const m = mixOf(x, y, far);
      if (m > 0) z += (beyond.heightAt(x, y) - z) * m;
    }
    z = beyond.withLakes(x, y, z);
    if (map.made?.wood) return z + (far > 0 ? wooded(x, y, far) : 0);
    if (far > O.hillsFrom) {
      const up = ease(clamp((far - O.hillsFrom) / (O.hillsTo - O.hillsFrom), 0, 1)) * beyond.range(x, y),
        wx = x + 1300 * noise(x / 3700 + 5, y / 3700) + 260 * noise(x / 900, y / 900 + 31),
        wy = y + 1300 * noise(x / 3700, y / 3700 - 12) + 260 * noise(x / 900 + 44, y / 900),
        // (how far apart the ground's lines are out here: nothing finer than they can show)
        apart = O.cell + far * (O.grow - 1);
      // (ridges, noise folded about its middle, with spurs down from them and gullies between those: each finer lot only on
      // the one before, so valleys stay smooth)
      let r = 0,
        on = 1,
        much = 1,
        wide = 6400;
      for (let k = 0; k < 5 && up > 0; k++) {
        const n = noise(wx / wide + k * 31, wy / wide - k * 17),
            // (none as sharp as a knife)
            f = 1.06 - Math.sqrt(n * n + 0.012 + 0.006 * k),
          s = f * f * on;
        r += s * much * clamp(wide / (4 * apart) - 1, 0, 1);
        on = Math.min(1, f * f * 1.7);
        much *= 0.46;
        wide *= 0.47;
      }
      z += up * O.hills * Math.max(0, r - 0.55) * 1.8;
    }
    return z;
  };
  // whether the ground at (x, y) is the land past the map
  const isBeyond = (x, y) => {
    const far = past(x, y);
    return far > 0 && mixOf(x, y, far) > 0.5;
  };
  // the texture layer and baked shade of the ground at (x, y): the map's own at the nearest of its corners
  const wetBy = (x, y, r) => [0, 1, 2, 3, 4, 5].some(k => heightAt(x + r * Math.cos(k * 1.047), y + r * Math.sin(k * 1.047)) < wetAt);
  const painted = (x, y) => beyond.cellAt(x, y, (heightAt(x + 30, y) - heightAt(x - 30, y)) / 60, (heightAt(x, y + 30) - heightAt(x, y - 30)) / 60, heightAt(x, y), r => wetBy(x, y, r));
  const cellAt = (x, y) => {
    if (city) return city.cellAt(x, y);
    if (O.made) return 0;
    if (isBeyond(x, y)) return painted(x, y);
    // (a map's file goes on past its play area with one ground, or a straight strip of another, that nobody was to see: it
    // is painted like the land past it, but for what is built there)
    const c = Math.round(mir((y / K + cy) / SRC_CELL)) * n + Math.round(mir((x / K + cx) / SRC_CELL)),
      sea = shore ? shore[gapOf(Y, inY, y + C / 2) * nx + gapOf(X, inX, x + C / 2)] : Infinity,
      out = Math.max(Math.abs(x) - (w * K) / 2, Math.abs(y) - (d * K) / 2);
    if (out + 260 * noise(x / 520 + 3, y / 520) + 90 * noise(x / 140, y / 140) > 130 && !beyond.made(c)) return painted(x, y);
    // (its beaches are sand, or the nearest it has to it)
    if (sea < 85 + 45 * noise(x / 150, y / 150 + 6) && !beyond.made(c)) return beyond.beach;
    return beyond.vary(c, x, y);
  };
  // Where past the map's edges a thing at (px, py) on the map stands again: `each(x, y)` for every place within `reach` of
  // the battle whose ground is that part of the map, or its mirror image by the edge.
  const again = (px, py, reach, each) => {
    const side = (n - 1) * SRC_CELL;
    for (const qx of [px, -px, 2 * side - px])
      for (const qy of [py, -py, 2 * side - py]) {
        const x = (qx - cx) * K,
          y = (qy - cy) * K;
        if (past(x, y) > 0 && !isBeyond(x, y)) each(x, y);
      }
    beyond.again(px / SRC_CELL, py / SRC_CELL, reach, (x, y) => {
      if (isBeyond(x, y) && Math.max(Math.abs(x) - halfX, Math.abs(y) - halfY) < reach) each(x, y);
    });
  };

  // The grid's lines on each axis: even over the battle and its margin, then further and further apart.
  const lines = half => {
    const m = Math.ceil((half + O.margin) / O.cell),
      side = [];
    let s = O.cell,
      at = m * O.cell;
    while (at < O.reach) {
      s *= O.grow;
      at += s;
      side.push(at);
    }
    return { axis: Float64Array.from([...side.slice().reverse().map(v => -v), ...Array.from({ length: 2 * m + 1 }, (_, i) => (i - m) * O.cell), ...side]), first: side.length, m };
  };
  const X = lines(halfX),
    Y = lines(halfY),
    nx = X.axis.length,
    ny = Y.axis.length,
    h = new Float32Array(nx * ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) h[j * nx + i] = raw(X.axis[i], Y.axis[j]);
  // (its spikes, drops and shores: how far each corner is from the water)
  const shore = city || O.made || map.made?.exact ? null : shapeGround(h, X.axis, Y.axis, wetAt ?? -Infinity, (x, y) => noise(x / 330 + 9, y / 330), t.water?.on ? freeOf(map, (x, y) => [(x - cx) * K, (y - cy) * K]) : null, O.cliffs);

  const inX = X.m * O.cell,
    inY = Y.m * O.cell,
    C = O.cell;
  // Which of an axis's gaps between lines `v` lies in.
  const gapOf = (A, half, v) => {
    if (v >= -half && v < half) return (((v + half) / C) | 0) + A.first;
    let lo = 0,
      hi = A.axis.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (A.axis[mid] <= v) lo = mid;
      else hi = mid;
    }
    return lo;
  };
  // The height of the ground at (x, y): of the very triangle drawn there.
  const heightAt = (x, y) => {
    const ix = gapOf(X, inX, x),
      iy = gapOf(Y, inY, y),
      fx = (x - X.axis[ix]) / (X.axis[ix + 1] - X.axis[ix]),
      fy = (y - Y.axis[iy]) / (Y.axis[iy + 1] - Y.axis[iy]),
      i = iy * nx + ix,
      a = h[i],
      e = h[i + nx + 1];
    if (fx >= fy) {
      const b = h[i + 1];
      return a + (b - a) * fx + (e - b) * fy;
    }
    const c = h[i + nx];
    return a + (c - a) * fy + (e - c) * fx;
  };
  // The surface craft and shots meet: the ground, or the water over it.
  const wet = t.water?.mode ? (t.water.level - base) * KZ : -Infinity,
    bareAt = (x, y) => Math.max(heightAt(x, y), wet),
    // (and the floors of a raid's base: land.deckAt, sflandslab.js)
    surfaceAt = (x, y) => Math.max(heightAt(x, y) + land.deckAt(x, y), wet);
  // Which way the surface faces at (x, y).
  const normalAt = (x, y, o) => {
    const s = C * 0.5,
      gx = (bareAt(x + s, y) - bareAt(x - s, y)) / (2 * s),
      gy = (bareAt(x, y + s) - bareAt(x, y - s)) / (2 * s),
      l = Math.hypot(gx, gy, 1);
    o.x = -gx / l;
    o.y = -gy / l;
    o.z = 1 / l;
    return o;
  };

  // How low an AI craft may fly: the highest ground within `look` of it (from a coarser grid, which has the highest of the
  // ground's corners round each of its own) and `clear` above that.
  const FC = 80,
    gridX = halfX * (1 + O.room) + 9000,
    gridY = halfY * (1 + O.room) + 9000,
    fnx = Math.ceil((2 * gridX) / FC) + 1,
    fny = Math.ceil((2 * gridY) / FC) + 1;
  const spread = Math.round(O.look / FC);
  const pool = (src, step, len, count, stride) => {
    const o = new Float32Array(src.length);
    for (let q = 0; q < count; q++)
      for (let i = 0; i < len; i++) {
        let v = -Infinity;
        for (let k = Math.max(0, i - spread); k <= Math.min(len - 1, i + spread); k++) v = Math.max(v, src[q * stride + k * step]);
        o[q * stride + i * step] = v;
      }
    return o;
  };
  const land = { traffic: O.lanes ? trafficOf(O.lanes) : null, deckAt: Object.assign(() => 0, { high: 0, near: () => false }) };
  let top = null,
    ground = null;
  let covered = null;
  const levelled = () => {
    top = new Float32Array(fnx * fny);
    for (let j = 0; j < fny; j++) for (let i = 0; i < fnx; i++) top[j * fnx + i] = surfaceAt(-gridX + i * FC, -gridY + j * FC);
    const raise = (x, y, z) => {
      const gx = (x + gridX) / FC,
        gy = (y + gridY) / FC;
      if (!(gx >= 0 && gy >= 0 && gx < fnx - 1 && gy < fny - 1)) return;
      const i = (gy | 0) * fnx + (gx | 0);
      for (const k of [i, i + 1, i + fnx, i + fnx + 1]) if (z > top[k]) top[k] = z;
    };
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) raise(X.axis[i], Y.axis[j], h[j * nx + i]);
    ground = pool(pool(top, 1, fnx, fny, fnx), fnx, fny, fnx, 1);
    // (over the decks of a street with more levels under it, though there are ways down)
    for (const d of O.decks || [])
      for (let k = 1, p = rounded(d.p, d.r || 0); k < p.length; k++) {
        const [a, b] = [p[k - 1], p[k]],
          l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        for (let s = 0; s <= l; s += FC / 2)
          for (let o = -d.w / 2; o <= d.w / 2; o += FC / 2)
            raise(a[0] + ((b[0] - a[0]) * s - (b[1] - a[1]) * o) / l, a[1] + ((b[1] - a[1]) * s + (b[0] - a[0]) * o) / l, (a[2] ?? d.p[0][2]) + (((b[2] ?? d.p[0][2]) - (a[2] ?? d.p[0][2])) * s) / l);
      }
    // (a cave has the ground over it for its roof, and nobody is put, or flies on, inside that)
    const own = land.made && land.things ? new Set(land.made.types.filter(t => t.ground).map(t => t.name)) : null;
    if (own?.size)
      for (const o of land.things.list) {
        if (!own.has(o.type.name) || !o.shape) continue;
        const { T } = o.shape,
          m = o.m;
        for (let i = 0; i < T.length; i += 3) raise(m[0] * T[i] + m[4] * T[i + 1] + m[8] * T[i + 2] + m[12], m[1] * T[i] + m[5] * T[i + 1] + m[9] * T[i + 2] + m[13], m[2] * T[i] + m[6] * T[i + 1] + m[10] * T[i + 2] + m[14]);
      }
    // (and the trees and low buildings, which it flies over: the tall ones it steers round)
    for (const o of land.things?.low || []) for (let dx = -o.wide; dx <= o.wide; dx += FC / 2) for (let dy = -o.wide; dy <= o.wide; dy += FC / 2) raise(o.x + dx, o.y + dy, o.top);
    // (over the roofs of a map of our own, whose blocks are long and cut up by its streets)
    if (O.made && land.things)
      // (with no enemy that keeps low there, in Free Flight, half as closely: it is a good part of the loading)
      for (let step = land.free ? FC : FC / 2, y = -halfY - 1000; y < halfY + 1000; y += step)
        for (let x = -halfX - 1000; x < halfX + 1000; x += step) {
          const t = land.things.hit(x, y, 240, x + 0.1, y, 1);
          if (t > 0) raise(x, y, 240 - 239 * t);
        }
    const D = land.dome;
    if (D) {
      // (while a base's shield is up they keep over it, and round it)
      const under = Float32Array.from(top);
      for (let dx = -D.r - FC; dx <= D.r + FC; dx += FC / 2) for (let dy = -D.r - FC; dy <= D.r + FC; dy += FC / 2) if (Math.hypot(dx, dy) <= D.r + FC) raise(D.x + dx, D.y + dy, D.z + D.r);
      covered = pool(pool(top, 1, fnx, fny, fnx), fnx, fny, fnx, 1);
      top = under;
    }
    top = pool(pool(top, 1, fnx, fny, fnx), fnx, fny, fnx, 1);
  };
  // Levels the ground within `r` of (x, y) for a building, easing back to what it was over as far again; what was made
  // level before stays so. After the last of them, `levelled` works out again how low craft may fly. `kept`: and nothing
  // else is to stand there. `to`: to this height.
  const pads = [],
    flats = [];
  const level = (x, y, r, kept = true, to = null) => {
    // (a map of our own is level where it has to be)
    if (O.made) return pads.push({ x, y, r });
    // (as much cut away as filled in, or a building on a slope would stand on a mound)
    let z = heightAt(x, y),
      n = 1;
    for (let a = 0; a < 12; a++)
      for (const d of [0.4, 0.8]) {
        z += heightAt(x + Math.cos((a * Math.PI) / 6) * r * d, y + Math.sin((a * Math.PI) / 6) * r * d);
        n++;
      }
    z = to ?? Math.max(z / n, wet + 8);
    const by = flats.filter(p => Math.hypot(p.x - x, p.y - y) < p.r * 1.35 + r * 2);
    for (const p of by) if (to === null && Math.hypot(p.x - x, p.y - y) < p.r * 1.35 + r) z = p.z;
    // (another at the same height is no border)
    const apart = by.filter(p => Math.abs(p.z - z) > 0.5);
    for (let j = 0; j < ny; j++) {
      const dy = Y.axis[j] - y;
      if (Math.abs(dy) > r * 2) continue;
      for (let i = 0; i < nx; i++) {
        const d = Math.hypot(X.axis[i] - x, dy);
        if (d >= r * 2) continue;
        let k = ease(clamp(2 - d / r, 0, 1));
        for (const p of apart) k *= ease(clamp((Math.hypot(X.axis[i] - p.x, Y.axis[j] - p.y) / p.r - 1) / 0.35, 0, 1));
        // (no hollow is filled: sfremake.js. Nobody walks there, as its map says)
        if (map.made?.exact && t.passability?.[Math.round(mir((Y.axis[j] / K + cy) / SRC_CELL)) * t.size + Math.round(mir((X.axis[i] / K + cx) / SRC_CELL))]) continue;
        const q = j * nx + i;
        h[q] += (z - h[q]) * k;
      }
    }
    flats.push({ x, y, r, z });
    if (kept) pads.push({ x, y, r });
  };
  const pooled = (T, x, y) => {
    const gx = clamp((x + gridX) / FC, 0, fnx - 1.001),
      gy = clamp((y + gridY) / FC, 0, fny - 1.001),
      ix = gx | 0,
      iy = gy | 0,
      fx = gx - ix,
      fy = gy - iy,
      i = iy * fnx + ix;
    return (T[i] * (1 - fx) + T[i + 1] * fx) * (1 - fy) + (T[i + fnx] * (1 - fx) + T[i + fnx + 1] * fx) * fy;
  };
  const known = (x, y) => Math.abs(x) < gridX - 200 && Math.abs(y) < gridY - 200;
  const floorAt = (x, y) => (known(x, y) ? pooled(land.dome?.up ? covered : top, x, y) : surfaceAt(x, y) + O.look) + O.clear;
  // Whether the ground may be within `room` of (x, y, z).
  const PIECE = 150;
  const nearGround = (x, y, z, room) => room > PIECE || !known(x, y) || z - room < pooled(ground, x, y);

  // How far along the step from (ax, ay, az) to (bx, by, bz) the surface is met (0 to 1), or -1; the way it faces in `o`.
  // Exact: the step is followed from one of the drawn triangles to the next.
  const hitPiece = (ax, ay, az, bx, by, bz, o) => {
    const dx = bx - ax,
      dy = by - ay,
      dz = bz - az;
    let ix = gapOf(X, inX, ax),
      iy = gapOf(Y, inY, ay),
      t = 0,
      found = -1;
    const sx = dx > 0 ? 1 : 0,
      sy = dy > 0 ? 1 : 0;
    walk: for (let n = 0; n < 4000; n++) {
      const x0 = X.axis[ix],
        y0 = Y.axis[iy],
        w = X.axis[ix + 1] - x0,
        d = Y.axis[iy + 1] - y0,
        tx = dx ? (X.axis[ix + sx] - ax) / dx : Infinity,
        ty = dy ? (Y.axis[iy + sy] - ay) / dy : Infinity,
        te = Math.max(t, Math.min(1, tx, ty)),
        i = iy * nx + ix,
        a = h[i],
        b = h[i + 1],
        c = h[i + nx],
        e = h[i + nx + 1];
      if (Math.min(az + dz * t, az + dz * te) < Math.max(a, b, c, e)) {
        // (where it crosses from one of the gap's two triangles to the other)
        const s0 = (ax + dx * t - x0) / w - (ay + dy * t - y0) / d,
          s1 = (ax + dx * te - x0) / w - (ay + dy * te - y0) / d,
          tm = s0 * s1 < 0 ? t + ((te - t) * s0) / (s0 - s1) : te;
        for (let half = 0; half < (tm < te ? 2 : 1); half++) {
          const p = half ? tm : t,
            q = half ? te : tm,
            m = (p + q) / 2,
            first = (ax + dx * m - x0) / w >= (ay + dy * m - y0) / d,
            gx = first ? (b - a) / w : (e - c) / w,
            gy = first ? (e - b) / d : (c - a) / d,
            d0 = az + dz * p - a - gx * (ax + dx * p - x0) - gy * (ay + dy * p - y0),
            d1 = az + dz * q - a - gx * (ax + dx * q - x0) - gy * (ay + dy * q - y0);
          if (d0 < -1e-3 || d1 < 0) {
            found = d0 <= 0 ? p : p + ((q - p) * d0) / (d0 - d1);
            if (o) {
              const l = Math.hypot(gx, gy, 1);
              o.x = -gx / l;
              o.y = -gy / l;
              o.z = 1 / l;
            }
            break walk;
          }
        }
      }
      if (te >= 1) break;
      t = te;
      if (tx <= ty) ix += sx ? 1 : -1;
      else iy += sy ? 1 : -1;
      if (ix < 0 || iy < 0 || ix > nx - 2 || iy > ny - 2) break;
    }
    // (the water lies flat over it)
    if (Math.min(az, bz) < wet) {
      const tw = az <= wet ? 0 : (az - wet) / (az - bz);
      if (found < 0 || tw < found) {
        found = tw;
        if (o) {
          o.x = o.y = 0;
          o.z = 1;
        }
      }
    }
    return found;
  };
  // `t` (what hitPiece found), or sooner if the step meets one of a base's floors (land.deckAt).
  const hitDeck = (ax, ay, az, bx, by, bz, o, t) => {
    const l = Math.hypot(bx - ax, by - ay);
    if (!land.deckAt.high || t === 0 || !land.deckAt.near((ax + bx) / 2, (ay + by) / 2, l / 2)) return t;
    const end = t < 0 ? 1 : t,
      n = Math.ceil((l * end) / 6) || 1,
      over = q => {
        const x = ax + (bx - ax) * q,
          y = ay + (by - ay) * q,
          d = land.deckAt(x, y);
        return d ? az + (bz - az) * q - heightAt(x, y) - d : 1;
      };
    for (let i = 0; i <= n; i++) {
      let q = (end * i) / n;
      if (over(q) >= 0) continue;
      let p = i ? (end * (i - 1)) / n : q;
      for (let k = 0; k < 10; k++) over((p + q) / 2) < 0 ? (q = (p + q) / 2) : (p = (p + q) / 2);
      if (o) {
        o.x = o.y = 0;
        o.z = 1;
      }
      return q;
    }
    return t;
  };
  const hitGround = (ax, ay, az, bx, by, bz, o = null) => {
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / PIECE));
    for (let k = 0; k < n; k++) {
      const p = k / n,
        q = (k + 1) / n,
        x = ax + (bx - ax) * q,
        y = ay + (by - ay) * q,
        z = az + (bz - az) * q,
        z0 = az + (bz - az) * p;
      // (well above everything near: most shots and craft)
      if (known(x, y) && Math.min(z, z0) > pooled(ground, x, y) + land.deckAt.high) continue;
      const t = hitDeck(ax + (bx - ax) * p, ay + (by - ay) * p, z0, x, y, z, o, hitPiece(ax + (bx - ax) * p, ay + (by - ay) * p, z0, x, y, z, o));
      if (t >= 0) return p + (q - p) * t;
    }
    return -1;
  };
  // The same for the ground and all that stands on it (sflandthings.js).
  const _t = { x: 0, y: 0, z: 1 },
    _c = { x: 0, y: 0, z: 1 };
  const hit = (ax, ay, az, bx, by, bz, o = null) => {
    const g = hitGround(ax, ay, az, bx, by, bz, o);
    let t = land.things ? land.things.hit(ax, ay, az, bx, by, bz, o ? _t : null) : -1;
    if (land.traffic) {
      const c = land.traffic.hit(ax, ay, az, bx, by, bz, o ? _c : null);
      if (c >= 0 && (t < 0 || c < t)) {
        t = c;
        if (o) Object.assign(_t, _c);
      }
    }
    if (t < 0 || (g >= 0 && g <= t)) return g;
    if (o) {
      o.x = _t.x;
      o.y = _t.y;
      o.z = _t.z;
    }
    return t;
  };

  // The same for a base's shield (sflandraid.js domeOf) while it is up: its ball, met from either side.
  const domeHit = (ax, ay, az, bx, by, bz, o = null) => {
    const D = land.dome;
    if (!D?.up) return -1;
    const x = ax - D.x,
      y = ay - D.y,
      z = az - D.z,
      dx = bx - ax,
      dy = by - ay,
      dz = bz - az,
      a = dx * dx + dy * dy + dz * dz,
      b = x * dx + y * dy + z * dz,
      c = x * x + y * y + z * z - D.r * D.r,
      d = b * b - a * c;
    if (d < 0 || a < 1e-12) return -1;
    const t = (-b - (c > 0 ? 1 : -1) * Math.sqrt(d)) / a;
    if (t < 0 || t > 1) return -1;
    if (o) {
      const k = (c > 0 ? 1 : -1) / D.r;
      o.x = (x + dx * t) * k;
      o.y = (y + dy * t) * k;
      o.z = (z + dz * t) * k;
    }
    return t;
  };
  const nearDome = (x, y, z, room) => !!land.dome?.up && Math.abs(Math.hypot(x - land.dome.x, y - land.dome.y, z - land.dome.z) - land.dome.r) < room;

  levelled();
  let lo = Infinity,
    hi = -Infinity;
  for (let y = -halfY; y <= halfY; y += 80) for (let x = -halfX; x <= halfX; x += 80) {
    const v = heightAt(x, y);
    if (v < lo) lo = v;
    if (v > hi) hi = v;
  }
  Object.assign(land, {
    map: map.file || '',
    opts: O,
    source: { ...map, terrain: (city || beyond).terrain },
    city,
    halfX,
    halfY,
    outX: halfX * (1 + O.room),
    outY: halfY * (1 + O.room),
    lo,
    hi,
    ceiling: hi + O.ceiling,
    // (the battle's middle on the map, and the way from the map's places to the battle's)
    place: (px, py) => ({ x: (px - cx) * K, y: (py - cy) * K }),
    water: t.water?.mode ? wet : null,
    heightAt,
    normalAt,
    floorAt,
    hit,
    hitGround,
    domeHit,
    level,
    levelled,
    // what things stand on: the ground, or a floor on it
    groundAt: (x, y) => heightAt(x, y) + land.deckAt(x, y),
    // whether there is a floor, or a building's own yard: nothing grows there
    paved: (x, y) =>
      (land.footings || []).some(o => {
        const dx = x - o.x,
          dy = y - o.y;
        return o.kind === 'floor' && Math.abs(dx * o.c + dy * o.s) < o.hu + 45 && Math.abs(dy * o.c - dx * o.s) < o.hv + 45;
      }),
    pads,
    // whether the ground, or anything on it, may be within `room` of (x, y, z)
    near: (x, y, z, room) => nearGround(x, y, z, room) || !!land.things?.near(x, y, z, room) || !!land.traffic?.near(x, y, z, room) || nearDome(x, y, z, room),
    // whether a craft that reaches `room` and goes from a to b in one step is sure to meet nothing (slower, but closer than `near`)
    open: (ax, ay, az, bx, by, bz, room) => !nearGround(bx, by, bz, room) && !nearDome(bx, by, bz, room) && !land.traffic?.near(bx, by, bz, room) && !land.things?.mayMeet(ax, ay, az, bx, by, bz, room),
    surfaceAt,
    again,
    beyond,
    isBeyond,
    objects: map.objects,
    made: map.made || null,
    grid: { axisX: X.axis, axisY: Y.axis, nx, ny, h, shore, cellAt }
  });
  return land;
}

// The maps known for their cliffs, blocks of rock with sheer sides, and how steep those are: smoothed as the ground of the
// others is (sflandshape.js), they were round hills and cones.
const CLIFFS = { '_MP_LAND_MANDALORE.TED': 3.6, '_MP_LAND_KESSEL.TED': 3 };

// A haze darker than this is black.
const BLACK = 0.14;

// Humanity's Retaliation's land maps have no sky, only a black one, and next to no light of a sun: its land battles are
// seen from above. Each has here one of the game's own skies, where its sun is (degrees round and up), and its colours. `ground`: how its
// ground is made, where not as the others' (LAND; a canyon with low walls and a flat floor gives nothing to fly by). `woods`:
// trees that stand in for some of its own (its treetops, thousands of them, have so many leaves that they took most of a frame).
// `without`: what is left out (fuel tanks half under the water of a lake).
const AIR = {
  // (its own weather is rain without end)
  '_MP_LAND_AIRBASE.TED': { sky: 'Day_Storm_Sky', sun: [205, 38], light: [0.42, 0.43, 0.42], fill: [0.17, 0.2, 0.22], ambient: [0.13, 0.15, 0.17], haze: [0.6, 0.66, 0.7], woods: { PROP_ENDOR_TREE_CANOPY_B: 'Prop_Endor_Tree_Canopy_A' }, without: /^Prop_Fuel_Cell/i },
  'MP_LAND_TSAVO_HIGHWAY.TED': { sky: 'Day_Blue_Sky', sun: [40, 36], light: [0.72, 0.62, 0.47], fill: [0.16, 0.19, 0.23], ambient: [0.1, 0.1, 0.12], haze: [0.78, 0.8, 0.8], ground: { height: 3.4, rolls: { high: 210, but: /asphalt/i } } },
  'GC_FAR_ISLE_LAND.TED': { sky: 'Day_Blue_Sky', sun: [130, 44], light: [0.72, 0.68, 0.57], fill: [0.15, 0.2, 0.24], ambient: [0.1, 0.11, 0.13], haze: [0.72, 0.83, 0.9] },
  // Republic at War's have skies of their own, which stay, as does where their sun is. Umbara is dark, but a pilot must
  // tell what is near from what is far, and its spikes stand well off the base (`apart`). `glow`: how bright its glowing
  // plants light the ground about them and the air (sflandglow.js), `mist`: the colour of what lies in its hollows, `dye`: what its
  // sky's own colours are multiplied by. As the show has it: land nearly black, violet haze low down and a darker sky over it,
  // so that all that stands is a shape against it, and what glows is the only strong colour.
  '_LAND_PLANET_UMBARA_02.TED': { light: [0.3, 0.27, 0.56], fill: [0.12, 0.06, 0.2], ambient: [0.06, 0.05, 0.13], haze: [0.25, 0.14, 0.38], dye: [0.8, 0.3, 0.62], glow: 0.34, mist: [0.17, 0.08, 0.27], ground: { apart: 330, tile: 3200, sunk: /tentacle/i } },
  // (its ground is one glaring turquoise, and brown mud no part of its city: `mute`, how much of its ground's colour goes,
  // `floor`, what lies under what is built, `paler`: its paving, near black in this light)
  '_LAND_PLANET_CHRISTOPHSIS_02.TED': { mute: 0.45, paler: [/christoph.*tile/i, 1.7], ground: { floor: /christoph.*(tile|road)/i, unlit: /streetlight/i } },
  // (`not`: a time of day left out. In its clear snow the whole sky is white, and craft are lost against it. `calm`: its
  // snow never stops falling, in long streaks out of a bright sky)
  '_LAND_PLANET_RHEN_VAR_02.TED': { not: /Day_Snow/i, calm: true },
  // (its night is one dark green)
  '_LAND_PLANET_BOZ_PITY_02.TED': { not: /Night/i, ground: { tile: 3200 } }
};
// Maps whose own weather is not drawn: every time of day of theirs has rain, from a blue sky with white clouds.
const DRY = new Set(['_LAND_TEMPERATE_12.TED', '_LAND_TEMPERATE_13.TED']);
// (and some of their ground is painted black, or has no picture at all, or a black shade laid over it)
function lit(terrain, mute = 0, paler = null) {
  if (paler) terrain = { ...terrain, layers: terrain.layers.map(l => (l.diffuse && paler[0].test(l.texture || '') ? { ...l, diffuse: l.diffuse.map(c => Math.min(1, c * paler[1])) } : l)) };
  if (mute) {
    const pale = d => d.map(c => c + (0.8 * (0.35 * d[0] + 0.45 * d[1] + 0.2 * d[2]) - c) * mute);
    terrain = { ...terrain, layers: terrain.layers.map(l => (l.diffuse ? { ...l, diffuse: pale(l.diffuse) } : l)) };
  }
  const { layers, shade, layerIndex } = terrain,
    plain = layers[0];
  return {
    ...terrain,
    layers: layers.map((l, k) => (!l.texture ? (!layerIndex.includes(k) ? l : { ...l, texture: plain.texture, bump: plain.bump, tile: plain.tile, diffuse: [0.75, 0.75, 0.75] }) : Math.max(...l.diffuse) < 0.05 ? { ...l, diffuse: [0.75, 0.75, 0.75] } : l)),
    shade: shade.map(s => Math.max(s, 150))
  };
}
function airOf(env, { sky, sun, light, fill, ambient, haze, dye }) {
  if (!sky)
    return {
      ...env,
      dye,
      lights: env.lights.map((l, k) => ({ ...l, color: (k ? fill : light) || l.color })),
      ambient: ambient || env.ambient,
      fog: haze ? { ...env.fog, on: true, color: haze } : env.fog
    };
  const type = db.type(sky);
  if (!type || env.landSkies?.length) return env;
  const [a, b] = sun.map(d => (d * Math.PI) / 180),
    way = (yaw, up) => [Math.cos(up) * Math.cos(yaw), Math.cos(up) * Math.sin(yaw), Math.sin(up)];
  return {
    ...env,
    landSkies: [type],
    // (its picture of the sun is ahead of it; it stands upright, or what is under its horizon would show as pillars in the sky)
    skyAngles: { ...env.skyAngles, [type.name.toUpperCase()]: [0, sun[0] - 90] },
    lights: env.lights.map((l, k) => ({ ...l, color: k ? fill : light, intensity: k ? 0.5 : 0.7, dir: k ? way(a + (k === 1 ? 2 : 4), -0.2) : way(a, b) })),
    ambient,
    fog: { ...env.fog, on: true, color: haze }
  };
}

// The environments of land map `file` (`map`, loaded) that are used, with one of them on: not one that is left out (AIR
// `not`), nor one with a black haze, which stands as a dark band along the sky and hides the far ground. (`?dssky=noon` in
// the address asks for one by name, of all of them.)
const skyAsked = () => (globalThis.location && new URLSearchParams(location.search).get('dssky')) || '';
export function fitSkies(map, file) {
  const { not } = AIR[file.toUpperCase()] || {},
    all = map.environments || [],
    seen = skyAsked() ? all : all.filter(e => !not?.test(e.name || '')),
    clear = skyAsked() ? all : seen.filter(e => !e.fog?.color || Math.max(...e.fog.color) >= BLACK),
    fit = clear.length ? clear : seen;
  if (!fit.length) return { environments: map.environments, environment: map.environment, activeEnvironment: map.activeEnvironment };
  const on = Math.max(0, fit.indexOf(map.environment));
  return { environments: fit, environment: fit[on], activeEnvironment: on };
}

// Lays the ground of land map `file` under the battle whose map is `map` (which may be that land map itself), and which
// keeps nothing of its own: the battle is fought over the ground, in the land map's light and at its place.
export async function layLand(map, file, load, startEnvironment, ready = null, other = false) {
  // (a map of our own that the page has read already is not read again)
  const src = (map.made && map.file === file && !other ? null : await remakeOf(file, load, other)) || (map.terrain && map.file === file ? { ...map } : await load(file));
  const name = LAND_NAMES[file.toUpperCase()];
  if (name) {
    src.planet = landPlanet(name, src.planet);
    src.textId = landTextOf(name);
    db.text.set(src.textId, name);
  }
  const air = AIR[file.toUpperCase()];
  Object.assign(src, fitSkies(src, file));
  startEnvironment(src);
  if (air?.calm && src.environments?.length) {
    src.environments = src.environments.map(e => ({ ...e, weather: '' }));
    src.environment = src.environments[src.activeEnvironment || 0];
  }
  const sky = skyAsked(),
    k = sky ? (src.environments || []).findIndex(e => e.name?.toUpperCase().includes(sky.toUpperCase())) : -1;
  if (k >= 0) {
    src.environment = src.environments[k];
    src.activeEnvironment = k;
  }
  // (rain without end out of a bright sky)
  if (DRY.has(file.toUpperCase()) && src.environment) src.environment.weather = '';
  if (air && src.environment) {
    src.terrain = lit(src.terrain, air.mute, air.paler);
    src.environment = airOf(src.environment, air);
    if (src.environments?.length) src.environments = src.environments.map((e, i) => (i === (src.activeEnvironment || 0) ? src.environment : e));
  }
  if (air?.without) src.objects = src.objects.filter(o => !air.without.test(o.type?.name));
  if (air?.woods) src.objects = src.objects.map(o => ({ ...o, type: db.type(air.woods[o.type?.name.toUpperCase()]) || o.type }));
  if (!src.made) sow(src, file);
  // (`sparse`: half of its treetops, which lie over each other, are left out. `groves`: its trees and bushes are whole groves in one piece, which hang over a slope and reach into what stands by them)
  const land = (map.sfLand = makeLand(src, madeOf(file) || cityOf(file) || (air ? { groves: true, sparse: !!air.woods, glow: air.glow, mist: air.mist, ...air.ground } : { cliffs: CLIFFS[file.toUpperCase()] })));
  land.map = file;
  map.objects = [];
  map.terrain = null;
  map.planet = src.planet;
  map.textId = src.textId;
  map.playMin = [-land.outX, -land.outY];
  map.playMax = [land.outX, land.outY];
  map.environments = src.environments;
  map.environment = src.environment;
  map.activeEnvironment = src.activeEnvironment;
  await ready?.(land);
  return land;
}

// How low an AI craft on its way from (x, y, z) to (gx, gy) may aim there, so it climbs in time for what lies between:
// the steepest climb any ground within `ahead` of it asks for, carried on to where it is going.
export function floorAhead(land, x, y, z, gx, gy, ahead) {
  const d = Math.hypot(gx - x, gy - y) || 1,
    ux = (gx - x) / d,
    uy = (gy - y) / d,
    end = Math.min(d, ahead);
  let up = -Infinity;
  for (let s = 80; s < end; s += 80) up = Math.max(up, (land.floorAt(x + ux * s, y + uy * s) - z) / s);
  return Math.max(up > 0 ? z + up * d : -Infinity, land.floorAt(gx, gy));
}
