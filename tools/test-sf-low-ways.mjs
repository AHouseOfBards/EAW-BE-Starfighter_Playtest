// The low ways of a land map (public/js/game/sflowways.js) and the pilots that take them (pilotai/lowflight.js), over a made-up
// map: a plateau with a winding canyon through it, a narrower one that leaves it and comes back, and an arch across. The ways
// are found, one goes under the arch, the narrow one is for those who fly closer, and craft of any speed fly them without
// touching anything. A pilot takes one now and then, by itself, comes up again and stays up for a while; and over ground with
// no such ways, or none at all, nothing changes. No game files are needed.
import assert from 'node:assert/strict';
import { LowWays, flyLowWay } from '../public/js/game/sflowways.js';
import * as AI from '../public/js/game/pilotai/index.js';
import { DIFFICULTY } from '../public/js/game/sfdifficulty.js';

const HALF = 4000,
  TOP = 260,
  wide = 170, // half the canyon's width, and the narrow one's
  narrow = 56,
  clamp = (v, a, b) => Math.max(a, Math.min(b, v)),
  mid = x => 420 * Math.sin(x / 900),
  // (it leaves the canyon at -1500 and comes back at 1500, further north between)
  side = x => mid(x) + 800 * Math.max(0, Math.cos((x * Math.PI) / 3000));
const wall = (d, half) => clamp((d - half) / 50, 0, 1) * TOP;
const canyon = (x, y) => Math.min(wall(Math.abs(y - mid(x)), wide), Math.abs(x) < 1500 ? wall(Math.abs(y - side(x)) * 0.75, narrow) : TOP);
// The arch: a beam across the canyon at x = 2200, from 130 up.
const ARCH = { x: 2200, y: mid(2200), wide: 330, bottom: 130, top: 190, tall: 190 };
const inArch = (x, y, z) => Math.abs(x - ARCH.x) < 40 && Math.abs(y - ARCH.y) < 320 && z > ARCH.bottom && z < ARCH.top;

function landOf(ground, arch) {
  const land = { halfX: HALF, halfY: HALF, opts: { clear: 70 }, surfaceAt: ground, heightAt: ground, plan: { sites: { 1: [{ x: 0, y: -2600 }] } }, raid: [] };
  const along = (ax, ay, az, bx, by, bz, solid) => {
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay, bz - az) / 7));
    for (let i = 0; i <= n; i++) if (solid(ax + ((bx - ax) * i) / n, ay + ((by - ay) * i) / n, az + ((bz - az) * i) / n)) return i / n;
    return -1;
  };
  land.things = { solid: arch ? [ARCH] : [], hit: (...r) => (arch ? along(...r, inArch) : -1) };
  land.hit = (...r) => along(...r, (x, y, z) => z < ground(x, y) || (arch && inArch(x, y, z)));
  land.floorAt = (x, y) => {
    let v = -Infinity;
    for (let a = -240; a <= 240; a += 80) for (let b = -240; b <= 240; b += 80) v = Math.max(v, ground(x + a, y + b));
    return v + 70;
  };
  return land;
}
const land = landOf(canyon, true),
  W = new LowWays(land);
assert(W.X.length > 150, 'the canyons have ways: ' + JSON.stringify(W.stats));
for (let k = 0; k < W.X.length; k++) assert(W.Z[k] < TOP - 40 && land.surfaceAt(W.X[k], W.Y[k]) < W.Z[k] - 20, 'each point lies in a canyon');
assert(W.X.some((x, k) => Math.abs(x - 2200) < 25 && W.Z[k] < ARCH.bottom), 'one goes under the arch');
const inSide = k => Math.abs(W.X[k]) < 900 && Math.abs(W.Y[k] - side(W.X[k])) < 60,
  sides = [...W.X.keys()].filter(inSide);
assert(sides.length > 12 && sides.filter(k => W.W[k] < DIFFICULTY.easy.wayRoom).length > 12, 'the narrow one is a way too, and too narrow for an easy pilot');
{
  const again = new LowWays(landOf(canyon, true));
  assert.deepEqual([again.X, again.Y, again.Z, again.W, again.next], [W.X, W.Y, W.Z, W.W, W.next], 'the same map has the same ways every time');
}
assert.equal(new LowWays(landOf(() => 0, false)).X.length, 0, 'flat ground has none');

// --- flying them: a craft turns, climbs and speeds up no better than it can
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
function step(c, o, most, dt) {
  c.heading += clamp(wrap(Math.atan2(o.gy - c.y, o.gx - c.x) - c.heading), -c.yaw * dt, c.yaw * dt);
  c.pitch += clamp(Math.atan2(o.gz - c.z, Math.hypot(o.gx - c.x, o.gy - c.y)) - c.pitch, -1.1 * dt, 1.1 * dt);
  c.speed += clamp(Math.min(most || Infinity, o.want || c.top, c.top) - c.speed, -75 * dt, 60 * dt);
  c.x += Math.cos(c.heading) * Math.cos(c.pitch) * c.speed * dt;
  c.y += Math.sin(c.heading) * Math.cos(c.pitch) * c.speed * dt;
  c.z += Math.sin(c.pitch) * c.speed * dt;
}
const clear = (c, room) => {
  const a = -Math.sin(c.heading) * room,
    b = Math.cos(c.heading) * room;
  return land.hit(c.x - a, c.y - b, c.z, c.x + a, c.y + b, c.z) < 0 && land.hit(c.x, c.y, c.z, c.x, c.y, c.z - 9) < 0;
};
let flown = 0,
  arch = 0,
  asked = 0;
// Flies one from one side of the map toward (gx, gy), and gives the places it was.
function trip(level, speed, dir, taste, gx, gy, far = 1300) {
  const skill = DIFFICULTY[level],
    c = { x: -3300 * dir, y: mid(3300) * -dir + 200, z: 420, heading: dir > 0 ? 0 : Math.PI, pitch: 0, speed, top: speed, yaw: 1.1 * skill.turnSkill },
    line = W.toward(c, gx, gy, { room: skill.wayRoom, near: 300, far, most: 1.6, least: 500, turn: c.yaw, taste });
  if (!line) return null;
  const at = { i: 0, off: 0 },
    o = { want: speed },
    been = [];
  let low = 0;
  for (let t = 0; t < 120; t += 1 / 30) {
    const most = flyLowWay(land, line, at, c, o, c.yaw);
    if (!most) break;
    if (!at.out) low = c.z;
    step(c, o, most, 1 / 30);
    assert(clear(c, 12), `${level} at ${speed}: touches nothing, at (${c.x | 0}, ${c.y | 0}, ${c.z | 0}), ${at.off | 0} off its line`);
    been.push([c.x, c.y, c.z]);
  }
  assert(at.i >= line.n - 2, `${level} at ${speed}: flies it to its end, not to ${at.i} of ${line.n} (${at.off | 0} off)`);
  assert(low < TOP + 60, 'and is low there');
  assert(c.z > low + 60, 'and climbs away from there');
  flown++;
  return been;
}
const isNarrow = p => Math.abs(p[0]) < 900 && Math.abs(p[1] - side(p[0])) < 60,
  took = { easy: 0, medium: 0, hard: 0 };
for (const level of ['easy', 'medium', 'hard'])
  for (const speed of [90, 150, 210])
    for (const dir of [1, -1])
      for (const taste of [1, 2, 3, 4, 5]) {
        const been = trip(level, speed, dir, taste, 3500 * dir, mid(3500) * dir);
        // (one too fast to turn into it from there waits for a better moment)
        asked++;
        if (been?.some(p => Math.abs(p[0] - 2200) < 9 && p[2] < ARCH.bottom)) arch++;
        if (trip(level, speed, dir, taste, 500 * dir, side(500) + 320, 700)?.some(isNarrow)) took[level]++;
      }
assert(flown > asked * 0.6, `there is a way along the canyon: ${flown} of ${asked}`);
assert(arch > 0, 'some went under the arch');
assert(!took.easy && took.hard, `the narrow one is for the better ones: ${JSON.stringify(took)}`);
// (nothing that is not worth it)
const from = { x: -3300, y: 0, z: 420, heading: 0, speed: 170 };
assert.equal(W.toward(from, -2700, 0, { room: 26, near: 300, far: 1300, most: 1.4, least: 560 }), null, 'none to a place close by');
assert.equal(W.toward(from, -3300, 3800, { room: 26, near: 300, far: 1300, most: 1.4, least: 560 }), null, 'nor where none goes');

// --- pilots by themselves: a squadron of four sent to and fro over the canyon
function patrol(level, seconds, ways) {
  const row = DIFFICULTY[level],
    out = { low: 0, n: 0, times: 0, up: [], hit: 0, track: [] };
  const host = {
    sees: () => true,
    look: () => {},
    newPilot: () => {},
    shotSpeed: () => 900,
    gunsAllRound: () => false,
    parts: () => [],
    partPlace: () => false,
    solidAhead: () => Infinity,
    floorAt: ways ? land.floorAt : () => -Infinity,
    cruiseSpeed: () => 0,
    cruise: () => 0,
    note: () => {}
  };
  if (ways === true)
    Object.assign(host, {
      takeCover: () => false,
      clearLow: () => false,
      isLow: c => c.z < land.floorAt(c.x, c.y),
      hasWays: () => true,
      clearTo: () => true,
      lowWay: (c, x, y, want) => W.toward(c, x, y, { ...want, turn: c.yaw * row.turnSkill, taste: c.id }),
      flyWay: (c, R, o, rising) => {
        const most = flyLowWay(land, R.line, R.at, c, o, c.yaw * row.turnSkill, rising);
        return most && Math.min(most, c.maxSpeed * row.wayPace);
      }
    });
  const B = new AI.Battle(host);
  Object.assign(B, { starfighter: true, zMin: -900, zMax: 1500, minX: -HALF, maxX: HALF, minY: -HALF, maxY: HALF, solids: false });
  const q = new AI.Squad({});
  Object.assign(q, { id: 3, team: 0, mode: 'move', goal: { x: 3400, y: mid(3400), z: 600 }, order: 'move' });
  for (let i = 0; i < 4; i++) {
    const c = new AI.Body({});
    Object.assign(c, { id: 11 + i, isFighter: true, pilotable: true, team: 0, squad: q, x: -3400 - 90 * i, y: mid(-3400) + 60 * i, z: 600, speed: 160, maxSpeed: 190, turnRate: 1.5, health: 100, fullHealth: 100, role: AI.ROLE_PROFILES.fighter, skill: row, skillVsHuman: row, yaw: 1.2 });
    q.fighters.push(c);
  }
  B.squads.push(q);
  const T = new AI.Task(),
    since = new Map();
  for (let k = 0; k < seconds * 30; k++) {
    B.time = k / 30;
    B.filled++;
    AI.beginStep(B);
    const orders = q.fighters.map(c => {
      Object.assign(T, { squad: q, lead: q.fighters[0], mode: 'move', tgt: null, top: c.maxSpeed, low: 60, gzBase: 0, shotCount: 0 });
      return { ...AI.flyPilot(B, c, 1 / 30, T) };
    });
    AI.endStep(B);
    q.fighters.forEach((c, i) => {
      const o = orders[i],
        was = c.fg.lowWas;
      c.top = c.maxSpeed;
      const yaw = c.yaw;
      c.yaw = 1.2 * row.turnSkill;
      step(c, { ...o, want: o.want }, 0, 1 / 30);
      c.yaw = yaw;
      if (ways === true && !clear(c, 10)) out.hit++;
      out.n++;
      if (c.fg.low) out.low++;
      if (c.fg.low && !was) {
        out.times++;
        if (since.has(c)) out.up.push(B.time - since.get(c));
      }
      if (!c.fg.low && was) since.set(c, B.time);
      c.fg.lowWas = !!c.fg.low;
      if (k % 30 === 0) out.track.push(c.x, c.y, c.z);
    });
    const c = q.fighters[0];
    if (Math.hypot(c.x - q.goal.x, c.y - q.goal.y) < 500) q.goal = { x: -q.goal.x, y: mid(-q.goal.x), z: 600 };
  }
  return out;
}
const share = {};
for (const level of ['easy', 'medium', 'hard']) {
  const r = patrol(level, 600, true);
  share[level] = r.low / r.n;
  assert(r.times >= 3, `${level}: takes one by itself (${r.times} times)`);
  assert(share[level] < 0.75, `${level}: and flies above as well (${share[level]})`);
  assert.equal(r.hit, 0, `${level}: none hits anything`);
  assert(Math.min(...r.up) >= 8, `${level}: stays up for a while after one (${Math.min(...r.up)})`);
}
assert(share.hard > share.easy, `the better, the more often: ${JSON.stringify(share)}`);
// (a host that knows no such ways is flown for as it always was, whatever its ground)
assert.deepEqual(patrol('hard', 60, 'floor').low, 0, 'none without ways');
assert.deepEqual(patrol('hard', 60, false).track, patrol('hard', 60, false).track, 'the same battle twice');
console.log(`sf low ways: ok (${W.X.length} points, ${flown} flown; low ${Object.entries(share).map(([k, v]) => `${k} ${Math.round(v * 100)}%`).join(', ')})`);
