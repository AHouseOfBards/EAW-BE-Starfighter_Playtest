// The grass, flowers and bushes sown over the land maps Deep Strike's Ground Base is fought on are drawn with their feet on the
// ground, also where it slopes: each card of a clump by itself, as the shader puts it (sflandtufts.js VERT), and each bush
// or fern. Trees and what is solid are test-sf-land-seat.mjs's and test-sf-land-far.mjs's business. One game a run:
// `node tools/test-sf-land-sown.mjs [Workshop ID]`, the base game without one. Skipped where the mod isn't there.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { openGame } from './megfs.mjs';
import { installMegFetch } from './megfetch.mjs';
import { withMade } from './sf-made.mjs';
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
const { findRaidMaps } = await import('../public/js/game/sfmodes.js');
const { layRaid } = await import('../public/js/game/sflandraid.js');
const { propsOf } = await import('../public/js/game/sflandview.js');
const { undergrowth } = await import('../public/js/game/sflandunder.js');

// (a foot this far over the ground is in the air, in units: blades are some ten tall. On a cliff's edge a few are: no more
// than this part of them all)
const AIR = 2.5,
  DEEP = 2.5,
  FEW = 0.02;

const maps = await findRaidMaps();
if (!maps.length) {
  console.log('skipped: it has no raid maps');
  process.exit(0);
}
let bad = 0;
for (const file of maps) {
  const map = { objects: [], playMin: [-1, -1], playMax: [1, 1], file: 'x' };
  await layRaid(map, { starfighterMode: 'deep_strike', teamFactions: ['Rebel', 'Empire'], seed: 7, sfOptions: { attackerTeam: 0, variant: 'ground', landMap: file } });
  if (map.sfLand.city || map.sfLand.opts.city) continue; // (nothing grows wild in a city)
  const land = map.sfLand,
    // (their pictures are of no matter here)
    leaves = { picture: m => m, of: m => m, look: m => m, brook: m => m, crown: m => m },
    under = Object.assign(() => [0.4, 0.4, 0.3, 1], { darkest: () => 0.35, plain: () => [0.4, 0.4, 0.3, 1] }),
    s = { cards: 0, air: 0, most: 0, steep: 0, low: 0, over: 0, bare: 0, deep: 0 };
  for (const more of [false, true]) {
    const things = more ? (land.made ? [] : undergrowth(land)) : land.things.list,
      group = await propsOf(land, leaves, under, things, 1600, 0, more);
    for (const t of group.userData.tiles)
      for (const o of t.meshes) {
        const { leaf, position, slope, bend } = o.geometry.attributes;
        if (!leaf || leaf.itemSize !== 3) continue;
        if (!slope || !o.geometry.attributes.seen) s.bare++;
        for (let i = 0; i < o.count; i++) {
          const m = o.instanceMatrix.array.subarray(i * 16, i * 16 + 16);
          const [X, Y] = [m[12], m[13]],
            hill = Math.hypot(land.heightAt(X + 20, Y) - land.heightAt(X - 20, Y), land.heightAt(X, Y + 20) - land.heightAt(X, Y - 20)) / 40 > 0.2;
          for (let k = 0; k < position.count; k += 4) {
            const [x, y, z] = [position.getX(k), position.getY(k), position.getZ(k)],
              dx = m[0] * x + m[4] * y + m[8] * z,
              dy = m[1] * x + m[5] * y + m[9] * z,
              foot = m[14] + m[2] * x + m[6] * y + m[10] * z + (slope ? slope.getX(i) * dx + slope.getY(i) * dy : 0) + (bend ? bend.getX(i) * dx * dx + bend.getY(i) * dy * dy + bend.getZ(i) * dx * dy + bend.getW(i) : 0),
              gap = foot - 0.9 * Math.hypot(m[0], m[1], m[2]) - land.heightAt(m[12] + dx, m[13] + dy);
            s.cards++;
            if (hill) s.steep++;
            if (gap > AIR) s.air++;
            if (gap < -DEEP) s.deep++;
            s.most = Math.max(s.most, gap);
          }
        }
      }
    // (bushes and ferns, each from its own place)
    for (const t of group.userData.tiles)
      if (t.plant && !t.tree && /fern|bush/i.test(t.file))
        for (const at of t.at) {
          s.low++;
          if (at.elements[14] - land.heightAt(at.elements[12], at.elements[13]) > 0.5) s.over++;
        }
  }
  const air = s.cards ? s.air / s.cards : 0,
    over = s.low ? s.over / s.low : 0;
  console.log(`${file}: ${s.cards} cards of grass and flowers, ${s.steep} on slopes, ${s.air} in the air (${(air * 100).toFixed(2)}%, the highest ${s.most.toFixed(1)}), ${s.deep} buried (${((100 * s.deep) / Math.max(1, s.cards)).toFixed(2)}%); ${s.low} bushes and ferns, ${s.over} over the ground${s.bare ? `; ${s.bare} lots of cards know nothing of the slope they are on` : ''}`);
  if (air > FEW || over > FEW || s.bare) bad++;
}
assert.equal(bad, 0, `${bad} of ${maps.length} maps have grass or bushes in the air`);
console.log('ok');
process.exit(0);
