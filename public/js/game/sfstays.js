// Says of the instanced mesh `im` that where its things stand, and what else it has of each, seldom changes: whoever writes
// to those lists sets needsUpdate. The WebGPU renderer then sends them to the card once and not every frame (renderer.js).
export function stays(im) {
  for (const a of [im.instanceMatrix, ...Object.values(im.geometry.attributes)]) if (a.isInstancedBufferAttribute) a.gpuStays = true;
  return im;
}
