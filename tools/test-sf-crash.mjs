// Crashing in the Starfighter modes (sfcrash.js), in the base game and each supported mod that is installed: how much
// it hurts, the cap, the time after one when another cannot, and who gets the kill. `node tools/test-sf-crash.mjs
// <mod id>` runs one mod.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { openGame } from './megfs.mjs';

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
  const have = ['base', ...['1976399102', '1125571106', '1770851727'].filter(id => fs.existsSync(path.join(WORKSHOP, id)))];
  for (const id of have) execFileSync(process.execPath, [fileURLToPath(import.meta.url), id], { stdio: 'inherit' });
  console.log(`sf crash: ok (${have.join(', ')})`);
  process.exit(0);
}

const archive = openGame(GAME_DIR, GAME === 'base' ? [] : [path.join(WORKSHOP, GAME)]);
globalThis.fetch = async (input, init) => {
  const p = String(input);
  if (p.startsWith('api/find?q=')) {
    const re = new RegExp(decodeURIComponent(p.slice(11)), 'i');
    return new Response(JSON.stringify([...archive.index.keys()].filter(n => re.test(n))));
  }
  const key = archive.resolve(decodeURIComponent(p.replace(/^asset\//, '').split('?')[0]));
  const m = key && /^bytes=(\d+)-(\d*)$/.exec(init?.headers?.Range || init?.headers?.range || '');
  if (m) {
    const total = archive.index.get(key).size, start = +m[1], end = m[2] ? Math.min(+m[2], total - 1) : total - 1;
    return start >= total ? new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${total}` } }) : new Response(new Uint8Array(archive.readPart(key, start, end - start + 1)), { status: 206, headers: { 'Content-Range': `bytes ${start}-${end}/${total}` } });
  }
  const data = key && archive.read(key);
  return new Response(data ? new Uint8Array(data) : null, { status: data ? 200 : 404 });
};
const THREE = await import('../public/vendor/three/build/three.module.js');
const { db, loadGameData } = await import('../public/js/gamedata.js');
await loadGameData();
const { loadMap } = await import('../public/js/ted.js');
const { preloadModels } = await import('../public/js/model.js');
const { dynamicName } = await import('../public/js/game/dynamicmap.js');
const S = await import('../public/js/game/sim.js');
const { seedSim } = await import('../public/js/game/simrandom.js');
const { StarfighterMode } = await import('../public/js/game/starfightermode.js');
const F = await import('../public/js/game/sffactions.js');
const { CRASH, crash, crashShare, crashedBy } = await import('../public/js/game/sfcrash.js');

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

// 1. The numbers: a brush is nothing, harder is worse, and no crash is more than the cap.
assert.equal(crashShare(CRASH.from - 1), 0);
assert(crashShare(60) < crashShare(150) && crashShare(150) < crashShare(CRASH.full));
assert.equal(crashShare(5000), CRASH.cap);
assert.equal(crashShare(NaN), 0);
assert(CRASH.cap < 0.5, 'a healthy craft survives two');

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
  assert(hits.every(h => h.took <= CRASH.cap + 1e-6 && h.took >= CRASH.least - 1e-6), `each within the cap (${hits.map(h => h.took.toFixed(2))})`);
  for (let i = 1; i < hits.length; i++) assert(hits[i].at - hits[i - 1].at >= CRASH.safe - 1e-6, 'never two close together');
  assert(events.filter(([k]) => k === 'sbfDamaged').length === hits.length, 'and the pilot is told of each');
  assert(!u.dead || hits.length >= 3);
  const fast = fly(0, 4, true);
  assert(fast.length && fast[0].took >= hits[0].took - 1e-6, 'a boost makes it worse');
  console.log(`  ${GAME}: crash takes ${(hits[0].took * 100).toFixed(0)}% (${(fast[0].took * 100).toFixed(0)}% on boost), ${hits.length} in 12 s held into the rock`);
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
console.log(`sf crash, ${GAME}: ok`);
process.exit(0);
