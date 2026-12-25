// What is written in each cabin besides its labels (sfcockpitcabins.js gives it to the Kit): the letters it is written in,
// what this craft calls a thing that a shared panel calls something else, and what its readouts say.
//
// starfighter-languages.md has the rules, and lists all of it with its place (tools/sf-languages.mjs writes that list). In
// short: plain English about the craft or its systems, short enough to be read, no jokes, nobody's name, and nothing the
// craft does not have. What a pilot needs in the fight is not here: it stays in our letters (TOLD, sfcockpitkit.js).

// Who does not write Galactic Basic in Aurebesh. '' is our own letters.
const OTHERS = {
  mandalorian: ['fang', 'gauntlet', 'gen_mandalorian', 'davaab', 'besuliik', 'slave1'],
  huttese: ['gen_hutt', 'scyk', 'kimogila'],
  // (humans of our own Earth; and peoples whose signs are part of their cabins' own drawing)
  '': ['halo_broadsword', 'halo_sabre', 'halo_longsword', 'halo_banshee', 'halo_seraph', 'halo_cov_heavy', 'vong_skipper', 'vong_chamber', 'sekotan']
};

// `words`: what the shared panels say, and what it is on this craft. `lines`: a readout by its label, or by its number where
// it has none (the panel's list, 'readout').
const DROID = ['ASTROMECH LINKED', 'NAVIGATION READY', 'POWER BALANCED', 'NO FAULTS FOUND', 'WATCHING YOUR TAIL'],
  COMPUTER = ['FLIGHT COMPUTER READY', 'COURSE HELD', 'FUEL BALANCED', 'GUNS ALIGNED', 'NO FAULTS FOUND'],
  BOMBER = { 'FLIGHT DROID': 'BOMB COMPUTER' },
  BOMBER_SAYS = { 'FLIGHT DROID': ['BOMB COMPUTER READY', 'RELEASE HEIGHT SET', 'SPREAD SET BY PILOT', 'TURRET LINKED', 'NO FAULTS FOUND'] };

export const WORDS = {
  rebel_xwing: { lines: { ASTROMECH: ['DROID LINKED', 'COURSE SET', 'S-FOILS OK'] } },
  rebel_ywing: { lines: { ASTROMECH: ['DROID LINKED', 'BOTH ENGINES WARM', 'TURRET POWER GOOD'] } },
  rebel_bwing: { lines: { 'WEAPONS HEAT': ['LASERS COOL', 'ION CANNONS COOL', 'COCKPIT LEVEL'] } },
  rebel_vwing: { words: { 'LIFE SUPPORT': 'SUIT SUPPLY' }, lines: { 'FLIGHT DROID': ['DROID LINKED', 'COURSE HELD'] } },
  rebel_falcon: { lines: { HYPERDRIVE: ['HYPERDRIVE READY', 'BACKUP DRIVE STANDING BY', 'COURSE NOT SET'], CARGO: ['HOLDS SEALED', 'RAMP UP AND LOCKED', 'LOAD SECURED'] } },
  tie_bomber: { lines: { 5: ['BAY PRESSURE GOOD', 'RACKS LOADED', 'DOORS LOCKED', 'RELEASE BY PILOT ONLY'] } },
  tie_defender: { lines: { 9: ['HYPERDRIVE READY', 'JUMP COURSE LOADED', 'SHIELDS MUST BE UP BEFORE A JUMP', 'TRACTOR BEAM CHARGED'] } },
  tie_advanced: { lines: { 6: ['HYPERDRIVE READY', 'JUMP COURSE LOADED', 'RANGE CHECKED'], 13: ['ALL FLIGHTS IN FORMATION', 'ESCORT ON STATION', 'FLEET LINK SECURE', 'AWAITING ORDERS'] } },
  tie_phantom: { lines: { 8: ['HOLD TRANSMISSIONS WHILE CLOAKED', 'FIRING DROPS THE CLOAK', 'FLEET LINK SECURE'] } },
  tie_v38: { lines: { 8: ['HOLD TRANSMISSIONS WHILE CLOAKED', 'FIRING DROPS THE CLOAK', 'TEST FLIGHT RECORDER ON'] } },
  scimitar: {
    words: { 'SOLAR FEED L': 'POWER FEED L', 'SOLAR FEED R': 'POWER FEED R' },
    lines: { 5: ['BAY PRESSURE GOOD', 'BOMBS LOADED', 'DOORS LOCKED', 'FRONT MODULE EJECTS WITH CREW'] }
  },
  slave1: { lines: { 4: ['TRACER SIGNAL STRONG', 'QUARRY AHEAD', 'RANGE CLOSING'] } },
  zann_houndstooth: { lines: { TRAIL: ['TRAIL IS FRESH', 'QUARRY AHEAD', 'CAGES READY'] } },
  zann_ig2000: {
    lines: {
      3: ['DROID BRAIN IN COMMAND', 'ALL SYSTEMS LINKED'],
      8: ['REACTOR STABLE', 'ENGINES IN BALANCE', 'SHIELDS LINKED', 'NO CREW ABOARD'],
      6: ['LAUNCHERS LOADED', 'TRACTOR BEAMS READY'],
      MASS: ['TOTAL MASS STEADY', 'FUEL MASS FALLING', 'ORDNANCE COUNTED', 'PRISONER CELLS EMPTY', 'BALANCE HELD'],
      COOLANT: ['PRESSURE GOOD', 'LASERS COOL', 'ION CANNONS COOL', 'BRAIN COOL'],
      CONTRACT: ['CONTRACT ACCEPTED', 'TARGET KNOWN', 'PAYMENT ON PROOF', 'NO TIME LIMIT', 'WITNESSES NOT COVERED'],
      SURVEY: ['SENSOR SWEEP DONE', 'TARGETS SORTED BY RANGE', 'ESCAPE COURSE SET', 'NEXT SWEEP READY']
    }
  },
  zann_skipray: { lines: { 'TARGET MASS': ['LARGE HULL AHEAD', 'USE ION CANNONS FIRST', 'TURRET TRACKING'] } },
  gen_republic: { lines: { 'FLIGHT DROID': [...DROID, 'TAIL GUNNER READY', 'REPUBLIC FLEET LINK OPEN'] } },
  torrent: { words: { 'FLIGHT DROID': 'FLIGHT COMPUTER' }, lines: { 'FLIGHT DROID': [...COMPUTER, 'WING FINS OPEN', 'REPUBLIC FLEET LINK OPEN'] } },
  ntb: { words: BOMBER, lines: BOMBER_SAYS },
  ntb_wedge: { words: BOMBER, lines: BOMBER_SAYS },
  actis: { lines: { 'FLIGHT DROID': [...DROID, 'HYPERSPACE RING RELEASED', 'JEDI COUNCIL LINK OPEN'] } },
  gen_separatist: { lines: { STORES: ['ENGINES IN BALANCE', 'GUN PODS OPEN', 'BOTH GUNS CHARGED', 'SHIELDS LINKED', 'BACKUP HYPERDRIVE READY', 'DROID WING ON STATION'], 9: ['TARGET TRACKED'] } },
  ginivex: { lines: { STORES: ['SOLAR SAIL OPEN', 'SAIL FEEDS THE SHIELDS', 'GUNS AT THE SAIL TIPS CHARGED', 'HYPERDRIVE READY', 'ESCORTS ON STATION'], 9: ['TARGET TRACKED'] } },
  porax: { lines: { STORES: ['TWO REACTORS RUNNING', 'SHIELD WEB HOLDING', 'BEAM CHAMBERS CHARGED', 'BOTH GUNS LINKED', 'WING ON STATION'], 9: ['TARGET TRACKED'] } },
  hex_bomber: { lines: { STORES: ['BOMBS RACKED AND SAFE', 'BAY PRESSURE GOOD', 'ENGINES IN BALANCE', 'ESCORT ON STATION', 'RELEASE BY PILOT ONLY'], 9: ['TARGET TRACKED'] } },
  gen_droid: { lines: { 4: ['DROID BRAIN IN COMMAND', 'CONTROL SIGNAL RECEIVED'], 11: ['TARGET TRACKED'], CELL: ['FUEL CELL HOT', 'POWER GOOD', 'LEGS LOCKED FOR FLIGHT', 'RETURN TO CARRIER WHEN LOW'] } },
  umbaran: { lines: { 3: ['MISSILE PODS LOADED'], 4: ['FIELD HOLDS THE CABIN', 'TOUCH THE LIGHT TO STEER', 'PLASMA CANNONS CHARGED', 'NO HYPERDRIVE', 'RETURN TO THE HANGAR TO REARM'], 5: ['DEFENCE NET LINKED', 'SILENT FLIGHT', 'TARGETS SORTED BY RANGE', 'WING ON STATION'] } },
  gen_royal: { lines: { ASTROMECH: ['ASTROMECH LINKED', 'AUTOPILOT READY', 'BOTH ENGINES SMOOTH', 'HYPERDRIVE READY', 'COURSE TO THEED SET'] } },
  gen_chiss: { lines: { 6: ['ALL CRYSTALS CHARGED', 'FLOW STEADY'], 13: ['TARGET TRACKED', 'GUNS IN STEP'], CELLS: ['CELL ONE FULL', 'CELL TWO FULL', 'CELL THREE FULL', 'FOUR GUNS LINKED', 'ENGINES DRAW LESS THAN HALF', 'SHIELDS LINKED', 'ASCENDANCY LINK SECURE'] } },
  janah: { lines: { 6: ['BOMBS CHARGING', 'FLOW STEADY'], 13: ['TARGET TRACKED', 'BAY READY'], CELLS: ['CELL ONE FULL', 'CELL TWO FULL', 'CELL THREE FEEDS THE BOMBS', 'BOMBS RACKED AND SAFE', 'SHIELDS LINKED', 'ESCORT ON STATION'] } },
  gen_veteran: { lines: { NAV: ['COURSE SET', 'HULL HOLDS PRESSURE', 'BATTERY GOOD', 'LAUNCHERS LOADED', 'HOME BASE BEHIND YOU'] } },
  morning_star: { lines: { NAV: ['COURSE SET', 'FOUR ENGINES RUNNING', 'BATTERY GOOD', 'GUNS LINKED', 'HOME BASE BEHIND YOU'] } },
  gen_gunboat: { lines: { 7: ['CUSTOMS PATROL', 'STOP AND SCAN ALL SHIPS', 'DISABLE BEFORE BOARDING', 'REPORT TO CARRIER'] } },
  missile_boat: { lines: { 7: ['STRIKE AT LONG RANGE', 'SAVE HEAVY WARHEADS FOR LARGE SHIPS', 'REPORT TO CARRIER'] } },
  gen_corporate: {
    lines: {
      'HOURS FLOWN': ['2140 HOURS', 'NEXT SERVICE AT 2200'],
      'FUEL USED': ['ONE THIRD USED', 'RETURN AT HALF'],
      'SHOTS FIRED': ['COUNT KEPT BY DEPOT', 'REPORT EVERY SHOT'],
      ROUTE: ['TRADE LANE PATROL', 'CHECK ALL SHIP PERMITS', 'KEEP LANE CLEAR', 'RETURN TO DEPOT'],
      12: ['TARGET TRACKED']
    }
  },
  t_wing: {
    words: { DISPATCH: 'SQUADRON', 'DEPOT 12': 'HANGAR 3' },
    lines: { 3: ['860 HOURS', 'ENGINES RENEWED AT 800'], 'FUEL USED': ['ONE THIRD USED', 'RETURN AT HALF'], 'SHOTS FIRED': ['BOTH GUNS EVEN', 'RELOAD AT BASE'], 12: ['TARGET TRACKED'] }
  },
  h_wing: {
    words: { DISPATCH: 'SQUADRON', 'DEPOT 12': 'HANGAR 5' },
    lines: { 3: ['1320 HOURS', 'HULL CHECKED AT 1300'], 'FUEL USED': ['ONE THIRD USED', 'RETURN AT HALF'], 'SHOTS FIRED': ['BOTH GUNS EVEN', 'RELOAD AT BASE'], ROUTE: ['LONG RANGE STRIKE', 'TORPEDO RUN AHEAD', 'STAY WITH THE WING', 'RETURN TO BASE'] }
  },
  cutlass: {
    words: { DISPATCH: 'SQUADRON', 'DEPOT 12': 'HANGAR 8' },
    lines: { 'FUEL USED': ['ONE THIRD USED', 'RETURN AT HALF'], 'SHOTS FIRED': ['BOTH GUNS EVEN', 'RELOAD AT BASE'], ROUTE: ['PATROL SECTOR SET', 'ESCORT THE CONVOY', 'HAIL UNKNOWN SHIPS', 'RETURN TO BASE'] }
  },
  k_wing: {
    words: { DISPATCH: 'SQUADRON', 'DEPOT 12': 'HANGAR 2' },
    lines: { 'FUEL USED': ['ONE THIRD USED', 'RETURN AT HALF'], 'SHOTS FIRED': ['TURRETS LOADED', 'RELOAD AT BASE'], ROUTE: ['BOMB RUN AHEAD', 'STAY WITH THE ESCORT', 'NO HYPERDRIVE', 'RETURN TO CARRIER'] }
  },
  pursuer: {
    words: { DISPATCH: 'COMMAND', 'DEPOT 12': 'PATROL DOCK' },
    lines: { 'FUEL USED': ['ONE THIRD USED', 'RETURN AT HALF'], 'SHOTS FIRED': ['BLASTERS EVEN', 'ION TURRET CHARGED'], ROUTE: ['PATROL ROUTE SET', 'HAIL BEFORE BOARDING', 'HOLD PRISONERS AFT', 'RETURN TO DOCK'], WARRANT: ['WARRANT VALID'] }
  },
  rebel_ewing: { lines: { ASTROMECH: ['ASTROMECH LINKED', 'THREE GUNS IN STEP', 'HYPERDRIVE READY', 'NO FAULTS FOUND'] } },
  a9: { lines: { ORDERS: ['INTERCEPT AND RETURN', 'STAY NEAR YOUR CARRIER', 'NO HYPERDRIVE', 'STRIKE FIRST AND FAST'] } },
  halo_sabre: { words: { ION: 'EMP' }, lines: { SYSTEMS: ['REACTOR 98%', 'ALL MODULES GO'], 'CREW 2': ['STATION POWERED', 'WSO DISPLAY LINKED', 'SEAT HARNESS UNLOCKED'] } },
  halo_longsword: { words: { ION: 'EMP' }, lines: { 'GUN SIGHT': ['110MM ROTARY LINKED', 'BORESIGHT CHECKED'] } },
  halo_broadsword: {}
};

// What a Kit is told of how the cabin `id` is written.
export const printOf = id => ({
  script: Object.keys(OTHERS).find(s => OTHERS[s].includes(id)) ?? 'aurebesh',
  words: WORDS[id]?.words || {},
  lines: WORDS[id]?.lines || {}
});
