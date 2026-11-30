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
  const path = String(input);
  if (path.startsWith('api/find?q=')) {
    const re = new RegExp(decodeURIComponent(path.slice(11)), 'i');
    return new Response(JSON.stringify([...archive.index.keys()].filter(n => re.test(n))));
  }
  const key = archive.resolve(decodeURIComponent(path.replace(/^asset\//, '').split('?')[0])),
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

const maps = [...archive.index.keys()].filter(n => /\\MAPS\\[^\\]*\.TED$/.test(n));
const mapFile = maps.find(n => /_SPACE_PLANET_/.test(n) && /KUAT/.test(n)) || maps.find(n => /SPACE/.test(n));
assert(mapFile, 'space map found');
const map = await loadMap(mapFile.split('\\').pop());

const of = f => t =>
  t
    .str('Affiliation')
    .toUpperCase()
    .split(/[,\s]+/)
    .includes(f);
const xwingSq = db.type('REBEL_X_WING_SQUADRON') || [...db.types.values()].find(t => S.isSquadronType(t) && of('REBEL')(t));
const tieSq = db.type('TIE_FIGHTER_SQUADRON') || [...db.types.values()].find(t => S.isSquadronType(t) && of('EMPIRE')(t));
const capShip = db.type('VICTORY_DESTROYER') || [...db.types.values()].find(t => t.tag === 'SpaceUnit' && of('EMPIRE')(t) && !S.isSquadronType(t) && t.num('Max_Speed', 0) > 0);
assert(xwingSq && tieSq && capShip, 'X-Wing, TIE, and Empire capital ship types found');

const names = new Set(),
  seen = new Set();
for (const t of [xwingSq, tieSq, capShip]) S.modelsForType(t, null, names, seen);
await preloadModels([...names].filter(Boolean));

const nothing = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : nothing), apply: () => undefined });
S.resetEntityIds();
seedSim(7);
const w = new S.World({ scene: new THREE.Scene(), fx: nothing, audio: nothing, map });
w.modelOpts = { headless: true };
w.artReady = () => true;
const events = [];
w.onEvent = (name, data) => events.push({ name, data });
w.skirmish = true;
w.fog = false;
w.fotgAI = true;

const rebel = w.addPlayer(new S.Player(0, w.addTeam(new S.Team(0, 'Rebel')), { human: true, credits: 0, color: new THREE.Color(0x00ff00) }));
const empire = w.addPlayer(new S.Player(1, w.addTeam(new S.Team(1, 'Empire')), { human: false, credits: 0, color: new THREE.Color(0xff0000) }));
w.viewer = rebel;

const rSq = w.spawn(xwingSq, rebel, -1200, 0, 0);
const eSq = w.spawn(tieSq, empire, -850, 0, Math.PI);
const eCap = w.spawn(capShip, empire, 1600, 200, Math.PI);
w.recountPop();

// 1. Step 60 ticks of autonomous FotGFlightAI dogfighting
rSq.setOrder({ kind: 'attack', target: eSq });
eSq.setOrder({ kind: 'attack', target: rSq });
for (let i = 0; i < 60; i++) w.update(1 / 30);

const lead = rSq.fighters[0];
assert(lead && !lead.dead, 'X-Wing leader alive after 2s');
assert(lead.fstate.fotg, 'FotGFlightAI state initialized on live EaW fighter');

// 2. Possess X-Wing leader in Battlefront 6DoF mode with pitch, roll, boost, wingman attack
rSq.direct = S.directState();
rSq.direct.battlefront = true;
rSq.direct.pitch = 0.4;
rSq.direct.roll = 0.6;
rSq.direct.boost = true;
rSq.direct.throttle = 1.0;
rSq.direct.wingmanMode = 1;
rSq.direct.target = rSq.direct.spot;
rSq.direct.spot.x = lead.x + Math.cos(lead.heading) * 1200;
rSq.direct.spot.y = lead.y + Math.sin(lead.heading) * 1200;
rSq.direct.spot.z = lead.z;
rSq.direct.firing = true;

const zBefore = rSq.fighters[0].z;
const rollBefore = rSq.fighters[0].roll || 0;
let firedShots = 0;
for (let i = 0; i < 60; i++) {
  const curLead = rSq.fighters[0];
  if (curLead) {
    rSq.direct.spot.x = curLead.x + Math.cos(curLead.heading) * 1200;
    rSq.direct.spot.y = curLead.y + Math.sin(curLead.heading) * 1200;
    rSq.direct.spot.z = curLead.z + Math.sin(curLead.pitch || 0) * 1200;
  }
  w.update(1 / 30);
  if (w.shotRowCount > 0) firedShots = Math.max(firedShots, w.shotRowCount);
}

const activeLead = rSq.fighters[0];
assert(activeLead && !activeLead.dead, 'active X-Wing leader alive');
assert.equal(w.possessedEntityId, activeLead.id, 'possessedEntityId tracks active player X-Wing');
assert(firedShots > 0, 'player X-Wing fired live shots');
// Pitch with a constant roll corkscrews, so whether the craft ends up higher or lower depends on the attitude it
// started from (set by the AI dogfight before it was taken over): only check that it really left its plane.
assert(Math.abs(activeLead.z - zBefore) > 5, `3D pitch moved the craft in Z (${zBefore.toFixed(1)} -> ${activeLead.z.toFixed(1)})`);
assert(Math.abs((activeLead.roll || 0) - rollBefore) > 0.05, 'manual roll updated fighter roll');

// 3. Test Right-Click Proton Torpedo launch on locked target
rSq.direct.firing = false;
rSq.direct.fireTorp = true;
rSq.direct.sFoils = true;
rSq.direct.target = eCap;
const ammoBefore = activeLead.fstate.torpAmmo ?? 6;
w.update(1 / 30);
assert.equal(activeLead.fstate.torpAmmo, ammoBefore - 1, 'Proton torpedo decremented ammo by 1');
assert(events.some(e => e.name === 'sbfTorp' && e.data?.ammo === ammoBefore - 1), 'sbfTorp event emitted with updated ammo');
// Cooldown prevents immediate second torpedo
rSq.direct.fireTorp = true;
w.update(1 / 30);
assert.equal(activeLead.fstate.torpAmmo, ammoBefore - 1, 'Torpedo 4s cooldown prevented immediate double-fire');
rSq.direct.fireTorp = false;

// 4. Test S-Foils sync across wingmen + RTS SPOILER_LOCK preservation + auto-open on enemy contact
rSq.direct.sFoils = false;
w.update(1 / 30);
const spoilerLocked = f => !!f.abilities?.some(a => a.active && a.def.kind === 'SPOILER_LOCK');
assert(spoilerLocked(activeLead), 'Closing S-Foils activates RTS SPOILER_LOCK on leader');
if (rSq.fighters[1]) assert(spoilerLocked(rSq.fighters[1]), 'Closing S-Foils syncs SPOILER_LOCK to wingmen');
// Release player control: RTS squadron keeps SPOILER_LOCK until encountering nearby enemies, then auto-opens.
rSq.direct = null;
w.possessedEntityId = 0;
w.update(1 / 30);
// eSq/eCap are nearby so autonomous RTS squadron auto-opens S-Foils on contact
assert(!spoilerLocked(activeLead), 'Autonomous RTS squadron auto-opens S-Foils upon encountering nearby enemies');

console.log('battlefront live sim: ok', {
  fighter: activeLead.type.name,
  pos: [Math.round(activeLead.x), Math.round(activeLead.y), Math.round(activeLead.z)],
  aiState: rSq.fighters[1]?.fstate?.fotg?.state,
  torpAmmo: activeLead.fstate.torpAmmo
});
