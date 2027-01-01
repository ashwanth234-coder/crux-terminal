"use client";

import { useEffect, useMemo } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { useRightChain } from "@/hooks/useRightChain";
import { CoinTerminal } from "@/components/coin/CoinTerminal";
import { BaseTicket } from "@/components/coin/CoinTradeTicket";
import { baseCoin, type BnbCoin } from "@/lib/bnbCoins";
import { V4LaunchCard } from "@/components/base/V4LaunchCard";
import { cruxV4Facts } from "@/hooks/useBuyCheck";
import { coinbaseStock, coinbaseStockBySymbol, isFakeStock, stockInfoUrl } from "@/lib/coinbaseStocks";

type FeedRow = { version: number; auctionId: number; token: string };

/**
 * /base/[address]: any Base coin in the pro terminal (chart, trades, Buy/Sell), traded from the one Crux account's
 * Base cash through KyberSwap (crux-solver /v1/base/*). A Crux launch opens its own launch page instead.
 */
export function BaseCoinPage({ address }: { address: string }) {
  const router = useRouter();
  const coin = useQuery({ queryKey: ["base-coin", address], queryFn: () => baseCoin(address), refetchInterval: 30_000 });
  // Crux's own launches (the same cached list as search): their page has the curve, the creator lock and more.
  const feed = useQuery({
    queryKey: ["launch-feed"],
    queryFn: async () => {
      const r = await fetch("/api/launches");
      if (!r.ok) throw new Error(`launches ${r.status}`);
      return ((await r.json()) as { launches: FeedRow[] }).launches;
    },
    staleTime: 60_000,
  });
  const crux = feed.data?.find((l) => l.token.toLowerCase() === address.toLowerCase());
  useEffect(() => {
    if (crux) router.replace(`/launch/v${crux.version}/${crux.auctionId}`);
  }, [crux, router]);

  // A Crux V4 coin trades on Crux from its first block, straight in its own pool; the market sites list it minutes later.
  const v4 = useQuery({ queryKey: ["v4-facts", address], queryFn: () => cruxV4Facts(address), enabled: coin.data === null, staleTime: Infinity });
  const fresh = coin.data === null ? (v4.data ?? null) : null;
  const read: BnbCoin | null | undefined = coin.data === null ? fresh : coin.data;
  const moving = useRightChain("base", address, coin.data === null && !v4.isPending && !fresh && !crux);
  const stock = coinbaseStock(address);
  // Coinbase's own stock tokens are named NVDAc onchain; Crux says NVDA everywhere (matched by address, never by name).
  const c = useMemo(() => (read && stock ? { ...read, symbol: read.symbol.replace(/c$/, "") } : read), [read, stock]);
  const copy = !stock && isFakeStock(c?.symbol, address) ? coinbaseStockBySymbol(c?.symbol) : undefined;
  return (
    <CoinTerminal
      network="base"
      token={address}
      coin={c}
      path={`/base/${address}`}
      trade={
        <>
          {fresh && <p className="mb-3 text-[13px] text-muted">A Crux coin: it trades here from its first block, with its chart and every trade from Crux&rsquo;s own record.</p>}
          {c === null && !v4.isPending && !moving && <p className="mb-3 text-[13px] text-down">This coin has no market on Base yet, so it can&rsquo;t be traded here.</p>}
          {stock && (
            <p className="mb-3 text-[13px] leading-snug text-muted">
              {stock.etf ? "An ETF" : "A stock"} token from Coinbase that follows {stock.name}&rsquo;s price. It isn&rsquo;t the share itself, and nights and weekends it can drift from the market.{" "}
              <a href={stockInfoUrl(stock)} target="_blank" rel="noopener noreferrer" className="text-chrome underline underline-offset-2">Details</a>
            </p>
          )}
          {copy && (
            <p className="mb-3 text-[13px] leading-snug text-down">
              Not Coinbase&rsquo;s {copy.symbol}: this is a copy at another address.{" "}
              <a href={`/base/${copy.address}`} className="underline underline-offset-2">Open the real {copy.symbol}</a>
            </p>
          )}
          <V4LaunchCard address={address} />
          <BaseTicket key={address} address={address} symbol={c?.symbol} price={c?.price} />
        </>
      }
    />
  );
}
