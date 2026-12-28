"use client";

import { useState } from "react";
import { usePrivy } from "@privy-io/react-auth";
import { useQuery } from "@tanstack/react-query";
import { relay } from "@/hooks/useSolanaTrading";
import { useCruxAccount } from "@/hooks/useCruxAccount";
import { enablePush, pushOn } from "@/lib/alertSync";
import { alertWords, type AlertAsk } from "@/lib/deskAlert";
import { buttonClass } from "@/components/ui/Button";
import { useCoin } from "./CreatorCards";

type OnCommand = (command: string, say?: string) => void;
type Listed = { id: string; chain: string; coin: string; symbol: string; line: string; since: number };
type FiredLine = { text: string; at: number };

const pageOf = (chain: string, coin: string) => `/${chain === "solana" ? "sol" : chain === "robinhood" ? "rh" : chain}/${coin}`;

/**
 * "Tell me when DC hits $50k": the alert in words, and one tap to set it. Crux watches it on the server
 * (crux-solver deskalerts.ts) and tells this device by push, even with Crux closed. It never trades on it.
 */
export function AlertCard({ ask, onCommand }: { ask: AlertAsk; onCommand: OnCommand }) {
  const found = useCoin(ask.coin, ask.chain);
  const crux = useCruxAccount();
  const { getAccessToken } = usePrivy();
  const [state, setState] = useState<{ busy?: boolean; done?: string; error?: string; note?: string }>({});
  if (found.isPending) return <p className="animate-pulse text-muted">Finding {ask.coin}…</p>;
  const c = found.data;
  if (!c) return <p className="text-muted">{`I couldn't find a coin called “${ask.coin}”. Paste its address and ask again.`}</p>;
  const words = alertWords(ask, c.symbol);

  const set = async () => {
    setState({ busy: true });
    try {
      const token = await getAccessToken();
      if (!token || !crux.owner) throw new Error("Log in first to set alerts.");
      const r = await relay<{ already?: string; alert?: Listed }>("/v1/desk/alerts", { token, action: "set", owner: crux.owner, chain: c.chain, coin: c.address, symbol: c.symbol, kind: ask.watch, op: ask.op, value: ask.value });
      if (r.already) return setState({ done: `It's already there: ${r.already}` });
      let note: string | undefined;
      // Alerts reach a closed page by push: switch it on for this device, once (the browser asks first).
      if (!pushOn() && crux.sign) await enablePush(crux.sign, crux.owner).catch((e: Error) => (note = `I'll show it here while Crux is open. ${e.message}`));
      setState({ done: `Done. I'll tell you when ${words}.`, note });
    } catch (e) {
      setState({ error: (e as Error).message });
    }
  };

  return (
    <div>
      <p>
        Tell you when <span className="text-chrome">{words}</span>?
      </p>
      <p className="mt-1 text-[13px] text-muted">A notification on this device, even with Crux closed. Crux never trades on an alert.</p>
      {state.done ? (
        <>
          <p className="mt-2 text-up">{state.done}</p>
          {state.note && <p className="mt-1 text-[12px] text-dim">{state.note}</p>}
          <button type="button" onClick={() => onCommand("my alerts", "My alerts")} className="mt-2 inline-flex min-h-9 items-center rounded-full bg-tint/[0.08] px-3.5 text-[13px] text-chrome transition-colors hover:bg-tint/[0.14]">
            My alerts
          </button>
        </>
      ) : (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <button type="button" disabled={state.busy || !crux.loggedIn} onClick={() => void set()} className={buttonClass("primary", "sm")}>
            {state.busy ? "Setting…" : "Set alert"}
          </button>
          {!crux.loggedIn && <span className="text-[13px] text-dim">Log in first to set alerts.</span>}
        </div>
      )}
      {state.error && <p className="mt-2 text-[13px] text-down">{state.error}</p>}
    </div>
  );
}

/** "My alerts": what's waiting (each can be cancelled) and what fired lately. */
export function AlertsCard({ onCommand }: { onCommand: OnCommand }) {
  const crux = useCruxAccount();
  const { getAccessToken } = usePrivy();
  const [cancelling, setCancelling] = useState<string | null>(null);
  const list = useQuery({
    queryKey: ["desk-alerts", crux.owner],
    enabled: crux.loggedIn,
    refetchInterval: 30_000,
    queryFn: async () => relay<{ alerts: Listed[]; fired: FiredLine[] }>("/v1/desk/alerts", { token: await getAccessToken(), action: "list" }),
  });
  if (!crux.loggedIn) return <p className="text-down">Log in first to see your alerts.</p>;
  if (list.isPending) return <p className="animate-pulse text-muted">Reading your alerts…</p>;
  if (list.isError) return <p className="text-down">{(list.error as Error).message}</p>;
  const { alerts, fired } = list.data;
  const cancel = async (id: string) => {
    setCancelling(id);
    try {
      await relay("/v1/desk/alerts", { token: await getAccessToken(), action: "cancel", id });
      await list.refetch();
    } finally {
      setCancelling(null);
    }
  };
  return (
    <div>
      {alerts.length === 0 ? (
        <p>No alerts waiting.</p>
      ) : (
        <>
          <p>{`Waiting (${alerts.length}):`}</p>
          <ul className="mt-1.5 space-y-1.5">
            {alerts.map((a) => (
              <li key={a.id} className="flex items-center justify-between gap-3 text-[13px]">
                <a href={pageOf(a.chain, a.coin)} className="text-chrome underline decoration-line-2 hover:text-signal">
                  {a.line}
                </a>
                <button type="button" disabled={cancelling === a.id} onClick={() => void cancel(a.id)} className="text-[12px] text-dim underline hover:text-down">
                  {cancelling === a.id ? "Cancelling…" : "Cancel"}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      {fired.length > 0 && (
        <>
          <p className="mt-3 text-[13px] text-dim">Lately:</p>
          <ul className="mt-1 space-y-1 text-[13px] text-muted">
            {[...fired].reverse().slice(0, 5).map((f) => (
              <li key={f.at}>
                {new Date(f.at).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })} · {f.text}
              </li>
            ))}
          </ul>
        </>
      )}
      <button type="button" onClick={() => onCommand("alert me if BONK drops 20%", "Alert me if BONK drops 20%")} className="mt-3 inline-flex min-h-9 items-center rounded-full bg-tint/[0.08] px-3.5 text-[13px] text-chrome transition-colors hover:bg-tint/[0.14]">
        Alert me if BONK drops 20%
      </button>
    </div>
  );
}
