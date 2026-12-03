import { createPublicClient, fallback, http } from "viem";
import { base } from "viem/chains";
import { BASE_RPCS } from "./network.ts";
import { cachedReads } from "./readCache.ts";

/**
 * Base mainnet reads for the coin pages (a Crux launch's rules, "is this a Crux coin"): through Crux's server's shared
 * read cache in New York first (one answer for every open page, close to US viewers), then the public Base nodes.
 * These went straight to mainnet.base.org, every 15 s per page (2026-12-03 speed check).
 */
export const baseReads = createPublicClient({ chain: base, transport: cachedReads(fallback(BASE_RPCS.map((u) => http(u, { timeout: 8_000 })))) });
