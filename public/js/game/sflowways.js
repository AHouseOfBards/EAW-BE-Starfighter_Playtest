// The low ways of a land map: where a craft can fly below the ground and roofs round it. Valleys, canyons, streets, gaps
// between buildings and trees, and under bridges and arches, worked out once from the ground (sfland.js) and all that
// stands on it (sflandthings.js), so every machine makes the same ones from the same map; and the lines a map of our own
// gives by hand. They are one network of points a craft can fly from one to the next. A pilot asks for a way toward a place
// (LowWays.toward), gets a line smooth enough to fly and tested for its craft's width, and is steered along it
// (flyLowWay). When a pilot wants one is decided in pilotai/lowflight.js. Nothing of three.js here, and nothing random.
const CELL = 40, // the grid (units)
  EDGE = 260, // no way nearer to the battle's edge than this
  FLY = 46, // how high over the highest ground near it a way lies
  ROUND = 6, // cells: how far round a place the ground and roofs count that it lies under
  LEAST = 24, // half the width of the narrowest way
  WIDE = 40, // and of those looked for first
  STEEP = 82, // ground that rises this much over two cells is a wall
  DEEP = 55, // a place this far under what is round it may be the end of a way
  APART = 820, // how far apart such places are taken
  LINKS = 4, // each is joined to so many others...
  REACH = 2300, // ...no further off than this
  STOREY = 60, // two points further apart in height than this are not one place
  DIVE = 0.56, // and the steepest it is joined from above
  PLUNGE = 1.05, // (or this steep, and out again, where only a gap lets it through)
  CLIMB = 0.55, // the steepest a way goes up or down
  BRAKE = 70, // units a second a craft loses each second as it slows for a bend
  LEAN = 0.88, // the share of its best turn it plans a bend with
  JOIN = 1050, // how far off it still joins one
  AGAIN = 5, // how often one search tries for a line it can fly
  MOUTH = 480; // how far on from the mouth of a tunnel a way outside may be

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v),
  wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

// The lowest-first heap the searches share: numbers `k` ranked by `c`.
class Heap {
  constructor() {
    this.k = [];
    this.c = [];
  }
  push(k, c) {
    const K = this.k,
      C = this.c;
    let i = K.length;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (C[p] <= c) break;
      K[i] = K[p];
      C[i] = C[p];
      i = p;
    }
    K[i] = k;
    C[i] = c;
  }
  pop() {
    const K = this.k,
      C = this.c,
      top = K[0],
      k = K.pop(),
      c = C.pop(),
      n = K.length;
    this.at = n ? C[0] : c;
    if (n) {
      let i = 0;
      for (;;) {
        let j = 2 * i + 1;
        if (j >= n) break;
        if (j + 1 < n && C[j + 1] < C[j]) j++;
        if (C[j] >= c) break;
        K[i] = K[j];
        C[i] = C[j];
        i = j;
      }
      K[i] = k;
      C[i] = c;
    }
    return top;
  }
}

// The largest of the values within `r` of each place, along rows and then columns.
function highest(src, nx, ny, r) {
  const line = (from, to, len, count, step, stride) => {
    for (let q = 0; q < count; q++)
      for (let i = 0; i < len; i++) {
        let v = -Infinity;
        for (let k = Math.max(0, i - r), e = Math.min(len - 1, i + r); k <= e; k++) {
          const s = from[q * stride + k * step];
          if (s > v) v = s;
        }
        to[q * stride + i * step] = v;
      }
  };
  const a = new Float32Array(src.length),
    b = new Float32Array(src.length);
  line(src, a, nx, ny, 1, nx);
  line(a, b, ny, nx, nx, 1);
  return b;
}

export class LowWays {
  constructor(land) {
    this.land = land;
    this.X = [];
    this.Y = [];
    this.Z = []; // where a craft flies
    this.W = []; // how far to either side it is clear
    this.S = []; // how far it lies under what is round it
    this.next = []; // the points one can go on to
    this.cells = new Map(); // `${CELLS}`-wide squares -> the points in them
    this.seen = null; // which of the base's guns see each (gunsAt)
    this.stats = { points: 0, places: 0, joined: 0, asked: 0, given: 0, tight: 0 };
    // (the decks of a map of our own's streets that have more levels under them: `land.opts.decks`)
    this.decks = [];
    for (const d of land.opts?.decks || [])
      for (let i = 1; i < d.p.length; i++) {
        const [a, b] = [d.p[i - 1], d.p[i]],
          l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        const z = a[2] ?? d.p[0][2];
        this.decks.push({
          x: a[0],
          y: a[1],
          z,
          up: (b[2] ?? d.p[0][2]) - z,
          l,
          ux: (b[0] - a[0]) / l,
          uy: (b[1] - a[1]) / l,
          w: d.w / 2 + (d.r ? 0.3 * d.r : 40)
        });
      }
    this.survey();
    this.byHand();
    this.stats.points = this.X.length;
    const n = this.X.length;
    this.cost = new Float64Array(n);
    this.from = new Int32Array(n);
    this.mark = new Int32Array(n);
    this.end = new Float64Array(n);
    this.low = new Float64Array(n); // (how long the way is to there)
    this.dives = new Uint8Array(n); // (how a craft gets in there: inTo)
    this.side = new Int8Array(n); // (and from which of its open sides, or -1 straight from where it is)
    this.sky = new Uint8Array(n * 16); // (which ways it is open to the sky: open)
    this.shut = new Set(); // (points this one search has found no line through...
    this.shutAt = -1; // ...and the last of them)
    this.turn = 0;
  }

  add(x, y, z, w, s) {
    const k = this.X.length,
      key = Math.floor(x / SQUARE) * 65536 + Math.floor(y / SQUARE);
    this.X.push(x);
    this.Y.push(y);
    this.Z.push(z);
    this.W.push(w);
    this.S.push(s);
    this.next.push([]);
    const c = this.cells.get(key);
    if (c) c.push(k);
    else this.cells.set(key, [k]);
    return k;
  }

  // The ground a craft keeps over there: the deck of a street, not the levels under it.
  floorAt(x, y) {
    let z = this.land.surfaceAt(x, y);
    for (const d of this.decks) {
      const s = (x - d.x) * d.ux + (y - d.y) * d.uy;
      if (s < -d.w || s > d.l + d.w || Math.abs((y - d.y) * d.ux - (x - d.x) * d.uy) > d.w) continue;
      z = Math.max(z, d.z + d.up * clamp(s / d.l, 0, 1));
    }
    return z;
  }

  // Calls `each` with every point within `r` of (x, y).
  about(x, y, r, each) {
    for (let i = Math.floor((x - r) / SQUARE); i <= Math.floor((x + r) / SQUARE); i++)
      for (let j = Math.floor((y - r) / SQUARE); j <= Math.floor((y + r) / SQUARE); j++) {
        const c = this.cells.get(i * 65536 + j);
        if (c) for (const k of c) if ((this.X[k] - x) ** 2 + (this.Y[k] - y) ** 2 < r * r) each(k);
      }
  }

  // --- the map's own low ground

  survey() {
    const land = this.land,
      hx = land.halfX - EDGE,
      hy = land.halfY - EDGE,
      nx = Math.floor((2 * hx) / CELL) + 1,
      ny = Math.floor((2 * hy) / CELL) + 1,
      n = nx * ny,
      ground = new Float32Array(n),
      px = i => -hx + i * CELL,
      py = j => -hy + j * CELL;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) ground[j * nx + i] = this.floorAt(px(i), py(j));
    const near = highest(ground, nx, ny, 1),
      Z = near.map(v => v + FLY),
      roof = ground.slice(),
      wall = new Uint8Array(n);
    // (ground too steep to fly along)
    for (let j = 1; j < ny - 1; j++)
      for (let i = 1; i < nx - 1; i++) {
        const k = j * nx + i;
        if (Math.abs(ground[k + 1] - ground[k - 1]) > STEEP || Math.abs(ground[k + nx] - ground[k - nx]) > STEEP) wall[k] = 1;
      }
    // what stands there: small things by how far they reach, large ones as they are, so that one can go under an arch
    const within = (t, more, each) => {
      const r = t.wide + more;
      for (let j = Math.max(0, Math.ceil((t.y - r + hy) / CELL)); j <= Math.min(ny - 1, Math.floor((t.y + r + hy) / CELL)); j++)
        for (let i = Math.max(0, Math.ceil((t.x - r + hx) / CELL)); i <= Math.min(nx - 1, Math.floor((t.x + r + hx) / CELL)); i++)
          if ((px(i) - t.x) ** 2 + (py(j) - t.y) ** 2 <= r * r) each(j * nx + i, i, j);
    };
    const large = new Uint8Array(n);
    for (const t of land.things?.solid || []) {
      const small = t.wide < 55;
      within(t, small ? 14 : 0, k => {
        if (t.top > roof[k]) roof[k] = Math.max(roof[k], small ? t.top : Math.min(t.top, ground[k] + 420));
        if (t.top < Z[k] - 20 || t.bottom > Z[k] + 24) return;
        if (small) wall[k] = 1;
        else large[k] = 1;
      });
    }
    const things = land.things,
      half = CELL / 2;
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const k = j * nx + i;
        if (!large[k] || wall[k]) continue;
        const x = px(i),
          y = py(j),
          z = Z[k];
        // (branches and points no line meets: sflandspan.js)
        if (things.crowds?.(x - 10, y, z, x + 10, y, z, half, 18)) {
          wall[k] = 1;
          continue;
        }
        for (const s of [0, -13, 13])
          if (
            things.hit(x - half, y + s, z, x + half, y + s, z) >= 0 ||
            things.hit(x + s, y - half, z, x + s, y + half, z) >= 0 ||
            (!s && things.hit(x, y, z + 14, x, y, z - 24) >= 0)
          ) {
            wall[k] = 1;
            break;
          }
      }
    // the raid's own buildings, and the shield over the last of them
    this.guns = [];
    this.kept = [];
    const sites = land.plan?.sites || {};
    for (const stage in sites)
      for (const p of sites[stage]) {
        const r = stage === '3' ? (land.dome?.r || 300) + 130 : stage === '2' ? 260 : 135;
        this.kept.push({ x: p.x, y: p.y, r });
        within({ x: p.x, y: p.y, wide: r }, 0, k => (wall[k] = 1));
        if (stage === '1') this.guns.push({ x: p.x, y: p.y, z: land.heightAt(p.x, p.y) + 55 });
      }
    // how far the nearest of all that is
    const D = new Float32Array(n);
    for (let k = 0; k < n; k++) D[k] = wall[k] ? 0 : 1e6;
    const less = (k, q, d) => {
      if (D[q] + d < D[k]) D[k] = D[q] + d;
    };
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const k = j * nx + i;
        if (i) less(k, k - 1, CELL);
        if (j) {
          less(k, k - nx, CELL);
          if (i) less(k, k - nx - 1, CELL * 1.4);
          if (i < nx - 1) less(k, k - nx + 1, CELL * 1.4);
        }
      }
    for (let j = ny - 1; j >= 0; j--)
      for (let i = nx - 1; i >= 0; i--) {
        const k = j * nx + i;
        if (i < nx - 1) less(k, k + 1, CELL);
        if (j < ny - 1) {
          less(k, k + nx, CELL);
          if (i < nx - 1) less(k, k + nx + 1, CELL * 1.4);
          if (i) less(k, k + nx - 1, CELL * 1.4);
        }
      }
    // (a wall fills its cell: the room beside it begins at its edge)
    for (let k = 0; k < n; k++) D[k] = Math.max(0, D[k] - 14);
    const over = highest(roof, nx, ny, ROUND),
      S = over.map((v, k) => v - Z[k]);

    // The deepest places with room, well apart.
    const good = [],
      used = new Uint8Array(n); // (the cells on a way)
    for (let j = 1; j < ny - 1; j++)
      for (let i = 1; i < nx - 1; i++) {
        const k = j * nx + i;
        if (S[k] >= DEEP && D[k] >= LEAST) good.push(k);
      }
    const worth = k => Math.min(S[k], 260) + 0.7 * Math.min(D[k], 150);
    good.sort((a, b) => worth(b) - worth(a) || a - b);
    const places = [],
      taken = new Map();
    // (those with at least `room`, and no way within `off` cells of them)
    const choose = (room, off) => {
      const first = places.length;
      for (const k of good) {
        if (D[k] < room) continue;
        const x = px(k % nx),
          y = py((k / nx) | 0),
          a = Math.floor(x / APART),
          b = Math.floor(y / APART);
        let free = true;
        for (let p = -1; p <= 1 && free; p++)
          for (let q = -1; q <= 1 && free; q++)
            free = !(taken.get((a + p) * 65536 + b + q) || []).some(o => (o.x - x) ** 2 + (o.y - y) ** 2 < APART * APART);
        if (!free) continue;
        for (let j = -off; j <= off && free; j++) {
          const from = k + j * nx - off;
          if (from >= 0) for (let q = from; q <= from + 2 * off && free; q++) free = !used[q];
        }
        if (!free) continue;
        const o = { x, y, k },
          key = a * 65536 + b;
        places.push(o);
        taken.set(key, [...(taken.get(key) || []), o]);
      }
      return first;
    };

    // The cheapest low way between each and those nearest to it. One goes along another's where it can.
    const cost = new Float64Array(n),
      from = new Int32Array(n),
      mark = new Int32Array(n),
      heap = new Heap();
    let turn = 0;
    const steps = [];
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if (a || b) steps.push([a, b, b * nx + a, Math.hypot(a, b) * CELL]);
    const way = (A, B, room) => {
      heap.k.length = heap.c.length = 0;
      turn++;
      const most = 3.2 * Math.hypot(A.x - B.x, A.y - B.y),
        bi = B.k % nx,
        bj = (B.k / nx) | 0;
      cost[A.k] = 0;
      mark[A.k] = turn;
      from[A.k] = -1;
      heap.push(A.k, 0);
      while (heap.k.length) {
        const k = heap.pop();
        if (mark[k] === -turn) continue;
        mark[k] = -turn;
        if (k === B.k) {
          let len = 0,
            open = 0;
          const line = [];
          for (let q = k; q >= 0; q = from[q]) {
            line.push(q);
            len++;
            if (S[q] < 25) open++;
          }
          if (open > len * 0.3) return;
          for (const q of line) used[q] = 1;
          this.stats.joined++;
          return;
        }
        const i = k % nx,
          j = (k / nx) | 0;
        for (const [a, b, o, d] of steps) {
          if (i + a < 0 || i + a >= nx || j + b < 0 || j + b >= ny) continue;
          const q = k + o;
          if (mark[q] === -turn || D[q] < room) continue;
          const rise = Math.abs(Z[q] - Z[k]);
          if (rise > d * 1.1) continue;
          const c =
            cost[k] + d * (1 + 2.4 * clamp(1 - S[q] / 130, 0, 1) + (D[q] < 60 ? (60 - D[q]) / 40 : 0)) * (used[q] ? 0.55 : 1) + rise * 0.9;
          if (c > most || (mark[q] === turn && cost[q] <= c)) continue;
          cost[q] = c;
          mark[q] = turn;
          from[q] = k;
          heap.push(q, c + 0.55 * CELL * Math.max(Math.abs((q % nx) - bi), Math.abs(((q / nx) | 0) - bj)));
        }
      }
    };
    const tried = new Set();
    const join = (first, room) =>
      places.forEach((A, a) => {
        if (a < first) return;
        const by = places
          .map((B, b) => ({ B, b, d: Math.hypot(A.x - B.x, A.y - B.y) }))
          .filter(o => o.b !== a && o.d < REACH)
          .sort((p, q) => p.d - q.d || p.b - q.b)
          .slice(0, LINKS);
        for (const { B, b } of by) {
          const key = Math.min(a, b) * 65536 + Math.max(a, b);
          if (tried.has(key)) continue;
          tried.add(key);
          way(A, B, room);
        }
      });
    join(choose(WIDE, 0), WIDE);
    // (then those the ways between them passed by: a side valley, a narrow gap)
    join(choose(LEAST, 11), LEAST);
    this.stats.places = places.length;
    const no = new Int32Array(n).fill(-1);
    for (let k = 0; k < n; k++) if (used[k]) no[k] = this.add(px(k % nx), py((k / nx) | 0), Z[k], Math.min(260, D[k]), S[k]);
    for (let k = 0; k < n; k++) {
      if (no[k] < 0) continue;
      const i = k % nx,
        j = (k / nx) | 0;
      for (const [a, b, o] of steps)
        if (i + a >= 0 && i + a < nx && j + b >= 0 && j + b < ny && no[k + o] >= 0 && Math.abs(Z[k + o] - Z[k]) < CELL * 1.6)
          this.next[no[k]].push(no[k + o]);
    }
  }

  // --- the lines of a map of our own: `land.made.ways` ({ line, w, h, up }: under trees) or `land.opts.ways` ({ p, z, w, h }:
  // tunnels). They join each other, and the ground's own ways, where they meet at one height.

  byHand() {
    const land = this.land,
      lines = [];
    for (const W of land.made?.ways || []) {
      const p = [];
      W.line.forEach((q, i) => p.push([q[0], q[1], land.surfaceAt(q[0], q[1]) + (W.up?.[i] ?? 42)]));
      lines.push({ p, w: W.w / 2, s: W.shade ? 160 : 60 });
    }
    for (const W of land.opts?.ways || []) {
      const all = W.p.length - 1;
      if (W.wide || !W.z) continue;
      lines.push({ p: W.p.map((q, i) => [q[0], q[1], W.z[0] + ((W.z[1] - W.z[0]) * i) / all + W.h / 2]), w: W.w / 2, s: 200 });
    }
    for (const L of lines) {
      let last = -1,
        left = 0;
      const mine = new Set();
      for (let i = 1; i < L.p.length; i++) {
        const a = L.p[i - 1],
          b = L.p[i],
          d = Math.hypot(b[0] - a[0], b[1] - a[1]);
        for (let s = left; ; s += CELL) {
          if (s > d) {
            left = s - d;
            break;
          }
          const t = d ? s / d : 0,
            [x, y, z] = this.roomAt(
              a[0] + (b[0] - a[0]) * t,
              a[1] + (b[1] - a[1]) * t,
              a[2] + (b[2] - a[2]) * t,
              (a[1] - b[1]) / (d || 1),
              (b[0] - a[0]) / (d || 1),
              L.w - LEAST,
              last
            ),
            meets = [];
          // (not through a building of the base)
          if (this.kept.some(p => (p.x - x) ** 2 + (p.y - y) ** 2 < p.r * p.r)) {
            last = -1;
            continue;
          }
          this.about(x, y, CELL * 1.3, k => {
            if (!mine.has(k) && Math.abs(this.Z[k] - z) < STOREY) meets.push(k);
          });
          const k = this.add(x, y, z, L.w, L.s);
          mine.add(k);
          for (const q of last >= 0 ? [last, ...meets] : meets) {
            if (!this.fits(this.X[q], this.Y[q], this.Z[q], x, y, z)) continue;
            this.next[k].push(q);
            this.next[q].push(k);
          }
          last = k;
        }
      }
      this.leadOn(mine);
    }
  }

  // Whether a craft fits along there: between branches, posts and all else that stands there.
  fits(ax, ay, az, bx, by, bz) {
    return !this.land.things?.crowds?.(ax, ay, az, bx, by, bz, 20, 16) && this.land.hit(ax, ay, az, bx, by, bz) < 0;
  }

  // The place nearest to (x, y, z) on a line made by hand where a craft fits, coming from point `last`: up to `most` to one
  // side of it (sx, sy) or a little higher or lower; or that place itself where there is none.
  roomAt(x, y, z, sx, sy, most, last) {
    for (let off = 0; off <= Math.max(0, most); off += 12)
      for (const side of off ? [off, -off] : [0])
        for (const up of [0, 14, -10]) {
          const nx = x + sx * side,
            ny = y + sy * side,
            nz = z + up;
          if (last < 0 ? this.fits(nx - sy * 12, ny + sx * 12, nz, nx + sy * 12, ny - sx * 12, nz) : this.fits(this.X[last], this.Y[last], this.Z[last], nx, ny, nz))
            return [nx, ny, nz];
        }
    return [x, y, z];
  }

  // Whether a craft can climb from (x, y, z) straight on toward (ux, uy), or come down there from it: how steeply, 0 where
  // it cannot. In the open with room to its sides, or through a gap.
  openAt(x, y, z, ux, uy, wide = 42) {
    const land = this.land,
      free = (up, far, side) => {
        const on = q => [x + ux * q, y + uy * q, z + up * q];
        for (let q = 0.25; q <= 1; q += 0.25)
          if (this.atBase(...on(q * far)) || land.things?.crowds?.(...on((q - 0.25) * far), ...on(q * far), 26, 18)) return false;
        const [bx, by, bz] = on(far);
        return [0, -side, side].every((r, i) => land.hit(x - uy * r, y + ux * r, z + 5 * i, bx - uy * r, by + ux * r, bz + 5 * i) < 0);
      };
    return free(0.5, 420, wide) ? 0.5 : free(PLUNGE, 380, 30) ? PLUNGE : 0;
  }

  // The same from point k toward the heading `a`, to the nearest sixteenth of a circle, worked out once for each: 2 in the
  // open, 1 only steeply, 0 not.
  open(k, a) {
    const d = Math.round((a * 8) / Math.PI) & 15,
      at = k * 16 + d;
    if (!this.sky[at]) {
      const up = this.openAt(this.X[k], this.Y[k], this.Z[k], Math.cos((d * Math.PI) / 8), Math.sin((d * Math.PI) / 8));
      this.sky[at] = up ? (up === PLUNGE ? 3 : 5) : 1;
    }
    return this.sky[at] >> 1;
  }

  // From both ends of a line made by hand on to the ways outside it: into the street its mouth opens on.
  leadOn(mine) {
    const all = [...mine],
      land = this.land;
    for (const [e, before] of [
      [all[0], all[Math.min(3, all.length - 1)]],
      [all[all.length - 1], all[Math.max(0, all.length - 4)]]
    ]) {
      const x = this.X[e],
        y = this.Y[e],
        z = this.Z[e],
        l = Math.hypot(x - this.X[before], y - this.Y[before]) || 1,
        ux = (x - this.X[before]) / l,
        uy = (y - this.Y[before]) / l,
        found = [];
      this.about(x, y, MOUTH, k => {
        if (mine.has(k)) return;
        const dx = this.X[k] - x,
          dy = this.Y[k] - y,
          d = Math.hypot(dx, dy);
        if (d < 1 || Math.abs(this.Z[k] - z) > Math.max(STOREY, 0.4 * d) || dx * ux + dy * uy < 0.55 * d) return;
        found.push({ k, d, side: dx * uy - dy * ux > 0.25 * d ? 1 : dx * uy - dy * ux < -0.25 * d ? -1 : 0 });
      });
      found.sort((p, q) => p.d - q.d || p.k - q.k);
      const done = new Set();
      for (const { k, d, side } of found) {
        if (done.has(side)) continue;
        const [bx, by, bz] = [this.X[k], this.Y[k], this.Z[k]],
          w = 22 / d;
        if (
          [-1, 0, 1].some(
            s => land.hit(x - (by - y) * s * w, y + (bx - x) * s * w, z, bx - (by - y) * s * w, by + (bx - x) * s * w, bz) >= 0
          )
        )
          continue;
        done.add(side);
        let last = e;
        const n = Math.max(1, Math.round(d / CELL));
        for (let i = 1; i <= n; i++) {
          const t = i / n,
            q = i === n ? k : this.add(x + (bx - x) * t, y + (by - y) * t, z + (bz - z) * t, Math.min(this.W[e], 60), this.S[e]);
          this.next[last].push(q);
          this.next[q].push(last);
          last = q;
        }
      }
    }
  }

  // Whether that is in or close over one of the raid's own buildings, which are no part of the land's.
  atBase(x, y, z) {
    return this.kept.some(p => (p.x - x) ** 2 + (p.y - y) ** 2 < (0.75 * p.r) ** 2 && z < this.land.heightAt(p.x, p.y) + 190);
  }

  // Which of the base's guns see each point: a bit for each, worked out for all of them the first time it is asked.
  gunsAt(k) {
    if (!this.seen) {
      this.seen = new Uint8Array(this.X.length).fill(255);
    }
    if (this.seen[k] === 255) {
      let bits = 0;
      this.guns.forEach((g, i) => {
        if (Math.hypot(g.x - this.X[k], g.y - this.Y[k]) < 1600 && this.land.hit(g.x, g.y, g.z, this.X[k], this.Y[k], this.Z[k]) < 0)
          bits |= 1 << i;
      });
      this.seen[k] = bits & 127;
    }
    return this.seen[k];
  }

  // The curve a craft comes in on: on ahead a little from where it is, then round to point k; from its open side `d` in
  // line with that, as one lines up with a street before one dives into it. [x, y] at `t` from 0 to 1.
  comesIn(c, k, d, t) {
    const X = this.X[k],
      Y = this.Y[k],
      far = Math.hypot(X - c.x, Y - c.y),
      ax = c.x + Math.cos(c.heading) * far * 0.4,
      ay = c.y + Math.sin(c.heading) * far * 0.4,
      q = 1 - t;
    if (d < 0) return [q * q * c.x + 2 * q * t * ax + t * t * X, q * q * c.y + 2 * q * t * ay + t * t * Y];
    const a = (d * Math.PI) / 8,
      bx = X + Math.cos(a) * far * 0.4,
      by = Y + Math.sin(a) * far * 0.4;
    return [
      q * q * q * c.x + 3 * q * q * t * ax + 3 * q * t * t * bx + t * t * t * X,
      q * q * q * c.y + 3 * q * q * t * ay + 3 * q * t * t * by + t * t * t * Y
    ];
  }

  // Whether craft c can get to point k, down in between what stands there: 1 where it dives at once, 2 where it stays up
  // and dives at the last, 3 the same but steeply, through a gap in a roof of trees, 0 where no way is clear. (Along
  // comesIn, from the side kept in `side`.)
  inTo(c, k) {
    const dx = this.X[k] - c.x,
      dy = this.Y[k] - c.y,
      far = Math.hypot(dx, dy);
    this.side[k] = -1;
    // (level with it, or nearly: straight in, below all that hangs over it)
    if (c.z - this.Z[k] < Math.max(60, 0.3 * far)) return this.clearIn(c, k, -1, far);
    // the side it comes from anyway, or one a little round from that
    const from = Math.atan2(-dy, -dx),
      at = Math.round((from * 8) / Math.PI);
    const ahead = this.open(k, Math.atan2(Math.sin(c.heading) * far * 0.4 - dy, Math.cos(c.heading) * far * 0.4 - dx));
    if (ahead) {
      const how = this.clearIn(c, k, -1, far, ahead < 2);
      if (how) return how;
    }
    for (const o of LINED_UP) {
      const d = (at + o) & 15;
      const sky = this.open(k, (d * Math.PI) / 8);
      if (!sky) continue;
      const how = this.clearIn(c, k, d, far, sky < 2);
      if (!how) continue;
      this.side[k] = d;
      return how;
    }
    return 0;
  }

  clearIn(c, k, side, far, steep = false) {
    const land = this.land,
      X = this.X[k],
      Y = this.Y[k],
      Z = this.Z[k],
      n = Math.max(2, Math.ceil(far / 60)),
      P = [[c.x, c.y, 0]]; // (and how far along the curve)
    for (let i = 1; i <= n; i++) {
      const [x, y] = this.comesIn(c, k, side, i / n),
        q = P[i - 1];
      P.push([x, y, q[2] + Math.hypot(x - q[0], y - q[1])]);
    }
    const all = P[n][2];
    for (const how of steep ? STEEPLY : c.z > Z + 60 ? ANY_WAY : LEVEL) {
      // (so far that it gets down there; where it does not, it comes down along the first of the way, with nothing over it)
      const left = c.z - Z - (how === 3 ? PLUNGE : DIVE) * all;
      if (left > 20 && (how !== 1 || land.things?.crowds?.(X, Y, Z + left, X, Y, Z, 24, 18) || land.hit(X, Y, Z + left, X, Y, Z) >= 0)) continue;
      let x = c.x,
        y = c.y,
        z = c.z,
        i = 1;
      for (; i <= n; i++) {
        const [nx, ny, on] = P[i],
          nz = c.z < Z ? Math.min(Z, c.z + CLIMB * on) : how === 1 ? Math.max(Z, c.z - DIVE * on) : Math.min(c.z, Z + (how === 3 ? PLUNGE : DIVE) * (all - on));
        if (land.things?.crowds?.(x, y, z, nx, ny, nz, 24, 18) || land.hit(x, y, z - 15, nx, ny, nz - 15) >= 0) break;
        x = nx;
        y = ny;
        z = nz;
      }
      if (i > n) return how;
    }
    return 0;
  }

  // --- a way for one craft

  // A way for a craft at `c` ({ x, y, z, heading, speed }) toward (gx, gy): a line (Line below), or null when there is none
  // that is worth it. What it asks for:
  //   room    how far to each side of its middle it is to be clear
  //   high    how much higher over the ground than the lowest it flies
  //   near    how far from there it comes out at least, `far` at most
  //   most    how much longer than the straight way it may be (a share of that)
  //   least   how long the low part is to be at least
  //   turn    how fast the craft turns (radians a second)
  //   guns    bits of the guns to keep out of sight of
  //   by      another craft's line: `with` 1 to take the same, -1 to take another
  //   taste   a number of the pilot's own, so that two do not always choose alike
  toward(c, gx, gy, want) {
    this.stats.asked++;
    this.shut.clear();
    let line = false;
    // (one it cannot turn into so soon, or that is too narrow somewhere: once more, from further on or past that place)
    for (let n = 0; n < AGAIN && line === false; n++) {
      this.shutAt = -1;
      line = this.find(c, gx, gy, want, 140);
      if (line === false && this.shutAt >= 0) this.shut.add(this.shutAt);
    }
    if (line === false) this.stats.tight++;
    else if (line) this.stats.given++;
    return line || null;
  }

  // The same, joined no nearer than `nearest` units off and by no point in `shut`: a line, null where there is none, or false where the best is no good.
  find(c, gx, gy, want, nearest) {
    const { X, Y, Z, W, S, next, cost, from, mark, end, low } = this,
      { room, near, far, most, least, guns = 0, by = null, taste = 0 } = want,
      straight = Math.hypot(gx - c.x, gy - c.y),
      heap = (this.heap ||= new Heap()),
      fx = Math.cos(c.heading),
      fy = Math.sin(c.heading),
      limit = straight * most + 350;
    heap.k.length = heap.c.length = 0;
    const turn = ++this.turn;
    if (by && !by.points) by.points = new Set(by.nodes);
    // in: any point ahead that it can get down (or over) to, or down along the first of it
    this.about(c.x, c.y, JOIN, k => {
      const dx = X[k] - c.x,
        dy = Y[k] - c.y,
        d = Math.hypot(dx, dy),
        ahead = (dx * fx + dy * fy) / (d || 1);
      if (d < nearest || this.shut.has(k) || ahead < 0.35 || W[k] < room || Math.abs(Z[k] - c.z) > d * 0.8 + 240 ) return;
      // (what it is still too high for there costs it more way)
      cost[k] = d * (1.25 + 0.9 * (1 - ahead)) + 2 * Math.max(0, c.z - Z[k] - d * DIVE);
      from[k] = -1;
      low[k] = 0;
      mark[k] = turn;
      heap.push(k, cost[k] + Math.hypot(gx - X[k], gy - Y[k]) * 0.7);
    });
    let best = -1,
      bestCost = limit,
      tries = 30;
    while (heap.k.length) {
      const f = heap.c[0],
        k = heap.pop();
      if (f >= bestCost) break;
      if (mark[k] === -turn) continue;
      if (from[k] < 0) {
        // (not in this way: it may still be come to along another)
        this.dives[k] = tries-- > 0 ? this.inTo(c, k) : 0;
        if (!this.dives[k]) {
          mark[k] = 0;
          continue;
        }
      }
      mark[k] = -turn;
      const off = Math.hypot(gx - X[k], gy - Y[k]);
      if (off < far && off > near) {
        end[k] = cost[k] + off * 1.15;
        // (long enough by then, and somewhere it can climb out)
        if (end[k] < bestCost && low[k] >= least && this.open(k, Math.atan2(Y[k] - Y[from[k]], X[k] - X[from[k]]))) {
          best = k;
          bestCost = end[k];
        }
      }
      const p = from[k];
      for (const q of next[k]) {
        if (mark[q] === -turn || W[q] < room || this.shut.has(q)) continue;
        const dx = X[q] - X[k],
          dy = Y[q] - Y[k],
          d = Math.hypot(dx, dy);
        // (never back round a sharp corner)
        const side = p < 0 ? this.side[k] : -1,
          ax = side >= 0 ? -Math.cos((side * Math.PI) / 8) : X[k] - (p >= 0 ? X[p] : c.x),
          ay = side >= 0 ? -Math.sin((side * Math.PI) / 8) : Y[k] - (p >= 0 ? Y[p] : c.y),
          bend = (ax * dx + ay * dy) / ((Math.hypot(ax, ay) || 1) * (d || 1));
        if (bend < (p >= 0 ? 0.1 : 0.45)) continue;
        let m = 1 + 0.35 * clamp(1 - S[q] / 110, 0, 1) + (p >= 0 ? 0.35 : 4) * (1 - bend);
        // (its own liking for one stretch or another)
        m *= 0.86 + 0.28 * liking(taste, Math.floor(X[q] / 640), Math.floor(Y[q] / 640));
        if (guns && this.gunsAt(q) & guns) m *= 1.7;
        if (by) m *= by.points.has(q) === by.with > 0 ? 0.75 : 1.5;
        const n = cost[k] + d * m;
        if (n >= limit || (Math.abs(mark[q]) === turn && cost[q] <= n)) continue;
        cost[q] = n;
        mark[q] = turn;
        from[q] = k;
        low[q] = low[k] + d;
        heap.push(q, n + Math.hypot(gx - X[q], gy - Y[q]) * 0.7);
      }
    }
    if (best < 0) return null;
    const nodes = [];
    for (let k = best; k >= 0; k = from[k]) nodes.push(k);
    nodes.reverse();
    // (cutting its corners, or else keeping to the points)
    return this.lineOf(c, nodes, want) || this.lineOf(c, nodes, want, 0.25) || false;
  }

  // The line a craft flies through those points from where it is, or null where it would touch something.
  lineOf(c, nodes, { room, high = 0, least, turn = 1 }, cut = 1) {
    const land = this.land,
      n0 = nodes[0],
      join = Math.hypot(this.X[n0] - c.x, this.Y[n0] - c.y),
      first = Math.max(2, Math.round(join / CELL)),
      N = first + nodes.length,
      ox = new Float64Array(N),
      oy = new Float64Array(N),
      slack = new Float64Array(N);
    // (in line with the first of them by the time it is there: comesIn)
    for (let i = 0; i < first; i++) {
      const t = i / first;
      [ox[i], oy[i]] = this.comesIn(c, n0, this.side[n0], t);
      slack[i] = i ? 12 + (1 - t) * 40 : 0; // (it was found clear as it is: clearIn)
    }
    nodes.forEach((k, i) => {
      ox[first + i] = this.X[k];
      oy[first + i] = this.Y[k];
      slack[first + i] = Math.max(0, Math.min(this.W[k], 150) - room) * 0.85 * cut;
    });
    // smoothed, each point no further from where it was than there is room
    let x = ox.slice(),
      y = oy.slice();
    for (let r = 0; r < 26; r++) {
      const wide = r < 14 ? 3 : 1;
      for (let i = 1; i < N - 1; i++) {
        const a = Math.max(0, i - wide),
          b = Math.min(N - 1, i + wide);
        let px = 0.4 * x[i] + 0.3 * (x[a] + x[b]),
          py = 0.4 * y[i] + 0.3 * (y[a] + y[b]);
        const dx = px - ox[i],
          dy = py - oy[i],
          d = Math.hypot(dx, dy);
        if (d > slack[i]) {
          px = ox[i] + (dx * slack[i]) / d;
          py = oy[i] + (dy * slack[i]) / d;
        }
        x[i] = px;
        y[i] = py;
      }
    }
    // how high: over the ground near it, never steeper than a craft holds; and down from where it is now
    const z = new Float64Array(N),
      s = new Float64Array(N);
    for (let i = 1; i < N; i++) s[i] = s[i - 1] + Math.hypot(x[i] - x[i - 1], y[i] - y[i - 1]);
    for (let i = 0; i < N; i++) {
      let g = this.floorAt(x[i], y[i]);
      for (const [a, b] of ROUNDABOUT) g = Math.max(g, this.floorAt(x[i] + a, y[i] + b));
      const own = i >= first ? this.Z[nodes[i - first]] : g + FLY;
      z[i] = Math.max(g + 34, Math.min(own, g + FLY)) + high;
      // (a tunnel's floor is not the ground over it)
      if (own < g - 20) z[i] = own;
    }
    const how = this.dives[n0],
      steep = how === 3 ? PLUNGE : DIVE;
    for (let i = 1; i < N; i++) z[i] = Math.max(z[i], z[i - 1] - (i <= first ? steep : CLIMB) * (s[i] - s[i - 1]) * (i < first + 4 ? 1.1 : 1));
    for (let i = N - 2; i >= 0; i--) z[i] = Math.max(z[i], z[i + 1] - CLIMB * (s[i + 1] - s[i]));
    z[0] = Math.max(z[0], c.z);
    for (let i = 1; i < first + 6 && i < N; i++) z[i] = Math.max(z[i], c.z - steep * s[i]);
    // (over what stands there till it is time)
    if (how > 1) for (let i = 1; i < first; i++) z[i] = Math.max(z[i], Math.min(c.z, z[first] + steep * (s[first] - s[i])));
    // is it clear, for its width and what hangs under it?
    const clear = i => {
      const dx = x[i] - x[i - 1],
        dy = y[i] - y[i - 1],
        d = Math.hypot(dx, dy) || 1,
        a = (-dy / d) * room,
        b = (dx / d) * room;
      return (
        !this.atBase(x[i], y[i], z[i]) &&
        !land.things?.crowds?.(x[i - 1], y[i - 1], z[i - 1], x[i], y[i], z[i], 20, 16) &&
        land.hit(x[i - 1], y[i - 1], z[i - 1] - 17, x[i], y[i], z[i] - 17) < 0 &&
        land.hit(x[i - 1], y[i - 1], z[i - 1] + 15, x[i], y[i], z[i] + 15) < 0 &&
        land.hit(x[i - 1] + a, y[i - 1] + b, z[i - 1], x[i] + a, y[i] + b, z[i]) < 0 &&
        land.hit(x[i - 1] - a, y[i - 1] - b, z[i - 1], x[i] - a, y[i] - b, z[i]) < 0
      );
    };
    let last = 1;
    while (last < N && clear(last)) last++;
    this.shutAt = last < N ? nodes[Math.max(0, last - first)] : n0;
    last--;
    // out: the last of it from where it can climb straight on, in the open, or steeply up through a gap
    const wide = Math.max(42, room);
    let rise = 0;
    for (; last > first; last--) {
      const a = Math.max(0, last - 3),
        dx = x[last] - x[a],
        dy = y[last] - y[a],
        d = Math.hypot(dx, dy) || 1;
      rise = this.openAt(x[last], y[last], z[last], dx / d, dy / d, wide);
      if (rise) break;
    }
    if (last <= first || s[last] - s[first] < least) return null;
    const L = new Line(x.slice(0, last + 1), y.slice(0, last + 1), z.slice(0, last + 1), s.slice(0, last + 1), first, room);
    // (no sharper on its way in than it can turn there, or it would be thrown into the wall)
    const sharp = (turn * LEAN) / Math.max(70, c.speed * 0.8);
    for (let i = 1; i < first + 7 && i < L.n; i++) if (L.bend[i] > sharp) return null;
    L.nodes = nodes.slice(0, last + 1 - first);
    L.rise = rise;
    return L;
  }
}
const SQUARE = 400,
  ANY_WAY = [2, 1, 3], // (how it goes in: clearIn)
  LEVEL = [1],
  STEEPLY = [3],
  LINED_UP = [0, 1, -1, 2, -2, 3, -3, 4, -4], // (sixteenths of a circle)
  ROUNDABOUT = [
    [38, 0],
    [-38, 0],
    [0, 38],
    [0, -38]
  ];

// A number from 0 to 1 for a stretch of the map and a pilot's taste, always the same.
function liking(taste, i, j) {
  let h = Math.imul(i + 97, 374761393) ^ Math.imul(j + 41, 668265263) ^ Math.imul(taste | 0, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

// A line to fly: its points, how far along it each is, and how sharply it bends there (radians a unit). Before point
// `first` it is on its way in.
export class Line {
  constructor(x, y, z, s, first, room) {
    this.x = x;
    this.y = y;
    this.z = z;
    this.s = s;
    this.n = x.length;
    this.first = first;
    this.room = room;
    this.nodes = null;
    this.points = null;
    this.with = 0;
    this.rise = 0.5; // how steeply it goes up past its end
    this.bend = new Float64Array(this.n);
    for (let i = 0; i < this.n; i++) {
      const a = Math.max(0, i - 2),
        b = Math.min(this.n - 1, i + 2);
      if (b - a < 2 || a === i || b === i) continue;
      const p = Math.atan2(y[i] - y[a], x[i] - x[a]),
        q = Math.atan2(y[b] - y[i], x[b] - x[i]);
      this.bend[i] = Math.abs(wrap(q - p)) / Math.max(20, (s[b] - s[a]) / 2);
    }
  }
  get length() {
    return this.s[this.n - 1];
  }
}

// Steers craft `c` along `line` from its point `at.i` on: `o`, its course, is made to do that. `turn`: how fast it turns
// (radians a second). Gives the fastest it may go for the bends ahead, or 0 once it is well past the end (`at.out`: past it,
// and on its way up) or has lost the way.
// `rising`: it is on its way out, up along the line.
export function flyLowWay(land, line, at, c, o, turn, rising = false) {
  const { x, y, z, s, n, bend } = line;
  let i = at.i,
    d = (x[i] - c.x) ** 2 + (y[i] - c.y) ** 2;
  for (let k = i + 1; k < Math.min(n, i + 7); k++) {
    const e = (x[k] - c.x) ** 2 + (y[k] - c.y) ** 2;
    if (e <= d) {
      d = e;
      i = k;
    }
  }
  at.i = i;
  at.off = Math.sqrt(d);
  if (i >= n - 2) {
    // past its end: straight on and up, where it is open (lineOf)
    const a = Math.max(0, n - 4),
      dx = x[n - 1] - x[a],
      dy = y[n - 1] - y[a],
      l = Math.hypot(dx, dy) || 1;
    at.out = true;
    const on = ((c.x - x[n - 1]) * dx + (c.y - y[n - 1]) * dy) / l;
    if (on > 420 || at.off > 560) return 0;
    // (along the line that was found clear: lineOf)
    o.gx = x[n - 1] + (dx / l) * (on + 150);
    o.gy = y[n - 1] + (dy / l) * (on + 150);
    o.gz = z[n - 1] + line.rise * Math.max(0, on + 150);
    o.turnFactor = 1.4;
    o.loopAllowed = o.cruise = o.follow = false;
    return 1e4;
  }
  if (at.off > (i < line.first ? 260 : i < line.first + 6 ? 130 : 95)) return 0;
  const reach = 34 + c.speed * 0.36;
  let j = i,
    high = z[i];
  while (j < n - 1 && s[j] - s[i] < reach) {
    j++;
    if (s[j] - s[i] < reach * 0.55) high = Math.max(high, z[j]);
  }
  o.gx = x[j];
  o.gy = y[j];
  // (it did not get down in time: not into what is over the way there)
  if (!rising && c.z > z[i] + 38 && land.hit(c.x, c.y, c.z, 2 * o.gx - c.x, 2 * o.gy - c.y, Math.max(z[j], 2 * z[j] - c.z)) >= 0) return 0;
  // (over an edge before it goes down behind it; up only where nothing hangs over it)
  o.gz = Math.max(z[j], high - 10);
  at.rises = false;
  if (rising) {
    const up = Math.max(z[j], c.z) + reach * 0.62,
      on = q => [c.x + (o.gx - c.x) * q, c.y + (o.gy - c.y) * q, c.z + (up - c.z) * q];
    at.rises = land.hit(c.x, c.y, c.z + 8, ...on(2.2)) < 0 && [0, 1, 2, 3].every(q => !land.things?.crowds?.(...on(0.2 + q * 0.6), ...on(0.8 + q * 0.6), 24, 16));
    if (at.rises) o.gz = up;
  }
  // (and where the way goes on from there: the look-ahead follows it round)
  let k = j;
  while (k < n - 1 && s[k] - s[j] < reach * 1.6) k++;
  at.tx = x[k];
  at.ty = y[k];
  at.tz = z[k];
  o.turnFactor = 1.4;
  o.loopAllowed = false;
  o.cruise = o.follow = false;
  let most = Infinity;
  for (let k = i; k < n; k++) {
    const far = s[k] - s[i];
    if (far > 460) break;
    if (bend[k] > 1e-5) most = Math.min(most, Math.sqrt(((turn * LEAN) / bend[k]) ** 2 + 2 * BRAKE * Math.max(0, far - 20)));
  }
  // (thrown wide: up, before the wall is there)
  if (!rising && i >= line.first && at.off > line.room * 0.7) o.gz += 30;
  return Math.max(60, most);
}

// The low ways of `land`, made the first time they are asked for.
export const lowWaysOf = land => (land.lowWays ||= new LowWays(land));
