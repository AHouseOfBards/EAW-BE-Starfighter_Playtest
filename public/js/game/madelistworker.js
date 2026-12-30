// Writes files of a map of our own from their blocks in its packed list, off the page's and the battle's thread. A file
// written is handed over and not kept.
import { openBlock } from './madelist.js';

self.onmessage = async ({ data: { id, name, part } }) => {
  try {
    const { buffer } = await openBlock(name, part);
    postMessage({ id, buf: buffer }, [buffer]);
  } catch (e) {
    postMessage({ id, error: String(e?.message || e) });
  }
};
