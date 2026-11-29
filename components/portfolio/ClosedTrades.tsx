"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { usePositions } from "@/hooks/usePositions";
import { closedTrades, pnlText, type PositionChain } from "@/lib/pnl";
import { ShareTrade } from "@/components/coin/ShareTrade";

const DEX: Record<PositionChain, string> = { solana: "solana", bsc: "bsc", base: "base" };
const PAGE: Record<PositionChain, string> = { solana: "sol", bsc: "bnb", base: "base" };
const CHAIN: Record<PositionChain, string> = { solana: "Solana", bsc: "BNB Chain", base: "Base" };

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

/**
 * Every coin bought and then sold out through Crux, newest first: what went in, what came back, the result. A trade an
 * order made with the page closed lands here too (founder 2026-11-29: a stop loss sold BEA and it vanished).
 */
export function ClosedTrades() {
  const { positions } = usePositions();
  const closed = closedTrades(positions);
  const names = useQuery({
    queryKey: ["closed-trade-symbols", closed.map((c) => `${c.chain}:${c.coin}`).join()],
    enabled: closed.length > 0,
    staleTime: 10 * 60_000,
    queryFn: () => symbolsOf(closed),
  });
  if (closed.length === 0) return null;
  const nameOf = (c: (typeof closed)[number]) => names.data?.[`${c.chain}:${c.coin.toLowerCase()}`] ?? `${c.coin.slice(0, 4)}…${c.coin.slice(-4)}`;
  const money = (v: number) => (v >= 1 ? `$${v.toFixed(2)}` : v >= 0.01 ? `$${v.toFixed(2)}` : v > 0 ? "<$0.01" : "$0");
  return (
    <section id="closed" aria-labelledby="closed-h" className="mt-6 scroll-mt-24">
      <h2 id="closed-h" className="mb-3 text-[12px] font-medium uppercase tracking-[0.18em] text-dim">
        Closed trades
      </h2>
      <div className="overflow-x-auto rounded-xl border border-line">
        <table className="w-full min-w-[520px] text-[13px]">
          <thead>
            <tr className="border-b border-line text-left text-[11px] uppercase tracking-[0.12em] text-dim">
              <th className="px-3 py-2 font-normal">Coin</th>
              <th className="px-3 py-2 font-normal">Paid</th>
              <th className="px-3 py-2 font-normal">Got back</th>
              <th className="px-3 py-2 font-normal">Result</th>
              <th className="px-3 py-2 font-normal">When</th>
              <th className="px-3 py-2 font-normal">
                <span className="sr-only">Share</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {closed.map((c) => (
              <tr key={`${c.chain}:${c.coin}`} className="border-b border-line/60 last:border-0">
                <td className="px-3 py-2">
                  <Link href={`/${PAGE[c.chain]}/${c.coin}`} className="text-chrome hover:underline">
                    ${nameOf(c)}
                  </Link>
                  <span className="ml-1.5 text-[11px] text-dim">{CHAIN[c.chain]}</span>
                </td>
                <td className="px-3 py-2 font-mono">{money(c.paidUsd)}</td>
                <td className="px-3 py-2 font-mono">{money(c.gotUsd)}</td>
                <td className={`px-3 py-2 font-mono ${c.pnl.usd >= 0 ? "text-up" : "text-down"}`}>{pnlText(c.pnl)}</td>
                <td className="px-3 py-2 text-muted">{new Date(c.at).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}</td>
                <td className="px-3 py-2 text-right">
                  <ShareTrade card={{ symbol: nameOf(c), chain: CHAIN[c.chain], title: "Closed trade", pnl: c.pnl, facts: [["Paid", money(c.paidUsd)], ["Got back", money(c.gotUsd)]], at: c.at }} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-[11.5px] text-dim">Coins you bought and sold out through Crux, including sales your orders made with the page closed. Amounts are about what each trade filled at.</p>
    </section>
  );
}
