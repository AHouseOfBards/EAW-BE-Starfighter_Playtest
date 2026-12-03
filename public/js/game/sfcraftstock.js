// The page's stock of craft models built ahead (model.js prebuildModel) in a Starfighter battle. Its squadrons come
// in waves, several at once: their craft take models from the stock instead of all building theirs in one frame. The
// stock is topped up a model at a time, on frames with time to spare, for each kind of craft the battle has.
// Before the battle goes live it is filled for the opening: the AI squadrons every side jumps in with (their kinds are
// the side's AI fighter pool, picked at random, so a little over an even share of each) and each pilot's pick. Those
// all arrive in the go-live step, and their models would otherwise all be built in one frame.
import { getModelData, prebuildModel, prebuiltCount } from '../model.js';
import { db } from '../gamedata.js';
import { unitTeamColor } from './teamcolor.js';
import { sfSquadsPerSide } from './starfightermodes.js';

const LOOK_MS = 2000,
  // (models kept of each kind: a squadron's worth, at most)
  MOST = 6,
  // (a frame that has taken longer than this builds none)
  BUSY_MS = 14,
  // (before go-live: ms of each frame spent building the opening's models)
  OPEN_MS = 3;

export class CraftStock {
  constructor(world) {
    this.world = world;
    this.want = new Map(); // model -> Map(team colour's value -> { color, n })
    this.open = new Map(); // the same, for the opening (until the battle goes live)
    this.lookAt = 0;
  }

  // Once a frame, `took` ms into it.
  frame(now, took) {
    const m = this.world.starfighterMode;
    if (m && !m.matchLive) {
      if (now >= this.lookAt) {
        this.lookAt = now + LOOK_MS;
        this.lookOpening(m);
      }
      const end = performance.now() + OPEN_MS;
      while (performance.now() < end && this.buildOne(this.open));
      return;
    }
    if (this.open.size) this.open = new Map();
    if (now >= this.lookAt) {
      this.lookAt = now + LOOK_MS;
      this.look();
    }
    if (took > BUSY_MS) return;
    this.buildOne(this.want);
  }

  // Builds one model `wants` is short of; false when it is short of none.
  buildOne(wants) {
    for (const [model, byColor] of wants)
      for (const { color, n } of byColor.values())
        if (prebuiltCount(model, color) < n) {
          prebuildModel(model, color, 1);
          return true;
        }
    return false;
  }

  // `n` more of `craft` flown by `player`, with the model and team colour its unit takes (sim.js takeModelShape).
  add(wants, craft, player, n) {
    const model = getModelData(craft.str('Space_Model_Name'));
    if (!model || !(n > 0)) return;
    const w = this.world,
      color = player && player.id >= 0 ? unitTeamColor(w.colorize !== false, craft, player.factionName, player.color) : null;
    let byColor = wants.get(model);
    if (!byColor) wants.set(model, (byColor = new Map()));
    const key = color ? color.getHex() : -1,
      had = byColor.get(key);
    byColor.set(key, { color, n: (had?.n || 0) + n });
  }

  // `n` squadrons of `type` flown by `player`: each of its craft.
  addSquads(wants, type, player, n) {
    const per = new Map();
    for (const name of type.has('Squadron_Units') ? type.list('Squadron_Units') : [type.name]) {
      const craft = db.type(name);
      if (craft) per.set(craft, (per.get(craft) || 0) + 1);
    }
    for (const [craft, k] of per) this.add(wants, craft, player, k * n);
  }

  // What the opening brings (starfightermode.js beginLiveBattle, starfighterai.js spawnAiWave).
  lookOpening(m) {
    const w = this.world,
      wants = new Map();
    for (const team of m.teams || []) {
      const st = m.teamState?.get(team.id),
        pool = (st?.fleet?.aiFighters || []).map(n => db.type(n)).filter(Boolean),
        // (every AI pilot of a side has its colour: starfightermode.js init)
        base = w.players.find(p => p.team === team);
      if (!st || !base) continue;
      const humans = w.players.filter(p => p.team === team && p.human),
        squads = m.rules?.openingWave ? m.rules.openingWave(Math.max(0, sfSquadsPerSide(m.kind, m.options) - humans.length)) : 0;
      if (pool.length && squads > 0) {
        const even = squads / pool.length,
          each = Math.min(squads, Math.ceil(even + 0.5 * Math.sqrt(even)));
        for (const t of pool) this.addSquads(wants, t, base, each);
      }
      for (const p of humans) {
        const key = m.playerState?.get(p.id)?.queuedShip,
          t = key && db.type(key);
        if (t) this.addSquads(wants, t, p, 1);
      }
    }
    this.open = wants;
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
