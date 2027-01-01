# Crux design

Calm and exact: a trading account that feels like a well-made phone app. Direction approved by the founder on 2026-12-27.

## Rules
- **Black ground, graphite panels.** Things are told apart by tone and an 8px gap. No outlines round panels, no glows, no gradients.
- **Orange means "the one thing to do here".** One filled orange button per screen.
- **Green and red mean trades and prices only.** Amber means a warning. Nothing else is coloured.
- **One typeface: Geist.** Sentence case, never spaced capitals. Nothing under 12px. Headlines are medium weight with tight tracking (-0.045em).
- **Numbers lead.** The price or balance is the largest thing on its screen.
- **Say it plainly.** Fees and warnings are written where the decision is made. A number we don't know is never guessed: it is left out (one quiet line names checks that couldn't be made), or "—" where a table needs the cell. Something that hasn't moved is grey, not green.
- **Keys only help, never trade.** On a coin page / searches, B and S open the ticket, J and K change coin. No key places a trade there.
- **Lists don't sell.** No one-click buy in a coin list: the safety checks have to run first.
- **Pages don't wait.** Show what is known at once; slow look-ups run behind it.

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

## Crux Desk (components/command)
- The page opens on one question, the message box and whole orders to start from. Once there is a conversation, the box stays at the bottom.
- Words are said on the page itself; only things to act on (a plan, a coin, a scan) get a panel.
- A picked choice is white. Orange is Confirm, or Log in when logged out.

## Your position (components/coin/PositionCard)
- Led by what selling everything would pay, from the route a sale takes, never by the chart's price. No quote is "—".

## Phones (below 1024px)
- Coin page order: name, price, line chart (`ProChart simple`), checks, facts, trades.
- Buy and sell is a sheet. `SlideToTrade` places the order; a tap never does.
- Touch targets are at least 40px.

## The signature (components/ui/FillMark)
- The mark's four arms wait apart while an order travels and join when the chain confirms it. Joined means confirmed, always: never show it for something that hasn't happened.
- Used by the trade ticket, the phone sheet (`FilledSheet`), Crux Desk's "Bought" and the home page's Desk example. Nowhere else, so it keeps its meaning.

## Motion
- One ease: `cubic-bezier(0.16, 1, 0.3, 1)`. Presses 150ms, switches and small moves 300ms, sheets 380ms, the signature 620ms.
- Move only `translate`, `scale` and `opacity`. Nothing bounces, nothing fades in on scroll, and no one ever waits for an animation to trade.
- Live prices use `RollingPrice`: only changed digits move. "Reduce motion" turns all of it off.

- The home page's metal X (`HeroX`, drawn by lib/metalX.ts) stands alone: nothing is ever drawn over it (founder, 2027-01-01), and the first screen shows it whole with the top of the price card below. It joins once, then only answers the mouse or scroll, turning to face the reader. It never moves by itself, and it is the one decorative motion on the site.

## Icons
- `Glyph` (components/ui/Glyph.tsx) is the only icon set: 24 grid, weight 2, square ends, sharp corners, straight and 45° lines, like the mark. Add new icons there.
