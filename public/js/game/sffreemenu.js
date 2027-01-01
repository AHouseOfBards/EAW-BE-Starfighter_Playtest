// Free Flight's map choice: space or ground, the map by its picture, and over land the time of day, the weather and the clouds.
import { skirmishMaps } from '../ted.js';
import { findRaidMaps, isRaidMap, isSceneMap } from './sfmodes.js';
import { BETA_MAPS, betaUnknown, downloadLine, findBetaMaps, setToCome } from './sfbetamaps.js';
import { bytesToCome, loadQuietly } from './sfpacks.js';
import { MapPick, copyOf, mapFacts, mapPicture } from './sfmappick.js';
import { CLOUD_WISHES } from './sfcloudrule.js';
import { sfMapName } from './sfmapnames.js';
import { WEATHER } from './sfweather.js';
import { TIMES } from './sftimeofday.js';
import { esc, openScreen } from './sfscreen.js';

const KEY = 'sbf.freeFlight';
const SPACE = 'space',
  GROUND = 'ground',
  // A site that gave no answer about our maps is asked again after this long (ms), and this often.
  AGAIN = 4000,
  TRIES = 15;

// Opens it. `maps`: the space maps this game has. `start({ mapFile, land, timeOfDay, weather, noClouds, beta })` when the pilot flies;
// `onClose` when they go back.
export async function openFreeMenu({ maps, start, onClose }) {
  let [lands, beta] = await Promise.all([findRaidMaps().catch(() => []), findBetaMaps().catch(() => [])]),
    files = { [SPACE]: maps.filter(m => !isRaidMap(m) && !isSceneMap(m)), [GROUND]: lands || [] };
  let at = { over: SPACE, time: '', weather: '', clouds: '' };
  try {
    at = { ...at, ...JSON.parse(localStorage.getItem(KEY) || '{}') };
  } catch {}
  const any = { [SPACE]: files[SPACE].length, [GROUND]: files[GROUND].length + beta.length + betaUnknown() };
  if (!any[at.over]) at.over = any[SPACE] ? SPACE : GROUND;
  const keep = () => {
    try {
      localStorage.setItem(KEY, JSON.stringify(at));
    } catch {}
  };
  const both = any[SPACE] && any[GROUND];
  const placeOf = m => (m.land ? 'groundMap' : 'spaceMap');
  let pick = null;
  const acts = {
    start() {
      const m = pick?.chosen;
      if (!m) return;
      at[placeOf(m)] = m.id;
      keep();
      if (m.beta) size(m.beta);
      screen.close(true);
      const can = (v, list) => (list?.includes(v) ? v : '');
      start({ mapFile: m.file, land: m.land, ...(m.beta ? { beta: m.beta.key } : {}), ...(m.land ? { timeOfDay: can(at.time, m.times), weather: at.weather === 'none' ? 'none' : can(at.weather, m.weather), noClouds: at.clouds === 'off' } : {}) });
    },
    over(b) {
      at.over = b.dataset.over;
      fill();
    },
    // (the map's time of day, weather or clouds)
    set(b) {
      at[b.dataset.key] = b.dataset.value;
      options();
      screen.$(`[data-key="${b.dataset.key}"][data-value="${b.dataset.value}"]`)?.focus();
    },
    map: b => pick.acts().map(b),
    filter: b => pick.acts().filter(b)
  };
  let started = false;
  const screen = openScreen({
    id: 'sf-free-menu',
    acts,
    onClose: () => {
      keep();
      if (!started) onClose?.();
    },
    html: `<div class="top"><button class="pl sfb tall" data-do="back"><span>Back</span></button><h1>Free Flight</h1>${
      both ? `<div class="row">${[SPACE, GROUND].map(k => `<button class="pl sfb tall" data-do="over" data-over="${k}"><span>${k === SPACE ? 'Space' : 'Ground'}</span></button>`).join('')}</div>` : ''
    }</div>
    <div class="cols" style="grid-template-columns:1fr 1fr"><div class="col"><div class="pl pad pick-top"></div><div class="dim late" hidden></div><div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(calc(22 * var(--u)),1fr))"></div></div>
    <div class="col"><div class="pl" style="flex:1;min-height:0"><div style="position:absolute;inset:0;display:flex;flex-direction:column"><div class="big"></div><div class="pad"><h1 class="name" style="font-size:calc(3.6 * var(--u));color:#f6efd8"></h1><p class="about dim" style="margin:calc(1 * var(--u)) 0 0;font-size:calc(2.1 * var(--u));line-height:1.35;white-space:pre-line" hidden></p></div></div></div>
    <div class="pl pad opts" hidden></div><button class="pl sfb go on" data-do="start"><span>Fly</span></button></div></div>`
  });
  const close = screen.close;
  screen.close = flying => {
    started = !!flying;
    close();
  };

  // One row of choices: `list` as [value, label].
  const row = (key, title, list) => {
    const on = list.some(([v]) => v === at[key]) ? at[key] : '';
    return `<span>${title}</span><div class="set">${list.map(([v, label]) => `<button class="pl sfb${v === on ? ' on' : ''}" data-do="set" data-key="${key}" data-value="${v}"><span>${label}</span></button>`).join('')}</div>`;
  };
  function options() {
    const m = pick.chosen,
      rows = !m?.land
        ? []
        : [
            // (a map with one light has nothing to choose)
            ...(m.times?.length > 1 ? [row('time', 'Time of day', [['', 'Random'], ...m.times.map(t => [t, TIMES[t]])])] : []),
            ...(m.weather?.length ? [row('weather', 'Weather', [['', 'Random'], ['none', 'Clear'], ...m.weather.map(k => [k, WEATHER[k].label])])] : []),
            // (with the rest, once the map is read: alone it would take the focus from what comes above it)
            ...(m.read ? [row('clouds', 'Clouds', CLOUD_WISHES.map(([none, label]) => [none ? 'off' : '', label]))] : [])
          ];
    const box = screen.$('.opts'),
      was = box.contains(document.activeElement) && document.activeElement.dataset;
    box.hidden = !rows.length;
    box.innerHTML = rows.length ? `<div class="opt">${rows.join('')}</div>` : '';
    // (drawn anew, it keeps the focus)
    if (was) (box.querySelector(`[data-key="${was.key}"][data-value="${was.value}"]`) || pick.chosen.el).focus({ focusVisible: true });
  }
  const nameOf = id => (id.startsWith('beta ') ? BETA_MAPS[id.slice(5)]?.name || 'That map' : sfMapName(id));
  // How much of a beta map is still to be downloaded: nothing, once it is here.
  const size = b => bytesToCome(b.at).then(n => setToCome(b, n));
  async function choose(m, moveFocus = false) {
    // (one that only stands in for a map that is not here is not remembered: that one may be there the next time)
    if (moveFocus) at[placeOf(m)] = m.id;
    loadQuietly(beta, m.beta);
    screen.$('.name').textContent = m.name;
    const about = screen.$('.about');
    const was = at[placeOf(m)] || '',
      instead = !moveFocus && pick.missing && !(betaUnknown() && was.startsWith('beta ')) ? `${nameOf(was)} is not available here. Another map was chosen.` : '';
    about.hidden = !m.beta && !instead;
    const say = () => pick.chosen === m && (about.textContent = m.beta ? `${instead}\n${m.beta.about}\n${downloadLine(m.beta)}`.trim() : instead);
    say();
    // (looked at again while it is quietly loaded: the line goes once it is here)
    const look = () => size(m.beta).then(() => say() !== false && downloadLine(m.beta) && screen.el.isConnected && setTimeout(look, 3000));
    if (m.beta) look();
    options();
    // (on to what the map has to choose, once that is known, and never to the button that flies: the next press would start it)
    const on = () => moveFocus && document.activeElement === m.el && screen.$('.opts button')?.focus({ focusVisible: true });
    if (moveFocus) m.el.focus({ focusVisible: true });
    on();
    const cv = await mapPicture(m);
    if (pick.chosen === m) screen.$('.big').replaceChildren(...(cv ? [copyOf(cv)] : []));
    Object.assign(m, await mapFacts(m), { read: true });
    if (pick.chosen === m) {
      options();
      on();
    }
  }
  function fill() {
    const land = at.over === GROUND;
    for (const b of screen.el.querySelectorAll('[data-over]')) b.classList.toggle('on', b.dataset.over === at.over);
    // (picking a map never flies it, however often: only the button does)
    pick = new MapPick(screen.el, m => choose(m, true));
    pick.show(files[at.over], land, at[land ? 'groundMap' : 'spaceMap'], land ? beta : []);
    late();
    if (pick.chosen) choose(pick.chosen, false);
  }
  // Our maps that the site gave no answer for come into the list when it does; the rest stays as the pilot left it.
  let tries = 0;
  const late = () => {
    screen.$('.late').hidden = at.over !== GROUND || !betaUnknown();
    screen.$('.late').textContent = tries < TRIES ? 'Beta maps are still loading.' : 'Beta maps could not be loaded. Open this screen again to retry.';
  };
  async function wait() {
    for (; betaUnknown() && tries < TRIES; tries++) {
      await new Promise(r => setTimeout(r, AGAIN));
      if (!screen.el.isConnected) return;
      const now = await findBetaMaps();
      if (!screen.el.isConnected) return;
      const other = now.length > beta.length || (pick.missing && !betaUnknown()),
        focus = document.activeElement,
        old = pick,
        chosen = old.chosen,
        on = old.maps.find(m => m.el === focus),
        typing = focus?.classList.contains('find');
      beta = now;
      if (!other || at.over !== GROUND) continue;
      fill();
      pick.goOn(old);
      if (typing) screen.$('.find').focus();
      else if (on) ((on === chosen ? pick.chosen : pick.maps.find(m => m.id === on.id)) || pick.chosen)?.el.focus({ focusVisible: true });
    }
    late();
  }
  fill();
  wait();
  (pick.chosen?.el || screen.$('[data-do="back"]')).focus();
  return true;
}
