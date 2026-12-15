"use client";

import { useCallback, useRef, useState } from "react";
import { usePrivy } from "@privy-io/react-auth";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { relay, useOneBalance } from "@/hooks/useSolanaTrading";
import { IS_TESTNET } from "@/lib/network";
import { serverHealth } from "@/lib/serverHealth";
import { MIN_MOVE, movePlan } from "@/lib/movePlan";

export type CashChain = "base" | "bnb" | "solana" | "robinhood" | "elysium";
const NAMES: Record<CashChain, string> = { base: "Base", bnb: "BNB Chain", solana: "Solana", robinhood: "Robinhood Chain", elysium: "Elysium" };
/** Relay keeps up to ~0.7% plus a few cents on these sizes: a move carries this much extra so the buy fits. */
const headroom = (usd6: bigint) => (usd6 * BigInt(150)) / BigInt(10_000) + BigInt(100_000);
const dollars = (usd6: bigint) => (Number(usd6) / 1e6).toFixed(2);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * One balance, trading at each chain's own speed (Option A, Base mainnet): cash sits in the login's own wallets on
 * Base, BNB Chain and Solana, and moves between them through Relay (~1 s once the deposit lands, $0.02–0.08).
 *   - ensure(chain, usd6): before a buy, tops that chain's cash up from the chain holding the most, and waits for it.
 *   - premove(chain, usd6): the same, quietly, as soon as a coin page opens, so the buy itself is instant.
 * Off on Base Sepolia and until the relay says moves are on.
 */
export function useCashMove() {
  const one = useOneBalance();
  const { getAccessToken } = usePrivy();
  const queryClient = useQueryClient();
  const [moving, setMoving] = useState<{ to: CashChain; usd6: bigint } | null>(null);
  const lastPremove = useRef(new Map<CashChain, number>());
  const health = useQuery({
    queryKey: ["crux-relay-health-moves"],
    staleTime: 60_000,
    enabled: !IS_TESTNET,
    queryFn: async () => ((await serverHealth()) as { cashMoves?: boolean }).cashMoves === true,
  });
  const on = !IS_TESTNET && health.data === true;

  const ensure = useCallback(
    async (to: CashChain, usd6: bigint): Promise<"ready" | "moved"> => {
      const have = one.perChain[to] ?? BigInt(0);
      if (have >= usd6) return "ready";
      if (!on) throw new Error(`Add ${NAMES[to]} cash to buy this instantly.`);
      if (Object.values(one.perChain).some((v) => v === null)) throw new Error("Still reading your balance. Try again in a moment.");
      let amount = usd6 - have + headroom(usd6 - have);
      if (amount < MIN_MOVE) amount = MIN_MOVE;
      // From the chain holding the most (other than this one); when none holds enough alone, from several (founder
      // 2026-12-01: "what happened to the unified balance": $0.81 Solana + $0.66 Base couldn't pay a BNB buy).
      const others = (Object.keys(one.perChain) as CashChain[])
        .filter((c) => c !== to)
        .map((c) => ({ c, cash: one.perChain[c] ?? BigInt(0) }))
        .sort((a, b) => (a.cash > b.cash ? -1 : 1));
      const plan = movePlan(others, amount);
      if (!plan) {
        const wallets = Object.values(one.perChain).reduce<bigint>((x, v) => x + (v ?? BigInt(0)), BigInt(0));
        const acct = one.account ?? BigInt(0);
        throw new Error(
          `Not enough ready to trade: $${dollars(wallets)} across your chains${acct > BigInt(0) ? ` (the other $${dollars(acct)} is in your Crux account, which pays for Crux launches)` : ""}. Add money to buy this.`,
        );
      }
      const token = await getAccessToken();
      if (!token) throw new Error("Log in first.");
      setMoving({ to, usd6: amount });
      try {
        for (const step of plan) {
          const r = await relay<{ requestId: string }>("/v1/move", { token, from: step.c, to, amount: step.usd6.toString() });
          // Relay pays out about a second after the deposit lands; give it up to 40 s.
          for (let i = 0; i < 80; i++) {
            const s = await relay<{ status: string }>("/v1/move/status", { requestId: r.requestId });
            if (s.status === "done") break;
            if (s.status === "failed") throw new Error("Moving your cash didn't go through. It's refunded to where it was.");
            if (i === 79) throw new Error("Your cash is still on its way. Try the buy again in a few seconds.");
            await sleep(500);
          }
        }
        await queryClient.invalidateQueries({ predicate: (q) => typeof q.queryKey[0] === "string" && /^crux-(solana|bnb|base|robinhood|elysium)-holdings$/.test(q.queryKey[0] as string) });
        return "moved";
      } finally {
        setMoving(null);
      }
    },
    [one.perChain, one.account, on, getAccessToken, queryClient],
  );

  /** Moves the quick-buy size ahead of the click (once a minute per chain at most); quiet on failure. */
  const premove = useCallback(
    (to: CashChain, usd6: bigint) => {
      // Only once every chain's cash has been read (a balance still loading isn't an empty one).
      if (!on || usd6 <= BigInt(0) || Object.values(one.perChain).some((v) => v === null) || (one.perChain[to] ?? BigInt(0)) >= usd6) return;
      const last = lastPremove.current.get(to) ?? 0;
      if (Date.now() - last < 60_000) return;
      lastPremove.current.set(to, Date.now());
      void ensure(to, usd6).catch(() => {});
    },
    [on, one.perChain, ensure],
  );

  return { on, ensure, premove, moving, total: one.total, perChain: one.perChain, name: (c: CashChain) => NAMES[c] };
}
