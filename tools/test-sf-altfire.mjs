// Alternate fire in the Starfighter modes (sfaltfire.js), in the base game and each supported mod that is installed:
// every craft of every side has one, and those fired by the guns do what ALT_FIRE says, for a pilot and an AI pilot.
// `node tools/test-sf-altfire.mjs <mod id>` runs one mod.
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
  console.log(`sf altfire: ok (${have.join(', ')})`);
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
const D = await import('../public/js/game/sfdefs.js');
const { normalizeSquadStats } = await import('../public/js/game/sfstats.js');
const { ALT_FIRE, CHARGE_LEAST, CHARGE_TIME, MOST_BOLTS, altFireOf, sfAltFire } = await import('../public/js/game/sfaltfire.js');
const { HEAT, heatOf, gunsLocked, lockGuns } = await import('../public/js/game/sfheat.js');

const DT = 1 / 30;
const factions = GAME === 'base' ? ['Rebel', 'Empire', 'Underworld'] : Object.keys(F.SF_SOURCES[GAME].factions).map(k => db.faction(k)?.name || k).filter(f => F.sfFactionOffer(f).ok);
assert(factions.length > 1, 'factions to check');
const keys = [...new Set(factions.flatMap(f => { const l = F.fleetForFaction(f); return [...l.roster.map(r => r.key), ...l.aiFighters, ...l.aiBombers]; }))].filter(k => db.type(k));
const names = new Set(), seen = new Set();
for (const k of keys) S.modelsForType(db.type(k), null, names, seen);
await preloadModels([...names].filter(Boolean));
const nothing = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : nothing), apply: () => undefined });
S.resetEntityIds();
seedSim(3);
const w = new S.World({ scene: new THREE.Scene(), fx: nothing, audio: nothing, map: await loadMap(dynamicName('large', 7)) });
Object.assign(w, { modelOpts: { headless: true }, artReady: () => true, fotgAI: true, onEvent: () => {} });
const [A, B] = factions.slice(0, 2).map((f, i) => w.addPlayer(new S.Player(i, w.addTeam(new S.Team(i, f)), { human: !i, credits: 0, color: new THREE.Color(1), difficulty: 'hard', name: 'P' + i })));
w.starfighterMode = new StarfighterMode(w, 'flash_action');
for (const u of [...w.units]) w.removeUnit(u);
w.units.length = 0;
const found = { linked: 0, ion: 0, ordnance: 0 };
const clear = () => { for (const p of w.projectiles) p.dead = true; w.updateProjectiles(DT); w.projectiles.length = 0; };
for (const key of keys) {
  const q = w.spawn(db.type(key), A, 0, 0, 0);
  normalizeSquadStats(q);
  const u = q.fighters ? q.fighters[0] : q,
    caps = D.starfighterCapabilities(u),
    alt = sfAltFire(u);
  assert.equal(altFireOf(u.type), alt, `${key}: the Hangar card says what it fires`);
  assert(alt ? !caps.canTorp : caps.canTorp && caps.torpMax > 0, `${key}: torpedoes, missiles or another alternate fire, and one only (${alt}, ${caps.canTorp} ${caps.torpMax})`);
  found[alt || 'ordnance']++;
  if (alt) {
    const rule = ALT_FIRE[alt];
    Object.assign(u, { x: 0, y: 0, z: 900, heading: 0, pitch: 0, roll: 0, hyper: null, speed: 0 });
    u.fstate = { mode: 'attack' };
    const foe = { x: 600, y: 0, z: 900, speed: 0, heading: 0, free: true, hitRadius: 0 };
    w.time += 20;
    const shots = () => w.projectiles.filter(p => !p.dead);
    clear();
    assert(w.fireAlt(u, alt, foe, rule.every), `${key}: it fires`);
    const made = shots();
    assert(made.length >= 1 && made.length <= MOST_BOLTS, `${key}: one bolt a muzzle (${made.length})`);
    const total = made.reduce((n, p) => n + p.damage, 0);
    assert(Math.abs(total - rule.damage) < 0.5, `${key}: ${total} damage in all, not ${rule.damage}`);
    assert(made.every(p => /ION/i.test(p.def.name) === (alt === 'ion')), `${key}: ${made[0].def.name} for ${alt}`);
    // let go at once, it does only CHARGE_LEAST of that, and heats the guns that much less
    {
      const was = { ...u.fstate };
      u.fstate = { mode: 'attack' };
      clear();
      w.time += 20;
      assert(w.fireAlt(u, alt, foe, rule.every, 0), `${key}: it fires uncharged`);
      const tap = shots().reduce((n, p) => n + p.damage, 0);
      assert(Math.abs(tap - rule.damage * CHARGE_LEAST) < 0.5, `${key}: uncharged, ${tap} damage, not ${rule.damage * CHARGE_LEAST}`);
      assert(Math.abs(heatOf(u, w.time) - rule.heat * CHARGE_LEAST) < 0.01, `${key}: and its share of the heat`);
      u.fstate = was;
      w.time += 20;
      clear();
      u.fstate.heat = null;
      assert(w.fireAlt(u, alt, foe, rule.every), `${key}: it fires again`);
    }
    assert.equal(u.fstate.altCd, rule.every, `${key}: ready again in its time`);
    assert(Math.abs(heatOf(u, w.time) - rule.heat) < 0.01, `${key}: its heat, and no more (${heatOf(u, w.time)})`);
    // The button, held down, as a pilot in this craft: one shot, then none until it is ready; none from hot guns.
    q.direct = u.direct = { battlefront: true, fireTorp: true, torpDumbfire: true, target: foe, spot: foe, firing: false };
    w.possessedEntityId = u.id;
    assert(w.isPossessed(u), `${key}: flown by this page's pilot`);
    Object.assign(u.fstate, { altCd: 0, heat: null, fireAt: null });
    const run = secs => {
      let n = 0;
      for (let t = 0; t < secs - 1e-6; t += DT) {
        clear();
        (u.squad ? u.squad.direct : u.direct).fireTorp = true;
        w.time += DT;
        w.sfFireWeapons(u, DT);
        if (shots().length) n++;
      }
      return n;
    };
    assert.equal(run(rule.every - 0.2), 1, `${key}: one shot until it is ready again`);
    assert.equal(run(0.5), 1, `${key}: and then another`);
    u.fstate.altCd = 0;
    lockGuns(u, w.time);
    assert.equal(run(HEAT.lock - 0.3), 0, `${key}: none while the guns are too hot`);
    w.netCopy = true;
    w.time += 5;
    u.fstate.altCd = 0;
    assert.equal(run(0.3), 0, `${key}: a joined pilot's page leaves it to the host`);
    w.netCopy = false;
    // its main guns are lasers when its ion cannons are its alternate fire
    if (alt === 'ion' && !u.weapon) {
      clear();
      u.fstate.hpLaserCd = 0;
      u.fstate.heat = null;
      w.firePlayerHardpointLasers(u, DT, foe, u.fstate);
      assert(shots().length && shots().every(p => !/ION/i.test(p.def.name)), `${key}: its main guns fire lasers`);
    }
    w.possessedEntityId = null;
    u.direct = null;
    if (u.squad) u.squad.direct = null;
    // an AI pilot: one at a craft close ahead (an ion shot only at shields), none at one behind or far off
    const t = w.spawn(db.type(keys[0]), B, 0, 0, 0),
      v = t.fighters ? t.fighters[0] : t;
    const ai = (x, shield) => {
      clear();
      Object.assign(v, { x, y: 0, z: 900, speed: 0, hyper: null, shield, heading: 0 });
      Object.assign(u.fstate, { altCd: 0, heat: null, mode: 'attack', altFrom: null });
      w.time += 20;
      // (it charges first: nothing the moment it has a shot, then the shot once charged)
      w.aiAltFire(u, alt, v, u.fstate);
      if (shots().length) return 'at once';
      w.time += CHARGE_TIME;
      w.aiAltFire(u, alt, v, u.fstate);
      return shots().length > 0;
    };
    assert.equal(ai(500, 20), true, `${key}: an AI pilot charges it, then fires it`);
    assert(u.fstate.altCd > 0, 'and waits');
    assert(!ai(-500, 20) && !ai(2500, 20), `${key}: not at one behind or far off`);
    assert.equal(ai(500, 0), alt === 'linked', `${key}: an ion shot is for shields`);
    for (const x of t.fighters || [t]) x.dead = true;
  }
  for (const x of q.fighters || [q]) x.dead = true;
  w.units = w.units.filter(x => !x.dead);
}
// ion cannons alone, or beside lasers, are an ion shot; torpedoes or missiles come first; lasers alone are a linked one
assert(found.linked > 0 && found.ordnance > 0, 'both kinds are flown');
console.log(`sf altfire, ${GAME}: ok (${keys.length} craft: ${found.ordnance} torpedoes or missiles, ${found.linked} linked, ${found.ion} ion)`);
process.exit(0);
