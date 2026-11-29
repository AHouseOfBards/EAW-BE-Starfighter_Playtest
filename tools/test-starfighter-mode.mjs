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
const S = await import('../public/js/game/sim.js');
const { seedSim } = await import('../public/js/game/simrandom.js');
const { execute } = await import('../public/js/game/commands.js');
const { StarfighterMode, FACTION_FLEETS, rosterForFaction, HERO_BP_COST } = await import('../public/js/game/starfightermode.js');
const { BF2_TICKETS, BF2_CORVETTE_TICKETS } = await import('../public/js/game/bf2fleet.js');

const maps = [...archive.index.keys()].filter(n => /\\MAPS\\[^\\]*\.TED$/.test(n));
const mapFile = maps.find(n => /_SPACE_PLANET_/.test(n) && /KUAT/.test(n)) || maps.find(n => /SPACE/.test(n));
const map = await loadMap(mapFile.split('\\').pop());

// Preload all models referenced by FACTION_FLEETS
const names = new Set(),
  seen = new Set();
for (const f of Object.values(FACTION_FLEETS)) {
  for (const key of [f.flagship, f.lightFrigate, f.heavyFrigate, f.escort, f.raider, f.convoy, ...f.aiFighters, ...f.aiBombers, ...f.roster.map(r => r.key)]) {
    const t = db.type(key);
    if (t) S.modelsForType(t, null, names, seen);
  }
}
await preloadModels([...names].filter(Boolean));

const nothing = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : nothing), apply: () => undefined });

// 1. Verify all 3 faction rosters resolve real EaW/FoC types
for (const fac of ['Rebel', 'Empire', 'Underworld']) {
  const r = rosterForFaction(fac);
  assert(r.length >= 5, `${fac} roster has >= 5 playable ships (got ${r.length})`);
  assert(r.some(x => x.hero), `${fac} roster includes hero ships`);
}

// 2. Fleet Battle (BF2): lanes of set-piece ships cruising past each other, tickets, scripted losses, focus corvettes.
// Played on large maps only, so on a Large Dynamic Map.
const { dynamicName } = await import('../public/js/game/dynamicmap.js');
const bigMap = await loadMap(dynamicName('large', 7));
{
  S.resetEntityIds();
  seedSim(42);
  const w = new S.World({ scene: new THREE.Scene(), fx: nothing, audio: nothing, map: bigMap });
  w.modelOpts = { headless: true };
  w.artReady = () => true;
  w.fotgAI = true;
  const events = [];
  w.onEvent = (k, d) => events.push([k, d]);

  const t0 = w.addTeam(new S.Team(0, 'Rebel'));
  const t1 = w.addTeam(new S.Team(1, 'Empire'));
  const p0 = w.addPlayer(new S.Player(0, t0, { human: true, credits: 0, color: new THREE.Color(0x00aaff), name: 'Pilot1' }));
  w.addPlayer(new S.Player(1, t1, { human: false, credits: 0, color: new THREE.Color(0xff4422), difficulty: 'medium', name: 'AI' }));

  const sf = (w.starfighterMode = new StarfighterMode(w, 'bf2_fleet_battle'));
  sf.init();
  const st0 = sf.teamState.get(t0.id);
  const st1 = sf.teamState.get(t1.id);
  const cx = (w.min.x + w.max.x) / 2;
  // Nothing jumps in before the pre-match timer runs out.
  assert(!sf.matchLive && sf.preMatchTimer > 0, 'the battle waits for the pre-match timer');
  assert(st0.lanes.every(l => !l.ships.length) && st1.lanes.every(l => !l.ships.length), 'no fleet ship before the timer runs out');
  assert(!w.squads.some(q => !q.dead), 'no squadron before the timer runs out');
  // A pick in the Hangar before then is held, and jumps in with everyone when the timer runs out.
  const queued = execute(w, p0, { c: 'sfSpawn', ship: 'Rebel_X-Wing_Squadron' });
  assert(!queued.why && sf.playerState.get(p0.id).queuedShip === 'Rebel_X-Wing_Squadron', 'an early pick is held');
  assert(!w.squads.some(q => !q.dead && q.player === p0), 'and does not launch yet');
  for (let i = 0; i < 30 * 11 && !sf.matchLive; i++) w.update(1 / 30);
  assert(sf.matchLive, 'the battle goes live when the timer runs out');
  assert(w.squads.some(q => !q.dead && q.player === p0 && q.fighters[0].type.name === 'X-Wing'), 'the held pick jumps in');
  const pieces = [];
  const all = [...st0.lanes, ...st1.lanes].sort((a, b) => a.x - b.x);
  assert(new Set(all.map(l => l.st.index)).size === 2, 'both sides have lanes');
  // Interleaved: the two sides' lanes alternate across the middle somewhere, not one block per side.
  let switches = 0;
  for (let i = 1; i < all.length; i++) if (all[i].st !== all[i - 1].st) switches++;
  assert(switches >= 2, `the two fleets' lanes are interleaved (${switches} changes of side across the map)`);
  const zs = all.map(l => l.z);
  assert(Math.max(...zs) - Math.min(...zs) > 600, `the lanes are flown at different heights (${Math.round(Math.min(...zs))}..${Math.round(Math.max(...zs))})`);
  // Every lane has an enemy lane within broadside range (2,200) of its hulls.
  for (const l of all)
    assert(
      all.some(o => o.st !== l.st && Math.max(0, Math.abs(o.x - l.x) - o.half - l.half) + Math.max(0, Math.abs(o.z - l.z) - 600) < 1800),
      'every lane has an enemy lane within reach'
    );
  for (const st of [st0, st1]) {
    const out = st.index === 0 ? -1 : 1;
    assert.equal(st.tickets, BF2_TICKETS, 'each side starts with its tickets');
    assert(st.hangarShip && !st.hangarShip.dead, 'each side has a Hangar ship');
    assert(st.lanes.some(l => l.role === 'capital') && st.lanes.some(l => l.role === 'frigate'), 'capital and frigate lanes');
    for (const l of st.lanes) {
      assert(l.ships.length >= 1, 'every lane opens with ships in it');
      for (const u of l.ships) {
        assert(u.sfSetPiece && u.sfHullFloor > 0 && u.hyper && u.sfFlight, `${u.type.name} is a set piece jumping in`);
        assert(Math.abs(Math.abs(u.heading) - Math.PI / 2) < 1e-6, 'lane ships cruise along the lane');
        pieces.push(u);
      }
    }
    const hb = sf.hullBox(st.hangarShip);
    const outerX = Math.max(...all.map(l => (l.x - cx) * out + l.half));
    assert((hb.x - cx) * out > outerX, 'the Hangar ship sits outside the lanes on its side');
  }
  // No two hulls meet in three dimensions.
  for (let i = 0; i < pieces.length; i++)
    for (let j = i + 1; j < pieces.length; j++) {
      const a = sf.hullBox(pieces[i]),
        b = sf.hullBox(pieces[j]);
      const ha = sf.hullHeight(pieces[i]),
        hb2 = sf.hullHeight(pieces[j]);
      const za = pieces[i].z + ha.z0,
        zb = pieces[j].z + hb2.z0;
      assert(
        !(Math.abs(a.x - b.x) < a.hx + b.hx && Math.abs(a.y - b.y) < a.hy + b.hy && Math.abs(za - zb) < ha.h + hb2.h),
        `${pieces[i].type.name} and ${pieces[j].type.name} do not overlap`
      );
    }
  // Lane ships fly straight down their lanes, at their lane's height, in three dimensions.
  for (let i = 0; i < 30 * 12; i++) w.update(1 / 30);
  for (const st of [st0, st1])
    for (const l of st.lanes)
      for (const u of l.ships.filter(u => !u.dead && !u.hyper)) {
        assert(Math.abs(u.x - l.x) < 2, `${u.type.name} keeps to its lane`);
        assert(Math.abs(u.z - l.z) < 60, `${u.type.name} keeps its lane's height`);
      }
  assert(st0.roamers.length + st1.roamers.length >= 2, 'roaming corvettes are out');
  // 3D flight: a corvette whose course runs into a capital ship at its own height climbs or dives past it instead of
  // steering around; one far below it is not in the way at all.
  {
    const big = st1.capitals.find(u => !u.dead && !u.hyper);
    const rv = st0.roamers.find(e => !e.dead && !e.hyper) || st0.roamers[0];
    rv.hyper = null;
    const hb = sf.hullHeight(big),
      hr = sf.hullHeight(rv);
    const path = (dz, secs) => {
      rv.x = big.x - 2500;
      rv.y = big.y;
      rv.z = big.z + hb.z0 - hr.z0 + dz;
      rv.heading = 0;
      rv.speed = 0;
      rv.sfFlight = { x: big.x + 2500, y: big.y, z: rv.z, speed: 95, until: 1e9 };
      big.sfFlight.speed = 0;
      big.maxSpeed = 0;
      const z0 = rv.z;
      let maxSide = 0,
        maxDz = 0;
      for (let i = 0; i < secs * 30; i++) {
        sf.flyShip(rv, 1 / 30);
        maxSide = Math.max(maxSide, Math.abs(rv.y - big.y));
        maxDz = Math.max(maxDz, Math.abs(rv.z - z0));
      }
      return { maxSide, maxDz };
    };
    const level = path(0, 40);
    assert(level.maxDz > hb.h, `a ship in the way at its own height is passed over or under (climbed ${Math.round(level.maxDz)})`);
    assert(level.maxSide < 5, 'without steering around it');
    const below = path(-(hb.h + hr.h + 600), 40);
    assert(below.maxDz < 1 && below.maxSide < 5, 'a ship far below is not in the way');
    rv.sfFlight = null;
  }
  const aiSq = w.squads.filter(q => !q.dead && !q.player.human);
  assert(aiSq.length >= 12, `the sky fills with AI squadrons (${aiSq.length})`);
  const ys = aiSq.map(q => q.fighters.find(f => !f.dead)).filter(Boolean).map(f => f.y);
  console.log(`  fleet battle squadrons spread over ${Math.round(Math.max(...ys) - Math.min(...ys))} units of the battle's length`);
  {
    // Fleet ships are hit as one hull: no hardpoint of theirs is a target or can be shot away.
    const ship = pieces.find(u => !u.dead && u.hardpoints?.some(h => h.destroyable && h.alive));
    assert(pieces.every(u => u.sfNoHp) && st0.hangarShip.sfNoHp, 'fleet ships take hits on the hull only');
    const part = ship.hardpoints.find(h => h.destroyable && h.alive);
    const hpHealth = part.health;
    ship.shield = 0;
    ship.spawnProtectUntil = 0;
    w.damage(ship, 1e6, { damageType: 'Damage_Fighter', hp: part, attacker: p0, shields: true, hull: true });
    assert(part.alive && part.health === hpHealth, 'a torpedo on a hardpoint does not take it out');
    assert.equal(w.launch(ship.hardpoints.find(h => h.isWeapon).proj, aiSq[0].fighters[0], ship, part, ship.x + 900, ship.y, ship.z, 'Damage_Fighter', 0) && w.projectiles.at(-1).targetHp, null, 'shots at a fleet ship aim at no hardpoint');
    // A gun holds fire while another ship's hull is between it and its target.
    const [a, b2] = pieces.filter(u => !u.dead && u !== ship);
    const blocked = w.sfSightBlocked(a, { x: ship.x + 2 * (ship.x - a.x), y: ship.y + 2 * (ship.y - a.y), z: ship.z + 2 * (ship.z + (ship.hitZ || 0) - a.z) + (ship.hitZ || 0) }, a.x, a.y, a.z + (a.hitZ || 0));
    assert(blocked, 'a ship in the line of fire blocks the shot');
    const clear = w.sfSightBlocked(a, { x: a.x, y: a.y, z: a.z + 5000 }, a.x, a.y, a.z + (a.hitZ || 0) + a.hitC + 5);
    assert(!clear, 'an open line of fire is clear');
    // A shot bursts on a ship of its own side it flies into, and does it no harm.
    w.makeHitGrid();
    const cz = ship.z + (ship.hitZ || 0);
    const hit = w.shotStrike(ship.player.team, ship.x - 3000, ship.y, cz, ship.x + 3000, ship.y, cz, 6000, false, b2);
    assert(hit >= 0 && w._hitters[hit].player.team === ship.player.team, 'a shot stops on a friendly hull');
    const own = w.shotStrike(ship.player.team, ship.x - 3000, ship.y, cz, ship.x + 3000, ship.y, cz, 6000, false, ship);
    assert(own < 0 || w._hitters[own] !== ship, "a gun's shot does not stop on its own ship");
  }

  // Lockstep sfSpawn
  assert(events.some(([k]) => k === 'sfPlayerSpawned'), 'sfPlayerSpawned emitted');

  // Out-of-Bounds countdown instead of a hard wall (after the hyperspace entry)
  const ps0 = sf.playerState.get(p0.id);
  const lead = ps0.squad.fighters[0];
  lead.hyper = null;
  ps0.squad.direct = S.directState();
  ps0.squad.direct.battlefront = true;
  ps0.squad.direct.throttle = 1;
  w.setPossessed(p0, lead.id);
  lead.x = w.max.x + 150;
  lead.y = 0;
  lead.heading = 0;
  lead.pitch = 0;
  w.update(1 / 30);
  assert(lead.x > w.max.x, 'Fighter flies past map edge without hard wall clamp');
  assert(lead.oobTimer > 0 && lead.oobTimer <= 8.0, `OOB countdown started (${lead.oobTimer})`);
  lead.x = 0;
  lead.y = 0;
  w.update(1 / 30);
  assert.equal(lead.oobTimer, 0, 'Returning inside combat zone clears OOB countdown');

  // Set-piece hulls cannot be shot down: weapons fire stops at the hull floor.
  const cap = st1.capitals.find(u => !u.dead);
  cap.hyper = null;
  for (let k = 0; k < 5; k++) w.damage(cap, cap.maxHealth, { shields: false });
  assert(
    !cap.dead && cap.health >= cap.maxHealth * cap.sfHullFloor - 1,
    `a set-piece hull holds at its floor (${Math.round(cap.health)}/${cap.maxHealth})`
  );

  // A scripted loss breaks one up, with its banner, and costs no tickets.
  sf.bf2Scuttle(st1, cap);
  assert(cap.dead, 'a scripted loss destroys the ship');
  assert(events.some(([k, d]) => k === 'sfPhaseBanner' && d.kind === 'capital_lost'), 'the capital-lost banner fires');
  assert.equal(st1.tickets, BF2_TICKETS, 'a scripted loss costs no tickets');

  // Focus-fire corvettes: a pair jumps in, each worth fifteen tickets to the enemy.
  sf.bf2Corvettes(st1);
  const corvettes = st1.escorts.filter(e => e.sfFocus && !e.dead);
  assert.equal(corvettes.length, 2, 'a pair of focus-fire corvettes jumps in');
  assert(events.some(([k, d]) => k === 'sfPhaseBanner' && d.kind === 'corvettes'), 'the corvette banner fires');
  for (const e of corvettes) e.hyper = null;
  w.kill(corvettes[0], p0);
  assert.equal(st1.tickets, BF2_TICKETS - BF2_CORVETTE_TICKETS, 'a focus corvette lost costs fifteen tickets');

  // Fighters cost one ticket, the pilot's own craft two.
  const ai = w.units.find(u => u.isFighter && !u.dead && u.player?.team === t1);
  if (ai) {
    const before = st1.tickets;
    w.kill(ai, p0);
    assert.equal(st1.tickets, before - 1, 'an AI fighter lost costs one ticket');
  }
  const before0 = st0.tickets;
  const mine = ps0.squad.fighters.find(f => !f.dead);
  mine.sfPiloted = true;
  w.kill(mine, null);
  assert.equal(st0.tickets, before0 - 2, 'the pilot craft costs two');

  // Lanes keep moving: a ship at the far end of its lane jumps out and leaves the map.
  const lane = st0.lanes[0];
  const u = lane.ships.find(s => !s.dead);
  u.hyper = null;
  u.y = lane.endY - lane.dir * (lane.len / 2);
  u.syncObj?.();
  sf.driveLanes();
  assert(u.hyper && u.hyper.out, 'a ship at the end of its lane jumps out');
  for (let i = 0; i < 30 * 8 && !u.dead; i++) w.update(1 / 30);
  assert(u.dead, 'the jump out takes it off the map');

  // Out of tickets: the other side wins.
  st0.tickets = 1;
  const last = w.units.find(f => f.isFighter && !f.dead && f.player?.team === t0);
  if (last) {
    w.kill(last, null);
    assert.equal(w.winner, t1, 'out of tickets: the other side wins');
  }
  console.log(`  fleet battle: ${st0.lanes.length}+${st1.lanes.length} lanes, ${pieces.length} set pieces`);
}

// 3. Test Fleet Battle (Squadrons Tug-of-War + Warp-In Cutscenes + 5v5 MP)
{
  S.resetEntityIds();
  seedSim(99);
  const w = new S.World({ scene: new THREE.Scene(), fx: nothing, audio: nothing, map });
  w.modelOpts = { headless: true };
  w.artReady = () => true;
  w.fotgAI = true;
  const cutscenes = [];
  w.onEvent = (k, d) => {
    if (k === 'sfCutscene') cutscenes.push(d);
  };

  const t0 = w.addTeam(new S.Team(0, 'Rebel'));
  const t1 = w.addTeam(new S.Team(1, 'Empire'));
  // 5v5 (10 human pilots) to verify large multiplayer support
  const pTeam0 = [];
  for (let i = 0; i < 5; i++) {
    pTeam0.push(w.addPlayer(new S.Player(i, t0, { human: true, credits: 0, color: new THREE.Color(0x00aaff), name: `R${i}` })));
    w.addPlayer(new S.Player(5 + i, t1, { human: true, credits: 0, color: new THREE.Color(0xff4422), name: `E${i}` }));
  }

  w.starfighterMode = new StarfighterMode(w, 'flash_action');
  w.starfighterMode.init();
  assert.equal(w.starfighterMode.phase, 'dogfight', 'Fleet Battle starts in Phase 1 dogfight');

  // All 5 Rebel pilots launch simultaneously with staggered positions
  const spawnXs = new Set();
  for (const p of pTeam0) {
    const r = execute(w, p, { c: 'sfSpawn', ship: 'Rebel_X-Wing_Squadron' });
    assert(!r.why, `5v5 pilot ${p.name} picked cleanly`);
  }
  // Every pick jumps in together when the pre-match timer runs out.
  w.starfighterMode.beginLiveBattle();
  for (const p of pTeam0) spawnXs.add(Math.round(w.starfighterMode.playerState.get(p.id).squad.y));
  assert(spawnXs.size >= 4, 'Multi-player squadrons stagger spawn lanes cleanly');

  // Lockstep flight: a pilot's craft becomes theirs only through bfSteer (the same step on every peer), and when the
  // fighter they fly dies the battle itself hands them the next wingman.
  {
    const { encodeDirectState } = await import('../public/js/game/spacebattlehooks.js');
    const pilot = pTeam0[0],
      sq = w.starfighterMode.playerState.get(pilot.id).squad,
      lead = sq.fighters[0];
    assert(!w.isPossessed(lead), 'Nothing is flown before the first bfSteer lands');
    const D = S.directState();
    D.battlefront = true;
    const enc = encodeDirectState(sq, D);
    execute(w, pTeam0[1], { c: 'bfSteer', id: enc.id, m: enc.m });
    assert(!sq.direct, "Another player's bfSteer cannot fly this squadron");
    execute(w, pilot, { c: 'bfSteer', id: enc.id, m: enc.m });
    assert(sq.direct?.battlefront && w.isPossessed(lead) && lead.sfPiloted, 'bfSteer takes control and possession together');
    const next = sq.fighters.find(f => f !== lead && !f.dead);
    w.kill(lead, null);
    assert(next && w.isPossessed(next) && next.sfPiloted, 'The battle hands the pilot the next wingman when their fighter dies');
    execute(w, pilot, { c: 'bfSteer', id: enc.id, m: null });
    assert(!sq.direct && !w.isPossessed(next), 'Releasing through bfSteer ends possession');
  }

  // Push Morale to +100 -> Tier 1 Light Frigates warp in + cutscene!
  w.starfighterMode.shiftMorale(0, 100);
  const st1 = w.starfighterMode.teamState.get(t1.id);
  assert.equal(st1.tier, 1, 'Defenders advanced to Tier 1 Light Frigates');
  assert.equal(st1.frigates.length, 2, '2 Light Frigates warped in');
  assert.equal(st1.escorts.length, 1, '1 Anti-Fighter Escort warped in with Light Frigates');
  assert.equal(cutscenes.length, 1, 'Warp-in cutscene triggered for Tier 1');

  // Destroy both Light Frigates -> Tier 2 Heavy Frigates warp in + cutscene!
  for (const f of [...st1.frigates]) w.kill(f, pTeam0[0]);
  assert.equal(st1.tier, 2, 'Defenders advanced to Tier 2 Heavy Frigates');
  assert.equal(st1.frigates.filter(f => !f.dead).length, 2, '2 Heavy Frigates warped in');
  assert.equal(cutscenes.length, 2, 'Warp-in cutscene triggered for Tier 2');

  // Destroy both Heavy Frigates -> Tier 3 Flagship + 3 Escorts warp in + cutscene!
  for (const f of [...st1.frigates]) w.kill(f, pTeam0[0]);
  assert.equal(st1.tier, 3, 'Defenders advanced to Tier 3 Flagship');
  assert(st1.flagship && !st1.flagship.dead, 'Flagship warped in');
  assert(st1.escorts.filter(e => !e.dead).length >= 3, '3 Anti-Fighter Escorts warped in with Flagship');
  assert.equal(cutscenes.length, 3, 'Warp-in cutscene triggered for Tier 3 Flagship');

  // Destroy Flagship -> Victory!
  w.kill(st1.flagship, pTeam0[0]);
  assert.equal(w.winner, t0, 'Destroying Flagship wins Fleet Battle');
}

// 4. The Hangar's tiers: four free craft, two 500 BP Elites (no Hero limit or cooldown) and two Heroes per faction, all
// flown on the starfighter balance curve rather than the RTS's own pools.
{
  const { ELITE_BP_COST } = await import('../public/js/game/starfighterfleets.js');
  const { starfighterProfileForType } = await import('../public/js/game/starfighterdefs.js');
  for (const fac of ['Rebel', 'Empire', 'Underworld']) {
    const r = rosterForFaction(fac);
    assert.equal(r.length, 8, `${fac}: eight craft in the Hangar`);
    assert.equal(r.filter(x => !x.bp).length, 4, `${fac}: four free craft`);
    assert.equal(r.filter(x => x.elite && x.bp === ELITE_BP_COST && !x.hero).length, 2, `${fac}: two Elite craft`);
    assert.equal(r.filter(x => x.hero).length, 2, `${fac}: two Heroes`);
  }
  S.resetEntityIds();
  seedSim(9);
  const w = new S.World({ scene: new THREE.Scene(), fx: nothing, audio: nothing, map });
  w.modelOpts = { headless: true };
  w.artReady = () => true;
  w.fotgAI = true;
  w.onEvent = () => {};
  const t0 = w.addTeam(new S.Team(0, 'Underworld'));
  const t1 = w.addTeam(new S.Team(1, 'Empire'));
  const p0 = w.addPlayer(new S.Player(0, t0, { human: true, credits: 0, color: new THREE.Color(0x00aaff), name: 'P' }));
  w.addPlayer(new S.Player(1, t1, { human: false, credits: 0, color: new THREE.Color(0xff4422), difficulty: 'medium', name: 'AI' }));
  const sf = (w.starfighterMode = new StarfighterMode(w, 'flash_action'));
  sf.init();
  // Past the pre-match timer, with no squadron out yet.
  sf.matchLive = true;
  sf.preMatchTimer = 0;
  const ps = sf.playerState.get(p0.id);
  const st = sf.teamState.get(t0.id);
  ps.bp = 0;
  assert(sf.spawnPlayerSquadron(p0, 'StarViper_Squadron').why, 'an Elite needs its Battle Points');
  ps.bp = 700;
  const res = sf.spawnPlayerSquadron(p0, 'StarViper_Squadron');
  assert(res.ok, 'an Elite launches with 500 BP');
  assert.equal(ps.bp, 200, 'the Elite costs 500 BP');
  assert.equal(st.heroActives.length, 0, 'an Elite is not a Hero');
  assert(!(st.heroCooldown > 0), 'an Elite starts no Hero cooldown');
  const f = res.squad.fighters[0];
  const prof = starfighterProfileForType(f.type);
  assert.equal(f.maxHealth, prof.sfHull, 'the craft flies on its starfighter hull');
  assert.equal(f.maxShield, prof.sfShield, 'and its starfighter shields');
  const zu = starfighterProfileForType(db.type('Z95_Headhunter_Underworld_Squadron') && 'Z-95_Headhunter_Underworld');
  assert.equal(zu.id, 'z95_underworld', 'the Underworld Z-95 has its own torpedo profile');
  assert.equal(zu.ordnanceKind, 'torpedo');
  console.log('  hangar tiers: ok (4 free / 2 Elite / 2 Hero for 3 factions)');
}

console.log('starfighter mode audit: ok (Fleet Battle lanes + tickets, Flash Action, 5v5 MP, OOB)');
