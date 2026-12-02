import { test } from "node:test";
import assert from "node:assert/strict";
import { readMessage, type Reply, type ScanRule } from "./commandChat.ts";
import { droppedNumbers, type CommandStep } from "./commandIntent.ts";
import { normalizeShorthand } from "./traderSlang.ts";

/**
 * How trench traders really type (founder 2026-12-02): typos, shorthand, broken grammar and many conditions in one
 * message. Each must read without the AI, and no condition may be dropped: what Crux can't do yet is said plainly.
 */
const CA = "0x1234567890abcdef1234567890abcdef1234abcd";
const WALLET = "9xQeWvG816bUx9EPjHmaT23yvVM2ZWbrrpZb9PusVFin";

const steps = (r: Reply) => (r.kind === "plan" ? r.steps : null);
const has = (want: Partial<CommandStep>[]) => (r: Reply) => {
  const s = steps(r);
  return !!s && s.length === want.length && want.every((w, i) => Object.entries(w).every(([k, v]) => (s[i] as Record<string, unknown>)[k] === v));
};
const scan = (want: Partial<ScanRule>) => (r: Reply) => r.kind === "scan" && Object.entries(want).every(([k, v]) => JSON.stringify((r.rule as Record<string, unknown>)[k]) === JSON.stringify(v));
const is = (kind: Reply["kind"], extra: (r: Reply) => boolean = () => true) => (r: Reply) => r.kind === kind && extra(r);
const says = (re: RegExp) => (r: Reply) => (r.kind === "error" || r.kind === "ask") && re.test(r.text);

const CASES: { say: string; last?: string; want: (r: Reply) => boolean }[] = [
  // Instant buy / sell and slang
  { say: `ape 5$ into ${CA}`, want: has([{ kind: "buy", coin: CA, usd: 5 }]) },
  { say: "send 10 bucks bonk", want: has([{ kind: "buy", coin: "BONK", usd: 10 }]) },
  { say: "buy 2$ this coin", last: "WIF", want: has([{ kind: "buy", coin: "WIF", usd: 2 }]) },
  { say: "jeet it", last: "WIF", want: has([{ kind: "sell", coin: "WIF", pct: 100 }]) },
  { say: "cut this bag", last: "WIF", want: has([{ kind: "sell", coin: "WIF", pct: 100 }]) },
  { say: "paper hand 100%", last: "WIF", want: has([{ kind: "sell", coin: "WIF", pct: 100 }]) },
  { say: "trim 25%", last: "WIF", want: has([{ kind: "sell", coin: "WIF", pct: 25 }]) },
  { say: "sell half", last: "WIF", want: has([{ kind: "sell", coin: "WIF", pct: 50 }]) },
  { say: "moon bag", last: "WIF", want: has([{ kind: "sell", coin: "WIF", pct: 85 }]) },
  { say: "take initials", last: "WIF", want: is("initials", (r) => r.kind === "initials" && r.coin === "WIF") },
  { say: "pull my initial out", last: "WIF", want: is("initials", (r) => r.kind === "initials" && r.coin === "WIF") },
  { say: "trim 25%", want: says(/Which coin/) },
  { say: "nuke 50% of bonk", want: has([{ kind: "sell", coin: "BONK", pct: 50 }]) },
  // Dip buys and the all-time high
  { say: `buy ${CA} when it dips 40% from its all time high`, want: says(/How much .* should I buy when it drops 40% from its all-time high/) },
  { say: `buy 5$ of ${CA} if it dips 40% frm ath`, want: has([{ kind: "dip", coin: CA, usd: 5, dropPct: 40, fromHigh: true }]) },
  { say: "btfd 30% on bonk with $10", want: has([{ kind: "dip", coin: "BONK", usd: 10, dropPct: 30 }]) },
  { say: `buy $5 of ${CA} at 100k mcap`, want: has([{ kind: "dip", coin: CA, usd: 5, atMcap: 100_000 }]) },
  { say: "buy $10 of bonk when its mcap hits 1.5m and sell half at 2x", want: has([{ kind: "dip", coin: "BONK", usd: 10, atMcap: 1_500_000 }, { kind: "takeProfit", multiple: 2, pct: 50 }]) },
  { say: `buy ${CA} at $100k mcap`, want: says(/How much .* should I buy when its market cap reaches \$100k/) },
  { say: "sell bonk at 1m mcap", want: says(/Selling at a set market cap isn't ready yet/) },
  { say: "if bonk drops 20% buy 5$", want: has([{ kind: "dip", coin: "BONK", usd: 5, dropPct: 20 }]) },
  // Live scans with exits
  { say: "buy $5 of a coin which was launched in 24 hours and dipped 70% from its ath and sell it when it reaches 40% profit", want: scan({ usd: 5, maxAgeHours: 24, dipPct: 70, takeProfit: 1.4 }) },
  { say: "buy coin launched in 15 mins today 50k vol sell 30% prof", want: says(/How much should I buy/) },
  { say: "buy $5 coin launched in 15 mins today 50k vol sell 30% prof", want: scan({ usd: 5, maxAgeHours: 0.25, minVolume: 50_000, takeProfit: 1.3 }) },
  { say: "find base coin under 15m with 50k volum buy 5$ tp 2x sl 30%", want: scan({ chains: ["base"], usd: 5, maxAgeHours: 0.25, minVolume: 50_000, takeProfit: 2, stopLossPct: 30 }) },
  { say: "scan solana <1h >100k vol <500k mcap buy 5$ sell at 50% profit", want: scan({ chains: ["solana"], usd: 5, maxAgeHours: 1, minVolume: 100_000, maxMcap: 500_000, takeProfit: 1.5 }) },
  { say: "buy rh coin launched today 30k vol tp 40% sl 25%", want: says(/How much should I buy/) },
  { say: "buy $5 rh coin launched today 30k vol tp 40% sl 25%", want: scan({ chains: ["robinhood"], usd: 5, minVolume: 30_000, takeProfit: 1.4, stopLossPct: 25 }) },
  { say: "scan all chains <30m 50k vol just show me dont buy", want: scan({ showOnly: true, maxAgeHours: 0.5, minVolume: 50_000 }) },
  { say: "scan all chains under 30 min 50k vol just show me", want: scan({ showOnly: true, maxAgeHours: 0.5 }) },
  // Several exits, trailing, time
  { say: "buy 10$ bonk sell half at 2x and rest at 5x", want: has([{ kind: "buy", usd: 10 }, { kind: "takeProfit", multiple: 2, pct: 50 }, { kind: "takeProfit", multiple: 5, pct: 100 }]) },
  { say: `buy 5$ ${CA} take initials at 2x sl 30%`, want: has([{ kind: "buy", usd: 5 }, { kind: "takeProfit", multiple: 2, pct: 50 }, { kind: "stopLoss", dropPct: 30 }]) },
  { say: "set 15% trailing stop on bonk", want: has([{ kind: "trailing", coin: "BONK", trailPct: 15 }]) },
  { say: `buy 5$ ${CA} and sell in 5 mins`, want: has([{ kind: "buy", usd: 5 }, { kind: "wait", seconds: 300 }, { kind: "sell", pct: 100 }]) },
  { say: `wait 3 mins then buy 5$ of ${CA}`, want: has([{ kind: "wait", seconds: 180 }, { kind: "buy", usd: 5 }]) },
  { say: "sell it when it reaches 30% profit", last: "WIF", want: has([{ kind: "takeProfit", coin: "WIF", multiple: 1.3 }]) },
  // Safety, portfolio, wallets
  { say: `is ${CA} safe or rug?`, want: is("lookup") },
  { say: `did dev sell ${CA}?`, want: is("creator", (r) => r.kind === "creator" && r.coin === CA) },
  { say: "did the bonk dev sell", want: is("creator", (r) => r.kind === "creator" && r.coin.toUpperCase() === "BONK") },
  { say: `top holders of ${CA}`, want: is("lookup") },
  { say: "alert me if creator sells", last: "WIF", want: is("creatorAlert", (r) => r.kind === "creatorAlert" && r.coin === "WIF") },
  { say: "alert me if creator sells", want: says(/Which coin's creator should I watch/) },
  { say: "ping me when the dev of bonk dumps", want: is("creatorAlert", (r) => r.kind === "creatorAlert" && r.coin === "BONK") },
  { say: "notify me if bonk's creator sells", want: is("creatorAlert", (r) => r.kind === "creatorAlert" && r.coin === "BONK") },
  { say: `alert me if the dev sells ${CA}`, want: is("creatorAlert", (r) => r.kind === "creatorAlert" && r.coin === CA) },
  { say: "tell me if the creator sells $WIF", want: is("creatorAlert", (r) => r.kind === "creatorAlert" && r.coin === "WIF") },
  { say: `copy ${WALLET} $5 per trade`, want: is("copy", (r) => r.kind === "copy" && r.rule.usd === 5) },
  { say: "what am i holding", want: is("portfolio") },
  { say: "show my bags", want: is("portfolio") },
  { say: "cancel all my orders", want: is("orders", (r) => r.kind === "orders" && r.cancel) },
  { say: "sell all coins in profit", want: is("portfolio", (r) => r.kind === "portfolio" && r.sell === "profit") },
  { say: "sell my winners", want: is("portfolio", (r) => r.kind === "portfolio" && r.sell === "profit") },
  { say: "sell everything", want: is("portfolio", (r) => r.kind === "portfolio" && r.sell === "all") },
  { say: "sell all my coins", want: is("portfolio", (r) => r.kind === "portfolio" && r.sell === "all") },
  { say: "sell all bonk", want: has([{ kind: "sell", coin: "BONK", pct: 100 }]) },
  { say: `sell all ${CA} on base, sell all WIF on solana`, want: has([{ kind: "sell", coin: CA, chain: "base" }, { kind: "sell", coin: "WIF", chain: "solana" }]) },
  // Not yet, said plainly
  { say: "fullport bonk", want: says(/Say a dollar amount/) },
  { say: "move my stop to breakeven on bonk", want: says(/breakeven/) },
  // Tickers that look like slang stay coins
  { say: "is $APE rugging?", want: is("lookup", (r) => r.kind === "lookup" && r.coin === "APE") },
  { say: "exit $CUT", want: has([{ kind: "sell", coin: "CUT", pct: 100 }]) },
  { say: "buy $5 of $JEET", want: has([{ kind: "buy", coin: "JEET", usd: 5 }]) },
  { say: "trim $MOON", want: has([{ kind: "sell", coin: "MOON", pct: 25 }]) },
];

test("trench traders' messy wordings read right, with nothing dropped", () => {
  const misses = CASES.filter((c) => !c.want(readMessage(c.say, undefined, c.last))).map((c) => `"${c.say}" → ${JSON.stringify(readMessage(c.say, undefined, c.last)).slice(0, 220)}`);
  assert.deepEqual(misses, []);
});

test("a condition the plan can't hold stops the plan instead of vanishing", () => {
  // "at 100k mcap" is an order on that coin, never a scan for some other coin.
  assert.equal(readMessage(`buy $5 of ${CA} at 100k mcap`).kind, "plan");
  // A % or multiple no step carries is named back, so the plan stops instead of running without it.
  assert.deepEqual(droppedNumbers("buy $5 of bonk sell at 30% profit", [{ kind: "buy", coin: "BONK", usd: 5 }]), ["30%"]);
  assert.deepEqual(droppedNumbers("buy $5 of bonk sell at 30% profit", [{ kind: "buy", coin: "BONK", usd: 5 }, { kind: "takeProfit", coin: "BONK", multiple: 1.3, pct: 100 }]), []);
  // An address ending in "9x" isn't a 9x target.
  assert.deepEqual(droppedNumbers("buy $5 of 9xQeWvG816bUx9EPjHmaT23yvVM2ZWbrrpZb9PusV9x", [{ kind: "buy", coin: "X", usd: 5 }]), []);
});

test("the shorthand pass never touches $TICKERS, addresses or ALL-CAPS tickers", () => {
  assert.equal(normalizeShorthand("sell 30% prof on $PROF"), "sell 30% profit on $PROF");
  assert.equal(normalizeShorthand("buy VOLUM at 2x"), "buy VOLUM at 2x");
  assert.equal(normalizeShorthand(`dips 40% frm all time high ${CA}`), `dips 40% from ath ${CA}`);
  assert.equal(normalizeShorthand("scan <1h >100k vol <500k mcap"), "scan under 1h old over 100k vol under 500k mcap");
  assert.equal(normalizeShorthand("btfd 30% on bonk with 10$"), "buy the dip 30% on bonk with $10");
});
