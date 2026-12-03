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

      {/* The sign-off: CRUX, edge to edge, on the brand orange. SVG text stretched to the full width at any screen size. */}
      <div className="bg-signal px-[3vw] pb-[2vw] pt-[3vw]" aria-hidden="true">
        <svg viewBox="0 0 1000 300" className="block w-full" role="presentation">
          <text
            x="0"
            y="268"
            textLength="1000"
            lengthAdjust="spacingAndGlyphs"
            fill="var(--on-signal, #000)"
            style={{ fontFamily: "var(--font-sans)", fontWeight: 800, fontSize: 370, letterSpacing: "-0.02em" }}
          >
            CRUX
          </text>
        </svg>
      </div>
    </footer>
  );
}
