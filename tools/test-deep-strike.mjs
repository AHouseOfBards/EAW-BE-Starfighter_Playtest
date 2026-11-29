// Deep Strike (deepstrike.js): both targets for every faction, real-size starbases, attacker tickets, the hidden clock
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
const S = await import('../public/js/game/sim.js');
const { seedSim } = await import('../public/js/game/simrandom.js');
const { execute } = await import('../public/js/game/commands.js');
const { StarfighterMode, FACTION_FLEETS, assaultLineFor } = await import('../public/js/game/starfightermode.js');

const maps = [...archive.index.keys()].filter(n => /\\MAPS\\[^\\]*\.TED$/.test(n));
const mapFile = maps.find(n => /_SPACE_PLANET_/.test(n) && /KUAT/.test(n)) || maps.find(n => /SPACE/.test(n));
const map = await loadMap(mapFile.split('\\').pop());

const { rosterForFaction } = await import('../public/js/game/starfightermode.js');
const names = new Set(),
  seen = new Set();
for (const f of Object.values(FACTION_FLEETS)) {
  for (const key of [f.flagship, f.lightFrigate, f.heavyFrigate, f.escort, f.raider, f.convoy, f.station, ...f.aiFighters, ...f.aiBombers, ...f.roster.map(r => r.key)]) {
    const t = db.type(key);
    if (t) S.modelsForType(t, null, names, seen);
  }
}
await preloadModels([...names].filter(Boolean));
const { DS_TICKETS, DS_TIME, DS_ALERT } = await import('../public/js/game/deepstrike.js');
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
  return { w, sf, p0, t0, t1, atk, def, run, events };
}
const kill = (w, u) => w.damage(u, u.maxHealth * 10 + 99999, { shields: false });

// 1. The targets: a lone, heavier Flagship, or the Tech 5 Starbase drawn at its real size, for every faction.
for (const fac of ['Rebel', 'Empire', 'Underworld']) {
  const cap = raid('Rebel', fac, { variant: 'capital' });
  const t = cap.def.target;
  assert(t && t === cap.def.flagship && t.sfRole === 'flagship', `${fac}: the Flagship target is spawned`);
  assert(t.maxHealth > 9000, `${fac}: the lone Flagship has a heavier hull (${t.maxHealth})`);
  assert.equal(cap.def.frigates.length + cap.def.escorts.length + cap.def.capitals.length, 0, `${fac}: no escort ships screen the Flagship`);
  assert(cap.atk.hangarShip && !cap.def.hangarShip, `${fac}: only the attackers have a Hangar ship`);

  const stn = raid('Rebel', fac, { variant: 'station' });
  const s = stn.def.target;
  assert(s && s.isStructure && s.sfRole === 'station' && s.type.name === FACTION_FLEETS[fac.toUpperCase()].station, `${fac}: the Tech 5 Starbase target is spawned`);
  const b = stn.sf.hullBox(s);
  console.log(`  ${fac} starbase: ${Math.round(2 * b.hx)} x ${Math.round(2 * b.hy)} units, hull ${s.maxHealth}, shields ${s.maxShield}`);
  assert(2 * b.hx > 1800, `${fac}: the Starbase is drawn at its real size`);
  assert(s.x - b.hx >= stn.w.min.x && s.x + b.hx <= stn.w.max.x, `${fac}: the Starbase fits on the map`);
  assert(!stn.sf.nearHull(stn.def.stageAnchor, s, 0), `${fac}: defenders launch from beside the Starbase, not inside it`);
}

// 2. The variant is rolled from the battle's seed when not set, so every lockstep client gets the same target.
{
  const a = raid('Rebel', 'Empire'),
    b = raid('Rebel', 'Empire');
  assert(a.sf.variant === 'capital' || a.sf.variant === 'station');
  assert.equal(a.sf.variant, b.sf.variant, 'the same seed rolls the same target');
}

// 3. Tickets: an attacking AI craft costs one, the human pilot's own craft two; at none left the defenders win.
{
  const r = raid('Rebel', 'Empire', { variant: 'capital' });
  assert.equal(r.sf.tickets, DS_TICKETS);
  r.sf.spawnPlayerSquadron(r.p0, r.atk.fleet.roster[0].key);
  r.run(8);
  const ai = r.w.units.find(u => u.isFighter && !u.dead && u.player?.team === r.t0 && !u.player.human);
  assert(ai, 'attacking AI squadrons are out');
  kill(r.w, ai);
  assert.equal(r.sf.tickets, DS_TICKETS - 1, 'an attacking AI fighter costs one ticket');
  const mine = r.w.squads.find(q => q.player === r.p0 && !q.dead);
  const lead = mine.fighters.find(f => !f.dead);
  lead.sfPiloted = true;
  for (const f of mine.fighters) f.spawnProtectUntil = 0;
  kill(r.w, lead);
  assert.equal(r.sf.tickets, DS_TICKETS - 3, 'the pilot craft costs two');
  const enemy = r.w.units.find(u => u.isFighter && !u.dead && u.player?.team === r.t1);
  if (enemy) {
    kill(r.w, enemy);
    assert.equal(r.sf.tickets, DS_TICKETS - 3, 'a defender lost costs the attackers nothing');
  }
  r.sf.tickets = 1;
  const last = r.w.units.find(u => u.isFighter && !u.dead && u.player?.team === r.t0);
  kill(r.w, last);
  assert.equal(r.w.winner, r.t1, 'out of tickets: the defenders win');
}

// 4. Destroying the target wins it for the attackers, Flagship or Starbase.
for (const variant of ['capital', 'station']) {
  const r = raid('Empire', 'Rebel', { variant });
  r.sf.beginLiveBattle();
  r.run(2);
  kill(r.w, r.def.target);
  assert.equal(r.w.winner, r.t0, `${variant}: destroying the target wins for the attackers`);
}

// 5. The hidden clock: nothing shown until two minutes are left, then the alert; at zero the defenders win.
{
  const r = raid('Rebel', 'Underworld', { variant: 'capital' });
  r.sf.beginLiveBattle();
  r.run(1);
  assert.equal(r.sf.getHudState(r.p0).deepStrike.clock, null, 'the clock is hidden at first');
  assert(r.events.some(([k, d]) => k === 'sfPhaseBanner' && d.kind === 'deep_strike'), 'the raid opens with its banner');
  r.sf.timeLeft = DS_ALERT + 0.5;
  r.run(1);
  assert(r.events.some(([k, d]) => k === 'sfPhaseBanner' && d.kind === 'deep_strike_alert'), 'the two-minute alert fires');
  assert(r.sf.getHudState(r.p0).deepStrike.clock <= DS_ALERT, 'the clock shows in its last two minutes');
  r.sf.timeLeft = 0.2;
  r.run(1);
  assert.equal(r.w.winner, r.t1, 'the clock runs out: the defenders win');
}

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
  assert.equal(r.sf.homeOf(r.def), r.def.target, 'defenders re-arm at their Starbase');
  assert.equal(r.sf.teamHangarAlive(r.def), true, 'defenders always respawn at full pace');
  r.run(30);
  assert(!r.w.winner, 'a raid does not end on its own in its first minute');
  const garrison = r.w.squads.filter(q => !q.dead && q.player?.team === r.t0 && !r.def.aiFighters.includes(q)).length;
  console.log(`  station garrison squadrons out after ~70 s: ${garrison}`);
}

console.log(`deep strike: ok (Flagship and Starbase targets for 3 factions, tickets, ${DS_TIME / 60}-minute hidden clock, bomber strikes, victories)`);
