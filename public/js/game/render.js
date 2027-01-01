import * as THREE from 'three';
import { revealApplies } from './fogreveal.js';
import { CLOUD_GLSL, setPlanetEnvironment, lighting, getModelData, buildModel, updateBillboards, planetClock, programSources } from '../model.js';
import { refreshModEffects } from '../d3d9/material.js';
import { env as gpuEnv, wantGPU } from '../gpu/env.js';
import { inApp } from '../platform.js';
import { diag } from '../diag.js';

// The layer of the scenery drawn as a backdrop (main.js placeScenery), and the near plane it is drawn with.
export const BACKDROP_LAYER = 2;
const BACKDROP_NEAR = 50;
// ?rthread: space battles are drawn on the render worker (mirror.js sends the scene, renderworker.js draws it)
const RENDER_THREAD = typeof location !== 'undefined' && new URLSearchParams(location.search).has('rthread') && mirrorSupported(),
  RENDER_THREAD_WAIT_MS = 10000;
// The layer of the pilot's cockpit, drawn after everything else with its own near plane. The world is drawn with a
// near plane no closer than WORLD_NEAR: one as near as the cockpit's leaves the depth buffer too coarse far off, and
// the surfaces of ships and planets flicker through each other.
const COCKPIT_LAYER = 3;
const WORLD_NEAR = 1.5;
import { ParticleManager, loadParticles, particleReach } from '../particles.js';
import { basisOf } from '../particlesim.js';
import { PostFX } from './post.js';
import { photoMode } from './photoslot.js';
import { db } from '../gamedata.js';
import { getALA, animName, AnimState } from '../ala.js';
import { loadTexture, whiteTexture, loadTextureCanvas } from '../dds.js';
import { fetchText, fetchBinary } from '../vfs.js';
import { parseXML } from '../xml.js';
import { gfx, pixelRatio, shadowSize, shadowReach, gammaOn } from '../gfx.js';
import { cinematicOpacity } from './tacticalcameradata.js';
import { fogOpacity } from './fogfade.js';
import { dimSky } from './mapskies.js';
import { Instances, mulInto } from './instances.js';
import { fitShadowToView } from './shadowfit.js';
import { ShotModels, atItsGun, shotEffectFrame, startShotIdle } from './shotmodels.js';
import { drawHeroFx } from './sfherofx.js';
import { startFall } from './sfair.js';
import { FAR_BOLT_STRIDE } from './sffarbolts.js';
import { farGeometry } from './farmesh.js';
import { LaserBatch } from './laser.js';
import { TractorBeams } from './tractorbeam.js';
import { SuperLaserBeams } from './superlaserbeam.js';
import { BoltFeed, boltTint, clearBolts, extraFxOn, useGrade } from './extrafx.js';
import { unitOut, unitIn } from './sim.js';
import { WreckView } from './wreckview.js';
import { isJumping } from './groundarrival.js';
import { isBehindPortal, isPartlyThrough, portalOf } from './portalrules.js';
import { cutRemains, planeOf } from './portalview.js';
import { releaseRenderer } from '../rendererrelease.js';
import { MirrorRenderer, mirrorSupported } from '../mirror.js';
import { drawIonHull } from './sfion.js';
import { beginHyperFx, burnShare, endHyperFx, engineFlare } from './sfhyperfx.js';
import { slipHides, slipOf } from './sfslip.js';
import { cutRemains as cutSlipRemains, slipClouds } from './sfslipspace.js';
import { toneSky } from './sfscenery.js';
import { ShotStyles } from './sfshotstyles.js';
import { CraftShade } from './sfcraftshade.js';
import { ENGINE_DROP, HIT_DROP, effectPoints, effectScale, effectSecs, toneCraft } from './sfcraftlook.js';
import { EngineLight } from './sfenginelight.js';
import { engineEffect } from './sfengines.js';
import { drawWear } from './sfdamage.js';
import { lightsOut } from './sfsystems.js';
import { SfFx } from './sffx.js';
import { deathBomber, deathKind } from './sfcraftdeath.js';
import { enginePlaces } from './sfhyperstreaks.js';
import { HurtCraft, drawDust, gunFlash, hasMouth, mouthFlash, nearBolt, sputters } from './sfflightfx.js';
import { SHIP_FLASH, THREAD_LONG, THREAD_WIDE, threadBolt } from './sfbolts.js';
import { drawnAs, shotLight } from './sffactions.js';
import { unitTeamColor } from './teamcolor.js';
import { isFlightView } from './sfcinecams.js';
import { rendererMethods } from './sfrender.js';
import { PIT_FOV } from './sfpanels.js';
import { mixin } from './sfmixin.js';
import { releaseCanvas } from '../canvasrelease.js';

// The glow of a mod starfighter's torpedo and missile in the Starfighter modes (shots, below): warm red, pale amber.
const MOD_TORPEDO_GLOW = [1, 0.42, 0.3],
  MOD_MISSILE_GLOW = [1, 0.75, 0.45];
// Scenery that is not near the camera steps its idle animation at most this often (seconds); near is within
// SCENERY_ANIM_NEAR times its own radius.
const SCENERY_ANIM_STEP = 1 / 15;
const SCENERY_ANIM_NEAR = 6;
// Neutral scenery (asteroids, junk, debris: nothing a pilot fights) beyond SCENERY_ANIM_FAR times its radius steps at
// most every SCENERY_ANIM_FAR_STEP seconds.
const SCENERY_ANIM_FAR = 12;
const SCENERY_ANIM_FAR_STEP = 1 / 5;
const DEG = Math.PI / 180;
const NO_FX = [];
// Whether a ship's model lights its own engines (a shown, additive mesh named for them), so the engine glow drawn at
// its engine hardpoint would be a second one.
const ownEngineGlow = u =>
  !!u.rawModel &&
  (u._ownEngineGlow ??= !!u.rawModel.meshes?.some(
    m => !m.hidden && !m.collision && /engine|thrust|exhaust/i.test(m.name) && m.subs.some(s => /additive/i.test(s.material?.shader || ''))
  ));
// Whether a jumping ship's own effects (its engines' glow) are drawn at f: in the Starfighter modes from when it shows, on
// the hull (hyperOff, sfhyperfx.js); the regular battle's come on when the jump is over.
const effectsInJump = (u, f) => {
  if (slipOf(u)) return u.hyper.shown && !slipHides(u, f.x, f.y);
  return !!u.world?.starfighterMode && (u.hyper.shown || isOwnJump(u, u.world));
};
// A Fleet Battle wreck's lights go out: its model's glowing meshes (additive ones named for engines, hangars or lights) are
// hidden, where it has them, once (sfwrecks.js). Its engine glows are not drawn either.
const WRECK_LIGHTS = /LIGHT|GLOW|ENGINE|THRUST|EXHAUST|HANGAR|LAMP|BEACON/i;
function darkenWreck(u) {
  u.wreckDark = true;
  for (const [name, mesh] of u.model?.meshByName || []) {
    if (!WRECK_LIGHTS.test(name)) continue;
    let lit = false;
    mesh.traverse(o => {
      if (o.material?.userData?.additive) lit = true;
    });
    if (lit) mesh.visible = false;
  }
}
// ?nofar: far ships are drawn with all their triangles.
const NO_FAR = typeof location !== 'undefined' && new URLSearchParams(location.search).has('nofar');
const NO_INSTANCING = typeof location !== 'undefined' && new URLSearchParams(location.search).get('instancing') === '0';
const boneShown = (b, root) => {
  for (; b && b !== root; b = b.parent) if (!b.visible) return false;
  return true;
};

// What the engine light is drawn in place of (sfenginelight.js): the model's own glowing cards and discs in its nozzles, once.
const NOZZLE_GLOW = /ENGINE|THRUST|EXHAUST|GLOW|LENS_?EFFECT|^PLANE\d/i;
function hideGlow(u) {
  if (!u.model) return;
  u.sfGlowOff = [];
  const glows = EngineLight.glowsOf(u);
  for (const [name, mesh] of u.model.meshByName || []) {
    if (!glows.includes(name) && (!NOZZLE_GLOW.test(name) || /LIGHT|HANGAR|BRIDGE|WINDOW/i.test(name))) continue;
    let lit = false;
    mesh.traverse(o => {
      if (o.material?.userData?.additive) lit = true;
    });
    if (!lit) continue;
    mesh.visible = false;
    u.sfGlowOff.push(mesh);
  }
}

function canvasTexture(size, draw) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  draw(cv.getContext('2d'), size);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.NoColorSpace;
  return t;
}

export const glowTex = () =>
  canvasTexture(128, (g, s) => {
    const grd = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    grd.addColorStop(0, 'rgba(255,255,255,1)');
    grd.addColorStop(0.18, 'rgba(255,255,255,0.75)');
    grd.addColorStop(0.45, 'rgba(255,255,255,0.22)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, s, s);
  });

export const boltTex = () =>
  canvasTexture(64, (g, s) => {
    const img = g.createImageData(s, s);
    for (let y = 0; y < s; y++)
      for (let x = 0; x < s; x++) {
        const u = Math.abs(x / (s - 1) - 0.5) * 2,
          v = Math.abs(y / (s - 1) - 0.5) * 2;
        const across = Math.max(0, 1 - u) ** 2.2,
          along = Math.max(0, 1 - v ** 3);
        const a = across * along,
          core = Math.max(0, 1 - u * 3.2) * along;
        const o = (y * s + x) * 4;
        img.data[o] = img.data[o + 1] = img.data[o + 2] = 255 * Math.min(1, a);
        img.data[o + 3] = 255 * Math.min(1, core);
      }
    g.putImageData(img, 0, 0);
  });

export class SpriteBatch {
  constructor(max, texture) {
    this.max = max;
    this.count = 0;
    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    geo.setIndex([0, 1, 2, 0, 2, 3]);
    this.center = new Float32Array(max * 4);
    this.color = new Float32Array(max * 4);
    this.aCenter = new THREE.InstancedBufferAttribute(this.center, 4).setUsage(THREE.DynamicDrawUsage);
    this.aColor = new THREE.InstancedBufferAttribute(this.color, 4).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('center', this.aCenter);
    geo.setAttribute('tint', this.aColor);
    const mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: texture }, cloudRange: lighting.cloudRange },
      vertexShader: `attribute vec4 center; attribute vec4 tint; varying vec2 vUv; varying vec4 vTint; ${CLOUD_GLSL}
        void main() { vUv = position.xy * 0.5 + 0.5; vTint = tint * vec4(1.0, 1.0, 1.0, throughCloud(center.xyz));
          vec4 mv = viewMatrix * vec4(center.xyz, 1.0); mv.xy += position.xy * center.w;
          gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform sampler2D map; varying vec2 vUv; varying vec4 vTint;
        void main() { vec4 t = texture2D(map, vUv); gl_FragColor = vec4(t.rgb * vTint.rgb * vTint.a * t.a, 1.0); }`,
      transparent: true,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor
    });
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
  }
  begin() {
    this.count = 0;
  }
  add(x, y, z, size, r, g, b, a) {
    if (this.count >= this.max) return;
    const i = this.count++ * 4;
    this.center[i] = x;
    this.center[i + 1] = y;
    this.center[i + 2] = z;
    this.center[i + 3] = size;
    this.color[i] = r;
    this.color[i + 1] = g;
    this.color[i + 2] = b;
    this.color[i + 3] = a;
  }
  end() {
    this.mesh.geometry.instanceCount = this.count;
    if (!this.count) return;
    this.aCenter.clearUpdateRanges();
    this.aCenter.addUpdateRange(0, this.count * 4);
    this.aCenter.needsUpdate = true;
    this.aColor.clearUpdateRanges();
    this.aColor.addUpdateRange(0, this.count * 4);
    this.aColor.needsUpdate = true;
  }
}

export class BoltBatch {
  constructor(max, texture) {
    this.max = max;
    this.count = 0;
    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]), 3));
    geo.setIndex([0, 1, 2, 0, 2, 3]);
    this.a = new Float32Array(max * 4);
    this.b = new Float32Array(max * 4);
    this.c = new Float32Array(max * 3);
    this.aA = new THREE.InstancedBufferAttribute(this.a, 4).setUsage(THREE.DynamicDrawUsage);
    this.aB = new THREE.InstancedBufferAttribute(this.b, 4).setUsage(THREE.DynamicDrawUsage);
    this.aC = new THREE.InstancedBufferAttribute(this.c, 3).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('tail', this.aA);
    geo.setAttribute('head', this.aB);
    geo.setAttribute('tint', this.aC);
    const mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: texture }, cloudRange: lighting.cloudRange },
      vertexShader: `attribute vec4 tail; attribute vec4 head; attribute vec3 tint; varying vec2 vUv; varying vec3 vTint; varying float vThrough; varying float vSoft; ${CLOUD_GLSL}
        void main() { vTint = tint; vUv = vec2(position.x * 0.5 + 0.5, position.y); vThrough = throughCloud(mix(tail.xyz, head.xyz, position.y));
          vSoft = head.w;
          vec4 a = viewMatrix * vec4(tail.xyz, 1.0); vec4 b = viewMatrix * vec4(head.xyz, 1.0);
          vec2 d = b.xy - a.xy; float l = length(d); d = l > 1e-4 ? d / l : vec2(0.0, 1.0);
          vec4 p = mix(a, b, position.y); p.xy += vec2(-d.y, d.x) * position.x * tail.w;
          gl_Position = projectionMatrix * p; }`,
      fragmentShader: `uniform sampler2D map; varying vec2 vUv; varying vec3 vTint; varying float vThrough; varying float vSoft;
        void main() { vec4 t = texture2D(map, vUv); gl_FragColor = vec4((vTint * t.r * 2.2 + vec3(t.a) * 0.55 * (1.0 - vSoft)) * vThrough, 1.0); }`,
      transparent: true,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor
    });
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 6;
  }
  begin() {
    this.count = 0;
  }
  // (`soft`: 1 leaves out the white-hot line down its middle)
  add(x0, y0, z0, x1, y1, z1, width, r, g, b, soft = 0) {
    if (this.count >= this.max) return;
    const i = this.count++;
    const a = this.a,
      b4 = this.b,
      c = this.c,
      k = i * 4,
      k3 = i * 3;
    a[k] = x0;
    a[k + 1] = y0;
    a[k + 2] = z0;
    a[k + 3] = width;
    b4[k] = x1;
    b4[k + 1] = y1;
    b4[k + 2] = z1;
    b4[k + 3] = soft;
    c[k3] = r;
    c[k3 + 1] = g;
    c[k3 + 2] = b;
  }
  end() {
    this.mesh.geometry.instanceCount = this.count;
    if (!this.count) return;
    this.aA.clearUpdateRanges();
    this.aA.addUpdateRange(0, this.count * 4);
    this.aB.clearUpdateRanges();
    this.aB.addUpdateRange(0, this.count * 4);
    this.aC.clearUpdateRanges();
    this.aC.addUpdateRange(0, this.count * 3);
    this.aA.needsUpdate = this.aB.needsUpdate = this.aC.needsUpdate = true;
  }
}

const SKY_TURN = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2);

export class CameraRig {
  constructor(camera) {
    this.camera = camera;
    this.x = 0;
    this.y = 0;
    this.z = 0;
    this.dist = 2100;
    this.yaw = -90 * DEG;
    this.pitch = 52 * DEG;
    this.minDist = 250;
    this.maxDist = 9000;
    this.bounds = { minX: -6000, minY: -6000, maxX: 6000, maxY: 6000 };
    this.shake = 0;
    this.spec = null;
    this.fovH = 0;
  }
  setSpec(spec) {
    this.spec = spec;
    this.pitch = spec.pitchDefault * DEG;
    this.dist = spec.distDefault;
    this.fovH = spec.fovDefault;
    this.yaw = -Math.PI / 2 - (spec.yawDefault || 0) * DEG;
    this.minDist = spec.distMin;
    this.maxDist = Math.max(this.maxDist, spec.distMax);
    this.clamp();
  }
  tilt(by) {
    const s = this.spec,
      lo = s ? Math.max(-89, s.pitchMin) * DEG : 0.12,
      hi = s ? Math.min(89, s.pitchMax) * DEG : 1.45;
    this.pitch = Math.min(hi, Math.max(lo, this.pitch + by));
  }
  wheel(notches) {
    const s = this.spec;
    if (!s || !(s.distPerUnit > 0)) {
      this.dist *= Math.exp(notches * 0.11);
      this.clamp();
      return;
    }
    let d = this.dist,
      n = notches;
    if (n > 0 && d >= s.distMax - 0.5) {
      this.dist = d * Math.exp(n * 0.11);
      this.clamp();
      return;
    }
    if (n < 0 && d > s.distMax) {
      const out = Math.log(d / s.distMax) / 0.11;
      if (-n <= out) {
        this.dist = d * Math.exp(n * 0.11);
        this.clamp();
        return;
      }
      n += out;
      d = s.distMax;
    }
    this.dist = Math.min(s.distMax, Math.max(s.distMin, d + n * s.distPerUnit));
    this.fovH = Math.min(s.fovMax, Math.max(s.fovMin, this.fovH + n * s.fovPerUnit));
    this.clamp();
  }
  viewPitch() {
    const s = this.spec;
    if (this.free || !s || !(s.pitchZoomBegin > 0)) return this.pitch;
    const f = s.distPerUnit > 0 ? (this.dist - s.distMin) / (s.distMax - s.distMin) : (this.fovH - s.fovMin) / (s.fovMax - s.fovMin);
    const t = Math.min(1, Math.max(0, f || 0));
    return t < s.pitchZoomBegin
      ? this.pitch + ((s.pitchZoomedIn * DEG - this.pitch) * (s.pitchZoomBegin - t)) / s.pitchZoomBegin
      : this.pitch;
  }
  forward() {
    return { x: Math.cos(this.yaw + Math.PI), y: Math.sin(this.yaw + Math.PI) };
  }
  pan(right, fwd) {
    const f = this.forward();
    this.x += f.x * fwd + f.y * right * -1 * -1;
    this.y += f.y * fwd - f.x * right;
    this.clamp();
  }
  clamp() {
    const b = this.bounds;
    this.x = Math.min(b.maxX, Math.max(b.minX, this.x));
    this.y = Math.min(b.maxY, Math.max(b.minY, this.y));
    this.dist = Math.min(this.maxDist, Math.max(this.minDist, this.dist));
  }
  tacticalReturn(camera) {
    if (this.spec) this.dist = this.spec.distMax;
    this.apply(0, camera);
    return { x: this.x, y: this.y, z: this.z };
  }
  apply(dt, camera = this.camera) {
    const pitch = this.viewPitch(),
      c = camera,
      cp = Math.cos(pitch),
      sp = Math.sin(pitch);
    if (this.spec) {
      const fov = (2 * Math.atan(0.75 * Math.tan((this.fovH * DEG) / 2))) / DEG;
      if (Math.abs(c.fov - fov) > 1e-4) {
        c.fov = fov;
        c.updateProjectionMatrix();
      }
    }
    let sx = 0,
      sy = 0;
    if (camera === this.camera && this.shake > 0.01 && dt > 0) {
      sx = (Math.random() - 0.5) * this.shake;
      sy = (Math.random() - 0.5) * this.shake;
      this.shake *= Math.exp(-dt * 5);
    }
    c.position.set(
      this.x + Math.cos(this.yaw) * cp * this.dist + sx,
      this.y + Math.sin(this.yaw) * cp * this.dist + sy,
      this.z + sp * this.dist
    );
    c.up.set(0, 0, 1);
    c.lookAt(this.x + sx, this.y + sy, this.z);
  }
}

const RING_GRID = 8,
  RING_GRID_BIG = 32,
  RING_BIG = 80;
const ADDITIVE_MODES = new Set(['ADDITIVE', 'DEPTHSPRITE_ADDITIVE']),
  MODULATE_MODES = new Set(['MODULATE', 'DEPTHSPRITE_MODULATE']);
// How a blob material reaches the screen, as the original game's shaders draw each Render_Mode: ALPHA blends the
// texture times the color over the ground; ADDITIVE adds it; MODULATE multiplies the ground by the texture plus the
// color (white parts leave the ground as it is, dark parts take the color); OPAQUE covers it. A stencil-masked
// material (a selection ring) shows its ring texture in its own colors, outside its mask.
function blobMaterial(texture, color, mode, masked) {
  const mat = new THREE.MeshBasicMaterial({ map: texture, color, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  if (masked) {
    mat.color.set(0xffffff);
    return mat;
  }
  if (ADDITIVE_MODES.has(mode)) {
    mat.blending = THREE.CustomBlending;
    mat.blendSrc = THREE.OneFactor;
    mat.blendDst = THREE.OneFactor;
  } else if (MODULATE_MODES.has(mode)) {
    mat.blending = THREE.CustomBlending;
    mat.blendSrc = THREE.ZeroFactor;
    mat.blendDst = THREE.SrcColorFactor;
    mat.onBeforeCompile = shader => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <dithering_fragment>',
        '#include <dithering_fragment>\n\tgl_FragColor = vec4( min( vec3( 1.0 ), sampledDiffuseColor.rgb + diffuse ), 1.0 );'
      );
    };
    mat.customProgramCacheKey = () => 'blob-modulate';
  } else if (mode === 'OPAQUE') mat.transparent = false;
  return mat;
}
class RingBatch {
  constructor(max, texture, color, mask = null, ground = null, grid = RING_GRID, mode = 'ALPHA', lift = GROUND_MARK_LIFT) {
    this.max = max;
    this.lift = lift;
    this.ground = ground;
    this.G = grid;
    this.textures = [texture, mask].filter(Boolean);
    this.points = (grid + 1) * (grid + 1);
    this.tris = grid * grid * 2;
    const geo = ground ? this.drapedGeometry(max) : new THREE.PlaneGeometry(1, 1);
    const mat = blobMaterial(texture, color, mode, !!mask);
    if (ground) {
      mat.polygonOffset = true;
      mat.polygonOffsetFactor = -1;
      mat.polygonOffsetUnits = -4;
    }
    if (mask) {
      mat.stencilWrite = true;
      mat.stencilRef = 1;
      mat.stencilFunc = THREE.NotEqualStencilFunc;
    }
    this.mesh = new THREE.InstancedMesh(geo, mat, max);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 4;
    this.mesh.count = 0;
    this.mask = null;
    if (mask) {
      const cut = new THREE.ShaderMaterial({
        uniforms: { map: { value: mask } },
        vertexShader:
          'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0); }',
        fragmentShader:
          'uniform sampler2D map; varying vec2 vUv; void main() { if (texture2D(map, vUv).a <= 0.5) discard; gl_FragColor = vec4(0.0); }',
        transparent: true,
        colorWrite: false,
        depthWrite: false,
        side: THREE.DoubleSide,
        stencilWrite: true,
        stencilRef: 1,
        stencilFunc: THREE.AlwaysStencilFunc,
        stencilZPass: THREE.ReplaceStencilOp
      });
      if (ground) {
        cut.polygonOffset = true;
        cut.polygonOffsetFactor = -1;
        cut.polygonOffsetUnits = -4;
      }
      this.mask = new THREE.InstancedMesh(geo, cut, max);
      this.mask.frustumCulled = false;
      this.mask.renderOrder = 3;
      this.mask.count = 0;
    }
    this.n = 0;
    if (ground)
      for (const m of [this.mesh, this.mask])
        if (m) {
          m.setMatrixAt(0, _ringM.identity());
          m.count = 0;
        }
  }
  drapedGeometry(max) {
    const geo = new THREE.BufferGeometry(),
      G = this.G,
      uv = new Float32Array(max * this.points * 2),
      index = new Uint32Array(max * this.tris * 3);
    for (let r = 0; r < max; r++) {
      const p0 = r * this.points;
      for (let j = 0; j <= G; j++)
        for (let i = 0; i <= G; i++) {
          const k = (p0 + j * (G + 1) + i) * 2;
          uv[k] = i / G;
          uv[k + 1] = j / G;
        }
      let t = r * this.tris * 3;
      for (let j = 0; j < G; j++)
        for (let i = 0; i < G; i++) {
          const a = p0 + j * (G + 1) + i,
            b = a + 1,
            c = a + G + 1,
            d = c + 1;
          index[t++] = a;
          index[t++] = b;
          index[t++] = d;
          index[t++] = a;
          index[t++] = d;
          index[t++] = c;
        }
    }
    const pos = new THREE.BufferAttribute(new Float32Array(max * this.points * 3), 3);
    pos.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('position', pos);
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setIndex(new THREE.BufferAttribute(index, 1));
    geo.setDrawRange(0, 0);
    return geo;
  }
  begin() {
    this.n = 0;
  }
  add(x, y, z, size, heading) {
    if (this.n >= this.max || this.textures.some(t => t.userData.pending)) return;
    if (this.ground) {
      const P = this.mesh.geometry.attributes.position.array,
        G = this.G,
        c = Math.cos(heading) * size,
        s = Math.sin(heading) * size;
      const lift = Math.max(this.lift, z - this.ground(x, y));
      let k = this.n++ * this.points * 3;
      for (let j = 0; j <= G; j++)
        for (let i = 0; i <= G; i++) {
          const lx = i / G - 0.5,
            ly = j / G - 0.5,
            px = x + lx * c - ly * s,
            py = y + lx * s + ly * c;
          P[k++] = px;
          P[k++] = py;
          P[k++] = this.ground(px, py) + lift;
        }
      return;
    }
    _ringQ.setFromAxisAngle(_ringZ, heading);
    _ringM.compose(_ringP.set(x, y, z), _ringQ, _ringS.set(size, size, 1));
    if (this.mask) this.mask.setMatrixAt(this.n, _ringM);
    this.mesh.setMatrixAt(this.n++, _ringM);
  }
  end() {
    if (this.ground) {
      const geo = this.mesh.geometry,
        pos = geo.attributes.position;
      geo.setDrawRange(0, this.n * this.tris * 3);
      if (this.n) {
        pos.clearUpdateRanges();
        pos.addUpdateRange(0, this.n * this.points * 3);
        pos.needsUpdate = true;
      }
      this.mesh.count = this.n ? 1 : 0;
      this.mesh.instanceMatrix.needsUpdate = true;
      if (this.mask) {
        this.mask.count = this.mesh.count;
        this.mask.instanceMatrix.needsUpdate = true;
      }
      return;
    }
    this.mesh.count = this.n;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mask) {
      this.mask.count = this.n;
      this.mask.instanceMatrix.needsUpdate = true;
    }
  }
}
const _beamFrom = new THREE.Vector3();
export function beamOrigin(unit, bone, position) {
  bone.getWorldPosition(position);
  // Flattened ships keep the animated skeleton separate from the object that positions the meshes.
  return unit.model.flat ? unit.obj.localToWorld(position) : position;
}

// Beam_Texture_Name and Num_Anim_Frames of the unit's Super_Laser_Ability, read once per ability.
function superLaserLook(unit) {
  const def = unit.abilityState?.('SUPER_LASER')?.def;
  if (!def) return null;
  return (def.beamLook ??= {
    texture: def.spec?.val('Beam_Texture_Name').trim(),
    frames: def.spec?.num('Num_Anim_Frames', 1) || 1
  });
}
const boneLocals = new WeakMap();
const boneLocal = (u, name, bone) => {
  let m = boneLocals.get(u.model);
  if (!m) boneLocals.set(u.model, (m = new Map()));
  let l = m.get(name);
  if (!l) m.set(name, (l = u.localOf(bone)));
  return l;
};
const _sun = new THREE.Vector3(),
  _sunDir = new THREE.Vector3();
const NO_TINT = new THREE.Vector4(1, 1, 1, 0);
const ABILITY_FX_GRACE_MS = 500;
const shadowHalfExtent = cameraDistance => Math.max(500, Math.min(4500, cameraDistance * 0.85)) * shadowReach();
// The shadow camera looks down on a square of twice the half extent around the camera target; its
// corners reach about 1.42 half extents away, and a ship a little outside can still throw its shadow in.
const SHADOW_CASTER_REACH = 1.5;
// In flight the shadows reach as far as the strategy camera's from this far away (the most it gives), and this much
// further along the sunlight than its own depth: ships stacked high and low, and a planet's surface far below.
const FLY_SHADOW_VIEW = 5300,
  FLY_SHADOW_DEPTH = 24000;
const _flyAhead = new THREE.Vector3();
const flashTint = (flash, now) => {
  if (now >= flash.until) {
    flash.tint.w = 0;
    return false;
  }
  const progress = (now - flash.from) / (flash.until - flash.from),
    pulse = 1 - Math.abs(((progress * flash.pulses) % 1) * 2 - 1);
  flash.tint.set(flash.color[0], flash.color[1], flash.color[2], 0.15 + 0.5 * pulse);
  return true;
};
const ABILITY_FX_RETRY_MS = 250;
const attachmentLocal = (unit, boneNames) => {
  if (!boneNames || !boneNames.length || !unit.model || !unit.model.bone || !unit.localOf) return null;
  for (const name of boneNames) {
    const bone = unit.model.bone(name);
    if (bone) return boneLocal(unit, name, bone);
  }
  return null;
};
const placeAttached = (frame, unit, local) => {
  const heading = unit.heading || 0;
  if (local) {
    const cos = Math.cos(heading),
      sin = Math.sin(heading);
    frame.x = unit.x + cos * local.x - sin * local.y;
    frame.y = unit.y + sin * local.x + cos * local.y;
    frame.z = (unit.z || 0) + local.z;
  } else {
    frame.x = unit.x;
    frame.y = unit.y;
    frame.z = unit.z || 0;
  }
  frame.rot = local ? heading + Math.PI / 2 : 0;
  frame.scale = 1;
  frame.vx = frame.vy = 0;
};
const _ringM = new THREE.Matrix4(),
  _ringQ = new THREE.Quaternion(),
  _ringP = new THREE.Vector3(),
  _ringS = new THREE.Vector3(),
  _ringZ = new THREE.Vector3(0, 0, 1);

// A ring texture with its colour taken out (brightness and alpha kept), so a team colour can be laid over it: the
// faction rings are painted in their own colour.
const neutralRings = new Map();
function neutralRing(name) {
  const key = String(name).toUpperCase();
  let texture = neutralRings.get(key);
  if (texture) return texture;
  texture = new THREE.CanvasTexture(document.createElement('canvas'));
  texture.colorSpace = THREE.NoColorSpace;
  neutralRings.set(key, texture);
  loadTextureCanvas(name)
    .then(canvas => {
      if (!canvas) return;
      const context = canvas.getContext('2d'),
        picture = context.getImageData(0, 0, canvas.width, canvas.height),
        px = picture.data;
      for (let i = 0; i < px.length; i += 4) px[i] = px[i + 1] = px[i + 2] = Math.max(px[i], px[i + 1], px[i + 2]);
      context.putImageData(picture, 0, 0);
      texture.image = canvas;
      texture.needsUpdate = true;
    })
    .catch(() => {});
  return texture;
}

export class SelectionRings {
  constructor(scene, faction, land, ground = null) {
    this.scene = scene;
    this.batches = new Map();
    this.ground = ground;
    this.base = faction
      .str(land ? 'Land_Mode_Selection_Blob_Material_Name' : 'Space_Mode_Selection_Blob_Material_Name')
      .trim()
      .toUpperCase();
    const rgba = faction
      .str('Selection_Blob_RGBA')
      .split(',')
      .map(v => parseFloat(v) / 255);
    // the picture is drawn without color conversion, so the faction's RGBA goes in as it is
    this.color = rgba.length >= 3 && rgba.every(Number.isFinite) ? new THREE.Color(rgba[0], rgba[1], rgba[2]) : new THREE.Color(1, 1, 1);
    // Set by the battle editor, where teams are not tied to factions: every ring is drawn in its owner's team colour.
    this.tintFor = null;
  }
  get ok() {
    return !!(blobMaterials && blobMaterials.get(this.base));
  }
  // tint colours the picture as it is; team (with a tint) draws a grey copy of the ring in that team's colour
  batch(name, own, big = false, tint = null, team = false) {
    const key = name + '|' + (own ? 1 : 0) + (big ? '|big' : '') + (tint ? '|' + tint.getHexString() : '') + (team ? '|team' : '');
    let b = this.batches.get(key);
    if (b) return b;
    const m = blobMaterials && (blobMaterials.get(name) || blobMaterials.get(this.base));
    if (!m) return null;
    const tex = n => loadTexture(n, { repeat: false });
    b = new RingBatch(
      big ? 64 : own || team ? 1024 : 256,
      team ? neutralRing(m.ring) : tex(m.ring),
      team ? tint.clone().lerp(new THREE.Color(1, 1, 1), 0.2) : tint || (own ? this.color : new THREE.Color(1, 1, 1)),
      m.mask ? tex(m.mask) : null,
      this.ground,
      big ? RING_GRID_BIG : RING_GRID,
      m.mode,
      GROUND_MARK_LIFT
    );
    this.scene.add(b.mesh);
    if (b.mask) this.scene.add(b.mask);
    this.batches.set(key, b);
    return b;
  }
  begin() {
    for (const b of this.batches.values()) b.begin();
  }
  add(x, y, z, size, heading, own, type, owner = null) {
    const tint = this.tintFor ? this.tintFor(owner) : null;
    if (tint) {
      const name = (type && type.has('Selection_Blob_Material_Name') ? type.str('Selection_Blob_Material_Name').trim().toUpperCase() : '') || this.base;
      const b = this.batch(name, true, !!this.ground && size > RING_BIG, tint, true);
      if (b) b.add(x, y, z, size, heading);
      return;
    }
    const name = own
      ? (type && type.has('Selection_Blob_Material_Name') ? type.str('Selection_Blob_Material_Name').trim().toUpperCase() : '') || this.base
      : blobMaterials && blobMaterials.has('INVALID_MOVE_LAND')
        ? 'INVALID_MOVE_LAND'
        : this.base;
    const b = this.batch(name, own, !!this.ground && size > RING_BIG);
    if (b) b.add(x, y, z, size, heading);
  }
  // A named blob material (a heal radius overlay) drawn as a disc of the given diameter, untinted.
  addBlob(name, x, y, z, size) {
    if (!name || !blobMaterials || !blobMaterials.has(name) || !(size > 0)) return;
    const b = this.batch(name, false, !!this.ground && size > RING_BIG);
    if (b) b.add(x, y, z, size, 0);
  }
  // A unit's own Highlight_Blob_Material_Name (the role mark under a soldier, the hero mark under a hero), drawn
  // under it at all times in the faction's Selection_Blob_RGBA, flat on the ground like a shadow blob.
  addHighlight(name, x, y, z, size, heading) {
    if (!name || !blobMaterials || !blobMaterials.has(name) || !(size > 0)) return;
    const b = this.batch(name, true, false, this.color);
    if (b) b.add(x, y, z, size, heading);
  }
  end() {
    for (const b of this.batches.values()) b.end();
  }
}
// how far a mark draped on the ground (a land selection ring, highlight mark or radius overlay) sits over the terrain;
// the depth offset keeps it in front of the ground
const GROUND_MARK_LIFT = 0.05;

let blobMaterials = null;
export async function loadBlobMaterials() {
  if (blobMaterials) return blobMaterials;
  blobMaterials = new Map();
  const txt = await fetchText('Data/XML/ShadowBlobMaterials.xml');
  if (txt)
    for (const top of parseXML(txt).children)
      for (const m of top.children) {
        const name = m.attrs.name || m.attrs.Name;
        const masked = /stencilmasked/i.test(m.val('Shader_Name')) && m.val('Texture_Name_2');
        if (name)
          blobMaterials.set(name.toUpperCase(), {
            ring: masked || m.val('Texture_Name'),
            mask: masked ? m.val('Texture_Name') : '',
            mode: m.val('Render_Mode').trim().toUpperCase() || 'MODULATE'
          });
      }
  return blobMaterials;
}

async function startGPU(acceptAdapter) {
  if (!wantGPU()) return null;
  gpuEnv.programSources = programSources;
  gpuEnv.lighting = lighting;
  try {
    const [{ GPURenderer }] = await Promise.all([import('../gpu/renderer.js'), import('../gpu/programs-space.js'), import('../gpu/programs-lens.js'), import('../gpu/programs-sf.js')]);
    return await GPURenderer.create(null, acceptAdapter);
  } catch (e) {
    console.warn('webgpu', e);
    return null;
  }
}

// The renderer that draws on the render worker, or null where the worker cannot draw as the page would (no worker, no
// WebGPU on it where the page has it, or no answer in time): the page then draws itself.
async function startRenderThread() {
  let r = null;
  try {
    const webgpu = wantGPU();
    r = new MirrorRenderer({ ...glOptions(), webgpu, programs: ['./gpu/programs-space.js', './gpu/programs-lens.js', './gpu/programs-sf.js'] });
    const on = await Promise.race([r.started, new Promise(res => setTimeout(res, RENDER_THREAD_WAIT_MS, 'late'))]);
    if (on === (webgpu ? 'webgpu' : 'webgl')) {
      if (webgpu) r.gpuEnv(lighting, programSources);
      return r;
    }
    console.warn('render worker:', on, '- drawn on the page');
  } catch (e) {
    console.warn('render worker', e, '- drawn on the page');
  }
  r?.dispose();
  return null;
}

const glOptions = () => ({ antialias: gfx.aa !== false, powerPreference: 'high-performance', stencil: true });

// How long a still piece of scenery in a Starfighter battle (a turretless unit, or a map prop) of radius r at x, y, z
// may go between steps of its idle animation, seen from the camera at `eye`: 0 near it (every frame),
// SCENERY_ANIM_STEP a good way off, SCENERY_ANIM_FAR_STEP far off when it is neutral.
function sceneryWait(x, y, z, r, neutral, eye) {
  const d2 = (x - eye.x) ** 2 + (y - eye.y) ** 2 + (z - eye.z) ** 2;
  if (d2 <= (SCENERY_ANIM_NEAR * r) ** 2) return 0;
  return neutral && d2 > (SCENERY_ANIM_FAR * r) ** 2 ? SCENERY_ANIM_FAR_STEP : SCENERY_ANIM_STEP;
}

// Whether a sphere at x, y, z of radius r is at all in the view _frustum was last set to.
const shotShown = (x, y, z, r) => _frustum.intersectsSphere(_shotSphere.set(_shotAt.set(x, y, z), r));

// A starting debt (seconds) for the idle animation of scenery number i, so that pieces stepping at the same lower rate
// step on different frames instead of all on one.
const isStill = o => o.userData.still?.isKept?.() ?? !!o.userData.still;

const sceneryPhase = i => ((i * 0.618034) % 1) * SCENERY_ANIM_STEP;

// A scripted shot can show a ship through fog without granting sight to any player.
export function spaceModelVisible(unit, viewer, scriptedCamera, fullSight = false) {
  if (unit.scriptHidden || unit.ridden) return false;
  // (a ground raid's buildings stand on ground that is always in view: sflandraid.js)
  if (!viewer || unit.sfGround) return true;
  if (scriptedCamera) return !unit.cloaked || unit.player.team === viewer.team;
  return (fullSight && !unit.cloaked) || !!(unit.seenBy & viewer.bit);
}

export class Renderer {
  static async create(container, spare = null, spaceMenu = false) {
    const { gpu, gl, menuOnly } = await Renderer.selectBackend(spare, spaceMenu);
    return new Renderer(container, gpu, gl, menuOnly);
  }

  static async selectBackend(spare, spaceMenu) {
    if (spare?.isWebGLRenderer || spare?.isMirror) return { gl: spare };
    if (RENDER_THREAD && !spare) {
      const thread = await startRenderThread();
      if (thread) return { gl: thread };
    }
    // The Windows app can lose the device during the second overview draw on
    // GCN 5. Keep the menu on WebGL without changing the next battle's choice.
    const checkMenu = spaceMenu && inApp() && /Windows NT/.test(navigator.userAgent);
    const needsWebGL = adapter => adapter?.vendor === 'amd' && adapter.architecture === 'gcn-5';
    if (spare) {
      if (!checkMenu || !needsWebGL(spare.device.adapterInfo)) return { gpu: spare };
      spare.dispose();
      return { menuOnly: true };
    }
    let menuOnly = false;
    const acceptAdapter = adapter => {
      menuOnly = needsWebGL(adapter);
      return !menuOnly;
    };
    const gpu = await startGPU(checkMenu ? acceptAdapter : null);
    if (!gpu && !menuOnly && wantGPU()) console.warn('webgpu: not available here, drawn with WebGL');
    return { gpu, menuOnly };
  }

  constructor(container, gpu = null, gl = null, menuOnly = false) {
    this.menuOnly = menuOnly;
    lighting.fogRange.value.set(0, 0);
    lighting.fowSide.value = 0;
    this.gpu = gpu;
    this.renderer = gpu || gl || new THREE.WebGLRenderer(glOptions());
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    this.renderer.setPixelRatio(pixelRatio());
    this.dom = this.renderer.domElement;
    gammaOn(this.dom);
    container.appendChild(this.dom);
    this.overlay = document.createElement('canvas');
    this.overlay.className = 'overlay';
    container.appendChild(this.overlay);
    this.ctx = this.overlay.getContext('2d');
    this.scene = new THREE.Scene();
    this.bgScene = new THREE.Scene();
    this.backdrops = 0;
    this.farShips = !NO_FAR;
    this.backdropBalls = []; // the spheres the backdrops reach to (main.js placeScenery)
    this.camera = new THREE.PerspectiveCamera(42, 1, 20, 90000);
    this.scriptedCamera = false;
    this.rig = new CameraRig(this.camera);
    this.sprites = new SpriteBatch(8000, glowTex());
    this.bolts = new BoltBatch(4000, boltTex());
    this.pills = new LaserBatch(4000, false);
    this.kites = new LaserBatch(4000, true);
    this.shotModels = new ShotModels(this.scene);
    this.shotStyles = new ShotStyles();
    this.shotFx = [];
    // the look a mode gives a battle up close (flighteffects.js); null in every other battle
    this.flightEffects = null;
    // the battle in the distance of a mode's own (distantview.js)
    this.distantBattle = null;
    // the ground of a battle over land (groundview.js); null in every other battle
    this.groundView = null;
    // the ship a scene looks at: its engines glow as soon as it is out of hyperspace, before it has come to rest
    this.sceneShip = null;
    this.shotStamp = 0;
    // The pilot's own engine plumes on the hull camera: drawn with the own craft, after the world (draw), so its hull
    // hides only the part of them truly behind it.
    this.ownSprites = new SpriteBatch(64, glowTex());
    this.ownSprites.mesh.layers.set(COCKPIT_LAYER);
    this.ownSprites.mesh.visible = false;
    this.scene.add(this.sprites.mesh, this.bolts.mesh, this.pills.mesh, this.kites.mesh, this.ownSprites.mesh);
    this.fxParticles = new ParticleManager(this.scene);
    this.post = new PostFX(this.renderer);
    this.fxParticles.heatScene = this.post.heatScene;
    this.clones = [];
    this.wreckView = null;
    this.fog = null;
    this.idlers = [];
    this.sceneryBillboards = [];
    this.particles = [];
    this.texts = [];
    this.skydomes = [];
    this.rings = null;
    this.shadows = null;
    this.shadowsOn = false;
    this.width = 1;
    this.height = 1;
    this.resize();
    this.onResize = () => this.resize();
    addEventListener('resize', this.onResize);
  }

  dispose(keep = false) {
    removeEventListener('resize', this.onResize);
    this.groundView?.dispose();
    this.spaceSky?.dispose();
    this.fieldClouds?.dispose();
    this.fieldClouds = null;
    this.fieldRocks?.dispose();
    this.fieldRocks = null;
    this.groundView = null;
    this.fxParticles?.dispose();
    this.dropSfBackdrop();
    this.disposed = true;
    this.instances?.jobs?.stop();
    // (what is shared by all battles lets go of this one)
    beginHyperFx(null, 0);
    slipClouds(null);
    this.sfLandView = null;
    if (Object.hasOwn(this, 'updateShadows')) delete this.updateShadows;
    this.post.resize(1, 1);
    if (this.shadows) {
      this.shadows.target.depthTexture.dispose();
      this.shadows.target.dispose();
      this.shadows = null;
    }
    if (this.fog) {
      this.fog.texture.dispose();
      this.fog.material.dispose();
      this.fog.mesh.geometry.dispose();
      this.fog = null;
    }
    releaseCanvas(this.overlay);
    this.overlay = null;
    this.ctx = null;
    this.dom?.remove();
    if (keep && !this.menuOnly) {
      this.renderer.reverseDepth?.(false);
      this.gpu?.forget?.();
      return this.renderer;
    }
    if (this.gpu || this.renderer.isMirror) (this.gpu || this.renderer).dispose();
    else {
      releaseRenderer(this.renderer);
      this.renderer.dispose();
      this.renderer.forceContextLoss();
    }
    releaseCanvas(this.dom);
    this.dom = null;
    return null;
  }

  resize() {
    const w = this.dom.parentElement.clientWidth || innerWidth,
      h = this.dom.parentElement.clientHeight || innerHeight;
    this.width = w;
    this.height = h;
    this.renderer.setPixelRatio(pixelRatio());
    this.renderer.setSize(w, h, false);
    const pr = Math.min(devicePixelRatio, 2);
    this.overlay.width = w * pr;
    this.overlay.height = h * pr;
    this.ctx.setTransform(pr, 0, 0, pr, 0, 0);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    if (this.post) this.post.resize(w, h);
  }

  sunPoint(cam) {
    if (this.sunMesh === undefined) {
      this.sunMesh = null;
      // (a sky that draws its own sun hides the model's, and has it where the light comes from: sflandsky.js)
      const hidden = grp => {
        let any = false,
          seen = false;
        grp.traverse(o => o.isMesh && ((any = true), (seen ||= o.visible)));
        return any && !seen;
      };
      for (const s of this.skydomes) for (const [name, grp] of s.meshByName) if (/^SUN/.test(name) && !hidden(grp)) this.sunMesh = grp;
    }
    if (this.sunMesh && this.spaceSky?.state !== 'done') return this.sunMesh.getWorldPosition(_sun);
    return _sun.copy(lighting.sunDir.value).multiplyScalar(60000).add(cam.position);
  }

  sunBlocked(world, cam) {
    if (!world) return false;
    if (world.sfLand?.weather) return true; // (a Ground Base raid under storm cloud)
    if (world.starfighterMode) return this.sunHidden || 0; // (how much of it: sfsun.js)
    if (this.cockpit?.covers(_sun.x, _sun.y, _sun.z)) return true;
    const o = cam.position,
      d = _sunDir.copy(_sun).sub(o).normalize();
    for (const u of world.units) {
      if (u.dead || u.isFighter || !u.obj.visible) continue;
      const px = u.x - o.x,
        py = u.y - o.y,
        pz = u.z - o.z,
        t = px * d.x + py * d.y + pz * d.z;
      if (t <= 0) continue;
      const r = u.visualRadius * 0.7;
      if (px * px + py * py + pz * pz - t * t < r * r) return true;
    }
    return !!this.groundView?.blocksSun(o, d);
  }

  // The plane a unit is cut at as it comes through a portal (portalview.js). The pilot's own craft are whole.
  portalPlane(u) {
    return u.world?.portals && this.flightEffects?.portals ? planeOf(u, this.flightEffects.isRiding(u)) : null;
  }

  darken(u) {
    if (u.darkHooked) return;
    u.darkHooked = true;
    const lit = () => !!this.flightEffects?.lights(u),
      plane = () => this.portalPlane(u);
    const dark = new THREE.Vector4(0, 0, 0, 0);
    u.obj.traverse(o => {
      const m = o.material;
      if (!o.isMesh || !m || !m.uniforms || !m.uniforms.tint) return;
      const before = o.onBeforeRender,
        after = o.onAfterRender;
      o.onBeforeRender = function (...a) {
        before.apply(this, a);
        if (u.hyper && !lit()) {
          dark.w = Math.max(0, Math.min(1, u.hyper.dark ?? 1));
          this.material.uniforms.tint.value = plane() || dark;
          this.material.uniformsNeedUpdate = true;
        }
      };
      o.onAfterRender = function (...a) {
        after.apply(this, a);
        if (u.hyper) {
          this.material.uniforms.tint.value = NO_TINT;
          this.material.uniformsNeedUpdate = true;
        }
      };
    });
  }

  // The tint of its own a unit is drawn with, and the hooks that give it to the parts that are not drawn with others' (sfcraftshade.js
  // too).
  hazeOf(u) {
    let h = u.haze;
    if (!h) {
      const c = db.constants.list('Nebula_Effect_Color').map(Number);
      h = u.haze = {
        v: 0,
        vel: 0,
        color: new THREE.Vector4(1, 1, 1, 0),
        to: [0, 1, 2, 3].map(i => Math.max(0, Math.min(1, (c[i] ?? (i < 3 ? 255 : 64)) / 255))),
        inside: false
      };
    }
    return h;
  }
  hookHaze(root, h) {
    root.traverse(o => {
      const m = o.material;
      if (!o.isMesh || !m || !m.uniforms || !m.uniforms.tint || o.userData.hazed) return;
      o.userData.hazed = true;
      const before = o.onBeforeRender,
        after = o.onAfterRender;
      o.onBeforeRender = function (...a) {
        before.apply(this, a);
        if (h.color.w !== 0) {
          this.material.uniforms.tint.value = h.color;
          this.material.uniformsNeedUpdate = true;
        }
      };
      o.onAfterRender = function (...a) {
        after.apply(this, a);
        if (h.color.w !== 0) {
          this.material.uniforms.tint.value = NO_TINT;
          this.material.uniformsNeedUpdate = true;
        }
      };
    });
  }

  // Inside a <Solid_Cloud> the cloud itself is what hides a craft. See-through as well, it would be lost to its pilot.
  updateHaze(u, dt, modelOpacity = 1, inside = !!u.inNebula && !this.fieldClouds?.isOver(u)) {
    const h = this.hazeOf(u);
    if ((inside && !h.inside) || (modelOpacity < 1 && !u.fogFading)) this.hookHaze(u.obj, h);
    u.fogFading = modelOpacity < 1;
    h.inside = inside;
    const target = inside ? 1 : 0,
      omega = 2 / 0.5,
      x = omega * dt;
    const k = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x),
      d = h.v - target,
      tmp = (h.vel + omega * d) * dt;
    h.vel = (h.vel - omega * tmp) * k;
    h.v = target + (d + tmp) * k;
    if (!inside && h.v < 0.004) {
      h.v = 0;
      h.vel = 0;
    }
    const to = h.to,
      v = h.v;
    if (v <= 0 && !u.fogFading) {
      h.color.set(1, 1, 1, 0);
      this.unfade(u);
      return;
    }
    const opacity = (1 + (to[3] - 1) * v) * modelOpacity;
    h.color.set(1 + (to[0] - 1) * v, 1 + (to[1] - 1) * v, 1 + (to[2] - 1) * v, opacity - 2);
    if (opacity < 0.999) this.fade(u);
    else this.unfade(u);
  }

  fadeTwin(o, m) {
    const twins = (this.fadeTwins ||= new WeakMap());
    let t = twins.get(m);
    if (t) return t;
    const c = m.clone();
    c.uniforms = { ...m.uniforms };
    c.userData = m.userData;
    c.transparent = true;
    c.blending = THREE.NormalBlending;
    c.depthWrite = true;
    t = { c, ready: false };
    twins.set(m, t);
    const r = this.renderer,
      done = () => (t.ready = true);
    if (r && r.compileAsync) r.compileAsync(new THREE.Mesh(o.geometry, c), this.camera, this.scene).then(done, done);
    else done();
    return t;
  }

  fade(u) {
    if (u.fadeDone) return;
    const list = (u.fadeMats ||= []);
    let all = true;
    u.obj.traverse(o => {
      const m = o.material;
      if (!o.isMesh || !m || !m.uniforms || !m.uniforms.tint || m.transparent || this.instances?.taken.has(o)) return;
      const t = this.fadeTwin(o, m);
      if (!t.ready) {
        all = false;
        return;
      }
      list.push([o, m, t.c]);
      o.material = t.c;
    });
    u.fadeDone = all;
  }

  unfade(u) {
    if (!u.fadeMats) return;
    for (const [o, m, c] of u.fadeMats) if (o.material === c) o.material = m;
    u.fadeMats = null;
    u.fadeDone = false;
  }

  coverShadowedUnits(world, light, cx, cy, cap) {
    const view = this.camera;
    _frustum.setFromProjectionMatrix(_pm.multiplyMatrices(view.projectionMatrix, view.matrixWorldInverse));
    _shadowCentre.set(cx, cy, 0).applyMatrix4(light.matrixWorldInverse);
    let left = light.left,
      right = light.right,
      bottom = light.bottom,
      top = light.top;
    const near = (this.shadowRig || this.rig).dist * 1.5;
    for (const u of world.units) {
      if (u.dead || !u.obj.visible || u.isFighter) continue;
      const reach = near + (u.visualRadius || 0);
      if ((u.x - cx) ** 2 + (u.y - cy) ** 2 > reach * reach) continue;
      _sphere.center.set(u.x, u.y, u.z || 0);
      _sphere.radius = u.visualRadius || 0;
      if (!_frustum.intersectsSphere(_sphere)) continue;
      _shadowPoint.copy(_sphere.center).applyMatrix4(light.matrixWorldInverse);
      left = Math.min(left, _shadowPoint.x - _sphere.radius);
      right = Math.max(right, _shadowPoint.x + _sphere.radius);
      bottom = Math.min(bottom, _shadowPoint.y - _sphere.radius);
      top = Math.max(top, _shadowPoint.y + _sphere.radius);
    }
    left = Math.max(left, _shadowCentre.x - cap);
    right = Math.min(right, _shadowCentre.x + cap);
    bottom = Math.max(bottom, _shadowCentre.y - cap);
    top = Math.min(top, _shadowCentre.y + cap);
    if (left === light.left && right === light.right && bottom === light.bottom && top === light.top) return;
    light.left = left;
    light.right = right;
    light.bottom = bottom;
    light.top = top;
    light.updateProjectionMatrix();
  }

  // A ship off screen still has to be posed and drawn into the shadow map when its shadow can land
  // inside the shadow camera's square; ships farther away cast nothing that can be seen.
  // Squadron fighters cast no shadow: they are small, many and move every step.
  // Over land each of them casts one on the ground close by.
  castsShadowInView(unit) {
    if (!unit.casters || !this.shadowsOn) return false;
    if (this.groundView) return this.groundView.shadows.reachesUnit(unit);
    if (unit.squad || (unit.hyper && slipOf(unit))) return false;
    const f = this.flyShadow;
    if (f) {
      // (in flight: its distance from the shadow's middle across the sunlight, as the shadow camera sees it)
      const dir = lighting.sunDir.value,
        vx = unit.x - f.x,
        vy = unit.y - f.y,
        vz = (unit.z || 0) - f.z,
        along = vx * dir.x + vy * dir.y + vz * dir.z,
        reach = f.half * SHADOW_CASTER_REACH + (unit.visualRadius || 0);
      return vx * vx + vy * vy + vz * vz - along * along <= reach * reach;
    }
    const rig = this.shadowRig || this.rig,
      reach = shadowHalfExtent(rig.dist) * SHADOW_CASTER_REACH + (unit.visualRadius || 0);
    return (unit.x - rig.x) ** 2 + (unit.y - rig.y) ** 2 <= reach * reach && !(unit.hyper && portalOf(unit));
  }

  // Points the camera of the shadow map at what the battle's camera looks at.
  aimShadows(world, cam) {
    const rig = this.shadowRig || this.rig,
      half = shadowHalfExtent(rig.dist),
      far = half * 4,
      dir = lighting.sunDir.value;
    cam.left = cam.bottom = -half;
    cam.right = cam.top = half;
    cam.near = Math.max(1, far - half * 1.5);
    cam.far = far + half * 1.5;
    cam.position.set(rig.x + dir.x * far, rig.y + dir.y * far, dir.z * far);
    cam.up.set(0, 0, 1);
    cam.lookAt(rig.x, rig.y, 0);
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    fitShadowToView(this.camera, cam, rig.x, rig.y, 0, half);
    if (world) this.coverShadowedUnits(world, cam, rig.x, rig.y, half);
  }

  // The same in the Starfighter modes, where the shadows follow the view in all three dimensions: out ahead of the eye, and
  // deep enough for ships stacked high and low and a planet far below (flyShadow, also read by castsShadowInView).
  aimFlyShadows(sh) {
    const cam = sh.camera,
      half = shadowHalfExtent(FLY_SHADOW_VIEW),
      far = half * 4 + FLY_SHADOW_DEPTH / 2,
      dir = lighting.sunDir.value,
      view = this.camera;
    view.updateMatrixWorld();
    _flyAhead.set(0, 0, -1).transformDirection(view.matrixWorld);
    let cx = view.position.x + _flyAhead.x * half * 0.7,
      cy = view.position.y + _flyAhead.y * half * 0.7,
      cz = view.position.z + _flyAhead.z * half * 0.7;
    cam.left = cam.bottom = -half;
    cam.right = cam.top = half;
    cam.near = Math.max(1, far - half * 1.5 - FLY_SHADOW_DEPTH / 2);
    cam.far = far + half * 1.5 + FLY_SHADOW_DEPTH;
    cam.position.set(cx + dir.x * far, cy + dir.y * far, cz + dir.z * far);
    cam.up.set(0, 0, 1);
    cam.lookAt(cx, cy, cz);
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    // (the middle moves with the view every frame: it is kept to whole dots of the shadow map across the sun's view, so a
    // ship's shadow is drawn the same each frame rather than shimmering round its place)
    const e = cam.matrixWorld.elements,
      dot = (2 * half) / sh.size,
      a = cx * e[0] + cy * e[1] + cz * e[2],
      b = cx * e[4] + cy * e[5] + cz * e[6],
      da = Math.round(a / dot) * dot - a,
      db = Math.round(b / dot) * dot - b;
    cx += e[0] * da + e[4] * db;
    cy += e[1] * da + e[5] * db;
    cz += e[2] * da + e[6] * db;
    this.flyShadow = { x: cx, y: cy, z: cz, half };
    cam.position.set(cx + dir.x * far, cy + dir.y * far, cz + dir.z * far);
    cam.lookAt(cx, cy, cz);
    cam.updateMatrixWorld();
  }

  updateShadows(world, r = this.renderer) {
    // what the shadows are cast around: the battle's view, or what the camera of photo mode looks at
    this.shadowRig = photoMode.isOn ? photoMode.shadowView() : null;
    if (!this.shadowsOn) {
      lighting.shadowOn.value = 0;
      return;
    }
    let sh = this.shadows;
    if (sh && sh.size !== shadowSize()) {
      sh.target.depthTexture.dispose();
      sh.target.dispose();
      for (const o of sh.scene.children.slice()) sh.scene.remove(o);
      sh.batches.clear();
      sh = this.shadows = null;
    }
    if (!sh) {
      const size = shadowSize();
      const target = new THREE.WebGLRenderTarget(size, size, { depthBuffer: true });
      target.depthOnly = true;
      target.depthTexture = new THREE.DepthTexture(size, size);
      target.depthTexture.type = THREE.UnsignedIntType;
      target.depthTexture.compareFunction = THREE.LessEqualCompare;
      target.depthTexture.magFilter = target.depthTexture.minFilter = THREE.LinearFilter;
      target.texture.minFilter = target.texture.magFilter = THREE.NearestFilter;
      const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 2);
      const scene = new THREE.Scene();
      scene.matrixWorldAutoUpdate = false;
      sh = this.shadows = {
        size,
        target,
        camera,
        scene,
        batches: new Map(),
        stamp: 0,
        depth: new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide }),
        bias: new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
      };
      lighting.shadowMap.value = target.depthTexture;
      lighting.shadowTexel.value = 1 / size;
    }
    lighting.shadowOn.value = 1;
    const cam = sh.camera;
    this.flyShadow = null;
    if (world?.starfighterMode) this.aimFlyShadows(sh);
    else if (this.groundView) this.groundView.shadows.aim(sh, this.camera);
    else this.aimShadows(world, cam);
    const fly = this.flyShadow;
    lighting.shadowMatrix.value.copy(sh.bias).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
    const batches = sh.batches,
      // (the stamp the instance pass, just after this one, gives this frame: Instances.collect)
      next = (this.instances?.stamp ?? 0) + 1;
    for (const b of batches.values()) b.n = 0;
    if (world)
      for (const u of world.units) {
        if (u.dead || !u.casters || !u.obj.visible || !this.castsShadowInView(u)) continue;
        // A moving ship's parts are placed for this frame here, as the instance pass would only after this one: a
        // shadow a frame behind its ship moved about with the frame times. (That pass then leaves them be: instFresh.)
        if (!(u.instStatic && u.obj.parent === this.scene) && u.instFresh !== next) {
          u.obj.updateWorldMatrix(u.obj.parent !== this.scene, true);
          u.instFresh = next;
        }
        for (const m of u.casters) {
          // (in flight, with no more triangles than half a dot of the shadow map can show)
          const ball = m.geometry.boundingSphere,
            shape = fly && this.farShips && ball ? farGeometry(m.geometry, (ball.radius * 2 * u.obj.scale.x) / (fly.half / sh.size)) : m.geometry;
          let b = batches.get(shape);
          if (!b) batches.set(shape, (b = { n: 0, im: null }));
          if (!b.im || b.n === b.im.instanceMatrix.count) {
            const cap = b.im ? b.im.instanceMatrix.count * 2 : 8,
              im = new THREE.InstancedMesh(shape, sh.depth, cap);
            im.frustumCulled = false;
            im.matrixAutoUpdate = false;
            im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
            if (b.im) {
              im.instanceMatrix.array.set(b.im.instanceMatrix.array);
              sh.scene.remove(b.im);
              b.im.dispose();
            }
            sh.scene.add(im);
            b.im = im;
          }
          // A static unit's parts are placed from its matrix for this frame: the parts' own world matrices are only
          // brought up to date by the camera pass, which runs after this one, so shadows trailed a frame behind.
          const e = m.userData.instEntry;
          if (e && u.instStatic && u.obj.parent === this.scene) mulInto(b.im.instanceMatrix.array, b.n++ * 16, u.obj.matrix.elements, e.local.elements);
          else m.matrixWorld.toArray(b.im.instanceMatrix.array, b.n++ * 16);
        }
      }
    for (const [g, b] of batches) {
      if (!b.n) {
        if (b.im) {
          sh.scene.remove(b.im);
          b.im.dispose();
        }
        batches.delete(g);
        continue;
      }
      b.im.count = b.n;
      b.im.instanceMatrix.clearUpdateRanges();
      b.im.instanceMatrix.addUpdateRange(0, b.n * 16);
      b.im.instanceMatrix.needsUpdate = true;
    }
    r.setRenderTarget(sh.target);
    r.clear();
    r.render(sh.scene, cam);
    r.setRenderTarget(null);
  }

  setSelectionArt(faction) {
    if (!blobMaterials) return;
    const rings = new SelectionRings(this.scene, faction, false);
    this.rings = rings.ok ? rings : null;
  }

  updateSelection(selection, me) {
    const r = this.rings;
    if (!r) return;
    r.begin();
    for (const s of selection) {
      if (s.dead || s.isPad) continue;
      const own = s.player === me;
      if (s.isSquad)
        for (const f of s.fighters) {
          if (!f.dead && f.ringSize > 0) r.add(f.x, f.y, f.z + f.ringZ, f.ringSize, f.heading, own, f.type, f.player);
        }
      else if (s.ringSize > 0) r.add(s.x, s.y, s.z + s.ringZ, s.ringSize, s.heading, own, s.type, s.player);
      // A selected healer shows its Heal_Range_Blob_Material over the area it mends.
      const h = !s.isSquad && own ? s.heal : null;
      if (h && h.blob && h.range > 0) r.addBlob(h.blob, s.x, s.y, s.z + (s.ringZ || 0), h.range * 2);
    }
    r.end();
  }

  setEnvironment(env) {
    if (!env || this.groundView) return;
    for (const s of this.skydomes) this.bgScene.remove(s.root);
    this.spaceSky?.dispose();
    this.spaceSky = null;
    this.skydomes = [];
    this.skyFar = 0;
    this.sunMesh = undefined;
    setPlanetEnvironment(env);
    this.post.setBloom(env.bloom);
    const [sun, f1, f2] = env.lights;
    const n = v => new THREE.Vector3(...v).normalize();
    lighting.sunDir.value.copy(n(sun.nativeDir || sun.dir));
    lighting.sunColor.value.setRGB(...sun.color.map(c => c * 2));
    lighting.sunSpecular.value.setRGB(...(sun.specular || [1, 1, 1]).map(c => c * 2 * (sun.intensity ?? 0.5)));
    lighting.fillDir.value.copy(n(f1.nativeDir || f1.dir));
    lighting.fillColor.value.setRGB(...f1.color.map(c => c * 2));
    lighting.fillDir2.value.copy(n(f2.nativeDir || f2.dir));
    lighting.fillColor2.value.setRGB(...f2.color.map(c => c * 2));
    lighting.fillWrap.value = 1;
    lighting.ambient.value.setRGB(...env.ambient.map(c => c * 2));
    lighting.mapLights.value = null;
    lighting.shadowTint.value.setRGB(...(env.shadow || [0.5, 0.5, 0.5]));
    for (const t of env.skydomes) {
      const data = getModelData(t.str('Space_Model_Name'));
      if (!data) continue;
      const inst = buildModel(data);
      inst.model = t.str('Space_Model_Name');
      inst.root.scale.setScalar(t.num('Scale_Factor', 1));
      const [ax, az] = env.skyAngles?.[t.name.toUpperCase()] || [0, 0];
      inst.root.quaternion.setFromEuler(new THREE.Euler((ax * Math.PI) / 180, 0, (az * Math.PI) / 180, 'ZYX')).multiply(SKY_TURN);
      inst.root.traverse(o => {
        if (!o.isMesh) return;
        const src = o.material;
        o.material = src.clone();
        // (cloning copies the textures; the copy draws the loaded ones)
        for (const [name, uniform] of Object.entries(src.uniforms)) if (uniform.value?.isTexture) o.material.uniforms[name].value = uniform.value;
        if (src.uniforms.time) o.material.uniforms.time = src.uniforms.time;
        if (env.skyTone?.sky === t) toneSky(o.material, env.skyTone);
        o.material.depthTest = false;
        o.material.depthWrite = false;
        o.frustumCulled = false;
        if (env.skyBrightness?.sky === t) dimSky(o.material, env.skyBrightness.brightness);
      });
      inst.root.updateMatrixWorld(true);
      inst.root.traverse(o => {
        if (!o.isMesh || !o.geometry) return;
        if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
        const b = o.geometry.boundingSphere;
        const at = b.center.clone().applyMatrix4(o.matrixWorld).length();
        this.skyFar = Math.max(this.skyFar, (at + b.radius * o.matrixWorld.getMaxScaleOnAxis()) * 1.05);
      });
      this.bgScene.add(inst.root);
      this.skydomes.push(inst);
    }
    this.spaceSky = this.makeSky?.(this.bgScene, this.skydomes) || null;
  }

  spawnParticle(x, y, z, vx, vy, vz, size, grow, life, r, g, b, a = 1) {
    if (this.particles.length > 5000) return;
    this.particles.push({ x, y, z, vx, vy, vz, size, grow, life, age: 0, r, g, b, a });
  }

  updateFog(world, dt) {
    if (!world.fog || !world.viewer || world.reveal || (this.chase?.on && isFlightView(this.chase.mode))) {
      if (this.fog) this.fog.mesh.visible = false;
      return;
    }
    let f = this.fog;
    if (!f) {
      const c = db.constants;
      const cell = Math.max(25, c.num('DesiredSpaceFOWCellSize', 100));
      const w = world.max.x - world.min.x,
        h = world.max.y - world.min.y;
      const nx = Math.max(8, Math.round(w / cell)),
        ny = Math.max(8, Math.round(h / cell));
      const state = new Float32Array(nx * ny).fill(1);
      const bytes = new Uint8Array(nx * ny);
      const texture = new THREE.DataTexture(bytes, nx, ny, THREE.RedFormat);
      texture.magFilter = texture.minFilter = THREE.LinearFilter;
      texture.wrapS = texture.wrapT = THREE.ClampToEdgeWrapping;
      texture.colorSpace = THREE.NoColorSpace;
      const rgb = (k, d) => {
        const v = c.str(k).split(',').map(parseFloat);
        return v.length >= 3 && v.every(Number.isFinite) ? new THREE.Color(v[0] / 255, v[1] / 255, v[2] / 255) : new THREE.Color(...d);
      };
      const alpha = (k, d) => {
        const v = c.str(k).split(',').map(parseFloat);
        return v.length >= 4 && Number.isFinite(v[3]) ? v[3] / 255 : d;
      };
      const material = new THREE.ShaderMaterial({
        transparent: false,
        depthWrite: false,
        depthTest: false,
        side: THREE.DoubleSide,
        blending: THREE.CustomBlending,
        blendSrc: THREE.SrcAlphaFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
        uniforms: {
          state: { value: texture },
          grid: { value: whiteTexture() },
          gridRed: { value: whiteTexture() },
          cells: { value: new THREE.Vector2(nx, ny) },
          tint: { value: rgb('SpaceFOWColor', [1, 1, 1]) },
          tintRed: { value: rgb('SpaceReinforceFOWColor', [1, 0, 0]) },
          tintRedAlpha: { value: alpha('SpaceReinforceFOWColor', 254 / 255) },
          haveGrid: { value: 0 },
          placing: { value: 0 }
        },
        vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `
          uniform sampler2D state, grid, gridRed;
          uniform vec2 cells; uniform vec3 tint, tintRed; uniform float tintRedAlpha, haveGrid, placing;
          varying vec2 vUv;
          void main() {
            vec2 m = vUv * 3.0 - 1.0;
            float inside = step(0.0, m.x) * step(m.x, 1.0) * step(0.0, m.y) * step(m.y, 1.0);
            float fog = mix(1.0, texture2D(state, clamp(m, 0.0, 1.0)).r, inside);
            vec2 t = m * cells;
            vec4 g = texture2D(grid, t), r = texture2D(gridRed, t);
            float cellMask = smoothstep(0.1, 0.34, max(g.r, max(g.g, g.b)));
            vec3 blue = mix(vec3(0.0), vec3(0.78, 0.8, 0.84) * tint, cellMask);
            float blueA = mix(0.32, 0.09, cellMask);
            // Placing reinforcements: as in the original game a cell takes SpaceReinforceFOWColor and only the grid
            // texture's alpha shapes it (its colour is not used), so the lines stay clear between tinted triangles.
            vec3 red = tintRed;
            float redA = tintRedAlpha * r.a;
            vec3 col = mix(blue, red, placing);
            float a = mix(blueA, redA, placing);
            col = mix(vec3(0.008, 0.02, 0.04), col, haveGrid);
            a = mix(0.72, a, haveGrid);
            gl_FragColor = vec4(col, a * fog);
          }`
      });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w * 3, h * 3), material);
      mesh.position.set((world.min.x + world.max.x) / 2, (world.min.y + world.max.y) / 2, c.num('SpaceFOWHeight', -80));
      mesh.renderOrder = -100;
      this.scene.add(mesh);
      f = this.fog = {
        texture,
        mesh,
        material,
        state,
        bytes,
        nx,
        ny,
        cell,
        timer: 0,
        uploaded: false,
        eyeDedup: new Map(),
        eyeX: [],
        eyeY: [],
        eyeR: [],
        regrow: Math.max(0.1, c.num('SpaceFOWRegrowTime', 6))
      };
      fetchBinary('Data/Art/Textures/W_SPACE_FOW_GRID.DDS').then(buf => {
        if (!buf) return;
        material.uniforms.grid.value = loadTexture('W_SPACE_FOW_GRID.DDS');
        material.uniforms.gridRed.value = loadTexture('W_SPACE_REINFORCE_FOW_GRID.DDS');
        material.uniforms.haveGrid.value = 1;
      });
    }
    // The grid is a HUD visual: cinematic camera and H (hide HUD) hide it while fog keeps updating.
    const cl = document.body.classList;
    f.mesh.visible = !this.planetaryFlight && !this.cameraOverride && !cl.contains('cinematic') && !cl.contains('hud-hidden');
    const placing = !!this.fogPlacing;
    f.material.uniforms.placing.value = placing ? 1 : 0;
    if (placing !== f.placing) (f.placing = placing), (f.timer = 0);
    if ((f.timer -= dt) > 0) return;
    const step = 0.1 - f.timer;
    f.timer = 0.1;
    const { state, nx, ny } = f;
    const grow = step / f.regrow;
    for (let i = 0; i < state.length; i++) if (state[i] < 1) state[i] = Math.min(1, state[i] + grow);
    const sx = nx / (world.max.x - world.min.x),
      sy = ny / (world.max.y - world.min.y);
    const team = world.viewer.team;
    const clear = (x, y, r) => {
      if (!Number.isFinite(r)) {
        if (r > 0) state.fill(0);
        return;
      }
      const cx = (x - world.min.x) * sx,
        cy = (y - world.min.y) * sy,
        cr = r * sx;
      const x0 = Math.max(0, Math.floor(cx - cr - 1)),
        x1 = Math.min(nx - 1, Math.ceil(cx + cr + 1));
      const y0 = Math.max(0, Math.floor(cy - cr - 1)),
        y1 = Math.min(ny - 1, Math.ceil(cy + cr + 1));
      if (x0 > x1 || y0 > y1) return;
      const out2 = (cr + 1) * (cr + 1),
        in2 = cr > 1 ? (cr - 1) * (cr - 1) : -1;
      for (let j = y0; j <= y1; j++) {
        const dy = j + 0.5 - cy,
          dy2 = dy * dy,
          remOut = out2 - dy2;
        if (remOut <= 0) continue;
        const hwOut = Math.sqrt(remOut);
        let ox0 = Math.max(x0, Math.floor(cx - 0.5 - hwOut)),
          ox1 = Math.min(x1, Math.ceil(cx - 0.5 + hwOut));
        while (ox0 <= ox1 && (ox0 + 0.5 - cx) ** 2 + dy2 >= out2) ox0++;
        while (ox1 >= ox0 && (ox1 + 0.5 - cx) ** 2 + dy2 >= out2) ox1--;
        if (ox0 > ox1) continue;
        const row = j * nx;
        const remIn = in2 - dy2;
        if (remIn >= 0) {
          const hwIn = Math.sqrt(remIn);
          let ix0 = Math.max(ox0, Math.ceil(cx - 0.5 - hwIn)),
            ix1 = Math.min(ox1, Math.floor(cx - 0.5 + hwIn));
          while (ix0 <= ix1 && (ix0 + 0.5 - cx) ** 2 + dy2 > in2) ix0++;
          while (ix1 >= ix0 && (ix1 + 0.5 - cx) ** 2 + dy2 > in2) ix1--;
          if (ix0 <= ix1) {
            for (let i = ix0; i <= ix1; i++) state[row + i] = 0;
            for (let i = ox0; i < ix0; i++) {
              const dx = i + 0.5 - cx,
                d = Math.sqrt(dx * dx + dy2) - cr;
              if (d >= 1) continue;
              const v = d <= -1 ? 0 : (d + 1) * 0.5,
                k = row + i;
              if (v < state[k]) state[k] = v;
            }
            for (let i = ix1 + 1; i <= ox1; i++) {
              const dx = i + 0.5 - cx,
                d = Math.sqrt(dx * dx + dy2) - cr;
              if (d >= 1) continue;
              const v = d <= -1 ? 0 : (d + 1) * 0.5,
                k = row + i;
              if (v < state[k]) state[k] = v;
            }
            continue;
          }
        }
        for (let i = ox0; i <= ox1; i++) {
          const dx = i + 0.5 - cx,
            d = Math.sqrt(dx * dx + dy2) - cr;
          if (d >= 1) continue;
          const v = d <= -1 ? 0 : (d + 1) * 0.5,
            k = row + i;
          if (v < state[k]) state[k] = v;
        }
      }
    };
    const dedup = f.eyeDedup,
      ex = f.eyeX,
      ey = f.eyeY,
      er = f.eyeR,
      stride = nx * 2 + 1;
    dedup.clear();
    let eyeCount = 0;
    const addEye = (x, y, r) => {
      if (!(r >= 0)) return;
      const bx = Math.round((x - world.min.x) * sx * 2),
        by = Math.round((y - world.min.y) * sy * 2);
      if (!(bx >= 0 && bx <= nx * 2 && by >= 0 && by <= ny * 2)) {
        clear(x, y, r);
        return;
      }
      const key = by * stride + bx,
        idx = dedup.get(key);
      if (idx === undefined) {
        dedup.set(key, eyeCount);
        ex[eyeCount] = x;
        ey[eyeCount] = y;
        er[eyeCount] = r;
        eyeCount++;
      } else if (r > er[idx]) {
        ex[idx] = x;
        ey[idx] = y;
        er[idx] = r;
      }
    };
    for (const u of world.units) if (!u.dead && u.player.team === team) addEye(u.x, u.y, u.revealRange);
    for (const r of world.reveals) if (revealApplies(r, world.viewer.id, team.id)) addEye(r.x, r.y, r.r);
    for (let i = 0; i < eyeCount; i++) clear(ex[i], ey[i], er[i]);
    const bytes = f.bytes;
    let barred = null;
    if (placing) {
      barred = f.barred && f.barred.length === state.length ? f.barred.fill(0) : (f.barred = new Uint8Array(state.length));
      for (const u of world.units) {
        if (u.dead || u.player.team === team) continue;
        const r = u.type.num('Reinforcement_Prevention_Radius', 0);
        if (!(r > 0)) continue;
        const cx = (u.x - world.min.x) * sx,
          cy = (u.y - world.min.y) * sy,
          rx = r * sx,
          ry = r * sy;
        const y0 = Math.max(0, Math.floor(cy - ry)),
          y1 = Math.min(ny - 1, Math.ceil(cy + ry));
        for (let j = y0; j <= y1; j++) {
          const dy = (j + 0.5 - cy) / ry,
            w = 1 - dy * dy;
          if (w <= 0) continue;
          const hw = Math.sqrt(w) * rx,
            x0 = Math.max(0, Math.ceil(cx - hw - 0.5)),
            x1 = Math.min(nx - 1, Math.floor(cx + hw - 0.5));
          barred.fill(1, j * nx + x0, j * nx + x1 + 1);
        }
      }
    }
    let dirty = !f.uploaded;
    for (let k = 0; k < bytes.length; k++) {
      const v = barred && barred[k] && state[k] < 0.75 ? 255 : Math.round(state[k] * 255);
      if (bytes[k] !== v) {
        bytes[k] = v;
        dirty = true;
      }
    }
    if (dirty) {
      f.texture.needsUpdate = true;
      f.uploaded = true;
    }
  }

  addIdle(inst, modelFile) {
    const a = getALA(animName(modelFile, 'IDLE'));
    if (a) this.idlers.push(new AnimState(inst, a, { loop: true, time: Math.random() * a.duration }));
  }

  // A starfighter of a Starfighter battle goes (sfcraftdeath.js), or with `hit` is only sent spinning or falling. True if so.
  craftDeath(u, vx, vy, vz, size, hit = false) {
    if (!this.sfFx?.on) return false;
    // (one that hits the ground ends there: to spin off from it, it would leap back into the air)
    const land = hit && this.sfKick && this.sfLandView?.air?.land;
    if (land && (u.z || 0) - land.surfaceAt(u.x, u.y) < size * 0.8) {
      hit = false;
      (this.downed ||= new WeakSet()).add(u);
      u.world?.audio?.play(u.type.str('Death_SFXEvent_Start_Die') || 'Unit_X_Wing_Death_SFX', u.x, u.y, undefined, u.z);
    }
    this.craftBurst(this.craftRemains(u), u.x, u.y, u.z || 0, vx, vy, vz, size, hit);
    return true;
  }

  // What is left to show of craft `u`: its kind, what makes its model, where it is, and the torpedoes it still has.
  craftRemains(u) {
    const file = u.type.str('Space_Model_Name'),
      data = file && u.obj?.visible && getModelData(file),
      side = u.player?.id >= 0 ? u.player : null,
      bomber = deathBomber(u.type),
      color = side && unitTeamColor(u.world.colorize !== false, u.type, side.factionName, side.color);
    let holder = null;
    if (data) {
      u.syncObj();
      const scale = u.scale;
      holder = () => {
        const inst = buildModel(data, { teamColor: color }),
          h = new THREE.Group();
        for (const [name, mesh] of inst.meshByName) if (/BLAST|SHADOW|COLLISION|^SHIELD/i.test(name)) mesh.visible = false;
        h.scale.setScalar(scale);
        h.add(inst.root);
        return h;
      };
      const lit = this.litAs(u);
      holder.at = { position: u.obj.position.clone(), quaternion: u.obj.quaternion.clone(), light: lit && (g => this.hookHaze(g, lit)) };
    }
    return { kind: deathKind(u.type.name, file), pieces: holder && { key: file + '|' + color + '|' + u.scale, holder }, load: bomber ? (u.fstate?.torpAmmo ?? 4) : 0 };
  }

  craftBurst(remains, x, y, z, vx, vy, vz, size, hit = false) {
    this.blastLight(x, y, z, size);
    const land = this.sfKick && this.sfLandView?.air?.land,
      low = !hit && land && z - land.surfaceAt(x, y) < size * 0.8;
    // (what stands on the ground there is thrown up with it)
    this.sfKick?.shield?.(x, y, z, 25, size * 1.6);
    if (low) {
      this.sfKick.burst(x, y, size * 1.6, 1.3);
      this.sfKick.burn?.(x, y, size * 1.6);
    }
    const wet = low && this.sfKick.at(x, y).kind === 'water';
    // (white water runs out from there on all sides)
    if (wet) for (let i = 0; i < 9; i++) this.sfKick.foam(x + Math.cos(i * 0.7) * size * 0.4, y + Math.sin(i * 0.7) * size * 0.4, size * (0.35 + 0.3 * Math.random()), 1, Math.cos(i * 0.7) * size * 0.55, Math.sin(i * 0.7) * size * 0.55);
    this.sfFx.deaths.kick = this.sfKick;
    this.sfFx.deaths.start(x, y, z, [vx, vy, vz], size, { ...remains, hit, ground: low ? { wet } : null, eye: this.camera.position });
  }

  deathClone(u, name, spin = false, vx = 0, vy = 0, vz = 0, boom = '', size = 0) {
    if (this.downed?.has(u)) return;
    const type = (name && db.type(name)) || u.type,
      file = type.str('Space_Model_Name'),
      data = file && getModelData(file),
      anim = file && getALA(animName(file, 'DIE')),
      end = type.list('Death_Explosions_End')[0] || '',
      speed = Math.hypot(vx, vy, vz),
      T = type.num('Spin_Away_On_Death_Time', 0),
      rolled = spin,
      // (a craft in a Starfighter mode has a death of its own: sfcraftdeath.js)
      remains = spin && u.isFighter && u.world?.starfighterMode && this.sfFx?.on ? this.craftRemains(u) : null;
    spin = spin && speed > 0 && T > 0;
    const per = type.num('Death_Persistence_Duration', 0),
      limit = spin ? T : per < 0 ? Infinity : (anim ? anim.duration : 0) + per + (end ? 0 : type.num('Death_Fade_Time', 0));
    const kept = spin || ((!!anim || !type.bool('Remove_Upon_Death')) && limit > 0);
    const isBroken = !spin && u.isFighter && this.flightEffects?.craftGone(u, { x: vx, y: vy, z: vz }),
      blasts = u.isFighter ? this.flightEffects?.craftBlasts : null;
    if (isBroken || !kept || !data || !u.obj.visible || this.clones.length - (this.wreckView ? this.wreckView.drawn : 0) >= 24) {
      if (blasts) {
        if (spin) this.flightEffects.craftGone(u, { x: vx, y: vy, z: vz });
        return;
      }
      if (rolled && !(remains && this.craftDeath(u, vx, vy, vz, size))) this.explosion(u.x, u.y, u.z, size, false, boom);
      if (end && u.obj.visible) this.explosion(u.x, u.y, u.z, size, false, this.particleOf(end));
      return;
    }
    const side = u.player?.id >= 0 ? u.player : null,
      inst = buildModel(data, { teamColor: side && (u.world?.starfighterMode ? unitTeamColor(u.world.colorize !== false, u.type, side.factionName, side.color) : side.color) });
    const holder = new THREE.Group();
    u.syncObj();
    holder.position.copy(u.obj.position);
    holder.quaternion.copy(u.obj.quaternion);
    // (in the Starfighter modes a fleet ship is drawn at its own scale: sfshipscale.js)
    holder.scale.setScalar(
      type === u.type
        ? u.scale
        : u.world?.trueSizes?.scaleOf(type) || type.num('Scale_Factor', u.scale) * (u.type ? u.scale / (u.type.num('Scale_Factor', 1) || 1) : 1)
    );
    holder.add(inst.root);
    for (const [name, mesh] of inst.meshByName) if (/BLAST/.test(name)) mesh.visible = true;
    if (u.hyper && slipOf(u)) cutSlipRemains(u, holder);
    else if (u.hyper && portalOf(u)) cutRemains(u, holder);
    const lit = remains && this.litAs(u);
    if (lit) this.hookHaze(holder, lit);
    this.scene.add(holder);
    if (remains && spin) this.sfFx.deaths.follow(holder, size || u.visualRadius || 14, remains.kind, this.fireSeat(u));
    const proxies = inst.proxies.filter(p => !/engine/i.test(p.name)).map(p => ({ name: p.name, bone: p.bone, on: false }));
    const state = anim ? new AnimState(inst, anim, {}) : null;
    let path = null;
    if (spin) {
      const x0 = u.x,
        y0 = u.y,
        z0 = u.z,
        ex = x0 + vx * T,
        ey = y0 + vy * T,
        ez = z0 + vz * T,
        dx = ex - x0,
        dy = ey - y0,
        dz = ez - z0,
        mx = (x0 + ex) / 2,
        my = (y0 + ey) / 2,
        mz = (z0 + ez) / 2;
      let ax = (my + 1) * dz - (mz + 1) * dy,
        ay = (mz + 1) * dx - (mx + 1) * dz,
        az = (mx + 1) * dy - (my + 1) * dx;
      let bx = ay * dz - az * dy,
        by = az * dx - ax * dz,
        bz = ax * dy - ay * dx;
      const la = Math.hypot(ax, ay, az) || 1,
        lb = Math.hypot(bx, by, bz) || 1,
        L = Math.hypot(dx, dy, dz),
        th = Math.random() * Math.PI * 2,
        s = Math.sin(th),
        k = Math.cos(th),
        r = L * 0.3;
      ax /= la;
      ay /= la;
      az /= la;
      bx /= lb;
      by /= lb;
      bz /= lb;
      path = {
        p: [x0, y0, z0, mx, my, mz, ex + (s * bx + k * ax) * r, ey + (s * by + k * ay) * r, ez + Math.abs(s * bz + k * az) * r, ex, ey, ez],
        speed,
        done: 0,
        length: speed * T,
        heading: u.heading || 0,
        pitch: u.pitch || 0,
        roll: u.roll || 0,
        rate: type.num('Max_Rate_Of_Turn', 2.3) * 30 * (Math.PI / 180) * db.constants.num('Object_Max_Speed_Multiplier_Space', 1),
        boom,
        size,
        remains,
        way: { x: vx, y: vy, z: vz }
      };
      if (this.sfLandView && this.sfKick) startFall(this.sfLandView.air, path, holder.position, vx, vy, vz);
      u.wreck = { x: u.x, y: u.y, gone: false };
      // (over land it falls: groundfalls.js)
      path.fall = this.groundView?.falls?.begin(holder, path, path.way, size);
      blasts?.begin(u, path.way, holder.position, u.world?.ground, true);
      blasts?.follow(holder, u);
    }
    this.clones.push({
      unit: u,
      holder,
      inst,
      state,
      proxies,
      age: 0,
      limit: path?.fall ? (path.fall.most ?? path.fall.seconds) : limit,
      path,
      wreck: u.wreck || null,
      end: end ? this.particleOf(end) : '',
      size: size || 40
    });
    if (this.gloryCamera && type.str('Glory_Cinematics')) this.gloryCamera.begin(type, holder);
  }

  // Where craft `u` burns as it spins off: at one of its engines, in its model's frame (nose at -y).
  fireSeat(u) {
    const r = u.visualRadius || 14,
      E = enginePlaces(u, r, r).list,
      e = E[Math.floor(Math.random() * E.length)];
    return [e.y, -e.x - r * 0.15, e.z || 0];
  }

  particleOf(name) {
    const t = db.type(name);
    return t ? t.str('Space_Model_Name') || t.str('Land_Model_Name') : '';
  }

  spinStep(c, dt) {
    const P = c.path,
      p = P.p;
    if (P.fall) return P.fall.step(c.holder, dt); // (over a planet: sfair.js)
    P.done += P.speed * dt;
    if (P.done >= P.length) return false;
    const f = (P.done / P.length) * 3,
      i = Math.min(2, Math.floor(f)),
      t = f - i,
      at = (j, o) => p[Math.max(0, Math.min(3, j)) * 3 + o],
      cr = o => {
        const a = at(i - 1, o),
          b = at(i, o),
          c2 = at(i + 1, o),
          d = at(i + 2, o);
        return 0.5 * (2 * b + (c2 - a) * t + (2 * a - 5 * b + 4 * c2 - d) * t * t + (3 * b - a - 3 * c2 + d) * t * t * t);
      };
    const x = cr(0),
      y = cr(1),
      z = cr(2),
      h = c.holder.position,
      dx = x - h.x,
      dy = y - h.y,
      dz = z - h.z,
      step = P.rate * dt,
      turn = (want, cur) => {
        const e = Math.atan2(Math.sin(want - cur), Math.cos(want - cur));
        return cur + Math.max(-step, Math.min(step, e));
      };
    if (dx || dy) P.heading = turn(Math.atan2(dy, dx), P.heading);
    P.pitch = turn(Math.atan2(dz, Math.hypot(dx, dy)), P.pitch);
    P.roll += ((20 * Math.PI) / 180) * 30 * dt;
    h.set(x, y, z);
    _sq.setFromAxisAngle(_sZ, P.heading + Math.PI / 2);
    _sr.setFromAxisAngle(_sX, -P.pitch);
    _sq.multiply(_sr);
    _sr.setFromAxisAngle(_sY, P.roll);
    _sq.multiply(_sr);
    c.holder.quaternion.copy(_sq);
    return true;
  }

  makeGhost(models) {
    const group = new THREE.Group();
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      depthFunc: THREE.LessEqualDepth,
      uniforms: { tint: { value: new THREE.Color(0x55ff77) } },
      vertexShader:
        'varying vec3 vN, vP; void main() { vec4 wp = modelMatrix * vec4(position, 1.0); vP = wp.xyz; vN = mat3(modelMatrix) * normal; gl_Position = projectionMatrix * viewMatrix * wp; }',
      fragmentShader:
        'uniform vec3 tint; varying vec3 vN, vP; void main() { float f = abs(dot(normalize(vN), normalize(cameraPosition - vP))); gl_FragColor = vec4(tint * (0.55 + 0.75 * (1.0 - f)), 0.3 + 0.4 * (1.0 - f)); }'
    });
    const depth = new THREE.ShaderMaterial({
      colorWrite: false,
      vertexShader: mat.vertexShader,
      fragmentShader: 'void main() { gl_FragColor = vec4(0.0); }'
    });
    const dress = root => {
      const meshes = [];
      root.traverse(o => {
        if (o.isMesh) meshes.push(o);
      });
      for (const o of meshes) {
        if (o.material.transparent || (o.material.userData && o.material.userData.additive)) {
          o.visible = false;
          continue;
        }
        const d = new THREE.Mesh(o.geometry, depth);
        d.renderOrder = 6;
        o.parent.add(d);
        d.position.copy(o.position);
        d.quaternion.copy(o.quaternion);
        d.scale.copy(o.scale);
        o.material = mat;
        o.renderOrder = 7;
        o.onBeforeRender = () => {};
      }
    };
    let radius = 0;
    for (const m of models) {
      const data = getModelData(m.file);
      if (!data) continue;
      const inst = buildModel(data);
      radius = Math.max(radius, (inst.radius || 0) * m.scale + Math.hypot(m.x, m.y));
      for (const [name, mesh] of inst.meshByName) if (/BLAST|GIRDER/.test(name) || name === 'SHIELD') mesh.visible = false;
      for (const hp of m.hardpoints || []) {
        const part = getModelData(hp.model),
          bone = inst.bone(hp.bone);
        if (part && bone) bone.add(buildModel(part).root);
      }
      dress(inst.root);
      const holder = new THREE.Group();
      holder.add(inst.root);
      holder.position.set(m.x, m.y, m.z);
      holder.scale.setScalar(m.scale);
      group.add(holder);
    }
    this.scene.add(group);
    return {
      group,
      radius,
      set: (x, y, heading, ok) => {
        group.position.set(x, y, 0);
        group.rotation.z = heading + Math.PI / 2;
        mat.uniforms.tint.value.setHex(ok ? 0x55ff77 : 0xff5544);
      },
      remove: () => {
        this.scene.remove(group);
        mat.dispose();
        depth.dispose();
      }
    };
  }

  startShotFx(shot, look, size = shot.def._shotModel.scale) {
    const grown = shot.vfx || 1, // (a fleet ship's shots in a Starfighter mode: sfshipscale.js)
      scale = size * grown;
    const handles = [],
      leaving = atItsGun(shot);
    const craft = !shot.missile && shot.from?.isFighter && shot.from.world?.starfighterMode;
    // (a missile is many times as fast there as in the strategy game its smoke was made for: see particlesim.js)
    const smooth = !!(shot.missile && this.sfFx?.on);
    // (a Hero's Lucky Shot has a flare made for the RTS's view: beside a pilot it would fill the screen)
    const lucky = shot.from?.isFighter && shot.from.world?.starfighterMode && /LUCKY/i.test(shot.def.name),
      eye = lucky && this.camera.position;
    for (const proxy of look.proxies) {
      if (craft && SHIP_FLASH.test(proxy.name)) continue;
      if (!shot.from?.world?.starfighterMode) {
        // (the first puff of its smoke at the gun, the rest where it flies: shotmodels.js atItsGun)
        let first = null;
        first = this.fxParticles.spawn(proxy.name, frame => shotEffectFrame(frame, first?.stepped ? shot : leaving, proxy, look), { basis: proxy.basis });
        if (first) handles.push(first);
        continue;
      }
      const pose = frame => {
        const shown = shotEffectFrame(frame, shot, proxy, look, scale);
        frame.scale *= grown * (lucky ? Math.min(1, Math.max(0.05, eye.distanceTo(_boltAt.set(shot.x, shot.y, shot.z)) / 600)) : 1);
        return shown;
      };
      const handle = this.fxParticles.spawn(proxy.name, pose, { basis: proxy.basis, smooth });
      if (handle) handles.push(handle);
    }
    if (handles.length) this.shotFx.push(shot);
    return handles.length ? handles : NO_FX;
  }

  attachProxy(u, px) {
    // (the engines of craft and ships are lit by sfenginelight.js, in place of this effect)
    if (EngineLight.lights(u) && engineEffect(px.name) && !/blink/i.test(px.name)) return true;
    const state = this.fxParticles.state(px.name);
    if (state !== 'ready') return state === 'missing';
    const l = px.local,
      shown = u.world?.starfighterMode ? effectScale(px.name, u.type) : 1;
    const sys = this.fxParticles.spawn(
      px.name,
      f => {
        if (u.dead) {
          sys.release();
          return true;
        }
        // A piloted craft can be drawn with a blended or banked orientation (u.view); its effects follow the drawing.
        const V = u.view || u,
          c = Math.cos(V.heading),
          s = Math.sin(V.heading);
        const ro = V.roll || 0,
          cr = Math.cos(ro),
          sr = Math.sin(ro),
          ly = l.y * cr + l.z * sr,
          rz = l.z * cr - l.y * sr;
        const pi = V.pitch || 0,
          cp = Math.cos(pi),
          sp = Math.sin(pi),
          lx = l.x * cp - rz * sp,
          lz = l.x * sp + rz * cp;
        f.x = u.x + c * lx - s * ly;
        f.y = u.y + s * lx + c * ly;
        // (a jumping ship is drawn away from where it is: sfhyperfx.js)
        if (u.hyperOff) {
          f.x += c * u.hyperOff;
          f.y += s * u.hyperOff;
        }
        f.z = u.z + lz;
        f.rot = V.heading + Math.PI / 2;
        f.roll = ro;
        f.pitch = pi;
        const boostK = px.engine && u.id === u.world?.possessedEntityId ? this.chase?.boosting || 0 : 0;
        // An effect on the model's bones is as large as the model (Scale_Factor); a craft's engine effects are sized by
        // its speed in the Starfighter modes.
        const spdK = px.engine && u.isFighter && u.world?.starfighterMode ? 0.4 + 0.65 * Math.min(1.3, (u.speed || 0) / Math.max(1, u.maxSpeed || 1)) : 1;
        f.scale = (u.scale || 1) * spdK * (1 + 0.4 * boostK) * shown * (this.flightEffects?.effectSize(px.name) ?? 1);
        f.vx = c * u.speed * cp;
        f.vy = s * u.speed * cp;
        f.vz = u.speed * sp;
        return (
          u.obj.visible &&
          !this.flightEffects?.replaces(px.name) &&
          (!isJumping(u) ||
            effectsInJump(u, f) ||
            (u.hyper.shown && (u === this.sceneShip || !!portalOf(u)) && !isBehindPortal(u, f.x, f.y))) &&
          !(px.engine && u.id === u.world?.possessedEntityId) &&
          !px.sfOut &&
          (!px.engine || u.engineAlive()) &&
          (!px.turbo || u.turboOn()) &&
          (!px.plain || !u.turboOn()) &&
          (!px.mode || u.modeOn(px.mode)) &&
          (!px.byBone || boneShown(px.bone, u.model.root)) &&
          (!px.ion || u.ionUntil > u.world.time)
        );
      },
      // (carried with the craft in the Starfighter modes; trailing behind it elsewhere, as the game draws them)
      // (a ring sprite in such an effect, which the game trails out behind as a glowing tube, would sit round the
      // nozzle as a ring when carried: Humanity's Retaliation's ships' engines)
      {
        points: u.world?.starfighterMode ? effectPoints(px.name, u.type, u.proxyPoints(px)) : u.proxyPoints(px),
        basis: u.proxyBasis(px),
        emitters: px.emitters,
        local: !!u.world?.starfighterMode && (/engine/i.test(px.name) || /^pe_/i.test(px.name)),
        drop: u.world?.starfighterMode && (/engine/i.test(px.name) || /^pe_/i.test(px.name)) ? ENGINE_DROP : null
      }
    );
    px.engine = /engine/i.test(px.name) || (!!u.world?.starfighterMode && /^pe_/i.test(px.name));
    px.sys = sys;
    u.fxReach = Math.max(u.fxReach, particleReach(px.name) + Math.hypot(l.x, l.y, l.z));
    return true;
  }

  // What a blast does to all about it: it shakes the pilot's view and lights the hulls near it.
  blastLight(x, y, z, size) {
    this.chase?.blast(x, y, z || 0, size);
    if (!extraFxOn()) return;
    const list = (this.blasts ||= []);
    list.push({ x, y, z, r: Math.max(SPACE_BOLT.blastMin, size * SPACE_BOLT.blastScale), until: performance.now() + SPACE_BOLT.blastTime * 1000 });
    if (list.length > 12) list.shift();
  }

  explosion(x, y, z, size, big = false, file = '', whole = false) {
    if (x === undefined) return;
    // (`whole`: all of something goes. A building of a Starfighter battle burns as its craft do: the game's own burst, all light added up, is a flat white
    // blob before a bright land)
    if (whole && this.sfFx?.on && this.sfKick && this.sfLandView?.air?.land) return this.craftBurst({ kind: 'fuel' }, x, y, z || 0, 0, 0, 0, Math.min(size, 110) * 0.8);
    this.groundView?.blasted(x, y, z, size);
    // (one that is of a craft may be drawn another way)
    const blasts = this.flightEffects?.craftBlasts;
    if (blasts && !big) blasts.hold({ x, y, z }, () => this.showExplosion(x, y, z, size, big, file));
    else this.showExplosion(x, y, z, size, big, file);
  }

  showExplosion(x, y, z, size, big, file) {
    this.blastLight(x, y, z, size);
    const made = !!file && this.fxParticles.state(file) === 'ready';
    if (made || this.flightEffects?.explosion(x, y, z, size, big)) {
      const glow = this.sfGlow(x, y, size);
      // (a craft's explosion, by its size: a mod's may be far too large for a pilot beside it. A ship's are each of a size of
      // its own, or a row of them over its hull are all one picture)
      if (made) this.fxParticles.burst(file, x, y, z, !this.sfFx?.on ? 1 : size < 60 ? effectScale(file) : 0.65 + 0.6 * Math.random(), 2.5, glow);
      this.spawnParticle(x, y, z, 0, 0, 0, size * 1.2, size * 1.5, 0.22, 1, 0.9, 0.7, 1.1 * glow);
      if (big)
        this.rig.shake = Math.min(40, this.rig.shake + size * 0.05 * Math.min(1, 2500 / (Math.hypot(x - this.rig.x, y - this.rig.y) + 1)));
      return;
    }
    if (this.sfFx?.on) return this.sfFx.blast(x, y, z || 0, size, big);
    const n = Math.min(60, 8 + Math.round(size / 6));
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2,
        e = (Math.random() - 0.5) * 1.6,
        sp = size * (0.2 + Math.random() * 1.1);
      const heat = Math.random();
      this.spawnParticle(
        x + (Math.random() - 0.5) * size * 0.5,
        y + (Math.random() - 0.5) * size * 0.5,
        z + (Math.random() - 0.5) * size * 0.3,
        Math.cos(a) * Math.cos(e) * sp,
        Math.sin(a) * Math.cos(e) * sp,
        Math.sin(e) * sp,
        size * (0.25 + Math.random() * 0.35),
        size * 0.5,
        0.5 + Math.random() * (big ? 2.2 : 0.9),
        1,
        0.45 + heat * 0.45,
        0.1 + heat * 0.3,
        0.9
      );
    }
    this.spawnParticle(x, y, z, 0, 0, 0, size * 1.8, size * 2, 0.25, 1, 0.95, 0.8, 1.6);
    if (big) {
      this.spawnParticle(x, y, z, 0, 0, 0, size * 0.6, size * 6, 0.9, 0.7, 0.8, 1, 0.8);
      this.rig.shake = Math.min(40, this.rig.shake + size * 0.05 * Math.min(1, 2500 / (Math.hypot(x - this.rig.x, y - this.rig.y) + 1)));
    }
  }

  made(file, x, y, z) {
    // A mod's muzzle flash at the guns of the craft being flown from its cockpit would fill the whole view: not drawn
    // there. (Seen from outside, and on every other craft, it is.)
    const ch = this.chase;
    if (ch?.inCockpit) {
      const c = this.camera.position,
        near = Math.max(12, (ch.size || 8) * 3);
      if ((x - c.x) ** 2 + (y - c.y) ** 2 + (z - c.z) ** 2 < near * near) return;
    }
    if (file && this.fxParticles.systems.length < 450 && this.fxParticles.state(file) === 'ready') this.fxParticles.burst(file, x, y, z);
  }

  attachFx(u, file, seconds, boneNames = null) {
    const fx = this.fxParticles;
    if (!u || !file || fx.systems.length >= 450 || fx.state(file) !== 'ready') return;
    const until = performance.now() + seconds * 1000,
      local = attachmentLocal(u, boneNames);
    fx.spawn(
      file,
      f => {
        placeAttached(f, u, local);
        return !u.dead && performance.now() < until;
      },
      { maxEmit: 4 }
    );
  }

  abilityFx(u, abilityIndex, file, boneNames = null, requestedAt = performance.now()) {
    const fx = this.fxParticles,
      ability = u && !u.dead && u.abilities ? u.abilities[abilityIndex] : null;
    if (!ability || !file || fx.systems.length >= 450) return;
    const wanted = () => ability.active || performance.now() - requestedAt < ABILITY_FX_GRACE_MS,
      state = fx.state(file);
    if (state === 'missing') return;
    if (state !== 'ready') {
      setTimeout(() => {
        if (wanted()) this.abilityFx(u, abilityIndex, file, boneNames, performance.now());
      }, ABILITY_FX_RETRY_MS);
      return;
    }
    const local = attachmentLocal(u, boneNames);
    let handle = null;
    handle = fx.spawn(file, f => {
      if (u.dead || !wanted()) {
        if (handle) handle.release();
        return false;
      }
      placeAttached(f, u, local);
      return !isJumping(u) && (!u.obj || u.obj.visible !== false);
    });
  }

  unitFlash(u, color, seconds, pulses = 1) {
    if (!u || u.dead || !u.obj || !(seconds > 0) || !color || color.length < 3) return;
    const flash = (u.lightFlash ||= { tint: new THREE.Vector4(1, 1, 1, 0), color: [1, 1, 1], from: 0, until: 0, pulses: 1, hooked: false }),
      brightest = Math.max(1, color[0], color[1], color[2]),
      now = performance.now();
    flash.color[0] = color[0] / brightest;
    flash.color[1] = color[1] / brightest;
    flash.color[2] = color[2] / brightest;
    flash.from = now;
    flash.until = now + seconds * 1000;
    flash.pulses = Math.max(1, pulses);
    if (flash.hooked) return;
    flash.hooked = true;
    u.obj.traverse(o => {
      const m = o.material;
      if (!o.isMesh || !m || !m.uniforms || !m.uniforms.tint) return;
      const before = o.onBeforeRender,
        after = o.onAfterRender;
      o.onBeforeRender = function (...a) {
        before.apply(this, a);
        if (flashTint(flash, performance.now())) {
          this.material.uniforms.tint.value = flash.tint;
          this.material.uniformsNeedUpdate = true;
        }
      };
      o.onAfterRender = function (...a) {
        after.apply(this, a);
        if (flash.tint.w !== 0) {
          this.material.uniforms.tint.value = NO_TINT;
          this.material.uniformsNeedUpdate = true;
        }
      };
    });
  }

  // shotName: the kind of shot, for a mode that shows where heavy ones land
  // and growth: how much larger than usual the ship that fired it is (truesizes.js), 0 for a shot of a craft
  hit(x, y, z, size, file = '', minimumDetail = -1, shotName = '', growth = 1) {
    // (true: drawn in place of the mod's own effect)
    if (this.shotStyles.hit(file, x, y, z)) return;
    this.flightEffects?.hitFlash(file, x, y, z);
    if (x === undefined || gfx.particle <= minimumDetail) return;
    this.groundView?.struck(x, y, z);
    if (this.flightEffects?.strike(x, y, z, shotName, false, growth)) return;
    if (growth > 1 && this.sfFx?.on) return this.sfFx.strike(x, y, z || 0, growth, false);
    if (file && this.fxParticles.systems.length < 450 && this.fxParticles.state(file) === 'ready') {
      // (in the Starfighter modes as large and as long as its source says: a mod's strike may be far too much beside a pilot)
      if (this.sfFx?.on) this.fxParticles.burst(file, x, y, z, effectScale(file), effectSecs(file), 1, HIT_DROP);
      else this.fxParticles.burst(file, x, y, z);
      return;
    }
    this.spawnParticle(x, y, z, 0, 0, 0, size, size * 2, 0.18, 1, 0.75, 0.35, 1);
    if (Math.random() < 0.4) {
      const a = Math.random() * 6.28;
      this.spawnParticle(x, y, z, Math.cos(a) * 60, Math.sin(a) * 60, 30, size * 0.4, 0, 0.4, 1, 0.6, 0.2, 0.9);
    }
  }

  shieldHit(x, y, z, target, file = '', minimumDetail = -1, shotName = '', growth = 1) {
    if (this.shotStyles.hit(file, x, y, z)) return;
    this.flightEffects?.hitFlash(file, x, y, z);
    if (x === undefined || gfx.particle <= minimumDetail) return;
    this.groundView?.struck(x, y, z);
    if (this.flightEffects?.strike(x, y, z, shotName, true, growth)) return;
    if (growth > 1 && this.sfFx?.on) return this.sfFx.strike(x, y, z || 0, growth, true);
    // (a craft's shield in a Starfighter battle: a small splash that goes along with it)
    if (target?.isFighter && this.sfFx?.on) return this.sfFx.graze(x, y, z || 0, target);
    if (file && this.fxParticles.systems.length < 450 && this.fxParticles.state(file) === 'ready') {
      // (in the Starfighter modes as large and as long as its source says: a mod's strike may be far too much beside a pilot)
      if (this.sfFx?.on) this.fxParticles.burst(file, x, y, z, effectScale(file), effectSecs(file), 1, HIT_DROP);
      else this.fxParticles.burst(file, x, y, z);
      return;
    }
    this.spawnParticle(x, y, z + 4, 0, 0, 0, 10, 40, 0.2, 0.35, 0.6, 1, target.shieldMesh ? 0.5 : 0.9);
  }

  flash(x, y, z, size, color) {
    const c = new THREE.Color(color);
    this.spawnParticle(x, y, z, 0, 0, 0, size * 0.3, size * 2, 0.8, c.r, c.g, c.b, 1.2);
  }

  poseTurret(t) {
    _tq.setFromAxisAngle(t.turn || _up, t.yaw);
    t.bone.quaternion.copy(t.rest).multiply(_tq);
    if (t.tilt) {
      _tq.setFromAxisAngle(t.axis, t.pitch);
      if (t.tilt === t.bone) t.bone.quaternion.multiply(_tq);
      else t.tilt.quaternion.copy(t.tiltRest).multiply(_tq);
    }
  }

  aimTurrets(u, dt) {
    let moved = null,
      one = null;
    for (const t of u.turrets) {
      // A turret the battle turns itself is drawn where the battle holds it, so shots leave its barrels.
      const held = t.hp ? t.hp.heldAim || (t.hp.turretPivot && t.hp.turretPivot.stepped ? t.hp.turretPivot : null) : u.turretAim?.held ? u.turretAim : null;
      if (held) {
        if (Math.abs(held.yaw - t.yaw) < 0.0005 && Math.abs(held.pitch - t.pitch) < 0.0005) continue;
        t.yaw = held.yaw;
        t.pitch = held.pitch;
        this.poseTurret(t);
        if (!one) one = t.inst;
        else if (t.inst !== one) (moved ||= new Set([one])).add(t.inst);
        continue;
      }
      let want = 0,
        lift = 0;
      const tg = t.hp
        ? t.hp.alive && t.hp.target && !t.hp.target.dead
          ? t.hp.target
          : null
        : u.target && !u.target.dead
          ? u.target
          : null;
      if (tg) {
        // (a Starfighter mode's turret aims from its hardpoint in the hull's frame at any attitude)
        if (t.hp && (u.pitch || Math.abs(u.roll || 0) > 0.05 || u.world?.starfighterMode)) {
          const l = t.hp.local;
          unitOut(u, l.x, l.y, l.z || 0, _tl);
          unitIn(u, tg.x - (u.x + _tl.x), tg.y - (u.y + _tl.y), (tg.z || 0) - (u.z + _tl.z), _tl);
          want = Math.atan2(_tl.y, _tl.x) - t.hp.facing;
          lift = Math.atan2(_tl.z, Math.max(1, Math.hypot(_tl.x, _tl.y)));
        } else {
          want = t.hp ? Math.atan2(tg.y - u.y, tg.x - u.x) - u.heading - t.hp.facing : u.aim !== undefined ? u.aim - u.heading : 0;
          const from = u.z + (t.hp ? t.hp.local.z : u.height * 0.5);
          lift = Math.atan2(tg.z - from, Math.max(1, Math.hypot(tg.x - u.x, tg.y - u.y)));
        }
      }
      want = ((((want + Math.PI) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) - Math.PI;
      if (t.yawLimit < Math.PI) want = Math.max(-t.yawLimit, Math.min(t.yawLimit, want));
      lift = Math.max(-t.pitchLimit, Math.min(t.pitchLimit, lift));
      let d = want - t.yaw;
      if (t.yawLimit >= Math.PI) {
        d %= Math.PI * 2;
        if (d > Math.PI) d -= Math.PI * 2;
        else if (d < -Math.PI) d += Math.PI * 2;
      }
      const dp = t.tilt ? lift - t.pitch : 0;
      if (Math.abs(d) < 0.002 && Math.abs(dp) < 0.002) continue;
      const step = t.speed * dt;
      t.yaw += Math.max(-step, Math.min(step, d));
      t.pitch += Math.max(-step, Math.min(step, dp));
      this.poseTurret(t);
      if (!one) one = t.inst;
      else if (t.inst !== one) (moved ||= new Set([one])).add(t.inst);
    }
    if (moved) for (const inst of moved) inst.syncFromBones();
    else if (one) one.syncFromBones();
  }

  updateClones(dt) {
    let n = 0;
    for (const c of this.clones) {
      c.age += dt;
      if (c.state) c.state.step(dt);
      if (c.path?.remains && dt > 0) c.path.was = c.holder.position.clone();
      const flying = !c.path || (c.path.fall?.end ? c.path.fall.step(dt) : this.spinStep(c, dt));
      if (c.wreck) {
        c.wreck.x = c.holder.position.x;
        c.wreck.y = c.holder.position.y;
      }
      for (const p of c.proxies) {
        let on = true;
        for (let b = p.bone; b && b !== c.inst.root; b = b.parent)
          if (!b.visible) {
            on = false;
            break;
          }
        if (on && !p.on) {
          const bone = p.bone,
            pos = new THREE.Vector3();
          if (this.fxParticles.state(p.name) === 'ready') {
            bone.updateWorldMatrix(true, false);
            p.sys = this.fxParticles.spawn(
              p.name,
              f => {
                bone.getWorldPosition(pos);
                f.x = pos.x;
                f.y = pos.y;
                f.z = pos.z;
                f.rot = 0;
                f.scale = 1;
                f.vx = f.vy = 0;
              },
              { basis: basisOf(bone.matrixWorld.elements) }
            );
          } else {
            bone.getWorldPosition(pos);
            this.explosion(pos.x, pos.y, pos.z, 40);
          }
        } else if (!on && p.on && p.sys) {
          p.sys.stop();
          p.sys = null;
        }
        p.on = on;
      }
      if (!flying || c.age > c.limit) {
        const h = c.holder.position;
        c.path?.fall?.end?.();
        if (c.path?.remains && this.sfFx?.on) {
          const { remains, was, size } = c.path,
            t = Math.max(0.01, dt);
          if (remains.pieces) remains.pieces.holder.at = { position: h.clone(), quaternion: c.holder.quaternion.clone() };
          this.craftBurst(remains, h.x, h.y, h.z, ...(was ? [(h.x - was.x) / t, (h.y - was.y) / t, (h.z - was.z) / t] : [0, 0, 0]), size);
        } else if (c.path) {
          if (c.unit.isFighter && this.flightEffects?.craftBlasts) this.groundView?.blasted(h.x, h.y, h.z, c.path.size);
          else this.explosion(h.x, h.y, h.z, c.path.size, false, c.path.boom);
          if (c.unit.isFighter) this.flightEffects?.craftGone(c.unit, c.path.way, c.holder);
        }
        if (c.end) this.explosion(h.x, h.y, h.z, c.size, false, c.end);
        if (c.wreck) c.wreck.gone = true;
        for (const p of c.proxies) if (p.sys) p.sys.release();
        this.scene.remove(c.holder);
        continue;
      }
      this.clones[n++] = c;
    }
    this.clones.length = n;
  }

  floatText(x, y, z, text, color = '#ffe27a') {
    this.texts.push({ x, y, z, text, color, age: 0 });
  }

  project(x, y, z, out) {
    _v.set(x, y, z).project(this.camera);
    out.x = (_v.x * 0.5 + 0.5) * this.width;
    out.y = (-_v.y * 0.5 + 0.5) * this.height;
    out.behind = _v.z > 1;
    return out;
  }

  pickGround(sx, sy, out = { x: 0, y: 0 }, z = 0) {
    _v.set((sx / this.width) * 2 - 1, -(sy / this.height) * 2 + 1, 0.5).unproject(this.camera);
    const o = this.camera.position;
    const dz = _v.z - o.z;
    if (Math.abs(dz) < 1e-6) return null;
    const t = (z - o.z) / dz;
    if (t < 0) return null;
    out.x = o.x + (_v.x - o.x) * t;
    out.y = o.y + (_v.y - o.y) * t;
    return out;
  }

  render(world, dt, drawOverlay) {
    planetClock.value += dt;
    if (this.cameraOverride) this.cameraOverride(dt);
    else {
      if (!(this.chase && this.chase.active && this.chase.k >= 0.999 && this.chase.mode !== 'orbit')) this.rig.apply(dt);
      if (this.chase && this.chase.active) this.chase.frame(this.camera, this.rig.x, this.rig.y, 0, null, this.scene, world);
    }
    this.sfLandView?.clearView(dt);
    if (this.chase) this.chase.updateHyperspaceTunnel(this.camera, this.scene, dt);
    this.planetaryFlight?.pose(true);
    this.groundView?.keepCamera(this.camera.position, dt);
    if (photoMode.isOn) photoMode.place(this.camera);
    this.camera.updateMatrixWorld();
    const cam = this.camera;

    const sp = this.sprites;
    sp.begin();
    // (the Starfighter modes' fire, smoke and blasts: made with their first battle)
    if (world?.starfighterMode) {
      (this.sfFx ||= new SfFx(this.scene, sp)).begin(!!world.sfLand, world.sfLand && this.sfKick ? this.sfLandView?.air : null);
      slipClouds(this.sfFx);
    }
    this.ownSprites.begin();
    const ps = this.particles,
      drag = Math.exp(-dt * 1.5);
    let n = 0;
    for (let i = 0; i < ps.length; i++) {
      const p = ps[i];
      p.age += dt;
      if (p.age >= p.life) continue;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const k = p.age / p.life;
      p.vx *= drag;
      p.vy *= drag;
      p.vz *= drag;
      const fade = (1 - k) * (1 - k);
      sp.add(p.x, p.y, p.z, p.size + p.grow * k, p.r, p.g * (1 - k * 0.5), p.b * (1 - k * 0.8), p.a * fade);
      ps[n++] = p;
    }
    ps.length = n;

    const bolts = this.bolts,
      pills = this.pills,
      kites = this.kites;
    bolts.begin();
    // (the sleek lasers in a Starfighter battle, the original ones anywhere else)
    pills.setSleek(!!world?.starfighterMode);
    kites.setSleek(!!world?.starfighterMode);
    pills.begin();
    kites.begin();
    this.shotModels.begin();
    {
      const span = 1 / Math.max(1, cam.far - cam.near),
        C = db.constants;
      const pu = pills.mesh.material.uniforms,
        ku = kites.mesh.material.uniforms;
      pu.depthSpan.value.set(span, cam.near * span);
      ku.depthSpan.value.set(span, cam.near * span);
      pu.zScale.value = C.num('Laser_Beam_Z_Scale_Factor', 8);
      ku.zScale.value = C.num('Laser_Kite_Z_Scale_Factor', 1.2);
    }
    const effects = world ? this.flightEffects : null;
    effects?.begin(world, dt);
    // In a Starfighter battle a shot wholly out of view is not drawn (shotShown; _frustum is set for it below).
    let cullShots = false;
    const laserGrow = 1 + Math.max(pills.mesh.material.uniforms.zScale.value, kites.mesh.material.uniforms.zScale.value);
    // (the pilot's own bolts are longer near the gun: sfflightfx.js)
    const flown = world?.starfighterMode && world.possessedEntityId ? world.units.find(x => x.id === world.possessedEntityId && !x.dead) : null;
    const bolt = (p, inv, batch, L) => {
      if (flown && p.from === flown && !p.missile) {
        const { length, width, back } = nearBolt(p.length, p.width, p.age, p.flown, _nearBolt);
        batch.add(p.x - p.vx * inv * back, p.y - p.vy * inv * back, p.z - p.vz * inv * back, p.vx * inv, p.vy * inv, p.vz * inv, length, width, L);
        return;
      }
      batch.add(p.x, p.y, p.z, p.vx * inv, p.vy * inv, p.vz * inv, p.length, p.width, L);
    };
    const laser = (p, inv) => {
      // (a laser's width grows with its depth by up to 1 + its batch's zScale: laser.js)
      if (cullShots && !shotShown(p.x, p.y, p.z, p.length + p.width * laserGrow)) return;
      if (world?.starfighterMode && !p.missile) return this.sfShot(p, inv, p.from && p.from === flown);
      const L = LaserBatch.lookOf(world?.starfighterMode ? drawnAs(p) : p.def);
      bolt(p, inv, L.kite ? kites : pills, L);
    };
    const hurt = world?.starfighterMode ? (this.hurtCraft ||= new HurtCraft()) : null;
    const engines = world?.starfighterMode ? (this.engineLight ||= new EngineLight(this.scene)) : null;
    if (!engines && this.engineLight) this.engineLight.mesh.visible = false;
    hurt?.begin();
    this.puff ||= this.spawnParticle.bind(this);
    const lit = world && extraFxOn() ? (this.boltFeed ||= new BoltFeed()) : null,
      hulls = (this.hullList ||= []),
      cpos = cam.position;
    const cand = (this.boltCand ||= []);
    let zk = 1;
    hulls.length = 0;
    cand.length = 0;
    if (lit) {
      _frustum.setFromProjectionMatrix(_pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
      lit.begin(cpos.x, cpos.y, cpos.z);
      zk = Math.min(SPACE_BOLT.zoomMax, Math.max(1, (this.rig?.dist || 0) / SPACE_BOLT.zoomAt));
      for (const u of world.units) {
        if (u.dead || !(u.visualRadius >= SPACE_BOLT.hull) || (u.obj && !u.obj.visible)) continue;
        _sphere.center.set(u.x, u.y, u.z || 0);
        _sphere.radius = u.visualRadius;
        if (_frustum.intersectsSphere(_sphere)) hulls.push(u.x, u.y, u.z || 0, u.visualRadius);
      }
      if (hulls.length) {
        // Hulls are bucketed by x/y in cells wide enough that a bolt only needs its own and the neighbouring cells.
        let big = 0;
        for (let i = 3; i < hulls.length; i += 4) if (hulls[i] > big) big = hulls[i];
        const G = (hullGrid.size = big + Math.max(SPACE_BOLT.missile, SPACE_BOLT.radius) * zk);
        for (const l of hullGrid.cells.values()) l.length = 0;
        for (let i = 0; i < hulls.length; i += 4) {
          const k = Math.floor(hulls[i] / G) * 65536 + Math.floor(hulls[i + 1] / G);
          let l = hullGrid.cells.get(k);
          if (!l) hullGrid.cells.set(k, (l = []));
          l.push(i);
        }
      }
      if (this.blasts) {
        const now = performance.now();
        this.blasts = this.blasts.filter(b => now < b.until);
        for (const b of this.blasts) {
          const r = b.r * zk;
          if (_frustum.intersectsSphere(_sphere.set(_boltAt.set(b.x, b.y, b.z), r)))
            lit.add(b.x, b.y, b.z, r, 1, 0.7, 0.4, SPACE_BOLT.blastPower * ((b.until - now) / (SPACE_BOLT.blastTime * 1000)), 1, (cpos.distanceTo(_boltAt) * SPACE_BOLT.camK * 0.5) ** 2);
        }
      }
    } else this.blasts = null;
    if (world) {
      const stamp = ++this.shotStamp;
      this.shotStyles.begin(world, dt, cpos, this.chase?.inCockpit ? world.possessedEntityId : -1, this.sfFx?.bolts, this.sfFx?.dims);
      if ((cullShots = !!world.starfighterMode)) _frustum.setFromProjectionMatrix(_pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
      const SX = cullShots ? world.shotStore() : null,
        sides = _frustum.planes;
      for (const p of world.projectiles) {
        p.fxSeen = stamp;
        if (p.hidden) continue;
        // (the shots of a craft with Corrupt Systems on it sputter: each is out more often than it is lit)
        if (p.from?.sfSputter > world.time && !p.missile && sputters(p.id, world.time)) continue;
        const P = p.def;
        if (flown && p.from === flown && !p.missile) gunFlash(p, flown, p.speed > 0 ? 1 / p.speed : 0, shotLight(p) || boltTint(P, p.r, p.g, p.b), this.ownSprites, lit, this.chase?.inCockpit ? cpos : null);
        else if (p.from?.sfGround && p.age < 0.2 && hasMouth(p.from.type)) mouthFlash(p, p.speed > 0 ? 1 / p.speed : 0, this.ownSprites, lit);
        // (a bolt that is nowhere near the view has nothing more to it once its effects are started: most of them are)
        if (SX !== null && p.fxs !== null && !p.missile) {
          const row = p.row,
            x = SX.x[row],
            y = SX.y[row],
            z = SX.z[row],
            model = P._shotModel,
            reach = -(100 + p.length + p.width * laserGrow + (model && model.ready ? model.ready.reach * model.scale * (p.vfx || 1) : 0));
          let out = false;
          for (let i = 0; i < 4; i++) {
            const n = sides[i].normal;
            if (n.x * x + n.y * y + n.z * z + sides[i].constant < reach) {
              out = true;
              break;
            }
          }
          if (out) continue;
        }
        if (lit && hulls.length && _frustum.containsPoint(_boltAt.set(p.x, p.y, p.z))) {
          const reach = (p.missile ? SPACE_BOLT.missile : SPACE_BOLT.radius) * zk;
          let gap = Infinity,
            hi = -1;
          const G = hullGrid.size,
            cx = Math.floor(p.x / G),
            cy = Math.floor(p.y / G);
          for (let ix = cx - 1; ix <= cx + 1; ix++)
            for (let iy = cy - 1; iy <= cy + 1; iy++) {
              const l = hullGrid.cells.get(ix * 65536 + iy);
              if (l)
                for (const i of l) {
                  const dx = p.x - hulls[i],
                    dy = p.y - hulls[i + 1],
                    dz = p.z - hulls[i + 2],
                    out = hulls[i + 3] + reach,
                    d2 = dx * dx + dy * dy + dz * dz;
                  if (d2 >= out * out) continue;
                  const g = Math.sqrt(d2) - hulls[i + 3];
                  if (g < gap || (g === gap && i < hi)) {
                    gap = g;
                    hi = i;
                  }
                }
            }
          if (hi >= 0) {
            const c = (boltPool[cand.length] ||= { p: null, hi: 0, reach: 0, prio: 0 });
            c.p = p;
            c.hi = hi;
            c.reach = reach;
            c.prio = (Math.max(0, gap) + cpos.distanceTo(_boltAt) * SPACE_BOLT.camK) ** 2;
            cand.push(c);
          }
        }
        if (effects?.styled(p, sp, bolts, lit)) continue;
        // (a craft's shot a source gives another look, whether that is a beam or a model: sffactions.js gunLooks)
        const D = world.starfighterMode ? drawnAs(p) : P;
        // (a mod's shots that its source describes: sfshotstyles.js)
        if (D._sfStyle && world.starfighterMode) {
          p.style ||= this.shotStyles.styleOf(D, p.from);
          this.shotStyles.draw(p, sp, bolts, stamp);
          continue;
        }
        if (!(P._cr ??= P.num('Projectile_Custom_Render', 0)) && !(P._sm ??= P.str('Space_Model_Name'))) continue;
        const inv = p.speed > 0 ? 1 / p.speed : 0;
        const look = this.shotModels.lookOf(D);
        effects?.gunFlash(p, inv, sp, lit);
        if (look && effects?.isThin(p, look)) {
          p.fxs = NO_FX;
          effects.shot(p, inv, true);
          continue;
        }
        const hidden = !!effects && p.missile && effects.missile(p, sp, look);
        // (a mod's bolt can carry a flash that starts at the gun, and a wide glow, which from its own cockpit would fill
        // the view: the pilot's bolts fly without the flash there, and without the glow until they are clear of it)
        const own = !!(world.starfighterMode && look?.parts.length) && !p.missile && this.chase?.inCockpit && p.from && p.from.id === world.possessedEntityId;
        // (a mod's starfighter torpedo model is a dark ball its particles glow around, which would hide the glow below)
        const craftOrdnance = !!(p.missile && world?.starfighterMode && !p.hidden && p.from?.isFighter);
        // (a mod's craft bolt too thin to be seen from another craft is drawn as the base game's is: sfbolts.js)
        if (look && !p.missile && world.starfighterMode && p.from?.isFighter && threadBolt(D, look)) {
          p.fxs = NO_FX;
          if (!cullShots || shotShown(p.x, p.y, p.z, p.length)) this.sfShot(p, inv, p.from === flown, p.width * THREAD_WIDE, p.length * THREAD_LONG);
          continue;
        }
        if (look) {
          if (p.fxs === null) {
            startShotIdle(p, D, look);
            p.fxs = look.proxies.length && !own ? this.startShotFx(p, look, D._shotModel.scale) : NO_FX;
          }
          if (look.parts.length && !hidden && !(craftOrdnance && /TORP/i.test(P.name)) && (!cullShots || shotShown(p.x, p.y, p.z, look.reach * D._shotModel.scale * (p.vfx || 1))))
            this.shotModels.add(
              this.shotModels.partsAt(look, p),
              D._shotModel.scale * (p.vfx || 1),
              p.x,
              p.y,
              p.z,
              p.vx * inv,
              p.vy * inv,
              p.vz * inv,
              own ? Math.hypot(p.x - cpos.x, p.y - cpos.y, p.z - cpos.z) : Infinity
            );
          if (world.sfLand && !p.missile && look.core.length) this.shadeModel(p, inv, look, p.def._shotModel.scale * (p.vfx || 1));
          // (a mod's starfighter torpedo or missile model is sized for the RTS's view, a speck at a pilot's distance,
          // and its particles fall behind a shot this fast: in the Starfighter modes it gets the base game's glow and
          // trail, in a torpedo's or a missile's colour)
          if (craftOrdnance) {
            const k = p.vfx || 1,
              c = /TORP/i.test(p.def.name) ? MOD_TORPEDO_GLOW : MOD_MISSILE_GLOW;
            sp.add(p.x, p.y, p.z, 21 * k, c[0], c[1], c[2], 1.3);
            sp.add(p.x, p.y, p.z, 9 * k, 1, 0.95, 0.85, 1.1);
            this.shotStyles.tail(p, 3.4 * k, 0.45, c[0], c[1], c[2], stamp);
          }
        } else if (p.missile && p.def.num('Projectile_Custom_Render', 0) > 0) {
          laser(p, inv);
          // (in the Starfighter modes such a torpedo, a small spark at the RTS's distance, gets a glow and a trail of its
          // own colour, as a mod's torpedo model has: at a pilot's distance it is otherwise a dot)
          if (world?.starfighterMode && !p.hidden) {
            const L = LaserBatch.lookOf(p.def),
              k = p.vfx || 1;
            sp.add(p.x, p.y, p.z, (10 + p.width * 2.2) * k, Math.min(1, L.r + 0.25), Math.min(1, L.g + 0.25), Math.min(1, L.b + 0.25), 1.3);
            sp.add(p.x, p.y, p.z, (4 + p.width) * k, 1, 0.95, 0.85, 1.1);
            this.shotStyles.tail(p, 3.4 * k, 0.45, L.r, L.g, L.b, stamp);
          }
        } else if (p.missile) {
          sp.add(p.x, p.y, p.z, 7 + p.width, p.r, p.g, p.b, 1.2);
          if (world?.starfighterMode) this.shotStyles.tail(p, 4, 0.5, p.r, p.g, p.b, stamp);
          else if (Math.random() < dt * 40) this.spawnParticle(p.x, p.y, p.z, 0, 0, 0, 4, 6, 0.5, p.r * 0.6, p.g * 0.6, p.b * 0.6, 0.6);
        } else laser(p, inv);
      }
      // ships' bolts sent only to be seen (sffarbolts.js), drawn as their own shots are but thin: a shot model's core
      // parts without its glow parts, and no sparks
      const far = world.sfFarBolts,
        farAt = far?.shownAt();
      if (farAt != null && far.n) {
        far.prune(farAt);
        const f = far.f,
          defs = far.defs,
          nFar = far.n,
          S = FAR_BOLT_STRIDE,
          sm = this.shotModels;
        // Inline the 6 frustum planes once so off-screen far bolts are rejected without object/Sphere overhead.
        const pl = _frustum.planes,
          p0x = pl[0].normal.x, p0y = pl[0].normal.y, p0z = pl[0].normal.z, p0w = pl[0].constant,
          p1x = pl[1].normal.x, p1y = pl[1].normal.y, p1z = pl[1].normal.z, p1w = pl[1].constant,
          p2x = pl[2].normal.x, p2y = pl[2].normal.y, p2z = pl[2].normal.z, p2w = pl[2].constant,
          p3x = pl[3].normal.x, p3y = pl[3].normal.y, p3z = pl[3].normal.z, p3w = pl[3].constant,
          p4x = pl[4].normal.x, p4y = pl[4].normal.y, p4z = pl[4].normal.z, p4w = pl[4].constant,
          p5x = pl[5].normal.x, p5y = pl[5].normal.y, p5z = pl[5].normal.z, p5w = pl[5].constant;
        for (let i = 0, k = 0; i < nFar; i++, k += S) {
          const a = farAt - f[k + 7];
          if (a < 0) continue;
          const P = defs[i],
            x = f[k] + f[k + 3] * a,
            y = f[k + 1] + f[k + 4] * a,
            z = f[k + 2] + f[k + 5] * a,
            look = sm.lookOf(P);
          if (P._sfStyle) {
            this.shotStyles.streak(P._sfStyle, x, y, z, f[k + 11], f[k + 12], f[k + 13], a * Math.hypot(f[k + 3], f[k + 4], f[k + 5]), sp, bolts);
            continue;
          }
          if (look) {
            if (!look.core.length) continue;
            const sc = P._shotModel.scale * f[k + 10];
            if (cullShots) {
              const r = -look.reach * sc;
              if (
                p0x * x + p0y * y + p0z * z + p0w < r ||
                p1x * x + p1y * y + p1z * z + p1w < r ||
                p2x * x + p2y * y + p2z * z + p2w < r ||
                p3x * x + p3y * y + p3z * z + p3w < r ||
                p4x * x + p4y * y + p4z * z + p4w < r ||
                p5x * x + p5y * y + p5z * z + p5w < r
              )
                continue;
            }
            sm.add(look.core, sc, x, y, z, f[k + 11], f[k + 12], f[k + 13], Infinity);
          } else {
            const w = f[k + 8],
              l = f[k + 9];
            if (cullShots) {
              const r = -(l + w * laserGrow);
              if (
                p0x * x + p0y * y + p0z * z + p0w < r ||
                p1x * x + p1y * y + p1z * z + p1w < r ||
                p2x * x + p2y * y + p2z * z + p2w < r ||
                p3x * x + p3y * y + p3z * z + p3w < r ||
                p4x * x + p4y * y + p4z * z + p4w < r ||
                p5x * x + p5y * y + p5z * z + p5w < r
              )
                continue;
            }
            this.farShot(P, x, y, z, f[k + 11], f[k + 12], f[k + 13], l, w, a);
          }
        }
      }
      if (lit && cand.length) {
        cand.sort((a, b) => a.prio - b.prio);
        const seen = boltSeen,
          used = boltUsed;
        seen.clear();
        used.clear();
        for (const c of cand) seen.add(c.hi);
        const cap = Math.max(SPACE_BOLT.perHull, Math.ceil(lit.slots / seen.size));
        let n = 0;
        for (const c of cand) {
          const k = used.get(c.hi) || 0;
          if (k >= cap) continue;
          used.set(c.hi, k + 1);
          const p = c.p,
            t =
              (world.starfighterMode && shotLight(p)) || (effects?.styles ? effects.tintOf(p) : boltTint(p.def, p.r, p.g, p.b));
          lit.add(p.x, p.y, p.z, c.reach, t[0], t[1], t[2], SPACE_BOLT.power / Math.sqrt(zk), 1, c.prio);
          if (++n >= lit.slots) break;
        }
      }
      this.shotStyles.end(sp, bolts, stamp);
      const fx = this.shotFx;
      let fn = 0;
      for (let i = 0; i < fx.length; i++) {
        const p = fx[i];
        if (p.fxSeen === stamp) {
          fx[fn++] = p;
          continue;
        }
        for (const h of p.fxs) h.release();
      }
      fx.length = fn;
      const viewer = world.viewer;
      const fullSight = viewer && world.reveals.some(reveal => reveal.playerOnly === viewer.id);
      const frame = Math.floor(world.time * 30 + 1e-6);
      _frustum.setFromProjectionMatrix(_pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
      const tunnel = this.chase?.active ? this.chase.hyperFrac || 0 : 0;
      const ownSquad = tunnel > 0.01 ? world.units.find(x => x.id === world.possessedEntityId)?.squad || null : null;
      if (world.starfighterMode) beginHyperFx(world, dt || 0);
      const craftShade = world.sfLand && world.starfighterMode ? (this.craftShade ||= new CraftShade()) : null;
      craftShade?.begin(world, dt || 0, cam.position);
      engines?.begin(world.time, dt || 0, cam, this.height * this.renderer.getPixelRatio());
      for (const u of world.units) {
        if (u.dead) continue;
        // (a transport this screen's player rides in, as the troop bay round them: see orbitdrops.js and orbitride.js)
        const visible = spaceModelVisible(u, viewer, this.scriptedCamera, fullSight) || (u === this.sfWatched && !u.cloaked);
        // Riding, script hiding and construction hide the model independently of fog.
        // (a starfighter battle shows a craft or hides it at once: the fade runs up to a second behind what a pilot can lock)
        const fogAlpha = u.scriptHidden || u.ridden || u.flownInside ? 0 : world.starfighterMode ? +visible : fogOpacity(u, visible, frame, viewer);
        const opacity = this.cinematicLens && fogAlpha >= 0.025
          ? fogAlpha * cinematicOpacity(u, cam, this.cinematicLens) : fogAlpha;
        let seen = fogAlpha >= 0.025 && opacity > 0;
        // A pad built on hides under its building, but only where the viewer sees that building; elsewhere the
        // asteroid stays in view as the viewer last saw it.
        if (seen && u.isPad && u.padChild) {
          const c = u.padChild;
          seen = !(u._hidesBuilt ??= u.type.bool('Hides_When_Built_On', true)) ||
            (!!viewer && c.player.team !== viewer.team && !spaceModelVisible(c, viewer, this.scriptedCamera, fullSight));
        }
        if (seen && this.sfLandView?.unseen(u)) seen = false;
        if (seen && this.chase?.inCockpit && u.id === world.possessedEntityId) {
          seen = false;
        }
        // Riding the hyperspace tunnel: nothing outside one's own squadron is drawn while its walls are solid, and while
        // they open, nothing near enough to the camera to poke through them (a capital ship's hull can be hundreds of
        // units across, and the tunnel is only ~125 wide).
        if (seen && tunnel > 0.01 && u.squad !== ownSquad && u.id !== world.possessedEntityId) {
          if (tunnel >= 0.65) seen = false;
          else {
            const r = (u.visualRadius || u.hitRadius || 50) + 700;
            if ((u.x - cam.position.x) ** 2 + (u.y - cam.position.y) ** 2 + ((u.z || 0) - cam.position.z) ** 2 < r * r) seen = false;
          }
        }
        if (u.obj.visible !== seen) u.obj.visible = seen;
        if (!seen) continue;
        // No nebula haze in the starfighter modes: up close, and at any height over a nebula, it made ships see-through.
        if (!world.starfighterMode) {
          if (u.inNebula || u.haze || opacity < 1) this.updateHaze(u, dt, opacity);
        } else if (u.cloaked || u.fogFading) this.updateHaze(u, dt, u.cloaked ? 0.28 : 1, false); // (a Hero hidden: its own side sees through it)
        else if (craftShade && u.isFighter) this.shadeCraft(u);
        // (a Hero's abilities have looks of their own in the Starfighter modes: sfherofx.js)
        if (u.modeProxies && !(world.starfighterMode && u.isFighter))
          for (const px of u.modeProxies)
            if (!px.on && u.modeOn(px.mode)) {
              px.on = true;
              u.pendingProxies.push(px);
            }
        if (world.starfighterMode) toneCraft(u);
        if (u.pendingProxies.length) u.pendingProxies = u.pendingProxies.filter(px => !this.attachProxy(u, px));
        // Only an animated unit asks whether it is in view; most units in a big battle are fighters that never do.
        if ((u.buildAnim && u.construction) || u.anim) {
          _sphere.center.set(u.x, u.y, u.z || 0);
          _sphere.radius = Math.max((u.visualRadius || 50) * 2.5, u.fxReach);
          const inView = _frustum.intersectsSphere(_sphere) || this.castsShadowInView(u);
          if (u.buildAnim && u.construction) {
            if (inView) u.buildAnim.seek(1 - u.construction.left / u.construction.total);
          } else if (!inView) u.animOwed = (u.animOwed || 0) + dt;
          else if (
            world.starfighterMode &&
            !u.isMobile &&
            !u.turrets.length &&
            sceneryWait(u.x, u.y, u.z || 0, u.visualRadius || 50, u.player?.id < 0, cam.position) > (u.animOwed ??= sceneryPhase(u.id)) + dt
          )
            // Scenery a good way off (asteroid fields, drifting junk: a big starfighter map has a couple of hundred
            // of them) idles at a lower rate. Its drift is too slow to show the difference, and posing all their
            // bones every frame was a tenth of a Massive battle's frame. Unposed, its parts keep last frame's places
            // (animIdle, instances.js). Neutral scenery further still idles at a lower rate again (sceneryWait).
            {
              u.animOwed = (u.animOwed || 0) + dt;
              u.animIdle = true;
            }
          else {
            if (!u.anim.step(dt + (u.animOwed || 0))) u.anim = null;
            u.animOwed = 0;
            u.animIdle = false;
          }
        }
        if (u.turrets.length) this.aimTurrets(u, dt);
        // (a unit's glows that face the camera are turned only while it is in view: turning them poses the whole model
        // again, and off screen that shows nowhere; it is turned the frame it comes into view)
        if (u.model && u.model.billboards.length && (!world.starfighterMode || shotShown(u.x, u.y, u.z || 0, (u.visualRadius || 50) * 2 + 100)))
          updateBillboards(u.model, cam, !!world?.starfighterMode);
        if (u.shieldMesh) {
          const on = !u.sfDoom && !!u.abilities?.some(s => s.active && s.def.kind === 'DEFEND'); // (a ship breaking up has no shields left to light)
          if (u.shieldMesh.visible !== on) u.shieldMesh.visible = on;
        }
        if (u.cloakMesh && u.cloakMesh.visible !== !!u.cloaked) u.cloakMesh.visible = !!u.cloaked;
        // The starfighter modes light the arrival instead of darkening it: a black hull on black space reads as nothing.
        if (u.hyper) {
          if (world.starfighterMode) this.hyperStreak(u, sp, bolts, world, lit);
          else if (!effects?.lights(u)) this.darken(u);
        } else if (u.isFighter && world.starfighterMode && u.statuses.length) drawIonHull(u, bolts, sp, cam.position);
        effects?.unit(u, sp, bolts, lit);
        if (u.sfWreck && !u.wreckDark) darkenWreck(u);
        if (u.sfSystems) lightsOut(u, loadParticles);
        if (u.engineMeshes.length && !EngineLight.lights(u)) {
          // (a ship jumping out in the starfighter modes burns its engines up to the leap: sfhyperfx.js engineFlare)
          const on =
            !u.sfWreck &&
            !effects?.engineFlames &&
            (!isJumping(u) || isPartlyThrough(u) || (world.starfighterMode && (u.hyper.out || slipOf(u) || isOwnJump(u, world)))) &&
            (u.retreatFlight || (u.hyper?.out && world.starfighterMode) || u.speed > u.maxSpeed * 0.08) &&
            u.engineAlive();
          for (const m of u.engineMeshes) if (m.visible !== on) m.visible = on;
        }
        const isPlayerFighter = u.id === world.possessedEntityId;
        const lights = EngineLight.lights(u);
        if (lights) {
          const mine = isPlayerFighter && u.isFighter;
          if (!u.sfWreck && !u.sfDoom && u.obj?.visible && u.engineAlive() && (!u.hyper || u.hyper.shown || u.hyper.fly) && !(u.hyper && slipHides(u, u.x, u.y)) && shotShown(u.x, u.y, u.z || 0, (u.visualRadius || 50) * 2)) {
            const asked = mine && this.chase?.on && this.chase.mfdState?.fighter === u ? this.chase.mfdState : null;
            engines.add(u, { own: mine, asked, burn: u.isFighter ? (mine || !u.hyper ? burnShare(u) : +!!u.hyper.fly) : 1, flare: u.hyper ? engineFlare(u) : u.retreatFlight ? 1 : 0 });
          }
          if (!u.sfGlowOff) hideGlow(u);
        }
        const flare = u.hyper && world.starfighterMode ? engineFlare(u) : 0;
        // (in the starfighter modes, not on a ship whose model lights its own engines: the two would show as a double glow;
        // nor on one out of view)
        if (
          u.isMobile &&
          (!isJumping(u) || flare > 0 || (world.starfighterMode && u.hyper.shown && slipOf(u))) &&
          u.engineGlows.length &&
          !lights &&
          !effects?.engineFlames &&
          !u.sfWreck &&
          !(u.isFighter && world.possessedEntityId && u.id === world.possessedEntityId) &&
          !(world.starfighterMode && (ownEngineGlow(u) || !shotShown(u.x, u.y, u.z || 0, (u.visualRadius || 50) * 4)))
        ) {
          const thrust = (u.retreatFlight || flare ? 1 : 0.55 + 0.45 * Math.min(1, u.speed / (u.maxSpeed || 1))) * (1 + 1.8 * flare);
          const V = u.view || u,
            c = Math.cos(V.heading),
            s = Math.sin(V.heading),
            ro = V.roll || 0,
            cro = Math.cos(ro),
            sro = Math.sin(ro),
            pit = V.pitch || 0,
            cpi = Math.cos(pit),
            spi = Math.sin(pit);
          for (const g of u.engineGlows) {
            if (g.hp && !g.hp.alive) continue;
            const l = g.local,
              size = Math.max(6, u.visualRadius * 0.16) * g.size * thrust;
            const ly = l.y * cro + l.z * sro,
              rz = l.z * cro - l.y * sro,
              lx = pit ? l.x * cpi - rz * spi : l.x,
              lz = pit ? l.x * spi + rz * cpi : rz;
            if (u.hyper && slipHides(u, u.x + c * lx - s * ly, u.y + s * lx + c * ly)) continue;
            sp.add(u.x + c * lx - s * ly, u.y + s * lx + c * ly, u.z + lz, size, 0.45, 0.65, 1, 0.9);
          }
        }
        if (hurt && u.isFighter && !u.hyper && u !== flown)
          hurt.see(u, (u.x - cpos.x) ** 2 + (u.y - cpos.y) ** 2 + ((u.z || 0) - cpos.z) ** 2);
        if ((u.sfWear !== undefined || u.sfNozzleFires) && shotShown(u.x, u.y, u.z || 0, (u.visualRadius || 50) * 1.5)) drawWear(u, world.starfighterMode.time, world.time, dt, cam.position, this);
        if (!u.smokingPoints) continue;
        for (const hp of u.hardpoints) {
          if (hp.alive || !hp.smoke) continue;
          if (Math.random() < dt * 5) {
            hp.worldPos(_w);
            this.spawnParticle(
              _w.x,
              _w.y,
              _w.z + 3,
              (Math.random() - 0.5) * 12,
              (Math.random() - 0.5) * 12,
              14 + Math.random() * 10,
              7,
              14,
              0.9,
              1,
              0.5,
              0.15,
              0.55
            );
          }
        }
      }
    }
    engines?.end();
    hurt?.end(world.time, dt, sp, this.puff, this.sfFx?.on ? this.sfFx.air : null);
    if (flown && !flown.hyper && this.chase?.on && !(this.chase.hyperFrac > 0.01)) drawDust(sp, cpos, flown, 1);
    if (world?.starfighterMode) endHyperFx(sp, bolts, lit, cam.position, this.scene);
    if (world?.starfighterMode) this.stepIdlers(dt, cam);
    else for (const a of this.idlers) a.step(dt);
    for (const inst of this.sceneryBillboards) updateBillboards(inst, cam, !!world?.starfighterMode);
    if (world?.wrecks) (this.wreckView ||= new WreckView(this)).update(world);
    if (this.clones.length) this.updateClones(dt);
    const pulls = (this.pulls ||= []),
      superLasers = (this.superLaserList ||= []);
    pulls.length = 0;
    superLasers.length = 0;
    if (world)
      for (const b of world.beams) {
        const a = b.a,
          t = b.b;
        if (a.obj && !a.obj.visible) continue;
        const tz = (t.z ?? 0) + (t.type ? (t.type._rtz ??= t.type.num('Ranged_Target_Z_Adjust', 0)) : 0),
          bone = b.bone && a.model && a.model.bone ? a.model.bone(b.bone) : null,
          from = bone
            ? beamOrigin(a, bone, _beamFrom)
            : _beamFrom.set(a.x, a.y, (a.z ?? 0) + (b.bone || b.kind ? 0 : (a.height || 0) * 0.3));
        if (b.kind === 'tractor') {
          pulls.push({ a, b: t, age: b.age, from: from.clone(), to: new THREE.Vector3(t.x, t.y, tz) });
          continue;
        }
        if (b.kind === 'superlaser') {
          const look = superLaserLook(a);
          if (look?.texture) superLasers.push({ from: from.clone(), to: new THREE.Vector3(t.x, t.y, tz), width: b.width, color: b.color, age: b.age, ...look });
          continue;
        }
        bolts.add(
          from.x,
          from.y,
          from.z,
          t.x,
          t.y,
          tz,
          b.width * (0.8 + Math.random() * 0.4),
          b.color[0],
          b.color[1],
          b.color[2]
        );
        sp.add(t.x, t.y, tz, b.width * 2.2, b.color[0], b.color[1], b.color[2], 0.7);
        if (lit) lit.add(t.x, t.y, tz, SPACE_BOLT.beam * zk, b.color[0], b.color[1], b.color[2], SPACE_BOLT.power, 1, (cpos.distanceTo(_boltAt.set(t.x, t.y, tz)) * SPACE_BOLT.camK + SPACE_BOLT.beamLag) ** 2);
      }
    if (lit) lit.end();
    else clearBolts();
    if (pulls.length || this.tractor) (this.tractor ||= new TractorBeams(this.scene)).update(dt || 0, pulls, cam);
    if (superLasers.length || this.superLasers) (this.superLasers ||= new SuperLaserBeams(this.scene)).update(superLasers, cam);
    if (this.sfFx) drawHeroFx(this, world, cpos);
    effects?.end();
    if (world) {
      this.distantBattle?.step(dt || 0);
      this.groundView?.step(dt || 0);
    }
    sp.end();
    if (this.sfFx) this.drawSfFx(world, dt, cpos);
    this.ownSprites.end();
    bolts.end();
    pills.end();
    kites.end();
    this.shotModels.end();
    diag.lap('scene update');
    this.fxParticles.update(dt, this.camera);
    diag.lap('particles');

    if (world) this.updateFog(world, dt || 0.016);
    diag.lap('fog');
    for (const sky of this.skydomes) sky.root.position.copy(cam.position);
    this.draw(world, this.renderer, dt);
    if (photoMode.isOn) photoMode.restore();

    const g = this.ctx;
    g.clearRect(0, 0, this.width, this.height);
    if (drawOverlay) drawOverlay(g);
    let tn = 0;
    g.font = 'bold 13px "Segoe UI", sans-serif';
    g.textAlign = 'center';
    for (const t of this.texts) {
      t.age += dt;
      if (t.age > 1.6) continue;
      this.project(t.x, t.y, t.z, _s);
      if (!_s.behind) {
        g.globalAlpha = 1 - t.age / 1.6;
        g.fillStyle = t.color;
        g.fillText(t.text, _s.x, _s.y - 20 - t.age * 22);
      }
      this.texts[tn++] = t;
    }
    this.texts.length = tn;
    g.globalAlpha = 1;
    diag.lap('overlay');
  }

  draw(world, r, dt) {
    // (the render worker two frames behind: this frame is not sent, so that the page never runs ahead of it)
    if (r.isMirror && r.behind()) {
      r.skip();
      return;
    }
    this.updateSfBackdrop(world, dt, r);
    const cam = this.camera;
    r.autoClear = false;
    if ('antialias' in r) r.antialias = gfx.aa !== false;
    r.gpuLabel = 'shadows';
    this.updateShadows(world, r);
    diag.lap('shadows');
    refreshModEffects();
    if (world) this.groundView?.drawMirrors(r);
    if (world) this.fieldClouds?.frame(r, cam);
    if (world) this.fieldRocks?.frame(world.time);
    this.spaceSky?.frame(r, cam, this.height * this.renderer.getPixelRatio());
    const post = this.post;
    post.r = r;
    useGrade(post, !!world && extraFxOn());
    if (photoMode.isOn) photoMode.effectsFor(post, r, this.width, this.height);
    const offscreen = post.begin();
    r.clear();
    // (the sky's models are centred on the middle of the map, not on the camera: from near an edge its far side is further off)
    r.gpuLabel = 'sky';
    const skyFar = this.skyFar && this.skyFar + (world?.starfighterMode ? cam.position.length() : 0);
    // (Starfighter battles draw more layers over this one, the last of them with a depth of their own)
    const flown = !!world?.starfighterMode,
      hold = !flown && 'holdResolve' in r,
      held = hold && r.holdResolve;
    const drop = !flown && 'discardDepth' in r,
      dropped = drop && r.discardDepth;
    if (hold) r.holdResolve = true;
    if (drop) r.discardDepth = true;
    try {
      if (skyFar > cam.far) {
        const far = cam.far;
        cam.far = skyFar;
        cam.updateProjectionMatrix();
        r.render(this.bgScene, cam);
        cam.far = far;
        cam.updateProjectionMatrix();
      } else r.render(this.bgScene, cam);
    } finally {
      if (hold) r.holdResolve = held;
      if (drop) r.discardDepth = dropped;
    }
    r.clearDepth();
    r.gpuLabel = 'backdrop';
    if (this.backdrops) {
      // The backdrops (main.js placeScenery), with a near plane suited to their distance, behind everything else.
      // Its far plane takes in the whole of each, however far it reaches, so none is cut off as the view turns.
      const near = cam.near,
        far = cam.far;
      let reach = far;
      for (const b of this.backdropBalls) reach = Math.max(reach, cam.position.distanceTo(b.center) + b.radius);
      if (this.sfBackdropBall) reach = Math.max(reach, cam.position.distanceTo(this.sfBackdropBall.center) + this.sfBackdropBall.radius);
      cam.near = Math.max(near, BACKDROP_NEAR);
      cam.far = reach * 1.02;
      cam.updateProjectionMatrix();
      this.drawLayer(r, cam, BACKDROP_LAYER);
      cam.near = near;
      cam.far = far;
      cam.updateProjectionMatrix();
      r.clearDepth();
    }
    const pit = this.chase?.cockpit?.root,
      pitShown = !!pit?.visible && pit.parent === this.scene,
      pitNear = cam.near;
    if (pitShown) {
      pit.traverse(o => o.layers.set(COCKPIT_LAYER));
      if (pitNear < WORLD_NEAR) {
        cam.near = WORLD_NEAR;
        cam.updateProjectionMatrix();
      }
    }
    // The world is never drawn with a near plane closer than WORLD_NEAR (a hidden cockpit's or a cinematic camera's
    // close one would leave far ships flickering). The hull camera and the cinematic ones can sit on or close to the
    // pilot's own craft, so with them that craft is drawn alone after the world, on COCKPIT_LAYER with the close near
    // plane.
    const nearWorld = !pitShown && !!world && (flown || !!this.chase?.active) && pitNear < WORLD_NEAR,
      hullCam = nearWorld && ((this.chase?.hullBlend || 0) > 0.05 || !!this.chase?.mode?.startsWith('cine')),
      ownUnit = hullCam && world.possessedEntityId ? world.units.find(x => x.id === world.possessedEntityId) : null,
      ownObj = ownUnit && !ownUnit.dead && ownUnit.obj?.visible && ownUnit.obj.parent === this.scene ? ownUnit.obj : null;
    if (nearWorld) {
      cam.near = WORLD_NEAR;
      cam.updateProjectionMatrix();
    }
    if (ownObj) ownObj.visible = false;
    // (the own plumes go with the own craft's pass on the hull camera, else with the world's)
    const ownSp = this.ownSprites.mesh;
    ownSp.visible = this.ownSprites.count > 0;
    ownSp.layers.set(ownObj ? COCKPIT_LAYER : 0);
    r.gpuLabel = 'world';
    if (drop) r.discardDepth = true;
    if (world && !NO_INSTANCING) {
      for (const o of this.scene.children) if (!o.userData.ship && !isStill(o)) o.updateMatrixWorld();
      this.instances ||= new Instances(this.scene);
      this.instances.gpu = r === this.gpu ? r : null;
      this.instances.renderer = r;
      this.instances.camera = cam;
      this.instances.waitJumps = !!world.starfighterMode;
      this.instances.far = !!world.starfighterMode && this.farShips;
      this.instances.high = this.height * r.getPixelRatio();
      this.instances.collect(
        world.units,
        cam,
        unit => this.castsShadowInView(unit),
        unit => this.portalPlane(unit)
      );
      this.instances.hidden = this.instances.put.length;
      this.scene.matrixWorldAutoUpdate = false;
      r.render(this.scene, cam);
      this.scene.matrixWorldAutoUpdate = true;
      this.instances.restore();
    } else r.render(this.scene, cam);
    if (drop) r.discardDepth = dropped;
    if (nearWorld) {
      cam.near = pitNear;
      cam.updateProjectionMatrix();
      r.gpuLabel = 'own craft';
      if (ownObj) {
        ownObj.visible = true;
        ownObj.updateMatrixWorld(true);
        const masks = [];
        ownObj.traverse(o => {
          masks.push(o.layers.mask);
          o.layers.set(COCKPIT_LAYER);
        });
        r.clearDepth();
        const auto = this.scene.matrixWorldAutoUpdate;
        this.scene.matrixWorldAutoUpdate = false;
        this.drawLayer(r, cam, COCKPIT_LAYER);
        this.scene.matrixWorldAutoUpdate = auto;
        ownSp.layers.set(0);
        let i = 0;
        ownObj.traverse(o => {
          o.layers.mask = masks[i++];
        });
      }
    }
    r.gpuLabel = 'cockpit';
    if (pitShown) {
      r.clearDepth();
      // The cockpit keeps its size while speed and a boost widen the view of the world.
      const fov = cam.fov;
      cam.near = pitNear;
      if (world?.starfighterMode) cam.fov = PIT_FOV;
      cam.updateProjectionMatrix();
      const auto = this.scene.matrixWorldAutoUpdate;
      this.scene.matrixWorldAutoUpdate = false;
      this.drawLayer(r, cam, COCKPIT_LAYER);
      this.scene.matrixWorldAutoUpdate = auto;
      if (cam.fov !== fov) {
        cam.fov = fov;
        cam.updateProjectionMatrix();
      }
    }
    diag.lap('draw');
    r.gpuLabel = 'post';
    if (offscreen) post.end(cam);
    r.gpuLabel = 'flare';
    if (post.flare && !cam.userData.shipInterior)
      post.drawFlare(
        cam,
        this.sunPoint(cam),
        Math.max((this.chase?.inCockpit && this.chase.cockpit?.hidesSun?.()) || 0, +this.sunBlocked(world, cam), +!!this.spaceSky?.hidesSun),
        dt || 0.016
      );
    r.gpuLabel = null;
    if (photoMode.isOn) photoMode.finish();
    if (r.endFrame) r.endFrame();
    if (r.isMirror) r.flush();
    diag.lap('post');
  }

  async skinCompare(world) {
    const G = this.gpu;
    if (!G || !this.instances) return null;
    const C = this.instances.constructor;
    const shot = async () => {
      if (this.shadows) this.shadows.frame = 0;
      const p = G.readNext();
      this.draw(world, G, 0);
      return p;
    };
    const keep = C.skins;
    let a,
      a2,
      b,
      batched = 0;
    try {
      C.skins = true;
      await shot();
      a = await shot();
      batched = this.instances.list.filter(p => p.skinned).reduce((n, p) => n + p.n, 0);
      a2 = await shot();
      C.skins = false;
      await shot();
      b = await shot();
    } finally {
      C.skins = keep;
    }
    const diff = (p, q) => {
      let n = 0,
        max = 0;
      for (let i = 0; i < p.data.length; i += 4) {
        const d = Math.max(
          Math.abs(p.data[i] - q.data[i]),
          Math.abs(p.data[i + 1] - q.data[i + 1]),
          Math.abs(p.data[i + 2] - q.data[i + 2])
        );
        if (d) {
          n++;
          max = Math.max(max, d);
        }
      }
      return { differ: n, max };
    };
    window.SKIN_COMPARE = { batched: a, alone: b };
    return { size: [a.width, a.height], batchedVsBatchedAgain: diff(a, a2), batchedVsAlone: diff(a, b), batchedSkinned: batched };
  }

  async gpuCompare(world) {
    const G = this.gpu;
    if (!G) return null;
    const W = G.domElement.width,
      H = G.domElement.height;
    let gl = this.glCheck;
    if (!gl) {
      gl = this.glCheck = new THREE.WebGLRenderer({ ...glOptions(), preserveDrawingBuffer: true });
      gl.outputColorSpace = THREE.LinearSRGBColorSpace;
    }
    gl.setPixelRatio(G.getPixelRatio());
    gl.setSize(this.width, this.height, false);
    const ctx = gl.getContext();
    const readGL = () => {
      const px = new Uint8Array(W * H * 4),
        out = new Uint8Array(W * H * 4);
      ctx.readPixels(0, 0, W, H, ctx.RGBA, ctx.UNSIGNED_BYTE, px);
      for (let y = 0; y < H; y++) out.set(px.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4);
      return { width: W, height: H, data: out };
    };
    const draw = r => {
      if (this.shadows) this.shadows.frame = 0;
      this.draw(world, r, 0);
    };
    let a, b, c;
    try {
      draw(gl);
      draw(gl);
      a = readGL();
      const shot = G.readNext();
      draw(G);
      draw(gl);
      c = readGL();
      this.post.r = this.renderer;
      b = await shot;
    } finally {
      this.post.r = this.renderer;
    }
    const diff = (p, q) => {
      let n = 0,
        max = 0,
        sum = 0;
      const hist = new Array(9).fill(0),
        img = new Uint8Array(p.data.length);
      for (let i = 0; i < p.data.length; i += 4) {
        const d = Math.max(
          Math.abs(p.data[i] - q.data[i]),
          Math.abs(p.data[i + 1] - q.data[i + 1]),
          Math.abs(p.data[i + 2] - q.data[i + 2])
        );
        img[i + 3] = 255;
        if (!d) continue;
        n++;
        sum += d;
        max = Math.max(max, d);
        hist[Math.min(8, Math.ceil(Math.log2(d + 1)))]++;
        img[i + 1] = Math.min(255, 64 + d * 4);
      }
      return {
        differ: n,
        share: +(n / (p.data.length / 4)).toFixed(5),
        max,
        mean: n ? +(sum / n).toFixed(2) : 0,
        hist: hist.join(' '),
        img
      };
    };
    const d = diff(a, b),
      dc = diff(a, c);
    window.GPU_COMPARE = { webgl: a, webgpu: b, webglAgain: c, diff: d };
    const strip = x => {
      const { img, ...rest } = x;
      return rest;
    };
    return { size: [W, H], webglVsWebgpu: strip(d), webglVsWebgl: strip(dc), unsupported: Object.fromEntries(G.unsupported) };
  }
}

// Whether a craft belongs to the squadron the viewer is flying.
const isOwnJump = (u, world) => {
  if (u.hyper?.fly) return true;
  const pid = world.possessedEntityId;
  return pid != null && (u.id === pid || !!u.squad?.fighters.some(f => f.id === pid));
};

const _v = new THREE.Vector3(),
  _mEngine = new THREE.Matrix4(),
  _w = { x: 0, y: 0, z: 0 },
  _s = { x: 0, y: 0, behind: false };
const _nearBolt = {};
const SPACE_BOLT = { radius: 220, missile: 150, beam: 260, power: 1.4, blastMin: 200, blastScale: 4, blastTime: 0.45, blastPower: 2.4, hull: 60, zoomAt: 1500, zoomMax: 2.5, camK: 0.02, perHull: 2, beamLag: 120 },
  _boltAt = new THREE.Vector3(),
  hullGrid = { size: 1, cells: new Map() },
  boltPool = [],
  boltSeen = new Set(),
  boltUsed = new Map();
const _frustum = new THREE.Frustum(),
  _pm = new THREE.Matrix4(),
  _sphere = new THREE.Sphere(),
  _idleBox = new THREE.Box3(),
  _shotSphere = new THREE.Sphere(),
  _shotAt = new THREE.Vector3(),
  _shadowCentre = new THREE.Vector3(),
  _shadowPoint = new THREE.Vector3();
const _tq = new THREE.Quaternion(),
  _up = new THREE.Vector3(0, 0, 1),
  _tl = { x: 0, y: 0, z: 0 };
const _sq = new THREE.Quaternion(),
  _sr = new THREE.Quaternion(),
  _sX = new THREE.Vector3(1, 0, 0),
  _sY = new THREE.Vector3(0, 1, 0),
  _sZ = new THREE.Vector3(0, 0, 1);

mixin(Renderer, rendererMethods({ BACKDROP_LAYER, glowTex, boltTex, SpriteBatch, BoltBatch, sceneryWait, sceneryPhase, isOwnJump, _frustum, _sphere, _idleBox }));
