// Scale in the Starfighter modes, in the base game and each supported mod that is installed: every starfighter and
// fleet ship is at its real size, and a Fleet Battle's command ships come only to a map they fit, dwarf their own
// fleet, crowd nobody out and never move. `node tools/test-sf-scale.mjs <mod id>` runs one mod.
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
  console.log(`sf scale: ok (${have.join(', ')})`);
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
const { sfRoleBall } = await import('../public/js/game/sfdefs.js');
const F = await import('../public/js/game/sffactions.js');
const { UNITS_PER_METRE, sfShipScale } = await import('../public/js/game/sfshipscale.js');

assert.equal(F.sfSource(), GAME, 'the game is the one asked for');
const factions = GAME === 'base' ? ['Rebel', 'Empire', 'Underworld'] : Object.keys(F.SF_SOURCES[GAME].factions);
const fleets = factions.map(F.fleetForFaction);
const entry = e => (Array.isArray(e) ? e[0] : e);

// What the page loads before a Fleet Battle is every ship that could be rolled in it, not only the first of each slot.
const names = new Set(),
  seen = new Set();
for (const f of fleets) {
  const types = F.fleetTypes(f, { command: true });
  for (const slot of F.SF_SLOTS) if (slot !== 'command' || f.command) for (const e of f.ships[slot]) assert(types.includes(entry(e)), `${f.identity}: ${entry(e)} is loaded`);
  if (f.command) assert(!F.fleetTypes(f).some(k => f.ships.command.some(e => entry(e) === k)), 'command ships are loaded for a Fleet Battle only');
  for (const k of types) S.modelsForType(db.type(k), null, names, seen);
}
await preloadModels([...names].filter(Boolean));

const nothing = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : nothing), apply: () => undefined });
function battle(map, facs, seed = 5, options = {}) {
  S.resetEntityIds();
  seedSim(seed);
  const w = new S.World({ scene: new THREE.Scene(), fx: nothing, audio: nothing, map });
  Object.assign(w, { modelOpts: { headless: true }, artReady: () => true, fotgAI: true, onEvent() {} });
  facs.forEach((f, i) => w.addPlayer(new S.Player(i, w.addTeam(new S.Team(i, f)), { human: false, credits: 0, color: new THREE.Color(1), difficulty: 'medium', name: 'P' + i })));
  const sf = (w.starfighterMode = new StarfighterMode(w, 'bf2_fleet_battle', { moreShips: true, ...options }));
  sf.init();
  return { w, sf, sides: [...sf.teamState.values()] };
}
const maps = {};
for (const size of ['large', 'huge', 'massive']) maps[size] = await loadMap(dynamicName(size, 7));

// 1. Starfighters. (Humanity's Retaliation's C709 Longsword is a 64 m interceptor, 74 m across its wings.)
const BIG_CRAFT = new Set(['unsc_longsword.alo']);
const metres = new Map();
{
  const { w } = battle(maps.large, factions.slice(0, 2));
  const size = (u, axis) => (u.model.box.max[axis] - u.model.box.min[axis]) * u.scale;
  for (const f of fleets)
    for (const key of new Set([...f.roster.map(r => r.key), ...f.aiFighters, ...f.aiBombers])) {
      const q = w.spawn(db.type(key), w.players[0], 0, 0, 0);
      for (const u of q.fighters || [q]) {
        const name = u.type.name,
          longest = Math.max(size(u, 'x'), size(u, 'y'), size(u, 'z'));
        assert(u.isFighter && longest > 5 * UNITS_PER_METRE && longest < (BIG_CRAFT.has(u.type.str('Space_Model_Name').toLowerCase()) ? 80 : 60) * UNITS_PER_METRE, `${name} is ${(longest / UNITS_PER_METRE).toFixed(1)} m`);
        // the same rule for how near a shot must pass, for every craft
        assert(u.collBall >= 14 && u.collBall <= Math.max(26, longest * 0.55 + 1e-6), `${name}: hit within ${u.collBall.toFixed(1)}`);
        // (a mod's craft takes the sphere of the base craft of its role, which still takes in its whole hull)
        if (sfRoleBall(u.type)) assert(u.collBall >= longest * 0.5 - 1e-6, `${name}: hit anywhere on its hull`);
        else assert(u.collBall >= Math.min(26, longest) - 1e-6, `${name}: hit anywhere near its hull`);
        assert(u.craftSize > 0.3 && u.craftSize < (BIG_CRAFT.has(u.type.str('Space_Model_Name').toLowerCase()) ? 6 : 5));
        metres.set(u.type.str('Space_Model_Name').toLowerCase(), ['x', 'y', 'z'].map(a => size(u, a) / UNITS_PER_METRE));
      }
    }
  // Craft with published sizes are within a few per cent of them, whichever game they are in.
  const known = {
    'rv_xwing.alo': [1, 13.1],
    'rv_awing.alo': [1, 6.9],
    'bwing.alo': [2, 16.9],
    'rv_bwing.alo': [GAME === AOL ? 2 : 0, 16.9],
    'rv_ywing.alo': [1, 23.4],
    'ev_tiefighter.alo': [2, 8.99],
    'tie_fighter.alo': [2, 8.99],
    'ev_slave1_space.alo': [2, 21.5],
    'nv_virago.alo': [2, 21],
    'arc-170_starfighter.alo': [1, 12.71],
    'rv_eta2.alo': [1, 5.47],
    'rev_arc170.alo': [1, 12.71],
    'rev_eta2_anakin.alo': [1, 5.47],
    'rev_vwing.alo': [1, 7.9],
    'rev_btlb_ywing.alo': [1, 23.4],
    'sev_vulture.alo': [1, 6.96],
    'v-wing_starfighter.alo': [1, 7.9],
    'nv_vwing.alo': [1, 7.9],
    'btl-b_y-wing.alo': [1, 23.4],
    'naboo_n1_starfighter.alo': [1, 11],
    'rebel_x_wing.alo': [1, 13.1],
    'rebel_a_wing.alo': [1, 6.9],
    'rebel_b_wing.alo': [2, 16.9],
    'rebel_y_wing.alo': [1, 23.4],
    'empire_tie_fighter.alo': [2, 8.8],
    'neutral_republic_arc-170.alo': [1, 12.71],
    'neutral_republic_v-wing.alo': [1, 7.9],
    'rv_x_wing.alo': [1, 13.1],
    'ga_awing.alo': [1, 6.9],
    'rv_y_wing.alo': [1, 23.4],
    'ev_tie_interceptor_e.alo': [1, 9.2],
    'bs_slave1_space.alo': [2, 21.5],
    'rv_xwing_rogue_squad_ver02.alo': [1, 13.1],
    'rvo_y_wing.alo': [1, 23.4],
    'rv_mfalconx.alo': [1, 34.75],
    'unsc_sabre.alo': [1, 24.6],
    'unsc_broad.alo': [1, 20.2],
    'unsc_longsword.alo': [1, 64.1],
    'covn_seraph_2.alo': [1, 23.9],
    'covn_banshee.alo': [1, 10.9],
    'covn_cerastes.alo': [1, 32] // listed 41 m; drawn smaller on purpose (sfshipscale.js)
  };
  let found = 0;
  for (const [m, [axis, want]] of Object.entries(known)) {
    if (!metres.has(m)) continue;
    found++;
    const is = metres.get(m)[axis];
    assert(Math.abs(is - want) < want * 0.03, `${m} is ${is.toFixed(1)} m, for ${want}`);
  }
  assert(found >= 4, `${found} craft with published sizes`);
}

// 2. Fleet ships: each has a real length, and a command ship dwarfs its own fleet's battle line.
const { sf: ruler } = battle(maps.massive, factions.slice(0, 2));
const area = k => {
  const h = ruler.hullOf(k);
  assert(h, `${k} has a hull`);
  return h.hx * h.hy;
};
for (const f of fleets) {
  for (const k of F.fleetTypes(f, { command: true })) {
    const t = db.type(k);
    if (t.list('Squadron_Units').length || !F.SF_SLOTS.some(s => f.ships[s].some(e => entry(e) === k))) continue;
    assert(sfShipScale(null, t, { min: { y: -50 }, max: { y: 50 } }) > 0, `${f.identity}: ${k} has a real length`);
    // (a ship with no engine behaviour counts as scenery, and shots fly through scenery: it can never be hit)
    if (F.SF_SLOTS.some(s => s !== 'station' && f.ships[s].some(e => entry(e) === k)))
      assert(['FIGHTER_LOCOMOTOR', 'SIMPLE_SPACE_LOCOMOTOR', 'STARSHIP_LOCOMOTOR'].some(b => t.behaviors().has(b)), `${f.identity}: ${k} can move, and so be hit`);
  }
  if (!f.command) continue;
  const line = Math.max(...f.ships.capital.map(e => area(entry(e))));
  for (const e of f.ships.command) assert(area(entry(e)) > line * 2.5, `${entry(e)} dwarfs the ${f.identity} battle line (${(area(entry(e)) / line).toFixed(1)} times)`);
}
if (GAME !== FOTR && GAME !== RAW && GAME !== HR) {
  const exec = ruler.hullOf(GAME === 'base' || GAME === BFC ? 'Executor_Super_Star_Destroyer' : GAME === AOTR ? 'E_Executor_Star_Destroyer' : GAME === AOL ? 'Executor_GALACTIC_EMPIRE' : 'Executor_Star_Dreadnought').hx * 2,
    isd = ruler.hullOf(GAME === TR ? 'Skirmish_Imperial_I_Star_Destroyer' : GAME === BFC ? 'Star_Destroyer_I' : GAME === AOTR ? 'E_Imperial_Star_Destroyer_1' : GAME === AOL ? 'ISD_I_STANDARD_TIE_LOADOUT_GALACTIC_EMPIRE' : 'Star_Destroyer').hx * 2,
    xwing = (metres.get('rv_xwing.alo') || metres.get('rebel_x_wing.alo') || metres.get('rv_x_wing.alo') || metres.get('rv_xwing_rogue_squad_ver02.alo'))[1] * UNITS_PER_METRE;
  assert(Math.abs(isd / xwing - 125) < 8, `a Star Destroyer is ${(isd / xwing).toFixed(0)} X-wings long`);
  assert(Math.abs(exec / xwing - 1418) < 60, `an Executor is ${(exec / xwing).toFixed(0)} X-wings long`);
}

// 3. Command ships, for every pairing on every size of map.
const seenOn = { large: new Set(), huge: new Set(), massive: new Set() };
for (const [size, map] of Object.entries(maps))
  for (let i = 0; i < factions.length; i++)
    for (let j = i; j < factions.length; j++) {
      const { w, sides } = battle(map, [factions[i], factions[j]], 11 + i * 10 + j);
      const what = `${size}, ${factions[i]} and ${factions[j]}`;
      const lanes = sides.flatMap(st => st.lanes);
      const cmd = lanes.filter(l => l.cls === 'command');
      assert.equal(lanes.length - cmd.length, 120, `${what}: every other ship has a course`);
      if (i === j || !fleets[i].command || !fleets[j].command) assert.equal(cmd.length, 0, `${what}: no command ships`);
      if (!cmd.length) continue;
      assert.equal(new Set(cmd.map(l => l.st)).size, 2, `${what}: one a side`);
      assert.equal(cmd.length, 2);
      for (const l of cmd) {
        const h = l.slots[0].hull,
          c = Math.abs(Math.cos(l.angle)),
          s = Math.abs(Math.sin(l.angle));
        seenOn[size].add(l.slots[0].type);
        assert(l.x - h.hx * c - h.hy * s > w.min.x + 500 && l.x + h.hx * c + h.hy * s < w.max.x - 500, `${what}: ${l.slots[0].type} fits across`);
        assert(l.y - h.hx * s - h.hy * c > w.min.y + 500 && l.y + h.hx * s + h.hy * c < w.max.y - 500, `${what}: ${l.slots[0].type} fits along`);
        assert.equal(l.travel, 0);
      }
      const [a, b] = cmd.sort((p, q) => p.st.index - q.st.index);
      assert(Math.abs(a.z + a.z0 - b.z - b.z0) < 1 && a.y === b.y, `${what}: level with and across from each other`);
      assert(Math.abs(Math.cos(a.angle - b.angle) + 1) < 1e-9 && Math.abs(Math.cos(a.angle)) < 1e-9, `${what}: broadside on`);
      assert(b.x - b.half - (a.x + a.half) > 900, `${what}: each on its own side, with a clear gap between them`);
      const rest = lanes.filter(l => l.cls !== 'command').map(l => l.z + l.z0),
        mid = a.z + a.z0;
      // (at least half the other lanes above the command ships: with a dreadnought or two the heights spread wider)
      assert(mid < -2000 && rest.filter(z => z > mid).length > rest.length * 0.5, `${what}: low in the battle (at ${Math.round(mid)}, ${rest.filter(z => z > mid).length} of ${rest.length} above; ${a.slots[0].type} and ${b.slots[0].type})`);
      assert(rest.some(z => z < mid), `${what}: but not at the bottom`);
    }
// 4. With No dreadnoughts, no side fields one, in a lane or in command, and has two capital ships for each it would
// have had (the same seed rolls the same number of them).
{
  const dread = st => new Set((st.fleet.ships.dreadnought || []).map(entry));
  const fleetLanes = st => st.lanes.filter(l => l.cls !== 'command');
  let had = 0;
  for (let i = 0; i < factions.length; i++) {
    const pair = [factions[i], factions[(i + 1) % factions.length]];
    const was = battle(maps.massive, pair, 41 + i).sides.map(st => fleetLanes(st).filter(l => l.slots.some(q => dread(st).has(q.type))).length);
    had += was[0] + was[1];
    const { sides } = battle(maps.massive, pair, 41 + i, { noDread: true });
    sides.forEach((st, k) => {
      assert(!st.lanes.some(l => l.slots.some(q => dread(st).has(q.type))), `${pair[k]}: no dreadnoughts with No dreadnoughts`);
      assert.equal(fleetLanes(st).length, 60 + was[k], `${pair[k]}: two capital ships for each of its ${was[k]} dreadnoughts`);
    });
  }
  assert(had > 0 || !fleets.some(f => f.ships.dreadnought), 'dreadnoughts fly without the tick');
  // With No command ships, four more capital ships a side.
  const { sides } = battle(maps.massive, factions.slice(0, 2), 61, { noCommand: true });
  for (const st of sides) assert.equal(st.lanes.length, 64, 'four capital ships for the command ship');
}
console.log(`  ${GAME}: command ships`, Object.fromEntries(Object.entries(seenOn).map(([k, v]) => [k, [...v].join(', ') || 'none'])));
assert(seenOn.massive.size >= 2, 'the largest maps have command ships');
if (GAME === 'base') assert(!seenOn.large.size && !seenOn.huge.size && seenOn.massive.has('Executor_Super_Star_Destroyer'), 'the Executor only where it fits');

// 4. They arrive, never move, and the battle goes on round them.
{
  const { w, sf, sides } = battle(maps.massive, factions.slice(0, 2));
  for (let i = 0; i < 30 * 45; i++) w.update(1 / 30);
  const ships = sides.flatMap(st => st.lanes.filter(l => l.cls === 'command').map(l => l.ships[0]));
  assert(ships.length === 2 && ships.every(u => u && !u.dead && !u.hyper), 'both have arrived');
  const at = ships.map(u => [u.x, u.y, u.z, u.heading, u.pitch, u.roll]);
  for (const [k, u] of ships.entries()) {
    const l = u.sfLane;
    assert(Math.hypot(u.x - l.x, u.y - l.y, u.z - l.z) < 1, 'in their places');
    assert(Math.abs(2 * u.hitA - l.len) < 1, `${u.type.name} is drawn at its planned length`);
    assert(k < 2);
  }
  for (let i = 0; i < 30 * 45 && !sf.over; i++) w.update(1 / 30);
  for (const [k, u] of ships.entries()) {
    assert(!u.dead && !u.hyper, `${u.type.name} is still there`);
    assert.deepEqual([u.x, u.y, u.z, u.heading, u.pitch, u.roll], at[k], `${u.type.name} has not moved`);
  }
}
console.log(`sf scale, ${GAME}: ok (${metres.size} models of craft)`);
process.exit(0);
