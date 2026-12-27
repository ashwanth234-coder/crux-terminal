import Link from "next/link";
import { CruxEmblem } from "./CruxEmblem";
import { ChainStrip } from "./ChainStrip";
import { ProductDoors } from "./ProductDoors";
import { IS_TESTNET } from "@/lib/network";
import { HeroPillText } from "./Holiday";

/** The promise in one line (one CRUX Account, every chain), then the three ways in: Launchpad, Terminal, Crux Desk. */
export function Hero() {
  return (
    <section id="top" className="relative flex flex-col overflow-hidden pt-16">
      {/* The backdrop: a slow orange aurora and a faint grid fading out from the emblem. */}
      <div aria-hidden="true" className="hero-aurora pointer-events-none absolute -inset-[10%]" />
      <div aria-hidden="true" className="hero-grid pointer-events-none absolute inset-0" />
      {/* Sized so the three product doors show on the first screen (a 1366×650 laptop and up). */}
      <div className="mx-auto grid w-full max-w-[1440px] items-center gap-8 px-4 pb-4 pt-8 sm:px-8 md:grid-cols-12 md:gap-6 md:pt-[min(5svh,3rem)] lg:px-12">
        <div className="relative z-10 min-w-0 md:col-span-8">
          {/* Painted with the first frame: the headline is the LCP and is never held back by an animation. */}
          <Link
            href={IS_TESTNET ? "/" : "/stocks"}
            className="inline-flex items-center gap-2 rounded-full border border-line-2 bg-panel/60 px-3 py-1 font-mono text-[10.5px] uppercase tracking-[0.18em] text-muted transition-colors hover:border-chrome/60 hover:text-chrome"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-up" />
            <HeroPillText testnet={IS_TESTNET} />
          </Link>
          <h1 className="mt-5 font-display text-[clamp(2.6rem,9vw,4rem)] text-bright md:text-[min(5vw,10svh)] xl:text-[min(5vw,10svh,5.25rem)]">
            One balance.
            <br />
            <span className="text-sheen">Every onchain market.</span>
          </h1>
          <p className="mt-5 max-w-xl text-[16px] leading-relaxed text-muted md:text-[18px]">
            {/* Mainnet trades Base, Solana, BNB Chain, Robinhood Chain and Elysium today; Ethereum and Arbitrum follow. */}
            Crux is the trading account for onchain markets. Hold one balance in dollars, trade coins, stocks and ETFs across every major network, and put an{" "}
            <span className="text-chrome">AI trading desk</span> to work. Every order is checked first and approved by you.
          </p>
          <div className="mt-7 flex flex-wrap items-center gap-3">
            <Link
              href="/account"
              className="glow-signal inline-flex h-12 items-center rounded-md bg-signal px-6 text-[13px] font-semibold uppercase tracking-[0.14em] text-on-signal transition-colors hover:bg-signal-lift"
            >
              Open an account
            </Link>
            <Link
              href="/discover"
              className="inline-flex h-12 items-center rounded-md border border-line-2 px-6 text-[13px] font-semibold uppercase tracking-[0.14em] text-chrome transition-colors hover:border-chrome/60"
            >
              Explore markets
            </Link>
          </div>
        </div>

        <div className="relative mx-auto hidden w-full min-w-0 md:col-span-4 md:block md:max-w-[min(340px,36svh)]">
          <CruxEmblem className="block aspect-square w-full" />
        </div>
      </div>
      {/* The three products, big: the whole card is the button. Then where money comes in from. */}
      <div className="relative z-10 mx-auto w-full max-w-[1440px] px-4 pb-14 pt-4 sm:px-8 md:pb-20 lg:px-12">
        <ProductDoors />
        <ChainStrip className="mt-10" />
      </div>
    </section>
  );
}
