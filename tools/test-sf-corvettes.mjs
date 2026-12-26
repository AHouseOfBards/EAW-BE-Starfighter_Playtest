// Fleet Battle's corvettes, in the base game and each supported mod that is installed: which of a side's corvettes roam
// and which hold a course is the ship's to say, and no ship does both; a roaming one climbs, dives and turns as one
// smooth curve, going where its bow points and leaning into its turns, and flies into nothing.
// `node tools/test-sf-corvettes.mjs <mod id>` runs one mod.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { openGame } from './megfs.mjs';
import { installMegFetch } from './megfetch.mjs';
import { REMAKES, hasMod, modDirs } from './sf-mods.mjs';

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
  console.log(`sf corvettes: ok (${have.join(', ')})`);
  process.exit(0);
}

installMegFetch(openGame(GAME_DIR, modDirs(WORKSHOP, GAME)));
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

const factions = GAME === 'base' ? ['Rebel', 'Empire', 'Underworld'] : Object.keys(F.SF_SOURCES[GAME].factions);
const fleets = factions.map(F.fleetForFaction);
const nameOf = e => (Array.isArray(e) ? e[0] : e);
const names = new Set(),
  seen = new Set(),
  roles = StarfighterMode.prototype;

// 1. Roles.
for (const f of fleets) {
  const { roam, hold } = roles.corvetteJobs(f),
    r = roam.map(nameOf),
    h = hold.map(nameOf);
  if (r.length + h.length === 0) continue;
  assert(r.length, `${f.name || f.id}: a corvette roams`);
  assert(!r.some(n => h.includes(n)), `${f.name || f.id}: no corvette both roams and holds a course`);
  for (const n of [...r, ...h]) S.modelsForType(db.type(n), null, names, seen);
}
const jobOf = (fleet, n) => {
  const j = roles.corvetteJobs(fleet);
  return j.roam.some(e => nameOf(e) === n) ? 'roam' : j.hold.some(e => nameOf(e) === n) ? 'hold' : null;
};
const want = {
  base: [['Rebel', { Corellian_Corvette: 'roam' }]],
  [BFC]: [
    ['Rebel', { Corellian_Corvette: 'roam', Marauder_Missile_Cruiser: 'hold', Hammerhead_Corvette: 'hold' }],
    ['Empire', { Raider_Corvette: 'roam', Tartan_Patrol_Cruiser: 'hold' }]
  ],
  [AOTR]: [['Empire', { E_Raider_Corvette: 'roam', E_Imperial_Escort_Frigate: 'hold' }]]
}[GAME];
for (const [side, jobs] of want || [])
  for (const [n, job] of Object.entries(jobs)) assert.equal(jobOf(F.fleetForFaction(side), n), job, `${side}: ${n}`);

// 2. How one flies: a corvette of each kind that roams, alone, sent up, down and to each side in turn.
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
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a)),
  D = 180 / Math.PI,
  dt = 1 / 30;
mode.bf2Roam = () => {}; // (its marks are this test's)
const kinds = [...new Set(fleets.flatMap(f => roles.corvetteJobs(f).roam.map(nameOf)))];
const flown = (u, steps, each) => {
  let q = null,
    k = null;
  for (let i = 0; i < steps; i++) {
    const a = { x: u.x, y: u.y, z: u.z || 0, h: u.heading, p: u.pitch || 0, r: u.roll || 0 };
    w.time += dt;
    mode.flyShip(u, dt);
    const m = { yaw: wrap(u.heading - a.h) / dt, pitch: (u.pitch - a.p) / dt, roll: (u.roll - a.r) / dt, dx: u.x - a.x, dy: u.y - a.y, dz: u.z - a.z };
    if (k) each(m, k);
    k = m;
  }
};
for (const n of kinds) {
  const u = mode.spawnCapital(w.players[0], n, 0, 0, 0, 1, 'escort', true, { exact: true });
  assert(u, `${n} is made`);
  u.hyper = null;
  w.units = [u];
  u.x = u.y = u.z = 0;
  const rate = u.turnRate * D;
  for (const [dh, dp] of [[0, 0.5], [0, -0.5], [1.5, 0], [-1.5, 0], [1.5, 0.5], [-1.5, 0.5], [1.5, -0.5], [-1.5, -0.5]]) {
    const at = `${n}, ${dh ? (dh > 0 ? 'left' : 'right') : 'straight'}${dp ? (dp > 0 ? ' climbing' : ' diving') : ''}`;
    // (each case from the middle of the map, on the heading it then has)
    Object.assign(u, { x: 0, y: 0, z: 0 });
    const h = u.heading + dh;
    u.sfFlight = { x: Math.cos(h) * 9000, y: Math.sin(h) * 9000, z: 9000 * Math.tan(dp), speed: 50, until: 1e9 };
    if (u.sfHelm) u.sfHelm.next = 0;
    let pitched = 0,
      turned = 0;
    flown(u, 24 * 30, (m, k) => {
      const yaw = m.yaw * D * Math.cos(u.pitch),
        turn = Math.hypot(yaw, m.pitch * D);
      assert(turn < rate * 1.1 + 0.2, `${at}: swings no faster than it can turn (${turn.toFixed(1)} of ${rate.toFixed(1)} degrees/s)`);
      for (const [what, v] of [['turn', (m.yaw - k.yaw) / dt], ['climb', (m.pitch - k.pitch) / dt], ['roll', (m.roll - k.roll) / dt]])
        assert(Math.abs(v * D) < Math.max(12, rate * 1.5), `${at}: its ${what} builds up and eases off (${(v * D).toFixed(1)} degrees/s each second)`);
      const go = Math.hypot(m.dx, m.dy, m.dz),
        nose = (m.dx * Math.cos(u.heading) + m.dy * Math.sin(u.heading)) * Math.cos(u.pitch) + m.dz * Math.sin(u.pitch);
      assert(go < 1e-6 || nose / go > 0.9999, `${at}: it goes where its bow points`);
      if (Math.abs(yaw) > rate * 0.5) {
        turned += Math.sign(yaw);
        if (Math.abs(u.roll) > 0.1) assert(u.roll * yaw > 0 || Math.abs(m.roll * D) > 1, `${at}: it leans into its turn`);
      }
      pitched = Math.max(pitched, Math.sign(dp || 1) * u.pitch);
    });
    if (dh) assert(Math.sign(turned) === Math.sign(dh), `${at}: it turned that way`);
    if (dp) assert(pitched > 0.3, `${at}: it pitched that way (${(pitched * D).toFixed(0)} degrees)`);
    assert(Math.abs(wrap(Math.atan2(u.sfFlight.y - u.y, u.sfFlight.x - u.x) - u.heading)) < 0.12, `${at}: it came round onto its mark`);
  }
  u.dead = true;
}
console.log(`  ${GAME}: ${kinds.length} kinds of corvette roam (${kinds.join(', ')})`);
process.exit(0);
