"use client";

import Link from "next/link";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { usePositions } from "@/hooks/usePositions";
import { closedStats, closedTrades, pnlText, type PositionChain, type Timeframe } from "@/lib/pnl";
import { ShareTrade } from "@/components/coin/ShareTrade";

const DEX: Record<PositionChain, string> = { solana: "solana", bsc: "bsc", base: "base", robinhood: "robinhood", elysium: "elysium" };
const PAGE: Record<PositionChain, string> = { solana: "sol", bsc: "bnb", base: "base", robinhood: "rh", elysium: "ely" };
const CHAIN: Record<PositionChain, string> = { solana: "Solana", bsc: "BNB Chain", base: "Base", robinhood: "Robinhood Chain", elysium: "Elysium" };
/** Rows shown before "Show all". */
const FIRST = 20;

/** Symbols for the coins listed (DexScreener, 30 a request); a coin it doesn't know shows its short address. */
async function symbolsOf(coins: { chain: PositionChain; coin: string }[]): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  for (const chain of ["solana", "bsc", "base"] as const) {
    const mine = [...new Set(coins.filter((c) => c.chain === chain).map((c) => c.coin))];
    for (let i = 0; i < mine.length; i += 30) {
      try {
        const r = await fetch(`https://api.dexscreener.com/tokens/v1/${DEX[chain]}/${mine.slice(i, i + 30).join(",")}`);
        const pairs = r.ok ? ((await r.json()) as { baseToken?: { address?: string; symbol?: string } }[]) : [];
        for (const p of Array.isArray(pairs) ? pairs : []) if (p.baseToken?.address && p.baseToken.symbol) out[`${chain}:${p.baseToken.address.toLowerCase()}`] = p.baseToken.symbol;
      } catch {
        // Unreachable: those coins show their short address.
      }
    }
  }
  return out;
}

/** "3m", "2h 5m", "4d": how long a trade was open. */
function heldFor(ms: number): string {
  const m = Math.max(1, Math.round(ms / 60_000));
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 48) return m % 60 ? `${h}h ${m % 60}m` : `${h}h`;
  return `${Math.round(h / 24)}d`;
}

/**
 * Every coin bought and then sold out through Crux, newest first: what went in, what came back, the result. A trade an
 * order made with the page closed lands here too (founder 2026-11-29: a stop loss sold BEA and it vanished). Founder
 * 2026-12-01: "show all my closed trades": every round trip is kept on the server and listed, with the totals.
 */
export function ClosedTrades() {
  const { positions, closed: kept } = usePositions();
  const closed = closedTrades(positions, kept);
  const [all, setAll] = useState(false);
  const [tf, setTf] = useState<Timeframe>("all");
  const names = useQuery({
    queryKey: ["closed-trade-symbols", [...new Set(closed.map((c) => `${c.chain}:${c.coin}`))].join()],
    enabled: closed.length > 0,
    staleTime: 10 * 60_000,
    queryFn: () => symbolsOf(closed),
  });
  if (closed.length === 0) return null;
  const nameOf = (c: (typeof closed)[number]) => names.data?.[`${c.chain}:${c.coin.toLowerCase()}`] ?? `${c.coin.slice(0, 4)}…${c.coin.slice(-4)}`;
  const money = (v: number) => (v >= 0.01 ? `$${v.toFixed(2)}` : v > 0 ? "<$0.01" : "$0");
  const { trades, totals, winRate, best } = closedStats(closed, tf);
  const shown = all ? trades : trades.slice(0, FIRST);
  const big = (pct: number) => pct >= 50;
  return (
    <section id="closed" aria-labelledby="closed-h" className="mt-6 scroll-mt-24">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h2 id="closed-h" className="text-[12px] font-medium uppercase tracking-[0.18em] text-dim">
          Closed trades
        </h2>
        {/* The timeframe the strip and the list cover. */}
        <div className="flex gap-1" role="tablist" aria-label="Timeframe">
          {(["24h", "7d", "all"] as const).map((t) => (
            <button
              key={t}
              type="button"
              role="tab"
              aria-selected={tf === t}
              onClick={() => setTf(t)}
              className={`h-7 rounded-[4px] border px-2.5 font-mono text-[11.5px] transition-colors duration-150 ${tf === t ? "border-signal/60 bg-signal/10 text-chrome" : "border-line text-muted hover:border-line-2 hover:text-chrome"}`}
            >
              {t === "all" ? "All" : t}
            </button>
          ))}
        </div>
      </div>
      {/* The score: net result, win rate, best trade (gold at +50% or more), how many. Losses read as plainly as wins. */}
      <dl className="mb-3 grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-line bg-line sm:grid-cols-4">
        <div className="bg-panel px-4 py-3">
          <dt className="text-[10.5px] uppercase tracking-[0.14em] text-dim">Net result</dt>
          <dd className={`mt-1 font-mono text-[18px] font-medium ${totals.count === 0 ? "text-dim" : totals.pnl.usd >= 0 ? "text-up" : "text-down"}`}>
            {totals.count === 0 ? "—" : `${totals.pnl.usd >= 0 ? "+" : "−"}${money(Math.abs(totals.pnl.usd))}`}
          </dd>
          {totals.count > 0 && <dd className="mt-0.5 text-[11px] text-dim">paid {money(totals.paid)}, got back {money(totals.got)}</dd>}
        </div>
        <div className="bg-panel px-4 py-3">
          <dt className="text-[10.5px] uppercase tracking-[0.14em] text-dim">Win rate</dt>
          <dd className="mt-1 font-mono text-[18px] font-medium text-chrome">{winRate === null ? "—" : `${Math.round(winRate * 100)}%`}</dd>
          {totals.count > 0 && <dd className="mt-0.5 text-[11px] text-dim">{totals.won} of {totals.count} in profit</dd>}
        </div>
        <div className="bg-panel px-4 py-3">
          <dt className="text-[10.5px] uppercase tracking-[0.14em] text-dim">Best trade</dt>
          <dd className={`mt-1 font-mono text-[18px] font-medium ${best ? (big(best.pnl.pct) ? "text-gold" : "text-up") : "text-dim"}`}>
            {best ? `+${money(best.pnl.usd)}` : "—"}
          </dd>
          {best && <dd className="mt-0.5 text-[11px] text-dim">${nameOf(best)} · +{best.pnl.pct.toFixed(0)}%</dd>}
        </div>
        <div className="bg-panel px-4 py-3">
          <dt className="text-[10.5px] uppercase tracking-[0.14em] text-dim">Closed trades</dt>
          <dd className="mt-1 font-mono text-[18px] font-medium text-chrome">{totals.count}</dd>
          <dd className="mt-0.5 text-[11px] text-dim">{tf === "all" ? "all time" : `last ${tf === "24h" ? "24 hours" : "7 days"}`}</dd>
        </div>
      </dl>
      <div className="overflow-x-auto rounded-xl border border-line">
        <table className="w-full min-w-[600px] text-[13px]">
          <thead>
            <tr className="border-b border-line text-left text-[11px] uppercase tracking-[0.12em] text-dim">
              <th className="px-3 py-2 font-normal">Coin</th>
              <th className="px-3 py-2 text-right font-normal">Paid</th>
              <th className="px-3 py-2 text-right font-normal">Got back</th>
              <th className="px-3 py-2 text-right font-normal">Result</th>
              <th className="px-3 py-2 font-normal">Sold</th>
              <th className="px-3 py-2 font-normal">Held</th>
              <th className="px-3 py-2 font-normal">
                <span className="sr-only">Share</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {shown.map((c, i) => (
              <tr
                key={`${c.chain}:${c.coin}:${c.at}:${i}`}
                // A win gets an emerald left edge, gold at +50% or more.
                className={`border-b border-line/60 transition-colors duration-150 last:border-0 hover:bg-raise/60 ${c.pnl.usd > 0 ? (big(c.pnl.pct) ? "shadow-[inset_2px_0_0_var(--gold)]" : "shadow-[inset_2px_0_0_var(--up)]") : ""}`}
              >
                <td className="px-3 py-2">
                  <Link href={`/${PAGE[c.chain]}/${c.coin}`} className="text-chrome hover:underline">
                    ${nameOf(c)}
                  </Link>
                  <span className="ml-1.5 text-[11px] text-dim">{CHAIN[c.chain]}</span>
                </td>
                <td className="px-3 py-2 text-right font-mono">{money(c.paidUsd)}</td>
                <td className="px-3 py-2 text-right font-mono">{money(c.gotUsd)}</td>
                <td className={`px-3 py-2 text-right font-mono ${c.pnl.usd >= 0 ? (big(c.pnl.pct) ? "text-gold" : "text-up") : "text-down"}`}>{pnlText(c.pnl)}</td>
                <td className="px-3 py-2 text-muted">{new Date(c.at).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}</td>
                <td className="px-3 py-2 text-muted">{c.openedAt ? heldFor(c.at - c.openedAt) : "—"}</td>
                <td className="px-3 py-2 text-right">
                  <ShareTrade card={{ symbol: nameOf(c), chain: CHAIN[c.chain], title: "Closed trade", pnl: c.pnl, facts: [["Paid", money(c.paidUsd)], ["Got back", money(c.gotUsd)]], at: c.at }} />
                </td>
              </tr>
            ))}
            {trades.length === 0 && (
              <tr>
                <td colSpan={7} className="px-3 py-6 text-center text-[12.5px] text-dim">
                  No trades closed in the {tf === "24h" ? "last 24 hours" : "last 7 days"}.{" "}
                  <button type="button" onClick={() => setTf("all")} className="text-chrome underline decoration-line-2 hover:decoration-chrome">
                    Show all
                  </button>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {trades.length > FIRST && (
        <button type="button" onClick={() => setAll((v) => !v)} className="mt-2 text-[12.5px] text-chrome hover:underline">
          {all ? "Show fewer" : `Show all ${trades.length}`}
        </button>
      )}
      <p className="mt-2 text-[11.5px] text-dim">Coins you bought and sold out through Crux, including sales your orders made with the page closed. Amounts are about what each trade filled at, after Crux&apos;s fee.</p>
    </section>
  );
}
