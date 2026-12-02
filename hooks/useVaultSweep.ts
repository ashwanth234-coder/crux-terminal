"use client";

import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useCruxAccount } from "@/hooks/useCruxAccount";
import { withdrawFromAccount } from "@/lib/account";
import { IS_TESTNET, NETWORK } from "@/lib/network";
import { sweepsToTrading } from "@/lib/vaultSweep";

/** Below this the move isn't worth a transaction (6 decimals: $0.05). */
const MIN_SWEEP = BigInt(50_000);
/** After a failed move, wait this long before trying again (per account, across pages). */
const RETRY_MS = 5 * 60_000;
const triedAt = (account: string) => `crux.vaultSweep.${account.toLowerCase()}`;

export type VaultSweep =
  | { kind: "idle" }
  | { kind: "moving"; usdc: bigint }
  | { kind: "moved"; usdc: bigint }
  | { kind: "error"; message: string };

export { sweepsToTrading };

/**
 * Turns Savings Vault money into cash the login trades with (founder 2026-12-02: "convert it to active trading wallet
 * from which he can trade"). When the vault's bound withdrawal wallet is the login's own wallet (the one that trades on
 * Base), its USDC is withdrawn there by itself: signed silently with the login key, Crux paying the gas. It then counts
 * in the one balance like any other cash. A vault bound to an outside wallet can't do this (its money can only go
 * there), so it's left alone and the account page says how to move it. Mounted in the header, so it runs on every page.
 */
export function useVaultSweep(): VaultSweep & { toTrading: boolean } {
  const a = useCruxAccount();
  const qc = useQueryClient();
  const [state, setState] = useState<VaultSweep>({ kind: "idle" });
  const busy = useRef(false);
  const toTrading = sweepsToTrading(a.owner, a.withdrawalAddress);

  useEffect(() => {
    if (IS_TESTNET || busy.current || !a.loggedIn || !a.account || !a.owner || !a.sign || !toTrading) return;
    if (a.pendingWithdrawalAddress) return;
    const usdc = a.usdc;
    if (usdc === null || usdc < MIN_SWEEP) return;
    try {
      const last = Number(sessionStorage.getItem(triedAt(a.account)) ?? 0);
      if (Date.now() - last < RETRY_MS) return;
      sessionStorage.setItem(triedAt(a.account), String(Date.now()));
    } catch {
      // Storage off: still try (at most once while this page is open, by `busy`).
    }
    busy.current = true;
    setState({ kind: "moving", usdc });
    const { sign, owner, account } = a;
    void withdrawFromAccount(sign, owner, account, NETWORK.usdc, usdc)
      .then(() => {
        setState({ kind: "moved", usdc });
        try {
          sessionStorage.removeItem(triedAt(account));
        } catch {}
        a.refresh();
        void qc.invalidateQueries({ queryKey: ["crux-base-holdings"] });
      })
      .catch((e: Error) => setState({ kind: "error", message: e.message?.split("\n")[0] ?? "The move didn't go through." }))
      .finally(() => {
        busy.current = false;
      });
  }, [a, toTrading, qc]);

  return { ...state, toTrading };
}
