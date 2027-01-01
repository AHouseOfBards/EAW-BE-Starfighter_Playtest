// A city's pieces are drawn by kind, only those in view, gathered anew as the view moves on (public/js/game/sflandcrowd.js):
// none may be missing in the picture or in the canal's mirror, however fast a craft turns and rolls between two gatherings.
import assert from 'node:assert/strict';
const THREE = await import('../public/vendor/three/build/three.module.js');
const { CityCrowd } = await import('../public/js/game/sflandcrowd.js');

let seed = 7;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647,
  WIDE = 3000,
  geo = new THREE.BoxGeometry(60, 40, 90),
  solid = new THREE.MeshBasicMaterial(),
  glass = new THREE.MeshBasicMaterial({ transparent: true }),
  group = new THREE.Group(),
  all = [],
  m = new THREE.Matrix4();
group.userData.tiles = [];
for (let j = -3; j < 3; j++)
  for (let i = -3; i < 3; i++) {
    const t = { x: (i + 0.5) * WIDE, y: (j + 0.5) * WIDE, wide: WIDE, far: 9000, meshes: [] };
    for (const material of [solid, glass]) {
      const g = geo.clone();
      for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]);
      g.setAttribute('instanceTint', new THREE.InstancedBufferAttribute(new Float32Array(160), 4));
      const o = new THREE.InstancedMesh(g, material, 40);
      for (let k = 0; k < 40; k++) {
        const at = [t.x + (rnd() - 0.5) * WIDE, t.y + (rnd() - 0.5) * WIDE, rnd() * 200];
        o.setMatrixAt(k, m.makeTranslation(...at));
        if (material === solid) all.push(at), (g.attributes.instanceTint.array[k * 4] = all.length);
      }
      group.add(o);
      t.meshes.push(o);
    }
    group.userData.tiles.push(t);
  }
const crowd = new CityCrowd({ water: -20 }, [group]);
assert.equal(crowd.kinds.length, 1, 'one draw for a kind in every tile');
assert.equal(group.children.length, 36, 'glass stays in its tiles');

const cam = new THREE.PerspectiveCamera(60, 3440 / 1440, 1, 30000),
  frustum = new THREE.Frustum(),
  pv = new THREE.Matrix4(),
  ball = new THREE.Sphere(),
  R = Math.hypot(30, 20, 45),
  mesh = crowd.kinds[0].mesh;
let gathered = 0,
  last = -1,
  seen = 0;
// (a hundred and fifty pictures a second, so that most are drawn between two gatherings: turns of 90 degrees a second, rolls of 200, climbs and dives, a view that widens in a boost)
for (let f = 0; f < 9000; f++) {
  const s = f / 150,
    a = s * 1.57 * Math.sign(Math.sin(s / 3)),
    up = 0.9 * Math.sin(s * 0.7),
    roll = s * 3.5;
  cam.fov = 60 + 8 * Math.max(0, Math.sin(s * 0.9));
  cam.updateProjectionMatrix();
  cam.position.set(1500 * Math.sin(s * 0.11), 1500 * Math.cos(s * 0.13), 45 + 40 * Math.sin(s));
  const look = new THREE.Vector3(Math.cos(a) * Math.cos(up), Math.sin(a) * Math.cos(up), Math.sin(up));
  cam.up.set(0, 0, 1);
  cam.lookAt(look.clone().add(cam.position));
  cam.rotateZ(roll);
  cam.updateMatrixWorld();
  const was = mesh.instanceMatrix.version;
  crowd.frame(cam);
  if (mesh.instanceMatrix.version !== was) gathered++;
  const drawn = new Set();
  for (let k = 0; k < mesh.count; k++) drawn.add(mesh.geometry.attributes.instanceTint.array[k * 4]);
  frustum.setFromProjectionMatrix(pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
  all.forEach(([x, y, z], i) => {
    if (Math.hypot(x - cam.position.x, y - cam.position.y) > 8900) return;
    for (const h of [z, -40 - z])
      if (frustum.intersectsSphere(ball.set(new THREE.Vector3(x, y, h), R))) {
        seen++;
        assert.ok(drawn.has(i + 1), `piece ${i} is in ${h === z ? 'the view' : 'the mirror'} at frame ${f} and not drawn`);
      }
  });
  assert.equal(drawn.size, mesh.count, 'none is drawn twice');
}
assert.ok(seen > 1e5 && gathered > 100 && gathered < 7000, 'pieces were in view');

// What has bones is sent anew in every frame: it is not among those the renderer keeps (renderer.js blockReady), and the others still are.
{
  const { asBlocks } = await import('../public/js/game/sflandview.js'),
    bony = new THREE.MeshBasicMaterial(),
    stone = new THREE.MeshBasicMaterial(),
    square = () => {
      const g = new THREE.Group(),
        t = { x: 0, y: 0, wide: WIDE, far: 9000, meshes: [] };
      for (const material of [solid, bony, stone]) {
        const a = geo.clone();
        a.setAttribute('instanceTint', new THREE.InstancedBufferAttribute(new Float32Array(4), 4));
        const o = new THREE.InstancedMesh(a, material, 1);
        o.setMatrixAt(0, m.identity());
        o.instanceMatrix.gpuStays = true;
        o.computeBoundingSphere();
        g.add(o);
        t.meshes.push(o);
      }
      g.userData.tiles = [t];
      return g;
    };
  bony.defines = { SKINNED: 1 };
  const g = square();
  asBlocks(g);
  const { block } = g.userData.tiles[0];
  assert.deepEqual(block.children.map(o => o.material), [solid, stone], 'the rest of the square is kept as one');
  assert.deepEqual(g.children.filter(o => o !== block).map(o => o.material), [bony], 'and the one with bones drawn beside it');
  const city = new CityCrowd({ water: null }, [square()]),
    of = o => o.children.filter(c => c.isMesh).map(c => c.material);
  assert.deepEqual(of(city.solid), [solid, stone]);
  assert.deepEqual(of(city.root), [bony], 'nothing is lost of a crowd');
}

// What it has gathered is what one that has never looked elsewhere gathers, however the eye jumps.
{
  const box = new THREE.BoxGeometry(5, 5, 5),
    make = () => {
      const all = new THREE.Group();
      all.userData.tiles = [];
      seed = 5;
      for (let i = 0; i < 200; i++) {
        const n = 1 + Math.floor(rnd() * 5),
          g = box.clone(),
          x = (rnd() - 0.5) * 8000,
          y = (rnd() - 0.5) * 8000;
        for (const k in box.attributes) g.setAttribute(k, box.attributes[k]);
        g.setAttribute('instanceTint', new THREE.InstancedBufferAttribute(new Float32Array(n * 4).map(rnd), 4));
        const o = new THREE.InstancedMesh(g, solid, n);
        for (let k = 0; k < n; k++) o.setMatrixAt(k, m.makeTranslation(x + rnd() * 700, y + rnd() * 700, rnd() * 50));
        all.add(o);
        all.userData.tiles.push({ x, y, wide: 700, far: 3000, meshes: [o] });
      }
      return all;
    },
    live = new CityCrowd({ water: null }, [make()]);
  for (let f = 0; f < 80; f++) {
    cam.position.set(Math.sin(f * 7.1) * 2000, Math.cos(f * 3.3) * 2000, 60);
    cam.up.set(0, 0, 1);
    cam.lookAt(cam.position.x + Math.sin(f * 5.7), cam.position.y + Math.cos(f * 5.7), 60);
    live.frame(cam);
    const fresh = new CityCrowd({ water: null }, [make()]);
    fresh.frame(cam);
    live.kinds.forEach((k, i) => {
      const q = fresh.kinds[i],
        n = q.mesh.visible ? q.mesh.count : 0;
      assert.equal(k.mesh.visible ? k.mesh.count : 0, n);
      assert.deepEqual(k.mesh.instanceMatrix.array.subarray(0, n * 16), q.mesh.instanceMatrix.array.subarray(0, n * 16));
      assert.deepEqual(k.tints.array.subarray(0, n * 4), q.tints.array.subarray(0, n * 4));
    });
  }
}
console.log(`land crowd ok: ${all.length} pieces, ${seen} sightings in 9000 frames, gathered ${gathered} times, none missing`);
