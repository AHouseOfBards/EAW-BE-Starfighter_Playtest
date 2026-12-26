// What a craft's and a ship's weapons sound like in the Starfighter modes, in the base game and each supported mod that
// is installed: a torpedo or missile never sounds like the craft's guns, an ion-only craft's lasers are its type's
// own, and no gun of a fleet ship is silent where its game has a sound for its kind. Also: a craft's cloak shell is
// not shown until it cloaks. `node tools/test-sf-weapon-sounds.mjs <mod id>` runs one mod.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { openGame } from './megfs.mjs';
import { installMegFetch } from './megfetch.mjs';
import { REMAKES, hasMod, modDirs } from './sf-mods.mjs';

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
  console.log(`sf weapon sounds: ok (${have.join(', ')})`);
  process.exit(0);
}

installMegFetch(openGame(GAME_DIR, modDirs(WORKSHOP, GAME)));
const THREE = await import('../public/vendor/three/build/three.module.js');
const { db, loadGameData } = await import('../public/js/gamedata.js');
await loadGameData();
const { loadMap } = await import('../public/js/ted.js');
const { preloadModels } = await import('../public/js/model.js');
const { dynamicName } = await import('../public/js/game/dynamicmap.js');
const S = await import('../public/js/game/sim.js');
const { seedSim } = await import('../public/js/game/simrandom.js');
const { StarfighterMode } = await import('../public/js/game/sfmode.js');
const F = await import('../public/js/game/sffactions.js');
const { sfOrdnanceSound, sfShipSound, sfGunSound, sfSound } = await import('../public/js/game/sfvoice.js');
const { fireSound, weaponFireSound } = await import('../public/js/game/weaponswap.js');
const { fetchBinary } = await import('../public/js/vfs.js');
const { SND } = await import('../public/js/game/sfflightfeel.js');
const { isGun } = await import('../public/js/game/sfheat.js');
const { sfIonOnly } = await import('../public/js/game/sfdefs.js');

const factions = GAME === 'base' ? ['Rebel', 'Empire', 'Underworld'] : Object.keys(F.SF_SOURCES[GAME].factions);
const fleets = factions.map(F.fleetForFaction);
const known = n => !!n && db.sfx.has(n.trim().toUpperCase());
// (a mod can have the event and none of its recordings, or have emptied its list: then it is silent)
const heard = async n => {
  n = sfSound(n);
  for (const s of (known(n) && db.sfx.get(n.trim().toUpperCase()).list('Samples')) || []) if (await fetchBinary(s, { keep: false })) return true;
  return false;
};

// 1. Every craft's torpedoes and missiles, whatever it is given to fire.
const keys = new Set(fleets.flatMap(f => [...f.roster.map(r => r.key), ...f.aiFighters, ...f.aiBombers]));
const kinds = ['Proj_Ship_Proton_Torpedo_Light', 'Proj_Ship_Proton_Torpedo', 'Proj_Ship_Concussion_Missile'].map(n => db.type(n)).filter(Boolean);
const craft = new Set([...keys].flatMap(k => db.type(k)?.list('Squadron_Units') || []));
for (const n of craft) {
  const t = db.type(n);
  if (!t) continue;
  for (const p of kinds) {
    const s = sfOrdnanceSound(t, p);
    assert(known(sfSound(s)), `${n}: ${p.name} has a sound (${s})`);
    assert(/TORPEDO|MISSILE|ROCKET|BOMB/i.test(s) && s.toUpperCase() !== (t.str('SFXEvent_Fire') || '').toUpperCase(), `${n}: ${p.name} does not sound like its guns (${s})`);
  }
}

// 2. Every ship's guns.
const silent = [];
let ships = 0;
for (const n of new Set(fleets.flatMap(f => Object.values(f.ships || {}).flat().map(e => (Array.isArray(e) ? e[0] : e))))) {
  const t = db.type(n);
  if (!t) continue;
  ships++;
  for (const h of t.list('HardPoints')) {
    const d = db.hardpoint(h),
      proj = d && db.type(d.str('Fire_Projectile_Type'));
    if (!proj) continue;
    const s = sfShipSound(t, { proj, fireSfx: d.str('Fire_SFXEvent') });
    if (/DUMMY|FACING/i.test(proj.name)) continue;
    assert(known(sfSound(s)), `${n}: its ${proj.name} is heard (${s || 'nothing'})`);
    if (!(await heard(s))) silent.push(`${n}: its ${proj.name} (${s})`);
    // (the Covenant's torpedoes are plasma, and sound like it)
    if (!known(d.str('Fire_SFXEvent')) && !/COVN/i.test(proj.name)) assert.equal(/TORPEDO|MISSILE|ROCKET|BOMB/i.test(s), /TORPEDO|MISSILE|ROCKET|BOMB|HOWLER/i.test(proj.name), `${n}: its ${proj.name} sounds its kind (${s})`);
  }
}

// 3. In a battle: every gun of every craft, an ion-only craft's lasers, and a cloak's shell.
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
(w.starfighterMode = new StarfighterMode(w, 'bf2_fleet_battle')).init();
const cloaks = [],
  checked = new Set();
for (const k of keys) {
  const q = w.spawn(db.type(k), w.players[0], 0, 0, 0);
  for (const u of q.fighters || [q]) {
    if (!checked.has(u.type.name)) {
      checked.add(u.type.name);
      const guns = [u.weapon, ...(u.weapons || []), ...(u.hardpoints || []).filter(h => h.isWeapon)].filter(g => g?.proj && !/DUMMY|FACING/i.test(g.proj.name));
      for (const g of guns) {
        // (as the battle asks for it: a gun's in sfguns.js; a missile's or bomb's by the hardpoint's own sound on the host
        // and by the craft's ordnance on a joined page or a battle thread's)
        const asked = isGun(g.proj) ? [sfGunSound(weaponFireSound(u.type, g), g.proj)] : [sfShipSound(u.type, g), sfOrdnanceSound(u.type, g.proj, g)];
        for (const s of asked) if (!(await heard(s))) silent.push(`${u.type.name}: its ${g.proj.name} (${s || 'no sound'})`);
      }
    }
    if (sfIonOnly(u)) {
      const own = sfGunSound(fireSound(u.type, null), w.sfMainLaser(u));
      if (known(own)) assert.equal(w.sfMainLaserSound(u), own, `${u.type.name}: its lasers have its type's own sound`);
      assert(!/TORPEDO|ION_FIRE/i.test(w.sfMainLaserSound(u)), `${u.type.name}: its lasers sound like lasers`);
    }
    if (u.cloakMesh) {
      cloaks.push(u.type.name);
      assert(!u.cloakMesh.visible, `${u.type.name}: its cloak's shell is hidden`);
    }
  }
}
// 4. How each craft and ship dies, how its shots land, and how its hardpoints go.
const said = async (who, n) => n && !(await heard(n)) && silent.push(`${who} (${n})`);
const lands = async (who, p) => p && (await said(`${who}: its ${p.name} landing`, p.str('Projectile_SFXEvent_Detonate')));
for (const n of [...craft, ...new Set(fleets.flatMap(f => F.fleetTypes(f, { command: true })))]) {
  const t = db.type(n);
  if (!t) continue;
  await said(`${n}: its end`, t.str('Death_SFXEvent_Start_Die'));
  await said(`${n}: its end, spinning`, t.str('Spin_Away_On_Death_SFXEvent_Start_Die'));
  for (const p of t.list('Projectile_Types')) await lands(n, db.type(p));
  for (const h of t.list('HardPoints')) {
    const d = db.hardpoint(h);
    if (!d) continue;
    await said(`${n}: a hardpoint's end`, d.str('Death_Explosion_SFXEvent'));
    await lands(n, db.type(d.str('Fire_Projectile_Type')));
  }
}
for (const p of kinds) await lands('a craft', p);
// 5. What the pilot hears of their own craft: hits, warnings, engines, boost.
for (const [what, n] of Object.entries(SND)) if (!(await heard([].concat(n).find(known) || [].concat(n).at(-1)))) silent.push(`${what} (${n})`);
// (nor turned down so far that it may as well be: the Remake has the torpedoes' lock tone at a tenth)
for (const n of [...Object.values(SND).flat(), 'GUI_TOGGLE_ROCKET_ATTACK_ON', 'GUI_Button_Press_2_SFX', 'GUI_Ability_Recharge_SFX', 'GUI_Enemy_Fleet_Alarm']) {
  const ev = db.sfx.get(sfSound(n).trim().toUpperCase());
  if (ev && !(ev.num('Max_Volume', 100) >= 30)) silent.push(`${n} at ${ev.num('Max_Volume', 100)}%`);
}
assert.deepEqual([...new Set(silent)], [], 'nothing a pilot should hear is silent');
if (GAME === 'base' || GAME === BFC) assert(cloaks.includes('TIE_Phantom'), "the TIE Phantom's cloak shell is found");
console.log(`  ${GAME}: ${craft.size} craft, ${ships} ships`);
process.exit(0);
