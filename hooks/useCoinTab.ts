"use client";

import { useEffect, useRef } from "react";

const fmt = (n: number) => `$${Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 2 }).format(n)}`;

/**
 * The browser tab on a coin page (founder 2026-12-03, like the trading terminals): the coin's own logo as the tab icon
 * and "FIONA ↑ $306.69K | Crux" as its title, moving with each trade, so a trader with ten tabs open can read their
 * coins without switching. The arrow is the last move of the market cap (or the day's change before the first move).
 * Next.js writes the page's own title and icons into <head> after we do, so a watcher on <head> puts ours back each
 * time. Leaving the page restores the site's own title and icon.
 */
export function useCoinTab(symbol: string | undefined, mcap: number | undefined, icon: string | undefined, change24h?: number) {
  const last = useRef<{ symbol?: string; mcap?: number; up: boolean | null }>({ up: null });
  const want = useRef<{ title: string | null; icon: string | null }>({ title: null, icon: null });
  const apply = useRef<() => void>(() => undefined);

  // One watcher for the page's life: whenever <head> changes, the tab gets our title and icon again.
  useEffect(() => {
    // The title Next.js last wrote, and the last one we did. On leaving, Next may already have written the next page's:
    // putting back the title this page opened with left "Solana coin" on the home page's tab.
    let pageTitle = document.title;
    let ours: string | null = null;
    const originals = new Map<HTMLLinkElement, string>();
    apply.current = () => {
      const { title, icon: img } = want.current;
      if (document.title && document.title !== ours) pageTitle = document.title;
      if (title && document.title !== title) document.title = title;
      if (title) ours = title;
      for (const l of document.querySelectorAll<HTMLLinkElement>('link[rel~="icon"]')) {
        if (!originals.has(l)) originals.set(l, l.getAttribute("href") ?? "");
        const href = img ?? originals.get(l)!;
        if (l.getAttribute("href") !== href) l.setAttribute("href", href);
      }
    };
    const watch = new MutationObserver(() => apply.current());
    watch.observe(document.head, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ["href"] });
    return () => {
      watch.disconnect();
      if (document.title === ours) document.title = pageTitle;
      for (const [l, href] of originals) l.setAttribute("href", href);
    };
  }, []);

  // The title: ticker, arrow, market cap.
  useEffect(() => {
    if (!symbol) return;
    if (last.current.symbol !== symbol) last.current = { symbol, up: null }; // another coin: start fresh
    const was = last.current;
    if (mcap !== undefined && was.mcap !== undefined && mcap !== was.mcap) was.up = mcap > was.mcap;
    else if (was.up === null && change24h !== undefined && change24h !== 0) was.up = change24h > 0;
    if (mcap !== undefined) was.mcap = mcap;
    const arrow = was.up === null ? "" : was.up ? " ↑" : " ↓";
    want.current.title = `${symbol.toUpperCase()}${arrow}${mcap !== undefined ? ` ${fmt(mcap)}` : ""} | Crux`;
    apply.current();
  }, [symbol, mcap, change24h]);

  // The tab icon: the coin's logo while it's open.
  useEffect(() => {
    want.current.icon = icon ?? null;
    apply.current();
  }, [icon]);
}
