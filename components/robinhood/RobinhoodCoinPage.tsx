"use client";

import { useQuery } from "@tanstack/react-query";
import { useRightChain } from "@/hooks/useRightChain";
import { CoinTerminal } from "@/components/coin/CoinTerminal";
import { RobinhoodTicket } from "@/components/coin/CoinTradeTicket";
import { robinhoodCoin } from "@/lib/bnbCoins";

/**
 * /rh/[address]: a Robinhood Chain coin in the pro terminal (chart, trades, Buy/Sell), traded from the one Crux
 * account's Robinhood Chain cash (USDG) through KyberSwap (crux-solver /v1/robinhood/*).
 */
export function RobinhoodCoinPage({ address }: { address: string }) {
  const coin = useQuery({ queryKey: ["robinhood-coin", address], queryFn: () => robinhoodCoin(address), refetchInterval: 30_000 });
  const c = coin.data;
  const moving = useRightChain("robinhood", address, c === null);
  return (
    <CoinTerminal
      network="robinhood"
      token={address}
      coin={c}
      path={`/rh/${address}`}
      trade={
        <>
          {c === null && !moving && <p className="mb-3 text-[13px] text-down">This coin has no market on Robinhood Chain yet, so it can&rsquo;t be traded here.</p>}
          <RobinhoodTicket key={address} address={address} symbol={c?.symbol} price={c?.price} />
        </>
      }
    />
  );
}
