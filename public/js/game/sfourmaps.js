// The maps made anew for these modes, by their file. Whoever has such a map says so here once, beside what else it knows of it;
// the map lists (sfmappick.js) ask.
const OURS = new Set();
export const addOurMaps = files => files.forEach(file => OURS.add(file.toUpperCase()));
export const isOurMap = file => OURS.has(String(file || '').toUpperCase());
