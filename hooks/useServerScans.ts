"use client";

import { useCallback } from "react";
import { usePrivy } from "@privy-io/react-auth";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { relay } from "@/hooks/useSolanaTrading";
import { useCruxAccount } from "@/hooks/useCruxAccount";
import { serverHealth } from "@/lib/serverHealth";
import { IS_TESTNET } from "@/lib/network";
import type { ScanRule } from "@/lib/commandChat";

/** A scan Crux's server runs (crux-solver scans.ts), as the list shows it. */
export type ServerScan = {
  id: string;
  rule: { chains: ("solana" | "base" | "bnb" | "robinhood" | "elysium")[]; minutes: number; usd: number; takeProfit?: number; stopLossPct?: number; dipPct?: number; nearGradPct?: number; minMcap?: number; maxMcap?: number; minHolders?: number; maxDevPct?: number; minUpPct?: number; upWindow?: "5m" | "1h" | "24h" };
  createdAt: number;
  endsAt: number;
  endedAt?: number;
  status: "watching" | "buying" | "bought" | "expired" | "stopped" | "failed";
  looked: number;
  lastChecked?: number;
  /** The latest look: coins read, and why the ones passed over were skipped (most common first). */
  lastLook?: { coins: number; skipped: { reason: string; count: number }[] };
  coin?: { chain: "solana" | "base" | "bnb"; address: string; symbol: string };
  tx?: string;
  bought?: { usd: number; units: string; price: number };
  exits?: string[];
  error?: string;
};

/** Whether the server runs scans (/v1/health serverScans): then the page hands a scan over and may close. */
export function useServerScansOn(): boolean {
  const q = useQuery({
    queryKey: ["server-scans-on"],
    enabled: !IS_TESTNET,
    staleTime: 60_000,
    queryFn: async () => ((await serverHealth()) as { serverScans?: boolean }).serverScans === true,
  });
  return q.data === true;
}

/** The login's server scans (refreshed every 10 s while asked for), and start / stop. */
export function useServerScans(enabled = true) {
  const crux = useCruxAccount();
  const { getAccessToken } = usePrivy();
  const qc = useQueryClient();
  const token = useCallback(async () => {
    const t = await getAccessToken();
    if (!t) throw new Error("Log in first.");
    return t;
  }, [getAccessToken]);
  const list = useQuery({
    queryKey: ["server-scans", crux.owner],
    enabled: enabled && crux.loggedIn && !IS_TESTNET,
    refetchInterval: 10_000,
    queryFn: async () => (await relay<{ scans: ServerScan[] }>("/v1/scans/list", { token: await token() })).scans,
  });
  const start = useCallback(
    async (rule: ScanRule): Promise<ServerScan> => {
      const r = await relay<{ scan: ServerScan }>("/v1/scans/start", {
        token: await token(),
        owner: crux.owner ?? undefined,
        rule: {
          chains: rule.chains,
          minutes: rule.minutes,
          minVolume: rule.minVolume,
          maxAgeHours: rule.maxAgeHours,
          minAgeHours: rule.minAgeHours,
          usd: rule.usd,
          ...(rule.takeProfit !== undefined ? { takeProfit: rule.takeProfit } : {}),
          ...(rule.stopLossPct !== undefined ? { stopLossPct: rule.stopLossPct } : {}),
          ...(rule.relaxed ? { safety: "relaxed" } : {}),
          ...(rule.dipPct ? { dipPct: rule.dipPct } : {}),
          ...(rule.nearGradPct !== undefined ? { nearGradPct: rule.nearGradPct } : {}),
          ...(rule.minMcap !== undefined ? { minMcap: rule.minMcap } : {}),
          ...(rule.maxMcap !== undefined ? { maxMcap: rule.maxMcap } : {}),
          ...(rule.minHolders !== undefined ? { minHolders: rule.minHolders } : {}),
          ...(rule.maxDevPct !== undefined ? { maxDevPct: rule.maxDevPct } : {}),
          ...(rule.minUpPct !== undefined ? { minUpPct: rule.minUpPct, upWindow: rule.upWindow } : {}),
        },
      });
      await qc.invalidateQueries({ queryKey: ["server-scans"] });
      return r.scan;
    },
    [token, crux.owner, qc],
  );
  const stop = useCallback(
    async (id: string) => {
      await relay("/v1/scans/stop", { token: await token(), id });
      await qc.invalidateQueries({ queryKey: ["server-scans"] });
    },
    [token, qc],
  );
  return { scans: list.data ?? null, start, stop };
}
