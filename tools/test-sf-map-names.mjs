// What maps are called in Starfighter Command (public/js/game/sfmapnames.js): in Humanity's Retaliation no space map a pilot
// can choose has a Star Wars name, on its card, in lists or on the loading screen, while the strategy game's list keeps the
// game's names. Every name of ours is there once and belongs to a map. Skipped without the mod.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { openGame } from './megfs.mjs';
import { installMegFetch } from './megfetch.mjs';

const GAME_DIR =
    process.env.SWR_GAME ||
    ['G:\\Program Files (x86)\\Steam\\steamapps\\common\\Star Wars Empire at War', '../Star Wars Empire at War'].find(p => fs.existsSync(p)),
  HR = '1886416517',
  MOD = path.join(process.env.SWR_WORKSHOP || path.join(GAME_DIR || '.', '..', '..', 'workshop', 'content', '32470'), HR);
if (!GAME_DIR || !fs.existsSync(MOD)) {
  console.log("skipped: no Humanity's Retaliation here");
  process.exit(0);
}
installMegFetch(openGame(GAME_DIR, [MOD]));
const { db, loadGameData } = await import('../public/js/gamedata.js');
await loadGameData();
const { mapHeader, mapTitle, skirmishMaps } = await import('../public/js/ted.js');
const { SPACE_NAMES, sfMapName } = await import('../public/js/game/sfmapnames.js');
const { sfBriefing } = await import('../public/js/game/sfbriefing.js');

const found = await skirmishMaps(),
  space = [...found.space, ...found.custom.space],
  ours = SPACE_NAMES[HR],
  // (Earth and Reach are Halo's own)
  worlds = new Set(space.map(m => mapHeader(m).planet).filter(p => p && !['Earth', 'Reach'].includes(p)).flatMap(p => [p, db.t(db.type(p)?.str('Text_ID') || '')]).filter(Boolean).map(w => w.replace(/_/g, ' ').toUpperCase())),
  foreign = text => [...worlds].find(w => text.toUpperCase().includes(w));
assert.ok(space.length > 20 && worlds.has('HOTH'));
for (const m of space) {
  const name = sfMapName(m);
  assert.equal(name, ours[m.toUpperCase()], `${m} has a name of ours`);
  assert.ok(!foreign(name), `${m}: ${name}`);
  for (const starfighterMode of ['bf2_fleet_battle', 'flash_action', 'free_flight', 'deep_strike']) {
    const { title, text } = sfBriefing({ starfighterMode, mapFile: m, teamFactions: ['Rebel', 'Empire'] }, db.t(db.type(mapHeader(m).planet)?.str('Text_ID')), mapTitle(m));
    assert.ok(title.includes(name) && !foreign(title + text), `${m}: ${title}: ${text}`);
  }
}
assert.equal(new Set(Object.values(ours)).size, Object.keys(ours).length, 'no two alike');
for (const m of Object.keys(ours)) assert.ok(space.some(s => s.toUpperCase() === m), `${m} is a map of the mod's`);
assert.equal(mapTitle('_MP_SPACE_HOTH.TED'), 'Hoth Conflict', "the strategy game's own list");
console.log(`ok: ${space.length} space maps by names of ours`);
