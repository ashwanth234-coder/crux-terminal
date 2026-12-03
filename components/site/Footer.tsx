import Link from "next/link";
import { Logo } from "./Logo";
import { StatusTag } from "@/components/ui/StatusTag";
import { TESTNET_EXPLORER } from "@/lib/chains";
import { SETTLER } from "@/lib/intents";
import { CONTACT_EMAIL } from "@/lib/site";
import { NETWORK_NAME } from "@/lib/network";
import { IS_TESTNET } from "@/lib/network";

// Only destinations that exist: no legal pages have been published yet.
const LINKS = [
  { label: "Discover", href: "/discover" },
  { label: "Crux Desk", href: "/desk" },
  { label: "Rewards", href: "/rewards" },
  { label: "How launches work", href: "/launch/new#how-it-works" },
  ...(IS_TESTNET ? [{ label: "Docs", href: "/alpha-guide" }] : []),
  { label: "API", href: "/developers" },
  { label: "Settler on Basescan", href: `${TESTNET_EXPLORER}/address/${SETTLER}` },
];

export function Footer() {
  return (
    <footer id="developers" className="border-t border-line">
      <div id="docs" className="mx-auto flex max-w-[1440px] flex-col gap-8 px-4 py-12 sm:px-8 md:flex-row md:items-center md:justify-between lg:px-12">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:gap-8">
          <Link href="/" aria-label="Crux home">
            <Logo />
          </Link>
          <p className="flex items-center gap-3 text-[12.5px] text-muted">
            <StatusTag status={IS_TESTNET ? "testnet" : "live"} />
            {IS_TESTNET ? <>{NETWORK_NAME} only. Nothing here is on mainnet.</> : <>Live on Base, Solana, BNB Chain and Robinhood Chain.</>}
          </p>
        </div>
        <nav aria-label="Footer">
          <ul className="flex flex-wrap items-center gap-x-7 gap-y-3">
            {LINKS.map((l) => (
              <li key={l.label}>
                <a
                  href={l.href}
                  {...(l.href.startsWith("http") ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                  className="flex items-center text-[11.5px] font-medium uppercase tracking-[0.16em] text-chrome/70 transition-colors duration-200 hover:text-chrome"
                >
                  {l.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      </div>

      <div className="mx-auto flex max-w-[1440px] flex-col gap-3 border-t border-line px-4 py-6 sm:flex-row sm:items-center sm:justify-between sm:px-8 lg:px-12">
        <div className="space-y-1">
          <p className="text-[12px] text-dim">© 2026 Crux. All rights reserved.</p>
          {/* The plain terms line while there are no legal pages: beta, own risk, no advice, no Crux token. */}
          <p className="max-w-xl text-[11.5px] leading-snug text-dim">
            Beta. Use at your own risk: coins can lose all their value, so only use money you can afford to lose. Nothing here is financial
            advice. Crux has no token.
          </p>
        </div>
        <p className="text-[12px] text-dim">
          Contact{" "}
          <a href={`mailto:${CONTACT_EMAIL}`} className="text-chrome/80 underline decoration-line-2 underline-offset-4 transition-colors hover:text-signal hover:decoration-signal">
            {CONTACT_EMAIL}
          </a>
        </p>
      </div>

      {/* The sign-off (founder 2026-12-03): CRUX, edge to edge, on the dark page: white letters burning into orange and
          sinking below the bottom edge, the X in the brand orange like the logo. As it scrolls in, the letters rise and
          light up and the X turns once (CSS scroll timeline; still with "reduce motion" or where unsupported). */}
      <div className="relative overflow-hidden border-t border-line px-[3vw] pt-[4vw]" aria-hidden="true">
        <span className="pointer-events-none absolute inset-x-0 bottom-0 h-full bg-[radial-gradient(60%_80%_at_50%_100%,rgba(255,85,0,0.22),transparent_70%)]" />
        <span className="pointer-events-none absolute bottom-0 right-[6vw] h-[70%] w-[30vw] bg-[radial-gradient(closest-side,rgba(255,85,0,0.28),transparent)]" />
        <svg viewBox="0 0 1000 236" className="wordmark-rise relative block w-full overflow-visible" role="presentation">
          <defs>
            <linearGradient id="wordmark-ember" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="var(--color-chrome)" stopOpacity="0.95" />
              <stop offset="0.5" stopColor="#ffb27a" stopOpacity="0.7" />
              <stop offset="0.82" stopColor="#ff5500" stopOpacity="0.35" />
              <stop offset="1" stopColor="#ff5500" stopOpacity="0" />
            </linearGradient>
            <linearGradient id="wordmark-x" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#ffb27a" />
              <stop offset="0.45" stopColor="#ff5500" />
              <stop offset="1" stopColor="#ff5500" stopOpacity="0.15" />
            </linearGradient>
            <filter id="wordmark-glow" x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation="10" result="b" />
              <feMerge>
                <feMergeNode in="b" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>
          <text
            x="0"
            y="272"
            textLength="728"
            lengthAdjust="spacingAndGlyphs"
            fill="url(#wordmark-ember)"
            style={{ fontFamily: "var(--font-sans)", fontWeight: 800, fontSize: 370, letterSpacing: "-0.02em" }}
          >
            CRU
          </text>
          <text
            className="wordmark-turn"
            x="748"
            y="272"
            textLength="252"
            lengthAdjust="spacingAndGlyphs"
            fill="url(#wordmark-x)"
            filter="url(#wordmark-glow)"
            style={{ fontFamily: "var(--font-sans)", fontWeight: 800, fontSize: 370 }}
          >
            X
          </text>
        </svg>
      </div>
    </footer>
  );
}
