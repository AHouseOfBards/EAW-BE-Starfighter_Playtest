// The haze between the view and the land: thick low down and thin high up, so that hills far off stand one behind the other,
// each paler than the one before. It is laid once over the finished land by how far off each dot of it is, which only
// WebGPU knows (`soft`): without it the land has the plain haze alone, as ever. Its set-up is in sfatmosphere.js.
import * as THREE from 'three';
import { lighting } from '../model.js';
import { gfx } from '../gfx.js';
import { hazeSun } from './sflandtex.js';

const VERT = `
  varying vec2 vAt;
  void main() { vAt = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
// (its twin, gpu/programs-sfhaze.js, does the work)
const FRAG = 'void main() { discard; }';

// The colour of the haze that lies low: a land's own `color` under a blue sky, and the colour of the far haze `fog` the
// warmer that is: blue hills under a red sky looked cut out of another picture.
export function airTint(color, fog) {
  if (!color) return fog;
  const k = Math.max(0, Math.min(1, 0.6 - 2.8 * (fog[0] - fog[2])));
  return fog.map((v, i) => v + (color[i] - v) * k);
}

export class LandHaze {
  // `air`: { color, height, reach, most }: its colour (null: the plain haze's), the height over `floor` where it is a third as
  // thick (units), how far off it hides two thirds at the floor, and the most it hides.
  constructor(renderer, floor, air) {
    this.renderer = renderer;
    const V = (x = 0, y = 0, z = 0, w = 0) => ({ value: new THREE.Vector4(x, y, z, w) }),
      g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    this.uniforms = {
      right: V(),
      up: V(),
      ahead: V(),
      air: V(floor, 1 / Math.max(20, air.height), 1 / Math.max(200, air.reach), air.most),
      tint: { value: new THREE.Color(...airTint(air.color, lighting.fogTint.value.toArray())) },
      hazeSun
    };
    this.mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({ name: 'sfHaze', vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthTest: false, depthWrite: false, uniforms: this.uniforms })
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1.8; // (over the water, under all that burns, glows or drifts)
    this.mesh.name = 'SfHaze';
    renderer.scene.add(this.mesh);
  }
  // Each frame, `cam` as it is drawn from.
  frame(cam) {
    const gpu = this.renderer.gpu;
    this.mesh.visible = !!gpu && gfx.soft !== false && gpu.softOn !== false;
    if (!this.mesh.visible) return;
    const e = cam.matrixWorld.elements,
      P = cam.projectionMatrix.elements,
      { right, up, ahead } = this.uniforms,
      set = (u, i, k) => u.value.set(e[i] * k, e[i + 1] * k, e[i + 2] * k, 0);
    set(right, 0, 1 / P[0]);
    set(up, 4, 1 / P[5]);
    set(ahead, 8, -1);
  }
  dispose() {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
