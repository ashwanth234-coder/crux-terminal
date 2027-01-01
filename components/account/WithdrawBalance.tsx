"use client";

import { useState } from "react";
import { getAddress, isAddress, type Address } from "viem";
import { usePrivy } from "@privy-io/react-auth";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { buttonClass } from "@/components/ui/Button";
import { useCruxAccount } from "@/hooks/useCruxAccount";
import { relay, useOneBalance } from "@/hooks/useSolanaTrading";
import { describeOther } from "@/lib/otherMoney";
import { serverHealth } from "@/lib/serverHealth";
import { AddMoneyButton } from "@/components/account/AddMoney";

type PayChain = "base" | "bnb" | "robinhood" | "elysium";
type Binding = { wallet: Address | null; pending: { wallet: Address; eta: number } | null };
const ARRIVE: Record<PayChain, { label: string; coin: string }> = {
  base: { label: "Base", coin: "USDC" },
  bnb: { label: "BNB Chain", coin: "USDT" },
  robinhood: { label: "Robinhood Chain", coin: "USDG" },
  elysium: { label: "Elysium", coin: "USDC" },
};
const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;
const dollars = (usd6: bigint) => (Number(usd6) / 1e6).toFixed(2);
/** Relay won't carry less than this from one chain (crux-solver withdrawwallet.ts minLegUsd6). */
const MIN_LEG = BigInt(500_000);

/**
 * Withdraw from the one balance (founder 2026-12-02): the cash on every chain, sent to ONE place, the login's bound
 * withdrawal wallet, arriving on the chain picked. The first wallet is bound at once; changing it waits 48 hours (an
 * alert says so, and it can be cancelled), the Savings Vault's rule, so a stolen login can't send the money away.
 */
/**
 * `asAccount` (mainnet account page, founder 2026-12-08: "one Crux account"): the same card heads the page as the Crux
 * account itself, its whole balance and Add money above the withdrawal, so money visibly comes in one way and leaves to
 * one locked wallet. No separate vault card next to it.
 */
export function WithdrawBalance({ asAccount = false }: { asAccount?: boolean } = {}) {
  const crux = useCruxAccount();
  const one = useOneBalance();
  const { getAccessToken } = usePrivy();
  const queryClient = useQueryClient();
  const health = useQuery({
    queryKey: ["crux-relay-health-withdrawals"],
    staleTime: 60_000,
    queryFn: async () => ((await serverHealth()) as { withdrawals?: boolean }).withdrawals === true,
  });
  const ask = async <T,>(path: string, body: Record<string, unknown> = {}) => {
    const token = await getAccessToken();
    if (!token) throw new Error("Log in first.");
    return relay<T & { ok: true }>(path, { token, ...body });
  };
  const binding = useQuery({
    queryKey: ["crux-withdraw-wallet"],
    enabled: health.data === true && crux.loggedIn,
    queryFn: () => ask<Binding>("/v1/withdraw/wallet"),
  });
  const [to, setTo] = useState<PayChain>("base");
  const [amount, setAmount] = useState("");
  const [typed, setTyped] = useState("");
  const [changing, setChanging] = useState(false);
  const [busy, setBusy] = useState<null | "bind" | "cancel" | "send">(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // The account page shows the balance at once; only the withdrawal part waits for the server.
  if (!crux.loggedIn || (health.data !== true && !asAccount)) return null;
  const bound = binding.data?.wallet ?? null;
  const pending = binding.data?.pending ?? null;
  const chains: PayChain[] = ["base", "bnb", ...(one.perChain.robinhood !== undefined ? (["robinhood"] as const) : []), ...(one.perChain.elysium !== undefined ? (["elysium"] as const) : [])];
  // What can leave: each chain's cash that Relay will carry (the arrival chain's own cash always can).
  const per = Object.entries(one.perChain) as [string, bigint | null | undefined][];
  const movable = per.reduce((s, [c, v]) => s + (v && (c === to || v >= MIN_LEG) ? v : BigInt(0)), BigInt(0));
  const units = /^\d*\.?\d{0,6}$/.test(amount) && Number(amount) > 0 ? BigInt(Math.round(Number(amount) * 1e6)) : null;
  const here = one.perChain[to] ?? BigInt(0);
  const crossing = units !== null && units > here ? units - here : BigInt(0);
  const suggested = crux.withdrawalAddress ?? null;
  const target = (typed || suggested || "").trim();
  const targetOk = isAddress(target, { strict: false });

  const run = async (kind: "bind" | "cancel" | "send", f: () => Promise<string>) => {
    setBusy(kind);
    setError(null);
    setNotice(null);
    try {
      setNotice(await f());
      await binding.refetch();
      await queryClient.invalidateQueries({ predicate: (q) => typeof q.queryKey[0] === "string" && /^crux-(solana|bnb|base|robinhood|elysium)-holdings$/.test(q.queryKey[0] as string) });
    } catch (e) {
      setError((e as Error).message.split("\n")[0]);
    } finally {
      setBusy(null);
    }
  };
  const bind = () =>
    run("bind", async () => {
      const r = await ask<Binding>("/v1/withdraw/bind", { wallet: getAddress(target), ...(crux.owner ? { owner: crux.owner } : {}) });
      setTyped("");
      setChanging(false);
      if (!r.wallet && r.pending) return `Saved: ${short(r.pending.wallet)} can receive withdrawals in 24 hours. Your balance already holds money, so a new wallet waits, in case someone else ever gets into your login.`;
      return r.pending ? `Change requested: ${short(r.pending.wallet)} takes over in 48 hours. Until then withdrawals still go to ${short(r.wallet!)}.` : `Bound: withdrawals go only to ${short(r.wallet!)}.`;
    });

  return (
    <section className="rounded-2xl bg-panel p-5 sm:p-6">
      {asAccount && (
        <div className="mb-5 border-b border-line pb-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-[17px] font-medium text-chrome">Your balance</h2>
              <p className="mt-1 max-w-[440px] text-[13px] leading-relaxed text-muted">
                One balance for Base, Solana, BNB Chain, Robinhood Chain and Elysium. Money comes in with Add money and leaves only to your locked wallet.
              </p>
            </div>
            <span className="font-mono text-[24px] text-chrome">{one.total !== null ? `$${dollars(one.total)}` : "…"}</span>
          </div>
          <AddMoneyButton className="mt-4" />
        </div>
      )}
      <div className="flex items-center justify-between gap-3">
        <h2 className={asAccount ? "text-[14px] font-medium text-chrome" : "text-[15px] font-medium text-chrome"}>Withdraw</h2>
        <span className="font-mono text-[15px] text-chrome">{one.total !== null ? `$${dollars(movable)}` : "…"}</span>
      </div>
      <p className="mt-1 text-[12px] text-dim">From your whole balance, every chain together, to your own wallet.</p>
      {one.other.length > 0 && (
        <p className="mt-2 rounded-xl bg-panel-2 px-3 py-2 text-[12px] leading-relaxed text-muted">
          You also sent {describeOther(one.other)}. It&apos;s safe in your Crux wallet, but Crux trades with cash (USDC), so it isn&apos;t in your balance yet. Next time, send USDC.
        </p>
      )}

      {(health.data !== true && !health.isPending) || (binding.isError && !binding.data) ? (
        <p className="mt-4 text-[13px] text-muted">Withdrawals can&apos;t be reached right now. Your money stays where it is. Try again in a minute.</p>
      ) : health.isPending || binding.isPending ? (
        <p className="mt-4 text-[13px] text-dim">Reading your withdrawal wallet…</p>
      ) : !bound && pending && !changing ? (
        <div className="mt-4 rounded-xl bg-panel-2 px-3 py-2.5 text-[12px]">
          <p className="text-chrome">
            Withdrawals can go to <span className="font-mono">{short(pending.wallet)}</span> from {new Date(pending.eta).toLocaleString()}.
          </p>
          <p className="mt-1 text-muted">Your balance already held money, so a new wallet waits 24 hours. Didn&apos;t add it? Cancel it now.</p>
          <button type="button" disabled={busy !== null} onClick={() => run("cancel", async () => (await ask<Binding>("/v1/withdraw/cancel"), "Cancelled. Nothing can be withdrawn until you add a wallet."))} className={buttonClass("outline", "sm", "mt-2")}>
            {busy === "cancel" ? "Cancelling…" : "Cancel it"}
          </button>
        </div>
      ) : !bound || changing ? (
        <div className="mt-4">
          <p className="text-[13px] leading-relaxed text-muted">
            {bound
              ? "The new wallet takes over after 48 hours, and you'll get an alert. Until then withdrawals still go to the current one."
              : "Choose the one wallet withdrawals go to: a wallet you hold yourself (MetaMask, Rabby…), not an exchange address. Changing it later waits 48 hours (and a first wallet waits 24 hours once your balance holds money), so someone who got into your login couldn't send your money away."}
          </p>
          <input
            aria-label="Withdrawal wallet"
            placeholder="0x…"
            value={typed || (bound ? "" : (suggested ?? ""))}
            onChange={(e) => setTyped(e.target.value.trim())}
            className="mt-3 w-full rounded-xl border border-transparent bg-panel-2 px-3 py-2.5 font-mono text-[13px] text-chrome outline-none focus:border-chrome/40"
          />
          {!typed && !bound && suggested && <p className="mt-1 text-[12px] text-dim">The wallet your earlier Crux account withdraws to.</p>}
          <div className="mt-3 flex gap-2">
            <button type="button" disabled={!targetOk || busy !== null || (bound !== null && target.toLowerCase() === bound.toLowerCase())} onClick={bind} className={buttonClass("primary", "sm", "font-semibold")}>
              {busy === "bind" ? "Saving…" : bound ? "Request change" : "Bind withdrawal wallet"}
            </button>
            {bound && (
              <button type="button" onClick={() => setChanging(false)} className={buttonClass("ghost", "sm")}>
                Keep current
              </button>
            )}
          </div>
        </div>
      ) : (
        <>
          <p className="mt-4 text-[13px] text-muted">
            Goes only to <span className="font-mono text-chrome">{short(bound)}</span>.{" "}
            {!pending && (
              <button type="button" onClick={() => setChanging(true)} className="text-dim underline decoration-line-2 hover:text-chrome">
                Change (48-hour wait)
              </button>
            )}
          </p>
          {pending && (
            <div className="mt-3 rounded-xl bg-panel-2 px-3 py-2.5 text-[12px]">
              <p className="text-chrome">
                Change to <span className="font-mono">{short(pending.wallet)}</span> takes effect {new Date(pending.eta).toLocaleString()}.
              </p>
              <p className="mt-1 text-muted">Didn&apos;t ask for this? Cancel it now.</p>
              <button type="button" disabled={busy !== null} onClick={() => run("cancel", async () => (await ask<Binding>("/v1/withdraw/cancel"), "Change cancelled."))} className={buttonClass("outline", "sm", "mt-2")}>
                {busy === "cancel" ? "Cancelling…" : "Cancel change"}
              </button>
            </div>
          )}
          <p className="mt-4 text-[12px] text-dim">Where should it arrive? (The same wallet address on that chain.)</p>
          <div className={`mt-1.5 grid gap-2 ${chains.length === 3 ? "grid-cols-3" : "grid-cols-2"}`} role="radiogroup" aria-label="Chain it arrives on">
            {chains.map((c) => (
              <button
                key={c}
                type="button"
                role="radio"
                aria-checked={to === c}
                onClick={() => setTo(c)}
                className={`rounded-lg border px-3 py-2 text-left ${to === c ? "border-transparent bg-raise" : "border-transparent bg-panel-2 hover:bg-raise"}`}
              >
                <span className="block text-[14px] text-chrome">{ARRIVE[c].label}</span>
                <span className="block text-[12px] text-dim">As {ARRIVE[c].coin}</span>
              </button>
            ))}
          </div>
          <div className="mt-3 flex items-center gap-2 rounded-xl border border-transparent bg-panel-2 px-3 py-2.5 focus-within:border-chrome/40">
            <span className="font-mono text-dim">$</span>
            <input
              aria-label="Dollars to withdraw"
              inputMode="decimal"
              autoComplete="off"
              placeholder="0.00"
              value={amount}
              onChange={(e) => setAmount(e.target.value.replace(/[^0-9.]/g, ""))}
              className="w-full min-w-0 bg-transparent font-mono text-[18px] text-chrome outline-none placeholder:text-dim"
            />
            <button type="button" disabled={movable === BigInt(0)} onClick={() => setAmount((Number(movable) / 1e6).toFixed(2))} className="shrink-0 text-[12px] text-muted hover:text-chrome disabled:opacity-40">
              Max
            </button>
          </div>
          <p className="mt-2 text-[12px] leading-relaxed text-dim">
            {crossing > BigInt(0)
              ? `$${dollars(crossing)} comes over from your other chains: Relay keeps about 1% of that plus a few cents, so a little less arrives. Cash already on ${ARRIVE[to].label} goes free.`
              : `Cash already on ${ARRIVE[to].label} goes straight over, free: Crux pays the network fee.`}
          </p>
          <button
            type="button"
            disabled={!units || units < BigInt(1_000_000) || units > movable || busy !== null || one.total === null}
            onClick={() =>
              run("send", async () => {
                const r = await ask<{ arrives: string; legs: unknown[] }>("/v1/withdraw/send", { to, amount: units!.toString() });
                setAmount("");
                return `Sent. About $${dollars(BigInt(r.arrives))} ${ARRIVE[to].coin} arrives at ${short(bound)} on ${ARRIVE[to].label} within a minute.`;
              })
            }
            className={buttonClass("primary", "md", "mt-3 w-full font-semibold")}
          >
            {busy === "send" ? "Withdrawing…" : units && units > movable ? "More than your balance" : units && units < BigInt(1_000_000) ? "Withdrawals start at $1" : "Withdraw"}
          </button>
        </>
      )}
      {(error || notice) && <p role="status" className={`mt-3 text-[13px] ${error ? "text-down" : "text-up"}`}>{error ?? notice}</p>}
    </section>
  );
}
