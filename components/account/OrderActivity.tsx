"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePrivy } from "@privy-io/react-auth";
import { useQuery } from "@tanstack/react-query";
import { relay } from "@/hooks/useSolanaTrading";
import { useCruxAccount } from "@/hooks/useCruxAccount";
import { type CoinOrderView } from "@/hooks/useCoinOrders";
import { type ServerScan } from "@/hooks/useServerScans";
import { IS_TESTNET } from "@/lib/network";
import { solanaCoins } from "@/lib/solanaCoins";
import { bnbCoin } from "@/lib/bnbCoins";
import { atPrice } from "@/components/coin/CoinOrderForm";
import { play } from "@/lib/sound";
import { usePositions } from "@/hooks/usePositions";
import { closedTrades, pnlText, type ClosedTrade } from "@/lib/pnl";
import { ShareTrade } from "@/components/coin/ShareTrade";

const WORDS: Record<CoinOrderView["kind"], string> = { dip: "Buy the dip", rise: "Buy on the way up", takeProfit: "Take profit", stopLoss: "Stop loss", trailing: "Trailing stop", timed: "Timed sell" };
const CHAIN_NAME: Record<CoinOrderView["chain"], string> = { solana: "Solana", bsc: "BNB Chain", base: "Base", robinhood: "Robinhood Chain" };
const SEEN_KEY = "crux-order-activity-seen";
/** On a first visit, what already happened in the last day is still shown (then only what's new). */
const FIRST_LOOK_MS = 86_400_000;

const readSeen = () => {
  try {
    const v = Number(localStorage.getItem(SEEN_KEY));
    return Number.isFinite(v) && v > 0 ? v : Date.now() - FIRST_LOOK_MS;
  } catch {
    return Date.now() - FIRST_LOOK_MS;
  }
};

const explorer = (o: CoinOrderView) =>
  o.tx ? (o.chain === "solana" ? `https://solscan.io/tx/${o.tx}` : o.chain === "bsc" ? `https://bscscan.com/tx/${o.tx}` : `https://basescan.org/tx/${o.tx}`) : undefined;

/**
 * What an order did, in one plain line (and why, when the price ran straight through a stop). Prices read as market cap
 * ("at $36.1K MC") when the coin's supply is known; a sell also says where it was bought (founder 2026-12-06: "show at
 * what mc it bought and sold"). Pure.
 */
export function activityLine(
  o: Pick<CoinOrderView, "kind" | "status" | "symbol" | "amount" | "firedPrice" | "trigger" | "error">,
  supply?: number,
  boughtPrice?: number,
): string {
  const sym = `$${o.symbol}`;
  if (o.status === "failed") return `${WORDS[o.kind]} on ${sym} didn't go through: ${o.error ?? "open the coin to see why."}`;
  const at = o.firedPrice ? ` at ${atPrice(o.firedPrice, supply)}` : "";
  if (o.kind === "dip" || o.kind === "rise") return `${WORDS[o.kind]} bought ${sym}${at}.`;
  const what = o.amount === "all" ? `all your ${sym}` : `some of your ${sym}`;
  const bought = boughtPrice ? ` (bought at ${atPrice(boughtPrice, supply)})` : "";
  // A stop that filled far under its trigger: the price fell through it in one go (often a rug: the pool was emptied).
  const crashed = o.kind === "stopLoss" && o.trigger && o.firedPrice !== undefined && o.firedPrice < o.trigger * 0.5;
  return `${WORDS[o.kind]} sold ${what}${at}${bought}.${crashed ? " The price collapsed in seconds, past your stop: its pool was likely emptied (a rug)." : ""}`;
}

/** What a server scan did, in one plain line. Pure. */
export function scanLine(s: Pick<ServerScan, "status" | "coin" | "bought" | "rule" | "exits" | "error">, supply?: number): string {
  const sym = s.coin ? `$${s.coin.symbol}` : "a coin";
  if (s.status === "bought") return `Your scan bought $${s.bought?.usd ?? s.rule.usd} of ${sym}${s.bought ? ` at ${atPrice(s.bought.price, supply)}` : ""}.${s.exits?.length ? ` Then: ${s.exits.join(", ")}.` : ""}`;
  if (s.status === "failed") return `Your scan stopped: ${s.error ?? "its buy didn't go through"}.`;
  return "Your scan ended: no coin passed your rules and the safety checks, so nothing was bought.";
}

/**
 * Every trade Crux made for the login while it wasn't looking (price orders and timed sells fill with the page closed):
 * a card in the corner on any page, until dismissed (founder 2026-11-29: "it happened and I had no clue, nor was it in
 * my portfolio"). Read every 20 s; what was shown is remembered in this browser.
 */
export function OrderActivity() {
  const crux = useCruxAccount();
  const { getAccessToken } = usePrivy();
  const [seenAt, setSeenAt] = useState(readSeen);
  const q = useQuery({
    queryKey: ["order-activity", crux.owner],
    enabled: crux.loggedIn && !IS_TESTNET,
    refetchInterval: 20_000,
    queryFn: async () => {
      const token = await getAccessToken();
      if (!token) return [];
      return (await relay<{ orders: CoinOrderView[] }>("/v1/coin-orders/list", { token })).orders;
    },
  });
  // Scans Crux's server ran (scans.ts): what one bought, or that it ended or stopped without buying.
  const scansQ = useQuery({
    queryKey: ["scan-activity", crux.owner],
    enabled: crux.loggedIn && !IS_TESTNET,
    refetchInterval: 20_000,
    queryFn: async () => {
      const token = await getAccessToken();
      if (!token) return [];
      return (await relay<{ scans: ServerScan[] }>("/v1/scans/list", { token }).catch(() => ({ scans: [] as ServerScan[] }))).scans;
    },
  });
  // Sound (only when the user turned it on): a chime for a take profit that sells, a tick for a buy that fills, for
  // orders that fill while the page is open (not ones already done when it loaded). A loss makes no sound.
  const heard = useRef<number | null>(null);
  useEffect(() => {
    if (!q.data) return;
    const newest = Math.max(0, ...q.data.filter((o) => o.status === "filled").map((o) => o.firedAt ?? 0));
    if (heard.current === null) {
      heard.current = newest;
      return;
    }
    const landed = q.data.filter((o) => o.status === "filled" && (o.firedAt ?? 0) > heard.current!);
    heard.current = Math.max(heard.current, newest);
    if (landed.some((o) => o.kind === "takeProfit")) play("chime");
    else if (landed.some((o) => o.kind === "dip" || o.kind === "rise")) play("tick");
  }, [q.data]);
  // A take profit that sold: its result, from the closed trade it ended (sold within 10 minutes of the order), so the
  // message shows the win and can be shared.
  const { positions, closed } = usePositions();
  const roundTrips = closedTrades(positions, closed);
  const resultOf = (o: CoinOrderView): ClosedTrade | undefined =>
    o.kind === "takeProfit" && o.status === "filled" && o.firedAt
      ? roundTrips.find((c) => c.chain === o.chain && c.coin.toLowerCase() === o.coin.toLowerCase() && Math.abs(c.at - o.firedAt!) < 600_000 && c.pnl.usd > 0)
      : undefined;
  const fresh = (q.data ?? []).filter((o) => (o.status === "filled" || o.status === "failed") && (o.firedAt ?? 0) > seenAt).slice(0, 4);
  const scans = (scansQ.data ?? []).filter((s) => (s.status === "bought" || s.status === "expired" || s.status === "failed") && (s.endedAt ?? 0) > seenAt).slice(0, 3);
  // Each coin's supply (its market cap over its price), so prices read as market cap like the chart. Supply doesn't move
  // with the price, so today's supply gives the market cap at the fill.
  const coins = [
    ...fresh.filter((o) => o.status === "filled").map((o) => ({ chain: o.chain as string, coin: o.coin })),
    ...scans.flatMap((x) => (x.status === "bought" && x.coin ? [{ chain: x.coin.chain === "bnb" ? "bsc" : x.coin.chain, coin: x.coin.address }] : [])),
  ];
  const supplies = useQuery({
    queryKey: ["order-activity-supply", coins.map((c) => `${c.chain}:${c.coin}`).sort().join()],
    enabled: coins.length > 0,
    staleTime: 300_000,
    queryFn: async () => {
      const out = new Map<string, number>();
      const sol = [...new Set(coins.filter((c) => c.chain === "solana").map((c) => c.coin))];
      const evm = [...new Map(coins.filter((c) => c.chain !== "solana").map((c) => [`${c.chain}:${c.coin.toLowerCase()}`, c])).values()];
      const put = (chain: string, coin: string, mcap?: number, price?: number) => {
        if (mcap && price) out.set(`${chain}:${coin.toLowerCase()}`, mcap / price);
      };
      await Promise.all([
        sol.length ? solanaCoins(sol).then((l) => l.forEach((f) => put("solana", f.mint, f.mcap, f.price))).catch(() => undefined) : undefined,
        ...evm.map((c) => bnbCoin(c.coin, c.chain as "bsc" | "base" | "robinhood").then((f) => put(c.chain, c.coin, f?.mcap, f?.price)).catch(() => undefined)),
      ]);
      return out;
    },
  });
  const supplyOf = (chain: string, coin: string) => supplies.data?.get(`${chain}:${coin.toLowerCase()}`);
  // Where a sell's coins were bought: the dip buy it waited on.
  const boughtAt = (o: CoinOrderView) => (o.after ? (q.data ?? []).find((d) => d.id === o.after)?.firedPrice : undefined);
  if (fresh.length + scans.length === 0) return null;
  const dismiss = () => {
    // Seen up to the newest trade shown (a later one still shows).
    const at = Math.max(...fresh.map((o) => o.firedAt ?? 0), ...scans.map((s) => s.endedAt ?? 0));
    try {
      localStorage.setItem(SEEN_KEY, String(at));
    } catch {
      // Private window: dismissed for this visit only.
    }
    setSeenAt(at);
  };
  return (
    <div
      role="status"
      aria-live="polite"
      // Gold-edged when a take profit sold at +50% or more.
      className={`fixed bottom-4 left-4 z-50 w-[min(380px,calc(100vw-32px))] rounded-xl border bg-panel p-4 ${fresh.some((o) => (resultOf(o)?.pnl.pct ?? 0) >= 50) ? "border-gold/60 shadow-[0_0_24px_rgba(255,184,0,0.15)]" : "border-line-2 shadow-[0_20px_60px_-20px_rgba(0,0,0,0.9)]"}`}
    >
      <p className="text-[10.5px] uppercase tracking-[0.14em] text-dim">{fresh.length + scans.length === 1 ? "While you were away" : `${fresh.length + scans.length} things Crux did for you`}</p>
      <ul className="mt-2 space-y-2 text-[13px] text-chrome">
        {scans.map((s) => (
          <li key={s.id}>
            <span className={s.status === "bought" ? "text-up" : s.status === "failed" ? "text-down" : ""}>{scanLine(s, s.coin ? supplyOf(s.coin.chain === "bnb" ? "bsc" : s.coin.chain, s.coin.address) : undefined)}</span>
            {s.endedAt && <span className="text-dim"> · {new Date(s.endedAt).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}</span>}
          </li>
        ))}
        {fresh.map((o) => (
          <li key={o.id}>
            <span className={o.status === "failed" ? "text-down" : o.kind === "dip" ? "text-up" : ""}>{activityLine(o, supplyOf(o.chain, o.coin), boughtAt(o))}</span>
            {resultOf(o) && <span className={`ml-1.5 font-mono ${resultOf(o)!.pnl.pct >= 50 ? "text-gold" : "text-up"}`}>{pnlText(resultOf(o)!.pnl)}</span>}
            {o.firedAt && <span className="text-dim"> · {new Date(o.firedAt).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}</span>}
            {explorer(o) && (
              <a href={explorer(o)} target="_blank" rel="noreferrer" className="ml-1.5 text-[12px] text-muted underline">
                receipt
              </a>
            )}
            {resultOf(o) && (
              <ShareTrade
                className="ml-2 inline-flex align-middle"
                card={{ symbol: o.symbol, chain: CHAIN_NAME[o.chain], title: "Take profit hit", pnl: resultOf(o)!.pnl, facts: [["Paid", `$${resultOf(o)!.paidUsd.toFixed(2)}`], ["Got back", `$${resultOf(o)!.gotUsd.toFixed(2)}`]], at: resultOf(o)!.at }}
              />
            )}
          </li>
        ))}
      </ul>
      <div className="mt-3 flex items-center gap-3 text-[12.5px]">
        <Link href="/portfolio#closed" onClick={dismiss} className="text-signal underline">
          See your closed trades
        </Link>
        <button type="button" onClick={dismiss} className="text-muted underline hover:text-chrome">
          Got it
        </button>
      </div>
    </div>
  );
}
