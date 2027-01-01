"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { CoinIcon } from "@/components/ui/CoinIcon";
import { useSavedCoins } from "@/hooks/useSavedCoins";
import { savedFacts, savedHref, savedKey, type SavedCoin } from "@/lib/savedCoins";
import { useAfterChart } from "@/hooks/useAfterChart";
import { isRepeatMajor } from "@/lib/majors";
import { BASE_MAJORS, baseStocks, BNB_MAJORS, bnbMajors, evmMajors, freshBnbCoins, freshEvmCoins, trendingBnbCoins, trendingEvmCoins, type MajorCoin } from "@/lib/coinMarket";
import { fmtCompact, freshSolanaCoins, solanaCoins, SOLANA_MAJORS_LISTED, solanaStocks, trendingSolanaCoins, type CurveCoin } from "@/lib/solanaCoins";

type Chain = "all" | "sol" | "bnb" | "base" | "rh" | "ely";
type Category = "saved" | "trending" | "new" | "bonding" | "graduated" | "gainers" | "stocks" | "top";
type Item = {
  key: string;
  href: string;
  chain: "sol" | "bnb" | "base" | "rh" | "ely";
  symbol: string;
  icon?: string;
  mcap?: number;
  change?: number;
  createdAt?: number;
  /** The last hour's trading in USD: Trending ranks every chain on it. */
  volume1h?: number;
  /** How far along its bonding curve, 0-100 (Bonding). */
  progress?: number;
};

const CATEGORIES: [Category, string][] = [
  ["trending", "Trending"],
  ["new", "New"],
  ["stocks", "Stocks"],
  ["saved", "Saved"],
];
/** What the number on the right of each row is. */
const COLUMN: Record<Category, string> = { saved: "Last hour", trending: "Last hour", gainers: "Last hour", stocks: "Last hour", new: "Age", bonding: "Progress", graduated: "Last hour", top: "24 hours" };
/** The other lists, one tap further in. */
const MORE: [Category, string][] = [
  ["gainers", "Gainers"],
  ["bonding", "Bonding"],
  ["graduated", "Graduated"],
  ["top", "Top"],
];

/** Gainers leaves out moves on almost no trading (a few dollars can double a dust coin). */
const GAINER_MIN_VOLUME_1H = 5_000;

/**
 * Before graduation Crux can buy only Solana's curves (through Jupiter) and its own Base launches; BNB Chain's
 * four.meme and flap.sh curves and Robinhood Chain's Pons curve aren't routable yet, so those coins wait for
 * graduation instead of being listed unbuyable.
 */
const CURVE_NOTE: Partial<Record<Chain, string>> = {
  bnb: "BNB Chain coins appear here once they graduate to PancakeSwap: Crux can't buy them on four.meme or flap.sh's curve yet.",
  rh: "Robinhood Chain coins appear here once they graduate: Crux can't buy them on Pons's curve yet.",
};
/** Trending is for coins people trade as coins: anything bigger belongs under Top. */
const TRENDING_MAX_MCAP = 100_000_000;

const CHAINS: [Chain, string][] = [
  ["all", "All chains"],
  ["sol", "Solana"],
  ["bnb", "BNB Chain"],
  ["base", "Base"],
  ["rh", "Robinhood"],
  ["ely", "Elysium"],
];
/** The list a trader left open, kept while they move between coins (each chain's page draws its own list: it used to start over on Trending). */
let left: { chain: Chain; cat: Category } | null = null;
const SAVED_CHAIN: Record<SavedCoin["chain"], Item["chain"]> = { solana: "sol", bsc: "bnb", base: "base", robinhood: "rh", elysium: "ely" };
const CHAIN_NAME = Object.fromEntries(CHAINS) as Record<Chain, string>;

/** A Crux launch on Base, as /api/launches lists it (lib/launchFeed.ts). */
type FeedRow = { version: number; auctionId: number; token: string; symbol: string; phase: string; startTime: number; raised: string; graduationTarget: string; graduatedAt: number | null; totalSupply: string; priceUsd?: number; metadata: { image: string | null } };

const age = (ms: number) => {
  const s = Math.max(1, Math.floor((Date.now() - ms) / 1000));
  return s < 60 ? `${s}s` : s < 3_600 ? `${Math.floor(s / 60)}m` : s < 86_400 ? `${Math.floor(s / 3_600)}h` : `${Math.floor(s / 86_400)}d`;
};

/**
 * The terminal's coin list, every chain in one place, by category: Trending (most traded this hour, every chain ranked
 * together), New (seconds old), Bonding (about to graduate from a launchpad curve), Graduated (just did), Gainers
 * (biggest movers this hour, on real trading), Stocks (tokenized stocks) and Top (the big coins). No stablecoins. Clicking one switches the terminal.
 */
export function CoinRail({ current, initialCat = "trending" }: { current: string; initialCat?: Category }) {
  const [chain, setChain] = useState<Chain>(left?.chain ?? "all");
  const [cat, setCat] = useState<Category>(left?.cat ?? initialCat);
  useEffect(() => {
    left = { chain, cat };
  }, [chain, cat]);
  const saved = useSavedCoins().coins;
  const wantSol = chain === "all" || chain === "sol";
  const wantBnb = chain === "all" || chain === "bnb";
  const wantBase = chain === "all" || chain === "base";
  const wantRh = chain === "all" || chain === "rh";
  const wantEly = chain === "all" || chain === "ely";
  // Stocks on Base, BNB Chain and Robinhood Chain come from the same hourly lists as Trending.
  const hot = cat === "trending" || cat === "gainers" || cat === "stocks";
  const curve = cat === "bonding" || cat === "graduated";
  // The lists wait for the coin page's chart to get its candles first (or 1.5 s): they're side lists.
  const after = useAfterChart();

  const solTop = useQuery({ queryKey: ["solana-majors"], queryFn: () => solanaCoins(SOLANA_MAJORS_LISTED), refetchInterval: 30_000, staleTime: 15_000, enabled: after && (cat === "top" && wantSol) });
  const bnbTop = useQuery({ queryKey: ["bnb-majors"], queryFn: bnbMajors, refetchInterval: 30_000, staleTime: 15_000, enabled: after && (cat === "top" && wantBnb) });
  const solNew = useQuery({ queryKey: ["solana-fresh"], queryFn: () => freshSolanaCoins(), refetchInterval: 15_000, staleTime: 5_000, enabled: after && (cat === "new" && wantSol) });
  const bnbNew = useQuery({ queryKey: ["bnb-fresh"], queryFn: () => freshBnbCoins(), refetchInterval: 30_000, staleTime: 10_000, enabled: after && (cat === "new" && wantBnb) });
  const solHot = useQuery({ queryKey: ["solana-trending"], queryFn: () => trendingSolanaCoins(), refetchInterval: 30_000, staleTime: 15_000, enabled: after && (hot && wantSol) });
  const baseTop = useQuery({ queryKey: ["base-majors"], queryFn: () => evmMajors("base"), refetchInterval: 30_000, staleTime: 15_000, enabled: after && (cat === "top" && wantBase) });
  const baseNew = useQuery({ queryKey: ["base-fresh"], queryFn: () => freshEvmCoins("base"), refetchInterval: 30_000, staleTime: 10_000, enabled: after && (cat === "new" && wantBase) });
  const baseHot = useQuery({ queryKey: ["base-trending"], queryFn: () => trendingEvmCoins("base"), refetchInterval: 60_000, staleTime: 30_000, enabled: after && (hot && wantBase) });
  // Crux's own launches on Base (shared with the search box: the same cached list).
  const baseFeed = useQuery({
    queryKey: ["launch-feed"],
    queryFn: async () => {
      const r = await fetch("/api/launches");
      if (!r.ok) throw new Error(`launches ${r.status}`);
      return ((await r.json()) as { launches: FeedRow[] }).launches;
    },
    refetchInterval: 60_000,
    staleTime: 30_000,
    enabled: wantBase,
  });
  const bnbHot = useQuery({ queryKey: ["bnb-trending"], queryFn: trendingBnbCoins, refetchInterval: 60_000, staleTime: 30_000, enabled: after && (hot && wantBnb) });
  // Robinhood Chain: its trending coins double as its Top list (it has no fixed list of big coins yet).
  const rhHot = useQuery({ queryKey: ["robinhood-trending"], queryFn: () => trendingEvmCoins("robinhood"), refetchInterval: 60_000, staleTime: 30_000, enabled: after && ((hot || cat === "top") && wantRh) });
  const rhNew = useQuery({ queryKey: ["robinhood-fresh"], queryFn: () => freshEvmCoins("robinhood"), refetchInterval: 30_000, staleTime: 10_000, enabled: after && (cat === "new" && wantRh) });
  // Elysium (Kinetiq's Hyperliquid chain), as Robinhood Chain: its trending coins double as its Top list.
  const elyHot = useQuery({ queryKey: ["elysium-trending"], queryFn: () => trendingEvmCoins("elysium"), refetchInterval: 60_000, staleTime: 30_000, enabled: after && ((hot || cat === "top") && wantEly) });
  const elyNew = useQuery({ queryKey: ["elysium-fresh"], queryFn: () => freshEvmCoins("elysium"), refetchInterval: 30_000, staleTime: 10_000, enabled: after && (cat === "new" && wantEly) });
  // Solana's about-to-graduate and just-graduated coins (every Solana launchpad), shared through the site's cache.
  const solCurve = useQuery({
    queryKey: ["solana-curve-lists"],
    queryFn: async () => {
      const r = await fetch("/api/pulse");
      if (!r.ok) throw new Error(`pulse ${r.status}`);
      return (await r.json()) as { bonding: CurveCoin[]; graduated: CurveCoin[] };
    },
    refetchInterval: 15_000,
    staleTime: 5_000,
    enabled: after && curve && wantSol,
  });
  // Base: Coinbase's real tokenized stocks and ETFs with a tradable market, not whatever trends with a company's name.
  const baseStockList = useQuery({ queryKey: ["base-stocks"], queryFn: baseStocks, refetchInterval: 120_000, staleTime: 60_000, enabled: after && cat === "stocks" && wantBase });
  const solStocks = useQuery({ queryKey: ["solana-stocks"], queryFn: solanaStocks, refetchInterval: 60_000, staleTime: 30_000, enabled: after && cat === "stocks" && wantSol });

  const savedLive = useQuery({ queryKey: ["saved-coins", saved.map(savedKey).join()], queryFn: () => savedFacts(saved), refetchInterval: 30_000, staleTime: 15_000, placeholderData: (d) => d, enabled: after && cat === "saved" && saved.length > 0 });

  const sol = (c: { mint: string; symbol: string; icon?: string; mcap?: number }, extra: Partial<Item> = {}): Item => ({ key: `sol:${c.mint}`, href: `/sol/${c.mint}`, chain: "sol", symbol: c.symbol, icon: c.icon, mcap: c.mcap, ...extra });
  const bnb = (c: { address: string; symbol: string; icon?: string; mcap?: number }, extra: Partial<Item> = {}): Item => ({ key: `bnb:${c.address}`, href: `/bnb/${c.address}`, chain: "bnb", symbol: c.symbol, icon: c.icon, mcap: c.mcap, ...extra });

  const baseLaunches = (wantBase ? (baseFeed.data ?? []) : []).filter((c) => c.version === 9);
  const baseItem = (c: FeedRow, extra: Partial<Item> = {}): Item => {
    const mcap = (c.priceUsd ?? 0) * Number(c.totalSupply);
    return { key: `base:${c.auctionId}`, href: `/launch/v9/${c.auctionId}`, chain: "base", symbol: c.symbol || "TOKEN", icon: c.metadata.image ?? undefined, mcap: mcap > 0 ? mcap : undefined, ...extra };
  };
  const baseLoading = wantBase && baseFeed.isLoading;
  // Any other Base coin (GeckoTerminal / DexScreener): its own coin page, traded from the one balance.
  const baseCoin = (c: { address: string; symbol: string; icon?: string; mcap?: number }, extra: Partial<Item> = {}): Item => ({ key: `base:${c.address.toLowerCase()}`, href: `/base/${c.address}`, chain: "base", symbol: c.symbol, icon: c.icon, mcap: c.mcap, ...extra });
  const rh = (c: { address: string; symbol: string; icon?: string; mcap?: number }, extra: Partial<Item> = {}): Item => ({ key: `rh:${c.address.toLowerCase()}`, href: `/rh/${c.address}`, chain: "rh", symbol: c.symbol, icon: c.icon, mcap: c.mcap, ...extra });
  const ely = (c: { address: string; symbol: string; icon?: string; mcap?: number }, extra: Partial<Item> = {}): Item => ({ key: `ely:${c.address.toLowerCase()}`, href: `/ely/${c.address}`, chain: "ely", symbol: c.symbol, icon: c.icon, mcap: c.mcap, ...extra });
  const cruxTokens = new Set(baseLaunches.map((c) => c.token.toLowerCase()));
  const notCrux = <T extends { address: string }>(l: T[]) => l.filter((c) => !cruxTokens.has(c.address.toLowerCase()));

  let items: Item[] = [];
  let loading = false;
  if (cat === "saved") {
    items = saved
      .filter((c) => chain === "all" || SAVED_CHAIN[c.chain] === chain)
      .map((c) => {
        const f = savedLive.data?.[savedKey(c)];
        return { key: `saved:${savedKey(c)}`, href: savedHref(c), chain: SAVED_CHAIN[c.chain], symbol: c.symbol, icon: c.icon ?? f?.icon, mcap: f?.mcap, change: f?.change1h };
      });
  } else if (cat === "top") {
    const s = wantSol ? (solTop.data ?? []).map((c) => sol(c, { change: c.change24h })) : [];
    const b = wantBnb ? (bnbTop.data ?? BNB_MAJORS.map((m): MajorCoin => ({ ...m, name: m.symbol }))).map((c) => bnb(c, { change: c.change24h })) : [];
    const ba = wantBase ? [...baseLaunches.map((c) => baseItem(c)), ...notCrux(baseTop.data ?? BASE_MAJORS.map((m): MajorCoin => ({ ...m, name: m.symbol }))).map((c) => baseCoin(c, { change: c.change24h }))] : [];
    const r = wantRh ? (rhHot.data ?? []).map((c) => rh(c)) : [];
    const e = wantEly ? (elyHot.data ?? []).map((c) => ely(c)) : [];
    // Every chain at once: ETH and Bitcoin once each (lib/majors); one chain picked: all of its own.
    items = [...s, ...b, ...ba, ...r, ...e].filter((c) => chain !== "all" || !isRepeatMajor(c.key)).sort((x, y) => (y.mcap ?? 0) - (x.mcap ?? 0));
    loading = (wantSol && solTop.isLoading) || baseLoading || (wantRh && rhHot.isLoading) || (wantEly && elyHot.isLoading);
  } else if (cat === "new") {
    const s = wantSol ? (solNew.data ?? []).slice(0, 30).map((c) => sol(c, { createdAt: c.createdAt })) : [];
    const b = wantBnb ? (bnbNew.data ?? []).slice(0, 30).map((c) => bnb(c, { createdAt: c.createdAt })) : [];
    const ba = wantBase ? [...baseLaunches.map((c) => baseItem(c, { createdAt: c.startTime * 1000 })), ...notCrux((baseNew.data ?? []).slice(0, 30)).map((c) => baseCoin(c, { createdAt: c.createdAt }))] : [];
    const r = wantRh ? (rhNew.data ?? []).slice(0, 30).map((c) => rh(c, { createdAt: c.createdAt })) : [];
    const e = wantEly ? (elyNew.data ?? []).slice(0, 30).map((c) => ely(c, { createdAt: c.createdAt })) : [];
    items = [...s, ...b, ...ba, ...r, ...e].sort((x, y) => (y.createdAt ?? 0) - (x.createdAt ?? 0));
    loading = (wantSol && solNew.isLoading) || (wantBnb && bnbNew.isLoading) || baseLoading || (wantBase && baseNew.isLoading) || (wantRh && rhNew.isLoading) || (wantEly && elyNew.isLoading);
  } else if (cat === "bonding") {
    // Closest to graduating first. Crux's own Base launches: money raised against the launch's graduation target.
    const s = wantSol ? (solCurve.data?.bonding ?? []).map((c) => sol(c, { progress: c.progress })) : [];
    const ba = baseLaunches
      .filter((c) => c.phase === "curve")
      .map((c) => {
        const target = Number(c.graduationTarget);
        return baseItem(c, { progress: target > 0 ? Math.min(100, (Number(c.raised) / target) * 100) : undefined });
      });
    items = [...s, ...ba].sort((x, y) => (y.progress ?? 0) - (x.progress ?? 0));
    loading = (wantSol && solCurve.isLoading) || baseLoading;
  } else if (cat === "graduated") {
    // Newest graduation first, each with its last-hour move.
    const s = wantSol ? (solCurve.data?.graduated ?? []).map((c) => sol(c, { change: c.change1h, createdAt: c.graduatedAt })) : [];
    const ba = baseLaunches.filter((c) => c.phase === "graduated").map((c) => baseItem(c, { createdAt: c.graduatedAt ? c.graduatedAt * 1000 : c.startTime * 1000 }));
    items = [...s, ...ba].sort((x, y) => (y.createdAt ?? 0) - (x.createdAt ?? 0));
    loading = (wantSol && solCurve.isLoading) || baseLoading;
  } else if (cat === "stocks") {
    // Tokenized stocks on every chain, most traded this hour first.
    const s = wantSol ? (solStocks.data ?? []).map((c) => sol(c, { change: c.change1h, volume1h: c.volume1h })) : [];
    const b = wantBnb ? (bnbHot.data ?? []).filter((c) => c.stock).map((c) => bnb(c, { change: c.change1h, volume1h: c.volume1h })) : [];
    const ba = wantBase ? (baseStockList.data ?? []).map((c) => baseCoin(c, { change: c.change1h, volume1h: c.volume1h })) : [];
    const r = wantRh ? (rhHot.data ?? []).filter((c) => c.stock).map((c) => rh(c, { change: c.change1h, volume1h: c.volume1h })) : [];
    const e = wantEly ? (elyHot.data ?? []).filter((c) => c.stock).map((c) => ely(c, { change: c.change1h, volume1h: c.volume1h })) : [];
    items = [...s, ...b, ...ba, ...r, ...e].sort((x, y) => (y.volume1h ?? 0) - (x.volume1h ?? 0));
    loading = (wantSol && solStocks.isLoading) || (wantBnb && bnbHot.isLoading) || (wantBase && baseStockList.isLoading) || (wantRh && rhHot.isLoading) || (wantEly && elyHot.isLoading);
  } else {
    // Every chain ranked together on the last hour's trading (founder 2026-12-04: "the way you categorize trending is
    // wrong"): no more taking turns per chain, and Crux's own Base launches show under Bonding, Graduated and New
    // instead of topping Trending whether or not anyone traded them.
    const coin = <T extends { stock?: boolean }>(l: T[]) => l.filter((c) => !c.stock);
    const s = wantSol ? (solHot.data ?? []).map((c) => sol(c, { change: c.change1h, volume1h: c.volume1h })) : [];
    const b = wantBnb ? coin(bnbHot.data ?? []).map((c) => bnb(c, { change: c.change1h, volume1h: c.volume1h })) : [];
    // Only when Base is picked (a cached list stays filled after switching to another chain).
    const ba = wantBase ? coin(notCrux(baseHot.data ?? [])).map((c) => baseCoin(c, { change: c.change1h, volume1h: c.volume1h })) : [];
    const r = wantRh ? coin(rhHot.data ?? []).map((c) => rh(c, { change: c.change1h, volume1h: c.volume1h })) : [];
    const e = wantEly ? coin(elyHot.data ?? []).map((c) => ely(c, { change: c.change1h, volume1h: c.volume1h })) : [];
    const all = [...s, ...b, ...ba, ...r, ...e].filter((c) => (c.mcap ?? 0) <= TRENDING_MAX_MCAP);
    items =
      cat === "gainers"
        ? all.filter((c) => (c.change ?? 0) > 0 && (c.volume1h ?? 0) >= GAINER_MIN_VOLUME_1H).sort((x, y) => (y.change ?? 0) - (x.change ?? 0))
        : all.sort((x, y) => (y.volume1h ?? 0) - (x.volume1h ?? 0));
    loading = (wantSol && solHot.isLoading) || (wantBnb && bnbHot.isLoading) || (wantBase && baseHot.isLoading) || (wantRh && rhHot.isLoading) || (wantEly && elyHot.isLoading);
  }
  const note = cat === "bonding" || cat === "graduated" ? CURVE_NOTE[chain] : undefined;

  const more = MORE.some(([c]) => c === cat);
  const pick = "h-9 min-w-0 flex-1 cursor-pointer rounded-full bg-transparent px-1 @min-[250px]:px-2.5 text-[13px] transition-colors hover:text-chrome focus-visible:outline-2 focus-visible:outline-chrome";
  return (
    <nav aria-label="Coins" className="@container flex min-h-0 flex-1 flex-col bg-panel">
      {/* Dragged narrow, the four lists sit two by two: none is ever cut off (founder 2027-01-01). */}
      <div role="tablist" aria-label="Category" className="mx-3 mt-3 grid grid-cols-2 rounded-[20px] bg-panel-2 p-1 @min-[250px]:flex @min-[250px]:rounded-full">
        {CATEGORIES.map(([c, label]) => (
          <button key={c} type="button" role="tab" aria-selected={cat === c} onClick={() => setCat(c)} className={`h-8 flex-auto rounded-full px-2 text-[13px] font-medium transition-colors max-xl:h-10 max-xl:text-[14px] ${cat === c ? "bg-raise text-chrome" : "text-muted hover:text-chrome"}`}>
            {label}
          </button>
        ))}
      </div>
      <div className="flex gap-1 px-2 pb-1 pt-1.5">
        <select aria-label="Chain" value={chain} onChange={(e) => setChain(e.target.value as Chain)} className={`${pick} ${chain === "all" ? "text-muted" : "text-chrome"}`}>
          {CHAINS.map(([c, label]) => (
            <option key={c} value={c} className="bg-panel-2 text-chrome">
              {label}
            </option>
          ))}
        </select>
        <select aria-label="More lists" value={more ? cat : ""} onChange={(e) => e.target.value && setCat(e.target.value as Category)} className={`${pick} ${more ? "text-chrome" : "text-muted"}`}>
          <option value="" disabled hidden>
            More lists
          </option>
          {MORE.map(([c, label]) => (
            <option key={c} value={c} className="bg-panel-2 text-chrome">
              {label}
            </option>
          ))}
        </select>
      </div>
      {items.length > 0 && (
        <p className="flex justify-between px-4 pb-1 pt-0.5 text-[12px] text-dim">
          <span>Market cap</span>
          <span>{COLUMN[cat]}</span>
        </p>
      )}
      <div className="min-h-0 flex-1 overflow-y-auto">
        {note && <p className="border-b border-line px-3 py-2 text-[12px] leading-snug text-dim">{note}</p>}
        <List items={items} current={current} empty={cat === "saved" ? "Tap the star on a coin's page to keep it here." : loading || !after ? "Loading…" : note ? "" : "Nothing here right now."} />
      </div>
    </nav>
  );
}

function List({ items, current, empty }: { items: Item[]; current: string; empty: string }) {
  if (items.length === 0) return empty ? <p className="px-3 py-3 text-[12px] text-dim">{empty}</p> : null;
  return (
    <ul className="py-1">
      {items.map((c) => {
        const on = c.href.toLowerCase() === current.toLowerCase();
        return (
          <li key={c.key}>
            <Link
              href={c.href}
              aria-current={on ? "page" : undefined}
              className={`mx-1.5 flex items-center gap-2 rounded-xl px-1.5 py-2 @min-[250px]:gap-3 @min-[250px]:px-2.5 transition-colors ${on ? "bg-panel-2" : "hover:bg-tint/[0.05]"}`}
            >
              <CoinIcon src={c.icon} symbol={c.symbol} seed={c.key} className="h-6 w-6 @min-[250px]:h-8 @min-[250px]:w-8" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[14px] font-medium leading-tight text-chrome">{c.symbol}</span>
                <span className="block truncate text-[12px] leading-tight text-muted">
                  {!!c.mcap && <span className="text-chrome/80">{fmtCompact(c.mcap)}</span>}
                  <span className={c.mcap ? "hidden @min-[250px]:inline" : undefined}>
                    {!!c.mcap && " · "}
                    {CHAIN_NAME[c.chain]}
                  </span>
                </span>
              </span>
              <span className="shrink-0 text-right text-[13px] @min-[250px]:min-w-12">
                {c.progress !== undefined ? (
                  <span className="flex flex-col items-end gap-0.5" title={`${c.progress.toFixed(1)}% of the way to graduating`}>
                    <span className="text-chrome">{Math.floor(c.progress)}%</span>
                    <span className="h-[3px] w-10 overflow-hidden rounded-full bg-line">
                      <span className="block h-full rounded-full bg-signal" style={{ width: `${Math.max(2, Math.min(100, c.progress))}%` }} />
                    </span>
                  </span>
                ) : c.change !== undefined ? (
                  <span className={Math.abs(c.change) < 0.05 ? "text-muted" : c.change > 0 ? "text-up" : "text-down"}>
                    {c.change >= 0.05 ? "+" : ""}
                    {Math.abs(c.change) < 0.05 ? "0" : Math.abs(c.change) >= 100 ? Math.round(c.change) : c.change.toFixed(1)}%
                  </span>
                ) : c.createdAt ? (
                  <span className="text-dim">{age(c.createdAt)}</span>
                ) : null}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * The coin list on phones and tablets (the side rail shows only on wide screens): a panel from the left with every
 * chain and category, Stocks included. Closes on Escape, on the backdrop, and when a coin is picked.
 */
export function CoinRailDrawer({ current, open, onClose }: { current: string; open: boolean; onClose: () => void }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 xl:hidden" role="dialog" aria-modal="true" aria-label="Coins and stocks">
      <button type="button" aria-label="Close the coin list" onClick={onClose} className="absolute inset-0 bg-void/70 backdrop-blur-[2px]" />
      <div className="absolute inset-y-0 left-0 flex w-[min(88vw,380px)] flex-col bg-panel">
        <div className="flex items-center justify-between px-4 py-3">
          <span className="text-[13px] font-semibold text-chrome">Coins and stocks</span>
          <button type="button" onClick={onClose} className="rounded px-2 py-1 text-[13px] text-muted hover:text-chrome">
            Close
          </button>
        </div>
        {/* Tapping a coin closes the panel as the page changes behind it. */}
        <div className="flex min-h-0 flex-1 flex-col" onClick={(e) => (e.target as HTMLElement).closest("a") && onClose()}>
          <CoinRail current={current} />
        </div>
      </div>
    </div>
  );
}
