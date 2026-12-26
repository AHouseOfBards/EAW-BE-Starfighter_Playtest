// A ground raid over a city (sfland.js, sflandthings.js). A city's ground is spread out less than open country, and is no
// higher than on its own map, so its towers stand well over its streets. Its map's water, and the great places named in
// CITIES, are kept with what stands along them. All the rest is a grid of streets, some of them avenues, that goes on past
// the map's edges as far as can be seen. Between the streets are blocks, and each block is built up from side to side: it is
// cut into plots, and each plot has a base as large as itself with something on it, or is one low building. How tall goes by
// the quarter: a few tall centres, low quarters between, and low ones about the raid's targets, each of which has a square to
// itself. The same on every page: nothing here is random.
//
// The buildings are the base game's own models, named by their files, which every mod has too: a mod may have dropped the
// props that use them.
import { footOf } from './sflandseat.js';
import { landSolidOf } from './collmesh.js';
import { SRC_CELL, noise } from './sfland.js';
import { bankAt, basinsOf, inBasin, levelBasin, settleBasins } from './sflandquay.js';

// The cities: how far each is spread out and up, how near an AI craft keeps to the roofs beside a street, how far its
// battle reaches at least (units); and on its own map, the height of its streets, between which heights its sunken lots
// lie, the country to build over (`open`, south of it), the avenue the grid starts from (`avenue`, x), the canal with a
// quay on both sides that goes on past the map (`quays`, y), another avenue the grid must have (`cross`, y), how near its
// water the map is kept as it is (`shore`), its great places (`places`: x, y, across), and where what it has raised slopes
// down to its edge (`slope`, y). `grand`: near which places its grand avenues run, walled in by its taller buildings, those
// along its y and those along its x (the battle's units). `centres`: where it is tall, in
// the battle's units (x, y, how far round, how tall).
const USUAL = { city: true, ground: 1.5, height: 1, look: 150, half: 4600, margin: 4800 };
export const CITIES = {
  '_LAND_PLANET_MUUNILINST_01.TED': {
    level: 110,
    lots: [30, 80],
    open: 1320,
    avenue: [3353, 3487],
    canal: [1320, 1720],
    quays: [1200, 1840],
    cross: [5333, 5467],
    shore: 90,
    places: [[3408, 5395, 300]],
    slope: [6400, 6740],
    grand: [[-2040, 4200], [1440]],
    centres: [
      [-2700, 900, 1700, 1],
      [3300, 3700, 1300, 0.85],
      [2900, -4500, 1500, 0.8],
      [-4200, -4600, 1300, 0.7],
      [-3900, 5200, 1500, 0.75],
      [6200, 200, 1500, 0.8]
    ]
  }
};
export const cityOf = file => {
  const own = CITIES[String(file || '').toUpperCase()];
  return own ? { ...USUAL, ...own } : null;
};

const TOWER = /Civ_Structure|Skyscraper|Tower_Block/i;
// Walls and fronts that make one long line on the map: they are drawn out as far as the ground is.
const LINE = /wall|facade|railing|girder/i;
// How far under the streets a front's foot is, where it is the wall of a pool.
const BURIED = -200;
// The kerbs round its water: half their length (the map's units); how much higher one round a pool stands than its map has
// it, to show over the paving (the battle's).
const KERB = /HalfWall_B$/i,
  KERB_HALF = 66,
  KERB_UP = 6,
  // the covered ways over a great place, which its map hangs in the air: down onto the roof in the middle, and out over
  // the fronts to the kerb all round it, one length more on each
  WAYS = /Urban_Tunnel/i,
  WAYS_DOWN = 77,
  WAYS_OUT = 1.34,
  WAYS_STEP = 130,
  // what is built out over an edge, its foot in the bank on one side only: the walls along a canal, the paving on them
  EDGE = /HalfWall|Urban_Square_A/i,
  // what lies flat on a pool's bed, its rim under the bank
  BED = /Urban_Girder/i;
// How far past the battle its buildings are solid, and how far out there are any.
const SOLID = 3200,
  SEEN = 15000;
// The streets of the grid: a side street, and every third an avenue; the blocks between them (units, all of whole ground
// cells, so a street's edge is a straight line), and the pavement round each.
const C = 40,
  SIDE = 120,
  AVENUE = 200,
  BLOCK = 520,
  PAVEMENT = 9;

export const isTower = T => TOWER.test(T.name);
export const isLine = T => LINE.test(T.name);
// (what grows wild, and rocks, have no place in a street)
export const isWild = T => /rock|bush|cover|pine|tree|grass|_mnt_/i.test(T.name);

const unit = (a, b) => (noise(a * 1.37 + 5.13, b * 1.91 - 3.71) + 1) / 2;
// (one of a kind for whole numbers, evenly spread from 0 to 1)
export const pick = (a, b, k = 0) => {
  let h = Math.imul(Math.round(a), 374761393) ^ Math.imul(Math.round(b), 668265263) ^ Math.imul(k + 11, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = Math.imul(h ^ (h >>> 16), 2246822519);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
};
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ease = t => t * t * (3 - 2 * t);

// The streets across one axis: [from, to, whether an avenue], in order. `fixed` are those the city must have; blocks of
// about the same size fill the gaps between them, and go on past the outermost.
function streetsOf(fixed, reach, salt) {
  const ends = fixed.slice().sort((a, b) => a[0] - b[0]),
    out = ends.map(e => [e[0], e[1], true]),
    fill = (a, b) => {
      const n = Math.max(1, Math.round((b - a + SIDE) / (BLOCK + SIDE * 1.3))),
        wide = [];
      for (let k = 1; k < n; k++) wide.push(k % 3 ? SIDE : AVENUE);
      let left = b - a - wide.reduce((s, w) => s + w, 0),
        at = a;
      for (let k = 0; k < n - 1; k++) {
        const w = C * Math.round((left / (n - k)) * (0.82 + 0.36 * unit(k + 0.5 + a / 997, salt)) / C);
        left -= w;
        at += w;
        out.push([at, at + wide[k], wide[k] === AVENUE]);
        at += wide[k];
      }
    };
  for (let k = 0; k + 1 < ends.length; k++) fill(ends[k][1], ends[k + 1][0]);
  for (const way of [1, -1]) {
    let at = way > 0 ? ends.at(-1)[1] : ends[0][0];
    for (let k = 1; Math.abs(at) < reach; k++) {
      const wide = k % 3 ? SIDE : AVENUE,
        a = at + way * C * Math.round((BLOCK * (0.78 + 0.44 * unit(k * way + 0.5, salt))) / C),
        b = a + way * wide;
      out.push([Math.min(a, b), Math.max(a, b), wide === AVENUE]);
      at = b;
    }
  }
  return out.sort((a, b) => a[0] - b[0]);
}

// The lie of a city, for makeLand: `O` its options, (cx, cy) the map's place at the battle's middle.
export function cityPlan(map, O, cx, cy) {
  const t = map.terrain,
    n = t.size,
    K = O.ground,
    side = (n - 1) * SRC_CELL,
    snap = v => Math.round(v / C) * C,
    X = v => (v - cx) * K,
    Y = v => (v - cy) * K,
    reach = side * K + SEEN,
    across = streetsOf([O.avenue.map(v => snap(X(v)))], reach, 1.7),
    along = streetsOf([O.quays, O.cross].map(e => e.map(v => snap(Y(v)))), reach, 8.3),
    canal = O.canal.map(v => snap(Y(v))),
    ends = side * K * 0.5 + 6000; // (as far as its water is laid)
  const inside = (L, v) => {
    let lo = 0,
      hi = L.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (L[mid][0] <= v) lo = mid;
      else hi = mid - 1;
    }
    return lo;
  };
  // The blocks that are squares (by their numbers), which are the raid's: `site` chooses them.
  const squares = new Set(),
    isSquare = (i, j) => squares.has(i + ',' + j);
  // Whether the side street before block (i, j), across or along, is built over there: two blocks are then one.
  const joined = (i, j, along) => pick(i, j, along ? 5 : 6) < 0.13 && !isSquare(i, j) && !isSquare(along ? i : i - 1, along ? j - 1 : j);
  const onGrid = (x, y) => {
    const i = inside(across, x),
      j = inside(along, y),
      a = x < across[i][1],
      b = y < along[j][1];
    if (a && !b && !across[i][2] && joined(i, j, false)) return false;
    if (b && !a && !along[j][2] && joined(i, j, true)) return false;
    return a || b || isSquare(i, j);
  };
  // The map itself: 3 its water, 1 what is kept as it is (its shores and its great places), 2 what is built over.
  const own = new Uint8Array(n * n).fill(2),
    near = Math.ceil(O.shore / SRC_CELL);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) if (j * SRC_CELL >= O.open && t.heights[j * n + i] < O.lots[0]) own[j * n + i] = 3;
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      if (own[j * n + i] === 3) continue;
      let keep = O.places.some(([x, y, r]) => Math.hypot(i * SRC_CELL - x, j * SRC_CELL - y) < r);
      for (let a = -near; a <= near && !keep; a++)
        for (let b = -near; b <= near && !keep; b++)
          if (a * a + b * b <= near * near && own[Math.max(0, Math.min(n - 1, j + a)) * n + Math.max(0, Math.min(n - 1, i + b))] === 3) keep = true;
      if (keep) own[j * n + i] = 1;
    }
  const ownAt = (x, y) => {
    const i = Math.round((x / K + cx) / SRC_CELL),
      j = Math.round((y / K + cy) / SRC_CELL);
    return i < 0 || j < 0 || i >= n || j >= n ? -1 : own[j * n + i];
  };
  const basins = [],
    basinAt = (x, y) => basins.find(b => inBasin(b, x, y)),
    channel = (x, y) => y > canal[0] && y < canal[1] && Math.abs(x) < ends && !(across[inside(across, x)][2] && x < across[inside(across, x)][1]);
  let wet = channel;
  // What the ground at (x, y) is: 'street', 'block' or 'water'.
  const kindAt = (x, y) => {
    const o = ownAt(x, y);
    if (o === 1) return 'street';
    if (o === 3 || (o < 0 && wet(x, y))) return 'water';
    return onGrid(x, y) ? 'street' : 'block';
  };
  // The map's own heights, with all that is built over at the level of its streets, and the edges of what is kept with it.
  const heights = Float32Array.from(t.heights);
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const k = j * n + i;
      const y = j * SRC_CELL;
      if (own[k] === 2 || (own[k] === 1 && y < O.open)) {
        // (a raised place stays raised, but slopes down to where the map ends)
        const up = y < O.open ? 0 : heights[k] - O.level;
        heights[k] = O.level + (up > 8 ? up * clamp((O.slope[1] - y) / (O.slope[1] - O.slope[0]), 0, 1) : 0);
      }
      else if (own[k] === 1 && heights[k] < O.level && heights[k] >= O.lots[0])
        for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) if (own[Math.max(0, Math.min(n - 1, j + a)) * n + Math.max(0, Math.min(n - 1, i + b))] === 2) heights[k] = O.level;
    }
  // Its basins, each within the kerbs that its map has round it (sflandquay.js). Its ends are where an avenue runs over it,
  // past the map too.
  const was = heights.slice(),
    at = (x, y) => {
      const u = clamp((x / K + cx) / SRC_CELL, 0, n - 1.001),
        v = clamp((y / K + cy) / SRC_CELL, 0, n - 1.001),
        [i, j] = [Math.floor(u), Math.floor(v)],
        [a, b] = [u - i, v - j],
        k = j * n + i;
      return (was[k] * (1 - a) + was[k + 1] * a) * (1 - b) + (was[k + n] * (1 - a) + was[k + n + 1] * a) * b;
    },
    gone = (x, y, turn) => {
      const a = (turn * Math.PI) / 180,
        [u, v] = [-Math.sin(a) * KERB_HALF * K, Math.cos(a) * KERB_HALF * K];
      return Math.abs(Math.sin(2 * a)) > 0.5 && y / K + cy > O.quays[1] && (ownAt(x + u, y + v) === 2 || ownAt(x - u, y - v) === 2);
    },
    kerbs = map.objects
      .filter(o => KERB.test(o.type.name) && ownAt(X(o.pos[0]), Y(o.pos[1])) !== 2)
      .map(o => {
        // (a model's length lies along the map's y at no turn: sflandthings.js placed)
        const a = (o.rot[2] * Math.PI) / 180;
        return [X(o.pos[0]), Y(o.pos[1]), -Math.sin(a), Math.cos(a), KERB_HALF * K, o.rot[2]];
      })
      .filter(([x, y, , , , turn]) => !gone(x, y, turn));
  basins.push(...basinsOf(kerbs, (x, y) => ownAt(x, y) === 3 || (ownAt(x, y) < 0 && channel(x, y))));
  const past = across.filter(s => s[2] && (s[1] < X(0) || s[0] > X(side)));
  for (const b of basins.filter(b => b.open)) {
    const [p, q] = [b.line[0], b.line.at(-1)],
      way = p[0] > 0 ? 1 : -1,
      ring = past.filter(s => s[0] * way > 0).sort((a, z) => Math.abs(a[0]) - Math.abs(z[0]));
    b.open = false;
    let edge = way > 0 ? ring[0][0] : ring[0][1];
    b.line.push([edge, q[1]], [edge, p[1]]);
    // (and those beyond that)
    for (let k = 0; k < ring.length && Math.abs(edge) < ends; k++) {
      const a = way > 0 ? ring[k][1] : ring[k][0],
        z = ring[k + 1] ? (way > 0 ? ring[k + 1][0] : ring[k + 1][1]) : way * ends,
        [y0, y1] = [p[1], q[1]].sort((v, w) => v - w),
        [x0, x1] = [a, z].sort((v, w) => v - w);
      if (Math.abs(a) < ends) basins.push({ line: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]] });
      edge = z;
    }
  }
  for (const b of basins) levelBasin(b, at, O.level);
  if (basins.length) wet = (x, y) => Math.abs(x) < ends && !!basinAt(x, y);
  // (the ground beside them is as high as their edge: the map has a ditch behind a kerb here and there)
  const BESIDE = 90;
  for (const b of basins) {
    inBasin(b, 0, 0);
    const [x0, y0, x1, y1] = [b.box[0] - BESIDE, b.box[1] - BESIDE, b.box[2] + BESIDE, b.box[3] + BESIDE];
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        const [x, y] = [X(i * SRC_CELL), Y(j * SRC_CELL)],
          k = j * n + i;
        if (x < x0 || x > x1 || y < y0 || y > y1) continue;
        // (as high as its edge near that, for the ground beside it is read from this too; the bank itself: heightAt)
        if (inBasin(b, x, y)) {
          const [d, top] = bankAt(b, x, y, true);
          heights[k] = d < 60 ? top : 0;
        }
        else if (!basinAt(x, y)) {
          const [d, top] = bankAt(b, x, y, true);
          if (d < BESIDE && heights[k] < top) heights[k] = d < 45 ? top : Math.max(heights[k], Math.min(top, O.level));
        }
      }
  }
  // Its height at (x, y), on the map's scale.
  const heightAt = (x, y, sample) => {
    const b = Math.abs(x) < ends && basinAt(x, y);
    if (b) return bankAt(b, x, y);
    if (ownAt(x, y) < 0) return O.level;
    return sample(heights, (x / K + cx) / SRC_CELL, (y / K + cy) / SRC_CELL);
  };
  // Whether a plot stands along one of the grand avenues, those nearest to where the city wants them.
  const nearest = (L, v) => L.filter(s => s[2]).reduce((a, s) => (Math.abs((s[0] + s[1]) / 2 - v) < Math.abs((a[0] + a[1]) / 2 - v) ? s : a)),
    grandX = O.grand[0].map(v => nearest(across, v)),
    grandY = O.grand[1].map(v => nearest(along, v)),
    grand = (x0, y0, x1, y1) => (grandX.some(s => x1 > s[0] - 40 && x0 < s[1] + 40) || grandY.some(s => y1 > s[0] - 40 && y0 < s[1] + 40) ? 1 : 0);
  // How far (x, y), in a street or a square, is from the nearest block (at most `most`), 0 in one.
  const room = (x, y, most = 400) => {
    if (kindAt(x, y) === 'block') return 0;
    if (ownAt(x, y) === 1) return 130;
    let d = most;
    const i = inside(across, x),
      j = inside(along, y);
    for (let a = i - 2; a <= i + 1; a++)
      for (let b = j - 2; b <= j + 1; b++) {
        if (!across[a] || !across[a + 1] || !along[b] || !along[b + 1] || isSquare(a, b)) continue;
        d = Math.min(d, Math.hypot(Math.max(across[a][1] - x, 0, x - across[a + 1][0]), Math.max(along[b][1] - y, 0, y - along[b + 1][0])));
      }
    return d;
  };

  // (its ground's look: past the map's own streets, the paving of its streets and a darker one of its blocks, which are
  // added to the map's layers as places of no other use)
  const paved = t.layers.map((L, k) => k).filter(k => t.layers[k].texture && own.some((o, c) => o === 1 && t.layerIndex[c] === k)),
    count = k => t.layerIndex.reduce((s, v, c) => s + (v === k && own[c] === 1), 0),
    first = paved.map(k => [k, count(k)]).sort((a, b) => b[1] - a[1])[0][0],
    dark = t.layers.length;
  const terrain = {
    ...t,
    layers: [...t.layers, { ...t.layers[first], diffuse: [0.74, 0.74, 0.76] }],
    layerIndex: Uint8Array.from([...t.layerIndex, first, dark]),
    shade: Uint8Array.from([...t.shade, 254, 254])
  };
  const cellAt = (x, y) => {
    const o = ownAt(x, y);
    if (o === 1 || o === 3) {
      const c = Math.round((y / K + cy) / SRC_CELL) * n + Math.round((x / K + cx) / SRC_CELL);
      // (but for the dark ground of its lots, where that comes up to a street, and the banks of its pools)
      if (o === 3) return y / K + cy > O.quays[1] && heights[c] > O.lots[0] ? n * n : n * n + 1;
      // (nor its country, by the water)
      if (y / K + cy > O.open && Math.min(...t.layers[t.layerIndex[c]].diffuse) > 0.6) return c;
    }
    if (kindAt(x, y) === 'block') return n * n + 1;
    return n * n;
  };

  // The square for a building of the raid's that needs `r` about it and is wanted at (x, y): the middle of the nearest block
  // clear of what the map has there and as far from the others (`placed`) as they are to be. That block is then a square.
  const site = (x, y, r, placed, apart, half) => {
    let best = null,
      least = Infinity;
    for (let i = 0; i + 1 < across.length; i++)
      for (let j = 0; j + 1 < along.length; j++) {
        const px = (across[i][1] + across[i + 1][0]) / 2,
          py = (along[j][1] + along[j + 1][0]) / 2;
        let bad = Math.hypot(px - x, py - y);
        if (bad > 3000 || Math.abs(px) > half - 950 || Math.abs(py) > half - 950) continue;
        for (let a = 0; a < 16; a++) for (const d of [0.5, 1]) if (ownAt(px + Math.cos((a * Math.PI) / 8) * d * (r + 60), py + Math.sin((a * Math.PI) / 8) * d * (r + 60)) !== 2) bad += 2000;
        for (const p of placed) bad += 6 * Math.max(0, apart - Math.hypot(p.x - px, p.y - py));
        if (bad < least) {
          least = bad;
          best = { x: px, y: py, i, j };
        }
      }
    squares.add(best.i + ',' + best.j);
    return { x: best.x, y: best.y };
  };
  // Whether something of the map's own is in the way of a basin's new walls: an old front by its edge, or what lay in its bed or
  // stood out over it.
  const over = (b, x, y, name) => {
    const wall = /facade/i.test(name),
      [x0, y0, x1, y1] = (inBasin(b, x, y), b.box);
    if (x < x0 - 110 || x > x1 + 110 || y < y0 - 110 || y > y1 + 110 || (!wall && !inBasin(b, x, y))) return false;
    return bankAt(b, x, y, true)[0] < 110 ? wall || (inBasin(b, x, y) && bankAt(b, x, y, true)[0] > 15) : inBasin(b, x, y);
  };
  // How something of the map's own stands (`o` as its map has it, `to` its place): as high as there, for some lie deep
  // under the banks of its pools. What makes up a great place is all spread out with it, or it would come apart; a line of
  // walls (`line`) is drawn out along itself, its foot a little under the ground.
  const sorted = Float32Array.from(t.heights).sort(),
    base = sorted[sorted.length >> 1];
  const standing = (o, to, line) => {
    const place = O.places.find(([x, y, r]) => Math.hypot(o.pos[0] - x, o.pos[1] - y) < r);
    const held = WAYS.test(o.type.name) ? 'span' : EDGE.test(o.type.name) ? 'edge' : BED.test(o.type.name) ? 'flat' : null; // (for the tests: how it stands, if not flat)
    if (!place) return { ...to, held, z: o.pos[2] - base - (line ? 5 : 0) + (KERB.test(o.type.name) && o.pos[1] > O.quays[1] ? KERB_UP : 0), long: line ? K : 1 };
    const ways = WAYS.test(o.type.name),
      k = ways ? WAYS_OUT : 1,
      out = ways ? { ...to, x: to.x + (o.pos[0] - place[0]) * K * (k - 1), y: to.y + (o.pos[1] - place[1]) * K * (k - 1) } : to;
    const one = { ...out, held, z: o.pos[2] - base - (ways ? WAYS_DOWN : 0), size: [K * to.scale * k, K * to.scale, to.scale], scale: to.scale * K },
      [dx, dy] = [o.pos[0] - place[0], o.pos[1] - place[1]];
    if (!ways || Math.hypot(dx, dy) * K < 80) return one;
    const a = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4);
    return [one, { ...one, x: one.x + WAYS_STEP * Math.cos(a), y: one.y + WAYS_STEP * Math.sin(a) }];
  };
  return {
    terrain,
    standing,
    heightAt,
    cellAt,
    kindAt,
    ownAt,
    across,
    along,
    canal,
    basins,
    settle: (h, X, Y, up) => settleBasins(basins, h, X, Y, up),
    wet: (x, y) => wet(x, y),
    isSquare,
    grand,
    joined,
    site,
    room,
    solid: Math.max(X(side), -X(0), O.half + SOLID),
    // whether what the map had there has gone, for a street or a block; the fronts of its
    // pools' walls too, for the banks there would half bury them, and the walls that ran on from a pool's kerb aslant
    // along a road of the map's that is no more, which would end in the middle of a street
    taken: (x, y, name, z, turn) => {
      if (ownAt(x, y) === 2 || (/facade/i.test(name) && z - base < BURIED) || basins.some(b => over(b, x, y, name))) return true;
      return KERB.test(name.split(' ')[0]) && gone(x, y, turn);
    },
    centres: O.centres
  };
}

// ---- its buildings
// The models: a flat step; what a plot is filled with, each drawn out to its size (`half`: only a front, so two stand back
// to back; `top`: how much of its depth is roof, where that slopes;
// `rim`: how much of its height is only the edge about its roof); what stands on those; towers, which keep their shape; and those of which there is one to a block, here and there.
const STEP = 'W_UrbanBlock_A.ALO',
  FILL = [
    { file: 'W_Urban_Builds_Generic01.ALO', rim: 0.115, odds: 0.2 },
    { file: 'W_Urban_Builds_Generic02.ALO', half: true, top: 0.46, odds: 0.25 },
    { file: 'W_Urban_Builds_Generic00.ALO', half: true, top: 0.78, rim: 0.115, odds: 0.25 },
    { file: 'W_UrbanWall_A.ALO', rim: 0.065, odds: 0.16 },
    { file: 'W_UrbanWall_B.ALO', rim: 0.065, odds: 0.14 }
  ],
  ROOF = ['W_UrbanSquare_D.ALO', 'W_UrbanSquare_C.ALO'],
  MIDDLE = ['W_UrbanBlock_B.ALO', 'W_Urban_Builds_Generic03.ALO', 'W_Bespin_Building02.ALO', 'W_AlderaanBuilding_E.ALO', 'W_AlderaanBuilding_A.ALO', 'W_Bespin_Building01.ALO', 'W_Urban_TarisBuild_A.alo'],
  TOWERS = 'ABCDEF'.split('').map(k => `W_Urban_CorBuild_${k}.alo`),
  GREAT = ['W_AlderaanBuilding_B.ALO', 'W_AlderaanBuilding_D.ALO'],
  DOMES = ['W_AlderaanBuilding_C.ALO', 'W_Bespin_Building03.ALO'];
export const cityModels = land => (land.city ? [STEP, ...FILL.map(f => f.file), ...ROOF, ...MIDDLE, ...TOWERS, ...GREAT, ...DOMES] : []);

// (as a type of the game's, for what reads one; the great ones keep their whole shape from far off)
const types = new Map();
const typeOf = file => {
  let t = types.get(file);
  if (!t)
    types.set(
      file,
      (t = {
        name: (GREAT.includes(file) ? 'Great_Building ' : 'Tower_Block ') + file,
        tag: 'Prop',
        has: k => k === 'Land_Model_Name',
        str: k => (k === 'Land_Model_Name' ? file : ''),
        num: (k, d = 0) => (k === 'Scale_Factor' ? 1 : d),
        list: () => [],
        behaviors: () => new Set()
      })
    );
  return t;
};

// How tall the city is about (x, y), from 0 to 1.
function tallness(land, x, y) {
  let d = 0.1 + 0.3 * Math.max(0, noise(x / 1900 + 3.3, y / 1900 - 8.1)) + 0.12 * noise(x / 420, y / 420 + 9);
  for (const [cx, cy, r, k] of land.city.centres) d = Math.max(d, k * Math.exp(-((x - cx) ** 2 + (y - cy) ** 2) / (r * r)) + 0.1 * noise(x / 420, y / 420 + 9));
  // (past where anyone flies, a skyline of its own)
  const past = Math.max(Math.abs(x) - land.halfX, Math.abs(y) - land.halfY);
  if (past > 1500) d = Math.max(d, Math.min(1, (past - 1500) / 2500) * 1.5 * Math.max(0, noise(x / 3300 - 4.4, y / 3300 + 6.2)));
  // (low about the raid's targets)
  return clamp(d * (0.12 + 0.88 * ease(clamp((toTarget(land, x, y) - 450) / 900, 0, 1))), 0, 1);
}
// How far (x, y) is from the nearest of the raid's targets.
const toTarget = (land, x, y) => (land.standing || []).reduce((d, s) => Math.min(d, Math.hypot(x - s.x, y - s.y)), Infinity);

// Everything built on `land`'s blocks: `{ type, x, y, z, rot, scale, size, tint, far }`, `far` for what is only seen.
// `modelOf` gives a model file's data.
export function buildingsOf(land, modelOf) {
  const P = land.city,
    out = [],
    boxes = new Map();
  const boxOf = file => {
    if (!boxes.has(file)) boxes.set(file, landSolidOf(modelOf(file))?.box || null);
    return boxes.get(file);
  };
  // (some have a pipe or a stem under them: how much of its height nearly all of the foot is over that, which goes down)
  const stems = new Map();
  const stemOf = file => {
    if (!stems.has(file)) {
      const shape = landSolidOf(modelOf(file)),
        zs = footOf(shape).at.filter((_, i) => i % 3 === 2).sort((a, b) => a - b);
      stems.set(file, zs.length ? (zs[zs.length >> 2] - shape.box[2]) / (shape.box[5] - shape.box[2]) : 0);
    }
    return stems.get(file);
  };
  // `file` standing on height `z` in the middle of (x, y), `wide` across, `deep` along and `high`, a quarter turn or more
  // round (`turn`); how high it reaches.
  const put = (file, x, y, z, wide, deep, high, turn, tint, far) => {
    const b = boxOf(file);
    if (!b) return z;
    const odd = turn % 2,
      // (a model's own x runs along the world's y when it is not turned)
      sx = (odd ? wide : deep) / (b[3] - b[0]),
      sy = (odd ? deep : wide) / (b[4] - b[1]),
      sz = high / (b[5] - b[2]),
      a = (turn * Math.PI) / 2,
      ox = (-(b[1] + b[4]) / 2) * sy,
      oy = ((b[0] + b[3]) / 2) * sx,
      c = Math.round(Math.cos(a)),
      s = Math.round(Math.sin(a));
    out.push({ type: typeOf(file), x: x - (ox * c - oy * s), y: y - (ox * s + oy * c), z: z - b[2] * sz, rot: [0, 0, turn * 90], scale: Math.max(sx, sy, sz), size: [sx, sy, sz], tint, far });
    return z + high;
  };
  // (a tower `high` tall, as wide as that makes it and no wider than `room`; how wide that is)
  const wideAt = (file, high, room) => {
    const b = boxOf(file);
    return b ? Math.min(room, (Math.max(b[3] - b[0], b[4] - b[1]) * high) / (b[5] - b[2])) : 0;
  };
  const tower = (file, x, y, z, high, room, turn, tint, far) => {
    const b = boxOf(file);
    if (!b) return;
    const w = wideAt(file, high, room),
      k = w / Math.max(b[3] - b[0], b[4] - b[1]),
      odd = turn % 2;
    put(file, x, y, z - stemOf(file) * high, (odd ? b[3] - b[0] : b[4] - b[1]) * k, (odd ? b[4] - b[1] : b[3] - b[0]) * k, high, turn, tint, far);
  };
  const open = (x0, y0, x1, y1) => {
    // whether a plot may be built on: level, and clear of what the map keeps and of the raid's own ground
    for (const p of land.pads) if (Math.hypot(Math.max(x0 - p.x, 0, p.x - x1), Math.max(y0 - p.y, 0, p.y - y1)) < p.r + 25) return false;
    const m = Math.ceil((x1 - x0) / 30),
      q = Math.ceil((y1 - y0) / 30),
      z = land.heightAt((x0 + x1) / 2, (y0 + y1) / 2);
    for (let i = 0; i <= m; i++)
      for (let j = 0; j <= q; j++) {
        const x = x0 + ((x1 - x0) * i) / m,
          y = y0 + ((y1 - y0) * j) / q,
          o = P.ownAt(x, y);
        // (nor on a slope)
        if ((o !== 2 && o !== -1) || Math.abs(land.heightAt(x, y) - z) > 4) return false;
      }
    return true;
  };

  // Fills (x, y), `w` across and `d` along, with a building of kind `k` of FILL, `h` high; how high its roof is.
  const fill = (k, x, y, z, w, d, h, turn, tint, far) => {
    const f = FILL[k];
    const roof = z + h * (1 - (f.rim || 0));
    if (!f.half) {
      put(f.file, x, y, z, w, d, h, turn, tint, far);
      return roof;
    }
    // (a front faces the way it is turned)
    for (const t of [turn, turn + 2]) {
      const a = t % 2;
      put(f.file, x + (a ? 0 : (w / 4) * (t % 4 ? -1 : 1)), y + (a ? (d / 4) * (t % 4 === 3 ? -1 : 1) : 0), z, a ? w : w / 2, a ? d / 2 : d, h, t % 4, tint, far);
    }
    return roof;
  };
  // How wide and deep the roof of one is, `w` by `d` at its foot.
  const roofOf = (k, w, d, turn) => (FILL[k].top ? (turn % 2 ? [w, d * FILL[k].top] : [w * FILL[k].top, d]) : [w, d]);
  // The kind for the plot (x0, y0) to (x1, y1), by the number `u` from 0 to 1: never that of one beside it, and with a `flat`
  // roof all over for what is as wide as that. `made`: the plots about it so far.
  let made = [];
  const kindOf = (x0, y0, x1, y1, u, flat = false) => {
    const by = new Set(made.filter(m => m.x0 < x1 + 12 && m.x1 > x0 - 12 && m.y0 < y1 + 12 && m.y1 > y0 - 12).map(m => m.k)),
      left = FILL.map((f, k) => (by.has(k) || (flat && f.top < 0.6) || !boxOf(f.file) ? 0 : f.odds)),
      all = left.reduce((s, v) => s + v, 0);
    let k = 0;
    if (all) for (u *= all; k < FILL.length - 1 && (!left[k] || u >= left[k]); k++) u -= left[k];
    made.push({ x0, y0, x1, y1, k });
    return k;
  };

  const lot = (x0, y0, x1, y1, far) => {
    const x = (x0 + x1) / 2,
      y = (y0 + y1) / 2,
      w = x1 - x0,
      d = y1 - y0,
      least = Math.min(w, d),
      u = k => pick(x, y, k),
      row = far ? 0 : P.grand(x0, y0, x1, y1) * ease(clamp((toTarget(land, x, y) - 380) / 350, 0, 1)),
      T = Math.max(tallness(land, x, y), row * (0.42 + 0.3 * u(15))),
      g = land.heightAt(x, y) - 2,
      turn = Math.floor(u(1) * 4),
      l = 0.82 + 0.22 * u(2),
      warm = (u(3) - 0.5) * 0.14,
      tint = [l * (1 + warm), l, l * (1 - warm)],
      odds = row > 0.5 ? 0.62 * u(4) : u(4);
    // (a taller kind the taller the quarter, and nothing low along a grand avenue)
    const kind = odds < 1.25 * T - 0.12 ? 'tower' : odds < 1.5 * T + 0.3 ? 'middle' : 'low';
    if (kind === 'low') {
      if (!far && u(14) < 0.14 && least > 110) {
        const z = put(STEP, x, y, g, w, d, 12, turn, tint, far);
        tower(DOMES[u(5) < 0.6 ? 0 : 1], x, y, z - 1, least * (u(5) < 0.6 ? 0.56 : 0.4), least * 0.94, turn, tint, far);
        return;
      }
      const k = far ? 0 : kindOf(x0, y0, x1, y1, u(5)),
        h = 34 + 62 * u(6),
        z = fill(k, x, y, g, w, d, h, turn, tint, far);
      if (far || least < 70) return;
      // (what is on its roof)
      const [rw, rd] = roofOf(k, w, d, turn);
      if (u(7) < 0.4) put(ROOF[u(8) < 0.6 ? 0 : 1], x, y, z - 2, rw * 0.76, rd * 0.76, 16, turn, tint, far);
      else if (u(7) < 0.8) fill((k + 1 + Math.floor(u(8) * 4)) % 5, x + (u(9) - 0.5) * rw * 0.3, y + (u(10) - 0.5) * rd * 0.3, z - 1, rw * (0.35 + 0.3 * u(11)), rd * (0.35 + 0.3 * u(12)), 16 + 34 * u(13), turn, tint, far);
      return;
    }
    if (kind === 'middle') {
      const h = 85 + 150 * T + 55 * u(6);
      if (far || u(5) < 0.55) {
        // one building over the whole plot, its top storeys further in
        const k = far ? 0 : kindOf(x0, y0, x1, y1, u(8)),
          low = Math.min(k > 2 ? 90 : 190, h * (0.45 + 0.4 * u(7))),
          z = fill(k, x, y, g, w, d, low, turn, tint, far),
          [rw, rd] = roofOf(k, w, d, turn),
          in_ = 0.52 + 0.24 * u(10);
        if (!far || h > 160) fill(far ? 0 : (k + 1 + Math.floor(u(9) * 2)) % 3, x, y, z - 1, rw * in_, rd * in_, h - low + 20, turn + 1, tint, far);
        return;
      }
      const z = u(7) < 0.35 ? put(STEP, x, y, g, w, d, 12, turn, tint, far) : fill(kindOf(x0, y0, x1, y1, u(8), true), x, y, g, w, d, 28 + 34 * u(10), turn, tint, far),
        file = MIDDLE[Math.floor(u(9) * MIDDLE.length)];
      tower(file, x, y, z - 1, h, least * 0.8, turn, tint, far);
      return;
    }
    const z = !far && u(5) < 0.25 ? put(STEP, x, y, g, w, d, 12, turn, tint, far) : fill(far ? 0 : kindOf(x0, y0, x1, y1, u(10), true), x, y, g, w, d, 36 + 52 * u(6), turn, tint, far),
      h = 150 + 330 * T ** 1.4 * (0.62 + 0.6 * u(7)) + 40 * u(8),
      q = Math.floor(u(9) * TOWERS.length),
      wide = wideAt(TOWERS[q], h, least * 0.84),
      // (slim ones stand in twos or fours)
      nx = clamp(Math.floor((w * 0.96) / (wide + 14)), 1, 2),
      ny = clamp(Math.floor((d * 0.96) / (wide + 14)), 1, 2);
    for (let i = 0; i < nx; i++)
      for (let j = 0; j < ny; j++) {
        const k = i * 2 + j,
          cx = x0 + (w * (i + 0.5)) / nx,
          cy = y0 + (d * (j + 0.5)) / ny;
        if (far && k && u(20 + k) < 0.5) continue;
        tower(TOWERS[k ? (q + Math.floor(u(24 + k) * 3)) % TOWERS.length : q], cx, cy, z - 1, h * (k ? 0.62 + 0.4 * u(28 + k) : 1), Math.min(w / nx, d / ny) * 0.84, (turn + k) % 4, tint, far);
      }
  };
  // Cuts a piece of ground into plots no longer than `most`, down to `least`, and builds on each.
  const cut = (x0, y0, x1, y1, most, far, depth = 0) => {
    const w = x1 - x0,
      d = y1 - y0,
      clear = far || open(x0, y0, x1, y1);
    if (clear && w <= most && d <= most) return void lot(x0, y0, x1, y1, far);
    if (!clear && Math.max(w, d) < 95) return;
    if (depth > 9) return;
    const f = 0.36 + 0.28 * pick(x0 + x1, y0 + y1, 40);
    if (w >= d) {
      const m = x0 + w * f;
      cut(x0, y0, m, y1, most, far, depth + 1);
      cut(m, y0, x1, y1, most, far, depth + 1);
    } else {
      const m = y0 + d * f;
      cut(x0, y0, x1, m, most, far, depth + 1);
      cut(x0, m, x1, y1, most, far, depth + 1);
    }
  };

  const most = SEEN + land.halfX,
    E = PAVEMENT;
  for (let i = 0; i + 1 < P.across.length; i++)
    for (let j = 0; j + 1 < P.along.length; j++) {
      const x0 = P.across[i][1],
        x1 = P.across[i + 1][0],
        y0 = P.along[j][1],
        y1 = P.along[j + 1][0],
        x = (x0 + x1) / 2,
        y = (y0 + y1) / 2;
      if (Math.max(Math.abs(x), Math.abs(y)) > most || P.isSquare(i, j)) continue;
      made = made.filter(m => m.x1 > x0 - 700);
      const past = Math.max(Math.abs(x), Math.abs(y)) - P.solid,
        far = past > 0,
        T = tallness(land, x, y),
        size = far ? 270 + Math.min(260, past / 25) : 150 + 90 * T + 50 * pick(i, j, 1);
      // (the side streets built over)
      if (!P.across[i][2] && P.joined(i, j, false)) cut(P.across[i][0] - E, y0 + E, x0 + E, y1 - E, size, far);
      if (!P.along[j][2] && P.joined(i, j, true)) cut(x0 + E, P.along[j][0] - E, x1 - E, y0 + E, size, far);
      // one great building to a block, here and there: a dome in a low quarter, a spire in a taller one
      const w = x1 - x0 - 2 * E,
        d = y1 - y0 - 2 * E,
        s = Math.min(w, d);
      if (pick(i, j, 2) < 0.045 && (far || open(x0, y0, x1, y1)) && !(land.standing || []).some(q => Math.hypot(q.x - x, q.y - y) < 1100)) {
        const z = put(STEP, x, y, land.heightAt(x, y) - 2, w, d, 12, 0, [1, 1, 1], far);
        if (T < 0.3 && pick(i, j, 3) < 0.6) tower(DOMES[0], x, y, z - 1, s * 0.6, s * 0.94, Math.floor(pick(i, j, 4) * 4), null, far);
        else tower(GREAT[pick(i, j, 3) < 0.5 ? 0 : 1], x, y, z - 1, s * (1 + 0.35 * T), s * 0.94, Math.floor(pick(i, j, 4) * 4), null, far);
        continue;
      }
      cut(x0 + E, y0 + E, x1 - E, y1 - E, size, far);
    }
  return out;
}

// Where the foot of a thing that stands by `m` meets the ground, [x, y, z] each. One laid on its side, as the kerbs round a
// pool are, stands on the side it lies on: its lowest corners.
export function footAt(shape, m) {
  const put = (T, i) => [m[0] * T[i] + m[4] * T[i + 1] + m[8] * T[i + 2] + m[12], m[1] * T[i] + m[5] * T[i + 1] + m[9] * T[i + 2] + m[13], m[2] * T[i] + m[6] * T[i + 1] + m[10] * T[i + 2] + m[14]],
    laid = Math.abs(m[10]) < 0.5 * Math.hypot(m[2], m[6], m[10]),
    T = laid ? shape.T : footOf(shape).at,
    out = [];
  for (let i = 0; i < T.length; i += 3) out.push(put(T, i));
  if (!laid) return out;
  const low = out.reduce((a, p) => Math.min(a, p[2]), Infinity) + 0.5;
  return out.filter(p => p[2] < low);
}
// How far a thing built out over an edge hangs over the ground where that is highest under it.
export function overEdge(shape, m, ground) {
  const foot = footAt(shape, m).map(([x, y, z]) => [ground(x, y), z]),
    high = Math.max(...foot.map(f => f[0]));
  return Math.max(...foot.filter(f => f[0] > high - 1).map(([g, z]) => z - g));
}
