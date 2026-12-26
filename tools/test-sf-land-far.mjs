// The trees far off past the edges of the land maps Deep Strike's Ground Base is fought on stand on the ground that is drawn
// under them: no part of a tree's foot hangs over it by more than a small part of the tree, none is buried whole, and there
// are as many trees as the land was sown with. Near things are test-sf-land-seat.mjs's business. One game a run:
// `node tools/test-sf-land-far.mjs [Workshop ID]`, the base game without one. Skipped where the mod isn't there.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { openGame } from './megfs.mjs';
import { installMegFetch } from './megfetch.mjs';
import { withMade } from './sf-made.mjs';
import { hangsBy, standsOn } from './sf-stands.mjs';
import { modDirs } from './sf-mods.mjs';

const GAME_DIR = [process.env.SWR_GAME, 'G:\\Program Files (x86)\\Steam\\steamapps\\common\\Star Wars Empire at War', '../Star Wars Empire at War'].find(p => p && fs.existsSync(p)),
  id = process.argv[2] && process.argv[2] !== 'base' ? process.argv[2] : null,
  WORKSHOP = process.env.SWR_WORKSHOP || path.join(GAME_DIR || '.', '..', '..', 'workshop', 'content', '32470');
assert(GAME_DIR, 'EaW game install found (set SWR_GAME)');
if (id && !fs.existsSync(path.join(WORKSHOP, id))) {
  console.log(`skipped: no mod ${id} here`);
  process.exit(0);
}
installMegFetch(openGame(GAME_DIR, id ? modDirs(WORKSHOP, id) : []));
withMade();

const { loadGameData } = await import('../public/js/gamedata.js');
await loadGameData();
const { getModelData } = await import('../public/js/model.js');
const { findRaidMaps } = await import('../public/js/game/sfmodes.js');
const { landSolidOf } = await import('../public/js/game/collmesh.js');
const { footOf } = await import('../public/js/game/sflandseat.js');
const { layRaid } = await import('../public/js/game/sflandraid.js');

// (what a foot may hang over the ground: this part of the tree's height, or for a stump, this much)
const PART = 0.05,
  LEAST = 1;

// The height of the ground's mesh at (x, y), from its corners and by its two triangles a square as sflandview.js groundMesh
// draws them: (0, 1, 3) and (0, 3, 2). Worked out here apart from the land's own heightAt.
function drawn({ axisX, axisY, nx, h }) {
  const gap = (A, v) => {
    let lo = 0,
      hi = A.length - 1;
    while (hi - lo > 1) {
      const m = (lo + hi) >> 1;
      if (A[m] <= v) lo = m;
      else hi = m;
    }
    return lo;
  };
  return (x, y) => {
    const i = gap(axisX, x),
      j = gap(axisY, y),
      u = (x - axisX[i]) / (axisX[i + 1] - axisX[i]),
      v = (y - axisY[j]) / (axisY[j + 1] - axisY[j]),
      [a, b, c, d] = [h[j * nx + i], h[j * nx + i + 1], h[(j + 1) * nx + i], h[(j + 1) * nx + i + 1]];
    return u >= v ? a * (1 - u) + b * (u - v) + d * v : a * (1 - v) + c * (v - u) + d * u;
  };
}

const maps = await findRaidMaps();
if (!maps.length) {
  console.log('skipped: it has no raid maps');
  process.exit(0);
}
let bad = 0;
for (const file of maps) {
  const map = { objects: [], playMin: [-1, -1], playMax: [1, 1], file: 'x' };
  await layRaid(map, { starfighterMode: 'deep_strike', teamFactions: ['Rebel', 'Empire'], seed: 7, sfOptions: { attackerTeam: 0, variant: 'ground', landMap: file } });
  const land = map.sfLand,
    ground = drawn(land.grid),
    s = { n: 0, hang: 0, buried: 0, part: 0, most: 0, who: '' };
  for (const t of land.things.skyline) t.shape ||= landSolidOf(getModelData(t.file));
  // (in a city one building stands on another. This far off no one sees a slit between two of them, however wide)
  const stands = land.city ? standsOn(land.things.skyline) : null;
  for (const t of land.things.skyline) {
    const shape = t.shape,
      foot = shape && footOf(shape),
      m = t.m;
    if (!foot?.at.length) continue;
    let gap = -Infinity;
    for (let i = 0; i < foot.at.length; i += 3) {
      const [x, y, z] = foot.at.subarray(i, i + 3);
      gap = Math.max(gap, m[2] * x + m[6] * y + m[10] * z + m[14] - ground(m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13]));
    }
    const tall = foot.tall * t.scale;
    if (stands && gap > LEAST) gap = hangsBy(t, ground, stands(t), 40).gap;
    s.n++;
    if (gap > Math.max(LEAST, PART * tall)) s.hang++;
    if (gap / tall > s.part && gap > LEAST) [s.part, s.who] = [gap / tall, `${t.type.name} at ${t.x | 0}, ${t.y | 0}`];
    s.most = Math.max(s.most, gap);
    // (its top, over the ground at its middle)
    if (m[14] + tall < ground(t.x, t.y)) s.buried++;
  }
  console.log(`${file}: ${s.n} far off, ${s.hang} hang, at most ${s.most.toFixed(1)} units${s.who ? ` (${(s.part * 100).toFixed(0)}% of its height: ${s.who})` : ''}, ${s.buried} buried`);
  if (s.hang || s.buried > s.n * 0.01) bad++;
}
assert.equal(bad, 0, `${bad} of ${maps.length} maps have trees that hang over the far ground or are buried in it`);
console.log('ok');
process.exit(0);
