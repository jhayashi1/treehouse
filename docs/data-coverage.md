# Data Coverage

What Oaken Tower knows about a run, what Treehouse keeps of it, and what is lost. The game keeps only a run's final build, so anything not captured while a run is played cannot be recovered.

Last audited 2026-12-23 at commit `891548d`, against game v0.6.5.6 (Steam build 26700742), the owner's database (15 live runs, 186 recorded combats) and a running game watched through the end of one ranked run and the first nine days of the next. Update this file in the same commit as a change to `src/reader/`, `src/main/recorder/` or `src/main/db.ts`; the last section says how to check it again.

Status:

- **Stored**: captured and kept.
- **Dropped**: the reader has it in `Sample`, and no table or screen holds it. Since raw readings are kept (gap 1), it is still in the run's readings and can be read back from them, for runs recorded from then on.
- **Not read**: the game has it, the reader does not look.
- **Lossy**: stored summed, last value only, or too coarsely to rebuild.

"Save" means the game's own match record. Its JSON is kept whole in `save_matches.json`, so a field listed as "in the save" can be read out later, but only as it stood when the run ended.

## Wrong or missing right now

Defects at `891548d`, with evidence. None needs new game knowledge to fix.

| # | What happens | Evidence | Past data |
| --- | --- | --- | --- |
| 1 | **Fixed** in `fix(recorder): count fatigue's last hits` (decision 33). Fatigue was short by its last hit or two. `session.ts` read it only while `phase === 'combat'`, and the game destroys `obj_suddenDeath` as the combat ends. | Fatigue can be worked out from health lost where one side healed and shielded nothing. Of 48 combats with fatigue that settles 37: 8 are exact, 26 are one hit short, 3 are two short. | Not repaired: repairable for those 37. For the rest the stored figure is a floor. |
| 2 | **Fixed** in `fix(recorder): keep status damage's last ticks`. Status damage (`fights.dots`) missed the last ticks. `stepFight` merged item counters and totals from the readings after combat, but not `dots`. | In 7 of 14 combats with bleed, the stored bleed is below the items' own `bleedDamageLog` (33,369 against 38,047 in all). | Not repaired. Bleed and shock repairable from `fight_items.counters`. Player-dealt poison and burn roughly, from the total. Poison taken: no. |
| 3 | **Fixed** in `fix(recorder): follow trophies for a double fall` (decision 34). A combat in which both sides fall could be stored as a loss when it was a win. The game can take over 5 s to move trophies (6.2 and 8.5 s seen), `RESULT_WAIT_MS` was 5 s, and `resultByHp` checked the player's health first. | Run 15 day 1 and run 29 day 3: both sides at or below 0, stored `loss`, no life lost, and each run has one more trophy than recorded wins. The other 8 double falls are stored as wins. | Repaired by the migration `REPAIR_DOUBLE_FALLS`: those two combats and no other. |
| 4 | **Fixed** in `fix(db): keep a new run out of one left early` (decision 35), except for two runs with the same mode, packs and starting rating. A run left early was merged with the next one. `startRun` rejoined any unfinished run of the same mode within 12 hours whose day and trophies were not ahead, and did not compare packs. | Reproduced with an in-memory database: leave a run on day 1, start another, and the second is written into the first's row with the first's packs and starting rating. Not seen in the real data yet. | Merged rows cannot be split reliably. |
| 5 | **Fixed** in `fix(recorder): pair a sale with a late purchase` (decision 38). A sale and a purchase in one reading were stored as `lose` + `gold` + `gain` when the bought offer left the shelf a reading after the gold. | Run 28 day 13: Ice Spear sold and Lost Fragment (60) bought became `lose iceSpear`, `gold -35`, `gain lostFragment`. | Not repaired: repairable from `snapshots` (offers carry id and price). |
| 6 | `runs.game_version` is wrong or empty. The `version` global says 0.6.5.2 while the game draws v0.6.5.6, and it is read once, at attach, before it may be set. | 12 live runs say 0.6.5.2; 3 live runs (17, 20, 23) are NULL. `v0.6.5.6` is a literal in the draw code of `obj_ctrlGame` and `obj_ctrlMenu`. | Repairable by date: the installed build dates from 2026-11-16. |
| 7 | `fights.fight_ms` runs long. It is wall time times the speed setting, but the game drops frames. | Against the game's own clock (`obj_ctrlTimer.steps`, 120 a second) over the same readings: 18.7 s for 16.7, 14.0 for 13.1, 5.9 for 4.4, 7.8 for 6.7. Damage a second is understated by the same share. | No. |
| 8 | **Fixed** in `fix(run): count poison in the damage taken` (decision 36), where it is shown; the column stays the game's figure. `fights.total_damage_enemy` leaves out poison. The game's `totalDamageEnemy` never counts it (`totalDamage` does count the player's). | In 16 of 21 combats where the player took poison the total is below the sum of its parts with poison, and in none without it. Run 25 day 11: total 0, poison 23,745. | Corrected as shown, with no migration, for every combat that has `dots`. |
| 9 | **Fixed** in `fix(recorder): record an encounter picked fast` (decision 37). An encounter picked quickly was not stored at all. The skills can stand for as little as 0.3 s and a reading is taken every 0.3 s. | Run 29 has no `encounter` for days 3 and 6. A second reader saw each pair in one reading only, and the three stored ones in two. Runs 16 to 28 miss none. That the app's reading fell between is inferred. | Not repaired: the skill taken comes with the save record, the characters do not. |
| 10 | A `choice` never names the present it came from. `reduce.ts` looks for a present leaving the player's items, but a bought present is never one of them: it becomes an `obj_tripleChest`. | Run 29 day 9: five presents bought and opened, none ever in `Sample.items`. A treasure chest is an item, but selling it gives goblets, not a choice. | From the `buy` events, roughly. |

Builds before `891548d` also stored a chest's choices as shop offers (45 items in runs 13, 15, 16 and 28), which inflates "offered" in pick rates. They can be told apart in `snapshots`: offers that join a shelf which keeps two or more of its own, with no gold spent. Builds between `682969b` and `891548d` stored nothing: run 29 lost seven sets that way, because the app was started before the newer build.

## Run

| Context | Status | Where, evidence |
| --- | --- | --- |
| Mode | Stored | `describeMode` to `runs.mode`. Custom matches (`custom`) count as casual. 12 save-only runs are `unknown`: the save does not say. |
| Perk | Stored | `runs.perk`. The first reading still holds the last run's perk; `saveProgress` corrects it within 2 s. |
| Perks it was drawn from | Not read | Globals `perkArray1`-`perkArray4`: the loadout of four, one of which the game assigns. Also in `otSave.ini` `[perks]`. |
| Packs | Stored | `runs.packs`. `missing_packs` is the rest of the 14. |
| Whether packs or perk were random | Not read | `random_packs`. The game's text gives +20% rating for each. |
| Rating before | Stored | Read value plus `RANKED_STAKE`. The player's `obj_avatarGame.rating` holds the unstaked figure all run (6676 while `_obf_rating` was 6576). |
| Rating after | Stored | `updateRating` on the end screen. Lost if the app is closed then. |
| Rating change and average opponent as the game states them | Not read | `obj_ctrlWin.ratingchange`, `obj_ctrlWin.avg_enemy` (20 and 8440; stored average 8439). |
| Start, end | Stored | `started_at`, `ended_at`. Save-only runs have a date only. |
| How it ended | Stored | `complete`, `conceded`, trophies, lives. An abandoned run is `complete = 0`. |
| Combats after the run is decided (Oak) | Dropped | `reduce` ignores readings once `ended`, by design (tested). The Oak record is only kept by the game, as `stat_damage_record`. Playing on in endless is recorded: see Endless. |
| What was missed while closed | Stored | From decision 46, `run_marks` says where the record begins, where the run was left and where it was picked up again, with what was last on record before. Earlier runs: `first_day` shows a late start and a gap in the middle is not marked (run 25 has no day 1 combat and `first_day = 1`). |
| Run finished while the app was closed | Lossy | The live half stays `complete = 0` and the save record becomes a second run. `findUnlinkedLiveRun` wants a finished one. Both halves are kept. |
| Endless | Stored | A decided run that is played on keeps its days, events and combats under the same run from `runs.endless_from` on (decision 41). Watched on one run; the days of that run itself were not recorded. |
| Duos | Not read | The partner's tower (`obj_syncItem*`, `teammateString`), passes and shared lives. `_obf_duos_rating` is not read, so a duos run would store the solo rating. |

## Economy

| Context | Status | Where, evidence |
| --- | --- | --- |
| Gold over time | Stored | `snapshots.gold`, one row per change outside combat. |
| Gold made in combat | Lossy | Only as each item's `goldLog`. Together with the events it accounts for `gold_gained` to within 5 in every run. |
| Income | Lossy | `runs.income` is the last value; `snapshots.data` has it at each snapshot from decision 45. The daily payment is an `income` event, but any gain within 3 s of a new day is called income too (45 gold from Miriel in run 28). |
| Purchases | Stored | `buy` events, checked against offers. 28 spends (818 of 18,811 gold) have no named cause. |
| Price, sale | Stored | On the offers in `snapshots`; the `buy` event has the price paid. |
| Sells | Stored | `sell` with the gold received. A swap whose purchase shows up to a second late is still told as a purchase and a sale (decision 38). |
| Rerolls | Lossy | Paid ones with their cost. Free and lucky ones look alike: `reroll.free` and `reroll.lucky` are read and dropped. |
| Which lucky roll it was | Not read | `obj_reroll.text` holds the result as the game words it ("Shop contains a random tailored build."), one of 36 in the text file. |
| Luck | Stored | In `snapshots.data` from decision 45. Earlier runs: final value in the save. |
| Level | Stored | `level` events with the gold spent in that reading. |
| Experience, and gold spent on it short of a level | Lossy | `xp` and `xpMax` are in `snapshots.data` from decision 45. Partial training still shows as unnamed `gold`. |
| Offers | Stored | `offer` events and `snapshots.offers` with rarity, price, sale and frozen. None were recorded for runs 17-27. |
| Stat bonus on an offer | Not read | `bonusMulticast`, `bonusBurn`, `three_copies` and others, set by some lucky rolls. |
| Freezing | Stored | `freeze` events since `682969b`. |
| What a frozen shelf carried over | Lossy | The game makes the offers anew: new ids, `freezeShop` 0. They are logged as fresh offers, so each frozen item counts twice in "offered". Pair them with the day before's `freeze` events, or read `frozenUnits`. |
| Shop size | Stored | Count of offers in the day's first snapshot. |
| What could have been offered | Not read | `itemPool*` and `itemsCommon` to `itemsLegendary`. |

## Items

| Context | Status | Where, evidence |
| --- | --- | --- |
| Tower and pouch, both sides, each combat | Stored | `fight_items`. All pouch items have slot -2. |
| Player's positions between combats | Stored | `snapshots.items` (id, slot, stars). |
| Stars, merges | Stored | `upgrade` events, `stars`. |
| Stats before, lasting, in combat | Stored | `fight_items.stats`. Null before run 20, `lasting` only from run 28. Nothing between combats. |
| Printed stats | Dropped | `LiveItem.base`. |
| Item price, rarity in a combat | Dropped | `LiveItem.price`, `.rarity`. Final prices are in `final_build_items`. |
| Types added to an item | Stored | `extraTypes` as `addedTypes`, in `fight_items.stats` and `snapshots.items` from decision 48. Earlier runs: no, not in their raw readings or the save either. The types Turnbound Ring copies are not in `extraTypes` and are not read. |
| Special slots, both towers | Lossy | The opponent's are in `fights.opponent` since the commit that added it. The player's are dropped: `Sample.slots` drives the Live page and is stored nowhere. The save has the player's final ones (`slot2: obj_slotNight`). |
| Neighbour effects | Dropped | `LiveItem.buffs`. Can be rebuilt from slots and `GIVEN_STATS`. |
| Rotation (Packing Lesson) | Lossy | The opponent's is in `fights.opponent` (0 in every combat watched). The player's item `rotation` is not read; it is in the save. |
| Items generated or copied | Lossy | `gain` with no source: about 120 on record. `generatedLog` counts how many an item made, not which. |
| Transformed (Morph, Wild Slot, Wild Magic) | Lossy | Appears as `lose` and `gain`. |
| Potions bought and used | Stored | `buy`, `use`. |
| Potions held, or given for free | Dropped | `Sample.potions` is compared between readings and not stored. A potion that arrives without gold leaves no event (Holy Water, run 28 day 14). |
| Potion's target | Lossy | Inferred from the one item whose stats changed (decision 23), or, from decision 48, types changed, so potions that change neither (Morph, Mirror Elixir, Appearance, Gold Plating) have none. The game does keep it: the global `lastItemPotion` is the instance id of the last item a potion was used on. Matched three times: Flask of Venom on Ice Spear, Potion of Appearence on Frozen Orb, Jungleblood on Hook (where the inferred target agreed). |
| Chest and present choices | Stored | `choice` events since `891548d`. Replaying a capture of run 29 gives all seven sets (two merge chests, five from presents) with the right one marked. |
| Where a choice came from | Not read | Defect 10. `obj_tripleChest.rarity`, then `obj_tripleSpawner.rarity` while the choices stand, says it: `purplePresent` for a present, `Legendary` for a merge. |

## Combats

| Context | Status | Where, evidence |
| --- | --- | --- |
| Opponent name, result, lives after | Stored | `fights`, `snapshots.data.lives`. The result follows lives and trophies, and the health bars only when neither moves (decision 34). The game sets `obj_ctrlFight.win` or `.lose` in the reading the combat ends. |
| Trophies after each | Stored | In `snapshots.data` from decision 45. Earlier runs: rebuilt from results. |
| Item counters | Stored | All 16 `*Log` variables the game has are read. |
| Damage and status totals | Stored | Final figures from the readings just after combat. `total_damage_enemy` is the game's own and leaves out the poison the player took, which is in `dots` and is added where damage is shown (decision 36). |
| Blocked and healed by each side | Not read | `totalDefense`, `totalDefenseEnemy`. Items' `shieldLog` and `healLog` cover most of it. |
| Fatigue | Stored | The game's count, plus the hits after the last reading in combat where the health both sides lost shows them (`fatigueAtEnd`); otherwise a floor. Combats stored before that fix are a hit or two short (defect 1). |
| Health at the end | Stored | `player_hp_end`, `enemy_hp_end`. `obj_ctrlFight.rememberHpPlayer` and `.rememberHpEnemy` are the exact figures. |
| Max health changes in combat | Lossy | Last value per side; items' `maxhpLog`. Between combats the player's is in `snapshots.data` from decision 45. |
| Length | Lossy | Defect 7. The first reading of a combat already has 1 to 1.8 s on the game's clock. |
| Speed setting | Lossy | Folded into `fight_ms`. |
| Course of the combat (health, damage and stacks over time) | Dropped | Read about three times a second, only the end is kept. |
| Status stacks and shield at a moment | Not read | `poison`, `burn`, `bleed`, `shock`, `shield` on `obj_playerHp` and `obj_enemyHp`. |
| The game's own damage per second | Not read | `obj_ctrlTimer.dps_3` to `.dps_12`, both sides. Derivable from a stored course. |
| Shock damage per stack | Lossy | `_obf_shockdmg`, `enemyShockDmg` (20 at the start; raised by Thunder Potion, Storm items and a perk) are not read. The opponent's record has `shockdmg`, kept in `fights.opponent`. Player's final value in the save. |

## Choices

| Context | Status | Where, evidence |
| --- | --- | --- |
| Encounter characters offered | Dropped | Days 4, 6 and 9 offer two characters (three with the Gathering perk) and only the chosen one is stored, by name: in run 29 Katya lost to the Pirate on day 4 and Granny to the Chronomancer on day 6, and neither is on record. |
| Skills offered | Stored | `encounter` event options with key, name and text. Where the skills were not read, the chosen character's two from `encounters.ts`, or none when the chosen one could not be told (decision 37). |
| Skill taken | Lossy | Only from the save record, matched by key after the run (`markPicked`). A run without one never learns it. The game has it live, by day, in `enemyEncounterJson` (the player's own, despite the name; brought up to date as the shop closes) and at once as `obj_buffIconParent` icons (`day`, `name`, `text`). Those are the player's only while the shop is open; in combat they are the opponent's. It uses picture names: `spr_restoration` is Blessing. |
| Perk and pack selection | See Run | The game assigns the perk; there is nothing to pick between beyond the loadout. |
| King Midas's blessings | Unverified | Objects `obj_midasBlessing*` are encounter skills, so the pair should be read as skills. None on record in 80 encounters. |
| Wheel, fruit game | Lossy | Show as unnamed gold (`obj_wheel`, `obj_ctrl_fruit_game`). Katya's game wrote 20 separate `gold` events in runs 18, 20 and 22. |

## Opponents

| Context | Status | Where, evidence |
| --- | --- | --- |
| Name, tower, stars, item stats | Stored | `fights`, `fight_items`. |
| Stats before the combat | Stored | Since the commit that added `fights.opponent` (2026-12-23): an opponent's item takes `before` from their record. Earlier combats have the first reading in combat. The record has no haste or slow; those stay as first read. |
| Rating | Stored | Since that commit, in `fights.opponent`. Earlier runs have only the run's average. |
| Perk, encounters by day, slot buffs, level, income, luck, lives, trophies, gold, max health, shock damage, damage per second | Stored | Since that commit, in `fights.opponent` (JSON, about 1.5 KB a combat), from the global `enemyString` (`docs/game-internals.md`, decision 42). Earlier combats: no. |
| Item price and rotation as the record has them | Stored | In `fights.opponent`. The record's price is not the one read off the item. |
| Avatar, title, tower skin, `rank`, `miriel` | Not read | In the record, left out on purpose: cosmetic, or of unverified meaning. |
| The next opponent, during the shop | Not read, on purpose | The game has the record a shop early. The reader gives it out only while that opponent is on screen. |
| Packs | Not in the game's record | The record has none. |

`enemyString` also holds the opponent's `steamId`. `src/reader/opponent.ts` takes fields from it one by one, by name, and that one is never stored, logged or sent anywhere; `opponent.test.ts` and `db-opponent.test.ts` hold it to that.

## Timing and sampling

- A reading is taken every 300 ms plus about 15 ms of scanning. Actions closer together than that land in one reading; the reducer tells most apart by price and offer. Of 1,320 stored shop steps, one had a gold change that did not match the offers that left.
- Between full scans (8 s, or a change of phase) only memory that already held instances is searched. Compared with 99 full scans over run 29, the narrow scan missed only a button and particles, except as a phase changed, when a full scan follows by design.
- The run's controller unloads for about 0.7 s before each combat. The player's items stay readable through it.
- The end screen can be up for 2 s (seen). The rating change was already there in its first reading.
- Restarting the app rejoins the run. What happened in between is lost, and from decision 46 marked: the `rejoined` mark in `run_marks` has the last time and day on record before it.

## Game updates

| Change in the game | What happens | Noticed? |
| --- | --- | --- |
| New item, potion, special slot or perk | Works: found by descent in `data.win`, named from the game | - |
| New encounter character or skill | Stored under its key without character or text until added to `src/shared/encounters.ts`. Today: `donate` and `subscribe` have no entry | No |
| New item that buffs a neighbour | Not credited until added to `GIVEN_STATS`. Today it covers every item whose text gives a stat to a neighbour | No |
| A stat, counter or global renamed | Reads as 0 through `?? 0`, the same as a true 0, and is stored as such | **No** |
| A new `*Log` counter | Ignored | No |
| Struct offsets move | `attach` throws, status `unsupported` | Yes |
| `obj_shelf` renamed | Every offer, chest choices included, is taken for the shop's | No |
| The opponent's record renamed or reshaped | A missing field is stored as null and an unknown one is ignored; with no record at all, combats are stored without an opponent | No |

A cheap guard: at attach, compare the wanted names with `calibration.slots`, report the missing ones in `ReaderStatus`, and store them with the run.

## Raw material

`snapshots` keep the player's items (id, item, slot, stars), offers, gold, lives, paid rerolls, day and phase at each change outside combat, and one row per combat. That was enough to repair purchases (decision 21) and to find defects 3 and 5. From decision 45 on they also hold level, experience, max health, income, luck and trophies; older rows lack those. It does not hold potions, special slots, encounter state, free and lucky rerolls, item stats, or anything during a combat.

Until the commit that added `run_readings` (`feat(recorder): keep each run's raw readings`) nothing kept the readings themselves. Measured on two captures of the reader's full output, one line per changed reading: 37 minutes of a run (1,093 readings) came to 5.9 MB, 109 KB gzipped, 41 KB as brotli over changed fields only. Today's fuller readings: 13 minutes (721 readings) came to 5.6 MB, 82 KB gzipped, 24 KB as brotli. Allow 100-300 KB a run compressed. The rows already stored come to 60-250 KB a run.

From that commit on, every reading of a run is stored whole in `run_readings` (`docs/decisions.md` 32, `docs/architecture.md` "Raw readings"), with the 30 seconds before the run's start. The same two captures, pushed through the app's own code with the unchanged readings between the captured ones put back every 315 ms, came to 109 KB (7,133 readings, 37 minutes) and 70 KB (2,552 readings, 13 minutes): 3 to 5 KB a minute. `bun run rederive <database> <run id>` replays a run through today's rules beside what is stored.

## Gaps, ranked

By what is lost for good and by how much depends on it.

1. **Raw readings.** Captured since the commit that added `run_readings`: every reading of a run, whole, so everything marked Dropped and every rule in `reduce.ts` can be worked out again for runs recorded from then on. Past runs: no. For those, only what `snapshots`, `events` and `fights` hold exists; nothing marked Dropped or Not read, no course of a combat, and no reading a rule could be re-run over. Still lost for every run: what the reader does not read (Not read), what happens between two readings, and what happens while the app is closed.
2. **Opponent's record.** Captured from the commit that added `fights.opponent` on (2026-12-23, decision 42): perk, encounters, slot buffs, rating, level, max health and pre-combat stats of each opponent, in `fights.opponent`, without the `steamId`. About 1.5 KB a combat. Past runs: no.
3. **Combat endings** (defects 1, 2, 3, 7). Read `obj_ctrlFight` (`win`, `lose`, `rememberHp*`) and `obj_ctrlTimer.steps`; merge `dots` after combat; take fatigue's last hits from health lost or the last reading of `damage`. Past runs: partly, as above.
4. **Special slots of both towers.** Already read. `fights.slots TEXT`, about 100 bytes a combat. Past runs: the player's final ones from the save.
5. **Lucky rolls and luck.** Read `obj_reroll.text` when it changes; put it, and `reroll.free` and `.lucky` before and after, on the `reroll` event. Without it, offers from a rigged shop count as normal ones in pick rates. Past runs: no.
6. **Encounter choices** (defect 9). Store every character offered on the `encounter` event (already read, in `run.met`), and take the skill picked from `obj_buffIconParent` or `enemyEncounterJson`. Without the characters passed over, no pick rate for encounters is possible. Past runs: skills taken from the save, characters passed over no.
7. **Potions held and given, and their targets.** Put `potions` in the snapshot data and its ids in the signature; use `lastItemPotion` for the target. Past runs: no.
8. **State between combats.** Captured from decision 45 on: level, experience, max health, income, luck and trophies in the snapshot data, about 100 bytes a snapshot. Shock damage is still not read. Past runs: partly, from events.
9. **Added item types.** Captured from decision 48 on. Past runs: no.
10. **Run merging** (defect 4) and **version** (defect 6). Compare packs before rejoining a run. Store the version from the drawn text or the Steam build id (`appmanifest_3400960.acf`). Past runs: version by date.
11. **Source of a choice** (defect 10). Read `obj_tripleSpawner.rarity`. Past runs: no.
12. **Loadout and random flags.** `perkArray1`-`4`, `random_packs`, `obj_ctrlWin.ratingchange`. A few bytes a run. Past runs: no.
13. **Coverage marks.** Captured from decision 46 on, in `run_marks`: where the record of a run begins, where the run was left and where it was rejoined, with what was last on record before. An app closed mid-run leaves no mark of its own; the next `rejoined` shows the gap. For a run with raw readings, its stretches (`run_readings.begins`, `first_t`, `last_t`) already show where the recorder stopped following it and where it rejoined. Past runs: only where a day has no combat.
14. **Offer bonuses and frozen carry-over.** Past runs: carry-over yes, bonuses no.
15. **After the run and duos.** Oak combats, the partner's tower. Endless play is recorded from decision 41. Past runs: no.

## Where the documents disagree

All five have since been corrected in the documents named; the code behind decisions 20 and 23 is unchanged.

- Decision 15 said what an opponent's item gained as combat started cannot be shown. `enemyString` has its stats from before the combat, which are now used (decision 42).
- Decision 20 took real time by `speed` as the combat's own clock. It runs 7 to 33% long (defect 7).
- Decision 23 said the game keeps no record of a potion's target. `lastItemPotion` is one.
- Decision 30 and `game-internals.md` said presents are held like any item, and `game-internals.md` that a reward's choices cost 0. Presents are not (defect 10), and the choices seen carried their usual prices (35, 50, 25).
- A comment in `reduce.ts` took a carried-over offer to arrive frozen the next day. It arrives unfrozen, with a new id.

## Not verified

| Open point | What would settle it |
| --- | --- |
| Whether `lastItemPotion` changes for potions that change no stat other than Appearance | Reading it as Morph, Mirror Elixir or an essence is used |
| Endless mode, duos, King Midas's blessings, a run left early | One of each with `bun run capture` |
| Whether `obj_ctrlTimer.steps` stops while the game is paused | Pausing in combat while reading it |
| Why run 29's app missed two encounters | The same day captured with the app's own reader at a shorter interval |
| What the random-perk bonus is stored as | `random_perks` is not a global; compare a run on `perk0` |

## How to re-run this audit

Reading the game is read-only and must stay so. Run memory scripts with `./node_modules/.bin/tsx`, never bun (`AGENTS.md` 2). Print variable names freely; print values only for gameplay variables, and never for anything named like a token, ticket, account or identity.

1. **Names against what is read.** List each live object's variables: scan for `calibration.instanceVtable`, take each instance's map with `readVarMap`, name its slots with `calibration.names`; do the same for `calibration.globalsMap`. Compare with `ITEM_STATS`, `ITEM_COUNTERS`, `MASKED` and the names used in `session.ts`. Any name ending in `Log` that is not in `ITEM_COUNTERS` is a new counter.
2. **`Sample` against the recorder.** Each field of `Sample` should appear in `reduce.ts` or be listed here as Dropped: `git grep -nE "sample\.(rewards|slots|luck|xp|potions)" src/main`.
3. **Rules against a real run.** `bun run capture`, then `bun run replay <file>`, and read the raw changes beside the events. For a run the app recorded with its readings, `bun run rederive <database file> <run id> --changes` shows where today's rules disagree with what is stored.
4. **Tables against the game's files.** Every descendant of `obj_encounterSkillParent` (less `seer_skill*`) should have a `skillSource`; every item in `locales/en.json` whose text gives a stat to an item above, below, beside or adjacent should be in `GIVEN_STATS`.
5. **Queries.** Open the database with `new DatabaseSync(path, {readOnly: true})`, never while writing to it.

```sql
-- Fatigue against health lost, where nothing else dealt damage. Any gap is defect 1.
SELECT id, fatigue, player_max_hp - player_hp_end, enemy_max_hp - enemy_hp_end
FROM fights WHERE total_damage = 0 AND total_damage_enemy = 0 AND fatigue IS NOT NULL;

-- Wins against trophies. A finished run recorded from day 1 should match.
SELECT id, trophies, (SELECT SUM(result = 'win') FROM fights f WHERE f.run_id = r.id)
FROM runs r WHERE source != 'save' AND complete = 1;

-- Gold no event explains, per run.
SELECT run_id, COUNT(*), SUM(json_extract(payload, '$.gold')) FROM events WHERE type = 'gold' GROUP BY run_id;

-- Which event types each run has. A type that stops appearing is a broken rule.
SELECT run_id, type, COUNT(*) FROM events GROUP BY run_id, type;

-- Two runs in one row: a day that goes back.
SELECT a.run_id, a.day, b.day FROM snapshots a
JOIN snapshots b ON b.id = (SELECT MIN(id) FROM snapshots c WHERE c.run_id = a.run_id AND c.id > a.id)
WHERE b.day < a.day;

-- Encounters by run. Days 3, 4, 6, 8, 9 and 11 should all be there up to the day reached.
SELECT run_id, GROUP_CONCAT(day) FROM events WHERE type = 'encounter' GROUP BY run_id;

-- Columns that are never filled.
SELECT COUNT(*), COUNT(game_version), COUNT(avg_enemy_rating), COUNT(first_day) FROM runs WHERE source != 'save';
SELECT COUNT(*), COUNT(fatigue), COUNT(dots), COUNT(fight_ms) FROM fights;
```
