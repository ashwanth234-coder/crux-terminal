"use client";

import { useState } from "react";
import { usePrivy } from "@privy-io/react-auth";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { buttonClass } from "@/components/ui/Button";
import { ExportWallets } from "@/components/account/ExportWallets";
import { useCruxAccount } from "@/hooks/useCruxAccount";
import { useCoinOrders } from "@/hooks/useCoinOrders";
import { useServerCopies } from "@/hooks/useServerCopies";
import { useServerScans } from "@/hooks/useServerScans";
import { relay, useOneBalance } from "@/hooks/useSolanaTrading";

type Binding = { wallet: string | null; pending: { wallet: string; eta: number } | null };
type Plan = { id: string; status: string };
const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;
const dollars = (usd6: bigint) => (Number(usd6) / 1e6).toFixed(2);
/** Relay won't carry less than this from one chain (crux-solver withdrawwallet.ts minLegUsd6; WithdrawBalance's MIN_LEG). */
const MIN_LEG = BigInt(500_000);

/**
 * The one Crux account's emergency exit (founder 2026-12-08), all in one place: stop everything that trades on its own
 * (take-profit/stop-loss orders, Desk plans, copies, scans), cancel a withdrawal-wallet change, send all the cash to the
 * locked wallet, and, as a last resort, export the wallet keys. Each big step asks once before it runs.
 */
export function EmergencyExit() {
  const crux = useCruxAccount();
  const one = useOneBalance();
  const { getAccessToken } = usePrivy();
  const qc = useQueryClient();
  const orders = useCoinOrders();
  const copies = useServerCopies();
  const scans = useServerScans();
  const [busy, setBusy] = useState<null | "stop" | "send" | "cancel">(null);
  const [confirm, setConfirm] = useState<null | "stop" | "send">(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const ask = async <T,>(path: string, body: Record<string, unknown> = {}) => {
    const token = await getAccessToken();
    if (!token) throw new Error("Log in first.");
    return relay<T & { ok: true }>(path, { token, ...body });
  };
  const binding = useQuery({
    queryKey: ["crux-withdraw-wallet"],
    enabled: crux.loggedIn,
    queryFn: () => ask<Binding>("/v1/withdraw/wallet"),
  });
  const plans = useQuery({
    queryKey: ["emergency-plans", crux.owner],
    enabled: crux.loggedIn,
    refetchInterval: 15_000,
    retry: false,
    queryFn: async () => (await ask<{ groups: Plan[] }>("/v1/order-groups/list")).groups,
  });
  if (!crux.loggedIn) return null;

  const openOrders = (orders.orders ?? []).filter((o) => o.status === "open" || o.status === "waiting");
  const liveCopies = (copies.copies ?? []).filter((c) => c.status === "watching");
  const liveScans = (scans.scans ?? []).filter((s) => s.status === "watching" || s.status === "buying");
  const livePlans = (plans.data ?? []).filter((p) => p.status === "active" || p.status === "exit_failed");
  const running = openOrders.length + liveCopies.length + liveScans.length + livePlans.length;
  const parts = [
    openOrders.length ? `${openOrders.length} take-profit/stop-loss order${openOrders.length > 1 ? "s" : ""}` : null,
    livePlans.length ? `${livePlans.length} Desk plan${livePlans.length > 1 ? "s" : ""}` : null,
    liveCopies.length ? `${liveCopies.length} wallet cop${liveCopies.length > 1 ? "ies" : "y"}` : null,
    liveScans.length ? `${liveScans.length} coin scan${liveScans.length > 1 ? "s" : ""}` : null,
  ].filter(Boolean);

  const bound = binding.data?.wallet ?? null;
  const pending = binding.data?.pending ?? null;
  // Everything that can leave to Base: Base's own cash, plus each other chain's that Relay will carry.
  const movable = (Object.entries(one.perChain) as [string, bigint | null | undefined][]).reduce(
    (s, [c, v]) => s + (v && (c === "base" || v >= MIN_LEG) ? v : BigInt(0)),
    BigInt(0),
  );

  const run = async (kind: "stop" | "send" | "cancel", f: () => Promise<string>) => {
    setBusy(kind);
    setConfirm(null);
    setMsg(null);
    try {
      setMsg({ ok: true, text: await f() });
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message.split("\n")[0] });
    } finally {
      setBusy(null);
      await qc.invalidateQueries({ predicate: (q) => typeof q.queryKey[0] === "string" && /coin-orders|server-copies|server-scans|emergency-plans|coach-plans|crux-withdraw-wallet|holdings/.test(q.queryKey[0] as string) });
    }
  };

  const stopAll = () =>
    run("stop", async () => {
      const failed: string[] = [];
      if (openOrders.length) await orders.cancel(openOrders.map((o) => o.id)).catch(() => failed.push("orders"));
      for (const p of livePlans) await ask("/v1/order-groups/cancel", { id: p.id }).catch(() => failed.push("a Desk plan"));
      for (const c of liveCopies) await copies.stop(c.id).catch(() => failed.push("a copy"));
      for (const s of liveScans) await scans.stop(s.id).catch(() => failed.push("a scan"));
      if (failed.length) throw new Error(`Stopped the rest, but not ${[...new Set(failed)].join(", ")}. Press it again in a moment.`);
      return "Stopped. Nothing trades on its own now. Coins you hold stay yours.";
    });

  const sendAll = () =>
    run("send", async () => {
      const r = await ask<{ arrives: string }>("/v1/withdraw/send", { to: "base", amount: movable.toString() });
      return `Sent. About $${dollars(BigInt(r.arrives))} USDC arrives at ${short(bound!)} on Base within a minute.`;
    });

  return (
    <details className="group rounded-2xl border border-down/40 bg-panel px-5 py-4 sm:px-6" open={Boolean(pending)}>
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 [&::-webkit-details-marker]:hidden">
        <span className="min-w-0">
          <span className="block text-[14px] text-down">Emergency</span>
          <span className="mt-0.5 block text-[12px] text-dim">Stop everything and take your money out</span>
        </span>
        <svg viewBox="0 0 16 16" aria-hidden="true" className="h-4 w-4 shrink-0 text-dim transition-transform group-open:rotate-180">
          <path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </summary>

      <div className="mt-4 space-y-5 text-[12.5px]">
        {pending && (
          <div className="rounded-lg border border-down/60 bg-down/[0.05] px-3 py-2.5">
            <p className="text-chrome">
              Someone asked to change your withdrawal wallet to <span className="font-mono">{short(pending.wallet)}</span>.
            </p>
            <p className="mt-1 text-muted">Didn&apos;t ask for this? Cancel it now. Your money keeps going only to {bound ? short(bound) : "your wallet"}.</p>
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => run("cancel", async () => (await ask("/v1/withdraw/cancel"), "Change cancelled."))}
              className={buttonClass("outline", "sm", "mt-2 border-down/60 text-down hover:border-down")}
            >
              {busy === "cancel" ? "Cancelling…" : "Cancel the change"}
            </button>
          </div>
        )}

        <div>
          <p className="text-chrome">1. Stop all automatic trading</p>
          <p className="mt-1 text-dim">
            {running ? `Running now: ${parts.join(", ")}.` : "Nothing is trading on its own right now."} Coins you hold stay in your account.
          </p>
          {running > 0 &&
            (confirm === "stop" ? (
              <div className="mt-2 flex gap-2">
                <button type="button" disabled={busy !== null} onClick={stopAll} className={buttonClass("primary", "sm", "bg-down hover:bg-down")}>
                  {busy === "stop" ? "Stopping…" : "Yes, stop all"}
                </button>
                <button type="button" onClick={() => setConfirm(null)} className={buttonClass("ghost", "sm")}>
                  Keep running
                </button>
              </div>
            ) : (
              <button type="button" disabled={busy !== null} onClick={() => setConfirm("stop")} className={buttonClass("outline", "sm", "mt-2 border-down/60 text-down hover:border-down")}>
                Stop everything
              </button>
            ))}
        </div>

        <div>
          <p className="text-chrome">2. Withdraw all your cash</p>
          {!bound ? (
            <p className="mt-1 text-dim">Pick your withdrawal wallet in the Withdraw section first: it&apos;s the only place money can go.</p>
          ) : (
            <>
              <p className="mt-1 text-dim">
                All your cash, from every chain, to <span className="font-mono text-chrome">{short(bound)}</span> on Base. Money coming from other chains loses about 1%
                plus a few cents on the way. Coins you hold aren&apos;t cash: sell them first.
              </p>
              {movable < BigInt(1_000_000) ? (
                <p className="mt-2 text-dim">{one.total === null ? "Reading your balance…" : "Less than $1 to send."}</p>
              ) : confirm === "send" ? (
                <div className="mt-2 flex gap-2">
                  <button type="button" disabled={busy !== null} onClick={sendAll} className={buttonClass("primary", "sm", "bg-down hover:bg-down")}>
                    {busy === "send" ? "Sending…" : `Yes, send $${dollars(movable)}`}
                  </button>
                  <button type="button" onClick={() => setConfirm(null)} className={buttonClass("ghost", "sm")}>
                    Cancel
                  </button>
                </div>
              ) : (
                <button type="button" disabled={busy !== null} onClick={() => setConfirm("send")} className={buttonClass("outline", "sm", "mt-2 border-down/60 text-down hover:border-down")}>
                  Withdraw all ${dollars(movable)}
                </button>
              )}
            </>
          )}
        </div>

        {msg && (
          <p role="status" className={`rounded-lg border px-3 py-2 ${msg.ok ? "border-up/40 text-up" : "border-down/50 text-down"}`}>
            {msg.text}
          </p>
        )}

        <div>
          <p className="text-chrome">3. Last resort: hold your keys yourself</p>
          <p className="mt-1 text-dim">If Crux is ever down, export your wallet keys into MetaMask or Phantom and move everything yourself, coins included.</p>
          <div className="mt-2">
            <ExportWallets />
          </div>
        </div>
      </div>
    </details>
  );
}
