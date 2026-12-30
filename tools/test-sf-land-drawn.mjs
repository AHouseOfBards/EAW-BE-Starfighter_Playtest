// What is solid on the land maps of Deep Strike's Ground Base is drawn, and what is drawn like something solid is: a craft
// hits nothing its pilot cannot see, and flies through nothing that looks as if it would stop it. One game a run:
// `node tools/test-sf-land-drawn.mjs [Workshop ID]`, the base game without one. Skipped where the mod isn't there.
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
const { getModelData } = await import('../public/js/model.js');
const { findRaidMaps } = await import('../public/js/game/sfmodes.js');
const { layRaid } = await import('../public/js/game/sflandraid.js');
const { landSolidOf } = await import('../public/js/game/collmesh.js');
const { isDrawn } = await import('../public/js/game/sflandthings.js');
const { undergrowth } = await import('../public/js/game/sflandunder.js');

// (taller than this, what is only to be seen would look solid; a bush is 16)
const TALL = 24;
// Whether model `file` has anything to draw (sflandview.js partsOf).
const shows = new Map();
const hasParts = file => {
  if (!shows.has(file)) shows.set(file, !!getModelData(file)?.meshes?.some(m => !m.hidden && !/COLLISION|SHADOW|STEALTH/i.test(m.name || '') && m.subs.some(s => s.geometry?.indices?.length && !/shadowvolume|collision/i.test(s.material?.shader || ''))));
  return shows.get(file);
};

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
    drawn = new Set(land.things.list),
    unseen = new Map(),
    ghosts = new Map(),
    add = (to, t) => to.set(t.type.name, (to.get(t.type.name) || 0) + 1);
  // (as if every one of them were in flower, and all the map lay in snow)
  for (const t of land.things.solid) if (!hasParts(t.file) || (drawn.has(t) && !t.moves && !(await isDrawn(t, async () => true, () => true)))) add(unseen, t);
  let tallest = 0;
  // (a map of our own has all of it as its own things: sflandview.js)
  const grown = land.made ? [] : undergrowth(land);
  for (const t of grown) {
    const top = (landSolidOf(getModelData(t.file))?.box[5] ?? Infinity) * t.scale;
    tallest = Math.max(tallest, top);
    if (top > TALL || drawn.has(t)) add(ghosts, t);
  }
  const names = m => [...m].map(([k, n]) => `${n} ${k}`).join(', ');
  console.log(`${file}: ${land.things.solid.length} solid, ${[...unseen.values()].reduce((a, b) => a + b, 0)} of them not drawn${unseen.size ? ` (${names(unseen)})` : ''}; ${grown.length} only to be seen (the tallest ${tallest.toFixed(0)}), ${[...ghosts.values()].reduce((a, b) => a + b, 0)} of those as tall as something solid${ghosts.size ? ` (${names(ghosts)})` : ''}`);
  if (unseen.size || ghosts.size) bad++;
}
assert.equal(bad, 0, `${bad} of ${maps.length} maps have solid things that are not drawn, or things drawn like solid ones that are not`);
console.log('ok');
process.exit(0);
