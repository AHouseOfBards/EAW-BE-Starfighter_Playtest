// Rock, for the ground of a land map (sflandtex.js, and its twin in gpu/programs-sf.js): its cliffs were one smooth slope with a
// picture on it. Here they are broad folds and hollows with a lit and a shaded side, and in places they lie in beds of very uneven
// thickness, a little tilted and bent: a hard one stands out over the next, which lies in its shade. Cracks run down through
// them. Worked out for each dot from its place alone, never from the way the slope faces there, so it goes on over the whole
// land with no seam. How strong it is: sfgroundlooks.js.
//
// strata: how strong the beds are (0 is off), how thick a bed is, how deep the cracks are, how strong the folds are.
// bedsOf gives what the rock's colour is multiplied by (x), how far it faces up or down more than the slope (y), and how far
// aside, along the slope (z). `aside` is the level way along the slope, `dot1` how wide one dot of the screen is there.
const BODY = (vec3, vec2, float, fn, let_) => `
  ${fn('hashOf', [['p', vec3]], float)} { ${let_('q', vec3)} = fract(p * ${vec3}(0.1031, 0.103, 0.0973)); ${let_('r', vec3)} = q + dot(q, q.yzx + 33.33); return fract((r.x + r.y) * r.z); }
  ${fn('lumpOf', [['p', vec3]], float)} {
    ${let_('i', vec3)} = floor(p); ${let_('f', vec3)} = p - i; ${let_('w', vec3)} = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(hashOf(i), hashOf(i + ${vec3}(1.0, 0.0, 0.0)), w.x), mix(hashOf(i + ${vec3}(0.0, 1.0, 0.0)), hashOf(i + ${vec3}(1.0, 1.0, 0.0)), w.x), w.y),
      mix(mix(hashOf(i + ${vec3}(0.0, 0.0, 1.0)), hashOf(i + ${vec3}(1.0, 0.0, 1.0)), w.x), mix(hashOf(i + ${vec3}(0.0, 1.0, 1.0)), hashOf(i + ${vec3}(1.0, 1.0, 1.0)), w.x), w.y), w.z);
  }
  ${fn('foldOf', [['p', vec3]], float)} { return 0.68 * lumpOf(p / ${vec3}(46.0, 46.0, 105.0)) + 0.32 * lumpOf(p / ${vec3}(17.0, 17.0, 24.0) + 7.0); }
  // (one family of upright cracks: planes that stand across this way, wandering a little; none where the slope runs along them)
  ${fn('cracksOf', [['at', vec3], ['way', vec2], ['aside', vec2], ['dot1', float], ['wide', float], ['off', float]], float)} {
    ${let_('across', float)} = abs(dot(way, aside));
    ${let_('c', float)} = (dot(at.xy, way) + 9.0 * lumpOf(at / 31.0 + off)) / wide; ${let_('block', float)} = floor(c); ${let_('g', float)} = c - block;
    ${let_('edge', float)} = min(g, 1.0 - g) * wide; ${let_('own', float)} = hashOf(${vec3}(floor(c + 0.5), off, floor(at.z / 38.0)));
    return (1.0 - smoothstep(0.2 + 0.3 * dot1, 0.8 + 0.9 * dot1, edge)) * step(0.45, own) * smoothstep(0.45, 0.8, across);
  }
  ${fn('bedsOf', [['at', vec3], ['aside', vec2], ['dot1', float], ['strata', 'V4']], vec3)} {
    ${let_('fold', float)} = foldOf(at); ${let_('foldA', float)} = foldOf(at + ${vec3}(aside * 5.0, 0.0)) - fold; ${let_('foldZ', float)} = foldOf(at + ${vec3}(0.0, 0.0, 5.0)) - fold;
    // (beds show in places only, and nowhere all round a cliff)
    ${let_('shown', float)} = strata.x * smoothstep(0.42, 0.68, lumpOf(at / ${vec3}(190.0, 190.0, 75.0) + 3.0)) * (0.35 + 0.65 * smoothstep(0.3, 0.6, lumpOf(at / ${vec3}(38.0, 38.0, 60.0) + 11.0)));
    ${let_('tilt', float)} = at.z + 0.07 * at.x - 0.05 * at.y + 9.0 * sin(at.x * 0.0061 + 1.3 * sin(at.y * 0.0043)) + 5.0 * sin(at.y * 0.0117 + at.x * 0.0071) + 7.0 * lumpOf(at / 44.0);
    ${let_('t', float)} = tilt / strata.y; ${let_('u', float)} = t + 0.6 * sin(t * 0.73) + 0.3 * sin(t * 1.73);
    ${let_('bed', float)} = floor(u); ${let_('f', float)} = u - bed; ${let_('hard', float)} = hashOf(${vec3}(bed, 3.0, 1.0)); ${let_('next', float)} = hashOf(${vec3}(bed + 1.0, 3.0, 1.0));
    ${let_('seen', float)} = shown * (1.0 - smoothstep(0.12, 0.4, dot1 / strata.y));
    // (its top edge catches the light, its foot is in the shade of the one over it; between two alike there is hardly a line)
    ${let_('apart', float)} = smoothstep(0.08, 0.5, abs(next - hard)); ${let_('below', float)} = smoothstep(0.08, 0.5, abs(hard - hashOf(${vec3}(bed - 1.0, 3.0, 1.0))));
    ${let_('lip', float)} = smoothstep(0.55, 0.9, f) * (1.0 - smoothstep(0.93, 1.0, f)) * apart; ${let_('under', float)} = (1.0 - smoothstep(0.0, 0.12 + 0.2 * hard, f)) * below;
    ${let_('crack', float)} = strata.z * (1.0 - smoothstep(1.2, 5.0, dot1)) * max(cracksOf(at, ${vec2}(0.94, 0.34), aside, dot1, 23.0, 1.0), cracksOf(at, ${vec2}(-0.42, 0.91), aside, dot1, 31.0, 5.0));
    ${let_('hollow', float)} = mix(1.0, 0.66 + 0.68 * fold, strata.w);
    ${let_('light', float)} = mix(1.0, (0.88 + 0.22 * hard) * (1.0 + 0.04 * lip) * (1.0 - 0.32 * under), seen) * hollow * (1.0 - 0.5 * crack);
    return ${vec3}(light, (0.22 * lip - 0.55 * under) * seen - foldZ * 2.6 * strata.w, -foldA * 3.4 * strata.w);
  }`;
export const BEDS_GLSL = BODY(
  'vec3', 'vec2', 'float',
  (name, args, out) => `${out} ${name}(${args.map(([n, t]) => `${t === 'V4' ? 'vec4' : t} ${n}`).join(', ')})`,
  (name, type) => `${type} ${name}`
);
export const BEDS_WGSL = BODY(
  'vec3f', 'vec2f', 'f32',
  (name, args, out) => `fn ${name}(${args.map(([n, t]) => `${n}: ${t === 'V4' ? 'vec4f' : t}`).join(', ')}) -> ${out}`,
  name => `let ${name}`
);
export const strataOf = ({ Layers = 0, Layer_High = 17, Cracks = 0, Folds = 0 } = {}) => [Layers, Math.max(4, Layer_High), Cracks, Folds];
