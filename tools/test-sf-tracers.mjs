// A bullet's tracer (sfshotstyles.js), without the game: the front one is the shot itself, the rest of its burst follows
// behind it, none reaches back past the gun or on past where the shot landed, and all are gone soon after. Runs on CI.
import assert from 'node:assert/strict';
globalThis.location ||= { search: '' };
globalThis.addEventListener ||= () => {};
const { ShotStyles } = await import('../public/js/game/sfshotstyles.js');

const S = new ShotStyles(),
  sprites = { add() {} },
  none = { add: () => assert.fail('a tracer is not drawn in the old streaks') };
let drawn = [];
const threads = { add: (x, y, z, dx, dy, dz, wide, long) => drawn.push({ x, long, wide }) };
const style = { color: [1, 0.5, 0.1], tracer: { wide: 2, long: 60, rounds: 4, apart: 80, stray: 3 }, muzzle: { size: 0, secs: 0.01, color: [1, 1, 1], core: 0 } };
const shot = { def: { _sfStyle: style }, x: 0, y: 0, z: 0, sx: 0, sy: 0, sz: 0, vx: 1800, vy: 0, vz: 0, speed: 1800, age: 0.3 };
const HIT = 900;
let stamp = 0,
  most = 0,
  after = 0;
const world = {};
for (let f = 0; f < 90; f++) {
  drawn = [];
  S.begin(world, 1 / 60, { x: 0, y: -500, z: 0 }, -1, threads);
  shot.x += 30;
  if (shot.x <= HIT) S.draw(shot, sprites, none, ++stamp);
  else stamp++;
  S.end(sprites, none, stamp);
  if (shot.x <= HIT) assert.ok(drawn.some(d => d.x === shot.x) , 'the front one is the shot');
  else if (drawn.length) after = shot.x;
  most = Math.max(most, drawn.length);
  for (const d of drawn) {
    assert.ok(d.x <= HIT + 1e-6, 'none past where it landed');
    assert.ok(d.x - d.long >= -1e-6, 'none back past the gun');
  }
}
assert.equal(most, 4, 'the whole burst is seen');
assert.ok(after > HIT && after < HIT + 360, 'the rest fly on to where it landed, and no further');
assert.equal(S.bursts.length, 0, 'nothing kept');

// A torpedo's scorch goes on the ship it struck, even where the mod's own shape for that ship stops shots short of its
// hull; never on a ship that is only behind what was struck, nor through a shield.
{
  const at = new Float32Array([0, -400, -400, 0, 400, -400, 0, 0, 400]), // (a hull: one plate square to the shot's way)
    geometry = { vertices: { pos: at }, nVerts: 3, indices: [0, 1, 2] },
    ship = { x: 300, y: 0, z: 0, hitRadius: 400, coll: 1, shield: 0, rawModel: { bones: [], meshes: [{ name: 'hull', bone: 0, subs: [{ geometry }] }] } },
    torpedo = { vx: 300, vy: 0, vz: 0, speed: 300, from: null },
    turned = new Array(16).fill(0),
    T = new ShotStyles(),
    here = { units: [ship], hitPart: 'kept', meshStep: (u, x0, y0, z0, x1) => ((here.hitPart = null), x0 <= here.stops && x1 >= here.stops ? 0.5 : -1), stops: 0 };
  turned[0] = turned[5] = turned[10] = turned[15] = 1;
  turned[12] = ship.x;
  ship.obj = { matrix: { elements: turned } };
  T.world = here;
  const hull = T.hullAt(torpedo, 0, 0, 0);
  assert.equal(hull?.u, ship, 'a shot stopped 300 short of the hull scorches it');
  assert.ok(Math.abs(hull.at[0]) < 1, 'on its plating');
  assert.equal(here.hitPart, 'kept', "and the battle's own record of the part last struck is left alone");
  here.stops = 250;
  assert.equal(T.hullAt(torpedo, 0, 0, 0), null, 'a craft or a rock struck in front of a ship leaves no scorch on it');
  here.stops = 0;
  here.units = [{ isFighter: true, x: 5, y: 0, z: 0, hitRadius: 10 }, ship];
  assert.equal(T.hullAt(torpedo, 0, 0, 0), null, 'nor a craft struck close to the ship');
  here.units = [ship];
  ship.shield = 100;
  assert.equal(T.hullAt(torpedo, 0, 0, 0), null, 'nor a shot its shield took');
}

// A round light is drawn nearer the camera, before a hull that runs through it, and looks as large as it is.
{
  const T = new ShotStyles(),
    seen = [];
  T.cam = { x: 0, y: -1000, z: 0 };
  T.light({ add: (...a) => seen.push(a) }, 0, 0, 0, 40, 1, 1, 1, 1);
  const [, y, , size] = seen[0];
  assert.ok(Math.abs(y + 40) < 1e-6, 'as much nearer as it is large');
  assert.ok(Math.abs(size / (y + 1000) - 40 / 1000) < 1e-9, 'as large to the eye');
}
console.log('sf tracers: ok');
