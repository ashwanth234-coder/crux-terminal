"use client";

import Link from "next/link";
import { buttonClass } from "@/components/ui/Button";
import { atPrice } from "@/components/coin/CoinOrderForm";
import { useCruxAccount } from "@/hooks/useCruxAccount";
import { CHAIN, pageOf, useHeldCoins, type Row } from "@/components/portfolio/YourCoins";
import { pnlOf, pnlText } from "@/lib/pnl";

/** Everything you hold, on every chain, under the chart: a tap opens that coin without leaving the terminal. */
export function PositionsTab({ network, token }: { network: Row["chain"]; token: string }) {
  const crux = useCruxAccount();
  if (!crux.loggedIn)
    return (
      <div className="flex flex-wrap items-center gap-3 px-2 py-4 text-[13px] text-muted">
        Log in to see the coins you hold, on every chain.
        <button type="button" onClick={crux.login} className={buttonClass("outline", "sm")}>
          Log in
        </button>
      </div>
    );
  return <Held network={network} token={token} />;
}

function Held({ network, token }: { network: Row["chain"]; token: string }) {
  const { rows, readers, reading } = useHeldCoins();
  return (
    <>
      {readers}
      <PositionsList rows={rows} reading={reading} network={network} token={token} />
    </>
  );
}

const usd = (n: number) => (n > 0 && n < 0.01 ? "<$0.01" : `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
const worthOf = (r: Row) => (r.price !== undefined ? r.held * r.price : undefined);
const COLS = "grid grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] items-center gap-x-4 px-3 sm:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.3fr)]";

export function PositionsList({ rows, reading, network, token }: { rows: Row[]; reading: boolean; network: Row["chain"]; token: string }) {
  if (rows.length === 0) return <p className="px-2 py-4 text-[13px] text-dim">{reading ? "Reading your coins…" : "You don't hold any coins yet. What you buy shows up here."}</p>;
  const sorted = [...rows].sort((a, b) => (worthOf(b) ?? 0) - (worthOf(a) ?? 0));
  const same = (r: Row) => r.chain === network && (network === "solana" ? r.coin === token : r.coin.toLowerCase() === token.toLowerCase());
  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className={`${COLS} sticky top-0 bg-panel pb-1.5 text-[12px] text-dim`} aria-hidden="true">
        <span>Coin</span>
        <span className="text-right max-sm:hidden">Bought at</span>
        <span className="text-right">Worth</span>
        <span className="text-right max-sm:hidden">Profit / loss</span>
      </div>
      <ul>
        {sorted.map((r) => {
          const worth = worthOf(r);
          const p = r.entry !== undefined && r.price !== undefined ? pnlOf(r.held, r.price, r.entry) : null;
          const here = same(r);
          const tone = p ? (p.usd >= 0 ? "text-up" : "text-down") : "text-dim";
          return (
            <li key={`${r.chain}:${r.coin}`}>
              <Link href={pageOf(r.chain, r.coin)} aria-current={here ? "page" : undefined} className={`${COLS} min-h-11 rounded-xl py-1.5 text-[13px] transition-colors hover:bg-panel-2 ${here ? "bg-panel-2" : ""}`}>
                <span className="min-w-0 truncate">
                  <span className="font-medium text-chrome">${r.symbol}</span> <span className="text-[12px] text-dim">{here ? "On screen" : CHAIN[r.chain]}</span>
                </span>
                <span className="text-right text-muted max-sm:hidden">{r.entry !== undefined ? atPrice(r.entry, r.supply) : "—"}</span>
                <span className="text-right text-chrome">
                  {worth !== undefined ? usd(worth) : "…"}
                  <span className={`block text-[12px] sm:hidden ${tone}`}>{p ? pnlText(p) : "—"}</span>
                </span>
                <span className={`text-right max-sm:hidden ${tone}`}>{p ? pnlText(p) : "—"}</span>
              </Link>
            </li>
          );
        })}
      </ul>
      <p className="px-3 pb-1 pt-2 text-[12px] text-dim">{"At chart prices. Open a coin to see what selling it would really pay."}</p>
    </div>
  );
}
