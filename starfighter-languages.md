# Starfighter modes: what is written in the cockpits

Which people use which letters, how every sign looks, and every word in every cockpit. For whoever adds a cockpit or a mod.
How to write for the player on screen is in `starfighter-hud.md`, names are in `starfighter-names.md`, and how to build a
cockpit is in `starfighter-mods.md`, section 12.

The alphabet and the lists are made from the code by `node tools/sf-languages.mjs`. Don't edit this file: change the code or
the text in that tool, and run it.

## The rule in short

- **Everything printed in a cockpit is real English about that craft**, one sign for one letter. Whoever can read the
  signs gets a sentence that makes sense.
- **What a pilot needs in a fight is in our letters**, in every craft: the lamps `LOCK`, `MISSILE`, `HEAT`, `GUNS OUT`,
  `SHIELD`, `LOW`, `HULL`, `FIRE`, `POWER`, `ION`, the bars and the ammunition, the three screens and the targeting computer.
- **Everything else is in the letters of the people who built the craft**: labels of switches and dials, plates, cards,
  readouts.

## Who writes how

| People | Letters | Why |
| --- | --- | --- |
| Rebel Alliance, Empire, Republic, Separatists, Corporate Sector, most others | Aurebesh | Galactic Basic is the language everyone speaks, which we hear as English. Aurebesh is its alphabet |
| Naboo | Aurebesh | An N-1's screen in *The Phantom Menace* has a form of Aurebesh. Naboo's own Futhork is for art and buildings |
| Chiss | Aurebesh | The novels name a Chiss script, Cheunh, but no sign of it was ever shown. We don't invent one |
| Umbarans | Aurebesh | Their round signs are seen, but no chart says which is which letter |
| Mandalorians | Mandalorian | They have letters of their own; a Fang Fighter's screens use them. Craft: Slave I, Fang Fighter, Gauntlet, Cabur, Davaab fighter, Bes'uliik |
| Slave I | Mandalorian | The letters were first drawn for this very cockpit, in *Attack of the Clones* |
| Hutts | Outer Rim Basic | The letters on Hutt and Tatooine signs, often just called Huttese. Craft: Dunelizard, M3-A Scyk, M12-L Kimogila |
| UNSC (Halo) | English | They are humans from Earth |
| Covenant, Yuuzhan Vong, Zonama Sekot | none | Nobody has a chart of their letters, so nothing is written in their cabins, and no pattern in them may look like writing |

## The signs

![Every sign of the three scripts, with the letter it stands for](starfighter-languages.svg)

- **They are our own drawings.** Each sign is a few strokes in `sfletters.js`; no font or picture is used, and none may be
  added. We learned the shapes from the charts under Sources. Each sign of Aurebesh and Outer Rim Basic was held against
  two charts. For Mandalorian we have one, and one filmed screen (CONTROL OVERRIDE).
- **Double letters** (CH, AE, EO, KH, NG, OO, SH, TH) exist in Aurebesh for two letters at once. We don't use them: the
  writing in the films and series spells them out, and so do we.
- **Numbers**: Aurebesh as first published had none. Films and series use either ordinary numbers or the ones made of dots
  and bars. We use the dots and bars.
- **Marks**: Aurebesh has `.` `,` `?` `!` `:` `;` `-` `'` `/` `(` `)`. The others have only `.` `-`. No script has `%`: write
  it another way.
- Mandalorian has two forms. The newer one, in *The Mandalorian*, has other signs for C, D, E and V. We use the older one,
  which is Slave I's and *The Clone Wars*'.

## Writing something new

1. **A label** goes in the cabin's own list, in English capitals. The Kit writes it in the right letters by itself.
2. **A readout** has a label or a number in that list. What it says goes in `WORDS` in `sfcabinwords.js`, under the cabin's
   ID: two to five lines, each a short sentence. The readout makes them as large as they all fit.
3. **A new cabin** writes Aurebesh. If its people don't, put its ID in `OTHERS` in the same file.
4. **A panel shared by several craft** can say something else in one of them: `words` in `WORDS`.
5. **A lamp for the fight** has its name in `TOLD` in `sfcockpitkit.js`, and is then in our letters everywhere.
6. Run `node tools/sf-languages.mjs`, then `node tools/test-sf-letters.mjs`. The test fails if a word has no sign, is too
   small or too wide, runs into another, or is dropped from a readout.

**What to write**

- One to four words, about this craft or this system. Check what the craft has: no hyperdrive light in a craft without one,
  no astromech in an A-wing, no solar panels on a Scimitar.
- No jokes, no names of real people, nothing from our own world in a Star Wars cockpit.
- A warning says what to do: `KEEP HATCH CLEAR`, not `WARNING`.
- American spelling.

**Sizes**

- Signs are up to half as large again as our letters would be, since they are read by their corners.
- At 3440x1440 a sign in reach is 11 pixels high or more. The least the test allows anywhere is 8.
- A line may be about as long as its English was. If it is longer, find a shorter word: `SENT`, not `ORDER SENT`.

## Short words

| Written | Means |
| --- | --- |
| ADV | Advanced (warheads) |
| AFT | The rear |
| ALT | Alternate fire is ready |
| APU | Auxiliary power unit |
| AUX | Auxiliary |
| BATT | Battery |
| BRK | Brake |
| BUS | Main power line |
| CGE | Prisoner cages |
| CH | Channel |
| COM | Comms |
| COMM | Comms |
| COMP | Computer |
| D1 | Drives, by number |
| DN | Down |
| DOR | Doors |
| DR | Bay doors |
| DRD | The astromech droid |
| DRV | Drive: how hard the engines run |
| E1 | Engines, by number |
| EJC | Ejection seat |
| EMP | Hit by an electromagnetic pulse: the engines are weak |
| ENG | Engine |
| FLT | Flight |
| FWD | Forward |
| FZ | Bomb fuzes |
| G1 | Guns, by number |
| GEN | Generator |
| GRV | Gravity on board |
| HT | Heater |
| HTR | Heater |
| HYD | Hydraulics |
| HYP | Hyperdrive |
| I1 | Ion cannons, by number |
| IFF | Identification, friend or foe |
| IGN | Ignition |
| INT | Intercom |
| ION | Ion cannons; on a lamp: hit by an ion shot, the craft is slow |
| JETT | Jettison |
| KAJIDIC | A Hutt crime family: its open channel |
| L | Left |
| L1 | Lasers, by number (L2, L3 ...) |
| LT | Lights |
| LTS | Lights |
| LVL | The level drive, which keeps the cockpit upright |
| MAG | Magnetic seal |
| MSL | Missiles |
| NAV | Navigation |
| O2 | Oxygen |
| PUP | The Nashtah Pup, the Hound's Tooth's escape craft |
| PWR | Power |
| QL | Quad guns, lower |
| QU | Quad guns, upper |
| R | Right |
| R1 | Bomb racks, by number |
| RCS | Reaction control system: the small jets that turn a craft |
| REC | Recorder |
| RMP | Ramp |
| S-F | S-foils |
| S1 | Sublight engines, by number |
| SHD | Shield |
| SHLD | Shield |
| SPD | Speed |
| SQD | Squadron |
| STBD | Starboard, right |
| TB1 | Torpedo tube 1 |
| TB2 | Torpedo tube 2 |
| TGT | Targeting computer |
| THR | Throttle |
| TORP | Torpedoes |
| TRK | Target tracking |
| TRN | Turning of the wings between landing and flight |
| TRP | Torpedoes |
| TUR | Turret |
| TX | Transmit |
| UNSC | United Nations Space Command |
| VNS | Thrust vanes |
| VOL | Volume |
| W1 | Wings, by number |
| WSO | Weapon systems officer |
| XFEED | Cross feed: fuel from one side to the other |

## Every word, craft by craft

`ORDNANCE` on a rack or a covered switch is written here as the cabin's plan has it. On the craft it reads `MISSILES` or
`TORPEDOES`, whichever that craft carries, because several craft share a cabin. Never write `ROCKETS` or `WARHEADS` there.

Places are as the pilot sees them. The words on the three screens and the targeting computer are not listed: they are the
same in every craft, and in our letters.

### T-65B X-wing

`rebel_xwing`, Aurebesh

| Where | In Aurebesh | In our letters |
| --- | --- | --- |
| ahead, left | DEFLECTOR, FORE - AFT | SHIELD, POWER, LOW, ION |
| ahead, middle | PWR, NAV, IFF, COMM, ENG 1, ENG 2, ENG 3, ENG 4, LASER, S-FOIL, TORP, SHLD | LOCK, MISSILE, HEAT |
| ahead, right | LASERS, FIRE LINK | PROTON TORPEDOES, GUNS OUT, OPEN |
| left side console | FUSES 1-24, THROTTLE, FULL, IDLE, ENGINE, COMMS, CHANNEL, VOL, FLIGHT PLAN, CIRCUIT BREAKERS, L1, L2, E1, E2, SHD, NAV, COM, DRD, AIR, L3, L4, E3, E4, TGT, IFF, LTS, S-F, EJC, PULL TO CUT, CHARTS, SURVIVAL KIT, numbers 1 to 9 |  |
| right side | S-F |  |
| right side console | DROID RELAY, S-FOILS, ASTROMECH, LIFE SUPPORT, MASK, TORPEDO SAFETIES, TUBE A, TUBE B, JETTISON, CABIN AIR | SHUT |
| overhead, middle | CANOPY RELEASE |  |

Readouts:

- ASTROMECH: Droid ok. Course set. Foils ok.

### Y-wing

`rebel_ywing`, Aurebesh

| Where | In Aurebesh | In our letters |
| --- | --- | --- |
| ahead, left | ENGINE HEAT, FORE - AFT, BOMB RUN, WING | SHIELD, POWER, LOW, ION |
| ahead, middle | PWR, NAV, COMM, IFF, ENG L, ENG R, VANES, ION, BOMBS, LTS, HTR, BTL-S3, L, R, TRIM | LOCK, MISSILE |
| ahead, right | BOMB SIGHT, FUZE | HEAT, PROTON TORPEDOES, GUNS OUT |
| left side console | THROTTLE, MAX, IDLE, COMMS, CHANNEL, INT, SQD, FLT, BREAKERS - PULL TO CUT, L1, L2, ION, VNS, GEN, SHD, NAV, COM, DRD, AIR, LTS, TGT, TB1, TB2, GENERATOR, COOLANT |  |
| right side console | BOMB BAY, ARM, DROP, JETT, LIFE SUPPORT, MASK, CABIN AIR, O2, WARM, FAN, TURRET DRIVE, AUX, HYD, BRK, DROID RELAY |  |
| overhead, middle | FIXED, TRACK, STOW, EJECT | ION TURRET |
| behind, left | TURRET GUNNER, INTERCOM, CALL | FIRE |
| behind, right | COOLANT, DUMP |  |

Readouts:

- ASTROMECH: Droid linked. Engines warm. Turret ready.

### TIE Fighter

`tie_standard`, Aurebesh

| Where | In Aurebesh | In our letters |
| --- | --- | --- |
| ahead, left | ALARMS, SOLAR FEED L | LOW, FIRE, POWER, ION HIT |
| ahead, middle | ION L, ION R, SOLAR, LASER, TRACK, COMMS, UNIT 12, TIE/LN | LOCK, MISSILE, HEAT |
| ahead, right | SOLAR FEED R | ORDNANCE, GUNS OUT |
| left side | PYLON L, LIVE - KEEP SHUT |  |
| left side console | THRUST, ION DRIVE, L1, L2, D1, D2, TRK, COM, LTS, HTR |  |
| right side | PYLON R, LIVE - KEEP SHUT |  |
| right side console | COMMS, SUIT AIR, SUIT POWER, ORDERS |  |
| overhead, middle | CABIN, HATCH SEAL, BEACON |  |

### F-41 Broadsword

`halo_broadsword`, our own letters

| Where | In our letters |
| --- | --- |
| ahead, left | COMMS, SQD CH 07 |
| ahead, middle | SENSORS, TARGET, SHIP, BATT, APU, FUEL L, FUEL R, REACT, SHLD, AVION, DATA, MASTER ARM, JETTISON, M1075 35MM, TWIN FEED, REACTOR, PWR, HULL, GUN, MISSION DATA |
| ahead, right | ORDNANCE, BAY, HULL |
| left side | EJECT, CANOPY FIRST |
| left side console | AVIONICS BAY, STOWAGE, THRUST, MAX, IDLE, ENGINES, NOZZLE, SHIELD EMITTERS, FWD, AFT, L, R, LIGHTS, FORM, NAV, CABIN, ENGINE, SHIELD, GUNS, COMMS, O2, HEAT |
| right side | UNSC, F-41 BROADSWORD, MISRIAH ARMORY |
| right side console | AVIONICS BAY, STOWAGE, NAV COMP, CHAFF, FLARE, LIFE SUPPORT, SUIT LINK |
| overhead, left | MISSILE, GUNS HOT |
| overhead, right | LOCK, SHIELD LOW |
| behind, left | FIRE |
| behind, right | O2 |

### B-wing

`rebel_bwing`, Aurebesh

| Where | In Aurebesh | In our letters |
| --- | --- | --- |
| ahead, left | DEFLECTORS, FORE - AFT, REACTOR, WING, CRUISE | SHIELD, LOW, POWER, ION HIT |
| ahead, middle | PWR, NAV, COMM, IFF, LASER, LEVEL, HTR, LTS | ALT, TORP, LOCK, MISSILE, HEAT |
| ahead, right | FIRE LINK | PROTON TORPEDOES, GUNS OUT |
| left side | BREAKERS, L1, L2, ION, TRP, SHD, NAV, COM, LVL, AIR, LTS, TGT, S-F, EJC, GEN, CABIN AIR |  |
| left side console | THROTTLE, FULL, IDLE, ENGINES, COMMS, CHANNEL, FLIGHT PLAN, POWER BUS, LEVEL DRIVE |  |
| right side | SLIP RING |  |
| right side console | S-FOILS, OPEN, SHUT, LIFE SUPPORT, MASK, O2, FAN, FUSES, COOLANT | OPEN, SHUT |
| overhead, middle | AUTO, LOCK, POD RELEASE, 1, 2 | LEVEL DRIVE |
| behind, left | AIR |  |
| behind, right | SLIP RING |  |

Readouts:

- WEAPONS HEAT: Lasers cool. Ion cannons cool. Cockpit level.

### RZ-1 A-wing

`rebel_awing`, Aurebesh

| Where | In Aurebesh | In our letters |
| --- | --- | --- |
| ahead, left | ENGINE PRESSURE | SHIELD, LOW, POWER, ION |
| ahead, middle | PWR, PUMP, IGN, JAM, MISSILE, NAV, COMM, LTS | BOOST, LOCK, MISSILE, HEAT |
| ahead, right | SWIVEL | CONCUSSION MISSILES, GUNS OUT |
| left side console | THROTTLE, MAX, IDLE, COMMS, CH, SQUADRON |  |
| right side console | SENSOR JAMMER, ON, BURST, O2, HTR, FAN, BREAKERS, G1, G2, E1, E2, JAM, SHD, NAV, COM, TGT, AIR, LTS, MSL |  |
| overhead, middle | RZ-1 214 |  |

### V-wing

`rebel_vwing`, Aurebesh

| Where | In Aurebesh | In our letters |
| --- | --- | --- |
| ahead, left | SYSTEMS 1 - 12, UNIT 40117, SWIVEL ENGINES | SHIELD, LOW, POWER, ION |
| ahead, middle | MASTER, numbers 1 to 8 | WINGS OPEN, LOCK, MISSILE, HEAT |
| ahead, right | WEAPONS | ORDNANCE, GUNS OUT |
| left side | numbers 31 to 35 |  |
| left side console | THROTTLE, GEAR, COMMS, CHANNEL, SQUADRON, WING, ORDERS, PANEL 14, PANEL 15, 0, 4 |  |
| right side | numbers 32 to 36 |  |
| right side console | WING PLATES, OPEN, SHUT, SUIT SUPPLY, SUIT, SEAL, FIELD KIT, PANEL 16, PANEL 17 | OPEN, SHUT |
| overhead, middle | VISOR, DOME, ALPHA-3, BLOW |  |
| behind, middle | EJECT |  |

Readouts:

- FLIGHT DROID: Droid linked. Course held.

### Z-95 Headhunter

`rebel_z95`, Aurebesh

| Where | In Aurebesh | In our letters |
| --- | --- | --- |
| ahead, left | ENGINES | SHIELD, LOW, POWER, ION |
| ahead, middle | BATT, MAG, PUMP, IGN, NAV, COM, LTS, ARM | MISSILE, LOCK, HEAT, GUNS OUT |
| ahead, right |  | ORDNANCE |
| left side console | THROTTLE, OPEN, SHUT, COMMS, CHANNEL, TALK, SCAN, SQUADRON, FUSES, PUMPS, WIRING, A, B, INCOM |  |
| right side console | LIFE SUPPORT, MASTER ARM, JETTISON, MASK, HEATER, O2, HTR, FAN, TRAINER 6, INSTRUCTOR, BATTERY, TOOLS |  |
| overhead, middle | JUMP ROUTES, NEAR SYSTEMS |  |

### Millennium Falcon

`rebel_falcon`, Aurebesh

| Where | In Aurebesh | In our letters |
| --- | --- | --- |
| ahead, left | DEFLECTORS, ANGLE | LOCK, SHIELD, LOW, POWER, ION |
| ahead, middle | PWR, NAV, COMM, IFF, QUADS, ARM, SHLD, HTR, LTS, RAMP | MISSILE, HEAT |
| ahead, right | QUAD GUNS, SUBLIGHT ENGINES, ENGAGE, BYPASS, VENT, INTERCOM, TOP, BELLY, HOLD | ORDNANCE, GUNS OUT, FIRE, HULL |
| left side console | HEATER, FUSES, COMMS, CHANNEL, HOLD, GUNS, SQUADRON, BREAKERS, QU, QL, S1, S2, S3, HYP, SHD, NAV, COM, AIR, GRV, LTS, RMP, TUR, LIFE SUPPORT |  |
| right side console | NAV COMPUTER, KEEP PANEL SHUT, SUBLIGHT, FULL, STOP, JUMP, NAVIGATION, CHARTS, REAR, PILOT, CABIN AIR |  |
| overhead, right | FIRE, L, R |  |
| behind, left | REACTOR, numbers 1 to 8 |  |
| behind, right | numbers 1 to 8 |  |

Readouts:

- HYPERDRIVE: Hyperdrive ready. Backup drive ready. Course not set.
- CARGO: Holds sealed. Ramp up and locked. Load secured.

### TIE Interceptor

`tie_interceptor`, Aurebesh

| Where | In Aurebesh | In our letters |
| --- | --- | --- |
| ahead, left | SOLAR FEED L | HULL, FIRE, ION, PWR |
| ahead, middle | DRIVE L, DRIVE R, SOLAR, TRACK, UPPER, LOWER, LINK | LOCK, MISSILE, HEAT, OVERLOAD |
| ahead, right | SOLAR FEED R | ORDNANCE, GUNS OUT |
| left side | PYLON L, LIVE - KEEP SHUT |  |
| left side console | DRIVES, FULL, IDLE, L1, L2, L3, L4, D1, D2, TRK, COM, LTS |  |
| right side | PYLON R, LIVE - KEEP SHUT |  |
| right side console | COMMS, ORDERS, WING, SUIT |  |
| overhead, middle | CABIN, HATCH SEAL, BEACON |  |

### TIE Bomber

`tie_bomber`, Aurebesh

| Where | In Aurebesh | In our letters |
| --- | --- | --- |
| ahead, left | RACK, SOLAR FEED L | PWR, ION |
| ahead, middle | BAY 1, BAY 2, WARM, LEVEL, TRACK, LAMP, ALL | LOCK, MISSILE, HEAT, BAY OPEN, BAY SHUT |
| ahead, right | FUZE, SOLAR FEED R | HULL, DRV, GUN, FIRE |
| left side console | DRIVE, FULL, IDLE, R1, R2, R3, R4, R5, R6, FZ, DR, LT, HT, TARGETS | SPD |
| right side | PYLON R, LIVE - KEEP SHUT |  |
| right side console | BAY DOORS, POD, COMMS, FLIGHT |  |
| overhead, left | ORDNANCE POD | SEALED |
| overhead, middle | CABIN, HATCH SEAL, BEACON |  |

Readouts:

- one without a label: Bay pressure good. Racks loaded. Doors locked. Release by pilot only.

### TIE Defender

`tie_defender`, Aurebesh

| Where | In Aurebesh | In our letters |
| --- | --- | --- |
| ahead, left | COMM CODE, VOLUME, RADIO, GUARD, RELAY, TEST, SOLAR FEED L | HULL, FIRE, ION, PWR |
| ahead, middle | LASER, ION, LINK, WING 1, WING 2, WING 3, TRACTOR | LOCK, MISSILE, HEAT, SHIELD LOW, OVERDRIVE |
| ahead, right | SOLAR FEED R | ORDNANCE, GUNS OUT |
| left side console | PYLON L, LIVE - KEEP SHUT, DRIVE, FULL, IDLE, SHIELDS | FORE, AFT |
| right side console | PYLON R, LIVE - KEEP SHUT, HYPERDRIVE, JUMP, ABORT, RANGE, TRACTOR BEAM, COMMS, WING |  |
| overhead, middle | CABIN, HATCH SEAL, BEACON |  |

Readouts:

- one without a label: Hyperdrive ready. Jump course loaded. Shields must be up before a jump. Tractor beam charged.

### TIE Advanced

`tie_advanced`, Aurebesh

| Where | In Aurebesh | In our letters |
| --- | --- | --- |
| ahead, left | SUIT, MASK, WARM, PURGE | HULL, FIRE, ION, POWER |
| ahead, middle | GUNS, LINK, HAIL | LOCK, MISSILE, HEAT, SEAL, SHIELD LOW, OVERDRIVE |
| ahead, right | ENGINES, TRIM | ORDNANCE, GUNS OUT |
| left side console | SQUADRON, SENT | SPD |
| right side console | HYPERDRIVE, JUMP, RANGE, SUIT |  |
| overhead, middle | CABIN, HATCH SEAL, BEACON |  |
| overhead, right | ALL FLIGHTS, A, B, C, D |  |

Readouts:

- one without a label: Hyperdrive ready. Jump course loaded. Range checked.
- one without a label: All flights in formation. Escort on station. Fleet link secure. Awaiting orders.

### TIE Phantom

`tie_phantom`, Aurebesh

| Where | In Aurebesh | In our letters |
| --- | --- | --- |
| ahead, left | CABIN AIR, AIR FLOW, WARM, FAN, DUMP | HULL, FIRE, ION, PWR |
| ahead, middle | SILENT, COOL, TRACK, LAMPS | LOCK, MISSILE, HEAT, SHIELD LOW, OVERDRIVE |
| ahead, right |  | ORDNANCE, GUNS OUT |
| left side console | DRIVE, FULL, IDLE, CLOAK, FIELD, TUNE |  |
| right side console | COMMS, ORDERS, RECEIVE |  |
| overhead, middle | COILS | CHARGE |

Readouts:

- one without a label: Hold transmissions while cloaked. Firing drops the cloak. Fleet link secure.

### Slave I

`slave1`, Mandalorian

| Where | In Mandalorian | In our letters |
| --- | --- | --- |
| ahead, left | ORDNANCE, SEISMIC, JAMMER, BAND, ON |  |
| ahead, middle | ENG 1, ENG 2, TURN, CHARGE, BLASTERS, BEAM, LINK, CAGE | LOCK, MISSILE, HEAT, GUNS OUT |
| ahead, right | TRACER | SHD, HULL, ENG, SHIELD, FIRE, ION |
| left side console | ENGINES, FULL, IDLE, COMMS, CH, BOUNTY NET, BREAKERS, E1, E2, G1, G2, SHD, TRN, JAM, CGE, LTS, AIR, NAV, COM |  |
| right side console | WARRANTS, HOLD, O2, HTR, PUMP, SUIT | HELD |
| overhead, middle | BRAKE, LAMP, BEACON | UPRIGHT, FLAT |

Readouts:

- one without a label: Tracer signal strong. Quarry ahead. Range closing.

### StarViper

`zann_starviper`, Aurebesh

| Where | In Aurebesh | In our letters |
| --- | --- | --- |
| ahead, left | TRIM, UPPER, LOWER, NOSE | SHIELD, LOW, POWER, ION |
| ahead, middle | NEAR, FAR, LINK, ARM, LAMPS, TUNE, IFF, ESCORT | BOOST, LOCK, MISSILE, HEAT, GUNS OUT |
| ahead, right | TARGETS | ORDNANCE, FIRE, HULL |
| left side console | THROTTLE, FULL, IDLE, COMMS, CH, ESCORT, BREAKERS, W1, W2, W3, W4, GUN, SHD, NAV, AIR, LTS, COM |  |
| right side console | WINGS, ATTACK, CRUISE, CABIN, AIR, HEAT, FILTER, SCUTTLE, SEAL | OPEN, SHUT |
| overhead, middle | ROOF, DOME, EJECT |  |
| behind, middle |  | WING 1, WING 2, WING 3, WING 4 |

### Hound's Tooth

`zann_houndstooth`, Aurebesh

| Where | In Aurebesh | In our letters |
| --- | --- | --- |
| ahead, left | SCENT LOCK, RANGE, HUNT | SHIELD, LOW, POWER, ION |
| ahead, middle | ENG 1, ENG 2, ENG 3, ARM, QUAD, TURRET, CAGES | ALT, LOCK, MISSILE |
| ahead, right | BOUNTY | HEAT, ORDNANCE, HULL, FIRE |
| left side console | COMMS, CH, GUILD, PUP, QUARRY |  |
| right side |  | CELL 1, CELL 2 |
| right side console | CAGES 1 - 4, STUN, VENT, OPEN, HOLD, FLOOD, CELL 3, 3 | CELL 4, numbers 1 to 4 |
| behind, left | BREAKERS, E1, E2, E3, QU, TUR, ION, SHD, CGE, LTS, AIR, DOR, COM | HEAT |
| behind, right | HUMID, WARM, DARK, SUIT | HEAT, HOLD |

Readouts:

- TRAIL: Trail is fresh. Quarry ahead. Cages ready.

### Pirate fighter

`zann_pirate`, Aurebesh

| Where | In Aurebesh | In our letters |
| --- | --- | --- |
| ahead, left | TRANSPONDER, NAME, MASKED, TANKS, TRIM, PURGE, HAIL | LOCK, SHIELD, LOW, POWER, ION |
| ahead, middle | PWR, PUMP, IFF, VENT, ORDNANCE, GUNS, LAMPS, HAIL, TRACK | ALT, MISSILE, HEAT |
| ahead, right | PUMPS | GUNS OUT, ORDNANCE, FIRE, HULL |
| left side console | THROTTLE, GO, STOP, COMMS, CH, CREW, FUSES |  |
| right side console | BOARDING, CLAMP, CUT, TOW, SUIT, O2, FAN, MARK |  |
| behind, middle | LAMP, VENT, BEACON, BLOW, KEEP HATCH CLEAR |  |

### IG-2000

`zann_ig2000`, Aurebesh

| Where | In Aurebesh | In our letters |
| --- | --- | --- |
| ahead, left |  | SHIELD LOW, ION |
| ahead, middle | LINK | ARMED, LOCK, MISSILE, HEAT |
| ahead, right |  | ORDNANCE, HULL, FIRE |
| behind, left |  | LIVE |
| behind, right |  | LIVE |

Readouts:

- one without a label: Droid brain in command. All systems linked.
- one without a label: Launchers loaded. Tractor beams ready.
- one without a label: Reactor stable. Engines in balance. Shields linked. No crew aboard.
- MASS: Total mass steady. Fuel mass falling. Ordnance counted. Prisoner cells empty. Balance held.
- COOLANT: Pressure good. Lasers cool. Ion cannons cool. Brain cool.
- CONTRACT: Contract accepted. Target known. Payment on proof. No time limit. Return with proof.
- SURVEY: Sensor sweep done. Targets sorted by range. Escape course set. Next sweep ready.

### Skipray Blastboat

`zann_skipray`, Aurebesh

| Where | In Aurebesh | In our letters |
| --- | --- | --- |
| ahead, left | REACTOR, AFT, TURRET, DECK, VANES, UP, LEVEL, DOWN | SHIELD, LOW, POWER, ION |
| ahead, middle | ENG L, ENG R, VANE, LTS, SAFE, ARM | LOCK, MISSILE, HEAT, GUNS OUT, ALT |
| ahead, right | TURRET, ION, SAFE, BURST, GAIN, LINK, UP, DOWN, GEAR | ORDNANCE, FIRE, HULL, ION GUNS, UP, numbers 1 to 3 |
| left side console | HYDRAULICS, FUSES, THROTTLE, FULL, STOP, COMMS, CHANNEL, CREW, WING |  |
| right side console | ION FEED, SHIELDS, TURRET, TRAIN, RAISE, CABIN, SUIT | DOWN, LOCKED |
| overhead, middle | LAMP, BEACON, WIPE, DE-ICE, TURRET | HATCH |
| behind, left | BREAKERS, E1, E2, I1, I2, I3, L1, L2, TUR, SHD, NAV, AIR, LTS, SUITS |  |
| behind, right | TOOLS |  |

Readouts:

- TARGET MASS: Large hull ahead. Ion guns first. Turret tracking.

### ARC-170

`gen_republic`, Aurebesh

| Where | In Aurebesh | In our letters |
| --- | --- | --- |
| ahead, left | COMM CODE, VOLUME, RADIO, GUARD, RELAY, TEST, WING VANES | SHIELD, LOW, POWER, ION, SHUT |
| ahead, middle | MAIN, PUMP, LTS, ARM, NOSE, TAIL, IFF, NAV, REC | ALT, S-FOILS, LOCK, MISSILE, HEAT |
| ahead, right | ORDNANCE, ARM, DROP, SPREAD | PROTON, GUNS OUT, HULL, SHUT, FIRE |
| left side | CANOPY, BLOW, SEALED |  |
| left side console | THRUST, MAX, IDLE, VANES, OPEN, SHUT, CREW, VOL, GUNNER, TAIL, PACK 1, AIR |  |
| right side | FIRE, ENG L, ENG R |  |
| right side console | ORDERS, CALL, SUIT AIR VOICE, O2, HEAT, FAN, TOOLS, AIR |  |
| behind, left | BUS A BUS B, PACK 2, FIRST AID, KIT |  |
| behind, right | RATIONS, GUNNER |  |

Readouts:

- FLIGHT DROID: Astromech linked. Navigation ready. Power balanced. No faults found. Watching your tail. Tail gunner ready. Republic fleet link open.

### Belbullab-22

`gen_separatist`, Aurebesh

| Where | In Aurebesh | In our letters |
| --- | --- | --- |
| ahead, left | CABIN, PANEL LIGHT, FLOOD LIGHT | SHIELD, LOW, ION |
| ahead, middle | PUMP, LAMPS, COMMS, HATCH | MAIN, ALT, FIRE, LOCK, MISSILE, HEAT, GUNS OUT |
| ahead, right | GUNS | HULL, FIRE, POWER |
| left side console | DRIVE, MAX, MIN, FEED |  |
| right side console | CUT, EJECT, PUMP, VENT, TRIM, SUIT AIR, ORDERS |  |
| behind, left | WING, CALL, DROID |  |

Readouts:

- one without a label: Target tracked.
- STORES: Engines in balance. Gun pods open. Both guns charged. Shields linked. Backup hyperdrive ready. Droid wing on station.

### Vulture droid

`gen_droid`, Aurebesh

| Where | In Aurebesh | In our letters |
| --- | --- | --- |
| ahead, left | PANEL LIGHT, FLOOD LIGHT | SHIELD, LOW, ION |
| ahead, middle | GUNS, LINK, LEGS | MAIN, ALT, FIRE, LOCK, MISSILE, HEAT, GUNS OUT |
| ahead, right | LOGIC | HULL, FIRE |
| left side console | FEED, OPEN, SHUT, LEGS, FLY, WALK |  |
| right side console | ORDERS |  |
| behind, middle | HAOR CHALL, HATCH |  |

Readouts:

- one without a label: Droid brain in command. Control signal received.
- one without a label: Target tracked.
- CELL: Fuel cell hot. Power good. Legs locked for flight. Return to carrier when low.

### N-1 starfighter

`gen_royal`, Aurebesh

| Where | In Aurebesh | In our letters |
| --- | --- | --- |
| ahead, left | COMM CODE, VOLUME, RADIO, GUARD, RELAY, TEST | SHIELD, POWER, ION |
| ahead, middle | LAMPS, PUMP, ARM, AIM, BEACON | MAIN, ALT, LOCK, MISSILE, HEAT, GUNS OUT |
| ahead, right | DRIVE, CORE | ORDNANCE, HULL, FIRE |
| left side console | FUEL, SPEED, FAST, SLOW, TRIM, BRAVO, SQUADRON |  |
| right side console | CABIN, CALL, CHART, AIR VOICE, THEED |  |

Readouts:

- ASTROMECH: Astromech linked. Autopilot ready. Both engines smooth. Hyperdrive ready. Course to Theed set.

### Clawcraft

`gen_chiss`, Aurebesh

| Where | In Aurebesh | In our letters |
| --- | --- | --- |
| ahead, left | CABIN AIR, AIR FLOW, WARM, FAN, DUMP, WING | SHIELD, LOW, ION |
| ahead, middle | LAMPS, COMMS, BEACON | MAIN, ALT, FIRE, LOCK, MISSILE, HEAT, GUNS OUT |
| ahead, right | GUNS | HULL, FIRE, POWER |
| left side |  | PWR, DRV, GUN |
| left side console | FEED, LINK, DRIVE, FULL, IDLE, BEACON, TRACK, LAMPS, COMMS | ALT, VENT |
| right side |  | PWR, DRV, GUN |
| right side console | FEED, LINK, ARM, EJECT, CELLS, SUIT AIR, CHART | ALT, VENT, HULL |

Readouts:

- one without a label: All crystals charged. Flow steady.
- one without a label: Target tracked. Guns in step.
- CELLS: Cell one full. Cell two full. Cell three full. Four guns linked. Engines draw less than half. Shields linked. Ascendancy link secure.

### Preybird

`gen_veteran`, Aurebesh

| Where | In Aurebesh | In our letters |
| --- | --- | --- |
| ahead, left | CABIN PRESSURE, SHUT | SHIELD, LOW, POWER, ION |
| ahead, middle | MAIN, PUMP, VENT, LTS, ARM, ION, GUNS, TAIL | ALT, LOCK, MISSILE, HEAT, GUNS OUT |
| ahead, right | ORDNANCE, ARM, SAFE, RANGE | ORDNANCE, HULL, FIRE |
| left side console | THROTTLE, FULL, IDLE, MIX, SQUADRON, CH, TALK, HOLD, CELL, AIR |  |
| right side console | CHART, SUIT VOICE, O2, WARM, FAN, TOOLS, AIR |  |
| overhead, left | EJECT HATCH |  |
| behind, left | PULL TO CUT, PUMP |  |
| behind, right | KIT |  |

Readouts:

- NAV: Course set. Hull holds pressure. Battery good. Launchers loaded. Home base behind you.

### Dunelizard

`gen_hutt`, Outer Rim Basic

| Where | In Outer Rim Basic | In our letters |
| --- | --- | --- |
| ahead, left | BURNERS, STARTER, CROSS, DRAIN, ENGINE | SHIELD, LOW, POWER, ION |
| ahead, middle | GO, PUMP, LTS, ORDNANCE, GUNS, HAIL | ALT, LOCK, MISSILE, HEAT, GUNS OUT |
| ahead, right | ORDNANCE, ARM, DUMP | ORDNANCE, HULL, FIRE |
| left side console | SPEED, FAST, SLOW, FEED, KAJIDIC, CALL |  |
| right side console | GOVERNOR, LIMIT, MASK, AIR, COOL |  |

### Star Wing assault gunboat

`gen_gunboat`, Aurebesh

| Where | In Aurebesh | In our letters |
| --- | --- | --- |
| ahead, left | FUEL, TANKS, PUMP 1, PUMP 2, CROSS, REACTOR | SHIELD, LOW, POWER, ION |
| ahead, middle | MAIN, PUMP, TRIM, LTS, SAFE, ARM, LASER, BEAM | ALT, LOCK, MISSILE, HEAT, GUNS OUT |
| ahead, right | SALVO, LAUNCHERS, PORT, STBD, ALL | LAUNCHERS, HULL, FIRE |
| left side console | THRUST, FULL, STOP, BEAM, FLEET, CH, LINK, CARRIER, CELLS, AIR | LASERS, SHIELD |
| right side console | LOADED, HEAVY, ADV, BOMB, SUIT VOICE, MISSION, TOOLS, AIR |  |
| overhead, middle | BLOW, SEALED | DECK |
| behind, left | BUS 1 BUS 2, CELLS |  |
| behind, middle | MAGAZINE, FLOOD, LOADING | CLOSED |
| behind, right | RATIONS |  |

Readouts:

- one without a label: Customs patrol. Stop and scan all ships. Disable before boarding. Report to carrier.

### IRDA fighter

`gen_corporate`, Aurebesh

| Where | In Aurebesh | In our letters |
| --- | --- | --- |
| ahead, left | CRUISE, CABIN AIR, AIR FLOW, WARM, FAN, DUMP | SHIELD, LOW, POWER, ION |
| ahead, middle | LIGHTS, SEEKER, HAIL | START, ALT, DISTRESS, LOCK, MISSILE, HEAT, GUNS OUT |
| ahead, right |  | ORDNANCE, HULL, FIRE |
| left side console | THRUST, MAX, MIN, CHARGED, DISPATCH, LINE OPEN | BOOST |
| right side console | LICENSE, VALID, ORDNANCE, ARM, DROP, AIR VOICE, AIR, WARM |  |
| overhead, middle | SHADE, RETURN TO DEPOT, LAMP |  |
| behind, left | IN AN EMERGENCY, CANOPY, BEACON |  |
| behind, middle | DEPOT 12, SECURE ALL LOADS |  |
| behind, right | UNIT 4417, SERVICE |  |

Readouts:

- one without a label: Target tracked.
- HOURS FLOWN: 2140 hours. Next service at 2200.
- FUEL USED: One third used. Return at half.
- SHOTS FIRED: Count kept by depot. Report every shot.
- ROUTE: Trade lane patrol. Check all ship permits. Keep lane clear. Return to depot.

### Sabre

`halo_sabre`, our own letters

| Where | In our letters |
| --- | --- |
| ahead, left | COURSE SET, NAV CODE, CHART, SHIELD, LOW, POWER, EMP, BOOSTER, LIGHT, DROP, GONE |
| ahead, middle | BATT, PUMP, RCS, LTS, ARM, GUN, ALT, IFF, TX, REC, LOCK, MISSILE, HEAT, GUNS OUT |
| ahead, right | MEDUSA, HULL, FIRE, SEEK, DUMP, RIPPLE |
| left side | ITEM 31 |
| left side console | OPEN, THRUST, MAX, CUT, RCS, ANCHOR, NET, SILENT, TALK, AVIONICS, AIR |
| right side | ITEM 32, PINS 7 |
| right side console | RECORDER, FLIGHT 4, RUNNING, SUIT VOICE, O2, SUIT, DEFOG, AIR |
| overhead, middle | CANOPY, BLOW, REAR, CREW 2, LAMP, SEALED, LAUNCH |
| behind, left | BUS A BUS B, BATTERY |
| behind, middle | STATION SET, NOT FOR ISSUE, GROUND POWER |
| behind, right | SURVIVAL |

Readouts:

- SYSTEMS: Reactor 98%. All modules go.
- CREW 2: Station powered. Wso display linked. Seat harness unlocked.

### Longsword, Shortsword

`halo_longsword`, our own letters

| Where | In our letters |
| --- | --- |
| ahead, left | COURSE SET, NAV CODE, CHART, SHIELD, LOW, POWER, EMP, REACH, EPSILON, TANTALUS |
| ahead, middle | LOCK, MISSILE, HEAT, GUNS OUT, ENG 1, ENG 2, ENG 3, ENG 4, BAY, ARM, CANNON, ALT, PODS |
| ahead, right | BAY, HULL, FIRE |
| left side | BAY DOORS, OPEN, JAM, SHUT, GUN HEAT, FEED 1, FEED 2, FEED 3, FEED 4, GUN 1, GUN 2, GUN 3, GUN 4 |
| left side console | ENGINES, SUIT VOICE, O2, HEAT, FAN, OPEN, HOT, LOCKED |
| right side console | FLEET, NET, BUS 1 BUS 2, TALK, THRUST, MAX, CUT, BAY, OPEN, SHUT |
| overhead, right | FIRE HANDLES, FUEL 1, FUEL 2, FUEL 3, FUEL 4, XFEED, PUMP, ROOF HATCH, BLOW, SHUT, FIRE, numbers 1 to 4 |
| behind, left | DECK |
| behind, right | CREW DECK |

Readouts:

- GUN SIGHT: 110mm rotary linked. Boresight checked.

### Banshee

`halo_banshee`, our own letters

| Where | In our letters |
| --- | --- |
| ahead, middle | LOCK, MISSILE, HEAT, GUNS OUT |

### Seraph

`halo_seraph`, our own letters

| Where | In our letters |
| --- | --- |
| ahead, middle | LOCK, MISSILE, HEAT, GUNS OUT |

### Cerastes

`halo_cov_heavy`, our own letters

| Where | In our letters |
| --- | --- |
| ahead, middle | LOCK, MISSILE, HEAT, GUNS OUT |

### V-19 Torrent

`torrent`, Aurebesh

| Where | In Aurebesh | In our letters |
| --- | --- | --- |
| ahead, left | COURSE SET, NAV CODE, CHART, DRIVE COOLANT | SHIELD, LOW, POWER, ION |
| ahead, middle | MAIN, PUMP, LTS, ARM, GUN L, GUN R, IFF, NAV, REC, DRIVE | ALT, LOCK, MISSILE, HEAT |
| ahead, right | ORDNANCE, ARM, DROP, SPREAD | ORDNANCE, GUNS OUT, HULL, FIRE |
| left side | CANOPY, BLOW, SEALED |  |
| left side console | THRUST, MAX, IDLE, TRIM, VOICE, VOL, WING, BASE, PACK 1, AIR |  |
| right side | FIRE, ENG L, ENG R |  |
| right side console | ORDERS, CALL, SUIT AIR VOICE, O2, HEAT, FAN, TOOLS, AIR |  |
| behind, left | BUS A BUS B, PACK 2, FIRST AID, KIT |  |
| behind, middle | DRIVE ACCESS |  |
| behind, right | RATIONS, BUS C |  |

Readouts:

- FLIGHT DROID: Flight computer ready. Course held. Fuel balanced. Guns aligned. No faults found. Wing fins open. Republic fleet link open.

### NTB-630 bomber

`ntb`, Aurebesh

| Where | In Aurebesh | In our letters |
| --- | --- | --- |
| ahead, left | COMM CODE, VOLUME, RADIO, GUARD, RELAY, TEST, DRIVE COOLANT | SHIELD, LOW, POWER, ION |
| ahead, middle | MAIN, PUMP, LTS, ARM, NOSE, TAIL, IFF, NAV, REC, DRIVE | ALT, LOCK, MISSILE, HEAT |
| ahead, right | ORDNANCE, ARM, DROP, SPREAD | PROTON, GUNS OUT, HULL, FIRE |
| left side | CANOPY, BLOW, SEALED |  |
| left side console | THRUST, MAX, IDLE, TRIM, CREW, VOL, GUNNER, TAIL, PACK 1, AIR |  |
| right side | FIRE, ENG L, ENG R |  |
| right side console | ORDERS, CALL, SUIT AIR VOICE, O2, HEAT, FAN, TOOLS, AIR |  |
| behind, left | BUS A BUS B, PACK 2, FIRST AID, KIT |  |
| behind, right | RATIONS, GUNNER |  |

Readouts:

- FLIGHT DROID: Bomb computer ready. Release height set. Spread set by pilot. Turret linked. No faults found.

### MorningStar-A

`morning_star`, Aurebesh

| Where | In Aurebesh | In our letters |
| --- | --- | --- |
| ahead, left | ENGINES, CABIN PRESSURE, numbers 1 to 4 | SHIELD, LOW, POWER, ION |
| ahead, middle | MAIN, PUMP, VENT, LTS, ARM, ION, GUNS, TAIL | ALT, LOCK, MISSILE, HEAT, GUNS OUT |
| ahead, right | ORDNANCE, ARM, SAFE, RANGE | ORDNANCE, HULL, FIRE |
| left side console | THROTTLE, FULL, IDLE, MIX, SQUADRON, CH, TALK, HOLD, CELL, AIR |  |
| right side console | CHART, SUIT VOICE, O2, WARM, FAN, TOOLS, AIR |  |
| behind, left | PULL TO CUT, PUMP |  |
| behind, right | KIT |  |

Readouts:

- NAV: Course set. Four engines running. Battery good. Guns linked. Home base behind you.

### T-wing

`t_wing`, Aurebesh

| Where | In Aurebesh | In our letters |
| --- | --- | --- |
| ahead, left | CRUISE, COMM CODE, VOLUME, RADIO, GUARD, RELAY, TEST | SHIELD, LOW, POWER, ION |
| ahead, middle | LIGHTS, SEEKER, HAIL | START, ALT, RESCUE, LOCK, MISSILE, HEAT, GUNS OUT |
| ahead, right |  | ORDNANCE, HULL, FIRE |
| left side console | THRUST, MAX, MIN, CHARGED, SQUADRON, LINE OPEN | BOOST |
| right side console | ENGINES, MISSILES, ARM, DROP, PUMP L, PUMP R, CROSS, AIR VOICE |  |
| behind, left | CANOPY, BLOW |  |
| behind, middle | HANGAR 3, SECURE ALL LOADS |  |
| behind, right | HOURS FLOWN |  |

Readouts:

- one without a label: 860 hours. Engines renewed at 800.
- one without a label: Target tracked.
- FUEL USED: One third used. Return at half.
- SHOTS FIRED: Both guns even. Reload at base.

### H-wing

`h_wing`, Aurebesh

| Where | In Aurebesh | In our letters |
| --- | --- | --- |
| ahead, left | CRUISE, ENGINES, CROSS, DE-ICE, LINE | SHIELD, LOW, POWER, ION |
| ahead, middle | LIGHTS, SEEKER, HAIL | START, ALT, RESCUE, LOCK, MISSILE, HEAT, GUNS OUT |
| ahead, right | GUNNER | ORDNANCE, HULL, FIRE |
| left side console | THRUST, MAX, MIN, CHARGED, SQUADRON, LINE OPEN | BOOST |
| right side console | CALL, HOLD, TORPEDOES, ARM, DROP, AIR VOICE, AIR, WARM |  |
| behind, left | CANOPY, BLOW |  |
| behind, middle | HANGAR 5, SECURE ALL LOADS |  |
| behind, right | HOURS FLOWN |  |

Readouts:

- one without a label: 1320 hours. Hull checked at 1300.
- FUEL USED: One third used. Return at half.
- SHOTS FIRED: Both guns even. Reload at base.
- ROUTE: Long range strike. Torpedo run ahead. Stay with the wing. Return to base.

### Cutlass-9

`cutlass`, Aurebesh

| Where | In Aurebesh | In our letters |
| --- | --- | --- |
| ahead, left | CRUISE, FEED, COOL, QUIET, RUN | SHIELD, LOW, POWER, ION |
| ahead, middle | LIGHTS, SEEKER, HAIL | START, ALT, RESCUE, LOCK, MISSILE, HEAT, GUNS OUT |
| ahead, right |  | ORDNANCE, HULL, FIRE |
| left side console | THRUST, MAX, MIN, CHARGED, SQUADRON, LINE OPEN | BOOST |
| right side console | ORDERS, SEALED, ORDNANCE, ARM, DROP, AIR VOICE, AIR, WARM |  |
| behind, middle | HANGAR 8, SECURE ALL LOADS |  |

Readouts:

- FUEL USED: One third used. Return at half.
- SHOTS FIRED: Both guns even. Reload at base.
- ROUTE: Patrol sector set. Escort the convoy. Hail unknown ships. Return to base.

### K-wing

`k_wing`, Aurebesh

| Where | In Aurebesh | In our letters |
| --- | --- | --- |
| ahead, left | WARM, CRUISE, ENGINES, FEED, CROSS, VENT, TEST | SHIELD, LOW, POWER, ION |
| ahead, middle | LIGHTS, SEEKER, HAIL | START, ALT, RESCUE, LOCK, MISSILE, HEAT, GUNS OUT |
| ahead, right | TRAIN, ARM, SALVO | RACKS, HULL, FIRE |
| left side | HATCH, BLOW, BOMB BAY | SHUT |
| left side console | THRUST, MAX, MIN, CHARGED, SQUADRON, LINE OPEN | BOOST |
| right side | CREW, NAV, RELEASE, INNER, MIDDLE, OUTER | GUN, ALL |
| right side console | ORDERS, SEALED, ORDNANCE, ARM, DROP, AIR VOICE, AIR, WARM |  |
| behind, middle | HANGAR 2, SECURE ALL LOADS |  |

Readouts:

- FUEL USED: One third used. Return at half.
- SHOTS FIRED: Turrets loaded. Reload at base.
- ROUTE: Bomb run ahead. Stay with the escort. No hyperdrive. Return to carrier.

### Pursuer enforcement ship

`pursuer`, Aurebesh

| Where | In Aurebesh | In our letters |
| --- | --- | --- |
| ahead, left | CRUISE, JAMMER | SHIELD, LOW, POWER, ION |
| ahead, middle | LIGHTS, SEEKER, HAIL | START, ALT, RESCUE, LOCK, MISSILE, HEAT, GUNS OUT |
| ahead, right | ION, TUBES | ORDNANCE, HULL, FIRE |
| left side console | THRUST, MAX, MIN, CHARGED, COMMAND, LINE OPEN | BOOST |
| right side console | ORDERS, SEALED, ORDNANCE, ARM, DROP, AIR VOICE, AIR, WARM |  |
| overhead, left | HOLD |  |
| overhead, middle | AIR LOCK, SEALED, HOLD, LIGHTS, EXTEND, HAIL, BEACON | CLAMPS, PURGE |
| overhead, right | BOARDING, CLAMP, TUBE, HAIL |  |
| behind, middle | PATROL DOCK, SECURE ALL LOADS |  |

Readouts:

- FUEL USED: One third used. Return at half.
- SHOTS FIRED: Blasters even. Ion turret charged.
- ROUTE: Patrol route set. Hail before boarding. Hold prisoners aft. Return to dock.
- WARRANT: Warrant valid.

### V38 assault fighter

`tie_v38`, Aurebesh

| Where | In Aurebesh | In our letters |
| --- | --- | --- |
| ahead, left | FUEL, TANKS, PUMP 1, PUMP 2, CROSS | HULL, FIRE, ION, PWR |
| ahead, middle | SILENT, COOL, TRACK, LAMPS | LOCK, MISSILE, HEAT, SHIELD LOW, OVERDRIVE |
| ahead, right |  | ORDNANCE, GUNS OUT |
| left side console | DRIVE, FULL, IDLE, CLOAK, FIELD, TUNE |  |
| right side console | COMMS, ORDERS, RECEIVE |  |
| overhead, middle | COILS | CHARGE |

Readouts:

- one without a label: Hold transmissions while cloaked. Firing drops the cloak. Test flight recorder on.

### Scimitar assault bomber

`scimitar`, Aurebesh

| Where | In Aurebesh | In our letters |
| --- | --- | --- |
| ahead, left | RACK, POWER FEED L | PWR, ION |
| ahead, middle | BAY 1, BAY 2, WARM, LEVEL, TRACK, LAMP, ALL | LOCK, MISSILE, HEAT, BAY OPEN, BAY SHUT |
| ahead, right | FUZE, POWER FEED R | HULL, DRV, GUN, FIRE |
| left side | WING FEED, W1, W2, W3, W4, E1, E2, E3, E4 |  |
| left side console | DRIVE, FULL, IDLE, R1, R2, R3, R4, R5, R6, FZ, DR, LT, HT, TARGETS | SPD |
| right side | BOMB BAY, WARM, LAMP, VENT, PUMP |  |
| right side console | BAY DOORS, BAY, COMMS, FLIGHT |  |
| overhead, middle | CABIN, HATCH SEAL, BEACON |  |

Readouts:

- one without a label: Bay pressure good. Bombs loaded. Doors locked. Front module ejects with crew.

### Janah bomber

`janah`, Aurebesh

| Where | In Aurebesh | In our letters |
| --- | --- | --- |
| ahead, left | BAY, FEED 1, FEED 2, FEED 3, WING | PWR, DRV, GUN, VENT, SHIELD, LOW, ION |
| ahead, middle | LAMPS, COMMS, BEACON | MAIN, ALT, FIRE, LOCK, MISSILE, HEAT, GUNS OUT |
| ahead, right | FEED, BAY, GUNS | PWR, DRV, GUN, HULL, FIRE, POWER |
| left side console | FEED, DRIVE, FULL, IDLE, BEACON, TRACK, LAMPS, COMMS |  |
| right side console | ARM, EJECT, CELLS, SUIT AIR, CHART | VENT, ALT, HULL |

Readouts:

- one without a label: Bombs charging. Flow steady.
- one without a label: Target tracked. Bay ready.
- CELLS: Cell one full. Cell two full. Cell three feeds the bombs. Bombs racked and safe. Shields linked. Escort on station.

### Ginivex fighter

`ginivex`, Aurebesh

| Where | In Aurebesh | In our letters |
| --- | --- | --- |
| ahead, left | CABIN, FUEL, TANKS, PUMP 1, PUMP 2, CROSS | SHIELD, LOW, ION |
| ahead, middle | PUMP, LAMPS, COMMS, HATCH | MAIN, ALT, FIRE, LOCK, MISSILE, HEAT, GUNS OUT |
| ahead, right | GUNS | HULL, FIRE, POWER |
| left side console | DRIVE, MAX, MIN, FEED |  |
| right side console | CUT, EJECT, PUMP, VENT, TRIM, SUIT AIR, ORDERS |  |
| behind, left | WING, CALL, DROID |  |

Readouts:

- one without a label: Target tracked.
- STORES: Solar sail open. Sail feeds the shields. Guns at the sail tips charged. Hyperdrive ready. Escorts on station.

### Umbaran starfighter

`umbaran`, Aurebesh

| Where | In Aurebesh | In our letters |
| --- | --- | --- |
| ahead, left | FUEL, TANKS, PUMP 1, PUMP 2, CROSS | SHIELD, LOW, ION |
| ahead, middle | FIELD, COMMS, TRACK | MAIN, ALT, HULL, LOCK, MISSILE, HEAT, GUNS OUT |
| ahead, right |  | HULL, FIRE |
| left side console | THRUST, FULL, IDLE, TRIM | BOOST |
| right side console | PODS, WING, AIM | ALT |

Readouts:

- one without a label: Missile pods loaded.
- one without a label: Field holds the cabin. Touch the light to steer. Plasma cannons charged. No hyperdrive. Return to the hangar to rearm.
- one without a label: Defense net up. Silent flight. Targets by range. Wing on station.

### NTB-630 bomber (the other model)

`ntb_wedge`, Aurebesh

| Where | In Aurebesh | In our letters |
| --- | --- | --- |
| ahead, left | PANEL LIGHT, FLOOD LIGHT, DRIVE COOLANT | SHIELD, LOW, POWER, ION |
| ahead, middle | MAIN, PUMP, LTS, ARM, NOSE, TAIL, IFF, NAV, REC, DRIVE | ALT, LOCK, MISSILE, HEAT |
| ahead, right | ORDNANCE, ARM, DROP, SPREAD | PROTON, GUNS OUT, HULL, FIRE |
| left side | CANOPY, BLOW, SEALED |  |
| left side console | THRUST, MAX, IDLE, TRIM, CREW, VOL, GUNNER, TAIL, PACK 1, AIR |  |
| right side | FIRE, ENG L, ENG R |  |
| right side console | ORDERS, CALL, SUIT AIR VOICE, O2, HEAT, FAN, TOOLS, AIR |  |
| behind, left | BUS A BUS B, PACK 2, FIRST AID, KIT |  |
| behind, right | RATIONS, GUNNER |  |

Readouts:

- FLIGHT DROID: Bomb computer ready. Release height set. Spread set by pilot. Turret linked. No faults found.

### Porax-38

`porax`, Aurebesh

| Where | In Aurebesh | In our letters |
| --- | --- | --- |
| ahead, left | CABIN, FUEL, TANKS, PUMP 1, PUMP 2, CROSS | SHIELD, LOW, ION |
| ahead, middle | PUMP, LAMPS, COMMS, HATCH | MAIN, ALT, FIRE, LOCK, MISSILE, HEAT, GUNS OUT |
| ahead, right | GUNS | HULL, FIRE, POWER |
| left side console | DRIVE, MAX, MIN, FEED |  |
| right side console | CUT, EJECT, PUMP, VENT, TRIM, SUIT AIR, ORDERS |  |
| behind, left | WING, CALL, DROID |  |

Readouts:

- one without a label: Target tracked.
- STORES: Two reactors running. Shield web holding. Beam chambers charged. Both guns linked. Wing on station.

### Sabaoth bomber

`hex_bomber`, Aurebesh

| Where | In Aurebesh | In our letters |
| --- | --- | --- |
| ahead, left | CABIN, PANEL LIGHT, FLOOD LIGHT | SHIELD, LOW, ION |
| ahead, middle | PUMP, LAMPS, COMMS, HATCH | MAIN, ALT, FIRE, LOCK, MISSILE, HEAT, GUNS OUT |
| ahead, right | GUNS | HULL, FIRE, POWER |
| left side console | DRIVE, MAX, MIN, FEED |  |
| right side console | CUT, EJECT, PUMP, VENT, TRIM, SUIT AIR, ORDERS |  |
| behind, left | WING, CALL, DROID |  |

Readouts:

- one without a label: Target tracked.
- STORES: Bombs racked and safe. Bay pressure good. Engines in balance. Escort on station. Release by pilot only.

### M3-A Scyk

`scyk`, Outer Rim Basic

| Where | In Outer Rim Basic | In our letters |
| --- | --- | --- |
| ahead, left | TANKS, PUMP, SPARE, CROSS, ENGINE | SHIELD, LOW, POWER, ION |
| ahead, middle | GO, PUMP, LTS, ORDNANCE, GUNS, HAIL | ALT, LOCK, MISSILE, HEAT, GUNS OUT |
| ahead, right | GAIN, ORDNANCE, ARM, DUMP | ORDNANCE, HULL, FIRE |
| left side console | SPEED, FAST, SLOW, FEED, KAJIDIC, CALL |  |
| right side console | GOVERNOR, LIMIT, MASK, AIR, COOL |  |

### M12-L Kimogila

`kimogila`, Outer Rim Basic

| Where | In Outer Rim Basic | In our letters |
| --- | --- | --- |
| ahead, left | ESCAPE HATCH, BLOW, FLOOD, BLEED, REACTORS, PRIME, ENGINE | HELD, SHIELD, LOW, POWER, ION |
| ahead, middle | GO, PUMP, LTS, ORDNANCE, GUNS, HAIL | ALT, LOCK, MISSILE, HEAT, GUNS OUT |
| ahead, right | TORPEDO HOLD, HOIST, TRAY, LAMP, ORDNANCE, ARM, DUMP | TORPEDOES, HULL, FIRE |
| left side | SHUT |  |
| left side console | SPEED, FAST, SLOW, FEED, KAJIDIC, CALL |  |
| right side | STOWED |  |
| right side console | GOVERNOR, LIMIT, MASK, AIR, COOL |  |

### Missile Boat

`missile_boat`, Aurebesh

| Where | In Aurebesh | In our letters |
| --- | --- | --- |
| ahead, left | COMM CODE, VOLUME, RADIO, GUARD, RELAY, TEST, REACTOR | SHIELD, LOW, POWER, ION |
| ahead, middle | MAIN, PUMP, TRIM, LTS, SAFE, ARM, LASER, BEAM | ALT, LOCK, MISSILE, HEAT, GUNS OUT |
| ahead, right | SALVO, LAUNCHERS, PORT, STBD, ALL | LAUNCHERS, HULL, FIRE |
| left side console | THRUST, FULL, STOP, BEAM, FLEET, CH, LINK, CARRIER, CELLS, AIR | LASERS, SHIELD |
| right side console | LOADED, HEAVY, ADV, BOMB, SUIT VOICE, MISSION, TOOLS, AIR |  |
| overhead, middle | BLOW, SEALED | DECK |
| behind, left | BUS 1 BUS 2, CELLS |  |
| behind, middle | MAGAZINE, FLOOD, LOADING | CLOSED |
| behind, right | RATIONS |  |

Readouts:

- one without a label: Strike at long range. Save heavy warheads for large ships. Report to carrier.

### Fang Fighter

`fang`, Mandalorian

| Where | In Mandalorian | In our letters |
| --- | --- | --- |
| ahead, left | WING ROOTS, LOCK L, LOCK R, OIL, DRIVES | SHIELD, LOW, POWER, ION |
| ahead, middle | DRIVE, PUMP, LAMP, ARM, GUNS, CLAN | ALT, LOCK, MISSILE, HEAT, GUNS OUT |
| ahead, right | SQUAD, ORDNANCE, ARM, DROP | TUBES, HULL, FIRE |
| left side console | THRUST, FULL, CUT, TRIM, CLAN, CH | BOOST |
| right side console | WINGS, FIGHT, LAND, AIR VOICE, O2, WARM, SEAL | SET, FOLD |
| behind, middle | WINGS TURN - KEEP CLEAR, BLOW, LAMP, SEAL, BEACON |  |

### Gauntlet

`gauntlet`, Mandalorian

| Where | In Mandalorian | In our letters |
| --- | --- | --- |
| ahead, left | WINGS, FOLD, SPREAD, DRIVES | SHIELD, LOW, POWER, ION |
| ahead, middle | DRIVE, PUMP, LAMP, ARM, GUNS, CLAN | ALT, LOCK, MISSILE, HEAT, GUNS OUT |
| ahead, right | ORDNANCE, ARM, DROP | ORDNANCE, HULL, FIRE |
| left side console | THRUST, FULL, CUT, TRIM, CLAN, CH | BOOST |
| right side console | WINGS, FIGHT, LAND, AIR VOICE, O2, WARM, SEAL | SET, FOLD |

### Eta-2 Actis

`actis`, Aurebesh

| Where | In Aurebesh | In our letters |
| --- | --- | --- |
| ahead, left | CABIN AIR, AIR FLOW, WARM, FAN, DUMP, WING VANES | SHIELD, LOW, POWER, ION, SHUT |
| ahead, middle | MAIN, PUMP, LTS, ARM, GUN L, GUN R, IFF, NAV, REC | ALT, S-FOILS, LOCK, MISSILE, HEAT |
| ahead, right | ORDNANCE, ARM, DROP, SPREAD | ORDNANCE, GUNS OUT, HULL, SHUT, FIRE |
| left side | CANOPY, BLOW, SEALED |  |
| left side console | THRUST, MAX, IDLE, VANES, OPEN, SHUT, VOICE, VOL, WING, BASE, PACK 1, AIR |  |
| right side | FIRE, ENG L, ENG R |  |
| right side console | ORDERS, CALL, SUIT AIR VOICE, O2, HEAT, FAN, TOOLS, AIR |  |
| behind, left | BUS A BUS B, PACK 2, FIRST AID, KIT |  |
| behind, middle | DRIVE ACCESS |  |
| behind, right | RATIONS, BUS C |  |

Readouts:

- FLIGHT DROID: Astromech linked. Navigation ready. Power balanced. No faults found. Watching your tail. Hyperspace ring released. Jedi council link open.

### E-wing

`rebel_ewing`, Aurebesh

| Where | In Aurebesh | In our letters |
| --- | --- | --- |
| ahead, left | SCREENS | LOCK, SHIELD, LOW, POWER, ION |
| ahead, middle | ARM, LINK, TUBES, ENG 1, ENG 2, FEED, COOL, NAV, IFF, COMM, LTS | MISSILE, HEAT |
| ahead, right | FIRE LINK, GUNS | CONCUSSION MISSILES, GUNS OUT |
| left side console | FUEL, THROTTLE, FULL, IDLE, COMMS, SQD, FLT, WING, GUN GAS, FUSES |  |
| right side console | LAUNCHERS, TUBE A, TUBE B, JETT, GUN COOLANT, MASK, AIR, O2, WARM, FAN, SURVIVAL KIT, DROID RELAY |  |
| overhead, middle | GUN CHARGE, LEFT, TOP, RIGHT, CANOPY, BREECH, VENT GAS FIRST |  |
| behind, left | BREAKERS, G1, G2, G3, E1, E2, SHD, NAV, COM, DRD, AIR, TGT, LTS |  |
| behind, right | CABIN AIR, SURVIVAL KIT BELOW |  |

Readouts:

- ASTROMECH: Astromech linked. Three guns in step. Hyperdrive ready. No faults found.

### A-9 Vigilance interceptor

`a9`, Aurebesh

| Where | In Aurebesh | In our letters |
| --- | --- | --- |
| ahead, left | ENGINES | POWER, SHIELD, LOW, ION |
| ahead, middle | ENG L, ENG R, LTS, GUNS, CANNON, LINK | ALT, LOCK, MISSILE, HEAT, GUNS OUT |
| ahead, right | CANNON, L, R | AMMUNITION, HULL, FIRE |
| left side console | THRUST, FULL, CUT, TRIM, COMMAND, NET, TALK, IFF, REC, CELL, AIR | BOOST |
| right side console | AIR VOICE, BUS, FUSES, AIR |  |
| behind, left | CELL |  |
| behind, right | KIT |  |

Readouts:

- ORDERS: Intercept and return. Stay near your carrier. No hyperdrive. Strike first and fast.

### Cabur

`gen_mandalorian`, Mandalorian

| Where | In Mandalorian | In our letters |
| --- | --- | --- |
| ahead, left | RESERVE, FEED, CROSS, TRIM, DRIVES | SHIELD, LOW, POWER, ION |
| ahead, middle | DRIVE, PUMP, LAMP, ARM, GUNS, CLAN | ALT, LOCK, MISSILE, HEAT, GUNS OUT |
| ahead, right | ORDNANCE, ARM, DROP | ORDNANCE, HULL, FIRE |
| left side console | THRUST, FULL, CUT, TRIM, CLAN, CH | BOOST |
| right side console | WINGS, FIGHT, LAND, AIR VOICE, O2, WARM, SEAL | SET, FOLD |

### Coralskipper

`vong_skipper`, our own letters

| Where | In our letters |
| --- | --- |
| ahead, middle | LOCK, MISSILE, HEAT, GUNS OUT |

### Davaab fighter

`davaab`, Mandalorian

| Where | In Mandalorian | In our letters |
| --- | --- | --- |
| ahead, left | TAIL, SWING, VENT, PUMP, TRIM, DRIVES | SHIELD, LOW, POWER, ION |
| ahead, middle | DRIVE, PUMP, LAMP, ARM, GUNS, CLAN | ALT, LOCK, MISSILE, HEAT, GUNS OUT |
| ahead, right | ORDNANCE, ARM, DROP | ORDNANCE, HULL, FIRE |
| left side console | THRUST, FULL, CUT, TRIM, CLAN, CH | BOOST |
| right side console | WINGS, FIGHT, LAND, AIR VOICE, O2, WARM, SEAL | SET, FOLD |
| overhead, middle | SPINE, DN, BLOW | UP |

### Bes'uliik

`besuliik`, Mandalorian

| Where | In Mandalorian | In our letters |
| --- | --- | --- |
| ahead, left | DAMPER, SHUT, BLEED, FAN, DRIVES | SHIELD, LOW, POWER, ION |
| ahead, middle | DRIVE, PUMP, LAMP, ARM, GUNS, CLAN | ALT, LOCK, MISSILE, HEAT, GUNS OUT |
| ahead, right | ORDNANCE, ARM, DROP | ORDNANCE, HULL, FIRE |
| left side console | THRUST, FULL, CUT, TRIM, CLAN, CH | BOOST |
| right side console | WINGS, FIGHT, LAND, AIR VOICE, O2, WARM, SEAL | SET, FOLD |
| overhead, middle | HATCH, SHUT, BLOW, LAMP | LOCK |

### Yorik Grutta

`vong_chamber`, our own letters

| Where | In our letters |
| --- | --- |
| ahead, middle | LOCK, MISSILE, HEAT, GUNS OUT |

### Sekotan fighter

`sekotan`, our own letters

| Where | In our letters |
| --- | --- |
| ahead, middle | LOCK, MISSILE, HEAT, GUNS OUT |

## Sources

- [Aurebesh](https://starwars.fandom.com/wiki/Aurebesh): its history: a prop alphabet by Joe Johnston, made into letters by Stephen Crane in 1993, with West End Games
- [Aurebesh, an encyclopedia page](https://starwars.archivum.wiki/article/aurebesh)
- [Alternative Aurebesh numerals](https://starwars.archivum.wiki/article/alternative_aurebesh_numerals): the numbers of dots and bars, and where they are seen
- [Omniglot: Aurek-Besh](https://www.omniglot.com/conscripts/aurekbesh.htm): a chart of all signs
- [ConScript registry chart UE890](https://www.kreativekorp.com/ucsur/charts/PDF/UE890.pdf): a second chart, with punctuation
- [Wikimedia: Aurek-Besh chart](https://commons.wikimedia.org/wiki/File:Star-Wars-aurek-besh-alphabet-chart.svg): a third
- [Mandalorian writing](https://starwars.archivum.wiki/article/mandalorian_(writing_system)): where it is seen: a Fang Fighter's screens, Slave I
- [Philip Metschan](https://www.bobafettfanclub.com/fettpedia/philip-metschan): who drew it for the screens of Slave I in *Attack of the Clones*
- [Mandalorian letters](https://www.fontspace.com/mandalorian-font-f14708): a chart (only looked at)
- [Outer Rim Basic](https://starwars.archivum.wiki/article/outer_rim_basic): the letters on Hutt and Tatooine signs
- [Cheunh script](https://starwars.archivum.wiki/article/cheunh_script): named in the novels, never shown
- [Star Wars writing, an overview](https://gizmodo.com/star-wars-writing-font-languages-explained-2000676430): which writing is in which film and series
