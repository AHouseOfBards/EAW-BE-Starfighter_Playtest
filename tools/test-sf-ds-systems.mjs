// Deep Strike's phase two can be finished against every Flagship and Starbase a side can defend, in the base game and
// each supported mod that is installed: each of its key systems is destroyed in turn by hits aimed at it, and phase
// three starts once the last is gone. `node tools/test-sf-ds-systems.mjs <mod id>` runs one mod.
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
  TR = '1125571106',
  EAWR = '1770851727',
  BFC = '2712013423',
  AOTR = '1397421866',
  HR = '1886416517',
  AOL = '1463042552',
  RAW = '1129810972';

const GAME = process.argv[2];
if (!GAME) {
  // one process per game: its data is loaded once per process
  const { execFileSync } = await import('node:child_process');
  const { fileURLToPath } = await import('node:url');
  const have = ['base', ...[FOTR, TR, EAWR, BFC, AOTR, HR, AOL, RAW, ...REMAKES].filter(id => hasMod(WORKSHOP, id))];
  for (const id of have) execFileSync(process.execPath, [fileURLToPath(import.meta.url), id], { stdio: 'inherit' });
  console.log(`sf deep strike systems: ok (${have.join(', ')})`);
  process.exit(0);
}

const archive = openGame(GAME_DIR, GAME === 'base' ? [] : modDirs(WORKSHOP, GAME));
installMegFetch(archive);
const THREE = await import('../public/vendor/three/build/three.module.js');
const { db, loadGameData } = await import('../public/js/gamedata.js');
await loadGameData();
const { loadMap } = await import('../public/js/ted.js');
const { preloadModels } = await import('../public/js/model.js');
const { dynamicName } = await import('../public/js/game/dynamicmap.js');
const S = await import('../public/js/game/sim.js');
const { seedSim } = await import('../public/js/game/simrandom.js');
const { StarfighterMode } = await import('../public/js/game/sfmode.js');
const F = await import('../public/js/game/sffactions.js');
const { fitEngines, systemName } = await import('../public/js/game/sfsystems.js');

assert.equal(F.sfSource(), GAME, 'the game is the one asked for');
const factions = GAME === 'base' ? ['Rebel', 'Empire', 'Underworld'] : Object.keys(F.SF_SOURCES[GAME].factions);
const fleets = factions.map(F.fleetForFaction);
const entry = e => (Array.isArray(e) ? e[0] : e);

const names = new Set(),
  seen = new Set();
for (const f of fleets) for (const slot of ['capital', 'station', 'cruiser', 'frigate', 'escortFrigate', 'carrier', 'corvette']) for (const e of f.ships[slot] || []) S.modelsForType(db.type(entry(e)), null, names, seen);
await preloadModels([...names].filter(Boolean));

const nothing = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : nothing), apply: () => undefined });
const map = await loadMap(dynamicName('large', 7));

// A Deep Strike of `atk` on `def`, whose target is the ship `key`.
function raid(atk, def, variant, key) {
  S.resetEntityIds();
  seedSim(5);
  const w = new S.World({ scene: new THREE.Scene(), fx: nothing, audio: nothing, map });
  Object.assign(w, { modelOpts: { headless: true }, artReady: () => true, fotgAI: true, onEvent() {} });
  [atk, def].forEach((f, i) => w.addPlayer(new S.Player(i, w.addTeam(new S.Team(i, f)), { human: false, credits: 0, color: new THREE.Color(1), difficulty: 'medium', name: 'P' + i })));
  const sf = (w.starfighterMode = new StarfighterMode(w, 'deep_strike', { attackerTeam: 0, variant })),
    pick = sf.pickFor;
  sf.pickFor = (st, slot, ...more) => (slot === variant && !st.attacking && st.index === 1 ? key : pick.call(sf, st, slot, ...more));
  sf.init();
  return { w, sf, ...sf.deepStrikeSides() };
}

const wrong = [],
  places = [];
let ships = 0;
for (const f of fleets)
  for (const variant of ['capital', 'station'])
    for (const key of new Set((f.ships[variant] || []).map(entry))) {
      const def = factions[fleets.indexOf(f)],
        { w, sf, atk, def: d } = raid(factions.find(x => x !== def), def, variant, key),
        t = d.target,
        at = `${GAME} ${f.identity}: ${key}`;
      assert.equal(t?.type.name, key, `${at} is the target`);
      ships++;
      sf.advancePhase(atk, d);
      const all = t.sfSystems;
      if (all.length < 2) wrong.push(`${at} has ${all.length} key systems`);
      // (each of Halo's UNSC Flagships has engines and a MAC to lose, and a joined page counts its parts as the host does)
      const said = all.map(systemName);
      if (f.identity === 'UNSC' && variant === 'capital') for (const part of ['ENGINES', 'MAC']) if (!said.includes(part)) wrong.push(`${at} has no ${part} to lose, only ${said.join(', ')}`);
      if (F.SF_SOURCES[GAME]?.raidEngines?.[key]) {
        const seen = w.spawn(db.type(key), w.players[1], 0, 0);
        fitEngines(seen);
        if (seen.hardpoints.map(h => h.def.name).join() !== t.hardpoints.map(h => h.def.name).join()) wrong.push(`${at}: a joined page has other parts than the host`);
      }
      places.push(`${key}: ${all.map(h => ((p => `${h.def?.name} ${[p.x - t.x, p.y - t.y, p.z - t.z].map(Math.round).join(',')}`)(h.worldPos({ x: 0, y: 0, z: 0 })))).join(' | ')}`);
      all.forEach((h, i) => {
        const name = `${at}: system ${i + 1} of ${all.length}, ${h.def?.name || h.kind}`;
        if (h.route !== h) wrong.push(`${name}, passes its hits to ${h.route ? 'another part' : 'none'}`);
        for (let n = 0; n < 20 && h.alive; n++) w.damage(t, 1e5, { hp: h, shields: false, attacker: atk.owner });
        if (h.alive) wrong.push(`${name}, can't be destroyed`);
      });
      sf.updateDeepStrike(1 / 30);
      if (sf.dsPhase !== 3) wrong.push(`${at}: phase two never ends (${sf.stageCount()?.lost} of ${sf.stageCount()?.total})`);
    }
assert.deepEqual(wrong, [], wrong.join('\n'));
if (process.env.PLACES) for (const l of places) console.log(l);
console.log(`sf deep strike systems, ${GAME}: ok (${ships} targets)`);
process.exit(0);
