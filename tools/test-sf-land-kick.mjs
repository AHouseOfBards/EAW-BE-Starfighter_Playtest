// What a low craft throws up off the ground or water in the Starfighter modes (sflandkick.js) rises behind it, most of
// it from its engines: at every speed, height, bank and size, and however far the drawn craft is behind the battle's.
import assert from 'node:assert/strict';
import { LandKick } from '../public/js/game/sflandkick.js';

const land = { water: 0, heightAt: () => -20, surfaceAt: () => 0 };
let n = 0,
  behindIt = 0;
for (const speed of [70, 200, 500])
  for (const z of [6, 25, 50])
    for (const roll of [0, 0.8, -1.4])
      for (const size of [6, 12, 30])
        for (const lag of [0, 1])
          for (const heading of [0, 2.2]) {
            const kick = new LandKick(land, [1, 1, 1]),
              c = Math.cos(heading),
              s = Math.sin(heading),
              behind = lag ? speed / 30 : 0,
              m = new Array(16).fill(0);
            kick.water = { kind: 'water', colour: [1, 1, 1] };
            m[12] = 100 - c * behind;
            m[13] = 50 - s * behind;
            m[14] = z;
            const u = { id: 7, isFighter: true, x: 100, y: 50, z, heading, roll, speed, visualRadius: size, obj: { visible: true, matrix: { elements: m } } },
              world = { units: [u], possessedEntityId: 7 };
            for (let i = 0; i < 40; i++) kick.fly(world, 1 / 60, { x: 0, y: 0, z: 40 });
            const back = kick.puffs.map(p => (m[12] - p.x) * c + (m[13] - p.y) * s),
              on = kick.puffs.map(p => (p.vx * c + p.vy * s) / speed);
            assert(back.length > 0, `it throws something up (${speed}, ${z}, ${size})`);
            assert(Math.min(...back) >= -1e-6, `none in front (${Math.min(...back).toFixed(1)} at speed ${speed}, height ${z}, bank ${roll}, size ${size})`);
            behindIt += back.filter(b => b > size * 0.5).length;
            assert(Math.max(...on) < 0.6, 'and it falls behind the craft');
            n += back.length;
          }
// (over all of them: a slow, high craft throws up too few to tell by)
assert(behindIt > n * 0.65, `most of it from behind the craft (${behindIt} of ${n})`);
console.log(`sf land kick: ok (${n} puffs)`);
