// The land as the scope shows it (sfnavscope.js), the same way for every land map: what stands as high as the craft or higher
// is solid, everything else is free to fly. So a street is a clear way between blocks, a tunnel a clear way through the ground,
// a valley the gap between two hills, and nothing about a map has to be drawn for it by hand. Under the craft, rising ground is
// two quiet tones. Everything is an outline in the battle's own units, so it is sharp at any size and can be turned with the
// craft. The outlines are worked out by sfmapwork.js, on a thread of its own.
import { weatherHides } from './sfweather.js';
import { sideColour, radarMark } from './sfcolours.js';
import { SMALL_GUN } from './sflandbase.js';
import { STEP, mapOf } from './sfmapwork.js';

// Few colours, each with one meaning, all of them the HUD's own (sfhud.js): bronze is land, gold what to go for, white the
// pilot, blue a way up or down, green and red the two sides.
export const INK = {
  dish: 'rgba(7, 11, 10, 0.92)',
  free: 'rgb(9, 12, 11)',
  low: 'rgba(168, 148, 72, 0.19)',
  rise: 'rgba(222, 201, 128, 0.32)',
  solid: 'rgba(168, 148, 72, 0.32)',
  line: 'rgba(222, 201, 128, 0.85)',
  bezel: '#c9a646',
  rule: 'rgba(168, 148, 72, 0.55)',
  goal: '#ffd86b',
  way: '#6bd6ff',
  pilot: '#ffffff',
  words: '#d8cba4'
};
const CELL = 24, // the land is felt for this far apart (units)
  UNDER = 25, // what comes this near under the craft counts as in its way
  TREE = { least: 120, crown: 62 }, // a tree this tall counts for a wood, its crown so wide
  LEVELS = { under: -440, deep: -790 }, // under these heights a craft is on a city's lower levels
  PLANT = /tree|palm|pine|fern|bush|shroom/i,
  BATCH = 8e6; // so many numbers of shapes are handed over at a time

const nearTo = (list, x, y, room) => list.some(q => Math.hypot(q.x - x, q.y - y) < room);

// What the thread needs to know of `land`: mapOf's job, its shapes apart.
export function jobOf(land) {
  const nx = Math.ceil((2 * land.outX) / CELL) + 1,
    ny = Math.ceil((2 * land.outY) / CELL) + 1,
    x0 = -land.outX,
    y0 = -land.outY,
    top = new Float32Array(nx * ny),
    wood = new Float32Array(nx * ny),
    known = new Map(),
    stands = [];
  for (let j = 0, o = 0; j < ny; j++) for (let i = 0; i < nx; i++, o++) top[o] = land.surfaceAt(x0 + i * CELL, y0 + j * CELL);
  let canopy = 0,
    trees = 0;
  for (const t of land.things?.list || []) {
    if (!(t.tall > TREE.least) || t.ground || !/tree|palm|pine|fern|shroom/i.test(t.type?.name || '')) continue;
    trees++;
    canopy += t.z + t.tall * 0.85;
    const r = TREE.crown,
      i1 = Math.min(nx - 1, Math.floor((t.x + r - x0) / CELL)),
      j1 = Math.min(ny - 1, Math.floor((t.y + r - y0) / CELL));
    for (let j = Math.max(0, Math.ceil((t.y - r - y0) / CELL)); j <= j1; j++) for (let i = Math.max(0, Math.ceil((t.x - r - x0) / CELL)); i <= i1; i++) wood[j * nx + i]++;
  }
  for (const t of land.things?.solid || []) {
    if (!(t.tall > 45) || !(t.wide > 20) || PLANT.test(t.type?.name || '')) continue;
    if (!known.has(t.shape)) known.set(t.shape, known.size);
    stands.push([known.get(t.shape), t.m]);
  }
  return { job: { nx, ny, x0, y0, cell: CELL, top, wood, canopy: trees > 40 ? canopy / trees : -Infinity, city: !!(land.city || land.opts?.decks), stands }, shapes: [...known.keys()].map(s => s.T) };
}

// The map of `land`, made while the battle loads.
export async function mapLandOf(land) {
  const { job, shapes } = jobOf(land);
  let worker = null;
  try {
    worker = new Worker(new URL('./sfmapwork.js', import.meta.url), { type: 'module' });
    const made = new Promise((done, fail) => {
      worker.onmessage = e => done(e.data);
      worker.onerror = e => fail(Error(e.message || 'no thread'));
    });
    made.catch(() => {});
    // (a city's shapes are copied over a few at a time, or that alone would hold up the page)
    for (let i = 0; i < shapes.length; ) {
      const some = [];
      for (let n = 0; i < shapes.length && n < BATCH / 4; n += shapes[i++].length) some.push(shapes[i]);
      worker.postMessage({ shapes: some });
      await new Promise(r => setTimeout(r));
    }
    worker.postMessage({ job });
    return new MapLand(land, await made);
  } catch (e) {
    console.warn('scope:', e.message);
    return new MapLand(land, mapOf({ ...job, shapes }));
  } finally {
    worker?.terminate();
  }
}

function pathOf(lines) {
  const path = new Path2D();
  for (const p of lines) {
    p.forEach((q, i) => (i ? path.lineTo(q[0], q[1]) : path.moveTo(q[0], q[1])));
    path.closePath();
  }
  return path;
}

// The land's map: `made` as mapOf gives it.
export class MapLand {
  constructor(land, made) {
    this.land = land;
    this.shape = made.shape;
    this.lo = made.lo;
    this.hi = made.hi;
    this.first = made.first;
    this.slices = made.slices.map(pathOf);
    this.rise = made.rise.map(([z, lines]) => ({ z, path: pathOf(lines) }));
    this.wood = made.wood && pathOf(made.wood);
    // the ways: a line down the middle of each, how wide, and between which heights it is flown
    this.ways = (land.opts?.ways || []).map(v => ({
      path: roundLine(v.p, v.r || 0),
      line: v.p,
      // (a tunnel is drawn a little wider than it is, over the uneven edges of the ground beside it)
      w: v.wide ? v.w : v.w + 45,
      from: Math.min(...v.z),
      to: Math.max(...v.z) + v.h,
      wide: !!v.wide
    }));
    this.trails = (land.made?.ways || []).filter(v => v.shade).map(v => ({ path: roundLine(v.line, 0), w: Math.max(90, v.w) }));
    // the openings from one level of a city to the one under it
    this.openings = [];
    for (const v of land.opts?.ways || []) {
      if (!v.up) continue;
      [v.p[0], v.p.at(-1)].forEach((q, i) => {
        const at = { x: q[0], y: q[1], floor: v.z[i], roof: v.z[i] + v.h };
        if (v.up[i] && !nearTo(this.openings.filter(o => Math.abs(o.floor - at.floor) < 120), at.x, at.y, 90)) this.openings.push(at);
      });
    }
    this.floors = [...new Set((land.opts?.ways || []).filter(v => v.wide).map(v => Math.round(Math.min(...v.z) / 100) * 100))];
    this.roofs = (land.opts?.decks || []).map(d => ({ p: d.p, w: d.w, z: Math.min(...d.p.map(q => q[2])) }));
    this.decks = land.opts?.decks ? Math.max(...land.opts.decks.flatMap(d => d.p.map(q => q[2]))) + 20 : 0;
  }

  // The outline of what is `z` or higher.
  slice(z) {
    return this.slices[Math.max(0, Math.min(this.slices.length - 1, Math.round(z / STEP) - this.first))];
  }

  // How high the land is under (x, y), and how it lies round about there.
  under(x, y) {
    const o = this.at(x, y);
    return this.shape.top[o] + (this.shape.lie ? this.shape.lie[o] : 0);
  }
  lies(x, y) {
    return this.shape.lie ? this.shape.lie[this.at(x, y)] : 0;
  }
  at(x, y) {
    const { nx, ny, x0, y0, cell } = this.shape,
      i = Math.max(0, Math.min(nx - 1, Math.round((x - x0) / cell))),
      j = Math.max(0, Math.min(ny - 1, Math.round((y - y0) / cell)));
    return j * nx + i;
  }

  // The word for where in a city a craft is, '' over any other land.
  level(x, y, z) {
    if (!this.floors.length) return '';
    if (z > 0) return 'ROOFTOPS';
    if (this.ways.some(v => !v.wide && z > v.from - 25 && z < v.to + 15 && beside(v.line, x, y) < v.w / 2)) return 'TUNNEL';
    // (under the deck of a street it is the level below, whatever the height)
    if (z > LEVELS.under && !this.roofs.some(d => z < d.z - 6 && beside(d.p, x, y) < d.w / 2)) return 'STREETS';
    return z > LEVELS.deep ? 'UNDERCITY' : 'DEEP LEVEL';
  }

  // Draws the land for a craft at (x, y), `z` high. `g` is already turned and sized, `k` its pixels a unit, `px` how wide a thin line is.
  draw(g, x, y, z, k, px) {
    const over = z - this.lies(x, y),
      deep = /UNDER|DEEP/.test(this.level(x, y, z)), // (under a city all is solid but its ways)
      // (every street of a city is free to one who flies in any of them, though its floor is a little higher)
      at = this.decks && !deep ? Math.max(over - UNDER, this.decks) : over - UNDER,
      solid = this.slice(at);
    g.lineJoin = 'round';
    g.lineCap = 'butt';
    g.lineWidth = px / k;
    // (three tones, no more: a wood is one, or else the lower of the two heights the ground rises to)
    g.fillStyle = INK.low;
    if (this.wood) g.fill(this.wood, 'evenodd');
    g.strokeStyle = INK.rise;
    this.rise.forEach((r, i) => {
      if (at <= r.z || (this.wood && !i)) return;
      g.fill(r.path, 'evenodd');
      g.stroke(r.path);
    });
    g.fillStyle = INK.solid;
    if (deep) g.fillRect(-2e4, -2e4, 4e4, 4e4);
    else {
      g.fill(solid, 'evenodd');
      g.strokeStyle = INK.line;
      g.stroke(solid);
    }
    // (the ways under the trees go through all of it, under a ridge too)
    g.strokeStyle = INK.free;
    for (const t of this.trails) {
      g.lineWidth = Math.max(t.w, (3 * px) / k);
      g.stroke(t.path);
    }
    // (ways under the ground: their walls, then the free way between them, so that they open into each other)
    const here = this.ways.filter(v => z > v.from - 45 && z < v.to + (v.wide ? 0 : 45));
    for (const [more, ink] of [
      [2 * px, INK.line],
      [0, INK.free]
    ])
      for (const v of here) {
        g.lineWidth = Math.max(v.w, (2.4 * px) / k) + more / k;
        g.strokeStyle = ink;
        g.stroke(v.path);
      }
  }

  // The openings a craft `z` high can take now: [opening, whether it goes up].
  exits(z) {
    const out = [];
    for (const o of this.openings) {
      if (z > o.floor - 60 && z < o.roof + 25) out.push([o, true]);
      else if (z > o.roof && z - o.roof < 480) out.push([o, false]);
    }
    return out;
  }
}

// How far (x, y) is from the line `p`.
function beside(p, x, y) {
  let best = Infinity;
  for (let i = 1; i < p.length; i++) {
    const [ax, ay] = p[i - 1],
      u = p[i][0] - ax,
      v = p[i][1] - ay,
      t = Math.max(0, Math.min(1, ((x - ax) * u + (y - ay) * v) / (u * u + v * v || 1)));
    best = Math.min(best, Math.hypot(ax + u * t - x, ay + v * t - y));
  }
  return best;
}

function roundLine(p, r) {
  const path = new Path2D();
  p.forEach((q, i) => {
    if (!i) path.moveTo(q[0], q[1]);
    else if (r && i < p.length - 1) path.arcTo(q[0], q[1], p[i + 1][0], p[i + 1][1], Math.min(r, 0.45 * Math.hypot(q[0] - p[i - 1][0], q[1] - p[i - 1][1]), 0.45 * Math.hypot(q[0] - p[i + 1][0], q[1] - p[i + 1][1])));
    else path.lineTo(q[0], q[1]);
  });
  return path;
}

// What is on the map besides the land: each(x, y, kind, enemy, unit), kind 'craft', 'ship', 'goal' (what a raid is after now)
// or 'building'. `room`: only what is that near the craft, goals always.
export function eachMark(world, me, room, each) {
  const phase = world.starfighterMode?.dsPhase,
    team = me.player?.team;
  for (const u of world.units) {
    if (u.dead || u === me || u.hyper || !(u.player?.id >= 0) || u.sfGround === SMALL_GUN) continue; // (a raid's small guns are no target)
    const goal = !!u.sfGround && u.sfGround === phase,
      enemy = u.player.team !== team;
    if (!goal) {
      if (Math.abs(u.x - me.x) > room || Math.abs(u.y - me.y) > room) continue;
      if (enemy && ((world.viewerSees && !world.viewerSees(u)) || weatherHides(world, me, u))) continue;
    }
    each(u.x, u.y, goal ? 'goal' : u.isFighter ? 'craft' : u.sfGround ? 'building' : 'ship', enemy, u);
  }
}

// A craft's mark: a dot or a diamond as on the round radar, with a tick over or under it when it is well above or below.
export function craftMark(g, x, y, s, px, enemy, locked, dz) {
  g.fillStyle = locked ? INK.goal : sideColour(enemy ? '#ff5544' : '#5ef29a');
  radarMark(g, x, y, s, enemy);
  if (Math.abs(dz) > 220) {
    const d = dz > 0 ? -1 : 1;
    g.fillRect(Math.round(x - s * 0.55), Math.round(y + d * (s * 0.9 + 2 * px) - px / 2), Math.round(s * 1.1), Math.max(1, Math.round(px)));
  }
  if (locked) corners(g, x, y, s * 1.7, px);
}

// What to go for: four corners round it. A building of the other side in the phase after this one is a small empty square.
export function corners(g, x, y, r, px) {
  const c = r * 0.55;
  g.strokeStyle = INK.goal;
  g.lineWidth = 1.5 * px;
  g.lineCap = 'butt';
  g.beginPath();
  for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    g.moveTo(x + a * r, y + b * (r - c));
    g.lineTo(x + a * r, y + b * r);
    g.lineTo(x + a * (r - c), y + b * r);
  }
  g.stroke();
}

export function goalMark(g, x, y, s, px) {
  g.fillStyle = INK.goal;
  g.fillRect(Math.round(x - s * 0.5), Math.round(y - s * 0.5), Math.round(s), Math.round(s));
  corners(g, x, y, s * 1.35, px);
}

export function buildingMark(g, x, y, s, px, enemy) {
  g.strokeStyle = sideColour(enemy ? '#ff5544' : '#5ef29a');
  g.globalAlpha = 0.6;
  g.lineWidth = px;
  g.strokeRect(Math.round(x - s * 0.4) + 0.5, Math.round(y - s * 0.4) + 0.5, Math.round(s * 0.8), Math.round(s * 0.8));
  g.globalAlpha = 1;
}

// A way up or down: an arrowhead.
export function exitMark(g, x, y, s, px, goesUp) {
  const d = goesUp ? -1 : 1;
  g.beginPath();
  g.moveTo(x - s, y - d * s * 0.5);
  g.lineTo(x, y + d * s * 0.5);
  g.lineTo(x + s, y - d * s * 0.5);
  g.lineWidth = 3.6 * px;
  g.strokeStyle = INK.free;
  g.lineJoin = 'miter';
  g.stroke();
  g.lineWidth = 1.6 * px;
  g.strokeStyle = INK.way;
  g.stroke();
}

// A word on the map, on a plate.
export function word(g, text, x, y, px) {
  if (!text) return;
  g.font = `bold ${Math.round(9.5 * px)}px "EmpireAtWar-Medium", "EmpireAtWar", "Eurostile", "Segoe UI", sans-serif`; // (sfhud.js FONT_UI)
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const w = Math.ceil(g.measureText(text).width + 9 * px),
    h = Math.round(13 * px);
  g.fillStyle = INK.dish;
  g.fillRect(Math.round(x - w / 2), Math.round(y - h / 2), w, h);
  g.fillStyle = INK.words;
  g.fillText(text, x, y + 0.5 * px);
}

// How high the craft is, on a scale at the map's side, x its left edge: the ground under it, the floors of a city, the pilot,
// what to go for.
export function heightScale(g, x, y0, y1, px, map, me, goalZ) {
  const lie = map.lies(me.x, me.y),
    decks = map.floors.length > 0,
    lo = decks ? Math.min(...map.floors) - 80 : lie + map.lo - 30,
    hi = decks ? 520 : lie + Math.max(map.hi, map.lo + 900),
    Y = z => Math.round(y1 - ((Math.max(lo, Math.min(hi, z)) - lo) / (hi - lo)) * (y1 - y0)),
    w = Math.round(6 * px),
    thin = Math.max(1, Math.round(px)),
    // (under a roof the ground is the floor of the level the craft is on)
    way = me.z < map.under(me.x, me.y) - 30 ? map.ways.find(v => v.wide && me.z > v.from - 60 && me.z < v.to + 40) : null,
    ground = way ? way.from : Math.min(map.under(me.x, me.y), me.z);
  x = Math.round(x);
  y0 = Math.round(y0);
  y1 = Math.round(y1);
  g.fillStyle = INK.dish;
  g.fillRect(x, y0, w, y1 - y0);
  g.fillStyle = 'rgba(168, 148, 72, 0.6)';
  g.fillRect(x, Y(ground), w, y1 - Y(ground));
  g.strokeStyle = 'rgba(156, 130, 54, 0.9)';
  g.lineWidth = thin;
  g.strokeRect(x + thin / 2, y0 + thin / 2, w - thin, y1 - y0 - thin);
  if (decks) for (const f of [0, -430, ...map.floors]) (g.fillStyle = INK.line), g.fillRect(x, Y(f), w, thin);
  if (goalZ !== null) {
    g.fillStyle = INK.goal;
    g.fillRect(x, Y(goalZ) - thin, w, 2 * thin);
  }
  const y = Y(me.z);
  g.fillStyle = INK.pilot;
  g.beginPath();
  g.moveTo(x + w - 2 * px, y);
  g.lineTo(x + w + 6 * px, y - 4.5 * px);
  g.lineTo(x + w + 6 * px, y + 4.5 * px);
  g.fill();
}
