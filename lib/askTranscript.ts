import { describeCopy, describeScan, type Reply } from "./commandChat.ts";
import { describeStep } from "./commandIntent.ts";

/**
 * Ask Crux's memory (founder 2026-11-29: "the trader won't recall what happened"): a plain-text record of the chat,
 * kept in this browser across closing it, changing pages and reloading, shown as "Earlier" at the top. Text only: a
 * card from before (a plan's Confirm) never comes back to life, so nothing can run twice.
 */
export type TranscriptLine = { from: "you" | "crux"; text: string; at: number };

export const TRANSCRIPT_KEY = "crux-ask-transcript";
/** Lines kept, at most (the oldest go first). */
export const TRANSCRIPT_MAX = 80;

/** What a reply showed, in one line. Pure. */
export function replyLine(r: Reply): string | null {
  switch (r.kind) {
    case "thinking":
      return null;
    case "ask":
    case "error":
      return r.text;
    case "ai":
      return r.text || (r.cards.length ? `Showed ${r.cards.length} card${r.cards.length === 1 ? "" : "s"}.` : null);
    case "plan":
      return `Plan to confirm: ${r.steps.map((s) => describeStep(s)).join("; ")}${r.slippagePct !== undefined ? ` (slippage up to ${r.slippagePct}%)` : ""}.`;
    case "scan":
      return describeScan(r.rule).join(" ");
    case "copy":
      return describeCopy(r.rule).join(" ");
    case "lookup":
      return `Checked ${r.coin}.`;
    case "creator":
      return `Looked up who made ${r.coin}.`;
    case "creatorCoins":
      return `Listed the coins by ${r.coin}'s creator.`;
    case "coins":
      return `${r.title}: ${r.coins.map((c) => c.symbol ?? c.address.slice(0, 6)).join(", ")}.`;
    case "portfolio":
      return "Showed your coins.";
    case "trending":
      return "Showed the trending coins.";
    case "orders":
      return r.cancel ? "Cancelled your open orders." : "Showed your open orders.";
    case "help":
      return "Showed what I can do.";
    case "initials":
      return `Took your initials out of ${r.coin}.`;
    case "alert":
      return `Offered an alert on ${r.coin}.`;
    case "alerts":
      return "Showed your alerts.";
    default:
      return null;
  }
}

/** The saved lines (empty when there are none or the browser won't say). */
export function readTranscript(): TranscriptLine[] {
  try {
    const v = JSON.parse(localStorage.getItem(TRANSCRIPT_KEY) ?? "[]") as unknown;
    return Array.isArray(v) ? (v.filter((x) => x && typeof x.text === "string" && (x.from === "you" || x.from === "crux")) as TranscriptLine[]).slice(-TRANSCRIPT_MAX) : [];
  } catch {
    return [];
  }
}

export function writeTranscript(lines: TranscriptLine[]) {
  try {
    if (lines.length === 0) localStorage.removeItem(TRANSCRIPT_KEY);
    else localStorage.setItem(TRANSCRIPT_KEY, JSON.stringify(lines.slice(-TRANSCRIPT_MAX)));
  } catch {
    // A private window or full storage: the chat just doesn't remember this time.
  }
}
