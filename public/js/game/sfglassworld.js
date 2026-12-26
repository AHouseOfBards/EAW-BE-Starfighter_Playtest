// What the drops on a cockpit's glass show of the land and the sky about the craft (sfweatherview.js): a small picture of all
// that lies round it, made from the ground's own shape and colours, a few directions each frame. Drawing only.
import * as THREE from 'three';
import { lighting } from '../model.js';
import { groundUnder } from './sflandtufts.js';

const W = 48, // (all round, from the battle's -x)
  H = 24, // (from straight down to straight up)
  EACH = 3, // (columns a frame: all of it in a quarter of a second)
  STEPS = [50, 90, 150, 240, 370, 540, 780, 1100, 1550, 2200, 3100, 4400];

export class GlassWorld {
  // `up` how light the cloud overhead is beside the air at the horizon.
  constructor(land, up) {
    this.land = land;
    this.up = up;
    this.data = new Uint8Array(W * H * 4).fill(255);
    this.picture = new THREE.DataTexture(this.data, W, H, THREE.RGBAFormat);
    this.picture.wrapS = THREE.RepeatWrapping;
    this.picture.minFilter = this.picture.magFilter = THREE.LinearFilter;
    this.picture.generateMipmaps = false;
    this.next = 0;
    this.whole = false;
    groundUnder(land)
      .then(g => ((this.ground = g), (this.whole = false)))
      .catch(() => null);
  }
  look(eye) {
    const { land, data } = this,
      air = lighting.fogTint.value,
      near = lighting.fogRange.value.x,
      far = lighting.fogRange.value.y || 1e9,
      { sunDir, sunColor, fillDir, fillColor, ambient } = lighting,
      lit = k => ambient.value[k] + sunColor.value[k] * Math.max(0, sunDir.value.z) + fillColor.value[k] * Math.max(0, fillDir.value.z),
      light = [lit('r'), lit('g'), lit('b')],
      haze = [air.r, air.g, air.b],
      floor = land.surfaceAt(eye.x, eye.y);
    for (let n = this.whole ? EACH : W; n > 0; n--) {
      const u = (this.next = (this.next + 1) % W),
        a = ((u + 0.5) / W) * 2 * Math.PI - Math.PI,
        cx = Math.cos(a),
        cy = Math.sin(a),
        tops = STEPS.map(d => land.surfaceAt(eye.x + cx * d, eye.y + cy * d) - eye.z);
      for (let v = 0; v < H; v++) {
        const el = ((v + 0.5) / H - 0.5) * Math.PI,
          rise = Math.tan(el),
          i = (v * W + u) * 4;
        // (where the way there meets the ground)
        let d = rise < -1.2 ? Math.max(1, (floor - eye.z) / rise) : 0;
        for (let k = 0; !d && k < STEPS.length; k++) {
          const over = STEPS[k] * rise - tops[k];
          if (over > 0) continue;
          const was = k ? STEPS[k - 1] * rise - tops[k - 1] : Math.max(1, eye.z - floor);
          d = (k ? STEPS[k - 1] : 0) + (STEPS[k] - (k ? STEPS[k - 1] : 0)) * (was / (was - over || 1));
        }
        const c = d ? (this.ground?.(eye.x + cx * d, eye.y + cy * d) ?? [0.4, 0.38, 0.32, 1]) : null,
          thin = d ? Math.max(0, Math.min(1, (far - d) / Math.max(1, far - near))) : 0,
          sky = 1 + (this.up - 1) * Math.min(1, Math.max(0, rise) * 0.8);
        for (let k = 0; k < 3; k++) data[i + k] = 255 * Math.min(1, c ? haze[k] + (Math.min(1, c[k] * c[3] * light[k]) - haze[k]) * thin : haze[k] * sky);
      }
    }
    this.whole = true;
    this.picture.needsUpdate = true;
  }
  dispose() {
    this.picture.dispose();
  }
}
