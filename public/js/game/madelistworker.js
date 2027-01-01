// Writes files of a map of our own from their blocks in its packed list, off the page's and the battle's thread. A file
// written is handed over and not kept. A model can be asked for read already, with the shape that stops a craft: with two
// thousand of them that is most of what a page would do before such a map is there.
import { openBlock, openModel } from './madelist.js';
import { parseALO } from '../alo.js';
import { landStopsOf } from './collmesh.js';

const buffersOf = (model, stops) => {
  const all = new Set(),
    add = o => {
      for (const a of Object.values(o || {})) if (ArrayBuffer.isView(a)) all.add(a.buffer);
    };
  add(stops);
  for (const m of model.meshes) for (const { geometry: g } of m.subs) add(g), add(g?.vertices);
  return [...all];
};

self.onmessage = async ({ data: { id, name, part, read, bare } }) => {
  try {
    if (!read) {
      const { buffer } = await openBlock(name, part);
      return postMessage({ id, buf: buffer }, [buffer]);
    }
    const model = await openModel(part, parseALO, bare),
      stops = landStopsOf(model);
    postMessage({ id, buf: { model, stops } }, buffersOf(model, stops));
  } catch (e) {
    postMessage({ id, error: String(e?.message || e) });
  }
};
