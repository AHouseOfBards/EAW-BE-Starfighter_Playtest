// Choosing a map by its picture: a grid of the maps, filters that say how many each leaves, and a search by name. What the
// filters go by is read from the map files: nothing is guessed.
import { loadMap, loadMapPreview, mapHeader, mapPlaySize } from '../ted.js';
import { loadTextureCanvas } from '../dds.js';
import { loadLandTables } from './landtables.js';
import { weatherKinds } from './sfweather.js';
import { fitSkies } from './sfland.js';
import { sfMapName } from './sfmapnames.js';
import { isOurMap } from './sfourmaps.js';
import { TIMES, timesOf } from './sftimeofday.js';
import { esc } from './sfscreen.js';

// A space map's size, by its play area.
const SIZES = [
  [11000 ** 2, 'Small'],
  [12500 ** 2, 'Medium'],
  [18500 ** 2, 'Large'],
  [30000 ** 2, 'Huge'],
  [Infinity, 'Massive']
];
// The game's kinds of land, as players would call them.
const LANDS = { ARCTIC: 'Snow', DESERT: 'Desert', VOLCANIC: 'Volcanic', TEMPERATE: 'Plains', FOREST: 'Forest', SWAMP: 'Swamp', URBAN: 'City' };

// What is known of each map, once for the page: { name, size, nebulae } in space, { name, land, times, weather } over land.
const known = new Map();
async function read(file, land) {
  const map = await loadMap(file);
  if (!land) return { nebulae: map.objects.some(o => o.type?.bool('Is_Nebula') || o.type?.bool('Is_Ion_Storm')) };
  const { environments } = fitSkies(map, file),
    tables = await loadLandTables().catch(() => null);
  return {
    land: LANDS[String(map.terrainType || '').toUpperCase()] || '',
    times: timesOf(file, environments),
    weather: weatherKinds(map.terrainType, environments, tables?.scenarios)
  };
}
export function mapFacts({ file, land, beta }) {
  if (beta) return Promise.resolve({ land: beta.land, times: beta.times, weather: beta.weather });
  if (!known.has(file)) known.set(file, read(file, land).catch(() => ({})));
  return known.get(file);
}
const sizeOf = async file => {
  const s = await mapPlaySize(file).catch(() => null);
  return s ? SIZES.find(([most]) => s.width * s.height < most)[1] : '';
};

// A still of our own, by its path from the site's root, as a canvas.
async function stillOf(path) {
  const im = new Image();
  im.src = (globalThis.SWR_BASE || '') + path;
  await im.decode();
  return copyOf(im);
}

const pictures = new Map();
// (the battle inside Bespin's clouds has a picture of plain orange: its sky in place of that)
const SKY_FOR = { '_MP_SPACE_BESPIN.TED': 'W_SKY_BESPIN.dds' },
  readPicture = async file => (SKY_FOR[file.toUpperCase()] && (await loadTextureCanvas(SKY_FOR[file.toUpperCase()]).catch(() => null))) || loadMapPreview(file).catch(() => null);
// (`m`: a map of the list. A beta map's files are not read for it: it has a still, or no picture.)
export function mapPicture({ file, beta }) {
  const k = beta ? 'beta ' + beta.key : file;
  if (!pictures.has(k)) pictures.set(k, !beta ? readPicture(file) : beta.picture ? stillOf(beta.picture).catch(() => null) : Promise.resolve(null));
  return pictures.get(k);
}

export class MapPick {
  // `box`: where the filters (`.pick-top`) and the grid (`.grid`) are. `onPick(map)`: a map chosen ({ file, name,
  // land }, and the rest once read).
  constructor(box, onPick) {
    this.box = box;
    this.onPick = onPick;
    this.sets = {};
    this.find = '';
  }

  // Shows `files`, with the map `file` chosen, or else the first of them. `beta`: beta maps (sfbetamaps.js findBetaMaps), which get a
  // section of their own over the others; each goes by `id`, as the ordinary map of its file is in the list too.
  show(files, land, file = null, beta = []) {
    this.land = land;
    // (the list shown before this one, by another picker, stops writing here)
    this.box.sfPick = this;
    this.maps = files.map(file => ({ file, land, name: sfMapName(file), planet: mapHeader(file)?.planet || '', ours: isOurMap(file), id: file })).sort((a, b) => a.name.localeCompare(b.name));
    const listed = this.maps.length;
    this.maps.unshift(...beta.map(b => ({ file: b.file, land: true, name: b.name, planet: '', ours: true, beta: b, id: 'beta ' + b.key })));
    this.sets = {};
    this.find = '';
    const asked = this.maps.find(m => m.id === file);
    this.chosen = asked || this.maps[beta.length] || this.maps[0] || null;
    this.missing = !!file && !asked;
    this.box.querySelector('.pick-top').innerHTML = `<div class="row"><h2>Maps</h2><span class="dim" data-count></span><span class="sp"></span><input class="find" placeholder="Search by name" spellcheck="false" autocomplete="off"></div><div class="set" data-sets></div>`;
    const input = this.box.querySelector('.find');
    input.oninput = () => {
      this.find = input.value.trim().toLowerCase();
      this.filter();
    };
    const grid = (this.grid = this.box.querySelector('.grid'));
    const card = (m, i) => `<button class="pl card" data-do="map" data-i="${i}"><span class="im"></span>${m.ours ? `<span class="ours">${m.beta ? 'Beta' : 'SC'}</span>` : ''}<span class="nm">${esc(m.name)}<span></span></span></button>`,
      cards = this.maps.map(card);
    if (beta.length) {
      cards.splice(beta.length, 0, listed ? `<div class="sec" data-sec="all"><h2>All Maps</h2></div>` : '');
      cards.unshift(`<div class="sec" data-sec="beta"><h2>Beta Maps</h2><p>Still being worked on.</p></div>`);
    }
    grid.innerHTML = cards.join('');
    const els = [...grid.children].filter(e => !e.dataset?.sec);
    this.maps.forEach((m, i) => (m.el = els[i]));
    this.secs = [...grid.children].filter(e => e.dataset?.sec);
    this.mark();
    this.filter();
    this.chosen?.el.scrollIntoView({ block: 'center' });
    this.load();
  }

  // Goes on as the list `old`, which this one takes the place of, was left: its search and its filters.
  goOn(old) {
    this.find = old.find;
    this.sets = { ...old.sets };
    this.box.querySelector('.find').value = old.find;
    this.filter();
  }

  // Pictures and facts come in as they are read: those of the maps in view first.
  async load() {
    const maps = this.maps,
      live = () => this.maps === maps && this.box.sfPick === this && this.box.isConnected,
      inView = m => {
        const g = this.grid.getBoundingClientRect(),
          r = m.el.getBoundingClientRect();
        return r.height && r.bottom > g.top && r.top < g.bottom;
      };
    const left = new Set(maps),
      picture = async () => {
        while (live() && left.size) {
          const m = [...left].find(inView) || left.values().next().value;
          left.delete(m);
          const at = await mapPicture(m);
          if (at && live()) m.el.querySelector('.im').replaceChildren(copyOf(at));
        }
      };
    const pics = Promise.all([picture(), picture(), picture()]);
    if (!this.land) {
      await Promise.all(maps.map(async m => (m.size = await sizeOf(m.file))));
      if (live()) this.filter();
    }
    await pics;
    // (one map at a time: each is read whole)
    for (const m of [this.chosen, ...maps]) {
      if (!m || !live()) return;
      if (!m.read) Object.assign(m, await mapFacts(m), { read: true });
      await new Promise(r => setTimeout(r));
    }
    if (live()) {
      this.all = true;
      this.filter();
    }
  }

  // The filters: { set: [[label, test]] }. One of a set is on at a time. A set comes up once it is known of every map.
  groups() {
    const has = k => this.maps.every(m => m[k] !== undefined),
      of = (list, test) => list.map(v => [v, m => test(m, v)]),
      ours = [['Starfighter Command', m => m.ours]];
    if (!this.land)
      return {
        ours,
        ...(has('size') && { size: of(SIZES.map(s => s[1]), (m, v) => m.size === v) }),
        ...(has('nebulae') && {
          nebulae: [
            ['Nebulae', m => m.nebulae],
            ['No nebulae', m => !m.nebulae]
          ]
        })
      };
    return {
      ours,
      ...(has('land') && { land: of([...new Set(Object.values(LANDS))], (m, v) => m.land === v) }),
      ...(has('times') && { time: Object.entries(TIMES).map(([k, v]) => [v, m => m.times.includes(k)]) })
    };
  }

  filter() {
    const groups = this.groups(),
      tests = Object.entries(groups).map(([k, list]) => [k, list.find(([label]) => label === this.sets[k])?.[1]]),
      named = m => !this.find || (m.name + ' ' + m.planet).toLowerCase().includes(this.find),
      left = (m, but) => named(m) && tests.every(([k, t]) => k === but || !t || t(m));
    let shown = 0;
    for (const m of this.maps) {
      const on = left(m);
      m.el.hidden = !on;
      m.el.style.display = on ? '' : 'none';
      shown += on;
      m.el.querySelector('.nm span').textContent = (this.land ? [m.land !== true && m.land, m.times?.includes('night') && TIMES.night] : [m.size, m.nebulae && 'nebulae']).filter(Boolean).join(', ');
    }
    // (no heading over none)
    for (const s of this.secs) s.style.display = this.maps.some(m => !m.el.hidden && !!m.beta === (s.dataset.sec === 'beta')) ? '' : 'none';
    this.box.querySelector('[data-count]').textContent = shown === this.maps.length ? `${shown}` : `${shown} of ${this.maps.length}`;
    // (none that would show every map, or none)
    this.box.querySelector('[data-sets]').innerHTML = Object.entries(groups)
      .map(([k, list]) => {
        const use = list.map(([label, test]) => [label, this.maps.filter(m => left(m, k) && test(m)).length, this.maps.filter(test).length]).filter(([, , all]) => all > 0 && all < this.maps.length);
        return use.map(([label, n]) => `<button class="pl sfb${this.sets[k] === label ? ' on' : ''}" data-do="filter" data-set="${k}" data-label="${label}"><span>${label}</span><i>${n}</i></button>`).join('');
      })
      .join('');
  }

  // The buttons' own acts (openScreen's).
  acts() {
    return {
      map: b => {
        const m = this.maps[+b.dataset.i];
        this.chosen = m;
        this.mark();
        this.onPick(m);
      },
      filter: b => {
        const { set, label } = b.dataset;
        this.sets[set] = this.sets[set] === label ? null : label;
        this.filter();
        this.box.querySelector(`[data-set="${set}"][data-label="${label}"]`)?.focus();
        this.chosen?.el.scrollIntoView({ block: 'nearest' });
      }
    };
  }

  mark() {
    for (const m of this.maps) {
      m.el.classList.toggle('on', m === this.chosen);
      m.el.setAttribute('aria-pressed', String(m === this.chosen));
    }
  }
}

// (a canvas can be in one place only)
export function copyOf(cv) {
  const c = document.createElement('canvas');
  c.width = cv.width;
  c.height = cv.height;
  c.getContext('2d').drawImage(cv, 0, 0);
  return c;
}
