// The Options screen of a starfighter battle (public/js/game/sfgameoptions.js) with no game installed: each setting is the
// one the game's own Options keep, moves nothing else, and a reset puts back the game's own values.
import assert from 'node:assert/strict';

const store = new Map(),
  audio = {
    masterVolume: 1, sfxVolume: 0.7, voiceVolume: 0.9, musicVolume: 0.45, headphones: true,
    setMasterVolume(v) { this.masterVolume = v; },
    setHeadphones(on) { this.headphones = !!on; }
  },
  sliders = { sfxVol: 'sfxVolume', voiceVol: 'voiceVolume', musicVol: 'musicVolume' };
globalThis.localStorage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) };
let applied = 0,
  full = false;
globalThis.window = Object.assign(globalThis, { game: { audio }, applyGraphics: () => applied++, addEventListener() {}, removeEventListener() {} });
globalThis.Element = class {};
globalThis.devicePixelRatio = 1;
globalThis.innerWidth = 1920;
globalThis.innerHeight = 1080;
const element = () => ({ style: {}, dataset: {}, classList: { add() {}, remove() {}, toggle() {} }, setAttribute() {}, querySelectorAll: () => [], appendChild() {}, append() {}, remove() {}, addEventListener() {}, requestFullscreen: async () => void (full = true) });
globalThis.document = {
  documentElement: element(), body: element(), head: element(), addEventListener() {}, removeEventListener() {}, querySelectorAll: () => [], querySelector: () => null, createElement: element, createElementNS: element,
  get fullscreenElement() { return full ? this.documentElement : null; },
  exitFullscreen: async () => void (full = false),
  getElementById: id => (sliders[id] ? { set value(v) { this.v = v; }, dispatchEvent(e) { if (e.type === 'input') audio[sliders[id]] = +this.v; } } : null)
};
const { gameOptionGroups } = await import('../public/js/game/sfgameoptions.js');
const { resetGroup } = await import('../public/js/game/sfsettings.js');
const { gfx, gfxDefaults } = await import('../public/js/gfx.js');

const groups = gameOptionGroups([{ bloom: false, shader: 0 }, { bloom: true, shader: 3 }]),
  rows = groups.flatMap(g => g.rows),
  row = label => rows.find(r => r.label === label);
const start = JSON.stringify(gfx);
full = true;
for (const g of groups) resetGroup(g);
assert(full, 'a reset leaves the window as it is');
full = false;
const { level, ...fresh } = JSON.parse(JSON.stringify(gfx)),
  { level: _, ...own } = gfxDefaults;
assert.deepEqual(fresh, own, 'a reset is the game’s own picture');
assert(level === 1 && start.includes('"level":-1'));
assert.deepEqual([audio.masterVolume, audio.sfxVolume, audio.voiceVolume, audio.musicVolume, audio.headphones], [1, 0.7, 0.9, 0.45, true]);

for (const r of rows.filter(x => x.label !== 'Detail level')) {
  const others = () => rows.filter(x => x !== r && x.label !== 'Detail level').map(x => x.get()),
    before = others(),
    was = r.get(),
    to = r.list ? r.list.find(([v]) => v !== was)[0] : was === r.min ? r.max : r.min;
  r.set(to);
  assert.equal(r.get(), to, r.label);
  assert.deepEqual(others(), before, `${r.label} moves nothing else`);
  assert(r.list || typeof r.show(r.get()) === 'string', r.label);
  assert((r.note || '').split(' ').filter(Boolean).length <= 9, `${r.label}: a short note`);
  r.set(was);
}
// The same value again draws nothing anew (a slider being dragged gives it many times).
const n = applied;
row('Brightness').set(gfx.gamma);
assert.equal(applied, n);
row('Detail level').set(0);
assert.deepEqual([gfx.bloom, gfx.shader, gfx.level, row('Bloom').get()], [false, 0, 0, 0]);
assert.deepEqual(JSON.parse(store.get('swr-gfx')).level, 0, 'kept where the game keeps it');
assert(!gameOptionGroups([]).flatMap(g => g.rows).some(r => r.label === 'Detail level'), 'no levels, no row');
console.log('sf game options: ok');
