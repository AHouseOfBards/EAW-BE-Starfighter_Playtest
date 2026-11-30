import assert from 'node:assert/strict';
import fs from 'node:fs';
import { openGame } from './megfs.mjs';

const GAME_DIR =
  process.env.SWR_GAME ||
  ['G:\\Program Files (x86)\\Steam\\steamapps\\common\\Star Wars Empire at War', 'D:\\SteamLibrary\\steamapps\\common\\Star Wars Empire at War'].find(p =>
    fs.existsSync(p)
  );
assert(GAME_DIR && fs.existsSync(GAME_DIR), 'EaW game install found');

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
const { preloadModels } = await import('../public/js/model.js');
const S = await import('../public/js/game/sim.js');
const { seedSim } = await import('../public/js/game/simrandom.js');
const { starfighterCapabilities, engineNozzlesForUnit } = await import('../public/js/game/starfighterdefs.js');

const maps = [...archive.index.keys()].filter(n => /\\MAPS\\[^\\]*\.TED$/.test(n));
const mapFile = maps.find(n => /_SPACE_PLANET_/.test(n) && /KUAT/.test(n)) || maps.find(n => /SPACE/.test(n));
const map = await loadMap(mapFile.split('\\').pop());

const roster = [
  { name: 'Rebel_X-Wing_Squadron', sFoils: true, torpMax: 6, autoTurret: false, nozzles: 4 },
  { name: 'Y-Wing_Squadron', sFoils: false, torpMax: 12, autoTurret: true, nozzles: 2 },
  { name: 'A_Wing_Squadron', sFoils: false, torpMax: 6, autoTurret: false, nozzles: 2 },
  { name: 'B-Wing_Squadron', sFoils: true, torpMax: 18, autoTurret: false, nozzles: 4 },
  { name: 'Z95_Headhunter_Rebel_Squadron', sFoils: false, torpMax: 8, autoTurret: false, nozzles: 4 },
  { name: 'VWing_Squadron_R', sFoils: false, torpMax: 0, autoTurret: false, nozzles: 1 },
  { name: 'Red_Squadron', sFoils: true, torpMax: 8, autoTurret: false, nozzles: 4 },
  { name: 'Rogue_Squadron_Space', sFoils: true, torpMax: 8, autoTurret: false, nozzles: 4 },
  { name: 'Millennium_Falcon', sFoils: false, torpMax: 10, autoTurret: true, nozzles: 3 },
  { name: 'Slave_I', sFoils: false, torpMax: 12, autoTurret: false, nozzles: 2 },
  { name: 'TIE_Fighter_Squadron', sFoils: false, torpMax: 0, autoTurret: false, nozzles: 2 },
  { name: 'TIE_Interceptor_Squadron', sFoils: false, torpMax: 0, autoTurret: false, nozzles: 2 },
  { name: 'TIE_Bomber_Squadron', sFoils: false, torpMax: 16, autoTurret: false, nozzles: 2 },
  { name: 'TIE_Scout_Squadron', sFoils: false, torpMax: 6, autoTurret: false, nozzles: 2 },
  { name: 'Darth_Vader_TIE_Fighter_Squadron', sFoils: false, torpMax: 6, autoTurret: false, nozzles: 2 },
  { name: 'TIE_Defender_Squadron', sFoils: false, torpMax: 10, autoTurret: false, nozzles: 2 },
  { name: 'TIE_Phantom_Squadron', sFoils: false, torpMax: 0, autoTurret: false, nozzles: 2 },
  { name: 'StarViper_Squadron', sFoils: false, torpMax: 6, autoTurret: false, nozzles: 2 },
  { name: 'Skipray_Squadron', sFoils: false, torpMax: 12, autoTurret: true, nozzles: 2 },
  { name: 'Underworld_Pirate_Fighter_Squadron', sFoils: false, torpMax: 8, autoTurret: false, nozzles: 2 },
  { name: 'IG-2000', sFoils: false, torpMax: 8, autoTurret: false, nozzles: 2 },
  { name: 'Houndstooth', sFoils: false, torpMax: 16, autoTurret: false, nozzles: 2 },
  { name: 'VWing_Squadron_P', sFoils: false, torpMax: 0, autoTurret: false, nozzles: 1 },
  { name: 'Z95_Headhunter_Underworld_Squadron', sFoils: false, torpMax: 6, autoTurret: false, nozzles: 4 },
  { name: 'Underworld_TIE_Defender_Squadron', sFoils: false, torpMax: 10, autoTurret: false, nozzles: 2 }
];

const sqTypes = roster.map(r => {
  const t = db.type(r.name);
  assert(t, `squadron type ${r.name} found`);
  return { ...r, type: t };
});

const names = new Set(),
  seen = new Set();
for (const r of sqTypes) S.modelsForType(r.type, null, names, seen);
await preloadModels([...names].filter(Boolean));

const nothing = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : nothing), apply: () => undefined });
S.resetEntityIds();
seedSim(7);
const w = new S.World({ scene: new THREE.Scene(), fx: nothing, audio: nothing, map });
w.modelOpts = { headless: true };
w.artReady = () => true;
const p0 = w.addPlayer(new S.Player(0, w.addTeam(new S.Team(0, 'Rebel')), { human: true, credits: 0, color: new THREE.Color(0x00ff00) }));

const fireRates = {};
for (const entry of sqTypes) {
  const sq = w.spawn(entry.type, p0, 0, 0, 0);
  const f = sq.isSquad ? sq.fighters[0] : sq;
  assert(f, `fighter spawned for ${entry.name}`);
  const caps = starfighterCapabilities(f);
  assert.equal(caps.hasSFoils, entry.sFoils, `${f.type.name}: hasSFoils expected ${entry.sFoils}`);
  assert.equal(caps.torpMax, entry.torpMax, `${f.type.name}: torpMax expected ${entry.torpMax}`);
  assert.equal(caps.hasAutoTurret, entry.autoTurret, `${f.type.name}: hasAutoTurret expected ${entry.autoTurret}`);
  const nozzles = engineNozzlesForUnit(f, 1);
  assert(nozzles.length >= 1, `${f.type.name}: at least 1 nozzle`);
  const b = f.model.box;
  const maxExt = Math.max(Math.abs(b.min.x), Math.abs(b.max.x), Math.abs(b.min.y), Math.abs(b.max.y), Math.abs(b.min.z), Math.abs(b.max.z)) * f.scale + 4;
  for (const nz of nozzles) {
    assert(Number.isFinite(nz.x) && Number.isFinite(nz.y) && Number.isFinite(nz.z), `${f.type.name}: finite nozzle coords`);
    assert(Math.hypot(nz.x, nz.y, nz.z) <= maxExt, `${f.type.name}: nozzle within model bounds`);
  }
  assert(caps.engColor.length === 3 && caps.engColor.every(c => c >= 0 && c <= 1), `${f.type.name}: valid engColor`);
  // Verify immediate firing works on every single ship within 0.5s.
  sq.direct = S.directState();
  sq.direct.battlefront = true;
  sq.direct.firing = true;
  sq.direct.target = sq.direct.spot;
  sq.direct.spot.x = f.x + 1000;
  sq.direct.spot.y = f.y;
  sq.direct.spot.z = f.z;
  let shots = 0;
  for (let i = 0; i < 15; i++) {
    w.update(1 / 30);
    shots += w.projectiles.length;
  }
  assert(shots > 0, `${f.type.name}: fired live shots immediately within 0.5s`);
  sq.direct = null;
  w.projectiles.length = 0;
  fireRates[entry.name] = caps.fireCd;
  if (sq.isSquad) for (const u of sq.fighters) u.dead = true;
  else sq.dead = true;
}

// Verify class fire-rate ordering: Interceptors faster than X-Wing faster than Bombers
assert(fireRates['A_Wing_Squadron'] < fireRates['Rebel_X-Wing_Squadron'], 'A-Wing fires faster than X-Wing');
assert(fireRates['Rebel_X-Wing_Squadron'] < fireRates['Y-Wing_Squadron'], 'X-Wing fires faster than Y-Wing');
assert(fireRates['B-Wing_Squadron'] < fireRates['Y-Wing_Squadron'], 'B-Wing fires faster than Y-Wing');

console.log('ship registry audit: ok', { ships: sqTypes.length, fireRates });
