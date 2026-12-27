"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowUpRight } from "@/components/ui/Button";
import { CruxMark } from "./Logo";
import { LAUNCH_HREF, TERMINAL_HREF } from "@/lib/site";

/**
 * The three ways in, as big doors on the landing page: launch a coin, trade in the terminal, tell Crux Desk what to
 * trade. Each has its own glow; the whole card is the button.
 */
type Door = { key: string; name: string; title: string; body: string; cta: string; glow: string; ring: string; mark: ReactNode };

// Order (2026-12-23): trading and the AI desk lead, issuance follows.
const DOORS_RAW: Door[] = [
  {
    key: "launch",
    name: "Launchpad",
    title: "Issue an asset",
    body: "Launch a coin with locked liquidity and rules that never change, from the first trade. Pair it with ETH or dollars, at no cost.",
    cta: "Launch a coin",
    glow: "from-signal/25",
    ring: "hover:border-signal/70 hover:shadow-[0_0_40px_-8px_var(--signal)]",
    mark: (
      // A coin going up off its launch line.
      // Hovering the card lifts the arrow off its line, again and again (like the Crux X turning on the Desk card).
      <svg viewBox="0 0 24 24" className="door-glow-signal h-6 w-6 overflow-visible text-signal" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path className="door-launch" d="M12 15V3M7 8l5-5 5 5" />
        <path d="M4 21h16" />
        <circle cx="12" cy="18" r="0.5" fill="currentColor" />
      </svg>
    ),
  },
  {
    key: "terminal",
    name: "Terminal",
    title: "Trade coins, stocks and ETFs",
    body: "Coins on Base, Solana, BNB Chain, Robinhood Chain and Elysium, plus tokenized stocks and ETFs, open 24/7. One balance, live charts, take profit and stop loss.",
    cta: "Open terminal",
    glow: "from-up/25",
    ring: "hover:border-up/70 hover:shadow-[0_0_40px_-8px_var(--up)]",
    mark: (
      // Three candles.
      // Hovering the card makes the candles tick one after another, like a live chart.
      <svg viewBox="0 0 24 24" className="door-glow-up h-6 w-6 text-up" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
        <path d="M5 4v16M12 2v20M19 6v12" />
        <rect className="door-candle" x="3.5" y="9" width="3" height="6" rx="0.5" fill="currentColor" />
        <rect className="door-candle [animation-delay:160ms]" x="10.5" y="5" width="3" height="8" rx="0.5" fill="currentColor" />
        <rect className="door-candle [animation-delay:320ms]" x="17.5" y="8" width="3" height="6" rx="0.5" fill="currentColor" />
      </svg>
    ),
  },
  {
    key: "desk",
    name: "Crux Desk",
    title: "Your AI trading desk",
    body: "Describe the trade in plain words. Crux Desk finds the market, runs safety checks and sizes the order. Nothing executes until you approve it.",
    cta: "Open Crux Desk",
    glow: "from-gold/25",
    ring: "hover:border-gold/70 hover:shadow-[0_0_40px_-8px_var(--gold)]",
    mark: <CruxMark className="crux-hover-turn h-6 w-6 text-gold" />,
  },
];

const ORDER = ["terminal", "desk", "launch"];
const DOORS = ORDER.map((k) => DOORS_RAW.find((d) => d.key === k)!);

const card =
  "group relative flex min-h-[190px] flex-col overflow-hidden rounded-2xl border border-line-2 bg-panel p-5 text-left transition duration-300 hover:-translate-y-1 md:min-h-[200px] md:p-6";

function Inside({ d }: { d: Door }) {
  return (
    <>
      <span aria-hidden="true" className={`pointer-events-none absolute inset-0 bg-gradient-to-br ${d.glow} via-transparent to-transparent opacity-70 transition-opacity duration-300 group-hover:opacity-100`} />
      <span className="relative flex items-center gap-3">
        <span className="grid h-11 w-11 place-items-center rounded-xl border border-line-2 bg-panel-2">{d.mark}</span>
        <span className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted">{d.name}</span>
      </span>
      <span className="relative mt-4 block text-[22px] font-semibold leading-tight text-bright md:text-[25px]">{d.title}</span>
      <span className="relative mt-2 block flex-1 text-[14.5px] leading-relaxed text-muted">{d.body}</span>
      <span className="relative mt-4 inline-flex items-center gap-2 text-[15px] font-semibold text-chrome">
        {d.cta} <ArrowUpRight />
      </span>
    </>
  );
}

export function ProductDoors({ className = "" }: { className?: string }) {
  return (
    <ul aria-label="What you can do on Crux" className={`grid gap-4 md:grid-cols-3 ${className}`}>
      {DOORS.map((d) => (
        <li key={d.key} className="flex">
          {d.key === "launch" ? (
            <Link href={LAUNCH_HREF} className={`${card} ${d.ring} w-full`}>
              <Inside d={d} />
            </Link>
          ) : d.key === "terminal" ? (
            // A plain anchor: /terminal is a redirect.
            <a href={TERMINAL_HREF} className={`${card} ${d.ring} w-full`}>
              <Inside d={d} />
            </a>
          ) : (
            <Link href="/desk" className={`${card} ${d.ring} w-full`}>
              <Inside d={d} />
            </Link>
          )}
        </li>
      ))}
    </ul>
  );
}
