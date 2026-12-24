// When a hosted starfighter battle is stepped by its ticker (main.js missedFrame) rather than by a frame. The ticker
// rings every tick from a worker, which goes on while the host's tab is hidden: then every ring steps the battle. With
// the tab on show the frames do it, and a ring only stands in for one that is late (LATE seconds). Late is counted from
// the end of the last work, a frame's or a ring's: rings that came during it wait in the page's queue, and if each of them
// stepped the battle again, a PC too slow for a moment would work on rings alone, and the page would draw nothing, read no
// keys and answer nobody. So a frame that waits always comes before more steps; the battle slows down instead.
const LATE = 0.1;

export class HostRings {
  constructor() {
    this.ended = -Infinity;
  }

  // Work on the page ended at `now` (ms).
  worked(now) {
    this.ended = now;
  }

  // Whether the ring at `now` steps the battle.
  due(now, hidden) {
    return hidden || now - this.ended >= LATE * 1000;
  }
}
