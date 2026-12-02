// Fleet ships matched by class in the Starfighter modes (sfshipguns.js), in the base game and each supported mod that
// is installed: every fleet ship's shield recharge, hardpoint health and gun range come out within SPREAD of its
// class's, its guns' share against fighters is its measured one, Deep Strike's Starbase is STATION, and a pilot's
// weapons do the class's share to a ship. `node tools/test-sf-shipmatch.mjs <mod id>` runs one mod.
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
const GAME = process.argv[2];
if (!GAME) {
  const { execFileSync } = await import('node:child_process');
  const { fileURLToPath } = await import('node:url');
  const have = ['base', ...['1976399102', '1125571106', '1770851727'].filter(id => fs.existsSync(path.join(WORKSHOP, id)))];
  for (const id of have) execFileSync(process.execPath, [fileURLToPath(import.meta.url), id], { stdio: 'inherit' });
  console.log(`sf ship match: ok (${have.join(', ')})`);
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
const { preloadModels } = await import('../public/js/model.js');
const { dynamicName } = await import('../public/js/game/dynamicmap.js');
const S = await import('../public/js/game/sim.js');
const { seedSim } = await import('../public/js/game/simrandom.js');
const { StarfighterMode } = await import('../public/js/game/starfightermode.js');
const F = await import('../public/js/game/sffactions.js');
const SG = await import('../public/js/game/sfshipguns.js');
const { SHIP_GUN_FIT } = await import('../public/js/game/sfshipfit.js');


const factions = { base: ['Rebel', 'Empire'] }[GAME] || Object.keys(F.SF_SOURCES[GAME].factions).slice(0, 2);
const fleets = factions.map(F.fleetForFaction);
const entry = e => (Array.isArray(e) ? e[0] : e);
const SLOTS = { capital: 'flagship', cruiser: 'frigate', frigate: 'frigate', escortFrigate: 'escort' };
const ships = [...new Set(fleets.flatMap(f => Object.keys(SLOTS).flatMap(s => (f.ships[s] || []).map(e => s + '|' + entry(e)))))].filter(k => db.type(k.split('|')[1]));
const names = new Set(), seen = new Set();
for (const k of ships) S.modelsForType(db.type(k.split('|')[1]), null, names, seen);
await preloadModels([...names].filter(Boolean));
const nothing = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : nothing), apply: () => undefined });
const map = await loadMap(dynamicName('large', 7));
S.resetEntityIds();
seedSim(3);
const w = new S.World({ scene: new THREE.Scene(), fx: nothing, audio: nothing, map });
Object.assign(w, { modelOpts: { headless: true }, artReady: () => true, fotgAI: true, onEvent: () => {} });
const [A] = factions.map((f, i) => w.addPlayer(new S.Player(i, w.addTeam(new S.Team(i, f)), { human: !i, credits: 0, color: new THREE.Color(1), difficulty: 'medium', name: 'P' + i })));
const mode = (w.starfighterMode = new StarfighterMode(w, 'flash_action'));
const within = (v, want, what) => assert.ok(v >= want * (1 - SG.SPREAD) - 0.5 && v <= want * (1 + SG.SPREAD) + 0.5, `${what}: ${v} against ${want}`);
const { isGun } = await import('../public/js/game/sfheat.js');
const isOrd = p => !isGun(p);
let n = 0, fitted = 0;
for (const k of ships) {
  const [slot, name] = k.split('|');
  const u = mode.spawnCapital(A, name, 0, 0, 0, 1, SLOTS[slot], false, { exact: true });
  if (!u) continue;
  const c = SG.shipClass(u);
  assert.ok(c, `${name}: has a class`);
  if (u.maxShield > 0 && SG.MATCH.recharge[c]) within(u.shieldRate, SG.MATCH.recharge[c], `${name} recharge`);
  const parts = u.hardpoints.filter(h => h.destroyable && h.maxHealth > 0);
  if (parts.length && SG.MATCH.hardpoint[c] && parts.every(h => h.maxHealth > 50))
    within(parts.reduce((a, h) => a + h.maxHealth, 0) / parts.length, SG.MATCH.hardpoint[c], `${name} hardpoints`);
  const guns = u.hardpoints.filter(h => h.isWeapon && !isOrd(h.proj));
  if (guns.length) within(Math.max(...guns.map(h => h.range)), SG.MATCH.range[c], `${name} gun range`);
  for (const h of u.hardpoints.filter(h => h.isWeapon && isOrd(h.proj))) assert.ok(h.range <= 1050, `${name}: its missiles keep their own reach`);
  const fit = SHIP_GUN_FIT[F.sfSource()]?.[c + ':' + name];
  if (fit) {
    assert.equal(SG.gunsVsFighter(u), fit, `${name}: its measured share`);
    fitted++;
  }
  w.removeUnit(u);
  n++;
}
assert.ok(n > 5 && fitted > 0, `ships checked (${n}, ${fitted} measured)`);
// a pilot's weapons at each class, hull and shields, whatever the game's tables say; none of a ship's at another
const craft = w.spawn(db.type(fleets[0].roster.find(r => r.kind === 'multirole').key), A, 0, 0, 0);
const pilot = craft.fighters ? craft.fighters[0] : craft;
const laser = pilot.weapon?.proj || pilot.hardpoints.find(h => h.isWeapon && !isOrd(h.proj))?.proj;
for (const [role, row] of [['flagship', SG.ARMOR.flagship], ['escort', SG.ARMOR.corvette]]) {
  const t = { isFighter: false, sfRole: role, type: { name: 'none' } };
  assert.equal(SG.pilotArmor(t, pilot, laser, 'x', false), row.laser[0], `a laser on a ${role}'s hull`);
  assert.equal(SG.pilotArmor(t, pilot, laser, 'x', true), row.laser[1], `and on its shields`);
  assert.equal(SG.pilotArmor(t, { isFighter: false }, laser, 'x', false), null, `a ship's laser on a ${role}`);
}
// Deep Strike's Starbase
const base = { maxHealth: 1, health: 1, maxShield: 1, shield: 1 };
SG.matchStation(base);
assert.deepEqual([base.maxHealth, base.maxShield, base.shieldRate], [SG.STATION.hull, SG.STATION.shield, SG.STATION.recharge]);
console.log(`sf ship match, ${GAME}: ok (${n} ships, ${fitted} measured)`);
process.exit(0);
