// The light and air of each kind of land, and of single maps where that is not enough: only numbers, for sfatmosphere.js.
// A field left out keeps the map's own. By night, and for as far as it is dusk, a map keeps its own light too.
//
//   Sun         how strong the sun is beside the map's own
//   Sun_Color   the sun's colour, which the map's own goes most of the way to
//   Sun_Height  the highest the sun stands (degrees): a lower one has longer shadows
//   Shade       the light on level ground out of the sun (red, green, blue): cool against a warm sun
//   Dimmest     how light that is at the least, whatever the map or its hour: a pilot must see a craft in any shadow
//   Haze        where the plain haze starts, and where it hides all (units)
//   Air_Color, Air_Height, Air_Reach, Air_Most   the haze that lies low (sfhaze.js): its colour, the height at which it is a
//               third as thick, how far off it hides two thirds, and the most it hides
//   Exposure    all of the light, times this
export const DIMMEST = 0.36;
export const KINDS = {
  TEMPERATE: { Sun: 1.15, Sun_Color: [1, 0.91, 0.75], Sun_Height: 42, Shade: [0.52, 0.56, 0.62], Air_Color: [0.55, 0.69, 0.84], Air_Height: 600, Air_Reach: 4200, Air_Most: 0.75 }
};
export const MAPS = {
  '_MP_LAND_ENDOR.TED': { Haze: [1200, 15000], Air_Color: [0.6, 0.72, 0.82], Air_Height: 380, Air_Reach: 5200, Air_Most: 0.72 }
};

export const lookOf = (file, kind) => {
  const own = MAPS[String(file || '').toUpperCase()],
    all = KINDS[String(kind || '').toUpperCase()];
  return own || all ? { ...all, ...own } : null;
};
