// Heroes in the Starfighter modes (sfheroabilities.js, sffactions.js heroFloor), in the base game and each supported mod
// that is installed: each offered faction's Heroes stay ahead of its other craft, its two Heroes differ, and every Hero
// ability is held to its rule (how long it lasts, how soon it is back, what it does) and does it when fired.
// `node tools/test-sf-hero-abilities.mjs <mod id>` runs one game.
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
  const have = ['base', ...['1976399102', '1125571106', '1770851727', '2712013423', '1397421866', '1886416517', ...REMAKES].filter(id => hasMod(WORKSHOP, id))];
  for (const id of have) execFileSync(process.execPath, [fileURLToPath(import.meta.url), id], { stdio: 'inherit' });
  console.log(`sf hero abilities: ok (${have.join(', ')})`);
  process.exit(0);
}

const archive = openGame(GAME_DIR, GAME === 'base' ? [] : modDirs(WORKSHOP, GAME));
installMegFetch(archive);
const THREE = await import('../public/vendor/three/build/three.module.js');
const { db, loadGameData } = await import('../public/js/gamedata.js');
await loadGameData();
const { loadMap } = await import('../public/js/ted.js');
const { dynamicName } = await import('../public/js/game/dynamicmap.js');
const S = await import('../public/js/game/sim.js');
const { seedSim } = await import('../public/js/game/simrandom.js');
const { StarfighterMode } = await import('../public/js/game/sfmode.js');
const F = await import('../public/js/game/sffactions.js');
const { starfighterProfileForType } = await import('../public/js/game/sfdefs.js');
const { normalizeSquadStats } = await import('../public/js/game/sfstats.js');
const H = await import('../public/js/game/sfheroabilities.js');
const { crash } = await import('../public/js/game/sfcrash.js');

const DT = 1 / 30;
const nothing = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : nothing), apply: () => undefined });
const dps = p => (p.laserDmg || 0) / (p.fireCd || 0.145);
const lead = t => db.type(t.list?.('Squadron_Units')?.[0] || '') || t;
const STATS = ['sfHull', 'sfShield', 'sfShieldRegen', 'sfEffSpeed', 'laserDmg', 'fireCd', 'torpMax', 'ordnanceKind', 'hasAutoTurret', 'yawRate'];

const map = await loadMap(dynamicName('large', 7));
const factions = Object.keys(F.SF_SOURCES[GAME === 'base' ? 'base' : GAME].factions).filter(f => F.sfFactionOffer(f).ok);
assert(factions.length >= 2, 'two factions offered');
let fired = 0;
for (const fac of factions) {
  const roster = F.rosterForFaction(fac),
    heroes = roster.filter(r => r.kind === 'hero'),
    others = roster.filter(r => r.kind !== 'hero').map(r => starfighterProfileForType(lead(db.type(r.key))));
  assert.equal(heroes.length, 2, `${fac}: two Heroes`);
  // 1. Ahead of the side's other craft, and not one profile twice.
  const best = Math.max(...others.map(dps)),
    tough = Math.max(...others.map(p => p.sfHull + (p.sfShield || 0)));
  const profs = heroes.map(r => starfighterProfileForType(lead(db.type(r.key))));
  for (const [i, p] of profs.entries()) {
    assert(dps(p) >= best * 1.3 - 0.05, `${heroes[i].key}: guns ${dps(p).toFixed(0)} a second against the side's best ${best.toFixed(0)}`);
    assert(p.sfHull + (p.sfShield || 0) >= tough * 4 - 1, `${heroes[i].key}: hull and shields ${p.sfHull + p.sfShield} against the toughest ${tough}`);
  }
  assert(STATS.some(k => profs[0][k] !== profs[1][k]), `${fac}: its two Heroes fly differently`);

  // 2. Each Hero's abilities, fired by its pilot's key.
  for (const r of heroes) {
    if (process.env.ONLY && r.key !== process.env.ONLY) continue;
    S.resetEntityIds();
    seedSim(5);
    const w = new S.World({ scene: new THREE.Scene(), fx: nothing, audio: nothing, map });
    Object.assign(w, { modelOpts: { headless: true }, artReady: () => true, fotgAI: true, onEvent: () => {} });
    const foeFac = factions.find(f => f !== fac);
    const [A, B] = [fac, foeFac].map((f, i) => w.addPlayer(new S.Player(i, w.addTeam(new S.Team(i, f)), { human: !i, credits: 0, color: new THREE.Color(1), difficulty: 'medium', name: 'P' + i })));
    w.starfighterMode = new StarfighterMode(w, 'flash_action');
    w.starfighterMode.update = () => {};
    for (const x of [...w.units]) w.removeUnit(x);
    w.units.length = 0;
    const sq = w.spawn(db.type(r.key), A, 0, 0, 0);
    normalizeSquadStats(sq, true);
    const crew = sq.fighters || [sq],
      u = crew[0];
    for (const f of crew.slice(1)) f.dead = true;
    const foeKey = F.rosterForFaction(foeFac).find(x => x.kind === 'multirole').key,
      fq = w.spawn(db.type(foeKey), B, 600, 0, 0),
      foe = (fq.fighters || [fq])[0];
    for (const f of (fq.fighters || []).slice(1)) f.dead = true;
    w.units = w.units.filter(x => !x.dead);
    for (const x of [u, foe]) Object.assign(x, { z: 100, pitch: 0, roll: 0, hyper: null, speed: 0, spawnProtectUntil: 0 });
    const D = Object.assign(S.directState(), { battlefront: true, throttle: 0 });
    if (u.squad) u.squad.direct = D;
    else u.direct = D;
    u.sfPiloted = true;
    w.setPossessed(A, u.id);
    w.update(DT);
    const list = H.heroAbilities(u);
    for (const st of u.abilities) if (H.SF_HERO_RULES[st.def.kind]) assert(st.def.sfHero, `${r.key}: ${st.def.kind} held to its rule`);
    const press = async (at = foe) => {
      D.target = at;
      D.heroAbility = true;
      w.update(DT);
      D.heroAbility = false;
      w.update(DT);
    };
    for (const st of list) {
      const rule = H.SF_HERO_RULES[st.def.kind],
        k = st.def.kind;
      if (rule.dur) assert(st.def.duration <= rule.dur + 1e-9 && st.def.duration > 0, `${r.key}: ${k} lasts ${st.def.duration}`);
      assert(st.def.recharge >= rule.rech, `${r.key}: ${k} comes back in ${st.def.recharge}`);
      // (the others out of the way, so the key fires this one)
      for (const o of list) if (o !== st) Object.assign(o, { cooldown: 999, active: false });
      Object.assign(st, { cooldown: 0, active: false });
      Object.assign(u, { health: u.maxHealth, shield: u.maxShield, dead: false });
      Object.assign(foe, { health: foe.maxHealth, shield: foe.maxShield, dead: false, x: k === 'HARMONIC_BOMB' ? u.x - 150 : u.x + 600, y: u.y });
      if (!foe.dead && !w.units.includes(foe)) w.units.push(foe);
      const foeBefore = foe.health + foe.shield;
      // (a Lucky Shot at a ship: some games keep it for ships)
      const ship = k === 'LUCKY_SHOT' ? w.spawn(db.type(F.fleetForFaction(foeFac).escort), B, 900, 0, 0) : null;
      if (ship) ship.z = 100;
      const shipBefore = ship ? ship.health + (ship.shield || 0) : 0;
      // (one aimed at a target says why it cannot go off, and the key passes over it then)
      if (st.def.target === 'unit') {
        assert.equal(H.heroAbilityBlock(u, k, null), 'LOCK A TARGET', `${r.key}: ${k} without a target`);
        assert.equal(H.heroAbilityBlock(u, k, ship || foe), '', `${r.key}: ${k} at a target in reach`);
        const far = ship || foe,
          was = far.x;
        far.x = u.x + 5000;
        assert.equal(H.heroAbilityBlock(u, k, far), 'OUT OF RANGE', `${r.key}: ${k} at a target out of reach`);
        assert.equal(H.useHeroAbility(w, u, far), null, `${r.key}: the key passes over ${k} out of reach`);
        assert(!st.active && !(st.cooldown > 0), `${r.key}: ${k} is still ready`);
        far.x = was;
      }
      await press(ship || foe);
      const pressedAt = w.time;
      fired++;
      if (rule.dur) assert(st.active, `${r.key}: ${k} is on after the key`);
      else assert(st.cooldown >= rule.rech - 1, `${r.key}: ${k} went off and is coming back`);
      if (k === 'INVULNERABILITY') {
        const h = u.health + u.shield;
        w.damage(u, 500, { damageType: 'Damage_Default', attacker: B, from: foe });
        assert.equal(u.health + u.shield, h, 'Plot Armor: no weapon damage');
        u.fstate.crashSafeUntil = 0;
        assert(crash(w, u, 300) && u.health + u.shield < h, 'Plot Armor: a crash still hurts');
      }
      if (ship) {
        for (let i = 0; i < 150 && ship.health + (ship.shield || 0) >= shipBefore; i++) w.update(DT);
        assert(ship.health + (ship.shield || 0) < shipBefore, 'Lucky Shot: it hits');
        w.removeUnit(ship);
        w.units = w.units.filter(x => x !== ship);
      }
      if (k === 'POWER_TO_WEAPONS') assert.equal(u.mods.gunRate, rule.gunRate, 'Rapid Fire: the guns fire faster');
      if (k === 'TURBO') assert.equal(u.mods.speed, rule.speed, 'SLAM: faster');
      if (k === 'STEALTH') {
        assert(u.cloaked, 'Stealth hides it');
        D.firing = true;
        w.update(DT);
        D.firing = false;
        assert(!u.cloaked, 'and firing ends it');
      }
      if (k === 'HARMONIC_BOMB') {
        for (let i = 0; i < 90 && foe.health + foe.shield >= foeBefore && !foe.dead; i++) w.update(DT);
        const took = foeBefore - (foe.health + foe.shield);
        assert(foe.dead || (took > 0 && took <= rule.damage * 1.01 + 1), `Seismic Charge: ${took.toFixed(0)} to a craft in reach`);
      }
      // it ends in its time, and the key does nothing more until it is back
      for (let t = 0; t < (st.def.duration || 0) + 0.5; t += DT) w.update(DT);
      assert(!st.active, `${r.key}: ${k} ends`);
      const wait = st.cooldown;
      assert(wait > rule.rech - (w.time - pressedAt) - 1, `${r.key}: ${k} is recharging (${wait.toFixed(0)} s)`);
      await press(ship ? null : foe);
      assert(!st.active && st.cooldown <= wait, `${r.key}: ${k} cannot be fired again while it recharges`);
      if (k === 'INVULNERABILITY') {
        const h = u.health + u.shield;
        w.damage(u, 50, { damageType: 'Damage_Default', attacker: B, from: foe });
        assert(u.health + u.shield < h, 'Plot Armor over: hurt again');
      }
    }
    console.log(`  ${GAME} ${fac} ${r.key}: ${list.map(st => `${st.def.kind} ${st.def.duration || 0}/${st.def.recharge}s`).join(', ') || 'no ability'}`);
  }
}
console.log(`  ${GAME}: ${fired} Hero abilities fired and held to their rules`);
