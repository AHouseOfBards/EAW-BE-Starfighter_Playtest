// The page's stock of craft models built ahead (model.js prebuildModel) in a Starfighter battle. Its squadrons come
// in waves, several at once: their craft take models from the stock instead of all building theirs in one frame. The
// stock is topped up a model at a time, on frames with time to spare, for each kind of craft the battle has.
import { prebuildModel, prebuiltCount } from '../model.js';
import { unitTeamColor } from './teamcolor.js';

const LOOK_MS = 2000,
  // (models kept of each kind: a squadron's worth, at most)
  MOST = 6,
  // (a frame that has taken longer than this builds none)
  BUSY_MS = 14;

export class CraftStock {
  constructor(world) {
    this.world = world;
    this.want = new Map(); // model -> Map(team colour's value -> { color, n })
    this.lookAt = 0;
  }

  // Once a frame, `took` ms into it.
  frame(now, took) {
    if (now >= this.lookAt) {
      this.lookAt = now + LOOK_MS;
      this.look();
    }
    if (took > BUSY_MS) return;
    for (const [model, byColor] of this.want)
      for (const { color, n } of byColor.values())
        if (prebuiltCount(model, color) < n) {
          prebuildModel(model, color, 1);
          return;
        }
  }

  look() {
    const w = this.world;
    for (const f of w.units) {
      const q = f.squad;
      if (!f.isFighter || !q || f.dead || !f.model) continue;
      const model = f.model.model,
        color = f.player && f.player.id >= 0 ? unitTeamColor(w.colorize !== false, f.type, f.player.factionName, f.player.color) : null;
      let byColor = this.want.get(model);
      if (!byColor) this.want.set(model, (byColor = new Map()));
      const key = color ? color.getHex() : -1,
        had = byColor.get(key);
      byColor.set(key, { color, n: Math.min(MOST, Math.max(had?.n || 0, q.fighters.length)) });
    }
  }
}
