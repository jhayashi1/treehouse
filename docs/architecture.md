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
- `opponent.ts` takes the opponent's record from the game field by field; the Steam id in it is never read out (`docs/decisions.md` 32).

### 2. Main Process (`src/main/`)
- **`index.ts`**: Pins `userData` to `%APPDATA%\treehouse` (migrating `%APPDATA%\oaken-tracker` if present), enforces single-instance lock, wires IPC handlers, save watcher, live reader, icon extraction, and auto-updater.
- **`recorder/`**:
  - `reduce.ts`: Pure state machine turning `Sample` streams into `Action[]` (`start`, `progress`, `snapshot`, `event`, `fight`, `end`, `rating`, `match`).
  - `index.ts`: Applies actions inside a single SQLite transaction per sample, maintains `runId` (including holding the just-finished run ID while the end screen is up), and remembers observed item names.
- **`db.ts`**: Synchronous SQLite (`node:sqlite` `DatabaseSync`) in WAL mode with foreign keys enabled and append-only `PRAGMA user_version` migrations.
- **`save/`**: Decodes `otSave.ini` (`decode.ts`) and watches for changes (`watcher.ts`), linking save records to matching live runs (`source = 'both'`) or inserting save-only runs (`source = 'save'`).
- **`catalog.ts` & `icons.ts`**: Reads display names, rarities, and encounter text from `<gameDir>/locales/en.json` and extracts PNG data URLs from `<gameDir>/data.win` QOI/bzip2 texture pages into `icons.json` (versioned by `CACHE_VERSION`).
- **`ipc.ts` & `preload/index.ts`**: Auto-wires all IPC channels from `API_METHODS` in `src/shared/types.ts`.

### 3. Renderer (`src/renderer/`)
- React 19 + TanStack Router (`router.tsx`) + TanStack Query (`lib/queries.ts`) + Tailwind CSS v4 + shadcn/ui + Recharts.
- **`lib/live.ts`**: `useSyncExternalStore` bridge for `window.events.onLive`, also computing rolling combat DPS (`damagePace`), holding pre-fight `before` stats (`statsBefore`), and holding post-fight `fatigue` (`fightFatigue`).
- **Views**:
  - `views/live/`: Staged game view (towers, health bars + DPS, multi-color stacked combat bars, gain chips, shop/chest/encounter panels, end-screen & between-rounds summary panels, and viewport-sized day strip).
  - `views/runs.tsx`: Filterable run history with inline delete.
  - `views/run/`: Run Detail with build tower, log-scale Gold balance + spending breakdown, item contribution bars, log-scale multi-metric `<Stat> by day` chart, and expandable day-by-day timeline with item gains and potion usage.
  - `views/items/` & `views/insights.tsx`: Aggregated item, perk, pack, and encounter analytics.
  - `views/settings.tsx`: Live capture toggle, file path shortcuts, diagnostics, and auto-update controls.

## Data Storage

All persistent app data lives in `%APPDATA%\treehouse\`:
- `tracker.db` (+ `-wal` / `-shm`): Runs, final builds, snapshots, events, fights, fight items, item names, and save-match tombstones.
- `settings.json`: User preferences (`liveCapture`).
- `icons.json`: Cached sprites extracted from `data.win` (regenerated automatically on game update or `CACHE_VERSION` bump).
