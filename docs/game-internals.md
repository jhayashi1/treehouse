# Oaken Tower Internals Reference

Empirical facts verified against **Oaken Tower** (`0.6.5.2`–`0.6.5.6`, GameMaker YYC x64 on Windows).

## Game Files on Disk

- **Executable**: `<SteamLibrary>\steamapps\common\Oaken Tower\oakenTower.exe`
  - Compiled with GameMaker YYC, so variable names live as NUL-terminated C strings inside the executable image (not in a `VARI` chunk of `data.win`).
- **Asset bundle**: `<SteamLibrary>\steamapps\common\Oaken Tower\data.win`
  - IFF `FORM` container with `OBJT` (object names, parent indices, sprite indices), `SPRT`, `TPAG`, `STRG`, `TXTR` (QOI texture pages, usually bzip2-compressed).
  - `SPRT` has no sprite named for shock damage. `spr_iconShockHit` looks the same as `spr_iconShock`; `spr_iconShock2` is the same cloud with a plus, and the app uses it for shock damage. What the game uses `spr_iconShock2` for is not verified.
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

## Window and room layout

- The game's window has the class `YYGameMakerYY`. It was borderless and filled a 1920x1080 screen at 100% scaling when measured; other display settings have not been looked at.
- The game is laid out in 1366x768: the default window size in `data.win` (`GEN8`, 60 and 64 bytes into the chunk's data) and the size of every room read, `rm_game` and `rm_gameShop` among them. An instance's `x`, `y` are in that space, so in a 16:9 window a point is scaled by the window's width / 1366. Unverified: what a window of another shape does.
- The `ROOM` chunk of `data.win` holds what is placed in each room. An instance was found as four 32-bit integers in a row: `x`, `y`, object index, instance id. These are starting places, and some objects start off screen (`obj_inventory` at y 857).
- The tower's slots are not in quite the same place in the shop as in a combat:

| Room | Player's columns (x) | Opponent's columns (x) | Rows (y) |
| --- | --- | --- | --- |
| `rm_game` (combat) | 165, 305 | 1060, 1200 | 237, 377, 517 |
| `rm_gameShop` | 159, 299 | none | 238, 378, 517 to 519 |

- The shelves, `obj_reroll`, `obj_freeze` and the sign that leaves the shop were not among the objects found in `rm_gameShop`.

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
  - `<stat>Temp`: in-fight temporary bonus for additive stats. **Outside combat, `<stat>Temp` is not always `0`**: special slots and some passive effects apply their bonus into `<stat>Temp` in the shop too (verified on Shield Slot putting `+25` in `shieldTemp`, Melee Slot putting its bonus in `damageTemp`, Magic Slot lowering `cooldownTemp`, and `stake` / `bloodPact` / `crimsonAmulet` / `handOfBlood` putting `+1` in `lifestealTemp`). Two exceptions hold the live value itself rather than a delta:
    - `cooldownTemp`: current cooldown (`=== cooldown` outside combat, divided by `speedup` while `incombat === 1`).
    - `chargesTemp`: current remaining charges (`=== charges` outside combat, counting down toward `0` as the item fires in combat).
- **Combat-log counters (`ITEM_COUNTERS`)**:
  `damageLog`, `triggersLog`, `critsLog`, `poisonLog`, `burnLog`, `bleedLog`, `bleedDamageLog`, `shockLog`, `shockDmgLog`, `shieldLog`, `healLog`, `goldLog`, `incomeLog`, `generatedLog`, `maxhpLog`, `cleansedLog`.
- **Types**: `typeArray` holds an item's types and `extraTypes` those it was given on top of its own. Each entry is a reference to a sprite: Ice Spear read `[1566, 1547]`, `spr_typeSpear` and `spr_typeFrosty` in `data.win`. From the variables the compiled handlers refer to (v0.6.5.6, the writing itself not watched): an essence, Rainbow Rod, Fairy Orb, Take My Spear and Home-Brew push the new type to both lists, a merge (`scr_merge`) carries `extraTypes` over, and Turnbound Ring writes the types it copies to `typeArray` alone. A filled `extraTypes` was read once from the running game, in a combat on day 9: an opponent's Rainbow Rod held vampire and goblin, and their Home-Brew holy. Unverified: one filled by an essence.
- **Neighbour arrows**: `buffTop`, `buffBot`, `buffLeft`, `buffRight` — indicate UI interaction arrows, NOT necessarily that the item grants stats to that neighbour.

## Rating

- `_obf_rating` during a **ranked** run is 100 below the rating the player came in with: the game takes a stake of 100 as the run starts and gives it back with the run's result on the end screen. Verified on four consecutive ranked runs, each starting exactly 100 below the previous run's final rating, and against the end screen's own "Rating Change". Casual runs leave the rating alone. The stake does not always come off before the run can be read: one run's first reading, taken 38 s before its first shop opened, still held the full rating (it was stored 100 above the rating the run before it ended on, and the game showed a change of -22 where the record gave -122). When the stake does come off has not been watched.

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
- It hits both sides at once, every 60 steps of the game's clock (`obj_ctrlTimer.steps`, 120 a second): half a second of the fight, a quarter of a second of real time at double speed. It is armed at step 1800 and lands its first hit at step 3400. Four hits of 2, then four of 4, and so on, doubling. What it has dealt to each side is `4 * (damage - 2) + dmgcounter * damage` (`src/shared/fatigue.ts`).
- Neither `totalDamage` nor `totalDamageEnemy` counts it.
- The object is destroyed as the combat ends. Of eight combats watched, in seven it was gone in the first reading after the combat with its last hit in no counter, and in one it was still live in that reading with the hit counted. A reader taking a reading every 8 ms never saw the count of the hit that ended a combat. That hit shows as health both sides lose at once: 32 each (28 to -4 and 16 to -16) after a count of 120, with neither damage total moving.
- `totalDamage` counts the poison the player deals (8 poison: the opponent's health down 8, the total up 8). `totalDamageEnemy` counts the burn and the shock the player takes (6 burn: health down 6, total up 6; 20 shock likewise) and the bleed (a total of 25,145 where the opponent's items logged 4,300 of damage and the bleed came to 17,682).
- `totalDamageEnemy` does not count the poison the player takes. In stored combats with no healing the health the player lost is that total plus the poison (25,145 + 792 = 25,937; 23,239 + 2,512 = 25,751; 1,523 + 751 + 152 of fatigue = 2,426), and a combat lost to poison alone had a total of 0.

## Encounters

- The characters offered stand until one is chosen. The chosen one's object goes at once; the other stood on for about a second each of the three times this was watched (1.1, 1.2 and 1.2 s), through the time the skills were up. A single character goes in the reading its skills appear.
- The two skills appear within 0.7 s of the choice and stay until one is taken. In the five encounters watched they were up for 0.3 to 0.5 s, which a reading every 0.3 s can miss.
- A character's `skill1Name` and `skill2Name` are in the order its skill objects are made (Chronomancer: "Request Potion", "Request Artifact", then `obj_requestPotion` and `obj_requestArtifact`). That is not always the order of `CHARACTERS` in `src/shared/encounters.ts`, so a name read from a character cannot be put to a key by its place.

## A combat's result

- Lives and trophies move when the game shows the result, not when the combat ends: 1.7, 1.9, 2.1, 2.1, 2.7, 2.9, 3.0, 4.9, 5.6, 6.2, 9.5 and 13.6 s after it in the twelve watched. The health bars and the damage totals go in that reading or up to 1.6 s later, and the day moves on about half a second after that.
- `obj_ctrlFight.win` or `.lose` is 1 from the reading the combat ends in. The app does not read it.
- When both sides fall the player wins. All ten such combats on record (days 1 to 4) brought a trophy and cost no life, including one the player ended at -243 against the opponent's -30.

## Status damage

- `totalBleedDmg`, `totalBurnDmg`, `totalPoisonDmg` and `totalShockDmg` on `obj_playerHp` and `obj_enemyHp` are what each status has dealt to that tower in the combat. The bars stand for two seconds or more after the combat with the final figures, which can be above the last ones read in it (burn 186 then 188, shock 280 then 300). The player's bar is then made anew and reads 0.

## Artillery Slot (`obj_slotArtillery`)

- `obj_slotArtillery` has only a `Create_0` event and no damage counter (`attachedSlot`, `team`, `name`, `text`, `counter`, `day_counter`). Across `oakenTower.exe`, no counter tracks Artillery Slot damage.
- A ranged item (`ranged === 1` on the item instance) in an Artillery Slot spawns transient `obj_artilleryProjectile` bolts (2 bolts, 10 base damage each) when it triggers. On impact, their damage — including any bonus damage from enemy Bleed stacks — is added directly to `totalDamage` without incrementing the item's `damageLog` or the enemy HP bar's `totalBleedDmg`. Verified across six combats of a live run (same 5 items had 0 uncredited damage before the slot, then 1,940 / 1,456 / 5,660 / 5,084 / 8,282 / 7,738 uncredited once Coldshot sat on it).
- Each bolt does 10 damage plus one for every Bleed stack on the tower it hits. In the two recorded combats with a shooter and no Bleed the uncredited damage is exactly 10 a bolt (22 bolts 220, 32 bolts 320). In the six with Bleed it is within a few percent of 10 plus the stacks 0.5 to 1 s after each trigger, on the combat's own clock, which is the bolts' flight.
- Bolts are not the only damage the game leaves unlogged: combats with Crimson Amulet, Rainbow Rod or Warhorn and no Artillery Slot have some too, from sources not identified.
- `totalDamage` goes on counting hits that land on a tower already at 0. In one combat it rose by 8,402 in the last reading while the opponent had 1,545 health left.
- `spr_iconBow` is the symbol the app uses for this damage. What the game uses it for is not verified.

## Shop

- A frozen offer has `freezeShop = 1` on its `obj_<item>Shop` instance. The freeze button (`obj_freeze`) sets it on every offer on the shelf at once.
- What a frozen shelf carries over is made anew the next day: in all 31 freezes on record the item was on the next day's first shelf under a new id and with `freezeShop` 0.
- A shop item dropped onto an occupied slot sells the item there and buys the new one. In the one such move read with its offers, the item sold was gone and the gold had moved by the sale less the price (25 - 60) in one reading, and the offer left the shelf and the new item arrived in the next, 0.3 s later. In two more, read without offers, the new item arrived 0.3 and 0.7 s after the gold.

## Max health

- `_obf_playermaxhp` rises in the same reading as the level that raises it (500 to 658 at level 2), and when a potion such as Holy Water is used. An item's `maxhpLog` counts the max health it added in the current fight; whether that outlasts the fight has not been verified.

## Shelves and what stands on them

- `obj_shelf` (y 258) and `obj_shelfSmall` (y 454) are live in every shop and have **no variables**: their instance's map pointer (`+0x08`) is 0. A scan that skips map-less instances never sees them.
- Shop offers stand about 45 px above a shelf (y around 212 and 409). A chest's or reward's choices are drawn at y around 320, between the shelves, beside `obj_chooseShop`.
- Some picks come up before the shop opens, with no shelf there: Rare Find (`perk24`) offers three Rare items on day 3 in all six runs with it on record. The Priest is there at the same time, and his skills came up only once an item was taken.

## Objects without variables

- An instance of an object that declares no variables has a map pointer (`+0x08`) of 0. Verified for `obj_ctrlMenu` (present only at the main menu), `obj_shelf`, `obj_shelfSmall`, `obj_ctrlCursor` and `obj_gotoTitle`. The reader keeps a map-less instance only for the names in `WITHOUT_VARIABLES` (`src/reader/session.ts`); add a name there before relying on such an object being seen.
- The `version` global read `0.6.5.2` while the game's own screens showed v0.6.5.6: it is not the version the player sees. Unverified what it tracks.

## Presents and chests

- `obj_bluePresent`, `obj_brownPresent`, `obj_goldPresent`, `obj_pinkPresent`, `obj_presentGreen`, `obj_purplePresent`, `obj_redPresent`, `obj_tealPresent` and `obj_treasureChest` descend from `obj_itemParent`, each with an `obj_<name>Shop` offer: they are bought like any item. Presents come to the shop after the encounter skill "Presents!" (`obj_presents`).
- A bought present is **not** among the player's items afterwards: no `obj_<colour>Present` instance is loaded between buying one and its choices coming up (watched for five presents). The treasure chest is different: it is held as an item in the pouch.
- Opening a present puts up three `obj_<item>Shop` choices off the shelves, at their list prices; a single free reward has a price of 0. The choices go in the same reading the one taken arrives, as a new item, a potion, or a merged copy with more stars. In 2 of 109 sets on record it arrived 0.7 s later.
- A star can be paid for without another copy. All 19 recorded upgrades that cost gold were on day 6 (15 gold) or day 9 (25 gold), with no shop open, and turned one copy into the same item with a star more; other copies stayed. What sells it has not been watched.
- A merge can be read in two halves: the copies are gone 0.3 to 0.7 s before the item they made is there. Seven of the merges on record were, and are stored as `lose` events and a `gain` with more stars.
- Presents opened in the order they were bought both times this was watched (purple, gold, gold; then brown, green), and the choices fit the present's colour. Unverified: whether the player can open them in another order. One extra set of choices followed three presents and is unexplained.
- An opened treasure chest leaves the player's items and what was in it arrives in the same reading (two Goblets and 28 gold when watched), with no choice.

## Endless

"Endless Mode" is a button on the end screen of a decided run. Watched once, on a run decided on day 13 with its tenth trophy and played on through days 14, 15 and 16, by a script that logged phase, day and gold four times a second:

- The `endScreen` flag stays set for the whole of it. Every reading between a shop and a combat showed the end screen where a normal day shows neither.
- The day moved from 13 to 14 behind the end screen, 2.7 s after it first showed and 5 s before the next shop opened. Whether that is the button being pressed or happens on every end screen was not told apart.
- Each endless day has a shop, which pays income as it opens (61 to 161 gold), and a combat, during which gold moves as in any other.
- Leaving it went straight to the menu: the next reading was out of a run.

Not watched: whether lives, trophies or the rating move in endless, whether the `endless` global is set by it, and what the game's own record of the run (`match1`) holds afterwards.
