// A Deep Strike on a ground base (public/js/game/sflandraid.js), without a page: the ground and what stands on it are
// solid everywhere and the same for everyone, craft come in from outside and are their pilot's soon after they cross the
// edge, the base's guns shoot along their barrels, and its shield keeps everything out until its generators are gone. Last,
// two joined pages: one there from early on, and one that comes in after the shield has fallen.
import { withMade } from './sf-made.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { openGame } from './megfs.mjs';

const GAME_DIR =
  process.env.SWR_GAME ||
  ['G:\\Program Files (x86)\\Steam\\steamapps\\common\\Star Wars Empire at War', '../Star Wars Empire at War'].find(p => fs.existsSync(p));
assert(GAME_DIR && fs.existsSync(GAME_DIR), 'EaW game install found (set SWR_GAME)');
const archive = openGame(GAME_DIR, []);
globalThis.fetch = async input => {
  const p = String(input);
  if (p.startsWith('api/find?q=')) {
    const re = new RegExp(decodeURIComponent(p.slice(11)), 'i');
    return new Response(JSON.stringify([...archive.index.keys()].filter(n => re.test(n))));
  }
  const key = archive.resolve(decodeURIComponent(p.replace(/^asset\//, '').split('?')[0])),
    data = key && archive.read(key);
  return new Response(data ? new Uint8Array(data) : null, { status: data ? 200 : 404 });
};
withMade();

const THREE = await import('../public/vendor/three/build/three.module.js');
const { db, loadGameData } = await import('../public/js/gamedata.js');
await loadGameData();
const { preloadModels } = await import('../public/js/model.js');
const S = await import('../public/js/game/sim.js');
const { seedSim } = await import('../public/js/game/simrandom.js');
const { StarfighterMode, FACTION_FLEETS } = await import('../public/js/game/sfmode.js');
const { SF_NET_FORMAT, findRaidMaps } = await import('../public/js/game/sfmodes.js');
const { SfNet } = await import('../public/js/game/sfnet.js');
const { isBrook, landModelOf, makeLand } = await import('../public/js/game/sfland.js');
const { cityOf } = await import('../public/js/game/sflandcity.js');
const { FRONT, STEEP, cornerAt, inBasin, bankAt, topAt } = await import('../public/js/game/sflandquay.js');
const { placesOf } = await import('../public/js/game/sflandstreets.js');
const { pavesOf } = await import('../public/js/game/sflandpave.js');
const { loadMap } = await import('../public/js/ted.js');
const { remakeOf } = await import('../public/js/game/sfremake.js');
const { landSolidOf } = await import('../public/js/game/collmesh.js');
const { patchesOf } = await import('../public/js/game/sflandshape.js');
const { fitOf, footOf } = await import('../public/js/game/sflandseat.js');
const { landModelName } = await import('../public/js/game/land.js');
const { RAID, layRaid, tendBase } = await import('../public/js/game/sflandraid.js');
const { dsPool } = await import('../public/js/game/sfdeepstrike.js');
const { landStep } = await import('../public/js/game/sflandhit.js');
const { gunReach, landWind, lockRange, weatherHides, weatherTime } = await import('../public/js/game/sfweather.js');
const { coverHit } = await import('../public/js/game/sfordnance.js');
const { pictureOf, leafOf, barkOf, detailOf, DETAILS } = await import('../public/js/game/sflandtexwork.js');
const { forWork } = await import('../public/js/game/sflandtex.js');
const { encodeDXT } = await import('../public/js/ddsmips.js');
const { decodeDXT } = await import('../public/js/ddsdecode.js');
const { GUN, tipOf } = await import('../public/js/game/sflandguns.js');
const { LandShadows, SunShadows } = await import('../public/js/game/sflandshadow.js');
const { lighting, getModelData } = await import('../public/js/model.js');

// (the ones this game has: the list has the mods' too)
const MAPS = await findRaidMaps();
assert.equal(MAPS.length, 7, 'every map of the base game, and our Hoth');

// a mod's ground picture with no smaller copies is drawn as itself, not as plain grey, whatever size it is wanted at
{
  const w = 1024,
    rgba = new Uint8Array(w * w * 4).map((_, i) => [200, 160, 40, 255][i & 3]),
    mips = [{ data: encodeDXT(rgba, w, w, 1), width: w, height: w }];
  for (const size of [512, 1024, 2048]) {
    const { mips: made, mean } = pictureOf({ mips, kind: 1, size }),
      n = Math.log2(size);
    assert.equal(made.length, n + 1, 'a copy of every size from the largest down');
    made.forEach((d, k) => assert.equal(d.length, Math.max(1, (size >> k) >> 2) ** 2 * 16));
    for (const k of [0, n]) decodeDXT(made[k], Math.max(4, size >> k), Math.max(4, size >> k), 5).slice(0, 3).forEach((v, c) => assert.ok(Math.abs(v - rgba[c]) < 9, 'in its own colour'));
    mean.forEach((v, c) => assert.ok(Math.abs(v - rgba[c]) < 9));
  }
  // DXT3, with its smaller copies or without, and under the size wanted
  const three = w => {
    const d = encodeDXT(rgba.subarray(0, w * w * 4), w, w, 5);
    for (let i = 0; i < d.length; i += 16) d.fill(255, i, i + 8);
    return { data: d, width: w, height: w };
  };
  for (const sizes of [[1024, 512, 256], [1024], [512, 256], [256, 128]]) {
    const file = forWork({ compressed: true, format: THREE.RGBA_S3TC_DXT3_Format, width: sizes[0], height: sizes[0], mipmaps: sizes.map(three) });
    assert.equal(file?.kind, 3, 'read as DXT3');
    const { mips: got } = pictureOf({ ...file, size: 512 });
    assert.equal(got.length, 10, `DXT3 at ${sizes}`);
    decodeDXT(got[0], 512, 512, 5).slice(0, 3).forEach((v, c) => assert.ok(Math.abs(v - rgba[c]) < 9, 'in its own colour'));
  }
}

// a plant keeps as much of itself in every smaller copy as it has near by, and no edge has the colour hidden beside it
{
  const w = 64,
    rgba = new Uint8Array(w * w * 4);
  for (let i = 0; i < w * w; i++) rgba.set((i % w) % 6 < 2 && ((i / w) | 0) % 5 < 3 ? [30, 120, 20, 255] : [255, 255, 255, 0], i * 4);
  const { mips } = leafOf({ mips: [{ data: rgba, width: w, height: w }], kind: 0, cut: 0.5, most: 1024 }),
    seen = mips.slice(0, 5).map(m => {
      const px = decodeDXT(m.data, m.width, m.height, 5);
      let n = 0;
      for (let i = 0; i < px.length; i += 4) {
        assert.ok(px[i] < 60, 'no white beside a leaf');
        if (px[i + 3] > 127) n++;
      }
      return n / (px.length / 4);
    });
  assert.equal(mips[0].width, 256, 'a small one is enlarged');
  for (const n of seen) assert.ok(Math.abs(n - seen[0]) < 0.12, 'as much of it in each: ' + seen);
}

// bark is found in a tree's picture by itself, with the way its grain runs, and a stem a dot wide and half clear stays whole
{
  const w = 128,
    rgba = new Uint8Array(w * w * 4);
  for (let y = 0; y < w; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (x < 30 && y < 80) rgba.fill(60 + 90 * ((x >> 1) & 1), i, i + 3), (rgba[i + 3] = 255);
      else rgba.set([40, 110, 30, x === 80 ? 115 : x > 90 && x < 100 && y % 12 < 6 ? 255 : 0], i);
    }
  const [box, ...more] = barkOf(rgba, w, w, 0.5);
  assert.equal(more.length, 0);
  assert.ok(Math.abs(box[2] - 30) < 3 && Math.abs(box[3] - 80) < 3 && box[4] === 1, 'bark: ' + box);
  const top = leafOf({ mips: [{ data: rgba, width: w, height: w }], kind: 0, cut: 0.5, most: 1024 }).mips[0],
    px = decodeDXT(top.data, top.width, top.height, 5),
    k = top.width / w;
  for (let y = 4 * k; y < top.height - 4 * k; y++) assert.ok([...Array(3 * k).keys()].some(i => px[(y * top.width + 79 * k + i) * 4 + 3] > 127), 'the stem has no gap');
}

// the ground's fine detail neither lightens nor darkens it, and is the same for every player
for (const name of DETAILS) {
  const { data } = detailOf({ name, n: 64 }),
    sum = [0, 0, 0, 0];
  data.forEach((v, i) => (sum[i & 3] += v));
  sum.forEach(v => assert.ok(Math.abs(v / 4096 - 128) < 3, name));
  assert.deepEqual(detailOf({ name, n: 64 }).data, data);
}

const STEP = 1 / 30,
  SIDES = ['Rebel', 'Empire'],
  nothing = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : nothing), apply: () => undefined });
let s0 = 5;
const rnd = () => (s0 = (s0 * 16807) % 2147483647) / 2147483647;

// The land's own way of naming a model (which a battle's thread cannot load land.js for) is land.js's.
for (const terrainType of ['TEMPERATE', 'SNOW', 'DESERT', 'URBAN', 'VOLCANIC', 'SWAMP', 'FOREST', ''])
  for (const t of db.types.values()) if (t.has?.('Land_Model_Name')) assert.equal(landModelOf(t, { terrainType }), landModelName(t, { terrainType }), t.name);

async function lay(file, seed = 7, attackerTeam = 0, more = null) {
  const map = { objects: [], playMin: [-1, -1], playMax: [1, 1], file: 'x' },
    setup = { starfighterMode: 'deep_strike', teamFactions: SIDES, seed, sfOptions: { attackerTeam, variant: 'ground', landMap: file, ...more } };
  await layRaid(map, setup);
  return { map, setup, land: map.sfLand };
}

// Every map: the same base for everyone, its targets well apart, clear of its shield and of the edges, and the ground solid.
for (const file of MAPS) {
  const { land } = await lay(file),
    { land: same } = await lay(file),
    at = l => l.standing.map(s => [s.stage, s.x, s.y, s.z]);
  assert.deepEqual(at(land), at(same), `${file}: every page puts the base in the same place`);
  for (let q = 0; q < 300; q++) {
    const x = (rnd() * 2 - 1) * land.halfX,
      y = (rnd() * 2 - 1) * land.halfY;
    assert.equal(land.heightAt(x, y), same.heightAt(x, y), `${file}: on the same ground`);
  }
  const D = land.dome;
  land.standing.forEach((a, i) => {
    for (const b of land.standing.slice(0, i)) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > (a.stage === 4 ? 180 : RAID.apart * 0.8), `${file}: its targets are apart, and its small guns`);
    assert.ok(Math.min(land.halfX - Math.abs(a.x), land.halfY - Math.abs(a.y)) > 900, `${file}: and off the edges`);
    if (a.stage < 3) assert.ok(Math.hypot(a.x - D.x, a.y - D.y) > D.r + 300, `${file}: and outside the shield`);
  });
  for (const b of land.base) assert.ok(Math.hypot(b.x - D.x, b.y - D.y) > D.r, `${file}: nor does another building stand in it`);
  // a step through the ground is stopped where it meets it, however short or long
  for (let q = 0; q < 4000; q++) {
    const x = (rnd() * 2 - 1) * (land.halfX + 4000),
      y = (rnd() * 2 - 1) * (land.halfY + 4000),
      a = rnd() * 7,
      d = rnd() * 60,
      x1 = x + Math.cos(a) * d,
      y1 = y + Math.sin(a) * d,
      z = land.surfaceAt(x, y) + 0.01 + rnd() * 10,
      z1 = land.surfaceAt(x1, y1) - 0.01 - rnd() * 10,
      t = land.hitGround(x, y, z, x1, y1, z1);
    assert.ok(t >= 0, `${file}: a step goes through the ground at ${x | 0}, ${y | 0}`);
    // (at the side of a floor, anywhere up it)
    const X = x + (x1 - x) * t,
      Y = y + (y1 - y) * t,
      side = Math.max(...[-1, 0, 1].flatMap(i => [-1, 0, 1].map(j => Math.abs(land.deckAt(X + i * 0.2, Y + j * 0.2) - land.deckAt(X, Y)))));
    assert.ok(Math.abs(z + (z1 - z) * t - land.surfaceAt(X, Y)) < 0.1 + side, `${file}: and stops on it`);
  }
}

// The raid's own buildings stand as their models have it on a floor, none over the ground or deep in it.
function seated(land, file) {
  for (const s of land.standing) {
    const k = s.type.num('Scale_Factor', 1),
      c = Math.cos(s.heading) * k,
      n = Math.sin(s.heading) * k,
      shape = landSolidOf(getModelData(s.type.str('Space_Model_Name'))),
      // (as its model has it on a floor)
      own = footOf(shape).at.reduce((m, z, i) => (i % 3 === 2 ? Math.max(m, z * k) : m), 0),
      { gap, sunk } = fitOf(land, shape, [-n, c, 0, 0, -c, -n, 0, 0, 0, 0, k, 0, s.x, s.y, s.z, 1]);
    assert.ok(gap < own + 1.5, `${file}: ${s.type.name} hangs ${gap.toFixed(1)} over the ground`);
    assert.ok(sunk < 60, `${file}: or is ${sunk.toFixed(1)} in it`);
  }
}

// Its ground has nothing to be seen as a fault from low over it: no drop or spike, no island too small to be one, no bed
// just under the water but by the shore. And all that stands on it does: nothing hangs over it. (A city's, below.)
for (const file of MAPS.filter(m => !cityOf(m)))
  for (const attackerTeam of [0, 1]) {
    const { land } = await lay(file, 7, attackerTeam),
      { axisX: X, axisY: Y, nx, ny, h, shore } = land.grid;
    if (!attackerTeam) {
      const cliffs = land.opts.cliffs || 0,
        bare = makeLand((await remakeOf(file, loadMap)) || (await loadMap(file)), { cliffs }).grid.h,
        // (a map of our own whose ground stays as it was drawn has rock faces on purpose)
        most = land.made?.exact ? 6 : Math.max(1.5, cliffs + 0.05),
        W = land.water,
        // (under a shape of ours that is ground itself, the map's own lies out of sight)
        over = land.made?.exact ? land.things.list.filter(o => o.ground && o.shape) : [];
      let peaks = 0;
      for (let j = 3; j < ny - 3; j++)
        for (let i = 3; i < nx - 3; i++) {
          const k = j * nx + i;
          if (X[i + 1] - X[i] > 50 || Y[j + 1] - Y[j] > 50) continue;
          if (over.some(o => Math.abs(X[i] - o.x) < o.wide && Math.abs(Y[j] - o.y) < o.wide)) continue;
          assert.ok(Math.abs(bare[k + 1] - bare[k]) < most * (X[i + 1] - X[i]) && Math.abs(bare[k + nx] - bare[k]) < most * (Y[j + 1] - Y[j]), `${file}: no sheer drop at ${X[i]}, ${Y[j]}`);
          if (W !== null && Math.abs(bare[k] - W) < 3) assert.ok(Math.abs(shore[k]) < 60, `${file}: no ground just at the water but by the shore, at ${X[i]}, ${Y[j]}`);
          let round = -Infinity;
          for (let a = 0; a < 16; a++) round = Math.max(round, bare[k + Math.round(3 * Math.cos((a * Math.PI) / 8)) + nx * Math.round(3 * Math.sin((a * Math.PI) / 8))]);
          if (bare[k] - round > 45) peaks++;
        }
      // (the towers of a broken glacier, of our Hoth, are such spikes on purpose: 23)
      assert.ok(peaks < (land.made?.exact ? 32 : 12), `${file}: ${peaks} lone spikes`);
      if (W !== null && !land.made) assert.match(land.source.terrain.layers[land.source.terrain.layerIndex[land.beyond.beach]].texture, /riverbed|rivrock|mud/i, `${file}: its shores are pebbles or mud`);
      if (W !== null) patchesOf(bare.map(z => z - W), X, Y, (list, area, dry) => assert.ok(area > 60000 || !dry, `${file}: an island of ${area | 0}`));
    }
    const base = new Set(land.base.map(b => b.x + ' ' + b.y)),
      // (what a map of our own holds over the ground: test-sf-land-seat.mjs has rules of its own for it)
      held = new Set((land.made?.types || []).filter(t => t.held).map(t => t.name));
    for (const t of land.things.solid) assert.ok(!land.made?.brook || !isBrook(t.file), `${file}: craft fly through ${t.type.name}`);
    for (const t of land.things.list) {
      if (!t.shape || !footOf(t.shape).at.length || held.has(t.type.name)) continue;
      // (nor what stands on ground of our own shapes, a ledge or a snow bridge: the same test measures down to those)
      if (land.made && !base.has(t.x + ' ' + t.y)) continue;
      const { gap } = fitOf(land, t.shape, t.m, land.water !== null && t.wide < 150 ? land.water - 2 : -Infinity);
      assert.ok(gap < (base.has(t.x + ' ' + t.y) ? 2.5 : 1), `${file}: ${t.type.name} hangs ${gap.toFixed(1)} over the ground at ${t.x | 0}, ${t.y | 0}`);
    }
    seated(land, file);
  }

// A city: the same buildings in the same places on every page, its blocks built up, none hanging in the air or in a street,
// and avenues a craft can fly down between them, some lined by tall ones; the city goes on past every edge.
{
  const { land } = await lay('_LAND_PLANET_MUUNILINST_01.TED'),
    { land: same } = await lay('_LAND_PLANET_MUUNILINST_01.TED'),
    { city } = land,
    built = land.things.solid.filter(t => /Tower_Block|Great_Building/.test(t.type.name)),
    line = l => l.things.list.map(t => [t.file, t.x, t.y, t.z, ...t.m]);
  assert.deepEqual(line(land), line(same), 'a city is the same on every page');
  for (const attackerTeam of [0, 1]) {
    const { land } = await lay('_LAND_PLANET_MUUNILINST_01.TED', 7, attackerTeam);
    seated(land, 'the city');
    // (its streets run under everything and it dresses its squares itself, sflandstreets.js: no floor of slabs, and no
    // sandbags or crates, as a base on open land has)
    assert.ok(!land.footings?.length && !land.stores?.length, 'a base in a city has nothing of a base on open land');
    for (const b of land.base) {
      const t = land.things.list.find(q => q.x === b.x && q.y === b.y);
      assert.ok(fitOf(land, t.shape, t.m).gap < 2.5, `the city: ${b.type.name} hangs over the ground`);
    }
  }
  // (and the dark at the feet of its buildings is laid once, by sflandstreets.js: the view gives the other nothing to shade)
  assert.match(fs.readFileSync(new URL('../public/js/game/sflandview.js', import.meta.url), 'utf8'), /shadeThings\(land, land\.city(?: \|\| land\.opts\.made)? \? \[\] : land\.things\.list/, 'a city has its foot shade once');
  assert.deepEqual(land.things.skyline.map(t => [t.file, ...t.m]), same.things.skyline.map(t => [t.file, ...t.m]), 'and so is its skyline');
  assert.ok(built.length > 8000 && land.things.skyline.length > 5000);
  // (its corners as it stands)
  const boxOf = t => {
    const b = t.shape.box,
      m = t.m,
      at = [0, 1, 2, 3].map(k => [b[k & 1 ? 3 : 0], b[k & 2 ? 4 : 1]]).map(([x, y]) => [m[0] * x + m[4] * y + m[12], m[1] * x + m[5] * y + m[13]]);
    return [0, 1].flatMap(k => [Math.min(...at.map(p => p[k])), Math.max(...at.map(p => p[k]))]);
  };
  const boxes = built.map(t => ({ t, b: boxOf(t) })),
    cell = new Map(),
    C = 300;
  for (const q of boxes)
    for (let i = Math.floor(q.b[0] / C); i <= Math.floor(q.b[1] / C); i++) for (let j = Math.floor(q.b[2] / C); j <= Math.floor(q.b[3] / C); j++) cell.set(i + ',' + j, [...(cell.get(i + ',' + j) || []), q]);
  const tops = [];
  let low = 0;
  for (const { t, b } of boxes) {
    assert.ok(city.kindAt(t.x, t.y) === 'block' || city.kindAt((b[0] + b[1]) / 2, (b[2] + b[3]) / 2) === 'block', 'a building stands in a block');
    for (const x of [b[0], b[1]]) for (const y of [b[2], b[3]]) assert.ok(city.kindAt(x + Math.sign(t.x - x) * 11, y + Math.sign(t.y - y) * 11) !== 'water', 'and not in the water');
    const over = t.bottom - land.heightAt(t.x, t.y);
    if (over < 0.5) {
      low++;
      continue;
    }
    // (on the roof of another, which is as wide at least)
    const x = (b[0] + b[1]) / 2,
      y = (b[2] + b[3]) / 2,
      on = (cell.get(Math.floor(x / C) + ',' + Math.floor(y / C)) || []).find(o => o.t !== t && o.b[0] <= x + 1 && o.b[1] >= x - 1 && o.b[2] <= y + 1 && o.b[3] >= y - 1 && o.t.bottom < t.bottom && o.t.top >= t.bottom - 1);
    assert.ok(on, `${t.file} at ${Math.round(x)}, ${Math.round(y)} hangs in the air`);
    // (nor over the slopes of the one kind whose roof is a ridge between its two halves)
    if (/Generic02/i.test(on.t.file)) {
      const [wide, deep] = [on.b[1] - on.b[0], on.b[3] - on.b[2]],
        // (turned the way it is, its half is cut along one of the two)
        k = Math.abs(on.t.m[0]) > Math.abs(on.t.m[1]) ? 2 : 0;
      assert.ok(b[k + 1] - b[k] < (k ? deep : wide) * 2 * 0.5, `${t.file} at ${Math.round(x)}, ${Math.round(y)} hangs over the slope of a roof`);
    }
  }
  for (const t of built) tops.push(t.tall);
  // The streets have pavements: each lies between a block and a street, on level ground, and what stands about is wholly on
  // one or wholly off it.
  const paves = pavesOf(land),
    dressed = placesOf(land, [], [], 'barrier', paves);
  assert.ok(paves.strips.length > 1000 && paves.corners.length > 500 && paves.squares.length > 4, 'pavements, their corners and squares');
  assert.equal(land.footings.length + land.stores.length, 0, 'no slab, sandbag or crate of open ground on its streets');
  for (const { x, a, b, line, out } of paves.strips)
    for (const t of [a + 20, b - 20]) {
      const at = d => (x ? [t, line + out * d] : [line + out * d, t]),
        where = at(0).map(Math.round);
      assert.ok(city.kindAt(...at(-6)) === 'block' && city.kindAt(...at(6)) === 'street', `the pavement at ${where} is a street's edge`);
      assert.ok(Math.abs(land.heightAt(...at(16)) - land.heightAt(...at(1))) < 0.5, `the pavement at ${where} lies flat`);
      assert.ok(paves.at(...at(9)) > 1, `the pavement at ${where} is known by its height`);
    }
  for (const [x0, y0, x1, y1] of paves.borders) for (const s of land.standing) assert.ok(s.x < x0 || s.x > x1 || s.y < y0 || s.y > y1, 'no border runs through a target');
  assert.ok(dressed.length > 1000, `things stand about in the streets (${dressed.length})`);
  for (const o of dressed.filter(o => /^(parked|lamp|tub)$/.test(o.kind) && !o.up)) {
    const r = o.kind === 'lamp' ? 2 : 7.5;
    for (const [a, b] of [[-r, -r], [r, -r], [r, r], [-r, r]]) assert.equal(paves.at(o.x + a, o.y + b), paves.at(o.x, o.y), `a ${o.kind} at ${Math.round(o.x)}, ${Math.round(o.y)} hangs over a kerb`);
  }
  tops.sort((a, b) => a - b);
  assert.ok(low > 5000 && tops[tops.length >> 1] < 140 && tops.at(-1) > 420, 'low quarters and tall ones');
  for (const t of land.things.skyline) assert.ok(Math.max(Math.abs(t.x) - land.halfX, Math.abs(t.y) - land.halfY) > 2900, 'nothing that is only seen is where anyone flies');
  // Round its water stand walls of stone, straight along their top: the ground never comes out before one, and nothing of
  // the map's own is left standing in the water.
  assert.ok(city.basins.length > 3, 'its water has walls');
  for (const b of city.basins) {
    const n = b.line.length;
    // (how high the highest of its walls is at (x, y): at a corner one stands before the next)
    const wallAt = (x, y) =>
      Math.max(
        ...b.line.map((p, k) => {
          const e = b.line[(k + 1) % n],
            l = (e[0] - p[0]) ** 2 + (e[1] - p[1]) ** 2,
            t = Math.max(0, Math.min(1, ((x - p[0]) * (e[0] - p[0]) + (y - p[1]) * (e[1] - p[1])) / l)),
            d = Math.hypot(p[0] + (e[0] - p[0]) * t - x, p[1] + (e[1] - p[1]) * t - y);
          return city.up(topAt(b.sides[k], t)) - 2.5 - Math.max(0, d - FRONT) * STEEP;
        })
      );
    b.line.forEach((p, k) => {
      const l = Math.hypot(b.line[(k + 1) % n][0] - p[0], b.line[(k + 1) % n][1] - p[1]);
      for (let i = 1; i < l / 12; i++) {
        const t = (i * 12) / l,
          top = city.up(topAt(b.sides[k], t)) - 2.5;
        for (let z = top - 8; z > land.water; z -= 12) {
          const d = FRONT + (top - z) / STEEP,
            [v, w] = [cornerAt(b, k, d), cornerAt(b, (k + 1) % n, d)],
            [x, y] = [v[0] + (w[0] - v[0]) * t, v[1] + (w[1] - v[1]) * t];
          if (Math.abs(x) < land.halfX && wallAt(x, y) < z + 1.5) assert.ok(land.heightAt(x, y) < z + 0.3, `the ground shows before the wall at ${Math.round(x)}, ${Math.round(y)}`);
        }
      }
    });
    for (const t of land.things.list) assert.ok(!(inBasin(b, t.x, t.y) && bankAt(b, t.x, t.y, true)[0] > FRONT), `${t.type.name} stands in the water`);
  }
  for (const s of land.standing) assert.ok(city.kindAt(s.x, s.y) === 'street' && city.room(s.x, s.y) > 100, 'a target has a square to itself');
  for (const [L, up] of [
    [city.across, true],
    [city.along, false]
  ])
    for (const [a, b, wide] of L) {
      if (!wide || Math.max(Math.abs(a), Math.abs(b)) > land.halfX - 300) continue;
      const mid = (a + b) / 2;
      for (const off of [-60, 0, 60])
        for (let v = -land.halfX; v < land.halfX; v += 400) {
          const p = up ? [mid + off, v, mid + off, v + 400] : [v, mid + off, v + 400, mid + off];
          if ([0, 0.5, 1].some(k => city.ownAt(p[0] + (p[2] - p[0]) * k, p[1] + (p[3] - p[1]) * k) !== 2) || land.standing.some(s => Math.hypot(s.x - p[0], s.y - p[1]) < 900)) continue;
          const z = land.surfaceAt(p[0], p[1]) + 55;
          assert.ok(land.hit(p[0], p[1], z, p[2], p[3], z) < 0, `an avenue is clear all along (${p.map(Math.round)})`);
        }
    }
  for (const [x, y] of [[-1, 0], [1, 0], [0, 1], [0, -1]]) assert.ok(built.filter(t => t.x * x > land.halfX || t.y * y > land.halfY).length > 60, 'the city goes on past its edge');
}

// One sun throws every shadow on a map, whichever way the pilot looks: a craft and a building each throw theirs along it.
for (const file of MAPS) {
  const { land } = await lay(file),
    sun = new THREE.Vector3(...land.source.environment.lights[0].dir).normalize();
  assert.ok(sun.z > 0.15, `${file}: its sun is up`);
  lighting.sunDir.value.copy(sun);
  const shadows = new SunShadows(land, { children: [] }, []),
    page = { setRenderTarget() {}, clear() {}, render() {} },
    camera = new THREE.PerspectiveCamera(60, 1.6, 1, 20000),
    uv = (p, out) => out.copy(p).applyMatrix4(lighting.shadowMatrix.value),
    p = new THREE.Vector3(),
    q = new THREE.Vector3(),
    dots = [];
  for (let k = 0; k < 24; k++) {
    camera.position.set(k * 3.7, k * 1.3, land.surfaceAt(0, 0) + 80);
    camera.lookAt(camera.position.x + Math.cos(k * 0.26) * 100, camera.position.y + Math.sin(k * 0.26) * 100, camera.position.z - 10);
    shadows.draw({ camera }, { units: [] }, page);
    for (const [x, y, up] of [
      [40, 60, 300], // (a craft)
      [-90, 30, 45] // (a building's roof)
    ]) {
      uv(p.set(x, y, land.surfaceAt(x, y) + up), p);
      uv(q.set(x, y, land.surfaceAt(x, y) + up).addScaledVector(sun, -up / sun.z), q);
      assert.ok(Math.hypot(p.x - q.x, p.y - q.y) < 1e-6 && q.z > p.z, `${file}: a shadow falls straight away from the sun`);
    }
    // (and the map's dots stay where they are on the ground as the view turns, so no edge crawls)
    uv(p.set(40, 60, 100), p);
    dots.push(p.x * shadows.size, p.y * shadows.size);
  }
  for (let k = 2; k < dots.length; k++) assert.ok(Math.abs(Math.sin(Math.PI * (dots[k] - dots[k % 2]))) < 0.02, `${file}: the shadows keep still as the view turns`);
  const flat = new LandShadows(land, sun);
  assert.ok(Math.abs(flat.dx + sun.x / sun.z) < 1e-6 && Math.abs(flat.dy + sun.y / sun.z) < 1e-6, `${file}: and so do the plain ones, with shadows turned off`);
}

// ---- a battle

const names = new Set(),
  seen = new Set();
for (const k of ['REBEL', 'EMPIRE']) {
  const f = FACTION_FLEETS[k];
  for (const key of [...f.aiFighters, ...f.aiBombers, ...f.roster.map(r => r.key)]) if (db.type(key)) S.modelsForType(db.type(key), null, names, seen);
}
await preloadModels([...names].filter(Boolean));

function world(map, options, human = -1) {
  const w = new S.World({ scene: new THREE.Scene(), fx: nothing, audio: nothing, map });
  Object.assign(w, { modelOpts: { headless: true }, artReady: () => true, fotgAI: true, onEvent() {} });
  SIDES.forEach((f, i) => w.addPlayer(new S.Player(i, w.addTeam(new S.Team(i, f)), { human: i === human, credits: 0, color: new THREE.Color(1), name: 'P' + i })));
  w.starfighterMode = new StarfighterMode(w, 'deep_strike', { ...options });
  return w;
}
const start = (map, options, human) => {
  S.resetEntityIds();
  seedSim(11);
  const w = world(map, options, human);
  w.starfighterMode.init();
  w.starfighterMode.beginLiveBattle();
  return w;
};

const craftOf = w => w.units.find(u => u.isFighter);
const { map, setup, land } = await lay('_MP_LAND_DANTOOINE.TED'),
  H = start(map, setup.sfOptions),
  mode = H.starfighterMode,
  D = land.dome,
  base = [...mode.teamState.values()].find(s => s.ground),
  centre = base.ground[3][0];
assert.equal(mode.variant, 'ground');
assert.equal(mode.tickets, 45, 'the attackers have the pool set for a ground base');
for (const atk of ['REBELLION', 'EMPIRE', 'ZANN'])
  for (const def of ['REBELLION', 'EMPIRE', 'ZANN']) if (atk !== def) assert.equal(dsPool('ground', { fleet: { identity: atk } }, { fleet: { identity: def } }), 45, 'the same for every two sides');
assert.equal(RAID.tickets, 45, 'and for every game');
assert.deepEqual(RAID.pools, { 1886416517: { any: 65 } }, "but Humanity's Retaliation: no other game has a number of its own");
assert.equal(centre.maxHealth, RAID.stages[3].hull * (RAID.tough.base.REBELLION?.any ?? 1), 'the base is as tough as it is set to be for them');
assert.equal(mode.phaseTimer, RAID.time[1], 'and the first stage its own clock');
// The small guns: about the generators and the command center, never a target or marked, and there to be destroyed from
// the start. And a strike's torpedoes sometimes come down beside their target, the more the easier the battle.
{
  const small = base.ground[4];
  assert.equal(small.length, 9);
  for (const u of small) {
    assert.ok(Math.min(...[...base.ground[2], centre].map(b => Math.hypot(b.x - u.x, b.y - u.y))) < 900, 'a small gun is by what it guards');
    assert.ok(!mode.deepStrikeShips().includes(u) && mode.closedTarget(u) && !(u.sfHullFloor > 0) && u.gunPose !== null, 'no target, but it can be destroyed');
  }
  assert.ok(mode.groundMarks(true).every(m => small.every(u => u.x !== m.x)), 'and it has no mark');
  assert.ok(Math.abs(mode.deepStrikeHitScale(craftOf(H), small[0]) / mode.deepStrikeHitScale(craftOf(H), base.ground[1][0]) - RAID.stages[4].guns) < 1e-9, 'its shots do less');
  const t = base.ground[1][0],
    share = level => {
      const was = H.players.map(p => p.difficulty);
      let n = 0;
      for (const p of H.players) p.difficulty = level;
      for (let k = 0; k < 4000; k++) {
        const way = mode.strikeWide({ player: H.players[0], squad: null, sfLoad: 1 }, t, t.x - 900, t.y, t.z + 300);
        if (!way) continue;
        n++;
        const l = Math.hypot(way.x + (-900), way.y);
        assert.ok(l > t.hitRadius && Math.abs(land.heightAt(t.x - 900 + way.x, t.y + way.y) - (t.z + 300 + way.z)) < 1e-6, 'into the ground beside it');
      }
      H.players.forEach((p, i) => (p.difficulty = was[i]));
      return n / 4000;
    };
  for (const [level, k] of [['easy', 0.25], ['medium', 0.05], ['hard', 0]]) assert.ok(Math.abs(share(level) - k) < 0.025, `${level}: ${share(level)} go wide`);
}
{
  // (a strike comes in nearer than its squadrons do, and still from the ground raid's own places)
  const atk = [...mode.teamState.values()].find(s => s.attacking);
  for (let k = 0; k < 20; k++) {
    const p = mode.rules.strikePoint(mode, atk);
    assert.ok(Math.max(Math.abs(p.x) / land.halfX, Math.abs(p.y) / land.halfY) > 0.99, 'a strike starts at the edge');
    assert.ok(Math.min(...base.ground[1].map(u => Math.hypot(u.x - p.x, u.y - p.y))) <= RAID.strikeFrom + 520, 'within reach of its target');
  }
}

// Craft come in from outside the edge, and are let go soon after they cross it, clear of everything.
{
  const all = new Map(),
    inside = u => Math.abs(u.x) <= land.halfX && Math.abs(u.y) <= land.halfY;
  while (H.time < 60) {
    H.update(STEP);
    for (const u of H.units) {
      if (!u.isFighter || u.dead) continue;
      if (!all.has(u)) all.set(u, { out: !inside(u) && !!u.hyper });
      const a = all.get(u);
      if (a.edge === undefined && inside(u)) a.edge = H.time;
      if (a.free === undefined && !u.hyper) {
        a.free = H.time;
        assert.ok(u.z > land.surfaceAt(u.x, u.y) + 15, 'they are let go above the ground');
        assert.ok(Math.hypot(u.x - D.x, u.y - D.y, u.z - D.z) > D.r + 200, 'and nowhere near the shield');
      }
    }
  }
  const done = [...all.values()].filter(a => a.free !== undefined);
  assert.ok(done.length >= 20, `craft came in (${done.length})`);
  assert.ok(done.every(a => a.out), 'every one from outside the battle');
  assert.ok(done.every(a => a.free - a.edge >= 0 && a.free - a.edge < 2.6), 'and was its pilot\'s within a moment of crossing its edge');
}

// The guns: every shot leaves a barrel's tip the way the barrel points, at a craft the gun can see.
{
  const { launch } = H,
    tip = { x: 0, y: 0, z: 0 };
  let shots = 0;
  H.launch = function (proj, u, t, hp, x, y, z, ...rest) {
    const n = H.projectiles.length,
      ok = launch.call(this, proj, u, t, hp, x, y, z, ...rest),
      G = u.gunPose;
    if (u.sfGround !== 1 || H.projectiles.length === n) return ok;
    shots++;
    const p = H.projectiles.at(-1),
      yaw = u.heading + G.yaw,
      along = (p.vx * Math.cos(yaw) * Math.cos(G.pitch) + p.vy * Math.sin(yaw) * Math.cos(G.pitch) + p.vz * Math.sin(G.pitch)) / Math.hypot(p.vx, p.vy, p.vz);
    assert.ok(along > Math.cos(GUN.cross + 0.01), 'a gun shoots along its barrels');
    assert.ok(G.parts.tips.some((_, k) => (tipOf(u, G, G.yaw, G.pitch, k, tip), Math.hypot(tip.x - x, tip.y - y, tip.z - z) < 0.01)), 'from their tips');
    assert.ok(land.hit(x, y, z, t.x, t.y, t.z) < 0 || H.time - G.seen <= GUN.lost, 'and not through a hill');
    return ok;
  };
  while (H.time < 130 && shots < 60) H.update(STEP);
  H.launch = launch;
  assert.ok(shots >= 20, `the guns fired (${shots})`);
}

// The shield: nothing hurts the command center, shots stop at it, and any craft that flies into it is lost.
const craft = () => H.units.find(u => u.isFighter && !u.dead && !u.hyper && !u.sfEventBomber);
function flyAt(from, to) {
  const u = craft(),
    l = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]),
    v = 160;
  Object.assign(u, { x: from[0], y: from[1], z: from[2], speed: v, heading: Math.atan2(to[1] - from[1], to[0] - from[0]), pitch: Math.asin((to[2] - from[2]) / l), roll: 0, spawnProtectUntil: 0, health: u.maxHealth, shield: u.maxShield });
  for (let k = 0; k * v * STEP < l && !u.dead; k++) {
    u.l1x = u.x;
    u.l1y = u.y;
    u.l1z = u.z;
    u.x += ((to[0] - from[0]) / l) * v * STEP;
    u.y += ((to[1] - from[1]) / l) * v * STEP;
    u.z += ((to[2] - from[2]) / l) * v * STEP;
    landStep(H, u);
  }
  return u;
}
const hurt = () => {
  const was = centre.health,
    from = craft();
  H.damage(centre, 500, { from, damageType: 'Damage_Default' });
  H.damage(centre, 500, { from: null, damageType: 'Damage_Default' });
  return was - centre.health;
};
const top = D.z + D.r;
assert.ok(D.up && D.left === 2);
assert.equal(hurt(), 0, 'nothing hurts the command center under its shield');
for (let q = 0; q < 500; q++) {
  const a = rnd() * 7,
    e = 0.05 + rnd() * 1.4,
    way = [Math.cos(a) * Math.cos(e), Math.sin(a) * Math.cos(e), Math.sin(e)],
    p = k => way.map((v, i) => [D.x, D.y, D.z][i] + v * D.r * k),
    t = coverHit(H, ...p(1.02), ...p(0.98));
  assert.ok(t >= 0, 'a shot stops at the shield');
}
assert.ok(flyAt([D.x - 500, D.y, D.z + 150], [D.x + 500, D.y, D.z + 150]).dead, 'a craft that flies into it is lost');
assert.ok(flyAt([D.x, D.y, top + 300], [D.x, D.y, top - 60]).dead, 'from above too');
assert.ok(flyAt([D.x + 20, D.y + D.r * 0.8, D.z + 100], [D.x + 600, D.y + D.r * 0.8 + 400, D.z + 200]).dead, 'and from inside, on its way out');
{
  // (one inside it is not lost for being there)
  const u = craft();
  Object.assign(u, { x: D.x, y: D.y, z: D.z + D.r * 0.75, l1x: D.x, l1y: D.y, l1z: D.z + D.r * 0.75, heading: 0, pitch: 0, roll: 0, speed: 0 });
  landStep(H, u);
  assert.ok(!u.dead, 'one inside it is not lost for being there');
  u.x = land.halfX - 900;
  u.z = land.floorAt(u.x, u.y) + 300;
}

// ---- joined pages, over a link with nothing lost

class Link {
  constructor(id) {
    this.queue = [];
    this.id = id;
  }
  session(role) {
    const link = this,
      on = { message: [], bytes: [], join: [], leave: [], closed: [] };
    return (this[role] = {
      id: role === 'host' ? 0 : this.id,
      on: (ev, fn) => (on[ev].push(fn), () => {}),
      emit: (ev, ...a) => on[ev].forEach(f => f(...a)),
      send: (peer, msg) => link.queue.push([role, JSON.stringify(msg)]),
      sendFast: (peer, msg) => link.queue.push([role, JSON.stringify(msg)]),
      sendBytes: (peer, bytes) => link.queue.push([role, bytes.slice().buffer]),
      admit() {},
      kick() {},
      askPassword() {},
      linkMode: () => 'direct'
    });
  }
  pump() {
    for (const [role, m] of this.queue.splice(0)) {
      const to = role === 'host' ? this.client : this.host,
        from = role === 'host' ? 0 : this.id;
      if (typeof m === 'string') to.emit('message', from, JSON.parse(m));
      else to.emit('bytes', from, m);
    }
  }
}
async function join(id, w = H, sent = setup) {
  const link = new Link(id),
    host = new SfNet({ world: w, setup: { starfighterMode: 'deep_strike', players: [], sfOptions: sent.sfOptions }, message() {} }, { role: 'host', session: link.session('host'), now: () => w.time * 1000 });
  host.start();
  // (its set-up is the host's, as it comes over the network)
  const { sfOptions: got } = JSON.parse(JSON.stringify(sent)),
    { map: own } = await lay('_MP_LAND_DANTOOINE.TED', 7, 0, got),
    C = world(own, got),
    net = new SfNet({ world: C, setup: { starfighterMode: 'deep_strike', sfOptions: got }, ui: {}, renderer: { camera: { position: { x: 0, y: 0, z: 600 } } }, message() {} }, { role: 'client', session: link.session('client'), now: () => w.time * 1000 });
  host.peerOf(id, 'Joiner');
  link.client.send(0, { k: 'hello', name: 'Joiner', fmt: SF_NET_FORMAT });
  link.client.send(0, { k: 'sf-side', team: 0 });
  link.pump();
  net.start();
  link.pump();
  return { C, net, host, link, land: own.sfLand };
}
const run = (pages, secs, w = H) => {
  for (let k = 0; k < secs / STEP; k++) {
    w.update(STEP);
    for (const p of pages) {
      p.link.pump();
      p.link.pump();
      p.C.update(STEP);
      // (which the page's view of the land does as it draws: sflanddress.js)
      tendBase(p.C);
    }
  }
};
const early = await join(1);
run([early], 6);
assert.deepEqual(early.land.standing.map(s => !!s.unit && !s.gone), land.standing.map(s => !s.gone), 'a joined page has the base as it is');
assert.ok(early.land.dome.up, 'and its shield');
const follows = () => early.land.standing.every(s => (s.stage !== 1 && s.stage !== 4) || !s.unit || s.gone || (s.unit.sfGunAt || 0) === (land.standing.find(o => o.x === s.x && o.y === s.y).unit.sfGunAt || 0));
// (word of a gun's new target is a moment on its way)
for (let k = 0; k < 30 && !follows(); k++) run([early], STEP);
assert.ok(follows(), 'and knows what its guns follow');

// the generators go: the shield weakens, then falls, on every page
H.kill(base.ground[2][0], null);
run([early], 1);
assert.ok(D.up && D.left === 1 && early.land.dome.up && early.land.dome.left === 1, 'one generator gone weakens it, on every page');
assert.equal(hurt(), 0, 'and it still covers the command center');
H.kill(base.ground[2][1], null);
run([early], 1);
assert.ok(!D.up && !early.land.dome.up, 'the last one gone brings it down, on every page');
const late = await join(2);
run([early, late], 3);
assert.ok(!late.land.dome.up, 'a page that joins after that has no shield either');
centre.sfHullFloor = 0;
assert.ok(hurt() > 0, 'and the command center can be hurt');
assert.ok(!flyAt([D.x - 320, D.y, top - 25], [D.x + 320, D.y, top - 25]).dead, 'and craft fly through where it was');

// ---- in the rain: one that joins early and one that joins late have the host's weather, wind and limits of sight
{
  const { map, setup, land } = await lay('_MP_LAND_DANTOOINE.TED', 22, 0, { dsWeather: 'rain' }),
    w = start(map, setup.sfOptions),
    soon = await join(3, w, setup),
    same = (p, name) => {
      assert.equal(land.weather.kind, 'rain');
      assert.deepEqual(p.land.weather, land.weather, `${name}: the weather and its limits`);
      const off = weatherTime(p.C) - weatherTime(w);
      assert.ok(Math.abs(off) < 0.5, `${name}: its weather is ${off.toFixed(2)} s off the host's`);
      const [a, b] = [landWind(p.land, weatherTime(p.C)), landWind(land, weatherTime(w))];
      assert.deepEqual([a.x, a.y], [b.x, b.y], `${name}: the wind's way`);
      assert.ok(Math.abs(a.speed - b.speed) < 4, `${name}: how fast it blows, ${a.speed} for ${b.speed}`);
      assert.deepEqual([lockRange(p.C, 1000), gunReach(p.C, 1000)], [lockRange(w, 1000), gunReach(w, 1000)], `${name}: torpedoes and guns`);
      for (const x of [land.weather.sight - 5, land.weather.sight + 5]) {
        const b = { isFighter: true, x, y: 0, z: 0 };
        assert.equal(weatherHides(p.C, { x: 0, y: 0, z: 0 }, b), weatherHides(w, { x: 0, y: 0, z: 0 }, b), `${name}: how far one sees`);
      }
    };
  run([soon], 3, w);
  same(soon, 'an early page');
  run([soon], 20, w);
  const after = await join(4, w, setup);
  run([soon, after], 3, w);
  same(soon, 'the early page later on');
  same(after, 'a late page');
}

console.log(`ground raid ok: ${MAPS.length} maps, their ground, targets and edges; arrivals, guns, shield, and two joined pages`);
process.exit(0);
