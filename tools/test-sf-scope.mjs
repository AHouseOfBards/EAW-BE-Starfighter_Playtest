// The scope's land (sfmapwork.js, sfmapland.js): what stands on the ground is part of it but for a high bridge, an outline goes
// round what is as high as asked, rising ground is told on a low map as on a high one, and a city's levels go by height.
import assert from 'node:assert/strict';

globalThis.Path2D = class {
  moveTo() {}
  lineTo() {}
  arcTo() {}
  closePath() {}
};
const { mapOf, outlines, stood } = await import('../public/js/game/sfmapwork.js');
const { MapLand, jobOf } = await import('../public/js/game/sfmapland.js');

const N = 41,
  ground = f => ({ nx: N, ny: N, x0: 0, y0: 0, cell: 24, top: Float32Array.from({ length: N * N }, (_, o) => f(o % N, Math.floor(o / N))), wood: new Float32Array(N * N), canopy: -Infinity }),
  at = (g, x, y) => g.top[y * N + x],
  // a flat roof 10 cells wide round the middle of its own space
  roof = Float32Array.from([-120, -120, 0, 120, -120, 0, 120, 120, 0, -120, -120, 0, 120, 120, 0, -120, 120, 0]),
  put = z => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 480, 480, z, 1];

let g = ground(() => 0);
stood(g, [roof], [[0, put(90)]]);
assert.deepEqual([at(g, 20, 20), at(g, 24, 16), at(g, 30, 20)], [90, 90, 0], 'a house is as high as its roof, and only where it is');
g = ground(() => 0);
stood(g, [roof], [[0, put(160)], [0, put(150)]]);
assert.equal(at(g, 20, 20), 0, 'a bridge high over the ground is flown under');

const lines = outlines(g, ground((x, y) => (x > 9 && x < 21 && y > 9 && y < 21 ? 100 : 0)).top, 50);
assert.equal(lines.length, 1);
assert(lines[0].length < 14 && lines[0].every(([x, y]) => x > 200 && x < 510 && y > 200 && y < 510), 'one line round the hill, of few corners');

const hill = tall => mapOf({ ...ground((x, y) => tall * Math.max(0, 1 - Math.hypot(x - 20, y - 20) / 14)), city: false, shapes: [], stands: [] });
for (const tall of [150, 800]) {
  const { rise, slices } = hill(tall);
  assert(rise[0][1].length && rise[1][1].length && rise[1][0] > rise[0][0], `a hill ${tall} high is told by two heights`);
  assert(slices.every(l => l.length < 3) && !slices.at(-1).length, 'nothing is higher than the highest');
}

const land = { outX: 480, outY: 480, surfaceAt: () => 0, city: true, things: { list: [], solid: [] }, opts: { decks: [{ p: [[0, 440, -300], [480, 440, -300]], w: 60 }], ways: [{ p: [[0, 480], [480, 480]], z: [-700, -700], h: 200, w: 150, wide: true }, { p: [[0, 0], [480, 0]], z: [-300, -300], h: 90, w: 60 }] } },
  { job, shapes } = jobOf(land),
  map = new MapLand(land, mapOf({ ...job, shapes })),
  level = (z, y = 300) => map.level(100, y, z);
assert.deepEqual([level(500), level(-200), level(-600), level(-900), level(-260, 0), level(-350, 440)], ['ROOFTOPS', 'STREETS', 'UNDERCITY', 'DEEP LEVEL', 'TUNNEL', 'UNDERCITY']);
assert(map.slice(9999) && map.slice(-9999), 'any height has an outline');
console.log('scope ok');
