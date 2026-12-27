import Image from "next/image";
import { HeroX } from "@/components/site/HeroX";
import Link from "next/link";
import { ChainMark } from "@/components/site/ChainMarks";
import { DeskDemo } from "@/components/site/DeskDemo";
import { HolidayNote } from "@/components/site/Holiday";
import { HeroMarket, MarketRow } from "@/components/site/HomeMarkets";
import { CRUX_MARK_PATH } from "@/components/site/Logo";
import { buttonClass } from "@/components/ui/Button";
import { UNLOCKED_STOCK_POOL } from "@/lib/buySafety";
import { describeStep, parseCommand } from "@/lib/commandIntent";
import { ACCOUNT_NETWORKS } from "@/lib/networks";
import { LAUNCH_HREF } from "@/lib/site";

const WRAP = "mx-auto w-full max-w-[1240px] px-4 sm:px-6";
const H2 = "text-balance font-medium leading-[1.02] tracking-[-0.045em] text-chrome";

/** The promise, one real market in front of the metal X, and four more under it. */
export function HomeHero() {
  return (
    <section id="top" className="overflow-hidden pt-28 text-center md:pt-32">
      <div className={WRAP}>
        <h1 className={`${H2} text-[clamp(2.75rem,8vw,6rem)]`}>
          One balance.
          <br />
          Every onchain market.
        </h1>
        <p className="mx-auto mt-5 max-w-xl text-pretty text-[17px] leading-normal text-muted md:text-[20px]">
          The launchpad and trading terminal for coins, stocks and ETFs, with a trading desk you can talk to.
        </p>
        <div className="relative z-10 mt-8 flex flex-wrap justify-center gap-2">
          <Link href="/account" className={buttonClass("primary", "md", "!text-[16px]")}>
            Open an account
          </Link>
          <Link href="/discover" className={buttonClass("outline", "md", "!text-[16px]")}>
            Explore markets
          </Link>
        </div>
        <div className="relative mx-auto mt-4 grid min-h-[470px] max-w-[900px] items-end md:min-h-[540px]">
          <HeroX className="absolute left-1/2 top-[156px] w-[136%] max-w-none -translate-x-1/2 -translate-y-1/2 md:top-[196px] md:w-[680px]" />
          <div className="hero-settle relative flex w-full justify-center">
            <HeroMarket />
          </div>
        </div>
        <div className="mt-6 text-left">
          <MarketRow />
        </div>
        <HomeChains />
      </div>
    </section>
  );
}

/** Every chain the one balance trades on (lib/networks.ts), said once, right under the markets. */
function HomeChains() {
  return (
    <div className="mt-14 md:mt-20">
      <h2 className="text-[17px] text-muted md:text-[20px]">Trade on five chains. No bridging, and no gas coins to buy.</h2>
      <ul className="mt-7 flex flex-wrap justify-center gap-x-8 gap-y-5 md:gap-x-12">
        {ACCOUNT_NETWORKS.filter((n) => n.live).map((n) => (
          <li key={n.key} className="flex items-center gap-2.5 text-[17px] font-medium text-chrome md:text-[20px]">
            <ChainMark chain={n.key} className="h-6 w-6 md:h-7 md:w-7" />
            {n.name}
          </li>
        ))}
      </ul>
    </div>
  );
}

const PRODUCTS = [
  { name: "Terminal", line: "Trade coins, stocks and ETFs with live charts, holder checks and automatic sells.", go: "Open the terminal", href: "/terminal" },
  { name: "Launchpad", line: "Create your own coin on Base. Launching it is free.", go: "Launch a coin", href: LAUNCH_HREF },
  { name: "Crux Desk", line: "Say what you want to trade in plain words. Approve the plan and it runs.", go: "Talk to the Desk", href: "/desk" },
];

/** What Crux is: three products on one balance. */
export function HomeProducts() {
  return (
    <section aria-labelledby="products-h" className={`${WRAP} pt-24 md:pt-32`}>
      <h2 id="products-h" className={`${H2} text-center text-[clamp(2.25rem,5.5vw,4rem)]`}>
        Trade. Launch. Ask. <span className="text-dim">All from one account.</span>
      </h2>
      <ul className="mt-12 grid gap-2 md:grid-cols-3">
        {PRODUCTS.map((p) => (
          <li key={p.name}>
            <Link href={p.href} className="group flex h-full flex-col rounded-[28px] bg-panel p-6 transition-colors hover:bg-panel-2 md:min-h-[300px] md:p-8">
              <h3 className="text-[28px] font-medium leading-tight tracking-[-0.03em] text-chrome md:text-[34px]">{p.name}</h3>
              <p className="mt-3 text-pretty text-[16px] leading-normal text-muted md:text-[17px]">{p.line}</p>
              <span className="mt-8 inline-flex h-11 w-fit items-center rounded-full bg-raise px-5 text-[15px] font-medium text-chrome transition-colors group-hover:bg-chrome group-hover:text-void md:mt-auto">{p.go}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The real terminal, as it looks today. */
export function HomeTerminal() {
  return (
    <section className={`${WRAP} pt-24 md:pt-32`}>
      <h2 className={`${H2} text-center text-[clamp(2.25rem,5.5vw,4rem)]`}>
        Every pro tool. <span className="text-dim">None of the noise.</span>
      </h2>
      <Link href="/stocks" aria-label="See the markets" className="mt-12 block">
        <Image unoptimized src="/home/terminal.webp" alt="The Crux terminal: coin list, live chart, trades and the buy panel on one screen" width={2160} height={1290} sizes="(max-width: 1240px) 100vw, 1192px" className="hidden w-full rounded-3xl ring-1 ring-line md:block" />
        <Image unoptimized src="/home/phone.webp" alt="A market on Crux on a phone: the price, a line chart, and Buy and Sell" width={780} height={1560} sizes="320px" className="mx-auto w-[300px] rounded-[40px] ring-1 ring-line-2 md:hidden" />
      </Link>
    </section>
  );
}

/** The example the Desk walks through; its plan is written by the Desk's own parser, so it can't drift from the real thing. */
export const DESK_EXAMPLE = "Buy $20 of NVDA, sell when it's up 10%, stop loss 5%";

export function deskExamplePlan(): string[] {
  const parsed = parseCommand(DESK_EXAMPLE);
  return parsed.ok ? parsed.steps.map((s) => describeStep(s, "NVDA", s.kind === "buy" ? undefined : "buy")) : [];
}

/** Crux Desk, shown working. */
export function HomeDesk() {
  return (
    <section aria-labelledby="desk-h" className={`${WRAP} pt-24 md:pt-32`}>
      <h2 id="desk-h" className={`${H2} mb-12 text-center text-[clamp(2.25rem,5.5vw,4rem)]`}>
        Say the trade. <span className="text-dim">Approve the plan.</span>
      </h2>
      <DeskDemo ask={DESK_EXAMPLE} plan={deskExamplePlan()} warning={UNLOCKED_STOCK_POOL} />
    </section>
  );
}

/** Who controls the money: each line is a rule the site already keeps (app/security/page.tsx). Change them together. */
const CONTROL = [
  { name: "Only to your wallet", line: "Withdrawals go only to the wallet you saved. Changing it takes 48 hours, so a stolen login can't send your money away at once." },
  { name: "Stop everything", line: "One card on your account page stops all automatic trading and takes your money out." },
  { name: "Check it yourself", line: "Every Crux contract on Base is public, with who controls it and what it does." },
];

export function HomeControl() {
  return (
    <section aria-labelledby="control-h" className={`${WRAP} pt-24 md:pt-32`}>
      <h2 id="control-h" className={`${H2} text-center text-[clamp(2.25rem,5.5vw,4rem)]`}>
        Your money. <span className="text-dim">Your say.</span>
      </h2>
      <dl className="mt-10 grid gap-7 md:mt-12 md:grid-cols-3 md:gap-12">
        {CONTROL.map((c) => (
          <div key={c.name}>
            <dt className="text-[22px] font-medium tracking-[-0.02em] text-chrome">{c.name}</dt>
            <dd className="mt-2 text-pretty text-[16px] leading-normal text-muted">{c.line}</dd>
          </div>
        ))}
      </dl>
      <Link href="/security" className={buttonClass("outline", "md", "mt-10")}>
        Contracts and safety
      </Link>
    </section>
  );
}

/** The price, on the brand's own orange. */
export function HomePrice() {
  return (
    <section className="px-2 pt-24 md:pt-32">
      <div className="relative overflow-hidden rounded-[32px] bg-signal px-6 py-12 text-on-signal md:px-20 md:py-20">
        <svg viewBox="0 0 24 24" className="pointer-events-none absolute -right-24 top-1/2 hidden h-[135%] -translate-y-1/2 md:block" aria-hidden="true">
          <path d={CRUX_MARK_PATH} fillRule="evenodd" fill="#e84c00" />
        </svg>
        <h2 className={`${H2} relative text-[clamp(2.5rem,6.5vw,5.25rem)] !text-on-signal`}>
          0.5% a trade.
          <br />
          Shown before you pay.
        </h2>
        <p className="relative mt-6 max-w-md text-[18px] leading-snug">At least $0.05. Large, established coins on Solana pay 0.15%.</p>
        <Link href="/account" className="relative mt-8 inline-flex h-[52px] items-center rounded-full bg-on-signal px-7 text-[16px] font-medium text-white transition-opacity hover:opacity-90">
          Open an account
        </Link>
      </div>
    </section>
  );
}

/** The launchpad. */
export function HomeLaunch() {
  return (
    <section className="px-2 py-2">
      <div className="relative flex min-h-[500px] items-end overflow-clip rounded-[32px] bg-[#050505] p-6 md:min-h-[560px] md:p-20">
        <Image unoptimized src="/home/x-macro-2.webp" alt="" width={2800} height={1540} className="pointer-events-none absolute -right-[430px] -top-[70px] w-[1500px] max-w-none max-md:-right-[380px] max-md:-top-[40px] max-md:w-[1000px]" />
        <div aria-hidden="true" className="absolute inset-0 bg-[linear-gradient(90deg,#050505_18%,transparent_72%)] max-md:bg-[linear-gradient(0deg,#050505_38%,transparent_80%)]" />
        <div className="relative text-white">
          <h2 className="max-w-[620px] text-balance text-[clamp(2.5rem,6vw,4.5rem)] font-medium leading-[1.02] tracking-[-0.045em]">You set the rules. Then they lock.</h2>
          <p className="mt-5 text-[18px] text-white/75">Launch a coin for free. Its liquidity can never be taken out.</p>
          <Link href={LAUNCH_HREF} className="mt-8 inline-flex h-[52px] items-center rounded-full bg-white px-7 text-[16px] font-medium text-black transition-opacity hover:opacity-90">
            Launch a coin
          </Link>
        </div>
      </div>
      <div className="pt-10">
        <HolidayNote />
      </div>
    </section>
  );
}
