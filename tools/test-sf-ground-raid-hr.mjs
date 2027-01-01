// Deep Strike's Ground Base in Humanity's Retaliation, whose bases are made of what the mod has (OWN in
// public/js/game/sflandbase.js), on its own land maps: every part of both sides' bases is there and moves as it should,
// stands on the ground, and is the same for everyone; its guns fire each side's own shots along their barrels; and what
// has no wreck of its own leaves one. Skipped without the mod.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { openGame } from './megfs.mjs';
import { installMegFetch } from './megfetch.mjs';

const GAME_DIR =
    process.env.SWR_GAME ||
    ['G:\\Program Files (x86)\\Steam\\steamapps\\common\\Star Wars Empire at War', '../Star Wars Empire at War'].find(p => fs.existsSync(p)),
  MOD = path.join(process.env.SWR_WORKSHOP || path.join(GAME_DIR || '.', '..', '..', 'workshop', 'content', '32470'), '1886416517');
if (!GAME_DIR || !fs.existsSync(MOD)) {
  console.log("skipped: no Humanity's Retaliation here");
  process.exit(0);
}
installMegFetch(openGame(GAME_DIR, [MOD]));

const THREE = await import('../public/vendor/three/build/three.module.js');
const { db, loadGameData } = await import('../public/js/gamedata.js');
await loadGameData();
const { preloadModels, getModelData } = await import('../public/js/model.js');
const S = await import('../public/js/game/sim.js');
const { seedSim } = await import('../public/js/game/simrandom.js');
const { mapTitle, skirmishMaps } = await import('../public/js/ted.js');
const { sfBriefing } = await import('../public/js/game/sfbriefing.js');
const { StarfighterMode, FACTION_FLEETS } = await import('../public/js/game/sfmode.js');
const { findRaidMaps } = await import('../public/js/game/sfmodes.js');
const { OWN_MAPS, LAND_MAPS, LAND_NAMES, landMapFor } = await import('../public/js/game/sfland.js');
const { landSolidOf } = await import('../public/js/game/collmesh.js');
const { fitOf, footOf } = await import('../public/js/game/sflandseat.js');
const { RAID, layRaid, tendBase } = await import('../public/js/game/sflandraid.js');
const { ownBase } = await import('../public/js/game/sflandbase.js');
const { GUN, tipOf } = await import('../public/js/game/sflandguns.js');

// (a city other games have, on the list for all, is none of its places)
LAND_MAPS.push('_LAND_PLANET_MUUNILINST_01.TED');
const STEP = 1 / 30,
  MAPS = await findRaidMaps(),
  nothing = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : nothing), apply: () => undefined });
assert.deepEqual([...MAPS].sort(), [...OWN_MAPS[1886416517]].sort(), 'its raids are on its own maps, and no others');

async function lay(file, sides, seed = 7) {
  const map = { objects: [], playMin: [-1, -1], playMax: [1, 1], file: 'x' },
    setup = {
      starfighterMode: 'deep_strike',
      teamFactions: sides,
      seed,
      sfOptions: { attackerTeam: 0, variant: 'ground', landMap: file, raidSet: 'guns' }
    };
  await layRaid(map, setup);
  return { map, setup, land: map.sfLand };
}

for (let seed = 0; seed < 40; seed++)
  for (const mapFile of ['_LAND_PLANET_MUUNILINST_01.TED', '_MP_LAND_GEONOSIS.TED', '_MP_SPACE_CORUSCANT.TED'])
    assert.ok(MAPS.includes(landMapFor({ seed, mapFile, sfOptions: {} }, { planet: 'Muunilinst' }, MAPS)), 'whatever its battle map is');
// (each under its planet's name wherever it is named, also once the game's lists are read again)
await skirmishMaps();
for (const m of MAPS) {
  const name = { '_MP_LAND_AIRBASE.TED': 'Reach', 'MP_LAND_TSAVO_HIGHWAY.TED': 'Earth', 'GC_FAR_ISLE_LAND.TED': 'Far Isle' }[m],
    { map, setup } = await lay(m, ['Rebel', 'Empire']),
    planet = db.t(db.type(map.planet)?.str('Text_ID')),
    { title, text } = sfBriefing(setup, planet, db.t(map.textId));
  assert.equal(LAND_NAMES[m], name);
  assert.deepEqual([mapTitle(m), planet, db.t(map.textId)], [name, name, name], `${m}: on lists and cards, by its planet, and by its own text`);
  assert.ok(title.endsWith('Ground Base on ' + name) && text.includes('on ' + name), `${m}: ${title}: ${text}`);
}

for (const file of MAPS)
  for (const sides of [['Rebel', 'Empire'], ['Empire', 'Rebel']]) {
    const { land } = await lay(file, sides),
      { land: same } = await lay(file, sides),
      at = l => [l.standing.map(s => [s.type.name, s.x, s.y, s.z]), l.base.map(b => [b.type.name, b.x, b.y, b.z])],
      own = ownBase(sides[1]),
      where = `${file}, ${sides[1]}'s`,
      D = land.dome;
    assert.ok(own, 'both sides have a base of their own');
    assert.deepEqual(at(land), at(same), `${where}: every page puts the base in the same place`);
    assert.equal(land.standing.length, 7 + 9, `${where}: all of its targets, and its small guns`);
    assert.deepEqual(land.base.map(b => b.type.name), own.parts[3].map(n => db.type(n).name), `${where}: and all that stands about them`);
    // (its own sky, for a map that has none)
    assert.equal(land.source.environment.landSkies.length, 1, `${where}: a sky`);
    assert.ok(Math.max(...land.source.environment.fog.color) > 0.4 && land.source.terrain.layers.every(l => !l.texture || Math.max(...l.diffuse) > 0.05), `${where}: nothing black`);
    land.standing.forEach((a, i) => {
      if (a.stage < 4) for (const b of land.standing.slice(0, i)) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > RAID.apart * 0.8, `${where}: its targets are apart`);
      if (a.stage < 3) assert.ok(Math.hypot(a.x - D.x, a.y - D.y) > D.r + 300, `${where}: and outside the shield`);
      if (land.water !== null) assert.ok(land.heightAt(a.x, a.y) > land.water + 2, `${where}: and dry`);
    });
    for (const b of land.base) {
      assert.ok(Math.hypot(b.x - D.x, b.y - D.y) > D.r + 60, `${where}: no other building stands in the shield`);
      if (land.water !== null) assert.ok(land.heightAt(b.x, b.y) > land.water + 2, `${where}: nor in water`);
    }
    // sandbags and crates stand round what is built, not in it
    const stores = new Set(land.stores.map(o => o.x + ' ' + o.y));
    assert.ok(stores.size > 3, `${where}: stores about the base`);
    for (const o of land.stores) for (const f of land.footings) assert.ok(Math.abs((o.x - f.x) * f.c + (o.y - f.y) * f.s) > f.hu || Math.abs((o.y - f.y) * f.c - (o.x - f.x) * f.s) > f.hv, `${where}: ${o.type.name} stands in what is built`);
    const parts = new Set(land.base.map(b => b.x + ' ' + b.y));
    for (const t of land.things.list) {
      if (!t.shape || !footOf(t.shape).at.length) continue;
      const { gap } = fitOf(land, t.shape, t.m, land.water !== null && t.wide < 150 ? land.water - 2 : -Infinity);
      // (as its model has it on a floor: a Pelican's nose is over its gear)
      const own = parts.has(t.x + ' ' + t.y) ? footOf(t.shape).at.reduce((m, z, i) => (i % 3 === 2 ? Math.max(m, z * t.scale) : m), 0) : 0;
      assert.ok(gap < (own ? own + 1 : 1), `${where}: ${t.type.name} hangs ${gap.toFixed(1)} over the ground at ${t.x | 0}, ${t.y | 0}`);
      // (nothing grows into a building)
      if (!parts.has(t.x + ' ' + t.y) && !stores.has(t.x + ' ' + t.y)) for (const s of land.standing) assert.ok(Math.hypot(t.x - s.x, t.y - s.y) > RAID.stages[s.stage].level, `${where}: ${t.type.name} stands in ${s.type.name}`);
    }
    for (const s of land.standing) {
      const k = s.type.num('Scale_Factor', 1),
        shape = landSolidOf(getModelData(s.type.str('Space_Model_Name')));
      assert.ok(shape, `${where}: ${s.type.name} is solid`);
      const c = Math.cos(s.heading) * k,
        n = Math.sin(s.heading) * k,
        lift = footOf(shape).at.reduce((m, z, i) => (i % 3 === 2 ? Math.max(m, z * k) : m), 0),
        { gap } = fitOf(land, shape, [-n, c, 0, 0, -c, -n, 0, 0, 0, 0, k, 0, s.x, s.y, s.z, 1]);
      assert.ok(gap < lift + 1.5, `${where}: ${s.type.name} hangs ${gap.toFixed(1)} over the ground`);
    }
  }

// ---- a battle of each side against the other's base

const names = new Set(),
  seen = new Set();
for (const k of ['REBEL', 'EMPIRE']) {
  const f = FACTION_FLEETS[k];
  for (const key of [...f.aiFighters, ...f.aiBombers, ...f.roster.map(r => r.key)]) if (db.type(key)) S.modelsForType(db.type(key), null, names, seen);
}
await preloadModels([...names].filter(Boolean));

for (const sides of [['Rebel', 'Empire'], ['Empire', 'Rebel']]) {
  const { map, setup, land } = await lay('MP_LAND_TSAVO_HIGHWAY.TED', sides);
  S.resetEntityIds();
  seedSim(11);
  const w = new S.World({ scene: new THREE.Scene(), fx: nothing, audio: nothing, map });
  Object.assign(w, { modelOpts: { headless: true }, artReady: () => true, fotgAI: true, onEvent() {} });
  sides.forEach((f, i) => w.addPlayer(new S.Player(i, w.addTeam(new S.Team(i, f)), { human: false, credits: 0, color: new THREE.Color(1), name: 'P' + i })));
  const mode = (w.starfighterMode = new StarfighterMode(w, 'deep_strike', { ...setup.sfOptions }));
  mode.init();
  mode.beginLiveBattle();
  assert.equal(mode.tickets, 42, 'the attackers have the pool set for a ground base, whichever side they are');
  const { launch } = w,
    tip = { x: 0, y: 0, z: 0 },
    own = ownBase(sides[1]);
  let shots = 0;
  w.launch = function (proj, u, t, hp, x, y, z, ...rest) {
    const n = w.projectiles.length,
      ok = launch.call(this, proj, u, t, hp, x, y, z, ...rest),
      G = u.gunPose;
    if (u.sfGround !== 1 || w.projectiles.length === n) return ok;
    shots++;
    assert.equal((proj.name || proj).toUpperCase(), own.shot.toUpperCase(), 'a gun fires what its side does');
    const p = w.projectiles.at(-1),
      yaw = u.heading + G.yaw,
      along = (p.vx * Math.cos(yaw) * Math.cos(G.pitch) + p.vy * Math.sin(yaw) * Math.cos(G.pitch) + p.vz * Math.sin(G.pitch)) / Math.hypot(p.vx, p.vy, p.vz);
    assert.ok(along > Math.cos(GUN.cross + 0.01), 'along its barrels');
    assert.ok(G.parts.tips.some((_, k) => (tipOf(u, G, G.yaw, G.pitch, k, tip), Math.hypot(tip.x - x, tip.y - y, tip.z - z) < 0.01)), 'from their tips');
    return ok;
  };
  while (w.time < 150 && shots < 40) w.update(STEP);
  w.launch = launch;
  assert.ok(shots >= 15, `the ${sides[1]}'s guns fired (${shots})`);
  // its small guns turn about the upright, however their model's bones lie
  for (const { unit } of land.standing.filter(s => s.stage === 4)) {
    const [t] = unit.turrets,
      v = t.turn || { x: 0, y: 0, z: 1 };
    t.inst.root.updateWorldMatrix(true, true);
    const e = t.bone.matrixWorld.elements,
      r = t.inst.root.matrixWorld.elements,
      a = [0, 1, 2].map(k => e[k] * v.x + e[4 + k] * v.y + e[8 + k] * v.z),
      dot = (a[0] * r[8] + a[1] * r[9] + a[2] * r[10]) / Math.hypot(...a) / Math.hypot(r[8], r[9], r[10]);
    assert.ok(dot > 0.99, `${unit.type.name} turns about ${dot.toFixed(2)} of the upright`);
  }
  // each building it loses lies where it stood, solid
  const st = [...mode.teamState.values()].find(s => s.ground);
  for (const stage of [2, 3]) {
    const before = land.things.solid.length;
    for (const u of [...st.ground[stage]]) {
      u.invulnerable = false;
      // (plasma does energy damage as well: it goes to the hull, not to some power of the building's)
      const hull = u.health;
      w.applyDamage(u, 10, { damageType: 'Damage_Default', proj: db.type('Proj_Covie_Fighter_Plasma_Cannon') });
      assert.ok(u.health < hull, `plasma hurts ${u.type.name}`);
      w.kill(u, null);
    }
    tendBase(w);
    assert.equal(land.things.solid.length - before, land.standing.filter(s => s.stage === stage).length, 'a wreck for each');
    for (const s of land.standing.filter(s => s.stage === stage)) assert.ok(s.wreck?.length === 16 && land.things.near(s.x, s.y, s.z + 10, 20), 'that craft hit');
  }
}
console.log('ground raid in HR ok');
process.exit(0);
