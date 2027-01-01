// The ground of each kind of land, and of single maps where that is not enough: only numbers, for the parts of its picture
// (sfcarpet.js, sflandtex.js). A field left out is off.
//
//   Grass        how thick the carpet of short grass is about the eye (0 to 1)
//   Grass_High   how tall its blades are (units)
//   Grass_Color  what the colour of the ground is multiplied by for its blades
//   Meadow       the green its grass and moss come nearer to, and how much (0 to 1)
//   Stone        the same for its rock and gravel
//   Leaves       the green its trees' leaves come nearer to, and how much (0 to 1)
//   Folds        how deep the broad folds and hollows of its cliffs are (0 to 1)
//   Layers       how strongly rock lies in layers, in the places that show them (0 to 1)
//   Layer_High   how thick a layer is on the whole (units)
//   Cracks       how deep the cracks across them are (0 to 1)
export const KINDS = {
  TEMPERATE: { Grass: 1, Grass_High: 5.5, Grass_Color: [1, 1.04, 0.9], Meadow: [[0.41, 0.47, 0.17], 0.6], Stone: [[0.5, 0.45, 0.37], 0.6], Leaves: [[0.35, 0.46, 0.19], 0.5], Folds: 0.9, Layers: 0.6, Layer_High: 21, Cracks: 0.7 }
};
export const MAPS = {};

export const groundLookOf = (file, kind) => ({ ...KINDS[String(kind || '').toUpperCase()], ...MAPS[String(file || '').toUpperCase()] });

// What a kind of ground of the mean colour `mean` (0 to 1) is multiplied by to come nearer to the colours of its land, as light
// as it was: its grass to `Meadow`, its stone to `Stone`, all else stays. `detail`: which it is (sflandtex.js lookOf).
export function shiftOf(mean, detail, { Meadow = null, Stone = null } = {}) {
  const [r, g, b] = mean,
    lum = c => 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2],
    to = g > r * 1.02 && g > b * 1.15 ? Meadow : detail === 'rock' || (detail === 'grain' && b > g * 0.9) ? Stone : null;
  if (!to) return [1, 1, 1];
  const [color, share] = to,
    by = lum(mean) / lum(color);
  return mean.map((v, k) => (v > 0.004 ? 1 - share + (color[k] * by * share) / v : 1));
}
