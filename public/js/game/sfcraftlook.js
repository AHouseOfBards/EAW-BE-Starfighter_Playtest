// How a mod's craft and their lights look in the Starfighter modes (ours). A mod's models are made for a camera far
// above them: at a pilot's distance some lights are larger than the craft that carries them, and some hulls are lit to
// plain white. A source (sffactions.js) says how much smaller an effect is drawn there (effectScale), and how a craft's
// hull is toned and what color its engines burn (craftLooks: by model file, { tone, glow, engine }).
import { SF_SOURCES, sfSource } from './sffactions.js';

const model = type => type?.str('Space_Model_Name') || '';
const source = () => SF_SOURCES[sfSource()];

// How large the effect on a ship or craft is drawn, of its own size.
export function effectScale(name) {
  return source()?.effectScale?.find(([re]) => re.test(name))?.[1] ?? 1;
}

export function craftLook(type) {
  if (type._sfLook === undefined) type._sfLook = source()?.craftLooks?.find(([re]) => re.test(model(type)))?.[1] || null;
  return type._sfLook;
}

// Tones a craft's hull, once: `tone` is the share of the light its plates return, `glow` the share of their own light.
// (materials are shared by every craft of the model, so each is marked as it is done)
const toned = new WeakSet();
export function toneCraft(u) {
  if (toned.has(u)) return;
  toned.add(u);
  const look = u.isFighter && craftLook(u.type);
  if (!look || look.tone === undefined) return;
  u.obj?.traverse(o => {
    for (const m of [o.material].flat()) {
      const U = m?.uniforms;
      if (!U?.diffuse?.value?.isColor || !U.emissive || toned.has(m) || m.userData.additive) continue;
      toned.add(m);
      U.diffuse.value.multiplyScalar(look.tone);
      U.emissive.value.multiplyScalar(look.glow ?? 1);
      U.specular?.value?.multiplyScalar(look.tone);
    }
  });
}
