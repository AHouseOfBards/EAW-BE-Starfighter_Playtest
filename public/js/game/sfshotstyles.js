// How a mod's shots look in the Starfighter modes (ours). Some mods draw their shots as particle effects alone, made for
// the RTS's distance and speed: at a pilot's distance, and as fast as these modes fly them, they fall behind the shot or
// are specks. Such a source describes its shots instead (sffactions.js shotStyles and hitFlashes), and they are drawn here
// from the renderer's own glow and bolt batches: a streak, a glow at its head, a flash at the gun, a trail that stays
// behind it, the line a shell leaves from gun to target, and a flash where it lands.
//
// A style: color [r, g, b]; len and width of the streak (world units; len 0 draws none); glow, the size of the light at
// its head, with glowColor and core (the white-hot middle's size); muzzle { size, secs, color }; trail { secs, width,
// color, wave }: wave is how far it wanders, for plasma; wake, the seconds the whole line from gun to target stays lit.
// A bullet has a tracer instead of all that: tracer { wide, long, rounds, apart, stray }, a white-hot thread in the style's
// color with a tail that thins out behind it (sfbolts.js), `wide` its half width. A gun faster than the battle counts its
// shots one by one (each stands for a burst) shows `rounds` of them to a shot, `apart` units behind each other and up to
// `stray` off its line. Those are only seen: the one in front is the shot.
// A style's `EMPIRE` (or another side's name) takes its place for that side's shots.
import { meshHitNormal, solidOf } from './collmesh.js';
import { SF_SOURCES, sfSource } from './sffactions.js';

const TRAIL_POINTS = 22;
// how many trails there can be: past this a new missile flies without one
const TRAILS = 220;
// a missile's or torpedo's glowing tail (tail, below): its points, and how many tails there can be
const TAIL_POINTS = 12,
  TAILS = 500;
const FLASHES = 400;
// how many shots at once can have more rounds than one, and the sparks of a bullet's hit
const BURSTS = 900,
  // (a bullet's: how far its color is driven, and its least half width and length by its distance)
  HOT = 1.45,
  LEAST_WIDE = 0.0026,
  LEAST_LONG = 0.013;
const SPARKS = 5;
// No flash is wider than this share of its distance: one on the pilot's own craft, or on a hull they skim, would blind them.
export const FLASH_NEAR = 0.22;
// The same for a shot that comes by: its glow, its white core and its streak.
const SHOT_NEAR_GLOW = 0.13,
  SHOT_NEAR_CORE = 0.045,
  SHOT_NEAR_WIDE = 0.05;
// The glow of the pilot's own bolts (not their missiles, which they follow by it) seen from their cockpit: less of the distance, no more than this share of the way from
// the glow to where the craft points, so it never lies over the crosshair, and never under the last.
const OWN_NEAR_GLOW = 0.07,
  OWN_CLEAR = 0.5,
  OWN_LEAST = 0.015;
// the least time (s) between two sounds of the same kind of hit
const SOUND_GAP = 0.15;
// a hit's shot is looked for within this of it, a craft this near it is what was hit, and its hull is looked for along the
// shot's path from this far before it to this far past it (a mod's ship can stop shots well short of the hull one sees, as a Covenant cruiser does)
const SHOT_NEAR = 120,
  CRAFT_NEAR = 25,
  HULL_LOOK = 70,
  HULL_PAST = 450;
// the most of the way to the camera a light is drawn nearer, whatever its size
const LIGHT_NEARER = 0.5;
// further from the camera than this a trail is drawn from every other of its points
const TRAIL_FAR = 5000;
// each piece of a trail reaches this much past its ends, over the next piece's faded tip
const LAP = 0.16;
// how bright a missile's tail is at its head
const TAIL_LIGHT = 0.42;
// the newest end of a trail whose shot is gone fades away over this many of its widths, and is so after this many seconds
// (while the shot is there, its glow hides that end)
const TRAIL_SOFT = 5,
  TRAIL_SOFTENS = 0.15;

// The style of a small missile of a salvo that has its own smoke drawn (sfherofx.js): `k` the size, and no trail.
const SMALL = new Map();
function smaller(s, k) {
  let m = SMALL.get(s);
  if (!m) SMALL.set(s, (m = { ...s, len: s.len * k, width: s.width * k, glow: s.glow * k, core: s.core * k, trail: null, wake: null, muzzle: null }));
  return m;
}

export class ShotStyles {
  constructor() {
    this.clock = 0;
    this.trails = [];
    this.tails = [];
    this.flashes = [];
    this.bursts = [];
    this.world = null;
    this.hits = null;
    this.glow = [0, 0, 0];
  }

  // Starts a frame: `cam` is the camera's place, `cockpit` the id of the craft it sits in (none: -1), `threads` the
  // batch tracers are drawn in, `shade` the dimming under shots over land (sfbolts.js; none: null).
  begin(world, dt, cam, cockpit, threads, shade = null) {
    this.threads = threads;
    this.shade = shade;
    if (this.world !== world) {
      this.world = world;
      this.trails.length = this.tails.length = this.flashes.length = this.bursts.length = 0;
      this.hits = (world?.starfighterMode && SF_SOURCES[sfSource()]?.hitFlashes) || null;
    }
    this.clock += dt;
    this.cam = cam;
    this.cockpit = cockpit;
  }

  styleOf(def, from) {
    const s = def._sfStyle;
    return s[from?.player?.team?.factionName?.toUpperCase()] || s;
  }

  // A shot in flight.
  draw(p, sp, bolts, stamp) {
    const s = p.style || (p.style = p.missile && p.vfx < 0.2 ? smaller(this.styleOf(p.def, p.from), p.vfx) : this.styleOf(p.def, p.from));
    if (p.styled === undefined) {
      p.styled = null;
      const inside = p.from && p.from.id === this.cockpit;
      if (s.muzzle && !inside && p.age < 0.2) this.flash(p.sx, p.sy, p.sz, s.muzzle, s.tracer ? p : null);
      if ((s.trail || s.wake) && this.trails.length < TRAILS) {
        const n = s.trail ? TRAIL_POINTS : 1;
        p.styled = { p, s, stamp, n: 0, at: 0, next: 0, ended: 0, xyzt: new Float32Array(n * 4), x: p.x, y: p.y, z: p.z, seed: Math.random() * 100 };
        this.trails.push(p.styled);
      } else if (s.tracer?.rounds > 1 && this.bursts.length < BURSTS) {
        p.styled = { p, s, stamp, ended: 0, x: p.x, y: p.y, z: p.z, dx: 0, dy: 0, dz: 0, gone: 0, speed: p.speed, seed: Math.random() * 1000 };
        this.bursts.push(p.styled);
      }
    }
    const t = p.styled;
    if (t) {
      t.stamp = stamp;
      t.x = p.x;
      t.y = p.y;
      t.z = p.z;
      if (s.tracer) {
        const k = p.speed > 0 ? 1 / p.speed : 0;
        t.dx = p.vx * k;
        t.dy = p.vy * k;
        t.dz = p.vz * k;
        t.gone = Math.hypot(p.x - p.sx, p.y - p.sy, p.z - p.sz);
        t.speed = p.speed;
      }
      if (s.trail && this.clock >= t.next) {
        this.mark(t);
        t.next = this.clock + s.trail.secs / (TRAIL_POINTS - 2);
      }
    }
    const inv = p.speed > 0 ? 1 / p.speed : 0,
      gone = Math.hypot(p.x - p.sx, p.y - p.sy, p.z - p.sz);
    const own = this.cam && !p.missile && p.from && p.from.id === this.cockpit ? this.ownGlow(p.from, p.x, p.y, p.z) : Infinity;
    this.streak(s, p.x, p.y, p.z, p.vx * inv, p.vy * inv, p.vz * inv, gone, sp, bolts, own);
  }

  // The widest a glow at (x, y, z) may be on a shot of `u`, seen from its own cockpit.
  ownGlow(u, x, y, z) {
    const { cam } = this,
      flat = Math.cos(u.pitch || 0),
      ox = x - cam.x,
      oy = y - cam.y,
      oz = z - cam.z,
      ahead = (ox * Math.cos(u.heading) + oy * Math.sin(u.heading)) * flat + oz * Math.sin(u.pitch || 0),
      far2 = ox * ox + oy * oy + oz * oz,
      far = Math.sqrt(far2);
    return Math.max(OWN_LEAST * far, Math.min(OWN_NEAR_GLOW * far, OWN_CLEAR * Math.sqrt(Math.max(0, far2 - ahead * ahead))));
  }

  // The streak and the light at its head, for a shot that has flown `gone` units (the streak never reaches back past the
  // gun). Ships' bolts sent only to be seen (sffarbolts.js) have no more than this.
  streak(s, x, y, z, dx, dy, dz, gone, sp, bolts, most = Infinity) {
    const c = s.color;
    if (s.tracer) {
      const l = Math.min(s.tracer.long, gone);
      if (l > 1) this.thread(x, y, z, dx, dy, dz, s, l, gone);
      return;
    }
    const l = Math.min(s.len, gone);
    const head = this.cam ? Math.hypot(x - this.cam.x, y - this.cam.y, z - this.cam.z) : Infinity,
      wide = Math.min(s.width, SHOT_NEAR_WIDE * this.nearest(x, y, z, dx, dy, dz, l)),
      glow = Math.min(s.glow || 0, SHOT_NEAR_GLOW * head, most);
    if (this.shade) this.shade.add(x, y, z, dx, dy, dz, Math.max(wide * 1.2, glow * 0.45), Math.max(l, 0.1), s.glowColor || c);
    if (l > 1) bolts.add(x - dx * l, y - dy * l, z - dz * l, x, y, z, wide, c[0], c[1], c[2]);
    if (glow) {
      const g = s.glowColor || c;
      this.light(sp, x, y, z, glow, g[0], g[1], g[2], 1);
      if (s.core) this.light(sp, x, y, z, Math.min(s.core, SHOT_NEAR_CORE * head, most * 0.35), 1, 0.96, 1, 1.2);
    }
  }

  // A round light, `size` across half way. It is drawn as near the camera as it is large, and as much smaller, so it looks
  // the same: a flat disc at its own place is cut off in a straight line wherever a hull or a wing runs through it.
  light(sp, x, y, z, size, r, g, b, a) {
    const { cam } = this;
    let k = 0;
    if (cam) {
      const dx = cam.x - x,
        dy = cam.y - y,
        dz = cam.z - z;
      k = Math.min(LIGHT_NEARER, size / (Math.hypot(dx, dy, dz) || 1));
      x += dx * k;
      y += dy * k;
      z += dz * k;
    }
    sp.add(x, y, z, size * (1 - k), r, g, b, a);
  }

  // How near the camera a streak `l` long that ends at (x, y, z) comes.
  nearest(x, y, z, dx, dy, dz, l) {
    const c = this.cam;
    if (!c) return Infinity;
    const back = Math.max(0, Math.min(l, (x - c.x) * dx + (y - c.y) * dy + (z - c.z) * dz));
    return Math.hypot(x - dx * back - c.x, y - dy * back - c.y, z - dz * back - c.z);
  }

  // One round, `back` units past the gun at most. Far off it keeps a least size in view, or its light would be lost.
  thread(x, y, z, dx, dy, dz, s, l, back) {
    if (!this.threads) return;
    const { wide, apart, long } = s.tracer,
      far = this.cam ? Math.hypot(x - this.cam.x, y - this.cam.y, z - this.cam.z) : 0,
      c = (s.hot ||= s.color.map(v => v * HOT));
    this.threads.add(x, y, z, dx, dy, dz, Math.max(wide, far * LEAST_WIDE), Math.max(l, Math.min(back, far * LEAST_LONG, (apart || long * 2) * 0.6)), c);
  }

  // The rounds behind a shot. Once it has landed (or run out) those still on their way fly on to where it did.
  burst(b) {
    const { long, rounds, apart, stray } = b.s.tracer,
      on = b.ended ? (this.clock - b.ended) * b.speed : 0,
      up = Math.hypot(b.dx, b.dy) || 1,
      sx = -b.dy / up,
      sy = b.dx / up;
    let left = false;
    for (let i = 1; i < rounds; i++) {
      const back = (i + 0.3 * Math.sin(b.seed + i * 5.3)) * apart - on;
      if (back <= 0) continue;
      left = true;
      const l = Math.min(long, b.gone - back);
      if (l <= 1) continue;
      const u = Math.sin(b.seed * 1.7 + i * 2.4) * stray,
        v = Math.cos(b.seed * 2.3 + i * 3.1) * stray;
      this.thread(b.x - b.dx * back + sx * u, b.y - b.dy * back + sy * u, b.z - b.dz * back + v, b.dx, b.dy, b.dz, b.s, l, b.gone - back);
    }
    return left;
  }

  // The glowing tail of a missile or torpedo no style describes, `wide` at its head: a soft ribbon along the way it came,
  // `secs` long, which thins out. (Sparks dropped one a frame, as the strategy game does it, are beads on a string at the
  // speed these modes fly them.)
  tail(p, wide, secs, r, g, b, stamp) {
    let t = p.tailed;
    if (!t) {
      if (this.tails.length >= TAILS) return;
      t = p.tailed = { p, wide, secs, r, g, b, stamp, n: 0, at: 0, next: 0, ended: 0, xyzt: new Float32Array(TAIL_POINTS * 4), x: 0, y: 0, z: 0 };
      this.tails.push(t);
    } else if (t.ended) t.n = t.next = t.ended = 0;
    t.stamp = stamp;
    t.x = p.x;
    t.y = p.y;
    t.z = p.z;
    if (this.clock < t.next) return;
    this.mark(t, TAIL_POINTS);
    t.next = this.clock + secs / (TAIL_POINTS - 2);
  }

  drawTail(t, bolts) {
    const P = t.xyzt,
      at = i => ((t.at - 1 - i + TAIL_POINTS * 2) % TAIL_POINTS) * 4;
    let ax = t.x,
      ay = t.y,
      az = t.z,
      // (the point before that, for the bend)
      ox = ax,
      oy = ay,
      oz = az;
    for (let i = 0; i < t.n; i++) {
      const k = at(i),
        old = (this.clock - P[k + 3]) / t.secs;
      if (old >= 1) break;
      const x = P[k],
        y = P[k + 1],
        z = P[k + 2],
        lit = TAIL_LIGHT * (1 - old) * (1 - old),
        wide = t.wide * (1 - 0.6 * old);
      const lay = (x0, y0, z0, x1, y1, z1) => {
        const lx = (x1 - x0) * LAP,
          ly = (y1 - y0) * LAP,
          lz = (z1 - z0) * LAP;
        bolts.add(x0 - lx, y0 - ly, z0 - lz, x1 + lx, y1 + ly, z1 + lz, wide, t.r * lit, t.g * lit, t.b * lit, 1);
      };
      // where the way bends, in two halves through a point on the curve, so a hard turn has no corners
      const j = i + 1 < t.n ? at(i + 1) : k,
        mx = (9 * (ax + x) - ox - P[j]) / 16,
        my = (9 * (ay + y) - oy - P[j + 1]) / 16,
        mz = (9 * (az + z) - oz - P[j + 2]) / 16,
        off = Math.hypot(mx - (ax + x) / 2, my - (ay + y) / 2, mz - (az + z) / 2);
      if (i && off > t.wide * 0.06) {
        lay(mx, my, mz, ax, ay, az);
        lay(x, y, z, mx, my, mz);
      } else lay(x, y, z, ax, ay, az);
      ox = ax;
      oy = ay;
      oz = az;
      ax = x;
      ay = y;
      az = z;
    }
  }

  mark(t, points = TRAIL_POINTS) {
    const k = t.at * 4;
    t.xyzt[k] = t.x;
    t.xyzt[k + 1] = t.y;
    t.xyzt[k + 2] = t.z;
    t.xyzt[k + 3] = this.clock;
    t.at = (t.at + 1) % points;
    if (t.n < points) t.n++;
  }

  // (`shot`: a bullet's, whose flash is a tongue of fire along its way, and stays with the craft that fired it)
  flash(x, y, z, look, shot = null) {
    if (x === undefined || this.flashes.length >= FLASHES) return;
    this.flashes.push({ x, y, z: z || 0, look, from: this.clock, seed: Math.random() * 1000, u: null, d: null });
    if (!shot) return;
    const f = this.flashes[this.flashes.length - 1],
      k = shot.speed > 0 ? 1 / shot.speed : 0;
    f.d = [shot.vx * k, shot.vy * k, shot.vz * k];
    if (shot.from?.isFighter) f.u = shot.from;
  }

  // A hit whose effect is `file`: its flash, if the source gives that effect one. True where that stands in
  // for the mod's own effect, which otherwise plays as well.
  hit(file, x, y, z) {
    if (!this.hits || !file || x === undefined) return;
    let look = this.hits.find(([re]) => re.test(file))?.[1];
    if (!look) return;
    const shot = this.shotAt(x, y, z || 0);
    if (look.torpedo && /TORP/i.test(shot?.def?.name || '')) look = look.torpedo;
    if (look.sound && !(this.clock - look.heard >= 0 && this.clock - look.heard < SOUND_GAP)) {
      look.heard = this.clock;
      this.world?.audio?.play?.(look.sound, x, y, undefined, z);
    }
    if (look.burst && this.threads?.fx) this.threads.fx.burst(x, y, z || 0, look, this.hullAt(shot, x, y, z || 0));
    else this.flash(x, y, z, look);
    return !!look.own;
  }

  // The shot that struck at (x, y, z), which a hit does not say: the one whose trail ends nearest. Null where none does.
  shotAt(x, y, z) {
    let shot = null,
      least = SHOT_NEAR;
    for (const t of this.trails) {
      const far = Math.hypot(t.x - x, t.y - y, t.z - z);
      if (far < least && t.p.speed > 0) [least, shot] = [far, t.p];
    }
    return shot;
  }

  // The ship whose hull `shot` struck at (x, y, z): the unit, the place on its solid mesh and the way the hull faces
  // there, against the shot, both in the model's own space. Null where the shot struck something else (a craft or a rock,
  // with a ship behind it), or the ship's shield.
  hullAt(shot, x, y, z) {
    if (!shot) return null;
    const vx = (shot.vx / shot.speed) * HULL_LOOK,
      vy = (shot.vy / shot.speed) * HULL_LOOK,
      vz = (shot.vz / shot.speed) * HULL_LOOK;
    let best = 2,
      out = null;
    for (const u of this.world?.units || []) {
      if (u.isFighter && u !== shot.from && Math.hypot(u.x - x, u.y - y, (u.z || 0) - z) < (u.hitRadius || 0) + CRAFT_NEAR) return null;
      if (u.dead || u.isFighter || u.isSquad || !u.obj || !u.rawModel) continue;
      const reach = Math.max(u.hitRadius || 0, u.hitA || 0, u.hitB || 0) + HULL_PAST;
      if (Math.abs(u.x - x) > reach || Math.abs(u.y - y) > reach) continue;
      // (what shots meet of this ship is there: only it is known to have been struck)
      const met = !!u.coll && !!this.world.meshStep;
      if (met) {
        const part = this.world.hitPart, // (the battle's own, which the step sets)
          t = this.world.meshStep(u, x - vx, y - vy, z - vz, x + vx, y + vy, z + vz);
        this.world.hitPart = part;
        if (t < 0) continue;
      }
      const mesh = solidOf(u.rawModel),
        e = u.obj.matrix?.elements;
      if (!mesh || !e) continue;
      // (into the model's space: its matrix is a turn and one scale)
      const k = 1 / (e[0] * e[0] + e[1] * e[1] + e[2] * e[2] || 1),
        ox = x - vx - e[12],
        oy = y - vy - e[13],
        oz = z - vz - e[14],
        own = (i, a, b, c) => (e[i] * a + e[i + 1] * b + e[i + 2] * c) * k,
        px = own(0, ox, oy, oz),
        py = own(4, ox, oy, oz),
        pz = own(8, ox, oy, oz),
        far = met ? 1 + HULL_PAST / HULL_LOOK : 2,
        dx = own(0, vx, vy, vz) * far,
        dy = own(4, vx, vy, vz) * far,
        dz = own(8, vx, vy, vz) * far,
        n = { x: 0, y: 0, z: 0 },
        t = meshHitNormal(mesh, px, py, pz, dx, dy, dz, n);
      if (t < 0 || t >= best) continue;
      best = t;
      out = { u, at: [px + dx * t, py + dy * t, pz + dz * t], n: [n.x, n.y, n.z] };
    }
    return out?.u.shield > 0 && shot.shields !== false ? null : out;
  }

  // Ends a frame: the trails and flashes. `stamp` marks the shots drawn this frame: a trail whose shot is not among them
  // stays where it is and fades.
  end(sp, bolts, stamp) {
    const { trails, flashes, clock } = this;
    let n = 0;
    for (const t of trails) {
      if (t.stamp !== stamp && !t.ended) t.ended = clock;
      if (t.s.trail) {
        this.trail(t);
        if (t.ended && clock - t.ended > t.s.trail.secs) continue;
      } else {
        const p = t.p,
          k = t.ended ? 1 - (clock - t.ended) / t.s.wake : 1;
        if (k <= 0) continue;
        const c = t.s.color;
        bolts.add(p.sx, p.sy, p.sz, t.x, t.y, t.z, t.s.width * 0.6 * k * k, c[0] * k, c[1] * k, c[2] * k);
      }
      trails[n++] = t;
    }
    trails.length = n;
    n = 0;
    for (const t of this.tails) {
      if (t.stamp !== stamp && !t.ended) t.ended = clock;
      if (t.ended && clock - t.ended > t.secs) {
        t.p.tailed = null;
        continue;
      }
      this.drawTail(t, bolts);
      this.tails[n++] = t;
    }
    this.tails.length = n;
    n = 0;
    for (const b of this.bursts) {
      if (b.stamp !== stamp && !b.ended) b.ended = clock;
      if (this.threads && (this.burst(b) || !b.ended)) this.bursts[n++] = b;
    }
    this.bursts.length = n;
    n = 0;
    for (const f of flashes) {
      const L = f.look,
        k = (clock - f.from) / L.secs;
      if (k >= 1) continue;
      const wide = this.cam ? Math.min(L.size, FLASH_NEAR * Math.hypot(f.x - this.cam.x, f.y - this.cam.y, f.z - this.cam.z)) : L.size;
      const fade = (1 - k) * (1 - k),
        c = L.color;
      if (f.u) {
        const go = (clock - f.from) * (f.u.speed || 0),
          cp = Math.cos(f.u.pitch || 0) * go;
        f.x += Math.cos(f.u.heading) * cp - (f.gx || 0);
        f.y += Math.sin(f.u.heading) * cp - (f.gy || 0);
        f.z += Math.sin(f.u.pitch || 0) * go - (f.gz || 0);
        f.gx = Math.cos(f.u.heading) * cp;
        f.gy = Math.sin(f.u.heading) * cp;
        f.gz = Math.sin(f.u.pitch || 0) * go;
      }
      if (f.d) this.threads?.add(f.x + f.d[0] * L.size * 1.6, f.y + f.d[1] * L.size * 1.6, f.z + f.d[2] * L.size * 1.6, f.d[0], f.d[1], f.d[2], L.size * 0.4 * fade, L.size * 1.7, c);
      this.light(sp, f.x, f.y, f.z, wide * (0.55 + 0.45 * Math.sqrt(k)), c[0], c[1], c[2], fade * 1.2);
      if (L.sparks && this.threads)
        for (let i = 0; i < SPARKS; i++) {
          const a = f.seed + i * 2.4,
            h = Math.sin(f.seed * 3 + i * 1.9),
            w = Math.sqrt(1 - h * h),
            dx = Math.cos(a) * w,
            dy = Math.sin(a) * w,
            r = L.sparks * (0.25 + 0.75 * Math.sqrt(k)) * (0.6 + 0.4 * Math.sin(a * 7));
          this.threads.add(f.x + dx * r, f.y + dy * r, f.z + h * r, dx, dy, h, L.sparks * 0.022 * (1 - k), L.sparks * 0.45 * (1 - k), c);
        }
      if (L.core !== 0) this.light(sp, f.x, f.y, f.z, wide * (L.core || 0.35) * (1 - k * 0.5), 1, 0.97, 0.95, fade * 1.4);
      flashes[n++] = f;
    }
    flashes.length = n;
  }

  // What a shot leaves behind: a soft streak of its own color, bright at the shot, spreading and soon faint. (The game's
  // own bolts are white-hot down the middle however faint they are: a trail of those reads as a laser.)
  trail(t) {
    const out = this.threads?.fx?.trails;
    if (!out) return;
    const T = t.s.trail,
      c = T.color,
      P = t.xyzt,
      dx = t.x - this.cam.x,
      dy = t.y - this.cam.y,
      dz = t.z - this.cam.z,
      step = dx * dx + dy * dy + dz * dz > TRAIL_FAR * TRAIL_FAR ? 2 : 1;
    let ax = t.x,
      ay = t.y,
      az = t.z,
      gone = 0;
    const soft = t.ended ? Math.min(1, (this.clock - t.ended) / TRAIL_SOFTENS) : 0,
      end = d => {
        const k = Math.min(1, d);
        return 1 - soft * (1 - k * k * (3 - 2 * k));
      };
    let lit = Math.max(end(0), 1e-3);
    for (let i = 0; i < t.n; i += step) {
      const k = ((t.at - 1 - i + TRAIL_POINTS * 2) % TRAIL_POINTS) * 4,
        old = (this.clock - P[k + 3]) / T.secs;
      if (old >= 1) break;
      let x = P[k],
        y = P[k + 1],
        z = P[k + 2];
      if (T.wave) {
        const w = T.wave * old,
          a = P[k + 3] * 5 + t.seed;
        x += Math.sin(a) * w;
        y += Math.sin(a * 1.7) * w;
        z += Math.cos(a * 1.3) * w;
      }
      const lx = ax - x,
        ly = ay - y,
        lz = az - z,
        long = Math.hypot(lx, ly, lz),
        wide = T.width * (1.3 + 1.7 * old),
        left = (1 - old) ** 2.5 * end((gone += long) / (wide * TRAIL_SOFT));
      if (long > 0.01) {
        const glow = this.glow;
        glow[0] = c[0] * lit;
        glow[1] = c[1] * lit;
        glow[2] = c[2] * lit;
        out.trail(ax, ay, az, lx / long, ly / long, lz / long, wide, long, glow, left / lit);
      }
      lit = Math.max(left, 1e-3);
      ax = x;
      ay = y;
      az = z;
    }
  }
}
