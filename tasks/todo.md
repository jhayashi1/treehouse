# Rename App & Repo to Treehouse (An Oaken Tower Companion)

- [x] Inspect all references to `Oaken Tracker`, `oaken-tracker`, and `oaken-tower-stats` across code, build config, scripts, and docs
- [x] Add `src/main/user-data.ts` to pin `userData` to `%APPDATA%\treehouse` with one-time migration from `%APPDATA%\oaken-tracker`, plus unit tests in `src/main/user-data.test.ts`
- [x] Update app name, subtitle, package/builder/updater config, renderer titles, tests, and docs (`package.json`, `electron-builder.yml`, `src/main/index.ts`, `src/main/updates.ts`, `src/main/db.test.ts`, `src/renderer/index.html`, `src/renderer/components/app-shell.tsx`, `scripts/shots.ts`, `README.md`, `AGENTS.md`, `docs/architecture.md`, `docs/decisions.md`)
- [x] Rename GitHub repository to `jhayashi1/treehouse`, update GitHub description to "An Oaken Tower companion", set Steam homepage link, and verify `git remote -v`
- [x] Run `bun run types`, `bun run lint`, `bun run test`, `bun run build`, and `bun run shots`, then visually inspect rendered screenshots
- [x] Anonymize opponent names and local user paths in `scripts/shots.ts`, save demo screenshots to `docs/screenshots/`, and embed them in `README.md` with the Oaken Tower Steam link

# Plan: Keep the types added to items

- [x] Read `extraTypes` as `LiveItem.addedTypes`
- [x] Store them with combats and snapshots, and use them to tell what an essence was used on
- [x] Show them in item tooltips and on the final build
- [x] Tests, docs, checks and screenshots
- [ ] Confirm with `bun run probe` in a running game after using an essence
