# AGENTS.md

Working guide and hard-won lessons for agents contributing to **Treehouse** (`treehouse`), an Oaken Tower companion.

See also:
- [docs/architecture.md](docs/architecture.md) — process layout, data flow, and persistence
- [docs/decisions.md](docs/decisions.md) — architectural and product decisions (and why)
- [docs/game-internals.md](docs/game-internals.md) — verified Oaken Tower memory, save, and asset internals

## Stack & Commands

- **Package manager**: `bun` (`packageManager` in `package.json`). Use `bun run <script>`.
- **Runtime**: Electron 45 (`electron-vite`), React 19, Tailwind CSS v4, shadcn/ui + Magic UI, TanStack Router & Query, Recharts, built-in `node:sqlite`, `koffi` (Win32 FFI).
- **Checks** (run before considering any change done):
  - `bun run types` — `tsc --noEmit`
  - `bun run lint` — ESLint (includes `perfectionist` sorting and aligned `key-spacing`)
  - `bun run test` — Vitest (`vitest run`)
  - `bun run build` — production main/preload/renderer build into `out/`
  - `bun run shots` (or `bun run shots --only=<prefix>`) — headless Chromium screenshots at 1304, 1024 and 1920 wide, in `out/shots`, `out/shots/narrow` and `out/shots/wide`

## Non-Negotiable Rules & Lessons Learned

### 1. Never launch the Electron app window unasked
- Do **not** run `bun run start` or `bun run preview` or open any window on the user's machine unless explicitly asked (the user may be mid-run in Oaken Tower).
- Verify UI changes by running `bun run build` followed by `bun run shots` and reading the rendered PNGs (see 13). Check the overflow report printed by `shots.ts`.

### 2. Never run `koffi` native scripts under Bun
- Running scripts that load `koffi` (Win32 `ReadProcessMemory`) with `bun` crashes with a panic in `napi_reference_unref` during finalization.
- Always run `koffi` scripts with Node via `./node_modules/.bin/tsx` (as `bun run probe` and `bun run capture` do).

### 3. Windows AppData & MSIX virtualization
- The app pins `userData` to `%APPDATA%\treehouse` before `app.whenReady()` so dev and packaged builds share one database (auto-migrating from `%APPDATA%\oaken-tracker` on first launch).
- Processes launched as children of an MSIX/Microsoft Store app (such as Store Claude Desktop) have `%APPDATA%` transparently redirected by Windows VFS into `%LOCALAPPDATA%\Packages\<package>\LocalCache\Roaming\treehouse`. Never launch the app from inside an MSIX sandbox if you want it to read/write the real database.

### 4. Never guess game internals — verify empirically
- Variable names can be misleading (e.g., `enemy_fake_name` is an unused placeholder; `enemyStatsJson` is the player's own record; `buffBot` arrows appear on items that merely *watch* a neighbour, not only items that buff it).
- Verify against `oakenTower.exe` / `data.win` / `locales/en.json`, real captures (`bun run capture` + `bun run replay`), or a read-only `tsx` check before shipping assumptions.
- Remember `cooldownTemp` is divided by `speedup` during combat (`incombat === 1`) but **not** outside combat.

### 5. Hold combat state through the post-fight screen
- When a fight ends, `incombat` flips to `0` (`phase` becomes `'between'`) while the opponent's tower and health bars are still on screen.
- Anything derived from "currently fighting" (such as `fatigue` and pre-fight `before` stats in `src/renderer/lib/live.ts`) must stay held while `sample.items.some((item) => item.team !== 1)`, or values will vanish and dump into "Other damage" right after the fight ends.

### 6. Database & Recorder discipline
- **Real SQL tests**: Anything touching SQLite must have a test running `openDatabase(':memory:')`, not only pure reducer tests.
- **Migrations are append-only**: Never edit an existing entry in `MIGRATIONS` (`src/main/storage/db.ts`); always append a new migration.
- **Delta persistence**: Report deltas (e.g., `goldGained`, `goldSpent`) and let SQLite accumulate them so restarting mid-run never overwrites earlier totals.
- **Narrow `try/catch`**: Catch only the specific expected failure (e.g., decoding an incomplete match blob), never wrap DB transactions inside a parsing `try/catch`.
- **Save-import tombstones**: Deleting a run from `runs` must mark `save_matches.deleted = 1` for its `save_hash` so `otSave.ini` does not re-import it.
- **Merging readings**: When merging counters/stats over time, a field missing from a newer reading keeps its previous value.
- **Raw readings**: Every `Sample` of a run is stored whole in `run_readings` (`docs/decisions.md` 32), so anything added to `Sample` is kept on disk for every run: nothing personal goes in it. After changing a rule in `reduce.ts`, `bun run rederive <database file> <run id> --changes` shows what it would make of a recorded run, without writing.
- **Halves of one action**: One thing in the game can be read in two halves a reading apart: the gold of a purchase before its offer leaves, the hit that ends a combat with no count of it, skills that come and go between two readings. A rule that needs both halves holds the first for a moment (`swapping`, `choosing`, `metGoneAt`, `judged` in `reduce.ts`) and never guesses the second.

### 7. Electron ESM startup & parallel work
- Never `await app.whenReady()` at the top level of an ESM main process (it deadlocks); use `void app.whenReady().then(...)`.
- When running parallel helpers/agents, give each writer its own git worktree and branch, and agree on shared types first.

### 8. Say it once: no subtitles or helper captions
- A section, page header, stat tile, table row or figure gets its title or its game symbol and nothing under it. Do not add a subtitle, a description line or an explanatory sentence; several commits exist only to remove them (`git log --grep=subtitle`).
- Explain in a tooltip only where a figure cannot be read without it. Empty states and Settings may say what is missing or what a switch does.
- This is about what is on screen. Accessible names and code comments are unaffected.

### 9. Keep these documents current
- These files are the project's long-running record. A change that settles a decision or a fact about the game updates them in the same commit:
  - `docs/decisions.md`: product and architecture decisions, numbered, each with Context, Decision and, where it matters, Consequence.
  - `docs/game-internals.md`: what has been verified about the game's memory, save and assets.
  - `docs/architecture.md`: process layout, data flow and persistence.
  - `AGENTS.md`: rules for whoever works on the repo next.
- `tasks/lessons.md` holds the mistake behind a rule; the rule itself belongs here.

### 10. The Live page never scrolls
- The Live page is exactly as tall as its window (`docs/decisions.md` 12). Size its parts by flex, never by a formula that assumes how tall another part is, and keep every `flex-shrink` at 1 or more: factors that sum to less than 1 hand out only that fraction of the missing space and the rest overflows.
- Check a Live layout change at 640, 820 and 1040 high with the longest damage list the sample data has: `bun run shots --only=0 --height=640` puts the pictures in `out/shots/h640`.

### 11. Wording
- On screen it is a "combat", never a "fight" (`docs/decisions.md` 29). Code keeps `fight` in identifiers, files and tables.
- A gain an item keeps is marked "(permanent)"; one for the combat only, "(temporary)".

### 12. Another player's account id stays in the game
- The game's record of the opponent (`enemyString`) carries that player's Steam id. Only `src/reader/opponent.ts` reads the record, one named field at a time. Never spread it, pass it through, log it, or put a real one in a fixture, a document or a commit message.
- The game has that record a shop before the combat. An opponent is shown only once the game has shown them (`docs/decisions.md` 42).

### 13. A screen is checked at every width, on real runs, and shown
- Read the pictures of a changed screen at all three widths: 1024, 1304 and 1920. Nothing cut off at the narrow one, no empty third at the wide one. A size capped in pixels is the usual cause of the second.
- The sample run is three days long. For anything that grows with a run, also take the pictures from recorded ones: `bun run shots <tracker.db> --run=<id> --only=real-run`. Use the longest run, the one with the fullest pouch and a short one. The file is opened read-only, so the real database will do.
- Before building on a rule about recorded data, count over every run on record how often it holds, and look at each exception.
- When a picture shows a fault, measure it with and without the fix. If the first measurement finds nothing, the measurement is wrong until the fault is explained. A new check has to be seen failing once.
- Finish by showing the user the picture of the finished screen from their own run, taken after the last change, and say which widths and runs were looked at and what was not.

### 14. Where files go
- A screen goes in `src/renderer/pages/`; a component that draws something of the game in `components/game/`; any other shared one at the root of `components/`.
- A test goes in `test/` at the same path as its source in `src/`. Vitest looks nowhere else, so one left in `src/` never runs.
