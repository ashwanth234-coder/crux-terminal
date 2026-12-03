import type { ReactNode } from "react";
import { Chapter } from "./Chapter";
import { CruxMark } from "./Logo";
import { IS_TESTNET } from "@/lib/network";

/**
 * One Crux account (founder 2026-12-03): a lit account core on top, energy flowing down its lines into the four things
 * it does (launch, trade, Crux Desk, withdraw to your own wallet), each in its own colour. Motion is CSS only and stops
 * with "reduce motion".
 */
type Pillar = { n: string; title: string; body: string; tag: string; tone: Tone; icon: ReactNode };
type Tone = "signal" | "up" | "gold" | "chrome";

// Literal classes per colour (Tailwind only ships classes it can read in full).
const TONE: Record<Tone, { text: string; line: string; dot: string; glow: string; ring: string; wash: string; tile: string }> = {
  signal: {
    text: "text-signal",
    line: "from-signal/70 to-signal/20",
    dot: "bg-signal shadow-[0_0_10px_2px_var(--signal)]",
    glow: "shadow-[0_0_0_1px_color-mix(in_srgb,var(--signal)_55%,transparent),0_0_40px_-6px_var(--signal)]",
    ring: "hover:border-signal/60 hover:shadow-[0_0_0_1px_color-mix(in_srgb,var(--signal)_55%,transparent),0_0_40px_-6px_var(--signal)]",
    wash: "from-signal/[0.13]",
    tile: "border-signal/40 bg-signal/10",
  },
  up: {
    text: "text-up",
    line: "from-up/70 to-up/20",
    dot: "bg-up shadow-[0_0_10px_2px_var(--up)]",
    glow: "shadow-[0_0_0_1px_color-mix(in_srgb,var(--up)_55%,transparent),0_0_40px_-6px_var(--up)]",
    ring: "hover:border-up/60 hover:shadow-[0_0_0_1px_color-mix(in_srgb,var(--up)_55%,transparent),0_0_40px_-6px_var(--up)]",
    wash: "from-up/[0.11]",
    tile: "border-up/40 bg-up/10",
  },
  gold: {
    text: "text-gold",
    line: "from-gold/70 to-gold/20",
    dot: "bg-gold shadow-[0_0_10px_2px_var(--gold)]",
    glow: "shadow-[0_0_0_1px_color-mix(in_srgb,var(--gold)_55%,transparent),0_0_40px_-6px_var(--gold)]",
    ring: "hover:border-gold/60 hover:shadow-[0_0_0_1px_color-mix(in_srgb,var(--gold)_55%,transparent),0_0_40px_-6px_var(--gold)]",
    wash: "from-gold/[0.11]",
    tile: "border-gold/40 bg-gold/10",
  },
  chrome: {
    text: "text-chrome",
    line: "from-chrome/60 to-chrome/15",
    dot: "bg-chrome shadow-[0_0_10px_2px_rgba(255,255,255,0.8)]",
    glow: "shadow-[0_0_0_1px_rgba(255,255,255,0.35),0_0_40px_-6px_rgba(255,255,255,0.6)]",
    ring: "hover:border-chrome/50 hover:shadow-[0_0_0_1px_rgba(255,255,255,0.35),0_0_40px_-6px_rgba(255,255,255,0.6)]",
    wash: "from-chrome/[0.07]",
    tile: "border-chrome/30 bg-chrome/[0.06]",
  },
};

const ICON = "h-5 w-5";
const PILLARS: Pillar[] = [
  {
    n: "01",
    title: "Launch a coin.",
    body: IS_TESTNET ? "Free, no gas. Name it and it trades from the first second." : "Free, no gas. Pair it with ETH or dollars. Early buyers pay a fee that falls to 1%, and you choose where it goes.",
    tag: "Launchpad",
    tone: "signal",
    icon: (
      <svg viewBox="0 0 24 24" className={`door-glow-signal ${ICON} overflow-visible`} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path className="door-launch" d="M12 15V3M7 8l5-5 5 5" />
        <path d="M4 21h16" />
      </svg>
    ),
  },
  {
    n: "02",
    title: "Trade any coin.",
    body: IS_TESTNET ? "Buy any Crux coin from one balance, with take profit and stop loss." : "Base, Solana, BNB Chain and Robinhood Chain coins from one balance. Live charts, one-tap buys and sells, take profit and stop loss.",
    tag: "Terminal",
    tone: "up",
    icon: (
      <svg viewBox="0 0 24 24" className={`door-glow-up ${ICON}`} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
        <path d="M5 4v16M12 2v20M19 6v12" />
        <rect className="door-candle" x="3.5" y="9" width="3" height="6" rx="0.5" fill="currentColor" />
        <rect className="door-candle [animation-delay:160ms]" x="10.5" y="5" width="3" height="8" rx="0.5" fill="currentColor" />
        <rect className="door-candle [animation-delay:320ms]" x="17.5" y="8" width="3" height="6" rx="0.5" fill="currentColor" />
      </svg>
    ),
  },
  {
    n: "03",
    title: "Tell Crux what to trade.",
    body: "Type it in plain words. Crux Desk finds the coin, checks it, and nothing trades until you confirm.",
    tag: "Crux Desk",
    tone: "gold",
    icon: <CruxMark className={`crux-hover-turn ${ICON}`} />,
  },
  {
    n: "04",
    title: "Take your profit home.",
    body: "Withdraw to the wallet linked to your account. For your safety, money can only ever go there.",
    tag: "Your wallet",
    tone: "chrome",
    icon: (
      <svg viewBox="0 0 24 24" className={ICON} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M3 7.5A2.5 2.5 0 0 1 5.5 5H18v4" />
        <path d="M3 7.5v10A2.5 2.5 0 0 0 5.5 20H20V9H5.5A2.5 2.5 0 0 1 3 7.5Z" />
        <circle className="wallet-coin" cx="16" cy="14.5" r="1.4" fill="currentColor" />
      </svg>
    ),
  },
];

/** The centre of column i (4 columns, 16px gaps), where its line drops. */
const drop = (i: number) => `calc((100% - 48px) / 8 + ${i} * ((100% - 48px) / 4 + 16px))`;

export function Pillars() {
  return (
    <Chapter
      id="account"
      title="One Crux account. Everything in it."
      intro="Sign in with email or Google and you get one Crux account: one balance that launches coins, trades, runs Crux Desk and pays out to your own wallet. Add money once on Base, Solana, BNB Chain or Robinhood Chain. No wallet to set up, no gas."
    >
      {/* The core: the account everything below runs from. */}
      <div className="relative flex justify-center">
        <span aria-hidden="true" className="pointer-events-none absolute left-1/2 top-1/2 h-40 w-[34rem] max-w-full -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(closest-side,rgba(255,85,0,0.22),transparent)]" />
        <div className="account-core relative rounded-2xl p-px">
          <div className="relative flex items-center gap-4 rounded-2xl bg-panel px-5 py-3.5 sm:px-6">
            <span className="grid h-11 w-11 place-items-center rounded-xl border border-signal/50 bg-signal/10 shadow-[0_0_24px_-4px_var(--signal)]">
              <CruxMark className="crux-hover-turn h-5 w-5 text-signal" />
            </span>
            <span className="flex flex-col">
              <span className="text-[17px] font-semibold tracking-[-0.01em] text-bright">Your Crux account</span>
              <span className="mt-0.5 flex items-center gap-2 font-mono text-[10.5px] uppercase tracking-[0.18em] text-muted">
                <span className="relative flex h-1.5 w-1.5">
                  <span className="absolute inset-0 animate-ping rounded-full bg-up opacity-60" />
                  <span className="relative h-1.5 w-1.5 rounded-full bg-up" />
                </span>
                One balance · every chain
              </span>
            </span>
          </div>
        </div>
      </div>

      {/* Its lines: down from the core, along the rail, into each card, with light running along them. */}
      <div aria-hidden="true" className="relative hidden h-16 xl:block">
        <span className="flow-line absolute left-1/2 top-0 h-8 w-px -translate-x-1/2 bg-gradient-to-b from-signal to-signal/50">
          <span className="flow-dot bg-signal shadow-[0_0_10px_2px_var(--signal)]" />
        </span>
        <span
          className="absolute top-8 h-px"
          style={{
            left: drop(0),
            right: drop(0),
            background: "linear-gradient(90deg, var(--signal), var(--up) 33%, var(--gold) 66%, color-mix(in srgb, var(--chrome) 70%, transparent))",
            boxShadow: "0 0 12px rgba(255,85,0,0.35)",
          }}
        />
        {PILLARS.map((p, i) => (
          <span key={p.n} className={`flow-line absolute top-8 h-8 w-px -translate-x-1/2 bg-gradient-to-b ${TONE[p.tone].line}`} style={{ left: drop(i) }}>
            <span className={`flow-dot ${TONE[p.tone].dot}`} style={{ animationDelay: `${0.6 + i * 0.25}s` }} />
          </span>
        ))}
      </div>

      <ul className="mt-6 grid gap-4 md:grid-cols-2 xl:mt-0 xl:grid-cols-4">
        {PILLARS.map((p) => {
          const t = TONE[p.tone];
          return (
            <li
              key={p.n}
              className={`group relative flex flex-col overflow-hidden rounded-2xl border border-line-2 bg-panel p-6 transition-[transform,border-color,box-shadow] duration-300 hover:-translate-y-1 ${t.ring}`}
            >
              {/* Its colour, washing down from where the line comes in. */}
              <span aria-hidden="true" className={`pointer-events-none absolute inset-0 bg-gradient-to-b ${t.wash} via-transparent to-transparent opacity-80 transition-opacity duration-300 group-hover:opacity-100`} />
              <span aria-hidden="true" className={`absolute left-1/2 top-0 hidden h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full xl:block ${t.dot}`} />
              <span className="relative flex items-center justify-between">
                <span className={`grid h-11 w-11 place-items-center rounded-xl border ${t.tile} ${t.text}`}>{p.icon}</span>
                <span className={`font-mono text-[11px] ${t.text}`}>{p.n}</span>
              </span>
              <h3 className="relative mt-5 text-[20px] font-semibold tracking-[-0.01em] text-bright">{p.title}</h3>
              <p className="relative mt-3 flex-1 text-[14.5px] leading-relaxed text-muted">{p.body}</p>
              <span className="relative mt-6 flex items-center gap-2 border-t border-line pt-4 font-mono text-[10.5px] uppercase tracking-[0.16em]">
                <span className={t.text}>{p.tag}</span>
                <span className="text-dim">· same account</span>
              </span>
            </li>
          );
        })}
      </ul>
    </Chapter>
  );
}
