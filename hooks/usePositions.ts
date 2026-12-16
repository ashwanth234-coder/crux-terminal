"use client";

import { usePrivy } from "@privy-io/react-auth";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { relay } from "@/hooks/useSolanaTrading";
import { useCruxAccount } from "@/hooks/useCruxAccount";
import { entryPrice, type Position, type PositionChain, type ServerClosed } from "@/lib/pnl";

import type { LossLimits } from "@/lib/lossLimit";
export { lossLimitBlock, type LossLimits } from "@/lib/lossLimit";

/**
 * What the login paid for the coins it holds (crux-solver positions.ts: every confirmed trade from the one balance), for
 * entry prices and profit / loss, and its daily loss limit. Refreshed every 15 s and right after a trade (refreshBalances).
 */
export function usePositions() {
  const crux = useCruxAccount();
  const { getAccessToken } = usePrivy();
  const qc = useQueryClient();
  const key = ["crux-positions", crux.owner];
  const q = useQuery({
    queryKey: key,
    enabled: crux.loggedIn,
    refetchInterval: 15_000,
    queryFn: async () => {
      const token = await getAccessToken();
      if (!token) return { positions: [] as Position[], closed: [] as ServerClosed[], limits: undefined };
      const r = await relay<{ positions: Position[]; closed?: ServerClosed[]; limits?: LossLimits }>("/v1/positions", { token });
      return { positions: r.positions, closed: r.closed ?? [], limits: r.limits };
    },
  });
  const list = q.data?.positions ?? [];
  return {
    positions: list,
    /** Every trade the server closed (bought, then all sold), newest first. */
    closed: q.data?.closed ?? [],
    loading: q.isLoading,
    /** The daily loss limit and today's net loss (undefined until read, or from a server without it). */
    limits: q.data?.limits,
    /** Sets the daily loss limit ($10-$990); throws the server's words when it's refused. */
    async setLossLimit(usd: number): Promise<LossLimits | undefined> {
      const token = await getAccessToken();
      if (!token) throw new Error("Log in first.");
      const r = await relay<{ positions: Position[]; closed?: ServerClosed[]; limits?: LossLimits }>("/v1/positions", { token, dailyLossLimitUsd: usd });
      qc.setQueryData(key, { positions: r.positions, closed: r.closed ?? [], limits: r.limits });
      return r.limits;
    },
    /** Sets the daily spend limit; a raise waits 24 hours. Throws the server's words when it's refused. */
    async setSpendLimit(usd: number): Promise<LossLimits | undefined> {
      const token = await getAccessToken();
      if (!token) throw new Error("Log in first.");
      const r = await relay<{ positions: Position[]; closed?: ServerClosed[]; limits?: LossLimits }>("/v1/positions", { token, dailySpendLimitUsd: usd });
      qc.setQueryData(key, { positions: r.positions, closed: r.closed ?? [], limits: r.limits });
      return r.limits;
    },
    /** A coin's average entry price in dollars per whole coin, or undefined when Crux has no record of buying it. */
    entryOf(chain: PositionChain, coin: string, decimals: number): number | undefined {
      const p = list.find((x) => x.chain === chain && (chain === "solana" ? x.coin === coin : x.coin.toLowerCase() === coin.toLowerCase()));
      return p ? entryPrice(p, decimals) : undefined;
    },
  };
}

