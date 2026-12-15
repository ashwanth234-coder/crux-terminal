/**
 * Trader slang → the plain commands Ask Crux already reads (docs/superpowers/specs/2026-11-24-ask-crux-coach-design.md,
 * "Trader slang"). Hand-written rewrites, one test each, no AI. A rewrite only fires when the slang word is followed by
 * what it acts on (an amount, "half", a coin), so a coin really called SEND or MOON is never mistaken for slang.
 * Whatever it becomes still lands on the confirm card, in plain words: slang never skips confirm.
 */
import type { CommandChain } from "./commandIntent.ts";

export const DCA_NOT_YET = "Crux can't spread a buy over time yet. Try one buy, like “buy $20 of BONK”.";

export type Deslanged = {
  text: string;
  /** "take initials on X": sell enough of X to get back what was put in (needs the trader's entry, so the page works it out). */
  initials?: { coin: string; chain?: CommandChain };
  /** Slang for something Crux can't do yet: say so plainly. */
  notYet?: string;
};

const CHAINS: Record<string, CommandChain> = { base: "base", solana: "solana", sol: "solana", bnb: "bnb", bsc: "bnb", robinhood: "robinhood", rh: "robinhood", elysium: "elysium", ely: "elysium" };
const AMOUNT = String.raw`\$?\s?(\d[\d,]*(?:\.\d+)?)\s*(?:usd[ct]?|dollars?|bucks)?`;
/** Whole-message rewrites, tried in order; the first that matches wins. */
const WHOLE: [RegExp, (m: RegExpMatchArray) => string][] = [
  [new RegExp(String.raw`^(?:ape|aping|aped|send(?:\s+it)?|sending|degen)[,\s]+(?:in\s+)?${AMOUNT}\s+(?:(?:into|in|on|of)\s+)?(.+)$`, "i"), (m) => `buy $${m[1]} of ${m[2]}`],
  [/^(?:dump|trim|sell|cut|exit|jeet|nuke)\s+half\s*(?:of\s+)?(?:my\s+)?(.*)$/i, (m) => `sell half ${m[1] ? `of ${m[1]}` : ""}`.trim()],
  // A moon bag: sell 85%, keep 15% riding ("moon bag", "leave a moon bag on bonk").
  [/^(?:leave|keep)?\s*(?:me\s+)?(?:a\s+)?moon\s?bag(?:\s+(?:on|of|in)\s+(?:my\s+)?(.+))?$/i, (m) => `sell 85%${m[1] ? ` of ${m[1]}` : ""}`],
  // "trim 25%", "trim 30% of bonk": that share; a bare "trim bonk": a quarter.
  [/^trim\s+(\d+(?:\.\d+)?\s?%|a\s+quarter|a\s+third)\s*(?:of\s+)?(?:my\s+)?(.*)$/i, (m) => `sell ${m[1]}${m[2] ? ` of ${m[2]}` : ""}`],
  // ("cut my losses at 30%" is a stop loss, read later: never "sell all".) A share named stays that share.
  [/^(?:dump|cut|exit|paper\s?hand|jeet|nuke)\s+(\d+(?:\.\d+)?\s?%)\s*(?:of\s+)?(?:my\s+)?(.*)$/i, (m) => `sell ${m[1]}${m[2] ? ` of ${m[2]}` : ""}`],
  [/^(?:dump|cut|exit|paper\s?hand|jeet|nuke)\s+(?!(?:my\s+|the\s+)?loss(?:es)?\b)(?:all\s+)?(?:of\s+)?(?:my\s+)?(.+)$/i, (m) => `sell all ${m[1]}`],
  [/^trim\s+(?:it\s+)?all\s+(?:of\s+)?(?:my\s+)?(.+)$/i, (m) => `sell all ${m[1]}`],
  [/^trim\s+(?:my\s+)?(.+)$/i, (m) => `sell 25% of ${m[1]}`],
  [/^is\s+(\S+)\s+(?:rugging|a\s+rug|rugged|dead)\??$/i, (m) => m[1]],
  [/^(?:is\s+)?the\s+dev\s+(?:dumping|selling)\s+(?:on\s+)?(\S+)\??$/i, (m) => m[1]],
  // "top holders of X", "holders of X": its check (the top holders' share is on it).
  [/^(?:who\s+are\s+)?(?:the\s+)?(?:top\s+)?holders\s+(?:of|on|in)\s+(\S+?)\??$/i, (m) => m[1]],
];

/**
 * Trader shorthand and typos, word by word (founder 2026-12-02: "cover how trench traders really type"). Whole
 * lower/mixed-case words only: a $TICKER, an address or an ALL-CAPS word (a ticker typed as one) is never touched, so
 * $APE, $JEET, $MOON and $CUT stay coins.
 */
const SHORT: Record<string, string> = {
  prof: "profit", proft: "profit", profitt: "profit", porfit: "profit", proffit: "profit", pft: "profit",
  volum: "volume", volumn: "volume", voume: "volume", volme: "volume",
  frm: "from", fr0m: "from",
  dipd: "dipped", diped: "dipped", droped: "dropped", dropd: "dropped",
  mns: "mins", mnts: "mins", minuts: "minutes", minits: "minutes",
  mcp: "mcap", marketcap: "mcap",
  initails: "initials", inital: "initial", intials: "initials", initals: "initials",
  trailling: "trailing", trialing: "trailing",
  launced: "launched", lanched: "launched", lauched: "launched",
};

export function normalizeShorthand(raw: string): string {
  let s = raw.replace(/(^|[\s,(])([A-Za-z][A-Za-z0-9]*)(?=$|[\s,?!.)])/g, (m, pre: string, w: string) => {
    const fix = SHORT[w.toLowerCase()];
    return fix && w !== w.toUpperCase() ? pre + fix : m;
  });
  s = s
    // "all time high" / "all-time-high" → "ath"; "btfd" → "buy the dip".
    .replace(/\ball[- ]time[- ]highs?\b/gi, "ath")
    .replace(/(^|\s)btfd\b/gi, "$1buy the dip")
    // "<1h" / "<30m" (a coin's age) → "under 1h old"; "<500k" / ">100k" → "under 500k" / "over 100k".
    .replace(/(^|\s)<\s*(\d+(?:\.\d+)?)\s*(m|mins?|minutes?|h|hrs?|hours?)\b(?!\s*(?:old|mc|mcap|cap|market|vol|volume))/gi, "$1under $2$3 old")
    .replace(/(^|\s)<=?\s*(?=\$?\d)/g, "$1under ")
    .replace(/(^|\s)>=?\s*(?=\$?\d)/g, "$1over ")
    // "5$" → "$5" (anywhere: "ape 5$ into …", "buy 5$ bonk").
    .replace(/(^|\s)(\d[\d,]*(?:\.\d+)?)\$(?=\s|$|[,.!?])/g, "$1$$$2");
  return s;
}

export function deslang(raw: string): Deslanged {
  const s = raw.trim();
  if (/^dca\b/i.test(s)) return { text: s, notYet: DCA_NOT_YET };
  // "full port" / "fullport bonk": Crux buys a set amount, never "everything" by default.
  if (/^(?:full\s?port|all\s+in)\b/i.test(s)) return { text: s, notYet: "Say a dollar amount and I'll buy that, like “buy $20 of BONK”. Crux never spends your whole balance on one word." };
  // "move my stop to breakeven", "sl at be": a stop at the buy price isn't an order Crux has yet.
  if (/\bbreak[- ]?even\b|\b(?:sl|stop(?:\s+loss)?)\s+(?:to|at)\s+be\b/i.test(s)) return { text: s, notYet: "A stop at your buy price (breakeven) isn't ready yet. A stop loss a set % under it works: “stop loss 10% on BONK”." };
  // Bare "take initials" / "pull my initials out" (the coin is the one being talked about: the chat fills it in).
  if (/^(?:take|pull|get)\s+(?:out\s+)?(?:my\s+)?initials?(?:\s+out)?\??$/i.test(s)) return { text: s, initials: { coin: "" } };
  const init = s.match(/^(?:take|pull|get)\s+(?:out\s+)?(?:my\s+)?initials?\s+(?:on|from|out\s+of|of|in)\s+\$?([A-Za-z0-9]+)(?:\s+on\s+(base|solana|sol|bnb|bsc|robinhood|rh|elysium|ely))?\??$/i);
  if (init) return { text: s, initials: { coin: init[1], ...(init[2] ? { chain: CHAINS[init[2].toLowerCase()] } : {}) } };
  let text = s;
  for (const [re, to] of WHOLE) {
    const m = text.match(re);
    if (m) {
      text = to(m);
      break;
    }
  }
  // Inline shorthand anywhere in a command: "sl 20" / "sl -15%" → stop loss, "tp 2x" → take profit.
  text = text.replace(/\bsl\s*-?\s*(\d+(?:\.\d+)?)\s*%?(?=\s|$)/gi, "stop loss $1%").replace(/\btp\s*(?:at\s*)?(\d+(?:\.\d+)?)\s*x\b/gi, "take profit at $1x");
  return { text };
}
