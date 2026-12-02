/**
 * Copy-trading a wallet from the command bar ("when <wallet> buys a coin, buy $5 and sell when it sells"), on every
 * chain Crux trades:
 *   - Solana: Crux reads the wallet's holdings from Jupiter's free API every few seconds while the page is open. A coin
 *     it didn't hold before (or holds more of) is a buy. Read from the browser (Jupiter allows cruxprotocol.xyz).
 *   - Base, BNB Chain, Robinhood Chain: Crux's server reads the wallet's swaps from the chain (crux-solver
 *     copywatch.ts, POST /v1/copy/wallet), from the block the last read stopped at, plus what it still holds of the
 *     coins being followed.
 * Holding half or less of what it had after its buy is a sell. One copied coin at a time by default: its other buys
 * are skipped until that coin is sold (copySlotEnd), then its next buy is copied.
 */
import type { CommandChain } from "./commandIntent.ts";
import type { Position, ServerClosed } from "./pnl.ts";
import { RELAY_URL } from "./readCache.ts";

/** Coins that are cash, not trades: never copied (SOL, wrapped SOL, USDC, USDT). */
export const NOT_COPIED = new Set([
  "So11111111111111111111111111111111111111112",
  "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
  "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB",
]);

/** How often the wallet is read. */
export const COPY_EVERY_MS = 8_000;
/** The wallet "sold" once it holds this share (or less) of what it had right after its buy. */
export const SOLD_SHARE = 0.5;

/** The wallet's coins: mint → amount in base units (each mint's accounts added up). */
export type Holdings = Map<string, bigint>;

type JupHoldings = { tokens?: Record<string, { amount?: string }[]> };

/** One read of the wallet's coins, or null when Jupiter couldn't answer (the next read tries again). */
export async function holdingsOf(wallet: string): Promise<Holdings | null> {
  try {
    const r = await fetch(`https://lite-api.jup.ag/ultra/v1/holdings/${wallet}`);
    if (!r.ok) return null;
    const j = (await r.json()) as JupHoldings;
    const out: Holdings = new Map();
    for (const [mint, accounts] of Object.entries(j.tokens ?? {})) {
      const sum = (accounts ?? []).reduce((s, a) => s + BigInt(a.amount ?? "0"), BigInt(0));
      if (sum > BigInt(0)) out.set(mint, sum);
    }
    return out;
  } catch {
    return null;
  }
}

/** What the wallet did between two reads: coins it bought (or added to) and coins it holds less of. Pure. */
export function walletChanges(before: Holdings, after: Holdings): { bought: string[]; less: string[] } {
  const bought: string[] = [];
  const less: string[] = [];
  for (const [mint, amount] of after) {
    if (NOT_COPIED.has(mint)) continue;
    if (amount > (before.get(mint) ?? BigInt(0))) bought.push(mint);
  }
  for (const [mint, amount] of before) {
    if (NOT_COPIED.has(mint)) continue;
    if ((after.get(mint) ?? BigInt(0)) < amount) less.push(mint);
  }
  return { bought, less };
}

/** Whether the wallet has sold a coin: it holds SOLD_SHARE or less of what it had right after its buy. Pure. */
export function hasSold(peak: bigint, now: bigint): boolean {
  return now * BigInt(100) <= peak * BigInt(Math.round(SOLD_SHARE * 100));
}

export const shortWallet = (w: string) => `${w.slice(0, 4)}…${w.slice(-4)}`;

/** The EVM chains a 0x wallet is copied on. */
export type EvmCopyChain = "base" | "bnb" | "robinhood";
/** One read of a 0x wallet on one chain: where to read from next, the coins it bought since, what it holds of `coins`. */
export type EvmWalletRead = { next: number; buys: { coin: string; tx: string }[]; held: Map<string, bigint> };

/** The wallet's swaps on one chain since block `from` (0: start at the newest), or null when the read failed. */
export async function evmWalletRead(chain: EvmCopyChain, wallet: string, from: number, coins: string[]): Promise<EvmWalletRead | null> {
  try {
    const r = await fetch(`${RELAY_URL}/v1/copy/wallet`, { method: "POST", headers: { "Content-Type": "text/plain;charset=UTF-8" }, body: JSON.stringify({ chain, wallet, from, coins }) });
    const j = (await r.json()) as { ok?: boolean; next?: number; buys?: { coin: string; tx: string }[]; held?: Record<string, string> };
    if (!j.ok || typeof j.next !== "number") return null;
    return { next: j.next, buys: j.buys ?? [], held: new Map(Object.entries(j.held ?? {}).map(([c, v]) => [c.toLowerCase(), BigInt(v)])) };
  } catch {
    return null;
  }
}

/** Cash, wrapped coins and majors a wallet swaps into: never copied as "a coin it bought". */
export const CASH_SYMBOL = /^(?:W?ETH|WBNB|BNB|W?SOL|USD[A-Z0-9]*|[A-Z]*USD|DAI|W?BTC|CBBTC|BTCB|STETH|WSTETH|CBETH)$/i;

/** A coin the copy bought and holds a slot for, until it's sold (or the buy never went through). */
export type CopySlot = { chain: CommandChain; coin: string; startedAt: number; seen: boolean };
/** How long a copy buy may take to show in the account before its slot is freed (the buy was skipped or failed). */
export const COPY_BUY_WAIT_MS = 180_000;

const POS_CHAIN = (c: CommandChain) => (c === "bnb" ? "bsc" : c);
const sameCoin = (s: CopySlot, p: { chain: string; coin: string }) => p.chain === POS_CHAIN(s.chain) && (s.chain === "solana" ? p.coin === s.coin : p.coin.toLowerCase() === s.coin.toLowerCase());

/**
 * Whether a copied coin's slot is free again: "sold" once the account closed it (sold in full: take profit, stop loss,
 * the wallet's sell, or by hand) or held it and no longer does; "failed" when the buy never showed up. Marks `seen`
 * when the coin is held. Pure apart from that mark.
 */
export function copySlotEnd(s: CopySlot, positions: readonly Position[], closed: readonly ServerClosed[], now: number): "sold" | "failed" | null {
  // Held: less than 99% of what was bought is sold (as lib/pnl.ts counts a trade closed).
  const held = positions.some((p) => sameCoin(s, p) && BigInt(p.soldUnits) * BigInt(100) < BigInt(p.boughtUnits) * BigInt(99));
  if (held) s.seen = true;
  if (closed.some((c) => sameCoin(s, c) && c.closedAt >= s.startedAt)) return "sold";
  if (s.seen && !held) return "sold";
  if (!s.seen && now - s.startedAt > COPY_BUY_WAIT_MS) return "failed";
  return null;
}
