// Flight Academy (sfacademy.js, sfacademyui.js), with the base game: the pilot's Hangar ship arrives and the
// pilot launches beside it in the game's lesson craft, with no Hangar choice and no AI squadrons; the target ship never
// shoots or moves and keeps its hull; the pilot's craft cannot be destroyed; the drone is one fighter that holds its
// fire; the end destroys the target ship. Then the lessons: a control not taught yet does nothing, the controls are
// named from the pilot's own keys, and each lesson finishes on its task.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { openGame } from './megfs.mjs';

const GAME_DIR =
  process.env.SWR_GAME ||
  ['G:\\Program Files (x86)\\Steam\\steamapps\\common\\Star Wars Empire at War', 'D:\\SteamLibrary\\steamapps\\common\\Star Wars Empire at War'].find(p =>
    fs.existsSync(p)
  );
assert(GAME_DIR && fs.existsSync(GAME_DIR), 'EaW game install found');

const archive = openGame(GAME_DIR, []);
globalThis.fetch = async input => {
  const p = String(input);
  if (p.startsWith('api/find?q=')) {
    const re = new RegExp(decodeURIComponent(p.slice(11)), 'i');
    return new Response(JSON.stringify([...archive.index.keys()].filter(n => re.test(n))));
  }
  const key = archive.resolve(decodeURIComponent(p.replace(/^asset\//, '').split('?')[0])),
    data = key && archive.read(key);
  return new Response(data ? new Uint8Array(data) : null, { status: data ? 200 : 404 });
};
const store = new Map();
globalThis.localStorage ??= { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) };

const THREE = await import('../public/vendor/three/build/three.module.js');
const { db, loadGameData } = await import('../public/js/gamedata.js');
await loadGameData();
const { loadMap } = await import('../public/js/ted.js');
const { preloadModels } = await import('../public/js/model.js');
const S = await import('../public/js/game/sim.js');
const { seedSim } = await import('../public/js/game/simrandom.js');
const { StarfighterMode, fleetForFaction } = await import('../public/js/game/sfmode.js');
const A = await import('../public/js/game/sfacademy.js');
const U = await import('../public/js/game/sfacademyui.js');
const K = await import('../public/js/game/keybinds.js');
const { SF_MODES, sfModeKey } = await import('../public/js/game/sfmodes.js');

assert.equal(sfModeKey('academy'), 'flight_academy');
assert(SF_MODES.flight_academy.solo, 'Flight Academy is solo');
assert.equal(A.academyCraftKey('Rebel'), 'Rebel_X-Wing_Squadron', "the base game's lessons are flown in the X-wing");

const maps = [...archive.index.keys()].filter(n => /\\MAPS\\[^\\]*\.TED$/.test(n));
const mapFile = maps.find(n => /_SPACE_PLANET_/.test(n) && /KUAT/.test(n)) || maps.find(n => /SPACE/.test(n));
const map = await loadMap(mapFile.split('\\').pop());
const names = new Set(),
  seen = new Set();
for (const fac of ['Rebel', 'Empire']) {
  const f = fleetForFaction(fac);
  for (const key of [...Object.values(f.ships || {}).flat().map(e => (Array.isArray(e) ? e[0] : e)), f.lightFrigate, ...f.aiFighters, ...f.roster.map(r => r.key)]) {
    const t = key && db.type(key);
    if (t) S.modelsForType(t, null, names, seen);
  }
}
await preloadModels([...names].filter(Boolean));
const nothing = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : nothing), apply: () => undefined });

S.resetEntityIds();
seedSim(7);
const w = new S.World({ scene: new THREE.Scene(), fx: nothing, audio: nothing, map });
w.modelOpts = { headless: true };
w.artReady = () => true;
w.fotgAI = true;
const events = [];
w.onEvent = (k, d) => events.push([k, d]);
const t0 = w.addTeam(new S.Team(0, 'Rebel'));
const t1 = w.addTeam(new S.Team(1, 'Empire'));
const p0 = w.addPlayer(new S.Player(0, t0, { human: true, credits: 0, color: new THREE.Color(0x00aaff), name: 'Pilot1' }));
w.addPlayer(new S.Player(1, t1, { human: false, credits: 0, color: new THREE.Color(0xff4422), difficulty: 'easy', name: 'AI' }));
const sf = (w.starfighterMode = new StarfighterMode(w, 'flight_academy'));
sf.init();
const step = n => {
  for (let i = 0; i < n; i++) w.update(1 / 30);
};

const ps = sf.playerState.get(p0.id);
assert(!ps.needsPick && ps.queuedShip === 'Rebel_X-Wing_Squadron', 'the pilot goes straight to the X-wing, with no Hangar choice');
const { mySt, enSt, target } = sf.academyParts();
assert(mySt.hangarShip?.sfInvincible, "the pilot's side has its Hangar ship");
assert(target && target.holdFire && target.maxSpeed === 0, 'the target ship never shoots or moves');
assert(!w.units.some(u => !u.dead && u.type && (u.type.bool('Is_Asteroid_Field') || u.type.bool('Is_Nebula'))), 'nothing of the map is left to fly into');
step(30 * 12);
assert(sf.matchLive, 'the battle goes live');
const squad = sf.academyParts().squad;
assert(squad && squad.fighters[0].type.name === 'X-Wing', 'the pilot flies an X-wing');
const hs = mySt.hangarShip;
const lead = squad.fighters[0];
assert(Math.hypot(lead.x - hs.x, lead.y - hs.y) < 3000, `the pilot launches beside the Hangar ship (${Math.round(Math.hypot(lead.x - hs.x, lead.y - hs.y))} away)`);
step(30 * 20);
assert(!w.squads.some(q => !q.dead && q.player?.team === t1), 'no AI squadrons fly');
assert(!w.squads.some(q => !q.dead && q.player === p0 && q !== squad), 'and nobody else of the pilot side');

// The pilot's craft cannot be destroyed; its wingmen hold their fire.
w.setPossessed?.(p0, lead.id);
w.damage(lead, lead.maxHealth * 5, { from: target });
assert(!lead.dead && lead.health > 0, "the pilot's craft is not hurt by a hit");
lead.health = 1;
step(2);
assert.equal(lead.health, lead.maxHealth, 'and is mended in full');
assert(squad.fighters.filter(f => f !== lead && !f.dead).every(f => f.holdFire), 'the wingmen hold their fire');
// (and fire nothing at all: not even at the drone, close by and holding its own fire)
{
  const wing = squad.fighters.filter(f => f !== lead && !f.dead),
    d = sf.academySpawnDrone();
  for (const f of wing) Object.assign(f, { x: d.x - 500, y: d.y, z: d.z });
  let fromWing = 0;
  const dmg0 = w.damage.bind(w);
  w.damage = (t, amt, o) => ((fromWing += t === d && wing.includes(o?.from) ? amt : 0), dmg0(t, amt, o));
  step(30 * 30);
  delete w.damage;
  assert.equal(fromWing, 0, 'the wingmen shot at the drone');
  w.kill?.(d) ?? (d.dead = true);
  d.dead = true;
  step(1);
}
sf.academyWingsFree = true;
step(2);
assert(squad.fighters.filter(f => f !== lead && !f.dead).every(f => !f.holdFire), 'until the lesson on orders');

// The target ship's hull keeps its floor.
target.health = 1;
step(1);
assert(target.health >= target.maxHealth * 0.5 - 1e-6, "the target ship's hull stays above half");

// The drone.
const drone = sf.academySpawnDrone();
assert(drone && drone.isFighter && drone.holdFire, 'the drone is a fighter that holds its fire');
assert.equal(w.units.filter(u => !u.dead && u.isFighter && u.player?.team === t1).length, 1, 'and it is alone');
// (mended as it flies: chased, it stays in front of the pilot, and the pilot and its wingmen can shoot it down in this time)
for (let i = 0; i < 30 * 5; i++) {
  drone.health = drone.maxHealth;
  step(1);
}
assert(!drone.dead && Math.hypot(drone.x - target.x, drone.y - target.y) < 4000, 'it stays round the target ship');
w.kill?.(drone) ?? (drone.dead = true);
drone.dead = true;
step(1);
assert.equal(sf.academyDrone, null, 'the drone is gone once shot down');

// The lessons' gate: a control not taught yet does nothing.
const ui = {
  world: w,
  player: p0,
  direct: squad,
  flightInput: { throttle: 0.5, cameraMode: 'chase', sFoils: true, usingGamepad: false, boostVisual: 0 },
  ctl: { roll: 0 },
  game: { paused: false, audio: null },
  r: { chase: { lookBehind: false } },
  torpAmmo: 6,
  battlefrontTarget: null,
  altFire: () => null
};
const L = new U.AcademyLessons(ui);
assert(K.actionAllowed('PAUSE') && K.actionAllowed('FLIGHT_INVERT'), 'pause and inverted pitch always work');
assert(!K.actionAllowed('FIRE') && !K.actionAllowed('FLIGHT_BOOST') && !K.actionAllowed('AIM'), 'flying controls wait for their lesson');
const fake = { code: 'KeyW', ctrlKey: false, altKey: false, shiftKey: false, metaKey: false };
assert(!K.pressed(fake, 'FLIGHT_THROTTLE_UP'), 'a held-back key does nothing');
assert.equal(U.controlName('FLIGHT_THROTTLE_UP'), 'W', "a lesson names the pilot's own key");
assert.equal(U.controlName('FIRE', true), 'RT', "and the controller's button when they fly with one");
assert(!/\{/.test(U.lessonText(U.LESSONS.find(l => l.id === 'roll').text)), 'every control in a lesson is named');
assert(U.lessonText('FIRE WITH {FIRE}', true).includes(U.KEY_OPEN + 'RT' + U.KEY_CLOSE), 'a control named in a lesson is marked to show in bold');
const at = id => U.LESSONS.findIndex(l => l.id === id);
L.update(1 / 30);
assert.equal(L.at, at('welcome'), 'the lessons open with the welcome');
const run = secs => {
  for (let i = 0; i < Math.round(30 * secs); i++) L.update(1 / 30);
};
run(11);
assert.equal(L.at, at('hud'), 'then the HUD');
run(11);
assert.equal(L.at, at('aim'), 'then steering');
assert(K.actionAllowed('AIM') && !K.actionAllowed('FIRE'), 'which unlocks steering only');
const turn = (dh, dp) => {
  lead.heading += dh;
  lead.pitch = (lead.pitch || 0) + dp;
  L.update(1 / 30);
};
turn(1, 0);
turn(-2, 0);
turn(0, 0.5);
run(7);
assert.equal(L.at, at('aim'), 'turning only some of the ways does not finish it');
turn(0, -1);
run(1.5);
assert.equal(L.at, at('aim'), 'a lesson stays up, marked done, for a moment');
run(5.5);
assert.equal(L.at, at('throttle'), 'turning left, right, up and down finishes it');
ui.flightInput.throttle = 1;
L.update(1 / 30);
ui.flightInput.throttle = 0.2;
run(7);
assert.equal(L.at, at('roll'), 'full throttle then slow finishes the throttle lesson');
ui.ctl.roll = 1;
for (let i = 0; i < 20; i++) L.update(1 / 30);
ui.ctl.roll = -1;
for (let i = 0; i < 20; i++) L.update(1 / 30);
ui.ctl.roll = 0;
run(7);
assert.equal(L.at, at('roll'), 'rolling both ways is not enough without levelling out');
ui.levelTimer = 2;
run(7);
assert.equal(L.at, at('boost'), 'and levelling out finishes it');
L.dispose();
assert(K.actionAllowed('FIRE'), 'every control works once the lessons are gone');

// The end: the target ship is destroyed and the battle won.
sf.academyFinish();
assert(w.winner === t0, 'the end wins the battle');
const end = events.find(([k]) => k === 'sfEndCutscene')?.[1];
assert(end && end.winText === 'TRAINING COMPLETE', 'TRAINING COMPLETE');
assert(end.shots.some(s => s.unit === target), 'and the cameras watch the target ship');
console.log(`flight academy: ok (base: ${target.type.name} target, ${drone.type.name} drone, lessons ${U.LESSONS.length})`);
