// The map list's filter for the maps made for these modes (public/js/game/sfmappick.js), with no game installed.
import assert from 'node:assert/strict';
import { addOurMaps, isOurMap } from '../public/js/game/sfourmaps.js';
import { MapPick } from '../public/js/game/sfmappick.js';

const LAND = ['A.TED', 'B.TED', 'C.TED'];
addOurMaps(['b.ted', 'S2.TED']);
assert.deepEqual([...LAND, null].map(isOurMap), [false, true, false, false]);

// The list, with just enough of a page round it. `files`: the maps; `open` gives [labels of the filters, shown maps, badges].
function listOf(files, land) {
  const parts = {},
    part = k => (parts[k] ||= { innerHTML: '', textContent: '', focus() {}, scrollIntoView() {} }),
    grid = {
      set innerHTML(html) {
        this.html = html;
        this.children = html.split('<button').slice(1).map(() => ({ style: {}, classList: { toggle() {} }, setAttribute() {}, scrollIntoView() {}, querySelector: () => ({}) }));
      }
    },
    pick = new MapPick({ isConnected: false, querySelector: q => (q === '.grid' ? grid : part(q)) }, () => {});
  pick.show(files, land);
  return {
    pick,
    look: () => [[...part('[data-sets]').innerHTML.matchAll(/<span>(.*?)<\/span><i>(\d+)/g)].map(m => m[1] + ' ' + m[2]), pick.maps.filter(m => !m.el.hidden).map(m => m.file)],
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
console.log('sf map pick: ok');
