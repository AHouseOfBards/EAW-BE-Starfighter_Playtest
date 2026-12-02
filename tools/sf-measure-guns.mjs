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
// SWR_GAME: the game folder (else the usual Steam ones). SWR_WORKSHOP: the Workshop content folder (else the one beside
// the game). OUT: where the measurements go (default sf-guns in the current folder). CRAFT: the fighter's type.
// The game must be in SF_SOURCES (sffactions.js) with its ship classes in GUNS (sfshipguns.js).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openGame } from './megfs.mjs';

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

if (cmd === 'fit') fit();
else if (cmd === 'measure' && game) await measure(game);
else {
  console.log('usage: node tools/sf-measure-guns.mjs measure <base | Workshop id>  |  fit');
  process.exit(1);
}

function fit() {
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
    for (const [cls, byType] of byClass) {
      const mean = [...byType].map(([type, l]) => [type, l.reduce((a, b) => a + b, 0) / l.length]).filter(([, v]) => v > 0.2);
      if (!mean.length) continue;
      const sorted = mean.map(([, v]) => v).sort((a, b) => a - b),
        n = sorted.length,
        middle = n % 2 ? sorted[n >> 1] : (sorted[n / 2 - 1] + sorted[n / 2]) / 2;
      for (const [type, v] of mean) out[cls + ':' + type] = +((TARGET[cls] * Math.min(1 + spread, Math.max(1 - spread, v / middle))) / v).toFixed(4);
    }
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
  const archive = openGame(gameDir, game === 'base' ? [] : [path.join(workshop, game)]);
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
  const { db, loadGameData, skirmishFactions } = await import('../public/js/gamedata.js');
  await loadGameData();
  const { loadMap } = await import('../public/js/ted.js');
  const { preloadModels } = await import('../public/js/model.js');
  const S = await import('../public/js/game/sim.js');
  const { seedSim } = await import('../public/js/game/simrandom.js');
  const { StarfighterMode } = await import('../public/js/game/starfightermode.js');
  const F = await import('../public/js/game/sffactions.js');
  const SF = await import('../public/js/game/starfighterfleets.js');
  const SG = await import('../public/js/game/sfshipguns.js');
  const FIT = await import('../public/js/game/sfshipfit.js');
  const { dynamicName } = await import('../public/js/game/dynamicmap.js');
  const source = F.sfSource();
  if ((game === 'base') !== (source === 'base') || (game !== 'base' && source !== game)) throw new Error(`${game} is not in SF_SOURCES, or its files are not in ${workshop}`);
  if (!SG.GUNS[source]) throw new Error(`no GUNS row for ${source} in sfshipguns.js`);
  for (const k of Object.keys(FIT.SHIP_GUN_FIT)) delete FIT.SHIP_GUN_FIT[k];

  const nothing = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : nothing), apply: () => undefined });
  const DT = 1 / 30,
    D = 500,
    ORBITS = +(process.env.ORBITS || 2),
    STARTS = (process.env.STARTS || '0,1,2.1,3.7,5').split(',').map(Number),
    MODES = (process.env.MODES || 'flash_action,deep_strike:station,deep_strike:convoy').split(',');
  const m = await loadMap(dynamicName('large', 7));
  const facs = skirmishFactions().filter(f => F.sfFactionOffer(f).ok);
  if (!facs.length) throw new Error('no faction this game offers in the Starfighter modes');
  const CRAFT =
    process.env.CRAFT ||
    { base: 'Rebel_X-Wing_Squadron', 1125571106: 'X_Wing_Squadron_Buildable', 1976399102: 'ARC_170_Squadron_Buildable', 1770851727: 'X-Wing_Squadron' }[source] ||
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
    ['raider', 'raider', 0.85]
  ];
  // The defending side's ships in a fresh battle of `what` (mode or mode:variant), as [place, unit].
  function make(def, what) {
    const atk = facs.find(f => f !== def) || def;
    const w = newWorld([atk, def]);
    const [mode, variant] = what.split(':');
    const sf = (w.starfighterMode = new StarfighterMode(w, mode, variant ? { variant, attackerTeam: 0 } : {}));
    sf.init();
    const st = [...sf.teamState.values()].find(s => s.index === 1),
      out = [];
    if (mode === 'flash_action') {
      for (const [slot, role, k] of FLASH)
        for (const name of new Set(slot === 'raider' ? [st.fleet.raider] : (st.fleet.ships[slot] || []).map(entry))) {
          const u = db.type(name) && sf.spawnCapital(st.owner, name, 0, 0, 0, k, role, false, { exact: true });
          if (u) out.push([slot, u]);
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
            w.fireFighterWeapons = () => {};
            Object.assign(f, { hyper: null, spawnProtectUntil: 0, maxHealth: 1e7, health: 1e7, maxShield: 0, shield: 0, shieldRate: 0 });
            w.reveal = true;
            w.fog = false;
            const R = Math.max(u.hitA || 0, u.hitB || 0) + D,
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
              ang += (150 * DT) / R;
              Object.assign(u, at, { speed: 0 });
              u.health = u.maxHealth;
              Object.assign(f, { x: at.x + Math.cos(ang) * R, y: at.y + Math.sin(ang) * R, z: at.z + 60, heading: ang + Math.PI / 2, pitch: 0, roll: 0, speed: 150 });
              if (f.fstate?.quat) f.fstate.quat.set(0, 0, Math.sin((ang + Math.PI / 2) / 2), Math.cos((ang + Math.PI / 2) / 2));
              f.health = 1e7;
              w.update(DT);
              if (f.dead || u.dead) break;
            }
            rows.push({ source, mode: what, place, cls: SG.shipClass(u), type: u.type.name, start, k: +SG.gunsVsFighter(u).toFixed(3), dmg: dmg / secs });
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
