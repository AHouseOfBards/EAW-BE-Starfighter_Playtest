// A hosted starfighter battle on a PC too slow for it (public/js/game/hostrings.js), on a clock of its own: the page's
// queue of tasks with the ticker's rings, the frames and the other pages' news in it, as main.js missedFrame and frame
// take them. The host must go on drawing and reading, however slow; the rule it had before must fail the same check; a
// hidden tab keeps the battle's pace.
import assert from 'node:assert/strict';
import { HostRings } from '../public/js/game/hostrings.js';

const TICK = 1 / 30,
  RING = TICK * 1000;

// `secs` of a host whose battle step takes `step` ms and whose picture takes `draw` ms, with news from another page every
// 50 ms. Tasks run in the order they came; a frame is asked for as the one before it begins, and comes with the screen's
// next refresh. `old`: the rule before, every ring for itself and late counted from the start of the last work.
function host({ step, draw, secs, hidden = false, old = false }) {
  let now = 0,
    last = 0,
    owed = 0,
    battle = 0,
    nextRing = RING,
    nextNews = 50,
    frameAt = hidden ? Infinity : 16,
    waited = 0;
  const queue = [],
    frames = [0],
    steps = () => {
      const real = Math.min(0.1, (now - last) / 1000);
      last = now;
      owed = Math.min(owed + real, 4 * TICK);
      while (owed >= TICK - 1e-9) {
        now += step;
        battle += TICK;
        owed -= TICK;
      }
    },
    ring = () => {
      if (!hidden && now - last < 3 * RING) return;
      if (!old && !rings.due(now, hidden)) return;
      steps();
      rings.worked(now);
    },
    rings = new HostRings(ring, f => queue.push(f)),
    tasks = {
      ring: old ? ring : () => rings.ring(),
      frame: () => {
        frames.push(now);
        frameAt = now + 16;
        steps();
        now += draw;
        rings.worked(now);
      }
    };
  while (now < secs * 1000) {
    const came = [];
    for (; nextRing <= now; nextRing += RING) came.push([nextRing, tasks.ring]);
    for (; nextNews <= now; nextNews += 50) {
      const at = nextNews;
      came.push([at, () => (waited = Math.max(waited, now - at))]);
    }
    if (frameAt <= now) came.push([frameAt, tasks.frame]), (frameAt = Infinity);
    queue.push(...came.sort((a, b) => a[0] - b[0]).map(c => c[1]));
    if (queue.length) queue.shift()();
    else now = Math.min(nextRing, frameAt, nextNews);
  }
  frames.push(now);
  return { gap: Math.max(...frames.slice(1).map((t, i) => t - frames[i])), drawn: frames.length - 2, pace: battle / (now / 1000), waited, left: queue.length };
}

// a PC that keeps up: the rings do nothing, the battle has its pace
const quick = host({ step: 5, draw: 8, secs: 30 });
assert(quick.gap < 60 && quick.pace > 0.97 && quick.waited < 60, `a quick host: ${JSON.stringify(quick)}`);

// one far too slow: slow motion, but neither a frame nor the news waits for longer than a frame's work and one lot of steps
for (const [step, draw] of [[45, 60], [60, 120], [90, 250], [150, 100]]) {
  const r = host({ step, draw, secs: 60 }),
    most = 2 * (4 * step + draw) + 100;
  assert(r.gap <= most, `steps of ${step} ms and pictures of ${draw} ms: a frame waited ${Math.round(r.gap)} ms`);
  assert(r.waited <= most, `steps of ${step} ms and pictures of ${draw} ms: news waited ${Math.round(r.waited)} ms`);
}
// (the check sees the fault: every ring stepping the battle again)
const old = host({ step: 60, draw: 120, secs: 60, old: true });
assert(old.gap > 5000 && old.waited > 5000, `without the rule the page stalls: ${JSON.stringify(old)}`);

// a hidden tab has no frames: the rings keep the battle at its pace, as long as the PC can
for (const step of [5, 20, 30]) {
  const r = host({ step, draw: 0, secs: 60, hidden: true }),
    was = host({ step, draw: 0, secs: 60, hidden: true, old: true });
  assert(r.pace > 0.98 && r.pace >= was.pace - 0.005, `hidden, steps of ${step} ms: ${r.pace.toFixed(3)} of its pace, ${was.pace.toFixed(3)} before`);
}
// (and no slower than before where the PC cannot, but the news is read)
const slow = host({ step: 60, draw: 0, secs: 60, hidden: true }),
  slowWas = host({ step: 60, draw: 0, secs: 60, hidden: true, old: true });
assert(slow.pace >= slowWas.pace - 0.01 && slow.waited < 600 && slowWas.waited > 5000, `hidden and slow: ${JSON.stringify([slow, slowWas])}`);

// shown again after a minute hidden: a ring waits for a frame
const rings = new HostRings(() => {}, f => f());
assert(rings.due(1000, true), 'hidden: every ring');
rings.worked(1040);
assert(rings.due(1041, true), 'hidden: also one that waited');
assert(!rings.due(1041, false) && !rings.due(1139, false), 'on show: not one that waited');
assert(rings.due(1140, false), 'on show: a late frame is stood in for');

console.log(`sf host rings: ok (a slow host drew ${host({ step: 60, draw: 120, secs: 60 }).drawn} pictures in a minute, ${old.drawn} before)`);
