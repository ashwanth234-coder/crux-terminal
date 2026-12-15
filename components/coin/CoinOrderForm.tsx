"use client";

import { useEffect, useState } from "react";
import { setChartDrafts, type DraftLine } from "@/lib/chartEntry";
import { useCashMove, type CashChain } from "@/hooks/useCashMove";
import { buttonClass } from "@/components/ui/Button";
import { useCoinOrders, type CoinOrderKind, type CoinOrderView } from "@/hooks/useCoinOrders";
import { useTradeSettings } from "@/hooks/useTradeSettings";
import { fmtCompact, fmtPrice } from "@/lib/solanaCoins";
import { useCoinSupply, useLivePrice } from "@/components/coin/livePriceContext";
import { usePositions } from "@/hooks/usePositions";
import { ExitTrackBar, exitsOf } from "@/components/portfolio/ExitTrackBar";

/**
 * A price as the chart shows it: the coin's market cap at that price ("$87.4K MC") when its supply is known, else the
 * price per coin (founder 2026-12-01: "display in MC, the price is too difficult to understand").
 */
export const atPrice = (p: number, supply?: number) => (supply ? `${fmtCompact(p * supply)} MC` : fmtPrice(p));
/** "87.4k", "1.2m", "90000": a market cap typed in, or null. */
const parseCap = (s: string) => {
  const m = s.trim().replace(/[$,\s]/g, "").match(/^(\d+(?:\.\d+)?)([kmb])?(?:mc)?$/i);
  if (!m) return null;
  const n = Number(m[1]) * (m[2] ? { k: 1e3, m: 1e6, b: 1e9 }[m[2].toLowerCase() as "k" | "m" | "b"] : 1);
  return n > 0 ? n : null;
};
const capText = (n: number) => Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 2 }).format(n);

export type OrderKind = "market" | CoinOrderKind | "bracket";

const KIND_WORDS: Record<CoinOrderKind, string> = { dip: "Buy the dip", rise: "Buy on the way up", takeProfit: "Take profit", stopLoss: "Stop loss", trailing: "Trailing stop", timed: "Timed sell" };
/**
 * The slider's range, in percent from the price now, and where it starts (founder 2026-12-01: a slider, with the line
 * on the chart, instead of fixed % buttons).
 */
const RANGE: Record<"dip" | "takeProfit" | "stopLoss", { min: number; max: number; start: number }> = {
  dip: { min: -90, max: -1, start: -20 },
  takeProfit: { min: 1, max: 500, start: 50 },
  stopLoss: { min: -90, max: -1, start: -20 },
};
const priceAt = (price: number, pct: number) => String(Number((price * (1 + pct / 100)).toPrecision(4)));
const TRAILS = [5, 10, 20, 30];

const parse = (s: string) => {
  const n = Number(s.replace(/[$,\s]/g, ""));
  return Number.isFinite(n) && n > 0 ? n : null;
};

/** One trigger: a slider (and the exact price, editable), shown on the chart as you move it. */
function Trigger({ label, value, onChange, price, range, tone, from = "from now" }: { label: string; value: string; onChange: (v: string) => void; price?: number; range: { min: number; max: number; start: number }; tone: "up" | "down"; from?: string }) {
  const supply = useCoinSupply();
  // What's being typed in the market-cap box (shown as typed until it leaves the box).
  const [typing, setTyping] = useState<string | null>(null);
  const v = parse(value);
  const away = v !== null && price ? ((v - price) / price) * 100 : null;
  // Starts on a sensible price, so the chart shows the line straight away.
  useEffect(() => {
    if (!value && price) onChange(priceAt(price, range.start));
  }, [value, price, range.start, onChange]);
  const slid = Math.min(range.max, Math.max(range.min, Math.round(away ?? range.start)));
  return (
    <div className="mt-3">
      <div className="flex items-center justify-between text-[12px] font-medium text-muted">
        <span>{label}</span>
        {away !== null && <span className={`font-mono normal-case tracking-normal ${away >= 0 ? "text-up" : "text-down"}`}>{`${away >= 0 ? "+" : ""}${away.toFixed(1)}% ${from}`}</span>}
      </div>
      <label className="mt-1.5 flex items-center gap-2 rounded-lg border border-line-2 px-3 py-2">
        <span className="font-mono text-[14px] text-dim">$</span>
        {supply ? (
          <>
            <input
              inputMode="decimal"
              value={typing ?? (v !== null ? capText(v * supply) : "")}
              onChange={(e) => {
                setTyping(e.target.value);
                const cap = parseCap(e.target.value);
                if (cap) onChange(String(Number((cap / supply).toPrecision(6))));
              }}
              onBlur={() => setTyping(null)}
              placeholder={price ? capText(price * supply) : "market cap"}
              aria-label={`${label}, as market cap`}
              className="w-full bg-transparent font-mono text-[15px] text-chrome outline-none"
            />
            <span className="font-mono text-[12px] text-dim">MC</span>
          </>
        ) : (
          <input inputMode="decimal" value={value} onChange={(e) => onChange(e.target.value.replace(/[^\d.e-]/g, ""))} placeholder={price ? fmtPrice(price).slice(1) : "price"} aria-label={label} className="w-full bg-transparent font-mono text-[15px] text-chrome outline-none" />
        )}
      </label>
      {supply && v !== null && <p className="mt-1 text-[10.5px] text-dim">{fmtPrice(v)} per coin</p>}
      {price !== undefined && (
        <input
          type="range"
          min={range.min}
          max={range.max}
          step={1}
          value={slid}
          onChange={(e) => {
            setTyping(null);
            onChange(priceAt(price, Number(e.target.value)));
          }}
          aria-label={`${label}: slide to set the price`}
          className={`mt-2.5 w-full cursor-pointer ${tone === "up" ? "accent-[#5cc08c]" : "accent-[#e5484d]"}`}
        />
      )}
    </div>
  );
}

/**
 * The ticket's standing orders for a Solana or BNB Chain coin: buy the dip, take profit, stop loss, trailing stop, or
 * take profit + stop loss together (whichever triggers first sells; the other closes). Crux watches the price every
 * couple of seconds and trades from your wallet when it triggers, with this page closed.
 */
export function CoinOrderForm({
  kind,
  chain,
  coin,
  symbol,
  price,
  held,
  decimals,
  cash,
  cashDecimals,
}: {
  kind: Exclude<OrderKind, "market">;
  chain: "solana" | "bsc" | "base" | "robinhood" | "elysium";
  coin: string;
  symbol: string;
  price?: number;
  held: bigint;
  decimals: number;
  cash: number | null;
  cashDecimals: number;
}) {
  const settings = useTradeSettings();
  const { place, orders } = useCoinOrders();
  const supply = useCoinSupply();
  const [trigger, setTrigger] = useState("");
  const [stop, setStop] = useState("");
  // A new kind starts its slider fresh (a dip price is no take-profit price).
  const [forKind, setForKind] = useState(kind);
  if (forKind !== kind) {
    setForKind(kind);
    setTrigger("");
    setStop("");
  }
  const [trail, setTrail] = useState(10);
  const [dollars, setDollars] = useState("");
  const [pct, setPct] = useState(100);
  // Buy the dip, then sell at a profit (founder 2026-12-01): on by default, +25% from the dip price.
  const [thenTp, setThenTp] = useState(true);
  const [tpPct, setTpPct] = useState(25);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const buying = kind === "dip";
  // Nothing held yet but a dip buy is waiting on this coin (founder 2026-12-01: "I set buy at dip for $1 but unable to
  // sell at profit, it says you hold no Froggie"): the exit waits on that dip buy and is counted from its price.
  const dip =
    !buying && held === BigInt(0)
      ? (orders ?? []).find((o) => o.chain === chain && o.coin.toLowerCase() === coin.toLowerCase() && o.kind === "dip" && o.status === "open" && o.trigger !== undefined)
      : undefined;
  const ref = dip?.trigger ?? price;
  const heldCoins = Number(held) / 10 ** decimals;
  const sellAmount = pct >= 100 ? "all" : ((held * BigInt(pct)) / BigInt(100)).toString();
  const usd = parse(dollars);
  const tp = parse(trigger);
  const sl = parse(stop);

  // The order on the chart while it's set up (cleared when this form closes or the kind changes).
  useEffect(() => {
    const lines: DraftLine[] = [];
    if (tp !== null) lines.push({ price: tp, kind: kind === "dip" ? "dip" : kind === "stopLoss" ? "stopLoss" : "takeProfit" });
    if (kind === "bracket" && sl !== null) lines.push({ price: sl, kind: "stopLoss" });
    if (kind === "dip" && thenTp && tp !== null) lines.push({ price: tp * (1 + tpPct / 100), kind: "takeProfit" });
    setChartDrafts(chain, coin, kind === "trailing" || kind === "timed" ? null : lines);
  }, [chain, coin, kind, tp, sl, thenTp, tpPct]);
  useEffect(() => () => setChartDrafts(chain, coin, null), [chain, coin]);

  // One balance (founder 2026-12-01: "why does it say more than cash ready?"): a dip order may spend cash from every
  // chain. What this chain lacks moves here when the order is placed, so it can buy later with the page closed.
  const moves = useCashMove();
  const cashChain: CashChain = chain === "bsc" ? "bnb" : chain;
  const walletsUsd = Object.values(moves.perChain).every((v) => v !== null)
    ? Object.values(moves.perChain).reduce<number>((x, v) => x + Number(v ?? BigInt(0)) / 1e6, 0)
    : cash;
  const spendable = moves.on ? walletsUsd : cash;
  const problem = buying
    ? usd === null
      ? "Enter how much to buy."
      : spendable !== null && usd > spendable
        ? `More than your cash ready ($${spendable.toFixed(2)}).`
        : tp === null
          ? "Pick the price to buy at."
          : price && tp >= price
            ? "A dip price is under the price now."
            : null
    : held === BigInt(0) && !dip
      ? `You hold no $${symbol} yet.`
      : dip && kind === "timed"
        ? "Set a timed sell once you hold the coin."
      : kind === "trailing"
        ? null
        : kind === "stopLoss"
          ? tp === null
            ? "Pick the stop price."
            : ref && tp >= ref
              ? dip ? "A stop is under the dip price." : "A stop is under the price now."
              : null
          : tp === null
            ? "Pick the take-profit price."
            : ref && tp <= ref
              ? dip ? "Take profit is over the dip price." : "Take profit is over the price now."
              : kind === "bracket" && (sl === null || (ref !== undefined && sl >= ref))
                ? dip ? "Pick a stop price under the dip price." : "Pick a stop price under the price now."
                : null;

  const submit = async () => {
    if (problem) return;
    setBusy(true);
    setNote(null);
    const base = { chain, coin, symbol, slippageBps: settings.standingSlippageBps };
    try {
      // Short on this chain: the rest moves here first (from one or several chains), then the order is placed.
      if (buying && moves.on && cash !== null && usd! > cash) await moves.ensure(cashChain, BigInt(Math.round(usd! * 1e6)));
      if (dip && dip.trigger) {
        // Waits on the dip buy: sells its share of what the dip bought, counted from the dip's fill.
        const linked = { ...base, after: dip.id, pct };
        const multiple = (p: number) => Math.max(1.0001, p / dip.trigger!);
        const dropPct = (p: number) => Math.min(99, Math.max(1, (1 - p / dip.trigger!) * 100));
        if (kind === "trailing") await place([{ ...linked, kind: "trailing", trailPct: trail }]);
        else if (kind === "bracket") {
          const group = crypto.randomUUID();
          await place([
            { ...linked, kind: "takeProfit", multiple: multiple(tp!), group },
            { ...linked, kind: "stopLoss", dropPct: dropPct(sl!), group },
          ]);
        } else if (kind === "stopLoss") await place([{ ...linked, kind: "stopLoss", dropPct: dropPct(tp!) }]);
        else await place([{ ...linked, kind: "takeProfit", multiple: multiple(tp!) }]);
        setNote({ ok: true, text: "Set. It starts when your dip buy fills, counted from the dip price. Crux does it, even with this page closed." });
        setTrigger("");
        setStop("");
        return;
      }
      if (buying) {
        const [dipId] = await place([{ ...base, kind: "dip", amount: BigInt(Math.round(usd! * 1e6)) * BigInt(10) ** BigInt(cashDecimals - 6) + "", trigger: tp! }]);
        // Its take profit waits on it: set from what the dip actually bought, at that price times the multiple.
        if (thenTp && dipId) await place([{ ...base, kind: "takeProfit", after: dipId, multiple: 1 + tpPct / 100, pct: 100 }]);
      }
      else if (kind === "trailing") await place([{ ...base, kind: "trailing", amount: sellAmount, trailPct: trail }]);
      else if (kind === "bracket") {
        const group = crypto.randomUUID();
        await place([
          { ...base, kind: "takeProfit", amount: sellAmount, trigger: tp!, group },
          { ...base, kind: "stopLoss", amount: sellAmount, trigger: sl!, group },
        ]);
      } else await place([{ ...base, kind, amount: sellAmount, trigger: tp! }]);
      setNote({ ok: true, text: buying && thenTp ? `Buy the dip placed, with its take profit at +${tpPct}% from the price it buys at. Crux does both, even with this page closed.` : "Order placed. Crux watches the price and trades for you, even with this page closed." });
      setTrigger("");
      setStop("");
    } catch (e) {
      setNote({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      {buying ? (
        <label className="mt-3 flex items-center gap-2 rounded-lg border border-line-2 px-3 py-2">
          <span className="font-mono text-[14px] text-dim">$</span>
          <input inputMode="decimal" value={dollars} onChange={(e) => setDollars(e.target.value.replace(/[^\d.]/g, ""))} placeholder="Amount to buy" aria-label="Amount to buy in dollars" className="w-full bg-transparent font-mono text-[15px] text-chrome outline-none" />
          <span className="font-mono text-[12px] text-dim">USD</span>
        </label>
      ) : (
        <div className="mt-3">
          <p className="text-[12px] font-medium text-muted">How much of your ${symbol}</p>
          <div className="mt-1.5 grid grid-cols-4 gap-1.5">
            {[25, 50, 75, 100].map((p) => (
              <button key={p} type="button" onClick={() => setPct(p)} className={`h-8 rounded-md border font-mono text-[12px] ${pct === p ? "border-down/70 text-down" : "border-line-2 text-muted hover:text-chrome"}`}>
                {p === 100 ? "All" : `${p}%`}
              </button>
            ))}
          </div>
          <p className="mt-1 text-[11px] text-dim">
            {dip && heldCoins === 0
              ? `Your dip buy at ${atPrice(dip.trigger!, supply)} hasn't filled yet: this waits for it and sells what it buys.`
              : heldCoins > 0 ? `${((heldCoins * pct) / 100).toLocaleString("en-US", { maximumFractionDigits: 2 })} $${symbol}${price ? ` · about $${((heldCoins * pct * price) / 100).toFixed(2)} now` : ""}` : `You hold no $${symbol} yet.`}
          </p>
        </div>
      )}

      {kind === "trailing" ? (
        <div className="mt-3">
          <p className="text-[12px] font-medium text-muted">Sell when it falls this far from its high</p>
          <div className="mt-1.5 grid grid-cols-4 gap-1.5">
            {TRAILS.map((t) => (
              <button key={t} type="button" onClick={() => setTrail(t)} className={`h-8 rounded-md border font-mono text-[12px] ${trail === t ? "border-down/70 text-down" : "border-line-2 text-muted hover:text-chrome"}`}>
                {t}%
              </button>
            ))}
          </div>
          {price && <p className="mt-1 text-[11px] text-dim">Right now that&rsquo;s {atPrice(price * (1 - trail / 100), supply)}; it rises as the price makes new highs.</p>}
        </div>
      ) : (
        <Trigger
          label={kind === "dip" ? "Buy when the price falls to" : kind === "stopLoss" ? "Sell if the price falls to" : "Sell when the price reaches"}
          value={trigger}
          onChange={setTrigger}
          price={ref}
          from={dip ? "from the dip price" : undefined}
          range={RANGE[kind === "bracket" || kind === "timed" || kind === "rise" ? "takeProfit" : kind]}
          tone={kind === "takeProfit" || kind === "bracket" ? "up" : "down"}
        />
      )}
      {kind === "bracket" && <Trigger label="Or sell if it falls to" value={stop} onChange={setStop} price={ref} range={RANGE.stopLoss} tone="down" from={dip ? "from the dip price" : undefined} />}
      {buying && (
        <div className="mt-3 rounded-lg border border-line-2 px-3 py-2.5">
          <label className="flex cursor-pointer items-center gap-2 text-[12.5px] text-chrome">
            <input type="checkbox" checked={thenTp} onChange={(e) => setThenTp(e.target.checked)} className="accent-[#5cc08c]" />
            Then sell it all at a profit
          </label>
          {thenTp && (
            <>
              <div className="mt-2 flex items-center justify-between text-[12px] font-medium text-muted">
                <span>Sell when it&rsquo;s up</span>
                <span className="font-mono normal-case tracking-normal text-up">
                  +{tpPct}% from the dip price{tp ? ` · ${atPrice(tp * (1 + tpPct / 100), supply)}` : ""}
                </span>
              </div>
              <input
                type="range"
                min={5}
                max={500}
                step={1}
                value={tpPct}
                onChange={(e) => setTpPct(Number(e.target.value))}
                aria-label="Take profit after the dip buy: slide to set how far up"
                className="mt-2 w-full cursor-pointer accent-[#5cc08c]"
              />
              <p className="mt-1 text-[11px] text-dim">Set when the dip buy fills, from the price it actually bought at. Crux sells it for you, even with this page closed.</p>
            </>
          )}
        </div>
      )}

      <button
        type="button"
        disabled={busy || problem !== null}
        onClick={() => void submit()}
        className={`${buttonClass("primary", "md", "rounded-lg")} mt-3 w-full ${buying ? "" : "!bg-down !text-void hover:!bg-down/90"}`}
      >
        {busy ? "Placing…" : kind === "bracket" ? "Place take profit + stop loss" : `Place ${KIND_WORDS[kind].toLowerCase()}`}
      </button>
      {problem && !busy && (trigger || dollars || stop) && <p className="mt-2 text-[12px] text-down">{problem}</p>}
      {note && <p className={`mt-2 text-[12px] leading-snug ${note.ok ? "text-up" : "text-down"}`}>{note.text}</p>}
      <p className="mt-2 text-[11px] leading-snug text-dim">Fills within your order slippage ({(settings.standingSlippageBps / 100).toFixed(0)}%, in the gear). Orders last 30 days.</p>
    </div>
  );
}

/** This coin's orders: open ones with Cancel, then the last few that filled, failed or closed. */
export function CoinOrderList({ coin, decimals, cashDecimals }: { coin: string; decimals: number; cashDecimals: number }) {
  const { orders, cancel } = useCoinOrders();
  const supply = useCoinSupply();
  const price = useLivePrice();
  const { entryOf } = usePositions();
  const [past, setPast] = useState(false);
  const mine = (orders ?? []).filter((o) => o.coin.toLowerCase() === coin.toLowerCase());
  if (mine.length === 0) return null;
  // The live take profit / stop loss track, from what the login paid (when Crux recorded the buy).
  const chain = mine[0].chain;
  const exits = exitsOf(orders ?? undefined, chain, mine[0].coin);
  const entry = entryOf(chain, mine[0].coin, decimals);
  const live = (o: CoinOrderView) => o.status === "open" || o.status === "firing" || o.status === "waiting";
  const open = mine.filter(live);
  // Fills stay in view; cancelled and failed ones fold under "Past orders" (founder 2026-12-03: the list was noise).
  const ended = mine.filter((o) => !live(o));
  const filled = ended.filter((o) => o.status === "filled").slice(0, 2);
  const rest = ended.filter((o) => o.status !== "filled").slice(0, 6);
  const done = [...filled, ...(past ? rest : [])];
  const what = (o: CoinOrderView) =>
    o.kind === "dip"
      ? `$${(Number(BigInt(o.amount)) / 10 ** cashDecimals).toFixed(2)}`
      : o.amount === "all" || o.status === "waiting"
        ? `all $${o.symbol}`
        : `${(Number(BigInt(o.amount)) / 10 ** decimals).toLocaleString("en-US", { maximumFractionDigits: 2 })} $${o.symbol}`;
  const at = (o: CoinOrderView) =>
    o.status === "waiting"
      ? "once the dip buy fills (counted from the dip price)"
      : o.kind === "timed"
        ? `at ${new Date(o.fireAt ?? 0).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}`
        : o.kind === "trailing"
          ? `${o.trailPct}% under the high${o.peak ? ` (${atPrice(o.peak * (1 - (o.trailPct ?? 0) / 100), supply)} now)` : ""}`
          : `at ${atPrice(o.trigger ?? 0, supply)}`;
  return (
    <section className="mt-3 rounded-xl border border-line bg-panel p-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[12.5px] font-medium text-chrome">
          Your orders{open.length > 0 && <span className="ml-1.5 font-mono text-[11px] text-up">{open.length} open</span>}
        </p>
        {rest.length > 0 && (
          <button type="button" onClick={() => setPast((v) => !v)} className="text-[11.5px] text-dim underline decoration-line-2 hover:text-chrome">
            {past ? "Hide past orders" : `Past orders (${rest.length})`}
          </button>
        )}
      </div>
      <ExitTrackBar className="mt-3" entry={entry} price={price} {...exits} />
      <ul className="mt-2 flex flex-col gap-2">
        {open.map((o) => (
          <li key={o.id} className="flex items-start justify-between gap-2 text-[12px]">
            <span className="text-muted">
              <span className={o.kind === "dip" ? "text-up" : "text-down"}>{KIND_WORDS[o.kind]}</span> {what(o)} {at(o)}
              {o.group && <span className="text-dim"> · paired</span>}
              {o.status === "firing" && <span className="text-signal"> · trading now…</span>}
            </span>
            {(o.status === "open" || o.status === "waiting") && (
              <button type="button" onClick={() => void cancel(o.group ? open.filter((x) => x.group === o.group).map((x) => x.id) : [o.id])} className="shrink-0 text-[11.5px] text-dim underline decoration-line-2 hover:text-chrome">
                Cancel
              </button>
            )}
          </li>
        ))}
        {open.length === 0 && done.length === 0 && <li className="text-[12px] text-dim">No open orders on this coin.</li>}
        {done.map((o) => (
          <li key={o.id} className="text-[11.5px] text-dim">
            {KIND_WORDS[o.kind]} {what(o)} ·{" "}
            {o.status === "filled" ? (
              <span className="text-up">filled{o.firedPrice ? ` at ${atPrice(o.firedPrice, supply)}` : ""}</span>
            ) : o.status === "failed" ? (
              <span className="text-down">didn&rsquo;t go through{o.error ? `: ${o.error}` : ""}</span>
            ) : (
              o.status
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
