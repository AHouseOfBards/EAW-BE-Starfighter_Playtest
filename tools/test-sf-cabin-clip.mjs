// Nothing in a cabin cuts through what he looks at or handles: no two faces in one place, no hull inside, no gap to the
// outside, no control that goes into something on its way, no panel half in the wall (tools/sf-cabin-clip.mjs has the
// limits, and lists one cabin at a time). node tools/test-sf-cabin-clip.mjs
import assert from 'node:assert/strict';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import { Worker, isMainThread, parentPort } from 'node:worker_threads';

if (isMainThread) {
  const { CABINS } = await import('./sf-cabin-faults.mjs');
  const left = Object.keys(CABINS),
    many = left.length,
    bad = [];
  // (a few at a time: each takes some seconds)
  await Promise.all(
    Array.from({ length: Math.min(4, availableParallelism()) }, () => new Promise((done, fail) => {
      const w = new Worker(fileURLToPath(import.meta.url)),
        next = () => (left.length ? w.postMessage(left.shift()) : w.terminate().then(done));
      w.on('error', fail);
      w.on('message', lines => (bad.push(...lines), next()));
      next();
    }))
  );
  assert.equal(bad.length, 0, `parts that cut into each other:\n${bad.join('\n')}`);
  console.log(`test-sf-cabin-clip: ${many} cabins, nothing cuts through anything it should not`);
} else {
  const { wrong } = await import('./sf-cabin-clip.mjs');
  parentPort.on('message', id => parentPort.postMessage(wrong(id).map(l => `${id}: ${l}`)));
}
