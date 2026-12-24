<p align="center">
  <img src="build/icon.png" alt="Oaken Tracker icon" width="96" height="96" />
</p>

<h1 align="center">Oaken Tracker</h1>

<p align="center">
  Live run tracker and stats companion for <strong>Oaken Tower</strong> on Windows.
</p>

## Features

- **Live view**: Reads the running game to display both towers, real-time combat bars and damage breakdown per item, shop offers and star-upgrade hints, potion/consumable usage, and day-by-day run progress.
- **Run history & detail**: Imports finished runs automatically from the Oaken Tower save file and joins them with live-recorded sessions for full day-by-day timelines, log-scale damage charts, gold income/spending, and item stat gains.
- **Items & Insights**: Tracks item win rates, pick rates, trigger counts, and pack/perk performance across your runs.
- **Auto-updates**: Checks GitHub Releases via `electron-updater` and installs new Windows builds in-app.

## Requirements

- **Windows (x64)** (live memory capture uses Win32 APIs via `koffi`, and the packaged app targets Windows NSIS).
- **Bun** (`1.3.x`, see `packageManager` in `package.json`) and **Node.js 24+** (for built-in SQLite in tests and `electron-builder`).

## Development

```bash
bun install
bun run start
```

### Scripts

| Command | Purpose |
| --- | --- |
| `bun run start` | Run the Electron app in development mode (`electron-vite dev`) |
| `bun run build` | Build main, preload, and renderer bundles into `out/` |
| `bun run package` | Build and package a Windows NSIS installer into `dist/` (without publishing) |
| `bun run lint` | Run ESLint across the repository |
| `bun run types` | Run TypeScript type-checking (`tsc --noEmit`) |
| `bun run test` | Run the Vitest test suite |
| `bun run shots` | Render screenshots of each screen into `out/shots` without opening an app window |
| `bun run capture` / `bun run replay` | Record and replay raw live-reader sessions for debugging |

## Data & Releases

- **App data**: Stored under `%APPDATA%\oaken-tracker` (`tracker.db`, `settings.json`, and extracted `icons.json`) for both dev and packaged builds.
- **App icons**: Located in `build/icon.png` (window icon) and `build/icon.ico` (Windows executable and NSIS installer).
- **Releases**: Trigger the **Release** GitHub Actions workflow (`patch`, `minor`, or `major`) to run lint/types/tests, bump and tag `package.json`, and publish the Windows installer and `latest.yml`.
