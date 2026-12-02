import assert from "node:assert/strict";
import test from "node:test";
import { readMessage } from "./commandChat.ts";

/**
 * Every way of saying a conditional buy × every exit × every way of naming the coin × every amount (founder 2026-12-02:
 * "feed Crux Desk prompts with different combos"). Each must end in the plan the trader meant (pressing the first
 * button of any question on the way): the buy condition kept with its exact number, and every exit kept. Never an
 * error, never a buy now in place of a condition.
 */
const COINS = ["BONK", "FiZoArfghnSgPHbzbTSFtBJnn9nWEYZc4uJAp8vmpump", "0xf3b989f47cdabba569d5ffb0d7d8aa7363c52c7b"];
const AMOUNTS = ["", "$5 of ", "5 dollars of ", "$5 worth of "];
// {a} the amount ("$5 of "), {w} the amount without "of" ("$5 "), {c} the coin.
const BUYS = [
  "buy {a}{c} when it dips 30%", "buy {a}{c} if it drops 30%", "buy {a}{c} when it falls 30%", "buy {a}{c} once it goes down 30%",
  "buy {a}{c} on a 30% dip", "buy {a}{c} at -30%", "buy {a}{c} when it's down 30%", "buy {a}{c} after a 30% drop",
  "buy {w}when {c} dips 30%", "buy {w}if {c} drops 30%", "buy {a}when {c} dips 30%", "when {c} dips 30% buy {a}it", "if {c} drops 30%, buy {a}it",
  "buy {a}{c} when it dips to 30k mc", "buy {a}{c} at 30k mcap", "buy {a}{c} when market cap hits 30k", "buy {a}{c} when mc is 30k",
  "buy {a}{c} below 30k mc", "buy {a}{c} under 30k market cap", "buy {w}when {c} hits 30k mc", "buy {a}{c} when it reaches 30k marketcap",
  "buy {a}{c} 30% from ath", "buy {a}{c} when it dips 30% from ath", "buy the dip on {c} 30%",
  "buy {a}{c}", "buy {a}{c} now",
];
const EXITS = [
  ["", 0], [" and sell it with 30% profit", 1], [" and sell all when it gets 30% profit", 1], [", sell at 2x", 1], [" then tp 30%", 1],
  [" and take profit at 50%", 1], [" and sell at 2x, stop loss 20%", 2], [" tp 2x sl 20%", 2], [" and sell when it's up 30%", 1], [" and sell half at 2x", 1],
] as const;

type Step = { kind: string; dropPct?: number; atMcap?: number; fromHigh?: boolean };
type R = { kind: string; text?: string; steps?: Step[]; options?: { command: string }[] };

test("Crux Desk reads every combination of a conditional buy and its exits", () => {
  const bad: string[] = [];
  let n = 0;
  for (const b of BUYS) {
    for (const c of COINS) {
      for (const a of AMOUNTS) {
        if (b.startsWith("buy the dip") && a) continue;
        for (const [e, exits] of EXITS) {
          const say = b.replace("{w}", a.replace(/\s*(?:worth of|of)\s*$/, " ").replace(/^\s+$/, "")).replace("{a}", a).replace("{c}", c) + e;
          n++;
          let r = readMessage(say) as R;
          for (let k = 0; k < 2 && r.kind === "ask" && r.options?.[0]; k++) r = readMessage(r.options[0].command) as R;
          const conditional = !/^buy \{a\}\{c\}( now)?$/.test(b);
          if (r.kind !== "plan") {
            bad.push(`${r.kind}: ${(r.text ?? "").slice(0, 60)}  <=  ${say}`);
            continue;
          }
          const d = r.steps![0];
          const ok = !conditional
            ? d.kind === "buy"
            : d.kind === "dip" && (/30k/.test(b) ? d.atMcap === 30_000 : d.dropPct === 30 && (!/ath/.test(b) || d.fromHigh === true));
          if (!ok) bad.push(`buy read as ${JSON.stringify(d)}  <=  ${say}`);
          else if (r.steps!.length !== 1 + exits) bad.push(`steps ${r.steps!.map((s) => s.kind).join(",")}  <=  ${say}`);
        }
      }
    }
  }
  assert.ok(n > 2_500);
  assert.deepEqual(bad.slice(0, 15), [], `${bad.length} of ${n} misread`);
});

test("'buy when <coin> and sell…' (no condition said) asks: buy now, or wait for a dip", () => {
  const A = "0xf3b989f47cdabba569d5ffb0d7d8aa7363c52c7b";
  const r = readMessage(`buy when ${A} and sell all when it gets 30% profit`) as R;
  assert.equal(r.kind, "ask");
  assert.deepEqual(r.options!.map((o) => o.command), [
    `buy when ${A} buys and sell all when it gets 30% profit`,
    `buy ${A} and sell all when it gets 30% profit`,
    `buy ${A} when it dips 20% and sell all when it gets 30% profit`,
    `buy ${A} when it dips 40% and sell all when it gets 30% profit`,
  ]);
  const now = readMessage((readMessage(r.options![1].command) as R).options![0].command) as R;
  assert.deepEqual(now.steps!.map((s) => s.kind), ["buy", "takeProfit"]);
  // A ticker isn't a wallet: no copy button.
  assert.equal((readMessage("buy when BONK and sell at 2x") as R).options![0].command, "buy BONK and sell at 2x");
});

test("copying a wallet, said every way, keeps its take profit and stop loss", () => {
  const W = "0xf3b989f47cdabba569d5ffb0d7d8aa7363c52c7b";
  const S = "Byb7SWNdxvWwTHdC4NVjk6Hur3N6YkJZzhLMieRF7YNT";
  const asks = [
    "buy when {w} buys", "buy {a}when {w} buys", "when {w} buys, buy {a}too", "copy {w}", "copy {w} with {a}", "copy trade {w}",
    "follow {w}", "buy what {w} buys", "buy when {w} and", // the founder's message with "buys" left out: press "Copy this wallet's buys"
  ];
  const exits = [["", undefined, undefined], [" and sell all with 30% profit", 1.3, undefined], [", tp 2x", 2, undefined], [" sell at 30% profit, sl 20%", 1.3, 20], [" tp 50% sl 25%", 1.5, 25]] as const;
  const bad: string[] = [];
  for (const w of [W, S]) {
    for (const t of asks) {
      for (const a of ["", "$5 "]) {
        for (const [e, tp, sl] of exits) {
          const say = (t.endsWith(" and") ? (e ? t.replace("{a}", a) + e.replace(/^,?\s*(?:and\s+)?/, " ") : t.replace(/ and$/, "").replace("{a}", a)) : t.replace("{a}", a) + e).replace("{w}", w);
          let r = readMessage(say) as R & { rule?: { usd: number; takeProfit?: number; stopLossPct?: number; wallet: string } };
          for (let k = 0; k < 2 && r.kind === "ask" && r.options?.[0]; k++) r = readMessage(r.options[0].command) as typeof r;
          if (r.kind !== "copy") bad.push(`${r.kind}: ${(r.text ?? "").slice(0, 50)}  <=  ${say}`);
          else if (r.rule!.wallet !== w || r.rule!.takeProfit !== tp || r.rule!.stopLossPct !== sl) bad.push(`rule ${JSON.stringify(r.rule)}  <=  ${say}`);
        }
      }
    }
  }
  assert.deepEqual(bad.slice(0, 15), [], `${bad.length} misread`);
});
