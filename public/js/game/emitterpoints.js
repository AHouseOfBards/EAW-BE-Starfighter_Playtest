import * as THREE from '../../vendor/three/build/three.module.js';

const MOST = 40;
const _toModel = new THREE.Matrix4(),
  _mesh = new THREE.Matrix4(),
  _bone = new THREE.Matrix4();

// The mesh an effect on `bone` streams from (an engine's nozzles, say): the one on its bone, or on that bone's parent.
function emitterMesh(model, bone) {
  for (const holder of [bone, bone.parent]) {
    if (!holder) continue;
    for (const group of model.meshByName.values()) {
      if ((group.userData.bone || group.parent) !== holder) continue;
      const mesh = group.children.find(child => child.isMesh);
      if (mesh) return { group, mesh };
    }
  }
  return null;
}

// Where on that mesh the particles start, from the bone on, `scale` times as large; null without a mesh.
// `shared` ({ craft }) is for battles with many units of a type: they all get the same list, worked out once. Corners in the
// same whole unit are one point, but a mod's starfighters can be modelled so small that this takes a whole engine card for
// one point, off to one side: of such a `craft` only corners that all but coincide are one.
const SMALL = { corners: 96, near: 0.02 };
const sharedPoints = new WeakMap();
export function emitterPoints(model, bone, scale, shared = null) {
  const source = emitterMesh(model, bone);
  if (!source) return null;
  const { group, mesh } = source;
  model.root.updateWorldMatrix(true, true);
  _toModel.copy(model.root.matrixWorld).invert();
  const place = (group.userData.bone ? group.matrix : _mesh.multiplyMatrices(_toModel, mesh.matrixWorld)).elements,
    from = _bone.multiplyMatrices(_toModel, bone.matrixWorld).elements,
    { position } = mesh.geometry.attributes,
    near = shared?.craft && position.count <= SMALL.corners ? model.radius * SMALL.near : 0,
    lists = shared && (sharedPoints.get(position) || sharedPoints.set(position, new Map()).get(position)),
    name = shared ? [position.version, scale, near, ...place, from[12], from[13], from[14]].join() : '';
  if (lists?.has(name)) return lists.get(name);
  const seen = new Set(),
    points = [];
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i),
      y = position.getY(i),
      z = position.getZ(i),
      point = [0, 1, 2].map(axis => place[axis] * x + place[4 + axis] * y + place[8 + axis] * z + place[12 + axis] - from[12 + axis]),
      key = point.map(Math.round).join();
    if (near ? points.some(other => Math.hypot(...point.map((value, axis) => other[axis] / scale - value)) <= near) : seen.has(key)) continue;
    seen.add(key);
    points.push(point.map(value => value * scale));
  }
  const step = Math.max(1, Math.ceil(points.length / MOST));
  const list = points.filter((_, i) => i % step === 0);
  lists?.set(name, list);
  return list;
}
