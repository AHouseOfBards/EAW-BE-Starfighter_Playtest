// What a Starfighter pilot's page shows and plays: which cockpit each craft has, the targeting computers (they agree with
// the HUD's lead ring), the music, and the loading screen's briefings. With the base game, and with each supported mod
// that is installed (one process each: the game data is loaded once per process).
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

const archive = openGame(GAME_DIR, MOD ? modDirs(WORKSHOP, MOD) : []);
installMegFetch(archive);
const store = new Map();
globalThis.sessionStorage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)) };

const { db, loadGameData } = await import('../public/js/gamedata.js');
await loadGameData();
const THREE = await import('../public/vendor/three/build/three.module.js');
const F = await import('../public/js/game/sffactions.js');
const { CockpitView } = await import('../public/js/game/sfcockpitview.js');
const { THEMES, themeNet } = await import('../public/js/game/sfcockpitthemes.js');
const { COCKPITS, cockpitFor, namedCockpit } = await import('../public/js/game/sfcockpitvariants.js');
const { SCOPES, SCOPE_SIZE, SOLUTION_CONE, SOLUTION_RANGE, drawScope, scopeSolution } = await import('../public/js/game/sfcockpitscopes.js');
const { CABINS } = await import('../public/js/game/sfcockpitcabins.js');
const { inSight } = await import('../public/js/game/sfcabinsclay.js');
const { panelAt } = await import('../public/js/game/sfpanels.js');
const { computeLeadPoint, playerLeadPoint } = await import('../public/js/game/sfdogfightai.js');
const M = await import('../public/js/game/sfmusic.js');
const B = await import('../public/js/game/sfbriefing.js');
const { DS_VARIANTS } = await import('../public/js/game/sfmodes.js');

const source = F.sfSource();
assert.equal(source, MOD || 'base');
const factions = MOD ? Object.keys(F.SF_SOURCES[MOD].factions) : ['Rebel', 'Empire', 'Underworld'];

// 1. Every craft the Hangar or the AI flies has a cockpit named for it.
const COCKPIT_OF = {
  'X-Wing': 'rebel_xwing',
  Red_Leader_XWing: 'rebel_xwing',
  'V-wing_Fighter_P': 'rebel_vwing',
  'Z-95_Headhunter_Underworld': 'rebel_z95',
  TIE_Prototype: 'tie_advanced',
  TIE_Scout: 'tie_standard',
  TIE_Defender_Underworld: 'tie_defender',
  Pirate_Fighter: 'zann_pirate',
  Slave_I: 'slave1',
  Millennium_Falcon: 'rebel_falcon',
  'IG-2000': 'zann_ig2000',
  // a mod's interceptors are no TIE Interceptors, and a name with those letters in it is no TIE
  Mankvim: 'gen_separatist',
  Dunelizard_Interceptor: 'gen_hutt',
  Krssis_Interceptor: 'gen_chiss',
  Eta2_Actis: 'tie_interceptor',
  Vulture_Droid: 'gen_droid',
  TIE_Avenger: 'tie_advanced'
};
for (const [name, id] of Object.entries(COCKPIT_OF)) assert.equal(cockpitFor(name), id, `${name}'s cockpit`);
assert.equal(namedCockpit('Patient_Fighter'), null, 'TIE is matched as a word');
assert.equal(cockpitFor(''), 'rebel_xwing');
let craft = 0;
for (const f of factions) {
  const fleet = F.fleetForFaction(f);
  for (const key of new Set([...F.rosterForFaction(f).map(r => r.key), ...fleet.aiFighters, ...fleet.aiBombers])) {
    const sq = db.type(key),
      lead = db.type(sq.list('Squadron_Units')[0]) || sq;
    assert(COCKPITS.includes(namedCockpit(lead.name)), `${f}: ${lead.name} has a cockpit named for it`);
    craft++;
  }
}

// 2. The targeting computers: one for every cockpit, no two alike, showing the point the HUD's lead ring does.
assert.deepEqual(Object.keys(SCOPES).sort(), [...COCKPITS].sort(), 'every cockpit has its own screen');
{
  const proj = { num: (k, d) => (k === 'Max_Speed' ? 20 : d) };
  const fighter = { x: 100, y: -50, z: 20, heading: 0.7, pitch: 0.1, roll: 0.4, weapon: { proj } };
  const eye = { x: fighter.x, y: fighter.y, z: fighter.z };
  // the ship's orientation, as chaseview.js has it
  const { heading: h, pitch: p, roll: r } = fighter;
  const fwd = new THREE.Vector3(Math.cos(h) * Math.cos(p), Math.sin(h) * Math.cos(p), Math.sin(p));
  const up = new THREE.Vector3(
    -Math.cos(h) * Math.sin(p) * Math.cos(r) - Math.sin(h) * Math.sin(r),
    -Math.sin(h) * Math.sin(p) * Math.cos(r) + Math.cos(h) * Math.sin(r),
    Math.cos(p) * Math.cos(r)
  );
  const right = new THREE.Vector3().crossVectors(fwd, up);
  const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(right, up, fwd.clone().negate()));
  const at = (ahead, side, above) => fwd.clone().multiplyScalar(ahead).addScaledVector(right, side).addScaledVector(up, above).add(eye);
  const target = (pos, more = {}) => ({ x: pos.x, y: pos.y, z: pos.z, heading: h, pitch: p, roll: r, speed: 0, isFighter: true, hitRadius: 10, type: { name: 'TIE_Fighter' }, ...more });
  const solve = (t, hp) => scopeSolution({ fighter, target: t, targetHp: hp }, eye, q);

  let s = solve(target(at(800, 0, 0)));
  assert(Math.hypot(s.lead.x, s.lead.y) < 0.5 && s.on, 'dead ahead and still: in the middle, with a solution');
  assert(s.facing < -0.99 && s.fwd.z < -0.99, 'flying away from us');
  s = solve(target(at(800, 120, 0)));
  assert(s.mark.x > 10 && Math.abs(s.mark.y) < 0.5, 'off to the right shows on the right, however the ship is rolled');
  s = solve(target(at(800, 0, 120)));
  assert(s.mark.y < -10 && Math.abs(s.mark.x) < 0.5, 'above shows above');
  assert(solve(target(at(-800, 5, 0))).mark.out, 'behind is off the screen');
  s = solve(target(at(-800, 0, 0)));
  assert(s.facing > 0.99, 'behind us and flying our way: facing us');
  assert(Math.abs(Math.hypot(s.mark.x, s.mark.y)) > 50, 'dead behind still says which way to turn');
  // a target crossing: the mark runs ahead of it, the way it is pointing
  const cross = target(at(800, 0, 0), { heading: Math.atan2(right.y, right.x), pitch: Math.asin(right.z), speed: 200 });
  s = solve(cross);
  assert(s.lead.x > s.mark.x + 10 && s.fwd.x > 0.99, 'the mark is ahead of a target flying to the right, and so is its nose');
  assert(!s.on, 'and aiming at the target itself is no solution');
  // the same point as the HUD's ring, from the same sum, for a craft and for a hardpoint
  const out = playerLeadPoint(fighter, cross, null, {}),
    sum = computeLeadPoint(fighter, cross, 20 * 30 * 1.55, {});
  assert.deepEqual(out, sum);
  const v = new THREE.Vector3(out.x, out.y, out.z).sub(eye).applyQuaternion(q.clone().invert());
  assert(Math.abs(Math.atan2(Math.hypot(v.x, v.y), -v.z) - s.lead.off) < 1e-6, 'the screen shows that point');
  const hp = { alive: true, worldPos: o => Object.assign(o, at(700, 60, 0)) };
  assert(solve(target(at(700, 0, 0)), hp).lead.x > 5, 'a locked hardpoint is what it aims at');
  assert(Math.abs(solve(target(at(700, 0, 0)), { ...hp, alive: false }).lead.x) < 0.5, 'until it is destroyed');
  // the solution is the cone and range the guns settle on a target in
  const off = a => solve(target(at(800 * Math.cos(a), 800 * Math.sin(a), 0))).on;
  assert(off(SOLUTION_CONE * 0.98) && !off(SOLUTION_CONE * 1.02), 'inside the cone only');
  const far = d => solve(target(at(d, 0, 0))).on;
  assert(far(SOLUTION_RANGE) && !far(SOLUTION_RANGE + 50), 'and in range only');
  assert.equal(solve(null), null);
  const torp = more => scopeSolution({ fighter, target: target(at(800, 0, 0)), ...more }, eye, q).torp;
  assert.equal(torp({ torpedoLock: 0 }), null, 'no torpedo light without a torpedo that could lock on');
  assert.deepEqual([0, 1, 2].map(l => torp({ torpInRange: true, torpedoLock: l })), [0, 0.5, 1], 'else how far it has locked on');
  assert.equal(scopeSolution({ fighter: { ...fighter, hyper: {} }, target: target(at(500, 0, 0)) }, eye, q), null, 'blank in hyperspace');

  // Each screen draws in every state, with a pen that writes down what it is told.
  const pen = log =>
    new Proxy(
      {},
      {
        get: (t, k) => (k in t ? t[k] : (...a) => (log.push(k + a.map(n => (typeof n === 'number' ? Math.round(n) : n)).join()), k === 'createRadialGradient' ? { addColorStop() {} } : undefined)),
        set: (t, k, v) => ((t[k] = v), log.push(k + v), true)
      }
    );
  const looks = new Set();
  const states = [null, solve(cross), solve(target(at(800, 0, 0))), solve(target(at(-600, 300, 0))), solve(target(at(1500, 0, 0), { heading: h + Math.PI, pitch: -p, type: { name: 'X-Wing' } })), solve(target(at(900, 50, 0), { isFighter: false }))];
  for (const [id, st] of Object.entries(SCOPES))
    for (const style of st.pair ? [st, st.pair] : [st]) {
      for (const sol of states) {
        const log = [];
        drawScope(pen(log), style, sol, 1.5, 0.3);
        assert(log.length > 10 && !log.some(l => /NaN|undefined/.test(l)), `${id} draws`);
        if (!sol) looks.add(log.join(';'));
      }
      const on = [],
        not = [];
      drawScope(pen(on), style, states[2], 0, 0);
      drawScope(pen(not), style, { ...states[2], on: false }, 0, 0);
      if (style !== st.pair) assert(on.join() !== not.join(), `${id} shows a solution`);
      // the torpedoes' light: apart from the guns' solution, on the aiming screen, and only while there is a torpedo to lock
      const light = torp => {
        const log = [];
        drawScope(pen(log), style, { ...states[2], torp }, 0, 0);
        return (log.join(';').match(/IN RANGE|LOCKING|LOCKED/) || [''])[0];
      };
      assert.deepEqual([null, 0, 0.5, 1].map(light), style === st.pair ? ['', '', '', ''] : ['', 'IN RANGE', 'LOCKING', 'LOCKED'], `${id}: the torpedoes' light`);
    }
  assert.equal(looks.size, Object.keys(SCOPES).length + 1, 'no two screens look alike');
  assert.equal(SCOPE_SIZE, 256);
}

// Nothing outside the ship shows inside its cabin. Whichever way a pilot looks in a theme's cockpit there is a wall or
// a window, and nothing outside shows but through a window. Its screens are drawn for the pilot looking at them only.
if (!MOD) {
  let drawn = 0;
  const pen = () =>
    new Proxy({}, { get: (t, k) => (k in t ? t[k] : k === 'measureText' ? () => ({ width: 1 }) : () => (drawn++, { addColorStop() {} })), set: (t, k, v) => ((t[k] = v), true) });
  globalThis.document = { createElement: () => ({ width: 1, height: 1, getContext: (c => () => c)(pen()) }) };
  const named = CockpitView.variantForShip;
  CockpitView.variantForShip = n => n;
  // What the pilot, whose eye is at the origin, sees first that way. A cabin has tens of thousands of faces, so each is
  // kept as the cone it fills in the view, and only those the look falls in are met.
  const faces = meshes => {
    const T = [],
      cones = [];
    for (const m of meshes) {
      const at = m.geometry.attributes.position,
        ix = m.geometry.index,
        n = ix ? ix.count : at.count,
        side = [].concat(m.material)[0].side;
      for (let i = 0; i < n; i += 3) {
        const [a, b, c] = [0, 1, 2].map(q => new THREE.Vector3().fromBufferAttribute(at, ix ? ix.getX(i + q) : i + q).applyMatrix4(m.matrixWorld)),
          mid = a.clone().add(b).add(c).divideScalar(3),
          l = mid.length(),
          r = Math.max(mid.distanceTo(a), mid.distanceTo(b), mid.distanceTo(c));
        T.push({ a, b, c, m, side });
        cones.push(...mid.divideScalar(l || 1).toArray(), r >= l ? -2 : Math.sqrt(1 - (r / l) ** 2) - 1e-5);
      }
    }
    const C = Float32Array.from(cones),
      ray = new THREE.Ray(new THREE.Vector3(), new THREE.Vector3()),
      p = new THREE.Vector3();
    return dir => {
      ray.direction.copy(dir);
      let best = null,
        far = 30;
      const { x, y, z } = dir;
      for (let i = 0, j = 0; i < T.length; i++, j += 4) {
        if (x * C[j] + y * C[j + 1] + z * C[j + 2] < C[j + 3]) continue;
        const t = T[i];
        const hit = t.side === THREE.BackSide ? ray.intersectTriangle(t.c, t.b, t.a, true, p) : ray.intersectTriangle(t.a, t.b, t.c, t.side !== THREE.DoubleSide, p);
        if (hit && p.length() < far) (far = p.length()), (best = { object: t.m, point: p.clone() });
      }
      return best;
    };
  };
  const N = 6000,
    dirs = [...Array(N)].map((_, i) => {
      const y = 1 - (2 * i + 1) / N,
        a = i * 2.399963229728653;
      return new THREE.Vector3(Math.cos(a) * Math.sqrt(1 - y * y), y, Math.sin(a) * Math.sqrt(1 - y * y));
    });
  for (const id of new Set([...COCKPITS, ...Object.keys(CABINS)])) {
    const v = new CockpitView();
    v.buildProceduralCockpit(id);
    v.root.updateMatrixWorld(true);
    // the HUD's markers keep off the panels: the aim and the sky are clear, the instruments are not
    v.root.visible = true;
    const eye = new THREE.PerspectiveCamera(55, 21 / 9, 0.12, 1000);
    eye.updateMatrixWorld(true);
    for (const y of [0.1, 0.3, 0.5]) assert(!panelAt(v, eye, 0.5, y), `${id}: a marker shows at ${y} down the view`);
    assert(panelAt(v, eye, 0.5, 0.92), `${id}: no marker shows over the panels`);
    v.procedural.traverse(o => {
      if (!o.userData.screen) return;
      const p = o.getWorldPosition(new THREE.Vector3()).project(eye);
      assert(panelAt(v, eye, (p.x + 1) / 2, (1 - p.y) / 2), `${id}: no marker shows over the targeting computer`);
      // (nor while the craft moves: the cabin has its new place before its meshes do)
      v.panels.clear();
      v.root.position.x += 40;
      eye.position.x += 40;
      eye.updateMatrixWorld(true);
      assert(panelAt(v, eye, (p.x + 1) / 2, (1 - p.y) / 2), `${id}: a moving craft shows a marker over the targeting computer`);
      v.root.position.x -= 40;
      eye.position.x -= 40;
      eye.updateMatrixWorld(true);
      v.panels.clear();
      // (nor when speed has widened the view of the world, which the cockpit does not follow)
      const wide = eye.clone();
      wide.fov = eye.fov + 16;
      wide.updateProjectionMatrix();
      assert(panelAt(v, wide, (p.x + 1) / 2, (1 - p.y) / 2, eye.fov), `${id}: no marker shows over the targeting computer at speed`);
    });
    // (nor over a cabin's live screens, which are drawn over openings in its boards)
    if (v.cabin) {
      const pos = v.cabin.screens.attributes.position;
      for (let i = 0; i < pos.count; i += 4) {
        const mid = new THREE.Vector3();
        for (let k = 0; k < 4; k++) mid.add(new THREE.Vector3().fromBufferAttribute(pos, i + k).multiplyScalar(0.25));
        const up = Math.asin(mid.y / mid.length()) * (180 / Math.PI);
        if (up > -7) continue;
        const p = v.root.localToWorld(mid).project(eye);
        if (p.z < 1) assert(panelAt(v, eye, (p.x + 1) / 2, (1 - p.y) / 2), `${id}: no marker shows over screen ${i / 4}`);
      }
    }
    const meshes = [];
    v.procedural.traverse(o => o.isMesh && !o.userData.glass && meshes.push(o));
    // (the cabins of the kit have their panes to tell a window by, and many more faces: fewer ways are looked in)
    const panes = v.procedural.children.filter(o => o.userData.glass);
    assert.equal(panes.length, CABINS[id] ? 1 : 0);
    assert(meshes.some(m => m.userData.exterior), `${id} has a hull outside`);
    const T = THEMES[id];
    const open = [];
    if (T && !panes.length) {
      const { pts, win } = themeNet(T),
        p = q => new THREE.Vector3(...q),
        n = T.sides;
      for (let j = 1; j < n - 1; j++) open.push([pts[0][0], pts[0][j], pts[0][j + 1]].map(p));
      win.forEach((row, i) =>
        row.forEach((w, j) => {
          const k = (j + 1) % n;
          if (w) open.push([pts[i][j], pts[i + 1][j], pts[i + 1][k]].map(p), [pts[i][j], pts[i + 1][k], pts[i][k]].map(p));
        })
      );
      assert(win.flat().some(Boolean), `${id} has side windows`);
    }
    const first = faces(meshes),
      out = faces(panes);
    const pod = id.startsWith('tie_') && id !== 'tie_phantom',
      at = new THREE.Vector3(),
      look1 = new THREE.Ray();
    for (const d of panes.length ? dirs.filter((_, i) => i % 4 === 0) : dirs) {
      look1.direction.copy(d);
      // (a cabin that was grown leaves out what lies where his head never turns)
      if (CABINS[id]?.look?.grown && !inSight(d.x, d.y, d.z)) continue;
      const hit = first(d);
      const say = `${id}, looking ${d.toArray().map(x => x.toFixed(2))}`;
      if (hit?.object.userData.exterior) {
        const { x, y, z } = hit.point;
        const inside = pod ? z > -0.5 && Math.hypot(x, y) < 0.72 : Math.abs(x) < 0.56 && y > -0.52 && y < 0.42 && z > -0.6 && z < 0.5;
        assert(!inside, `${say}: the hull comes into the cabin at ${[x, y, z].map(n => n.toFixed(2))}`);
        if (pod && !panes.length) assert(z < -0.5, `${say}: the hull shows through the pod`);
      }
      if (panes.length && (!hit || hit.object.userData.exterior)) assert(out(d), `${say}: ${hit ? 'the hull shows through the wall' : 'a gap'}`);
      if (T && !panes.length && (!hit || hit.object.userData.exterior)) assert(open.some(t => look1.intersectTriangle(...t, false, at)), `${say}: ${hit ? 'the hull shows through the wall' : 'a gap'}`);
    }
  }
  CockpitView.variantForShip = named;

  const v = new CockpitView(),
    cam = new THREE.PerspectiveCamera(),
    scene = new THREE.Scene(),
    q = new THREE.Quaternion();
  const fighter = { x: 0, y: 0, z: 0, heading: 0, pitch: 0, roll: 0, speed: 100, maxShield: 1, shield: 1, maxHealth: 1, health: 1, player: {} };
  const state = { fighter, target: null, world: { units: [] }, throttle: 1 };
  const look = (first, dt = 0.2) => {
    const was = drawn;
    v.update(cam, first, 0, 0, dt, scene, q, 0, 'X-Wing', 0, 0, state);
    return drawn - was;
  };
  look(true);
  assert(look(true) > 0, 'a pilot in the cockpit has working screens');
  look(false);
  for (let i = 0; i < 5; i++) assert.equal(look(false), 0, 'from outside the ship, none of them is drawn');
}

// 3. Music: every faction has themes whose files are there, and battle music has none of them.
const musicFiles = new Set([...archive.index.keys()].filter(n => /\.MP3$/i.test(n)).map(n => n.split(/[\\/]/).pop().toUpperCase()));
const there = f => musicFiles.has(f.toUpperCase());
for (const f of factions) {
  const t = M.themesOf(f);
  assert(t.start.filter(there).length >= (MOD ? 1 : 3), `${f}: themes to start with (${t.start.filter(there).length} of ${t.start.length})`);
  assert(t.win.filter(there).length >= 1, `${f}: a theme to win with`);
  const missing = [...new Set([...t.start, ...t.win])].filter(x => !there(x));
  if (missing.length) console.log(`  ${MOD || 'base'} ${f}: not in the files, skipped: ${missing.join(', ')}`);
}
{
  const battle = M.battleTracks([factions[0], factions[1]]);
  assert(battle.length >= 3 && battle.filter(there).length >= 3, `battle music (${battle.length})`);
  const themes = new Set([factions[0], factions[1]].flatMap(f => [...M.themesOf(f).start, ...M.themesOf(f).win]).map(f => f.toUpperCase()));
  assert(battle.every(f => !themes.has(f.toUpperCase())), 'none of it is a faction theme');
  const heroes = new Set(Object.values(M.SF_HERO_THEMES).flat().map(f => f.toUpperCase()));
  assert(battle.every(f => !heroes.has(f.toUpperCase())), "or a Hero's");

  // A battle from start to end, as one pilot's page plays it.
  const plays = [];
  const audio = { music: {}, missingMusic: new Set(), setPlaylist: (files, fade, once) => plays.push({ files, once }) };
  const teams = [0, 1].map(id => ({ id, factionName: factions[id] }));
  const world = { time: 0, teams, starfighterMode: { matchLive: false }, lastViewerCombat: -1e9 };
  const m = new M.SfMusic({ world, human: { factionName: factions[1], team: teams[1] } }, audio);
  assert(!plays.length, 'nothing while the battle loads');
  m.update();
  assert(m.state === 'theme' && plays[0].once && M.themesOf(factions[1]).start.includes(plays[0].files[0]), "it starts with the pilot's own faction's theme");
  world.time = 200;
  m.update();
  assert.equal(m.state, 'theme', 'which lasts through the Hangar');
  world.starfighterMode.matchLive = true;
  m.update();
  world.time = world.lastViewerCombat = 220;
  m.update();
  assert.equal(m.state, 'theme', 'and the start of the battle');
  world.time = 232;
  m.update();
  assert(m.state === 'battle' && !plays.at(-1).once, 'then battle music');
  const [key, list] = Object.entries(M.SF_HERO_THEMES)[0];
  m.onEvent('sfPhaseBanner', { kind: 'hero_arrival', heroKey: key });
  assert(m.state === 'hero' && list.includes(plays.at(-1).files[0]), "a Hero's arrival, on either side, plays the Hero's theme");
  m.onEvent('sfPhaseBanner', { kind: 'hero_arrival', heroKey: 'Red_Squadron' });
  assert(list.includes(plays.at(-1).files[0]), 'which another cannot cut short at once');
  for (const team of teams) {
    world.time += 21;
    if (team.id) m.onEvent('sfPlayerSpawned', { entry: { key: 'X', hero: true }, player: { team } });
    else m.onEvent('sfPhaseBanner', { kind: 'hero_arrival', heroKey: 'X', attackerTeamId: team.id });
    assert(m.state === 'hero' && M.themesOf(team.factionName).start.includes(plays.at(-1).files[0]), "a Hero with no theme has their own faction's");
  }
  // (a Hero's return plays nothing again)
  world.time += 21;
  const was = plays.length;
  m.onEvent('sfPhaseBanner', { kind: 'hero_arrival', heroKey: 'X', attackerTeamId: 0 });
  assert.equal(plays.length, was, "a Hero's theme plays on their first arrival only");
  // (nor does one whose file is missing go without)
  world.time += 21;
  for (const f of list) audio.missingMusic.add(f.toUpperCase());
  m.onEvent('sfPhaseBanner', { kind: 'hero_arrival', heroKey: key, attackerTeamId: 0 });
  assert(!list.includes(plays.at(-1).files[0]) && M.themesOf(factions[0]).start.includes(plays.at(-1).files[0]));
  audio.missingMusic.clear();
  world.time += 61;
  m.update();
  assert.equal(m.state, 'battle', 'and then the battle music again');
  m.end(teams[0]);
  assert(m.state === 'end' && M.themesOf(factions[0]).win.includes(plays.at(-1).files[0]), "everyone hears the winners' theme");
  const n = plays.length;
  m.onEvent('sfPhaseBanner', { kind: 'hero_arrival', heroKey: key });
  m.update();
  m.end(teams[1]);
  assert.equal(plays.length, n, 'to the end');
  const firsts = new Set();
  let last = null;
  for (let i = 0; i < 30; i++) {
    const a = m.choose('test', ['a', 'b', 'c'])[0];
    assert.notEqual(a, last, 'the same theme is not played twice running');
    firsts.add((last = a));
  }
  assert.equal(firsts.size, 3);
}

// 4. Briefings: three for every mode, target and side, with every word filled in.
const KEYS = ['flash_action', 'bf2_fleet_battle', 'flight_academy', ...Object.keys(DS_VARIANTS).flatMap(v => [`deep_strike:${v}:attack`, `deep_strike:${v}:defend`])];
assert.deepEqual(Object.keys(B.BRIEFINGS).sort(), KEYS.sort());
for (const id of Object.keys(F.SF_FACTIONS)) assert(B.SF_ADJECTIVES[id], `${id} has an adjective`);
const setupOf = (a, b, more) => ({ teamFactions: [a, b], players: [{ human: true, team: 0 }, { human: false, team: 1 }], ...more });
for (const [key, texts] of Object.entries(B.BRIEFINGS)) {
  assert.equal(new Set(texts).size, 3, `${key}: three texts`);
  for (const a of factions)
    for (const b of factions)
      for (const place of ['Kuat', 'The Maw', ''])
        for (const text of texts) {
          const s = B.fillBriefing(text, setupOf(a, b), place);
          assert(!/[{}!—]|undefined|\bwarp/.test(s), `${key}: ${s}`);
          assert(!/\b[Aa] [AEIOUaeiou]|\b[Aa]n [^AEIOUaeiou]/.test(s), `${key}: a or an: ${s}`);
          assert(!/near in|near The|Rebellion|\bEmpire (convoy|fleet|flagship|starbase|squadrons)/.test(s), `${key}: ${s}`);
          assert(/(^|[.] )[a-z]/.test(s) === false, `${key}: sentences start with a capital: ${s}`);
          // (under a title with the map's own name it names no place)
          const unplaced = B.fillBriefing(text, setupOf(a, b), '', 'on', true);
          assert(!/deep space|[{}]| [ .,]|\b(is|are) (with|[.,])/.test(unplaced), `${key}: ${unplaced}`);
          if (key === 'flight_academy') assert(!/near|deep space/.test(s), `${key}: names no place: ${s}`);
          else if (/:ground:/.test(key)) assert(s.includes(place ? 'on ' + place.replace('The', 'the') : 'on the planet below'), `${key}: says where: ${s}`);
          else assert(s.includes(place ? 'near ' + place.replace('The', 'the') : 'in deep space'), `${key}: says where: ${s}`);
        }
}
if (!MOD) {
  const ds = (me, more = {}) => setupOf('Rebel', 'Empire', { starfighterMode: 'deep_strike', sfOptions: { attackerTeam: 0, variant: 'convoy' }, players: [{ human: true, team: me }], ...more });
  assert.equal(B.sfBriefing(ds(0), 'Kamino', '', () => 0).title, 'Deep Strike: Convoy Escort at Kamino');
  assert.equal(B.sfBriefing(setupOf('Rebel', 'Empire', { starfighterMode: 'bf2_fleet_battle' }), 'Kuat').title, 'Fleet Battle at Kuat');
  assert.equal(B.sfBriefing(setupOf('Rebel', 'Empire', { starfighterMode: 'flash_action' }), '', 'Asteroid Rush').title, 'Flash Action at Asteroid Rush');
  assert(!/deep space/.test(B.sfBriefing(setupOf('Rebel', 'Empire', { starfighterMode: 'flash_action' }), '', 'Asteroid Rush').text));
  assert(/deep space/.test(B.sfBriefing(setupOf('Rebel', 'Empire', { starfighterMode: 'flash_action' })).text));
  assert.equal(B.sfBriefing(setupOf('Rebel', 'Empire', {}), 'Kuat'), null, 'an ordinary battle keeps its own');
  assert.equal(B.sfBriefing(setupOf('Rebel', 'Empire', { starfighterMode: 'flight_academy' }), 'Kuat').title, 'Flight Academy');
  const convoy = B.BRIEFINGS['deep_strike:convoy:attack'][0];
  assert(B.fillBriefing(convoy, ds(0), 'Kamino').startsWith('An Imperial convoy is alone near Kamino.'));
  assert(B.fillBriefing(convoy, ds(1), 'Kamino').startsWith('A Rebel convoy is alone near Kamino.'));
  assert(B.fillBriefing(convoy, setupOf('Rebel', 'Rebel'), 'Kuat').startsWith('A rival Rebel convoy'));
  assert.equal(B.briefingKey(ds(0)), 'deep_strike:convoy:attack');
  assert.equal(B.briefingKey(ds(1)), 'deep_strike:convoy:defend');
  // a pilot in someone else's battle is the one with this page's peer number
  const joined = ds(0, { sfNet: { role: 'client', me: 4 }, sfNetPlayers: [{ human: true, peer: 0, team: 0 }, { human: true, peer: 4, team: 1 }] });
  assert.equal(B.briefingKey(joined), 'deep_strike:convoy:defend');
  let last = null;
  const seen = new Set();
  for (let i = 0; i < 40; i++) {
    const { text } = B.sfBriefing(ds(0), 'Kuat');
    assert.notEqual(text, last, 'never the same text twice running');
    seen.add((last = text));
  }
  assert.equal(seen.size, 3, 'and all three come up');

  // Deep Strike's target is picked before the battle loads: by everyone alike from the seed, and by the host alone.
  const rolled = new Set();
  for (let seed = 1; seed < 60; seed++) {
    const a = { ...ds(0), sfOptions: { attackerTeam: 1 }, seed },
      b = { ...ds(1), sfOptions: { attackerTeam: 1 }, seed };
    await B.chooseVariant(a);
    await B.chooseVariant(b);
    assert(DS_VARIANTS[a.sfOptions.variant] && a.sfOptions.attackerTeam === 1);
    assert.equal(a.sfOptions.variant, b.sfOptions.variant);
    rolled.add(a.sfOptions.variant);
  }
  assert.equal(rolled.size, 3, 'every target comes up');
  const kept = ds(0);
  await B.chooseVariant(kept);
  assert.equal(kept.sfOptions.variant, 'convoy', 'a set-up that names one keeps it');
  const client = { ...ds(0), sfOptions: { attackerTeam: 0 }, sfNet: { role: 'client' } };
  await B.chooseVariant(client);
  assert.equal(client.sfOptions.variant, undefined, "a joining page takes the host's");
  // pages that load the next battle together brief their pilots on the same target, from its seed
  for (const seed of [3, 77, 12345]) {
    const [h, c] = ['host', 'client'].map(role => ({ ...ds(0), seed, sfOptions: { attackerTeam: 0 }, sfNet: { role } }));
    await B.chooseVariant(h);
    await B.chooseVariant(c);
    assert.ok(h.sfOptions.variant, 'the host has a target');
    assert.equal(h.sfOptions.variant, c.sfOptions.variant, 'the host and the pages have the same target');
  }
}

// 5. The end of a match: a Deep Strike card names its target, and the battle voted for has it.
if (!MOD) {
  const { buildNextSetup, cardLabel } = await import('../public/js/game/sfscoreboard.js');
  assert.match(cardLabel({ mode: 'deep_strike', variant: 'convoy' }), /DEEP STRIKE · CONVOY ESCORT/i);
  assert.doesNotMatch(cardLabel({ mode: 'flash_action' }), /·/);
  const now = { mapFile: 'a.ted', starfighterMode: 'deep_strike', sfOptions: { attackerTeam: 1, variant: 'capital' }, players: [{ human: true, team: 0 }], teamFactions: ['Rebel', 'Empire'] };
  const next = buildNextSetup(now, { mode: 'deep_strike', mapFile: 'b.ted', variant: 'convoy' }, true, []);
  assert.deepEqual(next.sfOptions, { attackerTeam: 1, variant: 'convoy' });
  assert.equal(next.players[0].team, 1, 'a side swap swaps the players');
  assert.equal(buildNextSetup(now, { mode: 'flash_action', mapFile: 'b.ted' }, false, []).sfOptions.variant, undefined, 'another mode has no target');
  assert.equal(now.sfOptions.variant, 'capital', 'and the battle just fought keeps its own');
}

console.log(`sf cockpits: ok (${MOD || 'base'}: ${craft} craft, ${Object.keys(SCOPES).length} cockpits' screens, music, ${KEYS.length * 3} briefings)`);
