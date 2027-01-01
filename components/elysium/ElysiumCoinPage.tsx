"use client";

import { useQuery } from "@tanstack/react-query";
import { useRightChain } from "@/hooks/useRightChain";
import { CoinTerminal } from "@/components/coin/CoinTerminal";
import { ElysiumTicket } from "@/components/coin/CoinTradeTicket";
import { elysiumCoin } from "@/lib/bnbCoins";

/**
 * /ely/[address]: an Elysium coin (Kinetiq's Hyperliquid chain) in the pro terminal (chart, trades, Buy/Sell), traded
 * from the one Crux account's Elysium cash (USDC) through KyberSwap (crux-solver /v1/elysium/*).
 */
export function ElysiumCoinPage({ address }: { address: string }) {
  const coin = useQuery({ queryKey: ["elysium-coin", address], queryFn: () => elysiumCoin(address), refetchInterval: 30_000 });
  const c = coin.data;
  const moving = useRightChain("elysium", address, c === null);
  return (
    <CoinTerminal
      network="elysium"
      token={address}
      coin={c}
      path={`/ely/${address}`}
      trade={
        <>
          {c === null && !moving && <p className="mb-3 text-[13px] text-down">This coin has no market on Elysium yet, so it can&rsquo;t be traded here.</p>}
          <ElysiumTicket key={address} address={address} symbol={c?.symbol} price={c?.price} />
        </>
      }
    />
  );
}
