// How AI craft look where they are going over a land map (pilotai/foresight.js, sfforesee.js, sflandspan.js): flown for
// themselves over a made-up field of needles, spires and an arch, with no installed game. What is too thin for a line is
// still seen; a craft gets through at every difficulty, round and between things and not over them all; and where nothing
// is in the way its order is left as it was.
import assert from 'node:assert/strict';
import { F, MoveScene, flyRow } from '../public/js/game/fighterflight.js';
import { comesNear } from '../public/js/game/sflandspan.js';
import { Foresight } from '../public/js/game/sfforesee.js';
import { foresee } from '../public/js/game/pilotai/foresight.js';
import { DIFFICULTY } from '../public/js/game/sfdifficulty.js';

// --- shapes: a spike `r` wide at its foot and nothing at its tip, a box, and an arch of three boxes
const spike = (r, h) => {
  const T = [];
  for (let k = 0; k < 6; k++) {
    const a = (k * Math.PI) / 3,
      b = ((k + 1) * Math.PI) / 3;
    T.push(Math.cos(a) * r, Math.sin(a) * r, 0, Math.cos(b) * r, Math.sin(b) * r, 0, 0, 0, h);
  }
  return shape(T);
};
const box = (x0, y0, z0, x1, y1, z1) => {
  const T = [],
    p = i => [i & 1 ? x1 : x0, i & 2 ? y1 : y0, i & 4 ? z1 : z0];
  for (const [a, b, c, d] of [[0, 1, 3, 2], [4, 5, 7, 6], [0, 1, 5, 4], [2, 3, 7, 6], [0, 2, 6, 4], [1, 3, 7, 5]]) T.push(...p(a), ...p(b), ...p(c), ...p(a), ...p(c), ...p(d));
  return T;
};
function shape(T) {
  const b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  T.forEach((v, i) => ((b[i % 3] = Math.min(b[i % 3], v)), (b[(i % 3) + 3] = Math.max(b[(i % 3) + 3], v))));
  return { T: Float32Array.from(T), box: b };
}
const stand = (S, x, y) => ({ shape: S, x, y, m: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, 0, 1], inv: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -x, -y, 0, 1] });

const needle = stand(spike(12, 300), 100, 0);
assert(comesNear(needle, 60, 5, 285, 140, 5, 285, 12, 8), 'the tip of a needle is seen, though a line misses it');
assert(!comesNear(needle, 60, 5, 320, 140, 5, 320, 12, 8), 'not from well over it');
assert(!comesNear(needle, 60, 60, 100, 140, 60, 100, 12, 8), 'nor from well beside it');
const arch = stand(shape([...box(-10, -120, 0, 10, -80, 200), ...box(-10, 80, 0, 10, 120, 200), ...box(-10, -120, 200, 10, 120, 240)]), 0, 0);
assert(!comesNear(arch, -60, 0, 100, 60, 0, 100, 20, 14), 'the opening of an arch is open');
assert(comesNear(arch, -60, 0, 210, 60, 0, 210, 20, 14) && comesNear(arch, -60, 95, 100, 60, 95, 100, 20, 14), 'its top and its legs are not');
assert(comesNear(stand(spike(12, 300), 0, 0), 0, -300, 100, 0, 300, 100, 8, 8), 'a long step is tried all along');

// --- a field of them, and craft that fly across it
const things = [],
  rand = (i, k) => ((Math.sin(i * 127.1 + k * 311.7) * 43758.5453) % 1 + 1) % 1;
for (let i = 0; i < 130; i++) things.push(stand(spike(8 + 30 * rand(i, 1), 260 + 160 * rand(i, 2)), 300 + 3400 * rand(i, 3), -1200 + 2400 * rand(i, 4)));
const crowds = (ax, ay, az, bx, by, bz, room, tall) =>
  things.some(t => Math.abs(t.x - (ax + bx) / 2) < 200 + room && Math.abs(t.y - (ay + by) / 2) < 200 + room && comesNear(t, ax, ay, az, bx, by, bz, room, tall));
const land = {
  raid: [],
  near: (x, y, z, room) => z - room < 430,
  things: { crowds },
  hit: (ax, ay, az, bx, by, bz) => (Math.min(az, bz) < 0 ? 0 : -1),
  hitGround: (ax, ay, az, bx, by, bz) => (Math.min(az, bz) < 0 ? 0 : -1),
  domeHit: () => -1
};
const row = new Float64Array(F.STRIDE),
  world = { sfLand: land, min: { x: -9000, y: -9000 }, max: { x: 9000, y: 9000 }, fighterMoves: { packAsked: (u, out) => out.set(row) } },
  scene = new MoveScene(row, null, null, null, null, null);
Object.assign(scene, { minX: -9000, minY: -9000, maxX: 9000, maxY: 9000, dt: 1 / 30 });
const type = { str: () => 'none', num: () => 0 };

function cross(level, y) {
  const skill = DIFFICULTY[level],
    ahead = new Foresight(world);
  row.fill(0);
  Object.assign(row, { [F.X]: -400, [F.Y]: y, [F.Z]: 180, [F.SPEED]: 200, [F.TURN_RATE]: 1.3, [F.LIFT]: 1.4, [F.ROLL_RATE]: 3, [F.ACCEL]: 90, [F.THRUST]: 90, [F.DECEL]: 60, [F.FLIGHT]: 1, [F.BANK]: 1.1, [F.PITCH]: 0, [F.LOOP]: NaN, [F.AVOID]: NaN });
  const u = { id: 1, skill, yaw: 1.2, x: 0, y: 0, z: 0, heading: 0 },
    ref = { type, scale: 1, x: 0, y: 0, speed: 200 },
    fg = { lookAt: 0, veers: false, state: 'formation' },
    B = {
      time: 0,
      zMin: 0,
      zMax: 1500,
      host: {
        startPath: () => ahead.from(ref, null),
        clearFor: (c, x, y, z, want, turn, loops, secs, room, then) => ahead.clearFor(x, y, z, want, Math.min(1, turn), loops, secs, room, then)
      }
    };
  let hits = 0,
    top = 0;
  for (; row[F.X] < 4000 && B.time < 60; B.time += 1 / 30) {
    const x = (u.x = ref.x = row[F.X]),
      py = (u.y = ref.y = row[F.Y]),
      z = (u.z = row[F.Z]);
    u.heading = row[F.HEADING];
    const o = { gx: 5000, gy: y, gz: 180, want: 200, turnFactor: 0.6, loopAllowed: true };
    foresee(B, u, fg, o, { top: 200 });
    row[F.TURN_FACTOR] = Math.min(skill.turnSkill, o.turnFactor);
    row[F.LOOP_ALLOWED] = o.loopAllowed ? 1 : 0;
    flyRow(scene, 0, o.gx, o.gy, o.gz, o.want);
    top = Math.max(top, row[F.Z]);
    if (crowds(x, py, z, row[F.X], row[F.Y], row[F.Z], 6, 4) || row[F.Z] < 0) hits++;
  }
  assert(row[F.X] >= 4000, `${level}: it gets across`);
  return { hits: hits > 0, top };
}
for (const level of ['easy', 'medium', 'hard', 'hardcore']) {
  const runs = Array.from({ length: 12 }, (_, i) => cross(level, -900 + i * 160)),
    hit = runs.filter(r => r.hits).length,
    over = runs.filter(r => r.top > 430).length;
  console.log(`${level}: ${hit} of ${runs.length} touch something, ${over} go over it all`);
  assert(hit <= (level === 'easy' ? 2 : level === 'medium' ? 1 : 0), `${level} gets through`);
  assert(over <= 4, `${level} goes between them, not over them all`);
}
const S = DIFFICULTY;
assert(S.easy.foresight < S.medium.foresight && S.medium.foresight < S.hard.foresight && S.easy.lookEvery > S.medium.lookEvery && S.medium.lookEvery > S.hard.lookEvery, 'a harder pilot looks further ahead, and more often');

// --- nothing in the way: the order stays as it was
{
  const o = { gx: 5000, gy: 0, gz: 700, want: 200, turnFactor: 0.6, loopAllowed: true },
    B = { time: 1, zMin: 0, zMax: 1500, host: { startPath() {}, clearFor: (c, x, y, z, w, t, l, secs) => secs } };
  foresee(B, { id: 1, skill: S.hard, yaw: 1.2, x: 0, y: 0, z: 700, heading: 0 }, { lookAt: 0, veers: false }, o, { top: 200 });
  assert.deepEqual(o, { gx: 5000, gy: 0, gz: 700, want: 200, turnFactor: 0.6, loopAllowed: true });
}
console.log('foresight: all good');
