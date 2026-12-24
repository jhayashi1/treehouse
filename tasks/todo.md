# Visual Redesign — Option A (Unified Top Ribbon & Carved Oak)

- [x] Update design tokens & utilities in `src/renderer/styles.css` (`Sitka Display` heading font, warm carved-oak palette, subtle fractal grain, double-bevel brass plaques, atmospheric hero header, ribbon tab & flawless row styles)
- [x] Update Electron `titleBarOverlay.height` in `src/main/index.ts` to match the `46px` top ribbon
- [x] Replace duplicate TitleBar + Sidebar in `src/renderer/components/app-shell.tsx` with the Unified Top Ribbon + `Game vX | App vY` status strip
- [x] Upgrade shared UI chrome (`page.tsx`, `stat-tile.tsx`, `section.tsx`, `segmented.tsx`) with display serif headers, carved plaques (replacing `MagicCard` glow), and tighter corner geometry
- [x] Enhance data views (`runs.tsx`, `run/index.tsx`, `items/index.tsx`, `items/inspector.tsx`, `insights.tsx`) with flawless row flair, 10-trophy sprite rack / perk crest, featured spotlight plaques, and rarity-lit Item Inspector drawer
- [x] Prefer Oaken Tower game sprites via `<StatIcon>` over Lucide icons across top ribbon nav, trophy rack, run facts, live cards, and fight timeline
- [x] Remove obsolete `10-sidebar-collapsed` shot from `scripts/shots.ts`
- [x] Verify with `bun run types`, `bun run lint`, `bun run test`, `bun run build`, and `bun run shots`, then visually inspect rendered wide + narrow PNGs
