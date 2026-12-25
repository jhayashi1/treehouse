<p align="center">
  <img src="build/icon.png" alt="Treehouse icon" width="96" height="96" />
</p>

<h1 align="center">Treehouse</h1>

<p align="center">
  <strong>An <a href="https://store.steampowered.com/app/3400960/Oaken_Tower/">Oaken Tower</a> companion</strong> — live run tracker and stats for Windows.
</p>

<p align="center">
  <img src="docs/screenshots/live-combat.png" alt="Treehouse live combat view" width="900" />
</p>

## Features

- **Live view**: Reads the running game to display both towers, real-time combat bars and damage breakdown per item, shop offers and star-upgrade hints, potion/consumable usage, and day-by-day run progress.
- **Run history & detail**: Imports finished runs automatically from the Oaken Tower save file and joins them with live-recorded sessions for full day-by-day timelines, log-scale damage charts, gold income/spending, and item stat gains.
- **Items & Insights**: Tracks item win rates, pick rates, trigger counts, and pack/perk performance across your runs.
- **Auto-updates**: Checks GitHub Releases via `electron-updater` and installs new Windows builds in-app.

## Screenshots

| Live shop & upgrade hints | Run history |
| --- | --- |
| ![Live shop view](docs/screenshots/live-shop.png) | ![Run history](docs/screenshots/runs.png) |

| Run detail & day-by-day timeline | Item stats |
| --- | --- |
| ![Run detail](docs/screenshots/run-detail.png) | ![Item stats](docs/screenshots/items.png) |

## Requirements

- **Windows (x64)** (live memory capture uses Win32 APIs via `koffi`, and the packaged app targets Windows NSIS).
- **Bun** (`1.3.x`, see `packageManager` in `package.json`) and **Node.js 26+** (for built-in SQLite in tests, `electron-builder`, and `semantic-release`).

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

- **App data**: Stored under `%APPDATA%\treehouse` (`tracker.db`, `settings.json`, and extracted `icons.json`) for both dev and packaged builds (automatically migrated from `%APPDATA%\oaken-tracker` on first launch).
- **App icons**: Located in `build/icon.png` (window icon) and `build/icon.ico` (Windows executable and NSIS installer).
- **Releases**: Trigger the **Release** GitHub Actions workflow to run lint/types/tests and then `semantic-release`, which increments the version from Conventional Commits, generates release notes containing all commit messages, commits and tags `package.json`, and publishes the Windows installer and `latest.yml`.

## Disclaimer

Treehouse is an unofficial, fan-made companion app and is not affiliated with, endorsed by, or connected to **Oaken Tower** or its developers in any way.
