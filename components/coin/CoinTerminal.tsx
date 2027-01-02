"use client";

import { useCoinTab } from "@/hooks/useCoinTab";
import { NotOfficial } from "@/components/ui/NotOfficial";
import { memo, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";
import { PaneHandle } from "@/components/pro/PaneHandle";
import { usePaneSizes } from "@/hooks/usePaneSizes";
import { useQuery } from "@tanstack/react-query";
import { CoinRail, CoinRailDrawer } from "@/components/coin/CoinRail";
import { TerminalShell } from "@/components/pro/TerminalShell";
import { ChartGrid } from "@/components/chart/ChartGrid";
import { zeroAddress, type Address } from "viem";
import type { AuctionV2 } from "@/lib/launchV2";
import { explorer, poolStats, type CoinTrade, type PoolStats } from "@/lib/coinMarket";
import { fmtCompact, fmtPrice, type ChartNetwork } from "@/lib/solanaCoins";
import { HolderMap } from "@/components/coin/HolderMap";
import { useTradingSince } from "@/hooks/useTradingSince";
import { SaveCoin } from "@/components/coin/SaveCoin";
import { useTerminalKeys } from "@/hooks/useTerminalKeys";
import { SafetyStrip } from "@/components/coin/SafetyStrip";
import { SaveStar } from "@/components/wallets/SaveWallet";
import { kolMarksOn, savedMarksOn, setKolMarks, setSavedMarks, SETTINGS_EVENT } from "@/components/chart/settings";
import { useKolTrades } from "@/hooks/useKolTrades";
import { kolIndex, kolName } from "@/lib/kols";
import { useSavedWallets } from "@/hooks/useSavedWallets";
import { chainOf, walletKey } from "@/lib/savedWallets";
import { coinLinks, launchpadOf, looksLikeCrux } from "@/lib/coinLinks";
import type { CruxOrigin } from "@/lib/cruxOrigin";
import { checkedPrice, livePriceOf } from "@/lib/livePrice";
import type { History } from "@/lib/marketHistory";
import { CoinSupply, LivePrice } from "@/components/coin/livePriceContext";
import { useTokenMeta } from "@/hooks/useTokenMeta";
import { usePhone } from "@/hooks/usePhone";
import { RollingPrice } from "@/components/ui/RollingPrice";
import { PositionsTab } from "@/components/coin/PositionsTab";
import { PositionSlot, TradeSheetAsk, TradeSheetClose, type TradeSide } from "@/components/coin/tradeSheet";

type JupiterToken = { id: string; website?: string; twitter?: string; telegram?: string; discord?: string; launchpad?: string };

/** A Solana coin's links and launchpad from Jupiter's token list (free, the same list the scan reads). */
async function jupiterToken(mint: string): Promise<JupiterToken | null> {
  const r = await fetch(`https://lite-api.jup.ag/tokens/v2/search?query=${encodeURIComponent(mint)}`);
  if (!r.ok) return null;
  const list = (await r.json()) as JupiterToken[];
  return Array.isArray(list) ? (list.find((t) => t.id === mint) ?? null) : null;
}

export type CoinFacts = { symbol?: string; name?: string; icon?: string; price?: number; change24h?: number; mcap?: number; liquidity?: number };

/** The cookie /terminal reads to reopen the last coin a trader had open (app/terminal/route.ts). */
export const LAST_COIN_COOKIE = "crux_last_coin";

const CHAIN_LABEL: Record<ChartNetwork, string> = { solana: "Solana", bsc: "BNB Chain", base: "Base", robinhood: "Robinhood Chain", elysium: "Elysium" };

const ago = (now: number, t: number) => {
  const s = Math.max(0, Math.floor((now - t) / 1000));
  return s < 60 ? `${s}s` : s < 3_600 ? `${Math.floor(s / 60)}m` : s < 86_400 ? `${Math.floor(s / 3_600)}h` : `${Math.floor(s / 86_400)}d`;
};
const short = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`;
const pct = (n: number) => `${n >= 0 ? "+" : ""}${n.toFixed(2)}%`;
/** A move's colour: none when it hasn't moved. */
const moveTone = (n: number | undefined) => (n === undefined || Math.abs(n) < 0.005 ? "text-muted" : n > 0 ? "text-up" : "text-down");
/** Nobody bought or sold it today: its moves are all zero, so the page says that instead. */
const isQuiet = (s?: PoolStats) => !!s && s.volume24h === 0 && !s.buys24h && !s.sells24h;
const amount = (n: number) => Intl.NumberFormat("en-US", { notation: n >= 1e6 ? "compact" : "standard", maximumFractionDigits: n >= 1 ? 2 : 6 }).format(n);
const usd = (n: number) => (n >= 1_000 ? fmtCompact(n) : `$${n.toFixed(2)}`);

/** No trades yet: one array for every render, so the parts given it don't redraw for nothing. */
const NO_TRADES: CoinTrade[] = [];
// The coin list and the safety strip redraw only when what they show changes, not on every tick of the page.
const CoinRailOnce = memo(CoinRail);
const SafetyStripOnce = memo(SafetyStrip);

function useNow(ms = 1_000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(id);
  }, [ms]);
  return now;
}

/**
 * The pro terminal for a Solana or BNB Chain coin: the same layout as a Crux launch's terminal.
 *
 *         coin bar (price, 5m/1h/6h/24h moves, market cap, liquidity, volume, buys/sells, age)
 *   lg+:  ┌───────────────┬────────────┐       phones: coin bar → chart → buy/sell → desk
 *         │ chart         │ buy / sell │
 *         ├───────────────┤            │
 *         │ desk (tabs)   │            │
 *         └───────────────┴────────────┘
 *   The desk: live trades (click a trader to see only theirs) and the coin's details.
 */
export function CoinTerminal({ network, token, coin: market, trade, path }: { network: ChartNetwork; token: string; coin: CoinFacts | null | undefined; trade: ReactNode; path: string }) {
  // A coin launched on Crux carries its picture in its own contract: shown when the market sites have none yet (they
  // don't know a brand-new coin; founder 2026-12-07, $QB showed a blank circle).
  const meta = useTokenMeta(token as Address, network === "base" && looksLikeCrux(token) && !market?.icon);
  // Any other EVM coin with no market picture: the one it stores in itself (/api/coin-art; Elysium coins, 2026-12-17).
  const art = useQuery({
    queryKey: ["coin-art", network, token],
    queryFn: async () => ((await (await fetch(`/api/coin-art?network=${network}&token=${token}`)).json()) as { icon?: string | null }).icon ?? null,
    enabled: network !== "solana" && !!market && !market.icon && !meta.image,
    staleTime: 10 * 60_000,
  });
  const coin = useMemo(() => {
    const icon = market?.icon || meta.image || art.data || undefined;
    return market && !market.icon && icon ? { ...market, icon } : market;
  }, [market, meta.image, art.data]);
  const stats = useQuery({ queryKey: ["coin-pool", network, token], queryFn: () => poolStats(network, token), refetchInterval: (q) => (q.state.data ? 20_000 : 4_000), staleTime: 10_000 });
  const pool = stats.data?.pool;
  const trades = useQuery({
    // The same key the chart writes live trades to (the coin itself while it has no listed market).
    queryKey: ["coin-trades", network, pool ?? token],
    // Filled by the live feed (hooks/useRemoteChart): history when it opens, then each trade as it lands.
    queryFn: () => [] as CoinTrade[],
    enabled: false,
  });

  // Terminal in the nav reopens this coin next time.
  useEffect(() => {
    try {
      document.cookie = `${LAST_COIN_COOKIE}=${encodeURIComponent(path)}; path=/; max-age=2592000; samesite=lax`;
    } catch {
      // Cookies off: Terminal opens the default coin instead.
    }
  }, [path]);

  // The market sites date a coin by when its market was created; when it really started trading can differ (hooks/useTradingSince).
  const startedAt = useTradingSince(network, token, pool, stats.data?.createdAt, stats.data?.firstMarketAt);
  const s = useMemo(() => (stats.data ? { ...stats.data, createdAt: startedAt ?? stats.data.createdAt } : stats.data), [stats.data, startedAt]);
  const readPrice = coin?.price ?? s?.price;
  // A coarse clock: only how fresh the last trade is (15 min) depends on it. The second-by-second labels ("Age",
  // "12s ago") tick inside CoinBar and Desk, so the chart and the rest of the page don't redraw every second
  // (founder 2026-12-01: "terminal looks very laggy").
  const now = useNow(30_000);
  const tradeList = trades.data ?? NO_TRADES;
  // Live: the latest trade's price (the chart's feed), so the price, market cap and the panel's profit move each trade.
  // With no trade lately, the data sites' price is checked against the chart's newest minute (the chart reads it; nothing more is asked).
  const minutes = useQuery({ queryKey: ["coin-ohlcv", network, network === "base" ? token : (pool ?? null), 60], queryFn: () => ({ candles: [], more: false, pool: null }) as History, enabled: false });
  const price = livePriceOf(trades.data, checkedPrice(readPrice, minutes.data?.candles), now);
  const symbol = coin?.symbol || "…";
  // The Crux pro chart takes a launch's shape; for another chain's coin it needs only the supply (for market-cap
  // units) and when trading began. Its candles and trades come from the coin's own pool (`remote`).
  const mcap = coin?.mcap ?? s?.mcap;
  const supply = mcap !== undefined && readPrice ? Math.round(mcap / readPrice) : 0;
  const liveMcap = supply > 0 && price ? supply * price : mcap;
  // The browser tab: the coin's logo, ticker and market cap, live (hooks/useCoinTab).
  useCoinTab(coin?.symbol, liveMcap, coin?.icon, s?.change.h24 ?? coin?.change24h);
  const since = s?.createdAt ? Math.floor(s.createdAt / 1000) : 0;
  const auction = useMemo<AuctionV2>(
    () => ({
      token: token as Address,
      creator: zeroAddress,
      startTime: since,
      batchWindow: 0,
      status: 1,
      bidderCount: 0,
      settledAt: since,
      pair: zeroAddress,
      totalSupply: BigInt(supply) * BigInt("1000000000000000000"),
      saleSupply: BigInt(0),
      graduationTarget: BigInt(0),
      floorPrice: BigInt(0),
      maxAllocationPerWallet: BigInt(0),
      totalDeposits: BigInt(0),
      clearingPrice: BigInt(0),
    }),
    [token, since, supply],
  );
  const remote = useMemo(() => ({ network, token }), [network, token]);
  // Wide screens: the coin list, the Buy/Sell panel and the trades area resize by their edges (kept per trader).
  const area = useRef<HTMLDivElement>(null);
  const areaHeight = useCallback(() => area.current?.clientHeight, []);
  const { sizes: panes, drag, toggleBottom } = usePaneSizes(areaHeight);
  // Phones and tablets: the coin list opens as a panel (the side rail shows only on wide screens).
  const [railOpen, setRailOpen] = useState(false);
  const closeRail = useCallback(() => setRailOpen(false), []);
  // Phones: a plain line unless the trader asks for the full chart, and Buy / Sell in a sheet over the page.
  const phone = usePhone();
  const [proChart, setProChart] = useState(false);
  const [ask, setAsk] = useState<{ side: TradeSide; n: number }>({ side: "buy", n: 0 });
  const [sheet, setSheet] = useState(false);
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  const sheetRef = useRef<HTMLElement>(null);
  const openSheet = (side: TradeSide) => {
    setAsk((a) => ({ side, n: a.n + 1 }));
    setSheet(true);
  };
  // The keyboard's B and S: the ticket on that side with its amount ready to type (never a trade by itself).
  useTerminalKeys((side) => {
    setAsk((a) => ({ side, n: a.n + 1 }));
    setTimeout(() => sheetRef.current?.querySelector<HTMLInputElement>("[data-amount]")?.focus(), 50);
  });
  const closeSheet = useCallback(() => setSheet(false), []);
  const sheetOn = sheet && phone === true;
  useEffect(() => {
    if (!sheetOn) return;
    const back = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    // Once it's on its way up: a hidden panel can't take the focus.
    const t = setTimeout(() => sheetRef.current?.focus({ preventScroll: true }), 60);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setSheet(false);
    window.addEventListener("keydown", onKey);
    return () => {
      clearTimeout(t);
      document.body.style.overflow = overflow;
      window.removeEventListener("keydown", onKey);
      back?.focus({ preventScroll: true });
    };
  }, [sheetOn]);

  return (
    <TerminalShell>
      <PhoneHead network={network} token={token} quiet={isQuiet(s ?? undefined)} coin={coin} price={price} change={s?.change.h24 ?? coin?.change24h} onCoins={() => setRailOpen(true)} />
      <div className="hidden items-center gap-2 px-3 pb-2 lg:flex xl:hidden">
        <button
          type="button"
          onClick={() => setRailOpen(true)}
          className="inline-flex items-center gap-2 rounded-full bg-panel-2 px-4 py-2 text-[13px] text-chrome transition-colors hover:bg-raise"
        >
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <path d="M4 6h16M4 12h16M4 18h10" />
          </svg>
          Coins and stocks
        </button>
        <span className="text-[12px] text-dim">Trending, new, stocks, ETFs and more</span>
      </div>
      <CoinRailDrawer current={path} open={railOpen} onClose={closeRail} />
      <div
        className="flex min-h-0 flex-1 gap-2 px-2 pb-2"
        style={{ "--rail-w": `${panes.rail}px`, "--side-w": `${panes.side}px`, "--bottom-h": panes.bottomHidden ? "34px" : `${panes.bottom}px` } as CSSProperties}
      >
      {/* Every chain's coins, one click from each other (wide screens; phones and tablets open CoinRailDrawer). */}
      <div className="relative hidden shrink-0 overflow-hidden rounded-2xl xl:flex xl:w-[var(--rail-w)] xl:flex-col">
        <CoinRailOnce current={path} />
        <PaneHandle edge="right" label="Resize the coin list" {...drag("rail")} />
      </div>
      {/* The chart comes first: on a short screen the trades area gives way to it, then this column scrolls (a laptop's
          chart was 200 px tall and drew over its own controls, 2027-01-01). */}
      <div
        ref={area}
        className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)] gap-2 max-lg:content-start max-lg:pb-28 lg:min-h-0 lg:grid-cols-[minmax(0,1fr)_var(--side-w)] lg:grid-rows-[max-content_minmax(max(340px,44svh),1fr)_minmax(min(120px,var(--bottom-h)),var(--bottom-h))] lg:overflow-y-auto lg:overscroll-contain"
      >
        {phone !== true && (
          <div className="overflow-hidden rounded-2xl bg-panel max-lg:hidden lg:col-start-1 lg:row-start-1">
            <CoinBar network={network} token={token} coin={coin} price={price} mcap={liveMcap} stats={s ?? undefined} />
            <SafetyStripOnce network={network} token={token} trades={tradeList} startedAt={startedAt} supply={supply} />
          </div>
        )}
        <section aria-label="Chart" className={`relative overflow-hidden rounded-2xl bg-panel lg:col-start-1 lg:row-start-2 lg:min-h-0 ${proChart ? "max-lg:h-[72svh] max-lg:min-h-[460px]" : "max-lg:h-[360px]"}`}>
          <ChartGrid simple={phone === true && !proChart} auction={auction} symbol={`$${coin?.symbol || "Coin"}`} name={coin?.name ?? null} factory={zeroAddress} id="0" external remote={remote} />
        </section>
        {phone !== false && (
          <div className="flex flex-col gap-2 lg:hidden">
            <button type="button" onClick={() => setProChart((v) => !v)} className="h-11 rounded-full text-[15px] font-medium text-muted">
              {proChart ? "Show the simple chart" : "Show the full chart and tools"}
            </button>
            {/* Your position in this coin, when you hold it (the ticket fills it). */}
            <div ref={setSlot} className="empty:hidden" />
            <SafetyStripOnce card network={network} token={token} trades={tradeList} startedAt={startedAt} supply={supply} />
            <PhoneFacts network={network} token={token} mcap={liveMcap} liquidity={s?.liquidity ?? coin?.liquidity} stats={s ?? undefined} />
            {s && <Flow stats={s} />}
          </div>
        )}
        {sheetOn && <button type="button" tabIndex={-1} aria-label="Close" onClick={() => setSheet(false)} className="sheet-backdrop fixed inset-0 z-40 bg-black/60 lg:hidden" />}
        <aside
          ref={sheetRef}
          tabIndex={-1}
          aria-label="Buy and sell"
          {...(sheetOn ? { role: "dialog", "aria-modal": true } : {})}
          className={`relative rounded-2xl bg-panel p-3 outline-none max-lg:fixed max-lg:inset-x-0 max-lg:bottom-0 max-lg:z-50 max-lg:max-h-[92svh] max-lg:overflow-y-auto max-lg:overscroll-contain max-lg:rounded-b-none max-lg:rounded-t-[28px] max-lg:px-5 max-lg:pb-[calc(20px+env(safe-area-inset-bottom))] max-lg:transition-[translate,visibility] max-lg:duration-[380ms] max-lg:ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none lg:col-start-2 lg:row-span-3 lg:row-start-1 lg:overflow-y-auto ${sheet ? "" : "max-lg:invisible max-lg:translate-y-full"}`}
        >
          <div className="flex items-center justify-between pb-2 lg:hidden">
            <span className="text-[17px] font-medium text-chrome">{coin?.name || `$${symbol}`}</span>
            <button type="button" onClick={() => setSheet(false)} className="h-10 rounded-full bg-panel-2 px-4 text-[14px] font-medium text-chrome">
              Close
            </button>
          </div>
          <PaneHandle edge="left" label="Resize the Buy and Sell panel" {...drag("side")} />
          <LivePrice.Provider value={price}>
            <CoinSupply.Provider value={supply > 0 ? supply : undefined}>
              <TradeSheetClose.Provider value={closeSheet}>
                <PositionSlot.Provider value={slot}>
                  <TradeSheetAsk.Provider value={ask}>{trade}</TradeSheetAsk.Provider>
                </PositionSlot.Provider>
              </TradeSheetClose.Provider>
            </CoinSupply.Provider>
          </LivePrice.Provider>
          {s && phone !== true && (
            <div className="max-lg:hidden">
              <Flow stats={s} />
            </div>
          )}
        </aside>
        <section aria-label="Trades and details" className="relative min-h-[260px] rounded-2xl bg-panel p-3 lg:col-start-1 lg:row-start-3 lg:min-h-0 lg:overflow-y-auto">
          {!panes.bottomHidden && <PaneHandle edge="top" label="Resize the trades area" {...drag("bottom")} />}
          <button
            type="button"
            onClick={toggleBottom}
            className="absolute left-1/2 top-2.5 z-20 hidden -translate-x-1/2 rounded-full bg-panel-2 px-2.5 py-0.5 text-[12px] leading-none text-dim hover:text-chrome lg:block"
            title={panes.bottomHidden ? "Show trades and holders" : "Hide trades and holders (bigger chart)"}
          >
            {panes.bottomHidden ? "▴ Show trades" : "▾ Hide"}
          </button>
          <div className={panes.bottomHidden ? "lg:hidden" : undefined}>
            <Desk network={network} token={token} symbol={symbol} supply={supply > 0 ? supply : undefined} trades={tradeList} loading={stats.isLoading || trades.isLoading} busy={trades.isError && !trades.data} noPool={stats.data === null && !trades.data?.length} stats={s ?? undefined} />
          </div>
        </section>
      </div>
      </div>
      <div className="fixed inset-x-0 bottom-0 z-30 flex gap-2 bg-void/85 px-4 pb-[calc(12px+env(safe-area-inset-bottom))] pt-3 backdrop-blur-xl lg:hidden">
        <button type="button" onClick={() => openSheet("sell")} className="h-[52px] flex-1 rounded-full bg-panel-2 text-[17px] font-medium text-chrome">
          Sell
        </button>
        <button type="button" onClick={() => openSheet("buy")} className="h-[52px] flex-1 rounded-full bg-up text-[17px] font-medium text-void">
          Buy
        </button>
      </div>
    </TerminalShell>
  );
}

/** Phones: the coin, its price and its day, large. */
function PhoneHead({ network, token, quiet, coin, price, change, onCoins }: { network: ChartNetwork; token: string; quiet: boolean; coin: CoinFacts | null | undefined; price?: number; change?: number; onCoins: () => void }) {
  return (
    <section aria-label="Coin" className="px-4 pb-4 pt-2 lg:hidden">
      <div className="flex items-center gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element -- token icons come from any host */}
        {coin?.icon ? <img src={coin.icon} alt="" className="h-11 w-11 shrink-0 rounded-full" /> : <span className="h-11 w-11 shrink-0 rounded-full bg-panel-2" aria-hidden="true" />}
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-[17px] font-medium leading-tight text-chrome">{coin?.name || `$${coin?.symbol || "…"}`}</h1>
          <p className="flex items-center gap-1.5 text-[14px] text-muted">
            ${coin?.symbol || "…"} · {CHAIN_LABEL[network]} <NotOfficial symbol={coin?.symbol} name={coin?.name} />
          </p>
        </div>
        {coin?.symbol && <SaveCoin big coin={{ chain: network, address: token, symbol: coin.symbol, icon: coin.icon }} />}
        <button type="button" onClick={onCoins} className="h-10 shrink-0 rounded-full bg-panel-2 px-4 text-[14px] font-medium text-chrome">
          All coins
        </button>
      </div>
      <PriceTick price={price} big />
      <p className={`mt-1 min-h-6 text-[16px] ${quiet ? "text-muted" : moveTone(change)}`}>
        {quiet ? "No trades in the last 24 hours" : change !== undefined && <>{pct(change)} <span className="text-muted">past 24 hours</span></>}
      </p>
    </section>
  );
}

/** Phones: the coin's numbers, one per line, and its address to copy. */
function PhoneFacts({ network, token, mcap, liquidity, stats }: { network: ChartNetwork; token: string; mcap?: number; liquidity?: number; stats?: PoolStats }) {
  const now = useNow(30_000);
  const [copied, setCopied] = useState(false);
  const launchpad = launchpadOf({ network, token, dexId: stats?.dexId });
  const links = coinLinks(undefined, stats?.info);
  const rows: [string, string][] = [
    ...(mcap !== undefined ? ([["Market cap", fmtCompact(mcap)]] as [string, string][]) : []),
    ...(liquidity !== undefined ? ([["Pool money", fmtCompact(liquidity)]] as [string, string][]) : []),
    ...(stats?.volume24h !== undefined ? ([["Volume, 24 hours", fmtCompact(stats.volume24h)]] as [string, string][]) : []),
    ...(stats?.createdAt ? ([["Age", ago(now, stats.createdAt)]] as [string, string][]) : []),
    ...(launchpad ? ([["Launched on", launchpad]] as [string, string][]) : []),
  ];
  return (
    <section className="rounded-2xl bg-panel p-4">
      <h2 className="text-[17px] font-medium text-chrome">About this coin</h2>
      <dl className="mt-2 text-[15px]">
        {rows.map(([k, v]) => (
          <div key={k} className="flex justify-between py-2">
            <dt className="text-muted">{k}</dt>
            <dd className="text-chrome">{v}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-2 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => {
            void navigator.clipboard?.writeText(token).then(() => {
              setCopied(true);
              setTimeout(() => setCopied(false), 1_200);
            });
          }}
          className="h-10 rounded-full bg-panel-2 px-4 text-[14px] text-chrome"
        >
          {copied ? "Copied" : `Copy address ${short(token)}`}
        </button>
        {links.map((l) => (
          <a key={l.kind} href={l.url} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex h-10 items-center rounded-full bg-panel-2 px-4 text-[14px] text-chrome">
            {l.label}
          </a>
        ))}
      </div>
    </section>
  );
}

function CoinBar({ network, token, coin, price, mcap, stats }: { network: ChartNetwork; token: string; coin: CoinFacts | null | undefined; price?: number; mcap?: number; stats?: PoolStats }) {
  const now = useNow();
  const [copied, setCopied] = useState(false);
  const jup = useQuery({ queryKey: ["jupiter-token", token], queryFn: () => jupiterToken(token), enabled: network === "solana", staleTime: 10 * 60_000, retry: 1 });
  const links = coinLinks(jup.data, stats?.info);
  // Launched on Crux: proven by Crux's own launch contracts, never by the 5afe ending (anyone can mine one).
  const origin = useQuery({
    queryKey: ["crux-origin", token.toLowerCase()],
    queryFn: async () => {
      const r = await fetch(`/api/crux-coin?token=${token}`);
      if (!r.ok) throw new Error(`crux-coin ${r.status}`);
      return (await r.json()) as CruxOrigin;
    },
    enabled: network === "base",
    staleTime: 5 * 60_000,
    retry: 2,
  });
  const fromCrux = network === "base" && origin.data?.crux === true;
  // A 5afe look-alike: on another chain (Crux launches only on Base), or on Base where Crux's contracts don't know it.
  const lookalike = looksLikeCrux(token) && (network !== "base" || origin.data?.crux === false);
  const launchpad = fromCrux ? "Crux ✓" : launchpadOf({ network, token, dexId: stats?.dexId, jupiter: jup.data?.launchpad });
  const liquidity = stats?.liquidity ?? coin?.liquidity;
  const moves: [string, number | undefined][] = [
    ["5m", stats?.change.m5],
    ["1h", stats?.change.h1],
    ["6h", stats?.change.h6],
    ["24h", stats?.change.h24 ?? coin?.change24h],
  ];
  return (
    <section aria-label="Coin" className="relative flex flex-wrap items-center gap-x-6 gap-y-2.5 overflow-hidden px-4 pb-1 pt-3 sm:px-5">
      <div className="flex min-w-0 items-center gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element -- token icons come from any host */}
        {coin?.icon ? <img src={coin.icon} alt="" className="h-10 w-10 shrink-0 rounded-full ring-1 ring-line-2" /> : <span className="h-9 w-9 shrink-0 rounded-full bg-line" aria-hidden="true" />}
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h1 className="font-display-md text-[20px] leading-none text-chrome">${coin?.symbol || "…"}</h1>
            <span className="truncate text-[13px] text-muted">{coin?.name}</span>
            <NotOfficial symbol={coin?.symbol} name={coin?.name} />
            {coin?.symbol && <SaveCoin coin={{ chain: network, address: token, symbol: coin.symbol, icon: coin.icon }} />}
          </div>
          <div className="mt-1 flex items-center gap-1.5">
            <span className="text-[12px] text-muted">
              {CHAIN_LABEL[network]}
              {stats?.venue ? ` · ${stats.venue}` : ""}
            </span>
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard?.writeText(token).then(() => {
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1_200);
                });
              }}
              className="font-mono text-[12px] text-dim hover:text-chrome"
              title="Copy the coin's address"
            >
              {copied ? "copied ✓" : `${short(token)} ⧉`}
            </button>
          </div>
          {(launchpad || lookalike || links.length > 0) && (
            <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[12px]">
              {launchpad &&
                (fromCrux ? (
                  <span className="rounded-md bg-up/10 px-1.5 py-px text-up" title="Checked on-chain: Crux's own launch contract created this coin.">
                    Launched on {launchpad}
                  </span>
                ) : (
                  <span className="rounded-md bg-panel-2 px-1.5 py-px text-muted">Launched on {launchpad}</span>
                ))}
              {lookalike && (
                <span
                  className="rounded-md border border-down/60 bg-down/10 px-1.5 py-px text-down"
                  title="Its address ends in 5afe like Crux's coins, but Crux's launch contracts didn't create it. Anyone can make an address end in 5afe."
                >
                  Not launched on Crux
                </span>
              )}
              {links.map((l) => (
                <a key={l.kind} href={l.url} target="_blank" rel="noopener noreferrer nofollow" className="text-dim hover:text-chrome hover:underline" title={l.url}>
                  {l.label} ↗
                </a>
              ))}
            </div>
          )}
        </div>
      </div>
      <PriceTick price={price} />
      <div className="flex gap-1.5">
        {isQuiet(stats) ? (
          <span className="rounded-full bg-panel-2 px-2.5 py-1 text-[12px] font-medium text-muted">No trades in the last 24 hours</span>
        ) : (
          moves.map(([label, v]) =>
            v === undefined ? null : (
              <span key={label} className="rounded-full bg-panel-2 px-2.5 py-1 text-[12px] font-medium">
                <span className="text-muted">{label} </span>
                <span className={moveTone(v)}>{pct(v)}</span>
              </span>
            ),
          )
        )}
      </div>
      <dl className="flex flex-wrap gap-x-5 gap-y-1 font-mono text-[13px]">
        {mcap !== undefined && <Stat label="Market cap" value={fmtCompact(mcap)} />}
        {liquidity !== undefined && <Stat label="Pool money" value={fmtCompact(liquidity)} />}
        {!!stats?.volume24h && <Stat label="Volume 24h" value={fmtCompact(stats.volume24h)} />}
        {!!stats?.createdAt && <Stat label="Age" value={ago(now, stats.createdAt)} />}
      </dl>
    </section>
  );
}

/** The live price: only the digits that change roll, green up or red down (still with "reduce motion"). */
function PriceTick({ price, big = false }: { price?: number; big?: boolean }) {
  return (
    <div className={`${big ? "mt-4 text-[44px] leading-none tracking-[-0.045em]" : "text-[26px] tracking-[-0.03em]"} font-medium text-bright`}>
      <RollingPrice value={price} format={fmtPrice} />
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline gap-1.5">
      <dt className="font-sans text-[12px] text-muted">{label}</dt>
      <dd className="font-semibold text-chrome">{value}</dd>
    </div>
  );
}

/** The last 24 hours' buying against selling, under the Buy/Sell panel. */
function Flow({ stats }: { stats: PoolStats }) {
  const buys = stats.buys24h ?? 0;
  const sells = stats.sells24h ?? 0;
  const total = buys + sells;
  if (total === 0) return null;
  const share = (buys / total) * 100;
  return (
    <section aria-label="Last 24 hours" className="rounded-2xl p-4 max-lg:bg-panel lg:mt-3 lg:bg-panel-2">
      <p className="text-[12px] font-medium text-muted">Last 24 hours</p>
      <div className="mt-2 flex justify-between font-mono text-[12px]">
        <span className="text-up">{buys.toLocaleString("en-US")} buys</span>
        <span className="text-down">{sells.toLocaleString("en-US")} sells</span>
      </div>
      <div className="mt-1.5 flex h-1.5 overflow-hidden rounded-full bg-down/60" aria-hidden="true">
        <div className="bg-up" style={{ width: `${share}%` }} />
      </div>
      {stats.volume1h !== undefined && <p className="mt-2 font-mono text-[12px] text-dim">Traded in the last hour: {fmtCompact(stats.volume1h)}</p>}
    </section>
  );
}

type Tab = "trades" | "positions" | "holders" | "details";
const th = "px-2 py-1.5 font-sans text-[12px] font-normal text-dim";
const td = "px-2 py-1.5 text-[12px]";

function Desk({
  network,
  token,
  symbol,
  trades,
  loading,
  busy,
  noPool,
  stats,
  supply,
}: {
  network: ChartNetwork;
  token: string;
  symbol: string;
  /** Whole coins: each trade is shown at its market cap ("$30K MC"), like the chart. */
  supply?: number;
  trades: CoinTrade[];
  loading: boolean;
  /** The trades source is refusing for now (too many reads): retried by itself. */
  busy: boolean;
  noPool: boolean;
  stats?: PoolStats;
}) {
  const now = useNow();
  const [tab, setTab] = useState<Tab>("trades");
  const [focus, setFocus] = useState<string | null>(null);
  // The smallest trade shown, in dollars (0: all). Set by the trader (founder 2026-12-11: "$500 alone is there").
  const [minUsd, setMinUsd] = useMinTradeUsd();
  const [savedOnly, setSavedOnly] = useState(false);
  const x = explorer(network);
  const wchain = chainOf(network);
  const savedWallets = useSavedWallets();
  const saved = savedWallets.index;
  const savedOf = (trader: string) => (trader ? saved.get(walletKey(wchain, trader)) : undefined);
  // KOLs (GMGN's list via Crux's server): their names in the trades list, and the chart switch.
  const kolFeed = useKolTrades(network, token);
  const kolsBy = kolIndex(kolFeed.trades);
  const kolOf = (trader: string) => (trader ? kolsBy.get(trader.startsWith("0x") ? trader.toLowerCase() : trader) : undefined);
  const shown = trades.filter((t) => (!focus || t.trader === focus) && (!minUsd || t.usd >= minUsd) && (!savedOnly || !!savedOf(t.trader))).slice(0, 100);
  const tabs: [Tab, string][] = [
    ["trades", "Trades"],
    ["positions", "Your coins"],
    ["holders", "Holder map"],
    ["details", "Details"],
  ];

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="mb-2 flex items-center justify-between gap-3">
        <div role="tablist" aria-label="Desk" className="flex gap-1 overflow-x-auto [scrollbar-width:none]">
          {tabs.map(([t, label]) => (
            <button
              key={t}
              role="tab"
              type="button"
              aria-selected={tab === t}
              onClick={() => setTab(t)}
              className={`relative shrink-0 rounded-full px-3 py-1.5 text-[13px] transition-colors ${tab === t ? "bg-panel-2 text-chrome" : "text-muted hover:text-chrome"}`}
            >
              {label}
              {t === "trades" && trades.length > 0 && <span className="ml-1.5 font-mono text-dim">{trades.length}</span>}
            </button>
          ))}
        </div>
        {tab === "trades" && trades.length > 0 && (
          <div className="flex shrink-0 items-center gap-3 text-[12px]">
            {focus && (
              <button type="button" onClick={() => setFocus(null)} className="rounded-lg bg-panel-2 px-2 py-0.5 font-mono text-chrome">
                {short(focus)} ✕
              </button>
            )}
            <MinTradeFilter value={minUsd} onChange={setMinUsd} />
            {saved.size > 0 && <StarsOnChart />}
            {kolFeed.on && <KolsOnChart count={kolFeed.trades.length} />}
            {saved.size > 0 && (
              <label className="flex items-center gap-1.5 text-dim" title="Only trades by wallets you saved">
                <input type="checkbox" checked={savedOnly} onChange={(e) => setSavedOnly(e.target.checked)} />
                ★ only
              </label>
            )}
            <span className="hidden items-center gap-1.5 text-dim sm:inline-flex">
              <span className="relative flex h-1.5 w-1.5" aria-hidden="true">
                <span className="absolute inset-0 animate-ping rounded-full bg-up opacity-60" />
                <span className="relative h-1.5 w-1.5 rounded-full bg-up" />
              </span>
              Updates live
            </span>
          </div>
        )}
      </div>

      {tab === "positions" ? (
        <PositionsTab network={network} token={token} />
      ) : tab === "holders" ? (
        <div className="min-h-0 flex-1 overflow-y-auto md:overflow-hidden">
          <HolderMap chain={network === "bsc" ? "bnb" : network} coin={token} accountUrl={x.account} />
        </div>
      ) : tab === "details" ? (
        <dl className="grid gap-x-8 gap-y-2 text-[13px] sm:grid-cols-2">
          <Detail label="Coin address">
            <a href={x.token(token)} target="_blank" rel="noopener noreferrer" className="font-mono text-chrome hover:underline">
              {short(token)} ↗
            </a>
          </Detail>
          {stats?.pool && (
            <Detail label="Market">
              <a href={/^0x[0-9a-fA-F]{64}$/.test(stats.pool) ? `https://www.geckoterminal.com/${network}/pools/${stats.pool}` : x.account(stats.pool)} target="_blank" rel="noopener noreferrer" className="font-mono text-chrome hover:underline">
                {stats.venue ?? "Pool"} · {short(stats.pool)} ↗
              </a>
            </Detail>
          )}
          <Detail label="Trading since">{stats?.createdAt ? new Date(stats.createdAt).toLocaleString() : "—"}</Detail>
          <Detail label="Money in the market">{stats?.liquidity !== undefined ? fmtCompact(stats.liquidity) : "—"}</Detail>
          <Detail label="Traded in 24 hours">{stats?.volume24h !== undefined ? fmtCompact(stats.volume24h) : "—"}</Detail>
          <Detail label="Chain">{CHAIN_LABEL[network]}</Detail>
        </dl>
      ) : noPool ? (
        <p className="px-2 py-4 text-[13px] text-dim">This coin has no market yet, so there are no trades to show.</p>
      ) : loading ? (
        <p className="px-2 py-4 text-[13px] text-dim">Reading the latest trades…</p>
      ) : busy ? (
        <p className="px-2 py-4 text-[13px] text-dim">Trades are busy for a moment. Trying again…</p>
      ) : shown.length === 0 ? (
        <p className="px-2 py-4 text-[13px] text-dim">{trades.length > 0 ? "No trades to show with this filter." : isQuiet(stats) ? "Nobody has traded this coin in the last 24 hours. Selling it may be hard." : "No trades in the last few minutes. New ones show here as they happen."}</p>
      ) : (
        <div className="min-h-0 flex-1 overflow-auto">
          <table className="w-full min-w-[560px] text-left">
            <caption className="sr-only">Latest trades</caption>
            <thead className="sticky top-0 bg-panel">
              <tr className="border-b border-line">
                <th scope="col" className={`${th} w-6 pr-0`} title="Save a wallet (★) to follow it: its buys and sells show on the chart">
                  ★
                </th>
                <th scope="col" className={th}>Age</th>
                <th scope="col" className={th}>Side</th>
                <th scope="col" className={`${th} text-right`}>USD</th>
                <th scope="col" className={`${th} text-right`}>${symbol}</th>
                <th scope="col" className={`${th} text-right`}>{supply ? "Market cap" : "Price"}</th>
                <th scope="col" className={th}>Trader</th>
              </tr>
            </thead>
            <tbody className="font-mono">
              {shown.map((t) => (
                <tr key={t.id} className={`border-b border-line/60 ${t.side === "buy" ? "hover:bg-up/[0.04]" : "hover:bg-down/[0.04]"} ${now !== null && now - t.time < 8 ? (t.side === "buy" ? "trade-flash-buy" : "trade-flash-sell") : ""}`}>
                  <td className={`${td} pr-0`}>
                    {t.trader ? <SaveStar chain={wchain} address={t.trader} saved={savedOf(t.trader)} loggedIn={savedWallets.loggedIn} login={savedWallets.login} /> : null}
                  </td>
                  <td className={`${td} text-dim`}>{ago(now, t.time)}</td>
                  <td className={`${td} ${t.side === "buy" ? "text-up" : "text-down"}`}>{t.side === "buy" ? "Buy" : "Sell"}</td>
                  <td className={`${td} text-right ${t.usd >= 500 ? "font-semibold" : ""} ${t.side === "buy" ? "text-up" : "text-down"}`}>{usd(t.usd)}</td>
                  <td className={`${td} text-right text-muted`}>{amount(t.amount)}</td>
                  <td className={`${td} text-right text-chrome`} title={`${fmtPrice(t.price)} per coin`}>{supply ? fmtCompact(t.price * supply) : fmtPrice(t.price)}</td>
                  <td className={td}>
                    {t.trader ? (
                      <button type="button" onClick={() => setFocus(focus === t.trader ? null : t.trader)} className={savedOf(t.trader)?.name ? "text-signal hover:text-chrome" : "text-muted hover:text-chrome"} title="Only this trader's trades">
                        {savedOf(t.trader)?.name || short(t.trader)}
                      </button>
                    ) : (
                      <span className="text-dim" title="This trade's wallet isn't known yet">—</span>
                    )}
                    {t.trader && kolOf(t.trader) && (
                      <span className="ml-1.5 rounded-md bg-[#ff4fd8]/15 px-1 text-[12px] text-[#ff4fd8]" title="A KOL (well-known trader)">
                        KOL {kolName(kolOf(t.trader)!)}
                      </span>
                    )}
                    {t.tx && (
                      <a href={x.tx(t.tx)} target="_blank" rel="noopener noreferrer" className="ml-2 text-dim hover:text-chrome" aria-label="Open the trade">
                        ↗
                      </a>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b border-line/60 py-1.5">
      <dt className="text-dim">{label}</dt>
      <dd className="text-right text-chrome">{children}</dd>
    </div>
  );
}

/** The trades list's switch for saved wallets' buys and sells on the chart (the chart's Overlays has the same one). */
/** The trades list's smallest trade, kept in this browser for every coin. */
const MIN_TRADE_KEY = "crux:min-trade-usd";
const MIN_TRADE_PICKS = [0, 50, 100, 500, 1_000, 5_000];
const usdLabel = (n: number) => (n >= 1_000 ? `$${+(n / 1_000).toFixed(1)}k` : `$${n}`);

const MIN_TRADE_EVENT = "crux:min-trade-usd";
/** Kept for this visit when the browser won't store it (private mode). */
let minTradeMemory = 0;
function readMinTrade(): number {
  try {
    const saved = Number(localStorage.getItem(MIN_TRADE_KEY));
    return Number.isFinite(saved) && saved > 0 ? saved : 0;
  } catch {
    return minTradeMemory;
  }
}
function onMinTrade(cb: () => void) {
  window.addEventListener(MIN_TRADE_EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(MIN_TRADE_EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}

function useMinTradeUsd(): [number, (n: number) => void] {
  const min = useSyncExternalStore(onMinTrade, readMinTrade, () => 0);
  const set = useCallback((n: number) => {
    const v = Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : 0;
    minTradeMemory = v;
    try {
      if (v) localStorage.setItem(MIN_TRADE_KEY, String(v));
      else localStorage.removeItem(MIN_TRADE_KEY);
    } catch {
      // Private mode: kept for this visit only (readMinTrade).
    }
    window.dispatchEvent(new Event(MIN_TRADE_EVENT));
  }, []);
  return [min, set];
}

/**
 * "Min $500": only buys and sells of at least this many dollars in the trades list. Quick picks and a box to type any
 * amount (founder 2026-12-11: traders set their own size, not only $500).
 */
function MinTradeFilter({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);
  const pick = (n: number) => {
    onChange(n);
    setOpen(false);
    setTyped("");
  };
  const typedUsd = Number(typed);
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        title="Only show buys and sells of at least this many dollars"
        className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 transition-colors ${value ? "border-gold/50 bg-gold/10 text-gold" : "border-line-2 text-dim hover:text-chrome"}`}
      >
        {value ? `Min ${usdLabel(value)}` : "Min size"}
        <span aria-hidden="true">▾</span>
      </button>
      {open && (
        <div role="dialog" aria-label="Smallest trade shown" className="absolute right-0 top-full z-30 mt-1 w-56 rounded-lg bg-panel p-3 shadow-[0_16px_30px_-12px_rgba(0,0,0,0.9)]">
          <p className="text-[12px] text-muted">Show buys and sells of at least:</p>
          <div className="mt-2 grid grid-cols-3 gap-1.5">
            {MIN_TRADE_PICKS.map((n) => (
              <button
                key={n}
                type="button"
                aria-pressed={value === n}
                onClick={() => pick(n)}
                className={`h-7 rounded-md border font-mono text-[12px] transition-colors ${value === n ? "border-gold/60 bg-gold/10 text-gold" : "border-line-2 text-chrome hover:border-chrome/50"}`}
              >
                {n ? usdLabel(n) : "Any"}
              </button>
            ))}
          </div>
          <form
            className="mt-2 flex gap-1.5"
            onSubmit={(e) => {
              e.preventDefault();
              if (typedUsd > 0) pick(typedUsd);
            }}
          >
            <label className="flex min-w-0 flex-1 items-center gap-1 rounded-md border border-line-2 px-2 focus-within:border-gold/60">
              <span className="font-mono text-[12px] text-dim">$</span>
              <input
                inputMode="decimal"
                value={typed}
                onChange={(e) => setTyped(e.target.value.replace(/[^\d.]/g, ""))}
                placeholder="Any amount"
                aria-label="Smallest trade in dollars"
                className="h-7 w-full min-w-0 bg-transparent font-mono text-[12px] text-chrome outline-none"
              />
            </label>
            <button type="submit" disabled={!(typedUsd > 0)} className="h-7 rounded-md border border-line-2 px-2 text-[12px] text-chrome enabled:hover:border-gold/60 enabled:hover:text-gold disabled:opacity-40">
              Set
            </button>
          </form>
        </div>
      )}
    </div>
  );
}

function StarsOnChart() {
  const [on, setOn] = useState(true);
  useEffect(() => {
    const read = () => setOn(savedMarksOn());
    read();
    window.addEventListener(SETTINGS_EVENT, read);
    return () => window.removeEventListener(SETTINGS_EVENT, read);
  }, []);
  return (
    <label className="flex items-center gap-1.5 text-dim" title="Show your saved wallets' buys and sells on the chart (★B / ★S)">
      <input type="checkbox" checked={on} onChange={(e) => setSavedMarks(e.target.checked)} />
      ★ on chart
    </label>
  );
}

/** The trades list's switch for KOLs' buys and sells on the chart (KB / KS; the chart's Overlays has the same one). */
function KolsOnChart({ count }: { count: number }) {
  const [on, setOn] = useState(true);
  useEffect(() => {
    const read = () => setOn(kolMarksOn());
    read();
    window.addEventListener(SETTINGS_EVENT, read);
    return () => window.removeEventListener(SETTINGS_EVENT, read);
  }, []);
  return (
    <label className="flex items-center gap-1.5 text-dim" title="Show well-known traders' (KOLs') buys and sells on the chart (KB / KS)">
      <input type="checkbox" checked={on} onChange={(e) => setKolMarks(e.target.checked)} />
      <span className={on ? "text-[#ff4fd8]" : ""}>KOLs{count ? ` (${count})` : ""}</span>
    </label>
  );
}
