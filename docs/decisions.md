# Architectural & Product Decisions

Key decisions made while building Oaken Tracker, with the reasoning behind them.

## 1. Pin `userData` to `%APPDATA%\oaken-tracker`
- **Context**: `package.json` uses `"name": "oaken-tracker"` while `electron-builder.yml` uses `productName: Oaken Tracker`. By default, Electron resolves `userData` to different folders in dev (`oaken-tracker`) vs packaged builds (`Oaken Tracker`).
- **Decision**: Call `app.setPath('userData', join(app.getPath('appData'), 'oaken-tracker'))` before `app.requestSingleInstanceLock()` in `src/main/index.ts`.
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
- **Decision**: Serve the built renderer locally and drive headless Edge/Chromium via Playwright (`scripts/shots.ts`) backed by the real main-process SQLite/views code at both wide (`1304px`) and narrow (`1024px`) viewports, logging page errors and horizontal overflow.
