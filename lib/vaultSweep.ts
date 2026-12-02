/** The vault pays out only to its bound wallet; it can become trading cash by itself only when that wallet is the login's own. Pure. */
export function sweepsToTrading(owner: string | null, bound: string | null): boolean {
  return !!owner && !!bound && owner.toLowerCase() === bound.toLowerCase();
}
