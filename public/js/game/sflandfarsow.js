// Where the far woods of a land battle stand (sffarwoods.js): past the trees sflandthings.js has put there, first tree by
// tree and then as whole stands, out to where the haze hides all. Only for what is seen: nobody flies there, and nothing of
// it is solid. Nothing of three.js here.
import { woodedAt } from './sflandbeyond.js';
import { noise } from './sfland.js';

export const FAR_SOW = {
  // how far past the battle's edge trees stand one by one on a map of our own that is one wood, and from where on as stands
  // there; and from where on on others, whose woods sflandbeyond.js has sown that far (units)
  single: 3600,
  // a craft may be so far past the edge of a map of our own before it is lost (15 s at the fastest), and must see no end of
  // the wood from there
  around: 10800,
  others: 7800,
  // how far apart they are, trees and stands
  tree: 62,
  stand: 330,
  // which trees make the wood's roof: those at least this share of its trees' middle height. Only they are sown, and what
  // stands there already counts only by them: a wood of its lower storey was ground with a few poles from above
  roof: 0.66,
  // how many trees a stand has, how wide it is to each side, and how many kinds of stand there are
  trees: 24,
  wide: 215,
  kinds: 3,
  // no tree stands on steeper ground, or this near to water
  steep: 0.95,
  // (the flat country about a map of ours lies 12 over its water: with 14 every hollow of it stood bare)
  shore: 11
};
const roll = (x, y, k) => {
  const v = Math.sin(x * 12.9898 + y * 78.233 + k * 37.719) * 43758.5453;
  return v - Math.floor(v);
};

// Those of `kinds` whose crowns are the roof one sees from over the wood.
export function roofOf(kinds) {
  const high = kinds.map(({ parts }) => {
      let top = 0;
      for (const { place } of parts || []) for (let i = 2; i < place.length; i += 3) top = Math.max(top, place[i]);
      return top;
    }),
    middle = kinds.reduce((sum, k, i) => sum + k.many * high[i], 0) / Math.max(1, kinds.reduce((sum, k) => sum + k.many, 0));
  return kinds.filter((_, i) => high[i] >= FAR_SOW.roof * middle);
}

// The trees of a stand of the shape `one`, of the kinds the map has most of: [{ kind, x, y, turn, size }].
export function treesOf(kinds, one) {
  const over = roofOf(kinds),
    tall = over.filter(k => k.many > over[0].many * 0.12),
    all = tall.reduce((sum, k) => sum + k.many, 0),
    { trees, wide } = FAR_SOW;
  return Array.from({ length: trees }, (_, i) => {
    let u = roll(i, one, 1) * all;
    const kind = tall.find(k => (u -= k.many) <= 0) || tall[0],
      // (evenly over it, none beside the next)
      away = wide * Math.sqrt((i + 0.5) / trees),
      round = i * 2.399963 + one;
    return { kind, x: away * Math.cos(round), y: away * Math.sin(round), turn: roll(i, one, 2) * 6.2832, size: 0.82 + 0.42 * roll(i, one, 3) };
  });
}

// The shapes of the stands: some of the map's own trees together, the kinds it has most of, as parts for farbake.js.
export function standOf(kinds, land) {
  if (!land.beyond || !kinds.length) return [];
  return Array.from({ length: FAR_SOW.kinds }, (_, one) => treesOf(kinds, one).flatMap(({ kind, x, y, turn, size }) => kind.parts.map(part => moved(part, x, y, turn, size))));
}

function moved(part, x, y, turn, size) {
  const place = new Float32Array(part.place.length),
    normal = new Float32Array(part.normal.length),
    [c, s] = [Math.cos(turn), Math.sin(turn)];
  for (let i = 0; i < place.length; i += 3) {
    place[i] = (part.place[i] * c - part.place[i + 1] * s) * size + x;
    place[i + 1] = (part.place[i] * s + part.place[i + 1] * c) * size + y;
    place[i + 2] = part.place[i + 2] * size;
    normal[i] = part.normal[i] * c - part.normal[i + 1] * s;
    normal[i + 1] = part.normal[i] * s + part.normal[i + 1] * c;
    normal[i + 2] = part.normal[i + 2];
  }
  return { ...part, place, normal };
}

// The places of all that stands there: [{ x, y, z, turn, size, own (as sflandplant.js has it), layer }]. `stands`: how many
// kinds of stand there are, whose layers follow those of `kinds`.
export function sowFar(land, kinds, stands, air) {
  const out = [];
  if (!land.beyond || !stands) return out;
  const { halfX, halfY } = land,
    // (how many trees stand there already, in squares of the land)
    SIDE = 400,
    had = new Map(),
    squareOf = (x, y) => Math.floor(x / SIDE) + '|' + Math.floor(y / SIDE);
  const high = roofOf(kinds);
  for (const kind of high) for (const t of kind.tiles) for (const w of t.at) had.set(squareOf(w.elements[12], w.elements[13]), (had.get(squareOf(w.elements[12], w.elements[13])) || 0) + 1);
  const all = high.reduce((sum, k) => sum + k.many, 0),
    sow = (step, from, to, put, astray = 1.5) => {
      for (let i = -Math.ceil((halfX + to) / step); i * step < halfX + to; i++)
        for (let j = -Math.ceil((halfY + to) / step); j * step < halfY + to; j++) {
          const x = (i + astray * (roll(i, j, 4) - 0.5)) * step,
            y = (j + astray * (roll(i, j, 5) - 0.5)) * step,
            past = Math.max(Math.abs(x) - halfX, Math.abs(y) - halfY);
          if (past < from || past > to || !(land.made?.wood || land.isBeyond(x, y))) continue;
          const share = land.made?.wood ? 1 : woodedAt(land, x, y);
          if (roll(i, j, 6) > share) continue;
          const z = land.heightAt(x, y);
          if (land.water !== null && z < land.water + FAR_SOW.shore) continue;
          if (Math.hypot(land.heightAt(x + 30, y) - z, land.heightAt(x, y + 30) - z) / 30 > FAR_SOW.steep) continue;
          put(x, y, z, i, j);
        }
    },
    // (a stand here is of darker trees and there of lighter ones)
    ownAt = (x, y, i, j) => {
      const light = 0.86 + 0.22 * roll(i, j, 7) + 0.14 * noise(x / 900, y / 900),
        warm = 0.5 + 0.5 * noise(x / 420 + 3, y / 420);
      return [roll(i, j, 8), light * (0.9 + 0.2 * warm), light, light * (0.98 - 0.12 * warm)];
    },
    full = (SIDE / FAR_SOW.tree) ** 2;
  if (land.made?.wood) sow(FAR_SOW.tree, 0, FAR_SOW.single, (x, y, z, i, j) => {
    if (roll(i, j, 9) < (had.get(squareOf(x, y)) || 0) / full) return;
    let u = roll(i, j, 10) * all;
    const layer = kinds.indexOf(high.find(k => (u -= k.many) <= 0) || high[0]);
    out.push({ x, y, z: z - 2, turn: roll(i, j, 11) * 6.2832, size: 0.88 + 0.44 * roll(i, j, 12) ** 1.5, own: ownAt(x, y, i, j), layer });
  });
  sow(FAR_SOW.stand, land.made?.wood ? FAR_SOW.single : FAR_SOW.others, land.made?.wood ? air + FAR_SOW.around : air, (x, y, z, i, j) => {
    // (let down as far as the ground falls away under it, or its lower side would hang)
    const low = Math.min(...[[1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => land.heightAt(x + a * FAR_SOW.wide, y + b * FAR_SOW.wide)), z);
    out.push({ x, y, z: z - 0.6 * (z - low) - 4, turn: roll(i, j, 11) * 6.2832, size: 0.9 + 0.3 * roll(i, j, 12), own: ownAt(x, y, i, j), layer: kinds.length + Math.floor(roll(i, j, 13) * stands) });
    // (none so far from its place that a bare field lies between two)
  }, 0.8);
  return out;
}
