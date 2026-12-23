// Measures how hard each fleet ship's guns hit a starfighter in the Starfighter modes, and writes the shares that bring
// each class to its target (SHIP_GUN_FIT in public/js/game/sfshipfit.js).
//
//   node tools/sf-measure-guns.mjs measure <base | Workshop id>   measures one game's ships, into OUT
//   node tools/sf-measure-guns.mjs fit                            writes sfshipfit.js from everything in OUT
//
// measure: each ship of each offered faction is held still, alone, against one AI fighter (CRAFT) that circles it
// 500 out from its hull at 150 a second and cannot be killed, ORBITS times around from each of STARTS (radians), with
// the mode's own damage rules. Flash Action's ships are spawned as its stages spawn them; Deep Strike's Starbase and
// convoy transports as that mode sets them up. Where the fighter is relative to the guns can change a ship's damage
// twofold, so it is measured from several starting points. Ordnance is left out. Each row is written with the share
// in force while it was measured (`k`, the table's worked-out share: SHIP_GUN_FIT is set aside while measuring).
// fit: each ship's damage a second at a share of 1 (dmg / k), averaged over its rows, is brought to its class's
// target (TARGET) and kept within SPREAD of the class's middle ship. Games with no rows in OUT keep their entries.
//
// MODES: which of the three to measure (comma separated); fleet_battle, asked for by name, adds the ships Fleet Battle
// fields that Flash Action does not (command ships, dreadnoughts, a cruiser as a capital ship, a raider as an escort).
// FILL=1, for fit: only ships the table lacks are written; those it has keep their shares.
// ORBIT: how far out from the hull the fighter circles (default 500); a game whose guns against craft all reach less
// than that (Humanity's Retaliation's Covenant) is measured closer in. HUG=1: the fighter follows an ellipse ORBIT out
// from the hull's length and beam, not a circle round its longest side. SWR_GAME: the game folder (else the usual Steam ones). SWR_WORKSHOP: the Workshop content folder (else the one beside
// the game). OUT: where the measurements go (default sf-guns in the current folder). CRAFT: the fighter's type.
// The game must be in SF_SOURCES (sffactions.js) with its ship classes in GUNS (sfshipguns.js).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openGame } from './megfs.mjs';
import { modDirs } from './sf-mods.mjs';
import { installMegFetch } from './megfetch.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FIT_FILE = path.join(HERE, '..', 'public', 'js', 'game', 'sfshipfit.js');
const OUT = path.resolve(process.env.OUT || 'sf-guns');
// Each class's gun damage a second to a fighter: what its ships come to.
const TARGET = { corvette: 33, frigate: 8, cruiser: 9, flagship: 10, raider: 15, station: 15, transport: 4 };
const DEEP_STRIKE_CLASSES = new Set(['station', 'transport']);
const HEADER =
  "// Each ship's share of its gun damage to fighters, by game and by its class and type (sfshipguns.js), as measured\n" +
  "// by tools/sf-measure-guns.mjs: a ship's guns at one AI fighter circling it 500 out, from several starting points,\n" +
  "// brought to its class's target and kept within SPREAD of the class's middle ship. A ship that is not here is worked\n" +
  '// out from its guns.\n';
const [cmd, game] = process.argv.slice(2);

if (cmd === 'fit') await fit();
else if (cmd === 'measure' && game) await measure(game);
else {
  console.log('usage: node tools/sf-measure-guns.mjs measure <base | Workshop id>  |  fit');
  process.exit(1);
}

function middleOf(sorted) {
  const n = sorted.length;
  return n % 2 ? sorted[n >> 1] : (sorted[n / 2 - 1] + sorted[n / 2]) / 2;
}

async function fit() {
  const { sfKin } = await import('../public/js/game/sffactions.js');
  const rows = fs.existsSync(OUT) ? fs.readdirSync(OUT).filter(f => /^gunhit-.*\.json$/.test(f)).flatMap(f => JSON.parse(fs.readFileSync(path.join(OUT, f), 'utf8'))) : [];
  if (!rows.length) {
    console.log('no measurements in', OUT);
    process.exit(1);
  }
  const old = fs.readFileSync(FIT_FILE, 'utf8');
  const table = JSON.parse(old.slice(old.indexOf('{'), old.lastIndexOf('}') + 1));
  const spread = +/export const SPREAD = ([\d.]+)/.exec(fs.readFileSync(path.join(HERE, '..', 'public', 'js', 'game', 'sfshipguns.js'), 'utf8'))[1];
  const bySource = new Map();
  for (const r of rows) {
    if (!(r.cls in TARGET) || !(r.k > 0) || r.mode.startsWith('deep_strike') !== DEEP_STRIKE_CLASSES.has(r.cls)) continue;
    const byClass = bySource.get(r.source) || bySource.set(r.source, new Map()).get(r.source);
    const byType = byClass.get(r.cls) || byClass.set(r.cls, new Map()).get(r.cls);
    byType.set(r.type, [...(byType.get(r.type) || []), r.dmg / r.k]);
  }
  for (const [source, byClass] of bySource) {
    const out = {};
    // A relative of another game (SF_SOURCES' kin) writes down only the ships its kin doesn't have, and brings them to
    // what its kin's do here with their own shares.
    const kin = sfKin(source).slice(1);
    const kinShare = key => kin.map(s => table[s]?.[key]).find(v => v !== undefined);
    const known = new Set(kin.flatMap(s => Object.keys(table[s] || {})).map(k => k.split(':')[1]));
    for (const [cls, byType] of byClass) {
      const mean = [...byType].map(([type, l]) => [type, l.reduce((a, b) => a + b, 0) / l.length]).filter(([, v]) => v > 0.2);
      if (!mean.length) continue;
      const sorted = mean.map(([, v]) => v).sort((a, b) => a - b),
        middle = middleOf(sorted),
        kins = mean.filter(([type]) => kinShare(cls + ':' + type) !== undefined).map(([type, v]) => v * kinShare(cls + ':' + type)),
        target = kins.length ? middleOf(kins.sort((a, b) => a - b)) : TARGET[cls];
      for (const [type, v] of mean) if (!known.has(type)) out[cls + ':' + type] = +((target * Math.min(1 + spread, Math.max(1 - spread, v / middle))) / v).toFixed(4);
    }
    if (process.env.FILL === '1') Object.assign(out, table[source]);
    table[source] = Object.fromEntries(Object.entries(out).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
    console.log(source, Object.keys(out).length, 'ships');
  }
  // (games in the order the file has them, new ones after: a Workshop id would otherwise sort before "base")
  const order = [...new Set([...[...old.matchAll(/^ {2}"([^"]+)": \{/gm)].map(x => x[1]), ...Object.keys(table)])];
  const body = order.map(k => `  ${JSON.stringify(k)}: ${JSON.stringify(table[k], null, 2).replace(/\n/g, '\n  ')}`).join(',\n');
  fs.writeFileSync(FIT_FILE, (HEADER + 'export const SHIP_GUN_FIT = {\n' + body + '\n};\n').replace(/\r?\n/g, '\r\n'));
  console.log('wrote', path.relative(process.cwd(), FIT_FILE));
}

async function measure(game) {
  try {
    os.setPriority(os.constants.priority.PRIORITY_LOW);
  } catch {}
  const gameDir =
    process.env.SWR_GAME ||
    ['G:\\Program Files (x86)\\Steam\\steamapps\\common\\Star Wars Empire at War', 'C:\\Program Files (x86)\\Steam\\steamapps\\common\\Star Wars Empire at War', 'D:\\SteamLibrary\\steamapps\\common\\Star Wars Empire at War'].find(p => fs.existsSync(p));
  if (!gameDir) throw new Error('set SWR_GAME to the Empire at War folder');
  const workshop = process.env.SWR_WORKSHOP || path.join(gameDir, '..', '..', 'workshop', 'content', '32470');
  const archive = openGame(gameDir, game === 'base' ? [] : modDirs(workshop, game));
  installMegFetch(archive);
  const THREE = await import('../public/vendor/three/build/three.module.js');
  const { db, loadGameData, skirmishFactions } = await import('../public/js/gamedata.js');
  await loadGameData();
  const { loadMap } = await import('../public/js/ted.js');
  const { preloadModels } = await import('../public/js/model.js');
  const S = await import('../public/js/game/sim.js');
  const { seedSim } = await import('../public/js/game/simrandom.js');
  const { StarfighterMode } = await import('../public/js/game/sfmode.js');
  const F = await import('../public/js/game/sffactions.js');
  const SF = await import('../public/js/game/sfstats.js');
  const SG = await import('../public/js/game/sfshipguns.js');
  const FIT = await import('../public/js/game/sfshipfit.js');
  const { dynamicName } = await import('../public/js/game/dynamicmap.js');
  const source = F.sfSource();
  if ((game === 'base') !== (source === 'base') || (game !== 'base' && source !== game)) throw new Error(`${game} is not in SF_SOURCES, or its files are not in ${workshop}`);
  if (!F.sfOwn(SG.GUNS, source)) throw new Error(`no GUNS row for ${source} in sfshipguns.js`);
  for (const k of Object.keys(FIT.SHIP_GUN_FIT)) delete FIT.SHIP_GUN_FIT[k];

  const nothing = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : nothing), apply: () => undefined });
  const DT = 1 / 30,
    D = +(process.env.ORBIT || 500),
    HUG = process.env.HUG === '1',
    ORBITS = +(process.env.ORBITS || 2),
    STARTS = (process.env.STARTS || '0,1,2.1,3.7,5').split(',').map(Number),
    MODES = (process.env.MODES || 'flash_action,deep_strike:station,deep_strike:convoy').split(',');
  const m = await loadMap(dynamicName('large', 7));
  const facs = skirmishFactions().filter(f => F.sfFactionOffer(f).ok);
  if (!facs.length) throw new Error('no faction this game offers in the Starfighter modes');
  const CRAFT =
    process.env.CRAFT ||
    { base: 'Rebel_X-Wing_Squadron', 1125571106: 'X_Wing_Squadron_Buildable', 1976399102: 'ARC_170_Squadron_Buildable', 1770851727: 'X-Wing_Squadron', 2794270450: 'X-Wing_Squadron', 2712013423: 'Rebel_X-Wing_Squadron', 1397421866: 'R_X_Wing_S' }[source] ||
    F.rosterForFaction(facs[0]).find(r => r.kind === 'multirole')?.key;
  {
    const names = new Set(),
      seen = new Set();
    for (const o of m.objects) {
      S.modelsForType(o.type, null, names, seen);
      const n = o.type.str('Space_Model_Name');
      if (n) names.add(n);
    }
    for (const f of facs) for (const n of F.fleetTypes(F.fleetForFaction(f), { command: true })) if (db.type(n)) S.modelsForType(db.type(n), null, names, seen);
    S.modelsForType(db.type(CRAFT), null, names, seen);
    await preloadModels([...names].filter(Boolean)).catch(e => console.log('preload', e.message));
  }
  function newWorld(facs) {
    S.resetEntityIds();
    seedSim(7);
    const w = new S.World({ scene: new THREE.Scene(), fx: nothing, audio: nothing, map: m });
    Object.assign(w, { modelOpts: { headless: true }, artReady: () => true, fotgAI: true, onEvent: () => {} });
    facs.forEach((f, j) => w.addPlayer(new S.Player(j, w.addTeam(new S.Team(j, f)), { human: false, difficulty: 'medium', color: new THREE.Color(1), name: 'P' + j })));
    return w;
  }
  const entry = e => (Array.isArray(e) ? e[0] : e);
  // Flash Action's stage ships: slot, role and the share of their health they come in with.
  const FLASH = [
    ['escortFrigate', 'escort', 0.9],
    ['frigate', 'frigate', 0.75],
    ['cruiser', 'frigate', 0.9],
    ['capital', 'flagship', 1],
    ['raider', 'raider', 0.85],
    // (a corvette Deep Strike sends to screen its Flagship comes in as a frigate: measured as one too)
    ['escortFrigate', 'frigate', 0.75, 'screen'],
    ['corvette', 'frigate', 0.75, 'screen']
  ];
  // Fleet Battle's: slot, the role it gives such a ship.
  const FLEET = [
    ['command', 'capital'],
    ['dreadnought', 'capital'],
    ['capital', 'capital'],
    ['cruiser', 'capital'],
    ['escortFrigate', 'escort'],
    ['corvette', 'escort'],
    ['raider', 'escort']
  ];
  // The defending side's ships in a fresh battle of `what` (mode or mode:variant), as [place, unit].
  function make(def, what) {
    const atk = facs.find(f => f !== def) || def;
    const w = newWorld([atk, def]);
    const [mode, variant] = what.split(':');
    const fleet = mode === 'fleet_battle';
    const sf = (w.starfighterMode = new StarfighterMode(w, fleet ? 'flash_action' : mode, variant ? { variant, attackerTeam: 0 } : {}));
    sf.init();
    const st = [...sf.teamState.values()].find(s => s.index === 1),
      out = [];
    if (fleet) {
      for (const [slot, role] of FLEET)
        for (const name of new Set(slot === 'raider' ? [st.fleet.raider] : (st.fleet.ships[slot] || []).map(entry))) {
          const u = db.type(name) && sf.spawnCapital(st.owner, name, 0, 0, 0, 1, role, false, { exact: true });
          if (u) out.push([role, u]);
        }
    } else if (mode === 'flash_action') {
      for (const [slot, role, k, place = slot] of FLASH)
        for (const name of new Set(slot === 'raider' ? [st.fleet.raider] : (st.fleet.ships[slot] || []).map(entry))) {
          const u = db.type(name) && sf.spawnCapital(st.owner, name, 0, 0, 0, k, role, false, { exact: true });
          if (u) out.push([place, u]);
        }
    } else if (!variant || sf.variant === variant) {
      for (const u of w.units)
        if (!u.isFighter && u.player === st.owner && u.sfRole) out.push([u === st.target ? 'target ' + sf.variant : u.sfTransport ? 'transport' : u.sfRole, u]);
    }
    return { w, sf, out };
  }
  const isOrdnance = p => /TORP|MISSILE|ROCKET|BOMB/i.test(p?.name || '');
  const rows = [];
  for (const def of facs)
    for (const what of MODES) {
      const seen = new Set();
      let list;
      try {
        list = make(def, what).out;
      } catch (e) {
        console.log('ERR', def, what, e.message);
        continue;
      }
      for (let i = 0; i < list.length; i++) {
        const key = list[i][0] + '|' + list[i][1].type.name;
        if (seen.has(key) || !SG.shipClass(list[i][1])) continue;
        seen.add(key);
        for (const start of STARTS)
          try {
            const { w, sf, out } = make(def, what),
              [place, u] = out[i];
            for (const x of [...w.units])
              if (x !== u) {
                x.dead = true;
                w.removeUnit(x);
              }
            w.units = w.units.filter(x => x === u);
            Object.assign(u, { hyper: null, speed: 0, limbo: false });
            sf.update = () => {};
            const q = w.spawn(db.type(CRAFT), w.players[0], 0, 0, 0);
            SF.normalizeSquadStats(q);
            const f = (q.fighters || [q])[0];
            for (const x of q.fighters || [q]) if (x !== f) x.dead = true;
            if (q.fighters) q.fighters = [f];
            w.units = w.units.filter(x => !x.dead);
            // (the fighter's own moves and guns are this loop's)
            w.sfFireWeapons = () => {};
            Object.assign(f, { hyper: null, spawnProtectUntil: 0, maxHealth: 1e7, health: 1e7, maxShield: 0, shield: 0, shieldRate: 0 });
            w.reveal = true;
            w.fog = false;
            // HUG: an ellipse D out from the hull's length and beam, for short point defence along a long hull
            const RA = HUG ? (u.hitA || 0) + D : Math.max(u.hitA || 0, u.hitB || 0) + D,
              RB = HUG ? (u.hitB || 0) + D : RA,
              R = Math.sqrt((RA * RA + RB * RB) / 2),
              at = { x: u.x, y: u.y, z: u.z || 0, heading: u.heading };
            let dmg = 0;
            const damage = w.damage;
            w.damage = function (t, a, o) {
              const before = t.health,
                r = damage.call(this, t, a, o);
              if (t === f && o?.from === u && !isOrdnance(o.proj)) dmg += Math.max(0, before - t.health);
              return r;
            };
            const secs = (ORBITS * 2 * Math.PI * R) / 150;
            let ang = start;
            for (let n = 0; n < secs * 30; n++) {
              const lx = Math.cos(ang) * RA,
                ly = Math.sin(ang) * RB,
                h = HUG ? at.heading : 0,
                fx = Math.cos(h) * lx - Math.sin(h) * ly,
                fy = Math.sin(h) * lx + Math.cos(h) * ly,
                dir = h + Math.atan2(Math.cos(ang) * RB, -Math.sin(ang) * RA);
              ang += (150 * DT) / Math.hypot(Math.sin(ang) * RA, Math.cos(ang) * RB);
              Object.assign(u, at, { speed: 0 });
              u.health = u.maxHealth;
              Object.assign(f, { x: at.x + fx, y: at.y + fy, z: at.z + 60, heading: dir, pitch: 0, roll: 0, speed: 150 });
              if (f.fstate?.quat) f.fstate.quat.set(0, 0, Math.sin(dir / 2), Math.cos(dir / 2));
              f.health = 1e7;
              w.update(DT);
              if (f.dead || u.dead) break;
            }
            rows.push({ source, mode: what, place, cls: SG.shipClass(u), type: u.type.name, start, k: +SG.gunsVsFighter(u).toFixed(3), dmg: dmg / secs, ...(D !== 500 && { orbit: D }), ...(HUG && { hug: true }) });
          } catch (e) {
            console.log('ERR', def, what, key, start, e.message);
          }
        const mine = rows.filter(r => r.mode === what && r.type === list[i][1].type.name);
        if (mine.length) console.log(`${def} ${what} ${key}: ${(mine.reduce((a, r) => a + r.dmg / r.k, 0) / mine.length).toFixed(1)} a second at a share of 1`);
      }
    }
  fs.mkdirSync(OUT, { recursive: true });
  const file = path.join(OUT, `gunhit-${game}.json`);
  fs.writeFileSync(file, JSON.stringify(rows));
  console.log(rows.length, 'rows to', file);
  process.exit(0);
}
