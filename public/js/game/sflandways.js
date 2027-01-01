// The tunnels of a map of our own (sflandmade.js `ways`), as computer pilots know them: a line down the middle of each and
// what is ahead of its ends. A pilot close behind a craft that flies into one goes in after it, along the way that craft
// took and then along the middle; its wingman goes in after it, or waits over the way out. The levels under a street are
// such ways too, but wide: there it flies where the other flew, and climbs out at the next opening once that one is gone.
// No other map has any of this.
import { sfCraftFlight } from './sfdefs.js';
import { skillOf } from './sfdifficulty.js';
import { rounded } from './sflandmade.js';

const STEP = 10, // units between two points of a line
  LANE = 14, // and of the way a craft has flown
  KEPT = 150, // points of that kept
  NEAR = 1500, // craft further than this from every tunnel leave no way behind them
  OUT = 520, // how far past an open end its line goes on, turned along the canyon there...
  RISE = 230, // ...and how far up it leads by then
  CLEAR = 130, // over the buildings beside a street
  WIDEST = 48, // half the room the widest bomber wants on its way in and out
  LATE = 40, // the most a pilot aims under a way down to make up for flying over it
  BRAKE = 20, // units a second it is slower after each second of braking, a heavy one
  CORNER = 170, // how round the corner is that a craft flies from one tunnel into the next
  SLOWS = 700, // how far ahead it slows down for a bend
  EARLY = 30; // points before the middle of an opening overhead where the climb through it begins

const WB = globalThis.process?.env.WB ?? 'rsnlmb';
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v),
  turnOf = a => Math.atan2(Math.sin(a), Math.cos(a));

function evenly(p) {
  const out = [p[0]];
  let left = STEP;
  for (let i = 1; i < p.length; i++) {
    const a = p[i - 1],
      b = p[i],
      d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    let k = left;
    for (; k <= d; k += STEP) out.push([a[0] + ((b[0] - a[0]) * k) / d, a[1] + ((b[1] - a[1]) * k) / d]);
    left = k - d;
  }
  // (its very end too: another may start there)
  if (Math.hypot(out.at(-1)[0] - p.at(-1)[0], out.at(-1)[1] - p.at(-1)[1]) > 0.5) out[out.length - 1] = [...p.at(-1)];
  return out;
}

// Whether two ends are one place.
const at = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 6 && Math.abs(a[2] - b[2]) < 60;

// The ways of `land`, made once: { name, line: [x, y, z], from, to (its part under cover, by index), w, h }. The z is where a
// craft flies: the middle of its height.
export function waysOf(land) {
  if (land.waysMade) return land.waysMade;
  const ways = (land.opts.ways || []).map(W => {
    const line = evenly(rounded(W.p, W.r)),
      n = line.length - 1;
    line.forEach((q, i) => q.push(W.z[0] + ((W.z[1] - W.z[0]) * i) / n + W.h / 2));
    return { name: W.name, line, w: W.w, h: W.h, wide: !!W.wide, from: 0, to: n, start: line[0], end: line.at(-1) };
  });
  // (and the streets over such levels, from the roofs down: in there too a pilot flies where the other flew)
  for (const D of land.opts.decks || []) {
    const flat = D.p.map(q => [q[0], q[1]]),
      line = evenly(rounded(flat, D.r || 0)),
      deck = q => {
        // (its height at the nearest part of the line given)
        let z = D.p[0][2],
          near = Infinity;
        for (let i = 1; i < D.p.length; i++) {
          const [a, b] = [D.p[i - 1], D.p[i]],
            l = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2 || 1,
            k = clamp(((q[0] - a[0]) * (b[0] - a[0]) + (q[1] - a[1]) * (b[1] - a[1])) / l, 0, 1),
            d = Math.hypot(a[0] + (b[0] - a[0]) * k - q[0], a[1] + (b[1] - a[1]) * k - q[1]);
          if (d < near) [near, z] = [d, a[2] + (b[2] - a[2]) * k];
        }
        return z;
      };
    line.forEach(q => q.push(deck(q) / 2));
    ways.push({
      name: 'street',
      line,
      w: D.w,
      h: -Math.max(...D.p.map(q => q[2])) - 10,
      wide: true,
      sky: true,
      from: 0,
      to: line.length - 1,
      start: line[0],
      end: line.at(-1)
    });
  }
  const same = (a, b) => at(a, b),
    joined = q => ways.filter(W => same(W.start, q) || same(W.end, q)).length > 1;
  for (const W of ways) {
    // (an end that others start from is a well, open to the sky, where one goes on into the next of them)
    W.wellStart = joined(W.start);
    W.wellEnd = joined(W.end);
    // (out through an opening over its end)
    const up = land.opts.ways[ways.indexOf(W)]?.up;
    if (up?.[0]) W.upStart = tail(land, W.line[Math.min(EARLY, W.to - 5)], W.line[Math.min(EARLY + 5, W.to)]);
    if (up?.[1]) W.upEnd = tail(land, W.line[Math.max(5, W.to - EARLY)], W.line[Math.max(0, W.to - EARLY - 5)]);
    if (W.wide) {
      W.box = W.line.reduce(
        (b, q) => [Math.min(b[0], q[0]), Math.min(b[1], q[1]), Math.max(b[2], q[0]), Math.max(b[3], q[1])],
        [Infinity, Infinity, -Infinity, -Infinity]
      );
      continue;
    }
    if (!W.wellEnd) W.line.push(...tail(land, W.line.at(-1), W.line.at(-6)));
    if (!W.wellStart) {
      const t = tail(land, W.line[0], W.line[5]);
      W.line.unshift(...t.reverse());
      W.from += t.length;
      W.to += t.length;
    }
  }
  for (const W of ways)
    W.box ||= W.line.reduce(
      (b, q) => [Math.min(b[0], q[0]), Math.min(b[1], q[1]), Math.max(b[2], q[0]), Math.max(b[3], q[1])],
      [Infinity, Infinity, -Infinity, -Infinity]
    );
  return (land.waysMade = ways);
}
// On from `end`, reached from `before`: up out of the canyon there, whichever way is open and needs the least of a turn;
// shorter and steeper where no longer one is clear.
function tail(land, end, before) {
  const h = Math.atan2(end[1] - before[1], end[0] - before[0]),
    reach = Math.hypot(end[0] - before[0], end[1] - before[1]) / 5,
    p = [end[0] - Math.cos(h) * reach, end[1] - Math.sin(h) * reach];
  let best = null,
    least = Infinity;
  for (const [out, rise] of [
    [OUT, RISE],
    [OUT, RISE * 1.4],
    [OUT * 0.8, RISE],
    [OUT * 0.8, RISE * 1.4],
    [OUT * 0.6, RISE],
    [OUT * 0.6, RISE * 1.35],
    [OUT * 0.45, RISE * 0.7]
  ]) {
    for (let k = -11; k <= 11; k++) {
      const a = h + k * 0.15,
        L = evenly(rounded([p, end, [end[0] + Math.cos(a) * out, end[1] + Math.sin(a) * out]], 150)).slice(2);
      L.forEach((q, i) => (q[2] = end[2] + rise * (i / L.length) ** 1.7));
      let bad = Math.abs(k);
      for (let i = 3; i < L.length; i += 3) {
        const [u, v] = [L[i - 3], L[i]],
          c = (v[0] - u[0]) / 3 / STEP,
          s = (v[1] - u[1]) / 3 / STEP;
        // (clear for a small craft, and rather where the widest has room as well)
        for (const [side, cost] of [
          [26, 40],
          [WIDEST, 6]
        ])
          for (const [x, y, z] of [
            [0, 0, -18],
            [-s * side, c * side, 0],
            [s * side, -c * side, 0]
          ])
            if (
              land.hit(u[0] + x, u[1] + y, u[2] + z, v[0] + x, v[1] + y, v[2] + z) >= 0 ||
              (x || y ? land.hit(v[0], v[1], v[2], v[0] + x, v[1] + y, v[2]) >= 0 : false)
            )
              bad += cost;
      }
      if (bad < least) [least, best] = [bad, L];
    }
    if (least < 40) break;
  }
  return best;
}

// The sharpest bend (1 over its radius) on line `L` from point i on, for `far` units.
function sharp(L, i, dir, far) {
  let most = 0;
  const way = k => Math.atan2(L[k + dir * 4][1] - L[k][1], L[k + dir * 4][0] - L[k][0]);
  for (let k = i, n = Math.ceil(far / STEP / 3); n-- && L[k] && L[k + dir * 8]; k += dir * 3)
    most = Math.max(most, Math.abs(turnOf(way(k + dir * 4) - way(k))) / (4 * STEP));
  return most;
}

// The fastest craft u may be at now to be slow enough for every bend within `far` units of point i of the line `L`, whose
// points are `step` apart: it needs time to brake, a heavy one much of it.
function bendsAhead(L, i, dir, step, far, turn) {
  const n = Math.max(2, Math.round(40 / step)),
    way = k => Math.atan2(L[k + dir * n][1] - L[k][1], L[k + dir * n][0] - L[k][0]);
  let most = Infinity;
  for (let k = i, on = 0; on < far && L[k] && L[k + dir * n * 2]; k += dir * n, on += n * step) {
    const b = Math.abs(turnOf(way(k + dir * n) - way(k))) / (n * step);
    if (b > 1e-4) most = Math.min(most, Math.sqrt((turn / b) ** 2 + 2 * BRAKE * on));
  }
  return most;
}

// How high craft u aims for at `g`, a place on the line `L` ahead of it, on its way down into a mouth: a straight line there
// passes over the bow of its way, and a craft that is late on that hits the edge over the mouth. So the lowest that any
// point from `i` to `g` asks for, and lower yet by what it flies over its way now, or it would come in as much too high.
function downTo(u, L, i, dir, g) {
  const d = Math.hypot(g[0] - u.x, g[1] - u.y),
    z = u.z || 0;
  let low = g[2];
  for (let k = i; L[k] && L[k] !== g && (k - i) * dir < 40; k += dir) {
    const e = Math.hypot(L[k][0] - u.x, L[k][1] - u.y);
    if (e > d * 0.4 && e < d && L[k][2] < z) low = Math.min(low, z + ((L[k][2] - z) * d) / e);
  }
  return low - clamp(z - L[i][2], 0, LATE);
}

// Through the well at the end of tunnel W, flown toward `dir`: into the one the other `took`, or the one that lies
// straightest ahead. How far that turns, in `turn`.
function onward(land, W, dir, took) {
  const L = W.line,
    last = dir > 0 ? L.length - 1 : 0,
    E = L[last],
    B = L[last - dir * 4],
    h = Math.atan2(E[1] - B[1], E[0] - B[0]),
    next = { way: W, dir, turn: 0 };
  let least = Infinity;
  for (const X of waysOf(land)) {
    if (X === W) continue;
    for (const e of [1, -1]) {
      const S = e > 0 ? X.line[0] : X.line.at(-1),
        N = e > 0 ? X.line[6] : X.line.at(-7);
      if (!(e > 0 ? X.wellStart : X.wellEnd) || !at(S, E)) continue;
      const c = Math.abs(turnOf(Math.atan2(N[1] - S[1], N[0] - S[0]) - h)),
        bad = c - (X === took ? 9 : 0);
      if (bad < least) {
        least = bad;
        Object.assign(next, { way: X, dir: e, turn: c });
      }
    }
  }
  return next;
}

// Which tunnel (x, y, z) is in, under its cover: { way, i } in `at`, or null.
const _at = { way: null, i: 0 };
function inside(land, x, y, z) {
  let near = Infinity;
  for (const W of waysOf(land)) {
    const L = W.line;
    if (
      z > Math.max(L[W.from][2], L[W.to][2]) + W.h ||
      x < W.box[0] - W.w ||
      y < W.box[1] - W.w ||
      x > W.box[2] + W.w ||
      y > W.box[3] + W.w
    )
      continue;
    for (let i = W.from; i <= W.to; i += 2) {
      const d = (L[i][0] - x) ** 2 + (L[i][1] - y) ** 2;
      if (d < near && Math.abs(L[i][2] - z) < W.h * (W.wide ? 0.5 : 0.7)) [near, _at.way, _at.i] = [d, W, i];
    }
  }
  return near < (_at.way?.w * (_at.way?.wide ? 0.52 : 0.62)) ** 2 ? _at : null;
}

// The street that (x, y) is over or in: { way, i }, or null.
function street(land, x, y) {
  let best = null,
    near = Infinity;
  for (const way of waysOf(land)) {
    if (!way.sky) continue;
    for (let i = 0; i < way.line.length; i += 2) {
      const d = (way.line[i][0] - x) ** 2 + (way.line[i][1] - y) ** 2;
      if (d < near && d < (way.w * 0.52) ** 2) [near, best] = [d, { way, i }];
    }
  }
  return best;
}

// The tunnel that craft u is about to fly into, by its line outside the mouth, or null.
function bound(land, u) {
  const c = Math.cos(u.heading),
    s = Math.sin(u.heading);
  for (const W of waysOf(land)) {
    const L = W.line;
    if (W.wide || u.x < W.box[0] - 90 || u.y < W.box[1] - 90 || u.x > W.box[2] + 90 || u.y > W.box[3] + 90) continue;
    for (const dir of [1, -1]) {
      if (dir > 0 ? W.wellStart : W.wellEnd) continue;
      const m = dir > 0 ? W.from : W.to;
      for (let i = m; L[i]; i -= dir * 3) {
        const q = L[i + dir * 3];
        if (
          Math.hypot(L[i][0] - u.x, L[i][1] - u.y, L[i][2] - (u.z || 0)) < 85 &&
          (q[0] - L[i][0]) * c + (q[1] - L[i][1]) * s > STEP * 3 * 0.75
        )
          return W;
      }
    }
  }
  return null;
}

// Once a step, before the pilots decide: the way each craft has flown lately, near any tunnel.
export function trackWays(world) {
  const land = world.sfLand;
  if (!land?.opts.ways) return;
  const T = (land.trails ||= new Map());
  for (const [u, t] of T) if (u.dead && !t.held) T.delete(u);
  for (const t of T.values()) t.held = false;
  for (const u of world.units) {
    if (!u.isFighter || u.dead || u.hyper) continue;
    let t = T.get(u);
    const l = t?.at(-1);
    if (l && Math.hypot(u.x - l[0], u.y - l[1], u.z - l[2]) < LANE) continue;
    if (l && Math.hypot(u.x - l[0], u.y - l[1]) > 200) t.length = t.gone = 0; // (put somewhere else)
    if (
      !waysOf(land).some(
        W => Math.min(...[W.from, (W.from + W.to) >> 1, W.to].map(i => Math.abs(W.line[i][0] - u.x) + Math.abs(W.line[i][1] - u.y))) < NEAR
      )
    ) {
      T.delete(u);
      continue;
    }
    if (!t) T.set(u, (t = Object.assign([], { gone: 0, held: false })));
    const a = inside(land, u.x, u.y, u.z || 0);
    // (where, and the tunnel it is in, or with `true` after it, about to go into)
    t.push([u.x, u.y, u.z || 0, a ? a.way : bound(land, u), !a]);
    if (t.length > KEPT) t.shift(), t.gone++;
  }
}

// The furthest point of the way `t` of another, from its point i to j, that craft u can go straight to with room for its
// wings: round a corner after it, not across that.
function openTo(land, u, t, i, j) {
  while (j > i + 2 && !open(land, u, t[j], t[j][2])) j -= 2;
  return j;
}

// Whether craft u can go straight to the place `p`, at the height z there, with room for its wings.
function open(land, u, p, z) {
  const d = Math.hypot(p[0] - u.x, p[1] - u.y) || 1,
    c = ((p[0] - u.x) / d) * 24,
    s = ((p[1] - u.y) / d) * 24;
  return land.hit(u.x - s, u.y + c, u.z || 0, p[0] - s, p[1] + c, z) < 0 && land.hit(u.x + s, u.y - c, u.z || 0, p[0] + s, p[1] - c, z) < 0;
}

// The place on its tunnel's line nearest to `p`, a place on a craft's way.
function onLine(p) {
  const L = p[3].line;
  let k = 0;
  for (let q = 0; q < L.length; q++) if (Math.hypot(L[q][0] - p[0], L[q][1] - p[1]) < Math.hypot(L[k][0] - p[0], L[k][1] - p[1])) k = q;
  return L[k];
}

// The place on the way `t` of another nearest to craft u, from `from` on; -1: none within `room`.
function nearest(t, u, from, room) {
  let best = -1,
    near = room * room;
  for (let i = from; i < t.length; i++) {
    const d = (t[i][0] - u.x) ** 2 + (t[i][1] - u.y) ** 2 + (t[i][2] - u.z) ** 2;
    if (d <= near) [near, best] = [d, i];
  }
  return best;
}

// Where craft u can get onto the way into tunnel W, which craft with the track `t` went into at its point k: onto that
// track, or the line out of the tunnel's mouth, by a straight run with nothing in it and no hard turn at its end.
function joinWay(land, u, t, k, W) {
  const L = W.line,
    dir = Math.hypot(t[k][0] - L[W.from][0], t[k][1] - L[W.from][1]) < Math.hypot(t[k][0] - L[W.to][0], t[k][1] - L[W.to][1]) ? 1 : -1,
    mouth = dir > 0 ? W.from : W.to,
    cp = Math.cos(u.pitch || 0),
    fx = Math.cos(u.heading) * cp,
    fy = Math.sin(u.heading) * cp,
    fz = Math.sin(u.pitch || 0),
    z = u.z || 0;
  let best = null,
    least = 1.75;
  const look = (p, q, make) => {
    const dx = p[0] - u.x,
      dy = p[1] - u.y,
      dz = p[2] - z,
      d = Math.hypot(dx, dy, dz);
    if (d < 40 || d > 900) return;
    const e = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) || 1,
      // (how far it turns to go there, and there)
      a = Math.acos(clamp((dx * fx + dy * fy + dz * fz) / d, -1, 1)),
      b = Math.acos(clamp((dx * (q[0] - p[0]) + dy * (q[1] - p[1]) + dz * (q[2] - p[2])) / d / e, -1, 1)),
      bad = a + 1.3 * b;
    // (room to turn in before it gets there)
    if (bad >= least || a * 170 > d) return;
    if (land.hit(u.x, u.y, z, p[0], p[1], p[2]) >= 0 || land.hit(u.x, u.y, z - 14, p[0], p[1], p[2] - 14) >= 0) return;
    least = bad;
    best = make();
  };
  for (let i = Math.max(0, k - 45); i < k - 5; i += 3)
    look(t[i], t[i + 3], () => ({ at: t.gone + i, way: null, dir: 1, i: 0, out: 0, join: t[i] }));
  for (let i = mouth - dir * 5; L[i - dir * 3]; i -= dir * 4)
    look(L[i], L[i + dir * 3], () => ({ at: 0, way: W, dir, i, out: 0, join: L[i] }));
  return best;
}

// Craft `u`, which its pilot would now fly by `order`, goes after `foe` or its `mate` instead where that one has gone into a
// tunnel, and on through it. Changes `order` ({ gx, gy, gz, want, turnFactor, loopAllowed }) and returns whether it did.
export function followWays(world, u, foe, mate, top, order) {
  const land = world.sfLand,
    st = u.fstate;
  if (!land?.opts.ways || !land.trails || !st) return false;
  const skill = skillOf(world, u);
  // (one alone on a level under a street still goes after its foe or its leader when that comes by)
  const alone = st.inWay?.alone && !st.inWay.leaves ? st.inWay : null;
  let F = alone ? null : st.inWay || null;
  if (!F) {
    for (const o of [foe, mate]) {
      const t = o && o !== u && land.trails.get(o);
      if (!t || t.length < 4 || u.speed > top * 1.35) continue;
      // (it is in one now, or was a moment ago)
      let k = t.length - 1;
      while (k > t.length - 12 && k >= 0 && !t[k][3]) k--;
      if (k < 0 || !t[k][3]) continue;
      const W = t[k][3];
      if (W.sky && o === mate) continue; // (a street has room for a wing beside its leader)
      while (!W.wide && k > 0 && t[k - 1][3] === W) k--;
      if (W.wide) {
        const i = nearest(t, u, Math.max(0, t.length - 70), 260);
        if (i < 0 || (t.length - i) * LANE > (o === mate ? 700 : skill.wayReach)) continue;
      } else if ((t.length - k) * LANE + Math.hypot(t[k][0] - u.x, t[k][1] - u.y) > (o === mate ? 700 : skill.wayReach)) continue;
      if (W.wide) {
        // (down through an opening after it, the very way it went)
        const i = nearest(t, u, Math.max(0, k - 45), 260);
        F = i < 0 ? null : { at: t.gone + i, way: null, dir: 1, i: 0, out: 0, join: null };
      } else F = joinWay(land, u, t, k, W);
      if (!F) continue;
      F.of = o;
      F.since = world.time;
      F.saw = t.gone + k;
      st.inWay = F;
      break;
    }
    if (!F) {
      // on a level under a street with nobody to follow: along it to the next way up
      const a = alone ? null : inside(land, u.x, u.y, u.z || 0);
      F = alone;
      if (a?.way.wide && !a.way.sky)
        st.inWay = F = { at: 0, way: null, dir: 1, i: 0, out: 0, join: null, of: null, since: world.time, saw: 0, in: true, alone: true };
    }
    // its foe is in one, and it cannot follow: over the city till that comes out, not down at the roof over it
    if (!F && foe) {
      const p = land.trails.get(foe)?.at(-1);
      if (p?.[3] && !p[3].wide && !p[4])
        order.gz = Math.max(
          order.gz,
          Math.max(land.floorAt(u.x, u.y), land.floorAt(u.x + Math.cos(u.heading) * 250, u.y + Math.sin(u.heading) * 250)) + CLEAR + 40
        );
    }
    // its leader is in one, too far ahead to go in after: over the way out it will come from
    if (!F && mate && !foe) {
      const t = land.trails.get(mate),
        W = t?.at(-1)?.[3];
      if (!W || W.sky || t.at(-1)[4]) return false;
      const L = W.line,
        a = t[Math.max(0, t.length - 6)],
        b = t.at(-1),
        c = (L[W.to][0] - L[W.from][0]) * (b[0] - a[0]) + (L[W.to][1] - L[W.from][1]) * (b[1] - a[1]) > 0 ? L.at(-1) : L[0];
      const S = (u.z || 0) < CLEAR ? street(land, u.x, u.y) : null;
      if (S) {
        // (first up out of the street, along it: not at its wall)
        const M = S.way.line,
          p = M[Math.max(0, S.i - 2)],
          q = M[Math.min(M.length - 1, S.i + 2)],
          e = Math.cos(u.heading) * (q[0] - p[0]) + Math.sin(u.heading) * (q[1] - p[1]) >= 0 ? 1 : -1,
          far = M[clamp(S.i + e * Math.round(300 / STEP), 0, M.length - 1)];
        [order.gx, order.gy, order.gz] = [far[0], far[1], Math.min(CLEAR + 40, (u.z || 0) + 190)];
        return true;
      }
      [order.gx, order.gy, order.gz] = [c[0], c[1], land.floorAt(c[0], c[1]) + 220];
      // (over what stands in its way there)
      const far = Math.hypot(c[0] - u.x, c[1] - u.y) || 1,
        n = Math.min(1, 380 / far),
        z = (u.z || 0) - 25;
      if (
        land.hit(u.x, u.y, z, u.x + (c[0] - u.x) * n, u.y + (c[1] - u.y) * n, z) >= 0 ||
        land.hit(u.x, u.y, z, u.x + Math.cos(u.heading) * 260, u.y + Math.sin(u.heading) * 260, z) >= 0
      )
        order.gz = (u.z || 0) + 900 * n;
      return true;
    }
    if (!F) return false;
  }
  const v = Math.max(60, u.speed || 0),
    look = 48 + v * 0.3,
    t = F.of && land.trails.get(F.of);
  if (t) t.held = true;
  const a = inside(land, u.x, u.y, u.z || 0);
  const turning = skill.wayPace * wayTurn(u, skill);
  let g = null,
    mouth = false,
    line = null,
    from = 0,
    toward = 1,
    most = Infinity,
    bend = 0;
  // (up out of the lowest level: now it is on the one above, and goes on along that to its next way up)
  if (
    F.leaves &&
    a?.way.wide &&
    !a.way.sky &&
    a.way.line[a.i][2] > F.under.line[0][2] + 100 &&
    Math.abs(a.way.line[a.i][2] - (u.z || 0)) < 150
  ) {
    F.leaves = false;
    F.way = null;
  }
  if (a && !F.leaves && (!F.way || F.way !== a.way)) {
    // (in: which way along it, by the way it flies)
    const L = a.way.line,
      p = L[Math.max(0, a.i - 2)],
      q = L[Math.min(L.length - 1, a.i + 2)];
    F.way = a.way;
    F.dir = Math.cos(u.heading) * (q[0] - p[0]) + Math.sin(u.heading) * (q[1] - p[1]) >= 0 ? 1 : -1;
    F.i = a.i;
  }
  if (a) F.in = true;
  // it only flew by the mouth: no going in alone
  if (!F.in && t && !t.at(-1)[3] && !t.some((p, i) => p[3] && !p[4] && i + t.gone >= F.saw)) {
    st.inWay = null;
    return false;
  }
  // (up or aside out of a street or a level under one: not back down to the middle of it)
  if (WB.includes('s') && !a && F.way?.wide && !F.leaves) {
    const q = F.way.line[F.i];
    if (Math.hypot(q[0] - u.x, q[1] - u.y) > F.way.w * 0.6 || Math.abs(q[2] - (u.z || 0)) > F.way.h * 0.6) F.way = null;
  }
  if (F.join && Math.hypot(F.join[0] - u.x, F.join[1] - u.y, F.join[2] - (u.z || 0)) < look) F.join = null;
  // on a level under a street, and out of it again: where the other flew
  const k = F.in && t && !F.leaves && (a ? a.way.wide : F.tracks) ? nearest(t, u, Math.max(0, (F.at || 0) - t.gone - 2), 320) : -1;
  F.tracks = k >= 0 && k < t.length - 3;
  if (!F.tracks && a?.way.sky && !F.leaves) {
    // open to the sky: its own pilot flies it again
    st.inWay = null;
    return false;
  }
  if (F.tracks) {
    F.at = t.gone + k;
    F.join = null;
    // (close behind it, and no faster than it, where that leads to a tunnel's mouth)
    if (!a || a.way.wide) for (let i = k; i < k + 24 && !mouth; i++) mouth = !!t[i]?.[3] && !t[i][3].wide;
    g = t[openTo(land, u, t, k, Math.min(t.length - 1, k + Math.round((mouth ? look * 0.7 : look) / LANE)))];
    if (mouth) [line, from] = [t, k];
    // (in time for the bend at that mouth)
    if (WB.includes('b') && t.slice(k, k + Math.round(SLOWS / LANE)).some(p => p[3] && !p[3].wide)) most = bendsAhead(t, k, 1, LANE, SLOWS, turning);
    if (mouth && g[3] && !g[3].wide) g = onLine(g);
    if (!a && !t.slice(k, k + 40).some(p => p[3])) {
      st.inWay = null;
      return false;
    }
  } else if (F.join) {
    g = F.join;
    if (F.way) bend = sharp(F.way.line, F.i, F.dir, v * 1.2);
    if (world.time - F.since > 6) {
      st.inWay = null;
      return false;
    }
  } else if (F.way) {
    const W = F.way,
      L = W.line,
      d = i => (L[i][0] - u.x) ** 2 + (L[i][1] - u.y) ** 2;
    while (L[F.i + F.dir] && d(F.i + F.dir) <= d(F.i)) F.i += F.dir;
    let j = F.i + F.dir * Math.round(look / STEP),
      way = W,
      dir = F.dir;
    const well = dir > 0 ? W.wellEnd : W.wellStart,
      last = dir > 0 ? L.length - 1 : 0;
    if ((!t || F.of.dead) && W.wide && !F.leaves && (dir > 0 ? W.upEnd : W.upStart) && (F.i - last) * dir >= -EARLY) {
      // nobody to follow any more: up through the opening there
      const up = dir > 0 ? W.upEnd : W.upStart;
      Object.assign(F, { leaves: true, under: W, way: { line: up, w: W.w, h: W.h, from: 0, to: 0 }, dir: 1, i: 0 });
      g = up[Math.min(up.length - 1, Math.round(look / STEP))];
    }
    most = bendsAhead(L, F.i, dir, STEP, SLOWS, turning);
    const left = (last - F.i) * dir * STEP,
      next =
        well && left < SLOWS
          ? onward(land, W, dir, t ? t.slice(Math.max(0, nearest(t, u, 0, 400))).find(p => p[3] && p[3] !== W)?.[3] : null)
          : null;
    if (next?.turn > 0.1)
      most = Math.min(most, Math.sqrt(((turning * CORNER) / next.turn) ** 2 + 2 * BRAKE * Math.max(0, left)));
    if (well && (j - last) * dir >= 0) {
      // through the well, into the next
      const turn = next.turn;
      way = next.way;
      dir = next.dir;
      // (the corner between the two, as a bend)
      if (way !== W) bend = turn / CORNER;
      if (way !== W) {
        const over = (j - last) * F.dir;
        j = dir > 0 ? over : way.line.length - 1 - over;
        if ((F.i - last) * F.dir >= 0 || (L[last][0] - u.x) ** 2 + (L[last][1] - u.y) ** 2 < 30 * 30) {
          F.way = way;
          F.dir = dir;
          F.i = dir > 0 ? 0 : way.line.length - 1;
        }
      }
    }
    const M = way.line;
    if (!g) g = M[clamp(j, 0, M.length - 1)];
    // (on its way out, level to the end of the cover: not up at the edge over the mouth)
    const mouthAt = dir > 0 ? W.to : W.from;
    if (way === W && !W.wide && !well && !F.leaves && (F.i - mouthAt) * dir < 0 && (j - mouthAt) * dir > 0)
      g = [g[0], g[1], Math.min(g[2], L[mouthAt][2])];
    if (!a && way === W) [line, from, toward] = [L, F.i, dir];
    // how sharp the line gets on the way there and a little after, for the throttle
    bend = Math.max(bend, sharp(F.way.line, F.i, F.dir, v * 1.7), way !== W ? sharp(M, dir > 0 ? 0 : M.length - 1, dir, v) : 0);
    // out at the far end of its line: its own pilot has it back
    if (F.dir > 0 ? F.i >= L.length - 2 : F.i <= 1) {
      if (F.way === W && !well) {
        st.inWay = null;
        return false;
      }
    }
    if (!a && ++F.out > 260) st.inWay = null;
  } else {
    // to the mouth, along the way the other flew
    const i = t ? nearest(t, u, Math.max(0, F.at - t.gone - 2), 260) : -1;
    if (i < 0 || world.time - F.since > 9) {
      st.inWay = null;
      return false;
    }
    F.at = t.gone + i;
    const j = openTo(land, u, t, i, Math.min(t.length - 1, i + Math.round(look / LANE)));
    g = t[j];
    most = bendsAhead(t, i, 1, LANE, SLOWS, turning);
    [line, from] = [t, i];
    // (its line once in or before the mouth, not where the other brushed the wall)
    if (g[3] && !g[3].wide) g = onLine(g);
  }
  // (only close to a tunnel's mouth, and not down onto something that the other flew over)
  const ahead = line && line !== t ? ((toward > 0 ? F.way.from : F.way.to) - from) * toward * STEP : 0,
    near =
      !!line &&
      (line === t ? t.slice(from, from + 24).some(p => p[3] && !p[3].wide) : WB.includes('n') ? !F.way.wide && ahead > -3 * STEP && ahead < 24 * LANE : ahead < 24 * LANE);
  // (what it follows went over a rim or round a corner, and the way straight there leads through that: its own pilot has it
  // back. Not in a tunnel or at its mouth: that line is known to be clear, with less room than `open` asks for)
  F.tight = WB.includes('m') ? !!(a && !a.way.sky) || near || mouth || atMouth(F, u) : a ? !a.way.sky : near || mouth || atMouth(F, u);
  if (WB.includes('r') && !F.tight && !open(land, u, g, g[2])) {
    st.inWay = null;
    return false;
  }
  // each pilot's own unsteady hand
  const s = Math.sin(world.time * 1.7 + u.id * 2.4) * skill.waySway,
    z = Math.sin(world.time * 2.3 + u.id) * skill.waySway * 0.45,
    h = Math.atan2(g[1] - u.y, g[0] - u.x),
    off = Math.abs(turnOf(h - u.heading));
  order.gx = g[0] - Math.sin(h) * s;
  order.gy = g[1] + Math.cos(h) * s;
  let gz = g[2];
  if (near) {
    const low = downTo(u, line, from, toward, g);
    if (low < gz && open(land, u, g, low)) gz = low;
  }
  order.gz = gz + z;
  // as fast as it can still turn there
  const need = Math.max(bend, (2 * Math.sin(Math.min(1.5, off))) / Math.max(40, Math.hypot(g[0] - u.x, g[1] - u.y)));
  order.want = Math.max(60, Math.min(top, most, need > 1e-4 ? turning / need : top));
  // (behind the other, not into it or past it: its guns are in front)
  if (F.of && !F.of.dead && t) {
    const d = Math.hypot(F.of.x - u.x, F.of.y - u.y, (F.of.z || 0) - (u.z || 0));
    if (mouth) order.want = Math.min(order.want, Math.max(80, (F.of.speed || top) * 0.95));
    if (d < 420) order.want = Math.min(order.want, Math.max(60, (F.of.speed || top) * clamp(0.85 + (d - 130) / 400, 0.75, 1.4)));
  }
  order.turnFactor = 9; // (all its skill gives)
  order.loopAllowed = false;
  return true;
}
// Whether craft u, which has been in a tunnel, is still beside its line, and not over the roof of it.
function atMouth(F, u) {
  const q = F.in && F.way && !F.way.wide && F.way.line[F.i];
  return !!q && Math.hypot(q[0] - u.x, q[1] - u.y) < F.way.w && Math.abs(q[2] - (u.z || 0)) < F.way.h;
}
const wayTurn = (u, skill) => sfCraftFlight(u.type).yaw * Math.min(1, skill.turnSkill ?? 1);

// Craft `u` steers between the towers of a map of our own: the way nearest to where `order` ({ gx, gy, gz, want, ... }) has
// it go that is open for a while ahead, and up as well where it is too near one to turn in time.
const FAN = 0.2, // how far apart the ways it looks along are
  BESIDE = 30, // the room it wants to each side
  SWING = 0.3; // seconds between two looks round a turn
export function steerClear(world, u, top, order) {
  const land = world.sfLand,
    st = u.fstate,
    z = u.z || 0;
  if (!land?.things?.towers || !st || st.inWay) return;
  const v = Math.max(120, u.speed || 0),
    look = Math.max(340, v * 1.9);
  if (!land.things.towers.some(q => q.top > z - 40 && Math.abs(q.x - u.x) < q.wide + look && Math.abs(q.y - u.y) < q.wide + look)) return;
  const dx = order.gx - u.x,
    dy = order.gy - u.y,
    far = Math.hypot(dx, dy),
    to = far > 1 ? Math.atan2(dy, dx) : u.heading,
    rise = clamp((order.gz - z) / Math.max(far, 1), -0.5, 0.5),
    open = (a, l) => {
      const c = Math.cos(a),
        s = Math.sin(a);
      let least = 1;
      for (const b of [0, BESIDE, -BESIDE]) {
        const x = u.x - s * b,
          y = u.y + c * b,
          t = land.things.hit(x, y, z, x + c * l, y + s * l, z + rise * l);
        if (t >= 0 && t < least) least = t;
      }
      return least;
    };
  // (what it would swing into on its way round to there: how far it gets, of 1)
  const rate = Math.max(0.35, wayTurn(u, skillOf(world, u)) * 0.8);
  const swing = a => {
    let h = u.heading,
      x = u.x,
      y = u.y,
      zz = z;
    const left = turnOf(a - h),
      n = Math.ceil(Math.min(2.6, Math.abs(left) / rate) / SWING);
    for (let i = 0; i < n; i++) {
      h += (left / Math.abs(left)) * Math.min(Math.abs(left), rate * SWING);
      const c = Math.cos(h) * v * SWING,
        s = Math.sin(h) * v * SWING,
        side = (Math.sign(left) * BESIDE) / (v * SWING);
      if (
        land.things.hit(x, y, zz, x + c, y + s, zz + rise * v * SWING) >= 0 ||
        land.things.hit(x + c, y + s, zz, x + c - s * side, y + s + c * side, zz) >= 0
      )
        return i / n;
      x += c;
      y += s;
      zz += rise * v * SWING;
    }
    return 1;
  };
  const ahead = open(u.heading, look);
  let way = to,
    best = Infinity,
    most = 0;
  for (let k = 0; k <= 15; k++) {
    if (k * FAN > best) break;
    for (const side of k ? [1, -1] : [0]) {
      const a = to + side * k * FAN,
        t = open(a, k || far > look ? look : Math.max(60, far));
      // (the side it was going round by, if that is as good; and rather not back across its own way)
      let cost =
        k * FAN + 0.3 * Math.abs(turnOf(a - u.heading)) - (side && side === st.clearSide ? 0.3 : 0) + (t < 1 ? 3 + 4 * (1 - t) : 0);
      if (cost >= best) continue;
      const w = swing(a);
      if (w < 1) cost += 3 + 4 * (1 - w);
      if (cost >= best) continue;
      best = cost;
      way = a;
      most = Math.min(t, w);
      st.clearNext = side;
    }
  }
  st.clearSide = st.clearNext;
  if (way === to && ahead >= 1) return;
  order.gx = u.x + Math.cos(way) * look;
  order.gy = u.y + Math.sin(way) * look;
  order.gz = z + rise * look;
  order.loopAllowed = false;
  order.turnFactor = Math.max(order.turnFactor || 0, 1);
  if (ahead * look < v * 1.1 || most < 0.6) {
    order.gz = Math.max(order.gz, z + look * 0.5);
    order.want = Math.min(order.want, top * 0.75);
  }
}
