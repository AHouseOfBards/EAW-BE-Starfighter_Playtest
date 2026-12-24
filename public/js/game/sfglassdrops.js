// What the weather puts on a cockpit's glass, one drop, flake or grain at a time (sfweatherview.js draws them): each sits,
// grows, joins others and runs, by the craft's own speed and turns and by which way is down. Drawing only: the battle
// knows nothing of it, and it takes none of the battle's random numbers.

// How each kind goes on the glass (angles from the pilot's eye, in radians, and seconds):
//   most   how many there are, stopped    few  the share of them left with the afterburner on
//   size   the smallest a new one is, and how much larger the largest    limit  the largest one gets, stopped and at speed
//   grow   how fast one that sits grows    hold  the pull it takes to move one    weight  how fast a large one runs down
//   wind   how fast the air takes them at full speed, and how late it sets in    tail  how long a way each leaves behind (s)
//   blow   how fast the wind itself carries them over a slow craft's glass    stay  how long one lasts (seconds, for grains)
const KINDS = {
  rain: { most: 560, few: 0.95, size: [0.0042, 0.0125], limit: [0.027, 0.0115], grow: 0.0017, hold: 0.08, weight: 0.3, wind: [2, 2.1], tail: 0.24, joins: true },
  snow: { most: 460, few: 0.6, size: [0.0055, 0.0105], limit: [0.018, 0.01], grow: 0.0003, hold: 0.07, weight: 0.16, wind: [2.4, 2.4], tail: 0.07 },
  sand: { most: 900, few: 0.8, size: [0.0011, 0.0016], limit: [0.004, 0.003], grow: 0, hold: 0, weight: 0.12, wind: [3, 1.15], tail: 0.022, blow: 0.75, stay: 0.7 }
};
const clamp = v => (v < 0 ? 0 : v > 1 ? 1 : v),
  mix = (a, b, k) => a + (b - a) * k;

// How far a craft's speed (units a second) is from drifting (0) to its afterburner (1): cruising is about a half.
export const paceOf = speed => (speed < 175 ? 0.5 * clamp((speed - 60) / 115) : 0.5 + 0.5 * clamp((speed - 175) / 235));

export class GlassDrops {
  constructor(kind) {
    const K = (this.kind = KINDS[kind]),
      n = (this.n = K.most);
    // (as drawn: where from the eye, and its half width; the way it leaves behind, and a number of its own)
    this.place = new Float32Array(n * 4);
    this.trail = new Float32Array(n * 4);
    this.vel = new Float32Array(n * 3);
    this.r = new Float32Array(n);
    this.own = Float32Array.from({ length: n }, (_, i) => (i * 0.618034 + 0.17) % 1);
    this.wait = new Float32Array(n); // until it is there, and
    this.age = new Float32Array(n); // since
    this.shed = new Float32Array(n);
    this.spare = this.turnOf = 0;
    this.time = 0;
    this.pace = 0;
    this.seed = 77;
    this.fresh = true;
  }
  rnd() {
    let t = (this.seed = (this.seed + 0x6d2b79f5) >>> 0);
    t = Math.imul(t ^ (t >>> 15), 1 | t);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  // Drop `i` anew, somewhere ahead within the glass's reach; when slow, more of them on the side the wind comes from.
  land(i, s, pace) {
    const K = this.kind;
    let at = null,
      most = -Infinity;
    for (let k = pace < 0.5 ? 2 : 1; k > 0; k--) {
      const c = 1 - this.rnd() * (1 - Math.cos(s.spread)),
        q = Math.sqrt(1 - c * c),
        a = this.rnd() * 6.2832,
        x = Math.cos(a) * q,
        y = Math.sin(a) * q,
        side = -(x * s.wind[0] + y * s.wind[1]);
      if (side > most) (most = side), (at = [x, y, -c]);
    }
    // (at speed the air carries most of what would strike the middle past it)
    if (at[2] < -0.95 && this.rnd() < pace * 0.9) return;
    this.put(i, ...at, (K.size[0] + K.size[1] * this.rnd() ** 2.6) * s.drops * mix(1, 0.6, pace));
  }
  put(i, x, y, z, r) {
    this.place.set([x, y, z, 0], i * 4);
    this.trail.fill(0, i * 4, i * 4 + 3);
    this.vel.fill(0, i * 3, i * 3 + 3);
    this.r[i] = r;
    this.age[i] = this.wait[i] = this.shed[i] = 0;
  }

  // One frame. s: speed (units a second), much (how hard it comes down, 0 to 1), up (the world's up as the pilot has it:
  // right, up, back), wind (which way it blows, likewise), turn (how fast the craft turns right and up), from (where on
  // the glass the air meets it), drops (how large they are) and spread (how far from ahead the glass reaches).
  step(dt, s) {
    const K = this.kind,
      { place, trail, vel, r, own, wait, age, n } = this,
      big = s.drops;
    dt = Math.min(dt, 0.05);
    this.time += dt;
    // (glass takes a moment to clear, or to wet again)
    this.pace += (paceOf(s.speed) - this.pace) * Math.min(1, dt * 2.6);
    if (this.fresh) this.pace = paceOf(s.speed);
    const pace = this.pace,
      time = this.time,
      wind = K.wind[0] * pace ** K.wind[1],
      hold = K.hold * (1 - 0.8 * pace),
      limit = mix(K.limit[0], K.limit[1], pace) * big,
      alive = Math.round(n * s.much * mix(1, K.few, pace)),
      [ux, uy, uz] = s.up,
      [ox, oy, oz] = s.from,
      edge = Math.cos(s.spread + 0.1),
      settle = Math.min(1, dt * 7);
    for (let i = 0; i < n; i++) {
      const p = i * 4,
        q = i * 3;
      if (!r[i]) {
        if (i >= alive || (!this.fresh && (wait[i] -= dt) > 0)) continue;
        this.land(i, s, pace);
        if (this.fresh) r[i] += K.grow * 9 * own[i] ** 4 * (1 - pace);
        continue;
      }
      age[i] += dt;
      let x = place[p],
        y = place[p + 1],
        z = place[p + 2];
      // which way the air goes over the glass here (outward from where it meets it), and which way is down along it
      const c = x * ox + y * oy + z * oz,
        up = x * ux + y * uy + z * uz;
      let ax = c * x - ox,
        ay = c * y - oy,
        az = c * z - oz;
      const al = Math.hypot(ax, ay, az) || 1,
        size = r[i] / (0.017 * big),
        // (large drops are heavy; small ones hold on)
        fall = K.weight * Math.min(1.5, size * size),
        w = wind * (0.7 + 0.6 * own[i]) * Math.min(1, 0.25 + al),
        wob = Math.sin(time * 2.3 + own[i] * 90 + y * 14) * 0.25 * (1 - pace);
      ax = (ax / al) * w - (ux - up * x) * fall;
      ay = (ay / al) * w - (uy - up * y) * fall;
      az = (az / al) * w - (uz - up * z) * fall;
      if (K.blow) {
        const b = K.blow * (0.5 + 0.9 * own[i]) * (1 - pace),
          o = x * s.wind[0] + y * s.wind[1] + z * s.wind[2];
        ax += (s.wind[0] - o * x) * b;
        ay += (s.wind[1] - o * y) * b;
        az += (s.wind[2] - o * z) * b;
      }
      // (a turn throws them outward: what is on the glass goes on the way it went)
      const tx = -s.turn[0] * (0.12 + 0.35 * pace),
        ty = -s.turn[1] * (0.12 + 0.35 * pace),
        tn = tx * x + ty * y;
      ax += tx - tn * x;
      ay += ty - tn * y;
      az -= tn * z;
      const pull = Math.hypot(ax, ay, az) || 1e-6,
        grip = hold * (0.5 + own[i]) * (vel[q] || vel[q + 1] ? 0.6 : 1),
        // (it runs in fits and starts)
        go = (Math.max(0, pull - grip) / pull) * (fall > w ? 0.55 + 0.75 * Math.sin(time * (1.1 + own[i]) + own[i] * 50) ** 2 : 1),
        side = wob * go;
      vel[q] += (ax * go - ay * side - vel[q]) * settle;
      vel[q + 1] += (ay * go + ax * side - vel[q + 1]) * settle;
      vel[q + 2] += (az * go - vel[q + 2]) * settle;
      x += vel[q] * dt;
      y += vel[q + 1] * dt;
      z += vel[q + 2] * dt;
      const l = 1 / Math.hypot(x, y, z);
      x *= l;
      y *= l;
      z *= l;
      const v = Math.hypot(vel[q], vel[q + 1], vel[q + 2]);
      // (most stay small beads; a few in ten take in much of what lands round them)
      if (v < 0.5) r[i] += (1 - v * 2) * K.grow * (0.12 + 3.2 * own[i] ** 4) * s.much * big * dt;
      // (what the air tears off a large one, or it leaves behind it as it runs)
      if (r[i] > limit) r[i] += (limit - r[i]) * Math.min(1, dt * 2.5);
      if (K.joins && pace < 0.75 && r[i] > 0.007 * big && v > 0.05 && (this.shed[i] += v * dt) > 0.05) {
        this.shed[i] = -0.05 * own[i];
        this.bead(x - vel[q] * 0.09, y - vel[q + 1] * 0.09, z - vel[q + 2] * 0.09, r[i] * (0.2 + 0.2 * this.rnd()), alive);
        r[i] *= 0.985;
      }
      // (one too many, or gone from the glass; a grain that is still is soon gone among the dust)
      if (i >= alive || (K.stay ? age[i] > K.stay * (1 + own[i]) : !K.joins && age[i] > 5 + 5 * own[i] && v < 0.03)) r[i] -= 0.006 * big * dt;
      if (-z < edge || r[i] < 0.0006) {
        r[i] = place[p + 3] = 0;
        wait[i] = this.rnd() * 0.3;
        continue;
      }
      // (a drop about to run trembles)
      const near = v < 0.05 ? clamp((pull / grip - 0.5) * 2) : 0;
      place[p] = x;
      place[p + 1] = y;
      place[p + 2] = z;
      place[p + 3] = r[i] * Math.min(1, 0.35 + age[i] * 9) * (1 + 0.05 * near * Math.sin(time * 26 + own[i] * 40));
      const back = -Math.min(K.tail * (0.5 + 0.6 * own[i]) * Math.min(1, age[i] * 4), 0.42 / (v + 1e-6));
      trail[p] = vel[q] * back;
      trail[p + 1] = vel[q + 1] * back;
      trail[p + 2] = vel[q + 2] * back;
      trail[p + 3] = own[i];
    }
    if (K.joins && pace < 0.75) this.join((this.turnOf = (this.turnOf + 1) % 4));
    this.fresh = false;
  }

  // A small bead left at a place, by a drop that is not there now.
  bead(x, y, z, r, alive) {
    for (let k = 0; k < 12; k++) {
      const i = (this.spare = (this.spare + 1) % this.n);
      if (this.r[i] || i >= alive) continue;
      const l = 1 / Math.hypot(x, y, z);
      return this.put(i, x * l, y * l, z * l, r);
    }
  }
  // A drop that runs takes in those it meets. (A quarter of them look each frame.)
  join(first) {
    const { place, vel, r, n } = this;
    for (let i = first; i < n; i += 4) {
      if (r[i] < 0.006 || Math.abs(vel[i * 3]) + Math.abs(vel[i * 3 + 1]) < 0.03) continue;
      for (let j = 0; j < n; j++) {
        const dx = place[i * 4] - place[j * 4];
        if (dx > 0.05 || dx < -0.05 || j === i || !r[j] || r[j] > r[i] || this.age[j] < 0.4) continue;
        const dy = place[i * 4 + 1] - place[j * 4 + 1],
          dz = place[i * 4 + 2] - place[j * 4 + 2],
          m = (r[i] + r[j]) * 0.85;
        if (dx * dx + dy * dy + dz * dz > m * m) continue;
        r[i] = Math.cbrt(r[i] ** 3 + r[j] ** 3);
        r[j] = place[j * 4 + 3] = 0;
        this.wait[j] = this.rnd() * 0.6;
      }
    }
  }
}

// Where a cockpit's panes are, by the way the pilot looks: how far off the nearest is, a degree a cell (0: none), across from
// straight behind and up from straight down, as far as drops land. `at` and `index` are the panes' corners from the eye, and their triangles.
const ACROSS = 360,
  UP = 180,
  DEG = Math.PI / 180,
  SIDE = 75; // (nothing lands farther than this from ahead)
const SIN = Float64Array.from({ length: ACROSS }, (_, i) => Math.sin((i - 179.5) * DEG)),
  COS = Float64Array.from({ length: ACROSS }, (_, i) => Math.cos((i - 179.5) * DEG));
// What is on a pane is drawn this much farther off along the line of sight. It looks the same, and a strut or a lamp that
// stands a little outside its own glass still hides what is behind it.
export const BEHIND = 1.3;
export function paneMap(at, index) {
  const map = new Float32Array(ACROSS * UP),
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
          far = (cx * qx + cy * qy + cz * qz) / det,
          i = v * ACROSS + u;
        if (s >= 0 && w >= 0 && s + w <= 1 && far > 0.02 && (!map[i] || far < map[i])) map[i] = far;
      }
  }
  return map;
}
// The drops `place` (each a way from the eye and a size) as they lie on the panes of `map`, into `out`: none where there is
// no pane. With no map they lie an arm's length off, all round.
export function onPane(place, map, out) {
  for (let p = 0; p < place.length; p += 4) {
    const x = place[p],
      y = place[p + 1],
      z = place[p + 2];
    let far = 1.33;
    if (map && place[p + 3]) {
      const u = Math.min(ACROSS - 1, Math.floor(Math.atan2(x, -z) / DEG + 180)),
        v = Math.min(UP - 1, Math.floor(Math.asin(y < -1 ? -1 : y > 1 ? 1 : y) / DEG + 90));
      far = map[v * ACROSS + u] * BEHIND;
    }
    out[p] = x * far;
    out[p + 1] = y * far;
    out[p + 2] = z * far;
    out[p + 3] = far ? place[p + 3] : 0;
  }
}
