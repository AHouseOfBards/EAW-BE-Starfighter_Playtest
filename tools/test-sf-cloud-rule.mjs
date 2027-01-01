// Clouds are a setting of the match, picked by the host (setup.sfOptions.noClouds): on, they hide what flies in them and
// slow locks and missiles (public/js/game/sfcloudrule.js); off, there are none to be seen and none of it. The same for
// someone alone, the host and everyone who joins, whatever their own page is set to.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { openGame } from './megfs.mjs';
import { installMegFetch } from './megfetch.mjs';

const GAME_DIR = [process.env.SWR_GAME, 'G:\\Program Files (x86)\\Steam\\steamapps\\common\\Star Wars Empire at War', '../Star Wars Empire at War'].find(p => p && fs.existsSync(p));
assert(GAME_DIR, 'EaW game install found (set SWR_GAME)');
installMegFetch(openGame(GAME_DIR, []));

const { HIDDEN, KINDS, WORD, cloudHides, cloudLabel, cloudLine, cloudWord, cloudiness, lockTimes, lookOf, narrowed, readyClouds } = await import('../public/js/game/sfcloudrule.js');
const { SEEK, seekPoint } = await import('../public/js/game/sfordnance.js');
const { sfOptionGroups, sfOptionsIn, sfSetupOptions } = await import('../public/js/game/sfoptions.js');
const { buildNextSetup } = await import('../public/js/game/sfscoreboard.js');
const { SF_PREFS } = await import('../public/js/game/sfprefs.js');

// ---- where there is cloud, in each weather
const landOf = (kind, more = {}) => ({ lo: -100, hi: 300, halfX: 5600, halfY: 3900, seed: 7, windTo: 1, source: { terrainType: 'Forest' }, weather: kind ? { kind } : null, ...more }),
  lands = Object.fromEntries(['', 'rain', 'snow', 'sand'].map(k => [k, landOf(k)])),
  worldOf = (kind, time = 40, sfAhead = 0) => ({ time, sfAhead, sfLand: lands[kind] }),
  spots = Array.from({ length: 1500 }, (_, i) => ({ x: ((i * 733) % 10000) - 5000, y: ((i * 1291) % 7600) - 3800, z: ((i * 37) % 1900) + 100 }));
for (const land of Object.values(lands)) readyClouds(land);
for (const kind of Object.keys(lands)) {
  const name = kind || 'fair',
    W = worldOf(kind),
    K = KINDS[name],
    foot = lookOf(lands[kind]).floor + K.foot[0],
    ends = spots.map((a, i) => [a, { x: a.x + 700 * Math.cos(i), y: a.y + 700 * Math.sin(i), z: a.z + 50 }]),
    all = ends.map(([a, b]) => cloudHides(W, a, b));
  assert.ok(all.every(v => v >= 0 && v <= 1), name);
  assert.ok(all.some(v => v > 0.9) && all.some(v => v === 0) && all.filter(v => v > 0.1 && v < 0.9).length > 15, `${name}: thick, thin and none`);
  assert.equal(cloudHides(W, { x: -500, y: 0, z: foot - 5 }, { x: 500, y: 0, z: foot - 5 }), 0, `${name}: none under its foot`);
  // (a joined page's own clock is behind the host's by what it knows)
  const joined = worldOf(kind, 33, 7);
  assert.deepEqual(ends.map(([a, b]) => cloudHides(joined, a, b)), all, `${name}: a joined page has the same`);
  ends.forEach(([a, b], i) => assert.ok(Math.abs(cloudHides(W, b, a) - all[i]) < 1e-9, `${name}: as much from either side`));
  console.log(`ok: ${name}: some of a craft 700 off is hidden for ${all.filter(v => v > 0.1).length} of ${all.length} places, nearly all for ${all.filter(v => v > 0.9).length}`);
}

// ---- the city's row asks for its clouds to hang higher: they do on most days, sink on the cloudiest, and hang as ever over other land
{
  const { MADE } = await import('../public/js/game/sflandmade.js'),
    row = MADE['SF_CO_CORUSCANT.TED'],
    full = row.clouds.fair,
    liftOf = (seed, opts = row) => lookOf({ ...lands[''], weather: null, seed, opts }).floor - lookOf({ ...lands[''], weather: null, seed }).floor,
    // (battles by how cloudy they are: 0.02 and 0.33 clear, 0.56 a normal one, 0.87 and 0.99 very cloudy)
    days = [34, 7, 9, 37, 55].map(seed => ({ seed, cloudy: cloudiness(seed), lift: liftOf(seed) }));
  assert.ok(full > 0);
  for (const { seed, cloudy, lift } of days.slice(0, 3)) assert.equal(lift, full, `all of it in battle ${seed}, cloudy ${cloudy.toFixed(2)}`);
  assert.ok(Math.abs(days[3].cloudy - 0.87) < 0.01 && days[3].lift > 0.35 * full && days[3].lift < 0.75 * full, `a part of it on a very cloudy day: ${days[3].lift}`);
  assert.ok(days[4].cloudy > 0.99 && days[4].lift >= 0 && days[4].lift < 0.02 * full, `next to none on the cloudiest: ${days[4].lift}`);
  // never more of it on a cloudier day, and no step on the way
  const all = Array.from({ length: 2000 }, (_, seed) => [cloudiness(seed), liftOf(seed)]).sort((a, b) => a[0] - b[0]);
  for (let i = 1; i < all.length; i++) assert.ok(all[i][1] <= all[i - 1][1] && all[i - 1][1] - all[i][1] < 0.01 * full, `smooth at ${all[i][0]}`);
  // a cloud's span goes with its floor
  for (const { seed, lift } of days) assert.ok(Math.abs(lookOf({ ...lands[''], seed, opts: row }).own[0] - lookOf({ ...lands[''], seed }).own[0] - lift) < 1e-9);
  for (const [file, M] of Object.entries(MADE)) {
    if (M === row) continue;
    assert.ok(!M.clouds, `${file} asks for none`);
    for (const { seed } of days) assert.equal(liftOf(seed, M), 0, `${file} has none`);
  }
  console.log(`ok: fair clouds over the city hang ${days.map(d => `${Math.round(d.lift)} higher at ${d.cloudy.toFixed(2)}`).join(', ')}, and no higher over other land`);
}

// ---- what it does
const F = worldOf(''),
  within = spots.find(p => p.z > 600 && cloudHides(F, p, { ...p, x: p.x + 600 }) > 0.98);
assert.ok(within, 'a place in the thick of it');
assert.equal(lockTimes({ time: 1 }, spots[0], spots[1]), 1, 'nothing in space');
assert.ok(Math.abs(lockTimes(F, within, { ...within, x: within.x + 600 }) - HIDDEN.lock) < 0.05, 'a lock through the thick of it');
assert.equal(narrowed(SEEK.cone, HIDDEN.seek, 0), SEEK.cone);
// a torpedo after a craft 45 degrees off its nose: it keeps it in clear air, and loses it in the cloud
const chase = world => {
  const t = { ...within, x: within.x + 420, y: within.y + 420, heading: 0, world, isFighter: true },
    p = { ...within, vx: 500, vy: 0, vz: 0, speed: 500, seek: { dx: 1, dy: 0, dz: 0, speed: 0 } };
  return seekPoint(p, t, 1 / 30, {});
};
assert.equal(chase({ time: 40 }), true);
assert.equal(chase({ time: 40, sfLand: landOf('', { noClouds: true }) }), true, 'a match without clouds');
assert.equal(chase(F), cloudHides(F, within, { x: within.x + 420, y: within.y + 420, z: within.z }) < 0.43, 'through cloud by how thick it is');
const none = landOf('', { noClouds: true });
readyClouds(none);
assert.ok(!none.clouds && cloudHides({ time: 40, sfLand: none }, within, { ...within, x: within.x + 600 }) === 0, 'off: nothing is hidden');
console.log('ok: clouds slow a lock and narrow what a torpedo sees, and nothing else does');

// ---- the word at the lock ring
const through = (world, a) => lockTimes(world, a, { ...a, x: a.x + 600 });
assert.equal(cloudWord(false, through(F, within), false, false), true, 'in cloud');
assert.equal(cloudWord(false, lockTimes({ time: 1 }, spots[0], spots[1]), false, false), false, 'clear air');
assert.equal(cloudWord(false, through({ time: 40, sfLand: none }, within), false, false), false, 'clouds off');
assert.equal(cloudWord(true, through(F, within), true, false), false, 'cover wins');
assert.equal(cloudWord(true, through(F, within), false, true), false, 'gone once locked');
// a lock that sits at the edge: the word comes once and stays
let was = false,
  turns = 0;
for (let i = 0; i < 600; i++) {
  const now = cloudWord(was, WORD.shown + 0.06 * Math.sin(i), false, false);
  if (now !== was) turns++;
  was = now;
}
assert.ok(turns === 1 && was, 'no flicker');
assert.equal(cloudWord(true, WORD.gone - 0.001, false, false), false, 'gone below half');
console.log('ok: CLOUD at the lock ring only while cloud slows a lock, and steady');

// ---- the host's choice
const st = sfOptionsIn({}),
  group = sfOptionGroups('deep_strike', { multiplayer: true }).find(g => g.title === 'Ground Base clouds');
st.dsVariant = 'ground';
assert.ok(!('noClouds' in sfSetupOptions(st, 'deep_strike')), 'on unless picked');
if (group) group.ticks.find(t => t.label === 'Off').pick(st);
else st.dsNoClouds = true;
assert.equal(sfSetupOptions(st, 'deep_strike').noClouds, true);
assert.equal(sfOptionsIn(JSON.parse(JSON.stringify(st))).dsNoClouds, true, 'kept for the next time');
assert.deepEqual([cloudLabel(false), cloudLabel(true), cloudLine(true)], ['On', 'Off', '']);
assert.ok(!('clouds' in SF_PREFS), 'no switch of their own for anyone');
const next = buildNextSetup({ starfighterMode: 'deep_strike', mapFile: 'A.TED', players: [], sfOptions: { ...sfSetupOptions(st, 'deep_strike'), landMap: 'B.TED', landSeed: 7 } }, { variant: 'ground', mapFile: 'A.TED' }, false, new Set());
assert.equal(next.sfOptions.noClouds, true, 'the next battle of the vote keeps it');

// ---- a battle laid from it: by the host, and by someone who joins with the host's set-up as it is sent, on another machine
if (process.argv[2]) {
  const { loadGameData } = await import('../public/js/gamedata.js');
  await loadGameData();
  const { layRaid } = await import('../public/js/game/sflandraid.js');
  const map = { objects: [], playMin: [-1, -1], playMax: [1, 1], file: 'x' },
    setup = JSON.parse(process.argv[2]);
  await layRaid(map, setup);
  const W = { time: 50, sfAhead: 0, sfLand: map.sfLand },
    L = map.sfLand;
  fs.writeFileSync(1, `@${JSON.stringify({ sent: setup, off: L.noClouds, made: !!L.clouds, hides: spots.slice(0, 300).map(p => +cloudHides(W, { ...p, z: p.z + L.hi }, { ...p, x: p.x + 600, z: p.z + L.hi }).toFixed(6)) })}\n`);
  process.exit(0);
}
const lay = setup => JSON.parse(execFileSync(process.execPath, [import.meta.filename, JSON.stringify(setup)], { env: { ...process.env, SWR_GAME: GAME_DIR }, maxBuffer: 1e8 }).toString().split('\n@')[1].split('\n')[0]);
for (const noClouds of [false, true]) {
  const host = lay({ starfighterMode: 'deep_strike', teamFactions: ['Empire', 'Rebel'], seed: 7, sfOptions: { attackerTeam: 0, variant: 'ground', landMap: '_MP_LAND_ENDOR.TED', dsWeather: 'none', ...(noClouds ? { noClouds } : {}) } }),
    joined = lay(host.sent);
  assert.deepEqual([host.off, host.made], [noClouds, !noClouds]);
  assert.deepEqual([joined.off, joined.made, joined.hides], [host.off, host.made, host.hides], 'who joins has what the host has');
  assert.equal(host.hides.some(v => v > 0.5), !noClouds, noClouds ? 'none' : 'clouds');
}
console.log('ok: on or off by the host, the same for everyone in the match');
