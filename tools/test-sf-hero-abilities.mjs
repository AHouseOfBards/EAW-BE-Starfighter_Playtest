// Heroes in the Starfighter modes (sfheroabilities.js, sffactions.js heroFloor), in the base game and each supported mod
// that is installed: each offered faction's Heroes stay ahead of its other craft, its two Heroes differ, and every Hero
// has an ability with its own name (sfherokits.js), held to its rule (how long it lasts, how soon it is back, what it
// does), that does it when fired and shows a joined page what it is.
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
  const have = ['base', ...['1976399102', '1129810972', '1125571106', '1770851727', '2712013423', '1397421866', '1886416517', '1463042552', ...REMAKES].filter(id => hasMod(WORKSHOP, id))];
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
const { heroWarning } = await import('../public/js/game/sfherohud.js');
const { heroKit, kitKeys } = await import('../public/js/game/sfherokits.js');
const { stockOrdnance } = await import('../public/js/game/sfordnance.js');
const { encodeRef } = await import('../public/js/game/sfnetwire.js');
const { heroSamples, heroSounds } = await import('../public/js/game/sfherosound.js');
const { drawHeroFx } = await import('../public/js/game/sfherofx.js');
const { crash } = await import('../public/js/game/sfcrash.js');

const DT = 1 / 30;
const nothing = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : nothing), apply: () => undefined });
const dps = p => (p.laserDmg || 0) / (p.fireCd || 0.145);
const lead = t => db.type(t.list?.('Squadron_Units')?.[0] || '') || t;
const STATS = ['sfHull', 'sfShield', 'sfShieldRegen', 'sfEffSpeed', 'laserDmg', 'fireCd', 'torpMax', 'ordnanceKind', 'hasAutoTurret', 'yawRate'];

const map = await loadMap(dynamicName('large', 7));
const factions = Object.keys(F.SF_SOURCES[GAME === 'base' ? 'base' : GAME].factions).filter(f => F.sfFactionOffer(f).ok);
assert(factions.length >= 2, 'two factions offered');
// Every sound of ours is a sound: heard, not over full, and quiet again at its end.
for (const n of heroSounds) {
  const v = heroSamples(n),
    peak = v.reduce((m, x) => Math.max(m, Math.abs(x)), 0),
    last = v.slice(-40).reduce((m, x) => Math.max(m, Math.abs(x)), 0);
  assert(v.every(Number.isFinite) && peak > 0.05 && peak <= 1 && last < 0.05, `sound ${n}: peak ${peak.toFixed(2)}, end ${last.toFixed(2)}`);
}
let fired = 0;
const kitsSeen = new Set(),
  source = F.sfSource(),
  hits = (v, n) => v.health + v.shield < n - 0.5;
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
  assert(H.heroAbilityNames(heroes[0].key)[0] !== H.heroAbilityNames(heroes[1].key)[0], `${fac}: its two Heroes have abilities of their own`);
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
    // (a page that shows the battle: what it draws and what it plays, each step. The battle itself does neither: it runs
    // on a thread with no picture and no sound)
    const page = { drawn: 0, heard: [] },
      flown = () => w.units.find(x => x.id === w.possessedEntityId),
      batch = {
        add(...a) {
          page.drawn++;
          assert(a.every(v => v === undefined || Number.isFinite(v)), `${r.key}: ${flown()?.sfHeroOn?.map(e => e.k)} is drawn with numbers (${a.slice(0, 5)})`);
        }
      },
      view = { sfFx: { fire: batch, smoke: batch }, sprites: batch, camera: new THREE.PerspectiveCamera(), abilityFx: () => page.drawn++ },
      step = w.update.bind(w);
    view.camera.position.set(-60, 40, 150);
    view.camera.up.set(0, 0, 1);
    view.camera.lookAt(0, 0, 100);
    view.camera.updateMatrixWorld();
    w.update = dt => {
      step(dt);
      const was = w.audio;
      w.audio = { playAt: (p, name, x, y, from, z) => page.heard.push([name, x, y, z]) };
      drawHeroFx(view, w, view.camera.position);
      for (const b of view.sfHeroLight.batches) {
        page.drawn += b.count;
        assert(b.arrays.every(A => A.subarray(0, b.count * 4).every(Number.isFinite)), `${r.key}: ${flown()?.sfHeroOn?.map(e => e.k)} is drawn with numbers (${b.mesh.material.name})`);
      }
      w.audio = was;
    };
    w.onEvent = (name, d) => name === 'sfSeismic' && (w.seismicBlasts ||= []).push({ ...d, at: w.time });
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
    normalizeSquadStats(fq);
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
    assert(list.length, `${r.key} has an ability`);
    assert(heroKit(source, r.key), `${r.key} is listed in sfherokits.js`);
    kitsSeen.add(r.key.toUpperCase());
    assert.deepEqual(list.map(st => st.def.kind), H.heroAbilityKinds(r.key), `${r.key}: the Hangar names what the key fires`);
    for (const st of list) assert(st.def.label && !/_/.test(st.def.label), `${r.key}: ${st.def.kind} has a name (${st.def.label})`);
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
      if (rule.dur && k !== 'SF_BUZZ') assert(st.def.duration <= rule.dur + 1e-9 && st.def.duration > 0, `${r.key}: ${k} lasts ${st.def.duration}`);
      assert(st.def.recharge >= rule.rech, `${r.key}: ${k} comes back in ${st.def.recharge}`);
      // (the others out of the way, so the key fires this one)
      for (const o of list) if (o !== st) Object.assign(o, { cooldown: 999, active: false });
      Object.assign(st, { cooldown: 0, active: false });
      Object.assign(u, { health: u.maxHealth, shield: u.maxShield, dead: false });
      Object.assign(foe, { health: foe.maxHealth, shield: foe.maxShield, dead: false, x: k === 'HARMONIC_BOMB' ? u.x - 150 : u.x + 600, y: u.y, z: u.z, statuses: [], speed: 0, _lastMissileAt: -99, _lastAiMissileAt: -99 });
      if (u.squad) u.squad.fighters.length = 1;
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
      Object.assign(page, { drawn: 0, heard: [] });
      await press(ship || foe);
      const pressedAt = w.time;
      assert(page.drawn > 0, `${r.key}: ${k} is drawn`);
      const { on, target } = st.def.sfOwn;
      for (const n of [on, target]) if (n) assert(page.heard.some(a => a[0] === n && a.slice(1).every(Number.isFinite)), `${r.key}: ${k}: its game's sound ${n} is played by the page`);
      fired++;
      // (what every page is told: short enough to send, and gone again once it is over)
      if (st.active || rule.fuse || rule.wait || k === 'SF_BUZZ') assert(u.sfHeroOn?.some(e => e.k === k), `${r.key}: ${k} is marked on the Hero`);
      assert(JSON.stringify(encodeRef(u.sfHeroOn || [])).length <= 512, `${r.key}: ${k}'s mark fits`);
      if (st.def.duration) assert(st.active, `${r.key}: ${k} is on after the key`);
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
      if (k === 'POWER_TO_WEAPONS') {
        assert.equal(u.mods.gunRate, rule.gunRate, 'Rapid Fire: the guns fire faster');
        // (whichever way this craft's guns are made: shots in 3 s with the trigger held, at the usual rate and at this one)
        const shotsAt = rate => {
          const { launch } = w,
            at = w.time;
          let shots = 0;
          w.launch = function (p, from, ...rest) {
            const shot = launch.call(this, p, from, ...rest);
            if (shot && from === u) shots++;
            return shot;
          };
          u.mods.gunRate = rate;
          Object.assign(D, { target: foe, spot: foe, firing: true });
          for (let i = 0; i < 90; i++) {
            u.fstate.heat = null;
            u.fstate.fireAt = foe;
            w.sfFireWeapons(u, DT);
            w.time += DT;
          }
          Object.assign(D, { target: null, spot: null, firing: false });
          Object.assign(w, { launch, time: at });
          return shots;
        };
        const usual = shotsAt(1),
          rapid = shotsAt(rule.gunRate);
        assert(usual > 0 && rapid > usual * 1.15, `${r.key}: Rapid Fire: ${rapid} shots in 3 s, ${usual} without it`);
      }
      if (k === 'TURBO') assert.equal(u.mods.speed, rule.speed, 'SLAM: faster');
      if (k === 'STEALTH') {
        assert(u.cloaked, 'Stealth hides it');
        // (it shakes off a torpedo already flying at it, which finds nothing else hidden, and an enemy's hold on it)
        const torp = stockOrdnance('torpedo'),
          clear = { x: foe.x, y: foe.y, z: foe.z };
        Object.assign(foe, { x: u.x - 700, y: u.y, z: u.z });
        assert(torp && w.launch(torp, foe, u, null, foe.x, foe.y, foe.z, torp.str('Damage_Type'), null, { range: 2100, damage: 1 }), 'a torpedo is on its way');
        const shot = w.projectiles.at(-1);
        assert(shot.homing && shot.target === u, 'and homes in on it');
        w.update(DT);
        assert.equal(shot.target, null, 'Stealth shakes off a torpedo in flight');
        Object.assign(foe, clear);
        // (and a ship's guns let go of it, once no enemy is near enough to make it out)
        const guns = w.spawn(db.type(F.fleetForFaction(foeFac).escort), B, 900, 0, 0);
        guns.hyper = null;
        guns.z = u.z;
        let hp = null;
        for (const d of [900, 600, 400])
          for (const h of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
            if (hp) break;
            Object.assign(guns, { x: u.x + d, y: u.y, heading: h });
            hp = (guns.hardpoints || []).find(q => q.isWeapon && q.alive && w.canBear(guns, q, u)) || null;
          }
        assert(hp, `${r.key}: a gun of ${guns.type.name} bears on it`);
        guns.enemies.length = 0;
        Object.assign(hp, { target: u, lookAt: 1e9 });
        assert(w.sfHidden(u) && w.hardpointTarget(guns, hp) !== u, "a ship's guns let go of it");
        u.cloaked = false;
        hp.target = u;
        assert.equal(w.hardpointTarget(guns, hp), u, 'and keep a craft they can see');
        u.cloaked = true;
        w.removeUnit(guns);
        D.firing = true;
        w.update(DT);
        D.firing = false;
        assert(!u.cloaked, 'and firing ends it');
      }
      if (k === 'HARMONIC_BOMB') {
        // (its warning always names it and its distance; BOOST CLEAR only where that helps: not to one that flies at it from far off)
        const told = (x, heading) => {
          const at = { units: [{ player: A, abilities: [{ def: { kind: k, label: 'Seismic' } }], sfHeroOn: [{ k, at: 0, till: 1, x: 0, y: 0, z: 0 }] }], time: 0 };
          return heroWarning(H.heroThreat(at, { player: B, x, y: 0, z: 0, heading, pitch: 0, speed: 140, hitRadius: 8 }));
        };
        assert.deepEqual([told(-350, 0), told(-60, 0), told(350, 0), told(-350, Math.PI), told(-900, 0)], [['SEISMIC · 350m', ''], ['SEISMIC · 60m', 'BOOST CLEAR'], ['SEISMIC · 350m', 'BOOST CLEAR'], ['SEISMIC · 350m', 'BOOST CLEAR'], null], 'Seismic Charge: what each pilot is told');
        for (let i = 0; i < 90 && foe.health + foe.shield >= foeBefore && !foe.dead; i++) w.update(DT);
        const took = foeBefore - (foe.health + foe.shield);
        assert(foe.dead || (took > 0 && took <= rule.damage * 1.01 + 1), `Seismic Charge: ${took.toFixed(0)} to a craft in reach`);
        // (its blast alone: hardest in the middle, least at the last of its reach, nothing past it)
        const blow = far => {
          const o = { isFighter: true, dead: false, targetableUnit: true, hitRadius: 8, player: B, x: u.x + far, y: u.y, z: u.z || 0 },
            hits = [],
            at = { time: 0, units: [o], modelOpts: { headless: true }, damage: (to, d) => hits.push(d) };
          at.delayed = (s, x, y, z, go) => ((at.time += s), go());
          H.seismic(at, u, u.x, u.y, u.z || 0, rule, null);
          return hits;
        };
        assert.deepEqual(blow(0), [rule.damage], 'Seismic Charge: all of it in the middle');
        assert(Math.abs(blow(rule.radius + 7.9)[0] - rule.edge) < 1, 'and its least at the edge');
        assert.deepEqual(blow(rule.radius + 9), [], 'and nothing past it');
        const half = blow(rule.radius / 2 + 8)[0];
        assert(Math.abs(half - (rule.damage + rule.edge) / 2) < 1, `and half way between at half its reach (${half})`);
        // (a ship takes its own, harder, share)
        const warship = [];
        H.seismic({ time: 0, units: [{ isFighter: false, dead: false, targetableUnit: true, hitRadius: 8, player: B, x: u.x, y: u.y, z: u.z || 0 }], modelOpts: { headless: true }, damage: (to, d, o) => warship.push([d, o.damageType]), delayed() {} }, u, u.x, u.y, u.z || 0, rule);
        assert.deepEqual(warship, [[rule.ship[0], 'Damage_Default']], 'Seismic Charge: a ship takes its own share');
      }
      let hold = null;
      const until = async (done, secs) => {
        for (let t = 0; t < secs && !done(); t += DT) {
          if (hold) Object.assign(foe, hold);
          w.update(DT);
        }
        return done();
      };
      if (rule.hold) {
        assert(foe.statuses.some(x => x.kind === rule.hold), `${r.key}: ${k} has hold of it`);
        if (k === 'SF_TRACTOR') assert(foe.mods.speed === rule.speed && foe.mods.turn === rule.turn && rule.speed > 0.4, 'Tractor Beam: the craft it holds is slowed, and still flies');
        assert.equal(H.heroThreat(w, foe)?.kind, k, `${r.key}: ${k} is told to who it has hold of`);
        foe.x = u.x - 300;
        w.update(DT);
        w.update(DT);
        assert(!st.active && foe.mods.speed === 1 && foe.mods.turn === 1 && !foe.statuses.some(x => x.kind === rule.hold), `${r.key}: ${k}: behind it, it is free`);
      }
      if (k === 'SF_EVADE') assert(u.mods.turn === rule.turn && u.mods.speed === 1, 'Evasive Maneuvers: it turns faster, and flies no faster');
      if (k === 'SF_EVADE' || k === 'SENSOR_JAMMING') {
        // (hard to hit, and the pilot who aims at it is told why; only jamming stops locks)
        w.update(DT);
        assert.equal(H.aimSpoil(w, u), rule.miss, `${r.key}: ${k}: hard to hit`);
        assert.equal(w.jammed(u), k === 'SENSOR_JAMMING', `${r.key}: ${k} and locks`);
        Object.assign(foe, { x: u.x - 500, y: u.y, z: u.z, heading: 0, pitch: 0 });
        assert.equal(H.spoiledAhead(w, foe), u, `${r.key}: ${k}: the pilot behind it is told`);
        assert.match(H.aimSpoiled(w, u), k === 'SF_EVADE' ? /^EVADING/ : /^JAMMED/);
        // (a ship that jams, as some games' do, stops locks and no more)
        const by = { isFighter: true, jammedAt: w.time, sfJammedAt: undefined, mods: {} };
        assert(w.jammed(by) && H.aimSpoil(w, by) === 0, "a ship's own jamming spoils no aim");
      }
      if (k === 'SF_SHIELD') {
        u.shield = u.maxShield * 0.5;
        for (let i = 0; i < 30; i++) w.update(DT);
        assert(u.shield > u.maxShield * (0.5 + rule.refill * 0.8) && u.shield <= u.maxShield, 'Boost Shield Power: they go on filling');
      }
      if (k === 'SF_FOCUS' || k === 'SF_CLUSTER' || k === 'SF_CLOUD' || k === 'SF_BUZZ') {
        // (a craft that holds still for it)
        hold = { x: k === 'SF_CLOUD' ? u.x : u.x + 500, y: u.y, z: u.z, speed: 0 };
        assert(await until(() => foe.dead || hits(foe, foeBefore), 6), `${r.key}: ${k} hits`);
        if (k === 'SF_CLOUD' && !foe.dead) assert.equal(H.heroThreat(w, foe)?.kind, k, `${r.key}: ${k} is told to who flies into it`);
        if (k === 'SF_BUZZ') {
          assert(await until(() => foe.statuses.some(x => x.kind === 'SF_BUZZ'), 1), 'Buzz Droids: on its hull');
          await until(() => false, 2);
          const h = foe.health + foe.shield;
          // (it boosts, whatever its own pilot would do)
          Object.defineProperty(foe.fstate, 'boostBlend', { get: () => 1, set() {}, configurable: true });
          await until(() => !foe.statuses.some(x => x.kind === 'SF_BUZZ'), rule.shake + 0.3);
          Object.defineProperty(foe.fstate, 'boostBlend', { value: 0, writable: true, configurable: true });
          assert(!foe.statuses.some(x => x.kind === 'SF_BUZZ') && foe.health + foe.shield < h, 'Buzz Droids: a long boost throws them off');
        } else await until(() => foe.dead, k === 'SF_CLOUD' ? 13 : 4);
        const took = foeBefore - (foe.health + foe.shield);
        const most = k === 'SF_CLOUD' ? rule.most : k === 'SF_CLUSTER' ? rule.each * rule.craft : k === 'SF_BUZZ' ? rule.dps * rule.dur + rule.craft : (rule.mates + 1) * rule.craft;
        assert(!foe.dead && took <= most * 1.6, `${r.key}: ${k} took ${took.toFixed(0)} of ${foeBefore}, and never a whole craft`);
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
// (Plot Armor a kit gives to a Hero whose game has none for it: it has to stop damage too)
assert.equal(H.boundDef({ k: 'INVULNERABILITY', label: 'Plot Armor' }, null).mods.get('TAKE_DAMAGE_MULTIPLIER'), 0, 'Plot Armor of our own stops weapon damage');
if (!process.env.ONLY) for (const k of kitKeys(source)) if (!kitsSeen.has(k)) console.log(`  ${GAME}: ${k} is listed in sfherokits.js and not in the roster now`);
console.log(`  ${GAME}: ${fired} Hero abilities fired and held to their rules`);
