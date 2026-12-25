// Every part of Flight Academy (sfacademyparts.js) in the base game, in each supported mod that is installed, and by the
// rule for a game that has no row of its own: each part's craft, target ship, drones and Heroes exist, and its lessons
// can all be finished, one after another, to the end of the part. The lessons run on a real battle; what the pilot would
// do for each is done to that battle by SOLVE. Heroes and Villains is flown from several seeds: every run has the Heroes
// the game's row names, with the same abilities, places and texts.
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
  // one process per game: the game data is loaded once per process
  const { execFileSync } = await import('node:child_process');
  const { fileURLToPath } = await import('node:url');
  const ids = ['1976399102', '1129810972', '1125571106', '1770851727', '2712013423', '1397421866', '1886416517', '1463042552', ...REMAKES].filter(id => hasMod(WORKSHOP, id));
  for (const id of ['base', 'unlisted', ...ids]) execFileSync(process.execPath, [fileURLToPath(import.meta.url), id], { stdio: 'inherit' });
  console.log(`flight academy in every game: ok (${['base', 'unlisted', ...ids].join(', ')})`);
  process.exit(0);
}

const store = new Map();
globalThis.localStorage ??= { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) };
const archive = openGame(GAME_DIR, /^\d+$/.test(GAME) ? modDirs(WORKSHOP, GAME) : []);
installMegFetch(archive);
const THREE = await import('../public/vendor/three/build/three.module.js');
const { db, loadGameData } = await import('../public/js/gamedata.js');
await loadGameData();
const { loadMap } = await import('../public/js/ted.js');
const { preloadModels } = await import('../public/js/model.js');
const S = await import('../public/js/game/sim.js');
const { seedSim } = await import('../public/js/game/simrandom.js');
const { StarfighterMode } = await import('../public/js/game/sfmode.js');
const F = await import('../public/js/game/sffactions.js');
const A = await import('../public/js/game/sfacademy.js');
const P = await import('../public/js/game/sfacademyparts.js');
const U = await import('../public/js/game/sfacademyui.js');
const L = await import('../public/js/game/sfacademylessons.js');
const { starfighterCapabilities } = await import('../public/js/game/sfdefs.js');
const { directState } = S;
const { addHeat } = await import('../public/js/game/sfheat.js');
const { useHeroAbility, heroAbilities, heroAbilityKinds } = await import('../public/js/game/sfheroabilities.js');
const { sfAltFire } = await import('../public/js/game/sfaltfire.js');
const { shipHasSFoils } = await import('../public/js/game/sfplayerflight.js');

if (GAME === 'unlisted') delete A.ACADEMY.base;
const plan = A.academyPlan(),
  factions = [plan.side, plan.enemy];
for (const part of P.ACADEMY_PARTS) assert(A.academyHas(part.id), `${GAME}: has ${part.label}`);

// The lessons' two Heroes are the ones the game's row names, not the rule's, and each has an ability to teach.
const heroes = [A.academyHeroKey(plan.side), A.academyVillainKey(plan.enemy)];
if (GAME !== 'unlisted') {
  assert(A.ACADEMY[F.sfSource()], `${GAME}: ${F.sfSource()} has a row of its own`);
  assert.deepEqual(heroes, [plan.hero, plan.villain], `${GAME}: the row's Heroes are in the Hangar`);
}
for (const key of heroes) assert(db.type(key) && heroAbilityKinds(key).length, `${GAME}: ${key} has an ability`);

const maps = [...archive.index.keys()].filter(n => /\\MAPS\\[^\\]*\.TED$/.test(n) && /SPACE/.test(n)),
  map = await loadMap((maps.find(n => /KUAT|CORUSCANT/.test(n)) || maps[0]).split('\\').pop());
const names = new Set(),
  seen = new Set();
for (const f of factions) {
  const fleet = F.fleetForFaction(f);
  for (const key of [A.academyTargetKey(fleet), ...Object.values(fleet.ships || {}).flat().map(e => (Array.isArray(e) ? e[0] : e)), ...fleet.aiFighters, ...F.rosterForFaction(f).map(r => r.key)]) {
    const t = key && db.type(key);
    if (t) S.modelsForType(t, null, names, seen);
  }
}
await preloadModels([...names].filter(Boolean)).catch(() => {});
const nothing = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : nothing), apply: () => undefined });

// A battle of a part, and a page flying it: only what the lessons read of one.
function battle(part, seed) {
  S.resetEntityIds();
  seedSim(seed);
  const w = new S.World({ scene: new THREE.Scene(), fx: nothing, audio: nothing, map });
  Object.assign(w, { modelOpts: { headless: true }, artReady: () => true, fotgAI: true });
  const teams = factions.map((f, i) => w.addTeam(new S.Team(i, f)));
  const me = w.addPlayer(new S.Player(0, teams[0], { human: true, credits: 0, color: new THREE.Color(1), name: 'Pilot' }));
  w.addPlayer(new S.Player(1, teams[1], { human: false, credits: 0, color: new THREE.Color(2), difficulty: 'easy', name: 'AI' }));
  const ui = {
    world: w,
    player: me,
    direct: null,
    flightInput: { throttle: 0.5, cameraMode: 'chase', sFoils: true, usingGamepad: false, boostVisual: 0 },
    ctl: { roll: 0, wingmanFormation: 0, wingmanSpacing: 0 },
    game: { paused: false, audio: null },
    r: { chase: { lookBehind: false } },
    battlefrontTarget: null,
    altFire: u => sfAltFire(u)
  };
  const events = [];
  w.onEvent = (kind, d) => {
    events.push([kind, d]);
    if (kind === 'sfPlayerSpawned') {
      ui.direct = d.squad;
      const lead = d.squad.isSquad ? d.squad.fighters[0] : d.squad;
      w.setPossessed(me, lead.id);
      d.squad.direct = Object.assign(directState(), { battlefront: true });
      lead.sfPiloted = true;
      ui.torpAmmo = starfighterCapabilities(lead).torpMax;
      ui.wingmanDirective = 'ENGAGE AT WILL';
    }
  };
  // (a map all nebula, ion storm and rocks: none of it may be left to reach a lesson)
  w.fields.push({ x: 0, y: 0, r: 1e6, asteroid: true, nebula: true, ion: true, radar: true, z: 0, h: 0 });
  const sf = (w.starfighterMode = new StarfighterMode(w, 'flight_academy', { academy: part.id }));
  sf.init();
  return { w, sf, ui, me, events };
}

const shootHardpoint = (w, target, from) => {
  const hp = target.hardpoints.find(h => h.alive && h.destroyable && h.targetable);
  w.damage(target, 1e5, { hp, attacker: from.player, from });
};
// What the pilot does in each lesson: `c` the lesson's context, `n` how many steps it has been up.
const fireTorpedo = c => {
  c.ui.torpedoLockTimer = 2.5;
  if (c.ui.torpAmmo > 0) c.ui.torpAmmo--;
};
const killDrone = c => c.mode.academyDrone && !c.mode.academyDrone.hyper && c.world.kill(c.mode.academyDrone, c.lead.player);
const SOLVE = {
  aim(c, n, lessons) {
    c.lead.heading += n % 80 < 40 ? 0.05 : -0.05;
    c.lead.pitch = Math.sin(n / 10) * 0.6;
    // (seen before the battle flies the craft on, which steers it back)
    lessons.track(c, 0);
  },
  throttle: (c, n) => (c.fi.throttle = n < 20 ? 1 : 0.1),
  roll(c, n) {
    c.ui.ctl.roll = n < 30 ? 1 : n < 60 ? -1 : 0;
    c.ui.levelTimer = n > 60 ? 1 : 0;
  },
  boost: c => (c.fi.boostVisual = 1),
  sfoils: (c, n) => (c.fi.sFoils = n > 20),
  cruise(c, n, lessons) {
    Object.assign(c.lead, { speed: 600, x: c.target.x - 600, y: c.target.y, z: (c.target.z || 0) + 900 });
    c.lead.fstate.cruise = { speed: 600, drop: 0, until: 0, at: c.world.time };
    lessons.lessons[lessons.at].done(c, lessons.state);
  },
  fire: c => addHeat(c.lead, c.world.time, 0.6),
  target: c => (c.ui.battlefrontTarget = c.target),
  hardpoint: (c, n) => n === 5 && shootHardpoint(c.world, c.target, c.lead),
  // (every torpedo without a lock first: there must still be one to fire with it)
  torpedo(c, n) {
    c.ui.torpedoLockTimer = 0;
    if (n < 30 && c.ui.torpAmmo > 0) c.ui.torpAmmo--;
    if (n > 40) fireTorpedo(c);
  },
  alt: c => (c.lead.fstate.altCd = 1),
  views: (c, n) => (((c.fi.cameraMode = 'cockpit'), (c.ui.r.chase.lookBehind = n > 5))),
  cinema: c => (c.fi.cameraMode = 'cine1'),
  cycle: (c, n) => (c.ui.battlefrontTarget = n % 20 < 10 ? c.mode.academyDrone : c.target),
  drone: (c, n) => n > 30 && killDrone(c),
  wingmen: c => (c.ui.wingmanDirective = 'COVER ME'),
  formation: c => ((c.ui.ctl.wingmanFormation = 1), (c.ui.ctl.wingmanSpacing = 1)),
  pause: (c, n) => (c.ui.game.paused = n === 10),
  ability1: (c, n) => n > 70 && ability(c),
  ability2: (c, n) => n > 70 && ability(c),
  ability3: (c, n) => n > 70 && ability(c),
  villain: c => (c.ui.battlefrontTarget = c.mode.academyFoe),
  // (it is left to fly at the pilot, who does not run from it, until it has used its ability)
  duel(c, n) {
    const foe = c.mode.academyFoe;
    if (!foe) return;
    if (!c.mode.academyFoeUsed) {
      // (shot at all the while, as by an auto-turret, it is still there to use it)
      c.world.damage(foe, foe.maxHealth, { damageType: 'Damage_Default', attacker: c.lead.player, from: c.lead });
      assert(!foe.dead, 'the enemy Hero lasts until it has used its ability');
      if (!foe.hyper && n % 60 === 1) Object.assign(c.lead, { x: foe.x + Math.cos(foe.heading) * 700, y: foe.y + Math.sin(foe.heading) * 700, z: foe.z });
      return;
    }
    c.mode.sawFoe ||= [foe.sfHeroOn?.map(e => e.k), n];
    if (n > c.mode.sawFoe[1] + 30) c.world.kill(foe, c.lead.player);
  },
  catch: (c, n) => n > 30 && killDrone(c),
  fighter: (c, n) => n > 30 && killDrone(c),
  strike: (c, n) => n === 5 && shootHardpoint(c.world, c.target, c.lead),
  run(c, n) {
    if (n === 5) fireTorpedo(c);
    if (n === 10 || n === 20) shootHardpoint(c.world, c.target, c.lead);
  },
  bombard: (c, n) => n === 5 && shootHardpoint(c.world, c.target, c.lead)
};
function ability(c) {
  const d = c.mode.academyDrone;
  if (d) Object.assign(d, { x: c.lead.x + 500, y: c.lead.y, z: c.lead.z });
  useHeroAbility(c.world, c.lead, d);
}

const flown = [],
  runs = [],
  heroesPart = P.academyPart('heroes'),
  place = u => [u.type.name, ...[u.x, u.y, u.z || 0, u.heading].map(v => +v.toFixed(3))];
for (const [part, seed] of [...P.ACADEMY_PARTS.map(p => [p, 5]), [heroesPart, 99], [heroesPart, 0x7ffffff1]]) {
  const { w, sf, ui, events } = battle(part, seed),
    run = []; // (what the pilot meets in it, in order)
  const tick = n => {
    for (let i = 0; i < n; i++) if (!ui.game.paused) w.update(1 / 30);
  };
  if (part.craft === 'hangar') {
    assert(sf.playerState.get(0).needsPick, `${GAME} ${part.id}: the Hangar opens`);
    // (whichever craft they pick; flown here in one with no auto-turret, which would shoot down drones by itself)
    for (const r of F.rosterForFaction(factions[0])) assert(sf.spawnPlayerSquadron(ui.player, r.key).ok, `${GAME} ${part.id}: ${r.key} can be picked`);
    sf.spawnPlayerSquadron(ui.player, A.academyCraftKey(factions[0]));
  }
  tick(30 * 14);
  const { target, squad } = sf.academyParts();
  assert(squad && ui.direct === squad, `${GAME} ${part.id}: the pilot has launched`);
  assert.equal(!!target, !!part.ship, `${GAME} ${part.id}: its target ship`);
  if (target) assert(target.hardpoints.filter(h => h.alive && h.destroyable && h.targetable).length >= 3, `${GAME} ${part.id}: with hardpoints to shoot off`);
  run.push(place(squad.isSquad ? squad.fighters[0] : squad), place(sf.academyParts().mySt.hangarShip));
  // Left to fly off the battlefield, the pilot is back where the part began once their time is up.
  {
    const lead = squad.isSquad ? squad.fighters.find(f => !f.dead && w.isPossessed(f)) : squad,
      start = sf.academyStart,
      keep = [lead.x, lead.y, lead.z, lead.heading, lead.pitch];
    assert(start && start.x > w.min.x && start.x < w.max.x, `${GAME} ${part.id}: starts on the battlefield`);
    // (over each edge of the map: the second time counts down in full as the first did)
    for (const [x, y, heading] of [[w.max.x + 100, 0, 0], [0, w.min.y - 100, -Math.PI / 2]]) {
      Object.assign(lead, { x, y, z: 0, heading, pitch: 0.2 });
      lead.fstate.quat = null;
      let low = Infinity,
        t = 0;
      for (; t < 30 * 20 && (t < 5 || lead.oobTimer > 0); t++) {
        tick(1);
        if (lead.oobTimer > 0) low = Math.min(low, lead.oobTimer);
      }
      assert(low < 0.1 && t > 30 * 14, `${GAME} ${part.id}: the whole countdown first (${low}, ${t})`);
      tick(2);
      const off = Math.hypot(lead.x - start.x, lead.y - start.y, lead.z - start.z);
      assert(!lead.dead && !(lead.oobTimer > 0) && off < 100, `${GAME} ${part.id}: put back at the start (${Math.round(off)} off)`);
      assert(Math.abs(Math.sin(lead.heading - start.heading)) < 0.1 && Math.cos(lead.heading - start.heading) > 0, `${GAME} ${part.id}: facing as at the start`);
      for (const f of squad.isSquad ? squad.fighters : []) assert(f.dead || f.x < w.max.x, `${GAME} ${part.id}: and the wingmen`);
    }
    [lead.x, lead.y, lead.z, lead.heading, lead.pitch] = keep;
    lead.fstate.quat = null;
    tick(1);
  }
  const lessons = new U.AcademyLessons(ui);
  const seenLessons = [],
    craft = new Set();
  let at = -1,
    n = 0;
  for (let i = 0; i < 30 * 900 && !w.winner && !lessons.over; i++) {
    tick(1);
    lessons.update(1 / 30);
    if (w.winner || lessons.over) break;
    const c = lessons.context();
    if (!c) continue;
    craft.add(c.lead.type.name);
    if (lessons.at !== at) {
      at = lessons.at;
      n = 0;
      const X = lessons.lessons[at],
        title = typeof X.title === 'function' ? X.title(c) : X.title;
      seenLessons.push(X.id);
      run.push([X.id, title, L.lessonTextFor(X, c, false)]);
      if (X.id === 'ability1') {
        // (flying straight on, a pilot who has only read so far has time to read this and press the key)
        const dir = Math.cos(c.lead.heading) > 0,
          room = (dir ? w.max.x - c.lead.x : c.lead.x - w.min.x) / Math.max(1, c.lead.speed);
        if (process.env.SHOW) console.log(`${GAME}: ${Math.round(room)} s to the edge of the battlefield`);
        assert(Math.abs(sf.academyStart.x - (dir ? w.min.x : w.max.x)) < 1500, `${GAME}: starts with the map ahead (${Math.round(sf.academyStart.x)})`);
        assert(room > 25, `${GAME}: room ahead for the first lesson (${Math.round(room)} s)`);
        assert(!c.lead.inNebula && !w.inIonStorm(c.lead), `${GAME}: no cloud in the way`);
      }
      if (X.id === 'heroes') run.push(heroAbilities(c.lead).map(st => [st.def.kind, st.def.label, st.def.duration, st.def.recharge]));
      if (X.id === 'villain') {
        run.push(place(sf.academyFoe), heroAbilities(sf.academyFoe).map(st => [st.def.kind, st.def.label]));
        const off = Math.hypot(sf.academyFoe.x - c.lead.x, sf.academyFoe.y - c.lead.y);
        assert(off > 1500, `${GAME}: the enemy Hero comes in clear of the pilot (${Math.round(off)})`);
      }
      for (const pad of [false, true]) {
        const text = L.lessonTextFor(X, c, pad);
        assert(!/undefined|null|NaN|\{|UNBOUND|—/.test(title + text), `${GAME} ${part.id} ${X.id}: ${title} / ${text}`);
        assert(text.length < 190, `${GAME} ${part.id} ${X.id}: fits the panel (${text.length}): ${text}`);
      }
      if (process.env.SHOW) console.log(`${part.id.padEnd(8)} ${X.id.padEnd(11)} ${title} | ${L.lessonTextFor(X, c, false).replace(/[\u0000-\u001f\ue000-\uf8ff]/g, '')}`);
    }
    if (c.lead.hyper) continue;
    const X = lessons.lessons[at];
    if (!X.wait && !lessons.state.complete && !(lessons.gap > 0)) {
      assert(SOLVE[X.id], `the test flies ${X.id}`);
      SOLVE[X.id](c, n, lessons);
      n++;
      assert(n < 30 * 60, `${GAME} ${part.id} ${X.id}: can be finished`);
    }
  }
  lessons.dispose();
  if (part.endless) {
    // Target Practice: four drones round the pilot, one of each skill, that never shoot and come back.
    let lost = 0;
    const kill = w.kill;
    w.kill = function (u, by) {
      if (u.sfDrone) lost++;
      return kill.call(this, u, by);
    };
    // (one that has flown into another is on its way back)
    tick(30 * 6);
    // (nor is one the pilot has left behind there until it has jumped in again)
    for (let i = 0; i < 30 * 10 && sf.academyMarks().length < 4; i++) tick(1);
    const { skillOf, DIFFICULTY } = await import('../public/js/game/sfdifficulty.js');
    const lead = ui.direct.isSquad ? ui.direct.fighters.find(f => !f.dead) : ui.direct;
    assert.equal(ui.direct.isSquad ? ui.direct.fighters.filter(f => !f.dead).length : 1, 1, `${GAME}: the pilot is alone`);
    const drones = sf.academyDrones.map(s => s.unit);
    assert.equal(drones.filter(d => d && !d.dead).length, 4, `${GAME}: four drones`);
    drones.forEach((d, i) => assert.equal(skillOf(w, d), DIFFICULTY[P.ACADEMY_DRONES[i].skill], `${GAME}: drone ${i} flies at its own skill`));
    assert.deepEqual(sf.academyMarks().map(m => m.label), ['EASY', 'MEDIUM', 'HARD', 'HARDCORE']);
    let fired = 0;
    const single = w.fireFighterSingle;
    w.fireFighterSingle = function (u, ...r) {
      if (u.sfDrone) fired++;
      return single.call(this, u, ...r);
    };
    let far = 0;
    for (let i = 0; i < 30 * 40; i++) {
      tick(1);
      for (const s of sf.academyDrones) if (s.unit && !s.unit.dead && !s.unit.hyper) far = Math.max(far, Math.hypot(s.unit.x - lead.x, s.unit.y - lead.y));
    }
    assert.equal(fired, 0, `${GAME}: drones never shoot`);
    assert(far < 4100, `${GAME}: they stay near the pilot (${Math.round(far)})`);
    assert(lost < 4, `${GAME}: and seldom crash (${lost} in 40 s)`);
    // a kill counts for its skill, a crash does not; and each comes back
    const [easy, medium] = sf.academyDrones.map(s => s.unit);
    w.damage(easy, 1e4, { attacker: ui.player, from: lead });
    w.kill(medium, null);
    tick(3);
    assert.deepEqual(sf.academyScore.kills, { easy: 1, medium: 0, hard: 0, hardcore: 0 }, `${GAME}: the tally`);
    assert(/EASY 1 · MEDIUM 0/.test(sf.getHudState(ui.player).nextStep), `${GAME}: shown at the top`);
    tick(30 * 6);
    assert(sf.academyDrones.every(s => s.unit && !s.unit.dead), `${GAME}: shot down drones come back`);
    let closed = false;
    assert(sf.academyLeave({ closeAll: () => (closed = true) }) && closed, `${GAME}: quitting goes to the end screen`);
  } else assert(sf.academyLeave({}) === false, `${GAME} ${part.id}: quitting leaves`);
  assert(w.winner?.id === 0, `${GAME} ${part.id}: finished (stopped at ${seenLessons.at(-1)})`);
  assert(events.some(([k]) => k === 'gameover'), `${GAME} ${part.id}: goes to its end screen`);
  if (part.craft === 'hero') {
    assert.equal(sf.playerState.get(0).lastShipKey, heroes[0], `${GAME}: the pilot flies ${heroes[0]}`);
    assert(sf.sawFoe?.[0]?.includes(heroAbilityKinds(heroes[1])[0]), `${GAME}: ${heroes[1]} uses its ability in the lesson on it`);
    for (const [i] of heroAbilityKinds(heroes[0]).entries()) assert(seenLessons.includes('ability' + (i + 1)), `${GAME}: a lesson on each of its abilities`);
    assert(['recharge', 'villain', 'duel', 'end'].every(id => seenLessons.includes(id)), `${GAME}: and on the enemy Hero`);
    runs.push(run);
    if (runs.length > 1) {
      assert.deepEqual(run, runs[0], `${GAME}: the same lessons from seed ${seed}`);
      continue;
    }
  }
  flown.push(`${part.id} ${seenLessons.length} (${[...craft].join(', ')})`);
  if (part.id === 'basic') {
    const lead = squad.fighters[0];
    assert.equal(seenLessons.includes('sfoils'), !!shipHasSFoils(lead), `${GAME}: S-foils only on a craft that has them`);
    assert.equal(seenLessons.includes('torpedo'), !!starfighterCapabilities(lead).canTorp, `${GAME}: torpedoes only on a craft that has them`);
  }
  if (part.id === 'types') assert.equal(craft.size, 3, `${GAME}: a craft of each role`);
}
console.log(`${GAME}: ${flown.join(' · ')}`);
process.exit(0);
