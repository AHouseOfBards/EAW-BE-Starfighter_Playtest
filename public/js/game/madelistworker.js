// Writes the models of a map of our own from its packed list, one when it is asked for, off the page's and the battle's
// thread. The list stays packed here (a few megabytes); a model written is handed over and not kept.
import { tableOf, writeModel } from './madelist.js';

let list = null;
const open = async url => {
  const r = await fetch(url);
  if (!r.ok || r.status === 204) return null;
  const bytes = new Uint8Array(await r.arrayBuffer());
  return { bytes, table: tableOf(bytes) };
};
self.onmessage = async ({ data: { id, url, name } }) => {
  try {
    const l = await (list ||= open(url)),
      out = l && (await writeModel(l.bytes, l.table, name));
    postMessage({ id, buf: out ? out.buffer : null }, out ? [out.buffer] : []);
  } catch (e) {
    postMessage({ id, error: String(e?.message || e) });
  }
};
