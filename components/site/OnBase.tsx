import type { ReactNode } from "react";
import { Chapter } from "./Chapter";

const svg = (children: ReactNode) => (
  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {children}
  </svg>
);

// What keeps a first-timer safe, in four short promises (each one is in the product today), with how it shows up.
const PARTS: { title: string; body: string; how: string; where: string; icon: ReactNode }[] = [
  {
    title: "Pre-trade checks.",
    body: "Every market is screened before you buy: can it be sold, is there a hidden tax, can more supply be printed, is the buying rigged.",
    how: "Warning signs shown before any order",
    where: "Terminal · Crux Desk",
    icon: svg(
      <>
        <path d="M12 3 4.5 6v5.5c0 4.5 3.2 8.2 7.5 9.5 4.3-1.3 7.5-5 7.5-9.5V6L12 3Z" />
        <path d="m8.8 12 2.2 2.2 4.2-4.4" />
      </>,
    ),
  },
  {
    title: "Approval-first AI.",
    body: "Crux Desk proposes the full order, then waits. Nothing executes until you approve the market, size and exits.",
    how: "You confirm every AI-planned trade",
    where: "Crux Desk",
    icon: svg(
      <>
        <rect x="4.5" y="10.5" width="15" height="10" rx="2" />
        <path d="M8 10.5V7.5a4 4 0 0 1 8 0v3" />
        <path d="M12 14.5v2.5" />
      </>,
    ),
  },
  {
    title: "Spending and loss limits.",
    body: "A daily spending limit and a daily loss limit on Crux Desk keep one bad day from becoming a bad month. Large withdrawals are rate-limited.",
    how: "Limits on by default",
    where: "Account",
    icon: svg(
      <>
        <path d="M4 17a8 8 0 1 1 16 0" />
        <path d="m12 17 3.5-5" />
      </>,
    ),
  },
  {
    title: "Fair issuance.",
    body: "Every coin launched on Crux has its liquidity locked forever and rules that can never change. Early bots pay more, not less.",
    how: "Crux coin addresses end in 5afe, so fakes are easy to spot",
    where: "Launchpad",
    icon: svg(
      <>
        <path d="M12 3v18" />
        <path d="M5 7h14" />
        <path d="m5 7-2.5 6a3 3 0 0 0 5 0L5 7Z" />
        <path d="m19 7-2.5 6a3 3 0 0 0 5 0L19 7Z" />
        <path d="M8 21h8" />
      </>,
    ),
  },
];

const FACTS = [
  { value: "5", label: "networks live" },
  { value: "$0", label: "network fees to pay" },
  { value: "24/7", label: "take profit and stop loss" },
  { value: "100%", label: "contracts verified and public" },
];

/** Built for first-timers (founder 2026-12-03): four safety promises across the Terminal, Crux Desk and Launchpad, each with how it shows up and which part keeps it, and the numbers. Green throughout: this is protection, set apart from the colourful account cards above. */
export function OnBase() {
  return (
    <Chapter
      id="safety"
      title="Risk controls, built in."
      intro="The safeguards you would expect from a serious broker, applied to every order on Crux, from the first deposit to the last withdrawal."
    >
      <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {PARTS.map((p) => (
          <li
            key={p.title}
            className="group relative flex flex-col overflow-hidden rounded-2xl border border-line bg-panel p-6 transition-[border-color,box-shadow] duration-300 hover:border-up/45 hover:shadow-[0_0_36px_-10px_var(--up)]"
          >
            {/* A thin green light along the top edge, brighter on hover. */}
            <span aria-hidden="true" className="absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-up/60 to-transparent opacity-60 transition-opacity duration-300 group-hover:opacity-100" />
            <span className="flex items-center justify-between gap-3">
              <span className="grid h-11 w-11 place-items-center rounded-xl border border-up/35 bg-up/[0.08] text-up transition-shadow duration-300 group-hover:shadow-[0_0_20px_-4px_var(--up)]">
                {p.icon}
              </span>
              {/* Which part of Crux keeps this promise. */}
              <span className="rounded-full border border-line-2 px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.14em] text-muted">{p.where}</span>
            </span>
            <h3 className="mt-5 text-[19px] font-semibold tracking-[-0.01em] text-bright">{p.title}</h3>
            <p className="mt-3 flex-1 text-[14.5px] leading-relaxed text-muted">{p.body}</p>
            <span className="mt-6 flex items-start gap-2 border-t border-line pt-4 text-[12.5px] leading-snug text-chrome">
              <svg viewBox="0 0 16 16" className="mt-px h-3.5 w-3.5 shrink-0 text-up" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="m3.5 8.5 3 3 6-7" />
              </svg>
              {p.how}
            </span>
          </li>
        ))}
      </ul>
      <dl className="mt-10 grid grid-cols-2 border-t border-line md:grid-cols-4">
        {FACTS.map((f) => (
          <div key={f.label} className="border-b border-line py-6 pr-4 md:border-b-0">
            <dt className="sr-only">{f.label}</dt>
            <dd className="font-display text-[clamp(2.2rem,3.8vw,3.2rem)] text-bright">{f.value}</dd>
            <dd className="mt-1 font-mono text-[10.5px] uppercase tracking-[0.16em] text-dim">{f.label}</dd>
          </div>
        ))}
      </dl>
    </Chapter>
  );
}
