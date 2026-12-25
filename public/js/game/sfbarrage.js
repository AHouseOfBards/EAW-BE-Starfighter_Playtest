// The heavy guns of a raid's target. The game lets them fire at ships only, and the raiders have none: so a Star
// Destroyer's biggest guns stood silent through a raid. Here they fire at the raid as it comes in, a shot or a burst at a
// time, well wide of a craft, and each bursts there in a flash and a dark puff: flak, bright, loud and close, and harmless
// (a shot that does meet a craft does nothing to it, and a burst is only drawn).
// The guns that may aim at craft are the danger, as before. Methods of StarfighterMode (mixed in by sfmode.js).

import { isGun } from './sfheat.js';
import { sfGunPitch, sfShipSound } from './sfvoice.js';
import { simRandom } from './simrandom.js';

// How far out they fire at a craft, and how near.
const FAR = 5200,
  NEAR = 500;
// A shot goes off this far to one side of its craft, at least and at most, and this far short of it (or, below nothing,
// past it): before the pilot, who sees it burst and flies by its smoke.
const WIDE = [110, 300],
  SHORT = [-80, 750];
// How thick the flak is: 1 as it is, 2 twice as many bursts.
const RATE = 1;
// A gun's wait between bursts, as a share of its own, and in seconds (least, most). And the most guns at it at a time.
const WAIT = 1.6,
  LEAST = 2.5,
  MOST = 6,
  GUNS = 14;
// (the ships are gone through this often, in seconds)
const EVERY = 0.2;
const HARMLESS = 1e-6;
// How far from the burst's mark each of its shots goes off, at most, along each axis.
const SPREAD = 45;
// Each gun's burst: the shots left, the place they go to and when the next is.
const bursts = new WeakMap();

const rand = (a, b) => a + simRandom() * (b - a);
const CRAFT = ['FIGHTER', 'BOMBER'];

// What a gun is pointed at: a place in space.
const spotAt = (x, y, z) => ({ x, y, z, dead: false, free: true, hitRadius: 0, heading: 0, speed: 0, sizeClass: '', player: { id: -1, team: { id: -1 } }, type: { name: '', categories: () => null, num: (k, d) => d } });

// The burst at a shot's end, for this page to draw: `data` is its place, and `t` the seconds the shot takes to get there.
// (told to every page that shows this battle: sfnetwire.js FORWARD, sfnetclient.js; and to this one)
export function showFlak(world, data) {
  world.fx?.sfFx?.flak(data.x, data.y, data.z, data.t);
}

export const barrageMethods = {
  updateBarrage(dt) {
    if (!((this.barrageAt = (this.barrageAt || 0) - dt) <= 0)) return;
    this.barrageAt = EVERY;
    const { atk, def } = this.deepStrikeSides(),
      w = this.world;
    if (this.variant === 'convoy' || this.variant === 'ground' || !atk || !def || w.winner) return;
    let craft = null;
    for (const u of [def.target, ...def.frigates]) {
      if (!u || u.dead || u.hyper || u.sfDoom || u.holdFire) continue;
      let guns = 0;
      for (const h of u.hardpoints || []) {
        if (!h.isWeapon || !h.alive || !isGun(h.proj) || !CRAFT.every(c => h.restrict.has(c))) continue;
        if (++guns > GUNS) break;
        const b = bursts.get(h) || bursts.set(h, { next: w.time + rand(0, MOST), left: 0, at: null }).get(h);
        if (w.time < b.next || (h.target && !h.target.dead)) continue;
        if (!(b.left > 0)) {
          craft ||= w.units.filter(c => c.isFighter && !c.dead && !c.hyper && c.player?.team === atk.team);
          b.at = this.barrageMark(u, h, craft);
          if (!b.at) {
            b.next = w.time + rand(0.6, 1.4);
            continue;
          }
          b.left = Math.min(4, Math.max(1, h.pulses));
        }
        this.barrageShot(u, h, b.at);
        b.next = w.time + (--b.left > 0 ? Math.max(EVERY, h.pulseDelay) : Math.max(LEAST, Math.min(MOST, rand(h.rechargeMin, h.rechargeMax) * WAIT)) / RATE);
      }
    }
  },

  // The place gun `h` of `u` fires at: beside one of the raiders' craft in its arc, a strike's bombers before others and
  // the nearer the likelier. Null while there is none.
  barrageMark(u, h, craft) {
    const w = this.world;
    let best = null,
      least = Infinity;
    for (const c of craft) {
      const d = Math.hypot(c.x - u.x, c.y - u.y, (c.z || 0) - (u.z || 0));
      if (d < NEAR || d > FAR) continue;
      const worth = d * rand(0.6, 1.4) * (c.sfEventBomber ? 0.5 : 1);
      if (worth >= least) continue;
      const at = spotAt(c.x, c.y, c.z || 0);
      if (!w.canBear(u, h, at)) continue;
      least = worth;
      best = { c, at, d };
    }
    if (!best) return null;
    // (where the craft will be when the shot gets there, and then to one side of it, square to the shot's way, and short of it)
    const { c, at, d } = best,
      t = d / Math.max(200, h.proj.num('Max_Speed', 20) * 30),
      v = c.speed || 0,
      ux = (c.x - u.x) / d,
      uy = (c.y - u.y) / d,
      flat = Math.hypot(ux, uy) || 1,
      a = simRandom() * Math.PI * 2,
      wide = rand(WIDE[0], WIDE[1]),
      side = Math.cos(a) * wide,
      cp = Math.cos(c.pitch || 0),
      short = Math.min(d * 0.4, rand(SHORT[0], SHORT[1])),
      uz = ((c.z || 0) - (u.z || 0)) / d;
    at.x += Math.cos(c.heading) * cp * v * t - (uy / flat) * side - ux * short;
    at.y += Math.sin(c.heading) * cp * v * t + (ux / flat) * side - uy * short;
    at.z += Math.sin(c.pitch || 0) * v * t + Math.sin(a) * wide - uz * short;
    return w.canBear(u, h, at) ? at : null;
  },

  barrageShot(u, h, at) {
    const w = this.world,
      from = w.firePoint(u, h, { x: 0, y: 0, z: 0 });
    if (w.sfSightBlocked(u, at, from.x, from.y, from.z)) return;
    // (each shot of a burst goes off a little apart from the others; and a shot flies its range and its climb: launch)
    const x = at.x + rand(-SPREAD, SPREAD),
      y = at.y + rand(-SPREAD, SPREAD),
      z = at.z + rand(-SPREAD, SPREAD),
      far = Math.hypot(x - from.x, y - from.y, z - from.z),
      range = Math.max(1, far - Math.abs(z - from.z)),
      speed = Math.max(200, h.proj.num('Max_Speed', 20) * 30);
    at = spotAt(x, y, z);
    if (!w.launch(h.proj, u, at, null, from.x, from.y, from.z, h.damageType, null, { range, damage: HARMLESS, mult: HARMLESS, gun: h })) return;
    const burst = { x: Math.round(x), y: Math.round(y), z: Math.round(z), t: Math.round((far / speed) * 100) / 100 };
    showFlak(w, burst);
    w.onEvent?.('sfFlak', burst);
    if (!w.audible(from.x, from.y, u.player)) return;
    const sound = sfShipSound(u.type, h);
    w.audio.playFrom(u, sound, from.x, from.y, { z: u.z, pitch: sfGunPitch(u, sound) });
  }
};
