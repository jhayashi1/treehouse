# Design review

Looked at on December 23, 2026: every screen as `bun run shots` draws it, the code behind them, and one full recorded run (casual, won on day 13) replayed through the recorder. Mockups are listed in [README.md](README.md).

## The four changes that matter most

1. **Give the Live page a stage.** Today the first 200 pixels are the word "Live" and six equal boxes, and the fight is a pair of thin bars below them. Put the day, trophies, lives, gold and level in one bar like the game's own, and give the rest of the page to the fight: both towers in the game's art, both health bars large, each item's numbers beside its tower. Your tower keeps the left half in every phase. The right half shows whatever faces you: opponent, shop, chest, encounter. See `live-fight.png` and `live-shop.png`.

2. **Make the shop answer "what does buying this do for me".** The game already shows names and prices. What it does not show is that you hold two spare Morning Stars and the one on the shelf makes two stars. The app knows this. It should say so, on the offer itself and in a short "one copy away" list.

3. **Tell a run as one day-by-day chart, not three tables of the same days.** A 13-day run is more than 2,700 pixels tall because gold, fights and purchases each list all 13 days again. One set of day columns holds the result, how close it was, what you took, your level and your gold. Picking a day opens its fight. The same run fits in 1,680 pixels, and you can see at a glance that days 9 to 11 were won by less than day 6.

4. **Show runs won as squares, not percentages, and lead with the finding.** All three of your losses came with Gathering; your other perks won 8 of 8. The app has this and hides it in a four-row table on the fourth page. With 1 to 9 runs behind each row, "100%" from one run ranks above "67%" from nine. One square per run shows both the record and how little it rests on.

## Direction: the tower is the page

**Principles**

- The game's art goes in one place, the stage on Live, and on every item slot. Everything else is plain wood tones with few lines.
- A picture carries the name only where you already know the picture. Tables keep the name beside it.
- Yours is on the left. That never changes, on any page.
- Colour means one thing each. Gold is a win, green is your health, red is theirs.

**Colour**, sampled from the game's own panels, then adjusted until the text passed

| Name | Hex | Used for | Contrast |
| --- | --- | --- | --- |
| Walnut | `#261c18` | page | |
| Plank | `#3a2d28` | panels; `#4d3f39` when selected | 1.3 to 1 on Walnut |
| Slot | `#19120e` | item slots, bar tracks, the top bar | |
| Copper | `#dfa15b` | selected, focus, the main action, damage bars | 5.9 to 1 on Plank |
| Cream | `#f8ead0` | text | 11.1 to 1 on Plank |
| Straw | `#cfbaa2` | quiet text | 7.1 to 1 on Plank |

Four more carry meaning: yours `#7fae45`, theirs `#d0413a`, won `#f5bf4f`, lost `#f39a8e`. The two health colours stay apart for red-green colour blindness (checked by script), but red is only 2.8 to 1 on Plank, so it is always a bar in a dark track or labelled with its number.

**Type**

- **Sitka**, bold, for page titles, item names and the big counts. The game's font table says its item names are set in Sitka, and Windows already ships it, so nothing is bundled. Fallback: Georgia. It must be set with `font-variant-numeric: lining-nums tabular-nums`, or 1,234 comes out with uneven old-style figures.
- **Geist**, already in the app, for table figures, sentences and controls.
- The game sets its numbers in Crimson Pro, which is free under the Open Font License (`@fontsource-variable/crimson-pro`, bundled the way Geist is now). I left it out: two families are enough, and Sitka's figures do the job.

**Layout**

```
+------+-----------------------------------------------+
| nav  | day  trophies  lives  gold  level        perk |  64
| 88px +-----------------------+-----------------------+
|      |  you          health  |  health    opponent   |
|      |  +-----+  +--------+  |  +--------+  +-----+  |
|      |  |tower|  | items  |  |  | items  |  |tower|  |  the stage
|      |  +-----+  +--------+  |  +--------+  +-----+  |
|      +-----------------------+-----------------------+
|      | day 1 | 2 | 3 | 4 | 5 | ...  | today          |  160
+------+-----------------------------------------------+
```

Text is left aligned, numbers right aligned, except the opponent's name, which mirrors yours.

**What I changed after checking the plan against the brief.** The first plan framed every panel in wood and copper. That is a fantasy interface kit, and it would slow down reading, so the art was cut back to the stage and the slots. The app's present look, near-black with one amber accent, is also the look most generated dashboards arrive at, which is the main reason to move the whole page to visible brown.

**The other direction for Live.** `live-fight-ledger.png` drops the towers and draws what the game does not: health over time for both sides, and items facing each other across a centre line. It is better for study and worse at a glance, and it does not feel like the game. I recommend the stage, and suggest reusing the health line later in a past fight's detail.

## What works and should stay

- Item pictures at a readable size, and the game's symbols for day, gold, lives and trophies.
- The 2x3 tower with the pouch below it. The idea is right; it needs the game's frame and more room.
- Text contrast is good everywhere except the chart axis: 6.6 to 1 or better for grey text on panels.
- Empty states that say what to do next, and honest notes such as "Recording began on day 3".
- Real links, sort headers that announce their state, and names behind every picture for screen readers.
- Settings. It is plain, clear, and says what the app does and does not touch.

## Live

- **The biggest thing is the least useful.** Six boxes of equal weight say day, gold, lives, trophies, level and max health. During a fight you want who is winning. Change: one 64 pixel bar for the counts; health bars 36 pixels tall with the numbers on them, as the game draws them.
- **Health has no direction.** 320 of 500 does not say whether you are ahead. Change: add "losing 264 a second" beside each name. The readings already hold what this needs.
- **The numbers start below the fold.** At 1304 by 820 you see one row of the items table mid-fight. Change: put each side's items next to its tower, damage first, sortable by any heading.
- **The items do not add up to the total.** On day 9 your items' own damage is 837 of 7,805 dealt. Change: end each list with a "status effects, not logged per item" row, so it sums.
- **The page rearranges itself between phases.** The opponent's tower pushes yours to half width, and the feed moves. Change: fixed halves.
- **The feed is a list of sentences.** Nine lines cover three short days. Change: one card a day, with result, items as pictures, level, rerolls. The event list stays on the run page.
- **The capture switch sits in the corner of the page you play beside.** One stray click stops the recording. It is also in Settings. Keep it there only.
- **Smaller windows.** The window can go down to 1024 by 640. The layout holds there with smaller towers and without the Triggers column (`live-fight-small-window.png`); the day cards then need a short scroll.

## Runs

- **Five rows in a row say "Dec 23, 2026".** Nothing tells them apart. Change: group by date, and lead each row with "Won on day 13" or "Lost on day 15".
- **Three columns repeat the result.** Every win has 10 trophies and every loss has 0 lives. Change: show lives for a win and trophies for a loss.
- **Item names make rows 70 to 97 pixels tall and uneven.** You know these pictures. Change: six framed slots in tower order, then the pouch, at a steady 60 pixels. Names on hover and for screen readers. You can now compare builds down the page.
- **Four tiles use 130 pixels for three facts.** Their glow on hover also suggests they can be clicked. Change: the record is the heading, and the space goes to your perks, which filter the list.
- **"Wins without losing a life" can be untrue.** It counts wins that ended on 10 lives, but lives come back: in the recorded run you went from 5 to 7 on day 8. Say "with all 10 lives left".

## Run detail

- **The title is a date.** Every other fact is more useful. Change: "Won on day 13", with the date under it.
- **"What each item did" explains 8% of the damage.** Over this run the items' own damage is 7,519 of 93,343. The note under the heading says some damage is missing, but not that it is nearly all of it, and Morning Star's 771 shock is a grey word in the last column. Change: a bar showing the split, and effects as figures beside the damage.
- **Damage taken misleads.** On day 12 you lost all 21,244 health and three lives, and the table says 1,380 taken. The opponent's poison is not in that figure. Change: work it out from your health bar, and say so.
- **Thirteen rows of "Opponent" and a win badge** do not show how close a fight was. Change: the winner's remaining health, up for you and down for them, on one scale.
- **The gold chart's days have odd widths.** It gives each reading the same width, so 15 rerolls make day 9 three times as wide as day 8, and some day labels are dropped. Change: equal day columns.
- **Mixed number styles in one column.** 7,107 sits above 11K and below 12.4K. Keep full numbers up to six digits.
- **Perk, packs and encounters are comma-separated text.** Change: the portrait, plates and pictures now being added, in one column beside the tower.

## Items

- **Four of nine columns are dashes** until you have runs recorded live. Change: leave blanks and explain them once.
- **Most rows are noise after a recorded run.** 97 of 133 items were only ever offered. Change: put them behind one line at the bottom.
- **Win rate sorts one-run items to the top.** Change: items with three or more runs get full rows; the rest get small cards below and never rank above them.
- **The headings scroll away.** Keep them in place.

## Insights

- **Three tabs hold three short tables,** and the first is about 200 pixels of content on an 820 pixel page. Change: one page, no tabs.
- **The page does not say anything.** Change: head it with the strongest finding, in words, and say when the sample is small. A simple rule is enough: a perk with three or more runs whose record differs most from the rest.
- **Restoration was in all 11 runs,** so its 8 of 11 is only your overall record. Do not let such rows top any ranking.

## Settings

- Leave the layout. Move the diagnostics text behind "Show diagnostics"; the copy button is what you need.
- "Whether that is acceptable to you in ranked play is your call" is honest and should stay.

## Shell and states

- **The sidebar takes 256 pixels, a fifth of the window, for five words.** Change: an 88 pixel rail with the game's icons over their labels.
- **Two status lines when all is well.** Change: one word, "Recording", with the detail on hover and in Settings. Say more only when something is wrong.
- **Headings.** The page name is already lit in the rail, so the heading can say something: "Won 8 of 11 runs".
- **Waiting is an empty page.** Change: show the last finished run, with its tower and a button to open it.
- **Out of sight is not gone.** When a window covers the run, keep the last reading and say it is from a moment ago. See `live-other-states.png`.
- **"That did not load"** does not say what. Use "Your runs did not load", then the reason, then "Try again".
- **Motion.** Runs and Items fade in on every visit and the tiles count up from zero, which delays the numbers you opened the page for. Drop both. Neither checks the reduced motion setting. On Live, animate only the health bars.

## Keyboard and screen readers

- The Runs list has 85 tab stops for 11 runs, because every item chip takes focus. Make the row one stop, and give the items their tooltips on hover and inside the run.
- Health bars are plain boxes. Give them a meter role with their values.
- The number of wins behind a win rate is only in a hover title. Squares and "6 of 9" put it on the page.
- Do not announce live figures as they change. The current silence is right.
- Empty slots differ from their panel by 1.08 to 1, so free spaces are hard to see. The game's frame fixes this.

## Wording

| Now | Better |
| --- | --- |
| 's tower | Maelle's tower |
| Run on Dec 23, 2026 | Won on day 13 |
| From save file (as a game mode) | Mode not known |
| Avg stars, Damage / fight | Usual stars, Damage a fight |
| Also this fight | Effects |
| 1 runs, newest first | 1 run |

## Fitting in the work already under way

- **Perk pictures and pack plates:** 36 pixels in bars and rows, 64 to 72 where the perk is the subject. Give plates one width per group; their source art has uneven clear margins, so trim it.
- **Combat symbols:** 16 pixels with the number straight after, at most three to a row, in one fixed order. Keep "Damage" and "Triggers" as words in headings: a row of bare symbols over number columns is slower to learn than to read. I found no picture in the game that means triggers.
- **Special slots:** draw their art over the frame, not instead of it, because the frame also shows the star level. The Night and Burn slots on `direction.png` show the order.
- **Star frames:** the game already has four slot frames, for no stars up to three. Use them on the tower and their colours (copper, gold, violet, red) as a 2 pixel edge at small sizes.
- **Encounters:** pictures in the run page and Insights, characters with their two skills on the stage.
- **Chests:** the right half of the stage while a reward is open, with no prices.
- **Pictures:** icons are cut at 40 to 48 pixels now. The tower and stage need the full 96, and the tower and backdrops need cutting too. Cut them from the installed game as now; do not ship them with the app.

## Broken, not just weak

1. **The opponent's tower is headed "'s tower".** The name is missing from the text (`src/renderer/views/live.tsx:346`).
2. **Leaving a run and quickly starting another records them as one.** `reduce` rides out absences under 3 seconds without checking whether the day went backwards (`src/main/recorder/reduce.ts:569`, `584`). In the capture you left a day 3 run and were in a new one 2.8 seconds after the menu was seen. The new run was stored as starting on day 3, opens with "Lost Hunter's Tome", and kept the old run's packs, so pack win rates will be wrong too.
3. **Damage taken leaves out poison and similar effects,** as described under Run detail (`src/renderer/views/run-detail.tsx:329`).
4. **"Wins without losing a life" is not what is counted** (`src/renderer/views/runs.tsx:37`, `58`).
5. **The gold chart's axis text is `#666`,** 3.1 to 1 on its panel. It was meant to use the quiet text colour.
6. **Fights with nothing recorded open to two bare headings.** Say "This fight was not recorded in detail".
7. **An item can change name.** The same item is "Arcane Bow" from the save file and "Amethyst Bow" once seen live.

## Order of work, by value against effort

| | Change | Value | Effort |
| --- | --- | --- | --- |
| 1 | Fix the seven broken things (the recorder and damage taken are the larger two) | high | small to medium |
| 2 | Colours, Sitka, corners, 88 pixel rail | high | small |
| 3 | Runs list: date groups, framed slots, perk strip | high | small |
| 4 | Win squares everywhere, and the finding on Insights | high | small |
| 5 | Live stage: top bar, fixed halves, towers, health bars | highest | medium |
| 6 | Shop: copies held, and which offer completes a star | highest | medium |
| 7 | Run page: day chart and one open fight | high | medium |
| 8 | Items: three-run split, hide never-used, fixed headings | medium | small |
| 9 | Waiting page with your last run | medium | small |
| 10 | Health over time inside a past fight | medium | medium |

Steps 2 to 4 change how the whole app feels in a few files. Step 5 should wait until the branches now changing the Live page have landed.

## For you to decide

- The stage or the ledger for Live. I recommend the stage.
- How dark the backdrops should be. They are dimmed; they can go darker, or be off.
- Whether losses are pink-red text with a skull, or something calmer.
- Whether item names may leave the Runs list, as you asked for in the feed.
