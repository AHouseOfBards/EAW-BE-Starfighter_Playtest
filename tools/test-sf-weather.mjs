// The weather of a raid on a ground base (public/js/game/sfweather.js), in the base game or the mod MOD names (a Workshop
// id): which there is is the same on every page, suits its map, follows the host's setting, and does to a battle only what
// its table says; clear weather does nothing.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { openGame } from './megfs.mjs';
import { installMegFetch } from './megfetch.mjs';

const GAME_DIR = process.env.SWR_GAME || ['G:\\Program Files (x86)\\Steam\\steamapps\\common\\Star Wars Empire at War', 'D:\\SteamLibrary\\steamapps\\common\\Star Wars Empire at War', '../Star Wars Empire at War'].find(p => fs.existsSync(p));
assert(GAME_DIR && fs.existsSync(GAME_DIR), 'EaW game install found (set SWR_GAME)');
const MOD = process.env.MOD || '';
installMegFetch(openGame(GAME_DIR, MOD ? [path.join(GAME_DIR, '../../workshop/content/32470', MOD)] : []));

const { loadGameData } = await import('../public/js/gamedata.js');
await loadGameData();
const { loadMap } = await import('../public/js/ted.js');
const { findRaidMaps } = await import('../public/js/game/sfmodes.js');
const { sfSetupOptions } = await import('../public/js/game/sfoptions.js');
const { gunReach, landWind, layWeather, lockRange, pickWeather, WEATHER, WEATHER_WISHES, weatherHides, weatherKinds, weatherLabel, weatherLine, weatherNews, weatherWish, CLEAR_SHARE } = await import('../public/js/game/sfweather.js');

// The seeded choice: the same for the same seed, clear about as often as it says, and every kind of a map comes up.
{
  const met = {};
  for (let seed = 1; seed <= 4000; seed++) {
    const k = pickWeather('', ['snow', 'rain'], seed);
    assert.equal(pickWeather('', ['snow', 'rain'], seed), k);
    met[k] = (met[k] || 0) + 1;
  }
  assert(Math.abs(met[''] / 4000 - CLEAR_SHARE) < 0.04, `clear ${met['']} of 4000`);
  assert(met.snow > 900 && met.rain > 900, JSON.stringify(met));
}

// The host's setting: none is none, a kind is that kind, one that does not suit the map gives the map's own.
assert.deepEqual(weatherKinds('ARCTIC', [], null), ['snow']);
assert.deepEqual(weatherKinds('Desert', [], null), ['sand']);
assert.deepEqual(weatherKinds('VOLCANIC', [], null), []);
{
  // (a green map that calls itself a desert, but whose maker gave it rain: Age of Legends has one)
  const tables = new Map([['WET', { phases: [{ name: 'rain', strength: 1 }] }], ['DUSTY', { phases: [{ name: 'sandstorm', strength: 1 }] }]]);
  assert.deepEqual(weatherKinds('Desert', [{ weather: 'Wet' }], tables), ['rain']);
  assert.deepEqual(weatherKinds('Desert', [{ weather: 'Dusty' }], tables), ['sand']);
}
for (let seed = 1; seed < 50; seed++) {
  assert.equal(pickWeather('none', ['rain'], seed), '');
  assert.equal(pickWeather('rain', ['rain'], seed), 'rain');
  assert.equal(pickWeather('snow', ['sand'], seed), 'sand', 'no snow over a desert');
  assert.equal(pickWeather('rain', [], seed), '');
}
assert.equal(weatherWish('hail'), '', 'a setting nobody knows is Random');
assert.equal(weatherLabel(undefined), 'Random');
for (const [k, label] of WEATHER_WISHES) assert(label && weatherWish(k) === k);
for (const k of Object.keys(WEATHER)) assert(weatherLine(k) && weatherNews(k), `${k} is told to the pilot`);
assert.equal(weatherLine(''), '');

// Every land map of the game, as the host has it and as a page that joins gets it (its set-up goes over the network as JSON).
const maps = await findRaidMaps(),
  seen = {};
if (!MOD) assert(maps.length > 1, 'the base game has land maps to raid');
for (const file of maps) {
  const lay = async o => {
    const map = await loadMap(file),
      land = { source: map };
    await layWeather(land, map, o);
    return { land, o, sky: map.source === undefined ? map.activeEnvironment : 0 };
  };
  const kinds = new Set();
  for (const wish of WEATHER_WISHES.map(w => w[0]))
    for (const landSeed of [3, 22, 104729]) {
      const sent = { ...sfSetupOptions({ dsVariant: 'ground', dsWeather: wish }, 'deep_strike'), landSeed },
        host = await lay({ ...sent }),
        joined = await lay(JSON.parse(JSON.stringify(sent))),
        late = await lay(JSON.parse(JSON.stringify(host.o))),
        W = host.land.weather;
      assert.deepEqual(joined.land.weather, W, `${file}: a joined page`);
      assert.deepEqual(late.land.weather, W, `${file}: a late page`);
      for (const p of [joined, late]) {
        assert.equal(p.land.windTo, host.land.windTo, `${file}: the wind's way`);
        for (const t of [0, 7.3, 412.9]) assert.deepEqual(landWind(p.land, t), landWind(host.land, t), `${file}: the wind and its gusts`);
      }
      assert.equal(late.sky, host.sky);
      assert.equal(joined.sky, host.sky);
      assert.equal(host.o.weatherNow, W?.kind || '');
      if (wish === 'none') assert.equal(W, null);
      if (W) kinds.add(W.kind);
    }
  const terrain = String((await loadMap(file)).terrainType).toUpperCase();
  assert(!(terrain === 'DESERT' && (kinds.has('snow') || kinds.has('rain'))), `${file}: ${[...kinds]} over a desert`);
  assert(!(terrain === 'ARCTIC' && kinds.has('sand')), `${file}: sand over ice`);
  for (const k of kinds) seen[k] = (seen[k] || 0) + 1;
}

// The rules: what the table says, both ways alike, and nothing at all when it is clear.
const craft = (x, more) => ({ x, y: 0, z: 0, isFighter: true, ...more });
for (const world of [{}, { sfLand: null }, { sfLand: { weather: null } }]) {
  assert.equal(lockRange(world, 1234.5), 1234.5);
  assert.equal(gunReach(world, 987.6), 987.6);
  assert.equal(weatherHides(world, craft(0), craft(1e6)), false);
}
for (const [kind, W] of Object.entries(WEATHER)) {
  const world = { sfLand: { weather: { kind, ...W } } };
  assert.equal(lockRange(world, 1000), 1000 * W.lock);
  assert.equal(gunReach(world, 1000), 1000 * W.guns);
  assert(W.lock < 1 && W.guns < 1 && W.sight > 0);
  const near = craft(W.sight - 1), far = craft(W.sight + 1), me = craft(0);
  for (const [a, b] of [[me, near], [near, me]]) assert.equal(weatherHides(world, a, b), false);
  for (const [a, b] of [[me, far], [far, me]]) assert.equal(weatherHides(world, a, b), true);
  assert.equal(weatherHides(world, me, far, 1.1), false, 'a target already had is kept a little longer');
  assert.equal(weatherHides(world, me, craft(1e5, { isFighter: false })), false, 'a building is never hidden');
}
// Over the ground everything falls the one way all battle, however the craft flies: from outside its streaks lie within a
// few degrees of that way, and even to the pilot they never lie up the world.
const { airOf, streakWay } = await import('../public/js/game/sfweatherview.js');
const { GlassDrops } = await import('../public/js/game/sfglassdrops.js');
const between = (a, b) => (Math.acos(Math.min(1, a.reduce((n, v, i) => n + v * b[i], 0) / Math.hypot(...a) / Math.hypot(...b))) * 180) / Math.PI;
for (const kind of Object.keys(WEATHER)) {
  const land = { weather: { kind }, windTo: 2.1 },
    air = airOf(kind, land.windTo);
  for (let t = 0; t < 40; t += 0.1) {
    // (a turn, a climb, a dive, a boost)
    const heading = t < 12 ? t * 0.6 : 7.2,
      pitch = t > 12 && t < 20 ? 0.9 : t > 20 && t < 28 ? -0.9 : 0,
      speed = t > 28 ? 440 : 60 + 5 * t,
      going = [Math.cos(heading) * Math.cos(pitch) * speed, Math.sin(heading) * Math.cos(pitch) * speed, speed],
      out = streakWay(air, going, 0.03, false),
      pit = streakWay(air, going, 0.03, true);
    assert(between(out, air) < 6, `${kind}: ${between(out, air).toFixed(1)} degrees off its way at ${t.toFixed(1)} s`);
    assert(pit[2] < 0, `${kind} never lies up the world`);
    const w = landWind(land, t);
    assert(between([w.x, w.y, 0], [air[0], air[1], 0]) < 0.01, 'a gust does not turn the wind');
  }
  assert(Math.hypot(...streakWay(air, [430, 0, 430], 0.02, false)) > 1.5 * Math.hypot(...streakWay(air, [50, 0, 50], 0.02, false)), 'faster, longer');

  // on the glass: slow, a drop runs down (aside when the craft is banked); the faster, the quicker outward
  const run = (speed, up, wind = [0, 0, 1]) => {
    const D = new GlassDrops(kind),
      at = { speed, much: 1, up, wind, turn: [0, 0], from: [0, 0, -1], drops: 1, spread: 1 };
    for (let i = 0; i < 900; i++) D.step(1 / 60, at);
    let n = 0, v = 0, down = 0, out = 0, across = 0;
    const jump = [...D.place];
    D.step(1 / 60, at);
    for (let i = 0; i < D.n; i++) {
      if (!D.r[i] || D.age[i] < 0.05) continue;
      const V = D.vel.subarray(i * 3, i * 3 + 3), P = D.place.subarray(i * 4, i * 4 + 3), q = Math.hypot(P[0], P[1]) || 1;
      assert(Math.abs(Math.hypot(...P) - 1) < 1e-3 && V.every(Number.isFinite), 'it stays on the glass');
      assert(Math.hypot(P[0] - jump[i * 4], P[1] - jump[i * 4 + 1]) < 0.1, 'and never jumps');
      n++;
      v += Math.hypot(...V);
      down -= V[0] * up[0] + V[1] * up[1];
      across += V[0] * wind[0] + V[1] * wind[1];
      out += (V[0] * P[0] + V[1] * P[1]) / q;
    }
    assert(n > 40, `${kind} at ${speed}: ${n} on the glass`);
    return { v: v / n, across: across / n, down: down / n, out: out / n };
  };
  const slow = run(45, [0, 1, 0]), banked = run(45, [0.87, 0.5, 0]), cruise = run(118, [0, 1, 0]), full = run(179, [0, 1, 0]), boost = run(430, [0, 1, 0]);
  if (kind !== 'sand') assert(slow.down > 0 && banked.down > 0, `${kind}: slow, it runs down the world`);
  else {
    // (grains are too light to run: the wind takes them over the glass of a slow craft, whichever way that is up)
    const over = run(45, [0, 1, 0], [1, 0, 0]);
    assert(over.across > 0.7 * over.v && over.v > 0.3, `sand: slow, it goes with the wind (${over.across.toFixed(3)} of ${over.v.toFixed(3)})`);
  }
  assert(cruise.v > slow.v && full.v > cruise.v * (kind === 'sand' ? 1.2 : 1.5) && boost.v > full.v * 1.5, `${kind}: ${[slow, cruise, full, boost].map(o => o.v.toFixed(3))}`);
  assert(boost.out > full.out && full.out > 0.5 * full.v, `${kind}: blown outward ${full.out.toFixed(3)} of ${full.v.toFixed(3)}`);
}
// What is on the glass lies on the cockpit's panes, and there is nothing where there is no pane.
{
  const { panesOf, rimPicture, RIM } = await import('../public/js/game/sfglassdrops.js');
  // (one straight ahead a meter off, and one that leans back over the pilot's head from half as far)
  for (const [tilt, near] of [[0, 1], [0.7, 0.5]]) {
    const corners = tilt ? [-0.25, 0, -0.5, 0.25, 0, -0.5, 0.25, 0.25, -0.325, -0.25, 0.25, -0.325] : [-0.5, -0.2, -1, 0.5, -0.2, -1, 0.5, 0.5, -1, -0.5, 0.5, -1],
      P = panesOf(corners, [0, 1, 2, 0, 2, 3]),
      l = Math.hypot(1, tilt),
      N = [0, tilt / l, -1 / l],
      off = near / l;
    assert(P.far.some(v => v > 0) && P.much > 0, 'there is a pane');
    assert(rimPicture(P).length === RIM * RIM * 4 && P.rim.some(v => v > 0.9), 'and its edges are known');
    for (const kind of Object.keys(WEATHER))
      for (const speed of [45, 118, 179, 430]) {
        const D = new GlassDrops(kind);
        D.panes = P;
        for (let i = 0; i < 400; i++) D.step(1 / 60, { speed, much: 1, up: [0, 1, 0], wind: [1, 0, 0], turn: [Math.sin(i / 20), 0], from: [0, 0, -1], drops: 1, spread: 1 });
        let n = 0;
        for (let i = 0; i < D.all; i++) {
          const [x, y, z, r] = D.place.subarray(i * 4, i * 4 + 4);
          if (!r) continue;
          n++;
          assert(Math.abs(x * N[0] + y * N[1] + z * N[2] - off) < 1e-3, `${kind} at ${speed}: in the pane, not ${(x * N[0] + y * N[1] + z * N[2] - off).toFixed(4)} off it`);
          assert(Math.abs(D.lie[i * 4 + 1] - N[1]) < 1e-3 && Math.abs(D.lie[i * 4 + 2] - N[2]) < 1e-3, 'and flat in it');
          assert(r < 0.009 * P.large, `${kind} at ${speed}: ${(r * 1000).toFixed(1)} mm, larger than a drop`);
          const edge = 0.05 * near;
          assert(Math.abs(x) < 0.5 * near + edge && y > (tilt ? 0 : -0.2) - edge && y < (tilt ? 0.25 : 0.5) + edge, `nothing beside the pane: ${[x, y, z]}`);
        }
        assert(n > 20, `${kind} at ${speed}: ${n} on the pane`);
      }
  }

  // every weather falls on the water as itself, as hard as it comes down, and snow leaves it stiller than rain or sand
  const { weatherOnWater } = await import('../public/js/game/sfweatherview.js');
  const { Vector4 } = await import('three');
  const rough = {};
  Object.keys(WEATHER).forEach(kind => {
    rough[kind] = 0;
    for (let time = 0; time < 60; time += 0.5) {
      const storm = new Vector4(9, 9, 9, 9),
        dull = weatherOnWater({ weather: { kind } }, time, storm),
        fall = storm.toArray().slice(0, 3);
      assert(dull > 0 && dull < 1 && storm.w >= 0 && storm.w <= 1, `${kind}: water as rough as ${storm.w}, as dull as ${dull}`);
      assert(fall.every((v, i) => (i === ['rain', 'snow', 'sand'].indexOf(kind) ? v > 0.5 && v <= 1 : v === 0)), `${kind}: ${fall} falls on the water`);
      rough[kind] = Math.max(rough[kind], storm.w);
    }
  });
  assert(rough.snow < rough.rain && rough.snow < rough.sand, 'snow does not still the water');

  // each cabin has the glass of its own name, and one without a line of its own that of the cockpit it is flown from
  const { GLASS, glassOf } = await import('../public/js/game/sfweatherview.js');
  const { CABINS } = await import('../public/js/game/sfcockpitcabins.js');
  for (const id of Object.keys(GLASS)) assert(CABINS[id], `${id}: glass for a cockpit there is not`);
  for (const id of Object.keys(CABINS)) assert(GLASS[id], `${id}: a cockpit whose glass is not measured`);
  assert.equal(glassOf('tie_bomber', 'tie_bomber'), GLASS.tie_bomber);
  assert.notEqual(glassOf('a9', 'tie_interceptor'), GLASS.tie_interceptor);
}
console.log(`sf weather: ok (${MOD || 'base'}: ${maps.length} land maps, ${JSON.stringify(seen)})`);
process.exit(0);
