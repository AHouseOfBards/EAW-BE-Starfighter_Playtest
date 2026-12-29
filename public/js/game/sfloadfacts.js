// The right side of the loading screen in the Starfighter modes (loadscreen.js): the map's picture in its true shape, with a side
// and its squadrons to the left and right of it, where the game tells of a planet's weather, terrain and people.
import { db } from '../gamedata.js';
import { sfSideLabel } from './sffactions.js';
import { SF_MODES, sfModeKey, sfSquadsPerSide } from './sfmodes.js';
import { viewerTeam } from './sfbriefing.js';
import { esc } from './sfscreen.js';

const HEADS = ['IDC_STATIC_MED1', 'IDC_STATIC_MED2', 'IDC_STATIC_MED3'],
  TEXTS = ['IDC_STATIC_NATIVE', 'IDC_STATIC_TERRAIN', 'IDC_STATIC_WEATHER'],
  PICTURES = ['IDC_NATIVE_ICON', 'IDC_WEATHER_ICON'],
  MAP = 'IDC_MAP_ICON';

// What it says, as [heading, value]. Alone (Flight Academy, Free Flight) there are no sides.
export function battleFacts(setup) {
  const mode = sfModeKey(setup.starfighterMode),
    sides = setup.teamFactions || [];
  if (!SF_MODES[mode] || SF_MODES[mode].solo) return [];
  const mine = viewerTeam(setup),
    name = f => sfSideLabel(f, sides, db.t(db.faction(f)?.str('Text_ID')) || f);
  return [
    ['You fly for', name(sides[mine])],
    ['Against', name(sides[1 - mine])],
    ['Squadrons', `${sfSquadsPerSide(mode, setup.sfOptions)} a side`]
  ];
}

// Puts it on the screen. Returns what the map's picture is given to when it has loaded.
export function loadFacts(dlg, setup) {
  const facts = battleFacts(setup),
    has = ids => ids.map(id => dlg.ctl(id)).filter(Boolean),
    map = dlg.ctl(MAP);
  // (hidden this way they keep their places, which the block is laid out by)
  for (const c of has([...HEADS, ...PICTURES])) c.style.visibility = 'hidden';
  if (!has(HEADS).length) {
    // A mod whose screen has no headings has frames of its own drawn round each place, so they stay where they are: a fact on
    // each line from the top.
    const lines = TEXTS.filter(id => dlg.ctl(id)).sort((a, b) => parseFloat(dlg.ctl(a).style.top) - parseFloat(dlg.ctl(b).style.top));
    lines.forEach((id, i) => dlg.setText(id, facts[i] ? facts[i].join(': ') : '', 'rgb(255,255,255)'));
    return () =>
      map &&
      Object.assign((map._image || map).style, {
        background: `#000 ${(map._image || map).style.backgroundImage} center / contain no-repeat`
      });
  }
  const places = has([...HEADS, ...TEXTS, ...PICTURES, MAP]);
  for (const c of places) c.style.visibility = 'hidden';
  dlg.show(MAP, true);
  const block = document.createElement('div');
  block.className = 'sf-load-facts';
  block.style.cssText =
    "position:absolute;display:grid;grid-template:1fr auto 1fr/minmax(0,1fr) auto minmax(0,1fr);gap:0 2vh;padding:2vh 0 1vh;box-sizing:border-box;z-index:2;pointer-events:none;text-align:center;color:#fff;font:2.5vh/1.15 'EmpireAtWar-Medium','EmpireAtWar','Eurostile','Segoe UI',Tahoma,'DejaVu Sans',sans-serif;text-shadow:0 0 .4vh #000,0 0 .4vh #000,.1vh .1vh .2vh #000";
  const squads = facts[2] && `${parseInt(facts[2][1])} squadrons`,
    at = (row, i, text, css = '') => `<div style="grid-area:${row}/${2 * i + 1};${css}">${esc(text)}</div>`,
    small = 'font-size:1.8vh;color:#ffe08a;';
  block.innerHTML = facts
    .slice(0, 2)
    .map(([head, side], i) => at(1, i, head, small + 'align-self:end;margin-bottom:.5vh') + at(2, i, side, 'align-self:center') + at(3, i, squads, small + 'margin-top:1.2vh'))
    .join('');
  dlg.veil.append(block);
  const fit = () => {
    if (!block.isConnected) return removeEventListener('resize', refit);
    const at = places.map(c => c.getBoundingClientRect()).filter(r => r.width),
      left = Math.min(...at.map(r => r.left)),
      top = Math.min(...at.map(r => r.top)),
      // (no lower than the map's own picture: under it are the other pilots' loading bars, and in some mods the panel ends)
      low = map?.getBoundingClientRect().bottom || Math.max(...at.map(r => r.bottom));
    Object.assign(block.style, {
      left: left + 'px',
      top: top + 'px',
      width: Math.max(...at.map(r => r.right)) - left + 'px',
      height: low - top + 'px'
    });
    // (in a narrow window the sides' names need the room)
    block.style.setProperty('--map', Math.min(low - top - innerHeight * 0.03, block.offsetWidth - innerHeight * 0.38) + 'px');
  };
  const refit = () => requestAnimationFrame(fit); // (after the dialog has laid itself out again)
  addEventListener('resize', refit);
  fit();
  return url => {
    const picture = document.createElement('div');
    picture.style.cssText =
      'grid-area:1/2/4;align-self:center;width:var(--map);height:var(--map);box-sizing:border-box;border:max(1px,.18vh) solid #ffffff80;background:#000 center / contain no-repeat';
    picture.style.backgroundImage = `url(${url})`;
    block.append(picture);
  };
}
