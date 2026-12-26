// Pilot Stats on screen: the screen on Starfighter Command's menu, and the line about the battle just flown on its end
// screen. The numbers are sfrecord.js's; the look is the scoreboard's (sfscoreboard.js). Mouse, keyboard and controller
// (menupad.js reads it, as in the game's own dialogs).
import { padStep, registerPadDialog, unregisterPadDialog } from './menupad.js';
import { SF_FACTIONS, rosterForFaction, sfSource } from './sffactions.js';
import { ACADEMY_DRONES } from './sfacademyparts.js';
import { SF_MODES } from './sfmodes.js';
import { craftPicture } from './sfhangar.js';
import { esc } from './sfscoreboard.js';
import { battleFlown, settle } from './sflogbook.js';
import { DEATH_KINDS, DIFFICULTIES, KILL_KINDS, damagedNote, readStats, resetStats, rowFacts, statsFile, statsFromFile, statsState, sumStats, writeStats } from './sfrecord.js';

const LEVEL = Object.fromEntries(ACADEMY_DRONES.map(d => [d.skill, d])); // (each difficulty's name and colour)
const KIND_NAMES = { fighter: 'Fighters', bomber: 'Bombers', hero: 'Heroes', corvette: 'Corvettes', frigate: 'Frigates and cruisers', transport: 'Transports', capital: 'Capital ships', ground: 'Base buildings' };
const DEATH_NAMES = { craft: 'Enemy craft', ship: 'Ship weapons', gun: 'AA guns', crash: 'Crashes', out: 'Leaving the battlefield', other: 'Other' };
const MODES = ['flash_action', 'bf2_fleet_battle', 'deep_strike'];
const RESULT = { win: ['Won', '#8fe3a6'], loss: ['Lost', '#ff9b84'], none: ['Left early', '#b8b09c'] };

// --- numbers as text
const n0 = v => Math.round(v).toLocaleString('en-US');
const share = (a, b) => (b > 0 ? `${Math.round((100 * a) / b)}%` : '–');
// (kills per death; with no deaths, the kills)
const kd = (a, b) => (b > 0 ? (a / b).toFixed(2) : n0(a));
const best = v => (v > 0 ? n0(v) : '–');
export function flightTime(s) {
  const m = Math.floor(s / 60);
  return m >= 60 ? `${n0(Math.floor(m / 60))}h ${m % 60}m` : m > 0 ? `${m}m` : `${Math.round(s)}s`;
}
const modeName = k => SF_MODES[k]?.label || k;
const sideName = k => SF_FACTIONS[k]?.label || k;
const craftName = (data, id) => data.names[id] || id.split('|')[1]?.replace(/_/g, ' ') || '';

const CSS = `
#sf-pilot-stats{--u:clamp(.7px,min(100vh / 740,100vw / 1240),2.25px);position:fixed;inset:0;z-index:330;display:flex;align-items:center;
justify-content:center;background:radial-gradient(ellipse at center,rgba(6,9,14,.72) 0%,rgba(2,4,8,.92) 100%);color:#e8dfc8;user-select:none;
font-family:'EmpireAtWar-Medium','EmpireAtWar','Eurostile','Segoe UI',Tahoma,'DejaVu Sans',sans-serif;font-size:calc(13 * var(--u))}
#sf-pilot-stats *{box-sizing:border-box}
#sf-pilot-stats .frame{width:min(calc(1190 * var(--u)),97vw);height:min(calc(700 * var(--u)),95vh);padding:calc(5 * var(--u));border:3px solid;
border-color:#d8ba56 #4a3b10 #4a3b10 #d8ba56;background:linear-gradient(180deg,#84702a 0%,#4e4012 28%,#342b0d 100%);box-shadow:0 0 0 1px #141005,0 26px 75px rgba(0,0,0,.92)}
#sf-pilot-stats .inner{height:100%;display:flex;flex-direction:column;gap:calc(10 * var(--u));padding:calc(12 * var(--u)) calc(16 * var(--u));
background:linear-gradient(180deg,#16140c 0%,#0b0b08 16%,#090906 86%,#14120b 100%);border:2px solid;border-color:#2b240d #8f7930 #8f7930 #2b240d}
#sf-pilot-stats .head{display:flex;align-items:center;gap:calc(16 * var(--u))}
#sf-pilot-stats .head h2{flex:1}
#sf-pilot-stats h2{margin:0;font-size:calc(23 * var(--u));font-weight:800;letter-spacing:.06em;color:#f2cf68}
#sf-pilot-stats .dim{color:#b8ad8c}
#sf-pilot-stats .main{flex:1;min-height:0;display:flex;gap:calc(14 * var(--u))}
#sf-pilot-stats .nav{width:calc(168 * var(--u));display:flex;flex-direction:column;gap:calc(5 * var(--u))}
#sf-pilot-stats .page{flex:1;min-width:0;display:flex;flex-direction:column;gap:calc(10 * var(--u))}
#sf-pilot-stats .filters{display:flex;flex-wrap:wrap;gap:calc(6 * var(--u)) calc(18 * var(--u))}
#sf-pilot-stats .seg{display:flex;gap:2px}
#sf-pilot-stats .body{flex:1;min-height:0;overflow:hidden auto;scrollbar-width:thin;scrollbar-color:#8f7930 #14120b;display:flex;flex-direction:column;gap:calc(9 * var(--u))}
#sf-pilot-stats button{font:inherit;color:#e6d9b4;background:linear-gradient(180deg,#3a321b 0%,#15130c 60%,#241f12 100%);border:1px solid #8f7930;
border-radius:2px;padding:calc(6 * var(--u)) calc(11 * var(--u));cursor:pointer;white-space:nowrap}
#sf-pilot-stats .nav button{text-align:left;padding:calc(9 * var(--u)) calc(12 * var(--u));font-size:calc(14 * var(--u))}
#sf-pilot-stats .seg button{padding:calc(4 * var(--u)) calc(10 * var(--u))}
#sf-pilot-stats button:hover,#sf-pilot-stats button:focus-visible{border-color:#ffe07a;color:#fff6d6;outline:none;box-shadow:0 0 calc(8 * var(--u)) rgba(242,201,107,.5)}
#sf-pilot-stats button.on{background:linear-gradient(180deg,#8d7430 0%,#4b3d15 100%);border-color:#ffe07a;color:#fff8de}
#sf-pilot-stats .tiles{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:calc(8 * var(--u))}
#sf-pilot-stats .well{background:#0a0a07;border:1px solid #5a4b1c;padding:calc(9 * var(--u)) calc(12 * var(--u));min-width:0}
#sf-pilot-stats .tile b{display:block;font-size:calc(24 * var(--u));font-weight:800;color:#fff1c4;line-height:1.2;white-space:nowrap}
#sf-pilot-stats .tile span{color:#cbbf9a;white-space:nowrap}
#sf-pilot-stats .tile small{display:block;font-size:calc(12 * var(--u));color:#a99e7f;white-space:nowrap}
#sf-pilot-stats .cols{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:calc(8 * var(--u));flex:1}
#sf-pilot-stats h3{margin:0 0 calc(6 * var(--u));font-size:calc(14 * var(--u));font-weight:800;color:#f2cf68}
#sf-pilot-stats table{width:100%;border-collapse:collapse}
#sf-pilot-stats th{font-weight:600;color:#cbbf9a;text-align:right;padding:0 calc(8 * var(--u)) calc(5 * var(--u));vertical-align:bottom}
#sf-pilot-stats td{text-align:right;padding:calc(4.5 * var(--u)) calc(8 * var(--u));border-top:1px solid rgba(201,166,70,.16);font-variant-numeric:tabular-nums;white-space:nowrap}
#sf-pilot-stats th.l,#sf-pilot-stats td.l{text-align:left}
#sf-pilot-stats .even table{table-layout:fixed}
#sf-pilot-stats tr.faint td{opacity:.42}
#sf-pilot-stats .cols td{padding:calc(4.2 * var(--u)) 0}
#sf-pilot-stats .pip{display:inline-block;width:calc(8 * var(--u));height:calc(8 * var(--u));margin-right:calc(8 * var(--u));border-radius:50%}
#sf-pilot-stats .craft{display:flex;gap:calc(12 * var(--u));align-items:center;margin-bottom:calc(10 * var(--u))}
#sf-pilot-stats .craft img{width:calc(74 * var(--u));height:calc(74 * var(--u));object-fit:contain;border:1px solid #5a4b1c;background:#12110b}
#sf-pilot-stats .foot{display:flex;align-items:center;gap:calc(8 * var(--u))}
#sf-pilot-stats .foot .note{flex:1;font-size:calc(12 * var(--u));line-height:1.35}
#sf-pilot-stats .ask{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(2,3,5,.72)}
#sf-pilot-stats .ask>div{background:#14120b;border:2px solid #d8ba56;padding:calc(20 * var(--u)) calc(24 * var(--u));max-width:calc(480 * var(--u));font-size:calc(15 * var(--u));line-height:1.45}
#sf-pilot-stats .ask .row{display:flex;justify-content:flex-end;gap:calc(8 * var(--u));margin-top:calc(16 * var(--u))}
`;

const PAGES = [['all', 'All Battles'], ...MODES.map(m => [m, modeName(m)]), ['craft', 'Craft and Sides'], ['log', 'Latest Battles'], ['practice', 'Target Practice']];

// (the first `left` columns are words, the rest numbers)
const table = (heads, rows, left = 1) => {
  const cells = (tag, list) => list.map((c, i) => `<${tag}${i < left ? ' class="l"' : ''}>${c}</${tag}>`).join('');
  return `<table>${heads ? `<thead><tr>${cells('th', heads)}</tr></thead>` : ''}<tbody>${rows.map(r => `<tr${r.faint ? ' class="faint"' : ''}>${cells('td', r.cells)}</tr>`).join('')}</tbody></table>`;
};
const list = rows => table(null, rows.map(cells => ({ cells })));
const tile = (name, v, more = '') => `<div class="well tile"><span>${name}</span><b>${v}</b><small>${more || '&nbsp;'}</small></div>`;
const level = k => `<span class="pip" style="background:${LEVEL[k].color}"></span>${LEVEL[k].name}`;
const empty = text => `<div class="well dim" style="padding:calc(28 * var(--u));text-align:center">${text}</div>`;
const NOTHING = 'No battles here yet.';
// (a ground base's rows only for a pilot who has flown against one)
const counted = (kinds, by, rare) => list(kinds.filter(k => by[k] || !rare.includes(k)).map(k => [KIND_NAMES[k] || DEATH_NAMES[k], n0(by[k])]));

// A craft's picture, when the game it is from is the one loaded and one of the sides has it.
function pictureOf(data, id) {
  const [game, key] = id.split('|');
  if (game !== sfSource()) return '';
  for (const f of ['Rebel', 'Empire', 'Underworld']) {
    const r = rosterForFaction(f).find(x => x.key.toUpperCase() === key.toUpperCase());
    if (r) return craftPicture(r);
  }
  return '';
}

function battlesPage(data, view) {
  const base = { mode: view.page === 'all' ? null : view.page, mp: view.mp, game: view.game },
    S = sumStats(data, { ...base, difficulty: view.difficulty }),
    ended = S.won + S.lost;
  if (!sumStats(data, base).battles) return empty(NOTHING);
  const levels = DIFFICULTIES.map(k => {
    const D = sumStats(data, { ...base, difficulty: k });
    return {
      faint: (view.difficulty && view.difficulty !== k) || !D.battles,
      cells: [level(k), n0(D.battles), share(D.won, D.won + D.lost), n0(D.left), n0(D.kills), kd(D.kills, D.deaths), share(D.hits, D.shots), best(D.bestKills), best(D.bestStreak)]
    };
  });
  const fav = Object.entries(S.craft).sort((a, b) => b[1].time - a[1].time)[0],
    pic = fav && pictureOf(data, fav[0]);
  return `<div class="tiles">
      ${tile('Battles', n0(S.battles), `${n0(S.won)} won, ${n0(S.lost)} lost`)}
      ${tile('Won', share(S.won, ended), `${n0(S.left)} left early`)}
      ${tile('Kills', n0(S.kills), `${n0(S.assists)} assists`)}
      ${tile('K/D', kd(S.kills, S.deaths), `${n0(S.deaths)} death${S.deaths === 1 ? '' : 's'}`)}
      ${tile('Accuracy', share(S.hits, S.shots), 'blasters only')}
      ${tile('Flight time', flightTime(S.time))}
    </div>
    <div class="well even">${table(['Difficulty', 'Battles', 'Won', 'Left early', 'Kills', 'K/D', 'Accuracy', 'Most kills', 'Best streak'], levels)}</div>
    <div class="cols">
      <div class="well"><h3>Kills</h3>${counted(KILL_KINDS, S.byKind, ['ground'])}</div>
      <div class="well"><h3>Killed by</h3>${counted(DEATH_KINDS, S.byDeath, ['gun', 'other'])}</div>
      <div class="well"><h3>Most flown craft</h3>
        ${fav ? `<div class="craft">${pic ? `<img src="${pic}" alt="">` : ''}<div><div style="font-size:calc(15 * var(--u));font-weight:800;color:#fff1c4">${esc(craftName(data, fav[0]))}</div><div class="dim">${flightTime(fav[1].time)}<br>${n0(fav[1].kills)} kills</div></div></div>` : ''}
        <h3>${S.people ? 'Ships and players' : 'Ships'}</h3>${list([
          ['Damage to ships', n0(S.damage)],
          ['Hardpoints destroyed', n0(S.hardpoints)],
          ...(S.people ? [['Players shot down', n0(S.people)]] : [])
        ])}</div>
    </div>`;
}

function craftPage(data, view) {
  const want = { mp: view.mp, game: view.game, difficulty: view.difficulty },
    craft = Object.entries(sumStats(data, want).craft).sort((a, b) => b[1].time - a[1].time);
  if (!craft.length) return empty(NOTHING);
  const sides = [...new Set(Object.keys(data.rows).map(k => rowFacts(k).side))]
    .map(side => [side, sumStats(data, { ...want, side })])
    .filter(([, s]) => s.battles)
    .sort((a, b) => b[1].battles - a[1].battles);
  const named = id => esc(craftName(data, id)) + (!view.game && Object.keys(data.games).length > 1 ? ` <span class="dim">${esc(data.games[id.split('|')[0]] || '')}</span>` : '');
  return `<div class="well">${table(
    ['Craft', 'Flight time', 'Kills', 'Deaths', 'K/D', 'Accuracy', 'Damage to ships'],
    craft.map(([id, c]) => ({ cells: [named(id), flightTime(c.time), n0(c.kills), n0(c.deaths), kd(c.kills, c.deaths), share(c.hits, c.shots), n0(c.damage)] }))
  )}<div class="dim" style="padding:calc(6 * var(--u)) calc(8 * var(--u)) 0">Kills by a craft's auto-turret are yours too. Accuracy counts only the blasters you aim.</div></div><div class="well">${table(
    ['Side', 'Battles', 'Won', 'Left early', 'Kills', 'K/D'],
    sides.map(([k, s]) => ({ cells: [esc(sideName(k)), n0(s.battles), share(s.won, s.won + s.lost), n0(s.left), n0(s.kills), kd(s.kills, s.deaths)] }))
  )}</div>`;
}

function logPage(data, view) {
  const rows = data.log.map(b => ({ b, f: rowFacts(b.row) })).filter(({ f }) => (!view.difficulty || f.difficulty === view.difficulty) && (view.mp === null || f.mp === view.mp) && (!view.game || f.game === view.game));
  if (!rows.length) return empty(NOTHING);
  return `<div class="well">${table(
    ['Date', 'Mode', 'Difficulty', 'Craft', 'Result', 'Kills', 'Deaths', 'Flight time'],
    rows.map(({ b, f }) => ({
      cells: [
        b.at ? new Date(b.at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : '',
        esc(modeName(f.mode)) + (f.mp ? ' <span class="dim">Multiplayer</span>' : ''),
        level(f.difficulty),
        esc(craftName(data, f.game + '|' + b.craft)),
        `<span style="color:${RESULT[b.result][1]}">${RESULT[b.result][0]}</span>`,
        n0(b.kills),
        n0(b.deaths),
        flightTime(b.time)
      ]
    })),
    5
  )}</div>`;
}

function practicePage(data) {
  const P = data.practice;
  if (!P.runs) return empty('No runs yet. Target Practice is in Flight Academy.');
  const all = DIFFICULTIES.reduce((n, k) => n + P.kills[k], 0);
  return `<div class="tiles">
      ${tile('Runs', n0(P.runs))}
      ${tile('Kills', n0(all))}
      ${tile('Accuracy', share(P.hits, P.shots))}
      ${tile('Time on target', share(P.onTarget, P.time), flightTime(P.onTarget))}
      ${tile('Most kills', best(P.bestKills), 'in one run')}
      ${tile('Best accuracy', P.bestAccuracy ? share(P.bestAccuracy, 1) : '–', 'in one run')}
    </div>
    <div class="well">${table(['Drone', 'Kills', 'Share of kills'], DIFFICULTIES.map(k => ({ cells: [level(k), n0(P.kills[k]), share(P.kills[k], all)] })))}</div>`;
}

const NOTES = {
  blocked: 'This browser does not let the game save. Your stats last until you close or reload the page.',
  full: 'This browser has no room left to save. Use Save to File, or you lose your latest battles when you close the page.',
  newer: 'Your stats are from a later version of the game. This version cannot show them or add battles.',
  damaged: 'Your saved stats were damaged, so an earlier save is in use. Your latest battles may be missing.',
  ok: 'Saved in this browser only. Use Save to File to keep a copy.'
};

let up = null;
export function showPilotStats(onClose = null) {
  if (up || typeof document === 'undefined') return;
  settle();
  let data = readStats(),
    note = damagedNote() ? 'damaged' : statsState();
  const view = { page: 'all', difficulty: null, mp: null, game: null };
  const el = (up = document.createElement('div'));
  el.id = 'sf-pilot-stats';
  el.innerHTML = `<style>${CSS}</style><div class="frame"><div class="inner">
    <div class="head"><h2>Pilot Stats</h2><span class="dim" data-since></span><span data-games></span></div>
    <div class="main">
      <div class="nav">${PAGES.map(([id, name]) => `<button data-page="${id}">${name}</button>`).join('')}</div>
      <div class="page"><div class="filters">
        <div class="seg">${[['', 'Any difficulty'], ...DIFFICULTIES.map(k => [k, LEVEL[k].name])].map(([k, name]) => `<button data-difficulty="${k}">${name}</button>`).join('')}</div>
        <div class="seg">${[['', 'All'], ['solo', 'Solo'], ['mp', 'Multiplayer']].map(([k, name]) => `<button data-mp="${k}">${name}</button>`).join('')}</div>
      </div><div class="body"></div></div>
    </div>
    <div class="foot"><span class="note dim"></span><button data-do="save">Save to File</button><button data-do="load">Load from File</button><button data-do="reset">Reset</button><button data-do="back">Back</button></div>
  </div></div>`;
  const $ = q => el.querySelector(q),
    all = q => [...el.querySelectorAll(q)],
    games = () => [...new Set(Object.keys(data.rows).map(k => rowFacts(k).game))];

  const draw = () => {
    for (const b of all('[data-page]')) b.classList.toggle('on', b.dataset.page === view.page);
    for (const b of all('[data-difficulty]')) b.classList.toggle('on', b.dataset.difficulty === (view.difficulty || ''));
    for (const b of all('[data-mp]')) b.classList.toggle('on', b.dataset.mp === (view.mp === null ? '' : view.mp ? 'mp' : 'solo'));
    $('.filters').style.display = view.page === 'practice' ? 'none' : '';
    // (which game: one button that goes round them, as a pilot with many mods has a long list)
    if (view.game && !games().includes(view.game)) view.game = null;
    $('[data-games]').innerHTML = games().length > 1 ? `<button data-do="game">${view.game ? esc(data.games[view.game] || view.game) : 'All games and mods'}</button>` : '';
    const body = $('.body');
    body.innerHTML = view.page === 'practice' ? practicePage(data) : view.page === 'craft' ? craftPage(data, view) : view.page === 'log' ? logPage(data, view) : battlesPage(data, view);
    body.scrollTop = 0;
    $('[data-since]').textContent = data.since ? 'Since ' + new Date(data.since).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' }) : '';
    $('.note').textContent = NOTES[note] || NOTES.ok;
  };

  const focusOn = b => b?.focus({ focusVisible: true });
  // A question over the screen, or with no `yes` something to know.
  const ask = (text, yes, act) => {
    const from = document.activeElement,
      box = document.createElement('div');
    box.className = 'ask';
    box.dataset.padBox = '1';
    box.innerHTML = `<div>${esc(text)}<div class="row">${yes ? `<button data-yes>${yes}</button>` : ''}<button data-pad-cancel>${yes ? 'Cancel' : 'Close'}</button></div></div>`;
    el.append(box);
    const done = () => (box.remove(), focusOn(from));
    box.querySelector('[data-yes]')?.addEventListener('click', () => (done(), act()));
    box.querySelector('[data-pad-cancel]').addEventListener('click', done);
    focusOn(box.querySelector('[data-pad-cancel]'));
  };
  const fresh = () => {
    data = readStats();
    note = statsState();
    draw();
  };

  const picker = document.createElement('input');
  picker.type = 'file';
  picker.accept = '.json,application/json';
  picker.onchange = async () => {
    const file = picker.files[0];
    if (!file) return;
    const got = file.size < 8e6 ? statsFromFile(await file.text().catch(() => '')) : null;
    picker.value = '';
    if (up !== el) return;
    if (!got) return ask('This file is not a Pilot Stats save, or it is from a later version of the game.');
    const n = sumStats(got).battles;
    ask(`Replace your stats with the ones in this file (${n0(n)} battle${n === 1 ? '' : 's'})?`, 'Replace', () => {
      writeStats(got);
      fresh();
    });
  };

  const close = () => {
    removeEventListener('keydown', onKey, true);
    unregisterPadDialog(el);
    el.remove();
    up = null;
    onClose?.();
  };
  const acts = {
    back: close,
    save() {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([statsFile(data)], { type: 'application/json' }));
      a.download = `pilot-stats-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    },
    load: () => picker.click(),
    reset: () =>
      ask('Reset all your Pilot Stats? You cannot undo this.', 'Reset', () => {
        resetStats();
        fresh();
      }),
    game() {
      const round = [null, ...games()];
      view.game = round[(round.indexOf(view.game) + 1) % round.length];
      draw();
      focusOn($('[data-do="game"]'));
    }
  };
  el.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b || b.closest('.ask')) return;
    const d = b.dataset;
    if (d.do) return acts[d.do]();
    if (d.page) view.page = d.page;
    if (d.difficulty !== undefined) view.difficulty = d.difficulty || null;
    if (d.mp !== undefined) view.mp = d.mp ? d.mp === 'mp' : null;
    draw();
  });
  const ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  const onKey = e => {
    const box = $('.ask'),
      seen = [...(box || el).querySelectorAll('button')].filter(b => b.offsetWidth);
    if (e.code === 'Escape') box ? box.querySelector('[data-pad-cancel]').click() : close();
    else if (ARROWS[e.code]) focusOn(padStep(seen, document.activeElement, ...ARROWS[e.code]));
    else return;
    e.preventDefault();
    e.stopPropagation();
  };
  addEventListener('keydown', onKey, true);
  draw();
  document.body.append(el);
  registerPadDialog({ id: 'SF_PILOT_STATS', veil: el, start: $('[data-page="all"]'), ctls: new Map([['IDC_BACK_BUTTON', $('[data-do="back"]')]]), api: { padScope: () => true } });
  focusOn($('[data-page="all"]'));
}

// One more entry above Back on Starfighter Command's menu, the ones above it a step higher.
export function addEntry(dlg, id, label, fn) {
  const back = dlg.ctl('IDC_OK_MAIN'),
    top = el => parseFloat(el?.style.top) || 0,
    above = [...(back?.parentNode.children || [])].filter(el => el.dataset.id && el.dataset.id !== 'IDC_MENU_PETRO_LOGO' && top(el) < top(back)),
    step = top(back) - top(dlg.ctl('IDC_SF_ACADEMY') || dlg.ctl('IDC_MAIN_OPTIONS_NETWORK'));
  if (!(step > 0)) return;
  for (const el of above) el.style.top = top(el) - step + 'px';
  if (!dlg.clone('IDC_OK_MAIN', id, null, top(back) - step)) return;
  dlg.setText(id, label);
  dlg.on(id, fn);
}

// Pilot Stats on Starfighter Command's menu (frontend.js): over Back, with everything above it up one step.
export function addStatsEntry(dlg) {
  addEntry(dlg, 'IDC_SF_PILOT_STATS', 'Pilot Stats', () => {
    // (the menu is hidden meanwhile: Escape would close it too, frontend.js onKey)
    const { style } = dlg.veil,
      was = style.display;
    style.display = 'none';
    showPilotStats(() => (style.display = was));
  });
}

// The battle just flown, one row on its scoreboard: what the table above it does not say. '' when this page's pilot has
// not flown in it.
export function battleStrip(game) {
  const F = battleFlown(game);
  if (!F || F.practice) return '';
  const { added, tally, facts } = F,
    s = added.sum,
    on = LEVEL[facts.difficulty]?.name || '',
    RECORD = { bestKills: `Most kills yet on ${on}`, bestStreak: `Best streak yet on ${on}` },
    cells = [
      ['Your kills', n0(s.kills)],
      ['K/D', kd(s.kills, s.deaths)],
      ['Best streak', n0(tally.streak)],
      ['Accuracy', share(s.hits, s.shots)],
      ['Damage to ships', n0(s.damage)],
      ['Flight time', flightTime(s.time)]
    ];
  return `<div class="eaw-well" data-sf-flown="1" style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:calc(4 * var(--sbf-u)) calc(14 * var(--sbf-u));padding:calc(6 * var(--sbf-u)) calc(12 * var(--sbf-u));font-size:calc(12 * var(--sbf-u));flex:none;">
    ${cells.map(([name, v]) => `<span style="color:#cbbf9a;white-space:nowrap;">${name} <b style="color:#fff1c4;font-size:calc(14 * var(--sbf-u));margin-left:calc(3 * var(--sbf-u));">${v}</b></span>`).join('')}
    ${added.record.length ? `<span style="color:#9ef5aa;font-weight:800;white-space:nowrap;">${RECORD[added.record[0]]}</span>` : ''}
    <span style="flex-basis:100%;font-size:calc(11 * var(--sbf-u));color:#a99e7f;">K is every craft your squadron shot down. Your kills are only your own, ships and buildings included.</span>
  </div>`;
}

// The same for a run of Target Practice, under its tally: the pilot's best runs.
export function practiceStrip(game) {
  const F = battleFlown(game);
  if (!F?.practice) return '';
  const P = readStats().practice,
    shown = (name, key, v) => `${name} <b style="color:${F.added.record.includes(key) ? '#9ef5aa' : '#fff1c4'}">${v}</b>`;
  return `<div style="text-align:center;font-size:calc(12 * var(--sbf-u));color:#cbbf9a;">${shown('Most kills in a run:', 'bestKills', n0(P.bestKills))}${P.bestAccuracy ? ' · ' + shown('Best accuracy:', 'bestAccuracy', share(P.bestAccuracy, 1)) : ''}</div>`;
}
