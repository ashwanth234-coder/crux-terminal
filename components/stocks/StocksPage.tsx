"use client";

import Link from "next/link";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { CoinIcon } from "@/components/ui/CoinIcon";
import { baseStocks } from "@/lib/coinMarket";
import { fmtCompact, fmtPrice } from "@/lib/solanaCoins";

type Kind = "all" | "stocks" | "etfs";
const KINDS: [Kind, string][] = [
  ["all", "All"],
  ["stocks", "Stocks"],
  ["etfs", "ETFs"],
];

/**
 * /stocks: Coinbase's real tokenized stocks and ETFs on Base that have a market deep enough to trade, on any screen.
 * Each opens its own page (chart, Buy and Sell from the one balance). The same list as the terminal's Stocks tab.
 */
export function StocksPage() {
  const [kind, setKind] = useState<Kind>("all");
  const [q, setQ] = useState("");
  const list = useQuery({ queryKey: ["base-stocks"], queryFn: baseStocks, refetchInterval: 120_000, staleTime: 60_000 });
  const needle = q.trim().replace(/^\$/, "").toLowerCase();
  const rows = (list.data ?? [])
    .filter((s) => (kind === "all" ? true : kind === "etfs" ? s.etf : !s.etf))
    .filter((s) => !needle || s.symbol.toLowerCase().includes(needle) || s.name.toLowerCase().includes(needle))
    .sort((a, b) => (b.liquidity ?? 0) - (a.liquidity ?? 0));

  const chip = (on: boolean) =>
    `rounded-md px-3.5 py-2 text-[13px] transition-colors ${on ? "bg-panel-2 text-chrome ring-1 ring-inset ring-signal/60" : "text-muted hover:text-chrome"}`;

  return (
    <main className="mx-auto max-w-[960px] px-4 pb-20 pt-24 sm:px-8 md:pt-28">
      <h1 className="page-title">Stocks and ETFs</h1>
      <p className="mt-2 max-w-2xl text-[15px] leading-relaxed text-muted">
        NVIDIA, Apple, the S&amp;P 500 and more, open 24/7 and bought from the same balance as your coins. Only Coinbase&rsquo;s real tokens are listed, and only once their
        market is deep enough to trade.
      </p>

      <div className="mt-6 flex flex-wrap items-center gap-2">
        <div role="tablist" aria-label="Show" className="flex gap-1">
          {KINDS.map(([k, label]) => (
            <button key={k} type="button" role="tab" aria-selected={kind === k} onClick={() => setKind(k)} className={chip(kind === k)}>
              {label}
            </button>
          ))}
        </div>
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Find a stock: NVDA, Apple, S&P…"
          aria-label="Find a stock"
          className="h-10 min-w-0 flex-1 basis-56 rounded-lg border border-line-2 bg-transparent px-3 text-[13.5px] text-chrome placeholder:text-dim focus:border-signal focus:outline-none"
        />
      </div>

      {list.isPending ? (
        <p className="mt-10 animate-pulse text-muted">Reading the markets…</p>
      ) : list.isError ? (
        <p className="mt-10 text-muted">Couldn&rsquo;t read the markets just now. Try again in a minute.</p>
      ) : rows.length === 0 ? (
        <p className="mt-10 text-muted">{needle ? "No stock or ETF matches that yet." : "Nothing here right now."}</p>
      ) : (
        <ul className="mt-6 divide-y divide-line overflow-hidden rounded-xl border border-line bg-panel">
          <li className="hidden grid-cols-[minmax(0,1fr)_110px_90px_110px] gap-4 px-4 py-2.5 font-mono text-[10.5px] uppercase tracking-[0.14em] text-dim sm:grid">
            <span>Name</span>
            <span className="text-right">Price</span>
            <span className="text-right">24h</span>
            <span className="text-right">Pool money</span>
          </li>
          {rows.map((s) => (
            <li key={s.address}>
              <Link
                href={`/base/${s.address}`}
                className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-0.5 px-4 py-3.5 transition-colors hover:bg-tint/[0.04] sm:grid-cols-[minmax(0,1fr)_110px_90px_110px]"
              >
                <span className="flex min-w-0 items-center gap-3">
                  <CoinIcon src={s.icon} symbol={s.symbol} seed={s.address} className="h-8 w-8 shrink-0" />
                  <span className="min-w-0">
                    <span className="flex items-center gap-2">
                      <span className="text-[14px] font-semibold text-chrome">{s.symbol.replace(/c$/, "")}</span>
                      <span className="rounded border border-line-2 px-1.5 py-px font-mono text-[9.5px] uppercase tracking-[0.1em] text-dim">{s.etf ? "ETF" : "Stock"}</span>
                    </span>
                    <span className="block truncate text-[12.5px] text-muted">{s.name}</span>
                  </span>
                </span>
                <span className="text-right font-mono text-[13.5px] text-chrome">{s.price !== undefined ? fmtPrice(s.price) : "–"}</span>
                <span className={`col-start-2 text-right font-mono text-[12px] sm:col-start-auto sm:text-[13px] ${(s.change24h ?? 0) >= 0 ? "text-up" : "text-down"}`}>
                  {s.change24h !== undefined ? `${s.change24h >= 0 ? "+" : ""}${s.change24h.toFixed(2)}%` : "–"}
                </span>
                <span className="hidden text-right font-mono text-[13px] text-muted sm:block">{s.liquidity !== undefined ? fmtCompact(s.liquidity) : "–"}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}

      <p className="mt-6 max-w-2xl text-[12.5px] leading-relaxed text-dim">
        These are tokens issued by Coinbase that follow each share&rsquo;s price, with dividends added to their value. They aren&rsquo;t the shares themselves, and at night and on
        weekends their price can drift from the stock market&rsquo;s. Prefer to type it? Open Crux Desk and say &ldquo;buy $10 of NVDA&rdquo;.
      </p>
    </main>
  );
}
