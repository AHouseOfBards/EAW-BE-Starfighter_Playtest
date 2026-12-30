// The map list's filter for the maps made for these modes (public/js/game/sfmappick.js), with no game installed.
import assert from 'node:assert/strict';
import { addOurMaps, isOurMap } from '../public/js/game/sfourmaps.js';
import { MapPick, mapFacts, mapPicture } from '../public/js/game/sfmappick.js';

const LAND = ['A.TED', 'B.TED', 'C.TED'];
addOurMaps(['b.ted', 'S2.TED']);
assert.deepEqual([...LAND, null].map(isOurMap), [false, true, false, false]);

// The list, with just enough of a page round it. `files`: the maps; `open` gives [labels of the filters, shown maps, badges].
function listOf(files, land, beta = [], at = null) {
  const parts = {},
    part = k => (parts[k] ||= { innerHTML: '', textContent: '', focus() {}, scrollIntoView() {} }),
    grid = {
      set innerHTML(html) {
        this.html = html;
        this.children = [...html.matchAll(/<(?:button|div class="sec" data-sec="(\w+)")/g)].map(([, sec]) => ({ dataset: { sec }, style: {}, classList: { toggle() {} }, setAttribute() {}, scrollIntoView() {}, querySelector: () => ({}) }));
      }
    },
    pick = new MapPick({ isConnected: false, querySelector: q => (q === '.grid' ? grid : part(q)) }, () => {});
  pick.show(files, land, at, beta);
  return {
    pick,
    look: () => [[...part('[data-sets]').innerHTML.matchAll(/<span>(.*?)<\/span><i>(\d+)/g)].map(m => m[1] + ' ' + m[2]), pick.maps.filter(m => !m.el.hidden).map(m => m.file)],
    heads: () => pick.secs.map(s => s.dataset.sec + (s.style.display === 'none' ? ' hidden' : '')),
    badges: grid.html.split('<button').slice(1).map(b => b.includes('class="ours"'))
  };
}
for (const [files, land, one] of [[LAND, true, 'B.TED'], [['S1.TED', 'S2.TED'], false, 'S2.TED']]) {
  const l = listOf(files, land),
    press = () => l.pick.acts().filter({ dataset: { set: 'ours', label: 'Starfighter Command' } });
  assert.deepEqual(l.look()[0], ['Starfighter Command 1']);
  assert.deepEqual(l.look()[1].length, files.length);
  assert.deepEqual(l.badges, l.pick.maps.map(m => m.file === one), 'only our map has the badge');
  press();
  assert.deepEqual(l.look()[1], [one]);
  press();
  assert.equal(l.look()[1].length, files.length);
  // (first in the row once the others are known)
  Object.assign(l.pick.maps[0], land ? { land: 'Snow' } : { size: 'Small' });
  l.pick.maps.slice(1).forEach(m => Object.assign(m, land ? { land: 'City' } : { size: 'Large' }));
  l.pick.filter();
  assert.equal(l.look()[0][0], 'Starfighter Command 1');
  assert(l.look()[0].length > 1);
}
// None of ours, or nothing else: no such filter.
for (const files of [['A.TED', 'C.TED'], ['B.TED']]) assert.deepEqual(listOf(files, true).look()[0], []);
// Beta maps: a section over the others, with a mark of their own, beside the ordinary map of the same file, which stays the
// one chosen by that file. Without any, no headings.
assert.deepEqual(listOf(LAND, true).heads(), []);
const beta = [{ key: 'A2', file: 'A.TED', name: 'New A', land: 'City', times: ['night'], weather: [] }],
  b = listOf(LAND, true, beta, 'A.TED');
assert.deepEqual(b.pick.maps.map(m => m.id), ['beta A2', ...b.pick.maps.slice(1).map(m => m.file)]);
assert.equal(b.pick.maps.length, 4);
assert.deepEqual(b.heads(), ['beta', 'all']);
assert.equal(b.badges[0], true);
assert.equal(b.pick.chosen.beta, undefined, 'the ordinary map by its file');
assert.equal(listOf(LAND, true, beta).pick.chosen.beta, undefined, 'none chosen before a pick');
assert.equal(listOf(LAND, true, beta, 'beta A2').pick.chosen.beta, beta[0]);
assert.equal(listOf(LAND, true, [], 'beta A2').pick.chosen.beta, undefined, 'a beta map this build has not');
assert.deepEqual(b.look()[0][0], 'Starfighter Command 2');
b.pick.find = 'new';
b.pick.filter();
assert.deepEqual(b.heads(), ['beta', 'all hidden']);
b.pick.find = 'b';
b.pick.filter();
assert.deepEqual(b.heads(), ['beta hidden', 'all']);
assert.deepEqual(await mapFacts(b.pick.maps[0]), { land: 'City', times: ['night'], weather: [] });
assert.equal(await mapPicture(b.pick.maps[0]), null, 'no picture, and nothing read for one');
console.log('sf map pick: ok');
