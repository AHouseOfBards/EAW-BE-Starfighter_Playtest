// What a controller lets its pilot feel in the Starfighter modes: a hit, a torpedo or missile leaving, a boost starting, a
// big blast close by, and the craft's end. Each is one short shake, never one that goes on: nothing for each blaster shot,
// nor while a boost lasts. For the page only, only while the controller is what the pilot flies with, and only if they
// have not turned it off (sfprefs.js `vibration`). A browser or controller that cannot shake has none.
import { activePad } from './padcursor.js';
import { SF_PREFS } from './sfprefs.js';

// How hard the deep motor and the light one shake (0 to 1), and for how long (ms).
export const FELT = {
  shield: [0.12, 0.35, 90],
  hull: [0.5, 0.45, 160],
  launch: [0.3, 0.4, 130],
  boost: [0.25, 0.3, 180],
  blast: [0.6, 0.35, 260],
  lost: [1, 0.8, 480]
};
// No two hits are felt closer together than this (ms): fire that goes on is a row of knocks, not one long shake.
const APART = 260;
const HITS = new Set(['shield', 'hull']);

export class PadFeel {
  constructor(pad = () => activePad()) {
    this.pad = pad;
    this.on = false;
    this.until = this.hard = 0; // (the shake under way: how hard, and when it is over)
    this.lastHit = -APART;
  }

  // Each frame of a craft in flight: whether the pilot has the controller in hand.
  flying(withPad) {
    this.on = !!withPad && SF_PREFS.vibration > 0;
    if (!this.on) this.stop();
  }

  // One of FELT, `k` times as hard. A lighter one does not cut a harder one short.
  feel(kind, k = 1, now = performance.now()) {
    if (!this.on) return false;
    const [strong, weak, ms] = FELT[kind],
      hard = Math.max(strong, weak) * k;
    if (HITS.has(kind) && now - this.lastHit < APART) return false;
    if (now < this.until && hard < this.hard) return false;
    const motor = this.pad()?.vibrationActuator;
    if (!motor?.playEffect) return false;
    if (HITS.has(kind)) this.lastHit = now;
    this.until = now + ms;
    this.hard = hard;
    this.motor = motor;
    try {
      motor.playEffect('dual-rumble', { duration: ms, strongMagnitude: Math.min(1, strong * k), weakMagnitude: Math.min(1, weak * k) })?.catch?.(() => {});
    } catch {}
    return true;
  }

  // Whatever is under way ends: the battle is paused or over, or the pilot has taken the mouse.
  stop() {
    if (!this.until) return;
    this.until = this.hard = 0;
    try {
      this.motor?.reset?.()?.catch?.(() => {});
    } catch {}
  }
}

// This page's one controller in flight.
export const padFeel = new PadFeel();
