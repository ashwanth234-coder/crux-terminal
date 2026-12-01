"use client";

import { createContext, useContext } from "react";

/** The coin page's live price (lib/livePrice) for the panels inside it; CoinTerminal provides it. */
export const LivePrice = createContext<number | undefined>(undefined);
export const useLivePrice = () => useContext(LivePrice);
