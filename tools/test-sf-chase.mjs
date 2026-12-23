// Being chased by a person on Easy and Medium (sfdifficulty.js chase*): an enemy tries to get away but stays in front of
// them, at a speed that fits theirs, in long slow turns.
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
const { DIFFICULTY } = await import('../public/js/game/sfdifficulty.js');
const { sfCraftFlight } = await import('../public/js/game/sfdefs.js');

const DT = 1 / 30;
const XW = 'Rebel_X-Wing_Squadron',
  YW = 'Y-Wing_Squadron',
  TF = 'TIE_Fighter_Squadron',
  TI = 'TIE_Interceptor_Squadron';
const names = new Set(),
  seen = new Set();
for (const k of [XW, YW, TF, TI]) S.modelsForType(db.type(k), null, names, seen);
await preloadModels([...names].filter(Boolean));
const map = await loadMap(dynamicName('large', 7));
const nothing = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : nothing), apply: () => undefined });
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const topOf = u => u.maxSpeed * sfCraftFlight(u.type).pace;

// --- the table: Easy's turns the slowest and its speed the closest to the pilot's; Hard and Hardcore have none of it
{
  const { easy, medium, hard, hardcore } = DIFFICULTY;
  assert(easy.chaseTurn < medium.chaseTurn && easy.chaseTurnEvery > medium.chaseTurnEvery && easy.chaseMatch > medium.chaseMatch);
  for (const row of [hard, hardcore]) assert(!row.chaseGap && !row.chaseTurn, 'Hard and Hardcore fly a chase as they always did');
}

// One craft with a person's 500 behind it, neither of which can be lost. The person holds their nose on it, at `throttle`,
// or an AI craft flies there instead (person: false).
function chase({ difficulty, me: mine, it: its, secs, throttle = 1, person = true, leash = null, seed = 1, each }) {
  S.resetEntityIds();
  seedSim(seed);
  const w = new S.World({ scene: new THREE.Scene(), fx: nothing, audio: nothing, map });
  Object.assign(w, { modelOpts: { headless: true }, artReady: () => true, fotgAI: true, onEvent() {} });
  const add = (id, name, human) =>
    w.addPlayer(new S.Player(id, w.addTeam(new S.Team(id, name)), { human, difficulty, color: new THREE.Color(1), name }));
  const P = add(0, 'Rebel', person),
    Q = add(1, 'Empire', false);
  w.starfighterMode = new StarfighterMode(w, 'flash_action');
  w.starfighterMode.update = () => {};
  for (const x of [...w.units]) w.removeUnit(x);
  w.squads.length = 0;
  w.reveal = true;
  w.fog = false;
  w.time = seed * 1.37;
  const one = (key, owner, x) => {
    const q = w.spawn(db.type(key), owner, x, 0, 0);
    normalizeSquadStats(q, false);
    const [u, ...rest] = q.fighters;
    q.fighters = [u];
    w.units = w.units.filter(o => !rest.includes(o));
    return Object.assign(u, { hyper: null, spawnProtectUntil: 0, invulnerable: true, x, y: 0, z: 0, heading: 0, pitch: 0, roll: 0, speed: u.maxSpeed });
  };
  const me = one(mine, P, -500),
    it = one(its, Q, 0);
  if (leash) it.squad.sfLeash = leash;
  const D = person ? (me.squad.direct = Object.assign(S.directState(), { battlefront: true, throttle, target: it })) : null;
  if (person) {
    me.sfPiloted = true;
    w.setPossessed(P, me.id);
  }
  for (let i = 0; i < secs / DT; i++) {
    const q = me.fstate?.quat;
    if (D && q) {
      const to = new THREE.Vector3(it.x - me.x, it.y - me.y, it.z - me.z).applyQuaternion(q.clone().invert());
      D.turn = -clamp(Math.atan2(to.x, -to.y) * 3, -1, 1);
      D.pitch = clamp(Math.atan2(to.z, Math.max(1, -to.y)) * 3, -1, 1);
    }
    w.update(DT);
    each(w, me, it, i * DT);
  }
}

// --- Easy: a pilot at full throttle, in a craft of any speed near its own, never flies past a craft getting away. It keeps
// ahead of them within reach of their guns, below its own top speed, in slow turns to both sides that they can follow
for (const [me, it] of [
  [XW, TF],
  [XW, TI],
  [YW, TI]
]) {
  let chased = 0,
    ahead = 0,
    near = 0,
    last = null,
    hardest = 0,
    left = 0,
    right = 0,
    jump = 0,
    speed = null;
  chase({
    difficulty: 'easy',
    me,
    it,
    secs: 60,
    each(w, a, v, t) {
      const f = v.fstate.fotg;
      assert(v.speed <= topOf(v) * 1.12 || v.fstate.cruise.speed > 0 || v.fstate.cruise.drop > 0, `${it}: faster than its craft only when cruising (a dive gives a bit more)`);
      if (f.evadeTimer > 0 && f.evadeMode === 'slow_turns' && t > 15) {
        chased++;
        const d = gap(a, v);
        if (Math.cos(a.heading) * (v.x - a.x) + Math.sin(a.heading) * (v.y - a.y) > 0) ahead++;
        if (d > 120 && d < 560) near++;
        if (last !== null) {
          const turn = wrap(v.heading - last) / DT;
          hardest = Math.max(hardest, Math.abs(turn));
          if (turn > 0.03) left++;
          else if (turn < -0.03) right++;
          jump = Math.max(jump, Math.abs(v.speed - speed) / DT);
        }
        last = v.heading;
        speed = v.speed;
      } else last = null;
    }
  });
  const of = `${me} after ${it}`;
  assert(chased > 600, `${of}: it gets away in slow turns (${chased} steps)`);
  assert(ahead > chased * 0.97, `${of}: it stays in front (${ahead} of ${chased})`);
  assert(near > chased * 0.9, `${of}: and within reach (${near} of ${chased})`);
  assert(left > 60 && right > 60, `${of}: it turns both ways (${left}, ${right})`);
  assert(hardest < 0.6 * sfCraftFlight(db.type(me)).yaw, `${of}: well under what the pilot can turn (${hardest.toFixed(2)})`);
  assert(jump < 260, `${of}: its speed changes gradually (${jump.toFixed(0)} a second)`);
}

// --- a pilot who throttles right back is not waited for: it flies on
{
  let slowest = Infinity;
  chase({ difficulty: 'easy', me: XW, it: TF, secs: 14, throttle: -1, each: (w, a, v, t) => void (t > 3 && (slowest = Math.min(slowest, v.speed / topOf(v)))) });
  assert(slowest > 0.4, `it does not stop when the pilot does (${slowest.toFixed(2)})`);
}

// --- a chase does not carry it out of its part of the battle
{
  let out = 0;
  const leash = { x: 0, y: 0, z: 0, r: 2500 };
  chase({ difficulty: 'easy', me: XW, it: TF, secs: 60, leash, each: (w, a, v) => void (out = Math.max(out, Math.hypot(v.x, v.y))) });
  assert(out < leash.r * 1.25, `it turns back inside its leash (${out.toFixed(0)})`);
}

// --- only for a person, and not on Hard or Hardcore
for (const [difficulty, person] of [
  ['easy', false],
  ['medium', false],
  ['hard', true],
  ['hardcore', true]
])
  chase({
    difficulty,
    person,
    me: XW,
    it: TF,
    secs: 15,
    each(w, a, v) {
      const f = v.fstate.fotg;
      assert(!f?.chaser && f?.evadeMode !== 'slow_turns', `${difficulty}, ${person ? 'a person' : 'an AI craft'} behind it: no slow turns`);
    }
  });

console.log('starfighter chases: OK');
process.exit(0);
