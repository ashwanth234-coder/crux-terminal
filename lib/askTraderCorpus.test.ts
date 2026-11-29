// Ask Crux, read the way a max-effort trader types (founder 2026-11-29): the hand-written corpus, then every
// permutation of trigger words × percents × shares × times × slippage. A miss is a way traders type that Crux
// reads wrong; the report lists them all at once.
import { test } from "node:test";
import assert from "node:assert/strict";
import { TRADER_CORPUS, readCase, type TraderCase } from "./askTraderCorpus.ts";

const B = "BONK";
const gen: TraderCase[] = [];
const add = (say: string, want: string, last?: string) => gen.push({ say, want, ...(last ? { last } : {}) });
const x = (p: number) => +(1 + p / 100).toFixed(4);

// Take profit: every way of saying "up".
const UP = ["rises", "goes up", "pumps", "gains", "climbs", "jumps", "moons", "rallies", "is up", "spikes"];
for (const w of UP)
  for (const p of [20, 50, 100, 150]) {
    add(`sell bonk when it ${w} ${p}%`, `plan: tp ${B} ${x(p)}x 100%`);
    add(`sell half of bonk when it ${w} by ${p}%`, `plan: tp ${B} ${x(p)}x 50%`);
    add(`buy $10 of bonk and sell when it ${w} ${p}%`, `plan: buy ${B} $10 | tp ${B} ${x(p)}x 100%`);
  }
// Stop loss: every way of saying "down".
const DOWN = ["drops", "dips", "falls", "goes down", "loses", "declines", "tanks", "crashes", "is down"];
for (const w of DOWN)
  for (const p of [10, 25, 40]) {
    add(`sell bonk if it ${w} ${p}%`, `plan: sl ${B} ${p}% 100%`);
    add(`if bonk ${w} ${p}% sell it`, `plan: sl ${B} ${p}% 100%`);
    add(`buy $10 of bonk if it ${w} ${p}%`, `plan: dip ${B} $10 -${p}%`);
    add(`when bonk ${w} ${p}% buy $10`, `plan: dip ${B} $10 -${p}%`);
  }
// Multiples.
for (const m of [2, 3, 5, 10]) {
  add(`sell bonk at ${m}x`, `plan: tp ${B} ${m}x 100%`);
  add(`tp bonk ${m}x`, `plan: tp ${B} ${m}x 100%`);
  add(`sell half bonk when it hits ${m}x`, `plan: tp ${B} ${m}x 50%`);
  add(`buy $20 of bonk, sell at ${m}x, stop loss 30%`, `plan: buy ${B} $20 | tp ${B} ${m}x 100% | sl ${B} 30% 100%`);
}
// Time: minutes, hours, days, weeks (past 10 minutes: a timed sell on the server).
const TIMES: [string, number][] = [["15 minutes", 900], ["30 mins", 1800], ["2 hours", 7200], ["6 hrs", 21600], ["1 day", 86400], ["3 days", 259200], ["a day", 86400], ["1 week", 604800]];
for (const [t, sec] of TIMES) {
  add(`sell bonk after ${t}`, `plan: timed ${B} ${sec}s 100%`);
  add(`sell half my bonk in ${t}`, `plan: timed ${B} ${sec}s 50%`);
  add(`buy $10 of bonk and sell it after ${t}`, `plan: buy ${B} $10 | timed ${B} ${sec}s 100%`);
  add(`buy $10 of bonk, hold for ${t} then sell`, `plan: buy ${B} $10 | timed ${B} ${sec}s 100%`);
  add(`buy $10 of bonk, sell at 2x or after ${t}`, `plan: buy ${B} $10 | tp ${B} 2x 100% | timed ${B} ${sec}s 100%`);
}
// Slippage, said every way.
for (const s of ["with 5% slippage", "slippage 5%", "5% slippage", "max slippage 5%", "with 5% slip", "slippage of 5%", "at 5% slippage"]) {
  add(`buy $10 of bonk ${s}`, `plan: buy ${B} $10 | slip 5%`);
  add(`buy $10 of bonk ${s}, tp 2x`, `plan: buy ${B} $10 | tp ${B} 2x 100% | slip 5%`);
}
// Dip, then exits (counted from the dip price on the card).
for (const [tp, want] of [["sell when it rises 50%", `tp ${B} 1.5x 100%`], ["sell at 2x", `tp ${B} 2x 100%`], ["stop loss 20%", `sl ${B} 20% 100%`], ["sell after 1 day", `timed ${B} 86400s 100%`]] as const)
  add(`buy $10 of bonk when it dips 50% and ${tp}`, `plan: dip ${B} $10 -50% | ${want}`);
// "it": the coin the conversation is about.
for (const [say, want] of [
  ["sell it when it rises 50%", `plan: tp ${B} 1.5x 100%`],
  ["if it drops 25% sell it", `plan: sl ${B} 25% 100%`],
  ["sell half of it at 3x", `plan: tp ${B} 3x 50%`],
  ["sell it after 3 hours", `plan: timed ${B} 10800s 100%`],
  ["buy 20 more", `plan: buy ${B} $20`],
  ["trailing stop 15% on it", `plan: trail ${B} 15% 100%`],
] as const)
  add(say, want, B);
// Never a trade.
for (const say of ["don't sell my bonk", "do not buy bonk", "never sell bonk", "dont buy anything"]) add(say, "no-trade");

const ok = (c: TraderCase, got: string) => (c.want === "no-trade" ? !/^(plan|scan):/.test(got) : got === c.want);

for (const [name, cases] of [
  ["the trader corpus (hand-written)", TRADER_CORPUS],
  ["every permutation", gen],
] as const) {
  test(`Ask Crux reads ${name}: ${cases.length} ways`, () => {
    const misses: string[] = [];
    for (const c of cases) {
      let got: string;
      try {
        got = readCase(c);
      } catch (e) {
        got = `THROW ${(e as Error).message}`;
      }
      if (!ok(c, got)) misses.push(`${c.say}${c.last ? ` [it=${c.last}]` : ""}\n    want ${c.want}\n    got  ${got}`);
    }
    assert.equal(misses.length, 0, `${misses.length} of ${cases.length} read wrong:\n${misses.join("\n")}`);
  });
}
