# Oaken Tower tracker

"Checked" below means: `bun run lint`, `bun run types`, `bun run test` (100 tests) and
`bun run build` pass, and `bun run shots` renders every screen with no page errors.
The app was also launched once for real: see "Run for real".

## Phase 1: scaffold + save pipeline
- [x] Project scaffold (electron-vite, React, Tailwind, TypeScript, bun)
- [x] Save decoder (`otSave.ini` -> matches) with tests
- [x] SQLite schema and queries, with tests
- [x] Save watcher and import, deduped by content hash
- [x] Runs list and Items win-rate table

## Phase 2: reader
- [x] Win32 bindings (read-only process access)
- [x] Calibration: vtables via RTTI, variable name tables, globals object
- [x] GameMaker value readers (RValue, var map, string, array), with tests
- [x] Sample builder with variable allowlist
- [x] `bun run probe` CLI (checked against the running game)
- [x] Utility process and Live status (run inside Electron on 2026-12-23)

## Phase 3: recorder
- [x] Pure reducer (sample stream -> snapshots, events, fights) with tests
- [x] Persistence and run linking to the save record, with tests

## Phase 4: analytics
- [x] Run detail (day-by-day timeline, gold curve, fights, per-item contribution)
- [x] Items: damage and triggers per fight, pick rate, average day bought, mode filter
- [x] Insights: perk, pack, encounter win rates
- [x] Settings: live capture switch, file locations, copy diagnostics
- [x] Filters by mode, perk, pack and encounter, kept between screens
- [ ] Filters by date and game version

## Phase 5: polish
- [x] Item icons from `data.win` (296 icons, cached per game version)
- [x] Auto-attach (the reader waits for the game and re-attaches)
- [x] Content security policy on the built page
- [x] Inventory view: the build as the game's 2x3 tower grid, with the pouch
- [x] The game's own symbols for lives, trophies, day and gold
- [x] Encounters recorded as they happen (character met, skills offered, skill taken)
- [x] Perk pictures, pack names in the game's lettering, encounter tooltips
- [x] Redesign: new look on every screen, and Live staged like the game (`design/`)
- [ ] See the staged Live page during a real run: the shop, a chest, an encounter, a fight
- [ ] Tray icon

## Phase 6: releases
- [x] Installer config (lectron-builder.yml; a trial packaging run worked)
- [x] Release workflow, started by hand, that bumps the version and publishes (never run)
- [x] Update check against the private repo's releases, using the GitHub CLI's sign-in
      on this PC (never run against a real release)
- [ ] Publish a first release, install it, publish a second and watch it update
- [ ] Update dependencies to their latest versions

## Run for real
- [x] One launch of the built app on 2026-12-23 (`node scripts/drive.mjs`): window, preload
      and IPC work; the reader process attached to the running game and its reading matched
      `bun run probe`; the database upgraded from the older layout; 296 icons loaded and
      were cached; the capture switch stopped and restarted the reader and picked the same
      run back up; no page errors
- [ ] Copy diagnostics button (left unclicked so the clipboard was not overwritten)
- [x] A full real run on 2026-12-23 (casual, won on day 13), recorded with `bun run capture`
      and replayed through the recorder with `bun run replay` and `bun run import-capture`:
  - [x] run start and run end are detected; the end screen and the game's own record
        arrive together and the two are joined
  - [x] purchases (items and potions), sales, level-ups, free and paid rerolls
  - [x] star upgrades: three copies merge into a new starred item, then a free reward pick
  - [x] destroyed game objects are no longer read as live ones
  - [x] the opponent's name comes from the avatar above their tower (the first attempt
        read the player's own record; corrected after a screenshot from a real fight)
- [x] A second real run recorded by the app itself (lost on day 15). It showed runs
      splitting when a fight loads or the perk changes, and a shop item dropped on an
      occupied slot read as a lost item; both fixed and tested
- [ ] See an encounter and the new opponent name in a live run with the current build
- [ ] Compare one fight's per-item numbers with the in-game combat log (Tab)
- [ ] See the end screen followed by the return to the menu, and a run that is lost
- [ ] Ranked and duos runs