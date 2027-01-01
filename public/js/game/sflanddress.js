// The life of a land map under a Starfighter battle (sfland.js), as the land game shows it and with its own parts where
// they can be used as they are: its weather, with its sound and lightning; burns where shots, craft and buildings hit the
// ground; the sky in shining things; props that move, smoke or burn; its animals; and the raid's buildings as damaged as
// they are, with their wrecks. Drawing and sound only: every page does this for itself, and none of it is sent.
import * as THREE from 'three';
import { db } from '../gamedata.js';
import { getModelData, lighting, loadModel } from '../model.js';
import { loadALA, animName, AnimState } from '../ala.js';
import { basisOf } from '../particlesim.js';
import { renderSkyAtlas, clearSkyAtlas } from '../skyreflect.js';
import { gfx } from '../gfx.js';
import { loadLandTables } from './landtables.js';
import { Decals } from './landdecals.js';
import { Wildlife, isAmbient } from './landlife.js';
import { lightningState, stepLightning } from './weatherlightning.js';
import { tendBase } from './sflandraid.js';
import { ownBase } from './sflandbase.js';
import { fallOf, gunsAt } from './sflandsets.js';
import { landSolidOf } from './collmesh.js';
import { reskin } from './sflandskin.js';
import { sideColor, wearOut } from './sflandworn.js';
import { uncolorized } from './teamcolor.js';
import { smoulder } from './sflandfight.js';
import { BaseShield, shieldLook } from './sflandshield.js';
import { weatherLevel, weatherSound, weatherTime } from './sfweather.js';
import { LandWeather } from './sfweatherview.js';
import { SF_PREFS } from './sfprefs.js';

const DEG = Math.PI / 180;
// Props' own smoke and steam run within `on` of the view and stop past `off`, the `most` nearest of them; those that move
// do so within `move`.
const NEAR = { on: 2600, off: 3000, most: 36, move: 2600 };
// A mark on the ground is laid this far over it (units).
const OVER = 0.9;
const DecalBatch = Object.getPrototypeOf(Decals);
const _m = new THREE.Matrix4(),
  _p = new THREE.Vector3();

// The land game's marks have no haze of their own: ours fade as the air between thickens (its twin: gpu/programs-sf.js).
function hazed(m) {
  m.userData.hazed = true;
  m.uniforms.fogRange = lighting.fogRange;
  m.vertexShader = m.vertexShader
    .replace('void main() {', 'uniform vec2 fogRange;\n  void main() {')
    .replace('vLook = look;', 'vLook = look; float hz = fogRange.y > 0.0 ? clamp((fogRange.y - distance(cameraPosition, (modelMatrix * instanceMatrix * vec4(position, 1.0)).xyz)) / max(1.0, fogRange.y - fogRange.x), 0.0, 1.0) : 1.0; vLook.x *= hz * hz;');
}

// The land game's marks, on this ground instead of a map's own grid.
function onLand(land) {
  const n = { x: 0, y: 0, z: 1 };
  return function (i, x, y, w, h, angle) {
    land.normalAt(x, y, n);
    const bare = land.heightAt(x, y),
      deck = land.deckAt(x, y),
      z = bare + deck;
    // (it is flat, the ground is not: laid over the highest of what it covers, and smaller where that would show)
    let k = 1,
      up = 0;
    for (; ; k *= 0.7) {
      up = 0;
      const r = (Math.max(w, h) * k) / 4;
      for (let gx = -2; gx < 3; gx++) for (let gy = -2; gy < 3; gy++) up = Math.max(up, land.heightAt(x + gx * r, y + gy * r) - bare + (n.x * gx * r + n.y * gy * r) / n.z);
      if (up < 2.2 || k < 0.3) break;
    }
    // (on one of the base's floors it stays, or nearly, within its edge)
    for (; deck && k > 0.5; k *= 0.85) {
      const r = Math.max(w, h) * k * 0.35;
      let out = false;
      for (let a = 0; a < 6.2; a += 0.785) out ||= !land.deckAt(x + r * Math.cos(a), y + r * Math.sin(a));
      if (!out) break;
    }
    this.up.set(n.x, n.y, n.z);
    this.q.setFromUnitVectors(this.Z, this.up).multiply(this.qz.setFromAxisAngle(this.Z, angle));
    this.mesh.setMatrixAt(i, this.m.compose(this.p.set(x, y, z + Math.min(up, 2.2) + OVER), this.q, this.s.set(w * k, h * k, 1)));
  };
}

export class LandDress {
  // `root` takes what is drawn.
  constructor(renderer, world, land, root) {
    this.renderer = renderer;
    this.fx = renderer.fxParticles;
    this.world = world;
    this.land = land;
    this.root = root;
    this.sky = { left: 5, wait: 0 };
    this.flash = lightningState();
    this.moving = [];
    this.smoking = [];
    this.wrecks = [];
    this.nextSound = null;
  }

  async ready() {
    const { land } = this;
    // (now, not with the battle's first step: it came a moment after the base it stands over)
    if (land.dome) this.shield = new BaseShield(land, this.root, await shieldLook(land.standing[0]?.faction));
    this.tables = await loadLandTables().catch(() => null);
    if (land.weather) this.weather = new LandWeather(this.renderer, this.world, land, this.root);
    // the marks
    const at = { terrain: null, tables: this.tables, time: 0 };
    this.marks = new Decals(at, this.root);
    this.marks.seat = onLand(land);
    this.marks.colors = new DecalBatch(at, this.root, true);
    this.marks.colors.seat = this.marks.seat;
    for (const b of [this.marks, this.marks.colors]) hazed(b.mesh.material);
    this.marksOf = at;
    await this.props();
    await this.animals();
    await this.base();
  }

  // The props that move by themselves, and those with smoke, steam or lights of their own.
  async props() {
    const kinds = new Map();
    for (const o of this.land.things.list) {
      let k = kinds.get(o.file);
      if (!k) {
        const inst = await loadModel(o.file).catch(() => null),
          idle = inst && o.type.behaviors && /\bIDLE\b/i.test(o.type.str('Behavior') + ' ' + o.type.str('LandBehavior')) ? await Promise.resolve(loadALA(animName(o.file, 'IDLE'))).catch(() => null) : null;
        inst?.root.updateMatrixWorld(true);
        // (a girder's dust and sparks are for a building going up: those here are long finished)
        // (a vehicle that stands in a base has those of its own end, and its dust)
        // (nor has one of the game's own that a remake has standing about: sfremake.js)
        const fx = (/vehicle/i.test(o.type.tag) || o.type.str('SF_Still') ? [] : inst?.proxies || []).filter(p => !p.hidden && !/engine|girder/i.test(p.name) && !/_ALT[1-9]/i.test(p.name) && !/_ALT[1-9]/i.test(p.bone.name));
        for (const p of fx) this.fx.state(p.name);
        kinds.set(o.file, (k = { idle, fx }));
      }
      if (k.idle) {
        const inst = await loadModel(o.file),
          holder = new THREE.Group();
        holder.add(inst.root);
        holder.matrixAutoUpdate = false;
        holder.matrix.fromArray(o.m);
        for (const [name, mesh] of inst.meshByName) if (/SHADOW|COLLISION|STEALTH/i.test(name)) mesh.visible = false;
        this.root.add(holder);
        o.moves = true;
        this.moving.push({ x: o.x, y: o.y, holder, anim: new AnimState(inst, k.idle, { loop: true, speed: o.type.num('Idle_Anim_00_Rate_Mod', 1), time: Math.random() * k.idle.duration }) });
      }
      for (const p of k.fx) {
        _m.fromArray(o.m).multiply(p.bone.matrixWorld);
        this.smoking.push({ name: p.name, x: _m.elements[12], y: _m.elements[13], z: _m.elements[14], scale: o.scale, basis: basisOf(_m.elements), sys: null });
      }
    }
  }

  // The land game's animals (landlife.js), on this ground: they keep off its water.
  async animals() {
    const { land } = this,
      flat = { size: 3, heights: new Float32Array(9) },
      open = (x, y) => Math.abs(x) < land.halfX + 400 && Math.abs(y) < land.halfY + 400 && (land.water === null || land.heightAt(x, y) > land.water + 2);
    this.life = new Wildlife({ terrain: flat, units: [], isOpen: open, clear: () => true }, this.root, false);
    for (const o of land.objects) {
      const T = o.type,
        p = land.place(o.pos[0], o.pos[1]);
      // (a desert's dust devils are cones of light: over sunlit sand they burn out to white)
      if (/dust_devil/i.test(T.name)) continue;
      if (isAmbient(T)) await this.life.add(T, p.x, p.y, o.rot[2] * DEG, o.scale || 1);
      else if (T.has('Spawned_Indigenous_Units_Type')) {
        const kinds = T.list('Spawned_Indigenous_Units_Type').map(n => db.type(n)),
          r = T.num('Spawn_Indigenous_Units_Radius', 80);
        if (!kinds.length || !kinds.every(t => t && isAmbient(t))) continue;
        for (let i = 0, n = Math.min(12, T.num('Spawned_Indigenous_Units_Quantity', 6)); i < n; i++)
          await this.life.add(kinds[i % kinds.length], p.x + (Math.random() - 0.5) * r, p.y + (Math.random() - 0.5) * r, Math.random() * 6.28);
      }
    }
  }

  // The raid's buildings as models with all their states of damage (land.standing, kept by sflandraid.js tendBase): shown
  // instead of the battle's own once they are damaged.
  async base() {
    for (const s of this.land.standing || []) {
      const owner = this.world.players.find(p => p.team.factionName === s.faction),
        inst = await loadModel(s.type.str('Space_Model_Name'), { teamColor: owner?.color || null, alts: true }).catch(() => null);
      if (!inst) continue;
      await reskin(inst.root, ownBase(s.faction)?.skins, ownBase(s.faction)?.paints);
      const holder = new THREE.Group();
      holder.add(inst.root);
      holder.position.set(s.x, s.y, s.z);
      holder.quaternion.setFromAxisAngle(new THREE.Vector3(0, 0, 1), s.heading + Math.PI / 2);
      holder.scale.setScalar(s.type.num('Scale_Factor', 1));
      holder.visible = false;
      for (const [name, mesh] of inst.meshByName) if (/SHADOW|COLLISION|GIRDER|BLAST|MUZZLE|STEALTH|_SHD_/i.test(name)) {
          mesh.visible = false;
          mesh.userData.hiddenByDefault = true;
        }
      this.root.add(holder);
      holder.updateMatrixWorld(true);
      const fx = inst.proxies
        .filter(p => !/engine/i.test(p.name))
        .map(p => ({ name: p.name, alt: +(/_ALT(\d)/i.exec(p.name) || /_ALT(\d)/i.exec(p.bone.name) || [0, -1])[1], bone: p.bone, sys: null }))
        .filter(p => p.alt > 0);
      for (const p of fx) this.fx.state(p.name);
      const w = { s, inst, holder, fx, shown: 0, obj: holder, x: s.x, y: s.y, z: s.z, visualRadius: 220 };
      this.wear(w, inst.root);
      this.wrecks.push(w);
    }
  }

  // Building `w` (one of this.wrecks) under `root` as worn as all of them are, with the ground it stands on up its foot.
  // (one that grows is no plates and paint)
  wear(w, root) {
    const { s } = w,
      { land } = this;
    if (ownBase(s.faction)?.grown) return;
    const scale = s.type.num('Scale_Factor', 1),
      box = landSolidOf(getModelData(s.type.str('Space_Model_Name')))?.box;
    w.foot ||= land.footings?.find(f => Math.hypot(f.x - s.x, f.y - s.y) < 6);
    w.soil ||= { value: new THREE.Color(0.3, 0.27, 0.22) };
    wearOut(root, {
      soil: w.soil,
      z: s.z,
      tall: (box?.[5] || 60) * scale,
      scale,
      wet: land.weather?.kind === 'rain' ? 1 : 0,
      scheme: uncolorized(s.type, s.faction),
      mark: sideColor(s.faction),
      kind: gunsAt(this.land, s.stage) ? 1 : 2
    });
  }

  // How each of them looks now, and the shield.
  tend(dt) {
    const was = this.land.dome?.up;
    tendBase(this.world);
    if (this.shield) {
      this.shield.frame(dt);
      if (was && !this.land.dome.up && this.told) this.shieldGone();
      this.told = true;
    }
    for (const w of this.wrecks) {
      if (w.foot?.earth && !w.soiled) w.soiled = w.soil.value.setRGB(...w.foot.earth);
      const { s } = w,
        // (a gun has no such models: it is gone, but for its smoke)
        own = !!s.wreck || (!!w.inst.alts?.[s.alt] && s.alt > 0);
      w.holder.visible = own;
      // (a destroyed gun's cables would end in its crater)
      if (s.gone && !w.cut && this.land.cables) {
        w.cut = true;
        for (const c of this.land.cables) if (Math.hypot(c.userData.gun[0] - s.x, c.userData.gun[1] - s.y) < 20) c.visible = false;
      }
      if (s.unit?.model) {
        if (w.worn !== s.unit.model) {
          w.worn = s.unit.model;
          const { obj } = s.unit;
          reskin(obj, ownBase(s.faction)?.skins, ownBase(s.faction)?.paints).then(() => this.wear(w, obj));
          this.shine?.hold(obj);
        }
        s.unit.model.root.visible = !own;
        // (the scaffold a building goes up in is part of its model, and some mods' has nothing of its own to hide it)
        w.scaffold ||= [...(s.unit.model.meshByName || [])].filter(([name]) => /GIRDER/i.test(name)).map(e => e[1]);
        for (const m of w.scaffold) m.visible = false;
      }
      if (s.unit && !s.unit.ownFx) {
        // (their fire and smoke come from here, by how damaged they are)
        s.unit.ownFx = true;
        if (s.unit.proxies) s.unit.proxies = s.unit.proxies.filter(p => !p.damage);
      }
      // (buildings with no models of their damage burn by it, as ships do: sfdamage.js drawWear)
      if (s.unit && !s.unit.dead && fallOf(this.land, s) && !w.inst.alts?.[1]?.length) {
        const worn = Math.max(0, 1 - s.unit.health / s.unit.maxHealth);
        s.unit.sfWear = worn > 0.2 ? [worn, worn, 1] : undefined;
      }
      if (s.wreck && w.lies === undefined) this.lay(w);
      const at = s.gone ? 3 : s.alt;
      if (w.shown === at) continue;
      w.shown = at;
      w.inst.alts?.forEach((list, k) => list?.forEach(m => (m.visible = k === s.alt && !m.userData.hiddenByDefault)));
      if (s.gone) this.mark(gunsAt(this.land, s.stage) ? 'Large_Explosion_Land' : 'Huge_Explosion_Land', s.x, s.y);
      const most = Math.max(0, ...w.fx.map(p => p.alt));
      for (const p of w.fx) {
        const on = p.alt === Math.min(at, most);
        if (!on) {
          p.sys?.release();
          p.sys = null;
        } else if (!p.sys) {
          p.bone.getWorldPosition(_p);
          const { x, y, z } = _p;
          p.sys = this.fx.spawn(p.name, f => ((f.x = x), (f.y = y), (f.z = z)), { scale: w.holder.scale.x, basis: basisOf(p.bone.matrixWorld.elements) });
        }
      }
    }
  }

  // A building that has no wreck of its own lies as sflandraid.js has it, black from its fire.
  lay(w) {
    w.lies = this.world.time;
    w.holder.matrixAutoUpdate = false;
    w.holder.matrix.fromArray(w.s.wreck);
    const burnt = new Map();
    w.holder.traverse(o => {
      const m = o.material;
      if (!m?.uniforms?.tint || m.userData.additive) {
        // (nor does any light of it still shine)
        if (m) o.visible = false;
        return;
      }
      if (!burnt.has(m)) {
        const b = m.clone();
        b.uniforms = { ...m.uniforms, tint: { value: new THREE.Vector4(0.035, 0.03, 0.028, 0.72) } };
        b.userData = m.userData;
        burnt.set(m, b);
      }
      o.material = burnt.get(m);
    });
    w.holder.updateMatrixWorld(true);
    const box = landSolidOf(getModelData(w.s.type.str('Space_Model_Name')))?.box,
      p = new THREE.Vector3();
    w.fires = !box ? [] : [0.18, -0.24, 0.34, -0.05].map((k, i) => {
      p.set((box[0] + box[3]) / 2 + (box[3] - box[0]) * (i % 2 ? 0.16 : -0.14), (box[1] + box[4]) / 2 + (box[4] - box[1]) * k, box[5] * 0.42).applyMatrix4(w.holder.matrixWorld);
      return { x: p.x, y: p.y, z: p.z, heading: 0.7, size: (i ? 13 : 20) + 3 * i, p: 0.13 + i * 0.21 };
    });
  }

  // Their fires, with the frame's others.
  burning(fx, eye) {
    for (const w of this.wrecks) if (w.lies !== undefined) for (const f of w.fires) smoulder(fx, f, this.world.time, eye, 210);
  }

  // The shield's fall: heard across the battle, and told by the pilot's officer.
  shieldGone() {
    const D = this.land.dome,
      ours = this.land.standing[0]?.faction === this.world.viewer?.team?.factionName,
      who = globalThis.game?.ui?.announcer?.();
    this.renderer.explosion(D.x, D.y, D.z + D.r * 0.6, 160, true);
    this.world.audio?.play?.('Unit_Star_Destroyer_Death_SFX');
    if (who) this.world.audio?.play?.(`${who}_${ours ? '' : 'ENEMY_'}BASE_SHIELD_OFFLINE`);
  }

  // Something of `size` across burns the ground at (x, y); a shot, when it has none.
  burn(x, y, size = 0) {
    if (this.land.water !== null && this.land.heightAt(x, y) < this.land.water) return;
    if (!size) this.marks.surface('EXPLOSION_SCORCH_MARK_TINY', x, y, 0, 'default');
    else this.mark(size < 45 ? 'Small_Explosion_Land' : size < 130 ? 'Large_Explosion_Land' : 'Huge_Explosion_Land', x, y);
  }

  // The burn explosion `name` leaves (as landdecals.js scorch, which asks a map's own grid what the ground is).
  mark(name, x, y) {
    const burn = db.type(name)?.str('Explosion_Scorch_Mark');
    if (burn) this.marks.surface(burn, x, y, 0, 'default');
  }

  frame(dt, r) {
    const { world, renderer } = this,
      eye = renderer.camera.position,
      now = performance.now();
    // the sky, for what shines (a few times over, as its textures come in)
    if (this.sky.left > 0 && now > this.sky.wait && renderer.bgScene.children.length) {
      this.sky.left--;
      this.sky.wait = now + 1000;
      renderSkyAtlas(r, renderer.bgScene);
    }
    this.marksOf.time = world.time;
    this.marks.update();
    this.tend(dt);
    const near2 = (o, d) => (o.x - eye.x) ** 2 + (o.y - eye.y) ** 2 < d * d;
    for (const o of this.moving) if ((o.holder.visible = near2(o, NEAR.move))) o.anim.step(dt);
    if (dt > 0) {
      this.life.update(dt, { x: eye.x, y: eye.y, r: NEAR.move });
      for (const c of this.life.list) {
        const on = near2(c, NEAR.move);
        c.holder.visible = on;
        if (on) c.holder.position.z = this.land.groundAt(c.x, c.y) + c.lift;
      }
    }
    if (now > (this.look || 0)) {
      this.look = now + 400;
      let n = 0;
      for (const p of this.smoking) p.d = Math.hypot(p.x - eye.x, p.y - eye.y);
      this.smoking.sort((a, b) => a.d - b.d);
      for (const p of this.smoking) {
        const on = gfx.particle > 0.3 && n < NEAR.most && p.d < (p.sys ? NEAR.off : NEAR.on);
        if (on) {
          n++;
          p.sys ||= this.fx.spawn(p.name, f => ((f.x = p.x), (f.y = p.y), (f.z = p.z)), { scale: p.scale, basis: p.basis });
        } else if (p.sys) {
          p.sys.release();
          p.sys = null;
        }
      }
    }
    if (this.weather) this.storm(dt);
  }

  // The weather (sfweatherview.js), with the land game's own sounds of it and its lightning.
  storm(dt) {
    const W = this.land.weather,
      name = weatherSound(W.kind),
      level = weatherLevel(weatherTime(this.world)),
      audio = this.world.audio;
    const heard = list => (list || []).filter(e => e.weather === name && level >= e.from).sort((a, b) => b.from - a.from)[0],
      T = this.tables?.weatherAudio;
    this.land.weatherLoop = heard(T?.loops)?.event || '';
    const once = heard(T?.now);
    if (once && dt > 0) {
      const wait = () => once.lo + Math.random() * (once.hi - once.lo);
      if ((this.nextSound = (this.nextSound ?? wait()) - dt) <= 0) {
        audio?.play?.(once.event);
        this.nextSound = wait();
      }
    }
    const was = !!this.flash.light,
      light = stepLightning(this.flash, W.thunder, dt);
    this.weather.frame(dt, light ? light.strength : 0);
    if (light) {
      lighting.fillDir2.value.set(...light.dir);
      lighting.fillColor2.value.setScalar(light.strength * SF_PREFS.flash);
    } else if (was) lighting.fillColor2.value.setRGB(0, 0, 0);
  }

  dispose() {
    clearSkyAtlas();
    this.land.weatherLoop = '';
    this.weather?.dispose();
    for (const p of this.smoking) p.sys?.release();
    for (const w of this.wrecks) for (const p of w.fx) p.sys?.release();
    lighting.fillColor2.value.setRGB(0, 0, 0);
  }
}
