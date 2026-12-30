// The things that stand on a made map (sfremake.js) are the same in every game: they take nothing from the props of the mod
// that is played. In one mod every tree once let five birds go, and the page ran out of memory; in another, whose first prop
// belongs to its story, none of them would have been a thing at all. The pictures its ground and water name are there too. Every supported mod that is installed is looked at:
//   node tools/test-sf-made-kinds.mjs
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { openGame } from './megfs.mjs';
import { installMegFetch } from './megfetch.mjs';
import { hasMod, modDirs } from './sf-mods.mjs';
import { withMade } from './sf-made.mjs';

const ME = fileURLToPath(import.meta.url),
  GAME = process.env.SWR_GAME || path.join(path.dirname(ME), '..', '..', 'Star Wars Empire at War'),
  WORKSHOP = process.env.SWR_WORKSHOP || path.join(GAME, '..', '..', 'workshop', 'content', '32470'),
  OURS = new Set(['land_model_name', 'land_terrain_model_mapping', 'scale_factor', 'sf_still', 'behavior', 'landbehavior', 'is_marker']),
  MAPS = { ENDOR: '_MP_LAND_ENDOR.TED' };

// (a game's data is read once a process)
if (process.argv[2] === '--one') {
  const id = process.argv[3];
  installMegFetch(openGame(GAME, id === 'base' ? [] : modDirs(WORKSHOP, id)));
  withMade();
  const { db, loadGameData } = await import('../public/js/gamedata.js');
  await loadGameData();
  const { layRaid } = await import('../public/js/game/sflandraid.js'),
    { loadDDS } = await import('../public/js/dds.js'),
    { isAmbient } = await import('../public/js/game/landlife.js'),
    out = {};
  for (const [beta, file] of Object.entries(MAPS)) {
    const map = { objects: [], playMin: [-1, -1], playMax: [1, 1], file: 'x' };
    await layRaid(map, {
      starfighterMode: 'free_flight',
      teamFactions: ['Rebel', 'Empire'],
      seed: 7,
      sfOptions: { attackerTeam: 0, variant: 'ground', landMap: file, beta }
    });
    const { objects, things, made, source } = map.sfLand,
      kinds = made.types.map(t => db.type(t.name));
    // (a picture that is not there is black: with no waves in it a lake shows what it mirrors slanted, and in streaks)
    const { water, clouds, layers } = source.terrain,
      named = [
        ...new Set([...(water?.on ? water.textures : []), clouds?.texture, ...layers.flatMap(l => [l.texture, l.bump])].filter(Boolean))
      ],
      gone = [];
    for (const n of named)
      await loadDDS(/\.\w+$/.test(n) ? n : n + '.tga').then(
        d => d?.width || gone.push(n),
        () => gone.push(n)
      );
    out[beta] = {
      gone,
      things: things.list.length,
      more: kinds.filter(t => t.parent || [...t.props.keys()].some(k => !OURS.has(k))).map(t => t.name),
      life: objects.filter(o => isAmbient(o.type) || o.type.has('Spawned_Indigenous_Units_Type')).length
    };
  }
  console.log('RESULT ' + JSON.stringify(out));
  process.exit(0);
}

const { SF_SOURCES } = await import('../public/js/game/sffactions.js'),
  ids = ['base', ...Object.keys(SF_SOURCES).filter(id => /^\d+$/.test(id) && hasMod(WORKSHOP, id))];
let bad = 0,
  first = null;
for (const id of ids) {
  const run = spawnSync(process.execPath, [ME, '--one', id], { encoding: 'utf8', env: process.env, maxBuffer: 1 << 26 }),
    line = /^RESULT (.*)$/m.exec(run.stdout || '');
  if (!line) {
    bad++;
    console.log(`FAILED ${id}: ${(run.stderr || run.stdout || 'no answer').trim().split('\n').slice(-6).join(' ')}`);
    continue;
  }
  const said = JSON.parse(line[1]);
  first ||= said;
  for (const [map, { things, more, life, gone }] of Object.entries(said)) {
    const faults = [];
    if (more.length) faults.push(`${more.length} kinds have fields that are not ours (${more.slice(0, 3).join(', ')})`);
    if (gone.length) faults.push(`its ground or water names pictures that are not there: ${gone.join(', ')}`);
    if (life) faults.push(`${life} things let animals go`);
    if (things !== first[map].things || !things) faults.push(`${things} things, and ${first[map].things} in the base game`);
    if (faults.length) bad++;
    console.log(`${faults.length ? 'FAILED' : 'ok'} ${id} ${map}: ${faults.join('; ') || things + ' things'}`);
  }
}
process.exit(bad ? 1 : 0);
