// The colours of the two sides on the pilot's page: markers, both radars, names, the minimap and the mode's bar at the top.
// As they are drawn anywhere, or, with the pilot's setting (sfprefs.js `safeMarkers`), blue and orange in place of green,
// blue and red: the pair the shooter's "Colourblind-safe markers" uses, which every kind of colour blindness tells apart.
import { SF_PREFS } from './sfprefs.js';

const FOE = '#ff9f1a',
  FOE_SOFT = '#ffb85c',
  FRIEND = '#4aa8ff',
  FRIEND_SOFT = '#5ad1ff';
const SAFE = {
  // enemies
  '#ff5544': FOE,
  '#ff5a36': FOE,
  '#ff6342': FOE,
  '#ff6a48': FOE,
  '#ff6b52': FOE,
  '#ff4632': FOE,
  '#ff4b3e': FOE,
  '#ff3b30': FOE,
  '#ff8566': FOE_SOFT,
  '#ff9a8a': FOE_SOFT,
  '#ffbfa8': FOE_SOFT,
  '#ffc2b0': FOE_SOFT,
  '#b8503a': '#b8751a', // (the scoreboard's badge: its edge and its plate)
  'rgba(120, 38, 26, 0.42)': 'rgba(120, 74, 20, 0.42)',
  // friends
  '#5ef29a': FRIEND,
  '#4ad8ff': FRIEND,
  '#7dff9c': FRIEND_SOFT,
  '#b9ffcb': FRIEND_SOFT,
  '#5cf2ff': FRIEND_SOFT
};
// The colour to draw a side's colour `c` in.
export const sideColour = c => (SF_PREFS.safeMarkers && SAFE[c]) || c;
// An enemy marker's red, green and blue for rgba(): `soft` for its words.
export const foeRGB = soft => (SF_PREFS.safeMarkers ? (soft ? '255, 184, 92' : '255, 159, 26') : soft ? '255, 174, 156' : '255, 86, 68');
// A side's dots on the minimap, in place of its players' own colours: [red, green, blue], or null to keep those.
const FRIEND_DOT = [74, 168, 255],
  FOE_DOT = [255, 159, 26];
export const sideDot = ours => (SF_PREFS.safeMarkers ? (ours ? FRIEND_DOT : FOE_DOT) : null);

// A craft or ship on a radar, `size` across, in the colour already set: a friend is a round dot and an enemy a diamond, so
// that they differ by more than their colour.
export function radarMark(g, x, y, size, enemy) {
  g.beginPath();
  if (enemy) {
    const r = size * 0.9;
    g.moveTo(x, y - r);
    g.lineTo(x + r, y);
    g.lineTo(x, y + r);
    g.lineTo(x - r, y);
    g.closePath();
  } else g.arc(x, y, size * 0.55, 0, Math.PI * 2);
  g.fill();
}
