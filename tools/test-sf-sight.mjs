// A fleet ship's gun holds fire while another ship's hull is in its way (sim.js sfSightBlocked). The ships far to one
// side of the line are passed over by where they were at the step's first look, SIGHT_SLACK wider: no ship bigger than
// a fighter moves that far within a step (flying, departing, breaking up, or the fastest frame of a hyperspace jump),
// so every answer is the one looking at every ship where it is gives. Fleet Battle, Flash Action and Deep Strike, with
// some ships made to jump out and some to break up part way.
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
const { loadGameData, db } = await import('../public/js/gamedata.js');
await loadGameData();
const { loadMap } = await import('../public/js/ted.js');
const { preloadModels } = await import('../public/js/model.js');
const S = await import('../public/js/game/sim.js');
const { seedSim } = await import('../public/js/game/simrandom.js');
const { StarfighterMode, FACTION_FLEETS } = await import('../public/js/game/starfightermode.js');
const { dynamicName } = await import('../public/js/game/dynamicmap.js');
const { sweepBox } = await import('../public/js/game/projflight.js');
const { SIGHT_SLACK, HYPER } = S;

const names = new Set(),
  seen = new Set();
for (const f of Object.values(FACTION_FLEETS))
  for (const key of [f.flagship, f.lightFrigate, f.heavyFrigate, f.escort, f.raider, f.convoy, ...f.aiFighters, ...f.aiBombers, ...f.roster.map(r => r.key)]) {
    const t = db.type(key);
    if (t) S.modelsForType(t, null, names, seen);
  }
await preloadModels([...names].filter(Boolean));

// (the fastest a jump moves a ship in one frame, and a step of the battle is one frame)
const STEP0 = 1 / 30;
let jumpFrame = 0;
for (let f = 0; f < HYPER.frames; f++) jumpFrame = Math.max(jumpFrame, HYPER.gone[f + 1] - HYPER.gone[f]);
assert.ok(jumpFrame * (S.LOGIC_FPS * STEP0) < SIGHT_SLACK / 2, `a hyperspace jump's fastest frame (${jumpFrame}) is well inside SIGHT_SLACK`);

const nothing = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : nothing), apply: () => undefined });
const STEP = 1 / 30;
function world(map, kind) {
  const w = new S.World({ scene: new THREE.Scene(), fx: nothing, audio: nothing, map });
  Object.assign(w, { modelOpts: { headless: true }, artReady: () => true, fotgAI: true, onEvent: () => {} });
  const t0 = w.addTeam(new S.Team(0, 'Rebel')),
    t1 = w.addTeam(new S.Team(1, 'Empire'));
  w.addPlayer(new S.Player(0, t0, { human: false, credits: 0, color: new THREE.Color(1), name: 'A' }));
  w.addPlayer(new S.Player(1, t1, { human: false, credits: 0, color: new THREE.Color(1), name: 'B' }));
  w.starfighterMode = new StarfighterMode(w, kind);
  w.starfighterMode.init();
  w.starfighterMode.beginLiveBattle();
  return w;
}

const mapsList = [...archive.index.keys()].filter(n => /\\MAPS\\[^\\]*\.TED$/.test(n));
const small = await loadMap(mapsList.find(n => /_SPACE_PLANET_/.test(n) && /KUAT/.test(n)).split('\\').pop());
const large = await loadMap(dynamicName('large', 7));

for (const [kind, map, seconds] of [
  ['bf2_fleet_battle', large, 70],
  ['flash_action', small, 50],
  ['deep_strike', small, 50]
]) {
  S.resetEntityIds();
  seedSim(11);
  const w = world(map, kind),
    M = w.starfighterMode;
  // what the gun's line is checked against, looking at every ship where it is (as sfSightBlocked did before)
  const everyShip = (u, T, x, y, z) => {
    if (!T || u.isFighter) return false;
    const ships = M.flightObstacles?.();
    if (!ships || !ships.length) return false;
    const tx = T.x,
      ty = T.y,
      tz = T.z || 0;
    const minX = Math.min(x, tx),
      maxX = Math.max(x, tx),
      minY = Math.min(y, ty),
      maxY = Math.max(y, ty);
    for (const o of ships) {
      if (o === u || o === T || o.dead || !o.hitA) continue;
      const reach = o.hitReach || Math.hypot(o.hitA, o.hitB);
      if (o.x + reach < minX || o.x - reach > maxX || o.y + reach < minY || o.y - reach > maxY) continue;
      const h = o.heading || 0,
        c = Math.cos(h),
        s = Math.sin(h);
      const bx = o.x + c * (o.hitF || 0) - s * (o.hitL || 0),
        by = o.y + s * (o.hitF || 0) + c * (o.hitL || 0);
      if (sweepBox(x, y, z, x + (tx - x) * 0.96, y + (ty - y) * 0.96, z + (tz - z) * 0.96, bx, by, o.z + (o.hitZ || 0), h, o.hitA, o.hitB, o.hitC || o.hitB) >= 0) return true;
    }
    return false;
  };
  const own = w.sfSightBlocked;
  let calls = 0,
    blocked = 0,
    moved = 0,
    movedBy = '';
  w.sfSightBlocked = function (u, T, x, y, z) {
    const r = own.call(this, u, T, x, y, z);
    calls++;
    if (r) blocked++;
    assert.equal(r, everyShip(u, T, x, y, z), `${kind}: the same answer as looking at every ship (${u.type.name} at ${T?.type?.name}, ${w.time.toFixed(2)} s)`);
    // how far each ship has gone since the step's first look
    const S0 = this._sight;
    if (S0 && S0.at === this.time)
      for (let i = 0; i < S0.list.length; i++) {
        const o = S0.list[i],
          d = Math.hypot(o.x - S0.p[i * 3], o.y - S0.p[i * 3 + 1]);
        if (d > moved) {
          moved = d;
          movedBy = `${o.type.name}${o.hyper ? ' (jumping)' : ''}${o.sfDoom ? ' (breaking up)' : ''}`;
        }
      }
    return r;
  };
  let departed = 0,
    doomed = 0;
  for (let t = 0; t < seconds; t += STEP) {
    // some ships jump out, and some break up, part way through
    if (Math.abs(t - seconds * 0.6) < STEP / 2 || Math.abs(t - seconds * 0.8) < STEP / 2) {
      const ships = w.units.filter(u => !u.dead && !u.hyper && !u.isFighter && !u.isSquad && u.hitA > 0 && u.player.id >= 0);
      for (const u of ships.slice(0, 3)) if (u.sfFlight) (u.sfFlight.departAt = w.time + 0.5), departed++;
      for (const u of ships.slice(-2)) if (M.bf2Doom && !u.sfDoom) M.bf2Doom(u), doomed++;
    }
    w.update(STEP);
  }
  console.log(`${kind}: ${calls} looks along a gun, ${blocked} blocked; furthest a ship went within a step ${moved.toFixed(1)} (${movedBy}); ${departed} made to jump out, ${doomed} to break up`);
  if (kind === 'bf2_fleet_battle') assert.ok(calls > 1000 && departed && doomed, `${kind}: fleet guns looked for a clear line, past ships jumping out and breaking up`);
  assert.ok(moved < SIGHT_SLACK / 2, `${kind}: no ship moved near SIGHT_SLACK within a step (${moved.toFixed(1)}, ${movedBy})`);
}
console.log('sf sight ok');

