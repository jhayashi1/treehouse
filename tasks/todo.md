# Subtle Visual Candy Polish

- [x] Add CSS motion primitives (lantern spotlight, rarity glints, flawless sheen, upgrade shimmer, combat trigger/row pulse, floating deltas, reduced-motion guard) and `MotionConfig` in `src/renderer/main.tsx`
- [x] Add sliding brass indicators (`layoutId`) on `AppShell` nav, `Segmented`, and `Insights` tabs, plus tactile row hover polish across `Runs`, `Items`, and `Insights`
- [x] Add cursor-tracking lantern spotlight on `StatTile`, `Items` highlights, and `Shop` offers, plus breathing glow & sheen on 3rd-copy shop upgrades
- [x] Add Live combat kinetic feedback: trailing HP ghost bar, tower cell trigger pulse + row hit flash, bidirectional tower↔damage hover highlight, and `TopBar` floating deltas / XP transition
- [x] Add Live stage scenery crossfade, quiet panel transitions, and subtle scene-tuned ambient motes canvas
- [x] Add `NumberTicker` on `RunDetail` facts, smooth bar sweeps (`StatTile`, `Contribution`, `WinRate`), staggered page settle, and smooth `Day by day` accordion animation
- [x] Run `bun run types`, `bun run lint`, `bun run test`, `bun run build`, `bun run shots` (including heights 640 / 820 / 1040), visually inspect PNGs, and commit + push via `/git-commit-push`

# Plan: Keep the types added to items

- [x] Read `extraTypes` as `LiveItem.addedTypes`
- [x] Store them with combats and snapshots, and use them to tell what an essence was used on
- [x] Show them in item tooltips and on the final build
- [x] Tests, docs, checks and screenshots
- [ ] Confirm with `bun run probe` in a running game after using an essence

# Plan: How the build changed over a run

- [x] Return each day's build from the stored snapshots (`RunDetail.builds`), tested against real SQL
- [x] Shape it for the views in `lib/build-history.ts`: new places, items gained and sold, lanes, a day's changes
- [x] `Build history` section with a Towers and an Items view
- [x] Step through the days in the final build's panel
- [x] Types, lint, tests, build, screenshots with sample data and recorded runs
- [x] Docs

# Plan: Lay files out as in the other TypeScript projects

- [x] Move `views/` to `pages/`, game components to `components/game/`, main process files to `game/` and `storage/`, tests to `test/`
- [x] Rewrite imports, config globs and docs
- [x] Types, lint, tests (459 before and after) and build
- [x] Compare every screenshot with one taken before the move

# Plan: Count all the damage in the bar in an item's figure

- [x] Check on recorded combats how much bleed and shock the items log
- [x] `itemDamage` for the figure and its order, in the Live damage panel and Last combat
- [x] Rows under the items keep only what no item is credited with
- [x] Tests and docs
- [x] Types, lint, tests, build and screenshots at three widths and three heights, also from recorded runs
