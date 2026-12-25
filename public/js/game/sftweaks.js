import { SF_SENS, SF_SENS_RANGE, setSfSens } from './sfplayerflight.js';
import { FLASH_LEAST, SF_PREFS, setSfPref } from './sfprefs.js';

// Our pages of the Tweaks screen (menus.js TWEAK_PAGES).
// (each is full at eight settings in two groups: test-land-sky.mjs measures it)

const STEP = 0.05;

// A slider for one of the pilot's own sensitivities (kept in this browser: sfplayerflight.js SF_SENS).
const sens = (kind, id, label, tip) => ({
  id,
  label,
  tip,
  min: SF_SENS_RANGE[kind][0],
  max: SF_SENS_RANGE[kind][1],
  step: STEP,
  show: value => (kind === 'centre' && value <= 0 ? 'Off' : `${value.toFixed(2)}x`),
  get: () => SF_SENS[kind],
  set: value => setSfSens(kind, Math.round(value / STEP) * STEP)
});

// A setting that is on or off, and one from nothing to all of it, in tenths (both kept in this browser: sfprefs.js).
const choice = (name, id, label, tip) => ({
  id,
  label,
  tip,
  min: 0,
  max: 1,
  step: 1,
  show: value => (value ? 'On' : 'Off'),
  get: () => SF_PREFS[name],
  set: value => setSfPref(name, value)
});
const share = (name, id, label, tip, min = 0) => ({
  id,
  label,
  tip,
  min,
  max: 1,
  step: 0.1,
  show: value => (value > 0 ? `${Math.round(value * 100)}%` : 'Off'),
  get: () => SF_PREFS[name],
  set: value => setSfPref(name, Math.round(value * 10) / 10)
});

export const SF_TWEAKS = [
  {
    name: 'Starfighter Command',
    own: true,
    notes: ['Controls and sound. What you see in flight is under Starfighter display.'],
    groups: [
      {
        title: 'Flight controls',
        settings: [
          sens('mouse', 'IDC_TWEAK_SF_MOUSE', 'Mouse sensitivity', "How far the mouse moves your craft's stick in the Starfighter modes."),
          sens(
            'pad',
            'IDC_TWEAK_SF_PAD',
            'Controller sensitivity',
            'How the aim stick answers in the Starfighter modes: higher turns harder from a small push, lower is finer near the middle. Full push is always a full turn.'
          ),
          sens(
            'centre',
            'IDC_TWEAK_SF_CENTRE',
            'Stick centring',
            'How fast the mouse stick springs back to the middle when you stop moving the mouse, in the Starfighter modes. Off: it stays where you left it, so the craft keeps turning until you move the mouse back.'
          ),
          choice(
            'vibration',
            'IDC_TWEAK_SF_VIBRATION',
            'Controller vibration',
            'In the Starfighter modes the controller shakes when your craft is hit or destroyed, when a big blast is close, when a torpedo or missile leaves, and as a boost starts.'
          )
        ]
      },
      {
        title: 'In battle',
        settings: [
          share(
            'hitSound',
            'IDC_TWEAK_SF_HIT_SOUND',
            'Hit sound',
            'What you hear when you hit an enemy in the Starfighter modes: a light tick on shields, a knock on the hull, a heavier one for a torpedo or missile, and a thump when one is destroyed. Hardcore has none.'
          ),
          share(
            'passSound',
            'IDC_TWEAK_SF_PASS_SOUND',
            'Near misses',
            "What you hear when an enemy's shot goes by close to your craft in the Starfighter modes, on the side it passed."
          ),
          { id: 'IDC_TWEAK_SPACE_BATTLEFRONT', input: 'optSpaceBattlefront', label: 'Squadron piloting in regular space battles' }
        ]
      }
    ]
  },
  {
    name: 'Starfighter display',
    own: true,
    notes: ['Sensitivity, vibration and sound are under Starfighter Command.'],
    groups: [
      {
        title: 'In flight',
        settings: [
          choice(
            'minimap',
            'IDC_TWEAK_SF_MINIMAP',
            'Minimap while flying',
            "The battle's map in the corner while you fly in the Starfighter modes. The radar beside your craft's card stays either way."
          ),
          choice(
            'safeMarkers',
            'IDC_TWEAK_SF_COLOURS',
            'Colourblind-safe markers',
            'In the Starfighter modes your side is blue and the enemy orange on the radar, the minimap, markers, names and the score bar.'
          ),
          {
            id: 'IDC_TWEAK_SF_LAND_SPEED',
            label: 'Speed over land (trial)',
            tip: 'On Ground Base, playing alone. Faster cruise: a cruise builds up in about 4 seconds, not 7, and holds through harder turns. Faster craft: your craft flies 20% faster all the time. You can change it during a battle.',
            min: 0,
            max: 2,
            step: 1,
            show: value => ['Usual', 'Faster cruise', 'Faster craft'][value] ?? 'Usual',
            get: () => SF_PREFS.landSpeed,
            set: value => setSfPref('landSpeed', Math.round(value))
          }
        ]
      },
      {
        title: 'Graphics',
        settings: [
          share(
            'shake',
            'IDC_TWEAK_SF_SHAKE',
            'Camera shake',
            'How much the view shakes in the Starfighter modes: from hits, blasts, boost, hyperspace, wind and flying low. Off: it holds still.'
          ),
          share(
            'flash',
            'IDC_TWEAK_SF_FLASH',
            'Flash strength',
            'How bright flashes are that light up much of the view in the Starfighter modes: hits, jumps, blasts, lightning and Hero Abilities. The lowest still shows a hit.',
            FLASH_LEAST
          ),
          choice(
            'water',
            'IDC_TWEAK_SF_WATER',
            'Detailed water',
            "In a Deep Strike on a ground base, the water's reflections are drawn at full size every frame and show craft flying low. Turn it off if battles over water run slowly."
          )
        ]
      }
    ]
  }
];
