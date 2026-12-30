// Options of a starfighter battle: the game's own sound, picture and mouse settings on a screen like Flight Settings
// (sfsettings.js). Every value is the one the game's Options (menus.js) sets and is kept in the same place; what only its
// other modes use stays there, one button away.
import { gfx, gfxDefaults, presets, shadowReach, storeGfx, SHADOW_RANGE_MAX, SUPERSAMPLE_STEPS, supersampling } from '../gfx.js';
import { particleCap, setParticleCap } from '../particles.js';
import { PARTICLE_CAP } from '../particlesim.js';
import { enterFullscreen, exitFullscreen, fullscreen, fullscreenCapture, setFullscreenCapture } from '../pointertrap.js';
import { rawMouseInput, setRawMouseInput } from '../rawmouse.js';
import { hardwareMouse, setHardwareMouse } from '../softcursor.js';
import { extraFxOn, setExtraFx } from './extrafx.js';
import { movieSubtitles, setMovieSubtitles } from './subtitles.js';
import { ON, openSettings } from './sfsettings.js';

const percent = v => `${Math.round(v * 100)}%`,
  audio = () => globalThis.window?.game?.audio;

const flip = (label, get, set, normal, note = '') => ({ label, note, list: ON, normal: +normal, get: () => +!!get(), set: v => set(!!v) });

// A volume. All but the master's go through the page's own slider, which keeps them.
const volume = (label, name, normal, slider) => ({
  label,
  min: 0,
  max: 1,
  step: 0.05,
  normal,
  show: v => (v > 0 ? percent(v) : 'Off'),
  get: () => audio()?.[name] ?? normal,
  set(v) {
    if (!slider) {
      audio()?.setMasterVolume(v);
      try {
        localStorage.setItem('swr-master', String(v));
      } catch {}
      return;
    }
    const el = document.getElementById(slider);
    if (!el) return;
    el.value = v;
    for (const kind of ['input', 'change']) el.dispatchEvent(new Event(kind));
  }
});

function setGfx(values) {
  if (Object.entries(values).every(([k, v]) => gfx[k] === v)) return;
  Object.assign(gfx, values);
  storeGfx();
  window.applyGraphics?.(window.game?.renderer);
}
const picture = (key, label, note) => flip(label, () => gfx[key] !== false, on => setGfx({ [key]: on }), gfxDefaults[key], note);
const amount = (key, label, min, max, step, show, note = '') => ({ label, note, min, max, step, normal: gfxDefaults[key], show, get: () => gfx[key], set: v => setGfx({ [key]: v }) });
const choice = (label, list, get, set, normal, note = '') => ({ label, note, list, get, set, normal });
const LEVELS = ['Low', 'Medium', 'High', 'Highest'],
  SCALES = [0.5, 0.66, 0.75, 0.85, 1];

// The groups. `levels`: the game's levels of detail (gfx.js presets), the lowest first.
export function gameOptionGroups(levels = []) {
  const same = () => levels.findIndex(l => Object.entries(l).every(([k, v]) => gfx[k] === v));
  return [
    {
      id: 'sound',
      title: 'Sound',
      rows: [
        volume('Master volume', 'masterVolume', 1),
        volume('Effects volume', 'sfxVolume', 0.7, 'sfxVol'),
        volume('Voice volume', 'voiceVolume', 0.9, 'voiceVol'),
        volume('Music volume', 'musicVolume', 0.45, 'musicVol'),
        choice(
          'Output',
          [
            [1, 'Headphones (3D)'],
            [0, 'Speakers']
          ],
          () => +(audio()?.headphones ?? true),
          v => audio()?.setHeadphones(!!v),
          1
        ),
        flip('Movie subtitles', movieSubtitles, setMovieSubtitles, true)
      ]
    },
    {
      id: 'picture',
      title: 'Picture',
      rows: [
        ...(levels.length > 1
          ? [
              {
                label: 'Detail level',
                note: 'Also changes the Effects page',
                min: 0,
                max: levels.length - 1,
                step: 1,
                normal: levels.length - 1,
                show: v => (same() < 0 ? 'Custom' : `${v + 1} of ${levels.length}`),
                get: () => (same() >= 0 ? same() : gfx.level >= 0 ? gfx.level : levels.length - 1),
                set: v => setGfx({ ...levels[v], level: v })
              }
            ]
          : []),
        // (a reset is for the picture and leaves the window as it is)
        { ...flip('Full screen', fullscreen, on => (on ? enterFullscreen() : exitFullscreen()), false), stays: true },
        choice(
          'Resolution',
          SCALES.map(k => [k, percent(k)]),
          () => SCALES.reduce((best, k) => (Math.abs(k - gfx.scale) < Math.abs(best - gfx.scale) ? k : best), 1),
          v => setGfx({ scale: v }),
          1,
          'Lower runs faster but looks softer'
        ),
        choice(
          'Antialiasing',
          [[0, 'Off'], ...SUPERSAMPLE_STEPS.map(k => [k, k === 1 ? 'On' : `${k}x`])],
          () => (gfx.aa === false ? 0 : supersampling()),
          v => setGfx(v ? { aa: true, supersample: v } : { aa: false }),
          1,
          '1.5x and 2x run slower'
        ),
        choice(
          'Frame rate',
          [
            [0, 'Same as screen'],
            [60, '60 at most']
          ],
          () => (gfx.fpsCap > 0 ? 60 : 0),
          v => setGfx({ fpsCap: v }),
          0
        ),
        amount('gamma', 'Brightness', 0, 1, 0.05, percent)
      ]
    },
    {
      id: 'effects',
      title: 'Effects',
      rows: [
        picture('shadows', 'Shadows'),
        amount('shadow', 'Shadow detail', 0, 3, 1, v => LEVELS[v]),
        { ...amount('shadowRange', 'Shadow distance', 1, SHADOW_RANGE_MAX, 0.5, v => `${v}x`), get: shadowReach },
        choice(
          'Texture detail',
          [
            [2, 'Low'],
            [1, 'Medium'],
            [0, 'High']
          ],
          () => gfx.texMip,
          v => setGfx({ texMip: v }),
          0
        ),
        amount('shader', 'Shader detail', 0, 3, 1, v => LEVELS[v]),
        amount('particle', 'Particle detail', 0, 1, 0.05, percent),
        { label: 'Particle limit', note: 'Higher keeps more smoke and sparks', ...PARTICLE_CAP, normal: PARTICLE_CAP.def, show: v => v.toLocaleString('en-US'), get: particleCap, set: setParticleCap },
        picture('soft', 'Soft particles'),
        picture('bloom', 'Bloom'),
        picture('heat', 'Heat distortion'),
        picture('flare', 'Lens flare'),
        flip('Cinematic lighting', extraFxOn, setExtraFx, false, 'Bolts and explosions light up what is near')
      ]
    },
    {
      id: 'mouse',
      title: 'Mouse',
      rows: [
        flip('Raw mouse input', rawMouseInput, setRawMouseInput, false, 'Turns off mouse acceleration'),
        flip('Keep pointer in the game', fullscreenCapture, setFullscreenCapture, false, 'Stops it moving onto another monitor'),
        flip('Hardware pointer', hardwareMouse, setHardwareMouse, true, 'Turn off if it disappears')
      ]
    }
  ];
}

// Opens it. `options`: opens the game's own Options; `onClose` after Back.
export async function openGameOptions({ options, onClose } = {}) {
  const levels = await presets().catch(() => []);
  return openSettings({ id: 'sf-options', title: 'Options', groups: gameOptionGroups(levels), options, optionsLabel: 'All Game Options', onClose });
}
