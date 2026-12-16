import { isStable } from "./solanaCoins.ts";
import { onPumpCurve, pumpCurveProgress } from "./pumpCurve.ts";
import type { ScanPool } from "./coinMarket.ts";
import { TOO_FAST_MS } from "./rugSigns.ts";

/**
 * The command bar's scan (lib/commandChat ScanRule): new Solana coins from Jupiter's free lists (newest launches and
 * the hour's most traded), each checked against fixed safety rules before it can be bought. Read from the browser.
 */
export type ScanCoin = {
  mint: string;
  symbol: string;
  name: string;
  price?: number;
  mcap?: number;
  liquidity?: number;
  /** Dollars traded in its last hour (buys + sells). */
  volume1h: number;
  createdAt: number;
  mintOff?: boolean;
  freezeOff?: boolean;
  creatorPct?: number;
  topHoldersPct?: number;
  organic?: string;
  /** How many coins its creator launched (all time), and its price change over 24 h in percent. */
  creatorLaunches?: number;
  change24h?: number;
  /** Its price change over the last 5 minutes, in percent. */
  change5m?: number;
  /** Its price change over the last hour, in percent. */
  change1h?: number;
  holders?: number;
  /** Real people's share of its last hour's trading, in percent (Jupiter's organic volume). */
  organicPct?: number;
  /** When it graduated from its launch curve (ms), when it has. */
  graduatedAt?: number;
  /** A pump.fun coin still on its curve: how far along it is, in percent (100: it graduates). */
  curvePct?: number;
};

type Jup = {
  launchpad?: string;
  graduatedAt?: string;
  graduatedPool?: string;
  id: string;
  name?: string;
  symbol?: string;
  usdPrice?: number;
  mcap?: number;
  liquidity?: number;
  createdAt?: string;
  firstPool?: { createdAt?: string };
  organicScoreLabel?: string;
  holderCount?: number;
  stats1h?: { buyVolume?: number; sellVolume?: number; buyOrganicVolume?: number; sellOrganicVolume?: number; priceChange?: number };
  stats24h?: { priceChange?: number };
  stats5m?: { priceChange?: number };
  audit?: { mintAuthorityDisabled?: boolean; freezeAuthorityDisabled?: boolean; devBalancePercentage?: number; topHoldersPercentage?: number; devMints?: number };
};

/** The safety rules every scanned coin must pass (shown on the scan's card). */
export const SCAN_SAFETY = {
  minLiquidity: 10_000,
  maxCreatorPct: 20,
  maxTopHoldersPct: 60,
  /**
   * A creator who launched this many coins or more is a serial launcher: the pattern behind most pump-and-dumps
   * ($MINELIUS, bought by a scan 2026-11-23 and dumped 76% within the hour: its creator had launched 90).
   */
  maxCreatorLaunches: 10,
  /** Already up this much in 24 h: bought at the top of a pump. */
  maxPump24hPct: 500,
  /** A coin under a day old: up this much in 5 minutes is mid-spike. */
  maxSpike5mPct: 100,
  minHolders: 300,
  /** Base / BNB: this much of the money in its pool locked or burned (else its creator can pull it: a rug). */
  minLpLockedPct: 95,
  /** Bot-looking trading refused. */
  noBots: true,
};

/**
 * Relaxed checks, picked by the trader with a warning (founder 2026-11-30: a "launched in the last 15 minutes, $50k"
 * scan only ever met bot-pushed and serial-launcher coins, so Strict never buys): fewer holders and a smaller pool, any
 * number of the creator's other launches, bot-looking trading and spikes allowed. Never relaxed: nobody can print more
 * or freeze coins, the creator holds under 20%, no warning signs in the code (honeypot, sell tax), the pool money locked
 * on Base and BNB Chain, holders counted. The same limits as the server's (crux-solver scanrules.ts SCAN_RELAXED).
 */
export const SCAN_RELAXED: typeof SCAN_SAFETY = {
  minLiquidity: 5_000,
  maxCreatorPct: 20,
  maxTopHoldersPct: 80,
  maxCreatorLaunches: Number.POSITIVE_INFINITY,
  maxPump24hPct: Number.POSITIVE_INFINITY,
  maxSpike5mPct: Number.POSITIVE_INFINITY,
  minHolders: 100,
  minLpLockedPct: 95,
  noBots: false,
};
const limitsOf = (relaxed?: boolean) => (relaxed ? SCAN_RELAXED : SCAN_SAFETY);
export const SCAN_RELAXED_TEXT = `Relaxed checks: nobody can print more or freeze coins, at least $${SCAN_RELAXED.minLiquidity / 1000}k in its pool and ${SCAN_RELAXED.minHolders} holders (counted), on Base and BNB Chain ${SCAN_RELAXED.minLpLockedPct}% of its pool money locked, no warning signs in its code, the creator holds under ${SCAN_RELAXED.maxCreatorPct}% and the top holders under ${SCAN_RELAXED.maxTopHoldersPct}%. Allowed: serial launchers, bot-looking trading and coins mid-spike.`;
export const RELAXED_WARNING = "Relaxed checks: higher rug risk, no automatic stop loss, and buys fill even if the price moves up to 50%. Only use money you can lose.";
export const SCAN_SAFETY_TEXT = `Safety checks: nobody can print more or freeze coins, at least $${SCAN_SAFETY.minLiquidity / 1000}k in its pool and ${SCAN_SAFETY.minHolders} holders (counted, not guessed), on Base and BNB Chain ${SCAN_SAFETY.minLpLockedPct}% of its pool money locked so its creator can't pull it, the creator holds under ${SCAN_SAFETY.maxCreatorPct}% and hasn't launched ${SCAN_SAFETY.maxCreatorLaunches}+ other coins, the top holders own under ${SCAN_SAFETY.maxTopHoldersPct}%, real (not bot) trading, and not mid-spike (under a day old: not up ${SCAN_SAFETY.maxSpike5mPct}%+ in the last 5 minutes; older: not up ${SCAN_SAFETY.maxPump24hPct}%+ today).`;

/** Real people's share of the hour's trading, when Jupiter gives both figures. */
const organicOf = (t: Jup): { organicPct?: number } => {
  const all = (t.stats1h?.buyVolume ?? 0) + (t.stats1h?.sellVolume ?? 0);
  const real = t.stats1h?.buyOrganicVolume;
  return all > 0 && real !== undefined ? { organicPct: ((real + (t.stats1h?.sellOrganicVolume ?? 0)) / all) * 100 } : {};
};

const toScan = (t: Jup, solUsd?: number): ScanCoin => ({
  mint: t.id,
  symbol: t.symbol ?? "",
  name: t.name ?? "",
  price: t.usdPrice,
  mcap: t.mcap,
  liquidity: t.liquidity,
  volume1h: (t.stats1h?.buyVolume ?? 0) + (t.stats1h?.sellVolume ?? 0),
  createdAt: Date.parse(t.firstPool?.createdAt ?? t.createdAt ?? "") || 0,
  mintOff: t.audit?.mintAuthorityDisabled,
  freezeOff: t.audit?.freezeAuthorityDisabled,
  creatorPct: t.audit?.devBalancePercentage,
  topHoldersPct: t.audit?.topHoldersPercentage,
  organic: t.organicScoreLabel,
  creatorLaunches: t.audit?.devMints,
  change24h: t.stats24h?.priceChange,
  change5m: t.stats5m?.priceChange,
  change1h: t.stats1h?.priceChange,
  holders: t.holderCount,
  ...organicOf(t),
  ...(t.graduatedAt && Date.parse(t.graduatedAt) ? { graduatedAt: Date.parse(t.graduatedAt) } : {}),
  ...(onPumpCurve(t) && pumpCurveProgress(t.usdPrice, solUsd) !== undefined ? { curvePct: pumpCurveProgress(t.usdPrice, solUsd)! * 100 } : {}),
});

/** SOL's price in dollars (Jupiter), for pump.fun curve progress; undefined when it can't be read. */
async function solUsdNow(): Promise<number | undefined> {
  try {
    const r = await fetch("https://lite-api.jup.ag/price/v3?ids=So11111111111111111111111111111111111111112");
    const j = r.ok ? ((await r.json()) as Record<string, { usdPrice?: number }>) : {};
    return j["So11111111111111111111111111111111111111112"]?.usdPrice;
  } catch {
    return undefined;
  }
}

/** Why a coin fails the scan's rules, in plain words, or null when it passes. Pure, for tests. */
export type AgeRule = {
  minVolume: number;
  maxAgeHours: number;
  minAgeHours?: number;
  relaxed?: boolean;
  /** "About to graduate": its pump.fun curve at least this % along. */
  nearGradPct?: number;
  /** Market cap limits in dollars ("under 100k mcap", "between 100k and 500k mc", "low cap"). */
  minMcap?: number;
  maxMcap?: number;
  /** At least this many holders ("500+ holders"; Solana). */
  minHolders?: number;
  /** Its creator holds under this % ("dev holds under 5%"; Solana). */
  maxDevPct?: number;
  /** Already moving: up at least this % over the window ("up 100% in the last hour", "pumping"). */
  minUpPct?: number;
  upWindow?: "5m" | "1h" | "24h";
};

/** The age, trading and money rules every chain shares. Pure. */
function marketRefusal(c: { createdAt?: number; volume1h: number; liquidity?: number; price?: number; symbol: string; mcap?: number; change5m?: number; change1h?: number; change24h?: number }, rule: AgeRule, now: number): string | null {
  if (!c.createdAt || now - c.createdAt > rule.maxAgeHours * 3_600_000) return "too old";
  if (now - c.createdAt < (rule.minAgeHours ?? 0) * 3_600_000) return "too new";
  if (isStable(c.symbol)) return "a stablecoin";
  if (c.volume1h < rule.minVolume) return "not enough trading";
  const cap = filterRefusal(c, rule);
  if (cap) return cap;
  if ((c.liquidity ?? 0) < limitsOf(rule.relaxed).minLiquidity) return "too little in its pool";
  if (!(c.price && c.price > 0)) return "no price yet";
  return null;
}

/** The trader's own filters: market cap and how hard it's already moving (unknown is a no when asked for). Pure. */
export function filterRefusal(c: { mcap?: number; change5m?: number; change1h?: number; change24h?: number }, rule: AgeRule): string | null {
  if (rule.minMcap !== undefined || rule.maxMcap !== undefined) {
    if (!(c.mcap && c.mcap > 0)) return "market cap unknown";
    if (rule.maxMcap !== undefined && c.mcap > rule.maxMcap) return "market cap too big";
    if (rule.minMcap !== undefined && c.mcap < rule.minMcap) return "market cap too small";
  }
  if (rule.minUpPct !== undefined) {
    const up = rule.upWindow === "5m" ? c.change5m : rule.upWindow === "24h" ? c.change24h : c.change1h;
    if (up === undefined || up < rule.minUpPct) return "not moving enough yet";
  }
  return null;
}

/**
 * A Base or BNB Chain coin's age, trading and pool rules (its code is checked next, by GoPlus, before it's bought).
 * Pure, for tests.
 */
export function evmScanRefusal(c: ScanPool, rule: AgeRule, now: number): string | null {
  return marketRefusal(c, rule, now);
}

/**
 * A Base or BNB Chain coin's safety for a scan (GoPlus): anything unknown counts as a no. Live 2026-11-29: BEA, 6
 * minutes old, with its holders and pool lock not yet known, passed (unknown was let through), was bought, and was
 * rugged 36 seconds later (its creator pulled the pool's money). Crux's own launches pass: their pool is locked by
 * Crux's locker, which outside scanners don't read. Pure, for tests.
 */
/** A safety reading as a scan uses it: GoPlus's (Base / BNB / Robinhood), or the server's for Elysium (scan-safety). */
export type ScanSafety = { warnings: string[]; holders?: number; lpLockedPct?: number; creatorPct?: number; topHoldersPct?: number; lockUnchecked?: boolean };

export function evmSafetyRefusal(s: ScanSafety | null | undefined, cruxLaunch = false, relaxed = false): string | null {
  if (cruxLaunch) return null;
  const L = limitsOf(relaxed);
  if (!s) return "too new for a safety check";
  if (s.warnings.length > 0) return "warning signs in its code";
  if (s.holders === undefined) return "too new to count its holders";
  if (s.holders < L.minHolders) return "too few holders";
  // Elysium: no safety service can confirm a pool lock; scans there skip it and the card says so (founder 2026-12-16).
  if (!s.lockUnchecked) {
    if (s.lpLockedPct === undefined) return "can't confirm the money in its pool is locked";
    if (s.lpLockedPct < L.minLpLockedPct) return "the money in its pool isn't locked (its creator could pull it)";
  }
  if ((s.creatorPct ?? 0) >= L.maxCreatorPct) return "the creator holds too much";
  if ((s.topHoldersPct ?? 0) >= L.maxTopHoldersPct) return "a few wallets hold too much";
  return null;
}

/** Said on every scan card that includes Elysium (founder 2026-12-16: allow, warn on the card). */
export const ELYSIUM_LOCK_NOTE =
  "On Elysium, Crux can't confirm the money in a coin's pool is locked (no safety service covers it yet), so its creator could pull it. Every other check still runs.";

/** Elysium's explorer lists at most this many holders: a full page is "at least this many". */
export const ELY_HOLDER_PAGE = 1000;

/**
 * The trader's own holder and creator asks ("500+ holders", "dev holds under 5%") off Solana, from the same safety
 * reading (founder 2026-12-16: the Desk finds on every chain what it finds on Solana). Unknown is a no. Pure; the
 * server's scanrules.ts evmAskedRefusal is the same.
 */
export function evmAskedRefusal(s: ScanSafety | null | undefined, rule: { minHolders?: number; maxDevPct?: number }): string | null {
  if (rule.minHolders !== undefined) {
    if (s?.holders === undefined) return "too new to count its holders";
    if (s.holders < rule.minHolders) return s.lockUnchecked && s.holders >= ELY_HOLDER_PAGE ? "can't count that many holders on Elysium" : "fewer holders than you asked for";
  }
  if (rule.maxDevPct !== undefined) {
    if (s?.creatorPct === undefined) return "can't tell how much its creator holds";
    if (s.creatorPct >= rule.maxDevPct) return "its creator holds more than you asked for";
  }
  return null;
}

/** The Base/BNB coins that pass the market rules, most traded first (then checked for warning signs). Pure. */
export function evmCandidates(list: ScanPool[], rule: AgeRule, now: number, skip: Set<string> = new Set()): ScanPool[] {
  return list.filter((c) => !skip.has(c.address.toLowerCase()) && evmScanRefusal(c, rule, now) === null).sort((a, b) => b.volume1h - a.volume1h);
}

/**
 * Already pumped: a coin under a day old is judged on its last 5 minutes (up ${SPIKE}%+ is mid-spike), an older one on
 * its day (up 500%+). For a 15-minute-old coin, "today" is since launch, and any coin with real trading is up several
 * times from there: the 24-hour rule refused nearly every coin a "launched in the last 15 minutes" scan looks for
 * (live 2026-11-30: RED was up 762% at 7 minutes old). Null when it passes. Pure.
 */
export function pumpRefusal(c: { createdAt?: number; change24h?: number; change5m?: number }, now: number, relaxed = false): string | null {
  const L = limitsOf(relaxed);
  if (c.createdAt && now - c.createdAt < 86_400_000) return (c.change5m ?? 0) >= L.maxSpike5mPct ? "spiking right now" : null;
  return (c.change24h ?? 0) >= L.maxPump24hPct ? "already pumped too hard today" : null;
}

export function scanRefusal(c: ScanCoin, rule: AgeRule, now: number): string | null {
  const market = marketRefusal(c, rule, now);
  if (market === "too old" || market === "too new" || market === "a stablecoin" || market === "not enough trading") return market;
  if (rule.nearGradPct !== undefined) {
    if (c.curvePct === undefined) return "not on a pump.fun curve";
    if (c.curvePct < rule.nearGradPct) return "not close to graduating";
  }
  const asked = filterRefusal(c, rule);
  if (asked) return asked;
  if (rule.minHolders !== undefined && (c.holders ?? 0) < rule.minHolders) return "fewer holders than you asked for";
  if (rule.maxDevPct !== undefined && (c.creatorPct ?? 100) >= rule.maxDevPct) return "its creator holds more than you asked for";
  if (c.mintOff !== true) return "more can be printed";
  if (c.freezeOff !== true) return "coins can be frozen";
  const L = limitsOf(rule.relaxed);
  if ((c.liquidity ?? 0) < L.minLiquidity) return "too little in its pool";
  if ((c.creatorPct ?? 0) >= L.maxCreatorPct) return "the creator holds too much";
  if ((c.topHoldersPct ?? 0) >= L.maxTopHoldersPct) return "a few wallets hold too much";
  if ((c.creatorLaunches ?? 0) >= L.maxCreatorLaunches) return "its creator launches coin after coin";
  const pumped = pumpRefusal(c, now, rule.relaxed);
  if (pumped) return pumped;
  if (L.noBots && c.organic === "low") return "its trading looks like bots";
  // Graduated minutes after launch: bought up by bots (a set-up, $CALIMERO 2026-12-06).
  if (L.noBots && c.graduatedAt && c.createdAt && c.graduatedAt - c.createdAt < TOO_FAST_MS) return "it graduated too fast after launch (bots)";
  // Holders not counted yet: too new to judge (unknown is a no).
  if (c.holders === undefined) return "too new to count its holders";
  if (c.holders < L.minHolders) return "too few holders";
  if (!(c.price && c.price > 0)) return "no price yet";
  return null;
}

/** The coins worth a look now: the newest launches and the hour's most traded, each once. */
export async function scanSolana(): Promise<ScanCoin[]> {
  const read = async (path: string) => {
    try {
      const r = await fetch(`https://lite-api.jup.ag/tokens/v2/${path}`);
      const j = r.ok ? ((await r.json()) as Jup[]) : [];
      return Array.isArray(j) ? j : [];
    } catch {
      return [];
    }
  };
  const [recent, traded, fast, sol] = await Promise.all([read("recent"), read("toptraded/1h?limit=100"), read("toptraded/5m?limit=100"), solUsdNow()]);
  const seen = new Set<string>();
  return [...recent, ...traded, ...fast].filter((t) => t.id && !seen.has(t.id) && seen.add(t.id)).map((t) => toScan(t, sol));
}

/** One Solana coin's facts and safety signs by its mint (for a pasted address), or null when Jupiter doesn't know it. */
export async function solanaFacts(mint: string): Promise<ScanCoin | null> {
  try {
    const r = await fetch(`https://lite-api.jup.ag/tokens/v2/search?query=${encodeURIComponent(mint)}`);
    const hit = r.ok ? ((await r.json()) as Jup[]).find((t) => t.id === mint) : undefined;
    return hit ? toScan(hit, onPumpCurve(hit) ? await solUsdNow() : undefined) : null;
  } catch {
    return null;
  }
}

/** A Solana coin's warning signs in plain words (the same rules a scan applies). Pure. */
export function solanaWarnings(c: ScanCoin, now = Date.now()): string[] {
  const w: string[] = [];
  if (c.mintOff === false) w.push("More can be printed");
  if (c.freezeOff === false) w.push("Coins can be frozen");
  if ((c.liquidity ?? 0) < SCAN_SAFETY.minLiquidity) w.push("Little money in its pool");
  if ((c.creatorPct ?? 0) >= SCAN_SAFETY.maxCreatorPct) w.push(`Creator holds ${Math.round(c.creatorPct ?? 0)}%`);
  if ((c.topHoldersPct ?? 0) >= SCAN_SAFETY.maxTopHoldersPct) w.push(`Top holders own ${Math.round(c.topHoldersPct ?? 0)}%`);
  if ((c.creatorLaunches ?? 0) >= SCAN_SAFETY.maxCreatorLaunches) w.push(`Its creator has launched ${(c.creatorLaunches ?? 0).toLocaleString("en-US")} coins`);
  if (c.createdAt && now - c.createdAt < 86_400_000) {
    if ((c.change5m ?? 0) >= SCAN_SAFETY.maxSpike5mPct) w.push(`Up ${Math.round(c.change5m ?? 0).toLocaleString("en-US")}% in the last 5 minutes`);
  } else if ((c.change24h ?? 0) >= SCAN_SAFETY.maxPump24hPct) w.push(`Already up ${Math.round(c.change24h ?? 0).toLocaleString("en-US")}% today`);
  if (c.organic === "low") w.push("Its trading looks like bots");
  if (c.holders !== undefined && c.holders < SCAN_SAFETY.minHolders) w.push(`Only ${c.holders} holders`);
  return w;
}

/** The best coin that passes: the most traded in its last hour. Pure, for tests. */
export function pickScanCoin(list: ScanCoin[], rule: AgeRule, now: number, skip: Set<string> = new Set()): ScanCoin | null {
  return list.filter((c) => !skip.has(c.mint) && scanRefusal(c, rule, now) === null).sort((a, b) => b.volume1h - a.volume1h)[0] ?? null;
}
