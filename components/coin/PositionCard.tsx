"use client";

import { atPrice } from "@/components/coin/CoinOrderForm";
import { ShareTrade } from "@/components/coin/ShareTrade";
import { useSellNow } from "@/hooks/useSellNow";
import { pnlText } from "@/lib/pnl";
import { positionFacts, type SellNow } from "@/lib/sellNow";
import { fmtPrice } from "@/lib/solanaCoins";

export type PositionChainKey = "solana" | "bsc" | "base" | "robinhood" | "elysium";
const CHAIN: Record<PositionChainKey, string> = { solana: "Solana", bsc: "BNB Chain", base: "Base", robinhood: "Robinhood Chain", elysium: "Elysium" };

const usd = (n: number) => (n > 0 && n < 0.01 ? "<$0.01" : `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
const coins = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: n >= 1_000 ? 0 : n >= 1 ? 2 : 6 });

type Bag = { chain: PositionChainKey; symbol: string; /** Whole coins held. */ held: number; price?: number; entry?: number; supply?: number };

/** Your position in the coin on screen, led by what selling it would really pay. */
export function PositionCard({ coin, units, feeBps, ...bag }: Bag & { coin: string; /** The bag in base units. */ units: bigint; feeBps: number }) {
  const { sell, failed } = useSellNow({ chain: bag.chain, coin, units, feeBps, price: bag.price });
  return <PositionView {...bag} sell={sell} failed={failed} />;
}

export function PositionView({ chain, symbol, held, price, entry, supply, sell, failed }: Bag & { sell: SellNow | null; failed: boolean }) {
  const worth = price !== undefined ? held * price : undefined;
  const paid = entry !== undefined ? held * entry : undefined;
  const { pnl, cost, thin } = positionFacts(worth, paid, sell);
  const rows: [string, string, string?][] = [
    ["You hold", `${coins(held)} $${symbol}`],
    ...(paid !== undefined && entry !== undefined ? ([["You paid", usd(paid)], ["Bought at", atPrice(entry, supply), `${fmtPrice(entry)} per coin`]] as [string, string, string?][]) : []),
    ["At the chart price", worth !== undefined ? usd(worth) : "—"],
    ...(cost ? ([["Cost to sell", `${usd(cost.usd)} (${cost.pct.toFixed(1)}%)`, "Crux's fee, the market's fee and the price your own sale moves"]] as [string, string, string?][]) : []),
  ];
  return (
    <section aria-label="Your position" className="rounded-2xl bg-panel-2 p-4 max-lg:bg-panel lg:mt-3">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-[13px] font-medium text-muted max-lg:text-[15px]">If you sold right now</h2>
        {sell && !sell.partial && pnl && paid !== undefined && <ShareTrade card={{ symbol, chain: CHAIN[chain], title: "Open trade", pnl, facts: [["Paid", usd(paid)], ["Worth now", usd(paid + pnl.usd)]] }} />}
      </div>
      <p className="mt-1 flex flex-wrap items-baseline gap-x-3">
        <span className="text-[30px] font-medium leading-tight tracking-[-0.045em] text-bright">{sell ? usd(sell.usd) : "—"}</span>
        {sell && pnl && !sell.partial && <span className={`text-[14px] font-medium ${pnl.usd >= 0 ? "text-up" : "text-down"}`}>{pnlText(pnl)}</span>}
      </p>
      <p className="mt-0.5 text-[12px] text-dim">
        {sell ? (sell.partial ? "The launch curve can take back only part of your coins right now. This is for that part." : "After every fee. The price can still move before you sell.") : failed ? "Couldn't get a selling price just now. Trying again." : "Asking the market…"}
      </p>
      {thin && cost && <p className="mt-2 text-[13px] leading-snug text-gold">{`This market is thin: selling it all now would give up ${cost.pct.toFixed(0)}% of what the chart shows.`}</p>}
      <dl className="mt-3 space-y-1.5 text-[13px] max-lg:text-[15px]">
        {rows.map(([k, v, title]) => (
          <div key={k} className="flex justify-between gap-4">
            <dt className="text-muted">{k}</dt>
            <dd className="text-right text-chrome" title={title}>{v}</dd>
          </div>
        ))}
      </dl>
      {entry === undefined && <p className="mt-2 text-[12px] text-dim">Crux has no record of what you paid for this coin, so there is no profit or loss to show.</p>}
    </section>
  );
}
