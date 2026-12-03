// The page's craft stock (public/js/game/sfcraftstock.js) plans, before a battle goes live, the craft models the
// go-live step will need: every side's opening AI squadrons and each pilot's queued pick, and in a Fleet Battle each
// side's lane ships (and its corvettes). Checked on a host battle of
// each mode in the base game: what the plan holds against the craft beginLiveBattle makes, by model and team colour.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { openGame } from './megfs.mjs';

const GAME_DIR =
  process.env.SWR_GAME ||
  ['G:\\Program Files (x86)\\Steam\\steamapps\\common\\Star Wars Empire at War', '../Star Wars Empire at War'].find(p => fs.existsSync(p));
assert(GAME_DIR && fs.existsSync(GAME_DIR), 'EaW game install found (set SWR_GAME)');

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
const { preloadModels, getModelData } = await import('../public/js/model.js');
const S = await import('../public/js/game/sim.js');
const { seedSim } = await import('../public/js/game/simrandom.js');
const { StarfighterMode, FACTION_FLEETS } = await import('../public/js/game/starfightermode.js');
const { dynamicName } = await import('../public/js/game/dynamicmap.js');
const { CraftStock } = await import('../public/js/game/sfcraftstock.js');
const { unitTeamColor } = await import('../public/js/game/teamcolor.js');

const names = new Set(),
  seen = new Set();
for (const f of Object.values(FACTION_FLEETS))
  for (const key of [f.flagship, f.lightFrigate, f.heavyFrigate, f.escort, f.raider, f.convoy, ...f.aiFighters, ...f.aiBombers, ...f.roster.map(r => r.key), ...Object.values(f.ships || {}).flat().map(e => (Array.isArray(e) ? e[0] : e)), f.cruiser, f.iconic, f.command]) {
    const t = db.type(key);
    if (t) S.modelsForType(t, null, names, seen);
  }
await preloadModels([...names].filter(Boolean));

const nothing = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : nothing), apply: () => undefined });

function world(map, kind, seed) {
  S.resetEntityIds();
  seedSim(seed);
  const w = new S.World({ scene: new THREE.Scene(), fx: nothing, audio: nothing, map });
  w.modelOpts = { headless: true };
  w.artReady = () => true;
  w.fotgAI = true;
  w.onEvent = () => {};
  const t0 = w.addTeam(new S.Team(0, 'Rebel')),
    t1 = w.addTeam(new S.Team(1, 'Empire'));
  w.addPlayer(new S.Player(0, t0, { human: true, credits: 0, color: new THREE.Color(0x00aaff), name: 'Pilot' }));
  w.addPlayer(new S.Player(1, t1, { human: false, credits: 0, color: new THREE.Color(0xff4422), name: 'AI' }));
  w.starfighterMode = new StarfighterMode(w, kind);
  w.starfighterMode.init();
  return w;
}

const key = (model, color) => `${model?.name || '?'}|${color ? color.getHex() : -1}`;
const small = await loadMap((await (await fetch('api/find?q=' + encodeURIComponent('_SPACE_PLANET_.*KUAT.*\\.TED$'))).json())[0].split('\\').pop());
const large = await loadMap(dynamicName('large', 7));

for (const [kind, map] of [['flash_action', small], ['deep_strike', small], ['bf2_fleet_battle', large]]) {
  let planned = 0,
    made = 0,
    covered = 0,
    ships = 0,
    shipsReady = 0,
    hpNeed = 0,
    hpReady = 0;
  for (const seed of [3, 7, 11]) {
    const w = world(map, kind, seed),
      m = w.starfighterMode,
      pilot = w.players[0];
    const free = m.teamState.get(pilot.team.id).fleet.roster.find(r => !r.bp && db.type(r.key));
    assert.ok(m.spawnPlayerSquadron(pilot, free.key).queued, `${kind}: the pilot's pick waits for go-live`);
    const stock = new CraftStock(w);
    // (the hardpoints' models too, counted on their own below)
    stock.lookOpening(m);
    const withHp = new Map();
    for (const [model, byColor] of stock.open) for (const { color, n } of byColor.values()) withHp.set(key(model, color), (withHp.get(key(model, color)) || 0) + n);
    stock.hardpoints = false;
    stock.lookOpening(m);
    const plan = new Map();
    for (const [model, byColor] of stock.open) for (const { color, n } of byColor.values()) plan.set(key(model, color), (plan.get(key(model, color)) || 0) + n);
    // the craft the go-live step makes, by model and colour
    const need = new Map(),
      needShips = new Map(),
      spawn = w.spawn;
    w.spawn = function (...a) {
      const u = spawn.apply(this, a);
      for (const h of (u && !u.isSquad && u.player?.id >= 0 && u.hardpoints) || []) {
        const att = h.def?.str('Model_To_Attach'), md = att && getModelData(att);
        if (!md) continue;
        hpNeed++;
        const k = key(md, unitTeamColor(w.colorize !== false, u.type, u.player.factionName, u.player.color));
        if ((withHp.get(k) || 0) > 0) {
          hpReady++;
          withHp.set(k, withHp.get(k) - 1);
        }
      }
      if (u && !u.isSquad && !u.isFighter && u.player?.id >= 0) {
        const k = key(getModelData(u.type.str('Space_Model_Name')), unitTeamColor(w.colorize !== false, u.type, u.player.factionName, u.player.color));
        needShips.set(k, (needShips.get(k) || 0) + 1);
      }
      for (const f of u?.isSquad ? u.fighters : u?.isFighter ? [u] : []) {
        const model = getModelData(f.type.str('Space_Model_Name')),
          color = f.player && f.player.id >= 0 ? unitTeamColor(w.colorize !== false, f.type, f.player.factionName, f.player.color) : null;
        need.set(key(model, color), (need.get(key(model, color)) || 0) + 1);
      }
      return u;
    };
    m.beginLiveBattle();
    w.spawn = spawn;
    for (const [k, n] of need) {
      made += n;
      covered += Math.min(n, plan.get(k) || 0);
    }
    for (const [k, n] of needShips) {
      ships += n;
      shipsReady += Math.min(n, plan.get(k) || 0);
    }
    for (const n of plan.values()) planned += n;
    assert.ok(need.size > 0, `${kind}: go-live makes craft`);
  }
  console.log(`${kind}: go-live made ${made} craft over 3 battles, the plan had ${planned}, ${covered} of them ready (${((100 * covered) / made).toFixed(0)}%)`);
  if (ships) console.log(`${kind}: go-live made ${ships} ships, ${shipsReady} of them ready (${((100 * shipsReady) / ships).toFixed(0)}%); their hardpoints' models ${hpReady} of ${hpNeed} ready`);
  if (hpNeed) assert.ok(hpReady >= 0.9 * hpNeed, `${kind}: the plan covers the hardpoints' models (${hpReady}/${hpNeed})`);
  assert.ok(covered >= 0.85 * made, `${kind}: the plan covers most of the go-live craft (${covered}/${made})`);
  if (kind === 'bf2_fleet_battle') assert.ok(shipsReady >= 0.9 * ships, `${kind}: the plan covers the fleets' ships (${shipsReady}/${ships})`);
  // (what the plan has over goes to the waves that follow: every kind in it comes in sooner or later)
  assert.ok(planned <= 3 * (made + ships), `${kind}: the plan is not far larger than what go-live makes (${planned}/${made + ships})`);
}
console.log('test-sf-craftstock: ok');
