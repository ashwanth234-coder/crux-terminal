/**
 * Pictures for brand-new BNB Chain, Base and Robinhood Chain coins that GeckoTerminal has none for yet (founder
 * 2026-12-04: "why no image is loaded in the new coins" — live, 19 of Base's 20 newest had none there, and none on
 * DexScreener either). About half the launchpads store the picture in the coin itself: tokenURI(), contractURI() or
 * imageUrl() gives a link, an IPFS address or inline JSON whose `image` is the picture. Read on the server only
 * (/api/market), one batched node call per list, remembered per coin.
 */

export type ArtNetwork = "bsc" | "base" | "robinhood" | "elysium";

const RPC: Record<ArtNetwork, string> = {
  base: "https://base-rpc.publicnode.com",
  bsc: "https://bsc-rpc.publicnode.com",
  robinhood: "https://rpc.mainnet.chain.robinhood.com",
  // Elysium launchpads (launchblitz) keep a JSON link in tokenURI()/logo() whose `image` is the picture (live 2026-12-17).
  elysium: "https://elysium-rpc.publicnode.com",
};

/** ipfs.io refuses many coin pictures ("blocked") and Pinata's public gateway puts up a bot check; Filebase serves them. */
const GATEWAY = "https://ipfs.filebase.io/ipfs/";

const SELECTORS = [
  "0x3c130d90", // tokenURI()
  "0xe8a3d485", // contractURI()
  "0xaba83150", // imageUrl()
  "0xfb7f21eb", // logo(): Pons (Robinhood Chain) keeps an IPFS picture here
] as const;

/** An IPFS address or a public-gateway link as a Filebase link; any other https link as is; anything else null. */
export function pictureUrl(u: unknown): string | null {
  if (typeof u !== "string") return null;
  const s = u.trim();
  if (!s) return null;
  const cid = /^ipfs:\/\/(?:ipfs\/)?(.+)$/i.exec(s)?.[1] ?? /^https:\/\/[^/]+\/ipfs\/(.+)$/i.exec(s)?.[1];
  if (cid) return GATEWAY + cid;
  if (/^https:\/\/\S+$/i.test(s)) return s;
  if (/^data:image\/(png|jpe?g|webp|gif);base64,/i.test(s) && s.length <= 100_000) return s;
  return null;
}

/** Decodes an eth_call result holding one ABI string; null when it isn't one. */
export function abiString(hex: unknown): string | null {
  if (typeof hex !== "string" || hex.length < 130 || !hex.startsWith("0x")) return null;
  try {
    const body = hex.slice(2);
    const offset = parseInt(body.slice(0, 64), 16) * 2;
    const len = parseInt(body.slice(offset, offset + 64), 16);
    if (!Number.isFinite(len) || len <= 0 || len > 200_000) return null;
    const bytes = body.slice(offset + 64, offset + 64 + len * 2);
    if (bytes.length !== len * 2) return null;
    return Buffer.from(bytes, "hex").toString("utf8");
  } catch {
    return null;
  }
}

const imageOf = (j: unknown): string | null => {
  if (!j || typeof j !== "object") return null;
  const o = j as Record<string, unknown>;
  return pictureUrl(o.image) ?? pictureUrl(o.image_url) ?? pictureUrl(o.imageUrl) ?? pictureUrl(o.logo);
};

async function fetchJsonOrImage(url: string, ms: number): Promise<string | null> {
  const r = await fetch(url, { signal: AbortSignal.timeout(ms), headers: { "user-agent": "Mozilla/5.0" } });
  if (!r.ok) return null;
  const type = r.headers.get("content-type") ?? "";
  if (type.startsWith("image/")) return url;
  const text = await r.text();
  if (text.length > 200_000) return null;
  try {
    return imageOf(JSON.parse(text));
  } catch {
    return null;
  }
}

/** The picture behind one stored value: inline JSON, a JSON link, or the picture's own link. */
export async function resolveStored(value: string, ms = 3_000): Promise<string | null> {
  const v = value.trim();
  if (!v) return null;
  const inline = /^data:application\/json(;base64)?,([\s\S]*)$/i.exec(v);
  if (inline) {
    try {
      return imageOf(JSON.parse(inline[1] ? Buffer.from(inline[2], "base64").toString("utf8") : decodeURIComponent(inline[2])));
    } catch {
      return null;
    }
  }
  if (v.startsWith("{")) {
    try {
      return imageOf(JSON.parse(v));
    } catch {
      return null;
    }
  }
  const url = pictureUrl(v);
  if (!url || url.startsWith("data:")) return url;
  if (/\.(png|jpe?g|webp|gif)(\?.*)?$/i.test(url)) return url;
  return fetchJsonOrImage(url, ms).catch(() => null);
}

/** four.meme mints its coins at addresses ending in ffff or 4444 and keeps their pictures on its own site, not in the coin. */
export const FOUR_MEME_ADDRESS = /(ffff|4444)$/i;

async function fourMemeArt(address: string): Promise<string | null> {
  try {
    const r = await fetch(`https://four.meme/meme-api/v1/private/token/get/v2?address=${address}`, {
      signal: AbortSignal.timeout(3_000),
      headers: { "user-agent": "Mozilla/5.0" },
    });
    if (!r.ok) return null;
    const j = (await r.json()) as { data?: { image?: unknown } | null };
    return pictureUrl(j?.data?.image);
  } catch {
    return null;
  }
}

type Seen = { art: string | null; at: number };
const seen = new Map<string, Seen>();
const pending = new Map<string, Promise<string | null>>();
/** A coin with no picture is asked again after 10 minutes (a slow gateway shouldn't hide it for good). */
const RETRY_MS = 10 * 60_000;

/** Coins per node request: Robinhood Chain's node fails a batch of 100 calls (live 2026-12-04), 5 coins x 4 calls is fine. */
const PER_BATCH = 5;

async function readAll(network: ArtNetwork, addresses: string[]): Promise<Map<string, string | null>> {
  const calls = addresses.flatMap((a, i) =>
    SELECTORS.map((data, j) => ({ jsonrpc: "2.0", id: i * SELECTORS.length + j, method: "eth_call", params: [{ to: a, data }, "latest"] })),
  );
  const size = PER_BATCH * SELECTORS.length;
  const chunks = Array.from({ length: Math.ceil(calls.length / size) }, (_, k) => calls.slice(k * size, (k + 1) * size));
  const answers = await Promise.all(
    chunks.map((chunk) =>
      fetch(RPC[network], {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(chunk),
        signal: AbortSignal.timeout(4_000),
      })
        .then((r) => r.json() as Promise<{ id: number; result?: string }[]>)
        .catch(() => []),
    ),
  );
  const byId = new Map(answers.flatMap((out) => (Array.isArray(out) ? out : [])).map((o) => [o.id, o.result]));
  const stored = new Map<string, string | null>();
  addresses.forEach((a, i) => {
    let v: string | null = null;
    for (let j = 0; j < SELECTORS.length && !v; j++) v = abiString(byId.get(i * SELECTORS.length + j));
    stored.set(a, v);
  });
  return stored;
}

/**
 * Fills `icon` on coins that have none, from what the coin stores. Waits at most `budgetMs`; pictures still loading
 * then land in the memory for the next read (the list refreshes every 20-30 s).
 */
export async function fillCoinArt<T extends { address: string; icon?: string }>(network: ArtNetwork, coins: T[], budgetMs = 3_500): Promise<T[]> {
  const now = Date.now();
  const missing = [...new Set(coins.filter((c) => !c.icon).map((c) => c.address.toLowerCase()))].filter((a) => {
    const s = seen.get(`${network}:${a}`);
    return !(s && (s.art || now - s.at < RETRY_MS)) && !pending.has(`${network}:${a}`);
  });
  if (missing.length) {
    const job = readAll(network, missing).catch(() => new Map<string, string | null>());
    for (const a of missing) {
      const key = `${network}:${a}`;
      const p = job
        .then((stored) => {
          const v = stored.get(a);
          return v ? resolveStored(v) : null;
        })
        .catch(() => null)
        .then((art) => (art || network !== "bsc" || !FOUR_MEME_ADDRESS.test(a) ? art : fourMemeArt(a)))
        .then((art) => {
          if (seen.size > 5_000) seen.clear();
          seen.set(key, { art, at: Date.now() });
          pending.delete(key);
          return art;
        });
      pending.set(key, p);
    }
  }
  const waiting = coins.filter((c) => !c.icon).map((c) => pending.get(`${network}:${c.address.toLowerCase()}`)).filter(Boolean);
  if (waiting.length) await Promise.race([Promise.all(waiting), new Promise((r) => setTimeout(r, budgetMs))]);
  return coins.map((c) => {
    if (c.icon) return c;
    const art = seen.get(`${network}:${c.address.toLowerCase()}`)?.art;
    return art ? { ...c, icon: art } : c;
  });
}
