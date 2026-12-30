// Where a pilot's squadron comes in over a planet (public/js/game/sflandraid.js pilotLaunch, sffreeflight.js freeLaunch):
// somewhere else every time, both sides of a raid and in Free Flight, on ground that is free, out of the enemy guns' reach
// and heading into the battle; and how much room there is round it (sfland.js LAND.room, ceiling).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { openGame } from './megfs.mjs';
import { withMade } from './sf-made.mjs';
import { modDirs } from './sf-mods.mjs';

const GAME_DIR =
  process.env.SWR_GAME ||
  ['G:\\Program Files (x86)\\Steam\\steamapps\\common\\Star Wars Empire at War', '../Star Wars Empire at War'].find(p => fs.existsSync(p));
assert(GAME_DIR && fs.existsSync(GAME_DIR), 'EaW game install found (set SWR_GAME)');
// MOD: a workshop id, for a mod's own maps and guns
const MOD = process.env.MOD || '';
const archive = openGame(GAME_DIR, MOD ? modDirs(path.join(GAME_DIR, '../../workshop/content/32470'), MOD) : []);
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
globalThis.document ||= { addEventListener() {}, removeEventListener() {}, pointerLockElement: null };

const THREE = await import('../public/vendor/three/build/three.module.js');
const { db, loadGameData } = await import('../public/js/gamedata.js');
await loadGameData();
const { preloadModels } = await import('../public/js/model.js');
const S = await import('../public/js/game/sim.js');
const { seedSim } = await import('../public/js/game/simrandom.js');
const { StarfighterMode, rosterForFaction } = await import('../public/js/game/sfmode.js');
const { SF_SOURCES, sfFactionOffer, sfSource } = await import('../public/js/game/sffactions.js');
const { findRaidMaps } = await import('../public/js/game/sfmodes.js');
const { layRaid } = await import('../public/js/game/sflandraid.js');
const { LAND } = await import('../public/js/game/sfland.js');
const { BETA_MAPS, setBeta } = await import('../public/js/game/sfbetamaps.js');
const { execute } = await import('../public/js/game/commands.js');
const { playerZLeash } = await import('../public/js/game/sfflight.js');

const SIDES = Object.keys(SF_SOURCES[sfSource()].factions)
  .filter(f => sfFactionOffer(f).ok)
  .slice(0, 2);
const nothing = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : nothing), apply: () => undefined });
const names = new Set(),
  seen = new Set();
for (const f of SIDES) S.modelsForType(db.type(rosterForFaction(f)[0].key), null, names, seen);
await preloadModels([...names].filter(Boolean));

async function battle(mode, landMap, human, more = {}) {
  const setup = {
      starfighterMode: mode,
      teamFactions: SIDES,
      seed: 7,
      sfOptions: { attackerTeam: 0, variant: 'ground', dsWeather: 'none', factions: SIDES, landMap, ...more }
    },
    map = { objects: [], playMin: [-1, -1], playMax: [1, 1], file: 'x' };
  setBeta(setup);
  await layRaid(map, setup);
  S.resetEntityIds();
  seedSim(7);
  const w = new S.World({ scene: new THREE.Scene(), fx: nothing, audio: nothing, map });
  Object.assign(w, { modelOpts: { headless: true }, artReady: () => true, fotgAI: true, onEvent() {} });
  SIDES.forEach((f, i) =>
    w.addPlayer(new S.Player(i, w.addTeam(new S.Team(i, f)), { human: i === human, credits: 0, color: new THREE.Color(1), name: 'P' + i }))
  );
  w.starfighterMode = new StarfighterMode(w, mode, setup.sfOptions);
  w.starfighterMode.init();
  return { w, sf: w.starfighterMode, pilot: w.players[human] };
}

const far = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
// `n` ways in of `pilot`, one after another.
function ways(b, n) {
  const st = b.sf.teamState.get(b.pilot.team.id);
  return Array.from({ length: n }, () => b.sf.launchPoint(st, b.pilot));
}

const maps = (await findRaidMaps()).slice(0, +process.env.MAPS || 4);
let slow = 0,
  worst = Infinity;
const looked = [];
for (const [k, m] of [...maps.map(m => [m, {}]), ...(MOD ? [] : [[BETA_MAPS.ENDOR.file, { beta: 'ENDOR' }]])].entries()) {
  const [file, more] = m,
    free = !!more.beta || k % 2 === 0;
  for (const [mode, human] of [
    ...(more.beta
      ? []
      : [
          ['deep_strike', 0],
          ['deep_strike', 1]
        ]),
    ...(free ? [['free_flight', 0]] : [])
  ]) {
    const b = await battle(mode, file, human, more),
      land = b.w.sfLand,
      what = `${file} ${mode} side ${human}`,
      from = performance.now(),
      all = ways(b, 12);
    slow = Math.max(slow, (performance.now() - from) / 12);
    assert(
      b.w.max.x === land.halfX * (1 + LAND.room) && b.w.min.y === -land.halfY * (1 + LAND.room),
      `${what}: the battle has room past its ground`
    );
    assert.equal(playerZLeash()[1], land.ceiling + 50, `${what}: and up to its ceiling`);
    for (const [i, p] of all.entries()) {
      if (i) assert(far(p, all[i - 1]) > 600, `${what}: never where they came in the time before (${Math.round(far(p, all[i - 1]))})`);
      assert(p.z > land.surfaceAt(p.x, p.y) + 40 && p.z < land.ceiling, `${what}: over the ground, under the ceiling (${Math.round(p.z)})`);
      assert(Math.abs(p.x) <= land.halfX && Math.abs(p.y) <= land.halfY, `${what}: over the battle's own ground`);
      const c = Math.cos(p.heading),
        s = Math.sin(p.heading);
      assert(land.hit(p.x - c * 600, p.y - s * 600, p.z, p.x + c * 1500, p.y + s * 1500, p.z) < 0, `${what}: nothing in the way`);
      assert(-(p.x * c + p.y * s) > 0, `${what}: heading in`);
      for (const u of b.w.units)
        if (!u.dead && u.isStructure && u.player?.team !== b.pilot.team && u.attackRange > 0) {
          worst = Math.min(worst, far(u, p) - u.attackRange);
          assert(far(u, p) > u.attackRange, `${what}: out of its guns' reach`);
        }
    }
    const places = new Set(
      all.map(p =>
        mode === 'free_flight' ? Math.round(Math.atan2(p.y / land.halfY, p.x / land.halfX) / 0.63) : Math.round((p.y / land.halfY) * 4)
      )
    );
    assert(places.size >= 4, `${what}: from many places (${places.size})`);
    if (mode === 'deep_strike')
      assert(
        all.every(p => p.x === (human ? 1 : -1) * land.halfX),
        `${what}: over their own side's edge`
      );
    looked.push(places.size);
    // One flown: down on its own ground, alive, and not told it is leaving the battle.
    for (let i = 0; i < 400 && !b.sf.matchLive; i++) b.w.update(1 / 30);
    const why = execute(b.w, b.pilot, { c: 'sfSpawn', ship: rosterForFaction(SIDES[human])[0].key }).why;
    assert(!why, `${what}: ${why}`);
    for (let i = 0; i < 30 * 40; i++) {
      b.w.update(1 / 30);
      const sq = b.sf.playerState.get(b.pilot.id).squad,
        u = sq?.fighters?.[0] || sq;
      if (u && !u.hyper) {
        assert(!u.dead && !u.oobTimer, `${what}: flying`);
        if (b.w.time - u.hyperEnd > 2) break;
      }
      assert(i < 1190, `${what}: the way in ends`);
    }
  }
}
console.log(
  `ways in: ${looked.length} battles, ${Math.min(...looked)} to ${Math.max(...looked)} places in 12, nearest gun's reach ${Math.round(worst)} off, ${slow.toFixed(0)} ms each`
);
console.log(`sf land starts${MOD ? ` (${MOD})` : ''} ok`);
