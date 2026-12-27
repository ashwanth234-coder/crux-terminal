"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { baseStocks } from "@/lib/coinMarket";
import { COINBASE_STOCKS } from "@/lib/coinbaseStocks";
import { RollingPrice } from "@/components/ui/RollingPrice";
import { fmtPrice } from "@/lib/solanaCoins";

/** The home page's stocks: real markets on Base, read live. Shown before the read lands, with "—" for the numbers. */
const SHOWN = [
  ["NVDA", "NVIDIA"],
  ["AAPL", "Apple"],
  ["GOOGL", "Alphabet"],
  ["MSFT", "Microsoft"],
  ["TSLA", "Tesla"],
] as const;

function useShown() {
  const list = useQuery({ queryKey: ["base-stocks"], queryFn: baseStocks, refetchInterval: 120_000, staleTime: 60_000 });
  return SHOWN.flatMap(([ticker, name]) => {
    const s = COINBASE_STOCKS.find((x) => x.symbol === `${ticker}c`);
    if (!s) return [];
    const live = list.data?.find((x) => x.address.toLowerCase() === s.address.toLowerCase());
    return [{ ticker, name, href: `/base/${s.address}`, icon: `https://api.coinbase.com/v1/tokenized-stocks/images/${s.symbol}.png`, price: live?.price, change: live?.change24h }];
  });
}

const Change = ({ v, className = "" }: { v?: number; className?: string }) => (
  <span className={`${className} ${v === undefined ? "text-dim" : v >= 0 ? "text-up" : "text-down"}`}>{v === undefined ? "—" : `${v >= 0 ? "+" : ""}${v.toFixed(2)}%`}</span>
);

const Icon = ({ src, className }: { src: string; className: string }) => (
  // eslint-disable-next-line @next/next/no-img-element -- Coinbase's own picture of the stock
  <img src={src} alt="" className={`${className} shrink-0 rounded-full bg-raise`} />
);

/** The card in front of the X: one real market, live. */
export function HeroMarket() {
  const s = useShown()[0];
  if (!s) return null;
  return (
    <div className="w-full max-w-[380px] rounded-[28px] bg-panel p-5 shadow-[0_40px_80px_-20px_rgba(0,0,0,0.8)]">
      <div className="flex items-center gap-3">
        <Icon src={s.icon} className="h-11 w-11" />
        <div className="min-w-0 flex-1 text-left">
          <p className="text-[17px] font-medium leading-tight text-chrome">{s.ticker}</p>
          <p className="text-[14px] text-muted">{s.name} stock token</p>
        </div>
        <span className="rounded-full bg-panel-2 px-3 py-1.5 text-[13px] text-chrome">Open 24/7</span>
      </div>
      <p className="mt-7 text-[56px] font-medium leading-none tracking-[-0.045em] text-chrome">
        <RollingPrice value={s.price} format={fmtPrice} />
      </p>
      <p className="mt-2 text-[15px] text-muted">
        <Change v={s.change} /> past 24 hours
      </p>
      <Link href={s.href} className="mt-7 flex h-[52px] items-center justify-center rounded-full bg-chrome text-[16px] font-medium text-void transition-opacity hover:opacity-90">
        Trade {s.ticker}
      </Link>
    </div>
  );
}

/** Four more markets in a row (the hero card has the first), each a link to its page. */
export function MarketRow() {
  return (
    <ul className="flex gap-2 overflow-x-auto [scrollbar-width:none] lg:grid lg:grid-cols-4 [&::-webkit-scrollbar]:hidden">
      {useShown().slice(1).map((s) => (
        <li key={s.ticker} className="min-w-[230px] lg:min-w-0">
          <Link href={s.href} className="flex items-center gap-3 rounded-2xl bg-panel p-4 transition-colors hover:bg-panel-2">
            <Icon src={s.icon} className="h-10 w-10" />
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-medium text-chrome">{s.ticker}</span>
              <span className="block text-[13px] text-dim">Stock token</span>
              <span className="block text-[14px] text-muted">{s.price !== undefined ? fmtPrice(s.price) : "—"}</span>
            </span>
            <Change v={s.change} className="text-[14px]" />
          </Link>
        </li>
      ))}
    </ul>
  );
}
