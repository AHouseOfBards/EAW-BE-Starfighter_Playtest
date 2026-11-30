// Space Battlefront 6DoF player flight physics, exact 3D mesh collision response,
// S-Foil / ability sync, and wingman tactical escort & formation logic.
// Extracted from sim.js so vanilla RTS simulation code stays clean and upstream-friendly.

import { crash } from './sfcrash.js';
import * as THREE from '../../vendor/three/build/three.module.js';
import { useAbility } from './abilities.js';
import { wrapAngle as wrapAngleShared } from './fighterflight.js';
import {
  evaluateFotGFlightAI,
  findLocalDogfightTarget,
  findThreatFor,
  formationOffset,
  shipRoleProfile,
  SHIP_ROLE
} from './fotgflightai.js';
import { starfighterCapabilities } from './starfighterdefs.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
// The piloted craft's own soft altitude leash, widened with the AI's for a Fleet Battle (setPlayerZLeash).
let Z_LEASH_MIN = -340;
let Z_LEASH_MAX = 360;
export function setPlayerZLeash(wide = 0) {
  Z_LEASH_MIN = wide ? -wide : -340;
  Z_LEASH_MAX = wide ? wide : 360;
}

const _bfEuler = new THREE.Euler(0, 0, 0, 'ZXY');
const _bfDq = new THREE.Quaternion();
const _bfTgtQ = new THREE.Quaternion();
const _bfFwd = new THREE.Vector3();
const _bfTan = new THREE.Vector3();

export function stepBattlefrontFlight(world, u, dt, ctx) {
  const { D, s, lead, st, top, low, gzBase } = ctx;
  let { k, gx, gy, gz, want, fireAt, loopAllowed, modeTag } = ctx;
  const isPlayer = !s || u === lead;

  if (isPlayer) {
    if (world.setPossessed) world.setPossessed(u.player, u.id);
    else world.possessedEntityId = u.id;
    const caps = starfighterCapabilities(u);
    const phys = caps.profile;
    const tNorm = (clamp(D.throttle, -1, 1) + 1) * 0.5;
    const effectiveSFoilsClosed = caps.hasSFoils && D.sFoils === false;

    // Class-dependent minimum combat speed (no 0-speed space hovering, even under Ion/Tractor Beam speed debuffs.):
    // Interceptors ~28%, standard fighters ~24%, heavy bombers/gunships ~20%.
    const minFrac = phys.minSpeedFrac ?? (phys.damp <= 0.21 ? 0.28 : phys.damp <= 0.29 ? 0.24 : 0.2);
    const effTop = Math.max((u.maxSpeed || 120) * 0.45, top || 0);
    const maxPace = effTop * phys.speedScale;
    const minPace = maxPace * minFrac;
    let pace = minPace + (maxPace - minPace) * tNorm;
    if (effectiveSFoilsClosed) {
      pace *= 1.25;
      k = Math.max(k, 1.25);
    }

    // Smooth afterburner ramp-up and coast-down (prevents instant forward/back jump).
    const boostTarget = D.boost ? 1 : 0;
    const boostRate = D.boost ? 1.1 : 0.75;
    st.boostBlend = (st.boostBlend || 0) + (boostTarget - (st.boostBlend || 0)) * Math.min(1, dt * boostRate);
    if (st.boostBlend > 0.005) {
      const bScale = 1 + 0.45 * st.boostBlend;
      pace *= bScale;
      k = Math.max(k, bScale);
    }

    if (st.prevSFoils === undefined) st.prevSFoils = !effectiveSFoilsClosed;
    else if (caps.hasSFoils && st.prevSFoils !== !effectiveSFoilsClosed) {
      const wantLock = effectiveSFoilsClosed;
      const group = s ? s.fighters : [u];
      for (const f of group) {
        if (f.dead) continue;
        if (f.fstate) f.fstate.prevSFoils = !wantLock;
        const hasSpoiler = f.abilities?.some(a => a.def.kind === 'SPOILER_LOCK');
        if (hasSpoiler) {
          const isLocked = f.abilities.some(a => a.active && a.def.kind === 'SPOILER_LOCK');
          if (isLocked !== wantLock) useAbility(world, f, 'SPOILER_LOCK', wantLock);
        }
      }
    }

    // Quaternion 6DoF player flight physics with Squadrons-style throttle sweet spot & per-ship damping.
    const sweet = 1.2 - 0.3 * Math.min(1, Math.abs(tNorm - 0.58) / 0.42);
    const boostTurnScale = (st.boostBlend || 0) > 0.05 ? 1 - 0.18 * st.boostBlend : 1;
    const agil = sweet * boostTurnScale;
    const dampK = Math.min(1, dt / phys.rotDamp);
    const rollDampK = Math.min(1, dt / phys.rollDamp);
    const targetYawVel = -clamp(D.turn, -1, 1) * phys.yawRate * agil;
    const targetPitchVel = clamp(D.pitch || 0, -1, 1) * phys.pitchRate * agil;
    st.rotVelYaw = (st.rotVelYaw || 0) + (targetYawVel - (st.rotVelYaw || 0)) * dampK;
    st.rotVelPitch = (st.rotVelPitch || 0) + (targetPitchVel - (st.rotVelPitch || 0)) * dampK;

    const q = (st.quat ||= new THREE.Quaternion().setFromEuler(
      _bfEuler.set(-(u.pitch || 0), u.roll || 0, u.heading + Math.PI / 2, 'ZXY')
    ));
    if (D.level) {
      _bfEuler.setFromQuaternion(q, 'ZXY');
      _bfTgtQ.setFromEuler(_bfEuler.set(0, 0, _bfEuler.z, 'ZXY'));
      const dot = clamp(Math.abs(q.dot(_bfTgtQ)), 0, 1);
      const ang = 2 * Math.acos(dot);
      if (ang > 0.004) {
        const maxRate = Math.min(phys.rollRate * 0.72, phys.pitchRate * 0.95);
        const ease = Math.min(1, ang * 1.6 + 0.22);
        const step = Math.min(ang, maxRate * ease * dt);
        q.slerp(_bfTgtQ, step / ang);
      } else {
        q.copy(_bfTgtQ);
      }
      st.rotVelYaw *= 0.88;
      st.rotVelPitch *= 0.88;
      st.rotVelRoll *= 0.85;
    } else {
      if (Math.abs(D.roll || 0) > 0.05) {
        const targetRollVel = clamp(D.roll, -1, 1) * phys.rollRate;
        st.rotVelRoll = (st.rotVelRoll || 0) + (targetRollVel - (st.rotVelRoll || 0)) * rollDampK;
      } else {
        st.rotVelRoll = (st.rotVelRoll || 0) * (1 - rollDampK);
      }
      _bfDq.setFromEuler(_bfEuler.set(-st.rotVelPitch * dt, st.rotVelRoll * dt, st.rotVelYaw * dt, 'ZXY'));
      q.multiply(_bfDq).normalize();
    }

    _bfEuler.setFromQuaternion(q, 'ZXY');
    const h = wrapAngleShared(_bfEuler.z - Math.PI / 2);
    const p = -_bfEuler.x;
    const poleFlip = Math.abs(wrapAngleShared(h - u.heading)) > Math.PI * 0.65;
    const targetBank = Math.abs(D.roll || 0) > 0.05 ? 0 : clamp(st.rotVelYaw * 0.28, -0.35, 0.35);
    st.turnBank = (st.turnBank || 0) + (targetBank - (st.turnBank || 0)) * Math.min(1, dt * 6);
    const r = wrapAngleShared(_bfEuler.y + st.turnBank);
    st.battlefrontRoll = r;

    _bfFwd.set(0, -1, 0).applyQuaternion(q);
    // Natural turn-speed bleed: tighter pitch/yaw maneuvers smoothly bleed speed (never below class min cruise).
    const turnLoad = Math.min(1, Math.hypot((st.rotVelYaw || 0) / Math.max(0.1, phys.yawRate), (st.rotVelPitch || 0) / Math.max(0.1, phys.pitchRate)));
    const turnBleed = (st.boostBlend > 0.1 ? 0.12 : 0.24) * turnLoad * turnLoad;
    pace = Math.max(minPace, pace * (1 - turnBleed));
    st.collCalmTimer = Math.max(0, (st.collCalmTimer || 0) - dt);
    // Per-ship engine spool & momentum inertia: interceptors react briskly, heavy bombers carry real mass,
    // and reversing between acceleration and deceleration has a natural turbine spool transition.
    const baseDamp = phys.damp || 0.25;
    const boostAccel = st.boostBlend > 0.05 ? 1.75 : 1.0;
    const accelTau = (baseDamp * 3.1) / boostAccel;
    const decelTau = baseDamp * 4.2;
    if (st.thrustSpool === undefined) st.thrustSpool = Math.max(minPace, u.speed || minPace);
    const spoolTau = (pace >= st.thrustSpool ? accelTau : decelTau) * 0.45;
    st.thrustSpool += (pace - st.thrustSpool) * Math.min(1, 1 - Math.exp(-dt / Math.max(0.08, spoolTau)));
    let speedTau = st.thrustSpool >= u.speed ? accelTau : decelTau;
    if (st.collCalmTimer > 0 && st.thrustSpool > u.speed) speedTau *= 2.8;
    const spd = Math.max(minPace * 0.85, u.speed + (st.thrustSpool - u.speed) * Math.min(1, 1 - Math.exp(-dt / Math.max(0.1, speedTau))));
    // Soft outer flight margin (1400u beyond map edge) + 8s Out-of-Bounds countdown instead of a hard invisible wall.
    const OOB_MARGIN = 1400;
    const nx = clamp(u.x + _bfFwd.x * spd * dt, world.min.x - OOB_MARGIN, world.max.x + OOB_MARGIN);
    const ny = clamp(u.y + _bfFwd.y * spd * dt, world.min.y - OOB_MARGIN, world.max.y + OOB_MARGIN);
    const outOfBounds = nx < world.min.x || nx > world.max.x || ny < world.min.y || ny > world.max.y;
    if (outOfBounds) {
      st.oobRemaining = st.oobRemaining > 0 ? Math.max(0, st.oobRemaining - dt) : 8.0;
      u.oobTimer = st.oobRemaining;
      if (st.oobRemaining <= 0) {
        st.oobRemaining = 0;
        u.oobTimer = 0;
        world.damage(u, Math.max(u.maxHealth * 10, 9999), { damageType: 'Damage_Default', shields: false, quiet: false });
      }
    } else {
      st.oobRemaining = 0;
      u.oobTimer = 0;
    }
    let nx2 = nx,
      ny2 = ny,
      nz = u.z + _bfFwd.z * spd * dt,
      spd2 = spd;
    if (nz > Z_LEASH_MAX) nz -= (nz - Z_LEASH_MAX) * Math.min(1, dt * 2.5);
    else if (nz < Z_LEASH_MIN) nz -= (nz - Z_LEASH_MIN) * Math.min(1, dt * 2.5);

    // Precision 3D collision against stations, capital ships, frigates, turrets, freighters, and asteroid rocks.
    // Tight inner-hull footprint (0.52x box) so weaving between spires has zero phantom slowdown.
    const mBox = u.model?.box;
    const sc = u.scale || 1;
    const wingSpan = mBox ? clamp((mBox.max.x - mBox.min.x) * 0.5 * sc * 0.52, 2.6, 6.2) : 4.0;
    const noseFwd = mBox ? clamp((mBox.max.y - mBox.min.y) * 0.5 * sc * 0.54, 3.2, 7.2) : 5.0;
    const halfH = mBox ? clamp((mBox.max.z - mBox.min.z) * 0.5 * sc * 0.52, 1.3, 2.8) : 2.0;
    const myR = Math.max(2.6, Math.min(wingSpan, noseFwd) * 0.78);
    const fRightX = 1 - 2 * (q.y * q.y + q.z * q.z),
      fRightY = 2 * (q.x * q.y + q.z * q.w),
      fRightZ = 2 * (q.x * q.z - q.y * q.w);
    const fUpX = 2 * (q.x * q.z + q.y * q.w),
      fUpY = 2 * (q.y * q.z - q.x * q.w),
      fUpZ = 1 - 2 * (q.x * q.x + q.y * q.y);

    let collided = false;
    let maxImpactDot = 0,
      into = 0; // how squarely it flew into a surface, not away from one (0 to 1)
    let collNx = 0,
      collNy = 0,
      collNz = 0;
    const hitN = { x: 0, y: 0, z: 1 };
    const recordNormal = (nnx, nny, nnz, dot) => {
      into = Math.max(into, -(_bfFwd.x * nnx + _bfFwd.y * nny + _bfFwd.z * nnz));
      if (dot >= maxImpactDot) {
        maxImpactDot = dot;
        collNx = nnx;
        collNy = nny;
        collNz = nnz;
      }
    };
    const collideSphere = (ox, oy, oz, orad) => {
      const safe = orad + myR;
      const cdx = nx2 - ox,
        cdy = ny2 - oy,
        cdz = nz - oz;
      const d2 = cdx * cdx + cdy * cdy + cdz * cdz;
      if (d2 >= safe * safe || d2 < 1e-4) return;
      const d = Math.sqrt(d2);
      const push = safe - d;
      const inv = 1 / d;
      const nnx = cdx * inv,
        nny = cdy * inv,
        nnz = cdz * inv;
      nx2 += nnx * push;
      ny2 += nny * push;
      nz += nnz * push;
      const imp = Math.abs(_bfFwd.x * nnx + _bfFwd.y * nny + _bfFwd.z * nnz);
      recordNormal(nnx, nny, nnz, imp);
      collided = true;
    };
    const collideBox = (obs, hx, hy, hz) => {
      const oh = obs.heading || 0;
      const oc = Math.cos(-oh),
        os = Math.sin(-oh);
      const rdx = nx2 - obs.x,
        rdy = ny2 - obs.y,
        rdz = nz - (obs.z || 0);
      const lx = rdx * oc - rdy * os;
      const ly = rdx * os + rdy * oc;
      const lz = rdz;
      const bx = hx + myR,
        by = hy + myR,
        bz = hz + myR;
      if (Math.abs(lx) >= bx || Math.abs(ly) >= by || Math.abs(lz) >= bz) return;
      const px = bx - Math.abs(lx);
      const py = by - Math.abs(ly);
      const pz = bz - Math.abs(lz);
      let nlx = lx,
        nly = ly,
        nlz = lz,
        lnx = 0,
        lny = 0,
        lnz = 0;
      if (px <= py && px <= pz) {
        nlx = lx >= 0 ? bx : -bx;
        lnx = lx >= 0 ? 1 : -1;
      } else if (py <= px && py <= pz) {
        nly = ly >= 0 ? by : -by;
        lny = ly >= 0 ? 1 : -1;
      } else {
        nlz = lz >= 0 ? bz : -bz;
        lnz = lz >= 0 ? 1 : -1;
      }
      const ic = Math.cos(oh),
        is = Math.sin(oh);
      nx2 = obs.x + nlx * ic - nly * is;
      ny2 = obs.y + nlx * is + nly * ic;
      nz = (obs.z || 0) + nlz;
      const nnx = lnx * ic - lny * is,
        nny = lnx * is + lny * ic,
        nnz = lnz;
      const imp = Math.max(0.2, -(_bfFwd.x * nnx + _bfFwd.y * nny + _bfFwd.z * nnz));
      recordNormal(nnx, nny, nnz, imp);
      collided = true;
    };
    const testMeshObstacle = obs => {
      const u0x = u.x,
        u0y = u.y,
        u0z = u.z || 0;
      let bestT = 2;
      let bestProbe = -1;
      let bnx = 0,
        bny = 0,
        bnz = 1;
      const probes = [
        [0, 0, 0, noseFwd],
        [fRightX * wingSpan, fRightY * wingSpan, fRightZ * wingSpan, noseFwd * 0.45],
        [-fRightX * wingSpan, -fRightY * wingSpan, -fRightZ * wingSpan, noseFwd * 0.45],
        [fUpX * halfH, fUpY * halfH, fUpZ * halfH, noseFwd * 0.45],
        [-fUpX * halfH, -fUpY * halfH, -fUpZ * halfH, noseFwd * 0.45]
      ];
      for (let pi = 0; pi < probes.length; pi++) {
        const [ox, oy, oz, fwdExt] = probes[pi];
        const t = world.meshStepNormal(
          obs,
          u0x + ox,
          u0y + oy,
          u0z + oz,
          nx2 + ox + _bfFwd.x * fwdExt,
          ny2 + oy + _bfFwd.y * fwdExt,
          nz + oz + _bfFwd.z * fwdExt,
          hitN
        );
        if (t >= 0 && t < bestT) {
          bestT = t;
          bestProbe = pi;
          bnx = hitN.x;
          bny = hitN.y;
          bnz = hitN.z;
        }
      }
      if (bestProbe >= 0) {
        const [, , , fwdExt] = probes[bestProbe];
        const segX = nx2 - u0x + _bfFwd.x * fwdExt;
        const segY = ny2 - u0y + _bfFwd.y * fwdExt;
        const segZ = nz - u0z + _bfFwd.z * fwdExt;
        const hitX = u0x + segX * bestT - _bfFwd.x * fwdExt;
        const hitY = u0y + segY * bestT - _bfFwd.y * fwdExt;
        const hitZ = u0z + segZ * bestT - _bfFwd.z * fwdExt;
        const remX = nx2 - hitX,
          remY = ny2 - hitY,
          remZ = nz - hitZ;
        const remDot = remX * bnx + remY * bny + remZ * bnz;
        const slideX = remX - Math.min(0, remDot) * bnx;
        const slideY = remY - Math.min(0, remDot) * bny;
        const slideZ = remZ - Math.min(0, remDot) * bnz;
        const clear = bestProbe === 0 ? 1.6 : 1.2;
        let candX = hitX + slideX * 0.45 + bnx * clear;
        let candY = hitY + slideY * 0.45 + bny * clear;
        let candZ = hitZ + slideZ * 0.45 + bnz * clear;
        // Anti-tunneling corner-seam guard: verify the slid destination doesn't cross a second triangle.
        const verifyHit = world.meshStepNormal(obs, u0x, u0y, u0z, candX, candY, candZ, hitN);
        if (verifyHit >= 0) {
          candX = u0x + (candX - u0x) * Math.max(0, verifyHit - 0.15) + hitN.x * 2.2;
          candY = u0y + (candY - u0y) * Math.max(0, verifyHit - 0.15) + hitN.y * 2.2;
          candZ = u0z + (candZ - u0z) * Math.max(0, verifyHit - 0.15) + hitN.z * 2.2;
          // Final fallback: if wedged in an acute corner, stay outside at safe pre-step point nudged along outward normal.
          if (world.meshStepNormal(obs, u0x, u0y, u0z, candX, candY, candZ, null) >= 0) {
            candX = u0x + bnx * 2.0;
            candY = u0y + bny * 2.0;
            candZ = u0z + bnz * 2.0;
          }
        }
        nx2 = candX;
        ny2 = candY;
        nz = candZ;
        const impactDot = Math.abs(_bfFwd.x * bnx + _bfFwd.y * bny + _bfFwd.z * bnz);
        recordNormal(bnx, bny, bnz, impactDot);
        collided = true;
      }
      const sideProbes = [
        [fRightX * wingSpan, fRightY * wingSpan, fRightZ * wingSpan],
        [-fRightX * wingSpan, -fRightY * wingSpan, -fRightZ * wingSpan],
        [fUpX * halfH, fUpY * halfH, fUpZ * halfH],
        [-fUpX * halfH, -fUpY * halfH, -fUpZ * halfH]
      ];
      for (let si = 0; si < sideProbes.length; si++) {
        const [sx, sy, sz] = sideProbes[si];
        const stHit = world.meshStepNormal(obs, nx2, ny2, nz, nx2 + sx, ny2 + sy, nz + sz, hitN);
        if (stHit >= 0) {
          const pen = (1 - stHit) * Math.hypot(sx, sy, sz) + 0.4;
          nx2 += hitN.x * pen;
          ny2 += hitN.y * pen;
          nz += hitN.z * pen;
          // Only trigger speed-braking if a wing deeply hits the surface (not a near-miss graze while weaving.).
          if (stHit < 0.62) {
            recordNormal(hitN.x, hitN.y, hitN.z, 0.28);
            collided = true;
          }
        }
      }
    };

    for (const obs of world.units) {
      if (obs.dead || obs === u || obs.isFighter) continue;
      if (obs.type && (obs.type.bool('Is_Nebula') || obs.type.bool('Is_Ion_Storm'))) continue;
      const isAstField = obs.type && obs.type.bool('Is_Asteroid_Field');
      const reach = Math.max(obs.hitRadius || 0, obs.collR || 0, obs.visualRadius || 0, obs.hitA || 0, obs.hitB || 0) + noseFwd + 40;
      const odx = nx2 - obs.x,
        ody = ny2 - obs.y,
        odz = nz - (obs.z || 0);
      if (odx * odx + ody * ody + odz * odz > reach * reach) continue;
      const hasExactMesh = !!(obs.rawModel || obs.coll || obs.hpShapeColl || obs.hpColl);
      if (hasExactMesh) {
        testMeshObstacle(obs);
      } else if (!isAstField) {
        if (obs.hitA > 10 && obs.hitB > 10 && obs.hitC > 6) {
          collideBox(obs, obs.hitA * 0.72, obs.hitB * 0.72, obs.hitC * 0.72);
        } else if (obs.hitRadius >= 18) {
          collideSphere(obs.x, obs.y, obs.z || 0, obs.hitRadius * 0.58);
        }
      }
    }

    let hOut = h,
      pOut = p,
      rOut = r;
    if (collided) {
      if (maxImpactDot < 0.35) {
        // Light glancing brush: keep almost all speed so weaving through spires stays fast and fluid.
        const targetSpd = u.speed * (0.98 - maxImpactDot * 0.14);
        spd2 = u.speed + (targetSpd - u.speed) * Math.min(1, dt * 6);
      } else {
        const targetSpd = Math.max(24, top * (0.45 - maxImpactDot * 0.24));
        spd2 = u.speed + (targetSpd - u.speed) * Math.min(1, dt * 9);
        st.collCalmTimer = 0.3;
      }
      const nl = Math.hypot(collNx, collNy, collNz);
      if (nl > 0.5) {
        const fn = _bfFwd.x * collNx + _bfFwd.y * collNy + _bfFwd.z * collNz;
        if (fn < 0) {
          const awayBias = maxImpactDot < 0.42 ? 0.08 : 0.25;
          let tx = _bfFwd.x - fn * collNx + collNx * awayBias,
            ty = _bfFwd.y - fn * collNy + collNy * awayBias,
            tz = _bfFwd.z - fn * collNz + collNz * awayBias;
          const tl = Math.hypot(tx, ty, tz);
          if (tl > 1e-4) {
            tx /= tl;
            ty /= tl;
            tz /= tl;
            const turnAmt = maxImpactDot < 0.42 ? Math.min(0.035, dt * 0.8) : Math.min(0.12, dt * (1.4 + maxImpactDot * 1.2));
            _bfTgtQ.setFromUnitVectors(_bfFwd, _bfTan.set(tx, ty, tz));
            _bfDq.identity().slerp(_bfTgtQ, turnAmt);
            q.premultiply(_bfDq).normalize();
            _bfEuler.setFromQuaternion(q, 'ZXY');
            hOut = wrapAngleShared(_bfEuler.z - Math.PI / 2);
            pOut = -_bfEuler.x;
            rOut = wrapAngleShared(_bfEuler.y + (st.turnBank || 0));
            st.battlefrontRoll = rOut;
            _bfFwd.set(0, -1, 0).applyQuaternion(q);
          }
        }
      }
      // (a pilot on another page says when they crash: the host's copy of their craft only follows)
      if (world.starfighterMode && !world.flownElsewhere?.(u)) crash(world, u, spd * into);
      if (world.time - (st.lastScrapeAt || -10) > 0.55 && spd > 65 && maxImpactDot >= 0.28) {
        st.lastScrapeAt = world.time;
        if (!world.starfighterMode) {
          const impactDmg = Math.min(16, spd * (0.012 + maxImpactDot * 0.03));
          world.damage(u, impactDmg, { damageType: 'Damage_Default', shields: true, quiet: true });
        }
        const scrapeSfx = u.type?.str('SFXEvent_Damaged_By_Asteroid') || 'SFX_Asteroid_Detonation';
        if (u.id === world.possessedEntityId) world.audio.play?.(scrapeSfx, nx2, ny2, undefined, nz);
      }
    }

    st.battlefrontPose = { x: nx2, y: ny2, z: nz, heading: hOut, pitch: pOut, roll: rOut, speed: spd2, flip: poleFlip };
    if (s) {
      s.x = nx2;
      s.y = ny2;
      if (s.about) {
        s.about.x = nx2;
        s.about.y = ny2;
        s.about.cell = false;
      }
    }
    gx = nx2 + _bfFwd.x * 400;
    gy = ny2 + _bfFwd.y * 400;
    gz = nz + _bfFwd.z * 400;
    want = spd2;
    modeTag = 'attack';
    fireAt = !effectiveSFoilsClosed && D.firing ? (D.target && !D.target.dead ? D.target : D.spot) : null;
  } else {
    const idx = s ? s.fighters.indexOf(u) : 1;
    // Engaging at will (order 0) in the starfighter modes, squadmates after the first fly free across the battle;
    // any other order (attack my target, cover me, form up) is followed by every squadmate.
    const isSfFreePilot = !!(world.starfighterMode && idx >= 2 && !D.wingmanMode);
    let wingTgt = null;
    let protectLead = null;
    const findNearbyEnemyStructureOrShip = maxRange => {
      const myTeam = u.player?.team;
      let best = null,
        bd2 = maxRange * maxRange;
      for (const e of world.units) {
        if (e.dead || e.isFighter || e.sfInvincible || !e.player || e.player.id < 0 || e.player.team === myTeam) continue;
        if (e.isPad && !(e.maxHealth > 0)) continue;
        if (e.type && (e.type.bool('Is_Nebula') || e.type.bool('Is_Ion_Storm') || e.type.bool('Is_Asteroid_Field'))) continue;
        if (world.canSee && !world.canSee(u.player, e)) continue;
        const d2 = (e.x - u.x) ** 2 + (e.y - u.y) ** 2 + ((e.z || 0) - (u.z || 0)) ** 2;
        if (d2 < bd2) {
          bd2 = d2;
          best = e;
        }
      }
      return best;
    };
    if (isSfFreePilot) {
      // Free squadmates hunt fighters across the battle. Only bombers go looking for capital ships far off; a fighter
      // takes on a ship only when one is close, instead of diving alone into a frigate's flak from 3000 units away.
      const shipRange = shipRoleProfile(u).role === SHIP_ROLE.BOMBER ? 3200 : 1100;
      wingTgt = findLocalDogfightTarget(world, u, null, 3200, idx) || findNearbyEnemyStructureOrShip(shipRange);
    } else if (D.wingmanMode === 2) {
      protectLead = lead;
      wingTgt = findThreatFor(world, u, lead, 1200) || findLocalDogfightTarget(world, u, null, 950, idx);
    } else if (D.wingmanMode === 1) {
      wingTgt =
        D.target && !D.target.dead && D.target !== D.spot
          ? D.target
          : findLocalDogfightTarget(world, u, null, 2000, idx) || findNearbyEnemyStructureOrShip(1600);
    } else if (D.wingmanMode === 0 || world.starfighterMode) {
      protectLead = lead;
      wingTgt =
        findThreatFor(world, u, lead, 950) ||
        findLocalDogfightTarget(world, u, null, 1100, idx) ||
        findNearbyEnemyStructureOrShip(1100);
    }
    const wingCanSFoils = starfighterCapabilities(u).hasSFoils;
    const wingSFoilsClosed = !isSfFreePilot && wingCanSFoils && D.sFoils === false;
    const wingTop = wingSFoilsClosed ? top * 1.25 : top;
    if ((isSfFreePilot || D.wingmanMode !== 3) && wingTgt && !wingSFoilsClosed) {
      const wfg = evaluateFotGFlightAI(world, u, dt, {
        squad: s,
        lead,
        mode: 'combat',
        tgt: wingTgt.squad || wingTgt,
        top: wingTop,
        low,
        gzBase,
        protectUnit: protectLead,
        exactTarget: !isSfFreePilot && D.wingmanMode === 1 && wingTgt.isFighter ? wingTgt : null
      });
      if (wfg) {
        gx = wfg.gx;
        gy = wfg.gy;
        gz = wfg.gz;
        want = wfg.want;
        if (wfg.turnFactor !== undefined) k = wfg.turnFactor;
        fireAt = wfg.fireAt;
        loopAllowed = wfg.loopAllowed;
        modeTag = wfg.modeTag;
      }
    } else {
      const spacingScales = [0.45, 1.6, 3.2];
      const formIdx = (D.wingmanFormation ?? 1) % 3;
      const sc = spacingScales[D.wingmanSpacing ?? 1] ?? 1.6;
      const sqCount = s ? s.fighters.length : 2;
      const targetOff = formationOffset(Math.max(1, idx), sqCount, formIdx, sc);
      const off = (st.formOff ||= { x: targetOff.x, y: targetOff.y, z: targetOff.z });
      const morph = Math.min(1, dt * 2.5);
      off.x += (targetOff.x - off.x) * morph;
      off.y += (targetOff.y - off.y) * morph;
      off.z += (targetOff.z - off.z) * morph;
      const ch = Math.cos(lead.heading),
        sh = Math.sin(lead.heading);
      const lp = lead.pitch || 0,
        cp = Math.cos(lp),
        sp = Math.sin(lp);
      // True 3D formation projection using leader heading, pitch & damped roll so wingmen climb, dive & bank in formation.
      const lr = clamp((lead.roll || 0) * 0.45, -0.55, 0.55);
      const cr = Math.cos(lr),
        sr = Math.sin(lr);
      const weaveAmp = formIdx === 0 || formIdx === 2 ? 0 : sc > 1.0 ? 28 * sc : 6;
      const weaveLat = Math.sin(world.time * 0.75 + u.id * 1.9) * weaveAmp;
      const weaveZ = Math.cos(world.time * 0.6 + u.id * 2.3) * (weaveAmp * 0.5);
      const ry = (off.y + weaveLat) * cr - (off.z + weaveZ) * sr;
      const rz = (off.y + weaveLat) * sr + (off.z + weaveZ) * cr;
      const fx = ch * cp,
        fy = sh * cp,
        fz = sp;
      const px = lead.x + fx * off.x - sh * ry - ch * sp * rz;
      const py = lead.y + fy * off.x + ch * ry - sh * sp * rz;
      const pz = (lead.z || 0) + fz * off.x + cp * rz;
      const along = (px - u.x) * fx + (py - u.y) * fy + (pz - (u.z || 0)) * fz;
      const distToSlot = Math.hypot(px - u.x, py - u.y, pz - (u.z || 0));
      gx = px + fx * 260;
      gy = py + fy * 260;
      gz = clamp(pz + fz * 260, Z_LEASH_MIN, Z_LEASH_MAX);
      const wBoostTgt = D.boost ? 1 : 0;
      st.boostBlend = (st.boostBlend || 0) + (wBoostTgt - (st.boostBlend || 0)) * Math.min(1, dt * (D.boost ? 1.1 : 0.75));
      const wBoostScale = st.boostBlend > 0.005 ? 1 + 0.45 * st.boostBlend : 1;
      const catchup = clamp((distToSlot - 25) / 100, 0, 1);
      const boostTop = wingTop * wBoostScale * (1 + 0.35 * catchup);
      k = Math.max(wingSFoilsClosed ? 1.25 : 1, wBoostScale, 1 + 0.35 * catchup);
      want = clamp(lead.speed + along * 1.3, 0, along > 10 || st.boostBlend > 0.05 ? boostTop : wingTop);
      loopAllowed = false;
      fireAt = null;
      modeTag = 'form';
    }
  }

  return { k, gx, gy, gz, want, fireAt, loopAllowed, modeTag };
}
