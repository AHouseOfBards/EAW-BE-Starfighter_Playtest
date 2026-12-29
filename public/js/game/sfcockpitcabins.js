// The cabins built from the kit (sfcockpitkit.js), one for each cockpit id that has been rebuilt; the other ids still have
// theirs in sfcockpitview.js and sfcockpitthemes.js. A cabin says what it is made of, how its screens look and glow, and
// `build(k)` puts it together. Every part is there for something: its label or its place says what.
//
// To make one: starfighter-mods.md, section 12.

import { droid, republic, royal, separatist } from './sfcabinsclone.js';
import { broadsword, longsword, sabre } from './sfcabinshalo.js';
import { scimitar, tieAdvanced, tieBomber, tieDefender, tieFighter, tieInterceptor, tiePhantom, tieV38 } from './sfcabinsimperial.js';
import { vongChamber } from './sfcabinschamber.js';
import { sekotan } from './sfcabinssekotan.js';
import { banshee } from './sfcabinscov.js';
import { heavy } from './sfcabinscerastes.js';
import { seraph } from './sfcabinsseraph.js';
import { vongSkipper } from './sfcabinsvong.js';
import { COVENANT_LOOK, GROWN_LOOK, SEKOT_LOOK } from './sfcockpitgrown.js';
import { actis, besuliik, clanFighter, cutlass, davaab, fang, gauntlet, ginivex, hexBomber, hWing, janah, kimogila, kWing, missileBoat, pursuer, morningStar, ntb, ntbWedge, porax, scyk, torrent, tWing, umbaran, vigilance } from './sfcabinsown.js';
import { inPaint } from './sfcabinparts.js';
import { printOf } from './sfcabinwords.js';
import { awing, bwing, ewing, falcon, vwing, xwing, ywing, z95 } from './sfcabinsrebel.js';
import { chiss, corporate, gunboat, hutt, veteran } from './sfcabinsrim.js';
import { houndstooth, ig2000, pirate, skipray, slave1, starviper } from './sfcabinsunderworld.js';

// `bare`: the metal its paint wears down to, `worn`: how far it has (0: in service, 0.05: old, below 0: well kept). `glow`: the light its screens cast (where from, how fast it fades, its color),
// twice. `mfd`: its screens' own colors (CockpitView.drawMfdScreens). `turn`: how far its stick and levers go.
export const CABINS = {
  rebel_xwing: {
    seed: 65,
    mid: [0, 0.05, -0.12],
    far: 0.62,
    bare: [0.42, 0.42, 0.41],
    worn: 0.02,
    glow: [
      [[0, -0.16, -0.46, 60], [0.12, 0.095, 0.04]],
      [[0, -0.27, -0.3, 30], [0.03, 0.028, 0.022]]
    ],
    foils: 0.33,
    build: xwing
  },
  rebel_ywing: {
    seed: 12,
    mid: [0, 0.05, -0.12],
    far: 0.62,
    bare: [0.44, 0.43, 0.4],
    worn: 0.06,
    glow: [
      [[0, -0.16, -0.46, 60], [0.12, 0.08, 0.03]],
      [[0, -0.27, -0.3, 30], [0.03, 0.028, 0.022]]
    ],
    build: ywing
  },
  tie_standard: {
    seed: 77,
    mid: [0, 0, -0.05],
    far: 0.75,
    bare: [0.34, 0.35, 0.37],
    worn: -0.05,
    glow: [
      [[0, -0.16, -0.46, 60], [0.075, 0.08, 0.09]],
      [[0.2, 0.3, 0.05, 1.5], [0.27, 0.19, 0.185]]
    ],
    mfd: { frame: '#5b6067', bright: '#d3d8de', head: ['rgba(120, 26, 18, 0.9)', 'rgba(40, 10, 9, 0.95)'], line: 'rgba(170, 182, 196, 0.42)', grid: 'rgba(140, 150, 165, 0.3)', scan: 'rgba(170, 185, 205, 0.03)', well: 'rgba(6, 7, 9, 0.97)' },
    build: tieFighter
  },
  halo_broadsword: {
    seed: 41,
    mid: [0, 0, -0.12],
    far: 0.72,
    bare: [0.44, 0.46, 0.48],
    worn: -0.01,
    glow: [
      [[0, -0.16, -0.46, 55], [0.03, 0.105, 0.14]],
      [[0, 0.16, -0.5, 14], [0.05, 0.026, 0.008]]
    ],
    mfd: { frame: '#2f7f9e', bright: '#8fe6ff', head: ['rgba(16, 74, 98, 0.92)', 'rgba(6, 28, 40, 0.95)'], line: 'rgba(96, 200, 236, 0.45)', grid: 'rgba(76, 164, 200, 0.34)', scan: 'rgba(96, 200, 236, 0.035)', well: 'rgba(4, 12, 17, 0.97)' },
    build: broadsword
  },
  rebel_bwing: {
    seed: 26,
    mid: [0, 0, -0.1],
    far: 0.68,
    bare: [0.5, 0.5, 0.49],
    worn: -0.03,
    glow: [
      [[0, -0.16, -0.46, 60], [0.03, 0.09, 0.12]],
      [[0, -0.27, -0.3, 30], [0.02, 0.028, 0.032]]
    ],
    mfd: { frame: '#3b7f92', bright: '#a8ecff', head: ['rgba(18, 72, 90, 0.92)', 'rgba(7, 28, 38, 0.95)'], line: 'rgba(104, 204, 232, 0.45)', grid: 'rgba(84, 168, 194, 0.34)', scan: 'rgba(104, 204, 232, 0.035)', well: 'rgba(4, 12, 16, 0.97)' },
    build: bwing
  },
  rebel_awing: {
    seed: 21,
    mid: [0, 0.05, -0.12],
    far: 0.64,
    bare: [0.6, 0.6, 0.6],
    worn: -0.01,
    glow: [
      [[0, -0.16, -0.46, 60], [0.075, 0.085, 0.09]],
      [[0, -0.27, -0.3, 30], [0.03, 0.03, 0.03]]
    ],
    mfd: { frame: '#6d7f86', bright: '#eef6f8', head: ['rgba(110, 28, 18, 0.92)', 'rgba(44, 12, 9, 0.95)'], line: 'rgba(170, 214, 224, 0.42)', grid: 'rgba(140, 178, 188, 0.3)', scan: 'rgba(170, 214, 224, 0.03)', well: 'rgba(7, 10, 12, 0.97)' },
    build: awing
  },
  rebel_vwing: {
    seed: 32,
    mid: [0, 0.05, -0.12],
    far: 0.62,
    bare: [0.5, 0.5, 0.5],
    worn: -0.01,
    glow: [
      [[0, -0.16, -0.46, 60], [0.05, 0.1, 0.095]],
      [[0, -0.27, -0.3, 30], [0.025, 0.03, 0.03]]
    ],
    mfd: { frame: '#4a8a82', bright: '#bff7ee', head: ['rgba(92, 24, 20, 0.92)', 'rgba(38, 10, 9, 0.95)'], line: 'rgba(110, 220, 205, 0.42)', grid: 'rgba(90, 180, 168, 0.32)', scan: 'rgba(110, 220, 205, 0.03)', well: 'rgba(5, 13, 12, 0.97)' },
    build: vwing
  },
  rebel_z95: {
    seed: 95,
    mid: [0, 0.05, -0.12],
    far: 0.62,
    bare: [0.5, 0.47, 0.4],
    worn: 0.07,
    glow: [
      [[0, -0.16, -0.46, 60], [0.05, 0.11, 0.06]],
      [[0, -0.27, -0.3, 30], [0.032, 0.03, 0.02]]
    ],
    mfd: { frame: '#4c7a55', bright: '#d8ffe4', head: ['rgba(26, 74, 40, 0.92)', 'rgba(9, 28, 16, 0.95)'], line: 'rgba(116, 240, 160, 0.42)', grid: 'rgba(90, 190, 126, 0.32)', scan: 'rgba(116, 240, 160, 0.045)', well: 'rgba(5, 13, 8, 0.97)' },
    build: z95
  },
  rebel_falcon: {
    seed: 13,
    mid: [0.42, 0.1, -0.2],
    far: 1.3,
    bare: [0.46, 0.44, 0.4],
    worn: 0.05,
    glow: [
      [[0, -0.16, -0.46, 40], [0.07, 0.08, 0.09]],
      [[0.42, 0.3, 0.8, 3], [0.05, 0.047, 0.04]]
    ],
    mfd: { frame: '#5c7f9c', bright: '#dcebff', head: ['rgba(26, 58, 98, 0.92)', 'rgba(10, 22, 40, 0.95)'], line: 'rgba(110, 176, 240, 0.42)', grid: 'rgba(90, 146, 200, 0.32)', scan: 'rgba(110, 176, 240, 0.03)', well: 'rgba(5, 9, 15, 0.97)' },
    build: falcon
  },
  tie_interceptor: {
    seed: 78,
    mid: [0, 0, -0.05],
    far: 0.75,
    bare: [0.36, 0.37, 0.39],
    worn: -0.04,
    glow: [
      [[0, -0.16, -0.46, 60], [0.085, 0.08, 0.085]],
      [[0.2, 0.3, 0.05, 1.5], [0.36, 0.25, 0.24]]
    ],
    mfd: { frame: '#5b6067', bright: '#d3d8de', head: ['rgba(120, 26, 18, 0.9)', 'rgba(40, 10, 9, 0.95)'], line: 'rgba(170, 182, 196, 0.42)', grid: 'rgba(140, 150, 165, 0.3)', scan: 'rgba(170, 185, 205, 0.03)', well: 'rgba(6, 7, 9, 0.97)' },
    build: tieInterceptor
  },
  tie_bomber: {
    seed: 79,
    mid: [0, 0, -0.05],
    far: 0.75,
    bare: [0.4, 0.39, 0.34],
    worn: 0.06,
    glow: [
      [[0, -0.16, -0.46, 60], [0.085, 0.078, 0.06]],
      [[0.2, 0.3, 0.05, 1.5], [0.38, 0.33, 0.22]]
    ],
    mfd: { frame: '#6b6a58', bright: '#e6dfc4', head: ['rgba(110, 74, 16, 0.92)', 'rgba(40, 27, 8, 0.95)'], line: 'rgba(214, 190, 130, 0.42)', grid: 'rgba(214, 190, 130, 0.28)', scan: 'rgba(214, 190, 130, 0.03)', well: 'rgba(6, 7, 9, 0.97)' },
    build: tieBomber
  },
  tie_defender: {
    seed: 80,
    mid: [0, 0, -0.05],
    far: 0.75,
    bare: [0.5, 0.52, 0.55],
    worn: -0.1,
    glow: [
      [[0, -0.16, -0.46, 60], [0.08, 0.095, 0.11]],
      [[0.2, 0.3, 0.05, 1.8], [0.2, 0.26, 0.33]]
    ],
    mfd: { frame: '#73808c', bright: '#e4eef8', head: ['rgba(28, 74, 120, 0.92)', 'rgba(10, 27, 46, 0.95)'], line: 'rgba(140, 196, 240, 0.42)', grid: 'rgba(140, 196, 240, 0.28)', scan: 'rgba(140, 196, 240, 0.03)', well: 'rgba(6, 7, 9, 0.97)' },
    build: tieDefender
  },
  tie_advanced: {
    seed: 81,
    mid: [0, 0, -0.05],
    far: 0.75,
    bare: [0.3, 0.3, 0.32],
    worn: -0.2,
    glow: [
      [[0, -0.16, -0.46, 60], [0.085, 0.075, 0.078]],
      [[0.2, 0.3, 0.05, 1.3], [0.6, 0.4, 0.39]]
    ],
    mfd: { frame: '#3a3c42', bright: '#d6d8dc', head: ['rgba(124, 14, 10, 0.92)', 'rgba(42, 6, 5, 0.95)'], line: 'rgba(190, 150, 150, 0.42)', grid: 'rgba(190, 150, 150, 0.28)', scan: 'rgba(190, 150, 150, 0.03)', well: 'rgba(6, 7, 9, 0.97)' },
    build: tieAdvanced
  },
  tie_phantom: {
    seed: 82,
    mid: [0, 0, -0.05],
    far: 0.75,
    bare: [0.4, 0.4, 0.46],
    worn: -0.1,
    glow: [
      [[0, -0.16, -0.46, 60], [0.08, 0.075, 0.105]],
      [[0.2, 0.3, 0.05, 1.5], [0.2, 0.17, 0.34]]
    ],
    mfd: { frame: '#5a5878', bright: '#dcd8f4', head: ['rgba(62, 44, 128, 0.92)', 'rgba(22, 16, 48, 0.95)'], line: 'rgba(164, 146, 240, 0.42)', grid: 'rgba(164, 146, 240, 0.28)', scan: 'rgba(164, 146, 240, 0.03)', well: 'rgba(6, 7, 9, 0.97)' },
    build: tiePhantom
  },
  slave1: {
    seed: 31,
    mid: [0, 0.1, -0.15],
    far: 0.85,
    bare: [0.5, 0.48, 0.42],
    worn: 0.08,
    glow: [
      [[0, -0.16, -0.46, 60], [0.09, 0.07, 0.05]],
      [[0, 0.3, 0.1, 6], [0.07, 0.03, 0.016]]
    ],
    mfd: { frame: '#6d6a50', bright: '#f0e6c4', head: ['rgba(112, 36, 20, 0.92)', 'rgba(40, 14, 9, 0.95)'], line: 'rgba(214, 170, 110, 0.42)', grid: 'rgba(190, 150, 96, 0.3)', scan: 'rgba(214, 170, 110, 0.035)', well: 'rgba(12, 9, 6, 0.97)' },
    build: slave1
  },
  zann_starviper: {
    seed: 44,
    mid: [0, 0.1, -0.1],
    far: 0.85,
    bare: [0.62, 0.5, 0.28],
    worn: -0.12,
    glow: [
      [[0, -0.16, -0.46, 60], [0.05, 0.085, 0.065]],
      [[0.1, 0.4, 0.1, 2.2], [0.24, 0.17, 0.1]]
    ],
    mfd: { frame: '#8a6d34', bright: '#f2e2b4', head: ['rgba(96, 28, 24, 0.92)', 'rgba(38, 12, 10, 0.95)'], line: 'rgba(206, 172, 104, 0.45)', grid: 'rgba(120, 196, 160, 0.3)', scan: 'rgba(150, 220, 190, 0.03)', well: 'rgba(5, 11, 9, 0.97)' },
    build: starviper
  },
  zann_houndstooth: {
    seed: 66,
    mid: [0, 0.1, -0.1],
    far: 1.1,
    bare: [0.55, 0.47, 0.36],
    worn: 0.1,
    glow: [
      [[0, -0.16, -0.46, 50], [0.1, 0.07, 0.035]],
      [[-0.3, 0.42, -0.3, 1.8], [0.32, 0.18, 0.08]]
    ],
    mfd: { frame: '#8a5a30', bright: '#ffdcae', head: ['rgba(122, 58, 18, 0.92)', 'rgba(44, 22, 8, 0.95)'], line: 'rgba(230, 160, 90, 0.42)', grid: 'rgba(200, 140, 80, 0.3)', scan: 'rgba(230, 160, 90, 0.035)', well: 'rgba(12, 8, 5, 0.97)' },
    build: houndstooth
  },
  zann_pirate: {
    seed: 73,
    mid: [0, 0.05, -0.1],
    far: 0.7,
    bare: [0.52, 0.51, 0.48],
    worn: 0.12,
    glow: [
      [[0, -0.16, -0.46, 60], [0.06, 0.08, 0.055]],
      [[0.1, 0.3, 0.15, 2.4], [0.16, 0.15, 0.12]]
    ],
    mfd: { frame: '#6a7a5c', bright: '#e4f0cc', head: ['rgba(58, 84, 40, 0.92)', 'rgba(20, 32, 14, 0.95)'], line: 'rgba(170, 220, 130, 0.42)', grid: 'rgba(140, 186, 106, 0.3)', scan: 'rgba(170, 220, 130, 0.04)', well: 'rgba(8, 11, 6, 0.97)' },
    build: pirate
  },
  zann_ig2000: {
    seed: 88,
    mid: [0, 0.05, -0.1],
    far: 0.8,
    bare: [0.5, 0.52, 0.54],
    worn: -0.14,
    glow: [
      [[0, -0.16, -0.46, 60], [0.08, 0.06, 0.06]],
      [[0, 0.25, -0.2, 2], [0.26, 0.17, 0.17]]
    ],
    mfd: { frame: '#6d747a', bright: '#eef2f6', head: ['rgba(120, 18, 12, 0.92)', 'rgba(42, 8, 6, 0.95)'], line: 'rgba(200, 210, 220, 0.42)', grid: 'rgba(170, 180, 190, 0.3)', scan: 'rgba(200, 210, 220, 0.03)', well: 'rgba(7, 8, 9, 0.97)' },
    build: ig2000
  },
  zann_skipray: {
    seed: 12,
    mid: [0.38, 0.1, -0.2],
    far: 1.3,
    bare: [0.48, 0.48, 0.46],
    worn: 0.04,
    glow: [
      [[0, -0.16, -0.46, 50], [0.085, 0.08, 0.05]],
      [[0.38, 0.4, 0.0, 1.2], [0.2, 0.18, 0.13]]
    ],
    mfd: { frame: '#7a7450', bright: '#f4ecc4', head: ['rgba(96, 74, 18, 0.92)', 'rgba(34, 27, 8, 0.95)'], line: 'rgba(224, 196, 110, 0.42)', grid: 'rgba(190, 166, 92, 0.3)', scan: 'rgba(224, 196, 110, 0.035)', well: 'rgba(9, 9, 7, 0.97)' },
    build: skipray
  },
  gen_republic: {
    seed: 170,
    mid: [0, 0.1, -0.1],
    far: 0.75,
    bare: [0.6, 0.6, 0.58],
    worn: 0.02,
    glow: [
      [[0, -0.16, -0.46, 60], [0.06, 0.08, 0.1]],
      [[0.1, 0.35, 0.2, 2.2], [0.12, 0.13, 0.15]]
    ],
    mfd: { frame: '#7f8a96', bright: '#e8f2fb', head: ['rgba(112, 34, 30, 0.92)', 'rgba(42, 13, 12, 0.95)'], line: 'rgba(150, 205, 240, 0.42)', grid: 'rgba(130, 185, 220, 0.3)', scan: 'rgba(150, 205, 240, 0.03)', well: 'rgba(8, 11, 14, 0.97)' },
    build: republic
  },
  gen_separatist: {
    seed: 61,
    mid: [0, 0.1, -0.1],
    far: 0.8,
    bare: [0.62, 0.54, 0.36],
    worn: -0.02,
    glow: [
      [[0, -0.16, -0.46, 60], [0.06, 0.085, 0.045]],
      [[0.2, 0.35, 0.05, 1.6], [0.27, 0.29, 0.16]]
    ],
    mfd: { frame: '#7d7056', bright: '#e4f6bc', head: ['rgba(62, 84, 24, 0.92)', 'rgba(24, 33, 10, 0.95)'], line: 'rgba(176, 226, 110, 0.42)', grid: 'rgba(150, 196, 92, 0.3)', scan: 'rgba(176, 226, 110, 0.03)', well: 'rgba(9, 10, 6, 0.97)' },
    build: separatist
  },
  gen_droid: {
    seed: 11,
    mid: [0, 0.1, -0.1],
    far: 0.8,
    bare: [0.36, 0.38, 0.41],
    worn: -0.14,
    glow: [
      [[0, -0.16, -0.46, 60], [0.05, 0.075, 0.1]],
      [[0.18, 0.25, 0.05, 1.7], [0.24, 0.27, 0.33]]
    ],
    mfd: { frame: '#5d6873', bright: '#dff1ff', head: ['rgba(20, 60, 98, 0.92)', 'rgba(8, 23, 38, 0.95)'], line: 'rgba(120, 200, 245, 0.42)', grid: 'rgba(110, 185, 230, 0.3)', scan: 'rgba(120, 200, 245, 0.03)', well: 'rgba(5, 8, 12, 0.97)' },
    build: droid
  },
  gen_royal: {
    seed: 40,
    mid: [0, 0.1, -0.1],
    far: 0.75,
    bare: [0.8, 0.66, 0.38],
    worn: -0.25,
    glow: [
      [[0, -0.16, -0.46, 60], [0.1, 0.08, 0.05]],
      [[0.1, 0.35, 0.2, 2.2], [0.14, 0.12, 0.09]]
    ],
    mfd: { frame: '#a8873f', bright: '#fbeec4', head: ['rgba(98, 40, 32, 0.92)', 'rgba(38, 16, 13, 0.95)'], line: 'rgba(230, 196, 120, 0.45)', grid: 'rgba(140, 200, 205, 0.3)', scan: 'rgba(230, 196, 120, 0.03)', well: 'rgba(12, 8, 7, 0.97)' },
    build: royal
  },
  gen_chiss: {
    seed: 92,
    mid: [0, 0.1, -0.1],
    far: 0.85,
    bare: [0.6, 0.68, 0.8],
    worn: -0.3,
    glow: [
      [[0, -0.16, -0.46, 60], [0.04, 0.075, 0.12]],
      [[0.2, 0.3, 0.05, 1.6], [0.2, 0.27, 0.4]]
    ],
    mfd: { frame: '#51698c', bright: '#dcecff', head: ['rgba(20, 58, 108, 0.92)', 'rgba(8, 22, 42, 0.95)'], line: 'rgba(110, 180, 255, 0.45)', grid: 'rgba(110, 180, 255, 0.28)', scan: 'rgba(110, 180, 255, 0.03)', well: 'rgba(4, 7, 13, 0.97)' },
    build: chiss
  },
  gen_veteran: {
    seed: 29,
    mid: [0, 0.1, -0.1],
    far: 0.85,
    bare: [0.54, 0.53, 0.5],
    worn: 0.12,
    glow: [
      [[0, -0.16, -0.46, 60], [0.08, 0.07, 0.045]],
      [[0.18, 0.32, 0.1, 1.7], [0.26, 0.23, 0.17]]
    ],
    mfd: { frame: '#7a786a', bright: '#f2e8cc', head: ['rgba(100, 62, 20, 0.92)', 'rgba(38, 24, 9, 0.95)'], line: 'rgba(226, 186, 116, 0.42)', grid: 'rgba(120, 206, 170, 0.28)', scan: 'rgba(226, 186, 116, 0.035)', well: 'rgba(9, 9, 8, 0.97)' },
    build: veteran
  },
  gen_hutt: {
    seed: 57,
    mid: [0, 0.1, -0.1],
    far: 0.85,
    bare: [0.6, 0.5, 0.3],
    worn: 0.06,
    glow: [
      [[0, -0.16, -0.46, 60], [0.08, 0.08, 0.035]],
      [[0.2, 0.32, 0.05, 1.6], [0.32, 0.28, 0.16]]
    ],
    mfd: { frame: '#7a6a3c', bright: '#f0e8b0', head: ['rgba(98, 52, 18, 0.92)', 'rgba(38, 20, 8, 0.95)'], line: 'rgba(216, 196, 100, 0.42)', grid: 'rgba(216, 196, 100, 0.28)', scan: 'rgba(216, 196, 100, 0.03)', well: 'rgba(10, 10, 6, 0.97)' },
    build: hutt
  },
  gen_gunboat: {
    seed: 78,
    mid: [0, 0.1, -0.1],
    far: 0.85,
    bare: [0.6, 0.62, 0.65],
    worn: 0.03,
    glow: [
      [[0, -0.16, -0.46, 60], [0.08, 0.085, 0.1]],
      [[0.22, 0.32, 0.05, 1.5], [0.36, 0.38, 0.43]]
    ],
    mfd: { frame: '#79818c', bright: '#f0f4fa', head: ['rgba(110, 26, 22, 0.92)', 'rgba(42, 10, 9, 0.95)'], line: 'rgba(180, 196, 214, 0.42)', grid: 'rgba(180, 196, 214, 0.28)', scan: 'rgba(180, 196, 214, 0.03)', well: 'rgba(7, 8, 10, 0.97)' },
    build: gunboat
  },
  gen_corporate: {
    seed: 12,
    mid: [0, 0.1, -0.1],
    far: 0.85,
    bare: [0.6, 0.6, 0.6],
    worn: 0.1,
    glow: [
      [[0, -0.16, -0.46, 60], [0.05, 0.1, 0.1]],
      [[0, 0.32, 0.1, 1.9], [0.12, 0.13, 0.13]]
    ],
    mfd: { frame: '#6f8886', bright: '#e2fbf6', head: ['rgba(18, 84, 80, 0.92)', 'rgba(7, 32, 31, 0.95)'], line: 'rgba(90, 214, 200, 0.42)', grid: 'rgba(90, 214, 200, 0.28)', scan: 'rgba(90, 214, 200, 0.03)', well: 'rgba(5, 11, 12, 0.97)' },
    build: corporate
  },
  halo_sabre: {
    seed: 104,
    mid: [0, 0.1, -0.1],
    far: 0.85,
    bare: [0.56, 0.57, 0.5],
    worn: 0.05,
    glow: [
      [[0, -0.16, -0.46, 60], [0.045, 0.1, 0.055]],
      [[0.2, 0.3, 0.05, 1.7], [0.2, 0.22, 0.16]]
    ],
    mfd: { frame: '#4f7a56', bright: '#c9ffd4', head: ['rgba(18, 82, 40, 0.92)', 'rgba(7, 32, 16, 0.95)'], line: 'rgba(108, 255, 142, 0.42)', grid: 'rgba(108, 255, 142, 0.28)', scan: 'rgba(108, 255, 142, 0.03)', well: 'rgba(4, 11, 6, 0.97)' },
    build: sabre
  },
  halo_longsword: {
    seed: 709,
    mid: [0.43, 0.1, 0],
    far: 1.5,
    bare: [0.56, 0.55, 0.5],
    worn: 0.16,
    glow: [
      [[0, -0.16, -0.46, 60], [0.1, 0.07, 0.03]],
      [[0.4, 0.4, 0.0, 0.7], [0.62, 0.54, 0.39]]
    ],
    mfd: { frame: '#8a7440', bright: '#ffe6b0', head: ['rgba(112, 72, 14, 0.92)', 'rgba(42, 27, 7, 0.95)'], line: 'rgba(255, 190, 96, 0.42)', grid: 'rgba(255, 190, 96, 0.28)', scan: 'rgba(255, 190, 96, 0.03)', well: 'rgba(12, 9, 4, 0.97)' },
    build: longsword
  },
  halo_banshee: {
    seed: 141,
    mid: [0, 0.1, -0.1],
    far: 0.85,
    bare: [0.62, 0.5, 0.86],
    worn: -0.25,
    glow: [
      [[0, -0.16, -0.46, 60], [0.05, 0.06, 0.12]],
      [[0.2, 0.3, 0.0, 1.5], [0.17, 0.18, 0.3]]
    ],
    mfd: { frame: '#6a4aa8', bright: '#e8d8ff', head: ['rgba(74, 34, 140, 0.92)', 'rgba(28, 13, 54, 0.95)'], line: 'rgba(190, 140, 255, 0.42)', grid: 'rgba(190, 140, 255, 0.28)', scan: 'rgba(190, 140, 255, 0.03)', well: 'rgba(9, 5, 16, 0.97)' },
    look: COVENANT_LOOK,
    lines: [0.3, 0.52, 0.95],
    build: banshee
  },
  halo_seraph: {
    seed: 207,
    mid: [0, 0.1, -0.1],
    far: 0.85,
    bare: [0.62, 0.68, 0.9],
    worn: -0.28,
    glow: [
      [[0, -0.16, -0.46, 60], [0.05, 0.07, 0.14]],
      [[0.2, 0.35, 0.0, 1.3], [0.24, 0.28, 0.46]]
    ],
    mfd: { frame: '#5068b0', bright: '#dce6ff', head: ['rgba(32, 58, 140, 0.92)', 'rgba(12, 22, 54, 0.95)'], line: 'rgba(130, 170, 255, 0.42)', grid: 'rgba(130, 170, 255, 0.28)', scan: 'rgba(130, 170, 255, 0.03)', well: 'rgba(5, 7, 16, 0.97)' },
    look: COVENANT_LOOK,
    lines: [0.42, 0.37, 1],
    build: seraph
  },
  halo_cov_heavy: {
    seed: 318,
    mid: [0, 0.1, -0.1],
    far: 0.85,
    bare: [0.78, 0.68, 0.56],
    worn: -0.3,
    glow: [
      [[0, -0.16, -0.46, 60], [0.05, 0.1, 0.085]],
      [[0.2, 0.35, 0.0, 1.3], [0.22, 0.24, 0.22]]
    ],
    mfd: { frame: '#3f8a76', bright: '#dcfff2', head: ['rgba(20, 92, 76, 0.92)', 'rgba(8, 36, 30, 0.95)'], line: 'rgba(110, 235, 200, 0.42)', grid: 'rgba(110, 235, 200, 0.28)', scan: 'rgba(110, 235, 200, 0.03)', well: 'rgba(5, 12, 11, 0.97)' },
    look: COVENANT_LOOK,
    lines: [0.24, 0.9, 0.66],
    build: heavy
  }
};

// Craft that are flown from another's cockpit but have a canopy, a nose or wings of their own: [name, the cockpit, the cabin].
// Such a cabin says whose cockpit it is (`of`), which its targeting computer and the weather on its glass go by.
const like = (of, build, more = {}) => ({ ...CABINS[of], of, build, ...more });
const clans = {
  seed: 66,
  mid: [0, 0.1, -0.1],
  far: 0.85,
  bare: [0.62, 0.66, 0.7],
  worn: 0.12,
  foils: 0,
  glow: [
    [[0, -0.16, -0.46, 60], [0.1, 0.075, 0.04]],
    [[0.2, 0.35, 0.05, 1.4], [0.34, 0.31, 0.27]]
  ],
  mfd: { frame: '#7d868e', bright: '#f2e6c4', head: ['rgba(78, 62, 26, 0.92)', 'rgba(30, 24, 10, 0.95)'], line: 'rgba(240, 206, 130, 0.42)', grid: 'rgba(240, 206, 130, 0.28)', scan: 'rgba(240, 206, 130, 0.03)', well: 'rgba(11, 10, 7, 0.97)' }
};
Object.assign(CABINS, {
  torrent: like('gen_republic', torrent, { seed: 419 }),
  ntb: like('gen_republic', ntb, { seed: 630 }),
  morning_star: like('gen_veteran', morningStar, { seed: 77 }),
  t_wing: like('gen_corporate', tWing, { seed: 105, worn: 0.02 }),
  h_wing: like('gen_corporate', hWing, { seed: 160, worn: -0.1 }),
  cutlass: { ...like('gen_corporate', cutlass, { seed: 9, worn: -0.1 }), of: 'rebel_ywing' },
  k_wing: { ...like('gen_corporate', kWing, { seed: 47, worn: -0.1 }), of: 'rebel_ywing' },
  pursuer: { ...like('gen_corporate', pursuer, { seed: 23, worn: -0.1 }), of: 'slave1', mfd: CABINS.slave1.mfd },
  tie_v38: like('tie_phantom', tieV38, { seed: 38 }),
  scimitar: like('tie_bomber', scimitar, { seed: 97 }),
  janah: like('gen_chiss', janah, { seed: 141 }),
  ginivex: like('gen_separatist', ginivex, { seed: 58 }),
  umbaran: like('gen_separatist', umbaran, {
    seed: 88,
    mid: [0, 0.1, -0.1],
    far: 0.85,
    bare: [0.5, 0.56, 0.58],
    worn: -0.3,
    glow: [
      [[0, -0.16, -0.46, 60], [0.05, 0.11, 0.09]],
      [[0.2, 0.35, 0.05, 1.4], [0.2, 0.32, 0.32]]
    ]
  }),
  ntb_wedge: like('gen_republic', ntbWedge, { seed: 631 }),
  porax: like('gen_separatist', porax, { seed: 38 }),
  hex_bomber: like('gen_separatist', hexBomber, { seed: 6 }),
  scyk: like('gen_hutt', scyk, { seed: 33 }),
  kimogila: like('gen_hutt', kimogila, { seed: 12 }),
  missile_boat: like('gen_gunboat', missileBoat, { seed: 75 }),
  fang: like('zann_starviper', fang, clans),
  gauntlet: like('slave1', gauntlet, clans),
  actis: like('tie_interceptor', actis, { seed: 22, mid: [0, 0.05, -0.12], bare: CABINS.gen_republic.bare, glow: CABINS.gen_republic.glow, mfd: CABINS.gen_republic.mfd, worn: 0.02, foils: 0 }),
  rebel_ewing: like('rebel_xwing', ewing, { seed: 11, foils: 0 }),
  a9: like('tie_interceptor', vigilance, {
    seed: 9,
    mid: [0, 0.1, -0.1],
    far: 0.85,
    bare: [0.6, 0.62, 0.65],
    worn: -0.05,
    foils: 0,
    glow: [
      [[0, -0.16, -0.46, 60], [0.09, 0.05, 0.05]],
      [[0.2, 0.35, 0.05, 1.4], [0.36, 0.34, 0.34]]
    ]
  })
});
// Craft of mods that are not in the base game's list of cockpits: their mod names the cockpit (sfcockpitvariants.js).
const grown = (seed, build, metal, dim, far, line) => ({
  seed,
  mid: [0, 0.08, -0.15],
  far,
  bare: metal,
  worn: -0.4,
  glow: [
    [[0, -0.16, -0.46, 60], dim],
    [[0.15, 0.25, -0.05, 1.2], metal.map(v => v * 0.62)]
  ],
  mfd: { frame: line, bright: '#fff0d8', head: ['rgba(60, 34, 24, 0.92)', 'rgba(26, 13, 9, 0.95)'], line: line + '6b', grid: line + '47', scan: line + '08', well: 'rgba(12, 7, 6, 0.97)' },
  build
});
Object.assign(CABINS, {
  gen_mandalorian: { ...clans, build: clanFighter },
  vong_skipper: { ...grown(271, vongSkipper, [0.72, 0.56, 0.42], [0.12, 0.05, 0.02], 0.85, '#c88a5a'), look: GROWN_LOOK, lines: [1, 0.44, 0.12] },
  davaab: { ...clans, seed: 41, of: 'gen_mandalorian', build: davaab },
  besuliik: { ...clans, seed: 83, of: 'gen_mandalorian', build: besuliik },
  vong_chamber: { ...grown(314, vongChamber, [0.6, 0.56, 0.66], [0.11, 0.04, 0.05], 1, '#c4707c'), look: GROWN_LOOK, lines: [1, 0.42, 0.34] },
  sekotan: { ...grown(161, sekotan, [0.62, 0.68, 0.52], [0.058, 0.055, 0.026], 0.85, '#b3bd86'), look: SEKOT_LOOK, lines: [0.8, 0.84, 0.46] }
});
for (const id in CABINS) CABINS[id].print = printOf(id);
// Craft whose hull is painted in other colors than the cabin they share: the cabin's trim follows the hull. [the cabin, the
// trim]. Only the paint differs, so a loop over the cabins (the tests, the guide to their words) leaves these out.
export const PAINTED = {
  actis_yellow: ['actis', 0xb08f1a], // Anakin's
  arc_blue: ['gen_republic', 0x222b58], // Razor Squadron's
  torrent_red: ['torrent', 0x7d2f2e],
  z95_red: ['rebel_z95', 0x7d2f2e] // the clones'
};
for (const [id, [from, trim]] of Object.entries(PAINTED)) {
  const c = CABINS[from];
  Object.defineProperty(CABINS, id, { value: { ...c, of: c.of || from, build: inPaint({ trim, mark: trim }, c.build) } });
}
const OWN = [
  [/^ANAKIN_JEDI_ETA2$/i, 'tie_interceptor', 'actis_yellow'],
  [/^RAZOR_/i, 'gen_republic', 'arc_blue'],
  [/^V19_FIGHTER$/i, 'gen_republic', 'torrent_red'],
  [/^CLONE_Z95_FIGHTER$/i, 'rebel_z95', 'z95_red'],
  [/^FANG_FIGHTER$/i, 'zann_starviper', 'fang'],
  [/^GAUNTLET$|KOMRK/i, 'slave1', 'gauntlet'],
  [/^(TORRENT|V-19)$/i, 'gen_republic', 'torrent'],
  [/^NTB_630$/i, 'gen_republic', 'ntb'],
  [/^MORNINGSTAR_/i, 'gen_veteran', 'morning_star'],
  [/^([RU]_)?T_WING$/i, 'gen_corporate', 't_wing'],
  [/^H_WING$/i, 'gen_corporate', 'h_wing'],
  [/^CUTLASS$/i, 'rebel_ywing', 'cutlass'],
  [/^(R_)?K[-_]?WING$/i, 'rebel_ywing', 'k_wing'],
  [/^PURSUER/i, 'slave1', 'pursuer'],
  [/SCIMITAR/i, 'tie_bomber', 'scimitar'],
  [/^V38_|^WHISPER_TIE/i, 'tie_phantom', 'tie_v38'],
  [/^JANAH/i, 'gen_chiss', 'janah'],
  [/^NTB630$/i, 'gen_republic', 'ntb_wedge'],
  [/^UMBARAN_FIGHTER$/i, 'gen_separatist', 'umbaran'],
  [/^P38_FIGHTER$/i, 'gen_separatist', 'porax'],
  [/^SABAOTH_BOMBER$/i, 'gen_separatist', 'hex_bomber'],
  [/^(GINIVEX|FANBLADE_FIGHTER)/i, 'gen_separatist', 'ginivex'],
  [/^SCYK/i, 'gen_hutt', 'scyk'],
  [/KIMOGILA/i, 'gen_hutt', 'kimogila'],
  [/^MISSILE_BOAT$/i, 'gen_gunboat', 'missile_boat'],
  [/DAVAAB/i, 'gen_mandalorian', 'davaab'],
  [/BES_?ULIIK/i, 'gen_mandalorian', 'besuliik'],
  [/^(R_)?E[-_]WING$/i, 'rebel_xwing', 'rebel_ewing'],
  [/ETA_?2/i, 'tie_interceptor', 'actis'],
  [/^A9$/i, 'tie_interceptor', 'a9']
];
export function cabinFor(shipType, id) {
  const s = String(shipType || '');
  return OWN.find(([re, of]) => of === id && re.test(s))?.[2] || id;
}
