# Oaken Tower Internals Reference

Empirical facts verified against **Oaken Tower** (`0.6.5.2`–`0.6.5.6`, GameMaker YYC x64 on Windows).

## Game Files on Disk

- **Executable**: `<SteamLibrary>\steamapps\common\Oaken Tower\oakenTower.exe`
  - Compiled with GameMaker YYC, so variable names live as NUL-terminated C strings inside the executable image (not in a `VARI` chunk of `data.win`).
- **Asset bundle**: `<SteamLibrary>\steamapps\common\Oaken Tower\data.win`
  - IFF `FORM` container with `OBJT` (object names, parent indices, sprite indices), `SPRT`, `TPAG`, `STRG`, `TXTR` (QOI texture pages, usually bzip2-compressed).
- **Localization & item text**: `<SteamLibrary>\steamapps\common\Oaken Tower\locales\en.json`
  - Contains `item`, `potions`, and `encounters` maps keyed by snake_case display names (e.g., `hunter_s_tome`, `diamond_axe`).
  - Note: some internal object names differ from display names (e.g., `obj_twinfangs` is displayed as **Cutlass**).
- **Save file**: `%LOCALAPPDATA%\autoWeapons\otSave.ini`
  - Rewritten wholesale by the game; contains encoded match history entries (`match1`, etc.).

## Instance Memory Layout (`src/reader/session.ts`)

| Offset | Field | Notes |
| --- | --- | --- |
| `0x08` | Var map pointer | GameMaker instance variable map |
| `0xB0` | Flags (`uint32`) | `FLAG_LIVE = 0x400` distinguishes live instances from destroyed/spare copies |
| `0xB4` | Instance ID (`uint32`) | Monotonic `100_000`..`100_000_000` |
| `0xB8` | Object index (`uint32`) | Index into `data.win` `OBJT` table |
| `0xEC` / `0xF0` | `x`, `y` (`float32`) | Screen draw position (used to distinguish shelf offers from chest rewards and map special slots) |

## Object Hierarchies

| Parent Object | What it represents |
| --- | --- |
| `obj_itemParent` (has `damageLog`) | Equipped tower items (slots `1..6` player, `7..12` opponent) and pouch items (negative slots) |
| `obj_potionParent` | 81 potions & consumables (vials, elixirs, shards, candies, essences, tonics) |
| `obj_shopItemParent` (`obj_<key>Shop`) | Shop shelf offers (near `obj_shelf` / `obj_shelfSmall` by Y position) and chest/reward picks (elsewhere) |
| `obj_encounterParent` | Encounter characters offered |
| `obj_encounterSkillParent` | Encounter skills offered after choosing a character |
| `obj_slotParent` | Special tower slots (e.g., `obj_slotNight`, `obj_slotShield`) |
| `obj_avatarGame` | Side avatar carrying real opponent name (`team === 2` → `name`) |
| `obj_suddenDeath` | Fatigue controller (`start === 1`, `damage`, `dmgcounter`) |
| `obj_reroll` | Shop reroll button (`price`, `rolls`) |
| `obj_ctrlGame` / `obj_ctrlMenu` | Run vs menu presence (note `obj_ctrlGame` briefly unloads during battle prep) |

## Key Globals

- **XOR-masked (`_obf_<name>` + `_xor_key`)**:
  `gold`, `trophies`, `lives`, `day`, `income`, `level`, `playerxp`, `playermaxxp`, `luck`, `playermaxhp`, `rating`
- **Plain globals**:
  - `incombat`, `shopOpen`, `endScreen`, `speedup` (`1` or `2`)
  - `totalDamage`, `totalDamageEnemy`
  - `totalEnemyRating` (cumulative sum of opponents' ratings faced so far in the run; average = `round(totalEnemyRating / day)`)
  - `packs` (array of `obj_type*` object refs), `perkSelected` (numeric index → `perk<N>`)
  - `match1` (newest encoded match record, populated on end screen / menu)
  - `enemyString` (the opponent's record, see below)
- **Known decoys (do NOT use)**:
  - `enemy_fake_name` — unused placeholder
  - `enemyStatsJson` and `enemyEncounterJson` — the player's own record, set as each combat starts: one name and one perk all run while the opponents change, and no `steamId`. `enemySlotBuffJson` is set with them and was `{}` whenever it was read.

## Item Variables

- **Stats (`ITEM_STATS`)**: `damage`, `crit`, `shield`, `heal`, `poison`, `burn`, `bleed`, `shock`, `multicast`, `cooldown`, `charges`, `lifesteal`, `haste`, `slow`
  - `<stat>`: permanent value
  - `<stat>Orig`: printed base value
  - `<stat>Temp`: in-fight temporary bonus (`0` outside combat) for additive stats. Two exceptions hold the live value itself rather than a delta:
    - `cooldownTemp`: current cooldown (`=== cooldown` outside combat, divided by `speedup` while `incombat === 1`).
    - `chargesTemp`: current remaining charges (`=== charges` outside combat, counting down toward `0` as the item fires in combat).
- **Combat-log counters (`ITEM_COUNTERS`)**:
  `damageLog`, `triggersLog`, `critsLog`, `poisonLog`, `burnLog`, `bleedLog`, `bleedDamageLog`, `shockLog`, `shockDmgLog`, `shieldLog`, `healLog`, `goldLog`, `incomeLog`, `generatedLog`, `maxhpLog`, `cleansedLog`.
- **Neighbour arrows**: `buffTop`, `buffBot`, `buffLeft`, `buffRight` — indicate UI interaction arrows, NOT necessarily that the item grants stats to that neighbour.

## Rating

- `_obf_rating` during a **ranked** run is 100 below the rating the player came in with: the game takes a stake of 100 as the run starts and gives it back with the run's result on the end screen. Verified on four consecutive ranked runs, each starting exactly 100 below the previous run's final rating, and against the end screen's own "Rating Change". Casual runs leave the rating alone.

## The opponent's record (`enemyString`)

Watched through two runs, 24 combats, on v0.6.5.6, beside what the reader already shows of the opponent.

- The global `enemyString` is plain JSON, 650 bytes on day 1 to 2 KB with a full tower. It is not encoded like the save file's records. Every number in it is written as text (`"3.30"`).
- Its keys:
  - `"1"` to `"6"`: the item in each tower slot in use, with `item` (`obj_hook`), `slot`, `triple` (stars), `price`, `rotation` (0 in every combat watched) and twelve stats under the names in `ITEM_STATS`. It has no `haste` or `slow`, and no pouch items. `price` is not the `price` read off the opponent's item in the combat: the two agree without stars, and with stars the record's is usually two or four times as much (140 against 35), though not always (45 against 30). Unverified what it counts.
  - `encounters`: day to picture. Day 1 is the perk (`spr_perk22`), the rest are the skills taken, named as the save record names them (`spr_restoration`).
  - `slotBuffs`: `slot1` to `slot6` to the special slot's object (`obj_slotTime`).
  - `statistics`: `maxhp`, `day`, and `dps_3`, `dps_6`, `dps_9`, `dps_12`, `dps_final`. Unverified what each of these measures.
  - `stats`: `name`, `rating`, `level`, `maxhp`, `day`, `trophies`, `lives`, `gold`, `income`, `luck`, `shockdmg`, the cosmetic `avatar`, `title` and `towerskin`, `rank` and `miriel` (meaning unverified), and **`steamId`**, the opponent's Steam account id.
  - It has no packs.
- **The Steam id is never read out.** `src/reader/opponent.ts` builds what the app keeps field by field from the names above; the record's text is not logged, stored or sent anywhere. Do the same in any script: delete `stats.steamId` before looking at a parsed record, and print keys and types, not values.
- It is the opponent on screen: in every combat `stats.name` was the name on `obj_avatarGame` (team 2), `stats.maxhp` the opponent's bar at the first reading, `stats.rating` the step in `totalEnemyRating`, each item the same object and stars as the opponent's item in slot + 6 (the opponent's tower is 7 to 12 in a combat), and `slotBuffs` the opponent's special slots.
- An item's stats in the record are the ones it had **before the combat**, in the reader's units (cooldown in seconds). Where the first reading in combat differed, the item had already gained something: +15 crit on the three items beside a Spyglass, with the item's lasting value already raised.
- When it is set: it is there in the first reading of day 1, before the first shop, and holds the day's opponent through the shop, the combat and the result. So during a shop it is the **next** opponent, whom the game has not shown yet. It is replaced within a reading of the opponent leaving the screen, sometimes a reading before, sometimes empty for one reading in between, and a reading before the day moves on. It is empty on the end screen and at the menu.
- The game put one record's text at an address an earlier record had used, with another length. An address alone does not say the record is the same one.
- `enemyString2` stayed empty (solo runs). Unverified: a record whose name is not plain ASCII (the string's length is taken to be in bytes), the Oak, duos.

## Fatigue (`obj_suddenDeath`)

- `start` becomes `1` when fatigue is armed; `damage` is the size of the next hit and `dmgcounter` how many of that size have landed.
- It hits both sides at once, about once a second of fight time: four hits of 2, then four of 4, and so on, doubling. What it has dealt to each side is `4 * (damage - 2) + dmgcounter * damage` (`src/reader/fatigue.ts`).
- Neither `totalDamage` nor `totalDamageEnemy` counts it.

## Shop

- A frozen offer has `freezeShop = 1` on its `obj_<item>Shop` instance. The freeze button (`obj_freeze`) sets it on every offer on the shelf at once.

## Max health

- `_obf_playermaxhp` rises in the same reading as the level that raises it (500 to 658 at level 2), and when a potion such as Holy Water is used. An item's `maxhpLog` counts the max health it added in the current fight; whether that outlasts the fight has not been verified.

## Shelves and what stands on them

- `obj_shelf` (y 258) and `obj_shelfSmall` (y 454) are live in every shop and have **no variables**: their instance's map pointer (`+0x08`) is 0. A scan that skips map-less instances never sees them.
- Shop offers stand about 45 px above a shelf (y around 212 and 409). A chest's or reward's choices are drawn at y around 320, between the shelves, beside `obj_chooseShop`.

## Objects without variables

- An instance of an object that declares no variables has a map pointer (`+0x08`) of 0. Verified for `obj_ctrlMenu` (present only at the main menu), `obj_shelf`, `obj_shelfSmall`, `obj_ctrlCursor` and `obj_gotoTitle`. The reader keeps a map-less instance only for the names in `WITHOUT_VARIABLES` (`src/reader/session.ts`); add a name there before relying on such an object being seen.
- The `version` global read `0.6.5.2` while the game's own screens showed v0.6.5.6: it is not the version the player sees. Unverified what it tracks.

## Presents and chests

- `obj_bluePresent`, `obj_brownPresent`, `obj_goldPresent`, `obj_pinkPresent`, `obj_presentGreen`, `obj_purplePresent`, `obj_redPresent`, `obj_tealPresent` and `obj_treasureChest` descend from `obj_itemParent`, each with an `obj_<name>Shop` offer: they are bought and held like any item. Presents come to the shop after the encounter skill "Presents!" (`obj_presents`).
- A bought present is **not** among the player's items afterwards: no `obj_<colour>Present` instance is loaded between buying one and its choices coming up (watched for five presents). The treasure chest is different: it is held as an item in the pouch.
- Opening a present puts up three `obj_<item>Shop` choices off the shelves, at their list prices; a single free reward has a price of 0. The choices go in the same reading the one taken arrives, as a new item, a potion, or a merged copy with more stars.
- Presents opened in the order they were bought both times this was watched (purple, gold, gold; then brown, green), and the choices fit the present's colour. Unverified: whether the player can open them in another order. One extra set of choices followed three presents and is unexplained.
- An opened treasure chest leaves the player's items and what was in it arrives in the same reading (two Goblets and 28 gold when watched), with no choice.
