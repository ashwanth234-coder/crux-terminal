import { parseCommand, plainSymbols, withoutFiller, type CommandChain, type CommandStep } from "./commandIntent.ts";
import { NEAR_GRADUATION_PCT } from "./pumpCurve.ts";
import { deslang, normalizeShorthand } from "./traderSlang.ts";
import { fixTypos, hasPronoun, numberWords, readCoinQuestion, rephrase, withCoin } from "./understand.ts";
import { readOffTrack, tooMuch } from "./offTrack.ts";
import { asksAlertList, readAlert, type AlertAsk } from "./deskAlert.ts";

/**
 * The conversation on top of the command reader (lib/commandIntent): every message gets a reply a trader can act on,
 * never a dead end. Still fixed rules, no AI:
 *   - a pasted address or a bare ticker ("BONK", "$WIF", "0x…") → the coin's facts, then "Buy or sell?" buttons;
 *   - a command missing one thing ("buy BONK", "buy $5") → a question, with answer buttons where they're obvious;
 *   - "scan solana for 1 hour, buy $5 of a coin with 50k volume, sell at 2x" → a scan the trader confirms once;
 *   - anything else a command reads → the confirmation card.
 */
/** A reply button: `command` is what Crux reads; the trader's bubble shows `say` (else the label), never raw addresses. */
export type ChatOption = { label: string; command: string; say?: string; /** A page to open instead of a command. */ href?: string };

/** A scan: watch new coins on `chains` for `minutes`, buy one (at most) that passes the rules, then the exits. */
export type ScanRule = {
  chains: CommandChain[];
  /**
   * Keep watching for `minutes` and buy what turns up (the trader said "scan", "watch", "keep looking", or for how
   * long). False: find the best coin right now, and show it to confirm ("buy a coin which…").
   */
  watch: boolean;
  minutes: number;
  /** Dollars traded in the coin's last hour. */
  minVolume: number;
  usd: number;
  /** Sell everything at this multiple of the buy price (a take-profit order, kept by the server). */
  takeProfit?: number;
  /** Sell everything if it drops this much under the buy price. */
  stopLossPct?: number;
  /** The stop loss is Crux's default safety stop (the trader named none; "no stop loss" turns it off). */
  safetyStop: boolean;
  /** Buy on a dip ("with a 30% dip"): a coin that passes is watched and bought once it's this much under its high. */
  dipPct?: number;
  /** "About to graduate": a pump.fun coin whose curve is at least this % along (Solana only). */
  nearGradPct?: number;
  /**
   * The trader named no chain but asked "about to graduate", which only pump.fun on Solana has: the same scan on every
   * chain without it, offered on the card (never switched quietly).
   */
  everyChainWithoutGrad?: string;
  /** Market cap limits in dollars ("under 100k mcap", "between 100k and 500k mc", "low cap"). */
  minMcap?: number;
  maxMcap?: number;
  /** At least this many holders ("500+ holders"; every chain since 2026-12-16). */
  minHolders?: number;
  /** Its creator holds under this % ("dev holds under 5%"; every chain since 2026-12-16). */
  maxDevPct?: number;
  /** Already moving: up at least this % over the window ("up 100% in the last hour", "pumping"). */
  minUpPct?: number;
  upWindow?: "5m" | "1h" | "24h";
  /** What the trader asked for that Crux can't check yet (said on the card, never quietly dropped). */
  unsupported?: string[];
  /** Only coins launched within this many hours… */
  maxAgeHours: number;
  /** …and at least this many hours ago (0: any). */
  minAgeHours: number;
  /** Just show the best match ("just show me", "don't buy"): nothing is bought, no amount needed. */
  showOnly?: boolean;
  /** Relaxed safety checks (lib/coinScan SCAN_RELAXED): said ("relaxed", "risky", "degen") or picked on the card. */
  relaxed?: boolean;
};

/** Every chain Crux trades, in the order a scan lists them. */
export const ALL_CHAINS: CommandChain[] = ["solana", "base", "bnb", "robinhood", "elysium"];

/** Copy a wallet's trades for `minutes`: buy `usd` of each coin it buys (at most `maxCopies`, `atOnce` held at a time), then the exits. */
export type CopyRule = {
  wallet: string;
  /** Where it's watched: a Solana wallet on Solana; a 0x wallet on Base, BNB Chain and Robinhood Chain (or the one named). */
  chains: CommandChain[];
  /** Copied coins held at once: 1 means one at a time (its other buys are skipped until that coin is sold). */
  atOnce: number;
  usd: number;
  minutes: number;
  maxCopies: number;
  /** Sell all of a copied coin once the wallet sells it. */
  followSells: boolean;
  takeProfit?: number;
  /** Take profit in steps ("sell half at 50% profit, the rest at 2x"): `pct` % of what was bought at `multiple`x, lowest first. Instead of takeProfit. */
  takeProfitSteps?: TpStep[];
  stopLossPct?: number;
  /** Only coins whose market cap is inside these when the wallet buys ("buy when the mc is under 20k"). */
  minMcap?: number;
  maxMcap?: number;
  /** Relaxed safety checks: said ("relaxed", "risky") or picked on the card, with a warning. */
  relaxed?: boolean;
  /**
   * Degen checks (copies only, founder 2026-12-12: early buys pump 20-50% and Relaxed skipped them): only the can't-sell
   * traps; any pool, holders uncounted, a pump.fun coin bought before it's listed. Said ("degen", "yolo", "early buys")
   * or picked on the card, with a warning. Crux's server only.
   */
  degen?: boolean;
  /** Only when the wallet's own buy is at least this many dollars ("when he buys above 200 usd"). */
  minWalletUsd?: number;
  /** Only coins with at least this many dollars traded in their last hour ("with vol of 50k"). */
  minVolume?: number;
  /**
   * The other way round: "buy <coin> when <wallet> sells" (founder 2026-12-10). Watch only this coin in the wallet and buy
   * `usd` of it once when the wallet sells (a tenth or more of what it holds); then the exits. Crux's server only.
   */
  onSell?: { coin: string };
  /**
   * Only the wallet's first buy of each coin ("buy when <wallet> buys a coin for the first time", "only new coins"):
   * more of a coin it already had is never copied (founder 2026-12-12). Crux's server only.
   */
  firstBuys?: boolean;
};

export type TpStep = { multiple: number; pct: number };

export type Reply =
  /** "tell me when DC hits $50k": a price alert the trader confirms (lib/deskAlert); "my alerts": the list. */
  | ({ kind: "alert" } & AlertAsk)
  | { kind: "alerts" }
  | { kind: "plan"; steps: CommandStep[]; /** "with 5% slippage": every trade in the plan. */ slippagePct?: number }
  /** "hi", "help", "what can you do": a friendly menu of what Crux can do. */
  | { kind: "help"; greeting: boolean }
  /** "what do I hold?", "how am I doing?": the coins in the one balance with profit / loss. */
  | { kind: "portfolio"; /** "sell all coins in profit" / "sell everything": one button for one confirm card of sells. */ sell?: "profit" | "all" }
  /** "what's trending?" (on one chain, or all). */
  | { kind: "trending"; chain?: CommandChain }
  /** "show my orders", "cancel my orders". */
  | { kind: "orders"; cancel: boolean }
  | { kind: "copy"; rule: CopyRule }
  /** "copy a wallet" with no address: a form (wallet, amount, how long, and its limits) to fill in. */
  | { kind: "copyForm" }
  | { kind: "lookup"; coin: string; chain?: CommandChain }
  /** "take initials on BONK": sell enough to get back what was put in (the page works the share out from the entry). */
  | { kind: "initials"; coin: string; chain?: CommandChain }
  | { kind: "scan"; rule: ScanRule }
  /** A question. `template`: the next message fills its "{}" (e.g. the coin a buy was missing). */
  | { kind: "ask"; text: string; options?: ChatOption[]; template?: string }
  | { kind: "error"; text: string; options?: ChatOption[] }
  /** "alert me if the creator of BONK sells": a creator-sell alert on that coin (Solana; set with a tap). */
  | { kind: "creatorAlert"; coin: string; chain?: CommandChain }
  /** "my limits", "set daily loss limit $50": the daily loss limit (Desk buys stop once today's net loss reaches it). */
  | { kind: "lossLimit"; usd?: number; spendUsd?: number }
  /** "who made BONK", "creator of WIF": the coin's creator (read by Crux's server). */
  | { kind: "creator"; coin: string; chain?: CommandChain }
  /** "his coins that hit 50k": the coins the coin's creator made, at least that big at their peak. */
  | { kind: "creatorCoins"; coin: string; chain?: CommandChain; minPeakUsd?: number }
  /** Ask Crux's AI (lib/askAi): its words, then the cards it showed. */
  | { kind: "ai"; text: string; cards: Reply[] }
  /** The AI is still answering. */
  | { kind: "thinking" }
  /** A list of coins the AI found (e.g. a creator's coins that reached a value), each tappable. */
  | { kind: "coins"; title: string; chain: CommandChain; coins: { address: string; symbol?: string; note?: string }[] };

/** Scans now run on Crux's server (up to a day: "I'm going to sleep"). */
export const SCAN_LIMITS = { minMinutes: 5, maxMinutes: 24 * 60, maxAgeHours: 24 };
/** A scan buys a coin it found itself: unless told otherwise, it's sold if it drops this much. */
export const SAFETY_STOP_PCT = 30;
/** Relaxed checks buy at any price move up to 50% (the most Crux allows), founder 2026-12-01: "free slippage for relaxed mode". */
export const RELAXED_SLIPPAGE_PCT = 50;

/**
 * A scan with Strict or Relaxed checks. Relaxed drops the automatic safety stop (founder 2026-12-01: "for relaxed mode
 * there's no need for autosell"); a stop loss the trader asked for ("SL 30%") stays. Pure.
 */
export function scanRuleFor(rule: ScanRule, relaxed: boolean): ScanRule {
  if (!relaxed) return { ...rule, relaxed: false };
  return rule.safetyStop ? { ...rule, relaxed: true, stopLossPct: undefined, safetyStop: false } : { ...rule, relaxed: true };
}
export const COPY_LIMITS = { maxCopies: 10, defaultCopies: 3 };
export const BUY_SIZES = [5, 10, 25];

const ADDRESS = /^(0x[a-fA-F0-9]{40}|[1-9A-HJ-NP-Za-km-z]{32,44})$/;
const VERBS = /\b(buy|ape|get|purchase|grab|sell|dump|exit|close|take|tp|stop|sl|trail|trailing|scan|watch|hunt|find|snipe|wait)\b/i;
const CHAIN_WORDS: Record<string, CommandChain> = { base: "base", solana: "solana", sol: "solana", bnb: "bnb", bsc: "bnb", robinhood: "robinhood", rh: "robinhood", elysium: "elysium", ely: "elysium" };

const num = (s: string) => Number(s.replace(/,/g, ""));
const scaled = (n: string, unit?: string) => num(n) * (unit?.toLowerCase() === "m" ? 1_000_000 : unit?.toLowerCase() === "k" ? 1_000 : 1);

/**
 * The command a message stands for: an answer to a question ("Which coin?" → "BONK") goes into the command that asked
 * (its "{}"); anything with its own verb is a new command. A "$" typed with an amount isn't doubled. Pure.
 */
export function fillTemplate(raw: string, template?: string): string {
  const text = withoutFiller(raw.trim().replace(/\s+/g, " "));
  if (!text || !template || VERBS.test(text)) return text;
  return template.replace("{}", template.includes("${}") ? text.replace(/^\$/, "") : text);
}

/** A command with its coin word swapped for "{}", so the next message (a pasted address) can stand in for it. Pure. */
export function askForCoin(command: string, coinWord: string): string {
  const esc = coinWord.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return command.replace(new RegExp(`(^|[^A-Za-z0-9])\\$?${esc}(?![A-Za-z0-9])`, "i"), "$1{}");
}

/**
 * The daily loss limit: "set daily loss limit $50", "max daily loss 100", "stop me if i lose $40 today" set it; "my
 * limits", "risk settings", "what's my loss limit" show it. Never with a trade in the same message (that's a command).
 * Pure, for tests.
 */
export function readLossLimit(said: string): Reply | null {
  const t = said.trim().toLowerCase().replace(/[!.?]+$/g, "").trim();
  if (/\b(buy|ape|sell|dump|snipe|scan|copy)\b/.test(t)) return null;
  // "set daily spend limit $2000", "max spend 500 a day", "spending limit 1k".
  const spend = t.match(/\b(?:(?:daily|day'?s?)\s+)?(?:spend(?:ing)?\s+(?:limit|cap)|max(?:imum)?\s+(?:daily\s+)?spend(?:ing)?(?:\s+(?:limit|per\s+day|a\s+day))?)\b[^\d$]*\$?\s?(\d+(?:\.\d+)?)\s*(k)?\b/);
  if (spend) return { kind: "lossLimit", spendUsd: Math.round(Number(spend[1]) * (spend[2] ? 1_000 : 1)) };
  if (/^(?:show\s+(?:me\s+)?|what(?:'?s| is)\s+)?(?:my\s+)?(?:daily\s+)?spend(?:ing)?\s+limit$/.test(t)) return { kind: "lossLimit" };
  const set = t.match(
    /\b(?:(?:daily|day'?s?|today'?s?)\s+)?(?:loss\s+(?:limit|cap)|max(?:imum)?\s+(?:daily\s+)?loss(?:\s+(?:limit|per\s+day|a\s+day))?|stop\s+(?:me|trading|buying)\s+(?:if|after|when|once)\s+i\s+(?:lose|lost|am\s+down|'?m\s+down))\b[^\d$]*\$?\s?(\d+(?:\.\d+)?)\s*(k)?\b/,
  );
  if (set) return { kind: "lossLimit", usd: Math.round(Number(set[1]) * (set[2] ? 1_000 : 1)) };
  if (
    /^(?:show\s+(?:me\s+)?|what(?:'?s| is| are)\s+)?(?:my\s+)?(?:limits?|risk(?:\s+(?:settings?|limits?))?|(?:daily\s+)?loss\s+limit|trading\s+limits?)$/.test(t) ||
    /\bhow much (?:have i|did i) lose today\b|\bhow much (?:have i|did i) lost today\b/.test(t)
  )
    return { kind: "lossLimit" };
  return null;
}

/** The questions Crux answers about the trader's own account and the market (no coin named). Pure, for tests. */
export function readQuestion(raw: string): Reply | null {
  const t = raw.trim().toLowerCase().replace(/[!.?]+$/g, "").trim();
  if (/^(hi|hello|hey|hii+|gm|good (morning|afternoon|evening)|yo|sup|hola|namaste|vanakkam)( crux)?$/.test(t)) return { kind: "help", greeting: true };
  if (/^(help|menu|options|commands|\?)$/.test(t) || /\bwhat can (you|crux) do\b|\bhow (does this|do i use this|does it) work\b|\bwhat (else )?can i (say|ask|do)\b/.test(t)) return { kind: "help", greeting: false };
  if (/\bcancel (all |every |my |all my )?(open )?orders?\b/.test(t)) return { kind: "orders", cancel: true };
  // A message that trades ("…sell when my profit reaches 20%") is a command, not a question.
  if (!/^what (do|did) i\b/.test(t) && /\b(buy|ape|sell|dump|scan|snipe|copy|follow|take profit|stop loss|tp|sl|trail(?:ing)?)\b|\bcut\s+(?:my\s+)?loss/.test(t)) return null;
  if (/\b(my|open|show|list|see|check)\s+(my\s+)?(open\s+)?orders\b/.test(t) || /^orders$/.test(t)) return { kind: "orders", cancel: false };
  if (
    /\bwhat (do|did) i (hold|have|own|buy|bought)\b|\bwhat (am i|i'?m) (holding|in)\b|\bwhat('?s| is) in my bags?\b|\bshow (me )?my (bags?|holdings|coins|positions)\b|\bhow am i doing\b|\bhow('?s| is| are) my\b|\bmy (coins|bags?|holdings|portfolio|positions|pnl|p&l|p\/l|profits?|losses)\b|^(portfolio|holdings|positions|pnl|bags?)$/.test(t)
  )
    return { kind: "portfolio" };
  if (/\b(trending|what'?s hot|hot coins|top (coins|movers|gainers)|what'?s (pumping|moving|up)|movers|gainers)\b/.test(t)) {
    const c = t.match(/\bon\s+(base|solana|sol|bnb|bsc|robinhood|rh)\b/) ?? t.match(/\b(base|solana|bnb|bsc|robinhood)\b/);
    return { kind: "trending", chain: c ? CHAIN_WORDS[c[1]] : undefined };
  }
  return null;
}

/** Reads one chat message. `template`: a question's "{}" that this message answers. Pure, for tests. */
/**
 * What a message means. `last`: the coin the conversation was about (the coin page open, or the last one talked
 * about), so "buy 20 of it", "is it safe" and "who made it" read as that coin. Pure.
 */
/** "just show me", "only list them", "don't buy": find without buying. */
const SHOW_ONLY = /\b(?:just|only)\s+(?:show|list|find|scan|see|check)\b|\bshow\s+(?:me\s+)?(?:the\s+|a\s+|some\s+|those\s+)?(?:coins?|tokens?|them|it|matches|results)\b|\b(?:don'?t|do not|no|without|not)\s+buy(?:ing)?\b/i;
/** A reply that is only a dollar amount: "$5", "5", "10 bucks", "25 usd". */
const AMOUNT_ONLY = /^\$?\s?\d+(?:\.\d+)?\s*(?:\$|usd[ct]?|dollars?|bucks)?$/i;

export function readMessage(raw: string, template?: string, last?: string): Reply {
  if (template) {
    const said = raw.trim();
    // "Which coin's creator should I watch?" → that coin.
    if (template.startsWith("alert me when the creator of {}") && /^\$?[A-Za-z0-9]{2,44}$/.test(said)) return { kind: "creatorAlert", coin: said.replace(/^\$/, "") };
    if (template.includes("${}")) {
      // "How much?": a dollar amount answers it. For a scan, "just show me" keeps every rule and buys nothing; anything
      // else that isn't a new command asks again (the rules said so far are kept, never overwritten by the reply).
      const base = template.replace(/,?\s*buy \$\{\}$/, "");
      if (!AMOUNT_ONLY.test(said) && isScan(base) && SHOW_ONLY.test(said)) return readScan(`${base}, just show me`);
      if (!AMOUNT_ONLY.test(said) && !VERBS.test(withoutFiller(said))) {
        return { kind: "ask", text: "I need a dollar amount for the buy, like $5. Or say “just show me” to see the coin without buying.", options: [...BUY_SIZES.map((d) => ({ label: `$${d}`, command: template.split("${}").join(`$${d}`) })), ...(isScan(base) ? [{ label: "Just show me", command: `${base}, just show me` }] : [])], template };
      }
    } else if (template.includes("{}") && !/^\$?[A-Za-z0-9.]{2,64}$/.test(said) && said.split(/\s+/).length > 2) {
      // "Which coin? / paste its address": a whole sentence isn't a coin, so it's read as a message of its own.
      return readMessage(raw, undefined, last);
    }
    return readCommand(raw, template);
  }
  // Typos, trader shorthand and number words first, then everyday phrasing into the plain commands.
  const said = rephrase(numberWords(normalizeShorthand(fixTypos(raw.trim()))));
  // "buy <coin> when <wallet> sells": before "it" becomes the first address in the message (here, maybe the wallet's).
  if (isSellWatch(said)) return readSellWatch(said, last);
  // A coin named by its address in this very message is what "it" means here, never the coin from earlier in the chat
  // (live 2026-12-02: "buy <mint> when it dips 30k mc and sell it…" planned the trader's own wallet, talked about before).
  const ownCoin = said.match(/\b(0x[a-fA-F0-9]{40}|[1-9A-HJ-NP-Za-km-z]{32,44})\b/);
  // (So "it" is never swapped for another coin when the message names its own.)
  if (ownCoin) last = ownCoin[1];
  // "buy when <coin> and sell…": a "when" with nothing after the coin (live 2026-12-02). Never guessed into a buy now:
  // ask, with buying now as one answer and a dip as the other.
  const noWhen = said.match(/^buy\s+((?:\$\s?\d[\d,.]*\s?[km]?|\d[\d,.]*\s?[km]?\s?(?:\$|usd[ct]?|dollars?|bucks))\s+(?:of\s+)?)?(?:when|if|once)\s+(\$?[A-Za-z0-9]{2,44})\s*(?:(?:,|and|then|&)\s*(.*))?$/i);
  if (noWhen && !/^(it|its|the|price|market|mc|mcap)$/i.test(noWhen[2])) {
    const amt = noWhen[1]?.trim().replace(/\s+of$/i, "");
    const head = `buy ${amt ? `${amt} of ` : ""}${noWhen[2]}`;
    const rest = noWhen[3] ? ` and ${noWhen[3]}` : "";
    // An address could be a trader's wallet ("buy when <KOL wallet> buys", with "buys" left out: live 2026-12-02), so
    // copying it comes first; the buy-now answer still refuses a wallet ("that's a wallet, not a coin").
    const address = new RegExp(String.raw`^${WALLET_ADDR}$`).test(noWhen[2]);
    return {
      kind: "ask",
      text: address
        ? "You said “when” but not when. If that's a trader's wallet, I can copy its buys. If it's a coin, should I buy it now or wait for a dip?"
        : "You said “when” but not when. Should I buy it now, or wait for a dip?",
      options: [
        ...(address ? [{ label: "Copy this wallet's buys", command: `buy ${amt ? `${amt} ` : ""}when ${noWhen[2]} buys${rest}` }] : []),
        { label: "Buy now", command: `${head}${rest}` },
        { label: "When it dips 20%", command: `${head} when it dips 20%${rest}` },
        { label: "When it dips 40%", command: `${head} when it dips 40%${rest}` },
      ],
    };
  }
  // Not yet, said plainly (never quietly dropped or turned into something else):
  // a creator-sell alert on any coin (it's on for the coins Crux Desk buys and watches for you)…
  if (/\b(?:alert|tell|notify|ping|warn|let)\b.*\b(?:creator|dev|deployer)\b.*\b(?:sells?|sold|dumps?|dumped|selling|dumping)\b/i.test(said)) {
    const coin = creatorAlertCoin(said) ?? last;
    return coin ? { kind: "creatorAlert", coin } : { kind: "ask", text: "Which coin's creator should I watch? Type its name or paste its address.", template: "alert me when the creator of {} sells" };
  }
  // …selling several coins at once: your coins, with one button for one confirm card of sells.
  if (/\bsell\s+(?:all\s+|every\s+|each\s+)?(?:of\s+)?(?:my\s+)?(?:coins?|bags?|tokens?|positions?)\s+(?:in|that are in|which are in|that are|which are)\s+(?:profit|the green|green|up)\b/i.test(said) || /\bsell\s+(?:all\s+)?(?:of\s+)?(?:my\s+)?(?:winners|green (?:coins|bags))\b/i.test(said) || /\btake profits? on (?:all|every|everything)\b/i.test(said)) {
    return { kind: "portfolio", sell: "profit" };
  }
  if (/^(?:sell|dump|exit|close)\s+(?:all\s+(?:of\s+)?)?(?:my\s+)?(?:coins|bags|tokens|positions|holdings|everything)(?:\s+i\s+(?:hold|have|own))?$|^(?:sell|dump)\s+everything$|^close\s+all\s+(?:my\s+)?positions$/i.test(said.trim())) {
    return { kind: "portfolio", sell: "all" };
  }
  const limit = readLossLimit(said);
  if (limit) return limit;
  // Price alerts read before chat and trades ("tell me when…" isn't a question about a coin).
  if (asksAlertList(raw)) return { kind: "alerts" };
  if (readAlert(raw)) {
    const r = readCommand(raw);
    return last && !ownCoin && hasPronoun(raw) && needsTheCoin(r) ? readCommand(withCoin(raw, last)) : r;
  }
  // Something Crux doesn't do, the money itself, a problem or plain chat: an honest line and the way back.
  const off = readOffTrack(said, last);
  if (off) return off;
  const q = readCoinQuestion(said, last);
  if (q) {
    if (q.kind === "portfolio" || q.kind === "trending" || q.kind === "help") return q.kind === "help" ? { kind: "help", greeting: false } : q;
    if (q.kind === "orders") return { kind: "orders", cancel: false };
    if (!q.coin) return { kind: "ask", text: "Which coin? Type its name or paste its address.", template: q.kind === "lookup" ? "check {}" : q.kind === "creator" ? "who made {}" : `coins by the {} creator${q.minPeakUsd ? ` that hit $${q.minPeakUsd}` : ""}` };
    if (q.kind === "lookup") return { kind: "lookup", coin: q.coin, chain: q.chain };
    if (q.kind === "creator") return { kind: "creator", coin: q.coin, chain: q.chain };
    return { kind: "creatorCoins", coin: q.coin, chain: q.chain, ...(q.minPeakUsd ? { minPeakUsd: q.minPeakUsd } : {}) };
  }
  const first = readCommand(said);
  // (A coin address counts as one word: a 44-letter address made a plain dip + exits look "too much", live 2026-12-02.)
  const wordsLong = (t: string) => t.replace(/(?:0x[a-fA-F0-9]{40}|[1-9A-HJ-NP-Za-km-z]{32,44})/g, "COIN").length >= 90;
  // Too much for one card (and not one plan): take it a part at a time.
  if (first.kind === "error" || (first.kind === "ask" && !first.template) || (first.kind === "ask" && wordsLong(said) && !isScan(said))) {
    const parts = tooMuch(said);
    if (parts) return parts;
  }
  // "buy 20 of it", "sell half of this": the coin the conversation was about. Not in a scan: there "it" is the coin
  // being looked for ("find a new coin and buy it when it has 50k volume"), never the coin on screen (live 2026-11-29).
  if (last && !ownCoin && hasPronoun(said) && needsTheCoin(first) && !isScan(said)) return readCommand(withCoin(said, last));
  // A sell or "take initials" with no coin at all ("sell half", "trim 25%", "moon bag"): the coin being talked about.
  // (Never a buy: buying needs the coin named. The confirm card still shows which coin before anything runs.)
  if (last && first.kind === "ask" && first.template && /^(?:sell\b|take initials on \{\}$)/i.test(first.template) && first.template.endsWith("{}")) {
    return readCommand(first.template.replace("{}", last));
  }
  // Not understood: its best guesses as buttons (a plain "not yet" keeps its own words and no guesses).
  if (first.kind === "error" && !first.options && /^I didn't understand/.test(first.text)) return { ...first, options: suggestionsFor(said) };
  return first;
}

/** The coin in "alert me if the creator of BONK sells", "ping me when bonk's dev dumps", "<address> notify if dev sells". */
export function creatorAlertCoin(s: string): string | null {
  const addr = s.match(/\b(0x[a-fA-F0-9]{40}|[1-9A-HJ-NP-Za-km-z]{32,44})\b/);
  if (addr) return addr[1];
  const ticker = s.match(/(?:^|\s)\$([A-Za-z][A-Za-z0-9]{0,14})\b/);
  if (ticker) return ticker[1].toUpperCase();
  const skip = /^(?:me|the|a|its|it|it's|this|that|his|her|their|coin|token|when|if|once|creator|dev|deployer|sells?|sold|dumps?)$/i;
  const m = s.match(/\b(?:creator|dev|deployer)\s+(?:of|for|on|behind)\s+([A-Za-z][A-Za-z0-9]{1,14})\b/i) ?? s.match(/\b([A-Za-z][A-Za-z0-9]{1,14})(?:'s|s')?\s+(?:creator|dev|deployer)\b/i) ?? s.match(/\b(?:sells?|sold|dumps?|dumped|selling|dumping)\s+(?:on\s+|of\s+|in\s+)?([A-Za-z][A-Za-z0-9]{1,14})\b/i);
  return m && !skip.test(m[1]) ? m[1].toUpperCase() : null;
}

/** A reply that didn't find its coin (it asks which, or took a pronoun for one). */
function needsTheCoin(r: Reply): boolean {
  if (r.kind === "alert") return /^(IT|THIS|THAT)$/i.test(r.coin);
  if (r.kind === "ask" || r.kind === "error") return true;
  if (r.kind === "plan") return r.steps.some((s) => s.kind !== "wait" && /^(IT|THIS|THAT|DAT|DIS|ONE|COIN|TOKEN)$/i.test(s.coin));
  if (r.kind === "lookup") return /^(IT|THIS|THAT|DAT|DIS|ONE|COIN|TOKEN)$/i.test(r.coin);
  return false;
}

/** Buttons for a message Crux couldn't read: its best guesses at what was meant, then the menu's first questions. */
export function suggestionsFor(text: string): ChatOption[] {
  const words = text.split(/\s+/).map((w) => w.replace(/[^A-Za-z0-9$]/g, "")).filter(Boolean);
  const coin = words.map((w) => w.replace(/^\$/, "")).find((w) => /^[A-Za-z][A-Za-z0-9]{1,14}$/.test(w) && !COMMON.has(w.toLowerCase()));
  const amount = text.match(/\$\s?(\d+(?:\.\d+)?)|(\d+(?:\.\d+)?)\s?(?:usd|dollars?|bucks)/i);
  const out: ChatOption[] = [];
  if (coin && amount) out.push({ label: `Buy $${amount[1] ?? amount[2]} of ${coin.toUpperCase()}`, command: `buy $${amount[1] ?? amount[2]} of ${coin}` });
  if (coin) out.push({ label: `Check ${coin.toUpperCase()}`, command: `check ${coin}` });
  out.push({ label: "What can you do?", command: "help" }, { label: "What's trending?", command: "what's trending?" });
  return out;
}
const COMMON = new Set("i me my you your a an the to of in on at for and or but is are was be do does did can could would should will want wanna need please pls just now then that this it its what whats how why when where who which some any all half more less much many get got buy sell coin coins token tokens price safe dollars bucks usd tell about show give find pull make made creator dev deployer info check know thanks thank hey hi hello yo also like good bad new old today tonight his her their our up down out into from with without there here have has had been am im it's let lets go going gonna wanna kinda really very so too okay ok yes no not dont don't cant can't why help more again thing things stuff bro bruh man dude guys sir fam pls plz something anything everything".split(" "));

function readCommand(raw: string, template?: string): Reply {
  // A price alert (lib/deskAlert), also as the answer to its own "which coin?".
  const alertText = template ? fillTemplate(raw, template) : raw;
  const alert = alertText ? readAlert(alertText) : null;
  if (alert) {
    if ("ask" in alert) return { kind: "ask", text: alert.ask };
    if (!alert.coin || alert.coin === "it") return { kind: "ask", text: "Which coin? Type its name or paste its address.", template: `${alertText.replace(/,\s*coin\s+\S*$/i, "")}, coin {}` };
    return { kind: "alert", ...alert };
  }
  // Trader slang first ("ape 5 into bonk", "leave a moon bag", "sl 20"): rewritten into the plain commands below.
  if (!template) {
    const slang = deslang(raw);
    if (slang.notYet) return { kind: "error", text: slang.notYet };
    if (slang.initials) return slang.initials.coin ? { kind: "initials", ...slang.initials } : { kind: "ask", text: "Which coin? Type its name or paste its address.", template: "take initials on {}" };
    raw = slang.text;
  }
  // Questions about the account and the market come first (they name no coin, and "hi" mustn't vanish as filler).
  const q = template ? null : readQuestion(raw);
  if (q) return q;
  let text = fillTemplate(raw, template);
  if (!text) return { kind: "error", text: "Type what you want to do, or paste a coin's address." };

  // "buy <coin> when <wallet> sells" (also the answer to its own "how much?").
  if (isSellWatch(text)) return readSellWatch(text);
  // "When <wallet> buys a coin, buy it…", "copy <wallet>": copy-trading (checked first: it names an address too).
  if (isCopy(text)) return readCopy(text);
  // "copy a wallet", "copy trade": the copy form (wallet, amount, how long, limits).
  if (/^(?:copy|follow|mirror|copytrade)\b/i.test(text) || /\bcopy[- ]?trad/i.test(text)) return { kind: "copyForm" };

  // A pasted address, or a coin's name on its own: its facts first, then what to do with it.
  const bare = text.replace(/^(?:check|look ?up|info(?: on)?|about|price of|what about|show(?: me)?)\s+/i, "").replace(/\s+on\s+(base|solana|sol|bnb|bsc|robinhood|rh)(?:\s+chain)?$/i, (_, c: string) => ` @${c}`);
  const [word, at] = bare.split(" @");
  if (ADDRESS.test(word) || (/^\$?[A-Za-z][A-Za-z0-9]{1,14}$/.test(word) && !VERBS.test(word) && bare.split(" ").length <= 2)) {
    return { kind: "lookup", coin: word.replace(/^\$/, ""), chain: at ? CHAIN_WORDS[at.toLowerCase()] : undefined };
  }

  // "don't buy anything", "never sell": a message that opens by saying NOT to trade is never one.
  if (/^(?:don'?t|dont|do\s+not|never)\b/i.test(text.trim())) return { kind: "error", text: "Okay, I won't trade anything. Tell me what you'd like to do instead." };
  if (isScan(text)) return readScan(text);

  const r = parseCommand(text);
  if (r.ok) return { kind: "plan", steps: r.steps, ...(r.slippagePct !== undefined ? { slippagePct: r.slippagePct } : {}) };
  // A question fills its answer into the command as read (the clause it names is in that text).
  if (r.text) text = r.text;
  if (r.missing?.what === "amount" && r.missing.coin) {
    const coin = r.missing.coin;
    const then = r.missing.then ?? "";
    // A pasted address reads short in the question.
    const shown = coin.length > 20 ? `${coin.slice(0, 6)}…${coin.slice(-4)}` : coin;
    return {
      kind: "ask",
      text: /mcap$/.test(then) ? `How much ${shown} should I buy when its market cap hits $${then.replace(/^ at | mcap$/g, "")}?` : then ? `How much ${shown} should I buy when it drops${then.replace(/^ if it drops/, "").replace(/ from ath$/, " from its all-time high")}?` : `How much ${shown} should I buy?`,
      options: BUY_SIZES.map((d) => ({ label: `$${d}`, command: text.replace(r.missing!.clause, `buy $${d} of ${coin}${then}`) })),
      template: text.replace(r.missing.clause, "buy $" + "{} of " + coin + then),
    };
  }
  if (r.missing?.what === "coin") {
    return { kind: "ask", text: "Which coin? Type its name or paste its address.", template: text.replace(r.missing.clause, `${r.missing.clause} {}`) };
  }
  return { kind: "error", text: r.error };
}

/** A wallet address in a message (a 0x one, or a Solana one). */
const WALLET_ADDR = String.raw`(?:0x[a-fA-F0-9]{40}|[1-9A-HJ-NP-Za-km-z]{32,44})`;
/** Who the wallet is, in a trader's words: "he", "this guy", "the kol", "that wallet", or the address itself. */
const WHO = String.raw`(?:he|she|they|it|him|them|this\s+\w+|that\s+\w+|the\s+\w+|${WALLET_ADDR})`;
/** "when he buys", "whenever this wallet apes", "every time the kol buys a coin", "after W buys". */
const WHEN_IT_BUYS = new RegExp(String.raw`\b(?:when|whenever|if|once|after|each\s+time|every\s+time|as\s+soon\s+as)\s+${WHO}\s+(?:\w+\s+){0,2}(?:buys?|bought|apes?|aped|enters?|gets?\s+in(?:to)?)\b`, "i");
/** "buy what he buys", "ape whatever this wallet apes", "buy everything W buys". */
const BUY_WHAT_IT_BUYS = new RegExp(String.raw`\b(?:buy|ape|get|grab)\s+(?:what|whatever|everything|anything|all)\s+(?:\w+\s+){0,2}(?:buys?|apes?|gets?)\b`, "i");

/**
 * Whether a message asks to copy a wallet's trades: a wallet address with "copy"/"follow", or "when <wallet> buys" in
 * any wording ("<wallet> buy when he buys", "buy what this guy buys"). A coin's address with "when it gets 50k volume"
 * is not a copy: the wallet must be the one buying. Pure.
 */
export function isCopy(text: string): boolean {
  if (!new RegExp(String.raw`\b${WALLET_ADDR}\b`).test(text)) return false;
  return /\b(copy|copies|copying|follow|mirror|track|copytrade)\b/i.test(text) || WHEN_IT_BUYS.test(text) || BUY_WHAT_IT_BUYS.test(text);
}

/**
 * A market cap limit, in either word order: "under 100k mcap", "below 50k mc", "when the mc is under 20k", "market cap
 * below 20k", "between 100k and 500k market cap", "mc between 10k and 50k", "over 1m mcap", "low cap" (under $100k).
 * `rest` is the text without what was read; `unread` is true when a market cap is named but no limit could be read
 * (never dropped silently, founder 2026-12-04). Pure.
 */
export function readMcap(lower: string): { minMcap?: number; maxMcap?: number; rest: string; unread: boolean } {
  const CAP = String.raw`(?:mcap|mc|m\.?c\.?|market\s*caps?|marketcap)\b`;
  const AMT = String.raw`\$?\s?(\d+(?:\.\d+)?)\s*([kmb])?\b`;
  const LINK = String.raw`\s*(?:(?:is|of|at|stays?|still|are|its|it's)\s+)*`;
  const UNDER = String.raw`(?:under|below|less than|lower than|max|sub|beneath|<=?)`;
  const OVER = String.raw`(?:over|above|more than|greater than|higher than|min|at least|>=?)`;
  const sc = (n: string, u?: string) => (u === "b" ? num(n) * 1e9 : scaled(n, u));
  let rest = lower;
  const take = (re: RegExp) => {
    const m = rest.match(re);
    if (m) rest = rest.replace(m[0], " ");
    return m;
  };
  const range =
    take(new RegExp(String.raw`\bbetween\s*${AMT}\s*(?:and|-|to)\s*${AMT}\s*(?:usd\s*)?${CAP}`)) ??
    take(new RegExp(String.raw`\b${CAP}${LINK}between\s*${AMT}\s*(?:and|-|to)\s*${AMT}`));
  const max = range ? null : (take(new RegExp(String.raw`\b${UNDER}\s*${AMT}\s*(?:usd\s*)?${CAP}`)) ?? take(new RegExp(String.raw`\b${CAP}${LINK}${UNDER}\s*${AMT}`)));
  const min = range ? null : (take(new RegExp(String.raw`\b${OVER}\s*${AMT}\s*(?:usd\s*)?${CAP}`)) ?? take(new RegExp(String.raw`\b${CAP}${LINK}${OVER}\s*${AMT}`)));
  const lowRe = /\b(?:low|micro)[- ]?caps?\b/;
  const low = !range && !max && lowRe.test(rest);
  if (low) rest = rest.replace(lowRe, " ");
  const maxMcap = range ? sc(range[3], range[4]) : max ? sc(max[1], max[2]) : low ? 100_000 : undefined;
  const minMcap = range ? sc(range[1], range[2]) : min ? sc(min[1], min[2]) : undefined;
  // Still naming a market cap with nothing read ("mc around 20k"): said, not dropped.
  const unread = maxMcap === undefined && minMcap === undefined && new RegExp(String.raw`\b${CAP}`).test(rest);
  return { ...(minMcap !== undefined ? { minMcap } : {}), ...(maxMcap !== undefined ? { maxMcap } : {}), rest, unread };
}

/** The take profit in a copy request: "tp 30%", "sell at 30% profit", "with 30% gain", "1.3x", "take profit at 2x". Pure. */
function copyTakeProfit(lower: string): { multiple: number; said: string } | undefined {
  const pct = [
    /\b(?:tp|take[- ]?profits?)\s*(?:at|of|@|is|=|:)?\s*\+?(\d+(?:\.\d+)?)(?:\s?%|(?![\d.]*\s?x\b))/,
    /\+?(\d+(?:\.\d+)?)\s?%\s*(?:profit|gain|up|tp)\b/,
    /\b(?:up|profit of|gain of|reaches|hits|pumps?|goes up)\s*(?:by\s*)?\+?(\d+(?:\.\d+)?)\s?%/,
    /\bsell\s+(?:it\s+|them\s+|all\s+)?(?:at|with|for|on|after|when it'?s? up)\s*\+?(\d+(?:\.\d+)?)\s?%/,
  ];
  for (const re of pct) {
    const m = lower.match(re);
    if (m) return { multiple: Math.round((1 + Number(m[1]) / 100) * 1e4) / 1e4, said: m[0] };
  }
  const x = lower.match(/(\d+(?:\.\d+)?)\s?x\b/);
  return x ? { multiple: Number(x[1]), said: x[0] } : undefined;
}

/**
 * Every take profit target in a copy request, with what share each sells: "sell it with 50% profit, 2x profit" (half
 * each), "sell half at 2x and the rest at 5x", "sell 25% at +50%". Targets without a share split what's left evenly, the
 * highest taking the rest. `rest` is the text without them; a string is a problem to say. Pure.
 */
export function copyTakeProfitSteps(lower: string): { steps: TpStep[]; rest: string } | string {
  const found: { multiple: number; pct?: number }[] = [];
  let rest = lower;
  for (let i = 0; i < 4; i++) {
    const tp = copyTakeProfit(rest);
    if (!tp) break;
    const at = rest.indexOf(tp.said);
    const before = rest.slice(0, at);
    const sh = before.match(/(?:\bsell\s+)?\b(half|a third|a quarter|(\d+(?:\.\d+)?)\s?%)\s*(?:of (?:it|them|the bag)\s*)?(?:at|when it'?s? up|when up|@|on|with|for)?\s*$/);
    const pct = sh ? (sh[1] === "half" ? 50 : sh[1] === "a third" ? 100 / 3 : sh[1] === "a quarter" ? 25 : Number(sh[2])) : undefined;
    found.push({ multiple: tp.multiple, pct });
    rest = (sh ? before.slice(0, before.length - sh[0].length) : before) + " " + rest.slice(at + tp.said.length);
  }
  if (!found.length) return { steps: [], rest };
  found.sort((a, b) => a.multiple - b.multiple);
  const said = found.reduce((t, x) => t + (x.pct ?? 0), 0);
  if (said > 100.001) return "The take profit targets sell more than all of it. Make them add up to 100% at most.";
  const open = found.filter((x) => x.pct === undefined);
  const each = open.length ? Math.floor((100 - said) / open.length) : 0;
  let left = 100 - said;
  const steps = found.map((x) => {
    if (x.pct !== undefined) return { multiple: x.multiple, pct: Math.round(x.pct * 100) / 100 };
    const pct = x === open[open.length - 1] ? Math.round(left * 100) / 100 : each;
    left -= pct;
    return { multiple: x.multiple, pct };
  });
  if (steps.some((x) => !(x.pct > 0))) return "I couldn't split the take profit targets. Write it like “sell half at 2x and the rest at 5x”.";
  return { steps, rest };
}

/** A take profit step in plain words: "sell half when it's up 50%", "sell the rest at 2×". Pure. */
export function tpStepWords(steps: TpStep[], i: number): string {
  const st = steps[i];
  const all = steps.reduce((t, x) => t + x.pct, 0) >= 99.99;
  const share = steps.length > 1 && all && i === steps.length - 1 ? "the rest" : st.pct >= 99.99 ? "it all" : st.pct === 50 ? "half" : `${Math.round(st.pct)}%`;
  return st.multiple < 2 ? `sell ${share} when it's up ${Math.round((st.multiple - 1) * 100)}%` : `sell ${share} at ${st.multiple}× the price I paid`;
}

/** The stop loss in a copy request: "sl 20%", "stop loss at -20%", "cut at 20% loss", "if it drops 20%". Pure. */
function copyStopLoss(lower: string): number | undefined {
  const m =
    lower.match(/\b(?:stop[- ]?loss|sl)\s*(?:at|of|@|is|=|:)?\s*-?(\d+(?:\.\d+)?)\s?%?/) ??
    lower.match(/\bstop\s*(?:at|of|@)?\s*-?(\d+(?:\.\d+)?)\s?%/) ??
    lower.match(/-?(\d+(?:\.\d+)?)\s?%\s*(?:loss|down|sl|stop)\b/) ??
    lower.match(/\b(?:drops?|falls?|dips?|dumps?|goes down|cut(?:\s+it)?(?:\s+at|\s+if\s+(?:it'?s\s+)?down)?)\s*(?:by)?\s*-?(\d+(?:\.\d+)?)\s?%/);
  return m ? Number(m[1]) : undefined;
}

/** The chains a copy watches: a Solana wallet on Solana; a 0x wallet on the chain named, or every EVM chain Crux trades. */
function copyChains(wallet: string, lower: string): CommandChain[] {
  if (!wallet.startsWith("0x")) return ["solana"];
  const named = [...new Set([...lower.matchAll(/\b(base|bnb|bsc|robinhood|rh)\b/g)].map((m) => CHAIN_WORDS[m[1]]))];
  return named.length ? named : ["base", "bnb", "robinhood"];
}

/**
 * "when <wallet> buys a coin, buy $5 and sell when it sells or at 20% profit", "<wallet> buy when he buys, tp 30%".
 * One coin at a time unless told otherwise: once it's sold, the wallet's next buy is copied. Pure, for tests.
 */
export function readCopy(text: string): Reply {
  const w = text.match(new RegExp(String.raw`\b(${WALLET_ADDR})\b`));
  if (!w) return { kind: "error", text: "Paste the wallet's address to copy." };
  const lower = plainSymbols(text.replace(w[1], " ")).toLowerCase();
  const chains = copyChains(w[1], lower);
  // "for the first time", "its first buy", "only new coins": copy only its first buy of each coin.
  const firstBuys = FIRST_BUYS.test(lower);

  // The market cap limit first, so "mc over 1m" isn't read as "for 1 minute".
  const cap0 = readMcap(lower);
  if (cap0.unread) return { kind: "error", text: "I couldn't read the market cap limit. Write it like “under 20k mc” or “mc over 50k”." };
  const sized = readWalletBuy(cap0.rest);
  const vol = readCopyVolume(sized.rest);
  if (vol.unread) return { kind: "error", text: "I couldn't read the volume. Write it like “with 50k volume”." };
  const cap = { ...cap0, rest: vol.rest };
  const dur = cap.rest.match(new RegExp(`\\b(?:for|next|over)\\s+(?:the\\s+next\\s+)?(\\d+(?:\\.\\d+)?)\\s*${TIME_UNIT}\\b`));
  const minutes = dur ? minutesOf(dur[1], dur[2]) : 60;
  // "2 coins at a time", "3 at once": held together. Else one at a time.
  const together = cap.rest.match(/\b(\d+)\s*(?:coins?\s+|tokens?\s+|bags?\s+|positions?\s+)?(?:at a time|at once|together)\b/);
  const atOnce = together ? num(together[1]) : 1;
  const rest0 = together ? cap.rest.replace(together[0], " ") : cap.rest;
  const max = rest0.match(/\b(?:up to|max(?:imum)?|at most|only)\s*(\d+)\s*(?:coins?|tokens?|copies|trades|buys)?\b/) ?? rest0.match(/\b(\d+)\s*(?:coins?|tokens?|copies|trades)\b/);
  const maxCopies = max ? num(max[1]) : COPY_LIMITS.defaultCopies;

  const tps = copyTakeProfitSteps(rest0);
  if (typeof tps === "string") return { kind: "error", text: tps };
  const tp = tps.steps.length ? tps : undefined;
  const rest = tps.rest;
  const stopLossPct = copyStopLoss(rest);
  // A take profit or stop loss named but not read is said, never dropped.
  if (!tp && /\b(?:tp|take[- ]?profits?)\b/.test(rest0)) return { kind: "error", text: "I couldn't read the take profit. Write it like “tp 30%” or “sell at 2x”." };
  if (stopLossPct === undefined && /\b(?:sl|stop[- ]?loss)\b/.test(rest)) return { kind: "error", text: "I couldn't read the stop loss. Write it like “sl 20%”." };
  // "sell when he sells", "after they sell", "exit with them": on by default unless an exit was named without it.
  const said = /\b(?:when|after|once|if|as soon as)\s+(?:it|they|he|she|him|them|the wallet|that wallet|this wallet|the kol|this guy|the dev)\s+(?:sells?|dumps?|exits?|sold|dumped)\b|\bwith (?:it|them|him|her)\b|\bfollow (?:the |its |his |her |their )?sells?\b/.test(rest);
  const followSells = said || (tp === undefined && stopLossPct === undefined);
  const usd = rest.match(/\$\s?(\d+(?:\.\d+)?)|(\d+(?:\.\d+)?)\s?(?:usd[ct]?|dollars?|bucks)\b/);

  if (!usd) {
    return {
      kind: "ask",
      text: "How much should I buy each time that wallet buys?",
      options: BUY_SIZES.map((d) => ({ label: `$${d}`, command: `${text}, buy $${d}` })),
      template: text + ", buy $" + "{}",
    };
  }
  const rule: CopyRule = { wallet: w[1], chains, usd: num(usd[1] ?? usd[2]), minutes, maxCopies, atOnce, followSells, takeProfit: tp?.steps.length === 1 && tp.steps[0].pct === 100 ? tp.steps[0].multiple : undefined, ...(tp && !(tp.steps.length === 1 && tp.steps[0].pct === 100) ? { takeProfitSteps: tp.steps } : {}), stopLossPct, ...(cap.minMcap !== undefined ? { minMcap: cap.minMcap } : {}), ...(cap.maxMcap !== undefined ? { maxMcap: cap.maxMcap } : {}), ...(COPY_DEGEN.test(lower) ? { degen: true } : /\b(relaxed|relax|looser?|risky)\b/.test(lower) ? { relaxed: true } : {}), ...(sized.minWalletUsd !== undefined ? { minWalletUsd: sized.minWalletUsd } : {}), ...(vol.minVolume !== undefined ? { minVolume: vol.minVolume } : {}), ...(firstBuys ? { firstBuys: true } : {}) };
  const problem = copyRuleProblem(rule);
  return problem ? { kind: "error", text: problem } : { kind: "copy", rule };
}

/** "degen", "yolo", "early buys", "no checks", "any pool": a copy's Degen checks. */
const COPY_DEGEN = /\b(?:degen|yolo|early (?:buys?|entr(?:y|ies))|no (?:safety )?checks|any pool)\b/;

/** "for the first time", "first-time buys", "its first buy", "first entries", "new coins", "fresh coins": first buys only. */
const FIRST_BUYS = /\bfor the first time\b|\bfirst[- ]time\b|\bfirst (?:buys?|entr(?:y|ies))\b|\b(?:only |brand[- ])?new (?:coins?|tokens?)\b|\bfresh (?:coins?|tokens?|buys?|entr(?:y|ies))\b|\bnever (?:held|bought|had)\b/;

/** What's wrong with a copy's rules (typed or from the copy form), or null. Pure. */
export function copyRuleProblem(rule: CopyRule): string | null {
  if (!new RegExp(String.raw`^${WALLET_ADDR}$`).test(rule.wallet)) return "Paste the wallet's address to copy.";
  if (!(rule.minutes >= SCAN_LIMITS.minMinutes && rule.minutes <= SCAN_LIMITS.maxMinutes)) return `Copying runs between ${SCAN_LIMITS.minMinutes} minutes and ${SCAN_LIMITS.maxMinutes / 60} hours.`;
  if (!(Number.isInteger(rule.maxCopies) && rule.maxCopies >= 1 && rule.maxCopies <= COPY_LIMITS.maxCopies)) return `I copy between 1 and ${COPY_LIMITS.maxCopies} coins in all.`;
  if (!(Number.isInteger(rule.atOnce) && rule.atOnce >= 1 && rule.atOnce <= rule.maxCopies)) return `I can hold between 1 and ${rule.maxCopies} copied coins at a time.`;
  if (!(rule.usd > 0)) return "Each copy needs an amount above $0.";
  if ((rule.minMcap !== undefined && !(rule.minMcap > 0)) || (rule.maxMcap !== undefined && !(rule.maxMcap > 0))) return "A market cap limit is above $0.";
  if (rule.minMcap !== undefined && rule.maxMcap !== undefined && rule.minMcap >= rule.maxMcap) return "The smallest market cap has to be under the biggest.";
  if (rule.minWalletUsd !== undefined && !(rule.minWalletUsd > 0)) return "The wallet's smallest buy is above $0.";
  if (rule.minVolume !== undefined && !(rule.minVolume > 0)) return "The smallest volume is above $0.";
  if (rule.takeProfit !== undefined && !(rule.takeProfit > 1 && rule.takeProfit <= 1000)) return "Take profit is above what you paid, for example 2x or 30% profit.";
  if (rule.takeProfitSteps !== undefined) {
    const st = rule.takeProfitSteps;
    if (st.length < 1 || st.length > 4) return "Take profit has 1 to 4 targets.";
    if (st.some((x) => !(x.multiple > 1 && x.multiple <= 1000))) return "Each take profit target is above what you paid, for example +50% or 2x.";
    if (st.some((x) => !(x.pct > 0 && x.pct <= 100))) return "Each take profit target sells between 1% and 100% of it.";
    if (st.some((x, i) => i > 0 && !(x.multiple > st[i - 1].multiple))) return "Each take profit target is higher than the one before.";
    if (st.reduce((t, x) => t + x.pct, 0) > 100.001) return "The take profit targets sell more than all of it. Make them add up to 100% at most.";
  }
  if (rule.stopLossPct !== undefined && !(rule.stopLossPct > 0 && rule.stopLossPct < 100)) return "A stop loss is between 1% and 99%.";
  return null;
}

/**
 * The copied wallet's own buy size: "when he buys above 200 usd", "buys over $200", "if it buys more than $1k", "buys of
 * $200+". `rest` is the text without it. Pure.
 */
export function readWalletBuy(lower: string): { minWalletUsd?: number; rest: string } {
  const m =
    lower.match(/\b(?:buys?|bought|buying|apes?|aped|spends?|spent)\s+(?:(?:a|the|any)\s+(?:coin|token)\s+)?(?:for\s+|with\s+|of\s+|in\s+)?(?:above|over|more than|at least|min(?:imum)?|>=?)\s*\$?\s?(\d+(?:\.\d+)?)\s*(k)?\s*(?:usd[ct]?|dollars?|bucks|\$)?/) ??
    lower.match(/\b(?:buys?|bought|buying|apes?|spends?)\s+(?:of\s+|for\s+)?\$\s?(\d+(?:\.\d+)?)\s*(k)?\s*\+/);
  if (!m) return { rest: lower };
  return { minWalletUsd: scaled(m[1], m[2]), rest: lower.replace(m[0], " ") };
}

/** "with vol of 50k", "50k volume", "volume over 50k": dollars traded in the coin's last hour. `unread`: named, not read. Pure. */
export function readCopyVolume(lower: string): { minVolume?: number; rest: string; unread: boolean } {
  const m =
    lower.match(/\b(?:with\s+(?:a\s+)?)?(?:vol|volume)\s*(?:of|over|above|at least|min(?:imum)?|>=?|is|:)?\s*\$?\s?(\d+(?:\.\d+)?)\s*([km])?\b\+?/) ??
    lower.match(/(?:\bwith\s+)?\$?\s?(\d+(?:\.\d+)?)\s*([km])?\s*\+?\s*(?:usd\s*)?(?:of\s+)?(?:vol|volume)\b/);
  if (m) return { minVolume: scaled(m[1], m[2]), rest: lower.replace(m[0], " "), unread: false };
  return { rest: lower, unread: /\b(?:vol|volume)\b/.test(lower) };
}

/** "a market cap under $20K", or null without a limit. */
const capWords = (r: { minMcap?: number; maxMcap?: number }) =>
  r.minMcap !== undefined && r.maxMcap !== undefined
    ? `a market cap between ${moneyShort(r.minMcap)} and ${moneyShort(r.maxMcap)}`
    : r.maxMcap !== undefined
      ? `a market cap under ${moneyShort(r.maxMcap)}`
      : r.minMcap !== undefined
        ? `a market cap over ${moneyShort(r.minMcap)}`
        : null;

/** The copy's rules in plain words, for its card. */
export function describeCopy(r: CopyRule, server = false): string[] {
  if (r.onSell) {
    const exits = [
      r.takeProfitSteps?.length ? r.takeProfitSteps.map((_, i, all) => tpStepWords(all, i)).join(" and ") : r.takeProfit ? (r.takeProfit < 2 ? `sell it all when it's up ${Math.round((r.takeProfit - 1) * 100)}%` : `sell it all at ${r.takeProfit}× the price I paid`) : null,
      r.stopLossPct ? `sell it all if it drops ${r.stopLossPct}%` : null,
    ].filter(Boolean);
    return [
      `Watch wallet ${shortAddr(r.wallet)} for ${span(r.minutes)}. Crux does it, even with this page closed.`,
      `When it sells coin ${shortAddr(r.onSell.coin)} (a tenth or more of what it holds), buy $${r.usd} of that coin, once.`,
      exits.length > 1 ? `Then ${exits.join(", or ")}, whichever comes first.` : exits.length ? `Then ${exits[0]}.` : "No exit set: you sell it yourself.",
      "You picked this coin, so I don't run the safety checks on it. If the wallet doesn't sell in that time, nothing is bought.",
    ];
  }
  const exits = [
    r.followSells ? "sell all of it when that wallet sells (half or more of what it bought)" : null,
    r.takeProfitSteps?.length
      ? r.takeProfitSteps.map((_, i, all) => tpStepWords(all, i)).join(" and ")
      : r.takeProfit
        ? r.takeProfit < 2
          ? `sell it all when it's up ${Math.round((r.takeProfit - 1) * 100)}%`
          : `sell it all at ${r.takeProfit}× the price I paid`
        : null,
    r.stopLossPct ? `sell it all if it drops ${r.stopLossPct}%` : null,
  ].filter(Boolean);
  return [
    `Watch wallet ${r.wallet.slice(0, 4)}…${r.wallet.slice(-4)} on ${chainList(r.chains)} for ${span(r.minutes)}${server ? ". Crux does it, even with this page closed" : " (keep this page open)"}.`,
    `Each time it buys${r.minWalletUsd ? ` $${r.minWalletUsd.toLocaleString("en-US")} or more of` : ""} a coin${r.firstBuys ? " for the first time" : ""}${capWords(r) ? ` with ${capWords(r)} at that moment` : ""}${r.minVolume ? `${capWords(r) ? " and" : " with"} at least ${moneyShort(r.minVolume)} traded in its last hour` : ""} that passes the safety checks, buy $${r.usd} of it.`,
    exits.length > 1 ? `Then ${exits.join(", or ")}, whichever comes first.` : exits.length ? `Then ${exits[0]}.` : "No exit set: you sell them yourself.",
    r.firstBuys ? "First buys only: if it buys more of a coin it already had, I skip it." : null,
    r.atOnce === 1
      ? `One coin at a time: while I hold one, I skip its other buys. Once it's sold, I copy its next ${r.firstBuys ? "new coin" : "buy"} (at most ${r.maxCopies} coins in all).`
      : `Up to ${r.atOnce} coins at a time; once one is sold, I copy its next ${r.firstBuys ? "new coin" : "buy"} (at most ${r.maxCopies} coins in all).`,
  ].filter((x): x is string => !!x);
}

/**
 * Whether a message asks Crux to go and find a coin rather than trade a named one: "scan…", "find…", or "buy a coin
 * which/that/with…" ("buy a solana coin which is launched in 1 hour and with 50k volume"). Pure.
 */
export function isScan(text: string): boolean {
  // A named coin (a pasted address, a $TICKER) is a trade of that coin, never a search for another (live 2026-12-02:
  // "buy $5 of 0x… at 100k mcap" scanned every chain for a different coin).
  if (/\b(?:0x[a-fA-F0-9]{40}|[1-9A-HJ-NP-Za-km-z]{32,44})\b/.test(text) || /(?:^|\s)\$[A-Za-z][A-Za-z0-9]{0,14}\b/.test(text)) return false;
  return (
    /\b(scan|watch|hunt|snipe|look for|find)\b/i.test(text) ||
    /\b(?:a|any|some|one|the)\s+(?:(?:new|newest|fresh|trending|hot|hyped|young|top|random|good|newly\s+launched)\s+)?(?:solana\s+|sol\s+|base\s+|bnb\s+)?(?:new\s+)?(?:coin|token|memecoin|meme|launch|pair)s?\b/i.test(text) ||
    /\b(?:something|anything)\b/i.test(text) ||
    // Describing the coin instead of naming it (2026-11-24, live: "buy coin which was launched in 15 mins and has 50k
    // volume" read "WAS" as a coin): "coin which/that…", "launched in 15 mins", "50k volume".
    /\b(?:coin|token|memecoin|meme)s?\s+(?:which|that|with|launched|created)\b/i.test(text) ||
    /\b(?:launched|created|listed)\s+(?:in|within|less than|under|the last|in the last)\b/i.test(text) ||
    /\b\d+(?:\.\d+)?\s*[km]\s*(?:usd\s*)?(?:of\s+)?(?:vol|volume)\b/i.test(text) ||
    // Trader shorthand (2026-12-01): "a 15 min old coin", "a low cap gem", "new coins", "a pre-grad play", "koth".
    /\b\d+\s*(?:mins?|minutes?|h|hrs?|hours?)\s+old\b|\blow[- ]?caps?\b|\bmicro[- ]?caps?\b|\bgems?\b|\b(?:new|fresh|young)\s+(?:coins|tokens|launches|pairs|plays)\b|\bpre[- ]?grad|\bkoth\b|\bking of the hill\b|\b(?:about|close|near(?:ly)?|almost)\s+(?:to\s+)?(?:graduat|bond|migrat)|\balmost bonded\b|\b\d+\s?%\s*bonded\b/i.test(text) ||
    // A market cap range is a filter ("under 500k mcap"); "buy bonk at 100k mcap" is a target for a named coin.
    /\b(?:under|below|less than|over|above|more than|between|sub|max|min|at least)\s*\$?\s?\d+(?:\.\d+)?\s*[kmb]?\s*(?:usd\s*)?(?:and\s*\$?\s?\d+(?:\.\d+)?\s*[kmb]?\s*)?(?:mcap|mc|market\s*caps?|marketcap)\b/i.test(text)
  );
}

/** "1 hour", "30 min" → minutes. */
// Days too ("launched in the last 30 days"): read, then refused plainly past the scan's age limit (it was ignored, and the
// scan silently kept 24 hours, live 2026-12-16).
const minutesOf = (n: string, unit: string) => Math.round(num(n) * (/^d/i.test(unit) ? 1_440 : /^h/i.test(unit) ? 60 : 1));
const TIME_UNIT = "(days?|d|hours?|hrs?|h|minutes?|mins?|m)";

/** "scan solana for 1 hour, buy $5 of a coin with 50k volume, sell at 2x". Pure, for tests. */
export function readScan(text: string): Reply {
  let lower = plainSymbols(text).toLowerCase();

  // Which chains: the ones named ("scan solana…", "base and bnb"), else every chain Crux trades.
  const named = ALL_CHAINS.filter((c) => (c === "solana" ? /\b(solana|sol)\b/ : c === "base" ? /\bbase\b/ : c === "robinhood" ? /\b(robinhood|rh)\b/ : c === "elysium" ? /\b(elysium|ely)\b/ : /\b(bnb|bsc|binance)\b/).test(lower));
  let chains: CommandChain[] = /\b(all|every|any|each)\s+(?:the\s+)?(?:3\s+|three\s+)?chains?\b|\b(?:3|three)\s+chains\b|\ball of them\b/.test(lower) ? [...ALL_CHAINS] : named.length ? named : [...ALL_CHAINS];

  // How old the coin must be at least: "1 hour plus", "older than 2 hours", "at least 30 min old".
  const older =
    lower.match(new RegExp(`\\b(\\d+(?:\\.\\d+)?)\\s*${TIME_UNIT}\\s*(?:\\+|plus\\b|or (?:more|older)\\b)`)) ??
    lower.match(new RegExp(`\\b(?:older than|more than|over|at least|above|min(?:imum)?(?: age(?: of)?)?)\\s*(\\d+(?:\\.\\d+)?)\\s*${TIME_UNIT}\\b(?:\\s+old)?`));
  const minAgeHours = older ? minutesOf(older[1], older[2]) / 60 : 0;
  if (older) lower = lower.replace(older[0], " ");

  // How new the coin must be: "launched in 1 hour", "launched within the last 30 min", "under 2 hours old".
  const age =
    lower.match(new RegExp(`\\b(?:launched|created|listed|made|born|started)\\s+(?:in|within|in the|less than|under)?\\s*(?:the\\s+)?(?:last|past)?\\s*(\\d+(?:\\.\\d+)?)\\s*${TIME_UNIT}\\b`)) ??
    lower.match(new RegExp(`\\b(?:under|less than|below)?\\s*(\\d+(?:\\.\\d+)?)\\s*${TIME_UNIT}\\s+old\\b`)) ??
    lower.match(new RegExp(`\\b(?:launch(?:es|ed)?|coins?|tokens?|pairs?|plays?)\\s+(?:under|less than|below|younger than|within)\\s*(\\d+(?:\\.\\d+)?)\\s*${TIME_UNIT}\\b`)) ??
    lower.match(new RegExp(`\\byounger than\\s*(\\d+(?:\\.\\d+)?)\\s*${TIME_UNIT}\\b`)) ??
    // "scan all chains under 30 min", "anything less than 1h" (a scan's own run time is "for 30 min").
    lower.match(new RegExp(`\\b(?:under|less than|below)\\s+(\\d+(?:\\.\\d+)?)\\s*${TIME_UNIT}\\b`));
  // "just launched" / "brand new": the last hour.
  // "launched in the last hour", "launched today": no number.
  const lastHour = !age && /\b(?:launched|created|listed|made)\s+(?:in|within)?\s*(?:the\s+)?(?:last|past)\s+hour\b/.test(lower);
  const justNow = !age && /\b(?:just|freshly)\s+(?:launched|created|listed|dropped)\b|\bbrand[- ]new\b/.test(lower);
  const maxAgeHours = age ? minutesOf(age[1], age[2]) / 60 : justNow || lastHour ? 1 : SCAN_LIMITS.maxAgeHours;
  if (age) lower = lower.replace(age[0], " ");

  // Already moving: "up 100% in the last hour", "up 50% in 5 min", "up 200% today"; "pumping right now" (20% in 5 minutes).
  const upM = lower.match(/\bup\s*\+?(\d+(?:\.\d+)?)\s?%\s*(?:in|over|during)\s*(?:the\s*)?(?:last\s*|past\s*)?(5\s*m(?:in(?:ute)?s?)?|1\s*h(?:ours?|rs?)?|an?\s+hour|hour|24\s*h(?:ours?|rs?)?|(?:a\s+)?day|today)\b/);
  const pumping = !upM && /\b(?:pumping|mooning|sending|ripping|going parabolic)\b/.test(lower);
  const minUpPct = upM ? num(upM[1]) : pumping ? 20 : undefined;
  const upWindow: "5m" | "1h" | "24h" | undefined = upM ? (/^5/.test(upM[2]) ? "5m" : /24|day/.test(upM[2]) ? "24h" : "1h") : pumping ? "5m" : undefined;
  if (upM) lower = lower.replace(upM[0], " ");
  // "overnight", "while I sleep": a long watch (8 hours).
  const overnight = /\b(?:overnight|all night|while i(?:'m| am)? (?:sleep|asleep|sleeping)|while i sleep)\b/.test(lower);
  const dur = lower.match(new RegExp(`\\b(?:for|next|over)\\s+(?:the\\s+next\\s+)?(\\d+(?:\\.\\d+)?)\\s*${TIME_UNIT}\\b`)) ?? lower.match(/\b(\d+(?:\.\d+)?)\s*(hours?|hrs?|h|minutes?|mins?)\b/);
  // Watching only when asked: "scan", "watch", "keep looking", "snipe", or how long to look for.
  const watch = !!dur || overnight || /\b(scan|scanning|watch|watching|monitor|snipe|sniping|hunt|keep (?:looking|watching|checking|scanning)|look out|wait for)\b/.test(lower);
  const minutes = dur ? minutesOf(dur[1], dur[2]) : overnight ? 480 : 60;

  // Volume first, so its "$50k" isn't read as the buy amount.
  const vol =
    lower.match(/\$?\s?(\d+(?:\.\d+)?)\s*([km])?\s*(?:usd\s*)?(?:of\s+|in\s+)?(?:vol|volume)\b/) ??
    lower.match(/\b(?:vol|volume)\s*(?:of|is|:)?\s*(?:over|above|more than|greater than|bigger than|higher than|at least|min(?:imum)?(?: of)?|>=?)?\s*\$?\s?(\d+(?:\.\d+)?)\s*([km])?\b/);
  const minVolume = vol ? scaled(vol[1], vol[2]) : 50_000;
  let rest = vol ? lower.replace(vol[0], " ") : lower;
  // Market cap, in either word order (readMcap).
  const cap = readMcap(rest);
  const { maxMcap, minMcap } = cap;
  rest = cap.rest;
  // Holders: "500 holders", "500+ holders", "at least 1k holders".
  const holdM = rest.match(/\b(?:at least|over|more than|min)?\s*(\d+(?:\.\d+)?)\s*(k)?\s*\+?\s*holders\b/);
  const minHolders = holdM ? Math.round(scaled(holdM[1], holdM[2])) : undefined;
  if (holdM) rest = rest.replace(holdM[0], " ");
  // The creator's share: "dev holds under 5%", "creator under 10%".
  const devM = rest.match(/\b(?:dev|developer|creator|deployer)\s+(?:holds?|has|owns?|with|holding)?\s*(?:under|below|less than|<)\s*(\d+(?:\.\d+)?)\s?%/);
  const maxDevPct = devM ? num(devM[1]) : undefined;
  if (devM) rest = rest.replace(devM[0], " ");
  // What Crux can't check yet: said on the card instead of quietly dropped.
  const unsupported = ([
    [/\bkols?\b|\bsmart money\b|\bwhales?\s+(?:are\s+)?buying\b|\binsiders?\b/, "which wallets are buying (KOLs, smart money)"],
    [/\bbuy(?:ing)? pressure\b|\bmore buys than sells\b|\bbuy[- ]?sell ratio\b/, "buy pressure"],
    [/\bno dev sells?\b|\bdev (?:has ?n.?t|did ?n.?t|not|never) sold\b|\bdev (?:still )?holding\b/, "whether the creator has sold"],
    [/\bsocials?\b|\btwitter\b|\btelegram\b|\bwebsite\b|\bcommunity\b/, "its socials"],
  ] as const).filter(([re]) => re.test(lower)).map(([, what]) => what);

  // Profit as a percent ("20% profit", "up 50%", "when it reaches 20%"): 20% → sell at 1.2×.
  const gain =
    rest.match(/(\d+(?:\.\d+)?)\s?%\s*(?:profit|gain|up)\b/) ??
    rest.match(/\b(?:up|profit of|gain of|reaches|hits)\s*\+?(\d+(?:\.\d+)?)\s?%/) ??
    rest.match(/\b(?:tp|take\s+profits?)\s*(?:at|@|of)?\s*\+?(\d+(?:\.\d+)?)\s?%/) ??
    rest.match(/\b(?:sell|exit|out|dump)\b[^,.;]*?\+\s?(\d+(?:\.\d+)?)\s?%/);
  let rest2 = gain ? rest.replace(gain[0], " ") : rest;
  const usd = rest2.match(/\$\s?(\d+(?:\.\d+)?)|(\d+(?:\.\d+)?)\s?(?:usd[ct]?|dollars?|bucks)\b/);
  const tpx = rest2.match(/(\d+(?:\.\d+)?)\s?x\b/);
  const tp = tpx ? num(tpx[1]) : gain ? 1 + num(gain[1]) / 100 : undefined;
  // Buy on a dip: "with a 30% dip", "30% pullback", "on a dip of 30%", "buy it when it dips 30%", "when it drops 30%, buy"
  // (founder 2026-12-01). A drop tied to selling stays a stop loss: "sell if it drops 30%", "SL 30%".
  const noSell = String.raw`(?:(?!\bsell)[^,.;])*?`;
  const dropWord = String.raw`(?:dips?|drops?|falls?|pulls?\s+back|retraces?|goes\s+down)\s*(?:by\s*)?(\d+(?:\.\d+)?)\s?%`;
  const dipM =
    rest2.match(/(\d+(?:\.\d+)?)\s?%\s*(?:dip|pullback|retrace(?:ment)?)\b/) ??
    rest2.match(/\b(?:dip|pullback)\s+of\s+(\d+(?:\.\d+)?)\s?%/) ??
    rest2.match(/\bbuy(?:ing)?\s+(?:the\s+)?dips?\s*(?:of\s*|at\s*)?-?(\d+(?:\.\d+)?)\s?%/) ??
    rest2.match(/(\d+(?:\.\d+)?)\s?%\s*(?:off|down from|below|under)\s+(?:the|its|it'?s)\s+(?:top|highs?|ath|peak|all[- ]time[- ]high)\b/) ??
    // "dipped 70% from its ath", "down 60% from the top", "dumped 50% off its high" (already down that far, or once it is).
    rest2.match(/\b(?:dipped|dips?|dropped|drops?|fell|falls?|is\s+down|down|dumped|dumps?|crashed|retraced|nuked|bled)\s+(?:by\s+)?(\d+(?:\.\d+)?)\s?%\s*(?:from|off|below|under)\s+(?:the\s+|its\s+|it'?s\s+)?(?:ath|top|highs?|peak)\b/) ??
    rest2.match(/\bretrac(?:e|ed|es|ing)\s*(?:by\s*)?(\d+(?:\.\d+)?)\s?%/) ??
    rest2.match(/\b(?:wait(?:ing)?\s+for|on)\s+(?:a\s+)?(\d+(?:\.\d+)?)\s?%\s*(?:drop|dip|pullback|retrace|correction)\b/) ??
    rest2.match(new RegExp(String.raw`\bbuy\b${noSell}\b(?:when|once|if|after|on)\b${noSell}\b${dropWord}`)) ??
    rest2.match(new RegExp(String.raw`\b(?:when|once|if|after)\s+(?:it\s+)?${dropWord}\s*,?\s*(?:then\s+)?buy\b`));
  const dipPct = dipM ? num(dipM[1]) : undefined;
  if (dipM) rest2 = rest2.replace(dipM[0], " ");
  const sl =
    rest2.match(/\b(?:stop[- ]?loss|sl)\s*(?:at|of)?\s*-?(\d+(?:\.\d+)?)\s?%/) ??
    rest2.match(/\bstop(?:\s+out)?\s+(?:it\s+)?(?:at\s+)?-\s?(\d+(?:\.\d+)?)\s?%/) ??
    rest2.match(/\bcut\s+(?:it\s+|losses\s+|my losses\s+)?(?:at\s+)?-?(\d+(?:\.\d+)?)\s?%/) ??
    rest2.match(/\b(?:drops?|falls?|dips?)\s*(?:by)?\s*(\d+(?:\.\d+)?)\s?%/);

  const showOnly = SHOW_ONLY.test(lower) && !usd;
  // "relaxed checks", "risky", "degen": the looser safety checks (the card shows the warning before anything starts).
  const relaxed = /\b(relaxed|relax|looser?|risky|degen|yolo)\b/.test(lower);
  // "About to graduate" / "almost bonded" / "90% bonded": a pump.fun coin near the end of its curve (founder 2026-12-01).
  const gradPct = lower.match(/(\d{2})\s?%\s*(?:bonded|bonding|bond(?:ing)? curve|curve|of (?:the|its) curve|to graduat\w*)/);
  const nearGrad = gradPct || /\b(?:about|close|near(?:ly)?|almost|soon|ready|going|set|due)\s+(?:to\s+)?(?:graduat|bond|migrat)\w*|\bpre[- ]?grad\w*|\balmost (?:bonded|full)\b|\bnear(?:ing)? (?:its )?graduation\b/.test(lower);
  const koth = /\bkoth\b|\bking of the hill\b/.test(lower);
  const nearGradPct = nearGrad ? Math.min(99, Math.max(50, gradPct ? num(gradPct[1]) : NEAR_GRADUATION_PCT)) : koth ? 50 : undefined;
  // Graduation here is pump.fun's curve: Solana only. On Base, BNB Chain and Robinhood Chain coins trade on a normal
  // pool from launch (BNB Chain's four.meme curve coins can't be bought until they graduate). Asked on those chains
  // alone: said plainly, with both ways forward. Asked with no chain: Solana, with every chain (without it) offered.
  let everyChainWithoutGrad: string | undefined;
  if (nearGradPct !== undefined) {
    const withoutGrad = text
      .replace(/\b\d{2}\s?%\s*(?:bonded|bonding|bond(?:ing)? curve|curve|of (?:the|its) curve|to graduat\w*)/gi, " ")
      .replace(/\b(?:and\s+|that(?:'s| is)\s+|which\s+is\s+|is\s+)?(?:about|close|near(?:ly)?|almost|soon|ready|going|set|due)\s+(?:to\s+)?(?:graduat|bond|migrat)\w*|\bpre[- ]?grad\w*|\balmost (?:bonded|full)\b|\bnear(?:ing)? (?:its )?graduation\b|\bkoth\b|\bking of the hill\b/gi, " ")
      .replace(/\s+,/g, ",")
      .replace(/\s{2,}/g, " ")
      .trim();
    if (named.length > 0 && !named.includes("solana")) {
      const where = named.map((c) => CHAIN_WORDS_PLAIN[c]).join(" and ");
      return {
        kind: "ask",
        text: `“About to graduate” is a pump.fun curve, which only Solana coins have. On ${where} coins trade on a normal pool from launch, so there's nothing to graduate. Which do you want?`,
        options: [
          { label: `${where}, without “about to graduate”`, command: withoutGrad },
          { label: "Solana pump.fun coins about to graduate", command: text.replace(/\b(?:base|bnb|bsc|binance|robinhood|rh)(?:\s+chain)?\b/gi, "solana") },
        ],
      };
    }
    if (named.length === 0) everyChainWithoutGrad = `${withoutGrad} on all chains`;
    chains = ["solana"];
  }
  if (showOnly) {
    const rule: ScanRule = { chains, watch: false, minutes, minVolume, usd: 0, safetyStop: false, maxAgeHours, minAgeHours, showOnly: true, ...(relaxed ? { relaxed } : {}), ...(nearGradPct !== undefined ? { nearGradPct } : {}), ...(everyChainWithoutGrad ? { everyChainWithoutGrad } : {}) };
    if (minAgeHours >= maxAgeHours) return { kind: "error", text: `I look at coins up to ${maxAgeHours} hours old, so “at least ${minAgeHours} hours old” leaves nothing. Try a smaller age.` };
    if (!(maxAgeHours > 0 && maxAgeHours <= SCAN_LIMITS.maxAgeHours)) return { kind: "error", text: `I can look at coins launched within the last ${SCAN_LIMITS.maxAgeHours} hours at most.` };
    return { kind: "scan", rule };
  }
  if (!usd) {
    return {
      kind: "ask",
      text: "How much should I buy when I find a coin? Or say “just show me” to see it without buying.",
      options: BUY_SIZES.map((d) => ({ label: `$${d}`, command: `${text}, buy $${d}` })),
      template: text + ", buy $" + "{}",
    };
  }
  const noStop = /\bno stop[- ]?loss\b|\bwithout (?:a )?stop[- ]?loss\b|\bno safety stop\b/.test(lower);
  const rule: ScanRule = {
    chains,
    // A dip takes time to come: always watched (on Crux's server).
    watch: watch || dipPct !== undefined,
    minutes,
    minVolume,
    usd: num(usd[1] ?? usd[2]),
    ...(dipPct !== undefined ? { dipPct } : {}),
    takeProfit: tp,
    stopLossPct: sl ? num(sl[1]) : noStop ? undefined : SAFETY_STOP_PCT,
    safetyStop: !sl && !noStop,
    maxAgeHours,
    minAgeHours,
    ...(relaxed ? { relaxed } : {}),
    ...(nearGradPct !== undefined ? { nearGradPct } : {}),
    ...(everyChainWithoutGrad ? { everyChainWithoutGrad } : {}),
    ...(minMcap !== undefined ? { minMcap } : {}),
    ...(maxMcap !== undefined ? { maxMcap } : {}),
    ...(minHolders !== undefined ? { minHolders } : {}),
    ...(maxDevPct !== undefined ? { maxDevPct } : {}),
    ...(minUpPct !== undefined ? { minUpPct, upWindow } : {}),
    ...(unsupported.length ? { unsupported: [...unsupported] } : {}),
  };
  if (minMcap !== undefined && maxMcap !== undefined && minMcap >= maxMcap) return { kind: "error", text: "The smallest market cap has to be under the biggest." };
  if (minAgeHours >= maxAgeHours) return { kind: "error", text: `I look at coins up to ${maxAgeHours} hours old, so “at least ${minAgeHours} hours old” leaves nothing. Try a smaller age.` };
  if (!(maxAgeHours > 0 && maxAgeHours <= SCAN_LIMITS.maxAgeHours)) return { kind: "error", text: `I can look at coins launched within the last ${SCAN_LIMITS.maxAgeHours} hours at most.` };
  if (watch && (rule.minutes < SCAN_LIMITS.minMinutes || rule.minutes > SCAN_LIMITS.maxMinutes)) return { kind: "error", text: `A scan runs between ${SCAN_LIMITS.minMinutes} minutes and ${SCAN_LIMITS.maxMinutes / 60} hours.` };
  if (!(rule.usd > 0)) return { kind: "error", text: "A scan's buy needs an amount above $0." };
  if (rule.takeProfit !== undefined && !(rule.takeProfit > 1 && rule.takeProfit <= 1000)) return { kind: "error", text: "Take profit is above what you paid, for example 2x or 20% profit." };
  if (rule.stopLossPct !== undefined && !(rule.stopLossPct > 0 && rule.stopLossPct < 100)) return { kind: "error", text: "A stop loss is between 1% and 99%." };
  return { kind: "scan", rule };
}

/** "$50k", "$1.2M". */
export const moneyShort = (n: number) => (n >= 1_000_000 ? `$${+(n / 1_000_000).toFixed(1)}M` : n >= 1_000 ? `$${+(n / 1_000).toFixed(1)}k` : `$${n}`);

/** The scan's rules in plain words, for its card. */
/** "1 hour", "30 minutes", "1.5 hours". */
const span = (minutes: number) => (minutes >= 60 ? `${+(minutes / 60).toFixed(2)} hour${minutes === 60 ? "" : "s"}` : `${Math.round(minutes)} minutes`);

const CHAIN_WORDS_PLAIN: Record<CommandChain, string> = { solana: "Solana", base: "Base", bnb: "BNB Chain", robinhood: "Robinhood Chain", elysium: "Elysium" };
const chainList = (cs: CommandChain[]) => {
  const n = cs.map((c) => CHAIN_WORDS_PLAIN[c]);
  return n.length <= 1 ? (n[0] ?? "") : `${n.slice(0, -1).join(", ")} and ${n[n.length - 1]}`;
};

/** `onServer`: Crux's server watches (the page may close); else this page watches (it must stay open). */
export function describeScan(r: ScanRule, onServer = false): string[] {
  const extra = [
    r.minMcap !== undefined && r.maxMcap !== undefined ? `a market cap between ${moneyShort(r.minMcap)} and ${moneyShort(r.maxMcap)}` : r.maxMcap !== undefined ? `a market cap under ${moneyShort(r.maxMcap)}` : r.minMcap !== undefined ? `a market cap over ${moneyShort(r.minMcap)}` : null,
    r.minHolders !== undefined ? `${r.minHolders.toLocaleString("en-US")}+ holders` : null,
    r.maxDevPct !== undefined ? `its creator holding under ${r.maxDevPct}%` : null,
    r.minUpPct !== undefined ? `already up ${r.minUpPct}%+ in the last ${r.upWindow === "5m" ? "5 minutes" : r.upWindow === "24h" ? "day" : "hour"}` : null,
  ].filter(Boolean);
  const asked = extra.length ? `, ${extra.join(", ")}` : "";
  const cant = r.unsupported?.length ? [`I can't check ${r.unsupported.join(" or ")} yet, so this scan doesn't use it.`] : [];
  const grad = r.nearGradPct !== undefined ? `, about to graduate (its pump.fun curve ${r.nearGradPct}%+ full)` : "";
  const age = r.minAgeHours > 0 ? `launched between ${span(r.minAgeHours * 60)} and ${span(r.maxAgeHours * 60)} ago` : `launched within the last ${span(r.maxAgeHours * 60)}`;
  const profit = r.takeProfit ? (r.takeProfit < 2 ? `when it's up ${Math.round((r.takeProfit - 1) * 100)}%` : `at ${r.takeProfit}× the price I paid`) : null;
  const exits = [profit ? `sell it all ${profit}` : null, r.stopLossPct ? `sell it all if it drops ${r.stopLossPct}%${r.safetyStop ? " (a safety stop; say “no stop loss” to skip it)" : ""}` : null].filter(Boolean).join(", or ");
  if (r.showOnly) {
    return [
      `Find the best coin on ${chainList(r.chains)} right now: ${age}${grad}${asked}, at least ${moneyShort(r.minVolume)} traded in its last hour, and passing the safety checks.`,
      "Show it to you. Nothing is bought.",
      ...cant,
    ];
  }
  if (!r.watch) {
    return [
      `Find the best coin on ${chainList(r.chains)} right now: ${age}${grad}${asked}, at least ${moneyShort(r.minVolume)} traded in its last hour, and passing the safety checks.`,
      `Show it to you to buy $${r.usd}. Nothing is bought until you confirm.`,
      exits ? `Then ${exits}. That part keeps running even with the page closed.` : "No exit set: you sell it yourself.",
      ...cant,
    ];
  }
  return [
    onServer ? `Crux watches coins on ${chainList(r.chains)} for ${span(r.minutes)}, even with this page closed.` : `Watch coins on ${chainList(r.chains)} for ${span(r.minutes)} (keep this page open).`,
    r.dipPct
      ? `Watch every coin ${age}${grad}${asked} with at least ${moneyShort(r.minVolume)} traded in its last hour that passes the safety checks, and buy $${r.usd} of the first one to fall ${r.dipPct}% under its all-time high (its pool and holders checked again first). One coin at most.`
      : `Buy $${r.usd} of the first coin Crux finds ${age}${grad}${asked} with at least ${moneyShort(r.minVolume)} traded in its last hour that passes the safety checks. One coin at most.`,
    exits ? `Then ${exits}. That part keeps running even with the page closed.` : "No exit set: you sell it yourself.",
    ...cant,
  ];
}

const shortAddr = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`;
/** Ways of saying a wallet sold. */
const SELLS = String.raw`(?:sells?|sold|selling|dumps?|dumped|dumping|exits?|exited|exiting|offloads?|unloads?|jeets?|jeeted|starts?\s+selling|takes?\s+profits?|cashes?\s+out|rugs?|rugged)`;
/** "when <wallet> sells", "when the wallet <W> dumps", "if W starts selling": the wallet as the one selling ("copy W sell at 2x" is an exit). */
const WALLET_SELLS = new RegExp(String.raw`\b(?:when|whenever|if|once|after|as\s+soon\s+as|the\s+moment)\s+(?:the\s+|this\s+|that\s+)?(?:wallet\s+|trader\s+|whale\s+|dev\s+|kol\s+)?(${WALLET_ADDR})\s+(?:(?:has|have|just|then|starts?|begins?|is|it|they|he|she|wallet|also|really|finally|all)\s+){0,3}${SELLS}\b`, "i");
/** Someone (no address) selling: "the dev sells", "when he dumps", "whale sells". */
const SOMEONE_SELLS = new RegExp(String.raw`\b(?:when|whenever|if|once|after|as\s+soon\s+as)\s+(?:the\s+|this\s+|that\s+|a\s+)?(?:dev|developer|creator|deployer|whale|kol|wallet|insider|he|she|they|someone|somebody|guy)\s+(?:\w+\s+){0,2}${SELLS}\b`, "i");
const BUYS = /\b(?:buy|ape|get|grab|enter|scoop|snipe|purchase)\b/i;

/**
 * Whether a message asks to buy a coin when a wallet sells it: "buy <coin> when <wallet> sells", "when <wallet> dumps
 * <coin>, buy $5", "ape <coin> after <wallet> exits". Never a copy of its buys, never a sell of ours. Pure.
 */
export function isSellWatch(text: string): boolean {
  if (!BUYS.test(text)) return false;
  // "sell when <wallet> sells" is a copy's exit, not this.
  if (/^\s*(?:sell|dump|exit)\b/i.test(text)) return false;
  return WALLET_SELLS.test(text) || (SOMEONE_SELLS.test(text) && !/\b(?:copy|follow|mirror)\b/i.test(text) && !new RegExp(String.raw`\b${WALLET_ADDR}\b.*\b(?:buys?|bought|apes?)\b`, "i").test(text.replace(/^\s*(?:buy|ape|get|grab)\b/i, "")));
}

/**
 * "buy <coin> when <wallet> sells": a watch on Crux's server that buys the coin once when the wallet sells it, with
 * the exits named ("tp 2x", "sl 30%"). `pageCoin`: the coin the chat is about, for "buy it when <wallet> sells". Pure.
 */
export function readSellWatch(text: string, pageCoin?: string): Reply {
  const w = text.match(WALLET_SELLS);
  if (!w) return { kind: "ask", text: "Which wallet should I watch? Paste its address, like “buy <coin> when <wallet> sells”." };
  const wallet = w[1];
  const others = [...text.matchAll(new RegExp(String.raw`\b(${WALLET_ADDR})\b`, "g"))].map((m) => m[1]).filter((a) => a !== wallet);
  const coin = others[0] ?? (pageCoin && ADDRESS.test(pageCoin) && pageCoin !== wallet ? pageCoin : undefined);
  if (!coin) {
    // A ticker can't be watched in a wallet: its address is.
    return { kind: "ask", text: "Which coin should I buy when that wallet sells it? Paste the coin's address.", template: `${text.replace(/\s+$/, "")}, coin {}` };
  }
  const evmWallet = wallet.startsWith("0x");
  if (evmWallet !== coin.startsWith("0x")) return { kind: "error", text: evmWallet ? "That wallet trades on Base, BNB Chain and Robinhood Chain, but the coin is a Solana coin. Paste a wallet and a coin from the same chain." : "That's a Solana wallet, but the coin is on another chain. Paste a wallet and a coin from the same chain." };
  const lower = plainSymbols(text.replaceAll(wallet, " ").replaceAll(coin, " ")).toLowerCase();
  const chains = copyChains(wallet, lower);
  const dur = lower.match(new RegExp(`\\b(?:for|next|over|within)\\s+(?:the\\s+next\\s+)?(\\d+(?:\\.\\d+)?)\\s*${TIME_UNIT}\\b`));
  const minutes = dur ? minutesOf(dur[1], dur[2]) : SCAN_LIMITS.maxMinutes;
  const rest0 = dur ? lower.replace(dur[0], " ") : lower;
  const tps = copyTakeProfitSteps(rest0);
  if (typeof tps === "string") return { kind: "error", text: tps };
  const tp = tps.steps.length ? tps : undefined;
  const stopLossPct = copyStopLoss(tps.rest);
  // A take profit named but not read is said, never dropped ("when it takes profit" is the wallet selling, not ours).
  if (!tp && /\b(?:tp|take[- ]?profit)\b/.test(rest0.replace(/\btakes\s+profits?\b/g, " "))) return { kind: "error", text: "I couldn't read the take profit. Write it like “tp 30%” or “sell at 2x”." };
  if (stopLossPct === undefined && /\b(?:sl|stop[- ]?loss)\b/.test(tps.rest)) return { kind: "error", text: "I couldn't read the stop loss. Write it like “sl 20%”." };
  const usd = tps.rest.match(/\$\s?(\d+(?:\.\d+)?)|(\d+(?:\.\d+)?)\s?(?:usd[ct]?|dollars?|bucks)\b/);
  if (!usd) {
    return {
      kind: "ask",
      text: `How much of ${shortAddr(coin)} should I buy when ${shortAddr(wallet)} sells it?`,
      options: BUY_SIZES.map((d) => ({ label: `$${d}`, command: `buy $${d} of ${coin} when ${wallet} sells${tp || stopLossPct ? `, ${text.slice(text.search(/\b(?:tp|take|sl|stop|sell\s+(?:at|half|all|it))\b/i)).trim()}` : ""}` })),
      template: `buy $` + `{} of ${coin} when ${wallet} sells`,
    };
  }
  const rule: CopyRule = {
    wallet,
    chains,
    usd: num(usd[1] ?? usd[2]),
    minutes,
    maxCopies: 1,
    atOnce: 1,
    followSells: false,
    ...(tp ? (tp.steps.length === 1 && tp.steps[0].pct === 100 ? { takeProfit: tp.steps[0].multiple } : { takeProfitSteps: tp.steps }) : {}),
    ...(stopLossPct !== undefined ? { stopLossPct } : {}),
    onSell: { coin },
  };
  const problem = copyRuleProblem(rule);
  return problem ? { kind: "error", text: problem } : { kind: "copy", rule };
}
