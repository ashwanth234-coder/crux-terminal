"use client";

import { useQuery } from "@tanstack/react-query";
import { useAfterChart } from "@/hooks/useAfterChart";
import { relay } from "@/hooks/useSolanaTrading";
import { tradingSince } from "@/lib/coinAge";
import type { LaunchHistory } from "@/lib/launchHistory";
import type { ChartNetwork } from "@/lib/solanaCoins";

/**
 * When a coin really started trading (ms), from its market's first candle (once the chart's history reaches it) and, for a
 * Solana coin, its launch history (shared with the chart's read). Falls back to the market's creation date.
 */
export function useTradingSince(network: ChartNetwork, token: string, pool: string | undefined, marketCreatedAt: number | undefined, earlierAt?: number): number | undefined {
  // From the history the chart itself had read (null until it reaches the start): never a read of its own, which took
  // one of the few a minute the charts have.
  const after = useAfterChart();
  const start = useQuery({
    queryKey: ["coin-first-candle", network, pool],
    enabled: !!pool && after,
    staleTime: 30 * 60_000,
    queryFn: async () => (await relay<{ first?: number | null }>("/v1/coin-candles", { chain: network, coin: token, pool, interval: 3_600, first: true })).first ?? null,
    refetchInterval: (q) => (q.state.data == null && q.state.dataUpdateCount < 6 ? 10_000 : false),
  });
  const launch = useQuery({
    queryKey: ["launch-history", network, token],
    enabled: network === "solana",
    staleTime: 10_000,
    queryFn: () => relay<LaunchHistory>("/v1/launch-history", { chain: network, coin: token }),
  });
  const launchTrades = launch.data && !launch.data.loading && !launch.data.none ? launch.data.trades : null;
  const launchFirst = launchTrades?.length ? Math.min(...launchTrades.map((t) => t.time)) : undefined;
  return tradingSince({ marketCreatedAt, firstAt: start.data ?? undefined, launchFirst, earlierAt });
}
