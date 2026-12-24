// Two things a pilot hears in the Starfighter modes besides their own hits (sfreticle.js): an enemy's shot going by close,
// and torpedoes or missiles running out or being ready again. Made here, so every game and mod has them.

import { playLayer } from './sfreticle.js';
import { SF_PREFS } from './sfprefs.js';

// Layers as in sfreticle.js HIT_CUES, and last how long it takes to swell (s), where it does not start at full. `bolt`: a fighter's shot, a short hiss that drops as it goes past. `heavy`: a
// ship's or turret's, longer and lower. `empty`: two notes down; `ready`: two up.
export const CUES = {
  bolt: [
    ['noise', 3400, 900, 0, 0.16, 0.75, 0.022],
    ['triangle', 760, 330, 0, 0.13, 0.13, 0.02]
  ],
  heavy: [
    ['noise', 1300, 260, 0, 0.36, 1, 0.05],
    ['sine', 170, 62, 0, 0.36, 0.5, 0.05]
  ],
  empty: [
    ['triangle', 520, 505, 0, 0.09, 0.3],
    ['triangle', 345, 330, 0.11, 0.16, 0.34]
  ],
  ready: [
    ['triangle', 620, 630, 0, 0.06, 0.2],
    ['triangle', 930, 940, 0.08, 0.1, 0.22]
  ]
};

const PASS = { bolt: 45, heavy: 95 }; // how close (units) a shot must go by to be heard
const HITS = 7; // nearer than this it is as good as a hit, which has a sound of its own
const NEAR = 260; // shots further off than this are not looked at
const LATE = 0.12; // seconds after its nearest point that a shot still counts as going by now
const PASS_EVERY = 95; // ms between two of them
const KEPT = 24; // the last shots heard, so none is heard twice

// How a shot at `p`, moving at `v` as the craft sees it, goes by: the distance at its nearest, or -1 when it is not
// passing now. `out` gets where it was at that moment, from the craft.
export function shotPass(px, py, pz, vx, vy, vz, reach, out) {
  const v2 = vx * vx + vy * vy + vz * vz;
  if (!(v2 > 1)) return -1;
  const since = (px * vx + py * vy + pz * vz) / v2;
  if (since < 0 || since > LATE) return -1;
  out.x = px - vx * since;
  out.y = py - vy * since;
  out.z = pz - vz * since;
  const d = Math.hypot(out.x, out.y, out.z);
  return d >= HITS && d <= reach ? d : -1;
}

const _at = { x: 0, y: 0, z: 0 };

export class FlightCues {
  constructor(audio) {
    this.audio = audio;
    this.heard = new Float64Array(KEPT);
    this.next = 0;
    this.passAt = -Infinity;
    this.craft = null;
    this.ammo = 0;
    this.reload = 0;
  }

  // Once a frame: `lead`, the pilot's craft, and the shots in the air. Plays the loudest of those going by.
  passes(lead, shots, now = performance.now()) {
    if (!(SF_PREFS.passSound > 0) || now - this.passAt < PASS_EVERY) return null;
    const cp = Math.cos(lead.pitch || 0) * (lead.speed || 0),
      ux = Math.cos(lead.heading) * cp,
      uy = Math.sin(lead.heading) * cp,
      uz = Math.sin(lead.pitch || 0) * (lead.speed || 0),
      lz = lead.z || 0,
      team = lead.player.team;
    let best = null,
      loud = 0,
      pan = 0,
      id = 0;
    for (const p of shots) {
      const dx = p.x - lead.x;
      if (dx > NEAR || dx < -NEAR) continue;
      const dy = p.y - lead.y;
      if (dy > NEAR || dy < -NEAR) continue;
      const dz = (p.z || 0) - lz;
      if (dz > NEAR || dz < -NEAR || p.dead || p.missile || p.team === team) continue;
      const heavy = !!p.from && !p.from.isFighter,
        reach = heavy ? PASS.heavy : PASS.bolt,
        d = shotPass(dx, dy, dz, p.vx - ux, p.vy - uy, (p.vz || 0) - uz, reach, _at);
      if (d < 0) continue;
      const l = (1 - d / reach) * (heavy ? 1 : 0.8) + 0.12;
      if (l <= loud || this.heard.includes(p.id)) continue;
      loud = l;
      best = heavy ? 'heavy' : 'bolt';
      id = p.id;
      // (right of the craft: the ear nearest where it went by)
      pan = (_at.x * Math.sin(lead.heading) - _at.y * Math.cos(lead.heading)) / d;
    }
    if (!best) return null;
    this.heard[this.next++ % KEPT] = id;
    this.passAt = now;
    this.play(best, loud * SF_PREFS.passSound, pan * 0.8, 0.92 + Math.random() * 0.16);
    return best;
  }

  // Once a frame: how many torpedoes, missiles or charged shots are left and how long until the next can be fired. Says so when the last
  // is gone, when more come aboard after that, and when a reload the pilot waited for is over.
  ordnance(craft, ammo, reload) {
    const same = this.craft === craft,
      was = this.ammo,
      waited = this.reload;
    this.craft = craft;
    this.ammo = ammo;
    this.reload = reload;
    if (!same) return null;
    const cue = was > 0 && !(ammo > 0) ? 'empty' : ammo > 0 && ((waited > 0 && !(reload > 0)) || !(was > 0)) ? 'ready' : null;
    if (cue) this.play(cue, 0.55);
    return cue;
  }

  play(kind, loud, pan = 0, pitch = 1) {
    const ac = this.audio?.ctx,
      vol = loud * (this.audio?.sfxVolume ?? 0.7);
    if (ac?.state !== 'running' || !(vol > 0)) return;
    let out = this.audio.master || ac.destination;
    if (pan && ac.createStereoPanner) {
      const side = ac.createStereoPanner();
      side.pan.value = Math.max(-1, Math.min(1, pan));
      side.connect(out);
      out = side;
    }
    for (const layer of CUES[kind]) playLayer(ac, layer, vol, pitch, out);
  }
}
