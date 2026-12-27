# Crux design

Calm and exact: a trading account that feels like a well-made phone app. Direction approved by the founder on 2026-12-27.

## Rules
- **Black ground, graphite panels.** Things are told apart by tone and an 8px gap. No outlines round panels, no glows, no gradients.
- **Orange means "the one thing to do here".** One filled orange button per screen.
- **Green and red mean trades and prices only.** Amber means a warning. Nothing else is coloured.
- **One typeface: Geist.** Sentence case, never spaced capitals. Nothing under 12px. Headlines are medium weight with tight tracking (-0.045em).
- **Numbers lead.** The price or balance is the largest thing on its screen.
- **Say it plainly.** Fees and warnings are written where the decision is made. A number we don't know is "—", never a guess.

## Tokens (app/globals.css)
| Token | Dark | Use |
|---|---|---|
| void | #000000 | page |
| panel | #111113 | panels |
| panel-2 | #1c1c1f | fields, chips, quiet buttons |
| raise | #2a2a2e | picked or hovered |
| signal | #ff5a0a | the main action |
| up / down | #2fd67b / #ff5c5c | trades and prices |
| gold | #f5b13d | warnings |
| chrome / muted / dim | #f5f5f7 / #a6a6ad / #8b8b93 | text |

The light theme has its own values in the same file. Corners: 8, 12, 16, 24px; buttons and fields in a bar are pills.

## Navigation
- `HeaderBar` (components/site/AppHeader.tsx) is the only top bar. Its links come from `MAIN_NAV` and `MORE_NAV` in lib/site.ts.
- `BottomTabs` is the phone's menu. It steps aside on coin pages, which have their own Sell / Buy bar.

## Phones (below 1024px)
- Coin page order: name, price, line chart (`ProChart simple`), checks, facts, trades.
- Buy and sell is a sheet. `SlideToTrade` places the order; a tap never does.
- Touch targets are at least 40px.
