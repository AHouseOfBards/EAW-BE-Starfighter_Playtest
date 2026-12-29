// Two things a pilot hears in the Starfighter modes besides their own hits (sfreticle.js): an enemy's shot going by close,
// and torpedoes or missiles running out or being ready again. Made here, so every game and mod has them.

import { bufferOf } from './sfherosound.js';
import { dip } from './sfpeaks.js';
import { SF_PREFS } from './sfprefs.js';

// Which sound of sfherosound.js each one is, how loud (the first two times SF_PREFS.passSound, 0.5 unless changed), and by how much (dB) the rest of the battle makes way for it.
export const CUES = {
  bolt: { sound: 'passBolt', level: 1.5, room: 2 },
  heavy: { sound: 'passHeavy', level: 1.47, room: 2.5 },
  empty: { sound: 'tubesEmpty', level: 0.72, room: 3 },
  ready: { sound: 'tubesReady', level: 0.4, room: 3 }
};

// The music makes room, by 3 dB for `secs`, for an alarm the pilot has to hear.
export function alarmRoom(audio, secs) {
  if (audio?.sfMix && audio.ctx) audio.duckMusic?.(audio.ctx.currentTime + secs, 0.71);
}

const PASS = { bolt: 45, heavy: 95 }; // how close (units) a shot must go by to be heard
const HITS = 7; // nearer than this it is as good as a hit, which has a sound of its own
const NEAR = 260; // shots further off than this are not looked at
const LATE = 0.12; // seconds after its nearest point that a shot still counts as going by now
const EVERY = { bolt: [350, 500], heavy: [700, 1000] }; // ms between two of a kind, at least and at most
const AFTER_LAUNCH = 420; // ms that 'empty' waits, so that the last torpedo's own launch does not cover it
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
    this.nextAt = { bolt: -Infinity, heavy: -Infinity }; // when each kind may be heard again
    this.emptyAt = 0; // when 'empty' is due
    this.craft = null;
    this.ammo = 0;
    this.can = false;
  }

  // Once a frame: `lead`, the pilot's craft, and the shots in the air. Plays the loudest of those going by.
  passes(lead, shots, now = performance.now()) {
    if (!(SF_PREFS.passSound > 0) || (now < this.nextAt.bolt && now < this.nextAt.heavy)) return null;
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
      const heavy = !!p.from && !p.from.isFighter;
      if (now < this.nextAt[heavy ? 'heavy' : 'bolt']) continue;
      const reach = heavy ? PASS.heavy : PASS.bolt,
        d = shotPass(dx, dy, dz, p.vx - ux, p.vy - uy, (p.vz || 0) - uz, reach, _at);
      if (d < 0) continue;
      const l = 0.6 + 0.4 * (1 - d / reach) + (heavy ? 0.1 : 0);
      if (l <= loud || this.heard.includes(p.id)) continue;
      loud = l;
      best = heavy ? 'heavy' : 'bolt';
      id = p.id;
      // (right of the craft: the ear nearest where it went by)
      pan = (_at.x * Math.sin(lead.heading) - _at.y * Math.cos(lead.heading)) / d;
    }
    if (!best) return null;
    this.heard[this.next++ % KEPT] = id;
    const [least, most] = EVERY[best];
    this.nextAt[best] = now + least + Math.random() * (most - least);
    this.play(best, loud * SF_PREFS.passSound, pan * 0.8, 0.93 + Math.random() * 0.14);
    return best;
  }

  // Once a frame: how many torpedoes, missiles or charged shots are left and how long until the next can be fired. Says so
  // once the last is gone, and each time one can be fired again.
  ordnance(craft, ammo, reload, now = performance.now()) {
    const can = ammo > 0 && !(reload > 0);
    let cue = null;
    if (this.craft !== craft) {
      this.craft = craft;
      this.emptyAt = 0;
    } else {
      if (this.ammo > 0 && !(ammo > 0)) this.emptyAt = now + AFTER_LAUNCH;
      if (ammo > 0) this.emptyAt = 0;
      if (this.emptyAt && now >= this.emptyAt) {
        this.emptyAt = 0;
        cue = 'empty';
      } else if (can && !this.can) cue = 'ready';
    }
    this.ammo = ammo;
    this.can = can;
    if (cue) this.play(cue, 1);
    return cue;
  }

  play(kind, loud, pan = 0, pitch = 1) {
    const audio = this.audio,
      ac = audio?.ctx,
      { sound, level, room } = CUES[kind],
      vol = loud * level * (audio?.sfxVolume ?? 0.7);
    if (ac?.state !== 'running' || !audio.master || !(vol > 0)) return;
    const src = ac.createBufferSource(),
      gain = ac.createGain();
    src.buffer = bufferOf(ac, sound);
    src.playbackRate.value = pitch;
    gain.gain.value = vol;
    src.connect(gain);
    let last = gain;
    if (pan && ac.createStereoPanner) {
      last = ac.createStereoPanner();
      last.pan.value = Math.max(-1, Math.min(1, pan));
      gain.connect(last);
    }
    last.connect(dip(audio, room * Math.min(1, loud / 0.4), src.buffer.duration));
    src.start();
  }
}
