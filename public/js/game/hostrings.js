// When a hosted starfighter battle is stepped by its ticker (main.js missedFrame) rather than by a frame. The ticker
// rings every tick from a worker, which goes on while the host's tab is hidden: then the rings step the battle. With the
// tab on show the frames do it, and a ring only stands in for one that is late (LATE seconds). Rings that come during the
// page's work wait in its queue, and if each of them stepped the battle again, a PC too slow for a moment would work on
// rings alone: few frames, and no news read from anyone for as long as the queue is. So:
// - rings that waited are one ring, taken after whatever else the page had waiting;
// - late is counted from the end of the last work, a frame's or a ring's: a frame that waits comes before more steps.
// The battle slows down instead.
const LATE = 0.1;

export class HostRings {
  // `step` is what a ring does; `later(f)` runs f after what waits in the page's queue.
  constructor(step, later = queueEnd()) {
    this.step = step;
    this.later = later;
    this.waits = false;
    this.ended = -Infinity;
  }

  ring() {
    if (this.waits) return;
    this.waits = true;
    this.later(() => {
      this.waits = false;
      this.step();
    });
  }

  // Work on the page ended at `now` (ms).
  worked(now) {
    this.ended = now;
  }

  // Whether the ring taken at `now` steps the battle.
  due(now, hidden) {
    return hidden || now - this.ended >= LATE * 1000;
  }
}

// (a message to itself: a timer would be held back in a hidden tab)
function queueEnd() {
  const { port1, port2 } = new MessageChannel();
  let run = null;
  port1.onmessage = () => run();
  return f => {
    run = f;
    port2.postMessage(0);
  };
}
