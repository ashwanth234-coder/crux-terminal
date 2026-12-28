"use client";

import Link from "next/link";
import { Fragment, useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { useSolanaTrading } from "@/hooks/useSolanaTrading";
import { useWalletTrading } from "@/hooks/useBnbTrading";
import { usePositions } from "@/hooks/usePositions";
import { bnbCoin } from "@/lib/bnbCoins";
import { entryPrice, pnlOf, pnlText, type Position } from "@/lib/pnl";
import { fmtPrice, solanaCoins } from "@/lib/solanaCoins";
import { atPrice } from "@/components/coin/CoinOrderForm";
import { useCoinOrders } from "@/hooks/useCoinOrders";
import { ExitTrackBar, exitsOf } from "@/components/portfolio/ExitTrackBar";
import { holdingsOf, NOT_COPIED } from "@/lib/walletCopy";

export const CHAIN: Record<Position["chain"], string> = { solana: "Solana", base: "Base", bsc: "BNB Chain", robinhood: "Robinhood Chain", elysium: "Elysium" };
export const pageOf = (chain: Position["chain"], coin: string) => (chain === "solana" ? `/sol/${coin}` : chain === "base" ? `/base/${coin}` : chain === "robinhood" ? `/rh/${coin}` : chain === "elysium" ? `/ely/${coin}` : `/bnb/${coin}`);
const usd = (n: number) => (n === 0 ? "$0.00" : n >= 1 ? `$${n.toLocaleString("en-US", { maximumFractionDigits: 2 })}` : `$${n.toFixed(n >= 0.01 ? 2 : 4)}`);

/** One coin held. `marketCash`: the cash in its market (Solana coins); `boughtAt`: when Crux last recorded a trade in it. */
export type Row = { chain: Position["chain"]; coin: string; symbol: string; held: number; price?: number; entry?: number; marketCash?: number; boughtAt?: number; supply?: number };

/** Whole coins in existence, from a market cap and its price (so a buy price reads as "$30K MC"). Pure. */
const supplyOf = (mcap?: number, price?: number) => (mcap && price ? mcap / price : undefined);

/** The Solana coins in the login's wallet (Jupiter's holdings: every coin, also ones bought elsewhere), dust left out. */
export function useSolanaRows(): { rows: Row[]; reading: boolean } {
  const pos = usePositions();
  const solWallet = useSolanaTrading(null).holdings?.wallet;
  const jup = useQuery({ queryKey: ["your-coins-solana", solWallet], enabled: !!solWallet, refetchInterval: 30_000, queryFn: () => holdingsOf(solWallet!) });
  const solMints = useMemo(() => [...(jup.data ?? new Map<string, bigint>()).keys()].filter((m) => !NOT_COPIED.has(m)), [jup.data]);
  const facts = useQuery({ queryKey: ["your-coins-solana-facts", solMints.join()], enabled: solMints.length > 0, refetchInterval: 30_000, queryFn: () => solanaCoins(solMints) });
  const rows: Row[] = solMints.flatMap((mint) => {
    const f = facts.data?.find((c) => c.mint === mint);
    const decimals = f?.decimals ?? 6;
    const held = Number(jup.data!.get(mint)!) / 10 ** decimals;
    const p = pos.positions.find((x) => x.chain === "solana" && x.coin === mint);
    // Dust (worth under a cent) isn't a holding.
    if (f?.price !== undefined && held * f.price < 0.01) return [];
    return [{ chain: "solana" as const, coin: mint, symbol: f?.symbol || "COIN", held, price: f?.price, entry: p ? entryPrice(p, decimals) : undefined, marketCash: f?.liquidity, boughtAt: p?.updatedAt, supply: supplyOf(f?.mcap, f?.price) }];
  });
  return { rows, reading: (!!solWallet && jup.isLoading) || facts.isLoading };
}

/**
 * Every coin held, on every chain. `readers` must be rendered: each non-Solana coin reads its own bag there and reports
 * it. Shared by the portfolio, Crux Desk and the terminal's Positions tab.
 */
export function useHeldCoins(): { rows: Row[]; readers: ReactNode; reading: boolean } {
  const pos = usePositions();
  const { rows: solRows, reading: solReading } = useSolanaRows();
  const evm = pos.positions.filter((p) => p.chain !== "solana");
  // Each EVM row reads its own bag; its value and profit report back for the totals.
  const [evmRows, setEvmRows] = useState<Record<string, Row | null>>({});
  const report = useCallback((k: string, r: Row | null) => setEvmRows((m) => (m[k] === r ? m : { ...m, [k]: r })), []);
  return {
    rows: [...solRows, ...Object.values(evmRows).filter((r): r is Row => r !== null)],
    readers: evm.map((p) => <EvmBag key={`${p.chain}:${p.coin}`} p={p} onRow={report} />),
    // Until every bag has answered, "no coins" would be a guess.
    reading: pos.loading || solReading || evm.some((p) => evmRows[`${p.chain}:${p.coin}`] === undefined),
  };
}

/** At most this many sells in one confirm card (lib/commandIntent MAX_STEPS). */
const MAX_SELLS = 6;

/**
 * "Sell all coins in profit" / "sell everything" (founder 2026-12-02): the coins it means, biggest first, as ONE
 * command of sells, so a single confirm card shows every coin before anything is sold. Profit is only known for coins
 * bought through Crux (their buy price is recorded); the rest are left out and the line says so.
 */
function SellMany({ rows, offer, on, onCommand }: { rows: Row[]; offer: "profit" | "all"; on: (r: Row) => string; onCommand: (command: string, say?: string) => void }) {
  const worth = (r: Row) => (r.price !== undefined ? r.held * r.price : 0);
  const picked = rows
    .filter((r) => r.price !== undefined && (offer === "all" || (r.entry !== undefined && pnlOf(r.held, r.price, r.entry).usd > 0)))
    .sort((a, b) => worth(b) - worth(a));
  const go = picked.slice(0, MAX_SELLS);
  const unknown = offer === "profit" ? rows.filter((r) => r.entry === undefined).length : 0;
  if (go.length === 0) {
    return <p className="mt-2 text-[13px] text-muted">{offer === "profit" ? "None of your coins is in profit right now." : "Nothing to sell yet."}{unknown > 0 ? ` (${unknown} coin${unknown === 1 ? "" : "s"} bought outside Crux: no buy price to tell.)` : ""}</p>;
  }
  const total = go.reduce((s, r) => s + worth(r), 0);
  return (
    <div className="mt-2 rounded-2xl bg-tint/[0.05] px-3 py-2.5">
      <button
        type="button"
        onClick={() => onCommand(go.map((r) => `sell all ${r.coin}${on(r)}`).join(", "), `Sell all ${go.map((r) => `$${r.symbol}`).join(", ")}`)}
        className="w-full rounded-lg bg-chrome px-3 py-2 text-[13px] font-semibold text-void hover:opacity-90"
      >
        {`Sell ${go.length === 1 ? "it" : `these ${go.length}`} (about ${usd(total)}) → review first`}
      </button>
      <p className="mt-1.5 text-[12px] text-dim">
        {offer === "profit" ? `${go.map((r) => `$${r.symbol}`).join(", ")}: in profit now.` : `${go.map((r) => `$${r.symbol}`).join(", ")}.`}
        {picked.length > MAX_SELLS ? ` The ${MAX_SELLS} biggest first; ask again for the rest.` : ""}
        {unknown > 0 ? ` ${unknown} coin${unknown === 1 ? "" : "s"} bought outside Crux left out (no buy price).` : ""}
        {" Nothing sells until you confirm."}
      </p>
    </div>
  );
}

/**
 * The coins in the one balance's wallets, on every chain: what each is worth now and, for coins bought through Crux, the
 * average price paid and the profit / loss since. Solana from the wallet itself (Jupiter's holdings: every coin, also
 * ones bought elsewhere); BNB Chain and Base from the coins Crux recorded buying (positions), read live per coin.
 */
/** `compact`: the Ask Crux version (a list, each coin with buttons that send `onCommand`). */
export function YourCoins({ compact = false, onCommand, offer }: { compact?: boolean; onCommand?: (command: string, say?: string) => void; /** "sell all coins in profit" / "sell everything": one button for one confirm card. */ offer?: "profit" | "all" } = {}) {
  // The take profit / stop loss each coin is waiting on, for its live track.
  const { orders } = useCoinOrders();
  const { rows, readers, reading } = useHeldCoins();
  const value = rows.reduce((s, r) => s + (r.price !== undefined ? r.held * r.price : 0), 0);
  const withEntry = rows.filter((r) => r.entry !== undefined && r.price !== undefined);
  const pnl = withEntry.reduce((s, r) => s + pnlOf(r.held, r.price!, r.entry!).usd, 0);

  if (compact) {
    const on = (r: Row) => ` on ${r.chain === "bsc" ? "bnb" : r.chain}`;
    return (
      <div>
        {readers}
        {rows.length === 0 ? (
          <p>{reading ? "Reading your coins…" : "You don't hold any coins yet. Want me to find one?"}</p>
        ) : (
          <>
            <p>
              {`You hold ${rows.length} coin${rows.length === 1 ? "" : "s"} worth ${usd(value)}`}
              {withEntry.length > 0 && <span className={pnl >= 0 ? "text-up" : "text-down"}>{` · ${pnl >= 0 ? "up" : "down"} ${usd(Math.abs(pnl))} overall`}</span>}
              .
            </p>
            {offer && onCommand && <SellMany rows={rows} offer={offer} on={on} onCommand={onCommand} />}
            <ul className="mt-2 space-y-2">
              {rows.map((r) => {
                const p = r.entry !== undefined && r.price !== undefined ? pnlOf(r.held, r.price, r.entry) : null;
                return (
                  <li key={`${r.chain}:${r.coin}`} className="rounded-2xl bg-tint/[0.05] px-3 py-2">
                    <p className="flex items-baseline justify-between gap-3 text-[13px]">
                      <span>
                        <span className="font-medium">${r.symbol}</span> <span className="text-[12px] text-dim">{CHAIN[r.chain]}</span>
                      </span>
                      <span className="font-mono">
                        {r.price !== undefined ? usd(r.held * r.price) : "…"}
                        {p && <span className={p.usd >= 0 ? "text-up" : "text-down"}> {pnlText(p)}</span>}
                      </span>
                    </p>
                    {onCommand && (
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {[
                          { label: "Sell half", command: `sell half of ${r.coin}${on(r)}`, say: `Sell half my ${r.symbol}` },
                          { label: "Sell all", command: `sell all ${r.coin}${on(r)}`, say: `Sell all my ${r.symbol}` },
                          { label: "Take profit 2×", command: `sell all ${r.coin} at 2x${on(r)}`, say: `Sell all my ${r.symbol} at 2×` },
                          { label: "Stop loss 20%", command: `stop loss 20% on ${r.coin}${on(r)}`, say: `Stop loss 20% on ${r.symbol}` },
                        ].map((o) => (
                          <button key={o.label} type="button" onClick={() => onCommand(o.command, o.say)} className="inline-flex min-h-9 items-center rounded-full bg-tint/[0.08] px-3.5 text-[13px] text-chrome transition-colors hover:bg-tint/[0.14]">
                            {o.label}
                          </button>
                        ))}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </div>
    );
  }

  return (
    <section aria-labelledby="your-coins-h" className="mb-8">
      <h2 id="your-coins-h" className="mb-3 text-[12px] font-medium text-dim">
        Your coins
      </h2>
      {/* The totals first, large (founder 2026-12-16: the page looked plain). */}
      <dl className="mb-4 grid grid-cols-3 gap-2">
        <div className="rounded-2xl bg-panel px-4 py-4 sm:px-5">
          <dt className="text-[12px] text-dim">Worth now</dt>
          <dd className="mt-1.5 font-mono text-[20px] text-bright sm:text-[26px]">{reading && rows.length === 0 ? "…" : usd(value)}</dd>
        </div>
        <div className="rounded-2xl bg-panel px-4 py-4 sm:px-5">
          <dt className="text-[12px] text-dim">Profit / loss</dt>
          <dd className={`mt-1.5 font-mono text-[20px] sm:text-[26px] ${withEntry.length === 0 ? "text-dim" : pnl >= 0 ? "text-up" : "text-down"}`}>
            {withEntry.length === 0 ? "—" : `${pnl >= 0 ? "+" : "−"}${usd(Math.abs(pnl))}`}
          </dd>
        </div>
        <div className="rounded-2xl bg-panel px-4 py-4 sm:px-5">
          <dt className="text-[12px] text-dim">Coins held</dt>
          <dd className="mt-1.5 font-mono text-[20px] text-bright sm:text-[26px]">{reading && rows.length === 0 ? "…" : rows.length}</dd>
        </div>
      </dl>
      {readers}
      <div className="overflow-x-auto rounded-2xl bg-panel">
        <table className={`w-full border-collapse ${rows.length ? "min-w-[640px]" : ""}`}>
          <thead className={rows.length ? undefined : "hidden"}>
            <tr className="border-b border-line text-left text-[12px] text-dim">
              <th className="px-4 py-2 font-normal">Coin</th>
              <th className="px-4 py-2 text-right font-normal">Holding</th>
              <th className="px-4 py-2 text-right font-normal">Value</th>
              <th className="px-4 py-2 text-right font-normal">Bought at</th>
              <th className="px-4 py-2 text-right font-normal">Profit / loss</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const p = r.entry !== undefined && r.price !== undefined ? pnlOf(r.held, r.price, r.entry) : null;
              const exits = exitsOf(orders ?? undefined, r.chain, r.coin);
              const tracked = (exits.takeProfit !== undefined || exits.stopLoss !== undefined) && r.entry !== undefined && r.price !== undefined;
              // A winning row gets an emerald left edge, gold at +50% or more.
              const edge = p && p.usd > 0 ? (p.pct >= 50 ? "shadow-[inset_2px_0_0_var(--gold)]" : "shadow-[inset_2px_0_0_var(--up)]") : "";
              return (
                <Fragment key={`${r.chain}:${r.coin}`}>
                <tr className={`text-[13px] ${tracked ? "" : "border-b border-line/60 last:border-0"} ${edge}`}>
                  <td className="px-4 py-2.5">
                    <Link href={pageOf(r.chain, r.coin)} className="font-medium text-chrome hover:underline">
                      ${r.symbol}
                    </Link>
                    <span className="ml-2 text-[12px] text-dim">{CHAIN[r.chain]}</span>
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono text-muted">{r.held.toLocaleString("en-US", { maximumFractionDigits: r.held >= 1 ? 2 : 6 })}</td>
                  <td className="px-4 py-2.5 text-right font-mono text-chrome">{r.price !== undefined ? usd(r.held * r.price) : "…"}</td>
                  <td className="px-4 py-2.5 text-right font-mono text-muted" title={r.entry !== undefined ? `${fmtPrice(r.entry)} per coin` : undefined}>
                    {r.entry !== undefined ? atPrice(r.entry, r.supply) : "—"}
                  </td>
                  <td className={`px-4 py-2.5 text-right font-mono ${p ? (p.usd >= 0 ? (p.pct >= 50 ? "text-gold" : "text-up") : "text-down") : "text-dim"}`}>{p ? pnlText(p) : "—"}</td>
                </tr>
                {tracked && (
                  <tr className={`border-b border-line/60 last:border-0 ${edge}`}>
                    <td colSpan={5} className="px-4 pb-3 pt-0">
                      <ExitTrackBar entry={r.entry} price={r.price} {...exits} />
                    </td>
                  </tr>
                )}
                </Fragment>
              );
            })}
            {rows.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-12 text-center">
                  {reading ? (
                    <span className="text-[13px] text-dim">Reading your coins…</span>
                  ) : (
                    <>
                      <span className="block text-[14px] text-chrome">No coins yet</span>
                      <span className="mt-1 block text-[13px] text-muted">Buy one from any coin&apos;s page, or tell Crux Desk what to buy.</span>
                      <span className="mt-5 flex justify-center gap-2">
                        <Link href="/discover" className="inline-flex h-9 items-center rounded-full bg-signal px-4 text-[13px] font-medium text-[#160b00] hover:brightness-110">
                          Find a coin
                        </Link>
                        <Link href="/desk" className="inline-flex h-9 items-center rounded-full bg-panel-2 px-4 text-[13px] text-chrome hover:bg-raise">
                          Ask Crux Desk
                        </Link>
                      </span>
                    </>
                  )}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-[12px] text-dim">“Bought at” and profit / loss show for coins bought through Crux from today on; “—” means Crux has no record of what you paid.</p>
    </section>
  );
}

/** One coin Crux recorded buying on a chain other than Solana: its bag (the wallet's balance) and price, reported as a row. */
export function EvmBag({ p, onRow }: { p: Position; onRow: (k: string, r: Row | null) => void }) {
  const chain = p.chain === "bsc" || p.chain === "solana" ? "bnb" : p.chain;
  const t = useWalletTrading(chain, p.coin);
  const facts = useQuery({ queryKey: ["your-coins-evm", p.chain, p.coin], refetchInterval: 30_000, queryFn: () => bnbCoin(p.coin, p.chain === "solana" ? "bsc" : p.chain) });
  const k = `${p.chain}:${p.coin}`;
  const decimals = t.holdings?.coin?.decimals ?? 18;
  const held = t.holdings?.coin ? Number(t.holdings.coin.amount) / 10 ** decimals : null;
  const price = facts.data?.price;
  const symbol = facts.data?.symbol ?? "COIN";
  const supply = supplyOf(facts.data?.mcap, price);
  useEffect(() => {
    if (held === null) return; // still reading
    onRow(k, held <= 0 ? null : { chain: p.chain, coin: p.coin, symbol, held, price, entry: entryPrice(p, decimals), boughtAt: p.updatedAt, supply });
  }, [k, held, price, symbol, decimals, p, onRow, supply]);
  return null;
}
