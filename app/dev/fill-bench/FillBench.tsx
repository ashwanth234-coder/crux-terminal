"use client";

import { useState } from "react";
import { Result } from "@/components/coin/CoinTradeTicket";
import { TradeSheetAsk, TradeSheetClose } from "@/components/coin/tradeSheet";
import { FillMark } from "@/components/ui/FillMark";
import { Glyph, type GlyphName } from "@/components/ui/Glyph";
import { RollingPrice } from "@/components/ui/RollingPrice";
import { fmtPrice } from "@/lib/solanaCoins";

const ICONS: GlyphName[] = ["home", "markets", "launch", "wallet", "search", "close", "plus", "mic", "arrow", "lock", "receipt"];

export function FillBench() {
  const [step, setStep] = useState(0);
  const [order, setOrder] = useState(1);
  const [n, setN] = useState(0);
  const [closed, setClosed] = useState(0);
  const [price, setPrice] = useState(142.31);
  const r = step === 0 ? { kind: "idle" } : step === 1 ? { kind: "busy", label: "Buying…" } : { kind: "done", side: "buy" as const, ms: order, confirmed: step === 3 };
  return (
    <main className="space-y-6 p-6 text-chrome">
      <div className="flex flex-wrap gap-2">
        {["idle", "busy", "sent", "confirmed"].map((s, i) => (
          <button key={s} type="button" className="rounded-full bg-panel-2 px-4 py-2" onClick={() => (i === 1 && setOrder((o) => o + 1), setStep(i))}>
            {s}
          </button>
        ))}
        <button type="button" className="rounded-full bg-panel-2 px-4 py-2" onClick={() => setN((x) => x + 1)}>
          reopen
        </button>
        <button type="button" className="rounded-full bg-panel-2 px-4 py-2" onClick={() => setPrice((p) => +(p + 0.17).toFixed(2))}>
          price up
        </button>
      </div>
      <p>closed {closed}</p>
      <p className="text-[56px] font-medium">
        <RollingPrice value={price} format={fmtPrice} />
      </p>
      <div className="flex gap-10">
        <FillMark state="sending" className="h-24 w-24" />
        <FillMark state="sent" className="h-24 w-24" />
        <FillMark state="done" className="h-24 w-24" />
        <FillMark state="done" side="sell" className="h-24 w-24" />
      </div>
      <div className="flex flex-wrap gap-4">
        {ICONS.map((i) => (
          <Glyph key={i} name={i} className="h-8 w-8" />
        ))}
      </div>
      <TradeSheetAsk.Provider value={{ side: "buy", n }}>
        <TradeSheetClose.Provider value={() => setClosed((c) => c + 1)}>
          <div className="w-[300px]">
            <Result r={r} symbol="WIF" chain="Solana" receipt="https://solscan.io" />
          </div>
        </TradeSheetClose.Provider>
      </TradeSheetAsk.Provider>
    </main>
  );
}
