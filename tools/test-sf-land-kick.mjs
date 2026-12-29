// What a low craft throws up off the ground or water in the Starfighter modes (sflandkick.js) rises behind it, most of
// it from its engines: at every speed, height, bank and size, and however far the drawn craft is behind the battle's.
import assert from 'node:assert/strict';
import { LandKick, clearOf, dustColour } from '../public/js/game/sflandkick.js';

const land = { water: 0, heightAt: () => -20, surfaceAt: () => 0 };
let n = 0,
  behindIt = 0;
for (const speed of [70, 200, 500])
  for (const z of [6, 25, 50])
    for (const roll of [0, 0.8, -1.4])
      for (const size of [6, 12, 30])
        // (as fast as the battle has it, a step behind, and from its cockpit, where it is not drawn and its matrix is old)
        for (const lag of [0, 1, 2])
          for (const heading of [0, 2.2]) {
            const kick = new LandKick(land, [1, 1, 1]),
              c = Math.cos(heading),
              s = Math.sin(heading),
              behind = lag ? speed / 30 : 0,
              m = new Array(16).fill(0);
            kick.water = { kind: 'water', colour: [1, 1, 1] };
            const at = [100 - c * behind, 50 - s * behind];
            if (lag < 2) [m[12], m[13], m[14]] = [...at, z];
            const u = { id: 7, isFighter: true, x: 100, y: 50, z, heading, roll, speed, visualRadius: size, obj: { visible: lag < 2, matrix: { elements: m } } },
              world = { units: [u], possessedEntityId: 7 };
            for (let i = 0; i < 40; i++) kick.fly(world, 1 / 60, lag < 2 ? { x: 0, y: 0, z: 40 } : { x: at[0], y: at[1], z: z + 1 });
            // (from its cockpit a few small bits go by the canopy's sides: none near the nose, none large, never many)
            const past = kick.puffs.filter(p => p.bit === 3);
            assert(lag === 2 || !past.length, 'only from the cockpit');
            assert(past.length <= 28, `a few (${past.length})`);
            kick.puffs = kick.puffs.filter(p => p.bit !== 3);
            const back = kick.puffs.map(p => (at[0] - p.x) * c + (at[1] - p.y) * s),
              lost = kick.puffs.map(p => speed - (p.vx * c + p.vy * s));
            assert(back.length > 0, `it throws something up (${speed}, ${z}, ${size})`);
            assert(Math.min(...back) >= -1e-6, `none in front (${Math.min(...back).toFixed(1)} at speed ${speed}, height ${z}, bank ${roll}, size ${size})`);
            behindIt += back.filter(b => b > size * 0.5).length;
            assert(Math.min(...lost) > speed * 0.15, 'and it falls behind the craft');
            n += back.length;
          }
{
  const kick = new LandKick(land, [1, 1, 1]),
    u = { id: 7, isFighter: true, x: 0, y: 0, z: 12, heading: 0, roll: 0, speed: 200, visualRadius: 10, obj: { visible: false } };
  kick.water = { kind: 'water', colour: [1, 1, 1] };
  // (in a hard turn, over land lower than it: a bit that flew on by itself would cross the nose)
  const ids = new Set();
  for (let i = 0; i < 300; i++) {
    u.heading += 1.2 / 60;
    const c = Math.cos(u.heading),
      s = Math.sin(u.heading);
    u.x += (c * u.speed) / 60;
    u.y += (s * u.speed) / 60;
    const eye = { x: u.x, y: u.y, z: 13 },
      add = (x, y, z, size, r, g, b, a, cell, spin, tall, solid, how) => {
        if (how !== 1 || tall !== 3.2) return;
        const ahead = (x - eye.x) * c + (y - eye.y) * s,
          aside = Math.abs((y - eye.y) * c - (x - eye.x) * s);
        assert(aside > 0.43 * ahead && aside >= 11.5, `well off the nose (${ahead.toFixed(1)} ahead, ${aside.toFixed(1)} aside)`);
        assert(size < 0.45 && z < 17, `small, and hardly higher than the eye (${size.toFixed(2)}, ${z.toFixed(1)})`);
      };
    kick.draw({ units: [u], possessedEntityId: 7 }, { smoke: { add } }, 1 / 60, eye);
    for (const p of kick.puffs) if (p.bit === 3) ids.add(p);
  }
  const seen = ids.size;
  assert(seen > 50 && seen < 150, `some of it seen from the cockpit (${seen} in 5 s)`);
}
// The pilot's own craft is never hidden behind its spray: thin between the view and it, whole beside, below and past it.
const own = { x: 50, y: 0, z: 0, r: 10 },
  eye = { x: 0, y: 0, z: 0 };
assert(clearOf(own, eye, { x: 40, y: 0, z: -3 }, 8) < 0.2, 'thin over the craft');
assert.equal(clearOf(own, eye, { x: 40, y: 25, z: 0 }, 8), 1);
assert.equal(clearOf(own, eye, { x: 40, y: 0, z: -22 }, 8), 1);
assert.equal(clearOf(own, eye, { x: 90, y: 0, z: 0 }, 8), 1);
assert.equal(clearOf(null, eye, { x: 40, y: 0, z: 0 }, 8), 1);
// (over all of them: a slow, high craft throws up too few to tell by)
assert(behindIt > n * 0.65, `most of it from behind the craft (${behindIt} of ${n})`);
// Loose snow is as thick and wide at cruising speed as at boost; dust there is thinner, and at boost both are as they were.
const thrown = (kind, speed) => {
  const kick = new LandKick({ water: null, surfaceAt: () => 0 }, [1, 1, 1]);
  kick.at = () => ({ kind, colour: [1, 1, 1] });
  const u = { id: 1, isFighter: true, x: 0, y: 0, z: 14, heading: 0, roll: 0, speed, visualRadius: 10, obj: { visible: false } };
  for (let i = 0; i < 200; i++) kick.fly({ units: [u], possessedEntityId: 2 }, 1 / 60, { x: 0, y: 0, z: 40 });
  assert(kick.puffs.every(p => p.x <= 1e-6), 'none in front');
  const puffs = kick.puffs.filter(p => !p.bit),
    mean = k => puffs.reduce((a, p) => a + Math.abs(p[k]), 0) / puffs.length;
  return { size: mean('size'), wide: mean('vy'), most: Math.max(...puffs.map(p => p.size)) };
};
for (const speed of [170, 240]) {
  const snow = thrown('snow', speed),
    dust = thrown('dust', speed);
  assert(snow.size > dust.size * 1.25 && snow.wide > dust.wide * 1.25, `snow is fuller at cruise (${speed})`);
}
assert(Math.abs(thrown('snow', 400).most - thrown('dust', 400).most) < 1e-6, 'and at boost as it was');
// From loose ground onto hard the dust thins out: it doesn't end at the edge. Its grains lie low and are soon down.
{
  const loose = { kind: 'dust', colour: [1, 1, 1] },
    hard = { kind: 'paved', colour: [0, 0, 0] },
    kick = new LandKick({ water: null, surfaceAt: () => 0 }, [1, 1, 1]),
    u = { id: 1, isFighter: true, x: -200, y: 0, z: 12, heading: 0, roll: 0, speed: 200, visualRadius: 10, obj: { visible: false } },
    share = secs => {
      kick.puffs = [];
      for (let i = 0; i < secs * 60; i++) (u.x += 200 / 60), kick.fly({ units: [u], possessedEntityId: 1 }, 1 / 60, { x: u.x - 60, y: 0, z: 40 });
      return kick.puffs.filter(p => !p.bit && p.G === loose).length / kick.puffs.filter(p => !p.bit).length;
    };
  kick.at = x => (x < 0 ? loose : hard);
  assert.equal(share(0.5), 1);
  assert(kick.puffs.some(p => p.bare) && kick.puffs.every(p => !p.bare || p.z + p.vz ** 2 / (2 * p.falls) < 4), 'grains, and low ones');
  u.x = 1;
  const first = share(0.2),
    then = share(0.4);
  assert(first > then && then > 0.05 && first > 0.6, `it thins out (${first.toFixed(2)}, ${then.toFixed(2)})`);
  share(0.3);
  assert.equal(share(0.5), 0);
}
// The colour of dust: earth over green ground, grey over grey, and never green, pink or violet.
{
  const WHITE = [1, 1, 1],
    SUN = [1, 0.95, 0.55],
    BLUE = [0.45, 0.65, 1];
  for (const g of [0.2, 0.5, 0.9]) {
    const [r, gr, b] = dustColour('grit', [g, g, g], WHITE);
    assert(Math.max(r, gr, b) - Math.min(r, gr, b) < 0.01, `grey ground, grey dust (${[r, gr, b]})`);
  }
  for (const [kind, c] of [['grass', [0.25, 0.42, 0.14]], ['dust', [0.5, 0.52, 0.2]], ['grit', [0.3, 0.45, 0.3]]])
    for (const light of [WHITE, SUN]) {
      const [r, g, b] = dustColour(kind, c, light);
      assert(g <= r + 0.005 && g < (r + b) / 2 + 0.04, `green ground, no green dust (${[r, g, b]})`);
    }
  for (const c of [[0.5, 0.5, 0.5], [0.3, 0.42, 0.5]]) {
    const [r, g, b] = dustColour('dust', c, BLUE);
    assert(b > g && g > r && g > (r + b) / 2 - 0.08, `blue light, blue dust and no violet (${[r, g, b]})`);
  }
}
console.log(`sf land kick: ok (${n} puffs)`);
