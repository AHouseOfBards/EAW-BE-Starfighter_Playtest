// What the Hero abilities of the Starfighter modes look and sound like (sfheroabilities.js decides what they do). Every
// page draws them itself, from what is written on each Hero (`sfHeroOn`), so they are the same on the host's page, on a
// joined one and for one that comes in halfway. They are drawn with sfherolight.js (bands of light, shields, light on the
// craft's own hull, shock fronts and flares) and the renderer's batches of smoke and glows (sffx.js), all the same in WebGL
// and WebGPU, and sounded by sfherosound.js: no pictures, models or sounds of ours.
//
// Each kind has its own colour and its own shape, so what went off can be told at a glance:
//   Plot Armor molten gold over the hull with streaks of it wheeling round, and a ripple where a shot glances off · Rapid Fire barrels heated red to white ·
//   SLAM a shock front and long blue-white exhausts · Stealth a front that runs down the hull and wipes it away · Seismic
//   Charge light drawn in, then a sheet of blue light as thin as a blade that cuts the rocks · jamming torn waves of grey-green static (violet from a Covenant craft)
//   · flares white fires on trails of smoke · Corrupt Systems green faults that creep over the target, fed by a stream of data
//   · Lucky Shot light gathered at the tube, and a torpedo on a double helix · Tractor Beam a blue cone that flows back to
//   the Hero · Concentrate Fire an orange mark closing on the target · Evasive Maneuvers blue jets and vapour off the
//   wingtips · Boost Shield Power a blue shield that fills from the nose back (Overshield a green one of hexagons) ·
//   Cluster Missiles a fan of smoke (blue exhausts for Medusa) · Buzz Droids black balls with a red eye that cut · Particle
//   Cloud a violet storm cloud
import { CELL } from './sffxcells.js';
import { HeroLight, heroLamp, stonesOf, BAND, BALL, SKIN, FRONT } from './sfherolight.js';
import { enginePlaces } from './sfhyperstreaks.js';
import { heroSound, heroBlast, heroBlastReady, heroEngine, heroHush, heroWarm } from './sfherosound.js';
import { SF_HERO_RULES, heroNow, tubes } from './sfheroabilities.js';
import { cos, exp, len, sin } from './sfquickmath.js';
import { SF_PREFS } from './sfprefs.js';

const TAU = Math.PI * 2,
  FAR = 6000; // nothing of a craft's own is drawn past this
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)),
  ease = k => 1 - (1 - clamp(k)) ** 3,
  mix = (a, b, k) => a + (b - a) * k;
// A steady number from 0 to 1 for a whole number or two.
const n1 = (i, j = 0) => {
  let h = (Math.imul(i, 374761393) + Math.imul(j, 668265263) + 1013904223) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = Math.imul(h ^ (h >>> 16), 1597334677);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
};

// The frame being drawn: the batches, the eye, the time.
const G = { way: { x: 0, y: 0, z: 0 }, light: null, smoke: null, glow: null, eye: null, now: 0, r: null, world: null };
const off2 = (a, b) => len(a.x - b.x, a.y - b.y, a.z - b.z) || 1;
const off = p => len(G.eye.x - p.x, G.eye.y - p.y, G.eye.z - p.z);
// How much of a band through `P` to draw at each point: none where, seen nearly from its end, it would turn within less than
// its own width and lie folded over itself in hard-edged triangles.
function unfolded(P, wide) {
  const n = P.length,
    S = P.map((p, i) => {
      const a = P[Math.max(0, i - 1)],
        b = P[Math.min(n - 1, i + 1)],
        [x, y, z] = [b.x - a.x, b.y - a.y, b.z - a.z],
        [u, v, w] = [p.x - G.eye.x, p.y - G.eye.y, p.z - G.eye.z],
        c = [y * w - z * v, z * u - x * w, x * v - y * u],
        l = len(...c) || 1;
      return c.map(q => q / l);
    }),
    flat = P.slice(1).map((q, i) => {
      const p = P[i],
        d = off(p) || 1,
        [x, y, z] = [q.x - p.x, q.y - p.y, q.z - p.z],
        along = (x * (p.x - G.eye.x) + y * (p.y - G.eye.y) + z * (p.z - G.eye.z)) / d,
        seen = Math.sqrt(Math.max(0, x * x + y * y + z * z - along * along)),
        turn = len(S[i + 1][0] - S[i][0], S[i + 1][1] - S[i][1], S[i + 1][2] - S[i][2]);
      return clamp(1.6 - (2 * turn * Math.max(wide(i / (n - 1)), wide((i + 1) / (n - 1)))) / (seen || 1e-3));
    }),
    at = i => Math.min(flat[Math.max(0, i - 1)], flat[Math.min(n - 2, i)]);
  // (and it fades towards such a place over a few points)
  return P.map((_, i) => at(i) * (0.4 * at(i) + 0.3 * at(Math.max(0, i - 1)) + 0.3 * at(Math.min(n - 1, i + 1))));
}
// Whether any of what is within `r` of p is before the eye.
const ahead = (p, r) => (p.x - G.eye.x) * G.way.x + (p.y - G.eye.y) * G.way.y + (p.z - G.eye.z) * G.way.z > -r;
// (nothing bright right in the pilot's face: it fades out within `near` of the eye)
const clear = (p, near = 14) => clamp((off(p) - near * 0.35) / near);

// A craft as it is drawn: where it is, which way it faces (`f` ahead, `l` to its left, `u` up), how large it is (`r`; `L`, `W`
// and `H` half its length, width and height), and whether this page's pilot flies it (`mine`) and sits in it (`inside`).
function body(u) {
  const V = u.view || u,
    c = cos(V.heading || 0),
    s = sin(V.heading || 0),
    pi = V.pitch || 0,
    cp = cos(pi),
    sp = sin(pi),
    cr = cos(V.roll || 0),
    sr = sin(V.roll || 0);
  // (as render.js places a craft's engine effects: x ahead, y to its left, z up)
  const turn = (x, y, z) => {
      const ly = y * cr + z * sr,
        rz = z * cr - y * sr,
        lx = x * cp - rz * sp;
      return { x: c * lx - s * ly, y: s * lx + c * ly, z: x * sp + rz * cp };
    },
    at = (x, y, z) => {
      const d = turn(x, y, z);
      return { x: u.x + d.x, y: u.y + d.y, z: (u.z || 0) + d.z };
    };
  const r = clamp(u.visualRadius || u.hitRadius || 8, 5, 40),
    B = u.model?.box,
    k = u.scale || 1,
    mine = u.id === G.world.possessedEntityId;
  return {
    u,
    x: u.x,
    y: u.y,
    z: u.z || 0,
    at,
    turn,
    f: turn(1, 0, 0),
    l: turn(0, 1, 0),
    u1: turn(0, 0, 1),
    r,
    L: B ? Math.max(-B.min.y, B.max.y) * k : r,
    W: B ? Math.max(-B.min.x, B.max.x) * k : r * 0.8,
    H: B ? Math.max(-B.min.z, B.max.z) * k : r * 0.35,
    // (the middle of its hull, which not every model has at its own zero, and half its size each way)
    mid: B ? at((-(B.min.y + B.max.y) / 2) * k, ((B.min.x + B.max.x) / 2) * k, ((B.min.z + B.max.z) / 2) * k) : at(0, 0, 0),
    box: B ? [(B.max.y - B.min.y) * 0.5 * k, (B.max.x - B.min.x) * 0.5 * k, (B.max.z - B.min.z) * 0.5 * k] : [r, r * 0.8, r * 0.35],
    half: B ? Math.max(B.max.x - B.min.x, B.max.y - B.min.y) * 0.5 * k : r,
    mine,
    inside: mine && !!G.r.chase?.inCockpit
  };
}

// What is fixed of puff `j` about point `i` of a Particle Cloud (worked out once, not each frame).
const PUFFS = [];
const puffOf = (i, j) => (PUFFS[i * 20 + j] ||= { w: way(i * 13 + j, 6), turn: 0.16 * (0.5 + n1(j, i)) * (j % 2 ? 1 : -1), back: n1(j, i + 20) ** 1.7 * 1.1 - 0.25, edge: n1(j, i + 17), top: n1(j, i + 9), size: n1(i, j + 4), roll: n1(i, j) * TAU });

// The shapes everything here is made of.
function glow(p, size, c, a) {
  if (a > 0.003) G.glow.add(p.x, p.y, p.z, size, c[0], c[1], c[2], a * clear(p, size * 0.8));
}
// A flare of light at p: a hot heart with a soft glow round it, never smaller than a few pixels. `bar` is how much it
// streaks to the sides, as a lens does.
function flare(p, size, c, a, bar = 0.3) {
  const far = off(p);
  G.light.front(p, Math.max(size, far * 0.005), null, c, a * SF_PREFS.flash * clear(p, size * 0.7), FRONT.flare, G.now, bar, n1(Math.round(size * 7)));
}
const spark = (p, d, half, w, c, a) => G.light.spark(p, d, half, w, c, a * clear(p, Math.max(5, half * 1.5)));
const way = (i, j = 0) => {
  const a = n1(i, j) * TAU,
    z = n1(i, j + 50) * 2 - 1,
    w = Math.sqrt(1 - z * z);
  return { x: cos(a) * w, y: sin(a) * w, z };
};
const along = (p, d, k) => ({ x: p.x + d.x * k, y: p.y + d.y * k, z: p.z + d.z * k });
const unit = (x, y, z) => {
  const l = len(x, y, z) || 1;
  return { x: x / l, y: y / l, z: z / l };
};
const puff = (p, size, c, a, i, solid = 0.92) => G.smoke.add(p.x, p.y, p.z, size, c[0], c[1], c[2], a * clear(p, size * 1.3), CELL.smoke + (i & 3), n1(i) * TAU, 1, solid);
// An electric arc from a to b, thrown about by as much as `far` units, with a branch now and then.
function arc(a, b, seed, w, c, alpha, far, n = 9) {
  if (!(alpha > 0.01)) return;
  const P = [];
  for (let i = 0; i <= n; i++) {
    const k = i / n,
      e = sin(k * Math.PI) ** 0.6 * far,
      d = way(seed, i),
      g = way(seed + 5, i >> 2);
    P.push({ x: mix(a.x, b.x, k) + (d.x * 0.45 + g.x * 0.55) * e, y: mix(a.y, b.y, k) + (d.y * 0.45 + g.y * 0.55) * e, z: mix(a.z, b.z, k) + (d.z * 0.45 + g.z * 0.55) * e });
  }
  G.light.band(P, k => w * (1 - 0.5 * k), k => alpha * Math.min(1, (1 - k) * 4) * Math.min(1, k * 5 + 0.3), c, BAND.arc, G.now);
  if (n > 5 && n1(seed, 77) > 0.4) {
    const p = P[2 + Math.floor(n1(seed, 78) * (n - 4))],
      d = way(seed, 79);
    arc(p, along(p, d, far * 1.6), seed + 31, w * 0.6, c, alpha * 0.6, far * 0.4, 4);
  }
}
// An arc that hugs the hull of craft b.
function hullArc(b, seed, w, c, alpha, out = 0.9) {
  if (b.inside) return; // (from in there it would be a bent ribbon across the view)
  // (it lies on the hull itself, whatever its shape: over a box round a craft of long wings most of it would hang in the air)
  const P = G.light.arcOn(b.u, seed);
  if (!P) return;
  // (never twice the same)
  for (let i = 1; i < P.length; i++) {
    const d = way(seed + 7, i),
      e = b.r * 0.035 * out;
    P[i].x += d.x * e;
    P[i].y += d.y * e;
    P[i].z += d.z * e;
  }
  G.light.band(P, k => w * own(b, 1, 0.6) * (1 - 0.6 * k), k => own(b, 1, 0.7) * alpha * Math.min(1, k * 5, (1 - k) * 5) * clear(P[0], b.r * 0.4), c, BAND.arc, G.now);
}
// A shield about a craft, `size` times as large as its hull.
function shell(b, size, c, a, mode, t, rise = 1, fade = 0, hit = undefined) {
  const [l, w, h] = b.box,
    most = Math.max(l, w) * 0.5,
    X = Math.max(l, most) * 1.18 * size,
    Y = Math.max(w, most) * 1.18 * size,
    Z = Math.max(h * 1.3, most) * size,
    k = (v, l) => ({ x: v.x * l, y: v.y * l, z: v.z * l });
  G.light.ball(b.mid, k(b.f, X), k(b.l, Y), k(b.u1, Z), c, a, mode, t, rise, fade, hit);
  return [X, Y, Z];
}
// A field close round the hull of `u`, in two thinning layers of its own shape: `kind` is SKIN.field's (sfherolight.js),
// `puff` how much further off it stands than 1. From the cockpit it is a soft ball far enough out to see past.
const FIELD = { shield: 0, hex: 1, run: 2, static: 3, bow: 4 },
  AS_BALL = [BALL.shield, BALL.hex, BALL.swirl, BALL.static, BALL.bow];
function field(u, b, c, a, kind, t, rise = 1, fade = 0, puff = 1, edges = 0, layers = 2, stern = -9) {
  if (b.inside || !G.light.field(u, c, a, kind, t, (puff - 1) * 0.2 * b.r, rise, fade, edges, stern)) return void shell(b, 1.2, c, a * (b.inside ? 2.4 : 0.8), AS_BALL[kind], t, rise, fade);
  // (from further off the two are one)
  if (layers > 1 && off(b) < 110) G.light.field(u, c, a * 0.45, kind, t + 7, ((puff - 1) * 0.2 + 0.09) * b.r, rise, fade, edges, stern);
}
// How much of an effect's first burst of light is left on the hull `t` seconds in: after half a second its markings are clear again.
const burst = t => clamp(1.6 - t * 2.6);
const round = (p, r, c, a, mode, t, rise = 1, fade = 0, hit = undefined) => G.light.ball(p, { x: r, y: 0, z: 0 }, { x: 0, y: r, z: 0 }, { x: 0, y: 0, z: r }, c, a, mode, t, rise, fade, hit);
// The light of an effect on this page's own craft is kept low (`less`): its pilot has to see past it. On anyone else's it is little
// more from close by, where all of it would hide the craft, and grows toward `full` with distance, to be known from far off.
const own = (b, full, less) => (b.mine ? less : mix(less, full, (b.apart ??= 0.15 + 0.5 * clamp((off(b) - 100) / 450))));

// Every shot that comes to a craft with a shield up glances off it: a ripple there, sparks thrown off, and its light on the
// hull. `hex`: the ripple shows hexagons.
function glances(s, b, size, c, sound, hex = 0) {
  for (const p of G.world.projectiles) {
    if (p.dead || p.team === s.u.player.team || s.hits.has(p.id)) continue;
    if (len(p.x - b.x, p.y - b.y, p.z - b.z) > b.r * 1.5 + len(p.vx, p.vy, p.vz) / 30) continue;
    // (kept as the way it came from, by the craft's own axes, so that it goes with the craft)
    const d = unit(p.x - b.x, p.y - b.y, p.z - b.z),
      on = v => d.x * v.x + d.y * v.y + d.z * v.z;
    s.hits.set(p.id, { h: [on(b.f), on(b.l), on(b.u1)], t: G.now });
    if (sound && G.now - (s.pinged || 0) > 0.09) {
      s.pinged = G.now;
      say(s, sound, 0.8);
    }
  }
  // (many at once share the light of a few: under heavy fire its pilot must still see out)
  let live = 0;
  for (const h of s.hits.values()) if (G.now - h.t < 0.55) live++;
  const share = Math.min(1, own(b, 2.5, 1.3) / Math.max(1, live));
  for (const [id, h] of s.hits) {
    const q = (G.now - h.t) / 0.55;
    if (q > 1) {
      if (q > 4) s.hits.delete(id);
      continue;
    }
    const [X, Y, Z] = shell(b, size, c, own(b, 1.5, 0.42) * share, BALL.splash, G.now, hex, 0, [...h.h, q]),
      o = b.turn(h.h[0] * X, h.h[1] * Y, h.h[2] * Z),
      at = { x: b.mid.x + o.x, y: b.mid.y + o.y, z: b.mid.z + o.z },
      d = b.turn(...h.h);
    if (q < 0.3) flare(at, b.r * own(b, 0.9, 0.6), c, own(b, 0.9, 0.12) * share * (1 - q / 0.3), 0.6);
    heroLamp(at, b.r * 5, c, own(b, 1.6, 0.1) * share * (1 - q) ** 2);
    for (let i = 0; i < 7; i++) {
      const w = way(id, i),
        v = unit(d.x * 0.7 + w.x, d.y * 0.7 + w.y, d.z * 0.7 + w.z);
      spark(along(at, v, b.r * (0.3 + 2 * n1(id, i + 20)) * ease(q)), v, b.r * 0.22 * (1 - q), 0.09, c, 1.3 * (1 - q));
    }
  }
}
// What its own pilot sees of an effect that takes hold of the craft about them: a ring of light that runs in from ahead and
// past the canopy, wide of the crosshair all the way.
function pass(b, t, c, a = 0.5) {
  const q = t / 0.55;
  if (!b.inside || q <= 0 || q >= 1) return;
  G.light.front(b.at(b.r * mix(9, 0.8, ease(q)), 0, 0), b.r * 2.4, b.f, c, a * sin(q * Math.PI), FRONT.shock, t, 0.22);
}
// The way a shot came, as a band with its newest point last: [points, how old each is from 0 (new) to 1, how much of it is
// left there]. The craft `b` that fired it flies on after it: what hung in its way is gone once it has been there, or the
// band would run out through its hull and on behind it.
function trail(q, secs, b) {
  for (const p of q.pts) {
    if (p.gone === 1) continue;
    const x = p.x - b.x,
      y = p.y - b.y,
      z = p.z - b.z,
      ahead = x * b.f.x + y * b.f.y + z * b.f.z;
    if (ahead < b.L * 0.6 && Math.max(0, x * x + y * y + z * z - ahead * ahead) < (b.r * 1.7) ** 2) p.gone = Math.max(p.gone || 0, clamp((b.L * 0.6 - ahead) / (b.r * 0.7)));
  }
  const P = q.end === undefined ? [...q.pts, { ...q.at, t: G.now }] : q.pts,
    at = k => P[Math.round(k * (P.length - 1))];
  return [P, k => clamp((G.now - at(k).t) / secs), k => 1 - (at(k).gone || 0)];
}

// Sounds: the pilot's own in their ears, anyone else's from where it is.
const say = (s, name, loud = 1) => heroSound(G.world.audio, name, s.u.id === G.world.possessedEntityId ? null : s.u, loud);
const turned = (s, name) => {
  say(s, name);
  heroEngine(G.world.audio, s.u, s.u.id === G.world.possessedEntityId ? null : s.u, name === 'show');
};
// The game's own sound for an ability. The battle runs where nothing is heard, so each page plays it (sfheroabilities.js
// sfOwn). A click of the game's controls is only for the pilot who pressed the key.
function sayOwn(u, name, at = u) {
  if (!name || (/^GUI_/i.test(name) && u.id !== G.world.possessedEntityId)) return;
  G.world.audio.playAt?.(u.player, name, at.x, at.y, at, at.z || 0);
}
const seen = u => !u.dead && G.world.viewerSees(u);

// The path of each of a Hero's shots since they left it, for what they trail: { p, at: where it is or was last, end: when
// it ended, pts: [{ x, y, z, t }] }. (a shot that ended is off the battle's list, and its numbers are soon another's)
// (`any`: bolts as well as missiles)
function follow(s, secs, take, any = false) {
  s.shots ||= new Map();
  for (const p of G.world.projectiles) if (!p.dead && (any || p.missile) && !s.shots.has(p.id) && take(p)) s.shots.set(p.id, { p, at: { x: p.x, y: p.y, z: p.z }, pts: [], i: s.shots.size });
  for (const q of s.shots.values()) {
    if (q.end === undefined && G.world.projectiles.includes(q.p)) {
      const l = q.pts[q.pts.length - 1],
        { x, y, z } = q.p;
      q.at = { x, y, z };
      if (!l || len(x - l.x, y - l.y, z - l.z) > 7) q.pts.push({ x, y, z, t: G.now });
    } else q.end ??= G.now;
    while (q.pts.length && G.now - q.pts[0].t > secs) q.pts.shift();
  }
  return s.shots.values();
}

// How each kind is shown. on(s): as it starts; draw(s, t, left, b): each frame it is on, `t` seconds in, with `left` to
// go; end(s): as it ends; tail: how long after it something of it is still drawn (draw is called with left < 0).
const GOLD = [1, 0.66, 0.2],
  BLUE = [0.3, 0.6, 1],
  FIRE = [1, 0.42, 0.1],
  SHIELD = [0.42, 0.72, 1];

// Sensor Jamming's fronts: one each `every` seconds, `secs` on its way, `wide` of its reach across.
const JAM = { every: 2.6, secs: 1.1, wide: 0.05 };

// How each kind is shown. on(s): as it starts; draw(s, t, left, b): each frame it is on, `t` seconds in, with `left` to
// go; end(s): as it ends; tail: how long after it something of it is still drawn (draw is called with left < 0).

const LOOK = {
  INVULNERABILITY: {
    tail: 0.5,
    on: s => say(s, 'plot'),
    draw(s, t, left, b) {
      const rise = ease(t / 0.45),
        // (its last second gutters, then what is left burns away)
        k = left < 0 ? 1 : left < 1 ? 0.55 + 0.45 * n1(Math.floor(G.now * 16), 3) : 1,
        fade = left < 0 ? clamp(-left / 0.5) : 0,
        pulse = 0.85 + 0.15 * sin(t * 5),
        // (not on its engines, which are white already: with this over them the whole stern is one flat white band)
        stern = -b.L / b.half + 0.1;
      if (t < 0.7) {
        const q = t / 0.7;
        field(s.u, b, GOLD, own(b, 1.4, 0.4) * (1 - q), FIELD.run, t, 1, q, 1 + 1.1 * ease(q), 0, 2, stern);
        if (t < 0.3) flare(b, b.r * 6, GOLD, own(b, 0.8, 0.3) * (1 - t / 0.3), 0.5);
      }
      pass(b, t, GOLD);
      // gold runs over the hull from the nose back, and lies on it like metal still soft
      G.light.skin(s.u, GOLD, own(b, mix(0.4, 0.7, burst(t)), mix(0.13, 0.34, burst(t))) * k * pulse * (1 - fade), SKIN.energy, t, { rim: 2.2, x: Math.max(1.2 - 2.6 * rise, stern + 0.12), wide: rise < 0.8 ? 0.09 : 0.001, keep: 1, scale: 1.3, fade: fade * 0.8 });
      field(s.u, b, GOLD, own(b, 1.6, mix(2.1, 0.8, burst(t))) * k, FIELD.run, t, rise, fade, 1, own(b, 0.4, 0.93) * (1 - burst(t)), 2, stern);
      heroLamp(b.at(0, 0, b.r * 1.5), b.r * 5, GOLD, own(b, 0.5, mix(0.08, 0.25, burst(t))) * k * (1 - fade));
      if (!b.inside) glow(b, b.r * 3.4, GOLD, own(b, 0.12, 0.03) * k * (1 - fade));
      if (left > 0) glances(s, b, 1.15, GOLD, 'ping');
    }
  },

  POWER_TO_WEAPONS: {
    tail: 1.6,
    on: s => say(s, 'rapid'),
    draw(s, t, left, b) {
      const hot = clamp(t / 0.8) * (left < 0 ? clamp(1 + left / 1.6) ** 1.5 : 1),
        guns = (s.guns ||= muzzles(s.u)),
        // (guns out on long wings heat those; close in on a small hull, the same heat would hide all of it in white)
        out = guns.reduce((v, m) => v + len(m.y, m.z, 0), 0) / guns.length / b.half,
        near = clamp((out - 0.12) / 0.5),
        R = b.r * mix(0.5, 1, near),
        c = [1, mix(0.1, 0.24, hot), 0.03];
      // power runs forward along the hull into the guns
      if (t < 0.55) G.light.skin(s.u, FIRE, own(b, 1.2, 0.5) * (1 - t / 0.7), SKIN.energy, t, { x: -1.1 + 2.3 * (t / 0.5), wide: 0.12, keep: 0, rim: 3 });
      // which heat, and the metal round them with them (one spot for each set of guns alike on both sides, two at most)
      const spots = [];
      for (const m of guns) if (spots.length < 2 && !spots.some(q => Math.abs(q.x - m.x) + Math.abs(Math.abs(q.y) - Math.abs(m.y)) + Math.abs(Math.abs(q.z) - Math.abs(m.z)) < b.r * 0.3)) spots.push(m);
      const beat = 0.85 + 0.15 * sin(t * 23);
      for (const m of spots) G.light.skin(s.u, c, mix(0.7, 1.5, near) * hot * beat, SKIN.heat, t, { lamp: [m.x / b.half, Math.abs(m.y) / b.half, Math.abs(m.z) / b.half, mix(0.36, 0.62, near)] });
      // (each shot it fires flares at its gun)
      s.shot ||= new Set();
      s.flash ||= [];
      if (left > 0)
        for (const p of G.world.projectiles)
          if (p.from === s.u && !p.missile && (p.age || 0) < 0.12 && !s.shot.has(p.id)) {
            s.shot.add(p.id);
            const near = guns.map(m => [m, b.at(m.x, m.y, m.z)]).sort((a, e) => off2(a[1], p) - off2(e[1], p))[0];
            if (near) s.flash.push({ m: near[0], t: G.now, i: s.shot.size });
          }
      s.flash = s.flash.filter(f => G.now - f.t < 0.1);
      for (const f of s.flash) {
        const k = 1 - (G.now - f.t) / 0.1,
          p = b.at(f.m.x + b.r * 0.15, f.m.y, f.m.z);
        flare(p, R * (0.5 + 0.5 * k), FIRE, own(b, 1, 0.8) * k, 0.5);
        spark(along(p, b.f, b.r * 0.35), b.f, b.r * 0.4, 0.4, FIRE, k);
        heroLamp(p, R * 5, FIRE, mix(0.4, 1.4, near) * k);
      }
      guns.forEach((m, i) => {
        const p = b.at(m.x, m.y, m.z),
          far = off(p),
          throb = 0.8 + 0.2 * sin(t * 26 + i * 2);
        // the barrel's end white-hot, and the air behind it shimmering red
        spark(b.at(m.x - b.r * 0.12, m.y, m.z), b.f, Math.max(b.r * 0.3, far * 0.004), b.r * 0.055, [1, 0.45, 0.12], 1.1 * hot * throb);
        glow(p, Math.max(R * 0.42, far * 0.006), c, 0.5 * hot * throb);
        const H = [];
        for (let k = 0; k <= 7; k++) {
          const q = k / 7,
            sway = sin(t * 9 - k * 1.3 + i * 2) * b.r * 0.07 * q;
          H.push(b.at(m.x - b.r * (0.1 + own(b, 2.1, 1.3) * q), m.y + sway, m.z + b.r * 0.16 * q + sway * 0.6));
        }
        // (seen from behind it would lie over itself in the picture)
        const ahead = ((p.x - G.eye.x) * b.f.x + (p.y - G.eye.y) * b.f.y + (p.z - G.eye.z) * b.f.z) / (far || 1),
          side = clamp(Math.sqrt(Math.max(0, 1 - ahead * ahead)) * 2.5 - 1);
        if (side > 0) G.light.band(H, k => b.r * (0.05 + 0.16 * k), k => 0.62 * hot * side * (1 - k), [1, 0.3, 0.08], BAND.vapour, t * 14, b.r * 0.3);
        // embers thrown off it
        for (let k = 0; k < 3; k++) {
          const beatAt = t * 1.7 + n1(i, k),
            q = beatAt % 1,
            j = Math.floor(beatAt),
            e = b.at(m.x - b.r * (0.1 + 3 * q), m.y + (n1(k + j, i) - 0.5) * b.r * 1.1 * q, m.z + (n1(k + j + 5, i) - 0.35) * b.r * 1.1 * q);
          spark(e, b.f, b.r * 0.1 * (1 - q), b.r * 0.018, [1, 0.5, 0.15], 1.2 * hot * (1 - q));
        }
      });
      if (guns.length) heroLamp(b.at(guns[0].x, 0, b.r * 0.3), b.r * 4, [1, 0.3, 0.08], mix(0.2, 0.7, near) * hot);
      if (left < 0)
        guns.forEach((m, i) => {
          for (let k = 0; k < 4; k++) puff(b.at(m.x - b.r * (0.2 + k * 0.4), m.y, m.z + b.r * 0.08 * k), b.r * (0.06 + 0.05 * k), [0.42, 0.4, 0.38], 0.3 * hot * (1 - k / 4), i * 4 + k, 0.9);
        });
    }
  },

  TURBO: {
    tail: 0.8,
    on: s => say(s, 'slam'),
    draw(s, t, left, b) {
      const k = clamp(t / 0.12) * (left < 0 ? clamp(1 + left / 0.8) : 1),
        blue = [0.35, 0.62, 1],
        E = (s.engines ||= enginePlaces(s.u, b.L, b.W)),
        jets = E.list.length > 6 ? E.list.filter((_, i) => i % Math.ceil(E.list.length / 6) === 0) : E.list,
        wide = clamp(E.size * 1.1, b.r * 0.08, b.r * 0.3),
        tail = b.at(-b.L * 0.95, 0, 0),
        // (seen from the side the jets lie over one another: many together, as the Falcon's, would be one white slab)
        share = b.mine ? 1 : Math.min(1, 2.4 / jets.length);
      // it kicks away from a front of its own exhaust
      if (t < 0.9) {
        for (let i = 0; i < 2; i++) {
          const q = clamp((t - i * 0.1) / 0.75);
          if (q > 0 && q < 1) G.light.front(along(s.from, s.way, -b.r * (1 + i * 2.2)), b.r * (1.2 + (6.5 - 2.5 * i) * ease(q)), s.way, [0.55, 0.78, 1], own(b, 1.2, 0.7) * (1 - q) ** 1.5, FRONT.shock, t, 0.16 + 0.2 * q, i * 0.4);
        }
        if (t < 0.22) flare(tail, b.r * 7, blue, own(b, 1.2, 0.6) * (1 - t / 0.22), 1);
      }
      // each engine burns in a long lance, that bends with its flight
      s.path ||= [];
      if (left > 0 && (!s.path.length || G.now - s.path[s.path.length - 1].t > 0.045)) {
        const p = jets.map(m => b.at(m.x, m.y, m.z)),
          n = p.length || 1;
        s.path.push({ p, t: G.now, mid: { x: p.reduce((v, o) => v + o.x, 0) / n, y: p.reduce((v, o) => v + o.y, 0) / n, z: p.reduce((v, o) => v + o.z, 0) / n, t: G.now } });
      }
      while (s.path.length && G.now - s.path[0].t > 0.75) s.path.shift();
      // one torn wake for all of them
      if (s.path.length > 2) {
        const W = s.path.map(q => q.mid),
          old = q => clamp((G.now - W[Math.round(q * (W.length - 1))].t) / 0.75);
        for (let i = 0; i < 2; i++) G.light.band(W, q => b.r * (0.35 + (0.7 + 0.5 * i) * old(q)), q => own(b, 0.75, 0.13) * k * (1 - old(q)) ** 1.3 * clamp(q * 4) * clamp((1 - q) * 5) * (left < 0 ? clamp((1 - q) * 3) : 1), blue, BAND.vapour, t * (6 + 3 * i) + i * 5, b.r * (1.6 + i));
      }
      jets.forEach((m, j) => {
        // (the jets draw together behind it and wind about one another)
        const P = s.path.map(q => {
          const old = (G.now - q.t) / 0.75,
            o = q.mid,
            f = 0.75 * old,
            w = way0(b.f, old * 5 + (j / jets.length) * TAU, b.r * 0.16 * old);
          return { x: mix(q.p[j].x, o.x, f) + w.x, y: mix(q.p[j].y, o.y, f) + w.y, z: mix(q.p[j].z, o.z, f) + w.z, t: q.t };
        });
        if (left > 0) P.push({ ...b.at(m.x, m.y, m.z), t: G.now });
        if (P.length < 2) return;
        const age = q => clamp((G.now - P[Math.round(q * (P.length - 1))].t) / 0.75);
        // (once it is over, what hangs there thins at both ends)
        const tip = q => (left < 0 ? clamp((1 - q) * 3) : 1);
        // (a wake that spreads and tears as it cools, so that they run together behind it, and a hot core that surges and
        // is soon gone)
        const surge = q => 0.7 + 0.3 * sin(age(q) * 26 - t * 34 + j * 1.7);
        G.light.band(P, q => wide * (own(b, 1.4, 0.8) + own(b, 8, 4.2) * age(q) ** 0.7), q => own(b, 1.5, 0.26) * share * k * (1 - age(q)) ** 1.7 * clamp(q * 5) * tip(q), blue, BAND.vapour, t * 9, wide * 5);
        G.light.band(P, q => wide * (own(b, 1.15, 0.75) + 0.9 * age(q)), q => own(b, 0.95, 0.32) * share * k * (1 - age(q)) ** 8 * surge(q) * clamp(q * 5) * tip(q), blue, BAND.plasma, t * 5, wide * 2.2);
        G.light.band(P, q => wide * own(b, 0.6, 0.45) * (1 - age(q)), q => own(b, 1.25, 0.38) * share * k * (1 - age(q)) ** 10 * surge(q) * clamp(q * 5) * tip(q), [0.75, 0.88, 1], BAND.plasma, t * 7, wide * 3);
        // (with the bright knots that stand in a jet that hard)
        const n = b.at(m.x, m.y, m.z);
        flare(n, wide * 3.6, blue, own(b, 0.9, 0.22) * share * k * (0.85 + 0.15 * sin(t * 60 + j)), 0.4);
        if (left > 0) for (let i = 1; i < 5; i++) G.light.front(b.at(m.x - wide * 2.6 * i, m.y, m.z), wide * (1.05 - i * 0.12), b.f, [0.7, 0.85, 1], own(b, 0.8, 0.3) * share * k * (1 - i / 5.5), FRONT.disc, t * 3, 0.1, j + i * 0.3);
      });
      // (its own pilot sees none of that: light streaming back past the canopy)
      if (b.inside && left > 0)
        for (let i = 0; i < 22; i++) {
          const h = t * (1.6 + 0.9 * n1(i, 3)) + n1(i, 4),
            q = h % 1,
            a = n1(i + Math.floor(h) * 23, 5) * TAU,
            r = b.r * (1.5 + 1.8 * n1(i + Math.floor(h) * 23, 6));
          spark(b.at(b.r * (13 - 15 * q), cos(a) * r, sin(a) * r), b.f, b.r * 1.5, b.r * 0.022, i % 3 ? blue : [0.75, 0.88, 1], 0.75 * k * sin(q * Math.PI));
        }
      // fronts it leaves behind it, each half second
      if (left > 0 && Math.floor(t / 0.5) !== s.beat) {
        s.beat = Math.floor(t / 0.5);
        if (s.beat) (s.rings ||= []).push({ ...tail, f: b.f, t: G.now });
      }
      for (const q of s.rings || []) {
        const a = (G.now - q.t) / 0.7;
        if (a < 1) G.light.front(q, b.r * (0.5 + 2.4 * ease(a)), q.f, blue, own(b, 0.7, 0.3) * (1 - a) ** 1.5, FRONT.shock, G.now, 0.25, q.t % 1);
      }
      G.light.skin(s.u, blue, own(b, 0.9, 0.22) * k, SKIN.energy, t * 3, { rim: 2.4, x: -1, wide: 0.3, scale: 0.8 });
      heroLamp(b.at(-b.L * 1.3, 0, 0), b.r * 6, blue, own(b, 1.3, 0.5) * k);
      glow(tail, b.r * 2, blue, own(b, 0.35, 0.07) * k);
    }
  },

  STEALTH: {
    tail: 0.7,
    hidden: true, // (it is drawn for those who cannot see the craft, too)
    on: s => turned(s, 'hide'),
    end: s => turned(s, 'show'),
    draw(s, t, left, b) {
      const camo = s.e.l === 'camo',
        c = camo ? [0.5, 0.42, 1] : [0.42, 0.82, 1],
        going = t < 0.75 ? t / 0.75 : left < 0 ? 1 + left / 0.7 : -1,
        ours = s.u.player?.team === G.world.viewer?.team;
      if (going >= 0 && going <= 1) {
        // a front runs from its nose to its tail. What it has not reached still stands, as glass; what it has is gone. As
        // the craft comes out again the front runs back
        const x = 1.25 - 2.5 * (left < 0 ? going : ease(going) * 0.4 + going * 0.6),
          k = Math.min(1, going * 6, (1 - going) * 5 + 0.25);
        pass(b, left < 0 ? -left : t, c);
        // (the field that does it closes on the hull as it goes, and opens again as it comes back)
        field(s.u, b, c, own(b, 0.8, 0.35) * sin(going * Math.PI) ** 0.7, camo ? FIELD.hex : FIELD.shield, t * 2, 1, 0, 0.6 + 0.8 * (1 - going));
        const pop = left < 0 ? clamp((-left - 0.35) / 0.35) : clamp(1 - Math.abs(t - 0.72) / 0.2);
        if (pop > 0) flare(b.at(left < 0 ? b.L * 0.6 : -b.L * 0.9, 0, 0), b.r * own(b, 3.5, 2), c, own(b, 0.9, 0.18) * pop * (1 - pop) * 4, 0.9);
        G.light.skin(s.u, c, own(b, 1.7, 0.75) * k, SKIN.cloak, t * 1.6, { rim: 1.3, x, wide: 0.075, keep: left < 0 ? 1 : -1, scale: camo ? 2.2 : 1.4 });
        const p = b.at(clamp(x, -1, 1) * b.half, 0, 0);
        G.light.front(p, Math.max(b.W, b.H) * 1.25, b.f, c, own(b, 0.55, 0.35) * k, FRONT.disc, t, 0.1, s.seed % 1);
        heroLamp(p, b.r * 4, c, own(b, 1.1, 0.45) * k);
        // (the light it bends streams back off the front)
        for (let i = 0; i < 16; i++) {
          const a = n1(s.seed, i) * TAU,
            q = (going * 2.2 + n1(i, 3)) % 1,
            h = b.at(clamp(x, -1, 1) * b.half - b.r * 1.1 * q, cos(a) * b.W * 0.95, sin(a) * Math.max(b.H, b.W * 0.3));
          spark(h, b.f, b.r * 0.22, b.r * 0.02, c, 0.9 * k * (1 - q));
        }
        return;
      }
      if (left < 0) return;
      // (hard to see is what it is for: its own side has a dim edge to go by, and a thin ripple runs down it every few
      // seconds; an enemy who watches closely has one small glint every two seconds, no brighter than it ever was)
      if (ours) {
        const q = ((t + 1.4) % 3) / 0.9;
        G.light.skin(s.u, c, own(b, 0.15, 0.14) + (q < 1 ? 0.15 * sin(q * Math.PI) : 0), SKIN.cloak, t * 0.5, { rim: 2.6, x: q < 1 ? 1.3 - 2.6 * q : -4, wide: 0.03, scale: camo ? 2.4 : 1.5 });
      } else {
        const q = (t % 2) / 0.32,
          i = Math.floor(t / 2);
        if (q < 1) flare(b.at((n1(i, 1) - 0.5) * b.L, (n1(i, 2) - 0.5) * b.W * 1.4, (n1(i, 3) - 0.3) * b.H), b.r * 0.85, c, 0.36 * sin(q * Math.PI), 0.3);
      }
    }
  },

  HARMONIC_BOMB: {
    placed: true,
    tail: 0.5, // (its blast looks here for how it lay)
    on(s) {
      s.up = body(s.u).u1;
      say(s, 'chargeDrop');
      heroBlastReady(G.world.audio);
    },
    draw(s, t, left) {
      const p = s.e,
        k = clamp(t / 0.3),
        near = clamp(1 - left / 0.45); // the light being drawn in, just before it goes
      if (left < 0) return;
      if (left < 0.42 && !s.hushed) {
        s.hushed = true;
        const e = G.eye;
        if (len(e.x - p.x, e.y - p.y, e.z - p.z) < 1500) heroHush(G.world.audio, 0.42 + SILENT);
        G.world.audio.drainMusicNear?.(p.x, p.y, p.z, SF_HERO_RULES.HARMONIC_BOMB.radius * 4);
      }
      // a small dark canister that tumbles, with a pale blue light on it: easy to miss. In its last moment that light turns
      // to a hard blue-white point, and what light is near runs into it
      const a = t * 3.1,
        turned = [{ x: cos(a) * 2, y: sin(a) * 2, z: 0.7 }, { x: -sin(a), y: cos(a), z: 0 }, { x: -cos(a) * 0.35, y: -sin(a) * 0.35, z: 1 }],
        c = [0.4, 0.68, 1],
        draw1 = near ** 2;
      if (off(p) < 500 && near < 0.6) G.light.ball(p, ...turned, [0.24, 0.27, 0.33], clamp((0.6 - near) * 4), BALL.solid, t); // (lost in its light at the end)
      flare(along(p, turned[0], 1.2), 3.4, c, 0.85 * k * (1 - near) * (0.75 + 0.25 * sin(t * 9)), 0.1);
      if (near > 0) {
        flare(p, 6 + 7 * draw1, [0.62, 0.82, 1], 0.5 + 1.1 * draw1, 0.5 * near);
        heroLamp(p, 70, c, 0.9 * draw1);
        for (let i = 0; i < 22; i++) {
          const w = way(s.seed + i),
            q = near * 1.7 - n1(i, 8) * 0.7,
            r = (1 - q) ** 1.6 * (30 + 55 * n1(i, 9));
          if (q > 0 && q < 1) spark(along(p, w, r + 1), w, 1.5 + r * 0.16, 0.12, c, 0.8 * sin(q * Math.PI) * near);
        }
      }
    }
  },

  SENSOR_JAMMING: {
    tail: 0.6,
    on(s) {
      s.flare = /flare/i.test(s.def?.label || '');
      say(s, s.flare ? 'flares' : 'jam');
    },
    draw(s, t, left, b) {
      if (s.flare || /flare/i.test(s.def?.label || '')) return flares(s, t, left, b);
      const reach = clamp(s.def?.node.num('Effective_Radius', 0) || 0, 70, 320),
        k = (left < 0 ? clamp(1 + left / 0.6) : 1) * clamp(t / 0.25),
        c = s.e.l === 'covenant' ? [0.62, 0.36, 1] : [0.42, 0.95, 0.72],
        // (stronger from far off, so that an enemy knows it for what it is)
        far = clamp((off(b) - 120) / 400);
      pass(b, t, c);
      // waves of torn static roll out from it to where it reaches, and thin as they go
      for (let i = 0; i < 2; i++) {
        const at = t * 0.62 + i / 2;
        if (at < i / 2 + 0.02) continue;
        const q = at % 1,
          r = mix(b.r * 1.3, reach, q ** 0.8);
        round(b, r, c, own(b, 2.1 + 2 * far, 0.5) * k * (1 - q) ** 0.8 * clamp(q * 7), BALL.static, G.now + i * 7);
      }
      // a clear thin front that runs out to where it reaches, every few seconds: so far around, nothing can aim. (Level with its
      // wings for its own pilot, who sees it go out ahead and to both sides; to the eye for anyone else.)
      const beat = t % JAM.every;
      if (beat < JAM.secs) {
        const q = beat / JAM.secs,
          r = mix(b.r * 1.2, reach, ease(q)) / 0.86;
        G.light.front(b, r, b.mine ? b.u1 : null, c, own(b, 1.5 + far, 1.1) * k * (1 - q) ** 0.7 * clamp(q * 12), FRONT.shock, G.now, JAM.wide, 0.3);
      }
      // (and the edge of what it covers, always faintly there to whoever is outside it: from within it is a veil over the
      // whole view, hardly to be seen and dear to draw)
      round(b, reach, c, own(b, 0.9 + 1.6 * far, 0.3) * clamp((off(b) - reach * 0.95) / (reach * 0.3)) * k * (0.8 + 0.2 * sin(t * 6)), BALL.static, G.now * 0.5);
      if (t < 0.5) {
        flare(b, b.r * 5, c, own(b, 0.8, 0.16) * (1 - t / 0.5), 0.6);
        G.light.front(b, b.r * (1 + 5 * ease(t / 0.5)), null, c, own(b, 0.6, 0.25) * (1 - t / 0.5), FRONT.shock, t, 0.3);
      }
      // the field close round its hull, and small arcs that jump along it
      field(s.u, b, c, own(b, 2.8 + 1.5 * far, 0.8) * k, FIELD.static, G.now, 1, 0, own(b, 1.35, 1.2), own(b, 0.35, 0));
      G.light.skin(s.u, c, own(b, 0.95, 0.7) * k, SKIN.static, G.now, { rim: 2 });
      const slot = Math.floor(G.now * 14);
      for (let i = 0; i < 4; i++) {
        const j = Math.floor(G.now * 14 + i * 0.25);
        if (n1(j, i + 40) > 0.4) hullArc(b, j * 7 + i, b.r * 0.045, c, 0.85 * k);
      }
      heroLamp(b, b.r * 5, c, (0.35 + 0.35 * n1(slot, 9)) * k);
      if (!b.inside) glow(b, Math.max(b.r * 3.2, off(b) * 0.045), c, own(b, 0.24 + 0.55 * far, 0.04) * k * (0.7 + 0.3 * n1(slot)));
    }
  },

  CORRUPT_SYSTEMS: {
    tail: 0.4,
    on: s => say(s, 'corrupt'),
    draw(s, t, left, b) {
      const v = s.e.to?.[0];
      if (!v || v.dead) return;
      const q = body(v),
        c = [0.16, 1, 0.32],
        k = left < 0 ? clamp(1 + left / 0.4) : 1,
        slot = Math.floor(G.now * 13),
        far = off2(b, q),
        head = clamp(t / 0.35), // (how far the stream has got)
        first = clamp(1 - (t - 0.35) / 0.9);
      // code streams from the one into the other: hard at first, then a thin thread for as long as it is held
      const nose = b.at(b.L, 0, 0),
        side = way(s.seed, 1),
        S = [];
      for (let i = 0; i <= 16; i++) {
        const h = (i / 16) * head,
          e = sin(h * Math.PI) * Math.min(14, far * 0.05),
          a = sin(t * 2.3 + h * 5);
        S.push({ x: mix(nose.x, q.x, h) + side.x * e * a, y: mix(nose.y, q.y, h) + side.y * e * a, z: mix(nose.z, q.z, h) + side.z * e * a });
      }
      const faint = own(b, 1, 0.6) * k;
      G.light.band(S, h => mix(b.r * 0.1, q.r * 0.3, h) * (0.55 + 0.45 * first) + 0.15, () => (0.34 + 0.75 * first) * faint, c, BAND.data, t, 2.4);
      G.light.band(S, h => mix(b.r * 0.2, q.r * 0.6, h) * (0.3 + 0.7 * first), () => (0.08 + 0.4 * first) * faint, c, BAND.plasma, t * 2, 7);
      flare(nose, b.r * 1.3, c, own(b, 0.6, 0.3) * k * (0.3 + 0.7 * first), 0.4);
      if (head < 1) return void flare(S[16], q.r * 1.2, c, 1, 0.5);
      // light creeps over its hull in surges and cuts out, a scan runs along it, and what it breaks sparks and smokes
      const on = clamp((t - 0.35) / 0.2) * k,
        mine = own(q, 1.25, q.mine ? 0.7 : 1);
      G.light.skin(v, c, (0.36 + 0.19 * first) * on * mine * (n1(slot, 77) > 0.2 ? 1 : 0.4), SKIN.faults, G.now, { rim: 2, scale: 1.6, x: 1.2 - ((t * 0.9) % 1) * 2.4, wide: 0.03 });
      // (and torn green static clings to it as long as it is held, so that there is never a doubt which craft has it)
      field(v, q, c, (0.5 + 0.85 * first) * on * mine * (0.75 + 0.25 * n1(slot, 78)), FIELD.static, G.now, 1, 0, 1.15 + 0.25 * first, 0.5 * (1 - first), 1);
      // what it does to it: its shield fails, seen to flicker and burn into holes as it drains, and then gives way all at once;
      // and its guns sputter (render.js: `sfSputter`), their shots with bits of the same green about them
      v.sfSputter = left > 0 ? G.world.time + 0.2 : 0;
      if (v.maxShield > 0 && left > 0) {
        const kept = clamp(v.shield / v.maxShield);
        if (v.shield > 1 && !s.broke) {
          s.shielded = true;
          const lit = n1(slot, 80) > 0.3 ? 1 : 0.18;
          field(v, q, SHIELD, own(q, 1.5, 1.1) * lit * (0.5 + 0.5 * kept), FIELD.shield, G.now * 2, 1, 0.72 * (1 - kept), 1.5);
        } else if (s.shielded) s.broke ??= G.now;
      }
      const x = s.broke === undefined ? 1 : (G.now - s.broke) / 0.75;
      if (x < 1) {
        field(v, q, SHIELD, own(q, 2.2, 1.5) * (1 - x) ** 2, FIELD.shield, G.now * 2, 1, 0.35 + 0.65 * ease(x), 1.6 + 3.4 * ease(x));
        G.light.front(q, q.r * (1.2 + 3.2 * ease(x)), null, SHIELD, own(q, 1.3, 0.6) * (1 - x) ** 1.5, FRONT.shock, G.now, 0.14, 0.4);
        if (x < 0.35) flare(q, q.r * 4.5, SHIELD, own(q, 1.1, 0.45) * (1 - x / 0.35), 0.5);
        for (let i = 0; i < 22; i++) {
          const w = way(i, s.seed % 60);
          spark(along(q, w, q.r * (1 + (1.4 + 2.2 * n1(i, 8)) * ease(x))), w, q.r * 0.3 * (1 - x), q.r * 0.03, SHIELD, 1.5 * (1 - x));
        }
        heroLamp(q, q.r * 7, SHIELD, 0.7 * (1 - x) ** 2);
      }
      let near = 0;
      for (const p of G.world.projectiles) {
        if (p.from !== v || p.dead || p.missile || n1(slot, p.id % 997) > 0.45 || ++near > 8) continue;
        const h = unit(p.vx, p.vy, p.vz),
          w = way(slot, p.id % 991);
        spark({ x: p.x - h.x * 9 + w.x * 1.5, y: p.y - h.y * 9 + w.y * 1.5, z: p.z - h.z * 9 + w.z * 1.5 }, unit(h.x + w.x, h.y + w.y, h.z + w.z), 2.4, 0.2, c, 0.9);
      }
      for (let i = 0; i < 5; i++) if (n1(slot, i) > 0.4) hullArc(q, slot * 5 + i, q.r * 0.07, c, 1.5 * on * mine, 1.05);
      const at = Math.floor(G.now * 2.6),
        h = (G.now * 2.6) % 1,
        p = q.at((n1(at, 1) - 0.5) * q.L * 1.3, (n1(at, 2) - 0.5) * q.W, (n1(at, 3) - 0.3) * q.H);
      if (h < 0.35) flare(p, q.r * 0.8, [0.6, 1, 0.6], (1 - h / 0.35) * on * mine, 0.5);
      for (let i = 0; i < 9; i++) {
        const w = way(at, i + 5);
        spark(along(p, w, q.r * (0.2 + 0.9 * n1(at, i)) * ease(h)), w, q.r * 0.12 * (1 - h), q.r * 0.016, [0.65, 1, 0.5], 1.3 * (1 - h) * on);
      }
      for (let i = 0; i < 5; i++) {
        const y = (t * 0.7 + i / 5) % 1;
        puff(q.at(-q.L * (0.2 + 1.9 * y), (n1(i, 6) - 0.5) * q.W, q.H * 0.5 + q.r * 0.3 * y), q.r * (0.1 + 0.3 * y), [0.13, 0.17, 0.13], 0.5 * on * sin(y * Math.PI) * mine, i + s.seed, 0.92);
      }
      heroLamp(q, q.r * 5, c, (0.1 + 0.14 * n1(slot, 5)) * on); // (a white hull keeps its lines)
      if (!q.inside) glow(q, q.r * 2.8, c, own(q, 0.13, 0.04) * on);
    }
  },

  LUCKY_SHOT: {
    tail: 6,
    on: s => say(s, 'luckyCalm'),
    draw(s, t, left, b) {
      const wait = SF_HERO_RULES.LUCKY_SHOT.wait,
        nose = b.at(b.L * 1.05, 0, -b.H * 0.2),
        pale = [0.5, 0.75, 1],
        gold = [1, 0.74, 0.34];
      if (left > 0) {
        // a moment of aim: light is drawn in to the tube under its nose, and a mark settles on the target
        const k = t / wait,
          v = s.e.to?.[0];
        if (v && !v.dead) {
          const q = body(v);
          G.light.front(q, Math.max(q.r, off(q) * 0.012) * mix(4.5, 1.9, ease(k)), null, pale, 0.85 * clamp(k * 3), FRONT.mark, t, k * 0.6, 0, (1 - ease(k)) * 1.6);
        }
        for (let i = 0; i < 14; i++) {
          const q = (k * 1.6 + n1(i, 4)) % 1,
            a = n1(i, 5) * TAU,
            P = [];
          for (let j = 0; j <= 4; j++) {
            const h = clamp(q - j * 0.07),
              r = (1 - h) * b.r * 1.3,
              g = a + (1 - h) * 2.4;
            P.push(b.at(b.L * 1.05 + (1 - h) * b.r * 0.5, cos(g) * r, sin(g) * r - b.H * 0.2));
          }
          G.light.band(P, j => b.r * 0.035 * (1 - j) + 0.02, j => own(b, 0.9, 0.7) * q * (1 - j), i % 3 ? pale : gold, BAND.plasma, t, 3);
        }
        flare(nose, b.r * (0.5 + 1.5 * k), pale, own(b, 1, 0.6) * k, 0.4 + k);
        heroLamp(nose, b.r * 5, pale, 1.2 * k);
        return;
      }
      if (!s.fired) {
        s.fired = true;
        say(s, 'luckyFire');
      }
      if (left > -0.4) {
        const q = -left / 0.4;
        G.light.front(nose, b.r * (0.4 + own(b, 2.6, 1.1) * ease(q)), b.f, pale, own(b, 1.1, 0.28) * (1 - q) ** 1.4, FRONT.shock, t, 0.2);
        flare(nose, b.r * 3 * (1 - q * 0.5), pale, own(b, 1, 0.45) * (1 - q) ** 2, 1);
        heroLamp(nose, b.r * 7, pale, 2 * (1 - q));
      }
      for (const q of follow(s, 1.5, p => p.from === s.u && s.shots.size < 1 && (p.age || 0) < 0.6 && G.now > s.e.at + wait - 0.05 && ordnance(p, s.def), true)) {
        // (the game's own burst of gold stars at the gun is made for the RTS's view, and hides the craft that fires: it is
        // put out before it is first drawn, and the flash above does its work)
        if (q.p.fxs?.length) {
          for (const h of q.p.fxs) h.dead = true;
          q.p.fxs = [];
        }
        const [P, age, kept] = trail(q, 1.5, b),
          // (its own pilot has it start ahead of the nose, not as bars across the wing)
          ahead = k => (b.mine ? clamp((off(P[Math.round(k * (P.length - 1))]) - 55) / 110) : 1);
        if (P.length > 1) {
          // two threads wound round its way, and the light it leaves down the middle
          for (const p of P) if (p !== P[P.length - 1] || q.end !== undefined) p.n ??= s.turns = (s.turns || 0) + 1;
          const last = P[P.length - 1];
          last.n ??= (s.turns || 0) + 1;
          for (let j = 0; j < 2; j++) {
            const H = P.map((p, i) => {
              const o = P[Math.max(0, i - 1)],
                e = P[Math.min(P.length - 1, i + 1)],
                f = unit(e.x - o.x, e.y - o.y, e.z - o.z),
                old = clamp((G.now - p.t) / 1.5),
                w = way0(f, p.n * 0.55 + j * Math.PI, (1.3 + 5.5 * old) * clamp(old * 14 + 0.15));
              return { x: p.x + w.x, y: p.y + w.y, z: p.z + w.z };
            });
            G.light.band(H, k => own(b, 0.62, 0.3) + own(b, 1, 0.4) * age(k), k => own(b, 1.5, 1.1) * ahead(k) * kept(k) * (1 - age(k)) ** 1.5, j ? pale : gold, BAND.plasma, G.now, 4);
          }
          G.light.band(P, k => own(b, 1.3, 0.6) + own(b, 2.2, 1) * age(k), k => own(b, 1, 0.7) * ahead(k) * kept(k) * (1 - age(k)) ** 2.2, pale, BAND.plasma, G.now * 2, 6);
        }
        if (q.end === undefined) {
          glow(q.at, Math.max(13, off(q.at) * 0.026), gold, 0.55);
          flare(q.at, Math.max(12, off(q.at) * 0.024), pale, 1.25, 0.9);
          heroLamp(q.at, 90, pale, 1.6);
        } else {
          const h = (G.now - q.end) / 0.8;
          if (h < 1) {
            G.light.front(q.at, 6 + 42 * ease(h), null, pale, 1.2 * (1 - h) ** 1.5, FRONT.shock, G.now, 0.22);
            G.light.front(q.at, 4 + 30 * ease(h), b.f, gold, (1 - h) ** 1.5, FRONT.shock, G.now, 0.16, 0.5);
            flare(q.at, 46 * (1 - h * 0.6), pale, (1 - h) ** 2 * 1.3, 1);
            heroLamp(q.at, 160, pale, 2.4 * (1 - h) ** 2);
            for (let i = 0; i < 16; i++) {
              const w = way(s.seed, i);
              spark(along(q.at, w, (8 + 34 * n1(i, 6)) * ease(h)), w, 4 * (1 - h), 0.22, i % 2 ? gold : pale, 1.3 * (1 - h));
            }
          }
        }
      }
    }
  },

  SF_TRACTOR: {
    tail: 0.4,
    on(s) {
      s.hush = say(s, 'tractor');
    },
    end: s => s.hush?.(),
    draw(s, t, left, b) {
      const v = s.e.to?.[0];
      if (!v || v.dead) return;
      const q = body(v),
        c = [0.28, 0.6, 1],
        k = clamp(t / 0.3) * (left < 0 ? clamp(1 + left / 0.4) : 1),
        nose = b.at(b.L * 0.9, 0, 0),
        D = off2(nose, q),
        f = { x: (q.x - nose.x) / D, y: (q.y - nose.y) / D, z: (q.z - nose.z) / D },
        reach = ease(t / 0.3),
        wide = Math.max(q.L, q.W) * 1.05,
        on = (h, a, r) => {
          const w = way0(f, a, r);
          return { x: nose.x + f.x * D * h + w.x, y: nose.y + f.y * D * h + w.y, z: nose.z + f.z * D * h + w.z };
        },
        dim = own(b, 1, 0.6) * own(q, 1, 0.7) * k;
      // a cone from its nose to the craft it holds, made of broad soft bands that turn slowly and stream back to the Hero
      for (let j = 0; j < 6; j++) {
        const P = [];
        for (let i = 0; i <= 14; i++) {
          const h = (i / 14) * reach * 1.12;
          P.push(on(h, j * (TAU / 6) + t * 0.8 + h * 1.5, mix(b.r * 0.1, wide * 0.72, h)));
        }
        G.light.band(P, h => mix(b.r * 0.12, wide * 0.42, h * reach), h => dim * 0.5 * (0.45 + 0.55 * h) * clamp((1 - h) * 3.2), c, BAND.plasma, -t * 1.6, 9);
      }
      G.light.band([0, 1, 2, 3, 4, 5, 6].map(i => on((i / 6) * reach * 1.1, 0, 0)), h => mix(b.r * 0.12, wide * 0.5, h), h => dim * 0.4 * clamp((1 - h) * 3), c, BAND.plasma, -t * 2.4, 12);
      // waves that run back along it, drawing the craft in
      for (let i = 0; i < 6; i++) {
        const h = 1 - ((t * 0.9 + i / 6) % 1);
        if (h < reach) G.light.front(on(h, 0, 0), mix(b.r * 0.25, wide * 1.15, h), f, [0.5, 0.76, 1], dim * 0.42 * clamp((1 - h) * 4) * clamp(h * 6), FRONT.disc, t, 0.3, i * 0.17);
      }
      // it is held: waves pull over its hull toward the Hero
      const grip = clamp((t - 0.2) / 0.3) * k;
      G.light.skin(v, c, own(q, 0.3, 0.22) * grip, SKIN.held, t, { rim: 2.4 });
      heroLamp(along(q, f, -q.r * 1.6), q.r * 6, c, 0.28 * grip);
      flare(nose, b.r * 1.5, c, own(b, 0.95, 0.5) * k * (0.85 + 0.15 * sin(t * 31)), 0.5);
      heroLamp(nose, b.r * 4, c, 0.9 * k);
      G.light.skin(s.u, c, own(b, 0.6, 0.4) * k, SKIN.energy, t, { rim: 3, x: 1, wide: 0.35 });
    }
  },

  SF_FOCUS: {
    tail: 2.6,
    on: s => say(s, 'mark'),
    draw(s, t, left, b) {
      const v = s.e.to?.[0],
        c = [1, 0.46, 0.09];
      if (left > 0 && v && !v.dead) {
        // a mark closes on the target and locks, and light gathers at every nose that will fire
        const q = body(v),
          k = ease(t / 0.55),
          lock = clamp((t - 0.5) / 0.12) * (0.75 + 0.25 * sin(t * 40));
        G.light.front(q, Math.max(q.r, off(q) * 0.012) * mix(7, 2, k), null, c, own(q, 1.1, 0.7) * clamp(t / 0.15), FRONT.mark, t, 0.15 + lock, 0, (1 - k) * 2.2);
        G.light.skin(v, c, own(q, 0.9, 0.6) * k, SKIN.energy, t, { rim: 2.2, x: 1.2 - 2.4 * ((t * 2) % 1), wide: 0.06 });
        heroLamp(q, q.r * 5, c, 0.8 * k);
        for (const m of [s.u, ...s.e.to.slice(1)]) {
          if (m.dead) continue;
          const w = body(m),
            n = w.at(w.L, 0, 0),
            less = own(w, 1, 0.5);
          for (let i = 0; i < 9; i++) {
            const h = (t * 1.9 + n1(i, m.id % 97)) % 1,
              g = way(i, m.id % 89);
            spark(along(n, g, (1 - h) * w.r * 1.3 + 0.3), g, w.r * 0.2 * (1 - h * 0.5), w.r * 0.018, c, less * h * k * 1.2);
          }
          flare(n, w.r * (0.4 + 1.6 * k), c, less * 0.95 * k, 0.6);
          heroLamp(n, w.r * 4, c, 0.8 * k);
        }
      } else if (left <= 0) {
        if (!s.fired) {
          s.fired = true;
          say(s, 'focus');
        }
        const h = Math.min(1, -left / 0.5),
          all = [s.u, ...s.e.to.slice(1)];
        // (the mark stays on it while they all strike, and opens as it goes)
        if (v && !v.dead) {
          const q = body(v),
            on = clamp((2.5 + left) / 0.6);
          G.light.front(q, Math.max(q.r, off(q) * 0.012) * mix(2.7, 2, on), null, c, own(q, 1.1, 0.7) * on, FRONT.mark, t, 0.9 + 0.25 * sin(t * 12), 0, 0);
          G.light.skin(v, c, own(q, 0.7, 0.45) * on, SKIN.energy, t, { rim: 2.4 });
        }
        // each one's shot: a burning lance that runs in on the target with the others, and bursts there
        s.fires ||= new Set();
        const first = p => all.includes(p.from) && !s.fires.has(p.from) && !p.missile && (p.age || 0) < 0.15 && left > -0.6 && s.fires.add(p.from);
        for (const q of follow(s, 0.4, first, true)) {
          const [P, age, kept] = trail(q, 0.4, body(q.p.from || s.u));
          G.light.band(P, k => 1.2 + 1.4 * age(k), k => 0.95 * kept(k) * (1 - age(k)) ** 1.5 * clamp(k * 3), c, BAND.plasma, G.now * 4, 9);
          G.light.band(P, k => 0.55 * (1 - age(k)) + 0.1, k => 1.2 * kept(k) * (1 - age(k)) ** 2 * clamp(k * 3), [1, 0.85, 0.6], BAND.plasma, G.now * 4, 9);
          if (q.end === undefined) {
            flare(q.at, Math.max(6, off(q.at) * 0.009), c, 1, 0.5);
            heroLamp(q.at, 70, c, 1.1);
          } else {
            const x = (G.now - q.end) / 0.6;
            if (x < 1 && v && len(q.at.x - v.x, q.at.y - v.y, q.at.z - (v.z || 0)) < (v.hitRadius || 10) * 2 + 40) {
              G.light.front(q.at, 3 + 20 * ease(x), null, c, 1.1 * (1 - x) ** 1.5, FRONT.shock, G.now, 0.25, q.i * 0.2);
              flare(q.at, 20 * (1 - x * 0.5), c, (1 - x) ** 2 * 1.2, 0.8);
              heroLamp(q.at, 100, c, 1.8 * (1 - x) ** 2);
              for (let i = 0; i < 9; i++) {
                const w = way(q.i * 11 + i, s.seed % 50);
                spark(along(q.at, w, (4 + 18 * n1(i, q.i)) * ease(x)), w, 2.4 * (1 - x), 0.16, c, 1.4 * (1 - x));
              }
            }
          }
        }
        if (h < 1)
          for (const m of all) {
            if (m.dead) continue;
            const w = body(m),
              n = w.at(w.L * 1.05, 0, 0);
            flare(n, w.r * 3 * (1 - h * 0.6), c, own(w, 1.1, 0.5) * (1 - h) ** 2, 1);
            G.light.front(n, w.r * (0.4 + own(w, 1.8, 0.8) * ease(h)), w.f, c, own(w, 1, 0.22) * (1 - h) ** 1.5, FRONT.shock, G.now, 0.25);
            heroLamp(n, w.r * 6, c, 1.8 * (1 - h));
          }
      }
    }
  },

  SF_EVADE: {
    tail: 1.3,
    on: s => say(s, 'evade'),
    draw(s, t, left, b) {
      // the small thrusters at its wingtips burn flat out, now up, now down, and each tip draws vapour that bends with the turn
      const c = [0.32, 0.64, 1],
        tips = (s.tips ||= wingtips(s.u, b.r)),
        k = clamp(t / 0.12) * clamp(left / 0.3);
      s.trail ||= [];
      if (left > 0) {
        const l = s.trail[s.trail.length - 1];
        if (!l || G.now - l.t > 0.05) s.trail.push({ p: tips.map(m => ({ ...b.at(m.x, m.y, m.z), t: G.now })), t: G.now });
      }
      while (s.trail.length && G.now - s.trail[0].t > 1.3) s.trail.shift();
      tips.forEach((m, j) => {
        const tip = b.at(m.x, m.y, m.z),
          P = s.trail.map(q => q.p[j]);
        if (left > 0) P.push({ ...tip, t: G.now });
        if (P.length > 1) {
          // (it thins to nothing at its old end, and at both once the turn is over)
          const age = q => clamp((G.now - P[Math.round(q * (P.length - 1))].t) / 1.3),
            tip = q => clamp(q * 5) * (left < 0 ? clamp((1 - q) * 3) : 1);
          G.light.band(P, q => b.r * (0.04 + 0.2 * age(q) ** 0.7), q => own(b, 0.7, 0.36) * tip(q) * (1 - age(q)) ** 1.2 * clamp(age(q) * 9 + 0.2), [0.55, 0.76, 1], BAND.vapour, t, b.r * 0.35);
          G.light.band(P, q => b.r * 0.035 * (1 - age(q)) + 0.04, q => own(b, 0.7, 0.3) * tip(q) * (1 - age(q)) ** 3, c, BAND.plasma, t * 3, 3);
        }
        if (!(k > 0)) return;
        const up = (sin(t * 7) >= 0 ? 1 : -1) * (j ? 1 : -1),
          burst = Math.abs(sin(t * 7)) ** 0.5,
          jet = [0, 0.3, 0.65, 1].map(q => b.at(m.x - b.r * 0.3 * q * q, m.y + Math.sign(m.y) * b.r * 0.1 * q, m.z + up * b.r * 0.75 * q));
        G.light.band(jet, q => b.r * (0.05 + 0.11 * q), q => 1.15 * k * burst * (1 - q) ** 1.1, c, BAND.plasma, t * 9, b.r * 0.35);
        flare(tip, b.r * 0.75, c, own(b, 0.95, 0.7) * k * (0.55 + 0.45 * burst), 0.35);
        heroLamp(tip, b.r * 3, c, 1.1 * k * burst);
      });
      G.light.skin(s.u, c, own(b, 0.75, 0.5) * k, SKIN.energy, t * 2, { rim: 3, scale: 0.8 });
      if (t < 0.5) {
        G.light.front(b, b.r * (0.8 + 2.4 * ease(t / 0.5)), b.f, c, own(b, 1, 0.55) * (1 - t / 0.5) ** 1.5, FRONT.shock, t, 0.25);
        flare(b, b.r * 3.5, c, own(b, 0.7, 0.2) * (1 - t / 0.5) ** 2, 0.6);
      }
    }
  },

  SF_SHIELD: {
    tail: 0.5,
    on: s => say(s, 'shield'),
    draw(s, t, left, b) {
      const over = s.e.l === 'overshield',
        c = over ? [0.42, 1, 0.24] : BLUE,
        rise = clamp(t / 0.6),
        fade = left < 0 ? clamp(-left / 0.5) : 0,
        k = left > 0 && left < 1 ? 0.55 + 0.45 * n1(Math.floor(G.now * 16), 5) : 1,
        size = over ? 1.08 : 1.18,
        mode = over ? FIELD.hex : FIELD.shield;
      // it comes up from the nose back; then a wave of new power runs along it, again and again, as it refills
      pass(b, t, c);
      const wave = t < 0.6 ? -1 : ((t - 0.6) * 0.9) % 1;
      field(s.u, b, c, own(b, 1.5, over ? 0.6 : mix(1.7, 0.7, burst(t))) * k, mode, t, rise, fade, size, (over ? own(b, 0, 0.55) : own(b, 0.3, 0.93)) * (1 - burst(t)));
      if (wave >= 0 && left > 0) field(s.u, b, c, own(b, 0.9, 0.35) * (1 - wave) * k, mode, t, Math.max(0.02, wave * 0.98), 0.45, size * 1.3, over ? 0 : own(b, 0.3, 0.9), 1);
      G.light.skin(s.u, c, own(b, over ? 0.75 : 0.7, over ? 0.18 : mix(0.06, 0.3, burst(t))) * k * (1 - fade), SKIN.energy, t * (over ? 1.2 : 2), { rim: 2.4, x: rise < 1 ? 1.2 - 2.4 * rise : wave < 0 ? -2 : 1.2 - 2.4 * wave, wide: rise < 1 ? 0.12 : 0.05, keep: rise < 1 ? 1 : 0, fade: fade * 0.7, scale: over ? 1.8 : 1 });
      if (t < 0.6) {
        const q = t / 0.6;
        field(s.u, b, c, own(b, 1.2, 0.5) * (1 - q), mode, t, 1, q, 1 + 1.1 * ease(q));
        flare(b.at(b.L, 0, 0), b.r * 3.4, c, own(b, 0.9, 0.35) * (1 - q) ** 2, 0.7);
      }
      for (let i = 0; i < 2; i++) {
        const j = Math.floor(G.now * 9 + i * 0.5);
        if (!over && left > 0 && n1(j, i + 3) > 0.55) hullArc(b, j * 3 + i, b.r * 0.04, c, 0.7 * k);
      }
      heroLamp(b.at(0, 0, b.r * 1.4), b.r * 5, c, own(b, 0.6, over ? 0.2 : 0.06) * k * (1 - fade));
      if (!b.inside) glow(b, b.r * 3.2, c, own(b, 0.13, 0.035) * k * (1 - fade));
      if (left > 0) glances(s, b, size * 0.92, c, null, over ? 1 : 0);
    }
  },

  SF_CLUSTER: {
    tail: 6,
    on: s => say(s, 'cluster'),
    draw(s, t, left, b) {
      const medusa = s.e.l === 'medusa',
        c = medusa ? [0.35, 0.66, 1] : [1, 0.5, 0.16],
        mark = medusa ? [0.35, 0.7, 1] : [1, 0.24, 0.12];
      if (t < 1)
        for (const o of s.e.to || []) {
          if (o.dead) continue;
          const q = body(o),
            k = ease(t / 0.4);
          G.light.front(q, Math.max(q.r, off(q) * 0.012) * mix(5, 2, k), null, mark, own(q, 1, 0.7) * clamp(t / 0.1) * (1 - clamp((t - 0.6) / 0.4)), FRONT.mark, t, clamp((t - 0.35) / 0.1) * 0.6, 0, (1 - k) * 1.8);
        }
      if (left > 0) {
        // each launch lights its belly and blows a little smoke
        const i = Math.floor(t / SF_HERO_RULES.SF_CLUSTER.gap),
          q = (t / SF_HERO_RULES.SF_CLUSTER.gap) % 1,
          T = tubes(s.u),
          m = T[i % T.length],
          p = b.at(m.x, m.y, m.z);
        flare(p, b.r * own(b, 1.5, 0.9), c, own(b, 1, 0.3) * (1 - q) ** own(b, 1, 2), 0.4);
        heroLamp(p, b.r * 6, c, 1.8 * (1 - q));
      }
      for (const q of follow(s, 1.9, p => p.from === s.u && (p.age || 0) < 0.4 && G.now < s.e.till + 0.5 && s.shots.size < SF_HERO_RULES.SF_CLUSTER.count)) {
        const [P, age, kept] = trail(q, 1.9, b);
        // a rope of smoke, lit by its motor near the head and curling as it cools
        const curl = P.map((p, i) => {
          const old = clamp((G.now - p.t) / 1.9),
            e = 2.6 * old,
            g = i * 0.7 + q.i * 2;
          return { x: p.x + sin(g) * e, y: p.y + cos(g * 0.8) * e, z: p.z + sin(g * 1.3) * e };
        });
        const grey = medusa ? [0.5, 0.58, 0.68] : [0.56, 0.52, 0.49];
        G.light.band(curl, k => 0.6 + 2.9 * age(k) ** 0.8, k => own(b, 0.75, 0.55) * kept(k) * (1 - age(k)) ** 1.1 * clamp(age(k) * 12 + 0.15) * clamp(k * 5), grey, BAND.smoke, G.now * 0.4, 5);
        G.light.band(P, k => 1.1 * (1 - age(k)) + 0.1, k => own(b, 1, 0.55) * kept(k) * clamp(1 - age(k) * 4.5) ** 1.5 * clamp(k * 4), c, BAND.plasma, G.now * 5, 4);
        if (q.end === undefined) {
          flare(q.at, Math.max(own(b, 3.2, 1.8), off(q.at) * own(b, 0.007, 0.005)), c, own(b, 0.9, 0.3) * clamp(off(q.at) / own(b, 120, 260)), 0.3);
          if (q.i < 4) heroLamp(q.at, 45, c, 0.9);
        } else {
          const h = (G.now - q.end) / 0.5;
          if (h < 1) {
            G.light.front(q.at, 2 + 14 * ease(h), null, c, 0.9 * (1 - h) ** 1.5, FRONT.shock, G.now, 0.25, q.i * 0.13);
            flare(q.at, 13 * (1 - h * 0.5), c, (1 - h) ** 2, 0.5);
          }
        }
      }
    }
  },

  SF_BUZZ: {
    tail: 0.7,
    on(s) {
      if (s.e.on) s.hush = say(s, 'buzz');
    },
    end: s => s.hush?.(),
    draw(s, t, left, b) {
      const v = s.e.to?.[0];
      if (!s.e.on) {
        // the missile that brings them: a dark grey trail, and a green eye at its head
        for (const q of follow(s, 1.6, p => p.from === s.u && (p.age || 0) < 0.4 && s.shots.size < 1 && G.now < s.e.at + 0.5)) {
          const [P, age, kept] = trail(q, 1.6, b);
          G.light.band(P, k => 0.7 + 3.2 * age(k), k => 0.8 * kept(k) * (1 - age(k)) ** 1.1, [0.36, 0.4, 0.36], BAND.smoke, G.now * 0.4, 5);
          G.light.band(P, k => 0.9 * (1 - age(k)) + 0.1, k => kept(k) * clamp(1 - age(k) * 4) ** 1.5, [0.4, 1, 0.35], BAND.plasma, G.now * 4, 4);
          if (q.end === undefined) {
            flare(q.at, Math.max(4.5, off(q.at) * 0.01), [0.4, 1, 0.35], 1, 0.4);
            heroLamp(q.at, 60, [0.4, 1, 0.35], 1);
          }
        }
        return;
      }
      if (!v || v.dead) return;
      const q = body(v),
        // (thrown off: they tumble away)
        gone = left < 0 ? -left / 0.7 : 0,
        saw = [1, 0.58, 0.2];
      if (t < 0.5) {
        flare(q, q.r * 2.5, [0.5, 1, 0.5], own(q, 0.8, 0.4) * (1 - t / 0.5) ** 2, 0.4);
        for (let i = 0; i < 6; i++) puff(along(q, way(i, 3), q.r * 1.3 * ease(t / 0.5)), q.r * (0.25 + 0.3 * t), [0.4, 0.44, 0.4], 0.6 * (1 - t / 0.5), i, 0.9);
      }
      G.light.ahead(v);
      const size = Math.max(q.r * 0.06, Math.min(q.r * 0.15, off(q) * 0.0028)); // (still there to see from a few hundred units off)
      for (let i = 0; i < 5; i++) {
        // each crawls over the hull, stops, and cuts: a small round droid on thin legs with a red eye, and sparks from its saw
        const go = t * 0.5 + n1(i, 1) * 9,
          x = sin(go * 1.1 + i) * 0.62,
          a = n1(i, 2) * TAU + sin(go * 0.8 + i * 2) * 0.9,
          out = 0.32 + 0.14 * n1(i, 4) + gone * 4,
          // (on the hull itself, whatever its shape)
          on = G.light.standOn(v, i * 5 + 2, 0.5 + 0.5 * sin(go * 0.7 + i)),
          n = on ? on.n : q.u1,
          p = on ? along(along(on, n, size * 1.05 + gone * q.r * 2.5), q.f, -gone * q.L * 3) : q.at(q.L * (x - gone * 3), cos(a) * q.r * out * 0.62, sin(a) * q.r * out * 0.45 + size * 0.5),
          cut = sin(go * 3 + i) > -0.35,
          e = q.turn(cos(go * 2 + i), sin(go * 2 + i) * 0.7, 0.5),
          l = len(e.x, e.y, e.z);
        round(p, size, [0.95, 0.88, 0.78], 1 - gone, BALL.solid, t + i, 1, 0, [e.x / l, e.y / l, e.z / l, 1]);
        // (its eye burns red, to be seen where the droid itself is a speck)
        const eye = along(p, { x: e.x / l, y: e.y / l, z: e.z / l }, size);
        glow(eye, Math.max(size * 2.4, off(p) * 0.0065), [1, 0.07, 0.04], 0.75 * (1 - gone) * (0.8 + 0.2 * sin(t * 9 + i * 2)));
        glow(eye, Math.max(size * 0.9, off(p) * 0.0026), [1, 0.42, 0.3], 1 - gone);
        for (let j = 0; j < 3; j++) {
          const g = j * 2.1 + sin(go * 14 + j) * 0.4,
            // (out from under it along the hull, and down to a foot on it)
            h = q.turn(cos(g), sin(g), 0.2),
            lean = h.x * n.x + h.y * n.y + h.z * n.z,
            w = unit(h.x - n.x * lean + n.x * 0.35, h.y - n.y * lean + n.y * 0.35, h.z - n.z * lean + n.z * 0.35);
          G.light.band([p, along(p, w, size * 1.5), along(along(p, w, size * 1.9), n, -size * 1.5)], () => size * 0.1, () => 1 - gone, [0.45, 0.42, 0.38], BAND.smoke, 0, 9);
        }
        if (!cut || gone) continue;
        // (a stream of sparks off the blade, that falls behind as the craft flies on)
        const spot = along(p, n, -size * 0.9),
          slot = Math.floor(G.now * 30) + i * 7,
          flick = 0.45 + 0.55 * n1(slot);
        flare(spot, Math.max(q.r * 0.75, off(spot) * 0.017) * flick, saw, own(q, 1.3, 1.1), 0.35);
        if (i < 2) heroLamp(along(spot, n, size * 3), q.r * 2.6, saw, 1.6 * flick);
        for (let j = 0; j < 12; j++) {
          const beat = G.now * 2.7 + j / 12 + i * 0.3,
            h = beat % 1,
            w = way(Math.floor(beat) * 3 + i, j),
            d = unit(-q.f.x * (0.5 + h) + w.x * 0.75, -q.f.y * (0.5 + h) + w.y * 0.75, -q.f.z * (0.5 + h) + w.z * 0.75 + 0.35 - h * 0.6);
          spark(along(spot, d, q.r * 1.9 * h * (0.5 + 0.7 * n1(j, 6))), d, q.r * 0.24 * (1 - 0.6 * h), Math.max(q.r * 0.024, off(spot) * 0.0006), h < 0.4 ? [1, 0.8, 0.45] : saw, 1.8 * (1 - h));
        }
        for (let j = 0; j < 3; j++) {
          const h = (t * 1.1 + j / 3 + i * 0.2) % 1;
          puff(along(along(spot, q.f, -q.r * 3 * h), q.u1, q.r * 0.3 * h), q.r * (0.07 + 0.36 * h), [0.24, 0.22, 0.2], 0.6 * sin(h * Math.PI), i * 3 + j, 0.92);
        }
      }
    }
  },

  SF_CLOUD: {
    placed: true,
    tail: 0.5,
    on: s => say(s, 'cloud'),
    draw(s, t, left, b) {
      const R = SF_HERO_RULES.SF_CLOUD,
        c = [0.58, 0.26, 1];
      if (t < R.dur && !s.u.dead && seen(s.u)) {
        // what lays it: vents at its tail, and grains running back over its hull
        const k = clamp(t / 0.2) * clamp((R.dur - t) / 0.3),
          P = [0, 0.4, 0.8, 1.3, 2].map((q, i) => b.at(-b.L * 0.9 - b.r * 2 * q, sin(t * 9 + i) * b.r * 0.12 * q, cos(t * 7 + i) * b.r * 0.12 * q));
        flare(b.at(-b.L * 0.95, 0, 0), b.r * 1.6, c, own(b, 0.8, 0.06) * k, 0.3);
        G.light.band(P, q => b.r * (0.18 + 0.75 * q), q => own(b, 0.95, 0.3) * k * (1 - q), c, BAND.vapour, t * 9, b.r * 0.5);
        G.light.skin(s.u, c, own(b, 0.6, 0.07) * k, SKIN.energy, -t * 2, { rim: 2.5 });
        heroLamp(b.at(-b.L * 1.3, 0, 0), b.r * 5, c, own(b, 0.9, 0.03) * k);
      }
      const A = s.e.at2 || [],
        // lightning inside it, in three places at a time, each a flicker or two and then dark
        bolts = [0, 1, 2].map(i => {
          const h = G.now * (1.7 + 0.5 * i) + i * 0.43 + s.seed,
            n = Math.floor(h) * 2 + i,
            q = h % 1,
            at = Math.floor(n1(n, 6) * A.length),
            on = n1(n, 5) > 0.2 && t > at * R.every + 0.5 ? clamp(1 - q * 3.2) ** 1.6 + 0.8 * clamp(1 - Math.abs(q - 0.38) * 7) : 0,
            a = A[at],
            z = A[at - 1] || a;
          return { n, at, on, p: a && along({ x: mix(a[0], z[0], n1(n, 7)), y: mix(a[1], z[1], n1(n, 7)), z: mix(a[2], z[2], n1(n, 7)) }, way(n, 8), R.size * 0.4) };
        });
      // (when they go off together they share the light: from far off the whole cloud would turn white)
      const all = Math.max(1, bolts.reduce((v, f) => v + f.on, 0));
      for (const f of bolts) f.on /= all;
      const flash = bolts.some(f => f.on);
      A.forEach((q, i) => {
        const age = t - i * R.every,
          // (it is there to see from the moment it hurts until it no longer does)
          k = age < 0 ? 0 : clamp(0.55 + age / 0.25) * clamp((R.hang + 0.5 - age) / 1.4),
          fresh = clamp(1 - age / 0.7) ** 1.5;
        if (k <= 0 || !ahead({ x: q[0], y: q[1], z: q[2] }, R.size * 2.5)) return;
        // (each puff and spark along the way back to the one before, so that it is one cloud, full at both its ends)
        const nx = A[i - 1] || q,
          on = h => ({ x: mix(q[0], nx[0], h), y: mix(q[1], nx[1], h), z: mix(q[2], nx[2], h) }),
          // (thin round whoever is in it: they see out)
          away = off(on(0)),
          open = away > R.size * 6,
          // (and before the pilot who laid it, thin about where they aim)
          sight = p => {
            const d = off(p) || 1,
              c = ((p.x - G.eye.x) * G.way.x + (p.y - G.eye.y) * G.way.y + (p.z - G.eye.z) * G.way.z) / d;
            return b.mine && G.r.chase?.on ? mix(1, 0.3, clamp((c - 0.95) / 0.04)) : 1;
          },
          thin = p => (open ? 1 : clamp((off(p) - R.size * 0.7) / (R.size * 1.8), 0.05, 1)) * sight(p),
          near = clamp(1.4 - away / 1500),
          far = clamp((away - 300) / 500),
          eye = unit(G.eye.x - q[0], G.eye.y - q[1], G.eye.z - q[2]);
        for (let j = 0; j < 20; j++) {
          // a heart near black, and billows folding over it, pale on top and dark beneath, torn thin out to where it still
          // hurts; the lightning shows them from within. (Those on its far side are fainter: they are not put in order.)
          const o = puffOf(i, j),
            w = o.w,
            heart = j < 5,
            turn = G.now * o.turn,
            ct = cos(turn),
            st = sin(turn),
            rim = heart ? 0 : (j - 5) / 14,
            out = R.size * (heart ? 0.34 : 0.6 + 0.52 * rim) * (0.55 + 0.45 * ease(age / 0.6)),
            m = along(on(o.back), { x: w.x * ct - w.y * st, y: w.x * st + w.y * ct, z: w.z * 0.9 }, out),
            lit = !flash ? 0 : 0.8 * bolts.reduce((v, f) => (f.on ? v + f.on * exp(-((m.x - f.p.x) ** 2 + (m.y - f.p.y) ** 2 + (m.z - f.p.z) ** 2) / (R.size * 0.7) ** 2) : v), 0),
            h = heart ? 0 : clamp(0.42 + 0.62 * ((m.z - q[2]) / out)) ** 1.6, // (how far up it is)
            face = ((m.x - q[0]) * eye.x + (m.y - q[1]) * eye.y + (m.z - q[2]) * eye.z) / out,
            back = clamp(0.75 + face * 0.9, 0.12, 1),
            // (its outline glows, whatever is behind it, and so does the gas just let go: whoever is near has to see it)
            edge = heart ? 0 : (1 - Math.min(1, Math.abs(face))) ** 1.5 * (0.25 + 0.75 * rim) * (0.7 + 0.6 * o.edge),
            v = (heart ? 0.04 : 0.085 + 0.6 * h * (0.6 + 0.6 * o.top)) + (heart ? 0.3 * fresh : 0.24 + 0.1 * far + 1.05 * edge + 0.6 * fresh) + (heart ? 1.2 : 2.6 + 0.8 * far) * lit;
          G.smoke.add(m.x, m.y, m.z, R.size * (heart ? 0.54 : 0.35 + 0.31 * o.size) * (0.5 + 0.5 * ease(age / 0.9)), (0.46 + 0.2 * lit) * v, (0.2 + 0.25 * lit + 0.1 * edge) * v, (0.9 + 0.2 * lit) * v, (heart ? 0.6 : mix(0.75, mix(0.42, 0.62, far), rim) * Math.max(back, 0.7 * edge)) * k * thin(m), CELL.smoke + ((i + j) & 3), o.roll + age * 0.17 * (j % 2 ? 1 : -1), 1, 0.93);
        }
        // light within it, and wisps that wind through it
        const mid = on(0.5);
        glow(mid, R.size * 1.25, [0.42, 0.2, 0.95], (0.16 + 0.05 * sin(G.now * 1.3 + i * 1.7) + 0.35 * fresh) * k * thin(mid));
        for (let j = i % 2; j < 2; j += 2) {
          const P = [];
          for (let h = 0; h <= 8; h++) {
            const g = h * 0.24 + G.now * (0.35 + 0.2 * j) + i * 2.1 + j * Math.PI,
              r = R.size * (0.4 + 0.2 * sin(h * 0.6 + i + G.now * 0.3)),
              m = on(h / 8);
            P.push({ x: m.x + cos(g) * r, y: m.y + sin(g) * r, z: m.z + sin(g * 0.7 + j) * r * 0.6 });
          }
          const wide = h => R.size * (0.05 + 0.13 * sin(h * Math.PI)),
            whole = unfolded(P, wide);
          G.light.band(P, wide, h => 0.2 * k * sin(h * Math.PI) * thin(mid) * whole[Math.round(h * 8)], [0.5, 0.26, 0.85], BAND.vapour, G.now, 22);
        }
        for (const f of bolts) {
          if (f.at !== i || f.on < 0.05) continue;
          const e = along(on(n1(f.n, 9)), way(f.n, 10), R.size * 0.8);
          glow(f.p, R.size * 0.75, [0.66, 0.42, 1], 0.5 * f.on * k * near * thin(f.p));
          arc(f.p, e, f.n * 5 + Math.floor(G.now * 24), Math.max(0.6, off(f.p) * 0.005), [0.84, 0.68, 1], 1.4 * f.on * k * thin(f.p), R.size * 0.3);
          arc(f.p, along(f.p, way(f.n, 11), R.size * 0.7), f.n * 7 + Math.floor(G.now * 24), Math.max(0.4, off(f.p) * 0.004), [0.84, 0.68, 1], 0.9 * f.on * k * thin(f.p), R.size * 0.22);
          heroLamp(f.p, R.size * 3, [0.7, 0.45, 1], 2.2 * f.on * k);
        }
        // the grains that do the harm, glittering all through it
        for (let j = 0; j < 14; j++) {
          const shine = Math.max(0, sin(G.now * (2.5 + 5 * n1(j, 16)) + j * 3)) ** 5;
          if (shine <= 0.06) continue;
          const w = way(i * 31 + j, 12),
            g = G.now * (0.3 + 0.4 * n1(j, 13)),
            r = R.size * (0.15 + 0.85 * n1(j, i + 14)),
            m = on(n1(j, 15)),
            p = { x: m.x + (w.x * cos(g) - w.y * sin(g)) * r, y: m.y + (w.x * sin(g) + w.y * cos(g)) * r, z: m.z + w.z * r * 0.8 };
          glow(p, 1 + 1.2 * shine, [0.86, 0.62, 1], 0.45 * shine * k * near * thin(p)); // (far off they would run together to one light)
        }
      });
      // and what they do to a craft that flies in
      const reach = A.reduce((v, q) => Math.max(v, len(q[0] - A[0][0], q[1] - A[0][1], q[2] - A[0][2])), 0) + R.size;
      for (const o of G.world.units) {
        if (!A.length || !o.isFighter || o.dead || o.player.team === s.u.player.team || len(o.x - A[0][0], o.y - A[0][1], (o.z || 0) - A[0][2]) > reach + (o.hitRadius || 0)) continue;
        if (!A.some((q, i) => t > i * R.every && t < i * R.every + R.hang && len(o.x - q[0], o.y - q[1], (o.z || 0) - q[2]) < R.size + (o.hitRadius || 0))) continue;
        const q = body(o),
          slot = Math.floor(G.now * 15);
        G.light.skin(o, [0.75, 0.42, 1], own(q, 1, 0.7), SKIN.static, G.now, { rim: 2 });
        for (let i = 0; i < 3; i++) if (n1(slot, i + o.id) > 0.4) hullArc(q, slot * 3 + i + o.id, q.r * 0.04, [0.8, 0.55, 1], 0.9);
      }
    }
  }
};

// Whether p is a torpedo or missile (one that flies straight is not marked as such in every game), or the ability's own.
const ordnance = (p, def) => p.missile || /TORP|MISS|ROCK/i.test(p.def?.name || '') || (!!p.def && p.def.name?.toUpperCase() === (def?.node?.val?.('Projectile_Types_Override') || '').toUpperCase());
// A way across `f`, turned `a` round it, `r` long.
function way0(f, a, r) {
  const h = len(f.x, f.y) || 1,
    sx = -f.y / h,
    sy = f.x / h;
  return { x: (sx * cos(a) - f.z * sy * sin(a)) * r, y: (sy * cos(a) + f.z * sx * sin(a)) * r, z: h * sin(a) * r };
}
// Where a craft's guns end, and its wingtips, on its own model (or about where they would be).
function muzzles(u) {
  const own = u.weapon?.muzzles?.length ? u.weapon.muzzles : (u.hardpoints || []).filter(h => h.isWeapon && h.fireLocal?.length && !/TORP|MISSILE/i.test(h.proj?.name || '')).flatMap(h => h.fireLocal);
  const r = clamp(u.visualRadius || 8, 5, 40);
  return own.length ? own.slice(0, 4) : [-1, 1].map(s => ({ x: r * 0.7, y: s * r * 0.4, z: 0 }));
}
function wingtips(u, r) {
  const m = muzzles(u),
    wide = Math.max(r * 0.55, ...m.map(p => Math.abs(p.y)));
  return [-1, 1].map(s => ({ x: -r * 0.15, y: s * Math.min(wide * 1.1, r), z: 0 }));
}

// Flares: three spreads of burning lures thrown out behind, at the craft's own speed at first, each falling away on a trail of smoke.
function flares(s, t, left, b) {
  s.lures ||= [];
  const spread = Math.floor(t / 4),
    c = [1, 0.62, 0.28];
  if (left > 0 && t % 4 < 0.75 && s.lures.filter(l => l.s === spread).length < Math.min(8, Math.floor((t % 4) / 0.09) + 1)) {
    const i = s.lures.length,
      side = i % 2 ? 1 : -1,
      from = b.at(-b.r * 0.5, side * b.r * 0.3, 0),
      to = b.at(b.r * (n1(i) * 3 - 0.5), side * b.r * (2.5 + 2.5 * n1(i, 1)), b.r * (n1(i, 2) * 3 - 1.8)),
      d = len(to.x - from.x, to.y - from.y, to.z - from.z) || 1,
      v = 55 + 30 * n1(i, 3);
    if (i && i % 8 === 0) say(s, 'flares', 0.8);
    // (thrown forward at the pace of the craft, and slow to lose it: the spread hangs about it, in its pilot's view and an
    // onlooker's, for as long as it burns, and is not left behind in a second)
    const go = s.u.speed || 0;
    s.lures.push({ s: spread, i, t: G.now, ...from, vx: ((to.x - from.x) / d) * v, vy: ((to.y - from.y) / d) * v, vz: ((to.z - from.z) / d) * v, gx: b.f.x * go, gy: b.f.y * go, gz: b.f.z * go });
  }
  let lamps = 0;
  for (const l of s.lures) {
    const age = G.now - l.t;
    if (age > 3.6) continue;
    const at = q => {
      const m = (1 - exp(-q * 1.1)) / 1.1;
      return { x: l.x + l.vx * m + l.gx * q * (1 - 0.05 * q), y: l.y + l.vy * m + l.gy * q * (1 - 0.05 * q), z: l.z + l.vz * m + l.gz * q * (1 - 0.05 * q) - 5 * q * q };
    };
    const burn = clamp((3 - age) / 0.7),
      p = at(Math.min(age, 3)),
      w = 0.8 + 0.2 * sin(G.now * 50 + l.i * 3) * n1(Math.floor(G.now * 30), l.i);
    // the smoke first, warm where the fire still lights it
    const P = [];
    for (let i = 12; i >= 0; i--) {
      const q = age - i * 0.11;
      if (q >= 0) P.push(at(Math.min(q, 3)));
    }
    if (P.length > 1) {
      const n = P.length - 1,
        end = clamp((3.6 - age) / 1.2);
      G.light.band(P, k => 0.6 + 3.4 * (1 - k) * (n / 12), k => 0.7 * end * clamp(k * 1.6) * clamp((1 - k) * 6 + 0.3), [0.62, 0.56, 0.52], BAND.smoke, G.now * 0.4 + l.i, 6);
      G.light.band(P.slice(-4), k => 0.4 + 0.9 * k, k => 0.9 * burn * k * k, c, BAND.plasma, G.now * 4, 4);
    }
    if (burn <= 0) continue;
    // then the fire: a white heart that spits
    flare(p, Math.max(9, off(p) * 0.014) * w, c, 1.15 * burn, 0.8);
    glow(p, Math.max(8, off(p) * 0.008), c, 0.22 * burn);
    if (burn > 0.3 && lamps < 3) (lamps++, heroLamp(p, 90, c, 1.5 * w * burn));
    for (let j = 0; j < 5; j++) {
      const beat = G.now * 3.3 + j / 5 + l.i * 0.13,
        h = beat % 1,
        d = way(Math.floor(beat) + l.i * 9, j);
      spark({ ...along(p, d, 4.5 * h), z: p.z + d.z * 4.5 * h - 2.2 * h * h }, d, 0.75 * (1 - h), 0.1, [1, 0.82, 0.5], 1.3 * (1 - h) * burn);
    }
  }
}

// A Seismic Charge's blast. A small, very bright flash with a level streak of light through it, and at once a sheet of light
// as thin as a blade, that spreads at the pace its damage does: a line across the view from the side, a disc of fine streaks
// from above. Every rock it goes through is cut along it and throws off stone and dust, and a craft it reaches has the line
// of its front run over its hull. Its plane leans the way the craft that dropped it was rolled, a little: what it hurts is
// a ball about it, so that takes nothing from what the plane tells.
const SILENT = 0.13, // (the flash itself makes no sound: that comes as the sheet leaves it, this much later)
  LEAN = 0.2, // (the most it leans, 0.2 being about 11 degrees)
  STONE = [0.36, 0.29, 0.24];
function seismic(q) {
  const t = G.now - q.at,
    spread = q.radius / q.wave,
    c = [0.16, 0.46, 1],
    pale = [0.62, 0.84, 1],
    p = { x: q.x, y: q.y, z: q.z || 0 };
  if (!q.told) startSeismic(q, t, p);
  if (!q.heard && t >= SILENT) {
    q.heard = true;
    if (t < 1) q.ring = heroBlast(G.world.audio, q);
  }
  if (t < SILENT + 3.2) q.ring?.();
  const n = q.n,
    k = t / spread,
    // (as far as its damage is; from there it slows, and drifts on a little as it goes out)
    r = k < 1 ? q.wave * t : q.radius * (1 + 0.07 * (1 - exp((1 - k) / 0.09))),
    far = off(p),
    to = unit(G.eye.x - p.x, G.eye.y - p.y, G.eye.z - p.z),
    tall = Math.abs(to.x * n.x + to.y * n.y + to.z * n.z), // how far above it the eye is: 0 sees it edge on
    dim = clamp(far / 170, 0.25, 1) * (0.4 + 0.6 * SF_PREFS.flash); // (never a white screen for one right by it)
  // the flash: over in an instant, its streak a little later
  if (t < 0.34) {
    const f = clamp(1 - t / 0.13),
      s = clamp(1 - t / 0.34);
    flare(p, 36 + 26 * f, pale, (1.5 * f + 0.5 * s * s) * dim, 1);
    G.light.front(p, 330 * (0.6 + 0.4 * ease(t / 0.1)), null, pale, 0.9 * SF_PREFS.flash * s * s * dim, FRONT.flare, G.now, 1.4, 0.3);
  }
  heroLamp(p, 380, c, 2.6 * clamp(1 - t / 0.8) ** 1.5);
  // the sheet, its slim rim, and the line that both are from the side
  const fade = k < 1 ? 1 : clamp(1 - (k - 1) / 0.95) ** 1.3;
  if (fade > 0 && r > 1) {
    G.light.front(p, r / 0.86, n, c, fade * mix(1.25, 0.95, clamp(k)) * dim, FRONT.seismic, k, clamp(clamp(Math.abs(far - r) * 0.03, 0.2, 1.6) / r, 0.0008, 0.2), q.seed * 0.13);
    const rim = k < 1 ? 1 : clamp(1 - (k - 1) / 0.35),
      side = clamp(1 - tall / 0.16) ** 1.5,
      h = len(to.x, to.y) || 1,
      w = { x: -to.y / h, y: to.x / h, z: 0 }, // (across the view)
      s = w.x * n.x + w.y * n.y,
      d = unit(w.x - n.x * s, w.y - n.y * s, -n.z * s),
      de = d.x * q.e.x + d.y * q.e.y + d.z * q.e.z,
      dg = d.x * q.g.x + d.y * q.g.y + d.z * q.g.z,
      part = (k - 0.86) * 2.2;
    if (rim > 0) {
      const m = clamp(Math.round(Math.sqrt(r) * 5), 28, 90),
        P = [];
      for (let i = 0; i <= m; i++) {
        const a = (i / m) * TAU;
        P.push(along(along(p, q.e, cos(a) * r), q.g, sin(a) * r));
      }
      P[m] = P[0];
      G.light.band(P, () => 0.5, h => {
        // (parted into arcs as it goes; from the side, where it is a line, thin at both its ends)
        const v = sin(h * TAU * 7 + q.seed) * sin(h * TAU * 3),
          end = (cos(h * TAU) * de + sin(h * TAU) * dg) ** 2;
        return rim * (0.3 + 0.5 * side) * (0.55 + 0.45 * v) * clamp((0.5 + 0.5 * v - part) * 3 + 0.5) * (1 - 0.95 * side * end * end);
      }, pale, BAND.arc, t);
      // (its light runs over the hulls it passes)
      const e = unit(G.eye.x - p.x - n.x * tall * far, G.eye.y - p.y - n.y * tall * far, 0);
      heroLamp(along(p, e, r), 120, c, 1.6 * rim);
    }
    if (side > 0.02) {
      const glowing = side * fade * dim * (1 - 0.45 * clamp(k));
      spark(p, d, r, 0.45, pale, 1.5 * glowing);
      spark(p, d, r * 0.8, 2.4, c, 0.4 * glowing);
    }
    // streaks torn out along it, fastest at first
    for (let i = 0; i < 26; i++) {
      const a = n1(q.seed + i, 3) * TAU,
        h = clamp(k * (0.75 + 0.25 * n1(i, 4)) + 0.02),
        d = unit(q.e.x * cos(a) + q.g.x * sin(a), q.e.y * cos(a) + q.g.y * sin(a), q.e.z * cos(a) + q.g.z * sin(a)),
        l = Math.min(r * 0.4, (26 + 40 * n1(i, 5)) * (1.3 - 0.8 * clamp(k)));
      if (r > 8 && k < 0.6) spark(along(p, d, r * h * 0.985 - l), d, l, 0.7, pale, 0.42 * (1 - k / 0.6) * dim);
    }
  }
  // what it cuts
  if (t < spread + 3.2) {
    const cut = { p, n, t, wave: q.wave, far: q.radius, keep: 1 };
    for (const u of q.fields) if (!u.dead) G.light.skin(u, c, 1, SKIN.cut, t, { cut });
  }
  if (k < 1)
    for (const u of G.world.units) {
      if (u.dead || u.hyper || u.player?.id < 0) continue;
      const d = len(u.x - p.x, u.y - p.y, (u.z || 0) - p.z),
        w = (u.visualRadius || u.hitRadius || 10) + 24;
      if (Math.abs(d - r) < w && seen(u)) G.light.skin(u, pale, u.id === G.world.possessedEntityId ? 0.7 : 1.1, SKIN.cut, t, { cut: { p, n, t, wave: q.wave, far: q.radius, keep: 0.6 } });
    }
  for (const o of q.stones) cutStone(q, o, t - o.at, t, pale);
  return t < spread + 6.5;
}
// Its first frame here: what it sounds like, how its plane lies, and the rocks in its way.
function startSeismic(q, t, p) {
  q.told = true;
  q.seed = (Math.abs(q.x * 0.37 + q.y * 0.73) % 97) | 0;
  if (t < 1) {
    const d = off(q);
    if (d < 1200) G.r.chase?.addShake?.(0.7 * (1 - d / 1200));
  }
  // (the way its craft was rolled as it let go of it; for one that came in later, some way of its own)
  let lean = null;
  for (const s of G.world.heroShows?.values() || []) if (s.e.k === 'HARMONIC_BOMB' && len(s.e.x - q.x, s.e.y - q.y) < 5) lean = s.up;
  lean ||= { x: cos(q.seed), y: sin(q.seed), z: 1 };
  const l = Math.max(1, len(lean.x, lean.y) / LEAN);
  q.n = unit(lean.x / l, lean.y / l, 1);
  q.e = unit(q.n.z, 0, -q.n.x);
  q.g = { x: q.n.y * q.e.z - q.n.z * q.e.y, y: q.n.z * q.e.x - q.n.x * q.e.z, z: q.n.x * q.e.y - q.n.y * q.e.x };
  // each rock its plane goes through, and when; the nearest and largest first
  const near = o => len(o.x - q.x, o.y - q.y, (o.z || 0) - p.z) - (o.visualRadius || o.hitRadius || 0) < q.radius;
  q.fields = G.world.units.filter(u => u.obj && !u.dead && (u.type?.bool('Is_Asteroid_Field') || (u.player?.id < 0 && u.hitRadius > 0)) && near(u));
  const cut = (G.world.sfScenery || [])
    .filter(near)
    .map(o => ({ x: o.x, y: o.y, z: o.z || 0, r: (o.hitRadius || 14) * 0.6 }))
    .concat(q.fields.flatMap(u => (u.type.bool('Is_Asteroid_Field') ? stonesOf(u.obj) : [{ x: u.x, y: u.y, z: u.z || 0, r: u.hitRadius * 0.7 }]).map(o => ({ ...o, of: u }))))
    .map((o, i) => {
      const x = o.x - p.x,
        y = o.y - p.y,
        z = o.z - p.z,
        d = len(x, y, z);
      return { ...o, i, h: x * q.n.x + y * q.n.y + z * q.n.z, d, at: Math.max(0, d - o.r * 0.7) / q.wave, out: unit(x, y, z) };
    })
    .filter(o => o.r > 3 && o.d - o.r < q.radius && Math.abs(o.h) < o.r * 0.95);
  // (only a field with a rock that it cuts is lit)
  q.fields = q.fields.filter(u => cut.some(o => o.of === u));
  q.stones = cut.sort((a, b) => a.d - a.r * 3 - (b.d - b.r * 3)).slice(0, 26);
  q.own = q.fields.some(u => G.light.stoneOf(u.obj)) ? 1 : 0;
  q.each = q.stones.length > 14 ? 20 : 28;
}
// One rock that the sheet went through `e` seconds ago: stone that breaks off along the cut and drifts apart, tumbling, lit
// blue while the sheet is there; and dust that hangs.
function cutStone(q, o, e, t, pale) {
  if (e < 0 || e > 5.5 || off(o) > 3200) return;
  const n = q.n,
    wide = Math.sqrt(Math.max(0, o.r * o.r - o.h * o.h)),
    mid = along(o, n, -o.h), // (the middle of the cut)
    end = clamp((5.5 - e) / 1.6),
    lit = exp(-Math.max(0, t - 0.5) * 1.3);
  if (e < 0.5) {
    // the flash of the cut itself, and sparks along it
    const f = 1 - e / 0.5;
    for (let i = 0; i < 9; i++) {
      const a = n1(o.i, i) * TAU,
        d = unit(q.e.x * cos(a) + q.g.x * sin(a) + o.out.x * 0.6, q.e.y * cos(a) + q.g.y * sin(a) + o.out.y * 0.6, (n1(i, o.i) - 0.5) * 0.5);
      spark(along(mid, d, wide * (0.95 + 1.1 * ease(e / 0.5))), d, 2 + o.r * 0.12 * f, 0.22, pale, 1.1 * f);
    }
  }
  for (let i = 0; i < q.each; i++) {
    const s = o.i * 17 + i,
      a = ((i + n1(s, 1) * 0.8) / q.each) * TAU,
      over = i % 2 ? 1 : -1, // (above the cut or below it)
      d = unit(q.e.x * cos(a) + q.g.x * sin(a), q.e.y * cos(a) + q.g.y * sin(a), q.e.z * cos(a) + q.g.z * sin(a)),
      size = o.r * (0.05 + 0.25 * n1(s, 2) ** 3) * (1 - 0.25 * (1 - end)),
      gone = (1 - exp(-e * 1.5)) / 1.5 + e * 0.12, // (thrown hard, then drifting)
      v = o.r * (0.25 + 1.1 * n1(s, 3) ** 2) + 3,
      at = wide * (0.88 + 0.1 * n1(s, 4)),
      z = {
        x: mid.x + d.x * (at + v * gone) + o.out.x * v * 0.7 * gone + n.x * over * (size * 0.5 + v * 0.55 * gone),
        y: mid.y + d.y * (at + v * gone) + o.out.y * v * 0.7 * gone + n.y * over * (size * 0.5 + v * 0.55 * gone),
        z: mid.z + d.z * (at + v * gone) + o.out.z * v * 0.7 * gone + n.z * over * (size * 0.5 + v * 0.55 * gone)
      };
    // (its cut side faces the cut at first, then it tumbles)
    const w = way(s, 60),
      b = e * (0.5 + 2 * n1(s, 5)),
      spun = x => {
        const h = cos(b),
          j = sin(b),
          m = (w.x * x.x + w.y * x.y + w.z * x.z) * (1 - h);
        return { x: x.x * h + (w.y * x.z - w.z * x.y) * j + w.x * m, y: x.y * h + (w.z * x.x - w.x * x.z) * j + w.y * m, z: x.z * h + (w.x * x.y - w.y * x.x) * j + w.z * m };
      },
      axis = (x, l) => {
        const y = spun(x);
        return { x: y.x * l, y: y.y * l, z: y.z * l };
      };
    G.light.rock(z, axis(q.e, size * (0.8 + 0.6 * n1(s, 6))), axis(q.g, size * over * -(0.7 + 0.5 * n1(s, 7))), axis(n, size * -over), STONE, end * clamp(e / 0.05), s % 31, 0.8 * exp(-e * 2.4), [-n.x * over, -n.y * over, -n.z * over, 0.9 * lit], q.own);
    if (i % 3 === 0) {
      // (dust along the cut, a flat bank of it that thickens, then thins)
      const g = at + o.r * 0.55 * ease(e / 2.2) * (0.4 + n1(s, 9)),
        y = { x: mid.x + d.x * g + o.out.x * v * 0.4 * gone, y: mid.y + d.y * g + o.out.y * v * 0.4 * gone, z: mid.z + d.z * g + o.out.z * v * 0.4 * gone + n.z * over * o.r * 0.1 * ease(e / 2) };
      puff(y, o.r * (0.14 + 0.5 * ease(e / 2.8)), [0.4 + 0.1 * lit, 0.37 + 0.22 * lit, 0.35 + 0.5 * lit], 0.55 * end * clamp(e / 0.12) * (1 - 0.7 * clamp(e / 5)), s, 0.8);
    }
  }
}

// The battle's time, run on between its steps, so that what is drawn moves on every frame.
const CLOCK = { world: null, at: 0, real: 0, now: 0 };
function clock(world) {
  const at = heroNow(world),
    real = performance.now() / 1000;
  if (CLOCK.world !== world || Math.abs(at - CLOCK.at) > 0.5) Object.assign(CLOCK, { world, at, real, now: at });
  else if (at !== CLOCK.at) Object.assign(CLOCK, { at, real });
  return (CLOCK.now = Math.max(CLOCK.now, at + Math.min(1 / 30, Math.max(0, real - CLOCK.real))));
}

// (those with a field round the hull)
const WORN = new Set(['INVULNERABILITY', 'STEALTH', 'SENSOR_JAMMING', 'SF_SHIELD']);

// Every Hero ability on show, each frame (render.js, before the glows are sent).
export function drawHeroFx(r, world, eye) {
  if (!world?.starfighterMode || !r.sfFx) return r.sfHeroLight?.clear();
  const L = (r.sfHeroLight ||= new HeroLight(r.scene)),
    shows = (world.heroShows ||= new Map());
  heroWarm(world.audio);
  G.r = r;
  G.world = world;
  G.eye = eye;
  const M = r.camera.matrixWorld.elements;
  G.way = { x: -M[8], y: -M[9], z: -M[10] };
  G.light = L;
  G.now = clock(world);
  G.smoke = r.sfFx.smoke;
  G.glow = r.sprites;
  L.begin(eye, r.chase?.inCockpit ? world.possessedEntityId : -1);
  for (const u of world.units) {
    // (one in eight a frame: it is only to have their skins made in time)
    if ((u.id + L.frame) % 8 === 0 && u.isFighter && !u.dead && u.abilities?.some(st => WORN.has(st.def.kind))) L.ahead(u);
    const list = u.sfHeroOn;
    if (!list?.length || u.dead) continue;
    for (const e of list) {
      const id = `${u.id}|${e.k}|${e.at.toFixed(2)}`,
        had = shows.get(id);
      if (had) had.e = e;
      else if (LOOK[e.k]) {
        const s = { id, u, e, def: u.abilities?.find(st => st.def.kind === e.k)?.def, seed: u.id * 7 + Math.floor(e.at * 10), hits: new Map(), from: { x: u.x, y: u.y, z: u.z || 0 }, way: body(u).f };
        shows.set(id, s);
        // (one that began a while ago is only drawn: this page has just come in)
        if (G.now - e.at < 1) {
          const own = s.def?.sfOwn;
          LOOK[e.k].on?.(s);
          if (own) {
            sayOwn(u, own.on);
            if (own.target) sayOwn(u, own.target, e.to?.[0] || u);
          }
        }
      }
    }
  }
  for (const [id, s] of shows) {
    const look = LOOK[s.e.k],
      over = !look.placed && (s.u.dead || !s.u.sfHeroOn?.some(e => e.k === s.e.k && e.at === s.e.at)) && G.now < s.e.till;
    if (over) s.e = { ...s.e, till: G.now };
    const left = s.e.till - G.now;
    if (left <= 0 && !s.ended) {
      s.ended = true;
      look.end?.(s);
      const own = s.def?.sfOwn;
      if (own && !s.u.dead) sayOwn(s.u, own.off);
    }
    if (left < -(look.tail || 0)) {
      shows.delete(id);
      continue;
    }
    const b = body(s.u);
    if (!look.placed && off(b) > FAR) continue;
    if (!look.placed && !look.hidden && left > 0 && !seen(s.u)) continue;
    look.draw(s, G.now - s.e.at, left, b);
  }
  if (world.seismicBlasts?.length) world.seismicBlasts = world.seismicBlasts.filter(seismic);
  // (what the air of a planet has of such light and smoke: sfair.js)
  if (r.sfLandView?.world === world) r.sfLandView.air.bands(L);
  L.end();
}
