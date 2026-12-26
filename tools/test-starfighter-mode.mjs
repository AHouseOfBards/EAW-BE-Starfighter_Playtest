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
const { StarfighterMode, FACTION_FLEETS, rosterForFaction, HERO_BP_COST, BF2_MATCH_TIME } = await import('../public/js/game/sfmode.js');
const { BF2_TICKETS, BF2_CORVETTE_TICKETS } = await import('../public/js/game/sffleetbattle.js');
const { sfSquadsPerSide: squadsPerSide } = await import('../public/js/game/sfmodes.js');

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
  assert(Math.max(...zs) - Math.min(...zs) > 7000, `the battle fills its height (${Math.round(Math.min(...zs))}..${Math.round(Math.max(...zs))})`);
  // Nearly every course has an enemy one close by.
  const alone = all.filter(l => Math.min(...all.filter(o => o.st !== l.st).map(o => sf.bf2CourseGap(l, o))) > 3200);
  assert(alone.length <= 4, `few courses are far from an enemy (${alone.length} of ${all.length})`);
  // No patterns: every ship has a course of its own, and hardly any follow one another on the same heading.
  assert.equal(all.length, 60, 'every ship has a course');
  const inLine = all.filter(l =>
    all.some(o => {
      if (o === l || Math.cos(o.angle - l.angle) < 0.94 || Math.abs(o.z - l.z) > 400) return false;
      const dx = o.x - l.x,
        dy = o.y - l.y;
      return Math.hypot(dx, dy) < 6000 && Math.abs(dy * l.dx - dx * l.dy) < 500;
    })
  );
  assert(inLine.length <= 4, `ships do not follow one another (${inLine.length} of ${all.length})`);
  for (const st of [st0, st1]) {
    const out = st.index === 0 ? -1 : 1;
    assert.equal(st.tickets, Math.round((BF2_TICKETS * squadsPerSide(sf.kind, sf.options)) / 16), 'each side starts with 250 tickets for every 16 squadrons');
    assert(!st.hangarShip, 'nobody needs a Hangar ship');
    assert.equal(sf.homeOf(st), null, 'and there is nowhere to repair or re-arm');
    assert(['flagship', 'heavy', 'frigate', 'cruiser'].every(c => st.lanes.some(l => l.cls === c)), 'every class of ship');
    assert(st.lanes.every(l => l.cls !== 'command'), 'no command ship on a Large map');
    for (const l of st.lanes) {
      assert(l.ships.length >= 1, 'every lane opens with ships in it');
      for (const u of l.ships) {
        assert(u.sfSetPiece && u.sfHullFloor > 0 && u.hyper && u.sfFlight, `${u.type.name} is a set piece jumping in`);
        const angDiff = Math.abs(Math.atan2(Math.sin(u.heading - l.angle), Math.cos(u.heading - l.angle)));
        assert(angDiff < 1e-4, 'lane ships cruise along their 360-degree lane');
        pieces.push(u);
      }
    }
    // Pilots launch anywhere that is clear of both fleets, at any height.
    const heights = [];
    for (let i = 0; i < 40; i++) {
      const p = sf.launchPoint(st);
      heights.push(p.z || 0);
      for (const u of w.units) {
        if (u.dead || u.isFighter || !u.sfRole) continue;
        const gap = sf.hullGap({ x: p.x, y: p.y, z: p.z || 0 }, u);
        assert(gap > 150, `a pilot launches clear of ${u.type.name} (${Math.round(gap)})`);
        if (u.player.team !== st.team) assert(gap > 1000, `and far from an enemy ${u.type.name} (${Math.round(gap)})`);
      }
    }
    assert(Math.max(...heights) - Math.min(...heights) > 400, 'at many heights');
  }
  // Both sides field exactly the same classes, each lane has its own, and every ship in it has arrived or is on its way.
  const classesOf = st => st.lanes.flatMap(l => l.slots).filter(q => q.ship && !q.ship.dead).map(q => q.cls).sort().join();
  assert.equal(classesOf(st0), classesOf(st1), 'both sides have the same classes');
  for (const st of [st0, st1]) assert(st.lanes.every(l => l.slots.every(q => q.ship?.type.name === q.type)), 'every place in every lane is filled');
  assert.equal(pieces.filter(u => u.type.name === 'Calamari_Cruiser').length, pieces.filter(u => u.type.name === 'Star_Destroyer').length, 'as many MC80s as Star Destroyers');
  const holds = pieces.map(u => u.hyper.holdUntil);
  assert(Math.max(...holds) - Math.min(...holds) > 6, `the fleets arrive over several seconds, not all at once (${(Math.max(...holds) - Math.min(...holds)).toFixed(1)} s)`);
  // The last ships of each fleet come in round the pilots once they have control: never across a pilot's way, and never
  // while a craft is where they will come out.
  {
    const late = st0.rear;
    assert(late.length >= 5 && late.length === st1.rear.length, `as many late ships on both sides (${late.length}, ${st1.rear.length})`);
    assert(late.every(u => u.hyper.holdUntil > sf.bf2ArrivedBy), 'they come after the opening');
    for (let k = 0; k < 60; k++) {
      const p = sf.bf2OpeningPoint(st0, k, k);
      if (!p) continue;
      const beside = u => Math.abs((p.y - u.hyper.ty) * Math.cos(u.hyper.h) - (p.x - u.hyper.tx) * Math.sin(u.hyper.h)) > (u.hitB || 200) + 500;
      assert(late.some(u => u.hyper.h === p.heading && beside(u)), 'a pilot starts alongside a ship to come, not in its way');
    }
    const u = late[0],
      H = u.hyper,
      craft = (back, side, human) => ({ isFighter: true, x: H.tx - Math.cos(H.h) * back - Math.sin(H.h) * side, y: H.ty - Math.sin(H.h) * back + Math.cos(H.h) * side, z: u.z, heading: H.h, speed: 0, player: { id: 5, human } });
    const clearWith = f => {
      const all = w.units;
      w.units = [f];
      const ok = sf.bf2WayIn(u);
      w.units = all;
      return ok;
    };
    assert(!clearWith(craft(0, 0, true)) && !clearWith(craft(0, 0, false)), 'a ship waits while a craft is where it will come out');
    assert(!clearWith(craft(2500, 0, true)), 'or a pilot is on its way in');
    assert(clearWith(craft(0, (u.hitB || 200) + 400, true)), 'and comes when they are beside it');
  }
  // No two hulls meet in three dimensions.
  for (const a of pieces) assert(sf.bf2PathClear(a.hyper.tx, a.hyper.ty, a.z, a.sfSlot.hull, a.heading, 0, 0, 0, 0, a), `${a.type.name} overlaps no other ship`);
  // Every ship has weight: none comes about faster than a ship its size should.
  for (const u of [...pieces, ...st0.roamers, ...st1.roamers])
    assert((u.turnRate * 180) / Math.PI < 12 && u.maxSpeed <= 62, `${u.type.name} turns at ${((u.turnRate * 180) / Math.PI).toFixed(1)} degrees/s`);
  // Lane ships fly straight down their lanes, at their lane's height, in three dimensions.
  for (let i = 0; i < 30 * 30; i++) w.update(1 / 30);
  // (with no command ships, the end of each fleet comes in once the pilots are flying: some may still be on their way)
  assert(pieces.every(u => !u.dead && !u.hyper?.out), 'nothing leaves in the opening half minute');
  assert(pieces.filter(u => !u.hyper).length > pieces.length * 0.7, 'most of the fleet is on station by then');
  for (const st of [st0, st1])
    for (const l of st.lanes)
      for (const u of l.ships.filter(u => !u.dead && !u.hyper)) {
        const perp = Math.abs(-(u.x - l.startX) * l.dy + (u.y - l.startY) * l.dx);
        assert(perp < 5, `${u.type.name} keeps to its 360-degree lane`);
        assert(Math.abs(u.z - sf.bf2CourseZ(l, (u.x - l.startX) * l.dx + (u.y - l.startY) * l.dy)) < 60, `${u.type.name} keeps its lane's height`);
      }
  assert(st0.roamers.length + st1.roamers.length >= 2, 'roaming corvettes are out');
  // 3D flight: a corvette whose course runs into a capital ship at its own height gets past it without touching it; one
  // far below it is not in the way at all. (tools/test-sf-corvettes.mjs has the rest of how they fly.)
  {
    const big = st1.capitals.find(u => !u.dead && !u.hyper);
    const rv = st0.roamers.find(e => !e.dead && !e.hyper) || st0.roamers[0];
    rv.hyper = null;
    const hb = sf.hullHeight(big),
      hr = sf.hullHeight(rv);
    const units = w.units;
    const path = (dz, secs) => {
      rv.x = big.x - 2500;
      rv.y = big.y;
      rv.z = big.z + hb.z0 - hr.z0 + dz;
      rv.heading = 0;
      rv.speed = rv.pitch = rv.roll = 0;
      rv.sfHelm = undefined;
      const F = (rv.sfFlight = { x: big.x + 2500, y: big.y, z: rv.z, speed: 95, until: 1e9 });
      big.speed = 0;
      const z0 = rv.z;
      let off = 0;
      w.units = [big, rv];
      for (let i = 0; i < secs * 30 && rv.x < F.x - 600; i++) {
        w.time += 1 / 30;
        sf.time += 1 / 30; // (the corvette looks about by the mode's own clock)
        sf.flyShip(rv, 1 / 30);
        off = Math.max(off, Math.hypot(rv.y - big.y, rv.z - z0));
        const dx = Math.abs((rv.x - big.x) * Math.cos(big.heading) + (rv.y - big.y) * Math.sin(big.heading) - (big.hitF || 0)),
          dy = Math.abs((rv.y - big.y) * Math.cos(big.heading) - (rv.x - big.x) * Math.sin(big.heading) - (big.hitL || 0)),
          dv = Math.abs(rv.z + hr.z0 - big.z - hb.z0);
        assert(dx > big.hitA || dy > big.hitB || dv > hb.h, 'a corvette never flies into a capital ship');
      }
      w.units = units;
      return { off, there: rv.x > big.x + big.hitA };
    };
    const time = w.time,
      modeTime = sf.time,
      level = path(0, 120);
    assert(level.there, 'a corvette gets past a ship in its way');
    const below = path(-(hb.h + hr.h + 600), 60);
    assert(below.there && below.off < 5, `a ship far above is not in the way (off its line by ${below.off.toFixed(1)})`);
    w.time = time;
    sf.time = modeTime;
    rv.sfFlight = null;
    rv.sfHelm = undefined;
  }
  const aiSq = w.squads.filter(q => !q.dead && !q.player.human);
  assert(aiSq.length >= 12, `the sky fills with AI squadrons (${aiSq.length})`);
  const ys = aiSq.map(q => q.fighters.find(f => !f.dead)).filter(Boolean).map(f => f.y);
  console.log(`  fleet battle squadrons spread over ${Math.round(Math.max(...ys) - Math.min(...ys))} units of the battle's length`);
  {
    // Fleet ships are hit as one hull: no hardpoint of theirs is a target or can be shot away.
    const ship = pieces.find(u => !u.dead && u.hardpoints?.some(h => h.destroyable && h.alive));
    assert(pieces.every(u => u.sfNoHp), 'fleet ships take hits on the hull only');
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
    const topShip = pieces.reduce((best, u) => (!best || u.z > best.z ? u : best), a);
    const clear = w.sfSightBlocked(topShip, { x: topShip.x, y: topShip.y, z: topShip.z + 5000 }, topShip.x, topShip.y, topShip.z + (topShip.hitZ || 0) + topShip.hitC + 5);
    assert(!clear, 'an open line of fire is clear');
    // A shot bursts on a ship of its own side it flies into, and does it no harm.
    w.makeHitGrid();
    const cz = ship.z + (ship.hitZ || 0);
    const hit = w.shotStrike(ship.player.team, ship.x - 3000, ship.y, cz, ship.x + 3000, ship.y, cz, 6000, b2);
    assert(hit >= 0 && w._hitters[hit].player.team === ship.player.team, 'a shot stops on a friendly hull');
    const own = w.shotStrike(ship.player.team, ship.x - 3000, ship.y, cz, ship.x + 3000, ship.y, cz, 6000, ship);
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
  lead.x = lead.y = 0; // (it has come in)
  w.update(1 / 30);
  lead.x = w.max.x + 150;
  lead.y = 0;
  lead.heading = 0;
  lead.pitch = 0;
  w.update(1 / 30);
  assert(lead.x > w.max.x, 'Fighter flies past map edge without hard wall clamp');
  assert(lead.oobTimer > 0 && lead.oobTimer <= 15, `OOB countdown started (${lead.oobTimer})`);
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

  // A scripted loss breaks one up quietly (no popup banner) and costs no tickets.
  const beforeScuttle = st1.tickets;
  sf.bf2Scuttle(st1, cap);
  assert(cap.dead, 'a scripted loss destroys the ship');
  assert(!events.some(([k, d]) => k === 'sfPhaseBanner' && d.kind === 'capital_lost'), 'scripted capital loss does not show a popup banner');
  assert.equal(st1.tickets, beforeScuttle, 'a scripted loss costs no tickets');

  // Focus-fire corvettes: one jumps in at a time (never a pair), each worth fifteen tickets to the enemy, two at most.
  sf.bf2Corvettes(st1);
  assert.equal(st1.escorts.filter(e => e.sfFocus && !e.dead).length, 1, 'one focus-fire corvette jumps in at a time');
  sf.bf2Corvettes(st1);
  sf.bf2Corvettes(st1);
  const corvettes = st1.escorts.filter(e => e.sfFocus && !e.dead);
  assert.equal(corvettes.length, 2, 'a side has two focus-fire corvettes out at most');
  // (well apart in all three directions, as the game places them: one may come in high above the other)
  const [here, there] = corvettes.map(e => ({ x: e.hyper ? e.hyper.tx : e.x, y: e.hyper ? e.hyper.ty : e.y, z: e.z || 0 }));
  const apart = Math.hypot(here.x - there.x, here.y - there.y, here.z - there.z);
  assert(apart > 1000, `and they are not together (${Math.round(apart)} apart, ${Math.round(Math.abs(here.z - there.z))} of it in height)`);
  assert(!events.some(([k, d]) => k === 'sfPhaseBanner' && d.kind === 'corvettes'), 'corvettes arrive without a banner');
  for (const e of corvettes) e.hyper = null;
  w.kill(corvettes[0], p0);
  assert.equal(st1.tickets, beforeScuttle - BF2_CORVETTE_TICKETS, 'a focus corvette lost costs fifteen tickets');

  // A craft costs its share of a squadron's five tickets (the fractions carried for its side), the pilot's own the
  // same as an AI's.
  const ai = w.units.find(u => u.isFighter && !u.dead && u.player?.team === t1 && u.squad?.isSquad);
  if (ai) {
    const before = st1.tickets,
      debt = st1.ticketDebt || 0,
      size = Math.max(ai.squad.members?.length || ai.squad.type?.list?.('Squadron_Units')?.length || 0, ai.squad.fighters.length),
      share = 5 / size;
    w.kill(ai, p0);
    assert.equal(st1.tickets, before - Math.floor(debt + share + 1e-9), 'an AI craft lost costs its share of its squadron\'s tickets');
    assert(Math.abs((st1.ticketDebt || 0) - ((debt + share) % 1)) < 1e-6, 'the rest of its share is carried');
  }
  const before0 = st0.tickets,
    debt0 = st0.ticketDebt || 0,
    mine = ps0.squad.fighters.find(f => !f.dead),
    mineSize = Math.max(ps0.squad.members?.length || ps0.squad.type?.list?.('Squadron_Units')?.length || 0, ps0.squad.fighters.length);
  mine.sfPiloted = true;
  w.kill(mine, null);
  assert.equal(st0.tickets, before0 - Math.floor(debt0 + 5 / mineSize + 1e-9), 'the pilot craft costs its share, as an AI craft does');

  // An ion hit that cuts a fighter's engines shows on it, and for its pilot, exactly as long as it is slowed.
  {
    const { ionLeft, ionBurst, drawIonHull, drawIonView } = await import('../public/js/game/sfion.js');
    const f = w.units.find(q => q.isFighter && !q.dead && !q.hyper && q.energy?.value > 0 && !q.statuses.length && !w.ionImmune(q));
    const bolts = [],
      glows = [],
      near = { x: f.x + 60, y: f.y, z: f.z };
    const draw = cam => drawIonHull(f, { add: (...a) => bolts.push(a) }, { add: (...a) => glows.push(a) }, cam);
    assert(ionLeft(f) === 0 && !draw(near) && !bolts.length, 'nothing shows on a craft that has not been hit');
    f.shield = 0;
    f.spawnProtectUntil = 0;
    const ion = db.type('Proj_Ship_Ion_Cannon_Small');
    w.damage(f, 20, { damageType: ion.str('Damage_Type'), proj: ion, shields: true, hull: false });
    assert(f.mods.speed < 1 && ionLeft(f) > 1 && ionBurst(f) > 0.9, `an ion hit slows it (${ionLeft(f).toFixed(0)} s)`);
    assert(draw(near) && bolts.length > 10 && glows.length && [...bolts, ...glows].flat().every(Number.isFinite), 'lightning plays over its hull');
    assert(!draw({ x: f.x + 9000, y: f.y, z: f.z }), 'but is not drawn from far away');
    const said = [],
      ctx = new Proxy({}, { get: (t, k) => (k === 'createRadialGradient' ? () => ({ addColorStop() {} }) : k === 'fillText' ? s => said.push(s) : () => {}), set: () => true });
    assert(drawIonView(ctx, f, { width: 1600, height: 900, cockpit: 1 }) && /ION HIT/.test(said[0]), 'and its pilot is told');
    said.length = 0;
    assert(drawIonView(ctx, f, { width: 1600, height: 900, label: false }) && !said.length, 'with the HUD off, only by the lightning');
    for (const s of f.statuses) s.until = w.time;
    assert(ionLeft(f) === 0 && !draw(near), 'it ends with the slowdown');

    // After an ion effect a starfighter cannot be ioned again for SF_ION_IMMUNE seconds, and one cannot be extended.
    const { SF_ION_MAX, SF_ION_IMMUNE } = await import('../public/js/game/sim.js');
    const { SF_ION_TURRET_EVERY } = await import('../public/js/game/sfguns.js');
    const t0 = w.time,
      hitIt = () => {
        f.statuses.length = 0;
        f.energy.value = f.energy.cap;
        f.shield = 0;
        w.damage(f, 20, { damageType: ion.str('Damage_Type'), proj: ion, shields: true, hull: false });
        return ionLeft(f);
      };
    f.sfIonSafe = 0;
    f.sfIonAt = -1;
    const held = hitIt();
    assert(held > 0 && held <= SF_ION_MAX + 1e-6, `an ion hit lasts at most ${SF_ION_MAX} s (${held})`);
    w.time = t0 + held / 2;
    assert.equal(hitIt(), 0, 'a second hit during the effect adds nothing');
    w.time = t0 + held + SF_ION_IMMUNE - 0.1;
    assert.equal(hitIt(), 0, 'nor does one just before the immunity ends');
    w.time = t0 + held + SF_ION_IMMUNE + 0.1;
    assert(hitIt() > 0, 'after it, a hit works again');
    w.time = t0;
    f.statuses.length = 0;
    f.sfIonSafe = 0;
    f.sfIonAt = -1;

    // A pilot's ion turret fires once every SF_ION_TURRET_EVERY seconds.
    const foe = w.units.find(q => q.isFighter && !q.dead && !q.hyper && q.player.id >= 0 && q.player.team !== f.player.team),
      was = [foe.x, foe.y, foe.z, foe.spawnProtectUntil],
      turret = { autoTurretCd: 0 };
    Object.assign(foe, { x: f.x + 100, y: f.y, z: f.z, spawnProtectUntil: 0 });
    // (moved next to the pilot, it is in sight: the fog has not had a step to see it there)
    foe.seenBy |= f.player.bit;
    w.updatePlayerAutoTurret(f, 1 / 30, turret, { id: 'ywing' });
    assert.equal(turret.autoTurretCd, SF_ION_TURRET_EVERY, 'the ion turret waits between shots');
    [foe.x, foe.y, foe.z, foe.spawnProtectUntil] = was;
  }

  // A scripted loss takes its time: the ship burns, with its guns silent, and only then blows up.
  {
    const lost = st0.capitals.find(u => sf.bf2Free(u));
    sf.bf2Doom(lost);
    assert(!lost.dead && lost.sfDoom && !sf.bf2Free(lost), 'a lost ship does not vanish at once');
    for (let i = 0; i < 30 * 8; i++) w.update(1 / 30);
    assert(!lost.dead && lost.health < lost.maxHealth * 0.5, 'it burns');
    assert(!w.fireHardpoint(lost, lost.hardpoints.find(h => h.isWeapon)), 'with its guns silent');
    for (let i = 0; i < 30 * 8 && !lost.dead; i++) w.update(1 / 30);
    assert(lost.dead, 'and blows up');
    // Its place is filled by a ship of the same class.
    const slot = lost.sfSlot,
      oldAngle = lost.sfLane.angle;
    for (let i = 0; i < 30 * 150 && !(slot.ship && slot.ship !== lost); i++) w.update(1 / 30);
    assert(slot.ship && slot.ship !== lost && slot.ship.type.name === lost.type.name, 'its place is filled by the same class');
    assert(slot.ship.sfLane.angle !== oldAngle, 'on a course of its own');
  }

  // Ships sent off together still leave one after another.
  {
    const two = st1.lanes.flatMap(l => l.ships).filter(u => sf.bf2Free(u)).slice(0, 2);
    for (const u of two) sf.bf2Depart(u);
    const apart = Math.abs(two[0].sfFlight.departAt - two[1].sfFlight.departAt);
    assert(apart >= 8 - 1e-6, `jumps out are spaced out (${two.length} ships, ${apart} s apart)`);
  }

  // A ship that has been relieved gathers way, jumps out and leaves the map.
  const u = st0.lanes.flatMap(l => l.ships).find(q => sf.bf2Free(q));
  sf.bf2Depart(u);
  assert(!u.hyper, 'it does not jump at once');
  for (let i = 0; i < 30 * 60 && !u.hyper && !u.dead; i++) w.update(1 / 30);
  assert(u.hyper && u.hyper.out, 'a relieved ship jumps out');
  for (let i = 0; i < 30 * 8 && !u.dead; i++) w.update(1 / 30);
  assert(u.dead, 'the jump out takes it off the map');

  // Out of tickets: the other side wins.
  st0.tickets = 1;
  const last = w.units.find(f => f.isFighter && !f.dead && f.player?.team === t0);
  if (last) {
    w.kill(last, null);
    assert.equal(w.winner, t1, 'out of tickets: the other side wins');
  }
  // The ending: half the beaten fleet is lost and the rest jumps away, one ship after another all through the scene.
  {
    const ec = events.find(([k]) => k === 'sfEndCutscene')[1];
    assert(ec.duration >= 12 && ec.acts.every(q => q.unit && q.at > 0 && q.at < ec.duration), 'the ending says what each ship does, within its time');
    for (const kind of ['last', 'final', 'runner']) assert.equal(ec.acts.filter(q => q.kind === kind).length, 1, `one ship is the ${kind}`);
    const fleet = st0.lanes.flatMap(l => l.ships).filter(q => !q.dead && !q.hyper);
    const winners = st1.lanes.flatMap(l => l.ships).filter(q => !q.dead && !q.hyper);
    const lost = [],
      fled = [],
      known = new Set();
    for (let i = 0; i < 30 * ec.duration; i++) {
      w.update(1 / 30);
      for (const q of fleet) {
        if (known.has(q) || !(q.dead || q.hyper?.out)) continue;
        known.add(q);
        (q.hyper?.out ? fled : lost).push(i / 30);
      }
    }
    assert.equal(known.size, fleet.length, 'every ship of the beaten fleet is accounted for');
    assert(Math.abs(lost.length - fled.length) <= 1, `half are lost, half get away (${lost.length}, ${fled.length})`);
    for (const list of [lost, fled]) {
      assert(list.at(-1) - list[0] > 7, 'all through the scene');
      assert(list.filter((t, i) => i && t - list[i - 1] < 0.1).length <= list.length / 5, 'hardly ever two at once');
    }
    assert(winners.every(q => !q.dead), 'the winners lose nothing');
    console.log(`  ending: ${lost.length} lost at ${lost.map(t => t.toFixed(1)).join(' ')}; ${fled.length} away at ${fled.map(t => t.toFixed(1)).join(' ')}`);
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
    // (after a moment, so the pilot sees they were shot down: PILOT_HANDOVER_S)
    assert(next && !w.isPossessed(next), 'The next wingman is not flown the moment the fighter dies');
    for (let k = 0; k < 40; k++) w.update(1 / 30);
    assert(next && w.isPossessed(next) && next.sfPiloted, 'The battle hands the pilot the next wingman when their fighter dies');
    execute(w, pilot, { c: 'bfSteer', id: enc.id, m: null });
    assert(!sq.direct && !w.isPossessed(next), 'Releasing through bfSteer ends possession');
  }

  // Push Morale to +100 -> Tier 1 Light Frigates jump in + cutscene.
  w.starfighterMode.shiftMorale(0, 100);
  const st1 = w.starfighterMode.teamState.get(t1.id);
  assert.equal(st1.tier, 1, 'Defenders advanced to Tier 1 Light Frigates');
  assert.equal(st1.frigates.length, 2, '2 Light Frigates warped in');
  assert.equal(st1.escorts.length, 1, '1 Anti-Fighter Escort warped in with Light Frigates');
  assert.equal(cutscenes.length, 1, 'Warp-in cutscene triggered for Tier 1');

  // Destroy both Light Frigates -> Tier 2 Heavy Frigates jump in + cutscene.
  for (const f of [...st1.frigates]) w.kill(f, pTeam0[0]);
  assert.equal(st1.tier, 2, 'Defenders advanced to Tier 2 Heavy Frigates');
  assert.equal(st1.frigates.filter(f => !f.dead).length, 2, '2 Heavy Frigates warped in');
  assert.equal(cutscenes.length, 2, 'Warp-in cutscene triggered for Tier 2');

  // Destroy both Heavy Frigates -> Tier 3 Flagship + 3 Escorts jump in + cutscene.
  for (const f of [...st1.frigates]) w.kill(f, pTeam0[0]);
  assert.equal(st1.tier, 3, 'Defenders advanced to Tier 3 Flagship');
  assert(st1.flagship && !st1.flagship.dead, 'Flagship warped in');
  assert(st1.escorts.filter(e => !e.dead).length >= 3, '3 Anti-Fighter Escorts warped in with Flagship');
  assert.equal(cutscenes.length, 3, 'Warp-in cutscene triggered for Tier 3 Flagship');
  for (const c of cutscenes) {
    assert(c.title && c.foeTitle && c.title !== c.foeTitle, 'each side has its own cutscene title');
    assert(/DEFEND (THEM|IT)$/.test(c.subtitle) && /DESTROY (THEM|IT)$/.test(c.foeSubtitle), `cutscene orders for each side: ${c.subtitle} / ${c.foeSubtitle}`);
  }

  // Destroy Flagship -> Victory.
  w.kill(st1.flagship, pTeam0[0]);
  assert.equal(w.winner, t0, 'Destroying Flagship wins Fleet Battle');
}

// 4. The Hangar's tiers: four free craft, two 500 BP Elites (no Hero limit or cooldown) and two Heroes per faction, all
// flown on the starfighter balance curve rather than the RTS's own pools.
{
  const { ELITE_BP_COST } = await import('../public/js/game/sfstats.js');
  const { starfighterProfileForType } = await import('../public/js/game/sfdefs.js');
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
  // (a combat bonus used to put its file's shields back in place of those)
  const { CombatMods, MOD } = await import('../public/js/game/combatmods.js');
  const mods = (f.cmods ||= new CombatMods());
  mods.set(MOD.DAMAGE, 'test', f, 0.1);
  f.applyBonuses();
  assert.equal(f.maxShield, prof.sfShield, 'a bonus to its guns leaves its shields alone');
  mods.set(MOD.SHIELD, 'test', f, 0.5);
  f.applyBonuses();
  assert(Math.abs(f.maxShield - prof.sfShield * 1.5) < 1e-6, 'one to its shields raises its own');
  mods.drop(f);
  f.applyBonuses();
  assert(Math.abs(f.maxShield - prof.sfShield) < 1e-6, 'and they are as before once it is gone');
  const zu = starfighterProfileForType(db.type('Z95_Headhunter_Underworld_Squadron') && 'Z-95_Headhunter_Underworld');
  assert.equal(zu.id, 'z95_underworld', 'the Underworld Z-95 has its own torpedo profile');
  assert.equal(zu.ordnanceKind, 'torpedo');
  console.log('  hangar tiers: ok (4 free / 2 Elite / 2 Hero for 3 factions)');
}

// 5. Flash Action's pacing: a full opening dogfight, kills and damage that move morale (with the pilot told so), the
// Flagship's screen coming back once at most, a Hero slot kept for the pilots, and a battle clock with a tiebreak.
{
  const { FA_LEAD, FA_MATCH_TIME, FA_LAST_FIGHT, FA_FRIGATE_TOLL } = await import('../public/js/game/sfmode.js');
  const { sfSquadsPerSide } = await import('../public/js/game/sfmodes.js');
  const make = (seed, kind = 'flash_action', options = undefined) => {
    S.resetEntityIds();
    seedSim(seed);
    const w = new S.World({ scene: new THREE.Scene(), fx: nothing, audio: nothing, map });
    w.modelOpts = { headless: true };
    w.artReady = () => true;
    w.fotgAI = true;
    const events = [];
    w.onEvent = (k, d) => events.push([k, d]);
    const t0 = w.addTeam(new S.Team(0, 'Rebel'));
    const t1 = w.addTeam(new S.Team(1, 'Empire'));
    const p0 = w.addPlayer(new S.Player(0, t0, { human: true, credits: 0, color: new THREE.Color(0x00aaff), name: 'P' }));
    w.addPlayer(new S.Player(1, t1, { human: false, credits: 0, color: new THREE.Color(0xff4422), difficulty: 'medium', name: 'AI' }));
    const sf = (w.starfighterMode = new StarfighterMode(w, kind, options));
    sf.init();
    // (the pilot picks the X-wing in the Hangar before the start: nothing launches a pilot who picked nothing)
    sf.spawnPlayerSquadron(p0, 'Rebel_X-Wing_Squadron');
    return { w, sf, t0, t1, p0, events, st0: sf.teamState.get(t0.id), st1: sf.teamState.get(t1.id) };
  };
  // Repair and re-arm: beside its own side's Hangar ship a Flash Action pilot's craft gets its hull and ordnance back.
  // In a Deep Strike, where there is none, it gets neither at its launch point nor beside its own side's target.
  for (const [kind, attackerTeam] of [['flash_action', 0], ['deep_strike', 0], ['deep_strike', 1]]) {
    const b = make(41, kind, { variant: 'capital', attackerTeam });
    b.w.sfNoOpening = true;
    b.sf.beginLiveBattle();
    for (let i = 0; i < 30 * 12; i++) b.w.update(1 / 30);
    const ps = b.sf.playerState.get(b.p0.id),
      lead = ps.squad.isSquad ? ps.squad.fighters.find(f => !f.dead) : ps.squad,
      flash = kind === 'flash_action',
      tag = `${kind} (${flash ? 'Hangar ship' : b.st0.attacking ? 'attackers' : 'defenders'})`;
    assert.equal(!!b.st0.hangarShip, flash, `${tag}: a Hangar ship only in Flash Action`);
    for (const at of flash ? [b.st0.hangarShip] : [b.st0.stageAnchor, b.st0.target].filter(Boolean)) {
      lead.fstate.torpAmmo = 0;
      lead.health = lead.maxHealth * 0.5;
      lead.lastHitTime = -99;
      if (ps.squad.direct) ps.squad.direct.rearmAdd = 0;
      for (let i = 0; i < 90; i++) {
        // (held there: only the mode's own step is run, so nothing else can heal it or use its ordnance)
        Object.assign(lead, { x: at.x, y: at.y, z: at.z || 0 });
        b.sf.update(1 / 30);
      }
      assert.equal(lead.fstate.torpAmmo > 0, flash, `${tag}: ordnance ${flash ? 'comes back' : 'does not come back'}`);
      assert.equal(lead.health > lead.maxHealth * 0.51, flash, `${tag}: the hull ${flash ? 'is repaired' : 'is not repaired'}`);
      assert.equal(!!lead.sfRepairing, flash, `${tag}: and the pilot is ${flash ? '' : 'not '}told so`);
    }
    const hud = b.sf.getHudState(b.p0);
    assert.equal(hud.canRearm, flash, `${tag}: the HUD knows`);
    assert.equal(hud.objectives.some(o => o.label === 'HANGAR'), flash, `${tag}: a Hangar marker only where there is one`);
  }
  console.log('  repair and re-arm: ok (Flash Action only)');

  // An attack that runs out of time: a short dogfight at level morale decides the next offense. Ships lost in it do not
  // end it, level morale favours the side that was not attacking, and the next attack sends the next ships.
  {
    const { FA_STALL_DOGFIGHT } = await import('../public/js/game/sfmode.js');
    const b = make(31);
    b.w.sfNoOpening = true;
    b.sf.beginLiveBattle();
    b.sf.beginOffense(0);
    assert.equal(b.st1.tier, 1, 'the first attack meets the light frigates');
    b.sf.phaseTimer = 0.01;
    b.sf.updateFlashAction(1 / 30);
    assert.equal(b.sf.phase, 'dogfight', 'an attack out of time goes to a dogfight');
    assert.equal(b.sf.phaseTimer, FA_STALL_DOGFIGHT, 'a short one');
    assert.equal(b.sf.morale, 0, 'at level morale');
    const attacker = b.st0.owner;
    for (const f of [...b.st1.frigates]) b.w.kill(f, attacker);
    assert(!b.st1.frigates.some(f => f && !f.dead), 'the frigates are lost in the dogfight');
    assert.equal(b.sf.phase, 'dogfight', 'which does not end it');
    assert.equal(b.st1.tier, 1, 'or send the next ships');
    b.sf.morale = 0;
    assert.equal(b.sf.dogfightWinner(), 1, 'level: the side that was not attacking');
    b.sf.morale = 5;
    assert.equal(b.sf.dogfightWinner(), 0, 'else the side ahead');
    b.sf.phaseTimer = 0.01;
    b.sf.updateFlashAction(1 / 30);
    assert.equal(b.sf.attackerTeamIdx, 0, 'who gets the offense');
    assert.equal(b.st1.tier, 2, 'against the next ships');
    assert.equal(b.sf.phase, 'heavy_frigates', 'in the next stage');
    console.log('  flash action stalled attack: ok');
  }
  const { w, sf, p0, events, st0, st1 } = make(21);
  execute(w, p0, { c: 'sfSpawn', ship: 'Rebel_X-Wing_Squadron' });
  sf.beginLiveBattle();
  assert.equal(st0.aiFighters.length, sfSquadsPerSide('flash_action') - 1, 'the pilot side opens with every AI seat filled');
  assert.equal(st1.aiFighters.length, sfSquadsPerSide('flash_action'), 'and so does the AI side');
  assert.equal(sf.sideName(st0), 'Rebel Alliance', 'sides go by their faction names');
  assert.equal(sf.getHudState(p0).team1.name, 'Galactic Empire');
  // kills: 8 a fighter, the third in a short time a streak; the pilot sees each
  const { isBomberType } = await import('../public/js/game/sfstats.js');
  const enemy = () => st1.aiFighters.flatMap(q => q.fighters).find(f => !f.dead && !isBomberType(f.type));
  const m0 = sf.morale;
  // (scaled by the squadron's size against a five-ship flight: a seven-ship wing's craft is worth 5/7 of 8)
  const victim = enemy(),
    size = Math.max(3, Math.min(7, Math.max(victim.squad.members?.length || victim.squad.type?.list?.('Squadron_Units')?.length || 5, victim.squad.fighters.length)));
  w.kill(victim, p0);
  assert.ok(Math.abs(sf.morale - m0 - (8 * 5) / size) < 1e-9, 'a fighter kill is 8 morale for a five-ship flight');
  w.kill(enemy(), p0);
  w.kill(enemy(), p0);
  assert.ok(Math.abs(sf.morale - m0 - ((3 * 8 * 5) / size + 4)) < 1e-9, 'a third kill in a short time is a streak');
  const notes = () => events.filter(([k]) => k === 'sfKillNote').map(([, d]) => d);
  assert.equal(notes().length, 3, 'the kill feed names each kill');
  assert(notes().every(n => n.player === p0 && n.kind === 'kill' && n.bp === 80 && n.name && !n.name.includes('_')), 'with its name and points');
  assert(!events.some(([k, d]) => k === 'sfScore' && d.reason), 'and the objective line stays clear of fighter kills');
  // an assist: hit in the last ten seconds, then killed by someone else
  {
    const mate = [...sf.playerState.values()].find(q => q.player.team === st0.team && !q.player.human).player;
    const hit = (f, ago) => (f.sfHitBy = new Map([[p0.id, w.time - ago]]));
    const a = enemy();
    hit(a, 9);
    w.kill(a, mate);
    assert.equal(notes().at(-1).kind, 'assist', 'a hit 9 seconds before is an assist');
    assert.equal(sf.getScoreboard().rows.find(r => r.human && r.teamId === p0.team.id)?.assists, 1, 'and the scoreboard counts it');
    const n = notes().length,
      b = enemy();
    hit(b, 11);
    w.kill(b, mate);
    assert.equal(notes().length, n, 'one 11 seconds before is not');
    // and the hits themselves are noted as they land
    const c = enemy();
    c.hyper = null;
    c.spawnProtectUntil = 0;
    const mine = sf.playerState.get(p0.id).squad.fighters[0];
    w.damage(c, 1, { from: mine });
    assert(c.sfHitBy?.has(p0.id), "a pilot's hit on a fighter is remembered");
  }
  // only a strike event's bomber is an intercept
  {
    const score = () => events.filter(([k, d]) => k === 'sfScore' && d.reason === 'BOMBER INTERCEPT').length;
    const seq = st1.aiWaveSeq,
      flying = st1.aiFighters.length,
      pilots = () => JSON.stringify([...sf.playerState.values()].map(ps => [ps.player.id, ps.bp, ps.score, ps.kills, ps.deaths, ps.hardpoints]));
    for (const p of st1.aiPilots) sf.playerState.get(p.id).bp = 5000;
    const was = pilots();
    const bombers = sf.spawnAiWave(st1, true, 2).flatMap(q => q.fighters);
    // a strike is an event: its bombers are the commander's, so no pilot's seat, Battle Points or score
    assert(bombers.length && bombers.every(b => b.player === st1.owner && b.player.sfCommander), 'bombers fly for the commander');
    assert(!sf.playerState.has(st1.owner.id), 'who is on no scoreboard');
    assert(st1.aiWaveSeq === seq && st1.aiFighters.length === flying, 'and they take no AI squadron\'s place');
    sf.onCapitalDamaged({ isFighter: false, player: p0, maxHealth: 1000, health: 900 }, bombers[0], 5000);
    sf.onHardpointDestroyed({ unit: { player: p0 } }, bombers[0]);
    assert.equal(pilots(), was, 'what they do, and flying them, earns and costs no pilot anything');
    const bp0 = sf.playerState.get(p0.id).bp;
    w.kill(bombers[0], p0);
    assert.equal(score(), 0, 'a bomber outside a strike is not an intercept');
    assert.equal(sf.playerState.get(p0.id).bp - bp0, 80, 'and is worth what a fighter is');
    const last = bombers.at(-1);
    last.sfEventBomber = true;
    w.kill(last, p0);
    assert.equal(score(), 1, "a strike's bomber is");
    assert.equal(sf.playerState.get(p0.id).bp - bp0, 200, 'and is worth 120');
  }
  assert(sf.getHudState(p0).nextStep, 'the HUD says what to do next');
  // The offense changing hands, and a new tier jumping in, leave every fighter flying where it is; only ships jump in.
  // Launch points follow the battle: about as far from it for both sides.
  {
    const fighters = () => w.units.filter(u => u.isFighter && !u.dead && !u.hyper);
    const front = st => {
      const f = sf.flashFront();
      return [0, 1, 2, 3].map(() => sf.launchPoint(st)).map(p => Math.hypot(p.x - f.x, p.y - f.y));
    };
    const was = fighters().map(u => [u, u.x, u.y, u.z]);
    sf.beginOffense(0);
    assert(sf.cutsceneTimer > 0 && st1.frigates.length === 2 && st1.frigates.every(f => f.hyper), 'the frigates jump in, in a cutscene');
    assert(was.every(([u, x, y, z]) => !u.dead && !u.hyper && u.x === x && u.y === y && u.z === z), 'and every fighter flies on');
    for (const st of [st0, st1]) for (const d of front(st)) assert(d > 1000 && d < 4200, `${st.index ? 'defenders' : 'attackers'} launch near the battle (${Math.round(d)})`);
    const bombers = sf.spawnAiWave(st0, true, 1).flatMap(q => q.fighters);
    for (const b of bombers) b.hyper = null;
    sf.activeEvent = { kind: 'bomber_raid', attackerTeamId: st0.team.id, units: bombers };
    sf.beginOffense(1);
    assert(bombers.length && bombers.every(b => !b.dead && b.hyper?.out), 'a strike whose side loses the offense jumps out');
    // One that runs out of time in the attack fights on: marked still, the next strike is not held up, and it goes with the offense.
    sf.beginOffense(0);
    const late = sf.spawnAiWave(st0, true, 1).flatMap(q => q.fighters);
    for (const b of late) b.hyper = null;
    sf.activeEvent = { kind: 'bomber_raid', attackerTeamId: st0.team.id, units: late.slice(), expiresAt: sf.time };
    sf.cutsceneTimer = 0;
    for (let i = 0; i < 4; i++) sf.update(0.05);
    assert(!sf.activeEvent && late.some(b => !b.dead) && late.every(b => b.dead || sf.strikeLate.units.includes(b)), 'the strike is over, its bombers are not');
    assert(sf.getHudState(p0).objectives.some(o => o.label === 'PROTECT'), 'and they keep their marks');
    sf.beginOffense(1);
    assert(!sf.strikeLate && late.every(b => b.dead || b.hyper?.out), 'until their side loses the offense');
  }
  // damage to the side under attack moves morale for the attackers
  sf.beginOffense(0);
  assert(/FRIGATE/.test(sf.getHudState(p0).nextStep), `on offense: ${sf.getHudState(p0).nextStep}`);
  const fr = st1.frigates[0];
  for (const u of [fr]) u.hyper = null;
  const m1 = sf.morale;
  w.damage(fr, fr.maxHealth * 0.2, { from: st0.aiFighters[0].fighters[0], shields: false });
  assert(sf.morale > m1, `wearing a frigate down moves morale (${(sf.morale - m1).toFixed(1)})`);
  {
    // the attackers' lead is capped, and every stage and change of offense starts level
    sf.shiftMorale(0, 500);
    assert.equal(sf.morale, FA_LEAD, 'the side on offense can only build up so much');
    const tier = st1.tier;
    sf.shiftMorale(1, 100 + FA_LEAD);
    assert.equal(sf.attackerTeamIdx, 1, 'so the defenders can always take the offense back');
    assert.equal(sf.morale, 0, 'and it starts level');
    sf.beginOffense(0);
    assert.equal(sf.morale, 0);
    assert.equal(st1.tier, tier, 'with the same ships to fight over');
  }
  // the defenders see what to protect
  const ai1 = [...sf.playerState.values()].find(ps => ps.player.team === st1.team)?.player;
  assert(sf.getHudState(ai1).objectives.some(o => o.label === 'PROTECT'), 'the side on defense is shown what to protect');
  st0.raider.hyper = null;
  assert(sf.getHudState(ai1).objectives.some(o => o.label === 'RAIDER'), "and the attackers' raider is marked");
  // the Flagship's screen comes back once
  for (const f of [...st1.frigates]) w.kill(f, p0);
  for (const f of [...st1.frigates]) w.kill(f, p0);
  assert.equal(st1.tier, 3, 'flagship tier');
  const killEscorts = () => {
    for (const e of [...st1.escorts]) w.kill(e, p0);
    st1.escorts = [];
  };
  killEscorts();
  st1.corvetteRespawnTimer = 0;
  sf.update(0.05);
  assert.equal(st1.escorts.length, 1, 'a Flagship escort comes back once');
  killEscorts();
  st1.corvetteRespawnTimer = 0;
  sf.update(0.05);
  assert.equal(st1.escorts.length, 0, 'and not again');
  // the clock: both Flagships come in for a last fight, a side's weaker for the frigates it has lost
  const lost = sf.frigatesLost(st0),
    had = st1.flagship.health / st1.flagship.maxHealth;
  sf.time = FA_MATCH_TIME - 0.01;
  sf.update(0.05);
  assert.equal(w.winner, null, 'the battle goes on');
  assert.equal(sf.phase, 'last_fight');
  assert(st0.flagship && !st0.flagship.dead && st0.tier === 3, 'the Flagship that was not here comes in');
  assert(Math.abs(st0.flagship.health / st0.flagship.maxHealth - (1 - FA_FRIGATE_TOLL * lost)) < 0.02, `short of ${lost} frigates' worth of hull`);
  assert(Math.abs(st1.flagship.health / st1.flagship.maxHealth - had) < 0.02, 'and the one that was here is as hurt as before');
  assert(Math.abs(sf.getHudState(ai1).matchTimeLeft - FA_LAST_FIGHT) < 0.1, 'with a clock of its own');
  assert.equal(sf.bomberTargetOf(st1), st1.flagship, 'and the bombers go for the Flagship');
  sf.shiftMorale(0, 500);
  assert.equal(sf.phase, 'last_fight', 'no side takes the offense now');
  // both sides' bombers come at the same moment, wave after wave
  const waves = [];
  let was = false,
    alone = 0;
  for (let i = 0; i < 1000; i++) {
    sf.update(0.1);
    const on = [st0, st1].map(st => sf.strikeOf(st)),
      left = [st0, st1].map(st => st.aiBombers.some(q => q && !q.dead));
    if (left[0] && left[1] && on[0] !== on[1]) alone++;
    if (!was && (on[0] || on[1])) waves.push(on.join());
    was = on[0] || on[1];
  }
  assert(waves.length >= 1 && waves.every(x => x === 'true,true'), `both sides' bomber strikes come together (${waves.join(' ')})`);
  assert.equal(alone, 0, 'and leave together');
  // its end: the side whose Flagship is less hurt wins, and the loser retreats
  st1.flagship.health = st1.flagship.maxHealth * 0.2;
  st0.flagship.health = st0.flagship.maxHealth * 0.5;
  sf.time = FA_MATCH_TIME + FA_LAST_FIGHT - 0.01;
  sf.update(0.05);
  assert.equal(w.winner, st0.team, 'on time, the side with the less hurt Flagship wins');
  assert.equal(sf.endReason, 'time');
  const end = events.find(([k]) => k === 'sfEndCutscene')[1];
  assert.equal(end.winText, 'ENEMY FLEET RETREATING', 'and the beaten fleet retreats');
  // Both Flagships come in facing each other on one line, with a rock field in the way of either one's own.
  for (const side of [-1, 1]) {
    const b = make(41 + side);
    b.sf.beginLiveBattle();
    const plain = b.sf.mapBlocks?.bind(b.sf);
    b.sf.mapBlocks = () => [...(plain?.() || []), { x: side * 1900, y: 60, r: 700 }];
    b.sf.beginLastFight();
    const [f0, f1] = [b.st0, b.st1].map(st => b.sf.hullBox(st.flagship));
    assert(Math.abs(f0.y - f1.y) < 1, `the Flagships of the last fight face each other (${Math.round(f0.y)}, ${Math.round(f1.y)})`);
    assert(Math.hypot((side < 0 ? f0.x : f1.x) - side * 1900, f0.y - 60) > 700, 'and clear of the rocks');
  }
  // The beaten ships turn away from the fleet in front of them, and none jumps through another: with each side's last
  // tier at the closest the fleets ever come, whichever side loses.
  for (const lose of [0, 1]) {
    const b = make(31 + lose);
    b.sf.beginLiveBattle();
    const sides = [b.st0, b.st1];
    for (const st of sides) b.sf.warpInDefenseTier(st, 2);
    for (const st of sides) {
      const zs = [st.hangarShip, ...st.frigates, ...st.escorts].map(f => f.z);
      assert(new Set(zs).size === zs.length && zs.every(z => Math.abs(z) < 300), `the line is not flat (${zs})`);
      if (st !== sides[lose]) b.sf.warpInDefenseTier(st, 3);
    }
    for (let i = 0; i < 30 * 14; i++) b.w.update(1 / 30);
    for (let i = 0; i < 600; i++) b.sf.holdFleetFormation();
    for (const st of sides)
      for (const u of [...st.frigates, st.flagship])
        if (u && !u.dead) {
          u.x = u.sfStation.x;
          u.y = u.sfStation.y;
        }
    const going = [...sides[lose].frigates, ...sides[lose].escorts, sides[lose].hangarShip].filter(u => u && !u.dead);
    const blocked = going.filter(u => !b.sf.jumpClear(u, u.heading));
    b.sf.endReason = 'time';
    b.sf.declareVictory(sides[1 - lose]);
    const left = new Set();
    let most = 0;
    for (let i = 0; i < Math.round(b.sf.ending.duration * 30); i++) {
      const was = going.map(u => u.heading);
      b.w.update(1 / 30);
      going.forEach((u, k) => {
        if (!u.dead) most = Math.max(most, Math.abs(Math.atan2(Math.sin(u.heading - was[k]), Math.cos(u.heading - was[k]))) * 30);
        if (u.hyper?.out && !left.has(u)) {
          left.add(u);
          assert(b.sf.jumpClear(u, u.hyper.h), `${u.type.name} jumps with nothing in its way`);
        }
      });
    }
    console.log(`  retreat (side ${lose}): ${left.size} of ${going.length} left, ${blocked.length} of them blocked at first, turning at most ${((most * 180) / Math.PI).toFixed(1)} degrees/s`);
    assert.equal(left.size, going.length, 'every beaten ship finds a way out');
  }
  // tiebreak: no tiers taken by either, the more-hurt Flagship loses
  {
    const b = make(22);
    b.sf.matchLive = true;
    b.st1.tier = 3;
    b.st0.tier = 3;
    b.st0.flagship = { dead: false, health: 30, maxHealth: 100 };
    b.st1.flagship = { dead: false, health: 80, maxHealth: 100 };
    assert.equal(b.sf.timeWinner(), b.st1, 'tiers even: the side whose enemy Flagship is worse hurt wins');
  }
  // A Hero slot is kept for the pilots: AI pilots with every Battle Point they need still fly none of a single slot.
  {
    const b = make(23);
    b.sf.matchLive = true;
    b.sf.preMatchTimer = 0;
    b.sf.heroMoment = () => true;
    for (const ps of b.sf.playerState.values()) ps.bp = 99999;
    b.sf.spawnAiWave(b.st0, false, 6);
    assert.equal(b.st0.heroActives.length, 0, 'the AI does not take the pilots\' Hero slot');
    b.sf.spawnAiWave(b.st1, false, 3);
    assert(b.st1.heroActives.length >= 1, 'a side with no pilots flies its Heroes');
    const hero = rosterForFaction('Rebel').find(r => r.hero);
    assert(b.sf.spawnPlayerSquadron(b.p0, hero.key).ok, 'the pilot can take the Hero slot');
  }
  console.log('  flash action pacing: ok (full opening, kill and damage morale, one escort return, kept Hero slot, battle clock)');
}

// Fleet Battle's clock: when it runs out the side with more tickets wins and the other fleet jumps away; level on
// tickets, the next tie-breaks decide (here, the side that took the last tickets).
for (const level of [false, true]) {
  S.resetEntityIds();
  seedSim(43);
  const w = new S.World({ scene: new THREE.Scene(), fx: nothing, audio: nothing, map: bigMap });
  w.modelOpts = { headless: true };
  w.artReady = () => true;
  w.fotgAI = true;
  const events = [];
  w.onEvent = (k, d) => events.push([k, d]);
  const t0 = w.addTeam(new S.Team(0, 'Rebel'));
  const t1 = w.addTeam(new S.Team(1, 'Empire'));
  w.addPlayer(new S.Player(0, t0, { human: true, credits: 0, color: new THREE.Color(0x00aaff), name: 'Pilot1' }));
  w.addPlayer(new S.Player(1, t1, { human: false, credits: 0, color: new THREE.Color(0xff4422), difficulty: 'medium', name: 'AI' }));
  const sf = (w.starfighterMode = new StarfighterMode(w, 'bf2_fleet_battle'));
  sf.init();
  for (let i = 0; i < 30 * 11 && !sf.matchLive; i++) w.update(1 / 30);
  assert(sf.getHudState(w.players[0]).matchTimeLeft > BF2_MATCH_TIME - 30, 'the HUD has the battle clock');
  for (let i = 0; i < 30 * 40; i++) w.update(1 / 30); // (the fleets have arrived)
  const [st0, st1] = [t0, t1].map(t => sf.teamState.get(t.id));
  // (level: no pilot scores either, so only the last tickets can decide)
  st0.tickets = 120;
  st1.tickets = level ? 120 : 119;
  sf.lastTicketsTo = st1;
  if (level) {
    for (const st of [st0, st1]) st.lanes = [];
    for (const ps of sf.playerState.values()) Object.assign(ps, { score: 0, kills: 0, deaths: 0 });
  }
  sf.time = BF2_MATCH_TIME - 0.01;
  w.update(1 / 30);
  const want = level ? t1 : t0;
  assert.equal(w.winner, want, level ? 'level on tickets: the side that took the last tickets wins' : 'more tickets left wins on time');
  assert.equal(sf.endReason, 'time', 'the battle ended on time');
  const end = events.find(([k]) => k === 'sfEndCutscene')?.[1];
  assert(end, 'the ending plays');
  if (!level) {
    assert.equal(end.winText, 'ENEMY FLEET RETREATING', 'the losing fleet retreats');
    const loser = st1.lanes.flatMap(l => l.ships).filter(u => u && !u.dead);
    assert(loser.some(u => u.sfEndAt > 0), 'its ships are given their moment to jump away');
  }
}
console.log('  fleet battle clock: ok (20 minutes, tickets decide, then the tie-breaks)');

console.log('starfighter mode audit: ok (Fleet Battle lanes + tickets, Flash Action, 5v5 MP, OOB)');
