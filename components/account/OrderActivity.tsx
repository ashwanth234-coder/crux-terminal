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
const CHAIN_NAME: Record<CoinOrderView["chain"], string> = { solana: "Solana", bsc: "BNB Chain", base: "Base", robinhood: "Robinhood Chain", elysium: "Elysium" };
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

/**
 * The profit or loss a row shows, green or red (founder 2026-12-06): a sell's result from the trade it closed (else its
 * price against where its coins were bought), a buy's move since it bought. Pure.
 */
export function moveOf(a: { sold: boolean; fill?: number; bought?: number; now?: number; closed?: { usd: number; pct: number } }): { text: string; pct: number; since?: boolean } | undefined {
  const pct = (x: number, y: number) => (x / y - 1) * 100;
  const signed = (v: number) => `${v >= 0 ? "+" : "−"}${Math.abs(v).toFixed(1)}%`;
  if (a.sold) {
    if (a.closed) return { text: pnlText(a.closed), pct: a.closed.pct };
    if (a.fill && a.bought) return { text: signed(pct(a.fill, a.bought)), pct: pct(a.fill, a.bought) };
    return undefined;
  }
  if (a.fill && a.now) return { text: signed(pct(a.now, a.fill)), pct: pct(a.now, a.fill), since: true };
  return undefined;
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
  // A sell's result, from the closed trade it ended (sold within 10 minutes of the order): shown in green or red, and a
  // win can be shared.
  const { positions, closed } = usePositions();
  const roundTrips = closedTrades(positions, closed);
  const isBuy = (o: CoinOrderView) => o.kind === "dip" || o.kind === "rise";
  const resultOf = (o: CoinOrderView): ClosedTrade | undefined =>
    !isBuy(o) && o.status === "filled" && o.firedAt
      ? roundTrips.find((c) => c.chain === o.chain && c.coin.toLowerCase() === o.coin.toLowerCase() && Math.abs(c.at - o.firedAt!) < 600_000)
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
      const out = new Map<string, { supply: number; price: number }>();
      const sol = [...new Set(coins.filter((c) => c.chain === "solana").map((c) => c.coin))];
      const evm = [...new Map(coins.filter((c) => c.chain !== "solana").map((c) => [`${c.chain}:${c.coin.toLowerCase()}`, c])).values()];
      const put = (chain: string, coin: string, mcap?: number, price?: number) => {
        if (mcap && price) out.set(`${chain}:${coin.toLowerCase()}`, { supply: mcap / price, price });
      };
      await Promise.all([
        sol.length ? solanaCoins(sol).then((l) => l.forEach((f) => put("solana", f.mint, f.mcap, f.price))).catch(() => undefined) : undefined,
        ...evm.map((c) => bnbCoin(c.coin, c.chain as "bsc" | "base" | "robinhood").then((f) => put(c.chain, c.coin, f?.mcap, f?.price)).catch(() => undefined)),
      ]);
      return out;
    },
  });
  const factsOf = (chain: string, coin: string) => supplies.data?.get(`${chain}:${coin.toLowerCase()}`);
  const supplyOf = (chain: string, coin: string) => factsOf(chain, coin)?.supply;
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
      // Gold-edged when a sell closed at +50% or more.
      className={`fixed bottom-4 left-4 z-50 w-[min(400px,calc(100vw-32px))] rounded-xl border bg-panel p-4 ${fresh.some((o) => (resultOf(o)?.pnl.pct ?? 0) >= 50) ? "border-gold/60 shadow-[0_0_24px_rgba(255,184,0,0.15)]" : "border-line-2 shadow-[0_20px_60px_-20px_rgba(0,0,0,0.9)]"}`}
    >
      <p className="text-[10.5px] uppercase tracking-[0.14em] text-dim">{fresh.length + scans.length === 1 ? "While you were away" : `${fresh.length + scans.length} things Crux did for you`}</p>
      <ul className="mt-2.5 space-y-2 text-[13px] text-chrome">
        {scans.map((s) => {
          const f = s.coin ? factsOf(s.coin.chain === "bnb" ? "bsc" : s.coin.chain, s.coin.address) : undefined;
          const move = s.status === "bought" ? moveOf({ sold: false, fill: s.bought?.price, now: f?.price }) : undefined;
          return (
            <Row key={s.id} text={scanLine(s, f?.supply)} failed={s.status === "failed"} move={move} at={s.endedAt} />
          );
        })}
        {fresh.map((o) => {
          const won = resultOf(o);
          const move = o.status === "filled" ? moveOf({ sold: !isBuy(o), fill: o.firedPrice, bought: boughtAt(o), now: factsOf(o.chain, o.coin)?.price, closed: won?.pnl }) : undefined;
          return (
            <Row key={o.id} text={activityLine(o, supplyOf(o.chain, o.coin), boughtAt(o))} failed={o.status === "failed"} move={move} at={o.firedAt} receipt={explorer(o)}>
              {won && won.pnl.usd > 0 && (
                <ShareTrade
                  className="inline-flex align-middle"
                  card={{ symbol: o.symbol, chain: CHAIN_NAME[o.chain], title: o.kind === "takeProfit" ? "Take profit hit" : `${WORDS[o.kind]} sold in profit`, pnl: won.pnl, facts: [["Paid", `$${won.paidUsd.toFixed(2)}`], ["Got back", `$${won.gotUsd.toFixed(2)}`]], at: won.at }}
                />
              )}
            </Row>
          );
        })}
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

/** One thing Crux did: the line, its profit or loss (green / red), then when, the receipt and sharing. */
export function Row({ text, failed, move, at, receipt, children }: { text: string; failed?: boolean; move?: { text: string; pct: number; since?: boolean }; at?: number; receipt?: string; children?: React.ReactNode }) {
  const tone = !move || Math.abs(move.pct) < 0.05 ? "bg-white/[0.04] text-muted" : move.pct > 0 ? (move.pct >= 50 && !move.since ? "bg-gold/10 text-gold" : "bg-up/10 text-up") : "bg-down/10 text-down";
  return (
    <li className={`rounded-lg border px-3 py-2.5 ${failed ? "border-down/30 bg-down/[0.04]" : "border-line bg-white/[0.02]"}`}>
      <div className="flex items-start justify-between gap-3">
        <p className={`leading-snug ${failed ? "text-down" : ""}`}>{text}</p>
        {move && (
          <span className={`mt-px shrink-0 rounded-md px-1.5 py-0.5 text-right font-mono text-[12px] tabular-nums ${tone}`}>
            {move.text}
            {move.since && <span className="block text-[9.5px] uppercase tracking-[0.1em] opacity-70">since buy</span>}
          </span>
        )}
      </div>
      {(at || receipt || children) && (
        <div className="mt-1.5 flex items-center gap-2 text-[11.5px] text-dim">
          {at && <span>{new Date(at).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}</span>}
          {receipt && (
            <a href={receipt} target="_blank" rel="noreferrer" className="text-muted underline hover:text-chrome">
              receipt
            </a>
          )}
          {children}
        </div>
      )}
    </li>
  );
}
