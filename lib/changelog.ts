// Crux's public changelog (/changelog): what shipped, by date, newest first, in plain words. Outside research sites
// (HEY Research Lab and the like) read dated entries on our own domain as proof of shipping, so add an entry for every
// release users can notice, on the day it goes live.

export type ChangelogEntry = { date: string; title: string; items: string[] };

export const CHANGELOG: ChangelogEntry[] = [
  {
    date: "2027-01-02",
    title: "Charts for every new coin",
    items: [
      "Fixed: a new coin nobody had traded for a few minutes could open with an empty chart. Its chart now draws right away.",
      "Fixed: after a sudden crash, the price at the top of a coin page could stay at the old, higher price. It now follows the coin's real trades.",
      "The chart says when it is still loading, instead of staying blank.",
      "\"If you sold right now\" moves with every trade, and asks the market for a real selling price every few seconds.",
      "Fixed: some brand-new Solana coins showed a price hundreds of times too high at the top of their page.",
    ],
  },
  {
    date: "2027-01-01",
    title: "A new first screen",
    items: [
      "The Crux X now stands on its own at the top of the home page. Its four arms join as the page opens, and it turns to face you as you scroll.",
      "The live NVIDIA price sits just below it, on phones, tablets and computers.",
      "Already logged in? The home page now says \"Start trading\" instead of asking you to open an account.",
      "\"Launch a coin\" is one of the first buttons on the home page.",
      "Fixed: very busy new Solana coins show their whole launch within seconds, and coming back to a coin no longer leaves a hole in its chart.",
      "Fixed: the browser tab kept a coin page's name after you left that page.",
      "Fixed: pasting the address of a quiet Elysium coin could open an empty page marked Base. Coins that haven't traded lately now open on their own chain with their chart, on every chain.",
      "Save a coin with the star beside its name and find it again under Saved in the coin list.",
      "The coin list shows each coin's market cap, and keeps the list and chain you picked as you move between coins.",
      "Coin pages no longer show rows of dashes and zeros. If a check can't be made or nobody has traded a coin today, one line says so.",
      "The trade box tells you what you get and the Crux fee before you buy, and offers Add money when your cash is too low.",
      "On a computer: press / to search, B or S to open Buy or Sell, J or K for the next or previous coin. None of them places a trade.",
      "Fixed: your account page could stay empty for a long time. Your balance now shows right away.",
      "Charts now go back to a coin's first market. If a coin moved to a busier market later, its early candles are no longer missing.",
      "Zooming out or scrolling back on a chart brings in older candles, and stops at the coin's first one instead of leaving the chart empty.",
      "Fixed: false highs and lows on some Solana charts, from tiny trades made through another coin.",
      "Fixed: Stocks and Saved were cut off when the coin list was narrow.",
      "A coin's age now counts from its first market, not the one it trades on most today. Crux Desk counts it the same way.",
      "The chart is taller on laptops, and no longer covers the buttons under it.",
      "Coins that just left their launchpad: the minutes after they left are now on the chart, candles join up, and a note says when the first trades are still loading.",
    ],
  },
  {
    date: "2026-12-28",
    title: "What selling would really pay, and a new Crux Desk",
    items: [
      "Hold a coin and its page now shows \"If you sold right now\": what you would get after every fee and the price your own sale moves, next to what the chart says. It warns you when a market is thin.",
      "Profit and loss on a coin's page now counts the cost of selling.",
      "A \"Your coins\" tab under the chart lists everything you hold on every chain, so you can move between your coins without leaving the terminal.",
      "Crux Desk has a new look: one question, one box, and whole orders to start from. Plans and coin checks are easier to read.",
      "Fixed: coins held on Robinhood Chain and Elysium were missing from Your coins.",
      "Fixed: false price dips on some Solana charts, from tiny trades on a coin's other markets being priced wrongly.",
    ],
  },
  {
    date: "2026-12-28",
    title: "Fuller charts",
    items: [
      "Charts reach further back: to a coin's launch where the market data has it (up to about six months). Scroll back and older candles load as you go.",
      "A coin with many markets is charted from its main one, so a small new market can't cut its history short.",
      "Charts open faster on popular coins, and one that has to wait for its history says so and keeps trying.",
      "The launch part of a chart is only drawn once everything after it is there, so it never jumps from launch day to today.",
      "Fixed: launch charts on BNB Chain that never finished loading, and \"trading since\" dates that were weeks late on older coins.",
    ],
  },
  {
    date: "2026-12-27",
    title: "A new home page, and a cleaner terminal",
    items: [
      "The home page now names every chain you can trade on, shows coins next to stocks, and says who controls your money.",
      "The metal X on the home page comes together as the page opens, then leans towards your mouse, or with your scroll on a phone, and the light moves across it.",
      "When you place an order, the four arms of the Crux mark wait apart, then join the moment the chain confirms it. On phones it fills the sheet, with your receipt.",
      "Live prices roll only the digits that change, the phone Buy sheet slides up smoothly, and Crux has its own set of icons.",
      "Tidier account, portfolio and Desk pages: one main button per screen, no boxes in boxes, and Add money always says so.",
      "Markets shows each big coin once, with its real logo: one ETH and one Bitcoin instead of one per chain. Every version is still in search.",
      "A shorter, simpler site: repeated sections are gone from the home page, the Launch page explains its rules once, and pages that showed the same list now lead to Markets.",
      "The home page now shows Crux Desk working step by step: you ask, it reads and checks, you approve, it's done.",
      "Markets now lists Base's big coins next to Solana's and BNB Chain's.",
      "Stock and ETF tokens are labelled as tokens on the home page, in search, on the Stocks page and in Crux Desk's plan.",
      "The Launch page shows what a creator chooses and what locks for good once a coin launches.",
      "Corrected a warning on Coinbase stock tokens: it said a creator could pull the pool's money out. It now says the money isn't locked, so selling could get harder if it leaves.",
      "The home page now opens with Crux's three products side by side: the Terminal, the Launchpad and Crux Desk.",
      "Fixed: the safety check before buying a Solana coin could take over 20 seconds and skip the linked-wallets check. It now answers in a few seconds, and says so if any part of it couldn't be read.",
      "The home page now shows live stock prices, the real terminal and what a trade costs.",
      "On computers, the coin list and the Buy and Sell panel now run the full height of the terminal, with the coin's facts right above its chart.",
      "The coin list is easier to read: Trending, New and Stocks first, with the chain and the other lists in two small menus.",
      "Markets opens on the big coins, with new coins, Crux launches and stocks one tap away. It fits a phone screen without sideways scrolling.",
      "Launch, Desk, Portfolio, Rewards and Stocks share the same calm look, without outlines around everything.",
    ],
  },
  {
    date: "2026-12-27",
    title: "A calmer Crux, built for your thumb",
    items: [
      "New look everywhere: one typeface, larger numbers, plain sentences instead of capitals, and panels told apart by tone instead of outlines and glows.",
      "One menu on every page: Markets, Portfolio, Desk and Launch, with one Log in button. Terminal, stocks, rewards, your own wallet, language and theme are in the menu button.",
      "On phones, Home, Markets, Desk, Launch and Portfolio are always at the bottom of the screen.",
      "Coin pages on phones start with the price and a simple line you can switch from an hour to all time. The full chart and its tools are one tap away.",
      "Buying and selling on phones opens in its own sheet, with the fee and what you get shown first. You slide to place the order, so a stray tap never spends money.",
    ],
  },
  {
    date: "2026-12-27",
    title: "Crux on Telegram, and clearer small print",
    items: [
      "Crux now has an official Telegram group: t.me/cruxprotocol. It's linked in the footer, on the safety page and in Crux Desk. Admins never message you first.",
      "The footer's risk line now covers stock and ETF tokens: issued by Coinbase, not the shares themselves, can drift outside market hours, not available everywhere.",
      "The wallet window now says plainly which networks your Crux account holds cash on, instead of an old \"coming soon\" list, and an old preview line no longer sits hidden in the page.",
    ],
  },
  {
    date: "2026-12-27",
    title: "Stocks and ETFs on every screen",
    items: [
      "A new Stocks page lists every tradable stock and ETF with its price and daily move, on phones, tablets and computers. Find it in the menu, or tap the \"New: stocks and ETFs\" note on the home page.",
      "On phones and tablets, the terminal now has a Coins and stocks button that opens the full coin list: Trending, New, Stocks and the rest, one tap from any coin.",
      "Search finds stocks by ticker or company name (\"NVDA\", \"apple\", \"S&P\"), with Coinbase's real token first. Look-alike tokens priced nothing like the real stock no longer show up.",
    ],
  },
  {
    date: "2026-12-27",
    title: "Stocks and ETFs on Base, the real ones only",
    items: [
      "The Stocks list on Base now shows Coinbase's tokenized stocks and ETFs, including the new iShares S&P 500 and semiconductor ETF tokens, traded around the clock from your one balance.",
      "Only Coinbase's real tokens are listed, and only once their market is deep enough to trade. Copies wearing a stock's name are left out, and a copy's page now says so and links to the real one.",
      "A stock token's page explains in one line what you're buying: a Coinbase token that follows the share price, not the share itself.",
      "Crux Desk understands stock tickers: try \"buy $10 of NVDA\" or \"buy $20 of NVDA if it drops 5%\". When a ticker is a stock, the Desk skips look-alike tokens priced nothing like it.",
    ],
  },
  {
    date: "2026-12-23",
    title: "Happy holidays from Crux",
    items: [
      "A light holiday touch on the home page, the logo and Crux Desk's greeting, until 2 January. The trading screens stay exactly as they are.",
    ],
  },
  {
    date: "2026-12-23",
    title: "Stronger price floors for new coins",
    items: [
      "New coins launch on updated contracts: a coin's price floor now follows the price it has really held over the last 30 minutes, so a short spike can't move it. Thanks to the researcher who reported it.",
      "If a coin's price swings hard right after launch, its floor waits until the price settles before going in.",
    ],
  },
  {
    date: "2026-12-23",
    title: "A calmer, more consistent look across the site",
    items: [
      "Every page now uses the same title style, so Discover, Rewards, Portfolio, Launch, your account and the safety pages read as one product.",
      "The top bar is quieter: Log in is the one clear button, while Connect wallet and Crux Desk step back.",
    ],
  },
  {
    date: "2026-12-23",
    title: "Insider-buying warning and Crux Desk on Robinhood Chain",
    items: [
      "Coin pages now warn in plain words when a few wallets grabbed a big share of a coin in its first seconds and still hold it, or when many wallets hold almost the same amount (likely one buyer). Red when it's half the coin or more.",
      "Crux Desk can now find, screen and check Robinhood Chain coins: ask for “Robinhood coins under an hour old with $50k volume” and it looks there too.",
    ],
  },
  {
    date: "2026-12-23",
    title: "A new home page",
    items: [
      "The home page now explains Crux as one trading account for onchain markets: one balance in dollars, five networks, an AI trading desk and a launchpad.",
      "New sections show how the account works, from deposit to withdrawal, and the risk controls on every order.",
    ],
  },
  {
    date: "2026-12-23",
    title: "Lighter pages when you step away",
    items: ["Crux pages stop refreshing prices and lists after 5 minutes with no activity, and pick up again the moment you move the mouse, tap or type. Less load, same live view while you trade."],
  },
  {
    date: "2026-12-17",
    title: "Coin pictures on Elysium",
    items: ["New Elysium coins now show their picture in the coin list and on the coin page, read straight from the coin itself."],
  },
  {
    date: "2026-12-17",
    title: "Invite friends",
    items: [
      "Every account now has an invite link on the Rewards page. Friends who sign up through it earn you 30% of the Crux fee on every trade they make, for as long as they trade.",
      "If a friend you invited launches coins on Crux, you also earn 20% of the Crux fee on every trade of those coins, whoever trades them.",
      "Earnings are paid every Monday into your Crux balance once they reach $1.",
    ],
  },
  {
    date: "2026-12-16",
    title: "Trade Elysium coins",
    items: [
      "Elysium is listed everywhere Crux names its chains, and a trade whose route fails is routed again once on its own.",
      "Safety limits: a daily spend limit on all buys ($1,000 to start; lowering is instant, raising waits 24 hours), buys that alone would push a coin's price up by half or more are refused, and you get an alert when your account signs in somewhere new.",
      "Safer withdrawals: once your balance holds money, a first withdrawal wallet waits 24 hours before money can go to it, with an alert and a Cancel button, just like changing it (48 hours). Someone who got into your login can no longer add their own wallet and withdraw at once.",
      "Crux Desk scans Elysium too: \"scan all chains\" now covers Solana, Base, BNB Chain, Robinhood Chain and Elysium. On Elysium every coin is checked for holders, how much its creator and the biggest wallets hold, and whether it can really be sold. The card says plainly that the pool lock can't be confirmed there yet.",
      "\"500+ holders\" and \"dev holds under 5%\" now work on every chain, not just Solana.",
      "Buy and sell Elysium coins from your one balance. Cash you add on any network pays for them, and you can add USDC on Elysium too.",
      "Buy the dip, take profit and stop loss work on Elysium coins, and Crux Desk now sets its sell plan after a buy on Elysium and Robinhood Chain as well.",
      "Homepage polish: Elysium shows its official logo, the chain animation at the bottom has room for all five chains, and the account section explains itself in one line.",
      "A cleaner launch page: how a launch works across the top, the form on the left, and your coin, its rules and the Launch button staying in view on the right.",
      "A clearer portfolio: what your coins are worth, your profit or loss and how many you hold, in large numbers at the top, with buttons to find a coin when you have none.",
      "The CRUX logo's X lines up with the letters and turns once when you point at it. On phones the header no longer hides the logo.",
    ],
  },
  {
    date: "2026-12-15",
    title: "Safer orders on Base",
    items: [
      "Orders on Base are now filled only by Crux. Before, anyone could fill an order at its lowest accepted price, so someone holding a stolen login or one-click key could have turned a trade into a payout to themselves. Now the worst a stolen key can do is trade at the market price, and money still only leaves to your own withdrawal wallet.",
      "Thanks to the researchers who reported it. No funds were at risk: no Crux account held money on Base at the time.",
    ],
  },
  {
    date: "2026-12-15",
    title: "Elysium coins",
    items: [
      "Coins on Elysium, the Hyperliquid chain, have their own pages on Crux: a live chart and every trade as it happens, including its launchpad coins.",
      "Search, the Trenches and Crux Desk find Elysium coins (say \"on elysium\"). Buying and selling them from your one balance opens soon.",
    ],
  },
  {
    date: "2026-12-15",
    title: "Contract source code on GitHub",
    items: [
      "The source code of every Crux contract on Base, with more than 750 tests, is public on GitHub, linked in the footer and on the safety page.",
    ],
  },
  {
    date: "2026-12-13",
    title: "Contracts & safety page",
    items: [
      "A public page lists every Crux contract on Base with its published source code, who controls it, and what Crux charges.",
      "The source code of every Crux contract on Base is now published and matched on Sourcify.",
      "Every Crux contract on Base now shows its verified source code on Basescan.",
      "Wallets that connect through WalletConnect now see Crux by name, with its logo.",
      "Crux's official X account is @crux_hq, linked in the footer and on the safety page.",
    ],
  },
  {
    date: "2026-12-12",
    title: "AI agents",
    items: [
      "Let your own AI agent (Claude Code, Codex, OpenClaw) trade for you with a Crux key: you set the most per buy and per day, it can never withdraw, and you can turn it off at any time.",
      "Copy trades get a third check level, Degen, for copying a wallet's earliest buys.",
      "Copies can follow only a wallet's first buy of each coin.",
      "The trade ticket uses trader terms: Slippage, and the estimate as \"≈ amount · min amount\".",
    ],
  },
  {
    date: "2026-12-11",
    title: "Quicker buys and a new trade card",
    items: [
      "One-click quick buys go straight through; coins that look like traps are still refused.",
      "Share any trade as a card with its result.",
      "The trades list can hide trades under a size you choose.",
    ],
  },
  {
    date: "2026-12-10",
    title: "Buy when a wallet sells",
    items: ["Crux Desk can watch a wallet and buy a coin once, the moment that wallet sells it."],
  },
  {
    date: "2026-12-08",
    title: "Emergency stop",
    items: [
      "The account page has an Emergency card: stop all automatic trading and withdraw all cash to your locked wallet in one place.",
      "One Crux account card shows your balance, Add money and Withdraw.",
    ],
  },
  {
    date: "2026-12-07",
    title: "Charts that tell the truth",
    items: [
      "A real crash stays on the chart instead of being smoothed away.",
      "A new coin's chart finds its market within seconds of launch.",
      "Logging in is faster: wallets are made in the background.",
    ],
  },
  {
    date: "2026-12-06",
    title: "Rug signs",
    items: [
      "Coins on Base, BNB Chain and Robinhood Chain are flagged when the creator sold out, the volume looks fake or the coin graduated too fast.",
      "Every buy and sell in your trades shows its profit or loss.",
      "All your open orders in one place, with Cancel.",
    ],
  },
  {
    date: "2026-12-04",
    title: "Copy trading form",
    items: [
      "Copy any wallet with your own amount, time limit, market cap and volume limits, take profit and stop loss.",
      "Strict and Relaxed checks on copied buys.",
      "Coin lists get real Trending, plus Bonding, Graduated and Stocks tabs.",
    ],
  },
  {
    date: "2026-12-03",
    title: "Profiles and full charts",
    items: [
      "Pick a name and a pixel avatar on your first login.",
      "Charts start at the coin's launch, including pump.fun, four.meme and flap coins.",
    ],
  },
  {
    date: "2026-12-02",
    title: "Robinhood Chain and safer automatic trading",
    items: [
      "Trade on Robinhood Chain from the same account.",
      "Copy trades run on Crux's servers, so they keep going when your browser is closed.",
      "A daily loss limit and a fake-volume check protect automatic trades.",
    ],
  },
  {
    date: "2026-11-30",
    title: "Automatic slippage",
    items: ["Crux picks the price tolerance for each trade, so fast-moving coins stop failing."],
  },
  {
    date: "2026-11-29",
    title: "Crux Desk",
    items: [
      "Tell Crux Desk what you want in plain words (\"buy a coin launched in the last 15 minutes with $50k volume, take profit at 2x, stop loss 30%\") and it confirms the plan before it trades.",
    ],
  },
  {
    date: "2026-11-28",
    title: "Dollar coins",
    items: ["Launch a coin priced in USDC on Base, paid from your one balance."],
  },
  {
    date: "2026-11-25",
    title: "New Crux launchpad on Base",
    items: ["Coins launch straight into an open market with their liquidity locked, owned by Crux's multi-signature wallet."],
  },
  {
    date: "2026-11-19",
    title: "Live on Base",
    items: ["Crux opens on Base mainnet: launch and trade coins with real money."],
  },
];
