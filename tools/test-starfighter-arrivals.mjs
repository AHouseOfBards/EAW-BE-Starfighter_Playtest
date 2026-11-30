// Starfighter battles, both modes, every faction pairing: everything that comes into the battle comes out of
// hyperspace, nothing already in it is moved without a jump (no squadron "spawns" in place), the Fleet Battle lanes
// come in clean (no set-piece hulls overlapping, on a large map), and Flash Action frigates hold their lane instead of
// walking sideways.
// SWR_MOD=<mod folder> runs it under a mod, with that mod's factions (sffactions.js).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { openGame } from './megfs.mjs';

const GAME_DIR =
  process.env.SWR_GAME ||
  ['G:\\Program Files (x86)\\Steam\\steamapps\\common\\Star Wars Empire at War', 'D:\\SteamLibrary\\steamapps\\common\\Star Wars Empire at War'].find(p =>
    fs.existsSync(p)
  );
assert(GAME_DIR && fs.existsSync(GAME_DIR), 'EaW game install found');

const MODS = (process.env.SWR_MOD || '').split(';').filter(Boolean);
const archive = openGame(GAME_DIR, MODS);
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
const { StarfighterMode } = await import('../public/js/game/starfightermode.js');
const { SF_SOURCES, sfSource, fleetForFaction } = await import('../public/js/game/sffactions.js');
const FACTIONS = MODS.length ? Object.keys(SF_SOURCES[sfSource()].factions) : ['Rebel', 'Empire', 'Underworld'];
const { dynamicName } = await import('../public/js/game/dynamicmap.js');

const maps = [...archive.index.keys()].filter(n => /\\MAPS\\[^\\]*\.TED$/.test(n));
const mapFile = maps.find(n => /_SPACE_PLANET_/.test(n) && /KUAT/.test(n)) || maps.find(n => /SPACE/.test(n));
const map = await loadMap(mapFile.split('\\').pop());
// Fleet Battle is played on large maps only.
const bigMap = await loadMap(dynamicName('large', 7));

const names = new Set(),
  seen = new Set();
for (const f of FACTIONS.map(fleetForFaction)) {
  for (const key of [f.flagship, f.lightFrigate, f.heavyFrigate, f.escort, f.raider, f.convoy, ...f.aiFighters, ...f.aiBombers, ...f.roster.map(r => r.key)]) {
    const t = db.type(key);
    if (t) S.modelsForType(t, null, names, seen);
  }
}
await preloadModels([...names].filter(Boolean));

const nothing = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : nothing), apply: () => undefined });
const STEP = 1 / 30;
// A fighter flies at most a few hundred units a second; one that moves this far in one step without a jump was put there.
const TELEPORT = 150;

function battle(kind, fa, fb, seed, onMap = map) {
  S.resetEntityIds();
  seedSim(seed);
  const w = new S.World({ scene: new THREE.Scene(), fx: nothing, audio: nothing, map: onMap });
  w.modelOpts = { headless: true };
  w.artReady = () => true;
  w.fotgAI = true;
  w.onEvent = () => {};
  const t0 = w.addTeam(new S.Team(0, fa)),
    t1 = w.addTeam(new S.Team(1, fb));
  const p0 = w.addPlayer(new S.Player(0, t0, { human: true, credits: 0, color: new THREE.Color(0x00aaff), name: 'P' }));
  w.addPlayer(new S.Player(1, t1, { human: false, credits: 0, color: new THREE.Color(0xff4422), name: 'AI' }));
  w.starfighterMode = new StarfighterMode(w, kind);
  w.starfighterMode.init();
  // Past the pre-match timer: everything jumps in.
  w.starfighterMode.beginLiveBattle();
  return { w, p0, t0, t1, sf: w.starfighterMode };
}

// Steps the battle, failing on anything that enters it or moves in it without a jump.
function watch(b, seconds, label, every = null) {
  const { w } = b;
  const known = new Set([...w.squads, ...w.units.filter(u => !u.squad)]);
  const last = new Map();
  let arrivals = 0;
  for (let i = 0; i < seconds * 30 && !w.winner; i++) {
    every?.(i);
    w.update(STEP);
    for (const e of [...w.squads, ...w.units.filter(u => !u.squad && !u.isFighter)]) {
      if (known.has(e)) continue;
      known.add(e);
      const m = e.isSquad ? e.fighters[0] : e;
      if (!m) continue;
      assert(m.hyper, `${label}: ${e.type.name} came into the battle without a hyperspace jump (t=${w.time.toFixed(1)})`);
      arrivals++;
    }
    for (const u of w.units) {
      if (!u.isFighter || u.dead) continue;
      const lp = last.get(u);
      if (lp && !u.hyper && !lp.h) {
        const d = Math.hypot(u.x - lp.x, u.y - lp.y);
        assert(d <= TELEPORT, `${label}: ${u.type.name} ${u.id} moved ${Math.round(d)} units in one step without a jump (t=${w.time.toFixed(1)})`);
      }
      last.set(u, { x: u.x, y: u.y, h: !!u.hyper });
    }
  }
  return arrivals;
}

const PAIRINGS = FACTIONS.map((f, i) => [f, FACTIONS[(i + 1) % FACTIONS.length]]);

for (const [fa, fb] of PAIRINGS) {
  // Fleet Battle: the lanes of set-piece ships, then a minute of battle.
  {
    const b = battle('bf2_fleet_battle', fa, fb, 11, bigMap);
    for (const st of b.sf.teamState.values()) {
      assert(st.lanes.length >= 2, `${fa} v ${fb}: ${st.team.factionName} has its lanes`);
      const ships = st.lanes.flatMap(l => l.ships);
      assert(ships.length >= 6, `${fa} v ${fb}: ${st.team.factionName} has its fleet`);
      for (let i = 0; i < ships.length; i++)
        for (let j = i + 1; j < ships.length; j++) {
          // Hulls as boxes turned to their headings, in three dimensions: an upright box round a long ship on a slant is
          // several times its size, and Fleet Battle lanes run at every heading and are stacked at different heights.
          const [A, B] = [ships[i], ships[j]];
          const ha = b.sf.hullHeight(A),
            hb = b.sf.hullHeight(B);
          const at = u => (u.hyper ? { x: u.hyper.tx, y: u.hyper.ty } : u);
          const dx = at(B).x - at(A).x,
            dy = at(B).y - at(A).y;
          const reach = (u, nx, ny) =>
            u.hitA * Math.abs(Math.cos(u.heading) * nx + Math.sin(u.heading) * ny) +
            u.hitB * Math.abs(Math.cos(u.heading) * ny - Math.sin(u.heading) * nx);
          const apart = [A.heading, A.heading + Math.PI / 2, B.heading, B.heading + Math.PI / 2].some(t => {
            const nx = Math.cos(t),
              ny = Math.sin(t);
            return Math.abs(dx * nx + dy * ny) >= reach(A, nx, ny) + reach(B, nx, ny);
          });
          const over = Math.abs(A.z + ha.z0 - B.z - hb.z0) - ha.h - hb.h;
          assert(apart || over >= 0, `${fa} v ${fb}: ${A.type.name} and ${B.type.name} hulls overlap (${Math.round(over)} in height)`);
        }
    }
    execute(b.w, b.p0, { c: 'sfSpawn', ship: b.sf.teamState.get(b.t0.id).fleet.roster[0].key });
    const n = watch(b, 60, `Fleet Battle ${fa} v ${fb}`);
    assert(n > 0, `Fleet Battle ${fa} v ${fb}: squadrons arrived`);
  }
  // Flash Action: the opening, a phase change (which stages every squadron), and a jump-in tier.
  {
    const b = battle('flash_action', fa, fb, 12);
    execute(b.w, b.p0, { c: 'sfSpawn', ship: b.sf.teamState.get(b.t0.id).fleet.roster[0].key });
    const defSt = b.sf.teamState.get(b.t1.id);
    let lanes = null;
    const n = watch(b, 110, `Flash ${fa} v ${fb}`, i => {
      if (i === 30 * 20) b.sf.beginOffense(0);
      if (i === 30 * 35) b.sf.shiftMorale(0, 100);
      if (i === 30 * 50) lanes = defSt.frigates.map(f => ({ f, y: f.sfStation.y }));
    });
    assert(n > 0, `Flash ${fa} v ${fb}: squadrons arrived`);
    assert(defSt.tier >= 1 && lanes?.length, `Flash ${fa} v ${fb}: defending frigates warped in`);
    for (const { f, y } of lanes)
      if (!f.dead) assert(Math.abs(f.sfStation.y - y) < 60, `Flash ${fa} v ${fb}: ${f.type.name} kept its lane (moved ${Math.round(f.sfStation.y - y)} sideways)`);
  }
}

// Arrivals are staggered (starfighterfleet.js jumpIn): a squadron's craft drop out one after another, squadrons queue
// behind each other, no AI squadron waits longer than the queue's limit, and a human pilot's craft (`now`) never queues.
{
  const b = battle('flash_action', FACTIONS[0], FACTIONS[1], 13);
  const st = b.sf.teamState.get(b.t0.id);
  b.w.update(STEP);
  const t = b.w.time;
  const starts = [];
  // (the opening squadrons are still queued: these start an empty queue)
  b.sf.nextJumpAt = 0;
  const waves = b.sf.spawnAiWave(st, false, 4);
  assert(waves.length >= 3, 'squadrons made');
  for (const sq of waves) {
    const holds = sq.fighters.filter(f => f.hyper).map(f => f.hyper.holdUntil || t);
    for (let i = 1; i < holds.length; i++) {
      const gap = holds[i] - holds[i - 1];
      assert(gap >= 0.07 - 1e-9 && gap <= 0.27 + 1e-9, `a squadron's craft drop out one by one (${gap.toFixed(3)} s apart)`);
    }
    assert(holds.every(h => h - t <= 9 + 1 + 1e-9), 'no squadron waits past the queue limit');
    starts.push(holds[0]);
  }
  for (let i = 1; i < starts.length; i++) assert(starts[i] - starts[i - 1] >= 0.2 - 1e-9, `squadrons queue behind each other (${(starts[i] - starts[i - 1]).toFixed(2)} s)`);
  // A long queue: a squadron past the limit comes in at a random moment within it rather than waiting for its turn.
  b.sf.nextJumpAt = b.w.time + 60;
  const late = b.sf.spawnAiWave(st, false, 1)[0];
  const lh = late.fighters[0].hyper.holdUntil - b.w.time;
  assert(lh >= 0 && lh <= 9 + 1e-9, `past the queue limit it does not wait its turn (${lh.toFixed(2)} s)`);
  // The pilot's own squadron jumps at once (or, in the battle's opening, as it ends), its wingmen just behind.
  execute(b.w, b.p0, { c: 'sfSpawn', ship: st.fleet.roster[0].key });
  const mine = b.w.squads.find(q => q.player === b.p0 && !q.dead);
  assert(mine, 'pilot squadron made');
  const first = mine.fighters.find(f => f.hyper);
  assert(!first.hyper.holdUntil || first.hyper.holdUntil <= Math.max(b.w.time, b.sf.openingUntil || 0) + 1e-9, 'the pilot does not queue');
}

console.log('starfighter arrivals: ok (Fleet Battle and Flash Action, every pairing: jumps only, clean lanes, frigates hold lanes, staggered arrivals)');
