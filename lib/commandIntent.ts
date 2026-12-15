/**
 * The command bar's reader: plain English in, a fixed list of steps out (no AI, so the same words always mean the
 * same thing, and nothing runs until the trader confirms the card). It only understands what Crux can do:
 *   buy $25 of BONK · sell all BT · sell half of PEPE on bnb · buy $10 of WIF and take profit at 2x
 *   stop loss 20% on BONK · buy $10 of BONK if it drops 30% · trailing stop 15% on WIF
 *   buy $5 of BT and sell it in 1 min (a timed step waits on the card: the page stays open)
 * Anything else comes back as a plain error with examples. Coins are only named here (a symbol or an address); the
 * bar finds them next (the same search as the header), and the server checks every trade as it does any click.
 */
export type CommandChain = "base" | "solana" | "bnb" | "robinhood" | "elysium";

export type TradeStep =
  | { kind: "buy"; coin: string; usd: number; chain?: CommandChain }
  | { kind: "sell"; coin: string; pct: number; chain?: CommandChain }
  /** A price order: sell `pct` at `multiple`× today's price (take profit) or `dropPct` under it (stop loss). */
  | { kind: "takeProfit"; coin: string; multiple: number; pct: number; chain?: CommandChain }
  | { kind: "stopLoss"; coin: string; dropPct: number; pct: number; chain?: CommandChain }
  | { kind: "trailing"; coin: string; trailPct: number; pct: number; chain?: CommandChain }
  /** Buy `usd` once the price falls `dropPct` under today's. */
  | { kind: "dip"; coin: string; usd: number; dropPct: number; chain?: CommandChain; /** Measured from its all-time high, not today's price. */ fromHigh?: boolean; /** Buy once its market cap reaches this many dollars (dropPct unused). */ atMcap?: number }
  /** Sell `pct` once `afterSeconds` have passed (an order Crux keeps on its server: the page may close). */
  | { kind: "timedSell"; coin: string; afterSeconds: number; pct: number; chain?: CommandChain };

/** A pause before the next step ("sell it in 1 min"): counted down on the card, which must stay open. */
export type WaitStep = { kind: "wait"; seconds: number };

export type CommandStep = TradeStep | WaitStep;

/** The longest pause a command may hold (the page has to stay open for it). Longer: a timed sell on the server. */
export const MAX_WAIT_SECONDS = 600;
/** The longest a timed sell may wait. */
export const MAX_TIMED_SECONDS = 30 * 86_400;
/** Slippage a command may ask for, in percent. */
export const SLIPPAGE_RANGE = { min: 0.1, max: 50 } as const;

/**
 * `missing`: the command only lacks one thing (the bar then asks for it instead of refusing): an amount for a buy
 * (`coin` named), or which coin. `clause` is the words it was missing from.
 */
export type ParsedCommand =
  | { ok: true; steps: CommandStep[]; /** "with 5% slippage": for every trade in the command. */ slippagePct?: number }
  | { ok: false; error: string; missing?: { what: "amount" | "coin"; clause: string; coin?: string; /** What follows the amount ("if it drops 33%"). */ then?: string }; /** The command as read (rewritten). */ text?: string };

export const COMMAND_EXAMPLES = ["buy $5 of BONK", "sell all BT", "buy $10 of WIF and take profit at 2x", "stop loss 20% on BONK"];

/** At most this many steps in one command (each still gets its own line on the card). */
export const MAX_STEPS = 6;

const CHAIN_WORDS: Record<string, CommandChain> = { base: "base", solana: "solana", sol: "solana", bnb: "bnb", bsc: "bnb", binance: "bnb", robinhood: "robinhood", rh: "robinhood", elysium: "elysium", ely: "elysium" };
/** Words that can sit where a coin's name goes but never are one. */
const NOT_COINS = new Set(
  "a an the of in into on for my it its at all everything max half quarter worth usd usdc dollars dollar bucks and then also with when if once price sell buy ape get take profit stop loss trailing trail drops dips falls hits reaches goes up down to from by x tp sl coin coins token tokens some more min mins minute minutes sec secs second seconds hour hours hr hrs within after wait which that who one any new".split(" "),
);

const num = (s: string) => Number(s.replace(/,/g, ""));
/** A timing phrase: "in 1 min", "after 30 seconds", "within 2 minutes", "wait 10s", "hold for 3 days". */
const TIME = /\b(?:in|after|within|wait(?:\s+for)?|hold(?:\s+it)?(?:\s+for)?)\s+(?:(\d+(?:\.\d+)?)\s*(seconds?|secs?|s|minutes?|mins?|m|hours?|hrs?|h|days?|d|weeks?|w)|an?\s+(day|week|hour|minute|min))\b/i;
/** Seconds in a TIME match ("a day": one). */
const secondsOf = (m: RegExpMatchArray) => {
  const unit = m[2] ?? m[3];
  return (m[1] === undefined ? 1 : num(m[1])) * (/^w/i.test(unit) ? 604_800 : /^d/i.test(unit) ? 86_400 : /^h/i.test(unit) ? 3600 : /^m/i.test(unit) ? 60 : 1);
};
const USD = /\$\s?(\d[\d,]*(?:\.\d+)?)|(\d[\d,]*(?:\.\d+)?)\s?(?:usd[ct]?|dollars?|bucks)\b/i;

/** The share being sold: "all", "half", "25%"; 100 when none is named. */
function shareOf(s: string): number | null {
  if (/\b(all|everything|max|entire|whole)\b/i.test(s)) return 100;
  if (/\bhalf\b/i.test(s)) return 50;
  if (/\bthree\s+quarters?\b/i.test(s)) return 75;
  if (/\bquarter\b/i.test(s)) return 25;
  if (/\btwo\s+thirds?\b/i.test(s)) return 66;
  if (/\b(?:a|one)\s+third\b/i.test(s)) return 33;
  const m = s.match(/(\d+(?:\.\d+)?)\s?%\s*(?:of\b|$|\s)/i);
  return m ? num(m[1]) : null;
}

/**
 * Everyday words around a command ("can you", "please", "now", "I want to"): taken out before it's read, so they're
 * never mistaken for a coin ("can you buy BT now" reads as "buy BT").
 */
const FILLER =
  /\b(?:(?:can|could|would|will) you|please|pls|plz|kindly|i(?:'d| would)? like to|i (?:want|wanna|need) to|i want|i wanna|for me|right now|now|immediately|asap|quickly|just(?!\s+(?:launched|created|listed|dropped|show|list|see|find|check))|hey|hi|crux|go ahead and|let's|lets)\b[,!.]?/gi;
/**
 * Words for symbols, so every way of saying it reads the same: "20 percent" → "20%", "double" / "2 times" → "2x",
 * "triple" → "3x", "half a dollar"-style amounts aside. Applied before anything is read.
 */
export const plainSymbols = (s: string) =>
  s
    .replace(/(\d)\s*(?:percent|per cent|pct|prcnt)\b/gi, "$1%")
    .replace(/(\d)\s*(?:times|fold)\b/gi, "$1x")
    .replace(/\b(?:doubles?|doubled)\b/gi, "2x")
    .replace(/\b(?:triples?|tripled)\b/gi, "3x");

export const withoutFiller = (s: string) => plainSymbols(s).replace(FILLER, " ").replace(/\s+/g, " ").replace(/^[\s,]+|[\s,?!.]+$/g, "").trim();

/** Words a coin's name usually follows ("buy BT", "sell all of WIF", "stop loss on BONK"). */
const BEFORE_COIN = new Set("of in into on buy ape get grab purchase sell dump exit close my".split(" "));

/**
 * The coin named in a clause: an address, a $TICKER, else a word that isn't one of the command's own words, the one
 * right after "buy", "sell", "of" or "on" first.
 */
function coinOf(s: string): string | null {
  // The first address in the text (EVM or Solana), never one kind before the other.
  const addr = s.match(/\b(0x[a-fA-F0-9]{40}|[1-9A-HJ-NP-Za-km-z]{32,44})\b/);
  if (addr) return addr[1];
  const ticker = s.match(/\$([A-Za-z][A-Za-z0-9]{0,14})\b/);
  if (ticker) return ticker[1].toUpperCase();
  const words = s.split(/[\s,]+/).map((w) => w.replace(/[^A-Za-z0-9]/g, ""));
  const candidate = (t: string) => !!t && t.length >= 2 && t.length <= 15 && !NOT_COINS.has(t.toLowerCase()) && !CHAIN_WORDS[t.toLowerCase()] && !/^\d/.test(t);
  const after = words.findIndex((t, i) => candidate(t) && i > 0 && BEFORE_COIN.has(words[i - 1].toLowerCase()));
  const pick = after >= 0 ? words[after] : words.find(candidate);
  return pick ? pick.toUpperCase() : null;
}

function chainOf(s: string): CommandChain | undefined {
  const m = s.match(/\bon\s+(robinhood(?:\s+chain)?|rh|elysium|ely|base|solana|sol|bnb|bsc|binance)\b/i);
  return m ? CHAIN_WORDS[m[1].toLowerCase().split(/\s+/)[0]] : undefined;
}

/** A clause without its "on <chain>" (so the chain's name isn't read as the coin). */
const withoutChain = (s: string) => s.replace(/\bon\s+(robinhood(?:\s+chain)?|rh|elysium|ely|base|solana|sol|bnb|bsc|binance)\b/gi, " ");

type Partial = { step?: TradeStep; needsCoin?: boolean; needsAmount?: string; amountThen?: string; error?: string };

/** A market-cap target: "at 100k mcap", "when it hits $1m mc", "once market cap reaches 250k". */
const CAP_WORD = String.raw`(?:mcap|mc|market\s*cap|marketcap)`;
const CAP_AMT = String.raw`\$?\s?(\d+(?:\.\d+)?)\s*([kmb])?`;
/** Ways of saying the market cap comes down to a level ("dips 30k mc", "drops to 30k", "falls below 30k mc"). */
const CAP_DOWN = String.raw`(?:dips?|drops?|falls?|goes\s+down|comes\s+down|gets\s+down|declines?|is\s+down)(?:\s+(?:to|below|under|near))?`;
const AT_MCAP = [
  new RegExp(String.raw`(?:\bat|@|\b(?:when|once|if)\s+(?:it\s+)?(?:hits|reaches|is\s+at|gets\s+to))\s*${CAP_AMT}\s*(?:usd\s*)?${CAP_WORD}\b`, "i"),
  new RegExp(String.raw`\b(?:when|once|if)\s+(?:its\s+|the\s+)?${CAP_WORD}\s+(?:hits|reaches|is\s+at|gets\s+to|is)\s*${CAP_AMT}\b`, "i"),
  // Coming down to it (live 2026-12-02: "buy X when it dips 30k mc" bought now, the dip dropped):
  new RegExp(String.raw`(?:\b(?:when|once|if)\s+it\s+|\b)${CAP_DOWN}\s*${CAP_AMT}\s*(?:usd\s*)?${CAP_WORD}\b`, "i"),
  new RegExp(String.raw`\b(?:when|once|if)\s+(?:its\s+|the\s+)?${CAP_WORD}\s+${CAP_DOWN}\s*${CAP_AMT}\b`, "i"),
];

function readClause(raw: string, coin: string | null, chain: CommandChain | undefined): Partial {
  // A market-cap target is read and taken out first (so its "$100k" isn't the buy's amount).
  const capM = AT_MCAP.map((re) => raw.match(re)).find((m) => m) ?? null;
  const unit = capM?.[2]?.toLowerCase();
  const atMcap = capM ? num(capM[1]) * (unit === "b" ? 1e9 : unit === "m" ? 1e6 : unit === "k" ? 1e3 : 1) : null;
  const s = withoutChain(atMcap && capM ? raw.replace(capM[0], " ") : raw).trim();
  const lower = s.toLowerCase();
  const named = coinOf(
    s
      .replace(USD, " ")
      .replace(/\b\d+(?:\.\d+)?\s?(?:x\b|%)/gi, " ")
      .replace(/\b(take[- ]?profit|stop[- ]?loss|trailing(?: stop)?)\b/gi, " "),
  );
  const c = named ?? coin;
  const usd = s.match(USD);
  const dollars = usd ? num(usd[1] ?? usd[2]) : null;

  // "buy $5 of X at 100k mcap": a buy order at that market cap (under it now: a dip order; over: one on the way up).
  if (atMcap !== null) {
    if (!/\b(buy|ape|get|purchase|grab)\b/.test(lower)) return { error: "Selling at a set market cap isn't ready yet. A multiple works: “sell BONK at 2x”, or “tell me when BONK hits $1m market cap”." };
    if (dollars === null) return c ? { needsAmount: c, amountThen: ` at ${capM![1]}${capM![2] ?? ""} mcap` } : { needsCoin: true };
    return c ? { step: { kind: "dip", coin: c, usd: dollars, dropPct: 0, atMcap, chain } } : { needsCoin: true };
  }

  // Trailing stop: "trailing stop 15% on WIF".
  const trail = lower.match(/\btrail(?:ing)?(?:\s+stop)?\s*(?:of|at)?\s*(\d+(?:\.\d+)?)\s?%/);
  if (trail) return c ? { step: { kind: "trailing", coin: c, trailPct: num(trail[1]), pct: sellShare(withoutNumber(lower, trail[0], /\d+(?:\.\d+)?\s?%/)), chain } } : { needsCoin: true };

  // Take profit as a percent: "sell all at 50% profit", "take profit at 20%", "sell when it's up 30%" → 1.5x, 1.2x, 1.3x.
  // (Read before a plain sell, so "sell … at 50% profit" waits for the profit instead of selling now.)
  const gain =
    lower.match(/(\d+(?:\.\d+)?)\s?%\s*(?:profit|gain|up|in profit)\b/) ??
    lower.match(/\b(?:take[- ]?profit|tp)\s*(?:at|@|of)?\s*\+?(\d+(?:\.\d+)?)\s?%/) ??
    lower.match(/\b(?:when|if|once)\s+(?:it'?s|it is|it goes|i'?m|we'?re)\s+up\s*\+?(\d+(?:\.\d+)?)\s?%/);
  if (gain) {
    const multiple = 1 + num(gain[1]) / 100;
    return c ? { step: { kind: "takeProfit", coin: c, multiple, pct: sellShare(withoutNumber(lower, gain[0], /\+?\d+(?:\.\d+)?\s?%/)), chain } } : { needsCoin: true };
  }

  // Take profit: "take profit at 2x", "tp 3x", "sell half at 2x", "sell when it hits 5x".
  const tp = lower.match(/\b(?:take[- ]?profit|tp)\s*(?:at|@)?\s*(\d+(?:\.\d+)?)\s?x\b/) ?? lower.match(/\bsell\b.*?\b(?:at|@|when it (?:hits|reaches|does)|if it (?:hits|reaches|does))\s*(\d+(?:\.\d+)?)\s?x\b/);
  if (tp) return c ? { step: { kind: "takeProfit", coin: c, multiple: num(tp[1]), pct: sellShare(withoutNumber(lower, tp[0], /\d+(?:\.\d+)?\s?x\b/)), chain } } : { needsCoin: true };

  // Stop loss: "stop loss 20%", "sl 15%", "sell if it drops 20%".
  const sl = lower.match(/\b(?:stop[- ]?loss|sl)\s*(?:at|of)?\s*-?(\d+(?:\.\d+)?)\s?%/) ?? lower.match(/\bsell\b.*?\b(?:if|when|once) it (?:drops|dips|falls|goes down)\s*(?:by)?\s*(\d+(?:\.\d+)?)\s?%/);
  if (sl) return c ? { step: { kind: "stopLoss", coin: c, dropPct: num(sl[1]), pct: sellShare(withoutNumber(lower, sl[0], /-?\d+(?:\.\d+)?\s?%/)), chain } } : { needsCoin: true };

  // Dip buy: "buy $10 of BONK if it drops 30%".
  const dip = lower.match(/\bbuy\b.*?\b(?:if|when|once) it (?:drops|dips|falls|goes down)\s*(?:by)?\s*(\d+(?:\.\d+)?)\s?%/);
  if (dip) {
    // No amount yet ("buy this when it dips 33%"): ask how much, keeping the dip (founder 2026-12-01).
    if (dollars === null) return c ? { needsAmount: c, amountThen: ` if it drops ${num(dip[1])}%${/%\s*from\s+ath\b/.test(lower) ? " from ath" : ""}` } : { needsCoin: true };
    const fromHigh = /%\s*from\s+ath\b/.test(lower);
    return c ? { step: { kind: "dip", coin: c, usd: dollars, dropPct: num(dip[1]), chain, ...(fromHigh ? { fromHigh } : {}) } } : { needsCoin: true };
  }

  if (/\b(buy|ape|get|purchase|grab)\b/.test(lower)) {
    // A condition left unread is never dropped into a buy now (live 2026-12-02: "buy X when it dips 30k mc" became a
    // plain buy): say so, so the trader can put it another way.
    if (/\b(when|if|once|until|unless|below|under|dips?|drops?|falls?|reaches|hits)\b/.test(lower))
      return { error: "I couldn't read when to buy, so I didn't plan a buy now. Say it like “when it dips 40%” or “when it dips to 30k market cap”." };
    if (dollars === null) return c ? { needsAmount: c } : { needsCoin: true };
    return c ? { step: { kind: "buy", coin: c, usd: dollars, chain } } : { needsCoin: true };
  }
  if (/\b(sell|dump|exit|close)\b/.test(lower)) {
    return c ? { step: { kind: "sell", coin: c, pct: sellShare(lower), chain } } : { needsCoin: true };
  }
  return { error: "" };
}

/** The clause with only the trigger's number taken out of its phrase (so "sell half at 3x" keeps "half"). */
const withoutNumber = (s: string, phrase: string, n: RegExp) => s.replace(phrase, phrase.replace(n, " "));

/** The share sold (100 when none is named; out-of-range shares are refused by checkStep, never quietly capped). */
const sellShare = (s: string) => shareOf(s) ?? 100;

const N = String.raw`(\d+(?:\.\d+)?)`;
/** A coin word (or $TICKER / address) in a rewrite; never one of the command's own little words. */
const C = String.raw`(?!(?:at|of|on|by|for|to|it|is|the|my|a|an|if|when|once|and|or|with|from|in|up|down)\b)(\$?[A-Za-z0-9][A-Za-z0-9.]{0,43})`;
/** Ways of saying the price went down / up (each then reads "drops" / "is up"). */
const FALLS = String.raw`(?:drops?|dips?|falls?|goes\s+down|went\s+down|loses?|declines?|tanks?|crashes|crash|is\s+down|'s\s+down|gets\s+down|comes\s+down|pulls\s+back|retraces?|bleeds?)`;
const RISES = String.raw`(?:rises?|goes\s+up|went\s+up|pumps?|gains?|climbs?|moons?|jumps?|is\s+up|'s\s+up|gets\s+up|raises?|increases?|grows?|runs?\s+up|rallies|rally|spikes?)`;

/** "don't sell", "do not buy", "never sell my bonk": a message that says NOT to trade. */
export const NEGATED = /\b(?:don'?t|dont|do\s+not|never|no\s+need\s+to|stop\s+(?=(?:buying|selling)\b))\s*(?:\w+\s+)?(?:buy|sell|dump|ape|trade|buying|selling)\b/i;

/**
 * Every way a trader says a trigger, rewritten into the one form the clause reader knows (founder 2026-11-29: 53/97
 * of a trader's permutations read right; "sell bonk when it rises 50%" sold 50% now). Pure, for tests.
 */
export function normalizeTrade(input: string): string {
  let s = ` ${input} `;
  // Shares: "three quarters", "a third", "the rest" (what's left: everything, by then).
  s = s.replace(/\b(?:three|3)\s+quarters?(?:\s+of)?\b/gi, "75% of").replace(/\b(?:two|2)\s+thirds?(?:\s+of)?\b/gi, "66% of").replace(/\b(?:a|one|1)\s+third(?:\s+of)?\b/gi, "33% of");
  s = s.replace(/\b(?:the\s+)?(?:rest|remainder|remaining(?:\s+bag)?|leftovers?)(?:\s+of\s+(?:it|my\s+bag))?\b/gi, "all");
  // "buy 10 more (of it)" → "buy $10 of it".
  s = s.replace(new RegExp(String.raw`\bbuy\s+(?:\$\s?)?${N}\s*(?:\$|usd[ct]?|dollars?|bucks)?\s+(?:of\s+)?more\b(?:\s+of\s+it)?`, "gi"), "buy $$$1 of it");
  // Trailing stops: "trailing sl 20%", "20% trailing stop", "drops 20% from the top / its high".
  s = s.replace(/\btrailing\s+(?:stop[- ]?loss|sl|stop)\b/gi, "trailing stop");
  s = s.replace(new RegExp(String.raw`\b(?:a\s+)?${N}\s?%\s+trailing(?:\s+stop)?\b`, "gi"), "trailing stop $1%");
  // ("trail 20%" in the sell's own clause, so "sell half bonk …" keeps its coin and share.)
  // A buy "when it dips 40% from its ATH" is a dip buy measured from the high, never a trailing stop (which sells):
  // live 2026-12-01 it turned a buy into "Sell all your Froggie if it falls 40% from its high".
  s = s.replace(
    new RegExp(String.raw`\b(?:if|when|once)\s+it\s+${FALLS}\s+(?:by\s+)?${N}\s?%\s+(?:from|off|below)\s+(?:the\s+|its\s+|it[’']?s\s+)?(?:all[- ]time[- ]high|top|highs?|peak|ath|max|high\s+point)\b`, "gi"),
    (_m: string, p: string, at: number, all: string) => {
      const before = all.slice(0, at).toLowerCase();
      const buy = Math.max(before.lastIndexOf("buy"), before.lastIndexOf("ape"), before.lastIndexOf("purchase"));
      return buy > before.lastIndexOf("sell") ? ` if it drops ${p}% from ath ` : `trail ${p}%`;
    },
  );
  // "take initials at 2x" / "pull my initials at 3x": sell the share that gets back what was put in (1/2 at 2x, 1/3 at 3x).
  s = s.replace(
    new RegExp(String.raw`\b(?:take|pull|get)\s+(?:out\s+)?(?:my\s+)?initials?(?:\s+out)?\s+(?:at|@|when\s+it\s+(?:hits|reaches|does)|once\s+it\s+(?:hits|reaches|does))\s*${N}\s?x\b`, "gi"),
    (m: string, x: string) => (num(x) > 1 ? `, sell ${+(100 / num(x)).toFixed(1)}% at ${x}x ` : m),
  );
  // A stop loss "at -30%": the 30% (its minus is just how traders write a loss).
  s = s.replace(new RegExp(String.raw`\b(stop\s+loss|sl)\s+(?:at\s+|of\s+)?-\s?${N}\s?%`, "gi"), "$1 at $2%");
  // Stop loss with the coin in between: "stop loss bonk 30%", "sl on bonk at -30%", "tp bonk at 2x".
  s = s.replace(new RegExp(String.raw`\b(stop\s+loss|take\s+profit|tp|sl)\s+(?:on\s+|for\s+)?${C}\s+(?:at\s+|@\s*|of\s+)?[-+]?\s?${N}\s?(%|x)`, "gi"), (_m, k: string, c: string, v: string, u: string) => `${k} at ${v}${u} on ${c}`);
  // "cut (my) losses (on bonk) at 30%" → a stop loss.
  s = s.replace(new RegExp(String.raw`\bcut\s+(?:my\s+)?loss(?:es)?\s+(?:on\s+${C}\s+)?(?:at\s+)?-?${N}\s?%`, "gi"), (_m, c: string | undefined, p: string) => `stop loss ${p}%${c ? ` on ${c}` : ""}`);
  // A condition with the coin first: "if bonk drops 30% sell it", "when bonk dips 50% buy $10", "once bonk rises 50% dump".
  s = s.replace(
    new RegExp(String.raw`\b(?:if|when|once)\s+${C}\s+${FALLS}\s+(?:by\s+|to\s+)?-?${N}\s?%\s*,?\s*(?:then\s+)?(sell|dump|exit|buy)\b(\s+(?:it|all|everything|half))?`, "gi"),
    (_m, c: string, p: string, verb: string, what?: string) => (/buy/i.test(verb) ? ` buy ${c === "it" ? "it" : c} if it drops ${p}% ` : ` sell${what && !/\bit\b/i.test(what) ? what : ""} ${c} if it drops ${p}% `),
  );
  s = s.replace(
    new RegExp(String.raw`\b(?:if|when|once)\s+${C}\s+${RISES}\s+(?:by\s+|to\s+)?\+?${N}\s?%\s*,?\s*(?:then\s+)?(sell|dump|exit)\b(\s+(?:it|all|everything|half))?`, "gi"),
    (_m, c: string, p: string, _v: string, what?: string) => ` sell${what && !/\bit\b/i.test(what) ? what : ""} ${c} when it's up ${p}% `,
  );
  // "buy … if bonk drops 30%" (the coin named again): the reader's "if it drops".
  s = s.replace(new RegExp(String.raw`\b(if|when|once)\s+(?:the\s+price|price|${C})\s+(?=${FALLS}|${RISES})`, "gi"), (m, w: string, c?: string) => (c && !new RegExp(String.raw`\b${c.replace(/[$.]/g, "\\$&")}\b`, "i").test(s.slice(0, s.indexOf(m))) ? m : `${w} it `));
  // The price going down: "loses / is down / tanks / dips to 30%" → "drops 30%"; "at -30%" on a sell → "if it drops 30%".
  s = s.replace(new RegExp(String.raw`\b(?:it'?s?|it\s+is)?\s*${FALLS}\s+(?:by\s+|to\s+)?-?${N}\s?%`, "gi"), (m, p: string) => (/^\s*it/i.test(m) ? `it drops ${p}%` : `drops ${p}%`));
  s = s.replace(new RegExp(String.raw`\b(when|if|once)\s+drops\b`, "gi"), "$1 it drops");
  s = s.replace(new RegExp(String.raw`\b(sell|dump|exit)\b([^,;]*?)\s(?:at|@)\s*-\s?${N}\s?%`, "gi"), "$1$2 if it drops $3%");
  s = s.replace(new RegExp(String.raw`\b(?:on\s+|at\s+)?an?\s+-?${N}\s?%\s+dip\b`, "gi"), "if it drops $1%");
  // The price going up: "rises / pumps / gains / goes up (by/to) 50%" → "when it's up 50%"; "at +50%" → "at 50% profit".
  s = s.replace(new RegExp(String.raw`\b(?:(?:when|if|once)\s+)?(?:it'?s?\s+|it\s+is\s+)?${RISES}\s+(?:by\s+|to\s+)?\+?${N}\s?%`, "gi"), " when it's up $1%");
  s = s.replace(new RegExp(String.raw`\b(?:at|@)\s*\+\s?${N}\s?%`, "gi"), "at $1% profit");
  // "when it 3x" / "when it hits 2x volume" → "when it hits 3x" (a price target, never a coin called VOLUME).
  s = s.replace(new RegExp(String.raw`\b(when|if|once)\s+it\s+(?:(?:hits|reaches|does|gets\s+to|goes\s+to|touches|becomes)\s+)?${N}\s?x(?:\s+(?:volume|profit|gains?|up))?\b`, "gi"), "$1 it hits $2x");
  return s.replace(/\s+/g, " ").trim();
}

/** "with 5% slippage", "slippage 3%", "max slip 15%": the slippage asked for, and the text without it. */
export function slippageOf(input: string): { text: string; pct?: number } {
  const m =
    input.match(new RegExp(String.raw`[,\s]*(?:\b(?:with|at|and|using)\s+)?(?:an?\s+)?(?:max(?:imum)?\s+)?${N}\s?%\s*(?:max\s+)?(?:slippage|slip)\b`, "i")) ??
    input.match(new RegExp(String.raw`[,\s]*(?:\b(?:with|at|and|using)\s+)?(?:max(?:imum)?\s+)?(?:slippage|slip)\s*(?:of|at|:|=|to)?\s*${N}\s?%?`, "i"));
  if (!m) return { text: input };
  return { text: input.replace(m[0], " ").replace(/\s+/g, " ").trim(), pct: num(m[1]) };
}

/** A clause with a trade verb in it (else it borrows the one before: "sell half at 2x, rest at 5x"). */
const HAS_VERB = /\b(buy|sell|dump|exit|close|take\s+profit|stop\s+loss|trailing\s+stop|trail(?:ing)?|tp|sl)\b/i;
/** A clause that is only a trigger ("rest at 5x", "or down 20%", "after 1 day"). */
const IS_TRIGGER = /(\d\s?x\b|\d\s?%|\bdrops?\b|\bup\b|\bdown\b)/i;
/** Words that alone say nothing to do ("set", "and", "hold"). */
const EMPTY = /^(?:set|place|add|also|and|then|hold|hold\s+it|wait|ok|okay|it|that|a|an|the|with)$/i;

/** Reads one command. Pure, for tests. */
export function parseCommand(text: string): ParsedCommand {
  const cleaned = withoutFiller(text.trim().replace(/\s+/g, " "));
  if (!cleaned) return { ok: false, error: "Type what you want to do." };
  if (cleaned.length > 240) return { ok: false, error: "That's a long command. Try one or two steps at a time." };
  // "don't sell my bonk": never a trade.
  if (NEGATED.test(cleaned)) return { ok: false, error: "Okay, I won't trade anything. Tell me what you'd like to do instead." };
  const slip = slippageOf(cleaned);
  if (slip.pct !== undefined && !(slip.pct >= SLIPPAGE_RANGE.min && slip.pct <= SLIPPAGE_RANGE.max)) return { ok: false, error: `Slippage is between ${SLIPPAGE_RANGE.min}% and ${SLIPPAGE_RANGE.max}%.` };
  const input = normalizeTrade(slip.text);
  const chainAll = chainOf(input);
  // Steps: split on "and", "then", "or", commas; before "with tp…"; and before a second command run on ("buy $10 of
  // bonk sell at 2x stop loss 25%").
  const clauses = input
    .replace(/\s+with\s+(?=(?:an?\s+)?(?:take\s+profit|tp\b|stop\s+loss|sl\b|trailing\s+stop))/gi, ", ")
    .replace(/(\S)\s+(?=(?:sell|take\s+profit|stop\s+loss|trailing\s+stop|tp\b|sl\b)\b)/gi, "$1, ")
    .split(/\s*(?:,|;|\band then\b|\bthen\b|\band\b|\bplus\b|\bor\b|\balso\b)\s*/i)
    .map((c) => c.trim())
    .filter((c) => c.length > 0 && !EMPTY.test(c));
  const steps: CommandStep[] = [];
  let coin: string | null = null;
  // A trigger-only clause is an exit: it sells.
  const verb = "sell";
  // `text`: the command as read (the clause a question names is in it, for the answer to fill in).
  const fail = (e: Omit<Extract<ParsedCommand, { ok: false }>, "ok" | "text">): ParsedCommand => ({ ok: false, text: input, ...e });
  for (let raw of clauses) {
    // A clause that's only a trigger borrows the trade before it ("sell half at 2x, rest at 5x", "… or after 1 day").
    if (!HAS_VERB.test(raw) && !/^(?:hold|wait)\b/i.test(raw) && (IS_TRIGGER.test(raw) || TIME.test(raw)) && steps.length > 0) raw = `${verb} ${normalizeTrade(raw)}`;
    // Bare "up 50%" / "down 20%" in a sell: the take profit / stop loss.
    raw = raw.replace(new RegExp(String.raw`\bup\s+\+?${N}\s?%`, "i"), "when it's up $1%").replace(new RegExp(String.raw`\bdown\s+-?${N}\s?%`, "i"), "if it drops $1%");
    // A timing phrase becomes its own wait step, before the rest of the clause.
    const time = raw.match(TIME);
    let clause = raw;
    if (time) {
      steps.push({ kind: "wait", seconds: secondsOf(time) });
      clause = raw.replace(time[0], " ").replace(/\s+/g, " ").trim();
      if (!clause || EMPTY.test(clause)) continue;
    }
    const r = readClause(clause, coin, chainOf(clause) ?? chainAll);
    if (r.error !== undefined) {
      if (r.error) return fail({ error: r.error });
      return fail({ error: `I didn't understand “${clause}”. Try: ${COMMAND_EXAMPLES.map((e) => `“${e}”`).join(", ")}.` });
    }
    if (r.needsCoin) return fail({ error: "Which coin? Type its name or paste its address.", missing: { what: "coin", clause } });
    if (r.needsAmount) return fail({ error: `How much ${r.needsAmount} should I buy?`, missing: { what: "amount", clause, coin: r.needsAmount, ...(r.amountThen ? { then: r.amountThen } : {}) } });
    const step = r.step!;
    coin = step.coin;
    steps.push(step);
  }
  // A long wait then a sell is a timed sell on the server ("sell after 2 hours"): the page may close.
  const merged: CommandStep[] = [];
  for (let i = 0; i < steps.length; i++) {
    const s = steps[i];
    const next = steps[i + 1];
    if (s.kind === "wait" && s.seconds > MAX_WAIT_SECONDS) {
      if (next?.kind !== "sell") return fail({ error: "I can wait up to 10 minutes on this page. For longer, say what to sell, like “sell all BONK after 2 hours”." });
      merged.push({ kind: "timedSell", coin: next.coin, afterSeconds: s.seconds, pct: next.pct, ...(next.chain ? { chain: next.chain } : {}) });
      i++;
      continue;
    }
    merged.push(s);
  }
  if (merged.length > MAX_STEPS) return fail({ error: `At most ${MAX_STEPS} steps in one command.` });
  // Never turn a buy into sells: a message that asks to buy and reads as no buy at all is asked again, not guessed.
  if (/\b(?:buy|ape|purchase)\b/i.test(cleaned) && !merged.some((s) => s.kind === "buy" || s.kind === "dip")) {
    return fail({ error: "You asked to buy, but I read only sells, so I stopped. Try “buy $10 of BONK if it drops 30%”." });
  }
  for (const st of merged) {
    const bad = checkStep(st);
    if (bad) return fail({ error: bad });
  }
  // Never drop a condition silently (founder 2026-12-01): every "30%" / "2x" the trader typed must be in a step.
  const lost = droppedNumbers(input, merged);
  if (lost.length) return fail({ error: `I couldn't fit “${lost.join("”, “")}” into the plan, so I stopped rather than leave it out. Try that part as its own message.` });
  return { ok: true, steps: merged, ...(slip.pct !== undefined ? { slippagePct: slip.pct } : {}) };
}

/** The "30%" / "2x" in a command that no step carries (addresses and $TICKERS aside). Pure. */
export function droppedNumbers(input: string, steps: CommandStep[]): string[] {
  const r6 = (n: number) => Math.round(n * 1e6) / 1e6;
  const have = new Set<number>();
  for (const s of steps) {
    if ("pct" in s) have.add(r6(s.pct));
    if (s.kind === "takeProfit") have.add(r6(s.multiple)).add(r6((s.multiple - 1) * 100));
    if (s.kind === "stopLoss" || s.kind === "dip") have.add(r6(s.dropPct));
    if (s.kind === "trailing") have.add(r6(s.trailPct));
  }
  const text = input.replace(/\b(?:0x[a-fA-F0-9]{40}|[1-9A-HJ-NP-Za-km-z]{32,44})\b/g, " ").replace(/\$[A-Za-z][A-Za-z0-9]*/g, " ");
  return [...text.matchAll(/(\d+(?:\.\d+)?)\s?(%|x\b)/gi)].filter((m) => !have.has(r6(num(m[1])))).map((m) => m[0].replace(/\s+/g, ""));
}

/** The limits a step must meet before it's even shown (the server checks the trade itself again). */
function checkStep(s: CommandStep): string | null {
  if (s.kind === "wait") return s.seconds >= 1 && s.seconds <= MAX_WAIT_SECONDS ? null : `A wait is between 1 second and ${MAX_WAIT_SECONDS / 60} minutes.`;
  if ((s.kind === "buy" || s.kind === "dip") && !(s.usd > 0)) return "A buy needs an amount above $0.";
  if ("pct" in s && !(s.pct > 0 && s.pct <= 100)) return "Sell between 1% and 100%.";
  if (s.kind === "takeProfit" && !(s.multiple > 1 && s.multiple <= 1000)) return "Take profit is a multiple above 1x, for example 2x.";
  if (s.kind === "dip" && s.atMcap !== undefined) return s.atMcap >= 1_000 && s.atMcap <= 1e12 ? null : "A market cap target is between $1k and $1T.";
  if ((s.kind === "stopLoss" || s.kind === "dip") && !(s.dropPct > 0 && s.dropPct < 100)) return "A drop is between 1% and 99%.";
  if (s.kind === "trailing" && !(s.trailPct > 0 && s.trailPct < 100)) return "A trailing stop is between 1% and 99%.";
  if (s.kind === "timedSell" && !(s.afterSeconds >= 60 && s.afterSeconds <= MAX_TIMED_SECONDS)) return "A timed sell is between 1 minute and 30 days away.";
  return null;
}

/** "2 hours", "1 day", "3 days 4 hours", "45 minutes". */
export function spanText(seconds: number): string {
  const d = Math.floor(seconds / 86_400);
  const h = Math.floor((seconds % 86_400) / 3600);
  const m = Math.round((seconds % 3600) / 60);
  const part = (n: number, w: string) => (n ? `${n} ${w}${n === 1 ? "" : "s"}` : "");
  return [part(d, "day"), part(h, "hour"), d ? "" : part(m, "minute")].filter(Boolean).join(" ") || waitText(seconds);
}

/**
 * The step in plain words, for the confirmation card. `after`: the entry it follows (an exit after a dip buy counts
 * from the price the dip buys at; after a buy, from the buy).
 */
export function describeStep(s: CommandStep, symbol = s.kind === "wait" ? "" : s.coin, after?: "buy" | "dip"): string {
  const share = (pct: number) => (pct >= 100 ? "all your" : pct === 50 ? "half your" : `${pct}% of your`);
  const from = after === "dip" ? "the dip price" : after === "buy" ? "your buy price" : "today's price";
  switch (s.kind) {
    case "buy":
      return `Buy $${s.usd} of ${symbol}`;
    case "sell":
      return `Sell ${share(s.pct)} ${symbol}`;
    case "takeProfit":
      return s.multiple < 2
        ? `Sell ${share(s.pct)} ${symbol} when it's up ${+((s.multiple - 1) * 100).toFixed(1)}% from ${from}`
        : `Sell ${share(s.pct)} ${symbol} when it reaches ${s.multiple}× ${from}`;
    case "stopLoss":
      return `Sell ${share(s.pct)} ${symbol} if it drops ${s.dropPct}% from ${from}`;
    case "trailing":
      return `Sell ${share(s.pct)} ${symbol} if it falls ${s.trailPct}% from its high`;
    case "dip":
      if (s.atMcap !== undefined) return `Buy $${s.usd} of ${symbol} when its market cap hits $${s.atMcap >= 1e9 ? `${+(s.atMcap / 1e9).toFixed(2)}B` : s.atMcap >= 1e6 ? `${+(s.atMcap / 1e6).toFixed(2)}M` : `${+(s.atMcap / 1e3).toFixed(1)}k`}`;
      return s.fromHigh ? `Buy $${s.usd} of ${symbol} once it's ${s.dropPct}% under its all-time high` : `Buy $${s.usd} of ${symbol} if it drops ${s.dropPct}%`;
    case "timedSell":
      return `Sell ${share(s.pct)} ${symbol} in ${spanText(s.afterSeconds)}${after === "dip" ? " after the dip buy" : ""} (Crux does it, even with this page closed)`;
    case "wait":
      return `Wait ${waitText(s.seconds)} (keep this page open)`;
  }
}

/** "30 seconds", "1 minute", "1 min 30 s". */
export function waitText(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const r = Math.round(seconds % 60);
  if (m === 0) return `${r} second${r === 1 ? "" : "s"}`;
  if (r === 0) return `${m} minute${m === 1 ? "" : "s"}`;
  return `${m} min ${r} s`;
}
