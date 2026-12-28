"use client";

import { useCallback, useRef, useState } from "react";
import { useIdentityToken, usePrivy, usePrivyClient_experimental } from "@privy-io/react-auth";
import { useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { zeroAddress } from "viem";
import { useReadContract } from "wagmi";
import { useCruxAccount } from "@/hooks/useCruxAccount";
import { TESTNET } from "@/lib/chains";
import { TESTNET_USDC } from "@/lib/intents";
import { RELAY_URL } from "@/lib/session";
import { useBnbTrading, useChainLive, useWalletTrading } from "@/hooks/useBnbTrading";
import { otherMoney, type NativePrices, type OtherCoin } from "@/lib/otherMoney";
import { buySolanaFromAccount, cruxAccountSolanaAbi, linkSolanaWallet, quoteMinOut, walletBytes32 } from "@/lib/solanaAccount";

export type SolanaHoldings = {
  wallet: string;
  sol: bigint;
  /** Solana USDC (6 decimals): real money, part of the one balance. */
  usdc: bigint;
  coin: { amount: bigint; decimals: number | null } | null;
  token: { name?: string; symbol?: string; icon?: string; usdPrice?: number; decimals?: number } | null;
};

export type SolanaTradeResult =
  | { kind: "idle" }
  | { kind: "busy"; label: string }
  /** `confirmed` turns true once Solana confirms it; "Bought" shows the moment it's sent, as fast terminals do. */
  | { kind: "done"; side: "buy" | "sell"; how: "direct" | "account"; signature?: string; orderId?: string | null; fee?: bigint; ms: number; confirmed: boolean }
  | { kind: "error"; message: string };

/** Re-reads every chain's wallet balance (all coins' pages and the header's one balance) right after a trade. */
export function refreshBalances(qc: QueryClient) {
  void qc.invalidateQueries({ predicate: (q) => typeof q.queryKey[0] === "string" && /^crux-(solana|bnb|base|robinhood|elysium)-holdings$|^crux-positions$/.test(q.queryKey[0] as string) });
}

export async function relay<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(`${RELAY_URL}${path}`, { method: "POST", headers: { "Content-Type": "text/plain;charset=UTF-8" }, body: JSON.stringify(body) });
  const json = (await res.json().catch(() => ({}))) as T & { ok?: boolean; error?: string };
  if (!json.ok) throw new Error(json.error ?? `The relay said ${res.status}`);
  return json;
}

/**
 * Solana coins from the one Crux account, for every screen that trades them. A buy picks its route by itself:
 *   - Solana USDC already covers it (after a sell, or a Solana deposit): a direct Solana trade, ~2 s, real money;
 *   - otherwise: paid from the Crux account's USDC (CruxAccountV3.tradeSolana), linking the Solana wallet silently the
 *     first time. On Base Sepolia that path is a dry run on Crux's side: checked, then refunded.
 * A sell is always direct; its USDC stays on Solana as part of the balance (Rule B).
 *
 * Speed: pointing at Buy or Sell prepares that exact trade on the server (routed and signed, not sent); the click then
 * only sends it, and "Bought" shows the moment it's sent, confirmed a moment later.
 */
export function useSolanaTrading(mint: string | null) {
  const crux = useCruxAccount();
  const { getAccessToken } = usePrivy();
  const privyClient = usePrivyClient_experimental();
  const { identityToken } = useIdentityToken();
  const [result, setResult] = useState<SolanaTradeResult>({ kind: "idle" });
  /** When each trade was last prepared, so pointing at a button again doesn't prepare it twice (the server keeps it 8 s). */
  const preparedAt = useRef(new Map<string, number>());
  const qc = useQueryClient();

  const tokens = useCallback(async () => {
    const token = await getAccessToken();
    if (!token) throw new Error("Log in first.");
    return { token, privyToken: (await privyClient.getAccessToken()) ?? undefined, identityToken: identityToken ?? undefined };
  }, [getAccessToken, privyClient, identityToken]);

  const holdings = useQuery({
    queryKey: ["crux-solana-holdings", crux.owner, mint],
    enabled: crux.loggedIn && crux.owner !== null,
    refetchInterval: 15_000,
    queryFn: async (): Promise<SolanaHoldings> => {
      const h = await relay<{ wallet: string; sol: string; usdc: string; coin: { amount: string; decimals: number | null } | null; token: SolanaHoldings["token"] }>(
        "/v1/solana/holdings",
        { token: (await tokens()).token, ...(mint ? { mint } : {}) },
      );
      return { wallet: h.wallet, sol: BigInt(h.sol), usdc: BigInt(h.usdc), coin: h.coin ? { amount: BigInt(h.coin.amount), decimals: h.coin.decimals } : null, token: h.token };
    },
  });

  // The account's bound Solana wallet (zero until linked). A new account (FactoryV4) has the function; an older one
  // doesn't, and simply reads as not linked.
  const linked = useReadContract({
    chainId: TESTNET.id,
    address: crux.account ?? zeroAddress,
    abi: cruxAccountSolanaAbi,
    functionName: "solanaWallet",
    query: { enabled: crux.account !== null && crux.deployed, staleTime: 60_000 },
  });

  /** Prepares a direct trade ahead of the click (the trader is pointing at its button). Quiet: errors show on the click. */
  const prepare = useCallback(
    (side: "buy" | "sell", amount: bigint | "all", opts: { turbo?: boolean; slippageBps?: number } = {}) => {
      if (!mint) return;
      const h = holdings.data;
      if (side === "buy" && (!h || typeof amount !== "bigint" || h.usdc < amount)) return; // paid from the account: nothing to prepare
      const key = `${side}|${amount}|${opts.turbo === true}`;
      const last = preparedAt.current.get(key) ?? 0;
      // Each exact trade at most every 6 s; any trade at most every 0.7 s (a pointer sweeping across the buttons
      // shouldn't prepare all of them: every head start costs a price route).
      const any = preparedAt.current.get("*") ?? 0;
      if (Date.now() - last < 6_000 || Date.now() - any < 700) return;
      preparedAt.current.set(key, Date.now());
      preparedAt.current.set("*", Date.now());
      void tokens()
        .then((t) => relay("/v1/solana/prepare", { ...t, side, mint, amount: amount.toString(), turbo: opts.turbo === true, slippageBps: opts.slippageBps ?? "auto" }))
        .catch(() => preparedAt.current.delete(key));
    },
    [mint, holdings.data, tokens],
  );

  /** Sends a direct trade; shows it as done the moment it's sent, then waits for Solana's confirmation. */
  const direct = useCallback(
    async (side: "buy" | "sell", amount: bigint | "all", opts: { turbo?: boolean; slippageBps?: number; deskUsd?: number }, t0: number) => {
      preparedAt.current.delete(`${side}|${amount}|${opts.turbo === true}`);
      const r = await relay<{ signature: string; fee: string; pending?: boolean }>("/v1/solana/trade", {
        ...(await tokens()),
        side,
        mint,
        amount: amount.toString(),
        turbo: opts.turbo === true,
        // None set: Crux sets it from how the coin trades (auto: 2% majors, 5% older coins, 10-15% new and fast ones).
        slippageBps: opts.slippageBps ?? "auto",
        // An Ask Crux buy whose card showed the Desk Check: the server reads its red items again before sending.
        ...(side === "buy" && opts.deskUsd ? { deskCheck: opts.deskUsd } : {}),
      });
      const sent = { kind: "done" as const, side, how: "direct" as const, signature: r.signature, fee: BigInt(r.fee), ms: Math.round(performance.now() - t0) };
      setResult({ ...sent, confirmed: !r.pending });
      if (r.pending) {
        const s = await relay<{ status: string; error?: string }>("/v1/solana/status", { signature: r.signature });
        if (s.status === "failed") throw new Error(s.error ?? "The trade didn't go through. Nothing was spent but the network fee.");
        setResult({ ...sent, confirmed: s.status === "confirmed" });
      }
      refreshBalances(qc);
    },
    [mint, tokens, qc],
  );

  const buy = useCallback(
    async (usdc6: bigint, opts: { turbo?: boolean; slippageBps?: number; deskUsd?: number } = {}) => {
      if (!mint) return;
      const t0 = performance.now();
      const h = holdings.data;
      try {
        // Base mainnet (Option A): always the direct trade from Solana cash (moved here first by useCashMove when
        // needed; the server checks the balance). The account-paid route needs Crux's own money on Solana: Sepolia only.
        if ((h && h.usdc >= usdc6) || TESTNET.testnet !== true) {
          setResult({ kind: "busy", label: "Buying…" });
          await direct("buy", usdc6, opts, t0);
        } else {
          if (!crux.sign || !crux.owner || !crux.account) throw new Error("Your account is still loading. Try again in a moment.");
          if ((crux.usdc ?? BigInt(0)) < usdc6) throw new Error("Not enough in your balance. Add money first.");
          if (!h) throw new Error("Still reading your balance. Try again in a moment.");
          setResult({ kind: "busy", label: "Buying from your balance…" });
          if (!linked.data || BigInt(linked.data) === BigInt(0) || linked.data.toLowerCase() !== walletBytes32(h.wallet).toLowerCase()) {
            await linkSolanaWallet(crux.sign, crux.owner, crux.account, h.wallet);
            void linked.refetch();
          }
          const minOut = await quoteMinOut(mint, usdc6 - (usdc6 * BigInt(50)) / BigInt(10_000));
          const r = await buySolanaFromAccount(crux.sign, crux.owner, crux.account, { usdc: TESTNET_USDC, amountIn: usdc6, mint, minAmountOut: minOut });
          setResult({ kind: "done", side: "buy", how: "account", orderId: r.orderId, ms: Math.round(performance.now() - t0), confirmed: true });
          crux.refresh();
        }
        void holdings.refetch();
      } catch (e) {
        setResult({ kind: "error", message: (e as Error).message });
      }
    },
    [mint, holdings, crux, linked, direct],
  );

  /** Sells `amount` of the coin's base units, or "all" (the coin's account is then closed: Rule A). */
  const sell = useCallback(
    async (amount: bigint | "all", opts: { turbo?: boolean; slippageBps?: number } = {}) => {
      if (!mint) return;
      const t0 = performance.now();
      setResult({ kind: "busy", label: "Selling…" });
      try {
        await direct("sell", amount, opts, t0);
      } catch (e) {
        setResult({ kind: "error", message: (e as Error).message });
      }
    },
    [mint, direct],
  );

  return { holdings: holdings.data ?? null, loading: holdings.isLoading, prepare, buy, sell, result, clear: () => setResult({ kind: "idle" }) };
}

/**
 * The one balance. On Base mainnet (Option A): the cash in the login's own wallets on every chain (Base USDC, Solana
 * USDC, BNB Chain USDT, Robinhood Chain USDG, Elysium USDC), added together: what trades, orders, the Desk and launches can spend.
 * The Protected Savings Vault (the Crux account on Base) is NOT in it: its money only trades on its own path or goes to
 * the bound wallet (founder 2026-12-02: "so overall cash is .48? update it accordingly"), so it's reported apart as
 * `account`. On Base Sepolia the vault holds test USDC and the wallets real money: never added either way.
 * `perChain` is cash ready to trade on each chain (6 decimals).
 */
export function useOneBalance(): {
  account: bigint | null;
  solana: bigint | null;
  testnet: boolean;
  /** Robinhood Chain is in only once its trading is on (a chain the moves can't reach yet would hold the rest up). */
  perChain: { base: bigint | null; solana: bigint | null; bnb: bigint | null; robinhood?: bigint | null; elysium?: bigint | null };
  total: bigint | null;
  /** SOL / ETH / BNB the login sent that isn't cash: shown beside the balance so it never reads as a silent $0. */
  other: OtherCoin[];
} {
  const crux = useCruxAccount();
  const { holdings } = useSolanaTrading(null);
  const bnb = useBnbTrading(null).holdings;
  const baseWallet = useWalletTrading("base", null).holdings;
  const rhOn = useChainLive("robinhoodTrading") === true;
  const rhWallet = useWalletTrading("robinhood", null).holdings;
  // Elysium (2026-12-15) likewise: in once its trading is on.
  const elyOn = useChainLive("elysiumTrading") === true;
  const elyWallet = useWalletTrading("elysium", null).holdings;
  const testnet = TESTNET.testnet === true;
  // BNB Chain's USDT counts 18 decimals: scaled to 6.
  const bnb6 = bnb ? bnb.cash / BigInt(1e12) : null;
  const base6 = !testnet && baseWallet ? baseWallet.cash : null;
  // Robinhood Chain's USDG counts 6 decimals.
  const rh6 = !testnet && rhOn ? (rhWallet?.cash ?? null) : null;
  // Elysium's USDC counts 6 decimals.
  const ely6 = !testnet && elyOn ? (elyWallet?.cash ?? null) : null;
  const sol6 = holdings?.usdc ?? null;
  // Only asked for when a wallet holds some gas coin worth valuing.
  const anyNative = !!(holdings?.sol || baseWallet?.bnb || bnb?.bnb || rhWallet?.bnb || elyWallet?.bnb);
  const prices = useNativePrices(!testnet && anyNative);
  // The real cash outside the vault (6 decimals).
  const real = holdings || bnb || base6 !== null ? (sol6 ?? BigInt(0)) + (bnb6 ?? BigInt(0)) + (base6 ?? BigInt(0)) + (rh6 ?? BigInt(0)) + (ely6 ?? BigInt(0)) : null;
  return {
    account: crux.usdc,
    solana: real,
    testnet,
    perChain: { base: base6, solana: sol6, bnb: bnb6, ...(rhOn && !testnet ? { robinhood: rh6 } : {}), ...(elyOn && !testnet ? { elysium: ely6 } : {}) },
    // Spendable cash only (the vault is `account`, apart).
    total: testnet ? null : real,
    other: testnet ? [] : otherMoney({ sol: holdings?.sol, baseEth: baseWallet?.bnb, bnb: bnb?.bnb, rhEth: rhOn ? rhWallet?.bnb : null, hype: elyOn ? elyWallet?.bnb : null }, prices ?? {}),
  };
}

/** SOL, ETH and BNB in dollars (CoinGecko; Jupiter for SOL when it's busy), read every 5 minutes. */
function useNativePrices(enabled: boolean): NativePrices | undefined {
  return useQuery({
    queryKey: ["native-prices"],
    enabled,
    staleTime: 300_000,
    refetchInterval: 300_000,
    queryFn: async (): Promise<NativePrices> => {
      const g = await fetch("https://api.coingecko.com/api/v3/simple/price?ids=solana,ethereum,binancecoin,hyperliquid&vs_currencies=usd")
        .then((r) => (r.ok ? (r.json() as Promise<Record<string, { usd?: number }>>) : null))
        .catch(() => null);
      let sol = g?.solana?.usd;
      if (!sol) {
        const j = await fetch("https://lite-api.jup.ag/price/v3?ids=So11111111111111111111111111111111111111112")
          .then((r) => (r.ok ? (r.json() as Promise<Record<string, { usdPrice?: number }>>) : null))
          .catch(() => null);
        sol = j?.So11111111111111111111111111111111111111112?.usdPrice;
      }
      return { sol, eth: g?.ethereum?.usd, bnb: g?.binancecoin?.usd, hype: g?.hyperliquid?.usd };
    },
  }).data;
}
