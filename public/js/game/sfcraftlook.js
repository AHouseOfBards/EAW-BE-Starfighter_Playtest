// How a mod's craft and their lights look in the Starfighter modes (ours). A mod's models are made for a camera far
// above them: at a pilot's distance some lights are larger than the craft that carries them, and some hulls are lit to
// plain white. A source (sffactions.js) says how much smaller an effect is drawn there (effectScale), and how a craft's
// hull is toned and what color its engines burn (craftLooks: by model file, { tone, fill, glow, engine }).
import { SF_SOURCES, sfSource } from './sffactions.js';

const model = type => type?.str('Space_Model_Name') || '';
const source = () => SF_SOURCES[sfSource()];

// What is left out of an engine effect where it is carried with its ship (particles.js `drop`): its ring sprites (HR's
// OotF_UNSC_Engine_Blue_Ring), and the one flash HR's engines give as they start, 3,000 to 6,000 times the ship's scale
// wide for a camera far above: near a pilot, a ship whose engines started in view turned the whole screen white.
export const ENGINE_DROP = {
  source: 'ring, start flash',
  test: e => /RING/i.test(e.texture || '') || /^\s*(slip flash|lense flare)\s*$/i.test(e.name || '')
};

// What is left out of a hit's effect: a picture of light in a camera's lens, which some mods (Republic at War's and
// Awakening's torpedoes) hang beside the blast for seconds. Seen from a craft it is a pale ring in the air.
export const HIT_DROP = { source: 'lens', test: e => /^\s*lense?\d*\s*$/i.test(e.name || '') };

// How large the effect on a ship or craft is drawn, of its own size. An entry's third part, if any, is the models it is
// for: the same effect can fit one ship's engines and flood another's.
const effectEntry = (name, type) => source()?.effectScale?.find(([re, , ship]) => re.test(name) && (!ship || ship.test(model(type))));
export function effectScale(name, type = null) {
  return effectEntry(name, type)?.[1] ?? 1;
}

// Where the effect's lights are (`points`, ship units from its bone, -y ahead). An entry's fourth part, `inward`: each
// two lights nearest one another are one, midway between them and that much further into the ship. For a nozzle the mod
// has a light at the upper and the lower edge of, out at its mouth.
export function effectPoints(name, type, points) {
  const inward = effectEntry(name, type)?.[3];
  if (inward === undefined || !points) return points;
  return pairMiddles(points, inward);
}
export function pairMiddles(points, inward) {
  const left = [...points],
    out = [];
  while (left.length) {
    const a = left.shift();
    let b = -1,
      near = Infinity;
    left.forEach((q, i) => {
      const d = Math.hypot(q[0] - a[0], q[1] - a[1], q[2] - a[2]);
      if (d < near) (near = d), (b = i);
    });
    const m = b < 0 ? a : left.splice(b, 1)[0];
    out.push([(a[0] + m[0]) / 2, (a[1] + m[1]) / 2 - inward, (a[2] + m[2]) / 2]);
  }
  return out;
}

// For how long a strike's effect gives out new sprites (seconds; undefined: as it does).
export function effectSecs(name) {
  return source()?.effectSecs?.find(([re]) => re.test(name))?.[1];
}

export function craftLook(type) {
  if (type._sfLook === undefined) type._sfLook = source()?.craftLooks?.find(([re]) => re.test(model(type)))?.[1] || null;
  return type._sfLook;
}

// Tones a craft's hull: `tone` is the share of the light its plates return, `fill` the share of the map's softer fill
// lights (as `tone` if not given), `glow` the share of their own light.
// Materials are shared by the craft of a model, so each is marked as it is done. The craft's model, and the mod's own
// shader on it, can come after the craft itself, so a craft is looked at again until the shader is there.
const toned = new WeakSet();
const looks = new WeakMap();
const TRIES = 600;
export function toneCraft(u) {
  if (toned.has(u)) return;
  const look = u.isFighter && craftLook(u.type);
  const tries = (looks.get(u) || 0) + 1;
  if (!look || look.tone === undefined || tries > TRIES) return void toned.add(u);
  looks.set(u, tries);
  u.obj?.traverse(o => {
    for (const m of [o.material].flat()) {
      const U = m?.uniforms;
      if (!U || m.userData.additive) continue;
      if (m.userData.modEffect && U.lightScale) toned.add(u);
      else if (!U.diffuse?.value?.isColor || !U.emissive) continue;
      if (toned.has(U)) continue;
      toned.add(U);
      if (U.lightScale) {
        U.lightScale.value.set(look.tone, look.tone, look.tone, 1);
        // (its light scale is for the sun alone: the fill lights, all that reach a hull with the sun ahead of it, are toned apart)
        U.sw_vc?.state?.toneFill(look.fill ?? look.tone);
      } else {
        U.diffuse.value.multiplyScalar(look.tone);
        U.emissive.value.multiplyScalar(look.glow ?? 1);
        U.specular?.value?.multiplyScalar(look.tone);
      }
    }
  });
}
