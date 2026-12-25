// A missile's smoke in the Starfighter modes is one unbroken trail (particlesim.js `smooth`), however its game's effect
// gives it off, at 30 and at 60 frames a second, with no more puffs than before. The strategy game's own smoke is untouched.
import assert from 'node:assert/strict';
import { ParticleSim } from '../public/js/particlesim.js';

const zero = [0, 0, 0],
  track = v => new Array(32).fill(v);
const smoke = over => ({
  pos: { point: zero },
  vel: { point: zero },
  accel: zero,
  gravity: 0,
  lifetime: 2,
  delay: 0,
  staticRot: true,
  tracks: [track(255), track(255), track(255), track(40), Array.from({ length: 32 }, (_, i) => 2 + i * 0.3), track(0), track(0)],
  randLife: 0,
  randScale: 0,
  randColor: [0, 0, 0, 0],
  randRot: 0,
  nBursts: 0,
  grid: 1,
  blend: 2,
  texture: 'smoke',
  ...over
});
const kinds = {
  'puffs in bursts, more than one a frame': smoke({
    burst: true,
    perBurst: 2,
    interval: 0.005,
    tracks: [track(255), track(255), track(255), track(40), Array.from({ length: 32 }, (_, i) => 7.5 + i * 1.3), track(0), track(0)]
  }),
  'puffs in bursts without end, the other way an effect says it': smoke({ burst: true, perBurst: 2, interval: 0.005, nBursts: 4294967295 }),
  'puffs one by one, small at first': smoke({ burst: false, interval: 1 / 100 })
};
const SPEED = 550;

// Flies one for `secs`, moved once a battle step (`steps` a second) however often it is drawn, and gives its puffs' places along the way, in order, and how wide each is drawn.
function fly(e, fps, smooth, detail = 1, steps = fps, secs = 1, busy = 0) {
  const sim = new ParticleSim();
  sim.total = busy * sim.cap; // (as other effects in the battle would fill it)
  sim.detail = detail;
  sim.defs.set('m', { emitters: [structuredClone(e)] });
  sim.create(1, 'm', { x: 0, vx: SPEED }, { smooth });
  const s = sim.systems.get(1);
  s.update(1 / fps);
  for (let i = 1; i <= secs * fps; i++) {
    s.f.x = (SPEED * Math.floor((i * steps) / fps + 1e-6)) / steps;
    s.update(1 / fps);
  }
  s.draw();
  const b = [...sim.batches.values()][0];
  return Array.from({ length: b.count }, (_, i) => ({ x: b.center[i * 4], wide: b.center[i * 4 + 3] * 2 })).sort((a, z) => a.x - z.x);
}
// the widest stretch between two puffs that neither covers
const gap = l => l.slice(1).reduce((n, p, i) => Math.max(n, p.x - l[i].x - (p.wide + l[i].wide) / 2), -Infinity);

for (const [name, e] of Object.entries(kinds))
  for (const [fps, steps] of [
    [30, 30],
    [60, 60],
    [60, 30],
    [47, 30],
    [144, 30],
    [20, 30]
  ])
    for (const detail of [1, 0.5]) {
      const l = fly(e, fps, true, detail, steps),
        was = fly(e, fps, false, 1);
      assert(gap(l) < 0, `${name}, ${fps} frames a second, ${steps} steps, detail ${detail}: puffs ${gap(l).toFixed(1)} units apart`);
      assert(l.length <= was.length + 2, `${name}: ${l.length} puffs, ${was.length} before`);
      const apart = l.slice(1).map((p, i) => p.x - l[i].x);
      assert(
        Math.max(...apart) < Math.min(...apart) * 1.01,
        `${name}, ${fps} frames, ${steps} steps: puffs lie evenly, ${Math.min(...apart)} to ${Math.max(...apart)}`
      );
      if (detail === 1)
        assert(Math.max(...l.map(p => p.wide)) <= Math.max(...e.tracks[4]) + 0.01, `${name}: no puff is larger than its effect makes them`);
    }
for (const [name, e] of Object.entries(kinds))
  for (const busy of [0.6, 0.95]) {
    const l = fly(e, 60, true, 1, 30, 1, busy);
    assert(gap(l) < 0, `${name}, with the particle budget ${busy * 100}% used: puffs ${gap(l).toFixed(1)} units apart`);
  }
{
  const many = fly(kinds['puffs in bursts, more than one a frame'], 60, true, 1, 30),
    was = fly(kinds['puffs in bursts, more than one a frame'], 60, false);
  assert(many.length < was.length / 2, `far fewer puffs where its game gives off hundreds: ${many.length}, ${was.length} before`);
}
const beads = fly(kinds['puffs in bursts, more than one a frame'], 30, false);
assert(gap(beads) > 1, 'the strategy game draws its own as it always has');
console.log('sf missile smoke: ok');
