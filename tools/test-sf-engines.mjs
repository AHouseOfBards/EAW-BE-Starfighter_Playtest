// A starfighter's engine points in the Starfighter modes, in the base game and each supported mod that is installed:
// every craft has some, on the craft and balanced about its middle, and the ones listed below have the right number.
// `node tools/test-sf-engines.mjs <mod id>` runs one mod.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { openGame } from './megfs.mjs';
import { modDirs, hasMod, REMAKES } from './sf-mods.mjs';
import { installMegFetch } from './megfetch.mjs';

const GAME_DIR =
  process.env.SWR_GAME ||
  ['G:\\Program Files (x86)\\Steam\\steamapps\\common\\Star Wars Empire at War', 'D:\\SteamLibrary\\steamapps\\common\\Star Wars Empire at War'].find(p =>
    fs.existsSync(p)
  );
assert(GAME_DIR && fs.existsSync(GAME_DIR), 'EaW game install found');
const WORKSHOP = process.env.SWR_WORKSHOP || path.join(GAME_DIR, '..', '..', 'workshop', 'content', '32470');
const FOTR = '1976399102',
  RAW = '1129810972',
  TR = '1125571106',
  EAWR = '1770851727',
  CWH = '2794270450',
  EAWR35 = '2894927178',
  EAWR50 = '3689306867',
  BFC = '2712013423',
  AOTR = '1397421866',
  HR = '1886416517',
  AOL = '1463042552';

const GAME = process.argv[2];
if (!GAME) {
  // one process per game: its data is loaded once per process
  const { execFileSync } = await import('node:child_process');
  const { fileURLToPath } = await import('node:url');
  const have = ['base', ...[FOTR, RAW, TR, EAWR, BFC, AOTR, HR, AOL, ...REMAKES].filter(id => hasMod(WORKSHOP, id))];
  for (const id of have) execFileSync(process.execPath, [fileURLToPath(import.meta.url), id], { stdio: 'inherit' });
  console.log(`sf engines: ok (${have.join(', ')})`);
  process.exit(0);
}

const archive = openGame(GAME_DIR, GAME === 'base' ? [] : modDirs(WORKSHOP, GAME));
installMegFetch(archive);
const THREE = await import('../public/vendor/three/build/three.module.js');
const { db, loadGameData } = await import('../public/js/gamedata.js');
await loadGameData();
const { loadMap } = await import('../public/js/ted.js');
const { preloadModels, getModelData } = await import('../public/js/model.js');
const { dynamicName } = await import('../public/js/game/dynamicmap.js');
const S = await import('../public/js/game/sim.js');
const { seedSim } = await import('../public/js/game/simrandom.js');
const { StarfighterMode } = await import('../public/js/game/sfmode.js');
const F = await import('../public/js/game/sffactions.js');
const { engineNozzlesForUnit } = await import('../public/js/game/sfdefs.js');
const { solidOf } = await import('../public/js/game/collmesh.js');
const { craftEngines, glowsIn, nozzlesFor, shipNozzles } = await import('../public/js/game/sfengines.js');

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
  if (u.type._sfNoFlames) {
    assert.equal(open.length + closed.length, 0, `${name}: nothing burns behind it`);
    continue;
  }
  const maxEng = GAME === AOTR && name === 'Millennium_Falcon' ? 12 : 7;
  assert(open.length >= 1 && open.length <= maxEng, `${name} has ${open.length} engines`);
  assert.equal(closed.length, open.length, `${name}: as many engines with its S-foils closed`);
  for (const p of [...open, ...closed]) {
    const at = `${name}: an engine at ${[p.x, p.y, p.z].map(v => v.toFixed(1)).join(', ')}`;
    assert([p.x, p.y, p.z].every(Number.isFinite), `${at} is a place`);
    assert(p.x >= -b.max.y * u.scale - slack * 1.5 && p.x <= -b.min.y * u.scale, `${at} is within the craft's length`);
    assert(p.y >= b.min.x * u.scale - slack && p.y <= b.max.x * u.scale + slack, `${at} is within its width`);
    assert(p.z >= b.min.z * u.scale - slack && p.z <= b.max.z * u.scale + slack, `${at} is within its height`);
  }
  // (a few models are built a little off the middle; GCW's B-Wing is modelled sideways with its asymmetric T-wing)
  const middle = open.reduce((t, p) => t + p.y, 0) / open.length;
  // (nor has Age of Legends's Pursuer a wing on its other side)
  if (GAME === AOL && name === 'Pursuer_Enforcement_Ship') continue;
  const tol = GAME === BFC && name === 'B-Wing' ? size * 0.25 : size * 0.03;
  assert(Math.abs(middle) < tol, `${name}: its engines balance about its middle (${middle.toFixed(2)})`);
}

// 1b. None floats beside its craft: each is on the hull, or within a few hundredths of its length of it.
const tri = new THREE.Triangle(),
  spot = new THREE.Vector3(),
  close = new THREE.Vector3();
for (const [name, u] of craft) {
  const T = solidOf(u.rawModel || getModelData(u.type.str('Space_Model_Name')))?.T;
  assert(T, `${name} has a hull`);
  if (!T) continue;
  const s = u.scale,
    size = (u.model.box.max.y - u.model.box.min.y) * s;
  for (const p of engineNozzlesForUnit(u, 1, hasEffect)) {
    // (a model's own frame: x to its left, y astern)
    spot.set(p.y / s, -p.x / s, p.z / s);
    let gap = Infinity;
    for (let i = 0; i < T.length; i += 9) {
      tri.a.fromArray(T, i);
      tri.b.fromArray(T, i + 3);
      tri.c.fromArray(T, i + 6);
      const off = tri.closestPointToPoint(spot, close).distanceTo(spot);
      if (off < gap) gap = off; // (a triangle with no area gives NaN)
    }
    assert(gap * s < size * 0.12, `${name}: an engine ${(gap * s).toFixed(1)} off its hull (${[p.x, p.y, p.z].map(v => v.toFixed(1)).join(', ')})`);
  }
}

// 1c. What they throw up off the ground goes by them (sflandkick.js washOf): as wide as their row and as strong as they are
// large, within limits, on both sides of the craft and not past its hull.
const { washOf } = await import('../public/js/game/sflandkick.js');
for (const [name, u] of craft) {
  const wash = washOf(u),
    b = u.model.box,
    wide = (b.max.x - b.min.x) * u.scale;
  assert([wash.half, wash.mid, wash.back, wash.power].every(Number.isFinite), `${name}: its wash is known`);
  assert(wash.half > 0 && wash.half <= Math.max(3, wide * 0.6) && wash.power >= 0.72 && wash.power <= 1.9 && wash.back <= 0, `${name}: its wash is within limits (${wash.half.toFixed(1)} of ${wide.toFixed(1)}, ${wash.power.toFixed(2)})`);
}
if (GAME === 'base') {
  const [tie, xWing, yWing, falcon] = ['TIE_Fighter', 'X-Wing', 'Y-Wing', 'Millennium_Falcon'].map(name => washOf(craft.get(name)));
  assert(tie.half < xWing.half && xWing.half * 2 < yWing.half && yWing.half < falcon.half, 'the wider the engines, the wider the wash');
  assert(tie.power < xWing.power && xWing.power < yWing.power && yWing.power < falcon.power && falcon.nozzles.length === 1, 'and the larger, the stronger; the Falcon has one broad one');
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
  [RAW]: {
    Arc_170: [2, 'proxy'],
    V19_Fighter: [3, 'glow'],
    Clone_Z95_Fighter: [2, 'glow'],
    BTLB_YWing: [2, 'glow'],
    Republic_Vwing_Fighter: [2, 'proxy'],
    NTB630: [3, 'glow'],
    Anakin_Jedi_Eta2: [3, 'proxy'],
    Vulture_Droid_Fighter: [2, 'none'],
    Tri_Droid_Fighter: [3, 'proxy'], // its list's three: its one proxy sits amidships
    Umbaran_Fighter: [2, 'glow'], // its list's two, on the back of its pod
    P38_Fighter: [4, 'proxy'],
    Slave_I: [7, 'proxy']
  },
  [FOTR]: {
    Eta2_Actis: [2, 'proxy'],
    Torrent: [2, 'none'],
    Clone_ARC_170: [2, 'glow'],
    Clone_BTLB_Y_Wing: [2, 'glow'],
    Ginivex_Vulpus_Escort: [6, 'glow'],
    N1_Bravo: [2, 'glow'],
    NTB_630: [3, 'glow'],
    Clone_Z95_Headhunter: [4, 'glow'],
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
  },
  [EAWR35]: {
    'X-Wing': [4, 'glow'],
    'Y-Wing': [2, 'proxy'],
    'A-Wing': [2, 'proxy'],
    'B-Wing': [4, 'glow'],
    TIE_Fighter: [4, 'glow'],
    TIE_Defender: [5, 'glow'],
    'Arc-170': [2, 'glow'],
    Skipray: [1, 'proxy']
  },
  [EAWR50]: {
    'X-Wing': [4, 'proxy'],
    'Y-Wing': [2, 'proxy'],
    'A-Wing': [2, 'proxy'],
    'B-Wing': [4, 'glow'],
    TIE_Fighter: [2, 'proxy'],
    TIE_Defender: [6, 'proxy'],
    'Arc-170': [2, 'proxy'],
    Skipray: [1, 'proxy']
  },
  [CWH]: {
    'X-Wing': [4, 'glow'],
    'Arc-170': [2, 'glow'],
    'BTL-B_Y-Wing': [2, 'proxy'],
    'V-19': [3, 'glow'],
    Tri_Fighter: [3, 'glow'],
    Vulture_Droid: [2, 'none'],
    Rogue_Class: [4, 'proxy'],
    HMP_Gunship: [2, 'none']
  },
  [BFC]: {
    'X-Wing': [4, 'proxy'],
    'Y-Wing': [2, 'proxy'],
    'A-Wing': [2, 'proxy'],
    'B-Wing': [4, 'proxy'],
    TIE_Fighter: [2, 'none'],
    Fang_Fighter: [6, 'proxy'],
    Skipray_Blastboat: [1, 'proxy'],
    Millennium_Falcon: [5, 'glow']
  },
  [AOTR]: {
    R_X_Wing: [4, 'proxy'],
    R_Y_Wing: [2, 'proxy'],
    R_A_Wing: [6, 'proxy'],
    R_B_Wing: [4, 'proxy'],
    E_TIE_Fighter: [2, 'glow'],
    E_TIE_Interceptor: [2, 'glow'],
    U_StarViper: [4, 'proxy'],
    U_Skipray: [1, 'proxy'],
    Slave_I: [7, 'proxy'],
    Millennium_Falcon: [12, 'proxy']
  },
  [HR]: {
    Sabre: [4, 'proxy'],
    Broadsword: [2, 'proxy'],
    Baselard: [1, 'proxy'],
    Shortsword: [3, 'proxy'],
    Longsword: [4, 'proxy'],
    Late_Longsword: [2, 'proxy'],
    Seraph: [1, 'proxy'],
    Banshee: [2, 'proxy'],
    Cerastes: [3, 'proxy'],
    Tarasque: [2, 'proxy']
  },
  [AOL]: {
    T65XWing_Red: [4, 'proxy'],
    XJ3XWing: [4, 'proxy'],
    'A-Wing': [2, 'proxy'],
    'K-Wing': [3, 'proxy'],
    TIE_Fighter: [2, 'proxy'],
    TIE_Defender: [2, 'proxy'],
    Alpha_Star_Wing: [2, 'proxy'],
    Millennium_Falcon_30_ABY: [5, 'glow'],
    Vong_Coralskipper: [0, 'none'] // (dovin basals)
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
  [RAW]: {},
  [EAWR]: {},
  [CWH]: {},
  [EAWR35]: {},
  [EAWR50]: {},
  [BFC]: {},
  [AOTR]: {},
  [HR]: {},
  [AOL]: {}
}[GAME];
for (const [name, [inMode, elsewhere]] of Object.entries(cards)) {
  assert.deepEqual(corners(craft.get(name), true), inMode, `${name}'s corners in a Starfighter mode`);
  assert.deepEqual(corners(craft.get(name), false), elsewhere, `${name}'s corners elsewhere`);
}

// 4. Every engine of every craft and ship has a size: none wider than half of what it drives, and the left as large as the right.
// (what the size came from: 'share' is a guess, printed, as nothing in such a model tells it)
const ships = new Map(),
  walked = new Set();
const walk = o => {
  if (typeof o === 'string') {
    const t = db.type(o),
      m = t?.str('Space_Model_Name')?.toLowerCase();
    if (m && t.num('Max_Speed', 0) > 0 && !ships.has(m)) ships.set(m, t);
  } else if (o && typeof o === 'object' && !walked.has(o)) {
    walked.add(o);
    (o instanceof Map ? [...o.values()] : Object.values(o)).forEach(walk);
  }
};
fleets.forEach(walk);
for (const u of craft.values()) ships.delete(u.type.str('Space_Model_Name')?.toLowerCase());
await preloadModels([...ships.keys()]);
const guessed = [];
function sized(name, data, N) {
  const size = craftEngines(data)?.hull?.size;
  if (!size) return;
  assert(N.length, `${name} has an engine with a size`);
  for (const n of N) {
    const at = `${name}: a nozzle at ${[n.x, n.y, n.z].map(v => v.toFixed(2)).join(', ')} (${n.from})`;
    assert([n.x, n.y, n.z, n.wide, n.tall].every(Number.isFinite) && n.wide > 0 && n.tall > 0, `${at} has a place and a size`);
    assert(Math.max(n.wide, n.tall) <= size * 0.5 + 1e-6, `${at} is no wider than half of it`);
    const off = q => Math.max(Math.abs(q.y + n.y), Math.abs(q.z - n.z)),
      twin = N.filter(q => q !== n && off(q) < size * 0.01 && N.every(r => r === n || r === q || off(r) > off(q))).sort((a, b) => off(a) - off(b))[0];
    if (twin) assert(Math.max(twin.wide, n.wide) <= Math.min(twin.wide, n.wide) * 1.1, `${at} is as wide as the one across from it (${n.wide.toFixed(2)}, ${twin.wide.toFixed(2)})`);
  }
  if (N.some(n => n.from === 'share')) guessed.push(name);
}
for (const [name, u] of craft) {
  if (u.type._sfNoFlames) continue;
  const data = u.rawModel || getModelData(u.type.str('Space_Model_Name')),
    points = engineNozzlesForUnit(u, 1, hasEffect).map(p => ({ x: p.x / u.scale, y: p.y / u.scale, z: p.z / u.scale })),
    N = nozzlesFor(data, points, null, false, u.type.str('Space_Model_Name'));
  sized(name, data, N);
  assert.equal(new Set(N.flatMap(n => n.points)).size, points.length, `${name}: every engine point belongs to a nozzle`);
  // (where the game's own effects burn, one to an engine, so does ours: the hull is measured where it is drawn)
  // (but for Awakening of the Rebellion's Kihraxz, whose effects lie off its engines: they are listed by hand)
  if (!/kihraxz/i.test(name) && sourceOf(u) === 'proxy' && N.length === points.length)
    for (const n of N) {
      const off = Math.min(...points.map(p => Math.hypot(n.y - p.y, n.z - p.z))) / (craftEngines(data).hull?.size || 1);
      assert(off < 0.03, `${name}: its light burns ${(off * 100).toFixed(1)}% of its length beside its engine`);
    }
}
const dark = F.SF_SOURCES[GAME]?.noFlames;
for (const [model, t] of ships) {
  const data = getModelData(model);
  if (data?.meshes && !dark?.test(model)) sized(t.name, data, shipNozzles(data, null, model));
}
console.log(`  sizes guessed: ${guessed.join(', ') || 'none'}`);

// The light of those engines (sfenginelight.js): dim at rest, and brighter, hotter and longer at half, full speed and boost.
// Even at rest it is plain to see.
const { EngineLight } = await import('../public/js/game/sfenginelight.js'),
  { families } = await import('../public/js/gpu/programs.js');
await import('../public/js/gpu/programs-sf.js');
const light = new EngineLight(new THREE.Scene()),
  cam = new THREE.PerspectiveCamera(60, 2, 1, 1e5);
assert(families.some(f => f.name === 'sfEngine' && f.match(light.mesh.material)), 'the light of the engines has its WebGPU twin');
const dull = [];
for (const [name, u0] of [...craft, ...[...ships].map(([m, t]) => [t.name, { type: t, rawModel: getModelData(m), scale: 1, isFighter: false, maxSpeed: 60, health: 1, maxHealth: 1 }])]) {
  const dead = u0.type._sfNoFlames || dark?.test(u0.type.str('Space_Model_Name')),
    u = { type: u0.type, rawModel: u0.rawModel, scale: u0.scale, craftSize: u0.craftSize, isFighter: u0.isFighter, isMobile: true, id: 7, maxSpeed: u0.maxSpeed, health: 1, maxHealth: 1, speed: 0, fstate: { boostBlend: 0 }, world: { starfighterMode: true, time: 0 }, obj: new THREE.Object3D() };
  if (u0.type._sfNoFlames) assert(!EngineLight.lights(u), `${name} has no engine light`);
  if (dead || !u.rawModel?.meshes) continue;
  u.obj.scale.setScalar(u.scale);
  u.obj.updateMatrix();
  const seen = async (speed, boost) => {
    u.speed = u.maxSpeed * speed;
    u.fstate.boostBlend = boost;
    for (let i = 0; i < 160; i++) {
      light.begin(3, 0.05, cam, 1440);
      light.add(u, {});
    }
    return { n: light.count, bright: light.arrays[3][3], heat: light.arrays[4][0], long: Math.max(...light.arrays[1].subarray(0, light.count * 4).filter((_, i) => i % 4 === 3)), all: light.arrays.every(a => a.subarray(0, light.count * 4).every(Number.isFinite)), color: [...light.arrays[3].subarray(0, 3)] };
  };
  await seen(0, 0);
  for (let i = 0; i < 200 && !light.count; i++) {
    await new Promise(r => setTimeout(r, 5));
    await seen(0, 0);
  }
  const [rest, half, full, boost] = [await seen(0, 0), await seen(0.5, 0), await seen(1, 0), await seen(1.45, 1)];
  assert(rest.n > 0 && rest.all && boost.all, `${name}: its engines are lit`);
  assert(rest.bright > 0.15 && rest.bright < 0.45 && rest.bright < half.bright * 0.8 && half.bright < full.bright * 0.75, `${name}: its light goes by its speed`);
  assert(rest.heat < half.heat && half.heat < full.heat && rest.long <= half.long && half.long <= full.long, `${name}: its heat and flame go by its speed`);
  if (u.isFighter) assert(boost.bright > full.bright && boost.long > full.long * 1.3 && boost.long > 0, `${name}: its afterburner stands out`);
  assert(Math.max(...full.color) > 0.99, `${name}: its light has a color`);
  if (Math.min(...full.color) > 0.9) dull.push(name);
}
// It follows what is asked of the engines, not how fast the craft has got: there a fifth of a second after, and down in 0.4.
{
  const [, u0] = [...craft].find(([, u]) => !u.type._sfNoFlames && !!(u.rawModel || getModelData(u.type.str('Space_Model_Name'))));
  for (const own of [true, false]) {
    const u = { type: u0.type, isFighter: true, id: 8, maxSpeed: 100, speed: 100, fstate: { boostBlend: 0 }, world: { starfighterMode: true, time: 0 } },
      asked = own ? { throttle: 1, boost: false } : null,
      run = (secs, each) => {
        let t;
        for (let i = 0; i < Math.round(secs * 60); i++) each?.(1 / 60), light.begin(3, 1 / 60, cam, 1440), (t = light.thrust(u, own, asked));
        return { thrust: t.thrust, boost: t.boost };
      },
      top = run(3).thrust;
    if (own) asked.boost = true;
    const lit = run(0.2, dt => (u.fstate.boostBlend += (1 - u.fstate.boostBlend) * dt * 1.1)).boost,
      all = run(3, dt => (u.fstate.boostBlend += (1 - u.fstate.boostBlend) * dt * 1.1)).boost;
    assert(lit > all * 0.85 && all > 0.4, `the afterburner is lit at once (${lit.toFixed(2)} of ${all.toFixed(2)})`);
    if (own) Object.assign(asked, { throttle: 0, boost: false });
    // (the craft itself takes over a second to slow down)
    const out = run(0.4, dt => ((u.fstate.boostBlend *= 1 - dt * 0.75), (u.speed = Math.max(24, u.speed - 70 * dt))));
    assert(out.boost < 0.05 && out.thrust < top * 0.45, `and the light falls before the craft is slow (${out.boost.toFixed(2)}, ${out.thrust.toFixed(2)})`);
    // A cruise burns as one, and is out as soon as it is let go, however fast the craft still is (with its cruise known, and
    // as a joined page has it, by its speed alone)
    for (const known of [true, false]) {
      if (own) Object.assign(asked, { throttle: 1, boost: false });
      Object.assign(u, { speed: 195, fstate: { boostBlend: 0, ...(known ? { cruise: { speed: 195 } } : {}) } });
      const cruise = run(3).boost;
      assert(cruise > all * 0.85, `a cruise is lit (${cruise.toFixed(2)})`);
      if (own) asked.throttle = 0;
      if (known) u.fstate.cruise.speed = 0;
      const shed = run(0.6, dt => (u.speed -= 62 * dt));
      assert(shed.boost < 0.08, `and out while its speed is shed (${shed.boost.toFixed(2)} at ${u.speed.toFixed(0)}, ${known ? 'cruise known' : 'by its speed'})`);
    }
  }
}
// A part that is the engines' own light by its picture and its place goes out for the game's, whatever it is called; a hangar's
// or a droid's eyes with the same picture stay.
if (GAME === BFC) {
  for (const [file, want] of [['Ev_Acclamator.ALO', ['Cylinder01']], ['RV_VENATOR.ALO', ['M_Venator_Engine_Lights', 'M_Venator_Engine2_Lights']], ['Neutral_CIS_Providence_CarrierDestroyer.ALO', ['Engine_Exhaust_Glow']]]) {
    await preloadModels([file]);
    const data = getModelData(file);
    assert.deepEqual(glowsIn(data, shipNozzles(data, null, file)).sort(), want.sort(), `the glowing parts in the engines of ${file}`);
  }
}
if (dull.length) console.log(`  white: ${dull.join(', ')}`);

console.log(`sf engines ${GAME}: ok (${craft.size} craft, ${ships.size} ships)`);
process.exit(0);
