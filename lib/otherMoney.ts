/**
 * Money a login sent to its Crux wallets that isn't cash: SOL on Solana, ETH on Base or Robinhood Chain, BNB on BNB
 * Chain. Crux trades with cash (USDC / USDT / USDG), so these don't count in the balance, but they must never look like
 * $0: the header and account page say what's there and what it's worth.
 *
 * The EVM wallets hold a little gas Crux tops up itself (bnbtraderelay drip: 0.00005 ETH on the L2s, 0.0006 BNB), so a
 * reserve of twice that is left out: only what the user sent shows. Below $1 nothing is said (dust, not a deposit).
 */
export type OtherCoin = { chain: "solana" | "base" | "bnb" | "robinhood" | "elysium"; symbol: "SOL" | "ETH" | "BNB" | "HYPE"; amount: number; usd: number };
export type NativePrices = { sol?: number; eth?: number; bnb?: number; hype?: number };

// Elysium's gas drip tops a wallet up to 0.002 HYPE (crux-solver bnbtraderelay), so twice that is left out.
const RESERVE = { solana: 0, base: 0.0001, robinhood: 0.0001, bnb: 0.0012, elysium: 0.004 } as const;
const MIN_USD = 1;

export function otherMoney(n: { sol?: bigint | null; baseEth?: bigint | null; bnb?: bigint | null; rhEth?: bigint | null; hype?: bigint | null }, p: NativePrices): OtherCoin[] {
  const out: OtherCoin[] = [];
  const add = (chain: OtherCoin["chain"], symbol: OtherCoin["symbol"], raw: bigint | null | undefined, decimals: number, price: number | undefined) => {
    if (raw === null || raw === undefined || !price || !(price > 0)) return;
    const amount = Number(raw) / 10 ** decimals - RESERVE[chain];
    if (!(amount > 0)) return;
    const usd = amount * price;
    if (usd >= MIN_USD) out.push({ chain, symbol, amount, usd });
  };
  add("solana", "SOL", n.sol, 9, p.sol);
  add("base", "ETH", n.baseEth, 18, p.eth);
  add("bnb", "BNB", n.bnb, 18, p.bnb);
  add("robinhood", "ETH", n.rhEth, 18, p.eth);
  add("elysium", "HYPE", n.hype, 18, p.hype);
  return out;
}

const CHAIN_NAME: Record<OtherCoin["chain"], string> = { solana: "Solana", base: "Base", bnb: "BNB Chain", robinhood: "Robinhood Chain", elysium: "Elysium" };

/** "0.05 SOL ($3.61) and 0.002 ETH on Base ($3.33)". */
export function describeOther(list: OtherCoin[]): string {
  const one = (c: OtherCoin) => `${+c.amount.toPrecision(3)} ${c.symbol}${c.symbol === "ETH" ? ` on ${CHAIN_NAME[c.chain]}` : ""} ($${c.usd.toFixed(2)})`;
  const parts = list.map(one);
  return parts.length <= 1 ? (parts[0] ?? "") : `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}`;
}
