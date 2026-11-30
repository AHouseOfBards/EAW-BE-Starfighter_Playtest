# Starfighter modes and mods: research and plan

Research date: 2026-11-30. Mods used: **Thrawn's Revenge 3.3** (Steam Workshop 1125571106) and **Fall of the Republic 1.4** (Workshop 1976399102). Both are installed in the Steam workshop folder.

Tools used (in the session scratchpad):
- `modscan.mjs`: checks which of our fleet types a mod still has, then runs each mode headless for 90 s.
- `modscan2.mjs`: lists, for each playable faction, what its stations' multiplayer build lists can field.
- `modprobe.mjs`: dumps the definition of one type.

## 1. What happens today when a mod is loaded

**No crash.** All three modes run under both mods. That is the only good news: the battles are broken in other ways.

| Mod | Side | What it fields in our modes |
|---|---|---|
| Thrawn's Revenge | New Republic ("Rebel") | A-wings and a Nebulon-B. No flagship, X-wings, Y-wings or B-wings, because the mod renamed or removed them. |
| Thrawn's Revenge | Empire | TIE Fighters, Interceptors and Defenders. No Star Destroyer, Victory or Acclamator. |
| Fall of the Republic | Confederacy ("Rebel") | **Nothing.** Every type in our REBEL fleet is gone from the mod. |
| Fall of the Republic | Republic ("Empire") | TIE Fighters only. Vanilla leftovers, no Republic ships. |

Why it breaks:

1. **Fleets are hard-coded vanilla type names.** `FACTION_FLEETS` in `starfighterfleets.js` names vanilla types. A missing type is skipped without any warning, so a side can end up with nothing.
2. **Faction to fleet matching is by name.** `fleetForFaction` checks whether the faction name contains `EMPIRE`. That gives the wrong fleet in several cases:
   - Thrawn's Revenge: `Zsinj_Empire` and `EmpireoftheHand` both get the vanilla Empire fleet.
   - Fall of the Republic: "Rebel" is the **Confederacy** and "Empire" is the **Republic**. The internal names keep the vanilla slots, but the content is a different war.
3. **The Hangar only lists types that exist** (`rosterForFaction`). Under Fall of the Republic the Confederacy pilot gets an empty Hangar, and `needsPick` never clears.
4. **Categories can't be trusted for roles.**
   - Fall of the Republic files the Venator and Providence as `Frigate`.
   - Thrawn's Revenge files the MC80 as `Frigate` with `Ship_Class capital`.
   - Our role logic (frigate, capital, flagship) and the AI target priorities read categories.
5. **Squadrons are bigger.** Mod squadrons list `Squadron_Units` on several lines: Thrawn's Revenge X-wings and Fall of the Republic ARC-170s fly **12 fighters**, against 3–7 in vanilla.
   - At 16 squadrons a side, Fleet Battle could have about 380 fighters instead of about 250.
   - That costs host CPU and network traffic: snapshots grow with the number of ships.
6. **Matching by name in other places.** Each of these falls back to generic behaviour, or silently does nothing, under a mod:
   - `shipscale.js SHIP_LENGTH_M`: real ship lengths.
   - `starfighterdefs.js`: hero afterburner classes and craft profiles.
   - The hero regex in `sim.js launch` (`/RED_SQUADRON|FALCON|SLAVE_I|VADER|IG-2000|HOUNDSTOOTH/`).
   - Fleet Battle command ships (`Home_One`, `Executor_Super_Star_Destroyer`).
   - `callsignsForFaction`.
7. **Wrapped types.**
   - Both mods list skirmish units as wrappers, such as `Skirmish_MC80` (a `Variant_Of_Existing_Type` of `MC80_Liberty`) and `X_Wing_Squadron_Buildable`.
   - Fall of the Republic adds `Flagship_*` spawner units (category `Wall`, 1 HP) and `*_Team` companies that are ground units.
   - Anything that picks ships from build lists has to see through these wrappers.

## 2. What the mods can field

The full lists are in `modunits-1125571106.json` and `modunits-1976399102.json` in the scratchpad. The highlights:

**Thrawn's Revenge** has 10 playable factions: Rebel = New Republic, Empire = Galactic Empire, Hutt Cartels, Eriadu Authority, Greater Maldrood, Pentastar, Zsinj's Empire, Corporate Sector, Hapes Consortium and Empire of the Hand.
- **New Republic**
  - Fighters: X-wing, A-wing, E-wing, Defender.
  - Bombers: B-wing, K-wing.
  - Ships: CR90, Corona, Quasar, MC30, MC40, MC80, Dauntless, Majestic, Nebula Star Destroyer, Endurance carrier, MC90, Home One type.
  - Heroes: Blue Squadron (Winger), Seer Squadron, Wild Karrde.
  - Station: `Skirmish_NR_Star_Base_1`.
- **Empire**
  - Fighters: TIE Fighter, Interceptor, Defender, Avenger, Hunter.
  - Bombers: TIE Bomber, Missile Boat.
  - Ships: Carrack, Lancer, Strike Cruiser, Victory I and II, Imperial I and II, Tector, Allegiance, Praetor II.
  - Heroes: 181st (Fel), Stele, Thrawn's Chimaera.
- The other eight factions each have 5–14 squadrons and about 25 ships, so all of them can field our modes.

**Fall of the Republic** has 3 playable factions: Rebel = Confederacy, Empire = Galactic Republic, Hutt Cartels.
- **Republic**
  - Fighters: ARC-170, Clone Z-95, V-wing, Eta-2, Delta-7, Torrent.
  - Bombers: BTL-B Y-wing, NTB-630.
  - Ships: CR90, DP20, Pelta, Arquitens, Acclamator I and II, Victory, Venator, Imperator, Tector, Secutor, Praetor I.
  - Heroes: Odd Ball's Squad Seven, Bravo Squadron, Jedi starfighters, Tarkin's Venator.
- **Confederacy**
  - Fighters: Vulture, Tri-Fighter, Belbullab-22, Mankvim, Nantex.
  - Bombers: Hyena.
  - Ships: Diamond, Hardcell, Munifex, C-9979, Munificent, Recusant, Captor, Providence, Bulwark, Lucrehulk, Subjugator.
  - Heroes: Grievous (Invisible Hand), Trench (Invincible).
- **Hutt Cartels**: 18 squadrons (Kimogila, Scurrg, Dunelizard and others) and about 20 ships.

## 3. Plan: mod protection (any mod)

The goal is that our modes never start in a broken state under any mod, and that they use what the mod has.

1. **Resolve a fleet from what the faction can field.** Add `resolveFleet(factionName)` and use it everywhere instead of `fleetForFaction`.
   - Use the vanilla or override fleet only when every type it names exists.
   - Otherwise build an **auto fleet** from the faction's station build lists (`Tactical_Buildable_Objects_Multiplayer`). Unwrap `Variant_Of_Existing_Type`, `Company_Units` and `_Buildable`, and drop `Flagship_*` spawners and ground `*_Team` and `*_Company` entries.
   - **Fighters and bombers**: a squadron's lead fighter has `Fighter` or `Bomber` in its categories. Torpedo-armed craft count as bombers.
   - **Ships**: rank by size. Use `Tactical_Health + Shield_Points` plus model length; never the category. The largest becomes the flagship or command ship, then capitals, frigates and cruisers by size band. The smallest anti-fighter ships become escorts.
   - **Heroes**: `Is_Named_Hero` squadrons and ships affiliated with the faction, using the `*_MP` skirmish variants where they exist.
   - **Deep Strike station**: `skirmishStation(faction)` and its upgrades.
   - **Hangar roster**: four free craft (fighters and a bomber), two elites (the next tier by cost), and two heroes. The names come from the game text (`Text_ID`).
2. **Check a mode is playable before it is offered.** `sfModeAvailable(kind, factionA, factionB)` needs, per side:
   - at least two fighter squadrons and one bomber;
   - one escort;
   - one flagship candidate;
   - for Deep Strike, a station or capital.

   If a side falls short, the menu and the multiplayer setup grey the mode out and give the reason. It must never start a half-empty battle.
3. **Replace name matching with data.**
   - Ship lengths: when a type has no entry in `SHIP_LENGTH_M`, take the length from the model bounds scaled by `Scale_Factor`.
   - Hero afterburner class and hero evasion: use `Is_Named_Hero` and `SpaceHero`.
   - Fleet Battle command ships: the largest resolved ship.
   - Callsigns: drawn from the faction's text, or a generic list.
4. **Scale with squadron size.** Count fighters, not squadrons.
   - Cap each side's AI fighters at the vanilla total for the mode. In Fleet Battle that means fewer AI squadrons when they hold 12.
   - Every human seat still gets a squadron.
5. **Tests.** Add a suite, `tools/test-starfighter-mods.mjs`, that runs each mode under every mod in `SWR_TEST_MOD`, or both installed mods. It checks four things:
   - Each side fields at least N ships of at least three kinds.
   - The Hangar has at least four entries.
   - A whole battle runs to its end.
   - Nothing vanilla is used that the mod has removed.
6. **Multiplayer.** The lobby already refuses a joiner whose game data differs (`data` fingerprint). The new hot-join path checks the same thing (`sfnet.js` `hello`).

## 4. Plan: mod support for Thrawn's Revenge and Fall of the Republic

On top of the automatic fleets, add a hand-written **override file per mod**: `public/data/sfmods/<workshop-id>.json`, keyed by faction. Each file sets:
- per faction: flagship, light and heavy frigate, escort, raider, cruiser, command ship, station, AI fighters and bombers, and the Hangar roster (name, role, description, BP tier, hero or elite);
- callsigns;
- optional per-mode tweaks: squadrons per side, ticket counts, Deep Strike target choices, and the ship-length table for the mod's hulls.

The draft picks below come from the scan. The exact type names must be checked against the mod, and they should be the unwrapped types, not the `Skirmish_` wrappers:

| Mod / faction | Flagship | Frigates | Escort | Fighters | Bombers | Heroes |
|---|---|---|---|---|---|---|
| Thrawn's Revenge / New Republic | MC80 Liberty | Nebulon-B, MC40, Dauntless (heavy) | CR90 or Corona | X-wing, A-wing, E-wing | B-wing, K-wing | Blue Squadron, Wild Karrde |
| Thrawn's Revenge / Empire | Imperial II SD | Victory II, Strike Cruiser | Lancer, Carrack | TIE Fighter, Interceptor, Avenger | TIE Bomber, Missile Boat | 181st (Fel), Stele's 181st |
| Fall of the Republic / Republic | Venator | Acclamator II, Arquitens | Pelta, CR90, DP20 | ARC-170, V-wing, Z-95 | BTL-B Y-wing, NTB-630 | Squad Seven, Bravo Squadron |
| Fall of the Republic / Confederacy | Providence | Munificent, Recusant | Diamond, Hardcell | Vulture, Tri-Fighter, Belbullab-22 | Hyena | Grievous's Invisible Hand, Trench |

Command ships for Fleet Battle:
- Thrawn's Revenge: Home One type and MC90 for the New Republic; Allegiance and Praetor II for the Empire.
- Fall of the Republic: Praetor I for the Republic; Lucrehulk and Subjugator for the Confederacy.

**Loading.** At game data load, look up the active mod's workshop id or `modinfo.json` name, and merge its override over the automatic fleet. If the override names a type the mod doesn't have, fall back to the automatic pick for that slot and log it.

**Order of work:**
1. `resolveFleet` and the automatic fleets, so every mod works.
2. The availability check and the mod test suite.
3. Data-driven lengths, heroes and callsigns.
4. Fighter-count scaling for 12-fighter squadrons.
5. The two override files, checked in game under each mod.
6. Optional per-mode tweaks.

## 5. Open questions for the user

- **Thrawn's Revenge factions.** Should all 10 playable factions be offered in the Starfighter modes, or only the two main sides plus a few picks? All 10 pass the field check.
- **Hero lists.** Both mods have many named heroes. Which ones should be our Hangar's two heroes per faction? The draft picks the best-known fighter aces.
- **Big squadrons.** Should 12-fighter mod squadrons keep their full size, which means fewer AI squadrons a side, or be cut to vanilla wing sizes?
