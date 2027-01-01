self.onmessage = async e => {
  const { id, url } = e.data;
  try {
    const r = await fetch(url);
    if (!r.ok || r.status === 204) {
      postMessage({ id, buf: null });
      return;
    }
    // (a large file over a slow line: it says that it is coming, sfalive.js)
    const parts = [],
      from = (r.body || new Blob([]).stream()).getReader();
    let told = performance.now();
    for (let p; !(p = await from.read()).done; ) {
      parts.push(p.value);
      if (performance.now() - told < 1000) continue;
      told = performance.now();
      postMessage({ alive: true });
    }
    const buf = parts.length === 1 && parts[0].byteLength === parts[0].buffer.byteLength ? parts[0].buffer : await new Blob(parts).arrayBuffer();
    postMessage({ id, buf }, [buf]);
  } catch (err) {
    postMessage({ id, error: String((err && err.message) || err) + ': ' + url });
  }
};
