// AI craft low over a land map (pilotai/decide.js hugGround, sfpilotadapter.js clearLow and takeCover): at every difficulty
// one follows a pilot down below the height craft keep to by themselves, and none hits anything on the way; a harder one
// flies closer to what is round it and thinks of cover more often.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { openGame } from './megfs.mjs';
import { withMade } from './sf-made.mjs';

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
withMade();

const THREE = await import('../public/vendor/three/build/three.module.js');
const { db, loadGameData } = await import('../public/js/gamedata.js');
await loadGameData();
const { preloadModels } = await import('../public/js/model.js');
const S = await import('../public/js/game/sim.js');
const { seedSim } = await import('../public/js/game/simrandom.js');
const { StarfighterMode, FACTION_FLEETS } = await import('../public/js/game/sfmode.js');
const { layRaid } = await import('../public/js/game/sflandraid.js');
const { DIFFICULTY } = await import('../public/js/game/sfdifficulty.js');

const LEVELS = ['easy', 'medium', 'hard', 'hardcore'],
  SIDES = ['Rebel', 'Empire'],
  nothing = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : nothing), apply: () => undefined });
LEVELS.forEach((k, i) => {
  const a = DIFFICULTY[k],
    b = DIFFICULTY[LEVELS[i - 1]];
  assert(a.lowClear > 15 && a.cover > 0 && a.cover <= 1, `${k} can fly low`);
  if (b) assert(a.lowClear < b.lowClear && a.cover > b.cover, `${k} is better at it than ${LEVELS[i - 1]}`);
});

const names = new Set(),
  seen = new Set();
for (const f of SIDES.map(s => FACTION_FLEETS[s] || {}))
  for (const key of [...(f.aiFighters || []), ...(f.aiBombers || []), ...(f.roster || []).map(r => r.key)]) {
    const t = db.type(key);
    if (t) S.modelsForType(t, null, names, seen);
  }
await preloadModels([...names].filter(Boolean));

// How far below the height craft keep to by themselves a pursuer came in one battle of `seed`.
async function follow(level, seed) {
  const map = { objects: [], playMin: [-1, -1], playMax: [1, 1], file: 'x' },
    opts = { attackerTeam: 0, variant: 'ground', landMap: 'KESSEL' };
  await layRaid(map, { starfighterMode: 'deep_strike', teamFactions: SIDES, seed, sfOptions: opts });
  S.resetEntityIds();
  seedSim(seed);
  const w = new S.World({ scene: new THREE.Scene(), fx: nothing, audio: nothing, map });
  Object.assign(w, { modelOpts: { headless: true }, artReady: () => true, fotgAI: true, onEvent: () => {} });
  SIDES.forEach((f, j) => w.addPlayer(new S.Player(j, w.addTeam(new S.Team(j, f)), { human: j === 0, difficulty: level, color: new THREE.Color(1), name: 'P' + j })));
  const sf = (w.starfighterMode = new StarfighterMode(w, 'deep_strike', opts));
  sf.init();
  await w.paths.deterministic();
  sf.beginLiveBattle();
  const L = w.sfLand,
    P = w.players[0],
    H = L.halfY * 0.8;
  // (the lowest-lying of some lines across the map)
  let line = null;
  for (let x = -L.halfX * 0.75; x <= L.halfX * 0.75; x += 40) {
    let up = 0;
    for (let y = -H; y <= H; y += 80) up += L.heightAt(x, y) - 0.3 * (L.heightAt(x - 300, y) + L.heightAt(x + 300, y)) + (L.things.near(x, y, L.surfaceAt(x, y) + 40, 20) ? 100 : 0);
    if (!line || up < line.up) line = { x, up };
  }
  const over = y => {
    let g = -Infinity;
    for (let d = -90; d <= 90; d += 30) g = Math.max(g, L.surfaceAt(line.x, y + d));
    return g + 45;
  };
  let me = null,
    it = null,
    y = 0,
    way = 1,
    deepest = 0,
    crashed = 0;
  const kill = w.kill.bind(w);
  w.kill = (u, ...r) => {
    if (u === me) return;
    if (u === it && u.lastHitTime === w.time && !u.hitFrom) crashed++;
    return kill(u, ...r);
  };
  for (let i = 0; i < 30 * 75; i++) {
    if (!me) {
      const q = w.squads.find(s => !s.dead && s.player === P && s.fighters.some(f => !f.dead && !f.hyper));
      if (!q && i % 30 === 0) sf.spawnPlayerSquadron(P, 'Rebel_X-Wing_Squadron');
      if (q) {
        me = q.fighters.find(f => !f.dead);
        q.direct = Object.assign(S.directState(), { battlefront: true, throttle: 1 });
        me.sfPiloted = true;
        w.setPossessed(P, me.id);
      }
    }
    if (it && !it.dead) it.fstate.partner = me;
    w.update(1 / 30);
    if (!me) continue;
    y += (way * 170) / 30;
    if (Math.abs(y) > H) {
      y = H * way;
      way = -way;
    }
    Object.assign(me, { x: line.x, y, z: over(y), heading: (way * Math.PI) / 2, pitch: 0, roll: 0, speed: 170, dead: false, health: me.maxHealth, spawnProtectUntil: 0 });
    if (i % 450 === 0) {
      it = w.units.find(u => u.isFighter && !u.dead && !u.hyper && u.player.team !== P.team && u.fstate && u !== it) || null;
      if (it) Object.assign(it, { x: me.x, y: y - way * 400, z: over(y - way * 400) + 25, heading: me.heading, pitch: 0, roll: 0, speed: 170, health: it.maxHealth });
    } else if (it && !it.dead && i % 450 > 90) deepest = Math.min(deepest, it.z - L.floorAt(it.x, it.y));
  }
  assert(me, 'a pilot flew');
  assert.equal(crashed, 0, `${level}: no pursuer hits the ground`);
  return Math.round(-deepest);
}
// (which craft follows, and over what ground, is the seed's: one battle alone can have none that needs to go low)
for (const level of LEVELS) {
  const below = [];
  for (const seed of [7, 8, 9]) {
    below.push(await follow(level, seed));
    if (below.at(-1) > 40) break;
  }
  assert(below.at(-1) > 40, `${level}: it follows down low (${below} below the height it keeps to by itself)`);
  console.log(`  ${level}: ${below} below`);
}
console.log('sf ai low: ok');
process.exit(0);
