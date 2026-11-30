// Torpedoes and missiles in the Starfighter modes (sfordnance.js), in the base game and each supported mod that is
// installed: their speeds, how a torpedo hunts a starfighter (and how one is dodged) and a ship, rocks and ships as
// cover, and that a hit is a hit whoever fired. `node tools/test-sf-ordnance.mjs <mod id>` runs one mod.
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
  const have = ['base', ...['1976399102', '1125571106'].filter(id => fs.existsSync(path.join(WORKSHOP, id)))];
  for (const id of have) execFileSync(process.execPath, [fileURLToPath(import.meta.url), id], { stdio: 'inherit' });
  console.log(`sf ordnance: ok (${have.join(', ')})`);
  process.exit(0);
}

const archive = openGame(GAME_DIR, GAME === 'base' ? [] : [path.join(WORKSHOP, GAME)]);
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
const { StarfighterMode } = await import('../public/js/game/starfightermode.js');
const F = await import('../public/js/game/sffactions.js');
const O = await import('../public/js/game/sfordnance.js');

const DT = 1 / 30,
  RAD = Math.PI / 180;
const factions = { base: ['Rebel', 'Empire'] }[GAME] || Object.keys(F.SF_SOURCES[GAME].factions).slice(0, 2);
const fleets = factions.map(F.fleetForFaction);
const rock = db.type('Asteroid Huge') ? 'Asteroid Huge' : [...db.types.values()].find(t => /ASTEROID.*HUGE/i.test(t.name) && t.behaviors().has('SPACE_OBSTACLE'))?.name;
assert(rock, 'a rock to hide behind');
const corvettes = [...new Set(fleets.flatMap(f => f.ships.corvette.map(e => (Array.isArray(e) ? e[0] : e))))];
const craft = fleets.map(f => f.roster.find(r => r.kind === 'multirole').key),
  bomber = fleets[1].roster.find(r => r.kind === 'bomber').key;
const names = new Set(),
  seen = new Set();
for (const k of [rock, bomber, ...corvettes, ...craft]) S.modelsForType(db.type(k), null, names, seen);
const named = n => db.type(n) && n;
const TORP = db.type(named('Proj_Ship_Proton_Torpedo_Light') || 'Proj_Ship_Proton_Torpedo'),
  MISSILE = db.type(named('Proj_Ship_Concussion_Missile') || 'Proj_Ship_Concussion_Missile_Bossk');
assert(TORP && MISSILE, 'the game has torpedoes and missiles');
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
const Z = 900;
const put = (u, x, y, z = Z, heading = 0) => Object.assign(u, { x, y, z, heading, pitch: 0, roll: 0, hyper: null, speed: 0 });
const single = (key, player, ...at) => {
  const q = w.spawn(db.type(key), player, 0, 0, 0),
    [u, ...rest] = q.fighters || [q];
  for (const r of rest) r.dead = true;
  w.units = w.units.filter(x => !x.dead);
  return put(u, ...at);
};
const from = single(craft[0], A, 0, 0),
  foe = single(craft[1], B, 1000, 0),
  heavy = single(bomber, B, 0, 5000);
const tough = u => Object.assign(u, { maxHealth: 1e6, health: 1e6, maxShield: 0, shield: 0 });
[foe, heavy].forEach(tough);
const clear = () => {
  for (const p of w.projectiles) p.dead = true;
  w.updateProjectiles(DT);
  w.projectiles.length = 0;
};
const fire = (proj, target, hp = null, opts = { range: 2400, damage: 10 }, shooter = from) => {
  w.time += 10;
  assert(w.launch(proj, shooter, target, hp, shooter.x, shooter.y, shooter.z, proj.str('Damage_Type'), null, opts), 'fired');
  return w.projectiles.at(-1);
};
const step = () => {
  w.time += DT;
  w.updateProjectiles(DT);
};

// 1. Speeds, the same for every game and every pilot: boosting starfighters < torpedoes < missiles.
for (const pilot of [0, from.id]) {
  w.setPossessed(A, pilot);
  const t = fire(TORP, foe);
  assert.equal(Math.round(Math.hypot(t.vx, t.vy, t.vz)), O.TORPEDO_SPEED, 'a torpedo at a starfighter');
  assert(t.homing && t.seek && t.guide === 1 && !t.scan, 'homes on it, and on no other');
  // (an AI pilot never has two in the air at one starfighter)
  clear();
  const straight = fire(MISSILE, foe, null, { range: 2400, damage: 10, dumbfire: true, forward: 0, pitch: 0, minSpeed: 460 });
  assert.equal(Math.round(Math.hypot(straight.vx, straight.vy, straight.vz)), O.MISSILE_SPEED, 'a missile');
  assert(!straight.homing && straight.cover);
  clear();
}
w.setPossessed(A, 0);
assert(O.TORPEDO_SPEED > 354 && O.MISSILE_SPEED > O.TORPEDO_SPEED * 1.3);

// 2. Dodging. `fly` turns the target each step (yaw and pitch rates and speed), from when the torpedo is `react` away.
// A torpedo is fired at it from several ranges and sides.
const flights = (target, fly, react = Infinity) => {
  let hits = 0,
    n = 0;
  for (const range of [600, 1000, 1300])
    for (const aspect of [0.2, 1, 1.7, 2.5, 3])
      for (const side of [-1, 1]) {
        clear();
        const { v, yaw, pitch } = target === heavy ? { v: 130, yaw: 48, pitch: 60 } : { v: 165, yaw: 72, pitch: 92 };
        put(target, range, 0, Z, aspect * side).speed = v;
        put(from, 0, 0);
        const h0 = target.health,
          p = fire(TORP, target);
        let t = 0,
          yr = 0,
          pr = 0,
          lostAt = null;
        while (w.projectiles.includes(p) && t < 9) {
          const d = Math.hypot(p.x - target.x, p.y - target.y, p.z - target.z);
          const c = d < react ? fly(t, side) : {};
          const near = (a, b, m) => a + Math.max(-m, Math.min(m, b - a));
          yr = near(yr, (c.yaw || 0) * yaw * RAD, 260 * RAD * DT);
          pr = near(pr, (c.pitch || 0) * pitch * RAD, 260 * RAD * DT);
          target.speed = near(target.speed, v * (c.speed || 1), 130 * DT);
          target.heading += yr * DT;
          target.pitch = Math.max(-1.3, Math.min(1.3, target.pitch + pr * DT));
          target.x += Math.cos(target.heading) * Math.cos(target.pitch) * target.speed * DT;
          target.y += Math.sin(target.heading) * Math.cos(target.pitch) * target.speed * DT;
          target.z += Math.sin(target.pitch) * target.speed * DT;
          step();
          t += DT;
          if (lostAt !== null) assert(!p.target, 'a torpedo that has lost its target never finds another');
          else if (!p.target) lostAt = t;
        }
        n++;
        if (target.health < h0) hits++;
      }
  return hits / n;
};
const is = {
  straight: flights(foe, () => ({})),
  gentle: flights(foe, (t, s) => ({ yaw: 0.25 * s })),
  break: flights(foe, (t, s) => ({ yaw: s, pitch: 0.6 * s }), 500),
  boost: flights(foe, (t, s) => ({ yaw: s, pitch: 0.6 * s, speed: 1.6 }), 500),
  jink: flights(foe, (t, s) => ({ yaw: Math.floor(t) & 1 ? s : -s, pitch: Math.floor(t) & 1 ? -0.5 : 0.5, speed: Math.floor(t) & 1 ? 1.5 : 0.5 }), 800),
  heavyStraight: flights(heavy, () => ({})),
  heavyBreak: flights(heavy, (t, s) => ({ yaw: s, pitch: 0.6 * s }), 500),
  heavyBoost: flights(heavy, (t, s) => ({ yaw: s, pitch: 0.6 * s, speed: 1.6 }), 600)
};
console.log(`  ${GAME}: hit rates`, Object.entries(is).map(([k, v]) => `${k} ${Math.round(v * 100)}%`).join(', '));
assert(is.straight >= 0.8 && is.gentle >= 0.7, 'flying on, or a gentle turn, does not shake one');
assert(is.break <= 0.45 && is.break < is.straight - 0.4, 'a hard turn at the right moment usually does');
assert(is.boost <= 0.2 && is.boost <= is.break, 'on a boost, nearly always');
assert(is.jink < is.straight - 0.1, 'jinking and changing speed helps');
assert(is.heavyStraight >= 0.9 && is.heavyBreak > is.break && is.heavyBoost <= 0.6, 'a bomber has to work harder, but can');

// 3. At a ship: no corvette outlasts one, and it goes for another hardpoint when its own is lost.
for (const key of corvettes) {
  clear();
  put(from, 0, 0);
  const ship = tough(single(key, B, 1650, 0));
  const gun = ship.hardpoints.find(h => h.alive && h.isTargetable !== false && h.mesh) || ship.hardpoints[0] || null;
  const p = fire(TORP, ship, gun);
  assert(p.guide === 2 && !p.seek, `${key}: chased`);
  assert.equal(Math.round(p.speed), O.TORPEDO_SPEED);
  const all = ship.hardpoints.map(h => h.health),
    h0 = ship.health;
  let t = 0;
  while (w.projectiles.includes(p) && t < 20) {
    // it runs at its top speed (and a bit), and turns as it goes
    const v = Math.max(70, (ship.maxSpeed || 0) * 1.2);
    ship.heading = Math.sin(t * 0.7) * 0.8;
    ship.speed = v;
    ship.x += Math.cos(ship.heading) * v * DT;
    ship.y += Math.sin(ship.heading) * v * DT;
    step();
    t += DT;
  }
  assert(ship.health < h0 || ship.hardpoints.some((h, i) => h.health < all[i]), `${key} is hit (after ${t.toFixed(1)} s)`);
  ship.dead = true;
  w.removeUnit(ship);
}

// 4. Cover. A rock between stops a torpedo, a missile and a laser, and takes no harm. So does a ship.
{
  clear();
  w.setPossessed(A, from.id);
  put(from, 0, 0);
  put(foe, 1400, 0, Z, Math.PI / 2);
  const stone = w.spawn(db.type(rock), w.neutral, 700, 0, 0);
  stone.z = Z;
  assert(O.coverIn({ ...w, sfCover: null, units: w.units }).includes(stone), 'the rock is cover');
  const h0 = foe.health,
    r0 = stone.health;
  const shots = [fire(TORP, foe), fire(MISSILE, foe, null, { range: 2400, damage: 10, dumbfire: true, forward: 0, pitch: 0 })];
  for (const p of shots) p.z = Z;
  let last = 0;
  for (let i = 0; i < 200 && shots.some(p => w.projectiles.includes(p)); i++) {
    for (const p of shots) if (w.projectiles.includes(p)) last = Math.max(last, p.x);
    step();
  }
  assert(!shots.some(p => w.projectiles.includes(p)) && last < 760, `both burst on the rock (${last.toFixed(0)})`);
  assert(foe.health === h0 && stone.health === r0 && !stone.dead, 'and harm nothing');
  const gun = from.weapon?.proj || from.hardpoints.find(h => h.proj)?.proj;
  if (gun && !/TORP|MISSILE/i.test(gun.name)) {
    const h1 = foe.health,
      bolt = fire(gun, foe, null, { range: 2400, damage: 10 });
    bolt.z = Z;
    let far = 0;
    for (let i = 0; i < 200 && w.projectiles.includes(bolt); i++) {
      far = Math.max(far, bolt.x);
      step();
    }
    assert(!w.projectiles.includes(bolt) && far < 760 && foe.health === h1, `a laser bursts on the rock too (${far.toFixed(0)})`);
    assert(stone.health === r0 && !stone.dead, 'and harms it not');
    // and with no rock in the way it still hits
    stone.dead = true;
    w.sfCover = null;
    const bolt2 = fire(gun, foe, null, { range: 2400, damage: 10 });
    bolt2.z = Z;
    for (let i = 0; i < 200 && w.projectiles.includes(bolt2); i++) step();
    assert(foe.health < h1, 'with nothing in the way it hits');
  }
  clear();
  stone.dead = true;
  w.removeUnit(stone);
  // a ship of the shooter's own side, and one of the target's, in the way
  for (const side of [A, B]) {
    const ship = tough(single(corvettes[0], side, 700, 0, Z, Math.PI / 2));
    ship.z = Z - ship.hitZ;
    const p = fire(TORP, foe),
      foe0 = foe.health,
      before = ship.health + ship.hardpoints.reduce((n, h) => n + h.health, 0);
    p.z = Z;
    for (let i = 0; i < 60 && w.projectiles.includes(p); i++) step();
    const harmed = ship.health + ship.hardpoints.reduce((n, h) => n + h.health, 0) < before;
    assert(!w.projectiles.includes(p) && foe.health === foe0, 'a ship in the way stops it');
    assert.equal(harmed, side === B, side === B ? 'and is hit' : 'and a friend takes no harm');
    ship.dead = true;
    w.removeUnit(ship);
  }
}

// 5. A hit is a hit whoever fired: the same miss distance for an AI pilot, this page's pilot and one on another page.
{
  const gap = (proj, pilot, remote) => {
    w.possessedIds.clear();
    w.possessedEntityId = 0;
    if (pilot) w.setPossessed(A, from.id);
    if (remote) w.possessedEntityId = 0;
    let widest = 0;
    for (let off = 0; off < 60; off += 1) {
      clear();
      put(from, 0, 0);
      put(foe, 300, off);
      const h0 = foe.health;
      fire(proj, foe, null, { range: 600, damage: 10, dumbfire: true, forward: 0, pitch: 0 });
      for (let i = 0; i < 40; i++) step();
      if (foe.health < h0) widest = off;
    }
    return widest;
  };
  const gun = from.weapon?.proj || from.weapons?.find(g => g?.proj && !/TORP|MISSILE/i.test(g.proj.name))?.proj || MISSILE;
  for (const proj of [gun, MISSILE]) {
    const all = [gap(proj, false), gap(proj, true, false), gap(proj, true, true)];
    assert(all[0] >= 13 && all.every(g => g === all[0]), `${proj.name}: ${all} for an AI pilot, this page's and another's`);
    assert(Math.abs(all[0] - foe.collBall) <= 1.5, 'as far as its sphere');
  }
  // and this page's pilot hears of it
  events.length = 0;
  w.setPossessed(A, from.id);
  clear();
  put(foe, 300, 0);
  put(from, 0, 0);
  fire(gun, foe, null, { range: 600, damage: 10, forward: 0, pitch: 0 });
  for (let i = 0; i < 40; i++) step();
  const hit = events.filter(([k]) => k === 'sbfHit');
  assert(hit.length === 1 && hit[0][1].kill === false, 'a hit marker');
  foe.health = 1;
  clear();
  fire(gun, foe, null, { range: 600, damage: 50, forward: 0, pitch: 0 });
  for (let i = 0; i < 40; i++) step();
  assert(foe.dead && events.filter(([k]) => k === 'sbfHit').at(-1)[1].kill === true, 'and a kill marker');
}
console.log(`sf ordnance, ${GAME}: ok (${corvettes.length} corvettes)`);
process.exit(0);
