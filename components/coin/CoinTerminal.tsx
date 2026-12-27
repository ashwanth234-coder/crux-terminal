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
import { SafetyStrip } from "@/components/coin/SafetyStrip";
import { SaveStar } from "@/components/wallets/SaveWallet";
import { kolMarksOn, savedMarksOn, setKolMarks, setSavedMarks, SETTINGS_EVENT } from "@/components/chart/settings";
import { useKolTrades } from "@/hooks/useKolTrades";
import { kolIndex, kolName } from "@/lib/kols";
import { useSavedWallets } from "@/hooks/useSavedWallets";
import { chainOf, walletKey } from "@/lib/savedWallets";
import { coinLinks, launchpadOf, looksLikeCrux } from "@/lib/coinLinks";
import type { CruxOrigin } from "@/lib/cruxOrigin";
import { livePriceOf } from "@/lib/livePrice";
import { CoinSupply, LivePrice } from "@/components/coin/livePriceContext";
import { useTokenMeta } from "@/hooks/useTokenMeta";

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
  const startedAt = useTradingSince(network, token, pool, stats.data?.createdAt);
  const s = useMemo(() => (stats.data ? { ...stats.data, createdAt: startedAt ?? stats.data.createdAt } : stats.data), [stats.data, startedAt]);
  const readPrice = coin?.price ?? s?.price;
  // A coarse clock: only how fresh the last trade is (15 min) depends on it. The second-by-second labels ("Age",
  // "12s ago") tick inside CoinBar and Desk, so the chart and the rest of the page don't redraw every second
  // (founder 2026-12-01: "terminal looks very laggy").
  const now = useNow(30_000);
  const tradeList = trades.data ?? NO_TRADES;
  // Live: the latest trade's price (the chart's feed), so the price, market cap and the panel's profit move each trade.
  const price = livePriceOf(trades.data, readPrice, now);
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

  return (
    <TerminalShell>
      <CoinBar network={network} token={token} coin={coin} price={price} mcap={liveMcap} stats={s ?? undefined} />
      <SafetyStripOnce network={network} token={token} trades={tradeList} startedAt={startedAt} supply={supply} />
      <div className="flex items-center gap-2 border-b border-line bg-void px-3 py-2 xl:hidden">
        <button
          type="button"
          onClick={() => setRailOpen(true)}
          className="inline-flex items-center gap-2 rounded-md border border-line-2 px-3 py-1.5 text-[12.5px] text-chrome transition-colors hover:border-chrome/60"
        >
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <path d="M4 6h16M4 12h16M4 18h10" />
          </svg>
          Coins and stocks
        </button>
        <span className="text-[11.5px] text-dim">Trending, new, stocks, ETFs and more</span>
      </div>
      <CoinRailDrawer current={path} open={railOpen} onClose={closeRail} />
      <div
        className="flex min-h-0 flex-1 gap-px bg-line"
        style={{ "--rail-w": `${panes.rail}px`, "--side-w": `${panes.side}px`, "--bottom-h": panes.bottomHidden ? "34px" : `${panes.bottom}px` } as CSSProperties}
      >
      {/* Every chain's coins, one click from each other (wide screens; phones and tablets open CoinRailDrawer). */}
      <div className="relative hidden shrink-0 xl:flex xl:w-[var(--rail-w)] xl:flex-col">
        <CoinRailOnce current={path} />
        <PaneHandle edge="right" label="Resize the coin list" {...drag("rail")} />
      </div>
      <div
        ref={area}
        className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)] gap-px bg-line max-lg:pb-6 lg:min-h-0 lg:grid-cols-[minmax(0,1fr)_var(--side-w)] lg:grid-rows-[minmax(0,1fr)_var(--bottom-h)]"
      >
        <section aria-label="Chart" className="bg-void p-1.5 max-lg:h-[72svh] max-lg:min-h-[460px] lg:col-start-1 lg:row-start-1 lg:min-h-0">
          <ChartGrid auction={auction} symbol={`$${coin?.symbol || "Coin"}`} name={coin?.name ?? null} factory={zeroAddress} id="0" external remote={remote} />
        </section>
        <aside aria-label="Buy and sell" className="relative bg-panel p-3 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:overflow-y-auto">
          <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-signal/45 to-transparent" />
          <PaneHandle edge="left" label="Resize the Buy and Sell panel" {...drag("side")} />
          <LivePrice.Provider value={price}>
            <CoinSupply.Provider value={supply > 0 ? supply : undefined}>{trade}</CoinSupply.Provider>
          </LivePrice.Provider>
          {s && <Flow stats={s} />}
        </aside>
        <section aria-label="Trades and details" className="relative min-h-[260px] bg-void p-3 lg:col-start-1 lg:row-start-2 lg:min-h-0 lg:overflow-y-auto">
          {!panes.bottomHidden && <PaneHandle edge="top" label="Resize the trades area" {...drag("bottom")} />}
          <button
            type="button"
            onClick={toggleBottom}
            className="absolute left-1/2 top-2.5 z-20 hidden -translate-x-1/2 rounded-full border border-line-2 bg-panel-2 px-2.5 py-0.5 text-[10.5px] leading-none text-dim hover:text-chrome lg:block"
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
    </TerminalShell>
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
    <section aria-label="Coin" className="relative flex flex-wrap items-center gap-x-7 gap-y-2 overflow-hidden border-b border-line px-4 py-3 sm:px-5">
      {/* A soft glow from the coin's side in its day's colour: green up, red down. */}
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute -left-24 top-1/2 h-48 w-[36rem] -translate-y-1/2 rounded-full blur-2xl ${(stats?.change.h24 ?? coin?.change24h ?? 0) >= 0 ? "bg-up/[0.07]" : "bg-down/[0.07]"}`}
      />
      <div className="flex min-w-0 items-center gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element -- token icons come from any host */}
        {coin?.icon ? <img src={coin.icon} alt="" className="h-10 w-10 shrink-0 rounded-full ring-1 ring-line-2" /> : <span className="h-9 w-9 shrink-0 rounded-full bg-line" aria-hidden="true" />}
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h1 className="font-display-md text-[20px] leading-none text-chrome">${coin?.symbol || "…"}</h1>
            <span className="truncate text-[12.5px] text-muted">{coin?.name}</span>
            <NotOfficial symbol={coin?.symbol} name={coin?.name} />
          </div>
          <div className="mt-1 flex items-center gap-1.5">
            <span className="rounded-[3px] border border-line-2 px-1.5 py-px font-mono text-[9.5px] uppercase tracking-[0.12em] text-muted">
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
              className="font-mono text-[10.5px] text-dim hover:text-chrome"
              title="Copy the coin's address"
            >
              {copied ? "copied ✓" : `${short(token)} ⧉`}
            </button>
          </div>
          {(launchpad || lookalike || links.length > 0) && (
            <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px]">
              {launchpad &&
                (fromCrux ? (
                  <span className="rounded-[3px] bg-up/10 px-1.5 py-px text-up" title="Checked on-chain: Crux's own launch contract created this coin.">
                    Launched on {launchpad}
                  </span>
                ) : (
                  <span className="rounded-[3px] bg-panel-2 px-1.5 py-px text-muted">Launched on {launchpad}</span>
                ))}
              {lookalike && (
                <span
                  className="rounded-[3px] border border-down/60 bg-down/10 px-1.5 py-px text-down"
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
        {moves.map(([label, v]) => (
          <span key={label} className={`rounded-full border px-2.5 py-0.5 font-mono text-[11.5px] font-semibold ${v === undefined ? "border-line" : v >= 0 ? "border-up/25 bg-up/[0.05]" : "border-down/25 bg-down/[0.05]"}`}>
            <span className="text-muted">{label} </span>
            <span className={v === undefined ? "text-muted" : v >= 0 ? "text-up" : "text-down"}>{v === undefined ? "—" : pct(v)}</span>
          </span>
        ))}
      </div>
      <dl className="flex flex-wrap gap-x-5 gap-y-1 font-mono text-[13px]">
        <Stat label="Market cap" value={mcap !== undefined ? fmtCompact(mcap) : "—"} />
        <Stat label="Pool money" value={liquidity !== undefined ? fmtCompact(liquidity) : "—"} />
        <Stat label="Volume 24h" value={stats?.volume24h !== undefined ? fmtCompact(stats.volume24h) : "—"} />
        <Stat label="Age" value={stats?.createdAt ? ago(now, stats.createdAt) : "—"} />
      </dl>
    </section>
  );
}

/** The live price: it flashes green or red for a moment each time it moves (motion stops with "reduce motion"). */
function PriceTick({ price }: { price?: number }) {
  const [last, setLast] = useState(price);
  const [tick, setTick] = useState<{ dir: "up" | "down" | null; n: number }>({ dir: null, n: 0 });
  if (price !== last) {
    setLast(price);
    if (price !== undefined && last !== undefined) setTick((t) => ({ dir: price > last ? "up" : "down", n: t.n + 1 }));
  }
  return (
    <div key={tick.n} className={`font-mono text-[24px] font-semibold tracking-[-0.01em] text-bright ${tick.dir === "up" ? "price-tick-up" : tick.dir === "down" ? "price-tick-down" : ""}`}>
      {price !== undefined ? fmtPrice(price) : "…"}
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
    <section aria-label="Last 24 hours" className="mt-3 rounded-xl border border-line p-4">
      <p className="text-[12px] font-medium text-muted">Last 24 hours</p>
      <div className="mt-2 flex justify-between font-mono text-[12px]">
        <span className="text-up">{buys.toLocaleString("en-US")} buys</span>
        <span className="text-down">{sells.toLocaleString("en-US")} sells</span>
      </div>
      <div className="mt-1.5 flex h-1.5 overflow-hidden rounded-full bg-down/60" aria-hidden="true">
        <div className="bg-up" style={{ width: `${share}%` }} />
      </div>
      {stats.volume1h !== undefined && <p className="mt-2 font-mono text-[11px] text-dim">Traded in the last hour: {fmtCompact(stats.volume1h)}</p>}
    </section>
  );
}

type Tab = "trades" | "holders" | "details";
const th = "px-2 py-1.5 font-sans text-[11.5px] font-normal text-dim";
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
    ["holders", "Holder map"],
    ["details", "Details"],
  ];

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="mb-2 flex items-center justify-between gap-3">
        <div role="tablist" aria-label="Desk" className="flex gap-1 overflow-x-auto">
          {tabs.map(([t, label]) => (
            <button
              key={t}
              role="tab"
              type="button"
              aria-selected={tab === t}
              onClick={() => setTab(t)}
              className={`relative shrink-0 rounded-[4px] px-3 py-1 text-[12px] transition-colors ${tab === t ? "bg-panel-2 text-chrome after:absolute after:inset-x-2 after:-bottom-px after:h-0.5 after:rounded-full after:bg-signal after:shadow-[0_0_8px_var(--signal)]" : "text-muted hover:text-chrome"}`}
            >
              {label}
              {t === "trades" && <span className="ml-1.5 font-mono text-dim">{trades.length}</span>}
            </button>
          ))}
        </div>
        {tab === "trades" && (
          <div className="flex shrink-0 items-center gap-3 text-[11px]">
            {focus && (
              <button type="button" onClick={() => setFocus(null)} className="rounded-[4px] bg-panel-2 px-2 py-0.5 font-mono text-chrome">
                {short(focus)} ✕
              </button>
            )}
            <MinTradeFilter value={minUsd} onChange={setMinUsd} />
            <StarsOnChart />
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

      {tab === "holders" ? (
        <div className="min-h-0 flex-1 overflow-y-auto md:overflow-hidden">
          <HolderMap chain={network === "bsc" ? "bnb" : network} coin={token} accountUrl={x.account} />
        </div>
      ) : tab === "details" ? (
        <dl className="grid gap-x-8 gap-y-2 text-[12.5px] sm:grid-cols-2">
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
        <p className="px-2 py-4 text-[12.5px] text-dim">This coin has no market yet, so there are no trades to show.</p>
      ) : loading ? (
        <p className="px-2 py-4 text-[12.5px] text-dim">Reading the latest trades…</p>
      ) : busy ? (
        <p className="px-2 py-4 text-[12.5px] text-dim">Trades are busy for a moment. Trying again…</p>
      ) : shown.length === 0 ? (
        <p className="px-2 py-4 text-[12.5px] text-dim">No trades to show{focus || minUsd || savedOnly ? " with this filter" : " yet"}.</p>
      ) : (
        <div className="min-h-0 flex-1 overflow-auto">
          <table className="w-full min-w-[560px] text-left">
            <caption className="sr-only">Latest trades</caption>
            <thead className="sticky top-0 bg-void">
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
                      <span className="ml-1.5 rounded-[3px] bg-[#ff4fd8]/15 px-1 text-[10px] text-[#ff4fd8]" title="A KOL (well-known trader)">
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
        className={`inline-flex items-center gap-1 rounded-[4px] border px-2 py-0.5 transition-colors ${value ? "border-gold/50 bg-gold/10 text-gold" : "border-line-2 text-dim hover:text-chrome"}`}
      >
        {value ? `Min ${usdLabel(value)}` : "Min size"}
        <span aria-hidden="true">▾</span>
      </button>
      {open && (
        <div role="dialog" aria-label="Smallest trade shown" className="absolute right-0 top-full z-30 mt-1 w-56 rounded-lg border border-line-2 bg-panel p-3 shadow-[0_16px_30px_-12px_rgba(0,0,0,0.9)]">
          <p className="text-[11.5px] text-muted">Show buys and sells of at least:</p>
          <div className="mt-2 grid grid-cols-3 gap-1.5">
            {MIN_TRADE_PICKS.map((n) => (
              <button
                key={n}
                type="button"
                aria-pressed={value === n}
                onClick={() => pick(n)}
                className={`h-7 rounded-md border font-mono text-[11.5px] transition-colors ${value === n ? "border-gold/60 bg-gold/10 text-gold" : "border-line-2 text-chrome hover:border-chrome/50"}`}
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
              <span className="font-mono text-[11.5px] text-dim">$</span>
              <input
                inputMode="decimal"
                value={typed}
                onChange={(e) => setTyped(e.target.value.replace(/[^\d.]/g, ""))}
                placeholder="Any amount"
                aria-label="Smallest trade in dollars"
                className="h-7 w-full min-w-0 bg-transparent font-mono text-[11.5px] text-chrome outline-none"
              />
            </label>
            <button type="submit" disabled={!(typedUsd > 0)} className="h-7 rounded-md border border-line-2 px-2 text-[11.5px] text-chrome enabled:hover:border-gold/60 enabled:hover:text-gold disabled:opacity-40">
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
