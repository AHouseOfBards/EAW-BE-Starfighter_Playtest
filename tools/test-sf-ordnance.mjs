// Torpedoes and missiles in the Starfighter modes (sfordnance.js), in the base game and each supported mod that is
// installed: their speeds, how a torpedo hunts a starfighter (and how one is dodged) and a ship, rocks and ships as
// cover, and that a hit is a hit whoever fired. `node tools/test-sf-ordnance.mjs <mod id>` runs one mod.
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
  console.log(`sf ordnance: ok (${have.join(', ')})`);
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
const O = await import('../public/js/game/sfordnance.js');
const { starfighterProfileForType } = await import('../public/js/game/sfdefs.js');
const { altFireOf } = await import('../public/js/game/sfaltfire.js');

const DT = 1 / 30,
  RAD = Math.PI / 180;
const factions = { base: ['Rebel', 'Empire'] }[GAME] || Object.keys(F.SF_SOURCES[GAME].factions).slice(0, 2);
const fleets = factions.map(F.fleetForFaction);
// 0. What the Hangar says a craft carries is what it counts beside it: missiles, torpedoes, how many, or an alternate shot.
for (const f of GAME === 'base' ? ['Rebel', 'Empire', 'Underworld'] : Object.keys(F.SF_SOURCES[GAME].factions))
  for (const r of F.fleetForFaction(f).roster) {
    const t = db.type(r.key),
      m = db.type(t.list('Squadron_Units')[0]) || t,
      prof = starfighterProfileForType(m),
      alt = altFireOf(m),
      kind = alt ? null : prof.ordnanceKind === 'missile' ? 'missile' : 'torpedo',
      said = r.desc.match(/(\d+) [a-z ]*?(?:missile|torpedo)/i);
    for (const k of ['missile', 'torpedo']) assert(k === kind || !new RegExp(k, 'i').test(r.desc), `${GAME} ${f} ${r.key} carries ${alt ? `none (${alt} shot)` : `${prof.torpMax} (${kind})`}: "${r.desc}"`);
    assert(alt !== 'linked' || !/ion (?:shot|cannon)/i.test(r.desc), `${GAME} ${f} ${r.key} has no ion shot: "${r.desc}"`);
    assert(!said || +said[1] === (prof.torpMax || 6), `${GAME} ${f} ${r.key} carries ${prof.torpMax}: "${r.desc}"`);
  }
const rock = db.type('Asteroid Huge') ? 'Asteroid Huge' : [...db.types.values()].find(t => /ASTEROID.*HUGE/i.test(t.name) && t.behaviors().has('SPACE_OBSTACLE') && !t.bool('Is_Asteroid_Field'))?.name;
assert(rock, 'a rock to hide behind');
const corvettes = [...new Set(fleets.flatMap(f => f.ships.corvette.map(e => (Array.isArray(e) ? e[0] : e))))];
const craft = fleets.map(f => f.roster.find(r => r.kind === 'multirole').key),
  bomber = fleets[1].roster.find(r => r.kind === 'bomber').key;
const names = new Set(),
  seen = new Set();
for (const k of [rock, bomber, ...corvettes, ...craft]) S.modelsForType(db.type(k), null, names, seen);
const named = n => db.type(n) && n;
const TORP = db.type(named('Proj_Ship_Proton_Torpedo_Light') || named('Proj_Ship_Proton_Torpedo') || 'Proj_Proton_Torpedo_Homing'),
  MISSILE = db.type(named('Proj_Ship_Concussion_Missile') || named('Proj_Ship_Concussion_Missile_Bossk') || 'Proj_Missile_Concussion_SF');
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
      // (a missile here flies dead straight: how it tracks is 10's)
      const p = fire(proj, foe, null, { range: 600, damage: 10, dumbfire: true, forward: 0, pitch: 0 });
      if (p) p.tracking = null;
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
// 6. Shields: a starfighter's torpedoes go through them and its missiles do not, in every game. A missile that hits the
// ship its pilot had a system of locked damages that system, and no other ship's or one already lost.
{
  const made = proj => { clear(); const p = fire(proj, foe); return p.shields; };
  for (const p of db.types.values())
    if (/^Proj_Ship_.*(Torpedo|Concussion_Missile)/i.test(p.name) && /MISSILE|TORPEDO/i.test(p.str('Projectile_Category')) && p.num('Max_Speed', 0) > 0)
      assert.equal(made(p), !/TORP/i.test(p.name), `${p.name}: ${/TORP/i.test(p.name) ? 'through shields' : 'hits shields'}`);
  clear();
  const part = { unit: foe, alive: true },
    hitPart = { unit: foe, alive: true, own: true };
  const hits = (lockHp, noHp = false) => {
    const was = w.damage;
    let got = null;
    foe.sfNoHp = noHp;
    w.damage = (t, n, o) => (got = o.hp);
    Object.assign(w, { _hitters: [foe], strikeAlong: 0, strikePart: hitPart });
    const p = { team: A.team, x: 0, y: 0, z: 0, def: MISSILE, fx: {}, damage: 1, target: null, targetHp: null, lockHp };
    w.shotStruck(p, 0, 0, 0, 0);
    w.damage = was;
    foe.sfNoHp = false;
    return got;
  };
  assert.equal(hits(part), part, 'the system locked');
  assert.equal(hits(null), hitPart, 'nothing locked: what it struck');
  assert.equal(hits({ unit: foe, alive: false }), hitPart, 'one already lost');
  assert.equal(hits({ unit: heavy, alive: true }), hitPart, "another ship's");
  assert.equal(hits(part, true), hitPart, 'a ship whose hardpoints cannot be hit');
  // nothing locked, and no part struck: the nearest key system with no mesh of its own, if it is near enough
  const { DS_NEAR_SYSTEM } = await import('../public/js/game/sfdeepstrike.js');
  const sys = (x, more) => {
    const h = { unit: foe, alive: true, worldPos: o => Object.assign(o, { x, y: 0, z: 0 }), ...more };
    h.route = more?.route || h;
    return h;
  };
  const near = (list, { meshes = [], part = null, craft = true, noHp = false, aimed = null } = {}) => {
    const was = w.damage;
    let got = null;
    w.damage = (t, n, o) => (got = o.hp);
    Object.assign(foe, { sfSystems: list, hpColl: meshes.map(hp => ({ hp })), sfNoHp: noHp });
    Object.assign(w, { _hitters: [foe], strikeAlong: 0, strikePart: part });
    w.shotStruck({ team: A.team, x: 0, y: 0, z: 0, def: MISSILE, fx: {}, damage: 1, from: craft ? from : null, target: aimed ? foe : null, targetHp: aimed }, 0, 0, 0, 0);
    w.damage = was;
    Object.assign(foe, { sfSystems: undefined, hpColl: null, sfNoHp: false });
    return got;
  };
  const [at, edge, far] = [sys(60), sys(DS_NEAR_SYSTEM), sys(DS_NEAR_SYSTEM + 1)];
  assert.equal(near([edge, at]), at, 'the nearest');
  assert.equal(near([edge]), edge, 'as far as that');
  assert.equal(near([far]), null, 'and no further');
  assert.equal(near([sys(10, { alive: false }), edge]), edge, 'not one already lost');
  assert.equal(near([sys(10, { route: {} })]), null, 'nor one that is part of another');
  assert.equal(near([at], { meshes: [at] }), null, 'nor one with its own mesh, which a shot has to strike');
  assert.equal(near([at], { part: hitPart }), hitPart, 'a part struck is the part hit');
  assert.equal(near([at], { aimed: edge }), edge, 'and the one aimed at comes first');
  assert.equal(near([at], { craft: false }), null, "a ship's shots are as they were");
  assert.equal(near([at], { noHp: true }), null, 'and so is a ship whose hardpoints cannot be hit');
}
// 7. A pilot's unguided torpedo or missile does its damage by what it hits: a fighter, a ship, or a turret (which has no
// hardpoints). A guided torpedo does its own.
{
  const D7 = await import('../public/js/game/sfdefs.js');
  const dealt = (byHit, hit) => {
    const was = w.damage;
    let got = null;
    w.damage = (t, n) => (got = n);
    w.projectileImpact = () => {}; // (only the damage: these targets are stand-ins)
    Object.assign(w, { _hitters: [hit], strikeAlong: 0, strikePart: null });
    w.shotStruck({ team: A.team, x: 0, y: 0, z: 0, def: TORP, fx: {}, damage: 7, mult: 2, target: null, targetHp: null, byHit }, 0, 0, 0, 0);
    delete w.projectileImpact;
    w.damage = was;
    return got;
  };
  const by = { craft: 45, ship: 95, turret: 220 },
    ship = { player: B, isFighter: false, hardpoints: [{}] },
    turret = { player: B, isFighter: false, hardpoints: [] };
  assert.deepEqual([foe, ship, turret].map(h => dealt(by, h)), [90, 190, 440], 'by what it hits (and its own multiplier)');
  assert.deepEqual([foe, ship].map(h => dealt(null, h)), [7, 7], 'a guided one does its own');
  // through the pilot's own button: every craft in the roster that carries them
  const checked = { torpedo: 0, missile: 0 };
  for (const key of new Set(fleets.flatMap(f => f.roster.map(r => r.key)))) {
    if (!db.type(key)) continue;
    const q = w.spawn(db.type(key), A, 0, 0, 0),
      u = q.fighters ? q.fighters[0] : q,
      caps = D7.starfighterCapabilities(u);
    if (caps.canTorp) {
      put(u, 0, 0);
      const spot = { x: 2000, y: 0, z: Z, free: true, hitRadius: 0, speed: 0, heading: 0 };
      u.direct = { battlefront: true, sFoils: true, fireTorp: true, torpDumbfire: true, target: spot, spot };
      if (u.squad) u.squad.direct = u.direct;
      w.possessedEntityId = u.id;
      u.fstate = { mode: 'attack', torpAmmo: 6, torpCd: 0 };
      clear();
      w.time += 10;
      w.sfFireWeapons(u, DT);
      const p = w.projectiles.find(x => !x.dead && x.missile),
        missile = caps.ordnanceKind === 'missile';
      assert(p?.byHit, `${key}: an unguided ${caps.ordnanceKind} goes by what it hits`);
      assert.equal(p.byHit.craft, missile ? 42 : 45, `${key}: against a fighter`);
      assert.equal(p.byHit.ship, caps.profile.torpCapDmg || (missile ? 60 : 140), `${key}: against a ship`);
      checked[missile ? 'missile' : 'torpedo']++;
    }
    w.possessedEntityId = null;
    for (const x of q.fighters || [q]) x.dead = true;
    w.units = w.units.filter(x => !x.dead);
    clear();
  }
  assert(checked.torpedo > 0, 'torpedoes were fired');
  console.log(`  ${GAME}: unguided shots checked`, JSON.stringify(checked));
}
// 8. An AI pilot's missile does a fighter what a player's does; its torpedo does what the difficulty says. Outside
// these modes both do the latter.
{
  const D8 = await import('../public/js/game/sfdefs.js'),
    mode = w.starfighterMode,
    launch = w.launch,
    checked = { torpedo: 0, missile: 0 };
  for (const key of new Set(fleets.flatMap(f => f.roster.map(r => r.key)))) {
    if (!db.type(key)) continue;
    const q = w.spawn(db.type(key), A, 0, 0, 0),
      u = q.fighters ? q.fighters[0] : q,
      caps = D8.starfighterCapabilities(u);
    if (caps.canTorp) {
      const missile = caps.ordnanceKind === 'missile';
      for (const sf of [mode, null]) {
        let shot = null;
        put(u, 0, 0);
        // (a craft without the chance to fire one is given another go: a bomber rarely spends one on a fighter)
        for (let i = 0; i < 400 && !shot; i++) {
          Object.assign(foe, { x: 900, y: 0, z: Z, dead: false, cloaked: false });
          u.fstate = { mode: 'attack', aiTorpCd: 0, fireAt: foe };
          w.starfighterMode = sf;
          w.launch = (proj, by, at, hp, x, y, z, type, off, opts) => {
            if (by === u && at === foe && opts && /TORP|MISSILE/i.test(proj.name) && opts.range === 2100) shot = opts;
            return false;
          };
          w.sfFireWeapons(u, DT);
        }
        w.launch = launch;
        w.starfighterMode = mode;
        assert(shot, `${key}: the AI fired its ${caps.ordnanceKind}${sf ? '' : ' outside the modes'}`);
        assert.equal(shot.damage, sf && missile ? 42 : 45, `${key}: its ${caps.ordnanceKind}${sf ? '' : ' outside the modes'}`);
      }
      checked[missile ? 'missile' : 'torpedo']++;
    }
    for (const x of q.fighters || [q]) x.dead = true;
    w.units = w.units.filter(x => !x.dead);
    clear();
  }
  assert(checked.torpedo > 0, 'torpedoes were fired');
  console.log(`  ${GAME}: AI ordnance checked`, JSON.stringify(checked));
}
// 9. A starfighter's rockets hit shields as its missiles do, and its bombs go through them as its torpedoes do, fired
// at a craft or dropped on a point; a ship's are as its game's data has them, and so is any shot outside these modes.
{
  const of = re => [...db.types.values()].find(t => re.test(t.name) && t.has?.('Projectile_Damage'));
  const rocket = of(/^PROJ_.*ROCKET/i),
    bomb = of(/^PROJ_.*BOMB/i);
  const ship = { isFighter: false };
  const own = p => p.bool('Projectile_Does_Shield_Damage', true);
  let n = 0;
  for (const [proj, through] of [[rocket, false], [bomb, true], [TORP, true], [MISSILE, false]]) {
    if (!proj) continue;
    n++;
    assert.equal(O.craftShields(from, proj), !through, `${proj.name} from a starfighter`);
    assert.equal(O.craftShields(ship, proj), null, `${proj.name} from a ship`);
    // (what sim.js launch hands it, as it does every shot in these modes)
    const made = { from, def: proj, shields: !through === false, missile: false };
    O.armOrdnance(made);
    assert.equal(made.shields, !through, `${proj.name} fired by a starfighter`);
    w.time += 10;
    w.launchPoint(proj, from, from.x, from.y, from.z, foe.x, foe.y, foe.z);
    assert.equal(w.projectiles.at(-1).shields, !through, `${proj.name} dropped by a starfighter`);
    clear();
    const mode = w.starfighterMode;
    w.starfighterMode = null;
    w.launchPoint(proj, from, from.x, from.y, from.z, foe.x, foe.y, foe.z);
    assert.equal(w.projectiles.at(-1).shields, own(proj), `${proj.name} outside the modes`);
    w.starfighterMode = mode;
    clear();
  }
  assert(rocket || bomb, 'the game has rockets or bombs');
  console.log(`  ${GAME}: rockets and bombs checked (${[rocket?.name, bomb?.name].filter(Boolean).join(', ')})`);
}
// 10. A Hero squadron cut to our size still has its named pilot, and that pilot leads it.
{
  let n = 0;
  for (const r of fleets.flatMap(f => f.roster.filter(r => r.hero))) {
    const t = db.type(r.key),
      named = t?.list('Squadron_Units').find(x => db.type(x)?.bool('Is_Named_Hero'));
    if (!named) continue;
    const q = w.spawn(t, A, 0, 0, 0),
      crew = (q.fighters || [q]).map(u => u.type.name);
    assert.ok(crew.includes(named), `${r.key}: ${named} flies`);
    if (crew.length < t.list('Squadron_Units').length) assert.equal(crew[0], named, `${r.key}: and leads`);
    for (const x of q.fighters || [q]) x.dead = true;
    w.units = w.units.filter(x => !x.dead);
    n++;
  }
  console.log(`  ${GAME}: ${n} Hero squadrons with a named pilot checked`);
}
// 10. A starfighter's missile, fired straight, tracks a craft only inside its very small cone (TRACK): one a little off
// its line it turns onto and hits, one further off it never sees, and one that breaks out of the cone it loses.
{
  const { TRACK } = await import('../public/js/game/sfordnance.js');
  w.possessedIds.clear();
  w.possessedEntityId = 0;
  const shoot = (off, breaks = false) => {
    clear();
    put(from, 0, 0);
    put(foe, 900, off);
    put(heavy, -5000, 5000); // (out of the way)
    w.unitGridN = Infinity; // (units moved by hand: no grid of where they are)
    if (!w.units.includes(foe)) w.units.push(foe);
    const h0 = foe.health;
    const p = fire(MISSILE, { x: 900, y: 0, z: Z, free: true }, null, { range: 2400, damage: 10, dumbfire: true, forward: 0, pitch: 0 });
    assert(p.tracking && !p.tracking.t, 'a missile fired at no craft tracks, and has nothing yet');
    for (let i = 0; i < 90 && w.projectiles.includes(p); i++) {
      if (breaks && p.tracking.t) foe.y += 25; // (hard across its path, once it is tracked)
      step();
    }
    return foe.health < h0;
  };
  const inside = Math.round(900 * Math.tan(Math.acos(TRACK.cone)) * 0.5),
    outside = Math.round(900 * Math.tan(Math.acos(TRACK.cone)) * 2.5);
  assert(inside > foe.collBall * 1.5, 'the cone reaches past what a straight shot hits');
  assert(shoot(inside), `one ${inside} off its line it tracks and hits`);
  assert(!shoot(outside), `one ${outside} off it never sees`);
  assert(!shoot(inside, true), 'one that breaks hard across its path it loses');
}
// A strike's torpedo takes at most a middling hardpoint's worth of hull from a ship with no hardpoints to lose, whatever
// side it is on. A ship that has them, or one of a Fleet Battle's, takes all of it.
{
  const { strikeHitLimit, pilotArmor } = await import('../public/js/game/sfshipguns.js');
  const type = TORP.str('Damage_Type'),
    ship = new S.Unit(w, db.type(corvettes[0]), B, 0, 0, 0),
    lands = amount => amount * (pilotArmor(ship, from, TORP, type, false) ?? db.damageMod(type, ship.armor)),
    limit = amount => strikeHitLimit(ship, from, TORP, type, amount),
    big = 1000 / lands(1);
  ship.hpDriven = false;
  assert(Math.abs(limit(big) * lands(big) - 330) < 0.01, 'a strong torpedo does 330 to a ship with no hardpoints');
  assert.equal(limit(big / 10), 1, 'a weak one does all of its own damage');
  ship.sfNoHp = true;
  assert.equal(limit(big), 1, "a Fleet Battle's ship has no such limit");
  ship.sfNoHp = undefined;
  ship.hpDriven = true;
  assert.equal(limit(big), 1, 'nor has a ship with hardpoints');
}
console.log(`sf ordnance, ${GAME}: ok (${corvettes.length} corvettes)`);
process.exit(0);
