import type { ReactNode } from "react";
import { Chapter } from "./Chapter";
import { IS_TESTNET } from "@/lib/network";

const svg = (children: ReactNode) => (
  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {children}
  </svg>
);

// What keeps a first-timer safe, in four short promises (each one is in the product today), with how it shows up.
const PARTS: { title: string; body: string; how: string; icon: ReactNode }[] = [
  {
    title: "Checked before you buy.",
    body: "Every coin page and every Crux Desk scan checks the coin first: can it be sold, is there a tax, can more be printed.",
    how: "Any warning sign is shown before you buy",
    icon: svg(
      <>
        <path d="M12 3 4.5 6v5.5c0 4.5 3.2 8.2 7.5 9.5 4.3-1.3 7.5-5 7.5-9.5V6L12 3Z" />
        <path d="m8.8 12 2.2 2.2 4.2-4.4" />
      </>,
    ),
  },
  {
    title: "Nothing trades without you.",
    body: "Crux Desk shows you the plan, then waits. A trade only happens when you confirm it.",
    how: "You see the coin, the amount and your exits first",
    icon: svg(
      <>
        <rect x="4.5" y="10.5" width="15" height="10" rx="2" />
        <path d="M8 10.5V7.5a4 4 0 0 1 8 0v3" />
        <path d="M12 14.5v2.5" />
      </>,
    ),
  },
  {
    title: "Told when the creator sells.",
    body: "Hold a coin and Crux tells you the moment its creator sells. You decide what to do.",
    how: "An alert, never a sale made for you",
    icon: svg(
      <>
        <path d="M6 9.5a6 6 0 0 1 12 0c0 6 2.5 7.5 2.5 7.5h-17S6 15.5 6 9.5Z" />
        <path d="M10.3 20.5a2 2 0 0 0 3.4 0" />
      </>,
    ),
  },
  {
    title: "Know before you sell.",
    body: "Sell buttons show about what each one brings in at today's price, before you tap.",
    how: "The dollar amount is on each sell button",
    icon: svg(
      <>
        <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" />
        <circle cx="12" cy="12" r="2.8" />
      </>,
    ),
  },
];

const FACTS = [
  { value: IS_TESTNET ? "5" : "4", label: "chains live" },
  { value: "$0", label: "gas to pay" },
  { value: "0.5 s", label: "Base trades to your chart" },
  { value: "24/7", label: "take profit and stop loss" },
];

/** Built for first-timers (founder 2026-12-03): four safety promises, each with how it shows up, and the numbers. Green throughout: this is protection, set apart from the colourful account cards above. */
export function OnBase() {
  return (
    <Chapter
      id="safety"
      title="Safe from your first trade."
      intro="Crux checks the coin, shows you the plan and waits for you. No surprises in what you buy or what you get back."
    >
      <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {PARTS.map((p) => (
          <li
            key={p.title}
            className="group relative flex flex-col overflow-hidden rounded-2xl border border-line bg-panel p-6 transition-[border-color,box-shadow] duration-300 hover:border-up/45 hover:shadow-[0_0_36px_-10px_var(--up)]"
          >
            {/* A thin green light along the top edge, brighter on hover. */}
            <span aria-hidden="true" className="absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-up/60 to-transparent opacity-60 transition-opacity duration-300 group-hover:opacity-100" />
            <span className="grid h-11 w-11 place-items-center rounded-xl border border-up/35 bg-up/[0.08] text-up transition-shadow duration-300 group-hover:shadow-[0_0_20px_-4px_var(--up)]">
              {p.icon}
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
            <dd className="font-display text-[clamp(2rem,3.4vw,2.8rem)] text-bright">{f.value}</dd>
            <dd className="mt-1 font-mono text-[10.5px] uppercase tracking-[0.16em] text-dim">{f.label}</dd>
          </div>
        ))}
      </dl>
    </Chapter>
  );
}
