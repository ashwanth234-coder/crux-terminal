"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowUpRight } from "@/components/ui/Button";
import { CruxMark } from "./Logo";
import { TERMINAL_HREF } from "@/lib/site";
import { openCruxDesk } from "@/lib/cruxDesk";

/**
 * The three ways in, as big doors on the landing page: launch a coin, trade in the terminal, tell Crux Desk what to
 * trade. Each has its own glow; the whole card is the button.
 */
type Door = { key: string; name: string; title: string; body: string; cta: string; glow: string; ring: string; mark: ReactNode };

const DOORS: Door[] = [
  {
    key: "launch",
    name: "Launchpad",
    title: "Launch a coin",
    body: "Free, no gas. Pair it with ETH or with dollars. Creators earn 30% of trading fees.",
    cta: "Launch a coin",
    glow: "from-signal/25",
    ring: "hover:border-signal/70 hover:shadow-[0_0_40px_-8px_var(--signal)]",
    mark: (
      // A coin going up off its launch line.
      <svg viewBox="0 0 24 24" className="h-6 w-6 text-signal" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 15V3M7 8l5-5 5 5" />
        <path d="M4 21h16" />
        <circle cx="12" cy="18" r="0.5" fill="currentColor" />
      </svg>
    ),
  },
  {
    key: "terminal",
    name: "Terminal",
    title: "Trade any coin",
    body: "Base, Solana and BNB Chain coins. Live charts, one-tap buys, take profit and stop loss.",
    cta: "Open terminal",
    glow: "from-up/25",
    ring: "hover:border-up/70 hover:shadow-[0_0_40px_-8px_var(--up)]",
    mark: (
      // Three candles.
      <svg viewBox="0 0 24 24" className="h-6 w-6 text-up" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
        <path d="M5 4v16M12 2v20M19 6v12" />
        <rect x="3.5" y="9" width="3" height="6" rx="0.5" fill="currentColor" />
        <rect x="10.5" y="5" width="3" height="8" rx="0.5" fill="currentColor" />
        <rect x="17.5" y="8" width="3" height="6" rx="0.5" fill="currentColor" />
      </svg>
    ),
  },
  {
    key: "desk",
    name: "Crux Desk",
    title: "Tell Crux what to trade",
    body: "Type it in plain words, like “buy $20 of a new coin with $50k volume”. Crux finds it and checks it. Nothing trades until you confirm.",
    cta: "Open Crux Desk",
    glow: "from-gold/25",
    ring: "hover:border-gold/70 hover:shadow-[0_0_40px_-8px_var(--gold)]",
    mark: <CruxMark className="crux-hover-turn h-6 w-6 text-gold" />,
  },
];

const card =
  "group relative flex min-h-[220px] flex-col overflow-hidden rounded-2xl border border-line-2 bg-panel p-6 text-left transition duration-300 hover:-translate-y-1 md:min-h-[250px] md:p-7";

function Inside({ d }: { d: Door }) {
  return (
    <>
      <span aria-hidden="true" className={`pointer-events-none absolute inset-0 bg-gradient-to-br ${d.glow} via-transparent to-transparent opacity-70 transition-opacity duration-300 group-hover:opacity-100`} />
      <span className="relative flex items-center gap-3">
        <span className="grid h-11 w-11 place-items-center rounded-xl border border-line-2 bg-panel-2">{d.mark}</span>
        <span className="font-mono text-[11px] uppercase tracking-[0.18em] text-muted">{d.name}</span>
      </span>
      <span className="relative mt-6 block text-[24px] font-semibold leading-tight text-bright md:text-[27px]">{d.title}</span>
      <span className="relative mt-3 block flex-1 text-[14.5px] leading-relaxed text-muted">{d.body}</span>
      <span className="relative mt-6 inline-flex items-center gap-2 text-[15px] font-semibold text-chrome">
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
            <Link href="/launch/v9/new" className={`${card} ${d.ring} w-full`}>
              <Inside d={d} />
            </Link>
          ) : d.key === "terminal" ? (
            // A plain anchor: /terminal is a redirect.
            <a href={TERMINAL_HREF} className={`${card} ${d.ring} w-full`}>
              <Inside d={d} />
            </a>
          ) : (
            <button type="button" onClick={openCruxDesk} className={`${card} ${d.ring} w-full`}>
              <Inside d={d} />
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}
