// A hosted starfighter battle on a PC too slow for it (public/js/game/hostrings.js), on a clock of its own: the page's
// queue of tasks with the ticker's rings and the frames in it, as main.js missedFrame and frame take them. The host must
// go on drawing, however slow; the rule it had before must fail the same check; a hidden tab keeps the battle's pace.
import assert from 'node:assert/strict';
import { HostRings } from '../public/js/game/hostrings.js';

const TICK = 1 / 30,
  RING = TICK * 1000;

// `secs` of a host whose battle step takes `step` ms and whose picture takes `draw` ms. Tasks run in the order they came;
// a frame is asked for as the one before it begins, and comes with the screen's next refresh.
function host({ step, draw, secs, hidden = false, rings = new HostRings() }) {
  let now = 0,
    last = 0,
    owed = 0,
    battle = 0,
    nextRing = RING;
  const queue = [],
    frames = [0],
    steps = real => {
      owed = Math.min(owed + real, 4 * TICK);
      while (owed >= TICK - 1e-9) {
        now += step;
        battle += TICK;
        owed -= TICK;
      }
    },
    begun = () => {
      const real = Math.min(0.1, (now - last) / 1000);
      last = now;
      return real;
    };
  let frameAt = hidden ? Infinity : 16;
  while (now < secs * 1000) {
    for (; nextRing <= now; nextRing += RING) queue.push({ at: nextRing });
    if (frameAt <= now) {
      queue.push({ at: frameAt, frame: true });
      frameAt = Infinity;
    }
    queue.sort((a, b) => a.at - b.at);
    const task = queue.shift();
    if (!task) {
      now = Math.min(nextRing, frameAt);
      continue;
    }
    if (task.frame) {
      frames.push(now);
      frameAt = now + 16;
      steps(begun());
      now += draw;
      rings.worked(now);
    } else {
      if (!hidden && now - last < 3 * RING) continue;
      if (!rings.due(now, hidden)) continue;
      steps(begun());
      rings.worked(now);
    }
  }
  frames.push(now);
  return { gap: Math.max(...frames.slice(1).map((t, i) => t - frames[i])), drawn: frames.length - 2, pace: battle / (now / 1000), waiting: queue.length };
}
const before = { worked() {}, due: () => true };

// a PC that keeps up: the rings do nothing, the battle has its pace
const quick = host({ step: 5, draw: 8, secs: 30 });
assert(quick.gap < 60 && quick.pace > 0.97, `a quick host: ${JSON.stringify(quick)}`);

// one far too slow: slow motion, but no frame waits for longer than one frame's work and one lot of steps
for (const [step, draw] of [[45, 60], [60, 120], [90, 250], [150, 100]]) {
  const r = host({ step, draw, secs: 60 }),
    most = 2 * (4 * step + draw) + 100;
  assert(r.gap <= most, `steps of ${step} ms and pictures of ${draw} ms: a frame waited ${Math.round(r.gap)} ms`);
  assert(r.waiting <= 1 + most / RING, `rings do not pile up: ${r.waiting}`);
}
// (the check sees the fault: every ring stepping the battle again)
const old = host({ step: 60, draw: 120, secs: 60, rings: before });
assert(old.gap > 5000 && old.waiting > 100, `without the rule the page stalls: ${JSON.stringify(old)}`);

// a hidden tab has no frames: the rings keep the battle at its pace, as long as the PC can
for (const step of [5, 20, 30]) {
  const r = host({ step, draw: 0, secs: 60, hidden: true });
  assert(r.pace > 0.98, `hidden, steps of ${step} ms: ${r.pace.toFixed(3)} of its pace`);
}
// shown again after a minute hidden: the next ring waits for a frame
const rings = new HostRings();
assert(rings.due(1000, true), 'hidden: every ring');
rings.worked(1040);
assert(rings.due(1041, true), 'hidden: also one that waited');
assert(!rings.due(1041, false) && !rings.due(1139, false), 'on show: not one that waited');
assert(rings.due(1140, false), 'on show: a late frame is stood in for');

console.log(`sf host rings: ok (slow host drew ${host({ step: 60, draw: 120, secs: 60 }).drawn} pictures in a minute, ${old.drawn} before)`);
