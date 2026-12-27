"use client";

import { useContext, useEffect, useState } from "react";
import { TradeSheetAsk, TradeSheetClose, type TradeSide } from "@/components/coin/tradeSheet";
import { FillMark } from "@/components/ui/FillMark";
import { Glyph } from "@/components/ui/Glyph";

/**
 * Phones: an order that was sent takes over the Buy / Sell sheet. The mark's arms wait apart until the chain confirms,
 * then meet. Each order shows once: Done closes the sheet, Trade again returns to the ticket, and opening the sheet
 * again later never replays an old one.
 */
export function FilledSheet({ id, side, symbol, chain, confirmed, receipt, note }: { id: string; side: TradeSide; symbol: string; chain: string; confirmed: boolean; receipt?: string; note?: string }) {
  const { n } = useContext(TradeSheetAsk);
  const close = useContext(TradeSheetClose);
  const [shown, setShown] = useState({ id, n });
  const [seen, setSeen] = useState<string | null>(null);
  if (shown.id !== id) setShown({ id, n });
  const on = seen !== id && shown.n === n;
  useEffect(() => {
    // One short tap in the hand when it lands (Android; iPhones have no web vibration).
    if (on && confirmed && matchMedia("(max-width: 1023px)").matches) navigator.vibrate?.(14);
  }, [on, confirmed]);
  if (!on) return null;
  return (
    <div role="status" className="filled-sheet fixed inset-x-0 bottom-0 z-10 flex h-[92svh] flex-col rounded-t-[28px] bg-panel px-5 pb-[calc(20px+env(safe-area-inset-bottom))] lg:hidden">
      <div className="flex flex-1 flex-col items-center justify-center text-center">
        <FillMark state={confirmed ? "done" : "sent"} side={side} className="h-36 w-36" />
        <p className="mt-10 text-[40px] font-medium leading-none tracking-[-0.045em] text-chrome">
          {confirmed ? (side === "buy" ? "Bought" : "Sold") : side === "buy" ? "Buying" : "Selling"} {symbol}
        </p>
        <p className="mt-3 text-[17px] text-muted">{confirmed ? `Confirmed on ${chain}` : `Sent. Waiting for ${chain} to confirm`}</p>
        {note && <p className="mt-2 text-[14px] text-dim">{note}</p>}
        {receipt && (
          <a href={receipt} target="_blank" rel="noopener noreferrer" className="mt-7 inline-flex h-11 items-center gap-2 rounded-full bg-panel-2 px-5 text-[15px] font-medium text-chrome">
            <Glyph name="receipt" className="h-[18px] w-[18px]" />
            Receipt
          </a>
        )}
      </div>
      <button
        type="button"
        // Closing is enough: this order belongs to this opening of the sheet, so the ticket never flashes on the way out.
        onClick={close}
        className="h-14 rounded-full bg-chrome text-[17px] font-medium text-void"
      >
        Done
      </button>
      <button type="button" onClick={() => setSeen(id)} className="mt-1 h-12 text-[15px] font-medium text-muted">
        Trade again
      </button>
    </div>
  );
}
