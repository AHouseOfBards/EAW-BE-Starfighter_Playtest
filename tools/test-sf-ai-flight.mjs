// AI pilots in the Starfighter modes fly their craft as a player does (sfdefs.js sfCraftFlight): the same top
// speed, the same slowest speed, about as long to speed up and slow down, and about the same speed kept in a hard
// turn. And some pilots in a faster craft run from a pursuer rather than turn with it (sfdogfightai.js runsFrom).
// Base game only (every craft is put on the same scale, a mod's too: sfstats.js).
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
const THREE = await import('../public/vendor/three/build/three.module.js');
const { db, loadGameData } = await import('../public/js/gamedata.js');
await loadGameData();
const { loadMap } = await import('../public/js/ted.js');
const { preloadModels } = await import('../public/js/model.js');
const { dynamicName } = await import('../public/js/game/dynamicmap.js');
const S = await import('../public/js/game/sim.js');
const { seedSim } = await import('../public/js/game/simrandom.js');
const { StarfighterMode } = await import('../public/js/game/sfmode.js');
const { normalizeSquadStats } = await import('../public/js/game/sfstats.js');
const { sfCraftFlight } = await import('../public/js/game/sfdefs.js');
const { runsFrom, shipRoleProfile } = await import('../public/js/game/sfdogfightai.js');

const DT = 1 / 30;
// one of each kind: a fighter, an interceptor, a bomber, a heavy bomber, a Hero ship
const CRAFT = ['Rebel_X-Wing_Squadron', 'TIE_Interceptor_Squadron', 'Y-Wing_Squadron', 'B-Wing_Squadron', 'Millennium_Falcon'];
const names = new Set(),
  seen = new Set();
for (const k of CRAFT) S.modelsForType(db.type(k), null, names, seen);
await preloadModels([...names].filter(Boolean));
const map = await loadMap(dynamicName('large', 7));
const nothing = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : nothing), apply: () => undefined });

function world() {
  S.resetEntityIds();
  seedSim(1);
  const w = new S.World({ scene: new THREE.Scene(), fx: nothing, audio: nothing, map });
  Object.assign(w, { modelOpts: { headless: true }, artReady: () => true, fotgAI: true, onEvent() {} });
  const P = w.addPlayer(new S.Player(0, w.addTeam(new S.Team(0, 'Rebel')), { human: true, difficulty: 'medium', color: new THREE.Color(1), name: 'P' }));
  const Q = w.addPlayer(new S.Player(1, w.addTeam(new S.Team(1, 'Empire')), { human: false, difficulty: 'medium', color: new THREE.Color(1), name: 'Q' }));
  w.starfighterMode = new StarfighterMode(w, 'flash_action');
  w.starfighterMode.update = () => {};
  for (const x of [...w.units]) w.removeUnit(x);
  return { w, P, Q };
}
function one(w, key, owner) {
  const q = w.spawn(db.type(key), owner, 0, 0, 0);
  normalizeSquadStats(q, key === 'Millennium_Falcon');
  const [u, ...rest] = q.fighters || [q];
  for (const r of rest) r.dead = true;
  w.units = w.units.filter(x => !x.dead);
  return Object.assign(u, { x: 0, y: 0, z: 0, heading: 0, pitch: 0, roll: 0, hyper: null, invulnerable: true });
}
const near = (a, b, share, what) => assert(Math.abs(a - b) <= share * Math.abs(b), `${what}: ${a.toFixed(2)} against ${b.toFixed(2)}`);

for (const key of CRAFT) {
  const { w, P } = world();
  const u = one(w, key, P);
  w.update(DT);
  // --- a player
  const D = Object.assign(S.directState(), { battlefront: true, throttle: 1 });
  if (u.squad) u.squad.direct = D;
  u.sfPiloted = true;
  w.setPossessed(P, u.id);
  const fly = (secs, set, each) => {
    Object.assign(D, { turn: 0, pitch: 0, roll: 0, boost: false }, set);
    for (let t = 0; t < secs; t += DT) {
      u.lastHitTime = w.time; // (its ordinary speed: a craft just hit does not cruise, test-sf-cruise.mjs)
      w.update(DT);
      u.x = u.y = u.z = 0;
      if (u.fstate?.battlefrontPose) Object.assign(u.fstate.battlefrontPose, { x: 0, y: 0, z: 0 });
      each?.(t);
    }
  };
  const until = (secs, set, done) => {
    let at = NaN;
    fly(secs, set, t => at === at || !done() || (at = t));
    return at;
  };
  fly(6, { throttle: -1 });
  const pMin = u.speed;
  fly(6, { throttle: 1 });
  const pTop = u.speed;
  fly(6, { throttle: -1 });
  const pUp = until(8, { throttle: 1 }, () => u.speed >= pMin + 0.9 * (pTop - pMin));
  const pDown = until(8, { throttle: -1 }, () => u.speed <= pMin + 0.1 * (pTop - pMin));
  w.possessedIds.clear();
  w.possessedEntityId = 0;
  w.possessedByPlayer.clear();
  u.sfPiloted = false;
  // --- the AI, asked for its top and its slowest
  const sf = sfCraftFlight(u.type),
    top = u.maxSpeed * sf.pace,
    low = top * sf.floor;
  const aiFly = (secs, want, side, each) => {
    for (let t = 0; t < secs; t += DT) {
      const gx = side ? -Math.sin(u.heading) * 600 : Math.cos(u.heading) * 600,
        gy = side ? Math.cos(u.heading) * 600 : Math.sin(u.heading) * 600;
      w.fighterMoves.flyOne(u, u.x + gx, u.y + gy, 0, want, DT, 1);
      u.x = u.y = u.z = 0;
      each?.(t);
    }
  };
  aiFly(6, low, 0);
  let aUp = NaN,
    aDown = NaN;
  aiFly(8, top, 0, t => aUp === aUp || u.speed < low + 0.9 * (top - low) || (aUp = t + DT));
  const aTop = u.speed;
  aiFly(8, low, 0, t => aDown === aDown || u.speed > low + 0.1 * (top - low) || (aDown = t + DT));
  const aMin = u.speed;
  aiFly(6, top, 1);
  let kept = 0,
    n = 0;
  aiFly(3, top, 1, t => t > 1 && ((kept += u.speed), n++));
  near(aTop, pTop, 0.03, `${key}: AI top speed is a player's`);
  near(aMin, pMin, 0.2, `${key}: AI slowest is a player's`);
  near(aUp, pUp, 0.3, `${key}: AI speeds up as a player does`);
  near(aDown, pDown, 0.3, `${key}: AI slows down as a player does`);
  const keep = kept / n / top;
  assert(keep > 0.75 && keep < 0.92, `${key}: AI keeps ${(keep * 100).toFixed(0)}% of its speed in a hard turn`);
}

// --- running: some pilots in a faster craft run from a slower pursuer; none in a slower craft, or a bomber, or outside
// the Starfighter modes
{
  const { w, P, Q } = world();
  const fast = Array.from({ length: 40 }, () => one(w, 'TIE_Interceptor_Squadron', Q));
  const bombers = Array.from({ length: 40 }, () => one(w, 'Y-Wing_Squadron', P));
  const chaser = one(w, 'Rebel_X-Wing_Squadron', P),
    slowChaser = one(w, 'B-Wing_Squadron', P),
    fastChaser = one(w, 'TIE_Interceptor_Squadron', Q);
  const count = (list, six) => {
    let k = 0;
    for (let i = 0; i < 20; i++) {
      w.time = i * 1.7;
      for (const u of list) k += runsFrom(w, u, {}, six, shipRoleProfile(u)) ? 1 : 0;
    }
    return k / (20 * list.length);
  };
  const fromXwing = count(fast, chaser),
    fromBwing = count(fast, slowChaser);
  assert(fromXwing > 0.05 && fromXwing < 0.6, `interceptors run from an X-wing sometimes (${fromXwing.toFixed(2)})`);
  assert(fromBwing > fromXwing, 'and more often from a slower craft');
  assert.equal(count(bombers, fastChaser), 0, 'a bomber never runs');
  // each pilot is its own: some are more given to running than others
  const each = fast.map(u => {
    let k = 0;
    for (let i = 0; i < 20; i++) {
      w.time = i * 1.7;
      k += runsFrom(w, u, {}, chaser, shipRoleProfile(u)) ? 1 : 0;
    }
    return k;
  });
  assert(Math.max(...each) - Math.min(...each) >= 4, 'pilots differ');
  const mode = w.starfighterMode;
  w.starfighterMode = null;
  assert.equal(count(fast, slowChaser), 0, 'not outside the Starfighter modes');
  w.starfighterMode = mode;
}
// A craft sent to a place behind it turns about, however far its game lets it bank (Remake: 360 degrees, with which one
// lay on its back and flew on to the corner of the map).
{
  const { F, MoveScene, flyRow } = await import('../public/js/game/fighterflight.js');
  const about = bank => {
    const fi = new Float64Array(F.STRIDE),
      scene = new MoveScene(fi, null, null, null, null, null);
    Object.assign(scene, { minX: -1e5, minY: -1e5, maxX: 1e5, maxY: 1e5, dt: 1 / 30 });
    for (const [k, v] of Object.entries({ SPEED: 200, TURN_RATE: 1.34, ACCEL: 41, LIFT: 1, ROLL_RATE: 2.09, BANK: (bank * Math.PI) / 180, TURN_FACTOR: 0.88, LOOP: NaN, FLIGHT: 1, DECEL: 62 })) fi[F[k]] = v;
    for (let t = 0; t < 8 * 30; t++) flyRow(scene, 0, -50000, 10, 0, 200);
    return Math.cos(fi[F.HEADING]);
  };
  for (const bank of [20, 40, 90, 180, 360]) assert.ok(about(bank) < -0.99, `a craft that banks ${bank} degrees turns about: ${about(bank).toFixed(2)}`);
}
console.log('sf ai flight: ok');
