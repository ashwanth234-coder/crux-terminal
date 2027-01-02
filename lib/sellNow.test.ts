import { test } from "node:test";
import assert from "node:assert/strict";
import { carriedSell, positionFacts, solanaSellUsd } from "./sellNow.ts";

const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-9, `${a} is not ${b}`);

test("the selling price follows the coin between two quotes", () => {
  const quote = { usd: 0.93, partial: false, at: 0.00012 };
  near(carriedSell(quote, 0.00012).usd, 0.93);
  near(carriedSell(quote, 0.000108).usd, 0.837);
  near(carriedSell(quote, 0.000132).usd, 1.023);
  // Nothing to compare with, or a jump only a new quote can settle: as quoted.
  near(carriedSell(quote, undefined).usd, 0.93);
  near(carriedSell({ usd: 0.93, partial: false }, 0.0001).usd, 0.93);
  near(carriedSell(quote, 0.05).usd, 0.93);
  assert.equal(carriedSell({ ...quote, partial: true }, 0.0001).partial, true);
});

test("a Solana sell pays the swap less Crux's fee, with its $0.05 minimum", () => {
  near(solanaSellUsd(100_000_000, 50), 99.5);
  near(solanaSellUsd(2_000_000, 50), 1.95);
  near(solanaSellUsd(0, 50), 0);
});

test("profit is what selling pays against what was paid, not the chart's value", () => {
  const f = positionFacts(110, 100, { usd: 98, partial: false });
  near(f.pnl!.usd, -2);
  near(f.pnl!.pct, -2);
  near(f.cost!.usd, 12);
  assert.equal(f.thin, false);
});

test("before a quote the chart's price is used and no cost is claimed", () => {
  const f = positionFacts(110, 100, null);
  near(f.pnl!.usd, 10);
  assert.equal(f.cost, null);
});

test("a coin bought outside Crux has no profit line", () => {
  assert.equal(positionFacts(110, undefined, { usd: 100, partial: false }).pnl, null);
});

test("a quote a hair over the chart costs nothing, never less than nothing", () => {
  near(positionFacts(100, 90, { usd: 100.2, partial: false }).cost!.usd, 0);
});

test("a thin market is called out, but not a tiny bag's minimum fee", () => {
  assert.equal(positionFacts(100, 100, { usd: 70, partial: false }).thin, true);
  assert.equal(positionFacts(0.2, 0.2, { usd: 0.15, partial: false }).thin, false);
});

test("a sale the market can only partly take is never compared with the whole bag", () => {
  const f = positionFacts(100, 50, { usd: 10, partial: true });
  near(f.pnl!.usd, 50);
  assert.equal(f.cost, null);
  assert.equal(f.thin, false);
});
