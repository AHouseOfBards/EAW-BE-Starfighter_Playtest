// Writes the files of a map of our own from its packed list, one when it is asked for, off the page's and the battle's
// thread. The list stays packed here (some megabytes); a file written is handed over and not kept.
import { listedHere } from './madelist.js';

self.onmessage = async ({ data: { id, url, name } }) => {
  try {
    const buf = await listedHere(url, name, () => postMessage({}));
    postMessage({ id, buf }, buf ? [buf] : []);
  } catch (e) {
    postMessage({ id, error: String(e?.message || e) });
  }
};
