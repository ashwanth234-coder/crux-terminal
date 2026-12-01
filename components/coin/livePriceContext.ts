"use client";

import { createContext, useContext } from "react";

/** The coin page's live price (lib/livePrice) for the panels inside it; CoinTerminal provides it. */
export const LivePrice = createContext<number | undefined>(undefined);
export const useLivePrice = () => useContext(LivePrice);

/**
 * The coin's supply (whole coins), so its panels can speak in market cap like the chart does (founder 2026-12-01: order
 * prices like $0.00008738 are "too difficult to understand"; $87.4K MC isn't). CoinTerminal provides it.
 */
export const CoinSupply = createContext<number | undefined>(undefined);
export const useCoinSupply = () => useContext(CoinSupply);
