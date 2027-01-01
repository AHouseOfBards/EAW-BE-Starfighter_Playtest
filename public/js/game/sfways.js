// The ways under the trees of a land map of our own (sfremake.js: MAP.JSON `ways`), for AI craft: each is a line with its
// clear width and height, how high over the ground to fly at each point of it, and how sharply it bends there. A craft in one
// is steered along that line, and not straight at whom it follows, by the same flight as ever. Ways meet, and there it takes
// the one its target took, or, chased, one of its own choice; one may also lie over another, on a bridge: which of the two a
// craft is in goes by its height. Where one has a roof (through ice, under a mountain) nobody climbs out or comes in from
// above. Nothing of three.js here.
const CELL = 160,
  AHEAD = 0.36, // (seconds along the line it steers at, and as many units more)
  NEAR = 28,
  BRAKE = 70, // units a second it loses each second as it slows for a bend
  LEAN = 0.92, // the share of its best turn it plans a bend with
  LINGER = 4, // (seconds)
  LEAVE = 450, // (from here on it climbs out, to be over the trees that stand at a way's end)
  FREE = 40, // (nothing lies over a point of a way that is to be flown this high)
  WIDE = 120, // (two do not fly side by side in one narrower than this)
  FLY = 42, // (over the floor of a way, where nothing lies across it)
  APART = 45, // (two ways this far apart in height do not meet)
  MEET = 36, // (nor do two whose lines keep this far from each other)
  SHUT = 260, // (nobody climbs out this short of a roof)
  SHARP = 1.05, // radians: the sharpest turn from one way into another
  TIGHT = 0.8; // (and the sharpest a chased craft chooses under a roof, where it cannot swing out over the edge)
// (what is this far to the side of a way's middle is in it)
const inside = w => w.w / 2 + 14;
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a)),
  clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

export class Ways {
  constructor(land, ways) {
    this.land = land;
    this.cells = new Map();
    this.list = ways
      .filter(w => w.shade)
      .map(w => {
        const n = w.line.length,
          X = Float64Array.from(w.line, p => p[0]),
          Y = Float64Array.from(w.line, p => p[1]),
          S = new Float64Array(n),
          turn = new Float64Array(n);
        for (let i = 1; i < n; i++) S[i] = S[i - 1] + Math.hypot(X[i] - X[i - 1], Y[i] - Y[i - 1]);
        // (its bend at each point, over some 70 units to each side of it: radians for each unit of it)
        const way = i => Math.atan2(Y[Math.min(n - 1, i + 1)] - Y[Math.max(0, i - 1)], X[Math.min(n - 1, i + 1)] - X[Math.max(0, i - 1)]);
        for (let i = 0; i < n; i++) {
          let a = i,
            b = i;
          while (a > 0 && S[i] - S[a] < 70) a--;
          while (b < n - 1 && S[b] - S[i] < 70) b++;
          turn[i] = Math.abs(wrap(way(b) - way(a))) / Math.max(1, S[b] - S[a]);
        }
        return { name: w.name, w: w.w, h: w.h, n, X, Y, S, turn, up: w.up || null, roof: w.roof || null, Z: null, meets: [] };
      });
    this.list.forEach((w, k) => {
      for (let i = 0; i < w.n; i++) {
        const key = Math.floor(w.X[i] / CELL) * 65536 + Math.floor(w.Y[i] / CELL);
        if (!this.cells.has(key)) this.cells.set(key, []);
        this.cells.get(key).push(k, i);
      }
    });
  }

  // How high to fly at each point of each way, and where they meet: once the ground is laid.
  ready() {
    if (this.list.length && this.list[0].Z) return;
    for (const w of this.list) w.Z = Float64Array.from(w.X, (x, i) => this.land.surfaceAt(x, w.Y[i]) + (w.up ? w.up[i] : FLY));
    for (const a of this.list)
      for (const b of this.list) {
        if (a === b) continue;
        // (each stretch where they lie together has two ends; at each, one can leave the other)
        let last = -9;
        for (let i = 0; i < a.n; i++) {
          const p = this.nearest(b, a.X[i], a.Y[i]);
          if (p.off > MEET || Math.abs(a.Z[i] - b.Z[p.i]) > APART) continue;
          const m = a.meets.at(-1);
          if (i - last > 3) a.meets.push({ i, way: b, j: p.i, off: p.off });
          else if (m.off > p.off && i - m.i < 5) Object.assign(m, { i, j: p.i, off: p.off });
          else if (i - m.i >= 9) {
            const k = a.meets.at(-2);
            if (k && k.way === b && k.long) Object.assign(m, { i, j: p.i });
            else a.meets.push({ i, way: b, j: p.i, off: p.off, long: true });
            m.long = true;
          }
          last = i;
        }
      }
  }

  // How sharply one turns who flies way `w` the way `dir` and at `m`, where another meets it, takes that one the way `to`.
  bend(w, dir, m, to) {
    const b = m.way,
      i = Math.max(0, Math.min(w.n - 1, m.i - 2 * dir)),
      j = m.j + 5 * to;
    if (j < 0 || j >= b.n) return Math.PI;
    return Math.abs(wrap(Math.atan2(b.Y[j] - w.Y[i], b.X[j] - w.X[i]) - Math.atan2((w.Y[Math.min(w.n - 1, i + 1)] - w.Y[Math.max(0, i - 1)]) * dir, (w.X[Math.min(w.n - 1, i + 1)] - w.X[Math.max(0, i - 1)]) * dir)));
  }

  // Whether way `w` has a roof at point i or within `far` of it the way `dir`.
  shut(w, i, dir, far = SHUT) {
    if (w.roof) for (let k = i; k >= 0 && k < w.n && Math.abs(w.S[k] - w.S[i]) <= far; k += dir) if (w.roof[k]) return true;
    return false;
  }

  // Where one who flies way `w` from point i the way `dir` leaves it to come to point k of way `to`, by one way between them
  // at most: { m, dir, far }, or null.
  toward(w, i, dir, to, k, deep = 1) {
    let best = null;
    for (const m of w.meets) {
      const ahead = (w.S[m.i] - w.S[i]) * dir;
      if (ahead < -30 || (best && ahead > best.far)) continue;
      for (const d of [1, -1]) {
        let far;
        if (m.way === to) {
          far = (to.S[k] - to.S[m.j]) * d;
          if (far < -40) continue;
        } else {
          const n = deep && this.toward(m.way, m.j, d, to, k, 0);
          if (!n) continue;
          far = n.far;
        }
        far += ahead;
        if (far < 3200 && (!best || far < best.far) && this.bend(w, dir, m, d) < SHARP) best = { m, dir: d, far };
      }
    }
    return best;
  }

  // The way at (x, y) and the point of it nearest there, or null: `like` (one of them) if that is there too, else the one
  // whose middle is nearest. With a height z, only one that is flown near that height.
  at(x, y, like = null, z = null) {
    const ix = Math.floor(x / CELL),
      iy = Math.floor(y / CELL);
    let best = null,
      bd = Infinity;
    for (let a = -1; a <= 1; a++)
      for (let b = -1; b <= 1; b++) {
        const c = this.cells.get((ix + a) * 65536 + iy + b);
        if (!c) continue;
        for (let k = 0; k < c.length; k += 2) {
          const w = this.list[c[k]],
            i = c[k + 1],
            d = Math.hypot(w.X[i] - x, w.Y[i] - y);
          if (d > inside(w)) continue;
          if (z !== null && (z > w.Z[i] + w.h + 24 - FLY + (w.up ? Math.max(0, FLY - w.up[i]) : 0) || z < w.Z[i] - 60)) continue;
          const mark = d - (w === like ? 1000 : 0);
          if (mark < bd) {
            bd = mark;
            best = { way: w, i, off: d };
          }
        }
      }
    return best;
  }

  // The same for a craft, if it is under the crowns there.
  under(c, like = null) {
    this.ready();
    return this.at(c.x, c.y, like, c.z);
  }

  // The point of `w` that is nearest to (x, y).
  nearest(w, x, y) {
    let best = 0,
      bd = Infinity;
    for (let i = 0; i < w.n; i++) {
      const d = (w.X[i] - x) ** 2 + (w.Y[i] - y) ** 2;
      if (d < bd) {
        bd = d;
        best = i;
      }
    }
    return { way: w, i: best, off: Math.sqrt(bd) };
  }
}

// Which way along `w` at point i heading h goes: 1 or -1.
const along = (w, i, h) => {
  const a = Math.max(0, i - 1),
    b = Math.min(w.n - 1, i + 1);
  return Math.cos(h) * (w.X[b] - w.X[a]) + Math.sin(h) * (w.Y[b] - w.Y[a]) >= 0 ? 1 : -1;
};
// How far heading h is off the line there, flying it the way `dir`.
const askew = (w, i, h, dir) => {
  const a = Math.max(0, i - 1),
    b = Math.min(w.n - 1, i + 1);
  return wrap(h - Math.atan2((w.Y[b] - w.Y[a]) * dir, (w.X[b] - w.X[a]) * dir));
};

// The fork a chased craft takes next, or null for none: about every other one, and always one that saves it from its way's end.
function choose(W, c, from, w, i, dir) {
  let best = null;
  const end = dir > 0 ? w.S[w.n - 1] : w.S[0];
  for (const m of w.meets) {
    const ahead = (w.S[m.i] - w.S[i]) * dir;
    // (not straight back into the one it has just left)
    if (m.way === from || ahead < -5 || ahead > 900 || (best && ahead > best.ahead)) continue;
    const must = Math.abs(end - w.S[m.i]) < LEAVE + 60;
    if (!must && (c.id * 7 + m.i * 5 + m.j) % 2) continue;
    for (const d of [1, -1]) {
      // (one it has just come out of, or that itself ends there, is no way on)
      if ((m.way.S[m.way.n - 1] * (d > 0) - m.way.S[m.j]) * d < LEAVE + 150) continue;
      const b = W.bend(w, dir, m, d);
      if (b < (!must && w.roof?.[m.i] ? TIGHT : SHARP) && (!best || b < best.b || ahead < best.ahead - 5)) best = { m, dir: d, b, ahead };
    }
  }
  return best;
}

// The way on for one who cannot climb out before the end of the one it is in: the last fork it can take with the least of a turn.
function onward(W, w, i, dir) {
  let best = null;
  for (const m of w.meets) {
    const ahead = (w.S[m.i] - w.S[i]) * dir;
    if (ahead < -30) continue;
    for (const d of [1, -1]) {
      if ((m.way.S[m.way.n - 1] * (d > 0) - m.way.S[m.j]) * d < 300) continue;
      const b = W.bend(w, dir, m, d);
      if (b < 1.5 && (!best || b < best.b)) best = { m, dir: d, b, ahead };
    }
  }
  return best;
}

// Steers AI craft `c` along a way under the trees, if it is in one, or is to follow `foe` into one: `o`, its course, is made
// to do that. `chased`: somebody is after it. `mates`: the others of its pair. Gives the fastest it may go for the bends
// ahead, or 0 when none of this is for it. `keep` is what it keeps between steps. `slot`: it is a pilot's wingman and `foe` its
// pilot: that many places behind them, beside each other where there is room.
export function alongWay(W, c, keep, o, foe, chased, mates, now, slot = 0) {
  // (one that has just lost its target goes on after it a little, or it would leave at every new choice of one)
  if (foe) (keep.foe = foe), (keep.until = now + LINGER);
  else if (!chased && keep.foe && !keep.foe.dead && now < keep.until) foe = keep.foe;
  const land = W.land,
    gap = slot ? 90 * slot : c.skill.wayGap || 0,
    his = foe && W.under(foe, keep.way),
    turn = c.yaw * (slot ? 1 : (c.skill.turnSkill ?? 1)),
    follows = his && gap && !chased;
  let me = W.under(c, keep.way),
    rising = false,
    fork = null;
  // (in the one its target is in, once it points along that)
  if (me && his && his.way !== me.way) {
    const q = W.under(c, his.way);
    if (q && q.way === his.way && Math.abs(askew(q.way, q.i, c.heading, along(q.way, q.i, c.heading))) < 0.8) me = q;
  }
  // (one on its way out keeps to it till it is over the trees beside it: they stand higher than the leaves that meet over it)
  if (!me && !follows && keep.way) {
    me = W.at(c.x, c.y, keep.way);
    if (me && (me.way !== keep.way || c.z > land.floorAt(c.x, c.y) - 20)) me = null;
    rising = !!me;
  }
  let w,
    i,
    dir,
    out = false,
    over = false;
  if (me) {
    w = me.way;
    i = me.i;
    dir = along(w, i, c.heading);
    // (out again: whoever it follows is out, or in another way, or behind it, and there is no room to turn about)
    const ends = dir > 0 ? w.S[w.n - 1] - w.S[i] : w.S[i];
    if (chased) {
      fork = rising ? null : choose(W, c, now < keep.calm ? keep.from : null, w, i, dir);
      out = rising || (!fork && ends < LEAVE);
    } else {
      out = !his || !gap || (his.way === w && (his.i - i) * dir < -2);
      if (!out && his.way !== w) out = !(fork = W.toward(w, i, dir, his.way, his.i));
    }
    if (out && W.shut(w, i, dir)) {
      out = rising = false;
      if (!fork && w.roof[dir > 0 ? w.n - 1 : 0] && ends < 900) fork = onward(W, w, i, dir);
    }
  } else {
    if (!follows) return (keep.way = null), 0;
    w = his.way;
    const at = W.nearest(w, c.x, c.y);
    i = at.i;
    dir = along(w, his.i, foe.heading);
    // (it goes in behind them only, a good way before the end)
    if (W.shut(w, i, dir, c.z > w.Z[i] + w.h ? 700 : 0)) return (keep.way = null), 0;
    if ((his.i - i) * dir < 3 || at.off > 420 || Math.abs(askew(w, i, c.heading, dir)) > 1.4) return (keep.way = null), 0;
    over = at.off > w.w / 2 - 16 || Math.abs(askew(w, i, c.heading, dir)) > 0.3;
  }
  keep.way = w;
  const reach = NEAR + c.speed * AHEAD;
  let j = i,
    least = w.up ? w.up[i] : FLY, // (how low it has to be, between here and there)
    on = w, // (the way the point it steers at is on: another past a fork)
    to = dir,
    gone = 0,
    // (and how high the way is right here: before a cliff it goes down ahead of it, and came through the edge)
    high = w.Z[i];
  const past = fork ? Math.max(0, (w.S[fork.m.i] - w.S[i]) * dir) : Infinity;
  while (gone < reach) {
    if (on === w && fork && gone >= past) (on = fork.m.way), (j = fork.m.j), (to = fork.dir);
    if (j + to < 0 || j + to >= on.n) break;
    gone += Math.abs(on.S[j + to] - on.S[j]);
    j += to;
    if (on.up) least = Math.min(least, on.up[j]);
    if (gone < 60) high = Math.max(high, on.Z[j]);
  }
  const low = least < FREE;
  if (on !== w && past < 20) (keep.way = on), (keep.from = w), (keep.calm = now + 2.5);
  // (not up under a trunk that lies across)
  if (me && !rising && low) out = false;
  let x = on.X[j],
    y = on.Y[j];
  const a = Math.max(0, j - 1),
    b = Math.min(on.n - 1, j + 1),
    l = Math.hypot(on.X[b] - on.X[a], on.Y[b] - on.Y[a]) || 1,
    nx = -(on.Y[b] - on.Y[a]) / l,
    ny = (on.X[b] - on.X[a]) / l,
    room = Math.max(0, Math.min(w.w, on.w) / 2 - 30);
  // to one side of its middle: beside its leader where there is room for two, or from side to side with somebody behind it
  let aside = 0;
  const lead = mates && mates[0] !== c && !mates[0].dead ? mates[0] : null;
  if (lead && w.w >= WIDE) aside = room * 0.7;
  if (chased) aside = (fork && past < 500) || now < keep.calm ? 0 : room * (on.roof?.[j] ? 0.35 : 1) * (c.skill.runWeave ?? 0.5) * Math.sin(c.id + (on.S[j] / 260) * 2);
  // (at whom it follows, where nothing is between them)
  if (slot) aside = w.w >= WIDE ? room * (slot % 2 ? 0.7 : -0.7) : 0;
  const clear = !slot && his && his.way === on && on === w && !out && !over && Math.hypot(foe.x - c.x, foe.y - c.y) < 520 && land.hit(c.x, c.y, c.z, foe.x, foe.y, foe.z) < 0;
  if (clear) aside = clamp((foe.x - w.X[his.i]) * nx + (foe.y - w.Y[his.i]) * ny, -room, room);
  x += nx * aside;
  y += ny * aside;
  const ground = land.surfaceAt(x, y);
  o.gx = x;
  o.gy = y;
  o.gz = out ? Math.max(ground, land.surfaceAt(c.x, c.y)) + w.h + 260 : over ? Math.max(land.floorAt(x, y), land.floorAt(c.x, c.y)) : Math.max(on.Z[j] - (low ? Math.max(0, Math.min(FLY, on.up[j]) - least) : 0), ground + 20);
  if (!out && !over) o.gz = Math.max(o.gz, high - 18 - (low ? Math.max(0, FLY - least) : 0));
  // (up through the crowns no steeper than it can hold)
  if (out) o.gz = Math.min(o.gz, c.z + reach * 0.75);
  if (clear && !low) o.gz = clamp(foe.z, on.Z[j] - 18, on.Z[j] + 18);
  o.turnFactor = 1.4;
  o.loopAllowed = false;
  o.cruise = o.follow = false;
  // for the bends ahead
  let most = Infinity;
  for (let k = i; k >= 0 && k < w.n; k += dir) {
    const d = Math.abs(w.S[k] - w.S[i]);
    if (d > 420 || d > past) break;
    if (w.turn[k] > 1e-5) most = Math.min(most, Math.sqrt(((turn * LEAN) / w.turn[k]) ** 2 + 2 * BRAKE * Math.max(0, d - 20)));
  }
  if (fork) {
    const k = W.bend(w, dir, fork.m, fork.dir) / 80;
    if (k > 1e-5 && past < 420) most = Math.min(most, Math.sqrt(((turn * LEAN) / k) ** 2 + 2 * BRAKE * Math.max(0, past - 60)));
  }
  // and for whoever is ahead of it in the same way: whom it follows, at its skill's distance, and its own side
  const behind = (e, far) => {
    const d = Math.hypot(e.x - c.x, e.y - c.y);
    return Math.max(50, e.speed + (d - far) * 0.55);
  };
  if (his && !out) {
    const s = behind(foe, gap);
    most = Math.min(most, s);
    if (!over && s > o.want) o.want = s;
  }
  if (lead) {
    const p = W.under(lead, w);
    if (p && p.way === w && (p.i - i) * dir > 0) most = Math.min(most, behind(lead, w.w >= WIDE ? 60 : 130));
  }
  return Math.max(60, most);
}
