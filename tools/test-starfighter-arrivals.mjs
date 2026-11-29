// Starfighter battles, both modes, every faction pairing: everything that comes into the battle comes out of
// hyperspace, nothing already in it is moved without a jump (no squadron "spawns" in place), the Fleet Battle lanes
// come in clean (no set-piece hulls overlapping, on a large map), and Flash Action frigates hold their lane instead of
// walking sideways.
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
const { StarfighterMode, FACTION_FLEETS } = await import('../public/js/game/starfightermode.js');
const { dynamicName } = await import('../public/js/game/dynamicmap.js');

const maps = [...archive.index.keys()].filter(n => /\\MAPS\\[^\\]*\.TED$/.test(n));
const mapFile = maps.find(n => /_SPACE_PLANET_/.test(n) && /KUAT/.test(n)) || maps.find(n => /SPACE/.test(n));
const map = await loadMap(mapFile.split('\\').pop());
// Fleet Battle is played on large maps only.
const bigMap = await loadMap(dynamicName('large', 7));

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

const PAIRINGS = [
  ['Rebel', 'Empire'],
  ['Empire', 'Underworld'],
  ['Underworld', 'Rebel']
];

for (const [fa, fb] of PAIRINGS) {
  // Fleet Battle: the lanes of set-piece ships, then a minute of battle.
  {
    const b = battle('bf2_fleet_battle', fa, fb, 11, bigMap);
    for (const st of b.sf.teamState.values()) {
      assert(st.lanes.length >= 2, `${fa} v ${fb}: ${st.team.factionName} has its lanes`);
      const ships = [st.hangarShip, ...st.lanes.flatMap(l => l.ships)];
      assert(ships.length >= 6, `${fa} v ${fb}: ${st.team.factionName} has its fleet`);
      for (let i = 0; i < ships.length; i++)
        for (let j = i + 1; j < ships.length; j++) {
          // Hulls, not bounding circles: a long ship's circle reaches far past its sides.
          const a = b.sf.hullBox(ships[i]),
            c = b.sf.hullBox(ships[j]);
          // In three dimensions: Fleet Battle lanes are stacked at different heights.
          const ha = b.sf.hullHeight(ships[i]),
            hc = b.sf.hullHeight(ships[j]);
          const clear =
            Math.abs(a.x - c.x) >= a.hx + c.hx ||
            Math.abs(a.y - c.y) >= a.hy + c.hy ||
            Math.abs((ships[i].z || 0) + ha.z0 - (ships[j].z || 0) - hc.z0) >= ha.h + hc.h;
          assert(clear, `${fa} v ${fb}: ${ships[i].type.name} and ${ships[j].type.name} hulls overlap`);
        }
    }
    execute(b.w, b.p0, { c: 'sfSpawn', ship: b.sf.teamState.get(b.t0.id).fleet.roster[0].key });
    const n = watch(b, 60, `Fleet Battle ${fa} v ${fb}`);
    assert(n > 0, `Fleet Battle ${fa} v ${fb}: squadrons arrived`);
  }
  // Flash Action: the opening, a phase change (which stages every squadron), and a warp-in tier.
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

console.log('starfighter arrivals: ok (Fleet Battle and Flash Action, every pairing: jumps only, clean lanes, frigates hold lanes)');
