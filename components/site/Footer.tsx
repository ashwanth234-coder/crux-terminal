import Link from "next/link";
import { CRUX_MARK_PATH, Logo } from "./Logo";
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

      {/* The sign-off (founder 2026-12-03): CRU in real, unstretched letters and the Crux mark itself as the X, in its
          orange with a soft glow; the whole line fades into the dark at the bottom edge. As it scrolls in it rises and the
          mark turns once into place (CSS scroll timeline; still with "reduce motion" or where unsupported). */}
      <div className="relative isolate overflow-hidden border-t border-line bg-void" aria-hidden="true">
        <span className="pointer-events-none absolute inset-x-0 bottom-0 h-full bg-[radial-gradient(55%_70%_at_50%_100%,rgba(255,85,0,0.16),transparent_70%)]" />
        <div className="wordmark-rise mx-auto max-w-[1440px] px-4 pt-4 sm:px-8 lg:px-12">
          <div
            className="flex translate-y-[14%] items-baseline gap-[0.05em] pt-[0.22em] font-display font-bold leading-[0.78] tracking-[-0.05em] text-chrome [mask-image:linear-gradient(to_bottom,#000_35%,transparent_95%)]"
            style={{ fontSize: "clamp(5rem, 30vw, 29rem)" }}
          >
            <span>CRU</span>
            <span className="relative shrink-0" style={{ width: "0.74em", height: "0.74em" }}>
              {/* Its glow: a soft orange light behind the mark (a filter on the mark left a dark box). */}
              <span className="pointer-events-none absolute -inset-[25%] rounded-full bg-[radial-gradient(closest-side,rgba(255,85,0,0.45),rgba(255,85,0,0.12)_55%,transparent)]" />
            <svg viewBox="0 0 24 24" className="wordmark-turn relative h-full w-full">
              <defs>
                <linearGradient id="wordmark-x" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0" stopColor="#ffa066" />
                  <stop offset="0.5" stopColor="#ff5500" />
                  <stop offset="1" stopColor="#d84300" />
                </linearGradient>
              </defs>
              <path d={CRUX_MARK_PATH} fillRule="evenodd" fill="url(#wordmark-x)" />
            </svg>
            </span>
          </div>
        </div>
      </div>
    </footer>
  );
}
