// The ground of each kind of land, and of single maps where that is not enough: only numbers, for the parts of its picture
// (sfcarpet.js, sflandtex.js). A field left out is off.
//
//   Grass        how thick the carpet of short grass is about the eye (0 to 1)
//   Grass_High   how tall its blades are (units)
//   Grass_Color  what the colour of the ground is multiplied by for its blades
//   Leaves       the green its trees' leaves come nearer to, and how much (0 to 1)
//   Layers       how strongly rock lies in layers, each standing out over the next (0 to 1)
//   Layer_High   how thick a layer is on the whole (units)
//   Cracks       how deep the cracks across them are (0 to 1)
export const KINDS = {
  TEMPERATE: { Grass: 1, Grass_High: 5.5, Grass_Color: [1, 1.04, 0.9], Leaves: [[0.33, 0.47, 0.17], 0.45], Layers: 0.8, Layer_High: 17, Cracks: 0.7 }
};
export const MAPS = {};

export const groundLookOf = (file, kind) => ({ ...KINDS[String(kind || '').toUpperCase()], ...MAPS[String(file || '').toUpperCase()] });
