# Design review of Oaken Tracker

Start with [the review](review.md). The mockups are still pictures of proposed screens: nothing in the app has changed. The HTML files open in any browser on Windows and need no network.

## Mockups

| Screen | Page | Picture | Shows |
| --- | --- | --- | --- |
| Live, mid-fight | [html](live-fight.html) | [png](live-fight.png) | The recommended direction: both towers on a stage, items beside them, days below |
| Live, in the shop | [html](live-shop.html) | [png](live-shop.png) | Your tower stays put; the shop points out the offer that completes a star |
| Live, other states | [html](live-other-states.html) | [png](live-other-states.png) | Chest reward, encounter, getting ready, game not running |
| Live, mid-fight, second direction | [html](live-fight-ledger.html) | [png](live-fight-ledger.png) | No towers: health over time and items face to face |
| Run detail | [html](run-detail.html) | [png](run-detail.png) | One chart of all 13 days, with day 12's fight open |
| Runs | [html](runs.html) | [png](runs.png) | Grouped by date, builds as framed slots, perks as filters |
| Items | [html](items.html) | [png](items.png) | Items with three or more runs first, the rest as small cards |
| Insights | [html](insights.html) | [png](insights.png) | The finding as the heading, one square per run |
| Direction | [html](direction.html) | [png](direction.png) | Colours, type, buttons, plates, slot frames |

The two Live pages at the smallest window the app allows: [fight](live-fight-small-window.png), [shop](live-shop-small-window.png).

## Current and proposed

| Current | Proposed | What changed |
| --- | --- | --- |
| [Live, fight](current/live-fight.png) | [new](live-fight.png) | Six boxes and thin bars become one top bar and a stage |
| [Live, shop](current/live-shop.png) | [new](live-shop.png) | A list of names and prices becomes a shelf that knows what you hold |
| [Live, waiting](current/live-waiting.png) | [new, bottom right](live-other-states.png) | An empty page becomes your last run |
| [Run detail](current/run-detail.png) | [new](run-detail.png) | A gold chart and two 13-row tables become one day chart (same run in both) |
| [Runs](current/runs.png) | [new](runs.png) | Named chips become slots; repeated dates become groups |
| [Items](current/items.png) | [new](items.png) | One long table with dashes becomes two groups |
| [Insights](current/insights.png) | [new](insights.png) | Three tabs become one page with a heading that says something |

## Where the numbers come from

- Runs, Items and Insights use your save file as it was on December 23, 2026: 11 finished runs. The unfinished run is the scripted one from `bun run shots`.
- The Live and run detail pages use your recorded casual run that ended on day 13. The fight is day 9, about 11 seconds in. The shop is day 11, after one reroll. The chest is the real reward from that day.
- That recording has no opponent names. "Maelle" is borrowed from the shots script; the run page says "Opponent".
- "Not read" on days 1 to 4 is real: the health readings in that early recording contradict the results.
- The packs are the ones in play during the run, not the ones stored with it. The review explains why those differ.
- Encounter characters come from the shots script. Items has the live figures of one recorded run, so your own page would be fuller.

The mockups hold copies of the game's art, taken from your installed game. Keep them in this private repository.
