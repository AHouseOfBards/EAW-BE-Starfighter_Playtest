// Set Up Battle, alone or as a host: the mode, the map by its picture, the mode's options, and the two sides. It keeps its choices where
// the lobby does (lobby.js loadSetup), and hands the battle the same set-up.
import { DIFFICULTY } from './sfdifficulty.js';
import { DS_VARIANTS, SF_MODES, findRaidMaps, isRaidMap, raidMapsKnown, sfMapFilter, sfModeFog, sfModeKey, sfPilotsPerSide, sfSquadsPerSide } from './sfmodes.js';
import { loadSetup, saveSetup } from './lobby.js';
import { contentNow } from '../content.js';
import { listLocalPref, setListLocalPref } from './lobbycontent.js';
import { rosterForFaction, sfFactionsOf, sfPicks, sfSideLabel, submodNote } from './sffactions.js';
import { hardcoreLabel } from './sfhardcore.js';
import { sfOptionsIn, sfSetupOptions } from './sfoptions.js';
import { MapPick, copyOf, mapFacts, mapPicture } from './sfmappick.js';
import { TIMES } from './sftimeofday.js';
import { SETS, setsOf } from './sflandsets.js';
import { CLOUD_WISHES } from './sfcloudrule.js';
import { WEATHER } from './sfweather.js';
import { db } from '../gamedata.js';
import { esc, openScreen } from './sfscreen.js';

const MODES = ['bf2_fleet_battle', 'flash_action', 'deep_strike'];
const LEVELS = ['easy', 'medium', 'hard', 'hardcore'];

// One row of options: { title, list: [[label, on, pick]] }. Built from the settings `st` for the mode, the sides' names and
// the map chosen (its times of day and weather once read).
export function setupRows(st, { sides = ['', ''], map = null, raids = !!raidMapsKnown()?.length } = {}) {
  const one = (title, key, list) => ({ title, list: list.map(([v, label]) => [label, st[key] === v, () => (st[key] = v)]) }),
    flip = (label, key, not = false) => [label, !!st[key] !== not, () => (st[key] = !st[key])],
    ground = st.mode === 'deep_strike' && st.dsVariant === 'ground',
    rows = [];
  if (st.mode === 'bf2_fleet_battle')
    rows.push(
      { title: 'Squadrons a side', list: [...SF_MODES[st.mode].sizes].reverse().map(n => [String(n), sfSquadsPerSide(st.mode, { squads: st.fbSquadrons }) === n, () => (st.fbSquadrons = n)]) },
      one('Capital ships a side', 'fbMoreShips', [
        [false, '30'],
        [true, '60']
      ]),
      { title: 'Large ships', list: [flip('Command ships', 'fbNoCommand', true), flip('Dreadnoughts', 'fbNoDread', true)] },
      one('Layout', 'fbLines', [
        [false, 'Melee'],
        [true, 'Battle lines']
      ]),
      {
        title: 'Background battle',
        list: [
          ['Full', false, false],
          ['Half', true, false],
          ['None', false, true]
        ].map(([label, half, none]) => [label, !!st.fbNoBackdrop === none && (none || !!st.fbHalfBackdrop === half), () => Object.assign(st, { fbHalfBackdrop: half, fbNoBackdrop: none })])
      }
    );
  if (st.mode === 'deep_strike') {
    rows.push(
      one('Target', 'dsVariant', [['', 'Random'], ...Object.entries(DS_VARIANTS).filter(([k]) => k !== 'ground' || raids)]),
      one('Attackers', 'dsRole', [
        ['attack', sides[0]],
        ['defend', sides[1]]
      ])
    );
    // (a choice this map does not have counts as Random, and is kept for the next map that has it)
    const has = (key, list) => ({ ...one('', key, list), list: list.map(([v, label]) => [label, (list.some(([x]) => x === st[key]) ? st[key] : '') === v, () => (st[key] = v)]) });
    if (ground && map?.times?.length > 1) rows.push({ ...has('dsTime', [['', 'Random'], ...map.times.map(t => [t, TIMES[t]])]), title: 'Time of day' });
    if (ground && map?.weather?.length) rows.push({ ...has('dsWeather', [['', 'Random'], ['none', 'Clear'], ...map.weather.map(k => [k, WEATHER[k].label])]), title: 'Weather' });
    if (ground) rows.push(one('Clouds', 'dsNoClouds', CLOUD_WISHES));
    // (what the defenders' base can have)
    const sets = ground ? setsOf(st.teamFactions?.[st.dsRole === 'defend' ? 0 : 1]) : [];
    if (sets.length > 1) rows.push({ ...has('dsSet', [['', 'Random'], ...sets.map(k => [k, SETS[k].label])]), title: 'First objective' });
  }
  if (!ground)
    rows.push({ title: 'Map objects', list: [flip('Asteroids', 'mapAsteroids'), flip('Nebulae and ion storms', 'mapNebulae'), flip('Structures', 'mapStructures'), flip('Small moons and planets', 'mapScenery')] });
  rows.push(one('Difficulty', 'level', [...LEVELS.filter(k => k !== 'hardcore').map(k => [k, DIFFICULTY[k].name || k[0].toUpperCase() + k.slice(1)]), ['hardcore', hardcoreLabel().replace(/ AI$/, '')]]));
  return rows;
}

// The battle's set-up (main.js launch) from the settings: what the lobby's Start gives it.
export function setupBattle(st, factions, { credits, popCap, colors = [] } = {}) {
  return {
    mode: 'space',
    mapFile: st.mapFile,
    preBuilt: true,
    credits,
    popCap,
    fog: sfModeFog(st.mode),
    teamFactions: sfPicks(st.teamFactions, factions),
    players: [
      { human: true, team: 0, color: colors[0], auto: false },
      { human: false, team: 1, difficulty: st.level, color: colors[1], auto: false }
    ],
    spaceBattlefront: true,
    starfighterMode: st.mode,
    ...(o => (o ? { sfOptions: o } : {}))(sfSetupOptions(st, st.mode, st.dsRole === 'defend' ? 1 : 0))
  };
}

// The settings to begin with, from the ones `saved` last.
export function setupState(saved, factions, init) {
  const ai = saved?.slots?.find(s => LEVELS.includes(s?.kind))?.kind;
  return {
    mode: MODES.includes(sfModeKey(saved?.mode)) ? sfModeKey(saved.mode) : MODES[0],
    mapFile: saved?.mapFile || '',
    teamFactions: init.teamFactions.map((f, i) => (factions.includes(saved?.teamFactions?.[i]) ? saved.teamFactions[i] : f)),
    dsRole: saved?.dsRole === 'defend' ? 'defend' : 'attack',
    level: ai || 'medium',
    ...sfOptionsIn(saved)
  };
}

// The host's own part: how others get in, and what the game list calls the battle.
const invite = host => {
  const box = (key, label, value, more = '') => `<label><span>${label}</span><input class="find" data-host="${key}" value="${esc(value)}" spellcheck="false" autocomplete="off" ${more}></label>`,
    // (mods that are not on the Workshop are only counted on the game list, unless the host says otherwise)
    locals = (contentNow()?.mods || []).some(m => !/^\d{1,20}$/.test(String(m.workshop ?? '')));
  return `<div class="pl pad host"><div class="row"><h2>Invite friends</h2><span class="sp"></span><span class="dim say" aria-live="polite"></span></div>
    <div class="row"><div class="code">Join code: <b>${host.id}</b></div><span class="dim seats"></span><button class="pl sfb on" data-do="copy"><span>Copy link</span></button></div>
    <div class="fields">${box('name', 'Your name', host.name, 'maxlength="24"')}${box('title', 'Battle name', host.title, `maxlength="48" placeholder="${esc(`${host.name}'s battle`)}"`)}${box('password', 'Password', host.password, 'type="password" maxlength="24" autocomplete="new-password" placeholder="None"')}</div>
    ${locals ? `<button class="pl sfb${listLocalPref() ? ' on' : ''}" aria-pressed="${listLocalPref()}" data-do="locals"><span>Show my local mods by name in the game list</span></button>` : ''}</div>`;
};

// Opens it. `maps`: the space maps this game has; `init`: { teamFactions, credits, popCap, players } as the lobby's;
// `start(setup)` launches, `cancel` is Back. `host` (sfhostgame.js HostGame): others can join, and it starts the battle.
export async function openSetup({ maps, factions, init, start, cancel, host = null }) {
  await findRaidMaps().catch(() => null);
  const saved = loadSetup(true),
    st = setupState(saved, factions, init),
    colors = [0, 1].map(i => saved?.slots?.[i]?.color || init.players?.[i]?.color),
    space = maps.filter(m => !isRaidMap(m)),
    lastMap = { space: '', ground: '' },
    own = f => db.text.get(String(db.faction(f)?.str('Text_ID') || '').toUpperCase()) || f,
    label = f => sfSideLabel(f, factions, own(f)),
    ground = () => st.mode === 'deep_strike' && st.dsVariant === 'ground';
  // (kept from a game that has ground bases to attack, in one that has none)
  if (st.dsVariant === 'ground' && raidMapsKnown()?.length === 0) st.dsVariant = '';
  lastMap[isRaidMap(st.mapFile) ? 'ground' : 'space'] = st.mapFile;
  let pick = null,
    changing = -1,
    listed = '',
    flown = false;
  const fit = sfMapFilter(() => screen?.el.isConnected && fill());
  const remember = () =>
    saveSetup(
      {
        ...saved,
        mode: st.mode,
        kind: st.mode,
        variant: st.mode,
        custom: false,
        mapFile: st.mapFile,
        teamFactions: st.teamFactions,
        dsRole: st.dsRole,
        ...sfOptionsIn(st),
        slots: [
          { kind: 'you', team: 0, color: colors[0], auto: false },
          { kind: st.level, team: 1, color: colors[1], auto: false }
        ]
      },
      true
    );

  let starting = false;
  const acts = {
    async start() {
      const m = pick.chosen;
      if (!m || starting) return;
      const
        // (what this map does not have is not asked of it)
        asked = m?.read && ground() ? { ...st, dsTime: m.times?.includes(st.dsTime) ? st.dsTime : '', dsWeather: st.dsWeather === 'none' || m.weather?.includes(st.dsWeather) ? st.dsWeather : '' } : st;
      const setup = setupBattle(asked, factions, { credits: init.credits, popCap: init.popCap, colors });
      if (host) {
        starting = true;
        const ok = await host.start(setup).catch(e => host.say(e.message));
        starting = false;
        if (!ok) return;
      }
      flown = true;
      screen.close();
      if (!host) start(setup);
    },
    copy() {
      const done = () => host.say('Link copied'),
        by = () => {
          const t = Object.assign(document.createElement('textarea'), { value: host.link });
          t.style.cssText = 'position:fixed;opacity:0';
          document.body.append(t);
          t.select();
          const ok = document.execCommand('copy');
          t.remove();
          screen.$('[data-do="copy"]').focus();
          ok ? done() : host.say(host.link);
        };
      navigator.clipboard?.writeText ? navigator.clipboard.writeText(host.link).then(done, by) : by();
    },
    locals(b) {
      setListLocalPref(!listLocalPref());
      b.classList.toggle('on', listLocalPref());
      b.setAttribute('aria-pressed', listLocalPref());
    },
    mode(b) {
      st.mode = b.dataset.mode;
      fill();
      screen.$(`[data-mode="${st.mode}"]`)?.focus();
    },
    opt(b) {
      const { row, i } = b.dataset;
      rows[row].list[i][2]();
      fill();
      screen.$(`[data-row="${row}"][data-i="${i}"][data-do="opt"]`)?.focus();
    },
    change(b) {
      changing = changing === +b.dataset.team ? -1 : +b.dataset.team;
      teams();
      screen.$(changing < 0 ? `[data-do="change"][data-team="${b.dataset.team}"]` : '[data-do="side"].on')?.focus();
    },
    side(b) {
      st.teamFactions = sfPicks(st.teamFactions, factions);
      const t = changing,
        f = b.dataset.side;
      if (st.teamFactions[1 - t] === f) st.teamFactions[1 - t] = st.teamFactions[t];
      st.teamFactions[t] = f;
      changing = -1;
      teams();
      options();
      screen.$(`[data-do="change"][data-team="${t}"]`)?.focus();
    },
    back() {
      if (changing >= 0) {
        const t = changing;
        changing = -1;
        teams();
        screen.$(`[data-do="change"][data-team="${t}"]`)?.focus({ focusVisible: true });
        return;
      }
      screen.close();
    },
    map: b => pick.acts().map(b),
    filter: b => pick.acts().filter(b)
  };
  const screen = openScreen({
    id: 'sf-setup',
    acts,
    onClose() {
      remember();
      if (flown) return;
      host?.close();
      cancel?.();
    },
    html: `<div class="top"><button class="pl sfb tall" data-do="back"><span>Back</span></button><h1>Set Up Battle</h1><div class="row">${MODES.map(m => `<button class="pl sfb tall" data-do="mode" data-mode="${m}"><span>${SF_MODES[m].label}</span></button>`).join('')}</div></div>
    <div class="cols" style="grid-template-columns:1.2fr 1.2fr 1fr"><div class="col"><div class="pl pad target" hidden></div><div class="pl pad pick-top"></div><div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(calc(20 * var(--u)),1fr))"></div></div>
    <div class="col"><div class="pl" style="flex:1;min-height:calc(24 * var(--u))"><div style="position:absolute;inset:0;display:flex;flex-direction:column"><div class="big"></div><div class="pad"><h1 class="name" style="font-size:calc(3.6 * var(--u));color:#f6efd8"></h1></div></div></div><div class="pl pad opts"></div></div>
    <div class="col">${host ? invite(host) : ''}<div class="teams"></div><button class="pl sfb go on" data-do="start"><span>Start</span></button></div></div>`
  });

  if (host) {
    host.say = text => screen.el.isConnected && (screen.$('.say').textContent = text);
    for (const box of screen.el.querySelectorAll('[data-host]')) {
      box.oninput = () => {
        host[box.dataset.host] = box.value;
        // (the name the game list uses when none is given: sfhostgame.js)
        if (box.dataset.host === 'name') screen.el.querySelector('[data-host="title"]').placeholder = `${box.value}'s battle`;
      };
    }
    host.open();
  }

  const note = submodNote();
  let rows = [];
  function options() {
    const sides = sfPicks(st.teamFactions, factions).map(label);
    rows = setupRows(st, { sides, map: pick?.chosen });
    // (what a Deep Strike is against also decides which maps there are: it stands over them)
    const button = (n, tall) => rows[n].list.map(([text, on], i) => `<button class="pl sfb${tall}${on ? ' on' : ''}" aria-pressed="${on}" data-do="opt" data-row="${n}" data-i="${i}"><span>${esc(text)}</span></button>`).join(''),
      target = rows.findIndex(r => r.title === 'Target');
    screen.$('.target').innerHTML = target < 0 ? '' : `<h2>Target</h2><div class="set">${button(target, ' tall')}</div>`;
    screen.$('.target').hidden = target < 0;
    screen.$('.opts').innerHTML = `<div class="opt">${rows
      .map((r, n) => n === target ? '' : `<span>${r.title}</span><div class="set">${button(n, '')}</div>`)
      .join('')}</div>${note ? `<div class="dim">${esc(note)}</div>` : ''}`;
  }
  function teams() {
    const now = sfPicks(st.teamFactions, factions);
    if (host) screen.$('.seats').textContent = `Up to ${2 * sfPilotsPerSide(st.mode, sfSetupOptions(st, st.mode, 0))} players`;
    screen.$('.teams').innerHTML = now
      .map((f, t) => {
        const role = (t ? 'Enemy side' : 'Your side') + (st.mode === 'deep_strike' ? ((st.dsRole === 'defend') === !!t ? ' · Attackers' : ' · Defenders') : ''),
          body =
            changing === t
              ? sfFactionsOf(factions).map(x => `<button class="pl sfb${x === f ? ' on' : ''}" data-do="side" data-side="${esc(x)}"><span>${esc(label(x))}</span></button>`).join('')
              : `<h3>Craft</h3>${rosterForFaction(f).map(r => `<div class="craft">${esc(r.name)}</div>`).join('')}`;
        return `<div class="pl pad team ${t ? 'them' : 'us'}"><h2>${esc(label(f))}</h2><div class="dim">${role}</div><button class="pl sfb" data-do="change" data-team="${t}"><span>Change faction</span></button><div class="list">${body}</div></div>`;
      })
      .join('');
  }
  async function choose(m, moveFocus = false) {
    st.mapFile = lastMap[ground() ? 'ground' : 'space'] = m.file;
    screen.$('.name').textContent = m.name;
    if (moveFocus) {
      const target = screen.$('.opts button') || screen.$('[data-do="change"]') || screen.$('[data-do="start"]');
      target?.focus({ focusVisible: true });
    }
    const cv = await mapPicture(m);
    if (pick.chosen === m) screen.$('.big').replaceChildren(...(cv ? [copyOf(cv)] : []));
    Object.assign(m, await mapFacts(m), { read: true });
    if (pick.chosen !== m) return;
    // (drawn anew, the options keep the focus on the same button: by its words, as a map can bring rows of its own)
    const { do: act, row, i } = document.activeElement?.dataset || {},
      was = act === 'opt' && [rows[row].title, rows[row].list[i][0]];
    options();
    if (!was) return;
    const n = rows.findIndex(r => r.title === was[0]),
      at = rows[n]?.list.findIndex(([text]) => text === was[1]);
    (screen.$(`[data-row="${n}"][data-i="${at}"]`) || screen.$('.opts button'))?.focus({ focusVisible: true });
  }
  // Everything that follows from the mode and its target; the maps only when they are other ones.
  function fill() {
    for (const b of screen.el.querySelectorAll('[data-mode]')) b.classList.toggle('on', b.dataset.mode === st.mode);
    const land = ground(),
      files = fit(st.mode, space, land ? 'ground' : '');
    if (listed !== files.join('|')) {
      listed = files.join('|');
      pick = new MapPick(screen.el, m => choose(m, true));
      pick.show(files, land, lastMap[land ? 'ground' : 'space']);
      if (pick.chosen) choose(pick.chosen, false);
    }
    options();
    teams();
  }
  fill();
  // (the first thing to choose, and not the button that starts the battle: a second press would)
  screen.$(`[data-mode="${st.mode}"]`).focus();
  return true;
}
