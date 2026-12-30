// The shadow map of a battle over a land map (sflandshadow.js), without the game: what stands still is drawn into it once and
// kept, a new one is made a part a frame as the view goes on, and no shadow moves from one to the next.
import assert from 'node:assert/strict';
import * as THREE from '../public/vendor/three/build/three.module.js';
import { lighting } from '../public/js/model.js';
import { SunShadows } from '../public/js/game/sflandshadow.js';

const land = { halfX: 6000, halfY: 6000, heightAt: () => 0, surfaceAt: () => 0 },
  ground = new THREE.Group();
for (let x = -6000; x < 6000; x += 600)
  for (let y = -6000; y < 6000; y += 600) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([x, y, 0, x + 600, y, 0, x, y + 600, 0], 3));
    g.computeBoundingSphere();
    ground.add(new THREE.Mesh(g));
  }
lighting.sunDir.value.set(0.5, 0.3, 0.8).normalize();
const shadows = new SunShadows(land, ground, []),
  camera = new THREE.PerspectiveCamera(60, 2.4, 1, 20000);
let drawn = [];
const page = {
    setRenderTarget() {},
    clear() {},
    render: scene => drawn.push(scene === shadows.lying ? scene.children.filter(o => o.visible).length : -1)
  },
  look = (x, y, turn = 0) => {
    camera.position.set(x, y, 80);
    camera.up.set(0, 0, 1);
    camera.lookAt(x + Math.cos(turn), y + Math.sin(turn), 80);
    drawn = [];
    shadows.draw({ camera }, { units: [] }, page);
    return drawn.slice(0, -1).reduce((sum, n) => sum + n, 0);
  },
  dot = () => new THREE.Vector3(120, 340, 0).applyMatrix4(lighting.shadowMatrix.value).multiplyScalar(shadows.size);

const all = look(0, 0);
assert.ok(all > 20, `the first is whole at once: ${all}`);
for (let i = 0; i < 20; i++) assert.equal(look(0, 0), 0, 'nothing is drawn again while the view stands');
const was = dot();
let sum = 0,
  most = 0,
  swaps = 0,
  shown = shadows.shown;
for (let i = 1; i <= 400; i++) {
  const n = look(i * 5, i * 2);
  sum += n;
  most = Math.max(most, n);
  if (shadows.shown !== shown) swaps++;
  shown = shadows.shown;
  // (every dot of the next map lies on one of this map's)
  for (const k of ['x', 'y']) assert.ok(Math.abs(Math.sin(Math.PI * (dot()[k] - was[k]))) < 0.02, 'no shadow moves from map to map');
  const at = camera.position.clone().add(new THREE.Vector3(700, 0, -80)).applyMatrix4(lighting.shadowMatrix.value);
  assert.ok(at.x > 0.06 && at.x < 0.94 && at.y > 0.06 && at.y < 0.94, 'and what is ahead is always in it');
}
assert.ok(swaps > 4 && most < all * 0.5 && sum < all * swaps * 1.6, `a part a frame: at most ${most} of ${all}, ${swaps} maps`);
// (turning round: the middle runs on fast, and what is ahead still has its shadows)
for (let i = 0; i < 240; i++) {
  look(2000, 800, (i / 60) * Math.PI * 0.5);
  const at = new THREE.Vector3(2000 + 500 * Math.cos((i / 120) * Math.PI), 800 + 500 * Math.sin((i / 120) * Math.PI), 0).applyMatrix4(lighting.shadowMatrix.value);
  assert.ok(at.x > 0.06 && at.x < 0.94 && at.y > 0.06 && at.y < 0.94, 'in a turn too');
}
assert.ok(look(-4000, -3000) > 20, 'a view that has jumped has its own at once');
shadows.dispose();
assert.equal(lighting.shadowOn.value, 0);
console.log('ok: land shadows');
