// Deep Strike (sfdeepstrike.js): both targets for every faction, real-size starbases, attacker tickets, the hidden clock
// and its two-minute alert, attacker-only bomber strikes, and each way the raid can end.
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
const { solidOf } = await import('../public/js/game/collmesh.js');
const S = await import('../public/js/game/sim.js');
const { openSystems, systemName } = await import('../public/js/game/sfsystems.js');
const { coreOf, corePlace } = await import('../public/js/game/sfcore.js');
// What a pilot is told each kind of part is, a gun by the mod's own words first.
for (const [kind, name, shot, want] of [
  ['HARD_POINT_ENGINE', 'HP_Engines', null, 'ENGINES'],
  ['HARD_POINT_SHIELD_GENERATOR', 'HP_Shields', null, 'SHIELDS'],
  ['HARD_POINT_FIGHTER_BAY', 'HP_Bay', null, 'HANGAR'],
  ['HARD_POINT_WEAPON_LASER', 'HP_Weapon_01', 'Proj_Ship_Turbolaser_Red_Heavy', 'TURBOLASER'],
  ['HARD_POINT_WEAPON_LASER', 'HP_Weapon_01', 'Proj_Ship_Laser_Cannon_Red', 'LASER CANNON'],
  ['HARD_POINT_WEAPON_ION_CANNON', 'HP_Weapon_FL', 'Proj_Ship_Ion_Cannon_Large', 'ION CANNON'],
  ['HARD_POINT_WEAPON_MASS_DRIVER', 'UNSC_MARATHON_MAC_01', null, 'MAC'],
  ['HARD_POINT_WEAPON_SPECIAL', 'HP_CAS_BFG', 'Proj_Plasma_Lance', 'ENERGY PROJECTOR'],
  ['HARD_POINT_WEAPON_SPECIAL', 'HP_Vong_Dovin_Basal', null, 'DOVIN BASAL'],
  ['HARD_POINT_WEAPON_SPECIAL', 'HP_Main', null, 'GUN'],
  ['HARD_POINT_WEAPON_SPECIAL', 'HP_Underworld_L3_Station_Main_Cannon', null, 'MAIN CANNON'],
  ['HARD_POINT_ENABLE_SPECIAL_ABILITY', 'HP_FondYard_Comm_Array_02', null, 'COMMS ARRAY'],
  ['HARD_POINT_DUMMY_ART', 'HP_ISD1_Hull', null, 'HULL']
])
  assert.equal(systemName({ kind, def: { name }, proj: shot && { name: shot } }), want, `${name} is marked ${want}`);
const { seedSim } = await import('../public/js/game/simrandom.js');
const { execute } = await import('../public/js/game/commands.js');
const { StarfighterMode, FACTION_FLEETS, assaultLineFor } = await import('../public/js/game/sfmode.js');

const maps = [...archive.index.keys()].filter(n => /\\MAPS\\[^\\]*\.TED$/.test(n));
const mapFile = maps.find(n => /_SPACE_PLANET_/.test(n) && /KUAT/.test(n)) || maps.find(n => /SPACE/.test(n));
const map = await loadMap(mapFile.split('\\').pop());

const { rosterForFaction } = await import('../public/js/game/sfmode.js');
const names = new Set(),
  seen = new Set();
for (const f of Object.values(FACTION_FLEETS)) {
  for (const key of [f.flagship, f.lightFrigate, f.heavyFrigate, f.escort, f.raider, f.convoy, f.station, ...f.aiFighters, ...f.aiBombers, ...f.roster.map(r => r.key)]) {
    const t = db.type(key);
    if (t) S.modelsForType(t, null, names, seen);
  }
}
await preloadModels([...names].filter(Boolean));
const {
  DS_STRIKE_FROM,
  DS_PHASE_BONUS,
  DS_POOLS,
  DS_MISS,
  DS_RETRY_TIME,
  DS_PHASE_TIME,
  DS_CRUISERS,
  DS_SCREEN,
  DS_STRIKE,
  DS_STRIKE_EVERY,
  DS_STRIKE_HITS,
  DS_STRIKE_HOLD,
  DS_STRIKE_TIME,
  DS_PILOT_SCALE,
  DS_SQUAD_TICKETS,
  DS_TRANSPORTS,
  DS_FRONT,
  DS_ESCORTS,
  DS_TRANSPORT_BOMBER,
  DS_TRANSPORT_PILOT,
  DS_ESCORT_GUNS
} = await import('../public/js/game/sfdeepstrike.js');
const { sfBriefing } = await import('../public/js/game/sfbriefing.js');
const { topBarModel } = await import('../public/js/game/sftopbar.js');
const { DS_VARIANTS, isSceneMap, sfMapsFor, sfModeFitsMap } = await import('../public/js/game/sfmodes.js');
const nothing = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : nothing), apply: () => undefined });

function raid(attacker, defender, options) {
  S.resetEntityIds();
  seedSim(5);
  const w = new S.World({ scene: new THREE.Scene(), fx: nothing, audio: nothing, map });
  w.modelOpts = { headless: true };
  w.artReady = () => true;
  w.fotgAI = true;
  const events = [];
  w.onEvent = (k, d) => events.push([k, d]);
  const t0 = w.addTeam(new S.Team(0, attacker)),
    t1 = w.addTeam(new S.Team(1, defender));
  const p0 = w.addPlayer(new S.Player(0, t0, { human: true, credits: 0, color: new THREE.Color(0x00aaff), name: 'P' }));
  w.addPlayer(new S.Player(1, t1, { human: false, difficulty: 'medium', credits: 0, color: new THREE.Color(0xff4422), name: 'AI' }));
  const sf = (w.starfighterMode = new StarfighterMode(w, 'deep_strike', options));
  sf.init();
  sf.beginLiveBattle(); // past the pre-match timer
  const run = secs => {
    for (let i = 0; i < secs * 30 && !w.winner; i++) w.update(1 / 30);
  };
  const atk = [...sf.teamState.values()].find(s => s.attacking),
    def = [...sf.teamState.values()].find(s => !s.attacking);
  return { w, sf, p0, t0, t1, atk, def, run, events, tickets: sf.tickets }; // (`tickets`: the pool it starts with)
}
const kill = (w, u) => w.damage(u, u.maxHealth * 10 + 99999, { shields: false });

// (a raid on a ground base needs its land: test-sf-ground-raid.mjs)
const SPACE_TARGETS = Object.keys(DS_VARIANTS).filter(k => k !== 'ground');

// 1. The targets: a lone, heavier Flagship, or the Tech 5 Starbase drawn at its real size, for every faction.
for (const fac of ['Rebel', 'Empire', 'Underworld']) {
  const cap = raid('Rebel', fac, { variant: 'capital' });
  const t = cap.def.target;
  assert(t && t === cap.def.flagship && t.sfRole === 'flagship', `${fac}: the Flagship target is spawned`);
  assert(t.maxHealth > 9000, `${fac}: the lone Flagship has a heavier hull (${t.maxHealth})`);
  assert.equal(cap.def.frigates.filter(c => c.sfCruiser && !c.dead).length, DS_CRUISERS, `${fac}: its cruisers guard the Flagship`);
  assert.equal(cap.def.escorts.length + cap.def.capitals.length, 0, `${fac}: and nothing else screens it`);
  assert(t.sfSystems.length >= 2 && t.sfSystems.every(h => h.destroyable), `${fac}: the Flagship has key systems to cripple`);
  for (const c of cap.def.frigates) assert(!cap.sf.nearHull(c, t, 200), `${fac}: a cruiser lies clear of the Flagship`);
  // its screen is clearly smaller than it, and the two keep clear of each other
  const len = u => 2 * Math.max(cap.sf.hullOf(u.type.name).hx, cap.sf.hullOf(u.type.name).hy);
  for (const c of cap.def.frigates) assert(len(c) <= len(t) * DS_SCREEN + 1, `${fac}: ${c.type.name} is at most ${DS_SCREEN * 100}% of the Flagship's length`);
  assert(!cap.sf.nearHull(cap.def.frigates[0], cap.def.frigates[1], 100), `${fac}: the cruisers lie clear of each other`);
  assert(!cap.atk.hangarShip && !cap.def.hangarShip, `${fac}: neither side has a Hangar ship`);

  const stn = raid('Rebel', fac, { variant: 'station' });
  const s = stn.def.target;
  assert(s && s.isStructure && s.sfRole === 'station' && s.type.name === FACTION_FLEETS[fac.toUpperCase()].station, `${fac}: the Tech 5 Starbase target is spawned`);
  const b = stn.sf.hullBox(s);
  console.log(`  ${fac} starbase: ${Math.round(2 * b.hx)} x ${Math.round(2 * b.hy)} units, hull ${s.maxHealth}, shields ${s.maxShield}`);
  assert(2 * b.hx > 1800, `${fac}: the Starbase is drawn at its real size`);
  assert(s.x - b.hx >= stn.w.min.x && s.x + b.hx <= stn.w.max.x, `${fac}: the Starbase fits on the map`);
  assert(!stn.sf.nearHull(stn.def.stageAnchor, s, 0), `${fac}: defenders launch from beside the Starbase, not inside it`);
  // A Starbase launches nothing of its own: the defenders are the mode's battle order.
  assert(s.noGarrison, `${fac}: the Starbase has no garrison`);
  assert(s.rawModel && s.coll === solidOf(s.rawModel), `${fac}: shots stop on the Starbase's visible hull`);
  // Bombers take a Starbase's fighter bays first, then its shield generators.
  const rank = h => h.sfObjectiveRank || 0;
  const bay = s.sfSystems.find(h => /FIGHTER_BAY|HANGAR/i.test(h.kind || '')),
    gen = s.sfSystems.find(h => /SHIELD_GENERATOR/i.test(h.kind || ''));
  if (bay && gen) assert(rank(bay) > rank(gen), `${fac}: the fighter bays come first`);
}

// Bomber strikes jump in within reach of their target, wherever their squadrons do, at a real height, clear of its guns.
for (const variant of ['capital', 'station']) {
  const r = raid('Rebel', 'Empire', { variant });
  for (const c of r.def.frigates) kill(r.w, c); // (the target itself: the furthest a strike is sent)
  r.run(0.5);
  const first = r.sf.deepStrikeShips().find(u => !u.dead) || r.def.target;
  for (let i = 0; i < 20; i++) {
    const p = r.sf.strikePoint(r.atk),
      d = Math.hypot(p.x - first.x, p.y - first.y);
    assert([p.x, p.y, p.z, p.heading].every(Number.isFinite), `${variant}: a strike's jump-in point has a place, a height and a heading`);
    assert(d <= DS_STRIKE_FROM + 1, `${variant}: a strike jumps in within ${DS_STRIKE_FROM} of its target (${Math.round(d)})`);
    assert(!r.sf.nearHull(p, first, 900), `${variant}: and well clear of it`);
  }
}

// 2. The variant is rolled from the battle's seed when not set, so every lockstep client gets the same target.
{
  const a = raid('Rebel', 'Empire'),
    b = raid('Rebel', 'Empire');
  assert(DS_VARIANTS[a.sf.variant]);
  assert.equal(a.sf.variant, b.sf.variant, 'the same seed rolls the same target');
}

// 3. Tickets: an attacking AI craft costs one, the human pilot's own craft two; at none left the defenders win.
{
  const r = raid('Rebel', 'Empire', { variant: 'capital' });
  assert(r.tickets > 0 && r.tickets === r.sf.getHudState(r.p0).deepStrike.maxTickets, 'the raid starts with a full pool');
  r.sf.spawnPlayerSquadron(r.p0, r.atk.fleet.roster[0].key);
  r.run(8);
  const ai = r.w.units.find(u => u.isFighter && !u.dead && u.player?.team === r.t0 && !u.player.human);
  assert(ai, 'attacking AI squadrons are out');
  kill(r.w, ai);
  assert.equal(r.sf.tickets, r.tickets - 1, 'an attacking AI fighter costs one ticket');
  const mine = r.w.squads.find(q => q.player === r.p0 && !q.dead);
  const lead = mine.fighters.find(f => !f.dead);
  lead.sfPiloted = true;
  for (const f of mine.fighters) f.spawnProtectUntil = 0;
  // (a craft a person flies costs what an AI's does: its squadron's share)
  const size = Math.max(mine.members?.length || mine.type?.list?.('Squadron_Units')?.length || 0, mine.fighters.length),
    owed = (r.sf.ticketDebt || 0) + DS_SQUAD_TICKETS / size;
  kill(r.w, lead);
  assert.equal(r.sf.tickets, r.tickets - 1 - Math.floor(owed + 1e-9), 'the pilot craft costs its squadron share, as an AI craft');
  const enemy = r.w.units.find(u => u.isFighter && !u.dead && u.player?.team === r.t1);
  if (enemy) {
    const before = r.sf.tickets;
    kill(r.w, enemy);
    assert.equal(r.sf.tickets, before, 'a defender lost costs the attackers nothing');
  }
  // A whole AI squadron costs DS_SQUAD_TICKETS however many craft it has: each of a seven-ship TIE wing's craft
  // costs its share, the fractions carried.
  {
    const e = raid('Empire', 'Rebel', { variant: 'capital' });
    e.run(8);
    const wing = e.w.squads.find(q => !q.dead && q.player?.team === e.t0 && !q.player.human && q.fighters.length > DS_SQUAD_TICKETS);
    assert(wing, 'a squadron of more than five craft is out');
    const before = e.sf.tickets + (e.sf.ticketDebt || 0),
      size = wing.fighters.length;
    for (const f of [...wing.fighters]) if (!f.dead) kill(e.w, f);
    const lost = before - e.sf.tickets - (e.sf.ticketDebt || 0);
    assert(Math.abs(lost - DS_SQUAD_TICKETS) < 1e-6, `a whole ${size}-ship squadron costs ${DS_SQUAD_TICKETS} tickets (${lost})`);
  }
  r.sf.tickets = 1;
  const last = r.w.units.find(u => u.isFighter && !u.dead && u.player?.team === r.t0);
  kill(r.w, last);
  assert.equal(r.w.winner, r.t1, 'out of tickets: the defenders win');
  // Beaten, the raiders jump out squadron by squadron, and the last shot is of the target.
  const ec = r.events.find(([k]) => k === 'sfEndCutscene')[1];
  const raiders = () => r.w.units.filter(u => u.isFighter && !u.dead && u.player?.team === r.t0);
  const first = new Map();
  assert(raiders().length > 0 && ec.shots.length >= 2, 'there are raiders to withdraw');
  for (let i = 0; i < 30 * ec.duration; i++) {
    r.w.update(1 / 30);
    for (const u of raiders()) if (u.hyper?.out && u.squad && !first.has(u.squad)) first.set(u.squad, i / 30);
  }
  const times = [...first.values()];
  assert(new Set(times).size === times.length, 'squadrons leave one after another');
  assert.equal(raiders().filter(u => !u.hyper?.out).length, 0, 'no raider is left behind');
  assert(!r.w.squads.some(q => !q.dead && q.player?.team === r.t0 && !q.fighters.some(f => !f.dead)), 'and no empty squadron');
  assert.equal(ec.shots[ec.shots.length - 1].unit, r.def.target, 'the last shot is of the target');
  assert(!r.def.target.dead, 'the target still stands');
}

// A convoy that outlasts the raid (the raiders are out of tickets) jumps out at the end, all of it.
{
  const r = raid('Rebel', 'Empire', { variant: 'convoy' });
  r.run(20);
  const ships = [...r.def.transports, ...r.def.escorts].filter(u => !u.dead);
  r.sf.spendTickets(r.sf.tickets);
  assert.equal(r.w.winner, r.t1, 'convoy: out of tickets, the defenders win');
  const ec = r.events.find(([k]) => k === 'sfEndCutscene')[1];
  assert(ships.includes(ec.shots[ec.shots.length - 1].unit), 'convoy: the last shot is of the convoy');
  // (a ship that has jumped is gone from the map, and counts as dead: what is lost is what is killed)
  const left = new Set(),
    lost = [],
    out0 = r.w.startHyperOut,
    kill0 = r.w.kill;
  r.w.startHyperOut = function (u, ...a) {
    left.add(u);
    return out0.call(this, u, ...a);
  };
  r.w.kill = function (u, ...a) {
    if (ships.includes(u) && !u.dead) lost.push(u.type.name);
    return kill0.call(this, u, ...a);
  };
  for (let i = 0; i < 30 * ec.duration; i++) r.w.update(1 / 30);
  assert(ships.length >= 6 && ships.every(u => left.has(u)), 'convoy: every ship of it jumps out');
  assert.deepEqual(lost, [], 'convoy: and none is lost in the scene');
}

// 4. Destroying the target wins it for the attackers, Flagship or Starbase.
for (const variant of ['capital', 'station']) {
  const r = raid('Empire', 'Rebel', { variant });
  r.sf.beginLiveBattle();
  r.run(2);
  // Straight to the last phase.
  for (const c of r.def.frigates) kill(r.w, c);
  r.run(0.2);
  for (const h of r.def.target.sfSystems) r.w.destroyHardpoint(r.def.target, h, null);
  r.run(0.2);
  assert.equal(r.sf.dsPhase, 3, `${variant}: the last phase`);
  kill(r.w, r.def.target);
  r.w.update(1 / 30);
  assert.equal(r.w.winner, r.t0, `${variant}: destroying the target wins for the attackers`);
  // The target does not just vanish: it breaks up in front of the cameras.
  const ec = r.events.find(([k]) => k === 'sfEndCutscene')[1];
  assert(ec.shots.length && ec.shots.every(q => q.unit === r.def.target), `${variant}: the cameras watch the target`);
  let at = 0;
  for (let i = 0; i < 30 * ec.duration && !r.def.target.dead; i++) {
    r.w.update(1 / 30);
    at = i / 30;
  }
  assert(r.def.target.dead && at > 6 && at < ec.duration - 2, `${variant}: the target blows up well into the scene (${at.toFixed(1)} s)`);
}

// A raid with a pool of its own: each phase won gives the attackers all of it back, whatever they had left, and a missed one
// costs them as in any raid.
for (const [atk, def, pool] of [['Rebel', 'Empire', DS_POOLS.capital.base.REBELLION.EMPIRE], ['Empire', 'Rebel', DS_POOLS.capital.base.EMPIRE.REBELLION]]) {
  const r = raid(atk, def, { variant: 'capital' }),
    { sf, w } = r,
    hud = () => sf.getHudState(r.p0).deepStrike,
    said = kind => r.events.filter(([k, d]) => k === 'sfPhaseBanner' && d.kind === kind).map(([, d]) => d),
    near = () => r.events.filter(([k]) => k === 'sfVictoryNear').length;
  assert.equal(sf.tickets, pool, `${atk}: the raid starts with the whole pool`);
  assert.equal(hud().maxTickets, pool);
  assert(!hud().refilled, 'and the bar does not call that a refill');
  r.run(1);
  sf.phaseTimer = 0.02;
  w.update(1 / 30);
  assert.equal(sf.dsPhase, 1);
  assert.equal(sf.tickets, pool - DS_MISS, 'a missed phase costs tickets');
  assert.equal(said('deep_strike_missed').length, 1);
  assert(!hud().refilled, 'and gives none back');
  sf.spendTickets(sf.tickets - 1);
  sf.ticketDebt = 0.9;
  assert.equal(near(), 1, 'the last tickets are warned of');
  for (const c of r.def.frigates) kill(w, c);
  w.update(1 / 30);
  w.update(1 / 30);
  assert.equal(sf.dsPhase, 2);
  assert.equal(sf.tickets, pool, 'a phase won gives the whole pool back');
  assert.equal(sf.ticketDebt, 0, 'with no part of a ticket owed');
  assert(hud().refilled && hud().tickets === hud().maxTickets, 'the bar is full, and shows it');
  assert(topBarModel({ ...sf.getHudState(r.p0) }).left.text === `${pool} TICKETS`);
  const news = said('deep_strike_phase').at(-1);
  assert(news.atkSubtitle.endsWith(` · BACK TO ${pool} TICKETS`) && news.defSubtitle.endsWith(` · THEY ARE BACK TO ${pool} TICKETS`), `both sides are told: ${news.atkSubtitle} / ${news.defSubtitle}`);
  r.run(6);
  assert(!hud().refilled, 'for a few seconds');
  sf.spendTickets(sf.tickets - 1);
  assert.equal(near(), 2, 'the last tickets of the new pool are warned of again');
  for (const h of r.def.target.sfSystems) w.destroyHardpoint(r.def.target, h, null);
  w.update(1 / 30);
  w.update(1 / 30);
  assert.equal(sf.dsPhase, 3);
  assert.equal(sf.tickets, pool, 'and so does the next');
  sf.spendTickets(pool);
  assert.equal(w.winner, r.t1, 'an empty pool loses the raid');
}
// The loading screen says so to both sides, and only where it is so.
{
  const text = (a, b, variant, attackerTeam = 0) => sfBriefing({ starfighterMode: 'deep_strike', teamFactions: [a, b], players: [{ human: true, team: 0 }], sfOptions: { variant, attackerTeam } }, 'Kuat').text;
  assert.match(text('Rebel', 'Empire', 'capital'), /gives us all our tickets back/);
  assert.match(text('Rebel', 'Empire', 'capital', 1), /gives them all their tickets back/);
  for (const v of ['station', 'convoy']) assert.doesNotMatch(text('Rebel', 'Empire', v), /tickets back/);
  assert.doesNotMatch(text('Rebel', 'Underworld', 'capital'), /tickets back/);
}

// 5. The phases: the cruisers, then the target's key systems, then the target; each won gives tickets, each missed
// costs them and starts its clock again; the last missed loses the raid. Until the last phase the hull holds.
{
  // (a raid with no pool of its own: a phase won gives DS_PHASE_BONUS)
  const r = raid('Rebel', 'Underworld', { variant: 'capital' });
  r.sf.beginLiveBattle();
  r.run(1);
  const hud = () => r.sf.getHudState(r.p0).deepStrike;
  assert(r.events.some(([k, d]) => k === 'sfPhaseBanner' && d.kind === 'deep_strike'), 'the raid opens with its banner');
  assert.equal(hud().phase, 1, 'phase one first');
  assert(hud().clock > DS_PHASE_TIME[1] - 3, 'with its clock showing');
  const t = r.def.target;
  // What is no target of the phase has no mark and cannot be locked on. (What a hit does to it is as it was.)
  const labels = () => r.sf.getHudState(r.p0).objectives.map(o => o.label);
  assert(r.sf.closedTarget(t) && !r.def.frigates.some(c => r.sf.closedTarget(c)) && !labels().includes('FLAGSHIP'), 'phase one: the cruisers are targets, the Flagship is not');
  assert(t.hardpoints.every(h => r.sf.closedPart(h)) && !r.def.frigates[0].hardpoints.some(h => r.sf.closedPart(h)), 'nor is any part of it');
  assert.equal(hud().targetFloor, 0.85, 'phase one exposes the 85% hull floor for the bar marker');
  kill(r.w, t);
  assert(!t.dead && t.health >= t.maxHealth * 0.6 - 1, 'the target holds before the last phase');
  assert(hud().targetHeld && /HULL HOLDING/.test(hud().targetText) && /FIRST$/.test(hud().objective.atk), 'HUD marks the hull floor when held');
  // Missed: tickets lost, the clock again, the same objective.
  r.sf.phaseTimer = 0.2;
  r.run(1);
  assert.equal(r.sf.tickets, r.tickets - DS_MISS, 'a missed phase costs tickets');
  assert.equal(r.sf.dsPhase, 1, 'and the raid goes on with it');
  assert(r.sf.phaseTimer > DS_RETRY_TIME - 2, 'on a new clock');
  assert(r.events.some(([k, d]) => k === 'sfPhaseBanner' && d.kind === 'deep_strike_missed'), 'with its banner');
  for (const c of r.def.frigates) kill(r.w, c);
  r.run(0.5);
  assert.equal(r.sf.dsPhase, 2, 'the cruisers gone: phase two');
  assert.equal(hud().targetFloor, 0.7, 'phase two exposes the 70% hull floor');
  assert.equal(r.sf.tickets, r.tickets - DS_MISS + DS_PHASE_BONUS, 'a phase won gives tickets');
  const marked = r.sf.getHudState(r.p0).objectives.map(o => o.label);
  for (const h of t.sfSystems) assert(marked.includes(systemName(h)), `the key system ${h.def.name} is marked by its name`);
  assert(!marked.includes('SYSTEM') && !marked.includes('FLAGSHIP') && marked.includes('ENGINES'), 'and none only as a system, nor the ship they are on');
  assert(r.sf.getHudState(r.p0).objectives.filter(o => o.edge === 'nearest').length === t.sfSystems.length, 'out of view, an arrow points to the nearest of them');
  assert(!r.sf.closedTarget(t) && t.hardpoints.every(h => r.sf.closedPart(h) !== t.sfSystems.includes(h)), 'phase two: of its parts only the key systems are targets');
  for (const h of t.sfSystems) r.w.destroyHardpoint(t, h, null);
  r.run(0.5);
  assert.equal(r.sf.dsPhase, 3, 'the systems gone: phase three');
  assert(r.sf.phaseTimer > DS_PHASE_TIME[2], 'on its own, longer clock');
  assert.equal(hud().targetFloor, 0, 'phase three clears the hull floor');
  const last = r.sf.getHudState(r.p0).objectives.find(o => o.label === 'FLAGSHIP'),
    core = coreOf(t);
  assert(last && Math.hypot(last.x - core.x, last.y - core.y, last.z - core.z) < 1, 'phase three: the target is marked');
  assert.equal(last.edge, true, 'and an arrow points to it from anywhere');
  const by = [-60, 0, 60].flatMap(x => [-60, 0, 60].flatMap(y => [-60, 0, 60].map(z => [x, y, z])));
  assert(by.some(([x, y, z]) => r.w.meshStep(t, core.x, core.y, core.z, core.x + x, core.y + y, core.z + z) >= 0), 'on its hull');
  r.sf.phaseTimer = 50; // inside its alert (the last minute)
  r.run(1);
  assert(r.events.some(([k, d]) => k === 'sfPhaseBanner' && d.kind === 'deep_strike_alert'), 'the last phase alert fires');
  r.sf.phaseTimer = 0.2;
  r.run(1);
  assert.equal(r.w.winner, r.t1, 'the last phase missed: the defenders win');
}

// 5a. What the raiders destroy is told to both sides: losses close together in one banner, and a phase's last one only by
// the next phase's own.
{
  const { lossText } = await import('../public/js/game/sfraidnews.js');
  const { SfNotices } = await import('../public/js/game/sfnotices.js');
  const r = raid('Rebel', 'Empire', { variant: 'capital' });
  r.sf.beginLiveBattle();
  r.run(1);
  const told = kind => r.events.filter(([k, d]) => k === 'sfPhaseBanner' && d.kind === kind).map(([, d]) => d);
  const ships = r.sf.stageParts().slice(),
    n = ships.length;
  assert(n >= 2 && !told('deep_strike_loss').length, 'nothing lost, nothing told');
  kill(r.w, ships[0]);
  r.run(2);
  const [first] = told('deep_strike_loss');
  assert(first && first.attackerTeamId === r.t0.id, 'a cruiser lost is told once');
  assert.deepEqual([first.atkTitle, first.defTitle, first.atkSubtitle, first.defSubtitle], ['WE DESTROYED A CRUISER', 'WE LOST A CRUISER', `${n - 1} LEFT`, `${n - 1} LEFT`]);
  r.run(3);
  assert.equal(told('deep_strike_loss').length, 1, 'and not again');
  for (const c of ships) kill(r.w, c);
  r.run(3);
  assert.equal(told('deep_strike_loss').length, 1, 'the last ones are told only by the next phase');
  const next = told('deep_strike_phase').at(-1);
  assert.deepEqual([next.atkTitle, next.defTitle], ['ATTACK THE FLAGSHIP SYSTEMS', 'DEFEND THE FLAGSHIP SYSTEMS'], 'whose title is an order');
  const sys = r.sf.stageParts();
  if (sys.length > 1) {
    r.w.destroyHardpoint(r.def.target, sys[0], null);
    r.run(2);
    assert.match(told('deep_strike_loss').at(-1).defTitle, /^WE LOST /, 'and a key system too');
  }
  // the words
  const ship = { dead: false },
    part = (kind, name = 'HP') => ({ kind, unit: ship, def: { name } }),
    shield = part('HARD_POINT_SHIELD_GENERATOR'),
    engine = part('HARD_POINT_ENGINE'),
    bay = part('HARD_POINT_FIGHTER_BAY');
  assert.deepEqual(Object.values(lossText([shield], [engine])), ['THEIR SHIELDS ARE DOWN', '1 SYSTEM LEFT', 'WE LOST OUR SHIELDS', '1 SYSTEM LEFT']);
  assert.equal(lossText([shield], [shield, engine]).atkTitle, 'WE DESTROYED A SHIELD GENERATOR');
  assert.equal(lossText([bay], [engine]).defTitle, 'WE LOST A HANGAR');
  assert.equal(lossText([part('HARD_POINT_DUMMY_ART', 'HP_ISD1_Hull')], [engine]).defTitle, 'WE LOST A HULL SECTION');
  assert.equal(lossText([bay, engine], [shield]).defTitle, 'WE LOST 2 SYSTEMS');
  assert.equal(lossText([ship, ship], [ship]).defTitle, 'WE LOST 2 CRUISERS');
  // the place: orders first, then a waiting one, and none after new orders
  let now = 0;
  const N = new SfNotices(() => now),
    top = () => N.live('banner')[0]?.title;
  N.show('banner', { title: 'ORDERS' });
  N.progress({ title: 'LOSS', progress: 'bad' });
  assert.equal(top(), 'ORDERS');
  now = 5000;
  assert.equal(top(), 'LOSS', 'it waits for the orders to go');
  N.progress({ title: 'LOSS 2', progress: 'bad' });
  assert.equal(top(), 'LOSS 2', 'a newer one takes its place');
  now = 8100;
  assert.equal(top(), undefined, 'for three seconds');
  N.show('banner', { title: 'ORDERS' });
  N.progress({ title: 'LOSS 3', progress: 'bad' });
  N.newOrders({ title: 'NEXT' });
  now = 20000;
  assert.equal(top(), undefined, 'and is dropped by a new phase');
  N.progress({ title: 'LOSS 4', progress: 'good' });
  now += 500;
  N.show('banner', { title: 'STRIKE' });
  assert.equal(top(), 'STRIKE', 'other orders cut one short');
  now += 5000;
  assert.equal(top(), 'LOSS 4', 'and it comes back after them');
}

// 5a'. The Flagship's heavy guns, which may not aim at craft, fire wide of the raiders and hurt nobody.
{
  const r = raid('Rebel', 'Empire', { variant: 'capital' });
  r.sf.beginLiveBattle();
  // (as in a mod whose heaviest guns are for ships only; the base game's may all aim at craft)
  for (const h of r.def.target.hardpoints) if (h.isWeapon) h.restrict = new Set(['FIGHTER', 'BOMBER']);
  const wide = [],
    launch = r.w.launch.bind(r.w);
  r.w.launch = (proj, from, at, ...rest) => {
    if (at?.free && !from.isFighter) wide.push(rest[6]);
    return launch(proj, from, at, ...rest);
  };
  const bursts = [],
    told = r.w.onEvent;
  r.w.onEvent = (kind, data) => (kind === 'sfFlak' && bursts.push(data), told?.(kind, data));
  r.run(60);
  assert(wide.length > 10, `the heavy guns fire at the raid (${wide.length} shots in a minute)`);
  assert(wide.every(o => o.harmless), 'and none of it hurts (what that means: 16)');
  assert(bursts.length > 10 && bursts.every(b => [b.x, b.y, b.z].every(Number.isFinite) && b.t > 0 && b.t < 30), 'each shot goes off as flak, on every page');
}

// 5a''. The place that stands for a target is on its hull and open, also where the middle of its box is empty: a ring.
{
  const T = [];
  for (let i = 0; i < 24; i++) {
    const at = (k, r, z) => [Math.cos((k * Math.PI) / 12) * r, Math.sin((k * Math.PI) / 12) * r, z];
    const [a, b, c, d] = [at(i, 1000, -80), at(i + 1, 1000, -80), at(i + 1, 1000, 80), at(i, 1000, 80)];
    T.push(...a, ...b, ...c, ...a, ...c, ...d);
  }
  const ring = corePlace(solidOf({ bones: [], meshes: [{ name: 'ring', subs: [{ geometry: { format: '', nVerts: T.length / 3, vertices: { pos: T }, indices: T.map((_, i) => i).slice(0, T.length / 3) } }] }] }));
  assert(Math.abs(Math.hypot(ring.p[0], ring.p[1]) - 1000) < 20, 'on a ring, on the ring');
}

// 5b. Pilots hurt the target at a share of their usual damage. A bomber strike does a set share of what a ship can take,
// whichever faction flies it and whatever it hits: two whole strikes destroy a cruiser and one leaves it badly damaged.
const strikeOn = (r, target) => {
  // a whole strike, every torpedo home
  r.sf.activeEvent = null;
  r.sf.triggerBomberStrikeEvent(r.atk);
  const units = r.sf.activeEvent.units,
    proj = db.type('Proj_Ship_Proton_Torpedo');
  for (let k = 0; k < DS_STRIKE_HITS; k++)
    for (const f of units) r.w.damage(target, 100, { from: f, attacker: f.player, proj, damageType: proj.str('Damage_Type'), shields: false });
  return units;
};
{
  const r = raid('Rebel', 'Empire', { variant: 'station' });
  const t = r.def.target,
    pilot = { isFighter: true };
  assert.equal(r.sf.deepStrikeHitScale(t, pilot), DS_PILOT_SCALE);
  assert.equal(r.sf.deepStrikeHitScale(r.def.frigates[0], pilot), DS_PILOT_SCALE, 'its cruisers too');
  for (const [a, d] of [
    ['Rebel', 'Empire'],
    ['Empire', 'Rebel'],
    ['Rebel', 'Underworld'],
    ['Underworld', 'Empire']
  ]) {
    const s = raid(a, d, { variant: 'capital' }),
      c = s.def.frigates[0];
    const units = strikeOn(s, c);
    const left = c.health / c.maxHealth;
    assert(!c.dead && left > 0.1 && left < 0.5, `${a} on ${d}: one strike leaves a cruiser badly damaged (${Math.round(left * 100)}%)`);
    assert(units.every(u => !(u.sfLoad > 0)), 'a bomber has only so much to give');
    assert(s.sf.deepStrikeHitScale(c, units[0], 100, {}) < DS_PILOT_SCALE, 'and its guns do little to a ship');
    strikeOn(s, c);
    assert(c.dead || !(c.health > 0), `${a} on ${d}: two destroy it`);
  }
  assert(DS_STRIKE.transport >= 1 && DS_STRIKE.transport < 1.5, 'one strike destroys about one transport');
  // A human pilot in a bomber counts toward the strike on torpedo hits just as an AI strike bomber does, while blasters keep DS_PILOT_SCALE.
  {
    const hb = raid('Rebel', 'Empire', { variant: 'capital' }),
      c = hb.def.frigates[0],
      bKey = hb.atk.fleet.roster.find(x => x.kind === 'bomber').key,
      fKey = hb.atk.fleet.roster.find(x => x.kind !== 'bomber').key;
    const bomberSq = hb.w.spawn(db.type(bKey), hb.p0, 0, 0, 0);
    const bomber = bomberSq.fighters[0];
    bomber.sfPiloted = true;
    const torp = db.type('Proj_Ship_Proton_Torpedo');
    const hpBefore = c.health;
    hb.w.damage(c, 100, { from: bomber, attacker: hb.p0, proj: torp, damageType: torp.str('Damage_Type'), shields: false });
    const dealt = hpBefore - c.health;
    const expected = hb.sf.humanBomberHitLoad(bomber) * DS_STRIKE.cruiser * c.maxHealth;
    assert(Math.abs(dealt - expected) < expected * 0.15, `human bomber torpedo counts toward strike (dealt ${Math.round(dealt)}, expected ~${Math.round(expected)})`);
    assert.equal(hb.sf.deepStrikeHitScale(c, bomber, 100, {}), DS_PILOT_SCALE, 'human bomber blasters keep DS_PILOT_SCALE');
    assert.equal(hb.sf.deepStrikeHitScale(c, bomber, 100, { proj: torp, damageType: torp.str('Damage_Type'), shields: false, blast: true }), DS_PILOT_SCALE, 'human bomber splash does not multiply strike hits');
    const fighterSq = hb.w.spawn(db.type(fKey), hb.p0, 0, 0, 0);
    const fighter = fighterSq.fighters[0];
    fighter.sfPiloted = true;
    assert.equal(hb.sf.deepStrikeHitScale(c, fighter, 100, { proj: torp, damageType: torp.str('Damage_Type'), shields: false }), DS_PILOT_SCALE, 'non-bomber human fighter keeps DS_PILOT_SCALE');
  }
}

// 5b2. Strikes start DS_STRIKE_EVERY apart. One held back for an opening does not put off the next, and a new phase
// does not bring one early.
{
  const r = raid('Empire', 'Rebel', { variant: 'station' }),
    { sf } = r;
  const starts = [];
  const launch = sf.triggerBomberStrikeEvent.bind(sf);
  sf.triggerBomberStrikeEvent = st => {
    starts.push(sf.time);
    launch(st);
  };
  let held = 0;
  // the second strike is held once
  sf.holdBomberStrike = () => starts.length === 1 && held++ < 2;
  for (let i = 0; i < 30 * 250 && starts.length < 3; i++) {
    r.w.update(1 / 30);
    sf.phaseTimer = 200;
    if (starts.length === 1 && sf.dsPhase === 1 && sf.time > starts[0] + 5) for (const c of r.def.frigates.slice()) kill(r.w, c);
  }
  assert.equal(starts.length, 3, 'three strikes');
  assert(sf.dsPhase >= 2, 'with a new phase on the way');
  assert(Math.abs(starts[1] - starts[0] - DS_STRIKE_EVERY - 6) < 1, `held for six seconds (${(starts[1] - starts[0]).toFixed(1)} s apart)`);
  assert(Math.abs(starts[2] - starts[0] - 2 * DS_STRIKE_EVERY) < 1, `and the next on time (${(starts[2] - starts[0]).toFixed(1)} s after the first)`);
  assert(DS_STRIKE_TIME + DS_STRIKE_HOLD <= DS_STRIKE_EVERY, 'a strike is over before the next is due, even held back');
}

// 5c. Map sizes.
assert(sfModeFitsMap('deep_strike', 9200, 9200) && sfModeFitsMap('deep_strike', 12200, 12200), 'Deep Strike runs on small and medium maps');
assert(sfModeFitsMap('deep_strike', 16200, 16200) && !sfModeFitsMap('deep_strike', 5200, 5200), 'and on large ones (in their middle), but not on tiny ones');
assert(isSceneMap('ShipTest.ted') && !(await sfMapsFor('flash_action', ['MENUSPACECORUSCANT.TED', '_MP_SPACE_HOTH.TED'])).includes('MENUSPACECORUSCANT.TED'), "a mod's menu and test scenes are no maps for a battle");

// 6. Defending side picked: the human defends, the AI attacks; only the attackers get bomber strikes; defenders re-arm
// at their target and always respawn at full pace.
{
  const r = raid('Rebel', 'Empire', { attackerTeam: 1, variant: 'station' });
  assert.equal(r.atk.team, r.t1, 'the AI side attacks');
  assert.equal(r.def.team, r.t0, 'the human side defends');
  r.sf.beginLiveBattle();
  r.sf.eventTimer = 0.1;
  r.sf.time = 400; // past any hold
  for (let i = 0; i < 15 && r.sf.activeEvent?.kind !== 'bomber_raid'; i++) r.run(3);
  assert.equal(r.sf.activeEvent?.kind, 'bomber_raid', 'a bomber strike launches');
  assert.equal(r.sf.activeEvent.attackerTeamId, r.t1.id, 'it is the attackers strike');
  assert.equal(r.def.aiBombers.length, 0, 'the defenders never get bombers');
  // On their way in the strike's bombers dash: flat out, spread wide, boosting while far from the target.
  const strikers = r.sf.activeEvent.units;
  let dashing = 0,
    pace = 0,
    n = 0;
  for (let i = 0; i < 30 * 8; i++) {
    r.w.update(1 / 30);
    for (const u of strikers)
      if (!u.dead && !u.hyper && u.fstate?.fotg?.state === 'dash') {
        dashing++;
        pace += u.speed / u.maxSpeed;
        n++;
      }
  }
  assert(dashing > 0, 'strike bombers dash for the target');
  assert(pace / n > 0.97, `at full speed or more (${(pace / n).toFixed(2)} of top speed)`);
  assert(r.sf.homeOf(r.def) === null && r.sf.homeOf(r.atk) === null, 'neither side has anywhere to repair or re-arm');
  assert.equal(r.sf.teamHangarAlive(r.def), true, 'defenders always respawn at full pace');
  r.run(30);
  assert(!r.w.winner, 'a raid does not end on its own in its first minute');
  const garrison = r.w.squads.filter(q => !q.dead && q.player?.team === r.t0 && !q.player.human && !r.def.aiFighters.includes(q)).length;
  assert.equal(garrison, 0, 'no squadron launched by the Starbase itself');
}

// 7. The convoy: its ships, its course, its phases, and a win only when every transport is destroyed.
for (const fac of ['Rebel', 'Empire', 'Underworld']) {
  const r = raid(fac === 'Rebel' ? 'Empire' : 'Rebel', fac, { variant: 'convoy' });
  const { sf, def, w } = r,
    C = sf.dsCourse;
  assert.equal(def.transports.length, DS_TRANSPORTS, `${fac}: six transports`);
  assert.equal(def.transports.filter(u => !u.sfRear).length, DS_FRONT, `${fac}: three of them in front`);
  assert.equal(def.escorts.filter(u => u.sfCruiser).length, DS_ESCORTS, `${fac}: two escorts`);
  assert.equal(def.target, def.transports[0], `${fac}: the leading transport is the target`);
  assert(new Set(def.transports.map(u => u.z)).size === DS_TRANSPORTS, `${fac}: each at its own height`);
  const ships = [...def.transports, ...def.escorts];
  const inside = (u, when) => assert(u.x > w.min.x && u.x < w.max.x && u.y > w.min.y && u.y < w.max.y, `${fac}: ${u.type.name} is on the map ${when}`);
  for (let i = 0; i < ships.length; i++) {
    inside(ships[i], 'at the start');
    for (let k = i + 1; k < ships.length; k++) assert(!sf.nearHull(ships[i], ships[k], 60), `${fac}: convoy ships start clear of each other`);
  }
  r.run(20);
  const at = C.at,
    anchorY = def.stageAnchor.y,
    revealY = sf.dsReveal?.y;
  assert(at > 0 && def.transports.every(u => Math.abs(u.x - sf.coursePoint(u.sfFlight.along, u.sfFlight.across).x) < 2), `${fac}: the convoy keeps its formation on its course`);
  // The whole course, with nobody hurting it: still on the map, and no hull gets into another where it bends.
  const gap = (u, v) => {
    let g = Infinity;
    for (let i = -10; i <= 10; i++)
      for (const j of [-1, 0, 1]) {
        const a = (u.hitA * i) / 10,
          b = (u.hitB || u.hitA * 0.5) * j,
          c = Math.cos(u.heading),
          s = Math.sin(u.heading);
        // (at the other ship's own height, so only the gap across the map counts)
        g = Math.min(g, sf.hullGap({ x: u.x + c * a - s * b, y: u.y + s * a + c * b, z: (v.z || 0) + sf.hullHeight(v).z0 }, v));
      }
    return g;
  };
  for (let step = 0; step <= 20; step++) {
    C.at = (C.length * step) / 20;
    for (const u of ships) sf.flyCourse(u, 1 / 30);
    for (const u of ships) {
      inside(u, `${step * 5}% of the way`);
      for (const v of ships) if (v !== u) assert(gap(u, v) > 100, `${fac}: ${u.type.name} keeps clear of ${v.type.name} ${step * 5}% of the way`);
    }
  }
  C.at = at;
  for (let i = 0; i < 30 * 25; i++) w.update(1 / 30);
  assert(Math.abs(def.stageAnchor.y - anchorY) > 20, `${fac}: the defenders' launch point moves with it`);
  assert(Math.abs(sf.dsReveal.y - revealY) > 20, `${fac}: and so does what the raiders can see of it`);
}
{
  // Its speed brings it to the jump point as the last clock runs out, whatever happens to the clocks on the way.
  const r = raid('Rebel', 'Empire', { variant: 'convoy' }),
    { sf, def } = r;
  const eta = () => (sf.dsCourse.length - sf.dsCourse.at) / sf.dsCourse.speed;
  r.run(1);
  assert(Math.abs(eta() - sf.courseTime()) < 3, 'on time at the start');
  // the speed it comes to on the clock as it is, from where it is
  const settle = () => {
    const at = sf.dsCourse.at;
    for (let i = 0; i < 1800; i++) {
      sf.advanceCourse(1 / 30);
      sf.dsCourse.at = at;
    }
    return sf.dsCourse.speed;
  };
  sf.phaseTimer = 0.5;
  const before = settle();
  r.run(1);
  const missed = settle();
  assert(missed < before, 'a missed phase slows it down: its clock starts again');
  for (const u of def.escorts.slice()) kill(r.w, u);
  r.run(0.2);
  assert.equal(sf.dsPhase, 2, 'the escorts gone: phase two');
  assert(settle() > missed, 'a phase won hurries it');
}
{
  // The front transports hold until the last phase, the rear ones until phase two; one left is enough to escape.
  const r = raid('Rebel', 'Empire', { variant: 'convoy' }),
    { sf, def, w } = r;
  const front = def.transports.filter(u => !u.sfRear),
    rear = def.transports.filter(u => u.sfRear);
  const hud = () => sf.getHudState(r.p0).deepStrike;
  assert.deepEqual(sf.deepStrikeShips(), def.escorts.filter(u => u.sfCruiser), 'phase one: the escorts');
  kill(w, rear[0]);
  assert(!rear[0].dead, 'a rear transport holds in phase one');
  for (const u of def.escorts.slice()) kill(w, u);
  r.run(0.2);
  assert.deepEqual(sf.deepStrikeShips(), rear, 'phase two: the rear transports');
  kill(w, front[0]);
  assert(!front[0].dead && front[0].health < front[0].maxHealth, 'a front transport can be hurt in phase two, not destroyed');
  assert.match(hud().targetText, /^CONVOY 6\/6 LEFT$/);
  for (const u of rear) kill(w, u);
  r.run(0.2);
  assert.equal(sf.dsPhase, 3, 'the rear transports gone: phase three');
  assert.match(hud().targetText, /^CONVOY 3\/6 LEFT$/);
  assert.equal(sf.tickets, r.tickets + 2 * DS_PHASE_BONUS);
  assert(sf.phaseTimer > DS_PHASE_TIME[3] - 2, 'on the last phase’s own clock');
  kill(w, front[0]);
  kill(w, front[1]);
  r.run(0.2);
  assert(!w.winner, 'one transport left: the raid is still on');
  assert.equal(def.target, front[2], 'and it is the target');
  sf.phaseTimer = 0.1;
  r.run(1);
  assert.equal(w.winner, r.t1, 'one transport escaping wins it for the defenders');
  assert.equal(sf.endReason, 'escaped');
  for (let i = 0; i < 30 * 12; i++) w.update(1 / 30);
  assert(!front[2].health || front[2].hyper || front[2].dead || front[2].gone || !w.units.includes(front[2]), 'and it jumps out');
}
{
  // All six destroyed: the attackers win, and the last breaks up in front of the cameras.
  const r = raid('Underworld', 'Rebel', { variant: 'convoy' }),
    { def, w } = r;
  for (const u of def.escorts.slice()) kill(w, u);
  r.run(0.2);
  for (const u of def.transports.filter(t => t.sfRear)) kill(w, u);
  r.run(0.2);
  const last = def.transports.filter(t => !t.sfRear);
  for (const u of last) {
    kill(w, u);
    w.update(1 / 30);
  }
  r.run(0.2);
  assert.equal(w.winner, r.t0, 'every transport destroyed wins it for the attackers');
  const ec = r.events.find(([k]) => k === 'sfEndCutscene')[1];
  for (let i = 0; i < 30 * ec.duration; i++) w.update(1 / 30);
  assert(last.every(u => u.dead), 'and the last one blows up in the scene');
}
{
  // Who hits what, and how hard.
  const r = raid('Rebel', 'Empire', { variant: 'convoy' }),
    { sf, def } = r;
  const t = def.transports[0],
    e = def.escorts[0];
  const craft = (key, more = {}) => ({ isFighter: true, type: db.type(db.type(key).list('Squadron_Units')[0]), squad: { type: db.type(key) }, player: r.p0, ...more });
  assert.equal(sf.deepStrikeHitScale(t, craft('Y-Wing_Squadron')), DS_TRANSPORT_BOMBER, "a pilot's bomber on a transport");
  assert.equal(sf.deepStrikeHitScale(t, craft('A_Wing_Squadron')), DS_TRANSPORT_PILOT, 'any other fighter on one');
  assert.equal(sf.deepStrikeHitScale(e, craft('Y-Wing_Squadron')), DS_PILOT_SCALE, 'a bomber on an escort');
  assert(DS_TRANSPORT_BOMBER > DS_PILOT_SCALE, 'a transport is softer than a flagship');
  assert.equal(sf.deepStrikeHitScale({ isFighter: true }, e), DS_ESCORT_GUNS, "an escort's guns on a fighter");
  // A strike on a convoy ends: what is left of it jumps out, at no cost in tickets.
  sf.eventTimer = 0.1;
  for (let i = 0; i < 20 && sf.activeEvent?.kind !== 'bomber_raid'; i++) r.run(3);
  assert.equal(sf.activeEvent?.kind, 'bomber_raid', 'a strike launches on the convoy');
  const units = sf.activeEvent.units;
  assert(sf.activeEvent.expiresAt - sf.time <= DS_STRIKE_TIME + 1);
  for (const u of units) u.health = u.maxHealth = 1e7; // (none is shot down)
  for (let i = 0; i < 20 && units.some(u => u.hyper); i++) r.run(1); // in from hyperspace
  sf.activeEvent.expiresAt = sf.time;
  const before = sf.tickets;
  r.run(0.1);
  sf.eventTimer = 999;
  assert.equal(sf.activeEvent?.kind === 'bomber_raid', false, 'the strike is over');
  const alive = units.filter(u => !u.dead).length;
  assert(units.every(u => u.dead || u.hyper), 'and its bombers jump out');
  r.run(6);
  assert(alive > 0 && units.every(u => !r.w.units.includes(u) || u.dead), 'and are gone');
  assert(sf.tickets <= before, 'withdrawing gives no tickets');
}
// 8. The Flagship moves too: slowly, along its course, its cruisers with it.
{
  const r = raid('Rebel', 'Empire', { variant: 'capital' }),
    t = r.def.target,
    y0 = t.y,
    gap0 = r.def.frigates.map(c => Math.hypot(c.x - t.x, c.y - t.y));
  r.run(30);
  assert(Math.abs(t.y - y0) > 60 && Math.abs(t.y - y0) < 400, `the Flagship moves slowly (${Math.round(Math.abs(t.y - y0))} units in 30 s)`);
  r.def.frigates.forEach((c, i) => c.dead || assert(Math.abs(Math.hypot(c.x - t.x, c.y - t.y) - gap0[i]) < 30, 'its cruisers keep their places'));
  const s = raid('Rebel', 'Empire', { variant: 'station' });
  const sx = s.def.target.x;
  s.run(10);
  assert(!s.sf.dsCourse && s.def.target.x === sx, 'a Starbase stays where it is');
}
// 9. Launches are clear of hulls and of the enemy, wherever the target has got to.
for (const variant of SPACE_TARGETS) {
  const r = raid('Rebel', 'Empire', { variant });
  for (let k = 0; k < 6; k++) {
    r.run(8);
    for (const st of [r.atk, r.def]) {
      const p = r.sf.launchPoint(st);
      const hulls = r.w.units.filter(u => !u.dead && !u.isFighter && u.sfRole);
      for (const u of hulls) {
        const gap = r.sf.hullGap({ x: p.x, y: p.y, z: p.z || 0 }, u);
        assert(gap > 150, `${variant}: nobody launches inside or against a ship (${u.type.name}, ${Math.round(gap)})`);
        if (u.player.team !== st.team) assert(gap >= 1500, `${variant}: or near an enemy one (${u.type.name}, ${Math.round(gap)})`);
      }
    }
  }
}

// 10. Each side's commander: about two thirds of the squadrons hold the objective's area on a leash that follows it and
// the rest roam; bombers are always answered and escorted; nobody gives orders to a squadron a person flies.
for (const variant of SPACE_TARGETS) {
  const r = raid('Rebel', 'Empire', { variant }),
    { sf, w, atk, def } = r;
  sf.eventTimer = 1e6;
  r.run(14);
  const duty = st => st.aiFighters.filter(q => !q.dead && q.fighters.some(f => !f.dead));
  const same = new Map();
  for (const st of [atk, def]) {
    const all = duty(st),
      hold = all.filter(q => q.sfDuty === 'hold');
    assert.equal(hold.length, all.length <= 2 ? all.length : Math.round((all.length * 2) / 3), `${variant}: two thirds hold (${hold.length} of ${all.length})`);
    for (const q of all) {
      assert.equal(!!q.sfLeash, q.sfDuty === 'hold', `${variant}: they have a leash and the rest have none`);
      if (q.sfLeash) {
        assert(sf.deepStrikeShips().some(u => Math.hypot(u.x - q.sfLeash.x, u.y - q.sfLeash.y) < q.sfLeash.r), `${variant}: round the objective`);
        same.set(q, [q.sfLeash, q.sfLeash.x, q.sfLeash.y, q.sfDuty]);
      }
    }
  }
  r.run(6);
  let moved = 0;
  for (const [q, [leash, x, y, d]] of same)
    if (!q.dead) {
      assert.equal(q.sfLeash, leash, `${variant}: the same leash`);
      assert.equal(q.sfDuty, d, `${variant}: and duty`);
      moved += Math.hypot(leash.x - x, leash.y - y);
    }
  if (variant !== 'station') assert(moved > 1, `${variant}: it follows the ships`);

  // An order already given is not given again, and a strike is answered and escorted at once.
  const goal = q => (q.order?.auto && (q.order.resume || q.sfGoal)) || q.order || {};
  sf.triggerBomberStrikeEvent(atk);
  const bombers = atk.aiBombers;
  sf.directAiWaves();
  const on = (st, kind) => duty(st).filter(q => goal(q).kind === kind && bombers.includes(goal(q).target));
  assert(on(def, 'attack').length >= 1, `${variant}: the defenders go after the strike`);
  assert(on(atk, 'guard').length >= 1, `${variant}: and the attackers escort theirs`);
  for (const q of [...on(def, 'attack'), ...on(atk, 'guard')]) {
    const l = q.sfStrike.fighters.find(f => !f.dead),
      at = l.hyper ? { x: l.hyper.tx, y: l.hyper.ty } : l;
    assert(Math.hypot(q.sfLeash.x - at.x, q.sfLeash.y - at.y) < 1, `${variant}: their leash is on the bombers`);
  }
  // (squadrons the strike freed or took may pair off anew once, at the commanders' next look)
  for (const st of [atk, def]) st.cmdNext = 0;
  sf.directAiWaves();
  const sent = [];
  for (const q of duty(atk).concat(duty(def))) {
    const set = q.setOrder;
    q.setOrder = function (o, k) {
      sent.push([q, o]);
      return set.call(this, o, k);
    };
  }
  for (const st of [atk, def]) st.cmdNext = 0;
  sf.directAiWaves();
  assert.equal(sent.length, 0, `${variant}: nothing changed, so no orders are given`);

  // The last squadron left still goes after the bombers.
  for (const q of duty(def).slice(1)) {
    for (const f of [...q.fighters]) f.dead = true;
    q.dead = true;
  }
  def.aiFighters = def.aiFighters.filter(q => !q.dead);
  def.cmdNext = 0;
  sf.directAiWaves();
  assert.equal(on(def, 'attack').length, 1, `${variant}: the last squadron goes after the strike`);

  // A squadron a person flies has no leash and gets no orders.
  const mine = duty(atk).find(q => q.sfLeash);
  mine.direct = { player: r.p0 };
  sent.length = 0;
  for (const st of [atk, def]) st.cmdNext = 0;
  mine.sfStrike = null;
  sf.directAiWaves();
  assert(!mine.sfLeash && !sent.some(([q]) => q === mine), `${variant}: a squadron a person flies is left alone`);
  mine.direct = null;

  // A new phase ends the old leashes.
  sf.activeEvent = null;
  for (const b of [...bombers]) {
    for (const f of b.fighters) f.dead = true;
    b.dead = true;
  }
  for (const c of [...def.frigates, ...def.escorts]) kill(w, c);
  r.run(0.2);
  assert.equal(sf.dsPhase, 2);
  sf.directAiWaves();
  for (const q of duty(atk)) if (q.sfLeash) assert(sf.deepStrikeShips().includes(q.sfPost), `${variant}: posted to the new phase's ships`);
}

// 11. The sides start well apart, with time to get ready.
for (const variant of SPACE_TARGETS) {
  const r = raid('Rebel', 'Empire', { variant });
  const at = u => (u.hyper && !u.hyper.out ? { x: u.hyper.tx, y: u.hyper.ty } : u);
  const of = st => st.aiFighters.flatMap(q => q.fighters.filter(f => !f.dead)).map(at);
  let near = Infinity;
  for (const a of of(r.atk)) for (const b of of(r.def)) near = Math.min(near, Math.hypot(a.x - b.x, a.y - b.y));
  assert(near > 4500, `${variant}: the two sides jump in well apart (${Math.round(near)})`);
}

// 12. A Starbase held, whichever side defends it, by time or by tickets: its side's warships jump in clear of everything,
// the raiders break off and jump out a squadron at a time and then their Hangar ship, the Starbase stands to the end,
// and nothing that happens in the scene changes the result or the scores.
for (const [attackerTeam, how] of [[0, 'time'], [1, 'time'], [0, 'tickets']]) {
  const r = raid('Rebel', 'Empire', { variant: 'station', attackerTeam });
  const tag = `station, team ${attackerTeam} attacking, held on ${how}`;
  r.sf.spawnPlayerSquadron(r.p0, (r.p0.team === r.atk.team ? r.atk : r.def).fleet.roster[0].key);
  r.run(8);
  const station = r.def.target;
  if (how === 'time') {
    for (const c of r.def.frigates) kill(r.w, c);
    r.run(0.2);
    for (const h of station.sfSystems) r.w.destroyHardpoint(station, h, null);
    r.run(0.2);
    assert.equal(r.sf.dsPhase, 3, `${tag}: the last phase`);
    r.sf.phaseTimer = 0.2;
    r.run(1);
  } else {
    r.sf.tickets = 1;
    kill(r.w, r.w.units.find(u => u.isFighter && !u.dead && u.player?.team === r.atk.team && !u.hyper));
  }
  assert.equal(r.w.winner, r.def.team, `${tag}: the defenders win`);
  const scores = () =>
    JSON.stringify([...r.sf.playerState.values()].map(p => [p.bp, p.score, p.kills, p.assists, p.deaths, p.hardpoints])) + '|' + r.sf.tickets;
  const before = scores(),
    hull = station.health;
  const ec = r.events.find(([k]) => k === 'sfEndCutscene')[1];
  assert(ec.duration >= 12 && ec.duration <= 20, `${tag}: the scene is ${ec.duration} s`);
  assert.equal(ec.shots[ec.shots.length - 1].unit, station, `${tag}: the last shot is of the Starbase`);
  const come = r.w.units.filter(u => u.sfReinforcement && !u.dead);
  assert(come.length >= 2, `${tag}: warships come (${come.length})`);
  // Where each comes out: its hull (sampled along its length) clear of every other ship and of the map's rocks, and
  // nothing in the way it comes in.
  const solid = r.w.units.filter(o => !o.dead && !o.isFighter && !o.isPad && o.hitA);
  for (const u of come) {
    assert(u.player.team === r.def.team && u.hyper && !u.hyper.out, `${tag}: ${u.type.name} jumps in for the defenders`);
    const c = Math.cos(u.hyper.h),
      s = Math.sin(u.hyper.h);
    for (const o of solid) {
      if (o === u) continue;
      for (let k = -1; k <= 1; k += 0.25) {
        const p = { x: u.hyper.tx + c * u.hitA * k, y: u.hyper.ty + s * u.hitA * k, z: u.z || 0 };
        assert(r.sf.hullGap(p, o) > 0, `${tag}: ${u.type.name} comes out clear of ${o.type.name}`);
      }
      for (let d = 0; d < S.HYPER.far; d += 500) {
        const p = { x: u.hyper.tx - c * d, y: u.hyper.ty - s * d, z: u.z || 0 };
        assert(r.sf.hullGap(p, o) > 0, `${tag}: ${u.type.name} comes in clear of ${o.type.name} (${d} back)`);
      }
    }
    for (const b of r.sf.mapBlocks()) assert(Math.hypot(b.x - u.hyper.tx, b.y - u.hyper.ty) > b.r, `${tag}: ${u.type.name} comes out clear of the rocks`);
    assert.equal(r.sf.blocksAlong(u.hyper.tx - c * S.HYPER.far, u.hyper.ty - s * S.HYPER.far, u.hyper.tx, u.hyper.ty, u.hitB || 100).length, 0, `${tag}: no rock on its way in`);
  }
  const raiders = () => r.w.units.filter(u => u.isFighter && !u.dead && u.player?.team === r.atk.team && !u.hyper?.out);
  assert(raiders().length > 0, `${tag}: there are raiders to withdraw`);
  const first = new Map();
  for (let i = 0; i < 30 * ec.duration; i++) {
    r.w.update(1 / 30);
    for (const u of r.w.units) if (u.isFighter && u.hyper?.out && u.squad && u.player?.team === r.atk.team && !first.has(u.squad)) first.set(u.squad, i);
    assert(!station.dead, `${tag}: the Starbase stands`);
  }
  const times = [...first.values()];
  assert(times.length >= 1 && new Set(times).size === times.length, `${tag}: squadrons leave one after another`);
  assert.equal(raiders().length, 0, `${tag}: no raider is left behind`);
  assert(come.every(u => !u.dead && !u.hyper), `${tag}: the warships have all arrived`);
  assert(station.health >= hull, `${tag}: the Starbase takes no harm in the scene`);
  assert.equal(scores(), before, `${tag}: the scene changes no score`);
  assert.equal(r.w.winner, r.def.team, `${tag}: nor the result`);
  // A new battle starts with none of it.
  const n = raid('Rebel', 'Empire', { variant: 'station', attackerTeam });
  assert(!n.w.units.some(u => u.sfReinforcement) && !n.def.target.sfInvincible && !n.sf.ending, `${tag}: nothing carries over`);
}
{
  // The light pieces of the jumps (sfhyperfx.js) belong to one battle.
  const F = await import('../public/js/game/sfhyperfx.js');
  const cam = { x: 0, y: 0, z: 0 },
    noop = { add() {} },
    u = { id: 1, hitA: 900, hitB: 300, x: 0, y: 0, z: 0, scale: 1, obj: { scale: { y: 1, set() {}, setScalar() {} }, position: { set() {} }, updateMatrix() {} } };
  F.beginHyperFx('battle A', 1 / 60);
  u.hyper = { f: 40, tx: 0, ty: 0, h: 0, shown: true };
  F.drawHyper(u, noop, noop, null, cam);
  assert(F.hyperFxCount() > 0, 'an arrival leaves a wake');
  F.beginHyperFx('battle B', 1 / 60);
  assert.equal(F.hyperFxCount(), 0, 'and a new battle starts with none of it');
}

// 14. A target whose game lets none of its hardpoints be shot away (sfsystems.js): some of its own are opened to the raid.
{
  const none = u => u.hardpoints.forEach(h => ((h.destroyable = false), (h.sfObjective = undefined)));
  for (const fac of ['Rebel', 'Empire', 'Underworld'])
    for (const variant of ['capital', 'station']) {
      const own = raid('Rebel', fac, { variant }).def.target;
      assert(!own.sfOpened && own.sfSystems.every(h => h.destroyable), `${fac} ${variant}: a target with systems of its own keeps those`);
      const r = raid('Rebel', fac, { variant }),
        t = r.def.target;
      none(t);
      r.sf.markSystems(t);
      const list = t.sfSystems;
      assert(t.sfOpened && list.length >= 3 && list.length <= 4, `${fac} ${variant}: three or four are opened (${list.length})`);
      assert.deepEqual(t.hardpoints.filter(h => h.destroyable).length, list.length, 'and no more than those');
      assert(list.every(h => h.targetable && h.sfObjective && h.route === h && h.health === h.maxHealth), 'each can be aimed at, and is a target of the raid');
      // (its engines and its shield generators before anything else, where they are near enough to fly to from the rest)
      const far = h => Math.hypot(h.local.x, h.local.y, h.local.z) > 1500;
      for (const re of [/ENGINE/, /SHIELD_GENERATOR/])
        if (t.hardpoints.some(h => re.test(h.kind) && !far(h))) assert(list.some(h => re.test(h.kind)), `${fac} ${variant}: ${re.source} is one of them`);
    }

  // What each loss puts out.
  const r = raid('Rebel', 'Empire', { variant: 'capital' }),
    t = r.def.target,
    lose = h => r.w.damage(t, 1e6, { hp: h, attacker: r.atk.owner, x: t.x, y: t.y, z: t.z, proj: null, shields: false });
  none(t);
  r.sf.markSystems(t);
  const engine = t.sfSystems.find(h => /ENGINE/.test(h.kind)),
    shield = t.sfSystems.find(h => /SHIELD_GENERATOR/.test(h.kind)),
    [gun, twin] = t.hardpoints.filter(h => h.isWeapon && !h.destroyable);
  assert(engine && shield && gun && twin, 'a Star Destroyer has all of these');
  // (a mod's heavy gun is often several hardpoints side by side)
  twin.local = { ...gun.local, y: gun.local.y + 40 };
  openSystems(t, [gun]);
  assert(!shutOff(t), 'nothing burns yet');
  const guns = () => t.hardpoints.filter(h => h.isWeapon && h.alive).length,
    had = guns();
  lose(gun);
  assert(!gun.alive && !twin.alive, 'a gun takes the rest of its battery with it');
  assert.equal(guns(), had - 2, 'and only that');
  assert.equal(shutOff(t), 1, 'and burns');
  assert(t.engineAlive(), 'the engines run');
  lose(engine);
  assert(!t.engineAlive() && t.hardpoints.every(h => !/ENGINE/.test(h.kind) || !h.alive), 'the engines are one system: all stop');
  assert(shutOff(t) >= 2, 'and burn');
  lose(shield);
  assert.equal(t.hardpoints.filter(h => /SHIELD_GENERATOR/.test(h.kind) && h.alive).length, 0, 'the shield generators too');

  // A page that joins now is sent the systems, which of them are gone, and where the hull burns.
  const { hostMethods } = await import('../public/js/game/sfnethost.js'),
    { clientMethods } = await import('../public/js/game/sfnetclient.js'),
    page = raid('Rebel', 'Empire', { variant: 'capital' }),
    there = page.w.units.find(u => u.id === t.id);
  none(there);
  there.sfOpened = undefined;
  there.sfSystems = undefined;
  const host = { world: r.w, known: new Map([[t.id, t]]), __proto__: hostMethods },
    joined = { world: page.w, byId: new Map([[t.id, there]]), find: () => ({ entity: () => there, player: () => null, team: () => null }) };
  clientMethods.flags.call(joined, JSON.parse(JSON.stringify(host.flagsAll())));
  clientMethods.hardpoints.call(joined, [[t.id, host.hpCode(t)]]);
  const at = u => u.sfSystems.map(h => [u.hardpoints.indexOf(h), h.alive, h.destroyable, Math.round(h.local.x), Math.round(h.local.y)]);
  assert(there.sfOpened, 'a joined page opens them too');
  assert.deepEqual(at(there), at(t), 'the same ones, in the same places, and gone where they are gone');
  assert(!there.engineAlive() && there.sfSystems.some(h => !h.alive), 'a page that comes late sees its engines out');
  assert.deepEqual(there.sfScar, t.sfScar, 'and its fires');
}
function shutOff(t) {
  return (t.sfScar || []).length / 5;
}

// 15. A Flagship whose engines are destroyed slows down, whether they were its own to lose or opened to the raid.
for (const opened of [false, true]) {
  const r = raid('Rebel', 'Empire', { variant: 'capital' }),
    t = r.def.target;
  if (opened) {
    for (const h of t.hardpoints) h.destroyable = false;
    r.sf.markSystems(t);
  }
  r.run(3);
  const v = r.sf.dsCourse.speed;
  for (const h of t.hardpoints) if (/ENGINE/.test(h.kind)) h.alive = false;
  r.run(20);
  const k = r.sf.dsCourse.speed / v;
  assert(Math.abs(k - 0.35) < 0.04, `without engines (${opened ? 'opened' : 'its own'}) it makes about a third of its way (${k.toFixed(2)})`);
}

// 16. The heavy guns' flak at the raid (sfbarrage.js) is only seen: a shot in a craft's way goes through it.
{
  const r = raid('Rebel', 'Empire', { variant: 'capital' }),
    { w } = r,
    t = r.def.target;
  r.run(8);
  const craft = w.units.find(u => u.isFighter && !u.dead && u.player?.team === r.t0),
    ion = db.type('Proj_Ion_Cannon_Medium_Laser_Blue'), // (one that stuns)
    notes = [];
  w.isPossessed = u => u === craft;
  w.pilotNote = (u, kind) => notes.push(kind);
  assert(ion, 'the game has its ion bolt');
  let stuns = 0;
  w.ionStun = u => (stuns += u === craft);
  const fire = harmless => {
    stuns = 0;
    w.projectiles.length = 0;
    Object.assign(craft, { x: t.x, y: t.y + 1500, z: (t.z || 0) + 900, speed: 0, spawnProtectUntil: 0, lastHitTime: -99, ionUntil: 0, shield: craft.maxShield, health: craft.maxHealth });
    craft.statuses.length = notes.length = 0;
    const spot = { x: craft.x, y: craft.y, z: craft.z, dead: false, free: true, hitRadius: 0, heading: 0, speed: 0, sizeClass: '', player: t.player, type: craft.type };
    let through = 0;
    for (let i = 0; i < 6; i++) {
      assert(w.launch(ion, t, spot, null, craft.x, craft.y - 700, craft.z, null, null, { range: 1400, ...(harmless ? { harmless: true } : { damage: 5 }) }), 'the gun fires');
      for (let k = 0; k < 90 && w.projectiles.length; k++) {
        w.updateProjectiles(1 / 30);
        for (const p of w.projectiles) through = Math.max(through, p.y - craft.y);
      }
    }
    return { hit: craft.lastHitTime > -99, warned: notes.includes('sbfDamaged'), stunned: stuns > 0, hurt: craft.shield < craft.maxShield || craft.health < craft.maxHealth, through: through > 100 };
  };
  assert.deepEqual(fire(false), { hit: true, warned: true, stunned: true, hurt: true, through: false }, 'a real shot on this line hits the craft, is told to its pilot and stuns it');
  assert.deepEqual(fire(true), { hit: false, warned: false, stunned: false, hurt: false, through: true }, 'a flak shot on the same line goes through: the shield refills on, no alert, no stun');
}

console.log('deep strike: ok (Flagship, Starbase and convoy targets for 3 factions, moving targets, launches, three phases, tickets, missed phases, strike damage, small maps, victories)');
