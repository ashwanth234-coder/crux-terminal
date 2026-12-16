import assert from "node:assert/strict";
import test from "node:test";
import { readMessage, type ScanRule } from "./commandChat.ts";

/** How a trader's sentence reads (an amount question answered with $5). */
const read = (say: string): ScanRule => {
  let r = readMessage(say);
  if (r.kind === "ask" && r.template && r.template.includes("{}")) r = readMessage(r.template.replace("{}", "5"));
  assert.equal(r.kind, "scan", `${say} -> ${r.kind}: ${"text" in r ? r.text : ""}`);
  return (r as { rule: ScanRule }).rule;
};

// The ways traders say it (founder 2026-12-01: "think like how traders think, use those combinations"). Each line: what
// they type, then what the scan must have read.
const CASES: [say: string, want: Partial<ScanRule>][] = [
  ["buy a coin which has 50k volume and is about to graduate and sell it with 20% profit", { chains: ["solana"], minVolume: 50_000, nearGradPct: 80, takeProfit: 1.2 }],
  ["find me something about to bond with 50k vol, $5, tp 20%", { nearGradPct: 80, takeProfit: 1.2, usd: 5 }],
  ["ape $10 into a coin about to migrate", { nearGradPct: 80, usd: 10 }],
  ["snipe a pump coin that's 90% bonded", { nearGradPct: 90, watch: true }],
  ["buy $5 of a koth coin", { nearGradPct: 50 }],
  ["buy a coin nearing graduation, sl 20% tp 50%", { nearGradPct: 80, stopLossPct: 20, takeProfit: 1.5 }],
  ["get me a pre-grad play with 100k volume, $5", { nearGradPct: 80, minVolume: 100_000 }],
  ["buy a fresh launch under 10 mins with 20k volume $5", { maxAgeHours: 10 / 60, minVolume: 20_000 }],
  ["buy a coin launched in the last hour, 2x or stop at -25%", { maxAgeHours: 1, takeProfit: 2, stopLossPct: 25 }],
  ["find a coin with 50k volume, buy the dip 30%, sell 25% up", { dipPct: 30, takeProfit: 1.25 }],
  ["buy a 15 min old coin when it dips 30% from ath, $5, tp 25%", { maxAgeHours: 0.25, dipPct: 30, takeProfit: 1.25 }],
  ["catch a coin on a 40% pullback from its high, $5", { dipPct: 40 }],
  ["buy the dip on new coins, 35% off the top, $5, sell +20%", { dipPct: 35, takeProfit: 1.2 }],
  ["buy a coin that retraced 50% with 50k volume $5", { dipPct: 50 }],
  ["wait for a 30% drop then buy $5 of a new coin with 50k volume", { dipPct: 30 }],
  ["buy $5 of a coin under 100k mcap with 50k volume", { maxMcap: 100_000, minVolume: 50_000 }],
  ["buy a low cap gem under 50k mc, $5", { maxMcap: 50_000 }],
  ["find a coin between 100k and 500k market cap with 200k volume, $10", { minMcap: 100_000, maxMcap: 500_000, minVolume: 200_000, usd: 10 }],
  ["buy $5 of a coin with 500 holders and 50k volume", { minHolders: 500 }],
  ["buy $5 of a coin where dev holds under 5%", { maxDevPct: 5 }],
  ["degen mode, buy anything launched in 5 min with 10k vol, $2", { relaxed: true, usd: 2, minVolume: 10_000 }],
  ["risky play: new coin, 30k vol, $3, no stop loss", { relaxed: true, stopLossPct: undefined }],
  ["buy a base coin launched today with 50k volume $5", { chains: ["base"] }],
  ["bnb new launch 50k vol $5 tp 30%", { chains: ["bnb"], takeProfit: 1.3 }],
  ["scan all chains for 2 hours, buy $5 of any coin with 100k volume", { chains: ["solana", "base", "bnb", "robinhood", "elysium"], minutes: 120 }],
  ["keep looking overnight and buy $5 of a new coin with 50k vol, sell at 3x", { minutes: 480, watch: true, takeProfit: 3 }],
  ["buy something that's pumping right now $5", { minUpPct: 20, upWindow: "5m" }],
  ["buy a coin that's up 100% in the last hour with 50k vol $5", { minUpPct: 100, upWindow: "1h", takeProfit: undefined }],
];

for (const [say, want] of CASES) {
  test(`trader: ${say}`, () => {
    const r = read(say);
    for (const [k, v] of Object.entries(want)) assert.deepEqual(r[k as keyof ScanRule], v, `${k} for "${say}"`);
  });
}

test("what Crux can't check is said on the card, never dropped quietly", () => {
  assert.deepEqual(read("find a coin kols are buying, $5").unsupported, ["which wallets are buying (KOLs, smart money)"]);
  assert.deepEqual(read("buy a coin with high buy pressure $5").unsupported, ["buy pressure"]);
  assert.deepEqual(read("buy $5 of a coin with no dev sells").unsupported, ["whether the creator has sold"]);
});

test("a graduation scan never narrows every later scan to Solana (live bug 2026-12-01)", () => {
  read("buy a coin about to graduate, $5");
  assert.deepEqual(read("buy a new coin with 50k volume, $5").chains, ["solana", "base", "bnb", "robinhood", "elysium"]);
});

test("Elysium scans: named alone, in a list, or under every chain; holders and dev asks kept off Solana (2026-12-16)", () => {
  assert.deepEqual(read("scan elysium for 1 hour, buy $5 of a coin with 50k volume").chains, ["elysium"]);
  assert.deepEqual(read("scan ely and base, buy $5 of a new coin with 50k volume").chains, ["base", "elysium"]);
  assert.ok(read("scan all chains, buy $5 of any coin with 100k volume").chains.includes("elysium"));
  const r = read("scan elysium, buy $5 of a coin with 50k volume, 500+ holders, dev holds under 5%");
  assert.equal(r.minHolders, 500);
  assert.equal(r.maxDevPct, 5);
});

test("days are read, never dropped: past the 24-hour limit it's said plainly (live 2026-12-16)", () => {
  const r = readMessage("just show me elysium coins launched in the last 30 days with 1k volume");
  assert.equal(r.kind, "error");
  assert.match((r as { text: string }).text, /24 hours at most/);
  assert.equal(read("scan solana, buy $5 of a coin launched in the last 1 day with 50k volume").maxAgeHours, 24);
});
