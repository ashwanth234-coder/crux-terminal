"use client";

import { useCallback } from "react";
import { usePrivy } from "@privy-io/react-auth";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { relay } from "@/hooks/useSolanaTrading";
import { useCruxAccount } from "@/hooks/useCruxAccount";
import { serverHealth } from "@/lib/serverHealth";
import { IS_TESTNET } from "@/lib/network";
import type { CopyRule } from "@/lib/commandChat";

/** Copy trading Crux's server runs (crux-solver copies.ts), as the list shows it. */
export type ServerCopy = {
  id: string;
  rule: { wallet: string; chains: string[]; usd: number; minutes: number; maxCopies: number; atOnce: number; followSells: boolean; takeProfit?: number; takeProfitSteps?: { multiple: number; pct: number }[]; stopLossPct?: number; minMcap?: number; maxMcap?: number; safety?: "relaxed" | "degen"; minWalletUsd?: number; minVolume?: number; onSell?: { coin: string }; firstBuys?: boolean };
  createdAt: number;
  endsAt: number;
  endedAt?: number;
  status: "watching" | "done" | "expired" | "stopped" | "failed";
  reads: number;
  lastRead?: number;
  copied: { chain: "solana" | "base" | "bnb" | "robinhood"; address: string; symbol: string; status: "buying" | "held" | "sold" | "failed"; at: number; tx?: string; price?: number; exits?: string[]; error?: string }[];
  /** What happened, newest last. */
  events: { at: number; text: string }[];
  error?: string;
};

/** Whether the server runs copy trading (/v1/health serverCopies): then the page hands a copy over and may close. */
export function useServerCopiesOn(): boolean {
  const q = useQuery({
    queryKey: ["server-copies-on"],
    enabled: !IS_TESTNET,
    staleTime: 60_000,
    queryFn: async () => ((await serverHealth()) as { serverCopies?: boolean }).serverCopies === true,
  });
  return q.data === true;
}

/** The login's server copies (refreshed every 10 s while asked for), and start / stop. */
export function useServerCopies(enabled = true) {
  const crux = useCruxAccount();
  const { getAccessToken } = usePrivy();
  const qc = useQueryClient();
  const token = useCallback(async () => {
    const t = await getAccessToken();
    if (!t) throw new Error("Log in first.");
    return t;
  }, [getAccessToken]);
  const list = useQuery({
    queryKey: ["server-copies", crux.owner],
    enabled: enabled && crux.loggedIn && !IS_TESTNET,
    refetchInterval: 10_000,
    queryFn: async () => (await relay<{ copies: ServerCopy[] }>("/v1/copies/list", { token: await token() })).copies,
  });
  const start = useCallback(
    async (rule: CopyRule): Promise<ServerCopy> => {
      const r = await relay<{ copy: ServerCopy }>("/v1/copies/start", {
        token: await token(),
        owner: crux.owner ?? undefined,
        rule: {
          wallet: rule.wallet,
          chains: rule.chains,
          usd: rule.usd,
          minutes: rule.minutes,
          maxCopies: rule.maxCopies,
          atOnce: rule.atOnce,
          followSells: rule.followSells,
          ...(rule.takeProfitSteps?.length ? { takeProfitSteps: rule.takeProfitSteps } : rule.takeProfit !== undefined ? { takeProfit: rule.takeProfit } : {}),
          ...(rule.stopLossPct !== undefined ? { stopLossPct: rule.stopLossPct } : {}),
          ...(rule.minMcap !== undefined ? { minMcap: rule.minMcap } : {}),
          ...(rule.maxMcap !== undefined ? { maxMcap: rule.maxMcap } : {}),
          ...(rule.degen ? { safety: "degen" } : rule.relaxed ? { safety: "relaxed" } : {}),
          ...(rule.minWalletUsd !== undefined ? { minWalletUsd: rule.minWalletUsd } : {}),
          ...(rule.minVolume !== undefined ? { minVolume: rule.minVolume } : {}),
          ...(rule.onSell ? { onSell: rule.onSell } : {}),
          ...(rule.firstBuys ? { firstBuys: true } : {}),
        },
      });
      await qc.invalidateQueries({ queryKey: ["server-copies"] });
      return r.copy;
    },
    [token, crux.owner, qc],
  );
  const stop = useCallback(
    async (id: string) => {
      await relay("/v1/copies/stop", { token: await token(), id });
      await qc.invalidateQueries({ queryKey: ["server-copies"] });
    },
    [token, qc],
  );
  return { copies: list.data ?? null, start, stop };
}
