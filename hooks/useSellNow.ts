"use client";

import { usePrivy } from "@privy-io/react-auth";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { walletChainInfo, type WalletChain } from "@/hooks/useBnbTrading";
import { useCruxAccount } from "@/hooks/useCruxAccount";
import { relay } from "@/hooks/useSolanaTrading";
import { carriedSell, solanaSellUsd, type SellNow } from "@/lib/sellNow";

const USDC_SOLANA = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";

async function solanaSell(mint: string, units: bigint, feeBps: number): Promise<SellNow> {
  const q = new URLSearchParams({ inputMint: mint, outputMint: USDC_SOLANA, amount: units.toString() });
  const r = await fetch(`https://lite-api.jup.ag/swap/v1/quote?${q}`);
  const out = r.ok ? ((await r.json()) as { outAmount?: string }).outAmount : undefined;
  if (!out) throw new Error("No price for this sale right now");
  return { usd: solanaSellUsd(Number(out), feeBps), partial: false };
}

/**
 * "If you sold right now": what the whole bag would pay, from the route a sale would take, not from the chart's price.
 * Read again every few seconds while the page is in front, and moved with the coin's live `price` in between. Nothing is
 * signed or sent. A failed read keeps the last number half a minute at most, then leaves none (never an old one shown as
 * current).
 */
export function useSellNow(o: { chain: "solana" | "bsc" | "base" | "robinhood" | "elysium"; coin: string; units: bigint; feeBps: number; price?: number }) {
  const crux = useCruxAccount();
  const { getAccessToken } = usePrivy();
  const live = useRef(o.price);
  useEffect(() => {
    live.current = o.price;
  }, [o.price]);
  const q = useQuery({
    queryKey: ["sell-now", o.chain, o.coin, o.units.toString()],
    enabled: crux.loggedIn && o.units > BigInt(0),
    refetchInterval: o.chain === "solana" ? 6_000 : 10_000,
    staleTime: 3_000,
    retry: 1,
    queryFn: async (): Promise<SellNow & { at?: number }> => {
      if (o.chain === "solana") return { ...(await solanaSell(o.coin, o.units, o.feeBps)), at: live.current };
      const token = await getAccessToken();
      if (!token) throw new Error("Log in first.");
      const chain: WalletChain = o.chain === "bsc" ? "bnb" : o.chain;
      const r = await relay<{ amountIn: string; getUsd6: string }>(`${walletChainInfo(chain).path}/quote`, { token, coin: o.coin, amount: o.units.toString() });
      return { usd: Number(r.getUsd6) / 1e6, partial: BigInt(r.amountIn) < o.units, at: live.current };
    },
  });
  // (The bag's size is in the key, so a part sale never shows the old bag's number.)
  const failed = q.isError && q.errorUpdatedAt - q.dataUpdatedAt > 30_000;
  return { sell: failed || !q.data ? null : carriedSell(q.data, o.price), failed };
}
