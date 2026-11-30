// Each starfighter class's profile: how it flies, its guns and torpedoes, its S-foils and abilities, what its HUD
// shows, and its engine nozzles (read from its model). A craft takes its class's profile by name.

import { getModelData } from '../model.js';

export const STARFIGHTER_PROFILES = {
  xwing: {
    id: 'xwing',
    sfEffSpeed: 5.6,
    sfShieldRegen: 4,
    sfShield: 35,
    sfHull: 70,
    ordnanceKind: 'torpedo',
    damp: 0.25,
    rotDamp: 0.075,
    rollDamp: 0.065,
    pitchRate: (Math.PI * 2) / 3.65,
    yawRate: (Math.PI * 2) / 4.7,
    rollRate: (Math.PI * 2) / 2.3,
    aburnScale: 230 / 190,
    canTorp: true,
    torpMax: 6,
    torpLockTime: 2.0,
    torpReload: 6.5,
    fireCd: 0.15,
    laserDmg: 4.15,
    torpCapDmg: 95,
    hasAutoTurret: false,
    speedScale: 1.25,
    engColor: [1.0, 0.56, 0.62],
    fallbackNozzles: [
      { x: -9.98, y: 1.92, z: 2.18 },
      { x: -9.98, y: -1.92, z: 2.18 },
      { x: -9.98, y: 1.92, z: -1.88 },
      { x: -9.98, y: -1.92, z: -1.88 }
    ]
  },
  ywing: {
    id: 'ywing',
    sfEffSpeed: 4.2,
    sfShieldRegen: 4,
    sfShield: 40,
    sfHull: 70,
    ordnanceKind: 'torpedo',
    damp: 0.34,
    rotDamp: 0.11,
    rollDamp: 0.095,
    pitchRate: (Math.PI * 2) / 5.0,
    yawRate: (Math.PI * 2) / 6.6,
    rollRate: (Math.PI * 2) / 3.4,
    aburnScale: 1.18,
    canTorp: true,
    torpMax: 12,
    torpLockTime: 1.5,
    torpReload: 2.7,
    fireCd: 0.32,
    laserDmg: 6.2,
    torpCapDmg: 125,
    hasAutoTurret: true,
    speedScale: 1.12,
    engColor: [1.0, 0.66, 0.42],
    fallbackNozzles: [
      { x: -5.95, y: 5.6, z: -0.19 },
      { x: -5.95, y: -5.6, z: -0.19 }
    ]
  },
  awing: {
    id: 'awing',
    sfEffSpeed: 7.6,
    sfShieldRegen: 4,
    sfShield: 35,
    sfHull: 45,
    damp: 0.18,
    rotDamp: 0.056,
    rollDamp: 0.05,
    pitchRate: (Math.PI * 2) / 2.95,
    yawRate: (Math.PI * 2) / 3.8,
    rollRate: (Math.PI * 2) / 1.85,
    aburnScale: 1.28,
    canTorp: true,
    ordnanceKind: 'missile',
    torpMax: 6,
    torpLockTime: 0,
    torpReload: 1.0,
    fireCd: 0.115,
    laserDmg: 3.85,
    torpCapDmg: 65,
    hasAutoTurret: false,
    speedScale: 1.38,
    engColor: [1.0, 0.52, 0.46],
    fallbackNozzles: [
      { x: -7.64, y: 3.46, z: -0.19 },
      { x: -7.64, y: -3.46, z: -0.19 }
    ]
  },
  bwing: {
    id: 'bwing',
    sfEffSpeed: 3.7,
    sfShieldRegen: 5,
    sfShield: 65,
    sfHull: 80,
    ordnanceKind: 'torpedo',
    damp: 0.4,
    rotDamp: 0.135,
    rollDamp: 0.115,
    pitchRate: (Math.PI * 2) / 6.2,
    yawRate: (Math.PI * 2) / 7.8,
    rollRate: (Math.PI * 2) / 4.0,
    aburnScale: 1.14,
    canTorp: true,
    torpMax: 18,
    torpLockTime: 1.35,
    torpReload: 2.3,
    fireCd: 0.28,
    laserDmg: 8.0,
    torpCapDmg: 140,
    hasAutoTurret: false,
    speedScale: 1.02,
    engColor: [1.0, 0.58, 0.52],
    fallbackNozzles: [
      { x: -6.14, y: 0.78, z: 0.79 },
      { x: -6.14, y: -0.78, z: 0.79 },
      { x: -6.14, y: 0.78, z: -0.79 },
      { x: -6.14, y: -0.78, z: -0.79 }
    ]
  },
  z95: {
    id: 'z95',
    sfEffSpeed: 5.3,
    sfShieldRegen: 4,
    sfShield: 50,
    sfHull: 45,
    damp: 0.23,
    rotDamp: 0.072,
    rollDamp: 0.062,
    pitchRate: (Math.PI * 2) / 3.5,
    yawRate: (Math.PI * 2) / 4.5,
    rollRate: (Math.PI * 2) / 2.2,
    aburnScale: 1.22,
    canTorp: true,
    ordnanceKind: 'missile',
    torpMax: 8,
    torpLockTime: 0,
    torpReload: 1.1,
    fireCd: 0.145,
    laserDmg: 3.75,
    torpCapDmg: 65,
    hasAutoTurret: false,
    speedScale: 1.24,
    engColor: [1.0, 0.6, 0.56],
    fallbackNozzles: [
      { x: -8.2, y: 1.6, z: 0 },
      { x: -8.2, y: -1.6, z: 0 }
    ]
  },
  z95_underworld: {
    id: 'z95_underworld',
    sfEffSpeed: 5.4,
    sfShieldRegen: 4,
    sfShield: 45,
    sfHull: 45,
    damp: 0.23,
    rotDamp: 0.072,
    rollDamp: 0.062,
    pitchRate: (Math.PI * 2) / 3.5,
    yawRate: (Math.PI * 2) / 4.5,
    rollRate: (Math.PI * 2) / 2.2,
    aburnScale: 1.22,
    canTorp: true,
    ordnanceKind: 'torpedo',
    torpMax: 6,
    torpLockTime: 2.0,
    torpReload: 6.5,
    fireCd: 0.145,
    laserDmg: 3.85,
    torpCapDmg: 95,
    hasAutoTurret: false,
    speedScale: 1.24,
    engColor: [1.0, 0.6, 0.56],
    fallbackNozzles: [
      { x: -8.2, y: 1.6, z: 0 },
      { x: -8.2, y: -1.6, z: 0 }
    ]
  },
  vwing: {
    id: 'vwing',
    sfEffSpeed: 6.8,
    sfShieldRegen: 3,
    sfShield: 23,
    sfHull: 42,
    damp: 0.2,
    rotDamp: 0.062,
    rollDamp: 0.056,
    pitchRate: (Math.PI * 2) / 3.15,
    yawRate: (Math.PI * 2) / 4.1,
    rollRate: (Math.PI * 2) / 2.0,
    aburnScale: 1.25,
    canTorp: false,
    torpMax: 0,
    torpLockTime: 2.0,
    fireCd: 0.12,
    laserDmg: 3.8,
    torpCapDmg: 120,
    hasAutoTurret: false,
    speedScale: 1.33,
    engColor: [0.58, 0.88, 1.0],
    fallbackNozzles: [
      { x: -6.0, y: 0, z: 0.7 },
      { x: -6.0, y: 0, z: -0.7 }
    ]
  },
  tiebomber: {
    id: 'tiebomber',
    sfEffSpeed: 3.8,
    sfShieldRegen: 0,
    sfShield: 0,
    sfHull: 95,
    ordnanceKind: 'torpedo',
    damp: 0.36,
    rotDamp: 0.12,
    rollDamp: 0.1,
    pitchRate: (Math.PI * 2) / 5.5,
    yawRate: (Math.PI * 2) / 7.0,
    rollRate: (Math.PI * 2) / 3.6,
    aburnScale: 1.16,
    canTorp: true,
    torpMax: 16,
    torpLockTime: 1.45,
    torpReload: 2.5,
    fireCd: 0.3,
    laserDmg: 6.8,
    torpCapDmg: 135,
    hasAutoTurret: false,
    speedScale: 1.08,
    engColor: [0.58, 0.85, 1.0],
    fallbackNozzles: [
      { x: -6.09, y: 2.72, z: -0.03 },
      { x: -6.09, y: -2.72, z: -0.03 }
    ]
  },
  tieadvanced: {
    id: 'tieadvanced',
    sfEffSpeed: 6.7,
    sfShieldRegen: 8,
    sfShield: 150,
    sfHull: 500,
    ordnanceKind: 'torpedo',
    damp: 0.21,
    rotDamp: 0.062,
    rollDamp: 0.056,
    pitchRate: (Math.PI * 2) / 3.2,
    yawRate: (Math.PI * 2) / 4.05,
    rollRate: (Math.PI * 2) / 2.0,
    aburnScale: 1.26,
    canTorp: true,
    torpMax: 6,
    torpLockTime: 1.8,
    torpReload: 5.0,
    fireCd: 0.125,
    laserDmg: 6.2,
    torpCapDmg: 110,
    hasAutoTurret: false,
    speedScale: 1.34,
    engColor: [0.62, 0.9, 1.0],
    fallbackNozzles: [
      { x: -5.2, y: 0.75, z: 0 },
      { x: -5.2, y: -0.75, z: 0 }
    ]
  },
  tiedefender: {
    id: 'tiedefender',
    sfEffSpeed: 6.2,
    sfShieldRegen: 5,
    sfShield: 65,
    sfHull: 80,
    ordnanceKind: 'torpedo',
    damp: 0.21,
    rotDamp: 0.064,
    rollDamp: 0.058,
    pitchRate: (Math.PI * 2) / 3.6,
    yawRate: (Math.PI * 2) / 3.95,
    rollRate: (Math.PI * 2) / 1.95,
    aburnScale: 1.28,
    canTorp: true,
    torpMax: 10,
    torpLockTime: 1.75,
    torpReload: 3.2,
    fireCd: 0.14,
    laserDmg: 4.4,
    torpCapDmg: 125,
    hasAutoTurret: false,
    speedScale: 1.31,
    engColor: [0.62, 0.92, 1.0],
    fallbackNozzles: [
      { x: -4.9, y: 0.75, z: 0 },
      { x: -4.9, y: -0.75, z: 0 }
    ]
  },
  tiephantom: {
    id: 'tiephantom',
    sfEffSpeed: 7.8,
    sfShieldRegen: 5,
    sfShield: 40,
    sfHull: 55,
    damp: 0.2,
    rotDamp: 0.06,
    rollDamp: 0.055,
    pitchRate: (Math.PI * 2) / 3.0,
    yawRate: (Math.PI * 2) / 3.95,
    rollRate: (Math.PI * 2) / 1.95,
    aburnScale: 1.26,
    canTorp: false,
    torpMax: 0,
    torpLockTime: 2.0,
    fireCd: 0.12,
    laserDmg: 4.2,
    torpCapDmg: 120,
    hasAutoTurret: false,
    speedScale: 1.34,
    engColor: [0.62, 0.9, 1.0],
    fallbackNozzles: [
      { x: -11.3, y: 1.0, z: 0.3 },
      { x: -11.3, y: -1.0, z: 0.3 }
    ]
  },
  tiescout: {
    id: 'tiescout',
    sensorRange: 2800,
    sfEffSpeed: 6.2,
    sfShieldRegen: 4,
    sfShield: 40,
    sfHull: 60,
    torpReload: 1.15,
    ordnanceKind: 'missile',
    damp: 0.22,
    rotDamp: 0.068,
    rollDamp: 0.06,
    pitchRate: (Math.PI * 2) / 3.45,
    yawRate: (Math.PI * 2) / 4.4,
    rollRate: (Math.PI * 2) / 2.2,
    aburnScale: 1.24,
    canTorp: true,
    torpMax: 6,
    torpLockTime: 0,
    fireCd: 0.16,
    laserDmg: 4.0,
    torpCapDmg: 65,
    hasAutoTurret: false,
    speedScale: 1.3,
    engColor: [0.62, 0.88, 1.0],
    fallbackNozzles: [
      { x: -7.1, y: 0, z: 0.1 },
      { x: -6.9, y: 0, z: 2.2 }
    ]
  },
  interceptor: {
    id: 'interceptor',
    sfEffSpeed: 7.3,
    sfShieldRegen: 0,
    sfShield: 0,
    sfHull: 54,
    damp: 0.19,
    rotDamp: 0.058,
    rollDamp: 0.052,
    pitchRate: (Math.PI * 2) / 3.05,
    yawRate: (Math.PI * 2) / 3.85,
    rollRate: (Math.PI * 2) / 1.9,
    aburnScale: 1.27,
    canTorp: false,
    torpMax: 0,
    torpLockTime: 2.0,
    fireCd: 0.115,
    laserDmg: 3.75,
    torpCapDmg: 120,
    hasAutoTurret: false,
    speedScale: 1.36,
    engColor: [0.65, 0.9, 1.0],
    fallbackNozzles: [
      { x: -4.1, y: 0.65, z: 0 },
      { x: -4.1, y: -0.65, z: 0 }
    ]
  },
  light: {
    id: 'light',
    sfEffSpeed: 6.1,
    sfShieldRegen: 0,
    sfShield: 0,
    sfHull: 72,
    damp: 0.22,
    rotDamp: 0.065,
    rollDamp: 0.058,
    pitchRate: (Math.PI * 2) / 3.3,
    yawRate: (Math.PI * 2) / 4.3,
    rollRate: (Math.PI * 2) / 2.1,
    aburnScale: 1.22,
    canTorp: false,
    torpMax: 0,
    torpLockTime: 2.0,
    fireCd: 0.135,
    laserDmg: 3.9,
    torpCapDmg: 120,
    hasAutoTurret: false,
    speedScale: 1.28,
    engColor: [0.65, 0.9, 1.0],
    fallbackNozzles: [
      { x: -2.4, y: 0.65, z: 0 },
      { x: -2.4, y: -0.65, z: 0 }
    ]
  },
  // --- Hero Starfighters & Freighters ---
  hero_xwing: {
    id: 'hero_xwing',
    sfEffSpeed: 6.4,
    sfShieldRegen: 8,
    sfShield: 120,
    sfHull: 480,
    ordnanceKind: 'torpedo',
    damp: 0.22,
    rotDamp: 0.066,
    rollDamp: 0.056,
    pitchRate: (Math.PI * 2) / 3.2,
    yawRate: (Math.PI * 2) / 4.15,
    rollRate: (Math.PI * 2) / 2.05,
    aburnScale: 1.26,
    canTorp: true,
    torpMax: 8,
    torpLockTime: 1.7,
    torpReload: 4.8,
    fireCd: 0.13,
    laserDmg: 6.3,
    torpCapDmg: 115,
    hasAutoTurret: false,
    speedScale: 1.31,
    engColor: [1.0, 0.56, 0.62],
    fallbackNozzles: [
      { x: -9.98, y: 1.92, z: 2.18 },
      { x: -9.98, y: -1.92, z: 2.18 },
      { x: -9.98, y: 1.92, z: -1.88 },
      { x: -9.98, y: -1.92, z: -1.88 }
    ]
  },
  falcon: {
    id: 'falcon',
    sfEffSpeed: 8.0,
    sfShieldRegen: 14,
    sfShield: 350,
    sfHull: 800,
    damp: 0.34,
    rotDamp: 0.115,
    rollDamp: 0.1,
    pitchRate: (Math.PI * 2) / 4.7,
    yawRate: (Math.PI * 2) / 5.6,
    rollRate: (Math.PI * 2) / 3.1,
    aburnScale: 1.3,
    canTorp: true,
    ordnanceKind: 'missile',
    torpMax: 10,
    torpLockTime: 0,
    torpReload: 0.95,
    fireCd: 0.19,
    laserDmg: 8.7,
    torpCapDmg: 95,
    hasAutoTurret: true,
    speedScale: 1.28,
    engColor: [0.52, 0.86, 1.0],
    fallbackNozzles: [
      { x: -30.0, y: 9.2, z: -0.6 },
      { x: -31.5, y: 0, z: -0.6 },
      { x: -30.0, y: -9.2, z: -0.6 }
    ]
  },
  slave1: {
    id: 'slave1',
    sfEffSpeed: 6.9,
    sfShieldRegen: 15,
    sfShield: 230,
    sfHull: 920,
    damp: 0.3,
    rotDamp: 0.095,
    rollDamp: 0.085,
    pitchRate: (Math.PI * 2) / 4.0,
    yawRate: (Math.PI * 2) / 5.1,
    rollRate: (Math.PI * 2) / 2.8,
    aburnScale: 1.24,
    canTorp: true,
    ordnanceKind: 'missile',
    torpMax: 12,
    torpLockTime: 0,
    torpReload: 0.9,
    fireCd: 0.22,
    laserDmg: 10.5,
    torpCapDmg: 105,
    hasAutoTurret: false,
    speedScale: 1.24,
    engColor: [0.55, 0.88, 1.0],
    fallbackNozzles: [
      { x: -4.4, y: 2.2, z: 0.6 },
      { x: -4.4, y: -2.2, z: 0.6 }
    ]
  },
  // --- Zann Consortium / Underworld & Pirate Fleet ---
  starviper: {
    id: 'starviper',
    sfEffSpeed: 7.6,
    sfShieldRegen: 4,
    sfShield: 40,
    sfHull: 55,
    damp: 0.2,
    rotDamp: 0.06,
    rollDamp: 0.054,
    pitchRate: (Math.PI * 2) / 3.05,
    yawRate: (Math.PI * 2) / 3.9,
    rollRate: (Math.PI * 2) / 1.9,
    aburnScale: 1.26,
    canTorp: true,
    ordnanceKind: 'missile',
    torpMax: 6,
    torpLockTime: 0,
    torpReload: 1.05,
    fireCd: 0.125,
    laserDmg: 4.2,
    torpCapDmg: 65,
    hasAutoTurret: false,
    speedScale: 1.34,
    engColor: [1.0, 0.78, 0.36],
    fallbackNozzles: [
      { x: -5.1, y: 0.95, z: -0.3 },
      { x: -5.1, y: -0.95, z: -0.3 }
    ]
  },
  skipray: {
    id: 'skipray',
    sfEffSpeed: 4.1,
    sfShieldRegen: 5,
    sfShield: 55,
    sfHull: 60,
    ordnanceKind: 'torpedo',
    damp: 0.36,
    rotDamp: 0.12,
    rollDamp: 0.105,
    pitchRate: (Math.PI * 2) / 5.2,
    yawRate: (Math.PI * 2) / 6.8,
    rollRate: (Math.PI * 2) / 3.5,
    aburnScale: 1.18,
    canTorp: true,
    torpMax: 12,
    torpLockTime: 1.45,
    torpReload: 2.7,
    fireCd: 0.32,
    laserDmg: 6.2,
    torpCapDmg: 125,
    hasAutoTurret: true,
    speedScale: 1.08,
    engColor: [0.65, 0.88, 1.0],
    fallbackNozzles: [
      { x: -14.0, y: 0.75, z: 0 },
      { x: -14.0, y: -0.75, z: 0 }
    ]
  },
  pirate_fighter: {
    id: 'pirate_fighter',
    sfEffSpeed: 5.6,
    sfShieldRegen: 3,
    sfShield: 40,
    sfHull: 65,
    damp: 0.23,
    rotDamp: 0.07,
    rollDamp: 0.062,
    pitchRate: (Math.PI * 2) / 3.55,
    yawRate: (Math.PI * 2) / 4.4,
    rollRate: (Math.PI * 2) / 2.15,
    aburnScale: 1.22,
    canTorp: true,
    ordnanceKind: 'missile',
    torpMax: 8,
    torpLockTime: 0,
    torpReload: 1.2,
    fireCd: 0.14,
    laserDmg: 4.0,
    torpCapDmg: 65,
    hasAutoTurret: false,
    speedScale: 1.26,
    engColor: [1.0, 0.72, 0.35],
    fallbackNozzles: [
      { x: -8.8, y: 1.2, z: 0.1 },
      { x: -8.8, y: -1.2, z: 0.1 }
    ]
  },
  ig2000: {
    id: 'ig2000',
    sfEffSpeed: 7.3,
    sfShieldRegen: 20,
    sfShield: 500,
    sfHull: 750,
    ordnanceKind: 'torpedo',
    damp: 0.21,
    rotDamp: 0.064,
    rollDamp: 0.056,
    pitchRate: (Math.PI * 2) / 3.25,
    yawRate: (Math.PI * 2) / 4.05,
    rollRate: (Math.PI * 2) / 2.0,
    aburnScale: 1.27,
    canTorp: true,
    torpMax: 8,
    torpLockTime: 1.7,
    torpReload: 4.8,
    fireCd: 0.145,
    laserDmg: 6.6,
    torpCapDmg: 110,
    hasAutoTurret: false,
    speedScale: 1.33,
    engColor: [0.55, 0.92, 1.0],
    fallbackNozzles: [
      { x: -8.6, y: 1.4, z: -0.2 },
      { x: -8.6, y: -1.4, z: -0.2 }
    ]
  },
  houndstooth: {
    id: 'houndstooth',
    sfEffSpeed: 6.8,
    sfShieldRegen: 26,
    sfShield: 700,
    sfHull: 550,
    damp: 0.33,
    rotDamp: 0.105,
    rollDamp: 0.095,
    pitchRate: (Math.PI * 2) / 5.0,
    yawRate: (Math.PI * 2) / 6.0,
    rollRate: (Math.PI * 2) / 3.3,
    aburnScale: 1.2,
    canTorp: true,
    ordnanceKind: 'missile',
    torpMax: 16,
    torpLockTime: 0,
    torpReload: 0.9,
    fireCd: 0.24,
    laserDmg: 9.0,
    torpCapDmg: 105,
    hasAutoTurret: false,
    speedScale: 1.2,
    engColor: [1.0, 0.62, 0.28],
    fallbackNozzles: [
      { x: -28.0, y: 1.4, z: -2.1 },
      { x: -28.0, y: -1.4, z: -2.1 }
    ]
  }
};

export function starfighterProfileForType(type) {
  if (!type) return STARFIGHTER_PROFILES.xwing;
  if (typeof type === 'object' && type._sbfProfile) return type._sbfProfile;
  const n = String(typeof type === 'string' ? type : type.name || '').toUpperCase();
  const cats = typeof type === 'object' ? type.categories?.() : null;
  let p = STARFIGHTER_PROFILES.xwing;
  if (/MILLENNIUM|FALCON/.test(n)) p = STARFIGHTER_PROFILES.falcon;
  else if (/SLAVE[_ ]?I|SLAVE[_ ]?1/.test(n)) p = STARFIGHTER_PROFILES.slave1;
  else if (/IG[-_ ]?2000/.test(n)) p = STARFIGHTER_PROFILES.ig2000;
  else if (/HOUNDSTOOTH/.test(n)) p = STARFIGHTER_PROFILES.houndstooth;
  else if (/STARVIPER/.test(n)) p = STARFIGHTER_PROFILES.starviper;
  else if (/SKIPRAY/.test(n)) p = STARFIGHTER_PROFILES.skipray;
  else if (/PIRATE[-_ ]?FIGHTER/.test(n)) p = STARFIGHTER_PROFILES.pirate_fighter;
  else if (/LUKE|WEDGE|RED[-_ ]?LEADER|RED[-_ ]?SQUAD|ROGUE[-_ ]?SQUAD/.test(n)) p = STARFIGHTER_PROFILES.hero_xwing;
  else if (/B[-_ ]?WING/.test(n)) p = STARFIGHTER_PROFILES.bwing;
  else if (/Y[-_ ]?WING/.test(n)) p = STARFIGHTER_PROFILES.ywing;
  else if (/A[-_ ]?WING/.test(n)) p = STARFIGHTER_PROFILES.awing;
  else if (/V[-_ ]?WING/.test(n)) p = STARFIGHTER_PROFILES.vwing;
  else if (/Z[-_ ]?95/.test(n) && /UNDERWORLD/.test(n)) p = STARFIGHTER_PROFILES.z95_underworld;
  else if (/Z[-_ ]?95/.test(n)) p = STARFIGHTER_PROFILES.z95;
  else if (/TIE[-_ ]?DEFENDER/.test(n)) p = STARFIGHTER_PROFILES.tiedefender;
  else if (/TIE[-_ ]?PHANTOM/.test(n)) p = STARFIGHTER_PROFILES.tiephantom;
  else if (/TIE[-_ ]?PROTOTYPE|TIE[-_ ]?ADV|VADER/.test(n)) p = STARFIGHTER_PROFILES.tieadvanced;
  else if (/TIE[-_ ]?SCOUT/.test(n)) p = STARFIGHTER_PROFILES.tiescout;
  else if (/TIE[-_ ]?BOMBER|BOMBER/.test(n) || cats?.has('BOMBER')) p = STARFIGHTER_PROFILES.tiebomber;
  else if (/TIE[-_ ]?INTERCEPTOR|INTERCEPTOR/.test(n)) p = STARFIGHTER_PROFILES.interceptor;
  else if (/TIE[-_ ]?FIGHTER|TIE/.test(n)) p = STARFIGHTER_PROFILES.light;
  if (typeof type === 'object') type._sbfProfile = p;
  return p;
}

// Archetypes: every craft a mod brings flies on our own balance curve as one of these, its base profile and its
// squadron's size (the mods' twelve-craft squadrons come down to ours). The faction table (sffactions.js) names a
// craft's archetype, and can tweak its profile so craft of one archetype still differ.
export const SF_ARCHETYPES = {
  light: { profile: 'light', size: 7 }, // TIE Fighter
  multirole: { profile: 'xwing', size: 5 }, // X-wing
  interceptor: { profile: 'interceptor', size: 5 }, // TIE Interceptor / A-wing
  heavy: { profile: 'tiedefender', size: 3 }, // TIE Defender: a heavy fighter, counted as a bomber
  bomber: { profile: 'ywing', size: 3 }, // Y-wing / TIE Bomber
  heavyBomber: { profile: 'bwing', size: 3 }, // B-wing
  heroAce: { profile: 'hero_xwing', size: 6 }, // an ace wing (Red Squadron)
  heroFreighter: { profile: 'falcon', size: 1 }, // a hero freighter (Millennium Falcon)
  heroGunship: { profile: 'slave1', size: 1 } // a hero gunship (Slave I)
};

// Gives a craft type its archetype: the profile it flies with (and any tweak of it) and its squadron size.
export function setCraftArchetype(type, arch, { size, tweak } = {}) {
  const a = SF_ARCHETYPES[arch];
  if (!type || !a) return;
  const base = STARFIGHTER_PROFILES[a.profile];
  type._sbfProfile = tweak ? { ...base, ...tweak, id: base.id } : base;
  type._sfArch = arch;
  type._sfSquadSize = size || a.size;
}

// How many craft a squadron of `type` flies in a Starfighter battle: its archetype's size where the faction table
// gives one, else (a mod's twelve-craft squadron no table names) a bomber's or a multirole's; null leaves it as is.
const SQUAD_MAX = 7;
export function squadSizeFor(type, lead) {
  if (!type) return null;
  if (type._sfSquadSize) return type._sfSquadSize;
  if (lead?._sfSquadSize) return lead._sfSquadSize;
  const n = type.list?.('Squadron_Units')?.length || 0;
  if (n <= SQUAD_MAX) return null;
  return lead?.categories?.().has('BOMBER') ? SF_ARCHETYPES.bomber.size : SF_ARCHETYPES.multirole.size;
}

// Afterburners: how much each class of craft carries, how much more every craft has than it used to (BOOST_AMOUNT), and
// how fast it comes back against what it used to (BOOST_REGEN: the same for every craft, so a bigger tank takes longer
// to fill). Classes follow the Hangar's; any craft not listed is multirole.
// Heroes have a class of their own: the most of any craft.
const BOOST_CLASS = { hero: 1.3, multirole: 1.15, interceptor: 1, bomber: 0.85 };
const BOOST_AMOUNT = 1.2;
export const BOOST_REGEN = 0.9;
const BOOST_CLASS_OF = {
  awing: 'interceptor',
  vwing: 'interceptor',
  interceptor: 'interceptor',
  tiephantom: 'interceptor',
  starviper: 'interceptor',
  ywing: 'bomber',
  bwing: 'bomber',
  tiebomber: 'bomber',
  skipray: 'bomber',
  hero_xwing: 'hero',
  falcon: 'hero',
  slave1: 'hero',
  ig2000: 'hero',
  houndstooth: 'hero'
};

// Vader's TIE Advanced shares its profile with the ordinary one, so it is known by name.
export const boostClassOf = type =>
  /VADER/i.test(typeof type === 'string' ? type : type?.name || '') ? 'hero' : BOOST_CLASS_OF[starfighterProfileForType(type).id] || 'multirole';

// The size of a craft's afterburner tank, where 1 is what every craft used to have.
export const boostTankOf = type => BOOST_CLASS[boostClassOf(type)] * BOOST_AMOUNT;

export function starfighterHasSFoils(unitOrType) {
  if (!unitOrType) return false;
  if (Array.isArray(unitOrType.abilities)) {
    return unitOrType.abilities.some(a => a.def?.kind === 'SPOILER_LOCK');
  }
  const n = String(unitOrType.type?.name || unitOrType.name || '').toUpperCase();
  return /X[-_ ]?WING|B[-_ ]?WING|V[-_ ]?WING|ARC[-_ ]?170/.test(n);
}

// Single source of truth for ship capabilities shared across sim, 3rd-person HUD, and 1st-person MFD.
// How an AI pilot's craft flies in the Starfighter modes: as a player's of the same class does (battlefrontflight.js).
// `pace` its full throttle against its top speed, `floor` its slowest against that, `up` and `down` how fast it gains
// and sheds speed (shares of its whole range of speed a second: a player's crosses nine tenths of it in about 8.8
// damp seconds speeding up and 11.9 slowing down), and `yaw` how fast it turns at full throttle (radians a second). Its pilot's skill decides how much of
// that turn it uses (fotgflightai.js).
export function sfCraftFlight(type) {
  type = type?.type || type;
  if (type?._sfFlight) return type._sfFlight;
  const p = starfighterProfileForType(type),
    floor = p.minSpeedFrac ?? (p.damp <= 0.21 ? 0.28 : p.damp <= 0.29 ? 0.24 : 0.2),
    span = 0.9;
  const out = { pace: p.speedScale || 1, floor, up: span / (8.8 * p.damp), down: span / (11.9 * p.damp), yaw: p.yawRate * 0.9 };
  if (type && typeof type === 'object') type._sfFlight = out;
  return out;
}

export function starfighterCapabilities(unit) {
  const type = unit?.type || unit;
  const profile = starfighterProfileForType(type);
  const hasSFoils = starfighterHasSFoils(unit);
  const hasTorpHp = !!unit?.hardpoints?.some(h => h.isWeapon && h.alive && h.proj && /TORPEDO|MISSILE/i.test(h.proj.name));
  const canTorp = !!(hasTorpHp || profile.canTorp);
  return {
    profile,
    hasSFoils,
    hasAutoTurret: !!profile.hasAutoTurret,
    canTorp,
    ordnanceKind: profile.ordnanceKind || (canTorp ? 'torpedo' : 'none'),
    torpMax: canTorp ? profile.torpMax || 6 : 0,
    torpLockTime: profile.torpLockTime || 2.0,
    fireCd: profile.fireCd || 0.145,
    engColor: profile.engColor || [1.0, 0.65, 0.65]
  };
}

// Rest-pose bone world matrices for ALO model data (identical to collmesh.js).
function restBones(data) {
  const out = [];
  const world = i => {
    if (out[i]) return out[i];
    const b = data.bones[i],
      m = b.matrix || [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
    if (b.parent < 0 || b.parent === i) return (out[i] = m);
    const p = world(b.parent),
      r = new Array(12);
    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 3; col++) r[row * 4 + col] = p[row * 4] * m[col] + p[row * 4 + 1] * m[4 + col] + p[row * 4 + 2] * m[8 + col];
      r[row * 4 + 3] = p[row * 4] * m[3] + p[row * 4 + 1] * m[7] + p[row * 4 + 2] * m[11] + p[row * 4 + 3];
    }
    return (out[i] = r);
  };
  for (let i = 0; i < data.bones.length; i++) world(i);
  return out;
}

function clusterNozzleVerts(mesh, bones) {
  const m = bones[mesh.bone] || [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
  const groups = new Map();
  for (const sub of mesh.subs) {
    const g = sub.geometry;
    if (!g?.vertices?.pos) continue;
    const P = g.vertices.pos;
    for (let i = 0; i < g.nVerts; i++) {
      const x = P[i * 3],
        y = P[i * 3 + 1],
        z = P[i * 3 + 2];
      const wx = m[0] * x + m[1] * y + m[2] * z + m[3];
      const wy = m[4] * x + m[5] * y + m[6] * z + m[7];
      const wz = m[8] * x + m[9] * y + m[10] * z + m[11];
      // Game-local unscaled coords: gx = -wy (forward), gy = wx (left), gz = wz (up)
      const gx = -wy,
        gy = wx,
        gz = wz;
      const key = (gy > 0.35 ? 'L' : gy < -0.35 ? 'R' : 'C') + (gz > 0.35 ? 'U' : gz < -0.35 ? 'D' : 'M');
      const grp = groups.get(key) || { n: 0, x: 0, y: 0, z: 0 };
      grp.n++;
      grp.x += gx;
      grp.y += gy;
      grp.z += gz;
      groups.set(key, grp);
    }
  }
  const out = [];
  for (const g of groups.values()) {
    out.push({ x: g.x / g.n, y: g.y / g.n, z: g.z / g.n });
  }
  return out;
}

const nozzleCache = new WeakMap();

// Automatically extracts exact engine nozzle centers from the unit's ALO `engines` / `engines01` meshes,
// cached per ALO model. Returns { open: [{x,y,z}...], closed: [{x,y,z}...] } in unscaled model coords,
// or falls back to the ship's profile fallbackNozzles (scaled to 1.0) if the ALO has no engine mesh.
export function engineNozzlesForUnit(unit, foilBlend = 1) {
  const sc = unit?.scale || 0.7;
  const type = unit?.type;
  const mdlName = type?.str?.('Space_Model_Name');
  const data = unit?.rawModel || (mdlName ? getModelData(mdlName) : null);
  let pair = null;
  if (data && data.meshes) {
    pair = nozzleCache.get(data);
    if (pair === undefined) {
      const bones = restBones(data);
      const openMesh =
        data.meshes.find(m => /^engines$/i.test(m.name || '')) ||
        data.meshes.find(m => /engine/i.test(m.name || '') && !/particle/i.test(m.name || ''));
      const closedMesh = data.meshes.find(m => /^engines01$/i.test(m.name || ''));
      const open = openMesh ? clusterNozzleVerts(openMesh, bones) : null;
      const closed = closedMesh ? clusterNozzleVerts(closedMesh, bones) : null;
      pair = open && open.length ? { open, closed: closed && closed.length === open.length ? closed : null } : null;
      nozzleCache.set(data, pair);
    }
  }
  if (pair) {
    if (pair.closed && foilBlend < 0.999) {
      const t = Math.max(0, Math.min(1, foilBlend));
      return pair.open.map((o, i) => {
        const c = pair.closed[i];
        return {
          x: (c.x + (o.x - c.x) * t) * sc,
          y: (c.y + (o.y - c.y) * t) * sc,
          z: (c.z + (o.z - c.z) * t) * sc
        };
      });
    }
    return pair.open.map(o => ({ x: o.x * sc, y: o.y * sc, z: o.z * sc }));
  }
  const prof = starfighterProfileForType(type);
  const k = unit?.craftSize || sc / 0.7;
  return prof.fallbackNozzles.map(n => ({ x: n.x * k, y: n.y * k, z: n.z * k }));
}
