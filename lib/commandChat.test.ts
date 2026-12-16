import assert from "node:assert/strict";
import test from "node:test";
import { askForCoin, readMessage, readScan, scanRuleFor } from "./commandChat.ts";
import { evmCandidates, evmSafetyRefusal, evmScanRefusal, pickScanCoin, scanRefusal, type ScanCoin } from "./coinScan.ts";

test("a pasted address or a bare ticker looks the coin up", () => {
  assert.deepEqual(readMessage("DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263"), { kind: "lookup", coin: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263", chain: undefined });
  assert.deepEqual(readMessage("0x627C5aaC31a203565e52945e8c8bc66dFdC85afe"), { kind: "lookup", coin: "0x627C5aaC31a203565e52945e8c8bc66dFdC85afe", chain: undefined });
  assert.deepEqual(readMessage("$WIF"), { kind: "lookup", coin: "WIF", chain: undefined });
  assert.deepEqual(readMessage("check PEPE on bnb"), { kind: "lookup", coin: "PEPE", chain: "bnb" });
});

test("everyday words around a command are skipped, never read as a coin", () => {
  assert.deepEqual(readMessage("can you buy BT now for $1 and sell all in 30 seconds"), {
    kind: "plan",
    steps: [
      { kind: "buy", coin: "BT", usd: 1, chain: undefined },
      { kind: "wait", seconds: 30 },
      { kind: "sell", coin: "BT", pct: 100, chain: undefined },
    ],
  });
  assert.deepEqual(readMessage("please sell all my BONK"), { kind: "plan", steps: [{ kind: "sell", coin: "BONK", pct: 100, chain: undefined }] });
  assert.deepEqual(readMessage("I want to buy $5 of wif right now"), { kind: "plan", steps: [{ kind: "buy", coin: "WIF", usd: 5, chain: undefined }] });
  assert.deepEqual(readMessage("could you check BONK?"), { kind: "lookup", coin: "BONK", chain: undefined });
});

test("a coin Crux can't find: the pasted address takes its place", () => {
  const t = askForCoin("buy $1 of FOOCOIN and sell all in 30 seconds", "FOOCOIN");
  assert.equal(t, "buy $1 of {} and sell all in 30 seconds");
  const r = readMessage("DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263", t);
  assert.equal(r.kind, "plan");
  if (r.kind === "plan") assert.deepEqual(r.steps.map((s) => (s.kind === "wait" ? "wait" : `${s.kind}:${s.coin}`)), ["buy:DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263", "wait", "sell:DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263"]);
  assert.equal(askForCoin("sell all $foocoin", "FOOCOIN"), "sell all {}");
});

test("a buy without an amount asks how much, with buttons", () => {
  const r = readMessage("buy BONK");
  assert.equal(r.kind, "ask");
  if (r.kind !== "ask") return;
  assert.equal(r.text, "How much BONK should I buy?");
  assert.deepEqual(r.options?.map((o) => o.command), ["buy $5 of BONK", "buy $10 of BONK", "buy $25 of BONK"]);
  // Typing the answer fills the question's command.
  assert.deepEqual(readMessage("7", r.template), { kind: "plan", steps: [{ kind: "buy", coin: "BONK", usd: 7, chain: undefined }] });
  assert.deepEqual(readMessage("$7", r.template), { kind: "plan", steps: [{ kind: "buy", coin: "BONK", usd: 7, chain: undefined }] });
});

test("a buy without a coin asks which", () => {
  const r = readMessage("buy $5");
  assert.equal(r.kind, "ask");
  if (r.kind !== "ask") return;
  assert.deepEqual(readMessage("WIF", r.template), { kind: "plan", steps: [{ kind: "buy", coin: "WIF", usd: 5, chain: undefined }] });
});

test("a scan, in the founder's words", () => {
  assert.deepEqual(readMessage("scan solana token for 1 hour today from now buy $5 of a coin which has 50k vol and sell it when you get 2x profit"), {
    kind: "scan",
    rule: { chains: ["solana"], watch: true, minutes: 60, minVolume: 50_000, usd: 5, takeProfit: 2, stopLossPct: 30, safetyStop: true, maxAgeHours: 24, minAgeHours: 0 },
  });
  assert.deepEqual(readScan("scan for 30 minutes, buy $10 with volume over $100k, sell at 3x, stop loss 25%"), {
    kind: "scan",
    rule: { chains: ["solana", "base", "bnb", "robinhood", "elysium"], watch: true, minutes: 30, minVolume: 100_000, usd: 10, takeProfit: 3, stopLossPct: 25, safetyStop: false, maxAgeHours: 24, minAgeHours: 0 },
  });
});

test("a scan asked for without the word scan, with launch age and percent profit", () => {
  const r = readMessage("buy a solana coin which is launched in 1 hour and with 50 k in volume atleast and sell it when it reaches 20% profit");
  assert.equal(r.kind, "ask");
  if (r.kind !== "ask") return;
  assert.equal(r.text, "How much should I buy when I find a coin? Or say “just show me” to see it without buying.");
  const filled = readMessage("$1", r.template);
  assert.deepEqual(filled, { kind: "scan", rule: { chains: ["solana"], watch: false, minutes: 60, minVolume: 50_000, usd: 1, takeProfit: 1.2, stopLossPct: 30, safetyStop: true, maxAgeHours: 1, minAgeHours: 0 } });
  assert.deepEqual(readMessage("find me a new coin under 30 min old with $100k volume, buy $5, sell when up 50%"), {
    kind: "scan",
    rule: { chains: ["solana", "base", "bnb", "robinhood", "elysium"], watch: false, minutes: 60, minVolume: 100_000, usd: 5, takeProfit: 1.5, stopLossPct: 30, safetyStop: true, maxAgeHours: 0.5, minAgeHours: 0 },
  });
});

test("words for symbols: '20 percent profit', 'volume more than 50k', 'double'", () => {
  const r = readMessage("buy a coin which is less than 1 hour old with volume more than 50k and sell in 20 percent profit");
  assert.equal(r.kind, "ask");
  if (r.kind !== "ask") return;
  assert.deepEqual(readMessage("1", r.template), {
    kind: "scan",
    rule: { chains: ["solana", "base", "bnb", "robinhood", "elysium"], watch: false, minutes: 60, minVolume: 50_000, usd: 1, takeProfit: 1.2, stopLossPct: 30, safetyStop: true, maxAgeHours: 1, minAgeHours: 0 },
  });
  const big = readMessage("scan for coins with volume greater than 120k, buy $5, sell when it doubles");
  assert.equal(big.kind === "scan" && big.rule.minVolume, 120_000);
  assert.equal(big.kind === "scan" && big.rule.takeProfit, 2);
  // A profit in percent waits for the profit: never a plain "sell now".
  assert.deepEqual(readMessage("buy $10 of WIF and sell all at 50 percent profit"), {
    kind: "plan",
    steps: [
      { kind: "buy", coin: "WIF", usd: 10, chain: undefined },
      { kind: "takeProfit", coin: "WIF", multiple: 1.5, pct: 100, chain: undefined },
    ],
  });
  const half = readMessage("sell half my BONK when it's up 30%");
  assert.deepEqual(half.kind === "plan" && half.steps, [{ kind: "takeProfit", coin: "BONK", multiple: 1.3, pct: 50, chain: undefined }]);
  const tp = readMessage("take profit at 25% on BONK");
  assert.deepEqual(tp.kind === "plan" && tp.steps, [{ kind: "takeProfit", coin: "BONK", multiple: 1.25, pct: 100, chain: undefined }]);
});

test("a scan without an amount asks for one", () => {
  const r = readMessage("scan solana for 1 hour, buy a coin with 50k volume, sell at 2x");
  assert.equal(r.kind, "ask");
  if (r.kind !== "ask") return;
  assert.equal(r.options?.length, 3);
  const filled = readMessage("5", r.template);
  assert.equal(filled.kind, "scan");
  if (filled.kind === "scan") assert.equal(filled.rule.usd, 5);
});

test("a scan on the chains named, or all of them; silly lengths refused", () => {
  const base = readMessage("scan base for 1 hour, buy $5");
  assert.equal(base.kind === "scan" && base.rule.chains.join(), "base");
  const two = readMessage("scan base and bnb for 30 min, buy $5");
  assert.equal(two.kind === "scan" && two.rule.chains.join(), "base,bnb");
  assert.equal(readMessage("scan solana for 30 hours, buy $5").kind, "error");
});

test("the founder's all-chains scan: older than an hour, 50k volume, $1, +20%", () => {
  assert.deepEqual(readMessage("i wanted to buy a coin which has age of 1 hour plus with 50 k volume in all chains (3 in our case ) buy for 1 usd and sell when it my profit reaches 20%"), {
    kind: "scan",
    rule: { chains: ["solana", "base", "bnb", "robinhood", "elysium"], watch: false, minutes: 60, minVolume: 50_000, usd: 1, takeProfit: 1.2, stopLossPct: 30, safetyStop: true, maxAgeHours: 24, minAgeHours: 1 },
  });
  const older = readMessage("scan every chain for coins older than 2 hours with $100k volume, buy $5, sell at 2x");
  assert.equal(older.kind === "scan" && older.rule.minAgeHours, 2);
  assert.equal(readMessage("scan all chains for coins at least 30 hours old, buy $5").kind, "error");
});

test("Base/BNB coins: the market rules, then the most traded first", () => {
  const now = Date.now();
  const c = { address: "0xA", symbol: "AAA", name: "", price: 0.1, liquidity: 50_000, volume1h: 80_000, createdAt: now - 3 * 3_600_000 };
  const rule = { minVolume: 50_000, maxAgeHours: 24, minAgeHours: 1 };
  assert.equal(evmScanRefusal(c, rule, now), null);
  assert.equal(evmScanRefusal({ ...c, createdAt: now - 20 * 60_000 }, rule, now), "too new");
  assert.equal(evmScanRefusal({ ...c, liquidity: 2_000 }, rule, now), "too little in its pool");
  const busy = { ...c, address: "0xB", volume1h: 300_000 };
  assert.deepEqual(evmCandidates([c, busy], rule, now).map((x) => x.address), ["0xB", "0xA"]);
  assert.deepEqual(evmCandidates([c, busy], rule, now, new Set(["0xb"])).map((x) => x.address), ["0xA"]);
});

test("a scan's safety stop: 30% unless told otherwise", () => {
  const r = readMessage("scan solana for 1 hour, buy $5 of a coin with 50k volume, sell at 2x, no stop loss");
  assert.equal(r.kind === "scan" && r.rule.stopLossPct, undefined);
  assert.equal(r.kind === "scan" && r.rule.safetyStop, false);
});

test("the rug-pull signs: \$MINELIUS (creator launched 90 coins, up 1,700% today) is refused", () => {
  const now = Date.now();
  const minelius: ScanCoin = { mint: "E9rW", symbol: "MINELIUS", name: "", price: 0.015, liquidity: 76_000, volume1h: 900_000, createdAt: now - 18 * 3_600_000, mintOff: true, freezeOff: true, creatorPct: 0, topHoldersPct: 23, organic: "medium", holders: 2_865, creatorLaunches: 90, change24h: 1_704 };
  const rule = { minVolume: 50_000, maxAgeHours: 24, minAgeHours: 1 };
  assert.equal(scanRefusal(minelius, rule, now), "its creator launches coin after coin");
  // 18 hours old: judged on its last 5 minutes, not its day (a young coin's day is since launch).
  assert.equal(scanRefusal({ ...minelius, creatorLaunches: 2, change5m: 140 }, rule, now), "spiking right now");
  assert.equal(scanRefusal({ ...minelius, creatorLaunches: 2, change5m: 12 }, rule, now), null, "up 1,700% since launch, calm now: not refused for that");
  assert.equal(scanRefusal({ ...minelius, creatorLaunches: 2, createdAt: now - 30 * 3_600_000 }, { ...rule, maxAgeHours: 48 }, now), "already pumped too hard today", "a day and more old: its day counts");
  assert.equal(scanRefusal({ ...minelius, creatorLaunches: 2, change24h: 80, organic: "low" }, rule, now), "its trading looks like bots");
  assert.equal(scanRefusal({ ...minelius, creatorLaunches: 2, change24h: 80, holders: 120 }, rule, now), "too few holders");
  assert.equal(scanRefusal({ ...minelius, creatorLaunches: 2, change24h: 80 }, rule, now), null);
});

test("the scan's safety rules", () => {
  const now = Date.now();
  const good: ScanCoin = { mint: "A", symbol: "GOOD", name: "", price: 0.01, liquidity: 40_000, volume1h: 80_000, createdAt: now - 3_600_000, mintOff: true, freezeOff: true, creatorPct: 2, topHoldersPct: 30, holders: 900 };
  const rule = { minVolume: 50_000, maxAgeHours: 24 };
  assert.equal(scanRefusal(good, rule, now), null);
  // Holders not counted yet: too new to judge (unknown is a no).
  assert.equal(scanRefusal({ ...good, holders: undefined }, rule, now), "too new to count its holders");
  assert.equal(scanRefusal({ ...good, mintOff: false }, rule, now), "more can be printed");
  assert.equal(scanRefusal({ ...good, volume1h: 10_000 }, rule, now), "not enough trading");
  assert.equal(scanRefusal({ ...good, createdAt: now - 48 * 3_600_000 }, rule, now), "too old");
  assert.equal(scanRefusal({ ...good, creatorPct: 40 }, rule, now), "the creator holds too much");
  const busier = { ...good, mint: "B", volume1h: 200_000 };
  assert.equal(pickScanCoin([good, busier, { ...busier, mint: "C", freezeOff: false, volume1h: 900_000 }], rule, now)?.mint, "B");
  assert.equal(pickScanCoin([good], rule, now, new Set(["A"])), null);
});

test("a coin described instead of named is a scan (live 2026-11-24: 'WAS' was read as a coin)", () => {
  const r = readMessage("buy coin which was launched in 15 mins and has 50k volume for $5 and sell with +20% profit");
  assert.equal(r.kind, "scan");
  if (r.kind !== "scan") return;
  assert.equal(r.rule.usd, 5);
  assert.equal(r.rule.minVolume, 50_000);
  assert.equal(r.rule.maxAgeHours, 0.25);
  assert.equal(r.rule.takeProfit, 1.2);
  assert.equal(readMessage("buy $5 of a token that launched within the last hour").kind, "scan");
  assert.equal(readMessage("buy $5 of a coin with 100k volume").kind, "scan");
  assert.equal(readMessage("buy something new for $5 and sell at 2x").kind, "scan");
  assert.equal(readMessage("buy $10 of a trending coin on base").kind, "scan");
  const just = readMessage("i want to buy a coin that just launched with high volume for $5 and sell at 30% profit");
  assert.ok(just.kind === "scan" && just.rule.maxAgeHours === 1 && just.rule.takeProfit === 1.3);
  // Named coins stay plain buys.
  assert.equal(readMessage("buy $5 of BONK").kind, "plan");
  assert.equal(readMessage("buy $5 of WAS").kind, "plan");
});

// The founder's live chat, 2026-11-29 (the AI off): "15 minutes old" was lost after the "How much?" question, so the
// scan bought a 24-hour-old coin; "when it reaches 2x volume sell it" read VOLUME as a coin; a misheard sentence
// answering "paste its address" became "sell all your TREE".
test("live 2026-11-29: answers to 'How much?' keep the scan's rules; 'just show me' buys nothing", () => {
  const first = readMessage("hey can you scan a coin which is 15 minutes old and had gained 50k in volume");
  assert.equal(first.kind, "ask");
  if (first.kind !== "ask") return;
  // Not an amount: asked again, the rules kept (never "buy $this can ensure the coin").
  const again = readMessage("this can ensure the coin", first.template);
  assert.equal(again.kind, "ask");
  if (again.kind !== "ask") return;
  assert.equal(again.template, first.template);
  assert.deepEqual(again.options?.map((o) => o.label), ["$5", "$10", "$25", "Just show me"]);
  assert.match(again.options![0].command, /15 minutes old.*buy \$5$/);
  // "just scan and show the coin": the same rules, shown only.
  assert.deepEqual(readMessage("just scan and show the coin", again.template), {
    kind: "scan",
    rule: { chains: ["solana", "base", "bnb", "robinhood", "elysium"], watch: false, minutes: 60, minVolume: 50_000, usd: 0, safetyStop: false, maxAgeHours: 0.25, minAgeHours: 0, showOnly: true },
  });
  // An amount: the scan keeps "15 minutes old".
  const bought = readMessage("$1", again.template);
  assert.equal(bought.kind, "scan");
  if (bought.kind === "scan") assert.equal(bought.rule.maxAgeHours, 0.25);
});

test("live 2026-11-29: 'when it reaches 2x (volume) sell it' is a take profit on the coin just found, never a sell now", () => {
  const coin = "0x627C5aaC31a203565e52945e8c8bc66dFdC85afe";
  for (const said of ["when it reaches 2x volume sell it", "when it reaches 2x sell it", "once it hits 2x dump it", "sell it when it hits 2x"]) {
    assert.deepEqual(readMessage(said, undefined, coin), { kind: "plan", steps: [{ kind: "takeProfit", coin, multiple: 2, pct: 100, chain: undefined }] }, said);
  }
});

test("live 2026-11-29: a sentence answering 'paste its address' is read on its own, never as the coin", () => {
  const template = askForCoin("sell all VOLUME", "VOLUME");
  const r = readMessage("when a tree when Etios coin reaches to us for", template);
  assert.notEqual(r.kind, "plan");
  // An address (or one ticker) still answers it.
  assert.deepEqual(readMessage("0x627C5aaC31a203565e52945e8c8bc66dFdC85afe", template), { kind: "plan", steps: [{ kind: "sell", coin: "0x627C5aaC31a203565e52945e8c8bc66dFdC85afe", pct: 100, chain: undefined }] });
});

test("show-only scans need no amount", () => {
  const r = readMessage("find a solana coin under 30 min old with 100k volume, don't buy");
  assert.deepEqual(r, { kind: "scan", rule: { chains: ["solana"], watch: false, minutes: 60, minVolume: 100_000, usd: 0, safetyStop: false, maxAgeHours: 0.5, minAgeHours: 0, showOnly: true } });
});

// Live 2026-11-29 on a BNB coin's page: "…buy it when it has 50k volume" swapped "it" for the coin on screen, which
// then read as copying a wallet ("Copying works for Solana wallets for now").
test("live 2026-11-29: in a scan, 'it' is the coin being looked for, never the coin on screen", () => {
  const page = "0x678030f7cDaD53a2283ef5CB66D7d9847B2E7777";
  for (const said of ["find a coin launched in the last 15 min and buy it when it has 50k volume", "scan a coin which is 15 minutes old and when it gets 50k volume buy it"]) {
    const r = readMessage(said, undefined, page);
    assert.equal(r.kind, "ask", said);
    if (r.kind !== "ask") continue;
    assert.ok(!r.template?.includes(page), said);
    const filled = readMessage("1", r.template, page);
    assert.equal(filled.kind, "scan", said);
    if (filled.kind === "scan") assert.equal(filled.rule.maxAgeHours, 0.25);
  }
});

// Live 2026-11-29: BEA (BNB Chain), 6 minutes old, bought by a scan and rugged 36 seconds later. GoPlus knew no holder
// count and no pool lock yet; the scan let "unknown" through. Unknown is a no now.
test("live 2026-11-29: a Base/BNB coin whose holders or pool lock can't be read yet is never bought by a scan", () => {
  const bea = { warnings: [], holders: undefined, lpLockedPct: undefined, creatorPct: undefined };
  assert.equal(evmSafetyRefusal(bea), "too new to count its holders");
  assert.equal(evmSafetyRefusal({ ...bea, holders: 500 }), "can't confirm the money in its pool is locked");
  assert.equal(evmSafetyRefusal({ ...bea, holders: 500, lpLockedPct: 40 }), "the money in its pool isn't locked (its creator could pull it)");
  assert.equal(evmSafetyRefusal({ ...bea, holders: 500, lpLockedPct: 99, creatorPct: 30 }), "the creator holds too much");
  assert.equal(evmSafetyRefusal({ ...bea, holders: 500, lpLockedPct: 99, creatorPct: 2 }), null);
  assert.equal(evmSafetyRefusal(null), "too new for a safety check");
  assert.equal(evmSafetyRefusal({ ...bea, warnings: ["honeypot"], holders: 900, lpLockedPct: 100 }), "warning signs in its code");
  // Crux's own launches: their pool is locked by Crux's locker (outside scanners can't see it).
  assert.equal(evmSafetyRefusal(bea, true), null);
});

test("the chat's memory: each reply as one line of text", async () => {
  const { replyLine } = await import("./askTranscript.ts");
  assert.equal(replyLine({ kind: "thinking" }), null);
  assert.equal(replyLine({ kind: "plan", steps: [{ kind: "buy", coin: "BONK", usd: 10 }, { kind: "timedSell", coin: "BONK", afterSeconds: 7200, pct: 100 }], slippagePct: 5 }), "Plan to confirm: Buy $10 of BONK; Sell all your BONK in 2 hours (Crux does it, even with this page closed) (slippage up to 5%).");
  assert.equal(replyLine({ kind: "lookup", coin: "WIF" }), "Checked WIF.");
});

test("'with a 30% dip' buys on a 30% dip, watched on the server (founder 2026-12-01)", () => {
  const r = readScan("buy a coin which was launched in 15 mins with a 30% dip and 50k + volume trade, buy $1");
  assert.ok(r.kind === "scan");
  if (r.kind !== "scan") return;
  assert.equal(r.rule.dipPct, 30);
  assert.equal(r.rule.watch, true);
  assert.equal(r.rule.minVolume, 50_000);
  assert.equal(r.rule.maxAgeHours, 0.25);
  assert.equal(r.rule.stopLossPct, 30, "the dip isn't read as a stop loss (the safety stop stays the default)");
  assert.ok(r.rule.safetyStop);
  const p = readScan("scan solana for a 20% pullback, buy $5, stop loss 25%");
  assert.ok(p.kind === "scan" && p.rule.dipPct === 20 && p.rule.stopLossPct === 25 && !p.rule.safetyStop);
  const when = readScan("buy a coin which was launched 15 mins back with 50k volume and buy it when it dips 30%, buy $1");
  assert.ok(when.kind === "scan" && when.rule.dipPct === 30 && when.rule.watch && when.rule.maxAgeHours === 0.25, "buy it when it dips 30%");
  assert.ok(when.kind === "scan" && when.rule.safetyStop, "not read as a stop loss");
  const after = readScan("scan solana, when it drops 25% buy $5");
  assert.ok(after.kind === "scan" && after.rule.dipPct === 25);
  const sell = readScan("buy $5 of a coin launched in 15 min with 50k volume and sell if it drops 30%");
  assert.ok(sell.kind === "scan" && sell.rule.dipPct === undefined && sell.rule.stopLossPct === 30 && !sell.rule.safetyStop, "selling on a drop is a stop loss");
  const none = readScan("scan for 1 hour, buy $5, stop loss 20%");
  assert.ok(none.kind === "scan" && none.rule.dipPct === undefined);
});

test("Relaxed drops the automatic safety stop, never a stop loss the trader asked for", () => {
  const auto = readScan("scan for a coin launched in the last 15 min with 50k volume, buy $1, sell at 2x");
  assert.ok(auto.kind === "scan" && auto.rule.safetyStop && auto.rule.stopLossPct === 30);
  if (auto.kind !== "scan") return;
  const relaxed = scanRuleFor(auto.rule, true);
  assert.equal(relaxed.stopLossPct, undefined);
  assert.equal(relaxed.safetyStop, false);
  assert.equal(relaxed.takeProfit, 2, "the take profit asked for stays");
  assert.equal(scanRuleFor(auto.rule, false).stopLossPct, 30, "Strict keeps the safety stop");
  const asked = readScan("scan for a coin launched in the last 15 min with 50k volume, buy $1, stop loss 25%");
  assert.ok(asked.kind === "scan");
  if (asked.kind === "scan") assert.equal(scanRuleFor(asked.rule, true).stopLossPct, 25);
});

test("Relaxed checks: asked for in words, and what they allow and never allow (live 2026-11-30)", () => {
  const r = readScan("scan for a coin launched in the last 15 min with 50k volume, relaxed checks, buy $1");
  assert.equal(r.kind === "scan" && r.rule.relaxed, true);
  const strict = readScan("scan for a coin launched in the last 15 min with 50k volume, buy $1");
  assert.equal(strict.kind === "scan" && strict.rule.relaxed, undefined, "Strict unless asked");
  const now = Date.now();
  const rule = { minVolume: 50_000, maxAgeHours: 0.25 };
  // INFINITE: a creator with 191,359 launches, bot-looking trading, up 164% in 5 minutes, 823 holders, $10k pool.
  const inf: ScanCoin = { mint: "INF", symbol: "INFINITE", name: "", price: 0.0002, liquidity: 10_400, volume1h: 206_000, createdAt: now - 9 * 60_000, mintOff: true, freezeOff: true, creatorPct: 2, topHoldersPct: 30, organic: "low", holders: 823, creatorLaunches: 191_359, change5m: 164 };
  assert.equal(scanRefusal(inf, rule, now), "its creator launches coin after coin");
  assert.equal(scanRefusal(inf, { ...rule, relaxed: true }, now), null);
  assert.equal(scanRefusal({ ...inf, creatorPct: 35 }, { ...rule, relaxed: true }, now), "the creator holds too much", "never relaxed");
  assert.equal(scanRefusal({ ...inf, mintOff: false }, { ...rule, relaxed: true }, now), "more can be printed", "never relaxed");
  assert.equal(scanRefusal({ ...inf, holders: undefined }, { ...rule, relaxed: true }, now), "too new to count its holders", "never relaxed");
  assert.equal(evmSafetyRefusal({ warnings: [], holders: 150, lpLockedPct: 100 }, false, true), null);
  assert.equal(evmSafetyRefusal({ warnings: [], holders: 150, lpLockedPct: 40 }, false, true), "the money in its pool isn't locked (its creator could pull it)", "never relaxed");
  assert.equal(evmSafetyRefusal({ warnings: ["Honeypot"], holders: 500, lpLockedPct: 100 }, false, true), "warning signs in its code", "never relaxed");
});

test("a dip buy with no amount asks how much and keeps the dip and the exit (founder 2026-12-01)", () => {
  const t = "0x43763504c30c109306dfb2def93e3aa4c8557777 buy this when it dips 33% and sell it with 30% profit";
  const a = readMessage(t);
  assert.ok(a.kind === "ask" && a.template && a.options?.length === 3);
  if (a.kind !== "ask" || !a.template) return;
  assert.equal(a.text, "How much 0x4376…7777 should I buy when it drops 33%?");
  const plan = readMessage(a.template.replace("{}", "1"));
  assert.ok(plan.kind === "plan");
  if (plan.kind !== "plan") return;
  assert.deepEqual(plan.steps.map((s) => s.kind), ["dip", "takeProfit"]);
  assert.ok(plan.steps[0].kind === "dip" && plan.steps[0].usd === 1 && plan.steps[0].dropPct === 33);
  assert.ok(plan.steps[1].kind === "takeProfit" && plan.steps[1].multiple === 1.3);
});

test("a buy 'when it dips 40% from its ATH' is a dip buy from the high, never a sell (live 2026-12-01)", () => {
  const t = "buy 0x43763504c30c109306dfb2def93e3aa4c8557777 when it dips 40% from it's ATH and sell it with 30% profit";
  const a = readMessage(t);
  assert.ok(a.kind === "ask" && a.template);
  if (a.kind !== "ask" || !a.template) return;
  assert.equal(a.text, "How much 0x4376…7777 should I buy when it drops 40% from its all-time high?");
  const plan = readMessage(a.template.replace("{}", "1"));
  assert.ok(plan.kind === "plan");
  if (plan.kind !== "plan") return;
  assert.ok(plan.steps[0].kind === "dip" && plan.steps[0].fromHigh === true && plan.steps[0].dropPct === 40 && plan.steps[0].usd === 1);
  assert.ok(plan.steps[1].kind === "takeProfit" && plan.steps[1].multiple === 1.3);
  assert.ok(!plan.steps.some((s) => s.kind === "trailing" || s.kind === "sell" || s.kind === "stopLoss"), "no sells");
  const sell = readMessage("sell all bonk when it drops 20% from its high");
  assert.ok(sell.kind === "plan" && sell.steps[0].kind === "trailing", "selling from the high stays a trailing stop");
});

// Live 2026-12-02: "buy <mint> when it dips 30k mc and sell it with 30% profit", with the trader's own wallet talked
// about earlier in the chat, planned "Buy $2 of COIN" at the wallet, right now (the market-cap dip dropped).
test("live 2026-12-02: 'it' is the coin the message names, and a market-cap dip is kept, never a buy now", () => {
  const wallet = "0x734A82bf51eA3EA09C265736535a932bEA8De829";
  const mint = "FiZoArfghnSgPHbzbTSFtBJnn9nWEYZc4uJAp8vmpump";
  const r = readMessage(`buy ${mint} when it dips 30k mc and sell it with 30% profit`, undefined, wallet);
  assert.equal(r.kind, "ask");
  if (r.kind !== "ask") return;
  assert.ok(!JSON.stringify(r).includes(wallet), "never the wallet");
  assert.match(r.text, /should I buy when its market cap hits \$30k/);
  const plan = readMessage("2", r.template, wallet);
  assert.deepEqual(plan.kind === "plan" && plan.steps.map((s) => s.kind), ["dip", "takeProfit"]);
  assert.deepEqual(plan.kind === "plan" && plan.steps[0], { kind: "dip", coin: mint, usd: 2, dropPct: 0, atMcap: 30_000, chain: undefined });
  for (const say of [`buy $2 of ${mint} when it dips to 30k mc`, `buy $2 of ${mint} when the market cap drops to 30k`, `buy $2 of ${mint} if it falls below 30k mcap`]) {
    const p = readMessage(say);
    assert.equal(p.kind === "plan" && p.steps[0].kind, "dip", say);
  }
  // A condition it can't read is said, never a buy now.
  const odd = readMessage(`buy $2 of ${mint} when it dips 30k`);
  assert.notEqual(odd.kind === "plan" && odd.steps[0].kind, "buy");
});

test("a wallet is never a coin: an address with no code is a wallet (EIP-7702 delegations too)", async () => {
  const { kindOfCode } = await import("./addressKind.ts");
  assert.equal(kindOfCode("0x"), "wallet");
  assert.equal(kindOfCode(`0xef0100${"ab".repeat(20)}`), "wallet");
  assert.equal(kindOfCode("0x6080604052348015600f57600080fd5b50"), "coin");
});

test("live 2026-12-02: the coin can come after 'when' ('buy when <coin> dips 30%')", () => {
  const MINT = "FiZoArfghnSgPHbzbTSFtBJnn9nWEYZc4uJAp8vmpump";
  const r = readMessage(`buy when ${MINT} dips 30% and sell it with 30% profit`) as { kind: string; options?: { command: string }[] };
  assert.equal(r.kind, "ask");
  assert.equal(r.options![0].command, `buy $5 of ${MINT} if it drops 30% and sell it with 30% profit`);
  const p = readMessage(`buy $5 when ${MINT} dips 30%`) as { kind: string; steps: { kind: string; dropPct: number }[] };
  assert.equal(p.kind, "plan");
  assert.deepEqual([p.steps[0].kind, p.steps[0].dropPct], ["dip", 30]);
  assert.equal(readMessage("buy when BONK dips 30%").kind, "ask");
  assert.match(JSON.stringify(readMessage(`buy when ${MINT}'s market cap hits 30k`)), /at 30k mcap/);
});
