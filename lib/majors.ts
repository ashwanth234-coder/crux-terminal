/**
 * The big coins trade on several chains, but to a trader they are one coin: a list of every chain shows each once.
 * ETH is Base's own; Bitcoin is Coinbase's on Solana (its deepest market of the three, at the 0.15% fee for large
 * coins). The other versions stay tradable by search, by address and in the terminal's one-chain lists.
 */
const REPEATS = new Set(
  [
    "bnb:0x2170Ed0880ac9A755fd29B2688956BD959F933F8", // ETH on BNB Chain
    "sol:7vfCXTUXx5WJV5JADk17DUJ4ksgau7utNKj4b963voxs", // ETH on Solana
    "bnb:0x7130d2A12B9BCbFAe4f2634d864A1Ee1Ce3Ead9c", // BTCB on BNB Chain
    "base:0xcbB7C0000aB88B473b1f5aFd9ef808440eed33Bf", // cbBTC on Base
  ].map((k) => k.toLowerCase()),
);

/** `key`: "chain:address", as the lists key their rows. */
export const isRepeatMajor = (key: string) => REPEATS.has(key.toLowerCase());

/** The four every trader looks for, in the order they expect; the rest follow by market cap. */
const LEAD = ["sol:cbbtcf3aa214zXHbiAZQwf4122FBYbraNdFqgw4iMij", "base:0x4200000000000000000000000000000000000006", "bnb:0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c", "sol:So11111111111111111111111111111111111111112"].map((k) => k.toLowerCase());
/** Bitcoin, ETH and BNB are read from a wrapped coin, whose market cap covers only the wrapped part: not shown. */
export const isWrappedMajor = (key: string) => LEAD.indexOf(key.toLowerCase()) >= 0 && !key.toLowerCase().startsWith("sol:so1");

export function byRank(a: { key: string; mcap?: number }, b: { key: string; mcap?: number }): number {
  const at = (k: string) => (LEAD.includes(k.toLowerCase()) ? LEAD.indexOf(k.toLowerCase()) : LEAD.length);
  return at(a.key) - at(b.key) || (b.mcap ?? 0) - (a.mcap ?? 0);
}
