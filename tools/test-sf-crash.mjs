// Crashing in the Starfighter modes (sfcrash.js), in the base game and each supported mod that is installed: how much
// it hurts, the cap, the time after one when another cannot, and who gets the kill. `node tools/test-sf-crash.mjs
// <mod id>` runs one mod.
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
const GAME = process.argv[2];
if (!GAME) {
  const { execFileSync } = await import('node:child_process');
  const { fileURLToPath } = await import('node:url');
  const have = ['base', ...['1976399102', '1129810972', '1125571106', '1770851727', '2712013423', '1397421866', '1886416517', '1463042552', ...REMAKES].filter(id => hasMod(WORKSHOP, id))];
  for (const id of have) execFileSync(process.execPath, [fileURLToPath(import.meta.url), id], { stdio: 'inherit' });
  console.log(`sf crash: ok (${have.join(', ')})`);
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
const { CRASH, crash, crashShare, crashedBy, deadlySpeed } = await import('../public/js/game/sfcrash.js');

const DT = 1 / 30;

const factions = { base: ['Rebel', 'Empire'] }[GAME] || Object.keys(F.SF_SOURCES[GAME].factions).slice(0, 2);
const fleets = factions.map(F.fleetForFaction);
const rock = db.type('Asteroid Huge') ? 'Asteroid Huge' : [...db.types.values()].find(t => /ASTEROID.*HUGE/i.test(t.name) && t.behaviors().has('SPACE_OBSTACLE') && !t.bool('Is_Asteroid_Field'))?.name;
assert(rock, 'a rock to hide behind');
const craft = fleets.map(f => f.roster.find(r => r.kind === 'multirole').key);
const names = new Set(),
  seen = new Set();
for (const k of [rock, ...craft]) S.modelsForType(db.type(k), null, names, seen);
await preloadModels([...names].filter(Boolean));

const nothing = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : nothing), apply: () => undefined });
const map = await loadMap(dynamicName('large', 7));
const events = [];
S.resetEntityIds();
seedSim(3);
const w = new S.World({ scene: new THREE.Scene(), fx: nothing, audio: nothing, map });
Object.assign(w, { modelOpts: { headless: true }, artReady: () => true, fotgAI: true, onEvent: (k, d) => events.push([k, d]) });
const [A, B] = factions.map((f, i) => w.addPlayer(new S.Player(i, w.addTeam(new S.Team(i, f)), { human: !i, credits: 0, color: new THREE.Color(1), difficulty: 'medium', name: 'P' + i })));
w.starfighterMode = new StarfighterMode(w, 'flash_action');
// Only the shots are stepped here: everything else is put where each case wants it.
for (const u of [...w.units]) w.removeUnit(u);
w.units.length = 0;
const Z = 100;
const put = (u, x, y, z = Z, heading = 0) => Object.assign(u, { x, y, z, heading, pitch: 0, roll: 0, hyper: null, speed: 0 });
const single = (key, player, ...at) => {
  const q = w.spawn(db.type(key), player, 0, 0, 0),
    [u, ...rest] = q.fighters || [q];
  for (const r of rest) r.dead = true;
  w.units = w.units.filter(x => !x.dead);
  return put(u, ...at);
};
const u = single(craft[0], A, 0, 0),
  foe = single(craft[1], B, 0, 9000);
w.starfighterMode.update = () => {};
w.update(DT);
const full = u.maxHealth + u.maxShield,
  left = () => (u.health + u.shield) / full;
const reset = () => {
  Object.assign(u, { health: u.maxHealth, shield: u.maxShield, shieldDownTimer: 0, dead: false, spawnProtectUntil: 0, hurtBy: undefined, hitFrom: null });
  Object.assign((u.fstate ||= {}), { crashSafeUntil: 0, quat: null, battlefrontPose: null, battlefrontRoll: undefined, rotVelYaw: 0, rotVelPitch: 0, rotVelRoll: 0 });
  w.time += 20;
  events.length = 0;
};
const stone = w.spawn(db.type(rock), w.neutral, 900, 0, 0);
stone.z = Z;

// 1. The numbers: a brush is nothing, harder is worse, and straight in at its cruising speed destroys a craft.
const deadly = deadlySpeed(u);
assert.equal(crashShare(CRASH.from - 1, deadly), 0);
assert(crashShare(60, deadly) < crashShare(150, deadly) && crashShare(150, deadly) < crashShare(deadly, deadly));
assert.equal(crashShare(deadly, deadly), 1, 'straight in at cruising speed destroys it');
assert.equal(crashShare(5000, deadly), 1);
assert.equal(crashShare(NaN, deadly), 0);
assert(deadly > u.maxSpeed, `its deadly speed (${deadly.toFixed(0)}) is past its top speed`);

// 2. Flown into a rock: hurt once, told so, then safe for a while.
const D = Object.assign(S.directState(), { battlefront: true, throttle: 1 });
u.squad.direct = D;
u.sfPiloted = true;
w.setPossessed(A, u.id);
const fly = (y, seconds, boost = false) => {
  reset();
  put(u, 250, y);
  u.speed = u.maxSpeed;
  D.boost = boost;
  const hits = [];
  for (let t = 0, was = left(); t < seconds; t += DT) {
    put(foe, 0, 9000); // (out of the fight)
    w.update(DT);
    const now = left();
    if (now < was - 1e-6) hits.push({ at: w.time, took: was - now });
    was = Math.min(was, now);
    if (u.dead) break;
  }
  return hits;
};
{
  const hits = fly(0, 12);
  assert(hits.length, 'a crash into a rock hurts');
  assert(hits.every(h => h.took < 1 && h.took >= CRASH.least - 1e-6), `none at its top speed is deadly (${hits.map(h => h.took.toFixed(2))})`);
  for (let i = 1; i < hits.length; i++) assert(hits[i].at - hits[i - 1].at >= CRASH.safe - 1e-6, 'never two close together');
  assert(events.filter(([k]) => k === 'sbfDamaged').length === hits.length, 'and the pilot is told of each');
  assert(!u.dead || hits.length >= 2);
  const fast = fly(0, 4, true);
  assert(fast.length && fast[0].took >= hits[0].took - 1e-6, 'a boost makes it worse');
  console.log(`  ${GAME}: crash takes ${(hits[0].took * 100).toFixed(0)}% (${(fast[0].took * 100).toFixed(0)}% on boost), ${hits.length} in 12 s held into the rock; deadly at ${deadly.toFixed(0)}`);
  assert.equal(fly(stone.visualRadius + 400, 8).length, 0, 'a miss is a miss');
}

// 3. Shots still hurt while it is safe from crashes, and nothing hurts a craft that is in its jump or just out of it.
reset();
assert(crash(w, u, 100) && !crash(w, u, 400), 'safe after one');
const h0 = left();
w.damage(u, 1, { damageType: 'Damage_Default', attacker: B, from: foe });
assert(left() < h0, 'but not from shots');
reset();
u.spawnProtectUntil = w.time + 5;
assert(!crash(w, u, 400) && left() === 1, 'not just out of its jump');
reset();
assert(crash(w, u, 100));
w.time += CRASH.safe - 0.3;
assert(!crash(w, u, 100) && crash(w, u, 100, 0.4), 'news of a crash may come a little early');

// 4. Who gets the kill.
reset();
put(u, 0, 0);
put(foe, 0, 9000);
assert.equal(crashedBy(w, u), null, 'nobody near');
put(foe, -500, 0);
assert.equal(crashedBy(w, u), foe, 'an enemy on its tail');
put(foe, -500, 0, Z, Math.PI);
assert.equal(crashedBy(w, u), null, 'not one flying off behind it');
put(foe, 500, 100, Z, 0.4);
assert.equal(crashedBy(w, u), foe, 'an enemy it was chasing');
put(foe, 500, 0, Z, Math.PI);
assert.equal(crashedBy(w, u), null, 'not one head-on');
put(foe, 0, 9000);
w.damage(u, 1, { damageType: 'Damage_Default', attacker: B, from: foe });
assert.equal(crashedBy(w, u), foe, 'one that had just hit it');
w.time += 9;
assert.equal(crashedBy(w, u), null, 'not long ago');
// and it counts: the mode is told, with the craft that did it
{
  reset();
    put(foe, 500, 100, Z, 0.4);
  u.shield = 0;
  u.health = 1;
  const told = [];
  w.starfighterMode.onUnitKilled = (x, by) => told.push([x, by, x.hitFrom]);
  const kills = B.stats.killed;
  assert(crash(w, u, 200) && u.dead);
  assert(told.length === 1 && told[0][0] === u && told[0][1] === B && told[0][2] === foe, 'the kill is theirs');
  assert.equal(B.stats.killed, kills + 1);
}
// 5. An AI craft crashes the same way: flown at the rock from just short of it, too close to turn away, it is hurt and
// does not go through.
{
  reset();
  w.setPossessed(A, 0);
  u.squad.direct = null;
  u.sfPiloted = false;
  w.starfighterMode.onUnitKilled = () => {};
  // (a tenth of a second short of the rock's surface, flying squarely at it: a sloped face would make it a brush)
  const from = stone.x - stone.visualRadius * 2,
    n = { x: 0, y: 0, z: 0 },
    t = w.meshStepNormal(stone, from, 0, Z, stone.x, 0, Z, n),
    off = u.maxSpeed * 0.1;
  assert(t >= 0, 'the rock has a surface');
  put(u, from + (stone.x - from) * t + n.x * off, n.y * off, Z + n.z * off, Math.atan2(-n.y, -n.x));
  u.pitch = Math.asin(-n.z);
  u.speed = u.maxSpeed;
  const crashes = w.aiCrashes || 0;
  let far = -Infinity;
  for (let t = 0; t < 3 && !u.dead; t += DT) {
    put(foe, 0, 9000);
    w.update(DT);
    if (Math.abs(u.y) < stone.visualRadius * 0.3 && Math.abs(u.z - Z) < stone.visualRadius * 0.3) far = Math.max(far, u.x);
  }
  assert(left() < 1 && (w.aiCrashes || 0) > crashes, `an AI craft flown into a rock is hurt (${left().toFixed(2)})`);
  assert(far < stone.x, 'and does not go through it');
}
console.log(`sf crash, ${GAME}: ok`);
process.exit(0);
