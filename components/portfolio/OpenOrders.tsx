"use client";

import Link from "next/link";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useCoinOrders, type CoinOrderView } from "@/hooks/useCoinOrders";
import { atPrice } from "@/components/coin/CoinOrderForm";
import { bnbCoin } from "@/lib/bnbCoins";
import { fmtCompact, solanaCoins } from "@/lib/solanaCoins";

const KIND: Record<CoinOrderView["kind"], string> = { dip: "Buy the dip", rise: "Buy on the way up", takeProfit: "Take profit", stopLoss: "Stop loss", trailing: "Trailing stop", timed: "Timed sell" };
const CHAIN: Record<CoinOrderView["chain"], string> = { solana: "Solana", bsc: "BNB Chain", base: "Base", robinhood: "Robinhood Chain", elysium: "Elysium" };
const PAGE: Record<CoinOrderView["chain"], string> = { solana: "sol", bsc: "bnb", base: "base", robinhood: "rh", elysium: "ely" };
/** The cash an order buys with, in its smallest units (Solana, Base, Robinhood Chain: USDC; BNB Chain: BNB-side 18). */
const CASH_DECIMALS: Record<CoinOrderView["chain"], number> = { solana: 6, bsc: 18, base: 6, robinhood: 6, elysium: 6 };
const isBuy = (o: CoinOrderView) => o.kind === "dip" || o.kind === "rise";
const live = (o: CoinOrderView) => o.status === "open" || o.status === "waiting" || o.status === "firing";

/**
 * How far the price must move for an order to trade, in plain words ("falls 23% more", "rises 40%"), or null when it
 * isn't a price order or the price isn't known. Pure.
 */
export function distanceWords(o: Pick<CoinOrderView, "kind" | "trigger" | "status">, price?: number): string | null {
  if (!price || !o.trigger || o.status === "waiting" || o.kind === "timed" || o.kind === "trailing") return null;
  const pct = (o.trigger / price - 1) * 100;
  if (Math.abs(pct) < 0.5) return "about to trade";
  return `${pct < 0 ? "price falls" : "price rises"} ${Math.abs(pct) >= 10 ? Math.round(Math.abs(pct)) : Math.abs(pct).toFixed(1)}%`;
}

/** Each coin's live price and supply (market cap over price), so orders read in market cap like the chart. */
function useCoinFacts(coins: { chain: CoinOrderView["chain"]; coin: string }[]) {
  return useQuery({
    queryKey: ["open-orders-facts", coins.map((c) => `${c.chain}:${c.coin}`).sort().join()],
    enabled: coins.length > 0,
    refetchInterval: 30_000,
    queryFn: async () => {
      const out = new Map<string, { price: number; supply?: number }>();
      const put = (chain: string, coin: string, price?: number, mcap?: number) => {
        if (price) out.set(`${chain}:${coin.toLowerCase()}`, { price, supply: mcap ? mcap / price : undefined });
      };
      const sol = [...new Set(coins.filter((c) => c.chain === "solana").map((c) => c.coin))];
      const evm = coins.filter((c) => c.chain !== "solana");
      await Promise.all([
        sol.length ? solanaCoins(sol).then((l) => l.forEach((f) => put("solana", f.mint, f.price, f.mcap))).catch(() => undefined) : undefined,
        ...evm.map((c) => bnbCoin(c.coin, c.chain as "bsc" | "base" | "robinhood").then((f) => put(c.chain, c.coin, f?.price, f?.mcap)).catch(() => undefined)),
      ]);
      return out;
    },
  });
}

/**
 * Every open price order in one place on the Portfolio (founder 2026-12-06: "I might set many buy-the-dip and sell-at-
 * profit orders and lose track"): grouped by coin, in market cap, how far each is from trading, with Cancel.
 */
export function OpenOrders() {
  const { orders, cancel } = useCoinOrders();
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const open = (orders ?? []).filter(live);
  const coins = [...new Map(open.map((o) => [`${o.chain}:${o.coin.toLowerCase()}`, { chain: o.chain, coin: o.coin, symbol: o.symbol }])).values()];
  const facts = useCoinFacts(coins);
  if (open.length === 0) return null;
  const factsOf = (o: { chain: string; coin: string }) => facts.data?.get(`${o.chain}:${o.coin.toLowerCase()}`);
  const stop = async (ids: string[], key: string) => {
    setBusy(key);
    setNote(null);
    try {
      await cancel(ids);
    } catch (e) {
      setNote((e as Error).message);
    } finally {
      setBusy(null);
    }
  };
  const what = (o: CoinOrderView) =>
    o.kind === "dip" || o.kind === "rise" ? `$${(Number(BigInt(o.amount || "0")) / 10 ** CASH_DECIMALS[o.chain]).toFixed(2)}` : o.amount === "all" || o.status === "waiting" ? "all" : "some";
  const when = (o: CoinOrderView, supply?: number) =>
    o.status === "waiting"
      ? "once the dip buy fills"
      : o.kind === "timed"
        ? `at ${new Date(o.fireAt ?? 0).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}`
        : o.kind === "trailing"
          ? `${o.trailPct}% under its high`
          : `at ${atPrice(o.trigger ?? 0, supply)}`;
  return (
    <section id="orders" aria-labelledby="orders-h" className="mt-6 scroll-mt-24">
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h2 id="orders-h" className="text-[12px] font-medium uppercase tracking-[0.18em] text-dim">
          Open orders <span className="ml-1 font-mono text-up">{open.length}</span>
        </h2>
        <p className="text-[11.5px] text-dim">They run on Crux&rsquo;s server, even with this page closed.</p>
      </div>
      <ul className="overflow-hidden rounded-xl border border-line">
        {coins.map((c) => {
          const f = factsOf(c);
          const all = open.filter((o) => o.chain === c.chain && o.coin.toLowerCase() === c.coin.toLowerCase());
          // Buys first, each followed by the exits waiting on it; then sells; then any exit whose buy isn't listed.
          const roots = all.filter((o) => o.status !== "waiting").sort((a, b) => Number(isBuy(b)) - Number(isBuy(a)));
          const under = (id: string) => all.filter((o) => o.status === "waiting" && o.after === id);
          const placed = roots.flatMap((r) => [r, ...under(r.id)]);
          const mine = [...placed, ...all.filter((o) => !placed.includes(o))];
          const key = `${c.chain}:${c.coin}`;
          return (
            <li key={key} className="border-b border-line/60 px-4 py-3 last:border-0">
              <div className="flex items-baseline justify-between gap-3">
                <p>
                  <Link href={`/${PAGE[c.chain]}/${c.coin}`} className="font-medium text-chrome hover:underline">
                    ${c.symbol}
                  </Link>
                  <span className="ml-1.5 text-[11px] text-dim">{CHAIN[c.chain]}</span>
                </p>
                <p className="font-mono text-[12px] text-muted">{f ? (f.supply ? `now ${fmtCompact(f.price * f.supply)} MC` : `now ${atPrice(f.price)}`) : ""}</p>
              </div>
              <ul className="mt-2 space-y-1.5">
                {mine.map((o) => {
                  const away = distanceWords(o, f?.price);
                  const group = o.group ? mine.filter((x) => x.group === o.group).map((x) => x.id) : [o.id];
                  return (
                    <li key={o.id} className={`flex items-center justify-between gap-3 text-[12.5px] ${o.status === "waiting" ? "pl-4" : ""}`}>
                      <span className="min-w-0">
                        {o.status === "waiting" && <span className="text-dim">↳ then </span>}
                        <span className={isBuy(o) ? "text-up" : "text-down"}>{KIND[o.kind]}</span>{" "}
                        <span className="text-chrome">{what(o)}</span> <span className="text-muted">{when(o, f?.supply)}</span>
                        {o.status === "firing" && <span className="text-signal"> · trading now…</span>}
                      </span>
                      <span className="flex shrink-0 items-center gap-3">
                        {away && <span className="font-mono text-[11.5px] text-dim">{away}</span>}
                        {o.status !== "firing" && (
                          <button type="button" disabled={busy !== null} onClick={() => void stop(group, o.id)} className="text-[11.5px] text-dim underline decoration-line-2 hover:text-chrome disabled:opacity-50">
                            {busy === o.id ? "Cancelling…" : "Cancel"}
                          </button>
                        )}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </li>
          );
        })}
      </ul>
      {note && <p className="mt-2 text-[12px] text-down">{note}</p>}
    </section>
  );
}
