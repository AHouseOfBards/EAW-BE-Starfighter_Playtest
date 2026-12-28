// Rock in layers, for the ground of a land map (sflandtex.js, and its twin in gpu/programs-sf.js): its cliffs were one smooth
// slope with a picture on it. Here they lie in beds of uneven thickness, a little tilted and bent, some harder than others:
// each hard one stands out over the next, which lies in its shade, and cracks run down across them, other ones in each bed.
// Worked out for each dot from its place, so it goes on over the whole land with no seam, and is gone where a bed is too
// thin on the screen to be seen. How strong it is: sfgroundlooks.js.
//
// strata: how strong (0 is off), how thick a bed is, how deep the cracks are, unused.
// bedsOf gives what the rock's colour is multiplied by (x), how far it faces up or down more than the slope (y), and how far
// aside, along the slope (z). `along` is the place along the slope, `dot` how wide one dot of the screen is there.
const BODY = (vec3, vec2, float, fn, let_) => `
  ${fn('hashOf', [['p', vec2]], float)} { return fract(sin(dot(p, ${vec2}(12.71, 78.23))) * 43758.5); }
  ${fn('bedsOf', [['at', vec3], ['along', float], ['dot1', float], ['strata', 'V4']], vec3)} {
    ${let_('tilt', float)} = at.z + 0.045 * at.x - 0.03 * at.y + 9.0 * sin(at.x * 0.0061 + 1.3 * sin(at.y * 0.0043)) + 5.0 * sin(at.y * 0.0117 + at.x * 0.0071) + 1.3 * sin(along * 0.083 + at.z * 0.05);
    ${let_('t', float)} = tilt / strata.y; ${let_('u', float)} = t + 0.33 * sin(t * 1.73) + 0.21 * sin(t * 4.1 + 2.0);
    ${let_('bed', float)} = floor(u); ${let_('f', float)} = u - bed; ${let_('hard', float)} = hashOf(${vec2}(bed, 3.0)); ${let_('next', float)} = hashOf(${vec2}(bed + 1.0, 3.0));
    ${let_('seen', float)} = 1.0 - smoothstep(0.12, 0.4, dot1 / strata.y);
    // (its top edge catches the light, its foot is in the shade of the one over it)
    ${let_('lip', float)} = smoothstep(0.62, 0.9, f) * (1.0 - smoothstep(0.93, 1.0, f)); ${let_('under', float)} = 1.0 - smoothstep(0.0, 0.1 + 0.16 * hard, f);
    ${let_('fall', float)} = smoothstep(0.8, 1.0, f) * smoothstep(0.1, 0.6, next - hard + 0.35);
    // (cracks: blocks of uneven width, set off against those of the next bed, each a little turned)
    ${let_('wide', float)} = strata.y * (1.3 + 2.2 * hard); ${let_('c', float)} = along / wide + hard * 17.0 + 0.24 * sin(at.z * 0.11 + bed) + 0.3 * sin(along * 0.021 + bed * 2.0);
    ${let_('block', float)} = floor(c); ${let_('g', float)} = c - block; ${let_('edge', float)} = min(g, 1.0 - g) * wide;
    ${let_('own', float)} = hashOf(${vec2}(block, bed)); ${let_('open', float)} = step(0.3, own) * strata.z;
    ${let_('crack', float)} = (1.0 - smoothstep(0.25 + 0.3 * dot1, 0.9 + 0.9 * dot1, edge)) * open * (1.0 - smoothstep(1.2, 5.0, dot1));
    ${let_('tone', float)} = (0.84 + 0.3 * hard) * (0.93 + 0.14 * own);
    ${let_('light', float)} = mix(1.0, tone * (1.0 + 0.16 * lip) * (1.0 - 0.45 * under) * (1.0 - 0.3 * fall) * (1.0 - 0.6 * crack), seen);
    return ${vec3}(mix(1.0, light, strata.x), (0.75 * lip - 0.85 * under - 0.5 * fall) * seen * strata.x, (0.35 * (own - 0.5) + 0.5 * crack * sign(g - 0.5)) * seen * strata.x);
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
export const strataOf = ({ Layers = 0, Layer_High = 17, Cracks = 0 } = {}) => [Layers, Math.max(4, Layer_High), Cracks, 0];
