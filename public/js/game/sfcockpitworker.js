// Makes the cockpits' surfaces and cabins away from the page (sfcockpitmake.js; asked by sfcockpitlink.js).
import { makeCabin, surfacePixels } from './sfcockpitmake.js';

onmessage = ({ data }) => {
  try {
    if (data.surface) {
      const pixels = surfacePixels(data.surface, data.n);
      postMessage({ surface: data.surface, n: data.n, pixels }, [pixels.buffer]);
    } else {
      const { made, give } = makeCabin(...data.cabin.split('@'));
      postMessage({ cabin: data.cabin, made }, give);
    }
  } catch (e) {
    postMessage({ ...data, failed: String(e?.stack || e) });
  }
};
