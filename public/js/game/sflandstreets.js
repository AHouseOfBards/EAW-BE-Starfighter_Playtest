// What stands in the streets and squares of a city (sflandcity.js) in a raid on the ground: lamps, speeders parked along the
// walls, goods, road blocks, statues, trees in their beds, depots, landing pads, and a few wrecks that burn. Only to be seen: the battle knows nothing of it,
// so all of it is low, thin, or close by a wall. The same on every page. The models are the game's own, by their files.
import * as THREE from 'three';
import { getModelData, loadModel } from '../model.js';
import { landSolidOf } from './collmesh.js';
import { placed } from './sflandthings.js';
import { pick } from './sflandcity.js';

// Each kind's models, how long the longest side of one is (units; `up` its height instead, `size` all three), how far off
// it is drawn, and whether it varies in colour.
const crates = [1, 2, 3, 6, 7, 10, 21, 27].map(n => `W_crates${String(n).padStart(2, '0')}.alo`);
const KINDS = {
  lamp: { files: ['W_UrbanStreetLite.ALO'], up: 27, far: 2000 },
  parked: { files: ['NV_Sandspeeder.alo', 'NV_SwampSpeeder.alo'], long: 17, far: 1100, tint: true },
  truck: { files: ['RV_GallofreeHTT26.alo'], long: 30, far: 1400 },
  goods: { files: crates, long: 9, far: 700 },
  // (a side's own field walls: `barrier` is the Empire's and its like, `rampart` the Rebels')
  barrier: { files: ['EB_BASEWALL-MID.ALO'], long: 30, far: 1700 },
  rampart: { files: ['RB_BASEWALL-MID.ALO'], long: 30, far: 1700 },
  // (what closes a line of them at each end, where a piece is open: a short one, facing out)
  barrierEnd: { files: ['EB_BASEWALL-MID.ALO'], size: [18, 8, 16.5], far: 1700 },
  rampartEnd: { files: ['RB_BASEWALL-MID.ALO'], size: [18, 8, 16.5], far: 1700 },
  // (along the foot of the houses, each let into the wall behind it: windows with a door in the middle, a lower row of them,
  // and a doorway; and on the wall: a lit sign, and a canopy)
  shop: { files: ['W_UrbanTrainTunnel.ALO'], size: [60, 10, 18], far: 1500 },
  arcade: { files: ['W_UrbanTrainTunnel2.ALO'], size: [66, 10, 13], far: 1500 },
  doorway: { files: ['W_Urban_TarisBuild_B.alo'], size: [18, 10, 30], far: 1500 },
  sign: { files: ['W_Kamino_EdgeWall.ALO'], size: [24, 3, 4], far: 1300 },
  canopy: { files: ['W_UrbanSquare_D.ALO'], size: [30, 11, 1.2], far: 1100 },
  statue: { files: ['W_UrbanObiStatue.ALO', 'W_UrbanPalpStatue.ALO', 'W_UrbanOddStatue.ALO'], up: 44, far: 3000 },
  paving: { files: ['W_UrbanSquare_D.ALO', 'W_UrbanSquare_B.ALO', 'W_UrbanSquare_C.ALO'], size: [120, 120, 1], far: 3400, shade: 0.74 },
  // (the floor of a square, laid in a pattern of its own)
  tiles: { files: ['W_UrbanSquare_B.ALO'], size: [120, 120, 1], far: 3400, shade: 0.62 },
  slabs: { files: ['W_UrbanSquare_C.ALO'], size: [120, 120, 1], far: 3400, shade: 0.68 },
  plates: { files: ['W_UrbanSquare_D.ALO'], size: [120, 120, 1], far: 3400, shade: 0.7 },
  // (what is in a bed: the same slab, green)
  turf: { files: ['W_UrbanBlock_A.ALO'], size: [100, 100, 1], far: 2600, shade: [0.4, 0.52, 0.24] },
  // (beds for trees and hedges, a plinth, and what they hold)
  bed: { files: ['W_UrbanBlock_A.ALO'], size: [96, 34, 4], far: 2600, shade: 0.86 },
  lawn: { files: ['W_UrbanBlock_A.ALO'], size: [100, 100, 3], far: 2600, shade: 0.8 },
  hedge: { files: ['W_UrbanBlock_A.ALO'], size: [84, 11, 4], far: 1800, shade: 0.86 },
  plinth: { files: ['W_UrbanBlock_A.ALO'], size: [36, 36, 7], far: 3000 },
  cypress: { files: ['W_Bush_Cypress.ALO'], up: 34, far: 2200, sway: 0.3, shade: [0.62, 0.62, 0.5] },
  tree: { files: ['W_Tree_Ever_00_HI.ALO'], up: 38, far: 2200, sway: 0.25 },
  bush: { files: ['W_Bush_Temp00.ALO', 'W_LeafBush00.ALO'], long: 15, far: 1300, sway: 0.3, shade: [0.75, 0.75, 0.6] },
  grass: { files: ['W_GrndCvr_A.ALO'], size: [92, 92, 4], far: 900 },
  hall: { files: ['W_UrbanTrainTunnel.ALO'], long: 66, far: 3000 },
  vault: { files: ['W_UrbanTrainTunnel2.ALO'], long: 78, far: 3000 },
  container: { files: ['W_crates08.ALO', 'W_crates16.ALO'], size: [25, 11, 10], far: 1900, tint: 1.1 },
  tank: { files: ['W_FUEL_CELL_1.ALO', 'W_FUEL_CELL_2.ALO'], long: 46, far: 2200 },
  pipe: { files: ['W_FUEL_PIPE01.ALO'], long: 62, far: 1600 },
  // (what runs over the ground from a generator to what it feeds, a whole length at a time; and a low wall about its works)
  conduit: { files: ['W_FUEL_PIPE02.ALO'], size: [6, 100, 9], far: 1300 },
  rail: { files: ['W_UrbanHalfWall_B.ALO'], size: [62, 6, 11], far: 1500 },
  generator: { files: ['W_GENERIC_GENERATOR.ALO'], up: 46, far: 2800 },
  engine: { files: ['W_PROP_GENERATOR.ALO'], long: 42, far: 2200 },
  box: { files: ['W_PROP_PWRBOX.ALO', 'W_PROP_ELECBOX.ALO'], long: 9, far: 900 },
  bunker: { files: ['NB_BUNKER.ALO'], long: 62, far: 2800 },
  pad: { files: ['W_UrbanBlock_A.ALO'], size: [62, 62, 3.5], far: 3000 },
  landed: { files: ['UV_TyLander_Landing.alo', 'EV_LambdaShuttle_Landing.alo'], long: 40, far: 2000 },
  wreck: { files: ['RV_Snowspeeder_dmg.ALO'], long: 13, far: 1100 }
};
// How much of a street's length each front takes.
const LONG = { shop: 60, arcade: 66, door: 40, plain: 30 };
// How far past the battle there are any, and how many wrecks burn.
const PAST = 1400,
  WRECKS = 12;
// What colours canopies are.
const CLOTH = [
  [0.62, 0.2, 0.14],
  [0.2, 0.34, 0.5],
  [0.62, 0.44, 0.16],
  [0.22, 0.4, 0.3]
];
// How far in from a wall each stands, and how far apart lamps are.
const IN = { lamp: 13, parked: 19, goods: 15, statue: 22 },
  LAMPS = 140;
// How dark the patch under a thing is, and how much wider than the thing.
const UNDER = 0.72,
  ROUND = 1.5;

// What the raid's squares are, by the stage of the target in each: how many walls guard it in each quarter; what is along
// each edge (`yard`); or for a generator's, whose own works fill the middle, what is in each quarter close about it; the floor, and where it is laid; what is beside the ways in from each edge; and what is in each quarter.
const SQUARES = {
  1: [
    { walls: [3, 0, 2, 0], edges: [2, 0, 2, 1], floor: ['slabs', 'side'], beside: ['bed', 'tubs', 'bed', 'tubs'], quarters: ['alley', 'statue', 'army', 'alley'] },
    { walls: [3, 3, 0, 2], edges: [0, 3, 0, 0], floor: ['plates', 'side'], beside: ['goods', 'goods', 'speeders', 'goods'], quarters: ['depot', 'army', 'depot', 'landing'] },
    { walls: [0, 3, 0, 3], edges: [4, 3, 0, 3], floor: ['tiles', 'all'], beside: ['speeders', 'bed', 'goods', 'tubs'], quarters: ['halls', 'grove', 'stores', 'halls'] },
    { walls: [2, 2, 2, 2], edges: [1, 4, 0, 1], floor: ['slabs', 'all'], beside: ['tubs', 'bed', 'bed', 'speeders'], quarters: ['grove', 'bunker', 'grove', 'army'] }
  ],
  2: [
    { works: ['tank', 'engine', 'crates', 'engine'], edges: [0, 1, 0, 3], floor: ['tiles', 'all'], beside: ['goods', 'tubs', 'speeders', 'bed'], quarters: ['tanks', 'army', 'power', 'landing'] },
    { works: ['crates', 'tank', 'engine', 'tank'], edges: [2, 0, 4, 0], floor: ['tiles', 'side'], beside: ['tubs', 'goods', 'bed', 'goods'], quarters: ['power', 'depot', 'bunker', 'tanks'] }
  ],
  3: [{ walls: [4, 4, 4, 4], edges: [4, 1, 4, 1], floor: ['plates', 'all'], beside: [], quarters: ['army', 'bunker', 'army', 'landing'] }]
};

// (no side's colour)
const PLAIN = new THREE.Color(0.5, 0.36, 0.27);

// (what lies flat, or grows out of a bed, and has no dark patch under it)
const FLAT = /^(sign|canopy|paving|tiles|slabs|plates|turf|grass|bush|tree|container)$/;

// Where each stands: `{ kind, n, x, y, turn, up, k }`, `n` which of its models, `turn` in degrees, `up` how far over the
// ground, `k` how many times its usual size. `wall`: the kind of field wall of the side that holds the city. `army`: the kinds of vehicle the side that holds the city has.
export function placesOf(land, busy, army, wall) {
  const P = land.city,
    out = [],
    most = land.halfX + PAST,
    // (the kerbs by the water, which nothing may stand on)
    kerbs = land.things.list.filter(t => /HalfWall/i.test(t.type.name)).map(t => {
      // (one on its side, the edge of a quay, is as wide as it would be tall)
      const h = (t.shape?.box?.[5] || 0) / 2,
        [e, f] = [t.m[8] * h, t.m[9] * h];
      return [t.x + e, t.y + f, ...t.m.slice(0, 2).map(v => v / Math.hypot(t.m[0], t.m[1])), Math.hypot(e, f)];
    });
  // (nor on the ledges of a quay, which the map builds of facades sunk to their tops)
  const ledges = land.things.list.filter(t => /BuildFacade/i.test(t.type.name) && t.shape?.box);
  const onLedge = (x, y, room) =>
    ledges.some(({ m, x: a, y: b, shape: { box } }) =>
      [0, 1].every(k => {
        const c = m[k * 4],
          d = m[k * 4 + 1],
          q = Math.hypot(c, d),
          l = ((x - a) * c + (y - b) * d) / q;
        return l > box[k] * q - room && l < box[k + 3] * q + room;
      })
    );
  const byKerb = (x, y, room) =>
    kerbs.some(([a, b, c, d, wide]) => {
      const l = Math.max(-100, Math.min(100, (x - a) * c + (y - b) * d));
      return Math.hypot(a + c * l - x, b + d * l - y) < room + 12 + wide;
    }) || onLedge(x, y, room);
  const clear = (x, y, z, r) =>
    [[1, 0], [0, 1], [0.7, 0.7], [0.7, -0.7]].every(([a, b]) => land.things.hit(x - a * r, y - b * r, z, x + a * r, y + b * r, z) < 0 && land.things.hit(x + a * r, y + b * r, z, x - a * r, y - b * r, z) < 0);
  // (the raid's own buildings, as far as each reaches: some games' are wide, with walls of their own)
  const targets = land.standing.flatMap(s => {
    const b = landSolidOf(getModelData(s.type.str('Space_Model_Name')))?.box,
      k = s.type.num('Scale_Factor', 1);
    return b ? [{ x: s.x, y: s.y, c: Math.cos(s.heading), n: Math.sin(s.heading), b: b.map(v => v * k) }] : [];
  });
  const onTarget = (x, y, room) =>
    targets.some(({ x: a, y: d, c, n, b }) => {
      const p = -n * (x - a) + c * (y - d),
        q = -c * (x - a) - n * (y - d);
      return p > b[0] - room && p < b[3] + room && q > b[1] - room && q < b[4] + room;
    });
  const free = (x, y, room) =>
    P.kindAt(x, y) === 'street' &&
    !onTarget(x, y, room) &&
    [0, 1, 2, 3].every(k => Math.abs(land.heightAt(x + (k < 2 ? (k ? 1 : -1) * room : 0), y + (k > 1 ? (k > 2 ? 1 : -1) * room : 0)) - land.heightAt(x, y)) < 1) &&
    clear(x, y, land.heightAt(x, y) + 5, room) &&
    !(land.base || []).some(b => Math.hypot(b.x - x, b.y - y) < 95 + room) &&
    !byKerb(x, y, room) &&
    !busy.some(b => Math.hypot(b.x - x, b.y - y) < (b.r || 60) + room);
  // (the fronts of the side of a street being laid out: [x, y, half its length], which goods stand clear of)
  let fronts = [];
  const add = (kind, u, x, y, turn, room, up = 0) => {
    if (kind === 'goods' && fronts.some(([a, b, l]) => Math.max(Math.abs(x - a), Math.abs(y - b)) < l + 4 && Math.min(Math.abs(x - a), Math.abs(y - b)) < 13)) return false;
    if (Math.max(Math.abs(x), Math.abs(y)) > most || !free(x, y, room)) return false;
    out.push({ kind, n: Math.floor(u * (KINDS[kind]?.files || army).length), x, y, turn, up });
    return true;
  };
  // A line of field wall, its pieces at `at` ([x, y, turn] each), closed at both its ends.
  const walled = (at, room) => {
    const up = at.filter(([x, y, turn]) => add(wall, 0, x, y, turn, room));
    if (up.length < at.length || !at.length) return;
    [
      [at[0], at.length > 1 ? at[1] : null, -1],
      [at.at(-1), at.length > 1 ? at.at(-2) : null, 1]
    ].forEach(([[x, y, turn], next, side]) => {
      const a = (turn * Math.PI) / 180,
        s = next ? Math.sign((x - next[0]) * -Math.sin(a) + (y - next[1]) * Math.cos(a)) : side;
      out.push({ kind: wall + 'End', n: 0, x: x - Math.sin(a) * s * 17.5, y: y + Math.cos(a) * s * 17.5, turn: turn + 90 * s });
    });
  };
  // `m` pieces of goods about (x, y), some alone and some close together.
  const stack = (x, y, m, u) => {
    for (let k = 0; k < m; k++) {
      const a = k * 2.4 + 6 * u(0),
        r = k ? 8 + 5 * Math.sqrt(k) * (0.7 + 0.6 * u(20 + k)) : 0;
      add('goods', (u(1) + k * 0.31 + 0.2 * u(30 + k)) % 1, x + Math.cos(a) * r, y + Math.sin(a) * r, 90 * Math.floor(4 * u(40 + k)) + (u(50 + k) - 0.5) * 30, 4);
    }
  };
  // The foot of the houses along one side of a street, from `a` to `b`: windows, doors, signs and canopies, close against the
  // walls wherever those are flat. `at` and `along` as in `side`.
  const houses = (a, b, at, s, along, u) => {
    // (how far out of the street's line the wall is at `v`, from its deepest to what stands out most, `half` to either side)
    const wallAt = (v, half, heights) => {
      let near = -99,
        deep = 99;
      for (const d of [-half, -half / 2, 0, half / 2, half]) {
        const [x0, y0] = at(v + d, 24),
          [x1, y1] = at(v + d, -26),
          g = land.heightAt(x0, y0);
        for (const z of heights) {
          const h = land.things.hit(x0, y0, g + z, x1, y1, g + z);
          if (h < 0) return null;
          near = Math.max(near, 24 - 50 * h);
          deep = Math.min(deep, 24 - 50 * h);
        }
      }
      return near > 6 || near - deep > 16 ? null : [deep, near];
    };
    // `kind`, its middle at `v`, standing `out` before the wall and reaching back into its deepest; `long` along the street
    const set = (kind, v, [deep, near], off, up, long, k = 1, tint = null) => {
      const K = KINDS[kind],
        // (its face to the street)
        round = (along ? s < 0 : s > 0) ? 180 : 0,
        depth = off + near - deep + 1,
        [x, y] = at(v, near + off - depth / 2);
      out.push({ kind, n: 0, x, y, turn: along + 90 + round, up, k, wide: [long / K.size[0], depth / K.size[1]], tint });
      if (K.size[2] > 12 && !up) fronts.push([...at(v, 0), long / 2]);
    };
    const cloth = CLOTH[Math.floor(u(0) * CLOTH.length)];
    for (let v = a + 10, k = 0, was = ''; v < b - 30 && k < 40; k++) {
      const q = c => u(200 + k * 6 + c),
        r = q(0);
      let w = null,
        tall = null,
        c = v;
      // (the first that finds a wall to stand against, and what was there last not again)
      const kinds = r < 0.3 ? ['shop', 'door', 'arcade'] : r < 0.45 ? ['arcade', 'door', 'shop'] : r < 0.82 ? ['door', 'shop', 'arcade'] : ['plain'],
        what = kinds.find(n => {
          const half = LONG[n] / 2;
          c = v + half;
          if (n === was || c + half > b - 6) return false;
          const [x, y] = at(c, 8);
          if (P.kindAt(x, y) !== 'street' || onTarget(x, y, half) || byKerb(x, y, 30)) return false;
          tall = wallAt(c, half - 2, [4, 14, 27]);
          w = tall || (n !== 'door' && n !== 'plain' ? wallAt(c, half - 2, [4, 14]) : null);
          return w;
        });
      was = what;
      if (!what) {
        v += 14;
        continue;
      }
      v += LONG[what] + 6 + 26 * q(1) ** 2;
      // (what hangs on a wall, only where that is flat)
      const hang = (kind, mid, ...o) => {
        const f = wallAt(mid, o[2] / 2, [o[1] + 1.5]);
        if (f && f[1] - f[0] < 3) set(kind, mid, f, ...o);
      };
      if (what === 'shop' || what === 'arcade') {
        const h = KINDS[what].size[2];
        set(what, c, w, 4.5, 0, LONG[what]);
        if (tall && q(2) < 0.55) hang('sign', c, 2, h + 2, 24 + 12 * q(3));
        else for (const d of [-1, 1]) hang('canopy', c + d * LONG[what] * 0.27, 9, h - 1, LONG[what] * 0.4, 1, cloth);
      } else if (what === 'door') {
        const f = wallAt(c - 6, 9, [2, 14, 27]);
        if (!f) continue;
        set('doorway', c - 6, f, 3.5, 0, 18);
        if (q(2) < 0.5) hang('canopy', c + 13, 8, 14, 16, 1, cloth);
        else hang('sign', c + 13, 1.5, 15, 13);
        if (q(3) < 0.7) on('box', q(5), ...at(c + 15, w[1] + 2), along, 0, 0.7);
      } else {
        hang('sign', c, 1.5, 13, 20);
        on('box', q(3), ...at(c - 5, w[1] + 2), along, 0, 0.7);
        if (q(4) < 0.5) on('box', q(5), ...at(c + 5, w[1] + 2), along, 0, 0.7);
      }
    }
  };
  // One side of a piece of street: from `a` to `b` along it, its wall at `w`, the street on the side `s` (1 or -1);
  // `up`: it runs along y. `u` gives its numbers from 0 to 1.
  const side = (a, b, w, s, up, wide, u) => {
    const at = (v, d) => (up ? [w + s * d, v] : [v, w + s * d]),
      along = up ? 90 : 0,
      n = Math.max(1, Math.round((b - a) / LAMPS)),
      step = (b - a) / n;
    fronts = [];
    if (Math.max(...at((a + b) / 2, 0).map(Math.abs)) < land.halfX + 500) houses(a, b, at, s, along, u);
    if (wide || s > 0) for (let k = 0; k < n; k++) add('lamp', 0, ...at(a + (k + 0.5 + (s > 0 ? 0 : 0.25)) * step, IN.lamp), along, 2);
    // (a row of speeders, all one way round, some places empty)
    if (u(1) < (wide ? 0.8 : 0.4)) {
      const from = a + 40 + (b - a - 180) * u(2),
        m = 2 + Math.floor(u(3) * (wide ? 7 : 5));
      for (let k = 0; k < m; k++) if (u(10 + k) > 0.2) add('parked', u(20 + k), ...at(from + k * 25, IN.parked), along + (s > 0 ? 0 : 180) + (u(30 + k) - 0.5) * 7, 9);
    }
    // (one that unloads, its goods behind it)
    if (wide && u(8) < 0.45) {
      const v = a + 60 + (b - a - 120) * u(9);
      if (add('truck', 0, ...at(v, IN.parked + 3), along + (u(4) < 0.5 ? 180 : 0), 17)) stack(...at(v + 34, IN.goods), 2 + Math.floor(u(7) * 2), k => u(140 + k));
    }
    // (goods by a door)
    if (u(5) < (wide ? 0.55 : 0.3)) stack(...at(a + 30 + (b - a - 90) * u(6), IN.goods + 5), 3 + Math.floor(u(7) * 4), k => u(40 + k));
  };
  // A road block across the end of a street `wide` across, at (x, y): pieces in two rows, with ways through.
  const across = (x, y, wide, up, u) => {
    const n = Math.floor((wide - 24) / 40);
    for (let k = 0; k < n; k++) {
      const d = (k - (n - 1) / 2) * 40,
        e = k % 2 ? 26 : 0;
      walled([[up ? x + d : x + e, up ? y + e : y + d, (up ? 90 : 0) + (u(k) - 0.5) * 12]], 14);
    }
  };
  // What a square has about its target: field walls in short arcs round it, open towards the streets that lead to it; lamps
  // along the edges; and in each quarter something of its own. What that is goes by what the square is for (`plan`), and no
  // two of a raid's are the same. Nothing tall stands on the ways in, along its middle lines.
  const yard = (i, j, u, plan) => {
    const x0 = P.across[i][1],
      x1 = P.across[i + 1][0],
      y0 = P.along[j][1],
      y1 = P.along[j + 1][0],
      x = (x0 + x1) / 2,
      y = (y0 + y1) / 2,
      hx = (x1 - x0) / 2,
      hy = (y1 - y0) / 2,
      s = land.standing.find(q => Math.hypot(q.x - x, q.y - y) < 60),
      main = s?.stage === 3,
      // (the command center's are outside its shield, but for what guards its foot)
      R = main ? 185 : 122;
    if (plan.works) works(s, plan, k => u(900 + k));
    // `m` walls to an arc, on the middle of each quarter
    for (let q = 0; q < 4 && plan.walls; q++) {
      const a = (q + 0.5) * (Math.PI / 2),
        m = plan.walls[q];
      const arc = [];
      for (let k = 0; k < m; k++) {
        const b = a + ((k - (m - 1) / 2) * 31) / R,
          at = [x + Math.cos(b) * R, y + Math.sin(b) * R, b];
        if (!onTarget(at[0], at[1], 26) && free(at[0], at[1], 12)) arc.push(at);
      }
      // (what a building's own walls leave of it is no wall)
      if (arc.length === m) walled(arc.map(([px, py, b]) => [px, py, (b * 180) / Math.PI]), 12);
      // (a wide command center leaves none: stores and speeders about it then, or its square is bare)
      else if (main) {
        const c = [x + Math.cos(a) * R, y + Math.sin(a) * R],
          v = k => u(700 + q * 30 + k);
        if (q % 2) {
          stack(...c, 6, v);
          stack(c[0] + 34, c[1] - 26, 3, k => v(k + 7));
        } else for (let k = 0; k < 4; k++) add('parked', v(k), c[0] + (k - 1.5) * 24, c[1], 90, 9);
      }
    }
    // The floor: the square is four tiles by four, the quarters' at the corners.
    const n4 = 4,
      T = [(2 * hx) / n4, (2 * hy) / n4],
      k4 = Math.min(...T) / 120;
    for (let a = 0; a < n4; a++)
      for (let b = 0; b < n4; b++) {
        const outer = a % 3 === 0 ? 1 : 0,
          edge = outer + (b % 3 === 0 ? 1 : 0);
        if (edge === 2) continue;
        // (`side`: only between the quarters)
        const [kind, how] = plan.floor;
        if (how === 'side' && !edge) continue;
        const cx = x0 + (a + 0.5) * T[0],
          cy = y0 + (b + 0.5) * T[1];
        if (!byKerb(cx, cy, 62)) out.push({ kind, n: 0, x: cx, y: cy, turn: 0, k: k4 });
        // Something low beside the ways in.
        if (edge !== 1 || main) continue;
        // (a wide generator leaves no room for more on its long sides: `works`)
        if (plan.works && outer && targets.some(o => o.x === s?.x && o.y === s?.y && o.b[4] - o.b[1] > 200)) continue;
        const m = plan.beside[outer ? (a ? 1 : 3) : b ? 2 : 0],
          v = c => u(800 + (a * 4 + b) * 20 + c);
        if (m) BESIDE[m]?.(cx, cy, outer, v);
      }
    // The edges: lamps, and between them what `edges` says for each side: 1 hedges, 2 rows of cypresses, 3 speeders, 4 trees
    // in tubs.
    [
      [x0, y0, x1, y0],
      [x1, y0, x1, y1],
      [x1, y1, x0, y1],
      [x0, y1, x0, y0]
    ].forEach(([ax, ay, bx, by], side) => {
      const l = Math.hypot(bx - ax, by - ay),
        cx = (bx - ax) / l,
        cy = (by - ay) / l,
        n = Math.round(l / 130),
        turn = cx ? 90 : 0,
        e = plan.edges[side];
      for (let k = 0; k < n; k++) {
        const at = (l * k) / n;
        add('lamp', 0, ax + cx * at, ay + cy * at, 0, 2);
        // (not across the ways in)
        const mid = at + l / n / 2,
          hxy = [ax + cx * mid, ay + cy * mid];
        if (!e || Math.abs(mid - l / 2) < 40) continue;
        // (nor where the shield comes down, nor by what stands in its corners)
        if (main && Math.min(mid, l - mid) < 90) continue;
        if (main && Math.hypot(hxy[0] - x, hxy[1] - y) < land.dome.r + 46) continue;
        const each = (m, step, f) => {
          for (let c = 0; c < m; c++) f((c - (m - 1) / 2) * step, u(400 + side * 40 + k * 7 + c));
        };
        if (e === 3)
          each(4, 25, (d, w) => {
            if (w > 0.3) add('parked', w, hxy[0] + cx * d, hxy[1] + cy * d, turn + 90, 9);
          });
        else if (e === 4)
          each(3, 34, (d, w) => {
            const at = [hxy[0] + cx * d, hxy[1] + cy * d];
            if (!add('plinth', 0, ...at, 0, 9)) return;
            out[out.length - 1].k = 0.42;
            grow('cypress', w, ...at, KINDS.plinth.size[2] * 0.42, 0.7);
          });
        else if (add('hedge', 0, ...hxy, turn, 40)) {
          on('turf', 0, ...hxy, turn, KINDS.hedge.size[2] - 0.6, 1, [0.78, 0.07]);
          each(6, 13.5, (d, w) => grow(e > 1 ? 'cypress' : 'bush', w, hxy[0] + cx * d, hxy[1] + cy * d, KINDS.hedge.size[2], e > 1 ? 0.55 + 0.1 * w : 0.75));
        }
      }
    });
    for (let q = 0; q < 4; q++) {
      const sx = q & 1 ? 1 : -1,
        sy = q & 2 ? 1 : -1,
        // (out in the corners, clear of the shield, by the command center)
        px = x + sx * (main ? hx + 8 : 1.5 * T[0]),
        py = y + sy * (main ? hy + 8 : 1.5 * T[1]),
        // (each its own numbers, and its own way round)
        v = k => u(500 + q * 60 + k);
      LAID[plan.quarters[q]]?.(px, py, sx, sy, v);
    }
  };
  // Conduit along the lines between `at` ([x, y] each), which turn at right angles: each length comes up out of the ground
  // and goes down into it again, by a power box.
  const conduits = (at, v) => {
    for (let i = 0; i + 1 < at.length; i++) {
      const [[ax, ay], [bx, by]] = [at[i], at[i + 1]],
        l = Math.hypot(bx - ax, by - ay);
      on('conduit', 0, (ax + bx) / 2, (ay + by) / 2, Math.abs(bx - ax) > 1 ? 0 : 90, 0, 1, [1, (l - 8) / 100]);
      if (i) on('box', v(i), ax, ay, 0, 0);
    }
  };
  // What is close about a generator, which fills the middle of its square: field walls before its long sides, with a way
  // between; rails along the others; conduits from it to what stands in the corners; and power boxes at its foot.
  const works = (s, plan, v) => {
    const t = targets.find(o => o.x === s.x && o.y === s.y);
    if (!t) return;
    // (its box, as it stands)
    const at = [0, 1, 2, 3].map(k => [t.b[k & 1 ? 3 : 0], t.b[k & 2 ? 4 : 1]]).map(([p, q]) => [s.x - t.n * p - t.c * q, s.y + t.c * p - t.n * q]),
      [x0, x1, y0, y1] = [Math.min(...at.map(a => a[0])), Math.max(...at.map(a => a[0])), Math.min(...at.map(a => a[1])), Math.max(...at.map(a => a[1]))],
      my = (y0 + y1) / 2,
      mx = (x0 + x1) / 2;
    for (let q = 0; q < 4; q++) {
      const sx = q & 1 ? 1 : -1,
        sy = q & 2 ? 1 : -1,
        ex = sx > 0 ? x1 : x0,
        ey = sy > 0 ? y1 : y0,
        // (how much room there is out to what is in the corners)
        room = Math.abs(s.x + sx * 150 - ex);
      // (the half of them, crosswise: those with none have goods in their place)
      if (q === 0 || q === 3 || room > 60) walled([79, 110].map(d => [ex + sx * 26, my + sy * d, sx > 0 ? 0 : 180]), 9);
      else stack(ex + sx * 24, my + sy * 92, 5, k => v(20 + q * 40 + k));
      // (short lengths of low wall with a lamp between, and stores against them)
      [54, 112].forEach((d, k) => {
        if (Math.abs(d - 22) > (x1 - x0) / 2 - 20) return;
        on('rail', 0, mx + sx * d, ey + sy * 8, 90, 0, 1, [0.7, 1]);
        add('lamp', 0, mx + sx * (d + 29), ey + sy * 9, 90, 2);
        stack(mx + sx * (d + (k ? 4 : -4)), ey + sy * 21, 3 + 2 * ((k + q) % 2), c => v(400 + q * 40 + k * 20 + c));
      });
      // power boxes against its long sides
      for (let k = 0; k < 3; k++) on('box', v(300 + q * 8 + k), ex + sx * 7, my + sy * (56 + k * 11), 90, 0);
      // from its side, between the walls, out and round to the corner, and to what it feeds there
      const X = ex + sx * 50,
        end = s.x + sx * 185;
      conduits(
        room > 60 && /^(tanks|power)$/.test(plan.quarters[q])
          ? [[ex - sx * 4, my + sy * 48], [X, my + sy * 48], [X, s.y + sy * 150], [end, s.y + sy * 150]]
          : [[ex - sx * 4, my + sy * 48], [X, my + sy * 48], [X, s.y + sy * (room > 60 ? 150 : 180)]],
        k => v(360 + q * 8 + k)
      );
      // ...and what stands in the room by a slim one
      if (room < 60) continue;
      const [a, b] = [ex + sx * 84, my + sy * 94],
        what = plan.works[q];
      if (what === 'tank') add('tank', v(q), a, b, 90, 24);
      else if (what === 'engine') {
        if (add('engine', 0, a, b, 90, 22)) for (let k = 0; k < 3; k++) on('box', v(340 + q * 8 + k), a + sx * 20, b + (k - 1) * 13, 0, 0);
      } else stack(a, b, 7, k => v(100 + q * 40 + k));
    }
  };
  // What is beside the ways in, on both sides of each: `up`: the way runs along y.
  const BESIDE = {
    bed(x, y, up, v) {
      if (!add('bed', 0, x, y, up ? 90 : 0, 40)) return;
      on('turf', 0, x, y, up ? 90 : 0, KINDS.bed.size[2] - 0.6, 1, [0.86, 0.25]);
      for (let k = 0; k < 9; k++) {
        const d = (k - 4) * 9.5,
          e = (v(k) - 0.5) * 16;
        grow('bush', v(20 + k), x + (up ? d : e), y + (up ? e : d), KINDS.bed.size[2]);
      }
    },
    tubs(x, y, up, v) {
      for (const a of [-1, 1])
        for (const b of [-1, 1]) {
          const at = [x + a * 34, y + b * 34];
          if (!add('plinth', 0, ...at, 0, 9)) continue;
          out[out.length - 1].k = 0.42;
          grow('cypress', v(5 + a + 2 * b), ...at, KINDS.plinth.size[2] * 0.42, 0.75);
        }
    },
    goods(x, y, up, v) {
      stack(x + (v(1) - 0.5) * 40, y + (v(2) - 0.5) * 40, 4 + Math.floor(3 * v(3)), k => v(4 + k));
      if (v(0) < 0.6) add('truck', v(3), x + (up ? 0 : 36), y + (up ? 36 : 0), up ? 90 : 0, 17);
    },
    speeders(x, y, up, v) {
      for (let k = 0; k < 4; k++) if (v(k) > 0.25) add('parked', v(6 + k), x + (up ? (k - 1.5) * 26 : 0), y + (up ? 0 : (k - 1.5) * 26), up ? 0 : 90, 9);
    }
  };
  // What grows, on a bed `up` high, `k` times its usual size: no two quite the same.
  const grow = (kind, u, x, y, up, k = 1) =>
    out.push({ kind, n: Math.floor(u * 97), x: x + (u - 0.5) * 2, y: y + (((u * 7) % 1) - 0.5) * 2, turn: 360 * ((u * 13) % 1), up: up - 0.6, k: k * (1 + KINDS[kind].sway * (((u * 31) % 1) - 0.5)) });
  // ...and what else stands on something: `room` clear of nothing, for what is under it is.
  const on = (kind, u, x, y, turn, up, k = 1, wide) => out.push({ kind, n: Math.floor(u * (KINDS[kind].files.length - 1e-6)), x, y, turn, up, k, wide });
  // The kinds of quarter, about (x, y), towards the corner (sx, sy) of the square; `v` gives numbers from 0 to 1.
  const LAID = {
    // two long beds of cypresses, with a way between
    alley(x, y, sx, sy, v) {
      const along = v(0) < 0.5;
      for (const e of [-1, 1]) {
        const cx = x + (along ? 0 : e * 32),
          cy = y + (along ? e * 32 : 0);
        if (!add('bed', 0, cx, cy, along ? 90 : 0, 46)) continue;
        on('turf', 0, cx, cy, along ? 90 : 0, KINDS.bed.size[2] - 0.6, 1, [0.86, 0.25]);
        for (let k = 0; k < 5; k++) {
          const d = (k - 2) * 19;
          grow('cypress', v(3 + k + e * 2), cx + (along ? d : 0), cy + (along ? 0 : d), KINDS.bed.size[2]);
          if (k < 4) grow('bush', v(13 + k + e * 2), cx + (along ? d + 9.5 : (k % 2 ? 9 : -9)), cy + (along ? (k % 2 ? 9 : -9) : d + 9.5), KINDS.bed.size[2]);
        }
      }
    },
    // a lawn with a few trees
    grove(x, y, sx, sy, v) {
      if (!add('lawn', 0, x, y, 0, 52)) return;
      on('turf', 0, x, y, 0, KINDS.lawn.size[2] - 0.6, 1, [0.9, 0.9]);
      on('grass', 0, x, y, 0, KINDS.lawn.size[2] - 0.3);
      for (let k = 0; k < 5; k++) {
        const a = k * 1.2566 + 3 * v(0),
          r = k ? 32 : 6;
        grow(k % 5 === 3 ? 'cypress' : 'tree', v(3 + k), x + Math.cos(a) * r, y + Math.sin(a) * r, KINDS.lawn.size[2]);
      }
      for (let k = 0; k < 6; k++) grow('bush', v(20 + k), x + (v(30 + k) - 0.5) * 78, y + (v(40 + k) - 0.5) * 78, KINDS.lawn.size[2]);
    },
    // a statue on a plinth, a cypress at each corner of its paving
    statue(x, y, sx, sy, v) {
      if (!add('paving', 0.4, x, y, 0, 58)) return;
      on('plinth', 0, x, y, 0, 0.6);
      on('statue', v(0), x, y, sx > 0 ? 180 : 0, 0.6 + KINDS.plinth.size[2], 0.9);
      for (const a of [-1, 1])
        for (const b of [-1, 1]) {
          on('plinth', 0, x + a * 43, y + b * 43, 0, 0.4, 0.42);
          grow('cypress', v(5 + a + 2 * b), x + a * 43, y + b * 43, 3.2, 0.8);
        }
    },
    // the glazed halls over the way down to the trains
    halls(x, y, sx, sy, v) {
      if (!add('paving', 0.8, x, y, 0, 58)) return;
      const along = v(0) < 0.5 ? 90 : 0;
      on('hall', 0, x + (along ? 0 : sx * 22), y + (along ? sy * 22 : 0), along, 0.6);
      on('vault', 0, x - (along ? 0 : sx * 24), y - (along ? sy * 24 : 0), along, 0.6);
    },
    // containers in rows, some two high, and what brings them
    depot(x, y, sx, sy, v) {
      if (!add('paving', 0.1, x, y, 90, 58)) return;
      for (let a = 0; a < 5; a++)
        for (let b = 0; b < 4; b++) {
          // (long sides together, up to three high)
          const high = Math.floor(3.6 * v(3 + a * 4 + b) ** 1.3);
          for (let c = 0; c < high; c++) on('container', v(60 + a * 3 + b), x + sx * (a * 16 - 34) + v(20 + a + b + c) - 0.5, y + (b - 1.5) * 28, 0, 0.6 + c * (KINDS.container.size[2] + 0.5), 1 - 0.04 * (c % 2));
        }
      if (add('truck', 0, x - sx * 78, y, 0, 17)) stack(x - sx * 72, y + 34, 3, k => v(40 + k));
    },
    // fuel for the generators, by pipe
    tanks(x, y, sx, sy, v) {
      if (!add('paving', 0.1, x, y, 0, 58)) return;
      on('tank', v(0), x + sx * 24, y - 26, 0, 0.6);
      on('tank', v(1), x + sx * 24, y + 28, 0, 0.6);
      on('pipe', 0, x - sx * 16, y, 0, 0.6);
      for (let k = 0; k < 4; k++) on('box', v(4 + k), x - sx * 42, y + (k - 1.5) * 20, 0, 0.6);
    },
    // two generators and an engine
    power(x, y, sx, sy, v) {
      if (!add('paving', 0.4, x, y, 90, 58)) return;
      for (const e of [-1, 1]) {
        on('plinth', 0, x + sx * 22, y + e * 30, 0, 0.6);
        on('generator', 0, x + sx * 22, y + e * 30, 90 * e, KINDS.plinth.size[2]);
      }
      on('engine', 0, x - sx * 26, y, 0, 0.6);
      for (let k = 0; k < 3; k++) on('box', v(4 + k), x - sx * 28, y + (k ? 1 : -1) * (34 + 8 * k), 90 * k, 0.6);
    },
    // vehicles of the side that holds the city, drawn up in a row, and their supplies
    army(x, y, sx, sy, v) {
      if (!add('paving', 0.1, x, y, 0, 58)) return;
      if (!army.length) return LAID.stores(x, y, sx, sy, v);
      const n = v(0),
        wide = Math.max(30, 1.15 * army[Math.floor(n * army.length)].long),
        m = Math.min(2 + Math.floor(v(1) * 2), 1 + Math.floor(100 / wide)),
        face = 90 * Math.floor(v(2) * 4),
        c = Math.cos((face * Math.PI) / 180),
        e = Math.sin((face * Math.PI) / 180),
        [px, py] = [x + sx * 44, y - sy * 46];
      let near = Infinity;
      for (let k = 0; k < m; k++) {
        const d = (k - (m - 1) / 2) * wide;
        add('army', n, x - e * d, y + c * d, face, 15, 1);
        near = Math.min(near, Math.hypot(x - e * d - px, y + c * d - py));
      }
      // (a wide wing would stand in them)
      if (near > wide / 2 + 14) stack(px, py, 4, k => v(10 + k));
    },
    // a bunker, walled in on two sides
    bunker(x, y, sx, sy, v) {
      if (!add('bunker', 0, x, y, sx > 0 ? 180 : 0, 36)) return;
      walled([-31, 0, 31].map(d => [x - sx * 58, y + d, sx > 0 ? 180 : 0]), 12);
      walled([-16, 16].map(d => [x + d, y - sy * 58, sy > 0 ? 270 : 90]), 12);
      stack(x + sx * 48, y + sy * 44, 3, k => v(10 + k));
    },
    // supplies under way, heaped in the open
    stores(x, y, sx, sy, v) {
      add('paving', 0.4, x, y, 90, 58);
      for (const d of [-24, 26]) stack(x + d, y + d * 0.6 * sy, 5 + Math.floor(3 * v(1)), k => v(10 + d + 24 + k));
      for (let k = 0; k < 3; k++) on('container', v(60 + k), x + sx * 33, y - sy * (12 + k * 17), 90, 0.6);
    },
    // a pad with a craft on it
    landing(x, y, sx, sy, v) {
      if (!add('pad', 0, x, y, 0, 48)) return;
      out.push({ kind: 'landed', n: Math.floor(v(3) * 2), x, y, turn: 90 * Math.floor(v(7) * 4) });
      for (let q = 0; q < 4; q++) add('goods', v(20 + q), x - sx * 50, y - 18 + q * 12, 90 * q + 8 * v(40 + q), 4);
      for (const a of [-1, 1]) for (const b of [-1, 1]) add('lamp', 0, x + a * 38, y + b * 38, 0, 2);
    }
  };
  for (const [L, M, up] of [
    [P.across, P.along, true],
    [P.along, P.across, false]
  ])
    for (let i = 1; i + 1 < L.length; i++) {
      const [a, b, wide] = L[i];
      if (Math.min(Math.abs(a), Math.abs(b)) > most) continue;
      for (let j = 0; j + 1 < M.length; j++) {
        const from = M[j][1],
          to = M[j + 1][0];
        if (Math.min(Math.abs(from), Math.abs(to)) > most) continue;
        if (!wide && (up ? P.joined(i, j, false) : P.joined(j, i, true))) continue;
        const square = k => (up ? P.isSquare(k, j) : P.isSquare(j, k)),
          u = s => k => pick(i * 2 + (up ? 1 : 0), j * 2 + s, 100 + k);
        // (no wall by a square)
        if (!square(i - 1)) side(from, to, a, 1, up, wide, u(0));
        if (!square(i)) side(from, to, b, -1, up, wide, u(1));
        const mid = (a + b) / 2,
          v = u(0)(90);
        if (v < 0.1) across(up ? mid : from + 30, up ? from + 30 : mid, b - a, up, k => u(1)(80 + k));
      }
    }
  // The squares: statues at the corners across from them, and what each is for.
  const found = [];
  for (let i = 1; i + 1 < P.across.length; i++)
    for (let j = 1; j + 1 < P.along.length; j++) {
      if (!P.isSquare(i, j)) continue;
      const x = (P.across[i][1] + P.across[i + 1][0]) / 2,
        y = (P.along[j][1] + P.along[j + 1][0]) / 2;
      found.push({ i, j, stage: land.standing.find(q => Math.hypot(q.x - x, q.y - y) < 60)?.stage || 1 });
    }
  const nth = { 1: Math.floor(pick(land.seed || 0, 1, 700) * 4), 2: Math.floor(pick(land.seed || 0, 2, 700) * 2), 3: 0 };
  for (const { i, j, stage } of found) {
    const x = [P.across[i][0], P.across[i + 1][1]],
      y = [P.along[j][0], P.along[j + 1][1]],
      u = k => pick(i, j, 300 + k),
      which = u(0),
      of = SQUARES[stage] || SQUARES[1];
    for (const a of [0, 1]) for (const b of [0, 1]) add('statue', which, x[a] + (a ? -IN.statue : IN.statue), y[b] + (b ? -IN.statue : IN.statue), a ? 180 : 0, 9);
    yard(i, j, u, of[nth[stage]++ % of.length]);
  }
  // The wrecks, in the wide streets about the raid's targets.
  for (let k = 0, n = 0; k < 300 && n < WRECKS; k++) {
    const s = land.standing[k % land.standing.length],
      a = pick(k, 1, 400) * Math.PI * 2,
      r = 420 + 900 * pick(k, 2, 400),
      x = s.x + Math.cos(a) * r,
      y = s.y + Math.sin(a) * r;
    if (P.room(x, y) < 30 || out.some(o => Math.hypot(o.x - x, o.y - y) < (o.kind === 'wreck' ? 700 : 24)) || !add('wreck', 0, x, y, 360 * pick(k, 3, 400), 12)) continue;
    n++;
  }
  // (no goods in a flower bed or a low wall: some are laid after them)
  const beds = out.filter(o => /^(bed|lawn|hedge|plinth|rail)$/.test(o.kind)).map(o => {
    const [l, w] = KINDS[o.kind].size.map(v => (v * (o.k || 1)) / 2 + 5),
      along = Math.abs(o.turn) % 180 === 90;
    return [o.x, o.y, along ? l : w, along ? w : l];
  });
  return out.filter(o => o.kind !== 'goods' || !beds.some(([x, y, a, b]) => Math.abs(o.x - x) < a && Math.abs(o.y - y) < b));
}

// All of it, for the view to draw: `{ list, fires }`, `list` as propsOf (sflandview.js) wants it. `busy`: where the ground
// battle's scenes are (sflandfight.js), which it keeps clear of; `army`: its kinds of vehicle of the side that holds the
// city, `{ file, colour, k, long }`. `under`: the dark patches on the ground, a mesh for each tile of the map.
export async function dressStreets(land, busy = [], army = []) {
  const wall = /^(rebel|republic|new_?rep|.*alliance)/i.test(land.standing?.[0]?.faction || '') ? 'rampart' : 'barrier';
  const sizes = new Map();
  const load = async file => {
    if (sizes.has(file)) return;
    const inst = await loadModel(file).catch(() => null);
    let box = null;
    if (inst) {
      inst.root.updateMatrixWorld(true);
      box = new THREE.Box3();
      for (const [name, m] of inst.meshByName) if (m.visible !== false && !/SHADOW|COLLISION|STEALTH|BLAST|MUZZLE/i.test(name)) box.expandByObject(m);
      if (box.isEmpty()) box = null;
    }
    sizes.set(file, box);
  };
  // (a mod may be without some of them)
  const have = {};
  for (const [k, { files }] of Object.entries(KINDS)) {
    for (const f of files) await load(f);
    have[k] = files.filter(f => sizes.get(f));
  }
  const list = [],
    fires = [],
    feet = [],
    under = [];
  for (const o of placesOf(land, busy, army, wall)) {
    if (o.kind === 'army') {
      const r = army[o.n];
      await load(r.file);
      const b = sizes.get(r.file),
        z = land.heightAt(o.x, o.y) + o.up,
        t = { type: { name: 'Street_army', far: 2600 }, file: r.file, x: o.x, y: o.y, z, rot: [0, 0, o.turn], scale: r.k, colour: r.colour };
      t.m = placed(t).m;
      list.push(t);
      if (b) under.push([o.x, o.y, z - o.up + 0.6, o.turn, (b.max.y - b.min.y) * r.k * 0.8, (b.max.x - b.min.x) * r.k * 0.8]);
      continue;
    }

    const K = KINDS[o.kind],
      files = have[o.kind];
    if (!files.length || (o.kind === 'pad' && !have.landed.length)) continue;
    const file = files[o.n % files.length],
      b = sizes.get(file),
      size = K.size && [0, 1, 2].map(a => ((a < 2 && o.wide ? o.wide[a] : (o.k || 1)) * K.size[a]) / (b.max.getComponent(a) - b.min.getComponent(a))),
      k = o.k || 1,
      scale = size ? size[2] : (k * (K.up ? K.up / (b.max.z - b.min.z) : K.long / Math.max(b.max.x - b.min.x, b.max.y - b.min.y))),
      z = land.heightAt(o.x, o.y) - b.min.z * scale + (o.up || 0) + (o.kind === 'landed' ? KINDS.pad.size[2] : o.kind === 'wreck' || o.kind.startsWith(wall) ? -1.2 : K.size ? -0.4 : 0),
      t = { type: { name: 'Street_' + o.kind, far: K.far }, file, x: o.x, y: o.y, z, rot: [0, 0, o.turn], scale, size, colour: PLAIN };
    if (K.tint) {
      const l = K.tint * (0.6 + 0.6 * pick(o.x, o.y, 500)),
        w = pick(o.x, o.y + (o.up || 0), 501) - 0.5;
      // (goods in plain colours, for there is much of them)
      const c = o.kind === 'container' ? 0.24 : 0.5;
      t.tint = [l * (1 + c * w), l, l * (1 - c * w)];
    }
    if (K.shade) t.tint = K.shade.length ? K.shade : [K.shade, K.shade * 0.98, K.shade * 0.94];
    if (o.tint) t.tint = o.tint;
    t.m = placed(t).m;
    list.push(t);
    // (what stands on a quarter turn already: placed)
    if (!FLAT.test(o.kind)) {
      const at = [o.x, o.y, z + b.min.z * scale, o.turn, (b.max.y - b.min.y) * (size ? size[1] : scale), (b.max.x - b.min.x) * (size ? size[0] : scale)];
      // (a wall's is darkest where it meets the ground; a tree's in its bed is hardly there)
      if (o.kind.startsWith(wall)) feet.push(stripOf(o.x, o.y, land.heightAt(o.x, o.y), ...at.slice(3), 9, 1));
      else if (o.kind === 'cypress') feet.push(stripOf(o.x, o.y, land.heightAt(o.x, o.y) + o.up + 0.6, ...at.slice(3), 6, 0.45));
      // (what is square and low is darkest along its edges, or it looks to hang over the floor)
      else if (/^(bed|lawn|hedge|plinth|pad|rail)$/.test(o.kind)) feet.push(stripOf(o.x, o.y, land.heightAt(o.x, o.y), ...at.slice(3), 7, 0.9));
      else under.push([o.x, o.y, Math.max(at[2], land.heightAt(o.x, o.y) + (o.up || 0)) + 0.4, ...at.slice(3)]);
    }
    if (o.kind === 'wreck') fires.push({ x: o.x, y: o.y, z: land.heightAt(o.x, o.y) + 3, heading: 0.7, size: 5 + 2 * pick(o.x, o.y, 502), p: pick(o.x, o.y, 503) });
  }
  return { list, fires, under: patches(under, [...feet, ...feetOf(land)]) };
}

// The same about the feet of what is built, the raid's buildings and the city's: the sun's shadows start a little way off
// from what throws them, and a building looked to hang over the street. Pieces of ground, `{ x, y, pos, k, idx }`: `k` how
// dark each point is, from 0 to 1.
const FOOT = { cell: 5, wide: 17, up: 7, city: 16 };
// (four lines by four, dark inside: the strips along the sides and the corners, each corner's fold running outward)
const RIM = [0, 1, 2].flatMap(j => [0, 1, 2].flatMap(i => {
  const a = j * 4 + i;
  return i === 1 && j === 1 ? [] : i === j ? [a, a + 1, a + 5, a, a + 5, a + 4] : [a, a + 1, a + 4, a + 1, a + 5, a + 4];
}));
// The piece about something square, `along` by `across`, that is `turn` degrees round: `dark` at its foot, none `wide` off.
function stripOf(x, y, z, turn, along, across, wide, dark) {
  const c = Math.cos((turn * Math.PI) / 180),
    s = Math.sin((turn * Math.PI) / 180),
    piece = { x, y, pos: [], k: [], idx: [...RIM, 5, 6, 10, 5, 10, 9] };
  for (let j = 0; j < 4; j++)
    for (let i = 0; i < 4; i++) {
      const [p, q] = [[i, along], [j, across]].map(([n, l]) => [-l / 2 - wide, -l / 2, l / 2, l / 2 + wide][n]);
      piece.pos.push(x + c * p - s * q, y + s * p + c * q, z);
      piece.k.push(i % 3 && j % 3 ? dark : 0);
    }
  return piece;
}
function feetOf(land) {
  const out = [],
    { cell: C, wide: W } = FOOT;
  // (what it stands on may be any shape: a map of where it comes down to the ground, and how far each point is from there)
  const about = (shape, m) => {
    if (!shape) return;
    const { T } = shape,
      g = land.heightAt(m[12], m[13]) + FOOT.up,
      foot = new Map(),
      cell = (i, j) => (i + 5e4) * 1e5 + j + 5e4,
      at = i => [0, 1, 2].map(a => m[a] * T[i] + m[4 + a] * T[i + 1] + m[8 + a] * T[i + 2] + m[12 + a]),
      off = (A, B) => Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]);
    for (let i = 0; i < T.length; i += 9) {
      const A = at(i),
        B = at(i + 3),
        D = at(i + 6);
      if (Math.min(A[2], B[2], D[2]) > g) continue;
      const n = Math.min(120, Math.ceil(Math.max(off(A, B), off(A, D), off(B, D)) / (C * 0.7)) || 1);
      for (let p = 0; p <= n; p++)
        for (let q = 0; q <= n - p; q++) {
          const u = p / n,
            v = q / n,
            w = 1 - u - v;
          if (A[2] * w + B[2] * u + D[2] * v > g) continue;
          const x = Math.round((A[0] * w + B[0] * u + D[0] * v) / C),
            y = Math.round((A[1] * w + B[1] * u + D[1] * v) / C);
          foot.set(cell(x, y), [x, y]);
        }
    }
    const far = new Map(),
      R = Math.ceil(W / C);
    for (const [x, y] of foot.values())
      for (let a = -R; a <= R; a++)
        for (let b = -R; b <= R; b++) {
          const d = Math.min(1, (Math.hypot(a, b) * C) / W),
            k = cell(x + a, y + b);
          if (d < (far.get(k)?.[2] ?? 2)) far.set(k, [x + a, y + b, d]);
        }
    const piece = { x: m[12], y: m[13], pos: [], k: [], idx: [] },
      nth = new Map();
    for (const [f, [x, y, d]] of far) {
      nth.set(f, piece.k.length);
      piece.pos.push(x * C, y * C, land.heightAt(x * C, y * C));
      piece.k.push(1 - d);
    }
    for (const [f, a] of nth) {
      const [b, c, d] = [f + 1e5, f + 1e5 + 1, f + 1].map(k => nth.get(k));
      if (b === undefined || c === undefined || d === undefined) continue;
      if (piece.k[a] + piece.k[b] + piece.k[c] + piece.k[d]) piece.idx.push(a, b, c, a, c, d);
    }
    out.push(piece);
  };
  for (const s of land.standing) {
    const k = s.type.num('Scale_Factor', 1),
      c = Math.cos(s.heading) * k,
      n = Math.sin(s.heading) * k;
    about(landSolidOf(getModelData(s.type.str('Space_Model_Name'))), [-n, c, 0, 0, -c, -n, 0, 0, 0, 0, k, 0, s.x, s.y, s.z ?? land.heightAt(s.x, s.y), 1]);
  }
  const base = new Set((land.base || []).map(b => b.x + ',' + b.y));
  for (const t of land.things.list) {
    const own = base.has(t.x + ',' + t.y);
    if (!own && !/^(Tower_Block|Great_Building)/.test(t.type.name)) continue;
    if (Math.max(Math.abs(t.x) - land.halfX, Math.abs(t.y) - land.halfY) > PAST) continue;
    const shape = landSolidOf(getModelData(t.file));
    if (!shape) continue;
    if (own) {
      about(shape, t.m);
      continue;
    }
    // (a plot's is square with the streets: a strip along each side of it)
    const b = shape.box;
    if (t.m[14] + b[2] * t.m[10] > land.heightAt(t.x, t.y) + 3) continue;
    const span = a => {
        const v = [0, 3].flatMap(i => [1, 4].map(j => t.m[a] * b[i] + t.m[4 + a] * b[j] + t.m[12 + a]));
        return [Math.min(...v) - FOOT.city, Math.min(...v), Math.max(...v), Math.max(...v) + FOOT.city];
      },
      x = span(0),
      y = span(1),
      piece = { x: t.x, y: t.y, pos: [], k: [], idx: RIM };
    for (let j = 0; j < 4; j++)
      for (let i = 0; i < 4; i++) {
        piece.pos.push(x[i], y[j], land.heightAt(x[i], y[j]));
        piece.k.push(i % 3 && j % 3 ? 1 : 0);
      }
    out.push(piece);
  }
  return out;
}

// The patches under things, `[x, y, z, turn, along, across]` each: soft and dark, so that a thing in the shade, or too small
// for the sun's shadows, still stands on the ground. `feet`: feetOf's pieces.
function patches(rows, feet = [], TILE = 1600) {
  const S = 64,
    cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const g = cv.getContext('2d'),
    im = g.createImageData(S, S);
  for (let j = 0; j < S; j++)
    for (let i = 0; i < S; i++) {
      // (dark as far as the thing goes, then less and less to the edge)
      const d = [i, j].map(v => Math.max(0, (Math.abs(((v + 0.5) / S) * 2 - 1) - 0.5 / ROUND) / (1 - 0.5 / ROUND))),
        k = Math.max(0, 1 - Math.hypot(d[0], d[1])) ** 1.6;
      im.data.set([k * 255, k * 255, k * 255, 255], (j * S + i) * 4);
    }
  g.putImageData(im, 0, 0);
  const map = new THREE.CanvasTexture(cv),
    // (what is under it keeps all but the picture's share of its light)
    material = new THREE.MeshBasicMaterial({ map, color: new THREE.Color(UNDER, UNDER, UNDER), transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.OneMinusSrcColorFactor }),
    tiles = new Map();
  map.colorSpace = THREE.NoColorSpace;
  const tileOf = (x, y) => {
    const k = [x, y].map(v => Math.floor(v / TILE)),
      key = k.join();
    if (!tiles.has(key)) tiles.set(key, { x: (k[0] + 0.5) * TILE, y: (k[1] + 0.5) * TILE, wide: TILE, far: 1100, rows: [], feet: [] });
    return tiles.get(key);
  };
  for (const r of rows) tileOf(r[0], r[1]).rows.push(r);
  for (const f of feet) tileOf(f.x, f.y).feet.push(f);
  for (const t of tiles.values()) {
    const pos = [],
      uv = [],
      idx = [];
    for (const [x, y, z, turn, along, across] of t.rows) {
      const c = Math.cos((turn * Math.PI) / 180),
        s = Math.sin((turn * Math.PI) / 180),
        o = pos.length / 3;
      for (const [a, b] of [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1]
      ]) {
        const p = a * (along * 0.5 * ROUND + 1.5),
          q = b * (across * 0.5 * ROUND + 1.5);
        pos.push(x + c * p - s * q, y + s * p + c * q, z + 0.7);
        uv.push((a + 1) / 2, (b + 1) / 2);
      }
      idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
    }
    // (across the picture's middle, from its dark to its edge, not as dark as under a small thing)
    const h = 0.5 / ROUND;
    for (const f of t.feet) {
      const o = pos.length / 3;
      for (let i = 0; i < f.k.length; i++) {
        pos.push(f.pos[i * 3], f.pos[i * 3 + 1], f.pos[i * 3 + 2] + 1.1);
        uv.push(0.5 + 0.5 * (h + (1 - 0.88 * f.k[i]) * (1 - h)), 0.5);
      }
      for (const i of f.idx) idx.push(o + i);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2));
    g.setIndex(idx);
    g.computeBoundingSphere();
    const mesh = new THREE.Mesh(g, material);
    mesh.matrixAutoUpdate = false;
    mesh.renderOrder = 1;
    mesh.visible = false;
    t.meshes = [mesh];
  }
  return [...tiles.values()];
}
