// Over a land map a torpedo locks on only to what its pilot sees (public/js/game/sflandsight.js): a hill or a building
// between two craft hides each from the other, a tree does not, a base's buildings are seen from over the ground all round
// them, and a line cut for less than LOCK_GRACE keeps the lock. On every raid map of the base game or of the mod MOD (a
// Workshop ID).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { openGame } from './megfs.mjs';
import { installMegFetch } from './megfetch.mjs';
import { modDirs } from './sf-mods.mjs';

const GAME_DIR =
  process.env.SWR_GAME ||
  ['G:\\Program Files (x86)\\Steam\\steamapps\\common\\Star Wars Empire at War', '../Star Wars Empire at War'].find(p => fs.existsSync(p));
assert(GAME_DIR && fs.existsSync(GAME_DIR), 'EaW game install found (set SWR_GAME)');
const MOD = process.env.MOD || '';
installMegFetch(openGame(GAME_DIR, MOD ? modDirs(path.join(GAME_DIR, '..', '..', 'workshop', 'content', '32470'), MOD) : []));

const { coverBetween, LOCK_GRACE, LockLine } = await import('../public/js/game/sflandsight.js');

// The clock of a player's lock.
{
  let wall = false;
  const world = { time: 10, sfLand: { hitGround: () => (wall ? 0.5 : -1) } },
    a = { x: 0, y: 0, z: 0 },
    t = { x: 900, y: 0, z: 0, isFighter: true },
    L = new LockLine(),
    at = (time, cut) => ((world.time = time), (wall = cut), L.look(world, a, t));
  assert.equal(at(10, false), null, 'seen');
  assert.equal(at(10.2, true), 'cut', 'a mast goes by');
  assert.equal(at(10.4, false), null);
  assert.equal(at(10.6, true), 'cut');
  assert.equal(at(10.6 + LOCK_GRACE + 0.05, true), 'lost', 'behind a hill');
  assert.equal(at(11.6, false), null, 'and seen again');
  wall = true;
  assert.equal(L.look(world, a, { ...t }), 'lost', 'one just taken that is hidden cannot be locked on');
  assert.equal(coverBetween({ time: 0 }, a, t), false, 'nothing of it in space');
}

const { loadGameData } = await import('../public/js/gamedata.js');
await loadGameData();
const { findRaidMaps } = await import('../public/js/game/sfmodes.js');
const { layRaid } = await import('../public/js/game/sflandraid.js');
const { PLANT } = await import('../public/js/game/sflandthings.js');
const maps = await findRaidMaps();
let hills = 0,
  trees = 0,
  built = 0;
for (const file of maps) {
  const map = { objects: [], playMin: [-1, -1], playMax: [1, 1], file: 'x' };
  await layRaid(map, {
    starfighterMode: 'deep_strike',
    teamFactions: ['Empire', 'Rebel'],
    seed: 7,
    sfOptions: { attackerTeam: 0, variant: 'ground', landMap: file }
  });
  const land = map.sfLand,
    world = { time: 1, sfLand: land },
    craft = (x, y, z) => ({ x, y, z, isFighter: true }),
    hidden = (a, b) => coverBetween(world, a, b);
  let n = 0;
  for (let x = -land.halfX + 500; x < land.halfX - 500; x += 170)
    for (let y = -land.halfY + 500; y < land.halfY - 500; y += 170) {
      const a = craft(x - 450, y, land.groundAt(x - 450, y) + 40),
        b = craft(x + 450, y, land.groundAt(x + 450, y) + 40);
      if (land.heightAt(x, y) < Math.max(a.z, b.z) + 25) continue;
      assert.ok(hidden(a, b) && hidden(b, a), `${file}: a hill at ${x | 0}, ${y | 0} hides both`);
      n++;
      const up = craft(b.x, b.y, land.ceiling);
      assert.ok(!hidden(craft(a.x, a.y, land.ceiling), up), `${file}: nothing up there hides one`);
    }
  hills += n;
  for (const t of land.things.list) {
    if (!t.shape || t.wide > 120) continue;
    const r = t.wide + 25,
      z = (Math.max(t.bottom, land.heightAt(t.x, t.y)) + t.top) / 2,
      a = craft(t.x - r, t.y, z),
      b = craft(t.x + r, t.y, z);
    if (!(land.things.hit(a.x, a.y, z, b.x - 15, b.y, z) >= 0) || land.hitGround(a.x, a.y, z, b.x, b.y, z) >= 0) continue;
    const plant = PLANT.test(t.type.name);
    if (plant && land.things.hit(a.x, a.y, z, b.x, b.y, z, null, true) < 0)
      trees++, assert.ok(!hidden(a, b), `${file}: ${t.type.name} hides nobody`);
    if (!plant && land.things.hit(a.x, a.y, z, b.x - 15, b.y, z, null, true) >= 0)
      built++, assert.ok(hidden(a, b), `${file}: ${t.type.name} hides`);
  }
  // (its buildings, as far as a strike sees them)
  let blind = 0,
    all = 0;
  for (const s of land.standing)
    for (let k = 0; k < 16; k++) {
      const at = (k * Math.PI) / 8,
        x = s.x + 1200 * Math.cos(at),
        y = s.y + 1200 * Math.sin(at);
      if (Math.abs(x) > land.halfX || Math.abs(y) > land.halfY) continue;
      all++;
      if (hidden(craft(x, y, Math.max(land.floorAt(x, y) + 60, s.z + 320)), { ...s, id: 0, hitRadius: 60, hitZ: 25, hitC: 25 })) blind++;
    }
  assert.ok(blind / all < 0.2, `${file}: its buildings are seen from 1,200 out and 320 up (${blind} of ${all} not)`);
}
if (maps.length > 1) assert.ok(hills > 20 && trees > 20 && built > 20, `${hills} hills, ${trees} trees and ${built} things looked behind`);
console.log(`${maps.length} maps: ${hills} hills, ${trees} trees, ${built} things that are no plants\nsight over land ok`);
