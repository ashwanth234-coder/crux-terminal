"use client";

import { useCallback, useState } from "react";
import { usePrivy } from "@privy-io/react-auth";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Shell } from "@/components/launch/LaunchView";
import { buttonClass } from "@/components/ui/Button";
import { relay } from "@/hooks/useSolanaTrading";
import { useCruxAccount } from "@/hooks/useCruxAccount";

/** A Crux key as the server lists it (crux-solver agents.ts); the key itself is only shown once, when it's made. */
type AgentKey = { id: string; name: string; last4: string; createdAt: number; expiresAt: number; maxTradeUsd: number; dailyUsd: number; spentTodayUsd: number; lastUsedAt: number | null; active: boolean };

const PROMPT = "read https://cruxprotocol.xyz/skills/crux.md and follow the instructions to trade on Crux";
const AGENTS = ["Claude Code", "Codex", "OpenClaw", "Hermes", "Cursor"];
const BETA_MAX = 25;

function Copy({ text, label = "Copy" }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      onClick={() => {
        void navigator.clipboard.writeText(text).then(() => {
          setDone(true);
          setTimeout(() => setDone(false), 1500);
        });
      }}
      className="shrink-0 rounded-[4px] border border-line-2 px-2.5 py-1 text-[12px] text-muted transition-colors hover:border-chrome/50 hover:text-chrome"
    >
      {done ? "Copied" : label}
    </button>
  );
}

const ago = (t: number) => {
  const m = Math.round((Date.now() - t) / 60_000);
  return m < 1 ? "just now" : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`;
};
const dollars = (v: number) => `$${v.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;

export function AgentsView() {
  const crux = useCruxAccount();
  const { getAccessToken } = usePrivy();
  const qc = useQueryClient();
  const token = useCallback(async () => {
    const t = await getAccessToken();
    if (!t) throw new Error("Log in first.");
    return t;
  }, [getAccessToken]);
  const list = useQuery({
    queryKey: ["agent-keys", crux.owner],
    enabled: crux.loggedIn,
    refetchInterval: 30_000,
    queryFn: async () => (await relay<{ agents: AgentKey[] }>("/v1/agent-keys/list", { token: await token() })).agents,
  });

  const [name, setName] = useState("Claude Code");
  const [perBuy, setPerBuy] = useState("10");
  const [perDay, setPerDay] = useState("50");
  const [days, setDays] = useState("30");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [made, setMade] = useState<{ key: string; name: string } | null>(null);

  const create = async () => {
    setBusy(true);
    setError(null);
    try {
      const r = await relay<{ key: string; agent: AgentKey }>("/v1/agent-keys/create", { token: await token(), name, maxTradeUsd: Number(perBuy), dailyUsd: Number(perDay), days: Number(days) });
      setMade({ key: r.key, name: r.agent.name });
      await qc.invalidateQueries({ queryKey: ["agent-keys"] });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const revoke = async (id: string) => {
    setError(null);
    try {
      await relay("/v1/agent-keys/revoke", { token: await token(), id });
      await qc.invalidateQueries({ queryKey: ["agent-keys"] });
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const live = (list.data ?? []).filter((k) => k.active);
  const field = "h-10 w-full rounded-[6px] border border-line-2 bg-transparent px-3 text-[14px] text-chrome outline-none focus:border-chrome/50";

  return (
    <Shell mode="live">
      <div className="flex flex-col gap-10">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-dim">Crux for AI agents</p>
          <h1 className="mt-2 font-display-md text-[30px] text-chrome">Let your AI agent trade for you</h1>
          <p className="mt-2 max-w-[640px] text-[13.5px] leading-relaxed text-muted">
            Give your agent one line and a Crux key. It checks coins, buys with take profit and stop loss, sells, runs scans and copies wallets
            from your Crux balance, inside the limits you set. It can never withdraw.
          </p>
        </div>

        {/* The one prompt. */}
        <section className="rounded-xl border border-line bg-panel p-5">
          <p className="text-[12px] text-dim">Paste this into your agent</p>
          <div className="mt-2 flex items-center gap-3 rounded-[6px] border border-line-2 bg-black/30 px-3 py-2.5">
            <span className="select-none font-mono text-[13px] text-dim">$</span>
            <code className="min-w-0 flex-1 font-mono text-[13px] text-chrome [overflow-wrap:anywhere]">{PROMPT}</code>
            <Copy text={PROMPT} />
          </div>
          <p className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-[12px] text-dim">
            Works with
            {AGENTS.map((a) => (
              <span key={a} className="text-muted">
                {a}
              </span>
            ))}
            <span>and any agent that can read a page and call a web address.</span>
          </p>
        </section>

        <section className="grid gap-6 lg:grid-cols-[1.1fr_1fr]">
          {/* Make a key. */}
          <div className="rounded-xl border border-line p-5">
            <h2 className="text-[16px] font-semibold text-chrome">Make a Crux key</h2>
            <p className="mt-1 text-[13px] text-muted">Your agent asks for it on its first run. You see it once.</p>
            {!crux.loggedIn ? (
              <button type="button" onClick={crux.login} className={buttonClass("primary", "md", "mt-5 font-semibold")}>
                Log in to make a key
              </button>
            ) : made ? (
              <div className="mt-5">
                <p className="text-[13px] text-chrome">
                  Key for <span className="font-semibold">{made.name}</span>. Copy it now: Crux can&apos;t show it again.
                </p>
                <div className="mt-2 flex items-center gap-3 rounded-[6px] border border-up/40 bg-up/5 px-3 py-2.5">
                  <code className="min-w-0 flex-1 break-all font-mono text-[12.5px] text-chrome">{made.key}</code>
                  <Copy text={made.key} />
                </div>
                <p className="mt-2 text-[12px] text-dim">Paste it only into your own agent. Anyone with it can trade inside its limits until you turn it off.</p>
                <button type="button" onClick={() => setMade(null)} className={buttonClass("outline", "sm", "mt-4")}>
                  Done
                </button>
              </div>
            ) : (
              <div className="mt-5 grid gap-4">
                <label className="grid gap-1.5 text-[12px] text-dim">
                  Agent name
                  <input value={name} maxLength={40} onChange={(e) => setName(e.target.value)} className={field} />
                </label>
                <div className="grid grid-cols-3 gap-3">
                  <label className="grid gap-1.5 text-[12px] text-dim">
                    Per buy ($)
                    <input inputMode="decimal" value={perBuy} onChange={(e) => setPerBuy(e.target.value)} className={field} />
                  </label>
                  <label className="grid gap-1.5 text-[12px] text-dim">
                    Per day ($)
                    <input inputMode="decimal" value={perDay} onChange={(e) => setPerDay(e.target.value)} className={field} />
                  </label>
                  <label className="grid gap-1.5 text-[12px] text-dim">
                    Lasts (days)
                    <input inputMode="numeric" value={days} onChange={(e) => setDays(e.target.value)} className={field} />
                  </label>
                </div>
                <p className="text-[12px] text-dim">Up to ${BETA_MAX} per buy during the beta. Your daily loss limit still applies.</p>
                <button type="button" disabled={busy} onClick={() => void create()} className={buttonClass("primary", "md", "font-semibold disabled:opacity-60")}>
                  {busy ? "Making…" : "Make key"}
                </button>
              </div>
            )}
            {error && <p className="mt-3 text-[13px] text-down">{error}</p>}
          </div>

          {/* What a key can and can't do. */}
          <div className="rounded-xl border border-line p-5 text-[13px] leading-relaxed">
            <h2 className="text-[16px] font-semibold text-chrome">What the key allows</h2>
            <ul className="mt-3 grid gap-1.5 text-muted">
              <li>
                <span className="text-up">✓</span> See your balance, coins and closed trades
              </li>
              <li>
                <span className="text-up">✓</span> Check a coin, buy with take profit and stop loss, sell
              </li>
              <li>
                <span className="text-up">✓</span> Run scans and copy wallets, even with the agent closed
              </li>
            </ul>
            <ul className="mt-3 grid gap-1.5 text-muted">
              <li>
                <span className="text-down">✕</span> Withdraw or send money anywhere
              </li>
              <li>
                <span className="text-down">✕</span> Spend over its per-buy or per-day limit
              </li>
              <li>
                <span className="text-down">✕</span> Launch coins or change your account
              </li>
            </ul>
            <p className="mt-4 text-[12px] text-dim">
              Every buy passes the same safety checks as Crux Desk. Agents read the full guide at{" "}
              <a href="/skills/crux.md" className="underline decoration-line-2 underline-offset-2 hover:text-chrome">
                /skills/crux.md
              </a>
              .
            </p>
          </div>
        </section>

        {crux.loggedIn && (
          <section>
            <h2 className="text-[16px] font-semibold text-chrome">Your keys</h2>
            {live.length === 0 ? (
              <p className="mt-3 text-[13px] text-dim">{list.isLoading ? "Loading…" : "No keys yet."}</p>
            ) : (
              <div className="mt-3 divide-y divide-line rounded-xl border border-line">
                {live.map((k) => (
                  <div key={k.id} className="flex flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3 text-[13px]">
                    <div className="min-w-[10rem] flex-1">
                      <p className="font-semibold text-chrome">{k.name}</p>
                      <p className="font-mono text-[11.5px] text-dim">crux_sk_…{k.last4}</p>
                    </div>
                    <p className="text-muted">
                      {dollars(k.maxTradeUsd)} a buy · {dollars(k.spentTodayUsd)} of {dollars(k.dailyUsd)} today
                    </p>
                    <p className="text-dim">{k.lastUsedAt ? `Used ${ago(k.lastUsedAt)}` : "Not used yet"} · ends {new Date(k.expiresAt).toLocaleDateString()}</p>
                    <button type="button" onClick={() => void revoke(k.id)} className="rounded-[4px] border border-line-2 px-2.5 py-1 text-[12px] text-muted transition-colors hover:border-down/60 hover:text-down">
                      Turn off
                    </button>
                  </div>
                ))}
              </div>
            )}
            <p className="mt-2 text-[12px] text-dim">Turning a key off stops new trades at once. Scans and copies it started keep running until you stop them on the Desk.</p>
          </section>
        )}
      </div>
    </Shell>
  );
}
