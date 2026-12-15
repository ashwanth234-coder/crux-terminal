"use client";

import { useCallback } from "react";
import { usePrivy } from "@privy-io/react-auth";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { relay } from "@/hooks/useSolanaTrading";
import { useCruxAccount } from "@/hooks/useCruxAccount";

export type CoinOrderKind = "dip" | "rise" | "takeProfit" | "stopLoss" | "trailing" | "timed";
export type CoinOrderView = {
  id: string;
  chain: "solana" | "bsc" | "base" | "robinhood" | "elysium";
  coin: string;
  symbol: string;
  kind: CoinOrderKind;
  amount: string;
  trigger?: number;
  trailPct?: number;
  peak?: number;
  group?: string;
  /** Timed sell: when it sells. */
  fireAt?: number;
  /** Waiting on a dip buy (set from its fill). */
  after?: string;
  createdAt: number;
  status: "waiting" | "open" | "firing" | "filled" | "failed" | "cancelled" | "expired";
  firedAt?: number;
  firedPrice?: number;
  tx?: string;
  error?: string;
};

export type PlaceCoinOrder = {
  chain: "solana" | "bsc" | "base" | "robinhood" | "elysium";
  coin: string;
  symbol: string;
  kind: CoinOrderKind;
  /** Buy: cash in the chain's units; sell: coins in base units, or "all" (none for an exit waiting on a dip buy). */
  amount?: string;
  trigger?: number;
  trailPct?: number;
  /** None: Solana orders use auto slippage (set at fill time), Base / BNB Chain 10%. */
  slippageBps?: number;
  group?: string;
  /** Timed sell: how long from now (or from the dip buy it waits on). */
  afterSeconds?: number;
  /** An exit waiting on this dip buy, set from its fill: the multiple / drop over or under the dip price, and its share of what the dip bought. */
  after?: string;
  multiple?: number;
  dropPct?: number;
  pct?: number;
};

/**
 * Limit orders on Solana and BNB Chain coins (crux-solver coinorders.ts): Crux watches the price and trades from the
 * login's wallet when one triggers, with the page closed. The login's orders, refreshed every 5 s, plus place / cancel.
 */
export function useCoinOrders() {
  const crux = useCruxAccount();
  const { getAccessToken } = usePrivy();
  const qc = useQueryClient();
  const token = useCallback(async () => {
    const t = await getAccessToken();
    if (!t) throw new Error("Log in first.");
    return t;
  }, [getAccessToken]);

  const list = useQuery({
    queryKey: ["coin-orders", crux.owner],
    enabled: crux.loggedIn,
    refetchInterval: 5_000,
    queryFn: async () => (await relay<{ orders: CoinOrderView[] }>("/v1/coin-orders/list", { token: await token() })).orders,
  });

  const place = useCallback(
    async (orders: PlaceCoinOrder[]): Promise<string[]> => {
      const t = await token();
      const ids: string[] = [];
      for (const o of orders) ids.push((await relay<{ order: { id: string } }>("/v1/coin-orders/place", { token: t, owner: crux.owner ?? undefined, ...o })).order.id);
      await qc.invalidateQueries({ queryKey: ["coin-orders"] });
      return ids;
    },
    [token, crux.owner, qc],
  );

  const cancel = useCallback(
    async (ids: string[]) => {
      await relay("/v1/coin-orders/cancel", { token: await token(), ids });
      await qc.invalidateQueries({ queryKey: ["coin-orders"] });
    },
    [token, qc],
  );

  return { orders: list.data ?? null, place, cancel };
}
