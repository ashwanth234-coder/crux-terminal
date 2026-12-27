"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { baseStocks, bnbMajors, evmMajors } from "@/lib/coinMarket";
import { COINBASE_STOCKS } from "@/lib/coinbaseStocks";
import { RollingPrice } from "@/components/ui/RollingPrice";
import { fmtPrice, solanaCoins, SOLANA_MAJORS_LISTED } from "@/lib/solanaCoins";

/** The home page's stocks: real markets on Base, read live. Shown before the read lands, with "—" for the numbers. */
const SHOWN = [
  ["NVDA", "NVIDIA"],
  ["AAPL", "Apple"],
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

/** The big coins in the row, each on the chain Crux trades it on (lib/majors.ts), so one glance shows coins, stocks and chains. */
const COINS = [
  { ticker: "BTC", chain: "Solana", href: "/sol/cbbtcf3aa214zXHbiAZQwf4122FBYbraNdFqgw4iMij" },
  { ticker: "ETH", chain: "Base", href: "/base/0x4200000000000000000000000000000000000006" },
  { ticker: "BNB", chain: "BNB Chain", href: "/bnb/0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c" },
] as const;

/** Three big coins and a stock (the hero card has another), each a link to its page. */
export function MarketRow() {
  // The Markets page's own reads (components/launch/MajorsTable), so opening it next is instant.
  const sol = useQuery({ queryKey: ["solana-majors"], queryFn: () => solanaCoins(SOLANA_MAJORS_LISTED), refetchInterval: 30_000, staleTime: 15_000 });
  const bnb = useQuery({ queryKey: ["bnb-majors"], queryFn: bnbMajors, refetchInterval: 30_000, staleTime: 15_000 });
  const base = useQuery({ queryKey: ["base-majors"], queryFn: () => evmMajors("base"), refetchInterval: 30_000, staleTime: 15_000 });
  const stock = useShown()[1];
  const rows = [
    ...COINS.map((c, i) => {
      const address = c.href.split("/")[2].toLowerCase();
      const live = i === 0 ? sol.data?.find((x) => x.mint.toLowerCase() === address) : [base, bnb][i - 1].data?.find((x) => x.address.toLowerCase() === address);
      return { ...c, line: `On ${c.chain}`, icon: live?.icon, price: live?.price, change: live?.change24h };
    }),
    ...(stock ? [{ ...stock, line: "Stock token" }] : []),
  ];
  return (
    <ul className="flex gap-2 overflow-x-auto [scrollbar-width:none] lg:grid lg:grid-cols-4 [&::-webkit-scrollbar]:hidden">
      {rows.map((s) => (
        <li key={s.ticker} className="min-w-[230px] lg:min-w-0">
          <Link href={s.href} className="flex items-center gap-3 rounded-2xl bg-panel p-4 transition-colors hover:bg-panel-2">
            {s.icon ? <Icon src={s.icon} className="h-10 w-10" /> : <span aria-hidden="true" className="h-10 w-10 shrink-0 rounded-full bg-raise" />}
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-medium text-chrome">{s.ticker}</span>
              <span className="block text-[13px] text-dim">{s.line}</span>
              <span className="block text-[14px] text-muted">{s.price !== undefined ? fmtPrice(s.price) : "—"}</span>
            </span>
            <Change v={s.change} className="text-[14px]" />
          </Link>
        </li>
      ))}
    </ul>
  );
}
