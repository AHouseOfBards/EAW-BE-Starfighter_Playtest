// How every craft of the Starfighter modes breaks up when it is destroyed (sfcraftdeath.js), in the base game and each
// supported mod that is installed. `node tools/test-sf-deaths.mjs <mod id>` runs one; LIST=1 also tells what each burns like.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { openGame } from './megfs.mjs';
import { modDirs, hasMod, REMAKES } from './sf-mods.mjs';
import { installMegFetch } from './megfetch.mjs';

const GAME_DIR =
  process.env.SWR_GAME ||
  ['G:\\Program Files (x86)\\Steam\\steamapps\\common\\Star Wars Empire at War', 'D:\\SteamLibrary\\steamapps\\common\\Star Wars Empire at War'].find(p =>
    fs.existsSync(p)
  );
assert(GAME_DIR && fs.existsSync(GAME_DIR), 'EaW game install found');
const WORKSHOP = process.env.SWR_WORKSHOP || path.join(GAME_DIR, '..', '..', 'workshop', 'content', '32470');
const FOTR = '1976399102',
  RAW = '1129810972',
  TR = '1125571106',
  EAWR = '1770851727',
  CWH = '2794270450',
  EAWR35 = '2894927178',
  EAWR50 = '3689306867',
  BFC = '2712013423',
  AOTR = '1397421866',
  HR = '1886416517',
  AOL = '1463042552';

const GAME = process.argv[2];
if (!GAME) {
  // one process per game: its data is loaded once per process
  const { execFileSync } = await import('node:child_process');
  const { fileURLToPath } = await import('node:url');
  const have = ['base', ...[FOTR, RAW, TR, EAWR, BFC, AOTR, HR, AOL, ...REMAKES].filter(id => hasMod(WORKSHOP, id))];
  for (const id of have) execFileSync(process.execPath, [fileURLToPath(import.meta.url), id], { stdio: 'inherit' });
  console.log(`sf deaths: ok (${have.join(', ')})`);
  process.exit(0);
}

const archive = openGame(GAME_DIR, GAME === 'base' ? [] : modDirs(WORKSHOP, GAME));
installMegFetch(archive);
const THREE = await import('../public/vendor/three/build/three.module.js');
const { db, loadGameData } = await import('../public/js/gamedata.js');
await loadGameData();
const { loadMap } = await import('../public/js/ted.js');
const { preloadModels, getModelData, buildModel } = await import('../public/js/model.js');
const { dynamicName } = await import('../public/js/game/dynamicmap.js');
const S = await import('../public/js/game/sim.js');
const { seedSim } = await import('../public/js/game/simrandom.js');
const { StarfighterMode } = await import('../public/js/game/sfmode.js');
const F = await import('../public/js/game/sffactions.js');

const { CraftDeaths, deathKind, deathBomber } = await import('../public/js/game/sfcraftdeath.js');

assert.equal(F.sfSource(), GAME, 'the game is the one asked for');
const factions = GAME === 'base' ? ['Rebel', 'Empire', 'Underworld'] : Object.keys(F.SF_SOURCES[GAME].factions);
const fleets = factions.map(F.fleetForFaction);
const keys = new Set(fleets.flatMap(f => [...f.roster.map(r => r.key), ...f.aiFighters, ...f.aiBombers]));
const names = new Set(),
  seen = new Set();
for (const k of keys) S.modelsForType(db.type(k), null, names, seen);
await preloadModels([...names].filter(Boolean));

const nothing = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : nothing), apply: () => undefined });
S.resetEntityIds();
seedSim(5);
const w = new S.World({ scene: new THREE.Scene(), fx: nothing, audio: nothing, map: await loadMap(dynamicName('large', 7)) });
Object.assign(w, { modelOpts: { headless: true }, artReady: () => true, fotgAI: true, onEvent() {} });
factions
  .slice(0, 2)
  .forEach((f, i) => w.addPlayer(new S.Player(i, w.addTeam(new S.Team(i, f)), { human: false, credits: 0, color: new THREE.Color(1), difficulty: 'medium', name: 'P' + i })));
const mode = (w.starfighterMode = new StarfighterMode(w, 'bf2_fleet_battle'));
mode.init();

const craft = new Map();
for (const k of keys) {
  const q = w.spawn(db.type(k), w.players[0], 0, 0, 0);
  for (const u of q.fighters || [q]) craft.set(u.type.name, u);
}

// (what the pieces' charred insides are painted on: only their shapes count here)
const blank = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'data' ? new Uint8ClampedArray(4 * 1024 * 1024) : blank), set: () => true, apply: () => blank });
globalThis.document ||= { createElement: () => ({ width: 1, height: 1, getContext: () => blank }) };
// Each breaks into two to five pieces of its own hull, none of them empty, far off or larger than it was.
const kinds = {};
for (const [name, u] of craft) {
  const deaths = new CraftDeaths(new THREE.Scene()),
    data = u.rawModel || getModelData(u.type.str('Space_Model_Name')),
    holder = () => {
      const inst = buildModel(data, {}),
        h = new THREE.Group();
      for (const [part, mesh] of inst.meshByName) if (/BLAST|SHADOW|COLLISION|^SHIELD/i.test(part)) mesh.visible = false;
      h.scale.setScalar(u.scale);
      h.add(inst.root);
      return h;
    };
  holder.at = { position: new THREE.Vector3(100, 200, 300), quaternion: new THREE.Quaternion() };
  const kind = deathKind(name, u.type.str('Space_Model_Name')),
    d = deaths.start(100, 200, 300, [50, 0, 0], u.visualRadius || 14, { kind, pieces: { key: name, holder } }),
    b = u.model.box,
    size = b.getSize(new THREE.Vector3()).length() * u.scale;
  (kinds[kind + (deathBomber(u.type) ? ' with torpedoes' : '')] ||= []).push(name);
  assert(d.parts?.length >= 2 && d.parts.length <= 5, `${name} breaks into ${d.parts?.length || 0} pieces`);
  for (const p of d.parts) {
    const c = p.group.position;
    assert([c.x, c.y, c.z, p.r, ...p.v].every(Number.isFinite), `${name}: its pieces are in a place`);
    assert(p.r > 0 && p.r < size * 0.75, `${name}: a piece ${p.r.toFixed(1)} from middle to end, of a craft ${size.toFixed(1)} across`);
    assert(Math.hypot(c.x - 100, c.y - 200, c.z - 300) < size, `${name}: a piece starts where the craft was`);
  }
  deaths.clear();
}
if (process.env.LIST) for (const k in kinds) console.log(`  ${k}: ${kinds[k].join(', ')}`);
console.log(`sf deaths ${GAME}: ok (${craft.size} craft)`);
process.exit(0);
