/** A coin's own page on Crux: /sol/, /base/, /bnb/ or /rh/ and its address; a Crux launch its launch page (/terminal/ finds it). Pure. */
export function coinHref(c: { chain: string; address: string; crux?: boolean }): string {
  if (c.crux) return `/terminal/${c.address}`;
  const dir = c.chain === "solana" ? "sol" : c.chain === "robinhood" ? "rh" : c.chain === "elysium" ? "ely" : c.chain === "bsc" ? "bnb" : c.chain;
  return `/${dir}/${c.address}`;
}
