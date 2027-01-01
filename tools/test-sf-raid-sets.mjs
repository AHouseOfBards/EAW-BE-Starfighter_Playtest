// What a raid's first phase is about (public/js/game/sflandsets.js): one kind a battle, the same on every page, as the host
// asks or by the battle's seed; four of it on level ground, well apart, solid, with the hull of guns; small guns round each
// where the base has no large ones; its own words everywhere; and each lies broken once it is destroyed. For every side of
// the base game or of the mod MOD (a Workshop ID).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { openGame } from './megfs.mjs';
import { installMegFetch } from './megfetch.mjs';
import { modDirs } from './sf-mods.mjs';

const GAME_DIR =
  process.env.SWR_GAME ||
  ['G:\\Program Files (x86)\\Steam\\steamapps\\common\\Star Wars Empire at War', '../Star Wars Empire at War'].find(p => fs.existsSync(p));
assert(GAME_DIR && fs.existsSync(GAME_DIR), 'EaW game install found (set SWR_GAME)');
const MOD = process.env.MOD || '';
installMegFetch(openGame(GAME_DIR, MOD ? modDirs(path.join(GAME_DIR, '..', '..', 'workshop', 'content', '32470'), MOD) : []));

const THREE = await import('../public/vendor/three/build/three.module.js');
const { loadGameData } = await import('../public/js/gamedata.js');
await loadGameData();
const S = await import('../public/js/game/sim.js');
const { seedSim } = await import('../public/js/game/simrandom.js');
const { getModelData } = await import('../public/js/model.js');
const { StarfighterMode } = await import('../public/js/game/sfmode.js');
const { SF_SOURCES, sfFactionOffer, sfSource } = await import('../public/js/game/sffactions.js');
const { findRaidMaps } = await import('../public/js/game/sfmodes.js');
const { displayName } = await import('../public/js/game/sfnotices.js');
const { RAID, groundStage, layRaid, tendBase } = await import('../public/js/game/sflandraid.js');
const { SETS, gunsAt, pickSet, setsOf } = await import('../public/js/game/sflandsets.js');
const { lossText } = await import('../public/js/game/sfraidnews.js');
const { sfBriefing } = await import('../public/js/game/sfbriefing.js');
const { sfOptionsIn, sfSetupOptions } = await import('../public/js/game/sfoptions.js');
const { landSolidOf } = await import('../public/js/game/collmesh.js');
const { fitOf, footOf } = await import('../public/js/game/sflandseat.js');

const sides = Object.keys(SF_SOURCES[sfSource()].factions).filter(f => sfFactionOffer(f).ok),
  MAPS = await findRaidMaps(),
  nothing = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : nothing), apply: () => undefined });

async function lay(file, def, raidSet, seed = 7) {
  const map = { objects: [], playMin: [-1, -1], playMax: [1, 1], file: 'x' },
    foe = sides.find(f => f !== def) || def,
    setup = {
      starfighterMode: 'deep_strike',
      teamFactions: [foe, def],
      players: [],
      seed,
      sfOptions: { attackerTeam: 0, variant: 'ground', landMap: file, ...(raidSet ? { raidSet } : {}) }
    };
  await layRaid(map, setup);
  return { map, setup, land: map.sfLand };
}

// The choice: every kind a side can have comes up about as often as the others, and what the host asks for is what it is.
for (const f of sides) {
  const all = setsOf(f),
    n = {};
  assert.equal(all[0], 'guns', `${f}: guns always`);
  for (let s = 0; s < 4000; s++) n[pickSet('', f, s * 7919)] = (n[pickSet('', f, s * 7919)] || 0) + 1;
  for (const k of all) assert.ok(Math.abs(n[k] / 4000 - 1 / all.length) < 0.06, `${f}: ${k} in ${n[k]} of 4000`);
  for (const k of Object.keys(SETS)) assert.equal(pickSet(k, f, 1), all.includes(k) ? k : 'guns');
}
assert.equal(
  sfSetupOptions({ ...sfOptionsIn({ dsSet: 'fuel' }), dsVariant: 'ground' }, 'deep_strike').raidSet,
  'fuel',
  'the settings ask for it'
);
assert.ok(!('raidSet' in sfSetupOptions(sfOptionsIn({}), 'deep_strike')), 'or leave it open');

let laid = 0;
for (const [i, def] of sides.entries())
  for (const set of setsOf(def)) {
    const file = MAPS[(i * 3 + laid) % MAPS.length],
      what = `${file}, ${def}, ${set}`,
      { map, setup, land } = await lay(file, def, set),
      { land: same } = await lay(file, def, set),
      four = land.standing.filter(s => s.stage === 1),
      small = land.standing.filter(s => s.stage === 4),
      at = l => l.standing.map(s => [s.stage, s.type.name, s.x, s.y, s.z]);
    laid++;
    assert.deepEqual(at(land), at(same), `${what}: the same on every page`);
    assert.equal(land.first, set);
    assert.equal(four.length, 4, `${what}: four of them`);
    assert.equal(gunsAt(land, 1), set === 'guns');
    if (set !== 'guns') {
      const S0 = SETS[set],
        S1 = RAID.stages[4];
      assert.equal(four[0].type.str('Space_Model_Name').toUpperCase(), S0.model, `${what}: that thing`);
      assert.ok(!four[0].type.str('Projectile_Types'), `${what}: with no guns of its own`);
      if (small.length) assert.equal(small.length, 3 * S1.each + 4 * S1.first, `${what}: small guns round each`);
    }
    land.standing.forEach((a, k) => {
      for (const b of land.standing.slice(0, k))
        assert.ok(
          Math.hypot(a.x - b.x, a.y - b.y) > (a.stage === 4 ? 150 : RAID.apart * 0.75),
          `${what}: ${a.type.name} and ${b.type.name} are apart`
        );
      assert.ok(Math.min(land.halfX - Math.abs(a.x), land.halfY - Math.abs(a.y)) > 500, `${what}: off the edges`);
    });
    for (const s of four) {
      const shape = landSolidOf(getModelData(s.type.str('Space_Model_Name'))),
        k = s.type.num('Scale_Factor', 1),
        c = Math.cos(s.heading) * k,
        n = Math.sin(s.heading) * k,
        { gap, sunk } = fitOf(land, shape, [-n, c, 0, 0, -c, -n, 0, 0, 0, 0, k, 0, s.x, s.y, s.z, 1]),
        [x0, y0, z0, x1, y1, z1] = shape.box.map(v => v * k);
      if (set !== 'guns')
        assert.ok(
          gap < footOf(shape).flat * k + 2.5 && sunk < 12,
          `${what}: it stands on the ground (${gap.toFixed(1)} over, ${sunk.toFixed(1)} under)`
        );
      if (set !== 'guns')
        assert.ok(
          Math.max(x1 - x0, y1 - y0, z1 - z0) >= RAID.stages[1].wide * 0.95 && Math.max(x1 - x0, y1 - y0, z1 - z0) < 170,
          `${what}: and is ${[x1 - x0, y1 - y0, z1 - z0].map(Math.round)} large`
        );
    }
    // and what the screen calls one of them, never by its type's name
    for (const s of four) assert.ok(!/SF |_/.test(displayName(s.type)) && (set === 'guns' || displayName(s.type) === SETS[set].mark), `${what}: ${displayName(s.type)}`);
    // its words
    const T = groundStage(land, 1);
    assert.ok(T.atk.goal.includes(SETS[set].news[1]) && T.def.goal.includes(SETS[set].news[1]));
    assert.ok(groundStage(land, 2).atk.sub === SETS[set].down[0] && groundStage(land, 3).atk.goal === 'DESTROY THE COMMAND CENTER');
    let told = false;
    for (let k = 0; k < 6; k++) told ||= sfBriefing(setup, '', 'Somewhere', () => k / 6).text.includes(SETS[set].label.toLowerCase());
    assert.ok(told, `${what}: the briefing names it`);

    // a battle over it
    S.resetEntityIds();
    seedSim(11);
    const w = new S.World({ scene: new THREE.Scene(), fx: nothing, audio: nothing, map });
    Object.assign(w, { modelOpts: { headless: true }, artReady: () => true, fotgAI: true, onEvent() {} });
    setup.teamFactions.forEach((f, t) =>
      w.addPlayer(new S.Player(t, w.addTeam(new S.Team(t, f)), { human: false, credits: 0, color: new THREE.Color(1), name: 'P' + t }))
    );
    const mode = (w.starfighterMode = new StarfighterMode(w, 'deep_strike', { ...setup.sfOptions }));
    mode.init();
    mode.beginLiveBattle();
    const base = [...mode.teamState.values()].find(s => s.ground),
      units = base.ground[1];
    assert.equal(units.length, 4);
    assert.equal(units[0].maxHealth / base.ground[2][0].maxHealth, RAID.stages[1].hull / RAID.stages[2].hull, `${what}: with a gun's hull`);
    assert.equal(mode.groundMarks(true)[0].label, SETS[set].mark);
    assert.equal(lossText([units[0]], units.slice(1)).atkTitle, 'WE DESTROYED ' + SETS[set].news[0]);
    for (let k = 0; k < 30; k++) w.update(1 / 30), tendBase(w);
    if (set !== 'guns') {
      assert.ok(!units.some(u => u.sfGunAt), `${what}: and none of them shoots`);
      const s = land.standing.find(o => o.unit === units[0]);
      units[0].health = 0;
      units[0].dead = true;
      tendBase(w);
      assert.ok(s.gone && s.wreck, `${what}: a destroyed one lies there broken`);
    }
  }
console.log(`${sides.length} sides, ${laid} bases\nraid sets ok`);
