// What a pilot is told a part of a ship is (sfsystems.js systemName): for every hardpoint of the base game and of each
// supported mod that is installed, one of the plain names in starfighter-names.md, never a name out of the game's data.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { openGame } from './megfs.mjs';
import { modDirs, hasMod, REMAKES } from './sf-mods.mjs';
import { installMegFetch } from './megfetch.mjs';

const GAME_DIR =
  process.env.SWR_GAME || ['G:\\Program Files (x86)\\Steam\\steamapps\\common\\Star Wars Empire at War', '../Star Wars Empire at War'].find(p => fs.existsSync(p));
if (!GAME_DIR || !fs.existsSync(GAME_DIR)) {
  console.log('skipped: no game here');
  process.exit(0);
}
const WORKSHOP = process.env.SWR_WORKSHOP || path.join(GAME_DIR, '..', '..', 'workshop', 'content', '32470');

const GAME = process.argv[2];
if (!GAME) {
  // (one process per game: the game data is loaded once per process)
  const { execFileSync } = await import('node:child_process');
  const { fileURLToPath } = await import('node:url');
  const { SF_SOURCES } = await import('../public/js/game/sffactions.js');
  const ids = [...new Set([...Object.keys(SF_SOURCES), ...REMAKES])].filter(id => /^\d+$/.test(id) && hasMod(WORKSHOP, id));
  for (const id of ['base', ...ids]) execFileSync(process.execPath, [fileURLToPath(import.meta.url), id], { stdio: 'inherit' });
  console.log(`target names: ok (${['base', ...ids].join(', ')})`);
  process.exit(0);
}

installMegFetch(openGame(GAME_DIR, GAME === 'base' ? [] : modDirs(WORKSHOP, GAME)));
const { db, loadGameData } = await import('../public/js/gamedata.js');
await loadGameData();
const { systemName } = await import('../public/js/game/sfsystems.js');
const guide = fs.readFileSync(new URL('../starfighter-names.md', import.meta.url), 'utf8');

const said = new Map();
for (const type of db.types.values())
  for (const part of type.list?.('HardPoints') || []) {
    const def = db.hardpoint(part);
    if (!def) continue;
    const name = systemName({ kind: def.str('Type').toUpperCase(), def, proj: db.type(def.str('Fire_Projectile_Type')) });
    said.set(name, (said.get(name) || 0) + 1);
    assert(new RegExp(`\\b${name}\\b`).test(guide), `${GAME}: ${part} of ${type.name} is told as "${name}", which is in the naming guide`);
  }
assert(said.size > 3, `${GAME}: parts of ships were found`);
console.log(`${GAME}: ${[...said].sort((a, b) => b[1] - a[1]).map(([n, c]) => `${n} ${c}`).join(', ')}`);
