// A starfighter's engine points in the Starfighter modes, in the base game and each supported mod that is installed:
// every craft has some, on the craft and balanced about its middle, and the ones listed below have the right number.
// `node tools/test-sf-engines.mjs <mod id>` runs one mod.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { openGame } from './megfs.mjs';

const GAME_DIR =
  process.env.SWR_GAME ||
  ['G:\\Program Files (x86)\\Steam\\steamapps\\common\\Star Wars Empire at War', 'D:\\SteamLibrary\\steamapps\\common\\Star Wars Empire at War'].find(p =>
    fs.existsSync(p)
  );
assert(GAME_DIR && fs.existsSync(GAME_DIR), 'EaW game install found');
const WORKSHOP = process.env.SWR_WORKSHOP || path.join(GAME_DIR, '..', '..', 'workshop', 'content', '32470');
const FOTR = '1976399102',
  TR = '1125571106',
  EAWR = '1770851727';

const GAME = process.argv[2];
if (!GAME) {
  // one process per game: its data is loaded once per process
  const { execFileSync } = await import('node:child_process');
  const { fileURLToPath } = await import('node:url');
  const have = ['base', ...[FOTR, TR, EAWR].filter(id => fs.existsSync(path.join(WORKSHOP, id)))];
  for (const id of have) execFileSync(process.execPath, [fileURLToPath(import.meta.url), id], { stdio: 'inherit' });
  console.log(`sf engines: ok (${have.join(', ')})`);
  process.exit(0);
}

const archive = openGame(GAME_DIR, GAME === 'base' ? [] : [path.join(WORKSHOP, GAME)]);
globalThis.fetch = async (input, init) => {
  const p = String(input);
  if (p.startsWith('api/find?q=')) {
    const re = new RegExp(decodeURIComponent(p.slice(11)), 'i');
    return new Response(JSON.stringify([...archive.index.keys()].filter(n => re.test(n))));
  }
  const key = archive.resolve(decodeURIComponent(p.replace(/^asset\//, '').split('?')[0]));
  const m = key && /^bytes=(\d+)-(\d*)$/.exec(init?.headers?.Range || init?.headers?.range || '');
  if (m) {
    const total = archive.index.get(key).size, start = +m[1], end = m[2] ? Math.min(+m[2], total - 1) : total - 1;
    return start >= total ? new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${total}` } }) : new Response(new Uint8Array(archive.readPart(key, start, end - start + 1)), { status: 206, headers: { 'Content-Range': `bytes ${start}-${end}/${total}` } });
  }
  const data = key && archive.read(key);
  return new Response(data ? new Uint8Array(data) : null, { status: data ? 200 : 404 });
};
const THREE = await import('../public/vendor/three/build/three.module.js');
const { db, loadGameData } = await import('../public/js/gamedata.js');
await loadGameData();
const { loadMap } = await import('../public/js/ted.js');
const { preloadModels, getModelData } = await import('../public/js/model.js');
const { dynamicName } = await import('../public/js/game/dynamicmap.js');
const S = await import('../public/js/game/sim.js');
const { seedSim } = await import('../public/js/game/simrandom.js');
const { StarfighterMode } = await import('../public/js/game/starfightermode.js');
const F = await import('../public/js/game/sffactions.js');
const { engineNozzlesForUnit } = await import('../public/js/game/starfighterdefs.js');
const { craftEngines } = await import('../public/js/game/sfengines.js');

assert.equal(F.sfSource(), GAME, 'the game is the one asked for');
const factions = GAME === 'base' ? ['Rebel', 'Empire', 'Underworld'] : Object.keys(F.SF_SOURCES[GAME].factions);
const fleets = factions.map(F.fleetForFaction);
const keys = new Set(fleets.flatMap(f => [...f.roster.map(r => r.key), ...f.aiFighters, ...f.aiBombers]));
const names = new Set(),
  seen = new Set();
for (const k of keys) S.modelsForType(db.type(k), null, names, seen);
await preloadModels([...names].filter(Boolean));

const nothing = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : nothing), apply: () => undefined });
S.resetEntityIds();
seedSim(5);
const w = new S.World({ scene: new THREE.Scene(), fx: nothing, audio: nothing, map: await loadMap(dynamicName('large', 7)) });
Object.assign(w, { modelOpts: { headless: true }, artReady: () => true, fotgAI: true, onEvent() {} });
factions
  .slice(0, 2)
  .forEach((f, i) => w.addPlayer(new S.Player(i, w.addTeam(new S.Team(i, f)), { human: false, credits: 0, color: new THREE.Color(1), difficulty: 'medium', name: 'P' + i })));
const mode = (w.starfighterMode = new StarfighterMode(w, 'bf2_fleet_battle'));
mode.init();

const hasEffect = n => !!archive.resolve('Data/Art/Models/' + (/\.alo$/i.test(n) ? n : n + '.ALO'));
const craft = new Map();
for (const k of keys) {
  const q = w.spawn(db.type(k), w.players[0], 0, 0, 0);
  for (const u of q.fighters || [q]) craft.set(u.type.name, u);
}
const sourceOf = u => {
  const { sets } = craftEngines(u.rawModel || getModelData(u.type.str('Space_Model_Name')));
  return sets.find(s => s.open.some(o => !o.effect || hasEffect(o.effect)))?.source || 'none';
};

// 1. Every craft has engines, on the craft, balanced about its middle, with its S-foils open or closed.
for (const [name, u] of craft) {
  const b = u.model.box,
    size = Math.max(b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z) * u.scale,
    slack = size * 0.06;
  const open = engineNozzlesForUnit(u, 1, hasEffect),
    closed = engineNozzlesForUnit(u, 0, hasEffect);
  assert(open.length >= 1 && open.length <= 7, `${name} has ${open.length} engines`);
  assert.equal(closed.length, open.length, `${name}: as many engines with its S-foils closed`);
  for (const p of [...open, ...closed]) {
    const at = `${name}: an engine at ${[p.x, p.y, p.z].map(v => v.toFixed(1)).join(', ')}`;
    assert([p.x, p.y, p.z].every(Number.isFinite), `${at} is a place`);
    assert(p.x >= -b.max.y * u.scale - slack && p.x <= -b.min.y * u.scale, `${at} is within the craft's length`);
    assert(p.y >= b.min.x * u.scale - slack && p.y <= b.max.x * u.scale + slack, `${at} is within its width`);
    assert(p.z >= b.min.z * u.scale - slack && p.z <= b.max.z * u.scale + slack, `${at} is within its height`);
  }
  // (a few models are built a little off the middle)
  const middle = open.reduce((t, p) => t + p.y, 0) / open.length;
  assert(Math.abs(middle) < size * 0.03, `${name}: its engines balance about its middle (${middle.toFixed(2)})`);
}

// 2. How many engines some craft have, and what in the model says so ('none': its list or its class does).
const known = {
  base: {
    'X-Wing': [4, 'proxy'],
    'V-wing_Fighter_R': [2, 'proxy'],
    'Y-Wing': [2, 'proxy'],
    'B-Wing': [4, 'proxy'], // without its two "pe_bwing_yellow", which the game has no file for
    Millennium_Falcon: [5, 'glow'], // along its one bar
    Slave_I: [7, 'proxy'], // five of them along its one bar
    Skipray_Blastboat: [1, 'proxy'],
    'IG-2000': [1, 'proxy'],
    TIE_Fighter: [2, 'none'],
    Houndstooth: [2, 'none']
  },
  [TR]: {
    A_Wing: [2, 'glow'],
    B_Wing: [4, 'glow'],
    E_Wing: [2, 'proxy'],
    Missile_Boat: [3, 'glow'],
    TIE_Sentinel: [2, 'glow'],
    TIE_Raptor: [4, 'glow'],
    TIE_X7_Escort: [1, 'glow'],
    Kath_Scarlet: [7, 'glow'], // five of them along its one bar
    BTLS1_Y_Wing: [2, 'glow'], // its proxies name an effect the game has no file for
    Syca_Bomber: [5, 'proxy'],
    Starwing: [6, 'none'],
    Rho_Starwing: [6, 'none'],
    Nssis: [2, 'none'],
    StarViper: [2, 'none'],
    StarViper_II_Escort: [2, 'none']
  },
  [FOTR]: {
    Eta2_Actis: [2, 'proxy'],
    Clone_Nimbus_V_Wing: [2, 'glow'],
    Clone_ARC_170: [2, 'glow'],
    Clone_BTLB_Y_Wing: [2, 'glow'],
    Ginivex_Vulpus_Escort: [6, 'glow'],
    N1_Bravo: [2, 'glow'],
    NTB_630: [3, 'glow'],
    Torrent: [2, 'none'],
    Hyena_Droid: [2, 'none'],
    Vulture_Droid: [2, 'none'],
    Vulture_31st: [2, 'none']
  },
  [EAWR]: {
    'X-Wing': [4, 'glow'],
    'Y-Wing': [2, 'proxy'],
    'A-Wing': [2, 'proxy'],
    'B-Wing': [4, 'glow'],
    TIE_Fighter: [4, 'glow'],
    TIE_Interceptor: [4, 'glow'],
    TIE_Bomber: [4, 'glow'],
    TIE_Defender: [5, 'glow'],
    'Arc-170': [2, 'glow'],
    Skipray: [1, 'proxy']
  }
}[GAME];
for (const [name, want] of Object.entries(known)) {
  assert(craft.has(name), `${name} flies in these modes`);
  assert.deepEqual([engineNozzlesForUnit(craft.get(name), 1, hasEffect).length, sourceOf(craft.get(name))], want, `${name}'s engines`);
}

// 3. In a Starfighter mode an engine effect is emitted at every corner of its card, however small the craft's model.
// Elsewhere corners in the same whole unit are one.
function corners(u, inMode) {
  w.starfighterMode = inMode ? mode : null;
  const out = u.proxies
    .filter(px => /^pe_/i.test(px.name))
    .map(px => {
      px.points = undefined;
      const n = u.proxyPoints(px)?.length ?? 0;
      px.points = undefined;
      return n;
    });
  w.starfighterMode = mode;
  return out;
}
const cards = {
  base: {
    'X-Wing': [
      [4, 4],
      [4, 4]
    ],
    TIE_Bomber: [[2], [2]]
  },
  [TR]: {
    Syca_Bomber: [
      [4, 4],
      [4, 1]
    ],
    Scarssis: [[2], [1]]
  },
  [FOTR]: { Eta2_Actis: [[2], [1]] },
  [EAWR]: {}
}[GAME];
for (const [name, [inMode, elsewhere]] of Object.entries(cards)) {
  assert.deepEqual(corners(craft.get(name), true), inMode, `${name}'s corners in a Starfighter mode`);
  assert.deepEqual(corners(craft.get(name), false), elsewhere, `${name}'s corners elsewhere`);
}

console.log(`sf engines ${GAME}: ok (${craft.size} craft)`);
process.exit(0);
