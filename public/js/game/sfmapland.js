// The land as the pilot's maps show it (sfnavscope.js, sfbattlechart.js), the same way for every land map: what stands as
// high as the craft or higher is solid, everything else is free to fly. So a street is a clear way between blocks, a tunnel a
// clear way through the ground, a valley the gap between two hills, and nothing about a map has to be drawn for it by hand.
// Everything is an outline in the battle's own units, so it is sharp at any size and can be turned with the craft.
// `?smap=scope` or `?smap=chart` in the page's address picks one of the two maps; without it the small map is as before.
import { weatherHides } from './sfweather.js';
import { sideColour, radarMark } from './sfcolours.js';

const asked = typeof location === 'undefined' ? '' : new URLSearchParams(location.search).get('smap') || '';
export const MAP_STYLE = asked === 'scope' || asked === 'chart' ? asked : '';

// Few colours, each with one meaning, all of them the HUD's own (sfhud.js): bronze is land, gold what to go for, white the
// pilot, blue a way up or down, green and red the two sides.
export const INK = {
  dish: 'rgba(7, 11, 10, 0.92)',
  free: 'rgb(9, 12, 11)',
  low: 'rgba(168, 148, 72, 0.19)',
  solid: 'rgba(168, 148, 72, 0.17)',
  line: 'rgba(222, 201, 128, 0.85)',
  bezel: '#c9a646',
  rule: 'rgba(168, 148, 72, 0.55)',
  goal: '#ffd86b',
  way: '#6bd6ff',
  pilot: '#ffffff',
  words: '#d8cba4'
};
const CELL = 24, // the land is felt for this far apart (units)
  STEP = 40, // and its outlines are made for heights this far apart
  UNDER = 25, // what comes this near under the craft counts as in its way
  TREE = { least: 120, crown: 62, thick: 1, gap: 130 }, // a wood is where this many crowns meet; a clearing in it of fewer cells is left out
  SMALL = 14, // an outline round less than this many cells is left out
  SPAN = 100, // a bridge this high over the ground is flown under: no part of the land
  HILL = 80, // from high up, only what stands this much over the land round it is shown
  SLOPE = 1300; // how far round a place the land counts for how high it lies there

const nearTo = (list, x, y, room) => list.some(q => Math.hypot(q.x - x, q.y - y) < room);

// How high the land is with what stands on it, and where its woods are.
export function feel(land) {
  const nx = Math.ceil((2 * land.outX) / CELL) + 1,
    ny = Math.ceil((2 * land.outY) / CELL) + 1,
    x0 = -land.outX,
    y0 = -land.outY,
    top = new Float32Array(nx * ny),
    wood = new Float32Array(nx * ny);
  for (let j = 0, o = 0; j < ny; j++) for (let i = 0; i < nx; i++, o++) top[o] = land.surfaceAt(x0 + i * CELL, y0 + j * CELL);
  const round = (x, y, r, each) => {
    const i1 = Math.min(nx - 1, Math.floor((x + r - x0) / CELL)),
      j1 = Math.min(ny - 1, Math.floor((y + r - y0) / CELL));
    for (let j = Math.max(0, Math.ceil((y - r - y0) / CELL)); j <= j1; j++) for (let i = Math.max(0, Math.ceil((x - r - x0) / CELL)); i <= i1; i++) each(j * nx + i, x0 + i * CELL, y0 + j * CELL);
  };
  let canopy = 0,
    trees = 0;
  for (const t of land.things?.list || []) {
    if (!(t.tall > TREE.least) || t.ground || !/tree|palm|pine|fern|shroom/i.test(t.type?.name || '')) continue;
    trees++;
    canopy += t.z + t.tall * 0.85;
    round(t.x, t.y, TREE.crown, o => wood[o]++);
  }
  // (buildings and rocks: how high any of them could be at each place, then felt for from above, once a place. A city has
  // thousands: every other place there)
  const could = new Float32Array(nx * ny).fill(-1e9);
  for (const t of land.things?.solid || []) {
    if (!(t.tall > 45) || !(t.wide > 20) || /tree|palm|pine|fern|bush|shroom/i.test(t.type?.name || '')) continue;
    round(t.x, t.y, Math.min(700, t.wide), o => {
      if (t.top > could[o]) could[o] = t.top;
    });
  }
  const by = land.city || land.opts?.decks ? 2 : 1;
  for (let j = 0; j < ny; j += by)
    for (let i = 0; i < nx; i += by) {
      const o = j * nx + i,
        ground = top[o] + 2,
        from = could[o] + 5;
      if (from - ground < 45) continue;
      const x = x0 + i * CELL,
        y = y0 + j * CELL,
        k = land.things.hit(x, y, from, x + 0.1, y, ground);
      if (!(k > 0)) continue;
      const high = from + (ground - from) * k,
        up = high - ground > SPAN + 20 ? land.things.hit(x, y, ground + 1, x + 0.1, y, high - 2) : 0;
      if (up > 0 && up * (high - ground - 3) > SPAN) continue;
      for (let b = 0; b < by && j + b < ny; b++) for (let a = 0; a < by && i + a < nx; a++) top[o + b * nx + a] = Math.max(top[o + b * nx + a], high);
    }
  return settled({ nx, ny, x0, y0, cell: CELL, top, wood, canopy: trees > 40 ? canopy / trees : -Infinity }, !!(land.city || land.opts?.decks));
}

// Land that rises all the way across a map is flown along, not into: heights are over how the land lies round about. A city
// is level, and its walls are drawn straight.
export function settled(shape, city) {
  const { top, nx, ny } = shape,
    lie = city ? null : lieOf(top, nx, ny);
  if (lie) for (let o = 0; o < top.length; o++) top[o] -= lie[o];
  return { ...shape, top: city ? [0, 1, 2].reduce(a => even(a, nx, ny), top) : top, lie, city, canopy: shape.canopy - (lie ? mean(lie) : 0) };
}

const mean = a => a.reduce((s, v) => s + v, 0) / a.length;

// `a` evened out over `r` cells round each place, twice.
function lieOf(a, nx, ny, r = Math.round(SLOPE / CELL / 2)) {
  let from = a;
  for (let n = 0; n < 2; n++)
    for (const [len, lines, step, next] of [
      [nx, ny, 1, nx],
      [ny, nx, nx, 1]
    ]) {
      const to = new Float32Array(a.length);
      for (let l = 0; l < lines; l++) {
        let sum = 0,
          many = 0;
        for (let i = -r; i < len; i++) {
          if (i + r < len) (sum += from[l * next + (i + r) * step]), many++;
          if (i - r - 1 >= 0) (sum -= from[l * next + (i - r - 1) * step]), many--;
          if (i >= 0) to[l * next + i * step] = sum / many;
        }
      }
      from = to;
    }
  return from;
}

// Each place as high as the middle one of the nine round it: walls without their pipes and ledges.
function even(a, nx, ny) {
  const out = Float32Array.from(a),
    q = new Float32Array(9);
  for (let j = 1; j < ny - 1; j++)
    for (let i = 1; i < nx - 1; i++) {
      const o = j * nx + i;
      if (a[o - 1] === a[o] && a[o + 1] === a[o] && a[o - nx] === a[o] && a[o + nx] === a[o]) continue;
      for (let n = 0, y = -1; y < 2; y++) for (let x = -1; x < 2; x++) q[n++] = a[o + y * nx + x];
      out[o] = q.sort()[4];
    }
  return out;
}

// The outlines of where `grid` is `level` or more, as closed lines with only the corners they need.
export function outlines({ nx, ny, x0, y0, cell }, grid, level, loose = 0.8, least = SMALL) {
  const W = nx + 2, // (one cell more all round, which is low: every outline closes)
    H = ny + 2,
    v = new Float32Array(W * H).fill(-1e9);
  for (let j = 0; j < ny; j++) v.set(grid.subarray(j * nx, j * nx + nx), (j + 1) * W + 1);
  const next = new Int32Array(2 * W * H).fill(-1),
    up = W * H,
    starts = [];
  for (let j = 0; j < H - 1; j++)
    for (let i = 0; i < W - 1; i++) {
      const o = j * W + i,
        a = v[o] >= level,
        b = v[o + 1] >= level,
        c = v[o + W + 1] >= level,
        d = v[o + W] >= level;
      if (a === b && b === c && c === d) continue;
      // (the cell's sides: below, right, above, left; the high ground is always on the left of the line)
      const side = [o, up + o + 1, o + W, up + o],
        on = [a, b, c, d];
      for (let k = 0; k < 4; k++) {
        // (into the cell where the corner after this side's end goes from high to low, out by the next that does so back)
        if (!on[k] || on[(k + 1) & 3]) continue;
        let e = (k + 1) & 3;
        while (!(!on[e] && on[(e + 1) & 3])) e = (e + 1) & 3;
        next[side[e]] = side[k];
        starts.push(side[e]);
      }
    }
  const at = e => {
    const flat = e < up,
      o = flat ? e : e - up,
      p = v[o],
      q = v[o + (flat ? 1 : W)],
      t = Math.max(0.12, Math.min(0.88, (level - p) / (q - p || 1))),
      i = (o % W) - 1,
      j = Math.floor(o / W) - 1;
    return [x0 + (i + (flat ? t : 0)) * cell, y0 + (j + (flat ? 0 : t)) * cell];
  };
  const out = [];
  for (const s of starts) {
    if (next[s] < 0) continue;
    const p = [];
    for (let e = s; next[e] >= 0; ) {
      p.push(at(e));
      const n = next[e];
      next[e] = -1;
      e = n;
    }
    let area = 0;
    for (let i = 0; i < p.length; i++) {
      const q = p[(i + 1) % p.length];
      area += p[i][0] * q[1] - q[0] * p[i][1];
    }
    if (Math.abs(area) / 2 < least * cell * cell) continue;
    out.push(plain(p, loose * cell));
  }
  return out;
}

// A closed line with only the corners it needs to stay within `off` of what it was.
function plain(p, off) {
  let far = 0,
    best = -1;
  for (let i = 1; i < p.length; i++) {
    const d = Math.hypot(p[i][0] - p[0][0], p[i][1] - p[0][1]);
    if (d > best) (best = d), (far = i);
  }
  const keep = new Uint8Array(p.length + 1),
    todo = [
      [0, far],
      [far, p.length]
    ];
  keep[0] = keep[far] = 1;
  while (todo.length) {
    const [a, b] = todo.pop(),
      A = p[a],
      B = p[b % p.length],
      u = B[0] - A[0],
      w = B[1] - A[1],
      l = Math.hypot(u, w) || 1;
    let most = off,
      at = -1;
    for (let i = a + 1; i < b; i++) {
      const d = Math.abs((p[i][0] - A[0]) * w - (p[i][1] - A[1]) * u) / l;
      if (d > most) (most = d), (at = i);
    }
    if (at > 0) {
      keep[at] = 1;
      todo.push([a, at], [at, b]);
    }
  }
  return p.filter((_, i) => keep[i]);
}

function pathOf(lines) {
  const path = new Path2D();
  for (const p of lines) {
    p.forEach((q, i) => (i ? path.lineTo(q[0], q[1]) : path.moveTo(q[0], q[1])));
    path.closePath();
  }
  return path;
}

// The land's maps are drawn from this: `shape` as feel() gives it.
export class MapLand {
  constructor(land, shape = feel(land)) {
    this.land = land;
    this.shape = shape;
    this.slices = new Map();
    const { top } = shape,
      some = [];
    for (let o = 0; o < top.length; o += 37) some.push(top[o]);
    some.sort((a, b) => a - b);
    this.lo = some[0];
    this.hi = some[Math.floor(some.length * 0.995)];
    // what is shown from high up too: hills, and over a city its blocks
    this.usual = shape.city ? -60 : Math.max(HILL, some[Math.floor(some.length * 0.66)]);
    if (Number.isFinite(shape.canopy)) this.wood = pathOf(outlines(shape, lieOf(shape.wood, shape.nx, shape.ny, 2), TREE.thick, 1.2, TREE.gap));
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
    this.decks = land.opts?.decks ? Math.max(...land.opts.decks.flatMap(d => d.p.map(q => q[2]))) + 20 : 0;
    this.slice(this.usual);
  }

  // Every outline a flight can ask for, made while the battle loads: made on the way they held up a picture now and then.
  ready() {
    for (let z = Math.max(this.lo, -1200); z <= Math.min(this.hi + STEP, 1000); z += STEP) this.slice(z);
    return this;
  }

  slice(z) {
    const n = Math.round(z / STEP);
    let s = this.slices.get(n);
    if (!s) {
      if (this.slices.size > 90) this.slices.clear();
      this.slices.set(n, (s = pathOf(outlines(this.shape, this.shape.top, n * STEP, this.shape.city ? 1.5 : 0.8, this.shape.city ? 40 : SMALL))));
    }
    return s;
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
    const deep = this.ways.filter(v => v.wide && z < v.to).length;
    if (!deep || z >= this.under(x, y) - 20 || z > -470) return 'STREETS';
    return z > -800 ? 'UNDERCITY' : 'DEEP LEVEL';
  }

  // Draws the land for a craft at (x, y), `z` high. `g` is already turned and sized, `k` its pixels a unit, `px` how wide a thin line is.
  // `whole`: the whole map is seen, where every hump as high as a low craft would be a tangle: hills only.
  draw(g, x, y, z, k, px, whole = false) {
    const over = whole && !this.shape.city ? Math.max(HILL + UNDER, z - this.lies(x, y)) : z - this.lies(x, y),
      // (every street of a city is free to one who flies in any of them, though its floor is a little higher)
      at = this.decks && !/UNDER|DEEP/.test(this.level(x, y, z)) ? Math.max(over - UNDER, this.decks) : over - UNDER,
      low = this.shape.city ? Math.min(this.usual, at) : Math.min(this.usual, Math.max(HILL / 2, at));
    g.lineJoin = 'round';
    g.lineCap = 'butt';
    // (three tones, no more: free, a wood or lower land, and what stands in the way)
    g.fillStyle = INK.low;
    g.fill(this.wood || this.slice(low), 'evenodd');
    const solid = this.slice(at);
    g.fillStyle = INK.solid;
    g.fill(solid, 'evenodd');
    g.lineWidth = px / k;
    g.strokeStyle = INK.line;
    g.stroke(solid);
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
    if (u.dead || u === me || u.hyper || !(u.player?.id >= 0)) continue;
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
