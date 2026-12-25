// The air over a planet (sfair.js): wrecks fall onto the ground and never through a hill, the wind is loudest fast, in a
// dive and in a boost, skimming is felt only low and fast, haze never lies over the way ahead, and space has none of it.
import assert from 'node:assert/strict';

const { FALL, LandAir, breeze, fall, skimLand, startFall, stormOf, tipsOf, windLoud } = await import('../public/js/game/sfair.js');
const { SfFx } = await import('../public/js/game/sffx.js');
const { sfCraftFlight } = await import('../public/js/game/sfdefs.js');

// Flat ground with one steep ridge across it at x 400 to 600, 300 high.
const surfaceAt = x => (x > 400 && x < 600 ? 300 * (1 - Math.abs(x - 500) / 100) : 0),
  land = {
    surfaceAt,
    near: (x, y, z, room) => z - surfaceAt(x) < room || Math.abs(x - 500) < 100 + room,
    hit(ax, ay, az, bx, by, bz) {
      const n = Math.ceil(Math.hypot(bx - ax, by - ay, bz - az)) + 1;
      for (let i = 0; i <= n; i++) if (az + ((bz - az) * i) / n < surfaceAt(ax + ((bx - ax) * i) / n)) return Math.max(0, i - 1) / n;
      return -1;
    }
  };

for (const [vx, z] of [[200, 200], [420, 260], [60, 500], [-150, 80]])
  for (const dt of [1 / 144, 1 / 30, 0.1]) {
    const h = { x: 0, y: 0, z },
      v = { vx, vy: 20, vz: 10 };
    let t = 0,
      down = false;
    for (; !down && t < FALL.most; t += dt) {
      down = fall(land, h, v, dt);
      assert(h.z >= surfaceAt(h.x) - 1, `a wreck stays over the ground (x ${h.x.toFixed()}, z ${h.z.toFixed()})`);
    }
    assert(down, 'a wreck comes down');
    assert(h.x < 600, 'the ridge stops a wreck that meets it');
  }

const type = { num: (k, d = 0) => d, str: () => '', bool: () => false, list: () => [], name: 'Test' },
  craft = o => ({ type, maxSpeed: 100, x: 0, y: 0, z: 200, heading: 0, pitch: 0, ...o }),
  top = 100 * sfCraftFlight(type).pace,
  slow = windLoud(craft({ speed: top * 0.3 })),
  fast = windLoud(craft({ speed: top }));
assert(windLoud(craft({ speed: 0 })) === 0 && slow > 0 && fast > slow * 3, 'the wind grows with speed');
assert(windLoud(craft({ speed: top, pitch: -1 })) > fast + 0.2, 'and in a dive');
assert(windLoud(craft({ speed: top, pitch: 1 })) === fast, 'not in a climb');
assert(windLoud(craft({ speed: top }), 1) > fast + 0.1, 'and in a boost');

assert.equal(skimLand(land, craft({ speed: top * 1.3, z: 200 })), 0, 'high up nothing is skimmed');
assert.equal(skimLand(land, craft({ speed: top * 0.4, z: 15 })), 0, 'nor slowly');
const low = skimLand(land, craft({ speed: top * 1.3, z: 12 }));
assert(low > 0.5 && low > skimLand(land, craft({ speed: top * 1.3, z: 40 })), 'the lower, the harder');
assert(skimLand(land, craft({ speed: top * 1.3, x: 420, z: 100, heading: Math.PI / 2 })) > 0.3, 'a wall to the side counts too');

for (let t = 0; t < 60; t += 0.5) {
  const w = breeze({ windTo: 1 }, t);
  assert(w.gust >= 0 && w.gust <= 1 && w.speed > 4 && stormOf(w.speed) < 0.05, 'a clear day has a breeze and no storm');
}

// What is drawn about the craft
const world = { units: [], time: 0 },
  lead = craft({ speed: top * 1.3, id: 1 }),
  air = new LandAir({ chase: { on: true, boosting: 1 } }, world, land, [0.7, 0.7, 0.75]),
  drawn = [],
  fx = { smoke: { add: (...a) => drawn.push(a) }, fire: { add() {} } },
  eye = { x: 0, y: 0, z: 200 };
let most = 0;
for (let i = 0; i < 40; i++) {
  air.step(1 / 60, lead, eye);
  drawn.length = 0;
  air.draw(fx, eye);
  most = Math.max(most, drawn.length);
  for (const [x, y, z, , , , , a] of drawn) {
    const d = Math.hypot(x - eye.x, y - eye.y, z - eye.z);
    assert(a < 0.4, 'the haze is thin');
    assert((x - eye.x) / d < 0.986, 'and never over the way ahead');
    assert(z > surfaceAt(x), 'and in the air');
  }
  eye.x += 7;
}
assert(most > 5 && most < 160, `there is some of it (${most})`);
air.step(1 / 60, null, eye);
drawn.length = 0;
air.draw(fx, eye);
assert.equal(drawn.length, 0, 'none without a craft');

// A craft shot down over the land
{
  const { Vector3, Quaternion } = await import('three');
  const holder = { position: new Vector3(0, 0, 150), quaternion: new Quaternion() },
    path = { size: 30, heading: 0, pitch: 0, roll: 0 };
  startFall(air, path, holder.position, 150, 0, 0);
  let n = 0;
  while (path.fall.step(holder, 1 / 60)) {
    air.step(1 / 60, null, eye);
    n++;
  }
  assert(n > 30 && n < FALL.most * 60 && path.pitch < -0.4, 'it noses down as it falls');
  assert.equal(air.falls.size, 1, 'its smoke hangs for a while');
  for (let i = 0; i < 200; i++) air.step(1 / 60, null, eye);
  assert.equal(air.falls.size, 0, 'and goes');
}

// Sparks fall over a planet only: in space a blast is drawn as it always was.
const blast = air => {
  const out = [],
    put = (...a) => out.push(a);
  SfFx.prototype.drawBlast.call({ air, smoke: { add: put }, fire: { add: put }, glow: { add() {} }, dropped: SfFx.prototype.dropped }, { x: 0, y: 0, z: 500, size: 60, big: true, age: 0.6, life: 3, seed: 5 }, 60);
  return out;
};
assert.deepEqual(blast(null), blast(undefined), 'space has no air');
const mean = L => L.reduce((s, a) => s + a[2], 0) / L.length,
  sparks = L => L.filter(a => a.length > 13);
assert(mean(sparks(blast(air))) < mean(sparks(blast(null))) - 4, 'over a planet the sparks fall');
// Vapour comes off the same tip on both sides of a craft with two pairs of wings, whatever the last hair of its width.
for (const [up, down] of [[6, 6.01], [6.01, 6]])
  assert.deepEqual(tipsOf([[0, 9, 0], [-6.02, 0, 2], [-6, 0, -2], [up, 0, 2], [down, 0, -2], [3, 0, 1]]), [[-6.02, 0, 2], [6.02, 0, 2]], 'an X-wing');
assert.deepEqual(tipsOf([[0, 9, 0], [-6, 0, 1], [8, 2, 0], [5, 0, 1]]), [[-6, 0, 1], [8, 2, 0]], 'a lopsided craft: its widest points');
console.log('sf air ok: wrecks land, the wind, skimming, haze off the way ahead, space unchanged');
