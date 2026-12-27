"use client";

import { useQuery } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useId, useRef, useState } from "react";
import { isAddress } from "viem";
import { PHASE_WORDS } from "@/lib/phaseWords";
import { fmtPrice, isSolanaAddress, searchSolanaCoins, solanaCoin } from "@/lib/solanaCoins";
import { chainOf0x, coinsByAddress, searchBaseCoins, searchBnbCoins, searchElysiumCoins, searchRobinhoodCoins } from "@/lib/bnbCoins";
import { baseStocks } from "@/lib/coinMarket";
import { isFakeStock, isMispricedLookalike, searchStocks } from "@/lib/coinbaseStocks";
import { findShowcase, showcasePath } from "@/lib/showcase";

export type Hit = { key: string; version: number; auctionId: number; token: string; pool: string | null; name: string; symbol: string; phase: string };

/** Ticker / name matches first by how early they match, then newest first (the feed's own order). */
/** The one contract address in some text (an EVM 0x… or a Solana address), or null. */
function addressIn(text: string): string | null {
  const evm = text.match(/\b0x[a-fA-F0-9]{40}\b/);
  if (evm) return evm[0];
  const sol = text.match(/\b[1-9A-HJ-NP-Za-km-z]{32,44}\b/);
  return sol && isSolanaAddress(sol[0]) ? sol[0] : null;
}

export function search(launches: Hit[], q: string): Hit[] {
  const s = q.trim().replace(/^\$/, "").toLowerCase();
  if (!s) return [];
  const scored = launches.flatMap((l) => {
    const sym = l.symbol.toLowerCase();
    const name = l.name.toLowerCase();
    const score =
      sym === s ? 0 : sym.startsWith(s) ? 1 : name.startsWith(s) ? 2 : sym.includes(s) || name.includes(s) ? 3 : s.startsWith("0x") && (l.token.toLowerCase().startsWith(s) || l.pool?.toLowerCase().startsWith(s)) ? 4 : -1;
    return score < 0 ? [] : [{ l, score }];
  });
  return scored.sort((a, b) => a.score - b.score).slice(0, 8).map((x) => x.l);
}

/** A V9 launch reads "On its curve" until it graduates (then "Live"). */
export const PHASE: Record<string, string> = { ...PHASE_WORDS, curve: "On its curve" };

/** One row of the search list: a Crux launch (Base) or a Solana coin, opened the same way. */
type Row = { key: string; href: string; symbol: string; name: string; chain: "Base" | "Solana" | "BNB" | "Robinhood" | "Elysium"; right: string };

/**
 * Top-bar token search, every chain in one list (one account trades them all): Crux launches on Base and Solana coins
 * (Jupiter's verified list), each with a small chain badge and nothing else about chains. A full 0x address jumps to
 * /token/[address]; a full Solana address to /sol/[mint].
 */
export function TokenSearch({ className = "", autoFocus = false, onDone }: { className?: string; autoFocus?: boolean; onDone?: () => void }) {
  const router = useRouter();
  const uid = useId();
  const box = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState("");
  const [open, setOpen] = useState(false);
  const [wanted, setWanted] = useState(false);
  const [active, setActive] = useState(0);

  // Fetched on first focus (or keystroke), so pages that never search never read the feed.
  const feed = useQuery({
    queryKey: ["launch-feed"],
    queryFn: async () => {
      const r = await fetch("/api/launches");
      if (!r.ok) throw new Error(`launches ${r.status}`);
      return ((await r.json()) as { launches: Hit[] }).launches;
    },
    enabled: wanted,
    staleTime: 60_000,
  });

  // "buy 0x4376…" or a sentence with an address in it: the address is the search (live 2026-12-01).
  const q = addressIn(value) ?? value.trim();
  // Any of the showcase coin's three addresses opens its showcase page.
  const showcase = findShowcase(q);
  const direct = showcase ? showcasePath(showcase) : isAddress(q, { strict: false }) ? `/token/${q}` : isSolanaAddress(q) ? `/sol/${q}` : null;
  const solana = useQuery({
    queryKey: ["solana-search", q.toLowerCase()],
    queryFn: () => searchSolanaCoins(q),
    enabled: wanted && !direct && q.replace(/^\$/, "").length >= 2,
    staleTime: 60_000,
  });
  const bnb = useQuery({
    queryKey: ["bnb-search", q.toLowerCase()],
    queryFn: () => searchBnbCoins(q),
    enabled: wanted && !direct && q.replace(/^\$/, "").length >= 2,
    staleTime: 60_000,
  });
  const baseCoins = useQuery({
    queryKey: ["base-search", q.toLowerCase()],
    queryFn: () => searchBaseCoins(q),
    enabled: wanted && !direct && q.replace(/^\$/, "").length >= 2,
    staleTime: 60_000,
  });
  const rhCoins = useQuery({
    queryKey: ["robinhood-search", q.toLowerCase()],
    queryFn: () => searchRobinhoodCoins(q),
    enabled: wanted && !direct && q.replace(/^\$/, "").length >= 2,
    staleTime: 60_000,
  });
  const elyCoins = useQuery({
    queryKey: ["elysium-search", q.toLowerCase()],
    queryFn: () => searchElysiumCoins(q),
    enabled: wanted && !direct && q.replace(/^\$/, "").length >= 2,
    staleTime: 60_000,
  });
  // Coinbase's real stocks and ETFs on Base (the Stocks list's own cached read): matched by ticker or company name.
  const stocks = useQuery({
    queryKey: ["base-stocks"],
    queryFn: baseStocks,
    enabled: wanted && !direct && q.replace(/^\$/, "").length >= 2,
    staleTime: 60_000,
  });
  // A pasted address: the coin is looked up and shown as a row to click (founder 2026-12-02: show it, don't jump).
  const pastedCoin = useQuery({
    queryKey: ["address-coin", q.toLowerCase()],
    enabled: wanted && direct !== null && !showcase,
    staleTime: 60_000,
    retry: 1,
    queryFn: async (): Promise<Row[]> => {
      if (isSolanaAddress(q)) {
        const c = await solanaCoin(q);
        return c ? [{ key: `sol:${q}`, href: `/sol/${q}`, symbol: c.symbol || "COIN", name: c.name, chain: "Solana", right: c.price !== undefined ? fmtPrice(c.price) : "" }] : [];
      }
      const found = await coinsByAddress(q);
      return found.map(({ chain, coin: c }) => ({
        key: `${chain}:${q}`,
        href: chain === "bsc" ? `/bnb/${q}` : chain === "robinhood" ? `/rh/${q}` : chain === "elysium" ? `/ely/${q}` : `/token/${q}`,
        symbol: c.symbol || "COIN",
        name: c.name,
        chain: chain === "bsc" ? "BNB" : chain === "robinhood" ? "Robinhood" : chain === "elysium" ? "Elysium" : "Base",
        right: c.price !== undefined ? fmtPrice(c.price) : "",
      }));
    },
  });
  const short = `${q.slice(0, 6)}…${q.slice(-4)}`;
  // Not found (a brand-new coin, or the lookup is busy): still a row to open it, its chain guessed as before.
  const directRows: Row[] = showcase
    ? [{ key: "showcase", href: showcasePath(showcase), symbol: showcase.symbol, name: showcase.name, chain: "Base", right: "" }]
    : pastedCoin.data && pastedCoin.data.length > 0
      ? pastedCoin.data
      : pastedCoin.isFetching
        ? []
        : [{ key: "open", href: "", symbol: short, name: "Open this coin", chain: isSolanaAddress(q) ? "Solana" : "Base", right: "" }];
  const cruxTokens = new Set((feed.data ?? []).map((h) => h.token.toLowerCase()));
  const tradable = new Map((stocks.data ?? []).map((c) => [c.address.toLowerCase(), c]));
  const stockHits = direct ? [] : searchStocks(q).filter((s) => tradable.has(s.address.toLowerCase()));
  const stockAddrs = new Set(stockHits.map((s) => s.address.toLowerCase()));
  // The real stock's price: other chains' rows wearing its ticker but priced unlike it are junk pools.
  const refPrice = stockHits[0] ? tradable.get(stockHits[0].address.toLowerCase())?.price : undefined;
  const real = (r: Row & { price?: number }) => !isMispricedLookalike(r.symbol, r.price, q, refPrice);
  const hits: Row[] = direct
    ? directRows
    : [
        ...stockHits.map((st) => {
          const c = tradable.get(st.address.toLowerCase());
          return {
            key: `stock:${st.address}`,
            href: `/base/${st.address}`,
            symbol: st.symbol,
            name: `${st.name} · ${st.etf ? "ETF" : "Stock"}`,
            chain: "Base" as const,
            right: c?.price !== undefined ? fmtPrice(c.price) : "",
          };
        }),
        ...search(feed.data ?? [], q).map((h) => ({
          key: h.key,
          href: `/launch/v${h.version}/${h.auctionId}`,
          symbol: h.symbol || "TOKEN",
          name: h.name,
          chain: "Base" as const,
          right: PHASE[h.phase] ?? h.phase,
        })),
        ...(solana.data ?? []).map((c) => ({
          key: `sol:${c.mint}`,
          href: `/sol/${c.mint}`,
          symbol: c.symbol || "COIN",
          name: c.name,
          chain: "Solana" as const,
          right: c.price !== undefined ? fmtPrice(c.price) : "",
          price: c.price,
        })).filter(real),
        ...(baseCoins.data ?? [])
          .filter((c) => !cruxTokens.has(c.address.toLowerCase()) && !stockAddrs.has(c.address.toLowerCase()) && !isFakeStock(c.symbol, c.address))
          .map((c) => ({
            key: `base:${c.address}`,
            href: `/base/${c.address}`,
            symbol: c.symbol || "COIN",
            name: c.name,
            chain: "Base" as const,
            right: c.price !== undefined ? fmtPrice(c.price) : "",
          })),
        ...(bnb.data ?? []).map((c) => ({
          key: `bnb:${c.address}`,
          href: `/bnb/${c.address}`,
          symbol: c.symbol || "COIN",
          name: c.name,
          chain: "BNB" as const,
          right: c.price !== undefined ? fmtPrice(c.price) : "",
          price: c.price,
        })).filter(real),
        ...(rhCoins.data ?? []).map((c) => ({
          key: `rh:${c.address}`,
          href: `/rh/${c.address}`,
          symbol: c.symbol || "COIN",
          name: c.name,
          chain: "Robinhood" as const,
          right: c.price !== undefined ? fmtPrice(c.price) : "",
          price: c.price,
        })).filter(real),
        ...(elyCoins.data ?? []).map((c) => ({
          key: `ely:${c.address}`,
          href: `/ely/${c.address}`,
          symbol: c.symbol || "COIN",
          name: c.name,
          chain: "Elysium" as const,
          right: c.price !== undefined ? fmtPrice(c.price) : "",
          price: c.price,
        })).filter(real),
      ];

  const go = (href: string) => {
    setOpen(false);
    setValue("");
    // The search box has focus whenever a result is picked; blurring what's focused closes the keyboard on phones.
    (document.activeElement as HTMLElement | null)?.blur();
    router.push(href);
    onDone?.();
  };
  /** A full address: Solana's opens its coin; a 0x one opens on BNB Chain or Robinhood Chain when that's where it trades, else on Base. */
  const goAddress = async (address: string) => {
    const sc = findShowcase(address);
    if (sc) return go(showcasePath(sc));
    if (isSolanaAddress(address)) return go(`/sol/${address}`);
    const chain = await chainOf0x(address);
    go(chain === "bnb" ? `/bnb/${address}` : chain === "robinhood" ? `/rh/${address}` : chain === "elysium" ? `/ely/${address}` : `/token/${address}`);
  };
  const pick = (h: Row) => (h.href ? go(h.href) : void goAddress(q));
  const submit = () => {
    if (hits[active]) pick(hits[active]);
    else if (direct) void goAddress(q);
  };

  return (
    <div className={`relative ${className}`}>
      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
        className="flex items-center gap-1.5"
      >
        <label htmlFor={uid} className="sr-only">
          Search a ticker or paste a contract address
        </label>
        <input
          ref={box}
          id={uid}
          type="search"
          autoComplete="off"
          spellCheck={false}
          placeholder="Search or paste a coin address"
          value={value}
          autoFocus={autoFocus}
          onFocus={() => {
            setWanted(true);
            setOpen(true);
          }}
          onBlur={() => setTimeout(() => setOpen(false), 120)}
          onChange={(e) => {
            setValue(e.target.value);
            setWanted(true);
            setActive(0);
            setOpen(true);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setActive((a) => Math.min(a + 1, Math.max(0, hits.length - 1)));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setActive((a) => Math.max(0, a - 1));
            } else if (e.key === "Escape") {
              setOpen(false);
              box.current?.blur();
            }
          }}
          role="combobox"
          aria-expanded={open && hits.length > 0}
          aria-controls={`${uid}-list`}
          aria-activedescendant={open && hits[active] ? `${uid}-${active}` : undefined}
          className="h-9 w-full min-w-0 rounded-lg border border-line bg-void/60 px-3 font-mono text-[12.5px] text-chrome outline-none placeholder:font-sans placeholder:text-dim focus:border-chrome/50 [&::-webkit-search-cancel-button]:hidden"
        />
        <button
          type="submit"
          disabled={!direct && hits.length === 0}
          className="sr-only focus:not-sr-only focus:h-9 focus:shrink-0 focus:rounded-lg focus:border focus:border-line-2 focus:px-3 focus:text-[12px] focus:text-chrome"
        >
          {direct ? "Open" : "Go"}
        </button>
      </form>

      {open && q.length > 0 && (direct || hits.length > 0 || pastedCoin.isFetching || feed.isFetching || solana.isFetching || bnb.isFetching || baseCoins.isFetching || rhCoins.isFetching || feed.data) && (
        <ul
          id={`${uid}-list`}
          role="listbox"
          className="absolute right-0 top-[calc(100%+6px)] z-50 w-[min(340px,calc(100vw-2rem))] overflow-hidden rounded-lg border border-line-2 bg-panel shadow-xl"
        >
          {direct && hits.length === 0 ? (
            <li className="px-3 py-2.5 text-[12px] text-dim">
              Looking up <span className="font-mono text-chrome">{short}</span>…
            </li>
          ) : hits.length > 0 ? (
            hits.map((h, i) => (
              <li
                key={h.key}
                id={`${uid}-${i}`}
                role="option"
                aria-selected={i === active}
                onMouseDown={(e) => e.preventDefault()}
                onMouseEnter={() => setActive(i)}
                onClick={() => pick(h)}
                className={`flex cursor-pointer items-center justify-between gap-3 px-3 py-2 ${i === active ? "bg-tint/[0.04]" : ""}`}
              >
                <span className="min-w-0 truncate">
                  <span className="text-[13px] text-chrome">${h.symbol}</span>{" "}
                  <span className="text-[11.5px] text-dim">{h.name}</span>
                </span>
                <span className="flex shrink-0 items-center gap-2">
                  <span className="font-mono text-[10.5px] text-dim">{h.right}</span>
                  <span className="rounded border border-line px-1.5 py-px text-[9.5px] uppercase tracking-[0.1em] text-muted">{h.chain}</span>
                </span>
              </li>
            ))
          ) : (
            <li className="px-3 py-2.5 text-[12px] text-dim">{feed.isFetching || solana.isFetching || bnb.isFetching || baseCoins.isFetching || rhCoins.isFetching ? "Searching…" : "No coin matches"}</li>
          )}
        </ul>
      )}
    </div>
  );
}

/**
 * Search on a phone (or any screen too narrow for the header's box): a search button that opens a full-width search
 * bar under the header. Pasting an address there shows the coin to tap, as on desktop.
 */
export function MobileSearch({ className = "" }: { className?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label="Search coins"
        className={`grid h-9 w-9 place-items-center rounded-[4px] border border-line-2 text-chrome ${className}`}
      >
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.5-3.5" />
        </svg>
      </button>
      {open && (
        <div className="fixed inset-x-0 top-14 z-[90] border-b border-line bg-panel px-4 py-3">
          <TokenSearch autoFocus onDone={() => setOpen(false)} />
        </div>
      )}
    </>
  );
}
