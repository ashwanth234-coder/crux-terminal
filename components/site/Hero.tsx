import Link from "next/link";
import { CruxEmblem } from "./CruxEmblem";
import { ChainStrip } from "./ChainStrip";
import { ProductDoors } from "./ProductDoors";
import { IS_TESTNET } from "@/lib/network";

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
          <h1 className="font-display text-[clamp(2.6rem,9vw,4rem)] text-bright md:text-[min(5vw,10svh)] xl:text-[min(5vw,10svh,5.25rem)]">
            One account.
            <br />
            <span className="text-sheen">Every chain.</span>
          </h1>
          <p className="mt-5 max-w-xl text-[16px] leading-relaxed text-muted md:text-[18px]">
            {/* Mainnet trades Base, Solana, BNB Chain, Robinhood Chain and Elysium today; Ethereum and Arbitrum follow. */}
            <span className="text-chrome">{IS_TESTNET ? "5 chains. 1 account." : "Base, Solana, BNB, Robinhood, Elysium. 1 account."}</span> Add money once. Launch, trade, or tell Crux what
            to buy. No gas, no bridges.
          </p>
          <Link href="/account" className="mt-4 inline-block text-[14px] font-medium text-signal transition-colors hover:text-signal-lift">
            New here? Create your account →
          </Link>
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
