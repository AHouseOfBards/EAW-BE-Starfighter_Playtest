// What the weather puts on a cockpit's glass, one drop, flake or grain at a time (sfweatherview.js draws them): each lies
// in the pane it struck, at its real size, and sits, grows, joins others and runs along it, by the craft's own speed and
// turns and by which way is down. Drawing only: the battle knows nothing of it, and it takes none of the battle's random numbers.

// How each kind goes on the glass (meters, meters a second and seconds, as the cabins are built):
//   most   how many there are on the largest glass, stopped    few  the share of them left with the afterburner on
//   size   half the width of the smallest new one, and how much more the largest has    limit  the most one gets, stopped and at speed
//   grow   how fast one that sits grows    hold  the pull it takes to move one    weight  how fast a large one runs down
//   wind   how fast the air takes them at full speed, and how late it sets in    tail  how long a way each leaves behind (s)
//   blow   how fast the wind itself carries them over a slow craft's glass    stay  how long one lasts (seconds, for grains)
//   runs   how many pieces of the wet ways behind those that run there are at most
const KINDS = {
  rain: { most: 1150, few: 0.85, size: [0.001, 0.0034], limit: [0.0066, 0.0034], grow: 0.0009, hold: 0.075, weight: 0.24, wind: [1.35, 3], tail: 0.09, joins: true, runs: 1400 },
  snow: { most: 620, few: 0.6, size: [0.0016, 0.0034], limit: [0.006, 0.0038], grow: 0.0002, hold: 0.06, weight: 0.14, wind: [2.4, 2.2], tail: 0.03 },
  sand: { most: 1000, few: 0.8, size: [0.0008, 0.0009], limit: [0.0022, 0.0018], grow: 0, hold: 0, weight: 0.12, wind: [3, 1.15], tail: 0.018, blow: 0.75, stay: 0.7 }
};
// (Math.hypot is many times slower, and there are a thousand drops a frame)
const root = (x, y, z) => Math.sqrt(x * x + y * y + z * z);
const clamp = v => (v < 0 ? 0 : v > 1 ? 1 : v),
  mix = (a, b, k) => a + (b - a) * k;

// How far a craft's speed (units a second) is from drifting (0) to its afterburner (1): cruising is about a half.
export const paceOf = speed => (speed < 175 ? 0.5 * clamp((speed - 60) / 115) : 0.5 + 0.5 * clamp((speed - 175) / 155));

// Where a cockpit's panes are, by the way the pilot looks, a degree a cell: across from straight behind and up from straight
// down, as far as anything lands.
const ACROSS = 360,
  UP = 180,
  DEG = Math.PI / 180,
  SIDE = 75, // (nothing lands farther than this from ahead)
  SEAM = 5, // (degrees from a pane's edge to where the frame round it is no longer felt)
  BENT = Math.cos(28 * DEG); // (two panes that meet at more than this have a frame between them)
const SIN = Float64Array.from({ length: ACROSS }, (_, i) => Math.sin((i - 179.5) * DEG)),
  COS = Float64Array.from({ length: ACROSS }, (_, i) => Math.cos((i - 179.5) * DEG));
const cellOf = (x, y, z) => Math.min(UP - 1, Math.floor(Math.asin(y < -1 ? -1 : y > 1 ? 1 : y) / DEG + 90)) * ACROSS + Math.min(ACROSS - 1, Math.floor(Math.atan2(x, -z) / DEG + 180));

export class GlassDrops {
  constructor(kind) {
    const K = (this.kind = KINDS[kind]),
      n = (this.n = K.most),
      all = (this.all = n + (K.runs || 0));
    // As drawn, the drops and then the wet ways: where, and half how wide; the way it leaves behind, and a number of its own;
    // the pane it lies in (which way that faces, outward), and 0 for a drop or 2 and how dry it is (0 to 1) for a wet way.
    this.place = new Float32Array(all * 4);
    this.trail = new Float32Array(all * 4);
    this.lie = new Float32Array(all * 4);
    this.vel = new Float32Array(n * 3);
    this.from = new Float32Array(n * 3); // (where the last piece of its way ends)
    this.r = new Float32Array(n);
    this.own = Float32Array.from({ length: n }, (_, i) => (i * 0.618034 + 0.17) % 1);
    this.wait = new Float32Array(n); // until it is there, and
    this.age = new Float32Array(n); // since
    this.shed = new Float32Array(n);
    this.cell = new Int32Array(n);
    this.near = new Int32Array(n);
    this.heads = new Int32Array(180 * 90);
    this.spare = this.piece = this.turnOf = 0;
    this.time = 0;
    this.pace = 0;
    this.seed = 77;
    this.fresh = true;
    this.panes = null;
    this.on = new Float64Array(7); // (what `seat` found: where, the way the pane faces, how far off)
  }
  rnd() {
    let t = (this.seed = (this.seed + 0x6d2b79f5) >>> 0);
    t = Math.imul(t ^ (t >>> 15), 1 | t);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  // The point of the glass seen from the seat toward (x, y, z), into `on`; -1 where there is none, or its cell. With no
  // panes known the glass is an arm's length off, all round.
  seat(x, y, z) {
    const l = 1 / (root(x, y, z) || 1),
      on = this.on,
      P = this.panes;
    x *= l;
    y *= l;
    z *= l;
    if (!P) {
      on.set([x, y, z, x, y, z, 1]);
      return 0;
    }
    const i = cellOf(x, y, z);
    if (!P.far[i]) return -1;
    const a = P.lie[i * 4],
      b = P.lie[i * 4 + 1],
      c = P.lie[i * 4 + 2],
      k = a * x + b * y + c * z,
      // (beside a pane seen all but edge on, its plane runs away: as far as the pane itself is there)
      far = k > 0.04 ? Math.min(P.far[i] * 1.3, Math.max(P.far[i] * 0.77, P.lie[i * 4 + 3] / k)) : P.far[i];
    on[0] = x * far;
    on[1] = y * far;
    on[2] = z * far;
    on[3] = a;
    on[4] = b;
    on[5] = c;
    on[6] = far;
    return i;
  }
  // Drop `i` anew, somewhere on the glass ahead; when slow, more of them on the side the wind comes from.
  land(i, s, pace) {
    const K = this.kind;
    let at = null,
      most = -Infinity;
    for (let k = pace < 0.5 ? 3 : 2; k > 0; k--) {
      const c = 1 - this.rnd() * (1 - Math.cos(s.spread)),
        q = Math.sqrt(1 - c * c),
        a = this.rnd() * 6.2832,
        x = Math.cos(a) * q,
        y = Math.sin(a) * q;
      // (as many to a hand's breadth of far glass as of near glass)
      if (this.seat(x, y, -c) < 0) continue;
      const on = this.on,
        facing = Math.abs(on[3] * x + on[4] * y - on[5] * c),
        side = (pace < 0.5 ? -(x * s.wind[0] + y * s.wind[1]) : 0) + 0.7 * Math.min(1.6, (on[6] * on[6]) / Math.max(0.3, facing)) + 0.5 * this.rnd();
      if (side > most) (most = side), (at = [x, y, -c]);
    }
    // (at speed the air carries most of what would strike the middle past it)
    if (!at || (at[2] < -0.95 && this.rnd() < pace * 0.95)) return;
    this.put(i, ...at, (K.size[0] + K.size[1] * this.rnd() ** 2.5) * s.drops * (this.panes?.large || 1) * mix(1, 0.8, pace));
  }
  put(i, x, y, z, r) {
    if ((this.cell[i] = this.seat(x, y, z)) < 0) return;
    const on = this.on;
    this.place.set([on[0], on[1], on[2], 0], i * 4);
    this.lie.set([on[3], on[4], on[5], 0], i * 4);
    this.from.set([on[0], on[1], on[2]], i * 3);
    this.trail.fill(0, i * 4, i * 4 + 3);
    this.vel.fill(0, i * 3, i * 3 + 3);
    this.r[i] = r;
    this.age[i] = this.wait[i] = this.shed[i] = 0;
  }

  // One frame. s: speed (units a second), much (how hard it comes down, 0 to 1), up (the world's up as the pilot has it:
  // right, up, back), wind (which way it blows, likewise), turn (how fast the craft turns right and up), from (where on
  // the glass the air meets it), drops (how large they are beside their real size) and spread (how far from ahead the glass reaches).
  step(dt, s) {
    const K = this.kind,
      { place, trail, lie, vel, r, own, wait, age, from, on, n, panes } = this,
      big = s.drops * (panes?.large || 1);
    dt = Math.min(dt, 0.05);
    this.time += dt;
    // (glass takes a moment to clear, or to wet again)
    this.pace += (paceOf(s.speed) - this.pace) * Math.min(1, dt * 2.6);
    if (this.fresh) this.pace = paceOf(s.speed);
    const pace = this.pace,
      time = this.time,
      wind = K.wind[0] * pace ** K.wind[1],
      hold = K.hold * (1 - 0.8 * pace),
      full = K.limit[0] * big,
      limit = mix(K.limit[0], K.limit[1], Math.min(1, pace * 1.25)) * big,
      alive = Math.round(n * s.much * mix(1, K.few, pace) * (panes ? panes.much : 1)),
      turn = (this.turnOf = (this.turnOf + 1) & 3),
      [ux, uy, uz] = s.up,
      [ox, oy, oz] = s.from,
      edge = Math.cos(s.spread + 0.1),
      settle = Math.min(1, dt * 7);
    let still = 1;
    for (let i = 0; i < n; i++) {
      const p = i * 4,
        q = i * 3;
      if (!r[i]) {
        if (i >= alive || (!this.fresh && (wait[i] -= dt) > 0)) continue;
        this.land(i, s, pace);
        if (this.fresh && r[i]) r[i] = Math.min(limit, r[i] + K.grow * 6 * own[i] ** 5 * (1 - pace));
        continue;
      }
      age[i] += dt;
      // (one that sits is looked at every fourth frame)
      if (K.joins && !vel[q] && !vel[q + 1] && !vel[q + 2] && age[i] > 0.3 && i < alive) {
        if ((i & 3) !== turn) continue;
        still = 4;
      } else still = 1;
      let x = place[p],
        y = place[p + 1],
        z = place[p + 2];
      const nx = lie[p],
        ny = lie[p + 1],
        nz = lie[p + 2],
        far = root(x, y, z) || 1,
        dx = x / far,
        dy = y / far,
        dz = z / far,
        // which way the air goes over the glass here: outward from where it meets it, along the pane
        c = dx * ox + dy * oy + dz * oz;
      let ax = c * dx - ox,
        ay = c * dy - oy,
        az = c * dz - oz;
      const out = root(ax, ay, az) || 1;
      let k = ax * nx + ay * ny + az * nz;
      ax -= k * nx;
      ay -= k * ny;
      az -= k * nz;
      const al = root(ax, ay, az) || 1,
        up = ux * nx + uy * ny + uz * nz,
        rel = r[i] / full,
        // (large drops are heavy; small ones hold on, and stand less in the wind)
        fall = K.weight * Math.min(1.4, 2.4 * rel ** 3),
        w = wind * (0.7 + 0.6 * own[i]) * Math.min(1, 0.25 + out) * (K.joins ? mix(0.3 + 0.95 * Math.min(1, rel * 1.7), 0.8, pace * pace) : 1),
        wob = Math.sin(time * 2.3 + own[i] * 90 + y * 14) * 0.25 * (1 - pace);
      ax = (ax / al) * w - (ux - up * nx) * fall;
      ay = (ay / al) * w - (uy - up * ny) * fall;
      az = (az / al) * w - (uz - up * nz) * fall;
      if (K.blow) {
        const b = K.blow * (0.5 + 0.9 * own[i]) * (1 - pace),
          o = nx * s.wind[0] + ny * s.wind[1] + nz * s.wind[2];
        ax += (s.wind[0] - o * nx) * b;
        ay += (s.wind[1] - o * ny) * b;
        az += (s.wind[2] - o * nz) * b;
      }
      // (a turn throws them outward: what is on the glass goes on the way it went)
      const heavy = K.joins ? Math.min(1, 0.35 + rel) : 1,
        tx = -s.turn[0] * (0.04 + 0.2 * pace) * heavy,
        ty = -s.turn[1] * (0.04 + 0.2 * pace) * heavy,
        tn = tx * nx + ty * ny;
      ax += tx - tn * nx;
      ay += ty - tn * ny;
      az -= tn * nz;
      const pull = root(ax, ay, az) || 1e-6,
        grip = hold * (0.5 + own[i]) * (vel[q] || vel[q + 1] ? 0.6 : 1),
        // (slow, it runs in fits and starts)
        fits = K.joins ? clamp(fall / (w + 0.02)) : 0,
        go = (Math.max(0, pull - grip) / pull) * mix(1, 0.1 + 1.5 * Math.sin(time * (0.7 + own[i]) + own[i] * 50) ** 4, fits),
        side = wob * go;
      // (its place on the glass has two ways across it: the one it is pulled, and the one beside that)
      const bx = ny * az - nz * ay,
        by = nz * ax - nx * az,
        bz = nx * ay - ny * ax;
      vel[q] += (ax * go + bx * side - vel[q]) * settle;
      vel[q + 1] += (ay * go + by * side - vel[q + 1]) * settle;
      vel[q + 2] += (az * go + bz * side - vel[q + 2]) * settle;
      // Where the glass meets its frame the frame holds it up: it gathers there, and runs on along it.
      let rim = 0;
      if (panes) {
        const e = this.cell[i] * 3,
          near = panes.rim[e];
        if (near > 0.3) {
          const h = root(dx, dz, 0) || 1,
            ex = (panes.rim[e + 1] * -dz) / h - (panes.rim[e + 2] * dx * dy) / h,
            ey = panes.rim[e + 2] * h,
            ez = (panes.rim[e + 1] * dx) / h - (panes.rim[e + 2] * dz * dy) / h,
            en = ex * nx + ey * ny + ez * nz,
            into = vel[q] * (ex - en * nx) + vel[q + 1] * (ey - en * ny) + vel[q + 2] * (ez - en * nz);
          if (into > 0) {
            rim = Math.min(1, (near - 0.3) * 2.5) * (1 - 0.65 * pace);
            const b = into * rim * Math.min(1, dt * 30);
            vel[q] -= (ex - en * nx) * b;
            vel[q + 1] -= (ey - en * ny) * b;
            vel[q + 2] -= (ez - en * nz) * b;
          }
        }
      }
      x += vel[q] * dt;
      y += vel[q + 1] * dt;
      z += vel[q + 2] * dt;
      let v = root(vel[q], vel[q + 1], vel[q + 2]);
      if (v < 0.0015 && !go) v = vel[q] = vel[q + 1] = vel[q + 2] = 0;
      // (most stay small beads; a few in ten take in much of what lands round them)
      if (v < 0.4) r[i] += (1 - v * 2.5) * K.grow * (0.05 + 1.1 * own[i] ** 5 + 0.5 * rim) * s.much * big * dt * still;
      // (what the air tears off a large one, or it leaves behind it as it runs)
      if (r[i] > limit) r[i] += (limit - r[i]) * Math.min(1, dt * 2.5);
      if (K.runs) {
        const gone = root(x - from[q], y - from[q + 1], z - from[q + 2]);
        if (gone > Math.max(0.007, Math.min(0.1, v * mix(0.04, 0.08, pace)))) {
          // (a wet way, but for the least of them; with the afterburner on, behind seven in ten)
          if (v > 0.025 && rel > mix(0.35, 0.15, pace) && own[i] > 0.3 * pace * pace && gone < 0.16) this.way(i, x, y, z, r[i] * mix(0.5, 0.48, pace));
          from[q] = x;
          from[q + 1] = y;
          from[q + 2] = z;
          r[i] *= 1 - 0.006 * (1 - pace);
        }
        if (r[i] > 0.4 * full && v > 0.04 && (this.shed[i] += v * dt) > 0.045) {
          this.shed[i] = -0.06 * own[i] - 0.1 * pace;
          this.bead(x - vel[q] * 0.09, y - vel[q + 1] * 0.09, z - vel[q + 2] * 0.09, r[i] * (0.14 + 0.2 * this.rnd()), alive);
        }
      }
      // (one too many, or gone from the glass; a grain that is still is soon gone among the dust)
      if (i >= alive || (K.stay ? age[i] > K.stay * (1 + own[i]) : !K.joins && age[i] > 5 + 5 * own[i] && v < 0.03)) r[i] -= 0.004 * big * dt;
      if (-z / far < edge || r[i] < 0.0004 || (v ? (this.cell[i] = this.seat(x, y, z)) < 0 : false)) {
        r[i] = place[p + 3] = 0;
        wait[i] = this.rnd() * 0.3 * (1 - 0.75 * pace);
        continue;
      }
      // (a drop about to run trembles)
      const soon = v < 0.03 && rel > 0.3 ? clamp((pull / grip - 0.5) * 2) : 0;
      if (v) {
        place[p] = on[0];
        place[p + 1] = on[1];
        place[p + 2] = on[2];
        lie[p] = on[3];
        lie[p + 1] = on[4];
        lie[p + 2] = on[5];
      }
      place[p + 3] = r[i] * Math.min(1, 0.35 + age[i] * 9) * (1 + 0.05 * soon * Math.sin(time * 26 + own[i] * 40));
      const back = -Math.min(K.tail * (0.5 + 0.6 * own[i]) * Math.min(1, age[i] * 4), 0.3 / (v + 1e-6));
      trail[p] = vel[q] * back;
      trail[p + 1] = vel[q + 1] * back;
      trail[p + 2] = vel[q + 2] * back;
      trail[p + 3] = own[i];
    }
    if (K.runs) this.dry(dt, pace);
    if (K.joins && turn & 1) this.join();
    this.fresh = false;
  }

  // A piece of the wet way behind drop `i`, from (x, y, z) back to where the last one ends.
  way(i, x, y, z, r) {
    const { from, place, trail, lie, n } = this,
      j = n + (this.piece = (this.piece + 1) % this.kind.runs);
    place.set([x, y, z, r], j * 4);
    trail.set([from[i * 3] - x, from[i * 3 + 1] - y, from[i * 3 + 2] - z, this.rnd()], j * 4);
    lie.set([lie[i * 4], lie[i * 4 + 1], lie[i * 4 + 2], 2], j * 4);
  }
  // The wet ways dry: at speed at once, slow in a few seconds (each breaks up into beads as it goes).
  dry(dt, pace) {
    const { place, lie, n, all } = this,
      by = dt / mix(2.4, 0.42, Math.min(1, pace * 1.15) ** 0.6);
    for (let j = n; j < all; j++) if (place[j * 4 + 3] && (lie[j * 4 + 3] += by) >= 3) place[j * 4 + 3] = 0;
  }
  // A small bead left at a place, by a drop that is not there now.
  bead(x, y, z, r, alive) {
    for (let k = 0; k < 12; k++) {
      const i = (this.spare = (this.spare + 1) % this.n);
      if (this.r[i] || i >= alive) continue;
      return this.put(i, x, y, z, r);
    }
  }
  // A drop that runs takes in those it meets.
  join() {
    const { place, vel, r, n, near, heads } = this,
      at = i => Math.floor(place[i * 4 + 1] * 45 + 45) * 180 + Math.floor(place[i * 4] * 45 + 90);
    heads.fill(-1);
    for (let i = 0; i < n; i++) {
      const c = r[i] ? at(i) : -1;
      if (c < 0 || c >= heads.length) continue;
      near[i] = heads[c];
      heads[c] = i;
    }
    for (let i = 0; i < n; i++) {
      if (r[i] < 0.0018 || Math.abs(vel[i * 3]) + Math.abs(vel[i * 3 + 1]) + Math.abs(vel[i * 3 + 2]) < 0.03) continue;
      const c = at(i);
      for (let v = -180; v <= 180; v += 180)
        for (let u = -1; u < 2; u++)
          for (let j = heads[c + v + u] ?? -1; j >= 0; j = near[j]) {
            if (j === i || !r[j] || r[j] > r[i] || this.age[j] < 0.25) continue;
            const m = (r[i] + r[j]) * 0.9;
            if ((place[i * 4] - place[j * 4]) ** 2 + (place[i * 4 + 1] - place[j * 4 + 1]) ** 2 + (place[i * 4 + 2] - place[j * 4 + 2]) ** 2 > m * m) continue;
            r[i] = Math.cbrt(r[i] ** 3 + r[j] ** 3);
            r[j] = place[j * 4 + 3] = 0;
            this.wait[j] = this.rnd() * 0.6;
          }
    }
  }
}

// The panes of a cockpit, `at` and `index` their corners from the seat and their triangles. By cell: `far` how far off the
// nearest is (0: none), `lie` the way it faces (outward) and how far off its plane is, and `rim` how near its edge is (1: at
// it, 0: farther than SEAM degrees) and which way that lies (right and up). `much`: the share of the most drops it holds;
// `large`: how large they are beside their real size, so that they can still be made out on glass farther off than a canopy.
export function panesOf(at, index) {
  const far = new Float32Array(ACROSS * UP),
    lie = new Float32Array(ACROSS * UP * 4),
    rim = new Float32Array(ACROSS * UP * 3),
    P = [0, 1, 2].map(() => new Float64Array(3));
  for (let t = 0; t < index.length; t += 3) {
    let left = 1e9,
      right = -1e9,
      low = 1e9,
      high = -1e9;
    for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) P[j][k] = at[index[t + j] * 3 + k];
    const [A, B, C] = P;
    // (its edges bow, by the way they are seen: looked at in several places)
    for (let j = 0; j < 3; j++)
      for (let k = 0; k < 8; k++) {
        const p = P[j],
          q = P[(j + 1) % 3],
          x = p[0] + ((q[0] - p[0]) * k) / 8,
          y = p[1] + ((q[1] - p[1]) * k) / 8,
          z = p[2] + ((q[2] - p[2]) * k) / 8,
          a = Math.atan2(x, -z) / DEG,
          b = Math.atan2(y, Math.hypot(x, z)) / DEG;
        left = Math.min(left, a);
        right = Math.max(right, a);
        low = Math.min(low, b);
        high = Math.max(high, b);
      }
    // (one over the head or behind goes all the way round)
    const round = right - left > 180 || high > 70 || low < -70;
    if (round) (left = -180), (right = 180);
    if (high > 70) high = 90;
    if (low < -70) low = -90;
    const bx = B[0] - A[0],
      by = B[1] - A[1],
      bz = B[2] - A[2],
      cx = C[0] - A[0],
      cy = C[1] - A[1],
      cz = C[2] - A[2];
    for (let v = Math.max(90 - SIDE, Math.floor(low + 89)); v < Math.min(90 + SIDE, high + 92); v++)
      for (let u = Math.max(180 - SIDE, Math.floor(left + 179)); u < Math.min(180 + SIDE, right + 182); u++) {
        const x = SIN[u] * COS[v + 90],
          y = SIN[v + 90],
          z = -COS[u] * COS[v + 90],
          hx = y * cz - z * cy,
          hy = z * cx - x * cz,
          hz = x * cy - y * cx,
          det = bx * hx + by * hy + bz * hz;
        if (Math.abs(det) < 1e-9) continue;
        const s = -(A[0] * hx + A[1] * hy + A[2] * hz) / det,
          qx = A[2] * by - A[1] * bz,
          qy = A[0] * bz - A[2] * bx,
          qz = A[1] * bx - A[0] * by,
          w = (x * qx + y * qy + z * qz) / det,
          off = (cx * qx + cy * qy + cz * qz) / det,
          i = v * ACROSS + u;
        if (s < 0 || w < 0 || s + w > 1 || off < 0.02 || (far[i] && off >= far[i])) continue;
        const nx = by * cz - bz * cy,
          ny = bz * cx - bx * cz,
          nz = bx * cy - by * cx,
          k = (nx * x + ny * y + nz * z < 0 ? -1 : 1) / Math.hypot(nx, ny, nz);
        far[i] = off;
        lie[i * 4] = nx * k;
        lie[i * 4 + 1] = ny * k;
        lie[i * 4 + 2] = nz * k;
        lie[i * 4 + 3] = (nx * A[0] + ny * A[1] + nz * A[2]) * k;
      }
  }
  // (its edges: where the glass ends, or bends sharply)
  const ends = [],
    differ = (i, j) => !far[j] || lie[i * 4] * lie[j * 4] + lie[i * 4 + 1] * lie[j * 4 + 1] + lie[i * 4 + 2] * lie[j * 4 + 2] < BENT;
  for (let v = 90 - SIDE; v < 90 + SIDE; v++)
    for (let u = 180 - SIDE; u < 180 + SIDE; u++) {
      const i = v * ACROSS + u;
      if (far[i] && (differ(i, i + 1) || differ(i, i - 1) || differ(i, i + ACROSS) || differ(i, i - ACROSS))) ends.push(u, v);
    }
  for (let e = 0; e < ends.length; e += 2) {
    const wide = Math.max(0.3, COS[ends[e + 1] + 90]),
      reach = Math.ceil(SEAM / wide);
    for (let v = Math.max(0, ends[e + 1] - SEAM); v <= Math.min(UP - 1, ends[e + 1] + SEAM); v++)
      for (let u = Math.max(0, ends[e] - reach); u <= Math.min(ACROSS - 1, ends[e] + reach); u++) {
        const i = v * ACROSS + u,
          x = (ends[e] - u) * wide,
          y = ends[e + 1] - v,
          l = Math.hypot(x, y),
          near = 1 - l / SEAM;
        if (!far[i] || near <= rim[i * 3]) continue;
        rim[i * 3] = near;
        rim[i * 3 + 1] = x / (l || 1);
        rim[i * 3 + 2] = y / (l || 1);
      }
  }
  // (how much glass there is within reach, beside a wide window an arm's length off)
  let much = 0,
    off = 0,
    seen = 0;
  for (let v = 30; v < 150; v++)
    for (let u = 120; u < 240; u++) {
      const i = v * ACROSS + u;
      if (!far[i]) continue;
      off += far[i];
      seen++;
      const c = COS[v + 90],
        facing = Math.abs(lie[i * 4] * SIN[u] * c + lie[i * 4 + 1] * SIN[v + 90] - lie[i * 4 + 2] * COS[u] * c);
      much += (far[i] * far[i] * c * DEG * DEG) / Math.max(0.3, facing);
    }
  return { far, lie, rim, much: Math.max(0.45, Math.min(1, much / 1.6)), large: Math.min(1.7, Math.max(1, Math.sqrt(off / (seen || 1) / 0.5))) };
}
// `rim` as a picture for the shaders, SIDE degrees each way from ahead: how near, and which way.
export const RIM = 2 * SIDE;
export function rimPicture({ rim }) {
  const out = new Uint8Array(RIM * RIM * 4);
  for (let v = 0; v < RIM; v++)
    for (let u = 0; u < RIM; u++) {
      const i = ((v + 90 - SIDE) * ACROSS + u + 180 - SIDE) * 3;
      out.set([rim[i] * 255, 127.5 + rim[i + 1] * 127, 127.5 + rim[i + 2] * 127, 255], (v * RIM + u) * 4);
    }
  return out;
}
