import type { CommandChain } from "./commandIntent.ts";

/**
 * Crux Desk price alerts in plain words: "tell me when DC hits $50k", "alert me if BONK drops 20%", "notify me when
 * WIF goes below $1", "ping me when PEPE does a 2x". Crux watches them on the server (crux-solver deskalerts.ts) and
 * tells the trader by push, even with the page closed. Crux never trades on an alert.
 */
export type AlertAsk = {
  /** The coin word or address ("it" is resolved by the caller). Empty: ask which coin. */
  coin: string;
  chain?: CommandChain;
  /** mcap / price: a level in dollars; move: a % from the price now. */
  watch: "mcap" | "price" | "move";
  op: "above" | "below";
  value: number;
};

const CHAINS: Record<string, CommandChain> = { base: "base", solana: "solana", sol: "solana", bnb: "bnb", bsc: "bnb" };
const ASKS = /\b(alert|notify|ping|remind|tell)\s+me\b|\blet\s+me\s+know\b|\b(set|add|create|make)\s+(an?\s+)?(price\s+)?alert\b|^alert\b|\bwatch\b.*\b(for|until)\b/i;
const SKIP = new Set(
  "it its the a an price mcap market cap mc marketcap value when if once on for of me my to hits hit reaches reach gets get goes go is at above below under over drops drop dumps dump falls fall pumps pump rises rise up down by does do a 2x 3x 5x 10x x usd dollars crosses cross touches touch".split(" "),
);
const SUFFIX: Record<string, number> = { k: 1e3, m: 1e6, mil: 1e6, million: 1e6, b: 1e9, bn: 1e9, billion: 1e9 };

/** Whether a message asks for "my alerts" (the list). */
export const asksAlertList = (t: string) => /^(my |show( me)? (my )?|list (my )?|see (my )?)?(price )?alerts\??$/i.test(t.trim());

/** Reads an alert request, or null when the message isn't one. */
export function readAlert(raw: string): AlertAsk | { ask: string } | null {
  const t = raw.trim();
  if (!ASKS.test(t)) return null;
  const lower = t.toLowerCase();
  const chainWord = lower.match(/\bon\s+(base|solana|sol|bnb|bsc)\b/);
  const chain = chainWord ? CHAINS[chainWord[1]] : undefined;

  let kind: AlertAsk["watch"];
  let op: AlertAsk["op"];
  let value: number;
  const move = lower.match(/\b(drops?|dumps?|falls?|goes down|down|crash(?:es)?|pumps?|rises?|goes up|up|jumps?|moons?)\s+(?:by\s+)?(\d+(?:\.\d+)?)\s*%/);
  const times = lower.match(/\b(?:does\s+an?\s+|hits\s+an?\s+|goes\s+)?(\d+(?:\.\d+)?)\s*x\b/);
  const level = lower.match(/\$?\s?(\d+(?:[.,]\d+)?)\s*(k|m|mil|million|bn|b|billion)?\b(?!\s*%|x)/);
  if (move) {
    kind = "move";
    op = /^(drop|dump|fall|goes down|down|crash)/.test(move[1]) ? "below" : "above";
    value = Number(move[2]);
  } else if (times && Number(times[1]) > 1) {
    kind = "move";
    op = "above";
    value = Math.round((Number(times[1]) - 1) * 100);
  } else if (level && /\b(when|if|once|whenever|hits?|reach(?:es)?|gets? to|goes|above|below|under|over|cross(?:es)?|touch(?:es)?|at|alert)\b/.test(lower)) {
    value = Number(level[1].replace(",", "")) * (level[2] ? SUFFIX[level[2]] : 1);
    const saysMcap = /\b(mcap|market\s?cap|mc|marketcap|fdv)\b/.test(lower);
    const saysPrice = /\bprice\b|\bper coin\b|\beach\b/.test(lower);
    kind = saysMcap || (!saysPrice && (level[2] !== undefined || value >= 1_000)) ? "mcap" : "price";
    op = /\b(below|under|less than|drops? to|falls? to|goes down to|dips? to|lower than)\b/.test(lower) ? "below" : "above";
  } else {
    // "tell me about BONK", "tell me who made it": a question, not an alert. Only a plain "alert me…" asks what to watch.
    if (!/\b(alert|notify|ping|remind)\b/.test(lower)) return null;
    return { ask: "What should I watch for? For example “when it hits $50k market cap” or “if it drops 20%”." };
  }
  if (!(value > 0) || !Number.isFinite(value)) return { ask: "That number doesn't work for an alert. Try “when it hits $50k” or “if it drops 20%”." };
  if (kind === "move" && op === "below" && value >= 100) return { ask: "A coin can drop at most 99%. Pick a smaller drop." };

  return { coin: coinWord(t), ...(chain ? { chain } : {}), watch: kind, op, value };
}

/** The coin in the message: an address, a $TICKER, else the first plain word after "when/if/on/for/of" that isn't filler. */
function coinWord(t: string): string {
  const addr = t.match(/\b(0x[0-9a-fA-F]{40}|[1-9A-HJ-NP-Za-km-z]{32,44})\b/);
  if (addr) return addr[1];
  const ticker = t.match(/\$([A-Za-z][A-Za-z0-9]{1,14})\b/);
  if (ticker) return ticker[1];
  // A named coin wins over "it" ("tell me when it hits 50k, coin BONK": the desk's answer to "which coin?").
  const words = t.split(/[\s,.!?]+/);
  let pronoun = false;
  for (let i = 0; i < words.length; i++) {
    if (!/^(when|if|once|on|for|of|about|whenever|coin)$/i.test(words[i])) continue;
    for (const w of words.slice(i + 1)) {
      const clean = w.replace(/'s$/i, "");
      if (/^(it|this|that)$/i.test(clean)) {
        pronoun = true;
        break;
      }
      if (/^[A-Za-z][A-Za-z0-9]{1,14}$/.test(clean) && !SKIP.has(clean.toLowerCase()) && !CHAINS[clean.toLowerCase()]) return clean;
      if (/^\d/.test(clean) || /^\$/.test(clean)) break;
    }
  }
  return pronoun ? "it" : "";
}

const usd = (v: number) =>
  v >= 1e9 ? `$${+(v / 1e9).toFixed(2)}B` : v >= 1e6 ? `$${+(v / 1e6).toFixed(2)}M` : v >= 1e3 ? `$${+(v / 1e3).toFixed(1)}k` : v >= 1 ? `$${+v.toFixed(2)}` : `$${v.toPrecision(3)}`;

/** The alert in words: "$DC's market cap reaches $50k", "$BONK drops 20%". */
export function alertWords(a: Pick<AlertAsk, "watch" | "op" | "value">, symbol: string): string {
  const s = `$${symbol}`;
  if (a.watch === "move") return a.op === "below" ? `${s} drops ${a.value}%` : a.value % 100 === 0 && a.value >= 100 ? `${s} does a ${a.value / 100 + 1}x` : `${s} rises ${a.value}%`;
  return `${s}${a.watch === "mcap" ? "'s market cap" : "'s price"} ${a.op === "above" ? "reaches" : "falls to"} ${usd(a.value)}`;
}
