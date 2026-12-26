// What grows and lies between the things of a land map (sflandthings.js), only to be seen: more of the map's own grass,
// ferns and bushes where the map has them, thickest in and about its woods, young trees there, small stones on its slopes
// and under its cliffs, and what lies about of old wood. The ground of a battle is the map's spread out, and what the map
// set close together stands far apart on it. None of it is solid, none is on a road, in water, by a building, a gun or a
// place craft start from, and all of it stands where it does by the place alone: the same on every page.
import { noise } from './sfland.js';
import { PLANT, ROCK } from './sflandthings.js';
import { fitOf, footOf } from './sflandseat.js';

const TREE = /(?<!s)tree|palm|maple|(?<!s)pine|canopy|bamboo/i,
  SOFT = /grass|grnd|groundcover|weed|fern|cattail|tulip|bush|vine|flower/i,
  WOOD = /stmp|stump|(^|_)log|fallen|driftwood/i,
  HUGE = /big|huge|arch|spire|cliff|wall/i,
  // (nothing grows on these)
  BARE = /snow|frost|(^|_)ice|glac|rock|cliff|rck|lava|crystal/i,
  // (nor ferns and bushes on these, only grass)
  DRY = /dirt|sand|gravel|mud|path|dust|ash/i,
  BUSH = /fern|bush/i,
  PAVED = /concrete|urban|metal|street|panel|_floor|brick|tile(?!rock)|road|deck|runway/i;
// How far apart places for one are tried, how far past the battle's edge, and how many there may be of each.
const STEP = 46,
  PAST = 900,
  MOST = { soft: 22000, young: 1600, stone: 6000, wood: 260 },
  // and how many of the map's own models each is made of (every one more is drawn by itself)
  KINDS = { soft: 5, young: 2, stone: 3, wood: 1 },
  // none is taller than a bush (units): nobody's sight of a gun or a craft is to be lost behind what is only to be seen, and
  // one of the map's that is more than three times as tall is no undergrowth at all
  TALL = 16;

// 0 to 1, from two whole numbers and which one it is.
const dice = (a, b, k) => {
  let h = Math.imul(a, 374761393) ^ Math.imul(b, 668265263) ^ Math.imul(k + 11, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  h = Math.imul(h ^ (h >>> 16), 2246822519);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
};

// Whether one of a kind in flower may stand at (x, y), and how near the middle of its patch it is (0 at its edge): most
// ground has none.
export const bloomAt = (x, y) => noise(x / 170 + 40, y / 170 - 9) + 0.35 * noise(x / 46, y / 46 + 5) - 0.42;

// The list of them, as sflandthings.js land.things.list has its own. `share`: how much of it all there is to be (0 to 1).
// `flowers`: the models in flower, which are put in loose patches here and there and nowhere filled in with: a map that has
// some by a pond has no fields of them. `snow(x, y)`: whether the ground lies in snow there.
export function undergrowth(land, share = 1, { flowers = new Set(), snow = () => false } = {}) {
  const out = [];
  if (land.opts.city || land.opts.bare || !(share > 0)) return out;
  const t = land.source.terrain,
    under = (x, y) => t.layerIndex[land.grid.cellAt(x, y)],
    // which soft plants the map has on each kind of its ground, and where its woods are
    soft = new Map(),
    trees = [],
    woods = new Map(),
    stones = [],
    wood = [],
    near = 150,
    key = (x, y) => Math.floor(x / near) * 65536 + Math.floor(y / near);
  const kinds = new Map(),
    highOf = o => (o.shape ? o.shape.box[5] * o.scale : o.tall);
  for (const o of land.things.list) {
    const name = o.type.name + ' ' + o.file;
    if (TREE.test(name) && !WOOD.test(name)) {
      woods.set(key(o.x, o.y), (woods.get(key(o.x, o.y)) || 0) + 1);
      if (!kinds.has(o.file) && o.tall < 190 && o.wide < 120 && !/cluster/i.test(name)) trees.push(o);
      kinds.set(o.file, o);
    } else if (WOOD.test(name)) {
      if (!kinds.has(o.file)) wood.push(o);
      kinds.set(o.file, o);
    } else if (SOFT.test(name)) {
      if (highOf(o) > 3 * TALL) continue;
      const i = under(o.x, o.y);
      if (!soft.has(i)) soft.set(i, []);
      soft.get(i).push(o);
    } else if (ROCK.test(name) && !PLANT.test(name) && !HUGE.test(name) && o.shape && !/crystal/i.test(name)) {
      if (!kinds.has(o.file)) stones.push(o);
      kinds.set(o.file, o);
    }
  }
  trees.length = Math.min(trees.length, KINDS.young);
  stones.length = Math.min(stones.length, KINDS.stone);
  wood.length = Math.min(wood.length, KINDS.wood);
  // (the soft ones it has most of)
  const times = new Map();
  for (const o of [...soft.values()].flat()) times.set(o.file, (times.get(o.file) || 0) + 1);
  const usual = new Set([...times].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, KINDS.soft).map(e => e[0]));
  for (const [i, l] of soft) soft.set(i, l.filter(o => usual.has(o.file)));
  const all = [...soft.values()].flat(),
    // (what one of kind `list` is at (x, y), if any)
    oneOf = (list, x, y, a, b) => {
      const plain = plainOf(list).length ? plainOf(list) : plainOf(all),
        petals = petalsOf(list),
        patch = petals.length ? bloomAt(x, y) : -1;
      // (one kind to a patch, thicker in its middle and always with grass between: thick all over, it was a bright sheet
      // from the air)
      if (patch > 0 && a < Math.min(0.3, patch * 0.8)) return petals[Math.floor(((noise(x / 1300 + 3, y / 1300) + 1) / 2) * 0.999 * petals.length)];
      return plain.length ? plain[Math.floor(b * plain.length)] : null;
    },
    petals = new Map(),
    petalsOf = list => petals.get(list) || petals.set(list, list.filter(o => flowers.has(o.file))).get(list),
    plains = new Map(),
    plainOf = list => plains.get(list) || plains.set(list, list.filter(o => !flowers.has(o.file))).get(list),
    // (a kind of ground it has hardly any on is left as bare as it is)
    grows = i => ((soft.get(i)?.length || 0) >= Math.max(6, all.length * 0.02) ? soft.get(i) : null),
    wooded = (x, y) => {
      let n = 0;
      for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) n += woods.get(key(x + i * near, y + j * near)) || 0;
      return n;
    },
    // (its base's buildings and guns, and where craft start: nothing hides them)
    kept = [...land.pads.map(p => [p.x, p.y, p.r + 110]), ...(land.base || []).map(b => [b.x, b.y, 230]), ...(land.standing || []).map(b => [b.x, b.y, 170])],
    // (without a round edge)
    free = (x, y) => {
      const rag = 40 * noise(x / 60, y / 60 + 31);
      return kept.every(([a, b, r]) => (a - x) ** 2 + (b - y) ** 2 > (r + rag) ** 2);
    },
    n = { x: 0, y: 0, z: 1 };
  // One of kind `o` at (x, y), of size `size`, turned by `turn`, let into the ground by `deep` and as much on its slope as
  // `lies`.
  const put = (o, x, y, size, turn, deep, lies) => {
    land.normalAt(x, y, n);
    let ux = n.x * lies,
      uy = n.y * lies,
      uz = n.z * lies + 1 - lies;
    const l = Math.hypot(ux, uy, uz) || 1;
    ux /= l;
    uy /= l;
    uz /= l;
    // (along its foot, level across the slope's rise)
    let ax = Math.cos(turn),
      ay = Math.sin(turn),
      az = -(ax * ux + ay * uy) / Math.max(uz, 0.2);
    const k = Math.hypot(ax, ay, az);
    ax /= k;
    ay /= k;
    az /= k;
    const bx = uy * az - uz * ay,
      by = uz * ax - ux * az,
      bz = ux * ay - uy * ax,
      s = size,
      z = land.heightAt(x, y) - deep,
      m = [ax * s, ay * s, az * s, 0, bx * s, by * s, bz * s, 0, ux * s, uy * s, uz * s, 0, x, y, z, 1],
      foot = o.shape && footOf(o.shape);
    // (no part of its foot over the ground; one that would have to go in deep for that is left out)
    if (foot?.at.length) {
      const down = fitOf(land, o.shape, m).gap + 0.2;
      if (down > Math.max(1.5, (foot.apart ? 0.5 : 0.3) * foot.tall * s)) return;
      if (down > 0) m[14] -= down;
    }
    out.push({ type: o.type, file: o.file, x, y, z: m[14], scale: s, m, more: true });
  };
  // (but in a desert everything grows on sand)
  const lush = t.layers.some(l => /gra?ss|moss|grnd|leaf|leaves|forest|jungle/i.test(l?.texture || ''));
  const many = { soft: 0, young: 0, stone: 0, wood: 0 },
    want = [],
    hx = land.halfX + PAST,
    hy = land.halfY + PAST;
  const rise = (x, y, d) => Math.hypot(land.heightAt(x + d, y) - land.heightAt(x - d, y), land.heightAt(x, y + d) - land.heightAt(x, y - d)) / (2 * d);
  for (let i = -Math.floor(hx / STEP); i <= hx / STEP; i++)
    for (let j = -Math.floor(hy / STEP); j <= hy / STEP; j++) {
      const x = (i + dice(i, j, 0)) * STEP,
        y = (j + dice(i, j, 1)) * STEP,
        z = land.heightAt(x, y);
      if (land.water !== null && z < land.water + 3) continue;
      const li = under(x, y);
      if (PAVED.test(t.layers[li]?.texture || '') || !free(x, y)) continue;
      const green = !BARE.test(t.layers[li]?.texture || '') && !snow(x, y);
      const w = wooded(x, y),
        up = rise(x, y, 16),
        patch = 0.5 + 0.7 * noise(x / 330 + 7, y / 330) + 0.3 * noise(x / 90, y / 90 + 3),
        own = grows(li) || (land.water !== null && z < land.water + 16 && all.length ? all : null),
        // (thick along the water)
        q = dice(i, j, 2) - (land.water !== null && z < land.water + 16 ? 0.35 : 0);
      if (green && up < 0.6 && own && q < 0.2 + 0.75 * patch + Math.min(0.3, w * 0.05)) {
        const o = oneOf(own, x, y, dice(i, j, 34), dice(i, j, 4));
        if (o && !(BUSH.test(o.type.name + o.file) && lush && DRY.test(t.layers[li]?.texture || ''))) want.push(['soft', dice(i, j, 3), o, x, y]);
      }
      if (green && up < 0.6 && w > 2 && trees.length && dice(i, j, 5) < Math.min(0.24, w * 0.02)) want.push(['young', dice(i, j, 6), trees[Math.floor(dice(i, j, 7) * trees.length)], x + 11, y - 9]);
      if (wood.length && w > 2 && up < 0.35 && dice(i, j, 8) < 0.03) want.push(['wood', dice(i, j, 9), wood[Math.floor(dice(i, j, 10) * wood.length)], x - 13, y + 8]);
      if (stones.length && up < 0.95) {
        // (under a cliff, and on the slopes themselves; hardly any on the level)
        const cliff = Math.max(rise(x + 60, y, 25), rise(x - 60, y, 25), rise(x, y + 60, 25), rise(x, y - 60, 25)),
          lot = (cliff > 0.75 ? 0.5 : 0) + Math.max(0, up - 0.25) * 0.5 + 0.02;
        for (let k = 0; k < 3; k++)
          if (dice(i, j, 12 + k) < lot * (1 - k * 0.3)) want.push(['stone', dice(i, j, 16 + k), stones[Math.floor(dice(i, j, 20 + k) * stones.length)], x + (dice(i, j, 24 + k) - 0.5) * 50, y + (dice(i, j, 28 + k) - 0.5) * 50]);
      }
    }
  // (an even share where there would be too many)
  for (const w of want) many[w[0]]++;
  for (const [kind, by, o, x, y] of want) {
    if (by > (MOST[kind] * share) / many[kind]) continue;
    const r = dice(Math.round(x), Math.round(y), 40),
      turn = dice(Math.round(x), Math.round(y), 41) * 6.283;
    if (kind === 'soft') put(o, x, y, o.scale * Math.min(0.75 + 0.5 * r, ((0.6 + 0.4 * r) * TALL) / Math.max(1, highOf(o))), turn, 0.4, 0.8);
    else if (kind === 'young') put(o, x, y, o.scale * Math.min(0.2 + 0.2 * r, ((0.7 + 0.5 * r) * TALL) / Math.max(1, highOf(o))), turn, 0.5, 0);
    else if (kind === 'wood') put(o, x, y, o.scale * (0.8 + 0.4 * r), turn, 0.3, 1);
    else {
      const b = o.shape.box,
        wide = Math.max(b[3] - b[0], b[4] - b[1], 0.5),
        size = 1.6 + 7 * r * r * r,
        s = size / wide;
      put(o, x, y, s, turn, b[2] * s + (b[5] - b[2]) * s * 0.28, 1);
    }
  }
  return out;
}
