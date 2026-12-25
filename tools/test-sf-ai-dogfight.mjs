// How AI craft fight in the Starfighter modes (sfdogfightai.js): in pairs, each craft under fire defending itself while
// its wingman goes for the attacker and the rest of the squadron carries on; plans that fail are dropped, sooner the
// higher the difficulty; leashes; looking for a fight; and staying out of the way of arriving ships.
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
const { dynamicName } = await import('../public/js/game/dynamicmap.js');
const S = await import('../public/js/game/sim.js');
const { seedSim } = await import('../public/js/game/simrandom.js');
const { StarfighterMode } = await import('../public/js/game/sfmode.js');
const { normalizeSquadStats } = await import('../public/js/game/sfstats.js');

const DT = 1 / 30;
const XW = 'Rebel_X-Wing_Squadron',
  YW = 'Y-Wing_Squadron',
  TF = 'TIE_Fighter_Squadron',
  TI = 'TIE_Interceptor_Squadron',
  MF = 'Millennium_Falcon';
const names = new Set(),
  seen = new Set();
for (const k of [XW, YW, TF, TI, MF]) S.modelsForType(db.type(k), null, names, seen);
await preloadModels([...names].filter(Boolean));
const map = await loadMap(dynamicName('large', 7));
const nothing = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : nothing), apply: () => undefined });
const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, (a.z || 0) - (b.z || 0));
const ai = f => f.fstate.fotg || {};
const pairOf = f => f.squad.sfPairs.find(p => p.includes(f));

function world(difficulty = 'hard', seed = 1) {
  S.resetEntityIds();
  seedSim(seed);
  const w = new S.World({ scene: new THREE.Scene(), fx: nothing, audio: nothing, map });
  Object.assign(w, { modelOpts: { headless: true }, artReady: () => true, fotgAI: true, onEvent() {} });
  const add = (id, name) =>
    w.addPlayer(new S.Player(id, w.addTeam(new S.Team(id, name)), { human: false, difficulty, color: new THREE.Color(1), name }));
  const P = add(0, 'Rebel'),
    Q = add(1, 'Empire');
  w.starfighterMode = new StarfighterMode(w, 'flash_action');
  w.starfighterMode.update = () => {};
  for (const x of [...w.units]) w.removeUnit(x);
  w.squads.length = 0;
  w.reveal = true;
  w.fog = false;
  // (pilots' choices come from who they are and the time, so another start time is another fight)
  w.time = seed * 1.37;
  return { w, P, Q };
}
// A squadron of `count` craft in a loose line, flying along +x. They cannot be destroyed, and nothing they fire hurts.
function squad(w, key, owner, count, x, y = 0) {
  const q = w.spawn(db.type(key), owner, x, y, 0);
  normalizeSquadStats(q, false);
  const all = q.fighters.slice();
  while (all.length < count) all.push(null);
  q.fighters = q.fighters.slice(0, count);
  w.units = w.units.filter(u => !all.includes(u) || q.fighters.includes(u));
  q.fighters.forEach((f, i) => {
    Object.assign(f, { hyper: null, spawnProtectUntil: 0, heading: 0, pitch: 0, roll: 0, invulnerable: true });
    Object.assign(f, { x: x - i * 60, y: y + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 70, z: 0, speed: f.maxSpeed });
  });
  return q;
}
const step = (w, secs, each) => {
  for (let i = 0; i < Math.round(secs * 30); i++) {
    if (each?.(i * DT) === false) return;
    w.update(DT);
  }
};
const lose = (w, f) => {
  f.dead = true;
  f.squad.fighters = f.squad.fighters.filter(x => x !== f);
  w.units = w.units.filter(x => x !== f);
};
// Holds `a` behind `v` with its nose on it, hitting it, so that nothing the craft does shakes it off.
function pin(w, a, v, back = 300) {
  Object.assign(a, { x: v.x - Math.cos(v.heading) * back, y: v.y - Math.sin(v.heading) * back, z: v.z, heading: v.heading, pitch: 0, speed: v.speed });
  v.hitFrom = a;
  v.lastHitTime = w.time;
}
// A pilot's craft that this test flies itself: nothing steers it.
function pilot(w, owner, key = XW) {
  const q = squad(w, key, owner, 1, -600);
  const a = q.fighters[0];
  q.direct = Object.assign(S.directState(), { battlefront: true });
  a.sfPiloted = true;
  w.setPossessed(owner, a.id);
  return a;
}

// --- pairs: they stay together, an odd craft joins one, those left alone pair up again
{
  const { w, Q } = world();
  const q = squad(w, TF, Q, 5, 0);
  assert.equal(q.fighters.length, 5);
  const sizes = () => q.sfPairs.map(p => p.length).sort().join();
  step(w, 0.6);
  assert.equal(sizes(), '2,3', 'five craft: a pair and a three');
  const [a, b] = q.sfPairs;
  const kept = a.length === 2 ? a : b,
    three = a.length === 3 ? a : b;
  const pair = kept.slice();
  lose(w, three[2]);
  step(w, 0.6);
  assert.equal(sizes(), '2,2', 'four craft: two pairs');
  assert(q.sfPairs.some(p => p.includes(pair[0]) && p.includes(pair[1])), 'a pair that lost nobody stays together');
  lose(w, q.sfPairs[0][0]);
  lose(w, q.sfPairs[1][0]);
  step(w, 0.6);
  assert.equal(sizes(), '2', 'two left alone fly as a pair');
  assert(q.fighters.every(f => pairOf(f) === q.sfPairs[0]));
  lose(w, q.fighters[0]);
  step(w, 0.6);
  assert.equal(sizes(), '1', 'the last craft flies alone');
  assert(q.fighters.length === 1 && Number.isFinite(q.fighters[0].x));
}

// --- one craft attacked by one pilot: it defends itself, its wingman goes for the pilot, and the rest do not scatter (over eight
// start times: in any one, a craft that happens to cross the pilot's guns breaks for a moment)
for (const difficulty of ['easy', 'medium', 'hard'])
  for (const count of [4, 6]) {
    let broke = 0,
      n = 0;
    const what = `${difficulty}, ${count} craft`;
    for (let start = 1; start <= 8; start++) {
      const { w, P, Q } = world(difficulty, start);
      const far = squad(w, XW, P, 1, 9000);
      const q = squad(w, TF, Q, count, 0);
      q.setOrder({ kind: 'attack', target: far });
      step(w, 0.5);
      const v = q.fighters[1],
        mate = pairOf(v).find(f => f !== v),
        others = q.fighters.filter(f => !pairOf(v).includes(f));
      const a = pilot(w, P);
      let defended = false,
        answered = -1;
      step(w, 6, t => {
        pin(w, a, v);
        if (ai(v).state === 'evade') defended = true;
        if (answered < 0 && mate.fstate.partner === a) answered = t;
        n += others.length;
        broke += others.filter(f => ai(f).state === 'evade' || ai(f).state === 'retreat').length;
      });
      assert(defended, `${what}: the craft attacked defends itself`);
      assert(answered >= 0 && answered < 4, `${what}: its wingman goes for the attacker (${answered.toFixed(1)} s)`);
    }
    assert(broke / n < 0.15, `${what}: the other pairs do not break with it (${((broke / n) * 100).toFixed(0)}%)`);
  }

// --- a wingman answers an AI attacker as well, and an order given meanwhile does not call it off
{
  const { w, P, Q } = world('hard');
  const q = squad(w, TF, Q, 4, 0);
  const far = squad(w, XW, P, 1, 9000),
    foe = squad(w, XW, P, 1, -600);
  step(w, 0.5);
  const v = q.fighters[1],
    mate = pairOf(v).find(f => f !== v);
  step(w, 2, () => pin(w, foe.fighters[0], v));
  assert.equal(mate.fstate.partner, foe.fighters[0], 'the wingman goes for an AI attacker');
  const was = ai(v).state;
  assert.equal(was, 'evade');
  q.setOrder({ kind: 'attack', target: far });
  step(w, 0.2, () => pin(w, foe.fighters[0], v));
  assert.equal(ai(v).state, 'evade', 'an order does not cancel a defence');
  assert.equal(mate.fstate.partner, foe.fighters[0], 'or the wingman helping');
}

// --- a defence that goes on failing is dropped for another, sooner at higher difficulties
{
  const held = {};
  for (const difficulty of ['easy', 'medium', 'hard']) {
    let total = 0,
      plans = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const { w, P, Q } = world(difficulty, seed);
      const v = squad(w, TF, Q, 1, 0, seed * 40).fighters[0];
      const a = pilot(w, P);
      let last = -1,
        since = 0;
      step(w, 14, t => {
        pin(w, a, v);
        const g = ai(v);
        if (g.state !== 'evade' || g.plan === last) return;
        if (last >= 0) {
          total += t - since;
          plans++;
        }
        last = g.plan;
        since = t;
      });
    }
    held[difficulty] = total / Math.max(1, plans);
    assert(plans >= 6, `${difficulty}: changes its plan when it fails (${plans})`);
  }
  assert(held.hard < held.medium && held.medium < held.easy, `sooner at higher difficulties (${JSON.stringify(held)})`);
  assert(held.hard < 2.5, `a Hard pilot changes it quickly (${held.hard.toFixed(1)} s)`);
}

// --- a bomber never runs from an interceptor, and a craft that runs (from a pilot, on Easy and Medium: in slow turns) does
// not fly straight
for (const difficulty of ['easy', 'medium', 'hard']) {
  let bends = 0,
    runs = 0;
  for (let seed = 1; seed <= 12; seed++) {
    const { w, P, Q } = world(difficulty, seed);
    const v = squad(w, YW, Q, 1, 0, seed * 40).fighters[0];
    const a = pilot(w, P, TI);
    step(w, 8, () => {
      pin(w, a, v);
      assert(!(ai(v).state === 'evade' && ai(v).evadeMode === 'run'), `${difficulty}: a bomber ran from an interceptor`);
    });
    const other = world(difficulty, seed);
    const u = squad(other.w, TI, other.Q, 1, 0, seed * 40).fighters[0];
    const b = pilot(other.w, other.P, YW);
    let before = null;
    step(other.w, 30, () => {
      pin(other.w, b, u, 450);
      if (ai(u).state === 'evade' && /^(run|slow_turns)$/.test(ai(u).evadeMode)) {
        if (before === null) runs++;
        else bends += Math.abs(Math.atan2(Math.sin(u.heading - before), Math.cos(u.heading - before)));
        before = u.heading;
      } else before = null;
    });
  }
  assert(runs > 0, `${difficulty}: a much faster craft runs sometimes`);
  assert(bends / runs > 0.2, `${difficulty}: a run changes course (${(bends / runs).toFixed(2)} rad each)`);
}

// --- no more craft than the difficulty sends go after one pilot who attacks nobody
for (const [difficulty, most] of [
  ['easy', 2],
  ['medium', 3],
  ['hard', 3]
]) {
  const { w, P, Q } = world(difficulty);
  const a = pilot(w, P);
  squad(w, TF, Q, 6, -1300);
  squad(w, TI, Q, 4, -1300, 500);
  let over = 0,
    n = 0,
    some = 0;
  step(w, 12, t => {
    Object.assign(a, { x: 0, y: 0, z: 0, speed: 60, lastHitTime: -99 });
    if (t < 3) return;
    const on = w.units.filter(u => u.player === Q && u.fstate?.partner === a && (ai(u).state === 'intercept' || ai(u).state === 'extend')).length;
    n++;
    if (on > most) over++;
    if (on > 0) some++;
  });
  assert(some / n > 0.9, `${difficulty}: somebody goes after a lone pilot`);
  assert(over / n < 0.1, `${difficulty}: no more than ${most} craft (${((over / n) * 100).toFixed(0)}% of the time there were more)`);
}

// --- a leash: a craft past it comes back without flipping at the edge, keeps off targets outside, and defends itself
{
  const { w, P, Q } = world('hard');
  const q = squad(w, TF, Q, 4, 2600);
  q.sfLeash = { x: 0, y: 0, z: 0, r: 2000 };
  const bait = squad(w, XW, P, 1, 4600);
  q.setOrder({ kind: 'attack', target: bait });
  let flips = 0;
  const was = new Map();
  step(w, 30, () => {
    Object.assign(bait.fighters[0], { x: 4600, y: 0, z: 0 });
    for (const f of q.fighters) {
      if (was.has(f) && was.get(f) !== ai(f).leashBack) flips++;
      was.set(f, ai(f).leashBack);
    }
  });
  for (const f of q.fighters) assert(gap(f, q.sfLeash) < 2050, `back inside the leash (${gap(f, q.sfLeash).toFixed(0)})`);
  assert(q.fighters.every(f => f.fstate.partner !== bait.fighters[0]), 'a target outside the leash is left alone');
  assert(flips <= q.fighters.length * 2, `no flipping at the edge (${flips} changes)`);
  // an attacker is still answered, even outside
  const a = pilot(w, P),
    v = q.fighters[0];
  Object.assign(v, { x: 2900, y: 0, z: 0 });
  let defended = false;
  step(w, 4, () => {
    pin(w, a, v);
    if (ai(v).state === 'evade') defended = true;
  });
  assert(defended, 'a craft past its leash still defends itself');
  // free again once it is cleared
  q.sfLeash = null;
  step(w, 0.5);
  assert(q.fighters.every(f => !f.fstate.fotg.leashBack));
}

// --- a squadron with nothing to do finds the enemy, and stays together on the way
{
  const { w, P, Q } = world('medium');
  const foe = squad(w, XW, P, 1, 6000);
  const q = squad(w, TF, Q, 5, 0);
  let spread = 0;
  const start = gap(q.fighters[0], foe.fighters[0]);
  step(w, 14, t => {
    Object.assign(foe.fighters[0], { x: 6000, y: 0, z: 0 });
    if (t > 6) spread = Math.max(spread, ...q.fighters.map(f => gap(f, q.fighters[0])));
  });
  assert(gap(q.fighters[0], foe.fighters[0]) < start - 1200, 'it closes on an enemy far off');
  assert(spread < 900, `together (${spread.toFixed(0)} apart at most)`);
}

// --- AI craft get out of the space an arriving ship is about to fill
{
  const { w, P, Q } = world('medium');
  const q = squad(w, TF, Q, 4, 0);
  step(w, 0.3);
  const ship = { id: 99999, x: -9000, y: 0, z: 0, hitRadius: 500, hitA: 800, hitB: 250, hitC: 150, heading: 0, speed: 0, player: P, dead: false, isFighter: false };
  ship.hyper = { tx: 0, ty: 0, h: 0 };
  const inside = f => Math.abs(f.x) < ship.hitA && Math.abs(f.y) < ship.hitB && Math.abs(f.z) < ship.hitC;
  q.fighters.forEach((f, i) => Object.assign(f, { x: i * 40, y: 40 - i * 30, z: 0 }));
  const { evaluateFotGFlightAI } = await import('../public/js/game/sfdogfightai.js');
  // (only the fighter AI sees the ship: the rest of the battle has no use for a bare one)
  const units = w.units;
  const seeing = Object.assign(Object.create(w), { units: [...units, ship] });
  for (const f of q.fighters) {
    assert(inside(f));
    const ctx = { squad: q, lead: q.fighters[0], mode: 'idle', tgt: null, top: f.maxSpeed, low: f.maxSpeed * 0.4, gzBase: 0 };
    const dir = evaluateFotGFlightAI(seeing, f, DT, ctx);
    const out = Math.abs(dir.gy) - Math.abs(f.y) > 200 || Math.abs(dir.gz) - Math.abs(f.z) > 200;
    assert(out, 'steers out of the hull to come');
  }
}

// --- a squadron a person leads: the pilot is in no pair and nothing steers it, its wingmen attack the pilot's target when
// told to, and a leash does not hold them
{
  const { w, P, Q } = world('hard');
  const q = squad(w, XW, P, 4, 0);
  const near = squad(w, TF, Q, 1, 700),
    chosen = squad(w, TF, Q, 1, 1300, 300).fighters[0];
  const me = q.fighters[0];
  q.direct = Object.assign(S.directState(), { battlefront: true, throttle: 0.5, wingmanMode: 1, target: chosen });
  q.sfLeash = { x: -9000, y: 0, z: 0, r: 500 };
  me.sfPiloted = true;
  w.setPossessed(P, me.id);
  let on = 0,
    n = 0;
  step(w, 4, t => {
    if (t < 1) return;
    for (const f of q.fighters.slice(1)) {
      n++;
      if (f.fstate.partner === chosen) on++;
    }
  });
  assert(near.fighters.length === 1);
  assert(on / n > 0.5, `wingmen attack the pilot's target (${((on / n) * 100).toFixed(0)}%)`);
  assert((q.sfPairs || []).every(p => !p.includes(me)), 'the pilot is in no pair');
  assert(q.fighters.every(f => !ai(f).leashBack), 'no leash holds it');
}

// --- a Hero ship: alone in its squadron, or in none, it fights and defends itself
{
  const { w, P, Q } = world('hard');
  const spawned = w.spawn(db.type(MF), P, 0, 0, 0);
  normalizeSquadStats(spawned, true);
  const hero = (spawned.fighters || [spawned])[0];
  Object.assign(hero, { hyper: null, spawnProtectUntil: 0, x: 0, y: 0, z: 0, heading: 0, invulnerable: true });
  const foe = squad(w, TF, Q, 2, -500);
  let defended = false,
    fought = false;
  step(w, 5, () => {
    pin(w, foe.fighters[0], hero);
    if (ai(hero).state === 'evade') defended = true;
  });
  step(w, 8, () => {
    if (hero.fstate.partner) fought = true;
  });
  assert(defended, 'a Hero ship defends itself');
  assert(fought && Number.isFinite(hero.x + hero.y + hero.z), 'and fights');
}

// --- plain battles: no pairs, and no leash
{
  const { w, P, Q } = world('hard');
  w.starfighterMode = null;
  const q = squad(w, TF, Q, 4, 0);
  squad(w, XW, P, 2, 800);
  q.sfLeash = { x: -5000, y: 0, z: 0, r: 500 };
  step(w, 2);
  assert(!q.sfPairs && q.fighters.every(f => !f.fstate.fotg?.pair && !f.fstate.fotg?.leashBack));
}
console.log('sf ai dogfight: ok');
