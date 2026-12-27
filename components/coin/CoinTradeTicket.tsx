"use client";

import { startTransition, useContext, useEffect, useState, type ReactNode } from "react";
import { useCashMove, type CashChain } from "@/hooks/useCashMove";
import { IS_TESTNET } from "@/lib/network";
import { buttonClass } from "@/components/ui/Button";
import { TradeSettingsButton } from "@/components/pro/TradeSettingsButton";
import { Menu } from "@/components/ui/Menu";
import { CoinOrderForm, CoinOrderList, type OrderKind } from "@/components/coin/CoinOrderForm";
import { useCruxAccount } from "@/hooks/useCruxAccount";
import { useSolanaTrading } from "@/hooks/useSolanaTrading";
import { useBnbTrading, useChainLive, useWalletTrading } from "@/hooks/useBnbTrading";
import { useCreatorAlert } from "@/hooks/useCreatorAlert";
import { slippageFor, useTradeSettings } from "@/hooks/useTradeSettings";
import { fmtPrice, solanaFeeText, SOLANA_MAJORS } from "@/lib/solanaCoins";
import { bnbFeeText } from "@/lib/bnbCoins";
import { usePositions } from "@/hooks/usePositions";
import { useBuyCheck } from "@/hooks/useBuyCheck";
import { useEarlyFee } from "@/hooks/useEarlyFee";
import { buyClear, type BuyCheck } from "@/lib/buySafety";
import { pnlOf, pnlText } from "@/lib/pnl";
import { ShareTrade } from "@/components/coin/ShareTrade";
import { setChartEntry } from "@/lib/chartEntry";
import { useCoinSupply, useLivePrice } from "@/components/coin/livePriceContext";
import { usePhone } from "@/hooks/usePhone";
import { cruxFeeUsd } from "@/lib/cruxFee";
import { SlideToTrade } from "@/components/coin/SlideToTrade";
import { FilledSheet } from "@/components/coin/FilledSheet";
import { FillMark } from "@/components/ui/FillMark";
import { TradeSheetAsk } from "@/components/coin/tradeSheet";
import { atPrice } from "@/components/coin/CoinOrderForm";

type Side = "buy" | "sell";
const usd = (n: number) => `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const coins = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: n >= 1_000 ? 0 : n >= 1 ? 2 : 6 });

/** What a chain gives the ticket: cash, the bag, and how to prepare and send a trade. */
type Venue = {
  chain: "solana" | "bsc" | "base" | "robinhood" | "elysium";
  coin: string;
  /** The cash a limit buy spends (it trades with no page open, from this chain's own cash), and its decimals. */
  orderCash: number | null;
  cashDecimals: number;
  symbol: string;
  price?: number;
  /** Dollars ready to buy with (null while reading). */
  cash: number | null;
  /** The bag, in the coin's base units, and its decimals. */
  held: bigint;
  decimals: number;
  /** What the bag cost per whole coin, on average (positions), when Crux recorded the buys. */
  entry?: number;
  /** The coin's buy check (lib/buySafety): null while it's read. Every buy waits for it and goes through it. */
  check: BuyCheck | null;
  busy: boolean;
  prepare: (side: Side, amount: bigint | "all", slippageBps: number) => void;
  /** acceptEarlyBps: the early fee the buyer accepted (a Crux V4 coin inside its window). */
  buy: (dollars: number, slippageBps: number, acceptEarlyBps?: number) => void;
  sell: (amount: bigint | "all", slippageBps: number) => void;
  /** Turbo, the creator alert: what only this chain has. */
  extras?: ReactNode;
  /** A Crux V4 coin's early fee while its window is on: shown before any buy, and ticked before one. */
  early?: { bps: number; text: string } | null;
  /** The early fee is still being read: buys wait for it. */
  earlyLoading?: boolean;
  footnote: string;
  /** Crux's rate on this coin in basis points (50 when left out). */
  feeBps?: number;
  status: ReactNode;
};

/**
 * The pro Buy / Sell ticket for a coin on any chain, as on a Crux launch: Buy and Sell tabs, the four instant sizes
 * (set in the gear: dollars to buy, shares of the bag to sell, slippage, one-click on or off), an amount box with what
 * it gets, and the result. Pointing at a button prepares that exact trade on the server, so the click only sends it.
 */
function Ticket(props: Venue) {
  // Live: the coin page's latest-trade price (CoinTerminal), so what you hold and its profit move with every trade.
  const live = useLivePrice();
  const v = live !== undefined ? { ...props, price: live } : props;
  // The buy check: a trap is refused; warning signs are shown and must be accepted once ("Buy anyway").
  const [accepted, setAccepted] = useState(false);
  const [gate, setGate] = useState<{ run: () => void } | null>(null);
  const [gateNote, setGateNote] = useState<string | null>(null);
  // A Crux V4 coin's early fee: the buyer ticks it before any buy while it's on (nobody pays 40% by surprise).
  const [earlyOk, setEarlyOk] = useState(false);
  const earlyBlocked = !!v.earlyLoading || (!!v.early && !earlyOk);
  // oneClick: a one-click quick buy goes straight through on warning signs (founder 2026-12-11: "dont bring this when
  // i click immediate buy"); the signs stay listed under the button, and a coin that can't be sold is still refused.
  const safeBuy = (dollars: number, slippageBps: number, oneClick = false) => {
    setGateNote(null);
    if (v.earlyLoading) return setGateNote("Reading this coin's launch rules first… try again in a second.");
    if (v.early && !earlyOk) return setGateNote("Check the early fee box first.");
    const ae = v.early?.bps;
    if (v.check === null) return setGateNote("Checking this coin's safety first… try again in a second.");
    if (v.check.blocks.length > 0) return setGate({ run: () => undefined });
    if (oneClick || buyClear(v.check, accepted)) return v.buy(dollars, slippageBps, ae);
    setGate({ run: () => v.buy(dollars, slippageBps, ae) });
  };
  const settings = useTradeSettings();
  const [side, setSide] = useState<Side>("buy");
  const [shownSide, setShownSide] = useState<Side>("buy");
  const [amount, setAmount] = useState("");
  const [orderType, setOrderType] = useState<OrderKind>("market");
  const bps = slippageFor(settings, side);
  const scale = 10 ** v.decimals;
  const heldCoins = Number(v.held) / scale;
  const heldUsd = v.price !== undefined ? heldCoins * v.price : null;
  const n = Number(amount) || 0;
  // The chart's "Avg entry" line while you hold the coin (lib/chartEntry).
  const chartEntry = heldCoins > 0 && v.entry !== undefined ? v.entry : null;
  useEffect(() => {
    setChartEntry(v.chain, v.coin, chartEntry);
    return () => setChartEntry(v.chain, v.coin, null);
  }, [v.chain, v.coin, chartEntry]);
  // Buy: the box is dollars. Sell: coins (Max fills the whole bag, sold as "all" so nothing is left behind).
  const sellAll = side === "sell" && n > 0 && n >= heldCoins;
  const sellUnits = side === "sell" && n > 0 ? (sellAll ? ("all" as const) : BigInt(Math.floor(n * scale))) : null;
  // Inside a Crux V4 coin's window the early fee comes off what a buy gets.
  const slip = 1 - bps / 10_000;
  const afterEarly = side === "buy" && v.early ? 1 - v.early.bps / 10_000 : 1;
  const estimate =
    n <= 0 || v.price === undefined || v.price <= 0
      ? null
      : side === "buy"
        ? `≈ ${coins((n / v.price) * afterEarly)} $${v.symbol} · min ${coins((n / v.price) * afterEarly * slip)}`
        : `≈ ${usd(n * v.price)} · min ${usd(n * v.price * slip)}`;
  const tooMuch = side === "buy" ? v.cash !== null && n > v.cash + 1e-9 : n > heldCoins + 1e-12;
  const pct = (p: number): bigint | "all" => (p >= 100 ? "all" : (v.held * BigInt(Math.round(p * 100))) / BigInt(10_000));
  const instant = settings.instant;
  // Phones: the bar at the bottom of the coin page opened this on Buy or Sell.
  const phone = usePhone() === true;
  const ask = useContext(TradeSheetAsk);
  const [asked, setAsked] = useState(ask.n);
  if (ask.n !== asked) {
    setAsked(ask.n);
    setShownSide(ask.side);
    setSide(ask.side);
    setAmount("");
    setOrderType("market");
  }
  // What the trade is worth, Crux's fee on it and what comes back, before the price moves from the trade itself.
  const worth = side === "buy" ? n : v.price !== undefined ? n * v.price : null;
  const fee = worth !== null ? cruxFeeUsd(worth, v.feeBps ?? 50) : null;
  const getUsd = worth !== null && fee !== null ? (worth - fee) * afterEarly : null;
  const getText = getUsd === null || n <= 0 || !v.price ? null : side === "buy" ? `${coins(getUsd / v.price)} $${v.symbol}` : usd(getUsd);
  const ready = () => {
    if (n <= 0 || tooMuch) return;
    if (side === "buy") v.prepare("buy", BigInt(Math.round(n * 1e6)), bps);
    else if (sellUnits !== null) v.prepare("sell", sellUnits, bps);
  };
  const go = () => {
    if (side === "buy") safeBuy(n, bps);
    else if (sellUnits !== null) v.sell(sellUnits, bps);
  };

  const tabs = (
    <div className="tt-track relative flex gap-1 rounded-xl p-1 max-lg:rounded-full" role="tablist">
      {/* The picked side's colour slides across, so the switch reads as one control. */}
      <span aria-hidden="true" className={`absolute inset-y-1 left-1 w-[calc((100%-12px)/2)] rounded-lg transition-[translate,background-color] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none max-lg:rounded-full ${shownSide === "buy" ? "tt-tab-buy" : "tt-tab-sell translate-x-[calc(100%+4px)]"}`} />
      {(["buy", "sell"] as const).map((s) => (
        <button
          key={s}
          type="button"
          role="tab"
          aria-selected={shownSide === s}
          onClick={() => {
            if (s === shownSide) return;
            setShownSide(s);
            startTransition(() => {
              setSide(s);
              setAmount("");
              setOrderType("market");
            });
          }}
          className={`relative h-9 flex-1 rounded-lg text-[14px] max-lg:h-11 max-lg:rounded-full font-semibold transition-[color,background-color,border-color,transform,box-shadow] duration-150 ${shownSide === s ? "text-void" : "text-muted hover:text-chrome"}`}
        >
          {s === "buy" ? "Buy" : "Sell"}
        </button>
      ))}
    </div>
  );

  return (
    <>
    <section className="tt-panel @container relative min-w-0 rounded-2xl p-4 max-lg:px-0 max-lg:pt-1">
      {tabs}

      <Menu<OrderKind>
        className="mt-3"
        label="Order type"
        value={orderType}
        onChange={setOrderType}
        options={
          side === "buy"
            ? [
                { value: "market", label: "Market: buy now" },
                { value: "dip", label: "Buy the dip" },
              ]
            : [
                { value: "market", label: "Market: sell now" },
                { value: "takeProfit", label: "Take profit" },
                { value: "stopLoss", label: "Stop loss" },
                { value: "trailing", label: "Trailing stop" },
                { value: "bracket", label: "Take profit + stop loss" },
              ]
        }
      />

      {side === "buy" && v.early && (
        <label className="mt-3 flex items-start gap-2 rounded-lg border border-signal/60 px-3 py-2 text-[13px] text-signal">
          <input type="checkbox" className="mt-0.5" checked={earlyOk} onChange={(e) => setEarlyOk(e.target.checked)} aria-label="I accept the early fee" />
          <span>
            {v.early.text} <span className="text-chrome">I accept it.</span>
          </span>
        </label>
      )}

      {orderType !== "market" ? (
        <CoinOrderForm kind={orderType} chain={v.chain} coin={v.coin} symbol={v.symbol} price={v.price} held={v.held} decimals={v.decimals} cash={v.orderCash} cashDecimals={v.cashDecimals} />
      ) : phone ? (
      <>
        <label className="mt-6 flex items-baseline justify-center gap-1 text-chrome">
          {side === "buy" && <span className="text-[34px] font-medium text-dim">$</span>}
          <input
            inputMode="decimal"
            value={amount}
            onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ""))}
            placeholder="0"
            aria-label={side === "buy" ? "Amount in dollars" : `Amount of $${v.symbol}`}
            style={{ width: `${Math.max(1, amount.length) + 0.4}ch` }}
            className={`min-w-0 max-w-[80vw] bg-transparent font-medium leading-none tracking-[-0.045em] outline-none placeholder:text-dim ${amount.length > 9 ? "text-[34px]" : "text-[60px]"}`}
          />
        </label>
        <p className="mt-2 text-center text-[15px] text-muted">
          {side === "buy" ? v.cash !== null ? `${usd(v.cash)} ready to spend` : "Reading your balance…" : `You hold ${heldCoins > 0 ? coins(heldCoins) : "0"} $${v.symbol}${heldUsd !== null && heldCoins > 0 ? ` (${usd(heldUsd)})` : ""}`}
        </p>
        <div className="mt-5 grid grid-cols-4 gap-2">
          {(side === "buy" ? settings.buyPresets : settings.sellPresets).map((p) => (
            <button
              key={p}
              type="button"
              disabled={side === "buy" ? v.cash !== null && v.cash < p : v.held === BigInt(0)}
              onClick={() => setAmount(side === "buy" ? String(p) : String(p >= 100 ? heldCoins : (heldCoins * p) / 100))}
              className="tt-key h-12 rounded-full text-[16px] font-medium text-chrome disabled:opacity-35"
            >
              {side === "buy" ? `$${p}` : p >= 100 ? "All" : `${p}%`}
            </button>
          ))}
        </div>
        <dl className="mt-5 space-y-3 text-[15px]">
          {(
            [
              ["Crux fee", n > 0 && fee !== null ? usd(fee) : "—"],
              ["You get about", getText ?? "—"],
            ] as const
          ).map(([k, t]) => (
            <div key={k} className="flex justify-between gap-4">
              <dt className="text-muted">{k}</dt>
              <dd className="text-right text-chrome">{t}</dd>
            </div>
          ))}
          <div className="flex items-center justify-between gap-4">
            <dt className="text-muted">Settings</dt>
            <dd>
              <TradeSettingsButton side={side} look="chip" />
            </dd>
          </div>
        </dl>
        {heldCoins > 0 && v.entry !== undefined && v.price !== undefined && v.price > 0 && (
          <PnlLine pnl={pnlOf(heldCoins, v.price, v.entry)} entry={v.entry} symbol={v.symbol} chain={v.chain} paid={heldCoins * v.entry} worth={heldCoins * v.price} />
        )}
        {tooMuch && <p className="mt-3 text-[14px] text-down">{side === "buy" ? "More than your cash ready. Add money first." : `You hold ${coins(heldCoins)} $${v.symbol}.`}</p>}
        <div className="mt-5">
          <SlideToTrade
            side={side}
            label={v.busy ? "Working…" : n <= 0 ? "Enter an amount" : side === "buy" ? `Slide to buy $${v.symbol}` : `Slide to sell $${v.symbol}`}
            disabled={n <= 0 || tooMuch || (side === "buy" && earlyBlocked)}
            busy={v.busy}
            onReady={ready}
            onDone={go}
          />
        </div>
      </>
      ) : (
      <>
      <div className="mt-3">
        {/* Never wider than the box (live 2026-12-11: the pill ran off a narrow side column): the 1-click tag shows only
            where it fits, and the pill drops below the label if it still can't. */}
        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5">
          <p className="flex items-center gap-2 whitespace-nowrap">
            <span className="font-mono text-[12px] text-chrome">{side === "buy" ? "Quick buy" : "Quick sell"}</span>
            <span className={`hidden rounded-full border px-1.5 py-0.5 font-mono text-[12px] @[22rem]:inline-block ${instant ? (side === "buy" ? "border-up/40 bg-up/10 text-up" : "border-down/40 bg-down/10 text-down") : "border-line-2 text-dim"}`}>
              {instant ? "1 click" : "fills the box"}
            </span>
          </p>
          <span className="ml-auto">
            <TradeSettingsButton side={side} look="chip" />
          </span>
        </div>
        <div className="mt-1.5 grid grid-cols-4 gap-1.5">
          {side === "buy"
            ? settings.buyPresets.map((d) => (
                <button
                  key={d}
                  type="button"
                  disabled={v.busy || earlyBlocked || (v.cash !== null && v.cash < d)}
                  onPointerEnter={() => v.prepare("buy", BigInt(Math.round(d * 1e6)), bps)}
                  onClick={() => (instant ? safeBuy(d, bps, true) : setAmount(String(d)))}
                  className="tt-key tt-key-buy h-10 rounded-lg font-mono text-[13px] font-semibold text-bright transition-[color,background-color,border-color,box-shadow,transform] duration-150 disabled:opacity-35"
                >
                  ${d}
                </button>
              ))
            : settings.sellPresets.map((p) => (
                <button
                  key={p}
                  type="button"
                  disabled={v.busy || v.held === BigInt(0)}
                  onPointerEnter={() => v.held > BigInt(0) && v.prepare("sell", pct(p), bps)}
                  onClick={() => (instant ? v.sell(pct(p), bps) : setAmount(String(p >= 100 ? heldCoins : (heldCoins * p) / 100)))}
                  title={heldUsd !== null && heldUsd > 0 ? `Sell ${p >= 100 ? "all" : `${p}%`}: about ${usdShort((heldUsd * Math.min(p, 100)) / 100)} before fees` : undefined}
                  className="tt-key tt-key-sell flex h-11 flex-col items-center justify-center rounded-lg font-mono text-[13px] font-semibold leading-tight text-bright transition-[color,background-color,border-color,box-shadow,transform] duration-150 disabled:opacity-35"
                >
                  {p >= 100 ? "All" : `${p}%`}
                  {/* What it brings in at today's price, before fees and price impact. */}
                  {heldUsd !== null && heldUsd > 0 && <span className="text-[12px] text-down/75">≈{usdShort((heldUsd * Math.min(p, 100)) / 100)}</span>}
                </button>
              ))}
        </div>
      </div>

      <label className="tt-field mt-3.5 flex items-center gap-2 rounded-xl px-3.5 py-2.5 focus-within:ring-1 focus-within:ring-chrome/50">
        {side === "buy" && <span className="font-mono text-[18px] text-muted">$</span>}
        <input
          inputMode="decimal"
          value={amount}
          onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ""))}
          placeholder="0.00"
          aria-label={side === "buy" ? "Amount in dollars" : `Amount of $${v.symbol}`}
          className="w-full bg-transparent font-mono text-[20px] text-bright outline-none placeholder:text-dim"
        />
        {side === "sell" ? (
          <button type="button" disabled={v.held === BigInt(0)} onClick={() => setAmount(String(heldCoins))} className="font-mono text-[12px] text-dim hover:text-chrome">
            MAX
          </button>
        ) : (
          <span className="font-mono text-[12px] text-dim">USD</span>
        )}
      </label>

      <div className="mt-2 flex items-center justify-between gap-2 text-[12px] text-dim">
        <span>
          Cash ready: <span className="font-mono text-chrome">{v.cash !== null ? usd(v.cash) : "…"}</span>
        </span>
        <span>
          You hold <span className="font-mono text-chrome">{heldCoins > 0 ? coins(heldCoins) : "0"}</span> ${v.symbol}
          {heldUsd !== null && heldCoins > 0 && <span> ({usd(heldUsd)})</span>}
        </span>
      </div>
      {heldCoins > 0 && v.entry !== undefined && v.price !== undefined && v.price > 0 && (
        <PnlLine pnl={pnlOf(heldCoins, v.price, v.entry)} entry={v.entry} symbol={v.symbol} chain={v.chain} paid={heldCoins * v.entry} worth={heldCoins * v.price} />
      )}

      {estimate && (
        <p className="mt-2 text-[12px] leading-snug text-muted">
          {estimate}
        </p>
      )}

      <button
        type="button"
        disabled={v.busy || n <= 0 || tooMuch || (side === "buy" && earlyBlocked)}
        onPointerEnter={() => {
          if (n <= 0 || tooMuch) return;
          if (side === "buy") v.prepare("buy", BigInt(Math.round(n * 1e6)), bps);
          else if (sellUnits !== null) v.prepare("sell", sellUnits, bps);
        }}
        onClick={() => {
          if (side === "buy") safeBuy(n, bps);
          else if (sellUnits !== null) v.sell(sellUnits, bps);
        }}
        className={`tt-go mt-3.5 h-12 w-full rounded-full text-[15px] font-semibold text-void transition-[color,background-color,border-color,box-shadow,transform] duration-150 disabled:opacity-40 ${side === "sell" ? "tt-go-sell enabled:hover:brightness-110" : "tt-go-buy enabled:hover:brightness-110"}`}
      >
        {side === "buy" ? `Buy $${v.symbol}` : `Sell $${v.symbol}`}
      </button>
      {tooMuch && <p className="mt-2 text-[12px] text-down">{side === "buy" ? "More than your cash ready. Add money first." : `You hold ${coins(heldCoins)} $${v.symbol}.`}</p>}
      </>
      )}

      {side === "buy" && orderType === "market" && (
        <SafetyPanel
          check={v.check}
          symbol={v.symbol}
          asking={gate !== null}
          oneClick={instant && !phone}
          note={gateNote}
          onAccept={() => {
            setAccepted(true);
            const run = gate?.run;
            setGate(null);
            run?.();
          }}
          onCancel={() => setGate(null)}
        />
      )}
      {v.status && <div className="mt-3">{v.status}</div>}
      {v.extras && <div className="mt-3 border-t border-line pt-3">{v.extras}</div>}
      <p className="mt-3 text-[12px] leading-snug text-dim">{v.footnote}</p>
      {v.price !== undefined && <p className="sr-only">Price {fmtPrice(v.price)}</p>}
    </section>
    <CoinOrderList coin={v.coin} decimals={v.decimals} cashDecimals={v.cashDecimals} />
    </>
  );
}

function LogIn({ text }: { text: string }) {
  const crux = useCruxAccount();
  return (
    <section className="flex flex-col gap-4 rounded-2xl p-1">
      <p className="text-[13px] text-muted">{text}</p>
      <button type="button" onClick={crux.login} className={buttonClass("primary", "md", "font-semibold")}>
        Log in to trade
      </button>
    </section>
  );
}

export function Result({ r, symbol, chain, receipt, testRun }: { r: { kind: string; label?: string; message?: string; side?: Side; ms?: number; confirmed?: boolean }; symbol: string; chain: string; receipt?: string; testRun?: boolean }) {
  if (r.kind === "error") return <p className="rounded-2xl bg-down/10 px-3 py-2.5 text-[13px] text-down">{r.message}</p>;
  if (r.kind !== "busy" && r.kind !== "done") return null;
  const done = r.kind === "done";
  const side = r.side ?? "buy";
  const note = testRun ? "Test run: your test USDC comes back" : undefined;
  return (
    <>
      {/* The Crux mark tells it: arms apart while the order travels, joined once the chain confirms (components/ui/FillMark). */}
      <div role="status" className={`flex items-center gap-3 rounded-2xl bg-panel-2 px-3 py-2.5 text-[14px] ${done ? "max-lg:hidden" : ""}`}>
        <FillMark state={!done ? "sending" : r.confirmed ? "done" : "sent"} side={side} className="h-9 w-9" />
        <span className="min-w-0 flex-1 leading-snug">
          {/* Just what happened (founder 2026-12-03: "only bought or sold, no need for secs"). */}
          <span className="block font-medium text-chrome">{done ? `${r.confirmed ? (side === "buy" ? "Bought" : "Sold") : side === "buy" ? "Buying" : "Selling"} ${symbol}` : r.label}</span>
          {done && <span className="block text-[13px] text-muted">{note ?? (r.confirmed ? `Confirmed on ${chain}` : `Sent. Waiting for ${chain} to confirm`)}</span>}
        </span>
        {done && receipt && (
          <a href={receipt} target="_blank" rel="noopener noreferrer" className="shrink-0 rounded-full px-2 py-1 text-[13px] text-chrome underline underline-offset-2">
            Receipt
          </a>
        )}
      </div>
      {done && <FilledSheet id={`${side}:${r.ms}`} side={side} symbol={symbol} chain={chain} confirmed={!!r.confirmed} receipt={receipt} note={note} />}
    </>
  );
}

/**
 * The coin's safety, under the buy button: a one-line verdict, and when a buy needs it, the warning signs with "Buy
 * anyway" (or, for a trap, why Crux won't buy it).
 */
function SafetyPanel({ check, symbol, asking, note, oneClick = false, onAccept, onCancel }: { check: BuyCheck | null; symbol: string; asking: boolean; note: string | null; oneClick?: boolean; onAccept: () => void; onCancel: () => void }) {
  const ask = oneClick ? "One-click buys go straight through; the Buy button asks first." : "You'll be asked before buying.";
  if (check === null) return <p className="mt-2 text-[12px] text-dim">{note ?? "Checking this coin's safety…"}</p>;
  if (check.blocks.length > 0) {
    return (
      <div className="mt-3 rounded-lg border border-down/60 px-3 py-2 text-[13px] text-down">
        <p className="font-medium">{`Crux won't buy $${symbol}:`}</p>
        <ul className="mt-1 space-y-0.5">
          {check.blocks.map((b) => (
            <li key={b}>⚠ {b}</li>
          ))}
        </ul>
      </div>
    );
  }
  if (check.warnings.length === 0)
    return check.missed ? (
      <p className="mt-2 text-[12px] text-gold">{`No warning signs in what could be read. ${check.missed}.`}</p>
    ) : (
      <p className="mt-2 text-[12px] text-up">✓ No warning signs found. No check can rule out a rug, so size your buy.</p>
    );
  const rug = check.rug ?? [];
  if (!asking && rug.length > 0) {
    return <p className="mt-2 text-[12px] text-down">{`⚠ Rug signs: ${rug[0]}${rug.length > 1 ? `, and ${rug.length - 1} more` : ""}. ${ask}`}</p>;
  }
  if (!asking) {
    return (
      <p className="mt-2 text-[12px] text-gold">
        {`⚠ ${check.warnings.length} warning sign${check.warnings.length === 1 ? "" : "s"}: ${check.warnings[0]}${check.warnings.length > 1 ? `, and ${check.warnings.length - 1} more` : ""}. ${ask}`}
      </p>
    );
  }
  return (
    <div className={`mt-3 rounded-lg border px-3 py-2 text-[13px] ${rug.length ? "border-down/60" : "border-gold/60"}`}>
      <p className={`font-medium ${rug.length ? "text-down" : "text-gold"}`}>{rug.length ? `$${symbol} looks like a set-up. Before you buy:` : `Before you buy $${symbol}, look at these warning signs:`}</p>
      <ul className="mt-1 space-y-0.5 text-chrome">
        {check.warnings.map((w) => (
          <li key={w} className={rug.includes(w) ? "text-down" : ""}>
            ⚠ {w}
          </li>
        ))}
      </ul>
      {check.missed && <p className="mt-1.5 text-[12px] text-muted">{check.missed}.</p>}
      <div className="mt-2 flex gap-2">
        <button type="button" onClick={onAccept} className={buttonClass("outline", "sm", "flex-1 !border-gold/60")}>
          Buy anyway
        </button>
        <button type="button" onClick={onCancel} className={buttonClass("ghost", "sm")}>
          Cancel
        </button>
      </div>
    </div>
  );
}

/** A sell button's takings, short: "$0.84", "$12.40", "$1.2k". */
const usdShort = (x: number) => (x >= 1_000 ? "$" + (x / 1_000).toFixed(1) + "k" : x >= 0.01 ? "$" + x.toFixed(2) : "<$0.01");

/** Profit or loss on the bag against what it cost (green up, red down), with the average entry. */
function PnlLine({ pnl, entry, symbol, chain, paid, worth }: { pnl: { usd: number; pct: number }; entry: number; symbol: string; chain: string; paid: number; worth: number }) {
  const chainName = chain === "solana" ? "Solana" : chain === "bnb" || chain === "bsc" ? "BNB Chain" : chain === "robinhood" ? "Robinhood Chain" : chain === "elysium" ? "Elysium" : "Base";
  // In market cap, like the chart ("Bought at $30K MC"); the price per coin while the supply is unknown.
  const supply = useCoinSupply();
  return (
    <p className="mt-1 flex items-center justify-between gap-2 text-[12px] text-muted">
      <span>
        Bought at <span className="font-mono text-chrome" title={`${fmtPrice(entry)} per coin`}>{atPrice(entry, supply)}</span>
      </span>
      <span className="flex items-center gap-2">
        <span className={`font-mono ${pnl.usd >= 0 ? "text-up" : "text-down"}`}>{pnlText(pnl)}</span>
        {/* The bag as a picture to post: what it cost and what it's worth now. */}
        <ShareTrade card={{ symbol, chain: chainName, title: "Open trade", pnl, facts: [["Paid", usdShort(paid)], ["Worth now", usdShort(worth)]] }} />
      </span>
    </p>
  );
}

/**
 * One balance for a chain's ticket (Option A, Base mainnet): the quick-buy size moves to this chain as soon as the
 * page opens (so the buy is instant), and a buy bigger than this chain's cash moves the rest first, then buys.
 */
function useOneBalanceBuy(chain: CashChain, premoveOn = true) {
  const m = useCashMove();
  const settings = useTradeSettings();
  const [error, setError] = useState<string | null>(null);
  const quick = BigInt(Math.round((settings.buyPresets[0] ?? 0) * 1e6));
  const { premove } = m;
  // Not ahead of a chain whose trading is still off (the cash would wait there for nothing).
  useEffect(() => (premoveOn ? premove(chain, quick) : undefined), [premove, chain, quick, premoveOn]);
  const buy = async (usd6: bigint, run: () => void) => {
    setError(null);
    try {
      if (!IS_TESTNET) await m.ensure(chain, usd6);
      run();
    } catch (e) {
      setError((e as Error).message);
    }
  };
  const status = m.moving ? (
    <p className="text-[13px] text-muted">Moving your cash to {m.name(chain)}… a few seconds.</p>
  ) : error ? (
    <p className="rounded-lg border border-down/50 px-3 py-2 text-[13px] text-down">{error}</p>
  ) : null;
  return { buy, status, total: IS_TESTNET ? null : m.total };
}

/** The ticket for a Solana coin: paid from Solana cash first, else the Crux balance (picked for you, never shown). */
export function SolanaTicket({ mint, symbol, price }: { mint: string; symbol?: string; price?: number }) {
  const crux = useCruxAccount();
  const t = useSolanaTrading(mint);
  const pos = usePositions();
  const check = useBuyCheck("solana", mint);
  const alert = useCreatorAlert(mint);
  // Always the fastest landing (founder 2026-12-01: the Turbo box wasn't needed; price orders already send this way).
  const turbo = true;
  const one = useOneBalanceBuy("solana");
  if (!crux.loggedIn) return <LogIn text="Trade this coin from your one Crux account. No SOL, no bridging." />;
  const h = t.holdings;
  // Mainnet: the whole balance can buy (the rest moves here first); Sepolia: Solana cash plus the account's test USDC.
  const cash = one.total !== null ? Number(one.total) / 1e6 : h ? Number(h.usdc) / 1e6 + Number(crux.usdc ?? BigInt(0)) / 1e6 : null;
  const r = t.result;
  return (
    <Ticket
      chain="solana"
      coin={mint}
      // A limit buy trades with the page closed, from Solana cash only (the Crux balance needs this page to pay).
      orderCash={h ? Number(h.usdc) / 1e6 : null}
      cashDecimals={6}
      symbol={symbol || h?.token?.symbol || "coin"}
      price={price ?? h?.token?.usdPrice}
      cash={cash}
      held={h?.coin?.amount ?? BigInt(0)}
      decimals={h?.coin?.decimals ?? h?.token?.decimals ?? 6}
      check={check}
      entry={pos.entryOf("solana", mint, h?.coin?.decimals ?? h?.token?.decimals ?? 6)}
      busy={r.kind === "busy"}
      prepare={(side, amount, slippageBps) => t.prepare(side, amount, { turbo, slippageBps })}
      buy={(d, slippageBps) => {
        const usd6 = BigInt(Math.round(d * 1e6));
        void one.buy(usd6, () => void t.buy(usd6, { turbo, slippageBps }));
      }}
      sell={(a, slippageBps) => void t.sell(a, { turbo, slippageBps })}
      status={
        one.status ?? <Result symbol={symbol || "coin"} chain="Solana" r={r} receipt={r.kind === "done" && r.signature ? `https://solscan.io/tx/${r.signature}` : undefined} testRun={r.kind === "done" && r.how === "account"} />
      }
      footnote={`Paid from your Crux balance. ${solanaFeeText(mint)}`}
      feeBps={SOLANA_MAJORS.includes(mint) ? 15 : 50}
      extras={
        <>
          {/* No checkboxes here (founder 2026-12-01); a creator alert already on still reports. */}
          {alert.error && <p className="mt-1 text-[12px] text-down">{alert.error}</p>}
          {alert.note && <p className="mt-1 text-[12px] text-dim">{alert.note}</p>}
          {alert.events.slice(0, 3).map((e) => (
            <p key={e.at} className="mt-1 text-[12px] text-signal">
              {new Date(e.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} · {e.all ? "The creator sold everything they held." : `The creator sold ${e.soldPct}% of their coins.`}
            </p>
          ))}
        </>
      }
    />
  );
}

/** The ticket for a BNB Chain coin: paid from the balance's BNB Chain cash, Crux paying the gas. */
export function BnbTicket({ address, symbol, price }: { address: string; symbol?: string; price?: number }) {
  const crux = useCruxAccount();
  const t = useBnbTrading(address);
  const pos = usePositions();
  const check = useBuyCheck("bnb", address);
  const one = useOneBalanceBuy("bnb");
  if (!crux.loggedIn) return <LogIn text="Trade this coin from your one Crux account. No BNB needed, no bridging." />;
  const h = t.holdings;
  // USDT on BNB Chain has 18 decimals.
  const units = (d: number) => BigInt(Math.round(d * 1e6)) * BigInt(1_000_000_000_000);
  const r = t.result;
  return (
    <Ticket
      chain="bsc"
      coin={address}
      orderCash={h ? Number(h.usdt) / 1e18 : null}
      cashDecimals={18}
      symbol={symbol || "coin"}
      price={price}
      cash={one.total !== null ? Number(one.total) / 1e6 : h ? Number(h.usdt) / 1e18 : null}
      held={h?.coin?.amount ?? BigInt(0)}
      decimals={h?.coin?.decimals ?? 18}
      check={check}
      entry={pos.entryOf("bsc", address, h?.coin?.decimals ?? 18)}
      busy={r.kind === "busy"}
      // The ticket names buy amounts in 6-decimal dollars; BNB Chain's cash counts 18.
      prepare={(side, amount, slippageBps) => t.prepare(side, side === "buy" && typeof amount === "bigint" ? amount * BigInt(1_000_000_000_000) : amount, slippageBps)}
      buy={(d, slippageBps) => void one.buy(BigInt(Math.round(d * 1e6)), () => void t.buy(units(d), slippageBps))}
      sell={(a, slippageBps) => void t.sell(a, slippageBps)}
      status={one.status ?? <Result symbol={symbol || "coin"} chain="BNB Chain" r={r} receipt={r.kind === "done" ? `https://bscscan.com/tx/${r.hash}` : undefined} />}
      footnote={`Paid from your Crux balance. ${bnbFeeText} Crux pays the network fee.`}
    />
  );
}

/**
 * The ticket for a Robinhood Chain coin: paid from Robinhood Chain cash (USDG), moved there from the other chains
 * first when short, Crux paying the gas. Until the server switches its trading on (robinhoodTrading in /v1/health),
 * the page shows the live market and says buying opens soon.
 */
export function RobinhoodTicket({ address, symbol, price }: { address: string; symbol?: string; price?: number }) {
  const crux = useCruxAccount();
  const live = useChainLive("robinhoodTrading");
  const t = useWalletTrading("robinhood", address);
  const pos = usePositions();
  const check = useBuyCheck("robinhood", address);
  const one = useOneBalanceBuy("robinhood", live === true);
  // Until the relay says Robinhood Chain trading is on (still reading counts as not yet: no Buy flashes up and away).
  if (live !== true)
    return (
      <section className="rounded-2xl p-1">
        <p className="text-[13px] text-muted">Robinhood Chain trading on Crux opens soon. This coin&rsquo;s chart and trades are live now.</p>
      </section>
    );
  if (!crux.loggedIn) return <LogIn text="Trade this coin from your one Crux account. No ETH needed, no bridging." />;
  const h = t.holdings;
  // USDG counts 6 decimals, as the ticket's dollars do.
  const units = (d: number) => BigInt(Math.round(d * 1e6));
  const r = t.result;
  return (
    <Ticket
      chain="robinhood"
      coin={address}
      orderCash={h ? Number(h.cash) / 1e6 : null}
      cashDecimals={6}
      symbol={symbol || "coin"}
      price={price}
      cash={one.total !== null ? Number(one.total) / 1e6 : h ? Number(h.cash) / 1e6 : null}
      held={h?.coin?.amount ?? BigInt(0)}
      decimals={h?.coin?.decimals ?? 18}
      check={check}
      entry={pos.entryOf("robinhood", address, h?.coin?.decimals ?? 18)}
      busy={r.kind === "busy"}
      prepare={(side, amount, slippageBps) => t.prepare(side, amount, slippageBps)}
      buy={(d, slippageBps) => void one.buy(units(d), () => void t.buy(units(d), slippageBps))}
      sell={(a, slippageBps) => void t.sell(a, slippageBps)}
      status={one.status ?? <Result symbol={symbol || "coin"} chain="Robinhood Chain" r={r} receipt={r.kind === "done" ? `https://robinhoodchain.blockscout.com/tx/${r.hash}` : undefined} />}
      footnote={`Paid from your Crux balance. ${bnbFeeText} Crux pays the network fee.`}
    />
  );
}

/**
 * The ticket for an Elysium coin (Kinetiq's Hyperliquid chain): paid from Elysium cash (USDC), moved there from the
 * other chains first when short, Crux paying the gas (HYPE). Until the server switches its trading on
 * (elysiumTrading in /v1/health), the page shows the live market and says buying opens soon.
 */
export function ElysiumTicket({ address, symbol, price }: { address: string; symbol?: string; price?: number }) {
  const crux = useCruxAccount();
  const live = useChainLive("elysiumTrading");
  const t = useWalletTrading("elysium", address);
  const pos = usePositions();
  const check = useBuyCheck("elysium", address);
  const one = useOneBalanceBuy("elysium", live === true);
  // Until the relay says Elysium trading is on (still reading counts as not yet: no Buy flashes up and away).
  if (live !== true)
    return (
      <section className="rounded-2xl p-1">
        <p className="text-[13px] text-muted">Elysium trading on Crux opens soon. This coin&rsquo;s chart and trades are live now.</p>
      </section>
    );
  if (!crux.loggedIn) return <LogIn text="Trade this coin from your one Crux account. No HYPE needed, no bridging." />;
  const h = t.holdings;
  // USDC counts 6 decimals, as the ticket's dollars do.
  const units = (d: number) => BigInt(Math.round(d * 1e6));
  const r = t.result;
  return (
    <Ticket
      chain="elysium"
      coin={address}
      orderCash={h ? Number(h.cash) / 1e6 : null}
      cashDecimals={6}
      symbol={symbol || "coin"}
      price={price}
      cash={one.total !== null ? Number(one.total) / 1e6 : h ? Number(h.cash) / 1e6 : null}
      held={h?.coin?.amount ?? BigInt(0)}
      decimals={h?.coin?.decimals ?? 18}
      check={check}
      entry={pos.entryOf("elysium", address, h?.coin?.decimals ?? 18)}
      busy={r.kind === "busy"}
      prepare={(side, amount, slippageBps) => t.prepare(side, amount, slippageBps)}
      buy={(d, slippageBps) => void one.buy(units(d), () => void t.buy(units(d), slippageBps))}
      sell={(a, slippageBps) => void t.sell(a, slippageBps)}
      status={one.status ?? <Result symbol={symbol || "coin"} chain="Elysium" r={r} receipt={r.kind === "done" ? `https://elysium.kinetiq.xyz/tx/${r.hash}` : undefined} />}
      footnote={`Paid from your Crux balance. ${bnbFeeText} Crux pays the network fee.`}
    />
  );
}

/** The ticket for any Base coin: paid from Base cash (USDC), moved there from Solana or BNB Chain first when short. */
export function BaseTicket({ address, symbol, price }: { address: string; symbol?: string; price?: number }) {
  const crux = useCruxAccount();
  const t = useWalletTrading("base", address);
  const pos = usePositions();
  const check = useBuyCheck("base", address);
  const early = useEarlyFee(address);
  const one = useOneBalanceBuy("base");
  if (!crux.loggedIn) return <LogIn text="Trade this coin from your one Crux account. No ETH needed, no bridging." />;
  const h = t.holdings;
  // Base USDC counts 6 decimals, as the ticket's dollars do.
  const units = (d: number) => BigInt(Math.round(d * 1e6));
  const r = t.result;
  return (
    <Ticket
      chain="base"
      coin={address}
      orderCash={h ? Number(h.cash) / 1e6 : null}
      cashDecimals={6}
      symbol={symbol || "coin"}
      price={price}
      cash={one.total !== null ? Number(one.total) / 1e6 : h ? Number(h.cash) / 1e6 : null}
      held={h?.coin?.amount ?? BigInt(0)}
      decimals={h?.coin?.decimals ?? 18}
      check={check}
      early={early.note}
      earlyLoading={early.loading}
      entry={pos.entryOf("base", address, h?.coin?.decimals ?? 18)}
      busy={r.kind === "busy"}
      prepare={(side, amount, slippageBps) => t.prepare(side, amount, slippageBps)}
      buy={(d, slippageBps, acceptEarlyBps) => void one.buy(units(d), () => void t.buy(units(d), slippageBps, undefined, acceptEarlyBps))}
      sell={(a, slippageBps) => void t.sell(a, slippageBps)}
      status={one.status ?? <Result symbol={symbol || "coin"} chain="Base" r={r} receipt={r.kind === "done" ? `https://basescan.org/tx/${r.hash}` : undefined} />}
      footnote={`Paid from your Crux balance. ${bnbFeeText} Crux pays the network fee.`}
    />
  );
}
