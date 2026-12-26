# Lessons

## Read the scaffold before choosing a stack
- **What happened**: I picked pnpm, TypeScript 7 and my own code style, then had to redo the setup when pointed at the scaffold templates.
- **Rule**: Before installing anything in a new JS/TS project, read the scaffold templates and match their package manager, pinned versions, ESLint config, tsconfig and script names.
- **Rule**: If the project has a frontend, confirm the UI kit before building. For this project it is shadcn/ui and Magic UI, not the Material UI the scaffold lists.

## Do not launch the app window unasked
- **What happened**: I launched the Electron app five times in a row to take screenshots while the game was running, and was told "stop launching".
- **Rule**: Do not open the app (or any window) on this machine without asking first. Check work with tests, lint, type-check and builds. If a visual check is needed, ask, and do it in one launch.

## Electron could not run from the session's scratch folder (the project has since moved)
- **What happened**: Electron 45 exits at startup here because the folder's permissions carry an app-private entry that Chromium's sandbox cannot read through. `--no-sandbox` does not help.
- **Rule**: From this folder, point `ELECTRON_OVERRIDE_DIST_PATH` at a copy of `node_modules/electron/dist` kept in a normal folder. In a normal project folder none of this is needed.
- **Rule**: In an ESM main process, never `await app.whenReady()` at the top level. Electron waits for the module to finish loading before it fires ready, so it deadlocks. Use `app.whenReady().then(...)`.

## The session's scratch folder was virtualized (the project has since moved)
- **What happened**: pnpm's default linked `node_modules` broke because the session folder under `%APPDATA%` is redirected by Windows app virtualization, so directory junctions point at paths that do not resolve.
- **Rule**: In this folder use a flat `node_modules` (bun's default, or pnpm `node-linker=hoisted`). Expect long paths: tools without long-path support can fail.

## A catch-all hid a real failure
- **What happened**: Importing the game's match record ran inside the recorder's transaction and tried to open its own. The error was swallowed by a `try/catch` meant only for records that fail to decode, so a finished live run was silently never joined to its save record. An integration test caught it.
- **Rule**: Catch only the one failure that is expected, around the one call that can raise it. Never wrap database work in a catch that exists for parsing.
- **Rule**: Anything that writes to the database gets a test that runs the real SQL (`openDatabase(':memory:')`), not only tests of the pure logic around it.

## Look at the screens without opening a window
- **What happened**: Type-check, lint and unit tests all passed while your own items showed 0 damage in recorded fights and the Items table ran off the right edge. Both only showed up in pictures of the screens.
- **Rule**: After changing a screen, run `bun run build` then `bun run shots` and read the pictures in `out/shots`. It renders every screen in a headless browser with data from the real main-process code, and opens no window.
- **Rule**: When merging readings over time, a field missing from the newer reading keeps its old value. Test with a reading that lacks the field, not only one that has it at zero.

## Rules guessed from one example were mostly wrong
- **What happened**: The recorder's rules for purchases, rerolls and upgrades were written from a single observed purchase. A real run broke nearly all of them: offers linger or leave differently than assumed, potions never join the tower, upgrades replace the copies with a new item, rerolls can be free, and experience is bought with gold.
- **Rule**: Before trusting rules about another program's behaviour, record a real session (`bun run capture`), replay it (`bun run replay <file>`), and read the raw changes next to what the rules made of them. Turn each surprise into a test taken from the real readings.
- **Rule**: When a whole class of readings looks odd at once (offers piling up, a health bar that never moves), suspect the reader before the rules. Here the game keeps destroyed objects in memory and the reader was counting them.

## A value with the right name can be the wrong value
- **What happened**: `enemy_fake_name` looked like the opponent's name and was recorded for every fight. It was an unused placeholder; the real name sits in the opponent's own record.
- **Rule**: Check a value against something that should make it change (here, 13 different opponents) before showing it to the user.

## Totals kept only in memory do not survive a restart
- **What happened**: Gold gained and spent were tallied in the recorder's memory and written as totals, so resuming a run part-way overwrote them with the second half's figures.
- **Rule**: Report changes since the last save and let the database add them up.

## Parallel helpers need their own folders
- **What happened**: Several helpers edited one folder at once. They had to be told which files to leave alone, saw each other's half-finished changes as failures, and one build could trip another.
- **Rule**: Give each parallel piece of work its own git worktree and branch, and merge when it passes its checks.
- **Rule**: Agree the shared types first, in one commit, before the pieces that depend on them start.

## Game Icons First
- Prefer Oaken Tower's own extracted sprites via `<StatIcon stat='...' />` (e.g., `lives`, `day`, `damage`, `maxhp`, `trophies`, `gold`, `reroll`, `lucky`, `cooldown`) over generic Lucide icons wherever a matching game sprite exists.

## The Live page never scrolls
- **What happened**: The day cards were sized as if a fight's panels were never taller than its towers. A long damage list made the page taller than the window and a scrollbar appeared.
- **Rule**: The Live page is exactly as tall as its window. Size by flex, not by a formula that assumes how tall another part is: the day strip gives up height first, then the towers are drawn smaller, then a panel scrolls within itself.
- **Rule**: When sharing leftover shrink between flex items, keep every `flex-shrink` at 1 or more. Factors that sum to less than 1 only hand out that fraction of the missing space, and the rest overflows.
- **Rule**: Check a layout change at 640, 820 and 1040 high, with the longest damage list the sample data has.

## Ranked rating
- **What happened**: The rating change read about 100 too high. The game takes 100 rating as a ranked run starts, so the rating read during a run is not what the player came in with.
- **Rule**: Check a derived figure against the game's own screen for the same run before trusting it, and compare one run's end with the next run's start in the stored records.

## Do not over-label
- **What happened**: Rows and sections kept getting a subtitle or an explanatory line under them ("hits both towers", "not from an item"), and several commits were spent taking them out again.
- **Rule**: A thing gets its title or its game symbol, once. No subtitle, description line or caption; a tooltip only where a figure cannot be read without it. See AGENTS.md 8.
- **Rule**: Before adding helper text, look for an earlier commit that removed the same kind (`git log --grep=subtitle`).

## Keep the record in the repo
- **What happened**: Decisions and findings from a long session lived only in the conversation.
- **Rule**: Record a settled decision or a verified fact about the game in `docs/` and `AGENTS.md` in the same commit as the change. See AGENTS.md 9.

## A rule checked on four runs is not a law
- **What happened**: The ranked stake was added to every run's first rating because four runs in a row read 100 low from their first reading. A fifth was read before the game took the stake, and its change read 100 too low.
- **Rule**: When a correction rests on when the game does something, find the moment it does it, or make the rule notice the other order. Say in the decision how many cases it rests on.

## A positioned wrapper moves everything placed inside it
- **What happened**: The damage list's name wrapper was made `relative z-10` to sit above the new hit flash. The figures under the name are placed against the row, so they slid down onto the damage bar and were cut to the name's column.
- **Rule**: Before adding `relative` to an element, look for `absolute` children placed against something further out. To put a decoration behind content, give the row `isolate` and the decoration `-z-10`.

## Hidden text can make the whole window scroll
- **What happened**: Screen-reader text (`sr-only`) inside the build history's scrolling table is positioned absolutely, and nothing around it was positioned. It was laid out against the page, so the app's frame could be scrolled by up to 215 pixels and the top bar slid out of sight. The overflow report did not show it. Once there was a check for it, it also found an older case: the label of an empty tower slot let an opened day scroll the frame by over 1,000 pixels.
- **Rule**: An element that scrolls gets `relative`. The page's own scroll area has it, which holds everything on a page.
- **Rule**: `bun run shots` now fails when the frame can be scrolled. See AGENTS.md 13.

## The pictures stopped short of the user's window
- **What happened**: The build history was checked at 1304 and 1024 and called done. The user's window is 1920 wide, where a width capped in pixels left a quarter of the section empty, and they had to send a screenshot to say so.
- **Rule**: Check a layout at the width it is used at, not only the ones the script happened to have. `bun run shots` now takes 1920 as well. See AGENTS.md 13.

## A mockup and a guess both had the data wrong
- **What happened**: The approved mockup counted a star that was paid for as another copy. Then a fix for merges assumed the copies lost and the item gained share a reading; a count over the database found none that did, and the real gap was 0.3 to 0.7 s.
- **Rule**: Count over every recorded run before writing the rule, not after, and tell the user where the result differs from the mockup they approved.

## The first measurement measured the wrong thing
- **What happened**: A picture showed the top bar pushed up. The first check read the document's own scroll height and said 0 with and without the fix, because it was `body` that could be scrolled. Trusting it would have dismissed a real fault.
- **Rule**: When a measurement disagrees with a picture, doubt the measurement. A fix is proven by a figure that is wrong without it and right with it.

## Throwaway scripts were rewritten every time
- **What happened**: Pictures at another width or of another run each needed an edited copy of `shots.ts` and a copy of the database. Several failed on slips in the copy, two on opening one database at once, and an empty `python` call hung for two minutes.
- **Rule**: The second time a script needs the same change, build it in as an option.
