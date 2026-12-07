# Starfighter modes: the faction table

Design date: 2026-11-30 (see section 11 for what came after; where they differ, follow `sffactions.js` and `starfighter-mods.md`). Sources: the base game (Forces of Corruption), **Thrawn's Revenge 3.3** (Workshop 1125571106) and **Fall of the Republic 1.4** (Workshop 1976399102). Every playable faction's space roster was read from its starbases' build lists and its heroes, then sorted by hull, shields and role.

Scan output (scratchpad):
- `modclass-vanilla.json`, `modclass-1125571106.json`, `modclass-1976399102.json`
- `sum-vanilla.txt`, `sum-tr.txt`, `sum-fotr.txt`

This replaces the "automatic fleet" idea in `starfighter-mods.md` §3–4 with a hand-made table. It keeps that doc's checks: a type must exist, a faction must fill every slot to be offered, and there is a mod test suite.

## 1. The idea

Every mode spawns ships by **slot**, never by type name:
- Fleet Battle asks for the side's `capital`.
- Deep Strike asks for its `station`.
- Flash Action asks for its `escortFrigate`.

A **faction row** says which ships fill each slot. Rows are keyed by **faction identity** (Empire, Rebellion, New Republic, Republic, CIS, Hutts, Zann, each Thrawn's Revenge warlord). Each source (base game, TR, FotR) gives that row its own type names.

So the Galactic Empire in the base game and the Galactic Empire in Thrawn's Revenge are the same row and play the same way. Only the ships behind the slots change: an ISD in both, with the Imperial-II mixed in under TR.

```js
// public/js/game/sffactions.js (sketch)
export const SF_FACTIONS = {
  EMPIRE: {
    label: 'Galactic Empire', callsigns: 'EMPIRE', colour: 'imperial',
    sources: {
      base: { ships: { capital: ['Star_Destroyer'], cruiser: ['Victory_Destroyer'], /* ... */ }, fighters: { /* ... */ } },
      '1125571106': { ships: { capital: [['Skirmish_Imperial_I_Star_Destroyer', 2], ['Skirmish_Imperial_II_Star_Destroyer', 1]] /* ... */ } }
    }
  }
};
```

**Slot entries:**
- A slot holds one type, or a short list for variety.
- A list entry can carry a weight: `['ISD_I', 2]` makes ISD-Is twice as common as ISD-IIs.
- A pick only ever comes from that slot's own list. A Victory can never fill a capital slot, and an ISD can never fill a cruiser slot.
- The pick uses the battle's seeded random, so multiplayer pages and replays agree.
- Most slots should list one or two ships. The roster should feel like that faction's fleet, not a lottery.

**How a battle resolves its row:**
1. Find the active source: the mod's workshop id, or `base`.
2. Find the faction row: the engine faction name maps to an identity per source. In FotR, "Rebel" is the CIS and "Empire" is the Republic.
3. For each slot, keep the entries whose type exists, then roll.

**Which factions are offered:** only those whose row fills every slot with at least one existing ship, and whose fighters meet the fighter rule (§3). Any other faction is greyed out in the mode menu and the multiplayer setup, with the reason (for example, "Hapes Consortium: one bomber, needs two").

## 2. Ship slots

"Capital ship" means two things: in the game it is any ship that isn't a starfighter, but here **Capital** is only the battle-line ship class. A ship's class here is decided by what it is (size, hull and role), **not** by the mod's category. FotR calls the Venator a "frigate"; it is still our Capital for the Republic. Some rows also use it as a heavy warship: the Republic's Fleet Battle heavy lanes, and Pentastar's Cruiser slot.

| Slot | What it is | Used by (today's field) | Examples |
|---|---|---|---|
| Command | The side's super-heavy flagship | Fleet Battle command ship (`command`) | Executor, Home One, Praetor, Subjugator |
| Capital | The battle-line ship | Flash Action/Deep Strike flagship (`flagship`), Fleet Battle capitals | ISD, MC80, Nebula, Venator, Providence |
| Cruiser | A heavy warship below the line | `heavyFrigate`, Fleet Battle line | Victory, Dreadnaught, Recusant, Arquitens |
| Frigate | A general frigate | `lightFrigate` | Acclamator, Nebulon-B, Munificent |
| Escort Frigate | An anti-fighter escort | `escort` | Lancer, Nebulon-B (escort), Pelta, Tartan |
| Carrier | A fighter carrier: where AI squadrons launch, and a Fleet Battle lane ship | *new* | Quasar Fire, Ton-Falk, Endurance, Lucrehulk |
| Corvette | Light raider or gunship | `raider`, Fleet Battle's smallest line ship (`cruiser` today) | CR90, Raider, Broadside, Hardcell |
| Convoy/Transport | Unarmed or lightly armed transport | `convoy` | GR-75, Gallofree, C-9979, Super Transport XI |
| Station | The Deep Strike starbase | `station` | Tech 5 starbase of the faction |

The base game is thin, so some of its slots have to stretch to a ship of a near class or a cinematic type. Those cases are marked † below.

## 3. Fighter rule

Every offered faction needs **2 multirole, 2 interceptor, 2 bomber and 2 hero** craft. Torpedo-carrying heavy fighters count as bombers, as you chose. The Hangar keeps today's split:

| Tier | Craft |
|---|---|
| Free (4) | 2 multirole, 1 interceptor, 1 bomber |
| Elite (2, BP cost) | 1 interceptor, 1 bomber |
| Hero (2, hero BP) | 2 heroes (an ace squadron or a hero freighter/gunship) |

How the AI uses the row:
- AI waves fly the free multirole and interceptor craft.
- Bomber strikes fly the bombers.
- AI pilots with BP can take the elites and heroes, as today.

**Too many craft:** a faction with more craft than slots is cut down by this order of preference:
1. The faction's iconic craft for that role.
2. The one most different from the others (speed, hull, weapons).
3. Era fit.

## 4. Fighter stats and squadron sizes

- **One stat scale.** Every craft, base or mod, gets a profile on our vanilla+ scale. That profile sets hull, shields, regen, speed, turn rates, guns, torpedo count and torpedo damage, as the X-wing, TIE and Y-wing profiles do now. No mod craft keeps the mod's own pools. TR's 10–30 HP fighters would melt.
- **Archetypes.** Each craft maps to an archetype, which sets its base numbers. A small per-craft tweak keeps craft of the same archetype distinct.

| Archetype | Base craft | Mod examples |
|---|---|---|
| Light fighter | TIE Fighter | Vulture, TIE/gt |
| Multirole | X-wing | ARC-170, Z-95, Belbullab-22, MorningStar-A |
| Interceptor | A-wing / TIE Interceptor | V-wing, Eta-2, Tri-Fighter, TIE Avenger, E-wing |
| Heavy fighter (counts as bomber) | TIE Defender | StarViper, Preybird, Kimogila |
| Bomber | Y-wing / TIE Bomber | BTL-B Y-wing, Hyena, NTB-630, Missile Boat, K-wing |
| Heavy bomber | B-wing | H-wing, Scurrg, Xg-1 Star Wing |
| Hero ace | The ace version of its craft | Odd Ball's Torrent, 181st Fel, Rogue Wedge |
| Hero freighter/gunship | Falcon / Slave I | Twilight, Hound's Tooth-type ships |

- **Squadron sizes.** These come from the archetype, not the mod. Mod squadrons are 12 craft; ours aren't.

| Archetype | Craft per squadron |
|---|---|
| Light fighter | 7 |
| Multirole | 5 |
| Interceptor | 5–7 (a TIE type 7) |
| Bomber | 3 (a TIE Bomber 4) |
| Heavy fighter and heavy bomber | 3 |
| Hero | its Hero squadron (up to 6) |

- **Profile matching.** It moves from name-matching regexes to the table: each fighter entry names its archetype. Unlisted craft fall back to their category: Bomber gives the bomber archetype, a fast Fighter gives interceptor, and any other gives multirole.

## 5. What the mods' ships need (the base-game fixes, again)

Everything we fixed for base-game ships has to be done again for each mod hull we put in a slot:

| Item | What to do |
|---|---|
| Scale | Real lengths per hull in `sfshipscale.js`: ISD 1,600 m, Venator 1,137 m, Providence 1,088 m, Nebula 1,040 m and so on. Fall back to model bounds × `Scale_Factor`. |
| Speed and turning | Big hulls slowed to our fleet pacing: weighty turns, as in the base game. Speed by class, not the mod's `Max_Speed`; TR ships are much faster. |
| Hull, shield and hardpoint pools | Normalised by slot class: `normalizeShipStats` already does this by role, so it needs the new slot names. Mod pools run 2–5× vanilla. |
| Damage | Turbolaser, ion and flak damage brought into our ship-vs-ship and ship-vs-fighter dampers. Checks: mods' point-defence flak against our fighters, and their torpedo/missile spam. |
| Engine sound | Per-hull engine loops (the follow-audio work): each class gets the base-game sound family closest to it. |
| Hyperspace | Arrival and exit for every hull: streak length, flash, exit shake by class. |
| Hardpoints | Key systems for Deep Strike (shield generators, engines, fighter bays) found by hardpoint type, not by name. |
| Carriers | Fighter-bay launches for the new Carrier slot, with garrisons capped like the Deep Strike starbase. |
| Rendering | Check every mod model draws: textures, damage decals, LODs and WebGPU. |
| Heroes | Hero passives, afterburner classes and callsigns from the table, not by name. |

**Tests:** `tools/test-starfighter-factions.mjs`. For each source and each offered faction, it checks that:
- every slot resolves to an existing type;
- the fighter rule holds;
- one battle of each mode runs to its end.

## 6. Base game (Forces of Corruption)

| Slot | Rebellion | Galactic Empire | Zann Consortium |
|---|---|---|---|
| Command | Home One | Executor SSD | Eclipse SSD† (or Keldabe as Command, Aggressor as Capital) |
| Capital | MC80 (`Calamari_Cruiser`) | ISD (`Star_Destroyer`) | Keldabe; Aggressor |
| Cruiser | Assault Frigate Mk II | Victory | Vengeance Frigate |
| Frigate | Nebulon-B | Acclamator | Interceptor IV |
| Escort Frigate | MC30c† (Nebulon-B escort is the Frigate) | Tartan Patrol Cruiser | Crusader Gunship |
| Carrier | Nebulon-B† (no Rebel carrier) | Acclamator† (carries) | Venator-class (`Jedi_Cruiser`)† |
| Corvette | CR90; Corellian Gunship | Broadside; Interdictor† | Marauder (Underworld) |
| Convoy/Transport | Gallofree Transport | AT-AT Barge | Consortium Vehicle Transport |
| Station | Rebel Tech 5 | Empire Tech 5 | Underworld Tech 5 |

| Fighters | Rebellion | Galactic Empire | Zann Consortium |
|---|---|---|---|
| Multirole (free ×2) | X-wing, Z-95 | TIE Fighter, TIE Scout | Pirate Fighter, Z-95 |
| Interceptor (free) | V-wing† | TIE Interceptor | V-wing (pirate)† |
| Bomber (free) | Y-wing | TIE Bomber | Skipray |
| Interceptor (elite) | A-wing | TIE Phantom | StarViper |
| Bomber (elite) | B-wing | TIE Defender (heavy) | Stolen TIE Defender (heavy) |
| Heroes | Red Squadron, Millennium Falcon | Vader's TIE Advanced, Slave I | IG-2000, Hound's Tooth |

The Zann Consortium meets the rule already: its elite heavy fighter is the Stolen TIE Defender, which counts as its second bomber. The StarViper stays its elite interceptor.

## 7. Fall of the Republic

FotR's engine factions: "Empire" = Galactic Republic, "Rebel" = Confederacy, plus the Hutt Cartels. Type names are the mod's `Skirmish_*` / `*_Squadron_Buildable` entries. Mod pools shown are before normalisation.

| Slot | Galactic Republic | Confederacy (CIS) | Hutt Cartels |
|---|---|---|---|
| Command | Praetor-I Battlecruiser; Procurator | Subjugator; Lucrehulk Battleship | Dor'bulla Warship |
| Capital | Venator (5) + Imperator ISD-I (1) | Providence Dreadnought (2) + Recusant Dreadnought (1) | Vontor Destroyer; Voracious Carrier |
| Cruiser | Victory-I; Dreadnaught (`REP_DHC`); Fleet Battle heavy lanes: Venator (2) + Victory-I (1) + Dreadnaught (1) | Recusant Light Destroyer (3) + Bulwark-I (1) | Karagga Destroyer; Szajin Cruiser |
| Frigate | Acclamator-I (Assault); Acclamator-II | Munificent Star Frigate | Kossak Frigate; Barabbula Frigate |
| Escort Frigate | Pelta; Arquitens | Diamond Cruiser; Lupus Missile Frigate | Juvard Frigate |
| Carrier | Acclamator-I (Carrier); Starbolt | Providence Carrier; Captor | Ubrikkian Cruiser† |
| Corvette | CR90; DP20; Charger C70 | Munifex; Marauder; Hardcell | Kaloth Battlecruiser; IPV-1 Gunboat |
| Convoy/Transport | Consular Transport Cruiser | C-9979 Carrier | Raka Freighter Tender; Light Minstrel Yacht |
| Station | `Skirmish_Remnant_Star_Base_1`'s Tech 5 | `Skirmish_NR_Star_Base_1`'s Tech 5 | Hutt Tech 5 |

| Fighters | Galactic Republic | Confederacy | Hutt Cartels |
|---|---|---|---|
| Multirole (free ×2) | ARC-170, Z-95 Headhunter | Vulture Droid, Belbullab-22 | MorningStar-A, Z-95 Headhunter |
| Interceptor (free) | V-wing | Droid Tri-Fighter | Dunelizard Interceptor |
| Bomber (free) | BTL-B Y-wing | Hyena Droid Bomber | MorningStar-C |
| Interceptor (elite) | Eta-2 Actis | Mankvim-814 | M3-A Scyk Heavy Fighter† |
| Bomber (elite) | NTB-630 Naval Bomber | Belbullab-24 | M12-L Kimogila |
| Heroes | Odd Ball (Torrent), Bravo Squadron (Rhys Dallows, N-1) | Vulpus (Ginivex), DFS-1VR / 88th Flight Command | Gungan Glory Squadron (Piknab); a gunship hero (Kom'rk or Gozanti) |

Notes:
- **Extra craft left out:** Torrent, Delta-7, Cloakshape, H-60 Tempest, Scurrg (Republic); Scarab, Sabaoth fighter, E-STAP, Nas Ghent Z-95 (CIS); Kell/Krayt gunships, Kusak, #2 Warpod, Cloakshape (Hutts). They can be listed as variants within their slot where they fit.
- **Hutt Cartels:** one fighter hero only, so the second hero is a gunship (your call): a Kom'rk or Gozanti gunship flown as a hero, as Slave I and Hound's Tooth are in the base game.
- **The CIS's 12-droid Vulture squadrons:** they follow the light-fighter archetype at 7 craft, like TIE Fighters.

## 8. Thrawn's Revenge

TR has ten playable factions. Nine are offered; Hapes is not.

| Faction | Multirole | Interceptor | Bomber | Heroes | Offered? |
|---|---|---|---|---|---|
| New Republic | X-wing, Z-95 (+Defender, Cloakshape) | A-wing, E-wing | BTL-S3 Y-wing, B-wing (+K-wing, H-wing) | Rogue (Wedge/Tycho), Blue (Winger) | Yes |
| Galactic Empire | TIE Fighter, Preybird | TIE Interceptor, TIE Avenger | TIE Bomber, Missile Boat (+TIE Defender) | 181st (Fel), 181st (Stele) | Yes |
| Hutt Cartels | Z-95, Aggressor Assault Fighter | Dunelizard Interceptor, StarViper | BTL-B Y-wing, Kimogila | Thweek (StarViper), Oberos (Kimogila) | Yes |
| Eriadu Authority | TIE Fighter, TIE Sentinel | TIE Interceptor, A-9 Vigilance | TIE Bomber, Scimitar | Tomax Bren (Scimitar), Nerwal (Avenger) | Yes |
| Greater Maldrood | TIE Fighter, TIE/gt | TIE Interceptor, TIE Avenger | TIE Bomber, TIE Oppressor | Nerwal / Bane Werth (Avenger), Tyresi Gurtt (Clutch) | Yes |
| Pentastar Alignment | TIE Fighter, TIE/gt | TIE Interceptor, V38 | TIE Bomber, Xg-1 Star Wing (+TIE Terror) | Whisper/Sigma (V38), Imperial Aces (TIE X7) | Yes |
| Zsinj's Empire | TIE Fighter, Z-95 | TIE Interceptor, TIE Raptor | TIE Bomber, Xg-1 Star Wing (+TIE Heavy Bomber) | False 181st (Cowall), Xecr Nist (Howlrunner) | Yes |
| Corporate Sector | Z-95, IRD | T-wing, Mankvim-814 | BTL-B Y-wing, H-wing (+#2 Warpod, Z-95 Bomber) | Sparhawk (IRD), Myrsk (Mankvim) | Yes |
| Hapes Consortium | Miy'til Fighter only | — | Miy'til Bomber only | Vhork, Aegel | **No**: 1 fighter, 1 bomber |
| Empire of the Hand | Nssis Clawcraft, Furion (+TIE Starfighter, Sarie, Yudrab) | Krssis, Scarssis | Syca Bomber, Janah Bomber (+Missile Boat) | Soontir Fel (Gray), Jagged Fel (Spike) | Yes, filled from the mod's own Empire of the Hand craft (see below) |

**Empire of the Hand (your call: offer it).** Its skirmish build list is short, but TR defines more Empire of the Hand craft that the build list leaves out: the Furion, Sarie and Yudrab fighters, the Janah bomber, and the TIE Starfighter and Missile Boat it shares with the Empire. The row uses these:
- multirole: Nssis Clawcraft (free), Furion (free);
- interceptor: Krssis (free), Scarssis (elite);
- bomber: Syca (free), Janah (elite);
- heroes: Soontir Fel's Gray Squadron and Jagged Fel's Spike Squadron.

**Hapes** stays out for now. Outside its build list TR only adds two more versions of the same Miy'til fighter (Patrol and House), and the Raptor Gunship could count as a heavy fighter. That makes three Miy'til fighters, one Miy'til bomber and a gunship: it would fill the slots with near-copies of one craft. It can be offered later the same way as the Empire of the Hand if that's acceptable.

**Ships, the two main sides:**

| Slot | New Republic | Galactic Empire |
|---|---|---|
| Command | Home One Type; Mediator; Starhawk-I | Allegiance; Praetor-II; Tagge |
| Capital | **Nebula** (2) + MC80b (1) + MC90 (1) | **Imperial-I** (2) + **Imperial-II** (1) (+Tector) |
| Cruiser | Dauntless; Majestic; MC75 | Victory-I; Victory-II; Procursator |
| Frigate | Assault Frigate-I (2) + Nebulon-B (early) (2) + Assault Frigate-II (1) + MC40a (1) | Strike Cruiser (2) + Imperial DHC (2) + Vindicator (2) + Acclamator-II (1) |
| Escort Frigate | Nebulon-B (early); Belarus | Lancer Frigate; Patrol Nebulon-B |
| Carrier | Endurance; Quasar Fire | Ton-Falk Escort Carrier; Imperial Escort Carrier |
| Corvette | CR90; Corona; Warrior Gunship; Marauder | Carrack; Crusader; IPV-1 |
| Convoy/Transport | DP20† or a GR-75 if present | Star Galleon |
| Station | NR Tech 5 | Empire Tech 5 |

**Ships, the warlords and others** (Capital / Cruiser / Escort / Carrier / Command; the rest follows the Empire pattern where they share hulls):

| Faction | Command | Capital | Cruiser | Escort Frigate | Carrier |
|---|---|---|---|---|---|
| Hutt Cartels | Dor'bulla Warship | Vontor (2) + Karabos (1) | Karagga; Szajin | Juvard | Batil Carrier |
| Eriadu Authority | Torpedo Sphere; Allegiance | Imperial-I/II | Victory-I | Arquitens | Imperial Escort Carrier |
| Greater Maldrood | Tagge; Altor | Imperial-I/II; Tector | Crimson Victory-II (2) + Victory-I (1) | Tartan | Imperial Escort Carrier |
| Pentastar | Praetor Carrier; Tagge | Imperial-I; Secutor; Tector | Procursator; Venator | Tartan; Trenchant | Ton-Falk |
| Zsinj's Empire | Sorannan (Iron Fist type) | Imperial-I/II; Aggressor | Victory-II (2) + Dragon (1) | Lancer; Nebulon-B | Quasar Fire |
| Corporate Sector | Lucrehulk; Bulwark-III | Invincible (3) + Bulwark-II (1) + Keldabe (1) | CSA Victory-I (2) + Bulwark-I (1) + Recusant (1) | Nebulon-B; Marauder | Dreadnaught Heavy Carrier |

The frigate, corvette and convoy slots for the warlords come from their lists in `sum-tr.txt` (for example, Maldrood: Vindicator, Strike Cruiser, Carrack, Customs Corvette; Corporate Sector: Liberator, Gladiator-I, Etti Lighter). I'll fill them during the build and check each type exists.

## 9. Build order

1. **Done (2026-11-30):** `public/js/game/sffactions.js` holds the table, the resolver (`fleetForFaction`, `pickShip`, `sfSource`, `sfIdentity`) and the offer check (`sfFactionOffer`); the base game is on it and battles play exactly as before (same seeds give the same results). Tested by `tools/test-sf-factions.mjs`.
2. Fighter archetypes and squadron sizes, then the base-game rosters re-slotted to 2/2/2/2.
3. FotR rows, then a scale/speed/damage/sound/hyperspace pass on every FotR hull in a slot.
4. TR main sides (New Republic, Empire), then the six warlords, with the same pass.
5. The mod test suite, and a balance run per mod (Deep Strike, plus the Fleet Battle audit).
6. Browser check of each mod's hulls: they draw, are to scale, and sound right.

## 10. Still to confirm with you

- The base-game stretches marked †. The main one: the Rebellion has no carrier, so a Nebulon-B stands in.
- How much capital variety to use. The default weighting is about two-thirds the iconic hull, one third the variant.

## 11. Added after the design

- **Empire at War Remake 4.0** (Workshop 1770851727) is a fourth source: Rebellion, Empire and Zann Consortium rows.
  Remake replaces the base game's unit files, so base-game rows can't be fielded intact under it.
- **Extra Fleet Battle slots:** `dreadnought` (battlecruisers and dreadnoughts, with `dreadnoughts: [fewest, most]`)
  and `heavy` (Fleet Battle's heavy lanes when they differ from `cruiser`).
- **Caps:** a slot entry may carry a third number, the most of that ship one side fields in a Fleet Battle.
- **Announcer:** each row names the base game's announcer whose lines it plays (`officer`: `RHD`, `EHD` or `UHD`).
- **Callsigns:** 16 per row, one for each AI pilot a Fleet Battle side can have.
- **Fleet Battle size:** 32 squadrons a side (16 in the advanced options), up to 16 human pilots a side.
