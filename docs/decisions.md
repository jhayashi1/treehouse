# Architectural & Product Decisions

Key decisions made while building Treehouse, with the reasoning behind them.

## 1. Pin `userData` to `%APPDATA%\treehouse`
- **Context**: `package.json` uses `"name": "treehouse"` while `electron-builder.yml` uses `productName: Treehouse`. By default, Electron resolves `userData` to different folders in dev (`treehouse`) vs packaged builds (`Treehouse`), and existing installs prior to the rename stored data in `%APPDATA%\oaken-tracker`.
- **Decision**: Call `app.setPath('userData', resolveUserDataDir(app.getPath('appData')))` before `app.requestSingleInstanceLock()` in `src/main/index.ts`, migrating `%APPDATA%\oaken-tracker` to `%APPDATA%\treehouse` once if `treehouse` does not yet exist.
- **Consequence**: Dev and packaged builds share one database and settings file. (Note: launching from an MSIX app like Store Claude Desktop still triggers Windows VFS redirection to `LocalCache\Roaming`.)

## 2. Tombstone deleted save-file runs in `save_matches`
- **Context**: `otSave.ini` is re-imported on startup and whenever the game writes it. Deleting a row from `runs` alone caused the next import to re-insert the run.
- **Decision**: Add `deleted INTEGER NOT NULL DEFAULT 0` to `save_matches`. `deleteRun(runId)` marks `deleted = 1` for the run's `save_hash` before cascading `DELETE FROM runs`. `importMatch` skips any hash with `deleted = 1`.

## 3. Dynamic RTTI calibration instead of hardcoded offsets
- **Context**: Hardcoded memory addresses break on every game patch.
- **Decision**: Locate GameMaker's instance vtable via MSVC RTTI (`.?AV...@@`), map variable slots from the runtime name table, and read object inheritance from `data.win`.
- **Consequence**: Most Oaken Tower patches work without code changes; only struct header offset changes require an update.

## 4. Combining permanent stats with `<stat>Temp` (and 2× combat speed)
- **Context**: Items like Hunter's Tome and Cutlass modify permanent stats (`<stat>`), while temporary in-fight buffs live in `<stat>Temp`. Meanwhile, `cooldownTemp` equals `cooldown` outside combat, and is divided by `speedup` (`2` at 2× speed) during combat.
- **Decision**: Compute `currentStats(permanent, temp, speed, inCombat)` in `src/reader/stats.ts`:
  - `cooldown`: `live > 0 ? live * (inCombat ? speed : 1) : base`
  - All other stats: `base + live`
- **Consequence**: Both permanent and temporary gains appear cleanly in `GainChips` without showing false `-50%` cooldown reductions at 2× speed.

## 5. Explicit `GIVEN_STATS` allowlist for neighbour-buff attribution
- **Context**: Oaken Tower sets `buffTop`/`buffBot`/`buffLeft`/`buffRight` on any item that *interacts* with a neighbour — including items like `Diamond Axe` that merely trigger/scale from the item below. Attributing all neighbour stat changes to every item with a `buff*` flag falsely credited `Diamond Axe` and `Lost Fragment` with `Dream Catcher`'s cooldown reductions.
- **Decision**: Maintain `GIVEN_STATS` in `src/renderer/lib/gains.ts` (derived from `locales/en.json` and `data.win` object names), filtering `gainsGiven` to the specific stats each buffing item actually grants.

## 6. Hold `fatigue` and `before` stats across the post-fight screen
- **Context**: When a fight finishes, `incombat` flips to `0` (`phase` becomes `'between'`) while the opponent's tower and health bars remain on screen. Clearing `fatigue` or overwriting `before` on `phase !== 'combat'` caused fatigue damage to dump into "Other damage" and caused item gain chips to vanish right as the fight ended.
- **Decision**: In `src/renderer/lib/live.ts`, hold both peak `fatigue` (`fightFatigue`) and pre-fight `before` stats while `sample.phase === 'combat' || sample.items.some((item) => item.team !== 1)`.

## 7. Async end-screen rating update & persistent `runId`
- **Context**: On the end screen, Oaken Tower updates `_obf_rating` asynchronously after an HTTP request (`gainRatingRequestId`), a moment after `endScreen` becomes `true`. Closing the run and clearing `runId` on the first `endScreen` frame missed the new rating and wiped the Live day strip.
- **Decision**: Keep `endedRunId` in `createRecorder` until the player leaves the run (`!sample.inRun`), and emit `{kind: 'rating', rating}` whenever `sample.rating` changes on the end screen to update `runs.rating_after`.

## 8. Separate `potions` (`obj_potionParent`) from `items`
- **Context**: Potions/consumables (vials, elixirs, shards, candies, essences, tonics) descend from `obj_potionParent` and do not have `damageLog`. Mixing them into `items: LiveItem[]` would pollute tower rendering, star-upgrade detection, and fight stats.
- **Decision**: Track `sample.potions` separately, emit `'use'` events in `reduce.ts` when a potion leaves inventory outside combat (ignoring covered screens), and extract icons for all `obj_potionParent` descendants in `icons.ts`.

## 9. Log-scale Run Detail charts with exact tooltips
- **Context**: Late-game scaling (e.g., Day 1 `50` damage → Day 14 `130,000+` damage) squashes early days and secondary items flat on a linear Y-axis.
- **Decision**: Plot both `Gold` and `<Metric> by day` on a `scale="log"` Y-axis with clean power-of-10 ticks, clamping plotted `0` values to `1` while keeping exact un-clamped values in tooltips.

## 10. Multi-color stacked combat bars on Live item rows
- **Context**: A single-color bar based only on `damageLog` left bleed items under-represented and shield/heal items completely empty.
- **Decision**: Stack all HP-unit counters (`damageLog` orange, `bleedDamageLog` red, `shockDmgLog` purple, `shieldLog` blue, `healLog` yellow, `maxhpLog` green) proportionally to each side's highest total output.

## 11. Headless screenshot verification (`bun run shots`)
- **Context**: Launching Electron windows repeatedly interrupts the user and cannot catch layout/overflow regressions cleanly.
- **Decision**: Serve the built renderer locally and drive headless Edge/Chromium via Playwright (`scripts/shots.ts`) backed by the real main-process SQLite/views code at the usual (`1304px`), narrow (`1024px`) and maximized (`1920px`) widths, logging page errors, horizontal overflow and a frame that can be scrolled. Given a database file it pictures recorded runs instead, reading the file only.

## 12. The Live page never scrolls
- **Context**: The day cards were sized from the window's height as if a fight's panels were never taller than its towers. A long damage list (six items plus status and fatigue rows) made the page taller than the window and a scrollbar appeared.
- **Decision**: The Live layout is `h-full overflow-hidden`. Height is given up in order: the day strip first (`flex-shrink: 1000`, down to a shorter card), then the towers (`stage-measure` in `styles.css` sets `--t` from the page's height as well as its width), and only then does a panel scroll within itself, with no scrollbar drawn. The foot of a panel fades out while more of it is below (`fade-more` in `styles.css`), so a cut list does not look complete.
- **Consequence**: Day cards can change height between a shop and a fight with a long damage list. The day strip still scrolls sideways on a long run.

## 13. A ranked run's starting rating has the stake added back
- **Context**: The rating change read 100 higher than the game's own end screen. In the stored runs every ranked run started exactly 100 below the previous run's final rating: the game takes 100 rating as a ranked run starts and returns it with the result.
- **Decision**: `startRun` in `reduce.ts` stores `rating + RANKED_STAKE` for ranked runs. A migration added 100 to `rating_before` of ranked runs already recorded.
- **Consequence**: Casual runs are unchanged. If the game changes the stake, `RANKED_STAKE` is the one place to change.

## 14. Lasting gains are told apart from fight-only ones
- **Context**: `currentStats` (decision 4) folds each stat's permanent value and its in-fight value into one number, so Nightfall's permanent damage and a Warhorn's bonus for the fight looked the same.
- **Decision**: The reader also sends each item's `lasting` stats (the permanent values). `gainsInFight` in `gains.ts` splits a change into what the item keeps (before the fight to lasting) and what it has for the fight only (lasting to current). `GainChips` shows a kept gain in gold with a lasting mark and a fight-only one in green. Charges counting down as an item fires are not a gain.
- **Consequence**: `lasting` is optional on `LiveItem` and `FightItem`: fights recorded before it, and old captures, show one unsplit gain.

## 15. Gains are counted from the stats an item had before the fight
- **Context**: The baseline for gains was reset to the first reading of each fight, which already held anything gained as combat started ("Start of Combat: Permanently gain ...").
- **Decision**: In `live.ts` the `before` stats carry over from the last reading outside a fight; only a rematch with the Oak, which has no shop before it, starts from its first reading. In `reduce.ts` the run keeps the player's items as last read outside a fight (`rested`) and a new fight's items take their `before` from them.
- **Consequence**: An opponent's item is first seen in the fight, with what it gained as combat started already in. Its stats before are taken from the game's record of the opponent instead (decision 42, `statsBeforeCombat` in `src/shared/opponent.ts`), so that gain shows too. A fight recorded before that record was read, or one the game had no record for, still counts an opponent's item from its first reading.

## 16. A restarted app carries the run on
- **Context**: `db.startRun` already rejoins an unfinished run, but a restarted recorder began with an empty feed and logged the shop's shelf again, counting those offers twice.
- **Decision**: On a run's start `createRecorder` loads the events already on record: the feed is restored from them, and offers already logged for the day the run is on are skipped for that one reading.
- **Consequence**: What happens while the app is closed is not recovered; the game keeps no history of a run in progress.

## 17. A row's figures run under the item's name across the whole row
- **Context**: The figures under an item's name (counters and gains) shared the name's column and were cut off mid-number once gains were added: "+120" read as "+12".
- **Decision**: In the Live damage panel the Triggers and Damage numbers sit on the name's line and the figures run under it across the row. One that still does not fit wraps out of sight whole.

## 18. Max health gained is recorded as it rises, with what raised it
- **Context**: Max health grows through a run from levels, potions such as Holy Water, and items that add to it in fights. Only the run's final figure was kept.
- **Decision**: `reduce.ts` emits a `health` event whenever `maxHp` rises outside a fight, carrying the amount (`RunEvent.health`) and, as its name, the level or potion seen within `HEALTH_CAUSE_MS` before it. A rise with no cause in sight is recorded under no name; a fall is not recorded. What items add during a fight is not an event: it is already in their `maxhpLog` counters, and `dayRows` adds those in as the day's fight share.
- **Consequence**: The Live day cards show the day's total beside the game's heart, with the parts in its tooltip; the run page lists each gain with the day's other changes. Runs recorded before this have no health events.

## 19. A new run after the end screen needs a shop before it counts
- **Context**: A run started straight from the end screen is recognised by the day, trophies or lives going back (decision 7 keeps the finished run's id until then). Quitting to the menu puts those numbers back too, a moment before the run drops out of sight, and that opened an empty run that stayed "Live" in the list.
- **Decision**: After a finished run, `reduce` starts a new one only once a shop is open or offers are on the shelf.
- **Consequence**: A run's start is recorded from its first shop, a few seconds after perk selection. Nothing happens in a run before that.

## 20. Whole-fight DPS runs on the fight's own clock
- **Context**: The Live page showed damage a second over the last few seconds only, and recorded fights kept just their length in real time, which the game's speed setting halves.
- **Decision**: The recorder adds up each fight's own time (`FightRecord.fightMs`, real time between readings times `speed`) and stores it in `fights.fight_ms`. `fightDps` divides a fight's damage each way by it; the Live page keeps the same clock for the fight on screen and shows the average beside the recent figure.
- **Consequence**: Fights recorded before this have no clock and show no average. Real time by the speed setting is not quite the fight's own clock: the game drops frames, and against its own count (`obj_ctrlTimer.steps`, 120 a second) this ran 7 to 33% long over the same readings (18.7 s for 16.7, 14.0 for 13.1, 5.9 for 4.4, 7.8 for 6.7). Damage a second is understated by the same share until that count is read.

## 21. Offers are the shop's unless a shelf says otherwise, and the purchases lost to that were repaired
- **Context**: Shop offers and a chest's choices are the same kind of object, told apart by whether they stand on a shelf (`obj_shelf`, `obj_shelfSmall`). The reader never saw a shelf, so from the day the two were split every offer was filed as a chest's choice. With no offers, a purchase was recorded as an item gained plus gold lost, no offer was logged, and the gold breakdown put item spending under "Other".
- **Decision**: With no shelf in sight, what is offered is taken for the shop's. A migration (`REPAIR_PURCHASES` in `db.ts`) turns a gain and a gold loss that share a reading back into a purchase, and a gold loss that shares a reading with an upgrade into a purchase of that item. Readings with more than one of either are left alone.
- **Consequence**: Until the shelves are read properly a chest's choices show as shop offers again. Offers shown during the affected runs were never recorded, so pick rates for them stay short.

## 22. Shelves are read although they have no variables
- **Context**: The reader skipped every instance without a variable map, which is right for telling real objects from stray matches but dropped the shop's two shelves (decision 21).
- **Decision**: `listInstances` keeps a map-less instance when it is one of `SHELVES`. Offers are filed by whether they stand just above a shelf; the fallback of decision 21 stays for a shop whose shelves cannot be found.
- **Consequence**: A chest's choices are told apart from the shop's offers again.

## 23. A potion's target is the one item that changed as it was used
- **Context**: A used potion was recorded only as leaving the inventory. Some potions are poured on an item. The game does keep which: the global `lastItemPotion` is the instance id of the last item a potion was used on. It is not read.
- **Decision**: When exactly one potion leaves the inventory in a reading and exactly one of the player's items has different stats from the reading before, `reduce.ts` records that item on the `use` event (`RunEvent.on`), and the event reads "Used X on Y".
- **Consequence**: If the game changes the item a reading after the potion goes, no target is recorded. Two potions or two changed items in one reading record none, and a potion that changes no stat (Morph, Mirror Elixir, an essence) has none. Checked once against `lastItemPotion`, Jungleblood on a Hook, where the two agreed.

## 24. The main menu ends a run at once
- **Context**: The run is held as going for `RUN_HOLD_MS` after its controller unloads, unless the menu's controller is loaded. That controller has no variables, so the reader never saw it (see decision 22), and for 30 seconds after quitting to the menu the Live page showed a run at day 1 with the last run's tower and day cards.
- **Decision**: `obj_ctrlMenu` is read like the shelves, through `WITHOUT_VARIABLES`.
- **Consequence**: Leaving for the menu shows the idle page straight away. The hold still covers the moments a fight is loading.

## 25. One gain figure per stat, with its breakdown on hover
- **Context**: A stat gained both for good and for the combat showed as two figures side by side (decision 14), which read as two separate things.
- **Decision**: `GainChips` groups an item's gains by stat into one figure for the whole change: gold with the lasting mark when all of it is kept, green when all of it is for the combat, and the plain text colour behind a half-gold, half-green dot when it is both. Its tooltip gives the value before, the kept part marked "(permanent)", the part marked "(temporary)", and the value now. The same sentence is its accessible name.
- **Consequence**: Figures are focusable. A record that cannot say which kind a gain was shows it green with no marker.

## 26. A recorded combat shows both towers and each item's stats
- **Context**: A day's combat listed items by damage only; where they stood and what their stats were could not be seen.
- **Decision**: In an opened day each side's tower is drawn as a 2 by 3 grid in the health-bar row (`Inventory`, compact), and a cell and its row in the damage list highlight each other. An item's picture and name show `ItemDetails` on hover or focus wherever items appear on the run's pages; a stat that changed in the combat reads "18 → 163". Places that know only the item take its stats from the recorded combat nearest that day with the same stars, then the final build (`statsInRun` in `lib/item-stats.ts`).
- **Consequence**: Combats recorded before stats were kept show the name and stars alone.

## 27. Gold made in combat is named from the items' own counters
- **Context**: The recorder logs no events for gold that moves during combat, so it landed in "unaccounted" (one run: 1,296, plus 72 that arrived just after a combat as "other"). Each recorded combat keeps every item's `goldLog`.
- **Decision**: The Gold section sums the player's tower items' `goldLog` and shows it as "in combat" with the items that made it. It is taken from unaccounted first, then from other gains, and never counts for more than those two hold. The run's recorded total is unchanged and what is left stays unaccounted.
- **Consequence**: If items logged more than the total has room for, the per-item amounts can add up to more than the "in combat" figure, which its tooltip says. Per-day figures do not carry it.

## 28. The gold chart stays a step with rounded corners, and shows income as bars
- **Context**: The owner asked for smoother edges and for income on the chart. Gold changes in jumps and the x axis is reading order, not time; a spline drew gold gliding between readings and hid some.
- **Decision**: A rounded step (`lib/rounded-step.ts`: corners rounded by up to 5px and never leaving the square step). Each day's income is a thin bar at the day's start on the gold line's own axis, with the part the player's items added in the combat of the day before as its top segment. The Live day cards show the income items added that day beside the game's income symbol.
- **Consequence**: Dense runs look only slightly softer. The item segment is what was newly added before that payment, not all the income items have ever added; whether an item's added income lasts for the rest of the run is unverified.

## 29. The app says "combat"; the code says fight
- **Context**: The owner asked for "combats instead of fights". The game's own word for it is combat (`incombat`, "Start of Combat").
- **Decision**: Everything the app shows (labels, tooltips, sentences, accessible names) says combat. Identifiers, types, files, tables and columns keep `fight` (`FightRecord`, `fights`, `fight.tsx`), since renaming them would touch the stored data and every query for no gain to the reader.
- **Consequence**: New on-screen wording uses "combat" even where the value comes from a `fight` field.

## 30. A chest's or present's choices are recorded as they come down
- **Context**: Presents and the treasure chest are ordinary items (`obj_itemParent`) with shop offers, so buying one was already a purchase on record. What they offer when opened was shown on the Live page and never stored, along with every other set of reward choices.
- **Decision**: While offers stand anywhere but on a shelf, `reduce.ts` holds them as a choice. When they go, it emits one `choice` event whose options are what was offered, with the one taken marked: the offered item the player now has and did not before, as a new item, a potion, or more stars on a copy. The event's item is the present or chest the choices came from, told as set out under Since.
- **Consequence**: If nothing new turns up within a second the choice is recorded with none taken. In 2 of the 109 sets on record the item taken showed 0.7 s after the choices went, and was missed before there was a wait. The item taken is still recorded as gained.
- **Since**: Watched with five presents in play. A held present cannot be seen, so the recorder keeps the presents bought that day in order and names each set of choices for the oldest one not yet opened; a set with no present left is unnamed. A treasure chest that leaves as items arrive is recorded as opened, with what was in it and the gold it gave, where it used to read as a sale.

## 31. A player's name has its own lettering
- **Context**: An opponent's name sat in sentences ("Beat wakdog", "Damage by Playbert") in the same face and colour as the words around it.
- **Decision**: `PlayerName` (`components/game/player-name.tsx`, the `player-name` utility) sets a name in the display face and the game's parchment tone, in the case the player gave it. It is used wherever a name is written into text on the Live page and the run's pages; the Live health bars keep the game's own outlined lettering.
- **Consequence**: Text that names a player is built from parts, not one string (`describeDayFight` returns the words and the opponent apart).

## 32. Every reading of a run is kept
- **Context**: The recorder kept what its rules made of the readings and nothing of the readings themselves. Twice a rule proved wrong (decision 21, and the choices lost before decision 30), and the runs played in the meantime could not be put right.
- **Decision**: `keepReadings` (`recorder/readings.ts`) wraps the recorder and stores each `Sample` whole, under the run the recorder has it down to, in `run_readings`. A reading that differs from the one before only in its time is stored as the milliseconds between the two, so every reading is there and the rules that wait on time (a gain that has to stay two seconds, a combat's result, leaving a run) fire in a replay at the reading they fired at. Readings are written in compressed chunks every 5 seconds or 32 readings, and at once when what the views show changes, the run goes, the reader loses the game or the app closes. A run also gets the 30 seconds of readings from before the recorder took it to have started. `bun run rederive <database> <run id>` replays a run's readings through today's `reduce` and prints what they give beside what is stored; it writes nothing.
- **Consequence**: About 3 to 5 KB a minute: 70 KB for a 13-minute capture of nine days, 109 KB for a 37-minute one. A flush takes 1 to 3 ms. Deleting a run deletes its readings. Readings hold opponents' names, as the stored combats do, and whatever else `Sample` carries: nothing personal may be added to `Sample`. Runs recorded before this have no readings. Writing a re-derivation back over the stored events and combats is not built; `docs/architecture.md` says how it would be done.

## 33. Fatigue's last hits are read from the health both sides lost
- **Context**: The game destroys `obj_suddenDeath` in the step a combat ends, usually together with the hit that ended it, so the count read in combat was a hit or two short in 29 of the 37 stored combats where it could be checked. Holding the last count read cannot help when the game never shows it.
- **Decision**: The reader gives the game's count whenever the object is live, not only in combat, which catches the times it outlasts the combat by a reading. For the rest, `fatigueAtEnd` (`src/shared/fatigue.ts`) looks at the last reading in combat and the first after it, and adds the next hits when both sides lost health that the damage totals and the player's poison do not account for and one of them lost exactly what those hits come to. The recorder and the Live page both use it.
- **Consequence**: Where a shield or a heal hides the hit on one side altogether, or no bar is read after the combat, the figure stays as read and is a floor. Replaying the eight combats of a captured run gave what a second, faster reader saw in all eight. Combats stored before this are unchanged.

## 34. A combat's result waits for lives and trophies, and both sides falling is a win
- **Context**: The result was taken from lives and trophies for 5 s after a combat and then from the health bars, the player's first. The game moves lives and trophies when it shows the result, 1.7 to 13.6 s after the combat in the twelve watched, and in all ten stored combats where both sides fell the player was given the trophy and lost no life. Two of those were stored as losses.
- **Decision**: `reduce.ts` waits 15 s (`RESULT_WAIT_MS`) or until the day moves on, whichever is first. The bars then give a win whenever the opponent's is empty. A result the bars gave stays open until the day is over: if lives or trophies then say otherwise, a `result` action corrects the stored combat (`db.setFightResult`). A migration (`REPAIR_DOUBLE_FALLS`) turns a stored loss into a win where both bars were at or below nothing, the lives at the start of the next day are the ones the combat began with, and the run is finished, has a combat on record for every day, and has exactly as many trophies as its wins plus these.
- **Consequence**: A combat is stored when the game shows its result and not before. One left on the result screen for more than 15 s is stored by its bars and corrected if need be. The game's own verdict (`obj_ctrlFight.win` and `.lose`) is still not read.

## 35. A run is rejoined only if its packs and starting rating match
- **Context**: `db.startRun` rejoined any unfinished live run of the same mode from the last 12 hours whose day and trophies were not ahead (decision 16). A run left on day 1 and the next one begun were written into one row, with the first's packs and starting rating.
- **Decision**: The packs must also be the same set and the starting rating the same. A run's packs do not change, and the rating read during a run holds still until the end screen, while a ranked run that follows another starts from a different one. Packs or a rating that either reading lacks are not compared, so a reading taken before they could be read still rejoins. The perk is still not compared, because it can change.
- **Consequence**: Two runs of the same mode with the same packs and starting rating, as casual runs with the same packs are, are still merged when the first was left no further on than the second is first seen. Telling those apart needs the game to say that a run is new, which is not read. Rows already merged cannot be split.

## 36. The opponent's damage has the player's poison added where it is shown
- **Context**: The game's `totalDamageEnemy` counts all the opponent deals except the poison the player takes, while `totalDamage` counts the player's poison. A combat lost to poison alone was stored with 0 damage taken, and the opponent's damage a second was short by the same share.
- **Decision**: `fights.total_damage_enemy` stays the game's figure. `fightDamage` (the run's pages) and `damageDealt` (the Live page) add the poison the player took, which the player's own bar counts and is stored in `fights.dots`, and only then compare with the health the player lost. That comparison takes the larger of the two, so the poison is never counted twice.
- **Consequence**: Combats already stored are put right with no migration, from the run their status damage was first kept in. Anything else that reads the column has to add the poison itself.

## 37. An encounter whose skills were never read is recorded from its characters
- **Context**: The skills can stand for less than one reading, and then no `encounter` event was stored: two of one run's five. The characters stand for two seconds or more before, and the one chosen leaves first. On each of the three days watched with two characters the other stood on for about a second.
- **Decision**: When the characters met have been gone for 2 s (`ENCOUNTER_WAIT_MS`) with no skill read, `reduce.ts` emits the event from them. Its name is the character that left while another still stood, or the only one offered. Its options are that character's skills from `src/shared/encounters.ts`, under the keys the game's record uses and with the key for a name: the two names read from a character cannot be told apart by key. When all leave in one reading the name lists them ("Pirate or Katya") and there are no options. No option is marked taken. `describeOptions` gives an option whose name is its key the name in the game's text file, for stored events and for the Live feed, and `markPicked` marks it from the game's record like any other.
- **Consequence**: Characters still standing when an encounter is recorded are remembered and not met again. An encounter recorded with no options cannot have its pick marked, though the skill taken still shows from the game's record. A character missing from `encounters.ts` is recorded by name alone. Replaying a captured run with its skills taken out gave all five encounters with the right character.

## 38. The first half of a swap is held until the purchase shows
- **Context**: Dropping a shop item onto an occupied slot sells the item there and buys the new one in one move. The item sold goes and the gold for both moves at once, but the offer can leave the shelf and the new item arrive a reading later. Read apart, the two halves were stored as an item lost, gold spent and an item gained.
- **Decision**: An item that leaves in the shop as gold falls, with no offer gone and nothing arrived, is held for up to a second (`SWAP_SETTLE_MS`) instead of being recorded. It counts as lost in the reading an offer leaves and its item arrives, where the rule for a swap already makes of the two a purchase at the listed price and a sale for the rest. If nothing is bought in that time, or the shop closes, the item is recorded as lost and the gold as spent, as before.
- **Consequence**: Those two events can be a second late. A purchase that completes a set as two copies leave is not covered: that is two items lost at once. Events already stored this way are not repaired.

## 39. A rating that falls by the stake inside a ranked run was the starting rating
- **Context**: Decision 13 adds the stake of 100 to the first rating read in a ranked run. One run was first read before the game had taken the stake, so its starting rating was stored 100 too high and its change read -122 where the game showed -22.
- **Decision**: The first reading is still taken for one made after the stake. If the rating then falls by exactly 100 inside the run, before the end screen, the reading before the fall was the starting rating, and a `startRating` action stores it (`db.setStartRating`). A migration (`REPAIR_EARLY_STAKES`) takes 100 off a stored ranked run that starts exactly 100 above the rating the run recorded before it ended on.
- **Consequence**: A run read before the stake and never read again until its end screen keeps the wrong figure. The repair cannot tell such a run from one that follows unrecorded runs worth exactly +100, which is taken to be rarer.

## 40. A day card is no taller than three rows of pictures
- **Context**: The day cards grew with the window up to 19rem, and in a tall window most of each card was empty. The owner was offered filling them (a damage chart in today's card, each day's tower in its own) or capping them, and chose the cap for now.
- **Decision**: `day-card-size` stops at 12.25rem: the card's title, three rows of pictures and its tally. The stage takes the room that frees, since the strip does not grow. What a day has beyond three rows is counted, as before.
- **Consequence**: In a tall window the scenery is taller and a long damage list has more room before it scrolls. Below about 900 high nothing changes: the cards were already under the cap.

## 41. Endless days are part of the run they follow, which stays as it was decided
- **Context**: The recorder closed a run at its end screen and ignored everything until the menu, so a run played on in endless lost those days. The owner asked for them, with a switch to leave them out.
- **Decision**: After a run's end, a reading with the end screen still set, a later day than the one the run was decided on, and a shop or a combat means it is being played on. `reduce.ts` emits `endless` and steps the run on from where it ended; `runs.endless_from` takes the day. Events, combats, snapshots and raw readings from then on are stored under the same run. Nothing that describes the run as decided is touched again: no `progress`, `end`, rating or starting-rating action comes out of endless, so its final day, trophies, lives, gold totals and rating change stay. Leaving endless emits `left`. An app started in the middle of endless takes it up from the next day that opens, and attaches it to the last run on record only if that run is finished, has the same packs and ended before that day (`db.decidedRun`).
- **Decision**: The run's page has an Endless switch when the run has such days, on by default. Off, the gold, item breakdown, damage chart and day list show the run as decided. The run's tiles always show it as decided. Item and shop figures across runs (`fightStats`, `shopStats`) leave endless days out; the Live page shows them as days like any other.
- **Consequence**: Rests on one watched run (`docs/game-internals.md`, Endless). A rating that arrives after endless has begun is not stored, and gold moved in endless is in its events and not in the run's totals. The game's own record of a run played on has not been looked at: if it is written again with other figures it would be imported as a second run.

## 42. The opponent's record is taken field by field, and only once they are on screen
- **Context**: Each combat is against another player's recorded tower. The app kept the opponent's name, their items and what those did. The game holds their whole record in the global `enemyString` (`docs/game-internals.md`): perk, skills taken, special slots, rating, level, max health and each item's stats before the combat. It is gone when the combat is over. It also has that player's Steam id, and the game has it a shop before it shows the opponent.
- **Decision**: `src/reader/opponent.ts` builds an `Opponent` from the record one named field at a time. Nothing is copied whole or passed through, so the Steam id and anything the game adds later stay behind, and the record's text is never logged or stored. The reader gives the opponent out (`Sample.opponent`) only while the opponent the record names is on screen, so the app never shows a tower before the game does. It reads and parses the record once for each opponent. The recorder keeps the opponent on the combat (`FightRecord.opponent`, stored as JSON in `fights.opponent`, written and read back through the same field-by-field copy) and takes their items' stats before the combat from it. The run's page shows their perk, level, rating and skills under their health bar; the Live page shows perk, level and rating beside their name.
- **Consequence**: About 1.5 KB a combat. Combats recorded before this have none. Kept: name, rating, level, max health, perk, skills by day, special slots, the tower's items (object, slot, stars, price, rotation, stats), and their day, trophies, lives, gold, income, luck, shock damage and damage-a-second figures. Left out on purpose: the Steam id, the cosmetic choices (avatar, title, tower skin), and `rank` and `miriel`, whose meaning is not verified. The record has no packs.

## 43. Figures set the width of what holds them on the Live page
- **Context**: The damage column was a fixed 80 pixels and a past day's card a fixed 160. In a combat with the Oak on day 13 the damage reached nine figures: the last digits were cut off, the column ran into the triggers beside it and the panel grew a horizontal scrollbar. A day's level, max health and rerolls ran on into the next day's card.
- **Decision**: The damage table lays itself out by its figures, and an item's name takes what is left and is cut short first. A past day's card is at least 160 pixels and widens for its counts. The level in it is the symbol and the number, as in the top bar.
- **Consequence**: `scripts/shots.ts` has a combat of this size (`02-live-fight-oak`); its overflow report should list only the day strip.

## 44. The Oak is shown without what it does not have
- **Context**: The Oak's health bar reads 0 of 0, it has no name in the reading, and its tower is six logs. The page showed "0 of 0", "0 avg" and six rows of zeros under "Opponent".
- **Decision**: `isOak` in `stage.ts` (an opponent's bar with a `maxHp` of 0) names it the Oak, leaves out the figures of its health and pace, and lists a log only once one of its counters is above zero. Its tower is drawn as it is.

## 45. A snapshot keeps the player's standing
- **Context**: A snapshot held the player's items, offers, gold, lives and paid rerolls. Level, experience, max health, income, luck and trophies were read at every reading and kept only as the run's last values, so how they stood on a given day could not be told for a run without raw readings (`docs/data-coverage.md`, gap 8).
- **Decision**: `snapshotOf` in `reduce.ts` also puts `level`, `xp`, `xpMax`, `maxHp`, `income`, `luck` and `trophies` in a snapshot's data, as read. The fields are optional in `SnapshotData`: `snapshots.data` is JSON, so there is no migration, and a snapshot stored before this reads back without them (`db.runSnapshots`). What makes a new snapshot is unchanged: one of these moving alone, with no gold, item, offer, life or trophy moving, writes none.
- **Consequence**: About 100 bytes a snapshot. No screen shows them yet. Shock damage per stack is not among them: the reader does not read it.

## 46. The recorder marks where its record of a run begins, breaks off and carries on
- **Context**: A run met late, left for the menu or carried on after the app was restarted looked the same on record as one followed throughout: a day with nothing stored could be a day not seen or a day on which nothing happened (`docs/data-coverage.md`, gap 13).
- **Decision**: `run_marks (run_id, t, day, kind, since_t, since_day)`, deleted with its run. `db.startRun` writes `attached` for a new run and `rejoined` for one it picks up again; `db.endRun` writes `left` for a run that ends undecided. Endless play writes `left` as it is left and `rejoined` when a restarted app puts it to the run on record (`db.decidedRun`), not when it follows on from the end screen. A `rejoined` mark carries the time of the newest snapshot or event stored before it and the day the run had got to, so the stretch between the two is the part not seen. `db.runMarks` reads them back.
- **Consequence**: An app closed in the middle of a run writes nothing as it goes; the gap shows at the next `rejoined`, or as a run left `complete = 0` with no `left` mark. A run decided on its end screen gets no mark: `runs.ended_at` has it. Runs recorded before this have no marks, which is not the same as an unbroken record. No screen shows them yet. Writing a re-derivation back (`docs/architecture.md`, not built) would leave a run's marks as they are: they are about the recorder, not the rules.

## 47. Last combat shows the full breakdown and a toggleable DPS / HP curve
- **Context**: Between combats on the Live page, the Last combat panel showed a single sentence with empty space underneath it.
- **Decision**: `reduce.ts` samples cumulative damage and remaining health (`FightPace`: `{ms, dealt, taken, playerHp, enemyHp}`) at most once per second of combat-clock time (plus the final reading at combat end) and stores it in `fights.pace`. `LastFight` (`src/renderer/pages/live/last-fight.tsx`) shows the opponent and duration, both sides' ending health bars and damage/DPS totals, a chart switching between average DPS and HP over the combat when at least two checkpoints are present, and a toggleable item-by-item breakdown (with counters, gains, combat bars, status damage, and fatigue) linking to that day on the run page.
- **Consequence**: About 600–900 bytes of JSON per recorded combat. Older combats without `pace` omit the chart, and checkpoints without `playerHp` stay on average DPS only.

## 48. The types given to an item are kept
- **Context**: Essences, Rainbow Rod, Fairy Orb and others give an item types it does not have by itself. The reader did not read them, so an essence showed only as "Used Elven Essence": not on what, and nothing on the item. A potion's target (decision 23) was told by changed stats alone, and an essence changes none.
- **Decision**: The reader takes `extraTypes` as `LiveItem.addedTypes`, keyed like packs (`elven`). It is kept with each item of a combat (in the JSON of `fight_items.stats`) and of a snapshot, both without a migration, and a type gained makes a new snapshot. The item whose types changed as a potion went is what it was used on. An item's tooltip shows its added types on the packs' plates; the final build takes them from the last combat, since the game's own record has none.
- **Consequence**: Combats, snapshots and raw readings from before this have none, and they cannot be recovered. An item's own types are not read.

## 49. Green is you and red is the opponent, on every page
- **Context**: The Live page drew the two sides in the game's green and red, an opened day of a run used blue and orange dots beside green and red health bars, and the same blue and orange stood for items in the chart above it.
- **Decision**: `--yours` and `--theirs` in `styles.css` are the game's own health colors and the only colors for the two sides, on every page. The chart colors tell items and kinds of figure apart, never the sides.
- **Consequence**: Green and red also mean a win and a loss, so a side is always named beside its color.

## 50. Decoration that moves is kept for what has just happened
- **Context**: A light that followed the pointer over tiles that do nothing, glows behind headings, figures that counted up from zero and rims that never stopped breathing competed with the game's art and with the signs that mean something.
- **Decision**: They are gone. A figure is shown at its value at once. Motion stays where it reports an event: an item triggering, a row being hit, a figure changing, the scenery changing with the phase.
- **Consequence**: An offer that completes a star is marked by its size, its fill and a still amber rim.

## 51. Nothing is called the best on fewer than five runs
- **Context**: Items and Insights named a best win rate from two runs, so two lucky runs read as 100% and led the page.
- **Decision**: The best win rate on Items, and the best win rate and most trophies on Insights, are taken among those with at least five runs (`HIGHLIGHT_RUNS`). The minimum chosen on Items still wins over it. Insights shows its three on one line, and leaves out one that nothing qualifies for.
- **Consequence**: The tables still list every item and group with its figures, however few its runs.

## 52. Artillery bolts are credited to the item that fires them
- **Context**: The game adds the bolts of an Artillery Slot to a side's total and logs them on no item, so most of a bow's damage read as "Other damage" (19,597 of 30,846 in one combat).
- **Decision**: What a side's total holds beyond everything logged is credited to its shooters as a counter of the app's own, `artilleryLog` (`src/shared/artillery.ts`), shared by triggers when there are several. It is never more than the bolts could have done: two a trigger, each 10 and one for every Bleed stack applied. The rest stays "Other damage". It has its own symbol. On the Live page it counts in the item's damage figure (58); on the run's page that figure stays the game's.
- **Consequence**: Rests on eight recorded combats, two without Bleed, where it is exact. Combats recorded before this have no such counter. Unlogged damage from another source in the same combat is credited to the bolts up to that limit.

## 53. A reading with nothing of a run in it is not a run
- **Context**: Decision 19 keeps an empty run from opening while the finished one is still known, but the menu clears that. A last reading as the game shut down then said it was in a run on day 1, with no packs, items or offers, and left an empty "Unfinished" run in the list.
- **Decision**: `reduce` takes a reading between phases with no packs, items or offers as out of a run (`isBlank`), whatever came before it. A run left early is closed with the numbers it had.
- **Consequence**: A run opens on the first reading that has its packs, up to four seconds into perk selection. Its row then has the right packs and mode: four of the 14 runs with readings on record had opened on a blank one and were stored with no packs, one of them as casual when it was ranked. Replaying all 14 changes only that opening. Rows already on record stay as they are.

## 54. Gold spent has a chart of its own, one bar a day in a color for each thing it went on
- **Context**: The gold chart shows what was held, and spending only as one total for the run. The owner asked to see it over time, split by what gold was spent on. Thin bars side by side for each kind were tried first; the owner preferred one thick bar a day.
- **Decision**: The Gold section switches between Held and Spent. Spent stacks each day's spending into one bar: items, upgrades, levels, rerolls and other. The breakdown under the chart is its legend, and the tooltip lists the items bought. Paid upgrades, until now part of "other", are a kind of their own.
- **Consequence**: Any two kinds can touch on a day the ones between them are missing, so items, levels and rerolls, which make up nearly all of it, have colors told apart in every pairing, also by the color-blind. The rarer upgrades and other are only sure to differ from their usual neighbours in `SPENDING`. Gold the events do not explain has no day, and is only in the breakdown.

## 55. A run shows how its build came about, by day and by item
- **Context**: A run's page showed only the build it ended on. What the tower was on an earlier day meant opening that day, and when an item came or went could not be seen at all. The owner was shown three layouts and asked for all of them.
- **Decision**: `RunDetail.builds` is what the player owned at each day's last snapshot that has items, and `lib/build-history.ts` shapes it with the events. The Build history section switches between Towers, each day's tower side by side with what was gained, sold and in the pouch, and Items, one bar for each item from the day it came to the day it went. A day's heading opens that day in the day list. The final build's panel steps through the days, with what each did to the build.
- **Decision**: An amber rim marks an item new to the tower or with a new star, not one that moved. A reward sold the day it was taken, and a potion, are not part of the build: only the stepper lists them. A star that was paid for adds no copy. Copies lost within a second of a better one arriving are one upgrade.
- **Consequence**: No migration: every recorded run has its snapshots, and the last of a day matched the combat's tower in all 401 combats on record. A run from the save file alone has none, and keeps the panel it had. The towers grow with the room each day has, up to the size of the final build's cells. Up to 15 days of towers and 16 of items fit the usual window; more scroll sideways.

## 56. With the shop closed, what is offered is a pick
- **Context**: The fallback of decision 21 took every offer for the shop's when no shelf was in sight, also before the shop opened. On day 3 the Rare Find perk puts up three Rare items while the Priest waits behind them. They were filed as shop offers, so the Live page showed the Priest and not the pick, and no choice was recorded. The Cursed Item pick and Holy Water went the same way.
- **Decision**: The fallback holds only while the shop is open (`standsOnShelf` in `src/reader/shelf.ts`). In the 15 runs with readings, all 13 sets of offers read with the shop closed were picks.
- **Consequence**: These picks show as rewards, are recorded as a `choice` and no longer count as offered in pick rates. Runs already on record keep their `offer` events.

## 57. Files are laid out as in the owner's other TypeScript projects
- **Context**: Screens were in `views/`, all 26 shared components in one flat folder, half of the main process at its root, and tests beside the source.
- **Decision**: Screens are in `src/renderer/pages/`. Components that draw something of the game are in `components/game/`, the other shared ones at the root of `components/`. The main process has `game/` (what is read from the game's files) and `storage/` (the database) beside `recorder/` and `save/`. Tests are in `test/`, which mirrors `src/`.
- **Consequence**: `src/main/views.ts` keeps its name: it shapes rows for the pages and is not one. `design/review` keeps the paths of its day.

## 58. An item's damage on the Live page is all the damage in its bar
- **Context**: The figure beside an item was the game's `damageLog` alone, while the bar under it also stacked bleed, shock and Artillery bolts. A Bat Wing with 800, 161 and 795 read as 800.
- **Decision**: In the Live damage panel and in Last combat the figure, and the order by it, is `itemDamage` (`src/renderer/lib/stage.ts`): `damageLog`, `bleedDamageLog`, `shockDmgLog` and `artilleryLog`. Shield, healing and max health stay in the bar only. The rows under the items hold only the status damage no item is credited with (`uncreditedDots`), so nothing is counted twice and the rows still add up to the side's total.
- **Consequence**: The Artillery row is gone, and in practice the Bleed row too: on all 254 recorded sides with bleed the items account for the whole of it. A Shock row is still common, as the game logs little of it on items (98 sides had more). The bar's tooltip has the split for each item.
