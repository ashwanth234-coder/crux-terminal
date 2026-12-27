"use client";

import { createContext } from "react";

export type TradeSide = "buy" | "sell";

/** Phones: which side the Buy / Sell bar opened the ticket on (`n` counts the taps, so the same side can be asked twice). */
export const TradeSheetAsk = createContext<{ side: TradeSide; n: number }>({ side: "buy", n: 0 });
