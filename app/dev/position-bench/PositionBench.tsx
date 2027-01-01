"use client";

import { Ticket } from "@/components/coin/CoinTradeTicket";
import { PositionView } from "@/components/coin/PositionCard";
import { PositionsList } from "@/components/coin/PositionsTab";
import type { Row } from "@/components/portfolio/YourCoins";

const bag = { chain: "base" as const, symbol: "TEST", held: 1_250_000, price: 0.00011, entry: 0.0001, supply: 1e9 };
const rows: Row[] = [
  { chain: "base", coin: "0x1", symbol: "TEST", held: 1_250_000, price: 0.00011, entry: 0.0001, supply: 1e9 },
  { chain: "solana", coin: "b", symbol: "ALONGTICKERNAME", held: 12, price: 2.5, entry: 4, supply: 1e8 },
  { chain: "robinhood", coin: "0x2", symbol: "NOPRICE", held: 5 },
  { chain: "elysium", coin: "0x3", symbol: "OUTSIDE", held: 900, price: 0.4 },
];

const ticket = {
  chain: "base" as const,
  coin: "0x1",
  orderCash: null,
  cashDecimals: 6,
  symbol: "TEST",
  price: 0.00011,
  held: BigInt(0),
  decimals: 18,
  check: null,
  busy: false,
  prepare: () => undefined,
  buy: () => undefined,
  sell: () => undefined,
  footnote: "Paid from your Crux balance.",
  status: null,
};

/** Made-up numbers, every state side by side. */
export function PositionBench() {
  return (
    <main className="grid gap-4 p-4 md:grid-cols-[repeat(4,320px)]">
      <PositionView {...bag} sell={{ usd: 134.1, partial: false }} failed={false} />
      <PositionView {...bag} sell={{ usd: 92.4, partial: false }} failed={false} />
      <PositionView {...bag} sell={null} failed={false} />
      <PositionView {...bag} entry={undefined} sell={null} failed />
      <PositionView {...bag} sell={{ usd: 40, partial: true }} failed={false} />
      {/* Cash below the smallest quick size, and enough of it. */}
      <div className="rounded-2xl bg-panel p-3"><Ticket {...ticket} cash={2.06} /></div>
      <div className="rounded-2xl bg-panel p-3"><Ticket {...ticket} cash={120} /></div>
      <div className="rounded-2xl bg-panel p-3 md:col-span-3">
        <PositionsList rows={rows} reading={false} network="base" token="0x1" />
      </div>
    </main>
  );
}
