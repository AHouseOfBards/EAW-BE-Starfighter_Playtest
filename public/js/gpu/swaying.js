import { simple, vec4 } from './programs.js';

// Wind and pushes in WebGPU, for all that sways (game/sflandplant.js SWAY): a family made by `simple`, with a block of its own for them.
const PUSHES = 12;
export const swaying = spec => {
  const at = (spec.textures || []).length * 2,
    fam = simple({ ...spec, code: (...a) => `struct Sway { wind: vec4f, push: array<vec4f, ${PUSHES}>, watch: vec4f }\n@group(1) @binding(${at}) var<uniform> S: Sway;\n${SWAY_WGSL}${spec.code(...a)}` });
  fam.layout = [...fam.layout, { binding: at, visibility: 3, buffer: { type: 'uniform' } }];
  fam.block = {
    size: (PUSHES + 2) * 16,
    fill(m, f) {
      vec4(f, 0, m.uniforms.wind.value);
      for (let i = 0; i < PUSHES; i++) vec4(f, i * 4 + 4, m.uniforms.push.value[i]);
      vec4(f, PUSHES * 4 + 4, m.uniforms.watch.value);
    }
  };
  return fam;
};
const SWAY_WGSL = `
fn swayed(at: vec2f, h: f32, phase: f32, loose: f32, give: f32) -> vec3f {
  let w = S.wind.xy; let a = dot(at, w); let t = S.wind.w;
  let gust = 0.6 + 0.4 * sin(a * 0.011 - t * 1.25) + 0.22 * sin(a * 0.036 - t * 2.7 + at.x * 0.013);
  let far = (0.035 * h + 0.00042 * h * h) * S.wind.z * loose;
  var to = w * gust * far + vec2f(-w.y, w.x) * far * 0.3 * sin(t * 1.9 + phase * 6.3 + a * 0.02);
  let low = min(h, 13.0); var down = 0.0;
  for (var i = 0; i < ${PUSHES}; i++) {
    let p = S.push[i]; if (p.z == 0.0) { break; } let d = at - p.xy; let r = length(d);
    let f = p.z * give * max(0.0, 1.0 - r / p.w) * (0.75 + 0.35 * sin(t * 21.0 + phase * 9.0));
    to += d / max(r, 1.0) * f * low; down += abs(f) * low;
  }
  let l = length(to); let most = max(h * 0.85, 0.001);
  to *= most / (most + l);
  return vec3f(to, -min(h * 0.75, down * 0.45 + dot(to, to) / (2.0 * max(h, 1.0))));
}
`;
