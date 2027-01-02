"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { watchCoinTrades, type FeedStatus } from "@/lib/coinFeed";
import { relay } from "@/hooks/useSolanaTrading";
import { newestFirst, poolTrades, type CoinTrade } from "@/lib/coinMarket";
import { anchoredTrades, saneCandles, saneTrades } from "@/lib/saneTrades";
import type { Address, Hex } from "viem";
import { topPool, type ChartNetwork } from "@/lib/solanaCoins";
import type { PoolTrade } from "@/hooks/usePoolSwaps";
import { directPage, withNewestPage, withOlderPage, type History } from "@/lib/marketHistory";
import { afterLaunch, curveCandles, joinedUp, joinLaunch, candlesAround, launchCandles, missingMinutes, withEarlierTrades, type LaunchHistory } from "@/lib/launchHistory";

/** A Solana or BNB Chain coin the Crux pro chart draws (its busiest market; history and live trades from Crux's server). */
export type RemoteCoin = { network: ChartNetwork; token: string };

/**
 * One page of USD candles at `interval` seconds, the newest or the ones before `before`. Crux's server first (it keeps
 * every candle it ever read: crux-solver candlestore.ts); when the market data site refuses the server, or it hasn't
 * answered in 1.5 s, this browser reads the page itself. On Base the pool may be left out (null): the server finds it,
 * so the chart's first candles don't wait for the page's own market lookup.
 */
async function historyPage(network: ChartNetwork, pool: string | null, token: string, interval: number, before?: number): Promise<History> {
  const server = relay<{ candles: number[][]; more?: boolean; partial?: boolean; pool?: string | null }>("/v1/coin-candles", { chain: network, coin: token, ...(pool ? { pool } : {}), interval, ...(before !== undefined ? { before } : {}) }).then(
    (r): History => ({ candles: r.candles.map(([time, open, high, low, close, volume]) => ({ time, open, high, low, close, volume, trades: 0 })), more: r.more === true, pool: r.pool ?? pool, ...(r.partial ? { partial: true } : {}) }),
  );
  const slow = pool ? new Promise<null>((done) => setTimeout(() => done(null), 1_500)) : new Promise<null>(() => undefined);
  const first = await Promise.race([server.catch(() => null), slow]);
  if (first && !first.partial) return first;
  const at = first?.pool ?? pool;
  // Nothing older on this market isn't the coin's start: it may have traded on an earlier one, which only the server
  // reads (crux-solver earliermarket.ts). Its answer is waited for. So is it for a market the site has no candles of at
  // all: the server reads those from the chain (live 2027-01-01, $AGI: busy for 12 minutes, none of it on the site).
  const own = at
    ? directPage(network, at, token, interval, before).then((page) => (page.candles.length === 0 ? Promise.reject(new Error("the server knows")) : page))
    : Promise.reject(new Error("no market"));
  if (!first) {
    // Whichever reads it first; the server's partial answer only when nothing better comes.
    const best = await Promise.any([own, server.then((r) => (r.partial ? Promise.reject(new Error("partial")) : r))]).catch(() => null);
    return best ?? (await server);
  }
  return own.then(
    // The server's older candles stay in front of the fresh page, where they meet.
    (page) => (before === undefined ? withNewestPage(first, page) : page),
    () => first,
  );
}

/** History that couldn't be read just now is asked for again in 5 s instead of a minute (founder 2026-12-04). */
const historyEvery = (q: { state: { data?: History } }) => (q.state.data?.partial ? 5_000 : 60_000);
/** The most candles the chart draws (ProChart's MAX_CANDLES): no reason to read further back. */
const MOST = 5_000;
const readingOlder = new Set<string>();

/**
 * What the pro chart draws for a coin on another chain: its latest trades (newest first, as the chart's own swaps
 * are) and candles at the picked timeframe. Under a minute, candles are made from the latest trades (GeckoTerminal's
 * smallest candle is one minute); from a minute up, from GeckoTerminal's candles, merged when the size isn't one it has.
 */
export function useRemoteChart(coin: RemoteCoin | null, interval: number, intervalKnown = true) {
  const [liveFeed, setLiveFeed] = useState(false);
  // How current the feed says it is (BNB Chain and Base), and how long after their block trades reached this page.
  const [feed, setFeed] = useState<{ key: string; status: FeedStatus } | null>(null);
  const [arrival, setArrival] = useState<{ key: string; lags: number[] } | null>(null);
  // The oldest trade the live feed opened with (ms): what traded before it is read from the market's own list.
  const [feedStart, setFeedStart] = useState<{ key: string; at: number } | null>(null);
  const pool = useQuery({ queryKey: ["coin-pool-addr", coin?.network, coin?.token], queryFn: () => topPool(coin!.network, coin!.token), enabled: coin !== null, staleTime: 60_000 });
  const addr = pool.data ?? null;
  const trades = useQuery({
    // The same query the terminal's trades tab reads (one request for both).
    // Keyed by the coin when it has no listed market yet (minutes old): the live feed still brings its trades.
    queryKey: ["coin-trades", coin?.network, addr ?? coin?.token],
    // Filled by the live feed: the market's latest trades when it opens, then each one as it lands.
    queryFn: () => [] as CoinTrade[],
    enabled: false,
    // With the live feed on, this only fills in history now and then; the feed brings each trade as it lands.
    refetchInterval: () => (liveFeed ? 60_000 : 10_000),
    staleTime: 5_000,
  });

  // The coin's launch phase, before any market data site saw it (crux-solver launchhistory.ts / bnblaunch.ts: a Solana coin's
  // pump.fun curve trades): the chart and the creator's DB / DS badges start at its first trade. A first read can
  // take minutes on the server: asked again every few seconds until it's ready; a coin still on its curve every 30 s.
  const launch = useQuery({
    queryKey: ["launch-history", coin?.network, coin?.token],
    // Solana (pump.fun, LetsBonk / LaunchLab, Meteora's curve for Bags and the like…) and BNB Chain (four.meme, flap.sh) coins: their launch curves, before the market data sites saw them.
    enabled: coin?.network === "solana" || coin?.network === "bsc",
    staleTime: 10_000,
    queryFn: () => relay<LaunchHistory>("/v1/launch-history", { chain: coin!.network, coin: coin!.token }),
    refetchInterval: (q) => {
      const d = q.state.data;
      // Most reads take under 20 s: asked often at first, so the chart gets them as soon as they're there.
      return !d || d.loading ? (q.state.dataUpdateCount < 10 ? 2_500 : 10_000) : d.none || d.complete ? false : 30_000;
    },
  });
  const launchTrades = launch.data && !launch.data.loading && !launch.data.none ? launch.data.trades : null;
  // Its curve as one-minute candles instead, when the server couldn't read the trades (crux-solver launchhistory.ts).
  const launchCurve = launch.data && !launch.data.loading && !launch.data.none && launch.data.candles?.length ? launch.data.candles : null;

  // When the coin graduated from its launchpad (pump.fun, LetsBonk / Raydium LaunchLab, Moonshot…), as Jupiter has it:
  // the "Graduated" marker for launchpads whose curve Crux doesn't read. Asked again every minute until it graduates.
  const jupGraduated = useQuery({
    queryKey: ["jupiter-graduated", coin?.token],
    enabled: coin?.network === "solana",
    staleTime: 60_000,
    retry: 1,
    refetchInterval: (q) => (q.state.data ? false : 60_000),
    queryFn: async () => {
      const r = await fetch(`https://lite-api.jup.ag/tokens/v2/search?query=${encodeURIComponent(coin!.token)}`);
      if (!r.ok) return null;
      const hit = ((await r.json()) as { id: string; graduatedAt?: string }[]).find((t) => t.id === coin!.token);
      const at = hit?.graduatedAt ? Date.parse(hit.graduatedAt) : NaN;
      return Number.isFinite(at) ? Math.floor(at / 1000) : null;
    },
  });

  // Every trade on the coin's market, pushed by Crux's server the moment it lands (crux-solver coinfeed.ts), merged
  // into the trades list the chart and the trades tab both read.
  const qc = useQueryClient();
  useEffect(() => {
    if (!coin || pool.isPending) return;
    const key = ["coin-trades", coin.network, addr ?? coin.token];
    const me = `${coin.network}:${coin.token}`;
    let first = true;
    // Far-off prices seen on this coin, so a real crash is believed once trades keep landing there (lib/saneTrades).
    const offs: { price: number; at: number }[] = [];
    return watchCoinTrades(
      coin.network,
      coin.token,
      (fresh) => {
      setLiveFeed(true);
      const at = Date.now();
      // Timed: trades that land while the page is open (the first batch is what already happened).
      // That batch can hold trades from an earlier visit, hours old: the feed is only sure to be whole from now on.
      if (first) setFeedStart({ key: me, at });
      const lags = first ? [] : fresh.filter((t) => t.seq !== undefined && at - t.time < 120_000).map((t) => at - t.time);
      first = false;
      if (lags.length) setArrival((a) => ({ key: me, lags: [...(a?.key === me ? a.lags : []), ...lags].slice(-200) }));
      qc.setQueryData<CoinTrade[]>(key, (old) => {
        // A trade read from a market's balances carries no transaction: its own id keeps it apart.
        const keyOf = (t: CoinTrade) => t.tx || t.id;
        const have = new Set((old ?? []).map(keyOf));
        const add = saneTrades(fresh.filter((t) => !have.has(keyOf(t))), old ?? [], offs);
        if (add.length === 0) return old;
        return [...add, ...(old ?? [])].sort(newestFirst).slice(0, 600);
      });
      },
      (status) => setFeed({ key: me, status }),
    );
  }, [coin, addr, qc, pool.isPending]);

  // Base: Crux's server streams each trade from the chain; only while that feed hasn't answered (or can't follow the
  // market) are the market's latest trades read from GeckoTerminal every 30 s.
  useEffect(() => {
    if (!coin || coin.network !== "base" || !addr || liveFeed) return;
    const key = ["coin-trades", coin.network, addr];
    let stop = false;
    const read = () =>
      poolTrades("base", addr, coin.token)
        .then((fresh) => {
          if (stop || fresh.length === 0) return;
          qc.setQueryData<CoinTrade[]>(key, (old) => {
            const have = new Set((old ?? []).map((t) => t.tx || t.id));
            const add = saneTrades(fresh.filter((t) => !have.has(t.tx || t.id)), old ?? []);
            if (add.length === 0) return old;
            return [...add, ...(old ?? [])].sort(newestFirst).slice(0, 600);
          });
        })
        .catch(() => undefined);
    // The feed answers within a few seconds: only when it hasn't, so this never takes the chart's own reads.
    const soon = setTimeout(read, 5_000);
    const t = setInterval(read, 30_000);
    return () => {
      stop = true;
      clearTimeout(soon);
      clearInterval(t);
    };
  }, [coin, addr, qc, liveFeed]);
  const fine = interval < 60;
  // Base: asked at once, the pool found by the server when the page hasn't found it yet (the same busiest market).
  const serverPool = coin?.network === "base";
  const historyKey = (size: number) => (serverPool ? ["coin-ohlcv", coin?.network, coin?.token, size] : ["coin-ohlcv", coin?.network, addr, size]);
  const poolNow = () => (serverPool ? qc.getQueryData<string | null>(["coin-pool-addr", coin!.network, coin!.token]) : addr) ?? null;
  /** The newest candles, joined to those already on the chart (the older pages read by scrolling back). */
  const readHistory = async (size: number): Promise<History> => {
    const page = await historyPage(coin!.network, poolNow(), coin!.token, size);
    return withNewestPage(qc.getQueryData<History>(historyKey(size)), page);
  };
  const history = useQuery({
    queryKey: historyKey(interval),
    queryFn: () => readHistory(interval),
    enabled: coin !== null && intervalKnown && (serverPool || addr !== null) && !fine,
    refetchInterval: historyEvery,
    staleTime: 30_000,
  });
  // Under a minute the candles come from trades, and only the latest few hundred are loaded: the stretch between the
  // launch phase and them is drawn from the market's one-minute candles, so the chart runs unbroken from the first
  // trade (founder 2026-12-03: "the chart looks starting in the middle"). The same query the 1m chart uses.
  const minutes = useQuery({
    queryKey: historyKey(60),
    queryFn: () => readHistory(60),
    enabled: coin !== null && fine && (serverPool || addr !== null),
    refetchInterval: historyEvery,
    staleTime: 30_000,
  });
  const candles = { data: history.data?.candles, isError: history.isError };
  const bridge = { data: minutes.data?.candles };
  // Solana's live feed starts when someone opens the coin: the market's trades before that (its latest 300), for the
  // second-by-second chart. The list runs a few seconds behind, so it's read again until it reaches the feed's start.
  const since = coin && feedStart?.key === `${coin.network}:${coin.token}` ? feedStart.at : null;
  const listed = useQuery({
    queryKey: ["listed-trades", coin?.network, addr],
    queryFn: () => poolTrades(coin!.network, addr!, coin!.token),
    enabled: coin?.network === "solana" && addr !== null && fine,
    staleTime: Infinity,
    retry: 2,
    refetchInterval: (q) => {
      const newest = (q.state.data ?? []).reduce((m, t) => Math.max(m, t.time), 0);
      const met = since !== null && newest > 0 && (newest >= since - 2_000 || q.state.dataUpdatedAt > since + 60_000);
      return met || q.state.dataUpdateCount >= 6 ? false : 15_000;
    },
  });
  const marketTrades = useMemo(() => (trades.data || listed.data?.length ? withEarlierTrades(trades.data ?? [], fine ? listed.data : undefined) : undefined), [trades.data, listed.data, fine]);

  // The history the chart is drawing, and reading further back in it.
  const held = fine ? minutes.data : history.data;
  const heldSize = fine ? 60 : interval;
  const heldKey = JSON.stringify(historyKey(heldSize));
  /** The history whose older page the trader is waiting for. */
  const [waiting, setWaiting] = useState<string | null>(null);
  const again = useRef({ key: "", load: () => {} });
  const loadOlder = useCallback(() => {
    const key = JSON.parse(heldKey) as unknown[];
    const now = qc.getQueryData<History>(key);
    if (!coin || !now?.more || !now.candles.length || now.candles.length >= MOST || readingOlder.has(heldKey)) return;
    readingOlder.add(heldKey);
    setWaiting(heldKey);
    const pool = now.pool ?? (key[0] && coin.network !== "base" ? (key[2] as string) : null);
    void historyPage(coin.network, pool, coin.token, key[3] as number, now.candles[0].time)
      .then((page) => {
        if (page.partial) throw new Error("refused");
        qc.setQueryData<History>(key, (cur) => cur && withOlderPage(cur, page), { updatedAt: qc.getQueryState(key)?.dataUpdatedAt });
        readingOlder.delete(heldKey);
        setWaiting((w) => (w === heldKey ? null : w));
      })
      // Refused: asked again in a few seconds, while the trader is still on this chart.
      .catch(() =>
        setTimeout(() => {
          readingOlder.delete(heldKey);
          if (again.current.key === heldKey) again.current.load();
        }, 6_000),
      );
  }, [coin, heldKey, qc]);
  useEffect(() => {
    again.current = { key: heldKey, load: loadOlder };
    return () => {
      again.current = { key: "", load: () => {} };
    };
  }, [heldKey, loadOlder]);
  // Older candles exist and what's here wouldn't fill a wide chart twice: read now, before anyone scrolls back to them.
  const few = !!held?.more && !held.partial && held.candles.length > 0 && held.candles.length < 400;
  useEffect(() => {
    if (!few) return;
    const t = setTimeout(loadOlder, 0);
    return () => clearTimeout(t);
  }, [few, held?.candles.length, loadOlder]);
  /** The history starts at the market's first candle: only then does the launch phase join it, with nothing missing between. */
  // The site keeps six months: a history that starts at that wall isn't the market's start.
  const [wall] = useState(() => Date.now() / 1000 - 170 * 86_400);
  const fromStart = !!held && !held.more && !held.partial && (held.candles.length === 0 || held.candles[0].time > wall);

  const swapData = useMemo(() => {
    if (!marketTrades && !launchTrades) return undefined;
    // The live trades, checked against the coin's own record at the same moment (its launch trades and the market's
    // minute candles): one far off it isn't drawn.
    const refs = [
      ...(launchTrades ?? []),
      ...(launchCurve ?? []).map(([time, , , , close]) => ({ time: (time + 30) * 1000, price: close })),
      ...[...(bridge.data ?? []), ...(candles.data ?? [])].map((c) => ({ time: (c.time + 30) * 1000, price: c.close })),
    ];
    const market = anchoredTrades(marketTrades ?? [], refs);
    // The market's trades, then the launch phase's before them (each trade once), newest first; no unpriced ones.
    const all = joinLaunch(market, launchTrades).filter((t) => t.price > 0);
    const list: PoolTrade[] = all.map((t) => ({
      side: t.side,
      usdc: BigInt(Math.round(t.usd * 1e6)),
      tokens: BigInt(0),
      price: t.price,
      to: t.trader as Address,
      viaIntent: false,
      // Not a Base pool: "uniswap-v2" only means an ordinary pool swap to the chart.
      venue: "uniswap-v2",
      txHash: t.tx as Hex,
      blockNumber: BigInt(0),
      logIndex: 0,
      time: Math.floor(t.time / 1000),
    }));
    return { trades: list, truncated: false };
  }, [marketTrades, launchTrades, launchCurve, bridge.data, candles.data]);

  /** The settled past: the launch phase and the market's candles, cleaned once per read rather than on every trade. */
  const past = useMemo(() => {
    if (fine || !candles.data?.length) return null;
    const first = candles.data[0].time;
    const lead = fromStart ? [...curveCandles(launchCurve, first, interval), ...launchCandles(launchTrades, first, interval)] : [];
    // A pool-opening minute can carry an absurd wick: pulled in so it never flattens the chart.
    return saneCandles([...lead, ...candles.data].sort((a, b) => a.time - b.time));
  }, [fine, candles.data, interval, launchTrades, launchCurve, fromStart]);

  const base = useMemo(() => {
    // Under a minute, or a market with no stored candles (some markets aren't charted anywhere): from the trades.
    if (fine || (candles.data && candles.data.length === 0)) {
      // No trade loaded (nobody has traded since the page opened): the market's minutes are the chart. Only while
      // nothing is known yet is it still loading.
      const waitingForIt = launch.data?.loading || (fine && (!bridge.data || (minutes.data?.partial && !bridge.data.length)));
      if (!swapData && !bridge.data?.length && !launchCurve && waitingForIt) return undefined;
      // Launch trades wait until the minutes between them and now are read: never the launch, then a jump to today.
      const market = marketTrades ?? [];
      const oldest = market.length ? Math.floor(market[market.length - 1].time / 1000) : -Infinity;
      const lead = fine && !fromStart ? (bridge.data?.length ? bridge.data[0].time : oldest) : -Infinity;
      const fills = (swapData?.trades ?? []).filter((t) => t.time >= lead).reverse().map((t) => ({ time: t.time, price: t.price, usdc: t.usdc }));
      // The gap: minutes after the launch phase's last trade that the market traded in and no trade loaded here covers.
      const firstMarket = market.length ? Math.floor(market[market.length - 1].time / 1000) : Infinity;
      const curveEnd = launchCurve ? launchCurve[launchCurve.length - 1][0] + 59 : -Infinity;
      const launchEnd = Math.max(curveEnd, launchTrades?.length ? Math.max(...launchTrades.map((t) => Math.floor(t.time / 1000))) : -Infinity);
      // Wherever it is: trades the feed heard in an earlier visit leave holes between them too (lib/launchHistory.ts).
      const gap = fine && bridge.data ? missingMinutes(bridge.data, fills.map((t) => t.time), launchEnd) : [];
      // The curve's minutes, before the market's first candle or trade.
      const drawnMarket = candlesAround(fills, gap, interval);
      const firstShown = Math.min(firstMarket, ...(drawnMarket.length ? [drawnMarket[0].time] : []));
      const curve = fromStart || !fine ? curveCandles(launchCurve, firstShown, interval) : [];
      return saneCandles(gap.length || curve.length ? joinedUp([...curve, ...drawnMarket]) : drawnMarket);
    }
    if (!past) return undefined;
    // Trades that landed after the market data site last counted its candles move the newest one, and open the next ones.
    const out = [...past];
    const counted = out[out.length - 1];
    const news = afterLaunch(swapData?.trades ?? [], launch.data).filter((t) => t.time >= counted.time).reverse();
    if (news.length) out[out.length - 1] = { ...counted };
    let since = 0;
    for (const t of news) {
      const last = out[out.length - 1];
      if (t.time < last.time) continue;
      const usd = Number(t.usdc) / 1e6;
      const b = Math.floor(t.time / interval) * interval;
      // Never a bar before the newest one: the chart throws on bars out of order (a history answered in another size).
      if (b <= last.time) {
        last.close = t.price;
        last.high = Math.max(last.high, t.price);
        last.low = Math.min(last.low, t.price);
        // The candle as read already counts some of these trades: the larger of the two, never both added up.
        if (last.time === counted.time) last.volume = Math.max(counted.volume, (since += usd));
        else {
          last.volume += usd;
          last.trades += 1;
        }
      } else out.push({ time: b, open: last.close, high: Math.max(last.close, t.price), low: Math.min(last.close, t.price), close: t.price, volume: usd, trades: 1 });
    }
    return out;
  }, [fine, swapData, candles.data, past, interval, launchTrades, launchCurve, marketTrades, bridge.data, fromStart, launch.data, minutes.data?.partial]);

  // Only trades draw candles: a quoted price (Jupiter, DexScreener) trails the coin's own trades and isn't a trade.
  const busy = trades.isError || (!fine && candles.isError);
  const drawn = base;

  const me = coin ? `${coin.network}:${coin.token}` : "";
  const sorted = arrival?.key === me ? [...arrival.lags].sort((a, b) => a - b) : [];
  return {
    /** The feed's state for the chart's Live sign, with the median time from a trade's block to this page; null when unknown. */
    feed: feed?.key === me ? { ...feed.status, pageLagMs: sorted.length >= 3 ? sorted[sorted.length >> 1] : null } : null,
    candles: drawn,
    swapData,
    isPending: coin !== null && drawn === undefined && !pool.isError && !busy,
    isError: pool.isError || trades.isError || (!fine && candles.isError),
    noMarket: pool.data === null,
    /** When the coin left its launch curve (unix s), for a "Graduated" line; null when unknown or still on it. */
    graduatedAt: (launch.data && !launch.data.loading && launch.data.complete ? (launch.data.graduatedAt ?? null) : null) ?? jupGraduated.data ?? null,
    /** Reads the candles before the oldest on the chart (the trader scrolled back to it). */
    loadOlder,
    /** Older candles are on their way, or the history was refused and is being asked for again. */
    historyLoading: coin !== null && (waiting === heldKey || (held?.partial === true && held.candles.length < 20)),
    /** The launch phase is still being read (the chart says so). */
    launchLoading: launch.data?.loading === true,
  };
}
