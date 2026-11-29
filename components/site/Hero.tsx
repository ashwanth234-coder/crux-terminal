import Link from "next/link";
import { CruxEmblem } from "./CruxEmblem";
import { ChainStrip } from "./ChainStrip";
import { ProductDoors } from "./ProductDoors";
import { IS_TESTNET } from "@/lib/network";

/** The promise in one line (one CRUX Account, every chain), then the three ways in: Launchpad, Terminal, Crux Desk. */
export function Hero() {
  return (
    <section id="top" className="relative flex min-h-[100svh] flex-col overflow-hidden pt-16">
      <div className="mx-auto grid w-full max-w-[1440px] flex-1 items-center gap-10 px-4 pb-6 pt-12 sm:px-8 md:grid-cols-12 md:gap-6 md:pb-8 md:pt-14 lg:px-12">
        <div className="relative z-10 min-w-0 md:col-span-7">
          {/* Painted with the first frame: the headline is the LCP and is never held back by an animation. */}
          <h1 className="font-display text-[clamp(2.9rem,9.5vw,4.5rem)] text-bright md:text-[6vw] xl:text-[min(6vw,6rem)]">
            One account.
            <br />
            Every chain.
          </h1>
          <p className="mt-6 max-w-lg text-[16px] leading-relaxed text-muted md:mt-8 md:text-[18px]">
            {/* Mainnet trades Base, Solana and BNB Chain today; Ethereum, Arbitrum and Robinhood Chain follow. */}
            <span className="text-chrome">{IS_TESTNET ? "5 chains. 1 account." : "Base, Solana, BNB. 1 account."}</span> Add money once. Launch, trade, or tell Crux what
            to buy. No gas, no bridges.
          </p>
          <Link href="/account" className="mt-6 inline-block text-[14px] font-medium text-signal transition-colors hover:text-signal-lift">
            New here? Create your account →
          </Link>
          <ChainStrip className="mt-10 md:mt-12" />
        </div>

        <div className="relative mx-auto w-full min-w-0 max-w-[260px] md:col-span-5 md:max-w-[400px]">
          <CruxEmblem className="block aspect-square w-full" />
        </div>
      </div>
      {/* The three products, big: the whole card is the button. */}
      <div className="relative z-10 mx-auto w-full max-w-[1440px] px-4 pb-14 sm:px-8 md:pb-20 lg:px-12">
        <ProductDoors />
      </div>
    </section>
  );
}
