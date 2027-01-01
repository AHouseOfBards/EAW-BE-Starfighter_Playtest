// What stands on the ground of a Starfighter battle over a land map (sfland.js): the map's trees, rocks, spires and
// buildings, spread out with the ground, more of its plants and small rocks filled in between, and the raid's base. The
// battle and the view (sflandview.js) use this one list, so what is drawn is what is solid, by its own model. Nothing of
// three.js here.
import { landSolidOf, landStopsOf, meshHitNormal } from './collmesh.js';
import { SRC_CELL, isBrook, landModelOf, noise } from './sfland.js';
import { sowBeyond } from './sflandbeyond.js';
import { isOurs } from './sflandmade.js';
import { comesNear, isFine } from './sflandspan.js';
import { crowdedBy, fitOf, footBox, footOf, layStones, lean, lieOf } from './sflandseat.js';
import { isLine, isTower, isWild, onWalls, towersOf } from './sflandcity.js';

const DEG = Math.PI / 180;
// (a street light is no tree, nor a spine a pine)
export const PLANT = /(?<!s)tree|bush|fern|palm|maple|(?<!s)pine|cattail|weed|grass|grnd|groundcover|bamboo|canopy|shroom|tulip|plant|vine/i,
  ROCK = /rock|crystal|boulder/i,
  SOFT = /grass|grnd|groundcover|weed|fern|cattail|tulip|bush|vine/i;
// How far past the battle's edge there are any.
const PAST = 3200,
  TREES = 8000;
const HOUSE = /ruin|tower|building|hut|house|dome|farm|vaporator|statue|obelisk/i;
const TREE = /(?<!s)tree|palm|maple|(?<!s)pine|canopy/i;
// More of the plants and small rocks, as the ground is spread out: how many more of each, and how far round it.
const MORE = 3,
  MORE_AT = [90, 330];
// The most things there are within reach of a battle, but for the map's own.
const MOST = 13000;
// A thing is solid unless it is a soft plant, running water or a shaft of sun, or reaches no higher than this over the ground (units).
const LEAST = 9;
// Those no taller than this AI craft fly over (walls and city blocks, too long to go round, are), the others round.
const LOW = 240,
  LOW_CITY = 320;
const CELL = 240;
const LINES = [0, -1, 1, -0.5, 0.5];

// How steep the ground is at (x, y): how much it rises over as far.
function steep(land, x, y) {
  return Math.hypot(land.heightAt(x + 24, y) - land.heightAt(x - 24, y), land.heightAt(x, y + 24) - land.heightAt(x, y - 24)) / 48;
}
// (`room`: how far it keeps from the base besides, so that there is a way in to each target)
const cleared = (land, x, y, room = 0) => land.pads.some(p => (x - p.x) ** 2 + (y - p.y) ** 2 < (p.r + (land.opts.apart ?? (land.opts.groves ? 120 : 30)) + room) ** 2);
// The steepest ground a whole grove past the map's own stands on.
const GROVE = 0.24;

// Which of the map's objects stand about as scenery (Thrawn's Revenge has half of its own as W_Props_Defunct).
export function isThing(T) {
  if (!/^(W_)?Prop/i.test(T.tag) || /Story/i.test(T.tag) || !T.has('Land_Model_Name') || T.behaviors().has('MARKER') || T.bool('Is_Marker')) return false;
  // (a slide of rocks is made aslant, for the face of the one cliff it lay on; the falls are left out: isSheet)
  return !/spawn|reflection|lightbeam|sound|skydome|cin_|slide|waterfall/i.test(T.name);
}

// A piece of a brook or a small fall, nothing but a sheet of moving water: the ground is spread out under them and leaves
// them lying about apart.
const isSheet = data => !!data?.meshes?.length && data.meshes.every(m => m.subs?.length && m.subs.every(s => /scroll/i.test(s.material?.shader || '')));

// Those of the map's things that are pieces of something longer, end to end with others of their kind (tubes, pipes, walls):
// drawn out with the ground, or there would be gaps between them.
function jointed(land, modelOf) {
  const kinds = new Map(),
    out = new Set();
  for (const o of land.objects) if (isThing(o.type) && !PLANT.test(o.type.name) && !ROCK.test(o.type.name) && !/water/i.test(o.type.name)) kinds.set(o.type, [...(kinds.get(o.type) || []), o]);
  for (const [T, all] of kinds) {
    const b = all.length > 1 && landSolidOf(modelOf(landModelOf(T, land.source)))?.box;
    if (!b) continue;
    const s = [0, 1].map(k => (b[k + 3] - b[k]) * T.num('Scale_Factor', 1)),
      long = Math.max(...s);
    if (long < 24 || long < 2.2 * Math.min(...s)) continue;
    for (const o of all) if (all.some(q => Math.abs(Math.hypot(q.pos[0] - o.pos[0], q.pos[1] - o.pos[1], q.pos[2] - o.pos[2]) - long) < long * 0.25)) out.add(o);
  }
  return out;
}

// The same for a map of our own (sfremake.js), which has its things where they are to stand, and as many: at their full size,
// each its own height (in the battle's units) over the ground.
function madePlaces(land) {
  const out = [],
    t = land.source.terrain,
    ground = new Set(land.made.types.filter(t => t.ground).map(t => t.name));
  for (const o of land.objects) {
    if (!isThing(o.type)) continue;
    if (ground.has(o.type.name)) {
      out.push({ type: o.type, name: o.type.name, ...land.place(o.pos[0], o.pos[1]), z: (o.pos[2] - land.made.base) * land.opts.height, rot: o.rot, scale: 1, long: 1, own: true, hangs: true, ground: true });
      continue;
    }
    const p = land.place(o.pos[0], o.pos[1]),
      name = o.type.name + ' ' + landModelOf(o.type, land.source),
      tree = TREE.test(name),
      gx = o.pos[0] / SRC_CELL,
      gy = o.pos[1] / SRC_CELL,
      ix = Math.max(0, Math.min(t.size - 2, gx | 0)),
      iy = Math.max(0, Math.min(t.size - 2, gy | 0)),
      u = gx - ix,
      v = gy - iy,
      k = iy * t.size + ix,
      H = t.heights,
      lift = o.pos[2] - ((H[k] * (1 - u) + H[k + 1] * u) * (1 - v) + (H[k + t.size] * (1 - u) + H[k + t.size + 1] * u) * v);
    if (tree && cleared(land, p.x, p.y)) continue;
    const scale = o.type.num('Scale_Factor', 1) * (tree && !o.type.str('SF_Still') ? 1 + 0.08 * noise(p.x * 0.37, p.y * 0.37) : 1);
    out.push({ type: o.type, name, x: p.x, y: p.y, z: land.heightAt(p.x, p.y) + lift, rot: o.rot, scale, long: 1, own: true, grows: tree, hangs: lift > 5 });
  }
  return out;
}

// Where they stand once the ground is spread out: { type, x, y, z, rot, scale }.
function placesOf(land, modelOf) {
  const out = land.made ? madePlaces(land) : [],
    city = land.opts.city,
    t = land.source.terrain,
    n = t.size,
    joined = city || land.made || land.opts.made ? new Set() : jointed(land, modelOf);
  // (a map of our own has everything where it is to stand)
  if (land.opts.made) {
    for (const o of land.objects) {
      const p = land.place(o.pos[0], o.pos[1]);
      if (isThing(o.type)) out.push({ type: o.type, name: o.type.name, x: p.x, y: p.y, z: o.pos[2] + land.opts.deepest, rot: o.rot, scale: 1 });
    }
    for (const b of land.base || []) out.push({ type: b.type, name: b.type.name, x: b.x, y: b.y, z: b.z, rot: [0, 0, b.heading / DEG], scale: b.type.num('Scale_Factor', 1) });
    return out;
  }
  const sheets = new Set(land.objects.map(o => o.type).filter(T => T && isThing(T) && isSheet(modelOf(landModelOf(T, land.source)))));
  for (const o of land.made ? [] : land.objects) {
    const T = o.type;
    // (and their spray with them)
    if (!isThing(T) || (city && (isTower(T) || isWild(T))) || sheets.has(T) || (sheets.size && /waterfall/i.test(T.name))) continue;
    const gx = Math.max(0, Math.min(n - 1.001, o.pos[0] / SRC_CELL)),
      gy = Math.max(0, Math.min(n - 1.001, o.pos[1] / SRC_CELL)),
      ix = gx | 0,
      iy = gy | 0,
      fx = gx - ix,
      fy = gy - iy,
      k0 = iy * n + ix,
      H = t.heights,
      rawH = (H[k0] * (1 - fx) + H[k0 + 1] * fx) * (1 - fy) + (H[k0 + n] * (1 - fx) + H[k0 + n + 1] * fx) * fy,
      // (as deep in or as high over the ground as the map has it, measured against bilinear terrain height)
      up = o.pos[2] - rawH,
      piece = joined.has(o),
      name = T.name + ' ' + landModelOf(T, land.source),
      grows = PLANT.test(name) || ROCK.test(name),
      // (trees/rocks/plants sit on the ground; buildings/props perched high on other structures are dropped below)
      lift = Math.max(-40, Math.min(grows ? 2 : 12, up)),
      fill = PLANT.test(name) || (ROCK.test(name) && !/big|huge|arch|spire/i.test(name)),
      scale = T.num('Scale_Factor', 1) * (o.scale || 1);
    // (what the map has on top of other things, or strung between cliffs, would hang in the air, now they stand apart)
    if (!city && !grows && up > 12) continue;
    // the map's own, and past its edges wherever the ground there is this part of it again (tall trees as far as they show)
    const at = [land.place(o.pos[0], o.pos[1])];
    if (grows && !city) land.again(o.pos[0], o.pos[1], TREE.test(name) ? TREES : PAST, (x, y) => at.push({ x, y }));
    const most = TREE.test(name) ? 0.8 : 0.5;
    for (const p of at) {
      const own = p === at[0],
        far = Math.max(Math.abs(p.x) - land.halfX, Math.abs(p.y) - land.halfY) > PAST;
      if (own && far) continue;
      if (cleared(land, p.x, p.y, o.room)) continue;
      let z = land.heightAt(p.x, p.y);
      // (the shores are cut back: what the map has growing at the water's edge grows at the new one)
      if (own && !city && land.water !== null && z < land.water - 3 && PLANT.test(name) && !TREE.test(name))
        for (let r = 30; r <= 210 && z < land.water - 3; r += 30)
          for (let a = 0; a < 8 && z < land.water - 3; a++) {
            const x = p.x + Math.cos((a * Math.PI) / 4) * r,
              y = p.y + Math.sin((a * Math.PI) / 4) * r,
              g = land.heightAt(x, y);
            if (g > land.water - 3 && !cleared(land, x, y)) [p.x, p.y, z] = [x, y, g];
          }
      if (city) {
        // (only what stands in the map's own streets, clear of the grid's)
        const r = isLine(T) ? 34 : 0;
        let gone = land.city.taken(p.x, p.y) && !/wall/i.test(T.name),
          beside = !r;
        // (a wall along a canal stands a little way from it)
        for (let a = 0; a < 8 && r && !beside; a++) beside = land.city.kindAt(p.x + Math.cos((a * Math.PI) / 4) * 95, p.y + Math.sin((a * Math.PI) / 4) * 95) === 'water';
        for (let a = 0; a < 8 && r && !gone; a++) {
          const x = p.x + Math.cos((a * Math.PI) / 4) * r,
            y = p.y + Math.sin((a * Math.PI) / 4) * r;
          const kind = land.city.kindAt(x, y);
          gone = land.city.taken(x, y) && (kind === 'street' || /facade/i.test(T.name));
          beside ||= kind !== 'street';
        }
        if (gone || !beside || (grows && Math.abs(land.heightAt(p.x + 30, p.y) - land.heightAt(p.x - 30, p.y)) + Math.abs(land.heightAt(p.x, p.y + 30) - land.heightAt(p.x, p.y - 30)) > 4)) continue;
      }
      // (nor in the water, but for what the map has growing at its edge)
      if (land.water !== null && z < land.water + (!own ? 4 : TREE.test(name) ? 1 : grows ? -4 : -Infinity)) continue;
      // (nothing lies on a cliff's face)
      if (fill && !city && steep(land, p.x, p.y) > (land.opts.groves && !own ? GROVE : most)) continue;
      out.push({ type: T, name, x: p.x, y: p.y, z: z + lift, rot: o.rot, scale, long: piece || (city && isLine(T)) ? land.opts.ground : 1, grows, far, lift, own, map: own ? o.pos : null, loose: !city });
      if (!fill) continue;
      for (let k = 0; k < MORE; k++) {
        // (the same ones every time, by where the map has it)
        const a = Math.PI * noise(p.x * 0.37 + k * 7.7, p.y * 0.37) * 2 + k * 2.1,
          r = MORE_AT[0] + (MORE_AT[1] - MORE_AT[0]) * Math.abs(noise(p.y * 0.41, p.x * 0.41 + k * 5.3)),
          x = p.x + Math.cos(a) * r,
          y = p.y + Math.sin(a) * r,
          g = land.heightAt(x, y);
        if (cleared(land, x, y) || (land.water !== null && g < land.water + 4)) continue;
        if (Math.abs(g - z) > r * 0.8 || steep(land, x, y) > (land.opts.groves ? GROVE : most)) continue;
        out.push({ type: T, name, x, y, z: g + lift, rot: [o.rot[0], o.rot[1], o.rot[2] + a * 57], scale, far, lift, loose: true });
      }
    }
  }
  if (!city) {
    // the country past the edges, with the map's own kinds of trees, rocks and plants
    const classes = { tree: [], rock: [], soft: [], lots: [] },
      row = o => ({ o, T: o.type, name: o.type.name + ' ' + landModelOf(o.type, land.source) });
    for (const o of land.objects) {
      if (!isThing(o.type)) continue;
      const q = row(o);
      if (/reflection|obstacle/i.test(q.name)) continue;
      if (TREE.test(q.name)) classes.tree.push(q);
      else if (SOFT.test(q.name)) classes.soft.push(q);
      else if (ROCK.test(q.name) && !/big|huge|arch|spire/i.test(q.name)) classes.rock.push(q);
      else if (HOUSE.test(q.name) && !classes.lots.some(l => l.some(b => b.o === o))) {
        const lot = land.objects
          .filter(b => isThing(b.type) && Math.hypot(b.pos[0] - o.pos[0], b.pos[1] - o.pos[1]) < 260)
          .map(row)
          .filter(b => HOUSE.test(b.name))
          .slice(0, 12);
        for (const b of lot) Object.assign(b, { dx: (b.o.pos[0] - o.pos[0]) * land.opts.ground, dy: (b.o.pos[1] - o.pos[1]) * land.opts.ground, turn: b.o.rot[2] });
        if (classes.lots.length < 4) classes.lots.push(lot);
      }
    }
    sowBeyond(land, classes, PAST, TREES, ({ o, T, name }, x, y, turn, size, house = false) => {
      const z = land.heightAt(x, y);
      if ((land.water !== null && z < land.water + 4) || steep(land, x, y) > (land.opts.groves ? GROVE : house ? 0.4 : TREE.test(name) ? 0.8 : 0.5)) return;
      out.push({ type: T, name, x, y, z: z - (house ? 3 : 0), rot: [o.rot[0], o.rot[1], turn], scale: T.num('Scale_Factor', 1) * (o.scale || 1) * size, loose: true, far: Math.max(Math.abs(x) - land.halfX, Math.abs(y) - land.halfY) > PAST });
    });
  }
  if (city) {
    const near = new Map(),
      key = (x, y) => Math.floor(x / 100) * 65536 + Math.floor(y / 100);
    // (each with how much room it takes: lines of walls are kept clear of by the lie of the ground)
    const big = [];
    for (const o of out) {
      if (o.grows) continue;
      const b = landSolidOf(modelOf(landModelOf(o.type, land.source)))?.box;
      o.room = o.long > 1 || !b ? 10 : (Math.max(b[3] - b[0], b[4] - b[1]) / 2) * o.scale;
      if (o.room > 90) big.push(o);
      else near.set(key(o.x, o.y), [...(near.get(key(o.x, o.y)) || []), o]);
    }
    const free = (x, y, r) => {
      if (land.pads.some(p => Math.hypot(x - p.x, y - p.y) < p.r + r + 30)) return false;
      if (big.some(o => Math.hypot(o.x - x, o.y - y) < r + o.room + 60)) return false;
      for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) if ((near.get(key(x + i * 100, y + j * 100)) || []).some(o => Math.hypot(o.x - x, o.y - y) < r + o.room)) return false;
      return true;
    };
    const wideOf = T => {
      const b = landSolidOf(modelOf(landModelOf(T, land.source)))?.box;
      return b ? Math.max(b[3] - b[0], b[4] - b[1]) : 50;
    };
    for (const o of towersOf(land, free, wideOf)) out.push({ ...o, name: o.type.name });
    out.push(...onWalls(out));
  }
  // (the raid's base: sflandraid.js)
  for (const b of land.base || []) out.push({ type: b.type, name: b.type.name, x: b.x, y: b.y, z: b.z, rot: [0, 0, b.heading / DEG], scale: b.type.num('Scale_Factor', 1) });
  for (const o of land.stores || []) out.push({ type: o.type, name: o.type.name, x: o.x, y: o.y, z: land.groundAt(o.x, o.y), rot: [0, 0, o.turn], scale: o.type.num('Scale_Factor', 1), long: 1, lift: 0, drop: o.drop || 0.9, own: true, loose: true });
  // (nothing grows through a floor)
  return out.filter(o => !PLANT.test(o.name) || !land.paved(o.x, o.y));
}

// A model's place as a matrix (column by column, as three.js has them) and its inverse: turned a quarter, rolled,
// pitched and headed as the map says, at its size.
function placed(o) {
  const [rx, ry, rz] = o.rot.map(a => a * DEG),
    a = Math.cos(rx),
    b = Math.sin(rx),
    c = Math.cos(ry),
    d = Math.sin(ry),
    e = Math.cos(rz),
    f = Math.sin(rz),
    // Rz Ry Rx, then the quarter turn, which makes its first column the second and its second the first turned about
    X = [c * e, c * f, -d],
    Y = [b * d * e - a * f, b * d * f + a * e, b * c],
    Z = [a * d * e + b * f, a * d * f - b * e, a * c],
    A = o.lean ? lean([Y, X.map(v => -v), Z], ...o.lean) : [Y, X.map(v => -v), Z],
    s = o.scale,
    // (`long`: a wall drawn out along itself)
    S = [s, s, s],
    p = [o.x, o.y, o.z],
    m = new Float64Array(16),
    inv = new Float64Array(16);
  if (o.long > 1 && o.axis >= 0) S[o.axis] *= o.long;
  for (let k = 0; k < 3; k++)
    for (let r = 0; r < 3; r++) {
      m[k * 4 + r] = A[k][r] * S[k];
      inv[r * 4 + k] = A[k][r] / S[k];
    }
  for (let r = 0; r < 3; r++) {
    m[12 + r] = p[r];
    inv[12 + r] = -(A[r][0] * p[0] + A[r][1] * p[1] + A[r][2] * p[2]) / S[r];
  }
  m[15] = inv[15] = 1;
  return { m, inv };
}

// How far a thing of height `tall` may be let into the ground to have all its foot on it (units).
const deepOf = (o, tall) => (TREE.test(o.name) ? 5 + 0.16 * tall : PLANT.test(o.name) ? 3 + 0.35 * tall : o.grows || ROCK.test(o.name) ? 3 + 0.5 * tall : 3 + 0.1 * tall);
const HANG = 0.8,
  SUNK = 4;
// Sets `o`, a thing of the map's whose shape is `shape`, to the ground: false where nothing would make it fit.
function seat(land, o, shape) {
  if (!shape || !footOf(shape).at.length) return true;
  if (ROCK.test(o.name) && !PLANT.test(o.name) && !/crystal/i.test(o.name)) layStones(shape);
  const tall = footOf(shape).tall * o.scale,
    wide = footOf(shape).wide * o.scale * (o.long || 1),
    grows = PLANT.test(o.name) || ROCK.test(o.name);
  // (low things, and pieces of a pipe or a wall, lie along the ground; trees, houses and what the map has in its water
  // stand up)
  const wet = o.own && !grows && !(o.long > 1) && land.water !== null && land.heightAt(o.x, o.y) < land.water - 8;
  // (nor does a pier or a quay lie along the bank into the water: it stands level, down to the water)
  const shore = o.own && !grows && !wet && wide < 150 && land.water !== null && fitOf(land, shape, placed(o).m, land.water).wet;
  if (wide > 3 && !wet && !shore && !TREE.test(o.name) && (grows ? tall < 1.6 * wide : o.long > 1 || tall < 9 || (tall < 60 && tall < 0.25 * wide))) {
    let [p, q] = lieOf(land, shape, placed(o).m);
    const { c, s, hu, hv } = footBox(shape, placed(o).m) || {};
    // (a wall leans along its length only)
    if (!grows && Math.max(hu, hv) > 2.5 * Math.min(hu, hv)) {
      const [x, y] = hu > hv ? [c, s] : [-s, c],
        k = p * x + q * y;
      p = k * x;
      q = k * y;
    }
    const l = Math.hypot(p, q),
      // (what is built, no more than a road goes up)
      most = grows ? 0.75 : 0.3,
      k = l > most ? most / l : 1;
    if (l > 0.01) o.lean = [p * k, q * k];
  }
  const { gap, sunk } = fitOf(land, shape, placed(o).m, shore ? land.water - 2 : -Infinity),
    // (`sunk`: a map's plants with open, cut-off stems, which are let in so far that no end shows)
    drop = Math.max(0, gap - HANG),
    under = land.opts.sunk?.test(o.name) ? Math.max(0, gap - drop) + SUNK : 0;
  o.z -= drop + under;
  // (how uneven the ground under it is, which is no more than its kind bears, or than its own place on the map was)
  const uneven = gap + sunk - footOf(shape).flat * o.scale,
    bears = deepOf(o, tall) * (o.own && !(o.long > 1) ? 1.2 : 1) + (o.long > 1 ? 0.6 * tall : 0);
  return wet || uneven <= bears || (!!o.map && !grows && uneven <= Math.min(60, 0.7 * tall) && uneven <= bears + unevenOn(land, shape, o));
}
// The same of thing `o` of the map, on the map's own ground.
function unevenOn(land, shape, o) {
  const { heights: H, size: n } = land.source.terrain,
    at = v => Math.max(0, Math.min(n - 1, Math.round(v / SRC_CELL))),
    { gap, sunk } = fitOf({ heightAt: (x, y) => H[at(y) * n + at(x)] }, shape, placed({ ...o, x: o.map[0], y: o.map[1], z: o.map[2], lean: null, long: 1 }).m);
  return Math.max(0, gap + sunk - footOf(shape).flat * o.scale);
}
// Whether `o` is a small thing of a map of our own (a seat, a stall): there are thousands, only looked at.
export const isBit = o => /^SF_CO_BIT/i.test(o.name || o.file);
// (a house, a stretch of a wall)
export const isKit = o => /^SF_CO_KIT/i.test(o.file);
// The models a map made whole by us has besides for further off (sflandview.js `rungs`).
export function plainerFiles(land) {
  const { of } = land.opts.threes || {},
    out = new Set();
  if (of)
    for (const { file } of land.things.list) {
      const cut = of.includes(Number(/^SF_CO_CUT(\d+)\./i.exec(file)?.[1])) || isKit({ file });
      for (const end of cut ? ['_F', '_G'] : isBit({ file }) ? ['_F'] : []) out.add(file.replace(/\.ALO$/i, end + '.ALO'));
    }
  return [...out];
}
// Whether thing `o` of land.things.list is something made, which stands on the ground.
export const isMade = o => {
  const name = o.type.name + ' ' + o.file;
  return o.tall > 5 && !o.hangs && !PLANT.test(name) && !ROCK.test(name) && !SOFT.test(name) && !/water|bridge/i.test(name);
};
// Whether `o` is something built, of some size, that is in one piece.
const isBuilt = o => o.loose && o.own && !o.grows && !(o.long > 1) && !PLANT.test(o.name) && !ROCK.test(o.name);
// The tops of trees with no trunks, which a map has among whole ones: they lie on the ground where those do not stand all
// round them.
const CROWN = /canopy/i;
const isWhole = o => TREE.test(o.name) && !CROWN.test(o.name) && !/cluster/i.test(o.name);
// Makes crown `o` a tree of the kind of one that grows about it (`whole`: all those of the map), if its trunk goes through
// none of `built` and is not beside another's (`stems`: those about it), nor the wood there thick enough: a crown that stays
// fills its place, and in a wood of nothing but crowns they are the trees.
function wholeAt(land, o, i, whole, built, stems) {
  const like = whole.filter(q => Math.hypot(q.x - o.x, q.y - o.y) < 640);
  if (!like.length || built.some(b => Math.hypot(b.x - o.x, b.y - o.y) < b.r)) return;
  let n = 0;
  for (const q of stems) {
    const d = q === o || q.gone ? 1e9 : Math.hypot(q.x - o.x, q.y - o.y);
    if (d < (CROWN.test(q.name) ? 150 : 22) || (d < 150 && ++n > 2)) return;
  }
  const { type, name, scale } = like[(i * 7) % like.length];
  Object.assign(o, { type, name, scale, rot: [0, 0, o.rot[2]], gone: false, z: land.heightAt(o.x, o.y), map: null });
}
function crownsIn(land, all, built, far = false) {
  if (!all.some(o => CROWN.test(o.name))) return all;
  const SIDE = 160,
    at = new Map(),
    key = (x, y) => Math.floor(x / SIDE) * 65536 + Math.floor(y / SIDE),
    crowns = all.filter(o => !!o.far === far && CROWN.test(o.name));
  for (const o of all) if (TREE.test(o.name)) at.set(key(o.x, o.y), [...(at.get(key(o.x, o.y)) || []), o]);
  // (the outermost go, and then those which that left outermost, for as far as one reaches)
  for (let n = 0; n < 2; n++) {
    const gone = crowns.filter(o => {
      if (o.gone) return false;
      let open = 0;
      for (let a = 0; a < 8; a++) {
        const x = o.x + Math.cos((a * Math.PI) / 4) * 210,
          y = o.y + Math.sin((a * Math.PI) / 4) * 210;
        let any = false;
        for (let i = -1; i < 2 && !any; i++) for (let j = -1; j < 2 && !any; j++) any = (at.get(key(x + i * SIDE, y + j * SIDE)) || []).some(p => p !== o && !p.gone && Math.hypot(p.x - x, p.y - y) < 130);
        if (!any) open++;
      }
      return open > 0;
    });
    for (const o of gone) o.gone = true;
  }
  // (a whole tree stands where each was, or the woods would thin out: solid near by, as the crown was)
  const whole = all.filter(o => !!o.far === far && !o.gone && isWhole(o));
  crowns.forEach((o, i) => o.gone && wholeAt(land, o, i, whole, built, [-1, 0, 1].flatMap(a => [-1, 0, 1].flatMap(b => at.get(key(o.x + a * SIDE, o.y + b * SIDE)) || []))));
  // (then those far off: near by, where they are solid, none goes for want of one of them)
  all = all.filter(o => !o.gone);
  return far ? all : crownsIn(land, all, built, true);
}

// Whether sflandview.js draws `o` of land.things or what grows between them, `flowers()` telling whether it is in flower and
// `snow(x, y)` where snow lies: nothing flowers in the snow. All that is solid is drawn, whatever it is: craft flew into
// plants that were not to be seen. (one that moves is drawn by itself: sflanddress.js)
export async function isDrawn(o, flowers, snow) {
  if (o.moves) return false;
  return o.solid || !snow(o.x, o.y) || !(await flowers());
}

// Stands everything on `land`, whose raid's base is chosen: land.things. `modelOf` gives a model file's data (model.js
// getModelData), loaded before.
export function standThings(land, modelOf) {
  const list = [],
    solid = [],
    skyline = [],
    cells = new Map();
  const axisOf = (o, shape) => {
    if (!(o.long > 1) || !shape) return;
    const s = [0, 1].map(k => shape.box[k + 3] - shape.box[k]);
    o.axis = s[0] > s[1] * 1.5 ? 0 : s[1] > s[0] * 1.5 ? 1 : -1;
  };
  const raids = new Set([...(land.base || []), ...(land.stores || [])].map(b => b.x + ' ' + b.y));
  // (`shape` for something in another state than new: a building's wreck, which is drawn by sflanddress.js)
  const put = (o, shape = null) => {
    const file = landModelOf(o.type, land.source),
      data = land.made?.posed?.get(o.type.name) || modelOf(file);
    if (!data) return;
    const wreck = !!shape;
    shape ||= landStopsOf(data);
    axisOf(o, shape);
    // (one far off that the slope buries on one side stays, or the skyline would be bare: not one that is half in the ground)
    if (o.loose && !seat(land, o, shape) && !(o.far && land.heightAt(o.x, o.y) - o.z < 0.5 * footOf(shape).tall * o.scale)) return;
    // (what hovers has its glow lowest, which may go into the ground)
    if (o.drop) o.z -= o.drop;
    const { m, inv } = placed(o);
    if (o.far) {
      skyline.push({ type: o.type, file, x: o.x, y: o.y, scale: o.scale, m });
      return;
    }
    // (no rock or building of the map's reaches into one of the raid's, all of it, or stands right against it)
    if (shape && !wreck && !o.ground && !isOurs(o) && land.footings?.length && !raids.has(o.x + ' ' + o.y) && crowdedBy(land, shape, m, 24)) return;
    const b = shape?.box || [-1, -1, -1, 1, 1, 1];
    // how far it reaches from its place, across, down and up, by the corners of its box
    let wide = 0,
      top = -Infinity,
      low = Infinity;
    for (let k = 0; k < 8; k++) {
      const x = b[k & 1 ? 3 : 0],
        y = b[k & 2 ? 4 : 1],
        z = b[k & 4 ? 5 : 2],
        h = m[2] * x + m[6] * y + m[10] * z + o.z;
      wide = Math.max(wide, Math.hypot(m[0] * x + m[4] * y + m[8] * z, m[1] * x + m[5] * y + m[9] * z));
      top = Math.max(top, h);
      low = Math.min(low, h);
    }
    const g = land.heightAt(o.x, o.y),
      t = { type: o.type, file, x: o.x, y: o.y, z: o.z, scale: o.scale, m, inv, shape, wide, top, bottom: low, tall: top - g, seen: 0, own: !!o.own, hangs: !!o.hangs, ground: !!o.ground };
    if (!wreck) list.push(t);
    if (!shape || (land.made?.brook && isBrook(file)) || (!wreck && (SOFT.test(o.name) || isBit(o) || (t.tall < LEAST && !o.ground)))) return;
    solid.push(t);
    t.solid = true;
    for (let ix = Math.floor((o.x - wide) / CELL); ix <= Math.floor((o.x + wide) / CELL); ix++)
      for (let iy = Math.floor((o.y - wide) / CELL); iy <= Math.floor((o.y + wide) / CELL); iy++) {
        const key = ix * 65536 + iy;
        let c = cells.get(key);
        if (!c) cells.set(key, (c = { top: -Infinity, list: [] }));
        c.list.push(t);
        c.top = Math.max(c.top, top);
      }
    t.plant = PLANT.test(o.name);
  };
  let all = placesOf(land, modelOf);
  // (what stands there that no tree may grow through, and how far round its middle)
  // (a map made whole by us has its trees where they are to be)
  if (!land.opts.city && !land.opts.made)
    all = crownsIn(
      land,
      all,
      all.flatMap(o => {
        const shape = !o.far && !PLANT.test(o.name) && !ROCK.test(o.name) && landSolidOf(modelOf(landModelOf(o.type, land.source)));
        return shape ? [{ x: o.x, y: o.y, r: footOf(shape).wide * o.scale * (o.long || 1) + 24 }] : [];
      })
    );
  if (land.opts.sparse) {
    let n = 0;
    all = all.filter(o => !CROWN.test(o.name) || n++ % 2);
  }
  // (no more plants than a page can draw: of those the map has not itself, an even share)
  const added = o => o.loose && !o.own && !o.far,
    many = all.filter(added).length,
    room = Math.max(0, MOST - all.filter(o => !added(o) && !o.far).length);
  if (many > room) {
    let n = 0;
    all = all.filter(o => !added(o) || Math.floor((++n * room) / many) > Math.floor(((n - 1) * room) / many));
  }
  // (the ground is made level for the map's buildings first, where it is not, or has them out where that would cut a cliff)
  for (const o of all) {
    const shape = o.loose && o.own && !o.grows && !(o.long > 1) && landSolidOf(modelOf(landModelOf(o.type, land.source)));
    if (!shape) continue;
    const tall = footOf(shape).tall * o.scale,
      wide = footOf(shape).wide * o.scale;
    if (tall < 5 || wide < 6 || wide > 330) continue;
    const { gap, sunk } = fitOf(land, shape, placed(o).m),
      off = gap + sunk - footOf(shape).deep * o.scale;
    if (off > Math.min(6, deepOf(o, tall)) && off < 130) land.level(o.x, o.y, wide + 50, false);
  }
  // (no plant grows through one, and the ground about it is worn)
  const built = land.opts.city ? [] : all.filter(isBuilt).flatMap(o => {
    const shape = landSolidOf(modelOf(landModelOf(o.type, land.source))),
      f = shape && footOf(shape);
    if (!f?.at.length || f.tall * o.scale < 14 || f.wide * o.scale < 14 || f.wide * o.scale > 330) return [];
    if (land.water !== null && land.heightAt(o.x, o.y) < land.water) return [];
    return [{ x: o.x, y: o.y, r: f.wide * o.scale * 0.85 }];
  });
  if (built.length) all = all.filter(o => o.own || o.far || !SOFT.test(o.name) || !built.some(b => Math.hypot(b.x - o.x, b.y - o.y) < b.r));
  for (const o of all) {
    if (o.loose && o.own && !o.grows) o.z = land.groundAt(o.x, o.y) + o.lift;
    put(o);
  }

  let turn = 0,
    met = null;
  const n = { x: 0, y: 0, z: 1 };
  // How far along one thing is met by a step (0 to 1), or -1; the way its surface faces there in `o`.
  const hitThing = (t, ax, ay, az, bx, by, bz, o) => {
    const e = t.inv,
      x0 = e[0] * ax + e[4] * ay + e[8] * az + e[12],
      y0 = e[1] * ax + e[5] * ay + e[9] * az + e[13],
      z0 = e[2] * ax + e[6] * ay + e[10] * az + e[14],
      x1 = e[0] * bx + e[4] * by + e[8] * bz + e[12],
      y1 = e[1] * bx + e[5] * by + e[9] * bz + e[13],
      z1 = e[2] * bx + e[6] * by + e[10] * bz + e[14],
      k = meshHitNormal(t.shape, x0, y0, z0, x1 - x0, y1 - y0, z1 - z0, o ? n : null);
    if (k >= 0 && o) {
      const x = e[0] * n.x + e[1] * n.y + e[2] * n.z,
        y = e[4] * n.x + e[5] * n.y + e[6] * n.z,
        z = e[8] * n.x + e[9] * n.y + e[10] * n.z,
        l = Math.hypot(x, y, z) || 1;
      o.x = x / l;
      o.y = y / l;
      o.z = z / l;
    }
    return k;
  };
  const _o = { x: 0, y: 0, z: 1 };
  // The first thing a step from (ax, ay, az) to (bx, by, bz) meets (`built`: that is no plant).
  const hit = (ax, ay, az, bx, by, bz, o = null, built = false) => {
    if (!cells.size) return -1;
    const dx = bx - ax,
      dy = by - ay,
      dz = bz - az,
      len2 = dx * dx + dy * dy || 1e-9;
    let ix = Math.floor(ax / CELL),
      iy = Math.floor(ay / CELL),
      t0 = 0,
      best = -1;
    const ex = Math.floor(bx / CELL),
      ey = Math.floor(by / CELL);
    turn++;
    for (let q = 0; q < 4000; q++) {
      const tx = dx ? ((ix + (dx > 0 ? 1 : 0)) * CELL - ax) / dx : Infinity,
        ty = dy ? ((iy + (dy > 0 ? 1 : 0)) * CELL - ay) / dy : Infinity,
        t1 = Math.min(1, tx, ty),
        c = cells.get(ix * 65536 + iy);
      if (c && Math.min(az + dz * t0, az + dz * t1) <= c.top)
        for (const t of c.list) {
          if (t.seen === turn) continue;
          t.seen = turn;
          if (built && t.plant) continue;
          // (how near the step comes to it, seen from above)
          const k = Math.max(0, Math.min(1, ((t.x - ax) * dx + (t.y - ay) * dy) / len2)),
            px = ax + dx * k - t.x,
            py = ay + dy * k - t.y;
          if (px * px + py * py > t.wide * t.wide || Math.min(az, bz) > t.top || Math.max(az, bz) < t.bottom) continue;
          const at = hitThing(t, ax, ay, az, bx, by, bz, o ? _o : null);
          if (at >= 0 && (best < 0 || at < best)) {
            best = at;
            met = t;
            if (o) Object.assign(o, _o);
          }
        }
      // (one met in this cell is the first of all; one further on may not be)
      if ((best >= 0 && best <= t1) || (ix === ex && iy === ey) || t1 >= 1) break;
      t0 = t1;
      if (tx <= ty) ix += dx > 0 ? 1 : -1;
      else iy += dy > 0 ? 1 : -1;
    }
    return best;
  };
  // Whether any may be within `room` of (x, y, z).
  const near = (x, y, z, room) => {
    for (let ix = Math.floor((x - room) / CELL); ix <= Math.floor((x + room) / CELL); ix++)
      for (let iy = Math.floor((y - room) / CELL); iy <= Math.floor((y + room) / CELL); iy++) {
        const c = cells.get(ix * 65536 + iy);
        if (!c || z - room > c.top) continue;
        for (const t of c.list) if ((t.x - x) ** 2 + (t.y - y) ** 2 < (t.wide + room) ** 2 && z - room < t.top) return true;
      }
    return false;
  };
  // Whether any comes within `room` of the way from a to b (sflandspan.js), a short one, or `tall` over or under it.
  const crowds = (ax, ay, az, bx, by, bz, room, tall) => {
    const x = (ax + bx) / 2,
      y = (ay + by) / 2,
      half = Math.hypot(bx - ax, by - ay) / 2 + room,
      lo = Math.min(az, bz) - tall,
      hi = Math.max(az, bz) + tall;
    turn++;
    for (let ix = Math.floor((x - half) / CELL); ix <= Math.floor((x + half) / CELL); ix++)
      for (let iy = Math.floor((y - half) / CELL); iy <= Math.floor((y + half) / CELL); iy++) {
        const c = cells.get(ix * 65536 + iy);
        if (!c || lo > c.top) continue;
        for (const t of c.list) {
          if (t.seen === turn) continue;
          t.seen = turn;
          if ((t.x - x) ** 2 + (t.y - y) ** 2 >= (t.wide + half) ** 2 || lo >= t.top || hi <= t.bottom) continue;
          if (isFine(t)) {
            if (comesNear(t, ax, ay, az, bx, by, bz, room, tall)) return true;
            continue;
          }
          // (something very large: by lines, down its middle, along both sides, over and under it, and across it where it
          // ends: a rail on pillars is so thin that a craft flying along just under it is met by none of the others)
          const l = Math.hypot(bx - ax, by - ay) || 1,
            sx = ((ay - by) / l) * room,
            sy = ((bx - ax) / l) * room;
          for (const k of LINES) if (hitThing(t, ax + sx * k, ay + sy * k, az, bx + sx * k, by + sy * k, bz, null) >= 0) return true;
          for (const k of [-tall, tall]) if (hitThing(t, ax, ay, az + k, bx, by, bz + k, null) >= 0) return true;
          if (hitThing(t, bx, by, bz - tall, bx, by, bz + tall, null) >= 0 || hitThing(t, bx - sx, by - sy, bz, bx + sx, by + sy, bz, null) >= 0) return true;
        }
      }
    return false;
  };
  // Whether any may come within `room` of the way from a to b, a short one: what does not is not met by a craft that size.
  const mayMeet = (ax, ay, az, bx, by, bz, room) => {
    const x = (ax + bx) / 2,
      y = (ay + by) / 2,
      half = Math.hypot(bx - ax, by - ay) / 2 + room,
      lo = Math.min(az, bz) - room,
      hi = Math.max(az, bz) + room;
    turn++;
    for (let ix = Math.floor((x - half) / CELL); ix <= Math.floor((x + half) / CELL); ix++)
      for (let iy = Math.floor((y - half) / CELL); iy <= Math.floor((y + half) / CELL); iy++) {
        const c = cells.get(ix * 65536 + iy);
        if (!c || lo > c.top) continue;
        for (const t of c.list) {
          if (t.seen === turn) continue;
          t.seen = turn;
          if ((t.x - x) ** 2 + (t.y - y) ** 2 >= (t.wide + half) ** 2 || lo >= t.top || hi <= t.bottom) continue;
          if (!isFine(t) || comesNear(t, ax, ay, az, bx, by, bz, room, room)) return true;
        }
      }
    return false;
  };
  // (`met`: the thing that was hit last)
  land.things = { list, solid, hit, get met() { return met; }, near, crowds, mayMeet, put, skyline, low: solid.filter(t => !t.ground && t.tall <= (land.opts.city ? LOW_CITY : LOW) && !isOurs(t)), towers: solid.filter(t => isOurs(t) && t.top > LOW) };
  land.levelled();
  return land.things;
}
