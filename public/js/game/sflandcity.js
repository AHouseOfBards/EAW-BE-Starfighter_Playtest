// A ground raid over a city (sfland.js, sflandthings.js). A city's ground is spread out less than open country, and is
// no higher than on its own map, so its towers stand well over its streets. The towers stand in blocks, on a grid of
// lots with streets between, wherever the map has towers; past the map's edge the city goes on, its streets running
// through the join, and further out it is a skyline that is only seen. The same on every page: nothing here is random.
import { SRC_CELL, noise } from './sfland.js';

// The cities: how far each is spread out and up, how near an AI craft keeps to the roofs beside a street, how far its
// battle reaches at least, and its blocks (how far apart towers of a row stand, the rows of a block, the towers along it,
// and the streets round it), in units.
const USUAL = { city: true, ground: 1.5, height: 1, look: 150, half: 4600, lot: 92, rows: 2, along: 4, street: 150, squares: 285 };
export const CITIES = {
  '_LAND_PLANET_MUUNILINST_01.TED': {},
  '_LAND_PLANET_CORUSCANT_02.TED': { ground: 2, lot: 160, along: 3, street: 170 }
};
export const cityOf = file => {
  const own = CITIES[String(file || '').toUpperCase()];
  return own ? { ...USUAL, ...own } : null;
};

const TOWER = /Civ_Structure|Skyscraper|Tower_Block/i;
// Walls and fronts that make one long line on the map: they are drawn out as far as the ground is.
const LINE = /wall|facade|railing|girder/i;
// How far past the battle its towers are solid, and how far out there are any.
const SOLID = 3200,
  SEEN = 15000;

const AROUND = [0, 1, 2, 3, 4, 5, 6, 7].map(k => [Math.cos((k * Math.PI) / 4), Math.sin((k * Math.PI) / 4)]);

export const isTower = T => TOWER.test(T.name);
export const isLine = T => LINE.test(T.name);

// The towers of `land`'s city: `{ type, x, y, z, rot, scale, far }`, `far` for those only seen. `free(x, y, r)`: whether
// nothing else has the ground there.
export function towersOf(land, free) {
  const O = land.opts,
    t = land.source.terrain,
    side = (t.size - 1) * SRC_CELL,
    period = 2 * side,
    REACH = 170, // (on the map: a lot this near one of its towers, and as high, is a tower's)
    cells = new Map(),
    out = [];
  const high = (x, y) => t.heights[Math.max(0, Math.min(t.size - 1, Math.round(y / SRC_CELL))) * t.size + Math.max(0, Math.min(t.size - 1, Math.round(x / SRC_CELL)))];
  for (const o of land.objects) {
    if (!isTower(o.type) || !o.type.has('Land_Model_Name')) continue;
    const k = Math.floor(o.pos[0] / REACH) * 4096 + Math.floor(o.pos[1] / REACH);
    if (!cells.has(k)) cells.set(k, []);
    cells.get(k).push({ o, h: high(o.pos[0], o.pos[1]) });
  }
  if (!cells.size) return out;
  // The map's tower nearest to its own place (px, py), at that height.
  const nearest = (px, py, h) => {
    let best = null,
      least = REACH * REACH;
    const cx = Math.floor(px / REACH),
      cy = Math.floor(py / REACH);
    for (let i = cx - 1; i <= cx + 1; i++)
      for (let j = cy - 1; j <= cy + 1; j++)
        for (const c of cells.get(i * 4096 + j) || []) {
          const d = (c.o.pos[0] - px) ** 2 + (c.o.pos[1] - py) ** 2;
          if (d < least && Math.abs(c.h - h) < 14) {
            least = d;
            best = c.o;
          }
        }
    return best;
  };
  const among = (px, py) => {
    const cx = Math.floor(px / REACH),
      cy = Math.floor(py / REACH);
    for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) if (cells.has((cx + i) * 4096 + cy + j)) return true;
    return false;
  };
  const mir = v => {
    v = ((v % period) + period) % period;
    return v > side ? period - v : v;
  };
  const kinds = [...new Set([...cells.values()].flat().map(c => c.o.type))].sort((a, b) => (a.name < b.name ? -1 : 1)),
    wide = O.rows * O.lot + O.street,
    long = O.along * O.lot + O.street,
    reachX = land.halfX + SEEN,
    reachY = land.halfY + SEEN,
    at = land.place(0, 0);
  for (let bx = Math.floor(-reachX / wide); bx * wide < reachX; bx++)
    for (let by = Math.floor(-reachY / long); by * long < reachY; by++)
      for (let i = 0; i < O.rows; i++)
        for (let j = 0; j < O.along; j++) {
          const a = noise(bx * 1.37 + i * 0.71 + 5.1, by * 1.91 + j * 0.83),
            b = noise(bx * 0.93 + i * 1.31 - 7.7, by * 1.17 + j * 0.57 + 3.3),
            x = bx * wide + O.street / 2 + (i + 0.5) * O.lot + a * 7,
            y = by * long + O.street / 2 + (j + 0.5) * O.lot + b * 7,
            past = Math.max(Math.abs(x) - land.halfX, Math.abs(y) - land.halfY);
          if (past > SEEN) continue;
          // (further out there are fewer and fewer)
          const far = past > SOLID;
          if (far && (a + 1) / 2 < 0.25 + (0.45 * (past - SOLID)) / (SEEN - SOLID)) continue;
          let z = land.heightAt(x, y);
          const px = mir((x - at.x) / O.ground),
            py = mir((y - at.y) / O.ground),
            own = nearest(px, py, high(px, py));
          // (on a wide square, a street's width from its edges, there are blocks too)
          if (!own && !(O.squares && among(px, py) && AROUND.every(([dx, dy]) => Math.abs(land.heightAt(x + dx * O.squares, y + dy * O.squares) - z) < 4))) continue;
          if (land.water !== null && z < land.water + 4) continue;
          if (!far) {
            // (it stands on the lowest ground under it)
            const low = Math.min(z, land.heightAt(x - 32, y), land.heightAt(x + 32, y), land.heightAt(x, y - 32), land.heightAt(x, y + 32));
            if (z - low > 22 || !free(x, y, 42)) continue;
            z = low;
          }
          // (now and then another of the map's kinds, so no two blocks are alike)
          const type = !own || Math.abs(b) > 0.35 ? kinds[Math.floor(((a + 1) / 2) * 997) % kinds.length] : own.type;
          out.push({ type, x, y, z: z - 2, rot: [0, 0, 90 * (Math.floor((b + 1) * 53) % 4)], scale: type.num('Scale_Factor', 1) * (1 + a * 0.08), far });
        }
  return out;
}
