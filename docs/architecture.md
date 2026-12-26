# Architecture

Treehouse is a Windows-only Electron companion application for **Oaken Tower** that pairs live read-only memory capture with automatic import of the game's save file (`otSave.ini`).

## Process Layout

```mermaid
flowchart LR
    Game["oakenTower.exe (GameMaker YYC)"] -->|ReadProcessMemory via koffi| Reader["Utility Process (src/reader/)"]
    Save["%LOCALAPPDATA%/autoWeapons/otSave.ini"] -->|fs.watch + decode| Main["Main Process (src/main/)"]
    Reader -->|IPC Sample / ReaderStatus| Main
    Main -->|SQLite WAL| DB["%APPDATA%/treehouse/tracker.db"]
    Main -->|Icons cache| Icons["%APPDATA%/treehouse/icons.json"]
    Main <-->|contextBridge IPC| Renderer["Renderer (src/renderer/)"]
```

### 1. Reader (`src/reader/`)
- Runs in an Electron `utilityProcess` (`src/main/live.ts`) so memory scanning never blocks the UI or main process.
- Uses `koffi` (`win32.ts`) for read-only Win32 process access (`OpenProcess`, `VirtualQueryEx`, `ReadProcessMemory`).
- Calibrates dynamically on attach (`calibrate.ts`) using MSVC RTTI vtable lookup + variable name tables + `data.win` object hierarchy (`datawin.ts`).
- Polls the game and emits a typed `Sample` (`src/shared/live.ts`) containing only allowlisted variables (never touching auth tokens or secrets).
- `opponent.ts` takes the opponent's record from the game field by field; the Steam id in it is never read out (`docs/decisions.md` 42).

### 2. Main Process (`src/main/`)
- **`index.ts`**: Pins `userData` to `%APPDATA%\treehouse` (migrating `%APPDATA%\oaken-tracker` if present), enforces single-instance lock, wires IPC handlers, save watcher, live reader, icon extraction, and auto-updater.
- **`recorder/`**:
  - `reduce.ts`: Pure state machine turning `Sample` streams into `Action[]` (`start`, `progress`, `snapshot`, `event`, `fight`, `end`, `rating`, `match`).
  - `index.ts`: Applies actions inside a single SQLite transaction per sample, maintains `runId` (including holding the just-finished run ID while the end screen is up, and taking it up again when that run is played on in endless), and remembers observed item names.
  - `readings.ts`: Wraps the recorder (`keepReadings`) and stores every reading of a run as it came (see Raw readings).
  - `rederive.ts`: Replays a run's stored readings through `reduce` and returns the events and combats they give.
- **`storage/db.ts`**: Synchronous SQLite (`node:sqlite` `DatabaseSync`) in WAL mode with foreign keys enabled and append-only `PRAGMA user_version` migrations.
- **`save/`**: Decodes `otSave.ini` (`decode.ts`) and watches for changes (`watcher.ts`), linking save records to matching live runs (`source = 'both'`) or inserting save-only runs (`source = 'save'`).
- **`game/`** (`catalog.ts`, `icons.ts`, `paths.ts`): Reads display names, rarities, and encounter text from `<gameDir>/locales/en.json` and extracts PNG data URLs from `<gameDir>/data.win` QOI/bzip2 texture pages into `icons.json` (versioned by `CACHE_VERSION`).
- **`ipc.ts` & `preload/index.ts`**: Auto-wires all IPC channels from `API_METHODS` in `src/shared/types.ts`.

### 3. Renderer (`src/renderer/`)
- React 19 + TanStack Router (`router.tsx`) + TanStack Query (`lib/queries.ts`) + Tailwind CSS v4 + shadcn/ui + Recharts.
- **`lib/live.ts`**: `useSyncExternalStore` bridge for `window.events.onLive`, also computing rolling combat DPS (`damagePace`), holding pre-fight `before` stats (`statsBefore`), and holding post-fight `fatigue` (`fightFatigue`).
- **`components/`**: Shared components at the root, those that draw something of the game (items, stats, perks, opponents) in `game/`, and generated ones in `ui/`.
- **Pages**:
  - `pages/live/`: Staged game view (towers, health bars + DPS, multi-color stacked combat bars, gain chips, shop/chest/encounter panels, end-screen & between-rounds summary panels, and viewport-sized day strip).
  - `pages/runs.tsx`: Filterable run history with inline delete.
  - `pages/run/`: Run Detail with a build tower that steps through the days, Build history (towers by day, items as bars over the days), log-scale Gold balance + spending breakdown, item contribution bars, log-scale multi-metric `<Stat> by day` chart, and expandable day-by-day timeline with item gains and potion usage.
  - `pages/items/` & `pages/insights.tsx`: Aggregated item, perk, pack, and encounter analytics.
  - `pages/settings.tsx`: Live capture toggle, file path shortcuts, diagnostics, and auto-update controls.

### Tests (`test/`)
- `test/` mirrors `src/`: the test of `src/main/storage/db.ts` is `test/main/storage/db.test.ts`.

## Data Storage

All persistent app data lives in `%APPDATA%\treehouse\`:
- `tracker.db` (+ `-wal` / `-shm`): Runs, final builds, snapshots, events, fights, fight items, raw readings, coverage marks (`run_marks`, `docs/decisions.md` 46), item names, and save-match tombstones.
- `settings.json`: User preferences (`liveCapture`).
- `icons.json`: Cached sprites extracted from `data.win` (regenerated automatically on game update or `CACHE_VERSION` bump).

## Raw readings

Events, combats and snapshots are what the rules in `reduce.ts` made of the readings at the time. The readings themselves are kept too, so that a rule can be run again over a run already played (`docs/decisions.md` 32).

### Table

`run_readings (run_id, seq, first_t, last_t, count, begins, data)`, primary key `(run_id, seq)`, deleted with its run (`ON DELETE CASCADE`).

- A row is one chunk: `count` consecutive readings taken from `first_t` to `last_t`, numbered `seq` from 0 within the run.
- `data` is zlib-deflated text, one reading a line. A line is the whole `Sample` as JSON or, for a reading that differs from the one before only in its time, the milliseconds between the two. Nothing is left out and no field is named in the code, so whatever `Sample` gains is kept with it.
- A chunk is deflated against the last whole reading written before it (a zlib dictionary), which is what keeps a chunk of a few readings small. Chunks are therefore read in order from one where `begins` is 1.
- `begins` is 1 on the first chunk of a stretch: the readings from where the recorder began following the run to where it stopped. A run recorded in one sitting is one stretch. Restarting the app, or leaving a run and coming back to it, starts another.
- An index on `LENGTH(data)` gives the total size (`db.readingBytes()`, shown in Settings under Diagnostics) without reading the chunks.

### What is kept, and when it is written

- A reading belongs to the run `recorder.runId()` names once the reading is in, and to the run it named before, when that is another: the reading that ends one run and starts the next is in both.
- The first chunk of a stretch also holds the readings of the 30 seconds before it that belonged to no run (`LEAD_MS`): the menu and whatever came before the recorder took the run to have started. Other readings outside a run are not kept.
- Readings wait in memory and are written as a chunk when the oldest has waited 5 seconds or 32 are held (`CHUNK_MS`, `CHUNK_READINGS`), and at once when the recorder reports a change the views show (a run starting or ending, a combat, a rating), when the run goes, when the reader stops being attached, and when the app closes. A crash loses 5 seconds of readings at most.
- A chunk for a run that has been deleted in the meantime is dropped.

### Replaying

`db.runReadings(runId)` returns the readings in order, one list for each stretch. `rederive` (`recorder/rederive.ts`) feeds each stretch through `reduce` from its initial state, as the recorder met it, and collects the events and combats that fall between the run's start and its end; like the recorder, it does not log a rejoined run's shelf twice.

```
bun run rederive <database file> <run id>             every row, stored beside rederived
bun run rederive <database file> <run id> --changes   only the rows that differ
```

The script opens the database read-only (`openDatabase(file, true)`) and writes nothing. The middle column is blank for a row that is the same, `~` for the same at another time, `<` for stored only and `>` for rederived only.

Two things are not the same in a replay. The game's own match record (a `match` action) is imported again, which changes nothing. And if the app was started while a finished run's end screen was up, and the next run began more than 30 seconds after leaving it, the replay takes that run to start earlier than the recorder did, at the first of its readings and not at its first shop (decision 19).

### Writing a re-derivation back (not built)

It would be done per run, after a dry run and with a copy of the database put aside:

1. In one transaction, delete the run's `events`, `fights` (their `fight_items` go with them) and `snapshots`, and set `gold_gained` and `gold_spent` to 0, since those are sums of what the recorder reports as it goes.
2. Replay each stretch and apply its actions to that run's id as `createRecorder` does: `event`, `fight`, `snapshot`, `progress`, `end` and `rating`. Skip `start` (the row exists, and `db.startRun` might join a different run) and `match` (the game's record is already imported).
3. Leave the run's `run_marks` alone: they say where the recorder was following, which a replay does not change. Skipping `start` and `left` keeps it from adding to them.
4. Leave alone what the game's record filled in for a run with `source = 'both'`: `encounters`, the final build, and the `level`, `max_hp` and `income` it replaced. `progress` and `end` write those three from the readings, so put the record's values back afterwards.
