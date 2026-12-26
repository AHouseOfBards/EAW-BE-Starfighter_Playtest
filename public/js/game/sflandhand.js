// Each pilot's own hand on the way in to a battle, down over a planet (sflandraid.js) or out of hyperspace (sfwingin.js), and
// in a formation: no two craft of a squadron keep quite the same place, arrive at the same moment or bank and climb in
// step. All of it goes by the battle's seed and the craft's number, so every page has the same, and no two are alike. None of it is random as it is asked for: it is a
// smooth curve of the time, and dies away once the craft is its pilot's.
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const roll = (seed, k) => {
  let h = Math.imul(seed ^ (k * 0x9e3779b1), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const hands = new WeakMap();

// How long craft `u` is taken to be: its place is off by parts of that.
export const lengthOf = u => clamp((u.visualRadius || u.radius || 12) * 2, 12, 26);

// What is craft `u`'s own on the way in `h` (null: the one it has flown), or null for one that has nothing of it: a person's
// own craft, which goes where they look.
export function handOf(u, h = null) {
  const had = hands.get(u);
  if (had && (!h || had.h === h)) return had.none ? null : had;
  if (!h) return null;
  const crew = u.squad?.fighters || [u],
    k = Math.max(0, crew.indexOf(u)),
    n = Math.max(1, crew.length - 1),
    seed = (u.world?.sfLand?.seed || 0) ^ Math.imul((crew[0]?.id || 0) + 1, 0x9e3779b1),
    own = seed ^ Math.imul(u.id + 7, 0x85ebca6b);
  if (!k && u.player?.human) {
    hands.set(u, { h, none: true });
    return null;
  }
  const r = i => roll(own, i),
    L = lengthOf(u),
    // the inner pair hangs back and the outer one goes on ahead and wide, so they never come nearer one another; and of
    // the two of a pair one is well off its place, and the other hardly, one high and one low
    pair = Math.ceil(k / 2),
    outer = pair % 2 ? -1 : 1,
    near = (k % 2 === 1) === (roll(seed, 1) < 0.5),
    side = k % 2 ? 1 : -1,
    // (a big squadron's are closer together)
    room = n > 4 ? 0.2 : 1,
    // one of them levels out late, sinks under its place and climbs back to it; another early, and settles from above
    // (the inner two never sink far: they would be at the pilot's own wing, as it is seen from behind)
    late = n > 2 ? 2 + Math.floor(roll(seed, 2) * (n - 2)) : Math.floor(roll(seed, 2) * n),
    turn = (((k - 1 - late) % n) + n) % n,
    dip = !k ? 0.1 : turn === 0 ? (k > 2 ? -0.6 : -0.25) : turn === 1 ? 0.55 : (r(3) < 0.5 && k > 2 ? -1 : 1) * (0.14 + 0.14 * r(4)),
    from = turn === 0 ? -1.5 + 0.3 * r(5) : turn === 1 ? -2.7 + 0.4 * r(5) : -2.4 + 1.6 * r(5),
    waves = [0, 1, 2].map(i => {
      const a = 6.283 / (4.2 + 2.2 * r(10 + i) + 0.35 * turn),
        b = 6.283 / (7.5 + 3.5 * r(20 + i));
      return [a, r(30 + i) * 6.283, b, r(40 + i) * 6.283];
    });
  const hand = {
    h,
    free: L * (0.4 + 0.6 * room),
    x: k ? room * outer * L * (near ? 0.08 + 0.14 * r(6) : 0.3 + 0.25 * r(6)) : 0,
    y: k ? room * side * L * (outer > 0 ? 0.3 + 0.35 * r(7) : near ? -0.12 - 0.1 * r(7) : 0.06 * r(7)) : 0,
    z: k ? L * ((near ? 1 : -1) * outer * (0.5 + room / 2) * (0.16 + 0.24 * r(8)) + (k < 3 ? 0.18 : 0)) : 0,
    dip: dip * L * (0.5 + room / 2),
    from,
    to: from + (turn === 0 ? 3.6 : 3 + r(9)),
    waves,
    // (the gusts in the cloud, each on its own time)
    rock: [2 + 0.9 * r(50), r(51) * 6.283, 1.1 + 0.5 * r(52), r(53) * 6.283, 0.09 + 0.05 * r(54)],
    // how long after the pilot it is out of the cloud (seconds)
    lag: 0.12 + 0.14 * turn + 0.08 * r(55),
    // when it is out of hyperspace, against its pilot (seconds): the first of them before, the others after
    exit: u.world?.sfLand || !k ? 0 : exitAt(turn, n, r(56)),
    // how much nearer its pilot's line it is in the tunnel, whose walls are close (sfwingin.js placeOf: its place)
    tuck: u.world?.sfLand || !k ? 0 : side * (10 + Math.min(pair, 3) * 26) * 0.34
  };
  hands.set(u, hand);
  return hand;
}

// (one that is out early is ahead of its pilot by then, and lets them come up)
function exitAt(turn, n, part) {
  const early = Math.floor(n / 2),
    late = n - early,
    t = turn < early ? -0.2 - (0.3 * turn) / Math.max(2, early) : 0.34 + Math.min(0.28, 0.6 / late) * (turn - early);
  return t + (part - 0.5) * 0.08;
}
export const exitOf = (u, h) => handOf(u, h)?.exit || 0;

const wave = ([a, p, b, q], t) => 0.65 * Math.sin(a * t + p) + 0.35 * Math.sin(b * t + q);
// How much of it there is `t` seconds after the craft is its pilot's (below 0: before).
const ease = v => v * v * (3 - 2 * v);
// (with no start or stop to its push either: it banks for that)
const slowly = v => v * v * v * (10 - 15 * v + 6 * v * v);
export const HAND_GONE = 9;
const much = t => 1 - ease(clamp((t - 3) / (HAND_GONE - 3), 0, 1));

function place(H, t, out) {
  const m = much(t),
    s = clamp((t - H.from) / (H.to - H.from), 0, 1),
    b = Math.sin(Math.PI * s) ** 2;
  out.x = m * (H.x + H.free * 0.12 * wave(H.waves[0], t));
  if (H.exit < 0) out.x += H.free * 2.2 * ease(clamp((t + 0.3) / 0.7, 0, 1)) * (1 - ease(clamp((t - 0.4) / 3, 0, 1)));
  out.y = m * (H.y + H.free * 0.15 * wave(H.waves[1], t));
  out.z = m * (H.z + H.dip * b + H.free * 0.12 * wave(H.waves[2], t));
  if (H.tuck) out.y -= H.tuck * (1 - slowly(clamp(t / 4, 0, 1)));
  return out;
}
const _a = {},
  _b = {};
// Where hand `H` has its craft at `t`: `x` further on, `y` further left and `z` higher than its place (units), its speed
// there (`vx`, `vy`, `vz`), and how it is banked (`roll`, to the left above 0), for that sideways way and for the gusts.
export function handAt(H, t, out = {}) {
  const d = 0.1;
  place(H, t - d, _a);
  place(H, t + d, _b);
  place(H, t, out);
  out.vx = (_b.x - _a.x) / (2 * d);
  out.vy = (_b.y - _a.y) / (2 * d);
  out.vz = (_b.z - _a.z) / (2 * d);
  const push = (_a.y + _b.y - 2 * out.y) / (d * d),
    [a, p, b, q, amp] = H.rock,
    gust = 0.45 + 0.55 * (1 - ease(clamp((t + 2) / 2.4, 0, 1)));
  out.roll = clamp(push * 0.02, -0.16, 0.16) + much(t) * amp * gust * (0.6 * Math.sin(a * t + p) + 0.4 * Math.sin(b * t + q));
  return out;
}

// The pilot's own craft is rocked by the last of the cloud too, as it is drawn from behind (sfchase.js): how far it is
// banked `left` seconds before it is theirs. Nothing of it is left by then, and their aim has none of it.
export function ownGust(u, left) {
  const t = clamp(left / 2.8, 0, 1);
  return 0.09 * ease(clamp(t * 1.6, 0, 1)) * Math.sin(left * 2.3 + (u.id % 7));
}

const _hand = {};
// How far craft `u` still is from its place beside its pilot, after flying in with them, or null. Its flight takes a while
// to follow, so it is asked for where that is a little later (`ahead`, seconds).
export function handLeft(u, ahead = 0) {
  const t = u.hyper ? (u.hyper.f - 150) / 30 : (u.world?.time ?? 0) - (u.hyperEnd ?? -1e9);
  if (t > HAND_GONE) return null;
  const H = handOf(u);
  return H && handAt(H, t + ahead, _hand);
}

// Writes where `u` is beside its pilot's craft `lead` into `B`: its place there, without what its own hand has it off that.
export function placeBeside(B, u, lead) {
  const c = Math.cos(lead.heading),
    s = Math.sin(lead.heading),
    dx = u.x - lead.x,
    dy = u.y - lead.y,
    own = handLeft(u);
  B.x = dx * c + dy * s - (own?.x || 0);
  B.y = dy * c - dx * s - (own?.y || 0);
  B.z = (u.z || 0) - (lead.z || 0) - (own?.z || 0);
}

const turnTo = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;
// Puts `u` the share `k` of the way to its place `B` beside `lead`, with its own hand in it, where `lead` will be `ahead`
// seconds from now (`on`: how much further on that is, units).
export function holdBeside(B, u, lead, k, ahead = 0, on = (lead.speed || 0) * ahead) {
  const own = handLeft(u, ahead),
    c = Math.cos(lead.heading),
    s = Math.sin(lead.heading),
    cp = Math.cos(lead.pitch || 0),
    sp = Math.sin(lead.pitch || 0),
    far = B.x + on + (own?.x || 0),
    side = B.y + (own?.y || 0),
    up = B.z + (own?.z || 0),
    along = far * cp - up * sp,
    v = Math.max(60, lead.speed || 0);
  u.x += (lead.x + c * along - s * side - u.x) * k;
  u.y += (lead.y + s * along + c * side - u.y) * k;
  u.z += ((lead.z || 0) + far * sp + up * cp - u.z) * k;
  u.speed += ((lead.speed || 0) + (own?.vx || 0) - u.speed) * k;
  u.heading = turnTo(u.heading, lead.heading + Math.atan2(own?.vy || 0, v), k);
  u.pitch = turnTo(u.pitch || 0, (lead.pitch || 0) + Math.atan2(own?.vz || 0, v), k);
  u.roll = turnTo(u.roll || 0, (lead.roll || 0) * 0.45 + (own?.roll || 0), k);
}

// Keeping formation, a wingman is never quite still: craft `u` drifts a little about its place, slowly, on its own time.
// `gap` is how far apart the formation has its craft (units): it goes by a small part of that, so the shape stays. Written
// into `out`: `x`, `y` and `z` as above (units), and `roll`.
const drifts = new WeakMap();
export function driftAt(u, t, gap, out = {}) {
  let D = drifts.get(u);
  if (!D) {
    const own = Math.imul(u.id + 11, 0x85ebca6b),
      r = i => roll(own, i),
      slow = i => [6.283 / (5 + 3.5 * r(i)), 6.283 * r(i + 1), 6.283 / (9 + 6 * r(i + 2)), 6.283 * r(i + 3)];
    D = { x: slow(1), y: slow(5), z: slow(9), roll: slow(13), at: [r(17) - 0.5, r(18) - 0.5, r(19) - 0.5] };
    drifts.set(u, D);
  }
  const far = Math.min(11, gap * 0.1);
  out.x = far * (0.8 * wave(D.x, t) + 0.6 * D.at[0]);
  out.y = far * (0.8 * wave(D.y, t) + 0.6 * D.at[1]);
  out.z = far * (wave(D.z, t) + 0.6 * D.at[2]);
  out.roll = 0.1 * wave(D.roll, t);
  return out;
}
