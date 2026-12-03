import { RELAY_URL } from "./readCache.ts";

let last: { at: number; value: Promise<Record<string, unknown>> } | null = null;

/**
 * Crux's server's /v1/health (which switches are on, which chains trade), one read shared by everything on the page
 * for 15 s. Each switch used to read it on its own: up to six reads per page load (2026-12-03 speed check).
 */
export function serverHealth(): Promise<Record<string, unknown>> {
  if (last && Date.now() - last.at < 15_000) return last.value;
  const value = fetch(`${RELAY_URL}/v1/health`).then((r) => {
    if (!r.ok) throw new Error(`health ${r.status}`);
    return r.json() as Promise<Record<string, unknown>>;
  });
  const mine = { at: Date.now(), value };
  last = mine;
  value.catch(() => {
    if (last === mine) last = null;
  });
  return value;
}
