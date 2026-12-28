// The facts panel of the loading screen in the Starfighter modes (loadscreen.js): the two sides, the squadrons and a craft of
// the pilot's own side, in the places where the game tells of the planet's weather, terrain and people.
import { db } from '../gamedata.js';
import { iconUrlLarge } from '../icons.js';
import { rosterForFaction, sfSideLabel } from './sffactions.js';
import { SF_MODES, sfModeKey, sfSquadsPerSide } from './sfmodes.js';
import { viewerTeam } from './sfbriefing.js';

const WHITE = 'rgb(255,255,255)';

// What it says: [the control the value goes in, its heading, the value]. Flying alone (Flight Academy, Free Flight) there are no sides.
export function battleFacts(setup) {
  const mode = sfModeKey(setup.starfighterMode),
    sides = setup.teamFactions || [];
  if (!SF_MODES[mode] || mode === 'flight_academy' || mode === 'free_flight') return [];
  const mine = viewerTeam(setup),
    name = f => sfSideLabel(f, sides, db.t(db.faction(f)?.str('Text_ID')) || f);
  return [
    ['IDC_STATIC_NATIVE', 'You fly for:', name(sides[mine])],
    ['IDC_STATIC_TERRAIN', 'Against:', name(sides[1 - mine])],
    ['IDC_STATIC_WEATHER', 'Squadrons:', `${sfSquadsPerSide(mode, setup.sfOptions)} a side`]
  ];
}

export function loadFacts(dlg, setup) {
  const heads = ['IDC_STATIC_MED1', 'IDC_STATIC_MED2', 'IDC_STATIC_MED3'].map(id => [id, dlg.ctl(id)]).filter(h => h[1]),
    facts = battleFacts(setup),
    at = c => [parseFloat(c.style.left), parseFloat(c.style.top)];
  for (const [id] of heads) dlg.show(id, false);
  if (!heads.length) {
    // (a mod with no headings has the three places in an order of its own: from the top, each with its heading in it)
    const places = facts
      .map(f => f[0])
      .filter(id => dlg.ctl(id))
      .sort((a, b) => at(dlg.ctl(a))[1] - at(dlg.ctl(b))[1]);
    places.forEach((id, i) => dlg.setText(id, `${facts[i][1]} ${facts[i][2]}`, WHITE));
  } else
    for (const [id, head, value] of facts) {
      const c = dlg.ctl(id);
      if (!c) continue;
      dlg.setText(id, value, WHITE);
      // (a heading has no name that says what it is of: it is the nearest one over its value)
      const [x, y] = at(c),
        near = heads
          .map(([h, e]) => [h, at(e)])
          .filter(([, [, t]]) => t <= y + 2)
          .sort(([, a], [, b]) => Math.hypot(a[0] - x, a[1] - y) - Math.hypot(b[0] - x, b[1] - y))[0]?.[0];
      if (!near) continue;
      dlg.setText(near, head);
      dlg.show(near, true);
    }
  const craft = facts.length && dlg.ctl('IDC_NATIVE_ICON') && db.type(rosterForFaction(setup.teamFactions[viewerTeam(setup)])[0]?.key),
    url = craft && iconUrlLarge(craft.str('Icon_Name'));
  if (!url) return;
  dlg.setImage('IDC_NATIVE_ICON', url);
  const box = dlg.ctl('IDC_NATIVE_ICON');
  // (the game's icons are small: at the size of the picture of the people that belongs here they would be a blur)
  Object.assign((box._image || box).style, { backgroundSize: 'auto 60%', backgroundRepeat: 'no-repeat', backgroundPosition: 'top center' });
}
