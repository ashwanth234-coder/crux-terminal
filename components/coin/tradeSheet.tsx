"use client";

import { createContext } from "react";

export type TradeSide = "buy" | "sell";

/** Phones: which side the Buy / Sell bar opened the ticket on (`n` counts the taps, so the same side can be asked twice). */
export const TradeSheetAsk = createContext<{ side: TradeSide; n: number }>({ side: "buy", n: 0 });

/** Phones: closes the Buy / Sell sheet from inside it. */
export const TradeSheetClose = createContext<() => void>(() => undefined);

/** Phones: where the ticket (hidden in its sheet) shows your position on the coin page itself. */
export const PositionSlot = createContext<HTMLElement | null>(null);
