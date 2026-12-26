// A cockpit names what its craft carries: the racks and switches of its cabin, its SHIP SYSTEMS screen and the Hangar's
// numbers say the same, for every craft of the base game and of each supported mod that is installed (one process each).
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
const MOD = process.argv[2];
if (!MOD) {
  const { execFileSync } = await import('node:child_process');
  const { fileURLToPath } = await import('node:url');
  for (const id of ['1976399102', '1129810972', '1125571106', '1770851727', '2712013423', '1397421866', '1886416517', '1463042552', ...REMAKES])
    if (hasMod(WORKSHOP, id)) execFileSync(process.execPath, [fileURLToPath(import.meta.url), id], { stdio: 'inherit' });
}

// A canvas that draws nothing and keeps the words written on it.
let words = [];
const pen = () =>
  new Proxy({}, { get: (t, k) => (k in t ? t[k] : k === 'getImageData' ? undefined : k === 'measureText' ? () => ({ width: 10 }) : k === 'fillText' ? s => void words.push(String(s)) : () => ({ addColorStop() {} })), set: (t, k, v) => ((t[k] = v), true) });
globalThis.OffscreenCanvas = class {
  constructor(width, height) {
    const g = pen();
    Object.assign(this, { width, height, getContext: () => g });
  }
};

installMegFetch(openGame(GAME_DIR, MOD ? modDirs(WORKSHOP, MOD) : []));
const store = new Map();
globalThis.sessionStorage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)) };
const { db, loadGameData } = await import('../public/js/gamedata.js');
await loadGameData();
const F = await import('../public/js/game/sffactions.js');
await import('../public/js/game/sfui.js'); // (it tells the cockpits what a craft carries)
const { CockpitView } = await import('../public/js/game/sfcockpitview.js');
const { cabinFor, CABINS } = await import('../public/js/game/sfcockpitcabins.js');
const { makeCabin } = await import('../public/js/game/sfcockpitmake.js');
const { starfighterCapabilities } = await import('../public/js/game/sfdefs.js');
const { altFireOf } = await import('../public/js/game/sfaltfire.js');

const NOT = { missile: /TORPEDO|PROTON/, torpedo: /CONCUSSION|MISSILES/, none: /TORPEDO|PROTON|CONCUSSION|MISSILES/ };
const wrong = [],
  made = new Map();
let craft = 0;
for (const f of MOD ? Object.keys(F.SF_SOURCES[MOD].factions) : ['Rebel', 'Empire', 'Underworld'])
  for (const r of F.fleetForFaction(f).roster) {
    const squad = db.type(r.key),
      t = db.type(squad.list('Squadron_Units')[0]) || squad,
      caps = starfighterCapabilities(t),
      alt = altFireOf(t),
      load = CockpitView.loadOf(t.name),
      cabin = cabinFor(t.name, CockpitView.variantForShip(t.name));
    craft++;
    assert.equal(load, alt || !caps.canTorp ? 'none' : caps.ordnanceKind, `${f} ${r.key}: what its racks are marked with`);
    // its cabin
    if (CABINS[cabin] && !made.has(`${cabin}@${load}`)) {
      words = [];
      makeCabin(cabin, load);
      made.set(`${cabin}@${load}`, words);
    }
    const inCabin = (made.get(`${cabin}@${load}`) || []).filter(w => NOT[load].test(w));
    if (inCabin.length) wrong.push(`${f} ${r.key} (${load}), cabin ${cabin}: ${[...new Set(inCabin)].join(', ')}`);
    // its screen, full and empty
    for (const torpAmmo of load === 'none' ? [0] : [caps.torpMax, 0]) {
      words = [];
      CockpitView.prototype.drawMfdScreens.call({ mfdCtx: pen(), mfdTex: {}, cabin: null }, { fighter: { type: t, hp: 1, maxHp: 1, x: 0, y: 0, z: 0, heading: 0 }, canTorp: caps.canTorp, ordnanceKind: caps.ordnanceKind, altFire: alt, torpAmmo, sfMode: {} });
      const bad = words.filter(w => NOT[load].test(w));
      if (bad.length) wrong.push(`${f} ${r.key} (${load}), screen: ${bad.join(', ')}`);
      if (load !== 'none') assert(words.some(w => w.startsWith(`${load === 'missile' ? 'MISSILES' : 'TORPEDOES'}: ${torpAmmo}`)), `${f} ${r.key}: its screen counts its ${load}s: ${words.join(' | ')}`);
    }
  }
assert.deepEqual(wrong, [], 'every cockpit names what its craft carries');
console.log(`sf cabin load: ok (${MOD || 'base'}: ${craft} craft, ${made.size} cabins)`);
